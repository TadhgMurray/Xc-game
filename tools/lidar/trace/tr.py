# tr.py spec.json : a route traced on a registered map -> EN metres, sections, length; draws it on the aerial photo
# spec: id, M (file in reg/ or "px" matrix of the ortho), k (map px per listed unit), race (official metres of the traced race),
#  pts: [x,y] or "Name|terrain|width" (a section starts here) or "JOIN" sections first
# optional ortho: [file, reach, res]; smooth (m)
import sys,json,numpy as np
from PIL import Image,ImageDraw
S='/tmp/harrier-work/'
sp=json.load(open(sys.argv[1])); 
M=np.array(json.load(open(S+'reg/'+sp['M']))['M']) if 'M' in sp else None
P=[];sec=[];E=[]
for q in sp['pts']:
    if isinstance(q,str): sec.append((len(P),q)); continue
    x,y=q[0]*sp.get('k',1),q[1]*sp.get('k',1); P.append(M@[x,y,1] if M is not None else [x,y])
P=np.array(P)
closed=np.vstack([P,P[:1]])
d=np.hypot(*np.diff(closed,axis=0).T); keep=np.r_[True,d[:-1]>0.01]
t=np.r_[0,np.cumsum(d)]; L=t[-1]; n=int(L); u=np.arange(n)*L/n
X=np.interp(u,t,closed[:,0]);Y=np.interp(u,t,closed[:,1])
sg=sp.get('smooth',7); r=int(4*sg); w=np.exp(-.5*(np.arange(-r,r+1)/sg)**2); w/=w.sum()
f=lambda v:np.convolve(np.r_[v[-r:],v,v[:r]],w,'valid')
X,Y=f(X),f(Y)
R0=sp.get('right',0)
if R0:  # keep to the right of the lane, so the two directions of a shared lane run side by side
    tx,ty=np.roll(X,-3)-np.roll(X,3),np.roll(Y,-3)-np.roll(Y,3); h=np.hypot(tx,ty); X,Y=f(X+ty/h*R0),f(Y-tx/h*R0)
for _ in range(4):  # avoid: [ortho px x, y, metres clear] trunks the line bends around, smoothly, on the side it is already on
    for ax,ay,cl in sp.get('avoid',[]):
        o_=sp['ortho'];ex,ey=ax*o_[2]-o_[1],o_[1]-ay*o_[2];tx,ty=np.gradient(X),np.gradient(Y);h_=np.hypot(tx,ty);nx,ny=-ty/h_,tx/h_
        D_=np.hypot(X-ex,Y-ey);done=np.zeros(n,bool)
        while True:
            D2=np.where(done,1e9,D_);j_=int(D2.argmin())
            if D2[j_]>=cl-.05: break
            sd=(X[j_]-ex)*nx[j_]+(Y[j_]-ey)*ny[j_];w_=np.arange(n)-j_;w_=(w_+n//2)%n-n//2;b_=np.exp(-.5*(w_/14.)**2)*(cl-abs(sd))*(1 if sd>=0 else -1);X,Y=X+nx*b_,Y+ny*b_;done|=abs(w_)<60
if sp.get('minr'):  # hairpins eased to this radius: extra smoothing only where the line is tighter
    for _ in range(200):
        a_,b_=np.gradient(X),np.gradient(Y); K_=np.abs(a_*np.gradient(b_)-b_*np.gradient(a_))/(a_*a_+b_*b_)**1.5; bad=np.where(K_>1/sp['minr'])[0]
        if not len(bad): break
        W_=np.zeros(n); 
        for i in bad: W_[np.arange(i-12,i+13)%n]=1
        g_=np.exp(-.5*(np.arange(-15,16)/5)**2); g_/=g_.sum(); fl=lambda v:np.convolve(np.r_[v[-15:],v,v[:15]],g_,'valid'); W_=fl(W_); X,Y=X+W_*(fl(X)-X),Y+W_*(fl(Y)-Y)
C=np.c_[X,Y]; dd=np.hypot(*(np.roll(C,-1,0)-C).T); s=np.r_[0,np.cumsum(dd)]; T=s[-1]
at=lambda i:float(s[min(n-1,int(round(t[i]/L*n)))])   # index of a listed point -> metres along the smoothed line
S0=[(at(i),nm) for i,nm in sec]
dx,dy=np.gradient(X),np.gradient(Y); ddx,ddy=np.gradient(dx),np.gradient(dy); K=np.abs(dx*ddy-dy*ddx)/(dx*dx+dy*dy)**1.5
st=sp.get('start'); s0=[a for a,nm in S0 if nm.startswith(st)][0] if st else 0
race=T-s0; print(sp['id'],'whole loop %.0f m, joiner %.0f, race traced %.0f m, official %s, scale %.4f, tightest %.1f m'%(T,s0,race,sp['race'],sp['race']/race,1/K[5:-5].max()))
for a,nm in S0: print('  %6.0f  %6.0f'%(a,a-s0),nm)
json.dump(dict(id=sp['id'],X=X.tolist(),Y=Y.tolist(),s=s[:-1].tolist(),T=T,s0=s0,sec=S0,race=sp['race']),open(S+f"tr/{sp['id']}.en.json",'w'))
o=sp['ortho']; im=Image.open(S+o[0]).convert('RGB'); g=ImageDraw.Draw(im); q=[((x+o[1])/o[2],(o[1]-y)/o[2]) for x,y in C]
g.line(q+q[:1],fill=(255,40,0),width=2)
for m in range(0,int(race),1000):
    i=min(n-1,int(np.searchsorted(s,s0+m))); a,b=q[i]; g.ellipse([a-6,b-6,a+6,b+6],outline=(0,255,255),width=3); g.text((a+8,b-6),f'{m//1000}k',fill=(255,255,0))
bb=[min(a for a,_ in q)-60,min(b for _,b in q)-60,max(a for a,_ in q)+60,max(b for _,b in q)+60]
if len(sys.argv)>2: bb=list(map(float,sys.argv[2].split(',')))
im=im.crop([int(v) for v in bb]); print('crop',bb,im.size); im.thumbnail((1900,1900)); im.save(S+'tr.png')
