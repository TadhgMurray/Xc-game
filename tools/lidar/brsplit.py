"""A mapped bridge's first meters, still on the bank, made a plain road, so that its deck starts at the abutment: a deck runs
straight between its ends, and one mapped too long is under the land there (tests/structures.test.js finds it).

    python3 tools/lidar/brsplit.py <course> <road's number in js/data/osm> <meters>;  node tools/lidar/pack.mjs <course>

Done so far, after osmfeat.py: arcade 109 42 (the freeway's viaduct; the lidar's ground ends 41 m along).
"""
import json, os, sys
import numpy as np
i, n, s = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
f = os.path.join(os.path.dirname(os.path.abspath(__file__)), f'../../js/data/osm/{i}.js')
h, o = open(f).read().split('export const OSM = '); o = json.loads(o.rstrip().rstrip(';'))
r = o['roads'][n]; assert r[2] & 2, 'not a bridge'
P = np.array(r[3:]).reshape(-1, 2); d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; k = np.searchsorted(d, s)
q = [round(float(np.interp(s, d, P[:, c])), 1) for c in (0, 1)]
flat = lambda L: [v for p in L for v in p]
o['roads'][n:n + 1] = [[r[0], r[1], r[2] & ~2] + flat(P[:k].tolist() + [q]), [r[0], r[1], r[2]] + flat([q] + P[k:].tolist())]
open(f, 'w').write(h + 'export const OSM = ' + json.dumps(o, separators=(',', ':')) + ';\n')
