"""The real bridges around each course, from Overture Maps (its roads, railways and water are OpenStreetMap's, ODbL), and what the
game draws of them: the footbridges, the paths on from them, and the creeks they cross (kinds f and t, and water, in js/data/osm).
  node tools/bridges.mjs --ways WORK/ways.json         each course's line and how wide it is
  python3 tools/lidar/bridgemap.py fetch WORK          what the map has within 500 m of each (a while: read from the release's files)
  python3 tools/lidar/bridgemap.py list WORK           -> tools/lidar/bridges.json, every bridge there: tools/bridges.mjs holds the game to it
  python3 tools/lidar/bridgemap.py add WORK [id ...]   -> what draw leaves out though an aerial photo shows it (ADD below), into js/data/osm as it is
  python3 tools/lidar/bridgemap.py draw WORK [id ...]  -> js/data/osm/<id>.js; then node tools/lidar/pack.mjs <id ...>
Needs numpy, shapely and pyarrow."""
import json,math,pickle,re,os,sys,time,collections
import numpy as np, shapely
from shapely import wkb, STRtree
from shapely.geometry import LineString,Point,Polygon
from shapely.ops import substring,unary_union
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','') ; F=R+'tools/lidar/fits/'; REAL=R+'tools/lidar/bridges.json'
S=os.path.join(sys.argv[2],'') if len(sys.argv)>2 else sys.exit(__doc__)
def proj(f,merc):
    lat0,lon0=f['lat'],f['lon']; KX=111320*math.cos(math.radians(lat0)); M=np.linalg.inv(np.vstack([np.array(f['A'],float),[0,0,1]])); m0=math.log(math.tan(math.pi/4+math.radians(lat0)/2))
    def w(a):
        a=np.asarray(a); e=(a[:,0]-lon0)*KX
        n=(np.log(np.tan(np.pi/4+np.radians(a[:,1])/2))-m0)*6378137*math.cos(math.radians(lat0)) if merc else (a[:,1]-lat0)*110540
        return np.c_[M[0,0]*e+M[0,1]*n+M[0,2],M[1,0]*e+M[1,1]*n+M[1,2]]
    return w
ran=lambda e: shapely.union_all([LineString(q[0]) for q in e['runs']]) # (all the ways its races go)
def fetch():
    import concurrent.futures as cf, pyarrow.fs as pf, pyarrow.parquet as pq, pyarrow.compute as pc
    fs=pf.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY') or None)
    R='overturemaps-us-west-2/release/2026-12-16.0/'
    E=json.load(open(S+'ways.json'))
    def ll(f,x,y):
        A=f['A']; e=A[0][0]*x+A[0][1]*y+A[0][2]; n=A[1][0]*x+A[1][1]*y+A[1][2]; return f['lat']+n/110540, f['lon']+e/(111320*math.cos(math.radians(f['lat'])))
    B={}
    for c,q in E.items():
        if not os.path.exists(F+c+'.json'): continue
        f=json.load(open(F+c+'.json')); b=q['box']; m=500; L=[ll(f,x,y) for x in(b[0]-m,b[2]+m) for y in(b[1]-m,b[3]+m)]
        B[c]=(min(p[1] for p in L),min(p[0] for p in L),max(p[1] for p in L),max(p[0] for p in L))
    def foot(p):
        for k in range(4):
            try:
                md=pq.read_metadata(p,filesystem=fs); break
            except Exception as e: err=e; time.sleep(3)
        else: raise err
        ix={md.schema.column(i).path:i for i in range(md.num_columns)}; o=[]
        for g in range(md.num_row_groups):
            rg=md.row_group(g); s={k:rg.column(ix['bbox.'+k]).statistics for k in('xmin','ymin','xmax','ymax')}
            o.append((s['xmin'].min,s['ymin'].min,s['xmax'].max,s['ymax'].max))
        return p,o
    def theme(t,cols,out):
        if os.path.exists(S+out): return
        P=[i.path for i in fs.get_file_info(pf.FileSelector(R+t)) if i.size]; print(t,len(P),'files',flush=True)
        with cf.ThreadPoolExecutor(8) as ex: M=list(ex.map(foot,P))
        J={}
        for p,o in M:
            for g,b in enumerate(o):
                C=[c for c,q in B.items() if b[0]<=q[2] and b[2]>=q[0] and b[1]<=q[3] and b[3]>=q[1]]
                if C: J.setdefault(p,[]).append((g,C))
        print(t,'row groups',sum(len(v) for v in J.values()),flush=True); res={c:[] for c in B}
        def rd(a):
            p,g,C=a
            for k in range(4):
                try: T=pq.ParquetFile(p,filesystem=fs).read_row_group(g,columns=cols+['bbox']); break
                except Exception as e: err=e; time.sleep(3)
            else: raise err
            o=[]; b=T['bbox'].combine_chunks()
            for c in C:
                q=B[c]; m=pc.and_(pc.and_(pc.less_equal(b.field('xmin'),q[2]),pc.greater_equal(b.field('xmax'),q[0])),pc.and_(pc.less_equal(b.field('ymin'),q[3]),pc.greater_equal(b.field('ymax'),q[1])))
                o.append((c,T.filter(m).drop_columns(['bbox']).to_pylist()))
            return o
        A=[(p,g,C) for p,v in J.items() for g,C in v]; n=0
        with cf.ThreadPoolExecutor(4) as ex:
            for o in ex.map(rd,A):
                for c,L in o: res[c]+=L
                n+=1
                if n%40==0: print(t,n,len(A),flush=True)
        pickle.dump(res,open(S+out,'wb')); print(t,'kept',sum(map(len,res.values())),flush=True)
    theme('theme=transportation/type=segment',['id','geometry','subtype','class','subclass','names','road_flags','rail_flags','level_rules','width_rules','road_surface','sources'],'seg.pkl')
    theme('theme=base/type=water',['id','geometry','subtype','class','names','is_intermittent'],'water.pkl')
    theme('theme=base/type=infrastructure',['id','geometry','subtype','class','names','height'],'infra.pkl')
def listed():
    seg,wat,inf=[pickle.load(open(S+k+'.pkl','rb')) for k in ('seg','water','infra')]; E=json.load(open(S+'ways.json'))
    W={'motorway':12,'trunk':10,'primary':9,'secondary':8.5,'tertiary':8,'residential':7,'unclassified':6.5,'living_street':6,'service':4.5,'track':3.5,'pedestrian':4,'cycleway':3,'footway':2.4,'path':2,'steps':2.4,'bridleway':2.6}
    out={}; stat=[]
    for c,L in seg.items():
        f=json.load(open(f'{R}tools/lidar/fits/{c}.json'))
        osm=json.loads(open(f'{R}js/data/osm/{c}.js').read().split('export const OSM = ')[1].rstrip().rstrip(';'))
        G=[wkb.loads(bytes(w['geometry'])) for w in L]; best=None
        V=np.array([p for r in osm['roads'] for p in zip(r[3::2],r[4::2])] or [[0,0]]); 
        if len(V)>400: V=V[::len(V)//400]
        tr=lambda w,g: shapely.transform(g,w)
        box=E[c]['box']; V=[p for p in V if box[0]-400<p[0]<box[2]+400 and box[1]-400<p[1]<box[3]+400]
        for merc in ((False,) if 'ways' in f else (False,True)):
            w=proj(f,merc); g=[tr(w,x) for x in G]; T=STRtree(g); d=[T.query_nearest(Point(p),return_distance=True)[1][0] for p in V] if V else [9]
            q=float(np.median(d)) if len(d) else 9
            if best is None or q<best[0]-.05: best=(q,merc,g)
        q,merc,g=best; stat.append((round(q,2),c,merc)); w=proj(f,merc)
        line=STRtree([ran(E[c])]); course=ran(E[c])
        ends=collections.defaultdict(list)
        for i,x in enumerate(g):
            if x.geom_type!='LineString': continue
            for p in (x.coords[0],x.coords[-1]): ends[(round(p[0]),round(p[1]))].append(i)
        WT=[tr(w,wkb.loads(bytes(k['geometry']))) for k in wat[c]]; WS=STRtree(WT) if WT else None
        IP=[(k,tr(w,wkb.loads(bytes(k['geometry'])))) for k in inf[c] if k['subtype']=='bridge']
        def lev(k,t):
            for r in k['level_rules'] or []:
                b=r['between'] or [0,1]
                if b[0]<=t<=b[1]: return r['value']
            return 0
        T=STRtree(g); B=[]
        def walk(i,x,p,e,want=45):
            # the way on from a bridge's end: along its own line, then whichever goes on straightest from there
            q=Point(p); s=x.project(q); y=substring(x,s,x.length) if e else substring(x,s,0); o=[tuple(p)]; seen={i}
            while True:
                if y.geom_type=='LineString':
                    for a in list(y.coords)[1:]: o.append(a)
                l=LineString(o).length if len(o)>1 else 0
                if l>=want: break
                a=o[-1]; b=o[-2] if len(o)>1 else None
                if b is None:
                    z=x.interpolate(max(0,s-3) if e else min(x.length,s+3)); b=(z.x,z.y)
                best=None
                for j in ends[(round(a[0]),round(a[1]))]:
                    if j in seen or L[j]['subtype']=='water': continue
                    r=g[j]; r=r if math.dist(r.coords[0],a)<=math.dist(r.coords[-1],a) else LineString(list(r.coords)[::-1]); w=r.interpolate(3); u=(a[0]-b[0],a[1]-b[1]); v=(w.x-a[0],w.y-a[1]); cs=(u[0]*v[0]+u[1]*v[1])/((math.hypot(*u)*math.hypot(*v)) or 1)
                    if best is None or cs>best[0]: best=(cs,j,r)
                if best is None or best[0]<-.3: break
                seen.add(best[1]); y=best[2]
            if len(o)<2: return []
            return [[round(a,1),round(b,1)] for a,b in substring(LineString(o),0,want).coords]
        for i,(k,x) in enumerate(zip(L,g)):
            if x.geom_type!='LineString': continue
            fl=(k['road_flags'] if k['subtype']=='road' else k['rail_flags']) or []
            for r in fl:
                if 'is_bridge' not in (r['values'] or []): continue
                a,b=r['between'] or [0,1]; y=substring(x,a,b,normalized=True)
                if y.geom_type!='LineString' or y.length<1.5: continue
                d=y.distance(course)
                if d>500: continue
                t=(a+b)/2; lv=lev(k,t) or 1; over=set()
                for j in T.query(y):
                    j=int(j)
                    if j==i or L[j]['subtype']=='water': continue
                    p=y.intersection(g[j])
                    if p.is_empty: continue
                    p=p if p.geom_type=='Point' else p.representative_point()
                    if min(Point(y.coords[0]).distance(p),Point(y.coords[-1]).distance(p))<0.6: continue
                    lj=lev(L[j],g[j].project(p,normalized=True))
                    if lj<lv: over.add(('rail:' if L[j]['subtype']=='rail' else 'road:')+str(L[j]['class']))
                if WS is not None:
                    for j in WS.query(y):
                        if WT[int(j)].intersects(y) and wat[c][int(j)]['class'] not in ('swimming_pool',): over.add('water:'+wat[c][int(j)]['class'])
                on=[]
                for e,(fr,p) in enumerate(((a,y.coords[0]),(b,y.coords[-1]))):
                    on.append(bool((fr>0.002 if e==0 else fr<0.998) or len(ends[(round(p[0]),round(p[1]))])>1))
                wd=(k['width_rules'] or [{}])[0].get('value') if k['width_rules'] else None
                for ik,ip in IP:
                    if ip.geom_type=='Polygon' and ip.contains(y.interpolate(.5,normalized=True)):
                        per=y.interpolate(.5,normalized=True); q2=y.interpolate(min(y.length,y.length/2+.5)); dx,dy=q2.x-per.x,q2.y-per.y; n=math.hypot(dx,dy) or 1
                        cut=LineString([(per.x-dy/n*40,per.y+dx/n*40),(per.x+dy/n*40,per.y-dx/n*40)]).intersection(ip)
                        if not cut.is_empty: wd=round(cut.length,1)
                src=[s['record_id'] for s in k['sources'] or [] if (s['between'] or [0,1])[0]<=t<=(s['between'] or [0,1])[1]]
                # the way on at each end, 30 m of it, for its approaches
                B.append(dict(sub=k['subtype'],cls=k['class'],surf=next((q['value'] for q in k['road_surface'] or [] if (q['between'] or [0,1])[0]<=t<=(q['between'] or [0,1])[1]),None),name=(k['names'] or {}).get('primary'),lvl=lv,len=round(y.length,1),wd=wd,w=wd or W.get(k['class'],4),d=round(d,1),over=sorted(over),on=on,id=(src or ['?'])[0].split('@')[0],pts=[[round(p[0],1),round(p[1],1)] for p in y.coords],app=[walk(i,x,y.coords[-e],e) for e in (0,1)]))
        out[c]=B
    json.dump({s[1]:s[2] for s in stat},open(S+'merc.json','w')); json.dump(out,open(REAL,'w'),separators=(',',':'))
    stat.sort(reverse=True); print('worst fits',stat[:14]); print('merc',sum(s[2] for s in stat)); A=[b for v in out.values() for b in v]
    print(len(A),'bridges within 500 m; nothing under',sum(not b['over'] for b in A),'loose end',sum(not all(b['on']) for b in A),'width known',sum(b['wd'] is not None for b in A)); print(collections.Counter(b['cls'] for b in A).most_common()); print('within 100 m',sum(b['d']<100 for b in A))
def draw():
    wat=pickle.load(open(S+'water.pkl','rb')); dry={c:{x['id'] for x in L if x['is_intermittent']} for c,L in wat.items()}
    real=json.load(open(REAL)); W0=json.load(open(S+'ways.json')); only=sys.argv[3:]
    FOOT={'footway','path','cycleway','pedestrian','steps','bridleway','service','track'}
    WIDE={'river':6,'canal':5,'stream':2.2,'ditch':1.4,'drain':1.4}
    trace=json.load(open(R+'tools/lidar/watertrace.json')) # (water as an aerial photograph has it, where the map's is wrong: add and dry, rings in the game's meters)
    mercs=json.load(open(S+'merc.json')); r1=lambda P:[round(float(c),1) for p in P for c in p]; tot=[0,0,0]; left={}; WF=R+'js/data/startWater.js'; starts=json.loads(open(WF).read().split('START_WATER = ')[1].rstrip().rstrip(';')) if only and os.path.exists(WF) else {}
    # a bridge the map ends short of its banks (the land as measured goes up past its ends): so many meters longer at each end
    # (Van Cortlandt's old railway bridge: over the parkway, and over the course beside it)
    LONGER={'w105354674':(13,10)}
    # only the course joins these to anything, and drawn they are nothing: planks in open grass with no creek to see (Detweiller), or not to be seen (Reno)
    BARE={'w857426121','w857426122','w1104817040'}
    for c,BB in real.items():
        if only and c not in only: continue
        p=f'{R}js/data/osm/{c}.js'; head,o=open(p).read().split('export const OSM = '); o=json.loads(o.rstrip().rstrip(';'))
        if any(r[0]=='f' for r in o['roads']): sys.exit(f'{c}: has them already: start from the file without them')
        f=json.load(open(f'{R}tools/lidar/fits/{c}.json')); w=proj(f,mercs[c]); have=[]; new=[]; ribs=[]
        course=ran(W0[c]); runs=[(q[0],q[1],(q+[0])[2]) for q in W0[c]['runs']]; own=set()
        asph=unary_union([LineString(list(zip(r[3::2],r[4::2]))).buffer(r[1]/2+1.3) for r in o['roads'] if len(r)>=7 and LineString(list(zip(r[3::2],r[4::2]))).distance(course)<700] or [Point(0,0).buffer(.01)])
        for b in BB:
            for i,m in enumerate(LONGER.get(b['id'],())):
                P=b['pts'][::-1] if i else b['pts']; (ax,ay),(bx,by)=P[0],next(q for q in P if math.dist(q,P[0])>1); d=math.dist((ax,ay),(bx,by))
                e=[ax+(ax-bx)*m/d,ay+(ay-by)*m/d]; b['pts']=b['pts']+[e] if i else [e]+b['pts']; q=LineString(b['app'][i]); s=q.project(Point(e)); b['app'][i]=[e]+[k for k in b['app'][i] if q.project(Point(k))>s+1]
        for b in BB:
            q=[]
            for a in b['pts']:
                if not q or math.dist(a,q[-1])>.5: q.append(a)
            if len(q)>1 and math.dist(q[-1],b['pts'][-1])>1e-6: q[-1]=b['pts'][-1]
            b['pts']=q if len(q)>1 else b['pts']
        # (where the course runs over a footbridge as the game has it, clearRoads, its water goes on under the planks)
        def under(y):
            z=substring(y,min(1.5,y.length/4),y.length-min(1.5,y.length/4)).buffer(20,cap_style='flat'); l=0; mine=[]; off=[]; a=np.subtract(y.coords[-1],y.coords[0]); a=a/(math.hypot(*a) or 1)
            big=set()
            for q,h,D in runs:
                t=LineString(q).intersection(z)
                if t.is_empty: continue
                if h>6.1:
                    if t.distance(y)<8 and not D: return None
                    if t.distance(y)<h: big.add(D)
                    continue
                if t.distance(y)>(h+4.5 if h>4.9 else 7.9): off.append(LineString(q).buffer(h,cap_style='flat')); continue
                u=np.subtract(q[-1],q[0])
                if abs(u@a)>.75*math.hypot(*u): l+=t.length; mine.append(LineString(q).buffer(h+.6))
                else: off.append(LineString(q).buffer(h,cap_style='flat'))
            if l<.4*y.length: return None
            own.update(big); return unary_union(mine).intersection(z).difference(unary_union(off)) # (not where it bends away off the bridge's end)
            # (own: a race whose wide start is on the bridge: water of its own, clear of it)
        decks=[LineString(list(zip(r[3::2],r[4::2]))).buffer(r[1]/2+4.5,cap_style='flat') for r in o['roads'] if len(r)>=7 and r[2]&2]
        lines=[(None,LineString(list(zip(r[3::2],r[4::2])))) for r in o['roads'] if len(r)>=7]+[(b['id'],LineString(b['pts'])) for b in BB if b['over'] and b['d']<=350 and b['sub']=='road' and b['cls'] in FOOT and all(len(q)>1 for q in b['app'])]
        byrun=lambda P: any(LineString(q).distance(Point(p))<h+2.5 for p in P for q,h,D in runs if not D)
        tied=lambda p,b: any(k!=b['id'] and l.distance(Point(p))<3 for k,l in lines)
        for b in BB:
            y=LineString(b['pts'])
            if b['sub']=='road' and b['cls'] in FOOT and b['d']<=350 and b['len']>=3:
                why=None if b['over'] else 'nothing under it on the map'
                # (a path on from each end, or the course, which is the way on where it comes to the bridge itself or to its short path's end)
                if not why and not all(len(q)>1 and (LineString(q).length>5 or LineString(q).intersects(asph)) or tied(p,b) or b['id'] not in BARE and byrun([p]+q[-1:]) for q,p in zip(b['app'],(b['pts'][0],b['pts'][-1]))): why='it leads nowhere on the map'
                if not why and any(k.intersection(y).length>.6*y.length for k in decks): why="a road bridge's own sidewalk"
                if not why and any(y.interpolate(.5,normalized=True).distance(q)<2 for q in have): why='mapped twice'
                if why: left.setdefault(why,[]).append((c,b['len'])); continue
                have.append(y); wd=min(max(b['wd'] or b['w'],1.6),6); wd=min(wd,max(2,b['len']*.8))
                up=4 if any(q.startswith(('road:','rail:')) and q.split(':')[1] not in ('footway','path','cycleway','steps','bridleway','service','track','pedestrian') for q in b['over']) else 0
                new.append(['f',round(wd,1),2|up]+r1(b['pts']))
                hard=8 if b['cls']=='cycleway' or b['surf']=='paved' else 0
                for i,q in enumerate(b['app']):
                    if len(q)<2: continue
                    q=LineString(q); meets=0
                    a=q.intersection(asph)
                    if not a.is_empty: # (up to the street it comes out on)
                        s=min(q.project(Point(c)) for h in getattr(a,'geoms',[a]) for c in h.coords)
                        if s<42: q=substring(q,0,max(1.2,s+.8)); meets=4
                    if q.length>.5: new.append(['t',round(min(wd,3)*(.8 if not hard else 1),1),hard|meets]+r1(q.simplify(.15).coords))
        holes=[z for z in map(under,have) if z is not None]
        way=unary_union([LineString(q).buffer(h) for q,h,D in runs if D not in own])
        if holes: way=way.difference(unary_union(holes)); asph=asph.difference(unary_union(holes))
        # the creeks: those that any bridge drawn here crosses, 320 m of each either way, on past where the map cuts it in two
        near=[LineString(b['pts']) for b in BB if b['d']<=350 and (b['sub']=='rail' or b['cls'] not in FOOT)]+have
        lakes=[]
        for k in o.get('water',[]):
            n=k[1]; q=k[2:2+2*n]; lakes.append(Polygon(list(zip(q[::2],q[1::2]))).buffer(0))
        G=[(k,shapely.transform(wkb.loads(bytes(k['geometry'])),w)) for k in wat[c]]
        lakes+=[g.buffer(0) for k,g in G if 'Polygon' in g.geom_type and k['class']!='swimming_pool' and g.distance(course)<700]; lake=unary_union(lakes) if lakes else None
        run=[(k,g) for k,g in G if g.geom_type=='LineString' and k['class'] in WIDE]; at=collections.defaultdict(list); beds=[]
        for j,(k,g) in enumerate(run):
            for m in (g.coords[0],g.coords[-1]): at[(round(m[0]),round(m[1]))].append(j)
        def on(j,s,e,want=320):
            # the creek on from s along run[j] (e: to its end, else its start), then the straightest that goes on from there
            g=run[j][1]; y=substring(g,s,g.length) if e else substring(g,s,0); o=list(y.coords) if y.geom_type=='LineString' else []; seen={j}
            while len(o)>1 and LineString(o).length<want:
                p,b=o[-1],o[-2]; best=None
                for i in at[(round(p[0]),round(p[1]))]:
                    if i in seen: continue
                    r=list(run[i][1].coords); r=r if math.dist(r[0],p)<=math.dist(r[-1],p) else r[::-1]; u=np.subtract(p,b); v=np.subtract(r[1],r[0]); cs=(u@v)/((math.hypot(*u)*math.hypot(*v)) or 1)
                    if best is None or cs>best[0]: best=(cs,i,r)
                if best is None or best[0]<0: break
                seen.add(best[1]); o+=best[2][1:]
            return list(substring(LineString(o),0,want).coords) if len(o)>1 else []
        def smooth(P,n=2):
            for _ in range(n): P=[P[0]]+[tuple(np.add(np.multiply(a,1-f),np.multiply(b,f))) for a,b in zip(P,P[1:]) for f in (.25,.75)]+[P[-1]]
            return LineString(P)
        drawn=[]
        for j,(k,g) in enumerate(run):
            for y in near:
                if not g.intersects(y): continue
                isdry=k['id'] in dry.get(c,())
                if isdry and not any(g.intersects(z) for z in have): continue # (one dry part of the year: only where a footbridge goes over it)
                mp=g.intersection(y).representative_point()
                if any(q.distance(mp)<1.5 for q in drawn): continue # (run on to from another bridge)
                t=g.project(mp); a,b=on(j,t,False),on(j,t,True); q=a[::-1]+(b[1:] if a else b)
                if len(q)<2: continue
                q=smooth(list(LineString(q).simplify(.8).coords)); drawn.append(q); h=min(WIDE[k['class']],max(1,y.length*.55))/2
                if isdry: beds.append((q,h*2)); continue
                # (as wide all along, but for its last 25 m each end)
                n=max(2,int(q.length/5)); D=[q.interpolate(i/n,normalized=True).buffer(h*min(1,max(.3,min(i,n-i)*q.length/n/25)),quad_segs=3) for i in range(n+1)]
                R3=[shapely.convex_hull(unary_union(z)) for z in zip(D,D[1:]) if min(z[0].area,z[1].area)<.98*math.pi*h*h]
                ribs.append(unary_union(R3+[substring(q,min(25,q.length/2),max(q.length-25,q.length/2)).buffer(h,quad_segs=3)]))
        # open water right up to a footbridge over it (kept clear of the course by a few meters before there was one)
        patch=[g.intersection(y.buffer(16,cap_style='flat').intersection(y.buffer(16))) for k,g in G if 'Polygon' in g.geom_type and k['id'] not in dry.get(c,()) and k['class']!='swimming_pool' for y in have if g.intersects(y)]
        for k,g in G: # (a seasonal one: its bed, as long as it is and most of its width)
            if 'Polygon' in g.geom_type and k['id'] in dry.get(c,()) and any(g.intersects(y) for y in have):
                m=list(shapely.minimum_rotated_rectangle(g).exterior.coords); m=m if math.dist(m[0],m[1])<math.dist(m[1],m[2]) else m[1:4]+m[1:2]; e=[tuple(np.add(m[i],m[i+1])/2) for i in (0,2)] if len(m)>3 else []
                if e and math.dist(*e)>4: u=np.subtract(e[1],e[0])/math.dist(*e)*max(0,20-math.dist(*e)/2); beds.append((LineString([e[0]-u,e[1]+u]),min(4,g.area/math.dist(*e))))
        mine=trace.get(c,{}); ring=lambda P: Polygon(smooth([*P,P[0],P[1]],2).coords[2:-2]).buffer(0)
        patch+=[ring(q) for q in mine.get('add',[])]
        if patch:
            patch=unary_union(patch).buffer(1.5).buffer(-1.5).difference(way).difference(asph); W2=[]; bits=[h for h in getattr(patch,'geoms',[patch]) if h.geom_type=='Polygon' and h.area>3]; into=[]; safe=way.buffer(-1)
            for k in o.get('water',[]):
                R2=[];i=1
                for _ in range(k[0]): n=k[i]; q=k[i+1:i+1+2*n]; R2.append(list(zip(q[::2],q[1::2]))); i+=1+2*n
                g=Polygon(R2[0],R2[1:]).buffer(0)
                if any(h.distance(g)<4 for h in bits): into.append((k,g))
                else: W2.append(k)
            # (the lakes and rivers it touches and it, one sheet)
            used=[h for h in bits if any(h.distance(g)<4 for _,g in into)]
            left2=patch.difference(unary_union(used).buffer(.1)) if used else patch
            u=unary_union([g.buffer(.6) for _,g in into]+[h.buffer(.6) for h in used]).buffer(-.6)
            if mine.get('dry'): u=u.difference(unary_union([ring(q) for q in mine['dry']]))
            u=u.simplify(.2)
            if u.intersects(safe) and not any(g.intersects(safe) for _,g in into): u=u.difference(way)
            for g in getattr(u,'geoms',[u]):
                if g.geom_type!='Polygon' or g.area<8: continue
                rs=[g.exterior]+[r for r in g.interiors if Polygon(r).area>4]; W2.append([len(rs)]+[v for r in rs for v in [len(r.coords)-1]+r1(list(r.coords)[:-1])]); tot[1]+=1
            # and where none of it was drawn: 60 m of it each way
            if not left2.is_empty and left2.area>8:
                more=unary_union([g.intersection(y.buffer(60)) for k,g in G if 'Polygon' in g.geom_type and k['class']!='swimming_pool' for y in have if g.intersects(y) and g.intersection(y.buffer(16)).intersects(left2)]).difference(way).difference(asph)
                if W2: more=more.difference(unary_union([Polygon(list(zip(k[2:2+2*k[1]:2],k[3:3+2*k[1]:2]))).buffer(.3) for k in W2]))
                more=more.buffer(-.4).buffer(.4,quad_segs=1).simplify(.3)
                for g in getattr(more,'geoms',[more]):
                    if g.geom_type!='Polygon' or g.area<8: continue
                    rs=[g.exterior]+[r for r in g.interiors if Polygon(r).area>25]; W2.append([len(rs)]+[v for r in rs for v in [len(r.coords)-1]+r1(list(r.coords)[:-1])]); tot[1]+=1
            if W2: o['water']=W2
            else: o.pop('water',None)
            lakes=[Polygon(list(zip(k[2:2+2*k[1]:2],k[3:3+2*k[1]:2]))).buffer(0) for k in W2]+[g.buffer(0) for k,g in G if 'Polygon' in g.geom_type and k['class']!='swimming_pool' and g.distance(course)<700]; lake=unary_union(lakes) if lakes else None
        if ribs:
            u=unary_union(ribs).difference(way).difference(asph)
            if lake is not None: u=u.difference(lake.buffer(-1)) # (a little way into the lake it comes to: no bank between them)
            u=u.buffer(-.25).buffer(.25,quad_segs=1).simplify(.25); add=[]
            for g in getattr(u,'geoms',[u]):
                if g.is_empty or g.geom_type!='Polygon' or g.area<8 or g.distance(course)>400 or lake is not None and g.intersection(lake.buffer(1.5)).area>.6*g.area: continue
                rg=[g.exterior]+[r for r in g.interiors if Polygon(r).area>25]; e=[len(rg)]
                for r in rg: q=list(r.coords)[:-1]; e+=[len(q)]+r1(q)
                add.append(e)
            if add: o['water']=o.get('water',[])+add; tot[1]+=len(add); tot[2]+=sum(e[1] for e in add)
        for D in sorted(own):
            wide=unary_union([LineString(q).buffer(h) for q,h,e in runs if e==D]); W3=[]
            for k in o.get('water',[]):
                R2=[];i=1
                for _ in range(k[0]): n=k[i]; q=k[i+1:i+1+2*n]; R2.append(list(zip(q[::2],q[1::2]))); i+=1+2*n
                g=Polygon(R2[0],R2[1:]).buffer(0)
                if not g.intersects(wide): W3.append(k); continue
                g=g.difference(wide.buffer(.5)).simplify(.3)
                for g in getattr(g,'geoms',[g]):
                    if g.geom_type!='Polygon' or g.area<30: continue
                    rs=[g.exterior]+[r for r in g.interiors if Polygon(r).area>25]; W3.append([len(rs)]+[v for r in rs for v in [len(r.coords)-1]+r1(list(r.coords)[:-1])])
            if W3!=o.get('water',[]): starts.setdefault(c,{})[D]=W3
        new+=[['b',round(h,1),0]+r1(q.simplify(.25).coords) for q,h in beds]
        if not new and not ribs and not patch: continue
        o['roads']+=new; tot[0]+=sum(r[0]=='f' for r in new)
        if new and 'Roads of kind f' not in head: head=head.rstrip('\n')+"\n// Roads of kind f: a footbridge, or a path's or a drive's (flags 4: over a road or a railway), and t: the path on from one (flags 8: paved, 4: as far as a street); b: a creek's bed with no water in it most of the year; they and the creeks under the bridges: tools/lidar/bridgemap.py.\n"
        open(p,'w').write(head+'export const OSM = '+json.dumps(o,separators=(',',':'))+';\n')
    open(WF,'w').write("// The open water at a course whose start, in a race of these meters, is so wide it is over the river by a footbridge: kept clear of it there\n// (else js/data/osm's). Written by tools/lidar/bridgemap.py.\n/** @type {Record<string, Record<string, number[][]>>} */\nexport const START_WATER = "+json.dumps(starts,separators=(',',':'))+';\n')
    print('footbridges',tot[0],'creeks',tot[1],'points',tot[2]); print({k:len(v) for k,v in left.items()})
# What the rules of draw leave out, each seen on an aerial photograph (Esri World Imagery): a footbridge by its id, the way on from a bridge that is
# drawn ('on': its own ends' paths), a piece of a way by its id from one place to another, as what, a creek's bed, a second track.
ADD={
    'casper':{'f':['w1083871451']}, # planks over the neck between two ponds
    'saxton':{'f':['w1333612998'],'way':[(['t',2.2,4],(664,-69),(741,-93))]}, # over Orphanage Stream, from the gravel path to the car park
    'reno':{'f':['w1104817040']}, # over Highland Ditch, where the path meets the track
    'detweiller':{'f':['w857426122'],'bed':[((370,-215),(470,-272))]}, # (the other one, 16 m east, is under a stretch of the course too wide for it)
    'blueriver':{'on':['w902042711'],'foot':[(3,(55,-462))]}, # (a truss bridge for walkers and bicycles, drawn as a street's)
    'timpanogos':{'on':['w1034204750','w1067477768','w1067450147','w870442712'],'foot':[(3,(529,-503)),(3,(500,-592)),(3,(27,5.5)),(3,(38,49))], # (planks, for golf carts)
        'way':[(['t',2.5,8],(600,-514),(582,-478))]},
    'vcp':{'foot':[(9.6,(769,-835),32)]}, # the Putnam line's old bridge over the parkway, as wide as its two tracks, green girders either side
    'monu':{'rail':['Colorado Springs Siding']},
}
def add():
    seg,wat=[pickle.load(open(S+k+'.pkl','rb')) for k in ('seg','water')]; real=json.load(open(REAL)); mercs=json.load(open(S+'merc.json')); r1=lambda P:[round(float(c),1) for p in P for c in p]
    def piece(G,a,b): # of the way that goes by both, from the one to the other
        g=min(G,key=lambda g:g.distance(Point(a))+g.distance(Point(b))); u,v=g.project(Point(a)),g.project(Point(b)); return substring(g,u,v) if u<v else substring(g,v,u)
    for c,q in ADD.items():
        if sys.argv[3:] and c not in sys.argv[3:]: continue
        p=f'{R}js/data/osm/{c}.js'; head,o=open(p).read().split('export const OSM = '); o=json.loads(o.rstrip().rstrip(';')); w=proj(json.load(open(F+c+'.json')),mercs[c]); new=[]
        line=lambda L,ok: [g for k in L if ok(k) for g in [shapely.transform(wkb.loads(bytes(k['geometry'])),w)] if g.geom_type=='LineString']
        G=line(seg[c],lambda k:k['subtype']=='road'); by={b['id']:b for b in real[c]}
        for i in q.get('f',[])+q.get('on',[]):
            b=by[i]; wd=b['w'] if b['cls']!='service' else 2.5
            if i in q.get('f',[]): new.append(['f',round(wd,1),2]+r1(b['pts']))
            for a in b['app']:
                if len(a)>1 and LineString(a).length>.5: new.append(['t',round(wd*.8,1) if i in q.get('f',[]) else wd,8 if i in q.get('on',[]) else 0]+r1(LineString(a).simplify(.15).coords))
        for wd,at,*fl in q.get('foot',[]): # (a bridge there, as a footbridge so wide)
            z=min((z for z in o['roads'] if z[2]&2),key=lambda z:LineString(list(zip(z[3::2],z[4::2]))).distance(Point(at))); z[:3]=['f',wd,z[2]|sum(fl)]
        for k,a,b in q.get('way',[]): new.append(k+r1(piece(G,a,b).simplify(.15).coords))
        for a,b in q.get('bed',[]): new.append(['b',2.2,0]+r1(piece(line(wat[c],lambda k:k['class'] in ('stream','ditch')),a,b).simplify(.3).coords))
        have={json.dumps(z) for z in o['roads']+o.get('rails',[])}
        o['roads']+=[z for z in new if json.dumps(z) not in have]
        for n in q.get('rail',[]):
            for k in seg[c]:
                if (k['names'] or {}).get('primary')!=n: continue
                g=line([k],lambda k:True)[0]; cut=sorted({0,1,*(t for f in k['rail_flags'] or [] if 'is_bridge' in f['values'] for t in f['between'] or [0,1])})
                on=lambda t: any('is_bridge' in f['values'] and (f['between'] or [0,1])[0]<=t<=(f['between'] or [0,1])[1] for f in k['rail_flags'] or [])
                B=[z for z in o['rails'] if len(z)>4]; ys=[v for z in B for v in z[2::2]]
                for a,b in zip(cut,cut[1:]):
                    y=substring(g,a,b,normalized=True).intersection(Point(200,-300).buffer(1500))
                    for y in getattr(y,'geoms',[y]):
                        if y.geom_type=='LineString' and y.length>3: z=[2 if on((a+b)/2) else 0]+r1(y.simplify(.3).coords); o['rails']+=[z] if json.dumps(z) not in have else []
        if new and 'Roads of kind f' not in head: head=head.rstrip('\n')+"\n// Roads of kind f: a footbridge, or a path's or a drive's, (flags 32: with a railroad's girders), and t: the path on from one (flags 8: paved, 4: as far as a street); b: a creek's bed (tools/lidar/bridgemap.py).\n"
        open(p,'w').write(head+'export const OSM = '+json.dumps(o,separators=(',',':'))+';\n'); print(c,len(new))
{'fetch':fetch,'list':listed,'draw':draw,'add':add}[sys.argv[1]]()
