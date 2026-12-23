/* Funzionamento senza rete: prima la rete (per avere gli aggiornamenti), poi la copia salvata. */
const CACHE = 'schede-v4';
const FILE = ['./', 'index.html', 'css/stile.css', 'js/programma.js', 'js/presenze.js', 'js/importa.js', 'js/app.js', 'manifest.webmanifest', 'icona.svg',
  'vendor/mammoth.browser.min.js', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs', 'vendor/xlsx.full.min.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('schede-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
