// events.cavaraty.com — small, dependency-free Node server.
// Serves the static site in /public and a small /api layer.
// Bookings belong to the dashboard API (dash.cavaraty.com). When it cannot be reached, a booking is kept in a
// local queue and sent again later, so no customer request is lost. Secrets and prices come from env vars only.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');
const demoInv = require('./demo-invites');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const TYPES = {
  '.pdf': 'application/pdf',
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

async function dash(method, p, body, timeoutMs = 8000, extraHeaders = {}) {
  const r = await fetch(config.dashboardApiUrl + p, {
    method,
    headers: Object.assign({ 'Content-Type': 'application/json', 'X-Api-Key': config.dashboardApiKey }, extraHeaders),
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((data.error && (data.error.message || data.error)) || 'HTTP ' + r.status); e.status = r.status; if (data.error && typeof data.error.code === 'string') e.code = data.error.code.slice(0, 30); throw e; }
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
      catch (e) {
        /* its discount code stopped working while it waited: book it without the code and tell the team in the notes */
        if (q.booking.couponCode && ['unknown', 'expired', 'used_up', 'not_for_service'].includes(e.code)) {
          q.booking = Object.assign({}, q.booking, { notes: [q.booking.notes, 'Discount code ' + q.booking.couponCode + ' not applied (' + e.code + ')'].filter(Boolean).join('\n') });
          delete q.booking.couponCode;
          try { const r = await dash('POST', '/bookings', q.booking); sent.add(q.ref); console.log('queued booking sent without its code', q.ref, '->', r.booking && r.booking.id); continue; } catch (e2) { e = e2; }
        }
        console.error('queued booking not sent', q.ref, e.message); if (!e.status || e.status >= 500 || e.status === 401 || e.status === 403) break;
      }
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

const tierOf = (v) => (config.invitePrices[Math.round(Number(v))] ? Math.round(Number(v)) : 0);
/* service 'covers' (with an optional e-invitations package) or 'invites' (the package alone: no covers, no deposit) */
/* a discount code typed at checkout (Ali, 7 Dec 2026): letters, digits, dash; the dashboard checks it */
const codeOf = (v) => String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9_-]/g, '').slice(0, 30);
/* the dashboard's answer about a code, passed on as is: coupon {code,label,scope,off,...} + before, or couponError */
function withCode(out, q, code) {
  if (!code) return out;
  if (q && q.coupon) return Object.assign(out, { coupon: q.coupon, before: q.before });
  return Object.assign(out, { couponError: (q && q.couponError) || 'offline' });
}
/* the invitation extras picked: the door QR scan only with the invitations alone, both only with a package */
function extrasOf(x, tier, service) {
  const on = (v) => v === true || v === '1' || v === 1 || v === 'true';
  const doorScan = !!(tier && service === 'invites' && x && on(x.doorScan)), guestCare = !!(tier && x && on(x.guestCare));
  return { doorScan, guestCare, price: (doorScan ? config.doorScanPrice : 0) + (guestCare ? config.guestCarePrice : 0) };
}
async function quote(guests, extra = 0, tier = 0, service = 'covers', code = '', extras = null) {
  tier = tierOf(tier); code = codeOf(code);
  const ex = extrasOf(extras, tier, service);
  const cq = (code ? '&code=' + encodeURIComponent(code) : '') + (ex.doorScan ? '&doorScan=1' : '') + (ex.guestCare ? '&guestCare=1' : '');
  const inv = tier ? config.invitePrices[tier] + ex.price : 0;
  const tag = (o) => Object.assign(o, { doorScan: ex.doorScan, guestCare: ex.guestCare });
  if (service === 'invites') {
    if (backendOn()) {
      try { const q = await dash('GET', `/quote?service=invites&invitesTier=${tier}${cq}`); if (q.total != null) return tag(withCode({ service, guests: 0, invitesTier: tier, invitesPrice: q.invitesPrice, total: q.total, deposit: 0 }, q, code)); }
      catch (e) { console.error('quote via dashboard failed', e.message); }
    }
    return tag(withCode({ service, guests: 0, invitesTier: tier, invitesPrice: inv, total: inv, deposit: 0 }, null, code));
  }
  let base = totalFor(guests), deposit = config.deposit;
  if (backendOn()) {
    try {
      const q = await dash('GET', `/quote?guests=${guests}&extraStaff=${extra}&invitesTier=${tier}${cq}`);
      if (q.deposit != null) deposit = q.deposit;
      // newer dashboards include the extra staff (and the invitations package) in their total
      if (q.extraStaff !== undefined && q.total != null) {
        const withInv = q.invitesTier !== undefined;
        return tag(withCode({ guests, staff: q.staff || staffFor(guests), extraStaff: extra, extraStaffPrice: q.extraStaffPrice || config.extraStaffPrice, extraTotal: r3(extra * (q.extraStaffPrice || config.extraStaffPrice)),
          invitesTier: tier, invitesPrice: withInv ? q.invitesPrice || 0 : inv, total: withInv ? q.total : r3(q.total + inv), deposit }, q, code));
      }
      base = q.total;
    }
    catch (e) { console.error('quote via dashboard failed', e.message); }
  }
  const extraTotal = r3(extra * config.extraStaffPrice);
  return tag(withCode({ guests, staff: staffFor(guests), extraStaff: extra, extraStaffPrice: config.extraStaffPrice, extraTotal, invitesTier: tier, invitesPrice: inv,
    total: base == null ? null : r3(base + extraTotal + inv), deposit }, null, code));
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
  const service = b.service === 'invites' ? 'invites' : 'covers';
  const guests = service === 'invites' ? 0 : Math.round(Number(b.guests));
  const o = {
    service,
    invitesTier: tierOf(b.invitesTier),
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
  const cc = codeOf(b.couponCode); if (cc) o.couponCode = cc;
  if (!isDay(o.date) || o.date <= today()) errors.push('date');
  if (service === 'invites') { if (!o.invitesTier) errors.push('invitesTier'); }
  else if (!(guests >= config.minGuests && guests <= config.maxGuests)) errors.push('guests');
  if (o.name.length < 2) errors.push('name');
  if (!/^\+?\d{8,15}$/.test(o.phone)) errors.push('phone');
  if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) errors.push('email');
  if (!o.venueType && service !== 'invites') errors.push('venueType');
  if (o.venue.length < 2) errors.push('venue');
  if (!b.agree) errors.push('agree');
  o.extraStaff = service === 'invites' ? 0 : extraOf(b.extraStaff);
  if (service === 'invites') o.dress = '';
  const ex = extrasOf(b, o.invitesTier, service); o.doorScan = ex.doorScan; o.guestCare = ex.guestCare;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.time || ''))) o.time = String(b.time);
  return { booking: o, errors };
}

/* only send customers to our own Odoo portal */
function safePayUrl(u) {
  try { const x = new URL(String(u || '')); return x.protocol === 'https:' && /(^|\.)cavaraty\.com$/.test(x.hostname) ? x.href : ''; } catch { return ''; }
}

/* simple sliding-window limits (per IP, per link, and site-wide); old entries are dropped every 10 minutes so the
   map can't grow without end */
const hits = new Map();
function tooMany(ip, kind = 'book', max = 10, windowMs = 3600000) {
  const key = kind + ':' + ip, now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now); hits.set(key, list);
  return list.length > max;
}
setInterval(() => { const now = Date.now(); for (const [k, l] of hits) { if (!l.length || now - l[l.length - 1] > 86400000) hits.delete(k); } }, 600000).unref();
/* site-wide ceilings: they hold even when someone fakes their address, so nobody can flood Odoo with quotations or
   make us send WhatsApp codes to thousands of numbers */
const GLOBAL = { book: 60, otp: 150, photo: 200 };
const siteBusy = (kind) => tooMany('*', 'all-' + kind, GLOBAL[kind]);
/* the visitor's address: the LAST X-Forwarded-For entry is the one our host's proxy added; the first one can be typed by
   anyone, which let a script dodge the per-address limits (security check, Ali 9 Dec) */
const ipOf = (req) => { const l = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean); return String(l[l.length - 1] || req.socket.remoteAddress || '').slice(0, 64); };
/* a picture sent to be read: only JPG/PNG/WEBP, base64, at most ~6 MB, and the bytes must really be that picture */
function photoOk(v) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(v || ''));
  if (!m || m[2].length > 6.5 * 1024 * 1024 || m[2].length < 200) return false;
  const h = Buffer.from(m[2].slice(0, 24), 'base64');
  if (m[1] === 'jpeg') return h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff;
  if (m[1] === 'png') return h.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return h.slice(0, 4).toString('latin1') === 'RIFF' && h.slice(8, 12).toString('latin1') === 'WEBP';
}
const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/* ---------- customer account ("حجزي") ----------
   Login is a WhatsApp code sent by the dashboard. The dashboard token is kept in an HttpOnly cookie, never in page JS. */
const COOKIE = 'ce_s';
function tokenOf(req) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)ce_s=([A-Za-z0-9._~-]{10,400})/);
  return m ? m[1] : null;
}
function setToken(res, token, days) {
  const age = days ? `; Max-Age=${days * 86400}` : '';
  const tail = token ? age : '; Max-Age=0';
  // ce_in is only a "signed in" hint for the header label; the token stays HttpOnly
  res.setHeader('Set-Cookie', [`${COOKIE}=${token || ''}; Path=/; HttpOnly; Secure; SameSite=Lax${tail}`, `ce_in=${token ? 1 : ''}; Path=/; Secure; SameSite=Lax${tail}`]);
}
/* Kuwait mobile -> 965XXXXXXXX */
function kwPhone(v) {
  let d = String(v || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 8) d = '965' + d;
  return /^965[124569]\d{7}$/.test(d) ? d : null;
}
const accErr = (res, e) => {
  console.error('account call failed', e.status || '', e.message);
  const st = e.status && e.status < 500 ? e.status : 502;
  return sendJson(res, st, { error: e.code || (st === 401 ? 'login' : st === 404 ? 'not_found' : st === 409 ? 'exists' : 'failed'), message: st < 500 ? e.message : 'الخدمة مو متوفرة الحين، جرب بعد شوي.' });
};
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)cavaraty\.com$/.test(x.hostname) ? x.href : null; } catch { return null; } };


/* ---------- demo account ----------
   Mobile 00000000 signs in without a WhatsApp code and shows made-up, read-only bookings (for showing customers). */
const DEMO = 'demo-0000000000';
const isDemoPhone = (v) => /^(965)?0{8}$/.test(String(v || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, ''));
function demoMe() {
  const d = (n) => { const x = new Date(Date.now() + 3 * 3600000 + n * 86400000); return x.toISOString().slice(0, 10); };
  const me = {
    demo: true, name: 'حساب تجريبي', phone: '96500000000',
    bookings: [
      { id: 'DEMO-1', order: 'S04512', date: d(5), time: '19:30', guests: 300, venue: 'فندق تجريبي · قاعة الياسمين', venueType: 'فندق', staff: 3, extraStaff: 1, dress: 'أسود', service: 'both', invitesTier: 300,
        total: 500, deposit: 100, depositPaid: true, depositPaidAt: d(-40), balancePaidAt: d(-3), paid: 600, balance: 0, status: 'confirmed', editable: false, payUrl: null,
        exclusions: ['أم محمد · 99001122', 'أخت محمد · 99003344', 'نورة العلي · 66112233', 'دانة الصالح · 55443322', 'مريم الكندري · 97001234', 'فاطمة الرشيد · 65009876', 'سارة المطيري · 50112244', 'هيا العنزي · 69887766'], invoices: [{ name: 'INV/2026/01873', url: '/summary?id=DEMO-1' }] },
      { id: 'DEMO-5', order: 'S04621', date: d(20), time: '19:30', guests: 0, venue: 'منزل · اليرموك', service: 'invites', invitesTier: 200,
        total: 70, deposit: 0, depositPaid: false, paid: 70, balance: 0, balancePaidAt: d(-1), status: 'confirmed', editable: false, payUrl: null,
        exclusions: [], invoices: [{ name: 'INV/2026/01911', url: '/summary?id=DEMO-5' }] },
      { id: 'DEMO-2', order: 'S04587', date: d(24), time: '19:30', guests: 150, venue: 'منزل · الشويخ', venueType: 'منزل', staff: 2, extraStaff: 0, dress: 'أبيض',
        total: 187.5, deposit: 100, depositPaid: true, depositPaidAt: d(-6), paid: 100, balance: 187.5, payBy: d(17), status: 'tentative', editable: false, payUrl: '#demo-pay',
        exclusions: ['أم العريس · 99556677', 'شيخة الفهد · 60001122', 'لولوة العتيبي · 51239876'], invoices: [] },
      { id: 'DEMO-4', order: 'S04603', date: d(45), time: '19:30', guests: 100, venue: 'منزل · العديلية', venueType: 'منزل', staff: 2, extraStaff: 0, dress: 'أبيض',
        total: 125, deposit: 100, depositPaid: false, paid: 0, balance: 125, payBy: d(38), status: 'tentative', editable: false, payUrl: '#demo-pay',
        exclusions: [], invoices: [] },
      { id: 'DEMO-3', order: 'S04398', date: d(-30), time: '19:30', guests: 200, venue: 'فندق تجريبي · القاعة الكبرى', venueType: 'فندق', staff: 2, extraStaff: 0, dress: 'أسود',
        total: 250, deposit: 100, depositPaid: true, depositPaidAt: d(-75), balancePaidAt: d(-38), paid: 350, balance: 0, deduction: 3, refund: 97, refundedAt: d(-29), status: 'deposit_returned', editable: false, payUrl: null,
        exclusions: [], invoices: [{ name: 'INV/2026/01702', url: '/summary?id=DEMO-3' }] },
    ],
  };
  me.bookings.forEach((b) => { if (b.invitesTier) b.invites = demoInv.summary(demoInv.build(b, Date.now())); });
  return me;
}
function demoHost(id) { const b = demoMe().bookings.find((x) => x.id === id && x.invitesTier); return b ? demoInv.build(b, Date.now()) : null; }
const demoNo = (res) => sendJson(res, 403, { error: 'demo', message: 'هذا حساب تجريبي للعرض فقط، ما تقدر تعدل عليه.' });

async function handleAccount(req, res, p) {
  if (!backendOn()) return sendJson(res, 503, { error: 'off', message: 'الخدمة مو متوفرة الحين، جرب بعد شوي.' });
  const ip = ipOf(req);
  const body = req.method === 'POST' ? await readBody(req, 16 * 1024).then((t) => JSON.parse(t || '{}')).catch(() => null) : {};
  if (body === null) return sendJson(res, 400, { error: 'invalid_json' });

  if (req.method === 'POST' && p === '/api/account/start' && isDemoPhone(body.phone)) {
    setToken(res, DEMO, 0);
    return sendJson(res, 200, { ok: true, demo: true, name: 'حساب تجريبي' });
  }
  if (req.method === 'POST' && p === '/api/account/start') {
    if (tooMany(ip, 'otp', 6)) return sendJson(res, 429, { error: 'too_many', message: 'طلبت رموز كثير. جرب بعد ساعة.' });
    const phone = kwPhone(body.phone);
    if (!phone) return sendJson(res, 422, { error: 'phone', message: 'اكتب رقم موبايل كويتي من 8 أرقام.' });
    if (tooMany(phone, 'otp-phone', 5) || siteBusy('otp')) return sendJson(res, 429, { error: 'too_many', message: 'طلبت رموز كثير. جرب بعد ساعة.' });
    try { const r = await dash('POST', '/login/start', { phone }, 15000, { 'X-Client-IP': ip }); console.log('login/start ok', phone.slice(0, 5) + '***', JSON.stringify(r).slice(0, 200)); return sendJson(res, 200, { ok: true, phone, wait: r.wait || r.resendIn || 60 }); }
    catch (e) { return accErr(res, e); }
  }
  if (req.method === 'POST' && p === '/api/account/verify') {
    if (tooMany(ip, 'verify', 20)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
    const phone = kwPhone(body.phone), code = String(body.code || '').replace(/\D/g, '').slice(0, 8);
    if (!phone || code.length < 4) return sendJson(res, 422, { error: 'code', message: 'اكتب الرمز كامل.' });
    if (tooMany(phone, 'verify-phone', 15)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
    try {
      const r = await dash('POST', '/login/verify', { phone, code }, 8000, { 'X-Client-IP': ip });
      if (!r.token) throw Object.assign(new Error('الرمز غلط'), { status: 401 });
      setToken(res, r.token, body.remember ? 30 : 0);
      return sendJson(res, 200, { ok: true, name: r.name || '' });
    } catch (e) { return accErr(res, e); }
  }
  if (req.method === 'POST' && p === '/api/account/signup') {
    if (tooMany(ip, 'otp', 6)) return sendJson(res, 429, { error: 'too_many', message: 'طلبت رموز كثير. جرب بعد ساعة.' });
    const out = { name: txt(body.name, 80), phone: kwPhone(body.phone), email: txt(body.email, 120).toLowerCase(), password: String(body.password || '').slice(0, 200) };
    if (isDay(body.birthdate)) out.birthdate = body.birthdate;
    if (out.phone && (tooMany(out.phone, 'otp-phone', 5) || siteBusy('otp'))) return sendJson(res, 429, { error: 'too_many', message: 'طلبت رموز كثير. جرب بعد ساعة.' });
    if (out.name.length < 3 || !out.phone || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(out.email) || out.password.length < 8)
      return sendJson(res, 422, { error: 'input', message: 'تأكد من البيانات وحاول مرة ثانية.' });
    try { const r = await dash('POST', '/signup/start', out, 20000, { 'X-Client-IP': ip }); console.log('signup/start ok', out.phone.slice(0, 5) + '***'); return sendJson(res, 200, { ok: true, phone: out.phone, wait: r.wait || 60 }); }
    catch (e) { return accErr(res, e); }
  }
  if (req.method === 'POST' && p === '/api/account/signup-verify') {
    if (tooMany(ip, 'verify', 20)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
    const phone = kwPhone(body.phone), code = String(body.code || '').replace(/\D/g, '').slice(0, 8);
    if (!phone || code.length < 4) return sendJson(res, 422, { error: 'code', message: 'اكتب الرمز كامل.' });
    if (tooMany(phone, 'verify-phone', 15)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
    try {
      const r = await dash('POST', '/signup/verify', { phone, code }, 20000, { 'X-Client-IP': ip });
      if (!r.token) throw Object.assign(new Error('الرمز غلط'), { status: 401 });
      setToken(res, r.token, body.remember ? 30 : 0);
      return sendJson(res, 200, { ok: true, name: r.name || '', odooAccount: r.odooAccount !== false, note: r.note || '' });
    } catch (e) { return accErr(res, e); }
  }
  if (req.method === 'POST' && p === '/api/account/password') {
    if (tooMany(ip, 'verify', 20)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
    const email = txt(body.email, 120).toLowerCase(), password = String(body.password || '').slice(0, 200);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !password) return sendJson(res, 422, { error: 'input', message: 'اكتب الإيميل وكلمة السر.' });
    if (tooMany(email, 'pw-email', 10)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
    try {
      const r = await dash('POST', '/login/password', { email, password }, 15000, { 'X-Client-IP': ip });
      if (!r.token) throw Object.assign(new Error('الإيميل أو كلمة السر غلط.'), { status: 401 });
      setToken(res, r.token, body.remember ? 30 : 0);
      return sendJson(res, 200, { ok: true, name: r.name || '' });
    } catch (e) { return accErr(res, e); }
  }
  const token = tokenOf(req);
  if (p === '/api/account/logout') {
    if (token && token !== DEMO) await dash('POST', '/logout', { token }).catch(() => {});
    setToken(res, null);
    return sendJson(res, 200, { ok: true });
  }
  if (!token) return sendJson(res, 401, { error: 'login' });
  if (token === DEMO) {
    if (req.method === 'GET' && p === '/api/account/me') return sendJson(res, 200, demoMe());
    return demoNo(res);
  }
  try {
    if (req.method === 'GET' && p === '/api/account/me') {
      const r = await dash('GET', '/me?token=' + encodeURIComponent(token));
      (r.bookings || []).forEach((b) => { b.payUrl = safeUrl(b.payUrl); (b.invoices || []).forEach((i) => { i.url = safeUrl(i.url); }); });
      return sendJson(res, 200, r);
    }
    if (req.method === 'POST' && p === '/api/account/booking') {
      const out = { token, id: txt(body.id, 60) };
      if (body.dress !== undefined) out.dress = txt(body.dress, 40);
      if (Array.isArray(body.exclusions)) out.exclusions = body.exclusions.map((x) => txt(x, 80)).filter(Boolean).slice(0, 300);
      return sendJson(res, 200, await dash('POST', '/me/booking', out));
    }
    if (req.method === 'GET' && p === '/api/account/odoo') {
      const r = await dash('GET', '/me/odoo-signup?token=' + encodeURIComponent(token));
      return sendJson(res, 200, { url: safeUrl(r.url || r.signupUrl || r.link) });
    }
  } catch (e) {
    if (e.status === 401) setToken(res, null);
    return accErr(res, e);
  }
  return sendJson(res, 404, { error: 'not_found' });
}

/* ---------- e-invitations (dashboard: server/invites.js) ----------
   The host's page uses their sign-in cookie; guests (/i/<code>), family helpers (/d/<code>) and the door scanner
   (/scan?k=) use their own secret code. Pictures of the cards are served at /c/<file> for WhatsApp and the pages. */
const code = (v) => (/^[A-Za-z0-9_-]{10,40}$/.test(String(v || '')) ? String(v) : '');
async function handleInv(req, res, url) {
  const p = url.pathname;
  if (!backendOn()) return sendJson(res, 503, { error: 'off', message: 'الخدمة مو متوفرة الحين، جرب بعد شوي.' });
  const ip = ipOf(req);
  const big = p === '/api/inv/host' || p === '/api/inv/delegate' ? 7 * 1024 * 1024 : 64 * 1024;
  const body = req.method === 'POST' ? await readBody(req, big).then((t) => JSON.parse(t || '{}')).catch(() => null) : {};
  if (body === null) return sendJson(res, 400, { error: 'invalid_json', message: 'الملف كبير أو غير صالح.' });
  const D = '/invites/';
  try {
    if (p === '/api/inv/host') {
      const token = tokenOf(req);
      if (!token) return sendJson(res, 401, { error: 'login' });
      if (token === DEMO) {
        const v = req.method === 'GET' ? demoHost(txt(url.searchParams.get('id'), 60)) : null;
        return v ? sendJson(res, 200, v) : req.method === 'GET' ? sendJson(res, 404, { error: 'no_package', message: 'هالحجز ما فيه باقة الدعوات.' }) : demoNo(res);
      }
      const id = txt(req.method === 'GET' ? url.searchParams.get('id') : body.id, 60);
      if (req.method === 'GET') return sendJson(res, 200, await dash('GET', D + 'host?token=' + encodeURIComponent(token) + '&id=' + encodeURIComponent(id), null, 15000));
      if (tooMany(ip, 'invhost', 600)) return sendJson(res, 429, { error: 'too_many', message: 'طلبات كثيرة، جرب بعد شوي.' });
      const data = plain(body.data);
      if (body.action === 'readList') {
        if (!photoOk(data.image)) return sendJson(res, 422, { error: 'photo', message: 'ارفع صورة JPG أو PNG.' });
        if (tooMany(ip, 'invphoto', 30) || tooMany(id, 'photo-booking', 40, 86400000) || siteBusy('photo')) return sendJson(res, 429, { error: 'too_many', message: 'صور كثيرة، جرب بعد شوي.' });
      }
      if ((body.action === 'cardImage' || body.action === 'addPass') && !photoOk(data.data)) return sendJson(res, 422, { error: 'photo', message: 'ارفع صورة JPG أو PNG.' });
      return sendJson(res, 200, await dash('POST', D + 'host', { token, id, action: txt(body.action, 30), data }, body.action === 'readList' ? 120000 : 30000));
    }
    if (p === '/api/inv/guest') {
      const t = code(req.method === 'GET' ? url.searchParams.get('t') : body.t);
      if (!t) return sendJson(res, 404, { error: 'not_found', message: 'الدعوة غير موجودة.' });
      if (req.method === 'GET') return sendJson(res, 200, await dash('GET', D + 'guest?t=' + t));
      if (tooMany(ip, 'invreply', 60)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثيرة، جرب بعد شوي.' });
      return sendJson(res, 200, await dash('POST', D + 'guest', { t, yes: !!body.yes, count: Math.round(Number(body.count) || 0) }));
    }
    if (p === '/api/inv/delegate') {
      const t = code(req.method === 'GET' ? url.searchParams.get('t') : body.t);
      if (!t) return sendJson(res, 404, { error: 'not_found', message: 'الرابط غير صالح.' });
      /* the helper's sign-in (a WhatsApp code to their own number) lives in an HttpOnly cookie for this link only */
      const ck = 'ced_' + crypto.createHash('sha256').update(t).digest('hex').slice(0, 12);
      const sm = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + ck + '=([A-Za-z0-9_-]{20,64})'));
      const s = sm ? sm[1] : '';
      if (req.method === 'GET') return sendJson(res, 200, await dash('GET', D + 'delegate?t=' + t + '&s=' + encodeURIComponent(s)));
      if (body.action === 'codeStart') {
        if (tooMany(ip, 'otp', 6) || tooMany(t, 'otp-link', 5) || siteBusy('otp')) return sendJson(res, 429, { error: 'too_many', message: 'طلبت رموز كثير. جرب بعد ساعة.' });
        return sendJson(res, 200, await dash('POST', D + 'delegate', { t, action: 'codeStart' }, 15000));
      }
      if (body.action === 'codeVerify') {
        if (tooMany(ip, 'verify', 20) || tooMany(t, 'verify-link', 15)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
        const r = await dash('POST', D + 'delegate', { t, action: 'codeVerify', code: String(body.code || '').replace(/[^\d٠-٩]/g, '').slice(0, 8) });
        if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(r.session || ''))) return sendJson(res, 502, { error: 'failed', message: 'صار خطأ، جرب مرة ثانية.' });
        res.setHeader('Set-Cookie', `${ck}=${r.session}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}`);
        return sendJson(res, 200, { ok: true });
      }
      if (tooMany(ip, 'invdel', 300)) return sendJson(res, 429, { error: 'too_many', message: 'طلبات كثيرة، جرب بعد شوي.' });
      const data = plain(body.data);
      if (body.action === 'readList') {
        if (!photoOk(data.image)) return sendJson(res, 422, { error: 'photo', message: 'ارفع صورة JPG أو PNG.' });
        if (tooMany(ip, 'invphoto', 30) || tooMany(t, 'photo-link', 20, 86400000) || siteBusy('photo')) return sendJson(res, 429, { error: 'too_many', message: 'صور كثيرة، جرب بعد شوي.' });
      }
      return sendJson(res, 200, await dash('POST', D + 'delegate', { t, s, action: txt(body.action, 20), data }, body.action === 'readList' ? 120000 : 20000));
    }
    if (p === '/api/inv/scan') {
      const k = code(req.method === 'GET' ? url.searchParams.get('k') : body.k);
      if (!k) return sendJson(res, 404, { error: 'not_found', message: 'رابط الماسح غير صالح.' });
      if (req.method === 'GET') return sendJson(res, 200, await dash('GET', D + 'scan?k=' + k));
      if (tooMany(ip, 'scan', 3000)) return sendJson(res, 429, { error: 'too_many', message: 'طلبات كثيرة، جرب بعد شوي.' });
      return sendJson(res, 200, await dash('POST', D + 'scan', { k, code: txt(body.code, 200), n: Math.round(Number(body.n) || 0) }));
    }
  } catch (e) {
    if (e.status === 401 && p === '/api/inv/host') setToken(res, null);
    return accErr(res, e);
  }
  return sendJson(res, 404, { error: 'not_found' });
}
/* ---------- «موعدي · Mawidi» (dashboard: server/ontime.js, Ali 8 Dec 2026) ----------
   Free appointments and WhatsApp reminders. Anyone signs in with a WhatsApp code; the dashboard's token stays in its
   own HttpOnly cookie (ot_s). Invitees answer on /r/<code> without signing in. */
const OT_COOKIE = 'ot_s';
function otToken(req) { const m = String(req.headers.cookie || '').match(/(?:^|;\s*)ot_s=([A-Za-z0-9_-]{20,80})/); return m ? m[1] : null; }
function otSet(res, token) { res.setHeader('Set-Cookie', `${OT_COOKIE}=${token || ''}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${token ? 60 * 86400 : 0}`); }
async function handleOt(req, res, url) {
  const p = url.pathname;
  if (!backendOn()) return sendJson(res, 503, { error: 'off', message: 'الخدمة مو متوفرة الحين، جرب بعد شوي.' });
  const ip = ipOf(req), D = '/ontime/';
  const big = p === '/api/ot/app' ? 5 * 1024 * 1024 : 16 * 1024;
  const body = req.method === 'POST' ? await readBody(req, big).then((t) => JSON.parse(t || '{}')).catch(() => null) : {};
  if (body === null) return sendJson(res, 400, { error: 'invalid_json', message: 'الملف كبير أو غير صالح.' });
  try {
    if (req.method === 'POST' && p === '/api/ot/start') {
      if (tooMany(ip, 'otp', 6)) return sendJson(res, 429, { error: 'too_many', message: 'طلبت رموز كثير. جرب بعد ساعة.' });
      const phone = kwPhone(body.phone);
      if (!phone) return sendJson(res, 422, { error: 'phone', message: 'اكتب رقم موبايل كويتي من 8 أرقام.' });
      if (tooMany(phone, 'otp-phone', 5) || siteBusy('otp')) return sendJson(res, 429, { error: 'too_many', message: 'طلبت رموز كثير. جرب بعد ساعة.' });
      const r = await dash('POST', D + 'login/start', { phone }, 15000, { 'X-Client-IP': ip });
      return sendJson(res, 200, { ok: true, phone, wait: r.wait || 60 });
    }
    if (req.method === 'POST' && p === '/api/ot/verify') {
      if (tooMany(ip, 'verify', 20)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
      const phone = kwPhone(body.phone), c = String(body.code || '').replace(/\D/g, '').slice(0, 8);
      if (!phone || c.length < 6) return sendJson(res, 422, { error: 'code', message: 'اكتب الرمز كامل.' });
      if (tooMany(phone, 'verify-phone', 15)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثير. جرب بعد ساعة.' });
      const r = await dash('POST', D + 'login/verify', { phone, code: c });
      if (!/^[A-Za-z0-9_-]{20,80}$/.test(String(r.token || ''))) throw Object.assign(new Error('الرمز غلط'), { status: 401 });
      otSet(res, r.token);
      return sendJson(res, 200, { ok: true, account: !!r.account, name: r.name || '' });
    }
    if (req.method === 'POST' && p === '/api/ot/logout') { const t = otToken(req); if (t) await dash('POST', D + 'logout', { token: t }).catch(() => {}); otSet(res, null); return sendJson(res, 200, { ok: true }); }
    if (p === '/api/ot/app') {
      let t = otToken(req);
      /* signed in on the site (WhatsApp code or www.cavaraty.com e-mail): the same person in Mawidi (Ali, 8 Dec 2026) */
      if (!t && tokenOf(req)) {
        try { const r = await dash('POST', D + 'login/site', { token: tokenOf(req) }); if (/^[A-Za-z0-9_-]{20,80}$/.test(String(r.token || ''))) { t = r.token; otSet(res, t); } }
        catch (e) { if (e.status === 409) return sendJson(res, 409, { error: 'no_phone', message: e.message }); }
      }
      if (!t) return sendJson(res, 401, { error: 'login' });
      if (req.method === 'GET') return sendJson(res, 200, await dash('GET', D + 'app?token=' + encodeURIComponent(t)));
      if (tooMany(ip, 'otapp', 600)) return sendJson(res, 429, { error: 'too_many', message: 'طلبات كثيرة، جرب بعد شوي.' });
      const data = plain(body.data), action = txt(body.action, 20);
      for (const k of ['pic', 'card']) if (data[k] && !photoOk(data[k])) return sendJson(res, 422, { error: 'photo', message: 'ارفع صورة JPG أو PNG.' });
      if (action === 'add' && tooMany(ip, 'otadd', 120)) return sendJson(res, 429, { error: 'too_many', message: 'طلبات كثيرة، جرب بعد شوي.' });
      return sendJson(res, 200, await dash('POST', D + 'app', { token: t, action, data }, 30000));
    }
    /* "add to my phone calendar" from the invite page (Ali, 8 Dec): an .ics file that iPhone and Android open in their calendar */
    if (req.method === 'GET' && p === '/api/ot/ics') {
      const t = code(url.searchParams.get('t'));
      if (!t) return sendJson(res, 404, { error: 'not_found', message: 'الرابط غير صالح.' });
      if (tooMany(ip, 'otics', 120)) return sendJson(res, 429, { error: 'too_many', message: 'طلبات كثيرة، جرب بعد شوي.' });
      const g = await dash('GET', D + 'r?t=' + t);
      const ics = otIcs(g, t);
      if (!ics) return sendJson(res, 404, { error: 'not_found', message: 'الموعد غير متوفر.' });
      res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="on-time.ics"', 'Cache-Control': 'no-store' });
      return res.end(ics);
    }
    if (p === '/api/ot/r') {
      const t = code(req.method === 'GET' ? url.searchParams.get('t') : body.t);
      if (!t) return sendJson(res, 404, { error: 'not_found', message: 'الرابط غير صالح.' });
      if (req.method === 'GET') return sendJson(res, 200, await dash('GET', D + 'r?t=' + t));
      if (tooMany(ip, 'otreply', 60)) return sendJson(res, 429, { error: 'too_many', message: 'محاولات كثيرة، جرب بعد شوي.' });
      const out = { t, act: txt(body.act, 20) };
      if (out.act === 'bday') { out.d = Number(body.d) || 0; out.m = Number(body.m) || 0; out.y = Number(body.y) || 0; }
      if (out.act === 'propose') { out.date = txt(body.date, 10); out.time = txt(body.time, 5); out.note = txt(body.note, 120); }
      if (out.act === 'conflict') { out.other = txt(body.other, 30); out.choice = txt(body.choice, 10); }
      return sendJson(res, 200, await dash('POST', D + 'r', out));
    }
  } catch (e) {
    if (e.status === 401 && p === '/api/ot/app') otSet(res, null);
    return accErr(res, e);
  }
  return sendJson(res, 404, { error: 'not_found' });
}
/* a Mawidi points pack link from the WhatsApp chat (Ali, 8 Dec): /p/<code> makes the order and opens its payment page */
async function otPay(req, res, c) {
  const back = (msg) => { res.writeHead(302, { Location: '/on-time/app?v=pts' + (msg ? '&m=' + encodeURIComponent(msg) : ''), 'Cache-Control': 'no-store' }); res.end(); };
  if (!backendOn() || tooMany(ipOf(req), 'otpay', 30)) return back('');
  try {
    const r = await dash('GET', '/ontime/pay?c=' + encodeURIComponent(c), null, 30000);
    if (!/^https:\/\//.test(String(r.payUrl || ''))) return back('');
    res.writeHead(302, { Location: r.payUrl, 'Cache-Control': 'no-store' }); return res.end();
  } catch (e) { return back(e.message || ''); }
}
/* one calendar event (times are Kuwait, UTC+3, written as UTC) with a reminder an hour before */
function otIcs(g, t) {
  if (!g || !/^\d{4}-\d{2}-\d{2}$/.test(String(g.date || '')) || !/^\d{2}:\d{2}$/.test(String(g.time || ''))) return '';
  const start = Date.parse(g.date + 'T' + g.time + ':00Z') - 3 * 3600000, end = start + Math.max(15, Math.min(720, Number(g.dur) || 60)) * 60000;
  const z = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const esc = (v) => String(v == null ? '' : v).replace(/[\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n').slice(0, 300);
  const link = 'https://events.cavaraty.com/r/' + t, from = g.from && g.from.name ? g.from.name : '';
  const desc = [from ? 'موعد مع ' + from : '', g.note || '', 'تفاصيل الموعد: ' + link].filter(Boolean).join('\n');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cavaraty Events//Mawidi//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    'UID:ot-' + t + '@events.cavaraty.com', 'DTSTAMP:' + z(Date.now()), 'DTSTART:' + z(start), 'DTEND:' + z(end),
    'SUMMARY:' + esc(g.title || 'موعد'), 'DESCRIPTION:' + esc(desc), 'URL:' + link];
  if (g.place) L.push('LOCATION:' + esc(g.place));
  if (g.status !== 'on') L.push('STATUS:CANCELLED');
  L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(g.title || 'موعد'), 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
  return L.join('\r\n') + '\r\n';
}
/* Mawidi pictures: logos, photos and appointment cards (WhatsApp fetches the card for the invite) */
async function otPic(res, name) {
  if (!/^o[A-Za-z0-9_-]{10,20}\.(jpg|png)$/.test(name) || !backendOn()) { res.writeHead(404); return res.end(); }
  try {
    const r = await fetch(config.dashboardApiUrl + '/ontime/pic?f=' + name, { headers: { 'X-Api-Key': config.dashboardApiKey }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) { res.writeHead(404); return res.end(); }
    const buf = Buffer.from(await r.arrayBuffer());
    res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'Content-Length': buf.length });
    return res.end(buf);
  } catch (e) { console.error('on time picture failed', e.message); res.writeHead(502); return res.end(); }
}
/* a card picture from the dashboard (WhatsApp fetches it for the invite's header) */
async function cardPic(res, name) {
  if (!/^([cpqs][A-Za-z0-9_-]{8,20}\.(jpg|png|webp)|g[A-Za-z0-9_-]{8,40}\.png)$/.test(name) || !backendOn()) { res.writeHead(404); return res.end(); }
  try {
    const r = await fetch(config.dashboardApiUrl + '/invites/card?f=' + name, { headers: { 'X-Api-Key': config.dashboardApiKey }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) { res.writeHead(404); return res.end(); }
    const buf = Buffer.from(await r.arrayBuffer());
    res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'Content-Length': buf.length });
    return res.end(buf);
  } catch (e) { console.error('card picture failed', e.message); res.writeHead(502); return res.end(); }
}

async function handleApi(req, res, url) {
  const p = url.pathname;
  if (p.startsWith('/api/account/')) return handleAccount(req, res, p);
  if (p.startsWith('/api/inv/')) return handleInv(req, res, url);
  if (p.startsWith('/api/ot/')) return handleOt(req, res, url);
  /* «رد عليه» on a Mawidi greeting card (Ali, 8 Dec): Meta refuses wa.me in template buttons, so the button comes here */
  { const w = /^\/w\/(\d{8,15})$/.exec(p); if (w) { res.writeHead(302, { Location: 'https://wa.me/' + w[1], 'Cache-Control': 'no-store' }); return res.end(); } }
  if (req.method === 'GET' && p === '/api/health') return sendJson(res, 200, { ok: true, backend: backendOn() });

  if (req.method === 'GET' && p === '/api/site') {
    return sendJson(res, 200, { contact: config.contact, deposit: config.deposit, minGuests: config.minGuests, maxGuests: config.maxGuests, extraStaffPrice: config.extraStaffPrice, maxExtraStaff: config.maxExtraStaff, invitePrices: config.invitePrices, doorScanPrice: config.doorScanPrice, guestCarePrice: config.guestCarePrice });
  }

  if (req.method === 'GET' && p === '/api/quote') {
    const tier = tierOf(url.searchParams.get('invites')), code = codeOf(url.searchParams.get('code'));
    const ex = { doorScan: url.searchParams.get('doorScan'), guestCare: url.searchParams.get('guestCare') };
    /* trying codes one after another: 30 an hour from one address, 600 an hour for the whole site */
    if (code && (tooMany(ipOf(req), 'code', 30) || tooMany('*', 'all-code', 600))) return sendJson(res, 429, { error: 'too_many' });
    if (url.searchParams.get('service') === 'invites') return tier ? sendJson(res, 200, await quote(0, 0, tier, 'invites', code, ex)) : sendJson(res, 422, { error: 'invitesTier' });
    const g = Math.round(Number(url.searchParams.get('guests')));
    if (!(g >= config.minGuests && g <= config.maxGuests)) return sendJson(res, 422, { error: 'guests' });
    return sendJson(res, 200, await quote(g, extraOf(url.searchParams.get('extra')), tier, 'covers', code, ex));
  }

  if (req.method === 'GET' && p === '/api/availability') {
    const from = url.searchParams.get('from'), to = url.searchParams.get('to');
    if (!isDay(from) || !isDay(to) || to < from || Date.parse(to) - Date.parse(from) > 100 * 86400000) return sendJson(res, 422, { error: 'range' });
    return sendJson(res, 200, await availability(from, to));
  }

  if (req.method === 'POST' && p === '/api/bookings') {
    const ip = ipOf(req);
    if (tooMany(ip) || siteBusy('book')) return sendJson(res, 429, { error: 'too_many' });
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { return sendJson(res, 400, { error: 'invalid_json' }); }
    const { booking, errors } = cleanBooking(body);
    if (errors.length) return sendJson(res, 422, { error: 'validation', fields: errors });

    const av = await availability(booking.date, booking.date);
    const free = av.days[booking.date] ? av.days[booking.date].free : config.coversPerDay;
    if (booking.guests && free < booking.guests) return sendJson(res, 409, { error: 'full', free });

    const extra = booking.extraStaff; // sent as its own field too (dashboard field extraStaff, 0-4)
    const q = await quote(booking.guests, extra, booking.invitesTier, booking.service, booking.couponCode);
    /* a code that stopped working since the customer applied it (used up, expired): tell them before booking */
    if (booking.couponCode && q.couponError && q.couponError !== 'offline') return sendJson(res, 422, { error: 'coupon', reason: q.couponError });
    if (backendOn()) {
      try {
        const r = await dash('POST', '/bookings', booking, 25000);
        const b = r.booking || {};
        return sendJson(res, 201, { ref: b.order || b.id, date: booking.date, guests: booking.guests, service: booking.service, invitesTier: booking.invitesTier, total: b.total != null ? b.total : q.total, discount: b.discount || 0, deposit: b.deposit != null ? b.deposit : q.deposit, payUrl: safePayUrl(b.payUrl) });
      } catch (e) {
        console.error('booking forward failed', e.message);
        if (['unknown', 'expired', 'used_up', 'not_for_service'].includes(e.code)) return sendJson(res, 422, { error: 'coupon', reason: e.code });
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

/* invitation pages: /i/<code> guest, /d/<code> family helper, /scan door scanner, /invitations host (Arabic) */
const ASSET_VER = Date.now().toString(36);
const INV_PAGES = [[/^\/i\/[A-Za-z0-9_-]{10,40}\/?$/, '/inv/invite.html'], [/^\/d\/[A-Za-z0-9_-]{10,40}\/?$/, '/inv/delegate.html'], [/^\/scan\/?$/, '/inv/scan.html'], [/^\/invitations\/?$/, '/inv/host.html'], [/^(\/en)?\/on-time\/app\/?$/, '/ot/app.html'], [/^\/r\/[A-Za-z0-9_-]{10,40}\/?$/, '/ot/reply.html']];
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  const ip = INV_PAGES.find(([re]) => re.test(rel));
  if (ip) rel = ip[1];
  if (rel === '/en') { res.writeHead(301, { Location: '/en/' + url.search }); return res.end(); }
  /* two services only (Ali, 7 Dec 2026): old page names move to the service pages */
  const moved = { '/how': '/covering', '/addons': '/e-invitations' }[rel.replace(/^\/en(?=\/)/, '').replace(/(\.html|\/)$/, '')];
  if (moved) { res.writeHead(301, { Location: (rel.startsWith('/en/') ? '/en' : '') + moved + url.search }); return res.end(); }
  if (rel.endsWith('/')) rel += 'index.html';
  if (!path.extname(rel)) rel += '.html'; // /book -> /book.html
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep) || rel.includes('\0') || /\/\./.test(rel)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) {
      return fs.readFile(path.join(PUBLIC_DIR, rel.startsWith('/en/') ? 'en/404.html' : '404.html'), (e2, d2) => {
        res.writeHead(404, { 'Content-Type': TYPES['.html'] });
        res.end(e2 ? '<h1>404</h1>' : d2);
      });
    }
    const ext = path.extname(file);
    const cache = ext === '.html' ? 'no-cache' : (rel.startsWith('/assets/fonts/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': cache });
    /* pages ask for this deploy's CSS and JS (?v=), so a browser never mixes a new page with yesterday's cached files */
    res.end(ext === '.html' ? String(data).replace(/((?:href|src)=["'])(\/assets\/[^"'?#]+\.(?:css|js))(["'])/g, '$1$2?v=' + ASSET_VER + '$3') : data);
  });
}

/* browser protections on every answer. Pages use small inline scripts, so scripts are limited to this site (no
   outside scripts can load); pictures may be data:/blob: (cards and photos drawn in the page); the door scanner needs the camera. */
const SECURITY_HEADERS = [
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['X-Frame-Options', 'SAMEORIGIN'],
  ['Strict-Transport-Security', 'max-age=31536000; includeSubDomains'],
  ['Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'],
  ['Cross-Origin-Opener-Policy', 'same-origin'],
  ['Content-Security-Policy', ["default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    "font-src 'self' data:", "connect-src 'self'", "media-src 'self' blob:", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'",
    "form-action 'self'", "frame-ancestors 'self'", 'upgrade-insecure-requests'].join('; ')],
];
/* a POST must come from a page on this same site (Origin, or Referer when a browser leaves Origin out) */
function sameSite(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const from = req.headers.origin || req.headers.referer;
  if (!from) return true; // not a browser (or a very old one): cookies are SameSite=Lax, so no cross-site session rides along
  try {
    const o = new URL(from).host.toLowerCase();
    // our own domains (and Hostinger's preview sites) even when the proxy in front changes the Host header
    return o === host || o === String(req.headers.host || '').toLowerCase() || /(^|\.)cavaraty\.com$/.test(o) || /\.hostingersite\.com$/.test(o);
  } catch { return false; }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  for (const [k, v] of SECURITY_HEADERS) res.setHeader(k, v);
  try {
    if (url.pathname.startsWith('/api/')) {
      /* changes come only from our own pages: another website can't make a visitor's browser post here */
      if (req.method !== 'GET' && req.method !== 'HEAD' && !sameSite(req)) return sendJson(res, 403, { error: 'origin' });
      if (!['GET', 'HEAD', 'POST'].includes(req.method)) return sendJson(res, 405, { error: 'method' });
      return await handleApi(req, res, url);
    }
    if (url.pathname.startsWith('/c/')) return await cardPic(res, url.pathname.slice(3));
    if (url.pathname.startsWith('/o/')) return await otPic(res, url.pathname.slice(3));
    if (/^\/p\/[A-Za-z0-9_-]{10,20}\/?$/.test(url.pathname)) return await otPay(req, res, url.pathname.slice(3).replace(/\/$/, ''));
    return serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    sendJson(res, 500, { error: 'server_error' });
  }
});

server.requestTimeout = 150000; // photo reading can take up to 2 minutes; nothing else is that slow
server.headersTimeout = 20000;
server.listen(config.port, () => console.log(`cavaraty-events listening on :${config.port} (dashboard ${backendOn() ? 'on' : 'off'})`));
