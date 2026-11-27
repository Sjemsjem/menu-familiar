// Plantillas de platos de comedor escolar (ración estimada para ~2 años) + lectura del texto del menú.
// t: '1' primer plato, '2' segundo plato, 'P' postre.
import { norm } from './util.js';
const D = (id, n, t, k, o, ings) => ({ id, n, t, k: new RegExp(k, 'i'), main: null, carb: null, veg: false, red: false, ultra: false, ...o, ings });
export const DISHES = [
  // Postres (primero, para que "fruta" o "yogur" no se confundan con otros platos)
  D('fruta','Fruta fresca','P','fruta|manzana|pera|pl[aá]tano|naranja|mandarina|kiwi|uva|mel[oó]n|sand[ií]a|fresa|melocot|macedonia',{},[['fruta',100]]),
  D('yogur','Yogur','P','yogur|yogurt|cuajada|kefir',{main:'lacteo'},[['yogur',125]]),
  D('flan','Flan / natillas','P','flan|natilla|arroz con leche|helado|gelatina|pudin',{ultra:true},[['flan',100]]),
  D('queso','Queso','P','^queso',{main:'lacteo'},[['queso_fresco',25]]),
  // Primeros: legumbres
  D('lentejas','Lentejas con verduras','1','lenteja',{main:'legumbre',veg:true},[['lentejas',30],['patata',25],['zanahoria',15],['cebolla',10],['aceite',3]]),
  D('garbanzos','Garbanzos / potaje','1','garbanzo|potaje|cocido|pote asturiano|fabada|alubia|jud[ií]as? blancas|jud[ií]as? pintas|pochas',{main:'legumbre',veg:true},[['garbanzos_secos',30],['patata',25],['verdura_mix',30],['aceite',3]]),
  // Primeros: arroz / pasta
  D('paella','Paella / arroz con pollo','1','paella|arroz (con|al) (pollo|verdura)|arroz a la',{main:'carne',carb:'arroz',veg:true},[['arroz',35],['pollo_pechuga',20],['verdura_mix',25],['aceite',3]]),
  D('arroz','Arroz (tomate, tres delicias, blanco…)','1','arroz',{carb:'arroz'},[['arroz',35],['tomate_triturado',40],['aceite',3]]),
  D('pasta_carne','Pasta con carne / boloñesa','1','bolo[nñ]esa|carbonara|macarrones? con (carne|ternera)|lasa[nñ]a|canelones',{main:'carne',carb:'pasta'},[['pasta',35],['pollo_picado',25],['tomate_triturado',40],['queso_rallado',5],['aceite',3]]),
  D('pasta','Pasta con tomate','1','macarron|espagueti|spaghetti|fideo|pasta|tallar[ií]n|lazos|pajaritas|tirabuz|penne|fusilli|sopa de fideos',{carb:'pasta'},[['pasta',40],['tomate_triturado',40],['aceite',3]]),
  D('sopa','Sopa / caldo','1','sopa|caldo|consom|cocido de pollo',{},[['caldo',150],['pasta',12],['pollo_pechuga',15]]),
  // Primeros: verduras
  D('crema','Crema / puré de verduras','1','crema|pur[eé]|vichyssoise',{main:'verdura',veg:true},[['verdura_mix',120],['patata',40],['aceite',3]]),
  D('ensalada','Ensalada','1','ensalada|gazpacho|salmorejo',{veg:true},[['lechuga',40],['tomate',40],['atun_lata',10],['aceite',4]]),
  D('judias','Judías verdes / verdura con patata','1','jud[ií]as verdes|brocoli|br[oó]coli|coliflor|espinaca|acelga|menestra|verdura|calabac|guisantes|pisto|berenjena|zanahoria|champi',{main:'verdura',veg:true},[['judias_verdes',90],['patata',50],['aceite',4]]),
  D('patatas','Patatas guisadas / al horno','1','patata',{carb:'patata'},[['patata',100],['aceite',4],['verdura_mix',20]]),
  D('pizza','Pizza','1','pizza',{carb:'pan',ultra:true},[['masa_pizza',60],['tomate_triturado',25],['queso_rallado',20]]),
  // Segundos
  D('croquetas','Croquetas','2','croqueta',{ultra:true},[['croquetas',60]]),
  D('empanado','Empanado / nuggets / san jacobo','2','empanad|nugget|san jacobo|fingers|varitas|rebozad|romana|palitos',{main:'carne',ultra:true},[['empanado',70]]),
  D('salchicha','Salchichas / embutido','2','salchicha|bacon|chorizo|embutido|fiambre|jam[oó]n york|jam[oó]n cocido',{red:true,ultra:true,main:'carne'},[['salchicha',50]]),
  D('albondigas','Albóndigas / hamburguesa','2','alb[oó]ndiga|hamburguesa|burger',{main:'carne',red:true},[['pollo_picado',60],['pan_rallado',5],['tomate_triturado',20],['aceite',3]]),
  D('pollo','Pollo / pavo','2','pollo|pavo|muslo|pechuga|contramuslo',{main:'carne'},[['pollo_pechuga',60],['aceite',3]]),
  D('ternera','Ternera / cerdo','2','ternera|cerdo|lomo|filete|carne|cordero|conejo|estofado|guiso',{main:'carne',red:true},[['ternera_estofar',55],['aceite',3]]),
  D('salmon','Salmón','2','salm[oó]n|at[uú]n fresco|bonito|caballa|sardina',{main:'pescado'},[['salmon',60],['aceite',3]]),
  D('pescado','Pescado blanco','2','merluza|pescado|bacalao|lenguado|gallo|abadejo|rape|lubina|dorada|pescadilla|panga|fletan|limanda|tilapia',{main:'pescado'},[['merluza',65],['aceite',3]]),
  D('tortilla','Tortilla / huevo','2','tortilla|huevo|revuelto',{main:'huevo'},[['huevo',55],['patata',40],['aceite',4]]),
];
export const DISH_BY_ID = Object.fromEntries(DISHES.map(d => [d.id, d]));
const MODS = [[/patata/i, ['patata', 50]], [/arroz/i, ['arroz', 25]], [/ensalada|lechuga/i, ['lechuga', 25]], [/verdura|guarnici|jud[ií]as|br[oó]coli/i, ['verdura_mix', 40]], [/pur[eé]/i, ['patata', 50]], [/tomate/i, ['tomate_triturado', 20]]];
// Devuelve la plantilla reconocida para un texto, o null
export function matchDish(text, slotType) {
  const t = norm(text);
  if (!t.trim()) return null;
  for (const d of DISHES) {
    if (slotType && d.t !== slotType) { if (!(slotType === '2' && d.t === '1' && false)) continue; }
    if (d.k.test(text) || d.k.test(t)) return d;
  }
  return null;
}
// Plato final con ingredientes (aplica modificadores en segundos platos)
export function resolveDish(text, tplId, slotType) {
  const tpl = tplId && DISH_BY_ID[tplId] ? DISH_BY_ID[tplId] : matchDish(text, slotType);
  if (!tpl) return { text, matched: false, tpl: null, ings: [], main: null, carb: null, veg: false, red: false, ultra: false };
  let ings = tpl.ings.map(i => [...i]);
  if (slotType === '2' && !tplId) for (const [re, extra] of MODS) if (re.test(text) && !ings.some(i => i[0] === extra[0])) ings.push([...extra]);
  return { text, matched: true, tpl: tpl.id, ings, main: tpl.main, carb: tpl.carb, veg: tpl.veg || ings.some(i => ['verdura_mix', 'lechuga', 'tomate', 'judias_verdes', 'zanahoria'].includes(i[0])), red: tpl.red, ultra: tpl.ultra, name: tpl.n };
}
const DESSERT_RE = DISHES.find(d => d.id === 'fruta').k;
const DESSERT_ALL = /fruta|yogur|yogurt|flan|natilla|cuajada|helado|postre|manzana|pera|pl[aá]tano|naranja|mandarina|kiwi|uva|mel[oó]n|sand[ií]a|fresa|macedonia|queso/i;
const CLOSED_RE = /festivo|no lectivo|sin cole|vacaciones|puente|cerrado|no hay cole/i;
// Interpreta texto pegado u obtenido por OCR. Devuelve {days: {fecha: {...}}, warnings}
export function parseMenuText(raw, monthStr /* 'YYYY-MM' */) {
  const [Y, M] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(Y, M, 0).getDate();
  const lines = String(raw || '').replace(/\r/g, '').split('\n').map(l => l.replace(/[•·▪●]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const head = /^(?:(?:lunes|martes|mi[eé]rcoles|jueves|viernes|lun|mar|mi[eé]|jue|vie|[lmxjv])\.?\s*)?(\d{1,2})\b\s*(?:[:.\-–—)]\s*|\s+)?(.*)$/i;
  const days = {}; let cur = null; const warnings = [];
  const pad2 = n => String(n).padStart(2, '0');
  const pushDish = (day, txt, header) => {
    txt = txt.replace(/^[\-–—:.,;]\s*/, '').trim(); if (!txt) return;
    const commas = (txt.match(/,/g) || []).length;
    const re = (header || commas >= 2) ? /\s*[\/|;+,]\s*/ : /\s*[\/|;+]\s*/;
    for (const part of txt.split(re)) { const p = part.trim(); if (p) day.raw.push(p); }
  };
  for (const line of lines) {
    const m = line.match(head);
    const hasWeekday = /^(lunes|martes|mi[eé]rcoles|jueves|viernes|lun|mar|mi[eé]|jue|vie)\b/i.test(line);
    const looksNum = m && +m[1] >= 1 && +m[1] <= daysInMonth && (hasWeekday || /^\d{1,2}\s*([:.\-–—)]|$)/.test(line) || (m && /^\d{1,2}\s+\D/.test(line) && +m[1] <= daysInMonth && !/^\d{1,2}\s*(g|gr|ml|kg)\b/i.test(line)));
    if (m && looksNum) {
      const dn = +m[1]; const date = `${Y}-${pad2(M)}-${pad2(dn)}`;
      cur = days[date] || (days[date] = { raw: [] });
      pushDish(cur, m[2] || '', true);
    } else if (cur) pushDish(cur, line);
  }
  const out = {};
  for (const [date, d] of Object.entries(days)) {
    const all = d.raw; const rec = { kind: 'school', first: '', second: '', dessert: '' };
    if (all.some(x => CLOSED_RE.test(x)) && all.length <= 2) { out[date] = { kind: 'closed', note: all.join(' ') }; continue; }
    const des = all.filter(x => DESSERT_ALL.test(x) && !/^queso (con|en)/i.test(x)); const main = all.filter(x => !des.includes(x));
    rec.first = main[0] || ''; rec.second = main.slice(1).join(' / '); rec.dessert = des[0] || '';
    if (!rec.second && main.length === 1) warnings.push(`${date}: solo se detectó un plato principal`);
    out[date] = rec;
  }
  if (!Object.keys(out).length) warnings.push('No se ha reconocido ningún día. Escribe cada día como "1: primero / segundo / postre" o rellénalo a mano.');
  return { days: out, warnings };
}
