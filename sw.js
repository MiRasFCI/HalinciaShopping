// VERSION to skrót treści plików z ASSETS. Po zmianie plików: npm run stamp (test pilnuje zgodności).
const PREFIX = 'halincia-shopping-';
const VERSION = 'daa9b717fcc9';
const CACHE = PREFIX + VERSION;
const ASSETS = [
  './',
  'styles.css',
  'store.js',
  'products.js',
  'app.js',
  'manifest.json',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload' omija pamięć HTTP, żeby nie zapisać starej wersji plików.
    await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Domena jest wspólna dla innych stron konta, więc usuwamy tylko własne stare wersje.
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return cached ?? fetch(request);
  })());
});
