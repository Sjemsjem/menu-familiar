// Menú Familiar · interfaz y lógica (v2.0)
// Estructura: estado y utilidades → acciones sobre los datos → notificaciones → vistas → ventanas → render y eventos → arranque.
import { APP_VERSION, today, addDays, dow, monthOf, weekKey, parse, longDate, shortDate, DOW_NAMES, MONTHS, esc, money, num, uid, norm, clone, ellip } from './util.js';
import { FOODS, FOODS_LIST, SECTIONS, inSeason, isSeasonal, mercadonaSearch } from './foods.js';
import { RECIPES, RECIPES_BY_ID, GROUP_LABEL } from './recipes.js';
import { DISHES, parseMenuText, resolveDish } from './dishes.js';
import * as E from './engine.js';
import { composeDaily, DEFAULT_PUSH, PUSH_TIMES, PUSH_FIELDS } from './notify.js';
import { store, COLLS, use, startCloud, familyExists, newFamilyCode, cleanCode, watch, set, remove, get, migrateTo } from './store.js';
import firebaseConfig from '../firebase-config.js';

const $app = document.getElementById('app');
const DEV_KEY = 'hf:dev';
const dev = Object.assign({ who: 'a', fam: null, mode: null, setupDone: false, alerts: {}, dismissed: {}, collapsed: {}, deviceId: '', pushOn: false }, (() => { try { return JSON.parse(localStorage.getItem(DEV_KEY) || '{}'); } catch { return {}; } })());
dev.alerts = { all: true, descongelar: true, remojo: true, batch: true, compra: true, ...dev.alerts };
const saveDev = () => { try { localStorage.setItem(DEV_KEY, JSON.stringify(dev)); } catch { /* nada */ } };
if (!dev.deviceId) { dev.deviceId = 'd_' + uid(); saveDev(); }
const S = {}; COLLS.forEach(c => { S[c] = {}; });
const ui = { hoyDate: null, modal: null, planId: null, rq: '', rf: 'all', ocr: null, menuText: '', portions: { kid: 1, ad: 2 }, escMonth: null, fatal: null, bootError: null, joinError: '', joinCode: '', menuMonth: null, selDay: null, swapQ: '', cook: null, timer: null, photos: {}, alexaIdx: 0, newStart: null, seasonMonth: null };
const cfg = () => E.settingsOf(S.settings.family);
const who = () => dev.who;
const whoName = () => cfg()[dev.who]?.name || (dev.who === 'a' ? 'Adulto 1' : 'Adulto 2');
const MAIN_EMOJI = { pescado: '🐟', carne: '🍗', huevo: '🥚', legumbre: '🫘', lacteo: '🧀', verdura: '🥦' };
const SRC_LABEL = { batch: 'Táper del batch', sobras: 'Sobras de anoche', comun: 'En casa', otro: 'En casa' };
const r2 = n => Math.round(n * 100) / 100;

// ───────────── utilidades de interfaz ─────────────
let toastT = null;
function toast(msg, actionLabel, fn) {
  const el = document.getElementById('toast'); el.innerHTML = esc(msg) + (actionLabel ? `<button type="button" id="toastAct">${esc(actionLabel)}</button>` : '');
  el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), actionLabel ? 6500 : 2600);
  if (actionLabel) document.getElementById('toastAct').onclick = () => { el.classList.remove('show'); fn && fn(); };
}
const go = h => { location.hash = h; window.scrollTo(0, 0); };
let rafId = 0; const schedule = () => { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(() => render()); };
const route = () => { const h = (location.hash || '#hoy').slice(1); const [name, ...rest] = h.split('/'); return { name: name || 'hoy', arg: decodeURIComponent(rest.join('/')) }; };
function ring(p, color, label, val) { const r = 26, c = 2 * Math.PI * r, o = c * (1 - Math.min(p, 100) / 100); return `<div class="ring"><svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label="${esc(label)} ${p}%"><circle cx="34" cy="34" r="${r}" fill="none" stroke="var(--soft)" stroke-width="8"/><circle cx="34" cy="34" r="${r}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${o.toFixed(1)}" transform="rotate(-90 34 34)"/><text x="34" y="38.5" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${p}%</text></svg>${esc(label)}<br><b>${val}</b></div>`; }
const energyColor = p => p < 45 ? 'var(--warn)' : p > 85 ? 'var(--bad)' : 'var(--green)';
const nutColor = p => p < 25 || p > 250 ? 'var(--warn)' : 'var(--green)';
const stars = (cur, act) => `<span class="stars">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= cur ? 'on' : ''}" data-act="${act}" data-v="${i}" aria-label="${i} estrellas">★</button>`).join('')}</span>`;
const faces = (cur, rid) => `<div class="faces">${[[1, '😖'], [2, '😐'], [3, '😋']].map(([v, f]) => `<button type="button" class="${cur === v ? 'on' : ''}" data-act="rate-kid" data-rid="${rid}" data-v="${v}">${f}</button>`).join('')}</div>`;
function syncCls() { const st = store.status; if (store.mode === 'local') return 'loc'; if (st.error) return 'err'; if (!st.online || st.pending) return 'off'; return ''; }
let _alerts = null; const alerts = () => _alerts || (_alerts = alertsList());
function top(title, o = {}) {
  const right = o.back ? '' : `<button class="icon-btn" data-act="bell" aria-label="Avisos${alerts().length ? ': ' + alerts().length : ''}">🔔${alerts().length ? `<span class="badge">${alerts().length}</span>` : ''}</button><button class="sdot ${syncCls()}" data-act="sync-info" aria-label="Estado de la sincronización"></button>`;
  return `<div class="top">${o.back ? '<button class="back" data-act="back" aria-label="Volver">‹</button>' : ''}<h1>${title}</h1>${o.extra || ''}${right}</div>`;
}
function errorHelp(code) {
  if (!code || code === 'sdk') return '';
  const m = { 'permission-denied': 'Firestore ha rechazado el acceso. Revisa que hayas publicado las reglas (firestore.rules) y que el inicio de sesión anónimo esté activado en Firebase.', unavailable: 'No hay conexión con Firebase. Los cambios se guardan en el móvil y se enviarán cuando vuelva la cobertura.' };
  return `<div class="alert"><div class="ic">⚠️</div><div><b>Sincronización</b><br>${esc(m[code] || ('Error: ' + code))}</div></div>`;
}

// ───────────── datos derivados ─────────────
const planIds = () => Object.keys(S.plans).sort();
const planEnd = p => addDays(p.start, p.n - 1);
const planFor = date => { const id = planIds().find(i => date >= S.plans[i].start && date <= planEnd(S.plans[i])); return id ? S.plans[id] : null; };
function activePlan() {
  const ids = planIds(); if (!ids.length) return null; if (ui.planId && S.plans[ui.planId]) return S.plans[ui.planId];
  const t = today(); return S.plans[ids.find(id => t >= S.plans[id].start && t <= planEnd(S.plans[id])) || ids.find(id => S.plans[id].start > t) || ids[ids.length - 1]];
}
const nextSunday = (from = today()) => { const w = dow(from); return w === 7 ? from : addDays(from, 7 - w); };
const rating = id => E.ratingOf(S.ratings, id);
function kidDayNutr(plan, date) {
  const day = plan.days[date]; const st = cfg(); let n = E.nutrOfIngs([]);
  const sl = E.schoolLunch(E.schoolDay(S.menus, date)); if (sl) n = E.addN(n, sl.nutr);
  for (const slot of ['kl', 'kd']) { const m = day.meals[slot]; if (m) n = E.addN(n, E.recipeNutr(RECIPES_BY_ID[m.r], 'kid', st)); }
  return { n, hasSchool: !!sl };
}
function adultDayNutr(plan, date, w) { const day = plan.days[date]; const st = cfg(); let n = E.nutrOfIngs([]); for (const slot of ['al', 'ad']) { const m = day.meals[slot]; if (m) n = E.addN(n, E.recipeNutr(RECIPES_BY_ID[m.r], w, st)); } return n; }
function nutrRings(n, ref, kcalRef) {
  const pk = E.pct(n.k, kcalRef), pp = E.pct(n.p, ref.p), pf = E.pct(n.fib, ref.fib), pfe = E.pct(n.fe, ref.fe), pca = E.pct(n.ca, ref.ca);
  return `<div class="rings">${ring(pk, energyColor(pk), 'Energía', num(n.k) + ' kcal')}${ring(pp, nutColor(pp), 'Proteína', num(n.p) + ' g')}${ring(pf, nutColor(pf), 'Fibra', num(n.fib, 1) + ' g')}${ring(pfe, nutColor(pfe), 'Hierro', num(n.fe, 1) + ' mg')}${ring(pca, nutColor(pca), 'Calcio', num(n.ca) + ' mg')}</div>`;
}
function macroBar(n) { const kc = n.p * 4 + n.f * 9 + n.c * 4 || 1; const p = Math.round(n.p * 4 * 100 / kc), f = Math.round(n.f * 9 * 100 / kc), c = 100 - p - f; return `<div class="bar" style="display:flex;height:12px"><i style="width:${p}%;background:#e9695c"></i><i style="width:${f}%;background:#f3b43c"></i><i style="width:${c}%;background:#5aa9e6"></i></div><div class="tiny" style="margin-top:3px">🟥 Proteína ${p}% · 🟨 Grasa ${f}% · 🟦 Hidratos ${c}% de la energía</div>`; }

// ───────────── acciones sobre los datos ─────────────
const savePlan = p => set('plans', p.id, p, { merge: false });
const pantryFor = plan => Object.fromEntries(Object.entries(S.pantry).filter(([, x]) => !x.afterEnd || plan.start > x.afterEnd));
function syncShopping(plan) {
  if (!plan) return 0; const items = E.buildShopping(plan, pantryFor(plan), cfg(), S.prices); const keys = new Set(items.map(i => i.key)); let writes = 0;
  for (const it of items) {
    const ex = S.shopping[it.key];
    const data = { src: 'menu', planId: plan.id, foodId: it.foodId, name: it.name, emoji: it.emoji, section: it.section, prod: it.prod, ql: it.ql, qty: it.qty, need: E.needText(it), price: r2(it.price), cost: r2(it.cost), seasonal: it.seasonal, packs: it.packs, packG: it.packG, buyG: it.buy, loose: it.loose, verified: it.verified };
    if (ex && Object.keys(data).every(k => ex[k] === data[k])) continue; writes++;
    set('shopping', it.key, ex ? data : { ...data, checked: false, ts: Date.now(), by: dev.who });
  }
  for (const [id, x] of Object.entries(S.shopping)) if (x.src === 'menu' && x.planId === plan.id && !keys.has(id) && !x.checked) { remove('shopping', id); writes++; }
  return writes;
}
// Tras actualizar desde la versión 1: las líneas antiguas no traen el formato nuevo (ql/prod); se reescriben una sola vez
function migrateShopping() { const old = Object.values(S.shopping).some(x => x.src === 'menu' && !x.ql); if (!old) return; const ids = [...new Set(Object.values(S.shopping).filter(x => x.src === 'menu').map(x => x.planId))]; ids.forEach(id => S.plans[id] && syncShopping(S.plans[id])); }
function applyPlanChange(plan, msg) { savePlan(plan); const w = syncShopping(plan); toast((msg || 'Menú actualizado') + (w ? ' · lista de la compra al día' : '')); schedule(); }
function rebuildAround(plan, dates, overrides = {}) {
  const p = clone(plan); const free = new Set(dates);
  for (const [d, day] of Object.entries(p.days)) for (const sl of Object.keys(day.meals)) { const m = day.meals[sl]; if (free.has(d) || (m.src === 'sobras' && free.has(m.from))) delete day.meals[sl]; else if (!m.locked) { m.locked = true; m.tmp = true; } }
  const nb = E.buildPlan({ start: plan.start, n: plan.n, menus: S.menus, ratings: S.ratings, settings: cfg(), prev: p, variation: plan.seed || 0, adultsHomeOverride: overrides });
  for (const day of Object.values(nb.days)) for (const m of Object.values(day.meals)) if (m.tmp) { delete m.locked; delete m.tmp; }
  return nb;
}
const regenerate = plan => applyPlanChange(E.buildPlan({ start: plan.start, n: plan.n, menus: S.menus, ratings: S.ratings, settings: cfg(), prev: plan, variation: (plan.seed || 0) + 1 }), 'Menú regenerado (lo fijado 🔒 se mantiene)');
function addManualItem(name, qty) {
  name = name.trim(); if (!name) return; const n = norm(name); const shop = FOODS_LIST.filter(x => !x.school && !x.virtual);
  const exact = shop.find(x => norm(x.name) === n); const starts = shop.filter(x => norm(x.name).startsWith(n)); const f = exact || (starts.length === 1 ? starts[0] : null);
  set('shopping', 'x_' + uid(), { src: 'manual', name: exact ? exact.name : name, emoji: f?.emoji || '🛒', section: f?.sect || 'Otros', foodId: f ? f.id : '', ql: qty || '', qty: qty || '', checked: false, ts: Date.now(), by: dev.who });
}
function addRecipeToShopping(r) {
  const st = cfg(); const need = {}; let n = 0;
  for (const [id, g] of r.ings) need[id] = (need[id] || 0) + g * ((r.kid ?? .5) * ui.portions.kid + ui.portions.ad * (st.a.f + st.b.f) / 2);
  for (const [id, g] of Object.entries(need)) { const f = FOODS[id]; if (!f || f.staple) continue; set('shopping', `r_${r.id}_${id}`, { src: 'manual', name: f.name, emoji: f.emoji, section: f.sect, foodId: id, ql: `${Math.round(g)} g`, qty: `${Math.round(g)} g`, note: r.name, checked: false, ts: Date.now(), by: dev.who }); n++; }
  toast(`${n} ingredientes añadidos a la lista`);
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* nada */ } ta.remove(); return ok; } }
const alexaLines = () => E.alexaLines(Object.values(S.shopping), SECTIONS);
// Foto de producto: se reduce a ≈360 px y se guarda en la nube para verla en los dos móviles
async function photoFromFile(file) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, 360 / Math.max(bmp.width, bmp.height)); const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h); return cv.toDataURL('image/jpeg', 0.72);
}

// ───────────── notificación diaria (Web Push) ─────────────
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uToBytes = s => { const p = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4); return Uint8Array.from(atob(p), c => c.charCodeAt(0)); };
function pushCap() {
  const ua = navigator.userAgent || ''; const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  return { ios, standalone, api: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, perm: 'Notification' in window ? Notification.permission : 'unsupported' };
}
const deviceLabel = () => { const ua = navigator.userAgent || ''; return (/iPhone|iPad/i.test(ua) ? 'iPhone' : /Android/i.test(ua) ? 'Android' : 'Navegador') + ' · ' + whoName(); };
const myPush = () => ({ ...DEFAULT_PUSH(), ...(S.push[dev.deviceId] || {}), inc: { ...DEFAULT_PUSH().inc, ...(S.push[dev.deviceId]?.inc || {}) } });
// Claves VAPID (identifican a tu servidor ante Apple/Google). Se generan una vez y se guardan con los datos de la familia.
async function ensureVapid() {
  let cur = S.settings.push; if (cur?.pub && cur?.priv) return cur;
  cur = await get('settings', 'push'); if (cur?.pub && cur?.priv) return cur;
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))); const priv = (await crypto.subtle.exportKey('jwk', kp.privateKey)).d;
  const v = { pub, priv, created: Date.now() }; set('settings', 'push', v, { merge: false }); return v;
}
const sameKey = (sub, pub) => { try { const a = new Uint8Array(sub.options.applicationServerKey), b = b64uToBytes(pub); return a.length === b.length && a.every((x, i) => x === b[i]); } catch { return false; } };
function savePushDoc(sub, v, enabled) { const prev = myPush(); set('push', dev.deviceId, { name: deviceLabel(), who: dev.who, enabled, time: prev.time, inc: prev.inc, sub: sub.toJSON(), vapid: v.pub, updated: Date.now(), lastSent: S.push[dev.deviceId]?.lastSent || '' }); }
async function subscribeHere(v) {
  const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, v.pub)) { try { await sub.unsubscribe(); } catch { /* nada */ } sub = null; }
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(v.pub) });
}
async function enablePush() {
  if (!pushCap().api) return toast('Este navegador no admite notificaciones');
  const permP = Notification.requestPermission();   // debe pedirse directamente desde el toque del botón
  try {
    const perm = await permP; if (perm !== 'granted') { schedule(); return toast('No se ha concedido el permiso de notificaciones'); }
    const v = await ensureVapid(); const sub = await subscribeHere(v);
    savePushDoc(sub, v, true); dev.pushOn = true; saveDev(); toast('Notificación diaria activada ✔');
  } catch (e) { console.error(e); toast('No se pudo activar: ' + (e.message || e)); }
  schedule();
}
async function disablePush() {
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch { /* nada */ }
  set('push', dev.deviceId, { enabled: false, sub: null }); dev.pushOn = false; saveDev(); toast('Notificación desactivada en este móvil'); schedule();
}
// Si el móvil cambió de suscripción o se regeneraron las claves, se vuelve a registrar sin molestar
async function repairPush() {
  if (!dev.pushOn || !pushCap().api || Notification.permission !== 'granted') return;
  try { const v = S.settings.push; if (!v?.pub) return; const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); const d = S.push[dev.deviceId];
    if (!sub || !sameKey(sub, v.pub) || !d || d.vapid !== v.pub || d.sub?.endpoint !== sub.endpoint) savePushDoc(await subscribeHere(v), v, d ? d.enabled !== false : true); } catch (e) { console.warn('repairPush', e); }
}
async function testPush() {
  const p = myPush(); const date = today(); const m = composeDaily({ date, plan: planFor(date), menus: S.menus, prefs: p });
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(m.title, { body: m.body, tag: 'prueba', icon: 'icons/icon-192.png', data: { url: './#hoy' } }); toast('Notificación de prueba enviada a este móvil'); } catch (e) { toast('No se pudo mostrar: ' + (e.message || e)); }
}
// ───────────── avisos de la campana ─────────────
function alertsList() {
  if (!dev.alerts.all || !ready) return [];
  const plan = planFor(today()) || activePlan(); const pend = Object.values(S.shopping).filter(i => i.src === 'menu' && i.planId === plan?.id && !i.checked).length;
  return E.alertsFor(plan, today(), pend).filter(a => dev.alerts[a.type] && !dev.dismissed[a.id + '|' + a.date]);
}

// ───────────── vistas: Hoy ─────────────
const recipeChips = r => `<span class="chip">⏱ ${r.time} min</span>${r.red ? '<span class="chip r">carne roja</span>' : ''}${r.taper ? '<span class="chip">🥡 táper</span>' : ''}${r.freeze ? '<span class="chip">🧊</span>' : ''}${r.soak ? '<span class="chip b">💧 remojo</span>' : ''}`;
const seasonBadge = r => { const s = r.ings.filter(([id]) => isSeasonal(id)); return s.length && s.filter(([id]) => inSeason(id, monthOf(today()))).length / s.length >= .6 ? '<span class="chip g">🍂 temporada</span>' : ''; };
const kcalOf = (r, who) => Math.round(E.recipeNutr(r, who, cfg()).k);
function mealRow(plan, date, slot) {
  const day = plan.days[date]; const m = day.meals[slot]; const r = m && RECIPES_BY_ID[m.r]; if (!r) return '';
  const kid = slot[0] === 'k'; let chips = `<span class="chip">${kcalOf(r, kid ? 'kid' : 'a')} kcal</span><span class="chip">⏱ ${r.time} min</span>`;
  if (slot === 'ad') { const md = E.baseMode(day); chips += md === 'aparte' ? '<span class="chip o">plato aparte</span>' : '<span class="chip g">🤝 misma base</span>'; }
  if (slot === 'al') { chips += `<span class="chip o">${SRC_LABEL[m.src] || 'Comida'}</span>`; if (m.src === 'batch') chips += E.frozenLunch(date, r) ? '<span class="chip b">🧊 congelado</span>' : '<span class="chip">nevera</span>'; }
  if (m.locked) chips += '<span class="chip">🔒</span>';
  return `<div class="mrow ${kid ? 'k' : 'a'}" role="button" tabindex="0" data-act="meal" data-date="${date}" data-slot="${slot}"><div class="em">${r.emoji}</div><div class="grow"><div class="who-l">${kid ? '👶 PEQUE' : '🧑 ADULTOS'}</div><div class="mt">${esc(r.name)}</div><div class="chips2">${chips}</div></div></div>`;
}
// Peque y adultos comen lo mismo: una sola fila (así se ve de un vistazo que se cocina una vez)
function combinedRow(plan, date, kslot, aslot) {
  const day = plan.days[date]; const m = day.meals[kslot]; const r = RECIPES_BY_ID[m.r]; const lock = m.locked || day.meals[aslot].locked;
  const extra = aslot === 'ad' ? (E.baseMode(day) === 'variante' ? '<span class="chip g">🤝 base + extra adultos</span>' : '<span class="chip g">🤝 misma comida</span>') : '<span class="chip o">En casa</span>';
  return `<div class="mrow ka" role="button" tabindex="0" data-act="meal" data-date="${date}" data-slot="${kslot}"><div class="em">${r.emoji}</div><div class="grow"><div class="who-l">👶 PEQUE <span style="color:var(--muted)">+</span> <span style="color:var(--a)">🧑 ADULTOS</span></div><div class="mt">${esc(r.name)}</div><div class="chips2"><span class="chip k">👶 ${kcalOf(r, 'kid')} kcal</span><span class="chip o">🧑 ${kcalOf(r, 'a')} kcal</span><span class="chip">⏱ ${r.time} min</span>${extra}${lock ? '<span class="chip">🔒</span>' : ''}</div></div></div>`;
}
function schoolRow(date) {
  const sd = E.schoolDay(S.menus, date); const sl = E.schoolLunch(sd); const month = date.slice(0, 7);
  if (!sl) return `<div class="mrow k" role="button" tabindex="0" data-act="go" data-to="#escuela/${month}"><div class="em">🏫</div><div class="grow"><div class="who-l">👶 PEQUE · EN EL COLE</div><div class="mt" style="color:var(--muted);font-weight:500">${sd?.kind === 'closed' ? 'Sin cole este día' : 'Aún no hay menú del cole cargado'}</div>${sd?.kind === 'closed' ? '' : '<div class="chips2"><span class="chip o">Cargar menú del cole ›</span></div>'}</div></div>`;
  return `<div class="mrow k" role="button" tabindex="0" data-act="go" data-to="#escuela/${month}"><div class="em">🏫</div><div class="grow"><div class="who-l">👶 PEQUE · EN EL COLE</div><div class="mt">${esc(sl.dishes.map(d => d.text).join(' · '))}</div><div class="chips2"><span class="chip">≈ ${Math.round(sl.nutr.k)} kcal</span>${sl.unknown ? `<span class="chip o">⚠ ${sl.unknown} sin reconocer</span>` : ''}</div></div></div>`;
}
// Los dos bloques de un día: ☀️ Comida (peque y adultos) y 🌙 Cena (peque y adultos). Lo usan «Hoy» y el detalle del «Menú».
function dayBlocks(plan, date) {
  const day = plan.days[date]; const same = (a, b) => day.meals[a] && day.meals[b] && day.meals[a].r === day.meals[b].r;
  const lunchSame = day.meals.kl && same('kl', 'al');
  const lunch = (day.meals.kl ? (lunchSame ? combinedRow(plan, date, 'kl', 'al') : mealRow(plan, date, 'kl')) : schoolRow(date)) + (lunchSame ? '' : mealRow(plan, date, 'al'));
  const dinner = same('kd', 'ad') ? combinedRow(plan, date, 'kd', 'ad') : mealRow(plan, date, 'kd') + mealRow(plan, date, 'ad');
  return `<div class="blk"><div class="blk-h">☀️ Comida</div>${lunch}</div><div class="blk"><div class="blk-h">🌙 Cena</div>${dinner}</div>`;
}
function viewHoy() {
  const t = ui.hoyDate || today(); const isToday = t === today(); const st = cfg(); const plan = planFor(t);
  let h = top(isToday ? 'Hoy' : DOW_NAMES[dow(t)]) + `<div class="page"><div class="dnav"><button class="btn sec sm" data-act="hoy-prev" aria-label="Día anterior">‹</button><div style="text-align:center"><b>${esc(longDate(t))}</b>${isToday ? '' : '<br><button class="btn ghost sm" style="margin-top:4px" data-act="hoy-today">Volver a hoy</button>'}</div><button class="btn sec sm" data-act="hoy-next" aria-label="Día siguiente">›</button></div>` + errorHelp(store.status.error);
  if (!planIds().length) return h + `<div class="card empty"><div class="em">📅</div><h2>Aún no hay menú</h2><p class="sub">1) Carga el menú del cole del mes. 2) Crea el menú de 14 días.</p><div class="grid2"><button class="btn" data-act="go" data-to="#escuela">Menú del cole</button><button class="btn sec" data-act="go" data-to="#menu/nuevo">Crear menú</button></div></div></div>`;
  if (!plan) return h + `<div class="card empty"><div class="em">🗓️</div><p>Este día no está en ningún menú creado.</p><button class="btn sec" data-act="go" data-to="#menu">Ver menús</button></div></div>`;
  h += dayBlocks(plan, t);
  const kn = kidDayNutr(plan, t), mine = adultDayNutr(plan, t, who());
  h += `<details class="card"><summary>📊 Nutrición del día</summary><h3 style="margin-top:8px">👶 ${esc(st.kid.name)}</h3>${nutrRings(kn.n, E.REFS.kid, st.kid.kcal)}${macroBar(kn.n)}<p class="tiny">${kn.hasSchool ? 'Incluye la comida del cole (estimada con raciones estándar). ' : ''}% sobre ${num(st.kid.kcal)} kcal/día; el resto llega con el desayuno y las meriendas.</p><h3 style="margin-top:14px">🧑 ${esc(whoName())}</h3>${nutrRings(mine, E.REFS.adult, st[who()].kcal)}${macroBar(mine)}<p class="tiny">% sobre ${num(st[who()].kcal)} kcal/día (comida + cena).</p></details>`;
  return h + '</div>';
}
// ───────────── vistas: Menú (mes) ─────────────
function planDayMap() { const m = {}; for (const id of planIds()) for (const [d, day] of Object.entries(S.plans[id].days)) m[d] = { day, plan: S.plans[id] }; return m; }
function defaultMonth(map) { const t = today(); if (map[t]) return t.slice(0, 7); const ds = Object.keys(map).sort(); return (ds.find(d => d >= t) || ds[ds.length - 1] || t).slice(0, 7); }
function cellMini(day, date) {
  const sd = E.schoolDay(S.menus, date); const em = s => RECIPES_BY_ID[day.meals[s]?.r]?.emoji || '';
  const kl = day.meals.kl ? em('kl') : (sd?.kind === 'closed' ? '' : '🏫');
  return `<span class="mini"><i class="k">${kl}</i><i class="a">${em('al')}</i></span><span class="mini"><i class="k">${em('kd')}</i><i class="a">${em('ad')}</i></span>`;
}
function viewMenu() {
  const map = planDayMap(); const ids = planIds();
  let h = top('Menú') + '<div class="page">';
  if (!ids.length) return h + `<div class="card empty"><div class="em">📅</div><h2>Todavía no hay ningún menú</h2><p class="sub">El menú se crea a partir del menú del cole.</p><div class="grid2"><button class="btn sec" data-act="go" data-to="#escuela">1 · Menú del cole</button><button class="btn" data-act="go" data-to="#menu/nuevo">2 · Crear menú</button></div></div></div>`;
  const month = ui.menuMonth || defaultMonth(map); const [Y, M] = month.split('-').map(Number); const dim = new Date(Y, M, 0).getDate();
  const mv = n => { const d = new Date(Y, M - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const first = `${month}-01`; const lead = dow(first) - 1; const t = today();
  const inMonth = Object.keys(map).filter(d => d.startsWith(month)).sort();
  const sel = ui.selDay && ui.selDay.startsWith(month) && map[ui.selDay] ? ui.selDay : (map[t] && t.startsWith(month) ? t : inMonth[0] || null);
  h += `<div class="mhead"><button class="btn sec sm" data-act="menu-month" data-v="${mv(-1)}" aria-label="Mes anterior">‹</button><b>${MONTHS[M]} ${Y}</b><button class="btn sec sm" data-act="menu-month" data-v="${mv(1)}" aria-label="Mes siguiente">›</button></div>`;
  h += `<div class="cal">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="wd">${d}</div>`).join('')}${Array.from({ length: lead }, () => '<div class="cell out"></div>').join('')}`;
  for (let d = 1; d <= dim; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`; const e = map[date];
    h += e ? `<button class="cell ${date === t ? 'today' : ''} ${date === sel ? 'sel' : ''}" data-act="menu-day" data-date="${date}" aria-label="${esc(longDate(date))}"><span class="dn">${d}</span>${cellMini(e.day, date)}</button>` : `<div class="cell none"><span class="dn">${d}</span></div>`;
  }
  h += '</div>';
  h += `<div class="legend"><span><i class="k">👶</i> peque</span><span><i class="a">🧑</i> adultos</span><span>fila de arriba ☀️ comida</span><span>fila de abajo 🌙 cena</span></div>`;
  if (!inMonth.length) return h + `<div class="card empty"><p>No hay menú en este mes.</p><button class="btn" data-act="go" data-to="#menu/nuevo">＋ Crear menú</button></div></div>`;
  const e = map[sel]; const plan = e.plan; const costs = E.planCosts(plan, cfg(), S.prices);
  h += `<h3 style="margin:4px 2px 8px">${esc(longDate(sel))} <button class="btn ghost sm" style="margin-left:8px" data-act="day" data-date="${sel}">⚙ Ajustar día</button></h3>${dayBlocks(plan, sel)}`;
  h += `<div class="card flat"><div class="row between wrap"><div><div class="small sub">Menú ${esc(shortDate(plan.start))} – ${esc(shortDate(planEnd(plan)))}</div><div class="small">Compra estimada <b>${money(costs.purchase)}</b> · ≈ ${money(costs.theory / plan.n)}/día</div></div><div class="row gap"><button class="btn sec sm" data-act="plan-regen" data-plan="${plan.id}">🔄 Regenerar</button><button class="btn ghost sm" data-act="plan-delete" data-plan="${plan.id}" aria-label="Borrar este menú">🗑</button></div></div></div>`;
  h += `<details class="card"><summary>📊 Equilibrio semanal del peque</summary>${weekSummary(plan)}</details>`;
  return h + `<button class="btn block" data-act="go" data-to="#menu/nuevo">＋ Crear nuevo menú de 14 días</button></div>`;
}
function weekSummary(plan) {
  const tal = E.weeklyTallies(plan, S.menus); const labels = { pescado: ['🐟 Pescado', '≥ 3'], legumbre: ['🫘 Legumbres', '≥ 2'], huevo: ['🥚 Huevo', '≤ 4'], carne: ['🍗 Carne', '≤ 4'], red: ['🥩 Carne roja', '≤ 2'], ultra: ['🍟 Ultraprocesados', '≤ 1'] };
  const st = (k, v) => { const t = E.TARGETS[k]; if (t.min != null) return v >= t.min ? 'ok' : v === t.min - 1 ? 'mid' : 'bad'; return v <= t.max ? 'ok' : v === t.max + 1 ? 'mid' : 'bad'; };
  return Object.entries(tal).sort().map(([wk, t]) => `<div class="card flat"><h3>Semana del ${esc(shortDate(wk))}</h3>${Object.entries(labels).map(([k, [l, o]]) => `<div class="tl ${st(k, t[k])}"><span class="sw"></span><span class="grow">${l}</span><b>${t[k]}</b><span class="tiny">objetivo ${o}</span></div>`).join('')}</div>`).join('') + '<p class="tiny">Cuenta las comidas y cenas del peque (cole incluido). Objetivos orientativos de patrón mediterráneo, no una pauta médica. Las semanas parciales pueden salir incompletas.</p>';
}
function viewNuevoMenu() {
  const start = ui.newStart || nextSunday(); const end = addDays(start, 13); const months = [...new Set([start.slice(0, 7), end.slice(0, 7)])];
  const missing = months.filter(m => !S.menus[m] || !Object.values(S.menus[m].days || {}).some(d => d.kind === 'school' && d.first));
  return top('Nuevo menú', { back: true }) + `<div class="page"><div class="card"><h2>Menú de 14 días</h2><label class="fld">Primer día del menú</label><input type="date" id="newStart" value="${start}"><p class="tiny">Por defecto empieza en domingo (día de batch cooking): domingo + 2 semanas. Termina el ${esc(longDate(end))}.</p>
  ${missing.length ? `<div class="alert"><div class="ic">🏫</div><div>Falta el menú del cole de ${missing.map(m => MONTHS[+m.slice(5)] + ' ' + m.slice(0, 4)).join(' y ')}. Puedes generar el menú igualmente y recalcularlo al cargar el cole. <a href="#escuela/${missing[0]}">Cargar menú del cole</a></div></div>` : '<p class="small" style="color:var(--green-d)">✔ Menú del cole cargado para estas fechas.</p>'}
  <button class="btn block" style="margin-top:8px" data-act="create-plan">Generar menú y lista de la compra</button></div></div>`;
}
// ───────────── vistas: Compra ─────────────
function viewCompra() {
  const items = Object.entries(S.shopping).map(([id, x]) => ({ id, ...x })); const tot = items.length, done = items.filter(i => i.checked).length;
  const cost = items.filter(i => i.src === 'menu' && !i.checked).reduce((s, i) => s + (i.cost || 0), 0); const nAlexa = alexaLines().length;
  let h = top('Compra') + '<div class="page">' + errorHelp(store.status.error);
  h += `<form data-form="add" class="card"><div class="addrow"><input id="addName" list="foodlist" placeholder="Añadir artículo…" autocomplete="off" enterkeyhint="done"><input id="addQty" placeholder="Cant." style="max-width:92px" autocomplete="off"><button class="btn" type="submit" aria-label="Añadir">＋</button></div><datalist id="foodlist">${FOODS_LIST.filter(f => !f.school && !f.virtual).map(f => `<option value="${esc(f.name)}">`).join('')}</datalist></form>`;
  if (!tot) return h + `<div class="card empty"><div class="em">🛒</div><p>La lista está vacía.</p>${planIds().length ? '<button class="btn" data-act="shop-sync">Crear lista desde el menú</button>' : '<p class="sub small">Cuando generes un menú, la lista se crea sola.</p>'}</div></div>`;
  h += `<div class="card"><div class="row between"><b>${done} de ${tot} comprados</b><span class="small sub">≈ ${money(cost)} por comprar</span></div><div class="bar" style="margin:8px 0 10px"><i style="width:${tot ? done * 100 / tot : 0}%"></i></div><div class="row gap"><button class="btn grow" data-act="alexa-open" ${nAlexa ? '' : 'disabled'}>📋 Copiar para Alexa (${nAlexa})</button><button class="btn sec" data-act="shop-more" aria-label="Más opciones">⋯</button></div></div>`;
  const by = {}; items.forEach(i => (by[i.section || 'Otros'] ||= []).push(i));
  for (const s of [...SECTIONS, 'Otros']) if (by[s]) {
    const list = by[s].sort((a, b) => (!!a.checked - !!b.checked) || a.name.localeCompare(b.name, 'es')); const open = !dev.collapsed[s]; const pend = list.filter(i => !i.checked).length;
    h += `<div class="acc ${open ? '' : 'shut'}"><button type="button" class="acc-h" data-act="sec-toggle" data-sec="${esc(s)}" aria-expanded="${open}"><span class="arr">▼</span>${esc(s)}<span class="cnt">${pend ? pend + ' pendientes' : '✔ todo comprado'}</span></button><div class="acc-b">`;
    for (const i of list) h += `<div class="it ${i.checked ? 'done' : ''}"><label class="tick" aria-label="Comprado: ${esc(i.name)}"><input type="checkbox" data-chg="shop-check" data-id="${i.id}" ${i.checked ? 'checked' : ''}></label><div class="it-main" role="button" tabindex="0" data-act="item" data-id="${i.id}"><div class="nm">${i.emoji || ''} ${esc(i.name)}${i.seasonal ? ' <span class="chip g">🍂</span>' : ''}</div><div class="q">${esc([i.ql && i.src === 'menu' ? i.qty : i.qty, i.note].filter(Boolean).join(' · '))}</div></div><span class="go" aria-hidden="true">›</span></div>`;
    h += '</div></div>';
  }
  return h + '<p class="tiny">Marca el ✔ de la izquierda cuando lo compres. Toca el nombre para ver el producto. Se sincroniza en directo entre los móviles.</p></div>';
}
// ───────────── vistas: Recetas, receta, modo cocina, batch ─────────────
function viewCocina(arg) {
  const tab = arg === 'batch' ? 'batch' : 'rec'; const plan = planFor(today()) || activePlan();
  let h = top('Recetas') + '<div class="page"><div class="seg"><a href="#cocina" class="' + (tab === 'rec' ? 'on' : '') + '">Recetas</a><a href="#cocina/batch" class="' + (tab === 'batch' ? 'on' : '') + '">Batch cooking</a></div>';
  if (tab === 'batch') {
    if (!plan) return h + '<div class="card empty"><div class="em">👩‍🍳</div><p>Crea un menú para ver las sesiones de batch cooking.</p></div></div>';
    const bs = E.batchesOf(plan); if (!bs.length) return h + '<div class="card empty"><div class="em">👩‍🍳</div><p>Este menú no tiene comidas de táper.</p></div></div>';
    h += '<p class="sub small">Sesiones de cocina para dejar listas las comidas de los adultos de lunes a viernes.</p>';
    for (const b of bs) { const days = b.items.reduce((s, i) => s + i.dates.length, 0); h += `<div class="card tile" role="button" tabindex="0" data-act="go" data-to="#batch/${b.date}"><div class="em">👩‍🍳</div><div class="grow"><b>${esc(longDate(b.date))}</b><div class="small sub">${b.items.map(i => RECIPES_BY_ID[i.r].emoji + ' ' + RECIPES_BY_ID[i.r].name).join(' · ')}</div></div><span class="chip">${days} días</span></div>`; }
    return h + '</div>';
  }
  const filters = [['all', 'Todas'], ['D', 'Cenas'], ['L', 'Comidas'], ['pescado', '🐟'], ['carne', '🍗'], ['huevo', '🥚'], ['legumbre', '🫘'], ['verdura', '🥦'], ['taper', '🥡 Táper'], ['fast', '⏱ ≤30 min'], ['season', '🍂 De temporada']];
  h += `<input id="rq" placeholder="Buscar receta o ingrediente…" value="${esc(ui.rq)}" autocomplete="off"><div class="chips" style="margin-top:8px">${filters.map(([k, l]) => `<button class="chip ${ui.rf === k ? 'on' : ''}" data-act="rf" data-v="${k}">${l}</button>`).join('')}</div>`;
  const q = norm(ui.rq); const m = ui.seasonMonth || monthOf(today());
  if (ui.rf === 'season') { const inS = E.seasonalNow(m); h += `<div class="card"><div class="chips" style="padding-bottom:6px">${MONTHS.slice(1).map((n, i) => `<button class="chip ${m === i + 1 ? 'on' : ''}" data-act="season-m" data-v="${i + 1}">${n.slice(0, 3)}</button>`).join('')}</div><h3>De temporada en ${MONTHS[m]}</h3><div class="row wrap gap">${inS.map(f => `<span class="chip g">${f.emoji} ${esc(f.name)}</span>`).join('')}</div></div>`; }
  const list = RECIPES.filter(r => (!q || norm(r.name).includes(q) || r.ings.some(([id]) => norm(FOODS[id]?.name).includes(q))) && (ui.rf === 'all' || (ui.rf === 'D' && r.kind.includes('D')) || (ui.rf === 'L' && r.kind.includes('L')) || ui.rf === r.main || (ui.rf === 'taper' && r.taper) || (ui.rf === 'fast' && r.time <= 30) || (ui.rf === 'season' && r.ings.filter(([id]) => isSeasonal(id)).length && r.ings.filter(([id]) => isSeasonal(id)).every(([id]) => inSeason(id, m)))));
  h += `<div class="grid2" style="margin-top:4px">${list.map(r => { const rt = rating(r.id); return `<div class="rcard" role="button" tabindex="0" data-act="go" data-to="#receta/${r.id}"><div class="em">${r.emoji}</div><div class="nm">${esc(r.name)}</div><div class="small sub">⏱ ${r.time} min ${rt.adults ? '· ★ ' + rt.adults.toFixed(1) : ''} ${rt.kid ? ['', '😖', '😐', '😋'][rt.kid] : ''}</div>${seasonBadge(r)}</div>`; }).join('')}</div>${list.length ? '' : '<div class="empty">No hay recetas con ese filtro.</div>'}</div>`;
  return h;
}
const amount = (id, g) => { const f = FOODS[id]; return f?.unitG ? `${Math.round(g)} g (≈ ${(g / f.unitG).toFixed(g / f.unitG < 3 ? 1 : 0).replace('.0', '')} ud)` : `${Math.round(g)} g`; };
function viewReceta(id) {
  const r = RECIPES_BY_ID[id]; if (!r) return top('Receta', { back: true }) + '<div class="page"><div class="empty">Receta no encontrada.</div></div>';
  const st = cfg(); const rt = rating(r.id); const pk = ui.portions; const af = (st.a.f + st.b.f) / 2; const myRt = S.ratings[r.id]?.[who()] || 0;
  const ings = r.ings.map(([i, g]) => [i, g * ((r.kid ?? .5) * pk.kid + af * pk.ad)]); const adds = (r.add?.i || []).map(([i, g]) => [i, g * af * pk.ad]);
  const kn = E.recipeNutr(r, 'kid', st), an = E.recipeNutr(r, 'a', st);
  return top(esc(r.name), { back: true, extra: `<button class="btn sec sm" data-act="shop-recipe" data-rid="${r.id}">🛒 A la lista</button>` }) + `<div class="page"><div class="card"><div class="hero"><div class="em">${r.emoji}</div><div class="grow"><div style="display:flex;gap:4px;flex-wrap:wrap">${recipeChips(r)}${r.main ? `<span class="chip">${MAIN_EMOJI[r.main] || ''} ${GROUP_LABEL[r.main] || r.main}</span>` : ''}${seasonBadge(r)}</div><p class="small sub" style="margin-top:8px">${r.kind === 'D' ? 'Ideal para cenas' : r.kind === 'L' ? 'Para comidas (no para cenas)' : 'Sirve para comida y cena'}.${r.tip ? ' ' + esc(r.tip) : ''}</p></div></div><button class="btn block" style="margin-top:10px" data-act="cook" data-rid="${r.id}">▶ Modo cocina (paso a paso)</button></div>
  <div class="card"><h2>Ingredientes</h2><div class="row between wrap" style="margin-bottom:6px"><span class="small">Raciones:</span><span class="row gap"><span>👶</span><button class="btn sec sm" data-act="portion" data-k="kid" data-d="-1">−</button><b>${pk.kid}</b><button class="btn sec sm" data-act="portion" data-k="kid" data-d="1">＋</button><span style="margin-left:8px">🧑</span><button class="btn sec sm" data-act="portion" data-k="ad" data-d="-1">−</button><b>${pk.ad}</b><button class="btn sec sm" data-act="portion" data-k="ad" data-d="1">＋</button></span></div>
  ${ings.map(([i, g]) => `<div class="ing"><span>${FOODS[i]?.emoji || ''} ${esc(FOODS[i]?.name || i)}${isSeasonal(i) && inSeason(i, monthOf(today())) ? ' 🍂' : ''}</span><b>${amount(i, g)}</b></div>`).join('')}
  ${adds.length ? `<h3 style="margin-top:10px">Extra para adultos</h3><p class="small sub">${esc(r.add.t)}</p>${adds.map(([i, g]) => `<div class="ing"><span>${FOODS[i]?.emoji || ''} ${esc(FOODS[i]?.name || i)}</span><b>${amount(i, g)}</b></div>`).join('')}` : ''}<p class="tiny">Aceite, sal y especias: se asume que hay en casa. 👶 = ración de peque (≈ la mitad de la de un adulto).</p></div>
  <div class="card"><h2>Preparación</h2>${r.steps.map((s, i) => { const mm = s.match(/(\d+)(?:-(\d+))? ?min/); return `<div class="step"><div class="n">${i + 1}</div><div class="grow">${esc(s)}${mm ? ` <button class="chip" data-act="timer" data-min="${mm[2] || mm[1]}">⏲ ${mm[2] || mm[1]} min</button>` : ''}</div></div>`; }).join('')}</div>
  <div class="card"><h2>Información nutricional</h2><h3>👶 Ración del peque <span class="tiny">(${num(kn.k)} kcal ≈ ${E.pct(kn.k, st.kid.kcal)} % del día)</span></h3>${nutrRings(kn, E.REFS.kid, st.kid.kcal)}${macroBar(kn)}<h3 style="margin-top:12px">🧑 Ración de adulto</h3>${nutrRings(an, E.REFS.adult, st.a.kcal)}${macroBar(an)}<p class="tiny">Incluye una pieza de fruta de postre. % sobre la referencia diaria orientativa.</p></div>
  <div class="card"><h2>Coste</h2><div class="kv"><span>Ración del peque</span><b>${money(E.recipeCost(r, 'kid', st, S.prices))}</b></div><div class="kv"><span>Ración de adulto</span><b>${money(E.recipeCost(r, 'a', st, S.prices))}</b></div><div class="kv"><span>Para ${pk.kid} peque + ${pk.ad} adultos</span><b>${money(E.recipeCost(r, 'kid', st, S.prices) * pk.kid + E.recipeCost(r, 'a', st, S.prices) * pk.ad)}</b></div></div>
  <div class="card"><h2>Valoración de la familia</h2><p class="small">👶 ¿Le gusta al peque?</p>${faces(rt.kid, r.id)}<p class="small" style="margin-top:10px">🧑 Tu nota (${esc(whoName())})</p>${stars(myRt, 'rate-ad')}<p class="tiny">${rt.adults ? `Media de adultos: ★ ${rt.adults.toFixed(1)}. ` : ''}Las recetas mal valoradas aparecen menos en los menús nuevos y las favoritas más.</p></div></div>`;
}
function viewCook(id) {
  const r = RECIPES_BY_ID[id]; if (!r) return ''; const i = Math.max(0, Math.min(ui.cook?.i || 0, r.steps.length - 1)); const s = r.steps[i]; const mm = s.match(/(\d+)(?:-(\d+))? ?min/);
  return `<div class="cook"><div class="row between"><b>${r.emoji} ${esc(r.name)}</b><button class="btn sec sm" data-act="cook-exit" data-rid="${r.id}">✕ Salir</button></div><div class="prog" style="margin:12px 0"><i style="width:${(i + 1) * 100 / r.steps.length}%"></i></div><div class="tiny">Paso ${i + 1} de ${r.steps.length}</div><div class="txt">${esc(s)}${mm ? `<div style="margin-top:16px"><button class="btn" data-act="timer" data-min="${mm[2] || mm[1]}">⏲ Temporizador ${mm[2] || mm[1]} min</button> <span id="timerOut" class="small"></span></div>` : ''}</div><div class="grid2"><button class="btn sec" data-act="cook-prev" ${i === 0 ? 'disabled' : ''}>‹ Anterior</button>${i === r.steps.length - 1 ? `<button class="btn" data-act="cook-exit" data-rid="${r.id}">✔ Terminado</button>` : '<button class="btn" data-act="cook-next">Siguiente ›</button>'}</div></div>`;
}
function viewBatch(date) {
  const plan = planFor(date) || activePlan(); const b = plan && E.batchesOf(plan).find(x => x.date === date); if (!b) return top('Batch', { back: true }) + '<div class="page"><div class="empty">No hay batch en esa fecha.</div></div>';
  const st = cfg(); const tot = {}; const items = b.items.map(it => ({ ...it, r: RECIPES_BY_ID[it.r] })).sort((a, c) => c.r.time - a.r.time);
  for (const it of items) for (const w of ['a', 'b']) for (const [id, g] of E.recipeIngsFor(it.r, w, st, false)) tot[id] = (tot[id] || 0) + g * it.dates.length;
  return top('Batch cooking', { back: true }) + `<div class="page"><div class="card"><h2>👩‍🍳 ${esc(longDate(date))}</h2><p class="sub small">Cocina ${items.length} recetas para dejar las comidas de lunes a viernes de los dos adultos.</p>${items.map(it => `<div class="mrow a" role="button" tabindex="0" data-act="go" data-to="#receta/${it.r.id}"><div class="em">${it.r.emoji}</div><div class="grow"><div class="mt">${esc(it.r.name)}</div><div class="small sub">${it.dates.length * 2} raciones de adulto · ⏱ ${it.r.time} min</div></div></div>`).join('')}<p class="small"><b>Orden sugerido:</b> empieza por ${esc(items[0].r.name)} (la más larga) y aprovecha los tiempos de horno o cocción para preparar el resto.</p></div>
  <div class="card"><h2>🥡 Reparto en tápers</h2>${items.flatMap(it => it.dates.map(d => ({ d, it }))).sort((a, c) => a.d < c.d ? -1 : 1).map(({ d, it }) => { const fz = E.frozenLunch(d, it.r); return `<div class="kv"><span>${esc(DOW_NAMES[dow(d)])} ${parse(d).getDate()} · ${it.r.emoji} ${esc(it.r.name)}</span><span class="chip ${fz ? 'b' : ''}">${fz ? '🧊 congelar' : '🥡 nevera'}</span></div>`; }).join('')}<p class="tiny">Deja enfriar antes de cerrar los tápers (máx. 2 h fuera de la nevera) y etiqueta con la fecha. Los congelados se sacan a la nevera la noche anterior (la app te avisa).</p></div>
  <div class="card"><h2>🛒 Ingredientes de esta sesión</h2>${Object.entries(tot).sort((a, c) => FOODS[a[0]].name.localeCompare(FOODS[c[0]].name, 'es')).map(([i, g]) => `<div class="ing"><span>${FOODS[i].emoji} ${esc(FOODS[i].name)}</span><b>${amount(i, g)}</b></div>`).join('')}</div>
  <div class="card"><h2>Pasos</h2>${items.map(it => `<details><summary>${it.r.emoji} ${esc(it.r.name)}</summary>${it.r.steps.map((s, i) => `<div class="step"><div class="n">${i + 1}</div><div class="grow">${esc(s)}</div></div>`).join('')}</details>`).join('')}</div></div>`;
}

// ───────────── vistas: Más, Avisos, Ajustes, Menú del cole, Despensa, Precios ─────────────
function viewMas() {
  const tiles = [['🏫', 'Menú del cole', 'Cargar por PDF, foto o escribir, y revisar', '#escuela'], ['🔔', 'Avisos y notificación diaria', 'La campana y el aviso de cada mañana', '#avisos'], ['🏠', 'Despensa', 'Lo que ya tienes en casa', '#despensa'], ['💶', 'Precios', 'Ajusta los precios con tus tickets', '#precios'], ['⚙️', 'Ajustes', 'Familia, nombres, raciones y sincronización', '#ajustes']];
  return top('Más') + `<div class="page">${tiles.map(([e, t, s, l]) => `<a class="card tile" href="${l}"><div class="em">${e}</div><div class="grow"><b>${t}</b><div class="small sub">${s}</div></div><span>›</span></a>`).join('')}<p class="tiny" style="text-align:center">Menú Familiar · versión ${APP_VERSION}</p></div>`;
}
function pushPanel() {
  const cap = pushCap(); const p = myPush(); const doc = S.push[dev.deviceId]; const on = !!(doc && doc.enabled && doc.sub);
  const prev = composeDaily({ date: today(), plan: planFor(today()), menus: S.menus, prefs: p });
  let h = '<div class="card"><h2>📲 Notificación diaria en este móvil</h2>';
  if (!cap.api) {
    h += cap.ios && !cap.standalone ? '<div class="alert"><div class="ic">📱</div><div><b>Abre la app desde su icono</b><br>En el iPhone las notificaciones solo funcionan si abres Menú Familiar desde el icono de la pantalla de inicio, no desde Safari. Si aún no la has instalado: Compartir → Añadir a pantalla de inicio.</div></div>' : '<div class="alert"><div class="ic">⚠️</div><div>Este navegador no admite notificaciones.</div></div>';
    return h + '</div>';
  }
  if (cap.perm === 'denied') return h + '<div class="alert"><div class="ic">🚫</div><div><b>Las notificaciones están bloqueadas</b><br>Actívalas en los ajustes del móvil: <b>Ajustes → Notificaciones → Menú Familiar</b> (en Android: mantén pulsado el icono → Info. de la app → Notificaciones).</div></div></div>';
  if (!on) return h + `<p class="sub small">Cada mañana, hacia las 7:00, recibirás un aviso con lo que toca hoy para el peque y para los adultos, y lo que hay que preparar para mañana. Cada móvil tiene su propia configuración.</p><button class="btn block" data-act="push-enable">🔔 Activar en este móvil</button></div>`;
  h += `<div class="row between"><label for="pushTime"><b>Hora</b></label><select id="pushTime" data-chg="push-time" style="width:auto">${PUSH_TIMES.map(t => `<option value="${t}" ${p.time === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div><div style="margin-top:6px"><b>Qué incluir</b></div>`;
  h += PUSH_FIELDS.map(([k, l]) => `<label class="sw-row"><span>${l}</span><input type="checkbox" data-chg="push-inc" data-k="${k}" ${p.inc[k] ? 'checked' : ''}></label>`).join('');
  h += `<div class="small sub" style="margin:10px 0 6px">Así se verá:</div><div class="preview"><b>${esc(prev.title)}</b>${esc(prev.body)}</div>`;
  h += `<div class="grid2" style="margin-top:10px"><button class="btn sec" data-act="push-test">▶ Probar en este móvil</button><button class="btn ghost" data-act="push-off">Desactivar</button></div>`;
  h += `<p class="tiny">${doc.lastSent ? `Última notificación enviada por el servidor: ${esc(doc.lastSent)}. ` : 'Todavía no ha llegado ninguna desde el servidor. '}El envío lo hace un proceso gratuito de GitHub que se ejecuta cada pocos minutos: llega hacia la hora elegida, a veces con algunos minutos de retraso.</p></div>`;
  const others = Object.entries(S.push).filter(([id, d]) => id !== dev.deviceId && d.enabled && d.sub);
  if (others.length) h += `<div class="card flat"><b>Otros móviles</b>${others.map(([, d]) => `<div class="kv"><span>${esc(d.name || 'Móvil')}</span><span>${esc(d.time || '07:00')}</span></div>`).join('')}<p class="tiny">Cada móvil se configura desde sí mismo.</p></div>`;
  return h;
}
function viewAvisos() {
  const sw = (k, label) => `<label class="sw-row"><span>${label}</span><input type="checkbox" data-chg="alert-pref" data-k="${k}" ${dev.alerts[k] ? 'checked' : ''}></label>`;
  return top('Avisos', { back: true }) + `<div class="page">${pushPanel()}
  <div class="card"><h2>🔔 Campana de la app</h2><p class="tiny">Los avisos aparecen en la campana de arriba. Solo afecta a este móvil.</p>${sw('all', 'Mostrar avisos')}${sw('descongelar', '🧊 Sacar táper del congelador')}${sw('remojo', '💧 Poner legumbres en remojo')}${sw('batch', '👩‍🍳 Batch cooking')}${sw('compra', '🛒 Compra pendiente')}</div></div>`;
}
function viewAjustes() {
  const st = cfg(); const cloud = store.mode === 'cloud';
  return top('Ajustes', { back: true }) + `<div class="page">${errorHelp(store.status.error)}
  <div class="card"><h2>👨‍👩‍👦 Familia y sincronización</h2>${cloud ? `<p class="small sub">Código de la familia (el otro móvil lo necesita para unirse):</p><div class="code" style="font-size:20px">${esc(dev.fam)}</div><div class="grid2" style="margin-top:8px"><button class="btn sec" data-act="copy-code">Copiar</button><button class="btn sec" data-act="share-code">Compartir</button></div><button class="btn ghost block" style="margin-top:8px" data-act="change-code">Cambiar el código (si se ha compartido por error)</button>` : '<p class="small sub">Modo <b>solo este móvil</b>: los datos no se sincronizan.</p>'}<button class="btn ghost block" style="margin-top:8px" data-act="leave-family">Salir de la familia en este móvil</button></div>
  <div class="card"><h2>🙋 Este móvil</h2><div class="grid2"><button class="btn ${dev.who === 'a' ? '' : 'sec'}" data-act="set-who" data-v="a">Soy ${esc(st.a.name)}</button><button class="btn ${dev.who === 'b' ? '' : 'sec'}" data-act="set-who" data-v="b">Soy ${esc(st.b.name)}</button></div></div>
  <div class="card"><h2>🧾 Nombres y raciones</h2><label class="fld">Adulto 1</label><input data-chg="name" data-k="a" value="${esc(st.a.name)}"><label class="fld">Adulto 2</label><input data-chg="name" data-k="b" value="${esc(st.b.name)}"><label class="fld">Peque</label><input data-chg="name" data-k="kid" value="${esc(st.kid.name)}">
  <div class="grid2"><div><label class="fld">kcal/día del peque</label><input type="number" inputmode="numeric" data-chg="num" data-path="kid.kcal" value="${st.kid.kcal}"></div><div><label class="fld">kcal/día ${esc(st.a.name)}</label><input type="number" inputmode="numeric" data-chg="num" data-path="a.kcal" value="${st.a.kcal}"></div><div><label class="fld">kcal/día ${esc(st.b.name)}</label><input type="number" inputmode="numeric" data-chg="num" data-path="b.kcal" value="${st.b.kcal}"></div><div><label class="fld">Ración ${esc(st.a.name)} (×)</label><input type="number" step="0.1" inputmode="decimal" data-chg="num" data-path="a.f" value="${st.a.f}"></div><div><label class="fld">Ración ${esc(st.b.name)} (×)</label><input type="number" step="0.1" inputmode="decimal" data-chg="num" data-path="b.f" value="${st.b.f}"></div></div><p class="tiny">Las kcal son una referencia orientativa para calcular porcentajes; no sustituyen el criterio del pediatra o de un dietista. La ración 1,0 equivale a una porción estándar de adulto.</p></div>
  <div class="card"><h2>🍽 Menú</h2><label class="sw-row" style="border-top:0"><span>Aprovechar sobras de la cena para la comida del día siguiente<br><span class="tiny">Se aplica al generar un menú nuevo</span></span><input type="checkbox" data-chg="bool" data-path="leftovers" ${st.leftovers ? 'checked' : ''}></label><label class="sw-row"><span>Incluir aceite, harina y básicos en la lista<br><span class="tiny">Si no, se asume que siempre hay en casa</span></span><input type="checkbox" data-chg="bool" data-path="includeStaples" ${st.includeStaples ? 'checked' : ''}></label></div>
  <div class="card"><h2>ℹ️ Aplicación</h2><div class="kv"><span>Versión</span><b>${APP_VERSION}</b></div><div class="kv"><span>Datos</span><b>${cloud ? 'Nube (Firebase)' : 'Solo este móvil'}</b></div><button class="btn sec block" style="margin-top:8px" data-act="update-app">Buscar actualización y recargar</button><p class="tiny">Información nutricional estimada con tablas de composición y raciones estándar. Orientativa; no sustituye el consejo médico o de un dietista.</p></div></div>`;
}
function viewEscuela(arg) {
  const month = /^\d{4}-\d{2}$/.test(arg) ? arg : (ui.escMonth || today().slice(0, 7)); ui.escMonth = month;
  const [Y, M] = month.split('-').map(Number); const dim = new Date(Y, M, 0).getDate(); const menu = S.menus[month]?.days || {};
  const mv = n => { const d = new Date(Y, M - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const o = ui.ocr;
  // OJO: los id «menuFile», «menuText» y «ocrp», y el texto del botón/ayuda los usa menu-import.js (lector de PDF y fotos)
  let h = top('Menú del cole', { back: true }) + `<div class="page"><div class="row between" style="margin-bottom:10px"><button class="btn sec sm" data-act="go" data-to="#escuela/${mv(-1)}">‹</button><b style="text-transform:capitalize">${MONTHS[M]} ${Y}</b><button class="btn sec sm" data-act="go" data-to="#escuela/${mv(1)}">›</button></div>
  <div class="card"><h2>📷 Cargar el menú del mes</h2><p class="sub small">Sube el PDF del menú (es lo más fiable), haz una foto con la cámara o elige una imagen de la galería. Se lee el menú completo del mes y queda listo para revisar. Los alérgenos y el pan no se tienen en cuenta.</p>
  <input type="file" id="menuFile" accept="image/*,application/pdf,.pdf" style="display:none"><div class="grid2"><label class="btn" for="menuFile" style="text-align:center">🖼️ Galería o PDF</label><button class="btn sec" data-act="school-example">Ver formato de texto</button></div>
  ${o ? `<div class="hint" style="margin-top:8px">${o.state === 'work' ? `⏳ ${esc(o.msg)} <b id="ocrp">${o.p || 0}%</b>` : o.state === 'err' ? `⚠️ ${esc(o.msg)}. Puedes escribir o pegar el texto a mano.` : esc(o.msg)}</div>` : ''}
  <label class="fld">Texto del menú (puedes corregirlo o pegarlo aquí)</label><textarea id="menuText" placeholder="1: Lentejas con verduras / Merluza a la plancha / Fruta&#10;2: Macarrones con tomate / Pollo asado / Yogur&#10;3: FESTIVO" data-live="1">${esc(ui.menuText)}</textarea>
  <div class="grid2" style="margin-top:8px"><button class="btn" data-act="school-parse">Interpretar texto</button><button class="btn ghost" data-act="school-clear-text">Borrar texto</button></div></div>
  <div class="hint" style="margin-bottom:10px">Revisa cada día: ✓ significa plato reconocido (se calcula su nutrición); ⚠ significa que no lo reconozco y puedes indicar a qué se parece. Todo se guarda solo.</div>`;
  let lastW = '';
  for (let d = 1; d <= dim; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`; if (dow(date) > 5) continue; const wk = weekKey(date); if (wk !== lastW) { h += `<div class="blk-h">Semana del ${esc(shortDate(wk))}</div>`; lastW = wk; }
    const x = menu[date] || {}; const kind = x.kind || ''; const sl = kind === 'school' ? E.schoolLunch(x) : null;
    h += `<div class="card"><div class="row between"><b>${esc(shortDate(date))}</b><select data-chg="school-kind" data-date="${date}" style="width:auto"><option value="" ${!kind ? 'selected' : ''}>— sin datos —</option><option value="school" ${kind === 'school' ? 'selected' : ''}>Hay cole</option><option value="closed" ${kind === 'closed' ? 'selected' : ''}>Festivo / sin cole</option></select></div>`;
    if (kind === 'school') {
      for (const [f, lab, slot] of [['first', 'Primer plato', '1'], ['second', 'Segundo plato', '2'], ['dessert', 'Postre', 'P']]) {
        const dsh = resolveDish(x[f], x[f + 'T'], slot); const opts = DISHES.filter(t => t.t === slot);
        h += `<div class="dish"><input data-chg="school" data-date="${date}" data-field="${f}" placeholder="${lab}" value="${esc(x[f] || '')}" aria-label="${lab} ${esc(shortDate(date))}"><div class="row gap wrap"><select data-chg="school" data-date="${date}" data-field="${f}T" style="flex:1;min-height:36px;padding:4px 8px;font-size:13px" aria-label="Tipo de ${lab.toLowerCase()}"><option value="">${x[f] ? (dsh.matched ? '✓ ' + esc(dsh.name) + ' (auto)' : '⚠ Sin reconocer: elige tipo') : 'Tipo (auto)'}</option>${opts.map(t => `<option value="${t.id}" ${x[f + 'T'] === t.id ? 'selected' : ''}>${esc(t.n)}</option>`).join('')}</select></div></div>`;
      }
      if (sl) h += `<div class="small sub">≈ ${Math.round(sl.nutr.k)} kcal · ${Math.round(sl.nutr.p)} g prot. · ${Math.round(sl.nutr.fe * 10) / 10} mg hierro${sl.unknown ? ` · <span style="color:var(--warn)">⚠ ${sl.unknown} sin reconocer (no suman)</span>` : ''}</div>`;
    }
    h += '</div>';
  }
  if (planIds().length) h += '<button class="btn block" data-act="school-recalc">🔄 Recalcular el menú activo con este menú del cole</button>';
  return h + '</div>';
}
function viewDespensa() {
  const items = Object.entries(S.pantry).map(([id, x]) => ({ id, ...x })).filter(x => FOODS[x.id]);
  return top('Despensa', { back: true }) + `<div class="page"><div class="hint" style="margin-bottom:10px">Lo que ya tienes en casa se descuenta de la lista de la compra. Las cantidades son en gramos. Se rellena sola con «Sobrantes a despensa» (en la lista de la compra, botón ⋯) o a mano.</div>
  <form data-form="pantry" class="card"><div class="addrow"><input id="pName" list="pfoods" placeholder="Alimento…" autocomplete="off"><input id="pG" type="number" inputmode="numeric" placeholder="g" style="max-width:90px"><button class="btn" type="submit">＋</button></div><datalist id="pfoods">${FOODS_LIST.filter(f => !f.school && !f.virtual && !f.staple).map(f => `<option value="${esc(f.name)}">`).join('')}</datalist></form>
  ${items.length ? `<div class="card">${items.sort((a, b) => FOODS[a.id].name.localeCompare(FOODS[b.id].name, 'es')).map(x => `<div class="sw-row"><span style="font-size:22px">${FOODS[x.id].emoji}</span><div class="grow"><b>${esc(FOODS[x.id].name)}</b></div><input type="number" inputmode="numeric" style="width:92px" data-chg="pantry-g" data-id="${x.id}" value="${Math.round(x.g || 0)}" aria-label="Gramos de ${esc(FOODS[x.id].name)}"><span class="small">g</span><button class="btn sec sm" data-act="pantry-del" data-id="${x.id}" aria-label="Quitar">✕</button></div>`).join('')}</div>` : '<div class="empty"><div class="em">🏠</div><p>La despensa está vacía.</p></div>'}</div>`;
}
function viewPrecios() {
  let h = top('Precios', { back: true }) + '<div class="page"><div class="hint" style="margin-bottom:10px"><b>Productos de Mercadona</b> con el precio de comparadores públicos (septiembre–noviembre 2026). Los marcados con ⚠ no están confirmados. Corrígelos con tus tickets y todos los costes se recalculan.</div>';
  for (const s of SECTIONS) { const fs = FOODS_LIST.filter(f => f.sect === s && !f.school && !f.virtual); if (!fs.length) continue; h += `<div class="blk-h">${s}</div><div class="card">${fs.map(f => { const mine = S.prices[f.id]?.price; const pk = E.packOf(f.id, S.prices); return `<div class="sw-row"><span style="font-size:22px">${f.emoji}</span><div class="grow"><b>${esc(f.name)}</b><div class="tiny">${esc(pk.name)}${pk.loose ? ' · a peso' : ''}${!pk.v ? ' · ⚠ por confirmar' : ''}</div></div><input type="number" step="0.01" inputmode="decimal" style="width:84px" data-chg="price" data-id="${f.id}" value="${pk.price.toFixed(2)}" aria-label="Precio de ${esc(f.name)}"><span class="small">€</span>${mine != null ? `<button class="btn sec sm" data-act="price-reset" data-id="${f.id}" title="Restablecer" aria-label="Restablecer precio">↺</button>` : ''}</div>`; }).join('')}</div>`; }
  return h + '</div>';
}
function viewBienvenida() {
  let h = `<div class="page"><div class="empty"><div class="em">🥗</div><h1>Menú Familiar</h1><p class="sub">Menús, recetas y lista de la compra para toda la familia, a partir del menú del cole.</p></div>`;
  if (ui.bootError) h += `<div class="alert"><div class="ic">⚠️</div><div>${esc(ui.bootError)}</div></div>`;
  if (firebaseConfig) {
    h += `<div class="card"><h2>Primer móvil</h2><p class="sub">Crea la familia. Se generará un código que usará el otro móvil.</p><button class="btn block" data-act="create-family">Crear familia nueva</button></div>
    <div class="card"><h2>Segundo móvil</h2><p class="sub">Escribe el código de la familia que se generó en el primer móvil.</p><input id="joinCode" placeholder="XXXX-XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" value="${esc(ui.joinCode)}">${ui.joinError ? `<p class="small" style="color:var(--bad)">${esc(ui.joinError)}</p>` : ''}<button class="btn block" style="margin-top:10px" data-act="join-family">Unirme</button></div>`;
  } else h += '<div class="card"><h2>Sincronización sin configurar</h2><p class="sub">Todavía no se ha rellenado <b>firebase-config.js</b>, así que la lista no puede sincronizarse entre móviles.</p></div>';
  return h + '<div class="card flat"><h3>Solo para probar en este móvil</h3><p class="sub small">Los datos se guardan únicamente aquí y no se sincronizan con nadie.</p><button class="btn sec block" data-act="local-family">Usar sin sincronizar</button></div></div>';
}
function viewSetup() {
  const st = cfg(); const code = dev.mode === 'cloud' ? dev.fam : null;
  return `<div class="page"><div class="top" style="padding-left:0"><h1>Bienvenida</h1></div>${code ? `<div class="card"><h2>Código de la familia</h2><div class="code">${esc(code)}</div><p class="sub small">Guárdalo: lo necesitará el otro móvil (Menú Familiar → «Unirme»). Quien lo tenga puede ver y editar los datos de la familia. Lo encontrarás siempre en Más → Ajustes.</p><div class="row gap"><button class="btn sec grow" data-act="copy-code">Copiar código</button><button class="btn sec grow" data-act="share-code">Compartir</button></div></div>` : ''}
  <div class="card"><h2>¿Quién eres en este móvil?</h2><div class="grid2"><button class="btn ${dev.who === 'a' ? '' : 'sec'}" data-act="set-who" data-v="a">${esc(st.a.name)}</button><button class="btn ${dev.who === 'b' ? '' : 'sec'}" data-act="set-who" data-v="b">${esc(st.b.name)}</button></div>
  <label class="fld">Nombre del adulto 1</label><input data-chg="name" data-k="a" value="${esc(st.a.name)}"><label class="fld">Nombre del adulto 2</label><input data-chg="name" data-k="b" value="${esc(st.b.name)}"><label class="fld">Nombre del peque</label><input data-chg="name" data-k="kid" value="${esc(st.kid.name)}"></div>
  <button class="btn block" data-act="finish-setup">Empezar</button></div>`;
}
// ───────────── ventanas emergentes ─────────────
const sheet = inner => `<div class="modal" data-act="modal-bg"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div></div>`;
function modalMeal(m) {
  const plan = planFor(m.date); const day = plan?.days?.[m.date]; const mm = day?.meals?.[m.slot]; const r = mm && RECIPES_BY_ID[mm.r]; if (!r) return '';
  const kid = m.slot[0] === 'k'; const st = cfg(); const rt = rating(r.id); const myRt = S.ratings[r.id]?.[who()] || 0;
  const aslot = m.slot === 'kd' ? 'ad' : m.slot === 'kl' ? 'al' : null; const both = aslot && day.meals[aslot]?.r === mm.r;
  const label = both ? '👶 Peque y 🧑 adultos' : kid ? '👶 ' + esc(st.kid.name) : '🧑 Adultos';
  return sheet(`<div class="hero"><div class="em">${r.emoji}</div><div class="grow"><h2 style="margin:0">${esc(r.name)}</h2><div class="small sub">${esc(longDate(m.date))} · ${label} · ${E.SLOT_NAMES[m.slot]}</div></div></div><div style="display:flex;gap:4px;flex-wrap:wrap;margin:10px 0">${recipeChips(r)}<span class="chip">${kcalOf(r, kid ? 'kid' : 'a')} kcal</span>${mm.locked ? '<span class="chip">🔒 fijada</span>' : ''}</div>
  ${m.slot === 'al' && mm.src === 'batch' ? `<p class="small">🥡 Cocinado en el batch del ${esc(longDate(mm.batch))}${E.frozenLunch(m.date, r) ? ' y congelado; sácalo a la nevera la noche anterior.' : ', se guarda en la nevera.'}</p>` : ''}${m.slot === 'al' && mm.src === 'sobras' ? '<p class="small">♻️ Son las sobras de la cena anterior (se cocina ración extra).</p>' : ''}
  <div class="grid2"><button class="btn" data-act="go" data-to="#receta/${r.id}">📖 Ver receta</button><button class="btn sec" data-act="swap-open" data-mode="${m.slot === 'ad' ? 'adultos' : 'todos'}">🔄 Cambiar${m.slot === 'ad' ? ' (solo adultos)' : both ? ' (para todos)' : ''}</button>${m.slot === 'kd' && both ? '<button class="btn sec" data-act="swap-open" data-mode="solo">🔄 Cambiar solo al peque</button>' : ''}${aslot && both ? '<button class="btn sec" data-act="swap-open-ad">🔄 Cambiar solo adultos</button>' : ''}${mm.locked ? '<button class="btn ghost" data-act="unlock">🔓 Soltar (permitir cambios)</button>' : ''}</div>
  <p class="small" style="margin-top:12px">${kid ? '👶 ¿Le gusta?' : '🧑 Tu nota'}</p>${kid ? faces(rt.kid, r.id) : stars(myRt, 'rate-ad')}<button class="btn ghost block" style="margin-top:14px" data-act="close-modal">Cerrar</button>`);
}
function modalSwap(m) {
  const plan = planFor(m.date); const day = plan?.days?.[m.date]; if (!day) return ''; const q = norm(ui.swapQ);
  let list = E.suggest(plan, S.menus, S.ratings, m.date, m.slot, cfg()); if (q) list = list.filter(x => norm(x.r.name).includes(q) || x.r.ings.some(([id]) => norm(FOODS[id]?.name).includes(q)));
  const cur = day.meals[m.slot]?.r; list = list.filter(x => x.r.id !== cur).slice(0, q ? 40 : 14);
  return sheet(`<h2>Elegir otra opción</h2><p class="small sub">${esc(longDate(m.date))} · ${E.SLOT_NAMES[m.slot]} · ${m.mode === 'adultos' ? 'solo adultos' : m.mode === 'solo' ? 'solo el peque' : 'para todos (misma base)'}. Ordenadas por lo bien que encajan con el cole y con los objetivos de la semana.${m.slot === 'kd' || m.slot === 'ad' ? ' Las cenas no llevan legumbres.' : ''}</p><input id="swapq" data-live="1" placeholder="Buscar receta o ingrediente…" value="${esc(ui.swapQ)}" autocomplete="off" style="margin-bottom:8px">
  ${list.map(x => `<div class="mrow" role="button" tabindex="0" data-act="swap-pick" data-rid="${x.r.id}"><div class="em">${x.r.emoji}</div><div class="grow"><div class="mt">${esc(x.r.name)}</div><div class="chips2">${recipeChips(x.r)}${x.why.slice(0, 2).map(w => `<span class="chip g">${esc(w)}</span>`).join('')}</div></div></div>`).join('') || '<div class="empty">Sin resultados</div>'}<button class="btn ghost block" style="margin-top:10px" data-act="close-modal">Cancelar</button>`);
}
function modalDay(m) {
  const plan = planFor(m.date); const day = plan?.days?.[m.date]; if (!day) return ''; const wk = dow(m.date) <= 5; const sd = E.schoolDay(S.menus, m.date);
  return sheet(`<h2>${esc(longDate(m.date))}</h2>${wk ? `<label class="sw-row"><span>Sin cole (festivo o vacaciones)<br><span class="tiny">El peque comerá en casa; se recalcula este día</span></span><input type="checkbox" data-chg="day-closed" data-date="${m.date}" ${sd?.kind === 'closed' ? 'checked' : ''}></label>` : ''}<label class="sw-row"><span>Los adultos comen en casa<br><span class="tiny">Sin táper: comen la misma comida que el peque</span></span><input type="checkbox" data-chg="day-home" data-date="${m.date}" ${day.adultsHome ? 'checked' : ''}></label><p class="tiny">Solo se recalculan las comidas de este día; el resto del menú se mantiene.</p><button class="btn ghost block" data-act="close-modal">Cerrar</button>`);
}
function modalBell() {
  const list = alerts();
  return sheet(`<h2>🔔 Avisos de hoy</h2>${list.length ? list.map(a => `<div class="alert"><div class="ic">${a.icon}</div><div class="grow">${esc(a.text)}${a.link ? ` <a href="${a.link}" data-act="close-modal">Ver</a>` : ''}</div><button class="x" data-act="dismiss" data-id="${esc(a.id + '|' + a.date)}" aria-label="Descartar aviso">✕</button></div>`).join('') : '<div class="empty"><div class="em">🎉</div><p>No hay nada pendiente.</p></div>'}<div class="grid2" style="margin-top:8px"><button class="btn sec" data-act="go" data-to="#avisos">⚙ Ajustar avisos</button><button class="btn ghost" data-act="close-modal">Cerrar</button></div>`);
}
const fmtG = g => g >= 1000 ? `${(g / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} kg` : `${Math.round(g)} g`;
function modalItem(m) {
  const it = S.shopping[m.id]; if (!it) return '';
  const f = it.foodId ? FOODS[it.foodId] : null; const pk = f ? E.packOf(f.id, S.prices) : null; const photo = f ? ui.photos[f.id] : '';
  const used = f ? E.recipesUsing(f.id).slice(0, 4).map(r => r.name) : [];
  const title = pk ? pk.name : it.name;
  let h = `<div class="pimg">${photo ? `<img src="${photo}" alt="${esc(title)}">` : (it.emoji || '🛒')}</div><h2 style="margin:12px 0 2px">${esc(title)}</h2><div class="chips2" style="margin-bottom:8px">${f ? `<span class="chip">${esc(f.name)}</span>` : ''}<span class="chip">${esc(it.section || 'Otros')}</span>${it.seasonal ? '<span class="chip g">🍂 de temporada</span>' : ''}${pk ? (pk.v ? `<span class="chip g">precio comprobado · ${esc(pk.d)}</span>` : '<span class="chip o">⚠ precio por confirmar</span>') : ''}</div>`;
  h += '<div class="card">';
  if (pk) h += `<div class="kv"><span>Formato</span><b>${pk.loose ? 'a peso, de ' + fmtG(pk.g) + ' en ' + fmtG(pk.g) : fmtG(pk.g)}</b></div><div class="kv"><span>Precio</span><b>${money(pk.price)}${pk.loose ? ' / ' + fmtG(pk.g) : ''}</b></div><div class="kv"><span>Precio por kg</span><b>${money(pk.price / pk.g * 1000)}</b></div>`;
  h += `<div class="kv"><span>A comprar</span><b>${esc(it.qty || '—')}</b></div>${it.need ? `<div class="kv"><span>Según el menú</span><b>${esc(it.need)}</b></div>` : ''}${it.note ? `<div class="kv"><span>De la receta</span><b>${esc(it.note)}</b></div>` : ''}${used.length ? `<div class="kv"><span>Se usa en</span><b style="text-align:right">${esc(used.join(', '))}</b></div>` : ''}</div>`;
  h += `<div class="grid2"><button class="btn" data-act="item-toggle" data-id="${m.id}">${it.checked ? '↩ Marcar pendiente' : '✔ Marcar comprado'}</button>`;
  h += f ? `<a class="btn sec" href="${pk.url || mercadonaSearch(pk.name)}" target="_blank" rel="noopener">${pk.url ? '🔗 Ficha en Mercadona' : '🔎 Buscar en Mercadona'}</a>` : '<span></span>';
  h += '</div>';
  if (f) h += `<div class="grid2" style="margin-top:8px"><label class="btn sec" for="photoFile">📷 ${photo ? 'Cambiar' : 'Añadir'} foto</label><input type="file" id="photoFile" accept="image/*" data-food="${f.id}" style="display:none"><button class="btn ghost" data-act="item-del" data-id="${m.id}">🗑 Quitar de la lista</button></div><details style="margin-top:8px"><summary>✏️ Corregir el precio</summary><div class="addrow" style="margin-top:6px"><input id="priceIn" type="number" step="0.01" inputmode="decimal" value="${pk.price.toFixed(2)}" data-live="1"><button class="btn" data-act="item-price" data-food="${f.id}">Guardar</button></div></details><p class="tiny">La foto la haces tú y se ve en los dos móviles. Las fotos oficiales de Mercadona no se pueden incluir en la app.</p>`;
  else h += `<button class="btn ghost block" style="margin-top:8px" data-act="item-del" data-id="${m.id}">🗑 Quitar de la lista</button>`;
  return sheet(h + '<button class="btn ghost block" style="margin-top:10px" data-act="close-modal">Cerrar</button>');
}
function modalAlexa() {
  const lines = alexaLines(); const i = Math.max(0, Math.min(ui.alexaIdx, lines.length));
  return sheet(`<h2>📋 Copiar para Alexa</h2><p class="small sub">Cada artículo de la lista es <b>una sola línea</b>, sin títulos ni viñetas, para que cada uno sea <b>un único punto</b> en la lista de Alexa. ${lines.length} artículos pendientes.</p>
  <button class="btn block" data-act="alexa-copy" ${lines.length ? '' : 'disabled'}>Copiar las ${lines.length} líneas</button>
  <details class="card" style="margin-top:10px"><summary>Ver lo que se copia</summary><div class="small" style="white-space:pre-line">${esc(lines.join('\n'))}</div></details>
  <h3>¿Alexa lo junta todo en un solo punto? Ve de uno en uno</h3><div class="big">${i < lines.length ? esc(lines[i]) : '✔ Terminado'}</div><div class="tiny" style="text-align:center">${lines.length ? `Artículo ${Math.min(i + 1, lines.length)} de ${lines.length}` : ''}</div>
  <div class="grid2" style="margin-top:8px"><button class="btn sec" data-act="alexa-prev" ${i ? '' : 'disabled'}>‹ Anterior</button><button class="btn" data-act="alexa-step" ${i < lines.length ? '' : 'disabled'}>Copiar y pasar al siguiente</button></div>
  <p class="tiny">En la app de Alexa abre tu lista de la compra, toca el campo de añadir artículo, pega y confirma. Si pegas todas las líneas y Alexa crea un único punto, usa el modo «de uno en uno». Los artículos ya comprados no se copian.</p><button class="btn ghost block" data-act="close-modal">Cerrar</button>`);
}
function modalMore() {
  return sheet(`<h2>Lista de la compra</h2><div class="grid2"><button class="btn sec" data-act="shop-sync">🔄 Actualizar desde el menú</button><button class="btn sec" data-act="shop-pantry">🏠 Sobrantes a despensa</button><button class="btn sec" data-act="shop-share">📤 Compartir como texto</button><button class="btn sec" data-act="shop-clear">🧹 Quitar comprados</button><button class="btn sec" data-act="sec-all-open">▼ Desplegar todo</button><button class="btn sec" data-act="sec-all-shut">▶ Plegar todo</button></div><button class="btn ghost block" style="margin-top:10px" data-act="close-modal">Cerrar</button>`);
}
function viewModal() { const m = ui.modal; if (!m) return ''; return ({ meal: modalMeal, swap: modalSwap, day: modalDay, bell: modalBell, item: modalItem, alexa: modalAlexa, more: modalMore })[m.type]?.(m) || ''; }

// ───────────── render ─────────────
let ready = false; const loaded = new Set(); let pendingRender = false;
const navTab = name => ({ hoy: 'hoy', menu: 'menu', compra: 'compra', cocina: 'cocina', receta: 'cocina', batch: 'cocina', cocinar: 'cocina' })[name] || 'mas';
function nav(name) {
  const tabs = [['hoy', '🏠', 'Hoy'], ['menu', '📅', 'Menú'], ['compra', '🛒', 'Compra'], ['cocina', '📖', 'Recetas'], ['mas', '⋯', 'Más']]; const cur = navTab(name); const pend = Object.values(S.shopping).filter(i => !i.checked).length;
  return `<nav class="nav"><div class="in">${tabs.map(([k, e, l]) => `<a href="#${k}" class="${cur === k ? 'on' : ''}"><b>${e}</b>${l}${k === 'compra' && pend ? `<span class="dot">${pend > 99 ? '99+' : pend}</span>` : ''}</a>`).join('')}</div></nav>`;
}
function body() {
  const r = route();
  if (ui.fatal) return `<div class="page"><div class="card empty"><div class="em">⚠️</div><h2>No se pudo iniciar</h2><p class="sub">${esc(ui.fatal)}</p><button class="btn" data-act="retry">Reintentar</button> <button class="btn ghost" data-act="leave-family">Cambiar de familia</button></div></div>`;
  if (!dev.fam) return viewBienvenida(); if (!dev.setupDone) return viewSetup();
  if (!ready) return '<div class="boot"><div class="boot-logo">🥗</div><p>Sincronizando…</p></div>';
  switch (r.name) {
    case 'menu': return r.arg === 'nuevo' ? viewNuevoMenu() : viewMenu();
    case 'compra': return viewCompra(); case 'cocina': return viewCocina(r.arg); case 'receta': return viewReceta(r.arg); case 'cocinar': return viewCook(r.arg);
    case 'batch': return viewBatch(r.arg); case 'mas': return viewMas(); case 'escuela': return viewEscuela(r.arg); case 'despensa': return viewDespensa();
    case 'precios': return viewPrecios(); case 'avisos': return viewAvisos(); case 'ajustes': return viewAjustes(); default: return viewHoy();
  }
}
const fmtT = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const timerBar = () => ui.timer ? `<div class="chip" style="position:fixed;top:calc(8px + env(safe-area-inset-top));right:10px;z-index:70;font-weight:700;background:var(--card);box-shadow:var(--shadow);font-size:14px;padding:6px 12px">⏲ <span id="tmr">${fmtT(ui.timer.end - Date.now())}</span> <button data-act="timer-stop" style="border:0;background:none;color:inherit;font-size:16px" aria-label="Parar temporizador">✕</button></div>` : '';
let miP = null; const ensureMenuImport = () => miP || (miP = import('./menu-import.js').catch(e => { miP = null; console.warn('menu-import', e); return null; }));   // lector de PDF y fotos: solo se carga al entrar en «Menú del cole»
function render(force) {
  const a = document.activeElement;
  if (!force && a && a.matches?.('input:not([type=checkbox]):not([type=file]),textarea') && a.dataset.dirty && !a.dataset.live) { pendingRender = true; return; }
  pendingRender = false; _alerts = null; const r = route(); const keep = a && a.id && $app.contains(a) ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null; const scroll = window.scrollY;
  const full = body(); const cookMode = r.name === 'cocinar' && dev.fam && ready;
  $app.innerHTML = full + (dev.fam && dev.setupDone && !cookMode && !ui.fatal ? nav(r.name) : '') + viewModal() + timerBar();
  if (keep) { const el = document.getElementById(keep.id); if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch { /* nada */ } } }
  window.scrollTo(0, scroll); wakeLock(cookMode); if (r.name === 'escuela' && ready) ensureMenuImport();
}
let wl = null; async function wakeLock(on) { try { if (on && !wl && 'wakeLock' in navigator) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } else if (!on && wl) { await wl.release(); wl = null; } } catch { /* nada */ } }
document.addEventListener('focusout', () => { if (pendingRender) setTimeout(() => render(), 80); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(); });
let tmrInt = null;
function beep() { try { const c = new (window.AudioContext || window.webkitAudioContext)(); [0, .3, .6].forEach(t => { const o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = .15; o.start(c.currentTime + t); o.stop(c.currentTime + t + .18); }); } catch { /* nada */ } }
function startTimer(min) { ui.timer = { end: Date.now() + min * 60000, min }; clearInterval(tmrInt); tmrInt = setInterval(() => { if (!ui.timer) return clearInterval(tmrInt); const left = ui.timer.end - Date.now(); if (left <= 0) { ui.timer = null; clearInterval(tmrInt); beep(); navigator.vibrate?.([300, 150, 300]); toast('⏰ ¡Tiempo!'); schedule(); } else { document.querySelectorAll('#tmr').forEach(e => { e.textContent = fmtT(left); }); const o = document.getElementById('timerOut'); if (o) o.textContent = fmtT(left); } }, 500); schedule(); }

// ───────────── eventos ─────────────
const explain = e => { const c = e?.code || ''; const m = { 'auth/operation-not-allowed': 'Activa el inicio de sesión «Anónimo» en Firebase (Authentication → Sign-in method).', 'auth/admin-restricted-operation': 'Activa el inicio de sesión «Anónimo» en Firebase (Authentication → Sign-in method).', 'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'La apiKey de firebase-config.js no es válida.', 'auth/network-request-failed': 'No hay conexión. La primera vez hace falta Internet.' }; return m[c] || `${c ? c + ': ' : ''}${e?.message || e}`; };
function startData() {
  ready = false; loaded.clear(); use(dev.mode === 'cloud' ? 'cloud' : 'local', dev.fam);
  COLLS.forEach(c => watch(c, data => { S[c] = data; loaded.add(c); if (!ready && loaded.size >= COLLS.length) { ready = true; afterReady(); } schedule(); }));
  if (dev.mode === 'cloud') startCloud(firebaseConfig).catch(e => { ui.bootError = explain(e); setTimeout(() => { if (!ready) { ready = true; schedule(); } }, 300); });
  setTimeout(() => { if (!ready) { ready = true; schedule(); } }, 5000);
}
let after = false; function afterReady() { if (after) return; after = true; setTimeout(() => { try { migrateShopping(); } catch (e) { console.warn(e); } repairPush(); }, 2500); }
async function createFamily() {
  try { const code = newFamilyCode(); dev.fam = code; dev.mode = 'cloud'; dev.setupDone = false; saveDev(); ui.bootError = null; startData(); await store.cloudP; set('settings', 'family', { createdAt: Date.now(), kid: { name: 'Peque' }, a: { name: 'Adulto 1' }, b: { name: 'Adulto 2' } }); ready = true; schedule(); }
  catch (e) { console.error(e); ui.bootError = 'No se pudo crear la familia. ' + explain(e); dev.fam = null; saveDev(); schedule(); }
}
async function joinFamily() {
  const code = cleanCode(ui.joinCode); if (code.length !== 19) { ui.joinError = 'El código tiene 16 letras o números (formato XXXX-XXXX-XXXX-XXXX).'; return schedule(); }
  try { use('cloud', code); startCloud(firebaseConfig); await store.cloudP; if (!(await familyExists(code))) { ui.joinError = 'No existe ninguna familia con ese código. Revísalo (el código no usa 0, 1, I ni O).'; return schedule(); }
    ui.joinError = ''; dev.fam = code; dev.mode = 'cloud'; dev.setupDone = false; saveDev(); startData(); schedule(); }
  catch (e) { console.error(e); ui.joinError = 'No se pudo comprobar el código. ' + explain(e); schedule(); }
}
function localFamily() { dev.fam = 'LOCAL'; dev.mode = 'local'; dev.setupDone = false; saveDev(); startData(); if (!S.settings.family) set('settings', 'family', { createdAt: Date.now(), kid: { name: 'Peque' }, a: { name: 'Adulto 1' }, b: { name: 'Adulto 2' } }); schedule(); }
const setMenuDay = (date, patch) => set('menus', date.slice(0, 7), { month: date.slice(0, 7), days: { [date]: patch } });
const syncMsg = () => { const st = store.status; return store.mode === 'local' ? 'Los datos están solo en este móvil.' : st.error && st.error !== 'sdk' ? 'Error de sincronización: ' + st.error : !st.online || st.error === 'sdk' ? 'Sin conexión: los cambios se enviarán al volver la cobertura.' : st.pending ? 'Sincronizando…' : 'Sincronizado con el otro móvil ✔'; };

async function act(name, d, el, ev) {
  const plan = planFor(ui.modal?.date || ui.hoyDate || today()) || activePlan();
  switch (name) {
    case 'go': ui.modal = null; return go(d.to);
    case 'back': return history.length > 1 ? history.back() : go('#hoy');
    case 'create-family': return createFamily(); case 'join-family': return joinFamily(); case 'local-family': return localFamily(); case 'retry': ui.fatal = null; return boot();
    case 'set-who': dev.who = d.v; saveDev(); return schedule();
    case 'finish-setup': dev.setupDone = true; saveDev(); go('#hoy'); return schedule();
    case 'copy-code': await copyText(dev.fam); return toast('Código copiado');
    case 'share-code': { const t = `Código de familia de Menú Familiar: ${dev.fam}`; try { if (navigator.share) await navigator.share({ text: t }); else { await copyText(t); toast('Copiado'); } } catch { /* nada */ } return; }
    case 'change-code': { if (!confirm('Se creará un código nuevo y los datos pasarán a él. El otro móvil dejará de ver los cambios hasta que introduzca el código nuevo, y habrá que actualizar el secreto FAMILY_CODE en GitHub para que siga llegando la notificación diaria. ¿Continuar?')) return; try { const nc = newFamilyCode(); await migrateTo(nc); dev.fam = nc; saveDev(); startData(); toast('Código nuevo: ' + nc); } catch (e) { toast('No se pudo cambiar: ' + explain(e)); } return; }
    case 'leave-family': if (confirm('Este móvil dejará de estar vinculado a la familia (los datos siguen en la nube). ¿Continuar?')) { const id = dev.deviceId; localStorage.removeItem(DEV_KEY); localStorage.setItem(DEV_KEY, JSON.stringify({ deviceId: id })); location.hash = ''; location.reload(); } return;
    case 'update-app': { toast('Buscando actualización…'); try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch { /* nada */ } setTimeout(() => location.reload(), 600); return; }
    case 'bell': ui.modal = { type: 'bell' }; return schedule();
    case 'sync-info': return toast(syncMsg());
    case 'dismiss': dev.dismissed[d.id] = 1; { const k = Object.keys(dev.dismissed); if (k.length > 200) k.slice(0, 100).forEach(x => delete dev.dismissed[x]); } saveDev(); return schedule();
    case 'hoy-prev': ui.hoyDate = addDays(ui.hoyDate || today(), -1); return schedule(); case 'hoy-next': ui.hoyDate = addDays(ui.hoyDate || today(), 1); return schedule(); case 'hoy-today': ui.hoyDate = null; return schedule();
    // menú
    case 'menu-day': ui.selDay = d.date; return schedule();
    case 'menu-month': ui.menuMonth = d.v; ui.selDay = null; return schedule();
    case 'meal': ui.modal = { type: 'meal', date: d.date, slot: d.slot }; return schedule();
    case 'day': ui.modal = { type: 'day', date: d.date }; return schedule();
    case 'close-modal': ui.modal = null; return schedule();
    case 'modal-bg': if (ev.target === el) { ui.modal = null; schedule(); } return;
    case 'swap-open': ui.modal = { type: 'swap', date: ui.modal.date, slot: ui.modal.slot, mode: d.mode }; ui.swapQ = ''; return schedule();
    case 'swap-open-ad': ui.modal = { type: 'swap', date: ui.modal.date, slot: ui.modal.slot === 'kd' ? 'ad' : 'al', mode: 'adultos' }; ui.swapQ = ''; return schedule();
    case 'swap-pick': { const m = ui.modal; ui.modal = null; return applyPlanChange(E.changeMeal(plan, m.date, m.slot, d.rid, m.mode === 'solo' ? 'solo' : 'todos'), 'Cambiado y fijado 🔒'); }
    case 'unlock': { const m = ui.modal; const np = clone(plan); delete np.days[m.date].meals[m.slot].locked; ui.modal = null; return applyPlanChange(np, 'Comida liberada'); }
    case 'plan-regen': return regenerate(S.plans[d.plan] || plan);
    case 'plan-delete': if (confirm('¿Borrar este menú y sus artículos pendientes de la lista?')) { const id = d.plan; for (const [sid, x] of Object.entries(S.shopping)) if (x.src === 'menu' && x.planId === id && !x.checked) remove('shopping', sid); remove('plans', id); ui.planId = null; ui.selDay = null; toast('Menú borrado'); schedule(); } return;
    case 'create-plan': { const start = ui.newStart || nextSunday(); if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return toast('Elige una fecha válida'); const prev = S.plans[start]; const np = E.buildPlan({ start, n: 14, menus: S.menus, ratings: S.ratings, settings: cfg(), prev, variation: prev?.seed || 0 }); ui.planId = start; ui.newStart = null; ui.menuMonth = start.slice(0, 7); ui.selDay = start; savePlan(np); const w = syncShopping(np); go('#menu'); toast(`Menú creado · ${w || 0} artículos en la lista`); return schedule(); }
    case 'rate-kid': set('ratings', d.rid, { kid: +d.v }); return toast('Anotado 👍');
    case 'rate-ad': { const m = ui.modal; const rid = m?.type === 'meal' ? plan.days[m.date].meals[m.slot].r : route().arg; set('ratings', rid, { [who()]: +d.v }); return toast('Anotado ★'); }
    // compra
    case 'shop-more': ui.modal = { type: 'more' }; return schedule();
    case 'shop-sync': { ui.modal = null; const pl = planFor(today()) || activePlan(); if (!pl) return toast('Primero crea un menú'); const w = syncShopping(pl); schedule(); return toast(w ? `Lista actualizada (${w} cambios)` : 'La lista ya estaba al día'); }
    case 'shop-clear': { ui.modal = null; const ids = Object.entries(S.shopping).filter(([, x]) => x.checked).map(([id]) => id); schedule(); if (!ids.length) return toast('No hay artículos marcados'); if (confirm(`¿Quitar ${ids.length} artículos comprados?`)) ids.forEach(id => remove('shopping', id)); return; }
    case 'shop-pantry': { ui.modal = null; const items = Object.values(S.shopping).filter(x => x.checked && x.src === 'menu' && x.foodId); let n = 0; for (const x of items) { const sur = Math.round((x.packs || 0) * (x.packG || 0) - (x.buyG || 0)); if (sur >= 20) { const p = S.plans[x.planId]; set('pantry', x.foodId, { g: sur, afterEnd: p ? planEnd(p) : null }, { merge: false }); n++; } } schedule(); return toast(n ? `${n} sobrantes guardados en la despensa (se usarán en el menú siguiente)` : 'Marca primero lo que ya has comprado'); }
    case 'shop-share': { ui.modal = null; schedule(); const t = alexaLines().join('\n'); try { if (navigator.share) await navigator.share({ text: t }); else { await copyText(t); toast('Lista copiada al portapapeles'); } } catch { /* nada */ } return; }
    case 'shop-recipe': return addRecipeToShopping(RECIPES_BY_ID[d.rid]);
    case 'sec-toggle': dev.collapsed[d.sec] = !dev.collapsed[d.sec]; saveDev(); return schedule();
    case 'sec-all-open': ui.modal = null; dev.collapsed = {}; saveDev(); return schedule();
    case 'sec-all-shut': ui.modal = null; SECTIONS.concat('Otros').forEach(s => { dev.collapsed[s] = true; }); saveDev(); return schedule();
    case 'item': { ui.modal = { type: 'item', id: d.id }; const it = S.shopping[d.id]; if (it?.foodId && ui.photos[it.foodId] === undefined) get('photos', it.foodId).then(x => { ui.photos[it.foodId] = x?.d || ''; schedule(); }); return schedule(); }
    case 'item-toggle': { const it = S.shopping[d.id]; if (it) set('shopping', d.id, { checked: !it.checked, doneBy: dev.who }); ui.modal = null; return schedule(); }
    case 'item-del': remove('shopping', d.id); ui.modal = null; toast('Quitado de la lista'); return schedule();
    case 'item-price': { const v = Number(String(document.getElementById('priceIn')?.value).replace(',', '.')); if (!isFinite(v) || v < 0) return toast('Precio no válido'); set('prices', d.food, { price: r2(v) }); const pl = planFor(today()) || activePlan(); if (pl) syncShopping(pl); toast('Precio guardado'); return schedule(); }
    case 'alexa-open': ui.alexaIdx = 0; ui.modal = { type: 'alexa' }; return schedule();
    case 'alexa-copy': { const l = alexaLines(); await copyText(l.join('\n')); return toast(`${l.length} líneas copiadas: pégalas en la lista de Alexa`); }
    case 'alexa-step': { const l = alexaLines(); const i = ui.alexaIdx; if (i < l.length) { await copyText(l[i]); ui.alexaIdx = i + 1; toast(`Copiado ${i + 1}/${l.length}: pégalo en Alexa`); } return schedule(); }
    case 'alexa-prev': ui.alexaIdx = Math.max(0, ui.alexaIdx - 1); return schedule();
    // recetas / cocina
    case 'rf': ui.rf = d.v; return schedule();
    case 'season-m': ui.seasonMonth = +d.v; return schedule();
    case 'portion': ui.portions[d.k] = Math.max(0, Math.min(10, ui.portions[d.k] + +d.d)); return schedule();
    case 'cook': ui.cook = { i: 0 }; return go('#cocinar/' + d.rid);
    case 'cook-next': ui.cook = ui.cook || { i: 0 }; ui.cook.i++; return schedule(); case 'cook-prev': ui.cook = ui.cook || { i: 0 }; ui.cook.i = Math.max(0, ui.cook.i - 1); return schedule();
    case 'cook-exit': go('#receta/' + d.rid); return;
    case 'timer': return startTimer(+d.min); case 'timer-stop': ui.timer = null; clearInterval(tmrInt); return schedule();
    // menú del cole (menu-import.js usa «school-parse»: no cambiar su comportamiento)
    case 'school-parse': { const month = ui.escMonth; const r = parseMenuText(ui.menuText, month); const n = Object.keys(r.days).length; if (!n) return toast(r.warnings[0] || 'No se ha reconocido ningún día'); set('menus', month, { month, days: r.days }); ui.ocr = null; return toast(`${n} días cargados. Revisa los marcados con ⚠`); }
    case 'school-clear-text': ui.menuText = ''; ui.ocr = null; return schedule();
    case 'school-example': ui.menuText = '1: Lentejas con verduras / Merluza a la plancha / Fruta\n2: Macarrones con tomate / Pollo asado con patatas / Yogur\n3: Crema de calabacín / Tortilla de patata / Pera\n4: FESTIVO\n5: Arroz con tomate / Pescado al horno / Fruta'; toast('Ejemplo cargado: cada día en una línea. Sustitúyelo por tu menú.'); return schedule();
    case 'school-recalc': { const pl = activePlan(); if (!pl) return; return applyPlanChange(E.buildPlan({ start: pl.start, n: pl.n, menus: S.menus, ratings: S.ratings, settings: cfg(), prev: pl, variation: pl.seed || 0 }), 'Menú recalculado con el menú del cole (lo fijado 🔒 se mantiene)'); }
    case 'pantry-del': return void remove('pantry', d.id); case 'price-reset': return void remove('prices', d.id);
    // notificación diaria
    case 'push-enable': return enablePush(); case 'push-off': return disablePush(); case 'push-test': return testPush();
  }
}
$app.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; if (el.tagName === 'A' && el.dataset.act === 'close-modal') { ui.modal = null; return; } act(el.dataset.act, el.dataset, el, e); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button]')) { e.preventDefault(); e.target.click(); } });
$app.addEventListener('input', e => { const el = e.target; el.dataset.dirty = '1'; if (el.id === 'rq') { ui.rq = el.value; schedule(); } else if (el.id === 'swapq') { ui.swapQ = el.value; schedule(); } else if (el.id === 'menuText') ui.menuText = el.value; else if (el.id === 'joinCode') ui.joinCode = el.value; });
$app.addEventListener('change', async e => {
  const el = e.target; const t = el.dataset.chg; const plan = planFor(ui.modal?.date || today()) || activePlan();
  if (el.id === 'menuFile' && el.files[0]) { const f = el.files[0]; el.value = ''; const mod = await ensureMenuImport(); return mod?.importFile(f); }   // si menu-import.js ya está cargado, él atiende este evento antes
  if (el.id === 'photoFile' && el.files[0]) { const f = el.files[0], id = el.dataset.food; el.value = ''; try { const dataUrl = await photoFromFile(f); set('photos', id, { d: dataUrl, by: dev.who, ts: Date.now() }, { merge: false }); ui.photos[id] = dataUrl; toast('Foto guardada'); } catch (er) { toast('No se pudo guardar la foto'); } return schedule(); }
  if (el.id === 'newStart') { ui.newStart = el.value; return schedule(); }
  if (!t) return;
  switch (t) {
    case 'name': set('settings', 'family', { [el.dataset.k]: { name: el.value.trim() || ({ a: 'Adulto 1', b: 'Adulto 2', kid: 'Peque' })[el.dataset.k] } }); break;
    case 'num': { const [a, b] = el.dataset.path.split('.'); let v = Number(String(el.value).replace(',', '.')); if (!isFinite(v)) return schedule(); v = b === 'f' ? Math.min(3, Math.max(.3, v)) : Math.min(6000, Math.max(300, Math.round(v))); set('settings', 'family', { [a]: { [b]: v } }); break; }
    case 'bool': set('settings', 'family', { [el.dataset.path]: el.checked }); break;
    case 'alert-pref': dev.alerts[el.dataset.k] = el.checked; saveDev(); schedule(); break;
    case 'push-time': set('push', dev.deviceId, { time: el.value }); break;
    case 'push-inc': set('push', dev.deviceId, { inc: { [el.dataset.k]: el.checked } }); break;
    case 'shop-check': set('shopping', el.dataset.id, { checked: el.checked, doneBy: dev.who }); break;
    case 'school-kind': setMenuDay(el.dataset.date, { kind: el.value }); break;
    case 'school': setMenuDay(el.dataset.date, { kind: 'school', [el.dataset.field]: el.value.trim() }); break;
    case 'pantry-g': set('pantry', el.dataset.id, { g: Math.max(0, Number(el.value) || 0), afterEnd: null }); break;
    case 'price': { const v = Number(String(el.value).replace(',', '.')); if (isFinite(v) && v >= 0) set('prices', el.dataset.id, { price: r2(v) }); break; }
    case 'day-closed': { setMenuDay(el.dataset.date, { kind: el.checked ? 'closed' : 'school' }); ui.modal = null; applyPlanChange(rebuildAround(plan, [el.dataset.date]), el.checked ? 'Día sin cole: el peque comerá en casa' : 'Día con cole'); break; }
    case 'day-home': { ui.modal = null; applyPlanChange(rebuildAround(plan, [el.dataset.date], { [el.dataset.date]: el.checked }), el.checked ? 'Los adultos comen en casa ese día' : 'Los adultos llevan táper ese día'); break; }
  }
});
$app.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.dataset.form;
  if (f === 'add') { const n = document.getElementById('addName'), q = document.getElementById('addQty'); if (!n.value.trim()) return; addManualItem(n.value, q.value.trim()); n.value = ''; q.value = ''; delete n.dataset.dirty; delete q.dataset.dirty; render(true); document.getElementById('addName')?.focus(); }
  if (f === 'pantry') { const n = document.getElementById('pName'), g = document.getElementById('pG'); const food = FOODS_LIST.find(x => !x.school && norm(x.name) === norm(n.value.trim())); if (!food) return toast('Elige un alimento de la lista'); const add = Math.max(0, Number(g.value) || 0); if (!add) return toast('Indica los gramos'); set('pantry', food.id, { g: (S.pantry[food.id]?.g || 0) + add, afterEnd: null }); n.value = ''; g.value = ''; delete n.dataset.dirty; delete g.dataset.dirty; render(true); }
});
window.addEventListener('hashchange', () => { ui.modal = null; window.scrollTo(0, 0); schedule(); });

// ───────────── arranque ─────────────
let statusSig = ''; store.onStatus(st => { const sig = [store.mode, st.online, st.pending, st.error].join('|'); if (sig !== statusSig) { statusSig = sig; schedule(); } });
function boot() {
  try { if (!dev.fam) { ready = true; return render(true); } startData(); render(true); }
  catch (e) { console.error(e); ui.fatal = explain(e); ready = true; render(true); }
}
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Nueva versión instalada', 'Recargar', () => location.reload()); });
}
// «window.__mf» es la puerta que usa menu-import.js (lector de PDF y fotos) y las pruebas automáticas
window.__mf = { S, ui, dev, store, act, render, boot };
boot();
