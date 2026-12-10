const PREFIX = 'mijn-motor-shell-';
const CACHE = PREFIX + 'v2';
const base = new URL(self.registration.scope);
const files = [
  'index.html', 'style.css', 'app.mjs', 'opslag.mjs', 'gegevens.mjs', 'rekenen.mjs', 'schermen.mjs', 'onderhoud.mjs',
  'manifest.webmanifest', 'motor.webp', 'icons/motor-192.png', 'icons/motor-512.png'
].map(path => new URL(path, base).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(files.map(url => new Request(url, { cache: 'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const entry = request.mode === 'navigate' && url.origin + url.pathname === base.href;
  if (!entry && !files.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(entry ? files[0] : request) || fetch(request);
  })());
});
