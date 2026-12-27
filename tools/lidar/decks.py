#!/usr/bin/env python3
"""A bridge the race runs over, made ground: a survey leaves its deck out of the ground (class 2), so the course would drop to
the road below it. decks.json lists the decks by course, as outlines in the fit's own metres (east, north: fits/<id>.json)
and the heights between which the deck's points lie. The cloud's points inside are given the ground's class, those of the road
under it none. After fetch.py, before make.py:  python3 tools/lidar/decks.py <id> <cloud.npz>"""
import json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
def inside(p, q):
    """which points p are inside the outline q (even and odd crossings)"""
    r = np.zeros(len(p), bool)
    for a, b in zip(q, q[1:] + q[:1]):
        up = (a[1] > p[:, 1]) != (b[1] > p[:, 1])
        r ^= up & (p[:, 0] < (b[0] - a[0]) * (p[:, 1] - a[1]) / ((b[1] - a[1]) or 1) + a[0])
    return r


id, path = sys.argv[1:3]
d = dict(np.load(path))
xy, c = np.c_[d['x'], d['y']], d['c'].copy()
for k in json.load(open(os.path.join(HERE, 'decks.json')))[id]:
    q = np.array(k['at'])
    near = np.flatnonzero(((xy > q.min(0)) & (xy < q.max(0))).all(1))
    near = near[inside(xy[near], k['at'])]
    z = d['z'][near]
    on = (z >= k['z'][0]) & (z <= k['z'][1])
    c[near[on]] = 2
    c[near[z < k['z'][0]]] = 7
    print(id, 'deck:', int(on.sum()), 'points, height', round(float(np.median(z[on])), 2), '| under it', int((z < k['z'][0]).sum()))
d['c'] = c
np.savez(path, **d)
