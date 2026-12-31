/* Jornada TC — Service Worker (PWA)
   - Navegações (HTML): network-first, com cache de reserva.
   - Estáticos locais (css/js/ícones): cache-first com atualização em segundo plano.
   - CDNs (Tailwind, Font Awesome, fontes): stale-while-revalidate.
   - /api/ e /socket.io/: nunca cacheados (dados e tempo real sempre da rede). */

const CACHE = 'jornada-tc-v1';
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/css/app.css',
  '/js/common.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon-180.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const STATIC_EXT = /\.(css|js|png|jpg|jpeg|svg|webp|ico|woff2?|ttf|webmanifest)$/i;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Dados e tempo real: sempre da rede.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;

  // Navegações: network-first com reserva em cache.
  if (req.mode === 'navigation') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('/')))
    );
    return;
  }

  // Estáticos locais: cache-first.
  if (url.origin === self.location.origin && STATIC_EXT.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
        }
        return res;
      }))
    );
    return;
  }

  // CDNs de terceiros: stale-while-revalidate.
  if (url.origin !== self.location.origin) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
        }
        return res;
      }))
    );
  }
});
