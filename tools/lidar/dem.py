#!/usr/bin/env python3
"""
The land round a point from USGS NED 10 m (api.opentopodata.org, 100 points a call, a call a second): a grid of
heights every --step metres out to --reach east, west, north and south, for geofit.py --dem.

  python3 dem.py --lat 38.15 --lon -84.517 --reach 1500 --step 30 --out dem/khp.npz
"""
import argparse, json, math, os, time, urllib.request
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('--lat', type=float, required=True); ap.add_argument('--lon', type=float, required=True)
ap.add_argument('--reach', type=float, default=1500); ap.add_argument('--step', type=float, default=30)
ap.add_argument('--out', required=True)
o = ap.parse_args()
KX = 111320 * math.cos(math.radians(o.lat)); KY = 110540
n = int(2 * o.reach / o.step) + 1
xs = -o.reach + np.arange(n) * o.step
pts = [(o.lat + y / KY, o.lon + x / KX) for y in xs for x in xs]
Z = np.full(len(pts), np.nan)
for k in range(0, len(pts), 100):
    loc = '|'.join(f'{a:.6f},{b:.6f}' for a, b in pts[k:k + 100])
    url = f'https://api.opentopodata.org/v1/ned10m?locations={loc}'
    for t in range(5):
        try:
            d = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=60))
            Z[k:k + 100] = [r['elevation'] if r['elevation'] is not None else np.nan for r in d['results']]
            break
        except Exception as e:
            print('retry', k, e); time.sleep(3 * (t + 1))
    time.sleep(1.05)
    if k % 2000 == 0: print(k, '/', len(pts), flush=True)
os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True)
np.savez(o.out, Z=Z.reshape(n, n), x0=-o.reach, step=o.step, lat=o.lat, lon=o.lon)
print('wrote', o.out, n, 'x', n, 'nan', int(np.isnan(Z).sum()))
