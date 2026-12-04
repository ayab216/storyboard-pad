// 离线缓存：联网时优先取最新文件，断网时用缓存
const CACHE = 'sbpad-v5';
const ASSETS = ['./', './index.html', './style.css?v=5', './app.js?v=5', './app.js', './db.js', './zip.js', './psd.js', './imgops.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch {
      return (await caches.match(req, { ignoreSearch: false })) || (await caches.match(req, { ignoreSearch: true })) || (await caches.match('./index.html'));
    }
  })());
});
