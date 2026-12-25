/* เปิดหน้าแอปได้แม้เน็ตหลุด ข้อมูลเทรดไม่ถูกเก็บในแคชนี้ */
const CACHE = 'yes-finance-2';
const SHELL = ['./', 'privacy.html', 'styles.css', 'app.js', 'store.js', 'csv.js', 'firebase.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/favicon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
  } else if (url.href.startsWith('https://www.gstatic.com/firebasejs/')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    })));
  }
});
