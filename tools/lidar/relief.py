"""A map of a venue's land and trees from its LiDAR (no aerial photo free to use there): hill shading, contours every
few metres, each tree's crown. Writes img/thumb/<id>.jpg and the venue's PHOTO_MAPS entry (unit square -> map units).
  python3 tools/lidar/relief.py <dump dir> <repo> <id>[:<pixels a map unit>]...   (1400 px wide, or as sharp as asked: a wide
picture needs more pixels to be as sharp over the course; give webp.py the same)"""
import json, os, sys, math, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
src, repo = sys.argv[1], sys.argv[2]
ids = sys.argv[3:]
MAPS = f'{repo}/js/data/photoMaps.js'
s = open(MAPS).read(); head, out = s[:s.index('({') + 1], json.loads(s[s.index('({') + 1:s.rindex('})') + 1])
for id in ids:
    id, _, ppu = id.partition(':')
    M = json.load(open(f'{src}/{id}.json'))
    nx, ny, st = M['nx'], M['ny'], M['step']
    D = np.frombuffer(open(f'{src}/{id}.dem', 'rb').read(), dtype='<u2').reshape(ny, nx).astype(np.float32) / 20 + M['z0']
    T = np.frombuffer(open(f'{src}/{id}.trees', 'rb').read(), dtype='<i2').reshape(-1, 9).astype(np.float32) / 10
    T[:, 0] += 6553.6 * (T[:, 0] < M['x0'] - 1)  # (int16 tenths run out at 3276 m; a wide box can go on past it)
    # grid row j is world y0 + (j + .5) step, north up the rows: the picture runs south down, so flipped
    Z = D[::-1]
    flat = f'{src}/{id}.flat'  # (reliefDump.mjs --mod: the wide land as it was)
    Zw = np.frombuffer(open(flat, 'rb').read(), dtype='<u2').reshape(ny, nx).astype(np.float32)[::-1] / 20 + M['z0'] if os.path.exists(flat) else Z
    W = math.ceil(float(ppu) * nx * st / M['placed']['k']) if ppu else min(nx * 3, 1400); S = W / nx  # picture pixels a grid cell
    H = round(ny * S)
    Zb = np.array(Image.fromarray(Z).resize((W, H), Image.BICUBIC))
    gy, gx = np.gradient(Zb, st / S)
    # light from the north-west
    nxv, nyv = -gx, gy
    shade = (nxv * -0.7 + nyv * 0.7 + 1) / np.sqrt(nxv ** 2 + nyv ** 2 + 1)
    shade = np.clip((shade - 1) * 2.2, -0.5, 0.45)
    base = np.array([214, 222, 178], np.float32)  # open grass, as a map
    img = np.ones((H, W, 3), np.float32) * base
    img *= (1 + shade)[..., None]
    # open water: a survey's lakes and sea are one level to the centimetre, over a hectare or more
    f = ndi.binary_opening((ndi.maximum_filter(Zw, 3) - ndi.minimum_filter(Zw, 3)) < 0.06, iterations=2)
    lab, n = ndi.label(f)
    if n:
        big = 1 + np.nonzero(ndi.sum(f, lab, range(1, n + 1)) * st * st > 1e4)[0]
        wet = ndi.binary_dilation(np.isin(lab, [b for b in big if np.ptp(Zw[lab == b]) < 0.4]), iterations=2)
        w = np.array(Image.fromarray(wet.astype(np.uint8) * 255).resize((W, H), Image.BICUBIC)) > 127
        img[w] = [150, 186, 204]
    pic = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(pic, 'RGBA')
    # trees: crowns (their widest of four radii), darker where taller
    x0, y0 = M['x0'], M['y0']
    for t in T:
        x, y, h, r = t[0], t[1], t[3], max(t[5:9].max(), 1.2)
        px, py = (x - x0) / st * S, H - (y - y0) / st * S
        rp = r / st * S
        g = int(np.clip(118 - h * 1.6, 70, 118))
        d.ellipse([px - rp, py - rp, px + rp, py + rp], fill=(62, g + 22, 52, 215))
    # contours: every 2, 5 or 10 m by the land's range, each fifth heavier
    lo, hi = float(np.percentile(Zb, 1)), float(np.percentile(Zb, 99))
    step = next(v for v in [1, 2, 2.5, 5, 10, 20, 25, 50] if (hi - lo) / v <= 14)
    Zs = ndi.gaussian_filter(Zb, 2)
    lev = np.floor(Zs / step)
    edge = (lev[1:, 1:] != lev[:-1, 1:]) | (lev[1:, 1:] != lev[1:, :-1])
    idx = (np.round(np.maximum(lev[1:, 1:], lev[:-1, 1:]) ) % 5 == 0)
    a = np.array(pic).astype(np.float32)
    m1 = np.zeros((H, W), bool); m1[1:, 1:] = edge & ~idx
    m2 = np.zeros((H, W), bool); m2[1:, 1:] = edge & idx
    col = np.array([150, 96, 50], np.float32)
    a[m1] = a[m1] * 0.5 + col * 0.5; a[m2] = a[m2] * 0.25 + col * 0.75
    pic = Image.fromarray(a.astype(np.uint8))
    pic.save(f'{repo}/img/thumb/{id}.jpg', quality=80, optimize=True)
    k, ox, oy = M['placed']['k'], M['placed']['ox'], M['placed']['oy']
    wx0, wx1, wy0, wy1 = x0, x0 + nx * st, y0, y0 + ny * st
    # unit square (u east, v south from the north-west corner) -> map: mx = (wx - ox) / k, my = (oy - wy) / k
    out[id] = [round((wx1 - wx0) / k, 4), 0, 0, round((wy1 - wy0) / k, 4), round((wx0 - ox) / k, 4), round((oy - wy1) / k, 4)]
    mp = np.array([p[:2] for p in M['map']])
    print(id, pic.size, f'step {step} m, range {lo:.0f}-{hi:.0f}', 'map in box:',
          mp[:, 0].min() >= out[id][4], mp[:, 0].max() <= out[id][4] + out[id][0], mp[:, 1].min() >= out[id][5], mp[:, 1].max() <= out[id][5] + out[id][3])
open(MAPS, 'w').write(head + json.dumps(out, separators=(', ', ': ')) + s[s.rindex('})') + 1:])
