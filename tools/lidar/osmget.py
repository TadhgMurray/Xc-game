#!/usr/bin/env python3
"""OpenStreetMap round a course as XML, in 1 km tiles named as geofit.py's cache (<cache>/<id>_<a>_<b>.xml), for synth.py's
buildings and osmfeat.py: only the tiles a box in metres round the fit's lat/lon touches. A tile there already is kept.

  python3 osmget.py --id watts --fit fits/watts.json --box -2900 -2900 3200 2800 --cache osmcache
"""
import argparse, json, math, os, time, urllib.request
ap = argparse.ArgumentParser()
ap.add_argument('--id', required=True); ap.add_argument('--fit', required=True)
ap.add_argument('--box', type=float, nargs=4, required=True); ap.add_argument('--cache', default='osmcache')
o = ap.parse_args()
F = json.load(open(o.fit)); lat0, lon0 = F['lat'], F['lon']
KX = 111320 * math.cos(math.radians(lat0)); KY = 110540
os.makedirs(o.cache, exist_ok=True)
fl = lambda v: math.floor(v / 1000)
def get(w, s, e, n):
    url = f'https://api.openstreetmap.org/api/0.6/map?bbox={w:.6f},{s:.6f},{e:.6f},{n:.6f}'
    for k in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=120).read()
        except urllib.error.HTTPError as ex:
            if ex.code == 400: return None  # (over 50,000 nodes)
            time.sleep(5 * (k + 1))
        except Exception: time.sleep(5 * (k + 1))
    raise SystemExit(f'no map for {url}')
got = 0
for a in range(fl(o.box[0]), fl(o.box[2]) + 1):
    for b in range(fl(o.box[1]), fl(o.box[3]) + 1):
        def tile(x0, y0, sz, tag):
            global got
            f = os.path.join(o.cache, f'{o.id}_{tag}.xml')
            if os.path.exists(f): return
            data = get(lon0 + x0 / KX, lat0 + y0 / KY, lon0 + (x0 + sz) / KX, lat0 + (y0 + sz) / KY)
            time.sleep(0.6)
            if data is None:
                for i in range(2):
                    for j in range(2): tile(x0 + i * sz / 2, y0 + j * sz / 2, sz / 2, f'{tag}_{i}{j}')
                return
            open(f, 'wb').write(data); got += 1
        tile(a * 1000, b * 1000, 1000, f'{a}_{b}')
print(o.id, 'tiles fetched', got)
