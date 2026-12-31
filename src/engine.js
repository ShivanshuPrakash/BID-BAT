'use strict';
/* IPL-style auction engine. Pure JS, no networking.
 * Money is in lakhs (100 lakh = 1 crore). Time is passed in (`now`, seconds) so timers are testable. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const rating = require('./rating');
const h2h = require('./h2h');

const POOLS = ['Batsman', 'Bowler', 'All-rounder', 'Spinner'];
const SQUAD_SIZES = [12, 15, 25];
const BIG_JUMP = 500, BIG_LOCK = 3;   // lakh above the current price, and seconds of lock after such a bid
const RESULT_GAP = 3.8;
// A few players get their own, longer sold animation (see public/legends.js). Gap = animation length + 0.4 s.
const INTRO_GAP = { 'Virat Kohli': 3.2, 'AB de Villiers': 3.2, 'Chris Gayle': 3.2 };            // his short entrance
const LEGEND_GAP = { 'Virat Kohli': 12.4, 'AB de Villiers': 8.6, 'Chris Gayle': 8.6, 'Jasprit Bumrah': 8.2, 'Hardik Pandya': 8.2, 'KL Rahul': 8.2, 'Rajat Patidar': 8.2, 'Bhuvneshwar Kumar': 8.2, 'Josh Hazlewood': 8.2, 'Shreyas Iyer': 8.2, 'Rohit Sharma': 8.2, 'MS Dhoni': 8.2, 'Jos Buttler': 8.2, 'Shubman Gill': 8.2 };   // seconds the result screen is held for each elite animation (see public/legends.js)
const FRANCHISES = {
  CSK:  { name: 'Chennai Super Kings',         c1: '#F9CD05', c2: '#0A4DA2' },
  MI:   { name: 'Mumbai Indians',              c1: '#005DA0', c2: '#D1AB3E' },
  RCB:  { name: 'Royal Challengers Bengaluru', c1: '#D1222B', c2: '#C9A24A' },
  KKR:  { name: 'Kolkata Knight Riders',       c1: '#3A225D', c2: '#C9A227' },
  DC:   { name: 'Delhi Capitals',              c1: '#1F4DA3', c2: '#EF1B23' },
  SRH:  { name: 'Sunrisers Hyderabad',         c1: '#F26522', c2: '#1B1B1B' },
  RR:   { name: 'Rajasthan Royals',            c1: '#EA1A85', c2: '#254AA5' },
  PBKS: { name: 'Punjab Kings',                c1: '#D71920', c2: '#A7A9AC' },
  LSG:  { name: 'Lucknow Super Giants',        c1: '#A72056', c2: '#FFCC00' },
  GT:   { name: 'Gujarat Titans',              c1: '#1C2C5B', c2: '#C0A062' },
};

// custom team badges (drawn in the browser, see public/badge.js); the server only keeps a small, checked recipe
const BADGE = {
  shapes: ['shield', 'round', 'crest', 'banner', 'hex', 'diamond'],
  patterns: ['plain', 'stripes', 'split', 'chevron', 'rings', 'sunburst', 'checks'],
  symbols: ['none', 'lion', 'tiger', 'eagle', 'bull', 'wolf', 'dragon', 'cobra', 'shark', 'elephant', 'panther', 'bat', 'ball', 'crown', 'bolt', 'flame', 'star', 'sword', 'helmet'],
};
const cleanBadge = (b) => {
  if (!b || typeof b !== 'object') return null;
  const col = (c, d) => (/^#[0-9a-fA-F]{6}$/.test(c || '') ? c : d);
  return { v: 1, shape: BADGE.shapes.includes(b.shape) ? b.shape : 'shield', pattern: BADGE.patterns.includes(b.pattern) ? b.pattern : 'plain',
    symbol: BADGE.symbols.includes(b.symbol) ? b.symbol : 'none', c1: col(b.c1, '#7c8cff'), c2: col(b.c2, '#ffffff'), c3: col(b.c3, '#ffd24a'),
    text: String(b.text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) };
};
const MAX_RATING_STEP = 10;

const PLAYERS = new Map();
for (const p of JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'players.json'), 'utf8'))) PLAYERS.set(p.id, p);

const PHOTO_DIR = path.join(__dirname, '..', 'public', 'photos');
const slug = (n) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let photoCache = { t: 0, map: new Map() };
function photoOf(p) {
  if (p.photo) return p.photo;
  const now = Date.now();
  if (now - photoCache.t > 10000) {
    photoCache = { t: now, map: new Map() };
    try { for (const f of fs.readdirSync(PHOTO_DIR)) { const m = /^(.*)\.(jpe?g|png|webp)$/i.exec(f); if (m) photoCache.map.set(m[1].toLowerCase(), f); } } catch (e) { /* no photos folder */ }
  }
  const f = photoCache.map.get(slug(p.name));
  return f ? '/photos/' + encodeURIComponent(f) : null;
}

class GameError extends Error {}
const cleanMsg = (m) => String(m ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
const fail = (m) => { throw new GameError(m); };
const hex = (n) => crypto.randomBytes(n).toString('hex');
const roomCode = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[crypto.randomInt(a.length)]; return s; };
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const P = (id) => PLAYERS.get(id);
// only players who were in an IPL playing XI from 2022 to 2026 can be picked (list built by tools/build_recent.py), plus AB de Villiers, Chris Gayle and Suresh Raina
const RECENT = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'recent_ids.json'), 'utf8')).filter((i) => PLAYERS.has(i)));


let COMP = {}; try { COMP = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'computed.json'), 'utf8')).players || {}; } catch { /* batting order falls back to the player type */ }
const POS = new Map(Object.entries(COMP).filter(([, c]) => c && c.pos != null).map(([k, c]) => [Number(k), Math.round(c.pos * 10) / 10]));   // average batting position in the IPL

// ---- computer teams (bots): the host chooses how many. They bid from the same stats-based ratings, with a style and some randomness ----
const BOT_NAMES = [
  { n: 'Aggressive Ambani', k: 'spender' }, { n: 'Cautious Chacha', k: 'careful' }, { n: 'Sixer Singh', k: 'stars' },
  { n: 'L Punjabi', k: 'spender' }, { n: 'Silent Sethji', k: 'careful' }, { n: 'Last-ball Lala', k: 'balanced' },
];
const BOT_COLORS = ['#e4572e', '#17bebb', '#ffc914', '#76b041', '#a45ee5', '#ff6f91', '#2e86ab', '#f18f01', '#c73e1d', '#6a994e', '#4cc9f0', '#f72585', '#b5e48c', '#ffb4a2', '#9d4edd', '#2ec4b6', '#ff9f1c', '#90a4ff', '#d4a373', '#80ed99'];
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const fmtL = (l) => (l >= 100 ? `₹${+(l / 100).toFixed(2)} Cr` : `₹${l} L`);
// how much a player is worth to a bot, in lakh, before its style, mood and the team's needs. Good players are worth a LOT.
function rawWorth(p, base) {
  let r = rating.baseRating(p.id);
  if (r == null) r = p.type === 'All-rounder' ? 52 : p.type === 'Batsman' ? 50 : 46;
  return base * Math.pow(2, (r - 50) / 6.5);
}
const roleOf = (p) => (p.wicketkeeper ? 'wk' : p.type === 'All-rounder' ? 'ar' : p.type === 'Batsman' ? 'bat' : 'bowl');

class Team {
  constructor(pid, name, teamName, purse, color) {
    Object.assign(this, { pid, name, teamName, token: hex(12), purse, color, selection: new Set(),
      squad: new Map(), lotNoise: new Map(), wishlist: new Set(), xi: [], impact: null, impact_bowl: null, captain: null, keeper: null, saved: false, connected: true,
      ready: false, badge: null, late: false, skipPlayer: null });
  }
  overseasCount(ids) { let n = 0; for (const i of (ids ?? this.squad.keys())) if (P(i).overseas) n++; return n; }
  hasKeeper() { for (const i of this.squad.keys()) if (P(i).wicketkeeper) return true; return false; }
}

class Room {
  constructor(hostName, teamName, settings = {}, color, badge) {
    const s = { purse: 12000, base_price: 100, bid_timer: 15, increments: [100, 250, 500], squad_size: 15, max_overseas: 8,
      selection_window: 120, quick_sell: true, late_join: true, bots: 0, bot_trades: true, pool_order: [...POOLS], mix: false, surprise: false, ground: '', state: '', conditions: '', ...settings };
    Room.validateSettings(s);
    this.settings = s;
    this.code = roomCode();
    this.phase = 'lobby'; // lobby -> selection -> auction -> finished
    this.teams = new Map();
    this.hostId = '';
    this.selectionDeadline = 0;
    this.pool = []; this.queue = []; this.unsold = []; this.soldLog = [];
    this.bigSeq = 0; this.bigBid = null; this.lockUntil = 0;
    this.current = null; this.bid = 0; this.holder = null; this.notInterested = new Set();
    this.deadline = 0; this.paused = false; this.remainingOnPause = 0;
    this.step = 'idle'; // idle | bidding | result | pools_done
    this.result = null; this.nextAt = 0;
    this.trades = new Map(); this.tradeSeq = 0; this.tradeLog = []; this.tradeLogSeq = 0;   // finished trades everybody can see
    this.arena = false; this.asks = []; this.askSeq = 0;  // waiting arena: the host has finished picking, friends look at the list, ask for players and press Ready
    this.shared = null;                                  // set when a palette is loaded: { name, palette_id, ids:Set } one shared pool everyone can edit
    this.adj = new Map(); this.ratingsOpen = false; this.props = new Map(); this.propSeq = 0;   // agreed rating changes and the votes on them
    this.joinReqs = new Map(); this.reqSeq = 0; this.feed = []; this.feedSeq = 0;               // late-join requests, and short notices for everyone
    this.quickLog = []; this.quickSeq = 0; this.barred = new Set();   // quick sells, and who may not buy a player back
    this.hostId = this.addTeam(hostName, teamName, color, badge).pid;
  }

  static validateSettings(s) {
    if (!SQUAD_SIZES.includes(s.squad_size)) fail(`Squad size must be one of ${SQUAD_SIZES.join(', ')}`);
    if ([...s.pool_order].sort().join() !== [...POOLS].sort().join()) fail('pool_order must contain each pool exactly once');
    if (!(s.purse > 0) || !(s.base_price > 0) || !(s.bid_timer > 0)) fail('purse, base price and timer must be positive');
    if (!Array.isArray(s.increments) || !s.increments.length || s.increments.some((i) => !(i > 0))) fail('increments must be positive numbers');
    if (!(s.max_overseas >= 0)) fail('max_overseas cannot be negative');
    s.surprise = !!s.surprise; s.bot_trades = s.bot_trades !== false; s.bots = Math.max(0, Math.min(9, Math.floor(Number(s.bots) || 0))); s.quick_sell = s.quick_sell !== false; s.late_join = s.late_join !== false;
  }
  hostOnly(pid) { if (pid !== this.hostId) fail('Only the host can do that'); }

  updateSettings(pid, patch) {
    this.hostOnly(pid);
    if (this.phase !== 'lobby') fail('Settings can only change in the lobby');
    const merged = { ...this.settings, ...patch };
    Room.validateSettings(merged);
    this.settings = merged;
    for (const t of this.teams.values()) t.purse = merged.purse;
  }

  addTeam(name, teamName, color, badge, late = false) {
    if (!late && !(this.phase === 'lobby' || (this.phase === 'selection' && !this.pool.length))) fail('Auction already started - joining is closed');
    name = String(name ?? '').trim(); teamName = String(teamName ?? '').trim();
    if (!name || !teamName) fail('Your name and a team name are required');
    if (name.length > 30 || teamName.length > 30) fail('Names are limited to 30 characters');
    if (this.teams.size >= 20) fail('Room is full (20 teams)');
    for (const t of this.teams.values()) if (t.teamName.toLowerCase() === teamName.toLowerCase()) fail('That team name is already taken');
    const f = FRANCHISES[teamName.toUpperCase()];
    const col = f ? f.c1 : (/^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#7c8cff');
    const t = new Team(hex(4), name, f ? teamName.toUpperCase() : teamName, this.settings.purse, col);
    t.franchise = f ? teamName.toUpperCase() : null;
    t.color2 = f ? f.c2 : '#ffffff';
    t.badge = f ? null : cleanBadge(badge);
    this.teams.set(t.pid, t);
    return t;
  }
  rejoin(token) {
    for (const t of this.teams.values()) if (t.token === token) { if (t.removed) fail('The host removed your team from this auction'); t.connected = true; return t; }
    fail('Could not restore your team');
  }

  // host removes a team that went offline or is disturbing the game; its squad stays on record but it no longer takes part
  removeTeam(pid, targetPid, now) {
    this.hostOnly(pid);
    const t = this.teams.get(targetPid);
    if (!t) fail('Team not found');
    if (targetPid === this.hostId) fail('The host cannot be removed');
    if (t.removed) fail('That team is already removed');
    t.removed = true; t.connected = false; t.ready = false;
    if (this.phase === 'lobby' || (this.phase === 'selection' && !this.pool.length)) this.teams.delete(targetPid);
    if (this.phase === 'selection' && !this.pool.length) { t.selection.clear(); t.wishlist.clear(); }
    for (const tr of this.trades.values()) if (tr.status === 'pending' && (tr.frm === targetPid || tr.to === targetPid)) tr.status = 'cancelled';
    this.notInterested.delete(targetPid);
    if (this.phase === 'auction' && this.step === 'bidding' && this.holder === targetPid) {   // its top bid is void: the player restarts from base price
      this.holder = null; this.bid = 0; this.deadline = now + this.settings.bid_timer;
      if (this.paused) this.remainingOnPause = this.settings.bid_timer;
    }
  }

  // ---- selection ----
  startSelection(pid, now) {
    this.hostOnly(pid);
    if (this.phase !== 'lobby') fail('Selection already started');
    this.phase = 'selection';
    this.selectionDeadline = now + this.settings.selection_window;
  }
  /** every team picks the players it wants; the auction is all picks combined */
  selectPlayers(pid, ids, wish = []) {
    this.selecting(pid);
    if (ids.some((i) => !RECENT.has(i))) fail('Unknown player id');
    const t = this.teams.get(pid);
    if (t.ready) return;
    t.selection = new Set(ids.filter((i) => RECENT.has(i)));
    t.wishlist = new Set(wish.filter((i) => t.selection.has(i)));
  }
  minPlayers() { return (this.active().length + this.botsToAdd()) * this.settings.squad_size; }
  botsToAdd() { return this.phase === 'auction' || this.phase === 'finished' ? 0 : Math.max(0, Math.min(this.settings.bots, 20 - this.active().length)); }
  timeUp(now) { return this.settings.selection_window > 0 && now >= this.selectionDeadline; }
  // host steps back from player selection to the waiting room (picks are cleared, teams and settings stay)
  backToLobby(pid) {
    this.hostOnly(pid);
    if (this.phase !== 'selection') fail('You can only go back before the auction starts');
    this.phase = 'lobby'; this.pool = []; this.queue = []; this.selectionDeadline = 0;
    if (this.shared && !this.shared.palette_id) this.teams.get(this.hostId).selection = new Set(this.shared.ids);   // picks are kept: going back to change settings never loses them
    this.shared = null; this.arena = false; this.asks = []; this.adj = new Map(); this.props.clear(); this.ratingsOpen = false;
    for (const t of this.teams.values()) t.ready = false;
  }
  closeSelection(pid, now = 0) {
    if (pid != null) this.hostOnly(pid);
    if (this.phase !== 'selection') fail('Selection is not open');
    if (this.pool.length) fail('Selection is already closed');
    const waiting = this.active().filter((t) => !t.ready);
    if (waiting.length && !this.timeUp(now)) fail(`Waiting for ${waiting.map((t) => t.name).join(', ')} to press Ready`);
    const chosen = this.candidates();
    if (chosen.length < this.minPlayers()) fail(`Need at least ${this.minPlayers()} players, only ${chosen.length} picked`);
    this.pool = chosen.sort((a, b) => a - b);
    this.buildQueue(this.pool); this.pickMystery(this.pool);
  }
  buildQueue(ids) {
    const q = [];
    if (this.settings.mix) { this.queue = shuffle([...ids]); return; }
    for (const pool of this.settings.pool_order) q.push(...shuffle(ids.filter((i) => P(i).type === pool)));
    this.queue = q;
  }

  // ---- palettes: one shared pool everyone can edit, locked when everyone is Ready ----
  say(text) { this.feed.push({ seq: ++this.feedSeq, text }); if (this.feed.length > 20) this.feed.shift(); }
  active() { return [...this.teams.values()].filter((t) => !t.removed); }
  unready() { for (const t of this.teams.values()) t.ready = false; }
  candidates() { if (this.shared) return [...this.shared.ids]; const u = new Set(); for (const t of this.teams.values()) for (const i of t.selection) u.add(i); return [...u]; }
  selecting(pid) {
    if (this.phase !== 'selection') fail('Player selection is not open');
    if (this.pool.length) fail('Selection is closed - the host will start the auction');
    if (!this.teams.get(pid) || this.teams.get(pid).removed) fail('You are not in this auction');
  }
  /** host loads one of his saved palettes: its players become the shared pool, and its agreed rating changes apply */
  loadPalette(pid, pal) {
    this.hostOnly(pid); this.selecting(pid);
    const ids = (pal.ids || []).map(Number).filter((i) => RECENT.has(i));
    if (!ids.length) fail('That palette has no players');
    const host = this.teams.get(pid), name = String(pal.name || 'Palette');
    host.selection = new Set(ids); host.ready = false;
    this.adj = new Map(); this.props.clear();
    for (const [k, v] of Object.entries(pal.ratings || {})) if (rating.adjustable(Number(k)) && Number.isInteger(Number(v)) && Math.abs(v) <= MAX_RATING_STEP && Number(v) !== 0) this.adj.set(Number(k), Number(v));
    this.say(`${host.name} loaded the palette "${name}" (${ids.length} players)`);
  }
  /** host goes back to picking players the usual way */
  clearPalette(pid) {
    this.hostOnly(pid); this.selecting(pid);
    if (this.arena) fail('Go back to picking first');
    if (!this.shared) return;
    this.shared = null; this.adj = new Map(); this.props.clear(); this.unready();
  }
  /** anyone can add or remove players for this game only; the saved palette is never touched */
  poolEdit(pid, add, remove) {
    this.hostOnly(pid); this.selecting(pid);
    if (!this.shared) fail('Load a palette first');
    for (const i of [...add, ...remove]) if (!RECENT.has(i)) fail('Unknown player id');
    let n = 0;
    for (const i of add) if (!this.shared.ids.has(i)) { this.shared.ids.add(i); n++; }
    for (const i of remove) if (this.shared.ids.delete(i)) n++;
    if (!this.shared.ids.size) { for (const i of add) this.shared.ids.add(i); fail('The pool cannot be empty'); }
    if (n) { this.unready(); this.say(`${this.teams.get(pid).name} changed the pool (${add.length ? '+' + add.length : ''}${add.length && remove.length ? ' ' : ''}${remove.length ? '-' + remove.length : ''})`); }
  }
  setReady(pid, on) {
    this.selecting(pid);
    this.teams.get(pid).ready = !!on;
  }
  /** the host has finished picking: everyone moves to the waiting arena */
  openArena(pid) {
    this.hostOnly(pid); this.selecting(pid);
    if (this.arena) return;
    const ids = this.candidates();
    if (!ids.length) fail('Pick at least one player first');
    if (!this.shared) this.shared = { name: '', palette_id: '', ids: new Set(ids) };
    this.arena = true; this.unready(); this.say('The host finished picking. Check the list, then press Ready');
  }
  /** the host steps back to editing the list */
  backToPicking(pid) {
    this.hostOnly(pid); this.selecting(pid);
    if (!this.arena) return;
    this.arena = false; this.unready();
    if (this.shared && !this.shared.palette_id) { this.teams.get(pid).selection = new Set(this.shared.ids); this.shared = null; }
  }
  /** a friend asks for a player who is not in the list: everyone sees the message, the host adds him or not */
  askPlayer(pid, text) {
    this.selecting(pid);
    if (!this.arena) fail('You can ask for players in the waiting arena');
    text = String(text ?? '').trim().slice(0, 60);
    if (!text) fail('Type the name of the player you want');
    const open = this.asks.filter((a) => a.pid === pid && a.status === 'open').length;
    if (open >= 5) fail('You already have 5 requests waiting');
    const q = text.toLowerCase(); let match = null;
    const all = [...PLAYERS.values()].filter((p) => RECENT.has(p.id)), exact = all.filter((p) => p.name.toLowerCase() === q), part = all.filter((p) => p.name.toLowerCase().includes(q));
    if (exact.length === 1) match = exact[0].id; else if (!exact.length && part.length === 1 && q.length >= 3) match = part[0].id;
    if (match != null && this.shared.ids.has(match)) fail(`${P(match).name} is already in the auction`);
    const t = this.teams.get(pid);
    this.asks.push({ seq: ++this.askSeq, pid, by: t.name, text, match, status: 'open' }); if (this.asks.length > 30) this.asks.shift();
    this.say(`${t.name} asks for ${match != null ? P(match).name : text}`);
  }
  resolveAsk(pid, seq, add) {
    this.hostOnly(pid); this.selecting(pid);
    const a = this.asks.find((x) => x.seq === seq && x.status === 'open'); if (!a) fail('That request is gone');
    if (add) {
      if (a.match == null) fail('I could not match that name. Add the player yourself from the list, then dismiss the request');
      this.poolEdit(pid, [a.match], []); a.status = 'added';
    } else a.status = 'dismissed';
  }
  /** what the host can save as a palette: the shared pool (or his own picks) and the agreed rating changes */
  paletteDraft(pid) {
    this.hostOnly(pid);
    const ids = this.shared ? [...this.shared.ids] : [...this.teams.get(pid).selection];
    if (!ids.length) fail('Pick some players first');
    const ratings = {}; for (const [k, v] of this.adj) if (ids.includes(k)) ratings[k] = v;
    return { ids, ratings, loaded: this.shared ? { id: this.shared.palette_id, name: this.shared.name } : null };
  }

  // ---- optional rating changes: the host proposes, everyone must agree (max 10 points up or down) ----
  openRatings(pid, on) {
    this.hostOnly(pid); this.selecting(pid);
    this.ratingsOpen = !!on;
    if (!on) for (const p of this.props.values()) if (p.status === 'vote' || p.status === 'suggested') p.status = 'dropped';
  }
  ratingGuard(pid, player, delta) {
    this.selecting(pid);
    if (!this.ratingsOpen) fail('The host has not opened rating changes');
    if (!PLAYERS.has(player) || !rating.adjustable(player)) fail('That player cannot be adjusted');
    if (!this.candidates().includes(player)) fail('That player is not in the auction pool');
    if (!Number.isInteger(delta) || Math.abs(delta) > MAX_RATING_STEP) fail(`A change can be at most ${MAX_RATING_STEP} points up or down`);
  }
  settleRating(p) {
    if (p.status !== 'vote') return;
    const who = this.active();
    if (!who.every((t) => p.votes.get(t.pid) === 'yes')) return;
    p.status = 'agreed';
    if (p.delta === 0) this.adj.delete(p.player); else this.adj.set(p.player, p.delta);
    this.say(`Agreed: ${P(p.player).name} ${p.delta === 0 ? 'back to his original rating' : (p.delta > 0 ? '+' : '') + p.delta + ' rating points'}`);
  }
  putToVote(player, delta, byPid, now) {
    for (const o of this.props.values()) if (o.player === player && (o.status === 'vote' || o.status === 'suggested' && o.by === byPid)) o.status = 'dropped';
    const p = { seq: ++this.propSeq, player, delta, by: byPid, status: 'vote', votes: new Map([[this.hostId, 'yes']]), counters: [] };
    if (byPid !== this.hostId) p.votes.set(byPid, 'yes');
    this.props.set(p.seq, p); this.settleRating(p); return p;
  }
  /** host: starts a vote. Friend: sends the host a suggestion. */
  proposeRating(pid, player, delta) {
    this.ratingGuard(pid, player, delta);
    if (pid === this.hostId) return this.putToVote(player, delta);
    for (const o of this.props.values()) if (o.status === 'suggested' && o.by === pid && o.player === player) o.status = 'dropped';
    const p = { seq: ++this.propSeq, player, delta, by: pid, status: 'suggested', votes: new Map(), counters: [] };
    this.props.set(p.seq, p);
  }
  voteRating(pid, seq, yes) {
    this.selecting(pid);
    const p = this.props.get(seq);
    if (!p || p.status !== 'vote') fail('That vote is closed');
    p.votes.set(pid, yes ? 'yes' : 'no'); this.settleRating(p);
  }
  /** someone who says no can suggest a different number; the host decides whether to put it to the vote */
  counterRating(pid, seq, delta) {
    const p = this.props.get(seq);
    if (!p || p.status !== 'vote') fail('That vote is closed');
    this.ratingGuard(pid, p.player, delta);
    p.votes.set(pid, 'no');
    for (const o of this.props.values()) if (o.status === 'suggested' && o.by === pid && o.player === p.player) o.status = 'dropped';
    this.props.set(++this.propSeq, { seq: this.propSeq, player: p.player, delta, by: pid, status: 'suggested', votes: new Map(), counters: [] });
  }
  acceptSuggestion(pid, seq) {
    this.hostOnly(pid); this.selecting(pid);
    const s = this.props.get(seq);
    if (!s || s.status !== 'suggested') fail('That suggestion is gone');
    s.status = 'dropped';
    this.ratingGuard(pid, s.player, s.delta);
    this.putToVote(s.player, s.delta, s.by);
  }
  dropProposal(pid, seq) {
    this.hostOnly(pid);
    const p = this.props.get(seq);
    if (p && (p.status === 'vote' || p.status === 'suggested')) p.status = 'dropped';
  }

  // ---- late joining: a friend asks to join a running auction; the host decides ----
  lateNumbers() {
    const act = this.active(), left = this.queue.length;
    const avg = act.length ? act.reduce((a, t) => a + t.purse, 0) / act.length : this.settings.purse;
    const others = act.reduce((a, t) => a + Math.max(0, this.settings.squad_size - t.squad.size), 0);
    return { purse: Math.max(this.settings.base_price, Math.floor(avg / 10) * 10), players_left: left, squad_size: this.settings.squad_size, others_need: others, could_reach: Math.min(this.settings.squad_size, left) };
  }
  requestJoin(name, teamName, color, badge) {
    if (this.phase !== 'auction') fail('Auction already started - joining is closed');
    if (!this.settings.late_join) fail('The host has turned off joining after the auction starts');
    name = String(name ?? '').trim(); teamName = String(teamName ?? '').trim();
    if (!name || !teamName) fail('Your name and a team name are required');
    if (name.length > 30 || teamName.length > 30) fail('Names are limited to 30 characters');
    if (this.active().length >= 20) fail('Room is full (20 teams)');
    for (const t of this.teams.values()) if (t.teamName.toLowerCase() === teamName.toLowerCase()) fail('That team name is already taken');
    for (const r of this.joinReqs.values()) if (r.teamName.toLowerCase() === teamName.toLowerCase()) fail('Someone is already waiting with that team name');
    const r = { id: ++this.reqSeq, name, teamName, color, badge: cleanBadge(badge) };
    this.joinReqs.set(r.id, r); return r;
  }
  cancelJoin(id) { this.joinReqs.delete(id); }
  /** host decides. Returns the new team when approved. */
  answerJoin(pid, id, yes, purse = null) {
    this.hostOnly(pid);
    const r = this.joinReqs.get(id);
    if (!r) fail('That request is gone');
    this.joinReqs.delete(id);
    if (!yes) return null;
    if (this.phase !== 'auction') fail('The auction is over');
    const n = this.lateNumbers();
    const t = this.addTeam(r.name, r.teamName, r.color, r.badge, true);
    const custom = Number(purse); t.purse = Number.isFinite(custom) && custom > 0 ? Math.min(Math.floor(custom), 1000000) : n.purse; t.late = true; if (this.step === 'bidding') t.skipPlayer = this.current;
    this.say(`${t.name} (${t.teamName}) joined late with ₹${(t.purse / 100).toFixed(t.purse % 100 ? 2 : 0)} Cr`);
    return t;
  }

  // ---- auction flow ----
  startAuction(pid, now) {
    this.hostOnly(pid);
    if (this.phase !== 'selection') fail('Close selection first');
    if (!this.queue.length) this.closeSelection(pid, now);
    this.ratingsOpen = false; for (const p of this.props.values()) if (p.status === 'vote' || p.status === 'suggested') p.status = 'dropped';
    this.addBots();
    this.phase = 'auction';
    this.nextPlayer(now);
  }

  // ---- computer teams ----
  addBots() {
    const n = this.botsToAdd(); if (!n) return;
    const names = shuffle([...BOT_NAMES]), cols = shuffle([...BOT_COLORS]);
    for (let i = 0; i < n; i++) {
      const b = names[i % names.length], used = [...this.teams.values()].some((t) => t.teamName === b.n);
      const t = new Team(hex(4), 'Computer', used ? `${b.n} ${i + 1}` : b.n, this.settings.purse, cols[i % cols.length]);
      t.bot = true; t.style = b.k; t.mood = rnd(0.95, 1.4); t.ready = true; t.badge = null; t.color2 = '#ffffff'; t.franchise = null;
      this.teams.set(t.pid, t);
    }
    this.say(`${n} computer team${n > 1 ? 's' : ''} joined the auction`);
  }
  /** how many of each kind a balanced squad of this size has: keeper-batters, batters, all-rounders, pace bowlers, spinners */
  botQuota() {
    const n = this.settings.squad_size, ar = Math.max(2, Math.round(n * 0.17)), bat = Math.max(5, Math.round(n * 0.3)), spin = Math.max(2, Math.round(n * 0.13)), pace = Math.max(3, n - bat - ar - spin);
    return { bat, ar, pace, spin, wk: n >= 12 ? 2 : 1 };
  }
  botKind(p) { return p.type === 'All-rounder' ? 'ar' : p.type === 'Spinner' ? 'spin' : p.type === 'Bowler' ? 'pace' : 'bat'; }
  botHave(t) { const h = { bat: 0, ar: 0, pace: 0, spin: 0, wk: 0 }; for (const i of t.squad.keys()) { const p = P(i); h[this.botKind(p)]++; if (p.wicketkeeper) h.wk++; } return h; }
  /** a balanced squad: 1 = neutral, above 1 = badly needed, 0 = the squad cannot take another of this kind */
  botNeed(t, p) {
    const q = this.botQuota(), h = this.botHave(t), k = this.botKind(p), left = this.settings.squad_size - t.squad.size;
    const gap = q[k] - h[k];
    // slots left must stay enough to fill every kind that is still short
    const short = Object.keys(q).filter((x) => x !== 'wk').reduce((n, x) => n + Math.max(0, q[x] - h[x]), 0);
    if (h.wk < 1 && !p.wicketkeeper && left <= 2) return 0;                          // a keeper is a must: keep the last spots for one
    if (gap <= 0 && left <= short) return 0;                                       // the rest of the squad is reserved for the kinds still missing
    if (gap <= -1) return 0;                                                       // never more than one over the plan
    let m = gap >= 2 ? 1.35 : gap === 1 ? 1.15 : gap === 0 ? 0.6 : 0.35;
    if (p.wicketkeeper && h.wk < q.wk) m *= h.wk === 0 ? 1.5 : 1.15;
    if (p.overseas) m *= t.overseasCount() >= this.settings.max_overseas - 1 ? 0.5 : 1;
    return m;
  }
  /** what the bot can afford to spend on one player right now: a share of the money it can free up, bigger as the squad fills up */
  botBudget(t, good) {
    const base = this.settings.base_price, N = this.settings.squad_size, left = N - t.squad.size;
    const keep = Math.max(0, left - 1) * base * (left > N / 2 ? 1.7 : 1.25);       // enough to fill the remaining spots with decent players
    const avail = Math.max(0, t.purse - keep), done = 1 - left / N;
    const frac = 0.2 + 0.8 * Math.pow(done, 1.4);                                    // 20% of the spare money early on, nearly all of it near the end
    return Math.min(avail * Math.min(1, frac * (good ? 1.4 : 1)), left <= 1 ? Infinity : this.settings.purse * 0.3);   // no single player takes more than 30% of a full purse
  }
  /** the most a bot will pay for this player, in lakh. No fixed number: each bot and each player gets its own random ceiling, and now and then a bot is
   *  obsessed with a player. But the squad plan and the money plan always hold. */
  botMax(t, p) {
    const base = this.settings.base_price, step = Math.min(...this.settings.increments), w = rawWorth(p, base), good = w >= base * 3;
    const need = this.botNeed(t, p); if (need === 0) return 0;
    if (!t.lotNoise.has(p.id)) t.lotNoise.set(p.id, rnd(0.8, 1.45) * (Math.random() < (good ? 0.15 : 0.04) ? rnd(1.3, 1.9) : 1));
    let v = w * t.mood * t.lotNoise.get(p.id) * need;
    if (t.style === 'stars') v *= good ? 1.35 : 0.65;
    else if (t.style === 'bargain') v *= good ? 0.95 : 1.1;
    else if (t.style === 'careful') v *= 0.9;
    else if (t.style === 'spender') v *= 1.2;
    return Math.floor(Math.min(v, this.botBudget(t, good), t.purse) / step) * step;
  }
  // ---- trading with computer teams ----
  botTrades(now) {
    let changed = false;
    if (!this.settings.bot_trades) return false;
    for (const tr of this.trades.values()) {
      if (tr.status !== 'pending') continue; const b = this.teams.get(tr.to); if (!b || !b.bot) continue;
      if (tr.botAt == null) { tr.botAt = now + rnd(2, 5); continue; }
      if (now < tr.botAt) continue;
      const base = this.settings.base_price, w = (i) => rawWorth(P(i), base);
      const got = tr.give.reduce((s, i) => s + w(i) * Math.max(0.5, this.botNeed(b, P(i)) || 0.5), 0) + tr.cash, lose = tr.get.reduce((s, i) => s + w(i), 0);
      const want = lose * (b.tradeMargin = b.tradeMargin || rnd(1.1, 1.5));
      let ok = got >= want && (lose > 0 || tr.cash > 0);
      if (ok) { try { this.respondTrade(b.pid, tr.id, true, pickOne(['Done deal!', 'Pleasure doing business.', 'Fine, shake on it.'])); changed = true; continue; } catch (e) { if (!(e instanceof GameError)) throw e; ok = false; } }
      const gap = Math.max(0, Math.ceil((want - got) / 25) * 25);
      try { this.respondTrade(b.pid, tr.id, false, got >= want * 0.75 && gap ? `Close. Add about ${fmtL(gap)} and we have a deal.` : pickOne(['Not interested.', 'Come back with a better offer.', 'Nope, nice try.'])); } catch (e) { if (!(e instanceof GameError)) throw e; }
      changed = true;
    }
    return changed;
  }
  botTick(now) {
    if (this.step !== 'bidding' || this.paused || now < this.lockUntil) return false;
    const p = P(this.current), step = Math.min(...this.settings.increments); let changed = false;
    for (const t of shuffle([...this.teams.values()])) {
      if (!t.bot || t.removed || t.pid === this.holder || this.notInterested.has(t.pid)) continue;
      const key = `${this.current}|${this.bid}|${this.holder}`;
      if (t.botKey !== key) { t.botKey = key; t.botAt = now + rnd(0.8, 2.6); continue; }   // a human-like pause before answering
      if (now < t.botAt) continue;
      const next = this.holder === null ? this.settings.base_price : this.bid + step;
      if (!this.canBidEver(t, p) || next > this.botMax(t, p) || next > t.purse) { this.notInterested.add(t.pid); changed = true; continue; }
      if (this.holder !== null && Math.random() < 0.12) { t.botAt = now + rnd(0.8, 2); continue; }   // sometimes it hesitates
      let amt = next;                                                                    // a confident bot sometimes jumps to scare the others off
      if (this.holder !== null && Math.random() < 0.25) { const mx = this.botMax(t, p); for (const inc of this.settings.increments) if (this.bid + inc <= mx && inc <= BIG_JUMP) amt = Math.max(amt, this.bid + inc); }
      try { this.placeBid(t.pid, now, null, amt); changed = true; } catch (e) { if (!(e instanceof GameError)) throw e; t.botAt = now + 0.6; }
    }
    return changed;
  }
  /** a bot's playing XI, picked by the same rating the bots bid with */
  autoXI(t) {
    const ids = [...t.squad.keys()]; if (ids.length < 11) { t.saved = true; return; }
    const w = (i) => rawWorth(P(i), 100) + (P(i).wicketkeeper ? 8 : 0);
    ids.sort((a, b) => w(b) - w(a));
    const xi = []; let os = 0;
    for (const i of ids) { if (xi.length === 11) break; if (P(i).overseas && os >= 4) continue; xi.push(i); if (P(i).overseas) os++; }
    if (xi.length < 11) { t.saved = true; return; }
    if (!xi.some((i) => P(i).wicketkeeper) && ids.some((i) => P(i).wicketkeeper)) { const k = ids.find((i) => P(i).wicketkeeper && !P(i).overseas); if (k != null && !xi.includes(k)) xi[10] = k; }
    try { this.setXI(t.pid, xi, null, xi[0], null); } catch (e) { if (!(e instanceof GameError)) throw e; t.saved = true; }
  }
  canBidEver(t, player) {
    return t.squad.size < this.settings.squad_size
      && !(!this.mystery?.has(player.id) && player.overseas && t.overseasCount() >= this.settings.max_overseas)
      && t.purse >= this.settings.base_price
      && !this.barred.has(`${t.pid}|${player.name}`)
      && !(t.skipPlayer != null && t.skipPlayer === player.id);
  }
  eligible(player) { return [...this.teams.values()].filter((t) => !t.removed && this.canBidEver(t, player)).map((t) => t.pid); }
  allFull() { return [...this.teams.values()].filter((t) => !t.removed).every((t) => t.squad.size >= this.settings.squad_size); }
  finish() { this.phase = 'finished'; this.step = 'idle'; this.current = null; for (const t of this.teams.values()) if (t.bot) this.autoXI(t); }
  nextPlayer(now) {
    if (this.allFull()) return this.finish();
    if (this.queue.length) {
      this.current = this.queue.shift();
      this.bid = 0; this.holder = null; this.notInterested = new Set(); this.bigBid = null; this.lockUntil = 0;
      this.step = 'bidding'; this.result = null; this.paused = false;
      this.deadline = now + this.settings.bid_timer + ((!this.mystery?.has(this.current) && INTRO_GAP[P(this.current).name]) || 0);   // time for his entrance, so nobody loses bidding time
      if (!this.eligible(P(this.current)).length) this.resolve(now);
      return;
    }
    this.current = null;
    this.step = 'pools_done';
  }
  checkBidder(t, player, amount) {
    if (t.squad.size >= this.settings.squad_size) fail('Your squad is full');
    if (player.overseas && t.overseasCount() >= this.settings.max_overseas) fail('Overseas limit reached');
    if (this.barred.has(`${t.pid}|${player.name}`)) fail('You quick-sold this player, so you cannot buy him back');
    if (t.skipPlayer != null && t.skipPlayer === player.id) fail('You joined during this player. You can bid from the next one');
    if (amount > t.purse) fail('Not enough purse for this bid');
  }
  /** increment = one of the preset steps; amount = a custom total in lakh. A custom jump above BIG_JUMP triggers the big-bid alert and a short lock. */
  placeBid(pid, now, increment = null, amount = null) {
    if (this.phase !== 'auction' || this.step !== 'bidding') fail('No player is up for bidding');
    if (this.paused) fail('Auction is paused');
    if (now >= this.deadline) fail('Time is up for this player');
    if (now < this.lockUntil) fail('The price just jumped. Bidding reopens in a moment');
    const t = this.teams.get(pid), player = P(this.current);
    if (t.removed) fail('You were removed from this auction');
    if (this.holder === pid) fail('You already hold the highest bid');
    const prev = this.holder === null ? this.settings.base_price : this.bid, minStep = Math.min(...this.settings.increments);
    let bidAmt;
    if (amount != null) {
      bidAmt = Math.round(Number(amount));
      if (!Number.isFinite(bidAmt)) fail('Enter a valid amount');
      if (this.holder === null ? bidAmt < prev : bidAmt < prev + minStep) fail(`Your bid must be at least ${this.holder === null ? prev : prev + minStep} lakh`);
    } else if (this.holder === null) bidAmt = prev;
    else {
      if (!this.settings.increments.includes(increment)) fail('Invalid bid increment');
      bidAmt = prev + increment;
    }
    this.checkBidder(t, player, bidAmt);
    this.bid = bidAmt; this.holder = pid;
    this.notInterested.delete(pid);
    this.deadline = now + this.settings.bid_timer;
    if (bidAmt - prev > BIG_JUMP) { this.bigBid = { id: ++this.bigSeq, team: pid, from: prev, to: bidAmt }; this.lockUntil = now + BIG_LOCK; }
  }
  notInterestedIn(pid) {
    if (this.phase !== 'auction' || this.step !== 'bidding') fail('No player is up for bidding');
    if (this.holder === pid) fail('You hold the highest bid');
    this.notInterested.add(pid);
  }
  pause(pid, now) {
    this.hostOnly(pid);
    if (this.phase !== 'auction' || this.step !== 'bidding' || this.paused) fail('Nothing to pause');
    this.paused = true; this.remainingOnPause = Math.max(0, this.deadline - now);
  }
  resume(pid, now) {
    this.hostOnly(pid);
    if (!this.paused) fail('Auction is not paused');
    this.paused = false; this.deadline = now + this.remainingOnPause;
  }
  resolve(now) {
    if (this.holder) {
      const t = this.teams.get(this.holder);
      t.purse -= this.bid; t.squad.set(this.current, this.bid);
      if (this.mystery?.has(this.current)) return this.openMystery(t, now);
      this.result = { player: this.current, status: 'SOLD', team: t.teamName, team_id: t.pid, price: this.bid };
      this.soldLog.push(this.result);
    } else {
      this.unsold.push(this.current);
      this.result = { player: this.current, status: 'UNSOLD' };
    }
    this.step = 'result'; this.nextAt = now + (this.result.status === 'SOLD' && LEGEND_GAP[this.result.player.name] ? LEGEND_GAP[this.result.player.name] : RESULT_GAP);
  }
  /** Advance time-based events. Returns true if state changed. */
  tick(now) {
    if (this.botTrades(now)) return true;
    if (this.phase === 'selection' && !this.pool.length && this.timeUp(now)) {   // timer over: start, or give one more minute
      if (this.candidates().length >= this.minPlayers()) this.startAuction(this.hostId, now);
      else { this.selectionDeadline = now + 60; this.unready(); this.say('Not enough players yet: 1 extra minute'); }
      return true;
    }
    if (this.phase !== 'auction' || this.paused) return false;
    if (this.step === 'mystery') return this.mysteryTick(now);
    if (this.step === 'bidding') {
      if (this.holder === null) {
        const voters = this.eligible(P(this.current));
        if (!voters.length || voters.every((p) => this.notInterested.has(p))) { this.resolve(now); return true; }
      }
      if (this.holder !== null && now >= this.lockUntil) {   // everyone else has passed or cannot bid: the holder wins now
        const minStep = Math.min(...this.settings.increments), pl = P(this.current);
        const rivals = [...this.teams.values()].filter((t) => t.pid !== this.holder && !t.removed && !this.notInterested.has(t.pid) && this.canBidEver(t, pl) && t.purse >= this.bid + minStep);
        if (!rivals.length) { this.resolve(now); return true; }
      }
      if (this.botTick(now)) return true;
      if (now >= this.deadline) { this.resolve(now); return true; }
    } else if (this.step === 'result' && now >= this.nextAt) { this.nextPlayer(now); return true; }
    return false;
  }
  startReauction(pid, now) {
    this.hostOnly(pid);
    if (this.phase !== 'auction' || this.step !== 'pools_done') fail('Re-auction is only available after all pools are done');
    if (!this.unsold.length) fail('There are no unsold players');
    this.buildQueue(this.unsold); this.unsold = [];
    this.nextPlayer(now);
  }
  /** Host can end the auction at any point. A player still being bid on is returned unsold (no deal). */
  endAuction(pid) {
    this.hostOnly(pid);
    if (this.phase !== 'auction') fail('There is no auction to end');
    if (this.step === 'bidding' && this.current != null) { this.unsold.push(this.current); this.paused = false; }
    this.myst = null; this.finish();
  }

  /** Host brings one pool forward. The player on stage is not interrupted; the next players come from this pool. */
  chooseNextPool(pid, pool) {
    this.hostOnly(pid);
    if (this.phase !== 'auction') fail('The auction is not running');
    if (pool === 'Mix') {                         // jumble everything still to come into one surprise order
      if (!this.queue.length) fail('No players are left in this round');
      this.queue = shuffle([...this.queue]); this.mixed = true; return;
    }
    if (!POOLS.includes(pool)) fail('Unknown pool');
    this.mixed = false;
    const inPool = this.queue.filter((i) => P(i).type === pool);
    if (!inPool.length) fail(`No ${pool} players are left in this round`);
    this.queue = [...inPool, ...this.queue.filter((i) => P(i).type !== pool)];
  }

  // ---- playing XI ----
  // impact = the player you bring on if you bat first, impact_bowl = the one if you bowl first; the same player may be both, and an impact player may also be in the XI (there is no toss, so he is simply named twice)
  setXI(pid, xi, impact = null, captain = null, keeper = null, impactBowl = null) {
    if (!['auction', 'finished'].includes(this.phase)) fail('The auction has not started yet');
    const t = this.teams.get(pid);
    if (xi.length !== 11 || new Set(xi).size !== 11) fail('Playing XI needs exactly 11 different players');
    if (xi.some((i) => !t.squad.has(i))) fail('All XI players must be in your squad');
    if (t.overseasCount(xi) > 4) fail('Max 4 overseas players in the playing XI');
    for (const imp of [impact, impactBowl]) {
      if (imp == null) continue;
      if (!t.squad.has(imp)) fail('Impact player must be in your squad');
      if (!xi.includes(imp) && P(imp).overseas && t.overseasCount(xi) >= 4) fail('Overseas impact player is allowed only if the XI has 3 or fewer overseas players');
    }
    if (captain == null || !xi.includes(captain)) fail('Pick a captain from the XI');
    const keepers = [...t.squad.keys()].filter((i) => P(i).wicketkeeper);
    if (keeper == null && keepers.length === 1 && xi.includes(keepers[0])) keeper = keepers[0];
    if (keeper != null) {
      if (!xi.includes(keeper)) fail('Wicketkeeper must be in the XI');
      if (keepers.length && !P(keeper).wicketkeeper) fail("Choose one of your squad's wicketkeepers");
    } else if (keepers.length) fail('Pick a wicketkeeper from the XI');
    Object.assign(t, { xi: [...xi], impact, impact_bowl: impactBowl, captain, keeper, saved: true });
  }
  // lock the team as final; squads with fewer than 11 players can't set an XI, so they are saved as they are
  saveTeam(pid) {
    if (!['auction', 'finished'].includes(this.phase)) fail('The auction has not started yet');
    const t = this.teams.get(pid);
    if (t.squad.size >= 11 && t.xi.length !== 11) fail('Set your playing XI first');
    t.saved = true;
  }

  // ---- trading ----
  proposeTrade(pid, toPid, give, get, cash = 0, message = '') {
    if (!['auction', 'finished'].includes(this.phase)) fail('Trading opens once the auction starts');
    if (!this.teams.has(toPid) || toPid === pid) fail('Pick another team to trade with');
    if (this.teams.get(toPid).bot && !this.settings.bot_trades) fail('The host has turned off trading with computer teams');
    if (this.teams.get(toPid).removed || this.teams.get(pid).removed) fail('A removed team cannot trade');
    if (!give.length && !get.length && !cash) fail('Empty trade');
    const tr = { id: ++this.tradeSeq, frm: pid, to: toPid, give: [...give], get: [...get], cash: Math.trunc(cash), status: 'pending', log: [] };
    const msg = cleanMsg(message); if (msg) tr.log.push({ from: pid, text: msg });
    this.checkTrade(tr);
    this.trades.set(tr.id, tr);
    return tr;
  }
  // the other team answers with its own terms: the original offer is closed and a new one goes back
  counterTrade(pid, id, give, get, cash = 0, message = '') {
    const old = this.trades.get(id);
    if (!old || old.status !== 'pending') fail('Trade is no longer pending');
    if (pid !== old.to) fail('Only the other team can counter this trade');
    if (!give.length && !get.length && !cash) fail('Empty trade');
    const tr = { id: this.tradeSeq + 1, frm: pid, to: old.frm, give: [...give], get: [...get], cash: Math.trunc(cash), status: 'pending', log: [...(old.log || [])] };
    const msg = cleanMsg(message); if (msg) tr.log.push({ from: pid, text: msg });
    this.checkTrade(tr);
    old.status = 'countered'; this.tradeSeq++; this.trades.set(tr.id, tr);
    return tr;
  }
  checkTrade(tr) {
    if (this.myst && [...tr.give, ...tr.get].includes(this.myst.player)) fail('Wait until the mystery round ends');
    const a = this.teams.get(tr.frm), b = this.teams.get(tr.to);
    if (tr.give.some((i) => !a.squad.has(i))) fail(`${a.teamName} does not own all offered players`);
    if (tr.get.some((i) => !b.squad.has(i))) fail(`${b.teamName} does not own all requested players`);
    const cap = this.settings.max_overseas, size = this.settings.squad_size;
    const aAfter = new Set([...a.squad.keys()].filter((i) => !tr.give.includes(i)).concat(tr.get));
    const bAfter = new Set([...b.squad.keys()].filter((i) => !tr.get.includes(i)).concat(tr.give));
    for (const [team, after] of [[a, aAfter], [b, bAfter]]) {
      if (after.size > size) fail(`${team.teamName} squad would exceed ${size} players`);
      if (team.overseasCount(after) > cap) fail(`${team.teamName} would exceed the overseas limit`);
    }
    if (a.purse - tr.cash < 0) fail(`${a.teamName} has insufficient purse`);
    if (b.purse + tr.cash < 0) fail(`${b.teamName} has insufficient purse`);
  }
  respondTrade(pid, id, accept, message = '') {
    const tr = this.trades.get(id);
    if (!tr || tr.status !== 'pending') fail('Trade is no longer pending');
    if (pid !== tr.to) fail('Only the other team can respond to this trade');
    const msg = cleanMsg(message);
    if (!accept) { tr.status = 'rejected'; if (msg) tr.log.push({ from: pid, text: msg }); return tr; }
    this.checkTrade(tr);
    if (msg) tr.log.push({ from: pid, text: msg });
    const a = this.teams.get(tr.frm), b = this.teams.get(tr.to);
    for (const i of tr.give) { b.squad.set(i, a.squad.get(i)); a.squad.delete(i); }
    for (const i of tr.get) { a.squad.set(i, b.squad.get(i)); b.squad.delete(i); }
    a.purse -= tr.cash; b.purse += tr.cash;
    a.saved = b.saved = false;
    for (const t of [a, b]) {
      t.xi = t.xi.filter((i) => t.squad.has(i));                  // traded-away players leave the XI; everyone else keeps their slot
      if (t.impact != null && !t.squad.has(t.impact)) t.impact = null;
      if (t.impact_bowl != null && !t.squad.has(t.impact_bowl)) t.impact_bowl = null;
      if (t.captain != null && !t.squad.has(t.captain)) t.captain = null;
      if (t.keeper != null && !t.squad.has(t.keeper)) t.keeper = null;
    }
    tr.status = 'accepted';
    this.tradeLog.push({ seq: ++this.tradeLogSeq, a: a.teamName, b: b.teamName, ac: a.color, bc: b.color, a_gives: tr.give.map((i) => P(i).name), b_gives: tr.get.map((i) => P(i).name), cash: tr.cash });
    if (this.tradeLog.length > 500) this.tradeLog.shift();
    for (const o of this.trades.values()) if (o !== tr && o.status === 'pending') { try { this.checkTrade(o); } catch (e) { if (e instanceof GameError) o.status = 'cancelled'; else throw e; } }
    return tr;
  }
  /** Sell a player straight back: you get half of what you paid, and he returns to the auction for anyone (but you) to buy. */
  quickSell(pid, playerId, now) {
    if (!this.settings.quick_sell) fail('The host has turned quick sell off');
    if (this.phase !== 'auction') fail('Quick sell works while the auction is running');
    const t = this.teams.get(pid);
    if (!t || t.removed) fail('You are not in this auction');
    const id = Number(playerId);
    if (!t.squad.has(id)) fail('That player is not in your squad');
    const paid = t.squad.get(id), refund = Math.floor(paid / 2), p = P(id);
    t.squad.delete(id); t.purse += refund;
    t.xi = t.xi.filter((i) => t.squad.has(i));
    for (const k of ['impact', 'impact_bowl', 'captain', 'keeper']) if (t[k] != null && !t.squad.has(t[k])) t[k] = null;
    t.saved = false;
    const sale = [...this.soldLog].reverse().find((x) => x.player === id && !x.returned); if (sale) sale.returned = true;
    this.barred.add(`${t.pid}|${p.name}`);
    for (const tr of this.trades.values()) if (tr.status === 'pending') { try { this.checkTrade(tr); } catch (e) { if (e instanceof GameError) tr.status = 'cancelled'; else throw e; } }
    if (this.step === 'pools_done') this.unsold.push(id);                         // the host can bring him back with Re-auction
    else if (this.mixed || this.settings.mix) this.queue.splice(Math.floor(Math.random() * (this.queue.length + 1)), 0, id);
    else { let at = -1; this.queue.forEach((q, n) => { if (P(q).type === p.type) at = n; }); this.queue.splice(at < 0 ? this.queue.length : at + 1, 0, id); }
    this.quickLog.push({ seq: ++this.quickSeq, team: t.teamName, team_id: t.pid, player: id, paid, refund });
    if (this.quickLog.length > 20) this.quickLog.shift();
    return { player: id, paid, refund };
  }
  cancelTrade(pid, id) {
    const tr = this.trades.get(id);
    if (!tr || tr.status !== 'pending' || tr.frm !== pid) fail('Cannot cancel this trade');
    tr.status = 'cancelled';
  }

  /** Head to head between two saved teams (used by the Compare / Play matches buttons). */
  headToHead(aId, bId, n = 2000) {
    const get = (id) => { const t = this.teams.get(String(id)); if (!t || t.removed) fail('Pick two teams'); return t; };
    const a = get(aId), b = get(bId);
    if (a === b) fail('Pick two different teams');
    if (this.phase !== 'finished') fail('Head to head opens when the auction is over');
    for (const t of [a, b]) if (!t.saved || !t.xi || t.xi.length !== 11) fail(`${t.teamName} has not saved a playing XI yet`);
    const tv = (t) => ({ id: t.pid, squad: [...t.squad].map(([i]) => ({ ...P(i), id: i })), xi: t.xi, impact: t.impact, impact_bowl: t.impact_bowl });
    return rating.withAdjust(this.adj, () => h2h.headToHead(tv(a), tv(b), this.settings.conditions, Math.max(200, Math.min(5000, Number(n) || 2000))));
  }

  // ---- views ----
  view(viewer, now) {
    const pl = (i) => { const p = P(i); return { id: i, name: p.name, type: p.type, overseas: p.overseas, wicketkeeper: p.wicketkeeper, bat: p.bat || '', bowl: p.bowl || '', photo: photoOf(p), team: p.team || '', season: p.season || 0, legacy: !!p.legacy, pos: POS.get(i) ?? null, rt: rating.baseRating(i) }; };
    const teams = [...this.teams.values()].map((t) => ({
      id: t.pid, name: t.name, team_name: t.teamName, franchise: t.franchise, color: t.color, color2: t.color2,
      purse: t.purse, connected: t.connected, bot: !!t.bot, is_host: t.pid === this.hostId,
      squad: [...t.squad].map(([i, price]) => ({ ...pl(i), price })),
      overseas: t.overseasCount(), no_keeper_flag: t.squad.size > 0 && !t.hasKeeper(),
      xi: t.xi, impact: t.impact, impact_bowl: t.impact_bowl, captain: t.captain, keeper: t.keeper, saved: t.saved, removed: !!t.removed, selected_count: t.selection.size,
      ready: t.ready, picked: t.selection.size, badge: t.badge, late: t.late,
    }));
    let cur = null;
    if (this.current != null) {
      const remaining = this.paused ? this.remainingOnPause : Math.max(0, this.deadline - now);
      cur = { ...pl(this.current), bid: this.bid, holder: this.holder ? this.teams.get(this.holder).teamName : null,
        big_bid: this.bigBid ? { ...this.bigBid, team_name: this.teams.get(this.bigBid.team).teamName, lock_remaining: Math.max(0, Math.round((this.lockUntil - now) * 10) / 10) } : null,
        holder_id: this.holder, remaining: Math.round(remaining * 10) / 10, not_interested: [...this.notInterested].sort(),
        wished: !!(this.teams.get(viewer) && this.teams.get(viewer).wishlist.has(this.current)) };
      if (this.step === 'bidding' && this.mystery?.has(this.current)) {   // nothing about him leaves the server until he is sold
        for (const k of Object.keys(pl(this.current))) delete cur[k];
        Object.assign(cur, { id: 0, name: 'Mystery Player', type: 'Mystery', overseas: false, wicketkeeper: false, bat: '', bowl: '', photo: null, wished: false, mystery: true });
      }
    }
    const me = this.teams.get(viewer);
    const wishStatus = (i) => {
      if (this.phase === 'lobby' || this.phase === 'selection') return { status: 'pending' };
      if (i === this.current) return { status: this.mystery?.has(this.current) ? 'coming' : 'live' };
      const sale = [...this.soldLog].reverse().find((x) => x.player === i && !x.returned);
      if (sale) return { status: 'sold', team: sale.team, team_id: sale.team_id, price: sale.price };
      return { status: this.queue.includes(i) ? 'upcoming' : 'unsold' };
    };
    const tv = (t) => ({ id: t.id, from: t.frm, to: t.to, from_team: this.teams.get(t.frm).teamName, to_team: this.teams.get(t.to).teamName,
      give: t.give.map((i) => ({ id: i, name: P(i).name })), get: t.get.map((i) => ({ id: i, name: P(i).name })), cash: t.cash, status: t.status,
      log: (t.log || []).map((m) => ({ from: m.from, team: this.teams.get(m.from).teamName, text: m.text })) });
    const live = teams.filter((t) => !t.removed);
    const allSaved = this.phase === 'finished' && live.length > 0 && live.every((t) => t.saved);
    let ranking = null;
    if (allSaved && rating.available()) {          // stats-based grades appear only after everyone has saved
      ranking = rating.withAdjust(this.adj, () => rating.rankTeams(live, this.settings.conditions).map((g) => ({ ...g, pool: undefined })));
    }
    const propView = (p) => ({ seq: p.seq, player: p.player, name: P(p.player).name, delta: p.delta, by: p.by, by_name: (this.teams.get(p.by) || {}).name || '', status: p.status,
      votes: Object.fromEntries(p.votes) });
    const ratings = {
      open: this.ratingsOpen && this.phase === 'selection',
      adj: Object.fromEntries(this.adj),
      props: [...this.props.values()].filter((p) => p.status === 'vote' || p.status === 'suggested').map(propView),
      table: this.ratingsOpen && this.phase === 'selection' ? this.candidates().filter(rating.adjustable).map((i) => ({ id: i, base: rating.baseRating(i) })) : [],
    };
    return {
      minimum: this.minPlayers(), total: this.phase === 'selection' ? this.candidates().length : 0, arena: this.arena, asks: this.asks.slice(-20).map((a) => ({ seq: a.seq, pid: a.pid, by: a.by, text: a.text, match: a.match != null ? P(a.match).name : null, status: a.status })),
      ranking, ratings, feed: this.feed.slice(-8), shared: this.shared ? { name: this.shared.name, palette_id: this.shared.palette_id, ids: [...this.shared.ids].sort((a, b) => a - b) } : null,
      join_requests: viewer === this.hostId ? [...this.joinReqs.values()].map((r) => ({ id: r.id, name: r.name, team_name: r.teamName, color: r.color, badge: r.badge, ...this.lateNumbers() })) : [],
      code: this.code, phase: this.phase, step: this.step, paused: this.paused, settings: this.settings,
      myst: this.step === 'mystery' && this.myst ? { stage: this.myst.stage, owner: this.myst.owner, price: this.myst.price, bid: this.myst.bid, holder: this.myst.holder, offers: this.myst.offers, passed: [...this.myst.passed], remaining: Math.max(0, this.myst.deadline - now), player: { ...pl(this.myst.player), rating: Math.round(rating.baseRating(this.myst.player) || 0) } } : null,
      market: this.marketList().map((x) => ({ ...x, player: pl(x.id) })),
      host_id: this.hostId, me: viewer, teams, current: cur,
      all_saved: allSaved,
      result: this.result ? { ...this.result, player: pl(this.result.player) } : null,
      queue_left: this.queue.length, mixed: !!this.mixed || !!this.settings.mix, next_pool: this.queue.length ? P(this.queue[0]).type : null,
      pools_left: Object.fromEntries(POOLS.map((x) => [x, this.queue.filter((i) => P(i).type === x).length])), unsold: this.unsold.map(pl),
      selection_remaining: this.phase === 'selection' ? Math.max(0, Math.round((this.selectionDeadline - now) * 10) / 10) : 0,
      my_selection: me ? [...me.selection].sort((a, b) => a - b) : [], pool_size: this.pool.length,
      my_wish: me ? [...me.wishlist].sort((a, b) => a - b) : [],
      my_wishlist: me ? [...me.wishlist].sort((a, b) => a - b).map((i) => ({ ...pl(i), ...wishStatus(i) })) : [],
      trade_log: this.tradeLog,
      trades: [...this.trades.values()].filter((t) => t.frm === viewer || t.to === viewer).map(tv),
      players: this.phase === 'selection' ? [...RECENT].map(pl) : [],
      quick_log: this.quickLog.slice(-10).map((q) => ({ seq: q.seq, team: q.team, team_id: q.team_id, player: P(q.player).name, paid: q.paid, refund: q.refund })),
      sold_log: this.soldLog.slice(-30).map((s) => ({ ...s, player: pl(s.player) })),
    };
  }
}

require('./surprise')(Room, { P, fail, shuffle });
module.exports = { Room, GameError, PLAYERS, POOLS, FRANCHISES, RESULT_GAP, SQUAD_SIZES };
