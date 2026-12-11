#!/usr/bin/env python3
"""Fetch a course's airborne laser scan (USGS 3DEP, the public EPT copies on AWS) for a box round it.

  python3 tools/lidar/fetch.py --ept IN_Statewide_Opt2_B4_2017 --lat 39.46024 --lon -87.26064 \
      --box -900 -1190 370 470 --out /path/lavern.npz

The box is in metres east and NORTH of lat/lon (a course map with y running south: give -y). Writes x, y (those metres), z (metres above sea
level), the class (2 ground, 3-5 vegetation, 6 building, ...), the return number and how many returns, as arrays.
Needs: pip install "laspy[lazrs]" numpy
"""
import argparse, io, json, math, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, laspy

BASE = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/'
R = 6378137.0

def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=60) as r: return r.read()
        except Exception as e:
            if i == tries - 1: raise
            import time; time.sleep(2 * (i + 1))

def main():
    a = argparse.ArgumentParser()
    a.add_argument('--ept', required=True); a.add_argument('--lat', type=float, required=True)
    a.add_argument('--lon', type=float, required=True); a.add_argument('--box', type=float, nargs=4, required=True)
    a.add_argument('--out', required=True)
    o = a.parse_args()
    lat0, lon0 = o.lat, o.lon
    # course metres -> web mercator (EPSG:3857, the EPT's own): equirectangular about the origin is plenty over 2 km
    mx0 = math.radians(lon0) * R; my0 = math.log(math.tan(math.pi / 4 + math.radians(lat0) / 2)) * R
    k = 1 / math.cos(math.radians(lat0))  # mercator metres per ground metre here
    x0, y0, x1, y1 = o.box
    bx = (mx0 + x0 * k, my0 + y0 * k, mx0 + x1 * k, my0 + y1 * k)
    info = json.loads(get(BASE + o.ept + '/ept.json'))
    B = info['bounds']  # the octree's cube
    def box(key):
        d, x, y, z = map(int, key.split('-')); s = (B[3] - B[0]) / 2 ** d
        return B[0] + x * s, B[1] + y * s, B[0] + (x + 1) * s, B[1] + (y + 1) * s
    hit = lambda kk: (lambda b: b[0] < bx[2] and b[2] > bx[0] and b[1] < bx[3] and b[3] > bx[1])(box(kk))
    hier = {}
    def load(key):  # (only the parts of the index over the box: the whole of it is thousands of files)
        h = json.loads(get(f'{BASE}{o.ept}/ept-hierarchy/{key}.json'))
        subs = [kk for kk, n in h.items() if n == -1 and hit(kk)]
        for kk, n in h.items():
            if n != -1: hier[kk] = n
        with ThreadPoolExecutor(8) as ex: list(ex.map(load, subs))
    load('0-0-0-0')
    keys = [kk for kk, n in hier.items() if n > 0 and hit(kk)]
    print(f'{len(keys)} pieces of {len(hier)}', file=sys.stderr)
    out = []
    def piece(kk):
        las = laspy.read(io.BytesIO(get(f'{BASE}{o.ept}/ept-data/{kk}.laz')))
        X, Y = np.asarray(las.x), np.asarray(las.y)
        m = (X >= bx[0]) & (X <= bx[2]) & (Y >= bx[1]) & (Y <= bx[3])
        return ((X[m] - mx0) / k, (Y[m] - my0) / k, np.asarray(las.z)[m], np.asarray(las.classification)[m],
                np.asarray(las.return_number)[m], np.asarray(las.number_of_returns)[m])
    with ThreadPoolExecutor(8) as ex:
        for i, r in enumerate(ex.map(piece, keys)):
            out.append(r)
            if i % 50 == 0: print(f'  {i}/{len(keys)}', file=sys.stderr)
    cat = lambda j, t: np.concatenate([r[j] for r in out]).astype(t)
    np.savez_compressed(o.out, x=cat(0, np.float32), y=cat(1, np.float32), z=cat(2, np.float32), c=cat(3, np.uint8),
                        rn=cat(4, np.uint8), nr=cat(5, np.uint8))
    print('points', sum(len(r[0]) for r in out), file=sys.stderr)

main()
