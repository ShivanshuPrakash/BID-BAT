#!/usr/bin/env python3
"""Writes data/recent_ids.json: players who were in an IPL playing XI from 2022 to 2026 (from cricsheet XI lists).
Usage: python3 tools/build_recent.py <ipl json dir>"""
import json, glob, os, sys
SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/cs/ipl'
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
P = json.load(open(os.path.join(ROOT, 'data', 'players.json'))); M = json.load(open(os.path.join(HERE, 'cricsheet_map.json')))
xi = set()
for f in glob.glob(os.path.join(SRC, '*.json')):
    i = json.load(open(f))['info']
    if i.get('gender') != 'male': continue
    if 2022 <= int(i['dates'][0][:4]) <= 2026:
        for pl in i['players'].values(): xi.update(pl)
# played in 2022-26 but their name could not be matched automatically
EXTRA = {'Wanindu Hasaranga', 'Kulwant Khejrolia', 'Ashok Sharma', 'Upendra Yadav', 'Digvesh Singh'}
# the only old players kept on purpose (specials the host asked for)
KEEP = {'AB de Villiers', 'Chris Gayle', 'Suresh Raina', 'Ben Stokes', 'Dwayne Bravo', 'Shane Watson', 'Lasith Malinga', 'Kieron Pollard', 'Jason Holder', 'Imran Tahir', 'Shakib Al Hasan', 'Yusuf Pathan', 'Chris Morris', 'Harbhajan Singh', 'Steve Smith', 'Ambati Rayudu', 'Mitchell McClenaghan', 'Robin Uthappa', 'Albie Morkel', 'Chris Lynn'}
ids = sorted(p['id'] for p in P if (not p.get('legacy') and M.get(str(p['id'])) in xi) or p['name'] in EXTRA or p['name'] in KEEP)
json.dump(ids, open(os.path.join(ROOT, 'data', 'recent_ids.json'), 'w'))
print(len(ids), 'players')
