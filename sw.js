/**
 * LuminaMap — Offline Service Worker (PWA)
 * Strategy: Network-First with Offline Cache Fallback.
 * - Online: always pulls fresh updates pushed to GitHub and updates the local cache.
 * - Offline (outdoors with no Wi-Fi): serves the complete app seamlessly from cache.
 */

const CACHE_NAME = 'luminamap-app-v14';

const APP_SHELL = [
  './',
  './index.html',
  './output.html',
  './animator.html',
  './manifest.json',
  './icons/icon.svg',
  './css/studio.css',
  './js/app.js',
  './js/output.js',
  './js/animator.js',
  './js/color-picker.js',
  './js/custom-animations.js',
  './js/state.js',
  './js/sync.js',
  './js/warping.js',
  './js/shaders.js',
  './js/physics-tricks.js',
  './js/webgl-renderer.js',
  './js/mp4-exporter.js',
  './js/animations/index.js',
  './js/animations/utils.js',
  './js/animations/window-bounce.js',
  './js/animations/sill-waterfall.js',
  './js/animations/laser-ricochet.js',
  './js/animations/holiday-snowdrift.js',
  './js/animations/holiday-ornaments.js',
  './js/animations/holiday-fireworks.js',
  './js/animations/gingerbread-frosting.js',
  './js/animations/gingerbread-gumdrops.js',
  './js/animations/gingerbread-canes.js',
  './js/animations/christmas-wonderland.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        APP_SHELL.map((url) =>
          fetch(url, { cache: 'no-cache' })
            .then((res) => (res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((networkRes) => {
        if (networkRes && networkRes.ok && networkRes.type === 'basic') {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return networkRes;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Offline', { status: 503 });
        })
      )
  );
});
