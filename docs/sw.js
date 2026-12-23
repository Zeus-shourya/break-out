/* Opens the system with no internet. Files come from the network first, so an update arrives the next time it is online. Bills are never stored here. */
const V = 'break-out-8', CORE = ['./', 'index.html', 'css/app.css', 'js/core.js', 'js/demo.js', 'js/qr.js', 'js/link.js', 'js/app.js', 'fonts/anek-latin.woff2', 'fonts/anek-rupee.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('break-out-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(V);
    try { const t = new AbortController(), k = setTimeout(() => t.abort(), 4000), r = await fetch(e.request, { signal: t.signal, cache: 'no-cache' }); clearTimeout(k); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (x) { return await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html')) || Response.error(); }
  })());
});
