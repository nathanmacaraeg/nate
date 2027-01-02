// Phone alerts. This phone makes its own key, which never leaves it, and signs short-lived passes in
// advance. The database uses those passes to ping the phone. They are topped up whenever the app is opened.
window.ALERTS=(()=>{
const STEP=43200,COUNT=180; // one pass per 12 hours, 90 days ahead
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const text=o=>b64(new TextEncoder().encode(JSON.stringify(o)));
const store=(mode,f)=>new Promise((ok,no)=>{const r=indexedDB.open('bk-alerts',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>no(r.error);
 r.onsuccess=()=>{const q=f(r.result.transaction('k',mode).objectStore('k'));q.onsuccess=()=>{ok(q.result);r.result.close()};q.onerror=()=>no(q.error)}});
const keys=async()=>{let k=await store('readonly',s=>s.get('pair'));if(!k){k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);await store('readwrite',s=>s.put(k,'pair'))}return k};
const passes=async(key,aud)=>{const head=text({typ:'JWT',alg:'ES256'}),now=Math.floor(Date.now()/1e3/STEP),list=Array.from({length:COUNT},(_,i)=>now+i);
 return Object.fromEntries(await Promise.all(list.map(async n=>{const body=head+'.'+text({aud,exp:(n+1)*STEP+21600,sub:location.origin+location.pathname});
  return[n,body+'.'+b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(body)))]})))};
const supported=()=>'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const wanted=()=>{try{return localStorage.getItem('bk-alerts')==='on'}catch{return false}};
const want=v=>{try{if(v)localStorage.setItem('bk-alerts','on');else localStorage.removeItem('bk-alerts')}catch{/* storage blocked */}};
const connect=async rpc=>{
 await navigator.serviceWorker.register('sw.js');const reg=await navigator.serviceWorker.ready,k=await keys(),pub=await crypto.subtle.exportKey('raw',k.publicKey);
 let sub=await reg.pushManager.getSubscription();
 if(sub&&b64(sub.options.applicationServerKey)!==b64(pub)){await sub.unsubscribe();sub=null}
 sub??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pub});
 await rpc('push_save',{p_endpoint:sub.endpoint,p_key:b64(pub),p_tokens:await passes(k.privateKey,new URL(sub.endpoint).origin)})};
return{supported,blocked:()=>supported()&&Notification.permission==='denied',on:()=>supported()&&wanted()&&Notification.permission==='granted',
 async enable(rpc){if(await Notification.requestPermission()!=='granted')throw{message:'Alerts are blocked for this site. Allow notifications in Chrome’s site settings, then try again.'};
  try{await connect(rpc)}catch(e){if(/push_save/.test(e.message))throw{message:'Alerts need the latest setup code. Run it in Supabase, then try again.'};throw e.message&&!(e instanceof Error)?e:{message:'This phone couldn’t turn on alerts. Please try again.'}}want(true)},
 refresh(rpc){return this.on()?connect(rpc):Promise.resolve()},
 async disable(rpc){want(false);const reg=await navigator.serviceWorker.getRegistration('./'),sub=await reg?.pushManager.getSubscription();if(sub){try{await rpc('push_remove',{p_endpoint:sub.endpoint})}finally{await sub.unsubscribe()}}}};
})();
