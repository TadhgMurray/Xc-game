# mk.py id : write/replace the course's entry in xcCourses2.js from tr/<id>.en.json + tr/<id>.meta.json, then its fit
import json,sys,re,math,subprocess,numpy as np
S='/tmp/harrier-work/'; R='/home/user/Xc-game/'; id=sys.argv[1]
T=json.load(open(S+f'tr/{id}.en.json')); m=json.load(open(S+f'tr/{id}.meta.json'))
X,Y,s=map(np.array,(T['X'],T['Y'],T['s'])); tot=T['T']; k=T['race']/(tot-T['s0']); lap=m.get('lap') or (round(tot*k) if T['s0'] else T['race'])
off=lap-T['race']  # the joiner, whole metres
conv=lambda a: 0 if a==0 else (lap if a>=tot else round(a*k)) if T['s0']==0 else (round(a/T['s0']*off) if a<=T['s0'] else off+round((a-T['s0'])*k))
side=max(X.max()-X.min(),Y.max()-Y.min())/96; cx,cy=(X.max()+X.min())/2,(Y.max()+Y.min())/2
mx=lambda x:(x-cx)/side+50; my=lambda y:-(y-cy)/side+50
# points: every ~22 m, closer in bends
n=len(X); g=np.gradient; a,b=g(X),g(Y); K=np.abs(a*g(b)-b*g(a))/(a*a+b*b)**1.5
pts=[0]; 
while True:
    i=pts[-1]; j=i+1
    while j<n and s[j]-s[i]<np.clip(0.45/max(K[i:j+1].max(),1e-4),9,24): j+=1
    if j>=n-5: break
    pts.append(j)
P=[[round(mx(X[i]),1 if side<5 else 2),round(my(Y[i]),1 if side<5 else 2)] for i in pts]; P.append(P[0])
f=lambda v:('%g'%v)
wrap=lambda L,ind,w=128: _w(L,ind,w)
def _w(L,ind,w):
    out=[];c=''
    for t in L:
        if len(c)+len(t)+2>w-ind: out.append(c+',');c=t
        else: c=c+(', ' if c else '')+t
    out.append(c); return ('\n'+' '*ind).join(out)
sec=[]
for q,(at,nm) in enumerate(T['sec']):
    e=T['sec'][q+1][0] if q+1<len(T['sec']) else tot
    N,te,w=nm.split('|'); sec.append(f"[{conv(at)}, {conv(e)}, {json.dumps(N,ensure_ascii=False) if chr(39) in N else chr(39)+N+chr(39)}, '{te}', {w}]")
file=R+'js/data/xcCourses2.js'; t=open(file).read()
old=re.search(rf"  \{{\n    id: '{id}'.*?\n  \}},\n",t,re.S)
el=[[d,m['z']] for d in list(range(0,lap,20))+[lap]]
if old:
    e=re.search(r'elev: (\[\[.*?\]\]),\n',old[0],re.S); E0=json.loads(e[1])
    if E0[-1][0]==lap: el=E0
E=',\n      '.join(', '.join(f'[{d}, {float(z):.1f}]' for d,z in el[i:i+10]) for i in range(0,len(el),10))
q=lambda v:"'"+v.replace("'","\\'")+"'"
c=f"""  {{
    id: '{id}', exact: true, name: {q(m['name'])}, place: {q(m['place'])}, country: '{m['country']}', region: '{m['region']}',{' funnel: %d,'%m['funnel'] if m.get('funnel') else ''}
    blurb: {q(m['blurb'])},
    meets: {q(m['meets'])},
"""+''.join(f'    // {l}\n' for l in m['note'])+f"""    lap: {lap}, dist: {m['dist']}, rough: {m['rough']}, mud: {m['mud']}, temp: {m['temp']}, weather: '{m['weather']}',
    elev: [{E}],
    s: [{(','+chr(10)+'      ').join(sec)}],
    features: [{', '.join(m.get('features',[]))}],
    landmarks: [{', '.join(m.get('landmarks',[]))}],
    map: [{_w([f'[{f(x)}, {f(y)}]' for x,y in P],6,128)}],
    source: {{ map: {q(m['src'])}, elev: '{m['elev']}' }},
    theme: {m['theme']},
  }},
"""
t=t.replace(old[0],c) if old else t[:t.rindex('];')]+c+t[t.rindex('];'):]
open(file,'w').write(t)
pl=json.loads(subprocess.run(['node',R+'tools/lidar/plan.mjs','placed',id],capture_output=True,text=True,check=True).stdout)[id]['placed']
# world -> EN : wx=mx*k+ox ; E=(mx-50)*side+cx
sc=side/pl['k']; A=[[sc,0,cx-50*side-pl['ox']*sc],[0,sc,cy+50*side-pl['oy']*sc]]
json.dump(dict(id=id,lat=m['lat'],lon=m['lon'],A=A,mean=0,scale=sc,src=m['fitsrc'],**({'clear':m['clear']} if m.get('clear') else {})),open(R+f'tools/lidar/fits/{id}.json','w'))
line=json.loads(subprocess.run(['node',R+'tools/lidar/plan.mjs','line',id],capture_output=True,text=True,check=True).stdout)
W=np.c_[line['X'],line['Y'],np.ones(len(line['X']))]@np.array(A).T
from scipy.spatial import cKDTree
d=cKDTree(np.c_[X,Y]).query(W)[0]; a=np.array(W); 
print(id,'lap',lap,'joiner',off,'scale %.4f'%sc,'points',len(P),'side %.0f m'%(side*96),'game line from the trace: mean %.2f max %.2f m'%(d.mean(),d.max()))
if d.max()>4: j=int(d.argmax()); print('  worst at lap m',round(j*lap/len(d)))
