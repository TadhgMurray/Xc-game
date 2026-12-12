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
ap.add_argument('--affine', type=int, default=1)
ap.add_argument('--dem', default=None, help='dem.py grid round the same lat/lon: the course must also climb where the land does')
ap.add_argument('--elev', default=None, help='JSON {id: {lap, elev: [[d, z], ...]}}: the course\'s own height profile')
ap.add_argument('--elevw', type=float, default=1.5, help='how much a metre of height misfit counts against a metre off a path')
ap.add_argument('--park', default=None, help='a regex of the park the course is in: outside it counts against a fit')
ap.add_argument('--turn', type=float, default=10); ap.add_argument('--smin', type=float, default=0.86); ap.add_argument('--smax', type=float, default=1.14)
o = ap.parse_args()

C = json.load(open(o.courses))[o.id]
lat0, lon0 = o.lat, o.lon
KX = 111320 * math.cos(math.radians(lat0)); KY = 110540

# ---------------------------------------------------------------- the paths round about (OSM API, 1 km tiles)
os.makedirs(o.cache, exist_ok=True)
lines = []; roads = []; built = []
import re
PARK = re.compile(o.park, re.I) if o.park else None
parks = []; wayln = {}; rels = []
BUILT = {'retail', 'commercial', 'industrial', 'residential'}
PATHS = {'footway', 'path', 'track', 'bridleway', 'cycleway', 'pedestrian'}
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
        for rel in root.iter('relation'):
            tags = {t.get('k'): t.get('v') for t in rel.iter('tag')}
            if PARK and PARK.search(tags.get('name', '')) and (tags.get('leisure') or tags.get('landuse') or tags.get('boundary')):
                rels.append([m.get('ref') for m in rel.iter('member') if m.get('type') == 'way' and m.get('role') in ('outer', '')])
        for way in root.iter('way'):
            tags = {t.get('k'): t.get('v') for t in way.iter('tag')}
            if PARK:
                wp = [nodes[r.get('ref')] for r in way.iter('nd') if r.get('ref') in nodes]
                if len(wp) > 1: wayln[way.get('id')] = [((x - lon0) * KX, (y - lat0) * KY) for x, y in wp]
                if PARK.search(tags.get('name', '')) and (tags.get('leisure') or tags.get('landuse') or tags.get('boundary')) and len(wp) > 3:
                    parks.append(wayln[way.get('id')])
            refs = [r.get('ref') for r in way.iter('nd')]
            if len(refs) > 3 and refs[0] == refs[-1] and ('building' in tags or tags.get('amenity') == 'parking'
                                                          or tags.get('landuse') in BUILT):
                pts = [nodes[r] for r in refs if r in nodes]
                if len(pts) > 3: built.append([((x - lon0) * KX, (y - lat0) * KY) for x, y in pts])
                continue
            if 'building' in tags or 'landuse' in tags or 'natural' in tags or 'boundary' in tags: continue
            if not ('highway' in tags or tags.get('leisure') in ('track',) or tags.get('sport') in ('running', 'athletics')
                    or 'cross' in (tags.get('name', '') + tags.get('description', '')).lower()): continue
            pts = [nodes[r.get('ref')] for r in way.iter('nd') if r.get('ref') in nodes]
            if len(pts) < 2: continue
            ln = [((x - lon0) * KX, (y - lat0) * KY) for x, y in pts]
            (roads if tags.get('highway') and tags['highway'] not in PATHS else lines).append(ln)
# a relation's outer ways, end to end into rings
for refs in rels:
    segs = [list(wayln[r]) for r in refs if r in wayln]
    while segs:
        ring = segs.pop(0)
        grown = True
        while grown and math.dist(ring[0], ring[-1]) > 1:
            grown = False
            for k, sg in enumerate(segs):
                if math.dist(ring[-1], sg[0]) < 1: ring += sg[1:]
                elif math.dist(ring[-1], sg[-1]) < 1: ring += sg[::-1][1:]
                elif math.dist(ring[0], sg[-1]) < 1: ring = sg + ring[1:]
                elif math.dist(ring[0], sg[0]) < 1: ring = sg[::-1] + ring[1:]
                else: continue
                segs.pop(k); grown = True; break
        if len(ring) > 3: parks.append(ring)
print(o.id, 'ways', len(lines), 'roads', len(roads), 'built', len(built), 'park rings', len(parks))

# raster of the paths, 2 m, and how far each cell is from one
G = 2.0; R = o.reach; N = int(2 * R / G)
def raster(ls):
    img = np.ones((N, N), bool)
    for ln in ls:
        for (x0, y0), (x1, y1) in zip(ln, ln[1:]):
            L = max(1, int(math.hypot(x1 - x0, y1 - y0) / 1.0))
            t = np.linspace(0, 1, L + 1)
            i = ((x0 + (x1 - x0) * t + R) / G).astype(int); j = ((y0 + (y1 - y0) * t + R) / G).astype(int)
            k = (i >= 0) & (i < N) & (j >= 0) & (j < N)
            img[j[k], i[k]] = False
    return img
# how far each cell is from a path; a road counts as a path 6 m further off (a course runs on paths and grass, seldom
# on a road: on roads alone, a course map lay as well on a car park's lanes as in the park); capped, so a stretch of
# course on open grass, far from any path, doesn't outweigh the rest
P = raster(lines); Rd = raster(roads)
DP = ndi.distance_transform_edt(P) * G; DR = ndi.distance_transform_edt(Rd) * G + 6
CAP = 20.0
D = np.minimum(np.minimum(DP, DR), CAP)
# a course doesn't run through buildings, car parks or streets of houses: there, as if 12 m further from a path
from PIL import Image, ImageDraw
Bm = Image.new('L', (N, N), 0); bd = ImageDraw.Draw(Bm)
for pg in built: bd.polygon([((x + R) / G, (y + R) / G) for x, y in pg], fill=1)
BU = np.array(Bm, bool)
D = np.where(BU, np.minimum(D + 12, CAP + 12), D)
# outside the park it is in: as if 10 m further (a little leeway at its edge, the boundary drawn roughly)
if parks:
    Pm = Image.new('L', (N, N), 0); pd = ImageDraw.Draw(Pm)
    for pg in parks: pd.polygon([((x + R) / G, (y + R) / G) for x, y in pg], fill=1)
    IN = ndi.binary_dilation(np.array(Pm, bool), iterations=int(15 / G))
    print('park cells', int(IN.sum()))
    D = np.where(IN, D, D + 10)
NEAR = np.where(DP <= DR, 0, 1)
_, (IJ, II) = ndi.distance_transform_edt(P & Rd, return_indices=True)  # each cell's nearest path or road cell

# ---------------------------------------------------------------- the course's line (world metres; y north)
X = np.array(C['line'][0]); Y = np.array(C['line'][1])
# its height at each point, by its distance round (the line's length is the lap)
EL = None
if o.elev and o.dem:
    PRF = json.load(open(o.elev))[o.id]
    cum = np.concatenate([[0], np.cumsum(np.hypot(np.diff(X), np.diff(Y)))])
    pr = np.array(PRF['elev'], float)
    EL = np.interp(cum / cum[-1] * PRF['lap'], pr[:, 0], pr[:, 1])
step = max(1, len(X) // 600); X, Y = X[::step], Y[::step]
if EL is not None: EL = EL[::step] - EL[::step].mean()
cx, cy = X.mean(), Y.mean(); X0, Y0 = X - cx, Y - cy
# the land's height on the same grid as the paths' (dem.py; holes filled from round about)
ZG = None
if EL is not None:
    from scipy.ndimage import map_coordinates
    dz = np.load(o.dem); Zd = dz['Z'].astype(float)
    if np.isnan(Zd).any():
        _, (aj, ai) = ndi.distance_transform_edt(np.isnan(Zd), return_indices=True); Zd = Zd[aj, ai]
    cc = (-R + (np.arange(N) + 0.5) * G - float(dz['x0'])) / float(dz['step'])
    JJ, II_ = np.meshgrid(cc, cc, indexing='ij')
    ZG = map_coordinates(Zd, [JJ, II_], order=1, mode='nearest'); ZG -= ZG.mean()
    ZG2 = ZG ** 2
    print('dem', Zd.shape, 'course climbs', round(float(EL.max() - EL.min()), 1), 'm')
def elev_rms(K, Ke, n):
    A = fftconvolve(ZG2, K[::-1, ::-1], mode='valid'); B = fftconvolve(ZG, Ke[::-1, ::-1], mode='valid')
    Cc = fftconvolve(ZG, K[::-1, ::-1], mode='valid')
    return np.sqrt(np.maximum(A - 2 * B + float((EL ** 2).sum()) - Cc ** 2 / n, 0) / n)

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
    if ZG is not None:
        Ke = np.zeros_like(K); np.add.at(Ke, (j, i), EL)
        S = S + o.elevw * elev_rms(K, Ke, len(u))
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
TURN = np.arange(-o.turn, o.turn + 0.1, 2 if o.turn <= 10 else 3)
for th in np.radians(TURN):
    for s in np.arange(o.smin, o.smax + 0.01, 0.04):
        c, ox, oy = best_shift(th, s)
        if best is None or c < best[0]: best = (c, th, s, ox, oy)
print('coarse', best[0], math.degrees(best[1]), best[2])
c0, th0, s0, _, _ = best
for th in th0 + np.radians(np.arange(-2, 2.01, 0.5)):
    for s in s0 + np.arange(-0.04, 0.041, 0.01):
        c, ox, oy = best_shift(th, s)
        if c < best[0]: best = (c, th, s, ox, oy)
c, th, s, ox, oy = best
ct, st = math.cos(th), math.sin(th)
A = np.array([[s * ct, -s * st, ox - s * (ct * cx - st * cy)], [s * st, s * ct, oy - s * (st * cx + ct * cy)]])
XA = np.array(C['line'][0])[::max(1, len(C['line'][0]) // 1500)]; YA = np.array(C['line'][1])[::max(1, len(C['line'][1]) // 1500)]
W1 = np.stack([XA, YA, np.ones_like(XA)], 1)
def score(A):
    e = W1 @ A.T
    i = np.clip(((e[:, 0] + R) / G).astype(int), 0, N - 1); j = np.clip(((e[:, 1] + R) / G).astype(int), 0, N - 1)
    d = D[j, i]
    return d.mean(), (d < 5).mean(), e, i, j, d
m0 = score(A)[0]
print(f'similarity: mean {m0:.1f} m')
if o.affine:
    for it, thr in enumerate([18, 14, 10, 8, 6, 6, 5, 5]):
        _, _, e, i, j, d = score(A)
        k = d < thr
        if k.sum() < 0.3 * len(d): break
        tx = II[j, i] * G - R + G / 2; ty = IJ[j, i] * G - R + G / 2
        wts = np.where(NEAR[j, i] == 0, 1.0, 0.4)[k]
        sw = np.sqrt(wts)[:, None]
        sol, *_ = np.linalg.lstsq(W1[k] * sw, np.stack([tx[k], ty[k]], 1) * sw, rcond=None)
        An = sol.T
        # not too far from a similarity: its two axes' scales within 25% of each other, and of the first fit's
        M = An[:, :2]; sv = np.linalg.svd(M, compute_uv=False)
        if sv[0] / sv[1] > 1.25 or not (0.75 * s < sv.mean() < 1.25 * s): break
        if score(An)[0] > score(A)[0] + 0.05: break
        A = An
mean, within = score(A)[:2]
# and as before: the plain distance to the nearest path or road
_, _, e, i, j, d = score(A)
dt = np.minimum(np.minimum(DP, DR - 6), 40)[j, i]; mean, within = float(dt.mean()), float((dt < 5).mean())
erms = None
if ZG is not None:
    ef = np.interp(np.arange(len(XA)) * (len(X) / len(XA)), np.arange(len(X)), EL)
    zz = ZG[j, i]; erms = float(np.sqrt((((zz - zz.mean()) - (ef - ef.mean())) ** 2).mean()))
    print(f'height misfit {erms:.1f} m')
sv = np.linalg.svd(A[:, :2], compute_uv=False)
print(f'{o.id}: mean {mean:.1f} m, within 5 m {within:.0%}, turn {math.degrees(th):.2f} deg, scale {s:.3f}, stretch {sv[0] / sv[1]:.3f}')
A = A.tolist()
os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True)
json.dump(dict(id=o.id, lat=lat0, lon=lon0, A=A, mean=float(mean), within5=float(within), turn=math.degrees(th), scale=float(s),
               ways=len(lines), elev_rms=erms), open(o.out, 'w'))
