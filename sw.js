/* JobZone push service worker — show + open notifications */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: 'JobZone', body: e.data ? e.data.text() : 'New jobs for you' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'JobZone', {
    body: d.body || '', icon: '/android-chrome-192x192.png', badge: '/favicon-192x192.png',
    data: { url: d.url || '/' }, tag: d.tag || 'jobzone'
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(clients.matchAll({ type: 'window' }).then(list => {
    for (const c of list) { if ('focus' in c) { c.focus(); if (url !== '/') c.location.href = url; return; } }
    if (clients.openWindow) return clients.openWindow(url);
  }));
});
