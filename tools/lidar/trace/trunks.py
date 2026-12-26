# trunks.py id [d] : tree tops (canopy maxima over 3 m) within d m of the traced line, ortho px, and which way is clear
import cv2,json,sys,numpy as np
from scipy.ndimage import maximum_filter,gaussian_filter
from scipy.spatial import cKDTree
S='/tmp/harrier-work/';i=sys.argv[1];D=float(sys.argv[2]) if len(sys.argv)>2 else 4
a=cv2.imread(S+f'reg/{i}_chm.png').astype(int);t=(a[...,1]-90)/165;k=(abs(a[...,0]-40)<3)&(abs(a[...,2]-(40+180*t))<4)&(t>=0);H=gaussian_filter(np.where(k,t*25,0),1.2)
P=np.argwhere((H==maximum_filter(H,9))&(H>2.5))[:,::-1]
T=json.load(open(S+f'tr/{i}.en.json'));q=np.c_[(np.array(T['X'])+1000)*2,(1000-np.array(T['Y']))*2];s=np.array(T['s']);tq=np.gradient(q,axis=0);tq/=np.hypot(*tq.T)[:,None];kd=cKDTree(q)
d,j=kd.query(P);R=[]
for n in np.flatnonzero(d/2<D):
    v=P[n]-q[j[n]];c=tq[j[n],0]*v[1]-tq[j[n],1]*v[0];R.append((round(s[j[n]]),tuple(int(z) for z in P[n]),round(d[n]/2,1),'R' if c>0 else 'L',round(H[P[n][1],P[n][0]],1)))
for r in sorted(R): print(*r,end=' | ')
print(len(R))
