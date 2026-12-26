# dev.py id : where the game's line leaves the trace by over 2 m, and a picture of the worst spot
import json,sys,subprocess,numpy as np
from scipy.spatial import cKDTree
from PIL import Image,ImageDraw
S='/tmp/harrier-work/';R='/home/user/Xc-game/';i=sys.argv[1]
T=json.load(open(S+f'tr/{i}.en.json'));X,Y=np.array(T['X']),np.array(T['Y'])
A=np.array(json.load(open(R+f'tools/lidar/fits/{i}.json'))['A'])
l=json.loads(subprocess.run(['node',R+'tools/lidar/plan.mjs','line',i],capture_output=True,text=True,check=True).stdout)
W=np.c_[l['X'],l['Y'],np.ones(len(l['X']))]@A.T
d=cKDTree(np.c_[X,Y]).query(W)[0]
b=np.flatnonzero(d>2);g=np.split(b,np.flatnonzero(np.diff(b)>3)+1) if len(b) else []
L=np.r_[0,np.cumsum(np.hypot(*np.diff(W,axis=0).T))]
for q in g: print('m %.0f-%.0f max %.1f'%(L[q[0]],L[q[-1]],d[q].max()))
j=int(d.argmax());c=W[j];f=lambda P:[tuple(v) for v in np.c_[(P[:,0]-c[0])*8+500,(c[1]-P[:,1])*8+500]]
im=Image.new('RGB',(1000,1000),'white');D=ImageDraw.Draw(im);D.line(f(np.c_[X,Y]),fill='black',width=2);D.line(f(W),fill='red',width=2)
im.save(S+'z6.png')
