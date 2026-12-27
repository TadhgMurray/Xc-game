#!/usr/bin/env python3
"""
What grows under the trees by a course, from the laser's own points (USGS 3DEP, kept for the public on S3): how much of the light that
got under the crowns was stopped between 0.4 and 4 m up, each 8 m within 47 m of any of its routes, 0 (no roof over it) to 15.

  node tools/lidar/brushLines.mjs work/lines [id...]      the routes
  python3 tools/lidar/brush.py work [id...]               work/pts/<id>.npz (kept), js/data/brush/<id>.js
  node tools/lidar/pack.mjs <id>...                       data/brush/<id>.bin.gz

Do it again when a course's fit is changed (tests/brush.test.js says which); take its work/pts file away first.
"""
import base64, glob, io, json, math, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, laspy
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
H = os.path.dirname(os.path.abspath(__file__)); repo = os.path.join(H, '../..'); sys.path.append(H)
from frame import merc
W = sys.argv[1]; BASE = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/'; R = 6378137.0; FAR = 45; C = 8
# surveys not on S3 by the name the land was built from: others over the same ground, the first with points there taken
ELSE = dict(abbey=['FL_Peninsular_Sumter_2018', 'FL_PascoCo_2011'], ashcreek=['OR_WWildfires_2_A22', 'OR_WWildfires_1_A22'],
            casper=['WY_SouthCentral_1_2020', 'USGS_LPC_WY_Casper_Natrona_2015_LAS_2017'], eagle=['ID_SouthernID_2_2018', 'ID_SouthernID_21_2018', 'USGS_LPC_ID_FEMAHQ_2018_LAS_2019'],
            harlow=['CO_DRCOG_2_2020', 'CO_DRCOG_1_2020', 'CO_NWCO_2_2020'], hereford=['USGS_LPC_MD_PA_SandySupp_2014_LAS_2016', 'MD_VA_NCB_KGeorge_1_2020'],
            lane=['OR_McKenzieRiver_1_2021', 'OR_WWildfires_1_A22'], mciver=['OR_WWildfires_2_A22'], nrc=['OK_Statewide_1_D22', 'OK_Statewide_2_D22'],
            slcrac=['UT_StatewideNCentral_4_2020', 'UT_StatewideCenSouth_1_2020', 'USGS_LPC_UT_Wasatch_L4_2013_LAS_2016'], walkingstick=['CO_Eastern_B5_2018'],
            wickham=['CT_Statewide_B4_2016', 'CT_Statewide_B6_2016', 'USGS_LPC_CT_Sandy_2014_LAS_2015'])
def get(u):
    for i in range(5):
        try:
            with urllib.request.urlopen(u, timeout=60) as r: return r.read()
        except Exception as e:
            if i == 4: raise
            time.sleep(2 * (i + 1))
def one(id):
    for survey in ELSE.get(id, [None]):
        if points(id, survey): return
def points(id, survey):
    out = f'{W}/pts/{id}.npz'
    if os.path.exists(out): return True
    d = json.load(open(f'{W}/lines/{id}.json')); m = re.search(r'from ([A-Za-z0-9_\-]+) \(USGS 3DEP', d['src'])
    if not m and not survey: return True
    F = json.load(open(f'{repo}/tools/lidar/fits/{id}.json')); A = merc(F); M, t = A[:, :2], A[:, 2]; Mi = np.linalg.inv(M)
    la, lo = F['lat'], F['lon']; k = 1 / math.cos(math.radians(la)); mx0 = math.radians(lo) * R; my0 = math.log(math.tan(math.pi / 4 + math.radians(la) / 2)) * R
    L = np.array(d['L'])[::3, :2]; P = (L @ M.T + t) * k + [mx0, my0]; T = cKDTree(P); far = (FAR + 6) * k
    ept = survey or m[1]; info = json.loads(get(BASE + ept + '/ept.json')); B = info['bounds']
    def hit(key):
        D, x, y, z = map(int, key.split('-')); s = (B[3] - B[0]) / 2 ** D; c = [B[0] + (x + .5) * s, B[1] + (y + .5) * s]
        dd = np.maximum(np.abs(P - c) - s / 2, 0); return (dd ** 2).sum(1).min() < far ** 2
    hier = {}
    def load(key):
        h = json.loads(get(f'{BASE}{ept}/ept-hierarchy/{key}.json')); subs = [q for q, n in h.items() if n == -1 and hit(q)]
        for q, n in h.items():
            if n != -1: hier[q] = n
        with ThreadPoolExecutor(8) as ex: list(ex.map(load, subs))
    load('0-0-0-0'); keys = [q for q, n in hier.items() if n > 0 and hit(q)]
    def piece(q):
        l = laspy.read(io.BytesIO(get(f'{BASE}{ept}/ept-data/{q}.laz'))); xy = np.c_[np.asarray(l.x), np.asarray(l.y)]
        dd, _ = T.query(xy, distance_upper_bound=far); w = np.isfinite(dd); q = ((xy[w] - [mx0, my0]) / k - t) @ Mi.T
        return q[:, 0], q[:, 1], np.asarray(l.z)[w], np.asarray(l.classification)[w], np.asarray(l.return_number)[w], np.asarray(l.number_of_returns)[w]
    with ThreadPoolExecutor(8) as ex: r = list(ex.map(piece, keys))
    if sum(len(a[0]) for a in r) < 1e5: return False
    c = lambda j, ty: np.concatenate([a[j] for a in r]).astype(ty)
    np.savez(out, x=c(0, 'f4'), y=c(1, 'f4'), z=c(2, 'f4'), c=c(3, 'u1'), rn=c(4, 'u1'), nr=c(5, 'u1')); print(id, len(keys), 'pieces', sum(len(a[0]) for a in r), flush=True)
    return True
def grid(id):
    if not os.path.exists(f'{W}/pts/{id}.npz'): return
    d = json.load(open(f'{W}/lines/{id}.json')); P = np.load(f'{W}/pts/{id}.npz'); x, y, z, c, rn = (P[k] for k in ('x', 'y', 'z', 'c', 'rn')); L = np.array(d['L']); xy = L[:, :2]
    x0, y0 = np.floor((xy.min(0) - 48) / C) * C; nx, ny = (np.ceil((xy.max(0) + 48 - [x0, y0]) / C)).astype(int)
    g = c == 2; G = np.zeros((ny * 4, nx * 4)); n = G.copy(); gi = ((x[g] - x0) / 2).astype(int); gj = ((y[g] - y0) / 2).astype(int); k = (gi >= 0) & (gj >= 0) & (gi < nx * 4) & (gj < ny * 4)
    np.add.at(G, (gj[k], gi[k]), z[g][k]); np.add.at(n, (gj[k], gi[k]), 1); G = np.where(n > 0, G / np.maximum(n, 1), np.nan); ii = ndi.distance_transform_edt(np.isnan(G), return_distances=False, return_indices=True); G = ndi.gaussian_filter(G[tuple(ii)], .6)
    H = z - ndi.map_coordinates(G, [(y - y0) / 2 - .5, (x - x0) / 2 - .5], order=1, mode='nearest'); ok = (H < 50) & (H > -2) & ~np.isin(c, [6, 7, 18]); i = ((x - x0) / C).astype(int); j = ((y - y0) / C).astype(int); ok &= (i >= 0) & (j >= 0) & (i < nx) & (j < ny)
    A = lambda m: np.bincount((j * nx + i)[ok & m], minlength=nx * ny).reshape(ny, nx).astype(float)
    lo, gr, hi, f = A((H > .4) & (H < 4)), A(H <= .4), A((rn == 1) & (H > 4)), A(rn == 1)
    s = lambda a: ndi.uniform_filter(a, 1); low = s(lo) / np.maximum(s(lo) + s(gr), 1); roof = hi / np.maximum(f, 1)
    lai = -np.log(1 - np.minimum(low, .9)) / .5; q = np.where((roof > .3) & (lo + gr > 8), np.clip(np.round(lai * 5), 1, 15), 0)
    # (nothing over 47 m from the line)
    jj, ii_ = np.mgrid[0:ny, 0:nx]; dd, _ = cKDTree(xy).query(np.c_[(ii_.ravel() + .5) * C + x0, (jj.ravel() + .5) * C + y0]); q[dd.reshape(ny, nx) > 47] = 0
    b = q.astype(np.uint8).ravel(); b = np.append(b, np.uint8(0)) if len(b) % 2 else b; b = b[::2] | b[1::2] << 4
    print(id, nx, ny, 'cells', int((q > 0).sum()), 'mean', round(float(q[q > 0].mean()), 2) if (q > 0).any() else 0, np.percentile(q[q > 0], [10, 50, 90]) if (q > 0).any() else '')
    F = json.load(open(f'{repo}/tools/lidar/fits/{id}.json')); fit = [round(float(v), 5) for r in F['A'] for v in r] + [round(F['lat'], 6), round(F['lon'], 6)]
    B = dict(x0=int(x0), y0=int(y0), nx=int(nx), ny=int(ny), fit=fit, q=base64.b64encode(b.tobytes()).decode())
    open(f'{repo}/js/data/brush/{id}.js', 'w').write(f"// {id}: how thick it is under the trees by the course, each 8 m, from the laser's points (tools/lidar/brush.py; do not edit)\nexport const BRUSH = {json.dumps(B)};\n")
os.makedirs(f'{W}/pts', exist_ok=True)
for id in sys.argv[2:] or sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{W}/lines/*.json')):
    try: one(id); grid(id)
    except Exception as e: print(id, 'FAILED', repr(e)[:200], flush=True)
