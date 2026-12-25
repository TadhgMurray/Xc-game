#!/usr/bin/env python3
"""Trees that the aerial photo shows and the laser scan does not (planted, or grown up, since the scan was flown).

  python3 tools/lidar/plant.py ashcreek          how many are listed, and how many the module has already
  python3 tools/lidar/plant.py ashcreek --write  add the missing ones to js/data/lidar/<id>.js

planted.json lists them by course: [x, y, height, crown radius], in the course's metres (as in the module). The place and
the crown are read from the photo; the height is an estimate from the crown. They go at the end of the module's list, so
the trees before them keep their colors and shapes. Run after make.py, then pack.mjs.
"""
import base64, json, os, re, sys
import numpy as np
from poles import module, real

if __name__ == '__main__':
    a = sys.argv[1:]; listed = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'planted.json')))
    for id in [w for w in a if not w.startswith('--')]:
        f, s, m, raw = module(id); t = real(raw)
        new = [p for p in listed.get(id, []) if np.hypot(*(t[:, :2] - p[:2]).T).min() > 0.3]
        print(id, 'listed', len(listed.get(id, [])), 'to add', len(new))
        if '--write' not in a or not new: continue
        # the ground under each, as the trees around it have it
        g = lambda p: np.median(t[np.argsort(np.hypot(*(t[:, :2] - p[:2]).T))[:5], 2])
        rows = [[x * 10, y * 10, g((x, y)) * 20, h * 10, h * 2.5, r * 8, r * 10, r * 8, r * 4.5] for x, y, h, r in new]
        raw = np.vstack([raw, np.round(rows).astype(np.int16)])
        s = s[:m.start(1)] + base64.b64encode(raw.tobytes()).decode() + s[m.end(1):]
        open(f, 'w').write(re.sub(r'"nt": \d+', f'"nt": {len(raw)}', s, count=1))
