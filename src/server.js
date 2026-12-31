'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { Room, GameError, FRANCHISES } = require('./engine');
const accounts = require('./accounts');
const traffic = require('./traffic');

const PORT = process.env.PORT || 8000;
const PUBLIC = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const now = () => Date.now() / 1000;

// build id changes whenever any public file changes; clients that load an old copy reload themselves
const buildId = () => { let m = 0; try { for (const f of fs.readdirSync(PUBLIC)) { const st = fs.statSync(path.join(PUBLIC, f)); if (st.isFile()) m = Math.max(m, st.mtimeMs); } } catch { /* ignore */ } return String(Math.floor(m)); };
let BUILD = buildId();
const rooms = new Map();   // code -> Room
const socks = new Map();   // code -> Map(pid -> ws)
const waiting = new Map(); // `${code}:${requestId}` -> { ws, enter } : friends waiting for the host to let them into a running auction

const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); return res.end('Bad request'); }
  if (url.includes('\0')) { res.writeHead(400); return res.end('Bad request'); }
  let sent = 0; const end = res.end.bind(res);
  res.end = (body, ...a) => { if (body && req.method !== 'HEAD') sent = Buffer.byteLength(body); return end(body, ...a); };
  res.on('finish', () => traffic.http(url, res.statusCode, sent));
  if (url === '/admin/stats') return traffic.statsPage(req, res);
  if (!traffic.allow('h' + traffic.clientIp(req), 1500, 60000)) { res.writeHead(429, { 'Retry-After': '60' }); return res.end('Too many requests'); }
  if (accounts.handleApi(req, res, url)) return;
  if (url === '/api/meta') {
    // team logos: drop public/logos/<CODE>.png (or svg/jpg/webp), e.g. CSK.png; picked up on the next page load
    let flags = []; try { flags = fs.readdirSync(path.join(PUBLIC, 'flags')); } catch { /* none */ }
    let files = []; try { files = fs.readdirSync(path.join(PUBLIC, 'logos')); } catch { /* none */ }
    const out = {};
    for (const [k, v] of Object.entries(FRANCHISES)) { const f = files.find((x) => /\.(png|svg|jpe?g|webp)$/i.test(x) && x.replace(/\.[^.]+$/, '').toUpperCase() === k.toUpperCase()); const fl = flags.find((x) => /\.(png|jpe?g|webp)$/i.test(x) && x.replace(/\.[^.]+$/, '').toUpperCase() === k.toUpperCase()); out[k] = { ...v, logo: f ? '/logos/' + f : '', flag: fl ? '/flags/' + fl : '' }; }
    res.writeHead(200, { 'Content-Type': MIME['.json'] }); return res.end(JSON.stringify(out));
  }
  if (url === '/') url = '/index.html';
  const file = path.normalize(path.join(PUBLIC, url));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (url === '/index.html') traffic.visit(req);
  traffic.serve(req, res, file, MIME[path.extname(file)] || 'application/octet-stream', file.endsWith('app.js') ? (b) => Buffer.from(b.toString('utf8').replace('__BUILD__', BUILD)) : null);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024,
  perMessageDeflate: { threshold: 100, serverMaxWindowBits: 13, zlibDeflateOptions: { level: 6, memLevel: 7 }, concurrencyLimit: 10 } });

function raw(ws, text) { if (ws.readyState !== 1) return; const d = traffic.day(); d.wsSent++; d.wsPayloadBytes += Buffer.byteLength(text); ws.send(text); }
function send(ws, obj) { raw(ws, JSON.stringify(obj)); }
const bidAt = new Map();   // last bid time per team, to stop button spam
function broadcastNow(room) {
  const t = now(); room._bcAt = Date.now();
  for (const [pid, ws] of socks.get(room.code) || []) {
    const msg = traffic.stateMessage(ws, BUILD, room.view(pid, t)); if (msg) raw(ws, msg);
  }
}
function broadcast(room) {                  // many bids in a burst become one update, so nobody's screen is flooded
  const wait = 60 - (Date.now() - (room._bcAt || 0));
  if (wait <= 0) return broadcastNow(room);
  if (!room._bcT) room._bcT = setTimeout(() => { room._bcT = null; broadcastNow(room); }, wait);
}

function handle(room, pid, m, ws) {
  const t = now(), ints = (v) => (Array.isArray(v) ? v.map(Number) : []);
  switch (m.action) {
    case 'update_settings': return room.updateSettings(pid, m.settings || {});
    case 'start_selection': return room.startSelection(pid, t);
    case 'select_players': return room.selectPlayers(pid, ints(m.ids), ints(m.wish));
    case 'back_to_lobby': return room.backToLobby(pid);
    case 'close_selection': return room.closeSelection(pid);
    case 'start_auction': return room.startAuction(pid, t);
    case 'bid': { const k = room.code + pid, tt = Date.now(); if (tt - (bidAt.get(k) || 0) < 250) return; bidAt.set(k, tt); return room.placeBid(pid, t, m.increment == null ? null : Number(m.increment), m.amount == null ? null : Number(m.amount)); }
    case 'not_interested': return room.notInterestedIn(pid);
    case 'next_pool': return room.chooseNextPool(pid, String(m.pool));
    case 'pause': return room.pause(pid, t);
    case 'resume': return room.resume(pid, t);
    case 'reauction': return room.startReauction(pid, t);
    case 'end_auction': return room.endAuction(pid);
    case 'set_xi': return room.setXI(pid, ints(m.xi), m.impact == null ? null : Number(m.impact),
      m.captain == null ? null : Number(m.captain), m.keeper == null ? null : Number(m.keeper), m.impact_bowl == null ? null : Number(m.impact_bowl));
    case 'propose_trade': return room.proposeTrade(pid, String(m.to), ints(m.give), ints(m.get), Number(m.cash) || 0, m.message);
    case 'remove_team': {
      room.removeTeam(pid, String(m.team), t);
      const w = socks.get(room.code)?.get(String(m.team)); if (w) { send(w, { type: 'removed' }); socks.get(room.code).delete(String(m.team)); w.close(); }
      return;
    }
    case 'save_team': return room.saveTeam(pid);
    case 'counter_trade': return room.counterTrade(pid, Number(m.trade_id), ints(m.give), ints(m.get), Number(m.cash) || 0, m.message);
    case 'respond_trade': return room.respondTrade(pid, Number(m.trade_id), !!m.accept, m.message);
    case 'myst': return room.mysteryAction(pid, String(m.do), t, Number(m.inc));
    case 'market': return room.setMarket(pid, Number(m.player), !!m.on);
    case 'quick_sell': return room.quickSell(pid, Number(m.player), t);
    case 'cancel_trade': return room.cancelTrade(pid, Number(m.trade_id));
    case 'h2h': return send(ws, { type: 'h2h', result: room.headToHead(String(m.a), String(m.b), m.n) });
    case 'clear_palette': return room.clearPalette(pid);
    case 'pool_edit': return room.poolEdit(pid, ints(m.add), ints(m.remove));
    case 'ready': return room.setReady(pid, !!m.on);
    case 'open_arena': return room.openArena(pid);
    case 'back_to_picking': return room.backToPicking(pid);
    case 'ask_player': return room.askPlayer(pid, m.text);
    case 'resolve_ask': return room.resolveAsk(pid, Number(m.seq), !!m.add);
    case 'ratings_open': return room.openRatings(pid, !!m.on);
    case 'rate_propose': return room.proposeRating(pid, Number(m.player), Number(m.delta));
    case 'rate_vote': return room.voteRating(pid, Number(m.seq), !!m.yes);
    case 'rate_counter': return room.counterRating(pid, Number(m.seq), Number(m.delta));
    case 'rate_accept': return room.acceptSuggestion(pid, Number(m.seq));
    case 'rate_drop': return room.dropProposal(pid, Number(m.seq));
    case 'answer_join': {
      const t = room.answerJoin(pid, Number(m.req), !!m.accept, m.purse == null ? null : Number(m.purse)), key = room.code + ':' + Number(m.req), w = waiting.get(key);
      waiting.delete(key);
      if (w) { if (t) w.enter(t); else send(w.ws, { type: 'declined' }); }
      return;
    }
    case 'ping': return;
    default: throw new GameError('Unknown action');
  }
}

// palette actions talk to the account store, so they are asynchronous
async function handleAsync(room, pid, m, ws) {
  const user = await accounts.verify(ws.token);
  if (!user) throw new GameError('Log in to use palettes');
  if (m.action === 'load_palette') {
    const pal = (await accounts.listPalettes(user)).find((p) => p.id === String(m.id));
    if (!pal) throw new GameError('Palette not found');
    return room.loadPalette(pid, pal);
  }
  if (m.action === 'save_palette') {
    const d = room.paletteDraft(pid);
    const saved = await accounts.savePalette(user, { id: m.mode === 'update' && d.loaded ? d.loaded.id : '', name: m.name || (d.loaded && d.loaded.name), sizes: m.sizes, ids: d.ids, ratings: d.ratings });
    return send(ws, { type: 'palette_saved', palette: saved });
  }
  throw new GameError('Unknown action');
}
const ASYNC_ACTIONS = new Set(['load_palette', 'save_palette']);

wss.on('connection', (ws, req) => {
  const ip = traffic.clientIp(req); traffic.day().wsConnections++;
  let tokens = 80, last = Date.now();
  let room = null, pid = null, waitKey = null;
  const enter = (r, team) => {
    room = r; pid = team.pid; waitKey = null;
    if (!socks.has(room.code)) socks.set(room.code, new Map());
    const old = socks.get(room.code).get(pid); if (old && old !== ws) { send(old, { type: 'replaced' }); old.close(); }
    socks.get(room.code).set(pid, ws);
    send(ws, { type: 'joined', code: room.code, pid, token: team.token });
    broadcast(room);
  };
  ws.on('message', (data) => {
    const at = Date.now(); tokens = Math.min(80, tokens + (at - last) / 50); last = at;   // about 20 messages a second
    traffic.day().wsReceived++;
    if (tokens < 1) { traffic.day().blocked++; return; }
    tokens--;
    let m;
    try { m = JSON.parse(data); } catch { return send(ws, { type: 'error', message: 'Bad request' }); }
    try {
      if (m.action === 'auth') { ws.token = String(m.token || ''); return; }
      if (waitKey) return;               // waiting for the host to answer
      if (!room) {                       // first message: create / join / rejoin
        if (m.action === 'create') {
          if (!traffic.allow('c' + ip, 30, 3600000)) throw new GameError('Too many rooms created. Try again later.');
          room = new Room(m.name, m.team_name, m.settings || {}, m.color, m.badge); rooms.set(room.code, room); pid = room.hostId;
        } else if (m.action === 'join') {
          const target = rooms.get(String(m.code || '').toUpperCase()); if (!target) throw new GameError('Room not found');
          if (target.phase === 'auction') {   // running auction: ask the host
            const r = target.requestJoin(m.name, m.team_name, m.color, m.badge);
            waitKey = target.code + ':' + r.id; waiting.set(waitKey, { ws, enter: (team) => enter(target, team) });
            send(ws, { type: 'waiting', code: target.code, team_name: r.teamName });
            return broadcast(target);
          }
          room = target;
          pid = room.addTeam(m.name, m.team_name, m.color, m.badge).pid;
        } else if (m.action === 'rejoin') {
          room = rooms.get(String(m.code || '').toUpperCase()); if (!room) throw new GameError('Room not found');
          pid = room.rejoin(m.token).pid;
        } else throw new GameError('Create or join a room first');
        if (!socks.has(room.code)) socks.set(room.code, new Map());
        const old = socks.get(room.code).get(pid); if (old && old !== ws) { send(old, { type: 'replaced' }); old.close(); }
        socks.get(room.code).set(pid, ws);
        send(ws, { type: 'joined', code: room.code, pid, token: room.teams.get(pid).token });
        return broadcast(room);
      }
      if (m.action === 'ping') return send(ws, { type: 'pong' });     // a ping is only answered, never broadcast to everyone
      if (ASYNC_ACTIONS.has(m.action)) {
        const r0 = room;
        handleAsync(r0, pid, m, ws).then(() => broadcast(r0)).catch((e) => send(ws, { type: 'error', message: e instanceof GameError || e.code ? e.message : 'Bad request' }));
        return;
      }
      handle(room, pid, m, ws);
    } catch (e) {
      if (!(e instanceof GameError)) { console.error(e); e = new GameError('Bad request'); }
      send(ws, { type: 'error', message: e.message });
      if (!room || !pid) { room = null; return; }   // failed to enter a room; allow retry on same socket
    }
    if (room) broadcast(room);
  });
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  ws.on('close', () => {
    traffic.countWire(ws);
    if (waitKey) { const [code, id] = waitKey.split(':'); waiting.delete(waitKey); const r = rooms.get(code); if (r) { r.cancelJoin(Number(id)); broadcast(r); } return; }
    if (!room || !pid) return;
    if (socks.get(room.code)?.get(pid) === ws) { socks.get(room.code).delete(pid); room.teams.get(pid).connected = false; broadcast(room); }
  });
});

setInterval(() => { for (const ws of wss.clients) traffic.countWire(ws); }, 10000).unref();

// game clock: advances timers, pushes a fresh state while bidding so countdowns stay in sync
let beat = 0;
setInterval(() => {
  beat++;
  for (const room of rooms.values()) {
    let changed = false;
    try { changed = room.tick(now()); } catch (e) { console.error(e); }
    if (changed || (room.phase === 'auction' && (room.step === 'bidding' || room.step === 'mystery') && !room.paused && beat % 4 === 0)) broadcast(room);
  }
}, 500);

setInterval(() => { for (const ws of wss.clients) { if (ws.isAlive === false) { ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch { /* closing */ } } }, 30000).unref();   // drop dead connections
if (require.main === module) server.listen(PORT, '0.0.0.0', () => console.log(`BID&BAT running on http://localhost:${PORT}`));
module.exports = { server };
