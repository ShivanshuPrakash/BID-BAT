#!/usr/bin/env python3
"""Add players who were in an IPL playing XI up to 2020 but are not in the current pool.
Usage: python3 tools/add_legacy_players.py <ipl json dir> <international t20 json dir> [min_matches]
Writes new entries to data/players.json (ids from 1000) and tools/cricsheet_map.json. Safe to re-run: old legacy entries are rebuilt."""
import json, glob, os, sys, collections, re, unicodedata
IPL = sys.argv[1]; T20 = sys.argv[2]; MINM = int(sys.argv[3]) if len(sys.argv) > 3 else 8
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
PP = os.path.join(ROOT, 'data', 'players.json'); MP = os.path.join(HERE, 'cricsheet_map.json')
players = [p for p in json.load(open(PP)) if not p.get('legacy')]
cmap = {k: v for k, v in json.load(open(MP)).items() if int(k) < 1000}
FR = {'Chennai Super Kings': 'CSK', 'Mumbai Indians': 'MI', 'Royal Challengers Bangalore': 'RCB', 'Royal Challengers Bengaluru': 'RCB',
      'Kolkata Knight Riders': 'KKR', 'Rajasthan Royals': 'RR', 'Delhi Daredevils': 'DC', 'Delhi Capitals': 'DC',
      'Kings XI Punjab': 'PBKS', 'Punjab Kings': 'PBKS', 'Deccan Chargers': 'SRH', 'Sunrisers Hyderabad': 'SRH',
      'Gujarat Lions': 'GT?', 'Rising Pune Supergiant': '?', 'Rising Pune Supergiants': '?', 'Pune Warriors': '?', 'Kochi Tuskers Kerala': '?'}
norm = lambda s: re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', s).lower().replace('-', ' '))
def key(n):
    w = norm(n).split(); return (w[0][:1] if w else '', w[-1] if w else '')
# nationality from international matches
nat = collections.defaultdict(set)
for f in glob.glob(os.path.join(T20, '*.json')):
    d = json.load(open(f)); i = d['info']
    if i.get('gender') != 'male' or i.get('team_type') != 'international': continue
    reg = i['registry']['people']
    for tm, pl in i['players'].items():
        for n in pl: nat[reg.get(n)].add(tm)
allreg = {}
ap = collections.Counter(); teams = collections.defaultdict(collections.Counter); last = {}; first = {}
bat = collections.Counter(); bowlb = collections.Counter(); bph = collections.defaultdict(collections.Counter)
stump = collections.Counter(); inns = collections.Counter(); batinns = collections.Counter(); rid = {}
for f in glob.glob(os.path.join(IPL, '*.json')):
    d = json.load(open(f)); i = d['info']
    if i.get('gender') != 'male': continue
    y = int(i['dates'][0][:4])
    reg = i['registry']['people']
    for n, r in reg.items(): allreg[r] = n
    if y > 2020: continue
    for tm, pl in i['players'].items():
        for n in pl:
            ap[n] += 1; teams[n][FR.get(tm, '?')] += 1; teams[n]['raw:' + tm] += 1
            last[n] = max(last.get(n, 0), y); first[n] = min(first.get(n, 9999), y); rid[n] = reg.get(n)
    for inn in d['innings']:
        if inn.get('super_over'): continue
        seenb = set()
        for ov in inn['overs']:
            ph = 'pp' if ov['over'] < 6 else 'mid' if ov['over'] < 16 else 'death'
            for dl in ov['deliveries']:
                seenb.add(dl['batter']); seenb.add(dl['non_striker'])
                if 'wides' not in dl.get('extras', {}): bat[dl['batter']] += 1
                if 'wides' not in dl.get('extras', {}) and 'noballs' not in dl.get('extras', {}):
                    bowlb[dl['bowler']] += 1; bph[dl['bowler']][ph] += 1
                for w in dl.get('wickets', []):
                    if w['kind'] == 'stumped':
                        for fl in w.get('fielders', []): stump[fl.get('name')] += 1
        for n in seenb: batinns[n] += 1
have = set(cmap.values())
have_ids = set(r for r, n in allreg.items() if n in have)
ex_keys = collections.defaultdict(list)
for p in players: ex_keys[key(p['name'])].append(p['name'])
cands = [n for n, c in ap.items() if c >= MINM and n not in have and rid[n] not in have_ids]
print('candidates', len(cands))
SKIP = set(a for a in os.environ.get('KEEP_DUP', '').split(',') if a)
out = []; nid = 1000
for n in sorted(cands, key=lambda n: -ap[n]):
    t = teams[n]; cur = [(c, k) for k, c in t.items() if not k.startswith('raw:') and k not in ('?', 'GT?')]
    cur.sort(reverse=True)
    if cur: tm = cur[0][1]
    else: tm = ''   # played only for defunct franchises; assigned below
    nats = nat.get(rid[n], set())
    over = bool(nats) and 'India' not in nats
    bb = bowlb[n]; ba = bat[n]
    ov = bb / 6
    pace = (bph[n]['pp'] + bph[n]['death']) / bb if bb else 0
    d = bph[n]['death'] / bb if bb else 0
    if ov >= 2.5 * ap[n] * 0.5 and ba < 120 * 0.0 + 1e9: pass
    per_b = bb / ap[n]; per_bat = ba / ap[n]
    bowls = per_b >= 9; bats = per_bat >= 7.5
    wk = stump[n] >= 3
    spin = pace < 0.30 and d < 0.12
    if bowls and bats: typ = 'All-rounder'
    elif bowls: typ = 'Spinner' if spin else 'Bowler'
    else: typ = 'Batsman'
    out.append({'id': nid, 'name': n, 'type': typ, 'overseas': over, 'wicketkeeper': bool(wk), 'bat': '', 'bowl': '', 'team': tm,
                'season': last[n], 'legacy': True, '_raw': dict(t)})
    cmap[str(nid)] = n; nid += 1
# players of defunct teams only: Gujarat Lions -> GT, otherwise spread over the teams that have the fewest legacy players
cnt = collections.Counter(p['team'] for p in out)
order = ['CSK', 'MI', 'RCB', 'KKR', 'RR', 'DC', 'PBKS', 'SRH']
for p in out:
    if p['team']: continue
    raw = p['_raw']
    if any(k == 'raw:Gujarat Lions' for k in raw) and not any(k == 'raw:Pune Warriors' for k in raw): p['team'] = 'GT'
    elif 'raw:Rising Pune Supergiant' in raw or 'raw:Rising Pune Supergiants' in raw: p['team'] = 'CSK'
    else:
        p['team'] = min(order, key=lambda c: cnt[c])
    cnt[p['team']] += 1
NAMES = json.load(open(os.path.join(HERE, 'legacy_names.json')))
OVERSEAS_FIX = {'AB McDonald', 'Azhar Mahmood'}
taken = set(p['name'].lower() for p in players)
for p in out:
    p.pop('_raw'); cs = p['name']
    if cs in OVERSEAS_FIX: p['overseas'] = True
    nm = NAMES.get(cs, cs)
    if nm.lower() in taken: nm = nm + ' (' + str(p['season']) + ')'; print('name clash', nm)
    taken.add(nm.lower()); p['name'] = nm
json.dump(players + out, open(PP, 'w'), indent=1, ensure_ascii=False)
json.dump(cmap, open(MP, 'w'), indent=0, ensure_ascii=False)
print('added', len(out), collections.Counter(p['team'] for p in out), collections.Counter(p['type'] for p in out), 'overseas', sum(p['overseas'] for p in out))
