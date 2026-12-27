#!/usr/bin/env python3
"""
The roads and buildings round a course, from OpenStreetMap (ODbL), in the game's world metres: what the chase view
draws past the course (a motorway in the valley below, the houses along the ridge).

  python3 tools/lidar/osmfeat.py --id crystal --fit fits/crystal.json --osm a.osm b.osm --reach 2500 \
      --plan crystal-plan.json --out js/data/osm/crystal.js

--fit: geofit.py's fit (lat/lon of an origin and A, world -> metres east/north of it): the one the venue's LiDAR
  module and its photo were built with (tools/lidar/fits/<id>.json).
--osm: OSM XML files (the API's map calls or Overpass with nodes; overlapping files are fine, a way is taken once).
--plan: the course's world line ({X: [...], Y: [...]}), to keep only what lies within --reach metres of it
  (streets within --sreach and buildings within --breach, both by default --reach; buildings smaller than
  --minarea m2 dropped). Buildings are closed ways and the closed outer rings of multipolygon relations.
Railways (rail, light rail, narrow gauge; not in tunnels, yards or sidings) go to a key of their own, rails.
What lies on the course itself is left out: buildings within --clear metres of its line, and the stretches of a road
or railway (not a bridge) that run along it within its half width plus --rclear (one crossing it is kept whole).
Writes OSM = { roads: [[kind, width, flags, x0, y0, x1, y1, ...]], blds: [[height, x0, y0, ...]],
  rails: [[flags, x0, y0, ...]] (only when there are any) }, coordinates rounded to 0.1 m;
flags: 1 one-way, 2 a bridge (its height from its ends, not the land under it).
"""
import os, time, urllib.error, argparse, json, math
import xml.etree.ElementTree as ET
import numpy as np
from scipy.spatial import cKDTree
import heights
from heights import MOST_LANES

ap = argparse.ArgumentParser()
ap.add_argument('--id', required=True); ap.add_argument('--fit', required=True)
ap.add_argument('--osm', nargs='+', required=True); ap.add_argument('--plan', required=True)
ap.add_argument('--reach', type=float, default=2500); ap.add_argument('--out', required=True)
ap.add_argument('--breach', type=float, default=None, help='buildings only within this of the course (default --reach)')
ap.add_argument('--sreach', type=float, default=None, help='streets (kind s) only within this of the course (default --reach)')
ap.add_argument('--minarea', type=float, default=0, help='drop buildings smaller than this (m2)')
ap.add_argument('--apt', type=float, default=10, help='an apartment house without a height on the map is this high (m; 8 or less: a town house, with its own pitched roof)')
ap.add_argument('--clear', type=float, default=3, help='buildings: keep this clear of the course line (m); a wall further off is really beside the way')
ap.add_argument('--rclear', type=float, default=3, help='roads, railways: keep their edge this clear of the course line (m)')
ap.add_argument('--water', type=float, default=0, help='ponds, lakes and rivers within this of the course too (m; 0: none, as the courses before Plouay)')
ap.add_argument('--wclear', type=float, default=6, help='water: keep its edge this clear of the course line (m)')
ap.add_argument('--wonly', action='store_true', help='only the water: added to the --out there is, its roads and buildings left as they are')
ap.add_argument('--merc', action='store_true', help='the fit is in fetch.py\'s metres (local web mercator), as a fit made from the course\'s own lat/lon is')
o = ap.parse_args()
# what was seen on the aerial photographs (water.json): 'not', a point in each water mapped where the photograph has none (woods, a
# dry basin); 'add', shores drawn from the photograph in place of those; 'merc', the fit is one of fetch.py's metres
SEEN = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'water.json'))).get(o.id, {})
o.rclear = SEEN.get('rclear', o.rclear)  # (where the course is a path right beside a road; 'shoulder': how wide a highway's are, both, by the photo)
if o.wonly and SEEN.get('merc'): o.merc = True
# buildings the map has not got, seen as roofs in the laser scan and on the photograph (buildings.json): [height of the walls, x0, y0, ...]
MORE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'buildings.json')
MORE = json.load(open(MORE)).get(o.id, []) if os.path.exists(MORE) else []
breach = o.breach or o.reach; sreach = o.sreach or o.reach

F = json.load(open(o.fit)); lat0, lon0 = F['lat'], F['lon']
if 'ways' in F: o.merc = False  # geofit.py's own metres (frame.py)
A = np.array(F['A'], float)
M = np.linalg.inv(np.vstack([A, [0, 0, 1]]))  # metres east/north -> world
KX = 111320 * math.cos(math.radians(lat0)); KY = 110540
P = json.load(open(o.plan))
LINE = cKDTree(np.c_[P['X'], P['Y']])  # the course, every metre


MY0 = math.log(math.tan(math.pi / 4 + math.radians(lat0) / 2))
def world(lon, lat):
    e, n = (lon - lon0) * KX, (lat - lat0) * KY
    if o.merc: n = (math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) - MY0) * 6378137.0 * math.cos(math.radians(lat0))
    return M[0, 0] * e + M[0, 1] * n + M[0, 2], M[1, 0] * e + M[1, 1] * n + M[1, 2]


def dist(pts): return LINE.query(np.asarray(pts))[0]


def clear_runs(pts, gap):
    """the stretches of a line further than gap from the course: [[(x, y), ...], ...] (its own vertices, plus where
    it comes to and leaves the course's clearance, found every 2 m)"""
    d = dist(pts)
    if d.min() > gap + 2: return [pts]
    s, vert = [], []  # every 2 m, and whether a vertex of its own
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0) / 2))
        s += [(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) for k in range(n)]; vert += [True] + [False] * (n - 1)
    s.append(pts[-1]); vert.append(True)
    # only where it runs along the course is it cut; where it crosses (at an angle) it goes on under the course,
    # which is drawn over it (a gap there showed as a road stopping short either side)
    dd, ii = LINE.query(np.asarray(s))
    ok = dd > gap
    for k in np.nonzero(~ok)[0]:
        a, b = s[max(0, k - 1)], s[min(len(s) - 1, k + 1)]
        j = ii[k]; j0, j1 = max(0, j - 3), min(len(P['X']) - 1, j + 3)
        rx, ry = b[0] - a[0], b[1] - a[1]; cx, cy = P['X'][j1] - P['X'][j0], P['Y'][j1] - P['Y'][j0]
        n = math.hypot(rx, ry) * math.hypot(cx, cy)
        if n > 0 and abs(rx * cx + ry * cy) / n < 0.6: ok[k] = True  # more than 53 degrees across it
    runs, cur = [], []
    for k, p in enumerate(s):
        if ok[k] and (vert[k] or not cur or k + 1 == len(s) or not ok[k + 1]): cur.append(p)
        if not ok[k] and cur: runs.append(cur); cur = []
    if cur: runs.append(cur)
    # a stretch shorter than 6 m is a stub by the course: dropped
    # (and one the photo shows isn't there, by a point listed in water.json under 'noroad')
    gone = lambda r: any(math.hypot(x - p[0], y - p[1]) < 5 for x, y in SEEN.get('noroad', []) for p in r)
    return [r for r in runs if len(r) > 1 and not gone(r) and sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(r, r[1:])) > 6]


# lanes and widths (m) by kind; a motorway's carriageway with its shoulders
WIDTH = {'motorway': 3.7, 'trunk': 3.6, 'primary': 3.5, 'secondary': 3.4, 'tertiary': 3.2, 'motorway_link': 4.5,
         'trunk_link': 4.2, 'primary_link': 4.0, 'secondary_link': 4.0, 'tertiary_link': 3.8, 'residential': 3.0,
         'unclassified': 3.0, 'living_street': 2.8}
LANES = {'motorway': 3, 'trunk': 2, 'primary': 2, 'secondary': 2, 'tertiary': 2, 'residential': 2, 'unclassified': 2,
         'living_street': 2}
KIND = {'motorway': 'm', 'trunk': 'm', 'motorway_link': 'l', 'trunk_link': 'l', 'primary': 'p', 'primary_link': 'l',
        'secondary': 'p', 'secondary_link': 'l', 'tertiary': 's', 'tertiary_link': 'l', 'residential': 's',
        'unclassified': 's', 'living_street': 's'}
RAIL = ('rail', 'light_rail', 'narrow_gauge')

# where the race runs over a road on its own bridge (decks.json, made ground by decks.py), the road stops at the deck's sides, as
# if it went on under it, rather than climb over it
DECKS = [(np.array(k['at']) - A[:, 2]) @ np.linalg.inv(A[:, :2]).T
         for k in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'decks.json'))).get(o.id, [])]


def by_deck(run, half):
    """a road's stretches outside the decks, its points no more than 1 m apart near one"""
    if not DECKS: return [run]
    out, cur = [], []
    for (x0, y0), (x1, y1) in zip(run, run[1:]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0)))
        near = min(math.hypot(*(q.mean(0) - [(x0 + x1) / 2, (y0 + y1) / 2])) for q in DECKS) < n + 40
        for i in range(n if near else 1):
            p = (x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)
            if any(gap(p, q) < half for q in DECKS):
                if len(cur) > 1: out.append(cur)
                cur = []
            elif i == 0 or not cur or near: cur.append(p)
    if cur: out.append(cur + [run[-1]])
    return out


def gap(p, q):
    """how far a point is from an outline (0 inside)"""
    ins, best = False, 1e9
    for a, b in zip(q, np.roll(q, -1, 0)):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: ins = not ins
        e = b - a; t = min(1, max(0, float(np.dot(np.subtract(p, a), e) / np.dot(e, e)))); best = min(best, math.hypot(*(np.subtract(p, a) - t * e)))
    return 0 if ins else best


r1 = lambda pts: [round(c, 1) for p in pts for c in p]
roads, blds, rails, seen = [], [], [], set()


def building(wid, t, pts):
    """a building's walls onto blds, unless it is on the course or too small; None if it is out of reach (or not whole)"""
    d = dist(pts)
    if d.min() > breach: return None
    if d.min() < o.clear: return False  # on the course (or a building it runs through)
    area = 0.5 * abs(sum(pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1] for i in range(len(pts) - 1)))
    if area < o.minarea: return False
    if any(min(x for x, _ in pts) < x0 < max(x for x, _ in pts) and min(y for _, y in pts) < y0 < max(y for _, y in pts) for x0, y0 in SEEN.get('nobld', [])): return False  # (gone by the photo)
    h = None
    try: h = float(t.get('height', '').replace('m', '').strip())
    except ValueError: pass
    if not h and t.get('building:levels'):
        try: h = 3.0 * float(t['building:levels']) + 1.0
        except ValueError: pass
    # a house's walls (its roof is drawn on top); bigger blocks taller
    if not h: h = {'garage': 3, 'shed': 2.5, 'garages': 3, 'apartments': o.apt, 'school': 7, 'commercial': 8}.get(t['building'], 5.5 if area < 400 else 8)
    blds.append([round(h, 1)] + r1(pts[:-1]))
    return True

for f in o.osm:
    root = ET.parse(f).getroot()
    nodes = {nd.get('id'): (float(nd.get('lon')), float(nd.get('lat'))) for nd in root.iter('node')}
    for w in root.iter('way'):
        wid = w.get('id')
        if wid in seen: continue
        t = {x.get('k'): x.get('v') for x in w.iter('tag')}
        hw, rw = t.get('highway'), t.get('railway')
        isb = 'building' in t and t.get('building') not in ('no', 'roof', 'construction', 'storage_tank') \
            and t.get('location') != 'underground' and t.get('man_made') != 'storage_tank'  # (tanks: the venue's landmarks)
        horses = t.get('leisure') == 'track' and t.get('sport') == 'horse_racing' and t.get('width')  # its middle line, a way of our own
        if not (hw in KIND or rw in RAIL or isb or horses): continue
        refs = [n.get('ref') for n in w.iter('nd')]
        if any(r not in nodes for r in refs) or len(refs) < 2: continue
        pts = [world(*nodes[r]) for r in refs]
        bridge = t.get('bridge') not in (None, 'no')
        if horses:
            if dist(pts).min() <= o.reach: seen.add(wid); roads += [['d', float(t['width']), 0] + r1(run) for run in clear_runs(pts, float(t['width']) / 2 + o.rclear)]
        elif hw in KIND and t.get('tunnel') not in ('yes', 'building_passage') and t.get('area') != 'yes':
            if dist(pts).min() > (sreach if KIND[hw] == 's' else o.reach): continue
            seen.add(wid)
            oneway = t.get('oneway') == 'yes' or hw in ('motorway', 'motorway_link')
            try:
                lanes = int(t.get('lanes', '').split(';')[0])
                if lanes > MOST_LANES: raise ValueError  # (a slip of the hand: a speed limit typed as lanes, a road 248 m wide)
            except ValueError: lanes = LANES.get(hw, 1) // (2 if oneway and hw != 'motorway' else 1) or 1
            width = lanes * WIDTH[hw] + (SEEN.get('shoulder', 3.5) if hw in ('motorway', 'trunk') else 1.0)
            flags = (1 if oneway else 0) | (2 if bridge else 0)
            for run in ([pts] if bridge else [q for r in clear_runs(pts, width / 2 + o.rclear) for q in by_deck(r, 1.5)]):
                roads.append([KIND[hw], round(width, 1), flags] + r1(run))
        elif rw in RAIL and t.get('tunnel') in (None, 'no') and t.get('service') not in ('yard', 'siding', 'crossover'):
            if dist(pts).min() > o.reach: continue
            seen.add(wid)
            for run in ([pts] if bridge else clear_runs(pts, 2 + o.rclear)):
                rails.append([2 if bridge else 0] + r1(run))
        elif isb:
            if refs[0] != refs[-1] or len(refs) < 4: continue
            if building(wid, t, pts) is not None: seen.add(wid)
    # buildings mapped as multipolygons: each closed outer ring
    ways = None
    for rel in root.iter('relation'):
        t = {x.get('k'): x.get('v') for x in rel.iter('tag')}
        if t.get('type') != 'multipolygon' or 'building' not in t or t.get('building') in ('no', 'roof', 'construction') \
                or t.get('location') == 'underground': continue
        if ways is None: ways = {w.get('id'): [n.get('ref') for n in w.iter('nd')] for w in root.iter('way')}
        for m in rel.iter('member'):
            key = 'r' + rel.get('id') + '/' + m.get('ref')  # (each block by itself: a tile may have only some of them)
            if key in seen: continue
            refs = ways.get(m.get('ref')) if m.get('type') == 'way' and m.get('role') == 'outer' else None
            if not refs or refs[0] != refs[-1] or len(refs) < 4 or any(r not in nodes for r in refs): continue
            if building('r' + rel.get('id'), t, [world(*nodes[r]) for r in refs]) is not None: seen.add(key)

for b in MORE:
    p = list(zip(b[1::2], b[2::2]))
    if dist(p + [(sum(b[1::2]) / len(p), sum(b[2::2]) / len(p))]).min() >= o.clear / 2: blds.append([b[0]] + r1(p))


def water():
    """the open water within --water of the course: [[rings, n0, x0, y0, ... (its shore), n1, ... (an island)], ...]"""
    import urllib.request
    from shapely.geometry import LineString, Point, Polygon, box
    from shapely.ops import polygonize, unary_union
    is_w = lambda t: (t.get('natural') == 'water' or t.get('waterway') in ('riverbank', 'dock') or t.get('landuse') in ('reservoir', 'basin')) \
        and t.get('intermittent') != 'yes' and t.get('tunnel') in (None, 'no') and t.get('covered') != 'yes' and t.get('water') not in ('wastewater', 'fountain')
    nodes, ways, rels, coast = {}, {}, {}, []
    def read(root):
        for nd in root.iter('node'): nodes[nd.get('id')] = world(float(nd.get('lon')), float(nd.get('lat')))
        for w in root.iter('way'): ways[w.get('id')] = ([n.get('ref') for n in w.iter('nd')], {x.get('k'): x.get('v') for x in w.iter('tag')})
    for f in o.osm:
        root = ET.parse(f).getroot(); read(root)
        for r in root.iter('relation'):
            t = {x.get('k'): x.get('v') for x in r.iter('tag')}
            if t.get('type') == 'multipolygon' and is_w(t): rels[r.get('id')] = [(m.get('ref'), m.get('role')) for m in r.iter('member') if m.get('type') == 'way']
    for rid, ms in rels.items():  # (a river's shore is cut into ways, some of them outside the tiles)
        if all(w in ways and all(n in nodes for n in ways[w][0]) for w, _ in ms): continue
        f = os.path.join(os.path.dirname(o.osm[0]) or '.', f'{o.id}.rel{rid}.osm')  # (kept: asked for once)
        if not os.path.exists(f):
            q = urllib.request.Request(f'https://api.openstreetmap.org/api/0.6/relation/{rid}/full', headers={'User-Agent': 'harrier-course-tool/1.0'})
            for k in range(6):
                try: raw = urllib.request.urlopen(q, timeout=120).read(); break
                except urllib.error.HTTPError as ex:
                    if ex.code != 429 or k == 5: raise
                    time.sleep(20 * (k + 1))
            open(f, 'wb').write(raw); time.sleep(1)
        read(ET.parse(f).getroot())
    line = lambda w: LineString([nodes[n] for n in ways[w][0]])
    polys = []
    for w, (refs, t) in ways.items():
        if is_w(t) and len(refs) > 3 and refs[0] == refs[-1] and all(n in nodes for n in refs): polys.append(Polygon([nodes[n] for n in refs]).buffer(0))
    for ms in rels.values():
        ms = [(w, r) for w, r in ms if w in ways and all(n in nodes for n in ways[w][0])]
        outer = unary_union(list(polygonize(unary_union([line(w) for w, r in ms if r != 'inner'] or [LineString()]))))
        inner = unary_union(list(polygonize(unary_union([line(w) for w, r in ms if r == 'inner'] or [LineString()]))))
        polys.append(outer.difference(inner))
    # (the course and its ways between laps: a new line wherever the points jump)
    xy = np.c_[P['X'], P['Y']]; cut = np.flatnonzero(np.hypot(*np.diff(xy, axis=0).T) > 5) + 1
    crs = unary_union([LineString(q).simplify(0.5) for q in np.split(xy, cut) if len(q) > 1])
    b = crs.bounds; W = o.water; area = box(b[0] - W, b[1] - W, b[2] + W, b[3] + W)
    # the sea: the box cut along the coastline; the side to the right of the way's own direction is water
    shore = [line(w) for w, (refs, t) in ways.items() if t.get('natural') == 'coastline' and all(n in nodes for n in refs)]
    if shore:
        from shapely.ops import linemerge
        m = linemerge(shore); m = list(getattr(m, 'geoms', [m]))
        big = area.buffer(200, join_style=2)
        for g in polygonize(unary_union([big.exterior] + m)):
            side = 0
            for c in m:
                if g.exterior.distance(c) > 0.1: continue
                q = g.exterior.intersection(c.buffer(0.05)); L = c.length
                for k in range(40):
                    a = c.interpolate((k + 0.5) / 40 * L); z = c.interpolate((k + 0.5) / 40 * L + 0.5)
                    if g.exterior.distance(a) < 0.05:
                        dx, dy = z.x - a.x, z.y - a.y; d = math.hypot(dx, dy) or 1
                        side += 1 if g.contains(Point(a.x + dy / d * 0.5, a.y - dx / d * 0.5)) else -1
            if side > 0: polys.append(g)
    u = unary_union(polys).intersection(area).difference(crs.buffer(o.wclear))
    u = u.buffer(-0.5).buffer(0.5).simplify(0.7)
    res = []
    for g in getattr(u, 'geoms', [u]):
        if g.is_empty or g.area < 60: continue
        if any(g.contains(Point(q)) for q in SEEN.get('not', [])): continue
        rings = [g.exterior] + [r for r in g.interiors if Polygon(r).area > 25]; e = [len(rings)]
        for r in rings: c = list(r.coords)[:-1]; e += [len(c)] + r1(c)
        res.append(e)
    return res + [[1, len(a) // 2] + a for a in SEEN.get('add', [])]


head = None
if o.wonly:
    head, out = open(o.out).read().split('export const OSM = '); out = json.loads(out.rstrip().rstrip(';')); out.pop('water', None)
    head = ''.join(l for l in head.splitlines(True) if not l.startswith('// water:')); roads, blds, rails = out['roads'], out['blds'], out.get('rails', [])
else:
    out = dict(roads=roads, blds=blds)
    if rails: out['rails'] = rails
if o.water:
    out['water'] = water(); print(o.id, 'waters', len(out['water']), 'shore points', sum((len(w) - 1 - w[0]) // 2 for w in out['water']))
with open(o.out, 'w') as f:
    if head: f.write(head)
    else: f.write(f"// {o.id}: the roads and buildings round the course from OpenStreetMap (ODbL, (c) OpenStreetMap contributors),\n")
    if not head:
        f.write("// in the game's world metres (tools/lidar/osmfeat.py; do not edit). roads: [kind (m motorway, l slip road, p main road,\n")
        f.write("// s street, d a horse racing track's dirt), width (m), flags (1 one-way, 2 bridge), x0, y0, x1, y1, ...]; blds: [walls' height (m), x0, y0, ...]")
        f.write(";\n// rails: [flags (2 bridge), x0, y0, ...].\n" if rails else ".\n")
    if out.get('water'): f.write('// water: [rings, points of the shore, x0, y0, ..., points of an island, x0, y0, ...].\n')
    f.write("export const OSM = " + json.dumps(out, separators=(',', ':')) + ";\n")
# (what the laser scan and the photographs say of its buildings' heights, heights.json: looked up once, put in again here)
if os.path.abspath(o.out) == os.path.abspath(os.path.join(heights.ROOT, 'js/data/osm', o.id + '.js')): heights.apply(o.id, json.load(open(heights.TABLE)))
print(o.id, 'roads', len(roads), 'buildings', len(blds), 'rails', len(rails))
