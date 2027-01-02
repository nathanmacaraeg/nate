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
const [OPEN,CLOSE]=window.BOOK.day,MAX=CLOSE-OPEN;
document.documentElement.style.setProperty('--n',MAX*2);
// Times are hours as numbers: 9.5 is 9:30 am.
const clock=(h,bare)=>`${h12(Math.floor(h))}${h%1?':30':''}${bare?'':' '+ampm(h)}`,range=(a,b)=>clock(a,ampm(a)===ampm(b))+'–'+clock(b);
const fromInput=v=>{const[h,m]=(v||'').split(':');return v?Math.round((+h+m/60)*2)/2:null};
const hrsText=h=>h+(h===1?' hour':' hours');
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const date=k=>{const[y,m,d]=k.slice(0,10).split('-');return new Date(y,m-1,d)};
const days=()=>Array.from({length:14},(_,i)=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+i+1);return iso(d)});
const sunday=k=>date(k).getDay()===0;
const dayName=k=>date(k).toLocaleDateString('en',{weekday:'short',month:'short',day:'numeric'});
const slotName=(k,h=2)=>k?`${dayName(k)}, ${range(+k.split('|')[1],+k.split('|')[1]+h)}`:'';
const ahead=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return iso(d)};
const PRO=document.body.dataset.role==='pro',ME=PRO?'pro':'client',C=window.BOOK;
const blank=()=>({trade:'',task:'',slots:[],where:'Indoors',place:'House',note:'',name:'',phone:'',address:'',photos:[],token:'',title:'',date:'',start:'',hours:2,source:''});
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
 if(!r.ok)throw{status:r.status,message:d?.code==='P0001'?d.message:d?.code==='PGRST202'?!PRO?'Online booking is being updated. Please check back soon.':'The database needs the latest update. Run setup.sql in Supabase, then try again.':path.startsWith('/auth')&&r.status===400?'Wrong email or password.':'Something went wrong. Please try again.'};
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
let pulling=null;let topped=false; // alert passes renewed since the app opened

function pull(){if(pulling)return pulling.then(pull);return pulling=(async()=>{
 try{
  if(PRO){if(!auth)return;D=await rpc('all_jobs')}
  else{const[off,jobs]=await Promise.all([rpc('availability'),tokens.length?rpc('my_jobs',{p_tokens:tokens}):[]]);D={off,jobs}}
  for(const j of D.jobs)j.hours??=2;
  for(const j of D.jobs)for(const m of j.msgs)m.t=+new Date(m.t);
  problem='';ready=true;
  if(PRO&&!topped){topped=true;window.ALERTS?.refresh(rpc).catch(()=>{topped=false})}
  if(U.openToken){const j=D.jobs.find(x=>x.token===U.openToken);U.openToken=null;if(j){U.job=j.id;U.view='chat'}else toast('That booking link doesn’t work any more.')}
 }catch(e){problem=e.message}
 const now=JSON.stringify([D,problem,ready]);if(now!==last){last=now;render(false,true)}
})().finally(()=>{pulling=null})}

const job=()=>D.jobs.find(j=>j.id===U.job);
// What is taken on a day, as {from,to}. A client's own booking doesn't count against moving it.
const busyOn=(d,except)=>{const own=D.jobs.find(j=>j.id===except&&j.booked);
 if(PRO)return[...D.off.filter(k=>k.startsWith(d)).map(k=>({from:+k.split('|')[1],to:+k.split('|')[1]+1})),...D.jobs.filter(j=>j.status==='booked'&&j.booked.startsWith(d)&&j.id!==except).map(j=>({from:+j.booked.split('|')[1],to:+j.booked.split('|')[1]+j.hours}))];
 return D.off.filter(x=>x.d===d&&!(own&&own.booked===x.d+'|'+x.from))};
const dayOk=d=>!!d&&!sunday(d)&&d>=ahead(PRO?0:1)&&d<=ahead(60);
const fits=(d,s,h,except)=>dayOk(d)&&s>=OPEN&&s+h<=CLOSE&&!busyOn(d,except).some(x=>x.from<s+h&&x.to>s);
const taken=(k,h,except)=>!fits(k.slice(0,10),+k.split('|')[1],h,except);
const starts=(d,h,except)=>{const o=[];for(let s=OPEN;s+h<=CLOSE;s+=.5)if(fits(d,s,h,except))o.push(s);return o};
// "9 am–12 pm or 1–3 pm": the gaps a job this long can go in.
const windows=(d,h,except)=>{const w=[];for(const s of starts(d,h,except)){const l=w.at(-1);if(l&&l[1]===s-.5)l[1]=s;else w.push([s,s])}
 return w.length?'Can start '+w.map(([a,b])=>a===b?'at '+clock(a):'between '+clock(a)+' and '+clock(b)).join(', or ')+'.':sunday(d)?'Closed Sundays.':'No opening that long on this day.'};
const clampH=v=>Math.min(MAX,Math.max(.5,Math.round((+v||1)*2)/2));
const guess=(t,k)=>clampH(C.hours?.[t]?.[k]||2);
const QUOTE='Price by quote',QUOTE_WHY='We’ll look at your job and send you a price in the chat.';
const unread=j=>j.msgs.filter(m=>m.by!==ME&&m.by!=='sys'&&m.id>j['seen_'+ME]).length+(PRO&&!j.seen_pro?1:0);
const on=b=>`aria-pressed="${!!b}"`;
const btn=(a,v,label,x='')=>`<button type="button" data-a="${a}" data-v="${esc(v)}" ${x}>${label}</button>`;
const tape=(h,count)=>`<div class="tape" role="group" aria-label="Pick a day">${days().map(d=>{const full=!starts(d,h,U.job).length,c=count?count(d):0;
 return btn('day',d,`${date(d).toLocaleDateString('en',{weekday:'short'})}<b>${date(d).getDate()}</b>${date(d).toLocaleDateString('en',{month:'short'})}<i>${full?(sunday(d)?'Closed':'Full'):c?c+' added':''}</i>`,`${on(U.day===d)} ${full?'disabled':''}`)}).join('')}</div>`;
const firstFree=h=>days().find(d=>starts(d,h,U.job).length)||days()[0];
const timeIn=label=>`<label for="start">${label}</label><input id="start" type="time" step="1800" min="${String(OPEN).padStart(2,'0')}:00" max="${String(CLOSE).padStart(2,'0')}:00" value="${esc(U.time||'')}">`;
const hoursIn=()=>`<label for="hours">Hours needed</label><div class="step">${btn('less','','−','aria-label="Half an hour less"')}<input id="hours" type="number" inputmode="decimal" min="0.5" max="${MAX}" step="0.5" value="${esc(U.draft.hours)}">${btn('more','','+','aria-label="Half an hour more"')}</div>`;
// Parts that update while someone is typing, without rebuilding the field they're in.
const Q={
 quote:()=>`<b>${QUOTE}</b>${QUOTE_WHY}`,
 tapebox:()=>tape(clampH(U.draft.hours),d=>U.draft.slots.filter(k=>k.startsWith(d)).length),
 when:()=>{const d=PRO?U.draft.date:U.day;return d?esc(windows(d,clampH(U.draft.hours))):'Pick a date to see open times.'},
 picked:()=>{const h=clampH(U.draft.hours),s=U.draft.slots;return s.length?`<h2>Times that work for you</h2><div class="row">${s.map(k=>btn('unslot',k,esc(slotName(k,h))+' ×',`aria-label="Remove ${esc(slotName(k,h))}"`)).join('')}</div>`:''}
};
const refreshParts=()=>{for(const k in Q)if($(k))$(k).innerHTML=Q[k]()};
const setHours=v=>{const d=U.draft;d.hours=v;const h=clampH(v),n=d.slots.length;d.slots=d.slots.filter(k=>!taken(k,h));if(d.slots.length<n)toast('Removed a time that’s too short for '+hrsText(h)+'.');refreshParts();keepUI()};
const addSlot=()=>{const s=fromInput(U.time),h=clampH(U.draft.hours);if(s===null){toast('Please enter a start time.');$('start')?.focus();return false}
 if(!fits(U.day,s,h)){toast(s+h>CLOSE?`A ${h}-hour job has to start by ${clock(CLOSE-h)}.`:'That time isn’t open. '+windows(U.day,h));return false}
 const k=U.day+'|'+s,l=U.draft.slots;if(!l.includes(k)){if(l.length>=12){toast('That’s plenty of times. Remove one to add another.');return false}l.push(k)}
 l.sort((a,b)=>a.slice(0,10).localeCompare(b.slice(0,10))||a.split('|')[1]-b.split('|')[1]);U.time='';return true};
const choices=(a,list,cur)=>`<div class="row">${list.map(x=>btn(a,x,x,`class="pick" ${on(x===cur)}`)).join('')}</div>`;
const seenPics=new Map();
const pic=(j,id,alt)=>`<img data-p="${esc(id)}" data-j="${esc(j.id)}" alt="${alt}"${seenPics.has(id)?` src="${esc(seenPics.get(id))}"`:''}>`;
const field=(id,label,x)=>`<div><label for="${id}">${label}</label><input id="${id}" data-d="${id}" ${x} value="${esc(U.draft[id])}"></div>`;
const trade=t=>TRADES[t]?.name||t,jobName=j=>j.title||j.task;
const options=(list,cur,first)=>`<option value="">${first}</option>`+list.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(cur)?'selected':''}>${esc(l)}</option>`).join('');
const pickr=(id,label,opts,x='')=>`<div><label for="${id}">${label}</label><select id="${id}" data-d="${id}" ${x}>${opts}</select></div>`;

const P={
 state:j=>j.booked?`<div class="status">Booked: ${esc(slotName(j.booked,j.hours))}</div>`:j.status==='cancelled'?'<div class="status">This job was cancelled</div>':'',
 log:j=>{const lastOffer=j.msgs.findLastIndex(m=>m.offer);return j.msgs.map((m,i)=>m.by==='sys'?`<div class="m sys">${esc(m.text)}</div>`:`<div class="m ${m.by===ME?'me':''}">${m.photo?pic(j,m.photo,'Photo sent in chat'):''}${m.offer?`How about ${esc(slotName(m.offer,j.hours))}?`:esc(m.text)}${m.offer&&i===lastOffer&&m.by!==ME&&j.status!=='cancelled'&&j.booked!==m.offer?'<br>'+(taken(m.offer,j.hours,j.id)?'<em>No longer available</em>':btn('book',m.offer,'Accept this time')):''}<time>${new Date(m.t).toLocaleString('en',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time></div>`).join('')},
 offerbox:j=>{if(j.status==='cancelled')return'';const free=j.slots.filter(k=>!taken(k,j.hours,j.id)&&k!==j.booked);
  return`<div class="offer"><h3>${j.booked?'Need to move it?':PRO?'Book one of their times':'Suggest a different time'}</h3>${PRO&&free.length?`<div class="row">${free.map(k=>btn('book',k,esc(slotName(k,j.hours)),'class="go"')).join('')}</div>`:PRO&&!j.booked?'<p>None of their times are open any more. Suggest another.</p>':''}
  ${U.offer?(U.day??=firstFree(j.hours),`<div style="margin-top:14px">${tape(j.hours)}</div><p class="mute small">${esc(windows(U.day,j.hours,j.id))}</p>${timeIn('Start time on '+esc(dayName(U.day)))}<div class="end">${btn('offer','','Suggest this time','class="go"')}</div>`):btn('showoffer','','Suggest another time','class="text"')}</div>`}
};
const at=(s,h)=>`style="grid-column:${Math.max(2,(s-OPEN)*2+2)} / span ${Math.max(1,h*2)}"`;
const week=d=>{const bs=D.jobs.filter(j=>j.status==='booked'&&j.booked.startsWith(d)).map(j=>({j,s:+j.booked.split('|')[1]}));let o='';
 for(let h=OPEN;h<CLOSE;h++){const b=bs.filter(x=>Math.floor(x.s)===h||(h===OPEN&&x.s<OPEN));
  if(!bs.some(x=>x.s<h+1&&x.s+x.j.hours>h)){const k=d+'|'+h,off=D.off.includes(k);o+=btn('block',k,off?'Off':clock(h),`class="${off?'off':''}" ${on(off)} ${at(h,1)} aria-label="${esc(slotName(k,1))}, block"`)}
  for(const{j,s}of b)o+=btn('open',j.id,esc(j.name.split(' ')[0])+'<br>'+esc(j.hours>1?jobName(j):clock(s)),`class="bk" ${at(s,j.hours)} title="${esc(slotName(j.booked,j.hours))}" aria-label="${esc(slotName(j.booked,j.hours)+', '+j.name+', '+jobName(j))}"`)}
 return o};
const slide=p=>`<figure style="aspect-ratio:${p.w}/${p.h}">${p.video?`<video controls muted playsinline preload="none" poster="${p.src}" src="${p.video}" aria-label="${esc(p.alt)}"></video>`:`<img src="${p.src}" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}" decoding="async">`}</figure>`;
const named=p=>p.title+(p.place?', '+p.place:'');
const like=()=>{const ps=C.projects.filter(p=>p.trade===U.draft.trade&&p.task===U.draft.task);return ps.length?`<p style="margin:14px 0 6px">My recent work: ${ps.map(p=>esc(named(p))).join(' · ')}</p><div class="strip" tabindex="0" role="group" aria-label="Recent work">${ps.flatMap(p=>p.photos).filter(x=>!x.video).map(x=>`<img src="${x.src}" alt="${esc(x.alt)}" width="${x.w}" height="${x.h}">`).join('')}</div>`:''};
const heroPics=()=>{const all=C.projects.flatMap(p=>p.photos.filter(x=>!x.video).map(x=>({...x,cap:named(p)}))),rank=x=>{const i=C.hero.indexOf(x.src.slice(5,-5));return i<0?999:i};return all.sort((a,b)=>rank(a)-rank(b))};
// Fades through the photos at the top. Each one loads just before it's needed.
let showTimer,paused=null;
const runShow=()=>{clearInterval(showTimer);const box=$('show');if(!box)return;
 paused??=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const f=[...box.querySelectorAll('img')],caps=heroPics();let at=0;
 const ready=i=>{const e=f[i];if(e.dataset.src){e.src=e.dataset.src;delete e.dataset.src}return e};
 const label=()=>{$('pause').textContent=paused?'Play':'Pause';$('pause').setAttribute('aria-label',(paused?'Play':'Pause')+' slideshow')};label();
 if(!paused)ready(1%f.length);
 box.toggle=()=>{paused=!paused;label();if(!paused)ready((at+1)%f.length)};
 showTimer=setInterval(()=>{if(!box.isConnected)return clearInterval(showTimer);if(paused||document.hidden)return;
  const n=(at+1)%f.length,e=ready(n);if(!e.complete||!e.naturalWidth){if(e.complete)at=n;return}
  f.forEach((x,i)=>{x.classList.toggle('on',i===n);x.classList.toggle('was',i===at);if(i===n)x.removeAttribute('aria-hidden');else x.setAttribute('aria-hidden','true')});
  at=n;$('cap').textContent=caps[n].cap;ready((n+1)%f.length)},4500)};
const home=()=>{const m=C.person;return`<section class="hero"><div><h1 tabindex="-1">${esc(m.name)}</h1><p>${esc(m.role)}</p><div class="row">${btn('go','book','Book now','class="go cta"')}<a href="#work" data-jump="work">See my work</a></div></div><div class="show" id="show" role="group" aria-label="Slideshow of recent work">${heroPics().map((x,i)=>`<img ${i?'data-src':'fetchpriority="high" class="on" src'}="${x.src}" alt="${esc(x.alt)}" ${i?'aria-hidden="true"':''}>`).join('')}<p id="cap">${esc(heroPics()[0].cap)}</p>${btn('pause','','Pause','id="pause"')}</div></section>
 <div id="work">${C.projects.map((p,i)=>`<section class="project" aria-label="${esc(p.title)}"><div class="wrap head"><div><h2>${esc(p.title)}</h2>${p.place?`<p>${esc(p.place)}</p>`:''}</div><div class="row"><span class="count" aria-live="polite">1 of ${p.photos.length}</span>${btn('slide',i+',-1','←','aria-label="Previous photo"')}${btn('slide',i+',1','→','aria-label="Next photo"')}</div></div>
  <div class="reel${p.photos.every(x=>x.h>x.w)?' tall':''}" data-reel="${i}" tabindex="0" role="group" aria-label="Project photos, swipe to see more">${p.photos.map(slide).join('')}</div><div class="wrap">${btn('like',i,esc(p.button),'class="go cta"')}</div></section>`).join('')}</div>
 <section class="wrap about"><div><h2>About me</h2>${m.about.map(t=>`<p>${esc(t)}</p>`).join('')}</div><div><h2>What you can expect</h2><dl>${m.values.map(([t,d])=>`<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></div></section>
 <section class="closing"><div class="wrap"><h2>Ready to start your project?</h2>${btn('go','book','Book now','class="go"')}</div></section>`};
// Highlights whichever photo is in the middle and keeps the counter right.
const watchReels=()=>{for(const r of document.querySelectorAll('.reel')){const f=[...r.children],c=r.parentElement.querySelector('.count');let q=0;
 const mark=()=>{q=0;const b=r.getBoundingClientRect(),end=r.scrollLeft>=r.scrollWidth-r.clientWidth-4,mid=b.left+b.width/2;let best=0,d=1e9;
  f.forEach((e,i)=>{const x=e.getBoundingClientRect(),n=Math.abs(x.left+x.width/2-mid);if(n<d){d=n;best=i}});if(r.scrollLeft<4)best=0;else if(end)best=f.length-1;
  if(r.dataset.at!==String(best)){r.dataset.at=best;f.forEach((e,i)=>{e.classList.toggle('on',i===best);if(i!==best)e.querySelector('video')?.pause()});const t=`${best+1} of ${f.length}`;if(c.textContent!==t)c.textContent=t}};
 r.addEventListener('scroll',()=>{q||=requestAnimationFrame(mark)},{passive:true});mark()}};
const alertBox=()=>{const a=window.ALERTS;if(!a)return'';
 if(a.on())return`<p class="mute small">Alerts are on for this phone. ${btn('alertstest','','Send a test','class="text"')} ${btn('alertsoff','','Turn off','class="text"')}</p>`;
 return`<div class="offer alerts"><h3>Get an alert when a client books or messages</h3>${!a.supported()?'<p>This browser can’t show alerts. On a Pixel, open this page in Chrome. On an iPhone, add it to the Home Screen first.</p>':a.blocked()?'<p>Notifications are blocked. Allow them for this site in Chrome’s site settings, then reopen this page.</p>':btn('alertson','','Turn on alerts','class="go"')}</div>`};
// Adds up where clients say they came from.
const sourceSum=()=>{const n={};for(const j of D.jobs)if(j.source)n[j.source]=(n[j.source]||0)+1;const l=Object.entries(n).sort((a,b)=>b[1]-a[1]);return l.length?`<h2>How clients found you</h2><p>${l.map(([k,v])=>`${esc(k)}: ${v}`).join(' · ')}</p>`:''};
const V={
 home,
 book:()=>`<h1 tabindex="-1">What do you need done?</h1><p class="mute">Pick a trade to start booking.</p><div class="trades">${Object.entries(TRADES).map(([k,t])=>btn('trade',k,`<svg viewBox="0 0 24 24" aria-hidden="true">${t.art}</svg><span>${t.name}</span>`)).join('')}</div>`,
 tasks:()=>`<h1 tabindex="-1">${trade(U.draft.trade)}</h1><p class="mute">Which job is it? Every job is priced by quote.</p><div class="tasks">${TRADES[U.draft.trade].tasks.map(t=>btn('task',t,t,`class="pick" ${on(t===U.draft.task)}`)).join('')}</div><div class="end">${btn('go','book','Back','class="text"')}</div>`,
 times:()=>{U.day??=firstFree(clampH(U.draft.hours));return`<h1 tabindex="-1">How long, and when?</h1><p class="mute">${esc(trade(U.draft.trade))}: ${esc(U.draft.task)}. We suggest ${hrsText(guess(U.draft.trade,U.draft.task))}, but you can change it. For a longer job, book the first day and we’ll plan the rest in chat.</p>
  ${like()}${hoursIn()}<div class="status quote" id="quote">${Q.quote()}</div>
  <h2>When are you available?</h2><p class="mute">Add every start time that works. We’ll confirm one of them.</p><div id="tapebox">${Q.tapebox()}</div>
  <div class="add"><div>${timeIn('Start time on '+esc(dayName(U.day)))}</div>${btn('addslot','','Add this time')}</div><p class="mute small" id="when" style="margin-top:8px">${Q.when()}</p>
  <div id="picked">${Q.picked()}</div><div class="end">${btn('next','','Next: photos and details','class="go"')}${btn('go','tasks','Back','class="text"')}</div>`},
 details:()=>{const d=U.draft;return`<h1 tabindex="-1">Show us the job</h1><p class="mute">${esc(trade(d.trade))}: ${esc(d.task)}, ${hrsText(clampH(d.hours))}. ${QUOTE}.</p>
  <h2>Photos</h2><label class="file">Add photos<input type="file" id="photos" accept="image/*" multiple></label> <span class="mute small">Up to 6</span>${d.photos.length?`<div class="pics">${d.photos.map((p,i)=>`<div><img src="${esc(p)}" alt="Job photo ${i+1}">${btn('unpic',i,'×',`aria-label="Remove photo ${i+1}"`)}</div>`).join('')}</div>`:''}
  <fieldset><legend>Where is the work?</legend>${choices('where',['Indoors','Outdoors','Both'],d.where)}</fieldset>
  <fieldset><legend>What kind of place?</legend>${choices('place',['House','Apartment','Business','New build'],d.place)}</fieldset>
  ${field('title','Job title (optional)','maxlength="120" placeholder="Bedroom door won’t close"')}<label for="note">What needs to be done?</label><textarea id="note" data-d="note" rows="3" maxlength="1500">${esc(d.note)}</textarea>
  <div class="two">${field('name','Your name','autocomplete="name" maxlength="80"')}${field('phone','Mobile number','type="tel" autocomplete="tel" maxlength="30"')}${field('address','Job address','autocomplete="street-address" maxlength="160"')}${pickr('source','How did you hear about me? (optional)',options(C.sources.map(x=>[x,x]),d.source,'Choose'))}</div>
  <div class="end">${btn('submit','','Send request','class="go"')}${btn('go','times','Back','class="text"')}</div>`},
 add:()=>{const d=U.draft;return`<h1 tabindex="-1">Add a job</h1><p class="mute">For work you’ve already arranged. It goes straight into your schedule.</p>
  ${field('title','Title','maxlength="120"')}<label for="note">Description</label><textarea id="note" data-d="note" rows="3" maxlength="1500">${esc(d.note)}</textarea>
  <div class="two">${pickr('trade','Service type',options(Object.entries(TRADES).map(([k,t])=>[k,t.name]),d.trade,'Choose'))}${pickr('task','Task',options((TRADES[d.trade]?.tasks||[]).map(t=>[t,t]),d.task,d.trade?'Choose':'Pick a service first'),d.trade?'':'disabled')}
  ${field('date','Date',`type="date" min="${ahead(0)}" max="${ahead(60)}"`)}<div>${timeIn('Start time')}</div><div>${hoursIn()}</div></div><p class="mute small" id="when" style="margin-top:8px">${Q.when()}</p><div class="two">
  ${field('name','Client name','maxlength="80" autocomplete="off"')}${field('phone','Client phone (optional)','type="tel" maxlength="30" autocomplete="off"')}</div>${field('address','Address','maxlength="160" autocomplete="off"')}
  <div class="end">${btn('addjob','','Add to schedule','class="go"')}</div>`},
 list:()=>{const js=[...D.jobs].sort((a,b)=>b.msgs.at(-1).id-a.msgs.at(-1).id);return`<h1 tabindex="-1">${PRO?'Requests':'My bookings'}</h1>${PRO?alertBox():''}${js.length?`<div class="list">${js.map(j=>{const n=unread(j),m=j.msgs.at(-1);return btn('open',j.id,`<span>${esc(PRO?j.name:trade(j.trade))}: ${esc(jobName(j))}${n?`<span class="n">${n}</span>`:''}</span><span class="tag ${j.status}">${{new:PRO?'Needs a time':'Waiting',booked:'Booked',cancelled:'Cancelled'}[j.status]}</span><small>${esc(j.booked?slotName(j.booked,j.hours):m.text||(m.offer?'Suggested '+slotName(m.offer,j.hours):'Photo'))}</small>`)}).join('')}</div>`:PRO?'<p class="mute">No requests yet. Send clients your booking link:</p><p class="link">'+esc(new URL('../book/',location.href).href)+'</p>':`<p class="mute">No bookings on this phone yet.</p>${btn('go','book','Book a job','class="go"')}`}${PRO?sourceSum():''}`},
 chat:()=>{const j=job(),open=j.status!=='cancelled',num=j.phone.replace(/[^\d+]/g,'');
  return`${btn('go','list',PRO?'All requests':'All bookings','class="text"')}<h1 tabindex="-1">${esc(PRO&&!j.title?j.name:jobName(j))}</h1><div class="chat" style="margin-top:18px"><section>
  <dl>${PRO?`<dt>Client</dt><dd>${esc(j.name)}</dd>`:''}<dt>Service</dt><dd>${esc(trade(j.trade))}: ${esc(j.task)}</dd>${j.setting?`<dt>Setting</dt><dd>${esc(j.setting)}, ${esc(j.place.toLowerCase())}</dd>`:''}<dt>Time needed</dt><dd>${hrsText(j.hours)}</dd><dt>Price</dt><dd>${PRO?'By quote. Send your price in the chat.':'By quote. We’ll send it in the chat.'}</dd><dt>Address</dt><dd>${esc(j.address)}</dd>${j.phone?`<dt>Phone</dt><dd>${esc(j.phone)}</dd>`:''}${j.note?`<dt>Description</dt><dd>${esc(j.note)}</dd>`:''}${PRO&&j.source?`<dt>Heard about you from</dt><dd>${esc(j.source)}</dd>`:''}<dt>Photos</dt><dd>${j.photos.length?`<div class="pics">${j.photos.map((p,i)=>`<div>${pic(j,p,'Job photo '+(i+1))}</div>`).join('')}</div>`:'None added'}</dd><dt>Client is free</dt><dd>${j.slots.map(k=>esc(slotName(k,j.hours))).join('<br>')}</dd></dl>
  ${PRO?!num?'':`<p class="contact" style="margin-top:10px"><a href="tel:${esc(num)}">Call</a><a href="sms:${esc(num)}?body=${encodeURIComponent('New message about your job ('+jobName(j)+'): '+linkFor(j))}">Text them the chat link</a></p>`:`<p style="margin-top:14px">${btn('copy',j.id,'Copy private link to this chat','class="text"')}<br><span class="mute small">Save it to get back here from any phone. Anyone with it can read this chat.</span></p>`}
  ${open?`<p>${btn('cancel',j.id,U.sure===j.id?'Tap again to cancel it':'Cancel this job','class="text"')}</p>`:''}</section><div>
  <div id="state">${P.state(j)}</div><div class="log" id="log" tabindex="0" aria-label="Messages">${P.log(j)}</div>
  ${open?`<form class="send" id="send"><label class="file">Photo<input type="file" id="chatpic" accept="image/*" aria-label="Send a photo"></label><input id="msg" aria-label="Message" placeholder="Message" autocomplete="off" maxlength="1500" value="${esc(U.typed[j.id]||'')}"><button class="go">Send</button></form>`:''}<div id="offerbox">${P.offerbox(j)}</div></div></div>`},
 week:()=>{const later=D.jobs.filter(j=>j.booked&&j.booked.slice(0,10)>ahead(14)).sort((a,b)=>date(a.booked)-date(b.booked));return`<h1 tabindex="-1">My schedule</h1><p class="mute">Tap an open time to block it so clients can’t pick it. Tap a booking to open the chat.</p><div class="week">${Array.from({length:15},(_,i)=>ahead(i)).map(d=>`<div><span><b>${date(d).toLocaleDateString('en',{weekday:'short'})}</b><br>${date(d).toLocaleDateString('en',{month:'short',day:'numeric'})}</span>${sunday(d)?'<span class="mute" style="grid-column:2/-1">Closed Sundays</span>':week(d)}</div>`).join('')}</div>${later.length?`<h2>Later</h2><div class="list">${later.map(j=>btn('open',j.id,`<span>${esc(j.name)}: ${esc(jobName(j))}</span><small>${esc(slotName(j.booked,j.hours))}</small>`)).join('')}</div>`:''}`},
 login:()=>`<h1 tabindex="-1">Sign in</h1><form id="login" class="login"><label for="email">Email</label><input id="email" type="email" autocomplete="username" required><label for="pass">Password</label><input id="pass" type="password" autocomplete="current-password" required><button class="go">Sign in</button></form>`
};
function hydrate(){for(const i of document.querySelectorAll('img[data-p]:not([src])')){const id=i.dataset.p,j=D.jobs.find(x=>x.id===i.dataset.j);if(!j)continue;
 if(seenPics.has(id)){i.src=seenPics.get(id);continue}if(i.dataset.b)continue;i.dataset.b=1;
 rpc('get_photo',{p_job:j.id,p_token:tok(j),p_id:id}).then(s=>{if(s){seenPics.set(id,s);document.querySelectorAll(`img[data-p="${CSS.escape(id)}"]`).forEach(x=>x.src=s)}}).catch(()=>{delete i.dataset.b})}}
function render(move,soft){
 $('brand').textContent=C.name;const so=$('signout');if(so)so.hidden=!auth;
 if(PRO&&!auth){if(!$('login'))$('app').innerHTML=V.login();return}
 document.body.dataset.view=U.view;
 if(!ready&&U.view!=='home'){$('app').innerHTML=`<p class="mute">${esc(problem||'Loading…')}</p>`;return}
 if(soft&&problem&&U.view!=='home')toast(problem);
 if(U.view==='chat'&&!job())U.view='list';
 if(!V[U.view]||(['tasks','times','details'].includes(U.view)&&!TRADES[U.draft.trade]))U.view=PRO?'list':'home';
 if(U.view==='chat'&&!document.hidden){const j=job(),n=j.msgs.at(-1).id;if(j['seen_'+ME]<n){j['seen_'+ME]=n;rpc('mark_seen',{p_job:j.id,p_token:tok(j),p_id:n}).catch(()=>{})}}
 const a=document.activeElement,typing=a?.matches?.('input,textarea');
 if(soft&&((U.view==='add'&&$('title'))||(typing&&U.view==='times'))){refreshParts();return}
 if(soft&&typing&&U.view==='details')return;
 if(soft&&['msg','start'].includes(a?.id)&&U.view==='chat'&&job().status!=='cancelled'){const j=job();for(const k of['state','log','offerbox']){if(k==='offerbox'&&a.id==='start')continue;const h=P[k](j);if($(k).dataset.h!==h){$(k).innerHTML=h;$(k).dataset.h=h}}$('log').scrollTop=1e9;hydrate();return}
 const key=a?.id?'#'+a.id:a?.dataset?.a?`[data-a="${a.dataset.a}"][data-v="${CSS.escape(a.dataset.v)}"]`:'',sx=document.querySelector('.tape')?.scrollLeft||0;
 const n=D.jobs.reduce((s,j)=>s+unread(j),0),badge=n?`<span class="n">${n}</span>`:'';
 document.title=(n?`(${n}) `:'')+(PRO?'My jobs':C.name);
 const tabs=PRO?[['list','Requests'+badge],['week','Schedule'],['add','Add job']]:[['book','Book'],['list','My bookings'+badge]];
 const cur=U.view==='chat'?'list':['tasks','times','details'].includes(U.view)?'book':U.view;
 const nav=tabs.map(([v,l])=>btn('go',v,l,on(v===cur))).join('');document.body.dataset.view=U.view;
 if(!PRO)$('nav').innerHTML=nav;
 if(soft&&U.view==='home'&&document.querySelector('.hero'))return;
 $('app').innerHTML=(PRO?`<nav aria-label="Sections">${nav}</nav>`:'')+V[U.view]();if(U.view==='home'){watchReels();runShow()}
 const tp=document.querySelector('.tape');if(tp)tp.scrollLeft=sx;
 const log=$('log');if(log)log.scrollTop=log.scrollHeight;
 if(move){scrollTo(0,0);document.querySelector('h1').focus({preventScroll:true})}else if(key)document.querySelector(key)?.focus({preventScroll:true});
 hydrate();keepUI();
}
const show=v=>{$('toast').textContent='';U.view=v;U.offer=false;U.day=null;U.sure=null;if(v!=='chat')U.job=null;render(true)};
// Each screen is a step in the browser's history, so the phone's back button works.
const go=v=>{const j=v==='chat'?U.job:null;if(history.state?.v!==v||history.state?.j!==j)history.pushState({v,j},'');show(v)};
addEventListener('popstate',e=>{if(location.hash.startsWith('#j='))return;U.job=e.state?.j||null;show(e.state?.v||(PRO?'list':'home'))});
// One action at a time, so a double tap can't send twice.
let acting=false;
const act=async f=>{if(acting)return false;acting=true;document.body.style.cursor='progress';try{await f();await pull();return true}catch(e){toast(e.message||'Something went wrong.');await pull();return false}finally{acting=false;document.body.style.cursor=''}};
const ids=j=>({p_job:j.id,p_token:tok(j)});
const startTask=(t,k)=>{const d=U.draft;if(d.trade!==t||d.task!==k){d.trade=t;d.task=k;d.hours=guess(t,k);d.slots=d.slots.filter(x=>!taken(x,d.hours))}U.time='';go('times')};
const A={
 pause:()=>$('show').toggle(),
 like:v=>{const p=C.projects[v];startTask(p.trade,p.task)},
 slide:v=>{const[i,n]=v.split(',').map(Number),r=document.querySelector(`[data-reel="${i}"]`),f=r.children,e=f[Math.max(0,Math.min(f.length-1,+r.dataset.at+n))];r.scrollTo({left:e.offsetLeft-r.offsetLeft-(r.clientWidth-e.offsetWidth)/2,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})},
 go,trade:v=>{if(U.draft.trade!==v)U.draft.task='';U.draft.trade=v;go('tasks')},
 task:v=>startTask(U.draft.trade,v),day:v=>{U.day=v;render()},
 less:()=>{const h=clampH(clampH(U.draft.hours)-.5);$('hours').value=h;setHours(h)},more:()=>{const h=clampH(clampH(U.draft.hours)+.5);$('hours').value=h;setHours(h)},
 addslot:()=>{if(addSlot())render()},unslot:v=>{U.draft.slots=U.draft.slots.filter(k=>k!==v);render()},
 next:()=>{U.draft.hours=clampH(U.draft.hours);if((U.time||!U.draft.slots.length)&&!addSlot())return;go('details')},
 where:v=>{U.draft.where=v;render()},place:v=>{U.draft.place=v;render()},unpic:v=>{U.draft.photos.splice(v,1);render()},
 submit:async()=>{const d=U.draft;for(const[k,l]of[['note','what needs to be done'],['name','your name'],['phone','your mobile number'],['address','the job address']])if(!d[k].trim()){toast('Please add '+l+'.');$(k).focus();return}
  if(d.phone.replace(/\D/g,'').length<7){toast('Please check your mobile number.');$('phone').focus();return}
  const before=d.slots.length;d.slots=d.slots.filter(k=>!taken(k,d.hours));if(!d.slots.length){go('times');return toast(before?'Those times were just taken. Please pick another.':'Please pick a time.')}
  d.token||=crypto.randomUUID();keepUI();let id;toast('Sending…');
  if(await act(async()=>{id=await rpc('create_job',{p_token:d.token,p:{source:d.source,hours:d.hours,title:d.title,name:d.name,phone:d.phone,trade:d.trade,task:d.task,slots:d.slots,setting:d.where,place:d.place,address:d.address,note:d.note,photos:d.photos}});addToken(d.token)})){U.draft={...blank(),name:d.name,phone:d.phone,address:d.address};U.job=id;go('chat')}},
 addjob:async()=>{const d=U.draft;for(const[k,l]of[['title','a title'],['trade','the service type'],['task','the task'],['date','the date'],['name','the client’s name'],['address','the address']])if(!String(d[k]||'').trim()){toast('Please add '+l+'.');$(k).focus();return}
  const h=d.hours=clampH(d.hours),s=fromInput(U.time);if(s===null){toast('Please add the start time.');$('start').focus();return}
  if(!fits(d.date,s,h))return toast(s+h>CLOSE?`A ${h}-hour job has to start by ${clock(CLOSE-h)}.`:'That time isn’t open. '+windows(d.date,h));
  d.token||=crypto.randomUUID();keepUI();const k=d.date+'|'+s;let id;
  if(await act(async()=>{id=await rpc('owner_add_job',{p_token:d.token,p_slot:k,p_label:slotName(k,h),p:{hours:h,title:d.title,name:d.name,phone:d.phone,trade:d.trade,task:d.task,address:d.address,note:d.note}})})){U.draft=blank();U.time='';U.job=id;go('chat')}},
 open:v=>{U.job=v;go('chat')},showoffer:()=>{U.offer=true;U.time='';render()},
 offer:()=>{const j=job(),s=fromInput(U.time);if(s===null){toast('Please enter a start time.');return $('start').focus()}const k=U.day+'|'+s;if(k===j.booked)return toast('It’s already booked for then.');if(!fits(U.day,s,j.hours,j.id))return toast(s+j.hours>CLOSE?`This job has to start by ${clock(CLOSE-j.hours)}.`:'That time isn’t open. '+windows(U.day,j.hours,j.id));
  return act(async()=>{await rpc('send_message',{...ids(j),p_text:'',p_offer:k});U.offer=false;U.time=''})},
 book:v=>act(async()=>{await rpc('book_slot',{...ids(job()),p_slot:v,p_label:slotName(v,job().hours)});U.offer=false}),
 cancel:()=>{const j=job();if(U.sure!==j.id){U.sure=j.id;return render()}U.sure=null;return act(()=>rpc('cancel_job',ids(j)))},
 block:v=>act(()=>rpc('block_slot',{p_slot:v,p_off:!D.off.includes(v)})),
 copy:async()=>{const l=linkFor(job());try{await navigator.clipboard.writeText(l);toast('Link copied.')}catch{toast(l)}},
 alertson:()=>act(async()=>{await window.ALERTS.enable(rpc);render()}),
 alertsoff:()=>act(async()=>{await window.ALERTS.disable(rpc);render()}),
 alertstest:()=>act(async()=>{toast(await rpc('push_test')?'Test sent. It should appear within a minute.':'No alert was sent. Turn alerts off and on again.')}),
 signout:async()=>{if(window.ALERTS?.on())await window.ALERTS.disable(rpc).catch(()=>{});setAuth(null);D={jobs:[],off:[]};ready=false;last='';seenPics.clear();U.typed={};U.job=null;U.view='list';keepUI();render(true)}
};
const shrink=f=>new Promise((ok,no)=>{const u=URL.createObjectURL(f),i=new Image();i.onload=()=>{const s=Math.min(1,1100/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*s;c.height=i.height*s;c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);let q=.72,d;do{d=c.toDataURL('image/jpeg',q);q-=.15}while(d.length>6e5&&q>.1);ok(d)};i.onerror=()=>{URL.revokeObjectURL(u);no()};i.src=u});
document.addEventListener('click',e=>{const jump=e.target.closest('[data-jump]');if(jump){e.preventDefault();$(jump.dataset.jump).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});return}const b=e.target.closest('[data-a]');if(b&&!b.disabled)A[b.dataset.a](b.dataset.v)});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='start')U.time=t.value;else if(t.id==='hours')return setHours(t.value);else if(t.dataset.d)U.draft[t.dataset.d]=t.value;else if(t.id==='msg')U.typed[U.job]=t.value;else return;keepUI()});
document.addEventListener('change',async e=>{const t=e.target;if(t.id==='hours'){t.value=U.draft.hours=clampH(t.value);return refreshParts()}if(t.id==='date')return refreshParts();if(U.view==='add'&&t.id==='trade'){U.draft.task='';return render()}if(U.view==='add'&&t.id==='task'){U.draft.hours=guess(U.draft.trade,t.value);$('hours').value=U.draft.hours;return refreshParts()}if(t.type!=='file')return;const files=[...t.files],j=job(),chat=t.id==='chatpic',d=U.draft;t.value='';
 if(!chat&&d.photos.length+files.length>6)toast('You can add up to 6 photos.');
 for(const f of files){let p;try{p=await shrink(f)}catch{toast('Couldn’t open '+f.name+'. Try a JPG or PNG.');continue}
  if(chat)await act(()=>rpc('send_message',{...ids(j),p_text:'',p_photo:p}));else if(d.photos.length<6){d.photos.push(p);render()}}});
document.addEventListener('submit',async e=>{e.preventDefault();
 if(e.target.id==='login'){const b={email:$('email').value.trim(),password:$('pass').value};try{setAuth(await http('/auth/v1/token?grant_type=password',b));render();await pull()}catch(x){toast(x.message)}return}
 const j=job(),s=$('msg').value.trim();if(!s)return;
 if(await act(()=>rpc('send_message',{...ids(j),p_text:s}))){U.typed[j.id]='';keepUI();if($('msg')&&U.job===j.id)$('msg').value=''}$('msg')?.focus()});
if(!PRO&&C.email){$('mail').href=`mailto:${C.email}?subject=${encodeURIComponent('Question for '+C.name)}`;$('mailtext').textContent=C.email;$('contact').hidden=false}
if(!C.url||!C.key){$('brand').textContent=C.name;$('app').innerHTML='<h1>Almost ready</h1><p>Online booking isn’t connected yet.</p>'}
else{linkIn();history.replaceState({v:U.view,j:U.job},'');render();pull();setInterval(()=>{if(!document.hidden&&!acting)pull()},6000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)pull()});addEventListener('hashchange',()=>{linkIn();pull()})}
}
