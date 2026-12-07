'use strict';
/*
 * Taher & Aya — wedding invitation + guest management server
 * Express + SQLite (built-in node:sqlite). All data lives in DATA_DIR (database + uploads).
 */
const express = require('express');
const { DatabaseSync } = require('node:sqlite'); // built into Node.js 22.13+ — no native build step
const multer = require('multer');
const sharp = require('sharp');
const XLSX = require('xlsx');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const defaults = require('./defaults');

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const PUBLIC_DIR = path.join(__dirname, 'public');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ------------------------------------------------------------------ DB */
const db = new DatabaseSync(path.join(DATA_DIR, 'wedding.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
const transaction = (fn) => { db.exec('BEGIN'); try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } };
db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS guests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'aya',
  seats INTEGER NOT NULL DEFAULT 1,
  phone TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  personalize INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  first_opened_at TEXT, last_opened_at TEXT,
  open_count INTEGER NOT NULL DEFAULT 0,
  curtain_opened_at TEXT,
  rsvp_status TEXT NOT NULL DEFAULT 'pending',
  rsvp_name TEXT, rsvp_count INTEGER NOT NULL DEFAULT 0, rsvp_message TEXT,
  rsvp_at TEXT, rsvp_updated_at TEXT, rsvp_source TEXT
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guest_id INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  ts TEXT NOT NULL,
  day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ev_type ON events(type);
CREATE INDEX IF NOT EXISTS ev_day ON events(day);
`);
// v2: per-guest language (en / ar)
if (!db.prepare('PRAGMA table_info(guests)').all().some((c) => c.name === 'lang')) db.exec("ALTER TABLE guests ADD COLUMN lang TEXT NOT NULL DEFAULT 'en'");

const getSetting = (k, fallback = null) => {
  const r = db.prepare('SELECT value FROM settings WHERE key=?').get(k);
  return r ? JSON.parse(r.value) : fallback;
};
const setSetting = (k, v) =>
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, JSON.stringify(v));

// Deep-merge saved content over defaults so new fields added later always exist.
function mergeDefaults(def, val) {
  if (Array.isArray(def)) return Array.isArray(val) ? val : def;
  if (def && typeof def === 'object') {
    const out = {};
    const v = val && typeof val === 'object' && !Array.isArray(val) ? val : {};
    for (const k of new Set([...Object.keys(def), ...Object.keys(v)])) out[k] = k in def ? mergeDefaults(def[k], v[k]) : v[k];
    return out;
  }
  return val === undefined || val === null ? def : val;
}
if (!getSetting('content_published')) setSetting('content_published', defaults);
if (!getSetting('content_draft')) setSetting('content_draft', getSetting('content_published'));
const published = () => mergeDefaults(defaults, getSetting('content_published'));
const draft = () => mergeDefaults(defaults, getSetting('content_draft'));

/* ---------------------------------------------------------------- auth */
let SECRET = process.env.SESSION_SECRET || getSetting('session_secret');
if (!SECRET) { SECRET = crypto.randomBytes(32).toString('hex'); setSetting('session_secret', SECRET); }

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
function checkPassword(pw, stored) {
  if (!stored || typeof pw !== 'string') return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 64);
  const ref = Buffer.from(hash, 'hex');
  return ref.length === test.length && crypto.timingSafeEqual(ref, test);
}
if (!getSetting('admin_hash') || process.env.RESET_ADMIN_PASSWORD === '1') {
  let pw = process.env.ADMIN_PASSWORD;
  if (!pw) {
    pw = crypto.randomBytes(9).toString('base64url');
    console.log('\n==============================================\n  No ADMIN_PASSWORD set. Generated one:\n  ' + pw + '\n  Change it from the dashboard → Settings.\n==============================================\n');
  }
  setSetting('admin_hash', hashPassword(pw));
}

const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
function makeSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 1000 * 60 * 60 * 24 * 14, v: getSetting('admin_hash').slice(0, 8) })).toString('base64url');
  return payload + '.' + sign(payload);
}
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function isAdmin(req) {
  const c = parseCookies(req).wsess;
  if (!c) return false;
  const [payload, sig] = c.split('.');
  if (!payload || !sig) return false;
  const good = sign(payload);
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return false;
  try {
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString());
    // session is invalidated when the password changes
    return p.exp > Date.now() && p.v === getSetting('admin_hash').slice(0, 8);
  } catch { return false; }
}
function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Not signed in' });
  // CSRF guard: state-changing admin calls must carry a custom header (browsers block it cross-site)
  if (req.method !== 'GET' && req.get('X-Admin') !== '1') return res.status(403).json({ error: 'Bad request origin' });
  next();
}

/* ----------------------------------------------------------- helpers */
const nowIso = () => new Date().toISOString();
const cairoDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d); // YYYY-MM-DD
const newToken = () => crypto.randomBytes(12).toString('base64url');
const clampInt = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const CATS = ['aya', 'taher', 'general'];
const normLang = (l) => (/^(ar|arabic|عرب|ع)/i.test(String(l || '').trim()) ? 'ar' : 'en');
const normCat = (c) => {
  const s = String(c || '').toLowerCase();
  if (s.includes('taher') || s.includes('groom')) return 'taher';
  if (s.includes('general')) return 'general';
  return 'aya';
};
const guestByToken = (t) => (t && typeof t === 'string' && t.length < 64 ? db.prepare('SELECT * FROM guests WHERE token=?').get(t) : null);
const logEvent = (guestId, type) => db.prepare('INSERT INTO events(guest_id,type,ts,day) VALUES(?,?,?,?)').run(guestId || null, type, nowIso(), cairoDay());

// Cairo wall-clock time -> UTC Date (handles Egypt's DST rules via Intl)
function cairoToUtc(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '00:00').split(':').map(Number);
  let guess = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess));
    const g = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const asUtc = Date.UTC(+g.year, +g.month - 1, +g.day, +g.hour, +g.minute);
    guess += Date.UTC(y, m - 1, d, hh, mm) - asUtc;
  }
  return new Date(guess);
}
function rsvpClosed(content) {
  if (!content.rsvp.closeAfterDeadline || !content.event.rsvpDeadline) return false;
  return cairoDay() > content.event.rsvpDeadline;
}
function publicGuest(g) {
  if (!g) return null;
  return {
    name: g.name, seats: g.seats, personalize: !!g.personalize, lang: g.lang || 'en',
    rsvp: { status: g.rsvp_status, name: g.rsvp_name, count: g.rsvp_count, message: g.rsvp_message, at: g.rsvp_updated_at || g.rsvp_at },
  };
}

// tiny in-memory rate limiter
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key) || { n: 0, reset: now + windowMs };
  if (now > b.reset) { b.n = 0; b.reset = now + windowMs; }
  b.n++; buckets.set(key, b);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now > v.reset) buckets.delete(k);
  return b.n > max;
}
const ipOf = (req) => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

/* ---------------------------------------------------------------- app */
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'self'; frame-src https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self'",
  });
  next();
});

// static assets
app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets'), { maxAge: '7d' }));
app.use('/fonts', express.static(path.join(__dirname, 'node_modules/@fontsource'), { maxAge: '30d' }));
app.get('/vendor/chart.js', (req, res) => res.sendFile(path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js')));
app.get('/vendor/xlsx.js', (req, res) => res.sendFile(path.join(__dirname, 'node_modules/xlsx/dist/xlsx.full.min.js')));
app.use('/media', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, fallthrough: false }));

/* ----- invitation page (server injects Open Graph tags for WhatsApp previews) */
const indexTpl = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pickLang = (req, guest, c) => (['ar', 'en'].includes(req.query.lang) ? req.query.lang : guest ? guest.lang || 'en' : c.defaultLang === 'ar' ? 'ar' : 'en');
const toArDigits = (x) => String(x).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
function renderInvite(req, res, guest, forceLang) {
  const c = published();
  const lang = forceLang || pickLang(req, guest, c);
  const ar = lang === 'ar';
  const A = (sec, k) => (ar && c.ar && c.ar[sec] && c.ar[sec][k]) || c[sec][k];
  const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const names = ar ? `${A('couple', 'groom')} و${A('couple', 'bride')}` : `${c.couple.groom} & ${c.couple.bride}`;
  const personal = guest && guest.personalize && c.personalization.enabled;
  const title = ar ? (personal ? `إلى ${guest.name} — دعوة زفاف ${names}` : `حفل زفاف ${names}`)
    : (personal ? `${guest.name} — you're invited · ${names}` : `The Wedding of ${names}`);
  const d = new Date(c.event.date + 'T12:00:00Z');
  const date = d.toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const desc = `${date} · ${A('event', 'venue')}، ${A('event', 'address')}`.replace(/، /, ar ? '، ' : ', ');
  const og = c.decor.ogImage ? `${base}/media/${c.decor.ogImage}` : `${base}/assets/og.jpg`;
  const html = indexTpl
    .replace('<html lang="en">', `<html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}">`)
    .replace(/__TITLE__/g, esc(title))
    .replace(/__DESC__/g, esc(desc))
    .replace(/__OGIMAGE__/g, esc(og))
    .replace(/__URL__/g, esc(base + req.originalUrl.split('?')[0]))
    .replace('__THEME__', esc(c.theme.burgundy));
  res.set('Cache-Control', 'no-store').type('html').send(html);
}
app.get('/', (req, res) => renderInvite(req, res, null));
app.get('/ar', (req, res) => renderInvite(req, res, null, 'ar'));
app.get('/en', (req, res) => renderInvite(req, res, null, 'en'));
app.get('/i/:token', (req, res) => renderInvite(req, res, guestByToken(req.params.token)));
app.get('/admin', (req, res) => res.set('Cache-Control', 'no-store').sendFile(path.join(PUBLIC_DIR, 'admin.html')));

/* ----- public API */
app.get('/api/invite', (req, res) => {
  const preview = req.query.preview === '1' && isAdmin(req);
  const content = preview ? draft() : published();
  const guest = guestByToken(req.query.token);
  res.set('Cache-Control', 'no-store').json({
    content, preview, guest: publicGuest(guest), invalidToken: !!req.query.token && !guest,
    rsvpClosed: rsvpClosed(content), start: cairoToUtc(content.event.date, content.event.start).toISOString(),
    end: cairoToUtc(content.event.date, content.event.end).toISOString(),
  });
});

app.post('/api/track', (req, res) => {
  const type = req.body && req.body.type;
  if (!['view', 'open'].includes(type)) return res.status(400).json({ error: 'bad type' });
  if (isAdmin(req) || req.body.preview) return res.json({ ok: true, skipped: 'admin' }); // don't count your own testing
  if (limited('t:' + ipOf(req), 120, 60_000)) return res.status(429).json({ error: 'slow down' });
  const g = guestByToken(req.body.token);
  const t = nowIso();
  if (type === 'view') {
    if (g) db.prepare('UPDATE guests SET open_count=open_count+1, first_opened_at=COALESCE(first_opened_at,?), last_opened_at=? WHERE id=?').run(t, t, g.id);
    logEvent(g && g.id, g ? 'view' : 'view_general');
  } else {
    if (g) db.prepare('UPDATE guests SET curtain_opened_at=COALESCE(curtain_opened_at,?) WHERE id=?').run(t, g.id);
    logEvent(g && g.id, g ? 'open' : 'open_general');
  }
  res.json({ ok: true });
});

const RSVP_AR = {
  'Too many attempts — please try again in a few minutes.': 'محاولات كثيرة — يُرجى المحاولة بعد دقائق.',
  'RSVP is not open.': 'تأكيد الحضور غير متاح حاليًا.',
  'The RSVP deadline has passed. Please contact the couple directly.': 'انتهى موعد تأكيد الحضور. يُرجى التواصل مع العروسين مباشرة.',
  'Please enter your name.': 'يُرجى كتابة الاسم.',
  'Please choose whether you will attend.': 'يُرجى اختيار ما إذا كنتم ستحضرون.',
  'This invitation link is not valid. Please check the link you received.': 'رابط الدعوة غير صالح. يُرجى التأكد من الرابط الذي وصلكم.',
  'Please use the personal invitation link you received to respond.': 'يُرجى الرد من خلال رابط الدعوة الخاص الذي وصلكم.',
  'Your response has already been recorded. Please contact the couple to change it.': 'تم تسجيل ردكم بالفعل. يُرجى التواصل مع العروسين لتعديله.',
  'Please choose how many guests will attend.': 'يُرجى اختيار عدد الحضور.',
};
app.post('/api/rsvp', (req, res, next) => {
  if ((req.body || {}).lang === 'ar') {
    const json = res.json.bind(res);
    res.json = (o) => {
      if (o && o.error) o.error = RSVP_AR[o.error] || (/reserved seat/.test(o.error) ? `دعوتكم تشمل ${toArDigits(o.error.match(/\d+/)[0])} من المقاعد المحجوزة.` : o.error);
      return json(o);
    };
  }
  next();
});
app.post('/api/rsvp', (req, res) => {
  if (limited('r:' + ipOf(req), 60, 10 * 60_000)) return res.status(429).json({ error: 'Too many attempts — please try again in a few minutes.' });
  const c = published();
  if (!c.sections.rsvp) return res.status(403).json({ error: 'RSVP is not open.' });
  if (rsvpClosed(c)) return res.status(403).json({ error: 'The RSVP deadline has passed. Please contact the couple directly.' });
  const b = req.body || {};
  const name = str(b.name, 120);
  const status = b.status === 'accepted' ? 'accepted' : b.status === 'declined' ? 'declined' : null;
  const message = str(b.message, 1000);
  if (!name) return res.status(400).json({ error: 'Please enter your name.' });
  if (!status) return res.status(400).json({ error: 'Please choose whether you will attend.' });

  let g = guestByToken(b.token);
  if (b.token && !g) return res.status(404).json({ error: 'This invitation link is not valid. Please check the link you received.' });
  if (!g) {
    if (!c.rsvp.allowGeneral) return res.status(403).json({ error: 'Please use the personal invitation link you received to respond.' });
    // general-link respondents become their own guest record so they can update later
    const token = newToken();
    db.prepare('INSERT INTO guests(token,name,category,seats,created_at,personalize,first_opened_at,last_opened_at,open_count,lang) VALUES(?,?,?,?,?,0,?,?,1,?)')
      .run(token, name, 'general', c.rsvp.generalMaxSeats, nowIso(), nowIso(), nowIso(), normLang(b.lang));
    g = guestByToken(token);
  } else if (g.rsvp_status !== 'pending' && !c.rsvp.allowUpdates) {
    return res.status(403).json({ error: 'Your response has already been recorded. Please contact the couple to change it.' });
  }
  let count = 0;
  if (status === 'accepted') {
    count = parseInt(b.count, 10);
    if (!Number.isFinite(count) || count < 1) return res.status(400).json({ error: 'Please choose how many guests will attend.' });
    if (count > g.seats) return res.status(400).json({ error: `Your invitation includes ${g.seats} reserved seat${g.seats > 1 ? 's' : ''}.` });
  }
  const t = nowIso();
  db.prepare(`UPDATE guests SET rsvp_status=?, rsvp_name=?, rsvp_count=?, rsvp_message=?, rsvp_at=COALESCE(rsvp_at,?), rsvp_updated_at=?, rsvp_source='guest' WHERE id=?`)
    .run(status, name, count, message, t, t, g.id);
  logEvent(g.id, g.rsvp_status === 'pending' ? 'rsvp' : 'rsvp_update');
  const saved = db.prepare('SELECT * FROM guests WHERE id=?').get(g.id);
  res.json({ ok: true, token: saved.token, guest: publicGuest(saved) });
});

app.get('/calendar.ics', (req, res) => {
  const c = published();
  const s = cairoToUtc(c.event.date, c.event.start), e = cairoToUtc(c.event.date, c.event.end);
  const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const escI = (x) => String(x).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TaherAya//Wedding//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:wedding-${c.event.date}@taher-aya`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(s)}`, `DTEND:${f(e)}`,
    `SUMMARY:${escI(req.query.lang === 'ar' ? `حفل زفاف ${c.ar.couple.groom || c.couple.groom} و${c.ar.couple.bride || c.couple.bride}` : `Wedding of ${c.couple.groom} & ${c.couple.bride}`)}`,
    `LOCATION:${escI(`${c.event.venue}, ${c.event.address}`)}`,
    `DESCRIPTION:${escI('We can’t wait to celebrate with you. ' + base)}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Wedding tomorrow', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  res.set({ 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="taher-aya-wedding.ics"' }).send(ics);
});

/* ----- admin auth */
app.post('/api/admin/login', (req, res) => {
  if (limited('l:' + ipOf(req), 8, 15 * 60_000)) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  if (!checkPassword((req.body || {}).password, getSetting('admin_hash'))) return res.status(401).json({ error: 'Incorrect password' });
  const secure = req.secure ? '; Secure' : '';
  res.set('Set-Cookie', `wsess=${makeSession()}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${60 * 60 * 24 * 14}${secure}`).json({ ok: true });
});
app.post('/api/admin/logout', (req, res) => res.set('Set-Cookie', 'wsess=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0').json({ ok: true }));
app.get('/api/admin/me', (req, res) => res.json({ admin: isAdmin(req) }));
app.post('/api/admin/password', requireAdmin, (req, res) => {
  const { current, next: nw } = req.body || {};
  if (!checkPassword(current, getSetting('admin_hash'))) return res.status(400).json({ error: 'Current password is incorrect' });
  if (typeof nw !== 'string' || nw.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  setSetting('admin_hash', hashPassword(nw));
  const secure = req.secure ? '; Secure' : '';
  res.set('Set-Cookie', `wsess=${makeSession()}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${60 * 60 * 24 * 14}${secure}`).json({ ok: true });
});

/* ----- admin: stats & analytics */
app.get('/api/admin/stats', requireAdmin, (req, res) => {
  const c = published();
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const inv = one(`SELECT COUNT(*) n, COALESCE(SUM(seats),0) seats,
      SUM(open_count>0) opened, SUM(curtain_opened_at IS NOT NULL) curtain,
      SUM(rsvp_status='accepted') accepted, SUM(rsvp_status='declined') declined, SUM(rsvp_status='pending') pending,
      COALESCE(SUM(CASE WHEN rsvp_status='accepted' THEN rsvp_count END),0) attendees,
      SUM(rsvp_status='pending' AND open_count>0) openedNoReply, SUM(rsvp_status!='pending' AND open_count>0) openedReplied,
      COALESCE(SUM(open_count),0) tokenViews
    FROM guests WHERE category!='general'`);
  const gen = one(`SELECT COUNT(*) n, SUM(rsvp_status='accepted') accepted, SUM(rsvp_status='declined') declined,
      COALESCE(SUM(CASE WHEN rsvp_status='accepted' THEN rsvp_count END),0) attendees FROM guests WHERE category='general'`);
  const ev = Object.fromEntries(db.prepare('SELECT type, COUNT(*) n FROM events GROUP BY type').all().map((r) => [r.type, r.n]));
  const days = db.prepare(`SELECT day,
      SUM(type IN ('view','view_general')) views, SUM(type='view') tokenViews,
      SUM(type IN ('open','open_general')) opens, SUM(type IN ('rsvp')) rsvps
    FROM events GROUP BY day ORDER BY day`).all();
  // unique links first opened per day
  const firstOpens = Object.fromEntries(db.prepare(`SELECT e.day d, COUNT(*) n FROM (SELECT MIN(id) mid FROM events WHERE type='view' AND guest_id IS NOT NULL GROUP BY guest_id) x JOIN events e ON e.id=x.mid GROUP BY e.day`).all().map((r) => [r.d, r.n]));
  const byCat = db.prepare(`SELECT category, COUNT(*) n, SUM(seats) seats, SUM(rsvp_status='accepted') accepted,
      COALESCE(SUM(CASE WHEN rsvp_status='accepted' THEN rsvp_count END),0) attendees, SUM(rsvp_status='declined') declined
    FROM guests GROUP BY category`).all();
  const recent = db.prepare(`SELECT e.type, e.ts, g.name, g.id FROM events e LEFT JOIN guests g ON g.id=e.guest_id ORDER BY e.id DESC LIMIT 25`).all();
  const totalAttendees = inv.attendees + gen.attendees;
  const capacity = parseInt(c.event.capacity, 10) || 0;
  const n = inv.n || 0;
  res.json({
    invitations: n, reservedSeats: inv.seats, opened: inv.opened || 0, curtainOpened: inv.curtain || 0,
    accepted: inv.accepted || 0, declined: inv.declined || 0, pending: inv.pending || 0,
    attendees: inv.attendees, openedNoReply: inv.openedNoReply || 0,
    general: { responses: gen.n, accepted: gen.accepted || 0, declined: gen.declined || 0, attendees: gen.attendees },
    totalAttendees, capacity,
    remainingSeats: capacity ? capacity - totalAttendees : inv.seats - inv.attendees,
    remainingBasis: capacity ? 'capacity' : 'reserved',
    responseRate: n ? (inv.accepted + inv.declined) / n : 0,
    openRate: n ? inv.opened / n : 0,
    conversion: inv.opened ? (inv.openedReplied || 0) / inv.opened : 0,
    views: { total: (ev.view || 0) + (ev.view_general || 0), personal: ev.view || 0, general: ev.view_general || 0, repeat: Math.max(0, (ev.view || 0) - (inv.opened || 0)) },
    openClicks: { total: (ev.open || 0) + (ev.open_general || 0), personal: ev.open || 0, general: ev.open_general || 0, uniqueGuests: inv.curtain || 0 },
    rsvpSubmissions: (ev.rsvp || 0), rsvpUpdates: ev.rsvp_update || 0,
    days: days.map((d) => ({ ...d, firstOpens: firstOpens[d.day] || 0 })),
    byCat, recent, generatedAt: nowIso(),
  });
});

/* ----- admin: guests */
const GUEST_FIELDS = 'id,token,name,category,seats,phone,notes,personalize,created_at,first_opened_at,last_opened_at,open_count,curtain_opened_at,rsvp_status,rsvp_name,rsvp_count,rsvp_message,rsvp_at,rsvp_updated_at,rsvp_source,lang';
app.get('/api/admin/guests', requireAdmin, (req, res) => {
  res.json(db.prepare(`SELECT ${GUEST_FIELDS} FROM guests ORDER BY id DESC`).all());
});
function cleanGuest(b, existing = {}) {
  return {
    name: str(b.name ?? existing.name, 120),
    category: CATS.includes(b.category) ? b.category : existing.category || normCat(b.category),
    seats: clampInt(b.seats ?? existing.seats, 1, 50, 1),
    phone: str(b.phone ?? existing.phone ?? '', 40).replace(/[^\d+]/g, ''),
    notes: str(b.notes ?? existing.notes ?? '', 500),
    personalize: (b.personalize ?? existing.personalize ?? 1) ? 1 : 0,
    lang: normLang(b.lang ?? existing.lang),
  };
}
app.post('/api/admin/guests', requireAdmin, (req, res) => {
  const g = cleanGuest(req.body || {});
  if (!g.name) return res.status(400).json({ error: 'Name is required' });
  const info = db.prepare('INSERT INTO guests(token,name,category,seats,phone,notes,personalize,created_at,lang) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(newToken(), g.name, g.category, g.seats, g.phone, g.notes, g.personalize, nowIso(), g.lang);
  res.json(db.prepare(`SELECT ${GUEST_FIELDS} FROM guests WHERE id=?`).get(info.lastInsertRowid));
});
app.post('/api/admin/guests/bulk', requireAdmin, (req, res) => {
  const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows.slice(0, 3000) : [];
  const ins = db.prepare('INSERT INTO guests(token,name,category,seats,phone,notes,personalize,created_at,lang) VALUES(?,?,?,?,?,?,?,?,?)');
  let added = 0, skipped = 0;
  transaction(() => {
    for (const r of rows) {
      const g = cleanGuest({ ...r, category: normCat(r.category) });
      if (!g.name) { skipped++; continue; }
      ins.run(newToken(), g.name, g.category, g.seats, g.phone, g.notes, g.personalize, nowIso(), g.lang);
      added++;
    }
  });
  res.json({ added, skipped });
});
app.put('/api/admin/guests/:id', requireAdmin, (req, res) => {
  const ex = db.prepare('SELECT * FROM guests WHERE id=?').get(req.params.id);
  if (!ex) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const g = cleanGuest(b, ex);
  if (!g.name) return res.status(400).json({ error: 'Name is required' });
  db.prepare('UPDATE guests SET name=?,category=?,seats=?,phone=?,notes=?,personalize=?,lang=? WHERE id=?').run(g.name, g.category, g.seats, g.phone, g.notes, g.personalize, g.lang, ex.id);
  // manual RSVP override
  if (b.rsvp_status && ['pending', 'accepted', 'declined'].includes(b.rsvp_status)) {
    const st = b.rsvp_status;
    const count = st === 'accepted' ? clampInt(b.rsvp_count, 1, g.seats, Math.min(g.seats, ex.rsvp_count || g.seats)) : 0;
    const changed = st !== ex.rsvp_status || count !== ex.rsvp_count;
    if (changed) {
      const t = nowIso();
      if (st === 'pending') db.prepare("UPDATE guests SET rsvp_status='pending', rsvp_count=0, rsvp_at=NULL, rsvp_updated_at=NULL, rsvp_source=NULL WHERE id=?").run(ex.id);
      else db.prepare("UPDATE guests SET rsvp_status=?, rsvp_count=?, rsvp_name=COALESCE(rsvp_name,name), rsvp_at=COALESCE(rsvp_at,?), rsvp_updated_at=?, rsvp_source='admin' WHERE id=?").run(st, count, t, t, ex.id);
    }
  }
  if (typeof b.rsvp_message === 'string') db.prepare('UPDATE guests SET rsvp_message=? WHERE id=?').run(str(b.rsvp_message, 1000), ex.id);
  res.json(db.prepare(`SELECT ${GUEST_FIELDS} FROM guests WHERE id=?`).get(ex.id));
});
app.post('/api/admin/guests/:id/new-link', requireAdmin, (req, res) => {
  const r = db.prepare('UPDATE guests SET token=? WHERE id=?').run(newToken(), req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Not found' });
  res.json(db.prepare(`SELECT ${GUEST_FIELDS} FROM guests WHERE id=?`).get(req.params.id));
});
app.post('/api/admin/guests/:id/reset-tracking', requireAdmin, (req, res) => {
  db.prepare('UPDATE guests SET open_count=0, first_opened_at=NULL, last_opened_at=NULL, curtain_opened_at=NULL WHERE id=?').run(req.params.id);
  db.prepare("DELETE FROM events WHERE guest_id=? AND type IN ('view','open')").run(req.params.id);
  res.json(db.prepare(`SELECT ${GUEST_FIELDS} FROM guests WHERE id=?`).get(req.params.id));
});
app.delete('/api/admin/guests/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM guests WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/admin/export', requireAdmin, (req, res) => {
  const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const label = { aya: "Aya's guests", taher: "Taher's guests", general: 'General link' };
  const st = { accepted: 'Joyfully accepts', declined: 'Regretfully declines', pending: 'No response' };
  const cairo = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' }) : '');
  const rows = db.prepare(`SELECT * FROM guests ORDER BY category, name`).all().map((g) => ({
    Name: g.name, Category: label[g.category] || g.category, Language: g.lang === 'ar' ? 'Arabic' : 'English', Phone: g.phone, 'Reserved seats': g.seats,
    'Invitation link': `${base}/i/${g.token}`, Opened: g.open_count > 0 ? 'Yes' : 'No', 'Times opened': g.open_count,
    'First opened (Cairo)': cairo(g.first_opened_at), 'Last opened (Cairo)': cairo(g.last_opened_at),
    'Clicked Open Invitation': g.curtain_opened_at ? 'Yes' : 'No', 'RSVP status': st[g.rsvp_status],
    'Name on RSVP': g.rsvp_name || '', 'Confirmed attendees': g.rsvp_count, 'RSVP submitted (Cairo)': cairo(g.rsvp_at),
    'RSVP last updated (Cairo)': cairo(g.rsvp_updated_at), 'Updated by': g.rsvp_source || '', Message: g.rsvp_message || '', Notes: g.notes || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const stamp = cairoDay();
  if (req.query.format === 'csv') {
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="guests-${stamp}.csv"` }).send('﻿' + XLSX.utils.sheet_to_csv(ws));
  } else {
    ws['!cols'] = Object.keys(rows[0] || { a: 1 }).map((k) => ({ wch: Math.max(12, Math.min(40, k.length + 4)) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Guests & RSVPs');
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="guests-${stamp}.xlsx"` })
      .send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  }
});
app.get('/api/admin/template.xlsx', requireAdmin, (req, res) => {
  const ws = XLSX.utils.aoa_to_sheet([['Name', 'Category', 'Seats', 'Language', 'Phone', 'Notes'], ['Sarah Mostafa', 'Aya', 1, 'English', '+201001234567', ''], ['عائلة حسن', 'Taher', 4, 'Arabic', '+201112223334', 'Cousins']]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Guests');
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="guest-list-template.xlsx"' })
    .send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
});

/* ----- admin: content (draft → publish) */
app.get('/api/admin/content', requireAdmin, (req, res) => {
  const d = draft(), p = published();
  res.json({ draft: d, published: p, dirty: JSON.stringify(d) !== JSON.stringify(p) });
});
app.put('/api/admin/content', requireAdmin, (req, res) => {
  const body = req.body && req.body.draft;
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Missing content' });
  const merged = mergeDefaults(defaults, body);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(merged.event.date)) return res.status(400).json({ error: 'Wedding date must be YYYY-MM-DD' });
  if (!/^\d{2}:\d{2}$/.test(merged.event.start) || !/^\d{2}:\d{2}$/.test(merged.event.end)) return res.status(400).json({ error: 'Times must be HH:MM' });
  setSetting('content_draft', merged);
  res.json({ ok: true, dirty: JSON.stringify(merged) !== JSON.stringify(published()) });
});
app.post('/api/admin/publish', requireAdmin, (req, res) => { setSetting('content_published', draft()); res.json({ ok: true }); });
app.post('/api/admin/discard', requireAdmin, (req, res) => { setSetting('content_draft', published()); res.json({ ok: true, draft: draft() }); });
app.post('/api/admin/reset-defaults', requireAdmin, (req, res) => {
  const d = draft();
  const fresh = JSON.parse(JSON.stringify(defaults));
  // keep uploaded media references
  fresh.photos = d.photos; fresh.music = d.music; fresh.couplePhotos = d.couplePhotos; fresh.decor = { ...fresh.decor, floralImage: d.decor.floralImage, ogImage: d.decor.ogImage };
  setSetting('content_draft', fresh); res.json({ ok: true, draft: fresh });
});

/* ----- admin: uploads */
const KINDS = {
  photo: { exts: ['.jpg', '.jpeg', '.png', '.webp'], max: 15 },
  music: { exts: ['.mp3', '.m4a', '.aac'], max: 30 },
  decor: { exts: ['.png', '.webp', '.jpg', '.jpeg'], max: 10 },
  og: { exts: ['.jpg', '.jpeg', '.png', '.webp'], max: 15 },
};
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const k = KINDS[req.query.kind];
    cb(null, !!k && k.exts.includes(path.extname(file.originalname).toLowerCase()));
  },
});
app.post('/api/admin/upload', requireAdmin, upload.single('file'), async (req, res) => {
  const k = KINDS[req.query.kind];
  if (!req.file) return res.status(400).json({ error: `Unsupported file. Allowed: ${k ? k.exts.join(', ') : 'photo, music, decor'}` });
  if (req.file.size > k.max * 1024 * 1024) { fs.unlinkSync(req.file.path); return res.status(400).json({ error: `File is larger than ${k.max} MB` }); }
  // verify magic bytes so nothing but real images/audio are stored
  const head = Buffer.alloc(12); const fd = fs.openSync(req.file.path, 'r'); fs.readSync(fd, head, 0, 12, 0); fs.closeSync(fd);
  const hex = head.toString('hex');
  const ok = req.query.kind === 'music'
    ? hex.startsWith('494433') || hex.startsWith('fff') || head.slice(4, 8).toString() === 'ftyp'
    : hex.startsWith('ffd8ff') || hex.startsWith('89504e47') || (head.slice(0, 4).toString() === 'RIFF' && head.slice(8, 12).toString() === 'WEBP');
  if (!ok) { fs.unlinkSync(req.file.path); return res.status(400).json({ error: 'That file does not look like a valid ' + (req.query.kind === 'music' ? 'MP3/M4A audio file' : 'image') }); }
  if (req.query.kind === 'music') return res.json({ file: req.file.filename, url: '/media/' + req.file.filename, original: req.file.originalname, size: req.file.size });
  // optimise images for fast mobile loading: fix orientation, cap size, convert to WebP (JPEG for link previews)
  try {
    const kind = req.query.kind;
    const base = req.file.filename.replace(/\.[^.]+$/, '');
    let img = sharp(req.file.path, { failOn: 'none' }).rotate();
    let out;
    if (kind === 'og') { out = base + '-og.jpg'; await img.resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(UPLOAD_DIR, out)); }
    else { out = base + '.webp'; await img.resize(kind === 'decor' ? 1400 : 2000, kind === 'decor' ? 1400 : 2000, { fit: 'inside', withoutEnlargement: true }).webp({ quality: kind === 'decor' ? 88 : 80, alphaQuality: 90 }).toFile(path.join(UPLOAD_DIR, out)); }
    fs.unlinkSync(req.file.path);
    res.json({ file: out, url: '/media/' + out, original: req.file.originalname, size: fs.statSync(path.join(UPLOAD_DIR, out)).size });
  } catch (e) {
    try { fs.unlinkSync(req.file.path); } catch {}
    res.status(400).json({ error: 'This image could not be processed. Please try a JPG or PNG.' });
  }
});
app.delete('/api/admin/media/:file', requireAdmin, (req, res) => {
  const f = path.basename(req.params.file);
  const used = JSON.stringify(published()).includes(f) || JSON.stringify(draft()).includes(f);
  if (used) return res.status(409).json({ error: 'File is still used by the draft or published invitation' });
  try { fs.unlinkSync(path.join(UPLOAD_DIR, f)); } catch {}
  res.json({ ok: true });
});
app.get('/api/admin/media', requireAdmin, (req, res) => {
  res.json(fs.readdirSync(UPLOAD_DIR).map((f) => ({ file: f, size: fs.statSync(path.join(UPLOAD_DIR, f)).size })));
});

app.get('/healthz', (req, res) => res.json({ ok: true }));
app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'File is too large' });
  if (req.path.startsWith('/media/')) return res.status(404).end();
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});
app.use((req, res) => res.status(404).type('html').send('<!doctype html><meta name=viewport content="width=device-width"><body style="font-family:Georgia,serif;background:#F5EDE4;color:#590D20;text-align:center;padding:20vh 1rem"><h1>Page not found</h1><p><a style="color:#90234F" href="/">Go to the invitation</a></p>'));

if (require.main === module) app.listen(PORT, () => console.log(`Wedding invitation running on http://localhost:${PORT}  (admin: /admin)`));
module.exports = { app, db, cairoToUtc };
