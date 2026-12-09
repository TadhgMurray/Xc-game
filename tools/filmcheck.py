#!/usr/bin/env python3
"""Look over a film from tools/film.cjs: a contact sheet, and for consecutive frames a map of
flicker (a pixel that changes for one frame and changes back: popping, shimmer, z-fighting) with
close-ups of the worst places, and how the far land moves (smooth, or in steps).

    python3 tools/filmcheck.py film
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw

d = sys.argv[1]
meta = json.load(open(os.path.join(d, 'meta.json')))
fs = [os.path.join(d, f'f-{m["i"]:03d}.png') for m in meta['frames']]
ims = [Image.open(f).convert('RGB') for f in fs]
W, H = ims[0].size
s = W / 1280
# the HUD: the race panel top left, the board top right, the controls at the foot
HUD = [(0, 0, int(430 * s), int(120 * s)), (int(940 * s), 0, W, int(560 * s)), (0, int(540 * s), W, H)]

# contact sheet
cols, tw = 3, 640
th = int(tw * H / W)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * tw, rows * th), (20, 20, 20))
dr = ImageDraw.Draw(sheet)
for k, (im, m) in enumerate(zip(ims, meta['frames'])):
    x, y = (k % cols) * tw, (k // cols) * th
    sheet.paste(im.resize((tw, th)), (x, y))
    t = m['t']; dr.rectangle([x, y + th - 18, x + 120, y + th], fill=(0, 0, 0))
    dr.text((x + 4, y + th - 16), f'#{k} t={int(t // 60)}:{t % 60:05.2f}', fill=(255, 255, 0))
sheet.save(os.path.join(d, 'sheet.png'))
print('sheet:', os.path.join(d, 'sheet.png'))

if meta.get('every') or len(ims) < 3:
    sys.exit(0)

G = [np.asarray(im.convert('L'), dtype=np.int16) for im in ims]
mask = np.ones((H, W), bool)
for x0, y0, x1, y1 in HUD: mask[y0:y1, x0:x1] = False
# what changed that movement can't explain: each 16 px block of a frame matched to the best
# place within 8 px in the one before; what's left is popping, boiling texture, things flashing
# (and runners' legs, which do change)
Bk, R = 16, 8
hh, ww = (H // Bk) * Bk, (W // Bk) * Bk
heat = np.zeros((hh // Bk, ww // Bk))
per = []
for k in range(1, len(G)):
    a, b = G[k - 1].astype(np.float32), G[k].astype(np.float32)
    best = np.full((hh // Bk, ww // Bk), np.inf, np.float32)
    pa = np.pad(a, R, mode='edge')
    for dy in range(-R, R + 1, 2 if R > 4 else 1):
        for dx in range(-R, R + 1):
            sh = pa[R + dy:R + dy + H, R + dx:R + dx + W][:hh, :ww]
            e = np.abs(b[:hh, :ww] - sh).reshape(hh // Bk, Bk, ww // Bk, Bk).mean(axis=(1, 3))
            np.minimum(best, e, out=best)
    m = mask[:hh, :ww].reshape(hh // Bk, Bk, ww // Bk, Bk).all(axis=(1, 3))
    best[~m] = 0
    heat += best
    per.append(round(float(best[best > 6].sum()), 1))
print('unexplained change per frame:', per)
print(f'total {round(float(sum(per)))}  (small: things only move; big: popping, boiling, flashing)')

# how the far land moves: the band just above the horizon, matched frame to frame
y0, y1 = int(150 * s), int(230 * s)
band = [g[y0:y1, int(100 * s):int(940 * s)].astype(float) for g in G]
shifts = []
for k in range(1, len(band)):
    p, q, best = band[k - 1], band[k], None
    for sh in range(-24, 25):
        e = np.mean((p[:, 30 + sh:p.shape[1] - 30 + sh] - q[:, 30:q.shape[1] - 30]) ** 2)
        if best is None or e < best[0]: best = (e, sh)
    shifts.append(best[1])
print('far land shift per frame (px):', shifts)
jumps = sum(1 for k in range(1, len(shifts)) if abs(shifts[k] - shifts[k - 1]) >= 3)
print(f'uneven steps: {jumps} (a steady pan moves about the same each frame)')

# the map and close-ups of the worst places
base = np.asarray(ims[len(ims) // 2]).astype(float) * 0.45
up = np.kron(heat / max(1, len(G) - 1), np.ones((Bk, Bk)))
base[:hh, :ww, 0] = np.maximum(base[:hh, :ww, 0], np.clip(up * 12, 0, 255))
Image.fromarray(base.astype(np.uint8)).save(os.path.join(d, 'flicker.png'))
print('change map:', os.path.join(d, 'flicker.png'))
hb = heat.copy()
for n in range(4):
    j, i = np.unravel_index(np.argmax(hb), hb.shape)
    if hb[j, i] < 6 * (len(G) - 1) * 0.5: break
    hb[max(0, j - 4):j + 5, max(0, i - 4):i + 5] = 0
    x, y = i * Bk, j * Bk
    k = int(np.argmax([np.abs(G[t][y:y + Bk, x:x + Bk] - G[t - 1][y:y + Bk, x:x + Bk]).sum() for t in range(1, len(G))]))
    cx, cy, RR = x + Bk // 2, y + Bk // 2, 90
    box = (max(0, cx - RR), max(0, cy - RR), min(W, cx + RR), min(H, cy + RR))
    trip = [ims[max(0, k - 1)], ims[k], ims[min(len(ims) - 1, k + 1)], ims[min(len(ims) - 1, k + 2)]]
    bw, bh = (box[2] - box[0]) * 2, (box[3] - box[1]) * 2
    out = Image.new('RGB', (bw * 4 + 12, bh), (255, 0, 255))
    for t, im in enumerate(trip): out.paste(im.crop(box).resize((bw, bh), Image.NEAREST), (t * (bw + 4), 0))
    fn = os.path.join(d, f'spot-{n}.png'); out.save(fn)
    print(f'spot {n}: around ({cx},{cy}), frames {max(0, k - 1)}..{k + 2}: {fn}')
