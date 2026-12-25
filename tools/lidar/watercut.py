"""Cuts the open water (js/data/osm) back from the course at its widest: a pond clear of the course's middle was still under
the ends of a wide start. Writes only the courses it changes; again changes nothing.

    node tools/lidar/wide.mjs [course ...] > wide.json;  python3 tools/lidar/watercut.py wide.json;  node tools/lidar/pack.mjs [course ...]
"""
import json, os, sys
import numpy as np, shapely
R0 = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../js/data/osm')
W = json.load(open(sys.argv[1]))
for i,L in sorted(W.items()):
    f = os.path.join(R0,f'{i}.js');h,o=open(f).read().split('export const OSM = ');o=json.loads(o.rstrip().rstrip(';'))
    a=np.unique(np.array(L),axis=0);wide = lambda m: shapely.union_all(shapely.buffer(shapely.points(a[:, :2]), a[:, 2] + m)); way = wide(1.6); near = wide(1); shapely.prepare(near);new=[];ch=[]
    for j,w in enumerate(o['water']):
        k=1;rs=[]
        for _ in range(w[0]): n=w[k];rs.append(np.array(w[k+1:k+1+2*n]).reshape(-1,2));k+=1+2*n
        g=shapely.Polygon(rs[0],rs[1:])
        if not near.intersects(g): new.append(w);continue
        if not g.is_valid:g=g.buffer(0)
        u=g.difference(way).buffer(-.4).buffer(.4).simplify(.4);keep=0
        for q in getattr(u,'geoms',[u]):
            if q.is_empty or q.area<40:continue
            R=[q.exterior]+[r for r in q.interiors if shapely.Polygon(r).area>25];e=[len(R)]
            for r in R: c=np.array(r.coords)[:-1].round(1);e+=[len(c)]+[float(v) for v in c.ravel()]
            new.append(e);keep+=q.area
        ch.append(f'{j}: {g.area:.0f} -> {keep:.0f} m2')
    if ch:
        print(i,' | '.join(ch));o['water']=new
        open(f,'w').write(h+'export const OSM = '+json.dumps(o,separators=(',',':'))+';\n')
