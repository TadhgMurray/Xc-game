#!/usr/bin/env python3
"""
The fences, walls and hedges round each course, and which of its small buildings are really picnic shelters and restrooms, from
OpenStreetMap (ODbL). A sound wall the map has not got is traced from the aerial photograph (MORE below).

  python3 tools/lidar/around.py --osm DIR --plans DIR [id ...]     then tools/lidar/pack.mjs for each

--osm: <DIR>/osm-<id>.json, the API's map call (map.json) for the ground within 200 m of the course; --plans: <DIR>/plan-<id>.json, the
  course's line at every distance it is raced at, [x, y, half its width] every few meters.
Writes js/data/fences/<id>.js: FENCES = [[kind, height, x0, y0, x1, y1, ...], ...], world meters, within REACH of the course, open where a
  road or path goes through and where the course does. kind: c chain-link, b iron bars, d boards, r wood rails, w wall, s sound wall, h hedge, g guard rail.
And the looks (looks.py) of the buildings in js/data/osm and js/data/built: 8 a roof on posts, 10 restrooms. A building the map says no more of
  than that it is one, small and inside a park, is a shelter (or restrooms, under SMALL): it was drawn as a house, which a park has none of.
"""
import argparse, json, math, os, re
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); REACH = 170; SMALL = 60
# traced from the photograph (px of img/<id>-aerial.jpg): Highway 41's two sound walls at Woodward Park; 3.7 m is the usual height of such walls in California
MORE = {'woodward': [['s', 3.7, 527.8, 1168, 528, 1274, 532, 1377, 534, 1439, 541, 1508, 543, 1581, 546.5, 1680, 551, 1771, 554, 1863, 558, 1954.5, 561, 2046, 562.6, 2138, 564.5, 2229, 568, 2346],
                     ['s', 3.7, 403, 1402, 406, 1457, 407, 1515, 412, 1617, 408, 1753, 410.6, 1845, 418, 1892, 425, 1947, 428, 2039, 432.6, 2138, 436, 2192, 439, 2332]]}
PICNIC = set(re.findall(r"id: '(\w+)'(?:(?!id: ').)*?country: '(?:USA|Canada)'", ''.join(open(os.path.join(ROOT, 'js/data', f)).read() for f in sorted(os.listdir(os.path.join(ROOT, 'js/data'))) if re.fullmatch(r'xcCourses\d*\.js', f)), re.S))  # (where a park has them)
ROOFS = {'roof', 'carport', 'gazebo', 'pavilion'}


def near(P, W):
    """how far each of W is from the course's edge"""
    out = np.full(len(W), 1e9)
    for k in range(0, len(P), 4000): q = P[k:k + 4000]; out = np.minimum(out, (np.hypot(W[:, None, 0] - q[None, :, 0], W[:, None, 1] - q[None, :, 1]) - q[None, :, 2]).min(1))
    return out
def inside(p, Q):
    o = False; j = len(Q) - 1
    for i in range(len(Q)):
        if (Q[i][1] > p[1]) != (Q[j][1] > p[1]) and p[0] < (Q[j][0] - Q[i][0]) * (p[1] - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]: o = not o
        j = i
    return o
def size(Q): x, y = np.asarray(Q).T; return abs((x * np.roll(y, 1) - y * np.roll(x, 1)).sum()) / 2
def number(s, d):
    m = re.match(r'\s*(\d+(\.\d+)?)\s*(ft|\')?', s or ''); return d if not m else float(m[1]) * (.3048 if m[3] else 1)
def kind(t, home, pitch):
    b, f, m = t['barrier'], (t.get('fence_type') or '').lower(), (t.get('material') or '').lower()
    if b in ('wall', 'city_wall'): return ('s', number(t.get('height'), 3.7)) if t.get('wall') == 'noise_barrier' else ('w', number(t.get('height'), 1.8))
    if b == 'hedge': return 'h', number(t.get('height'), 1.6)
    if b == 'guard_rail': return 'g', .75
    if b != 'fence': return None, 0
    if 'bar' in f or 'railing' in f or 'metal' in f and 'chain' not in f: return 'b', number(t.get('height'), 1.8)
    if f in ('split_rail', 'pole', 'post_and_rail', 'wood_rail', 'roundpole', 'wire', 'barbed_wire', 'electric', 'slip_rail'): return 'r', number(t.get('height'), 1.3)
    if f in ('wood', 'wooden', 'board', 'boards', 'panel', 'slatted', 'slats', 'privacy', 'vinyl', 'picket') or m in ('wood', 'vinyl') or (home and f not in ('chain_link', 'chain')): return 'd', number(t.get('height'), 1.7)
    return 'c', number(t.get('height'), 3 if pitch else 1.8)
def boxed(i):
    m = re.search(r'"?\bbox"?:\s*(\[[^\]]*\])', open(os.path.join(ROOT, 'js/data/lidar', i + '.js')).read()); return json.loads(m[1])
def rows(p, key):
    s = open(p).read(); a = s.index(key + ' = ') + len(key) + 3; return s[:a], json.loads(s[a:].rstrip().rstrip(';'))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--osm', required=True); ap.add_argument('--plans', required=True); o = ap.parse_args()
    ids = o.ids or sorted(f[4:-5] for f in os.listdir(o.osm) if f.startswith('osm-') and f.endswith('.json')); total = 0
    for i in ids:
        F = json.load(open(os.path.join(HERE, 'fits', i + '.json'))); M = np.linalg.inv(np.vstack([np.array(F['A'], float), [0, 0, 1]])); KX = 111320 * math.cos(math.radians(F['lat']))
        E = json.load(open(os.path.join(o.osm, f'osm-{i}.json')))['elements']; P = np.array(json.load(open(os.path.join(o.plans, f'plan-{i}.json'))), float)
        N = {e['id']: (M @ [(e['lon'] - F['lon']) * KX, (e['lat'] - F['lat']) * 110540, 1])[:2] for e in E if e['type'] == 'node'}
        ways = [e for e in E if e['type'] == 'way' and e.get('tags')]; at = lambda e: np.array([N[n] for n in e['nodes'] if n in N])
        lanes = {n for e in ways if 'highway' in e['tags'] for n in e['nodes']}; gates = {e['id'] for e in E if e['type'] == 'node' and e.get('tags', {}).get('barrier') in ('entrance', 'gate', 'kissing_gate', 'cycle_barrier', 'bollard')} & lanes
        homes = np.array([at(e).mean(0) for e in ways if e['tags'].get('building') in ('house', 'detached', 'residential', 'terrace', 'semidetached_house', 'bungalow') and len(at(e))]).reshape(-1, 2)
        pitches = [at(e) for e in ways if e['tags'].get('sport') in ('tennis', 'baseball', 'softball', 'basketball', 'pickleball')]
        parks = [at(e) for e in ways if e['tags'].get('leisure') in ('park', 'recreation_ground', 'nature_reserve', 'golf_course') or e['tags'].get('landuse') == 'recreation_ground']
        rel = {e['id']: e for e in ways} | {e['id']: e for e in E if e['type'] == 'way'}
        for r in E:  # (a park drawn as several ways: its rings joined end to end)
            if r['type'] != 'relation' or r.get('tags', {}).get('leisure') not in ('park', 'nature_reserve', 'golf_course'): continue
            L = [list(rel[m['ref']]['nodes']) for m in r['members'] if m['type'] == 'way' and m['role'] != 'inner' and m['ref'] in rel]
            while L:
                a = L.pop()
                while a[0] != a[-1]:
                    k = next((k for k, b in enumerate(L) if a[-1] in (b[0], b[-1])), None)
                    if k is None: break
                    b = L.pop(k); a += b[1:] if b[0] == a[-1] else b[-2::-1]
                q = [N[n] for n in a if n in N]
                if len(q) > 3 and a[0] == a[-1]: parks.append(np.array(q))
        out = []
        for e in ways:
            t = e['tags']
            if not t.get('barrier') or t.get('location') == 'underground': continue
            W = at(e); X = [n in gates or n in lanes for n in e['nodes'] if n in N]
            if len(W) < 2 or near(P, W).min() > REACH + 200: continue
            m = W.mean(0); home = len(homes) and np.hypot(*(homes - m).T).min() < 28; pitch = any(inside(m, q) or np.hypot(*(q - m).T).min() < 14 for q in pitches if len(q) > 2); k, h = kind(t, home, pitch)
            if k: out.append((k, h, W, X))
        if i in MORE:
            b = boxed(i); from_px = lambda q, w: np.c_[b[0] + q[:, 0] * w, b[3] - q[:, 1] * w]
            from PIL import Image
            w = (b[2] - b[0]) / Image.open(os.path.join(ROOT, 'img', i + '-aerial.jpg')).width
            out += [(q[0], q[1], from_px(np.array(q[2:], float).reshape(-1, 2), w), [False] * ((len(q) - 2) // 2)) for q in MORE[i]]
        L = []
        for k, h, W, X in out:  # (cut into pieces: where the course, a road or a path goes through, and past REACH)
            piece = []
            def end():
                if len(piece) > 1 and sum(math.dist(a, b) for a, b in zip(piece, piece[1:])) > 2.5:
                    q = [piece[0]]
                    for a, b in zip(piece[1:], piece[2:]):  # (points on a straight left out)
                        u = np.subtract(b, q[-1]); d = abs(u[0] * (a[1] - q[-1][1]) - u[1] * (a[0] - q[-1][0])) / max(.01, np.hypot(*u))
                        if d > .12: q.append(a)
                    L.append([k, round(h, 1)] + [round(float(v), 1) for p in q + [piece[-1]] for v in p])
                piece.clear()
            cross = np.array([w for w, x in zip(W, X) if x]).reshape(-1, 2)
            for a, b in zip(W, W[1:]):
                n = max(1, math.ceil(math.dist(a, b) / 1.5)); q = a + (b - a) * (np.arange(n + 1) / n)[:, None]; d = near(P, q); ok = (d > 1.2) & (d < (REACH if k != 's' else 400))
                if len(cross): ok &= np.hypot(q[:, None, 0] - cross[None, :, 0], q[:, None, 1] - cross[None, :, 1]).min(1) > 2.2
                for v, g in zip(q, ok):
                    if not g: end()
                    elif not piece or math.dist(piece[-1], v) > .05: piece.append(tuple(v))
            end()
        # what stands by itself: a solar farm's rows, benches, picnic tables, flagpoles and memorial stones (turned to face the course)
        for e in ways:
            if e['tags'].get('generator:source') == 'solar' and e['tags'].get('location') == 'surface' and len(at(e)) > 3 and near(P, at(e)).min() < 300: L.append(['P', 1.9] + [round(float(v), 1) for q in at(e)[:-1] for v in q])
        for e in E:
            t = e.get('tags') or {}; k = 'F' if t.get('man_made') == 'flagpole' else 'M' if t.get('historic') in ('memorial', 'monument') and t.get('memorial') not in ('plaque', 'bench', 'tree') else 'n' if t.get('amenity') == 'bench' else 't' if t.get('leisure') == 'picnic_table' else None
            if not k or e['type'] != 'node': continue
            q = N[e['id']]; d = np.hypot(*(P[:, :2] - q).T); j = d.argmin()
            if d[j] - P[j, 2] > .8 and d[j] < 80: L.append([k, round(math.degrees(math.atan2(P[j, 1] - q[1], P[j, 0] - q[0]))), round(float(q[0]), 1), round(float(q[1]), 1)])
        f = os.path.join(ROOT, 'js/data/fences', i + '.js'); L.sort(key=lambda q: (q[0], q[2]))
        if L: open(f, 'w').write(f'// {i}: the fences, walls and hedges by the course (tools/lidar/around.py; OpenStreetMap contributors, ODbL)\nexport const FENCES = ' + json.dumps(L, separators=(',', ':')) + ';\n')
        elif os.path.exists(f): os.remove(f)
        # what the small buildings are
        B = [(at(e), e['tags']) for e in ways if e['tags'].get('building') or e['tags'].get('amenity') in ('shelter', 'toilets')]; B = [(q, t) for q, t in B if len(q) > 3]; n = [0, 0, 0]; near_ = [p for p in parks if len(p) > 3 and size(p) < 9e6] if i in PICNIC else []
        streets = np.array([v for e in ways if e['tags'].get('highway') == 'residential' for a, b in zip(at(e), at(e)[1:]) for v in a + (b - a) * np.arange(0, 1, 8 / max(8, math.dist(a, b)))[:, None]]).reshape(-1, 2)
        ALL = [np.array(b[1:1 + (len(b) - 1) // 2 * 2], float).reshape(-1, 2).mean(0) for path, key in (('js/data/osm', 'OSM'), ('js/data/built', 'BUILT')) if os.path.exists(os.path.join(ROOT, path, i + '.js')) for D in [rows(os.path.join(ROOT, path, i + '.js'), key)[1]] for b in (D['blds'] if key == 'OSM' else D)]; ALL = np.array(ALL).reshape(-1, 2)
        def alone(q, c, h):  # (a town's houses, a school's rooms and a row of garages stand close together or along a street; a ball field's dugouts are long)
            u = q[1:] - q[:-1]; l = np.hypot(*u.T); k = u[l.argmax()] / l.max(); w = np.ptp(q @ k), np.ptp(q @ [-k[1], k[0]])
            return h < 7 and len(q) <= 9 and max(w) < 3 * min(w) and (np.hypot(*(ALL - c).T) < 70).sum() <= 4 and (not len(streets) or np.hypot(*(streets - c).T).min() > 45)
        for path, key in (('js/data/osm', 'OSM'), ('js/data/built', 'BUILT')):
            p = os.path.join(ROOT, path, i + '.js')
            if not os.path.exists(p): continue
            head, D = rows(p, key); changed = False
            for b in (D['blds'] if key == 'OSM' else D):
                q = np.array(b[1:1 + (len(b) - 1) // 2 * 2], float).reshape(-1, 2); c = (q.min(0) + q.max(0)) / 2; a = size(q); look = b[-1] if len(b) % 2 == 0 else 0
                if near(P, c[None])[0] > 450: continue
                t = next((t for w, t in B if np.hypot(*((w.min(0) + w.max(0)) / 2 - c)) < 3 and .5 < size(w) / max(a, 1) < 2), {}); use = 0
                if t.get('amenity') == 'toilets' or t.get('building') == 'toilets': use = 10
                elif t.get('building') in ROOFS or t.get('amenity') == 'shelter': use = 8
                elif 14 < a < 450 and (not t or t.get('building') == 'yes') and not any(k in t for k in ('name', 'amenity', 'building:levels', 'addr:housenumber', 'tourism', 'historic', 'office', 'shop', 'man_made', 'power')) \
                        and any(inside(c, w) for w in near_) and alone(q, c, b[0]) and (not len(homes) or np.hypot(*(homes - c).T).min() > 45): use = 10 if a < SMALL else 8; n[2] += 1
                if not use or look // 256 % 16 == use: continue
                v = look % 256 + 256 * use; n[use == 10] += 1; changed = True  # (what it was guessed to be goes, its colors stay)
                if len(b) % 2 == 0: b.pop()
                b.append(v)
            if changed: open(p, 'w').write(head + json.dumps(D, separators=(',', ':')) + ';\n')
        m = sum(math.dist(q[j:j + 2], q[j + 2:j + 4]) for q in L if q[0].islower() and len(q) > 4 for j in range(2, len(q) - 3, 2)); total += m
        print(i, f'{m:.0f} m', 'shelters', n[0], 'restrooms', n[1], '(by being small and in a park', f'{n[2]})', 'parks', len(near_))
    f = os.path.join(ROOT, 'js/data/fences.js'); has = sorted(q[:-3] for q in os.listdir(os.path.join(ROOT, 'js/data/fences')) if q.endswith('.js'))
    open(f, 'w').write('// The fences, walls and hedges by each course that has any on the map, a file each (written by tools/lidar/around.py).\n'
        '/** @type {Record<string, () => Promise<{ FENCES: any[][] }>>} [kind, height, x, y, ...]: js/render/fences.js */\nexport const FENCES_OF = {\n' + ''.join(f"  {q}: () => import('./fences/{q}.js'),\n" for q in has) + '};\n')
    print(f'{total / 1000:.0f} km')


main()
