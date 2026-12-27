#!/usr/bin/env python3
"""
The buildings around a course that OpenStreetMap hasn't got, into js/data/built/<id>.js (lidar.js puts them with js/data/osm's):

  python3 tools/lidar/outlines.py --id wartburg --work /tmp/work [--reach 700]

Where they stand: Microsoft's Global ML Building Footprints (https://github.com/microsoft/GlobalMLBuildingFootprints, ODbL 1.0),
outlines drawn from aerial and satellite photographs; in New Zealand, where it has none, LINZ's NZ Building Outlines (CC BY 4.0, 'outlines': 'linz' in
outlines.json). How tall: the course's own laser scan (USGS 3DEP), the roof over the ground
beside it. Left out: one the game has already (js/data/osm, the course's own structures), under --minarea, within --clear of the
course, across a street, under half of it a roof in the scan (gone, or never there: built since, it is listed by name of 'keep' in
outlines.json, looked at on the photograph), and those listed there under 'not' ('drawn': by
hand on the photograph, in place of a wrong one). A course with no scan: heights by size.
Needs: pip install "laspy[lazrs]" numpy scipy
"""
import argparse, csv, io, json, math, os, re, subprocess, sys, time, urllib.parse, urllib.request, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.spatial import cKDTree
from pull import pull

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
ap = argparse.ArgumentParser()
ap.add_argument('--id', required=True); ap.add_argument('--work', required=True)
ap.add_argument('--reach', type=float, default=700); ap.add_argument('--minarea', type=float, default=20)
ap.add_argument('--clear', type=float, default=8)
ap.add_argument('--lean', action='store_true', help='throw the scan away once each roof is measured (kept in <id>.roofs.json)')
o = ap.parse_args()
os.makedirs(o.work, exist_ok=True)
SEEN = json.load(open(os.path.join(HERE, 'outlines.json'))).get(o.id, {})
F = json.load(open(os.path.join(HERE, 'fits', o.id + '.json'))); lat0, lon0 = F['lat'], F['lon']
o.merc = 'ways' not in F  # (the fit's own metres: fetch.py's, local web mercator, but for geofit.py's: frame.py)
A = np.array(F['A'], float); M = np.linalg.inv(np.vstack([A, [0, 0, 1]]))
C0 = math.cos(math.radians(lat0)); KX, KY, R = 111320 * C0, 110540, 6378137.0
MY0 = math.log(math.tan(math.pi / 4 + math.radians(lat0) / 2))


def world(ll):
    ll = np.asarray(ll, float); e = (ll[:, 0] - lon0) * KX; n = (ll[:, 1] - lat0) * KY
    if o.merc: n = (np.log(np.tan(np.pi / 4 + np.radians(ll[:, 1]) / 2)) - MY0) * R * C0
    return np.c_[M[0, 0] * e + M[0, 1] * n + M[0, 2], M[1, 0] * e + M[1, 1] * n + M[1, 2]]


def lonlat(p):
    p = np.asarray(p, float); e, n = (np.c_[p, np.ones(len(p))] @ A.T).T
    la = np.degrees(2 * np.arctan(np.exp(n / (R * C0) + MY0)) - np.pi / 2) if o.merc else lat0 + n / KY
    return np.c_[lon0 + e / KX, la]


def get(url, n=4):
    for i in range(n):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'course-tool/1.0'}), timeout=120)
        except Exception:
            if i == n - 1: raise
            time.sleep(2 * i + 2)


def whole(url, n=6):
    for i in range(n):
        try:
            with get(url) as h: return h.read()
        except Exception:  # (cut off half way)
            if i == n - 1: raise
            time.sleep(i + 1)


def area(p): x, y = p[:, 0], p[:, 1]; return abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2


def within(p, q):
    """which of the points q are inside p"""
    q = np.asarray(q, float).reshape(-1, 2); r = np.zeros(len(q), bool)
    for (xa, ya), (xb, yb) in zip(p, np.roll(p, -1, 0)):
        u = (ya > q[:, 1]) != (yb > q[:, 1]); r[u] ^= q[u, 0] < xa + (q[u, 1] - ya) * (xb - xa) / (yb - ya)
    return r


def walls(p, step=1.0):
    return np.concatenate([a + (b - a) * np.arange(0, 1, step / max(step, np.hypot(*(b - a))))[:, None] for a, b in zip(p, np.roll(p, -1, 0))])


class Feet:
    """footprints, and whether one overlaps (or nearly) any of them"""
    def __init__(s): s.P, s.c, s.r = [], [], []
    def add(s, p): p = np.asarray(p, float); c = p.mean(0); s.P.append(p); s.c.append(c); s.r.append(np.hypot(*(p - c).T).max())
    def hit(s, p, gap=0.0):
        if not s.P: return False
        c = p.mean(0); r = np.hypot(*(p - c).T).max(); W = np.vstack([walls(p), [c]])
        for k in np.nonzero(np.hypot(*(np.array(s.c) - c).T) < np.array(s.r) + r + gap)[0]:
            q = s.P[k]
            if within(q, W).any() or within(p, np.vstack([q, [s.c[k]]])).any(): return True
            if gap and cKDTree(walls(q)).query(W)[0].min() < gap: return True
        return False


def fewer(p, tol=0.5):
    """an outline without the corners that hardly turn it, or stand out less than tol"""
    p = [tuple(q) for q in p]
    while len(p) > 4:
        d = []
        for i, b in enumerate(p):
            a, c = p[i - 1], p[(i + 1) % len(p)]; l = math.dist(a, c)
            d.append(abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l if l > .1 else 0)
        k = int(np.argmin(d))
        if d[k] > tol: break
        p.pop(k)
    return np.array(p)


# ---------------------------------------------------------------- what is there
N = json.loads(subprocess.run(['node', os.path.join(HERE, 'near.mjs'), o.id], capture_output=True, check=True, text=True).stdout)
LINE = np.c_[N['X'], N['Y']]; T = cKDTree(LINE)
js = open(os.path.join(ROOT, 'js/data/osm', o.id + '.js')).read(); OSM = json.loads(js[js.index('OSM = ') + 6:].rstrip().rstrip(';'))
have = Feet()
for b in OSM['blds']: have.add(np.array(b[1:1 + (len(b) - 1) // 2 * 2]).reshape(-1, 2))  # (a last number: looks.py)
for f in N['feet']: have.add(f)
rp, rw = [], []
for r in OSM['roads']:
    q = np.array(r[3:]).reshape(-1, 2)
    for a, b in zip(q, q[1:]):
        m = max(1, int(np.hypot(*(b - a)))); rp += [a + (b - a) * k / m for k in range(m)]; rw += [r[1] / 2] * m
ROAD = cKDTree(rp) if rp else None; rw = np.array(rw)

# ---------------------------------------------------------------- the outlines
lo, hi = LINE.min(0) - o.reach, LINE.max(0) + o.reach
L = lonlat([lo, [lo[0], hi[1]], hi, [hi[0], lo[1]]]); bb = (*L.min(0), *L.max(0))
raw = os.path.join(o.work, o.id + '.outlines.json')
if SEEN.get('outlines') == 'linz' and not os.path.exists(raw):  # (New Zealand: Microsoft has none there, the country's own survey has)
    U = 'https://services.arcgis.com/xdsHIIxuCWByZiCB/arcgis/rest/services/LINZ_NZ_Building_Outlines/FeatureServer/0/query?'; out = []
    while True:
        J = json.loads(whole(U + urllib.parse.urlencode(dict(where='1=1', geometry=','.join(f'{v:.6f}' for v in bb), geometryType='esriGeometryEnvelope', inSR=4326, outSR=4326, outFields='building_id', orderByFields='building_id', f='geojson', resultRecordCount=2000, resultOffset=len(out)))))
        out += [g['geometry']['coordinates'][0] for g in J['features'] if g['geometry'] and g['geometry']['type'] == 'Polygon']
        if not J.get('properties', {}).get('exceededTransferLimit') or not J['features']: break
    json.dump(out, open(raw, 'w'))
if SEEN.get('outlines') == 'bdtopo' and not os.path.exists(raw):  # (France: IGN's BD TOPO, whose buildings have their measured heights)
    U = 'https://data.geopf.fr/wfs/ows?'; out = []
    while True:
        J = json.loads(whole(U + urllib.parse.urlencode(dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES='BDTOPO_V3:batiment', SRSNAME='CRS:84', OUTPUTFORMAT='application/json', COUNT=1000, STARTINDEX=len(out), SORTBY='cleabs', BBOX=','.join(f'{v:.6f}' for v in bb) + ',CRS:84'))))
        out += [[[q[:2] for q in g['geometry']['coordinates'][0][0]], g['properties'].get('hauteur') or 0] if g['geometry'] and g['properties'].get('etat_de_l_objet') == 'En service' else None for g in J['features']]
        if len(J['features']) < 1000: break
    json.dump([q for q in out if q], open(raw, 'w'))
if not os.path.exists(raw):
    ix = os.path.join(o.work, 'index.csv')
    if not os.path.exists(ix): open(ix, 'wb').write(get('https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv').read())
    def key(lon, lat, z=9):
        s = math.sin(math.radians(lat)); x = int((lon + 180) / 360 * 2 ** z); y = int((.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * 2 ** z)
        return ''.join(str(((x >> i) & 1) + 2 * ((y >> i) & 1)) for i in range(z - 1, -1, -1))
    K = {key(a, b) for a in (bb[0], bb[2]) for b in (bb[1], bb[3])}; out = []; pat = re.compile(rb'\[\[\[(-?[\d.]+), ?(-?[\d.]+)')
    for r in csv.DictReader(open(ix)):
        if r['QuadKey'].zfill(9) not in K: continue
        d = zlib.decompressobj(31); rest = b''
        with get(r['Url']) as h:
            while True:
                c = h.read(1 << 20); S = (rest + (d.decompress(c) if c else d.flush())).split(b'\n'); rest = S.pop()
                for l in S:
                    m = pat.search(l)
                    if m and bb[0] < float(m[1]) < bb[2] and bb[1] < float(m[2]) < bb[3]: out.append(json.loads(l)['geometry']['coordinates'][0])
                if not c: break
    json.dump(out, open(raw, 'w'))
rings = json.load(open(raw))
tall = SEEN.get('outlines') == 'bdtopo'
rings = [(r[0], r[1]) if tall else (r, 0) for r in rings]

# ---------------------------------------------------------------- the scan: a point about every 0.7 m, 40 million at most (it must fit in memory)
npz = os.path.join(o.work, o.id + '.scan.npz'); rf = os.path.join(o.work, o.id + '.roofs.json')
ROOFS = json.load(open(rf)) if os.path.exists(rf) else None  # (measured already: the scan isn't asked for again)
src = re.search(r'land and its trees from (\S+) \(USGS 3DEP', open(os.path.join(ROOT, 'js/data/lidar', o.id + '.js')).read(600))
src = SEEN['scan'] if 'scan' in SEEN else src[1] if src and src[1] != 'None' else None  # ('scan': the scan's name in the public copies, where the land's is another; null: it can't be had any more; 'epsg': its tiles don't say theirs, in feet)
def tiles():
    """the scan's own tiles from the National Map, where the public copies haven't got it: every third point"""
    import laspy
    from pyproj import CRS, Transformer
    q = 'https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Lidar%20Point%20Cloud%20(LPC)&max=200&bbox=' + ','.join(f'{v:.5f}' for v in bb)
    for i in range(8):
        J = json.loads(whole(q))
        if J.get('items'): break
        time.sleep(4)
    U = [t['downloadURL'] for t in J.get('items', []) if src in t['downloadURL']]; print(o.id, len(U), 'tiles', flush=True); Q = []
    def tile(u):
        f = os.path.join(o.work, os.path.basename(u) + '.npz')
        if not os.path.exists(f):
            g = pull(u, o.work); q = laspy.read(g); os.remove(g); k = np.arange(len(q.x)) % 3 == 0; crs = q.header.parse_crs() or CRS.from_epsg(SEEN['epsg']); zu = .3048 if 'epsg' in SEEN else 1; crs = crs.sub_crs_list[0] if crs.is_compound else crs
            lo, la = Transformer.from_crs(crs, 4326, always_xy=True).transform(np.asarray(q.x)[k], np.asarray(q.y)[k])
            m = (lo > bb[0]) & (lo < bb[2]) & (la > bb[1]) & (la < bb[3]); w = world(np.c_[lo[m], la[m]])
            np.savez(f, p=np.c_[w, np.asarray(q.z)[k][m] * zu].astype(np.float32), c=np.c_[np.asarray(q.classification)[k][m], np.asarray(q.number_of_returns)[k][m]].astype(np.uint8))
        z = np.load(f); return z['p'], z['c']
    return [tile(u) for u in U]  # (one after the other: each comes in eight pieces at a time)


if SEEN.get('tiles') and ROOFS is None and not os.path.exists(npz): Q = tiles(); np.savez(npz, p=np.concatenate([q[0] for q in Q]), c=np.concatenate([q[1] for q in Q]))
if src and ROOFS is None and not os.path.exists(npz):
    import laspy
    U = f'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{src}/'
    I = json.loads(whole(U + 'ept.json')); B = I['bounds']; W = B[3] - B[0]
    m3 = lambda ll: (math.radians(ll[0]) * R, math.log(math.tan(math.pi / 4 + math.radians(ll[1]) / 2)) * R)
    bx = (*m3(bb[:2]), *m3(bb[2:])); deep = max(d for d in range(25) if W / 2 ** d / I['span'] > 0.7 / C0) + 1
    def hit(k): d, x, y, _ = map(int, k.split('-')); s = W / 2 ** d; return B[0] + x * s < bx[2] and B[0] + (x + 1) * s > bx[0] and B[1] + y * s < bx[3] and B[1] + (y + 1) * s > bx[1]
    H = {}
    def load(k):
        h = json.loads(whole(f'{U}ept-hierarchy/{k}.json')); H.update({q: n for q, n in h.items() if n != -1})
        for q, n in h.items():
            if n == -1 and hit(q) and int(q.split('-')[0]) <= deep: load(q)
    load('0-0-0-0'); keys = [k for k, n in H.items() if n > 0 and hit(k) and int(k.split('-')[0]) <= deep]
    def piece(k):
        q = laspy.read(io.BytesIO(whole(f'{U}ept-data/{k}.laz'))); X, Y = np.asarray(q.x), np.asarray(q.y); m = (X > bx[0]) & (X < bx[2]) & (Y > bx[1]) & (Y < bx[3])
        w = world(np.c_[np.degrees(X[m] / R), np.degrees(2 * np.arctan(np.exp(Y[m] / R)) - np.pi / 2)])
        return np.c_[w, np.asarray(q.z)[m]].astype(np.float32), np.c_[np.asarray(q.classification)[m], np.asarray(q.number_of_returns)[m]].astype(np.uint8)
    with ThreadPoolExecutor(12) as ex: Q = list(ex.map(piece, keys))
    np.savez(npz, p=np.concatenate([q[0] for q in Q]), c=np.concatenate([q[1] for q in Q]))
scan = np.load(npz) if src and ROOFS is None else None
if scan:
    P, cl = scan['p'], scan['c']; k = len(P) // 40000000 + 1; P, cl = P[::k], cl[::k]; ok = ~np.isin(cl[:, 0], (7, 18)); P, cl = P[ok], cl[ok]
    G = P[cl[:, 0] == 2]; GT = cKDTree(G[:, :2]); S = 8.0; ck = np.floor(P[:, :2] / S).astype(int); ck = ck[:, 0] * 100003 + ck[:, 1]; od = np.argsort(ck); ck = ck[od]


def measured(p):
    """roof(p), kept: an outline drawn or changed since asks for the scan again"""
    k = ','.join(f'{v:.1f}' for v in (*p.mean(0), area(p)))
    if ROOFS is not None and k not in ROOFS: sys.exit(f'{o.id}: not measured yet, take {rf} away: {k}')
    if ROOFS is None: NEW[k] = [float(v) for v in roof(p)]; return NEW[k]
    return ROOFS[k]


NEW = {}


def roof(p):
    """how much of an outline is a roof in the scan, its ridge and its middle height over the ground beside it"""
    a, b = np.floor((p.min(0)) / S).astype(int), np.floor(p.max(0) / S).astype(int); I = []
    for i in range(a[0], b[0] + 1):
        for j in range(a[1], b[1] + 1): k = i * 100003 + j; I.append(od[np.searchsorted(ck, k):np.searchsorted(ck, k, 'right')])
    I = np.concatenate(I); I = I[within(p, P[I, :2])]
    if len(I) < 8: return 0, 0, 0
    g = G[GT.query(walls(p, 3.0), 4)[1].ravel(), 2]; h = P[I, 2] - np.median(g); one = cl[I, 1] < 2; up = one & (h > 1.8)  # (pulses that came back once: a tree over the roof splits them)
    if up.sum() < 6: return 0, 0, 0
    s, u = up.sum() / max(one.sum(), 8), np.sort(h[up]); most = 3 + 0.55 * math.sqrt(area(p))
    # the roof is where most of them lie, within 2 m of each other; what is far over it is a tree's top. A house taller than its
    # width allows is a tree too, unless nearly all of it is one flat level (a tower): then what lies lower is looked at
    while len(u) > 5:
        n = np.searchsorted(u, u + 2.0, 'right') - np.arange(len(u)); k = int(np.argmax(n)); q = u[u < u[k] + 3.5]; q = q[q > u[k] - 1.5]
        if np.median(q) <= max(most, 6) or n[k] > 0.8 * up.sum() and np.std(u[k:k + n[k]]) < 0.45: return s, float(np.percentile(q, 93)), float(np.median(q))
        u = u[u < u[k] - 0.5]
    return s, 0, 0  # (a roof, but how high can't be told)


at = lambda c, key: any(math.dist(c, q) < 6 for q in SEEN.get(key, []))
n = dict(all=0, have=0, course=0, street=0, small=0, far=0, gone=0, seen=0); out = []; gone = []; by = []
DRAWN = [q if isinstance(q, dict) else {'at': q} for q in SEEN.get('drawn', [])]  # (h: its height; near: how close to the course it may stand, where it really does)
for p, told, close, drawn in sorted([(world(r)[:-1], h, o.clear, False) for r, h in rings] + [(np.array(q['at'], float), q.get('h', 0), q.get('near', o.clear), True) for q in DRAWN], key=lambda p: -area(p[0])):
    n['all'] += 1; c = p.mean(0); W = walls(p); d = T.query(W)[0].min()
    if d > o.reach: n['far'] += 1; continue
    if area(p) < o.minarea: n['small'] += 1; continue
    if not drawn and have.hit(p, 1.0): n['have'] += 1; continue
    if at(c, 'not'): n['seen'] += 1; continue
    if d < close or within(p, LINE).any(): n['course'] += 1; continue
    if ROAD:
        q, k = ROAD.query(W, distance_upper_bound=12); m = np.isfinite(q)
        if (q[m] < rw[k[m]] + 0.3).any() or within(p, np.array(rp)[[i for i in ROAD.query_ball_point(c, np.hypot(*(p - c).T).max())]]).any(): n['street'] += 1; continue
    s, ridge, mid = (1, told, told) if told or not src else measured(p); a = area(p)
    if s < 0.5 and not at(c, 'keep'): n['gone'] += 1; gone.append([round(float(v), 1) for v in c] + [round(a), round(float(s), 2), round(float(d))]); continue
    if s < 0.5: ridge = mid = 0  # (kept, though the scan is older than it: its height by its size)
    p = fewer(p); a = area(p); big = a > 700 or mid > 8
    h = (mid if big else ridge) if mid else (2.6 if a < 35 else 3.2 if a < 70 else 3.6 if a / max(math.dist(q, r) for q in p for r in p) < 6 else 5.5 if a < 400 else 6)  # (long and under 6 m wide: a mobile home, a row of sheds)
    if h > 2 * a ** 0.5: h = 2.6 if a < 35 else 3.2 if a < 70 else 5.5  # (over twice as tall as it is wide: a tree or a mast, not its roof)
    if told: h = max(2.3, told)
    if not told: have.add(p)  # (BD TOPO draws a house's parts side by side, never twice)
    by.append(d); out.append([round(max(2.3, min(h, 60)), 1)] + [round(float(v), 1) for q in p for v in q])
if src and ROOFS is None:
    json.dump(NEW, open(rf, 'w'))
    if o.lean: os.remove(npz)
json.dump(gone, open(os.path.join(o.work, o.id + '.gone.json'), 'w'))
out.sort(key=lambda b: (b[1], b[2]))
f = os.path.join(ROOT, 'js/data/built', o.id + '.js'); os.makedirs(os.path.dirname(f), exist_ok=True)
with open(f, 'w') as h:
    FROM = 'LINZ NZ Building Outlines (Toitū Te Whenua Land Information New Zealand, CC BY 4.0)' if SEEN.get('outlines') == 'linz' else 'BD TOPO (IGN, Licence Ouverte 2.0)' if tall else 'the photograph (PNOA, CC BY 4.0 scne.es), by hand' if not rings else 'Microsoft\n// Global ML Building Footprints (ODbL 1.0)'
    h.write(f"""// {o.id}: buildings OpenStreetMap hasn't got, in the game's world meters (tools/lidar/outlines.py; do not edit). Outlines: {FROM}; heights: {src + ' (USGS 3DEP)' if src else 'by size'}. [height (m; a pitched roof's ridge), x0, y0, ...]
export const BUILT = """ + json.dumps(out, separators=(',', ':')) + ';\n')
hs = np.array([b[0] for b in out] or [0]); by = np.array(by); print(o.id, 'kept', len(out), 'within 100 m', int((by <= 100).sum()), n, 'heights', np.percentile(hs, [5, 50, 95]).round(1), 'kB', os.path.getsize(f) // 1024)
