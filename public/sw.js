// Blue Farm File Transfer - Service Worker
// Provides the "installable" requirement for browsers (Chrome/Android/Desktop).
// Uses NETWORK-FIRST for the app shell so updates (bug fixes, new features)
// always show immediately instead of being served from a stale cache.
// Falls back to cache only when there is no network (offline).

const CACHE_NAME = 'blue-farm-shell-v11';
const APP_SHELL = [
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/logo.png',
  '/icon-any-192.png',
  '/icon-any-512.png',
  '/manifest.json'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL).catch(function () {
        // Ignore individual asset failures so install never blocks
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) { return key !== CACHE_NAME; })
          .map(function (key) { return caches.delete(key); })
      );
    })
  );
  self.clients.claim();
});

// Endpoints that must always be fresh (never served from cache)
const LIVE_PATHS = ['/inbox', '/outbox', '/upload', '/upload-progress', '/files', '/download', '/voice', '/print', '/delete', '/login', '/change-password', '/users'];

self.addEventListener('fetch', function (event) {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET' || LIVE_PATHS.some(function (p) { return url.pathname.startsWith(p); })) {
    // Always go straight to the network for live/dynamic data
    event.respondWith(fetch(event.request));
    return;
  }

  // App shell: NETWORK-FIRST so fixes/updates are picked up immediately.
  // Only falls back to the cache if the network is unavailable (offline).
  event.respondWith(
    fetch(event.request).then(function (response) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, copy); });
      return response;
    }).catch(function () {
      return caches.match(event.request);
    })
  );
});
