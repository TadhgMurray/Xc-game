# drift.py photoid tag trjson key[,key] [search m] [-w] : how far the fitted map (reg/<tag>_map.png) sits off the photo ALONG the line, by matching
# patches of ground; -w writes the lines moved by it to <key> (the old kept as <key>0)
import cv2,numpy as np,json,sys
S='/tmp/harrier-work/';a=[x for x in sys.argv[1:] if x!='-w'];w='-w' in sys.argv
pid,tag,tr=a[:3];keys=a[3].split(',');sr=int(float(a[4])*2) if len(a)>4 else 40
hp=lambda g:cv2.GaussianBlur(g.astype(np.float32),(0,0),1.5)-cv2.GaussianBlur(g.astype(np.float32),(0,0),14)
cl=cv2.createCLAHE(3,(16,16));PH=hp(cl.apply(cv2.imread(S+f'reg/{pid}.png',0)));m=cv2.imread(S+f'reg/{tag}_map.png');hsv=cv2.cvtColor(m,40)
k=cv2.dilate(((hsv[...,1]>200)&(hsv[...,2]>130)).astype(np.uint8),np.ones((7,7)));G=hp(cl.apply(cv2.cvtColor(cv2.inpaint(m,k,5,1),6)));del m,hsv
t=json.load(open(S+tr));M=[]
for key in keys:
    A=np.array(t.get(key+'0',t[key]),float);q=np.c_[A[:,0]+1000,1000-A[:,1]]*2;d=np.r_[0,np.cumsum(np.hypot(*np.diff(A,axis=0).T))]
    for s in np.arange(0,d[-1],30):
        x,y=q[np.searchsorted(d,s)].astype(int)
        for R in(55,85):
            for ox,oy in((0,0),(0,60),(60,0),(0,-60),(-60,0)):
                X,Y=x+ox,y+oy
                if min(X,Y)<R+sr or max(X,Y)>3999-R-sr:continue
                c=cv2.matchTemplate(PH[Y-R-sr:Y+R+sr,X-R-sr:X+R+sr],G[Y-R:Y+R,X-R:X+R],5);_,v,_,l=cv2.minMaxLoc(c);dx,dy=l[0]-sr,l[1]-sr
                if v>.42 and max(abs(dx),abs(dy))<sr-1:M.append((X,Y,dx,dy,v))
M=np.array(M)
def field(p,M,r=90):
    W=np.exp(-((p[:,None]-M[None,:,:2])**2).sum(2)/(2*r*r))*M[:,4]**3+1e-12;return (W@M[:,2:4])/W.sum(1)[:,None],W.sum(1)
for _ in range(6):    # drop what disagrees with its neighbours' median
    ok=np.ones(len(M),bool)
    for i in range(len(M)):
        n=np.hypot(*(M[:,:2]-M[i,:2]).T)<170;ok[i]=n.sum()>=4 and np.hypot(*(M[i,2:4]-np.median(M[n,2:4],0)))<9
    M=M[ok]
print(pid,tag,'patches',len(M),'of the kept, spread',np.round(np.percentile(np.hypot(*(M[:,2:4]-field(M[:,:2],M)[0]).T)/2,[50,90]),1),'m')
for key in keys:
    A=np.array(t.get(key+'0',t[key]),float);q=np.c_[A[:,0]+1000,1000-A[:,1]]*2;f,W=field(q,M);d=np.r_[0,np.cumsum(np.hypot(*np.diff(A,axis=0).T))]
    o=np.hypot(*f.T)/2;print(key,'drift m: median %.1f p90 %.1f max %.1f'%tuple(np.percentile(o,[50,90,100])),'far from any patch %.0f%%'%(100*(W<.02).mean()))
    print(' ',' '.join(f'{int(s)}:{f[i][0]/2:.0f},{-f[i][1]/2:.0f}' for s in np.arange(0,d[-1],100) for i in [np.searchsorted(d,s)]))
    if w:
        B=A+np.c_[f[:,0]/2,-f[:,1]/2];t[key+'0']=A.tolist();t[key]=B.round(2).tolist();L=lambda a:np.hypot(*np.diff(a,axis=0).T).sum();print('  length',round(L(A)),'->',round(L(B)))
if w:json.dump(t,open(S+tr,'w'));json.dump(M.tolist(),open(S+f'reg/{pid}_drift.json','w'))
