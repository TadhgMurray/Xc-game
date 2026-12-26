# greg.py map ortho out.json reach res R x,y,X,Y ... : guided registration. pairs: map px -> ortho px (approx). Refines an affine by local
# matching: map warped by the guess; patches matched by phase/NCC on gradient magnitude within R px; robust affine; repeated with less R.
import sys,cv2,numpy as np,json
m,o,out,reach,res,R=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]),float(sys.argv[5]),int(sys.argv[6])
P=np.array([[float(v) for v in a.split(',')] for a in sys.argv[7:]]);a=cv2.imread(m);b=cv2.imread(o)
if len(P)<3: # similarity from two
    A=np.vstack([np.array([[x,-y,1,0],[y,x,0,1]]) for x,y,_,_ in P]);s=np.linalg.lstsq(A,P[:,2:].ravel(),rcond=None)[0];M=np.array([[s[0],-s[1],s[2]],[s[1],s[0],s[3]]])
elif len(P)<6:
    A=np.vstack([np.array([[x,-y,1,0],[y,x,0,1]]) for x,y,_,_ in P]);s=np.linalg.lstsq(A,P[:,2:].ravel(),rcond=None)[0];M=np.array([[s[0],-s[1],s[2]],[s[1],s[0],s[3]]])
else: M=np.linalg.lstsq(np.c_[P[:,:2],np.ones(len(P))],P[:,2:],rcond=None)[0].T
print('guess resid',np.round(np.hypot(*(P[:,:2]@M[:,:2].T+M[:,2]-P[:,2:]).T),1),'scale',np.hypot(M[0,0],M[1,0]))
hsv=cv2.cvtColor(a,cv2.COLOR_BGR2HSV);paint=((hsv[...,1]>170)&(hsv[...,2]>120)).astype(np.uint8);paint=cv2.dilate(paint,np.ones((5,5)))
def feat(g):
    g=cv2.GaussianBlur(g.astype(np.float32),(0,0),1.2);x=cv2.Sobel(g,cv2.CV_32F,1,0);y=cv2.Sobel(g,cv2.CV_32F,0,1);v=np.hypot(x,y);return v/(cv2.GaussianBlur(v,(0,0),25)+4)
H,W=b.shape[:2];fb=feat(cv2.cvtColor(b,cv2.COLOR_BGR2GRAY))
for it,(r,hw) in enumerate([(R,60),(max(12,R//2),50),(12,45),(8,40)]):
    w=cv2.warpAffine(a,M,(W,H),flags=cv2.INTER_AREA);mk=cv2.warpAffine(np.ones(a.shape[:2],np.uint8)*(1-paint),M,(W,H),flags=cv2.INTER_NEAREST);inn=cv2.erode(cv2.warpAffine(np.ones(a.shape[:2],np.uint8),M,(W,H)),np.ones((9,9)))
    fa=feat(cv2.cvtColor(w,cv2.COLOR_BGR2GRAY))*mk*inn;S=[];fa[fa>4]=4;D=[];C=[]
    for y in range(hw+r,H-hw-r,hw):
        for x in range(hw+r,W-hw-r,hw):
            k=(mk*inn)[y-hw:y+hw,x-hw:x+hw]
            if k.mean()<.7: continue
            t=fa[y-hw:y+hw,x-hw:x+hw]
            if (t<.02).mean()>.35 or t.std()<.1: continue
            c=cv2.matchTemplate(fb[y-hw-r:y+hw+r,x-hw-r:x+hw+r],t,cv2.TM_CCOEFF_NORMED);c[~np.isfinite(c)]=-1
            _,v,_,p=cv2.minMaxLoc(c); 
            if v>0.22: S.append((x,y));D.append((x+p[0]-r,y+p[1]-r));C.append(v)
    S=np.float32(S);D=np.float32(D)
    if len(S)<8: print('few',len(S));break
    d,inl=(cv2.estimateAffine2D if it else cv2.estimateAffinePartial2D)(S,D,ransacReprojThreshold=[8,5,4,3][it],maxIters=50000,confidence=.999)
    i=inl.ravel()>0;e=np.hypot(*(S[i]@d[:,:2].T+d[:,2]-D[i]).T)
    print('it',it,'patches',len(S),'inliers',i.sum(),'rms px %.1f'%np.sqrt((e**2).mean()),'shift',np.round(np.abs(S[i]@d[:,:2].T+d[:,2]-S[i]).max(0),1))
    M=d@np.vstack([M,[0,0,1]])
T=np.array([[res,0,-reach],[0,-res,reach]]);E=T@np.vstack([M,[0,0,1]]);sv=np.linalg.svd(E[:,:2],compute_uv=False);print('m per map px',sv)
json.dump(dict(M=E.tolist(),px=M.tolist()),open(out,'w'));w=cv2.warpAffine(a,M,(W,H));k=w.any(2);q=b.copy();q[k]=(w[k]*.5+b[k]*.5);ys,xs=np.nonzero(k);cv2.imwrite(out.replace('.json','.ov.png'),q[ys.min():ys.max(),xs.min():xs.max()])
