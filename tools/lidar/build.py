#!/usr/bin/env python3
"""
Turn a LiDAR cloud (fetch.py's npz: x east, y north in metres from the course origin, z, c class, rn, nr) into
what the chase view draws:
  - the land: a DEM of the ground points (class 2) every --step metres, holes filled from the nearest ground
  - the trees: one per crown, found on the canopy height model (the highest return over the land in each
    metre), each with where it stands, its height, its crown's radius at four heights and where the crown starts
  - the buildings: roofs (flat, single-return patches standing over the land) as footprint cells with a height

Writes a JS module (--out) the game loads lazily. Coordinates stay east/north (the game's world for LaVern).
Trees in this survey are not classified (class 1 holds trees and roofs alike): a cell is leaves and branches
where many of its pulses came back more than once, roof where almost none did.
"""
import argparse, base64, json
import numpy as np
from scipy import ndimage as ndi
from skimage.segmentation import watershed
from skimage.feature import peak_local_max

ap = argparse.ArgumentParser()
ap.add_argument('npz'); ap.add_argument('--out', required=True); ap.add_argument('--id', default='lavern')
ap.add_argument('--step', type=float, default=4.0)
ap.add_argument('--box', type=float, nargs=4, help='x0 y0 x1 y1 to keep (default: the cloud)')
ap.add_argument('--source', default='USGS 3DEP airborne LiDAR')
ap.add_argument('--wires', action='store_true', help='take out what is power lines rather than trees (tall, narrow, nothing in the lower half, few trees by it)')
ap.add_argument('--lines', action='store_true', help='with --wires: also the wires that pass for neighbors of each other (high, narrow, few real trees by them, or in a straight row), and pylons and lamp posts')
ap.add_argument('--clear', type=json.loads, default=[], help='JSON [[[x, y], ...], ...]: places with no trees, where stands, fences or parked trucks were taken for them')
ap.add_argument('--split', action='store_true', help='split crowns too wide for their height (smooth young woods)')
o = ap.parse_args()

d = np.load(o.npz)
x, y, z, c, rn, nr = (d[k] for k in ('x', 'y', 'z', 'c', 'rn', 'nr'))
if o.box:
    k = (x >= o.box[0]) & (x < o.box[2]) & (y >= o.box[1]) & (y < o.box[3])
    x, y, z, c, rn, nr = x[k], y[k], z[k], c[k], rn[k], nr[k]
if o.box: x0, y0, x1, y1 = np.floor(o.box[0]), np.floor(o.box[1]), np.ceil(o.box[2]), np.ceil(o.box[3])
else:
    x0, y0 = np.floor(x.min()), np.floor(y.min())
    x1, y1 = np.ceil(x.max()), np.ceil(y.max())

# ---------------------------------------------------------------- the land
S = o.step
nx, ny = int((x1 - x0) / S) + 1, int((y1 - y0) / S) + 1
g = c == 2
gi = np.clip(((x[g] - x0) / S).astype(int), 0, nx - 1); gj = np.clip(((y[g] - y0) / S).astype(int), 0, ny - 1)
sm = np.zeros((ny, nx)); cnt = np.zeros((ny, nx))
np.add.at(sm, (gj, gi), z[g]); np.add.at(cnt, (gj, gi), 1)
dem = np.where(cnt > 0, sm / np.maximum(cnt, 1), np.nan)
hole = np.isnan(dem)
_, (ii, jj) = ndi.distance_transform_edt(hole, return_indices=True)
dem = dem[ii, jj]
dem = ndi.gaussian_filter(dem, 0.5)  # (the mean of each cell is noisy by a few cm; no step between cells)
print('dem', nx, ny, 'holes %.1f%%' % (100 * hole.mean()), 'z', dem.min(), dem.max())

def land(px, py):
    fx = np.clip((px - x0) / S - 0.5, 0, nx - 1.001); fy = np.clip((py - y0) / S - 0.5, 0, ny - 1.001)
    i = fx.astype(int); j = fy.astype(int); u = fx - i; w = fy - j
    return (dem[j, i] * (1 - u) + dem[j, i + 1] * u) * (1 - w) + (dem[j + 1, i] * (1 - u) + dem[j + 1, i + 1] * u) * w

# ---------------------------------------------------------------- above the land, every metre
# a survey that kept no return counts (every pulse its first and only return: NC Phase 4) can't tell leaves from
# roofs by how pulses split; its classes do: vegetation (3-5) and buildings (6)
single = not (nr > 1).any() and (c == 6).any()
v = np.isin(c, [3, 4, 5] if single else [1, 3, 4, 5])  # unclassified, and low, medium, high vegetation where the survey sorted them
vx, vy, vz, vrn, vnr = x[v], y[v], z[v], rn[v], nr[v]
vh = vz - land(vx, vy)
keep = (vh > 0.5) & (vh < 45)
vx, vy, vh, vrn, vnr = vx[keep], vy[keep], vh[keep], vrn[keep], vnr[keep]
mx, my = int(x1 - x0) + 1, int(y1 - y0) + 1
ci = np.clip((vx - x0).astype(int), 0, mx - 1); cj = np.clip((vy - y0).astype(int), 0, my - 1)
chm = np.zeros((my, mx)); np.maximum.at(chm, (cj, ci), vh)
many = np.zeros((my, mx)); tot = np.zeros((my, mx))
np.add.at(tot, (cj, ci), 1); np.add.at(many, (cj, ci), (vnr > 1).astype(float))
# a 3 m patch: leaves where a good share of pulses split, roof where they didn't
frac = ndi.uniform_filter(many, 3) / np.maximum(ndi.uniform_filter(tot, 3), 1e-6)
roof = (chm > 2.5) & (frac < 0.12) & (ndi.uniform_filter(tot, 3) > 1.5)
if not (nr > 1).any() and not single:
    # no return counts and no classes but ground (Kenosha 2017): a roof is smooth, its points within a metre all at
    # one height, where the pulses into a crown stop at every depth through it
    lo = np.full((my, mx), np.inf); np.minimum.at(lo, (cj, ci), vh)
    spread = np.where(tot > 0, chm - lo, 0)
    spread3 = ndi.uniform_filter(spread, 3); tot3 = ndi.uniform_filter(tot, 3)
    flat = ndi.uniform_filter(np.abs(chm - ndi.median_filter(chm, 3)), 3)
    roof = (chm > 2.5) & (spread3 < 0.5) & (flat < 0.25) & (tot3 > 1.5)
    roof = ndi.binary_opening(roof, iterations=1)
    lab, nb = ndi.label(roof)
    sizes = ndi.sum(roof, lab, range(1, nb + 1))
    roof = np.isin(lab, 1 + np.nonzero(sizes >= 25)[0])
    roof = ndi.binary_closing(roof, iterations=1)
if single:
    b = c == 6; bh = z[b] - land(x[b], y[b])
    roof = np.zeros((my, mx), bool)
    roof[np.clip((y[b][bh > 2.5] - y0).astype(int), 0, my - 1), np.clip((x[b][bh > 2.5] - x0).astype(int), 0, mx - 1)] = True
    roof = ndi.binary_closing(roof, iterations=1)
    np.maximum.at(chm, (np.clip((y[b] - y0).astype(int), 0, my - 1), np.clip((x[b] - x0).astype(int), 0, mx - 1)), np.clip(bh, 0, 45))
roof = ndi.binary_opening(roof, iterations=1)
lab, nb = ndi.label(roof)
sizes = ndi.sum(roof, lab, range(1, nb + 1))
roof = np.isin(lab, 1 + np.nonzero(sizes >= 25)[0])  # a roof is 25 m² or more
roof = ndi.binary_closing(roof, iterations=1)
veg = (chm > 2.0) & ~ndi.binary_dilation(roof, iterations=1)
print('canopy cells', int(veg.sum()), 'roof cells', int(roof.sum()))

# ---------------------------------------------------------------- one tree per crown
cs = ndi.gaussian_filter(np.where(veg, chm, 0), 1.0)
# a tall tree's crown is wider: a peak must be the highest within ~ a fifth of its height
pk = peak_local_max(cs, min_distance=2, threshold_abs=3.5, labels=veg.astype(int), exclude_border=False)
good = []
for (j, i) in pk:
    r = int(np.clip(cs[j, i] * 0.12, 2, 5))
    win = cs[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1]
    if cs[j, i] >= win.max() - 1e-6: good.append((j, i))
pk = np.array(good)
mk = np.zeros_like(cs, dtype=int); mk[pk[:, 0], pk[:, 1]] = np.arange(1, len(pk) + 1)
seg = watershed(-cs, mk, mask=veg)
print('trees', len(pk))
if o.split:
    # smooth young woods have few peaks, and one crown took in a whole thicket (18 m out, 13 m tall: a great diamond far
    # off): one much wider than a tree that tall grows is several, its cells shared out among as many centers
    from scipy.cluster.vq import kmeans2
    area = np.bincount(seg.ravel(), minlength=len(pk) + 1); extra = []; box = ndi.find_objects(seg)
    for t in range(1, len(pk) + 1):
        j, i = pk[t - 1]; lim = 0.36 * cs[j, i] + 1.2  # the widest a crown that tall is left, in metres
        n = int(np.ceil(area[t] / (np.pi * lim * lim)))
        if n < 2: continue
        sl = box[t - 1]; J, I = np.nonzero(seg[sl] == t); J += sl[0].start; I += sl[1].start
        _, lb = kmeans2(np.c_[J, I].astype(float), n, minit='++', seed=t)
        for q in range(n):
            w = np.nonzero(lb == q)[0]
            if not len(w): continue
            top = w[np.argmax(cs[J[w], I[w]])]
            if q == 0: pk[t - 1] = (J[top], I[top])
            else: extra.append((J[top], I[top])); seg[J[w], I[w]] = len(pk) + len(extra)
    if extra: pk = np.vstack([pk, extra])
    print('trees after wide crowns were split', len(pk))

# the points of each crown, for its shape
pseg = seg[cj, ci]
order = np.argsort(pseg, kind='stable'); ps = pseg[order]
starts = np.searchsorted(ps, np.arange(1, len(pk) + 2))
cells = np.bincount(seg.ravel(), minlength=len(pk) + 1)  # each crown's m²
trees = []
for t in range(len(pk)):
    a, b = starts[t], starts[t + 1]
    idx = order[a:b]
    j, i = pk[t]
    if b - a < 6: continue
    px, py, ph = vx[idx], vy[idx], vh[idx]
    top = np.argmax(ph)
    H = float(np.percentile(ph, 99))
    if H < 3.5: continue
    # the stem: under the top, nudged to the middle of the crown (a crown leans, its stem rarely far off)
    sx = 0.5 * px[top] + 0.5 * px.mean(); sy = 0.5 * py[top] + 0.5 * py.mean()
    dd = np.hypot(px - sx, py - sy)
    # radius at four heights through the crown: the 90th percentile of how far out the points reach
    base = float(np.percentile(ph, 5)); base = max(0.8, min(base, H * 0.7))
    rr = []
    for q in range(4):
        lo = base + (H - base) * q / 4; hi = base + (H - base) * (q + 1) / 4
        s = (ph >= lo) & (ph < hi + 1e-6)
        rr.append(float(np.percentile(dd[s], 90)) if s.sum() >= 3 else 0.0)
    rmax = float(np.sqrt(cells[t + 1] / np.pi))
    rr = [min(max(r_, 0.4), rmax * 1.25 + 0.5) for r_ in rr]
    # leaf-off survey: few returns low in the crown; a crown with nothing in its lower part is fuller than that
    for q in range(3, 0, -1):
        if rr[q - 1] < 0.5 * rr[q]: rr[q - 1] = 0.5 * rr[q]
    dense = float((vnr[idx] > 1).mean())
    trees.append((sx, sy, float(land(np.array([sx]), np.array([sy]))[0]), H, base, *rr, dense))
# ---------------------------------------------------------------- shrubs: the low growth between the crowns
# (0.5 to 3.5 m over the land, outside every crown and roof): a clump for each 3 m square that is mostly scrub,
# written as a tree whose crown starts at the ground (base 0)
low = ndi.median_filter(chm, 3)
scrub = (low > 0.5) & (low < 3.5) & (seg == 0) & ~ndi.binary_dilation(roof, iterations=2) & ~ndi.binary_dilation(veg, iterations=1)
B = 3
hb, wb = my // B, mx // B
sb = scrub[:hb * B, :wb * B].reshape(hb, B, wb, B)
frac_s = sb.mean(axis=(1, 3))
hgt = np.where(scrub, low, 0)[:hb * B, :wb * B].reshape(hb, B, wb, B).max(axis=(1, 3))
nsh = 0
rng = np.random.default_rng(7)
for (bj, bi) in zip(*np.nonzero(frac_s > 0.4)):
    hh_ = float(np.clip(hgt[bj, bi], 0.6, 3.4))
    rr_ = float(np.clip(np.sqrt(frac_s[bj, bi] * B * B / np.pi) * 1.15, 0.7, 2.2))
    sx = x0 + (bi + 0.5) * B + (rng.random() - 0.5) * 1.5; sy = y0 + (bj + 0.5) * B + (rng.random() - 0.5) * 1.5
    trees.append((sx, sy, float(land(np.array([sx]), np.array([sy]))[0]), hh_, 0.0, rr_ * 0.9, rr_, rr_ * 0.85, rr_ * 0.55, 0.9))
    nsh += 1
print('shrubs', nsh)
trees = np.array(trees)
for q in o.clear:
    q = np.array(q); inn = np.zeros(len(trees), bool)
    for (xa, ya), (xb, yb) in zip(q, np.roll(q, -1, 0)):
        up = (ya > trees[:, 1]) != (yb > trees[:, 1])
        inn[up] ^= trees[up, 0] < xa + (trees[up, 1] - ya) * (xb - xa) / (yb - ya)
    trees = trees[~inn]; print('cleared', int(inn.sum()))
if o.wires:
    from scipy.spatial import cKDTree
    tall = trees[trees[:, 3] > 4][:, :2]
    by = np.array([len(q) - 1 for q in cKDTree(tall).query_ball_point(trees[:, :2], 15)])  # (itself aside)
    wire = (trees[:, 3] > 9) & (trees[:, 4] >= 0.6 * trees[:, 3]) & (trees[:, 5:9].max(1) < 3.2) & (by <= 3)
    trees = trees[~wire]; print('wires', int(wire.sum()))
if o.lines:
    from scipy.spatial import cKDTree
    xy, H = trees[:, :2], trees[:, 3]
    thin = (H > 8) & (trees[:, 4] >= 0.48 * H) & (trees[:, 5:9].max(1) < 3.7)
    real = np.array([len(q) for q in cKDTree(xy[(H > 4) & ~thin]).query_ball_point(xy, 12)])
    P = xy[thin]; row = np.zeros(len(P), bool)
    for i, q in enumerate(cKDTree(P).query_ball_point(P, 60)):
        d = P[q] - P[i]
        for u in d[np.hypot(*d.T) > 8]:  # five or more within 1.5 m of one straight line
            if (np.abs(d @ [-u[1], u[0]]) / np.hypot(*u) < 1.5).sum() >= 5: row[i] = True; break
    wire = np.zeros(len(trees), bool); wire[thin] = row
    wire |= thin & (real <= 3)
    # a pylon or lamp post: alone, narrow, and wider at the arms than below (or taller than any tree so narrow, alone)
    R = trees[:, 5:9]; alone = np.array([len(q) for q in cKDTree(xy[(H > 4) & ~wire]).query_ball_point(xy, 12)]) <= 2
    wire |= alone & (H > 9) & (((R.max(1) < 0.2 * H) & (R[:, 2:].max(1) >= 1.3 * R[:, 0])) | ((R.max(1) < 0.16 * H) & (H > 15)))
    trees = trees[~wire]; print('lines', int(wire.sum()))
print('kept', len(trees), 'h', np.percentile(trees[:, 3], [10, 50, 90]), 'r', np.percentile(trees[:, 6], [10, 50, 90]))

# ---------------------------------------------------------------- roofs
rl, nr_ = ndi.label(roof)
blds = []
for b in range(1, nr_ + 1):
    jj_, ii_ = np.nonzero(rl == b)
    hs = chm[jj_, ii_]
    blds.append(dict(i=int(ii_.min()), j=int(jj_.min()), w=int(ii_.max() - ii_.min() + 1), hgt=round(float(np.percentile(hs, 60)), 1),
                     n=int(len(jj_))))
roofmask = np.packbits(roof.astype(np.uint8), axis=None)
print('roofs', len(blds))

# ---------------------------------------------------------------- write
def b64(a): return base64.b64encode(a.tobytes()).decode()
z0 = float(np.floor(dem.min()))
D = np.round((dem - z0) * 20).astype(np.uint16)  # 5 cm steps
T = np.zeros((len(trees), 9), np.int16)
T[:, 0] = np.round(trees[:, 0] * 10); T[:, 1] = np.round(trees[:, 1] * 10)
T[:, 2] = np.round((trees[:, 2] - z0) * 20)
T[:, 3] = np.round(trees[:, 3] * 10); T[:, 4] = np.round(trees[:, 4] * 10)
for q in range(4): T[:, 5 + q] = np.round(trees[:, 5 + q] * 10)
dens = np.round(trees[:, 9] * 255).astype(np.uint8)
with open(o.out, 'w') as f:
    f.write(f"// {o.id}: the land and its trees from {o.source} (tools/lidar/build.py; do not edit).\n")
    f.write("// x, y: the game's world metres (east, north). dem: rows south to north, (h - z0) * 20 as uint16.\n")
    f.write("// trees: int16 x 9 each: x*10, y*10, (ground - z0)*20, height*10, crown base*10, crown radius*10 at four heights.\n")
    f.write("export const LIDAR = " + json.dumps(dict(
        id=o.id, x0=float(x0), y0=float(y0), z0=z0, step=S, nx=nx, ny=ny, dem=b64(D),
        nt=len(trees), trees=b64(T), box=[float(x0), float(y0), float(x1), float(y1)])) + ";\n")
print('wrote', o.out)

# a picture to check it by
try:
    from PIL import Image
    im = np.zeros((my, mx, 3), np.uint8)
    hs = (dem - dem.min()) / (dem.max() - dem.min())
    im[:] = (np.kron(hs, np.ones((int(S), int(S))))[:my, :mx, None] * 120 + 60).astype(np.uint8)
    im[veg] = [30, 120, 40]; im[roof] = [200, 60, 60]
    for t in trees: im[int(t[1] - y0), int(t[0] - x0)] = [255, 255, 0]
    Image.fromarray(im[::-1]).save(o.out + '.png')
except Exception as e: print('no picture', e)
