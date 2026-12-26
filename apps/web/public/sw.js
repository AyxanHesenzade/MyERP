// Yalnız bildiriş üçündür. Heç nə keşləmir ki, köhnə versiya telefonda qalmasın.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  const { title = 'Ayxan ERP', body = '', url = '/' } = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(title, { body, icon: '/icon-192.png', tag: 'erp', data: { url } }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open) return open.focus();
    return self.clients.openWindow(e.notification.data?.url ?? '/');
  })());
});
