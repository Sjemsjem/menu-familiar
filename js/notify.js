// Contenido de la notificación diaria. Código compartido: lo usa la app (vista previa y prueba)
// y el script del servidor (scripts/send-daily.mjs), así el texto es idéntico.
import { RECIPES_BY_ID } from './recipes.js';
import { schoolDay, schoolLunch, prepsFor } from './engine.js';
import { DOW_NAMES, dow, parse, ellip } from './util.js';

export const PUSH_TIMES = ['06:00', '06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '09:30'];
export const DEFAULT_PUSH = () => ({ enabled: false, time: '07:00', inc: { kl: true, al: true, kd: true, ad: true, prep: true } });
export const PUSH_FIELDS = [['kl', '☀️ Comida del peque'], ['al', '☀️ Comida de los adultos'], ['kd', '🌙 Cena del peque'], ['ad', '🌙 Cena de los adultos'], ['prep', '🔧 Preparaciones (descongelar, remojo, batch)']];
const SRC = { batch: 'táper', sobras: 'sobras', comun: 'en casa', otro: 'en casa' };
const MAXL = 78;

// prefs: { inc: {kl, al, kd, ad, prep} }. Devuelve { title, body, empty }.
export function composeDaily({ date, plan, menus, prefs }) {
  const inc = { ...DEFAULT_PUSH().inc, ...(prefs?.inc || {}) };
  const title = `Hoy · ${DOW_NAMES[dow(date)]} ${parse(date).getDate()}`;
  const day = plan?.days?.[date];
  if (!day) return { title, body: 'No hay menú para hoy. Abre la app para crearlo.', empty: true };
  const rn = id => RECIPES_BY_ID[id]?.name || '';
  const L = [];
  const kl = day.meals.kl, al = day.meals.al;
  if (inc.kl && inc.al && kl && al && kl.r === al.r) L.push(`☀️👶🧑 ${rn(kl.r)} (en casa)`);   // misma comida: una sola línea
  else {
    if (inc.kl) {
      if (kl) L.push(`☀️👶 ${rn(kl.r)}`);
      else { const sl = schoolLunch(schoolDay(menus, date)); if (sl) L.push(`☀️👶 Cole: ${[sl.d1.text, sl.d2.text].filter(Boolean).join(' · ')}`); else if (schoolDay(menus, date)?.kind !== 'closed') L.push('☀️👶 Cole (sin menú cargado)'); }
    }
    if (inc.al && al) L.push(`☀️🧑 ${rn(al.r)} (${SRC[al.src] || 'en casa'})`);
  }
  const kd = day.meals.kd, ad = day.meals.ad;
  if (inc.kd && inc.ad && kd && ad && kd.r === ad.r) L.push(`🌙👶🧑 ${rn(kd.r)}`);
  else { if (inc.kd && kd) L.push(`🌙👶 ${rn(kd.r)}`); if (inc.ad && ad) L.push(`🌙🧑 ${rn(ad.r)}`); }
  const lines = L.map(l => ellip(l, MAXL));
  if (inc.prep) { const p = prepsFor(plan, date); if (p.length) lines.push(ellip('🔧 ' + p.map(x => x.short).join(' · '), 150)); }
  return { title, body: lines.join('\n') || 'Nada que mostrar con tus ajustes.', empty: !L.length };
}
