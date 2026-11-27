// Motor de lectura del menú escolar (sin DOM: el mismo código se ejecuta en el móvil y en las pruebas automáticas).
//  1. Imagen en grises → contraste, supresión de moiré (rayas de fotografiar una pantalla), tamaño de trabajo.
//  2. Pasada A (toda la imagen) → localiza título, cabeceras LUNES…VIERNES, columnas, inclinación y pie.
//  3. Enderezado si la foto está torcida.
//  4. Pasada B (cada columna ampliada) → texto de cada celda por separado.
//  5. Reconstrucción de la tabla, corrección de palabras con vocabulario de menús y salida de texto para dishes.js.
import { detectMonth } from './dishes.js';

// ───────────── Reconstrucción de la tabla a partir de piezas de texto con posición ─────────────
const strip = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const WEEK = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES'];
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
const isDay = t => /^\d{1,2}$/.test(t) && +t >= 1 && +t <= 31;
// «\27», «[12», «|6» → «27», «12», «6»: números de día pegados a la línea de la tabla
const cleanTok = t => { t = t.trim().replace(/^[|\\\[\]{}_~=]+|[|\\\[\]{}_~=]+$/g, ''); const m = t.match(/^[^\p{L}\d]*(\d{1,2})[^\p{L}\d]*$/u); return m ? m[1] : t.trim(); };
const DIGITLIKE = { S: '5', s: '5', B: '8', I: '1', l: '1', '|': '1', ']': '1', '[': '1', '!': '1', Z: '2', G: '6' };
const STOP = new Set(['de', 'del', 'con', 'y', 'a', 'en', 'la', 'el', 'los', 'las', 'al', 'sin', 'e', 'o', 'pan']);
const NOISE = /^[|_\-–—=.,:;'"`~\\\/\[\]{}()<>*#@!?¡¿°º^+·•]+$/;

// pieces: [{t, x0, y0, x1, y1}] con y hacia abajo. opts.slope: inclinación (dy/dx) si ya se conoce.
export function layoutToText(rawPieces, opts = {}) {
  const info = { heads: 0, cells: 0, slope: 0, cols: [] };
  let P = rawPieces.map(p => { const raw = String(p.t).trim(); const g = raw.length === 1 && DIGITLIKE[raw]; return { t: g || cleanTok(raw), guess: !!g, x0: p.x0, x1: p.x1, y0: p.y0, y1: p.y1, c: p.c }; }).filter(p => p.t && (p.guess || (!NOISE.test(p.t) && !(p.t.length === 1 && !/[\dyaoeYAOE]/.test(p.t)))));
  P = P.filter(p => p.c == null || p.c >= 45 || /\d/.test(p.t) || STOP.has(strip(p.t).toLowerCase().replace(/[^a-z]/g, '')) || isVocab(p.t, p.c));   // palabras dudosas: solo si se parecen a vocabulario de menús
  if (!P.length) return { text: '', month: null, info };
  for (const p of P) { p.xc = (p.x0 + p.x1) / 2; p.yc = (p.y0 + p.y1) / 2; p.h = Math.max(1, p.y1 - p.y0); p.key = strip(p.t).toUpperCase().replace(/[^A-Z]/g, ''); }

  // 1) cabeceras LUNES…VIERNES
  const found = [];
  for (const p of P) { if (p.key.length < 4) continue; for (let i = 0; i < 5; i++) if (p.key === WEEK[i] || (p.key.length >= 5 && lev(p.key, WEEK[i]) <= 1)) found.push({ i, p }); }
  const rough = median(found.map(f => f.p.yc)); const H = {};
  for (const f of found) if (!H[f.i] || Math.abs(f.p.yc - rough) < Math.abs(H[f.i].yc - rough)) H[f.i] = f.p;
  const idxs = Object.keys(H).map(Number).filter(i => Math.abs(H[i].yc - rough) < 3 * median(P.map(p => p.h)));
  info.heads = idxs.length;

  // 2) inclinación de la foto (a partir de las cabeceras o del dato del OCR)
  let slope = opts.slope || 0;
  if (idxs.length >= 3) { const xs = idxs.map(i => H[i].xc), ys = idxs.map(i => H[i].yc); const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length; let n = 0, d = 0; xs.forEach((x, k) => { n += (x - mx) * (ys[k] - my); d += (x - mx) ** 2; }); if (d > 0) slope = n / d; }
  if (Math.abs(slope) > 0.2) slope = 0; info.slope = +slope.toFixed(4);
  const xref = P.reduce((a, p) => a + p.xc, 0) / P.length;
  for (const p of P) p.ys = p.yc - slope * (p.xc - xref);

  // 3) centros de columna
  let c = null, w = 0;
  if (opts.cols && opts.cols.length === 5 && opts.w > 20) { c = opts.cols; w = opts.w; info.givenCols = true; }
  else if (idxs.length >= 2) {
    const xs = idxs, ys = idxs.map(i => H[i].xc); const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length; let n = 0, d = 0; xs.forEach((x, k) => { n += (x - mx) * (ys[k] - my); d += (x - mx) ** 2; }); w = d ? n / d : 0;
    if (w > 20) c = [0, 1, 2, 3, 4].map(i => my + w * (i - mx));
  }
  if (!c) { // sin cabeceras fiables: 5 columnas iguales entre el borde izquierdo (números de día) y el derecho (texto)
    const nums = P.filter(p => isDay(p.t)); const L = nums.length ? Math.min(...nums.map(p => p.x0)) : Math.min(...P.map(p => p.x0)); const R = Math.max(...P.map(p => p.x1));
    w = (R - L) / 5; c = [0, 1, 2, 3, 4].map(i => L + w * (i + 0.5)); info.fallbackCols = true;
  }
  info.cols = c.map(Math.round); info.w = Math.round(w);

  // 4) zona de la tabla: bajo las cabeceras y sobre el pie («ALÉRGICOS…», «TODOS LOS DÍAS…»)
  const medH = median(P.filter(p => p.t.length >= 3).map(p => p.h)) || median(P.map(p => p.h));
  const hy = idxs.length ? median(idxs.map(i => H[i].ys)) : -Infinity;
  const top = idxs.length ? hy + medH * 0.7 : -Infinity; info.top = Math.round(top);
  const foot = P.filter(p => p.ys > top && (/^AL.?RGIC/.test(p.key) || p.key === 'TODOS' || p.key === 'SUSTANCIAS'));
  const footY = foot.length ? Math.min(...foot.map(p => p.ys)) - medH * 0.6 : Infinity; info.footY = footY === Infinity ? null : Math.round(footY);
  const headerSet = new Set(idxs.map(i => H[i]));
  const titlePieces = P.filter(p => p.ys < top || headerSet.has(p));
  const body = P.filter(p => p.ys > top && p.ys < footY && !headerSet.has(p));
  const footPieces = P.filter(p => p.ys >= footY);

  const clusterLines = arr => { const out = []; const th = medH * 0.55; for (const p of [...arr].sort((a, b) => a.ys - b.ys)) { const L = out[out.length - 1]; if (L && Math.abs(p.ys - L.ys) <= th) { L.ps.push(p); L.ys = L.ps.reduce((a, q) => a + q.ys, 0) / L.ps.length; } else out.push({ ps: [p], ys: p.ys }); } return out; };
  const lineTexts = L => { const ps = [...L.ps].sort((a, b) => a.x0 - b.x0); const rest = a => a.map(p => p.t).join(' ');
    const first = ps[0], lastP = ps[ps.length - 1], day = p => isDay(p.t) || p.guess;
    if (ps.length >= 2 && day(first)) return [{ t: first.t, guess: first.guess }, { t: rest(ps.slice(1)) }];
    if (ps.length >= 2 && day(lastP) && rest(ps.slice(0, -1)).length >= 8) return [{ t: lastP.t, guess: lastP.guess }, { t: rest(ps.slice(0, -1)) }];
    if (ps.length === 1 && first.guess) return [{ t: first.t, guess: true }];
    return [{ t: rest(ps.filter(p => !p.guess || ps.length === 1)) }]; };

  // 5) por columna: líneas → celdas (una por número de día)
  const cols = [[], [], [], [], []];
  for (const p of body) { if (p.xc < c[0] - w * 0.75 || p.xc > c[4] + w * 0.75) continue; let k = 0; for (let i = 1; i < 5; i++) if (Math.abs(p.xc - c[i]) < Math.abs(p.xc - c[k])) k = i; cols[k].push(p); }
  const cells = [];
  // El calendario ayuda a rescatar celdas cuyo número de día no se ha leído (p. ej. un «1» fino leído como «]»)
  const titleLines0 = clusterLines(titlePieces).map(L => [...L.ps].sort((a, b) => a.x0 - b.x0).map(p => p.t).join(' '));
  const monthKey = opts.month || detectMonth(titleLines0.join('\n'));
  let wd1 = 0, dim = 31;
  if (monthKey) { const [yy, mm] = monthKey.split('-').map(Number); const d = new Date(yy, mm - 1, 1, 12).getDay(); wd1 = d === 0 ? 7 : d; dim = new Date(yy, mm, 0).getDate(); }
  const d0Of = k => { let d = 1 + (k + 1 - wd1); if (d < 1) d += 7; return d; };
  const firstDay = k => { if (!wd1) return 0; let d = 1 + (k + 1 - wd1); if (d < 1) d += 7; return d <= dim && d >= 1 ? d : 0; };   // día de la primera celda de la columna k
  const colLines = cols.map(arr => clusterLines(arr));
  const gaps = []; for (const ls of colLines) for (let i = 1; i < ls.length; i++) { const g = ls[i].ys - ls[i - 1].ys; if (g > 0 && g < medH * 3) gaps.push(g); }
  const pitch = median(gaps) || medH * 1.2;
  colLines.forEach((ls, k) => {
    let cur = null, prev = '', last = 0, prevY = null, assumed = false;
    for (const L of ls) {
      const gap = prevY == null ? 0 : L.ys - prevY; prevY = L.ys;
      for (const tok of lineTexts(L)) {
        const txt = tok.t; const afterPan = /^(pan|yogu?r)$/i.test(strip(prev));
        const expected = last ? (last + 7 <= dim ? last + 7 : 0) : firstDay(k);
        if (tok.guess) {                                               // posible número de día leído como letra o barra
          if (!afterPan && expected && +txt === expected) { cur = { day: expected, lines: [] }; cells.push(cur); last = expected; assumed = false; }
          continue;
        }
        if (isDay(txt) && !afterPan && +txt > last && +txt <= dim && (!wd1 || (+txt - d0Of(k)) % 7 === 0)) {   // con el mes conocido, solo valen los días que caen en esa columna
          if (assumed && cur && cur.day === +txt && cur.lines.length < 2) cells.splice(cells.indexOf(cur), 1);        // el «rescate» era ruido
          cur = { day: +txt, lines: [] }; cells.push(cur); last = +txt; assumed = false;
        } else if (isDay(txt)) { /* dígito suelto que no sigue la secuencia: ruido o alérgeno */ }
        else {
          const looksText = txt.split(' ').some(isVocab) || /^festivo$/i.test(txt);
          if (!cur) { const d0 = firstDay(k); if (d0 && looksText) { cur = { day: d0, lines: [] }; cells.push(cur); last = d0; assumed = true; } }
          else if (gap > pitch * 1.75 && cur.lines.length >= 2 && last + 7 <= dim && wd1 && looksText) { cur = { day: last + 7, lines: [] }; cells.push(cur); last = cur.day; assumed = true; }
          if (cur) cur.lines.push(txt);
        }
        prev = txt;
      }
    }
  });
  cells.sort((a, b) => a.day - b.day); info.cells = cells.length;

  const titleLines = titleLines0;
  const footLines = clusterLines(footPieces).map(L => [...L.ps].sort((a, b) => a.x0 - b.x0).map(p => p.t).join(' '));
  const title = titleLines.find(l => /men[uú]/i.test(l)) || '';
  const cellLines = []; for (const cell of cells) { cellLines.push(String(cell.day)); cellLines.push(...cell.lines); }
  const parts = { title, cells: cellLines, foot: footLines };
  const text = [title, ...cellLines, ...footLines].filter((l, i) => i > 0 || l).join('\n');
  return { text, parts, month: detectMonth(titleLines.join('\n') + '\n' + text), info };
}


// ───────────── Corrección de errores típicos del OCR (solo foto) ─────────────
const VOCAB = ('lentejas garbanzos judías verdes guisantes jamón merluza salmón bacalao pescado pollo pavo ternera cerdo lomo cinta filete filetes carne picada albóndigas hamburguesa salchichas ' +
  'macarrones espaguetis fideos fideuá pasta arroz caldoso paella cocido sopa crema puré verduras verdura menestra ensalada tomate lechuga zanahoria zanahorias calabaza calabacín puerro champiñones champiñón ' +
  'patata patatas estofadas estofado estofada fritas cocidas asado asada plancha horno salsa verde romana empanada empanado rebozado tortilla huevo huevos bonito atún queso yogur fruta temporada ' +
  'festivo vacaciones marinera gambas calamares mixta blanco blanca natural integral pan lentejas arroz tomate coliflor brócoli espinacas acelgas berenjena pimiento cebolla ajo sofrito guiso potaje alubias garbanzos ' +
  'jamón York pechuga muslo contramuslo conejo cordero nuggets croquetas pizza flan natillas helado manzana pera plátano naranja mandarina kiwi uvas melón sandía fresas macedonia leche').split(' ');
const vkey = w => strip(w).toLowerCase();
const VMAP = new Map();   // forma sin acentos (y variantes de confusión del OCR) → palabra correcta
for (const w of new Set(VOCAB)) { const k = vkey(w); VMAP.set(k, w); for (const v of [k.replace(/rn/g, 'm'), k.replace(/rr/g, 'm'), k.replace(/m/g, 'rn')]) if (v !== k && !VMAP.has(v)) VMAP.set(v, w); }
const VKEYS = [...new Set(VOCAB.map(vkey))];
// esqueleto de consonantes → palabra (solo si es único): «jomen» y «jamon» comparten «jmn»; el OCR confunde vocales a menudo
const SKEL = new Map(); for (const w of VKEYS) { const k = w.replace(/[aeiou]/g, ''); if (k.length < 3) continue; SKEL.set(k, SKEL.has(k) ? null : w); }
export function fixWord(tok, conf) {
  const m = tok.match(/^([^\p{L}]*)(\p{L}+)([^\p{L}]*)$/u); if (!m) return tok; const [, pre, word, post] = m; if (word.length < 4) return tok;
  const k = vkey(word); let hit = VMAP.get(k);
  if (!hit) { const lim = word.length >= 7 || (conf != null && conf < 50 && word.length >= 6) ? 2 : 1; let best = null, bd = 9, tie = false; for (const v of VKEYS) { if (Math.abs(v.length - k.length) > lim) continue; const d = lev(k, v); if (d < bd) { bd = d; best = v; tie = false; } else if (d === bd) tie = true; } if (best && bd <= lim && !tie) hit = VMAP.get(best); }
  if (!hit && k.length >= 4) { const sk = SKEL.get(k.replace(/[aeiou]/g, '')); if (sk && sk.length === k.length) hit = VMAP.get(sk); }
  if (!hit) return tok;
  const out = word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase() ? hit[0].toUpperCase() + hit.slice(1) : hit;
  return pre + out + post;
}
export function isVocab(tok, conf) { const m = String(tok).match(/^[^\p{L}]*(\p{L}+)[^\p{L}]*$/u); if (!m || m[1].length < 4) return false; return VMAP.has(vkey(m[1])) || fixWord(tok, conf) !== tok; }
export const fixOcrLine = line => line.split(' ').map(fixWord).join(' ');


// ───────────── Imagen en escala de grises ─────────────
// img = { data: Uint8Array|Uint8ClampedArray, w, h }
export const grayImg = (data, w, h) => ({ data, w, h });

// Estira el contraste usando los percentiles 1 % y 99 % (fotos oscuras o con poco contraste)
export function stretch(img) {
  const hist = new Uint32Array(256), n = img.w * img.h; for (let i = 0; i < n; i++) hist[img.data[i]]++;
  let acc = 0, lo = 0, hi = 255; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.01) { lo = v; break; } } acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.01) { hi = v; break; } }
  if (hi - lo < 30) return img; const sc = 255 / (hi - lo), out = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) out[i] = (img.data[i] - lo) * sc; return grayImg(out, img.w, img.h);
}
// Diferencia media entre píxeles contiguos en zonas claras: papel o PDF limpio ≈ 1 · foto de pantalla con moiré ≈ 29
export function stripeScore(img) { const { data, w, h } = img; let sum = 0, cnt = 0; for (let y = 0; y < h; y += 3) for (let x = 1; x < w; x += 2) { const o = y * w + x, a = data[o], b = data[o - 1]; if (a > 110 && b > 110) { sum += Math.abs(a - b); cnt++; } } return cnt ? sum / cnt : 0; }
// Media horizontal de 3 píxeles: borra las rayas verticales de periodo ≈ 2,6 px sin dañar el texto
export function hblur(img) { const { data, w, h } = img, out = new Uint8ClampedArray(w * h); for (let y = 0; y < h; y++) { const r = y * w; for (let x = 0; x < w; x++) out[r + x] = (data[r + (x > 0 ? x - 1 : 0)] + data[r + x] + data[r + (x < w - 1 ? x + 1 : w - 1)]) / 3; } return grayImg(out, w, h); }
export function cropImg(img, x0, y0, x1, y1) { x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(img.w, x1 | 0); y1 = Math.min(img.h, y1 | 0); const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), out = new Uint8ClampedArray(w * h); for (let y = 0; y < h; y++) { const so = (y0 + y) * img.w + x0; for (let x = 0; x < w; x++) out[y * w + x] = img.data[so + x]; } return grayImg(out, w, h); }
// Cambio de tamaño: bilineal al ampliar y media de área al reducir
export function resizeImg(img, f) {
  if (Math.abs(f - 1) < 0.01) return img; const W = Math.max(1, Math.round(img.w * f)), H = Math.max(1, Math.round(img.h * f)), out = new Uint8ClampedArray(W * H), { data, w, h } = img;
  if (f < 1) { for (let y = 0; y < H; y++) { const sy0 = Math.floor(y / f), sy1 = Math.min(h, Math.max(sy0 + 1, Math.ceil((y + 1) / f))); for (let x = 0; x < W; x++) { const sx0 = Math.floor(x / f), sx1 = Math.min(w, Math.max(sx0 + 1, Math.ceil((x + 1) / f))); let s = 0, c = 0; for (let yy = sy0; yy < sy1; yy++) { const r = yy * w; for (let xx = sx0; xx < sx1; xx++) { s += data[r + xx]; c++; } } out[y * W + x] = s / c; } } }
  else {   // bicúbica (Catmull-Rom): conserva mejor los trazos finos que la bilineal
    const wt = t => { const t2 = t * t, t3 = t2 * t; return [-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2]; };
    for (let y = 0; y < H; y++) { const fy = (y + 0.5) / f - 0.5, y0 = Math.floor(fy), wy = wt(fy - y0);
      for (let x = 0; x < W; x++) { const fx = (x + 0.5) / f - 0.5, x0 = Math.floor(fx), wx = wt(fx - x0); let acc = 0;
        for (let j = 0; j < 4; j++) { const yy = Math.min(h - 1, Math.max(0, y0 - 1 + j)) * w; let row = 0; for (let i = 0; i < 4; i++) row += data[yy + Math.min(w - 1, Math.max(0, x0 - 1 + i))] * wx[i]; acc += row * wy[j]; }
        out[y * W + x] = acc; } } }
  return grayImg(out, W, H);
}
// Gira la imagen −θ alrededor de su centro (mismo tamaño) para enderezar un texto cuya línea desciende con pendiente tanθ
export function deskewImg(img, theta, fill) {
  const { data, w, h } = img, out = new Uint8ClampedArray(w * h), cx = w / 2, cy = h / 2, c = Math.cos(theta), s = Math.sin(theta);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - cx, dy = y - cy, sx = cx + dx * c - dy * s, sy = cy + dx * s + dy * c; if (sx < 0 || sy < 0 || sx > w - 1 || sy > h - 1) { out[y * w + x] = fill; continue; } const x0 = sx | 0, y0 = sy | 0, x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), tx = sx - x0, ty = sy - y0; out[y * w + x] = (data[y0 * w + x0] * (1 - tx) + data[y0 * w + x1] * tx) * (1 - ty) + (data[y1 * w + x0] * (1 - tx) + data[y1 * w + x1] * tx) * ty; }
  return grayImg(out, w, h);
}
// Misma transformación aplicada a las coordenadas de las palabras ya leídas (evita repetir la pasada A)
export function deskewPieces(pieces, theta, w, h) {
  const cx = w / 2, cy = h / 2, c = Math.cos(theta), s = Math.sin(theta);
  return pieces.map(p => { const xc = (p.x0 + p.x1) / 2, yc = (p.y0 + p.y1) / 2, dx = xc - cx, dy = yc - cy, nx = cx + dx * c + dy * s, ny = cy - dx * s + dy * c, hw = (p.x1 - p.x0) / 2, hh = (p.y1 - p.y0) / 2; return { ...p, x0: nx - hw, x1: nx + hw, y0: ny - hh, y1: ny + hh }; });
}
const med = a => { const x = [...a].sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : 0; };

// ───────────── Inclinación y cuadrícula ─────────────
// Inclinación (dy/dx) a partir de pares de palabras contiguas de una misma línea de texto. Mucho más fiable que las cabeceras.
export function estimateSlope(pieces) {
  const P = pieces.filter(p => p.t.length >= 3 && /\p{L}/u.test(p.t) && (p.c == null || p.c >= 40)).map(p => ({ x0: p.x0, x1: p.x1, xc: (p.x0 + p.x1) / 2, yc: (p.y0 + p.y1) / 2, h: p.y1 - p.y0 })), sl = [];
  for (let i = 0; i < P.length; i++) for (let j = 0; j < P.length; j++) { if (i === j) continue; const a = P[i], b = P[j]; if (b.x0 <= a.x1 || b.x0 - a.x1 > 2.2 * a.h) continue; const dx = b.xc - a.xc; if (dx < 1.5 * a.h) continue; const dy = b.yc - a.yc; if (Math.abs(dy) > 0.7 * a.h) continue; sl.push(dy / dx); }
  return sl.length >= 25 ? med(sl) : null;
}
// Datos del calendario del mes: filas de la tabla (semanas con algún día laborable) y día de cada celda
export function monthGrid(monthKey) {
  if (!monthKey) return null; const [Y, M] = monthKey.split('-').map(Number), dim = new Date(Y, M, 0).getDate(), w1 = new Date(Y, M - 1, 1, 12).getDay(), wd1 = w1 === 0 ? 7 : w1;
  const rows = []; for (let d = 1; d <= dim; d++) { const o = d + wd1 - 2, col = o % 7; if (col <= 4) rows.push(Math.floor(o / 7)); }
  if (!rows.length) return null; const r0 = Math.min(...rows), R = Math.max(...rows) - r0 + 1;
  return { dim, R, dayOf: (r, k) => { const d = (r + r0) * 7 + k - (wd1 - 2); return d >= 1 && d <= dim ? d : 0; } };
}
const runs = (arr, ok) => { const out = []; let s = -1; for (let i = 0; i < arr.length; i++) { if (ok(arr[i]) && s < 0) s = i; if (!ok(arr[i]) && s >= 0) { out.push([s, i - 1]); s = -1; } } if (s >= 0) out.push([s, arr.length - 1]); return out; };
// Líneas horizontales finas y muy oscuras dentro de una franja vertical [x0,x1]
function hLines(img, x0, x1) {
  x0 = Math.max(0, x0 | 0); x1 = Math.min(img.w, x1 | 0); const { data, w, h } = img, n = Math.max(1, x1 - x0), sample = []; for (let y = 0; y < h; y += 4) for (let x = x0; x < x1; x += 6) sample.push(data[y * w + x]);
  const base = med(sample), T = 0.45 * base, frac = new Float32Array(h);
  for (let y = 0; y < h; y++) { let c = 0; const r = y * w; for (let x = x0; x < x1; x++) if (data[r + x] < T) c++; frac[y] = c / n; }
  const maxRun = Math.max(8, Math.round(h * 0.009)); return runs(frac, v => v > 0.5).filter(([a, b]) => b - a + 1 <= maxRun).map(([a, b]) => (a + b) / 2);
}
// Cadenas candidatas de R+1 líneas con espaciado homogéneo (cabecera y pie pueden aportar líneas de más)
function chainCandidates(lines, R, H) {
  const gaps = []; for (let i = 1; i < lines.length; i++) { const g = lines[i] - lines[i - 1]; if (g > 0.04 * H && g < 0.4 * H) gaps.push(g); }
  if (!gaps.length) return []; const p = med(gaps), out = [];
  for (let i = 0; i < lines.length; i++) { const ch = [lines[i]]; let score = 0;
    for (let j = i + 1; j < lines.length && ch.length < R + 1; j++) { const g = lines[j] - ch[ch.length - 1]; if (g < 0.6 * p) continue; if (g > 1.5 * p) break; ch.push(lines[j]); score += Math.abs(g - p); }
    if (ch.length === R + 1) out.push({ ch, score }); }
  return out.sort((a, b) => a.score - b.score);
}
// ¿Cuántos números de día leídos (cuadro «digits») caen en la esquina de la celda que les corresponde según el calendario?
function dayVotes(ch, k, cols, w, mg, digits) {
  let ok = 0, bad = 0;
  for (const d of digits) { if (Math.abs(d.xc - cols[k]) > 0.5 * w) continue; for (let r = 0; r < mg.R; r++) { const h = ch[r + 1] - ch[r]; if (d.yc > ch[r] && d.yc < ch[r] + 0.4 * h) { if (mg.dayOf(r, k) === d.v) ok++; else bad++; break; } } }
  return ok - 0.5 * bad;
}
// Cuadrícula: filas por columna (robusto a la perspectiva) y bordes verticales por fila
export function findGrid(img, cols, w, mg, digits = []) {
  if (!mg || !cols || cols.length !== 5) return null; const R = mg.R, H = img.h, rows = [];
  for (let k = 0; k < 5; k++) { const cand = chainCandidates(hLines(img, cols[k] - 0.38 * w, cols[k] + 0.38 * w), R, H); if (!cand.length) { rows.push(null); continue; }
    let best = cand[0], bv = dayVotes(best.ch, k, cols, w, mg, digits); for (const c of cand.slice(1, 6)) { const v = dayVotes(c.ch, k, cols, w, mg, digits); if (v > bv + 0.5) { best = c; bv = v; } }
    rows.push(best.ch); }
  const okCols = rows.filter(Boolean).length; if (okCols < 3) return null;
  const medRow = r => med(rows.filter(Boolean).map(a => a[r]));
  for (let k = 0; k < 5; k++) if (!rows[k] || rows[k].some((y, r) => Math.abs(y - medRow(r)) > 0.03 * H)) rows[k] = Array.from({ length: R + 1 }, (_, r) => medRow(r));   // columna sin líneas fiables: se toma la mediana de las demás
  const xb = [], { data, w: W } = img;
  for (let r = 0; r < R; r++) { const row = [];
    for (let j = 0; j < 6; j++) { const kk = Math.min(j, 4), ya = Math.round(rows[kk][r] + 5), yb = Math.round(rows[kk][r + 1] - 5), exp = cols[0] - w / 2 + j * w, win = 0.16 * w; let bestX = exp, bestF = 0;
      if (yb - ya > 20) for (let x = Math.max(0, Math.round(exp - win)); x <= Math.min(W - 1, Math.round(exp + win)); x++) { let c = 0, T = 100; for (let y = ya; y <= yb; y += 2) if (data[y * W + x] < T) c++; const f = c / ((yb - ya) / 2 + 1); if (f > bestF) { bestF = f; bestX = x; } }
      row.push(bestF >= 0.55 ? bestX : exp); }
    xb.push(row); }
  return { rows, xb, R };
}

// ───────────── Lectura completa de una imagen ─────────────
const keepPiece = p => { const t = p.t; if (!t || NOISE.test(t) || /^\d{1,2}$/.test(t)) return false; if (t.length === 1 && !/[yaoeYAOE]/.test(t)) return false; if (p.c != null && p.c < 25 && !isVocab(t, p.c) && !STOP.has(strip(t).toLowerCase().replace(/[^a-z]/g, ''))) return false; return true; };
function linesOf(pieces, medH) {
  const out = [], th = medH * 0.55; for (const p of [...pieces].sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1))) { const yc = (p.y0 + p.y1) / 2, L = out[out.length - 1]; if (L && Math.abs(yc - L.y) <= th) { L.ps.push(p); L.y = L.ps.reduce((a, q) => a + (q.y0 + q.y1) / 2, 0) / L.ps.length; } else out.push({ ps: [p], y: yc }); }
  return out.map(L => [...L.ps].sort((a, b) => a.x0 - b.x0).map(p => p.t).join(' ')).filter(l => /\p{L}/u.test(l));
}

// Calidad de las líneas de una celda: palabras del vocabulario de menús (y conectores) suman; desconocidas restan; frase cortada penaliza
export function cellQuality(lines) {
  let known = 0, unknown = 0; for (const l of lines) for (const tok of l.split(' ')) { const t = strip(tok).toLowerCase().replace(/[^a-z]/g, ''); if (!t) continue; if (STOP.has(t) || VMAP.has(t)) known++; else if (t.length >= 3) unknown++; }
  const last = lines[lines.length - 1] || '', trunc = /\b(con|y|de|del|a|en|la|el|los|las|al)\s*$/i.test(last);
  const gap = lines.some(l => /\b(?:de|con|a|en|del|la|el)\s+(?:y|e|de|con|a)\b/i.test(l));     // «Tortilla de y calabacín»: falta una palabra
  return { q: known - 1.5 * unknown - (trunc ? 3 : 0) - (gap ? 3 : 0) - (lines.length ? 0 : 5), doubt: !lines.length || trunc || gap || unknown >= 2 || (known + unknown > 0 && unknown / (known + unknown) > 0.3) };
}
// recognize(img, { psm }) → Promise<[{t, c, x0, y0, x1, y1}]> con coordenadas de esa imagen. Lo aporta quien llama
// (Tesseract.js en el navegador, el programa tesseract en las pruebas).
export async function readMenu(img0, recognize, opts = {}) {
  const prog = opts.onProgress || (() => {}); const info = { moire: false, scale: 1, rotDeg: 0, S: 1, mode: '', cellsA: 0, cellsB: 0, weak: false };
  let img = stretch(img0);
  info.moire = stripeScore(img) > 10; if (info.moire) img = hblur(img);
  const long = Math.max(img.w, img.h), k = long > 2600 ? 2600 / long : long < 1800 ? 1800 / long : 1; if (k !== 1) img = resizeImg(img, k); info.scale = +k.toFixed(3);
  // Pasada A: toda la imagen, texto disperso (no supone columnas)
  prog('A', 0, 1); let wa = await recognize(img, { psm: 11 });
  let A = layoutToText(wa, {}); const okA = a => a.info.cols.length === 5 && a.info.w > 20 && (a.info.cells >= 3 || (a.info.heads || 0) >= 2);
  // Enderezado: pendiente de las líneas de texto (o, si faltan, de las cabeceras) y ajuste fino con las líneas de la cuadrícula
  const base = img, wa0 = wa, mg0 = monthGrid(A.month || opts.monthHint || null);
  const fillOf = im => { let sum = 0, n = 0; for (let i = 0; i < im.data.length; i += 97) { sum += im.data[i]; n++; } return Math.min(255, Math.round(sum / n) + 30); };
  const apply = theta => { img = deskewImg(base, theta, fillOf(base)); wa = deskewPieces(wa0, theta, base.w, base.h); A = layoutToText(wa, {}); info.rotDeg = +(theta * 180 / Math.PI).toFixed(2); };
  let theta = 0; const sl = estimateSlope(wa) ?? A.info.slope ?? 0;
  if (Math.abs(sl) > 0.004 && Math.abs(sl) < 0.2) { theta = Math.atan(sl); apply(theta); const resid = estimateSlope(wa); if (resid != null && Math.abs(resid) > 0.003) { theta += Math.atan(resid); apply(theta); } }
  for (let it = 0; it < 2 && mg0 && A.info.cols.length === 5; it++) {      // las líneas negras de la tabla dan la inclinación exacta
    const g1 = findGrid(img, A.info.cols, A.info.w, mg0, wa.filter(p => /^\d{1,2}$/.test(p.t) && (p.c == null || p.c >= 50)).map(p => ({ v: +p.t, xc: (p.x0 + p.x1) / 2, yc: (p.y0 + p.y1) / 2 }))); if (!g1) break; const xs = A.info.cols; let num = 0, den = 0;
    for (let r = 0; r <= mg0.R; r++) { const ys = g1.rows.map(c => c[r]), mx = xs.reduce((a, b) => a + b) / 5, my = ys.reduce((a, b) => a + b) / 5; xs.forEach((x, k) => { num += (x - mx) * (ys[k] - my); den += (x - mx) ** 2; }); }
    const ms = den ? num / den : 0; if (Math.abs(ms) < 0.0025 || Math.abs(ms) > 0.08) break; theta += Math.atan(ms); apply(theta);
  }
  info.cellsA = A.info.cells; const month = A.month || opts.monthHint || null; if (opts.debug) info.A = A.info;
  if (!okA(A)) { info.weak = true; return { text: A.text, month, info }; }
  // Pasada B: cada columna por separado y ampliada hasta que el texto mida ≈ 36 px
  const medH = med(wa.filter(p => p.t.length >= 3).map(p => p.y1 - p.y0)) || 18; const S = Math.round(Math.min(3.5, Math.max(1, 36 / medH)) * 2) / 2; info.S = S;
  const digits = wa.filter(p => /^\d{1,2}$/.test(p.t) && (p.c == null || p.c >= 50)).map(p => ({ v: +p.t, xc: (p.x0 + p.x1) / 2, yc: (p.y0 + p.y1) / 2 })), mg = monthGrid(month), grid = findGrid(img, A.info.cols, A.info.w, mg, digits); info.mode = grid ? 'cuadrícula' : 'columnas'; if (opts.debug) info.grid = grid;
  const cols = A.info.cols, w = A.info.w, pad = grid ? 0.07 * w + 10 : 12;
  const top = Math.max(0, grid ? Math.min(...grid.rows.map(r => r[0])) + 3 : (A.info.top ?? 0) + 2), bottom = Math.min(img.h, grid ? Math.max(...grid.rows.map(r => r[mg.R])) - 3 : (A.info.footY ?? img.h) - 4), wordsB = [];
  for (let i = 0; i < 5; i++) {
    prog('B', i, 5); const cx0 = grid ? Math.min(...grid.xb.map(r => r[i])) : cols[i] - w / 2, cx1 = grid ? Math.max(...grid.xb.map(r => r[i + 1])) : cols[i] + w / 2;
    const x0 = Math.round(cx0 - pad), crop = resizeImg(cropImg(img, x0, top, Math.round(cx1 + pad), bottom), S), ox = Math.max(0, x0), oy = Math.max(0, Math.round(top));
    for (const p of await recognize(crop, { psm: 6 })) { const q = { ...p, k: i, x0: (p.x0 / S) + ox, x1: (p.x1 / S) + ox, y0: (p.y0 / S) + oy, y1: (p.y1 / S) + oy }; if (grid || Math.abs((q.x0 + q.x1) / 2 - cols[i]) <= w / 2 + 8) wordsB.push(q); }
  }
  const fix = l => (/^\d{1,2}$/.test(l) ? l : fixOcrLine(l)); let cellLines = null;
  if (grid) {   // cada palabra va a la celda (fila, columna) donde cae; el día sale del calendario, no del OCR
    const out = []; let cellsFound = 0, refined = 0;
    for (let r = 0; r < mg.R; r++) for (let kc = 0; kc < 5; kc++) { const day = mg.dayOf(r, kc); if (!day) continue;
      const xl = grid.xb[r][kc] + 3, xr = grid.xb[r][kc + 1] - 3, yt = grid.rows[kc][r] + 3, yb = grid.rows[kc][r + 1] - 3;
      const ps = wordsB.filter(p => p.k === kc).map(p => ({ ...p, t: cleanTok(p.t) })).filter(p => { const xc = (p.x0 + p.x1) / 2, yc = (p.y0 + p.y1) / 2; return xc >= xl && xc <= xr && yc >= yt && yc <= yb && keepPiece(p); });
      let lines = linesOf(ps.map(p => (p.c != null && p.c < 50 ? { ...p, t: fixWord(p.t, p.c) } : p)), medH).map(fix);
      let q0 = cellQuality(lines);
      {   // segunda opinión gratuita: lo que la pasada A (imagen completa) leyó dentro de esta misma celda
        const pa = wa.map(p => ({ ...p, t: cleanTok(p.t) })).filter(p => { const xc = (p.x0 + p.x1) / 2, yc = (p.y0 + p.y1) / 2; return xc >= xl && xc <= xr && yc >= yt && yc <= yb && keepPiece(p); });
        const la = linesOf(pa.map(p => (p.c != null && p.c < 50 ? { ...p, t: fixWord(p.t, p.c) } : p)), medH).map(fix), qa = cellQuality(la);
        if (la.length && qa.q > q0.q) { lines = la; q0 = qa; info.fromA = (info.fromA || 0) + 1; } }
      if (q0.doubt && !opts.noRefine) {   // 2.ª lectura solo de esta celda, más ampliada
        const S2 = Math.min(4, Math.max(S + 1, 3)); prog('C', refined++, 0);
        const crop = resizeImg(cropImg(img, xl - 2, yt, xr + 2, yb), S2); const px = Math.max(0, Math.round(xl - 2)), py = Math.max(0, Math.round(yt));
        const rp = (await recognize(crop, { psm: 6 })).map(p => ({ ...p, t: cleanTok(p.t), x0: p.x0 / S2 + px, x1: p.x1 / S2 + px, y0: p.y0 / S2 + py, y1: p.y1 / S2 + py })).filter(keepPiece);
        const alt = linesOf(rp.map(p => (p.c != null && p.c < 50 ? { ...p, t: fixWord(p.t, p.c) } : p)), medH).map(fix);
        if (cellQuality(alt).q > q0.q) { lines = alt; info.refinedCells = (info.refinedCells || 0) + 1; } }
      if (lines.length) cellsFound++; out.push({ day, lines }); }
    info.cellsB = cellsFound; cellLines = out.sort((a, b) => a.day - b.day).flatMap(c => [c.day + ':', ...c.lines]);
  }
  if (!cellLines) { const B = layoutToText(wordsB.map(q => ({ ...q, x0: q.x0 * S, x1: q.x1 * S, y0: q.y0 * S, y1: q.y1 * S })), { cols: cols.map(x => x * S), w: w * S, month }); info.cellsB = B.info.cells; cellLines = (B.info.cells >= A.info.cells ? B.parts.cells : A.parts.cells).map(fix); }
  let foot = A.parts.foot.map(fixOcrLine);
  if (grid) {   // el pie («alérgicos…», «todos los días toman fruta…») se lee aparte y ampliado: en fotos pequeñas la pasada A lo pierde
    const yb = Math.round(Math.max(...grid.rows.map(r => r[mg.R])) + 4), pitch = (grid.rows[0][mg.R] - grid.rows[0][0]) / mg.R, y1 = Math.min(img.h, Math.round(yb + 1.7 * pitch));
    if (y1 - yb > 30) { prog('F', 0, 1); const S3 = Math.min(3, Math.max(1.5, S)); const fp = (await recognize(resizeImg(cropImg(img, 0, yb, img.w, y1), S3), { psm: 6 })).filter(p => p.c == null || p.c >= 30);
      const fl = linesOf(fp.map(p => ({ ...p, y0: p.y0 / S3, y1: p.y1 / S3, x0: p.x0 / S3, x1: p.x1 / S3 })), medH).map(fixOcrLine); if (fl.length) foot = ['§pie§', ...fl, ...foot]; }
  }
  const text = [A.parts.title, ...cellLines, ...foot].filter(Boolean).join('\n');
  return { text, month: month || detectMonth(text), info };
}
