#!/usr/bin/env python3
"""Build data/computed.json from cricsheet IPL ball-by-ball JSON.

Usage: python3 tools/build_stats.py <dir with cricsheet ipl json files>
Reads tools/cricsheet_map.json (our player id -> cricsheet name).
"""
import json, glob, sys, os, collections

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/cs/ipl'
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MAP = json.load(open(os.path.join(HERE, 'cricsheet_map.json')))
PLAYERS = json.load(open(os.path.join(ROOT, 'data', 'players.json')))

LAST = 2026
CUR = LAST     # the 'current' season for the player being rated (legacy players: his own last season)
Y0 = 2016      # first season counted for him (legacy players: 2008)
DECAY = 0.55            # bowling: weight kept per season going back
BAT_DECAY = 0.45        # batting: recent IPL form counts most (2026 = 1, 2025 = 0.45, 2024 = 0.2, ...)
OUT_COST = 16.0         # runs a wicket costs a batting side (average, used for the all-phase figure)
# a dismissal costs more early in the innings (more overs and balls are lost) than at the death
OUT_COST_PH = {'pp': 20.0, 'mid': 16.0, 'death': 9.0}
WKT_VALUE = 18.0        # same, from the bowling side
K_BAT, K_BAT_PH = 180.0, 120.0  # balls of "league average" mixed in
K_BOWL, K_BOWL_PH = 90.0, 48.0
PH = ('pp', 'mid', 'death')


def phase(over):
    return 'pp' if over < 6 else ('mid' if over < 16 else 'death')


def new():
    return collections.defaultdict(float)


bat = collections.defaultdict(lambda: collections.defaultdict(new))   # name -> year -> stats
bowl = collections.defaultdict(lambda: collections.defaultdict(new))
lg = collections.defaultdict(lambda: collections.defaultdict(float))  # year -> league sums

for f in glob.glob(os.path.join(SRC, '*.json')):
    d = json.load(open(f))
    info = d['info']
    if info.get('gender') != 'male':
        continue
    y = int(info['dates'][0][:4])
    for inn in d['innings']:
        if inn.get('super_over'):
            continue
        seen, order, bwseen = set(), [], set()
        runs_in = collections.Counter()
        for ov in inn['overs']:
            ph = phase(ov['over'])
            for dl in ov['deliveries']:
                b, nb, bw = dl['batter'], dl['non_striker'], dl['bowler']
                for n in (b, nb):
                    if n not in seen:
                        seen.add(n); order.append(n)
                ex = dl.get('extras', {})
                wide = 'wides' in ex
                noball = 'noballs' in ex
                rb = dl['runs']['batter']
                legal = not wide and not noball
                faced = not wide
                conc = rb + ex.get('wides', 0) + ex.get('noballs', 0)
                bs = bat[b][y]
                if faced:
                    bs['balls'] += 1; bs['runs'] += rb
                    bs[ph + '_balls'] += 1; bs[ph + '_runs'] += rb
                    runs_in[b] += rb
                    lg[y]['bat_balls'] += 1; lg[y]['bat_runs'] += rb
                    lg[y][ph + '_balls'] += 1; lg[y][ph + '_runs'] += rb
                bo = bowl[bw][y]
                if bw not in bwseen:
                    bwseen.add(bw); bo['mat'] += 1
                if legal:
                    bo['balls'] += 1; bo[ph + '_balls'] += 1
                    lg[y]['bw_balls'] += 1; lg[y][ph + '_bw_balls'] += 1
                    if dl['runs']['total'] == 0:
                        bo['dots'] += 1
                bo['runs'] += conc; bo[ph + '_runs'] += conc
                lg[y]['bw_runs'] += conc; lg[y][ph + '_bw_runs'] += conc
                for w in dl.get('wickets', []):
                    out = w['player_out']
                    if w['kind'] in ('retired hurt', 'retired out'):
                        continue
                    bat[out][y]['outs'] += 1
                    bat[out][y][ph + '_outs'] += 1
                    lg[y]['outs'] += 1; lg[y][ph + '_outs'] += 1
                    if w['kind'] not in ('run out', 'retired hurt', 'retired out', 'obstructing the field'):
                        bo['wkts'] += 1; bo[ph + '_wkts'] += 1
                        lg[y]['wkts'] += 1; lg[y][ph + '_wkts'] += 1
        for pos, n in enumerate(order):
            s = bat[n][y]
            s['inns'] += 1
            s['pos_sum'] += pos + 1
            if runs_in[n] >= 25:
                s['x25'] += 1
            if pos < 2: s['open_inns'] += 1


def wt(y):
    return DECAY ** max(0, CUR - y)


def wtb(y):
    return BAT_DECAY ** max(0, CUR - y)


def lgv(y, k):
    return lg[y][k]


def bat_rate(name, ph=None, wf=None, y0=None):
    y0 = Y0 if y0 is None else y0
    """runs above average per 100 balls, shrunk. returns (value, effective balls)."""
    pre = (ph + '_') if ph else ''
    K = K_BAT_PH if ph else K_BAT
    oc = OUT_COST_PH[ph] if ph else OUT_COST
    exc = bw = 0.0
    for y, s in bat[name].items():
        if y < y0:
            continue
        w = (wf or wtb)(y)
        balls = s[pre + 'balls']
        if not balls:
            continue
        L = lg[y]
        lp = pre if pre else 'bat_'
        lrpb = L[lp + 'runs'] / L[lp + 'balls']
        lop = L[pre + 'outs'] / L[lp + 'balls']
        e = (s[pre + 'runs'] - lrpb * balls) - oc * (s[pre + 'outs'] - lop * balls)
        exc += w * e; bw += w * balls
    if bw == 0:
        return 0.0, 0.0
    return 100.0 * exc / (bw + K), bw


def bowl_rate(name, ph=None, wf=None, y0=None):
    y0 = Y0 if y0 is None else y0
    """runs saved per over above average, shrunk. returns (value, effective overs)."""
    pre = (ph + '_') if ph else ''
    K = K_BOWL_PH if ph else K_BOWL
    exc = bw = 0.0
    for y, s in bowl[name].items():
        if y < y0:
            continue
        w = (wf or wt)(y)
        balls = s[pre + 'balls']
        if not balls:
            continue
        L = lg[y]
        lrpb = L[pre + 'bw_runs'] / L[pre + 'bw_balls']
        lwk = L[pre + 'wkts'] / L[pre + 'bw_balls']
        saved = (lrpb * balls - s[pre + 'runs']) + WKT_VALUE * (s[pre + 'wkts'] - lwk * balls)
        exc += w * saved; bw += w * balls
    if bw == 0:
        return 0.0, 0.0
    return 6.0 * exc / (bw + K), bw / 6.0


def agg(name, key, kind):
    t = n = 0.0
    src = bat if kind == 'bat' else bowl
    wf = wtb if kind == 'bat' else wt
    for y, s in src[name].items():
        if y >= Y0:
            t += wf(y) * s[key]
    return t


out = {}
for p in PLAYERS:
    pid = str(p['id'])
    nm_ = MAP.get(pid)
    if p.get('legacy'):
        CUR, Y0 = p['season'], 2008
        for dd in (bat, bowl):                        # legacy players are rated on their IPL career up to 2020 only
            if nm_ in dd:
                for yy in [k for k in dd[nm_] if k > 2020]: del dd[nm_][yy]
    else:
        CUR, Y0 = LAST, 2016
    nm = MAP.get(pid)
    if not nm or (nm not in bat and nm not in bowl):
        out[pid] = {'mapped': bool(nm), 'ipl': False}
        continue
    rec = {'mapped': True, 'ipl': True, 'cs': nm}
    seasons = sorted(y for y in set(bat[nm]) | set(bowl[nm]) if y >= Y0)
    rec['seasons'] = seasons
    rec['last'] = seasons[-1] if seasons else None
    # raw career-ish totals for the last three seasons (readable in reports)
    r3 = lambda src, k: sum(src[nm][y][k] for y in src[nm] if y >= CUR - 2)
    rec['raw'] = {
        'bat_balls': r3(bat, 'balls'), 'bat_runs': r3(bat, 'runs'), 'bat_outs': r3(bat, 'outs'),
        'bowl_balls': r3(bowl, 'balls'), 'bowl_runs': r3(bowl, 'runs'), 'bowl_wkts': r3(bowl, 'wkts'),
    }
    iw = agg(nm, 'inns', 'bat')
    rec['pos'] = round(agg(nm, 'pos_sum', 'bat') / iw, 2) if iw else None
    rec['open_share'] = round(agg(nm, 'open_inns', 'bat') / iw, 2) if iw else 0
    rec['x25'] = round(agg(nm, 'x25', 'bat') / iw, 2) if iw else 0
    # what his innings usually looks like: balls faced per innings in each phase (recent seasons weighted most)
    rec['usage'] = {ph: round(agg(nm, ph + '_balls', 'bat') / iw, 1) if iw else 0 for ph in PH}
    # raw season lines, for the "why this rating" explanation
    rec['lines'] = [{'y': y, 'inns': int(bat[nm][y]['inns']), 'runs': int(bat[nm][y]['runs']), 'balls': int(bat[nm][y]['balls']), 'outs': int(bat[nm][y]['outs'])}
                    for y in sorted(bat[nm]) if y >= CUR - 3 and bat[nm][y]['balls']]
    v, eb = bat_rate(nm)
    rec['bat'] = {'v': round(v, 2), 'balls': round(eb)}
    for ph in PH:
        v, eb = bat_rate(nm, ph)
        rec['bat'][ph] = round(v, 2); rec['bat'][ph + '_balls'] = round(eb)
    v, eo = bowl_rate(nm)
    rec['bowl'] = {'v': round(v, 3), 'overs': round(eo, 1)}
    for ph in PH:
        v, eo = bowl_rate(nm, ph)
        rec['bowl'][ph] = round(v, 3); rec['bowl'][ph + '_overs'] = round(eo, 1)
    bb = agg(nm, 'balls', 'bowl'); dd = agg(nm, 'dots', 'bowl')
    mw = agg(nm, 'mat', 'bowl'); ow = agg(nm, 'balls', 'bowl') / 6.0
    rec['ovpm'] = round(ow / mw, 2) if mw else 0
    ib = agg(nm, 'inns', 'bat')
    rec['bfreq'] = round(mw / max(mw, ib), 2) if mw else 0
    rec['dot'] = round(dd / bb, 3) if bb else None
        # ---- two windows for the report: overall (2016-26) and recent (2024-26), plain unweighted figures ----
    def window(y0):
        ys = [y for y in range(y0, CUR + 1)]
        tb = lambda src, k: sum(src[nm][y][k] for y in ys if y in src[nm])
        W = {}
        b, r, o, inn, x25 = tb(bat, 'balls'), tb(bat, 'runs'), tb(bat, 'outs'), tb(bat, 'inns'), tb(bat, 'x25')
        W['bat'] = {'inns': int(inn), 'balls': int(b), 'runs': int(r), 'outs': int(o),
                    'sr': round(100 * r / b, 1) if b else None, 'avg': round(r / o, 1) if o else None,
                    'x25': round(x25 / inn, 2) if inn else None}
        for ph in PH:
            pb, pr = tb(bat, ph + '_balls'), tb(bat, ph + '_runs')
            W['bat'][ph + '_sr'] = round(100 * pr / pb, 1) if pb >= 30 else None
            W['bat'][ph + '_balls'] = int(pb)
        bb, br, bwk, bd, bm = tb(bowl, 'balls'), tb(bowl, 'runs'), tb(bowl, 'wkts'), tb(bowl, 'dots'), tb(bowl, 'mat')
        W['bowl'] = {'mat': int(bm), 'overs': round(bb / 6, 1), 'runs': int(br), 'wkts': int(bwk),
                     'econ': round(6 * br / bb, 2) if bb else None, 'avg': round(br / bwk, 1) if bwk else None,
                     'dot': round(bd / bb, 3) if bb else None}
        for ph in PH:
            pb, pr = tb(bowl, ph + '_balls'), tb(bowl, ph + '_runs')
            W['bowl'][ph + '_econ'] = round(6 * pr / pb, 2) if pb >= 24 else None
            W['bowl'][ph + '_overs'] = round(pb / 6, 1)
        flat = lambda f: (lambda y: 1.0)
        W['bat']['v'] = round(bat_rate(nm, None, flat(0), y0)[0], 1)
        W['bowl']['v'] = round(bowl_rate(nm, None, flat(0), y0)[0], 2)
        W['bat']['v_balls'] = int(bat_rate(nm, None, flat(0), y0)[1])
        W['bowl']['v_overs'] = round(bowl_rate(nm, None, flat(0), y0)[1], 1)
        return W
    rec['career'] = window(Y0)
    rec['recent'] = window(CUR - 2)
    rec['series'] = []
    for y in range(Y0, CUR + 1):
        bv, bb2 = bat_rate(nm, None, lambda yy, y=y: 1.0 if yy == y else 0.0, y)
        ov, oo = bowl_rate(nm, None, lambda yy, y=y: 1.0 if yy == y else 0.0, y)
        if bb2 or oo:
            rec['series'].append({'y': y, 'bat': round(bv, 1) if bb2 >= 40 else None, 'bowl': round(ov, 2) if oo >= 6 else None,
                                  'balls': int(bb2), 'overs': round(oo, 1)})
    out[pid] = rec

lg_out = {str(y): {k: round(v, 3) for k, v in lg[y].items()} for y in sorted(lg) if y >= 2008}
json.dump({'built_from': 'cricsheet IPL ball-by-ball', 'last_season': LAST,
           'params': {'decay': DECAY, 'bat_decay': BAT_DECAY, 'out_cost_ph': OUT_COST_PH, 'out_cost': OUT_COST, 'wkt_value': WKT_VALUE},
           'league': lg_out, 'players': out},
          open(os.path.join(ROOT, 'data', 'computed.json'), 'w'), separators=(',', ':'))
n_ipl = sum(1 for r in out.values() if r.get('ipl'))
print('players with IPL data:', n_ipl, 'of', len(out))
