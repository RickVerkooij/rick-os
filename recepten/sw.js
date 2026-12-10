const CACHE_PREFIX = 'recepten-shell-';
const CACHE = CACHE_PREFIX + 'v2';
const shell = new URL('./index.html', self.registration.scope).href;
const files = [
  './index.html',
  './style.css',
  './app.js',
  './backup.js',
  './manifest.webmanifest',
  './icons/recepten-180.png',
  './icons/recepten-192.png',
  './icons/recepten-512.png'
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(files.map(url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isAppPage = request.mode === 'navigate' &&
    (url.origin + url.pathname === self.registration.scope || url.origin + url.pathname === shell);
  if (!isAppPage && !files.includes(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(isAppPage ? shell : request) || fetch(request);
  })());
});
