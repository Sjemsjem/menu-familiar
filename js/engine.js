// Motor: nutrición, generación del menú de 14 días, sugerencias, lista de la compra, costes y avisos.
import { FOODS, inSeason, isSeasonal, seasonalFruits } from './foods.js';
import { RECIPES, RECIPES_BY_ID } from './recipes.js';
import { resolveDish } from './dishes.js';
import { addDays, dow, diffDays, monthOf, weekKey, rng, hashStr, clone } from './util.js';

export const DEFAULT_SETTINGS = {
  kid: { name: 'Peque', kcal: 1100 },
  a: { name: 'Adulto 1', kcal: 2200, f: 1 },
  b: { name: 'Adulto 2', kcal: 2200, f: 1 },
  leftovers: true, includeStaples: false,
};
// Referencias DIARIAS orientativas (no sustituyen el criterio del pediatra o de un dietista)
export const REFS = {
  kid: { k: 1100, p: 13, fib: 10, fe: 7, ca: 450 },
  adult: { k: 2200, p: 55, fib: 25, fe: 11, ca: 950 },
};
export const TARGETS = { pescado: { min: 3 }, legumbre: { min: 2 }, huevo: { max: 4 }, carne: { max: 4 }, red: { max: 2 }, ultra: { max: 1 } };
export const SLOT_NAMES = { kl: 'Comida', kd: 'Cena', al: 'Comida', ad: 'Cena' };
const ZERO = () => ({ k: 0, p: 0, f: 0, c: 0, fib: 0, fe: 0, ca: 0 });
export const settingsOf = s => ({ ...DEFAULT_SETTINGS, ...(s || {}), kid: { ...DEFAULT_SETTINGS.kid, ...(s?.kid) }, a: { ...DEFAULT_SETTINGS.a, ...(s?.a) }, b: { ...DEFAULT_SETTINGS.b, ...(s?.b) } });

// ---------- Nutrición ----------
export function nutrOfIngs(ings) {
  const t = ZERO();
  for (const [id, g] of ings) { const f = FOODS[id]; if (!f) continue; const k = g / 100; for (const n of Object.keys(t)) t[n] += f.per100[n] * k; }
  return t;
}
export const addN = (a, b) => { const o = { ...a }; for (const k of Object.keys(ZERO())) o[k] = (a[k] || 0) + (b[k] || 0); return o; };
const DESSERT = { kid: 100, adult: 130 };
// Ingredientes de UNA persona para una receta
export function recipeIngsFor(r, who, S, withDessert = true) {
  const kid = who === 'kid'; const f = kid ? (r.kid ?? .5) : (S?.[who]?.f ?? 1);
  const out = r.ings.map(([id, g]) => [id, g * f]);
  if (!kid && r.add) for (const [id, g] of r.add.i) out.push([id, g * f]);
  if (withDessert) out.push(['fruta', kid ? DESSERT.kid : DESSERT.adult * f]);
  return out;
}
export const recipeNutr = (r, who, S, dessert = true) => nutrOfIngs(recipeIngsFor(r, who, S, dessert));
export const vegGrams = r => r.ings.reduce((s, [id, g]) => s + (FOODS[id]?.grp === 'verdura' ? g : 0), 0);
export function schoolDay(menus, date) { return menus?.[date.slice(0, 7)]?.days?.[date] || null; }
export function schoolLunch(day) {
  if (!day || day.kind !== 'school') return null;
  const d1 = resolveDish(day.first, day.firstT, '1'), d2 = resolveDish(day.second, day.secondT, '2'), dp = resolveDish(day.dessert, day.dessertT, 'P');
  const dishes = [d1, d2, dp].filter(d => d.text);
  const ings = dishes.flatMap(d => d.ings);
  const mains = new Set([d1.main, d2.main].filter(Boolean));
  return { dishes, d1, d2, dp, ings, mains, carb: d1.carb || d2.carb || null, veg: dishes.some(d => d.veg), red: dishes.some(d => d.red), ultra: dishes.filter(d => d.ultra).length, unknown: dishes.filter(d => !d.matched).length, nutr: nutrOfIngs(ings) };
}
export const pct = (v, ref) => ref ? Math.round(100 * v / ref) : 0;

// ---------- Contexto de puntuación ----------
const emptyTally = () => ({ pescado: 0, legumbre: 0, huevo: 0, carne: 0, red: 0, ultra: 0, meals: 0 });
function tallyAddRecipe(t, r) { t.meals++; if (r.main === 'pescado') t.pescado++; else if (r.main === 'legumbre') t.legumbre++; else if (r.main === 'huevo') t.huevo++; else if (r.main === 'carne') t.carne++; if (r.red) t.red++; }
function tallyAddSchool(t, sl) { t.meals++; for (const m of sl.mains) { if (m === 'pescado') t.pescado++; else if (m === 'legumbre') t.legumbre++; else if (m === 'huevo') t.huevo++; else if (m === 'carne') t.carne++; } if (sl.red) t.red++; t.ultra += sl.ultra; }
export function weeklyTallies(plan, menus, skip) {
  const out = {};
  for (const [date, day] of Object.entries(plan.days)) {
    const wk = weekKey(date); const t = out[wk] || (out[wk] = emptyTally());
    const sl = schoolLunch(schoolDay(menus, date)); if (sl) tallyAddSchool(t, sl);
    for (const slot of ['kl', 'kd']) { const m = day.meals[slot]; if (!m || (skip && skip.date === date && skip.slot === slot)) continue; const r = RECIPES_BY_ID[m.r]; if (r) tallyAddRecipe(t, r); }
  }
  return out;
}
function seasonScore(r, month) { const s = r.ings.filter(([id]) => isSeasonal(id)); if (!s.length) return 0; return s.reduce((a, [id]) => a + (inSeason(id, month) ? 1 : -1.5), 0) / s.length; }
export function ratingOf(ratings, id) { const x = ratings?.[id]; if (!x) return { kid: 0, adults: 0 }; const ad = [x.a, x.b].filter(Boolean); return { kid: x.kid || 0, adults: ad.length ? ad.reduce((s, v) => s + v, 0) / ad.length : 0 }; }
// Puntúa una receta como comida/cena del niño. Devuelve {s, why[]}
export function scoreKid(r, c) {
  let s = 0; const why = [];
  const last = c.used.get(r.id);
  if (last != null) { const gap = Math.abs(c.dayIdx - last); if (gap < 3) { s -= 100; why.push('repetida hace muy poco'); } else if (gap < 7) { s -= 40; why.push('repetida esta quincena'); } else if (gap < 14) s -= 15; }
  if (c.sameDay?.has(r.id)) s -= 120;
  if (c.schoolMains?.has(r.main)) { s -= 35; why.push('mismo grupo que la comida del cole'); } else if (c.schoolMains?.size && c.slotKind === 'D') { s += 6; why.push('complementa al cole'); }
  if (c.slotKind === 'D' && c.schoolCarb && r.carb === c.schoolCarb && r.carb !== 'patata') { s -= 25; why.push('repite hidrato del cole'); }
  if (c.slotKind === 'D' && c.schoolVeg === false && vegGrams(r) >= 80) { s += 12; why.push('aporta verdura que faltó en el cole'); }
  const t = c.tally || emptyTally();
  if (r.main === 'pescado') { if (t.pescado < 3) { s += 25; why.push(`pescado: ${t.pescado}/3 esta semana`); } else if (t.pescado >= 4) s -= 25; }
  if (r.main === 'legumbre') { if (t.legumbre < 2) { s += 22; why.push(`legumbres: ${t.legumbre}/2 esta semana`); } else s -= 10; }
  if (r.main === 'huevo') { if (t.huevo >= 4) { s -= 30; why.push('ya hay 4 huevos esta semana'); } else if (t.huevo < 3) s += 8; }
  if (r.main === 'carne') { if (t.carne >= 4) { s -= 25 * (t.carne - 3); why.push('mucha carne esta semana'); } if (r.red) { if (t.red >= 2) { s -= 40; why.push('carne roja ya 2 veces'); } else s -= 8; } }
  const rt = ratingOf(c.ratings, r.id);
  if (rt.kid === 1) { s -= 60; why.push('al peque no le gustó'); } else if (rt.kid === 3) { s += 18; why.push('le encanta'); }
  if (rt.adults && rt.adults <= 2) s -= 25; else if (rt.adults >= 4) s += 8;
  const se = seasonScore(r, c.month); s += se * 8; if (se > 0.5) why.push('de temporada');
  s += (c.rand ? c.rand() : 0) * 8;
  return { s, why };
}
export function scoreAdultLunch(r, c) {
  let s = 0; const last = c.used.get(r.id);
  if (last != null) { const gap = Math.abs(c.dayIdx - last); s -= gap < 3 ? 100 : gap < 7 ? 40 : gap < 14 ? 15 : 0; }
  if (c.neighborMains?.has(r.main)) s -= 20;
  const rt = ratingOf(c.ratings, r.id); if (rt.adults && rt.adults <= 2) s -= 30; else if (rt.adults >= 4) s += 8;
  s += seasonScore(r, c.month) * 8; s += (c.rand ? c.rand() : 0) * 8; return { s, why: [] };
}
const kindOK = (r, slotKind) => r.kind.includes(slotKind);
const allowedBatch = (r, offset) => r.freeze || (offset <= 3 && !(r.main === 'pescado' && offset > 2));

// ---------- Generación del plan ----------
export function dayType(date, sd) { const w = dow(date); if (w >= 6) return 'weekend'; if (sd?.kind === 'closed') return 'closed'; return 'school'; }
export function buildPlan({ start, n = 14, menus = {}, ratings = {}, settings, prev = null, variation = 0, adultsHomeOverride = {} }) {
  const S = settingsOf(settings); const seed = hashStr(start + '|' + variation); const rand = rng(seed);
  const dates = Array.from({ length: n }, (_, i) => addDays(start, i));
  const days = {};
  for (const date of dates) {
    const sd = schoolDay(menus, date); const type = dayType(date, sd);
    const old = prev?.start === start ? prev.days?.[date] : null;
    days[date] = { type, adultsHome: adultsHomeOverride[date] ?? old?.adultsHome ?? (type !== 'school' ? type === 'weekend' : false), meals: {} };
    if (old) for (const slot of ['kl', 'kd', 'al', 'ad']) if (old.meals?.[slot]?.locked && RECIPES_BY_ID[old.meals[slot].r]) days[date].meals[slot] = clone(old.meals[slot]);
  }
  const used = new Map(); const tallies = {};
  const tallyOf = date => tallies[weekKey(date)] || (tallies[weekKey(date)] = emptyTally());
  dates.forEach(date => { const sl = schoolLunch(schoolDay(menus, date)); if (sl) tallyAddSchool(tallyOf(date), sl); });
  const reg = (date, i, slot, r, countTally) => { used.set(r.id, i); if (countTally) tallyAddRecipe(tallyOf(date), r); };
  dates.forEach((date, i) => { for (const slot of Object.keys(days[date].meals)) { const r = RECIPES_BY_ID[days[date].meals[slot].r]; reg(date, i, slot, r, slot === 'kl' || slot === 'kd'); } });
  const pick = (pool, ctxBase, fn) => { let best = null; for (const r of pool) { const sc = fn(r, ctxBase); if (!best || sc.s > best.sc.s) best = { r, sc }; } return best?.r; };
  dates.forEach((date, i) => {
    const day = days[date]; const sd = schoolDay(menus, date); const sl = schoolLunch(sd); const month = monthOf(date);
    const base = { month, used, dayIdx: i, ratings, rand, tally: tallyOf(date), schoolMains: sl?.mains, schoolCarb: sl?.carb, schoolVeg: sl ? sl.veg : undefined, sameDay: new Set() };
    if (day.type !== 'school' && !day.meals.kl) {
      const r = pick(RECIPES.filter(x => kindOK(x, 'L')), { ...base, slotKind: 'L', schoolMains: null }, scoreKid);
      day.meals.kl = { r: r.id }; reg(date, i, 'kl', r, true); }
    if (!day.meals.kd) {
      const sameDay = new Set(day.meals.kl ? [day.meals.kl.r] : []);
      const r = pick(RECIPES.filter(x => kindOK(x, 'D') && !(day.meals.kl && RECIPES_BY_ID[day.meals.kl.r].main === x.main && day.type !== 'school')), { ...base, tally: tallyOf(date), slotKind: 'D', sameDay }, scoreKid)
        || pick(RECIPES.filter(x => kindOK(x, 'D')), { ...base, slotKind: 'D', sameDay }, scoreKid);
      day.meals.kd = { r: r.id }; reg(date, i, 'kd', r, true); }
    if (!day.meals.ad) day.meals.ad = { r: day.meals.kd.r };
    if (day.meals.kl && !day.meals.al && day.adultsHome) day.meals.al = { r: day.meals.kl.r, src: 'comun' };
  });
  // Comidas de los adultos de lunes a viernes: sobras de la cena o batch cooking del domingo
  const byWeek = {}; dates.forEach((d, i) => { (byWeek[weekKey(d)] ||= []).push([d, i]); });
  for (const wk of Object.keys(byWeek)) {
    const list = byWeek[wk]; const lunchDays = list.filter(([d]) => dow(d) <= 5 && !days[d].adultsHome && !days[d].meals.al);
    const leftoverDays = [];
    if (S.leftovers) for (const w of [3, 5, 2, 4, 1]) { if (leftoverDays.length >= 2) break; const e = lunchDays.find(([d]) => dow(d) === w); if (!e) continue; const prevD = addDays(e[0], -1); const pr = days[prevD]?.meals?.ad; if (pr && RECIPES_BY_ID[pr.r].taper) leftoverDays.push(e[0]); }
    for (const d of leftoverDays) { const pr = days[addDays(d, -1)].meals.ad; days[d].meals.al = { r: pr.r, src: 'sobras', from: addDays(d, -1) }; }
    const rest = lunchDays.filter(([d]) => !leftoverDays.includes(d)); let idx = 0; const neighbor = new Set();
    while (idx < rest.length) {
      const [d, i] = rest[idx]; const off = dow(d);
      const pool = RECIPES.filter(r => r.taper && kindOK(r, 'L') && allowedBatch(r, off));
      const r = pick(pool, { month: monthOf(d), used, dayIdx: i, ratings, rand, neighborMains: neighbor }, scoreAdultLunch) || pool[0] || RECIPES.find(x => x.taper);
      const batch = addDays(d, -off); const cover = [rest[idx]];
      const nx = rest[idx + 1]; if (nx && dow(nx[0]) === off + 1 && allowedBatch(r, dow(nx[0]))) cover.push(nx);
      cover.forEach(([dd, ii]) => { days[dd].meals.al = { r: r.id, src: 'batch', batch }; used.set(r.id, ii); });
      neighbor.clear(); neighbor.add(r.main); idx += cover.length;
    }
  }
  dates.forEach((date, i) => { const day = days[date]; if (!day.meals.al && day.adultsHome) { const r = pick(RECIPES.filter(x => kindOK(x, 'L')), { month: monthOf(date), used, dayIdx: i, ratings, rand }, scoreAdultLunch); day.meals.al = { r: r.id, src: 'otro' }; used.set(r.id, i); } });
  return { id: start, start, n, days, seed: variation, v: 1, createdAt: Date.now() };
}

// Sugerencias de sustitución para un hueco
export function suggest(plan, menus, ratings, date, slot, S) {
  const day = plan.days[date]; const dates = Object.keys(plan.days); const i = dates.indexOf(date);
  const used = new Map(); dates.forEach((d, j) => { for (const sl of ['kl', 'kd', 'al', 'ad']) { if (d === date && sl === slot) continue; const m = plan.days[d].meals[sl]; if (m) used.set(m.r, j); } });
  const sl = schoolLunch(schoolDay(menus, date)); const tallies = weeklyTallies(plan, menus, { date, slot });
  const kidSlot = slot === 'kl' || slot === 'kd'; const slotKind = (slot === 'kd' || slot === 'ad') ? 'D' : 'L';
  const sameDay = new Set(Object.entries(day.meals).filter(([k]) => k !== slot).map(([, m]) => m.r));
  const c = { month: monthOf(date), used, dayIdx: i, ratings, tally: tallies[weekKey(date)] || emptyTally(), schoolMains: kidSlot && slotKind === 'D' ? sl?.mains : null, schoolCarb: kidSlot ? sl?.carb : null, schoolVeg: sl ? sl.veg : undefined, slotKind, sameDay };
  return RECIPES.filter(r => kindOK(r, slotKind)).map(r => ({ r, ...scoreKid(r, c) })).sort((a, b) => b.s - a.s);
}
// Aplica un cambio manual (pura): mode 'todos' | 'adultos'
export function changeMeal(plan, date, slot, rid, mode = 'todos') {
  const p = clone(plan); const day = p.days[date]; const set = (sl, extra = {}) => { day.meals[sl] = { ...(day.meals[sl] || {}), ...extra, r: rid, locked: true }; };
  if (slot === 'kd') {
    const old = day.meals.kd.r;
    set('kd');
    if (mode === 'todos' && day.meals.ad?.r === old && !day.meals.ad.locked) day.meals.ad = { r: rid };
    const next = p.days[addDays(date, 1)]; if (next?.meals?.al?.src === 'sobras' && next.meals.al.from === date && !next.meals.al.locked) next.meals.al.r = day.meals.ad.r;
  } else if (slot === 'kl') {
    const old = day.meals.kl.r; set('kl');
    if (mode === 'todos' && day.meals.al?.r === old && day.meals.al.src === 'comun') day.meals.al = { r: rid, src: 'comun' };
  } else if (slot === 'ad') {
    set('ad');
    const next = p.days[addDays(date, 1)]; if (next?.meals?.al?.src === 'sobras' && next.meals.al.from === date && !next.meals.al.locked) next.meals.al.r = rid;
  } else if (slot === 'al') {
    const cur = day.meals.al || {}; day.meals.al = { ...cur, r: rid, locked: true, src: cur.src === 'sobras' ? 'otro' : (cur.src || 'otro') };
  }
  return p;
}
export function baseMode(day) { const kd = day.meals.kd, ad = day.meals.ad; if (!kd || !ad) return 'comun'; if (kd.r !== ad.r) return 'aparte'; return RECIPES_BY_ID[kd.r]?.add ? 'variante' : 'comun'; }
export const frozenLunch = (date, r) => { const off = dow(date); return !!r && (off > 3 || (r.main === 'pescado' && off > 2)); };
export function batchesOf(plan) {
  const out = {};
  for (const [date, day] of Object.entries(plan.days)) { const al = day.meals.al; if (al?.src !== 'batch') continue; const b = out[al.batch] || (out[al.batch] = { date: al.batch, items: {} }); const it = b.items[al.r] || (b.items[al.r] = { r: al.r, dates: [] }); it.dates.push(date); }
  return Object.values(out).map(b => ({ ...b, items: Object.values(b.items) })).sort((a, b) => a.date < b.date ? -1 : 1);
}

// ---------- Lista de la compra y costes ----------
export function slotPersons(slot) { return (slot === 'kl' || slot === 'kd') ? ['kid'] : ['a', 'b']; }
export function planRequirements(plan, settings) {
  const S = settingsOf(settings); const need = {};
  for (const day of Object.values(plan.days)) for (const slot of ['kl', 'kd', 'al', 'ad']) {
    const m = day.meals[slot]; const r = m && RECIPES_BY_ID[m.r]; if (!r) continue;
    for (const who of slotPersons(slot)) for (const [id, g] of recipeIngsFor(r, who, S)) need[id] = (need[id] || 0) + g;
  }
  return need;
}
// Producto real de Mercadona para un ingrediente, con las correcciones de la familia (Más → Precios) aplicadas
export function packOf(id, prices) {
  const f = FOODS[id]; if (!f) return { name: id, g: 1, price: 0, url: null, v: false, loose: false, d: '' };
  const base = f.prod || { n: f.pack.label, g: f.pack.g, price: f.price, v: false, d: 'sin dato' }; const o = prices?.[id] || {};
  return { name: base.n, g: base.g, price: o.price ?? base.price, url: base.url || null, v: o.price != null ? true : base.v, loose: !!base.loose, d: o.price != null ? 'tu precio' : base.d };
}
export const priceOf = (id, prices) => packOf(id, prices).price;
const kgText = g => g >= 1000 ? `${(g / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} kg` : `${Math.round(g)} g`;
export function buildShopping(plan, pantry, settings, prices) {
  const S = settingsOf(settings); const need = planRequirements(plan, S); const month = monthOf(plan.start);
  if (need.fruta) { const fr = seasonalFruits(month, 3); for (const id of fr) need[id] = (need[id] || 0) + need.fruta / fr.length; delete need.fruta; }
  const items = [];
  for (const [id, g] of Object.entries(need)) {
    const f = FOODS[id]; if (!f || f.school) continue; if (f.staple && !S.includeStaples) continue;
    const have = pantry?.[id]?.g || 0; const buy = Math.max(0, g - have); if (buy < 1) continue;
    const pk = packOf(id, prices); const packs = Math.max(1, Math.ceil((buy - 0.0001) / pk.g)); const price = pk.price;
    const unit = f.unitG ? ` (≈ ${Math.ceil(buy / f.unitG)} uds)` : '';
    items.push({ foodId: id, key: `m_${plan.id}_${id}`, name: f.name, emoji: f.emoji, section: f.sect, need: Math.round(g), have: Math.round(have), buy: Math.round(buy), packs, packG: pk.g, prod: pk.name, price, cost: packs * price, loose: pk.loose, url: pk.url, verified: pk.v, seasonal: isSeasonal(id) && inSeason(id, month),
      ql: pk.loose ? kgText(packs * pk.g) : `${packs} x`, qty: pk.loose ? `≈ ${kgText(packs * pk.g)}, a peso${unit}` : `${packs} ${packs === 1 ? 'envase' : 'envases'}${unit}` });
  }
  return items;
}
export const needText = it => `${it.need >= 1000 ? (it.need / 1000).toFixed(2).replace('.', ',') + ' kg' : it.need + ' g'} necesarios${it.have ? `, ${it.have} g en despensa` : ''}`;
// Una línea de texto por artículo, pensada para pegarla en la lista de la compra de Alexa: «2 x Leche entera Hacendado (1 L)»
export function shopLine(it) {
  const q = String(it.ql || (it.src === 'manual' ? it.qty : '') || '').trim(), n = String(it.prod || it.name || '').trim();
  return [q, n].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
export function alexaLines(items, sections) {
  const order = s => { const i = sections.indexOf(s); return i < 0 ? 99 : i; };
  const lines = items.filter(i => !i.checked).sort((a, b) => order(a.section) - order(b.section) || String(a.name).localeCompare(String(b.name), 'es')).map(shopLine).filter(Boolean);
  return [...new Set(lines)];
}
export function planCosts(plan, settings, prices) {
  const S = settingsOf(settings); let theory = 0; const perDay = {};
  for (const [date, day] of Object.entries(plan.days)) { let c = 0;
    for (const slot of ['kl', 'kd', 'al', 'ad']) { const m = day.meals[slot]; const r = m && RECIPES_BY_ID[m.r]; if (!r) continue; for (const who of slotPersons(slot)) c += ingsCost(recipeIngsFor(r, who, S), prices); }
    perDay[date] = c; theory += c; }
  const shopping = buildShopping(plan, {}, S, prices); return { theory, perDay, purchase: shopping.reduce((s, i) => s + i.cost, 0) };
}
export function ingsCost(ings, prices) { let c = 0; for (const [id, g] of ings) { const f = FOODS[id]; if (!f || f.school) continue; const pk = packOf(id, prices); c += g * pk.price / pk.g; } return c; }
export const recipeCost = (r, who, S, prices) => ingsCost(recipeIngsFor(r, who, S), prices);

// ---------- Preparaciones y avisos ----------
// Lo que hay que hacer HOY para que mañana salga bien (descongelar, remojar) y las sesiones de batch cooking de hoy o mañana
export function prepsFor(plan, todayStr) {
  const out = []; if (!plan) return out; const tomorrow = addDays(todayStr, 1);
  const tm = plan.days[tomorrow];
  if (tm?.meals?.al?.src === 'batch') { const r = RECIPES_BY_ID[tm.meals.al.r]; if (r && frozenLunch(tomorrow, r) && r.freeze) out.push({ id: `thaw_${tomorrow}`, type: 'descongelar', icon: '🧊', text: `Saca del congelador el táper de mañana: ${r.name}.`, short: `Sacar del congelador: ${r.name}` }); }
  for (const [d, day] of Object.entries(plan.days)) for (const slot of ['kl', 'kd', 'al', 'ad']) { const m = day.meals[slot]; if (!m) continue; const r = RECIPES_BY_ID[m.r];
    const cookDate = slot === 'al' && m.src === 'batch' ? m.batch : slot === 'al' && m.src === 'sobras' ? m.from : d; // cuándo se cocina de verdad
    if (r?.soak && cookDate === tomorrow) out.push({ id: `soak_${cookDate}_${r.id}`, type: 'remojo', icon: '💧', text: `Esta noche: pon los garbanzos en remojo (${r.name}, se cocina mañana).`, short: `Poner garbanzos en remojo esta noche (${r.name})` }); }
  out.splice(0, out.length, ...out.filter((o, i, a) => a.findIndex(x => x.id === o.id) === i));   // sin repetidos
  for (const b of batchesOf(plan)) {
    const names = b.items.map(i => RECIPES_BY_ID[i.r].name).join(', ');
    if (b.date === todayStr) out.push({ id: `batch_${b.date}`, type: 'batch', icon: '👩‍🍳', text: `Hoy toca batch cooking: ${names}.`, short: `Hoy batch cooking: ${names}`, link: `#batch/${b.date}` });
    else if (b.date === tomorrow) out.push({ id: `batch_${b.date}`, type: 'batch', icon: '👩‍🍳', text: `Mañana toca batch cooking: ${names}.`, short: `Mañana batch cooking: ${names}`, link: `#batch/${b.date}` });
  }
  return out;
}
export function alertsFor(plan, todayStr, shoppingMenuPending = 0) {
  const out = prepsFor(plan, todayStr).map(a => ({ ...a, date: todayStr })); if (!plan) return out;
  const dd = diffDays(todayStr, plan.start); if (dd >= 0 && dd <= 2 && shoppingMenuPending > 0) out.push({ id: `shop_${plan.id}`, type: 'compra', icon: '🛒', text: `El menú empieza ${dd === 0 ? 'hoy' : dd === 1 ? 'mañana' : 'pasado mañana'} y quedan ${shoppingMenuPending} artículos por comprar.`, date: todayStr, link: '#compra' });
  return out;
}
export const seasonalNow = month => Object.values(FOODS).filter(f => f.season && f.season.length < 12 && f.season.includes(month) && !f.school);
export function recipesUsing(foodId) { return RECIPES.filter(r => r.ings.some(i => i[0] === foodId)); }
