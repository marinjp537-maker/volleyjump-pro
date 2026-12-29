const CACHE_NAME = 'volleyjump-v3';
const LOCAL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/config.js',
  './js/db.js',
  './js/cloud.js',
  './js/charts.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(LOCAL_ASSETS))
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
  const url = event.request.url;
  // Nunca cachear llamadas de sincronización a Supabase / Firestore
  if (
    event.request.method !== 'GET' ||
    url.includes('supabase.co') ||
    url.includes('firestore.googleapis.com')
  ) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && (url.startsWith(self.location.origin) || url.includes('cdn.jsdelivr.net'))) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => cached);
    })
  );
});
