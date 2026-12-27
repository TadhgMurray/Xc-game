#!/usr/bin/env python3
"""Trees the laser scan has and the aerial photo no longer shows: felled since the scan was flown, or never one: the roof of a
building added since (outlines.py), taken for a crown. felled.json lists the
cleared ground by course, as outlines in the fit's own metres (east, north: fits/<id>.json), so they stay put when the course
is placed again. After make.py, before pack.mjs:  python3 tools/lidar/fell.py <id>"""
import base64, json, os, re, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def inside(p, q):
    """which points p are inside the outline q (even and odd crossings)"""
    r = np.zeros(len(p), bool)
    for a, b in zip(q, q[1:] + q[:1]):
        up = (a[1] > p[:, 1]) != (b[1] > p[:, 1])
        r ^= up & (p[:, 0] < (b[0] - a[0]) * (p[:, 1] - a[1]) / ((b[1] - a[1]) or 1) + a[0])
    return r


for id in sys.argv[1:] if __name__ == "__main__" else []:
    out = json.load(open(os.path.join(HERE, 'felled.json'))).get(id, [])
    f = os.path.join(HERE, '..', '..', 'js', 'data', 'lidar', id + '.js'); s = open(f).read()
    m = re.search(r'"trees": "([^"]*)"', s); t = np.frombuffer(base64.b64decode(m[1]), '<i2').reshape(-1, 9)
    A = np.array(json.load(open(os.path.join(HERE, 'fits', id + '.json')))['A']); p = t[:, :2] / 10 @ A[:, :2].T + A[:, 2]
    bad = np.zeros(len(t), bool)
    for q in out: bad |= inside(p, q)
    print(id, 'trees', len(t), 'felled', int(bad.sum()))
    if bad.any():
        s = s[:m.start(1)] + base64.b64encode(t[~bad].tobytes()).decode() + s[m.end(1):]
        open(f, 'w').write(re.sub(r'"nt": \d+', f'"nt": {int((~bad).sum())}', s, count=1))
