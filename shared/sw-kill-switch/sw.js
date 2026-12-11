// shared: sw-kill-switch v1.0.0 (tamer196/tamer196.github.io/shared)
// sw.js: kill switch (PORT-52 SEC-06). Deploy at the exact path of the worker that was registered.
// Never deployed unless the runbook "07 Release > Service-worker kill-switch runbook" is used.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.registration.unregister();
    const windows = await self.clients.matchAll({ type: 'window' });
    for (const client of windows) client.navigate(client.url);
  })());
});
