// RepRhythm service worker. Source template: the build (vite.config.ts,
// swPlugin) replaces the two placeholders below and writes dist/sw.js, so every
// deploy gets its own cache and the browser sees a changed worker.
//
// App shell only. API responses (/v1/*) are never cached: they are private.
const BUILD = '__RR_BUILD_ID__';
const PRECACHE = __RR_PRECACHE__;
const CACHE = `rr-shell-${BUILD}`;
const SHELL = '/index.html';
const NAV_TIMEOUT_MS = 3500;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // `reload` skips the HTTP cache so a fresh build never precaches stale files.
      .then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rr-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Network only: other origins, non-GET, the private API, and AI-assistant sign-in (never the app shell).
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/v1/') || url.pathname === '/v1') return;
  if (url.pathname.startsWith('/oauth/') || url.pathname.startsWith('/.well-known/') || url.pathname === '/mcp') return;

  // Pages: network first so a new deploy shows up at once; the shell offline.
  // A stalled connection never rejects, so after NAV_TIMEOUT_MS the cached shell answers instead
  // (perf audit F3); the app then loads its saved copy and refreshes when the network answers.
  if (req.mode === 'navigate') {
    const shell = () => caches.open(CACHE).then((c) => c.match(SHELL, { ignoreVary: true }));
    e.respondWith(new Promise((resolve) => {
      let done = false;
      const settle = (res) => { if (!done && res) { done = true; resolve(res); } };
      const net = fetch(req);
      const timer = setTimeout(() => shell().then((hit) => settle(hit)), NAV_TIMEOUT_MS);
      net.then((res) => { clearTimeout(timer); settle(res); })
        .catch(() => { clearTimeout(timer); return shell().then((hit) => settle(hit || Response.error())); });
    }));
    return;
  }

  // Built files are content-hashed: cache first. ignoreVary: module scripts
  // carry an Origin header the precache request did not, and some servers
  // answer with `Vary: Origin`.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.open(CACHE).then((c) => c.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
        // The server answers unknown paths with index.html; never store that as an asset.
        const type = res.headers.get('content-type') || '';
        if (res.ok && !type.startsWith('text/html')) c.put(req, res.clone());
        return res;
      }))),
    );
    return;
  }

  // Other precached files (manifest, icons): network first, cache offline.
  if (PRECACHE.includes(url.pathname)) {
    e.respondWith(fetch(req).catch(() => caches.open(CACHE).then((c) => c.match(req, { ignoreVary: true })).then((hit) => hit || Response.error())));
  }
});

// Reminders (REM-02). The server sends only generic text; nothing personal
// reaches the lock screen.
self.addEventListener('push', (e) => {
  let data = { title: 'RepRhythm', body: 'Today’s workout is ready when you are.', url: '/' };
  try { data = { ...data, ...e.data.json() }; } catch { /* keep the generic text */ }
  e.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: '/icon-192.png', badge: '/badge-96.png', tag: 'rr-reminder', data: { url: data.url } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).origin === location.origin);
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});
