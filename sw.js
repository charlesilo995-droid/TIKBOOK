self.addEventListener("install",event=>{self.skipWaiting()});
self.addEventListener("activate",event=>{event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith("tikbook-shell-")&&key!==TIKBOOK_CACHE).map(key=>caches.delete(key)));await self.clients.claim()})())});
self.addEventListener("notificationclick",event=>{event.notification.close();event.waitUntil((async()=>{const list=await self.clients.matchAll({type:"window",includeUncontrolled:true});for(const client of list){if("focus" in client)return client.focus()}if(self.clients.openWindow)return self.clients.openWindow("/")})())});
self.addEventListener("push",event=>{let data={title:"TIKBOOK",body:"You have new activity."};try{if(event.data)data={...data,...event.data.json()}}catch{}event.waitUntil(self.registration.showNotification(data.title||"TIKBOOK",{body:data.body||"You have new activity.",icon:"/favicon.ico",badge:"/favicon.ico",data:{url:data.url||"/"}}))});

const TIKBOOK_CACHE="tikbook-shell-v2";
self.addEventListener("fetch",event=>{
 const request=event.request;if(request.method!=="GET")return;
 const url=new URL(request.url);if(url.origin!==self.location.origin)return;
 event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(TIKBOOK_CACHE).then(cache=>cache.put(request,copy)).catch(()=>{})}return response}).catch(async()=>await caches.match(request)||Response.error()));
});
