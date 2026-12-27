
const CACHE='krikbuzz-shell-v2';
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/','/manifest.webmanifest','/icon.svg']))));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const u=new URL(e.request.url);if(u.origin!==location.origin)return;
 e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{
  if(r.ok)caches.open(CACHE).then(c=>c.put(e.request,r.clone()));return r;
 }).catch(()=>hit||new Response('Offline',{status:503}))));
});
self.addEventListener('push',e=>{
 const d=e.data?e.data.json():{};
 e.waitUntil(self.registration.showNotification(d.title||'Krikbuzz Live',{
  body:d.body||'A wicket or match update just happened.',icon:'/icon.svg',badge:'/icon.svg'
 }));
});
