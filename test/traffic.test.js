'use strict';
process.env.STORE_FILE = require('os').tmpdir() + '/bb-traffic.json'; process.env.ADMIN_KEY = 'k';
const test = require('node:test'), assert = require('node:assert'), http = require('http'), WebSocket = require('ws');
const { server } = require('../src/server');
let port;
const get = (p, headers = {}) => new Promise((ok) => http.get({ port, path: p, headers }, (r) => { const b = []; r.on('data', (x) => b.push(x)); r.on('end', () => ok({ status: r.statusCode, h: r.headers, size: Buffer.concat(b).length, text: Buffer.concat(b).toString() })); }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(() => new Promise((r) => server.listen(0, () => { port = server.address().port; r(); })));
test.after(() => setTimeout(() => process.exit(), 100));

test('compression, ETag, image cache, bad URL, stats', async () => {
  const a = await get('/app.js', { 'accept-encoding': 'br' });
  assert.equal(a.h['content-encoding'], 'br'); assert.ok(a.size < 60000);
  assert.equal((await get('/app.js', { 'accept-encoding': 'br', 'if-none-match': a.h.etag })).status, 304);
  const img = await get('/logos/KKR.png', { accept: 'image/webp' });
  assert.equal(img.h['content-type'], 'image/webp'); assert.match(img.h['cache-control'], /604800/);
  assert.equal((await get('/%')).status, 400);
  assert.equal((await get('/admin/stats?key=no')).status, 404);
  assert.match((await get('/admin/stats?key=k')).text, /This month/);
});

test('10 players: patches rebuild the full state, reconnect works', async () => {
  const sockets = [];
  const open = (first) => new Promise((done) => {
    const ws = new WebSocket(`ws://localhost:${port}/ws`); sockets.push(ws); ws.patches = 0;
    ws.on('open', () => ws.send(JSON.stringify(first)));
    ws.on('message', (d) => { const m = JSON.parse(d); if (m.type === 'joined') ws.joined = m; if (m.type === 'error') ws.error = m.message;
      if (m.type === 'state') { ws.s = m.state; done(ws); } if (m.type === 'patch') { ws.patches++; ws.s = { ...ws.s, ...m.state }; for (const k of m.drop) delete ws.s[k]; } });
  });
  const tx = async (ws, m) => { ws.send(JSON.stringify(m)); await wait(120); };
  const all = [await open({ action: 'create', name: 'p1', team_name: 'T1' })], code = all[0].joined.code;
  for (let i = 2; i <= 10; i++) all.push(await open({ action: 'join', code, name: 'p' + i, team_name: 'T' + i }));
  await tx(all[0], { action: 'start_selection' }); await wait(300);
  const ids = all[0].s.players.map((p) => p.id);
  for (const [i, ws] of all.entries()) { await tx(ws, { action: 'select_players', ids: ids.slice(i * 15, i * 15 + 20), wish: [] }); await tx(ws, { action: 'ready', on: true }); }
  await tx(all[0], { action: 'start_auction' }); await wait(500);
  assert.equal(all[0].s.phase, 'auction', all[0].error);
  await tx(all[1], { action: 'bid' }); await wait(2500);
  all[9].close(); await wait(200);
  all[9] = await open({ action: 'rejoin', code, token: all[9].joined.token }); await wait(2500);
  assert.equal(all[9].s.phase, 'auction');
  const strip = (s) => JSON.stringify([s.phase, s.teams, s.sold_log, s.unsold, s.pool_size]);
  for (const ws of all) assert.equal(strip(ws.s), strip(all[0].s));
  assert.ok(all[0].patches > 5);
  sockets.forEach((w) => w.close());
});
