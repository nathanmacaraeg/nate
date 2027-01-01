// Shared by the client page (/book) and the owner page (/mine).
{
const TRADES={
 carpentry:{name:'Carpentry',tasks:['Framing','Doors','Windows','Trim and baseboards','Cabinets','Shelving','Decks and stairs','Drywall','Something else'],
  art:'<path d="M4 7h10l3 3h3v4h-3l-2-2H4zM8 12v9h3v-9"/>'},
 masonry:{name:'Masonry',tasks:['Brickwork','Block walls','Stonework','Concrete slab','Chimney repair','Repointing','Patio and walkway','Retaining wall','Something else'],
  art:'<path d="M3 5h18v14H3zM3 9.7h18M3 14.3h18M12 5v4.7M7.5 9.7v4.6M16.500 9.7v4.6M12 14.3V19"/>'},
 plumbing:{name:'Plumbing',tasks:['Leak repair','Taps and sinks','Toilets','Shower and bath','Water heater','Drains','Pipe work','Appliance hookup','Something else'],
  art:'<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>'},
 electrical:{name:'Electrical',tasks:['Outlets','Switches and dimmers','Light fixtures','Ceiling fan','Panel upgrade','New wiring','EV charger','Smoke detectors','Something else'],
  art:'<path d="M13 2L5 14h6l-1 8 9-13h-6z"/>'}};
const ampm=h=>h<12?'am':'pm',h12=h=>h%12||12;
const SLOT=Object.fromEntries(window.BOOK.slots.map(([a,b])=>[a,`${h12(a)}${ampm(a)===ampm(b)?'':' '+ampm(a)}–${h12(b)} ${ampm(b)}`])),HRS=window.BOOK.slots.map(x=>x[0]);
document.documentElement.style.setProperty('--n',HRS.length);
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const date=k=>{const[y,m,d]=k.slice(0,10).split('-');return new Date(y,m-1,d)};
const days=()=>Array.from({length:14},(_,i)=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+i+1);return iso(d)});
const sunday=k=>date(k).getDay()===0;
const dayName=k=>date(k).toLocaleDateString('en',{weekday:'short',month:'short',day:'numeric'});
const slotName=k=>k?`${dayName(k)}, ${SLOT[k.split('|')[1]]||h12(+k.split('|')[1])+' '+ampm(+k.split('|')[1])}`:'';
const PRO=document.body.dataset.role==='pro',ME=PRO?'pro':'client',C=window.BOOK;
const blank=()=>({trade:'',task:'',slots:[],where:'Indoors',place:'House',note:'',name:'',phone:'',address:'',photos:[],token:'',title:'',date:'',hour:''});
const load=(s,k)=>{try{return JSON.parse(s().getItem(k))}catch{return null}};
const put=(s,k,v)=>{try{s().setItem(k,JSON.stringify(v));return true}catch{return false}};
const L=()=>localStorage,T=()=>sessionStorage;
let tt;const toast=s=>{$('toast').textContent=s;clearTimeout(tt);tt=setTimeout(()=>$('toast').textContent='',6000)};

/* ---- server ---- */
let auth=PRO?load(L,'bk-auth'):null,refreshing;
const setAuth=a=>{auth=a&&{access:a.access_token,refresh:a.refresh_token,until:Date.now()+a.expires_in*1e3};if(auth)put(L,'bk-auth',auth);else try{L().removeItem("bk-auth")}catch{/* storage blocked */}};
async function http(path,body,token){
 let r;try{r=await fetch(C.url.replace(/\/$/,'')+path,{method:'POST',headers:{apikey:C.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})}
 catch{throw{net:true,message:'No connection. Please check your signal and try again.'}}
 const d=await r.json().catch(()=>null);
 if(!r.ok)throw{status:r.status,message:d?.code==='P0001'?d.message:d?.code==='PGRST202'?'The database needs the latest update. Run setup.sql in Supabase, then try again.':path.startsWith('/auth')&&r.status===400?'Wrong email or password.':'Something went wrong. Please try again.'};
 return d}
async function rpc(name,body={}){
 if(PRO){
  if(!auth)throw{status:401,message:'Please sign in.'};
  if(auth.until<Date.now()+6e4){refreshing??=http('/auth/v1/token?grant_type=refresh_token',{refresh_token:auth.refresh}).then(setAuth).finally(()=>refreshing=null);
   try{await refreshing}catch(e){if(!e.net&&e.status<500){setAuth(null);render(true)}throw e}}
 }
 return http('/rest/v1/rpc/'+name,body,auth?.access)}

/* ---- state ---- */
let D={jobs:[],off:[]},ready=false,problem='',last='';
let tokens=PRO?[]:load(L,'bk-tokens')||[];
let U={view:PRO?'list':'home',job:null,day:null,draft:blank(),typed:{},offer:false,...load(T,'bk-ui-'+ME)};U.draft={...blank(),...U.draft};
const keepUI=()=>put(T,'bk-ui-'+ME,U);
const addToken=t=>{if(!tokens.includes(t)){tokens=[t,...tokens].slice(0,50);put(L,'bk-tokens',tokens)}};
const linkIn=()=>{const m=!PRO&&location.hash.match(/^#j=([0-9a-f-]{36})$/i);if(!m)return;addToken(m[1]);U.openToken=m[1];history.replaceState(null,'',location.pathname)};
const linkFor=j=>new URL('../book/',location.href).href+'#j='+j.token;
const tok=j=>PRO?null:j.token;
let pulling=null;
function pull(){if(pulling)return pulling.then(pull);return pulling=(async()=>{
 try{
  if(PRO){if(!auth)return;D=await rpc('all_jobs')}
  else{const[off,jobs]=await Promise.all([rpc('busy'),tokens.length?rpc('my_jobs',{p_tokens:tokens}):[]]);D={off,jobs}}
  for(const j of D.jobs)for(const m of j.msgs)m.t=+new Date(m.t);
  problem='';ready=true;
  if(U.openToken){const j=D.jobs.find(x=>x.token===U.openToken);U.openToken=null;if(j){U.job=j.id;U.view='chat'}else toast('That booking link doesn’t work any more.')}
 }catch(e){problem=e.message}
 const now=JSON.stringify([D,problem,ready]);if(now!==last){last=now;render(false,true)}
})().finally(()=>{pulling=null})}

const job=()=>D.jobs.find(j=>j.id===U.job);
const bookedAt=k=>D.jobs.find(j=>j.status==='booked'&&j.booked===k);
const taken=(k,except)=>{const b=bookedAt(k);if(sunday(k)||date(k)<new Date())return true;if(b)return b.id!==except;return D.off.includes(k)};
const unread=j=>j.msgs.filter(m=>m.by!==ME&&m.by!=='sys'&&m.id>j['seen_'+ME]).length+(PRO&&!j.seen_pro?1:0);
const on=b=>`aria-pressed="${!!b}"`;
const btn=(a,v,label,x='')=>`<button type="button" data-a="${a}" data-v="${esc(v)}" ${x}>${label}</button>`;
const tape=count=>`<div class="tape" role="group" aria-label="Pick a day">${days().map(d=>{const full=HRS.every(h=>taken(d+'|'+h,U.job)),c=count?count(d):0;
 return btn('day',d,`${date(d).toLocaleDateString('en',{weekday:'short'})}<b>${date(d).getDate()}</b>${date(d).toLocaleDateString('en',{month:'short'})}<i>${full?'Full':c?c+' picked':''}</i>`,`${on(U.day===d)} ${full?'disabled':''}`)}).join('')}</div>`;
const firstFree=()=>days().find(d=>HRS.some(h=>!taken(d+'|'+h,U.job)))||days()[0];
const choices=(a,list,cur)=>`<div class="row">${list.map(x=>btn(a,x,x,`class="pick" ${on(x===cur)}`)).join('')}</div>`;
const seenPics=new Map();
const pic=(j,id,alt)=>`<img data-p="${esc(id)}" data-j="${esc(j.id)}" alt="${alt}"${seenPics.has(id)?` src="${esc(seenPics.get(id))}"`:''}>`;
const field=(id,label,x)=>`<div><label for="${id}">${label}</label><input id="${id}" data-d="${id}" ${x} value="${esc(U.draft[id])}"></div>`;
const trade=t=>TRADES[t]?.name||t,jobName=j=>j.title||j.task;
const ahead=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return iso(d)};
// Times the owner can still use on a day, today included.
const openHours=d=>!d||sunday(d)||d<ahead(0)||d>ahead(60)?[]:HRS.filter(h=>!bookedAt(d+'|'+h)&&!D.off.includes(d+'|'+h));
const options=(list,cur,first)=>`<option value="">${first}</option>`+list.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(cur)?'selected':''}>${esc(l)}</option>`).join('');
const pickr=(id,label,opts,x='')=>`<div><label for="${id}">${label}</label><select id="${id}" data-d="${id}" ${x}>${opts}</select></div>`;

const P={
 state:j=>j.booked?`<div class="status">Booked: ${esc(slotName(j.booked))}</div>`:j.status==='cancelled'?'<div class="status">This job was cancelled</div>':'',
 log:j=>{const lastOffer=j.msgs.findLastIndex(m=>m.offer);return j.msgs.map((m,i)=>m.by==='sys'?`<div class="m sys">${esc(m.text)}</div>`:`<div class="m ${m.by===ME?'me':''}">${m.photo?pic(j,m.photo,'Photo sent in chat'):''}${m.offer?`How about ${esc(slotName(m.offer))}?`:esc(m.text)}${m.offer&&i===lastOffer&&m.by!==ME&&j.status!=='cancelled'&&j.booked!==m.offer?'<br>'+(taken(m.offer,j.id)?'<em>No longer available</em>':btn('book',m.offer,'Accept this time')):''}<time>${new Date(m.t).toLocaleString('en',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time></div>`).join('')},
 offerbox:j=>{if(j.status==='cancelled')return'';const free=j.slots.filter(k=>!taken(k,j.id)&&k!==j.booked);
  return`<div class="offer"><h3>${j.booked?'Need to move it?':PRO?'Book one of their times':'Suggest a different time'}</h3>${PRO&&free.length?`<div class="row">${free.map(k=>btn('book',k,esc(slotName(k)),'class="go"')).join('')}</div>`:PRO&&!j.booked?'<p>None of their times are open any more. Suggest another.</p>':''}
  ${U.offer?(U.day??=firstFree(),`<div style="margin-top:14px">${tape()}</div><div class="slots">${HRS.map(h=>{const k=U.day+'|'+h;return btn('offer',k,SLOT[h],`${taken(k,j.id)||k===j.booked?'disabled':''} style="background:var(--bg)"`)}).join('')}</div>`):btn('showoffer','','Suggest another time','class="text"')}</div>`}
};
const V={
 home:()=>`<h1 tabindex="-1">What do you need done?</h1><p class="mute">Pick a trade to start booking.</p><div class="trades">${Object.entries(TRADES).map(([k,t])=>btn('trade',k,`<svg viewBox="0 0 24 24" aria-hidden="true">${t.art}</svg><span>${t.name}</span>`)).join('')}</div>`,
 tasks:()=>`<h1 tabindex="-1">${trade(U.draft.trade)}</h1><p class="mute">Which job is it?</p><div class="tasks">${TRADES[U.draft.trade].tasks.map(t=>btn('task',t,t,`class="pick" ${on(t===U.draft.task)}`)).join('')}</div><div class="end">${btn('go','home','Back','class="text"')}</div>`,
 times:()=>{const s=U.draft.slots;U.day??=firstFree();return`<h1 tabindex="-1">When are you available?</h1><p class="mute">Tap every time that works. We’ll confirm one of them.</p>${tape(d=>s.filter(k=>k.startsWith(d)).length)}
  <h2>${esc(dayName(U.day))}</h2><div class="slots">${HRS.map(h=>{const k=U.day+'|'+h;return btn('slot',k,SLOT[h],`class="pick" ${on(s.includes(k))} ${taken(k)?'disabled':''}`)}).join('')}</div>
  <p style="margin-top:18px">${s.length?'You’re free: '+s.map(slotName).map(esc).join('; '):'No times picked yet.'}</p><div class="end">${btn('go','details','Next: photos and details',`class="go" ${s.length?'':'disabled'}`)}${btn('go','tasks','Back','class="text"')}</div>`},
 details:()=>{const d=U.draft;return`<h1 tabindex="-1">Show us the job</h1><p class="mute">${esc(trade(d.trade))}: ${esc(d.task)}</p>
  <h2>Photos</h2><label class="file">Add photos<input type="file" id="photos" accept="image/*" multiple></label> <span class="mute small">Up to 6</span>${d.photos.length?`<div class="pics">${d.photos.map((p,i)=>`<div><img src="${esc(p)}" alt="Job photo ${i+1}">${btn('unpic',i,'×',`aria-label="Remove photo ${i+1}"`)}</div>`).join('')}</div>`:''}
  <fieldset><legend>Where is the work?</legend>${choices('where',['Indoors','Outdoors','Both'],d.where)}</fieldset>
  <fieldset><legend>What kind of place?</legend>${choices('place',['House','Apartment','Business','New build'],d.place)}</fieldset>
  ${field('title','Job title (optional)','maxlength="120" placeholder="Bedroom door won’t close"')}<label for="note">What needs to be done?</label><textarea id="note" data-d="note" rows="3" maxlength="1500">${esc(d.note)}</textarea>
  <div class="two">${field('name','Your name','autocomplete="name" maxlength="80"')}${field('phone','Mobile number','type="tel" autocomplete="tel" maxlength="30"')}${field('address','Job address','autocomplete="street-address" maxlength="160"')}</div>
  <div class="end">${btn('submit','','Send request','class="go"')}${btn('go','times','Back','class="text"')}</div>`},
 add:()=>{const d=U.draft,hrs=openHours(d.date);return`<h1 tabindex="-1">Add a job</h1><p class="mute">For work you’ve already arranged. It goes straight into your schedule.</p>
  ${field('title','Title','maxlength="120"')}<label for="note">Description</label><textarea id="note" data-d="note" rows="3" maxlength="1500">${esc(d.note)}</textarea>
  <div class="two">${pickr('trade','Service type',options(Object.entries(TRADES).map(([k,t])=>[k,t.name]),d.trade,'Choose'))}${pickr('task','Task',options((TRADES[d.trade]?.tasks||[]).map(t=>[t,t]),d.task,d.trade?'Choose':'Pick a service first'),d.trade?'':'disabled')}
  ${field('date','Date',`type="date" min="${ahead(0)}" max="${ahead(60)}"`)}${pickr('hour','Time',options(hrs.map(h=>[h,SLOT[h]]),d.hour,!d.date?'Pick a date first':sunday(d.date)?'Closed Sundays':hrs.length?'Choose':'No open times that day'),hrs.length?'':'disabled')}
  ${field('name','Client name','maxlength="80" autocomplete="off"')}${field('phone','Client phone (optional)','type="tel" maxlength="30" autocomplete="off"')}</div>${field('address','Address','maxlength="160" autocomplete="off"')}
  <div class="end">${btn('addjob','','Add to schedule','class="go"')}</div>`},
 list:()=>{const js=[...D.jobs].sort((a,b)=>b.msgs.at(-1).id-a.msgs.at(-1).id);return`<h1 tabindex="-1">${PRO?'Requests':'My bookings'}</h1>${js.length?`<div class="list">${js.map(j=>{const n=unread(j),m=j.msgs.at(-1);return btn('open',j.id,`<span>${esc(PRO?j.name:trade(j.trade))}: ${esc(jobName(j))}${n?`<span class="n">${n}</span>`:''}</span><span class="tag ${j.status}">${{new:PRO?'Needs a time':'Waiting',booked:'Booked',cancelled:'Cancelled'}[j.status]}</span><small>${esc(j.booked?slotName(j.booked):m.text||(m.offer?'Suggested '+slotName(m.offer):'Photo'))}</small>`)}).join('')}</div>`:PRO?'<p class="mute">No requests yet. Send clients your booking link:</p><p class="link">'+esc(new URL('../book/',location.href).href)+'</p>':`<p class="mute">No bookings on this phone yet.</p>${btn('go','home','Book a job','class="go"')}`}`},
 chat:()=>{const j=job(),open=j.status!=='cancelled',num=j.phone.replace(/[^\d+]/g,'');
  return`${btn('go','list',PRO?'All requests':'All bookings','class="text"')}<h1 tabindex="-1">${esc(PRO&&!j.title?j.name:jobName(j))}</h1><div class="chat" style="margin-top:18px"><section>
  <dl>${PRO?`<dt>Client</dt><dd>${esc(j.name)}</dd>`:''}<dt>Service</dt><dd>${esc(trade(j.trade))}: ${esc(j.task)}</dd>${j.setting?`<dt>Setting</dt><dd>${esc(j.setting)}, ${esc(j.place.toLowerCase())}</dd>`:''}<dt>Address</dt><dd>${esc(j.address)}</dd>${j.phone?`<dt>Phone</dt><dd>${esc(j.phone)}</dd>`:''}${j.note?`<dt>Description</dt><dd>${esc(j.note)}</dd>`:''}<dt>Photos</dt><dd>${j.photos.length?`<div class="pics">${j.photos.map((p,i)=>`<div>${pic(j,p,'Job photo '+(i+1))}</div>`).join('')}</div>`:'None added'}</dd><dt>Client is free</dt><dd>${j.slots.map(k=>esc(slotName(k))).join('<br>')}</dd></dl>
  ${PRO?!num?'':`<p class="contact" style="margin-top:10px"><a href="tel:${esc(num)}">Call</a><a href="sms:${esc(num)}?body=${encodeURIComponent('New message about your job ('+jobName(j)+'): '+linkFor(j))}">Text them the chat link</a></p>`:`<p style="margin-top:14px">${btn('copy',j.id,'Copy private link to this chat','class="text"')}<br><span class="mute small">Save it to get back here from any phone. Anyone with it can read this chat.</span></p>`}
  ${open?`<p>${btn('cancel',j.id,U.sure===j.id?'Tap again to cancel it':'Cancel this job','class="text"')}</p>`:''}</section><div>
  <div id="state">${P.state(j)}</div><div class="log" id="log" tabindex="0" aria-label="Messages">${P.log(j)}</div>
  ${open?`<form class="send" id="send"><label class="file">Photo<input type="file" id="chatpic" accept="image/*" aria-label="Send a photo"></label><input id="msg" aria-label="Message" placeholder="Message" autocomplete="off" maxlength="1500" value="${esc(U.typed[j.id]||'')}"><button class="go">Send</button></form>`:''}<div id="offerbox">${P.offerbox(j)}</div></div></div>`},
 week:()=>{const later=D.jobs.filter(j=>j.booked&&j.booked.slice(0,10)>ahead(14)).sort((a,b)=>date(a.booked)-date(b.booked));return`<h1 tabindex="-1">My schedule</h1><p class="mute">Tap an open time to block it so clients can’t pick it. Tap a booking to open the chat.</p><div class="week">${Array.from({length:15},(_,i)=>ahead(i)).map(d=>`<div><span><b>${date(d).toLocaleDateString('en',{weekday:'short'})}</b><br>${date(d).toLocaleDateString('en',{month:'short',day:'numeric'})}</span>${sunday(d)?'<span class="mute" style="grid-column:2/-1">Closed Sundays</span>':HRS.map(h=>{const k=d+'|'+h,b=bookedAt(k),off=D.off.includes(k);return b?btn('open',b.id,esc(b.name.split(' ')[0])+'<br>'+esc(jobName(b)),`class="bk" aria-label="${esc(slotName(k)+', '+b.name+', '+jobName(b))}"`):btn('block',k,off?'Blocked':SLOT[h],`class="${off?'off':''}" ${on(off)} aria-label="${esc(slotName(k))}, block"`)}).join('')}</div>`).join('')}</div>${later.length?`<h2>Later</h2><div class="list">${later.map(j=>btn('open',j.id,`<span>${esc(j.name)}: ${esc(jobName(j))}</span><small>${esc(slotName(j.booked))}</small>`)).join('')}</div>`:''}`},
 login:()=>`<h1 tabindex="-1">Sign in</h1><form id="login" class="login"><label for="email">Email</label><input id="email" type="email" autocomplete="username" required><label for="pass">Password</label><input id="pass" type="password" autocomplete="current-password" required><button class="go">Sign in</button></form>`
};
function hydrate(){for(const i of document.querySelectorAll('img[data-p]:not([src])')){const id=i.dataset.p,j=D.jobs.find(x=>x.id===i.dataset.j);if(!j)continue;
 if(seenPics.has(id)){i.src=seenPics.get(id);continue}if(i.dataset.b)continue;i.dataset.b=1;
 rpc('get_photo',{p_job:j.id,p_token:tok(j),p_id:id}).then(s=>{if(s){seenPics.set(id,s);document.querySelectorAll(`img[data-p="${CSS.escape(id)}"]`).forEach(x=>x.src=s)}}).catch(()=>{delete i.dataset.b})}}
function render(move,soft){
 $('brand').textContent=C.name;const so=$('signout');if(so)so.hidden=!auth;
 if(PRO&&!auth){if(!$('login'))$('app').innerHTML=V.login();return}
 if(!ready){$('app').innerHTML=`<p class="mute">${esc(problem||'Loading…')}</p>`;return}
 if(soft&&problem)toast(problem);
 if(U.view==='chat'&&!job())U.view='list';
 if(!V[U.view]||(['tasks','times','details'].includes(U.view)&&!TRADES[U.draft.trade]))U.view=PRO?'list':'home';
 if(U.view==='chat'&&!document.hidden){const j=job(),n=j.msgs.at(-1).id;if(j['seen_'+ME]<n){j['seen_'+ME]=n;rpc('mark_seen',{p_job:j.id,p_token:tok(j),p_id:n}).catch(()=>{})}}
 const a=document.activeElement,typing=a?.matches?.('input,textarea');
 if(soft&&U.view==='add'&&$('title'))return;
 if(soft&&typing&&U.view==='details')return;
 if(soft&&a?.id==='msg'&&U.view==='chat'&&job().status!=='cancelled'){const j=job();for(const k of['state','log','offerbox']){const h=P[k](j);if($(k).dataset.h!==h){$(k).innerHTML=h;$(k).dataset.h=h}}$('log').scrollTop=1e9;hydrate();return}
 const key=a?.id?'#'+a.id:a?.dataset?.a?`[data-a="${a.dataset.a}"][data-v="${CSS.escape(a.dataset.v)}"]`:'',sx=document.querySelector('.tape')?.scrollLeft||0;
 const n=D.jobs.reduce((s,j)=>s+unread(j),0),badge=n?`<span class="n">${n}</span>`:'';
 document.title=(n?`(${n}) `:'')+(PRO?'My jobs':C.name);
 const tabs=PRO?[['list','Requests'+badge],['week','Schedule'],['add','Add job']]:[['home','Book'],['list','My bookings'+badge]];
 const cur=U.view==='chat'?'list':['tasks','times','details'].includes(U.view)?'home':U.view;
 $('app').innerHTML=`<nav aria-label="Sections">${tabs.map(([v,l])=>btn('go',v,l,on(v===cur))).join('')}</nav>`+V[U.view]();
 const tp=document.querySelector('.tape');if(tp)tp.scrollLeft=sx;
 const log=$('log');if(log)log.scrollTop=log.scrollHeight;
 if(move){scrollTo(0,0);document.querySelector('h1').focus({preventScroll:true})}else if(key)document.querySelector(key)?.focus({preventScroll:true});
 hydrate();keepUI();
}
const go=v=>{$('toast').textContent='';U.view=v;U.offer=false;U.day=null;U.sure=null;if(v!=='chat')U.job=null;render(true)};
// One action at a time, so a double tap can't send twice.
let acting=false;
const act=async f=>{if(acting)return false;acting=true;document.body.style.cursor='progress';try{await f();await pull();return true}catch(e){toast(e.message||'Something went wrong.');await pull();return false}finally{acting=false;document.body.style.cursor=''}};
const ids=j=>({p_job:j.id,p_token:tok(j)});
const A={
 go,trade:v=>{if(U.draft.trade!==v)U.draft.task='';U.draft.trade=v;go('tasks')},
 task:v=>{U.draft.task=v;go('times')},day:v=>{U.day=v;render()},
 slot:v=>{const s=U.draft.slots,i=s.indexOf(v);i<0?s.push(v):s.splice(i,1);s.sort((a,b)=>a.slice(0,10).localeCompare(b.slice(0,10))||a.split('|')[1]-b.split('|')[1]);render()},
 where:v=>{U.draft.where=v;render()},place:v=>{U.draft.place=v;render()},unpic:v=>{U.draft.photos.splice(v,1);render()},
 submit:async()=>{const d=U.draft;for(const[k,l]of[['note','what needs to be done'],['name','your name'],['phone','your mobile number'],['address','the job address']])if(!d[k].trim()){toast('Please add '+l+'.');$(k).focus();return}
  if(d.phone.replace(/\D/g,'').length<7){toast('Please check your mobile number.');$('phone').focus();return}
  const before=d.slots.length;d.slots=d.slots.filter(k=>!taken(k));if(!d.slots.length){go('times');return toast(before?'Those times were just taken. Please pick another.':'Please pick a time.')}
  d.token||=crypto.randomUUID();keepUI();let id;toast('Sending…');
  if(await act(async()=>{id=await rpc('create_job',{p_token:d.token,p:{title:d.title,name:d.name,phone:d.phone,trade:d.trade,task:d.task,slots:d.slots,setting:d.where,place:d.place,address:d.address,note:d.note,photos:d.photos}});addToken(d.token)})){U.draft={...blank(),name:d.name,phone:d.phone,address:d.address};U.job=id;go('chat')}},
 addjob:async()=>{const d=U.draft;for(const[k,l]of[['title','a title'],['trade','the service type'],['task','the task'],['date','the date'],['hour','the time'],['name','the client’s name'],['address','the address']])if(!String(d[k]||'').trim()){toast('Please add '+l+'.');$(k).focus();return}
  if(!openHours(d.date).includes(+d.hour)){d.hour='';render();return toast('That time isn’t open. Please pick another.')}
  d.token||=crypto.randomUUID();keepUI();const k=d.date+'|'+d.hour;let id;
  if(await act(async()=>{id=await rpc('owner_add_job',{p_token:d.token,p_slot:k,p_label:slotName(k),p:{title:d.title,name:d.name,phone:d.phone,trade:d.trade,task:d.task,address:d.address,note:d.note}})})){U.draft=blank();U.job=id;go('chat')}},
 open:v=>{U.job=v;go('chat')},showoffer:()=>{U.offer=true;render()},
 offer:v=>act(async()=>{await rpc('send_message',{...ids(job()),p_text:'',p_offer:v});U.offer=false}),
 book:v=>act(async()=>{await rpc('book_slot',{...ids(job()),p_slot:v,p_label:slotName(v)});U.offer=false}),
 cancel:()=>{const j=job();if(U.sure!==j.id){U.sure=j.id;return render()}U.sure=null;return act(()=>rpc('cancel_job',ids(j)))},
 block:v=>act(()=>rpc('block_slot',{p_slot:v,p_off:!D.off.includes(v)})),
 copy:async()=>{const l=linkFor(job());try{await navigator.clipboard.writeText(l);toast('Link copied.')}catch{toast(l)}},
 signout:()=>{setAuth(null);D={jobs:[],off:[]};ready=false;last='';seenPics.clear();U.typed={};U.job=null;U.view='list';keepUI();render(true)}
};
const shrink=f=>new Promise((ok,no)=>{const u=URL.createObjectURL(f),i=new Image();i.onload=()=>{const s=Math.min(1,1100/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*s;c.height=i.height*s;c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);let q=.72,d;do{d=c.toDataURL('image/jpeg',q);q-=.15}while(d.length>6e5&&q>.1);ok(d)};i.onerror=()=>{URL.revokeObjectURL(u);no()};i.src=u});
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)A[b.dataset.a](b.dataset.v)});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.d)U.draft[t.dataset.d]=t.value;else if(t.id==='msg')U.typed[U.job]=t.value;else return;keepUI()});
document.addEventListener('change',async e=>{const t=e.target;if(U.view==='add'&&(t.id==='trade'||t.id==='date')){if(t.id==='trade')U.draft.task='';else if(!openHours(t.value).includes(+U.draft.hour))U.draft.hour='';return render()}if(t.type!=='file')return;const files=[...t.files],j=job(),chat=t.id==='chatpic',d=U.draft;t.value='';
 if(!chat&&d.photos.length+files.length>6)toast('You can add up to 6 photos.');
 for(const f of files){let p;try{p=await shrink(f)}catch{toast('Couldn’t open '+f.name+'. Try a JPG or PNG.');continue}
  if(chat)await act(()=>rpc('send_message',{...ids(j),p_text:'',p_photo:p}));else if(d.photos.length<6){d.photos.push(p);render()}}});
document.addEventListener('submit',async e=>{e.preventDefault();
 if(e.target.id==='login'){const b={email:$('email').value.trim(),password:$('pass').value};try{setAuth(await http('/auth/v1/token?grant_type=password',b));render();await pull()}catch(x){toast(x.message)}return}
 const j=job(),s=$('msg').value.trim();if(!s)return;
 if(await act(()=>rpc('send_message',{...ids(j),p_text:s}))){U.typed[j.id]='';keepUI();if($('msg')&&U.job===j.id)$('msg').value=''}$('msg')?.focus()});
if(!C.url||!C.key){$('brand').textContent=C.name;$('app').innerHTML='<h1>Almost ready</h1><p>Online booking isn’t connected yet.</p>'}
else{linkIn();render();pull();setInterval(()=>{if(!document.hidden&&!acting)pull()},6000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)pull()});addEventListener('hashchange',()=>{linkIn();pull()})}
}
