// Appens filer hämtas från nätet först och ur cachen utan täckning. Tiderna (/api/) cachas aldrig här.
const CACHE = 'klockrent-2';
const FILES = ['./', 'app.js', 'calc.js', 'charts.js', 'style.css', 'icon.svg', 'manifest.webmanifest', 'fonts/inter.woff2', 'fonts/space-grotesk.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request, { signal: AbortSignal.timeout(5000) }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
