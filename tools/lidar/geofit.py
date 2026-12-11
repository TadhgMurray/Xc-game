#!/usr/bin/env python3
"""
Where a course lies on the earth: its line as the game draws it (world metres, from tools' courses.json) laid on the
paths of OpenStreetMap round the park (the course maps were traced from them), by the turn, scale and shift that put
it closest to them. Writes the fit: lat/lon of an origin and the 2x3 transform from the world to metres east/north of
it, with how close the line came (mean distance, share within 5 m).

  python3 geofit.py --courses courses.json --id vcp --lat 40.8978 --lon -73.8839 --out fits/vcp.json [--reach 1600]
"""
import argparse, json, math, os, time, urllib.request, xml.etree.ElementTree as ET
import numpy as np
from scipy import ndimage as ndi
from scipy.signal import fftconvolve

ap = argparse.ArgumentParser()
ap.add_argument('--courses', required=True); ap.add_argument('--id', required=True)
ap.add_argument('--lat', type=float, required=True); ap.add_argument('--lon', type=float, required=True)
ap.add_argument('--reach', type=float, default=1600); ap.add_argument('--out', required=True)
ap.add_argument('--cache', default='osmcache')
ap.add_argument('--turn', type=float, default=10); ap.add_argument('--smin', type=float, default=0.86); ap.add_argument('--smax', type=float, default=1.14)
o = ap.parse_args()

C = json.load(open(o.courses))[o.id]
lat0, lon0 = o.lat, o.lon
KX = 111320 * math.cos(math.radians(lat0)); KY = 110540

# ---------------------------------------------------------------- the paths round about (OSM API, 1 km tiles)
os.makedirs(o.cache, exist_ok=True)
lines = []
n = int(math.ceil(o.reach / 1000))
for a in range(-n, n):
    for b in range(-n, n):
        w, s = lon0 + a * 1000 / KX, lat0 + b * 1000 / KY
        e, nn = lon0 + (a + 1) * 1000 / KX, lat0 + (b + 1) * 1000 / KY
        f = os.path.join(o.cache, f'{o.id}_{a}_{b}.xml')
        if not os.path.exists(f):
            url = f'https://api.openstreetmap.org/api/0.6/map?bbox={w:.6f},{s:.6f},{e:.6f},{nn:.6f}'
            for k in range(4):
                try:
                    req = urllib.request.Request(url, headers={'User-Agent': 'harrier-course-tool/1.0'})
                    data = urllib.request.urlopen(req, timeout=120).read(); break
                except Exception as ex:
                    print('retry', ex); time.sleep(5 * (k + 1)); data = b''
            open(f, 'wb').write(data); time.sleep(1)
        try: root = ET.parse(f).getroot()
        except Exception: continue
        nodes = {nd.get('id'): (float(nd.get('lon')), float(nd.get('lat'))) for nd in root.iter('node')}
        for way in root.iter('way'):
            tags = {t.get('k'): t.get('v') for t in way.iter('tag')}
            if 'building' in tags or 'landuse' in tags or 'natural' in tags or 'boundary' in tags: continue
            if not ('highway' in tags or tags.get('leisure') in ('track',) or tags.get('sport') in ('running', 'athletics')
                    or 'cross' in (tags.get('name', '') + tags.get('description', '')).lower()): continue
            pts = [nodes[r.get('ref')] for r in way.iter('nd') if r.get('ref') in nodes]
            if len(pts) >= 2: lines.append([((x - lon0) * KX, (y - lat0) * KY) for x, y in pts])
print(o.id, 'ways', len(lines))

# raster of the paths, 2 m, and how far each cell is from one
G = 2.0; R = o.reach; N = int(2 * R / G)
img = np.ones((N, N), bool)
for ln in lines:
    for (x0, y0), (x1, y1) in zip(ln, ln[1:]):
        L = max(1, int(math.hypot(x1 - x0, y1 - y0) / 1.0))
        t = np.linspace(0, 1, L + 1)
        i = ((x0 + (x1 - x0) * t + R) / G).astype(int); j = ((y0 + (y1 - y0) * t + R) / G).astype(int)
        k = (i >= 0) & (i < N) & (j >= 0) & (j < N)
        img[j[k], i[k]] = False
D = np.minimum(ndi.distance_transform_edt(img) * G, 40.0)

# ---------------------------------------------------------------- the course's line (world metres; y north)
X = np.array(C['line'][0]); Y = np.array(C['line'][1])
step = max(1, len(X) // 600); X, Y = X[::step], Y[::step]
cx, cy = X.mean(), Y.mean(); X0, Y0 = X - cx, Y - cy

def place(th, s):
    c, sn = math.cos(th), math.sin(th)
    return s * (c * X0 - sn * Y0), s * (sn * X0 + c * Y0)

def best_shift(th, s):
    u, v = place(th, s)
    # kernel: the line's points on a grid the size of its box, correlated with the distance raster
    i = np.round(u / G).astype(int); j = np.round(v / G).astype(int)
    i -= i.min(); j -= j.min()
    K = np.zeros((j.max() + 1, i.max() + 1)); np.add.at(K, (j, i), 1)
    S = fftconvolve(D, K[::-1, ::-1], mode='valid') / len(u)
    jj, ii = np.unravel_index(np.argmin(S), S.shape)
    # the line's centre there, in metres from the origin
    tx = (ii + (u.mean() - (u / G).round().min() * 0) / G * 0) * G
    sx = ii * G - R - (np.round(u / G).astype(int).min()) * G * 0
    # (the kernel's corner sits at (ii, jj): its point (0,0) is the line's min corner)
    ox = ii * G - R - np.round(u / G).astype(int).min() * G
    oy = jj * G - R - np.round(v / G).astype(int).min() * G
    return S[jj, ii], ox, oy

def cost(th, s, ox, oy):
    u, v = place(th, s); u = u + ox; v = v + oy
    i = np.clip(((u + R) / G).astype(int), 0, N - 1); j = np.clip(((v + R) / G).astype(int), 0, N - 1)
    return D[j, i].mean(), (D[j, i] < 5).mean()

best = None
for th in np.radians(np.arange(-o.turn, o.turn + 0.1, 2)):
    for s in np.arange(o.smin, o.smax + 0.01, 0.04):
        c, ox, oy = best_shift(th, s)
        if best is None or c < best[0]: best = (c, th, s, ox, oy)
print('coarse', best[0], math.degrees(best[1]), best[2])
# finer, round the best
c0, th0, s0, _, _ = best
for th in th0 + np.radians(np.arange(-2, 2.01, 0.5)):
    for s in s0 + np.arange(-0.04, 0.041, 0.01):
        c, ox, oy = best_shift(th, s)
        if c < best[0]: best = (c, th, s, ox, oy)
c, th, s, ox, oy = best
mean, within = cost(th, s, ox, oy)
print(f'{o.id}: mean {mean:.1f} m, within 5 m {within:.0%}, turn {math.degrees(th):.2f} deg, scale {s:.3f}')
# world -> metres east/north of (lat0, lon0): e = s R (w - c) + o
ct, st = math.cos(th), math.sin(th)
A = [[s * ct, -s * st, ox - s * (ct * cx - st * cy)], [s * st, s * ct, oy - s * (st * cx + ct * cy)]]
os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True)
json.dump(dict(id=o.id, lat=lat0, lon=lon0, A=A, mean=float(mean), within5=float(within), turn=math.degrees(th), scale=float(s),
               ways=len(lines)), open(o.out, 'w'))
