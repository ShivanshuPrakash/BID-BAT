'use strict';
/* Usernames + PINs (no email) and each host's saved palettes. A palette = named list of players, the room sizes it suits, and agreed rating changes. */
const crypto = require('crypto');
const store = require('./store');

const SESSION_DAYS = 60;
const key = (u) => String(u).trim().toLowerCase();
const fail = (m, code = 400) => { const e = new Error(m); e.code = code; throw e; };
const tries = new Map();   // rate limit by username and by ip: { n, until, first }

function checkName(u) {
  u = String(u ?? '').trim();
  if (!/^[A-Za-z0-9 _-]{2,20}$/.test(u)) fail('Username must be 2 to 20 letters, numbers, spaces, - or _');
  return u;
}
function checkPin(p) { p = String(p ?? ''); if (!/^\d{4,8}$/.test(p)) fail('PIN must be 4 to 8 digits'); return p; }
const hashPin = (pin, salt) => new Promise((res, rej) => crypto.scrypt(pin, salt, 32, (e, k) => (e ? rej(e) : res(k))));

function limited(k, now) { const t = tries.get(k); return !!(t && t.until && t.until > now); }
function miss(k, max, now, windowMs) {
  const t = tries.get(k) || { n: 0, first: now };
  if (now - t.first > windowMs) { t.n = 0; t.first = now; }
  t.n++; if (t.n >= max) { t.until = now + 60000; t.n = 0; t.first = now; }
  tries.set(k, t);
}

/** Creates the account if the username is new, otherwise checks the PIN. */
async function login(username, pin, ip = '', now = Date.now()) {
  const name = checkName(username); pin = checkPin(pin);
  const uk = 'u:' + key(name), ik = 'i:' + ip;
  if (limited(uk, now) || limited(ik, now)) fail('Too many tries. Wait a minute and try again.', 429);
  const acct = await store.get('acct:' + key(name));
  let created = false, display = name;
  if (!acct) {
    const salt = crypto.randomBytes(16);
    await store.set('acct:' + key(name), { name, salt: salt.toString('hex'), hash: (await hashPin(pin, salt)).toString('hex'), at: now });
    created = true;
  } else {
    const h = await hashPin(pin, Buffer.from(acct.salt, 'hex'));
    if (!crypto.timingSafeEqual(h, Buffer.from(acct.hash, 'hex'))) { miss(uk, 5, now, 600000); miss(ik, 20, now, 600000); fail('Incorrect username or PIN', 401); }
    display = acct.name;
  }
  const token = crypto.randomBytes(24).toString('hex');
  await store.set('sess:' + token, { user: display, exp: now + SESSION_DAYS * 86400000 });
  return { token, user: display, created };
}
async function register(username, pin) { return login(username, pin); }
async function verify(token, now = Date.now()) {
  if (!token || !/^[0-9a-f]{48}$/.test(String(token))) return null;
  const s = await store.get('sess:' + token);
  if (!s) return null;
  if (s.exp < now) { await store.del('sess:' + token); return null; }
  return s.user;
}
async function logout(token) { if (/^[0-9a-f]{48}$/.test(String(token || ''))) await store.del('sess:' + token); }

function cleanPalette(p) {
  if (!p || typeof p !== 'object') fail('Bad palette');
  const name = String(p.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) fail('Give the palette a name');
  const sizes = [...new Set((Array.isArray(p.sizes) ? p.sizes : []).map(Number))].filter((n) => Number.isInteger(n) && n >= 2 && n <= 10).sort((a, b) => a - b);
  const ids = [...new Set((Array.isArray(p.ids) ? p.ids : []).map(Number))];
  if (ids.some((i) => !Number.isInteger(i) || i < 0)) fail('Bad player list');
  if (ids.length > 400) fail('Too many players in one palette');
  const ratings = {};
  for (const [k, v] of Object.entries(p.ratings && typeof p.ratings === 'object' ? p.ratings : {})) {
    const d = Number(v);
    if (!Number.isInteger(d) || Math.abs(d) > 10) fail('A rating change can be at most 10 points up or down');
    if (d !== 0 && ids.includes(Number(k))) ratings[Number(k)] = d;
  }
  return { id: String(p.id || ''), name, sizes, ids, ratings };
}
async function listPalettes(user) { return ((await store.get('pal:' + key(user))) || []).sort((a, b) => a.name.localeCompare(b.name)); }
async function savePalette(user, pal) {
  const c = cleanPalette(pal), all = (await store.get('pal:' + key(user))) || [];
  if (!c.id) c.id = crypto.randomBytes(4).toString('hex');
  const i = all.findIndex((x) => x.id === c.id);
  if (i >= 0) all[i] = c; else { if (all.length >= 30) fail('You can keep up to 30 palettes. Delete one first.'); all.push(c); }
  await store.set('pal:' + key(user), all);
  return c;
}
async function deletePalette(user, id) { const all = ((await store.get('pal:' + key(user))) || []).filter((x) => x.id !== id); await store.set('pal:' + key(user), all); }
async function paletteForHost(token, id) { const u = await verify(token); if (!u) return null; return (await listPalettes(u)).find((p) => p.id === id) || null; }

function body(req) {
  return new Promise((res, rej) => {
    let b = '', n = 0;
    req.on('data', (c) => { n += c.length; if (n > 100000) { rej(Object.assign(new Error('Too large'), { code: 413 })); req.destroy(); } else b += c; });
    req.on('end', () => { try { res(b ? JSON.parse(b) : {}); } catch { rej(new Error('Bad request')); } });
  });
}
function handleApi(req, res, url) {
  if (!(url.startsWith('/api/account') || url.startsWith('/api/palettes'))) return false;
  const out = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
  (async () => {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
    const tok = String(req.headers['x-token'] || '');
    if (req.method === 'POST' && url === '/api/account/login') { const b = await body(req); return out(200, { ok: true, ...(await login(b.username, b.pin, ip)) }); }
    if (req.method === 'POST' && url === '/api/account/logout') { await logout(tok); return out(200, { ok: true }); }
    const user = await verify(tok);
    if (url === '/api/account/me') return user ? out(200, { user }) : out(401, { error: 'Please log in again' });
    if (!user) return out(401, { error: 'Please log in again' });
    if (req.method === 'GET' && url === '/api/palettes') return out(200, { palettes: await listPalettes(user) });
    if (req.method === 'POST' && url === '/api/palettes') return out(200, { palette: await savePalette(user, await body(req)) });
    if (req.method === 'DELETE' && url.startsWith('/api/palettes/')) { await deletePalette(user, url.slice(14)); return out(200, { ok: true }); }
    return out(404, { error: 'Not found' });
  })().catch((e) => out(e.code >= 400 && e.code < 600 ? e.code : 400, { error: e.message || 'Bad request' }));
  return true;
}
module.exports = { register, login, verify, logout, listPalettes, savePalette, deletePalette, paletteForHost, handleApi, _reset: () => tries.clear() };
