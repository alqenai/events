// events.cavaraty.com — small, dependency-free Node server.
// Serves the static site in /public and a small /api layer.
// Bookings belong to the dashboard API (dash.cavaraty.com). When it cannot be reached, a booking is kept in a
// local queue and sent again later, so no customer request is lost. Secrets and prices come from env vars only.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const r3 = (n) => Math.round(n * 1000) / 1000;
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(d + 'T00:00:00Z'));
/* today in Kuwait (UTC+3) */
const today = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/* ---------- dashboard API ---------- */
const backendOn = () => !!(config.dashboardApiUrl && config.dashboardApiKey);

async function dash(method, p, body, timeoutMs = 8000) {
  const r = await fetch(config.dashboardApiUrl + p, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': config.dashboardApiKey },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((data.error && (data.error.message || data.error)) || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return data;
}

/* ---------- local queue (bookings waiting for the dashboard) ---------- */
const QUEUE = path.join(config.dataDir, 'queue.json');
function readQueue() { try { return JSON.parse(fs.readFileSync(QUEUE, 'utf8')); } catch { return []; } }
function writeQueue(list) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.writeFileSync(QUEUE + '.tmp', JSON.stringify(list, null, 1));
  fs.renameSync(QUEUE + '.tmp', QUEUE);
}
let flushing = false;
async function flushQueue() {
  if (flushing || !backendOn()) return;
  flushing = true;
  try {
    const list = readQueue();
    if (!list.length) return;
    const sent = new Set();
    for (const q of list) {
      try { const r = await dash('POST', '/bookings', q.booking); sent.add(q.ref); console.log('queued booking sent', q.ref, '->', r.booking && r.booking.id); }
      catch (e) { console.error('queued booking not sent', q.ref, e.message); if (!e.status || e.status >= 500 || e.status === 401 || e.status === 403) break; }
    }
    if (sent.size) writeQueue(readQueue().filter((q) => !sent.has(q.ref)));
  } catch (e) { console.error('queue flush failed', e.message); }
  finally { flushing = false; }
}
setInterval(flushQueue, 10 * 60 * 1000).unref();
setTimeout(flushQueue, 15 * 1000).unref();

/* ---------- business rules ---------- */
function totalFor(guests) { return config.coverPrice == null ? null : r3(guests * config.coverPrice); }
/* staff at the event, by guests (Ali's rule): up to 200 -> 2, up to 300 -> 3, up to 500 -> 4 */
function staffFor(g) { return g <= 200 ? 2 : g <= 300 ? 3 : 4; }
const extraOf = (v) => Math.max(0, Math.min(config.maxExtraStaff, Math.round(Number(v) || 0)));

async function quote(guests, extra = 0) {
  let base = totalFor(guests), deposit = config.deposit;
  if (backendOn()) {
    try {
      const q = await dash('GET', `/quote?guests=${guests}&extraStaff=${extra}`);
      if (q.deposit != null) deposit = q.deposit;
      // newer dashboards include the extra staff in their total
      if (q.extraStaff !== undefined && q.total != null) return { guests, staff: q.staff || staffFor(guests), extraStaff: extra, extraStaffPrice: q.extraStaffPrice || config.extraStaffPrice, extraTotal: r3(extra * (q.extraStaffPrice || config.extraStaffPrice)), total: q.total, deposit };
      base = q.total;
    }
    catch (e) { console.error('quote via dashboard failed', e.message); }
  }
  const extraTotal = r3(extra * config.extraStaffPrice);
  return { guests, staff: staffFor(guests), extraStaff: extra, extraStaffPrice: config.extraStaffPrice, extraTotal,
    total: base == null ? null : r3(base + extraTotal), deposit };
}

/* covers taken per day; never who booked */
async function availability(from, to) {
  let days = {};
  if (backendOn()) {
    try { days = (await dash('GET', `/availability?from=${from}&to=${to}`)).days || {}; }
    catch (e) { console.error('availability via dashboard failed', e.message); }
  }
  readQueue().forEach((q) => {
    const b = q.booking;
    if (b.date < from || b.date > to) return;
    const d = days[b.date] || (days[b.date] = { guests: 0 });
    d.guests = (d.guests || 0) + Number(b.guests);
  });
  const out = {};
  Object.keys(days).forEach((k) => { out[k] = { free: Math.max(0, config.coversPerDay - Number(days[k].guests || 0)) }; });
  return { from, to, perDay: config.coversPerDay, minGuests: config.minGuests, maxGuests: config.maxGuests, days: out };
}

function cleanBooking(b) {
  const errors = [];
  if (!b || typeof b !== 'object') return { errors: ['invalid_body'] };
  const guests = Math.round(Number(b.guests));
  const o = {
    date: String(b.date || ''),
    guests,
    name: txt(b.name, 80),
    phone: txt(b.phone, 30).replace(/[^\d+]/g, ''),
    email: txt(b.email, 120),
    venueType: ['hotel', 'hall', 'home'].includes(b.venueType) ? b.venueType : '',
    venue: txt(b.venue, 120),
    address: [txt(b.area, 60), txt(b.address, 300)].filter(Boolean).join(' · '),
    dress: txt(b.dress, 30),
    notes: txt(b.notes, 1000),
  };
  if (!isDay(o.date) || o.date <= today()) errors.push('date');
  if (!(guests >= config.minGuests && guests <= config.maxGuests)) errors.push('guests');
  if (o.name.length < 2) errors.push('name');
  if (!/^\+?\d{8,15}$/.test(o.phone)) errors.push('phone');
  if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) errors.push('email');
  if (!o.venueType) errors.push('venueType');
  if (o.venue.length < 2) errors.push('venue');
  if (!b.agree) errors.push('agree');
  o.extraStaff = extraOf(b.extraStaff);
  return { booking: o, errors };
}

/* only send customers to our own Odoo portal */
function safePayUrl(u) {
  try { const x = new URL(String(u || '')); return x.protocol === 'https:' && /(^|\.)cavaraty\.com$/.test(x.hostname) ? x.href : ''; } catch { return ''; }
}

/* simple per-IP limit for booking posts */
const hits = new Map();
function tooMany(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 3600000);
  list.push(now); hits.set(ip, list);
  return list.length > 10;
}

async function handleApi(req, res, url) {
  const p = url.pathname;
  if (req.method === 'GET' && p === '/api/health') return sendJson(res, 200, { ok: true, backend: backendOn() });

  if (req.method === 'GET' && p === '/api/site') {
    return sendJson(res, 200, { contact: config.contact, deposit: config.deposit, minGuests: config.minGuests, maxGuests: config.maxGuests, extraStaffPrice: config.extraStaffPrice, maxExtraStaff: config.maxExtraStaff });
  }

  if (req.method === 'GET' && p === '/api/quote') {
    const g = Math.round(Number(url.searchParams.get('guests')));
    if (!(g >= config.minGuests && g <= config.maxGuests)) return sendJson(res, 422, { error: 'guests' });
    return sendJson(res, 200, await quote(g, extraOf(url.searchParams.get('extra'))));
  }

  if (req.method === 'GET' && p === '/api/availability') {
    const from = url.searchParams.get('from'), to = url.searchParams.get('to');
    if (!isDay(from) || !isDay(to) || to < from || Date.parse(to) - Date.parse(from) > 100 * 86400000) return sendJson(res, 422, { error: 'range' });
    return sendJson(res, 200, await availability(from, to));
  }

  if (req.method === 'POST' && p === '/api/bookings') {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (tooMany(ip)) return sendJson(res, 429, { error: 'too_many' });
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { return sendJson(res, 400, { error: 'invalid_json' }); }
    const { booking, errors } = cleanBooking(body);
    if (errors.length) return sendJson(res, 422, { error: 'validation', fields: errors });

    const av = await availability(booking.date, booking.date);
    const free = av.days[booking.date] ? av.days[booking.date].free : config.coversPerDay;
    if (free < booking.guests) return sendJson(res, 409, { error: 'full', free });

    const extra = booking.extraStaff; // sent as its own field too (dashboard field extraStaff, 0-4)
    const q = await quote(booking.guests, extra);
    const staffLine = `الموظفات: ${q.staff}` + (extra ? ` + ${extra} إضافية (+${q.extraTotal} د.ك، الإجمالي مع الإضافة ${q.total} د.ك)` : '');
    booking.notes = [staffLine, booking.notes].filter(Boolean).join('\n');
    if (backendOn()) {
      try {
        const r = await dash('POST', '/bookings', booking, 25000);
        const b = r.booking || {};
        return sendJson(res, 201, { ref: b.order || b.id, date: booking.date, guests: booking.guests, total: b.total != null ? b.total : q.total, deposit: b.deposit != null ? b.deposit : q.deposit, payUrl: safePayUrl(b.payUrl) });
      } catch (e) {
        console.error('booking forward failed', e.message);
        if (e.status && e.status < 500 && e.status !== 401 && e.status !== 403) return sendJson(res, 422, { error: 'rejected', detail: e.message });
      }
    }
    // keep it and send it later
    const ref = 'CE-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const list = readQueue();
    list.push({ ref, at: new Date().toISOString(), booking: Object.assign({ notes: '' }, booking, { notes: [booking.notes, 'Site ref ' + ref].filter(Boolean).join('\n') }) });
    writeQueue(list);
    console.log('booking queued', ref);
    return sendJson(res, 201, { ref, date: booking.date, guests: booking.guests, total: q.total, deposit: q.deposit, queued: true });
  }

  return sendJson(res, 404, { error: 'not_found' });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  if (!path.extname(rel)) rel += '.html'; // /book -> /book.html
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) {
      return fs.readFile(path.join(PUBLIC_DIR, '404.html'), (e2, d2) => {
        res.writeHead(404, { 'Content-Type': TYPES['.html'] });
        res.end(e2 ? '<h1>404</h1>' : d2);
      });
    }
    const ext = path.extname(file);
    const cache = ext === '.html' ? 'no-cache' : (rel.startsWith('/assets/fonts/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': cache });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    sendJson(res, 500, { error: 'server_error' });
  }
});

server.listen(config.port, () => console.log(`cavaraty-events listening on :${config.port} (dashboard ${backendOn() ? 'on' : 'off'})`));
