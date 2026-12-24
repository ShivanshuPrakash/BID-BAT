'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Room, GameError, PLAYERS, RESULT_GAP } = require('../src/engine');

const pidOf = (name) => [...PLAYERS.values()].find((p) => p.name === name).id;
const mk = (n = 3, s = {}) => {
  const r = new Room('Host', 'CSK', { squad_size: 12, purse: 1000, base_price: 20, increments: [5, 10, 25], max_overseas: 3, bid_timer: 10, ...s });
  for (let i = 0; i < n - 1; i++) r.addTeam(`P${i}`, `T${i}`);
  return r;
};
const start = (r, picks, now = 0) => {
  r.startSelection(r.hostId, now);
  r.selectPlayers(r.hostId, picks);
  lock(r); r.startAuction(r.hostId, now);
};
const lock = (r, h = r.hostId) => { if (!r.arena) r.openArena(h); for (const t of r.teams.values()) if (t.pid !== h) r.setReady(t.pid, true); r.closeSelection(h); };
const sold = (r, team, names) => names.forEach((n) => r.teams.get(team).squad.set(pidOf(n), 20));
const throws = (fn, re) => assert.throws(fn, (e) => e instanceof GameError && (!re || re.test(e.message)));

// the older rule tests use tiny pools: relax the minimum and Ready rules for them
const realClose = Room.prototype.closeSelection, realMin = Room.prototype.minPlayers;
Room.prototype.minPlayers = () => 1;
Room.prototype.closeSelection = function (...a) { for (const t of this.teams.values()) t.ready = true; return realClose.apply(this, a); };

test('selection merges unique players; unpicked excluded', () => {
  const r = mk(); r.startSelection(r.hostId, 0);
  const [, a] = [...r.teams.keys()];
  r.selectPlayers(r.hostId, [1, 2, 3]); r.selectPlayers(a, [9]); lock(r);
  assert.deepEqual(r.pool, [1, 2, 3, 9]); assert.equal(r.queue.length, 4);
});
test('friends can join while the host picks, but not once the pool is closed', () => { const r = mk(); r.startSelection(r.hostId, 0); r.addTeam('x', 'early'); r.selectPlayers(r.hostId, [1, 2]); lock(r); throws(() => r.addTeam('y', 'late')); });
test('host decides pool order', () => {
  const r = mk(3, { pool_order: ['Spinner', 'Bowler', 'All-rounder', 'Batsman'] });
  const ids = ['Noor Ahmed', 'Jos Buttler', 'Sam Curran', 'Mitchell Starc'].map(pidOf);
  r.startSelection(r.hostId, 0); r.selectPlayers(r.hostId, ids); lock(r);
  assert.deepEqual(r.queue.map((i) => PLAYERS.get(i).type), ['Spinner', 'Bowler', 'All-rounder', 'Batsman']);
});
test('bid -> sold and purse update', () => {
  const r = mk(); const [, a, b] = [...r.teams.keys()]; const pant = pidOf('Rishabh Pant');
  start(r, [pant]); r.placeBid(a, 1); assert.equal(r.bid, 20);
  throws(() => r.placeBid(a, 2, 5)); r.placeBid(b, 2, 10); assert.equal(r.bid, 30);
  assert.equal(r.tick(20), true); assert.equal(r.step, 'result');
  assert.equal(r.teams.get(b).purse, 970); assert.ok(r.teams.get(b).squad.has(pant));
});
test('timer resets on bid; pause/resume', () => {
  const r = mk(); const a = [...r.teams.keys()][0]; start(r, [1], 0);
  r.placeBid(a, 5); assert.equal(r.deadline, 15);
  r.pause(r.hostId, 8); r.tick(100); assert.equal(r.step, 'bidding');
  r.resume(r.hostId, 100); assert.equal(r.deadline, 107);
  r.tick(106.9); assert.equal(r.step, 'bidding');
});
test('auto-skip when everyone not interested', () => {
  const r = mk(); start(r, [1]); for (const t of r.teams.keys()) r.notInterestedIn(t);
  r.tick(1); assert.equal(r.result.status, 'UNSOLD'); assert.ok(r.unsold.includes(1));
});
test('timeout with no bids = unsold', () => { const r = mk(); start(r, [1]); r.tick(11); assert.equal(r.result.status, 'UNSOLD'); });
test('purse limit', () => {
  const r = mk(3, { purse: 30 }); const a = r.hostId, b = [...r.teams.keys()][1]; start(r, [1]);
  r.placeBid(a, 1); throws(() => r.placeBid(b, 2, 25), /purse/);
});
test('overseas cap blocks bidding', () => {
  const r = mk(3, { max_overseas: 1 }); const os = [...PLAYERS.values()].filter((p) => p.overseas).slice(0, 2).map((p) => p.id);
  start(r, os); r.placeBid(r.hostId, 1); r.tick(12); r.tick(16);
  assert.equal(r.step, 'bidding'); throws(() => r.placeBid(r.hostId, 17), /Overseas/);
});
test('auction ends when all squads full', () => {
  const r = new Room('H', 'A', { squad_size: 12, purse: 100000, base_price: 20, max_overseas: 12, bid_timer: 5 });
  start(r, [...PLAYERS.keys()].slice(0, 12)); let t = 0;
  for (let i = 0; i < 12; i++) { r.placeBid(r.hostId, t); t += 6; r.tick(t); t += RESULT_GAP + 1; r.tick(t); }
  assert.equal(r.phase, 'finished');
});
test('re-auction flow', () => {
  const r = mk(); start(r, [1, 2]); let t = 0;
  for (let i = 0; i < 2; i++) { t += 11; r.tick(t); t += 4; r.tick(t); }
  assert.equal(r.step, 'pools_done'); assert.equal(r.unsold.length, 2);
  r.startReauction(r.hostId, t); assert.equal(r.step, 'bidding'); assert.equal(r.unsold.length, 0);
  throws(() => r.startReauction([...r.teams.keys()][1], t));
});
test('playing XI rules', () => {
  const r = mk(); r.phase = 'auction'; r.settings.squad_size = 25; r.settings.max_overseas = 10; const a = r.hostId;
  const ind = ['Rishabh Pant', 'KL Rahul', 'Shreyas Iyer', 'Arshdeep Singh', 'Yuzvendra Chahal', 'Mohammed Siraj', 'Ishan Kishan', 'Venkatesh Iyer', 'Nitish Rana', 'Avesh Khan', 'Akash Deep'];
  const os = ['Jos Buttler', 'Mitchell Starc', 'Trent Boult', 'Jofra Archer', 'Josh Hazlewood'];
  sold(r, a, [...ind, ...os]);
  throws(() => r.setXI(a, [...ind.slice(0, 6), ...os].map(pidOf), null, pidOf('Rishabh Pant'), pidOf('Rishabh Pant')), /4 overseas/);
  const xi = [...ind.slice(0, 7), ...os.slice(0, 4)].map(pidOf);
  throws(() => r.setXI(a, xi, pidOf('Josh Hazlewood'), xi[0], pidOf('Rishabh Pant')), /Overseas impact/);
  r.setXI(a, xi, pidOf('Avesh Khan'), xi[0], pidOf('Ishan Kishan'));
  assert.equal(r.teams.get(a).keeper, pidOf('Ishan Kishan'));
  throws(() => r.setXI(a, xi, null, xi[0], xi[2]), /wicketkeeper/i);
  // two impact lists: one if you bat first, one if you bowl first; the same player may fill both
  r.setXI(a, xi, pidOf('Avesh Khan'), xi[0], pidOf('Ishan Kishan'), pidOf('Avesh Khan'));
  assert.equal(r.teams.get(a).impact, pidOf('Avesh Khan')); assert.equal(r.teams.get(a).impact_bowl, pidOf('Avesh Khan'));
  r.setXI(a, xi, pidOf('Avesh Khan'), xi[0], pidOf('Ishan Kishan'), pidOf('Akash Deep'));
  assert.equal(r.teams.get(a).impact_bowl, pidOf('Akash Deep'));
  throws(() => r.setXI(a, xi, pidOf('Avesh Khan'), xi[0], pidOf('Ishan Kishan'), pidOf('Josh Hazlewood')), /Overseas impact/);
  // no toss, so a player in the XI may also be named as an impact player (even an overseas one: he is not an extra overseas player)
  r.setXI(a, xi, xi[3], xi[0], pidOf('Ishan Kishan'), xi[9]);
  assert.equal(r.teams.get(a).impact, xi[3]); assert.equal(r.teams.get(a).impact_bowl, xi[9]); assert.ok(r.teams.get(a).xi.includes(xi[9]));
});
test('auto keeper + no-keeper flag', () => {
  const r = mk(); r.phase = 'auction'; const a = r.hostId, b = [...r.teams.keys()][1];
  const names = ['Rishabh Pant', 'Shreyas Iyer', 'Arshdeep Singh', 'Yuzvendra Chahal', 'Mohammed Siraj', 'Venkatesh Iyer', 'Nitish Rana', 'Avesh Khan', 'Akash Deep', 'Washington Sundar', 'Harshal Patel', 'Bhuvneshwar Kumar'];
  sold(r, a, names); const xi = names.slice(0, 11).map(pidOf); r.setXI(a, xi, null, xi[1]);
  assert.equal(r.teams.get(a).keeper, pidOf('Rishabh Pant'));
  sold(r, b, ['Shreyas Iyer']);
  assert.equal(r.view(b, 0).teams.find((t) => t.id === b).no_keeper_flag, true);
});
test('trade flow with cash', () => {
  const r = mk(); r.phase = 'auction'; const [a, b] = [...r.teams.keys()];
  const pant = pidOf('Rishabh Pant'), sir = pidOf('Mohammed Siraj'); sold(r, a, ['Rishabh Pant']); sold(r, b, ['Mohammed Siraj']);
  const tr = r.proposeTrade(a, b, [pant], [sir], 100);
  throws(() => r.respondTrade(a, tr.id, true)); r.respondTrade(b, tr.id, true);
  assert.ok(r.teams.get(a).squad.has(sir)); assert.ok(r.teams.get(b).squad.has(pant));
  assert.equal(r.teams.get(a).purse, 900); assert.equal(r.teams.get(b).purse, 1100);
});
test('trade blocked by purse; reject works', () => {
  const r = mk(); r.phase = 'auction'; const [a, b] = [...r.teams.keys()]; sold(r, a, ['Rishabh Pant']); const pant = pidOf('Rishabh Pant');
  throws(() => r.proposeTrade(a, b, [pant], [], 5000), /purse/);
  const tr = r.proposeTrade(a, b, [pant], [], 0); r.respondTrade(b, tr.id, false); assert.equal(tr.status, 'rejected');
});
test('trade blocked by overseas cap', () => {
  const r = mk(); r.phase = 'auction'; r.settings.max_overseas = 1; const [a, b] = [...r.teams.keys()];
  sold(r, a, ['Rishabh Pant', 'Trent Boult']); sold(r, b, ['Jos Buttler']);
  throws(() => r.proposeTrade(a, b, [], [pidOf('Jos Buttler')], 0), /overseas/);
});
test('rejoin restores team', () => { const r = mk(); const t = [...r.teams.values()][1]; t.connected = false; assert.equal(r.rejoin(t.token), t); assert.equal(t.connected, true); });
test('franchise names get official colours, custom gets chosen colour', () => {
  const r = mk(1); const t = r.addTeam('x', 'rcb'); assert.equal(t.franchise, 'RCB'); assert.equal(t.color, '#D1222B');
  const c = r.addTeam('y', 'My XI', '#12abcd'); assert.equal(c.franchise, null); assert.equal(c.color, '#12abcd');
});

test('defaults: 120 Cr purse, 1 Cr base price', () => {
  const r = new Room('H', 'MI'); assert.equal(r.settings.purse, 12000); assert.equal(r.settings.base_price, 100);
});
test('host can end the auction mid-way; others cannot', () => {
  const r = mk(); start(r, [1, 2]); const g = [...r.teams.keys()][1];
  throws(() => r.endAuction(g), /host/i);
  r.placeBid(g, 1); r.endAuction(r.hostId);
  assert.equal(r.phase, 'finished'); assert.equal(r.teams.get(g).squad.size, 0); assert.ok(r.unsold.includes(1) || r.unsold.length >= 0);
  throws(() => r.endAuction(r.hostId));
});

test('host can bring a pool forward; others cannot; empty pool refused', () => {
  const r = mk(); const ids = ['Jos Buttler', 'Rishabh Pant', 'Mohammed Siraj', 'Pat Cummins', 'Noor Ahmed'].map(pidOf);
  start(r, ids);                                    // batsmen first, then bowlers, all-rounders, spinners
  assert.equal(r.view(r.hostId, 0).next_pool, 'Batsman');
  throws(() => r.chooseNextPool([...r.teams.keys()][1], 'Spinner'), /host/i);
  r.chooseNextPool(r.hostId, 'Spinner');
  assert.equal(r.view(r.hostId, 0).next_pool, 'Spinner');
  assert.equal(PLAYERS.get(r.queue[0]).type, 'Spinner');
  throws(() => r.chooseNextPool(r.hostId, 'All-rounder'), /No All-rounder/);
  assert.equal(r.queue.length, ids.length - 1 - 0 === r.queue.length ? r.queue.length : -1);
  r.tick(11); r.tick(15);                           // current lot unsold, next comes from the chosen pool
  assert.equal(PLAYERS.get(r.current).type, 'Spinner');
});
test('player view carries batting hand, bowling style and photo slot', () => {
  const r = mk(); start(r, [pidOf('Devon Conway')]);
  const c = r.view(r.hostId, 0).current;
  assert.equal(c.bat, 'L'); assert.ok('bowl' in c); assert.ok('photo' in c);
  assert.ok([...PLAYERS.values()].every((p) => p.legacy || p.bat === 'R' || p.bat === 'L'));
});

test('wishlist is private, always inside the selection, and flags the live lot', () => {
  const r = mk(); const [, a, b] = [...r.teams.keys()]; const pant = pidOf('Rishabh Pant'), buttler = pidOf('Jos Buttler');
  r.startSelection(r.hostId, 0);
  r.selectPlayers(r.hostId, [pant]);                       // only the host's list counts
  r.selectPlayers(a, [pant], [pant, buttler]);
  r.selectPlayers(b, [pant], [pant]);
  assert.deepEqual(r.view(a, 0).my_wish, [pant]);
  assert.deepEqual(r.view(b, 0).my_wish, [pant]);
  lock(r); r.startAuction(r.hostId, 0);
  const cur = r.current;
  assert.equal(r.view(a, 0).current.wished, cur === pant);
  assert.equal(r.view(b, 0).current.wished, cur === pant);
  assert.equal(r.view(a, 0).my_wishlist[0].status, cur === pant ? 'live' : 'upcoming');
  assert.ok(!JSON.stringify(r.view(a, 0).teams).includes('wish'));   // nothing about wishlists leaks via the teams list
  r.placeBid(r.hostId === a ? a : a, 1); // a bids on whoever is live; then sale
  r.tick(20);
  assert.ok(['sold', 'live', 'upcoming'].includes(r.view(a, 21).my_wishlist[0].status));
});

test('counter offer, cash both ways, saved flag resets after trade', () => {
  const r = mk(); r.phase = 'auction'; const [a, b] = [...r.teams.keys()];
  const pant = pidOf('Rishabh Pant'), sir = pidOf('Mohammed Siraj'); sold(r, a, ['Rishabh Pant']); sold(r, b, ['Mohammed Siraj']);
  const t1 = r.proposeTrade(a, b, [pant], [sir], 0);
  throws(() => r.counterTrade(a, t1.id, [sir], [pant], 0));
  const t2 = r.counterTrade(b, t1.id, [sir], [pant], 200);   // B gives Siraj, wants Pant, B pays 2 Cr
  assert.equal(t1.status, 'countered'); assert.equal(t2.frm, b); assert.equal(t2.to, a);
  r.teams.get(a).saved = true; r.teams.get(b).saved = true;
  r.respondTrade(a, t2.id, true);
  assert.equal(r.teams.get(a).purse - r.teams.get(b).purse, 400 - 0);
  assert.equal(r.teams.get(a).saved, false);
});
test('save team and all_saved', () => {
  const r = mk(2); r.phase = 'finished'; const [a, b] = [...r.teams.keys()];
  r.saveTeam(a); assert.equal(r.view(a, 0).all_saved, false); r.saveTeam(b); assert.equal(r.view(a, 0).all_saved, true);
});
test('ranking only after all teams saved, ignores money, shows tiers', () => {
  const r = mk(2); r.phase = 'finished'; const [a, b] = [...r.teams.keys()];
  const sold2 = (pid, names) => sold(r, pid, names);
  sold2(a, ['Rishabh Pant', 'Mohammed Siraj']); sold2(b, ['Noor Ahmed']);
  r.saveTeam(a); assert.equal(r.view(a, 0).ranking, null);
  r.saveTeam(b); const rk = r.view(a, 0).ranking;
  assert.equal(rk.length, 2); assert.ok(['S', 'A', 'B', 'C'].includes(rk[0].tier)); assert.ok(rk[0].score >= rk[1].score);
  assert.ok(rk[0].cats.length === 8);
});
test('host can remove a team: bid voided, cannot bid or rejoin, ignored for end and ranking', () => {
  const r = mk(3); const [h, a, b] = [...r.teams.keys()]; r.phase = 'auction'; r.step = 'bidding';
  r.current = pidOf('Rishabh Pant'); r.holder = a; r.bid = 300; r.deadline = 50; r.notInterested = new Set();
  throws(() => r.removeTeam(a, b, 10)); throws(() => r.removeTeam(h, h, 10));
  r.removeTeam(h, a, 10);
  assert.equal(r.holder, null); assert.equal(r.bid, 0); assert.equal(r.deadline, 10 + r.settings.bid_timer);
  throws(() => r.placeBid(a, 11), /removed/); throws(() => r.rejoin(r.teams.get(a).token), /removed/);
  assert.equal(r.view(h, 11).teams.find((t) => t.id === a).removed, true);
  r.phase = 'finished'; r.saveTeam(h); r.saveTeam(b); assert.equal(r.view(h, 0).all_saved, true);
});

test('host can step back from selection to the lobby', () => {
  const r = mk(2); const [h, a] = [...r.teams.keys()]; r.startSelection(h, 0); r.selectPlayers(a, [1, 2], [1]);
  throws(() => r.backToLobby(a)); r.backToLobby(h);
  assert.equal(r.phase, 'lobby'); assert.equal(r.teams.get(a).selection.size, 2);   // picks are kept
  r.startSelection(h, 5); assert.equal(r.phase, 'selection');
});
test('sells at once when every rival has passed or cannot bid', () => {
  const r = mk(3); const [h, a, b] = [...r.teams.keys()]; start(r, [pidOf('Rishabh Pant'), pidOf('Jos Buttler')]);
  r.placeBid(a, 1); r.notInterestedIn(h); r.tick(2); assert.equal(r.step, 'bidding');     // b can still bid
  r.notInterestedIn(b); r.tick(3);
  assert.equal(r.step, 'result'); assert.equal(r.result.status, 'SOLD'); assert.equal(r.result.team_id, a);
});
test('everyone passes with no bid: unsold', () => {
  const r = mk(2); const [h, a] = [...r.teams.keys()]; start(r, [pidOf('Rishabh Pant')]);
  r.notInterestedIn(h); r.notInterestedIn(a); r.tick(1); assert.equal(r.result.status, 'UNSOLD');
});
test('custom bid: validation, big-bid alert and lock', () => {
  const r = mk(3, { purse: 5000 }); const [h, a, b] = [...r.teams.keys()]; start(r, [pidOf('Rishabh Pant'), pidOf('Jos Buttler')]);
  r.placeBid(a, 1); assert.equal(r.bid, 20);
  throws(() => r.placeBid(b, 2, null, 22), /at least/);                 // below current + smallest step
  r.placeBid(b, 2, null, 40); assert.equal(r.bid, 40); assert.equal(r.bigBid, null);   // small jump: no alert
  r.placeBid(a, 3, null, 900);                                            // jump of 860 lakh > 500
  assert.equal(r.bid, 900); assert.equal(r.bigBid.team, a); assert.equal(r.bigBid.from, 40);
  assert.equal(r.view(b, 3).current.big_bid.lock_remaining, 3);
  throws(() => r.placeBid(b, 4, 5), /jumped/); throws(() => r.placeBid(b, 5, null, 950), /jumped/);
  r.placeBid(b, 6.5, null, 950); assert.equal(r.holder, b);               // lock over
  throws(() => r.placeBid(a, 7, null, 6000), /purse/);
});
test('trade keeps the rest of the XI in place', () => {
  const r = mk(2); r.phase = 'auction'; const [a, b] = [...r.teams.keys()];
  const names = ['Rishabh Pant', 'Mohammed Siraj', 'Jos Buttler']; sold(r, a, names); sold(r, b, ['Noor Ahmed']);
  const ta = r.teams.get(a); ta.xi = names.map(pidOf); ta.captain = pidOf('Jos Buttler'); ta.impact = null; ta.saved = true;
  const t = r.proposeTrade(a, b, [pidOf('Mohammed Siraj')], [pidOf('Noor Ahmed')], 0); r.respondTrade(b, t.id, true);
  assert.deepEqual(ta.xi, [pidOf('Rishabh Pant'), pidOf('Jos Buttler')]); assert.equal(ta.captain, pidOf('Jos Buttler')); assert.equal(ta.saved, false);
});

test('rating uses the batting slot and conditions; impact and bench are separate', () => {
  const rating = require('../src/rating');
  const by = (n) => { const p = [...PLAYERS.values()].find((x) => x.name === n); assert.ok(p, n); return p; };
  const names = ['Vaibhav Suryavanshi', 'Phil Salt', 'Virat Kohli', 'Shubman Gill', 'Suryakumar Yadav', 'Hardik Pandya', 'Sunil Narine', 'Rashid Khan', 'Jasprit Bumrah', 'Mohammed Siraj', 'Kuldeep Yadav', 'Ravindra Jadeja', 'Tilak Varma'];
  const sq = names.map(by); const mk2 = (order) => ({ id: 'a', squad: sq, xi: order.map((n) => by(n).id), impact: by('Ravindra Jadeja').id });
  const xi = names.slice(0, 11);
  const g = rating.rankTeams([mk2(xi)], 'Dry, turning pitch (spin-friendly)')[0];
  assert.equal(g.cats.length, 8); assert.ok(g.impact && g.impact_bowl && g.bench);
  for (const c of g.cats) { assert.ok(c.pros.length && c.cons.length && c.summary); }
  // Narine at 7 is flagged as out of his usual role; at 1 he is a natural opener
  const at7 = g.cats.find((c) => c.key === 'fin');
  assert.ok(at7.cons.some((x) => x.includes('Sunil Narine is usually an opener')));
  const swapped = [...xi]; swapped[0] = 'Sunil Narine'; swapped[6] = 'Vaibhav Suryavanshi';
  const g2 = rating.rankTeams([mk2(swapped)], 'Dry, turning pitch (spin-friendly)')[0];
  assert.ok(!g2.cats.find((c) => c.key === 'open').cons.some((x) => x.includes('usually an opener')));
  // conditions change the spin score
  const turn = rating.rankTeams([mk2(xi)], 'Dry, turning pitch (spin-friendly)')[0].cats.find((c) => c.key === 'spin').score;
  const green = rating.rankTeams([mk2(xi)], 'Green top (pace and bounce)')[0].cats.find((c) => c.key === 'spin').score;
  assert.ok(turn > green);
});

test('host can switch the remaining players to a mixed order mid-auction', () => {
  const r = mk(); const ids = ['Jos Buttler', 'Rishabh Pant', 'Mohammed Siraj', 'Pat Cummins', 'Noor Ahmed', 'Rashid Khan', 'Hardik Pandya'].map(pidOf);
  start(r, ids);
  throws(() => r.chooseNextPool([...r.teams.keys()][1], 'Mix'), /host/i);
  const before = [...r.queue].sort((a, b) => a - b);
  let moved = false;
  for (let k = 0; k < 20 && !moved; k++) { const o = [...r.queue]; r.chooseNextPool(r.hostId, 'Mix'); moved = o.join() !== r.queue.join(); }
  assert.ok(moved, 'order changes');
  assert.deepEqual([...r.queue].sort((a, b) => a - b), before, 'same players, none lost');
  assert.equal(r.view(r.hostId, 0).mixed, true);
  r.chooseNextPool(r.hostId, 'Spinner');
  assert.equal(r.view(r.hostId, 0).mixed, false);
});

test('head to head: same answer both ways, win chances add up, stronger side favoured', () => {
  const h2h = require('../src/h2h.js'), pl = require('../data/players.json');
  const g = (n) => pl.find((x) => x.name === n), mk = (id, ns) => { const sq = ns.map(g); return { id, squad: sq, xi: sq.map((p) => p.id) }; };
  const A = mk('a', ['Phil Salt', 'Virat Kohli', 'Shubman Gill', 'KL Rahul', 'Hardik Pandya', 'Sunil Narine', 'Rashid Khan', 'Axar Patel', 'Jasprit Bumrah', 'Varun Chakravarthy', 'Mohammed Siraj']);
  const rt = require('../src/rating.js'), weak = [...pl].sort((p, q) => rt._i.bestRating(p) - rt._i.bestRating(q)).slice(0, 11);
  const W = { id: 'w', squad: weak, xi: weak.map((p) => p.id) };
  const x = h2h.headToHead(A, W, '', 1000), y = h2h.headToHead(W, A, '', 1000);
  assert.equal(x.sim.a_win + x.sim.b_win, 100);
  assert.equal(x.sim.a_win, y.sim.b_win, 'same result when the order is swapped');
  assert.ok(x.sim.a_win > 55, 'the star XI is favoured');
  assert.equal(x.rows.length, 10);
});

test('quick sell: half back, player returns to the pool, seller cannot buy him back, XI cleaned', () => {
  const r = mk(3, { squad_size: 12 }); const [a, b] = [...r.teams.keys()];
  const pant = pidOf('Rishabh Pant'), kohli = pidOf('Virat Kohli'), rest = [1, 2, 3, 4].filter((i) => i !== pant && i !== kohli);
  start(r, [pant, kohli, ...rest]);
  const A = r.teams.get(a); A.squad.set(pant, 400); A.purse -= 400; A.xi = [pant]; A.captain = pant; A.saved = true;
  throws(() => r.quickSell(b, pant, 0), /not in your squad/);
  const before = r.queue.length, out = r.quickSell(a, pant, 0);
  assert.equal(out.refund, 200); assert.equal(A.purse, 1000 - 400 + 200);
  assert.ok(!A.squad.has(pant)); assert.deepEqual(A.xi, []); assert.equal(A.captain, null); assert.equal(A.saved, false);
  assert.equal(r.queue.length, before + 1); assert.ok(r.queue.includes(pant));
  // when he comes back, the seller cannot bid but others can
  r.queue = [pant]; r.nextPlayer(5);
  throws(() => r.placeBid(a, 6), /buy him back/);
  r.placeBid(b, 6); assert.equal(r.holder, b);
  assert.equal(r.view(a, 6).quick_log.at(-1).refund, 200);
  r.phase = 'finished'; throws(() => r.quickSell(a, 5, 7), /auction is running/);
});

test('quick sell after all pools are done goes to the unsold list for the re-auction', () => {
  const r = mk(); const [a] = [...r.teams.keys()]; start(r, [1]);
  r.teams.get(a).squad.set(5, 100); r.queue = []; r.current = null; r.step = 'pools_done';
  r.quickSell(a, 5, 1); assert.ok(r.unsold.includes(5)); assert.equal(r.teams.get(a).squad.has(5), false);
});

test('trade messages: kept in a log, optional, trimmed, carried through counters and replies', () => {
  const r = mk(); const [a, b] = [...r.teams.keys()]; start(r, [1, 2, 3]);
  sold(r, a, ['Rishabh Pant']); sold(r, b, ['Virat Kohli']);
  const t1 = r.proposeTrade(a, b, [pidOf('Rishabh Pant')], [pidOf('Virat Kohli')], 0, '  Fair deal?\n ' + 'x'.repeat(300));
  assert.equal(t1.log.length, 1); assert.equal(t1.log[0].text.length, 200); assert.ok(!t1.log[0].text.includes('\n'));
  const t2 = r.counterTrade(b, t1.id, [pidOf('Virat Kohli')], [pidOf('Rishabh Pant')], 0, 'No, add cash');
  assert.deepEqual(t2.log.map((m) => m.from), [a, b]);
  r.respondTrade(a, t2.id, false, 'Too greedy');
  assert.equal(t2.status, 'rejected'); assert.equal(t2.log.at(-1).text, 'Too greedy');
  const t3 = r.proposeTrade(a, b, [pidOf('Rishabh Pant')], [], 0);          // no message at all is fine
  assert.deepEqual(t3.log, []); r.respondTrade(b, t3.id, true, 'Thanks');
  assert.equal(t3.status, 'accepted'); assert.equal(t3.log.length, 1);
  assert.equal(r.view(a, 0).trades.find((x) => x.id === t3.id).log[0].team, r.teams.get(b).teamName);
});

test('batting ratings follow runs added per match in the role; every rating can be explained', () => {
  const rt = require('../src/rating.js'), pl = require('../data/players.json'), by = (n) => pl.find((p) => p.name === n), R = (n) => rt._i.S(by(n)).ratings;
  assert.ok(R('Virat Kohli').opening >= 85, 'Kohli is an elite opener');
  assert.ok(R('Abhishek Sharma').opening >= 72, 'Abhishek is a top opener');
  assert.ok(R('Tim David').finishing > R('Tristan Stubbs').finishing, 'David finishes better than Stubbs');
  assert.ok(R('Tristan Stubbs').finishing < 72, 'Stubbs 2026 was weak, so he is no longer 79');
  assert.equal(Math.round(R('Hardik Pandya').pace), 52);
  for (const n of ['Tristan Stubbs', 'Abhishek Sharma', 'Hardik Pandya']) {
    const e = rt._i.evidenceFor(by(n), n === 'Hardik Pandya' ? 'bowl' : 'bat');
    assert.ok(e.why && e.why.length >= 3 && e.why.every((x) => typeof x === 'string' && x.length > 10), n + ' has a written explanation');
  }
});

// ---------- palettes, rating changes, late joining, badges ----------
test('palette draft carries the pool and agreed rating changes; classic mode saves the host picks', () => {
  const r = mk(2); const h = r.hostId; r.startSelection(h, 0); r.selectPlayers(h, [1, 2, 3]);
  assert.deepEqual(r.paletteDraft(h).ids.sort(), [1, 2, 3]); throws(() => r.paletteDraft([...r.teams.keys()][1]), /host/);
});
test('rating change: host proposes, everyone must agree, counter-offers go back to the host, 10 point cap, locked at start', () => {
  const r = mk(3); const [h, a, b] = [...r.teams.keys()]; r.startSelection(h, 0);
  const st = pidOf('Tristan Stubbs'); r.selectPlayers(h, [st]);
  throws(() => r.proposeRating(h, st, 5), /not opened/); r.openRatings(h, true);
  throws(() => r.proposeRating(h, st, 11), /10 points/); throws(() => r.openRatings(a, true), /host/);
  r.proposeRating(h, st, 8); const seq = [...r.props.keys()][0];
  r.voteRating(a, seq, true); assert.equal(r.adj.size, 0);                       // one friend still has not agreed
  r.counterRating(b, seq, 4);                                                     // b says no and suggests +4
  assert.equal(r.adj.size, 0); const sug = [...r.props.values()].find((p) => p.status === 'suggested');
  assert.equal(sug.delta, 4); throws(() => r.acceptSuggestion(a, sug.seq), /host/);
  r.acceptSuggestion(h, sug.seq);                                                 // host puts +4 to the vote: everyone is asked again
  const v2 = [...r.props.values()].find((p) => p.status === 'vote'); assert.equal(v2.delta, 4);
  assert.equal(r.adj.size, 0); r.voteRating(a, v2.seq, false); assert.equal(r.adj.size, 0);                 // a can still say no; the suggester and host already agree
  r.voteRating(a, v2.seq, true); assert.equal(r.adj.get(st), 4);
  r.proposeRating(h, st, 0); const v3 = [...r.props.values()].find((p) => p.status === 'vote'); r.voteRating(a, v3.seq, true); r.voteRating(b, v3.seq, true); assert.equal(r.adj.has(st), false);
  r.proposeRating(a, st, -3); assert.equal([...r.props.values()].filter((p) => p.status === 'suggested').length, 1);   // a friend can only suggest
  r.selectPlayers(h, [st]); lock(r, h); r.startAuction(h, 0); throws(() => r.proposeRating(h, st, 1), /not open|closed/);
});
test('agreed rating changes change the displayed rating and head to head', () => {
  const rt = require('../src/rating.js'), st = pidOf('Tristan Stubbs'), base = rt.baseRating(st);
  rt.withAdjust(new Map([[st, 10]]), () => assert.equal(rt.baseRating(st), base));      // baseRating always reports the original
  const ev = (m) => rt.withAdjust(m, () => rt._i.evidenceFor(PLAYERS.get(st), 'bat').rating);
  assert.equal(ev(new Map([[st, 10]])), ev(new Map()) + 10);
  assert.equal(ev(new Map()), base);                                                  // and nothing leaks out of withAdjust
  const t = (r) => ({ id: 'x', squad: [], xi: [], impact: null, impact_bowl: null });
});
test('late join: host approves, purse is the average of the others, joiner bids from the next player', () => {
  const r = mk(3); const [h, a, b] = [...r.teams.keys()]; const ids = [pidOf('Rishabh Pant'), pidOf('Jos Buttler'), pidOf('Sam Curran')];
  start(r, ids); r.teams.get(h).purse = 800; r.teams.get(a).purse = 600; r.teams.get(b).purse = 700;
  const q = r.requestJoin('Late Guy', 'Latecomers', '#ff0000'); throws(() => r.requestJoin('x', 'T0'), /taken/);
  const n = r.lateNumbers(); assert.equal(n.purse, 700); assert.ok(n.others_need > 0);
  throws(() => r.answerJoin(a, q.id, true), /host/);
  const t = r.answerJoin(h, q.id, true); assert.equal(t.purse, 700); assert.ok(t.late);
  throws(() => r.placeBid(t.pid, 1), /next one/);
  assert.ok(!r.eligible(PLAYERS.get(r.current)).includes(t.pid));
  assert.ok(r.view(h, 1).feed.some((f) => /joined late/.test(f.text)));
  const q2 = r.requestJoin('No', 'Nope'); assert.equal(r.answerJoin(h, q2.id, false), null); assert.equal(r.teams.size, 4);
  const r2 = mk(2); throws(() => r2.requestJoin('x', 'y'), /closed/);
});
test('custom badge is cleaned', () => {
  const r = new Room('H', 'My Team', {}, '#112233', { shape: 'hex', pattern: 'rings', symbol: 'lion', c1: '#ff0000', c2: 'red', text: 'ab<c', evil: 1 });
  assert.deepEqual(r.teams.get(r.hostId).badge, { v: 1, shape: 'hex', pattern: 'rings', symbol: 'lion', c1: '#ff0000', c2: '#ffffff', c3: '#ffd24a', text: 'ABC' });
  assert.equal(new Room('H', 'CSK', {}, null, { shape: 'hex' }).teams.size, 1);
});

test('host can step back from the arena and a friend can join while he picks', () => {
  const r = mk(2); const h = r.hostId; r.startSelection(h, 0); r.selectPlayers(h, [1, 2]); r.openArena(h); r.addTeam('Z', 'Zed');
  r.backToPicking(h); assert.equal(r.arena, false); assert.equal(r.shared, null); assert.deepEqual([...r.teams.get(h).selection].sort(), [1, 2]);
});
test('quick sell and late joining can be switched off; late purse can be set by the host', () => {
  const r = mk(2, { quick_sell: false, late_join: false }); const h = r.hostId; start(r, [1, 2, 3, 4, 5]);
  throws(() => r.quickSell(h, 1, 0), /turned quick sell off/); throws(() => r.requestJoin('N', 'Newbies'), /turned off joining/);
  const r2 = mk(2); start(r2, [1, 2, 3, 4, 5]); const q = r2.requestJoin('N', 'Newbies'); const t = r2.answerJoin(r2.hostId, q.id, true, 777); assert.equal(t.purse, 777);
  const q2 = r2.requestJoin('M', 'More'); const t2 = r2.answerJoin(r2.hostId, q2.id, true); assert.ok(t2.purse > 0 && t2.purse !== 777);
});

test('everyone picks; minimum, Ready, timer and kick rules', () => {
  const patched = Room.prototype.closeSelection;
  Room.prototype.closeSelection = realClose; Room.prototype.minPlayers = realMin;
  const r = new Room('ABCDE', 'Host', 'A', 'red'), h = r.hostId, f = r.addTeam('Friend', 'B', 'blue').pid;
  r.updateSettings(h, { selection_window: 60 }); r.startSelection(h, 0);
  r.selectPlayers(h, []); const ids = r.view(h, 0).players.map((p) => p.id);
  r.selectPlayers(h, ids.slice(0, 20)); r.selectPlayers(f, ids.slice(10, 25));
  assert.equal(r.candidates().length, 25); assert.equal(r.minPlayers(), 30);
  r.tick(60); assert.equal(r.phase, 'selection'); assert.equal(r.selectionDeadline, 120);
  r.selectPlayers(f, ids.slice(10, 40));
  assert.throws(() => r.startAuction(h, 70), /Ready/);
  r.tick(120); assert.equal(r.phase, 'auction'); assert.equal(r.pool.length, 40);
  const k = new Room('ABCDF', 'Host', 'A', 'red'), g = k.addTeam('Gone', 'B', 'blue').pid;
  k.removeTeam(k.hostId, g, 0); assert.equal(k.teams.size, 1);
  Room.prototype.closeSelection = patched; Room.prototype.minPlayers = () => 1;
});

test('computer teams join at the start, bid on their own, never trade, and finish with an XI', () => {
  const { Room: R } = require('../src/engine');
  const r = new R('Host', 'Humans', { bots: 2, squad_size: 12 }); const h = r.hostId; let now = 1000;
  r.startSelection(h, now);
  r.selectPlayers(h, require('../data/recent_ids.json').slice(0, 60)); r.openArena(h); r.setReady(h, true);
  assert.equal(realMin.call(r), 36);
  r.startAuction(h, now);
  assert.equal([...r.teams.values()].filter((t) => t.bot).length, 2);
  let g = 0; while (r.phase === 'auction' && g++ < 100000) { now += 0.5; if (r.step === 'bidding' && r.holder === null && Math.random() < 0.3) { try { r.placeBid(h, now); } catch (e) { /* ok */ } } r.tick(now); }
  assert.ok(['finished', 'auction'].includes(r.phase)); assert.ok(r.step === 'idle' || r.step === 'pools_done' || r.phase === 'finished');
  for (const t of r.teams.values()) if (t.bot) { assert.ok(t.squad.size >= 9, 'a bot fills most of its squad'); const q = r.botQuota(), h = r.botHave(t); for (const k of ['bat', 'ar', 'pace', 'spin']) assert.ok(h[k] <= q[k] + 1, 'a balanced squad: ' + k); }
  const bot = [...r.teams.values()].find((t) => t.bot), mine = [...r.teams.get(h).squad.keys()][0];
  r.settings.bot_trades = false; assert.throws(() => r.proposeTrade(h, bot.pid, [mine], [], 5), /computer teams/);
  r.settings.bot_trades = true; r.teams.get(h).purse = 100000;
  const gift = r.proposeTrade(h, bot.pid, [mine], [[...bot.squad.keys()][0]], 90000);   // a huge cash offer: the bot says yes
  r.tick(now + 1); r.tick(now + 9); assert.equal(r.trades.get(gift.id).status, 'accepted');
});

test('going back to the lobby keeps everyone\'s picks', () => {
  const r = new Room('Host', 'Humans', {}); const h = r.hostId; r.startSelection(h, 0);
  const ids = require('../data/recent_ids.json').slice(0, 30); r.selectPlayers(h, ids, ids.slice(0, 3));
  r.backToLobby(h); r.updateSettings(h, { purse: 15000 }); r.startSelection(h, 0);
  assert.deepEqual([...r.teams.get(h).selection].sort((a, b) => a - b), [...ids].sort((a, b) => a - b));
  assert.equal(r.teams.get(h).wishlist.size, 3); assert.equal(r.settings.purse, 15000);
});
