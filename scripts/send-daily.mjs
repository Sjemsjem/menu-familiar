// Envía la notificación diaria de Menú Familiar (Web Push).
// Lo ejecuta GitHub Actions (.github/workflows/notificacion-diaria.yml) cada pocos minutos por la mañana:
//   1. Entra en Firebase con acceso anónimo y el código de la familia (secreto FAMILY_CODE).
//   2. Mira qué móviles tienen la notificación activada y a cuáles les toca ya (hora elegida en cada móvil).
//   3. Compone el mensaje con el MISMO código que la app (js/notify.js) y lo envía.
//   4. Anota la fecha de envío para no repetirlo ese día.
// Si un móvil se retrasa (GitHub puede tardar unos minutos), se envía en la siguiente ejecución, hasta 3 h después de su hora.
import { composeDaily } from '../js/notify.js';
import { addDays } from '../js/util.js';

const ENDPOINT = 'https://firestore.googleapis.com/v1';
export const WINDOW_MIN = 180;

// Fecha y hora actuales en Madrid (respeta el horario de verano)
export function madridNow(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute };
}
export function isDue(time, nowMin, windowMin = WINDOW_MIN) { const m = /^(\d{1,2}):(\d{2})$/.exec(time || '07:00'); if (!m) return false; const t = +m[1] * 60 + +m[2]; return nowMin >= t && nowMin < t + windowMin; }

// Firestore REST devuelve los valores con tipo; esto los convierte en objetos normales
export function fromFs(v) {
  if (v == null) return null;
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue; if ('nullValue' in v) return null; if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFs);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fromFs(x)]));
  return null;
}
const docOf = d => ({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, fromFs(x)])) });

export async function run({ cfg, family, fetchFn = fetch, send, now = new Date(), force = false, log = console.log }) {
  const t = madridNow(now); const out = { date: t.date, sent: 0, skipped: 0, removed: 0, errors: 0 };
  const base = `${ENDPOINT}/projects/${cfg.projectId}/databases/(default)/documents/families/${family}`;
  const su = await fetchFn(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${cfg.apiKey}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
  if (!su.ok) throw new Error(`No se pudo entrar en Firebase (${su.status}). ¿Está activado el acceso «Anónimo» y es correcta la apiKey de firebase-config.js? ${await su.text()}`);
  const token = (await su.json()).idToken; const H = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const list = async coll => { const all = []; let pt = ''; do { const r = await fetchFn(`${base}/${coll}?pageSize=300${pt ? '&pageToken=' + encodeURIComponent(pt) : ''}`, { headers: H }); if (!r.ok) throw new Error(`No se pudo leer «${coll}» (${r.status}). ¿Es correcto el secreto FAMILY_CODE y están publicadas las reglas? ${await r.text()}`); const j = await r.json(); all.push(...(j.documents || []).map(docOf)); pt = j.nextPageToken || ''; } while (pt); return all; };
  const push = await list('push'); const settings = await list('settings'); const vapid = settings.find(d => d.id === 'push');
  const devices = push.filter(d => d.enabled && d.sub && d.sub.endpoint);
  log(`${t.date} ${String(Math.floor(t.min / 60)).padStart(2, '0')}:${String(t.min % 60).padStart(2, '0')} (Madrid) · ${devices.length} móvil(es) con notificación activada`);
  if (!vapid?.pub || !vapid?.priv) { log('Aún no hay claves de notificación: activa la notificación desde la app.'); return out; }
  const due = devices.filter(d => d.vapid === vapid.pub && d.lastSent !== t.date && (force || isDue(d.time, t.min)));
  out.skipped = devices.length - due.length;
  if (!due.length) { log('Nada que enviar ahora.'); return out; }
  const [plans, menusL] = await Promise.all([list('plans'), list('menus')]); const menus = Object.fromEntries(menusL.map(m => [m.id, m]));
  const plan = plans.find(p => t.date >= p.start && t.date <= addDays(p.start, p.n - 1));
  if (!plan) { log(`No hay menú que cubra ${t.date}: no se envía nada.`); return out; }
  for (const d of due) {
    const msg = composeDaily({ date: t.date, plan, menus, prefs: d });
    if (msg.empty && !force) { log(`«${d.name || d.id}»: no hay nada que mostrar con sus ajustes; se omite.`); out.skipped++; continue; }
    try {
      await send(d.sub, JSON.stringify({ title: msg.title, body: msg.body, tag: 'menu-diario', url: './#hoy' }), vapid);
      const pr = await fetchFn(`${base}/push/${encodeURIComponent(d.id)}?updateMask.fieldPaths=lastSent`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { lastSent: { stringValue: t.date } } }) });
      if (!pr.ok) log(`Aviso: enviado, pero no se pudo anotar la fecha (${pr.status}).`);
      out.sent++; log(`✔ Enviada a «${d.name || d.id}»: ${msg.title}`);
    } catch (e) {
      if (e && (e.statusCode === 404 || e.statusCode === 410)) { await fetchFn(`${base}/push/${encodeURIComponent(d.id)}`, { method: 'DELETE', headers: H }); out.removed++; log(`«${d.name || d.id}»: la suscripción ya no existe (${e.statusCode}); se retira. Vuelve a activarla desde ese móvil.`); }
      else { out.errors++; log(`✖ Error enviando a «${d.name || d.id}»: ${e?.statusCode || ''} ${e?.body || e?.message || e}`); }
    }
  }
  return out;
}

async function main() {
  const cfg = (await import('../firebase-config.js')).default; if (!cfg) throw new Error('firebase-config.js no está rellenado.');
  const family = (process.env.FAMILY_CODE || '').trim(); if (!family) throw new Error('Falta el secreto FAMILY_CODE (Settings → Secrets and variables → Actions).');
  const webpush = (await import('web-push')).default;
  const subject = process.env.PUSH_SUBJECT || 'mailto:menu-familiar@users.noreply.github.com';
  const send = (sub, payload, v) => webpush.sendNotification(sub, payload, { TTL: 6 * 3600, urgency: 'high', vapidDetails: { subject, publicKey: v.pub, privateKey: v.priv } });
  const r = await run({ cfg, family, send, force: /^(1|true)$/i.test(process.env.FORCE || '') });
  console.log(JSON.stringify(r)); if (r.errors) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main().catch(e => { console.error('✖', e.message); process.exit(1); });
