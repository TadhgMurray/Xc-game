# New music for Harrier, three ways, each one tune in three places (menu, race, last 400) and an ending for the line: played from single
# notes of real instruments, all public domain (CREDITS.md), and written here. Not in the game: for the owner to hear first.
#   python3 band.py <folder with wav/, the notes by number> <out folder> [chase,drumline,night] [menu,race,last,end] [bars]
import numpy as np,json,sys,os
import soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly,fftconvolve
from math import gcd
SR=44100;SRC=sys.argv[1] if len(sys.argv)>1 else '.';R=np.random.default_rng(5);USED={}
I=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'inst.json')));cache={};last={}  # (each note: its label, how far off it, where it begins)
def raw(s):
    if s['id'] not in cache:
        x,r=sf.read(f"{SRC}/wav/{s['id']}.wav",always_2d=True,dtype='float64');x=x.mean(1);g=gcd(r,SR);x=resample_poly(x,SR//g,r//g) if r!=SR else x
        x=x[max(0,int((s['on']-.006)*SR)):int((s['on']+9)*SR)];x=x-x.mean();n=int(.45*SR);cache[s['id']]=x/(np.sqrt((x[:n]**2).mean())+1e-9)*.1
    return cache[s['id']]
def filt(x,lo=None,hi=None,n=2):
    if lo: x=sosfilt(butter(n,lo,'hp',fs=SR,output='sos'),x)
    if hi and hi<SR/2: x=sosfilt(butter(n,hi,'lp',fs=SR,output='sos'),x)
    return x
def note(inst,m,vel,dur=None,rel=.12):
    # the nearest note there is, another take of it than the last time, brought to pitch (never more than a few half steps)
    # (a take labeled one note and out of tune with it is left alone when there's a truer one)
    L=[s for s in I[inst] if s['m'] is not None and s['use']];d=min(abs(s['at']-m) for s in L);C=[s for s in L if abs(s['at']-m)<d+.7];C=[s for s in C if s['id']!=last.get(inst)] or C
    s=C[R.integers(len(C))];last[inst]=s['id'];USED.setdefault(s['id'],set()).add(inst);x=raw(s);k=2**((m-s['at'])/12);y=np.interp(np.arange(0,len(x)-1,k),np.arange(len(x)),x)
    if dur:
        n=int(dur*SR);r=int(rel*SR)
        if len(y)>n+r: y=y[:n+r].copy();y[n:]*=np.linspace(1,0,r)**1.5
    return filt(y,None,1500+9000*vel)*vel**1.4
def timp(m,vel): return note('Timpani',(m-43)%12+43,vel)
def hit(inst,i,vel): s=I[inst][i];USED.setdefault(s['id'],set()).add(inst);return raw(s)*vel**1.4
hz=lambda m:440*2**((m-69)/12)
def synth(m,dur,vel,bright=.5,att=.01,rel=.15,wide=.09,decay=None):
    # a few slightly different strings of overtones, so nothing folds back
    n=int((dur+rel)*SR);t=np.arange(n)/SR;y=np.zeros((n,2))
    for j,c in enumerate((-1,0,1)):
        f=hz(m+c*wide);ph=R.random()*6.28
        for h in range(1,int(min(40,9000/f))+1):
            a=1/h*np.exp(-(h*f)/(500+5000*bright))*(np.exp(-t*(decay*(1+h*.35))) if decay else 1);v=a*np.sin(2*np.pi*f*h*t+ph*h);y[:,0]+=v*(1-.35*c);y[:,1]+=v*(1+.35*c)
    e=np.minimum(1,t/att)*np.minimum(1,(dur+rel-t)/rel)**1.5;return y*e[:,None]*vel*.05
def bdrum(vel,f0=105,f1=48,L=.34):
    t=np.arange(int(L*SR))/SR;f=f1+(f0-f1)*np.exp(-t/.035);y=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.11)+.5*np.sin(2*np.pi*np.cumsum(f*2.7)/SR)*np.exp(-t/.05);return y*vel*.5   # (its upper half is what a phone plays of it)
class Mix:
    def __init__(s,secs): s.n=int((secs+4)*SR);s.dry=np.zeros((s.n,2));s.wet=np.zeros((s.n,2));s.pump=np.ones(s.n)
    def put(s,y,t,g=1,pan=0,wet=.25,duck=0):
        a=max(0,int((t+R.normal(0,.004))*SR));
        if y.ndim==1: y=np.c_[y*np.sqrt((1-pan)/2),y*np.sqrt((1+pan)/2)]*1.2
        y=y[:max(0,s.n-a)]*g
        if duck: y=y*(1-duck+duck*s.pump[a:a+len(y)])[:,None]
        s.dry[a:a+len(y)]+=y;s.wet[a:a+len(y)]+=y*wet
    def out(s,rev=1.5,build=None): # build: from how many dB down, over how many seconds
        n=int(rev*1.3*SR);t=np.arange(n)/SR;h=np.stack([filt(R.normal(size=n)*np.exp(-t*6.9/rev)*np.minimum(1,t/.02),250,5200) for _ in(0,1)],1);h/=np.sqrt((h*h).sum(0))
        w=np.stack([fftconvolve(s.wet[:,c],h[:,c])[:s.n] for c in(0,1)],1);x=s.dry+w*.9;x=np.stack([filt(x[:,c],45) for c in(0,1)],1)
        # held together: the loud parts let the soft ones be heard
        e=np.sqrt(fftconvolve((x**2).mean(1),np.hanning(int(.12*SR))/np.hanning(int(.12*SR)).sum(),'same').clip(0)+1e-10);r=np.sqrt((x**2).mean());g=np.minimum(1.6,(r*1.1/e)**.4);x*=g[:,None];x=x*10**(np.interp(np.arange(s.n)/SR,[0,build[1]],[-build[0],0])/20)[:,None] if build else x;x=x/np.sqrt((x**2).mean())*.1;return np.tanh(x*1.15)/1.15
def tri(root,minor): return [root,root+(3 if minor else 4),root+7]
def spread(ch,lo): # the chord's notes from lo up
    return sorted({p for c in ch for p in range(c%12,109,12) if p>=lo})
def line(mx,T,B,at,inst,up=0,vel=.7,g=1,pan=0,legato=1.02,wet=.35,**k):
    for b,d,m in T:
        if m is not None: mx.put(note(inst,m+up,vel*(1.06 if b%4==0 else .97),d*B*legato),at+b*B,g,pan,wet,**k)
def tune(rows): # bars of (note, beats)
    o=[];b=0
    for m,d in rows: o.append((b,d,m));b+=d
    return o

# ---- 1. Chase: an orchestra on the move. D minor
CH=[(50,1),(46,0),(53,0),(48,0),(50,1),(46,0),(48,0),(50,1)]
CT=tune([(62,1.5),(65,.5),(69,2),(70,1.5),(69,.5),(65,2),(72,1.5),(69,.5),(65,1),(67,1),(67,3),(64,1),(62,1.5),(65,.5),(69,2),(74,1.5),(72,.5),(70,1),(69,1),(67,1),(69,1),(70,1),(72,1),(69,4)])
def chase(sc,bars):
    B=60/{'menu':92,'race':146,'last':154,'end':154}[sc];mx=Mix(bars*4*B)
    if sc=='end': # the line: up to the home chord, major, and held
        for t,r,mi,d in((0,46,0,2),(2,48,0,2),(4,50,0,7)):
            for i,m in enumerate(spread(tri(r,mi),50)[:7]):
                mx.put(note('Trumpet - sustain' if m>=62 else 'Tenor Trombone - sustain',m,.75,d*B*.97,.5),t*B,.42,(-.3,.3)[i&1],.5)
                mx.put(note('Violin Section - tremolo' if m>=66 else 'Cello Section - tremolo',m+12*(m<62),.7,d*B,.5),t*B,.55,(.5,-.5)[i&1],.5)
            mx.put(note('Tuba - sustain',r-12,.8,d*B),t*B,.7);mx.put(timp(r,.9),t*B,.8,0,.4)
        for i in range(16): mx.put(timp(38,.35+.035*i),(3+i/16)*B,.6,0,.4)
        mx.put(hit('Cymbals',5,.9),4*B,.45,.2,.4);line(mx,[(0,.75,74),(1,.75,77),(2,1,76),(3,1,79),(4,7,78)],B,0,'F Horn - staccato' if 0 else 'Trumpet - vibrato sustain',0,.85,.75);return mx.out(1.9)
    k={'menu':0,'race':1,'last':2}[sc]
    for b in range(bars):
        t0=b*4*B;r,mi=CH[b%8];sec=b//8 if sc!='menu' else 0;key=2 if sc=='last' and sec>=2 else 0;r+=key;ch=tri(r,mi);hi=spread(ch,62)
        if sc=='menu':
            for i in range(8): mx.put(note('Harp',[hi[0],hi[1],hi[2],hi[3],hi[4],hi[3],hi[2],hi[1]][i]-12*(i==0),.55 if i else .7),t0+i*B/2,.75,-.3+.08*i,.5)
            for m in ch: mx.put(note('Cello Section - vibrato sustain' if m<56 else 'Viola Section - vibrato sustain',m,.5,4*B,.6),t0,.3,(m%5-2)*.2,.6)
            for i in(0,2.5): mx.put(note('Cello Section - tight pizzicato',r-(12 if r>48 else 0),.55),t0+i*B,.7,.2,.4)
            continue
        full=sc=='last' or b>=8
        # the strings' running figure: low then high, leaning on 1, the and of 2, and 4
        P=[0,0,2,0,1,0,2,0,3,0,2,0,1,0,2,1] if b%2==0 else [0,0,2,0,1,0,2,0,3,2,3,2,1,2,3,4]
        for i in range(16):
            a=1 if i in(0,6,12) else .62+.1*(i%2==0)
            if b<4 and sc=='race' and i%2: continue
            m=spread(ch,50)[P[i]];mx.put(note('Cello Section - spiccato',m,.75*a),t0+i*B/4,.72,.25,.22)
            if full or b>=4: mx.put(note('Violin Section - spiccato' if i%2==0 else 'Viola Section - spiccato',spread(ch,62)[P[i]],.7*a),t0+i*B/4,.62,-.35,.25)
        for i in((0,1.5,3) if not full else (0,.5,1.5,2,3,3.5)):
            mx.put(note('Tuba - staccato',r-12,.75),t0+i*B,.5,.1,.2);mx.put(note('Cello Section - tight pizzicato',r-12,.8),t0+i*B,.7,.1,.2)
        for i in((0,3) if not full else (0,1.5,3,3.5)): mx.put(timp(r,.7+.15*(i==0)),t0+i*B,.5,0,.3)
        if b>=4 or sc=='last':
            for i in range(8): mx.put(hit('HHAT',0,.36 if i%2 else .5),t0+i*B/2,.24,.4,.1)
            for i in(1,3): mx.put(hit('SNARE',2,.7),t0+i*B,.35,-.1,.3)
        if full:
            for i,m in enumerate(spread(ch,57)[:3]): mx.put(note('Tenor Trombone - staccato',m,.75),t0,.4,(i-1)*.3,.35);mx.put(note('Tenor Trombone - staccato',m,.65),t0+1.5*B,.35,(i-1)*.3,.35)
        if sc=='last':
            for i in range(16): mx.put(hit('SNARE',2,.25+.2*(i%4==0)+.012*i*(b%4==3)),t0+i*B/4,.24,-.15,.25)
            for i,m in enumerate(spread(ch,74)[:3]): mx.put(note('Violin Section - tremolo',m,.6,4*B,.2),t0,.32,(i-1)*.5,.45)
        if b%8==0 and b: mx.put(hit('Cymbals',5,.8),t0,.3,.2,.4)
        if b%8==7: # into the next eight
            for i in range(8): mx.put(timp(38,.35+.07*i),t0+(3+i/8)*B,.45,0,.4)
    if sc=='menu':
        for r in range(0,bars,16):
            line(mx,CT,B,(r+8)*4*B if bars>=16 else (r+4)*4*B,'Flute - vibrato sustain',12,.6,.6,.1,wet=.6)
    elif sc=='race':
        for s in range(8,bars,8): line(mx,CT,B,s*4*B,'F Horn - muted sustain' if s%16==8 else 'Tenor Trombone - vibrato sustain',0,.8,.95,.15);line(mx,CT,B,s*4*B,'Violin Section - pizzicato',12,.7,.5,-.2)
        for b in range(4,8): mx.put(note('Viola Section - vibrato sustain',[69,70,72,72][b-4],.55,4*B,.3),b*4*B,.6,-.1,.5)
    else:
        for s in range(0,bars,8):
            u=2 if s>=16 else 0
            line(mx,CT,B,s*4*B,'Trumpet - vibrato sustain',u+(12 if s>=16 else 0),.85,.72,.15);line(mx,CT,B,s*4*B,'Tenor Trombone - vibrato sustain',u,.8,.7,-.15)
    return mx.out(1.8 if sc=='menu' else 1.3,(5,bars*4*B*.7) if sc=='last' else None)

# ---- 2. Drumline: a school band on the infield. B flat
DH=[(46,0),(51,0),(53,0),(46,0),(55,1),(51,0),(53,0),(53,0)]
DT=tune([(70,1),(70,.5),(72,.5),(74,1.5),(77,.5),(75,1),(74,.5),(72,.5),(70,2),(69,1),(72,1),(77,1.5),(75,.5),(74,3),(None,1),(74,1),(79,1),(77,.5),(74,.5),(70,1),(67,1),(70,1),(75,1.5),(74,.5),(72,1),(69,.5),(72,.5),(77,2),(77,.5),(None,.5),(77,.5),(None,.5),(77,1.5),(None,.5)])
CAD=[[9,0,2,3,8,0,2,2,3,2,8,2,3,2,8,0],[9,2,2,8,2,2,8,2,2,8,2,2,9,0,8,8],[9,0,2,3,8,0,2,2,3,2,8,2,3,2,8,0],[9,2,8,2,9,2,8,2,8,8,3,3,9,3,9,3]]
def drumline(sc,bars):
    B=60/{'menu':104,'race':138,'last':150,'end':150}[sc];mx=Mix(bars*4*B)
    def snare(t,v,g=1): mx.put(hit('Snare',(9,11,7,3,6)[min(4,int(v*5))],.35+.65*v),t,.5*g,-.12,.22);mx.put(hit('Snare',(9,11,7,3,6)[min(4,int(v*5))],.35+.6*v),t+.009,.3*g,.35,.22)
    if sc=='end':
        for t,r,mi,d in((0,51,0,1),(1,53,0,1),(2,58,0,.5),(3,58,0,.5),(4,58,0,6)):
            for i,m in enumerate(spread(tri(r,mi),53)[:7]): mx.put(note('Trumpet - sustain' if m>=62 else 'Tenor Trombone - sustain',m,.8,d*B*.9,.35),t*B,.5,(-.35,.35)[i&1],.4)
            mx.put(note('Tuba - sustain',r-24 if r>53 else r-12,.85,d*B),t*B,.8);mx.put(bdrum(.9),t*B,.6,0,.3);snare(t*B,.95)
        for i in range(24): snare((4+i/6)*B,.25+.03*i,.8)
        for t in(4,8): mx.put(hit('Cymbals',7,.85),t*B,.4,.2,.4)
        snare(8*B,1);mx.put(bdrum(1),8*B,.7,0,.3);return mx.out(1.5)
    for b in range(bars):
        t0=b*4*B;r,mi=DH[b%8];key=2 if sc=='last' and b>=16 else 0;r+=key;ch=tri(r,mi)
        if sc=='menu':
            for i in range(4): mx.put(note('Bassoon - vibrato sustain' if 0 else 'Tuba - staccato',(r-12) if i%2==0 else r-5,.5),t0+i*B,.5,0,.3) if i%2==0 else [mx.put(note('Marimba',m,.55),t0+i*B,.5,(m%3-1)*.4,.35) for m in spread(ch,60)[:3]]
            for i in(.5,1.5,2.5,3.5): mx.put(note('Marimba',spread(ch,60)[int(i)%3+1],.45),t0+i*B,.4,.3,.35)
            for i,v in enumerate(CAD[b%4]):
                if v: mx.put(hit('Snare',9,.25+.03*v),t0+i*B/4,.18,-.1,.25)
            continue
        only=sc=='race' and b<4;full=sc=='last' or b>=8
        for i,v in enumerate(CAD[b%4]):
            if v: snare(t0+i*B/4,v/10*(.9 if only else .8),1 if only else .72)
            if sc=='last' and b%4==3 and i>=8: snare(t0+(i+.5)*B/4,.4,.7)
        for i,f in((0,48),(1.5,62),(2,48),(3,55),(3.5,70)) if b%2 else ((0,48),(2,48),(2.75,62),(3,70)): mx.put(bdrum(.85,f*2.3,f),t0+i*B,.5,(f-58)/40,.25)
        if b%4==0: mx.put(hit('Cymbals',6,.7),t0,.22,.3,.3)
        for i in(1,3): mx.put(hit('HHAT',0,.6),t0+i*B,.25,.4,.15)
        if only: continue
        for i in((0,1.5,2,3) if b%2==0 else (0,.75,1.5,2.5,3.5)): mx.put(note('Tuba - staccato',(r-12 if r>50 else r) if i!=3 else r-5,.8),t0+i*B,.8,0,.2)
        for i in((.5,1.5,2.75) if b%2==0 else (.5,2,3)):
            for j,m in enumerate(spread(ch,57)[:3]): mx.put(note('Tenor Trombone - staccato',m,.75),t0+i*B,.42,(j-1)*.3,.3)
        if full:
            for i in range(8): mx.put(note('Clarinet - staccato',spread(ch,70)[(0,1,2,1,3,2,1,2)[i]],.6),t0+i*B/2,.4,-.4,.3)
    if sc=='menu': line(mx,DT,B,(bars-8)*4*B,'Clarinet - long sustain',0,.6,.65,.1,.9,.5)
    for s in range(8 if sc=='race' else 0,bars if sc!='menu' else 0,8):
        u=2 if sc=='last' and s>=16 else 0
        line(mx,DT,B,s*4*B,'Trumpet - vibrato sustain',u,.85,.8,.15,.88);line(mx,DT,B,s*4*B,'F Horn - muted sustain',u-12,.8,.7,-.2,.9)
        if sc=='last': line(mx,DT,B,s*4*B,'Flute - staccato',u+12,.8,.45,.3,.9)
    return mx.out(1.5 if sc=='menu' else 1.05,(5,bars*4*B*.7) if sc=='last' else None)

# ---- 3. Night run: piano over a warm electric pulse. A minor
NH=[(57,1),(53,0),(48,0),(55,0),(57,1),(53,0),(48,0),(55,0)]
NT=tune([(76,1.5),(74,.5),(72,1),(76,1),(69,2),(72,2),(79,1.5),(76,.5),(74,1),(72,1),(74,3),(71,1),(76,1.5),(74,.5),(72,1),(76,1),(81,2),(79,1),(77,1),(79,1.5),(76,.5),(72,1),(74,1),(74,2),(71,2)])
def night(sc,bars):
    B=60/{'menu':84,'race':124,'last':132,'end':132}[sc];mx=Mix(bars*4*B);Pn='Piano Skamos66'
    kicks=[]
    if sc=='last' or sc=='race': kicks=[(b*4+i)*B for b in range(bars) for i in range(4) if sc=='last' or b>=4]
    for t in kicks: a=int(t*SR);n=int(.32*SR);mx.pump[a:a+n]=np.minimum(mx.pump[a:a+n],np.linspace(.25,1,n)**.8)[:len(mx.pump[a:a+n])]
    if sc=='end':
        for t,r,mi,d in((0,53,0,2),(2,55,0,2),(4,60,0,7)):
            for m in spread(tri(r,mi),52)[:6]: mx.put(synth(m,d*B,.7,.45,.03,.6),t*B,.5,0,.4)
            for i,m in enumerate(spread(tri(r,mi),60)[:5]): mx.put(note(Pn,m,.85),(t+i*.06)*B,.7,0,.5)
            mx.put(synth(r-24,d*B,.9,.3),t*B,.9,0,.1);mx.put(bdrum(.9),t*B,.7)
        mx.put(hit('Cymbals',5,.8),4*B,.35,.2,.5);line(mx,[(0,1,81),(1,1,79),(2,1,79),(3,1,83),(4,6,84)],B,0,Pn,0,.9,.8);return mx.out(2.4)
    for b in range(bars):
        t0=b*4*B;r,mi=NH[b%8];lift=sc=='last' and b>=16;r+=2*lift;ch=tri(r,mi);hi=spread(ch,64)
        for m in spread(ch,55)[:4]: mx.put(synth(m,4*B,.55,.12 if sc=='menu' else .2+.02*min(b,10),.4 if sc=='menu' else .03,.4),t0,.5 if sc!='menu' else .42,0,.5,.8*(sc!='menu'))
        if sc=='menu':
            for i,q in enumerate((0,1,2,3,2,1,2,1)): mx.put(note(Pn,hi[q],.5+.1*(i==0)),t0+i*B/2,.6,.1,.5)
            mx.put(note(Pn,r-12,.6),t0,.7,-.2,.4);continue
        for i in range(16): # the pulse: short, plucked, opening up as it goes
            if sc=='race' and b<2 and i%2: continue
            o=min(1,(b+2)/14) if sc=='race' else 1;mx.put(synth(hi[(0,2,1,3,2,1,3,2,0,2,1,4,2,3,1,2)[i]],B*.22,.8*(1 if i%4==0 else .7),.25+.55*o,.004,.12,.07,5),t0+i*B/4,.85,(-.3,.3)[i&1],.3,.3)
        for i in((0,.75,1.5,2.5,3.25) if b>=2 or sc=='last' else (0,2.5)): mx.put(synth(r-24 if r>52 else r-12,B*.5,.9,.32,.006,.08,.03),t0+i*B,.95,0,.05,.5)
        for i in range(4):
            if (b*4+i)*B in kicks: mx.put(bdrum(.85,130,50,.26),t0+i*B,.62,0,.06)
        if b>=4 or sc=='last':
            for i in range(4): mx.put(hit('HHAT',2 if i==3 else 0,.5),t0+(i+.5)*B,.3,.3,.12)
            for i in range(16): mx.put(hit('Maraca',i%3,.4+.2*(i%4==2)),t0+i*B/4,.2,-.4,.1)
        if b>=8 or sc=='last':
            for i in(1,3): mx.put(hit('SNARE',0,.7),t0+i*B,.42,0,.35)
            for i in(0,1.5,3): mx.put(note('Marimba',hi[1]+12*(i==3),.6),t0+i*B,.42,.45,.4)
        if sc=='last':
            for m in spread(ch,76)[:2]: mx.put(note('Violin Section - tremolo',m,.55,4*B,.2),t0,.32,.3,.5,.4)
        if b%8==0 and b: mx.put(hit('CRASH',0,.7),t0,.3,.2,.4)
    for s in range(4 if sc=='menu' else 8 if sc=='race' else 0,bars,8):
        u=2 if sc=='last' and s>=16 else 0;T=[x for x in NT if s+x[0]/4<bars];line(mx,T,B,s*4*B,Pn,u,.75 if sc=='menu' else .9,.9,0,1.3,.5)
        if sc!='menu':
            for bb,d,m in T: mx.put(synth(m+u-12*(sc=='race'),d*B*.95,.75,.35,.02,.2,.06),(s*4+bb)*B,.55,0,.4,.3)
    return mx.out(2.2 if sc=='menu' else 1.4,(5,bars*4*B*.7) if sc=='last' else None)

BPM={'chase':(92,146,154),'drumline':(104,138,150),'night':(84,124,132)}
if __name__=='__main__':
    # which takes are true to their label, and where they really sit
    for g,L in I.items():
        for s in L: s['use']=abs(s['cent'])<=45;s['at']=(s['m'] or 0)+(12 if g=='Glockenspiel' or g=='Piano Meg' else 0)+s['cent']/100
        if g=='Timpani':
            for s in L: s['at']=s['m']+.5;s['use']=s['pk']>.1   # (measured: all of them half a step over)
        if not any(s['use'] for s in L):
            for s in L: s['use']=True;s['at']=s['m'] or 0
    out=sys.argv[2];os.makedirs(out,exist_ok=True);W=(sys.argv[3] if len(sys.argv)>3 else 'chase,drumline,night').split(',');SC=(sys.argv[4] if len(sys.argv)>4 else 'menu,race,last,end').split(',')
    BARS={'chase':(12,24,24,3),'drumline':(12,20,24,3),'night':(12,16,24,3)}
    for w in W:
        for sc in SC:
            n=int(sys.argv[5]) if len(sys.argv)>5 else BARS[w][('menu','race','last','end').index(sc)];y=globals()[w](sc,n);sf.write(f'{out}/{w}-{sc}.wav',y,SR);print(w,sc,'%.1f s'%(len(y)/SR),'peak %.2f'%np.abs(y).max(),flush=True)
    json.dump({w:{sc:240/b for sc,b in zip(('menu','race','last'),BPM[w])} for w in BPM},open(f'{out}/bars.json','w'))
    J=f'{out}/used.json';u=json.load(open(J)) if os.path.exists(J) else {}
    for k,v in USED.items(): u[k]=sorted(set(u.get(k,[]))|v)
    json.dump(u,open(J,'w'))
