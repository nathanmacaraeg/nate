-- Run once, AFTER adding yourself in Authentication > Users. Makes the first user the owner.
insert into public.owners select id from auth.users order by created_at limit 1 on conflict do nothing;
select u.email as owner_login from public.owners o join auth.users u on u.id=o.user_id;
