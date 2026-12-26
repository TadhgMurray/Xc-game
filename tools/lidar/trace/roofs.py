# roofs.py id [margin m] : roofs in the laser scan (pre/<id>.npz points, or pre/<id>_el.npz ground+surface) that the game has no building for:
# smooth patches 2.2-30 m over the land, 18 m2 and up. Writes t/roofs_<id>.json [[n,h,area,fill,dist,[x,y..]]] in world m, and t/roofs_<id>.jpg to check on the photo
import sys,json,subprocess;sys.path.insert(0,'/tmp/harrier-work/bin');import os,cv2
from rtlib import *
from scipy.ndimage import label,minimum_filter,generic_filter
from scipy.spatial import cKDTree
i=sys.argv[1];MG=float(sys.argv[2]) if len(sys.argv)>2 else 350
for c in('line','placed'):
    if os.path.exists(S+f'rt/{c}_{i}.json'):os.remove(S+f'rt/{c}_{i}.json')
k=course(i);q=.5
if os.path.exists(S+f'pre/{i}_el.npz'):
    d=np.load(S+f'pre/{i}_el.npz');o=int((d['reach']-1000)/q);H=(d['s']-d['g'])[o:o+4000,o:o+4000];one=np.ones_like(H,bool);G=d['g'][o:o+4000,o:o+4000]
else:
    d=np.load(S+f'pre/{i}.npz');x,y,z,c=d['x'],d['y'],d['z'],d['c'];m=(abs(x)<999.9)&(abs(y)<999.9)&~np.isin(c,(7,18));x,y,z,c,nr=x[m],y[m],z[m],c[m],d['nr'][m]
    j=((1000-y)/q).astype(int)*4000+((x+1000)/q).astype(int)
    G=np.full(16_000_000,1e9,np.float32);b=c==2;np.minimum.at(G,j[b],z[b].astype(np.float32));G=G.reshape(4000,4000);bad=G>1e8;w=(~bad).astype(np.float32);G[bad]=0
    for s in(2,6,18,54):
        a=cv2.GaussianBlur(w,(0,0),s);g=cv2.GaussianBlur(G,(0,0),s);t=bad&(a>.02);G[t]=(g/np.maximum(a,1e-6))[t];w[t]=1;bad&=~t
    T=np.full(16_000_000,-1e9,np.float32);np.maximum.at(T,j,z.astype(np.float32));T=T.reshape(4000,4000);H=np.where(T>-1e8,T-G,0)
    n=np.bincount(j,minlength=16_000_000).reshape(4000,4000);r=np.bincount(j,(nr>1),minlength=16_000_000).reshape(4000,4000);one=cv2.blur(r.astype(np.float32),(5,5))<.25*cv2.blur(n.astype(np.float32),(5,5))+.01
    H=cv2.medianBlur(H.astype(np.float32),3)
Z=(H+G).astype(np.float32);u=5  # how far the surface is from its own 2.5 m plane
xx,yy=np.meshgrid(np.arange(-2,3),np.arange(-2,3));f=lambda K:cv2.filter2D(Z,-1,K.astype(np.float32),borderType=cv2.BORDER_REPLICATE)
m0=Z.mean();Z-=m0;mu=f(np.ones((5,5))/25);sx=f(xx/50);sy=f(yy/50);v=f(np.ones((5,5))/25)*0+cv2.blur(Z*Z,(5,5))-mu*mu-2*(sx*sx+sy*sy);sd=np.sqrt(np.maximum(v,0))
ok=(H>2.2)&(H<30)&(sd<.22)&(np.hypot(sx,sy)<.75)&one
ok=cv2.morphologyEx(ok.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3)));ok=cv2.dilate(ok,np.ones((5,5)))&((H>1.8).astype(np.uint8))
lb,N=label(ok);J=json.loads(subprocess.run(['node','--input-type=module','-e',f"const o=Object.values(await import('{R}js/data/osm/{i}.js'))[0];console.log(JSON.stringify(o.blds))"],capture_output=True,text=True).stdout)
have=np.zeros((4000,4000),np.uint8)
for b in J:cv2.fillPoly(have,[k.px(np.array(b[1:],float).reshape(-1,2)).round().astype(np.int32)],1)
L=k.px(k.W);kd=cKDTree(L);out=[]
st=cv2.connectedComponentsWithStats(ok,connectivity=4);lb=st[1]
for a in range(1,st[0]):
    ar=st[2][a,4]*q*q
    if ar<18:continue
    x0,y0,w_,h_=st[2][a,:4];s=lb[y0:y0+h_,x0:x0+w_]==a
    if (have[y0:y0+h_,x0:x0+w_]&s).sum()>.2*s.sum():continue
    ys,xs=np.nonzero(s);p=np.c_[xs+x0,ys+y0].astype(np.float32);(cc,wh,an)=cv2.minAreaRect(p);wh=(wh[0]+1,wh[1]+1);fill=len(p)/(wh[0]*wh[1]);dm=kd.query(cc)[0]*q
    if dm>MG or fill<.55 or min(wh)*q<2.5:continue
    bx=cv2.boxPoints((cc,wh,an));hh=H[y0:y0+h_,x0:x0+w_][s]
    if fill<.99:
        C,_=cv2.findContours(cv2.morphologyEx(s.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,5))),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);C=max(C,key=cv2.contourArea);cx_=(cv2.approxPolyDP(C,3.2,True)[:,0]+[x0+.5,y0+.5]).astype(float)
    out.append([len(out),round(float(np.percentile(hh,20)),1),round(ar),round(fill,2),round(dm),k.wo(bx).round(1).ravel().tolist(),round(float(np.percentile(hh,95)),1),[float(v) for v in cc],max(wh),k.wo(cx_).round(1).ravel().tolist()])
json.dump(out,open(S+f't/roofs_{i}.json','w'));im=cv2.imread(S+k.o[0]);T=[]
for r in out:
    c=np.array(r[7]);h=int(max(60,r[8]));y,x=int(c[1]),int(c[0]);a=cv2.copyMakeBorder(im,400,400,400,400,cv2.BORDER_CONSTANT)[y+400-h:y+400+h,x+400-h:x+400+h].copy();z_=250/(2*h);a=cv2.resize(a,(250,250),interpolation=3)
    e=((k.px(np.array(r[5]).reshape(-1,2))-[x-h,y-h])*z_).astype(int);cv2.polylines(a,[e],True,(255,0,255),1);cv2.putText(a,f'{r[0]} h{r[1]}-{r[6]} {r[2]}m2 d{r[4]}',(4,14),0,.42,(255,255,255),1);T.append(a)
while len(T)%7:T.append(np.zeros((250,250,3),np.uint8))
if T:cv2.imwrite(S+f't/roofs_{i}.jpg',np.vstack([np.hstack(T[a:a+7]) for a in range(0,len(T),7)]))
print(i,'roofs not in the game',len(out))
