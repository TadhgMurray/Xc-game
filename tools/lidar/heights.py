#!/usr/bin/env python3
"""
What the map has wrong round a course, put right: how tall its buildings are, tents taken for buildings, roads of 55 lanes.

  python3 tools/lidar/heights.py measure <id>... --work /tmp/work [--reach 700]     then
  python3 tools/lidar/heights.py apply <id>... | --all                                       and node tools/lidar/pack.mjs <id>...

OpenStreetMap seldom says how tall a building is, and osmfeat.py then takes 5.5 m, or 8 m for a big one. measure looks each of those up
in the course's laser scan (USGS 3DEP, a point about every 0.7 m) and writes what it finds to heights.json: only where the scan clearly
shows a roof, and none where a tree stands over it. apply puts heights.json into js/data/osm/<id>.js, whatever else has changed there
since: safe to run again, and after a merge. heights.json: {id: {scan, h: [x, y, height, ...] (a building by its corners' middle,
world meters; to a pitched roof's ridge, a big flat one's roof), not: [[x, y, why]] (left out: looked at on the photographs)}}.
Needs: pip install "laspy[lazrs]" numpy scipy
"""
import argparse, io, json, math, os, re, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); TABLE = os.path.join(HERE, 'heights.json')
GUESSED = (5.5, 8)  # osmfeat.py's heights for a building the map gives none
MOST_LANES = 12     # (more in one direction is a slip of the hand: a speed limit typed as lanes)
R = 6378137.0


def osm(i):
    s = open(os.path.join(ROOT, 'js/data/osm', i + '.js')).read(); k = s.index('OSM = ') + 6
    return s[:k], json.loads(s[k:].rstrip().rstrip(';'))


def ring(b): return np.array(b[1:1 + (len(b) - 1) // 2 * 2], float).reshape(-1, 2)  # (a last number: how it looks, looks.py)


def middle(b): return ring(b).mean(0)


def area(p): x, y = p[:, 0], p[:, 1]; return abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2


def within(p, q):
    """which of the points q are inside p"""
    r = np.zeros(len(q), bool)
    for (xa, ya), (xb, yb) in zip(p, np.roll(p, -1, 0)):
        u = (ya > q[:, 1]) != (yb > q[:, 1]); r[u] ^= q[u, 0] < xa + (q[u, 1] - ya) * (xb - xa) / (yb - ya)
    return r


def walls(p, step=3.0):
    return np.concatenate([a + (b - a) * np.arange(0, 1, step / max(step, np.hypot(*(b - a))))[:, None] for a, b in zip(p, np.roll(p, -1, 0))])


def whole(url, n=6):
    for i in range(n):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'course-tool/1.0'}), timeout=120) as h: return h.read()
        except Exception:
            if i == n - 1: raise
            time.sleep(2 * i + 1)


def fit(i):
    """the course's fit: world -> lon, lat, and back"""
    F = json.load(open(os.path.join(HERE, 'fits', i + '.json'))); lat0, lon0 = F['lat'], F['lon']; A = np.array(F['A'], float)
    # (fetch.py's meters north are Mercator's; geofit.py's own, with 'ways', are not. They differ by under a meter 1 km from the middle)
    M = np.linalg.inv(np.vstack([A, [0, 0, 1]])); C = math.cos(math.radians(lat0)); my = math.log(math.tan(math.pi / 4 + math.radians(lat0) / 2)); merc = 'ways' not in F
    def lonlat(p):
        e, n = (np.c_[p, np.ones(len(p))] @ A.T).T
        return np.c_[lon0 + e / (111320 * C), np.degrees(2 * np.arctan(np.exp(n / (R * C) + my)) - np.pi / 2) if merc else lat0 + n / 110540]
    def world(ll):
        e = (ll[:, 0] - lon0) * 111320 * C; n = (np.log(np.tan(np.pi / 4 + np.radians(ll[:, 1]) / 2)) - my) * R * C if merc else (ll[:, 1] - lat0) * 110540
        return np.c_[M[0, 0] * e + M[0, 1] * n + M[0, 2], M[1, 0] * e + M[1, 1] * n + M[1, 2]]
    return lonlat, world, C


def points(i, near, work):
    """the scan's points within 14 m of the buildings near: x, y, z; class, returns. Its name, too"""
    m = re.search(r'land and its trees from (\S+) \(USGS 3DEP', open(os.path.join(ROOT, 'js/data/lidar', i + '.js')).read(900))
    T = cKDTree(np.concatenate([walls(p) for p in near] + [p.mean(0)[None] for p in near])); r = max(np.hypot(*(p - p.mean(0)).T).max() for p in near)
    def by(P, c):
        ok = ~np.isin(c[:, 0], (7, 18)); P, c = P[ok], c[ok]; ok = np.zeros(len(P), bool)
        for k in range(0, len(P), 1 << 19): ok[k:k + (1 << 19)] = np.isfinite(T.query(P[k:k + (1 << 19), :2], distance_upper_bound=14)[0])
        for p in near:  # (and all of a big one's middle)
            if np.hypot(*(p - p.mean(0)).T).max() > 14 and len(P): a, b = p.min(0), p.max(0); ok |= (P[:, 0] > a[0]) & (P[:, 0] < b[0]) & (P[:, 1] > a[1]) & (P[:, 1] < b[1])
        return P[ok], c[ok]
    f = os.path.join(work, i + '.scan.npz')
    if os.path.exists(f): z = np.load(f); return (*by(z['p'], z['c']), m[1] if m else 'its scan')
    if not m: return None
    import laspy
    lonlat, world, C = fit(i); U = f'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{m[1]}/'
    try: I = json.loads(whole(U + 'ept.json', 2))
    except Exception as e: print(i, 'no public copy of', m[1], e); return None
    B = I['bounds']; W = B[3] - B[0]; deep = max(d for d in range(25) if W / 2 ** d / I['span'] > 0.7 / C) + 1
    q = lonlat(np.concatenate(near)); Q = np.c_[np.radians(q[:, 0]) * R, np.log(np.tan(np.pi / 4 + np.radians(q[:, 1]) / 2)) * R]; QT = cKDTree(Q)
    def hit(k):  # (a block with a building's corner within reach of it)
        d, x, y, _ = map(int, k.split('-')); s = W / 2 ** d; c = np.array([B[0] + (x + .5) * s, B[1] + (y + .5) * s]); g = QT.query_ball_point(c, s * .71 + 30 / C)
        return bool(len(g)) and bool((np.abs(Q[g] - c).max(1) < s / 2 + 30 / C).any())
    H = {}
    def load(k):
        h = json.loads(whole(f'{U}ept-hierarchy/{k}.json')); H.update({q: n for q, n in h.items() if n != -1})
        for q, n in h.items():
            if n == -1 and int(q.split('-')[0]) <= deep and hit(q): load(q)
    load('0-0-0-0'); keys = [k for k, n in H.items() if n > 0 and int(k.split('-')[0]) <= deep and hit(k)]
    def piece(k):
        q = laspy.read(io.BytesIO(whole(f'{U}ept-data/{k}.laz'))); X, Y = np.asarray(q.x), np.asarray(q.y); m = (X > Q[:, 0].min() - 40) & (X < Q[:, 0].max() + 40) & (Y > Q[:, 1].min() - 40) & (Y < Q[:, 1].max() + 40)
        w = world(np.c_[np.degrees(X[m] / R), np.degrees(2 * np.arctan(np.exp(Y[m] / R)) - np.pi / 2)])
        return by(np.c_[w, np.asarray(q.z)[m]].astype(np.float32), np.c_[np.asarray(q.classification)[m], np.asarray(q.number_of_returns)[m]].astype(np.uint8))
    with ThreadPoolExecutor(6) as ex: got = list(ex.map(piece, keys))
    print(i, len(keys), 'blocks', flush=True)
    return np.concatenate([g[0] for g in got]), np.concatenate([g[1] for g in got]), m[1]


def roof(p, P, c, G, GT, PT):
    """a building's height in the scan, or why it can't be told"""
    m = p.mean(0); k = np.array(PT.query_ball_point(m, np.hypot(*(p - m).T).max()), int); a = area(p)
    if len(k): k = k[within(p, P[k, :2])]
    if len(k) < max(8, a * 0.2): return 'few'
    d, j = GT.query(walls(p), 4)
    if np.median(d[:, 0]) > 6: return 'few'
    g = G[j.ravel(), 2]; h = P[k, 2] - np.median(g); one = c[k, 1] < 2; up = one & (h > 1.8)
    if up.sum() < 6 or up.sum() < 0.75 * one.sum(): return 'none'
    if one.sum() < 0.6 * len(k): return 'tree'  # (leaves and twigs split a pulse, a roof doesn't)
    u = np.sort(h[up]); n = np.searchsorted(u, u + 2.0, 'right') - np.arange(len(u)); q = int(np.argmax(n))
    if n[q] < 0.7 * len(u): return 'tree'       # (not one roof: its points don't lie within 2 m of each other)
    r = u[(u > u[q] - 1.0) & (u < u[q] + 3.0)]; big = a > 700 or np.median(r) > 8; t = float(np.median(r) if big else np.percentile(r, 93))
    return 'tree' if t > 2 * a ** 0.5 or t > 60 else max(2.3, t)


def measure(i, o, table):
    e = table.get(i, {}); head, O = osm(i); done = {(x, y) for x, y in zip(e.get('h', [])[::3], e.get('h', [])[1::3])}
    L = json.loads(subprocess.run(['node', os.path.join(HERE, 'plan.mjs'), 'line', i], capture_output=True, check=True, text=True).stdout); T = cKDTree(np.c_[L['X'], L['Y']])
    at = lambda b: tuple(round(float(v), 1) for v in middle(b))
    blds = [b for b in O['blds'] if b[0] in GUESSED or at(b) in done]; shape = [ring(b) for b in blds]
    far = [T.query(p)[0].min() for p in shape]; k = [q for q in range(len(blds)) if far[q] < o.reach and len(shape[q]) > 2]
    if not k: print(i, 'none to look up'); return
    s = points(i, [shape[q] for q in k], o.work)
    if s is None: return
    P, c, name = s
    if not (c[:, 0] == 2).any(): print(i, 'no ground in the scan'); return
    G = P[c[:, 0] == 2]; GT, PT = cKDTree(G[:, :2]), cKDTree(P[:, :2]); n = dict(looked=len(k), few=0, none=0, tree=0, same=0, changed=0, close=0); h = []
    for q in sorted(k, key=lambda q: at(blds[q])):
        r = roof(shape[q], P, c, G, GT, PT)
        if isinstance(r, str): n[r] += 1; continue
        if abs(r - (5.5 if area(shape[q]) < 400 else 8)) < 0.5: n['same'] += 1; continue
        n['changed'] += 1; n['close'] += far[q] < 100; h += [*at(blds[q]), round(r, 1)]
    if h: table[i] = {**e, 'scan': name, 'h': h}
    print(i, n, flush=True)


def apply(i, table):
    head, O = osm(i); e = table.get(i, {}); n = [0, 0, 0]
    if e:
        H = e.get('h', []); T = cKDTree(np.array(H, float).reshape(-1, 3)[:, :2]) if H else None; keep = []
        for b in O['blds']:
            m = middle(b)
            if any(math.dist(m, q[:2]) < 1 for q in e.get('not', [])): n[1] += 1; continue
            if T:
                d, k = T.query(m)
                if d < 0.2 and b[0] != H[3 * k + 2]: b[0] = H[3 * k + 2]; n[0] += 1
            keep.append(b)
        O['blds'] = keep
    for r in O['roads']:  # (as osmfeat.py: lanes x the width of one, and the edges)
        for lane, edge in {'m': [(3.7, 3.5), (3.6, 3.5)], 'l': [(4.5, 1), (4.2, 1), (4.0, 1), (3.8, 1)], 'p': [(3.5, 1), (3.4, 1)], 's': [(3.2, 1), (3.0, 1), (2.8, 1)]}.get(r[0], []):
            q = (r[1] - edge) / lane
            if q > MOST_LANES + .1 and abs(q * 10 - round(q) * 10) < .2: r[1] = round((1 if r[0] == 'l' or r[2] & 1 and r[0] != 'm' else 2) * lane + edge, 1); n[2] += 1; break
    if any(n):
        with open(os.path.join(ROOT, 'js/data/osm', i + '.js'), 'w') as f: f.write(head + json.dumps(O, separators=(',', ':')) + ';\n')
        print(i, 'heights', n[0], 'left out', n[1], 'roads', n[2])
    return any(n)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('do', choices=['measure', 'apply']); ap.add_argument('ids', nargs='*'); ap.add_argument('--all', action='store_true')
    ap.add_argument('--work', default='/tmp/work'); ap.add_argument('--reach', type=float, default=700); o = ap.parse_args(); os.makedirs(o.work, exist_ok=True)
    table = json.load(open(TABLE)) if os.path.exists(TABLE) else {}
    ids = o.ids or (sorted(f[:-3] for f in os.listdir(os.path.join(ROOT, 'js/data/osm')) if f.endswith('.js')) if o.all else [])
    for i in ids:
        if o.do == 'apply': apply(i, table); continue
        measure(i, o, table)
        with open(TABLE, 'w') as f: f.write('{\n' + ',\n'.join(f'"{k}": ' + json.dumps(table[k], separators=(',', ':')) for k in sorted(table)) + '\n}\n')
