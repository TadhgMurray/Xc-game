# Cut race.mp3 and race.json out of the recordings listed in CREDITS.md: python3 cut.py, in a folder with them in wav/ by number
# (they aren't kept here). Steps are found by their loudness and kept in the order they were run; loops have their end run into their start.
import numpy as np,json,os,subprocess,sys
import soundfile as sf
from scipy.signal import butter,sosfiltfilt,resample_poly,find_peaks
from math import gcd
SR=32000;OUT=os.path.dirname(os.path.abspath(__file__))
def rd(k):
    x,r=sf.read(f'wav/{k}.wav',dtype='float64',always_2d=True);x=x.mean(1);g=gcd(r,SR);return resample_poly(x,SR//g,r//g)
def filt(x,lo=None,hi=None,n=2):
    if lo: x=sosfiltfilt(butter(n,lo,'hp',fs=SR,output='sos'),x)
    if hi: x=sosfiltfilt(butter(n,hi,'lp',fs=SR,output='sos'),x)
    return x
def env(x,ms=10): w=int(SR*ms/1000);return np.sqrt(np.convolve(x*x,np.ones(w)/w,'same')+1e-14)
def denoise(x,q=12,floor=.3):
    # the recording's own hiss turned down between the steps: what is there in its quietest moments is taken off each band
    n=1024;h=n//4;W=np.hanning(n);P=np.pad(x,(n,n));T=range(0,len(P)-n,h);S=np.array([np.fft.rfft(P[i:i+n]*W) for i in T]);M=np.abs(S);N=np.percentile(M,q,0)*1.6;G=np.clip(1-(N/(M+1e-12))**2,floor**2,1)**.5
    G=(G+np.roll(G,1,1)+np.roll(G,-1,1))/3;y=np.zeros(len(P));w2=np.zeros(len(P))
    for j,i in enumerate(T): y[i:i+n]+=np.fft.irfft(S[j]*G[j])*W;w2[i:i+n]+=W*W
    return (y/np.maximum(w2,1e-6))[n:n+len(x)]
def steps(ks,lo,hi,num=24,L=.42,gap=.24):
    C=[];per=int(np.ceil(num/len(ks)))
    for k in ks:
        x=filt(denoise(rd(k)),lo,hi);e=env(x,18);pk,_=find_peaks(e,distance=int(gap*SR),prominence=np.percentile(e,90)*.35)
        for p in pk:
            a=p-int(.055*SR);b=a+int(L*SR)
            if a<0 or b>len(x): continue
            y=x[a:b].copy();ey=env(y,18);late=ey[int(.2*SR):].max()/ey.max()   # (the next foot isn't in it)
            y*=np.minimum(1,np.arange(len(y))/(.012*SR))*np.minimum(1,(len(y)-np.arange(len(y)))/(.2*SR))
            crest=np.abs(y).max()/np.sqrt((y*y).mean());C.append((late,crest,20*np.log10(ey.max()),y,k))
    # (a run of them one after another, as they were run: the steadiest stretch in each recording)
    T=[]
    for k in ks:
        c=[d for d in C if d[4]==k];m=min(per,len(c));lv=np.array([d[2] for d in c]);la=np.array([d[0] for d in c])
        b=min(range(len(c)-m+1),key=lambda i:lv[i:i+m].std()+6*la[i:i+m].mean());T+=c[b:b+m]
    T=T[:num];print('  steps',ks,'found',len(C),'kept',len(T),'crest %.1f'%np.mean([c[1] for c in T]))
    return [touch(c[3]) for c in T]
def touch(y,over=6,ms=4):
    # the front of a step held to so much over its body, so it lands and doesn't click
    e=env(y,ms);r=np.sqrt((y*y).mean());g=np.minimum(1,(r*10**(over/20)/e)**.75);w=np.hanning(int(SR*.004)|1);y=y*np.convolve(np.pad(g,len(w)//2,'edge'),w/w.sum(),'valid');return y/np.sqrt((y*y).mean())*.06
def runs(k,a,b,lo=110,hi=9000,dn=.25):
    y=filt(denoise(rd(k),floor=dn),lo,hi)[int(a*SR):int(b*SR)];y=soft(y,.2)
    # (a twig snapping once in the loop is heard every time it comes round: what is bright and sudden is held to what the rest of it does)
    for f,q in((2500,85),(5000,80)): h=filt(y,f);e=env(h,5);g=np.minimum(1,np.percentile(e,q)/e);w=np.hanning(129);y=y-h+h*np.convolve(np.pad(g,64,'edge'),w/w.sum(),'valid')
    return y/np.sqrt((y*y).mean())*.06
def soft(y,q=.35):
    e=env(y,6);g=np.minimum(1,(np.percentile(e,88)/e))**q;y=y*np.convolve(np.pad(g,64,'edge'),np.ones(129)/129,'valid');y=y/np.sqrt((y*y).mean())*.06;c=.42;return np.where(np.abs(y)>c,np.sign(y)*(c+(1-c)*np.tanh((np.abs(y)-c)/(1-c))),y)
def loop(k,a,b,x=.6,lo=60,hi=None,rms=.08,flat=0,dn=0):
    y=rd(k) if not dn else denoise(rd(k),floor=dn);y=filt(y,lo,hi);n=int((b-a)*SR);m=int(x*SR);y=y[int(a*SR):int(a*SR)+n+m]
    if flat: e=env(y,400);y=y*(np.median(e)/e)**flat
    t=np.linspace(0,1,m);z=y[:n].copy();z[:m]=y[:m]*np.sqrt(t)+y[n:n+m]*np.sqrt(1-t);return z/np.sqrt((z*z).mean())*rms
def bit(k,a,b,lo=80,hi=None,pk=None,rms=.08,fi=.02,fo=.15,dn=0):
    y=rd(k) if not dn else denoise(rd(k),floor=dn);y=filt(y,lo,hi)[int(a*SR):int(b*SR)].copy();n=len(y);y*=np.minimum(1,np.arange(n)/(fi*SR))*np.minimum(1,(n-np.arange(n))/(fo*SR));return y/np.sqrt((y*y).mean())*rms
B=[]
def put(name,xs,src): 
    for i,x in enumerate(xs if isinstance(xs,list) else [xs]): B.append((name,x,src))
F=lambda name,ks,lo,hi,num=24,**k: put('feet:'+name,steps(ks,lo,hi,num,**k),ks)
F('grass',['395564','395562'],110,9000)
F('dirt',['319225','319224','395562'],110,8000)
F('gravel',['137743','394859'],70,9000)
F('woods',['264470','395564'],70,8000)
F('paved',['257700','398418'],120,5000)
F('track',['278927','278925'],60,4500)
F('mud',['48248','30934'],60,6000)
put('murmur',loop('354057',.8,8.6,.6,90,7000,flat=.5),['354057'])
put('murmur',loop('354058',.7,8.7,.6,90,7000,flat=.5),['354058'])
put('cheer',loop('346689',5,15,1,140,8000,flat=.5),['346689'])
put('cheer',loop('346685',4.2,15,1,140,8000,flat=.5),['346685'])
put('claps',loop('198320',1.5,10.5,.8,150,10000,flat=.6),['198320'])
# someone shaking a cowbell by its strap, three goes at it
put('bell',[touch(bit('231275',a,b,300,9000,fi=.05,fo=.5),9) for a,b in[(1.6,5.2),(7.6,11.2),(12.6,16.2)]],['231275'])
# a shout through a bullhorn: nothing low, nothing high, a hard honk in the middle, driven till it breaks up; and it comes back off the trees
def horn(parts,gap,hard,lo,mid):
    y=np.concatenate([np.r_[p,np.zeros(int(gap*SR))] for p in parts]+[np.zeros(int(.35*SR))]);y=filt(y,lo,3400,4);y=np.tanh(y/np.abs(y).max()*hard);y=filt(y+mid*filt(y,1100,1900),lo-40,4200,4);o=y.copy()
    for t,v in((.09,.16),(.21,.1)): k=int(t*SR);o[k:]+=v*filt(y,None,1800)[:-k]
    return o/np.sqrt((o*o).mean())*.08
_go=bit('241581',0,.72,150,None,fi=.005,fo=.05);_go=np.interp(np.arange(0,len(_go)-1,.94),np.arange(len(_go)),_go);_h=[bit('328842',a,b,200,None,fi=.02,fo=.08,dn=.1) for a,b in[(.7,1.4),(2.75,3.5)]]
put('horn',[horn(_h,.18,5,520,.9),horn([_h[0],_go],.15,3.5,450,.7)],['241581','328842'])
put('air',loop('341267',.3,15,2,45,9000,flat=.4),['341267'])
put('wind',loop('180328',.3,7,1,40,2500,flat=.5),['180328'])
put('rain',[loop('414393',.5,12.5,1.5,150,9000,flat=.6),loop('192439',1,10,1.5,250,9000,flat=.8)],['414393','192439'])
put('gun',bit('404816',.09,2.6,70,None,fi=.004,fo=.8,dn=.3,rms=.05),['404816'])
put('birds',[bit('245703',1.2,3.4,2500,None,fi=.2,fo=.3,dn=.1),bit('245703',8,10.5,2500,None,fi=.2,fo=.3,dn=.1),bit('410959',4.6,8.5,2000,None,fi=.6,fo=.8,dn=.2)],['245703','410959'])
# breathing: out and in, a cycle at a time
put('breath',[bit('202271',a,b,250,9000,fi=.06,fo=.1,dn=.12) for a,b in[(.55,1.95),(2.1,3.7),(3.8,5.1),(5.15,6.3),(7.75,8.9)]],['202271'])
put('pant',[bit('345464',a,a+.95,250,9000,fi=.04,fo=.08,dn=.12) for a in(.35,1.3,2.25,3.2,4.65,5.6)],['345464'])

# and at the very end of it: a man out of breath, each breath whole
put('hard',[bit('163383',a,b,180,8000,fi=.07,fo=.12,dn=.12) for a,b in[(.12,1.2),(1.2,2.08),(2.08,2.92),(2.92,3.8)]]+[bit('367321',a,b,180,8000,fi=.06,fo=.2,dn=.2) for a,b in[(1.72,2.65),(3.92,4.95),(6.1,7.35)]],['163383','367321'])

put('run:grass',[runs('395564',.6,9),runs('395562',.5,6.5)],['395564','395562'])
put('run:dirt',[runs('319225',1,8.5),runs('319224',.6,6.5)],['319225','319224'])
put('run:gravel',[runs('137743',.4,6),runs('394859',1,6.5)],['137743','394859'])
put('run:woods',[runs('264470',1,7),runs('321671',2,7)],['264470','321671'])
put('run:paved',[touch(touch(runs('398418',8.5,18,200,7000),4,8),4,4),touch(touch(runs('257700',.1,6.1,120,6000),3,10),3,4)],['398418','257700'])
put('run:track',[runs('278927',3,9)],['278927'])
S=[];J={};t=0;pad=np.zeros(int(.06*SR));src={}
for name,x,s in B:
    S+=[pad,x];t+=len(pad);J.setdefault(name,[]).append([round(t/SR,5),round(len(x)/SR,5)]);t+=len(x);src[name]=sorted(set(src.get(name,[]))|set(s))
S=np.concatenate(S+[pad]);print('peak',np.abs(S).max(),'secs',len(S)/SR);S=np.clip(S*.7,-1,1)
sf.write(f'{OUT}/race.wav',S,SR);subprocess.run(['ffmpeg','-loglevel','error','-y','-i',f'{OUT}/race.wav','-ac','1','-b:a','96k',f'{OUT}/race.mp3'],check=True)
json.dump({'rate':SR,'at':J,'from':src},open(f'{OUT}/race.json','w'));print(os.path.getsize(f'{OUT}/race.mp3'),{k:len(v) for k,v in J.items()})
