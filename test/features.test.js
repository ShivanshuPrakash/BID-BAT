'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Room } = require('../src/engine');
function start() {
  const r = new Room('ABCDE', 'Host', 'A', 'red', { squad_size: 12, surprise: true }), h = r.hostId, b = r.addTeam('B', 'B', 'blue').pid, c = r.addTeam('C', 'C', 'green').pid;
  r.updateSettings(h, { squad_size: 12, surprise: true }); r.startSelection(h, 0); const ids = r.view(h, 0).players.map((p) => p.id).slice(0, 60);
  r.selectPlayers(h, ids); for (const p of [h, b, c]) r.setReady(p, true); r.startAuction(h, 0);
  return { r, h, b, c };
}
const win = (r, pid) => { r.mystery.add(r.current); r.placeBid(pid, 1); r.resolve(2); };
test('a mystery player is hidden until sold; keep, discard and resale', () => {
  const { r, h, b, c } = start(); r.mystery.add(r.current);
  const cur = r.view(b, 0).current; assert.equal(cur.name, 'Mystery Player'); assert.equal(cur.id, 0); assert.equal(cur.rating, undefined);
  const id = r.current, purse = r.teams.get(h).purse;
  win(r, h); assert.equal(r.step, 'mystery'); assert.equal(r.view(b, 2).myst.player.id, id);
  assert.throws(() => r.mysteryAction(b, 'keep', 3));
  r.mysteryAction(h, 'resell', 3); assert.throws(() => r.mysteryAction(h, 'bid', 4));
  r.mysteryAction(b, 'bid', 4); r.mysteryAction(c, 'bid', 5, r.settings.increments[0]); r.mysteryAction(b, 'pass', 6);
  r.tick(7); assert.equal(r.myst.stage, 'offer');
  const price = r.myst.bid; r.mysteryAction(h, 'sell', 8);
  assert.ok(r.teams.get(c).squad.has(id)); assert.ok(!r.teams.get(h).squad.has(id));
  assert.equal(r.teams.get(h).purse, purse - r.settings.base_price + price);
  r.tick(20); const next = r.current, before = r.teams.get(b).purse;
  win(r, b); r.mysteryAction(b, 'discard', 3);
  assert.ok(!r.teams.get(b).squad.has(next)); assert.ok(r.teams.get(b).purse < before);
  assert.ok(r.queue.includes(next), 'a discarded player returns to the pool');
  r.tick(40); const third = r.current; win(r, c); r.tick(100); assert.ok(r.teams.get(c).squad.has(third), 'timeout keeps him');
});
test('trade market lists only owned players and survives a trade', () => {
  const { r, h, b } = start(); r.mystery.clear(); const id = r.current; r.placeBid(h, 1); r.resolve(2);
  assert.throws(() => r.setMarket(b, id, true));
  r.setMarket(h, id, true); assert.equal(r.view(b, 3).market[0].player.id, id);
  r.proposeTrade(b, h, [], [id], 100); r.respondTrade(h, r.view(h, 4).trades[0].id, true);
  assert.equal(r.view(h, 5).market.length, 0);
  assert.equal(r.view(h, 5).trade_log.length, 1);
});
test('a room takes 20 teams, not 21', () => {
  const r = new Room('ABCDF', 'Host', 'T1', 'red');
  for (let i = 2; i <= 20; i++) r.addTeam('p' + i, 'T' + i);
  assert.throws(() => r.addTeam('x', 'T21'), /full/);
});
test('two thirds of the mystery players come early, the rest stay until later', () => {
  for (let k = 0; k < 200; k++) {
    const { r } = start();   // 60 players, 3 teams of 12: the auction is about 36 lots long
    const all = [r.current, ...r.queue], n = r.mystery.size;
    assert.equal(new Set(all).size, 60);
    const at = [...r.mystery].map((id) => all.indexOf(id));
    assert.equal(at.filter((i) => i < 18).length, Math.round(n * 2 / 3), String(at));
    assert.ok(at.every((i) => i >= 0 && i < 36) && at.some((i) => i >= 27), String(at));
  }
});
