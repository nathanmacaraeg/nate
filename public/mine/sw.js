// Shows an alert when the database pings this phone. The ping carries no details, so nothing private
// passes through Google's push service or shows on a locked screen.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>e.waitUntil(self.registration.showNotification('New activity in My jobs',{
 body:'A client sent a request, a message or an answer. Tap to open.',icon:'icon-192.png',tag:'jobs',renotify:true,vibrate:[200,100,200]})));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
 const open=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(c=>c.url.startsWith(self.registration.scope));
 if(open)return open.focus();return self.clients.openWindow(self.registration.scope)})())});
