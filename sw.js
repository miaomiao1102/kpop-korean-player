/* Kpop歌词学韩语 PWA service worker.
 * Deliberately conservative:
 * - Page navigations (index.html): network-first, so a fresh deploy is
 *   picked up immediately; the cached copy is only an offline fallback.
 * - Icons + manifest: cache-first (they rarely change).
 * - Everything else (API, QQ, invite-code, audio, cross-origin, non-GET)
 *   is left completely alone — no respondWith, no caching.
 * Bump VERSION when the icon set or this strategy changes. */
const VERSION = 'v1';
const CACHE = `kpop-pwa-${VERSION}`;
const STATIC_FILES = [
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'maskable-512.png',
  'apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(STATIC_FILES))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Page load: network-first so deploys land at once, cache as fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('./', copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match('./', { ignoreSearch: true })
            .then((cached) => cached || Response.error()),
        ),
    );
    return;
  }

  // Icons + manifest only: cache-first, fill cache on first fetch.
  const file = url.pathname.split('/').pop();
  if (STATIC_FILES.includes(file)) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
  // All other same-origin requests (API/QQ/invite/audio): untouched.
});
