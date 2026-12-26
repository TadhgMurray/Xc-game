#!/usr/bin/env python3
"""
The aerial photograph alone, for a course whose LiDAR module already exists: fetch it and warp it onto the
module's box in the game's world metres (the same warp as make.py), without rebuilding the land and trees.

  python3 photo.py --id fukuoka --fit fits/fukuoka.json --repo /path/to/harrier \
      --xyz 'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg' --zoom 18

  --wms takes a GetMap URL with {b0} {b1} {b2} {b3} (EPSG:3857) {w} {h}, as make.py --photo does;
  --xyz takes a Web Mercator tile URL with {z} {x} {y}.
"""
import argparse, io, json, math, os, re, sys, time, urllib.request
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('--id', required=True); ap.add_argument('--fit', required=True); ap.add_argument('--repo', required=True)
ap.add_argument('--wms', default=None); ap.add_argument('--xyz', default=None); ap.add_argument('--zoom', type=int, default=18)
ap.add_argument('--res', type=float, default=0.5, help='metres per pixel of the output'); ap.add_argument('--quality', type=int, default=85)
ap.add_argument('--out', default=None)
o = ap.parse_args()
UA = {'User-Agent': 'harrier-course-tool/1.0'}

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from frame import merc as inmerc
F = json.load(open(o.fit)); A = inmerc(F); M, t = A[:, :2], A[:, 2]
src = open(os.path.join(o.repo, 'js', 'data', 'lidar', f'{o.id}.js')).read()
W = json.loads(re.search(r'"?box"?\s*:\s*(\[[^\]]*\])', src).group(1))  # the module's world box
EN = np.array([[W[0], W[1]], [W[2], W[1]], [W[2], W[3]], [W[0], W[3]]]) @ M.T + t
E = [EN[:, 0].min() - 5, EN[:, 1].min() - 5, EN[:, 0].max() + 5, EN[:, 1].max() + 5]
lat0, lon0 = F['lat'], F['lon']
R6 = 6378137.0
def merc(lon, lat): return math.radians(lon) * R6, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R6
k = 1 / math.cos(math.radians(lat0)); X0, Y0 = merc(lon0, lat0)
b = (X0 + E[0] * k, Y0 + E[1] * k, X0 + E[2] * k, Y0 + E[3] * k)  # EPSG:3857 box of the photo

def get(url):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
        except Exception as e: print('  retry', i, url, e); time.sleep(2 + 3 * i)
    raise SystemExit('no photo: ' + url)

if o.xyz:
    z = o.zoom; n = 2 ** z; S = 2 * math.pi * R6 / n  # metres (Mercator) per tile
    tx0, tx1 = int((b[0] + math.pi * R6) // S), int((b[2] + math.pi * R6) // S)
    ty0, ty1 = int((math.pi * R6 - b[3]) // S), int((math.pi * R6 - b[1]) // S)
    print(o.id, 'tiles', tx1 - tx0 + 1, 'x', ty1 - ty0 + 1, 'at z', z, flush=True)
    mos = Image.new('RGB', ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            mos.paste(Image.open(io.BytesIO(get(o.xyz.format(z=z, x=tx, y=ty)))).convert('RGB').resize((256, 256)), ((tx - tx0) * 256, (ty - ty0) * 256))
            time.sleep(0.05)
    # crop the mosaic to b
    px = 256 / S; mx0 = tx0 * S - math.pi * R6; my1 = math.pi * R6 - ty0 * S
    img = mos.crop((round((b[0] - mx0) * px), round((my1 - b[3]) * px), round((b[2] - mx0) * px), round((my1 - b[1]) * px)))
else:
    pw, ph = int((E[2] - E[0]) / 0.5), int((E[3] - E[1]) / 0.5); T = 2000; img = Image.new('RGB', (pw, ph))
    for j0 in range(0, ph, T):
        for i0 in range(0, pw, T):
            w, h = min(T, pw - i0), min(T, ph - j0)
            bb = (b[0] + (b[2] - b[0]) * i0 / pw, b[3] - (b[3] - b[1]) * (j0 + h) / ph, b[0] + (b[2] - b[0]) * (i0 + w) / pw, b[3] - (b[3] - b[1]) * j0 / ph)
            img.paste(Image.open(io.BytesIO(get(o.wms.format(b0=bb[0], b1=bb[1], b2=bb[2], b3=bb[3], w=w, h=h)))).convert('RGB').resize((w, h)), (i0, j0))
pw, ph = img.size
# output pixel (i, j) (row 0 north) -> world (W0 + i r, W3 - j r) -> EN = M w + t -> photo pixel
r = o.res; ow, oh = int(round((W[2] - W[0]) / r)), int(round((W[3] - W[1]) / r))
sx, sy = (E[2] - E[0]) / pw, (E[3] - E[1]) / ph
a11, a12 = M[0, 0] * r / sx, -M[0, 1] * r / sx
a13 = (M[0, 0] * W[0] + M[0, 1] * W[3] + t[0] - E[0]) / sx
a21, a22 = -M[1, 0] * r / sy, M[1, 1] * r / sy
a23 = (E[3] - (M[1, 0] * W[0] + M[1, 1] * W[3] + t[1])) / sy
warped = img.transform((ow, oh), Image.AFFINE, (a11, a12, a13, a21, a22, a23), resample=Image.BICUBIC)
jpg = o.out or os.path.join(o.repo, 'img', f'{o.id}-aerial.jpg')
warped.save(jpg, quality=o.quality, optimize=True)
print(o.id, 'photo', ow, oh, os.path.getsize(jpg) // 1024, 'KB; box', W)
