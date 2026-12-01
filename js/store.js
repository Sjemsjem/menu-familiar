// Capa de datos con dos motores intercambiables y la MISMA API:
//  · "cloud": Firebase Firestore (sincronización en directo entre los móviles).
//  · "local": localStorage (solo este móvil).
// Para que la app abra rápido, en modo cloud la interfaz arranca con la ÚLTIMA INSTANTÁNEA guardada en el móvil y
// el SDK de Firebase se carga en segundo plano; las escrituras hechas mientras tanto se guardan en una cola.
import { deepMerge } from './util.js';
export const COLLS = ['settings', 'menus', 'plans', 'shopping', 'pantry', 'prices', 'ratings', 'push'];
const OTHER = ['photos'];   // se leen bajo demanda (get); no se guardan en la instantánea local
const SDK_VERSIONS = ['13.4.0', '13.2.0', '11.10.0']; // si una versión no está disponible en la CDN, prueba la siguiente
const SDK_BASE = v => `https://www.gstatic.com/firebasejs/${v}/`;
const listeners = [];
export const store = {
  mode: 'local', familyId: null, cache: {}, cloudOk: false, cloudP: null, hadSnapshot: false,
  status: { online: typeof navigator === 'undefined' ? true : navigator.onLine, pending: false, error: null, ready: false },
  onStatus(cb) { listeners.push(cb); },
  _emit() { listeners.forEach(f => f(this.status)); },
  _setStatus(p) { Object.assign(this.status, p); this._emit(); },
};
let fs = null, db = null;
const unsubs = []; let watchers = {}; const attached = new Set(); let queue = [];
const pendingByColl = {};
const lk = (fam, coll) => `hf:data:${fam}:${coll}`, snapKey = fam => `hf:snap:${fam}`, qKey = fam => `hf:q:${fam}`;
const jget = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('localStorage', e); } };
const clean = o => JSON.parse(JSON.stringify(o));
const localRead = (fam, coll) => jget(lk(fam, coll)) || {};
const emit = coll => (watchers[coll] || []).forEach(cb => cb(store.cache[coll] || {}));

// ───────────── Preparación ─────────────
export function use(mode, fam) {
  detach(); watchers = {}; attached.clear(); store.mode = mode; store.familyId = fam; store.cloudOk = false; store.cloudP = null; store.cache = {}; store.hadSnapshot = false; queue = [];
  for (const c of [...COLLS, ...OTHER]) store.cache[c] = {};
  if (mode === 'local') { for (const c of COLLS) store.cache[c] = localRead(fam, c); store.hadSnapshot = true; return true; }
  const snap = jget(snapKey(fam)); if (snap) { for (const c of COLLS) store.cache[c] = snap[c] || {}; store.hadSnapshot = true; }
  queue = jget(qKey(fam)) || [];
  return store.hadSnapshot;
}
export function detach() { while (unsubs.length) { try { unsubs.pop()(); } catch { /* nada */ } } }
let snapT = null;
function persistSoon() { if (store.mode !== 'cloud') return; clearTimeout(snapT); snapT = setTimeout(() => { const o = {}; for (const c of COLLS) o[c] = store.cache[c] || {}; jset(snapKey(store.familyId), o); }, 700); }

// ───────────── Nube ─────────────
async function initCloud(cfg) {
  let appM, authM, fsM, lastErr;
  for (const v of SDK_VERSIONS) { try { const B = SDK_BASE(v); [appM, authM, fsM] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]); break; } catch (e) { lastErr = e; appM = null; } }
  if (!appM) throw new Error('No se pudo cargar Firebase (¿sin conexión?): ' + (lastErr?.message || lastErr));
  fs = fsM; const app = appM.initializeApp(cfg); const auth = authM.getAuth(app);
  if (auth.authStateReady) await auth.authStateReady();
  if (!auth.currentUser) await authM.signInAnonymously(auth);
  try { db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }), ignoreUndefinedProperties: true }); }
  catch (e) { console.warn('Caché persistente no disponible', e); db = fs.getFirestore(app); }
}
// Se llama una vez por sesión. No bloquea la interfaz: devuelve una promesa.
export function startCloud(cfg) {
  if (store.cloudP) return store.cloudP;
  store.cloudP = initCloud(cfg).then(() => { store.cloudOk = true; flushQueue(); for (const c of Object.keys(watchers)) attachListener(c); store._setStatus({ error: null }); })
    .catch(e => { console.error(e); store._setStatus({ error: 'sdk', online: false }); throw e; });
  return store.cloudP;
}
function attachListener(coll) {
  if (!store.cloudOk || attached.has(coll)) return; attached.add(coll);
  const ref = fs.collection(db, 'families', store.familyId, coll);
  const un = fs.onSnapshot(ref, { includeMetadataChanges: true }, snap => {
    // Una lectura vacía «desde la caché» no es fiable (puede que aún no haya llegado nada del servidor): se espera al servidor.
    if (!(snap.metadata.fromCache && snap.empty && Object.keys(store.cache[coll] || {}).length)) { const m = {}; snap.forEach(d => { m[d.id] = d.data(); }); store.cache[coll] = m; emit(coll); persistSoon(); }
    pendingByColl[coll] = snap.metadata.hasPendingWrites;
    store._setStatus({ ready: true, error: null, pending: Object.values(pendingByColl).some(Boolean), online: navigator.onLine });
  }, err => { console.error(coll, err); store._setStatus({ error: err.code || String(err) }); });
  unsubs.push(un);
}
export function watch(coll, cb) {
  (watchers[coll] ||= []).push(cb);
  if (store.mode === 'local') { setTimeout(() => cb(store.cache[coll] || {}), 0); store._setStatus({ ready: true }); return; }
  if (store.hadSnapshot) setTimeout(() => cb(store.cache[coll] || {}), 0);   // pinta al instante con lo último que había
  attachListener(coll);
}
window.addEventListener?.('online', () => store._setStatus({ online: true })); window.addEventListener?.('offline', () => store._setStatus({ online: false }));
window.addEventListener?.('storage', e => {
  if (store.mode !== 'local' || !e.key?.startsWith('hf:data:')) return; const [, , fam, coll] = e.key.split(':'); if (fam !== store.familyId) return;
  store.cache[coll] = localRead(fam, coll); emit(coll);
});
// ───────────── Escritura ─────────────
function applyOp(op) {
  const ref = fs.doc(db, 'families', store.familyId, op.c, op.id);
  const p = op.o === 's' ? (op.m ? fs.setDoc(ref, op.d, { merge: true }) : fs.setDoc(ref, op.d)) : fs.deleteDoc(ref);
  return p.catch(e => { console.error(e); store._setStatus({ error: e.code || String(e) }); });
}
function flushQueue() { const q = queue; queue = []; jset(qKey(store.familyId), []); for (const op of q) applyOp(op); }   // el SDK guarda las escrituras sin conexión por su cuenta
function cloudWrite(op) { if (!store.cloudOk) { queue.push(op); jset(qKey(store.familyId), queue); return Promise.resolve(); } return applyOp(op); }
export function set(coll, id, data, { merge = true } = {}) {
  data = clean(data); const fam = store.familyId; const m = store.cache[coll] || (store.cache[coll] = {});
  m[id] = merge ? deepMerge(m[id] || {}, data) : data;
  if (store.mode === 'local') { jset(lk(fam, coll), m); emit(coll); return Promise.resolve(); }
  emit(coll); persistSoon(); return cloudWrite({ o: 's', c: coll, id, d: data, m: merge });
}
export function remove(coll, id) {
  const m = store.cache[coll] || (store.cache[coll] = {}); delete m[id];
  if (store.mode === 'local') { jset(lk(store.familyId, coll), m); emit(coll); return Promise.resolve(); }
  emit(coll); persistSoon(); return cloudWrite({ o: 'd', c: coll, id });
}
// Lectura puntual (fotos de producto): no se mantiene suscripción
export async function get(coll, id) {
  const m = store.cache[coll]; if (m && m[id]) return m[id];
  if (store.mode === 'local') { const d = localRead(store.familyId, coll)[id] || null; if (d) (store.cache[coll] ||= {})[id] = d; return d; }
  try { await store.cloudP; if (!store.cloudOk) return null; const snap = await fs.getDoc(fs.doc(db, 'families', store.familyId, coll, id)); const d = snap.exists() ? snap.data() : null; if (d) (store.cache[coll] ||= {})[id] = d; return d; } catch (e) { console.warn(e); return null; }
}
export async function familyExists(fam) {
  if (store.mode === 'local') return Object.keys(localRead(fam, 'settings')).length > 0;
  await store.cloudP; if (!store.cloudOk) throw new Error('Sin conexión con Firebase');
  const snap = await fs.getDoc(fs.doc(db, 'families', fam, 'settings', 'family')); return snap.exists();
}
export function newFamilyCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const bytes = new Uint8Array(16); crypto.getRandomValues(bytes);
  const c = Array.from(bytes, b => alphabet[b % alphabet.length]).join(''); return c.match(/.{4}/g).join('-');
}
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{1,4}/g)?.join('-') || '';
// Mueve todos los datos a un código nuevo (para «cambiar el código de la familia»)
export async function migrateTo(newFam) {
  const old = store.familyId; const all = [...COLLS, ...OTHER]; const ops = [];
  if (store.mode === 'local') { for (const c of all) for (const [id, d] of Object.entries(localRead(old, c))) ops.push([c, id, d]); for (const [c, id, d] of ops) { const m = localRead(newFam, c); m[id] = d; jset(lk(newFam, c), m); } for (const c of all) localStorage.removeItem(lk(old, c)); return; }
  await store.cloudP; for (const c of all) { const snap = await fs.getDocs(fs.collection(db, 'families', old, c)); snap.forEach(d => ops.push([c, d.id, d.data()])); }
  for (let i = 0; i < ops.length; i += 400) { const b = fs.writeBatch(db); ops.slice(i, i + 400).forEach(([c, id, d]) => b.set(fs.doc(db, 'families', newFam, c, id), clean(d))); await b.commit(); }
  if (!ops.some(o => o[0] === 'settings' && o[1] === 'family')) await fs.setDoc(fs.doc(db, 'families', newFam, 'settings', 'family'), { createdAt: Date.now() }, { merge: true });
  for (let i = 0; i < ops.length; i += 400) { const b = fs.writeBatch(db); ops.slice(i, i + 400).forEach(([c, id]) => b.delete(fs.doc(db, 'families', old, c, id))); await b.commit(); }
  localStorage.removeItem(snapKey(old));
}
