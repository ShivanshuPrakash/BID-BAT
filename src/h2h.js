'use strict';
// Head to head: compare two teams from the same IPL numbers as the ratings, and play many simulated matches.
// Model: every player adds or saves runs compared with an average IPL player.
//  - a batter adds (runs above average per 100 balls) x (balls he faces by batting slot, split by phase)
//  - a bowler saves (runs saved per over) x (overs he bowls in each phase)
//  - a team's expected score = league average score + its batting runs - the opponent's bowling runs saved
const fs = require('fs'), path = require('path');
const rating = require('./rating.js'), I = rating._i;

let LEAGUE = {};
try { LEAGUE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'computed.json'), 'utf8')).league || {}; } catch { /* optional */ }
const BASE = (() => { let r = 0, b = 0; for (const y of ['2024', '2025', '2026']) { const l = LEAGUE[y]; if (l && l.bw_balls) { r += l.bw_runs; b += l.bw_balls; } } return b ? Math.round((120 * r / b) * 10) / 10 : 172; })();
const SCALE = 0.62;           // pulls the sum of player effects back to realistic team gaps (calibrated, see test/calibrate_h2h.js)
const SD_INNINGS = 29;        // spread of a T20 innings total
const SHARE = (() => { const a = [0.185, 0.17, 0.15, 0.13, 0.11, 0.09, 0.07, 0.04, 0.025, 0.015, 0.01], t = a.reduce((x, y) => x + y, 0); return a.map((v) => 120 * v / t); })();
const MIX = (i) => (i < 2 ? { pp: 0.55, mid: 0.4, death: 0.05 } : i === 2 ? { pp: 0.25, mid: 0.6, death: 0.15 } : i < 5 ? { pp: 0, mid: 0.7, death: 0.3 } : i < 7 ? { pp: 0, mid: 0.25, death: 0.75 } : { pp: 0, mid: 0.1, death: 0.9 });
const UNC = { data_high: 0.5, data_med: 1.0, data_low: 2.0 };
const r1 = (v) => Math.round(v * 10) / 10;

function batV(p, ph) {
  const d = I.S(p).data;
  if (d) return d.bat[ph] + (d.blend.batV - d.bat.v);
  return (I.sh(p, I.batBase(p)) - 52) / 0.7 + rating.adjDelta(p.id) / 0.7;
}
function bowlV(b, ph) {
  const p = b.p, d = I.S(p).data, qV = (b.q - 52) / 18 * 0.85;
  if (!d) return qV;
  const w = Math.min(1, d.bowl_overs / 30), dv = d.bowl[ph] + (d.blend.bowlV - d.bowl.v);
  return w * dv + (1 - w) * qV;
}

/** What one side contributes, in runs per match compared with an average side. */
function strength(t, cond) {
  const m = cond.m, { xi } = I.lineupOf(t);
  const players = new Map(xi.map((p) => [p.id, { id: p.id, name: p.name, bat: 0, bowl: 0, overs: 0, balls: 0 }]));
  const bat = { open: 0, mid: 0, fin: 0, tail: 0 };
  xi.forEach((p, i) => {
    const grp = I.SLOT_GRP(i), mx = MIX(i), shift = grp === 'tail' ? 0 : (m[grp] || 0) / 0.7;
    let runs = 0; for (const ph of ['pp', 'mid', 'death']) runs += SHARE[i] * mx[ph] * (batV(p, ph) + shift) / 100;
    runs *= SCALE; const e = players.get(p.id); e.bat = runs; e.balls = SHARE[i];
    bat[i < 2 ? 'open' : i < 5 ? 'mid' : i < 8 ? 'fin' : 'tail'] += runs;
  });
  const bowlers = xi.map(I.bowlProfile).filter(Boolean), alloc = I.allocate(bowlers, m);
  const bowl = { pp: 0, mid: 0, death: 0 };
  for (const ph of ['pp', 'mid', 'death']) for (const o of alloc[ph]) {
    let v;
    if (!o.b) v = -0.94; else { v = bowlV(o.b, ph) + ((o.b.kind === 'spin' ? m.spin : m.pace) + (ph === 'death' ? m.death : 0)) / 18; }
    v *= SCALE; bowl[ph] += v;
    if (o.b) { const e = players.get(o.b.p.id); e.bowl += v; e.overs += 1; }
  }
  const unc = Math.sqrt(xi.reduce((s, p) => { const u = UNC[I.S(p).conf] ?? 2.5; return s + u * u; }, 0));
  const noData = xi.filter((p) => !I.S(p).data).map((p) => p.name);
  const batT = bat.open + bat.mid + bat.fin + bat.tail, bowlT = bowl.pp + bowl.mid + bowl.death;
  return { bat: { ...bat, total: batT }, bowl: { ...bowl, total: bowlT }, players: [...players.values()], xi, unc, noData };
}

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

function simulate(sa, sb, n, seed) {
  const r = rng(seed), muA = BASE + sa.bat.total - sb.bowl.total, muB = BASE + sb.bat.total - sa.bowl.total;
  let wa = 0, sumA = 0, sumB = 0; const samples = [];
  for (let k = 0; k < n; k++) {
    const shA = gauss(r) * sa.unc, shB = gauss(r) * sb.unc, d = (shA - shB) / 2;
    const A = Math.max(60, Math.round(muA + d + gauss(r) * SD_INNINGS)), B = Math.max(60, Math.round(muB - d + gauss(r) * SD_INNINGS));
    const aWins = A === B ? r() < 0.5 : A > B; if (aWins) wa++; sumA += A; sumB += B;
    if (samples.length < 5) samples.push({ a: A, b: B, winner: aWins ? 'a' : 'b' });
  }
  return { n, a_win: Math.round(1000 * wa / n) / 10, b_win: Math.round(1000 * (n - wa) / n) / 10, avg_a: r1(sumA / n), avg_b: r1(sumB / n), samples };
}

const ROWS = [
  ['Openers (batting)', (s) => s.bat.open, 'bat', 'runs added per match'],
  ['Middle order (batting)', (s) => s.bat.mid, 'bat', 'runs added per match'],
  ['Finishers (batting)', (s) => s.bat.fin, 'bat', 'runs added per match'],
  ['Lower order (batting)', (s) => s.bat.tail, 'bat', 'runs added per match'],
  ['Powerplay bowling', (s) => s.bowl.pp, 'bowl', 'runs saved per match'],
  ['Middle-overs bowling', (s) => s.bowl.mid, 'bowl', 'runs saved per match'],
  ['Death-overs bowling', (s) => s.bowl.death, 'bowl', 'runs saved per match'],
];

/** a, b: teams with a complete saved XI. Returns the full head-to-head. */
function headToHead(a, b, conditions, n = 2000) {
  const cond = rating.condOf(conditions), sa = strength(a, cond), sb = strength(b, cond);
  // the same two XIs must give the same answer whichever team is picked first: simulate in a fixed order, then mirror
  const key = (t) => [...t.xi].sort((x, y) => x - y).join(',');
  const flip = key(a) > key(b), [f, g] = flip ? [sb, sa] : [sa, sb], [fa, fb] = flip ? [b, a] : [a, b];
  const seed = [...fa.xi, 0, ...fb.xi].reduce((h, x) => (Math.imul(h, 31) + x + 7) | 0, 17);
  let sim = simulate(f, g, n, seed);
  if (flip) sim = { n: sim.n, a_win: sim.b_win, b_win: sim.a_win, avg_a: sim.avg_b, avg_b: sim.avg_a, samples: sim.samples.map((m) => ({ a: m.b, b: m.a, winner: m.winner === 'a' ? 'b' : 'a' })) };
  const rows = ROWS.map(([label, f, kind, unit]) => ({ label, kind, unit, a: r1(f(sa)), b: r1(f(sb)), diff: r1(f(sa) - f(sb)) }));
  rows.push({ label: 'Batting total', kind: 'bat', unit: 'runs added per match', a: r1(sa.bat.total), b: r1(sb.bat.total), diff: r1(sa.bat.total - sb.bat.total), total: true });
  rows.push({ label: 'Bowling total', kind: 'bowl', unit: 'runs saved per match', a: r1(sa.bowl.total), b: r1(sb.bowl.total), diff: r1(sa.bowl.total - sb.bowl.total), total: true });
  const sa_all = sa.bat.total + sa.bowl.total, sb_all = sb.bat.total + sb.bowl.total;
  rows.push({ label: 'Overall strength', kind: 'all', unit: 'runs per match better than an average side', a: r1(sa_all), b: r1(sb_all), diff: r1(sa_all - sb_all), total: true });
  const expA = BASE + sa.bat.total - sb.bowl.total, expB = BASE + sb.bat.total - sa.bowl.total;
  const unc = Math.sqrt(sa.unc ** 2 + sb.unc ** 2) / 2;
  const gap = Math.abs(sim.a_win - 50);
  const verdict = gap < 4 ? 'close' : sim.a_win > 50 ? 'a' : 'b';
  const ev = (s) => s.players.map((p) => ({ ...p, total: p.bat + p.bowl })).sort((x, y) => y.total - x.total);
  const mk = (s, t) => { const byId = new Map(s.xi.map((p) => [p.id, p])); const all = ev(s);
    const card = (e) => { const p = byId.get(e.id); return { id: e.id, name: e.name, bat: r1(e.bat), bowl: r1(e.bowl), total: r1(e.total), overs: e.overs, ev: [...(e.balls >= 8 ? [I.evidenceFor(p, 'bat')] : []), ...(e.overs ? [I.evidenceFor(p, 'bowl')] : [])] }; };
    return { top: all.slice(0, 3).map(card), weak: all.slice(-2).reverse().map(card), no_data: s.noData, unc: r1(s.unc) }; };
  const lead = (sign) => rows.filter((r) => !r.total && r.diff * sign > 0.4).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff)).slice(0, 3).map((r) => ({ label: r.label, diff: r1(Math.abs(r.diff)) }));
  return { a: a.id, b: b.id, conditions: cond.name, base: BASE, rows, sim, expected: { a: r1(expA), b: r1(expB) }, verdict, margin: r1(sa_all - sb_all), unc: r1(unc),
    a_info: mk(sa), b_info: mk(sb), a_leads: lead(1), b_leads: lead(-1) };
}
module.exports = { headToHead, strength, simulate, BASE, SCALE };
