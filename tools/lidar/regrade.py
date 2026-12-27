#!/usr/bin/env python3
"""Ground that has been built over since the laser scan was flown: its heights and its trees from a later scan.

  python3 tools/lidar/regrade.py mtsac --write     then: node tools/lidar/pack.mjs mtsac

regraded.json has them by course: ground, [column, row, height (m)] for each corner of the land's grid that changed, eased out
to the old ground within 7 m of the course (every way it is raced); trees, [x, y, height, crown radius], in place of all the
trees inside region. Mt. SAC's are from USGS CA_LosAngeles_1_B23 (2023): the hill dug away for the gymnasium and the Champions
parking structure, the structure's deck, and what is planted around them. After make.py and plant.py.
"""
import base64, json, os, re, sys
import numpy as np
from fell import inside
from poles import module, real

if __name__ == '__main__':
    a = sys.argv[1:]; all = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'regraded.json')))
    for id in [w for w in a if not w.startswith('--')]:
        q = all[id]; f, s, m, raw = module(id); num = lambda k: float(re.search(f'"{k}": (-?[\\d.]+)', s)[1])
        nx, z0, x0, y0, step = int(num('nx')), num('z0'), num('x0'), num('y0'), num('step')
        d = re.search(r'"dem": "([A-Za-z0-9+/=]*)"', s); D = np.frombuffer(base64.b64decode(d[1]), '<u2').copy()
        was = D.copy()
        for i, j, z in q['ground']: D[j * nx + i] = round(max(0, z - z0) * 20)
        t = real(raw); old = inside(t[:, :2], q['region'])
        print(id, 'corners', len(q['ground']), 'changed now', int((D != was).sum()), 'trees out', int(old.sum()), 'in', len(q['trees']))
        if '--write' not in a: continue
        at = lambda x, y: D[round((y - y0) / step) * nx + round((x - x0) / step)]
        rows = [[x * 10, y * 10, at(x, y), h * 10, h * 2.5, r * 8, r * 10, r * 8, r * 4.5] for x, y, h, r in q['trees']]
        raw = np.vstack([raw[~old], np.round(rows).astype(np.int16)])
        s = s.replace(d[1], base64.b64encode(D.astype('<u2').tobytes()).decode()).replace(m[1], base64.b64encode(raw.astype('<i2').tobytes()).decode())
        open(f, 'w').write(re.sub(r'"nt": \d+', f'"nt": {len(raw)}', s, count=1))
