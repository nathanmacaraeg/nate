-- Booking app database. Paste all of this into Supabase > SQL Editor > Run. Safe to run again.
-- Tables are locked; the app can only use the functions below.
create table if not exists public.owners(user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.jobs(
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique,            -- the secret in a client's private link
  name text not null, phone text not null, trade text not null, task text not null,
  slots text[] not null, setting text not null, place text not null, address text not null, note text not null,
  booked text, status text not null default 'new' check (status in ('new','booked','cancelled')),
  seen_pro bigint not null default 0, seen_client bigint not null default 0,
  created_at timestamptz not null default now());
alter table public.jobs add column if not exists title text not null default '' check (length(title)<=120);
alter table public.jobs add column if not exists hours numeric(4,1) not null default 2 check (hours between 0.5 and 12);
alter table public.jobs add column if not exists source text not null default '' check (length(source)<=60);
create unique index if not exists one_job_per_slot on public.jobs(booked) where status='booked';
create table if not exists public.photos(
  id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade,
  in_chat boolean not null default false, created_at timestamptz not null default now(),
  data text not null check (length(data)<=600000 and data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'));
create table if not exists public.messages(
  id bigint generated always as identity primary key, job_id uuid not null references public.jobs(id) on delete cascade,
  sender text not null check (sender in ('client','pro','sys')), body text not null default '' check (length(body)<=1500),
  offer text, photo_id uuid references public.photos(id) on delete set null, created_at timestamptz not null default now());
create table if not exists public.off_slots(slot text primary key);
-- Phones that get alerts. Each has ready-signed passes, one per 12 hours; the signing key stays on the phone.
create table if not exists public.push_devices(
  endpoint text primary key check (length(endpoint)<=1000 and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  user_id uuid not null references auth.users(id) on delete cascade, public_key text not null check (length(public_key)<=200),
  passes jsonb not null, updated_at timestamptz not null default now(), last_sent timestamptz not null default 'epoch');
create index if not exists messages_job on public.messages(job_id);
create index if not exists photos_job on public.photos(job_id);

alter table public.owners enable row level security;
alter table public.jobs enable row level security;
alter table public.photos enable row level security;
alter table public.messages enable row level security;
alter table public.off_slots enable row level security;
alter table public.push_devices enable row level security;
revoke all on public.owners,public.jobs,public.photos,public.messages,public.off_slots,public.push_devices from anon,authenticated;

create or replace function public.bk_is_owner() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.owners where user_id=auth.uid()) $$;

-- Lets the database send web requests. If it isn't available, everything except phone alerts still works.
do $$ begin create extension if not exists pg_net; exception when others then raise notice 'pg_net is not available: %',sqlerrm; end $$;

-- Pings the owner's phones, at most once every 20 seconds each. A problem here never stops a booking.
create or replace function public.bk_alert(p_now boolean default false) returns int language plpgsql security definer set search_path='' as $$
declare d record; n int:=0; v_pass text;
begin
  for d in update public.push_devices p set last_sent=now()
    where (p_now or p.last_sent<now()-interval '20 seconds') and p.user_id in (select user_id from public.owners) returning p.* loop
    v_pass:=d.passes->>(floor(extract(epoch from now())/43200)::bigint::text);
    continue when v_pass is null;
    perform net.http_post(url:=d.endpoint,body:=null::jsonb,headers:=jsonb_build_object('Authorization','vapid t='||v_pass||', k='||d.public_key,'TTL','86400','Urgency','high'),timeout_milliseconds:=8000);
    n:=n+1;
  end loop;
  return n;
exception when others then raise warning 'alert not sent: %',sqlerrm; return 0;
end $$;

create or replace function public.push_save(p_endpoint text,p_key text,p_tokens jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.bk_is_owner() then raise exception 'This login is not set up as the owner.'; end if;
  if jsonb_typeof(p_tokens)<>'object' or length(p_tokens::text)>200000 then raise exception 'Alerts could not be set up.'; end if;
  insert into public.push_devices(endpoint,user_id,public_key,passes) values(p_endpoint,auth.uid(),p_key,p_tokens)
    on conflict(endpoint) do update set user_id=excluded.user_id,public_key=excluded.public_key,passes=excluded.passes,updated_at=now();
  delete from public.push_devices where user_id=auth.uid() and endpoint not in (select endpoint from public.push_devices where user_id=auth.uid() order by updated_at desc limit 5);
end $$;

create or replace function public.push_remove(p_endpoint text) returns void language plpgsql security definer set search_path='' as $$
begin delete from public.push_devices where endpoint=p_endpoint and user_id=auth.uid(); end $$;

create or replace function public.push_test() returns int language plpgsql security definer set search_path='' as $$
begin
  if not public.bk_is_owner() then raise exception 'This login is not set up as the owner.'; end if;
  return public.bk_alert(true);
end $$;

-- With a token the caller is that job's client; without one they must be the signed-in owner.
create or replace function public.bk_role(p_job uuid,p_token uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin
  if p_token is not null then
    if exists(select 1 from public.jobs where id=p_job and token=p_token) then return 'client'; end if;
  elsif public.bk_is_owner() and exists(select 1 from public.jobs where id=p_job) then return 'pro'; end if;
  raise exception 'This booking could not be found.';
end $$;

create or replace function public.bk_check_slot(p_slot text) returns void language plpgsql stable set search_path='' as $$
begin
  if p_slot is null or p_slot !~ '^\d{4}-\d{2}-\d{2}\|([6-9]|1[0-9]|20)(\.5)?$' then raise exception 'That time is not valid.'; end if;
  if left(p_slot,10)::date < current_date or left(p_slot,10)::date > current_date+60 or extract(dow from left(p_slot,10)::date)=0
    then raise exception 'That time is not open.'; end if;
end $$;

-- A slot is 'YYYY-MM-DD|start', where start is an hour like 9 or 9.5. A blocked slot is one hour long.
create or replace function public.bk_from(p_slot text) returns numeric language sql immutable set search_path='' as $$ select split_part(p_slot,'|',2)::numeric $$;

-- Locks the day so two bookings can't land on overlapping times at once, then checks it.
create or replace function public.bk_need_free(p_slot text,p_hours numeric,p_except uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.bk_check_slot(p_slot);
  perform pg_advisory_xact_lock(hashtext('booking '||left(p_slot,10)));
  if exists(select 1 from public.off_slots o where left(o.slot,10)=left(p_slot,10)
      and public.bk_from(o.slot)<public.bk_from(p_slot)+p_hours and public.bk_from(o.slot)+1>public.bk_from(p_slot))
    or exists(select 1 from public.jobs b where b.status='booked' and b.id is distinct from p_except and left(b.booked,10)=left(p_slot,10)
      and public.bk_from(b.booked)<public.bk_from(p_slot)+p_hours and public.bk_from(b.booked)+b.hours>public.bk_from(p_slot))
    then raise exception 'That time is no longer open.'; end if;
end $$;

-- Taken times only. No names or job details.
create or replace function public.availability() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('d',left(s,10),'from',public.bk_from(s),'to',public.bk_from(s)+h)),'[]')
  from (select slot s,1 h from public.off_slots union all select booked,hours from public.jobs where status='booked') x $$;

create or replace function public.bk_json(j public.jobs) returns jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(j)||jsonb_build_object(
    'photos',coalesce((select jsonb_agg(p.id order by p.created_at,p.id) from public.photos p where p.job_id=j.id and not p.in_chat),'[]'),
    'msgs',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'by',m.sender,'text',m.body,'offer',m.offer,'photo',m.photo_id,'t',m.created_at) order by m.id) from public.messages m where m.job_id=j.id),'[]')) $$;

create or replace function public.busy() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(s),'[]') from (select slot s from public.off_slots union select booked from public.jobs where status='booked') x $$;

create or replace function public.my_jobs(p_tokens uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(public.bk_json(j)),'[]') from public.jobs j where j.token=any(p_tokens[1:50]) $$;

create or replace function public.all_jobs() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.bk_is_owner() then raise exception 'This login is not set up as the owner.'; end if;
  return jsonb_build_object('off',(select coalesce(jsonb_agg(slot),'[]') from public.off_slots),
    'jobs',(select coalesce(jsonb_agg(public.bk_json(j)),'[]') from (select * from public.jobs order by created_at desc limit 200) j));
end $$;

create or replace function public.bk_hours(p jsonb) returns numeric language plpgsql immutable set search_path='' as $$
declare h numeric:=2;
begin
  if jsonb_typeof(p->'hours')='number' then h:=round((p->>'hours')::numeric*2)/2; end if;
  if h<0.5 or h>12 then raise exception 'Please check the number of hours.'; end if;
  return h;
end $$;

create or replace function public.create_job(p_token uuid,p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_slots text[]; s text; k text; v_h numeric:=public.bk_hours(p);
begin
  select id into v_id from public.jobs where token=p_token;
  if found then return v_id; end if;  -- a retry after a dropped connection
  if (select count(*) from public.jobs where created_at>now()-interval '1 hour')>=40 then raise exception 'Too many requests right now. Please try again later.'; end if;
  foreach k in array array['name','phone','trade','task','setting','place','address','note'] loop
    if coalesce(trim(p->>k),'')='' or length(p->>k)>1500 then raise exception 'Please fill in every field.'; end if;
  end loop;
  select array_agg(x) into v_slots from jsonb_array_elements_text(p->'slots') x;
  if coalesce(array_length(v_slots,1),0) not between 1 and 60 then raise exception 'Please pick at least one time.'; end if;
  foreach s in array v_slots loop perform public.bk_check_slot(s); end loop;
  if jsonb_array_length(coalesce(p->'photos','[]'))>6 then raise exception 'You can add up to 6 photos.'; end if;
  insert into public.jobs(source,hours,title,token,name,phone,trade,task,slots,setting,place,address,note)
    values(left(coalesce(trim(p->>'source'),''),60),v_h,left(coalesce(trim(p->>'title'),''),120),p_token,p->>'name',p->>'phone',p->>'trade',p->>'task',v_slots,p->>'setting',p->>'place',p->>'address',p->>'note') returning id into v_id;
  insert into public.photos(job_id,data) select v_id,x from jsonb_array_elements_text(coalesce(p->'photos','[]')) x;
  insert into public.messages(job_id,sender,body) values(v_id,'sys','Request sent. Use this chat to agree on a time.');
  perform public.bk_alert();
  return v_id;
end $$;

-- The owner adds a job they arranged themselves. It is booked straight away.
create or replace function public.owner_add_job(p_token uuid,p jsonb,p_slot text,p_label text) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_msg bigint; k text; v_h numeric:=public.bk_hours(p);
begin
  if not public.bk_is_owner() then raise exception 'This login is not set up as the owner.'; end if;
  select id into v_id from public.jobs where token=p_token;
  if found then return v_id; end if;
  foreach k in array array['title','name','trade','task','address'] loop
    if coalesce(trim(p->>k),'')='' or length(p->>k)>200 then raise exception 'Please fill in the title, service, name and address.'; end if;
  end loop;
  perform public.bk_need_free(p_slot,v_h,null);
    insert into public.jobs(hours,title,token,name,phone,trade,task,slots,setting,place,address,note,booked,status)
      values(v_h,left(trim(p->>'title'),120),p_token,p->>'name',left(coalesce(p->>'phone',''),30),p->>'trade',p->>'task',array[p_slot],'','',p->>'address',left(coalesce(p->>'note',''),1500),p_slot,'booked') returning id into v_id;
  insert into public.messages(job_id,sender,body) values(v_id,'sys','Booked for '||left(p_label,60)) returning id into v_msg;
  update public.jobs set seen_pro=v_msg where id=v_id;
  return v_id;
end $$;

create or replace function public.get_photo(p_job uuid,p_token uuid,p_id uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin perform public.bk_role(p_job,p_token); return (select data from public.photos where id=p_id and job_id=p_job); end $$;

create or replace function public.send_message(p_job uuid,p_token uuid,p_text text,p_offer text default null,p_photo text default null) returns void language plpgsql security definer set search_path='' as $$
declare r text:=public.bk_role(p_job,p_token); v_photo uuid;
begin
  if (select status from public.jobs where id=p_job)='cancelled' then raise exception 'This job was cancelled.'; end if;
  if (select count(*) from public.messages where job_id=p_job)>=500 then raise exception 'This chat is full.'; end if;
  if coalesce(trim(p_text),'')='' and p_offer is null and p_photo is null then raise exception 'Write a message first.'; end if;
  if p_offer is not null then
    perform public.bk_need_free(p_offer,(select hours from public.jobs where id=p_job),p_job);
  end if;
  if p_photo is not null then
    if (select count(*) from public.photos where job_id=p_job)>=30 then raise exception 'This job already has 30 photos.'; end if;
    insert into public.photos(job_id,data,in_chat) values(p_job,p_photo,true) returning id into v_photo;
  end if;
  insert into public.messages(job_id,sender,body,offer,photo_id) values(p_job,r,coalesce(p_text,''),p_offer,v_photo);
  if r='client' then perform public.bk_alert(); end if;
end $$;

-- The owner can book a time the client offered. The client can accept the owner's latest suggestion.
create or replace function public.book_slot(p_job uuid,p_token uuid,p_slot text,p_label text) returns void language plpgsql security definer set search_path='' as $$
declare r text:=public.bk_role(p_job,p_token); j public.jobs; last public.messages;
begin
  select * into j from public.jobs where id=p_job for update;
  if j.status='cancelled' then raise exception 'This job was cancelled.'; end if;
  select * into last from public.messages where job_id=p_job and offer is not null order by id desc limit 1;
  if not ((last.offer is not distinct from p_slot and last.sender<>r) or (r='pro' and p_slot=any(j.slots)))
    then raise exception 'That suggestion has changed. Please check the chat.'; end if;
  perform public.bk_need_free(p_slot,j.hours,p_job);
  update public.jobs set booked=p_slot,status='booked' where id=p_job;
  insert into public.messages(job_id,sender,body) values(p_job,'sys',(case when j.booked is null then 'Booked for ' else 'Moved to ' end)||left(p_label,60));
  if r='client' then perform public.bk_alert(); end if;
end $$;

create or replace function public.cancel_job(p_job uuid,p_token uuid) returns void language plpgsql security definer set search_path='' as $$
declare r text:=public.bk_role(p_job,p_token);
begin
  update public.jobs set status='cancelled',booked=null where id=p_job and status<>'cancelled';
  if found then insert into public.messages(job_id,sender,body) values(p_job,'sys','Job cancelled by '||case r when 'pro' then 'the tradesperson' else 'the client' end);
    if r='client' then perform public.bk_alert(); end if; end if;
end $$;

create or replace function public.mark_seen(p_job uuid,p_token uuid,p_id bigint) returns void language plpgsql security definer set search_path='' as $$
begin
  if public.bk_role(p_job,p_token)='pro' then update public.jobs set seen_pro=greatest(seen_pro,p_id) where id=p_job;
  else update public.jobs set seen_client=greatest(seen_client,p_id) where id=p_job; end if;
end $$;

create or replace function public.block_slot(p_slot text,p_off boolean) returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.bk_is_owner() then raise exception 'This login is not set up as the owner.'; end if;
  if p_off then perform public.bk_check_slot(p_slot); insert into public.off_slots values(p_slot) on conflict do nothing;
  else delete from public.off_slots where slot=p_slot; end if;
end $$;

revoke execute on function public.bk_alert(boolean),public.bk_is_owner(),public.bk_role(uuid,uuid),public.bk_check_slot(text),public.bk_from(text),public.bk_need_free(text,numeric,uuid),public.bk_hours(jsonb),public.bk_json(public.jobs) from public,anon,authenticated;
revoke execute on function public.push_save(text,text,jsonb),public.push_remove(text),public.push_test(),public.owner_add_job(uuid,jsonb,text,text),public.all_jobs(),public.block_slot(text,boolean) from public,anon;
grant execute on function public.busy(),public.availability(),public.my_jobs(uuid[]),public.create_job(uuid,jsonb),public.get_photo(uuid,uuid,uuid),
  public.send_message(uuid,uuid,text,text,text),public.book_slot(uuid,uuid,text,text),public.cancel_job(uuid,uuid),public.mark_seen(uuid,uuid,bigint) to anon,authenticated;
grant execute on function public.push_save(text,text,jsonb),public.push_remove(text),public.push_test(),public.owner_add_job(uuid,jsonb,text,text),public.all_jobs(),public.block_slot(text,boolean) to authenticated;
notify pgrst,'reload schema';
