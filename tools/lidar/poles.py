"""What the laser saw that is no tree: power lines, pylons, lamp posts (build.py --wires --lines).

Trees are rows of x, y, ground, height, crown base, crown radius at four heights.
On its own, clears from courses already built the ones listed in poles.json (found by find(), each checked on the
aerial photograph: no crown there): the land and all other trees stay as they were. Run it again after rebuilding one of them:

    python3 tools/lidar/poles.py <id>... [--write]     then: node tools/lidar/pack.mjs <id>...
    python3 tools/lidar/poles.py <id>... --find        lists what to look at
"""
import base64, os, re, sys
import numpy as np


def wires(trees):
    """tall, narrow, nothing in the lower half, few trees by it"""
    from scipy.spatial import cKDTree
    tall = trees[trees[:, 3] > 4][:, :2]
    if not len(tall): return np.zeros(len(trees), bool)
    by = np.array([len(q) - 1 for q in cKDTree(tall).query_ball_point(trees[:, :2], 15)])  # (itself aside)
    return (trees[:, 3] > 9) & (trees[:, 4] >= 0.6 * trees[:, 3]) & (trees[:, 5:9].max(1) < 3.2) & (by <= 3)


def lines(trees):
    """also the wires that pass for neighbors of each other, pylons and lamp posts"""
    from scipy.spatial import cKDTree
    xy, H = trees[:, :2], trees[:, 3]
    thin = (H > 8) & (trees[:, 4] >= 0.48 * H) & (trees[:, 5:9].max(1) < 3.7)
    if not ((H > 4) & ~thin).any(): return thin
    real = np.array([len(q) for q in cKDTree(xy[(H > 4) & ~thin]).query_ball_point(xy, 12)])
    P = xy[thin]; row = np.zeros(len(P), bool)
    if len(P):
        for i, q in enumerate(cKDTree(P).query_ball_point(P, 60)):
            d = P[q] - P[i]
            for u in d[np.hypot(*d.T) > 8]:  # five or more within 1.5 m of one straight line
                if (np.abs(d @ [-u[1], u[0]]) / np.hypot(*u) < 1.5).sum() >= 5: row[i] = True; break
    wire = np.zeros(len(trees), bool); wire[thin] = row
    wire |= thin & (real <= 3)
    # a pylon or lamp post: alone, narrow, and wider at the arms than below (or taller than any tree so narrow, alone)
    R = trees[:, 5:9]; alone = np.array([len(q) for q in cKDTree(xy[(H > 4) & ~wire]).query_ball_point(xy, 12)]) <= 2
    return wire | alone & (H > 9) & (((R.max(1) < 0.2 * H) & (R[:, 2:].max(1) >= 1.3 * R[:, 0])) | ((R.max(1) < 0.16 * H) & (H > 15)))


def module(id):
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'js', 'data', 'lidar', f'{id}.js')
    s = open(f).read(); m = re.search(r'"trees": "([A-Za-z0-9+/=]*)"', s)
    return f, s, m, np.frombuffer(base64.b64decode(m[1]), np.int16).reshape(-1, 9)


def real(raw): return raw / np.array([10, 10, 20, 10, 10, 10, 10, 10, 10])


def find(raw):
    """those of both that stand clear of other trees (a pine wood is thin and high-crowned too)"""
    from scipy.spatial import cKDTree
    t = real(raw); bad = wires(t); k = np.flatnonzero(~bad); bad[k[lines(t[k])]] = True
    tall = t[t[:, 3] > 4][:, :2]
    if len(tall): bad &= np.array([len(q) for q in cKDTree(tall).query_ball_point(t[:, :2], 14)]) <= 3  # (itself and two)
    return bad


if __name__ == '__main__':
    import json
    a = sys.argv[1:]; listed = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'poles.json')))
    for id in [w for w in a if not w.startswith('--')]:
        f, s, m, raw = module(id); t = real(raw)
        if '--find' in a:
            for r in t[find(raw)]: print(id, *r[[0, 1, 3, 4]], r[5:9].max())
            continue
        bad = np.zeros(len(t), bool)
        for p in listed.get(id, []):
            d = np.hypot(*(t[:, :2] - p).T); d[bad] = 9
            if d.min() < 0.3: bad[d.argmin()] = True
        print(id, 'trees', len(t), 'out', int(bad.sum()))
        if '--write' in a and bad.any():
            # (the game draws a tree's color and shape by its place in the list, so a cleared one keeps its row, with no
            # height: the game passes it over (js/render/lidar.js treeGeometry), and the others look as they did)
            raw = raw.copy(); raw[np.ix_(bad, [3, 5, 6, 7, 8])] = 0
            s = s[:m.start(1)] + base64.b64encode(raw.tobytes()).decode() + s[m.end(1):]
            open(f, 'w').write(s)
