// ArixCLAT V11.1 PWA Service Worker — Explicit Full App-Shell Precache
// Explicitly precaches ALL imported JS modules and views for reliable offline navigation.
// Strictly bypasses /api/* requests so live/authenticated user data is NEVER cached by SW.

const CACHE_NAME = 'arixclat-v11-1-shell';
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
  '/js/scene3d.js',
  '/js/views/analyst.js',
  '/js/views/analytics.js',
  '/js/views/ascent.js',
  '/js/views/command.js',
  '/js/views/currentAffairs.js',
  '/js/views/dailyPulse.js',
  '/js/views/dashboard.js',
  '/js/views/errors.js',
  '/js/views/library.js',
  '/js/views/mocks.js',
  '/js/views/practiceLab.js',
  '/js/views/reports.js',
  '/js/views/revision.js',
  '/js/views/settings.js',
  '/js/views/syllabus.js',
  '/js/views/tutor.js',
  '/js/views/vault.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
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

  // Never cache API calls or cross-origin requests
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Network-first for HTML navigations so latest index.html loads when online, falling back to cache offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Stale-while-revalidate for static app shell assets & JS modules
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
