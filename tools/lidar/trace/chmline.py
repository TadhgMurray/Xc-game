# chmline.py id x0 y0 x1 y1 k out : the traced line on the canopy picture, ortho px
import cv2,json,sys,numpy as np
S='/tmp/harrier-work/';i=sys.argv[1];x0,y0,x1,y1=map(int,sys.argv[2:6]);k=float(sys.argv[6])
a=cv2.imread(S+f'reg/{i}_chm.png')[y0:y1,x0:x1];a=cv2.resize(a,None,fx=k,fy=k,interpolation=3);T=json.load(open(S+f'tr/{i}.en.json'));q=np.c_[((np.array(T['X'])+1000)*2-x0)*k,((1000-np.array(T['Y']))*2-y0)*k].astype(int)
cv2.polylines(a,[q[:,None]],True,(0,0,255),1)
for x in range((x0//100+1)*100,x1,100): cv2.putText(a,str(x),(int((x-x0)*k),10),0,.4,(255,0,255),1)
for y in range((y0//100+1)*100,y1,100): cv2.putText(a,str(y),(0,int((y-y0)*k)),0,.4,(255,0,255),1)
cv2.imwrite(S+sys.argv[7],a)
