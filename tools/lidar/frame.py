"""One frame for the fits. geofit.py's fits are in equirectangular metres (KY = 110540 m a degree of latitude); the scans and
the photographs are fetched in local web mercator metres (fetch.py), which run 0.4-0.7% longer north and south. Used as they
are, the land came out up to 15 m off the course's line. merc(F) is a fit's matrix in the fetching frame.

    python3 tools/lidar/frame.py [course ...]    moves a module built before this onto its line: the land, the trees, the
                                                 poles' list and both photographs, by the same amount. Only once (it says so
                                                 in the module's first line).
"""
import base64, json, math, os, re, sys
import numpy as np

KY, R = 110540, 6378137.0

def geofit(F): return 'ways' in F
def tomerc(n, la):  # geofit's metres north -> fetch.py's
    m = lambda d: np.log(np.tan(np.pi / 4 + np.radians(d) / 2))
    return (m(la + np.asarray(n, float) / KY) - m(la)) * R * math.cos(math.radians(la))
def frommerc(n, la):
    y = np.asarray(n, float) / (R * math.cos(math.radians(la))) + math.log(math.tan(math.pi / 4 + math.radians(la) / 2))
    return (np.degrees(2 * np.arctan(np.exp(y)) - np.pi / 2) - la) * KY
def merc(F, at=0.0):
    """The fit's matrix in fetch.py's frame, exact at `at` metres north of (lat, lon) and within 0.5 m for 1.5 km each way."""
    A = np.array(F['A'], float)
    if not geofit(F): return A
    n0, d = tomerc(at, F['lat']), 1000.0
    b = (tomerc(at + d, F['lat']) - tomerc(at - d, F['lat'])) / (2 * d)
    A[1] *= b; A[1, 2] += n0 - b * at
    return A

def main(ids):
    from PIL import Image
    H = os.path.dirname(os.path.abspath(__file__)); repo = os.path.join(H, '../..'); TAG = 'moved onto its line (tools/lidar/frame.py)'
    poles = open(os.path.join(H, 'poles.json')).read(); pm = os.path.join(repo, 'js/data/photoMaps.js'); maps = open(pm).read()
    for i in ids:
        F = json.load(open(os.path.join(H, f'fits/{i}.json'))); f = os.path.join(repo, f'js/data/lidar/{i}.js'); s = open(f).read()
        if not geofit(F) or TAG in s: print(i, 'nothing to do'); continue
        A = np.array(F['A']); M, t = A[:, :2], A[:, 2]; Mi = np.linalg.inv(M); la = F['lat']
        def new(p): q = np.asarray(p, float) @ M.T + t; q[:, 1] = frommerc(q[:, 1], la); return (q - t) @ Mi.T
        def old(p): q = np.asarray(p, float) @ M.T + t; q[:, 1] = tomerc(q[:, 1], la); return (q - t) @ Mi.T
        h, o = s.split('export const LIDAR = '); L = json.loads(o.strip().rstrip(';')); nx, ny, st = L['nx'], L['ny'], L['step']
        D = np.frombuffer(base64.b64decode(L['dem']), '<u2').reshape(ny, nx).astype(float)
        gx, gy = np.meshgrid(L['x0'] + (np.arange(nx) + .5) * st, L['y0'] + (np.arange(ny) + .5) * st)
        q = old(np.c_[gx.ravel(), gy.ravel()]); D = cubic(D, (q[:, 0] - L['x0']) / st - .5, (q[:, 1] - L['y0']) / st - .5)
        L['dem'] = base64.b64encode(np.clip(np.round(D), 0, 65535).astype('<u2').tobytes()).decode()
        T = np.frombuffer(base64.b64decode(L['trees']), '<i2').reshape(-1, 9).copy(); p0 = T[:, :2] / 10; p1 = new(p0)
        T[:, :2] = np.round(p1 * 10); L['trees'] = base64.b64encode(T.astype('<i2').tobytes()).decode()
        lines = h.split('\n'); lines[0] = lines[0].replace(' (tools/lidar/build.py', f'; {TAG} (tools/lidar/build.py', 1)
        assert TAG in lines[0], i
        open(f, 'w').write('\n'.join(lines) + 'export const LIDAR = ' + json.dumps(L) + (';\n' if o.rstrip().endswith(';') else '\n'))
        m = re.search(r'"%s": (\[\[.*?\]\])' % i, poles)
        if m: poles = poles.replace(m[0], '"%s": %s' % (i, json.dumps((np.round(new(json.loads(m[1])) * 10) / 10).tolist(), separators=(',', ':'))))
        # the photograph over the box (a few metres of it at one edge are mirrored)
        b = L['box']; jpg = os.path.join(repo, f'img/{i}-aerial.jpg'); im = np.asarray(Image.open(jpg).convert('RGB')); ph, pw = im.shape[:2]; r = (b[2] - b[0]) / pw
        g = old([[b[0], b[3]], [b[2], b[3]], [b[0], b[1]]]); pad = 64
        px = lambda w: np.c_[(w[:, 0] - b[0]) / r + pad, (b[3] - w[:, 1]) / r + pad]; c = px(g); W, Hh = pw, (b[3] - b[1]) / r
        cf = ((c[1] - c[0]) / W, (c[2] - c[0]) / Hh)
        Image.fromarray(np.pad(im, ((pad, pad), (pad, pad), (0, 0)), 'reflect')).transform((pw, ph), Image.AFFINE,
            (cf[0][0], cf[1][0], c[0][0], cf[0][1], cf[1][1], c[0][1]), resample=Image.BICUBIC).save(jpg, quality=84, optimize=True)
        # the card's photograph stays as it is; where it lies on the map moves (world metres: one map unit is kk of them)
        m = re.search(r'"%s": (\[[^\]]*\])' % i, maps); a, _, _, d, e, v = json.loads(m[1]); P = PLACED[i]
        Y = [P['oy'] - v * P['k'], P['oy'] - (v + d) * P['k']]; x = P['ox'] + (e + a / 2) * P['k']; Y2 = new([[x, Y[0]], [x, Y[1]]])[:, 1]
        maps = maps.replace(m[0], '"%s": %s' % (i, json.dumps([a, 0, 0, round((Y2[0] - Y2[1]) / P['k'], 4), e, round((P['oy'] - Y2[0]) / P['k'], 4)])))
        mv = np.hypot(*(p1 - p0).T); print(f'{i}: moved {mv.min():.1f} to {mv.max():.1f} m, {len(T)} trees')
    open(os.path.join(H, 'poles.json'), 'w').write(poles); open(pm, 'w').write(maps)

def cubic(D, x, y):
    """Catmull-Rom on the grid D (rows y), the edge's value beyond it."""
    ny, nx = D.shape; i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j
    w = lambda t: [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, (t - 1) * t * t / 2]
    a, b = w(u), w(v); o = np.zeros(len(x))
    for q in range(4):
        for p in range(4): o += b[q] * a[p] * D[np.clip(j + q - 1, 0, ny - 1), np.clip(i + p - 1, 0, nx - 1)]
    return o.reshape(D.shape)

if __name__ == '__main__':
    import subprocess
    ids = sys.argv[1:]
    PLACED = json.loads(subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plan.mjs'), 'placed', *ids], capture_output=True, text=True, check=True).stdout)
    PLACED = {k: v.get('placed', v) for k, v in PLACED.items()}
    main(ids)
