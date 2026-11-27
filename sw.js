// Service worker: la app funciona sin conexión. Los archivos propios se piden primero a la red (para que las
// correcciones lleguen enseguida) y, si no hay cobertura, se sirven desde la caché.
const VERSION = 'mf-1.0.3';
const CORE = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'firebase-config.js', 'js/app.js', 'js/util.js', 'js/foods.js', 'js/products.js', 'js/recipes.js', 'js/dishes.js', 'js/engine.js', 'js/store.js', 'js/menu-import.js', 'js/ocr-core.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
// allSettled: si algún archivo opcional no existe (p. ej. products.js), la instalación no falla
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(CORE.map(u => c.add(u)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return; const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin; const firebaseSDK = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (!sameOrigin && !firebaseSDK) return;
  if (firebaseSDK) { // el SDK está versionado en la URL: caché primero
    e.respondWith(caches.open(VERSION).then(async c => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; })); return; }
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
      const res = await fetch(req, { signal: ctl.signal, cache: 'no-cache' }); clearTimeout(t);
      if (res.ok) c.put(req, res.clone()); return res;
    } catch { const hit = await c.match(req, { ignoreSearch: true }); return hit || (req.mode === 'navigate' ? c.match('index.html') : Response.error()); }
  })());
});
