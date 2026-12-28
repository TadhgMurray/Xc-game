#!/usr/bin/env python3
"""What the laser took for trees where the map has a pylon, a pole, a light mast or a wire: added to poles.json, for poles.py to clear.

    python3 tools/lidar/polesFromMap.py [<id>...]     then: poles.py <ids it prints> --write, and node tools/lidar/pack.mjs <ids>
"""
import json, os, re, sys
import numpy as np
from scipy.spatial import cKDTree
from poles import module, real
H = os.path.dirname(os.path.abspath(__file__)); M = os.path.join(H, '..', '..', 'js', 'data', 'mapped'); F = os.path.join(H, 'poles.json'); L = json.load(open(F)); did = []
NEAR = {'E': 4.5, 'e': 1.3, 'm': 1.6, 'l': 1}
for f in sorted(os.listdir(M)):
    i = f[:-3]
    if sys.argv[1:] and i not in sys.argv[1:]: continue
    T = json.loads(re.search(r'THINGS = (.*);', open(os.path.join(M, f)).read())[1]); P = [t for t in T if t[0] in NEAR]
    if not P: continue
    t = real(module(i)[3]); up = t[:, 3] > 2.5; R = t[:, 5:9].max(1); tree = cKDTree(t[:, :2]); bad = set()
    for p in P:
        for j in tree.query_ball_point(p[2:4], NEAR[p[0]]):  # (as tall as it is, or nearly; under a pylon, whatever is narrow)
            if up[j] and (R[j] < 3.6 and t[j, 3] > .55 * p[4] if p[0] == 'E' else R[j] < 2.6 and abs(t[j, 3] - p[4]) < .3 * p[4]): bad.add(j)
    for w in T:
        if w[0] not in 'Xx': continue
        q = np.array(w[2:]).reshape(-1, 2)
        for a, b, ha, hb in zip(q, q[1:], w[1], w[1][1:]):  # (at the wires' height, thin, and nothing in its lower half)
            n = np.hypot(*(b - a)); s = ((t[:, :2] - a) @ (b - a)) / n; d = np.abs((t[:, 0] - a[0]) * (b - a)[1] - (t[:, 1] - a[1]) * (b - a)[0]) / n
            bad |= set(np.flatnonzero(up & (s > 0) & (s < n) & (d < (6 if w[0] == 'X' else 2)) & (R < 3) & (t[:, 4] > .62 * t[:, 3]) & (t[:, 3] > .45 * min(ha, hb))).tolist())
    new = [[round(float(v), 1) for v in t[j, :2]] for j in sorted(bad)]
    if new: L[i] = L.get(i, []) + [v for v in new if v not in L.get(i, [])]; did.append(i); print(i, len(new), [round(float(t[j, 3])) for j in sorted(bad)][:14])
open(F, 'w').write('{\n' + ',\n'.join(f'"{k}": ' + json.dumps(v, separators=(',', ':')) for k, v in L.items()) + '\n}\n'); print(' '.join(did))
