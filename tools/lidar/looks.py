#!/usr/bin/env python3
"""
What each building around a course looks like, as far as anything open tells: the last number of its row in js/data/osm and
js/data/built (a row with one has an even length: height, x, y, ..., look; lookOf in js/render/chaseRoads.js reads it).

  python3 tools/lidar/looks.py [--work /tmp/work] [id ...]        then tools/lidar/pack.mjs for each; run it after heights.py and outlines.py

  look % 32         its roof's color, 1 + its place in ROOFS (0: not known): the middle color of its roof on the course's own aerial photo
                    (img/<id>-aerial.jpg), the photo's cast and light evened out by its streets' asphalt. Under trees, or past the photo: 0
  look // 32 % 8    its walls, 1 + their place in WALLS (0: not known): OpenStreetMap's building:material or building:colour
  look // 256 % 16  what it is, by OpenStreetMap's building=... (USE; 0: not known, or a house): never guessed from its size
  look // 4096 % 32 its stories, by building:levels; look // 131072: its roof, by roof:shape: 1 flat, 2 gabled, 3 hipped (0: not known)
The tags are asked of Overpass once, a file for each few courses in --work. Needs: pip install numpy pillow
"""
import argparse, colorsys, json, os, re, sys, time, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); L = np.array([.3, .59, .11])
# the colors most roofs have, on 174 photos (k-means of 33,366 of them); the same list as REAL in js/render/chaseRoads.js
ROOFS = re.findall(r'#[0-9a-f]{6}', re.search(r'const REAL = \[(.*?)\]', open(os.path.join(ROOT, 'js/render/chaseRoads.js')).read(), re.S)[1])
PAL = np.array([[int(h[k:k + 2], 16) for k in (1, 3, 5)] for h in ROOFS], float)
WALLS = ['brick', 'white', 'gray', 'stone', 'wood', 'red', 'metal']
MATERIAL = {'brick': 1, 'bricks': 1, 'concrete': 3, 'cement_block': 3, 'plaster': 2, 'stucco': 2, 'stone': 4, 'limestone': 4, 'sandstone': 4, 'wood': 5, 'timber_framing': 2, 'metal': 7, 'metal_plates': 7, 'steel': 7, 'glass': 7, 'vinyl': 2, 'vinyl_siding': 2}
NAMED = {'white': 'ffffff', 'grey': '808080', 'gray': '808080', 'red': 'aa2222', 'brown': '7a5230', 'beige': 'e0d5b5', 'tan': 'd2b48c', 'black': '202020', 'yellow': 'e8d070', 'blue': '4060a0', 'green': '507050', 'maroon': '701818', 'silver': 'c0c0c0', 'orange': 'c87830', 'cream': 'f5eed5'}
BLANK = {'barn', 'farm_auxiliary', 'shed', 'garage', 'garages', 'stable', 'hut', 'outbuilding'}
USE = {**{k: 1 for k in BLANK}, **{k: n for n, s in {2: 'apartments dormitory residential_block hall_of_residence', 3: 'school university college kindergarten civic public government library',
    4: 'church chapel cathedral', 5: 'retail kiosk supermarket restaurant shop', 6: 'office commercial hotel hospital bank', 7: 'industrial warehouse hangar service_station', 8: 'roof carport gazebo', 9: 'greenhouse'}.items() for k in s.split()}}
ROOF = {'flat': 1, 'gabled': 2, 'gambrel': 2, 'saltbox': 2, 'hipped': 3, 'half-hipped': 3, 'side_hipped': 3, 'mansard': 3, 'pyramidal': 3}
def made(t):
    n = t.get('building:levels', ''); n = int(float(n)) if re.fullmatch(r'\d+(\.\d+)?', n) else 0
    return 32 * wall(t) + 256 * USE.get(t.get('building'), 0) + 4096 * (n if n < 32 else 0) + 131072 * ROOF.get(t.get('roof:shape'), 0)


def wall(t):
    m = t.get('building:material', '').lower(); c = t.get('building:colour', '').lower().replace(' ', '')
    if m in MATERIAL and m in ('brick', 'bricks', 'stone', 'limestone', 'sandstone', 'wood'): return MATERIAL[m] if not (m == 'wood' and c) else color(c) or 5
    return color(c) or MATERIAL.get(m, 0)
def color(c):
    c = NAMED.get(c, c.lstrip('#'))
    if re.fullmatch('[0-9a-f]{3}', c): c = ''.join(q * 2 for q in c)
    if not re.fullmatch('[0-9a-f]{6}', c): return 0
    h, l, s = colorsys.rgb_to_hls(*(int(c[k:k + 2], 16) / 255 for k in (0, 2, 4)))
    if l > .82: return 2
    if s < .13: return 3
    if h < .045 or h > .95: return 6 if s > .45 else 1
    return 4 if h < .18 and l > .5 else 5 if h < .18 else 7 if .45 < h < .7 and s < .4 else 0


def rows(p, key):
    s = open(p).read(); a = s.index(key + ' = ') + len(key) + 3; return s[:a], json.loads(s[a:].rstrip().rstrip(';'))
def ring(b): return np.array(b[1:1 + (len(b) - 1) // 2 * 2], float).reshape(-1, 2)
def boxed(i):  # (a module built before they carried their photo's ground: lidar.js OLDBOX)
    m = re.search(r'"?\bbox"?:\s*(\[[^\]]*\])', open(os.path.join(ROOT, 'js/data/lidar', i + '.js')).read()) or re.search(r'OLDBOX = [^;]*?\b' + i + r': (\[[^\]]*\])', open(os.path.join(ROOT, 'js/render/lidar.js')).read()); return json.loads(m[1])


def roofs(i, roads, blds):
    """each one's color, or 0"""
    f = os.path.join(ROOT, 'img', i + '-aerial.jpg')
    if not os.path.exists(f) or not os.path.exists(os.path.join(ROOT, 'js/data/lidar', i + '.js')): return [0] * len(blds)
    b = boxed(i); im = Image.open(f).convert('RGB'); A = np.asarray(im); k = np.array([im.width / (b[2] - b[0]), im.height / (b[3] - b[1])]); at = lambda p: np.c_[p[:, 0] - b[0], b[3] - p[:, 1]] * k
    P = [np.array(r[3:], float).reshape(-1, 2) for r in roads if r[1] >= 5]; P = [a + (e - a) * t for q in P for a, e in zip(q, q[1:]) for t in np.arange(0, 1, 3 / max(3, np.hypot(*(e - a))))]; g = None
    if P:
        x, y = at(np.array(P)).astype(int).T; ok = (x >= 0) & (y >= 0) & (x < im.width) & (y < im.height); c = A[y[ok], x[ok]].astype(float)
        c = c[c[:, 1] <= c[:, [0, 2]].max(1) * 1.15 + 3]; g = np.median(c, 0) if len(c) > 40 else None  # (not where trees hang over it)
    out = []
    for q in blds:
        p = ring(q); m = p.mean(0); u = at(m + (p - m) * .8); lo, hi = np.floor(u.min(0)).astype(int), np.ceil(u.max(0)).astype(int) + 1; out.append(0)
        if (lo < 0).any() or hi[0] >= im.width or hi[1] >= im.height: continue
        M = Image.new('1', tuple(int(v) for v in hi - lo)); ImageDraw.Draw(M).polygon([tuple(v - lo) for v in u], fill=1); c = A[lo[1]:hi[1], lo[0]:hi[0]][np.asarray(M)].astype(float)
        if len(c) < 6: continue
        gr = (c[:, 1] > c[:, 0] + 4) & (c[:, 1] > c[:, 2] + 4)
        if gr.mean() > .7 and c.std(0).max() < 11 and np.median(c[:, 1] - c[:, 0]) > 12: v = np.median(c, 0)  # (a green roof, all of one color: no tree)
        elif gr.mean() < .6 and (~gr).sum() > 5: v = np.median(c[~gr], 0)
        else: continue
        if g is not None: v = v * np.clip((g @ L) / g * (1.015, 1, .97), .93, 1.08) * np.clip((175 / (g @ L)) ** .5, .85, 1.25)
        v = v * .85; w = v[:2].max() + 6
        if v[2] > w and v @ L > 120: v[2] = w + (v[2] - w) * .3
        out[-1] = 1 + int(np.argmin(((PAL - np.clip(v, 0, 232)) ** 2).sum(1)))
    return out


def tags(ids, work):
    """what OpenStreetMap says of the buildings by each course: [x, y (of its middle), tags]"""
    from heights import fit
    B = {}
    for i in ids:
        b = rows(os.path.join(ROOT, 'js/data/osm', i + '.js'), 'OSM')[1]['blds']
        if b and os.path.exists(os.path.join(HERE, 'fits', i + '.json')):
            P = np.concatenate([ring(q) for q in b]); a, c = P.min(0), P.max(0); q = fit(i)[0](np.array([a, c, [a[0], c[1]], [c[0], a[1]]])); B[i] = (q[:, 1].min(), q[:, 0].min(), q[:, 1].max(), q[:, 0].max())
    K = list(B); E = []; HOSTS = ['overpass.kumi.systems', 'overpass-api.de']
    for g in range(0, len(K), 6):
        f = os.path.join(work, f'looks.{K[g]}.json')
        q = '[out:json][timeout:170];(' + ''.join('way[building](%.4f,%.4f,%.4f,%.4f);' % B[i] for i in K[g:g + 6]) + ')->.a;(way.a[~"^building:(material|colour)$"~"."];way.a[building~"^(' + '|'.join(sorted(USE)) + ')$"];way.a["building:levels"];way.a["roof:shape"];);out tags center;'
        for k in range(10):
            if os.path.exists(f): break
            try:
                r = urllib.request.urlopen(urllib.request.Request(f'https://{HOSTS[k % 2]}/api/interpreter', data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'course-tool/1.0'}), timeout=200).read()
                if json.loads(r).get('remark'): raise OSError('cut short')
                open(f, 'wb').write(r)
            except (OSError, ValueError): time.sleep(8)
        if os.path.exists(f): E += json.load(open(f))['elements']
        else: print('no tags for', K[g:g + 6])
    P = np.array([[e['center']['lon'], e['center']['lat']] for e in E if 'center' in e]).reshape(-1, 2); T = [e['tags'] for e in E if 'center' in e]; out = {}
    for i in K:
        a = B[i]; k = np.flatnonzero((P[:, 1] > a[0]) & (P[:, 1] < a[2]) & (P[:, 0] > a[1]) & (P[:, 0] < a[3])); w = fit(i)[1](P[k]) if len(k) else []; out[i] = [(*w[j], T[q]) for j, q in enumerate(k)]
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--work', default='/tmp/work'); ap.add_argument('--photo', action='store_true', help='the roofs alone'); o = ap.parse_args(); os.makedirs(o.work, exist_ok=True); sys.path.insert(0, HERE)
    ids = o.ids or sorted(f[:-3] for f in os.listdir(os.path.join(ROOT, 'js/data/osm')) if f.endswith('.js')); TAGS = {} if o.photo else tags(ids, o.work); TOLD = json.load(open(os.path.join(HERE, 'outlines.json'))); n = np.zeros(4, int)
    for i in ids:
        f = os.path.join(ROOT, 'js/data/osm', i + '.js'); g = os.path.join(ROOT, 'js/data/built', i + '.js'); h, O = rows(f, 'OSM'); hb, bl = rows(g, 'BUILT') if os.path.exists(g) else ('', []); A = O['blds'] + bl
        C = roofs(i, O['roads'], A); N = np.array([ring(b).min(0).tolist() + ring(b).max(0).tolist() for b in A]).reshape(-1, 4); T = TAGS.get(i, [])
        X = np.array([b[-1] // 32 * 32 if o.photo and len(b) % 2 == 0 else 0 for b in A], int)  # (the roofs alone: the rest as it was)
        for x, y, t in T:  # (the middle Overpass gives is its box's)
            if not len(N): break
            d = np.hypot((N[:, 0] + N[:, 2]) / 2 - x, (N[:, 1] + N[:, 3]) / 2 - y); k = int(np.argmin(d))
            if d[k] < 2: X[k] = made(t)
        for q in TOLD.get(i, {}).get('looks', []):  # (by a paper or a picture of it, which the map hasn't: tools/lidar/outlines.json)
            d = np.hypot((N[:, 0] + N[:, 2]) / 2 - q['at'][0], (N[:, 1] + N[:, 3]) / 2 - q['at'][1]); k = int(np.argmin(d))
            if d[k] > 6: sys.exit(f"{i}: no building at {q['at']}")
            X[k] = made(q['tags']); C[k] = 1 + ROOFS.index(q['roof']) if 'roof' in q else C[k]
        for b, c, x in zip(A, C, X):
            v = int(c + x)
            if len(b) % 2 == 0: b.pop()
            if v: b.append(v)
        n += [len(A), sum(c > 0 for c in C), int((X // 32 % 8 > 0).sum()), int((X // 256 % 16 > 0).sum())]
        for p, q in [(f, h + json.dumps(O, separators=(',', ':')) + ';\n')] + ([(g, hb + json.dumps(bl, separators=(',', ':')) + ';\n')] if bl else []): open(p, 'w').write(q)
    print('buildings %d, a roof\'s color %d, walls %d, what it is %d' % tuple(n))
