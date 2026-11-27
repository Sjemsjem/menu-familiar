// Capa de datos con dos motores intercambiables: "cloud" (Firebase Firestore, sincronización en directo)
// y "local" (localStorage, solo este móvil). Misma API para ambos.
import { deepMerge, clone } from './util.js';
export const COLLS = ['settings', 'menus', 'plans', 'shopping', 'pantry', 'prices', 'ratings'];
const SDK_VERSIONS = ['13.4.0', '13.2.0', '11.10.0']; // si una versión no está disponible en la CDN, prueba la siguiente
const SDK_BASE = v => `https://www.gstatic.com/firebasejs/${v}/`;
const listeners = []; // callbacks de estado
export const store = {
  mode: 'local', familyId: null, cfg: null, cache: {}, status: { online: true, pending: false, error: null, ready: false },
  onStatus(cb) { listeners.push(cb); },
  _emit() { listeners.forEach(f => f(this.status)); },
  _setStatus(p) { Object.assign(this.status, p); this._emit(); },
};
let fs = null, db = null, authMod = null;
const unsubs = []; const localWatchers = {}; // coll -> [cb]
const lk = (fam, coll) => `hf:data:${fam}:${coll}`;
const localRead = (fam, coll) => { try { return JSON.parse(localStorage.getItem(lk(fam, coll)) || '{}'); } catch { return {}; } };
const localWrite = (fam, coll, m) => localStorage.setItem(lk(fam, coll), JSON.stringify(m));

export async function initCloud(cfg) {
  let appM, authM, fsM, lastErr;
  for (const v of SDK_VERSIONS) { try { const B = SDK_BASE(v); [appM, authM, fsM] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]); break; } catch (e) { lastErr = e; appM = null; } }
  if (!appM) throw new Error('No se pudo cargar Firebase (¿sin conexión?): ' + (lastErr?.message || lastErr));
  fs = fsM; authMod = authM;
  const app = appM.initializeApp(cfg);
  const auth = authM.getAuth(app);
  if (auth.authStateReady) await auth.authStateReady();
  if (!auth.currentUser) await authM.signInAnonymously(auth);
  try { db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }), ignoreUndefinedProperties: true }); }
  catch (e) { console.warn('Caché persistente no disponible', e); db = fs.getFirestore(app); }
  store.mode = 'cloud'; store.cfg = cfg;
}
export async function familyExists(fam) {
  if (store.mode === 'local') return Object.keys(localRead(fam, 'settings')).length > 0;
  const snap = await fs.getDoc(fs.doc(db, 'families', fam, 'settings', 'family'));
  return snap.exists();
}
export function newFamilyCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const bytes = new Uint8Array(16); crypto.getRandomValues(bytes);
  const c = Array.from(bytes, b => alphabet[b % alphabet.length]).join(''); return c.match(/.{4}/g).join('-');
}
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{1,4}/g)?.join('-') || '';

export function attach(fam) {
  store.familyId = fam; detach(); Object.keys(localWatchers).forEach(k => delete localWatchers[k]);
  COLLS.forEach(c => { store.cache[c] = store.cache[c] || {}; });
}
export function detach() { while (unsubs.length) { try { unsubs.pop()(); } catch {} } }

export function watch(coll, cb) {
  const fam = store.familyId;
  if (store.mode === 'local') {
    const m = localRead(fam, coll); store.cache[coll] = m; (localWatchers[coll] ||= []).push(cb); setTimeout(() => cb(clone(m)), 0);
    store._setStatus({ ready: true }); return;
  }
  const ref = fs.collection(db, 'families', fam, coll);
  const un = fs.onSnapshot(ref, { includeMetadataChanges: true }, snap => {
    const m = {}; snap.forEach(d => { m[d.id] = d.data(); });
    store.cache[coll] = m; cb(m);
    pendingByColl[coll] = snap.metadata.hasPendingWrites; fromCacheByColl[coll] = snap.metadata.fromCache;
    store._setStatus({ ready: true, error: null, pending: Object.values(pendingByColl).some(Boolean), online: navigator.onLine });
  }, err => { console.error(coll, err); store._setStatus({ error: err.code || String(err) }); });
  unsubs.push(un);
}
const pendingByColl = {}, fromCacheByColl = {};
window.addEventListener('online', () => store._setStatus({ online: true })); window.addEventListener('offline', () => store._setStatus({ online: false }));
window.addEventListener('storage', e => {
  if (store.mode !== 'local' || !e.key?.startsWith('hf:data:')) return; const [, , fam, coll] = e.key.split(':'); if (fam !== store.familyId) return;
  const m = localRead(fam, coll); store.cache[coll] = m; (localWatchers[coll] || []).forEach(cb => cb(clone(m)));
});
const clean = o => JSON.parse(JSON.stringify(o));
export function set(coll, id, data, { merge = true } = {}) {
  const fam = store.familyId; data = clean(data);
  if (store.mode === 'local') {
    const m = localRead(fam, coll); m[id] = merge ? deepMerge(m[id] || {}, data) : data; localWrite(fam, coll, m); store.cache[coll] = m; (localWatchers[coll] || []).forEach(cb => cb(clone(m))); return Promise.resolve();
  }
  const ref = fs.doc(db, 'families', fam, coll, id);
  return (merge ? fs.setDoc(ref, data, { merge: true }) : fs.setDoc(ref, data)).catch(e => { console.error(e); store._setStatus({ error: e.code || String(e) }); });
}
export function remove(coll, id) {
  const fam = store.familyId;
  if (store.mode === 'local') { const m = localRead(fam, coll); delete m[id]; localWrite(fam, coll, m); store.cache[coll] = m; (localWatchers[coll] || []).forEach(cb => cb(clone(m))); return Promise.resolve(); }
  return fs.deleteDoc(fs.doc(db, 'families', fam, coll, id)).catch(e => { console.error(e); store._setStatus({ error: e.code || String(e) }); });
}
// Mueve todos los datos a un código nuevo (para "cambiar el código de la familia")
export async function migrateTo(newFam) {
  const old = store.familyId; const ops = [];
  for (const c of COLLS) for (const [id, data] of Object.entries(store.cache[c] || {})) ops.push([c, id, data]);
  if (store.mode === 'local') { for (const [c, id, data] of ops) { const m = localRead(newFam, c); m[id] = data; localWrite(newFam, c, m); } for (const c of COLLS) localStorage.removeItem(lk(old, c)); return; }
  for (let i = 0; i < ops.length; i += 400) { const b = fs.writeBatch(db); ops.slice(i, i + 400).forEach(([c, id, data]) => b.set(fs.doc(db, 'families', newFam, c, id), clean(data))); await b.commit(); }
  if (!(store.cache.settings || {}).family) await fs.setDoc(fs.doc(db, 'families', newFam, 'settings', 'family'), { createdAt: Date.now() }, { merge: true });
  for (let i = 0; i < ops.length; i += 400) { const b = fs.writeBatch(db); ops.slice(i, i + 400).forEach(([c, id]) => b.delete(fs.doc(db, 'families', old, c, id))); await b.commit(); }
}
