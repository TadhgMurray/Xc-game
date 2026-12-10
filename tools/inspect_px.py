#!/usr/bin/env python3
# The pixel half of tools/inspect.cjs, over one course's clips (DIR/meta.json, DIR/items.json, DIR/f-*.png):
#   flicker  two or more 16 px squares more than half of which change for one frame and change back
#   hole     the magenta the sky is painted for the inspection, seen below the horizon
# Marks every problem (with the teleports and pops from items.json) on its frame: DIR/bad-NN.png, a few of each kind;
# DIR/../sheet-<course>.png, a frame a clip; DIR/report.json. Prints the counts as JSON.
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw

d = sys.argv[1]
meta = json.load(open(os.path.join(d, 'meta.json')))
items = json.load(open(os.path.join(d, 'items.json')))['bad']
T = 16


def load(f):
    return np.asarray(Image.open(os.path.join(d, f)).convert('RGB')).astype(np.int16)


bad = list(items)
for cl in meta['clips']:
    fr = cl['frames']
    if len(fr) < 3:
        continue
    prev, cur = load(fr[0]['file']), load(fr[1]['file'])
    h, w = cur.shape[:2]
    for i in range(len(fr)):
        img = cur if i == 1 else (prev if i == 0 else None)
        # holes: magenta below the horizon (a little slack, more with the camera rolled)
        im = load(fr[i]['file']) if img is None else img
        mag = (im[:, :, 0] > 235) & (im[:, :, 1] < 30) & (im[:, :, 2] > 235)
        if mag.any():
            hz, cx, roll = fr[i]['hz'], fr[i]['cx'], fr[i]['roll']
            xs = np.arange(w)
            line = hz + (xs - cx) * np.tan(roll) + 4 + np.abs(xs - cx) * abs(np.tan(roll))
            below = mag & (np.arange(h)[:, None] > line[None, :]) & (np.arange(h)[:, None] < fr[i].get('hv', h))
            n = int(below.sum())
            if n > 12:
                ys, xs2 = np.nonzero(below)
                bad.append({'kind': 'hole', 'clip': cl['clip'], 'frame': i, 'px': n,
                            'box': [int(xs2.min()), int(ys.min()), int(xs2.max()), int(ys.max())]})
    for i in range(1, len(fr) - 1):
        nxt = load(fr[i + 1]['file'])
        back = np.abs(prev - nxt).sum(2) < 30
        jump = np.abs(cur - prev).sum(2) > 90
        # (not the sky: painted magenta for the holes, the sun's glow over it changes it)
        sky = lambda a: (a[:, :, 0] > 200) & (a[:, :, 1] < 90) & (a[:, :, 2] > 200)
        p = back & jump & ~sky(prev) & ~sky(nxt) & ~sky(cur)
        hh, ww = (h // T) * T, (w // T) * T
        t = p[:hh, :ww].reshape(hh // T, T, ww // T, T).mean((1, 3))
        t[0, :] = 0; t[:, 0] = 0; t[:, -1] = 0
        t[int(fr[i].get('hv', h)) // T - 1:, :] = 0  # (nor under the panels, below the view)  # (not the picture's edges, where things come in and go)
        ys, xs = np.nonzero(t > 0.5)
        # two squares or more: one alone is a waving arm or the bark of a trunk sweeping past the lens
        if len(ys) >= 2:
            bad.append({'kind': 'flicker', 'clip': cl['clip'], 'frame': i, 'tiles': int(len(ys)),
                        'box': [int(xs.min() * T), int(ys.min() * T), int(xs.max() * T + T), int(ys.max() * T + T)]})
        prev, cur = cur, nxt

counts = {k: sum(1 for b in bad if b['kind'].startswith(k)) for k in ('teleport', 'pop', 'flicker', 'hole')}
counts['errors'] = len(meta['errors'])
counts['course'] = meta['course']

# each problem marked on its frame: the first few of each kind
col = {'teleport': (255, 40, 40), 'pop in': (255, 160, 0), 'pop out': (255, 220, 0), 'flicker': (0, 200, 255), 'hole': (255, 0, 255)}
for f in os.listdir(d):
    if f.startswith('bad-'):
        os.remove(os.path.join(d, f))
shown, n = {}, 0
for b in bad:
    if shown.get(b['kind'], 0) >= 4:
        continue
    shown[b['kind']] = shown.get(b['kind'], 0) + 1
    fr = meta['clips'][b['clip']]['frames'][b['frame']]
    im = Image.open(os.path.join(d, fr['file'])).convert('RGB')
    dr = ImageDraw.Draw(im)
    x0, y0, x1, y1 = b['box']
    dr.rectangle([x0 - 6, y0 - 6, x1 + 6, y1 + 6], outline=col.get(b['kind'], (255, 255, 255)), width=3)
    dr.rectangle([0, 0, im.width, 20], fill=(0, 0, 0))
    dr.text((6, 4), f"{b['kind']}  clip {b['clip']} frame {b['frame']}  {b.get('key', '')}  " +
            ' '.join(f'{k} {b[k]}' for k in ('dz', 'dxy', 'tiles', 'px') if k in b), fill=(255, 255, 255))
    im.save(os.path.join(d, f'bad-{n:02d}.png'))
    n += 1

# a frame a clip, the clip's problems marked on it
tiles = []
for cl in meta['clips']:
    fr = cl['frames']
    im = Image.open(os.path.join(d, fr[len(fr) // 2]['file'])).convert('RGB')
    dr = ImageDraw.Draw(im)
    for b in bad:
        if b['clip'] == cl['clip']:
            x0, y0, x1, y1 = b['box']
            dr.rectangle([x0 - 4, y0 - 4, x1 + 4, y1 + 4], outline=col.get(b['kind'], (255, 255, 255)), width=2)
    k = sum(1 for b in bad if b['clip'] == cl['clip'])
    dr.rectangle([0, 0, im.width, 20], fill=(0, 0, 0))
    dr.text((6, 4), f"{meta['course']}  clip {cl['clip']}  t {cl['t']:.0f}s  problems {k}", fill=(255, 255, 255))
    tiles.append(im.resize((im.width // 2, im.height // 2)))
if tiles:
    sh = Image.new('RGB', (tiles[0].width * len(tiles), tiles[0].height))
    for i, t in enumerate(tiles):
        sh.paste(t, (i * t.width, 0))
    sh.save(os.path.join(os.path.dirname(d.rstrip('/')), f"sheet-{meta['course']}.png"))

json.dump({'counts': counts, 'bad': bad, 'errors': meta['errors']}, open(os.path.join(d, 'report.json'), 'w'), indent=1)
print(json.dumps(counts))
