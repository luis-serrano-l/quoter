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
    if (!saved) {
      const res = await fetch(e.request);
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    }
    // Saving first means the whole body has arrived before this counts as a success.
    const fresh = fetch(e.request).then(async (res) => {
      if (!res.ok) return saved;
      await cache.put(e.request, res.clone());
      return res;
    }).catch(() => saved);
    e.waitUntil(fresh);
    // With a saved copy, do not wait on a weak connection for more than 3 seconds.
    return Promise.race([fresh, new Promise((done) => setTimeout(done, 3000, saved))]);
  })());
});
