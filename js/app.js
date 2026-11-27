// Menú Familiar · interfaz y lógica de la aplicación
import { APP_VERSION, today, addDays, dow, diffDays, monthOf, weekKey, parse, ymd, longDate, shortDate, DOW_NAMES, DOW_SHORT, MONTHS, esc, money, num, uid, norm, clone } from './util.js';
import { FOODS, FOODS_LIST, SECTIONS, inSeason, isSeasonal } from './foods.js';
import { RECIPES, RECIPES_BY_ID, GROUP_LABEL } from './recipes.js';
import { DISHES, DISH_BY_ID, parseMenuText, resolveDish } from './dishes.js';
import * as E from './engine.js';
import { store, COLLS, initCloud, familyExists, newFamilyCode, cleanCode, attach, watch, set, remove, migrateTo } from './store.js';
import firebaseConfig from '../firebase-config.js';

const $app = document.getElementById('app');
const DEV_KEY = 'hf:dev';
const dev = Object.assign({ who: 'a', fam: null, mode: null, setupDone: false, alerts: { all: true, descongelar: true, remojo: true, batch: true, compra: true }, dismissed: {} }, (() => { try { return JSON.parse(localStorage.getItem(DEV_KEY) || '{}'); } catch { return {}; } })());
dev.alerts = { all: true, descongelar: true, remojo: true, batch: true, compra: true, ...dev.alerts };
const saveDev = () => localStorage.setItem(DEV_KEY, JSON.stringify(dev));
const S = { settings: {}, menus: {}, plans: {}, shopping: {}, pantry: {}, prices: {}, ratings: {} };
const ui = { hoyDate: null, modal: null, planId: null, rq: '', rf: 'all', ocr: null, menuText: '', portions: { kid: 1, ad: 2 }, swapQ: '', seasonMonth: null, cook: null, timer: null, escMonth: null, bootError: null, joinError: '', joinCode: '', createdCode: null, busy: false, shopQ: '' };
const cfg = () => E.settingsOf(S.settings.family || S.settings);
const who = () => dev.who;
const whoName = () => cfg()[dev.who]?.name || (dev.who === 'a' ? 'Adulto 1' : 'Adulto 2');
const MAIN_EMOJI = { pescado: '🐟', carne: '🍗', huevo: '🥚', legumbre: '🫘', lacteo: '🧀', verdura: '🥦' };
const SRC_LABEL = { batch: 'Táper del batch', sobras: 'Sobras de anoche', comun: 'Misma comida que el peque', otro: 'Comida en casa' };

// ───────────── utilidades de interfaz ─────────────
let toastT = null;
function toast(msg, actionLabel, fn) {
  const el = document.getElementById('toast'); el.innerHTML = esc(msg) + (actionLabel ? `<button type="button" id="toastAct">${esc(actionLabel)}</button>` : '');
  el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), actionLabel ? 6500 : 2600);
  if (actionLabel) document.getElementById('toastAct').onclick = () => { el.classList.remove('show'); fn && fn(); };
}
const go = h => { location.hash = h; window.scrollTo(0, 0); };
let rafId = 0; const schedule = () => { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(render); };
const route = () => { const h = (location.hash || '#hoy').slice(1); const [name, ...rest] = h.split('/'); return { name: name || 'hoy', arg: decodeURIComponent(rest.join('/')) }; };
function ring(p, color, label, val) { const r = 26, c = 2 * Math.PI * r, o = c * (1 - Math.min(p, 100) / 100); return `<div class="ring"><svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label="${esc(label)} ${p}%"><circle cx="34" cy="34" r="${r}" fill="none" stroke="var(--soft)" stroke-width="8"/><circle cx="34" cy="34" r="${r}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${o.toFixed(1)}" transform="rotate(-90 34 34)"/><text x="34" y="38.5" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${p}%</text></svg>${esc(label)}<br><b>${val}</b></div>`; }
const energyColor = p => p < 45 ? 'var(--warn)' : p > 85 ? 'var(--bad)' : 'var(--green)';
const nutColor = p => p < 25 ? 'var(--warn)' : p > 250 ? 'var(--warn)' : 'var(--green)';
function stars(cur, act) { return `<span class="stars">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= cur ? 'on' : ''}" data-act="${act}" data-v="${i}" aria-label="${i} estrellas">★</button>`).join('')}</span>`; }
function top(title, back, extra = '') { return `<div class="top">${back ? `<button class="back" data-act="back" aria-label="Volver">‹</button>` : ''}<h1>${title}</h1>${extra}</div>`; }
function syncPill() {
  const st = store.status;
  if (store.mode === 'local') return `<span class="sync loc"><i></i>Solo este móvil</span>`;
  if (st.error) return `<span class="sync err"><i></i>Error de sincronización</span>`;
  if (!st.online) return `<span class="sync off"><i></i>Sin conexión</span>`;
  if (st.pending) return `<span class="sync off"><i></i>Sincronizando…</span>`;
  return `<span class="sync"><i></i>Sincronizado</span>`;
}
function errorHelp(code) {
  if (!code) return '';
  const m = { 'permission-denied': 'Firestore ha rechazado el acceso. Revisa que hayas publicado las reglas (firestore.rules) y que el inicio de sesión anónimo esté activado en Firebase.', unavailable: 'No hay conexión con Firebase. Los cambios se guardan en el móvil y se enviarán cuando vuelva la cobertura.' };
  return `<div class="alert"><div class="ic">⚠️</div><div><b>Sincronización</b><br>${esc(m[code] || ('Error: ' + code))}</div></div>`;
}

// ───────────── datos derivados ─────────────
const planIds = () => Object.keys(S.plans).sort();
function activePlan() {
  const ids = planIds(); if (!ids.length) return null; if (ui.planId && S.plans[ui.planId]) return S.plans[ui.planId];
  const t = today(); const pick = ids.find(id => { const p = S.plans[id]; return t >= p.start && t <= addDays(p.start, p.n - 1); }) || ids.find(id => S.plans[id].start > t) || ids[ids.length - 1];
  return S.plans[pick];
}
const nextSunday = (from = today()) => { const w = dow(from); return w === 7 ? from : addDays(from, 7 - w); };
const planEnd = p => addDays(p.start, p.n - 1);
const rating = id => E.ratingOf(S.ratings, id);
function mealMode(day, slot) {
  const m = day.meals[slot]; if (!m) return null;
  if (slot === 'ad') return E.baseMode(day);
  return null;
}
function kidDayNutr(plan, date) {
  const day = plan.days[date]; const st = cfg(); let n = E.nutrOfIngs([]); const parts = [];
  const sl = E.schoolLunch(E.schoolDay(S.menus, date)); if (sl) { n = E.addN(n, sl.nutr); parts.push('cole'); }
  for (const slot of ['kl', 'kd']) { const m = day.meals[slot]; if (!m) continue; n = E.addN(n, E.recipeNutr(RECIPES_BY_ID[m.r], 'kid', st)); parts.push(slot); }
  return { n, parts, hasSchool: !!sl };
}
function adultDayNutr(plan, date, w) {
  const day = plan.days[date]; const st = cfg(); let n = E.nutrOfIngs([]);
  for (const slot of ['al', 'ad']) { const m = day.meals[slot]; if (!m) continue; n = E.addN(n, E.recipeNutr(RECIPES_BY_ID[m.r], w, st)); } return n;
}
function nutrRings(n, ref, kcalRef) {
  const pk = E.pct(n.k, kcalRef), pp = E.pct(n.p, ref.p), pf = E.pct(n.fib, ref.fib), pfe = E.pct(n.fe, ref.fe), pca = E.pct(n.ca, ref.ca);
  return `<div class="rings">${ring(pk, energyColor(pk), 'Energía', num(n.k) + ' kcal')}${ring(pp, nutColor(pp), 'Proteína', num(n.p) + ' g')}${ring(pf, nutColor(pf), 'Fibra', num(n.fib, 1) + ' g')}${ring(pfe, nutColor(pfe), 'Hierro', num(n.fe, 1) + ' mg')}${ring(pca, nutColor(pca), 'Calcio', num(n.ca) + ' mg')}</div>`;
}
function macroBar(n) { const kc = n.p * 4 + n.f * 9 + n.c * 4 || 1; const p = Math.round(n.p * 4 * 100 / kc), f = Math.round(n.f * 9 * 100 / kc), c = 100 - p - f; return `<div class="bar" style="display:flex;height:12px"><i style="width:${p}%;background:#e9695c"></i><i style="width:${f}%;background:#f3b43c"></i><i style="width:${c}%;background:#5aa9e6"></i></div><div class="tiny" style="margin-top:3px">🟥 Proteína ${p}% · 🟨 Grasa ${f}% · 🟦 Hidratos ${c}% de la energía</div>`; }

// ───────────── acciones sobre datos ─────────────
const pantryFor = plan => Object.fromEntries(Object.entries(S.pantry).filter(([, x]) => !x.afterEnd || plan.start > x.afterEnd));
const savePlan = p => set('plans', p.id, p, { merge: false });
function syncShopping(plan) {
  if (!plan) return; const items = E.buildShopping(plan, pantryFor(plan), cfg(), S.prices); const keys = new Set(items.map(i => i.key)); let writes = 0;
  for (const it of items) {
    const ex = S.shopping[it.key]; const data = { src: 'menu', planId: plan.id, foodId: it.foodId, name: it.name, emoji: it.emoji, section: it.section, qty: E.qtyText(it), need: E.needText(it), price: Math.round(it.price * 100) / 100, cost: Math.round(it.cost * 100) / 100, seasonal: it.seasonal, packs: it.packs, packG: it.packG, buyG: it.buy };
    if (ex && Object.keys(data).every(k => ex[k] === data[k])) continue; writes++;
    set('shopping', it.key, ex ? data : { ...data, checked: false, ts: Date.now(), by: dev.who });
  }
  for (const [id, x] of Object.entries(S.shopping)) if (x.src === 'menu' && x.planId === plan.id && !keys.has(id) && !x.checked) { remove('shopping', id); writes++; }
  return writes;
}
function applyPlanChange(plan, msg) { savePlan(plan); S.plans[plan.id] = plan; const w = syncShopping(plan); toast((msg || 'Menú actualizado') + (w ? ' · lista de la compra al día' : '')); schedule(); }
function rebuildAround(plan, dates, overrides = {}) {
  const p = clone(plan); const free = new Set(dates);
  for (const [d, day] of Object.entries(p.days)) for (const sl of Object.keys(day.meals)) { const m = day.meals[sl]; if (free.has(d) || (m.src === 'sobras' && free.has(m.from))) delete day.meals[sl]; else if (!m.locked) { m.locked = true; m.tmp = true; } }
  const nb = E.buildPlan({ start: plan.start, n: plan.n, menus: S.menus, ratings: S.ratings, settings: cfg(), prev: p, variation: plan.seed || 0, adultsHomeOverride: overrides });
  for (const day of Object.values(nb.days)) for (const m of Object.values(day.meals)) if (m.tmp) { delete m.locked; delete m.tmp; }
  return nb;
}
function regenerate(plan) { const nb = E.buildPlan({ start: plan.start, n: plan.n, menus: S.menus, ratings: S.ratings, settings: cfg(), prev: plan, variation: (plan.seed || 0) + 1 }); applyPlanChange(nb, 'Menú regenerado (lo fijado 🔒 se mantiene)'); }
function setRating(rid, patch) { set('ratings', rid, patch); }
function addManualItem(name, qty) {
  name = name.trim(); if (!name) return; const n = norm(name); const shop = FOODS_LIST.filter(x => !x.school && !x.virtual);
  const exact = shop.find(x => norm(x.name) === n); const starts = shop.filter(x => norm(x.name).startsWith(n)); const f = exact || (starts.length === 1 ? starts[0] : null);
  const id = 'x_' + uid(); set('shopping', id, { src: 'manual', name: exact ? exact.name : name, emoji: f?.emoji || '🛒', section: f?.sect || 'Otros', qty: qty || '', checked: false, ts: Date.now(), by: dev.who });
}
function addRecipeToShopping(r) {
  const st = cfg(); const need = {};
  for (const [id, g] of r.ings) need[id] = (need[id] || 0) + g * ((r.kid ?? .5) * ui.portions.kid + ui.portions.ad * (st.a.f + st.b.f) / 2);
  let n = 0; for (const [id, g] of Object.entries(need)) { const f = FOODS[id]; if (!f || f.staple) continue; const key = `r_${r.id}_${id}`; set('shopping', key, { src: 'manual', name: f.name, emoji: f.emoji, section: f.sect, qty: `${Math.round(g)} g (${r.name})`, checked: false, ts: Date.now(), by: dev.who }); n++; }
  toast(`${n} ingredientes añadidos a la lista`);
}
function shoppingText() {
  const items = Object.values(S.shopping).filter(i => !i.checked); const by = {};
  items.forEach(i => (by[i.section || 'Otros'] ||= []).push(i)); let t = '🛒 Lista de la compra\n';
  for (const s of [...SECTIONS, 'Otros']) if (by[s]) { t += `\n${s}\n`; by[s].forEach(i => { t += `• ${i.name}${i.qty ? ' — ' + i.qty : ''}\n`; }); } return t;
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove(); return true; } }

// ───────────── OCR (opcional, requiere conexión la primera vez) ─────────────
function loadScript(src) { return new Promise((res, rej) => { if (window.Tesseract) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el lector de texto (¿sin conexión?)')); document.head.appendChild(s); }); }
async function prepImage(file) {
  const bmp = await createImageBitmap(file); const max = 2400; const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h); const px = d.data; for (let i = 0; i < px.length; i += 4) { let g = .3 * px[i] + .59 * px[i + 1] + .11 * px[i + 2]; g = Math.max(0, Math.min(255, (g - 128) * 1.35 + 128)); px[i] = px[i + 1] = px[i + 2] = g; } x.putImageData(d, 0, 0); return c;
}
async function runOCR(file) {
  ui.ocr = { state: 'loading', msg: 'Cargando lector de texto…', p: 0 }; schedule();
  try {
    await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'); const img = await prepImage(file);
    ui.ocr = { state: 'work', msg: 'Leyendo la imagen…', p: 0 }; schedule();
    const { data } = await window.Tesseract.recognize(img, 'spa', { logger: m => { if (m.status === 'recognizing text') { ui.ocr = { state: 'work', msg: 'Leyendo la imagen…', p: Math.round(m.progress * 100) }; const el = document.getElementById('ocrp'); if (el) el.textContent = ui.ocr.p + '%'; } } });
    ui.menuText = data.text; ui.ocr = { state: 'done', msg: 'Texto leído. Revísalo y pulsa «Interpretar».' };
  } catch (e) { ui.ocr = { state: 'err', msg: String(e.message || e) }; }
  schedule();
}

// ───────────── vistas ─────────────
const recipeChips = r => `<span class="chip">⏱ ${r.time} min</span>${r.main ? `<span class="chip">${MAIN_EMOJI[r.main] || ''} ${GROUP_LABEL[r.main] || r.main}</span>` : ''}${r.red ? '<span class="chip r">carne roja</span>' : ''}${r.taper ? '<span class="chip">🥡 táper</span>' : ''}${r.freeze ? '<span class="chip">🧊</span>' : ''}${r.soak ? '<span class="chip b">💧 remojo</span>' : ''}`;
const seasonBadge = r => { const s = r.ings.filter(([id]) => isSeasonal(id)); return s.length && s.filter(([id]) => inSeason(id, monthOf(today()))).length / s.length >= .6 ? '<span class="chip g">🍂 temporada</span>' : ''; };

function viewBienvenida() {
  let h = `<div class="page"><div class="empty"><div class="em">🥗</div><h1>Menú Familiar</h1><p class="sub">Menús, recetas y lista de la compra para toda la familia, a partir del menú del cole.</p></div>`;
  if (ui.bootError) h += `<div class="alert"><div class="ic">⚠️</div><div>${esc(ui.bootError)}</div></div>`;
  if (firebaseConfig) {
    h += `<div class="card"><h2>Primer móvil</h2><p class="sub">Crea la familia. Se generará un código que usará el otro móvil.</p><button class="btn block" data-act="create-family">Crear familia nueva</button></div>
    <div class="card"><h2>Segundo móvil</h2><p class="sub">Escribe el código de la familia que se generó en el primer móvil.</p>
    <input id="joinCode" placeholder="XXXX-XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" value="${esc(ui.joinCode)}">${ui.joinError ? `<p class="small" style="color:var(--bad)">${esc(ui.joinError)}</p>` : ''}
    <button class="btn block" style="margin-top:10px" data-act="join-family">Unirme</button></div>`;
  } else {
    h += `<div class="card"><h2>Sincronización sin configurar</h2><p class="sub">Todavía no se ha rellenado <b>firebase-config.js</b>, así que la lista no puede sincronizarse entre móviles. Sigue la guía de puesta en marcha y vuelve a abrir la app.</p></div>`;
  }
  h += `<div class="card flat"><h3>Solo para probar en este móvil</h3><p class="sub small">Los datos se guardan únicamente aquí y no se sincronizan con nadie.</p><button class="btn sec block" data-act="local-family">Usar sin sincronizar</button></div></div>`;
  return h;
}
function viewSetup() {
  const st = cfg(); const code = dev.mode === 'cloud' ? dev.fam : null;
  return `<div class="page">${top('Bienvenida')}${code ? `<div class="card"><h2>Código de la familia</h2><div class="code">${esc(code)}</div><p class="sub small">Guárdalo: lo necesitará el otro móvil (Menú Familiar → «Unirme»). Quien lo tenga puede ver y editar los datos de la familia, así que compártelo solo con quien corresponda. Lo encontrarás siempre en Más → Ajustes.</p><div class="row gap"><button class="btn sec grow" data-act="copy-code">Copiar código</button><button class="btn sec grow" data-act="share-code">Compartir</button></div></div>` : ''}
  <div class="card"><h2>¿Quién eres en este móvil?</h2><div class="grid2"><button class="btn ${dev.who === 'a' ? '' : 'sec'}" data-act="set-who" data-v="a">${esc(st.a.name)}</button><button class="btn ${dev.who === 'b' ? '' : 'sec'}" data-act="set-who" data-v="b">${esc(st.b.name)}</button></div>
  <label class="fld">Nombre del adulto 1</label><input data-chg="name" data-k="a" value="${esc(st.a.name)}"><label class="fld">Nombre del adulto 2</label><input data-chg="name" data-k="b" value="${esc(st.b.name)}"><label class="fld">Nombre del peque</label><input data-chg="name" data-k="kid" value="${esc(st.kid.name)}"></div>
  <button class="btn block" data-act="finish-setup">Empezar</button></div>`;
}
function alertsList() {
  if (!dev.alerts.all) return [];
  const plan = activePlan(); const pend = Object.values(S.shopping).filter(i => i.src === 'menu' && i.planId === plan?.id && !i.checked).length;
  return E.alertsFor(plan, today(), pend).filter(a => dev.alerts[a.type] && !dev.dismissed[a.id + '|' + a.date]);
}
function mealRow(plan, date, slot, label) {
  const day = plan.days[date]; const m = day.meals[slot]; if (!m) return ''; const r = RECIPES_BY_ID[m.r]; if (!r) return '';
  const kid = slot[0] === 'k'; let chips = recipeChips(r);
  if (slot === 'ad') { const md = E.baseMode(day); chips += md === 'comun' ? '<span class="chip g">🤝 misma base</span>' : md === 'variante' ? '<span class="chip g">🤝 base + extra adultos</span>' : '<span class="chip o">plato aparte</span>'; }
  if (slot === 'al') { chips += `<span class="chip o">${SRC_LABEL[m.src] || 'Comida'}</span>`; if (m.src === 'batch') chips += E.frozenLunch(date, r) ? '<span class="chip b">🧊 congelado</span>' : '<span class="chip">🥡 nevera</span>'; }
  if (m.locked) chips += '<span class="chip">🔒 fijada</span>';
  const kc = Math.round(E.recipeNutr(r, kid ? 'kid' : 'a', cfg()).k);
  return `<div class="meal" role="button" tabindex="0" data-act="meal" data-date="${date}" data-slot="${slot}"><div class="em">${r.emoji}</div><div class="grow"><div class="t">${esc(r.name)}</div><div class="small" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px">${chips}<span class="chip">${kc} kcal</span></div></div><span class="who ${kid ? 'kid' : 'ad'}">${label}</span></div>`;
}
function schoolRow(date) {
  const sl = E.schoolLunch(E.schoolDay(S.menus, date)); if (!sl) { const sd = E.schoolDay(S.menus, date); return sd?.kind === 'closed' ? '' : (dow(date) <= 5 ? `<div class="school">🏫 <span>Sin menú del cole cargado para este día</span></div>` : ''); }
  const names = sl.dishes.map(d => d.text).join(' · ');
  return `<div class="school" style="align-items:flex-start">🏫 <div class="grow"><b style="color:var(--ink)">Cole:</b> ${esc(names)}<div style="margin-top:3px"><span class="chip">≈ ${Math.round(sl.nutr.k)} kcal</span> ${sl.unknown ? `<span class="chip o">⚠ ${sl.unknown} sin reconocer</span>` : ''}</div></div></div>`;
}
function viewHoy() {
  const plan = activePlan(); const t = ui.hoyDate || today(); const isToday = t === today(); const st = cfg();
  let h = top(isToday ? 'Hoy' : DOW_NAMES[dow(t)], false, syncPill());
  h += `<div class="page"><div class="row between" style="margin-bottom:10px"><button class="btn sec sm" data-act="hoy-prev" aria-label="Día anterior">‹</button><div style="text-align:center"><b>${esc(longDate(t))}</b>${isToday ? '' : '<br><a href="#hoy" data-act="hoy-today" class="small">Volver a hoy</a>'}</div><button class="btn sec sm" data-act="hoy-next" aria-label="Día siguiente">›</button></div>`;
  h += errorHelp(store.status.error);
  if (isToday) for (const a of alertsList()) h += `<div class="alert"><div class="ic">${a.icon}</div><div class="grow">${esc(a.text)}${a.link ? ` <a href="${a.link}">Ver</a>` : ''}</div><button class="x" data-act="dismiss" data-id="${esc(a.id + '|' + a.date)}" aria-label="Descartar aviso">✕</button></div>`;
  if (!plan) return h + `<div class="card empty"><div class="em">📅</div><h2>Aún no hay menú</h2><p class="sub">1) Carga el menú del cole del mes. 2) Crea el menú de 14 días.</p><div class="grid2"><button class="btn" data-act="go" data-to="#escuela">Menú del cole</button><button class="btn sec" data-act="go" data-to="#menu/nuevo">Crear menú</button></div></div></div>`;
  const day = plan.days[t];
  if (!day) return h + `<div class="card empty"><div class="em">🗓️</div><p>Este día no está en el menú activo (${shortDate(plan.start)} – ${shortDate(planEnd(plan))}).</p><button class="btn sec" data-act="go" data-to="#menu">Ver menús</button></div></div>`;
  // Niño
  const kn = kidDayNutr(plan, t); const kcalRef = st.kid.kcal;
  h += `<div class="card stripe-kid"><div class="row between"><h2>👶 ${esc(st.kid.name)}</h2><span class="tiny">${day.type === 'weekend' ? 'Fin de semana' : day.type === 'closed' ? 'Sin cole' : 'Día de cole'}</span></div>${schoolRow(t)}${mealRow(plan, t, 'kl', 'Comida')}${mealRow(plan, t, 'kd', 'Cena')}
  <details style="margin-top:6px" open><summary>Nutrición del día (comida + cena)</summary>${nutrRings(kn.n, E.REFS.kid, kcalRef)}${macroBar(kn.n)}<p class="tiny">% sobre la referencia diaria orientativa de un niño de 2 años (${num(kcalRef)} kcal). La comida y la cena suelen aportar aprox. el 55-75 % del día; el resto viene del desayuno y las meriendas. ${kn.hasSchool ? 'Los valores del cole son una estimación con raciones estándar.' : ''}</p></details>`;
  const kd = day.meals.kd; if (kd) { const rt = rating(kd.r); h += `<div class="row between wrap" style="margin-top:6px"><span class="small">¿Cómo ha ido la cena?</span><span class="faces">${[[1, '😖'], [2, '😐'], [3, '😋']].map(([v, f]) => `<button type="button" class="${rt.kid === v ? 'on' : ''}" data-act="rate-kid" data-rid="${kd.r}" data-v="${v}">${f}</button>`).join('')}</span></div>`; }
  h += `</div>`;
  // Adultos
  const mine = adultDayNutr(plan, t, who());
  h += `<div class="card stripe-ad"><h2>🧑‍🤝‍🧑 Adultos</h2>${mealRow(plan, t, 'al', 'Comida')}${mealRow(plan, t, 'ad', 'Cena')}<details style="margin-top:6px"><summary>Nutrición de ${esc(whoName())} (comida + cena)</summary>${nutrRings(mine, E.REFS.adult, st[who()].kcal)}${macroBar(mine)}<p class="tiny">% sobre ${num(st[who()].kcal)} kcal/día. Las raciones de adulto se ajustan en Ajustes.</p></details></div>`;
  // mañana
  const nd = addDays(t, 1), tm = plan.days[nd];
  if (tm) h += `<div class="card flat"><h3>Mañana · ${esc(shortDate(nd))}</h3>${['kd', 'al'].map(sl => { const m = tm.meals[sl]; if (!m) return ''; const r = RECIPES_BY_ID[m.r]; return `<div class="kv"><span>${sl === 'kd' ? '👶 Cena' : '🥡 Comida adultos'}</span><span>${r.emoji} ${esc(r.name)}${sl === 'al' && m.src === 'batch' && E.frozenLunch(nd, r) ? ' 🧊' : ''}</span></div>`; }).join('')}</div>`;
  return h + '</div>';
}
function weekSummary(plan) {
  const tal = E.weeklyTallies(plan, S.menus); const labels = { pescado: ['🐟 Pescado', '≥ 3'], legumbre: ['🫘 Legumbres', '≥ 2'], huevo: ['🥚 Huevo', '≤ 4'], carne: ['🍗 Carne', '≤ 4'], red: ['🥩 Carne roja', '≤ 2'], ultra: ['🍟 Ultraprocesados', '≤ 1'] };
  const st = (k, v) => { const t = E.TARGETS[k]; if (t.min != null) return v >= t.min ? 'ok' : v === t.min - 1 ? 'mid' : 'bad'; return v <= t.max ? 'ok' : v === t.max + 1 ? 'mid' : 'bad'; };
  return Object.entries(tal).sort().map(([wk, t]) => `<div class="card flat"><h3>Semana del ${esc(shortDate(wk))}</h3>${Object.entries(labels).map(([k, [l, o]]) => `<div class="tl ${st(k, t[k])}"><span class="sw"></span><span class="grow">${l}</span><b>${t[k]}</b><span class="tiny">objetivo ${o}</span></div>`).join('')}</div>`).join('') + `<p class="tiny">Cuenta las comidas y cenas del peque (cole incluido). Objetivos orientativos de patrón mediterráneo, no una pauta médica. Las semanas parciales pueden salir incompletas.</p>`;
}
function dayCard(plan, date, batchDates) {
  const day = plan.days[date]; const kn = kidDayNutr(plan, date); const isT = date === today();
  const typeChip = day.type === 'weekend' ? '<span class="chip b">fin de semana</span>' : day.type === 'closed' ? '<span class="chip o">sin cole</span>' : '';
  return `<div class="card day ${isT ? 'today' : ''}"><div class="dh" data-act="day" data-date="${date}" role="button" tabindex="0"><b>${esc(shortDate(date))}${isT ? ' · hoy' : ''}</b>${typeChip}${batchDates.has(date) ? '<span class="chip g">👩‍🍳 batch</span>' : ''}${day.adultsHome ? '<span class="chip">🏠 adultos en casa</span>' : ''}<span class="tiny">⚙︎</span></div><div class="db">${schoolRow(date)}${mealRow(plan, date, 'kl', '👶 Comida')}${mealRow(plan, date, 'kd', '👶 Cena')}${mealRow(plan, date, 'al', '🧑 Comida')}${mealRow(plan, date, 'ad', '🧑 Cena')}</div></div>`;
}
function viewMenu() {
  const ids = planIds(); const plan = activePlan();
  let h = top('Menú', false, syncPill()) + '<div class="page">';
  if (!plan) return h + `<div class="card empty"><div class="em">📅</div><h2>Todavía no hay ningún menú</h2><p class="sub">El menú se crea a partir del menú del cole.</p><div class="grid2"><button class="btn sec" data-act="go" data-to="#escuela">1 · Menú del cole</button><button class="btn" data-act="go" data-to="#menu/nuevo">2 · Crear menú</button></div></div></div>`;
  const i = ids.indexOf(plan.id); const costs = E.planCosts(plan, cfg(), S.prices);
  h += `<div class="row between" style="margin-bottom:8px"><button class="btn sec sm" data-act="plan-prev" ${i <= 0 ? 'disabled style="opacity:.4"' : ''}>‹</button><div style="text-align:center"><b>${esc(shortDate(plan.start))} – ${esc(shortDate(planEnd(plan)))}</b><div class="tiny">${ids.length} menú${ids.length > 1 ? 's' : ''} guardado${ids.length > 1 ? 's' : ''}</div></div><button class="btn sec sm" data-act="plan-next" ${i >= ids.length - 1 ? 'disabled style="opacity:.4"' : ''}>›</button></div>
  <div class="card"><div class="row between wrap"><div><div class="small sub">Compra estimada</div><b style="font-size:20px">${money(costs.purchase)}</b></div><div><div class="small sub">Ingredientes consumidos</div><b style="font-size:20px">${money(costs.theory)}</b></div><div><div class="small sub">Por día</div><b style="font-size:20px">${money(costs.theory / plan.n)}</b></div></div><p class="tiny">Precios orientativos editables en Más → Precios. No incluye el comedor escolar.</p></div>
  <div class="row gap wrap" style="margin-bottom:10px"><button class="btn sm" data-act="plan-regen">🔄 Regenerar</button><button class="btn sec sm" data-act="go" data-to="#menu/nuevo">＋ Nuevo menú</button><button class="btn sec sm" data-act="go" data-to="#compra">🛒 Lista</button><button class="btn ghost sm" data-act="plan-delete">🗑 Borrar</button></div>
  <details><summary>📊 Resumen semanal del peque</summary>${weekSummary(plan)}</details>`;
  const bd = new Set(E.batchesOf(plan).map(b => b.date)); let lastW = '';
  for (const date of Object.keys(plan.days).sort()) { const wk = weekKey(date); if (wk !== lastW) { h += `<div class="week">Semana del ${esc(shortDate(wk))}</div>`; lastW = wk; } h += dayCard(plan, date, bd); }
  return h + `<p class="tiny">Toca una comida para cambiarla, ver su receta o valorarla. Lo que cambies queda fijado 🔒 y no se toca al regenerar. Toca la cabecera del día para marcar festivos o adultos en casa.</p></div>`;
}
function viewNuevoMenu() {
  const start = ui.newStart || nextSunday(); const end = addDays(start, 13); const months = [...new Set([start.slice(0, 7), end.slice(0, 7)])];
  const missing = months.filter(m => !S.menus[m] || !Object.values(S.menus[m].days || {}).some(d => d.kind === 'school' && d.first));
  return top('Nuevo menú', true) + `<div class="page"><div class="card"><h2>Menú de 14 días</h2><label class="fld">Primer día del menú</label><input type="date" id="newStart" value="${start}"><p class="tiny">Por defecto empieza en domingo (día de batch cooking): domingo + 2 semanas. Termina el ${esc(longDate(end))}.</p>
  ${missing.length ? `<div class="alert"><div class="ic">🏫</div><div>Falta el menú del cole de ${missing.map(m => MONTHS[+m.slice(5)] + ' ' + m.slice(0, 4)).join(' y ')}. Puedes generar el menú igualmente (las cenas serán equilibradas «en general») y recalcularlo al cargar el cole. <a href="#escuela/${missing[0]}">Cargar menú del cole</a></div></div>` : '<p class="small" style="color:var(--green-d)">✔ Menú del cole cargado para estas fechas.</p>'}
  <button class="btn block" style="margin-top:8px" data-act="create-plan">Generar menú y lista de la compra</button></div></div>`;
}
function viewCompra() {
  const plan = activePlan(); const items = Object.entries(S.shopping).map(([id, x]) => ({ id, ...x })); const q = norm(ui.shopQ);
  const tot = items.length, done = items.filter(i => i.checked).length; const cost = items.filter(i => i.src === 'menu' && !i.checked).reduce((s, i) => s + (i.cost || 0), 0);
  let h = top('Compra', false, syncPill()) + '<div class="page">' + errorHelp(store.status.error);
  h += `<form data-form="add" class="card"><div class="row gap"><input id="addName" list="foodlist" placeholder="Añadir artículo…" autocomplete="off" enterkeyhint="done"><input id="addQty" placeholder="Cant." style="max-width:92px" autocomplete="off"><button class="btn" type="submit" aria-label="Añadir">＋</button></div><datalist id="foodlist">${FOODS_LIST.filter(f => !f.school && !f.virtual).map(f => `<option value="${esc(f.name)}">`).join('')}</datalist></form>`;
  if (tot) h += `<div class="card"><div class="row between"><b>${done} de ${tot} comprados</b><span class="small sub">≈ ${money(cost)} por comprar</span></div><div class="bar" style="margin-top:8px"><i style="width:${tot ? done * 100 / tot : 0}%"></i></div></div>`;
  h += `<div class="chips"><button class="chip" data-act="shop-sync">🔄 Actualizar desde el menú</button><button class="chip" data-act="shop-share">📤 Compartir como texto</button><button class="chip" data-act="shop-pantry">🏠 Sobrantes a despensa</button><button class="chip" data-act="shop-clear">🧹 Quitar comprados</button></div>`;
  if (!tot) return h + `<div class="card empty"><div class="em">🛒</div><p>La lista está vacía.</p>${plan ? '<button class="btn" data-act="shop-sync">Crear lista desde el menú</button>' : '<p class="sub small">Cuando generes un menú, la lista se crea sola.</p>'}</div></div>`;
  const by = {}; items.forEach(i => (by[i.section || 'Otros'] ||= []).push(i));
  for (const s of [...SECTIONS, 'Otros']) if (by[s]) { h += `<div class="sec-h">${esc(s)}</div><div class="card">`; by[s].sort((a, b) => (a.checked - b.checked) || a.name.localeCompare(b.name, 'es')).forEach(i => { h += `<div class="item ${i.checked ? 'done' : ''}"><input type="checkbox" id="c_${i.id}" data-chg="shop-check" data-id="${i.id}" ${i.checked ? 'checked' : ''} aria-label="Comprado: ${esc(i.name)}"><label for="c_${i.id}" class="grow" style="cursor:pointer"><div class="nm">${i.emoji || ''} ${esc(i.name)}${i.seasonal ? ' <span class="chip g">🍂</span>' : ''}</div><div class="q small sub">${esc(i.qty || '')}${i.need ? `<br><span class="tiny">${esc(i.need)}</span>` : ''}</div></label><button class="x" data-act="shop-del" data-id="${i.id}" aria-label="Borrar ${esc(i.name)}">✕</button></div>`; }); h += '</div>'; }
  return h + `<p class="tiny">Se sincroniza en directo entre los móviles. Las cantidades del menú se recalculan solas al cambiar el menú; lo que ya has marcado como comprado se respeta.</p></div>`;
}
function viewCocina(arg) {
  const tab = arg === 'batch' ? 'batch' : 'rec'; const plan = activePlan();
  let h = top('Cocina') + '<div class="page"><div class="seg"><a href="#cocina" class="' + (tab === 'rec' ? 'on' : '') + '">Recetas</a><a href="#cocina/batch" class="' + (tab === 'batch' ? 'on' : '') + '">Batch cooking</a></div>';
  if (tab === 'batch') {
    if (!plan) return h + '<div class="card empty"><div class="em">👩‍🍳</div><p>Crea un menú para ver las sesiones de batch cooking.</p></div></div>';
    const bs = E.batchesOf(plan); if (!bs.length) return h + '<div class="card empty"><div class="em">👩‍🍳</div><p>Este menú no tiene comidas de táper.</p></div></div>';
    h += '<p class="sub small">Sesiones de cocina para dejar listas las comidas de los adultos de lunes a viernes.</p>';
    for (const b of bs) { const days = b.items.reduce((s, i) => s + i.dates.length, 0); h += `<div class="card tile" role="button" tabindex="0" data-act="go" data-to="#batch/${b.date}"><div class="em">👩‍🍳</div><div class="grow"><b>${esc(longDate(b.date))}</b><div class="small sub">${b.items.map(i => RECIPES_BY_ID[i.r].emoji + ' ' + RECIPES_BY_ID[i.r].name).join(' · ')}</div></div><span class="chip">${days} días</span></div>`; }
    return h + '</div>';
  }
  const filters = [['all', 'Todas'], ['D', 'Cenas'], ['L', 'Comidas'], ['pescado', '🐟'], ['carne', '🍗'], ['huevo', '🥚'], ['legumbre', '🫘'], ['verdura', '🥦'], ['taper', '🥡 Táper'], ['fast', '⏱ ≤30 min'], ['season', '🍂 Temporada']];
  h += `<input id="rq" placeholder="Buscar receta o ingrediente…" value="${esc(ui.rq)}" autocomplete="off"><div class="chips" style="margin-top:8px">${filters.map(([k, l]) => `<button class="chip ${ui.rf === k ? 'on' : ''}" data-act="rf" data-v="${k}">${l}</button>`).join('')}</div>`;
  const q = norm(ui.rq); const m = monthOf(today());
  let list = RECIPES.filter(r => (!q || norm(r.name).includes(q) || r.ings.some(([id]) => norm(FOODS[id]?.name).includes(q))) && (ui.rf === 'all' || (ui.rf === 'D' && r.kind.includes('D')) || (ui.rf === 'L' && r.kind.includes('L')) || ui.rf === r.main || (ui.rf === 'taper' && r.taper) || (ui.rf === 'fast' && r.time <= 30) || (ui.rf === 'season' && r.ings.filter(([id]) => isSeasonal(id)).length && r.ings.filter(([id]) => isSeasonal(id)).every(([id]) => inSeason(id, m)))));
  h += `<div class="grid2" style="margin-top:4px">${list.map(r => { const rt = rating(r.id); return `<div class="rcard" role="button" tabindex="0" data-act="go" data-to="#receta/${r.id}"><div class="em">${r.emoji}</div><div class="nm">${esc(r.name)}</div><div class="small sub">⏱ ${r.time} min ${rt.adults ? '· ★ ' + rt.adults.toFixed(1) : ''} ${rt.kid ? ['', '😖', '😐', '😋'][rt.kid] : ''}</div>${seasonBadge(r)}</div>`; }).join('')}</div>${list.length ? '' : '<div class="empty">No hay recetas con ese filtro.</div>'}</div>`;
  return h;
}
const amount = (id, g) => { const f = FOODS[id]; return f?.unitG ? `${Math.round(g)} g (≈ ${(g / f.unitG).toFixed(g / f.unitG < 3 ? 1 : 0).replace('.0', '')} ud)` : `${Math.round(g)} g`; };
function viewReceta(id) {
  const r = RECIPES_BY_ID[id]; if (!r) return top('Receta', true) + '<div class="page"><div class="empty">Receta no encontrada.</div></div>';
  const st = cfg(); const rt = rating(r.id); const pk = ui.portions; const af = (st.a.f + st.b.f) / 2; const myRt = S.ratings[r.id]?.[who()] || 0;
  const ings = r.ings.map(([i, g]) => [i, g * ((r.kid ?? .5) * pk.kid + af * pk.ad)]); const adds = (r.add?.i || []).map(([i, g]) => [i, g * af * pk.ad]);
  const kn = E.recipeNutr(r, 'kid', st), an = E.recipeNutr(r, 'a', st);
  let h = top(esc(r.name), true, `<button class="btn sec sm" data-act="shop-recipe" data-rid="${r.id}">🛒 A la lista</button>`) + `<div class="page"><div class="card"><div class="hero"><div class="em">${r.emoji}</div><div class="grow"><div style="display:flex;gap:4px;flex-wrap:wrap">${recipeChips(r)}${seasonBadge(r)}</div><p class="small sub" style="margin-top:8px">${r.kind === 'D' ? 'Ideal para cenas' : r.kind === 'L' ? 'Ideal para comidas' : 'Sirve para comida y cena'}.${r.tip ? ' ' + esc(r.tip) : ''}</p></div></div><button class="btn block" style="margin-top:10px" data-act="cook" data-rid="${r.id}">▶ Modo cocina (paso a paso)</button></div>
  <div class="card"><h2>Ingredientes</h2><div class="row between wrap" style="margin-bottom:6px"><span class="small">Raciones:</span><span class="row gap"><span>👶</span><button class="btn sec sm" data-act="portion" data-k="kid" data-d="-1">−</button><b>${pk.kid}</b><button class="btn sec sm" data-act="portion" data-k="kid" data-d="1">＋</button><span style="margin-left:8px">🧑</span><button class="btn sec sm" data-act="portion" data-k="ad" data-d="-1">−</button><b>${pk.ad}</b><button class="btn sec sm" data-act="portion" data-k="ad" data-d="1">＋</button></span></div>
  ${ings.map(([i, g]) => `<div class="ing"><span>${FOODS[i]?.emoji || ''} ${esc(FOODS[i]?.name || i)}${isSeasonal(i) && inSeason(i, monthOf(today())) ? ' 🍂' : ''}</span><b>${amount(i, g)}</b></div>`).join('')}
  ${adds.length ? `<h3 style="margin-top:10px">Extra para adultos</h3><p class="small sub">${esc(r.add.t)}</p>${adds.map(([i, g]) => `<div class="ing"><span>${FOODS[i]?.emoji || ''} ${esc(FOODS[i]?.name || i)}</span><b>${amount(i, g)}</b></div>`).join('')}` : ''}<p class="tiny">Aceite, sal y especias: se asume que hay en casa. 👶 = ración de peque (≈ la mitad de la de un adulto).</p></div>
  <div class="card"><h2>Preparación</h2>${r.steps.map((s, i) => { const mm = s.match(/(\d+)(?:-(\d+))? ?min/); return `<div class="step"><div class="n">${i + 1}</div><div class="grow">${esc(s)}${mm ? ` <button class="chip" data-act="timer" data-min="${mm[2] || mm[1]}">⏲ ${mm[2] || mm[1]} min</button>` : ''}</div></div>`; }).join('')}</div>
  <div class="card"><h2>Información nutricional</h2><h3>👶 Ración del peque ${E.pct(kn.k, st.kid.kcal) ? `<span class="tiny">(${num(kn.k)} kcal ≈ ${E.pct(kn.k, st.kid.kcal)} % del día)</span>` : ''}</h3>${nutrRings(kn, E.REFS.kid, st.kid.kcal)}${macroBar(kn)}<h3 style="margin-top:12px">🧑 Ración de adulto</h3>${nutrRings(an, E.REFS.adult, st.a.kcal)}${macroBar(an)}<p class="tiny">Incluye una pieza de fruta de postre. % sobre la referencia diaria orientativa.</p></div>
  <div class="card"><h2>Coste</h2><div class="kv"><span>Ración del peque</span><b>${money(E.recipeCost(r, 'kid', st, S.prices))}</b></div><div class="kv"><span>Ración de adulto</span><b>${money(E.recipeCost(r, 'a', st, S.prices))}</b></div><div class="kv"><span>Para ${pk.kid} peque + ${pk.ad} adultos</span><b>${money(E.recipeCost(r, 'kid', st, S.prices) * pk.kid + E.recipeCost(r, 'a', st, S.prices) * pk.ad)}</b></div></div>
  <div class="card"><h2>Valoración de la familia</h2><p class="small">👶 ¿Le gusta al peque?</p><div class="faces">${[[1, '😖'], [2, '😐'], [3, '😋']].map(([v, f]) => `<button type="button" class="${rt.kid === v ? 'on' : ''}" data-act="rate-kid" data-rid="${r.id}" data-v="${v}">${f}</button>`).join('')}</div><p class="small" style="margin-top:10px">🧑 Tu nota (${esc(whoName())})</p>${stars(myRt, 'rate-ad')}<p class="tiny">${rt.adults ? `Media de adultos: ★ ${rt.adults.toFixed(1)}. ` : ''}Las recetas mal valoradas aparecen menos en los menús nuevos y las favoritas más.</p></div></div>`;
  return h;
}
function viewCook(id) {
  const r = RECIPES_BY_ID[id]; if (!r) return ''; const i = Math.max(0, Math.min(ui.cook?.i || 0, r.steps.length - 1)); const s = r.steps[i]; const mm = s.match(/(\d+)(?:-(\d+))? ?min/);
  return `<div class="cook"><div class="row between"><b>${r.emoji} ${esc(r.name)}</b><button class="btn sec sm" data-act="cook-exit" data-rid="${r.id}">✕ Salir</button></div><div class="prog" style="margin:12px 0"><i style="width:${(i + 1) * 100 / r.steps.length}%"></i></div><div class="tiny">Paso ${i + 1} de ${r.steps.length}</div><div class="txt">${esc(s)}${mm ? `<div style="margin-top:16px"><button class="btn" data-act="timer" data-min="${mm[2] || mm[1]}">⏲ Temporizador ${mm[2] || mm[1]} min</button> <span id="timerOut" class="small"></span></div>` : ''}</div><div class="grid2"><button class="btn sec" data-act="cook-prev" ${i === 0 ? 'disabled style="opacity:.4"' : ''}>‹ Anterior</button>${i === r.steps.length - 1 ? `<button class="btn" data-act="cook-exit" data-rid="${r.id}">✔ Terminado</button>` : '<button class="btn" data-act="cook-next">Siguiente ›</button>'}</div></div>`;
}
function viewBatch(date) {
  const plan = activePlan(); const b = plan && E.batchesOf(plan).find(x => x.date === date); if (!b) return top('Batch', true) + '<div class="page"><div class="empty">No hay batch en esa fecha.</div></div>';
  const st = cfg(); const tot = {}; const items = b.items.map(it => ({ ...it, r: RECIPES_BY_ID[it.r] })).sort((a, c) => c.r.time - a.r.time);
  for (const it of items) for (const w of ['a', 'b']) for (const [id, g] of E.recipeIngsFor(it.r, w, st, false)) tot[id] = (tot[id] || 0) + g * it.dates.length;
  let h = top('Batch cooking', true) + `<div class="page"><div class="card"><h2>👩‍🍳 ${esc(longDate(date))}</h2><p class="sub small">Cocina ${items.length} recetas para dejar las comidas de lunes a viernes de los dos adultos.</p>${items.map(it => `<div class="meal" data-act="go" data-to="#receta/${it.r.id}"><div class="em">${it.r.emoji}</div><div class="grow"><div class="t">${esc(it.r.name)}</div><div class="small sub">${it.dates.length * 2} raciones de adulto · ⏱ ${it.r.time} min</div></div></div>`).join('')}<p class="small"><b>Orden sugerido:</b> empieza por ${esc(items[0].r.name)} (la más larga) y aprovecha los tiempos de horno o cocción para preparar el resto.</p></div>
  <div class="card"><h2>🥡 Reparto en tápers</h2>${items.flatMap(it => it.dates.map(d => ({ d, it }))).sort((a, c) => a.d < c.d ? -1 : 1).map(({ d, it }) => { const fz = E.frozenLunch(d, it.r); return `<div class="kv"><span>${esc(DOW_NAMES[dow(d)])} ${parse(d).getDate()} · ${it.r.emoji} ${esc(it.r.name)}</span><span class="chip ${fz ? 'b' : ''}">${fz ? '🧊 congelar' : '🥡 nevera'}</span></div>`; }).join('')}<p class="tiny">Deja enfriar antes de cerrar los tápers (máx. 2 h fuera de la nevera) y etiqueta con la fecha. Los congelados se sacan a la nevera la noche anterior (la app te avisa).</p></div>
  <div class="card"><h2>🛒 Ingredientes de esta sesión</h2>${Object.entries(tot).sort((a, c) => FOODS[a[0]].name.localeCompare(FOODS[c[0]].name, 'es')).map(([i, g]) => `<div class="ing"><span>${FOODS[i].emoji} ${esc(FOODS[i].name)}</span><b>${amount(i, g)}</b></div>`).join('')}</div>
  <div class="card"><h2>Pasos</h2>${items.map(it => `<details><summary>${it.r.emoji} ${esc(it.r.name)}</summary>${it.r.steps.map((s, i) => `<div class="step"><div class="n">${i + 1}</div><div class="grow">${esc(s)}</div></div>`).join('')}</details>`).join('')}</div></div>`;
  return h;
}
function viewMas() {
  const tiles = [['🏫', 'Menú del cole', 'Cargar por foto o escribir, y ver su nutrición', '#escuela'], ['🏠', 'Despensa', 'Lo que ya tienes en casa', '#despensa'], ['💶', 'Precios', 'Ajusta los precios con tus tickets', '#precios'], ['🍂', 'Temporada', 'Qué está de temporada este mes', '#temporada'], ['⚙️', 'Ajustes', 'Familia, nombres, avisos y más', '#ajustes']];
  return top('Más') + `<div class="page">${tiles.map(([e, t, s, l]) => `<a class="card tile" href="${l}"><div class="em">${e}</div><div class="grow"><b>${t}</b><div class="small sub">${s}</div></div><span>›</span></a>`).join('')}</div>`;
}

function viewEscuela(arg) {
  const month = /^\d{4}-\d{2}$/.test(arg) ? arg : (ui.escMonth || today().slice(0, 7)); ui.escMonth = month;
  const [Y, M] = month.split('-').map(Number); const dim = new Date(Y, M, 0).getDate(); const menu = S.menus[month]?.days || {};
  const mv = n => { const d = new Date(Y, M - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const o = ui.ocr;
  let h = top('Menú del cole', true) + `<div class="page"><div class="row between" style="margin-bottom:10px"><button class="btn sec sm" data-act="go" data-to="#escuela/${mv(-1)}">‹</button><b style="text-transform:capitalize">${MONTHS[M]} ${Y}</b><button class="btn sec sm" data-act="go" data-to="#escuela/${mv(1)}">›</button></div>
  <div class="card"><h2>📷 Cargar el menú del mes</h2><p class="sub small">Haz una foto al menú (o súbela desde la galería). La app intenta leerla y la dejas lista para revisar. Los PDF no se leen: haz una captura de pantalla o pega el texto.</p>
  <input type="file" id="menuFile" accept="image/*" style="display:none"><div class="grid2"><label class="btn" for="menuFile" style="text-align:center">📷 Foto o galería</label><button class="btn sec" data-act="school-example">Ver formato de texto</button></div>
  ${o ? `<div class="hint" style="margin-top:8px">${o.state === 'work' ? `⏳ ${esc(o.msg)} <b id="ocrp">${o.p || 0}%</b>` : o.state === 'err' ? `⚠️ ${esc(o.msg)}. Puedes escribir o pegar el texto a mano.` : esc(o.msg)}</div>` : ''}
  <label class="fld">Texto del menú (puedes corregirlo o pegarlo aquí)</label><textarea id="menuText" placeholder="1: Lentejas con verduras / Merluza a la plancha / Fruta&#10;2: Macarrones con tomate / Pollo asado / Yogur&#10;3: FESTIVO" data-live="1">${esc(ui.menuText)}</textarea>
  <div class="grid2" style="margin-top:8px"><button class="btn" data-act="school-parse">Interpretar texto</button><button class="btn ghost" data-act="school-clear-text">Borrar texto</button></div></div>
  <div class="hint" style="margin-bottom:10px">Revisa cada día: ✓ significa plato reconocido (se calcula su nutrición); ⚠ significa que no lo reconozco y puedes indicar a qué se parece. Todo se guarda solo. La nutrición del cole usa raciones estándar para 2 años y no cuenta el pan ni nada que no figure en el menú.</div>`;
  let lastW = '';
  for (let d = 1; d <= dim; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`; if (dow(date) > 5) continue; const wk = weekKey(date); if (wk !== lastW) { h += `<div class="week">Semana del ${esc(shortDate(wk))}</div>`; lastW = wk; }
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
  if (activePlan()) h += `<button class="btn block" data-act="school-recalc">🔄 Recalcular el menú activo con este menú del cole</button>`;
  return h + '</div>';
}
function viewDespensa() {
  const items = Object.entries(S.pantry).map(([id, x]) => ({ id, ...x })).filter(x => FOODS[x.id]);
  return top('Despensa', true) + `<div class="page"><div class="hint" style="margin-bottom:10px">Lo que ya tienes en casa se descuenta de la lista de la compra. Las cantidades son en gramos. Se rellena sola con «Sobrantes a despensa» (lo que sobra de cada envase tras el menú) o a mano.</div>
  <form data-form="pantry" class="card"><div class="row gap"><input id="pName" list="pfoods" placeholder="Alimento…" autocomplete="off"><input id="pG" type="number" inputmode="numeric" placeholder="g" style="max-width:90px"><button class="btn" type="submit">＋</button></div><datalist id="pfoods">${FOODS_LIST.filter(f => !f.school && !f.virtual && !f.staple).map(f => `<option value="${esc(f.name)}">`).join('')}</datalist></form>
  ${items.length ? `<div class="card">${items.sort((a, b) => FOODS[a.id].name.localeCompare(FOODS[b.id].name, 'es')).map(x => `<div class="item"><span style="font-size:22px">${FOODS[x.id].emoji}</span><div class="grow"><div class="nm">${esc(FOODS[x.id].name)}</div></div><input type="number" inputmode="numeric" style="width:92px" data-chg="pantry-g" data-id="${x.id}" value="${Math.round(x.g || 0)}" aria-label="Gramos de ${esc(FOODS[x.id].name)}"><span class="small">g</span><button class="x" data-act="pantry-del" data-id="${x.id}" aria-label="Quitar">✕</button></div>`).join('')}</div>` : '<div class="empty"><div class="em">🏠</div><p>La despensa está vacía.</p></div>'}</div>`;
}
function viewPrecios() {
  let h = top('Precios', true) + `<div class="page"><div class="hint" style="margin-bottom:10px"><b>Precios orientativos</b>: son estimaciones iniciales (no están verificados con la tienda). Corrígelos con tus tickets y todos los costes se recalculan. El nombre del envase es un «producto tipo».</div>`;
  for (const s of SECTIONS) { const fs = FOODS_LIST.filter(f => f.sect === s && !f.school && !f.virtual); if (!fs.length) continue; h += `<div class="sec-h">${s}</div><div class="card">${fs.map(f => { const mine = S.prices[f.id]?.price; return `<div class="item"><span style="font-size:22px">${f.emoji}</span><div class="grow"><div class="nm">${esc(f.name)}</div><div class="tiny">${esc(f.pack.label)}</div></div><input type="number" step="0.01" inputmode="decimal" style="width:84px" data-chg="price" data-id="${f.id}" value="${(mine ?? f.price).toFixed(2)}" aria-label="Precio de ${esc(f.name)}"><span class="small">€</span>${mine != null ? `<button class="x" data-act="price-reset" data-id="${f.id}" title="Restablecer" aria-label="Restablecer precio">↺</button>` : '<span style="width:42px"></span>'}</div>`; }).join('')}</div>`; }
  return h + '</div>';
}
function viewTemporada() {
  const m = ui.seasonMonth || monthOf(today()); const inS = E.seasonalNow(m); const veg = inS.filter(f => f.grp !== 'fruta'), fr = inS.filter(f => f.grp === 'fruta');
  const rec = id => E.recipesUsing(id).length;
  const sec = (t, a) => a.length ? `<div class="card"><h3>${t}</h3><div class="row wrap gap">${a.map(f => `<span class="chip g" title="${rec(f.id)} recetas">${f.emoji} ${esc(f.name)}</span>`).join('')}</div></div>` : '';
  const best = RECIPES.map(r => { const s = r.ings.filter(([id]) => isSeasonal(id)); return { r, sc: s.length ? s.filter(([id]) => inSeason(id, m)).length / s.length : 0, n: s.length }; }).filter(x => x.n && x.sc === 1).slice(0, 12);
  return top('Temporada', true) + `<div class="page"><div class="chips">${MONTHS.slice(1).map((n, i) => `<button class="chip ${m === i + 1 ? 'on' : ''}" data-act="season-m" data-v="${i + 1}">${n.slice(0, 3)}</button>`).join('')}</div>${sec('🥬 Verduras y hortalizas', veg)}${sec('🍎 Fruta', fr)}<div class="card"><h3>Recetas con todo de temporada en ${MONTHS[m]}</h3>${best.length ? best.map(x => `<div class="meal" data-act="go" data-to="#receta/${x.r.id}"><div class="em">${x.r.emoji}</div><div class="grow t">${esc(x.r.name)}</div></div>`).join('') : '<p class="sub small">Ninguna receta lo cumple al 100 % este mes.</p>'}</div><p class="tiny">Calendario orientativo para España peninsular. El generador de menús prefiere las recetas de temporada, y la fruta de la lista se reparte entre la de cada mes.</p></div>`;
}
function viewAjustes() {
  const st = cfg(); const cloud = store.mode === 'cloud';
  const sw = (k, label, checked) => `<label class="row between" style="padding:8px 0;border-top:1px solid var(--line)"><span>${label}</span><input type="checkbox" data-chg="alert-pref" data-k="${k}" ${checked ? 'checked' : ''}></label>`;
  return top('Ajustes', true, syncPill()) + `<div class="page">${errorHelp(store.status.error)}
  <div class="card"><h2>👨‍👩‍👦 Familia y sincronización</h2>${cloud ? `<p class="small sub">Código de la familia (el otro móvil lo necesita para unirse):</p><div class="code" style="font-size:20px">${esc(dev.fam)}</div><div class="grid2" style="margin-top:8px"><button class="btn sec" data-act="copy-code">Copiar</button><button class="btn sec" data-act="share-code">Compartir</button></div><button class="btn ghost block" style="margin-top:8px" data-act="change-code">Cambiar el código (si se ha compartido por error)</button>` : `<p class="small sub">Modo <b>solo este móvil</b>: los datos no se sincronizan.</p>`}<button class="btn ghost block" style="margin-top:8px" data-act="leave-family">Salir de la familia en este móvil</button></div>
  <div class="card"><h2>🙋 Este móvil</h2><div class="grid2"><button class="btn ${dev.who === 'a' ? '' : 'sec'}" data-act="set-who" data-v="a">Soy ${esc(st.a.name)}</button><button class="btn ${dev.who === 'b' ? '' : 'sec'}" data-act="set-who" data-v="b">Soy ${esc(st.b.name)}</button></div></div>
  <div class="card"><h2>🧾 Nombres y raciones</h2><label class="fld">Adulto 1</label><input data-chg="name" data-k="a" value="${esc(st.a.name)}"><label class="fld">Adulto 2</label><input data-chg="name" data-k="b" value="${esc(st.b.name)}"><label class="fld">Peque</label><input data-chg="name" data-k="kid" value="${esc(st.kid.name)}">
  <div class="grid2"><div><label class="fld">kcal/día del peque</label><input type="number" inputmode="numeric" data-chg="num" data-path="kid.kcal" value="${st.kid.kcal}"></div><div><label class="fld">kcal/día ${esc(st.a.name)}</label><input type="number" inputmode="numeric" data-chg="num" data-path="a.kcal" value="${st.a.kcal}"></div><div><label class="fld">kcal/día ${esc(st.b.name)}</label><input type="number" inputmode="numeric" data-chg="num" data-path="b.kcal" value="${st.b.kcal}"></div><div><label class="fld">Ración ${esc(st.a.name)} (×)</label><input type="number" step="0.1" inputmode="decimal" data-chg="num" data-path="a.f" value="${st.a.f}"></div><div><label class="fld">Ración ${esc(st.b.name)} (×)</label><input type="number" step="0.1" inputmode="decimal" data-chg="num" data-path="b.f" value="${st.b.f}"></div></div><p class="tiny">Las kcal son una referencia orientativa para calcular porcentajes; no sustituyen el criterio del pediatra o de un dietista. La ración 1,0 equivale a una porción estándar de adulto.</p></div>
  <div class="card"><h2>🍽 Menú</h2><label class="row between" style="padding:6px 0"><span>Aprovechar sobras de la cena para la comida del día siguiente<br><span class="tiny">Se aplica al generar un menú nuevo</span></span><input type="checkbox" data-chg="bool" data-path="leftovers" ${st.leftovers ? 'checked' : ''}></label><label class="row between" style="padding:6px 0;border-top:1px solid var(--line)"><span>Incluir aceite, harina y básicos en la lista<br><span class="tiny">Si no, se asume que siempre hay en casa</span></span><input type="checkbox" data-chg="bool" data-path="includeStaples" ${st.includeStaples ? 'checked' : ''}></label></div>
  <div class="card"><h2>🔔 Avisos en este móvil</h2><p class="tiny">Aparecen dentro de la app, en «Hoy». No hay notificaciones push.</p>${sw('all', 'Mostrar avisos', dev.alerts.all)}${sw('descongelar', '🧊 Sacar táper del congelador', dev.alerts.descongelar)}${sw('remojo', '💧 Poner legumbres en remojo', dev.alerts.remojo)}${sw('batch', '👩‍🍳 Batch cooking', dev.alerts.batch)}${sw('compra', '🛒 Compra pendiente', dev.alerts.compra)}</div>
  <div class="card"><h2>ℹ️ Aplicación</h2><div class="kv"><span>Versión</span><b>${APP_VERSION}</b></div><div class="kv"><span>Datos</span><b>${cloud ? 'Nube (Firebase)' : 'Solo este móvil'}</b></div><button class="btn sec block" style="margin-top:8px" data-act="update-app">Buscar actualización y recargar</button><p class="tiny">Información nutricional estimada con tablas de composición y raciones estándar. Orientativa; no sustituye el consejo médico o de un dietista.</p></div></div>`;
}
// ───────────── ventanas emergentes ─────────────
const sheet = inner => `<div class="modal" data-act="modal-bg"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div></div>`;
function modalMeal(m) {
  const plan = activePlan(); const day = plan?.days?.[m.date]; const mm = day?.meals?.[m.slot]; const r = mm && RECIPES_BY_ID[mm.r]; if (!r) return '';
  const kid = m.slot[0] === 'k'; const st = cfg(); const n = E.recipeNutr(r, kid ? 'kid' : 'a', st); const rt = rating(r.id); const myRt = S.ratings[r.id]?.[who()] || 0;
  return sheet(`<div class="hero"><div class="em">${r.emoji}</div><div class="grow"><h2 style="margin:0">${esc(r.name)}</h2><div class="small sub">${esc(longDate(m.date))} · ${kid ? '👶 ' + esc(st.kid.name) : '🧑 Adultos'} · ${E.SLOT_NAMES[m.slot]}</div></div></div><div style="display:flex;gap:4px;flex-wrap:wrap;margin:10px 0">${recipeChips(r)}<span class="chip">${Math.round(n.k)} kcal</span>${mm.locked ? '<span class="chip">🔒 fijada</span>' : ''}</div>
  ${m.slot === 'al' && mm.src === 'batch' ? `<p class="small">🥡 Cocinado en el batch del ${esc(longDate(mm.batch))}${E.frozenLunch(m.date, r) ? ' y congelado; sácalo a la nevera la noche anterior.' : ', se guarda en la nevera.'}</p>` : ''}${m.slot === 'al' && mm.src === 'sobras' ? '<p class="small">♻️ Son las sobras de la cena anterior (se cocina ración extra).</p>' : ''}
  <div class="grid2"><button class="btn" data-act="go" data-to="#receta/${r.id}">📖 Ver receta</button><button class="btn sec" data-act="swap-open" data-mode="${m.slot === 'ad' ? 'adultos' : 'todos'}">🔄 Cambiar${m.slot === 'ad' ? ' (solo adultos)' : m.slot === 'kd' ? ' (para todos)' : ''}</button>${m.slot === 'kd' ? '<button class="btn sec" data-act="swap-open" data-mode="solo">🔄 Cambiar solo al peque</button>' : ''}${mm.locked ? '<button class="btn ghost" data-act="unlock">🔓 Soltar (permitir cambios)</button>' : ''}</div>
  <p class="small" style="margin-top:12px">${kid ? '👶 ¿Le gusta?' : '🧑 Tu nota'}</p>${kid ? `<div class="faces">${[[1, '😖'], [2, '😐'], [3, '😋']].map(([v, f]) => `<button type="button" class="${rt.kid === v ? 'on' : ''}" data-act="rate-kid" data-rid="${r.id}" data-v="${v}">${f}</button>`).join('')}</div>` : stars(myRt, 'rate-ad')}<button class="btn ghost block" style="margin-top:14px" data-act="close-modal">Cerrar</button>`);
}
function modalSwap(m) {
  const plan = activePlan(); const day = plan?.days?.[m.date]; if (!day) return ''; const q = norm(ui.swapQ);
  let list = E.suggest(plan, S.menus, S.ratings, m.date, m.slot, cfg()); if (q) list = list.filter(x => norm(x.r.name).includes(q) || x.r.ings.some(([id]) => norm(FOODS[id]?.name).includes(q)));
  const cur = day.meals[m.slot]?.r; list = list.filter(x => x.r.id !== cur).slice(0, q ? 40 : 14);
  return sheet(`<h2>Elegir otra opción</h2><p class="small sub">${esc(longDate(m.date))} · ${E.SLOT_NAMES[m.slot]} · ${m.mode === 'adultos' ? 'solo adultos' : m.mode === 'solo' ? 'solo el peque' : 'para todos (misma base)'}. Ordenadas por lo bien que encajan con el cole y con los objetivos de la semana.</p><input id="swapq" data-live="1" placeholder="Buscar receta o ingrediente…" value="${esc(ui.swapQ)}" autocomplete="off" style="margin-bottom:8px">
  ${list.map(x => `<div class="meal" role="button" tabindex="0" data-act="swap-pick" data-rid="${x.r.id}"><div class="em">${x.r.emoji}</div><div class="grow"><div class="t">${esc(x.r.name)}</div><div class="small" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px">${recipeChips(x.r)}${x.why.slice(0, 2).map(w => `<span class="chip g">${esc(w)}</span>`).join('')}</div></div></div>`).join('') || '<div class="empty">Sin resultados</div>'}<button class="btn ghost block" style="margin-top:10px" data-act="close-modal">Cancelar</button>`);
}
function modalDay(m) {
  const plan = activePlan(); const day = plan?.days?.[m.date]; if (!day) return ''; const wk = dow(m.date) <= 5; const sd = E.schoolDay(S.menus, m.date);
  return sheet(`<h2>${esc(longDate(m.date))}</h2>${wk ? `<label class="row between" style="padding:10px 0;border-top:1px solid var(--line)"><span>Sin cole (festivo o vacaciones)<br><span class="tiny">El peque comerá en casa; se recalcula este día</span></span><input type="checkbox" data-chg="day-closed" data-date="${m.date}" ${sd?.kind === 'closed' ? 'checked' : ''}></label>` : ''}<label class="row between" style="padding:10px 0;border-top:1px solid var(--line)"><span>Los adultos comen en casa<br><span class="tiny">Sin táper: comen la misma comida que el peque</span></span><input type="checkbox" data-chg="day-home" data-date="${m.date}" ${day.adultsHome ? 'checked' : ''}></label><p class="tiny">Solo se recalculan las comidas de este día; el resto del menú se mantiene.</p><button class="btn ghost block" data-act="close-modal">Cerrar</button>`);
}
function viewModal() { const m = ui.modal; if (!m) return ''; return m.type === 'meal' ? modalMeal(m) : m.type === 'swap' ? modalSwap(m) : m.type === 'day' ? modalDay(m) : ''; }

// ───────────── render ─────────────
let pendingRender = false, loaded = new Set(), ready = false;
const put = (coll, id, data, merge = true) => { S[coll] = S[coll] || {}; S[coll][id] = merge ? deepMergeLocal(S[coll][id], data) : data; return set(coll, id, data, { merge }); };
function deepMergeLocal(a, b) { if (b === null || typeof b !== 'object' || Array.isArray(b)) return b; const o = (a && typeof a === 'object' && !Array.isArray(a)) ? { ...a } : {}; for (const k of Object.keys(b)) o[k] = deepMergeLocal(o[k], b[k]); return o; }
function navTab(name) { return { hoy: 'hoy', menu: 'menu', compra: 'compra', cocina: 'cocina', receta: 'cocina', batch: 'cocina', cocinar: 'cocina' }[name] || 'mas'; }
function nav(name) {
  const tabs = [['hoy', '🏠', 'Hoy'], ['menu', '📅', 'Menú'], ['compra', '🛒', 'Compra'], ['cocina', '👩‍🍳', 'Cocina'], ['mas', '⋯', 'Más']]; const cur = navTab(name);
  const al = ready && dev.alerts.all ? alertsList().length : 0; const pend = Object.values(S.shopping).filter(i => !i.checked).length;
  return `<nav class="nav"><div class="in">${tabs.map(([k, e, l]) => `<a href="#${k}" class="${cur === k ? 'on' : ''}"><b>${e}</b>${l}${k === 'hoy' && al ? `<span class="dot">${al}</span>` : ''}${k === 'compra' && pend ? `<span class="dot" style="background:var(--green)">${pend > 99 ? '99+' : pend}</span>` : ''}</a>`).join('')}</div></nav>`;
}
function body() {
  const r = route();
  if (ui.fatal) return `<div class="page"><div class="card empty"><div class="em">⚠️</div><h2>No se pudo iniciar</h2><p class="sub">${esc(ui.fatal)}</p><button class="btn" data-act="retry">Reintentar</button> <button class="btn ghost" data-act="leave-family">Cambiar de familia</button></div></div>`;
  if (!dev.fam) return viewBienvenida(); if (!dev.setupDone) return viewSetup();
  if (!ready) return `<div class="boot"><div class="boot-logo">🥗</div><p>Sincronizando…</p></div>`;
  switch (r.name) {
    case 'menu': return r.arg === 'nuevo' ? viewNuevoMenu() : viewMenu();
    case 'compra': return viewCompra(); case 'cocina': return viewCocina(r.arg); case 'receta': return viewReceta(r.arg); case 'cocinar': return viewCook(r.arg);
    case 'batch': return viewBatch(r.arg); case 'mas': return viewMas(); case 'escuela': return viewEscuela(r.arg); case 'despensa': return viewDespensa();
    case 'precios': return viewPrecios(); case 'temporada': return viewTemporada(); case 'ajustes': return viewAjustes(); default: return viewHoy();
  }
}
function timerBar() { if (!ui.timer) return ''; return `<div class="sync" style="position:fixed;top:calc(8px + env(safe-area-inset-top));right:10px;z-index:70;font-weight:700;background:var(--card);box-shadow:var(--shadow);font-size:14px">⏲ <span id="tmr">${fmtT(ui.timer.end - Date.now())}</span> <button data-act="timer-stop" style="border:0;background:none;color:inherit;font-size:16px" aria-label="Parar temporizador">✕</button></div>`; }
const fmtT = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function render(force) {
  const a = document.activeElement;
  if (!force && a && a.matches?.('input:not([type=checkbox]):not([type=file]),textarea') && a.dataset.dirty && !a.dataset.live) { pendingRender = true; return; }
  pendingRender = false; const r = route(); const keep = a && a.id && $app.contains(a) ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null; const scroll = window.scrollY;
  const full = body(); const cookMode = r.name === 'cocinar' && dev.fam && ready;
  $app.innerHTML = full + (dev.fam && dev.setupDone && !cookMode && !ui.fatal ? nav(r.name) : '') + viewModal() + timerBar();
  if (keep) { const el = document.getElementById(keep.id); if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch {} } }
  window.scrollTo(0, scroll); wakeLock(cookMode);
}
let wl = null; async function wakeLock(on) { try { if (on && !wl && 'wakeLock' in navigator) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } else if (!on && wl) { await wl.release(); wl = null; } } catch {} }
document.addEventListener('focusout', () => { if (pendingRender) setTimeout(() => render(), 80); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(); });
let tmrInt = null;
function beep() { try { const c = new (window.AudioContext || window.webkitAudioContext)(); [0, .3, .6].forEach(t => { const o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = .15; o.start(c.currentTime + t); o.stop(c.currentTime + t + .18); }); } catch {} }
function startTimer(min) { ui.timer = { end: Date.now() + min * 60000, min }; clearInterval(tmrInt); tmrInt = setInterval(() => { if (!ui.timer) return clearInterval(tmrInt); const left = ui.timer.end - Date.now(); if (left <= 0) { ui.timer = null; clearInterval(tmrInt); beep(); navigator.vibrate?.([300, 150, 300]); toast('⏰ ¡Tiempo!'); schedule(); } else { document.querySelectorAll('#tmr').forEach(e => e.textContent = fmtT(left)); const o = document.getElementById('timerOut'); if (o) o.textContent = fmtT(left); } }, 500); schedule(); }

// ───────────── eventos ─────────────
async function startData() {
  ready = false; loaded = new Set(); attach(dev.fam);
  COLLS.forEach(c => watch(c, data => { S[c] = data; loaded.add(c); if (!ready && loaded.size >= COLLS.length) { ready = true; } schedule(); }));
  setTimeout(() => { if (!ready) { ready = true; schedule(); } }, 5000);
}
let cloudReady = false; async function ensureCloud() { if (cloudReady) return; if (!firebaseConfig) throw new Error('Falta rellenar firebase-config.js'); await initCloud(firebaseConfig); cloudReady = true; }
const explain = e => { const c = e?.code || ''; const m = { 'auth/operation-not-allowed': 'Activa el inicio de sesión «Anónimo» en Firebase (Authentication → Sign-in method).', 'auth/admin-restricted-operation': 'Activa el inicio de sesión «Anónimo» en Firebase (Authentication → Sign-in method).', 'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'La apiKey de firebase-config.js no es válida.', 'auth/network-request-failed': 'No hay conexión. La primera vez hace falta Internet.' }; return m[c] || `${c ? c + ': ' : ''}${e?.message || e}`; };
async function createFamily() {
  try { await ensureCloud(); const code = newFamilyCode(); dev.fam = code; dev.mode = 'cloud'; dev.setupDone = false; saveDev(); ui.bootError = null; await startData(); set('settings', 'family', { createdAt: Date.now(), kid: { name: 'Peque' }, a: { name: 'Adulto 1' }, b: { name: 'Adulto 2' } }); ready = true; schedule(); }
  catch (e) { console.error(e); ui.bootError = 'No se pudo crear la familia. ' + explain(e); dev.fam = null; schedule(); }
}
async function joinFamily() {
  const code = cleanCode(ui.joinCode); if (code.length !== 19) { ui.joinError = 'El código tiene 16 letras o números (formato XXXX-XXXX-XXXX-XXXX).'; return schedule(); }
  try { await ensureCloud(); if (!(await familyExists(code))) { ui.joinError = 'No existe ninguna familia con ese código. Revísalo (sin confundir 0/O ni 1/I: el código no usa 0, 1, I ni O).'; return schedule(); }
    ui.joinError = ''; dev.fam = code; dev.mode = 'cloud'; dev.setupDone = false; saveDev(); await startData(); schedule(); }
  catch (e) { console.error(e); ui.joinError = 'No se pudo comprobar el código. ' + explain(e); schedule(); }
}
async function localFamily() { dev.fam = 'LOCAL'; dev.mode = 'local'; store.mode = 'local'; dev.setupDone = false; saveDev(); await startData(); if (!S.settings.family) set('settings', 'family', { createdAt: Date.now(), kid: { name: 'Peque' }, a: { name: 'Adulto 1' }, b: { name: 'Adulto 2' } }); schedule(); }
const setMenuDay = (date, patch) => put('menus', date.slice(0, 7), { month: date.slice(0, 7), days: { [date]: patch } });

async function act(name, d, el, ev) {
  const plan = activePlan();
  switch (name) {
    case 'go': return go(d.to);
    case 'back': return history.length > 1 ? history.back() : go('#hoy');
    case 'create-family': return createFamily(); case 'join-family': return joinFamily(); case 'local-family': return localFamily(); case 'retry': ui.fatal = null; return boot();
    case 'set-who': dev.who = d.v; saveDev(); return schedule();
    case 'finish-setup': dev.setupDone = true; saveDev(); go('#hoy'); return schedule();
    case 'copy-code': await copyText(dev.fam); return toast('Código copiado');
    case 'share-code': { const t = `Código de familia de Menú Familiar: ${dev.fam}`; try { if (navigator.share) await navigator.share({ text: t }); else { await copyText(t); toast('Copiado'); } } catch {} return; }
    case 'change-code': { if (!confirm('Se creará un código nuevo y los datos pasarán a él. El otro móvil dejará de ver los cambios hasta que introduzca el código nuevo. ¿Continuar?')) return; try { const nc = newFamilyCode(); await migrateTo(nc); dev.fam = nc; saveDev(); await startData(); toast('Código nuevo: ' + nc); } catch (e) { toast('No se pudo cambiar: ' + explain(e)); } return; }
    case 'leave-family': if (confirm('Este móvil dejará de estar vinculado a la familia (los datos siguen en la nube). ¿Continuar?')) { localStorage.removeItem(DEV_KEY); location.hash = ''; location.reload(); } return;
    case 'update-app': { toast('Buscando actualización…'); try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {} setTimeout(() => location.reload(), 600); return; }
    case 'dismiss': dev.dismissed[d.id] = 1; { const k = Object.keys(dev.dismissed); if (k.length > 200) k.slice(0, 100).forEach(x => delete dev.dismissed[x]); } saveDev(); return schedule();
    case 'hoy-prev': ui.hoyDate = addDays(ui.hoyDate || today(), -1); return schedule(); case 'hoy-next': ui.hoyDate = addDays(ui.hoyDate || today(), 1); return schedule(); case 'hoy-today': ui.hoyDate = null; return schedule();
    // menú
    case 'meal': ui.modal = { type: 'meal', date: d.date, slot: d.slot }; return schedule();
    case 'day': ui.modal = { type: 'day', date: d.date }; return schedule();
    case 'close-modal': ui.modal = null; return schedule();
    case 'modal-bg': if (ev.target === el) { ui.modal = null; schedule(); } return;
    case 'swap-open': ui.modal = { type: 'swap', date: ui.modal.date, slot: ui.modal.slot, mode: d.mode }; ui.swapQ = ''; return schedule();
    case 'swap-pick': { const m = ui.modal; ui.modal = null; const np = E.changeMeal(plan, m.date, m.slot, d.rid, m.mode === 'solo' ? 'solo' : 'todos'); return applyPlanChange(np, 'Cambiado y fijado 🔒'); }
    case 'unlock': { const m = ui.modal; const np = clone(plan); delete np.days[m.date].meals[m.slot].locked; ui.modal = null; return applyPlanChange(np, 'Comida liberada'); }
    case 'plan-prev': case 'plan-next': { const ids = planIds(); const i = ids.indexOf(plan.id) + (name === 'plan-next' ? 1 : -1); if (ids[i]) { ui.planId = ids[i]; schedule(); } return; }
    case 'plan-regen': return regenerate(plan);
    case 'plan-delete': if (confirm('¿Borrar este menú y sus artículos pendientes de la lista?')) { for (const [id, x] of Object.entries(S.shopping)) if (x.src === 'menu' && x.planId === plan.id && !x.checked) remove('shopping', id); remove('plans', plan.id); delete S.plans[plan.id]; ui.planId = null; toast('Menú borrado'); schedule(); } return;
    case 'create-plan': { const start = ui.newStart || nextSunday(); if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return toast('Elige una fecha válida'); const prev = S.plans[start]; const np = E.buildPlan({ start, n: 14, menus: S.menus, ratings: S.ratings, settings: cfg(), prev, variation: prev?.seed || 0 }); ui.planId = start; ui.newStart = null; savePlan(np); S.plans[start] = np; const w = syncShopping(np); go('#menu'); toast(`Menú creado · ${w || 0} artículos en la lista`); return schedule(); }
    // rating
    case 'rate-kid': setRating(d.rid, { kid: +d.v }); return toast('Anotado 👍');
    case 'rate-ad': { const rid = ui.modal?.type === 'meal' ? plan.days[ui.modal.date].meals[ui.modal.slot].r : route().arg; setRating(rid, { [who()]: +d.v }); return toast('Anotado ★'); }
    // compra
    case 'shop-sync': if (!plan) return toast('Primero crea un menú'); { const w = syncShopping(plan); return toast(w ? `Lista actualizada (${w} cambios)` : 'La lista ya estaba al día'); }
    case 'shop-del': return void remove('shopping', d.id);
    case 'shop-clear': { const ids = Object.entries(S.shopping).filter(([, x]) => x.checked).map(([id]) => id); if (!ids.length) return toast('No hay artículos marcados'); if (confirm(`¿Quitar ${ids.length} artículos comprados?`)) ids.forEach(id => remove('shopping', id)); return; }
    case 'shop-pantry': { const items = Object.values(S.shopping).filter(x => x.checked && x.src === 'menu' && x.foodId); let n = 0; for (const x of items) { const sur = Math.round((x.packs || 0) * (x.packG || 0) - (x.buyG || 0)); if (sur >= 20) { const p = S.plans[x.planId]; put('pantry', x.foodId, { g: sur, afterEnd: p ? planEnd(p) : null }, false); n++; } } return toast(n ? `${n} sobrantes guardados en la despensa (se usarán en el menú siguiente)` : 'Marca primero lo que ya has comprado'); }
    case 'shop-share': { const t = shoppingText(); try { if (navigator.share) await navigator.share({ text: t }); else { await copyText(t); toast('Lista copiada al portapapeles'); } } catch {} return; }
    case 'shop-recipe': return addRecipeToShopping(RECIPES_BY_ID[d.rid]);
    // cocina
    case 'rf': ui.rf = d.v; return schedule();
    case 'portion': ui.portions[d.k] = Math.max(0, Math.min(10, ui.portions[d.k] + +d.d)); return schedule();
    case 'cook': ui.cook = { i: 0 }; return go('#cocinar/' + d.rid);
    case 'cook-next': ui.cook = ui.cook || { i: 0 }; ui.cook.i++; return schedule(); case 'cook-prev': ui.cook = ui.cook || { i: 0 }; ui.cook.i = Math.max(0, ui.cook.i - 1); return schedule();
    case 'cook-exit': go('#receta/' + d.rid); return;
    case 'timer': return startTimer(+d.min); case 'timer-stop': ui.timer = null; clearInterval(tmrInt); return schedule();
    // escuela
    case 'school-parse': { const month = ui.escMonth; const r = parseMenuText(ui.menuText, month); const n = Object.keys(r.days).length; if (!n) return toast(r.warnings[0] || 'No se ha reconocido ningún día'); put('menus', month, { month, days: r.days }); ui.ocr = null; return toast(`${n} días cargados. Revisa los marcados con ⚠`); }
    case 'school-clear-text': ui.menuText = ''; ui.ocr = null; return schedule();
    case 'school-example': { const m = ui.escMonth; ui.menuText = `1: Lentejas con verduras / Merluza a la plancha / Fruta\n2: Macarrones con tomate / Pollo asado con patatas / Yogur\n3: Crema de calabacín / Tortilla de patata / Pera\n4: FESTIVO\n5: Arroz con tomate / Pescado al horno / Fruta`.replace(/^(\d+)/gm, x => `${x}`); toast('Ejemplo cargado: cada día en una línea. Sustitúyelo por tu menú.'); return schedule(); }
    case 'school-recalc': { if (!plan) return; const np = E.buildPlan({ start: plan.start, n: plan.n, menus: S.menus, ratings: S.ratings, settings: cfg(), prev: plan, variation: plan.seed || 0 }); return applyPlanChange(np, 'Menú recalculado con el menú del cole (lo fijado 🔒 se mantiene)'); }
    case 'pantry-del': return void remove('pantry', d.id); case 'price-reset': return void remove('prices', d.id);
    case 'season-m': ui.seasonMonth = +d.v; return schedule();
  }
}
$app.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; if (el.dataset.act !== 'modal-bg' && el.classList.contains('modal')) return; if (el.tagName === 'A' && el.getAttribute('href')?.startsWith('#') && !el.dataset.act) return; act(el.dataset.act, el.dataset, el, e); if (el.tagName === 'A' && el.dataset.act === 'hoy-today') e.preventDefault(); });
$app.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button]')) { e.preventDefault(); e.target.click(); } });
$app.addEventListener('input', e => { const el = e.target; el.dataset.dirty = '1'; if (el.id === 'rq') { ui.rq = el.value; schedule(); } else if (el.id === 'swapq') { ui.swapQ = el.value; schedule(); } else if (el.id === 'menuText') ui.menuText = el.value; else if (el.id === 'joinCode') ui.joinCode = el.value; });
$app.addEventListener('change', async e => {
  const el = e.target; const t = el.dataset.chg; const plan = activePlan();
  if (el.id === 'menuFile' && el.files[0]) { const f = el.files[0]; el.value = ''; return runOCR(f); }
  if (el.id === 'newStart') { ui.newStart = el.value; return schedule(); }
  if (!t) return;
  switch (t) {
    case 'name': put('settings', 'family', { [el.dataset.k]: { name: el.value.trim() || ({ a: 'Adulto 1', b: 'Adulto 2', kid: 'Peque' })[el.dataset.k] } }); break;
    case 'num': { const [a, b] = el.dataset.path.split('.'); let v = Number(String(el.value).replace(',', '.')); if (!isFinite(v)) return schedule(); v = b === 'f' ? Math.min(3, Math.max(.3, v)) : Math.min(6000, Math.max(300, Math.round(v))); put('settings', 'family', { [a]: { [b]: v } }); break; }
    case 'bool': put('settings', 'family', { [el.dataset.path]: el.checked }); break;
    case 'alert-pref': dev.alerts[el.dataset.k] = el.checked; saveDev(); schedule(); break;
    case 'shop-check': put('shopping', el.dataset.id, { checked: el.checked, doneBy: dev.who }); break;
    case 'school-kind': setMenuDay(el.dataset.date, { kind: el.value }); break;
    case 'school': setMenuDay(el.dataset.date, { kind: 'school', [el.dataset.field]: el.value.trim() }); break;
    case 'pantry-g': put('pantry', el.dataset.id, { g: Math.max(0, Number(el.value) || 0), afterEnd: null }); break;
    case 'price': { const v = Number(String(el.value).replace(',', '.')); if (isFinite(v) && v >= 0) put('prices', el.dataset.id, { price: Math.round(v * 100) / 100 }); break; }
    case 'day-closed': { setMenuDay(el.dataset.date, { kind: el.checked ? 'closed' : 'school' }); ui.modal = null; applyPlanChange(rebuildAround(plan, [el.dataset.date]), el.checked ? 'Día sin cole: el peque comerá en casa' : 'Día con cole'); break; }
    case 'day-home': { ui.modal = null; applyPlanChange(rebuildAround(plan, [el.dataset.date], { [el.dataset.date]: el.checked }), el.checked ? 'Los adultos comen en casa ese día' : 'Los adultos llevan táper ese día'); break; }
  }
});
$app.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.dataset.form;
  if (f === 'add') { const n = document.getElementById('addName'), q = document.getElementById('addQty'); if (!n.value.trim()) return; addManualItem(n.value, q.value.trim()); n.value = ''; q.value = ''; delete n.dataset.dirty; delete q.dataset.dirty; render(true); document.getElementById('addName')?.focus(); }
  if (f === 'pantry') { const n = document.getElementById('pName'), g = document.getElementById('pG'); const food = FOODS_LIST.find(x => !x.school && norm(x.name) === norm(n.value.trim())); if (!food) return toast('Elige un alimento de la lista'); const add = Math.max(0, Number(g.value) || 0); if (!add) return toast('Indica los gramos'); put('pantry', food.id, { g: (S.pantry[food.id]?.g || 0) + add, afterEnd: null }); n.value = ''; g.value = ''; delete n.dataset.dirty; delete g.dataset.dirty; render(true); }
});
window.addEventListener('hashchange', () => { ui.modal = null; window.scrollTo(0, 0); schedule(); });

// ───────────── arranque ─────────────
let statusSig = ''; store.onStatus(st => { const sig = [store.mode, st.online, st.pending, st.error].join('|'); if (sig !== statusSig) { statusSig = sig; schedule(); } });
async function boot() {
  try {
    if (!dev.fam) { ready = true; return render(true); }
    if (dev.mode === 'cloud') await ensureCloud(); else store.mode = 'local';
    await startData(); render(true);
  } catch (e) { console.error(e); ui.fatal = explain(e); ready = true; render(true); }
}
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Nueva versión instalada', 'Recargar', () => location.reload()); });
}
window.__mf = { S, ui, dev, store, act, render, boot };
boot();
