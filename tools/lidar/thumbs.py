#!/usr/bin/env python3
"""The venues' aerial photographs for the course cards and maps (wider than the race's own, at a few metres a pixel), and
where each sits on its course map.

  node <placed.mjs> ...ids   (each course's plan: placed, map point (mx, my) -> world (mx*k + ox, -my*k + oy); bbox)
  python3 tools/lidar/thumbs.py --placed placed.json --fits fits --repo /path/to/harrier

Writes img/thumb/<id>.jpg (USGS NAIP, turned into the world by the course's fit from geofit.py) and js/data/photoMaps.js:
for each id, T = [a, 0, 0, d, e, f], the photo's unit square (u east, v south from its north-west corner) -> map units:
mx = a*u + e, my = d*v + f.
"""
import argparse, io, json, math, os, sys, time, urllib.request
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from frame import merc as inmerc
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('--placed', required=True); ap.add_argument('--fits', required=True); ap.add_argument('--repo', required=True)
ap.add_argument('--px', type=int, default=1400, help='the photo\'s width')
ap.add_argument('--only', nargs='*')
ap.add_argument('--photos', default=None, help='JSON {id: GetMap URL with {b0} {b1} {b2} {b3} {w} {h}, or a Web Mercator tile URL with {z} {x} {y}} for venues outside NAIP')
o = ap.parse_args()
P = json.load(open(o.placed))
os.makedirs(os.path.join(o.repo, 'img/thumb'), exist_ok=True)
MAPS = os.path.join(o.repo, 'js/data/photoMaps.js')
out = {}
if os.path.exists(MAPS):
    s = open(MAPS).read(); out = json.loads(s[s.index('({') + 1:s.rindex('})') + 1])
R6 = 6378137.0
PH = json.load(open(o.photos)) if o.photos else {}
NAIP = ('https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?'
        'bbox={b0},{b1},{b2},{b3}&bboxSR=3857&imageSR=3857&size={w},{h}&format=jpgpng&f=image')
cur = [None]
def tiles(tpl, b, w, h):  # a mosaic of Web Mercator tiles, cropped to b, at the zoom just finer than w x h asks
    S0 = 2 * math.pi * R6; z = min(18, max(0, math.ceil(math.log2(S0 * w / (256 * (b[2] - b[0]))))))
    S = S0 / 2 ** z; tx0, tx1 = int((b[0] + S0 / 2) // S), int((b[2] + S0 / 2) // S); ty0, ty1 = int((S0 / 2 - b[3]) // S), int((S0 / 2 - b[1]) // S)
    mos = Image.new('RGB', ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            data = urllib.request.urlopen(urllib.request.Request(tpl.format(z=z, x=tx, y=ty), headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=60).read()
            mos.paste(Image.open(io.BytesIO(data)).convert('RGB').resize((256, 256)), ((tx - tx0) * 256, (ty - ty0) * 256)); time.sleep(0.05)
    px = 256 / S; mx0, my1 = tx0 * S - S0 / 2, S0 / 2 - ty0 * S
    return mos.crop((round((b[0] - mx0) * px), round((my1 - b[3]) * px), round((b[2] - mx0) * px), round((my1 - b[1]) * px))).resize((w, h), Image.LANCZOS)
def naip(b, w, h):
    tpl = PH.get(cur[0]) or NAIP
    if '{z}' in tpl:
        for k in range(3):
            try: return tiles(tpl, b, w, h)
            except Exception as e: print('  tiles retry', k, e); time.sleep(3 * (k + 1))
        raise RuntimeError('no photo')
    url = tpl.format(b0=b[0], b1=b[1], b2=b[2], b3=b[3], w=w, h=h)
    for k in range(5):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=180).read()
            return Image.open(io.BytesIO(data)).convert('RGB')
        except Exception as e:
            print('  naip retry', k, e); time.sleep(3 * (k + 1))
    raise RuntimeError('no photo')

for id, c in sorted(P.items()):
    if o.only and id not in o.only: continue
    if PH.get(id) == 'none': continue
    cur[0] = id
    fp = os.path.join(o.fits, f'{id}.json')
    if not os.path.exists(fp): continue
    F = json.load(open(fp)); A = inmerc(F); M, t = A[:, :2], A[:, 2]; lat0, lon0 = F['lat'], F['lon']
    # the world box: round the course, wide enough for a card (about 2.6 : 1) and tall enough for a square map
    # framed as the maps frame it (overview.js paintBase): the map's own 0-100 square, or else the line
    kk, ox, oy = c['placed']['k'], c['placed']['ox'], c['placed']['oy']
    mp = c['map']
    if any(x < -1 or y < -1 or x > 101 or y > 101 for x, y, *_ in mp):
        f = [min(p[0] for p in mp), min(p[1] for p in mp), max(p[0] for p in mp), max(p[1] for p in mp)]
    else: f = [0, 0, 100, 100]
    x0, x1, y0, y1 = f[0] * kk + ox, f[2] * kk + ox, -f[3] * kk + oy, -f[1] * kk + oy
    cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    hw, hh = max(w, 4.4 * h) / 2 * 1.08 + 150, max(h, w) / 2 * 1.35 + 150  # cards from 2.5 : 1 to 3.4 : 1, padded
    W = [cx - hw, cy - hh, cx + hw, cy + hh]
    ow = o.px; oh = int(ow * (W[3] - W[1]) / (W[2] - W[0])); r = (W[2] - W[0]) / ow
    corners = np.array([[W[0], W[1]], [W[2], W[1]], [W[2], W[3]], [W[0], W[3]]])
    EN = corners @ M.T + t
    E = [EN[:, 0].min() - 10, EN[:, 1].min() - 10, EN[:, 0].max() + 10, EN[:, 1].max() + 10]
    k = 1 / math.cos(math.radians(lat0))
    X0, Y0 = math.radians(lon0) * R6, math.log(math.tan(math.pi / 4 + math.radians(lat0) / 2)) * R6
    pw = min(2000, int(ow * 1.2)); ph = int(pw * (E[3] - E[1]) / (E[2] - E[0]))
    if ph > 2000: pw, ph = int(pw * 2000 / ph), 2000  # (a turned venue's box is tall; the servers stop at 2048)
    try: img = naip((X0 + E[0] * k, Y0 + E[1] * k, X0 + E[2] * k, Y0 + E[3] * k), pw, ph).resize((pw, ph))
    except RuntimeError: print(id, 'no photo: skipped'); continue
    sx, sy = (E[2] - E[0]) / pw, (E[3] - E[1]) / ph
    a11, a12 = M[0, 0] * r / sx, -M[0, 1] * r / sx
    a13 = (M[0, 0] * W[0] + M[0, 1] * W[3] + t[0] - E[0]) / sx
    a21, a22 = -M[1, 0] * r / sy, M[1, 1] * r / sy
    a23 = (E[3] - (M[1, 0] * W[0] + M[1, 1] * W[3] + t[1])) / sy
    img.transform((ow, oh), Image.AFFINE, (a11, a12, a13, a21, a22, a23), resample=Image.BILINEAR) \
       .save(os.path.join(o.repo, f'img/thumb/{id}.jpg'), quality=74, optimize=True)
    out[id] = [round((W[2] - W[0]) / kk, 4), 0, 0, round((W[3] - W[1]) / kk, 4), round((W[0] - ox) / kk, 4), round((oy - W[3]) / kk, 4)]
    print(id, (ow, oh), f'{r:.1f} m/px', out[id], flush=True)
    time.sleep(1)
with open(MAPS, 'w') as f:
    f.write('// The venues\' aerial photographs for the course cards and maps (img/thumb/<id>.jpg): each its unit square\n'
            '// (u east, v south) -> course map units, as a DOMMatrix [a, b, c, d, e, f]. Made by tools/lidar/thumbs.py (do not edit).\n'
            'export const PHOTO_MAPS = /** @type {Record<string, [number, number, number, number, number, number]>} */ (' +
            json.dumps(dict(sorted(out.items()))) + ');\n')
