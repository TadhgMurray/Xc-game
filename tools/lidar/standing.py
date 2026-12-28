#!/usr/bin/env python3
"""
How tall the poles, lampposts, masts and pylons beside the courses really are, and what really stands in the playgrounds, from the laser scan.

  python3 tools/lidar/standing.py --osm DIR --plans DIR --work DIR [id ...]      (DIRs as mapped.py's; the scan's points are kept in work)
                                                         then mapped.py, which reads what it finds: standing.json

{id: {tall: [x, y, height, ...], play: [[x, y, turned (degrees), half length, half width, height, how full], ...]}}, world meters. play: a playground's equipment, a piece each: its
least rectangle; full: how much of that the scan's points under its top fill (a slide's tower does, a swing's frame doesn't). Only where USGS has a scan.
Needs: pip install "laspy[lazrs]" numpy scipy shapely
"""
import argparse, json, math, os
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import label
from shapely.geometry import MultiPoint, Point, Polygon
from shapely.validation import make_valid
from heights import points
from mapped import HERE, POINTS, Course, polys, r1

FILE = os.path.join(HERE, 'standing.json')


def pieces(p, P, G, GT):
    """what stands in a playground p"""
    q = np.array(p.exterior.coords); lo, hi = q.min(0), q.max(0); k = ((P[:, :2] > lo) & (P[:, :2] < hi)).all(1); Q = P[k]
    Q = Q[[p.contains(Point(v)) for v in Q[:, :2]]] if len(Q) else Q
    if len(Q) < 20: return None
    h = Q[:, 2] - np.median(G[GT.query(Q[:, :2], 5)[1], 2], 1); C = .75; n = np.ceil((hi - lo) / C).astype(int) + 1; T = np.zeros(n); ij = ((Q[:, :2] - lo) / C).astype(int)
    leaf = h > 6.5; bad = np.zeros(n, bool); bad[ij[leaf][:, 0], ij[leaf][:, 1]] = True  # (a tree over it)
    up = (h > .55) & (h < 6.5)
    for (a, b), z in zip(ij[up], h[up]): T[a, b] = max(T[a, b], z)
    T[bad] = 0; L, m = label(T > 0, np.ones((3, 3))); out = []
    for j in range(1, m + 1):
        c = np.argwhere(L == j); w = (L[ij[:, 0], ij[:, 1]] == j) & up; hs = h[w]
        if w.sum() < 4 or len(c) < 2: continue
        r = MultiPoint(Q[w, :2]).minimum_rotated_rectangle.buffer(.25, join_style='mitre')
        if r.geom_type != 'Polygon' or r.area < 1: continue
        e = np.array(r.exterior.coords)[:4]; a, b = e[1] - e[0], e[2] - e[1]; a, b = (a, b) if np.hypot(*a) > np.hypot(*b) else (b, a); la, lb = np.hypot(*a) / 2, np.hypot(*b) / 2; z = float(np.percentile(hs, 95))
        if la > 11 or z < .7 or z > 5.6: continue  # (that tall it is a small tree)
        m0 = e.mean(0); out.append([r1(m0[0]), r1(m0[1]), round(math.degrees(math.atan2(a[1], a[0]))) % 180, r1(la), r1(max(.3, lb)), r1(z), round(float(len(c) * C * C / (4 * la * lb)), 2)])
    return sorted(out, key=lambda v: -v[3] * v[4])[:9]


def tall(q, k, P, G, GT, PT):
    """a pole's height: the highest point of a thin upright thing within reach of where the map has it"""
    j = np.array(PT.query_ball_point(q, 3.2 if k != 'E' else 6), int)
    if len(j) < 4: return None
    g = np.median(G[GT.query(q, 8)[1], 2]); h = P[j, 2] - g; d = np.hypot(*(P[j, :2] - q).T); lim = {'l': (2.6, 14), 'e': (5, 24), 'm': (7, 45), 'E': (9, 75)}[k]
    up = h > lim[0] * .8
    if up.sum() < (2 if k != 'E' else 12): return None
    if k == 'E': z = float(h.max())
    else:  # (thin: its points stand over one spot; a crown's are all about)
        U = P[j[up], :2]; t = cKDTree(U); n = [len(v) for v in t.query_ball_point(U, .9)]; s = int(np.argmax(n)); w = np.hypot(*(U - U[s]).T) < 1.1
        if w.sum() < .55 * up.sum(): return None
        z = float(h[up][w].max())
        # (and the map's place is within a few meters of it)
    return round(z, 1) if lim[0] < z < lim[1] else None


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='+'); ap.add_argument('--osm', required=True); ap.add_argument('--plans', required=True); ap.add_argument('--work', required=True); ap.add_argument('--out', default=FILE); o = ap.parse_args(); out = {}
    for i in o.ids:
        c = Course(i, o.osm, o.plans); W = []; Y = []
        for e in c.points:
            k = next((k for k, key, vs in POINTS if e['tags'].get(key) in vs), None)
            if k in ('E', 'e', 'l', 'm') and c.off(c.N[e['id']][None])[0] < (260 if k == 'E' else 130): W.append((k, c.N[e['id']]))
        for e in c.ways:
            q = c.at(e)
            if e['tags'].get('leisure') == 'playground' and len(q) > 3 and c.off(q).min() < 110: Y += [p for p in polys(make_valid(Polygon(q))) if p.area < 6000]
        if not W and not Y: continue
        S = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]], float); got = None
        try: got = points(i, [q + S * (4 if k == 'E' else 1.5) for k, q in W] + [np.array(p.exterior.coords)[:-1] for p in Y], o.work)
        except Exception as x: print(i, 'failed', repr(x)[:120])
        if got is None: print(i, 'no scan', len(W), len(Y)); continue
        P, cl, _ = got; np.savez_compressed(os.path.join(o.work, i + '.scan.npz'), p=P, c=cl); G = P[cl[:, 0] == 2]
        if len(G) < 10: print(i, 'no ground'); continue
        GT, PT = cKDTree(G[:, :2]), cKDTree(P[:, :2]); t = []; kinds = {}
        for k, q in W:
            z = tall(q, k, P, G, GT, PT); kinds.setdefault(k, []).append(z)
            if z: t += [r1(q[0]), r1(q[1]), z]
        play = [v for p in Y for v in (pieces(p, P, G, GT) or [])]
        out[i] = {'tall': t, 'play': play}; print(i, {k: (len(v), [z for z in v if z][:12]) for k, v in kinds.items()}, 'playgrounds', len(Y), 'pieces', play[:6], flush=True)
    json.dump(out, open(o.out, 'w'))


if __name__ == '__main__': main()
