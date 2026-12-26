#!/usr/bin/env python3
"""
One course from the air, end to end, in the game's own world metres:
  - the newest USGS 3DEP LiDAR survey that covers it (resources.geojson, from github.com/hobuinc/usgs-lidar)
  - its points round the course (fetch.py), turned into the world by the course's fit (geofit.py)
  - the land and trees (build.py) -> js/data/lidar/<id>.js
  - the NAIP aerial photograph, warped into the world -> img/<id>-aerial.jpg

  python3 make.py --id vcp --fit fits/vcp.json --courses courses.json --resources resources.geojson --repo /path/to/harrier

Outside the US, use the best open data there, in this order (open licence, no account, key or token, nothing behind bot checks;
User-Agent harrier-course-tool/1.0; never Esri imagery, which may only be looked at to check alignment):
  1. an airborne laser scan's point cloud (real ground, real trees and crowns): fetch it with lazfetch.py --crs <national grid>
     into <work>/<id>_en.npz, then run this with --survey <name> --credit "..." (it skips the fetch when that file is there).
     England: Environment Agency National LIDAR Programme (OGL); Scotland: srsp-open-data on S3 (OGL; Phase 5, NLP 10 ppm);
     France: IGN LiDAR HD (Etalab 2.0 open license), EPSG:2154, tile links (url_npl) from data.geopf.fr's WFS layer
     IGNF_LIDAR-HD_METADONNEE:metadata, photo from its WMS layer HR.ORTHOIMAGERY.ORTHOPHOTOS.
     see lazfetch.py for where their tiles are listed.
  2. else a national/regional lidar ground model (DTM) with Meta/WRI canopy heights for the trees: --synth <kind or GDAL path>
     (synth.py's national(): es IGN MDT05, us-nc North Carolina DEM03, us-or Oregon's lidar with its own tree heights, pl GUGiK NMT, it-pie Piedmont ICE DTM 5 m, jp GSI DEM5A, au-nsw NSW lidar
     contours, it-lom Lombardy DTM 5X5, dk and uk (their national lidar ground models, read from Mapterhorn's tiles),
     us 3DEP; or a downloaded GeoTIFF such as /vsizip/OPW_3118.zip/OPW_3118_DTM.tif for Ireland's OPW/GSI lidar).
  3. else --synth glo30 (Copernicus 30 m surface model, the canopy partly taken off).
  Photos: a national/regional orthophoto WMS/ArcGIS GetMap (--photo URL) or XYZ tiles (photo.py --xyz); none open in IE, UK,
  DK, RS, UG at the time of writing (then the venue is in lidar.js NO_PHOTO and gets a relief map thumbnail, relief.py).
  For synth, OSM buildings are read from <courses dir>/osmcache/<id>_*.xml (geofit.py's cache, or osmget.py's download).
  Keep the course's fit (fits/<id>.json) and world box as they were, so its route stays put: give a courses.json whose bbox
  is the old module's box less --margin (plan.mjs courses <id> --keep). Then: the course's elev in js/data/xcCourses*.js from the new land (elevline.mjs
  <id> --write) and its source.elev; lidar.js LIDAR_CREDIT; horizon.py <id> --write (the skyline); reliefDump.mjs + relief.py
  for venues without a photo; pack.mjs <id> and webp.py <id> (the game loads data/lidar/<id>.bin.gz, data/osm/<id>.bin.gz
  and the .webp pictures first: rebuild them each time); tools/groundcheck.mjs <id>; and film it (tools/film.cjs) before and after.
"""
import argparse, json, math, os, re, subprocess, sys, urllib.request, io
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('--id', required=True); ap.add_argument('--fit', required=True); ap.add_argument('--courses', required=True)
ap.add_argument('--resources', required=True); ap.add_argument('--repo', required=True)
ap.add_argument('--margin', type=float, default=320); ap.add_argument('--work', default='work')
ap.add_argument('--survey', default=None)
ap.add_argument('--synth', default=None, help='no laser scan: build the cloud with synth.py from this ground model (glo30 or a URL)')
ap.add_argument('--photo', default='naip', help='naip, none, or a WMS/ArcGIS GetMap URL with {b0} {b1} {b2} {b3} (EPSG:3857) {w} {h}')
ap.add_argument('--credit', default=None, help='where the land, trees and photo come from, for the module\'s source line')
ap.add_argument('--wires', action='store_true', help='build.py --wires: no trees where power lines are')
ap.add_argument('--lines', action='store_true', help='build.py --lines: nor where wires stand in for each other')
ap.add_argument('--split', action='store_true', help='build.py --split: wide crowns split into trees')
o = ap.parse_args()
HERE = os.path.dirname(os.path.abspath(__file__))
F = json.load(open(o.fit)); C = json.load(open(o.courses))[o.id]
sys.path.insert(0, HERE); from frame import merc as inmerc
A = inmerc(F)  # world -> metres east/north of (lat, lon), as the scan and the photograph are fetched
M, t = A[:, :2], A[:, 2]; Minv = np.linalg.inv(M)
CLEAR = [((np.array(q) - t) @ Minv.T).round(1).tolist() for q in F.get('clear', [])]  # places with no trees (build.py --clear), in the fit's metres
bx = C['bbox']; m = o.margin
W = [bx[0] - m, bx[1] - m, bx[2] + m, bx[3] + m]  # the world box
corners = np.array([[W[0], W[1]], [W[2], W[1]], [W[2], W[3]], [W[0], W[3]]])
EN = corners @ M.T + t
E = [EN[:, 0].min() - 5, EN[:, 1].min() - 5, EN[:, 0].max() + 5, EN[:, 1].max() + 5]
lat0, lon0 = F['lat'], F['lon']
KX = 111320 * math.cos(math.radians(lat0)); KY = 110540
ll = [(lon0 + e / KX, lat0 + n / KY) for e, n in EN]

# ---------------------------------------------------------------- the survey
def inside(pt, ring):
    x, y = pt; c = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def covers(geom, pts):
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    return all(any(inside(p, [tuple(q) for q in poly[0]]) for poly in polys) for p in pts)
if o.synth: name = None
elif o.survey: name = o.survey
else:
    R = json.load(open(o.resources))['features']
    cands = []
    for f in R:
        if covers(f['geometry'], ll):
            nm = f['properties']['name']
            yr = re.findall(r'(?:19|20)\d\d', nm) or [str(2000 + int(y)) for y in re.findall(r'_[A-Z](\d\d)$', nm)]
            cands.append((int(yr[-1]) if yr else 0, f['properties']['count'], f['properties']['name']))
    if not cands: sys.exit(f'{o.id}: no survey covers it')
    cands.sort(reverse=True)
    print(o.id, 'surveys', cands[:4])
    name = cands[0][2]
print(o.id, 'survey', name or o.synth)
os.makedirs(o.work, exist_ok=True)
raw = os.path.join(o.work, f'{o.id}_en.npz')
if not os.path.exists(raw) and o.synth:
    subprocess.run([sys.executable, '-u', os.path.join(HERE, 'synth.py'), '--fit', o.fit, '--box', *map(str, E), '--dtm', o.synth,
                    '--osm', os.path.join(os.path.dirname(os.path.abspath(o.courses)), 'osmcache', o.id), '--out', raw], check=True)
elif not os.path.exists(raw):
    subprocess.run([sys.executable, '-u', os.path.join(HERE, 'fetch.py'), '--ept', name, '--lat', str(lat0), '--lon', str(lon0),
                    '--box', *map(str, E), '--out', raw], check=True)
# into the world
d = dict(np.load(raw))
en = np.stack([d['x'] - t[0], d['y'] - t[1]], 1) @ Minv.T
d['x'], d['y'] = en[:, 0].astype(np.float32), en[:, 1].astype(np.float32)
wnpz = os.path.join(o.work, f'{o.id}_world.npz')
np.savez(wnpz, **d)
cfile = os.path.join(o.work, f'{o.id}_clear.json')  # by file: one argument can't be over 128 KB
if CLEAR: json.dump(CLEAR, open(cfile, 'w'))
out = os.path.join(o.repo, 'js', 'data', 'lidar', f'{o.id}.js')
subprocess.run([sys.executable, os.path.join(HERE, 'build.py'), wnpz, '--out', out, '--id', o.id, '--box', *map(str, W), *(['--wires'] if o.wires else []), *(['--split'] if o.split else []), *(['--lines'] if o.lines else []), *(['--clear', '@' + cfile] if CLEAR else []),
                '--source', o.credit or (f'{name} (USGS 3DEP), placed from the {F["src"]}' if F.get('src') else f'{name} (USGS 3DEP), placed by tools/lidar/geofit.py: mean {F["mean"]:.1f} m off the OSM paths')], check=True)
try: os.replace(out + '.png', os.path.join(o.work, f'{o.id}.png'))
except OSError: pass

# ---------------------------------------------------------------- the photograph, warped into the world
from PIL import Image
R6 = 6378137.0
def merc(lon, lat): return math.radians(lon) * R6, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R6
k = 1 / math.cos(math.radians(lat0))
X0, Y0 = merc(lon0, lat0)
res = 0.6
pw, ph = int((E[2] - E[0]) / res), int((E[3] - E[1]) / res)
b = (X0 + E[0] * k, Y0 + E[1] * k, X0 + E[2] * k, Y0 + E[3] * k)
NAIP = ('https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?'
        'bbox={b0},{b1},{b2},{b3}&bboxSR=3857&imageSR=3857&size={w},{h}&format=jpgpng&f=image')
def naip(b, w, h):
    url = (NAIP if o.photo == 'naip' else o.photo).format(b0=b[0], b1=b[1], b2=b[2], b3=b[3], w=w, h=h)
    for k in range(4):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=180).read()
            return Image.open(io.BytesIO(data)).convert('RGB')
        except Exception as e:
            print('  naip retry', k, e, data[:200] if 'data' in dir() else '')
    raise SystemExit('no photo')
if o.photo == 'none':
    json.dump(dict(id=o.id, box=W, survey=name or o.synth), open(os.path.join(o.work, f'{o.id}.done.json'), 'w'))
    sys.exit(0)
# in tiles of at most 2000 px a side (the server's limit is 4000; some WMS allow 2048)
T = 2000; img = Image.new('RGB', (pw, ph))
for j0 in range(0, ph, T):
    for i0 in range(0, pw, T):
        w, h = min(T, pw - i0), min(T, ph - j0)
        bb = (b[0] + (b[2] - b[0]) * i0 / pw, b[3] - (b[3] - b[1]) * (j0 + h) / ph,
              b[0] + (b[2] - b[0]) * (i0 + w) / pw, b[3] - (b[3] - b[1]) * j0 / ph)
        img.paste(naip(bb, w, h).resize((w, h)), (i0, j0))
pw, ph = img.size
# output pixel (i, j) (row 0 north) -> world (W0 + i r, W3 - j r) -> EN -> photo pixel
r = res; ow, oh = int((W[2] - W[0]) / r), int((W[3] - W[1]) / r)
# EN = M w + t;  photo px = ((e - E0)/res', (E3 - n)/res'')
sx, sy = (E[2] - E[0]) / pw, (E[3] - E[1]) / ph
a11, a12 = M[0, 0] * r / sx, -M[0, 1] * r / sx
a13 = (M[0, 0] * W[0] + M[0, 1] * W[3] + t[0] - E[0]) / sx
a21, a22 = -M[1, 0] * r / sy, M[1, 1] * r / sy
a23 = (E[3] - (M[1, 0] * W[0] + M[1, 1] * W[3] + t[1])) / sy
warped = img.transform((ow, oh), Image.AFFINE, (a11, a12, a13, a21, a22, a23), resample=Image.BILINEAR)
jpg = os.path.join(o.repo, 'img', f'{o.id}-aerial.jpg')
warped.save(jpg, quality=80, optimize=True)
print(o.id, 'photo', ow, oh, os.path.getsize(jpg) // 1024, 'KB; box', [round(v, 1) for v in W])
json.dump(dict(id=o.id, box=W, survey=name or o.synth), open(os.path.join(o.work, f'{o.id}.done.json'), 'w'))
