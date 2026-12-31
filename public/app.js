'use strict';
/* BID&BAT client. Server holds all state; this file renders it and sends actions. */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (v) => (v >= 100 ? '₹' + +(v / 100).toFixed(2) + ' Cr' : '₹' + v + ' L');
const incLabel = (i) => '+' + (i >= 100 ? +(i / 100).toFixed(2) + ' Cr' : i + ' L');
const POOLS = ['Batsman', 'Bowler', 'All-rounder', 'Spinner'];
const NORMAL = 'Normal play (nothing specified)';
const VENUES = {
  'Maharashtra': ['Wankhede Stadium, Mumbai', 'MCA Stadium, Pune'],
  'Tamil Nadu': ['MA Chidambaram Stadium, Chennai'],
  'Karnataka': ['M. Chinnaswamy Stadium, Bengaluru'],
  'West Bengal': ['Eden Gardens, Kolkata'],
  'Delhi': ['Arun Jaitley Stadium, Delhi'],
  'Telangana': ['Rajiv Gandhi International Stadium, Hyderabad'],
  'Rajasthan': ['Sawai Mansingh Stadium, Jaipur'],
  'Punjab': ['PCA Stadium, Mohali', 'Maharaja Yadavindra Singh Stadium, Mullanpur'],
  'Himachal Pradesh': ['HPCA Stadium, Dharamsala'],
  'Uttar Pradesh': ['BRSABV Ekana Stadium, Lucknow'],
  'Gujarat': ['Narendra Modi Stadium, Ahmedabad'],
  'Assam': ['Barsapara Stadium, Guwahati'],
  'Andhra Pradesh': ['ACA-VDCA Stadium, Visakhapatnam'],
  'No specific venue': [NORMAL],
};
const CONDITIONS = [NORMAL, 'Dry, hard pitch (batting-friendly)', 'Dry, turning pitch (spin-friendly)', 'Green top (pace and bounce)', 'Slow and low pitch', 'Flat track, high scoring',
  'Humid, ball swings', 'Heavy dew expected (chasing is easier)', 'Overcast sky', 'Hot day, tired legs', 'Night match under lights'];

const BOWL = { RF: 'Right-arm fast', RFM: 'Right-arm fast-medium', RM: 'Right-arm medium', LF: 'Left-arm fast', LFM: 'Left-arm fast-medium', LM: 'Left-arm medium',
  OB: 'Right-arm off spin', LB: 'Right-arm leg spin', SLA: 'Left-arm orthodox spin', LC: 'Left-arm wrist spin' };
const PACE = ['RF', 'RFM', 'RM', 'LF', 'LFM', 'LM'];
const batLabel = (p) => (p.bat === 'L' ? 'Left-hand batter' : p.bat ? 'Right-hand batter' : 'Batter');
const roleLabel = (p) => (p.type === 'Batsman' ? (p.wicketkeeper ? 'Wicketkeeper-batter' : 'Batter') : p.type === 'Bowler' ? (PACE.includes(p.bowl) || !p.bowl ? 'Fast bowler' : 'Bowler') : p.type === 'Spinner' ? 'Spin bowler' : 'All-rounder');
const isLegend = (p) => !!(window.LEGENDS && window.LEGENDS[p.name]);          // has a sold animation
const isEliteOnly = (p) => !!p.photo && !isLegend(p);                          // has a card photo but no animation
const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
// a drawn shirt in the team's colours with the player's surname on the back (no logos or photos needed)
function jersey(p, c1, c2, mini) {
  const body = c1 || '#4a5270', trim = c2 || '#cfd6ff', tx = ink(body);
  const sur = p.name.trim().split(/\s+/).slice(-1)[0].toUpperCase(), fs = sur.length > 9 ? 17 : sur.length > 7 ? 20 : 25;
  return `<svg class="jsy" viewBox="0 0 200 200" aria-hidden="true"><path d="M70 28 L40 40 L8 82 L38 104 L52 88 L52 182 L148 182 L148 88 L162 104 L192 82 L160 40 L130 28 Q100 52 70 28Z" fill="${body}" stroke="rgba(0,0,0,.35)" stroke-width="3" stroke-linejoin="round"/>
    <path d="M8 82 L38 104 L52 88 L40 40Z M192 82 L162 104 L148 88 L160 40Z" fill="${trim}" opacity=".95"/>
    <path d="M70 28 Q100 52 130 28 L124 24 Q100 42 76 24Z" fill="${trim}"/>
    <rect x="52" y="168" width="96" height="8" fill="${trim}" opacity=".9"/>
    ${mini ? `<text x="100" y="118" text-anchor="middle" font-family="Big Shoulders Display,Impact,sans-serif" font-weight="900" font-size="44" fill="${tx}">${esc(initials(p.name))}</text>`
      : `<text x="100" y="92" text-anchor="middle" font-family="Big Shoulders Display,Impact,sans-serif" font-weight="900" font-size="${fs}" letter-spacing="1" fill="${tx}">${esc(sur)}</text>
    <text x="100" y="146" text-anchor="middle" font-family="Big Shoulders Display,Impact,sans-serif" font-weight="900" font-size="48" fill="${tx}" opacity=".9">${esc(initials(p.name))}</text>`}</svg>`;
}
const kit = (p) => { const f = FR[p.team]; return f ? [f.c1, f.c2] : [null, null]; };
const preloaded = new Set(), keep = [];
let preloadDone = false;
function preloadPhotos() {
  if (preloadDone || !(S && S.players && S.players.length)) return; preloadDone = true;                      // fetch every card photo and sold poster once, so a card never waits for its picture
  const urls = [];
  for (const p of (S && S.players) || []) { if (p.photo) urls.push(p.photo); }
  for (const u of urls) { if (preloaded.has(u)) continue; preloaded.add(u); const im = new Image(); im.decoding = 'async'; im.src = u; keep.push(im); if (im.decode) im.decode().catch(() => {}); }
}
function portrait(p) {
  const jer = `<span class="ini jersey">${jersey(p, ...kit(p))}</span>`;
  return `<div class="pcard" id="pcard"><div class="pfig" data-j="${esc(jer)}">${p.photo ? `<img src="${esc(p.photo)}" alt="${esc(p.name)}" decoding="sync" loading="eager" onerror="this.outerHTML=this.parentNode.dataset.j">` : jer}</div>
    <div class="pcap">${esc(roleLabel(p))}</div></div>`;
}
function abilities(p) {
  const bowl = p.bowl ? BOWL[p.bowl] : p.type === 'Spinner' ? 'Spin bowler' : p.type === 'Bowler' ? 'Pace bowler' : p.type === 'All-rounder' && p.legacy ? 'Bowls' : 'Rarely bowls', icon = p.bowl ? (PACE.includes(p.bowl) ? '⚡' : '🌀') : p.type === 'Spinner' ? '🌀' : p.type === 'Bowler' ? '⚡' : '–';
  return `<div class="abil"><div class="ab"><span class="ai">🏏</span><div><small>Batting</small><b>${batLabel(p)}</b></div></div>
    <div class="ab"><span class="ai">${icon}</span><div><small>Bowling</small><b>${bowl}</b></div></div></div>`;
}

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const ink = (hex) => (lum(hex) > 0.58 ? '#0c0e13' : '#ffffff');
/** lighten a dark team colour until it reads on the dark background */
const accentOf = (hex) => {
  let n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  for (let t = 0; t <= 1 && lum('#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')) < 0.42; t += 0.08) { r += (255 - r) * 0.08; g += (255 - g) * 0.08; b += (255 - b) * 0.08; }
  return '#' + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
};
const store = { get(k = 'ipl') { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

let FR = {}, ws = null, S = null, me = null, lastRecv = 0;
const draft = {};
let entry = { mode: 'create', fr: 'CSK', color: '#7c8cff', i: 0 };
const inviteCode = (() => { try { return (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); } catch { return ''; } })();
if (inviteCode) entry.mode = 'join';                  // opened from an invite link: go straight to the join form
const inviteUrl = (code) => `${location.origin}/?room=${code}`;
let selGrp = 'all', selTeam = 'all', selShowAll = false, selDraft = null, wishDraft = null, selTab = 'All', saveTimer = null, selSaved = true;
let feed = [], feedSeq = 0, feedSeen = 0, feedInit = false, fPrev = { cur: null, holder: null, bid: 0, ni: 0, res: '' };
const prevVals = {};
let lastBigId = 0, bigLockUntil = 0, bigT = null;
const locked = () => Date.now() < bigLockUntil;
const pad11 = (a) => { const o = a.slice(0, 11).map((x) => (x == null ? null : x)); while (o.length < 11) o.push(null); return o; };
let pickSlot = null;
let lineup = null, xiBase = '', xiSig = '', xiSaving = false, lastMoved = null;
let tdraft = { give: new Set(), get: new Set() }, counterOf = null;
let wasLeft = false, wasRemoved = false, endArm = false, endT = null, rmArm = null, rmT = null;
const rmBtn = (t) => (S && me === S.host_id && t.id !== me && !t.removed ? `<button class="btn sm ${rmArm === t.id ? 'armed' : 'danger'} rm" data-act="rmteam" data-tid="${t.id}" title="Remove this team from the auction (for example if they went offline)">${rmArm === t.id ? 'Click again to remove' : 'Remove'}</button>` : '');
let soundOn = store.get('iplsound') !== false;
let volume = Math.min(100, Math.max(0, Number(store.get('iplvol')))); if (!Number.isFinite(volume) || store.get('iplvol') == null) volume = 70;
const mastered = new WeakMap();
// every sound goes through one master gain so the volume slider controls them all
function master(ac) { let g = mastered.get(ac); if (!g) { g = ac.createGain(); g.connect(ac.destination); mastered.set(ac, g); } g.gain.value = (volume / 100) * (volume / 100) * 1.4; return g; }
let lastFx = '', lastCur = null, lastBid = null, audio = null;
const cache = {};

const T = (id) => S.teams.find((t) => t.id === id);
const abbr = (t) => t.franchise || (t.team_name.trim().split(/\s+/).length > 1 ? t.team_name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 3) : t.team_name.slice(0, 3)).toUpperCase();
const logoOf = (k) => (FR[k] && FR[k].logo) || '';
const badge = (t, cls = '') => (!t.franchise && t.badge && window.Badge) ? `<span class="badge bd ${cls}">${Badge.img(t.badge, 40)}</span>` : logoOf(t.franchise) ? `<span class="badge logo ${cls}"><img src="${logoOf(t.franchise)}" alt="${esc(abbr(t))}"></span>` : `<span class="badge ${cls}" style="background:${t.color};color:${ink(t.color)}">${esc(abbr(t))}</span>`;
const tags = (p) => `${p.overseas ? '<span class="tag os">OS</span>' : ''}${p.wicketkeeper ? '<span class="tag wk">WK</span>' : ''}`;

// ---------- networking ----------
function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 3500); }
const BUILD = '__BUILD__';
let lastFirst = null, retryT = null;
let rq = 0, lastBidClick = 0;
let dirty = false, pongT = 0;
function queueRender() {                                  // many updates in a burst are drawn once; nothing is drawn while the tab is hidden
  if (document.hidden) { dirty = true; return; }
  if (rq) return;
  rq = requestAnimationFrame(() => { rq = 0; if (!S) return; render(); if (window.extraTrack) extraTrack(); });
}
function freshConnection() {                              // throw away a stale connection and rejoin: the same thing as opening the game in a new tab
  const sv = store.get('ipl'); if (!sv || wasRemoved) return;
  try { if (ws) { ws.onclose = null; ws.onmessage = null; ws.close(); } } catch (e) { /* already closed */ }
  connect({ action: 'rejoin', code: sv.code, token: sv.token });
}
function backInTab() {                                    // the tab came back from the background (YouTube, another app...)
  if (!S || wasLeft || wasRemoved) return;
  if (dirty) { dirty = false; queueRender(); }
  if (!ws || ws.readyState !== 1) return freshConnection();
  send({ action: 'ping' }); clearTimeout(pongT); pongT = setTimeout(freshConnection, 2500);   // no answer in 2.5 s: the connection went stale
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) backInTab(); });
window.addEventListener('online', () => { if (S && !wasLeft) freshConnection(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) backInTab(); });
function connect(first) {
  let base = null;
  lastFirst = first; clearTimeout(retryT); wasLeft = false;
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  ws.onopen = () => { if (typeof acct !== 'undefined' && acct.token) send({ action: 'auth', token: acct.token }); send(first); };
  ws.onmessage = (e) => {
    clearTimeout(pongT);
    const m = JSON.parse(e.data);
    if (m.type === 'state') base = m.state;
    if (m.type === 'patch') {                     // only the changed parts arrive: merge them into the last full state
      if (!base) return;
      base = { ...base, ...m.state }; for (const k of m.drop) delete base[k];
      m.type = 'state'; m.state = base;
    }
    if (m.type === 'pong') return;
    if (m.type === 'error') { toast(m.message); if (first.action === 'rejoin' && !me) { store.set('ipl', null); lastFirst = null; paintEntry(); } }
    if (window.extraMsg) extraMsg(m);
    if (m.type === 'h2h') h2got(m.result);
    if (m.type === 'removed') { wasRemoved = true; store.set('ipl', null); toast('The host removed your team from this auction.'); setTimeout(() => location.reload(), 2500); }
    if (m.type === 'joined') { me = m.pid; store.set('ipl', { code: m.code, token: m.token }); }
    if (m.type === 'state' && m.build && BUILD !== '__BUILD__' && m.build !== BUILD) return location.reload();   // this tab has an old copy of the page
    if (m.type === 'state') { S = m.state; preloadPhotos(); if (S.phase === 'lobby') { selDraft = null; wishDraft = null; } lastRecv = Date.now(); queueRender(); }
  };
  ws.onclose = () => {
    if (wasRemoved || wasLeft) return;
    const sv = store.get('ipl');                       // dropped connection: quietly get back into the room
    if (sv && lastFirst) { retryT = setTimeout(() => connect({ action: 'rejoin', code: sv.code, token: sv.token }), 1500); }
    else if (S) toast('Connection lost. Reload the page.');
  };
}
setInterval(() => send({ action: 'ping' }), 25000);

// ---------- flicker-free rendering ----------
function setHTML(id, html) {
  if (cache[id] === html) return;
  cache[id] = html;
  const el = document.getElementById(id), a = document.activeElement;
  const keep = a && el.contains(a) && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
  const sc = [...el.querySelectorAll('.plist,.log')].map((x) => x.scrollTop);
  el.innerHTML = html;
  el.querySelectorAll('input[id],select[id]').forEach((x) => { if (x.id in draft) x.value = draft[x.id]; });
  el.querySelectorAll('.plist,.log').forEach((x, i) => { if (sc[i]) x.scrollTop = sc[i]; });
  if (keep) { const n = document.getElementById(keep.id); if (n) { n.focus(); try { n.setSelectionRange(keep.s, keep.e); } catch {} } }
}
const val = (id, d = '') => (id in draft ? draft[id] : d);
const setAcc = (hex) => { const r = document.documentElement.style, a = accentOf(hex); r.setProperty('--acc', a); r.setProperty('--acc-ink', ink(a)); };

// ---------- entry ----------
const TPN = 240;   // slot width of one logo in the carousel (keep equal to --tw in style.css)
function tpItems() { return [...Object.entries(FR).map(([k, f]) => ({ k, name: f.name, c1: f.c1, c2: f.c2 })), { k: '', name: 'Custom team', c1: entry.color, c2: '#ffffff' }]; }
function tpBig(it) {
  const logo = it.k && logoOf(it.k);
  return logo ? `<img class="tplogo" src="${logo}" alt="${esc(it.name)}" draggable="false">` : `<div class="tplogo tpbadge" style="background:${it.c1};color:${ink(it.c1)}">${it.k ? esc(it.k) : '★'}</div>`;
}
function paintEntry() { setHTML('entry', entryHTML()); tpApply(true); if (window.afterEntry) afterEntry(); }
function tpApply(first) {                              // move the carousel, glide the colours, keep every control where it is
  const box = document.getElementById('tp'); if (!box) return;
  const items = tpItems(), it = items[entry.i];
  if (first) box.classList.add('nofx');
  box.style.setProperty('--t1', it.c1); box.style.setProperty('--t2', it.c2); box.style.setProperty('--i', entry.i);
  box.querySelectorAll('.tpitem').forEach((el, n) => el.classList.toggle('on', n === entry.i));
  const nm = box.querySelector('.tpnm'), cu = box.querySelector('.tpcu'), custom = it.k === '';
  if (nm.textContent !== it.name) { nm.textContent = it.name; nm.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' }); }
  nm.classList.toggle('off', custom); cu.classList.toggle('on', custom);
  const mk = box.querySelector('.tpmark'); if (mk.textContent !== (it.k || '★')) { mk.textContent = it.k || '★'; mk.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(1.15)' }, { opacity: 1, transform: 'translate(-50%,-50%)' }], { duration: 600, easing: 'cubic-bezier(.22,1,.36,1)' }); }
  box.querySelector('.tpdots').innerHTML = items.map((_, n) => `<i class="${n === entry.i ? 'on' : ''}"></i>`).join('');
  const go = box.querySelector('[data-act="tpgo"]'); go.style.background = it.c1; go.style.color = ink(it.c1);
  go.textContent = (entry.mode === 'create' ? 'Create room as ' : 'Join room as ') + (it.k || 'my team');
  entry.fr = it.k; setAcc(it.c1);
  const tb = box.querySelector('.tpbd'); if (tb) { tb.hidden = !custom; if (custom && entry.badgeOpen && window.afterEntry) afterEntry(); }
  if (first) requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('nofx')));
}
function tpStep(d) { const n = tpItems().length; entry.i = (entry.i + d + n) % n; tpApply(); }
function entryHTML() {
  const sv = store.get('ipl'), create = entry.mode === 'create', items = tpItems(), it = items[entry.i];
  return `<div class="land" id="tp" style="--t1:${it.c1};--t2:${it.c2};--i:${entry.i}">
    <div class="landbg" aria-hidden="true"><i class="b1"></i><i class="b2"></i><span class="tpmark">${it.k || '★'}</span></div>
    <div class="landin">
      <h1 class="landh">Your own IPL auction</h1>
      <div class="tpstage"><button class="tparr" data-act="tpprev" aria-label="Previous team">‹</button>
        <div class="tpwin"><div class="tptrack">${items.map((x, n) => `<div class="tpitem ${n === entry.i ? 'on' : ''}" data-act="tpat" data-n="${n}">${tpBig(x)}</div>`).join('')}</div></div>
        <button class="tparr" data-act="tpnext" aria-label="Next team">›</button></div>
      <div class="tpslot"><b class="tpnm">${esc(it.name)}</b>
        <div class="tpcu"><label class="f">Team name<input type="text" id="e_team" maxlength="30" placeholder="e.g. Dhoni's Army" autocomplete="off" value="${esc(val('e_team', ''))}"></label>
          <label class="f fit">Flag colour<input type="color" id="e_color" value="${entry.color}"></label></div></div>
      <div class="tpdots"></div>
      ${window.badgeEntryHTML ? `<div class="tpbd" ${it.k === '' ? '' : 'hidden'}>${badgeEntryHTML()}</div>` : ''}
      <div class="panel landform"><div class="seg"><span class="${create ? 'on' : ''}" data-act="mode" data-m="create">Create a room</span><span class="${create ? '' : 'on'}" data-act="mode" data-m="join">Join a room</span></div>
        <div class="row"><label class="f">Your name<input type="text" id="e_name" maxlength="30" placeholder="e.g. Rahul" autocomplete="off" value="${esc(val('e_name', ''))}"></label>
          <label class="f">Room code<input type="text" id="e_code" maxlength="5" placeholder="${create ? 'made for you' : 'e.g. K7QXM'}" ${create ? 'disabled' : ''} autocomplete="off" value="${create ? '' : esc(val('e_code', inviteCode))}" style="text-transform:uppercase"></label></div>
        <div class="row" style="margin-top:16px"><button class="btn pri tpgo" data-act="tpgo" style="background:${it.c1};color:${ink(it.c1)}">${create ? 'Create room as ' : 'Join room as '}${it.k || 'my team'}</button>${sv ? `<button class="btn fit" data-act="rejoin">Rejoin room ${esc(sv.code)}</button>` : ''}</div></div>
    </div></div>`;
}
const entryTeamName = () => (entry.fr === '' ? (document.getElementById('e_team')?.value || '').trim() : entry.fr);

// ---------- render ----------
function render() {
  $('#entry').hidden = true;
  trackFeed(); trackNotices();
  if (window.kohli) window.kohli.set(S.phase === 'auction' && S.step === 'bidding' && S.current ? S.current.name : null);   // his auction turns the whole screen to fire
  if (window.kohli && window.kohli.on && S.current) { window.kohli.level(S.current.bid); const ht = S.current.holder_id && T(S.current.holder_id); window.kohli.holder(ht ? accentOf(ht.color) : '#6ff0b8'); }
  const mine = T(me);
  if (mine) setAcc(mine.color);
  const host = S.host_id === me;
  setHTML('topr', `${S.phase === 'auction' ? `<span class="livepill ${S.paused ? 'p' : ''}"><i></i>${S.paused ? 'Paused' : 'Live'}</span>` : ''}<button class="btn sm" data-act="home" title="Back to the home screen">⌂ Home</button><button class="iconbtn" data-act="sound" title="Sound effects" aria-label="Toggle sound">${soundOn ? '🔊' : '🔇'}</button><input type="range" id="vol" class="volr" min="0" max="100" step="1" title="Volume" aria-label="Volume">
    <span class="pill">Room <b>${S.code}</b></span>${mine ? `<span class="pill">${badge(mine, 'sm')}${esc(mine.team_name)}</span>` : ''}
    ${mine && ['auction', 'finished'].includes(S.phase) ? `<button class="btn sm tradebtn" data-act="drawer">🔁 Trade alerts${alertCount() ? `<i class="nb">${alertCount()}</i>` : ''}</button>` : ''}
    ${host && S.phase === 'auction' ? `<button class="btn sm ${endArm ? 'armed' : 'danger'}" data-act="endauc">${endArm ? 'Click again to end' : 'End auction'}</button>` : ''}`);
  setHTML('stage', stageHTML());
  setHTML('teams', teamsHTML());
  setHTML('xi', xiHTML());
  setHTML('trade', tradeHTML());
  drawMarket();
  feedSeen = feedSeq;
  document.body.classList.toggle('live', S.phase === 'auction' && S.step === 'bidding' && !S.paused);
  tickTimers();
  rollAll();
  motion();
}

function settingsSummary() {
  const s = S.settings, p = (x) => `<span class="pill">${x}</span>`;
  return `<div class="meta" style="gap:8px">${s.ground ? p('🏟️ ' + esc(s.ground)) : ''}${s.state && !s.ground ? p(esc(s.state)) : ''}${s.conditions ? p(esc(s.conditions)) : ''}
    ${p('Purse ' + money(s.purse))}${p('Base ' + money(s.base_price))}${p('Squad of ' + s.squad_size)}${p('Overseas max ' + s.max_overseas)}${p('Timer ' + s.bid_timer + 's')}${p(s.mix ? 'Mixed order (surprise)' : s.pool_order.join(' → '))}</div>`;
}

// who is still in this lot: purse, squad size and status for every team
function teamBar(c, s) {
  const next = c.holder_id ? c.bid + Math.min(...s.increments) : s.base_price;
  const chips = S.teams.filter((t) => !t.removed).map((t) => {
    let st = 'in', label = 'In';
    if (t.id === c.holder_id) { st = 'lead'; label = 'Leading'; }
    else if (c.not_interested.includes(t.id)) { st = 'out'; label = 'Passed'; }
    else if (t.squad.length >= s.squad_size) { st = 'out'; label = 'Squad full'; }
    else if (c.overseas && t.overseas >= s.max_overseas) { st = 'out'; label = 'Overseas limit'; }
    else if (t.purse < next) { st = 'out'; label = 'Low purse'; }
    return `<div class="tb ${st} ${t.id === me ? 'me' : ''}" style="--c:${accentOf(t.color)}">${badge(t, 'sm')}<div class="tbn"><b>${esc(abbr(t))}${t.id === me ? ' (you)' : ''}</b><small>${t.squad.length}/${s.squad_size} players</small></div><div class="tbp"><b>${money(t.purse)}</b><small>${label}</small></div></div>`;
  }).join('');
  return `<div class="tbar">${chips}</div>`;
}
function stageHTML() {
  const host = S.host_id === me;
  if (S.phase === 'lobby') { selDraft = null; wishDraft = null; return lobbyHTML(host); }
  if (S.phase === 'selection') return selectionHTML(host);
  if (S.phase === 'auction') return auctionHTML(host);
  return `<div class="panel done"><h2>Auction complete</h2><p class="sub" style="margin:10px 0 16px">Final squads are below. You can still set your playing XI and trade.</p>${settingsSummary()}</div>`;
}

function lobbyHTML(host) {
  const s = S.settings;
  const teams = S.teams.map((t) => `<div class="member ${t.connected ? '' : 'off'}">${badge(t)}<div><b>${esc(t.team_name)}</b>${t.is_host ? ' 👑' : ''}<small>${esc(t.name)}${t.removed ? ', removed' : ''}</small></div>${rmBtn(t)}</div>`).join('');
  let form = '';
  if (host) {
    const st = val('s_st', s.state), grounds = VENUES[st] || [];
    const sel = (id, cur, opts, ph, dis) => `<select id="${id}" ${dis ? 'disabled' : ''}><option value="">${ph}</option>${opts.map((o) => `<option ${cur === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    const po = (i) => `<label class="f">${['First', 'Second', 'Third', 'Fourth'][i]} pool<select id="p${i}">${POOLS.map((p) => `<option ${val('p' + i, s.pool_order[i]) === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>`;
    form = `<div class="panel"><h2>Auction settings</h2>
      <div class="row"><label class="f">Purse per team (₹ Cr)<input type="number" id="s_purse" step="0.5" min="1" value="${val('s_purse', s.purse / 100)}"></label>
        <label class="f">Base price per player (₹ Cr)<input type="number" id="s_base" step="0.05" min="0.05" value="${val('s_base', s.base_price / 100)}"></label>
        <label class="f">Bid timer (seconds)<input type="number" id="s_timer" min="3" value="${val('s_timer', s.bid_timer)}"></label>
        <label class="f">Bid buttons (in ₹ lakh, 100 = 1 Cr, comma separated)<input type="text" id="s_inc" value="${esc(val('s_inc', s.increments.join(', ')))}"></label></div>
      <div class="row" style="margin-top:12px"><label class="f">Squad size<select id="s_sq">${[12, 15, 25].map((n) => `<option ${+val('s_sq', s.squad_size) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="f">Max overseas per squad<input type="number" id="s_os" min="0" value="${val('s_os', s.max_overseas)}"></label>
        <label class="f">Quick sell button<select id="s_qs"><option value="1" ${+val('s_qs', s.quick_sell === false ? 0 : 1) ? 'selected' : ''}>On: teams can sell a player back for half</option><option value="0" ${!+val('s_qs', s.quick_sell === false ? 0 : 1) ? 'selected' : ''}>Off</option></select></label>
        <label class="f">Joining after the auction starts<select id="s_lj"><option value="1" ${+val('s_lj', s.late_join === false ? 0 : 1) ? 'selected' : ''}>I will decide each time</option><option value="0" ${!+val('s_lj', s.late_join === false ? 0 : 1) ? 'selected' : ''}>Not allowed</option></select></label></div>
      <div class="row" style="margin-top:12px"><label class="f">Computer teams<select id="s_bots">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${+val('s_bots', s.bots || 0) === n ? 'selected' : ''}>${n ? n + ' computer team' + (n > 1 ? 's' : '') + ' (random funny names)' : 'None: only real players'}</option>`).join('')}</select></label>
        <label class="f">Trade with computer teams<select id="s_bt"><option value="1" ${val('s_bt', s.bot_trades === false ? 0 : 1) == 1 ? 'selected' : ''}>Allowed</option><option value="0" ${val('s_bt', s.bot_trades === false ? 0 : 1) == 0 ? 'selected' : ''}>Not allowed</option></select></label>
        <label class="f">Surprise mode (mystery players)<select id="s_sp"><option value="0">Off</option><option value="1" ${val('s_sp', s.surprise ? 1 : 0) == 1 ? 'selected' : ''}>On</option></select></label>
        <label class="f">Player selection timer<select id="s_sw">${[[0, 'No timer: wait for everyone'], [60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes'], [600, '10 minutes']].map(([v, l]) => `<option value="${v}" ${+val('s_sw', s.selection_window) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="row" style="margin-top:12px"><label class="f">Auction order<select id="s_mix"><option value="0" ${!+val('s_mix', s.mix ? 1 : 0) ? 'selected' : ''}>Pool by pool (I choose the order)</option><option value="1" ${+val('s_mix', s.mix ? 1 : 0) ? 'selected' : ''}>Mix (all players jumbled, a surprise)</option></select></label></div>
      <div class="row" style="margin-top:12px;${+val('s_mix', s.mix ? 1 : 0) ? 'opacity:.4;pointer-events:none' : ''}">${po(0)}${po(1)}${po(2)}${po(3)}</div>
      <div class="rule"></div><h2>Match venue</h2>
      <div class="row"><label class="f">State${sel('s_st', st, Object.keys(VENUES), 'Select a state')}</label>
        <label class="f">Ground${sel('s_g', val('s_g', s.ground), grounds, st ? 'Select a ground' : 'Choose a state first', !st)}</label>
        <label class="f">Conditions${sel('s_cond', val('s_cond', s.conditions), CONDITIONS, 'Select conditions')}</label></div>
      <div class="row" style="margin-top:20px"><button class="btn fit" data-act="savesettings">Save settings</button><button class="btn pri fit" data-act="startsel">Save and choose the players</button></div></div>`;
  }
  return `<div class="panel"><h2>Waiting room</h2><div class="sub">Share this code or the invite link with your friends</div><div class="code">${S.code}</div>
    <div class="invite"><input type="text" readonly value="${esc(inviteUrl(S.code))}" onfocus="this.select()"><button class="btn pri fit" data-act="copylink">Copy invite link</button></div>
    <div class="teamlist">${teams}</div><div class="rule"></div>${settingsSummary()}${host ? '' : '<p class="sub" style="margin-top:14px">Waiting for the host to choose the players.</p>'}</div>${form}`;
}

// ---------- trade market drawer ----------
const GO_TO_EXTRA = ["Noor Ahmed", "Ravichandran Ashwin", "Devon Conway", "Khaleel Ahmed", "Anshul Kamboj", "Rahul Tripathi", "Sam Curran", "Jamie Overton", "Dewald Brevis", "Ruturaj Gaikwad", "MS Dhoni", "Shivam Dube", "Ravindra Jadeja", "Matheesha Pathirana", "Suresh Raina", "Dwayne Bravo", "Shane Watson", "Ben Stokes", "Harbhajan Singh", "Ambati Rayudu", "Robin Uthappa", "Albie Morkel", "Trent Boult", "Deepak Chahar", "Naman Dhir", "Will Jacks", "Mitchell Santner", "Ryan Rickelton", "Karn Sharma", "Piyush Chawla", "Jonny Bairstow", "Rohit Sharma", "Suryakumar Yadav", "Tilak Varma", "Shreyas Gopal", "Hardik Pandya", "Jasprit Bumrah", "Lasith Malinga", "Kieron Pollard", "Mitchell McClenaghan", "Chris Lynn", "Josh Hazlewood", "Phil Salt", "Jitesh Sharma", "Bhuvneshwar Kumar", "Liam Livingstone", "Rasikh Salam", "Krunal Pandya", "Tim David", "Suyash Sharma", "Devdutt Padikkal", "Lungi Ngidi", "Mayank Agarwal", "Yash Dayal", "Virat Kohli", "Rajat Patidar", "Dinesh Karthik", "Cameron Green", "AB de Villiers", "Chris Gayle", "Venkatesh Iyer", "Anrich Nortje", "Quinton de Kock", "Angkrish Raghuvanshi", "Vaibhav Arora", "Manish Pandey", "Moeen Ali", "Ajinkya Rahane", "Sunil Narine", "Rinku Singh", "Andre Russell", "Harshit Rana", "Varun Chakravarthy", "Shakib Al Hasan", "Yusuf Pathan", "KL Rahul", "Mitchell Starc", "T Natarajan", "Ashutosh Sharma", "Mohit Sharma", "Faf du Plessis", "Donovan Ferreira", "Vipraj Nigam", "Karun Nair", "Mustafizur Rahman", "Prithvi Shaw", "David Warner", "Tristan Stubbs", "Axar Patel", "Abishek Porel", "Kuldeep Yadav", "Steve Smith", "Mayank Markande", "Ishan Kishan", "Mohammed Shami", "Harshal Patel", "Rahul Chahar", "Eshan Malinga", "Jaydev Unadkat", "Aniket Verma", "Travis Head", "Pat Cummins", "Abhishek Sharma", "Heinrich Klaasen", "Nitish Kumar Reddy", "Jofra Archer", "Tushar Deshpande", "Wanindu Hasaranga", "Maheesh Theekshana", "Nitish Rana", "Akash Madhwal", "Vaibhav Suryavanshi", "Navdeep Saini", "Nandre Burger", "Sanju Samson", "Yashasvi Jaiswal", "Riyan Parag", "Dhruv Jurel", "Shimron Hetmyer", "Sandeep Sharma", "Chris Morris", "Shreyas Iyer", "Arshdeep Singh", "Yuzvendra Chahal", "Marcus Stoinis", "Marco Jansen", "Nehal Wadhera", "Glenn Maxwell", "Priyansh Arya", "Josh Inglis", "Lockie Ferguson", "Vijaykumar Vyshak", "Harpreet Brar", "Suryansh Shedge", "Kyle Jamieson", "Shashank Singh", "Shikhar Dhawan", "Prabhsimran Singh", "Rishabh Pant", "Avesh Khan", "David Miller", "Abdul Samad", "Mitchell Marsh", "Aiden Markram", "Shahbaz Ahmed", "Prince Yadav", "Naveen-ul-Haq", "Shardul Thakur", "Nicholas Pooran", "Ayush Badoni", "Ravi Bishnoi", "Mohsin Khan", "Mayank Yadav", "Amit Mishra", "Krishnappa Gowtham", "Digvesh Rathi", "Jos Buttler", "Mohammed Siraj", "Kagiso Rabada", "Prasidh Krishna", "Washington Sundar", "Ishant Sharma", "Sai Kishore", "Umesh Yadav", "Kane Williamson", "Kartik Tyagi", "Shahrukh Khan", "Shubman Gill", "Wriddhiman Saha", "Sai Sudharsan", "Rashid Khan", "Rahul Tewatia", "Jason Holder", "Allah Ghazanfar", "Murugan Ashwin", "Shivam Mavi", "Sarfaraz Khan", "Sakib Hussain", "Akeal Hosein"];   // names for the Go-to players button (elite and legendary players are always included)
let mkHist = false, drOpen = false, mkForm = '', mystAt = {};
const mkSkip = new Set();
const myTrades = () => (S.trades || []).filter((x) => x.status === 'pending' && (x.to === me || x.to_id === me));
const alertCount = () => myInbox() + (S.market || []).filter((x) => x.team_id !== me && !mkSkip.has(x.team_id + x.id)).length;
const mktBtn = (id) => (['auction', 'finished'].includes(S.phase) ? `<button class="xbtn mkt ${(S.market || []).some((x) => x.team_id === me && x.id === id) ? 'on' : ''}" data-act="mkt" data-id="${id}">${(S.market || []).some((x) => x.team_id === me && x.id === id) ? 'In trade market ✓' : 'Send to trade market'}</button>` : '');
const tradeLine = (x) => `<div class="fd" style="--c:${x.ac}"><i></i><span><b>${esc(x.a)}</b> traded ${x.a_gives.length ? esc(x.a_gives.join(', ')) : 'no player'} to <b>${esc(x.b)}</b>${x.b_gives.length ? ' for ' + esc(x.b_gives.join(', ')) : ''}${x.cash ? ` (${x.cash > 0 ? esc(x.a) + ' paid ' : esc(x.b) + ' paid '}${money(Math.abs(x.cash))})` : ''}</span></div>`;
function drawMarket() {
  let d = document.getElementById('market');
  if (!d) { d = document.createElement('aside'); d.id = 'market'; document.body.appendChild(d); }
  const open = drOpen && S && ['auction', 'finished'].includes(S.phase);
  d.className = open ? 'open' : '';
  if (!open) return;
  if (d.contains(document.activeElement) && document.activeElement.id === 'mk_cash') return;   // do not wipe what is being typed
  const mine = (S.market || []).filter((x) => x.team_id === me), others = (S.market || []).filter((x) => x.team_id !== me);
  const squad = (T(me) || {}).squad || [];
  const picked = new Set([...d.querySelectorAll('input[type=checkbox]:checked')].map((x) => +x.value));
  const row = (x) => { const k = x.team_id + x.id, off = mkSkip.has(k), t = T(x.team_id);
    return `<div class="mkrow ${off ? 'off' : ''}"><div><b>${esc(x.player.name)}</b><small>${esc(t ? t.team_name : '')} · ${x.player.type}</small></div><div><button class="btn sm pri" data-act="moffer" data-key="${k}" ${off ? 'disabled' : ''}>Send offer</button> <button class="btn sm" data-act="mskip" data-key="${k}" ${off ? 'disabled' : ''}>Not interested</button></div></div>`
      + (mkForm === k && !off ? `<div class="mkform">${squad.map((p) => { const id = p.id ?? p.player?.id, n = p.name ?? p.player?.name; return `<label><input type="checkbox" value="${id}" ${picked.has(id) ? 'checked' : ''}> ${esc(n)}</label>`; }).join('')}<label>Cash (₹ Cr) <input type="number" id="mk_cash" min="0" step="0.25" value="0"></label><button class="btn sm pri" data-act="msend" data-to="${x.team_id}" data-id="${x.id}">Send</button></div>` : ''); };
  const log = (S.trade_log || []).slice().reverse();
  const head = `<div class="mkrow"><h2>${mkHist ? 'Trading history' : 'Trade alerts'}</h2><button class="btn sm" data-act="drawer">✕ Close</button></div><button class="btn sm" style="margin-top:10px" data-act="mkhist">${mkHist ? '← Back to trade alerts' : `🕘 Trading history (${log.length})`}</button>`;
  if (mkHist) { d.innerHTML = head + `<div class="panel">${log.length ? `<div class="log">${log.map(tradeLine).join('')}</div>` : '<p class="sub">No trades have been completed yet.</p>'}</div>`; return; }
  d.innerHTML = head
    + `<div class="panel"><h2>Offers for you (${myInbox()})</h2>${myInbox() ? '<button class="btn sm pri" data-act="tgo">View, accept or counter</button>' : '<p class="sub">No new offers.</p>'}</div>`
    + `<div class="panel"><h2>In the trade market (${mine.length + others.length})</h2>${mine.map((x) => `<div class="mkrow"><div><b>${esc(x.player.name)}</b><small>Your player</small></div><button class="btn sm" data-act="mkt" data-id="${x.id}">Withdraw</button></div>`).join('')}${others.map(row).join('') || (mine.length ? '' : '<p class="sub">No players are listed yet.</p>')}</div>`;
}
// ---------- mystery player ----------
function mysteryHTML(steps) {
  const m = S.myst, c = S.current, key = `${S.code}:${m ? m.player.id : 'x'}`;
  const hands = (holder) => `<div class="myhands">${S.teams.filter((t) => !t.removed && (!m || t.id !== m.owner)).map((t) => `<div class="${t.id === holder ? 'hi' : ''}" style="--c:${t.color || 'var(--acc)'}"><i></i><span>${esc(t.team_name)}${m && m.offers[t.id] ? `<small>${money(m.offers[t.id])}</small>` : m && m.passed.includes(t.id) ? '<small>Pass</small>' : ''}</span></div>`).join('')}</div>`;
  const inc = S.settings.increments;
  if (!m) return `<div class="lot myst"><div class="myh">Mystery Player</div><div class="mycard"><div class="mywrap">?</div></div>
    <div class="myamt"><small>${c.holder_id ? 'Highest bid' : 'Opening price'}</small>${money(c.holder_id ? c.bid : S.settings.base_price)}</div>${hands(c.holder_id)}
    <div class="mybtns">${(c.holder_id ? inc : [0]).map((v) => `<button class="btn pri" data-act="bid" data-inc="${v || inc[0]}" ${c.holder_id === me ? 'disabled' : ''}>${v ? '+' + money(v) : 'Bid'}</button>`).join('')}<button class="btn" data-act="pass" ${c.holder_id === me ? 'disabled' : ''}>Not interested</button></div><p class="sub">${Math.ceil(c.remaining)} seconds</p></div>`;
  mystAt[key] ||= performance.now();
  const age = (performance.now() - mystAt[key]) / 1000, p = m.player, own = m.owner === me, o = T(m.owner);
  const b = (d, l, v = 0, pri = '') => `<button class="btn ${pri}" data-act="myst" data-do="${d}" data-inc="${v}">${l}</button>`;
  let btns = '';
  if (m.stage === 'decide') btns = own ? b('keep', 'Keep', 0, 'pri') + b('discard', 'Discard') + b('resell', 'Resell') : `<p class="sub">${esc(o.team_name)} is deciding</p>`;
  if (m.stage === 'resale') btns = own || m.passed.includes(me) ? '<p class="sub">Resale bidding is open</p>' : (m.holder ? inc.map((v) => b('bid', '+' + money(v), v, 'pri')).join('') : b('bid', 'Bid ' + money(S.settings.base_price), 0, 'pri')) + b('pass', 'Pass');
  if (m.stage === 'offer') btns = own ? b('sell', `Sell · ${m.bid >= m.price ? 'profit ' + money(m.bid - m.price) : 'loss ' + money(m.price - m.bid)}`, 0, 'pri') + b('hold', 'Keep player') : `<p class="sub">${esc(o.team_name)} is deciding whether to sell</p>`;
  const value = Math.round(p.rating || 0);
  return `<div class="lot myst ${m.stage === 'decide' ? 'open' : 'sale'}" style="--age:${-age}s"><div class="myh">${m.stage === 'decide' ? 'Revealed' : 'Resale'}</div>
    <div class="mycard"><div class="mywrap">?</div><div class="myface">${p.photo ? `<img src="${esc(p.photo)}" alt="">` : ''}<b>${esc(p.name)}</b></div></div>
    <div class="myclues"><span>${p.overseas ? 'Overseas' : 'Indian'}</span><span>${p.type}</span>${value ? `<span>Rating ${value}</span>` : ''}</div>
    <p class="myverdict">${esc(o.team_name)} paid ${money(m.price)}${value ? ` · ${value >= 80 ? 'A steal?' : value >= 65 ? 'A fair buy' : 'A gamble'}` : ''}</p>
    ${m.stage === 'decide' ? '' : `<div class="myamt"><small>${m.holder ? 'Highest resale bid · ' + esc((T(m.holder) || {}).team_name || '') : 'Resale starts at'}</small>${money(m.holder ? m.bid : S.settings.base_price)}</div>${hands(m.holder)}`}
    <div class="mybtns">${btns}</div><p class="sub">${Math.ceil(m.remaining)} seconds</p></div>`;
}

function selectionHTML(host) {
  if (!selDraft) { selDraft = new Set(S.my_selection); wishDraft = new Set(S.my_wish); }
  const mine = T(me) || {}, closed = S.pool_size > 0, q = (val('q', '') || '').toLowerCase();
  const inTeam = (p) => selTeam === 'all' || (selTeam === 'other' ? !p.team : p.team === selTeam);
  const teamCodes = Object.keys(FR).filter((k) => S.players.some((p) => p.team === k));
  const teamOpts = `<option value="all" ${selTeam === 'all' ? 'selected' : ''}>All teams (${S.players.length} players)</option>` + teamCodes.map((k) => `<option value="${k}" ${selTeam === k ? 'selected' : ''}>${esc(FR[k].name)} (${S.players.filter((p) => p.team === k).length})</option>`).join('') + `<option value="other" ${selTeam === 'other' ? 'selected' : ''}>Other players, no IPL 2024 or 2025 match (${S.players.filter((p) => !p.team).length})</option>`;
  const leg = S.players.filter(isLegend), eli = S.players.filter(isEliteOnly), lAll = leg.length > 0 && leg.every((p) => selDraft.has(p.id)), eAll = eli.length > 0 && eli.every((p) => selDraft.has(p.id));
  const teamList = S.players.filter(inTeam), teamPicked = teamList.filter((p) => selDraft.has(p.id)).length;
  const inGrp = (p) => selGrp === 'all' || (selGrp === 'legend' && isLegend(p)) || (selGrp === 'elite' && isEliteOnly(p)) || (selGrp === 'star' && (isLegend(p) || isEliteOnly(p)));
  const list = S.players.filter((p) => inTeam(p) && inGrp(p) && (selTab === 'All' || (selTab === 'Wishlist' ? wishDraft.has(p.id) : p.type === selTab)) && p.name.toLowerCase().includes(q));
  const cnt = (t) => (t === 'Wishlist' ? wishDraft.size : S.players.filter((p) => selDraft.has(p.id) && (t === 'All' || p.type === t)).length);
  const tabs = ['All', ...POOLS, 'Wishlist'].map((t) => `<button class="tab ${selTab === t ? 'on' : ''}" data-act="tab" data-t="${t}">${t === 'Wishlist' ? '★ ' : ''}${t} ${cnt(t)}</button>`).join('');
  const shown = selShowAll || list.length <= 80 ? list : list.slice(0, 60);
  const cards = shown.map((p) => `<div class="pc ${selDraft.has(p.id) ? 'on' : ''} ${wishDraft.has(p.id) ? 'wished' : ''}" data-act="pick" data-id="${p.id}"><span class="n">${isLegend(p) ? '👑 ' : isEliteOnly(p) ? '★ ' : ''}${esc(p.name)}${tags(p)}</span><span class="t">${p.team && selTeam === 'all' ? `<b class="tm">${p.team}</b> ` : ''}${p.season === 2024 ? '<b class="tm old">2024</b> ' : ''}${p.legacy ? '<b class="tm old">till ' + p.season + '</b> ' : ''}${p.type}${p.bat ? ', ' + (p.bat === 'L' ? 'left' : 'right') + '-hand bat' : ''}${p.bowl ? ', ' + BOWL[p.bowl].toLowerCase() : ''}</span><button class="star" data-act="wish" data-id="${p.id}" title="${wishDraft.has(p.id) ? 'Remove from wishlist' : 'Add to wishlist'}" aria-label="Wishlist">${wishDraft.has(p.id) ? '★' : '☆'}</button></div>`).join('') || '<p class="sub">No player matches your search.</p>';
  const timed = S.settings.selection_window > 0, short = Math.max(0, S.minimum - S.total);
  const clock = timed ? `<span><b id="selt">${Math.ceil(S.selection_remaining)}</b>s left</span>` : '<span>No timer</span>';
  const bar = `<div class="selhud"><div><span class="${short ? 'short' : ''}">Auction total <b>${S.total} / ${S.minimum}</b> minimum</span>${clock}</div><div><span>Your picks <b>${cnt('All')}</b></span>${POOLS.map((p) => `<span>${p}s <b>${cnt(p)}</b></span>`).join('')}</div></div>`;
  const who = `<div class="teamlist">${S.teams.filter((t) => !t.removed).map((t) => `<div class="member ${t.connected ? '' : 'off'}">${badge(t)}<div><b>${esc(t.team_name)}</b>${t.is_host ? ' 👑' : ''}<small>${t.ready ? 'Ready' : 'Picking'}, ${t.picked} picked</small></div>${rmBtn(t)}</div>`).join('')}</div>`;
  const start = host ? `<button class="btn pri fit" data-act="startauc" ${short || (!timed && S.teams.some((t) => !t.removed && !t.ready)) ? 'disabled' : ''}>Start the auction</button>` : '';
  if (mine.ready) return bar + `<div class="panel"><h2>Waiting room</h2><p class="sub">${short ? `${short} more players are needed. Edit your picks to add some.` : timed ? 'The auction starts when the timer ends, or sooner if everyone is ready and the host starts it.' : 'The host can start once everyone is ready.'}</p>${who}<div class="row" style="margin-top:18px"><button class="btn fit" data-act="ready" data-on="0">Edit my picks</button>${host ? `<button class="btn pri fit" data-act="startauc" ${short || S.teams.some((t) => !t.removed && !t.ready) ? 'disabled' : ''}>Start the auction</button>` : ''}</div></div>`;
  return bar + (window.extraSelHTML ? extraSelHTML(host) : '') + `<div class="panel">${who}</div><div class="panel"><h2>Choose the players you want in the auction</h2>
    <p class="sub" style="margin-bottom:12px">Everyone picks. A player chosen by two teams counts once. Tap the star to wishlist a player. ${closed ? `<b style="color:var(--tx)">${S.pool_size} players will go under the hammer.</b>` : `<span id="savedmsg">${selSaved ? 'Your picks are saved.' : 'Saving…'}</span>`}</p>
    ${closed ? '' : `<div class="tabs">${tabs}</div><div class="row selbar"><label class="f">Team squad<select id="selteam">${teamOpts}</select></label><label class="f">Search players<input type="text" id="q" placeholder="Type a name" autocomplete="off" value="${esc(val('q', ''))}"></label><button class="btn fit elite" data-act="goto">⭐ Go-to players</button><button class="btn fit elite" data-act="legend" title="Players who have their own sold animation">👑 ${lAll ? 'Remove' : 'Add'} legendary players (${leg.length})</button><button class="btn fit elite" data-act="elite" title="Players who have a card photo">★ ${eAll ? 'Remove' : 'Add'} elite players (${eli.length})</button>${selTeam !== 'all' ? `<button class="btn fit" data-act="teamall">${teamPicked === teamList.length ? 'Clear this team' : `Select all ${teamList.length}`}</button><span class="sub">${teamPicked} of ${teamList.length} picked</span>` : ''}</div><div class="tabs grp">${[['all', 'All players'], ['legend', `👑 Legendary (${leg.length})`], ['elite', `★ Elite (${eli.length})`], ['star', 'Legendary + Elite']].map(([g, t]) => `<button class="tab ${selGrp === g ? 'on' : ''}" data-act="grp" data-g="${g}">${t}</button>`).join('')}</div><div class="plist">${cards}</div>${shown.length < list.length ? `<div class="row"><button class="btn fit" data-act="showall">Show all ${list.length} players</button><span class="sub">Showing ${shown.length}. Pick a team above or search to narrow the list.</span></div>` : ''}`}
    <div class="row" style="margin-top:18px">${host ? '<button class="btn fit" data-act="backlobby">← Back to waiting room</button>' : ''}<button class="btn pri fit" data-act="ready" data-on="1">I’m ready</button></div></div>`;
}

function bidState() {
  const c = S.current, t = T(me), s = S.settings;
  if (!c || !t) return { ok: false, why: '' };
  if (S.paused) return { ok: false, why: 'Auction is paused.' };
  if (c.holder_id === me) return { ok: false, why: 'You have the highest bid.' };
  if (t.squad.length >= s.squad_size) return { ok: false, why: 'Your squad is full.' };
  if (c.overseas && t.overseas >= s.max_overseas) return { ok: false, why: 'You have reached your overseas limit.' };
  return { ok: true };
}

function auctionHTML(host) {
  const c = S.current, s = S.settings, mine = T(me);
  const purses = S.teams.filter((t) => !t.removed).map((t) => `<div class="pur ${c && c.holder_id === t.id ? 'hi' : ''}" style="--c:${accentOf(t.color)}">${badge(t, 'sm')}<div class="nm"><b>${esc(t.team_name)}${t.bot ? ' 🤖' : ''}</b><span>${t.squad.length} of ${s.squad_size} players${t.late ? ' · joined late' : ''}</span></div><div class="mn" data-key="p:${t.id}" data-roll="${t.purse}">${money(t.purse)}</div>${rmBtn(t)}</div>`).join('');
  const tl = (S.trade_log || []).slice(-8).reverse();
  const tradeAlertsHTML = tl.length ? `<div class="panel"><h2>Trade alerts</h2><div class="log feed">${tl.map(tradeLine).join('')}</div></div>` : '';
  const feedHTML = feed.slice(0, 12).map((e) => `<div class="fd ${e.id > feedSeen ? 'new' : ''}" style="--c:${e.color}"><i></i><span>${e.html}</span></div>`).join('') || '<p class="sub">Bids and sales will show up here as they happen.</p>';
  const wl = S.my_wishlist.length ? `<div class="panel"><h2>My wishlist</h2>${S.my_wishlist.map((w) => {
    const st = w.status === 'live' ? '<b class="wlive">On stage now</b>' : w.status === 'sold' ? (w.team_id === me ? '<b class="wgot">You got him for ' + money(w.price) + '</b>' : 'Sold to ' + esc(w.team) + ' for ' + money(w.price)) : w.status === 'unsold' ? 'Unsold' : 'Still to come';
    return `<div class="wl"><span>★</span><div><b>${esc(w.name)}</b><small>${st}</small></div></div>`; }).join('')}</div>` : '';
  let main = '';
  if (S.myst || (S.step === 'bidding' && c && c.mystery)) main = mysteryHTML(s);
  else if ((S.step === 'bidding' || S.step === 'result') && c) {
    const holder = c.holder_id ? T(c.holder_id) : null;
    const hc = holder ? accentOf(holder.color) : '';
    const r = S.step === 'result' ? S.result : null;
    let bottom;
    if (r) {
      bottom = `<div class="amtrow"><div class="amt"><small>${r.status === 'SOLD' ? 'Sold to ' + esc(r.team) : r.returned ? 'Discarded: back in the pool' : 'No bids'}</small>${r.status === 'SOLD' ? money(r.price) : 'Unsold'}</div></div>`;
    } else {
      const bs = bidState();
      const btns = !c.holder_id
        ? `<button class="bidbtn" data-act="bid" ${!bs.ok || mine.purse < s.base_price ? 'disabled' : ''}><b>${money(s.base_price)}</b><span>Bid the base price</span></button>`
        : s.increments.map((i) => `<button class="bidbtn" data-act="bid" data-inc="${i}" ${!bs.ok || locked() || mine.purse < c.bid + i ? 'disabled' : ''}><b>${money(c.bid + i)}</b><span>${incLabel(i)}</span></button>`).join('');
      const passed = c.not_interested.map((i) => T(i)).filter(Boolean);
      bottom = `<div class="amtrow">${holder ? badge(holder, 'lg') : ''}<div class="amt"><small>${holder ? 'Highest bid from ' + esc(holder.team_name) : 'No bids yet. Base price'}</small><span id="amtv" data-key="bid:${c.id}" data-roll="${holder ? c.bid : s.base_price}">${money(holder ? c.bid : s.base_price)}</span></div></div>
        <div class="bids">${btns}</div>
        <div class="cbid"><label class="f">Custom bid (Cr)<input type="text" inputmode="decimal" autocomplete="off" id="cb_amt" placeholder="e.g. 15" value="${esc(val('cb_amt', ''))}"></label><button class="btn pri fit" data-act="custombid" ${!bs.ok || locked() ? 'disabled' : ''}>Bid this amount</button><span class="sub">Type the total you want to bid, for example 15 for ₹15 Cr. Everyone gets an alert when the jump is big.</span></div>
        <p class="note">${bs.why ? `<b>${bs.why}</b> ` : ''}${passed.length ? 'Not interested: ' + passed.map((t) => esc(t.team_name)).join(', ') + '.' : 'Nobody has passed on this player yet.'}</p>`;
    }
    main = `<div class="lot ${S.step === 'bidding' && !S.paused ? 'live' : ''} ${c.wished ? 'wish' : ''}" id="lot" style="${hc ? `--hc:${hc}` : ''}">${S.paused ? '<span class="paused">Paused</span>' : ''}
      <div class="grid"><div class="pcol">${portrait(c)}${r ? '' : `<button class="btn pass" data-act="pass" ${c.holder_id === me ? 'disabled' : ''}>Not interested</button>`}</div><div style="min-width:0"><div class="meta"><span class="tag type">${c.type}</span>${c.overseas ? '<span class="tag os" style="margin-left:0">Overseas</span>' : ''}${c.wicketkeeper ? '<span class="tag wk" style="margin-left:0">Wicketkeeper</span>' : ''}${c.wished ? '<span class="tag star">★ On your wishlist</span>' : ''}<span class="sub" style="margin-left:4px">${S.queue_left} more to come</span></div>
        <div class="pname" id="pname">${esc(c.name)}</div>${abilities(c)}${bottom}</div>
        ${r ? '' : `<div class="ringwrap"><svg class="ring" viewBox="0 0 120 120"><circle class="rt" cx="60" cy="60" r="52"/><circle class="rp" id="ring" cx="60" cy="60" r="52" stroke-dasharray="326.73" stroke-dashoffset="0" transform="rotate(-90 60 60)"/></svg><div class="rn" id="tm">${Math.ceil(c.remaining)}</div></div>`}</div></div>`;
  } else if (S.step === 'pools_done') {
    main = `<div class="lot"><div class="pname" style="font-size:clamp(40px,6vw,72px)">All pools are done</div>
      <p class="sub" style="margin:6px 0 18px">${S.unsold.length ? `${S.unsold.length} unsold: ${S.unsold.map((p) => esc(p.name)).join(', ')}.` : 'Every player found a team.'}</p>
      ${host ? `<div class="row"><button class="btn pri fit" data-act="reauc" ${S.unsold.length ? '' : 'disabled'}>Re-auction the unsold players</button><button class="btn ${endArm ? 'armed' : 'danger'} fit" data-act="endauc">${endArm ? 'Click again to end' : 'End auction'}</button></div>` : '<p class="sub">Waiting for the host to continue.</p>'}</div>`;
  }
  const ctl = host && S.step === 'bidding' ? `<div style="margin-bottom:12px">${S.paused ? '<button class="btn ok sm" data-act="resume">Resume bidding</button>' : '<button class="btn sm" data-act="pause">Pause bidding</button>'}</div>` : '';
  const pools = `<div class="panel poolbar"><span class="sub">${S.mixed ? 'Mixed order. Players left by type' : 'Pools left'}</span><button class="pchip ${S.mixed ? 'on' : ''}" data-act="nextpool" data-pool="Mix" ${!host || !S.queue_left ? 'disabled' : ''}>Mix<b>${S.queue_left}</b>${S.mixed ? '<em>jumbled</em>' : ''}</button>${s.pool_order.map((p) => `<button class="pchip ${!S.mixed && S.next_pool === p ? 'on' : ''}" data-act="nextpool" data-pool="${p}" ${!host || !S.pools_left[p] ? 'disabled' : ''}>${p}<b>${S.pools_left[p]}</b>${!S.mixed && S.next_pool === p ? '<em>up next</em>' : ''}</button>`).join('')}
    ${host ? '<span class="sub">Tap a type to bring it forward, or Mix to jumble everyone left. The player on stage is not interrupted.</span>' : ''}</div>`;
  return `<div class="panel" style="padding:14px 18px">${settingsSummary()}</div>${pools}
    <div class="stage"><div>${ctl}${S.step === 'bidding' && S.current ? teamBar(S.current, s) : ''}${main}</div><div class="rail"><div class="panel" style="margin-top:0"><h2>Purses</h2>${purses}</div>${wl}<div class="panel"><h2>Live activity</h2><div class="log feed">${feedHTML}</div></div>${tradeAlertsHTML}</div></div>`;
}

// the final squad as a pitch: batting order in rows, then impact player and bench
// plain-text team sheet: easy to read and to paste into another AI or chat
function teamText(t) {
  const by = (id) => t.squad.find((p) => p.id === id), xi = t.xi.map(by).filter(Boolean);
  const kind = (p) => p.type === 'Batsman' ? 'Batter' : p.type;
  const line = (p, n) => `${n ? n + '. ' : '- '}${p.name} (${[kind(p), p.wicketkeeper ? 'WK' : '', p.overseas ? 'Overseas' : '', p.id === t.captain ? 'Captain' : '', p.id === t.keeper ? 'Keeper' : ''].filter(Boolean).join(', ')})`;
  const ib = t.impact ? by(t.impact) : null, iw = t.impact_bowl ? by(t.impact_bowl) : null;
  const bench = t.squad.filter((p) => !t.xi.includes(p.id) && (!ib || p.id !== ib.id) && (!iw || p.id !== iw.id));
  const out = [`${t.team_name} (${t.name})`];
  if (xi.length === 11) {
    out.push('Playing XI in batting order:', ...xi.map((p, i) => line(p, i + 1)), `Overseas in XI: ${xi.filter((p) => p.overseas).length}`);
    out.push(`Impact player if we bat first: ${ib ? line(ib).slice(2) : 'none'}`, `Impact player if we bowl first: ${iw ? line(iw).slice(2) : 'none'}`);
    out.push(`Bench: ${bench.map((p) => p.name).join(', ') || 'none'}`);
  } else out.push('Squad (playing XI not set):', ...t.squad.map((p) => line(p)));
  return out.join('\n');
}
function fieldHTML(t) {
  const by = (id) => t.squad.find((p) => p.id === id), c1 = t.color, c2 = '#ffffff', rows = [[0, 2], [2, 5], [5, 8], [8, 11]], names = ['Openers', 'Top and middle order', 'Lower middle order', 'Tail'];
  const one = (p, n) => `<div class="fp ${p.id === t.captain ? 'cap' : ''}"><i class="fn">${n}</i>${jersey(p, c1, c2, true)}<b>${esc(p.name.split(/\s+/).slice(-1)[0])}</b><small>${p.id === t.captain ? '<em>C</em>' : ''}${p.id === t.keeper ? '<em class="k">WK</em>' : ''}${p.overseas ? '<em class="o">OS</em>' : ''}</small></div>`;
  const xi = t.xi.map(by).filter(Boolean), imp = t.impact ? by(t.impact) : null, bench = t.squad.filter((p) => !t.xi.includes(p.id) && p.id !== t.impact);
  return `<div class="field">${rows.map(([a, b], r) => `<div class="frow" title="${names[r]}">${xi.slice(a, b).map((p, k) => one(p, a + k + 1)).join('')}</div>`).join('')}</div>
    <div class="fside">${imp ? `<div class="fim"><span>⚡ Impact</span>${jersey(imp, c1, c2, true)}<b>${esc(imp.name)}</b></div>` : ''}${bench.length ? `<div class="fbn"><span>Bench</span>${bench.map((p) => `<b>${esc(p.name)}</b>`).join('')}</div>` : ''}</div>`;
}
const rkOpen = new Set();
function rankHTML() {
  if (!S.ranking || !S.ranking.length) return '';
  const TL = { S: 'Elite', A: 'Strong', B: 'Average', C: 'Needs work' };
  const sec = (x, extra, tid, key) => `<div class="sec"><div class="sech"><b>${esc(x.label)}</b><span class="vd v${esc((x.verdict || '').replace(/\W/g, ''))}">${esc(x.verdict)} · ${x.score}</span></div>${extra ? `<small class="sub">${extra}</small>` : ''}
      <p>${esc(x.summary)}</p>
      <button class="btn rmore" data-act="rkmore" data-t="${esc(tid)}" data-k="${esc(key)}">Read more <span class="cnt">${x.pros.length} ${x.pros.length === 1 ? 'pro' : 'pros'}, ${x.cons.length} ${x.cons.length === 1 ? 'con' : 'cons'}</span></button></div>`;
  const rows = S.ranking.map((g) => {
    const t = T(g.team); if (!t) return '';
    const open = rkOpen.has(g.team);
    const imp = (x, label) => x && { label: label + (x.name ? ': ' + x.name : ''), verdict: x.verdict, score: x.score, summary: x.summary, pros: x.pros.length ? x.pros : ['None chosen.'], cons: x.cons };
    const impBat = imp(g.impact, 'Impact if you bat first'), impBowl = imp(g.impact_bowl, 'Impact if you bowl first');
    const bn = g.bench && { label: 'Bench strength', verdict: g.bench.verdict, score: g.bench.score, summary: g.bench.summary, pros: g.bench.pros, cons: g.bench.cons };
    const star = g.star && t.squad.find((p) => p.id === g.star.id);
    const detail = !open ? '' : `<div class="rkd"><p class="rsum">${esc(g.summary)}</p>
      <div class="bars">${g.cats.map((c) => `<div class="bar"><span>${esc(c.label)}</span><i><u style="width:${Math.max(4, Math.min(100, c.score))}%"></u></i><b>${c.score}</b></div>`).join('')}</div>
      ${star && g.star.trump ? `<p class="sub"><b>${esc(star.name)}</b> is the match-winner of this XI (${esc(g.star.as)}). ${esc(g.star.trump)} Risk: ${esc(g.star.spot || 'none noted')}</p>` : ''}
      <div class="secs">${g.cats.map((c) => sec(c, '', g.team, c.key)).join('')}</div>
      ${impBat || impBowl || bn ? `<h3 class="rsub">Outside the XI score</h3><div class="secs">${impBat ? sec(impBat, 'Not counted in the XI score', g.team, 'impact') : ''}${impBowl ? sec(impBowl, 'Not counted in the XI score', g.team, 'impact_bowl') : ''}${bn ? sec(bn, 'Not counted in the XI score', g.team, 'bench') : ''}</div>` : ''}</div>`;
    return `<div class="rk tier${g.tier} ${open ? 'open' : ''}" style="--c:${accentOf(t.color)}"><div class="rkh"><span class="rkn">#${g.rank}</span>${badge(t)}<div class="nm"><b>${esc(t.team_name)}</b><div class="sub">${esc(t.name)} · XI score ${g.score}${g.thin_data ? ' · limited data' : ''}</div></div><div class="tier-b"><b>${g.tier}</b><small>${TL[g.tier]}</small></div>
      <button class="btn sm rkx2" data-act="rkexp" data-t="${esc(g.team)}" aria-expanded="${open}">${open ? 'Collapse' : 'Expand'}</button></div>${detail}</div>`;
  }).join('');
  const cond = S.settings.conditions && S.settings.conditions !== NORMAL ? ` Conditions used: ${esc(S.settings.conditions)}.` : '';
  return `<div class="panel rankp"><h2>Team rankings <span class="pill" style="margin-left:auto">${esc(S.ranking[0] ? (T(S.ranking[0].team) || {}).team_name || '' : '')} wins</span></h2>
    <p class="counter">Teams are ranked by their playing XI. Tap Expand on a team to see why.${cond} Money spent and purse left do not count.</p>
    <details class="h2how"><summary>How player ratings are worked out</summary>
      <p><b>Batters.</b> We use every IPL ball since 2016. In each phase (powerplay, middle overs, death overs) we measure how many runs a batter adds compared with an average IPL batter per 100 balls. Each dismissal costs him runs (about 20 in the powerplay, 16 in the middle, 9 at the death, because an early wicket loses more of the innings). Recent seasons count most: this season fully, last season about 45%, the one before about 20%.</p>
      <p>Then we ask how much that is worth in a match. An opener faces about 21 balls, mostly in the powerplay; a finisher faces about 6, mostly at the death. So a player's value is his rate in each phase times the balls a batter in that slot really faces. A high strike rate over a few balls is worth less than a good rate over a full innings. That total, in runs per match, is placed on a 0 to 100 scale for the role: 50 is an average IPL batter, about 65 a good regular, 75 and above one of the best in that role, 90 and above elite. Finishers face few balls, so they need fewer extra runs to reach the same rating.</p>
      <p><b>Bowlers.</b> The same idea: runs saved per over against an average bowler in each phase, with wickets counted as runs saved, recent seasons first.</p>
      <p><b>Limits.</b> Only IPL form is used. Players with little IPL data are pulled toward average and marked as limited. Open a team, tap Read more on a section, and each player there has a "Why this rating" box with his own numbers.</p></details>
    <button class="btn pri h2open" data-act="h2h">Head to head: compare two teams or play matches</button><div class="rkg">${rows}</div></div>`;
}
function teamsHTML() {
  if (S.phase === 'lobby' || S.phase === 'selection') return '';
  const fin = S.all_saved, done = S.teams.filter((t) => t.saved).length;
  const one = (t, i) => { const p = t.squad.find((x) => x.id === i); return p ? `<li class="${p.id === t.captain ? 'cap' : ''}"><span>${roleIcon(p)} ${esc(p.name)}${tags(p)}${i === t.captain ? ' <em>C</em>' : ''}${i === t.keeper ? ' <em class="k">WK</em>' : ''}</span><span>${money(p.price)}</span></li>` : ''; };
  const cards = S.teams.map((t) => {
    const out = t.xi.length === 11 ? t.squad.filter((p) => !t.xi.includes(p.id)) : t.squad;
    const sav = `<span class="svb ${t.saved ? 'ok' : ''}">${t.saved ? '✓ Saved' : 'Not saved'}</span>`;
    return `<div class="tcard ${t.id === me ? 'me' : ''} ${t.saved ? 'sv' : ''}" style="--c:${accentOf(t.color)}"><header>${badge(t)}<div class="nm"><b>${esc(t.team_name)}</b>${t.is_host ? ' 👑' : ''}<div class="sub">${esc(t.name)}${t.connected ? '' : ', offline'}${t.id === me ? ', you' : ''}</div></div>
    <div class="pr"><span data-key="tp:${t.id}" data-roll="${t.purse}">${money(t.purse)}</span><small>${t.squad.length}/${S.settings.squad_size} players, ${t.overseas}/${S.settings.max_overseas} overseas${t.late ? ', joined late' : ''}</small></div></header>
    <div class="svrow">${t.removed ? '<span class="svb">Removed by host</span>' : sav} ${rmBtn(t)}</div>
    ${t.no_keeper_flag ? '<div class="flag">⚑ No wicketkeeper in this squad</div>' : ''}
    ${t.xi.length === 11 && fin ? `<img class="tcimg" alt="${esc(t.team_name)} team card" src="${cardURL(t)}"><div class="tcbtns"><button class="btn sm" data-act="copyimg" data-t="${esc(t.id)}">Copy image</button><button class="btn sm ghost" data-act="copyteam" data-t="${esc(t.id)}">Copy as text</button></div>` : t.xi.length === 11 ? `<h4 class="xh">Playing XI</h4><ul class="sq">${t.xi.map((i) => one(t, i)).join('')}</ul>${t.impact ? `<h4 class="xh">Impact if you bat first</h4><ul class="sq">${one(t, t.impact)}</ul>` : ''}${t.impact_bowl ? `<h4 class="xh">Impact if you bowl first</h4><ul class="sq">${one(t, t.impact_bowl)}</ul>` : ''}` : ''}
    ${t.xi.length === 11 && fin ? '' : `<h4 class="xh">${t.xi.length === 11 ? 'Bench' : 'Squad'}</h4><ul class="sq">${out.filter((p) => p.id !== t.impact && p.id !== t.impact_bowl).map((p) => `<li><span>${roleIcon(p)} ${esc(p.name)}${tags(p)}</span><span>${money(p.price)}</span></li>`).join('') || '<li><span class="mut">No players</span></li>'}</ul>`}</div>`;
  }).join('');
  const head = fin ? `<div class="finalbar"><b>🏆 All teams are locked in</b><span>Final squads and playing XIs. A new trade unlocks the teams involved until they save again.</span><button class="btn sm" data-act="copyallimg">Copy all as image</button><button class="btn sm ghost" data-act="copyall">Copy all as text</button></div>`
    : S.phase === 'finished' ? `<p class="counter">${done} of ${S.teams.length} teams saved. The final screen appears when everyone has saved.</p>` : '';
  return rankHTML() + `<div class="panel ${fin ? 'final' : ''}"><h2>${fin ? 'Final squads and playing XI' : 'Squads and playing XI'}</h2>${head}<div class="tgrid">${cards}</div></div>`;
}

// ---------- playing XI builder ----------
const ROLE_ORDER = (p) => (p.wicketkeeper ? 0 : { Batsman: 1, 'All-rounder': 2, Spinner: 3, Bowler: 4 }[p.type] ?? 5);
const roleIcon = (p) => (p.wicketkeeper ? '🧤' : p.type === 'Batsman' ? '🏏' : p.type === 'Spinner' ? '🌀' : p.type === 'Bowler' ? '⚡' : '✨');
const sortRole = (a, b) => ROLE_ORDER(a) - ROLE_ORDER(b) || a.name.localeCompare(b.name);

function lineupState(t) {
  const L = lineup, by = (id) => t.squad.find((p) => p.id === id);
  const slots = L.xi.map((i) => (i != null ? by(i) || null : null)), xi = slots.filter(Boolean), imp = L.imp ? by(L.imp) : null, imp2 = L.imp2 ? by(L.imp2) : null;
  const bench = t.squad.filter((p) => !L.xi.includes(p.id) && p.id !== L.imp && p.id !== L.imp2).sort(sortRole);
  const os = xi.filter((p) => p.overseas).length, keepersInXI = xi.filter((p) => p.wicketkeeper);
  const squadHasKeeper = t.squad.some((p) => p.wicketkeeper);
  const wk = L.wk && xi.some((p) => p.id === L.wk) ? L.wk : (keepersInXI.length === 1 ? keepersInXI[0].id : null);
  const cap = L.cap && xi.some((p) => p.id === L.cap) ? L.cap : null;
  const checks = [
    { ok: xi.length === 11, label: `${xi.length} of 11 picked`, hint: xi.length < 11 ? `Pick ${11 - xi.length} more for your XI` : '' },
    { ok: os <= 4, label: `${os} of 4 overseas`, hint: os > 4 ? 'Remove an overseas player: only 4 can play' : '' },
    { ok: !!cap, label: 'Captain', hint: 'Tap the C button on a player to make him captain' },
    { ok: !squadHasKeeper || !!wk, label: 'Wicketkeeper', hint: !wk && keepersInXI.length > 1 ? 'Tap the glove on one of your keepers' : 'Add a wicketkeeper to your XI' },
  ];
  const outOS = (q) => q && q.overseas && !L.xi.includes(q.id), impBad = (outOS(imp) || outOS(imp2)) && os >= 4;
  const valid = checks.every((c) => c.ok) && !impBad;
  const next = checks.find((c) => !c.ok);
  const saved = JSON.stringify([t.xi, t.impact || null, t.impact_bowl || null, t.captain || null, t.keeper || null]);
  const cur = JSON.stringify([xi.map((p) => p.id), imp ? imp.id : null, imp2 ? imp2.id : null, cap, wk]);
  return { slots, xi, imp, imp2, bench, os, wk, cap, checks, valid, impBad, next, dirty: saved !== cur, hasSaved: t.xi.length === 11 };
}

const POS = ['Opener', 'Opener', 'One down', 'Middle order', 'Middle order', 'Middle order', 'Lower order', 'Lower order', 'Tail', 'Tail', 'Tail'];
let qsArm = null, qsT = 0;
const impOf = (st, id) => { const b = st.imp && st.imp.id === id, w = st.imp2 && st.imp2.id === id; return b && w ? 'impact both' : b ? 'impact if bat first' : w ? 'impact if bowl first' : ''; };
function xcard(p, ctx, st, i, which) {
  const pop = p.id === lastMoved ? 'pop' : '', sub = `${esc(roleLabel(p))} · ${money(p.price)}`;
  const tag = (p.overseas ? '<span class="tag os">OS</span>' : '') + (ctx === 'xi' && impOf(st, p.id) ? `<span class="tag im">⚡ ${impOf(st, p.id)}</span>` : '');
  let act = '';
  if (ctx === 'xi') act = `<button class="xbtn mv" data-act="xup" data-id="${p.id}" title="Move up the batting order" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>▲</button><button class="xbtn mv" data-act="xdn" data-id="${p.id}" title="Move down the batting order" aria-label="Move down" ${i === 10 ? 'disabled' : ''}>▼</button>${p.wicketkeeper ? `<button class="xbtn k ${st.wk === p.id ? 'on' : ''}" data-act="xwk" data-id="${p.id}" title="Make wicketkeeper" aria-label="Make wicketkeeper">🧤</button>` : ''}
      <button class="xbtn c ${st.cap === p.id ? 'on' : ''}" data-act="xcap" data-id="${p.id}" title="Make captain" aria-label="Make captain">C</button>
      <button class="xbtn imp ${impOf(st, p.id) ? 'on' : ''}" data-act="ximpc" data-id="${p.id}" title="Also an impact player? Tap to switch: bat first, bowl first, both, none" aria-label="Also an impact player">⚡</button>
      <button class="xbtn" data-act="xrm" data-id="${p.id}" title="Move to bench" aria-label="Move to bench">✕</button>`;
  else if (ctx === 'bench') act = `<button class="xbtn imp wide" data-act="ximp" data-id="${p.id}" title="Impact player if you bat first" aria-label="Impact player if you bat first">⚡ Bat</button><button class="xbtn imp wide" data-act="ximp2" data-id="${p.id}" title="Impact player if you bowl first" aria-label="Impact player if you bowl first">⚡ Bowl</button>`;
  else act = `<button class="xbtn" data-act="ximprm" data-w="${which || 1}" data-id="${p.id}" title="Remove from the impact slot" aria-label="Remove from the impact slot">✕</button>`;
  if (S.phase === 'auction' && S.settings.quick_sell !== false) { const arm = qsArm === p.id, back = Math.floor(p.price / 2); act += `<button class="xbtn qs ${arm ? 'arm wide' : ''}" data-act="qsell" data-id="${p.id}" title="Quick sell: get ${money(back)} back and he returns to the auction" aria-label="Quick sell">${arm ? `Sell for ${money(back)}?` : '💰'}</button>`; }
  return `<div class="xc ${ctx} ${pop}" draggable="true" data-pid="${p.id}" ${ctx === 'bench' ? `data-act="xadd" data-id="${p.id}"` : ''}>
    ${ctx === 'xi' ? `<span class="xn">${i + 1}</span>` : `<span class="xico">${roleIcon(p)}</span>`}
    <div class="xm"><b>${esc(p.name)}${tag}</b><small>${ctx === 'xi' ? `<b class="xpos">${POS[i]}</b> ` + roleIcon(p) + ' ' : ''}${sub}</small></div>
    <div class="xa">${act}${mktBtn(p.id)}</div></div>`;
}

function xiHTML() {
  const t = T(me);
  if (!t || !['auction', 'finished'].includes(S.phase) || !t.squad.length) return '';
  const srvSig = JSON.stringify([t.xi, t.impact, t.impact_bowl || null, t.captain, t.keeper]), inSquad = (i) => t.squad.some((p) => p.id === i);
  const fromServer = () => ({ xi: pad11(t.xi.map((i) => (inSquad(i) ? i : null))), imp: t.impact && inSquad(t.impact) ? t.impact : null, imp2: t.impact_bowl && inSquad(t.impact_bowl) ? t.impact_bowl : null, cap: t.captain || null, wk: t.keeper || null });
  const draftSig = () => JSON.stringify([lineup.xi, lineup.imp, lineup.imp2 || null, lineup.cap, lineup.wk]);
  if (!lineup) {
    let kept = null; try { kept = JSON.parse(localStorage.getItem('iplxi:' + S.code + ':' + me) || 'null'); } catch {}
    lineup = kept && kept.xi ? { xi: pad11(kept.xi.map((i) => (i != null && inSquad(i) ? i : null))), imp: kept.imp && inSquad(kept.imp) ? kept.imp : null, imp2: kept.imp2 && inSquad(kept.imp2) ? kept.imp2 : null, cap: kept.cap, wk: kept.wk } : fromServer();
    xiSig = srvSig; xiBase = JSON.stringify([fromServer().xi, fromServer().imp, fromServer().imp2, fromServer().cap, fromServer().wk]);
  } else if (srvSig !== xiSig) {                    // the server copy changed (you saved, or a trade removed someone)
    const justSaved = xiSaving && t.xi.length === 11, wasClean = draftSig() === xiBase;
    if (justSaved) toast('Playing XI saved.');
    xiSaving = false; xiSig = srvSig;
    if (wasClean || justSaved) lineup = fromServer();
    xiBase = JSON.stringify([fromServer().xi, fromServer().imp, fromServer().imp2, fromServer().cap, fromServer().wk]);
  }
  // buying or losing players never resets your lineup: keep everyone who is still in the squad, new players just join the bench
  lineup.xi = pad11(lineup.xi.map((i) => (i != null && inSquad(i) ? i : null))); if (lineup.imp && !inSquad(lineup.imp)) lineup.imp = null; if (lineup.imp2 && !inSquad(lineup.imp2)) lineup.imp2 = null;
  if (lineup.cap && !lineup.xi.includes(lineup.cap)) lineup.cap = null; if (lineup.wk && !lineup.xi.includes(lineup.wk)) lineup.wk = null;
  try { localStorage.setItem('iplxi:' + S.code + ':' + me, JSON.stringify(lineup)); } catch {}
  const st = lineupState(t);
  const cells = st.slots.map((p, i) => p ? xcard(p, 'xi', st, i) : `<div class="slot pickable ${pickSlot === i ? 'sel' : ''}" data-act="xslot" data-slot="${i}" role="button" tabindex="0"><span class="xn ghost">${i + 1}</span><span><b class="xpos">${POS[i]}</b><br>${pickSlot === i ? 'Now tap a bench player' : 'Empty. Tap, then pick a player'}</span></div>`).join('');
  const chk = st.checks.map((c) => `<span class="chk ${c.ok ? 'ok' : ''}"><i>${c.ok ? '✓' : ''}</i>${c.label}</span>`).join('') +
    `<span class="chk ${st.imp && st.imp2 ? 'ok' : 'opt'}"><i>${st.imp && st.imp2 ? '✓' : ''}</i>Impact: ${st.imp ? 'bat ✓' : 'bat –'} ${st.imp2 ? 'bowl ✓' : 'bowl –'} (optional)</span>`;
  const note = st.impBad ? 'An overseas impact player is allowed only when your XI has 3 or fewer overseas players.' : st.next ? st.next.hint : st.dirty ? 'Looks good. Save to lock it in.' : 'Your team is saved. If you trade, you will need to save again.';
  const bench = st.bench.map((p) => xcard(p, 'bench', st)).join('') || '<p class="sub" style="padding:6px">Everyone is in the XI or the impact slot.</p>';
  return `<div class="panel xb"><h2>My playing XI <span class="pill ${!st.dirty && t.saved ? 'saved' : 'dirty'}" style="margin-left:auto">${st.dirty ? 'Unsaved changes' : t.saved ? 'Team saved ✓' : 'Not saved yet'}</span></h2>
    <div class="xbar">${chk}</div>
    ${t.squad.length < 11 ? `<p class="sub">You need 11 players to set a playing XI. You have ${t.squad.length}. You can still save your team as it is.</p><div class="row"><button class="btn pri fit" data-act="xsaveteam" ${t.saved ? 'disabled' : ''}>${t.saved ? 'Team saved ✓' : 'Save team as it is'}</button></div>` : ''}
    <div class="xlayout">
      <div class="xzone field" data-zone="xi"><div class="zh"><b>Playing XI</b><span class="sub">Tap C for captain, 🧤 for wicketkeeper</span></div>
        <div class="xgrid">${cells}</div></div>
      <div class="xside">
        <div class="xzone imp" data-zone="imp"><div class="zh"><b>⚡ Impact player if you bat first</b><span class="sub">Comes on when you field, usually a bowler. Can also be in the XI</span></div>
          ${st.imp ? xcard(st.imp, 'imp', st) : '<div class="slot">Tap ⚡ Bat on a bench player, or ⚡ on an XI player</div>'}</div>
        <div class="xzone imp" data-zone="imp2"><div class="zh"><b>⚡ Impact player if you bowl first</b><span class="sub">Comes on when you chase, usually a batter. Can also be in the XI</span></div>
          ${st.imp2 ? xcard(st.imp2, 'imp', st, undefined, 2) : '<div class="slot">Tap ⚡ Bowl on a bench player, or ⚡ on an XI player. The same player can be in both.</div>'}</div>
        <div class="xzone bench" data-zone="bench"><div class="zh"><b>Bench</b><span class="sub">${st.bench.length} player${st.bench.length === 1 ? '' : 's'}. Tap to add to the XI</span></div><div class="xgrid one">${bench}</div></div>
      </div>
    </div>
    <div class="row" style="margin-top:18px;align-items:center"><button class="btn pri fit" data-act="xsave" ${st.valid && st.xi.length === 11 ? '' : 'disabled'}>Save team</button>
      <button class="btn fit" data-act="xauto">Suggest a balanced XI</button><button class="btn fit" data-act="xclear" ${lineup.xi.some(Boolean) || lineup.imp || lineup.imp2 ? '' : 'disabled'}>Clear</button>
      <span class="sub" style="flex:1 1 220px">${esc(note)}</span></div></div>`;
}

function lineupMove(pid, to, idx) {
  const t = T(me), p = t.squad.find((x) => x.id === pid); if (!p) return;
  const L = lineup, inXI = L.xi.includes(pid), st = lineupState(t);
  const free = () => { L.xi = L.xi.map((i) => (i === pid ? null : i)); if (L.cap === pid) L.cap = null; if (L.wk === pid) L.wk = null; };   // leaves the XI only; impact tags stay (a player can be both)
  if (to === 'xi') {
    if (inXI) { if (idx == null || L.xi[idx] != null) return; L.xi[L.xi.indexOf(pid)] = null; L.xi[idx] = pid; pickSlot = null; }   // move to an empty batting slot
    else {
      let k = idx != null ? idx : pickSlot; if (k == null || L.xi[k] != null) k = L.xi.indexOf(null);
      if (k < 0) return toast('Your XI is full. Move someone to the bench first.');
      if (p.overseas && st.os >= 4) return toast('Only 4 overseas players can be in the playing XI.');
      free(); L.xi[k] = pid; pickSlot = null;
    }
  } else if (to === 'imp' || to === 'imp2') {
    if (L[to] === pid) { if (inXI) L[to] = null; lastMoved = pid; return render(); }               // tap again on an XI player to take the impact tag off
    if (p.overseas && !inXI && st.os >= 4) return toast('An overseas impact player needs 3 or fewer overseas players in the XI.');
    L[to] = pid;                                                                                     // an XI player stays in the XI; the same player may fill both slots
  } else { if (!inXI) { if (L.imp === pid) L.imp = null; if (L.imp2 === pid) L.imp2 = null; } free(); }   // from the impact slots to the bench clears the tag
  lastMoved = pid; render(); setTimeout(() => { lastMoved = null; }, 600);
}

function lineupSwap(dragged, target) {
  const t = T(me), L = lineup; if (dragged === target || !t.squad.some((p) => p.id === dragged) || !t.squad.some((p) => p.id === target)) return;
  const A = L.xi.indexOf(dragged), B = L.xi.indexOf(target), pd = t.squad.find((p) => p.id === dragged), pt = t.squad.find((p) => p.id === target);
  const osAfter = (inIds) => inIds.map((i) => t.squad.find((p) => p.id === i)).filter((p) => p && p.overseas).length;
  if (A >= 0 && B >= 0) { [L.xi[A], L.xi[B]] = [L.xi[B], L.xi[A]]; }                                   // two XI players trade batting positions
  else if (A < 0 && B >= 0) {                                                                           // bench or impact player takes the slot
    const next = L.xi.slice(); next[B] = dragged;
    if (osAfter(next) > 4) return toast('Only 4 overseas players can be in the playing XI.');
    L.xi = next; if (L.imp === dragged) L.imp = target; if (L.imp2 === dragged) L.imp2 = target;                                                 // an impact player swaps places with the XI player
    if (L.cap === target) L.cap = null; if (L.wk === target) L.wk = null;
  } else if (A >= 0 && B < 0) {                                                                         // XI player swaps with a bench player
    const next = L.xi.slice(); next[A] = target;
    if (osAfter(next) > 4) return toast('Only 4 overseas players can be in the playing XI.');
    L.xi = next; if (L.cap === dragged) L.cap = null; if (L.wk === dragged) L.wk = null;
  } else return;
  lastMoved = dragged; render(); setTimeout(() => { lastMoved = null; }, 600);
}
function lineupShift(pid, d) {
  const L = lineup, i = L.xi.indexOf(pid), j = i + d; if (i < 0 || j < 0 || j > 10) return;
  [L.xi[i], L.xi[j]] = [L.xi[j], L.xi[i]]; lastMoved = pid; render(); setTimeout(() => { lastMoved = null; }, 600);
}
function suggestXI(t) {
  // A balanced XI: 5 batters (one a keeper), 2 or 3 all-rounders, 4 bowlers with a spinner if the squad has one; best rated first, at most 4 overseas.
  // Then the batting order follows how each player really bats: openers first, finishers late, bowlers last.
  const rt = (p) => (p.rt != null ? p.rt : 40 + Math.min(20, p.price / 150)), sq = t.squad.slice().sort((a, b) => rt(b) - rt(a) || b.price - a.price);
  const kind = (p) => (p.type === 'All-rounder' ? 'ar' : p.type === 'Spinner' ? 'spin' : p.type === 'Bowler' ? 'pace' : 'bat');
  const pick = [], has = (p) => pick.includes(p), os = () => pick.filter((x) => x.overseas).length;
  const add = (p) => { if (p && !has(p) && pick.length < 11 && !(p.overseas && os() >= 4)) { pick.push(p); return true; } return false; };
  const take = (n, f) => { let c = 0; for (const p of sq) { if (c >= n || pick.length >= 11) break; if (!has(p) && f(p) && add(p)) c++; } };
  const nAR = sq.filter((p) => kind(p) === 'ar').length >= 3 && sq.filter((p) => kind(p) === 'pace' || kind(p) === 'spin').length >= 4 ? 3 : 2;
  take(1, (p) => p.wicketkeeper && kind(p) === 'bat');                       // the keeper
  take(1, (p) => p.wicketkeeper);                                            // (or a keeper who is an all-rounder)
  take(5 - pick.filter((p) => kind(p) === 'bat').length, (p) => kind(p) === 'bat');
  take(nAR, (p) => kind(p) === 'ar');
  take(1, (p) => kind(p) === 'spin');
  take(4 - pick.filter((p) => kind(p) === 'pace' || kind(p) === 'spin').length, (p) => kind(p) === 'pace' || kind(p) === 'spin');
  take(11, () => true);                                                      // anything left: the best remaining players
  // batting order
  const key = (p) => { const k = kind(p), base = p.pos != null ? p.pos : (k === 'bat' ? (p.wicketkeeper ? 4.5 : 3.5) : k === 'ar' ? 6.5 : k === 'spin' ? 9.5 : 10.5);
    return k === 'bat' ? Math.min(base, 7.5) : k === 'ar' ? Math.max(4.5, Math.min(base, 8)) : Math.max(8.5, base); };
  const order = pick.slice().sort((a, b) => key(a) - key(b) || rt(b) - rt(a));
  const rest = sq.filter((p) => !has(p)), osIn = os(), okOs = (p) => !p.overseas || osIn <= 3;
  const impBat = rest.find((p) => kind(p) === 'bat' && okOs(p)) || rest.find(okOs) || null, impBowl = rest.find((p) => (kind(p) === 'pace' || kind(p) === 'spin') && okOs(p)) || rest.find((p) => kind(p) === 'ar' && okOs(p)) || impBat;
  const keepers = pick.filter((p) => p.wicketkeeper).sort((a, b) => rt(b) - rt(a));
  lineup = { xi: pad11(order.map((p) => p.id)), imp: impBowl ? impBowl.id : null, imp2: impBat ? impBat.id : null, cap: (pick.slice().sort((a, b) => rt(b) - rt(a) || b.price - a.price)[0] || {}).id || null, wk: keepers.length ? keepers[0].id : null };
}

function tradeHTML() {
  if (!['auction', 'finished'].includes(S.phase)) return '';
  const mine = T(me), others = S.teams.filter((t) => t.id !== me);
  if (!mine || !others.length) return '';
  const cashTxt = (t) => (t.cash > 0 ? `${esc(t.from_team)} adds ${money(t.cash)}` : t.cash < 0 ? `${esc(t.to_team)} adds ${money(-t.cash)}` : 'no cash');
  const names = (arr) => arr.map((p) => esc(p.name)).join(', ') || 'nobody';
  const list = S.trades.slice().reverse().map((t) => {
    const incoming = t.to === me, act = t.status === 'pending' ? (incoming
      ? `<button class="btn ok sm" data-act="tacc" data-id="${t.id}">Accept</button><button class="btn sm" data-act="tcnt" data-id="${t.id}">Counter</button><button class="btn danger sm" data-act="trej" data-id="${t.id}">Reject</button>`
      : t.from === me ? `<button class="btn danger sm" data-act="tcan" data-id="${t.id}">Cancel offer</button>` : '') : '';
    const log = t.log && t.log.length ? `<div class="tlog">${t.log.map((m) => `<p class="${m.from === me ? 'mine' : ''}"><b>${m.from === me ? 'You' : esc(m.team)}:</b> ${esc(m.text)}</p>`).join('')}</div>` : '';
    const reply = t.status === 'pending' && incoming ? `<input type="text" class="rmsg" id="r_${t.id}" maxlength="200" placeholder="Reply message (optional), sent with Accept, Reject or Counter" autocomplete="off" value="${esc(val('r_' + t.id, ''))}">` : '';
    return `<div class="trade ${t.status === 'pending' && incoming ? 'inc' : ''}"><span class="st ${t.status}">${t.status}</span><span><b>${esc(t.from_team)}</b> gives ${names(t.give)} and gets ${names(t.get)} from <b>${esc(t.to_team)}</b>. Cash: ${cashTxt(t)}.</span><span style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">${act}</span>${log}${reply}</div>`;
  }).join('') || '<p class="sub">No trades yet.</p>';
  const to = T(val('t_to', others[0].id)) || others[0];
  const chips = (arr, set, act) => arr.map((p) => `<span class="chip ${set.has(p.id) ? 'on' : ''}" data-act="${act}" data-id="${p.id}">${esc(p.name)}${tags(p)}</span>`).join('') || '<span class="sub">No players yet</span>';
  const cnt = counterOf ? S.trades.find((x) => x.id === counterOf && x.status === 'pending') : null;
  if (counterOf && !cnt) counterOf = null;
  const dir = val('t_dir', 'pay');
  return `<div class="panel" id="tradepanel"><h2>Trades <span class="pill" style="margin-left:auto">Open during the auction and after it</span></h2>${list}
    <h3 class="tnew">${cnt ? `Counter offer to ${esc(cnt.from_team)}` : 'New offer'}</h3>
    <p class="counter">Pick players both ways, add cash if you like, and send it. The other team can accept, reject or counter. Nothing moves until someone accepts.</p>
    <div class="row"><label class="f">Trade with<select id="t_to" ${cnt ? 'disabled' : ''}>${others.map((t) => `<option value="${t.id}" ${t.id === to.id ? 'selected' : ''}>${esc(t.team_name)}</option>`).join('')}</select></label></div>
    <p class="sub" style="margin:14px 0 8px">You give</p><div class="chips">${chips(mine.squad, tdraft.give, 'tg')}</div>
    <p class="sub" style="margin:14px 0 8px">You get from ${esc(to.team_name)}</p><div class="chips">${chips(to.squad, tdraft.get, 'tw')}</div>
    <label class="f" style="margin-top:14px">Message to ${esc((cnt ? T(cnt.from) : to).team_name)} (optional)<input type="text" id="t_msg" maxlength="200" placeholder="e.g. Hardik suits your side more than mine. Fair deal?" autocomplete="off" value="${esc(val('t_msg', ''))}"></label>
    <div class="row" style="margin-top:16px;align-items:flex-end"><label class="f fit">Cash<select id="t_dir"><option value="pay" ${dir === 'pay' ? 'selected' : ''}>I pay</option><option value="recv" ${dir === 'recv' ? 'selected' : ''}>I receive</option></select></label>
      <label class="f fit">Amount in Cr<input type="number" min="0" step="0.25" id="t_cash" value="${esc(val('t_cash', '0'))}"></label>
      <button class="btn pri fit" data-act="${cnt ? 'tsendcnt' : 'propose'}">${cnt ? 'Send counter offer' : 'Send trade offer'}</button>${cnt ? '<button class="btn fit" data-act="tcntx">Cancel counter</button>' : ''}</div></div>`;
}
const tradeCash = () => Math.round((+el$('t_cash').value || 0) * 100) * (el$('t_dir').value === 'recv' ? -1 : 1);
const myInbox = () => (S && S.trades ? S.trades.filter((t) => t.status === 'pending' && t.to === me).length : 0);

// ---------- live timer ring (updated without re-render) ----------
function tickTimers() {
  if (!S) return;
  const c = S.current;
  if (S.step === 'bidding' && c) {
    const rem = S.paused ? c.remaining : Math.max(0, c.remaining - (Date.now() - lastRecv) / 1000);
    const tm = document.getElementById('tm'), ring = document.getElementById('ring'), lot = document.getElementById('lot');
    if (tm) tm.textContent = Math.ceil(rem);
    if (ring) ring.style.strokeDashoffset = 326.73 * (1 - Math.min(1, rem / S.settings.bid_timer));
    if (lot) lot.classList.toggle('low', rem <= 5 && !S.paused);
    document.body.classList.toggle('hot', rem <= 5 && !S.paused);
  } else document.body.classList.remove('hot');
  const st = document.getElementById('selt');
  if (st && S.phase === 'selection') st.textContent = Math.max(0, Math.ceil(S.selection_remaining - (Date.now() - lastRecv) / 1000));
}
setInterval(tickTimers, 200);

// ---------- live activity feed (built from state changes) ----------
function pushFeed(color, html) { feed.unshift({ id: ++feedSeq, color, html }); if (feed.length > 40) feed.pop(); }
let qSeen = null, tSeen = null;
function trackNotices() {                        // toasts for quick sells and trade messages from other teams
  if (!S) return;
  const ql = S.quick_log || [], top = ql.length ? ql[ql.length - 1].seq : 0;
  if (qSeen === null) qSeen = top;
  else for (const q of ql) if (q.seq > qSeen) { qSeen = q.seq; if (q.team_id !== me) { const t = T(q.team_id); pushFeed(t ? accentOf(t.color) : '#8b90a0', `<b>${esc(q.team)}</b> quick-sold <b>${esc(q.player)}</b>, he is back in the auction`); toast(`${q.team} quick-sold ${q.player}. He returns to the auction.`); } }
  const cur = {}; for (const t of S.trades || []) cur[t.id] = t.status + '|' + (t.log ? t.log.length : 0);
  if (tSeen !== null) for (const t of S.trades || []) {
    const was = tSeen[t.id], now2 = cur[t.id], last = t.log && t.log.length ? t.log[t.log.length - 1] : null, said = last && last.from !== me ? ` "${last.text}"` : '';
    if (was === now2) continue;
    if (was === undefined && t.status === 'pending' && t.to === me) toast(`New trade offer from ${t.from_team}.${said}`);
    else if (was !== undefined && t.from === me && t.status !== 'pending') toast(`${t.to_team} ${t.status} your trade.${said}`);
  }
  tSeen = cur;
}
function trackFeed() {
  if (!S || S.phase !== 'auction') return;
  const c = S.current, nm = (t) => `<b>${esc(t.team_name)}</b>`;
  if (!feedInit) {
    feedInit = true;
    S.sold_log.slice(-8).forEach((x) => { const t = T(x.team_id); pushFeed(t ? accentOf(t.color) : '#8b90a0', `<b>${esc(x.player.name)}</b> sold to ${esc(x.team)} for ${money(x.price)}`); });
    if (c && S.step === 'bidding') pushFeed('#8b90a0', `<b>${esc(c.name)}</b> is up for bidding`);
    fPrev.cur = c ? c.id : null; fPrev.holder = c ? c.holder_id : null; fPrev.bid = c ? c.bid : 0; fPrev.ni = c ? c.not_interested.length : 0;
    return;
  }
  if (c && S.step === 'bidding') {
    if (c.id !== fPrev.cur) { pushFeed('#8b90a0', `<b>${esc(c.name)}</b> is up for bidding`); fPrev.cur = c.id; fPrev.holder = c.holder_id; fPrev.bid = c.bid; fPrev.ni = c.not_interested.length; }
    else {
      if (c.holder_id && (c.holder_id !== fPrev.holder || c.bid !== fPrev.bid) && T(c.holder_id)) { const t = T(c.holder_id); pushFeed(accentOf(t.color), `${nm(t)} bid ${money(c.bid)}`); if (window.kohli) window.kohli.bid(c.bid); fPrev.holder = c.holder_id; fPrev.bid = c.bid; }
      if (c.not_interested.length > fPrev.ni) { const who = c.not_interested.map((i) => T(i)).filter(Boolean).pop(); if (who) pushFeed('#8b90a0', `${nm(who)} passed`); }
      fPrev.ni = c.not_interested.length;
    }
  }
  if (S.step === 'result' && S.result && !S.result.returned) {
    const key = [S.result.player.id, S.result.status, S.sold_log.length, S.unsold.length].join(':');
    if (key !== fPrev.res) {
      fPrev.res = key; const r = S.result, t = r.team_id ? T(r.team_id) : null;
      pushFeed(t ? accentOf(t.color) : '#ef6a5e', r.status === 'SOLD' ? `<b>${esc(r.player.name)}</b> sold to ${esc(r.team)} for ${money(r.price)}` : `<b>${esc(r.player.name)}</b> went unsold`);
    }
  }
}

// ---------- numbers that roll instead of jump ----------
const rollRaf = {};
function rollAll() {
  document.querySelectorAll('[data-roll]').forEach((el) => {
    const k = el.dataset.key, to = +el.dataset.roll, from = prevVals[k];
    prevVals[k] = to;
    if (from === undefined || from === to || reduce()) return;
    cancelAnimationFrame(rollRaf[k]);
    const t0 = performance.now(), d = 700;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - p, 3);
      el.textContent = money(Math.round(from + (to - from) * e));
      if (p < 1) rollRaf[k] = requestAnimationFrame(step);
    };
    rollRaf[k] = requestAnimationFrame(step);
  });
}

// ---------- wishlist alert ----------
function chime() {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const ac = audio, t = ac.currentTime;
    [523, 659, 784, 1047].forEach((f, k) => { const o = ac.createOscillator(), g = ac.createGain(), at = t + k * 0.09; o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.2, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + .5); o.connect(g).connect(master(ac)); o.start(at); o.stop(at + .55); });
  } catch {}
}
function showWishFx(c) {
  const w = $('#wishfx'), t = T(me), can = t && t.squad.length < S.settings.squad_size && t.purse >= S.settings.base_price && !(c.overseas && t.overseas >= S.settings.max_overseas);
  w.innerHTML = `<div class="wf-star">★<i></i><i></i><i></i><i></i><i></i><i></i></div><div class="wf-t"><small>On your wishlist</small><b>${esc(c.name)}</b><span>is up for bidding right now</span></div>
    ${can ? `<button class="btn pri" data-act="bid">Bid ${money(S.settings.base_price)}</button>` : ''}<button class="iconbtn wf-x" data-act="wishx" aria-label="Dismiss">✕</button>`;
  w.classList.remove('on'); void w.offsetWidth; w.classList.add('on');
  clearTimeout(showWishFx.t); showWishFx.t = setTimeout(() => w.classList.remove('on'), 7000);
  chime();
}
const hideWishFx = () => $('#wishfx').classList.remove('on');

// ---------- ambient floodlights + drifting dust ----------
const fxBusy = () => { const f = document.getElementById('fx'); return !!(f && f.classList.contains('lgon')); };   // the dust stays still while a legend animation plays
function startDust() {
  return;   // the drifting dust is switched off: it cost a lot of drawing time for no gameplay value
  const cv = $('#dust'); if (!cv || reduce()) return;
  const x = cv.getContext('2d'); let W = 0, H = 0, col = '124,140,255';
  const P = Array.from({ length: Math.min(46, (navigator.hardwareConcurrency || 4) <= 4 ? 18 : 30) }, () => ({ x: Math.random(), y: Math.random(), r: .6 + Math.random() * 1.8, v: .015 + Math.random() * .05, ph: Math.random() * 6.28, a: .12 + Math.random() * .28 }));
  const size = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
  size(); addEventListener('resize', size);
  setInterval(() => { const a = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim(); if (/^#/.test(a)) { const n = parseInt(a.slice(1), 16); col = [n >> 16, (n >> 8) & 255, n & 255].join(','); } }, 1500);
  let last = performance.now();
  (function loop(now) {
    requestAnimationFrame(loop);
    if (now - last < 33) return;
    if (fxBusy()) return;                       // about 30 frames a second is plenty for drifting dust
    const dt = Math.min(80, now - last) / 1000; last = now;
    if (!document.hidden) {
      x.clearRect(0, 0, W, H);
      const hot = document.body.classList.contains('hot'), live = document.body.classList.contains('live');
      for (const p of P) {
        p.y -= p.v * dt * (hot ? 3 : live ? 1.6 : 1); p.x += Math.sin(now / 3000 + p.ph) * .00012; if (p.y < -.02) { p.y = 1.02; p.x = Math.random(); }
        const tw = .55 + .45 * Math.sin(now / 900 + p.ph);
        x.fillStyle = `rgba(${hot ? '239,106,94' : col},${(p.a * tw).toFixed(3)})`; x.beginPath(); x.arc(p.x * W, p.y * H, p.r, 0, 6.283); x.fill();
      }
    }
  })(last);
}

// ---------- motion: lot reveal, price bump, gavel ----------
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function motion() {
  const c = S.current;
  if (c && S.step === 'bidding') {
    if (lastCur !== c.id) {
      lastCur = c.id; lastBid = c.bid; if (c.big_bid) lastBigId = c.big_bid.id;
      if (c.wished) showWishFx(c); else hideWishFx();
      const n = document.getElementById('pname'), pc = document.getElementById('pcard'), ab = document.querySelector('#lot .abil');
      if (!reduce()) {
        if (pc) pc.animate([{ transform: 'perspective(900px) rotateY(-95deg)', opacity: 0 }, { transform: 'perspective(900px) rotateY(8deg)', opacity: 1, offset: .7 }, { transform: 'perspective(900px) rotateY(0)', opacity: 1 }], { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)' });
        if (n) n.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 160, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
        if (ab) ab.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: 330, easing: 'ease-out', fill: 'backwards' });
      }
    } else if (lastBid !== c.bid) {
      lastBid = c.bid;
      if (c.big_bid && c.big_bid.id !== lastBigId && T(c.big_bid.team)) { lastBigId = c.big_bid.id; showBigBid(c.big_bid); hideWishFx(); }
      else if (c.holder_id && T(c.holder_id)) { showBidFx(T(c.holder_id), c.bid); hideWishFx(); }
      const a = document.getElementById('amtv');
      if (a && !reduce()) { a.parentElement.classList.remove('bump'); void a.offsetWidth; a.parentElement.classList.add('bump'); }
    }
  }
  if (S.step === 'result' && S.result) {
    const key = [S.result.player.id, S.result.status, S.sold_log.length, S.unsold.length].join(':');
    if (key !== lastFx) { lastFx = key; fireHammer(S.result); hideWishFx(); }
  }
}

function showBigBid(bb) {
  const t = T(bb.team), el = $('#bigfx'), col = accentOf(t.color), lock = Math.max(1, bb.lock_remaining || 3);
  bigLockUntil = Date.now() + lock * 1000; clearTimeout(bigT); bigT = setTimeout(() => { bigLockUntil = 0; if (S) render(); }, lock * 1000 + 50);
  el.style.setProperty('--bc', col); el.style.setProperty('--bink', ink(col)); el.style.setProperty('--lock', lock + 's');
  el.innerHTML = `<canvas id="rain"></canvas><div class="bb"><div class="bbt">${badge(t, 'lg')}<span>${t.id === me ? 'You made a big bid' : esc(t.team_name) + ' made a big bid'}</span></div>
    <div class="bbk">NEW BID</div><div class="bba">${money(bb.to)}</div>
    <div class="bbd">was ${money(bb.from)}<i>→</i>now ${money(bb.to)}<em>+${money(bb.to - bb.from)}</em></div></div>
    <div class="bbw"><span>Price jumped. Check before you bid.</span><u></u></div>`;
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(showBigBid.t); showBigBid.t = setTimeout(() => { el.classList.remove('go'); el.innerHTML = ''; }, lock * 1000 + 600);
  render(); coins(); thud(false);
  if (!reduce()) moneyRain($('#rain'), lock * 1000 + 400);
}
function moneyRain(cv, ms) {
  if (!cv) return;
  const x = cv.getContext('2d'), W = cv.width = innerWidth, H = cv.height = innerHeight, N = innerWidth < 700 ? 28 : 46;
  const P = Array.from({ length: N }, (_, i) => ({ x: Math.random() * W, y: -Math.random() * H * .8 - 30, v: 260 + Math.random() * 330, rot: Math.random() * 6.28, vr: (Math.random() - .5) * 6,
    note: i % 3 !== 0, s: 0.8 + Math.random() * 0.7, sw: Math.random() * 6.28 }));
  const t0 = performance.now(); let last = t0;
  (function frame(now) {
    const dt = Math.min(50, now - last) / 1000; last = now; x.clearRect(0, 0, W, H);
    for (const p of P) {
      p.y += p.v * dt; p.rot += p.vr * dt; p.sw += dt * 3; const px = p.x + Math.sin(p.sw) * 22;
      x.save(); x.translate(px, p.y); x.rotate(p.rot);
      if (p.note) {
        const w = 56 * p.s, h = 28 * p.s; x.fillStyle = '#3f9d57'; x.fillRect(-w / 2, -h / 2, w, h); x.strokeStyle = '#b8f0c2'; x.lineWidth = 2; x.strokeRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
        x.fillStyle = '#d7ffe0'; x.font = `800 ${14 * p.s}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('₹', 0, 1);
      } else { const r = 14 * p.s; x.fillStyle = '#f2c14e'; x.beginPath(); x.ellipse(0, 0, r, r * Math.abs(Math.cos(p.sw)) + 2, 0, 0, 6.283); x.fill(); x.strokeStyle = '#fff3b0'; x.lineWidth = 2; x.stroke(); }
      x.restore();
    }
    if (now - t0 < ms && document.getElementById('rain') === cv) requestAnimationFrame(frame); else x.clearRect(0, 0, W, H);
  })(t0);
}
function coins() {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const ac = audio, t = ac.currentTime;
    for (let k = 0; k < 9; k++) { const o = ac.createOscillator(), g = ac.createGain(), at = t + 0.05 + k * 0.11 + Math.random() * 0.04;
      o.type = 'square'; o.frequency.setValueAtTime(1800 + Math.random() * 900, at); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.07, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + .16);
      o.connect(g).connect(master(ac)); o.start(at); o.stop(at + .18); }
  } catch {}
}
function showBidFx(t, amt) {
  const b = $('#bidfx'), col = accentOf(t.color);
  b.style.setProperty('--bc', col); b.style.setProperty('--bink', ink(col));
  b.innerHTML = `${badge(t)}<div><b>${esc(t.team_name)}</b><span>${t.id === me ? 'You bid' : 'bids'} ${money(amt)}</span></div>`;
  b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
  clearTimeout(showBidFx.t); showBidFx.t = setTimeout(() => b.classList.remove('go'), 1900);
  const lot = document.getElementById('lot');
  if (lot && !reduce()) lot.animate([{ boxShadow: `0 0 0 0 ${col}` }, { boxShadow: `0 0 0 22px transparent` }], { duration: 720, easing: 'ease-out' });
  blip(t);
}
function blip(t) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const ac = audio, now = ac.currentTime, f = 520 + (S.teams.indexOf(t) % 6) * 70, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * 1.5, now + .09);
    g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.22, now + .015); g.gain.exponentialRampToValueAtTime(.0001, now + .2);
    o.connect(g).connect(master(ac)); o.start(now); o.stop(now + .22);
  } catch {}
}

const GAVEL = `<svg viewBox="0 0 400 300" aria-hidden="true"><defs>
<linearGradient id="gw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6a56a"/><stop offset="1" stop-color="#8d6234"/></linearGradient>
<linearGradient id="gh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7a5128"/><stop offset=".45" stop-color="#e0b077"/><stop offset="1" stop-color="#7a5128"/></linearGradient></defs>
<ellipse cx="155" cy="288" rx="125" ry="8" fill="rgba(0,0,0,.5)"/><rect x="60" y="255" width="190" height="28" rx="9" fill="url(#gw)"/>
<g class="fx-hammer"><rect x="150" y="207" width="190" height="16" rx="8" fill="url(#gw)"/><rect x="118" y="172" width="46" height="83" rx="9" fill="url(#gh)"/>
<rect x="114" y="186" width="54" height="9" rx="3" fill="#5a3a1a"/><rect x="114" y="232" width="54" height="9" rx="3" fill="#5a3a1a"/></g></svg>`;

function thud(sold) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const ac = audio, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(sold ? 180 : 120, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.22);
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32); o.connect(g).connect(master(ac)); o.start(t); o.stop(t + 0.34);
    const b = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.05), ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ac.createBufferSource(), g2 = ac.createGain(); g2.gain.value = 0.45; s.buffer = b; s.connect(g2).connect(master(ac)); s.start(t);
    if (sold) [659, 880].forEach((f, k) => { const q = ac.createOscillator(), h = ac.createGain(), at = t + 0.14 + k * 0.1; q.type = 'triangle'; q.frequency.value = f;
      h.gain.setValueAtTime(0.0001, at); h.gain.exponentialRampToValueAtTime(0.22, at + 0.02); h.gain.exponentialRampToValueAtTime(0.0001, at + 0.35); q.connect(h).connect(master(ac)); q.start(at); q.stop(at + 0.4); });
  } catch {}
}

const SOLD_PIC = { 'Suresh Raina': '/epic/suresh-raina.jpg' };
function fireHammer(r) {
  const sold = r.status === 'SOLD', t = sold ? T(r.team_id) : null, col = t ? accentOf(t.color) : '#9aa0b4', fx = $('#fx');
  clearTimeout(fireHammer.a); clearTimeout(fireHammer.b); clearTimeout(fireHammer.c); clearTimeout(fireHammer.d);
  // elite players get their own sold animation (public/legends.js); it slims itself down on slow computers
  const L = sold && window.LEGENDS && window.LEGENDS[r.player.name];
  if (L && window.fireLegend && !document.hidden) { try { window.fireLegend(r, t, L); return; } catch (e) { console.warn('legend animation failed', e); } }
  fx.className = sold ? '' : 'unsold';
  const parts = [...Array(12)].map((_, i) => { const a = (i / 12) * Math.PI * 2, d = 90 + (i % 3) * 40; return `<i class="fx-p" style="--dx:${Math.round(Math.cos(a) * d)}px;--dy:${Math.round(Math.sin(a) * d - 40)}px;--rot:${i * 47}deg;background:${i % 2 ? col : '#fff'};animation-delay:.77s"></i>`; }).join('');
  fx.innerHTML = `<div class="fx-stage" style="--fc:${col}"><div class="fx-g"><svg viewBox="0 0 480 260" aria-hidden="true"><rect x="96" y="236" width="150" height="20" rx="5" fill="#3a2a1c"/><rect x="96" y="232" width="150" height="8" rx="4" fill="#6b4a2c"/>
      <g class="fx-hammer"><rect x="180" y="208" width="150" height="14" rx="6" fill="#8a5a32"/><rect x="150" y="190" width="44" height="46" rx="7" fill="#c9a06a"/><rect x="150" y="190" width="44" height="10" rx="5" fill="#e6c692"/></g></svg>
      <i class="fx-ring" id="fxring"></i>${parts}</div>
    <div class="fx-stamp"><div class="w">${sold ? 'Sold' : 'Unsold'}</div>${sold && SOLD_PIC[r.player.name] ? `<img class="fx-pic" src="${SOLD_PIC[r.player.name]}" alt="">` : ''}<div class="n">${esc(r.player.name)}</div>
    ${sold && t ? `<div class="p">${badge(t, 'sm')}<span>${esc(r.team)} for ${money(r.price)}</span></div>` : ''}</div></div>`;
  fx.classList.add('on');
  fireHammer.a = setTimeout(() => { const g = fx.querySelector('.fx-g'), rg = document.getElementById('fxring'); if (g) g.classList.add('shake'); if (rg) rg.classList.add('go'); thud(sold); }, 770);
  fireHammer.b = setTimeout(() => fx.classList.add('out'), 2900);
  fireHammer.c = setTimeout(() => { fx.className = ''; fx.innerHTML = ''; }, 3300);
}

function copyText(txt) {
  const ok = () => toast('Copied. Paste it anywhere.');
  const fb = () => { const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch { toast('Could not copy. Select the text and copy it.'); } a.remove(); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(ok, fb); else fb();
}

// ---------- evidence: overall profile (2016-26) vs last 3 seasons (2024-26) ----------
const fx1 = (v, d = 1) => (v == null ? '–' : (+v).toFixed(d));
const sgn = (v, d = 0) => (v == null ? '–' : (v >= 0 ? '+' : '') + (+v).toFixed(d));
function evStats(e, w) {
  const b = e.kind === 'bowl';
  const rows = b ? [['Matches bowled', w.mat], ['Overs', Math.round(w.overs)], ['Wickets', w.wkts], ['Economy', fx1(w.econ, 2)], ['Dot balls', w.dot == null ? '–' : Math.round(w.dot * 100) + '%'],
    ['Econ powerplay', fx1(w.pp_econ, 2)], ['Econ middle', fx1(w.mid_econ, 2)], ['Econ death', fx1(w.death_econ, 2)], ['Runs saved / over vs avg', sgn(w.v, 2)]]
    : [['Innings', w.inns], ['Runs', w.runs], ['Strike rate', fx1(w.sr)], ['Average', fx1(w.avg)], ['25+ scores', w.x25 == null ? '–' : Math.round(w.x25 * 100) + '%'],
    ['SR powerplay', fx1(w.pp_sr)], ['SR middle', fx1(w.mid_sr)], ['SR death', fx1(w.death_sr)], ['Runs vs avg / 100 balls', sgn(w.v)]];
  return rows.filter((r) => r[1] != null && r[1] !== '–' || /vs avg/.test(r[0])).map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
}
function evChart(e) {
  const b = e.kind === 'bowl', sc = b ? 3 : 60, H = 64, mid = H / 2, bw = 20, gap = 4, ys = [...Array(11)].map((_, i) => 2016 + i);
  const m = new Map(e.series.map((x) => [x.y, x.v]));
  const bars = ys.map((y, i) => {
    const v = m.get(y), x = i * (bw + gap), recent = y >= 2024, col = recent ? 'var(--accent,#f5c542)' : 'var(--mut)';
    if (v == null) return `<rect x="${x}" y="${mid - 1}" width="${bw}" height="2" fill="var(--line2)"/><text x="${x + bw / 2}" y="${H + 12}" text-anchor="middle">${String(y).slice(2)}</text>`;
    const h = Math.max(2, Math.min(mid - 2, Math.abs(v) / sc * (mid - 2))), up = v >= 0;
    return `<rect x="${x}" y="${up ? mid - h : mid}" width="${bw}" height="${h}" rx="2" fill="${col}" opacity="${up ? 1 : .55}"><title>${y}: ${sgn(v, b ? 2 : 0)}</title></rect><text x="${x + bw / 2}" y="${H + 12}" text-anchor="middle">${String(y).slice(2)}</text>`;
  }).join('');
  return `<svg class="evch" viewBox="0 0 ${11 * (bw + gap)} ${H + 16}" role="img" aria-label="Season by season ${b ? 'runs saved per over' : 'runs above average per 100 balls'}"><line x1="0" x2="${11 * (bw + gap)}" y1="${mid}" y2="${mid}" stroke="var(--line2)"/>${bars}</svg>`;
}
function evHTML(e) {
  const why = (e.why && e.why.length) ? `<details class="evwhy" open><summary>Why this rating</summary><ul>${e.why.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '';
  if (e.limited) return `<div class="evp"><div class="evh"><b>${esc(e.name)}</b></div><p class="evv">${esc(e.text)}</p>${why}</div>`;
  const b = e.kind === 'bowl', unit = b ? 'runs saved per over' : 'runs per 100 balls', ar = { up: '▲', down: '▼', flat: '►' }[e.trend] || '►';
  return `<div class="evp"><div class="evh"><b>${esc(e.name)}</b><span class="evr">${e.rating}</span><span class="evt ${e.trend}">${ar} ${e.trend === 'up' ? 'rising' : e.trend === 'down' ? 'dropping' : 'steady'}</span></div>
    <p class="evv">${esc(e.verdict)}</p>${why}
    <div class="evcols"><div><h5>Overall profile <small>2016–2026</small></h5><div class="evband">${esc(e.overall.band)}</div><table>${evStats(e, e.overall)}</table></div>
    <div><h5>Last 2 years <small>2024–2026</small></h5><div class="evband">${esc(e.recent.band)}</div><table>${evStats(e, e.recent)}</table></div></div>
    <div class="evc"><small>Season by season: ${unit} compared with the league average. Bright bars are 2024–2026.</small>${evChart(e)}</div></div>`;
}

// ---------- team card image: what you see is what you copy ----------
const LI = {}, cardCache = new Map();
function logoImg(src) {
  if (!src) return null;
  if (!LI[src]) { const im = new Image(); LI[src] = im; im.onload = () => { cardCache.clear(); render(); }; im.src = src; }
  return LI[src].complete && LI[src].naturalWidth ? LI[src] : null;
}
const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const CW = 760, FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
function cardLayout(t) {
  const by = (id) => t.squad.find((p) => p.id === id), xi = t.xi.map(by).filter(Boolean);
  const ib = t.impact ? by(t.impact) : null, iw = t.impact_bowl ? by(t.impact_bowl) : null;
  const bench = t.squad.filter((p) => !t.xi.includes(p.id) && (!ib || p.id !== ib.id) && (!iw || p.id !== iw.id));
  return { xi, ib, iw, bench };
}
function roleOf(p) { return p.wicketkeeper ? 'Wicketkeeper' : p.type === 'Batsman' ? 'Batter' : p.type; }
/** Draws one team card at (x,y) on context g; returns its height. dry = measure only. */
function drawCard(g, x, y, t, dry) {
  const { xi, ib, iw, bench } = cardLayout(t), full = xi.length === 11;
  const col = accentOf(t.color), f = FR[t.franchise] || {}, rk = (S.ranking || []).find((r) => r.team === t.id);
  const rows = full ? 11 : t.squad.length, RH = 34;
  const lines = [];
  if (full) { const txt = bench.map((p) => p.name).join(', ') || 'none'; g.font = `500 14px ${FONT}`; let cur = ''; for (const w of txt.split(' ')) { if (g.measureText(cur + ' ' + w).width > CW - 70) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } lines.push(cur); }
  const H = 96 + 30 + rows * RH + (full ? 20 + 2 * 42 + 28 + lines.length * 21 : 0) + 36;
  if (dry) return H;
  g.save(); g.translate(x, y);
  rrect(g, 0, 0, CW, H, 22); g.fillStyle = '#12151d'; g.fill(); g.save(); g.clip();
  const gr = g.createLinearGradient(0, 0, CW, 0); gr.addColorStop(0, col); gr.addColorStop(1, '#12151d'); g.globalAlpha = .9; g.fillStyle = gr; g.fillRect(0, 0, CW, 96); g.globalAlpha = 1;
  const lg = logoImg(f.logo || (t.badge && window.Badge ? Badge.dataURL(t.badge) : ''));
  g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(56, 48, 34, 0, 7); g.fill();
  if (lg) { g.save(); g.beginPath(); g.arc(56, 48, 30, 0, 7); g.clip(); g.drawImage(lg, 26, 18, 60, 60); g.restore(); }
  g.fillStyle = '#fff'; g.font = `800 27px ${FONT}`; g.textBaseline = 'alphabetic'; g.fillText(t.team_name, 106, 46);
  g.font = `500 15px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(`Owner: ${t.name}`, 106, 70);
  if (rk) { g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = `800 30px ${FONT}`; g.fillText(`#${rk.rank} · ${rk.tier}`, CW - 26, 46); g.font = `500 14px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(`XI score ${rk.score}`, CW - 26, 70); g.textAlign = 'left'; }
  let cy = 96 + 24;
  g.fillStyle = '#8b90a0'; g.font = `700 13px ${FONT}`; g.fillText(full ? 'PLAYING XI (BATTING ORDER)' : 'SQUAD (PLAYING XI NOT SET)', 26, cy); cy += 10;
  const list = full ? xi : t.squad;
  list.forEach((p, i) => {
    if (i % 2 === 0) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(14, cy, CW - 28, RH); }
    const mid = cy + RH / 2 + 5;
    g.fillStyle = '#8b90a0'; g.font = `700 14px ${FONT}`; if (full) g.fillText(String(i + 1), 28, mid);
    g.fillStyle = '#ecebe4'; g.font = `600 17px ${FONT}`; g.fillText(p.name, full ? 58 : 28, mid);
    let nx = (full ? 58 : 28) + g.measureText(p.name).width + 10;
    const tag = (txt, c) => { g.font = `700 11px ${FONT}`; const w = g.measureText(txt).width + 12; rrect(g, nx, mid - 14, w, 19, 9); g.fillStyle = c; g.fill(); g.fillStyle = '#0c0e13'; g.fillText(txt, nx + 6, mid); nx += w + 5; };
    if (p.id === t.captain) tag('C', '#f5c542'); if (p.id === t.keeper) tag('WK', '#58d39b'); if (p.overseas) tag('OS', '#8fb8ff');
    g.textAlign = 'right'; g.fillStyle = '#8b90a0'; g.font = `500 14px ${FONT}`; g.fillText(roleOf(p), CW - 28, mid); g.textAlign = 'left';
    cy += RH;
  });
  if (full) {
    g.fillStyle = '#8b90a0'; g.font = `700 13px ${FONT}`; g.fillText(`OVERSEAS IN XI: ${xi.filter((p) => p.overseas).length} OF 4`, 26, cy + 22); cy += 38;
    for (const [lab, p] of [['IMPACT IF WE BAT FIRST', ib], ['IMPACT IF WE BOWL FIRST', iw]]) {
      rrect(g, 14, cy, CW - 28, 36, 10); g.fillStyle = 'rgba(255,255,255,.06)'; g.fill();
      g.fillStyle = '#8b90a0'; g.font = `700 12px ${FONT}`; g.fillText(lab, 28, cy + 23);
      g.fillStyle = '#ecebe4'; g.font = `600 16px ${FONT}`; g.fillText(p ? p.name : 'none', 250, cy + 23);
      if (p) { g.textAlign = 'right'; g.fillStyle = '#8b90a0'; g.font = `500 14px ${FONT}`; g.fillText(roleOf(p), CW - 28, cy + 23); g.textAlign = 'left'; }
      cy += 42;
    }
    cy += 12; g.fillStyle = '#8b90a0'; g.font = `700 13px ${FONT}`; g.fillText('BENCH', 26, cy); cy += 22;
    g.fillStyle = '#c9ccd6'; g.font = `500 14px ${FONT}`; for (const l of lines) { g.fillText(l, 26, cy); cy += 21; }
  }
  g.fillStyle = 'rgba(255,255,255,.3)'; g.font = `700 11px ${FONT}`; g.textAlign = 'right'; g.fillText('BID&BAT', CW - 24, H - 14); g.textAlign = 'left';
  g.restore(); g.restore();
  return H;
}
function teamsCanvas(list) {
  const cols = list.length > 1 ? 2 : 1, GAP = 24, PAD = 24;
  const m = document.createElement('canvas').getContext('2d');
  const hs = list.map((t) => drawCard(m, 0, 0, t, true)), rowsH = [];
  for (let i = 0; i < list.length; i += cols) rowsH.push(Math.max(...hs.slice(i, i + cols)));
  const W = PAD * 2 + cols * CW + (cols - 1) * GAP, H = PAD * 2 + rowsH.reduce((a, b) => a + b, 0) + (rowsH.length - 1) * GAP;
  const sc = 2, cv = document.createElement('canvas'); cv.width = W * sc; cv.height = H * sc;
  const g = cv.getContext('2d'); g.scale(sc, sc); g.fillStyle = '#0c0e13'; g.fillRect(0, 0, W, H);
  let y = PAD;
  rowsH.forEach((rh, r) => { for (let c = 0; c < cols; c++) { const t = list[r * cols + c]; if (t) drawCard(g, PAD + c * (CW + GAP), y, t, false); } y += rh + GAP; });
  return cv;
}
const liveTeams = () => { const r = new Map((S.ranking || []).map((x) => [x.team, x.rank])); return S.teams.filter((t) => !t.removed && t.xi.length === 11).sort((a, b) => (r.get(a.id) || 99) - (r.get(b.id) || 99)); };
function cardURL(t) {
  const key = JSON.stringify([t.id, t.xi, t.impact, t.impact_bowl, t.captain, t.keeper, t.squad.map((p) => p.id), (S.ranking || []).find((r) => r.team === t.id)?.rank, FR[t.franchise] && FR[t.franchise].logo && LI[FR[t.franchise].logo]?.complete]);
  if (!cardCache.has(key)) cardCache.set(key, teamsCanvas([t]).toDataURL('image/png'));
  return cardCache.get(key);
}
function copyImage(list, name) {
  const cv = teamsCanvas(list);
  cv.toBlob(async (blob) => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Image copied. Paste it in your chat.'); }
    catch { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.png'; a.click(); toast('Could not copy an image here, so it was downloaded instead.'); }
  }, 'image/png');
}

// ---------- head to head: compare two teams, or play simulated matches ----------
let H2 = { a: null, b: null, res: null, mode: 'compare', busy: false, anim: 0 };
const h2name = (id) => (T(id) || {}).team_name || '?';
function openH2H() {
  if (!S.ranking || S.ranking.length < 2) return toast('Head to head opens when two or more teams have saved their XI.');
  const rk = S.ranking, top = rk[0].team, mine = rk.find((g) => g.team === me);
  H2 = { a: mine ? mine.team : rk[1].team, b: mine && mine.team === top ? rk[1].team : top, res: null, mode: 'compare', busy: false, anim: 0 };
  closeRk(); closeH2H();
  const d = document.createElement('div'); d.id = 'h2pop'; d.className = 'rkpop';
  d.innerHTML = `<div class="rkbox h2box" role="dialog" aria-modal="true"><button class="rkx" data-act="h2close" aria-label="Close">×</button>
    <h3>Head to head <button class="h2q" data-act="h2why" aria-label="What this measures" aria-expanded="false" title="What this measures">?</button></h3>${h2why()}<p class="sub">Pick two teams. The result uses the same IPL numbers as the rankings, so it can be checked.</p>
    <div class="h2sel"><label>Team A<select id="h2a">${rk.map((g) => `<option value="${esc(g.team)}" ${g.team === H2.a ? 'selected' : ''}>#${g.rank} ${esc(h2name(g.team))}</option>`).join('')}</select></label>
      <span class="h2vs">vs</span><label>Team B<select id="h2b">${rk.map((g) => `<option value="${esc(g.team)}" ${g.team === H2.b ? 'selected' : ''}>#${g.rank} ${esc(h2name(g.team))}</option>`).join('')}</select></label></div>
    <div class="h2btns"><button class="btn" data-act="h2run" data-mode="compare">Compare stats</button><button class="btn pri" data-act="h2run" data-mode="play">Play 1,000 matches</button></div>
    <div id="h2res"></div></div>`;
  d.addEventListener('click', (e) => { if (e.target === d) closeH2H(); });
  document.body.appendChild(d);
}
function h2why() {
  return `<div class="h2why" id="h2why"><h4>What this measures, and what it does not</h4>
    <p><b>What counts</b></p>
    <ul><li>Real IPL ball-by-ball records, mainly 2016 to 2026. Recent seasons count most, long careers still count.</li>
    <li>Batters: runs scored above an average IPL batter, per 100 balls. Getting out costs runs.</li>
    <li>Bowlers: runs saved above an average bowler, per over. Wickets earn runs.</li>
    <li>Powerplay, middle overs and death overs are looked at separately, because a player can be great in one and poor in another.</li>
    <li>Each batter is placed in the order where he usually bats, and each bowler gets the overs he usually bowls.</li>
    <li>Only the playing XI. Impact players are not counted here.</li></ul>
    <p><b>What it does not mean</b></p>
    <ul><li>A better team does not win every match. Cricket has luck: toss, pitch, one big over, one dropped catch. A team shown at 57% still loses 43 of 100.</li>
    <li>Players with little or no IPL data are marked, and the result is less certain when they play.</li>
    <li>Injuries, captaincy, venue and form on the day are not in the numbers.</li>
    <li>The 1,000 matches are a simulation of these numbers. They show how the stats add up, they do not predict a real match.</li></ul>
    <p class="sub">Same two teams always give the same answer, whichever you pick first.</p></div>`;
}
function closeH2H() { const d = document.getElementById('h2pop'); if (d) d.remove(); clearInterval(H2.iv); }
function h2run(mode) {
  const a = document.getElementById('h2a').value, b = document.getElementById('h2b').value;
  if (a === b) return toast('Pick two different teams.');
  H2.a = a; H2.b = b; H2.mode = mode; H2.busy = true; H2.res = null;
  document.getElementById('h2res').innerHTML = '<p class="counter">Working it out…</p>';
  send({ action: 'h2h', a, b, n: 1000 });
}
function h2got(res) {
  if (!document.getElementById('h2pop')) return;
  H2.res = res; H2.busy = false; h2paint();
}
function h2paint() {
  const el = document.getElementById('h2res'), r = H2.res; if (!el || !r) return;
  const A = h2name(r.a), B = h2name(r.b), sim = r.sim;
  const tabs = `<div class="h2tabs"><button class="${H2.mode === 'compare' ? 'on' : ''}" data-act="h2tab" data-mode="compare">Stats</button><button class="${H2.mode === 'play' ? 'on' : ''}" data-act="h2tab" data-mode="play">Matches</button></div>`;
  const fx = (v) => (v > 0 ? '+' : '') + v.toFixed(1);
  const verdict = r.verdict === 'close'
    ? `<b>Too close to call.</b> The model gives ${esc(A)} ${sim.a_win}% and ${esc(B)} ${sim.b_win}%. That gap is smaller than the uncertainty in the data.`
    : `<b>${esc(r.verdict === 'a' ? A : B)} is the stronger side.</b> It wins about ${Math.round(r.verdict === 'a' ? sim.a_win : sim.b_win)} of every 100 matches and is about ${Math.abs(r.margin).toFixed(1)} runs better per match.`;
  const leads = (name, l) => (l.length ? `<li><b>${esc(name)}</b> is ahead in ${l.map((x) => `${esc(x.label.toLowerCase())} (+${x.diff} runs)`).join(', ')}.</li>` : '');
  const nodata = [...r.a_info.no_data, ...r.b_info.no_data];
  const body = H2.mode === 'play' ? h2play(r, A, B) : h2compare(r, A, B, fx);
  const players = (info, name) => `<div class="h2pl"><h5>${esc(name)}: biggest contributors</h5>${info.top.map((p) => `<details><summary><span>${esc(p.name)}</span><b>${fx(p.total)} runs</b></summary><p class="sub">${p.bat ? `Batting adds ${fx(p.bat)} runs per match. ` : ''}${p.bowl ? `Bowling (${p.overs} ${p.overs === 1 ? 'over' : 'overs'}) saves ${fx(p.bowl)} runs per match.` : ''}</p>${p.ev.map(evHTML).join('')}</details>`).join('')}
    ${info.weak.length ? `<h5 class="h2weak">Weakest links</h5>${info.weak.map((p) => `<div class="h2wk"><span>${esc(p.name)}</span><b>${fx(p.total)} runs</b></div>`).join('')}` : ''}</div>`;
  el.innerHTML = `${tabs}<div class="h2v">${verdict}</div><ul class="h2l">${leads(A, r.a_leads)}${leads(B, r.b_leads)}</ul>${body}
    <div class="h2ps">${players(r.a_info, A)}${players(r.b_info, B)}</div>
    ${nodata.length ? `<p class="counter">Limited IPL data for ${esc(nodata.join(', '))}. These players are rated from older research, so the result is less certain.</p>` : ''}
    <p class="h2luck">Remember: a stronger team does not win every match. Luck is always part of cricket. <button class="linkb" data-act="h2why">What does this measure?</button></p>
    <details class="h2how"><summary>How this was worked out</summary><p>Every player is measured against an average IPL player: batters by runs added per 100 balls (wickets cost runs), split by powerplay, middle and death overs; bowlers by runs saved per over in each phase. Recent seasons count most and long records still count, the same as in the rankings. A team's expected score is the league average (${r.base} runs) plus its batting runs minus what the other side's bowling saves. ${r.conditions ? `Pitch used: ${esc(r.conditions)}. ` : ''}Matches are simulated with the normal spread of T20 scores (about 29 runs) plus the uncertainty from players with little data. The same two XIs always give the same result. The XI only is used; impact players are graded in the rankings.</p></details>
    <button class="btn sm ghost" data-act="h2copy">Copy summary</button>`;
  if (H2.mode === 'play') h2anim(r);
}
function h2compare(r, A, B, fx) {
  const mx = Math.max(8, ...r.rows.map((x) => Math.abs(x.diff)));
  return `<table class="h2t"><thead><tr><th></th><th>${esc(A)}</th><th></th><th>${esc(B)}</th></tr></thead><tbody>${r.rows.map((x) => {
    const w = Math.min(100, Math.abs(x.diff) / mx * 100);
    return `<tr class="${x.total ? 'tot' : ''}"><td>${esc(x.label)}<small>${esc(x.unit)}</small></td><td class="${x.diff > 0.4 ? 'win' : ''}">${fx(x.a)}</td>
      <td class="bar2"><i class="${x.diff >= 0 ? 'l' : 'r'}"><u style="width:${w}%"></u></i></td><td class="${x.diff < -0.4 ? 'win' : ''}">${fx(x.b)}</td></tr>`; }).join('')}</tbody></table>
    <p class="counter">Expected score when they play each other: ${esc(A)} ${Math.round(r.expected.a)}, ${esc(B)} ${Math.round(r.expected.b)}. Positive numbers mean runs better than an average side.</p>`;
}
function h2play(r, A, B) {
  const sim = r.sim;
  return `<div class="h2sim"><div class="h2cnt"><span id="h2n">0</span> of ${sim.n} matches played</div>
    <div class="h2bars"><div class="h2tm"><b>${esc(A)}</b><i><u id="h2ba" data-w="${sim.a_win}"></u></i><span id="h2pa">0%</span></div><div class="h2tm"><b>${esc(B)}</b><i><u id="h2bb" data-w="${sim.b_win}"></u></i><span id="h2pb">0%</span></div></div>
    <p class="counter">Average score over ${sim.n} matches: ${esc(A)} ${Math.round(sim.avg_a)}, ${esc(B)} ${Math.round(sim.avg_b)}.</p>
    <h5>First five matches</h5><ul class="h2sm">${sim.samples.map((m, i) => `<li><span>Match ${i + 1}</span><b class="${m.winner === 'a' ? 'win' : ''}">${esc(A)} ${m.a}</b><b class="${m.winner === 'b' ? 'win' : ''}">${esc(B)} ${m.b}</b></li>`).join('')}</ul></div>`;
}
function h2anim(r) {
  clearInterval(H2.iv); const st = performance.now(), sim = r.sim;
  H2.iv = setInterval(() => {
    const k = Math.min(1, (performance.now() - st) / 1800), e = 1 - Math.pow(1 - k, 3);
    const set = (id, v) => { const x = document.getElementById(id); if (x) x.textContent = v; };
    set('h2n', Math.round(sim.n * e)); set('h2pa', (sim.a_win * e).toFixed(1) + '%'); set('h2pb', (sim.b_win * e).toFixed(1) + '%');
    const ba = document.getElementById('h2ba'), bb = document.getElementById('h2bb'); if (ba) ba.style.width = sim.a_win * e + '%'; if (bb) bb.style.width = sim.b_win * e + '%';
    if (k >= 1) clearInterval(H2.iv);
  }, 40);
}
function h2text() {
  const r = H2.res; if (!r) return ''; const A = h2name(r.a), B = h2name(r.b), sim = r.sim;
  const v = r.verdict === 'close' ? 'Too close to call' : `${r.verdict === 'a' ? A : B} is the stronger side`;
  return `BID&BAT head to head\n${A} vs ${B}\n${v}\nWin chance over ${sim.n} simulated matches: ${A} ${sim.a_win}%, ${B} ${sim.b_win}%\nExpected scores: ${A} ${Math.round(r.expected.a)}, ${B} ${Math.round(r.expected.b)}\n\n` + r.rows.map((x) => `${x.label}: ${A} ${x.a}, ${B} ${x.b}`).join('\n') + '\n(runs per match compared with an average side)';
}
// ---------- read more popup for ranking sections ----------
function openRk(tid, key) {
  const g = (S.ranking || []).find((x) => x.team === tid), t = T(tid); if (!g || !t) return;
  const x = key === 'impact' ? g.impact && { ...g.impact, label: 'Impact if you bat first' + (g.impact.name ? ': ' + g.impact.name : '') }
    : key === 'impact_bowl' ? g.impact_bowl && { ...g.impact_bowl, label: 'Impact if you bowl first' + (g.impact_bowl.name ? ': ' + g.impact_bowl.name : '') }
    : key === 'bench' ? g.bench && { label: 'Bench strength', ...g.bench } : g.cats.find((c) => c.key === key);
  if (!x) return;
  closeRk();
  const d = document.createElement('div'); d.id = 'rkpop'; d.className = 'rkpop';
  d.innerHTML = `<div class="rkbox" role="dialog" aria-modal="true"><button class="rkx" data-act="rkclose" aria-label="Close">×</button>
    <div class="sub">${esc(t.team_name)}${['impact', 'impact_bowl', 'bench'].includes(key) ? ' · not counted in the XI score' : ''}</div>
    <h3>${esc(x.label)} <span class="vd v${esc((x.verdict || '').replace(/\W/g, ''))}">${esc(x.verdict)} · ${x.score}</span></h3>
    <p>${esc(x.summary)}</p>
    <h4>Strengths</h4><ul class="pcl">${x.pros.map((l) => `<li class="up">▲ ${esc(l)}</li>`).join('')}</ul>
    <h4>Concerns</h4><ul class="pcl">${x.cons.map((l) => `<li class="dn">▼ ${esc(l)}</li>`).join('')}</ul>
    ${x.ev && x.ev.length ? `<h4 class="evtt">The numbers behind this grade</h4><p class="evnote">Real IPL ball-by-ball data. Recent seasons count most, older seasons count less, and small samples are pulled toward average.</p>${x.ev.map(evHTML).join('')}` : ''}</div>`;
  d.addEventListener('click', (e) => { if (e.target === d) closeRk(); });
  document.body.appendChild(d);
}
const closeRk = () => { const d = document.getElementById('rkpop'); if (d) d.remove(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeRk(); });

// ---------- franchise sold animation: flag, wall breaks, jersey and SOLD ----------
let frRaf = 0;
const EPIC = { 'Virat Kohli': { img: '/epic/virat-kohli.jpg', title: 'The King', sub: '18' } };
function fireFranchise(r, t, epic) {
  const fx = $('#fx'), f = FR[t.franchise] || { c1: t.color, c2: t.color2 || t.color, logo: '', flag: '' }, c1 = f.c1, c2 = f.c2, col = accentOf(t.color);
  const END = epic ? 6000 : 3500;
  cancelAnimationFrame(frRaf); clearTimeout(fireHammer.a); clearTimeout(fireHammer.b); clearTimeout(fireHammer.c);
  const flag = f.flag ? `<div class="frflag img" style="background-image:url(${f.flag})"></div>`
    : `<div class="frflag" style="background:linear-gradient(135deg,${c1},${c2})">${f.logo ? `<img class="frmark" src="${f.logo}" alt="">` : `<b class="frmark">${esc(t.franchise)}</b>`}</div>`;
  fx.className = 'fr';
  fx.innerHTML = `<div class="frx" style="--fc:${col}">${flag}<div class="frsheen"></div><canvas id="frc"></canvas>
    ${epic ? `<div class="frepic"><img src="${epic.img}" alt=""></div><div class="frring"></div><div class="frttl"><small>${esc(epic.sub)}</small>${esc(epic.title)}</div>` : ''}
    <div class="frcard${epic ? ' ep' : ''}">${epic ? '' : `<div class="frj${r.player.photo ? ' ph' : ''}">${r.player.photo ? `<img src="${esc(r.player.photo)}" alt="${esc(r.player.name)}">` : jersey(r.player, c1, c2)}</div>`}
      <div class="frst"><div class="w">Sold</div><div class="n">${esc(r.player.name)}</div>
      <div class="p">${badge(t, 'sm')}<span>${esc(r.team)} for <b id="frprice">${epic ? money(0) : money(r.price)}</b></span></div></div></div></div>`;
  fx.classList.add('on');
  const cv = document.getElementById('frc'), W = innerWidth, H = innerHeight, small = W < 700;
  cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const bw = small ? 110 : 96, bh = small ? 52 : 44, bricks = [], cx = W / 2, cy = H / 2;
  for (let y = 0, row = 0; y < H + bh; y += bh, row++) for (let x = -(row % 2) * bw / 2; x < W; x += bw) {
    const mx = x + bw / 2 - cx, my = y + bh / 2 - cy, d = Math.hypot(mx, my) || 1;
    bricks.push({ x, y, d, vx: mx / d * (5 + Math.random() * 7), vy: my / d * (5 + Math.random() * 7) - 4, vr: (Math.random() - .5) * .35, r: 0, sh: 0.8 + Math.random() * 0.35 });
  }
  const conf = [], sparks = []; const cols = epic ? ['#f5c542', '#ffe38a', '#ffffff', col] : [col, c1, c2, '#ffffff'];
  const BREAK = epic ? 800 : 600, T0 = performance.now();
  const crack = [...Array(9)].map((_, i) => { const a = i / 9 * Math.PI * 2 + Math.random() * .4; const pts = [[cx, cy]]; let x = cx, y = cy; for (let k = 0; k < 7; k++) { x += Math.cos(a + (Math.random() - .5) * .7) * (40 + Math.random() * 60); y += Math.sin(a + (Math.random() - .5) * .7) * (40 + Math.random() * 60); pts.push([x, y]); } return pts; });
  let crashed = false, confetti = false; const burst = {};
  const maxD = Math.hypot(cx, cy);
  function frame(now) {
    const t = now - T0; g.clearRect(0, 0, W, H);
    if (t < BREAK) {
      const shake = t > 300 ? (Math.random() - .5) * 5 : 0; g.save(); g.translate(shake, shake);
      for (const b of bricks) { g.fillStyle = `hsl(${(parseInt(c1.slice(1), 16) % 40) + 10},18%,${(16 * b.sh) | 0}%)`; g.fillRect(b.x + 1, b.y + 1, bw - 2, bh - 2); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(b.x + 1, b.y + 1, bw - 2, 3); }
      const prog = Math.min(1, Math.max(0, (t - 180) / 380)); g.strokeStyle = '#05060a'; g.lineWidth = 3; g.lineCap = 'round';
      for (const pts of crack) { g.beginPath(); const n = Math.max(1, Math.floor(prog * pts.length)); g.moveTo(...pts[0]); for (let i = 1; i < n; i++) g.lineTo(...pts[i]); g.stroke(); }
      g.restore();
    } else {
      if (!crashed) { crashed = true; thud(true); crash(); }
      const k = (t - BREAK) / 16.7; let live = 0;
      for (const b of bricks) {
        const x = b.x + b.vx * k * 2.4, y = b.y + b.vy * k * 2.4 + 0.5 * 0.5 * k * k * 0.5, a = Math.max(0, 1 - (t - BREAK) / 900);
        if (a <= 0) continue; live++;
        g.save(); g.globalAlpha = a; g.translate(x + bw / 2, y + bh / 2); g.rotate(b.vr * k); g.fillStyle = `hsl(${(parseInt(c1.slice(1), 16) % 40) + 10},18%,${(16 * b.sh) | 0}%)`; g.fillRect(-bw / 2, -bh / 2, bw - 2, bh - 2); g.restore();
      }
      if (epic) for (const at of [2300, 3000, 3700, 4400]) { if (t > at && !(burst[at])) { burst[at] = 1; const bx = W * (0.2 + Math.random() * 0.6), by = H * (0.18 + Math.random() * 0.3); for (let i = 0; i < 46; i++) { const an = Math.random() * 6.283, sp = 2 + Math.random() * 5; sparks.push({ x: bx, y: by, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: 1, c: cols[i % 3] }); } thud(true); } }
      if (t > (epic ? 2300 : 1250) && !confetti) { confetti = true; for (let i = 0; i < (small ? 46 : 90); i++) conf.push({ x: Math.random() * W, y: -20 - Math.random() * H * .4, vy: 2 + Math.random() * 3.5, vx: (Math.random() - .5) * 2, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[i % 4], w: 6 + Math.random() * 6 }); }
      for (const q of sparks) { q.x += q.vx; q.y += q.vy; q.vy += 0.07; q.vx *= 0.985; q.life -= 0.013; if (q.life <= 0) continue; g.globalAlpha = q.life; g.fillStyle = q.c; g.beginPath(); g.arc(q.x, q.y, 2.6, 0, 6.283); g.fill(); g.globalAlpha = 1; }
      for (const q of conf) { q.x += q.vx; q.y += q.vy; q.r += q.vr; g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.fillStyle = q.c; g.fillRect(-q.w / 2, -2, q.w, 4); g.restore(); }
    }
    if (t < END) frRaf = requestAnimationFrame(frame);
  }
  frRaf = requestAnimationFrame(frame);
  if (epic) { const pe = document.getElementById('frprice'), st = performance.now() + 2500; const iv = setInterval(() => { const k = Math.min(1, Math.max(0, (performance.now() - st) / 1700)); pe.textContent = money(Math.round(r.price * (1 - Math.pow(1 - k, 3)))); if (k >= 1) clearInterval(iv); }, 40); fireHammer.a = iv; }
  fireHammer.b = setTimeout(() => fx.classList.add('out'), END - 250);
  fireHammer.c = setTimeout(() => { cancelAnimationFrame(frRaf); clearInterval(fireHammer.a); fx.className = ''; fx.innerHTML = ''; }, END + 100);
}
function crash() {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const ac = audio, t = ac.currentTime, b = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.2);
    const s = ac.createBufferSource(), g = ac.createGain(), fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1400; g.gain.value = 0.7; s.buffer = b; s.connect(fl).connect(g).connect(master(ac)); s.start(t);
  } catch {}
}

// ---------- input handling ----------
// keep the volume slider in sync after the top bar is redrawn; play a short blip when released
document.addEventListener('change', (e) => { if (e.target.id === 'vol' && soundOn && volume > 0) thud(false); });
setInterval(() => { const v = document.getElementById('vol'); if (v && document.activeElement !== v && Number(v.value) !== volume) v.value = volume; }, 300);
document.addEventListener('input', (e) => {
  const id = e.target.id; if (!id) return;
  if (id === 'e_color') { entry.color = e.target.value; const b = document.getElementById('tp'); if (b) { b.style.setProperty('--t1', entry.color); setAcc(entry.color); const bd = b.querySelector('.tpitem:last-child .tpbadge'); if (bd) { bd.style.background = entry.color; bd.style.color = ink(entry.color); } } return; }
  if (id === 'cb_amt') { const v = e.target.value.replace(/[^0-9.,]/g, ''); if (v !== e.target.value) e.target.value = v; }
  if (id === 'vol') { volume = Number(e.target.value); store.set('iplvol', volume); if (audio) master(audio); return; }
  draft[id] = e.target.value;
  if (id === 'q') { cache.stage = null; render(); }
});
document.addEventListener('change', (e) => {
  const id = e.target.id; if (!id) return;
  draft[id] = e.target.value;
  if (id === 's_mix') { cache.stage = null; render(); }
  if (id === 's_st') { draft.s_g = ''; cache.stage = null; render(); }
  if (id === 'selteam') { selTeam = e.target.value; selShowAll = false; cache.stage = null; render(); }
  if (id === 't_to') { tdraft.get.clear(); render(); }
  if (id === 'e_color') entry.color = e.target.value;
});
function saveSelectionSoon() {
  selSaved = false; clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { send({ action: 'select_players', ids: [...selDraft], wish: [...wishDraft] }); selSaved = true; const m = $('#savedmsg'); if (m) m.textContent = 'Your picks are saved.'; }, 350);
}
const el$ = (id) => document.getElementById(id);
const toggle = (set, id) => (set.has(id) ? set.delete(id) : set.add(id));
function readSettings() {
  return { purse: Math.round(parseFloat(el$('s_purse').value) * 100), base_price: Math.round(parseFloat(el$('s_base').value) * 100), bid_timer: +el$('s_timer').value,
    increments: el$('s_inc').value.split(',').map((x) => +x.trim()).filter((x) => x > 0), squad_size: +el$('s_sq').value, selection_window: +el$('s_sw').value, surprise: el$('s_sp').value === '1', max_overseas: +el$('s_os').value,
    bots: +el$('s_bots').value, bot_trades: el$('s_bt').value === '1', quick_sell: el$('s_qs').value === '1', late_join: el$('s_lj').value === '1', mix: el$('s_mix').value === '1', pool_order: [0, 1, 2, 3].map((i) => el$('p' + i).value), state: el$('s_st').value, ground: el$('s_g').value, conditions: el$('s_cond').value };
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = +el.dataset.id;
  if (act === 'home' || act === 'a_out') e.preventDefault();
  if (window.extraAct && extraAct(act, el, id)) return;
  switch (act) {
    case 'mode': entry.mode = el.dataset.m; return paintEntry();
    case 'tpprev': return tpStep(-1);
    case 'tpnext': return tpStep(1);
    case 'tpat': { entry.i = +el.dataset.n; return tpApply(); }
    case 'tpgo': {
      const name = (el$('e_name').value || '').trim(), code = (el$('e_code').value || '').trim().toUpperCase(), team = entryTeamName();
      if (!name) return toast('Enter your name.');
      if (entry.mode === 'join' && code.length < 4) return toast('Enter the room code your friend sent.');
      if (!team) return toast('Type a name for your team.');
      return connect({ action: entry.mode === 'create' ? 'create' : 'join', name, team_name: team, code, color: entry.color, badge: entry.fr === '' ? entry.badge || undefined : undefined });
    }
    case 'copylink': {
      const url = inviteUrl(S.code);
      const done = () => toast('Invite link copied. Send it to your friends.');
      if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(url).then(done, () => toast(url)); return; }
      const i = document.querySelector('.invite input'); if (i) { i.select(); try { document.execCommand('copy'); return done(); } catch {} } return toast(url);
    }
    case 'home': {                                       // back to the start screen; your team stays saved so you can rejoin
      if (!S) return;
      if (!confirm('Go to the home screen? Your team stays in the room and you can rejoin from the home screen.')) return;
      wasLeft = true; try { sessionStorage.setItem('iplhome', '1'); } catch {}
      clearTimeout(retryT); if (ws) ws.close();
      if (window.kohli) window.kohli.set(null);
      S = null; me = null; for (const k of ['topr', 'stage', 'teams', 'xi', 'trade']) { cache[k] = null; document.getElementById(k).innerHTML = ''; }
      document.body.classList.remove('live', 'hot'); paintEntry(); $('#entry').hidden = false; window.scrollTo(0, 0); return;
    }
    case 'rejoin': {
      wasLeft = false; try { sessionStorage.removeItem('iplhome'); } catch {} const s = store.get('ipl'); return connect({ action: 'rejoin', code: s.code, token: s.token }); }
    case 'custombid': {
      const cr = parseFloat(String(el$('cb_amt').value).replace(',', '.')); if (!(cr > 0)) return toast('Type an amount in Cr, for example 15.');
      send({ action: 'bid', amount: Math.round(cr * 100) }); draft.cb_amt = ''; el$('cb_amt').value = ''; return;
    }
    case 'sound': soundOn = !soundOn; store.set('iplsound', soundOn); if (soundOn) thud(false); return render();
    case 'savesettings': return send({ action: 'update_settings', settings: readSettings() });
    case 'startsel': send({ action: 'update_settings', settings: readSettings() }); return setTimeout(() => send({ action: 'start_selection' }), 150);
    case 'tab': selTab = el.dataset.t; cache.stage = null; return render();
    case 'pick': if (S.shared) { send({ action: 'pool_edit', add: selDraft.has(id) ? [] : [id], remove: selDraft.has(id) ? [id] : [] }); return; } toggle(selDraft, id); if (!selDraft.has(id)) wishDraft.delete(id); saveSelectionSoon(); cache.stage = null; return render();
    case 'wish': if (wishDraft.has(id)) wishDraft.delete(id); else { wishDraft.add(id); selDraft.add(id); } saveSelectionSoon(); cache.stage = null; return render();
    case 'showall': selShowAll = true; cache.stage = null; return render();
    case 'goto': { S.players.filter((p) => isLegend(p) || isEliteOnly(p) || GO_TO_EXTRA.includes(p.name)).forEach((p) => selDraft.add(p.id)); cache.stage = null; render(); return saveSelectionSoon(); }
    case 'legend': case 'elite': {
      const grp = S.players.filter(el.dataset.act === 'legend' ? isLegend : isEliteOnly), all2 = grp.length > 0 && grp.every((p) => selDraft.has(p.id));
      grp.forEach((p) => { if (all2) { selDraft.delete(p.id); wishDraft.delete(p.id); } else selDraft.add(p.id); });
      selGrp = el.dataset.act; selTeam = 'all'; selTab = 'All';       // show the group below so single players can be ticked or unticked
      saveSelectionSoon(); cache.stage = null; return render();
    }
    case 'grp': selGrp = el.dataset.g; if (selGrp !== 'all') { selTeam = 'all'; selTab = 'All'; } cache.stage = null; return render();
    case 'teamall': {
      const ids = S.players.filter((p) => selTeam === 'other' ? !p.team : p.team === selTeam).map((p) => p.id), all = ids.every((i) => selDraft.has(i));
      ids.forEach((i) => { if (all) { selDraft.delete(i); wishDraft.delete(i); } else selDraft.add(i); });
      saveSelectionSoon(); cache.stage = null; return render();
    }
    case 'wishx': return hideWishFx();
    case 'backlobby': if (selDraft && !S.arena) send({ action: 'select_players', ids: [...selDraft], wish: [...(wishDraft || [])] }); selDraft = null; wishDraft = null; cache.stage = null; return send({ action: 'back_to_lobby' });
    case 'openarena': { selDraft && send({ action: 'select_players', ids: [...selDraft], wish: [...wishDraft] }); return setTimeout(() => send({ action: 'open_arena' }), 200); }
    case 'backpick': selDraft = null; wishDraft = null; cache.stage = null; return send({ action: 'back_to_picking' });
    case 'ready': if (+el.dataset.on && selDraft) send({ action: 'select_players', ids: [...selDraft], wish: [...wishDraft] }); return send({ action: 'ready', on: !!+el.dataset.on });
    case 'startauc': return send({ action: 'start_auction' });
    case 'rkmore': return openRk(el.dataset.t, el.dataset.k);
    case 'h2h': return openH2H();
    case 'h2close': return closeH2H();
    case 'h2why': { const w = document.getElementById('h2why'); if (w) { w.classList.toggle('on'); const q = document.querySelector('.h2q'); if (q) q.setAttribute('aria-expanded', w.classList.contains('on')); if (w.classList.contains('on')) w.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } return; }
    case 'h2run': return h2run(el.dataset.mode);
    case 'h2tab': H2.mode = el.dataset.mode; return h2paint();
    case 'h2copy': return copyText(h2text());
    case 'rkclose': return closeRk();
    case 'rkexp': { const k = el.dataset.t; rkOpen.has(k) ? rkOpen.delete(k) : rkOpen.add(k); cache.teams = null; return render(); }
    case 'copyteam': { const tm = T(el.dataset.t); return tm && copyText(teamText(tm)); }
    case 'copyimg': { const tm = T(el.dataset.t); return tm && copyImage([tm], 'team-' + tm.team_name.replace(/\W+/g, '-')); }
    case 'copyallimg': return copyImage(liveTeams(), 'all-teams');
    case 'copyall': return copyText(S.teams.filter((tm) => !tm.removed).map(teamText).join('\n\n'));
    case 'nextpool': return send({ action: 'next_pool', pool: el.dataset.pool });
    case 'pause': case 'resume': return send({ action: act });
    case 'reauc': return send({ action: 'reauction' });
    case 'endauc':
      if (!endArm) { endArm = true; clearTimeout(endT); endT = setTimeout(() => { endArm = false; if (S) render(); }, 4000); return render(); }
      endArm = false; clearTimeout(endT); return send({ action: 'end_auction' });
    case 'bid': { const tn = Date.now(); if (tn - (lastBidClick || 0) < 300) return; lastBidClick = tn; return send({ action: 'bid', increment: el.dataset.inc ? +el.dataset.inc : null }); }
    case 'pass': return send({ action: 'not_interested' });
    case 'xup': return lineupShift(id, -1);
    case 'xdn': return lineupShift(id, 1);
    case 'xadd': return lineupMove(id, 'xi');
    case 'xslot': pickSlot = pickSlot === +el.dataset.slot ? null : +el.dataset.slot; return render();
    case 'qsell': {
      if (qsArm !== id) { qsArm = id; clearTimeout(qsT); qsT = setTimeout(() => { qsArm = null; if (S) render(); }, 4000); return render(); }
      qsArm = null; clearTimeout(qsT); return send({ action: 'quick_sell', player: id });
    }
    case 'xrm': return lineupMove(id, 'bench');
    case 'ximp': return lineupMove(id, 'imp');
    case 'ximp2': return lineupMove(id, 'imp2');
    case 'ximpc': {                                   // an XI player: none -> bat first -> bowl first -> both -> none
      const b = lineup.imp === id, w = lineup.imp2 === id;
      if (!b && !w) lineup.imp = id; else if (b && !w) { lineup.imp = null; lineup.imp2 = id; } else if (!b && w) lineup.imp = id; else { lineup.imp = null; lineup.imp2 = null; }
      lastMoved = id; return render();
    }
    case 'ximprm': { const w = el.dataset.w === '2' ? 'imp2' : 'imp'; if (lineup[w] === id) lineup[w] = null; lastMoved = null; return render(); }
    case 'xcap': lineup.cap = lineup.cap === id ? null : id; return render();
    case 'xwk': lineup.wk = lineup.wk === id ? null : id; return render();
    case 'xclear': pickSlot = null; lineup = { xi: pad11([]), imp: null, imp2: null, cap: null, wk: null }; return render();
    case 'xauto': suggestXI(T(me)); lastMoved = null; return render();
    case 'xsave': { const st = lineupState(T(me)); xiSaving = true; return send({ action: 'set_xi', xi: st.xi.map((p) => p.id), impact: st.imp ? st.imp.id : null, impact_bowl: st.imp2 ? st.imp2.id : null, captain: st.cap, keeper: st.wk }); }
    case 'tg': toggle(tdraft.give, id); return render();
    case 'tw': toggle(tdraft.get, id); return render();
    case 'propose':
      send({ action: 'propose_trade', to: el$('t_to').value, give: [...tdraft.give], get: [...tdraft.get], cash: tradeCash(), message: el$('t_msg').value });
      tdraft = { give: new Set(), get: new Set() }; draft.t_cash = '0'; draft.t_msg = ''; return setTimeout(render, 50);
    case 'tcnt': {
      const tr = S.trades.find((x) => x.id === id); if (!tr) return;
      counterOf = id; draft.t_to = tr.from; tdraft = { give: new Set(tr.get.map((p) => p.id)), get: new Set(tr.give.map((p) => p.id)) };
      draft.t_dir = tr.cash > 0 ? 'recv' : 'pay'; draft.t_cash = String(Math.abs(tr.cash) / 100); draft.t_msg = val('r_' + id, ''); render();
      const tp = document.getElementById('tradepanel'); return tp && tp.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    case 'tsendcnt':
      send({ action: 'counter_trade', trade_id: counterOf, give: [...tdraft.give], get: [...tdraft.get], cash: tradeCash(), message: el$('t_msg').value });
      counterOf = null; tdraft = { give: new Set(), get: new Set() }; draft.t_cash = '0'; draft.t_dir = 'pay'; draft.t_msg = ''; return setTimeout(render, 50);
    case 'tcntx': counterOf = null; tdraft = { give: new Set(), get: new Set() }; draft.t_cash = '0'; return render();
    case 'rmteam': {
      const tid = el.dataset.tid;
      if (rmArm !== tid) { rmArm = tid; clearTimeout(rmT); rmT = setTimeout(() => { rmArm = null; if (S) render(); }, 4000); cache.stage = null; return render(); }
      rmArm = null; clearTimeout(rmT); cache.stage = null; return send({ action: 'remove_team', team: tid });
    }
    case 'mkhist': mkHist = !mkHist; return drawMarket();
    case 'drawer': drOpen = !drOpen; return drawMarket();
    case 'mkt': return send({ action: 'market', player: +el.dataset.id, on: !(S.market || []).some((x) => x.team_id === me && x.id === +el.dataset.id) });
    case 'mskip': mkSkip.add(el.dataset.key); return drawMarket();
    case 'moffer': mkForm = mkForm === el.dataset.key ? '' : el.dataset.key; return drawMarket();
    case 'msend': { const give = [...document.querySelectorAll('#market input[type=checkbox]:checked')].map((x) => +x.value), cash = Math.round((+el$('mk_cash').value || 0) * 100);
      if (!give.length && !cash) return; send({ action: 'propose_trade', to: el.dataset.to, give, get: [+el.dataset.id], cash, message: '' }); mkForm = ''; return drawMarket(); }
    case 'mresp': return send({ action: 'respond_trade', trade_id: +el.dataset.id, accept: el.dataset.ok === '1' });
    case 'myst': return send({ action: 'myst', do: el.dataset.do, inc: +el.dataset.inc || 0 });
    case 'tgo': { drOpen = false; drawMarket(); const tp = document.getElementById('tradepanel'); return tp && tp.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    case 'xsaveteam': xiSaving = true; return send({ action: 'save_team' });
    case 'tacc': case 'trej': { const rm = document.getElementById('r_' + id); draft['r_' + id] = ''; return send({ action: 'respond_trade', trade_id: id, accept: act === 'tacc', message: rm ? rm.value : '' }); }
    case 'tcan': return send({ action: 'cancel_trade', trade_id: id });
  }
});

fetch('/api/meta').then((r) => r.json()).then((f) => { FR = f; paintEntry(); });
{ let atHome = false; try { atHome = sessionStorage.getItem('iplhome') === '1'; } catch {}
  const sv = store.get('ipl'); if (sv && !atHome && (!inviteCode || inviteCode === sv.code)) connect({ action: 'rejoin', code: sv.code, token: sv.token }); }   // reload keeps you in your room
startDust();

// ---------- drag and drop for the XI builder ----------
let dragId = null;
document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('.xc'); if (!c) return; dragId = +c.dataset.pid; c.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', String(dragId)); e.dataTransfer.effectAllowed = 'move'; } catch {} });
document.addEventListener('dragend', () => { dragId = null; document.querySelectorAll('.dragging,.over').forEach((x) => x.classList.remove('dragging', 'over')); });
document.addEventListener('dragover', (e) => { const z = e.target.closest && e.target.closest('.xzone'); if (!z || dragId == null) return; e.preventDefault(); document.querySelectorAll('.xzone.over').forEach((x) => x !== z && x.classList.remove('over')); z.classList.add('over'); });
document.addEventListener('drop', (e) => {
  const z = e.target.closest && e.target.closest('.xzone'); if (!z || dragId == null) return; e.preventDefault();
  const id = dragId; dragId = null; document.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
  const card = e.target.closest('.xc');
  if (card && +card.dataset.pid !== id && (z.dataset.zone === 'xi' || card.classList.contains('bench') || card.classList.contains('imp'))) return lineupSwap(id, +card.dataset.pid);
  const sl = e.target.closest('[data-slot]');
  if (sl && z.dataset.zone === 'xi') return lineupMove(id, 'xi', +sl.dataset.slot);
  lineupMove(id, z.dataset.zone);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.id === 'cb_amt') { e.preventDefault(); const b = document.querySelector('[data-act="custombid"]'); if (b && !b.disabled) b.click(); }
});

// team picker: arrow keys and swipe
document.addEventListener('keydown', (e) => { if (!document.getElementById('tp') || $('#entry').hidden || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return; if (e.key === 'ArrowRight') tpStep(1); else if (e.key === 'ArrowLeft') tpStep(-1); });
{ let sx = null; document.addEventListener('touchstart', (e) => { sx = e.target.closest && e.target.closest('.tpstage') ? e.touches[0].clientX : null; }, { passive: true });
  document.addEventListener('touchend', (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) tpStep(dx < 0 ? 1 : -1); }, { passive: true }); }
