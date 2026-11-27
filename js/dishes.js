// Plantillas de platos de comedor escolar (ración estimada para ~2 años) + lectura del texto del menú.
// Versión 1.0.2: lee menús tipo calendario con celdas de varias líneas (como el de la escuela infantil),
// ignora alérgenos y "pan", une las líneas partidas de un mismo plato y reconoce más platos.
// t: 'M' plato principal (primero, segundo o plato único) · 'P' postre.
import { norm } from './util.js';

const D = (id, n, t, k, o, ings) => ({ id, n, t, k: k instanceof RegExp ? k : new RegExp(k, 'i'), main: null, carb: null, veg: false, red: false, ultra: false, ...o, ings });

// El ORDEN importa: lo más específico va primero.
const BASE = [
  // ── Postres ──
  D('yogur_fruta', 'Yogur + fruta (media mañana)', 'P', /yogu?r.*fruta|fruta.*yogu?r/, { main: 'lacteo' }, [['yogur', 125], ['fruta', 100]]),
  D('yogur', 'Yogur', 'P', /yogu?rt?|cuajada|kefir/, { main: 'lacteo' }, [['yogur', 125]]),
  D('fruta', 'Fruta fresca', 'P', /fruta|manzana|pera\b|pl[aá]tano|naranja|mandarina|kiwi|\buvas?\b|mel[oó]n|sand[ií]a|fresa|melocot|macedonia/, {}, [['fruta', 100]]),
  D('flan', 'Flan / natillas', 'P', /flan|natilla|arroz con leche|helado|gelatina|pudin/, { ultra: true }, [['flan', 100]]),
  D('queso', 'Queso', 'P', /^queso/, { main: 'lacteo' }, [['queso_fresco', 25]]),
  // ── Platos principales ──
  D('cocido', 'Cocido (sopa, garbanzos y carnes)', 'M', /^\s*cocido/, { main: 'legumbre', carb: 'pasta', veg: true }, [['caldo', 100], ['pasta', 12], ['garbanzos_secos', 30], ['pollo_pechuga', 20], ['ternera_estofar', 15], ['verdura_mix', 30], ['patata', 20]]),
  D('lentejas', 'Lentejas con verduras', 'M', /lenteja/, { main: 'legumbre', veg: true }, [['lentejas', 30], ['patata', 25], ['zanahoria', 15], ['cebolla', 10], ['aceite', 3]]),
  D('garbanzos', 'Garbanzos / potaje / alubias', 'M', /garbanzo|potaje|pote asturiano|fabada|alubia|jud[ií]as? blancas|jud[ií]as? pintas|pochas/, { main: 'legumbre', veg: true }, [['garbanzos_secos', 30], ['patata', 25], ['verdura_mix', 30], ['aceite', 3]]),
  D('estofado', 'Estofado de ternera con patatas y verduras', 'M', /estofad[ao]s? con (ternera|carne|cerdo|pollo)|(ternera|carne) (estofada|guisada)|guiso de (ternera|carne)/, { main: 'carne', red: true, carb: 'patata', veg: true }, [['ternera_estofar', 45], ['patata', 80], ['zanahoria', 30], ['champinon', 20], ['cebolla', 10], ['aceite', 4]]),
  D('albondigas_ternera', 'Albóndigas de ternera', 'M', /alb[oó]ndigas?.*ternera/, { main: 'carne', red: true }, [['ternera_estofar', 55], ['pan_rallado', 5], ['tomate_triturado', 25], ['aceite', 3]]),
  D('albondigas', 'Albóndigas / hamburguesa', 'M', /alb[oó]ndiga|hamburguesa|burger/, { main: 'carne', red: true }, [['pollo_picado', 60], ['pan_rallado', 5], ['tomate_triturado', 20], ['aceite', 3]]),
  D('pescado_romana', 'Pescado a la romana (rebozado)', 'M', /(merluza|pescado|pescadilla|bacalao|lenguado|gallo|abadejo|rape|panga).*(romana|rebozad)/, { main: 'pescado' }, [['merluza', 60], ['harina', 8], ['aceite', 8]]),
  D('lomo_empanado', 'Lomo / filete empanado', 'M', /(lomo|cerdo|filete|escalope|pollo|ternera).*empanad|empanad.*(lomo|cerdo)/, { main: 'carne', red: true }, [['cerdo_lomo', 55], ['pan_rallado', 10], ['huevo', 8], ['aceite', 8]]),
  D('empanado', 'Empanado / nuggets / san jacobo', 'M', /empanad|nugget|san jacobo|fingers|varitas|rebozad|romana|palitos/, { main: 'carne', ultra: true }, [['empanado', 70]]),
  D('croquetas', 'Croquetas', 'M', /croqueta/, { ultra: true }, [['croquetas', 60]]),
  D('salchicha', 'Salchichas / embutido', 'M', /salchicha|bacon|chorizo|embutido|fiambre|jam[oó]n york|jam[oó]n cocido/, { red: true, ultra: true, main: 'carne' }, [['salchicha', 50]]),
  D('marinera', 'Patatas a la marinera (con pescado y marisco)', 'M', /marinera/, { main: 'pescado', carb: 'patata' }, [['patata', 90], ['merluza', 40], ['cebolla', 10], ['aceite', 4]]),
  D('arroz_caldoso', 'Arroz caldoso con pollo y pescado', 'M', /arroz caldoso/, { main: 'carne', carb: 'arroz', veg: true }, [['arroz', 35], ['pollo_pechuga', 20], ['merluza', 20], ['verdura_mix', 15], ['aceite', 3]]),
  D('fideua', 'Fideuá de verduras y pescado', 'M', /fideu[aá]/, { main: 'pescado', carb: 'pasta', veg: true }, [['pasta', 40], ['merluza', 35], ['verdura_mix', 25], ['aceite', 4]]),
  D('paella', 'Paella / arroz con pollo', 'M', /paella|arroz (con|al) (pollo|verdura)|arroz a la/, { main: 'carne', carb: 'arroz', veg: true }, [['arroz', 35], ['pollo_pechuga', 20], ['verdura_mix', 25], ['aceite', 3]]),
  D('guisantes_jamon', 'Guisantes con jamón', 'M', /guisantes? con jam[oó]n/, { main: 'carne', veg: true }, [['guisantes', 90], ['jamon_cocido', 20], ['patata', 20], ['aceite', 3]]),
  D('ensalada', 'Ensalada', 'M', /ensalada|gazpacho|salmorejo/, { veg: true }, [['lechuga', 40], ['tomate', 40], ['atun_lata', 10], ['aceite', 4]]),
  D('pasta_carne', 'Pasta con carne / boloñesa', 'M', /bolo[nñ]esa|carbonara|macarrones? con (carne|ternera)|lasa[nñ]a|canelones/, { main: 'carne', carb: 'pasta' }, [['pasta', 35], ['pollo_picado', 25], ['tomate_triturado', 40], ['queso_rallado', 5], ['aceite', 3]]),
  D('arroz', 'Arroz (tomate, tres delicias, blanco…)', 'M', /arroz/, { carb: 'arroz' }, [['arroz', 35], ['tomate_triturado', 40], ['aceite', 3]]),
  D('pasta', 'Pasta con tomate', 'M', /macarron|espagueti|spaghetti|fideo|pasta|tallar[ií]n|lazos|pajaritas|tirabuz|penne|fusilli|sopa de fideos/, { carb: 'pasta' }, [['pasta', 40], ['tomate_triturado', 40], ['aceite', 3]]),
  D('sopa', 'Sopa / caldo', 'M', /sopa|caldo|consom|cocido de pollo/, {}, [['caldo', 150], ['pasta', 12], ['pollo_pechuga', 15]]),
  D('crema', 'Crema / puré de verduras', 'M', /crema|pur[eé]|vichyssoise/, { main: 'verdura', veg: true }, [['verdura_mix', 120], ['patata', 40], ['aceite', 3]]),
  D('tortilla', 'Tortilla / huevo', 'M', /tortilla|huevo|revuelto/, { main: 'huevo' }, [['huevo', 55], ['patata', 40], ['aceite', 4]]),
  D('pollo', 'Pollo / pavo', 'M', /pollo|pavo|muslo|pechuga|contramuslo/, { main: 'carne' }, [['pollo_pechuga', 60], ['aceite', 3]]),
  D('salmon', 'Salmón', 'M', /salm[oó]n|at[uú]n fresco|bonito|caballa|sardina/, { main: 'pescado' }, [['salmon', 60], ['aceite', 3]]),
  D('pescado', 'Pescado blanco', 'M', /merluza|pescado|bacalao|lenguado|gallo|abadejo|rape|lubina|dorada|pescadilla|panga|fletan|limanda|tilapia/, { main: 'pescado' }, [['merluza', 65], ['aceite', 3]]),
  D('ternera', 'Ternera / cerdo', 'M', /ternera|cerdo|lomo|filete|carne|cordero|conejo|estofado|guiso/, { main: 'carne', red: true }, [['ternera_estofar', 55], ['aceite', 3]]),
  D('pizza', 'Pizza', 'M', /pizza/, { carb: 'pan', ultra: true }, [['masa_pizza', 60], ['tomate_triturado', 25], ['queso_rallado', 20]]),
  D('judias', 'Judías verdes / verdura con patata', 'M', /jud[ií]as verdes|br[oó]coli|coliflor|espinaca|acelga|menestra|verdura|calabac|guisantes|pisto|berenjena|zanahoria|champi/, { main: 'verdura', veg: true }, [['judias_verdes', 90], ['patata', 50], ['aceite', 4]]),
  D('patatas', 'Patatas guisadas / al horno', 'M', /patata/, { carb: 'patata' }, [['patata', 100], ['aceite', 4], ['verdura_mix', 20]]),
];

// Lista que usa la pantalla del menú escolar para el desplegable «Tipo»: los platos principales aparecen
// tanto en «primer plato» como en «segundo plato» (un plato único cuenta como primero).
const MAINS = BASE.filter(d => d.t === 'M'), DESS = BASE.filter(d => d.t === 'P');
export const DISHES = [...DESS, ...MAINS.map(d => ({ ...d, t: '1' })), ...MAINS.map(d => ({ ...d, t: '2' }))];
export const DISH_BY_ID = Object.fromEntries(BASE.map(d => [d.id, d]));

// Ingredientes que se añaden cuando el texto del plato los menciona y la plantilla no los lleva ya
const MODS = [
  [/patata/i, ['patata', 50]], [/arroz/i, ['arroz', 25]], [/verdura|menestra|jud[ií]as/i, ['verdura_mix', 40]], [/pur[eé]/i, ['patata', 50]],
  [/tomate/i, ['tomate_triturado', 20], ['ensalada']], [/bonito|at[uú]n/i, ['atun_lata', 20]], [/calabac/i, ['calabacin', 40], ['crema']],
  [/champi/i, ['champinon', 20]], [/fritas/i, ['aceite', 8]], [/jam[oó]n/i, ['jamon_cocido', 15], ['guisantes_jamon']],
];

// Devuelve la plantilla reconocida para un texto, o null
export function matchDish(text, slotType) {
  const t = norm(text);
  if (!t.trim()) return null;
  const pool = slotType === 'P' ? DESS : MAINS;
  for (const d of pool) if (d.k.test(text) || d.k.test(t)) return d;
  return null;
}
// Plato final con ingredientes
export function resolveDish(text, tplId, slotType) {
  const tpl = tplId && DISH_BY_ID[tplId] ? DISH_BY_ID[tplId] : matchDish(text, slotType);
  if (!tpl) return { text, matched: false, tpl: null, ings: [], main: null, carb: null, veg: false, red: false, ultra: false };
  const ings = tpl.ings.map(i => [...i]);
  if (slotType !== 'P' && !tplId) for (const [re, extra, skip] of MODS) if (re.test(text) && !(skip || []).includes(tpl.id) && !ings.some(i => i[0] === extra[0])) ings.push([...extra]);
  return { text, matched: true, tpl: tpl.id, ings, main: tpl.main, carb: tpl.carb, veg: tpl.veg || ings.some(i => ['verdura_mix', 'lechuga', 'tomate', 'judias_verdes', 'zanahoria', 'calabacin'].includes(i[0])), red: tpl.red, ultra: tpl.ultra, name: tpl.n };
}

// ───────────── Lectura del texto del menú ─────────────
const WEEKDAYS = '(?:lunes|martes|mi[eé]rcoles|jueves|viernes|lun|mar|mi[eé]|jue|vie)';
const ALLERGEN_LINE = /^\d{1,2}(?:\s*[-–,.\/]\s*\d{1,2})+$/;           // «2-4-7», «1-2-4-14»
const WEEKDAY_ROW = new RegExp(`^(?:${WEEKDAYS}[\\s,.;|]*)+$`, 'i');     // «LUNES MARTES MIÉRCOLES…»
const FOOTER = /^§pie§$|al[eé]rgic|todos los d[ií]as|sustancias o productos|intolerancias|segundo plato del d[ií]a|toman fruta/i;
const CLOSED = /festivo|no lectivo|sin cole|vacaciones|puente|cerrado|no hay cole|fiesta/i;
const BREAD = /^(?:(?:p[aeou]n|fan)\b\.?(?:\s*[\p{L}\d.\-–]{0,5})?|pan integral|pan blanco|pan de cereales)\.?$/iu;   // «Pan», «Pon» (mal leído), «Pan 1», «Pan BH.»
const DESSERT = /^(fruta|yogu?rt?|flan|natillas?|cuajada|helado|postre|manzana|pera|pl[aá]tano|naranja|mandarina|kiwi|uvas?|mel[oó]n|sand[ií]a|fresas?|macedonia|queso|gelatina)\b/i;
const CONNECTOR_END = /\b(?:con|y|de|del|a|en|e|o|la|el|los|las|al)\s*$/i;      // una coma final no basta (lo sigue otro plato: «Arroz con tomate,» «Pollo asado»); la minúscula inicial sí une
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Busca «MENÚ OCTUBRE 2026» en un texto y devuelve '2026-10' (o null)
export function detectMonth(raw) {
  const m = norm(raw).match(/menu\s+(?:de\s+)?([a-z]+)\s+(?:de\s+)?(20\d\d)/);
  if (!m) return null;
  const i = MONTHS_ES.indexOf(m[1] === 'setiembre' ? 'septiembre' : m[1]);
  return i < 0 ? null : `${m[2]}-${String(i + 1).padStart(2, '0')}`;
}

// Limpia ruido típico del OCR: barras de la tabla, letras sueltas y restos de alérgenos mal leídos
const KEEP1 = /^[yaoeYAOE]$/;
function tidy(txt) {
  let t = String(txt).replace(/[|\\{}\[\]_~]+/g, ' ').replace(/\s+/g, ' ').trim();
  let w = t.split(' ');
  while (w.length > 1 && /^[^\p{L}\d]*\p{L}?[^\p{L}\d]*$/u.test(w[w.length - 1]) && !KEEP1.test(w[w.length - 1].replace(/[^\p{L}]/gu, ''))) w.pop();     // letras o signos sueltos al final
  const STOPW = /^(y|a|e|o|de|del|en|al|el|la|un|con|sin)$/i;
  while (w.length > 1 && /^\p{L}{1,2}$/u.test(w[w.length - 1]) && !STOPW.test(w[w.length - 1])) w.pop();                 // restos de 1-2 letras al final («romana bf»)
  while (w.length > 2 && /^\p{L}{1,2}$/u.test(w[0]) && !STOPW.test(w[0]) && /^[A-ZÁÉÍÓÚÑ]/.test(w[1])) w.shift();      // …y al principio («Ci Crema de puerro»)
  if (w.length > 1 && /^[A-Z]$/.test(w[0]) && /^[A-ZÁÉÍÓÚÑ]/.test(w[1])) w.shift();                                                                          // «A Macarrones…» (número de día mal leído)
  t = w.join(' ').trim();
  const letters = (t.match(/\p{L}/gu) || []).length;
  if (/^[\d\s\-–,.\/]+$/.test(t) && t.length > 2) return '';                  // cadena de dígitos (alérgenos pegados: «125714»)
  if (letters < 3) return '';                                                    // «4-5-7 Hn», «EL)», «bf»: ruido sin palabras
  return t;
}
const isDessert = p => DESSERT.test(p.trim()) && p.length <= 48 && !/^queso (con|en)\b/i.test(p);
const looksBreadOrAllergen = l => BREAD.test(l) || ALLERGEN_LINE.test(l);

// Interpreta el texto de un menú mensual. Admite:
//  · una línea por día:  «5: Primero / Segundo / Postre»
//  · celdas de varias líneas, como las copiadas de un PDF o leídas de una foto:
//        5 / Patatas estofadas con ternera, / zanahorias y champiñones / Pan / Yogur / 1-2-7-14
// Devuelve {days: {fecha: {kind, first, second, dessert}}, warnings}
export function parseMenuText(raw, monthStr /* 'YYYY-MM' */) {
  const [Y, M] = monthStr.split('-').map(Number);
  const dim = new Date(Y, M, 0).getDate(); const pad2 = n => String(n).padStart(2, '0');
  const text = String(raw || '');
  const fruitSnack = /todos los d[ií]as[^]{0,60}toman fruta|fruta de temporada|fruta del tiempo/i.test(text) && /todos los d[ií]as/i.test(text);
  const lines = text.replace(/\r/g, '').split('\n').map(l => l.replace(/[•·▪●]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const head = new RegExp(`^(?:(${WEEKDAYS})\\.?\\s*)?(\\d{1,2})(?:\\s*[:.)\\-–—]\\s*|\\s+|$)(.*)$`, 'i');
  const days = {}; const warnings = []; let cur = null; let prev = ''; let lastDay = 0;
  const addPart = (day, txt, allowWrap) => {
    const p = txt.trim(); if (!p) return;
    const last = day.raw[day.raw.length - 1];
    if (allowWrap && last && !isDessert(last) && (/^[a-záéíóúñü(]/.test(p) || CONNECTOR_END.test(last))) day.raw[day.raw.length - 1] = `${last} ${p}`;
    else day.raw.push(p);
  };
  const pushText = (day, txt, inlineHeader) => {
    txt = tidy(txt.replace(/^[\-–—:.,;]\s*/, '')); if (!txt) return;
    if (/[\/|;+]/.test(txt)) { for (const part of txt.split(/\s*[\/|;+]\s*/)) addPart(day, part, false); return; }
    if (inlineHeader && (txt.match(/,/g) || []).length >= 2) { for (const part of txt.split(/\s*,\s*/)) addPart(day, part, false); return; }
    addPart(day, txt, true);
  };
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const nx = lines[li + 1]; const nextIsText = !!nx && /\p{L}{4,}/u.test(nx) && !ALLERGEN_LINE.test(nx) && !FOOTER.test(nx) && !WEEKDAY_ROW.test(nx);
    if (FOOTER.test(line)) { cur = null; prev = line; continue; }
    if (WEEKDAY_ROW.test(line)) { cur = null; prev = line; continue; }
    if (ALLERGEN_LINE.test(line)) { prev = line; continue; }
    if (/^\d{1,2}$/.test(line) && (BREAD.test(prev) || /^yogu?rt?$/i.test(prev)) && !(+line > lastDay && nextIsText)) { prev = line; continue; }   // «Pan» + «2»: alérgeno suelto
    const m = line.match(head);
    let isDay = false;
    if (m) {
      const n = +m[2]; const rest = m[3] || ''; const hasWd = !!m[1];
      const lone = /^\d{1,2}$/.test(line);
      const afterBreadOrDessert = BREAD.test(prev) || /^yogu?rt?$/i.test(prev);       // «Pan» + «2» → alérgeno suelto
      const qty = /^\s*(g|gr|ml|kg|cl|%)\b/i.test(rest);
      // un número suelto solo es un día si continúa la secuencia del mes (los dígitos sueltos de ruido u OCR se descartan)
      const seq = !lone || n > lastDay;
      isDay = n >= 1 && n <= dim && !qty && !(lone && afterBreadOrDessert && !nextIsText) && seq && (hasWd || lone || /^\d{1,2}\s*[:.)\-–—]/.test(line) || /^\d{1,2}\s+[A-Za-zÁÉÍÓÚáéíóúñÑ(]/.test(line));
      if (isDay) {
        const date = `${Y}-${pad2(M)}-${pad2(n)}`;
        cur = days[date] || (days[date] = { raw: [] }); lastDay = n;
        pushText(cur, rest, true);
      }
    }
    if (!isDay && cur) { if (!BREAD.test(line) && !/^\d{1,2}$/.test(line)) pushText(cur, line, false); }
    prev = line;
  }
  const out = {};
  for (const [date, d] of Object.entries(days)) {
    const wd = new Date(Y, M - 1, +date.slice(8), 12).getDay();
    const all = d.raw.filter(x => !looksBreadOrAllergen(x));
    if (wd === 0 || wd === 6) { warnings.push(`${date}: cae en fin de semana; se ha ignorado`); continue; }
    if (all.some(x => CLOSED.test(x)) && all.length <= 2) { out[date] = { kind: 'closed', note: all.join(' ') }; continue; }
    const des = all.filter(isDessert), main = all.filter(x => !des.includes(x));
    let dessert = des[0] || '';
    if (fruitSnack) dessert = /fruta/i.test(dessert) ? 'Fruta de temporada (media mañana)' : (dessert ? `${dessert} y fruta de temporada (media mañana)` : 'Fruta de temporada (media mañana)');
    out[date] = { kind: 'school', first: main[0] || '', second: main.slice(1).join(' / '), dessert };
    if (!main.length) warnings.push(`${date}: no se detectó ningún plato`);
  }
  if (!Object.keys(out).length) warnings.push('No se ha reconocido ningún día. Escribe cada día como "1: primero / segundo / postre" o rellénalo a mano.');
  return { days: out, warnings };
}
