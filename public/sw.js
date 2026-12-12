self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{const n=e.data?.json()||{};e.waitUntil(self.registration.showNotification(n.title||'Saqina House',{body:n.body,icon:'/icon-192.png?v=rose'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.openWindow('/#orders'))});
