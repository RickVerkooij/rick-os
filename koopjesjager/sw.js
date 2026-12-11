const CACHE = 'koopjesjager-pwa-v1';
const ASSETS = ['./', './index.html', './style.css', './app.mjs', './model.mjs', './manifest.webmanifest',
  './icons/app-180.png', './icons/app-192.png', './icons/app-512.png'];
const scope = self.registration.scope;
const known = new Set(ASSETS.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(asset => new Request(asset, { cache: 'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('koopjesjager-pwa-') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(cache => cache.match('./')).then(hit => hit || fetch(request)));
  } else if (known.has(url.href)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request)).then(hit => hit || fetch(request)));
  }
});
