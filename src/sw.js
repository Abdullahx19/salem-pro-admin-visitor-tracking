/* SalimTrx service worker — network first, cache as offline fallback.
   Only same-origin GETs are cached; Supabase data always goes to the network. */
const CACHE_NAME = 'salimtrx-v13';
const CORE = ['/', '/index.html', '/content.json', '/assets/site.css?v=3', '/assets/games.css?v=9', '/assets/ocean.css?v=3', '/assets/shared.js?v=2', '/assets/app.js?v=5', '/assets/games.js?v=13', '/assets/studio.js?v=2', '/assets/arcade.js?v=6', '/assets/isle.js?v=1', '/assets/island.js?v=1', '/manifest.json', '/pic/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(CORE)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/admin')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('/index.html')))
  );
});
