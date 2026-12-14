#!/usr/bin/env python3
"""
A course's airborne laser scan from a national survey's LAZ tiles (not USGS's EPT), into the same cloud fetch.py writes:
x, y in metres east and north of lat/lon (local web mercator, as fetch.py), z, class, return number, number of returns.

  python3 lazfetch.py --crs EPSG:27700 --lat 55.9456 --lon -3.1638 --box E0 N0 E1 N1 --out work/holyrood_en.npz URL ...

Each URL is one tile (any it doesn't overlap costs only its download); a local path works too, and a .zip is read for
the .laz/.las files inside it. Scotland's: srsp-open-data on S3 (OGL). England's: the Environment Agency's National LIDAR
Programme (OGL), 5 km zips from https://environment.data.gov.uk/tiles/collections/survey/national_lidar_programme_point_cloud/<year>/1/<tile>
(find the tiles by POSTing a GeoJSON polygon to https://environment.data.gov.uk/tiles/collections/survey/search).
PROJ_NETWORK is on, so national grids get their datum shift grid (OSTN15 for EPSG:27700: ~2 m otherwise).
"""
import argparse, io, math, os, sys, urllib.request, zipfile
os.environ.setdefault('PROJ_NETWORK', 'ON')
from concurrent.futures import ThreadPoolExecutor
import numpy as np, laspy
from rasterio.warp import transform

ap = argparse.ArgumentParser()
ap.add_argument('urls', nargs='+'); ap.add_argument('--crs', required=True)
ap.add_argument('--lat', type=float, required=True); ap.add_argument('--lon', type=float, required=True)
ap.add_argument('--box', type=float, nargs=4, required=True); ap.add_argument('--out', required=True)
ap.add_argument('--thin', type=int, default=1, help='keep every n-th point')
o = ap.parse_args()
R = 6378137.0
mx0 = math.radians(o.lon) * R; my0 = math.log(math.tan(math.pi / 4 + math.radians(o.lat) / 2)) * R
k = 1 / math.cos(math.radians(o.lat))
E0, N0, E1, N1 = o.box
cx = [mx0 + E0 * k, mx0 + E1 * k, mx0 + E1 * k, mx0 + E0 * k]; cy = [my0 + N0 * k, my0 + N0 * k, my0 + N1 * k, my0 + N1 * k]
sx, sy = transform('EPSG:3857', o.crs, cx, cy)
SB = (min(sx) - 5, min(sy) - 5, max(sx) + 5, max(sy) + 5)

def get(u):
    if os.path.exists(u): return open(u, 'rb').read()
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=300).read()
        except Exception as e:
            if i == 3: raise
def piece(u):
    data = get(u)
    if data[:2] == b'PK':  # a zip of tiles
        z = zipfile.ZipFile(io.BytesIO(data)); rs = [piece1(f'{u}:{n}', z.read(n)) for n in z.namelist() if n.lower().endswith(('.laz', '.las'))]
        rs = [r for r in rs if r is not None]
        return tuple(np.concatenate([r[j] for r in rs]) for j in range(6)) if rs else None
    return piece1(u, data)
def piece1(u, data):
    las = laspy.read(io.BytesIO(data))
    X, Y = np.asarray(las.x), np.asarray(las.y)
    m = (X >= SB[0]) & (X <= SB[2]) & (Y >= SB[1]) & (Y <= SB[3])
    if o.thin > 1: m &= (np.arange(X.size) % o.thin) == 0
    if not m.any(): return None
    mx, my = transform(o.crs, 'EPSG:3857', X[m], Y[m])
    e, n = (np.asarray(mx) - mx0) / k, (np.asarray(my) - my0) / k
    w = (e >= E0) & (e <= E1) & (n >= N0) & (n <= N1)
    print(' ', u.rsplit('/', 1)[-1], int(w.sum()), file=sys.stderr, flush=True)
    return (e[w], n[w], np.asarray(las.z)[m][w], np.asarray(las.classification)[m][w],
            np.asarray(las.return_number)[m][w], np.asarray(las.number_of_returns)[m][w])
with ThreadPoolExecutor(4) as ex: out = [r for r in ex.map(piece, o.urls) if r is not None]
cat = lambda j, t: np.concatenate([r[j] for r in out]).astype(t)
np.savez_compressed(o.out, x=cat(0, np.float32), y=cat(1, np.float32), z=cat(2, np.float32), c=cat(3, np.uint8),
                    rn=cat(4, np.uint8), nr=cat(5, np.uint8))
print('points', sum(len(r[0]) for r in out), file=sys.stderr)
