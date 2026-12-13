#!/usr/bin/env python3
"""
The roads and buildings round a course, from OpenStreetMap (ODbL), in the game's world metres: what the chase view
draws past the course (a motorway in the valley below, the houses along the ridge).

  python3 tools/lidar/osmfeat.py --id crystal --fit fits/crystal.json --osm a.osm b.osm --reach 2500 \
      --plan crystal-plan.json --out js/data/osm/crystal.js

--fit: geofit.py's fit (lat/lon of an origin and A, world -> metres east/north of it).
--plan: the course's world line ({X: [...], Y: [...]}), to keep only what lies within --reach metres of it.
Writes OSM = { roads: [[kind, width, flags, x0, y0, x1, y1, ...]], blds: [[height, x0, y0, ...]] }, coordinates
rounded to 0.1 m; flags: 1 one-way, 2 a bridge (its height from its ends, not the land under it).
"""
import argparse, json, math
import xml.etree.ElementTree as ET
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('--id', required=True); ap.add_argument('--fit', required=True)
ap.add_argument('--osm', nargs='+', required=True); ap.add_argument('--plan', required=True)
ap.add_argument('--reach', type=float, default=2500); ap.add_argument('--out', required=True)
o = ap.parse_args()

F = json.load(open(o.fit)); lat0, lon0 = F['lat'], F['lon']
A = np.array(F['A'], float)
M = np.linalg.inv(np.vstack([A, [0, 0, 1]]))  # metres east/north -> world
KX = 111320 * math.cos(math.radians(lat0)); KY = 110540
P = json.load(open(o.plan)); PX, PY = np.array(P['X'])[::10], np.array(P['Y'])[::10]


def world(lon, lat):
    e, n = (lon - lon0) * KX, (lat - lat0) * KY
    return M[0, 0] * e + M[0, 1] * n + M[0, 2], M[1, 0] * e + M[1, 1] * n + M[1, 2]


def near(pts):
    a = np.array(pts)
    d = np.hypot(a[:, None, 0] - PX[None, :], a[:, None, 1] - PY[None, :]).min()
    return d <= o.reach


# lanes and widths (m) by kind; a motorway's carriageway with its shoulders
WIDTH = {'motorway': 3.7, 'trunk': 3.6, 'primary': 3.5, 'secondary': 3.4, 'tertiary': 3.2, 'motorway_link': 4.5,
         'trunk_link': 4.2, 'primary_link': 4.0, 'secondary_link': 4.0, 'tertiary_link': 3.8, 'residential': 3.0,
         'unclassified': 3.0, 'living_street': 2.8}
LANES = {'motorway': 3, 'trunk': 2, 'primary': 2, 'secondary': 2, 'tertiary': 2, 'residential': 2, 'unclassified': 2,
         'living_street': 2}
KIND = {'motorway': 'm', 'trunk': 'm', 'motorway_link': 'l', 'trunk_link': 'l', 'primary': 'p', 'primary_link': 'l',
        'secondary': 'p', 'secondary_link': 'l', 'tertiary': 's', 'tertiary_link': 'l', 'residential': 's',
        'unclassified': 's', 'living_street': 's'}

roads, blds, seen = [], [], set()
for f in o.osm:
    root = ET.parse(f).getroot()
    nodes = {nd.get('id'): (float(nd.get('lon')), float(nd.get('lat'))) for nd in root.iter('node')}
    for w in root.iter('way'):
        wid = w.get('id')
        if wid in seen: continue
        t = {x.get('k'): x.get('v') for x in w.iter('tag')}
        refs = [n.get('ref') for n in w.iter('nd')]
        if any(r not in nodes for r in refs) or len(refs) < 2: continue
        pts = [world(*nodes[r]) for r in refs]
        hw = t.get('highway')
        if hw in KIND and t.get('tunnel') not in ('yes', 'building_passage') and t.get('area') != 'yes':
            if not near(pts): continue
            seen.add(wid)
            oneway = t.get('oneway') == 'yes' or hw in ('motorway', 'motorway_link')
            try: lanes = int(t.get('lanes', '').split(';')[0])
            except ValueError: lanes = LANES.get(hw, 1) // (2 if oneway and hw != 'motorway' else 1) or 1
            width = lanes * WIDTH[hw] + (3.5 if hw in ('motorway', 'trunk') else 1.0)
            flags = (1 if oneway else 0) | (2 if t.get('bridge') not in (None, 'no') else 0)
            roads.append([KIND[hw], round(width, 1), flags] + [round(c, 1) for p in pts for c in p])
        elif ('building' in t and t.get('building') not in ('no', 'roof', 'construction', 'storage_tank')
              and t.get('location') != 'underground' and t.get('man_made') != 'storage_tank'):  # (tanks: the venue's landmarks)
            if refs[0] != refs[-1] or len(refs) < 4 or not near(pts): continue
            seen.add(wid)
            h = None
            try: h = float(t.get('height', '').replace('m', '').strip())
            except ValueError: pass
            if not h and t.get('building:levels'):
                try: h = 3.0 * float(t['building:levels']) + 1.0
                except ValueError: pass
            # a house's walls (its roof is drawn on top); bigger blocks taller
            area = 0.5 * abs(sum(pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1] for i in range(len(pts) - 1)))
            if not h: h = {'garage': 3, 'shed': 2.5, 'garages': 3, 'apartments': 10, 'school': 7, 'commercial': 8}.get(t['building'], 5.5 if area < 400 else 8)
            blds.append([round(h, 1)] + [round(c, 1) for p in pts[:-1] for c in p])

with open(o.out, 'w') as f:
    f.write(f"// {o.id}: the roads and buildings round the course from OpenStreetMap (ODbL, (c) OpenStreetMap contributors),\n")
    f.write("// in the game's world metres (tools/lidar/osmfeat.py; do not edit). roads: [kind (m motorway, l slip road, p main road,\n")
    f.write("// s street), width (m), flags (1 one-way, 2 bridge), x0, y0, x1, y1, ...]; blds: [walls' height (m), x0, y0, ...].\n")
    f.write("export const OSM = " + json.dumps(dict(roads=roads, blds=blds), separators=(',', ':')) + ";\n")
print(o.id, 'roads', len(roads), 'buildings', len(blds))
