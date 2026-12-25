// Offline-ready Service Worker for AI Innovation Digital Project Magazine.
// Caches app shell, fonts, and static assets for smooth offline reading once loaded.
const CACHE_NAME = 'ai-innovation-magazine-v2';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/images/ai-innovation-cover.jpg',
  '/images/robot-cover-photo.jpg',
  '/images/template-preview-thumb.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Skip Vite HMR websocket/dev internals
  if (url.pathname.startsWith('/@') || url.pathname.includes('node_modules')) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && (url.origin === self.location.origin || url.hostname.includes('fonts.g'))) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
