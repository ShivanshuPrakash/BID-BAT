'use strict';
// Real WebSocket flow against a live server. Starts its own server on a random port.
process.env.STORE_FILE = require('path').join(require('os').tmpdir(), 'bidbat-e2e-' + process.pid + '.json');
const WebSocket = require('ws');
const assert = require('node:assert/strict');
const { server } = require('../src/server');

const open = (url) => new Promise((res) => { const ws = new WebSocket(url); ws.msgs = []; ws.waiters = [];
  ws.on('message', (d) => { const m = JSON.parse(d); ws.msgs.push(m); ws.waiters = ws.waiters.filter((w) => !w(m)); }); ws.on('open', () => res(ws)); });
const wait = (ws, pred, ms = 8000) => new Promise((res, rej) => { const hit = ws.msgs.slice().reverse().find(pred); if (hit) return res(hit);
  const t = setTimeout(() => rej(new Error('timeout')), ms); ws.waiters.push((m) => { if (pred(m)) { clearTimeout(t); res(m); return true; } return false; }); });
const tx = (ws, o) => ws.send(JSON.stringify(o));

server.listen(0, async () => {
  const url = `ws://127.0.0.1:${server.address().port}/ws`;
  try {
    const h = await open(url), g = await open(url);
    tx(h, { action: 'create', name: 'Host', team_name: 'CSK', settings: { squad_size: 12, purse: 5000, bid_timer: 2, selection_window: 600, ground: 'Wankhede' } });
    const hj = await wait(h, (m) => m.type === 'joined');
    tx(g, { action: 'join', code: hj.code, name: 'Guest', team_name: 'Dhoni Army', color: '#12abcd' });
    const gj = await wait(g, (m) => m.type === 'joined');
    await wait(h, (m) => m.type === 'state' && m.state.teams.length === 2);
    tx(h, { action: 'start_selection' });
    const sel = await wait(g, (m) => m.type === 'state' && m.state.phase === 'selection'); assert.equal(sel.state.players.length, 665);
    tx(h, { action: 'select_players', ids: [1, 2] }); tx(g, { action: 'select_players', ids: [9] });   // only the host's list counts
    await new Promise((r) => setTimeout(r, 300));
    tx(h, { action: 'open_arena' }); const ar = await wait(g, (m) => m.type === 'state' && m.state.arena); assert.deepEqual(ar.state.shared.ids, [1, 2]);
    tx(g, { action: 'ask_player', text: 'Rishabh Pant' }); const ask = await wait(h, (m) => m.type === 'state' && m.state.asks.length === 1); assert.ok(ask.state.asks[0].match);
    tx(h, { action: 'resolve_ask', seq: ask.state.asks[0].seq, add: true }); await wait(g, (m) => m.type === 'state' && m.state.shared && m.state.shared.ids.length === 3);
    tx(h, { action: 'start_auction' }); const notReady = await wait(h, (m) => m.type === 'error'); assert.match(notReady.message, /Ready|Waiting/);
    tx(g, { action: 'ready', on: true }); await wait(h, (m) => m.type === 'state' && m.state.teams.find((t) => t.id === gj.pid)?.ready);
    tx(h, { action: 'start_auction' });
    const live = await wait(g, (m) => m.type === 'state' && m.state.step === 'bidding'); console.log('auction on:', live.state.current.name);
    tx(g, { action: 'bid' });
    const res = await wait(h, (m) => m.type === 'state' && m.state.step === 'result'); console.log('result:', res.state.result.status, res.state.result.team);
    assert.equal(res.state.result.team, 'Dhoni Army');
    g.close(); await new Promise((r) => setTimeout(r, 200));
    const g2 = await open(url); tx(g2, { action: 'rejoin', code: hj.code, token: gj.token });
    const back = await wait(g2, (m) => m.type === 'state'); const me = back.state.teams.find((t) => t.id === gj.pid);
    console.log('rejoined, squad:', me.squad.map((p) => p.name), 'purse', me.purse); assert.equal(me.squad.length, 1);
    // late join: the friend waits, the host lets him in, he gets the average purse and everyone sees a notice
    const x = await open(url); tx(x, { action: 'join', code: hj.code, name: 'Late', team_name: 'Latecomers' });
    await wait(x, (m) => m.type === 'waiting');
    const req = await wait(h, (m) => m.type === 'state' && m.state.join_requests.length === 1); console.log('late request numbers:', JSON.stringify(req.state.join_requests[0]).slice(0, 160));
    tx(h, { action: 'answer_join', req: req.state.join_requests[0].id, accept: true });
    const xj = await wait(x, (m) => m.type === 'joined'); assert.ok(xj.token);
    const xs = await wait(x, (m) => m.type === 'state' && m.state.teams.length === 3); assert.ok(xs.state.teams.find((t) => t.team_name === 'Latecomers').late);
    const y = await open(url); tx(y, { action: 'join', code: hj.code, name: 'No', team_name: 'Nobody' }); await wait(y, (m) => m.type === 'waiting');
    tx(h, { action: 'answer_join', req: (await wait(h, (m) => m.type === 'state' && m.state.join_requests.some((r) => r.team_name === 'Nobody'))).state.join_requests.find((r) => r.team_name === 'Nobody').id, accept: false });
    await wait(y, (m) => m.type === 'declined');
    // accounts and palettes over HTTP, then a palette loaded into a fresh room over the socket
    const base = `http://127.0.0.1:${server.address().port}`, post = (u, b, tok) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-token': tok || '' }, body: JSON.stringify(b) }).then(async (r) => ({ code: r.status, ...(await r.json()) }));
    const lg = await post('/api/account/login', { username: 'Ravi', pin: '4321' }); assert.ok(lg.token && lg.created);
    const bad = await post('/api/account/login', { username: 'ravi', pin: '1111' }); assert.equal(bad.code, 401); assert.equal(bad.error, 'Incorrect username or PIN');
    const sp = await post('/api/palettes', { name: 'Test five', sizes: [5], ids: [1, 2, 3], ratings: {} }, lg.token); assert.ok(sp.palette.id);
    const h2 = await open(url); tx(h2, { action: 'auth', token: lg.token }); tx(h2, { action: 'create', name: 'Ravi', team_name: 'RaviXI' }); await wait(h2, (m) => m.type === 'joined');
    tx(h2, { action: 'start_selection' }); tx(h2, { action: 'load_palette', id: sp.palette.id });
    const lp = await wait(h2, (m) => m.type === 'state' && m.state.shared); assert.deepEqual(lp.state.shared.ids, [1, 2, 3]);
    tx(h2, { action: 'save_palette', mode: 'update', sizes: [4, 5] });
    const sv = await wait(h2, (m) => m.type === 'palette_saved'); assert.deepEqual(sv.palette.sizes, [4, 5]);
    console.log('late join, accounts and palettes OK');
    console.log('E2E OK'); process.exit(0);
  } catch (e) { console.error('E2E FAILED', e); process.exit(1); }
});
