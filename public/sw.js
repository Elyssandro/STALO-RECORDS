const CACHE_NAME = 'stalo-records-ui-v1';
const SHELL_ASSETS = ['/', '/manifest.webmanifest', '/icon.svg', '/pwa-192x192.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache audio media streams offline without explicit authorization
  if (request.destination === 'audio' || url.pathname.startsWith('/api/')) {
    return;
  }

  // Cache-first for static fonts & visual assets
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com' ||
    request.destination === 'image' ||
    request.destination === 'style'
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((resp) => {
            if (resp && resp.status === 200) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return resp;
          })
      )
    );
    return;
  }

  // Network-first for navigation / app shell
  event.respondWith(
    fetch(request).catch(() => caches.match(request).then((c) => c || caches.match('/')))
  );
});
