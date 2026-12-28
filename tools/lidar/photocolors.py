#!/usr/bin/env python3
"""What color each course's ground is in its aerial photograph (img/<id>-aerial.jpg), for tests/realLife.test.js: its mean over the
whole photograph and its middle value beside the course's own line (6 to 45 m out). Colors as red, green, blue, 0 to 255.
    node tools/lidar/courselines.mjs /tmp/lines && python3 tools/lidar/photocolors.py /tmp/lines
Run it again when a course is added; it writes tests/photoColors.json."""
import json, os, re, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(HERE, '..', '..')
OLD = open(os.path.join(R, 'js/render/lidar.js')).read()
out = {}
for f in sorted(os.listdir(sys.argv[1])):
    i = f[:-5]; pic = os.path.join(R, f'img/{i}-aerial.jpg'); mod = os.path.join(R, f'js/data/lidar/{i}.js')
    if not os.path.exists(pic) or not os.path.exists(mod): continue
    m = re.search(r'"?\bbox"?:\s*(\[[^\]]*\])', open(mod).read()) or re.search(r'OLDBOX = [^;]*?\b' + i + r': (\[[^\]]*\])', OLD)
    if not m: continue
    x0, y0, x1, y1 = json.loads(m[1]); im = Image.open(pic).convert('RGB'); w = 1600; h = round(w * im.height / im.width)
    a = np.asarray(im.resize((w, h), Image.BOX)).astype(float); whole = np.asarray(im.resize((24, 24), Image.BOX)).astype(float).reshape(-1, 3).mean(0)
    p = np.array(json.load(open(os.path.join(sys.argv[1], f))))[::3, :2]
    s = np.concatenate([p + [dx, dy] for dx in (-45, -25, -8, 8, 25, 45) for dy in (-45, -25, -8, 8, 25, 45)])
    x = ((s[:, 0] - x0) / (x1 - x0) * w).astype(int); y = ((y1 - s[:, 1]) / (y1 - y0) * h).astype(int); k = (x >= 0) & (y >= 0) & (x < w) & (y < h)
    c = a[y[k], x[k]]; light = c @ [.3, .59, .11]; c = c[(light > 60) & (light < 215)]  # (no tree shadow, no roof)
    if len(c) < 50: continue
    out[i] = [[int(round(v)) for v in whole], [int(round(v)) for v in np.median(c, 0)]]
rows = ',\n'.join(f'  {json.dumps(i)}: {json.dumps(v, separators=(",", ":"))}' for i, v in out.items())
open(os.path.join(R, 'tests/photoColors.json'), 'w').write('{\n' + rows + '\n}\n'); print(len(out), 'courses')
