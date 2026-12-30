/* Accounts, saved palettes, the shared player pool, rating changes by agreement, late-join requests and the badge designer on the start page.
 * Loaded after app.js and uses its globals (S, me, send, toast, esc, T, cache, render, el$, store, entry, draft). */
'use strict';

// ---------- account (username + PIN, kept on the server) ----------
const acct = Object.assign({ token: null, user: null }, store.get('bbacct') || {});
acct.palettes = null; acct.msg = ''; acct.busy = false;
const saveAcct = () => store.set('bbacct', acct.token ? { token: acct.token, user: acct.user } : null);
function api(method, url, body) {
  return fetch(url, { method, headers: { 'content-type': 'application/json', 'x-token': acct.token || '' }, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => ({ code: r.status, ...(await r.json().catch(() => ({ error: 'Bad reply' }))) })).catch(() => ({ code: 0, error: 'Could not reach the server' }));
}
function repaintAll() { cache.stage = null; cache.entry = null; if (S) render(); else paintEntry(); }
async function loadPalettes() {
  if (!acct.token) return; acct.busy = true;
  const r = await api('GET', '/api/palettes'); acct.busy = false;
  if (r.code === 401) { acct.token = null; acct.user = null; saveAcct(); acct.palettes = null; } else if (!r.error) acct.palettes = r.palettes;
  repaintAll();
}
async function acctLogin() {
  const u = (el$('a_user') || {}).value || '', p = (el$('a_pin') || {}).value || '';
  if (!u.trim() || !p) { acct.msg = 'Type a username and a PIN.'; return repaintAll(); }
  const r = await api('POST', '/api/account/login', { username: u, pin: p });
  if (r.error) { acct.msg = r.error; draft.a_pin = ''; return repaintAll(); }
  acct.token = r.token; acct.user = r.user; acct.msg = r.created ? 'Account created. Remember your PIN: it cannot be recovered.' : ''; draft.a_pin = ''; saveAcct();
  send({ action: 'auth', token: acct.token }); toast(r.created ? `Account "${r.user}" created.` : `Welcome back, ${r.user}.`);
  acct.palettes = null; loadPalettes();
}
async function acctLogout() { await api('POST', '/api/account/logout'); acct.token = null; acct.user = null; acct.palettes = null; saveAcct(); pal.open = false; repaintAll(); }
function acctBox() {
  if (acct.user) return `<div class="acct"><span>Signed in as <b>${esc(acct.user)}</b></span><button class="btn sm" data-act="a_out">Log out</button></div>`;
  return `<div class="acct"><div class="acct-t"><b>Saved palettes</b><small>Log in to load and save your player lists. A new username creates your account with the PIN you type.</small></div>
    <div class="acct-f"><input id="a_user" type="text" maxlength="20" placeholder="Username" autocomplete="username" value="${esc(val('a_user', ''))}"><input id="a_pin" type="password" inputmode="numeric" maxlength="8" placeholder="PIN, 4 to 8 digits" autocomplete="current-password" value="${esc(val('a_pin', ''))}"><button class="btn sm pri" data-act="a_in">Log in</button></div>
    ${acct.msg ? `<small class="acct-m">${esc(acct.msg)}</small>` : ''}</div>`;
}

// ---------- palettes, shared pool and rating changes (selection screen) ----------
const pal = { saveOpen: false, sizes: null, ratingQ: '', delDraft: null, delArm: null };
const activeTeams = () => S.teams.filter((t) => !t.removed);
const rName = (id) => { const p = S.players.find((x) => x.id === id); return p ? p.name : '#' + id; };
function paletteList() {
  const n = activeTeams().length;
  if (acct.palettes === null) { if (!acct.busy) loadPalettes(); return '<p class="sub">Loading your palettes…</p>'; }
  if (!acct.palettes.length) return '<p class="sub">You have no palettes yet. Pick players the usual way below, then use "Save my picks as a palette".</p>';
  const list = [...acct.palettes].sort((a, b) => (b.sizes.includes(n) ? 1 : 0) - (a.sizes.includes(n) ? 1 : 0) || a.name.localeCompare(b.name));
  return `<div class="pal-list">${list.map((p) => `<div class="pal-it ${p.sizes.includes(n) ? 'fit' : ''}"><div><b>${esc(p.name)}</b><small>${p.ids.length} players${Object.keys(p.ratings || {}).length ? `, ${Object.keys(p.ratings).length} rating changes` : ''}${p.sizes.length ? ' · for ' + p.sizes.join(', ') + ' players' : ''}${p.sizes.includes(n) ? ' · matches this room' : ''}</small></div>
    <div class="pal-b"><button class="btn sm pri" data-act="p_load" data-pid="${esc(p.id)}">Load</button><button class="btn sm ${pal.delArm === p.id ? 'armed' : ''}" data-act="p_del" data-pid="${esc(p.id)}" title="Delete this palette">${pal.delArm === p.id ? 'Sure?' : '🗑'}</button></div></div>`).join('')}</div>`;
}
function saveForm(loaded) {
  const n = activeTeams().length; if (!pal.sizes) pal.sizes = new Set([n]);
  const sizes = Array.from({ length: 19 }, (_, i) => i + 2);   // 2 to 20
  return `<div class="pal-save"><label class="f">Palette name<input id="p_name" type="text" maxlength="40" placeholder="e.g. Friday gang" value="${esc(val('p_name', loaded ? loaded.name : ''))}" autocomplete="off"></label>
    <div class="f"><span class="lbl">Good for how many players in the room?</span><div class="chips">${sizes.map((s) => `<button type="button" class="chip ${pal.sizes.has(s) ? 'on' : ''}" data-act="p_size" data-n="${s}">${s}</button>`).join('')}</div></div>
    <div class="row">${loaded ? `<button class="btn pri fit" data-act="p_go" data-mode="update">Save changes to "${esc(loaded.name)}"</button>` : ''}<button class="btn ${loaded ? '' : 'pri'} fit" data-act="p_go" data-mode="new">Save as a new palette</button><button class="btn fit" data-act="p_cancel">Cancel</button></div></div>`;
}
function ratingsPanel(host) {
  const R = S.ratings, me_ = me;
  if (!R.open) return host ? `<div class="rt-bar"><button class="btn fit" data-act="r_open" data-on="1">⚖ Adjust ratings (optional)</button><small>Change how good a player is rated, if everyone agrees. Up to 10 points either way.</small></div>` : (Object.keys(R.adj).length ? '' : '');
  const adj = R.adj, q = (pal.ratingQ || '').toLowerCase();
  const rows = R.table.map((r) => { const p = S.players.find((x) => x.id === r.id); return p ? { ...r, p } : null; }).filter(Boolean);
  rows.sort((a, b) => (adj[b.id] ? 1 : 0) - (adj[a.id] ? 1 : 0) || b.base - a.base);
  const shown = rows.filter((r) => !q || r.p.name.toLowerCase().includes(q)).slice(0, 40);
  const open = R.props.filter((p) => p.status === 'vote'), sug = R.props.filter((p) => p.status === 'suggested');
  const nm = (id) => rName(id), sg = (d) => (d > 0 ? '+' : '') + d;
  const vote = (p) => {
    const mine = p.votes[me_], who = activeTeams().map((t) => `<span class="vchip ${p.votes[t.id] === 'yes' ? 'y' : p.votes[t.id] === 'no' ? 'n' : ''}">${esc(t.name)}${p.votes[t.id] === 'yes' ? ' ✓' : p.votes[t.id] === 'no' ? ' ✗' : ' …'}</span>`).join('');
    const base = (R.table.find((x) => x.id === p.player) || {}).base;
    return `<div class="rt-vote"><div><b>${esc(nm(p.player))}</b> ${base != null ? `${base} → <b>${Math.max(20, Math.min(99, base + p.delta))}</b>` : ''} <span class="rt-d ${p.delta > 0 ? 'up' : 'dn'}">${sg(p.delta)}</span><small> proposed by ${esc(p.by_name)}</small></div><div class="vchips">${who}</div>
      ${mine !== 'yes' ? `<div class="row"><button class="btn sm pri" data-act="r_vote" data-seq="${p.seq}" data-yes="1">Agree</button><button class="btn sm" data-act="r_vote" data-seq="${p.seq}" data-yes="0">Disagree</button><input class="rt-in" id="rc_${p.seq}" type="number" min="-10" max="10" step="1" placeholder="my number" value="${esc(val('rc_' + p.seq, ''))}"><button class="btn sm" data-act="r_counter" data-seq="${p.seq}">Suggest this instead</button></div>` : '<small>You agreed. Waiting for the others.</small>'}
      ${host ? `<button class="btn sm danger" data-act="r_drop" data-seq="${p.seq}">Withdraw</button>` : ''}</div>`;
  };
  const sugHTML = sug.map((p) => `<div class="rt-sug"><span><b>${esc(p.by_name)}</b> suggests <b>${esc(nm(p.player))} ${sg(p.delta)}</b></span>${host ? `<button class="btn sm pri" data-act="r_accept" data-seq="${p.seq}">Ask everyone</button><button class="btn sm" data-act="r_drop" data-seq="${p.seq}">Dismiss</button>` : '<small>waiting for the host</small>'}</div>`).join('');
  const done = Object.entries(adj).map(([id, d]) => `<span class="rt-done">${esc(nm(+id))} <b class="${d > 0 ? 'up' : 'dn'}">${sg(d)}</b>${host ? `<button class="x" data-act="r_reset" data-id="${id}" title="Back to the original rating" aria-label="Reset">×</button>` : ''}</span>`).join('') || '<small>No changes agreed yet.</small>';
  return `<div class="panel rt"><h2>Rating changes ${host ? '<button class="btn sm" style="margin-left:auto" data-act="r_open" data-on="0">Close</button>' : ''}</h2>
    <p class="sub">${host ? 'Pick a player, type how many points up or down (up to 10), and everyone is asked. A change only counts when every player agrees. Anyone who disagrees can suggest another number.' : 'The host proposes rating changes and you vote. You can also suggest a number to the host.'} Changes lock when the auction starts.</p>
    <div class="rt-done-box"><b>Agreed:</b> ${done}</div>
    ${open.length ? `<div class="rt-votes">${open.map(vote).join('')}</div>` : ''}${sug.length ? `<div class="rt-sugs"><b>Suggestions</b>${sugHTML}</div>` : ''}
    <label class="f">Find a player<input id="rt_q" type="text" placeholder="Type a name" value="${esc(pal.ratingQ)}" autocomplete="off"></label>
    <div class="rt-tbl">${shown.map((r) => `<div class="rt-row"><span class="rt-n">${esc(r.p.name)}<small>${r.p.type}</small></span><span class="rt-r">${r.base}${adj[r.id] ? ` → <b class="${adj[r.id] > 0 ? 'up' : 'dn'}">${Math.max(20, Math.min(99, r.base + adj[r.id]))}</b>` : ''}</span>
      <span class="rt-a"><input class="rt-in" id="rp_${r.id}" type="number" min="-10" max="10" step="1" placeholder="±" value="${esc(val('rp_' + r.id, ''))}"><button class="btn sm" data-act="r_prop" data-id="${r.id}">${host ? 'Ask everyone' : 'Suggest'}</button></span></div>`).join('') || '<p class="sub">No player matches.</p>'}</div>${rows.length > 40 && !q ? '<small>Showing the top 40. Search to find anyone else.</small>' : ''}</div>`;
}
function savePaletteRow(host) {
  return host && acct.user ? `<div class="row" style="margin-top:12px"><button class="btn fit" data-act="p_open" data-mode="update">Save to this palette</button><button class="btn fit" data-act="p_open" data-mode="new">Save as a new palette</button></div>` : '';
}
function arenaPanel(host) {
  const n = S.shared.ids.length, friends = activeTeams().filter((t) => t.id !== S.host_id), mine = T(me);
  const asks = (S.asks || []).slice().reverse().map((a) => `<div class="ask ${a.status}"><span><b>${esc(a.by)}</b> asks for <b>${esc(a.match || a.text)}</b>${a.match && a.match !== a.text ? ` <small>(typed "${esc(a.text)}")</small>` : ''}</span>
    ${a.status === 'open' ? (host ? `<span class="ask-b">${a.match ? `<button class="btn sm pri" data-act="ask_ok" data-seq="${a.seq}">Add him</button>` : ''}<button class="btn sm" data-act="ask_no" data-seq="${a.seq}">Dismiss</button></span>` : '<small>waiting for the host</small>') : `<small>${a.status === 'added' ? 'added to the auction' : 'not added'}</small>`}</div>`).join('');
  return `<div class="panel pal"><h2>Waiting arena <span class="pill" style="margin-left:auto">${n} players in the auction</span></h2>
    <p class="sub">${host ? 'You have picked the list. Friends can look through it and ask you for more players. When everyone is ready, start the auction.' : 'The host picked the players. Look through the list below. If you want someone who is not there, type his name and the host will see it. Press Ready when you are happy.'}</p>
    <div class="vchips">${friends.map((t) => `<span class="vchip ${t.ready ? 'y' : ''}">${esc(t.name)}${t.ready ? ' ✓ ready' : ' …'}</span>`).join('') || '<small>No friends have joined yet.</small>'}</div>
    ${host ? '' : `<div class="row" style="margin:12px 0 4px"><button class="btn ${mine && mine.ready ? '' : 'pri'} fit" data-act="p_ready" data-on="${mine && mine.ready ? 0 : 1}">${mine && mine.ready ? 'Not ready yet' : "I'm ready"}</button></div>`}
    <div class="rule"></div><b>Requests for players</b>
    ${host ? '' : `<div class="row ask-in"><input id="ask_in" type="text" maxlength="60" placeholder="Name of a player you want" autocomplete="off" value="${esc(val('ask_in', ''))}"><button class="btn fit" data-act="ask_go">Ask the host</button></div>`}
    <div class="asks">${asks || '<small>No requests yet.</small>'}</div>
    ${savePaletteRow(host)}${pal.saveOpen && host ? saveForm(S.shared.palette_id ? { name: S.shared.name } : null) : ''}</div>`;
}
function friendList() {
  const ids = new Set(S.shared.ids), q = (val('q', '') || '').toLowerCase(), all = S.players.filter((p) => ids.has(p.id));
  const cnt = (t) => (t === 'Wishlist' ? S.my_wish.length : all.filter((p) => t === 'All' || p.type === t).length);
  const tabs = ['All', ...POOLS, 'Wishlist'].map((t) => `<button class="tab ${selTab === t ? 'on' : ''}" data-act="tab" data-t="${t}">${t === 'Wishlist' ? '★ ' : ''}${t} ${cnt(t)}</button>`).join('');
  const wish = new Set(S.my_wish);
  const list = all.filter((p) => (selTab === 'All' || (selTab === 'Wishlist' ? wish.has(p.id) : p.type === selTab)) && p.name.toLowerCase().includes(q));
  const shown = selShowAll || list.length <= 80 ? list : list.slice(0, 60);
  const cards = shown.map((p) => `<div class="pc on ${wish.has(p.id) ? 'wished' : ''}"><span class="n">${esc(p.name)}</span><span class="t">${p.team ? `<b class="tm">${p.team}</b> ` : ''}${p.type}</span><button class="star" data-act="wish" data-id="${p.id}" title="Wishlist: get an alert when he comes up" aria-label="Wishlist">${wish.has(p.id) ? '★' : '☆'}</button></div>`).join('') || '<p class="sub">No player matches.</p>';
  return `<div class="panel"><h2>Players in the auction</h2><p class="sub" style="margin-bottom:12px">Tap the star to wishlist a player. You get an alert the moment he comes up for bidding. Only you see your wishlist.</p>
    <div class="tabs">${tabs}</div><div class="row selbar"><label class="f">Search players<input type="text" id="q" placeholder="Type a name" autocomplete="off" value="${esc(val('q', ''))}"></label></div>
    <div class="plist">${cards}</div>${shown.length < list.length ? `<div class="row"><button class="btn fit" data-act="showall">Show all ${list.length} players</button></div>` : ''}</div>`;
}
function extraFriendSel() {
  if (!S.arena || !S.shared) {
    const teams = S.teams.filter((t) => !t.removed).map((t) => `<div class="member ${t.connected ? '' : 'off'}">${badge(t)}<div><b>${esc(t.team_name)}</b>${t.is_host ? ' 👑' : ''}<small>${esc(t.name)}</small></div></div>`).join('');
    return `<div class="panel"><h2>The host is choosing the players</h2><p class="sub">You are in. When the host finishes, you will see the list here, and you can ask for players who are missing.</p><div class="teamlist">${teams}</div></div>`;
  }
  if (S.wish_dirty) S.wish_dirty = false;
  return arenaPanel(false) + ratingsPanel(false) + friendList();
}
function extraSelHTML(host) {
  if (!S || S.phase !== 'selection' || S.pool_size > 0) return '';
  let h = '';
  if (S.arena && S.shared) h += arenaPanel(host);
  else if (S.shared) {
    h += `<div class="panel pal"><h2>${S.shared.palette_id ? 'Palette: ' + esc(S.shared.name) : 'Your list'} <span class="pill" style="margin-left:auto">${S.shared.ids.length} players</span></h2>
      <p class="sub">${S.shared.palette_id ? 'You loaded this palette. Add or remove players below for this game only. The saved palette changes only if you save it.' : ''}</p>
      <div class="row"><button class="btn fit" data-act="p_clear">Use my own picks instead</button></div>${savePaletteRow(host)}${pal.saveOpen && host ? saveForm(S.shared.palette_id ? { name: S.shared.name } : null) : ''}</div>`;
  } else if (host) {
    h += `<div class="panel pal"><h2>Saved palettes</h2>${acct.user ? `<p class="sub">Load one of your palettes to fill the list in one tap, or pick players yourself below.</p>${paletteList()}
      <div class="row"><button class="btn fit" data-act="p_open" data-mode="new">Save my picks as a palette</button><span class="acct-in">Signed in as <b>${esc(acct.user)}</b> · <a href="#" data-act="a_out">log out</a></span></div>${pal.saveOpen ? saveForm(null) : ''}` : `<p class="sub">Log in to load or save a palette, or just pick players the usual way below.</p>${acctBox()}`}</div>`;
  }
  return h + ratingsPanel(host);
}

// ---------- late joining ----------
let waitInfo = null;
function paintJoinReq() {
  let box = document.getElementById('joinreq'); if (!box) { box = document.createElement('div'); box.id = 'joinreq'; document.body.appendChild(box); }
  const list = S && S.host_id === me ? S.join_requests || [] : [];
  const html = list.map((r) => `<div class="jr"><b>${esc(r.name)}</b> wants to join the running auction as <b>${esc(r.team_name)}</b>.
    <ul><li>Players still to come: <b>${r.players_left}</b></li><li>Squad places the other teams still need: <b>${r.others_need}</b></li><li>Average purse of the others: <b>${money(r.purse)}</b>. He could reach about <b>${r.could_reach}</b> players.</li><li>He can start bidding from the next player.</li></ul>
    ${r.others_need > r.players_left ? '<small class="jr-w">Careful: the others already need more players than are left, so another buyer makes it tighter.</small>' : ''}
    <label class="f">His purse (₹ Cr)<span class="jp"><input id="jp_${r.id}" type="number" min="1" step="0.5" value="${r.purse / 100}"><button class="btn sm" data-act="j_plus" data-req="${r.id}">+10 Cr</button></span></label>
    <div class="row"><button class="btn pri fit" data-act="j_yes" data-req="${r.id}">Let him in</button><button class="btn fit" data-act="j_no" data-req="${r.id}">Not now</button></div></div>`).join('');
  if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
  box.classList.toggle('on', !!html);
}
function paintWait() {
  let box = document.getElementById('waitov'); if (!box) { box = document.createElement('div'); box.id = 'waitov'; document.body.appendChild(box); }
  const html = waitInfo ? (waitInfo.declined ? `<div class="wbox"><h3>The host said not now</h3><p>You can watch from a friend's screen, and join the next game.</p><button class="btn pri" data-act="w_back">OK</button></div>`
    : `<div class="wbox"><div class="wspin"></div><h3>Waiting for the host</h3><p>You asked to join as <b>${esc(waitInfo.team_name)}</b>. Keep this page open. The host will let you in or not.</p><button class="btn" data-act="w_back">Cancel</button></div>`) : '';
  if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
  box.classList.toggle('on', !!html);
}
let feedHi = null;
function extraTrack() {
  if (!S) return;
  const mx = Math.max(0, ...(S.feed || []).map((f) => f.seq));
  if (feedHi == null) feedHi = mx; else for (const f of S.feed || []) if (f.seq > feedHi) { toast(f.text); feedHi = f.seq; }
  paintJoinReq(); paintWait();
}
function extraMsg(m) {
  if (m.type === 'replaced') { wasLeft = true; replBox(true); }
  if (m.type === 'waiting') { waitInfo = { team_name: m.team_name }; paintWait(); }
  if (m.type === 'declined') { waitInfo = { declined: true }; paintWait(); }
  if (m.type === 'joined' && waitInfo) { waitInfo = null; paintWait(); }
  if (m.type === 'palette_saved') { toast(`Saved palette "${m.palette.name}".`); pal.saveOpen = false; acct.palettes = null; loadPalettes(); }
}

// the same game was opened in another tab: this one waits quietly instead of fighting for the connection
function replBox(on) {
  let b = document.getElementById('replov'); if (!b) { b = document.createElement('div'); b.id = 'replov'; document.body.appendChild(b); }
  b.innerHTML = on ? '<div class="wbox"><h3>This game is open in another tab</h3><p>Only one tab can play at a time. Use the other tab, or play here instead.</p><button class="btn pri" data-act="w_take">Play in this tab</button></div>' : '';
  b.className = on ? 'on' : '';
}

// ---------- badge designer on the start page ----------
entry.badge = (() => { const b = store.get('bbbadge'); return b && window.Badge ? Badge.sanitize(b) : null; })();
entry.badgeOpen = false;
function badgeEntryHTML() {
  const p = entry.badge ? Badge.img(entry.badge, 48) : '';
  return `<div class="bd-entry"><button type="button" class="btn fit" data-act="bd_toggle">${entry.badge ? '🎨 Edit your badge' : '🎨 Design a badge'}</button><span id="e_bprev" class="bd-mini">${p}</span>${entry.badge ? '<button type="button" class="btn sm" data-act="bd_clear">Remove</button>' : ''}</div>
    <div id="bd_host" class="bd-wrap" ${entry.badgeOpen ? '' : 'hidden'}></div>`;
}
function afterEntry() {
  const host = document.getElementById('bd_host'); if (!host || !window.Badge) return;
  if (!entry.badgeOpen) return;
  Badge.designer(host, entry.badge || Badge.DEFAULT, (d) => {
    entry.badge = d; store.set('bbbadge', d);
    const p = document.getElementById('e_bprev'); if (p) p.innerHTML = Badge.img(d, 48);
  });
  if (!entry.badge) { entry.badge = Badge.sanitize(Badge.DEFAULT); store.set('bbbadge', entry.badge); const p = document.getElementById('e_bprev'); if (p) p.innerHTML = Badge.img(entry.badge, 48); }
}

// ---------- click handling ----------
function extraAct(act, el, id) {
  switch (act) {
    case 'a_in': acctLogin(); return true;
    case 'a_out': acctLogout(); return true;
    case 'p_load': send({ action: 'load_palette', id: el.dataset.pid }); setTimeout(() => { selDraft = null; wishDraft = null; repaintAll(); }, 800); return true;
    case 'p_del': {
      const pid = el.dataset.pid;
      if (pal.delArm !== pid) { pal.delArm = pid; clearTimeout(pal.delT); pal.delT = setTimeout(() => { pal.delArm = null; repaintAll(); }, 3500); return repaintAll(), true; }
      pal.delArm = null; api('DELETE', '/api/palettes/' + pid).then(() => { acct.palettes = null; loadPalettes(); }); return true;
    }
    case 'p_open': pal.saveOpen = true; pal.mode = el.dataset.mode; pal.sizes = null; repaintAll(); return true;
    case 'p_cancel': pal.saveOpen = false; repaintAll(); return true;
    case 'p_size': { const n = +el.dataset.n; if (pal.sizes.has(n)) pal.sizes.delete(n); else pal.sizes.add(n); repaintAll(); return true; }
    case 'p_go': {
      const name = ((el$('p_name') || {}).value || '').trim();
      if (!name && el.dataset.mode === 'new') { toast('Give the palette a name.'); return true; }
      if (!S.shared) send({ action: 'select_players', ids: [...selDraft], wish: [...wishDraft] });
      send({ action: 'save_palette', mode: el.dataset.mode, name, sizes: [...(pal.sizes || [])] }); return true;
    }
    case 'p_ready': send({ action: 'ready', on: el.dataset.on === '1' }); return true;
    case 'p_clear': send({ action: 'clear_palette' }); selDraft = null; wishDraft = null; cache.stage = null; return true;
    case 'r_open': send({ action: 'ratings_open', on: el.dataset.on === '1' }); return true;
    case 'r_prop': {
      const inp = el$('rp_' + id), d = Math.round(Number(inp && inp.value));
      if (!inp || inp.value === '' || !Number.isFinite(d)) { toast('Type how many points up or down, for example 5 or -3.'); return true; }
      if (Math.abs(d) > 10) { toast('At most 10 points up or down.'); return true; }
      send({ action: 'rate_propose', player: id, delta: d }); draft['rp_' + id] = ''; toast(S.host_id === me ? 'Asked everyone.' : 'Suggested to the host.'); return true;
    }
    case 'r_vote': send({ action: 'rate_vote', seq: +el.dataset.seq, yes: el.dataset.yes === '1' }); return true;
    case 'r_counter': {
      const seq = +el.dataset.seq, inp = el$('rc_' + seq), d = Math.round(Number(inp && inp.value));
      if (!inp || inp.value === '' || !Number.isFinite(d) || Math.abs(d) > 10) { toast('Type a number between -10 and 10.'); return true; }
      send({ action: 'rate_counter', seq, delta: d }); draft['rc_' + seq] = ''; return true;
    }
    case 'r_accept': send({ action: 'rate_accept', seq: +el.dataset.seq }); return true;
    case 'r_drop': send({ action: 'rate_drop', seq: +el.dataset.seq }); return true;
    case 'r_reset': send({ action: 'rate_propose', player: id, delta: 0 }); return true;
    case 'j_plus': { const i = el$('jp_' + el.dataset.req); if (i) i.value = (Math.round((parseFloat(i.value) || 0) * 100) + 1000) / 100; return true; }
    case 'j_yes': case 'j_no': { const i = el$('jp_' + el.dataset.req), cr = i ? parseFloat(i.value) : NaN; send({ action: 'answer_join', req: +el.dataset.req, accept: act === 'j_yes', purse: act === 'j_yes' && cr > 0 ? Math.round(cr * 100) : null }); return true; }
    case 'ask_go': { const i = el$('ask_in'), t = i ? i.value.trim() : ''; if (!t) { toast('Type the name of the player you want.'); return true; } send({ action: 'ask_player', text: t }); draft.ask_in = ''; if (i) i.value = ''; return true; }
    case 'ask_ok': case 'ask_no': send({ action: 'resolve_ask', seq: +el.dataset.seq, add: act === 'ask_ok' }); return true;
    case 'w_take': { const sv = store.get('ipl'); replBox(false); if (sv) connect({ action: 'rejoin', code: sv.code, token: sv.token }); return true; }
    case 'w_back': waitInfo = null; paintWait(); try { if (ws) ws.close(); } catch {} room_reset(); return true;
    case 'bd_toggle': entry.badgeOpen = !entry.badgeOpen; { const h = document.getElementById('bd_host'); if (h) { h.hidden = !entry.badgeOpen; if (entry.badgeOpen) afterEntry(); } } return true;
    case 'bd_clear': entry.badge = null; entry.badgeOpen = false; store.set('bbbadge', null); cache.entry = null; paintEntry(); return true;
  }
  return false;
}
function room_reset() { me = null; S = null; location.reload(); }
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && (e.target.id === 'a_pin' || e.target.id === 'a_user')) { e.preventDefault(); acctLogin(); } });
document.addEventListener('input', (e) => { if (e.target.id === 'rt_q') { pal.ratingQ = e.target.value; cache.stage = null; render(); } });
if (acct.token) { api('GET', '/api/account/me').then((r) => { if (r.code === 401) { acct.token = null; acct.user = null; saveAcct(); repaintAll(); } else if (r.user) { acct.user = r.user; saveAcct(); } }); }
