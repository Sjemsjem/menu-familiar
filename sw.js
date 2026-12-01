// Service worker de Menú Familiar.
//  · Abre al instante: los archivos de la app se sirven de la caché y se actualizan por detrás (la versión nueva se ve al abrir otra vez,
//    y la app avisa con «Nueva versión instalada · Recargar»).
//  · Funciona sin conexión.
//  · Recibe la notificación diaria (Web Push) y la muestra.
const VERSION = 'mf-2.0.0';
const CORE = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'firebase-config.js', 'js/app.js', 'js/util.js', 'js/foods.js', 'js/products.js', 'js/recipes.js', 'js/dishes.js', 'js/engine.js', 'js/notify.js', 'js/store.js', 'js/menu-import.js', 'js/ocr-core.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
// allSettled: si algún archivo opcional no existe, la instalación no falla. cache:'reload' evita copias antiguas del caché HTTP de GitHub Pages.
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(CORE.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return; const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin; const firebaseSDK = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (!sameOrigin && !firebaseSDK) return;
  if (firebaseSDK) { // el SDK está versionado en la URL: primero la caché
    e.respondWith(caches.open(VERSION).then(async c => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; })); return; }
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req, { cache: 'no-cache' }).then(res => { if (res && res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }          // instantáneo; la red actualiza la caché para la próxima vez
    const res = await net; return res || (req.mode === 'navigate' ? (await c.match('index.html')) || Response.error() : Response.error());
  })());
});
// ───── Notificación diaria ─────
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  // Safari exige mostrar siempre una notificación al recibir un push
  e.waitUntil(self.registration.showNotification(d.title || 'Menú Familiar', { body: d.body || '', tag: d.tag || 'menu-diario', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || './#hoy' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || './#hoy';
  e.waitUntil((async () => {
    const cs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) if (c.url.startsWith(self.registration.scope)) { try { await c.focus(); if ('navigate' in c) await c.navigate(url); } catch { /* nada */ } return; }
    await clients.openWindow(url);
  })());
});
