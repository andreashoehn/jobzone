/* JobZone service worker — app-shell offline + installability */
const V = 'jobzone-v26';
const PRE = [
  '/', '/index.html', '/manifest.webmanifest', '/privacy.html',
  '/vendor/app.js', '/vendor/nostr.js',
  '/css/site.css', '/css/util.css', '/css/cities.css', '/css/dashboard.css',
  '/css/advertisers.css', '/css/jobpage.css', '/css/privacy.css',
  '/favicon.svg', '/apple-touch-icon.png', '/android-chrome-512x512.png',
  '/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(V)
      .then((c) => Promise.allSettled(PRE.map((p) => c.add(p))))
      .then(() => self.skipWaiting())
  );
});

/* TEMP debug aid: reports this SW's version to the header pill (#swVer) so a stale
   deploy / stale SW is visible at a glance. Remove together with the pill when done. */
self.addEventListener('message', (e) => {
  if (e.data === 'jz-sw-version' && e.ports && e.ports[0]) e.ports[0].postMessage({ v: V });
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== V).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch API/relay/translation traffic

  if (req.mode === 'navigate') {
    // network first, fresh app shell; offline -> cached shell
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(V).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/')))
    );
    return;
  }

  if (url.pathname.startsWith('/data/')) {
    // scraped job feed: network first so scraper updates land; offline -> cache
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(V).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // static assets: cache first, runtime cache
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && (res.type === 'basic' || res.type === 'default')) {
            const copy = res.clone();
            caches.open(V).then((c) => c.put(req, copy));
          }
          return res;
        })
    )
  );
});
