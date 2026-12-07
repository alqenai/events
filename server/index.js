// events.cavaraty.com — minimal, dependency-free Node server.
// Serves the static site in /public and a small /api layer.
// Bookings are not stored here: they are forwarded to the dashboard API
// (dash.cavaraty.com), which owns the data. Secrets come from env vars only.

const http = require('http');
const fs = require('fs');
const path = require('path');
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
};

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

function validateBooking(b) {
  const errors = [];
  const today = new Date().toISOString().slice(0, 10);
  if (!b || typeof b !== 'object') return ['invalid_body'];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '') || b.date < today) errors.push('date');
  if (!config.packages.some((p) => p.guests === Number(b.guests))) errors.push('guests');
  if (!b.venue || String(b.venue).trim().length < 2) errors.push('venue');
  if (!b.name || String(b.name).trim().length < 2) errors.push('name');
  if (!/^\+?\d{8,15}$/.test(String(b.phone || '').replace(/\s/g, ''))) errors.push('phone');
  return errors;
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && url.pathname === '/api/packages') {
    return sendJson(res, 200, { currency: 'KWD', packages: config.packages });
  }

  if (req.method === 'POST' && url.pathname === '/api/bookings') {
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { return sendJson(res, 400, { error: 'invalid_json' }); }
    const errors = validateBooking(body);
    if (errors.length) return sendJson(res, 422, { error: 'validation', fields: errors });

    if (!config.dashboardApiUrl) {
      // Dashboard API not wired yet: accept nothing, tell the client clearly.
      return sendJson(res, 503, { error: 'booking_backend_not_configured' });
    }

    const booking = {
      date: body.date,
      guests: Number(body.guests),
      venue: String(body.venue).trim(),
      name: String(body.name).trim(),
      phone: String(body.phone).replace(/\s/g, ''),
      notes: body.notes ? String(body.notes).slice(0, 1000) : '',
    };
    try {
      const r = await fetch(`${config.dashboardApiUrl}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Api-Key': config.dashboardApiKey || '' },
        body: JSON.stringify(booking),
      });
      const data = await r.json().catch(() => ({}));
      return sendJson(res, r.ok ? 201 : 502, r.ok ? data : { error: 'backend_error', detail: data.error && data.error.message });
    } catch (e) {
      console.error('booking forward failed', e.message);
      return sendJson(res, 502, { error: 'backend_unreachable' });
    }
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
      res.writeHead(404, { 'Content-Type': TYPES['.html'] });
      return res.end('<h1>404</h1>');
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    sendJson(res, 500, { error: 'server_error' });
  }
});

server.listen(config.port, () => console.log(`cavaraty-events listening on :${config.port}`));
