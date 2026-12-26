# pre.py id lat lon e0 n0 e1 n1 [survey] : the course's laser scan ahead of tracing, pre/<id>.npz, and its canopy heights as reg/<id>_chm.png in ortho px (reach 1000, 0.5 m)
import sys,json,math,subprocess,re,numpy as np,cv2,os
id=sys.argv[1];la,lo,e0,n0,e1,n1=map(float,sys.argv[2:8]);sv=sys.argv[8] if len(sys.argv)>8 else None
KX=111320*math.cos(math.radians(la));P=[(lo+e/KX,la+n/110540) for e,n in((e0,n0),(e1,n0),(e1,n1),(e0,n1))]
def ins(p,r):
    x,y=p;c=False
    for (a,b),(d,e) in zip(r,r[1:]+r[:1]):
        if (b>y)!=(e>y) and x<(d-a)*(y-b)/(e-b)+a:c=not c
    return c
if not sv:
    C=[]
    for f in json.load(open('dl/resources.geojson'))['features']:
        g=f['geometry'];q=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
        if all(any(ins(p,[tuple(v[:2]) for v in r[0]]) for r in q) for p in P):
            n=f['properties']['name'];y=re.findall(r'(?:19|20)\d\d',n) or [str(2000+int(v)) for v in re.findall(r'_[A-Z](\d\d)$',n)];C.append((int(y[-1]) if y else 0,f['properties']['count'],n))
    C.sort(reverse=True);print(id,C[:4]);sv=C[0][2] if C else sys.exit(id+' no survey')
o=f'pre/{id}.npz'
if not os.path.exists(o):subprocess.run([sys.executable,'-B','/home/user/Xc-game/tools/lidar/fetch.py','--ept',sv,'--lat',str(la),'--lon',str(lo),'--box',*map(str,(e0,n0,e1,n1)),'--out',o],check=True)
d=np.load(o);print(d.files,len(d['x']),sv);x,y,z=d['x'],d['y'],d['z'];c=d[[k for k in d.files if k.startswith('c')][0]]
W=2000;i=((x+1000)).astype(int);j=((1000-y)).astype(int);g=np.full((W,W),np.nan,np.float32);m=c==2
o2=np.lexsort((z[m],));G=np.full(W*W,1e9);np.minimum.at(G,j[m]*W+i[m],z[m]);G=G.reshape(W,W).astype(np.float32);b=(G>1e8).astype(np.uint8);G[b>0]=0;w=(1-b).astype(np.float32);
for s in(3,9,27,81):
    a=cv2.GaussianBlur(G*w,(0,0),s)/np.maximum(cv2.GaussianBlur(w,(0,0),s),1e-6);k=(b>0)&(cv2.GaussianBlur(w,(0,0),s)>.02);G[k]=a[k];w[k]=1;b[k]=0
h=z-G[j,i];k=(h>1.5)&(h<45)&(c!=6)&(c!=7)&(c!=18);H=np.zeros((4000,4000),np.float32);u=((x[k]+1000)*2).astype(int);v=((1000-y[k])*2).astype(int);np.maximum.at(H,(v,u),h[k].astype(np.float32));H=cv2.dilate(H,np.ones((2,2)))
sh=cv2.resize(G,(4000,4000),interpolation=cv2.INTER_LINEAR);gx=cv2.Sobel(sh,cv2.CV_32F,1,0,ksize=5)/64;gy=cv2.Sobel(sh,cv2.CV_32F,0,1,ksize=5)/64;s=np.clip(150+400*(gx+gy),60,250)
im=np.dstack([s,s,s]);t=np.clip(H/25,0,1);q=H>0;im[q]=np.dstack([40+0*t,90+165*t,40+180*t])[q];cv2.imwrite(f'reg/{id}_chm.png',im.astype(np.uint8))
