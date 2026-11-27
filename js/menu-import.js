// Importación del menú escolar desde PDF, foto de la cámara o imagen de la galería.
//  · PDF con texto  → se lee la capa de texto con sus posiciones (pdf.js) y se reconstruye la tabla por columnas.
//  · Foto / imagen  → OCR en ESPAÑOL (Tesseract.js) con el motor de ocr-core.js: contraste, quitar moiré, enderezar,
//                     localizar la cuadrícula, leer cada columna y repasar las celdas dudosas.
// El texto resultante se pasa al intérprete de dishes.js y el menú queda cargado para revisarlo día a día.
// Las librerías de lectura se descargan de Internet (jsDelivr) la primera vez que se usan.
import { detectMonth } from './dishes.js';
import { layoutToText, readMenu, grayImg } from './ocr-core.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
// Fuentes del modelo de ESPAÑOL, por orden. `undefined` = la de Tesseract.js (jsDelivr, @tesseract.js-data/spa, modelo «best»).
const SPA_SOURCES = [undefined, 'https://tessdata.projectnaptha.com/4.0.0'];
const MONTHS = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const hasWin = typeof window !== 'undefined' && typeof document !== 'undefined';
const mf = () => (hasWin ? window.__mf : null);
function status(state, msg, p) { const m = mf(); if (!m) return; m.ui.ocr = { state, msg, p: p || 0 }; m.render(true); }
function setPct(p) { const el = document.getElementById('ocrp'); if (el) el.textContent = p + '%'; }
function loadScript(src, ready) { return new Promise((res, rej) => { if (ready()) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo descargar el lector (' + src.split('/')[4] + '). Comprueba la conexión a Internet e inténtalo de nuevo')); document.head.appendChild(s); }); }

// ───────────── Lector OCR en español ─────────────
let curStep = '';
async function spanishWorker() {
  await loadScript(TESS, () => window.Tesseract);
  let lastErr = null;
  for (const langPath of SPA_SOURCES) {
    let w = null;
    try {
      w = await window.Tesseract.createWorker('spa', 1, { ...(langPath ? { langPath } : {}), cacheMethod: 'write', logger: m => { if (m.status === 'recognizing text') setPct(Math.round(m.progress * 100)); } });
      await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
      return w;
    } catch (e) { lastErr = e; try { await w?.terminate(); } catch { /* nada */ } }
  }
  // Nunca se lee con otro idioma por detrás: sin el modelo español, se avisa.
  throw new Error('No se pudo cargar el idioma español del lector (' + String(lastErr?.message || lastErr || 'sin detalle') + '). Necesita Internet la primera vez; después queda guardado en el móvil');
}
function toCanvas(img) { const c = document.createElement('canvas'); c.width = img.w; c.height = img.h; const x = c.getContext('2d'); const id = x.createImageData(img.w, img.h), d = id.data; for (let i = 0, j = 0; i < img.data.length; i++, j += 4) { const v = img.data[i]; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; } x.putImageData(id, 0, 0); return c; }
function wordsOf(data) {
  const out = []; const push = w => { const t = (w.text || '').trim(); if (t && w.bbox) out.push({ t, c: w.confidence, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }); };
  if (data.words && data.words.length) data.words.forEach(push);
  else if (data.tsv) for (const l of data.tsv.split('\n')) { const c = l.split('\t'); if (c.length >= 12 && c[0] === '5' && c[11].trim()) out.push({ t: c[11].trim(), c: +c[10], x0: +c[6], y0: +c[7], x1: +c[6] + +c[8], y1: +c[7] + +c[9] }); }
  return out;
}
const recognizer = worker => async (img, { psm }) => { await worker.setParameters({ tessedit_pageseg_mode: String(psm) }); const { data } = await worker.recognize(toCanvas(img)); return wordsOf(data); };
const STEPS = { A: 'Leyendo el menú… (1/3: imagen completa)', B: 'Leyendo el menú… (2/3: columnas)', C: 'Repasando celdas dudosas… (3/3)', F: 'Leyendo el pie de página… (3/3)' };
const onProgress = (stage, i, n) => { const m = mf(); if (!m) return; const msg = STEPS[stage] + (stage === 'B' ? ` ${i + 1}/${n}` : ''); if (msg !== curStep) { curStep = msg; status('work', msg, 0); } };

async function grayFromBlob(blob) {   // imagen → escala de grises (la orientación EXIF la aplica el navegador)
  const bmp = await createImageBitmap(blob); const long = Math.max(bmp.width, bmp.height), k = long > 3200 ? 3200 / long : 1, w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h);
  const px = x.getImageData(0, 0, w, h).data, g = new Uint8ClampedArray(w * h); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = Math.round(.299 * px[i] + .587 * px[i + 1] + .114 * px[i + 2]);
  try { bmp.close(); } catch { /* nada */ } return grayImg(g, w, h);
}
async function ocrGray(img, monthHint) {
  status('loading', 'Cargando el lector en español… (la primera vez tarda un poco)'); const worker = await spanishWorker();
  try { curStep = ''; return await readMenu(img, recognizer(worker), { monthHint, onProgress }); } finally { try { await worker.terminate(); } catch { /* nada */ } }
}
async function fromImage(file, monthHint) { status('loading', 'Preparando la imagen…'); return ocrGray(await grayFromBlob(file), monthHint); }

// ───────────── PDF ─────────────
async function fromPdf(file, monthHint) {
  status('loading', 'Abriendo el PDF…');
  await loadScript(PDFJS, () => window.pdfjsLib); window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let best = null;
  for (let n = 1; n <= Math.min(doc.numPages, 6); n++) {
    const page = await doc.getPage(n); const vp = page.getViewport({ scale: 1 }); const tc = await page.getTextContent();
    const pieces = tc.items.filter(i => i.str && i.str.trim()).map(i => { const h = Math.abs(i.transform[3]) || i.height || 10; const base = vp.height - i.transform[5]; return { t: i.str, x0: i.transform[4], x1: i.transform[4] + (i.width || 0), y0: base - h, y1: base }; });
    const r = layoutToText(pieces); if (!best || r.info.cells > best.info.cells) best = r; if (r.info.cells >= 3) break;
  }
  if (best && best.info.cells >= 3) return { text: best.text, month: best.month, info: { mode: 'texto del PDF', cells: best.info.cells } };
  // PDF escaneado (sin capa de texto): se dibuja la primera página y se lee como una imagen
  status('loading', 'El PDF no tiene texto seleccionable; leyéndolo como imagen…');
  const page = await doc.getPage(1); const vp = page.getViewport({ scale: 2.6 }); const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  const x = cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); await page.render({ canvasContext: x, viewport: vp }).promise;
  const px = x.getImageData(0, 0, cv.width, cv.height).data, g = new Uint8ClampedArray(cv.width * cv.height); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = Math.round(.299 * px[i] + .587 * px[i + 1] + .114 * px[i + 2]);
  return ocrGray(grayImg(g, cv.width, cv.height), monthHint);
}

async function applyResult(res, hinted) {
  const m = mf(); const now = new Date(); const month = res.month || hinted || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  m.ui.escMonth = month; m.ui.menuText = res.text; if (location.hash !== '#escuela/' + month) location.hash = '#escuela/' + month;
  await m.act('school-parse', {}, null, null);
  const days = m.S.menus?.[month]?.days || {}; const n = Object.keys(days).length; const [y, mo] = month.split('-').map(Number);
  const noMonth = !res.month ? ' No he encontrado el mes en el título; he usado el que estaba abierto.' : '';
  m.ui.ocr = n ? { state: 'done', msg: `Menú de ${MONTHS[mo]} ${y} leído: ${n} días. Revisa cada día —sobre todo los marcados con ⚠— y corrige lo que haga falta.${noMonth}` }
    : { state: 'err', msg: 'No he podido reconocer ningún día en el archivo. Prueba con el PDF, con una foto más recta y con buena luz (a ser posible 1600 px o más), o escribe el texto a mano' };
  m.render(true);
}
export async function importFile(file) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''); const hinted = mf()?.ui?.escMonth || null;
  try { await applyResult(isPdf ? await fromPdf(file, hinted) : await fromImage(file, hinted), hinted); }
  catch (e) { console.error(e); status('err', String(e.message || e)); }
}

// ───────────── Integración con la pantalla «Menú del cole» ─────────────
function patchSchoolView() {
  const f = document.getElementById('menuFile'); if (!f || f.dataset.mf) return; f.dataset.mf = '1';
  f.accept = 'image/*,application/pdf,.pdf';
  const lab = document.querySelector('label[for="menuFile"]'); if (lab) lab.textContent = '🖼️ Galería o PDF';
  const cam = document.createElement('input'); cam.type = 'file'; cam.id = 'menuCam'; cam.accept = 'image/*'; cam.setAttribute('capture', 'environment'); cam.style.display = 'none'; f.after(cam);
  const lab2 = document.createElement('label'); lab2.className = 'btn'; lab2.htmlFor = 'menuCam'; lab2.style.textAlign = 'center'; lab2.textContent = '📸 Hacer foto'; (lab || f).after(lab2);
  const ex = document.querySelector('[data-act="school-example"]'); if (ex) ex.style.gridColumn = '1 / -1';
  for (const p of document.querySelectorAll('p.sub')) if (p.textContent.includes('Los PDF no se leen') || p.textContent.includes('Sube el PDF del menú')) p.textContent = 'Sube el PDF del menú (es lo más fiable), haz una foto con la cámara o elige una imagen de la galería. Para la foto: móvil en horizontal, la tabla entera, recta y con buena luz. Se lee el menú completo del mes y queda listo para revisar. Los alérgenos y el pan no se tienen en cuenta.';
}
if (hasWin) {
  document.addEventListener('change', e => { const el = e.target; if (el && (el.id === 'menuFile' || el.id === 'menuCam')) { e.stopPropagation(); const f = el.files && el.files[0]; el.value = ''; if (f) importFile(f); } }, true);
  let queued = false; const run = () => { queued = false; try { patchSchoolView(); } catch (e) { console.warn(e); } };
  const start = () => { const root = document.getElementById('app'); if (!root) return; new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } }).observe(root, { childList: true, subtree: true }); run(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.__menuImport = { importFile, layoutToText, readMenu, detectMonth };
}
