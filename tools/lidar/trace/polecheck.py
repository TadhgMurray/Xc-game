import sys,re,json,os,numpy as np
sys.path.insert(0,'/home/user/Xc-game/tools/lidar');os.chdir('/home/user/Xc-game')
import poles
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
S='/tmp/harrier-work/'
rows=[];crops=[];ring={};bad=[]
for id in sorted(f[:-3] for f in os.listdir('js/data/lidar')):
    f,s,m,n,raw=poles.module(id);b=poles.find(raw)
    if not b.any():continue
    B=re.search(r'"box": (\[[^\]]*\])',s);g=lambda k:float(re.search(rf'"{k}": (-?[\d.]+)',s)[1])
    box=json.loads(B[1]) if B else [g('x0'),g('y0'),g('x0')+g('step')*(g('nx')-1),g('y0')+g('step')*(g('ny')-1)]
    p=f'img/{id}-aerial.jpg'
    if not os.path.exists(p): bad.append(id);continue
    im=Image.open(p).convert('RGB');W,H=im.size;kx=W/(box[2]-box[0]);ky=H/(box[3]-box[1])
    if abs(kx/ky-1)>.01: bad.append((id,round(kx,3),round(ky,3)))
    A=np.asarray(im).astype(float);t=poles.real(raw)
    for i in np.flatnonzero(b):
        x,y=t[i,:2];u=(x-box[0])*kx;v=(box[3]-y)*ky;R=int(14*kx)
        if not(R<u<W-R and R<v<H-R): rows.append((id,i,x,y,t[i,3],t[i,4],t[i,5:9].max(),9.,9.));crops.append(None);continue
        w=A[int(v)-R:int(v)+R+1,int(u)-R:int(u)+R+1];yy,xx=np.mgrid[-R:R+1,-R:R+1]/kx;d=np.hypot(xx,yy)
        L=w@[.3,.59,.11];G=(2*w[...,1]-w[...,0]-w[...,2])
        # best disc within 3 m: how much darker, or greener, than the ring
        best=-9
        ring[len(rows)]=np.median(L);rl,rg=np.median(L[(d>6)&(d<13)]),np.median(G[(d>6)&(d<13)]);sl=max(6,np.std(L[(d>6)&(d<13)]))
        for ox in(-3,0,3):
            for oy in(-3,0,3):
                q=np.hypot(xx-ox,yy-oy)<2
                best=max(best,(rl-L[q].mean())/18+max(0,(G[q].mean()-rg))/14)
        c=d<2.5;e=d<4.5
        no=(L[c].mean()>112 and (L[c]>90).mean()>.8) or (best<1.0 and L[e].std()<11 and L[c].mean()>60) or (best<.6 and L[c].mean()>75)
        # a crown: dark green and rough where the tree stands
        if (G[c].mean()>14 and L[c].std()>16) : no=False
        rows.append((id,i,x,y,t[i,3],t[i,4],t[i,5:9].max(),best,float(no)));crops.append(Image.fromarray(w.astype('uint8')).resize((88,88),3))
print('odd',bad,len(rows))
json.dump([[r[0],int(r[1])]+[float(round(z,2)) for z in r[2:]] for r in rows],open(S+'poles.json','w'))
from PIL import ImageDraw
import random
random.seed(4)
def sheet(ks,fn):
    im=Image.new('RGB',(20*90,20*90));d=ImageDraw.Draw(im)
    for j,k in enumerate(ks[:400]):
        im.paste(crops[k],(j%20*90,j//20*90));d.text((j%20*90+2,j//20*90+76),f'{rows[k][0][:6]} {rows[k][4]:.0f}',fill=(255,255,0));d.text((j%20*90+2,j//20*90),str(k),fill=(0,255,255))
    im.save(S+fn)
D=[k for k in range(len(rows)) if crops[k] and rows[k][8]==1];K=[k for k in range(len(rows)) if crops[k] and rows[k][8]==0]
print('no crown',len(D),'maybe',len(K));json.dump([D,K],open(S+'poledk.json','w'))
random.shuffle(D);sheet(D,'z4.png');K.sort(key=lambda k:-rows[k][4])
H={0:[0,1,2,3,4,5,15,16],1:[18],2:[13,16],3:[13],4:[2,5,6,7,8,9,10,13,14,15],5:[0,4,7,11,12,13],6:[4,9,11,17,18],7:[0,2,3,5,6,7,8,9,10,16,19],8:[0,2,5,6,7,8,11,13,16,18],
 9:[0,5,7,9,11,16,18],10:[7,9,14,15],11:[3,7,8,9,10,13,15,16,17,18],12:[2,8],13:[0,6,10,13,14,15,16],14:[3,11,13,14,18,19],15:[9,10,12,19],16:[10,12,18],17:[3,4,8,9,10,12,14,17],18:[0,1,6,7,8,9,16],19:[4,5,6,9,12,18]}
hand=[K[r*20+c] for r,q in H.items() for c in q]
for k in D[:]:
    r=rows[k]
    if ring[k]<85 and r[0] in('vcp','zimmer','westwindsor','holmdel','bowdoin','belmont','glendoveer','hopkinton','tomsawyer','capdecouverte'): D.remove(k)
print('sure',len(D),'hand',len(hand));json.dump([D,hand],open(S+'poledk.json','w'))
sheet([k for k in K[400:] ],'z4.png');sheet(K[800:],'z5.png');json.dump(K,open(S+'poleK.json','w'))
