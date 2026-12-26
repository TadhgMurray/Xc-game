# gnd.py id : bare ground shading (local relief) at 0.5 m as reg/<id>_gnd.png, ortho px
import sys,numpy as np,cv2
S='/tmp/harrier-work/';i=sys.argv[1];d=np.load(S+f'pre/{i}.npz');m=(d['c']==2)&(abs(d['x'])<999)&(abs(d['y'])<999);x,y,z=d['x'][m],d['y'][m],d['z'][m];W=4000
j=((1000-y)*2).astype(int)*W+((x+1000)*2).astype(int);n=np.bincount(j,minlength=W*W).reshape(W,W).astype(np.float32);G=np.bincount(j,z,minlength=W*W).reshape(W,W).astype(np.float32)
o=np.zeros((W,W),np.float32);w=np.zeros((W,W),np.float32)
for s in(1.,2.5,6,20):
    a=cv2.GaussianBlur(n,(0,0),s);b=cv2.GaussianBlur(G,(0,0),s);k=(w==0)&(a>(.05 if s<2 else .004));o[k]=(b/np.maximum(a,1e-6))[k];w[k]=1
gx=cv2.Sobel(o,cv2.CV_32F,1,0,ksize=5)/64;gy=cv2.Sobel(o,cv2.CV_32F,0,1,ksize=5)/64;r=o-cv2.GaussianBlur(o,(0,0),10)
v=np.clip(140+500*(gx+gy)+150*r,0,255).astype(np.uint8);cv2.imwrite(S+f'reg/{i}_gnd.png',cv2.merge([v,v,v]))
