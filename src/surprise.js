'use strict';
/* Surprise mode (mystery players) and the trade market, mixed into Room. */
module.exports = (Room, { P, fail, shuffle }) => {
  const R = Room.prototype;
  // 7-13% of the pool become mystery players, each with the same chance, and about two thirds come up in the first half, the rest later
  R.pickMystery = function (ids) {
    this.mystery = new Set();
    if (!this.settings.surprise) return;
    const places = (this.active().length + this.botsToAdd()) * this.settings.squad_size;
    const total = Math.min(this.queue.length, places), half = Math.max(1, Math.floor(total / 2));
    const n = Math.min(Math.max(1, Math.round(ids.length * (0.07 + Math.random() * 0.06))), Math.ceil(half / 2));
    const chosen = shuffle([...ids]).slice(0, n);
    this.mystery = new Set(chosen);
    const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
    const early = shuffle(range(0, half)).slice(0, Math.round(n * 2 / 3));
    const last = shuffle(range(Math.floor(total * 0.75), total)).slice(0, n > early.length ? 1 : 0);   // one is kept for the closing stretch
    const later = shuffle(range(half, total).filter((k) => !last.includes(k))).slice(0, n - early.length - last.length);
    const slots = new Set([...early, ...later, ...last]);
    const rest = this.queue.filter((i) => !this.mystery.has(i)), queue = [];
    for (let k = 0, m = 0, r = 0; k < this.queue.length; k++) queue.push(slots.has(k) ? chosen[m++] : rest[r++]);
    this.queue = queue;
  };
  R.isHidden = function (id) { return !!(this.mystery?.has(id) && !(this.current === id && this.step !== 'bidding') && !this.soldLog.some((s) => s.player === id)); };
  R.openMystery = function (t, now) {
    this.mystery.delete(this.current);
    this.step = 'mystery';
    this.myst = { player: this.current, owner: t.pid, price: this.bid, stage: 'decide', deadline: now + 25, bid: 0, holder: null, offers: {}, passed: new Set(), now };
  };
  const overFull = (room, t, id) => P(id).overseas && t.overseasCount([...t.squad.keys()].filter((i) => i !== id)) >= room.settings.max_overseas;
  R.closeMystery = function (how, now) {
    const m = this.myst, seller = this.teams.get(m.owner);
    let team = seller, price = m.price, status = 'SOLD';
    if (how === 'keep' && overFull(this, seller, m.player)) how = 'discard';
    if (how === 'sell') { team = this.teams.get(m.holder); price = m.bid; seller.squad.delete(m.player); seller.purse += price; team.purse -= price; team.squad.set(m.player, price); }
    if (how === 'discard') { seller.squad.delete(m.player); status = 'UNSOLD'; this.queue.push(m.player); this.say(`${seller.teamName} discarded ${P(m.player).name}: he is back in the auction pool`); }
    for (const t of [seller, team]) t.xi = t.xi.filter((i) => t.squad.has(i));
    this.result = { player: m.player, status, team: team.teamName, team_id: team.pid, price, returned: how === 'discard' };
    if (status === 'SOLD') this.soldLog.push(this.result);
    this.myst = null; this.step = 'result'; this.nextAt = now + 3;
  };
  R.mysteryAction = function (pid, what, now, inc) {
    const m = this.myst, t = this.teams.get(pid);
    if (!m || this.step !== 'mystery') fail('There is no mystery player to act on');
    if (m.stage === 'resale') {
      if (pid === m.owner || m.passed.has(pid)) fail('You cannot bid on this player');
      if (what === 'pass') { if (m.holder === pid) fail('You hold the highest bid'); m.passed.add(pid); return; }
      if (what !== 'bid') fail('Resale bidding is open');
      if (m.holder === pid) fail('You already hold the highest bid');
      if (m.holder && !this.settings.increments.includes(inc)) fail('Invalid bid increment');
      const amount = m.holder ? m.bid + inc : this.settings.base_price;
      this.checkBidder(t, P(m.player), amount);
      m.bid = amount; m.holder = pid; m.offers[pid] = amount; m.deadline = now + 12; return;
    }
    if (pid !== m.owner) fail('Only the winning team can decide');
    if (m.stage === 'decide') {
      if (what === 'keep') { if (overFull(this, t, m.player)) fail('Overseas limit reached: discard or resell him'); return this.closeMystery('keep', now); }
      if (what === 'discard') return this.closeMystery('discard', now);
      if (what === 'resell') { m.stage = 'resale'; m.deadline = now + 20; return; }
    } else if (what === 'sell') { this.checkBidder(this.teams.get(m.holder), P(m.player), m.bid); return this.closeMystery('sell', now); }
    else if (what === 'hold') return this.closeMystery('keep', now);
    fail('That choice is not available now');
  };
  R.mysteryTick = function (now) {
    const m = this.myst;
    if (m.stage === 'decide' && this.teams.get(m.owner).bot && now >= m.now + 8) { this.closeMystery('keep', now); return true; }
    if (m.stage === 'resale') {
      const rivals = this.active().filter((t) => t.pid !== m.owner && t.pid !== m.holder && !m.passed.has(t.pid));
      if (now >= m.deadline || !rivals.length) {
        if (!m.holder) { m.stage = 'decide'; m.deadline = now + 20; m.now = now; } else { m.stage = 'offer'; m.deadline = now + 20; }
        return true;
      }
      const bot = rivals.find((t) => t.bot), next = m.holder ? m.bid + Math.min(...this.settings.increments) : this.settings.base_price;
      if (bot && next <= m.price * 1.25 && Math.random() < 0.15) { try { this.mysteryAction(bot.pid, 'bid', now, Math.min(...this.settings.increments)); return true; } catch { m.passed.add(bot.pid); } }
      return false;
    }
    if (m.stage === 'offer' && this.teams.get(m.owner).bot) { this.closeMystery(m.bid >= m.price ? 'sell' : 'keep', now); return true; }
    if (now >= m.deadline) { this.closeMystery('keep', now); return true; }
    return false;
  };
  R.setMarket = function (pid, id, on) {
    if (!['auction', 'finished'].includes(this.phase)) fail('Trading opens once the auction starts');
    this.market ||= new Set();
    if (on && (!this.teams.get(pid).squad.has(id) || this.myst?.player === id)) fail('You cannot list this player');
    this.market[on ? 'add' : 'delete'](`${pid}|${id}`);
  };
  R.marketList = function () {
    return [...(this.market || [])].map((k) => { const [pid, id] = k.split('|'); return { team_id: pid, id: Number(id) }; })
      .filter((x) => { const t = this.teams.get(x.team_id); return t && !t.removed && t.squad.has(x.id); });
  };
};
