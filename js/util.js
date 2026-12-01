// Utilidades generales: fechas, formato, números pseudoaleatorios
export const APP_VERSION = '2.0.0';
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const dow = s => { const x = parse(s).getDay(); return x === 0 ? 7 : x; }; // lunes=1 … domingo=7
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const monthOf = s => +s.slice(5, 7);
export const weekKey = s => addDays(s, 1 - dow(s)); // lunes de esa semana
export const today = () => ymd(new Date());
export const DOW_NAMES = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DOW_SHORT = ['', 'L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const MONTHS = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const longDate = s => { const d = parse(s); return `${DOW_NAMES[dow(s)]} ${d.getDate()} de ${MONTHS[d.getMonth() + 1]}`; };
export const shortDate = s => { const d = parse(s); return `${DOW_NAMES[dow(s)].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth() + 1].slice(0, 3)}`; };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
export const num = (n, d = 0) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(n || 0);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clone = o => JSON.parse(JSON.stringify(o));
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const ellip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
export function deepMerge(a, b) {
  if (b === null || typeof b !== 'object' || Array.isArray(b)) return b;
  const out = (a && typeof a === 'object' && !Array.isArray(a)) ? { ...a } : {};
  for (const k of Object.keys(b)) out[k] = deepMerge(out[k], b[k]);
  return out;
}
