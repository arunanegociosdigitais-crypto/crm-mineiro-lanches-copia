self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
  event.waitUntil(Promise.all([
    self.registration.showNotification("Mineiro Lanches · Nova entrega",{body:"Uma nova ordem de serviço chegou. Abra sua central de entregas.",icon:"/favicon.png",badge:"/favicon.png",tag:"mineiro-delivery",renotify:true,silent:false,vibrate:[200,80,200],data:{url:"/"}}),
    self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>clients.forEach(client=>client.postMessage({type:"mineiro-delivery-push"})))
  ]));
});
self.addEventListener("notificationclick",event=>{event.notification.close();event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{const client=clients.find(c=>new URL(c.url).origin===self.location.origin);return client?client.focus():self.clients.openWindow("/");}));});
