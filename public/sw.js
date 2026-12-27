// ArixCLAT V11 Service Worker — Offline App Shell + Safe Network-First API Policy
const CACHE_NAME = 'arixclat-v11-shell-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/css/styles.css',
  '/js/app.js',
  '/js/api.js',
  '/js/charts.js',
  '/js/importParser.js',
  '/js/markdown.js',
  '/js/views/dashboard.js',
  '/js/views/command.js',
  '/js/views/syllabus.js',
  '/js/views/dailyPulse.js',
  '/js/views/mocks.js',
  '/js/views/revision.js',
  '/js/views/currentAffairs.js',
  '/js/views/errors.js',
  '/js/views/analytics.js',
  '/js/views/vault.js',
  '/js/views/reports.js',
  '/js/views/settings.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL).catch(() => {})).then(() => self.skipWaiting())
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
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache authenticated API responses in Service Worker CacheStorage (privacy & freshness)
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Stale-while-revalidate for same-origin app shell static assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const net = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached || caches.match('/index.html'));
        return cached || net;
      })
    );
  }
});
