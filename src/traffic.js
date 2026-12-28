'use strict';
/* Compression, caching, state diffs, rate limits and daily traffic counters. */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const store = require('./store');

// ---- only the top-level parts of the state that changed are sent; a new connection gets everything ----
function stateMessage(ws, build, state) {
  const first = !ws.last, last = ws.last || (ws.last = new Map()), parts = [], drop = [];
  for (const [k, v] of Object.entries(state)) {
    const s = JSON.stringify(v);
    if (s === undefined || last.get(k) === s) continue;
    last.set(k, s); parts.push(JSON.stringify(k) + ':' + s);
  }
  for (const k of last.keys()) if (state[k] === undefined) { last.delete(k); drop.push(k); }
  if (!first && !parts.length && !drop.length) return null;
  return `{"type":"${first ? 'state' : 'patch'}","build":${JSON.stringify(build)},"drop":${JSON.stringify(drop)},"state":{${parts.join(',')}}}`;
}

// ---- counters ----
let days = {};
const visitors = new Map(), salt = crypto.randomBytes(16);
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);   // Indian time
const day = () => days[today()] ||= { requests: 0, pageViews: 0, visits: 0, uniqueVisitors: 0, httpBytes: 0, wsBytes: 0, wsConnections: 0, wsSent: 0, wsReceived: 0, wsPayloadBytes: 0, blocked: 0, status: {}, endpoints: {} };
const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
function visit(req) {
  const d = day(), now = Date.now(), id = today() + crypto.createHmac('sha256', salt).update(clientIp(req) + req.headers['user-agent']).digest('hex').slice(0, 16);
  const seen = visitors.get(id); d.pageViews++;
  if (!seen) d.uniqueVisitors++;
  if (!seen || now - seen > 1800000) d.visits++;
  if (visitors.size < 20000 || seen) visitors.set(id, now);
}
function http(url, status, bytes) {
  const d = day(), k = status === 404 ? '(not found)' : url.startsWith('/api/palettes/') ? '/api/palettes/:id' : url.slice(0, 60);
  const e = d.endpoints[k] || (Object.keys(d.endpoints).length < 250 ? (d.endpoints[k] = [0, 0]) : (d.endpoints.other ||= [0, 0]));
  d.requests++; d.httpBytes += bytes; d.status[status] = (d.status[status] || 0) + 1; e[0]++; e[1] += bytes;
}
function countWire(ws) {                       // real compressed bytes written to this socket
  const n = ws._socket ? ws._socket.bytesWritten : ws.seen || 0;
  day().wsBytes += n - (ws.seen || 0); ws.seen = n;
}
store.get('traffic').then((v) => { days = { ...(v || {}), ...days }; }).catch(() => {});
let saved = '';
setInterval(() => {
  for (const k of Object.keys(days).sort().slice(0, -45)) delete days[k];
  for (const [k, t] of visitors) if (!k.startsWith(today()) || Date.now() - t > 86400000) visitors.delete(k);
  const s = JSON.stringify(days); if (s !== saved) { saved = s; store.set('traffic', days).catch(() => {}); }
}, 300000).unref();

// ---- rate limits (generous: ten friends can share one Wi-Fi) ----
const hits = new Map();
function allow(key, max, windowMs) {
  const now = Date.now(); let h = hits.get(key);
  if (!h || now > h.until) { if (hits.size > 5000) hits.clear(); hits.set(key, h = { n: 0, until: now + windowMs }); }
  if (++h.n <= max) return true;
  day().blocked++; return false;
}

// ---- static files: gzip/brotli, ETag, long cache for pictures, smaller WebP copy when there is one ----
const cache = new Map();
function serve(req, res, file, type, transform) {
  const isImage = /\.(png|jpe?g|webp)$/i.test(file);
  if (isImage && /image\/webp/.test(req.headers.accept || '')) {
    const w = file.replace(/\.(png|jpe?g)$/i, '.webp'); if (w !== file && fs.existsSync(w)) { file = w; type = 'image/webp'; }
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const enc = isImage ? '' : /\bbr\b/.test(req.headers['accept-encoding'] || '') ? 'br' : /gzip/.test(req.headers['accept-encoding'] || '') ? 'gzip' : '';
    const key = file + enc; let c = cache.get(key);
    if (!c || c.mtime !== st.mtimeMs) {
      let body = fs.readFileSync(file); if (transform) body = transform(body);
      const etag = '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 20) + enc + '"';
      if (enc) body = enc === 'br' ? zlib.brotliCompressSync(body) : zlib.gzipSync(body);
      cache.set(key, c = { mtime: st.mtimeMs, body, etag });
    }
    const head = { 'Content-Type': type, ETag: c.etag, Vary: isImage ? 'Accept' : 'Accept-Encoding', 'Cache-Control': isImage ? 'public, max-age=604800' : 'no-cache' };
    if (req.headers['if-none-match'] === c.etag) { res.writeHead(304, head); return res.end(); }
    if (enc) head['Content-Encoding'] = enc;
    head['Content-Length'] = c.body.length; res.writeHead(200, head);
    res.end(req.method === 'HEAD' ? undefined : c.body);
  });
}

// ---- private usage page: /admin/stats?key=ADMIN_KEY ----
function statsPage(req, res) {
  const key = process.env.ADMIN_KEY, given = new URL(req.url, 'http://x').searchParams.get('key');
  if (!key || given !== key || !allow('adm' + clientIp(req), 30, 60000)) { res.writeHead(404); return res.end('Not found'); }
  const mb = (n) => (n / 1048576).toFixed(2), month = today().slice(0, 7);
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const total = Object.entries(days).filter(([k]) => k.startsWith(month)).reduce((a, [, d]) => a + d.httpBytes + d.wsBytes, 0);
  const rows = Object.keys(days).sort().reverse().map((k) => { const d = days[k]; return `<tr><td>${k}</td><td>${mb(d.httpBytes + d.wsBytes)}</td><td>${mb(d.httpBytes)}</td><td>${mb(d.wsBytes)}</td><td>${d.uniqueVisitors}</td><td>${d.visits}</td><td>${d.pageViews}</td><td>${d.requests}</td><td>${d.wsConnections}</td><td>${d.wsSent} / ${d.wsReceived}</td><td>${mb(d.wsPayloadBytes)}</td><td>${d.blocked}</td></tr>`; }).join('');
  const d = day(), top = Object.entries(d.endpoints).sort((a, b) => b[1][1] - a[1][1]).slice(0, 25).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v[0]}</td><td>${mb(v[1])}</td></tr>`).join('');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<meta name="viewport" content="width=device-width"><style>body{font:14px sans-serif}td,th{border:1px solid #ccc;padding:4px}table{border-collapse:collapse}</style><h3>This month: ${mb(total)} MB of 5120 MB (bodies and socket bytes; Render's figure will be a bit higher)</h3><table><tr><th>Day<th>Total MB<th>HTTP MB<th>WS MB<th>Unique<th>Visits<th>Page views<th>Requests<th>WS connects<th>WS sent / received<th>WS MB before compression<th>Blocked</tr>${rows}</table><h3>Today by address</h3><table><tr><th>Path<th>Requests<th>MB</tr>${top}</table><p>Status codes today: ${esc(JSON.stringify(d.status))}</p>`);
}
module.exports = { stateMessage, day, visit, http, countWire, allow, clientIp, serve, statsPage };
