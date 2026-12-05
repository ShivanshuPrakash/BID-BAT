'use strict';
// Post-auction team grading. Uses ONLY player quality (stats-based profiles in data/stats.json);
// money spent and purse left are deliberately ignored. Never sent to clients before the auction ends.
//
// How a team is judged:
//  - The playing XI is rated slot by slot, in the batting order the owner saved (1-2 openers, 3-5 middle,
//    6-8 finishers, 9-11 tail). A player placed outside his usual role is rated for the slot, not his franchise role.
//  - Bowling is rated by the 20 overs: who bowls the powerplay, middle overs and death, and how many overs of
//    pace and spin the XI really has (all-rounders and part-timers included).
//  - The host's pitch/conditions shift the ratings.
//  - The impact player and the bench are rated separately and do NOT count in the XI score.
const fs = require('fs');
const path = require('path');
let STATS = {};
try { STATS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'stats.json'), 'utf8')); } catch { /* ranking disabled */ }

// ---- ratings computed from real ball-by-ball IPL data (tools/build_stats.py -> data/computed.json) ----
// Runs-above-average numbers are turned into 0-100 ratings (50 = league average). Players without enough IPL
// data keep their older researched rating and are flagged "limited IPL data".
let COMP = {};
try { COMP = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'computed.json'), 'utf8')).players || {}; } catch { /* optional */ }
const PLAYERS_RAW = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'players.json'), 'utf8')); } catch { return []; } })();
// Batting ratings come from "runs added per match in the slot": for each phase (powerplay, middle, death) the batter's runs above an
// average IPL batter per 100 balls (dismissals cost runs, recent seasons count most) are multiplied by the balls a batter in that slot
// normally faces in that phase. That total is then placed on a 0-100 scale for the role: 50 is an average batter, about 65 a good
// regular, 75+ one of the best in the league in that role, 90+ elite. Finishers face few balls, so they need fewer runs to rate highly.
const SLOT_BALLS = (() => { const a = [0.185, 0.17, 0.15, 0.13, 0.11, 0.09, 0.07, 0.04, 0.025, 0.015, 0.01], t = a.reduce((x, y) => x + y, 0); return a.map((v) => 120 * v / t); })();
const SLOT_MIX = (i) => (i < 2 ? { pp: 0.55, mid: 0.4, death: 0.05 } : i === 2 ? { pp: 0.25, mid: 0.6, death: 0.15 } : i < 5 ? { pp: 0, mid: 0.7, death: 0.3 } : i < 7 ? { pp: 0, mid: 0.25, death: 0.75 } : { pp: 0, mid: 0.1, death: 0.9 });
const GROUP_SLOTS = { opening: [0, 1], middle_order: [2, 3, 4], finishing: [5, 6, 7] };
// [runs added per match, rating]
const ANCHORS = {
  opening: [[-2.5, 30], [-1, 42], [0, 52], [1, 58], [2, 64], [3, 70], [4, 76], [5, 84], [6, 90], [8, 95], [9.5, 97]],
  middle_order: [[-2, 35], [-1, 44], [0, 52], [1, 60], [2, 68], [3, 75], [4, 82], [5, 90], [6, 95], [7, 97]],
  finishing: [[-1, 38], [0, 50], [0.8, 58], [1.5, 66], [2, 72], [2.5, 78], [3, 84], [3.5, 90], [4.5, 96]],
};
const fromImpact = (g, x) => {
  const a = ANCHORS[g];
  if (x <= a[0][0]) return Math.max(25, a[0][1] - (a[0][0] - x) * 6);
  for (let k = 0; k < a.length - 1; k++) if (x <= a[k + 1][0]) return a[k][1] + (a[k + 1][1] - a[k][1]) * (x - a[k][0]) / (a[k + 1][0] - a[k][0]);
  return Math.min(98, a[a.length - 1][1] + (x - a[a.length - 1][0]) * 1.5);
};
const slotImpact = (bat, g) => { let t = 0; for (const i of GROUP_SLOTS[g]) for (const ph of ['pp', 'mid', 'death']) t += SLOT_BALLS[i] * SLOT_MIX(i)[ph] * (bat[ph] || 0) / 100; return t / GROUP_SLOTS[g].length; };
const bowl100 = (v) => Math.max(25, Math.min(92, 52 + v * 18));
const kindFromBowl = (b, type) => (/^(OB|LB|SLA|LC|LBG|SLO|OS)$/.test(b || '') || type === 'Spinner' ? 'spin' : 'pace');
// Hand-set correction: Hardik Pandya's IPL bowling numbers undersell him, so his bowling is lifted by a fixed amount
// (runs saved per over). His pace rating goes from 39 to 52. Batting ratings are no longer hand-set: they follow the new model below.
const TUNE = { 'Hardik Pandya': { bowl: 0.737 } };
for (const p of PLAYERS_RAW) {
  const c = COMP[p.id]; if (!c || !c.ipl) continue;
  const tn = TUNE[p.name];
  if (tn && !c._tuned) {
    c._tuned = true;
    for (const [kind, d] of Object.entries(tn)) for (const o of [c[kind], c.career && c.career[kind], c.recent && c.recent[kind]]) {
      if (!o) continue; for (const k of ['v', 'pp', 'mid', 'death']) if (typeof o[k] === 'number') o[k] += d;
    }
  }
  const st = (STATS[p.id] = STATS[p.id] || {});
  const old = st.ratings || {}, r = { allrounder: old.allrounder };
  // Bowling: recent form (decayed by season) is blended with the 2016-26 career for players still active (played 2025 or later).
  const active = c.last >= 2025, cb = c.career.bat, cw = c.career.bowl;
  const proven = { bat: cb.v_balls >= 1500, bowl: cw.v_overs >= 150 };
  // batting: the weighted record already favours recent IPL seasons, so there is no separate career blend
  const wW = !active || cw.v_overs < 40 ? 1 : proven.bowl ? 0.4 : 0.65;
  const bowlV = wW * c.bowl.v + (1 - wW) * cw.v;
  const bat = c.bat, batV = bat.v;
  const bb = c.bat.balls, bo = c.bowl.overs;
  const trend = (a, b, th) => (a == null || b == null ? 'flat' : a - b >= th ? 'up' : b - a >= th ? 'down' : 'flat');
  st.data = { bat_balls: bb, bowl_overs: bo, ovpm: c.ovpm, bfreq: c.bfreq, bat: c.bat, bowl: c.bowl, pos: c.pos, last: c.last, raw: c.raw, x25: c.x25,
    career: c.career, recent: c.recent, series: c.series, proven, usage: c.usage, lines: c.lines, open_share: c.open_share,
    blend: { batV, bowlV, wB: 1, wW, batTrend: trend(c.recent.bat.v, cb.v, 10), bowlTrend: trend(c.recent.bowl.v, cw.v, 0.5), active } };
  if (bb >= 60 && c.pos != null) {
    if (c.pos <= 3.5 || c.open_share >= 0.25) r.opening = fromImpact('opening', slotImpact(bat, 'opening'));
    if (c.pos >= 1.4 && c.pos <= 6.2) r.middle_order = fromImpact('middle_order', slotImpact(bat, 'middle_order'));
    if (c.pos >= 4.2) r.finishing = fromImpact('finishing', slotImpact(bat, 'finishing'));
    if (r.opening == null && r.middle_order == null && r.finishing == null) r.middle_order = fromImpact('middle_order', slotImpact(bat, 'middle_order'));
    // a short IPL record is pulled toward average, so a few big innings cannot make a star
    const rel = Math.min(1, Math.sqrt(bb / 300));
    for (const k of ['opening', 'middle_order', 'finishing']) if (r[k] != null && rel < 1) r[k] = 52 + (r[k] - 52) * rel;
  } else { if (old.opening != null) r.opening = old.opening; if (old.middle_order != null) r.middle_order = old.middle_order; if (old.finishing != null) r.finishing = old.finishing; }
  if (bo >= 6 && c.ovpm * c.bfreq >= 0.6) { r[kindFromBowl(p.bowl, p.type)] = bowl100(bowlV); }
  else { if (old.pace != null && !c.bowl.overs) r.pace = old.pace; if (old.spin != null && !c.bowl.overs) r.spin = old.spin; }
  st.ratings = r;
  st.conf = bb >= 400 || bo >= 60 ? 'data_high' : bb >= 150 || bo >= 25 ? 'data_med' : 'data_low';
}
const SHRINK = { data_high: 1, data_med: 0.95, data_low: 0.75, high: 1, medium: 0.9, low: 0.7 };   // thin data pulls a rating toward the average
const FLOOR = 35;
const CUTS = { S: 57.8, A: 53.4, B: 49.5 };                // calibrated on random squads (see test/calibrate.js)
const WEIGHTS = { open: 16, mid: 18, fin: 12, depth: 8, pace: 16, spin: 10, phases: 12, balance: 8 };

const OFF = { opening: { middle_order: -4, finishing: -7 }, middle_order: { opening: -6, finishing: -8 }, finishing: { middle_order: -5, opening: -12 } };
const GRP_NAME = { opening: 'an opener', middle_order: 'a middle-order batter', finishing: 'a finisher' };
const SLOT_GRP = (i) => (i < 2 ? 'opening' : i < 5 ? 'middle_order' : i < 8 ? 'finishing' : 'tail');

// condition effects, in rating points
const CONDS = [
  { re: /batting-friendly/i, name: 'a dry, hard pitch', m: { opening: 2, middle_order: 2, finishing: 2, pace: -1, spin: -1, death: 0 } },
  { re: /turning/i, name: 'a turning pitch', m: { opening: -1, middle_order: -2, finishing: -1, pace: -3, spin: 5, death: 0 } },
  { re: /green top/i, name: 'a green top', m: { opening: -3, middle_order: -1, finishing: 0, pace: 5, spin: -4, death: 0 } },
  { re: /slow and low/i, name: 'a slow, low pitch', m: { opening: -1, middle_order: 0, finishing: -3, pace: -1, spin: 4, death: 0 } },
  { re: /flat track/i, name: 'a flat, high-scoring track', m: { opening: 3, middle_order: 3, finishing: 3, pace: -2, spin: -2, death: -2 } },
  { re: /swing/i, name: 'humid, swinging conditions', m: { opening: -3, middle_order: -1, finishing: 0, pace: 4, spin: -1, death: 0 } },
  { re: /dew/i, name: 'heavy dew', m: { opening: 0, middle_order: 1, finishing: 1, pace: -2, spin: -4, death: -3 } },
  { re: /overcast/i, name: 'an overcast sky', m: { opening: -2, middle_order: -1, finishing: 0, pace: 3, spin: -1, death: 0 } },
  { re: /hot day/i, name: 'a hot day', m: { opening: 0, middle_order: 0, finishing: 0, pace: -2, spin: 1, death: 0 } },
  { re: /night match/i, name: 'a night match', m: { opening: 0, middle_order: 0, finishing: 0, pace: 1, spin: -1, death: 0 } },
];
const NOMOD = { opening: 0, middle_order: 0, finishing: 0, pace: 0, spin: 0, death: 0 };
const condOf = (text) => { const c = CONDS.find((x) => x.re.test(text || '')); return c ? { name: c.name, m: c.m } : { name: null, m: NOMOD }; };

const S = (p) => STATS[p.id] || {};
const R = (p) => S(p).ratings || {};
const sh = (p, v) => 50 + (v - 50) * (SHRINK[S(p).conf] ?? 0.8);
const clamp = (v) => Math.max(0, Math.min(100, v));
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const r1 = (v) => Math.round(v * 10) / 10;
const short = (t, n = 150) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const dot = (t) => { t = String(t || '').trim(); return t && !/[.!?…]$/.test(t) ? t + '.' : t; };
const verdictOf = (v) => (v >= 66 ? 'Excellent' : v >= 58 ? 'Strong' : v >= 52 ? 'Solid' : v >= 45 ? 'Average' : 'Weak');
const names = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const formWorry = (p) => /poor|struggl|slump|dip\b|inconsistent|indifferent|patchy|unverified|no figures/i.test(S(p).form || '');
const bestRating = (p) => Math.max(0, ...Object.values(R(p)).filter((x) => x != null));

// ---------- batting ----------
const batBase = (p) => {
  if (p.type === 'All-rounder') { const a = R(p).allrounder; return a != null ? 42 + (a - 50) * 0.5 : 40; }
  if (p.type === 'Bowler' || p.type === 'Spinner') return 28;
  return 48;
};
/** Rating of player p batting at 0-based slot i. derived = he has no rating for this slot, so it is estimated. */
function batAt(p, i, m) {
  const grp = SLOT_GRP(i), r = R(p);
  const have = ['opening', 'middle_order', 'finishing'].filter((k) => r[k] != null).map((k) => ({ k, v: sh(p, r[k]) })).sort((a, b) => b.v - a.v);
  const natural = have.length ? have[0].k : null;
  if (grp === 'tail') { const b = have.length ? have[0].v - 12 : batBase(p); return { v: clamp(Math.min(b, 60)), grp, natural, derived: false }; }
  const own = have.find((x) => x.k === grp);
  if (own) return { v: clamp(own.v + m[grp]), grp, natural, derived: false };
  if (have.length) return { v: clamp(have[0].v + (OFF[have[0].k][grp] || -8) + m[grp]), grp, natural, derived: true };
  return { v: clamp(batBase(p) + m[grp]), grp, natural: null, derived: true };
}

// ---------- bowling ----------
const kindOf = (p) => {
  const b = p.bowl || '';
  if (/^(OB|LB|SLA|LC|LBG|SLO|OS)$/.test(b)) return 'spin';
  if (/^(RF|RFM|RM|LF|LFM|LM|MF|RMF|LMF)$/.test(b)) return 'pace';
  if (p.type === 'Spinner') return 'spin';
  if (p.type === 'Bowler') return 'pace';
  return null;
};
function bowlProfile(p) {
  const kind = kindOf(p), r = R(p), s = S(p);
  if (!kind) return null;
  let q = kind === 'spin' ? r.spin : r.pace, overs = 0;
  const dd = s.data, wl = dd ? dd.ovpm * dd.bfreq : null;
  if (p.type === 'Bowler' || p.type === 'Spinner') { overs = 4; q = q ?? 50; }
  else if (dd && wl != null) { if (q == null) q = 45; overs = wl >= 2.5 ? 4 : wl >= 1.6 ? 3 : wl >= 0.8 ? 2 : wl >= 0.5 ? 1 : 0; }
  else if (p.type === 'All-rounder') {
    const a = r.allrounder; if (q == null) q = a != null ? 45 + (a - 50) * 0.4 : 45;
    overs = /batting all-rounder|batter who bowl|part-time/i.test(s.role || '') ? 2 : (a >= 80 && q >= 75 ? 4 : 3);
  } else if (q != null) { overs = 1; }
  if (!overs) return null;
  const txt = ((s.role || '') + ' ' + (s.trump || '') + ' ' + (s.strong || '') + ' ' + (s.summary || '')).toLowerCase();
  return { p, kind, q: sh(p, q), overs, cap: overs,
    pp: /powerplay|new.ball|swing|opening spell/.test(txt), death: /death|yorker|slog/.test(txt), mid: /middle.overs|breaks? partnership|through the middle/.test(txt) };
}
const phaseQ = (b, ph, m) => {
  let q = b.q + (b.kind === 'spin' ? m.spin : m.pace);
  if (b[ph]) q += 6;
  else if (b.kind === 'spin') q += ph === 'death' ? -8 : ph === 'pp' ? -3 : 3;
  else q += ph === 'mid' ? -2 : 0;
  if (ph === 'death') q += m.death;
  return clamp(q);
};
/** Spread 20 overs across bowlers: death first, then powerplay, then middle. Max 4 overs each, 2 in powerplay, 2 at death. */
function allocate(bowlers, m) {
  const left = new Map(bowlers.map((b) => [b, b.cap]));
  const out = { death: [], pp: [], mid: [] };
  for (const [ph, n, cap] of [['death', 5, 2], ['pp', 6, 2], ['mid', 9, 4]]) {
    const used = new Map();
    for (let k = 0; k < n; k++) {
      const c = bowlers.filter((b) => left.get(b) > 0 && (used.get(b) || 0) < cap).sort((a, b) => phaseQ(b, ph, m) - phaseQ(a, ph, m))[0];
      if (!c) { out[ph].push({ b: null, q: FLOOR }); continue; }
      left.set(c, left.get(c) - 1); used.set(c, (used.get(c) || 0) + 1); out[ph].push({ b: c, q: phaseQ(c, ph, m) });
    }
  }
  return out;
}

// ---------- text helpers ----------
const lc = (t) => String(t || '').replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase());
/** One clear sentence about what the player is good at / bad at; very short profile fragments are turned into sentences. */
const trumpBody = (p) => { const t = String(S(p).trump || '').trim(); if (!t) return ''; return t.length < 28 ? `known for ${lc(t)}.` : dot(short(t)); };
const trumpOf = (p, nm) => { const b = trumpBody(p); return b ? `${nm}: ${b}` : ''; };
const spotOf = (p, nm) => { const t = String(S(p).spot || '').trim(); if (!t) return ''; return t.length < 28 ? `${nm}: ${lc(t)} is the known weak point.` : `${nm}: ${dot(short(t))}`; };
const pm = (v, d = 0) => (v >= 0 ? '+' : '') + v.toFixed(d);
function dataNotes(p, rating, o) {
  const d = S(p).data, nm = p.name, pros = [], cons = [];
  if (!d || o.derived) return null;
  if (o.slot != null && o.slot < 8 && d.bat_balls >= 60) {
    const b = d.bat, role = o.slot < 2 ? 'opening' : o.slot < 5 ? 'middle' : 'finishing';
    const best = ['pp', 'mid', 'death'].map((k) => [k, b[k], k === 'pp' ? 'the powerplay' : k === 'mid' ? 'the middle overs' : 'the death overs']).filter((x) => b[x[0] + '_balls'] >= 40).sort((x, y) => y[1] - x[1]);
    if (b.v >= 15) pros.push(`${nm} (${Math.round(rating)}): scores about ${Math.round(b.v)} runs more than an average IPL batter per 100 balls${best.length ? `, best in ${best[0][2]}` : ''} (recent seasons weighted most).`);
    else if (b.v <= -5 && rating < 56) cons.push(`${nm} (${Math.round(rating)}): scores about ${Math.round(-b.v)} runs fewer than an average IPL batter per 100 balls; weak for a ${role} slot.`);
    if (best.length > 1 && best[best.length - 1][1] <= -12 && b.v < 25) cons.push(`${nm}: struggles in ${best[best.length - 1][2]} (${Math.round(best[best.length - 1][1])} per 100 balls).`);
  }
  if (d.bat_balls < 120 && d.bowl_overs < 20) cons.push(`${nm}: limited IPL data (${d.bat_balls} balls faced, ${Math.round(d.bowl_overs)} overs bowled in the weighted record), so the rating is cautious.`);
  return { pros, cons };
}
function playerNotes(p, rating, o) {
  const dn = dataNotes(p, rating, o);
  if (dn) return dn;
  const s = S(p), pros = [], cons = [], nm = p.name;
  if (o.derived) {
    if (o.natural) cons.push(`${nm} is usually ${GRP_NAME[o.natural]}. At No. ${o.slot + 1} his rating (${Math.round(rating)}) is an estimate of how he fits this role, not his franchise record.`);
    else cons.push(`${nm} is a bowler first; at No. ${o.slot + 1} he is rated ${Math.round(rating)} as a batter.`);
    if (o.bowl && rating >= 50) pros.push(`${nm} adds hitting at No. ${o.slot + 1} and still bowls, the classic way to build batting depth without losing an over.`);
  } else if (rating >= 72 && s.trump) pros.push(`${nm} (${Math.round(rating)}): ${trumpBody(p)}`);
  else if (rating >= 64) pros.push(`${nm} (${Math.round(rating)}): reliable for this role.`);
  if (!o.derived && s.spot && rating < 80) cons.push(spotOf(p, nm));
  else if (!o.derived && rating < 60) cons.push(`${nm} (${Math.round(rating)}) is below the level of a strong side at this spot.`);
  if (formWorry(p)) cons.push(`${nm}: recent form is a worry. ${dot(short(s.form, 140))}`);
  if (s.conf === 'low' || !COMP[p.id]?.ipl) cons.push(`${nm}: limited IPL data, so this rating is cautious.`);
  return { pros, cons };
}
function condLine(c, key, label) {
  const d = c.m[key]; if (!d || !c.name) return null;
  return { good: d > 0, text: `${c.name[0].toUpperCase()}${c.name.slice(1)} ${d > 0 ? 'helps' : 'hurts'} the ${label} (${d > 0 ? '+' : ''}${d}).` };
}
function section(key, label, score, players, pros, cons, paragraph) {
  if (!pros.length) pros = ['Nothing stands out as a clear strength here.'];
  if (!cons.length) cons = ['No obvious weakness.'];
  return { key, label, score: r1(score), w: WEIGHTS[key], verdict: verdictOf(score), summary: paragraph, pros, cons, players };
}


// ---------- evidence shown under each section: real figures, overall (2016-26) vs last 3 seasons (2024-26) ----------
const bandBat = (v) => (v >= 25 ? 'elite' : v >= 12 ? 'strong' : v >= 0 ? 'around average' : v >= -12 ? 'below average' : 'poor');
const bandBowl = (v) => (v >= 1.2 ? 'elite' : v >= 0.5 ? 'strong' : v >= -0.3 ? 'around average' : v >= -1 ? 'below average' : 'poor');
// ---------- "why this rating": plain sentences built from the same numbers the rating uses ----------
const sgn1 = (v, d = 0) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d);
const adjNote = (p) => (CUR_ADJ && CUR_ADJ.get(p.id) && CUR_BASE && CUR_BASE.has(p.id) ? [`Adjusted by your group: ${Math.round(CUR_BASE.get(p.id))} to ${Math.round(CUR_BASE.get(p.id) + CUR_ADJ.get(p.id))} (${sgn1(CUR_ADJ.get(p.id))} points). The numbers below are the original IPL record; the group agreed this change before the auction.`] : []);
const GLBL = { opening: 'opener', middle_order: 'middle-order batter', finishing: 'finisher' };
function whyBat(p) {
  const d = S(p).data, r = R(p), out = adjNote(p);
  if (!d) return [`${p.name}: very little IPL data, so the rating comes from an older researched profile and is cautious.`];
  const lines = (d.lines || []).filter((l) => l.balls >= 30).slice(-3);
  if (lines.length) out.push('Recent IPL seasons: ' + lines.map((l) => `${l.y}: ${l.runs} runs, strike rate ${Math.round(100 * l.runs / l.balls)}, average ${l.outs ? (l.runs / l.outs).toFixed(1) : 'not out'} (${l.outs} dismissal${l.outs === 1 ? '' : 's'})`).join('; ') + '. Average is runs divided by times out.');
  const ph = [['pp', 'powerplay'], ['mid', 'middle overs'], ['death', 'death overs']].filter(([k]) => (d.bat[k + '_balls'] || 0) >= 40);
  if (ph.length) out.push('Against an average IPL batter, per 100 balls (dismissals cost runs): ' + ph.map(([k, n]) => `${n} ${sgn1(d.bat[k])}`).join(', ') + '.');
  const u = d.usage;
  if (u && (u.pp + u.mid + u.death) > 0) out.push(`A normal innings: about ${Math.round(u.pp + u.mid + u.death)} balls (${Math.round(u.pp)} in the powerplay, ${Math.round(u.mid)} in the middle, ${Math.round(u.death)} at the death).`);
  const roles = ['opening', 'middle_order', 'finishing'].filter((k) => r[k] != null);
  if (roles.length) out.push('Rating by role: ' + roles.map((k) => `${GLBL[k]} ${Math.round(r[k])} (about ${sgn1(slotImpact(d.bat, k), 1)} runs per match over an average batter in that slot)`).join('; ') + '. The XI uses the role of the slot he bats in.');
  if (d.bat_balls < 250) out.push(`Limited IPL record (${Math.round(d.bat_balls)} weighted balls), so the numbers are pulled toward average.`);
  out.push('How it is built: recent seasons count most (this season fully, last season about 45%, the one before about 20%), so one old good or bad year matters little. 50 is an average batter, about 65 a good regular, 75 and above one of the best in that role, 90 and above elite.');
  return out;
}
function whyBowl(p) {
  const d = S(p).data, k = kindOf(p), q = k ? R(p)[k] : null, out = adjNote(p);
  if (!d) return [`${p.name}: very little IPL data, so the rating comes from an older researched profile and is cautious.`];
  const w = d.recent && d.recent.bowl;
  if (w && w.overs) out.push(`Last 3 IPL seasons: ${w.mat} matches, ${Math.round(w.overs)} overs, economy ${w.econ}, ${w.wkts} wickets${w.avg ? `, bowling average ${w.avg}` : ''}.`);
  const ph = [['pp', 'powerplay'], ['mid', 'middle overs'], ['death', 'death overs']].filter(([x]) => (d.bowl[x + '_overs'] || 0) >= 8);
  if (ph.length) out.push('Runs saved per over against an average IPL bowler (wickets count as runs saved): ' + ph.map(([x, n]) => `${n} ${sgn1(d.bowl[x], 1)}`).join(', ') + '.');
  if (q != null) out.push(`${k === 'spin' ? 'Spin' : 'Pace'} bowling rating ${Math.round(q)}. 50 is an average bowler, 65 a good one, 80 and above elite.`);
  if (d.bowl_overs < 40) out.push(`Limited bowling record (${Math.round(d.bowl_overs)} weighted overs), so the rating is pulled toward average.`);
  return out;
}
// ---------- group-agreed rating changes (a room can raise or lower a player by up to 10 points) ----------
// Within withAdjust() every rating function sees the changed numbers: slot / bowling ratings move by the same amount, and the
// per-phase run numbers that head to head uses move by the matching amount, so rankings and head to head agree.
let CUR_ADJ = null, CUR_BASE = null;
const ROLE_KEYS = ['opening', 'middle_order', 'finishing', 'pace', 'spin', 'allrounder'];
function batShiftV(r, delta) {                     // runs per 100 balls that match a rating change in his main batting role
  let g = null, best = -1;
  for (const k of ['opening', 'middle_order', 'finishing']) if (r[k] != null && r[k] > best) { best = r[k]; g = k; }
  if (!g) return 0;
  const a = ANCHORS[g]; let seg = a.length - 2;
  for (let i = 0; i < a.length - 1; i++) if (best <= a[i + 1][1]) { seg = i; break; }
  const perRun = (a[seg + 1][1] - a[seg][1]) / (a[seg + 1][0] - a[seg][0]);          // rating points per run per match
  let use = 0; for (const i of GROUP_SLOTS[g]) for (const ph of ['pp', 'mid', 'death']) use += SLOT_BALLS[i] * SLOT_MIX(i)[ph] / 100;
  use /= GROUP_SLOTS[g].length;
  return delta / perRun / use;
}
function withAdjust(adj, fn) {
  if (!adj || !adj.size) return fn();
  const saved = []; CUR_ADJ = adj; CUR_BASE = new Map();
  try {
    for (const [id, delta] of adj) {
      const st = STATS[id]; if (!st || !st.ratings || !delta) continue;
      saved.push([st, st.ratings, st.data]);
      CUR_BASE.set(Number(id), Math.max(0, ...Object.values(st.ratings).filter((x) => x != null)));
      const r = {}; for (const k of Object.keys(st.ratings)) r[k] = st.ratings[k] == null || !ROLE_KEYS.includes(k) ? st.ratings[k] : Math.max(20, Math.min(99, st.ratings[k] + delta));
      const d = st.data;
      if (d) {
        const dv = batShiftV(st.ratings, delta), hasBowl = st.ratings.pace != null || st.ratings.spin != null, db = hasBowl ? delta / 18 : 0;
        const sh2 = (o, x, keys) => { const n = { ...o }; for (const k of keys) if (typeof n[k] === 'number') n[k] += x; return n; };
        st.data = { ...d, bat: sh2(d.bat, dv, ['v', 'pp', 'mid', 'death']), bowl: sh2(d.bowl, db, ['v', 'pp', 'mid', 'death']), blend: { ...d.blend, batV: d.blend.batV + dv, bowlV: d.blend.bowlV + db } };
      }
      st.ratings = r;
    }
    return fn();
  } finally { for (const [st, ra, da] of saved) { st.ratings = ra; st.data = da; } CUR_ADJ = null; CUR_BASE = null; }
}
const adjDelta = (id) => (CUR_ADJ && CUR_ADJ.get(Number(id))) || 0;
const adjustable = (id) => !!(STATS[id] && STATS[id].ratings && ROLE_KEYS.some((k) => STATS[id].ratings[k] != null));
const baseRating = (id) => (CUR_BASE && CUR_BASE.has(Number(id)) ? Math.round(CUR_BASE.get(Number(id))) : adjustable(id) ? Math.round(Math.max(0, ...ROLE_KEYS.map((k) => STATS[id].ratings[k]).filter((x) => x != null))) : null);

function evidenceFor(p, kind) {
  const d = S(p).data;
  if (!d) return { id: p.id, name: p.name, kind, limited: true, why: kind === 'bowl' ? whyBowl(p) : whyBat(p), text: `${p.name}: limited IPL data, so the rating leans on the older researched profile and is cautious.` };
  const bl = d.blend, rc = d.recent, cr = d.career;
  const bowlKind = kind === 'bowl';
  const cV = bowlKind ? cr.bowl.v : cr.bat.v, rV = bowlKind ? rc.bowl.v : rc.bat.v;
  const band = bowlKind ? bandBowl : bandBat, trend = bowlKind ? bl.bowlTrend : bl.batTrend;
  const cSmall = bowlKind ? cr.bowl.v_overs < 40 : cr.bat.v_balls < 300, rSmall = bowlKind ? rc.bowl.v_overs < 15 : rc.bat.v_balls < 100;
  const prov = bowlKind ? d.proven.bowl : d.proven.bat;
  const share = Math.round((1 - (bowlKind ? bl.wW : bl.wB)) * 100);
  let verdict;
  if (!bl.active) verdict = 'Not active in the last two IPL seasons, so only recent form counts and his old reputation has faded.';
  else if (cSmall) verdict = rSmall ? 'Very little IPL data, so the rating is cautious.' : 'Short IPL record, rated mainly on the last 3 seasons.';
  else if (prov && cV > (bowlKind ? 0.8 : 12) && trend === 'down') verdict = `Proven match winner over a long career. The last 3 seasons are a drop, so he is rated a little lower, but the long record keeps him high .`;
  else if (prov && cV > (bowlKind ? 0.8 : 12)) verdict = `Proven match winner: strong over the whole career and still delivering recently.`;
  else if (trend === 'up' && !rSmall && rV < (bowlKind ? -0.3 : 0)) verdict = 'Improving on his career, but the last 3 seasons are still below the league average.';
  else if (trend === 'up' && !rSmall) verdict = `Rising. The last 3 seasons are clearly better than his career, so current form lifts his rating${cSmall ? '' : ``}.`;
  else if (trend === 'down') verdict = 'Dropping. The last 3 seasons are below his career level, so he is rated lower than his reputation.';
  else if (/below|poor/.test(band(cV)) && /below|poor/.test(band(rV))) verdict = 'Below the league average in both periods, so he is rated low for this role.';
  else verdict = cV >= (bowlKind ? 0.5 : 12) ? 'Consistent: career and recent form tell the same story.' : 'Steady, around the league level over both periods.';
  let trendOut = trend;
  if (!bowlKind && bl.active) {                       // batting: compare the latest season with his weighted record
    const ser = d.series.filter((x) => x.bat != null && x.balls >= 60), lastS = ser[ser.length - 1];
    if (lastS && lastS.y >= 2025) {
      const diff = lastS.bat - bl.batV;
      if (diff >= 8) { trendOut = 'up'; verdict = `${lastS.y} was better than his usual level (${sgn1(lastS.bat)} against ${sgn1(bl.batV)} runs per 100 balls), which lifts the rating.`; }
      else if (diff <= -8) { trendOut = 'down'; verdict = `${lastS.y} was weaker than his usual level (${sgn1(lastS.bat)} against ${sgn1(bl.batV)} runs per 100 balls), which pulls the rating down.`; }
      else { trendOut = 'flat'; verdict = `Steady: ${lastS.y} was close to his usual level (${sgn1(lastS.bat)} against ${sgn1(bl.batV)} runs per 100 balls).`; }
    }
  }
  const c = { bat: cr.bat, bowl: cr.bowl }, r = { bat: rc.bat, bowl: rc.bowl };
  return { id: p.id, name: p.name, kind, why: bowlKind ? whyBowl(p) : whyBat(p), rating: Math.round(bowlKind ? (R(p)[kindOf(p)] ?? 0) : bestRating(p)), verdict, trend: trendOut, proven: prov,
    overall: { v: cV, ...(bowlKind ? c.bowl : c.bat), band: band(cV) }, recent: { v: rV, ...(bowlKind ? r.bowl : r.bat), band: band(rV) },
    series: d.series.map((x) => ({ y: x.y, v: bowlKind ? x.bowl : x.bat })) };
}

// ---------- the grade ----------
function lineupOf(t) {
  const byId = new Map(t.squad.map((p) => [p.id, p]));
  if (t.xi && t.xi.length === 11 && t.xi.every((i) => byId.has(i))) {
    const imp = t.impact != null ? byId.get(t.impact) || null : null, impB = t.impact_bowl != null ? byId.get(t.impact_bowl) || null : null;
    return { xi: t.xi.map((i) => byId.get(i)), imp, impB,
      bench: t.squad.filter((p) => !t.xi.includes(p.id) && (!imp || p.id !== imp.id) && (!impB || p.id !== impB.id)), full: true };
  }
  // team not complete: grade the squad as it stands, best players first, no impact or bench
  const xi = [...t.squad].sort((a, b) => bestRating(b) - bestRating(a)).slice(0, 11);
  return { xi, imp: null, impB: null, bench: [], full: false };
}

function gradeTeam(t, cond) {
  const c = cond || condOf('');
  const m = c.m;
  const { xi, imp, impB, bench, full } = lineupOf(t);
  const slots = xi.map((p, i) => ({ p, i, ...batAt(p, i, m) }));
  const bowlers = xi.map(bowlProfile).filter(Boolean);
  const bp = (p) => bowlers.find((b) => b.p.id === p.id);

  // --- batting sections by slot group
  const grpSection = (key, label, from, to, grpKey, role) => {
    const sl = slots.slice(from, to);
    if (!sl.length) return section(key, label, FLOOR, [], [], ['The XI has no player in this role.'], `Nobody is placed at ${role}.`);
    const score = avg(sl.map((x) => x.v));
    const pros = [], cons = [];
    for (const x of sl) {
      const n = playerNotes(x.p, x.v, { derived: x.derived, natural: x.natural, slot: x.i, bowl: !!bp(x.p) });
      pros.push(...n.pros); cons.push(...n.cons);
    }
    if (sl.length > 1 && sl.every((x) => x.v >= 72)) pros.unshift(`${sl.length === 2 ? 'Both' : 'All ' + sl.length} are high-quality for ${role}.`);
    if (score < 56) cons.unshift('This group is below the level of a strong side. Winning teams usually have at least one genuinely elite batter here.');
    const cl = condLine(c, grpKey, label.toLowerCase()); if (cl) (cl.good ? pros : cons).push(cl.text);
    const lead = sl.map((x) => `${x.p.name} (${Math.round(x.v)})`);
    return section(key, label, score, sl.map((x) => x.p.name), pros, cons,
      `${names(lead)} ${sl.length > 1 ? 'are' : 'is'} placed at ${role}. ${verdictOf(score)} for this role${c.name ? ` on ${c.name}` : ''}.`);
  };
  const open = grpSection('open', 'Openers', 0, 2, 'opening', 'No. 1 and 2');
  const mid = grpSection('mid', 'Middle order', 2, 5, 'middle_order', 'No. 3 to 5');
  const fin = grpSection('fin', 'Hitting and finishing', 5, 8, 'finishing', 'No. 6 to 8');

  // --- batting depth
  const real = slots.slice(0, 9).filter((x) => x.v >= 55);
  const depthScore = [40, 40, 40, 44, 52, 62, 72, 82, 90, 96][Math.min(real.length, 9)];
  const dp = [], dc = [];
  if (real.length >= 7) dp.push(`${real.length} proper batters in the first 9 spots; the tail is short.`);
  else if (real.length === 6) dp.push('6 proper batters in the first 9 spots is workable.');
  if (slots[7] && slots[7].v >= 55) dp.push(`${slots[7].p.name} at No. 8 means the lower order can still score.`);
  if (real.length <= 5) dc.push(`Only ${real.length} proper batters in the first 9 spots. If the top order fails, the innings collapses.`);
  if (slots[6] && slots[6].v < 50) dc.push(`${slots[6].p.name} at No. 7 is a bowler more than a batter, so the order thins out early.`);
  const depth = section('depth', 'Batting depth', depthScore, slots.slice(5, 9).map((x) => x.p.name), dp, dc,
    `${real.length} batters rated 55 or above among the first 9 slots. ${depthScore >= 72 ? 'The side can keep attacking late.' : depthScore >= 56 ? 'Depth is acceptable.' : 'Depth is a real risk.'}`);

  // --- bowling
  const pace = bowlers.filter((b) => b.kind === 'pace'), spin = bowlers.filter((b) => b.kind === 'spin');
  const oversOf = (arr) => arr.reduce((a, b) => a + b.overs, 0);
  const wq = (arr, mod) => { const o = oversOf(arr); return o ? arr.reduce((a, b) => a + (b.q + mod) * b.overs, 0) / o : FLOOR; };
  const bowlSection = (key, arr, mod, need, kindWord) => {
    const o = oversOf(arr); let score = wq(arr, mod);
    const pros = [], cons = [];
    for (const b of arr.slice().sort((a, z) => z.q - a.q)) {
      const q = clamp(b.q + mod), s = S(b.p), ov = `${b.overs} ${b.overs === 1 ? 'over' : 'overs'}`;
      if (q >= 72 && s.trump) pros.push(`${b.p.name} (${Math.round(q)}, ${ov}): ${trumpBody(b.p)}`);
      else if (q >= 64) pros.push(`${b.p.name} (${Math.round(q)}, ${ov}): dependable ${kindWord} option.`);
      if (b.p.type !== 'All-rounder' && b.p.type !== 'Batsman' && s.spot && q < 82) cons.push(spotOf(b.p, b.p.name));
      else if (q < 58) cons.push(`${b.p.name} (${Math.round(q)}) is below the standard needed to bowl ${ov}.`);
      if (formWorry(b.p)) cons.push(`${b.p.name}: recent form is a worry. ${dot(short(s.form, 140))}`);
    }
    if (o < need) score -= (need - o) * (key === 'spin' ? 6 : 2.5);
    if (key === 'spin') {
      if (!o) { score = 35; cons.unshift('No spin at all. Twenty overs of pace is risky when the ball grips or the middle overs need controlling.'); }
      else if (o >= 8) pros.push(`${o} spin overs gives real control of the middle overs.`);
      else if (o >= 4) pros.push(`${o} spin overs from ${names(arr.map((b) => b.p.name))}. One quality spinner plus part-time overs is how most IPL sides play, and a second spin option can come in as the impact player.`);
      if (o > 0 && o < 4) cons.push(`Only ${o} spin ${o === 1 ? 'over' : 'overs'} in total, not enough to control the middle phase.`);
      if (c.m.spin >= 4 && o < 8) { score -= (8 - o) * 1.5; cons.push(`${c.name[0].toUpperCase()}${c.name.slice(1)} suits spin, but the XI has only ${o} spin overs; the impact player must cover this.`); }
    } else if (o < need) cons.unshift(`Only ${o} overs of pace; ${need} are needed to cover the new ball and death properly.`);
    else if (o >= 16) cons.push(`${o} overs of pace leaves little spin variety.`);
    const cl = condLine(c, kindWord, `${kindWord} attack`); if (cl) (cl.good ? pros : cons).push(cl.text);
    score = clamp(score);
    return section(key, key === 'spin' ? 'Spin attack' : 'Pace attack', score, arr.map((b) => b.p.name), pros, cons,
      arr.length ? `${names(arr.map((b) => `${b.p.name} (${b.overs})`))}: ${o} overs. ${verdictOf(score)} ${kindWord} attack${c.name ? ` on ${c.name}` : ''}.` : `No ${kindWord} bowlers in the XI.`);
  };
  const paceS = bowlSection('pace', pace, m.pace, 8, 'pace');
  const spinS = bowlSection('spin', spin, m.spin, 4, 'spin');

  // phases
  const al = allocate(bowlers, m);
  const ph = (k) => ({ q: avg(al[k].map((x) => x.q)), who: names([...new Set(al[k].filter((x) => x.b).map((x) => x.b.p.name))]), gap: al[k].filter((x) => !x.b).length });
  const P = { pp: ph('pp'), mid: ph('mid'), death: ph('death') };
  const phScore = P.pp.q * 0.38 + P.mid.q * 0.32 + P.death.q * 0.30;
  const pPros = [], pCons = [];
  for (const [k, label, ov] of [['pp', 'Powerplay (overs 1-6)', 6], ['mid', 'Middle overs (7-15)', 9], ['death', 'Death overs (16-20)', 5]]) {
    const x = P[k];
    if (x.gap) pCons.push(`${label}: ${x.gap} of ${ov} overs have nobody suitable to bowl them.`);
    if (x.q >= 70) pPros.push(`${label}: ${x.who} (${Math.round(x.q)}). Real wicket-taking potential.`);
    else if (x.q < 58) pCons.push(`${label}: ${x.who || 'nobody'} (${Math.round(x.q)}). This phase will leak runs.`);
    else pPros.push(`${label}: ${x.who} (${Math.round(x.q)}). Serviceable.`);
  }
  const phases = section('phases', 'Bowling by phase', phScore, [], pPros, pCons,
    `Powerplay ${Math.round(P.pp.q)}, middle ${Math.round(P.mid.q)}, death ${Math.round(P.death.q)}. Rated by who bowls each over, with a 4-over cap per bowler and at most 2 in the powerplay and at death.`);

  // --- balance
  const keeper = xi.find((p) => p.wicketkeeper);
  const allr = xi.filter((p) => p.type === 'All-rounder'), opts = bowlers.filter((b) => b.overs >= 2).length;
  const bats = slots.slice(0, 7).filter((x) => x.v >= 55).length;
  let bal = 50; const bPros = [], bCons = [];
  if (keeper) { bal += 8; bPros.push(`${keeper.name} keeps wicket.`); } else { bal -= 14; bCons.push('No wicketkeeper in the XI.'); }
  if (opts >= 5) { bal += 14; bPros.push(`${opts} bowlers can bowl 2 or more overs, so the 20 overs are covered without hiding anyone.`); }
  else { bal -= (5 - opts) * 8; bCons.push(`Only ${opts} bowlers can bowl 2 or more overs. One bad day and there is nobody to turn to.`); }
  if (allr.length >= 2 && allr.length <= 4) { bal += 12; bPros.push(`${allr.length} all-rounders (${names(allr.map((p) => p.name))}) give the captain flexibility.`); }
  else if (allr.length === 0) { bal -= 6; bCons.push('No all-rounder in the XI, so the balance between bat and ball is rigid.'); }
  else if (allr.length > 4) bCons.push(`${allr.length} all-rounders can dilute quality in both departments.`);
  if (bats >= 5) { bal += 6; bPros.push(`${bats} proper batters in the first 7.`); } else { bal -= (5 - bats) * 5; bCons.push(`Only ${bats} proper batters in the first 7.`); }
  const os = xi.filter((p) => p.overseas).length;
  if (os === 4) bPros.push('All 4 overseas places are used.'); else bCons.push(`${os} overseas ${os === 1 ? 'player' : 'players'} in the XI; ${4 - os} overseas ${4 - os === 1 ? 'place is' : 'places are'} unused.`);
  const balS = section('balance', 'Team balance', clamp(bal), [], bPros, bCons,
    `${keeper ? 'Keeper in place' : 'No keeper'}, ${opts} bowling options of 2+ overs, ${allr.length} all-rounder${allr.length === 1 ? '' : 's'}. ${verdictOf(clamp(bal))} balance.`);

  const cats = [open, mid, fin, depth, paceS, spinS, phases, balS];
  const total = cats.reduce((a, x) => a + x.score * x.w, 0) / cats.reduce((a, x) => a + x.w, 0);
  const score = r1(total);
  const tier = score >= CUTS.S ? 'S' : score >= CUTS.A ? 'A' : score >= CUTS.B ? 'B' : 'C';

  // --- impact players (not part of the XI score). If you bat first the impact player comes on when you field
  // (judged mostly as a bowler); if you bowl first he comes on when you chase (judged mostly as a batter).
  const gradeImpact = (pl, scen) => {
    const when = scen === 'bat' ? 'If you bat first' : 'If you bowl first';
    if (!pl) return { scenario: scen, score: 0, verdict: 'None chosen', name: null, summary: `${when}: no impact player was chosen, so the team has no way to change the game.`, pros: [], cons: ['A free substitution is wasted.'] };
    const bpI = bowlProfile(pl), kindI = bpI ? bpI.kind : null;
    const batBest = Math.max(...['opening', 'middle_order', 'finishing'].map((k) => (R(pl)[k] != null ? sh(pl, R(pl)[k]) + m[k] : 0)), batBase(pl));
    const bowlBest = bpI ? clamp(bpI.q + (kindI === 'spin' ? m.spin : m.pace)) : 0;
    const wantBowl = scen === 'bat', skill = wantBowl ? bowlBest : batBest, other = wantBowl ? batBest : bowlBest;
    const role = wantBowl ? (kindI ? kindI + ' bowler' : 'bowler') : 'batter';
    const pros = [], cons = [], s = S(pl);
    let fit = 0;
    if (wantBowl) {
      const weakest = [['pace', paceS.score], ['spin', spinS.score]].sort((a, z) => a[1] - z[1])[0];
      if (kindI === weakest[0] && bowlBest >= 60) { fit += 9; pros.push(`Fills the weakest part of the attack: ${kindI} bowling.`); }
      if (kindI === 'spin' && c.m.spin >= 4) { fit += 6; pros.push(`Brings extra spin on ${c.name}, exactly the swap a captain makes.`); }
      if (kindI === 'pace' && c.m.pace >= 3) { fit += 5; pros.push(`Brings extra pace on ${c.name}.`); }
      if (kindI === 'spin' && c.m.spin <= -3) { fit -= 4; cons.push(`${c.name[0].toUpperCase()}${c.name.slice(1)} does not help spin, so a spinner is a less useful choice.`); }
    } else {
      const weak = avg([fin.score, depth.score]);
      if (weak < 62 && batBest >= 62) { fit += 9; pros.push('Fills the weakest part of the batting: late hitting and depth.'); }
      if (/dry, hard|flat|dew/.test(c.name || '') && batBest >= 68) { fit += 3; pros.push(`A hitter is useful on ${c.name}.`); }
    }
    if (skill + 8 < other) { fit -= 8; cons.push(`${pl.name} is better as a ${wantBowl ? 'batter' : 'bowler'}, which is not what this situation needs.`); }
    if (skill >= 70 && s.trump) pros.push(trumpOf(pl, pl.name));
    if (s.spot) cons.push(spotOf(pl, pl.name));
    if (formWorry(pl)) cons.push(`${pl.name}: recent form is a worry. ${dot(short(s.form, 140))}`);
    if (!pros.length) pros.push(`${pl.name} is a usable ${role} (${Math.round(skill)}), but he does not fix a specific gap.`);
    const sc = clamp(skill + fit);
    return { scenario: scen, score: r1(sc), verdict: verdictOf(sc), name: pl.name, id: pl.id,
      summary: `${when}: ${pl.name} comes on as a ${role} (${Math.round(skill)}). ${verdictOf(sc)} choice${c.name ? ` for ${c.name}` : ''}.`, pros, cons: cons.length ? cons : ['No obvious weakness.'] };
  };
  const impact = full ? gradeImpact(imp, 'bat') : null, impactBowl = full ? gradeImpact(impB, 'bowl') : null;

  // --- bench (not part of the XI score)
  let benchS = null;
  if (full) {
    const best = (fn) => { const v = bench.map(fn).filter((x) => x != null); return v.length ? Math.max(...v) : null; };
    const covers = [
      ['an opener', best((p) => (R(p).opening != null ? sh(p, R(p).opening) : null))],
      ['a middle-order batter', best((p) => (R(p).middle_order != null ? sh(p, R(p).middle_order) : null))],
      ['a finisher', best((p) => (R(p).finishing != null ? sh(p, R(p).finishing) : null))],
      ['a pace bowler', best((p) => { const b = bowlProfile(p); return b && b.kind === 'pace' ? b.q : null; })],
      ['a spinner', best((p) => { const b = bowlProfile(p); return b && b.kind === 'spin' ? b.q : null; })],
    ];
    const bPros = [], bCons = [];
    for (const [w, v] of covers) { if (v == null) bCons.push(`No cover for ${w}.`); else if (v >= 68) bPros.push(`Good cover for ${w} (${Math.round(v)}).`); else if (v < 55) bCons.push(`Cover for ${w} is weak (${Math.round(v)}).`); }
    if (bench.find((p) => p.wicketkeeper)) bPros.push(`${bench.find((p) => p.wicketkeeper).name} is a backup keeper.`); else bCons.push('No backup wicketkeeper. An injury to the keeper would be a problem.');
    const sc = clamp(avg(covers.map(([, v]) => (v == null ? FLOOR : v))) - (bench.length < 3 ? 6 : 0));
    const top = bench.slice().sort((a, b) => bestRating(b) - bestRating(a)).slice(0, 3).map((p) => p.name);
    benchS = { score: r1(sc), verdict: verdictOf(sc), players: top, size: bench.length,
      summary: `${bench.length} ${bench.length === 1 ? "player" : "players"} on the bench${top.length ? `, led by ${names(top)}` : ''}. ${verdictOf(sc)} depth if injuries or a form slump hit.`,
      pros: bPros.length ? bPros : ['No standout depth.'], cons: bCons.length ? bCons : ['No obvious gap.'] };
  }

  // --- overall summary and match-winner (judged at the slot he plays)
  const sorted = [...cats].sort((a, b) => b.score - a.score);
  const cand = xi.map((p, i) => { const b = bp(p), bv = b ? clamp(b.q + (b.kind === 'spin' ? m.spin : m.pace)) : 0; return { p, v: Math.max(slots[i].v, bv), as: slots[i].v >= bv ? `batting at No. ${i + 1}` : `${b.kind} bowling` }; }).sort((a, b) => b.v - a.v)[0];
  const star = cand ? { id: cand.p.id, as: cand.as, trump: S(cand.p).trump || '', spot: S(cand.p).spot || '' } : null;
  const summary = `${{ S: 'An elite', A: 'A strong', B: 'An average', C: 'A weak' }[tier]} side on paper${c.name ? ` for ${c.name}` : ''}. Best: ${sorted[0].label.toLowerCase()} (${sorted[0].score}). Weakest: ${sorted[sorted.length - 1].label.toLowerCase()} (${sorted[sorted.length - 1].score}).${full ? '' : ' The playing XI was not set, so the squad was judged as it stands.'}`;
  const byName = new Map([...xi, ...(imp ? [imp] : []), ...(impB ? [impB] : []), ...bench].map((q) => [q.name, q]));
  const KIND = { pace: 'bowl', spin: 'bowl' };
  const evs = (arr, kind) => (arr || []).map((n) => byName.get(n)).filter(Boolean).map((q) => evidenceFor(q, kind));
  for (const ct of cats) ct.ev = evs(ct.players, KIND[ct.key] || 'bat');
  if (impact && imp) impact.ev = [evidenceFor(imp, kindOf(imp) && (imp.type === 'Bowler' || imp.type === 'Spinner') ? 'bowl' : 'bat')];
  if (impactBowl && impB) impactBowl.ev = [evidenceFor(impB, kindOf(impB) && (impB.type === 'Bowler' || impB.type === 'Spinner') ? 'bowl' : 'bat')];
  if (benchS) benchS.ev = (benchS.players || []).map((n) => byName.get(n)).filter(Boolean).map((q) => evidenceFor(q, (q.type === 'Bowler' || q.type === 'Spinner') ? 'bowl' : 'bat'));
  return { team: t.id, score, tier, cats, impact, impact_bowl: impactBowl, bench: benchS, star, summary, conditions: c.name, full, pool: xi.map((p) => p.id) };
}

function rankTeams(teams, conditions) {
  const c = condOf(conditions);
  const grades = teams.map((t) => gradeTeam(t, c)).sort((a, b) => b.score - a.score);
  const low = (g) => { let l = 0; for (const id of g.pool) if (STATS[id] && STATS[id].conf === 'low') l++; return g.pool.length ? l / g.pool.length : 0; };
  return grades.map((g, i) => ({ ...g, rank: i + 1, thin_data: low(g) > 0.4 }));
}
const profile = (id) => STATS[id] || null;
module.exports = { adjDelta, withAdjust, adjustable, baseRating, _i: { S, sh, batBase, bowlProfile, allocate, lineupOf, SLOT_GRP, evidenceFor, kindOf, bestRating }, rankTeams, gradeTeam, profile, condOf, CUTS, WEIGHTS, available: () => Object.keys(STATS).length > 0 };
