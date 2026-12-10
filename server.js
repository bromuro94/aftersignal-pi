'use strict';
/* Zero-dependency backend stub (Node >=18, global fetch).
   Required by Pi: verify identity, approve + complete payments server-side.
   Env: PI_API_KEY (Server API Key from Developer Portal — server only!),
        PI_VALIDATION_KEY (served at /validation-key.txt for domain proof),
        PORT (default 3000; set as Development URL in Developer Portal for Sandbox).
   Platform API base: https://api.minepi.com/v2
     GET  /me                              Authorization: Bearer <user accessToken>
     POST /payments/{id}/approve           Authorization: Key <PI_API_KEY>
     POST /payments/{id}/complete {txid}   Authorization: Key <PI_API_KEY>
   Without PI_API_KEY every /api/* route returns 501 — by design, no fake success. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = process.env.PORT || 3000;
const PI_API_KEY = process.env.PI_API_KEY || '';
const PI_API = 'https://api.minepi.com/v2';
const ROOT = __dirname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain', '.md': 'text/markdown' };

function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); }
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = ''; req.on('data', c => { b += c; if (b.length > 1e6) reject(new Error('body too large')); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { reject(new Error('invalid JSON')); } });
  });
}
async function piApi(method, p, { key, bearer, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Key ${PI_API_KEY}`;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const res = await fetch(`${PI_API}${p}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || `Pi API ${p} HTTP ${res.status}`), { status: res.status });
  return data;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/validation-key.txt') {
      const k = process.env.PI_VALIDATION_KEY;
      if (!k) return json(res, 501, { error: 'PI_VALIDATION_KEY not set (get it from Developer Portal)' });
      res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end(k);
    }
    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
      if (!PI_API_KEY) return json(res, 501, { error: 'PI_API_KEY not configured — register the app in Pi Developer Portal (inside Pi Browser) and set the Server API Key in server env. See README.' });
      const body = await readBody(req);
      const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (url.pathname === '/api/verify') {
        if (!bearer) return json(res, 401, { error: 'missing Bearer accessToken' });
        return json(res, 200, await piApi('GET', '/me', { bearer }));
      }
      if (url.pathname === '/api/payments/approve') {
        if (!body.paymentId) return json(res, 400, { error: 'paymentId required' });
        return json(res, 200, await piApi('POST', `/payments/${encodeURIComponent(body.paymentId)}/approve`, { key: true }));
      }
      if (url.pathname === '/api/payments/complete') {
        if (!body.paymentId || !body.txid) return json(res, 400, { error: 'paymentId and txid required' });
        return json(res, 200, await piApi('POST', `/payments/${encodeURIComponent(body.paymentId)}/complete`, { key: true, body: { txid: body.txid } }));
      }
      if (url.pathname === '/api/payments/incomplete') {
        const p = body.payment || {};
        if (!p.identifier || !p.transaction || !p.transaction.txid)
          return json(res, 400, { error: 'incomplete payment has no txid yet; nothing to complete' });
        return json(res, 200, await piApi('POST', `/payments/${encodeURIComponent(p.identifier)}/complete`, { key: true, body: { txid: p.transaction.txid } }));
      }
      return json(res, 404, { error: 'unknown api route' });
    }
    // static
    let file = url.pathname === '/' ? '/index.html' : url.pathname;
    const full = path.normalize(path.join(ROOT, file));
    if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory())
      return json(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  } catch (e) { json(res, e.status || 500, { error: e.message }); }
});
if (require.main === module) server.listen(PORT, () => console.log(`AfterSignal Pi on http://localhost:${PORT} (PI_API_KEY ${PI_API_KEY ? 'set' : 'NOT set — /api/* returns 501'})`));
module.exports = server;
