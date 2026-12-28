// Network first, so updates show up; the cache is only for being offline.
const CACHE = 'reset-v2';
const FILES = ['./', 'src/style.css', 'src/app.js', 'src/logic.js', 'src/store.js', 'src/dom.js', 'src/charts.js', 'manifest.webmanifest', 'icons/192.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.delete('journey-v1').then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(request.url, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(request.url, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(request.url)) ?? Response.error()),
  );
});
