# pathc.py id x0 y0 x1 y1 k out [spec json] : the ortho with its contrast lifted, 50 px ticks, and the traced line as dots
import json,cv2,sys,numpy as np
S='/tmp/harrier-work/';i=sys.argv[1];b=list(map(int,sys.argv[2:6]));k=float(sys.argv[6]);t=json.load(open(S+f'tr/{i}.en.json'));P=np.c_[(np.array(t['X'])+1000)*2,(1000-np.array(t['Y']))*2]
c=cv2.imread(S+f'reg/{i}.png')[b[1]:b[3],b[0]:b[2]].astype(float);m=cv2.GaussianBlur(c,(0,0),25);c=np.clip((c-m)*2.2+120,0,255).astype(np.uint8);c=cv2.resize(c,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC)
for x,y in ((P-[b[0],b[1]])*k)[::12]:
    if 0<=x<c.shape[1] and 0<=y<c.shape[0]:cv2.circle(c,(int(x),int(y)),2,(0,0,255),-1)
for v in range(b[0]//50*50+50,b[2],50):cv2.putText(c,str(v),(int((v-b[0])*k),12),0,.45,(255,0,255),1);cv2.line(c,(int((v-b[0])*k),16),(int((v-b[0])*k),22),(255,0,255),1)
for v in range(b[1]//50*50+50,b[3],50):cv2.putText(c,str(v),(0,int((v-b[1])*k)),0,.45,(255,0,255),1)
cv2.imwrite(S+sys.argv[7],c)
