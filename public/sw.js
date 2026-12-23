// Ne met pas en cache de pages ou de réponses personnelles.
// Pas de notifications ni de disponibilité hors ligne promises en V0.1.
self.addEventListener("install", event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event=>{
  if(event.request.mode==="navigate"){
    event.respondWith(fetch(event.request).catch(()=>new Response(
      "Dams Calendar : connexion Internet requise.",
      {status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}}
    )));
  }
});
