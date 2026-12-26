/* تبادل‌چی — Service Worker
   - Versioned cache: bump VERSION on every frontend release (old caches are purged on activate)
   - HTML / JS / CSS / manifest: NETWORK-FIRST (fresh code after updates; cache only as offline fallback)
   - Fonts / icons: cache-first (immutable)
   - /api/, /uploads/, /payment/, /admin/, non-GET, cross-origin: never intercepted, never cached */
const VERSION    = '4.0.0';
const CACHE_NAME = 'tabadolchi-' + VERSION;
const BASE       = '/frontend/';
const PRECACHE = [
  BASE,
  BASE + 'css/style.css?v=' + VERSION,
  BASE + 'js/api.js?v=' + VERSION,
  BASE + 'js/app.js?v=' + VERSION,
  BASE + 'manifest.json',
  BASE + 'icons/icon.svg',
  '/assets/fonts/vazirmatn.css',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(PRECACHE.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('tabadolchi-') && k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isBypassed(req, url) {
  return req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/uploads/') ||
    url.pathname.startsWith('/payment/') ||
    url.pathname.startsWith('/admin') ||
    url.searchParams.has('payment');          // payment callback must always hit the network
}

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const shell = await cache.match(BASE);
      if (shell) return shell;
    }
    return new Response('آفلاین هستید', { status: 503, headers: { 'Content-Type': 'text/plain; charset=UTF-8' } });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (isBypassed(req, url)) return;   // let the browser handle it normally (no caching)

  if (url.pathname.startsWith('/assets/fonts/') && url.pathname.endsWith('.woff2') || url.pathname.startsWith(BASE + 'icons/')) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (req.mode === 'navigate' || url.pathname.startsWith(BASE) || url.pathname.startsWith('/assets/')) {
    event.respondWith(networkFirst(req));
  }
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('push', event => {
  let data = { title: 'تبادل‌چی', body: 'اعلان جدید دریافت شد' };
  try { data = Object.assign(data, event.data ? event.data.json() : {}); } catch (e) {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: BASE + 'icons/icon.svg',
      badge: BASE + 'icons/icon.svg',
      dir: 'rtl',
      lang: 'fa',
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) { if (c.url.includes(BASE) && 'focus' in c) return c.focus(); }
      return clients.openWindow(BASE + '?tab=notifs');
    })
  );
});
