#!/usr/bin/env python3
"""The real skyline round a course (js/data/horizons.js, read by js/render/horizon.js), from open elevation tiles
(Mapzen Terrain Tiles on AWS open data, terrarium encoding): for every 3 degrees of compass bearing from the middle of the
course map, the highest point of the skyline 1.2-4 km, 4-10 km and 10-30 km away, the earth's curve allowed for.

  node tools/lidar/plan.mjs placed <id>... > placed.json
  python3 tools/lidar/horizon.py --placed placed.json [--write] <id>...

Prints how far the result is from the stored one, if there is one. --write puts it in js/data/horizons.js (in order of id)."""
import argparse, base64, io, json, math, os, re, struct, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser()
ap.add_argument('ids', nargs='+'); ap.add_argument('--placed', required=True); ap.add_argument('--write', action='store_true')
o = ap.parse_args()
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../js/data/horizons.js')
P = json.load(open(o.placed)); R = 6378137.0
def tile(z, x, y):
    u = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
    d = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=60).read()
    a = np.asarray(Image.open(io.BytesIO(d)).convert('RGB')).astype(np.float64)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
for id in o.ids:
    F = json.load(open(os.path.join(HERE, 'fits', id + '.json'))); A = np.array(F['A']); p, mp = P[id]['placed'], np.array([q[:2] for q in P[id]['map']])
    far = (mp < -1).any() or (mp > 101).any()  # the map's middle: its 0-100 square, or else the line's box
    c = (mp.min(0) + mp.max(0)) / 2 if far else np.array([50, 50])
    e, n = A[:, :2] @ [c[0] * p['k'] + p['ox'], -c[1] * p['k'] + p['oy']] + A[:, 2]
    lat, lon = F['lat'] + n / 110540, F['lon'] + e / (111320 * math.cos(math.radians(F['lat'])))
    k = 1 / math.cos(math.radians(lat)); X, Y = math.radians(lon) * R, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R
    rows = []; z0 = None
    for z, d0, d1, st in ((12, 1200, 4000, 30), (11, 4000, 10000, 60), (10, 10000, 30000, 120)):
        S = 2 * math.pi * R / 2 ** z; half = math.pi * R; m = d1 * k
        x0, x1 = int((X - m + half) // S), int((X + m + half) // S); y0, y1 = int((half - Y - m) // S), int((half - Y + m) // S)
        T = [(z, x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
        with ThreadPoolExecutor(8) as ex: G = list(ex.map(lambda t: tile(*t), T))
        w = x1 - x0 + 1; M = np.vstack([np.hstack(G[r * w:(r + 1) * w]) for r in range(y1 - y0 + 1)])
        def at(ee, nn):
            fx = (X + ee * k + half) / S - x0; fy = (half - Y - nn * k) / S - y0
            i, j = np.clip((fx * 256).astype(int), 0, M.shape[1] - 1), np.clip((fy * 256).astype(int), 0, M.shape[0] - 1)
            return M[j, i]
        if z0 is None: z0 = float(at(np.zeros(1), np.zeros(1))[0])
        ds = np.arange(d0, d1, st)
        for b in range(120):
            t = math.radians(b * 3); h = at(ds * math.sin(t), ds * math.cos(t)); ang = (h - ds * ds / (2 * R) * 0.87 - z0) / ds
            i = int(ang.argmax()); rows.append((round(h[i]), int(round(ds[i] / 120))))
    b = struct.pack('<H', round(z0) + 1000) + b''.join(struct.pack('<HB', h + 1000, min(d, 255)) for h, d in rows)
    s = open(OUT).read(); old = re.search(rf"\n  {id}: '([^']*)',", s)
    if old:
        q = base64.b64decode(old[1]); ho = np.array([struct.unpack_from('<HB', q, 2 + 3 * i) for i in range(360)], float) - [1000, 0]; hn = np.array(rows, float)
        g = lambda v, z: (v[:, 0] - z) / (v[:, 1] * 120)
        da = np.degrees(np.abs(g(ho, struct.unpack('<H', q[:2])[0] - 1000) - g(hn, z0))).reshape(3, 120)
        print(id, 'ground', struct.unpack('<H', q[:2])[0] - 1000, round(z0), '; skyline angle from the stored one, median by band (deg)', np.round(np.median(da, 1), 2))
    else: print(id, 'ground', round(z0))
    if o.write:
        line = f"\n  {id}: '{base64.b64encode(b).decode()}',"
        if old: s = s.replace(old[0], line)
        else:
            nx = next((m for m in re.finditer(r"\n  (\w+): '", s) if m[1] > id), None); at_ = nx.start() if nx else s.rindex('\n};'); s = s[:at_] + line + s[at_:]
        open(OUT, 'w').write(s)
