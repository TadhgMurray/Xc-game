import json,subprocess,sys,os,base64,re,numpy as np
S='/tmp/harrier-work/';R='/home/user/Xc-game/';sys.path.insert(0,R+'tools/lidar')
from frame import merc
def course(i,o=None):
    c=S+f'rt/line_{i}.json'
    if not os.path.exists(c): open(c,'w').write(subprocess.run(['node',R+'tools/lidar/plan.mjs','line',i],capture_output=True,text=True,check=True).stdout)
    pc=S+f'rt/placed_{i}.json'
    if not os.path.exists(pc): open(pc,'w').write(subprocess.run(['node',R+'tools/lidar/plan.mjs','placed',i],capture_output=True,text=True,check=True).stdout)
    L=json.load(open(c));W=np.c_[L['X'],L['Y']][:-1];pl=json.load(open(pc))[i]['placed'];F=json.load(open(R+f'tools/lidar/fits/{i}.json'));A=merc(F)
    if o is None:
        try:o=json.load(open(S+f'sp/{i}.json'))['ortho']
        except Exception:o=[f'reg/{i}.png',1000,.5]
    class C:pass
    k=C();k.id=i;k.W=W;k.n=len(W);k.A=A;k.o=o;k.pl=pl;Mi=np.linalg.inv(A[:,:2])
    k.px=lambda w:(lambda e:np.c_[(e[:,0]+o[1])/o[2],(o[1]-e[:,1])/o[2]])(np.asarray(w,float).reshape(-1,2)@A[:,:2].T+A[:,2])
    k.wo=lambda p:(np.c_[np.asarray(p,float).reshape(-1,2)[:,0]*o[2]-o[1],o[1]-np.asarray(p,float).reshape(-1,2)[:,1]*o[2]]-A[:,2])@Mi.T
    if not os.path.exists(S+o[0]) or i in ('agripark','wickham','trentham'):  # no photo kept: the game's own aerial picture, which covers the lidar box in world metres
        from PIL import Image
        s=open(R+f'js/data/lidar/{i}.js').read();b=json.loads(re.search(r'"box": (\[[^\]]*\])',s)[1]);f=R+f'img/{i}-aerial.jpg';r=(b[2]-b[0])/Image.open(f).size[0]
        k.o=o=['../../../../..'+f,0,r];k.px=lambda w:np.c_[(np.asarray(w,float).reshape(-1,2)[:,0]-b[0])/r,(b[3]-np.asarray(w,float).reshape(-1,2)[:,1])/r]
        k.wo=lambda p:np.c_[np.asarray(p,float).reshape(-1,2)[:,0]*r+b[0],b[3]-np.asarray(p,float).reshape(-1,2)[:,1]*r]
        k.o[0]=os.path.relpath(f,S);print('photo: the game\'s own, %.2f m a pixel'%r)
    k.map=lambda w:np.c_[(w[:,0]-pl['ox'])/pl['k'],-(w[:,1]-pl['oy'])/pl['k']]
    return k
def dem(i):
    t=open(R+f'js/data/lidar/{i}.js').read();L=json.loads(t[t.index('export const LIDAR = ')+21:].strip().rstrip(';'));D=np.frombuffer(base64.b64decode(L['dem']),'<u2').reshape(L['ny'],L['nx'])/20+L['z0']
    def f(w):
        x=(w[:,0]-L['x0'])/L['step']-.5;y=(w[:,1]-L['y0'])/L['step']-.5;a=np.clip(x.astype(int),0,L['nx']-2);b=np.clip(y.astype(int),0,L['ny']-2);u,v=x-a,y-b
        return D[b,a]*(1-u)*(1-v)+D[b,a+1]*u*(1-v)+D[b+1,a]*(1-u)*v+D[b+1,a+1]*u*v
    return f
