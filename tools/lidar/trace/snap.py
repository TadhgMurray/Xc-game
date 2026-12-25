# snap.py spec.py : a rough trace snapped onto the map's painted line. The spec (python) gives map (file), reg (json), R (px),
#  pts: list of "Name|terrain|width", ("c",(r,g,b),tol) = the paint from here, None = no paint (kept as listed), or [x,y] in px of
#  the overlay (reg png) or, with ov=False, of the map. Writes sp/<id>.json for tr.py (points in map px).
import sys,json,cv2,numpy as np
S='/tmp/harrier-work/'; g={}; exec(open(sys.argv[1]).read(),g)
a=cv2.imread(S+g['map']); r=json.load(open(S+'reg/'+g['reg'])); px=np.array(r['px']); H,W=a.shape[:2]
b=cv2.imread(S+g['ortho'][0]).shape
if g.get('ov',True):
    k=cv2.warpAffine(a,px,(b[1],b[0])).any(2); ys,xs=np.nonzero(k); off=np.array([xs.min(),ys.min()]); Mi=np.linalg.inv(px[:,:2]); f=lambda p:(np.array(p,float)+off-px[:,2])@Mi.T
else: f=lambda p:np.array(p,float)
lab=cv2.cvtColor(a,cv2.COLOR_BGR2LAB).astype(int)
def mask(c,t): 
    l=cv2.cvtColor(np.uint8([[c[::-1]]]),cv2.COLOR_BGR2LAB)[0,0].astype(int); m=np.hypot(lab[...,1]-l[1],lab[...,2]-l[2])<t; m&=abs(lab[...,0]-l[0])<g.get('dl',70); return cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((g.get('close',5),)*2))
P=[];C=[];names=[];cur=None;ms=[]
for q in g['pts']:
    if isinstance(q,str): names.append((len(P),q))
    elif q is None: cur=None
    elif isinstance(q,tuple): ms.append(mask(q[1],q[2])); cur=len(ms)-1
    else: P.append(f(q)); C.append(cur)
P=np.array(P); d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; st=g.get('step',4.0); n=int(d[-1]/st)
# densify, keeping every listed point's index
u=np.unique(np.r_[np.linspace(0,d[-1],n),d]); X=np.c_[np.interp(u,d,P[:,0]),np.interp(u,d,P[:,1])]; ci=[C[min(len(C)-1,max(0,np.searchsorted(d,x+1e-6)-1))] for x in u]
# smooth the rough line first so its corners don't spoil the normals
def sm(v,s): 
    k=int(3*s)+1; w=np.exp(-.5*(np.arange(-k,k+1)/s)**2); w/=w.sum(); return np.c_[[np.convolve(np.r_[np.full(k,2*z[0])-z[k:0:-1],z,np.full(k,2*z[-1])-z[-2:-k-2:-1]],w,'valid') for z in v.T]].T
X=sm(X,g.get('pre',2)); R=g['R']; hist=[(0,0,0)]
for it in range(4 if ms else 0):
    T=np.gradient(X,axis=0); T/=np.hypot(*T.T)[:,None]; N=np.c_[-T[:,1],T[:,0]]; o=np.arange(-R,R+.01,.5); D=np.full(len(X),np.nan)
    for i,c in enumerate(ci):
        if c is None: continue
        q=X[i]+o[:,None]*N[i]; xi=np.round(q).astype(int); ok=(xi[:,0]>=0)&(xi[:,0]<W)&(xi[:,1]>=0)&(xi[:,1]<H); v=np.zeros(len(o),bool); v[ok]=ms[c][xi[ok,1],xi[ok,0]]>0
        if not v.any(): continue
        e=np.flatnonzero(np.diff(np.r_[0,v,0])); runs=[(o[s],o[t-1]) for s,t in zip(e[::2],e[1::2]) if o[t-1]-o[s]>=g.get('wmin',1.5) and o[t-1]-o[s]<=g.get('wmax',99)]
        if runs: s,t=min(runs,key=lambda z:max(0,z[0],-z[1])*3+abs(z[0]+z[1])/2); D[i]=(s+t)/2
    k=np.isfinite(D); F=np.interp(np.arange(len(X)),np.flatnonzero(k),D[k]); 
    for i,c in enumerate(ci):
        if c is None: F[i]=0
    from scipy.ndimage import median_filter
    F=median_filter(F,7); X=sm(X+F[:,None]*N,1.2 if it else 2); hist.append((k.mean(),np.nanmean(abs(D)),np.nanpercentile(abs(D),95)))
sc=np.hypot(*np.array(r['M'])[:,0]); print('snap: found, mean and 95%% move in m:',[(round(a,2),round(b*sc,2),round(c*sc,2)) for a,b,c in hist])
at=[int(np.argmin(abs(u-d[i]))) for i,_ in names]; out=[]
for i in range(len(X)):
    out+=[nm for (j,nm) in zip(at,[z for _,z in names]) if j==i]; out.append([round(float(X[i,0]),2),round(float(X[i,1]),2)])
sp=dict(id=g['id'],M=g['reg'],race=g['race'],pts=out,ortho=[g['ortho'][0],g['ortho'][1],g['ortho'][2]],smooth=g.get('smooth',4)); sp.update({k:g[k] for k in('start','minr','avoid') if k in g}); json.dump(sp,open(S+f"sp/{g['id']}.json",'w'))
