#!/usr/bin/env python3
"""
All that the map has beside each course and the game drew nothing of, from OpenStreetMap (ODbL): footpaths, drives, dirt roads, golf cart
paths and streams; parking lots (with the cars of race day), ball fields, courts, greens, tees, bunkers, playgrounds and pools; power
lines, lampposts, goals, backstops, signs. Streets, buildings and lakes: osmfeat.py; fences and shelters: around.py.

  python3 tools/lidar/mapped.py --osm DIR --plans DIR [id ...]        (DIRs as around.py's)
  python3 tools/lidar/mapped.py --osm DIR --plans DIR --trees         the trees the map has that the laser scan hasn't, into planted.json (then plant.py)
  python3 tools/lidar/mapped.py --osm DIR --plans DIR --audit          what of the map within 60 m of the courses is still drawn nowhere, into tests/mapNear.json

Writes js/data/mapped/<id>.js, world meters: WAYS [surface, color, width, over, x, y, ...], AREAS [surface, color, over, x, y, ...], LINES [width, color, x, y, ...]
painted on the ground, THINGS [kind, turned (degrees), x, y] or [kind, height, x0, y0, x1, y1, ...] (js/render/fences.js draws them).
A way along the course is the course: left out there, up to its edge. over: laid over the course where it goes across. Colors: halfway to the
photograph's (img/<id>-aerial.jpg), so a red dirt road is red. Needs: pip install numpy scipy shapely pillow
"""
import argparse, collections, json, math, os, re
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from shapely import STRtree, prepare
from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import split, unary_union
from shapely.validation import make_valid

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); Image.MAX_IMAGE_PIXELS = None
REACH = 110      # how far from the course's edge (m) the ground is drawn; what stands is by STANDS
STANDS = collections.defaultdict(lambda: 75, E=420, e=200, x=200, X=420, m=160, O=130, K=110, c=110, L=110, l=110)
HARD = ('asphalt', 'concrete', 'paved', 'paving_stones', 'concrete:plates', 'concrete:lanes', 'sett', 'cobblestone', 'bricks', 'brick', 'chipseal', 'metal', 'wood', 'tartan', 'acrylic')
LOOSE = ('gravel', 'fine_gravel', 'compacted', 'pebblestone', 'crushed_limestone', 'shells', 'rock')
WIDE = {'footway': 1.8, 'path': 1.4, 'cycleway': 2.6, 'track': 2.6, 'cart': 2.2, 'steps': 2, 'pedestrian': 3.4, 'bridleway': 1.6, 'corridor': 0, 'service': 4.2}
OVALS = ('mtsac', 'elgoibar', 'pomona', 'lane', 'natchitoches', 'cabell', 'hpa')  # (their running tracks: xcTracks.js)
WATER = {'stream': 1.6, 'river': 8, 'drain': 1.1, 'ditch': .9, 'canal': 4}
BASE = {'asphalt': (108, 109, 108), 'paved': (170, 167, 157), 'gravel': (163, 154, 138), 'dirt': (160, 138, 104), 'stream': (78, 92, 86), 'bed': (125, 109, 84), 'sand': (220, 206, 164), 'green': (112, 152, 72),
        'tee': (106, 142, 70), 'court': (74, 112, 92), 'play': (156, 128, 92), 'pool': (96, 180, 208), 'track': (170, 84, 62), 'island': (110, 132, 74), 'skin': (176, 134, 96), 'turf': (78, 122, 60)}


SURF = collections.defaultdict(int, gravel=1, dirt=1, bed=1, sand=1, skin=1, play=1, green=2, tee=2, turf=2, stream=3, pool=3)  # (0 hard, 1 loose, 2 grass, 3 water)


def js(p, key):
    s = open(os.path.join(ROOT, p)).read(); a = s.index(key + ' = ') + len(key) + 3; return json.loads(s[a:].rstrip().rstrip(';'))
def dens(w, st=1.5):
    out = [w[:1]]
    for a, b in zip(w, w[1:]): n = max(1, int(math.dist(a, b) / st)); out.append(a + (b - a) * (np.arange(1, n + 1) / n)[:, None])
    return np.vstack(out)
def polys(g):
    if g.is_empty: return []
    return [g] if g.geom_type == 'Polygon' else [q for h in getattr(g, 'geoms', []) for q in polys(h)]
def whole(p):
    """a polygon's pieces with no hole in them"""
    if not p.interiors: return [p]
    c = Polygon(p.interiors[0]).representative_point(); x0, y0, x1, y1 = p.bounds
    return [q for h in split(p, LineString([(c.x, y0 - 1), (c.x, y1 + 1)])).geoms for q in whole(h)]
def r1(v): return round(float(v), 1)


def trunks(i):
    from poles import module, real
    return real(module(i)[3])[:, :2] if os.path.exists(os.path.join(ROOT, f'js/data/lidar/{i}.js')) else np.zeros((0, 2))


class Course:
    def __init__(s, i, osm, plans):
        s.id = i; F = json.load(open(os.path.join(HERE, 'fits', i + '.json'))); M = np.linalg.inv(np.vstack([np.array(F['A'], float), [0, 0, 1]])); KX = 111320 * math.cos(math.radians(F['lat']))
        s.E = json.load(open(os.path.join(osm, f'osm-{i}.json')))['elements']; P = s.P = np.array(json.load(open(os.path.join(plans, f'plan-{i}.json'))), float)
        s.N = {e['id']: (M @ [(e['lon'] - F['lon']) * KX, (e['lat'] - F['lat']) * 110540, 1])[:2] for e in s.E if e['type'] == 'node'}
        s.ways = [e for e in s.E if e['type'] == 'way' and e.get('tags')]; s.points = [e for e in s.E if e['type'] == 'node' and e.get('tags')]; s.gear = [e for e in s.points if e['tags'].get('playground')]
        s.trunks = trunks(i); d = np.roll(P[:, :2], -1, 0) - np.roll(P[:, :2], 1, 0); s.T = d / np.maximum(1e-6, np.hypot(*d.T))[:, None]; s.K = cKDTree(P[:, :2])
        s.O = js(f'js/data/osm/{i}.js', 'OSM'); had = [dens(np.array(r[3:], float).reshape(-1, 2), 2) for r in s.O['roads'] if len(r) > 6]; f = os.path.join(ROOT, f'js/data/paved/{i}.js'); hand = []
        if os.path.exists(f):  # (what is laid by hand)
            for m in re.finditer(r'\[(\[-?[\d.]+, ?-?[\d.]+(?:, ?[\d.]+)?\](?:, ?\[-?[\d.]+, ?-?[\d.]+(?:, ?[\d.]+)?\])+)\]', open(f).read()): hand.append(dens(np.array([q[:2] for q in json.loads('[' + m[1] + ']')], float), 2))
        s.had = cKDTree(np.vstack(had + hand + [[[1e6, 1e6]]])); s.hand = cKDTree(np.vstack(hand + [[[1e6, 1e6]]]))
        s.wet = [Polygon(np.array(w[2:2 + 2 * int(w[1])], float).reshape(-1, 2)).buffer(0) for w in s.O.get('water') or [] if w[1] > 2]; s.wetT = STRtree(s.wet) if s.wet else None
        s.blds = [Polygon(np.array(b[1:1 + (len(b) - 1) // 2 * 2], float).reshape(-1, 2)).buffer(0) for D in [s.O['blds'], js(f'js/data/built/{i}.js', 'BUILT') if os.path.exists(os.path.join(ROOT, f'js/data/built/{i}.js')) else []] for b in D]; s.bldT = STRtree(s.blds) if s.blds else None
        near = P[::2]; s.strip = unary_union([Point(x, y).buffer(h + .4, 4) for x, y, h in near[::max(1, len(near) // 6000)]]) if len(P) else None; s.pic = None; p = os.path.join(ROOT, f'img/{i}-aerial.jpg'); lid = os.path.join(ROOT, f'js/data/lidar/{i}.js')
        m = os.path.exists(p) and os.path.exists(lid) and re.search(r'"?\bbox"?:\s*(\[[^\]]*\])', open(lid).read())
        if m: s.box = json.loads(m[1]); im = Image.open(p).convert('RGB'); s.pic = np.asarray(im).astype(float); s.gain = 122 / max(60, np.asarray(im.resize((24, 24), Image.BOX)).astype(float).mean())
    def at(s, e): return np.array([s.N[n] for n in e['nodes'] if n in s.N]).reshape(-1, 2)
    def off(s, q):
        """how far each point is past the course's edge"""
        d, j = s.K.query(q, 6); return (d - s.P[j, 2]).min(1)
    def inside(s, T, L, q):
        out = np.zeros(len(q), bool)
        if T is not None: out[np.unique(T.query([Point(p) for p in q], 'intersects')[0])] = True
        return out
    def inside_one(s, p, q):
        x0, y0, x1, y1 = p.bounds if not p.is_empty else (1, 1, 0, 0); k = (q[:, 0] > x0) & (q[:, 0] < x1) & (q[:, 1] > y0) & (q[:, 1] < y1); prepare(p)
        for j in np.nonzero(k)[0]: k[j] = p.contains(Point(q[j]))
        return k
    def photo(s, q):
        """what the photograph has at a point, a meter and a half about it"""
        if s.pic is None: return None
        h, w = s.pic.shape[:2]; x = int((q[0][0] - s.box[0]) / (s.box[2] - s.box[0]) * w); y = int((s.box[3] - q[0][1]) / (s.box[3] - s.box[1]) * h)
        return s.pic[y - 1:y + 2, x - 1:x + 2].reshape(-1, 3).mean(0) if 1 <= x < w - 1 and 1 <= y < h - 1 else None
    def color(s, q, kind, share=.5):
        """a surface's color: its usual one, halfway to what the photograph shows at these points"""
        c = np.array(BASE[kind], float)
        if s.pic is not None:
            h, w = s.pic.shape[:2]; x = ((q[:, 0] - s.box[0]) / (s.box[2] - s.box[0]) * w).astype(int); y = ((s.box[3] - q[:, 1]) / (s.box[3] - s.box[1]) * h).astype(int); k = (x >= 0) & (y >= 0) & (x < w) & (y < h)
            if k.sum() > 4:
                p = s.pic[y[k], x[k]] * s.gain; l = p.mean(1); p = np.median(p[l >= np.quantile(l, .4)], 0)  # (the lighter half: not under the trees)
                if kind in ('asphalt', 'paved'): p = p * .2 + p.mean() * .8  # (a photograph's blue haze isn't the asphalt's own)
                if abs(p.mean() - c.mean()) < 75: c = c * (1 - share) + p * share
        c = np.clip(np.round(c / 6) * 6, 0, 252).astype(int); return '#%02x%02x%02x' % tuple(c)


def surface(t, k):
    f = t.get('surface', '').split(';')[0]
    if f in HARD: return 'asphalt' if f in ('asphalt', 'chipseal') or k == 'service' else 'paved'
    if f in LOOSE: return 'gravel'
    if f == 'grass': return None
    if f: return 'dirt'
    return {'service': 'asphalt', 'cycleway': 'asphalt', 'footway': 'paved', 'pedestrian': 'paved', 'steps': 'paved', 'cart': 'paved', 'track': 'gravel' if t.get('tracktype') in ('grade1', 'grade2') else 'dirt'}.get(k, 'dirt')


INTO = 9  # (a tree nearer a lot's edge than this grows beside it: the scan has its crown's middle, not its trunk; js/render/mapped.js moves it out)
STREET = {'residential': 6, 'unclassified': 6, 'tertiary': 7, 'secondary': 8}


def ways(c, lots):
    W = []; n = collections.Counter(); taken = None
    L = []
    for e in c.ways:
        t = e['tags']; k = t.get('highway') or ('cart' if t.get('golf') in ('cartpath', 'path') else None); wet = t.get('waterway')
        if t.get('tunnel') not in (None, 'no') or t.get('area') == 'yes' or t.get('bridge') not in (None, 'no') or t.get('layer', '0').startswith('-') or t.get('indoor') == 'yes': continue
        if k in WIDE and WIDE[k] and t.get('footway') != 'crossing' and t.get('service') != 'parking_aisle' or k == 'service': f = surface(t, k); w = WIDE.get(k, 0)
        elif k in STREET and c.at(e).shape[0] > 1 and (c.had.query(dens(c.at(e), 5))[0] > 12).sum() > 8: f = surface(t, 'service'); w = STREET[k]  # (a street newer than the streets' own list)
        elif wet in WATER: f = 'bed' if t.get('intermittent') == 'yes' or t.get('seasonal') not in (None, 'no') else 'stream'; w = WATER[wet]
        else: continue
        if k == 'service' and t.get('service') == 'driveway': w = 3
        if k == 'service' and t.get('service') == 'parking_aisle': w = 5.5
        m = re.match(r'(\d+(\.\d+)?)', t.get('width', '')); w = min(12, max(.8, float(m[1]))) if m else w
        if f and len(c.at(e)) > 1: L.append((-w, wet is not None, f, k, c.at(e)))
    L.sort(key=lambda q: (not q[1], q[0]))
    kept = []  # (what's laid already: a second line of the same way isn't laid again)
    for w, wet, f, k, line in L:
        w = -w; q = dens(line); o = c.off(q); ok = o < REACH
        if not ok.any(): continue
        dirs = np.gradient(q, axis=0); dirs /= np.maximum(1e-6, np.hypot(*dirs.T))[:, None]
        # along the course (within its trail's own width, not the whole of a wide start) it is the course
        d, j = c.K.query(q, 14); par = np.abs(dirs[:, None, 0] * c.T[j, 1] - dirs[:, None, 1] * c.T[j, 0]) < .55; hw = c.P[j, 2]
        along = (par & (d < np.minimum(hw, 5) + w / 2 + .6)).any(1); on = (d < hw + .3).any(1)
        if wet: ok &= ~on
        else: ok &= ~along
        ok &= c.had.query(q)[0] > (2.2 if wet else 12 if k in STREET else 3.4 if w < 3 else 4.2)
        ok &= ~c.inside(c.wetT, c.wet, q); ok &= ~c.inside(c.bldT, c.blds, q)
        if lots[0] is not None: ok &= ~c.inside(lots[0], lots[1], q)
        if kept: ok &= cKDTree(np.vstack(kept)).query(q)[0] > min(w, 1.6)
        # (a gap of a step or two where it meets something isn't the end of it)
        run = []; mine = []
        def end():
            if len(run) > 1 and LineString(run).length > 5:
                g = np.array(LineString(run).simplify(.25).coords); col = c.color(np.array(run), f); over = 1 if f in ('asphalt', 'paved', 'gravel') and any(on[a] for a in idx) else 0
                W.append([SURF[f], col, round(w, 1), over] + [r1(v) for p in g for v in p]); n['stream' if wet else k] += LineString(run).length; mine.append(np.array(run))
            run.clear(); idx.clear()
        idx = []
        for a in range(len(q)):
            if ok[a]: run.append(tuple(q[a])); idx.append(a)
            else: end()
        end(); kept += mine
    return W, n


def frame(p):
    """a four-sided field's middle, its long side's way, half its length and width, and how much of that box it fills"""
    r = p.minimum_rotated_rectangle; q = np.array(r.exterior.coords)[:4]; a, b = q[1] - q[0], q[2] - q[1]
    if np.hypot(*a) < np.hypot(*b): a, b = b, a
    return q.mean(0), a / np.hypot(*a), np.hypot(*a) / 2, np.hypot(*b) / 2, p.area / max(1, r.area)
def corner(p):
    """a ball field's home plate: where two long straight sides meet square (or would, past a backstop that cuts the corner), the way to second
    base, and how long the foul lines are"""
    q = np.array(p.simplify(1.2).exterior.coords)[:-1]; n = len(q); best = None; E = [(q[k], q[(k + 1) % n]) for k in range(n)]
    for i in range(n):
        cut = 0
        for d in range(1, min(6, n)):
            a, b = E[i], E[(i + d) % n]; u, v = a[0] - a[1], b[1] - b[0]; la, lb = np.hypot(*u), np.hypot(*v)  # (from the corner out along each)
            if min(la, lb) >= 16 and cut < 26:
                u, v = u / la, v / lb; an = math.degrees(math.acos(np.clip(u @ v, -1, 1))); D = u[0] * v[1] - u[1] * v[0]
                if 72 < an < 108:
                    w = b[0] - a[1]; t = (w[0] * v[1] - w[1] * v[0]) / D; h = a[1] + u * t
                    if abs(t) < 26:
                        s = min(la + abs(t), lb + abs(t)) - abs(an - 90) - cut * .5
                        if best is None or s > best[0]: w = u + v; best = (s, h, w / np.hypot(*w), min(la, lb) + abs(t) * (d > 1))
            cut += lb
    return best and best[1:]


def beside(c, p):
    """a building the course's edge runs over by a few meters (the map and the line are off by as much): the nearest place beside it. None if it's right in the way"""
    q = dens(np.array(p.exterior.coords), 1)
    if c.off(q).min() > 1.5: return p
    for r in np.arange(.5, 5.6, .5):
        for z in np.arange(16) * math.pi / 8:
            v = np.array([math.cos(z), math.sin(z)]) * r
            if c.off(q + v).min() > 1.5:
                w = translate(p, *v)
                if not len(c.bldT.query(w, 'intersects') if c.bldT is not None else []): return w
def areas(c):
    A = []; LN = []; TH = []; n = collections.Counter(); lots = []; TR = []
    def lay(p, f, over=0, share=.5, grow=0):
        p = make_valid(p.buffer(grow) if grow else p); p = p if over else p.difference(c.strip); got = 0
        for q in polys(p):
            if q.area < 5: continue
            s = np.array(q.exterior.coords); x0, y0, x1, y1 = q.bounds; g = np.random.default_rng(1).random((60, 2)) * [x1 - x0, y1 - y0] + [x0, y0]; prepare(q); g = np.array([v for v in g if q.contains(Point(v))]).reshape(-1, 2); col = c.color(g if len(g) > 4 else s, f, share)
            for h in whole(q.simplify(.3)):
                for h in polys(h): A.append([SURF[f], col, over] + [r1(v) for v in np.array(h.exterior.coords)[:-1].ravel()]); got += h.area
        return got
    def line(pts, w=.1, col='#eceadf'):
        for s in ([LineString(pts)] if c.strip is None else [LineString(pts).difference(c.strip)]):
            for g in getattr(s, 'geoms', [s]):
                if not g.is_empty and g.length > .8: LN.append([w, col] + [r1(v) if w > .15 else round(float(v), 2) for p in g.coords for v in p])
    def thing(k, a, q): TH.append([k, round(math.degrees(a)) % 360, r1(q[0]), r1(q[1])])
    def islands(p, over):  # (a tree in a lot stands in an island of grass)
        x0, y0, x1, y1 = p.bounds; prepare(p); t = c.trunks
        for q in t[(t[:, 0] > x0) & (t[:, 0] < x1) & (t[:, 1] > y0) & (t[:, 1] < y1)]:
            if p.contains(Point(q)) and p.exterior.distance(Point(q)) > INTO and c.off(q[None])[0] > 1.6: A.append([2, c.color(q + np.random.default_rng(2).random((12, 2)) * 3 - 1.5, 'island'), over] + [r1(v) for a in np.arange(8) * math.pi / 4 for v in q + 1.5 * np.array([math.cos(a), math.sin(a)])])
    for e in c.ways:
        t = e['tags']; q = c.at(e)
        if t.get('leisure') == 'track' and len(q) > 8 and c.id not in OVALS and t.get('sport', 'running') in ('running', 'athletics', 'running;athletics', 'athletics;running') and c.off(dens(q, 4)).min() < REACH:
            shut = math.dist(q[0], q[-1]) < .3; g = LineString(q); g = Polygon(q).buffer(0) if t.get('area') == 'yes' else g.buffer(4.3, 12)
            if not (shut and 250 < LineString(q).length < 520) or c.hand.query(dens(q, 3))[0].max() < 8: n['track, short or by hand'] += 1; continue
            if lay(g, 'track', 0, .6): n['running track'] += 1; TR.append(q)
            if t.get('area') != 'yes':
                for o in np.arange(-4, 4.1, 1.22):
                    for r in getattr(LineString(q).offset_curve(o), 'geoms', [LineString(q).offset_curve(o)]):
                        if not r.is_empty: line(r.simplify(.04).coords, .08)
            continue
        if len(q) < 4 or math.dist(q[0], q[-1]) > .3 or len(q) < 4: continue
        if (t.get('natural') == 'water' or t.get('landuse') in ('reservoir', 'basin')) and t.get('intermittent') != 'yes' and c.off(dens(q, 4)).min() < REACH:  # (a pond the lakes haven't got)
            p = make_valid(Polygon(q))
            if 40 < p.area < 20000 and not (c.wetT is not None and len(c.wetT.query(p, 'intersects'))): n['pond'] += lay(p, 'stream', 0, .5) > 0
            continue
        if t.get('building') not in (None, 'no', 'ruins') and c.off(dens(q, 2)).min() < 70:  # (a shed or a roof the buildings haven't got)
            p = max(polys(make_valid(Polygon(q))), key=lambda g: g.area, default=None)
            if p is not None and 6 < p.area < 420 and not (c.bldT is not None and len(c.bldT.query(p, 'intersects'))) and (p := beside(c, p)):
                h = re.match(r'[\d.]+', t.get('height', '')); r = t['building'] in ('roof', 'carport', 'canopy'); p = p.simplify(.4); n['shed'] += 1
                TH.append(['G' if r else 'B', round(min(7, float(h[0])), 1) if h else 2.9 if r else 2.6 if p.area < 40 else 3.4] + [r1(v) for v in np.array(p.exterior.coords)[:-1].ravel()])
        am, le, go, sp = t.get('amenity'), t.get('leisure'), t.get('golf'), t.get('sport', '')
        if not (am in ('parking', 'fountain') or le in ('pitch', 'playground', 'swimming_pool', 'fitness_station') or go in ('green', 'tee', 'bunker') or t.get('natural') == 'sand' or (t.get('highway') in ('pedestrian', 'footway', 'service') and t.get('area') == 'yes')): continue
        if c.off(dens(q, 4)).min() > REACH or t.get('parking') in ('underground', 'multi-storey', 'rooftop') or t.get('location') == 'indoor' or t.get('indoor') == 'yes' or t.get('building'): continue
        p = make_valid(Polygon(q)); ps = polys(p)
        if not ps: continue
        p = max(ps, key=lambda g: g.area); m = p.representative_point(); m = np.array([m.x, m.y])
        if am == 'parking' or t.get('highway'):
            if t.get('surface') == 'grass' or c.hand.query(dens(q, 3))[0].max() < 6 or p.area > 60000: continue
            f = surface(t, 'service'); f = f or 'dirt'
            # (the race goes right over it, not along its edge: it does so on asphalt)
            L = c.P[c.inside_one(p.buffer(-1.5), c.P[:, :2])]; over = int(len(L) > 5)
            if lay(p, f, over): lots.append(p.buffer(.5)); islands(p, over); n['parking' if am else 'plaza'] += 1; k = cars(c, p, LN if f in ('asphalt', 'paved') else None, over) if am else []; TH.extend(k)
        elif go in ('green', 'tee'): n[go] += lay(p, go, 0, .55) > 0; 
        elif go == 'bunker' or t.get('natural') == 'sand':
            if p.area > 6000: continue
            n['sand'] += lay(p, 'sand', 0, .35) > 0
        elif le == 'swimming_pool' or am == 'fountain': n['pool'] += lay(p, 'pool', 0, .25) > 0
        elif le in ('playground', 'fitness_station'):
            core = p if p.area < 900 else Point(p.centroid).buffer(14).intersection(p); n['playground'] += lay(core, 'play', 0, .4) > 0; k = polys(core)
            seen = [v for v in (STAND.get(c.id) or {}).get('play', []) if p.buffer(1).contains(Point(v[0], v[1]))]
            for v in seen:
                rgb = c.photo(np.array([v[:2]])) if v[3] * v[4] > 1.5 else None; hue = max(rgb) - min(rgb) if rgb is not None else 0
                TH.append(['y', v[2], v[0], v[1], v[3], v[4], v[5], v[6]] + ([int(z) for z in rgb] if hue > 45 else []))
            if not seen:  # (no scan: what the map says stands there)
                for e in c.gear:
                    q = c.N[e['id']]; g = GEAR.get(e['tags']['playground'])
                    if g and p.buffer(2).contains(Point(q)): seen.append(e); TH.append(['y', round(e['id'] * 37 % 180), r1(q[0]), r1(q[1])] + g)
            if not seen and k and c.off(np.array([[k[0].centroid.x, k[0].centroid.y]]))[0] > 5: thing('Y', frame(k[0])[0].sum() % 6.28, [k[0].centroid.x, k[0].centroid.y])
        elif le == 'pitch':
            mid, u, hl, hw, full = frame(p); v = np.array([-u[1], u[0]]); on = lambda a, b: mid + u * a + v * b; sp0 = sp.split(';')[0]; ang = math.atan2(u[1], u[0])
            if sp0 in ('tennis', 'basketball', 'pickleball', 'multi', 'paddle_tennis', 'padel', 'netball', 'handball', 'futsal') and t.get('surface') not in ('grass', 'sand', 'clay') and p.area < 9000:
                n['court'] += lay(p, 'court', 0, .6) > 0
                if sp0 in ('tennis', 'pickleball') and full > .8:
                    lc, wc, rc, sc = (11.89, 5.49, 4.12, 6.4) if sp0 == 'tennis' else (6.71, 3.05, 3.05, 2.13)
                    best = min(((abs(hl * 2 / a - round(hl * 2 / a) or 0) if round(hl * 2 / a) else 9) + (abs(hw * 2 / b - round(hw * 2 / b)) if round(hw * 2 / b) else 9), sw, max(1, round(hl * 2 / a)), max(1, round(hw * 2 / b))) for sw, (a, b) in enumerate(((lc * 2 + 11, wc * 2 + 5), (wc * 2 + 5, lc * 2 + 11))))
                    _, sw, na, nb = best
                    if na * nb <= 16:
                        for x in range(na):
                            for y in range(nb):
                                a0, b0 = (x + .5) / na * 2 * hl - hl, (y + .5) / nb * 2 * hw - hw; at = (lambda a, b, a0=a0, b0=b0: on(a0 + a, b0 + b)) if not sw else (lambda a, b, a0=a0, b0=b0: on(a0 + b, b0 + a))
                                line([at(-lc, -wc), at(lc, -wc), at(lc, wc), at(-lc, wc), at(-lc, -wc)]); [line([at(-lc, s * rc), at(lc, s * rc)]) for s in (-1, 1) if rc < wc]; [line([at(s * sc, -rc), at(s * sc, rc)]) for s in (-1, 1)]; line([at(-sc, 0), at(sc, 0)])
                                g = [at(0, -wc - .9), at(0, wc + .9)]; TH.append(['v', 1.0] + [r1(z) for z_ in g for z in z_])
                elif sp0 in ('basketball', 'multi') and full > .8 and 9 < hl < 26:
                    a, b = min(hl - .8, 14.3), min(hw - .6, 7.6); line([on(-a, -b), on(a, -b), on(a, b), on(-a, b), on(-a, -b)]); line([on(0, -b), on(0, b)]); line([on(1.8 * math.cos(z), 1.8 * math.sin(z)) for z in np.linspace(0, 6.283, 17)])
                    for s in (-1, 1): line([on(s * a, -2.45), on(s * (a - 5.8), -2.45), on(s * (a - 5.8), 2.45), on(s * a, 2.45)]); thing('H', ang + (math.pi if s > 0 else 0), on(s * a, 0))
            elif sp0 in ('baseball', 'softball'):
                h = corner(p)
                if h is None or h[2] < 24: n['ball field, no corner'] += 1; continue
                home, w, l = h; soft = sp0 == 'softball' or l < 72; r, base = (18.3, 18.3) if soft else (29, 27.43); pl = 12.2 if soft else 18.4; n['ball field'] += 1
                s = np.array([-w[1], w[0]]); f0, f1 = (w + s) / 2 ** .5, (w - s) / 2 ** .5; fan = Polygon([home - w * 3] + [home + f1 * (pl + r) * 1.0] + list(Point(home + w * pl).buffer(r, 12).exterior.coords)[:0] + [home + f0 * (pl + r)]); disc = Point(home + w * pl).buffer(r, 12)
                quad = Polygon([home - f0 * 1.5 - f1 * 1.5, home + f1 * 200 - f0 * 1.5, home + (f0 + f1) * 200, home + f0 * 200 - f1 * 1.5]); skin = disc.intersection(quad).union(Point(home).buffer(4, 8))
                if not soft: g = base - 3.2; skin = skin.difference(Polygon([home + (f0 + f1) * 3.2, home + f1 * g + f0 * 3.2, home + (f0 + f1) * g, home + f0 * g + f1 * 3.2])).union(Point(home + w * pl).buffer(2.7, 8))
                lay(skin, 'skin', 0, .45); fl = l * .96
                for f in (f0, f1): line([home + f * .8, home + f * fl])
                for f in (f0 * base, f1 * base, (f0 + f1) * base): thing('A', math.atan2(w[1], w[0]), home + f)
                back = [home - w * 6 - s * 7 + w * 3.5, home - w * 7 - s * 3, home - w * 7 + s * 3, home - w * 6 + s * 7 + w * 3.5]
                if not np.any(c.off(np.array(back)) < 1.5): TH.append(['c', 4.5] + [r1(z) for b in back for z in b])
            elif sp0 in ('soccer', 'football', 'lacrosse', 'field_hockey', 'american_football', 'rugby', 'rugby_union', 'rugby_league', 'gaelic_games', '') and full > .86 and hl > 20 and hw > 14 and t.get('surface') not in ('sand', 'dirt'):
                if sp0 == '' and not (hl > 40 and hw > 25): continue
                a, b = hl - 1, hw - 1; am = sp0 == 'american_football'; n['field'] += 1
                if t.get('surface') in ('artificial_turf',): lay(p, 'turf', 0, .5)
                line([on(-a, -b), on(a, -b), on(a, b), on(-a, b), on(-a, -b)])
                if am:
                    g = min(a, 54.9); b = min(b, 24.4); [line([on(x * 9.14, -b), on(x * 9.14, b)]) for x in range(-5, 6) if abs(x * 9.14) < g]
                    for s in (-1, 1): thing('O', ang + (math.pi if s > 0 else 0), on(s * (g + .6), 0))
                else:
                    k = min(1, a / 50); line([on(0, -b), on(0, b)]); line([on(9.15 * k * math.cos(z), 9.15 * k * math.sin(z)) for z in np.linspace(0, 6.283, 25)])
                    for s in (-1, 1): line([on(s * a, -20.15 * k), on(s * (a - 16.5 * k), -20.15 * k), on(s * (a - 16.5 * k), 20.15 * k), on(s * a, 20.15 * k)]); thing('K', ang + (math.pi if s > 0 else 0), on(s * (a + .1), 0))
            elif sp0 in ('beachvolleyball', 'volleyball') : n['volleyball'] += lay(p, 'sand' if sp0[0] == 'b' or t.get('surface') == 'sand' else 'court', 0, .4) > 0; TH.append(['v', 2.4] + [r1(z) for g in (on(0, -min(hw, 5)), on(0, min(hw, 5))) for z in g])
            elif sp0 == 'equestrian' and p.area < 12000 and t.get('surface') != 'grass': n['riding arena'] += lay(p, 'sand', 0, .5) > 0
            elif sp0 in ('lacrosse', 'ultimate', 'ultimate_frisbee', 'hockey', 'cricket_nets', 'batting_cage', 'multi', 'boules', 'bocce', 'horseshoes', 'skateboard', 'four_square', 'shuffleboard', 'polo') and p.area < 30000:
                hard = sp0 in ('skateboard', 'four_square', 'shuffleboard', 'multi', 'cricket_nets', 'batting_cage') and p.area < 1500; pit = sp0 in ('boules', 'bocce', 'horseshoes') and p.area < 600; n[sp0] += 1
                if hard or pit: lay(p, 'play' if pit else 'paved', 0, .5)
                else: line(np.array(p.simplify(.5).exterior.coords))
            else: n[f'pitch {sp0}'] += 1
    return A, LN, TH, n, lots


def cars(c, p, LN, over=0):
    """the cars of race day: rows of stalls down the lot, most of them full, the nearest to the course first"""
    mid, u, hl, hw, full = frame(p); v = np.array([-u[1], u[0]]); q = p.buffer(-.7); L = []; row = 0; marks = []; laid = None if over else p.difference(c.strip) if c.strip is not None else p
    if laid is not None: prepare(laid)
    if q.is_empty: return []
    prepare(q); y = -hw + 2.9 if hw > 5 else 0
    while y < hw - 2 or not row:
        for x in np.arange(-hl + 2, hl - 1.5, 2.75):
            m = mid + u * x + v * y; a, b = m - v * 1.9, m + v * 1.9
            if q.contains(Point(a)) and q.contains(Point(b)):
                L.append((m, math.atan2(v[1], v[0])))
                if over or (laid and laid.contains(Polygon([m + u * j + v * k for j, k in ((-1.4, -2.4), (1.4, -2.4), (1.4, 2.4), (-1.4, 2.4))]).buffer(.2))): marks.append((row, x, m))  # (where the course's grass lies over the lot, no line)
        row += 1; y += 11.2 if row % 2 else 5  # (a row along the edge, the way between, two nose to nose)
    if not L: return []
    if LN is not None and len(L) > 3:  # (their painted lines, a run of stalls at a time: how many, from the first one's side, and which way)
        run = []
        for j, (r, x, m) in enumerate(marks + [(-1, 0, mid)]):
            if run and (r != run[-1][0] or x - run[-1][1] > 3):
                a = run[0][2] - u * 1.375
                if c.off(np.array([k[2] for k in run])).min() < 90: LN.append([-len(run), '#d3d4cf', r1(a[0]), r1(a[1]), round(math.degrees(math.atan2(u[1], u[0])), 1)])
                run = []
            run.append((r, x, m))
    P = np.array([m for m, _ in L]); o = c.off(P); h = np.abs(np.sin(P[:, 0] * 12.9898 + P[:, 1] * 78.233) * 43758.5453) % 1; k = [j for j in np.argsort(o) if 3 < o[j] < 90 and h[j] < .72 and not c.inside(c.bldT, c.blds, P[j:j + 1])[0]][:45]
    out = [['C', round(math.degrees(L[j][1]) + (180 if h[j] < .3 else 0)) % 360, r1(P[j, 0]), r1(P[j, 1])] for j in k]
    return out


STAND = json.load(open(os.path.join(HERE, 'standing.json'))) if os.path.exists(os.path.join(HERE, 'standing.json')) else {}
GEAR = {'swing': [2.2, .9, 2.4, .5], 'structure': [2.8, 1.7, 3.7, .7], 'climbingframe': [1.4, 1.3, 2.6, .8], 'climbingwall': [1.4, .4, 2.5, 1], 'slide': [.9, .8, 2.4, 1], 'playhouse': [.9, .9, 2, 1], 'springy': [.4, .3, .9, 1], 'seesaw': [1.7, .3, .9, 1], 'balancebeam': [1.8, .3, .7, 1]}
USUAL = {'E': 31, 'e': 10, 'l': 5.6, 'm': 17}
def height(c, k, q, t, line):
    """a pole's: as the scan has it (standing.py), as the map says, as the others there, or by the line's volts"""
    v = np.array((STAND.get(c.id) or {}).get('tall') or [1e6, 1e6, 0], float).reshape(-1, 3); d = np.hypot(*(v[:, :2] - q).T)
    if d.min() < .3: return float(v[d.argmin(), 2])
    m = re.match(r'[\d.]+', t.get('height', ''))
    if m and m[0] != '.': return min(75, max(2.5, float(m[0])))
    lo, hi = {'E': (9, 75), 'e': (5, 24), 'l': (2.6, 14), 'm': (7, 45)}[k]; near = [z for z, w in zip(v[:, 2], d) if w < 400 and lo < z < hi and k in 'Ee']
    if near: return float(np.median(near))
    volts = [int(z) for z in re.findall(r'\d+', (line or {}).get('voltage', ''))]
    return (18 if max(volts) < 1e5 else 26 if max(volts) < 2e5 else 38) if k == 'E' and volts else USUAL[k]
def rare(i, c, TH):
    """one car in a lot by the course that you don't see every day (js/render/yard.js odd): the one best seen coming along it, if any is near enough"""
    C = [t for t in TH if t[0] == 'C']
    if not C: return
    P = c.P[::2, :2]; D = np.gradient(P, axis=0); D /= np.maximum(1e-6, np.hypot(*D.T))[:, None]; best = (9, None)
    for t in C:
        v = np.array(t[2:4]) - P; a = (v * D).sum(1); b = v[:, 1] * D[:, 0] - v[:, 0] * D[:, 1]; w = np.where((a > 9) & (a < 26), np.abs(np.abs(b / np.maximum(a, 1)) - .45) * 8 + np.abs(a - 14) * .4 + (b < 0), 1e9).min()
        if w < best[0]: best = (w, t)
    if best[1]: best[1].append(1 + sorted(f[:-5] for f in os.listdir(os.path.join(HERE, 'fits'))).index(i) % 8)
POINTS = [('E', 'power', ('tower',)), ('e', 'power', ('pole', 'portal')), ('l', 'highway', ('street_lamp',)), ('u', 'amenity', ('waste_basket', 'waste_disposal', 'recycling')), ('i', 'information', ('board', 'map', 'terminal')), ('q', 'amenity', ('drinking_water',)),
          ('S', 'highway', ('stop',)), ('p', 'golf', ('pin',)), ('Q', 'emergency', ('fire_hydrant',)), ('m', 'man_made', ('mast', 'communications_tower')), ('o', 'barrier', ('bollard',)), ('Y', 'leisure', ('playground',)), ('D', 'sport', ('disc_golf',)), ('J', 'information', ('guidepost',)), ('W', 'highway', ('bus_stop',))]
def things(c):
    T = []; n = collections.Counter()
    lines = [(np.array(c.at(e)), e) for e in c.ways if e['tags'].get('power') in ('line', 'minor_line')]; poles = {}
    for e in c.points:
        t = e['tags']; k = next((k for k, key, vs in POINTS if t.get(key) in vs), None)
        if not k or (k == 'm' and t.get('tower:type') not in (None, 'lighting')): continue
        q = c.N[e['id']]; o = c.off(q[None])[0]
        if o < .9 or o > STANDS[k]: continue
        j = c.K.query(q)[1]; a = math.atan2(*(c.P[j, :2] - q)[::-1])
        if k in 'Ee':
            w = next((w for w, _ in lines if len(w) > 1 and np.hypot(*(w - q).T).min() < .5), None)
            if w is not None: j = int(np.hypot(*(w - q).T).argmin()); d = w[min(len(w) - 1, j + 1)] - w[max(0, j - 1)]; a = math.atan2(d[1], d[0])
        if k in 'lS': d_, j_ = c.had.query(q); g = c.had.data[j_] - q; a = math.atan2(g[1], g[0]) if d_ < 25 else a
        if c.inside(c.bldT, c.blds, q[None])[0]: continue
        z = []
        if k in USUAL: z = [round(height(c, k, q, t, next((e['tags'] for w, e in lines if len(w) > 1 and np.hypot(*(w - q).T).min() < .5), None)), 1)]; poles[r1(q[0]), r1(q[1])] = z[0]
        T.append([k, round(math.degrees(a)) % 360, r1(q[0]), r1(q[1])] + z); n[k] += 1
    for w, e in lines:  # (its wires, from one to the next, as far as they are near)
        big = e['tags']['power'] == 'line'; run = []
        for p in list(w) + [None]:
            if p is not None and c.off(p[None])[0] < STANDS['X' if big else 'x']: run.append(p); continue
            if len(run) > 1: T.append(['X' if big else 'x', [poles.get((r1(q[0]), r1(q[1]))) or round(height(c, 'E' if big else 'e', q, {}, e['tags']), 1) for q in run]] + [r1(v) for q in run for v in q]); n['wires'] += 1
            run = []
    for e in c.ways:
        if e['tags'].get('leisure') == 'bleachers' and len(c.at(e)) > 3:
            p = Polygon(c.at(e)).buffer(0)
            for p in polys(p)[:1]:
                mid, u, hl, hw, _ = frame(p)
                if 1.5 < c.off(mid[None])[0] - hw < STANDS['L'] and hl < 45: T.append(['L', round(math.degrees(math.atan2(u[1], u[0]))) % 360, r1(mid[0]), r1(mid[1]), r1(hl), r1(min(hw, 6))]); n['L'] += 1
    return T, n


# what is left out on purpose, and why (tests/realLife.test.js reads these with the counts)
LEFT = {'crossing': 'a painted crossing on a street', 'indoor or under the ground': 'not to be seen', 'grass': 'a mown field, as the photograph has it', 'the course itself': 'drawn as the course', 'water edge': 'drawn as the lake'}
def audit(c, W, A, LN, TH):
    """what the map has within 60 m of the course by kind: how many (or how many m), and how many of them are drawn: anywhere in the game's data"""
    near = 60; R = collections.defaultdict(lambda: [0, 0, []]); P = [np.array(a[4:]).reshape(-1, 2) for a in W] + [np.array(a[3:]).reshape(-1, 2) for a in A]
    got = cKDTree(np.vstack([dens(np.vstack([p, p[:1]]) if k >= len(W) else p, 1.5) for k, p in enumerate(P)] + [[[1e6, 1e6]]])); poly = [Polygon(p).buffer(1) for p in P[len(W):] if len(p) > 2]; pt = STRtree(poly) if poly else None
    th = cKDTree(np.array([t[2:4] for t in TH if t[0] not in 'BGvxXc'] + [[1e6, 1e6]], float)); ln = cKDTree(np.vstack([dens(np.array(l[2:]).reshape(-1, 2), 2) for l in LN if l[0] > 0] + [[[1e6, 1e6]]]))
    f = os.path.join(ROOT, f'js/data/fences/{c.id}.js'); fe = js(f'js/data/fences/{c.id}.js', 'FENCES') if os.path.exists(f) else []; fl = cKDTree(np.vstack([dens(np.array(q[2:], float).reshape(-1, 2), 1.5) for q in fe if len(q) > 3] + [[[1e6, 1e6]]])); bt = c.bldT
    shed = [Polygon(np.array(t[2:]).reshape(-1, 2)).buffer(.5) for t in TH if t[0] in 'BG']
    drawn = lambda q, m: (got.query(q)[0] < m) | (c.had.query(q)[0] < m + 1.5) | c.inside(pt, poly, q)
    def add(k, n, d, at): r = R[k]; r[0] += n; r[1] += d; (n - d > .5) and r[2].append([round(float(v)) for v in at])
    for e in c.ways:
        t = e['tags']; q = c.at(e)
        if len(q) < 2: continue
        shut = len(q) > 3 and math.dist(q[0], q[-1]) < .3; w = dens(q, 3); o = c.off(w); m = w.mean(0); hid = t.get('tunnel') not in (None, 'no') or t.get('layer', '0').startswith('-') or t.get('indoor') == 'yes' or t.get('location') in ('underground', 'indoor')
        if o.min() > near or hid: continue
        k = t.get('highway') or (t.get('waterway') in WATER and t['waterway']); ok = o < near
        if k and (t.get('surface') in ('grass', 'snow') or k == 'snow_path'): continue  # (mown grass: there's nothing of it to draw)
        if k and k not in ('proposed', 'construction', 'raceway', 'corridor', 'platform', 'elevator', 'services', 'rest_area', 'snow_path', 'bus_stop') and t.get('area') != 'yes' and t.get('footway') != 'crossing' and t.get('bridge') in (None, 'no'):
            on = o < 1.2; d = drawn(w, 7 if k in STREET or k.startswith('primary') else 3) | on | c.inside(c.wetT, c.wet, w) | c.inside(c.bldT, c.blds, w); d |= np.convolve(np.pad(d, 2), np.ones(5), 'valid') > 1.5  # (a gap of a few meters is where two meet)
            add(k, 3 * int(ok.sum()), 3 * int((d & ok).sum()), m if d.all() else w[(~d & ok).argmax()]); continue
        if t.get('building') and t['building'] != 'no' and shut:
            p = make_valid(Polygon(q)); 
            if p.area > 12: (o.min() > 3 or any(b.intersects(p) for b in shed)) and add('building', 1, int((bt is not None and len(bt.query(p, 'intersects')) > 0) or any(b.intersects(p) for b in shed)), m)  # (one the line touches is left out)
        elif t.get('barrier') in ('fence', 'wall', 'hedge', 'retaining_wall', 'guard_rail', 'city_wall'): add('fence or wall', 3 * int(ok.sum()), 3 * int(((fl.query(w)[0] < 4) | (o < 2.5) | (c.had.query(w)[0] < 3) | c.inside(bt, c.blds, w))[ok].sum()), m)
        elif shut and (t.get('natural') == 'water' or t.get('landuse') in ('reservoir', 'basin')) and t.get('intermittent') != 'yes': p = make_valid(Polygon(q)); p.area > 40 and add('pond or lake', 1, int(c.wetT is not None and len(c.wetT.query(p, 'intersects')) > 0 or drawn(w, 4).mean() > .5), m)
        elif shut:
            k = {'parking': 'parking', 'fountain': 'pool'}.get(t.get('amenity')) or {'pitch': 'pitch ' + t.get('sport', '').split(';')[0], 'playground': 'playground', 'swimming_pool': 'pool', 'track': 'running track'}.get(t.get('leisure')) or (t.get('golf') if t.get('golf') in ('green', 'tee', 'bunker') else None) or ('sand' if t.get('natural') == 'sand' else None)
            if not k or Polygon(q).buffer(0).area < 6 or t.get('building') or t.get('parking') in ('underground', 'multi-storey', 'rooftop'): continue
            if k == 'parking' and t.get('surface') == 'grass': continue
            add(k, 1, int((drawn(w, 5) | (o < 1)).mean() > .3 or (ln.query(w)[0] < 9).mean() > .3), m)
    for e in c.points:
        q = c.N[e['id']]; o = c.off(q[None])[0]
        k = next((e['tags'][key] for _, key, vs in POINTS if e['tags'].get(key) in vs), None)
        if k and .9 < o < near and not c.inside(c.bldT, c.blds, q[None])[0]: add(k, 1, int(th.query(q)[0] < 3), q)
    return {k: v for k, v in sorted(R.items())}


def trees(o):
    """trees the map has one by one that the laser scan hasn't (young ones, mostly): added to planted.json, for plant.py"""
    from poles import module, real
    f = os.path.join(HERE, 'planted.json'); D = json.load(open(f)); gone = json.load(open(os.path.join(HERE, 'felled.json')))
    for i in o.ids or sorted(f[4:-5] for f in os.listdir(o.osm) if f.startswith('osm-') and f.endswith('.json')):
        c = Course(i, o.osm, o.plans); L = [(c.N[e['id']], e['tags']) for e in c.points if e['tags'].get('natural') == 'tree']
        for e in c.ways:
            if e['tags'].get('natural') == 'tree_row' and len(c.at(e)) > 1: L += [(q, e['tags']) for q in dens(c.at(e), 7)]
        if not L or not os.path.exists(os.path.join(ROOT, f'js/data/lidar/{i}.js')): continue
        q = np.array([p for p, _ in L]); off = c.off(q); t = real(module(i)[3])[:, :2]; t = np.vstack([t] + [np.array(D.get(i) or [[1e6, 1e6]])[:, :2]]); K = cKDTree(t); new = []
        ok = (off > 2.6) & (off < 75) & (K.query(q)[0] > 4) & (c.had.query(q)[0] > 4) & ~c.inside(c.bldT, [b for b in c.blds], q) & ~c.inside(c.wetT, c.wet, q)
        for (p, g), k in zip(L, ok):
            if not k or any(math.dist(p, n[:2]) < 3 for n in new) or any(Polygon(r).contains(Point(p)) for r in gone.get(i, []) if len(r) > 2): continue
            m = re.match(r'[\d.]+', g.get('height', '')); z = abs(math.sin(p[0] * 12.9898 + p[1] * 78.233) * 43758.5453) % 1; h = min(22, max(3, float(m[0]))) if m and m[0] != '.' else 4.5 + 3.5 * z
            new.append([r1(p[0]), r1(p[1]), r1(h), r1(min(4.5, .9 + h * .24))])
        if new: D[i] = D.get(i, []) + new; print(i, len(new), end='; ')
    open(f, 'w').write('{\n' + ',\n'.join(f' {json.dumps(k)}: [\n  ' + ',\n  '.join(json.dumps(r) for r in v) + '\n ]' for k, v in D.items()) + '\n}\n'); print()


def audits(o):
    ids = o.ids or sorted(f[4:-5] for f in os.listdir(o.osm) if f.startswith('osm-') and f.endswith('.json')); out = {}
    for i in ids:
        c = Course(i, o.osm, o.plans); f = f'js/data/mapped/{i}.js'; D = {}
        for k in ('WAYS', 'AREAS', 'LINES', 'THINGS'): m = os.path.exists(os.path.join(ROOT, f)) and re.search(k + r' = (.*);', open(os.path.join(ROOT, f)).read()); D[k] = json.loads(m[1]) if m else []
        out[i] = {'has': [len(D[k]) for k in ('WAYS', 'AREAS', 'THINGS')]} | {k: v[:2] + [v[2]] * bool(v[2]) for k, v in audit(c, D['WAYS'], D['AREAS'], D['LINES'], D['THINGS']).items()}
    f = os.path.join(ROOT, 'tests/mapNear.json') if not o.out else o.out; had = json.load(open(f)) if not o.out and os.path.exists(f) else {}
    had |= out; open(f, 'w').write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(had.items())) + '\n}\n')


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--osm', required=True); ap.add_argument('--plans', required=True); ap.add_argument('--audit', action='store_true'); ap.add_argument('--out'); ap.add_argument('--trees', action='store_true'); o = ap.parse_args()
    if o.trees: return trees(o)
    if o.audit: return audits(o)
    ids = o.ids or sorted(f[4:-5] for f in os.listdir(o.osm) if f.startswith('osm-') and f.endswith('.json')); total = collections.Counter()
    for i in ids:
        c = Course(i, o.osm, o.plans); A, LN, TH, n, lots = areas(c); W, m = ways(c, (STRtree(lots), lots) if lots else (None, [])); T, k = things(c); n += m; n += k; total += n
        TH = [t for t in TH + T if t[0] in 'EepmABGvxXcLy' or c.off(np.array([t[2:4]], float))[0] < STANDS[t[0]]]
        rare(i, c, TH)
        f = os.path.join(ROOT, 'js/data/mapped', i + '.js'); D = {'WAYS': W, 'AREAS': A, 'LINES': LN, 'THINGS': TH}
        if any(D.values()): open(f, 'w').write(f'// {i}: what the map has by the course besides its streets and buildings (tools/lidar/mapped.py; OpenStreetMap contributors, ODbL)\n' + ''.join(f'/** @type {{any[][]}} */ export const {k} = {json.dumps(v, separators=(",", ":"))};\n' for k, v in D.items()))
        elif os.path.exists(f): os.remove(f)
        print(i, {a: round(b) for a, b in n.items()}, os.path.getsize(f) // 1024 if os.path.exists(f) else 0, 'KB', flush=True)
    has = sorted(q[:-3] for q in os.listdir(os.path.join(ROOT, 'js/data/mapped')) if q.endswith('.js'))
    open(os.path.join(ROOT, 'js/data/mapped.js'), 'w').write('// What the map has by each course besides its streets and buildings, a file each (written by tools/lidar/mapped.py).\n'
        '/** @type {Record<string, () => Promise<{ WAYS: any[][], AREAS: any[][], LINES: any[][], THINGS: any[][] }>>} */\nexport const MAPPED_OF = {\n' + ''.join(f"  {q}: () => import('./mapped/{q}.js'),\n" for q in has) + '};\n')
    print({a: round(b) for a, b in total.most_common()})


if __name__ == '__main__': main()
