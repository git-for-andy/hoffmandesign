/* Hoffman Studio: keeps the app working with no internet. Bump VERSION whenever a file here changes. */
var VERSION = 'hd-studio-v14';
var FILES = ['./', 'index.html', 'quote.html', 'invoice.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'fonts/epilogue-latin.woff2', 'fonts/roboto-latin.woff2'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// cached copy first (instant, offline), then refresh it in the background when online
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // your terms page: always the newest copy when online, the last one seen when offline
  if (new URL(e.request.url).pathname === '/terms.html') {
    e.respondWith(caches.open(VERSION).then(function (c) {
      return fetch(e.request.url).then(function (res) { if (res && res.ok) c.put(e.request.url, res.clone()); return res; })
        .catch(function () { return c.match(e.request.url); });
    }));
    return;
  }
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(e.request).then(function (res) { if (res && res.ok) c.put(e.request, res.clone()); return res; }).catch(function () { return hit; });
      return hit || net;
    });
  }));
});
