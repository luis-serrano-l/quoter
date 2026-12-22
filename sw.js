// Network first, so a new version always wins; the cache is only for bad signal.
const CACHE = 'quoter-1';
const FILES = ['./', 'styles.css', 'js/app.js', 'js/calc.js', 'js/data.js', 'js/i18n.js', 'js/store.js', 'js/visuals.js',
  'fonts/bricolage-grotesque.woff2', 'fonts/figtree.woff2', 'icon.svg', 'manifest.webmanifest'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(e.request, { ignoreSearch: true });
    try {
      // With a saved copy, do not wait on a weak connection for more than 3 seconds.
      const res = await fetch(e.request, saved ? { signal: AbortSignal.timeout(3000) } : {});
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      if (saved) return saved;
      throw err;
    }
  })());
});
