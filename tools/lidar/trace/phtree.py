# phtree.py id [dark] : trees for a synth course whose canopy data misses them, from the crowns seen on the photo (dark green), into work/<id>_en.npz;
# the height is estimated from the crown's width
import cv2,numpy as np,sys
from scipy.ndimage import distance_transform_edt as D,maximum_filter,gaussian_filter,label
from scipy.spatial import cKDTree
S='/tmp/harrier-work/';i=sys.argv[1];dk=float(sys.argv[2]) if len(sys.argv)>2 else 98
p=cv2.imread(S+f'reg/{i}.png');q=cv2.GaussianBlur(p,(0,0),1).astype(float);b,g,r=q[...,0],q[...,1],q[...,2];L=(r+g+b)/3
M0=cv2.GaussianBlur(L,(0,0),14);m=((L<112)&(L<M0-16)|(L<82))&(g>=r-6)&(g>=b-8)
for a in sys.argv[3:]:k=np.zeros(L.shape,np.uint8);cv2.fillPoly(k,[np.array([[float(v) for v in t.split(',')] for t in a.split()]).astype(int)],1);m&=k==0
m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3)))
n,lb,st,_=cv2.connectedComponentsWithStats(m);m=(m>0)&(st[lb,4]>=12)
d=D(m)*.5;s=gaussian_filter(d,1.5);pk=np.argwhere((s==maximum_filter(s,7))&(d>=.7))
z=dict(np.load(S+f'work/{i}_en.npz'));G=z['c']==2;t=cKDTree(np.c_[z['x'][G],z['y'][G]]);zg=z['z'][G]
r0=np.clip(d[tuple(pk.T)]*1.15,1.1,6);h=np.clip(1.9+1.15*r0,3,9.5);E=(pk[:,1]-2000)*.5;N=(2000-pk[:,0])*.5
bx=(E>z['x'].min())&(E<z['x'].max())&(N>z['y'].min())&(N<z['y'].max());E,N,r0,h=E[bx],N[bx],r0[bx],h[bx]
X=[];Y=[];Z=[]
gx=np.arange(-7,7.1,.8);ox,oy=[a.ravel() for a in np.meshgrid(gx,gx)];dd=np.hypot(ox,oy);own=cKDTree(np.c_[E,N])
for k in range(len(E)):
    w=dd<=max(r0[k],.85);px,py=E[k]+ox[w],N[k]+oy[w];o=own.query(np.c_[px,py])[1]==k
    X+=list(px[o]);Y+=list(py[o]);Z+=list(h[k]*(1-.45*(dd[w][o]/max(r0[k],.85))**2))
X,Y,Z=map(np.array,(X,Y,Z));_,j=t.query(np.c_[X,Y]);Z=Z+zg[j]
K=z['c']!=5;f=lambda k,a:np.r_[z[k][K],a.astype(z[k].dtype)]
np.savez(S+f'work/{i}_en.npz',x=f('x',X),y=f('y',Y),z=f('z',Z),c=f('c',np.full(len(X),5)),rn=f('rn',np.ones(len(X))),nr=f('nr',np.full(len(X),2)))
print(i,'crowns',len(E),'radius',np.percentile(r0,[10,50,90]).round(1),'height',np.percentile(h,[10,50,90]).round(1),'points',len(X))
v=p[1560:2420,1440:2440].copy()
for e,nn,rr in zip(E,N,r0):cv2.circle(v,(int(2000+2*e-1440),int(2000-2*nn-1560)),int(rr*2),(0,255,255),1)
cv2.imwrite(S+'t/b16.png',cv2.resize(v,None,fx=1.7,fy=1.7))
