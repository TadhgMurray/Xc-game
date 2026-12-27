# Harrier's music, six songs: each a menu's part, pieces of a race eight bars long that band.js puts together as the race goes, the last 400 and
# an ending for the line. Played from single notes of real instruments, all public domain (CREDITS.md), and written here. The game's mp3s are these
# through ffmpeg: -b:a 96k, the tunes (t1 to t6) -ac 1 -b:a 64k.
#   python3 band.py <folder with wav/, the notes by number> <out folder> [chase,drumline,...] [menu,last,end,q1...t6] [bars]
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
        t0=b*4*B;r,mi=CH[b%8];sec=b//8 if sc!='menu' else 0;key=(0,0,2,2,3)[min(sec,4)] if sc=='last' else 0;r+=key;ch=tri(r,mi);hi=spread(ch,62)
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
            u=3 if s>=32 else 2 if s>=16 else 0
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
        t0=b*4*B;r,mi=DH[b%8];key=(3 if b>=32 else 2 if b>=16 else 0) if sc=='last' else 0;r+=key;ch=tri(r,mi)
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
        u=(3 if s>=32 else 2 if s>=16 else 0) if sc=='last' else 0
        line(mx,DT,B,s*4*B,'Trumpet - vibrato sustain',u,.85,.8,.15,.88);line(mx,DT,B,s*4*B,'F Horn - muted sustain',u-12,.8,.7,-.2,.9)
        if sc=='last': line(mx,DT,B,s*4*B,'Flute - staccato',u+12,.8,.45,.3,.9)
    return mx.out(1.5 if sc=='menu' else 1.05,(5,bars*4*B*.7) if sc=='last' else None)

# ---- 3. Night run: a plucked guitar over a warm electric pulse. A minor
NH=[(57,1),(53,0),(48,0),(55,0),(57,1),(53,0),(48,0),(55,0)]
NT=tune([(76,1.5),(74,.5),(72,1),(76,1),(69,2),(72,2),(79,1.5),(76,.5),(74,1),(72,1),(74,3),(71,1),(76,1.5),(74,.5),(72,1),(76,1),(81,2),(79,1),(77,1),(79,1.5),(76,.5),(72,1),(74,1),(74,2),(71,2)])
def night(sc,bars):
    B=60/{'menu':84,'race':124,'last':132,'end':132}[sc];mx=Mix(bars*4*B);Pn='Plucked guitar'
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
        t0=b*4*B;r,mi=NH[b%8];lift=(3 if b>=32 else 2 if b>=16 else 0) if sc=='last' else 0;r+=lift;ch=tri(r,mi);hi=spread(ch,64)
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
        u=(3 if s>=32 else 2 if s>=16 else 0) if sc=='last' else 0;T=[x for x in NT if s+x[0]/4<bars];line(mx,T,B,s*4*B,Pn,u,.75 if sc=='menu' else .9,.9,0,1.3,.5)
        if sc!='menu':
            for bb,d,m in T: mx.put(synth(m+u-12*(sc=='race'),d*B*.95,.75,.35,.02,.2,.06),(s*4+bb)*B,.55,0,.4,.3)
    return mx.out(2.2 if sc=='menu' else 1.4,(5,bars*4*B*.7) if sc=='last' else None)

# ---- the race, eight bars at a time: backings (q quiet, m middling, f full) and tunes (t) that go over any of them, as they share their
# chords, and a change of chords (x1 into x2) with its own tune. band.js puts them together, never the same way twice running
def mel(prog,scale,T,lo,hi,at=None):
    # a tune told by its steps over whatever chord it's on (0 the root, 2 the third, 4 the fifth), kept near where it was
    o=[];p=at if at is not None else (lo+hi)//2;b=0;pcs=sorted(scale)
    for i,(r,mi) in enumerate(prog):
        k=min(range(len(pcs)),key=lambda j:min((pcs[j]-r)%12,(r-pcs[j])%12))
        for d,s in T[i%len(T)]:
            if s is None: o.append((b,d,None))
            else:
                pc=(tri(r,mi)[(0,None,1,None,2)[s]] if s in(0,2,4) else pcs[(k+s)%len(pcs)])%12;C=[m for m in range(lo,hi+1) if m%12==pc];p=min(C,key=lambda m:abs(m-p));o.append((b,d,p))
            b+=d
    return o
# (the string section that has the note, or one nearest it: a note stretched far from itself stops sounding like a string)
def near(kind,m):
    d=lambda w:min((abs(s['at']-m) for s in I.get(f'{w} Section - {kind}',[]) if s['use']),default=99);return f"{min(('Cello','Viola','Violin'),key=d)} Section - {kind}"
def strings(mx,T,B,kind,up,vel,g,pan,legato,wet):
    for b,d,m in T:
        if m is not None: mx.put(note(near(kind,m+up),m+up,vel*(1.06 if b%4==0 else .97),d*B*legato),b*B,g,pan,wet)
CS=(2,4,5,7,9,10,0);CX=[(43,1),(50,1),(46,0),(53,0),(43,1),(50,1),(45,0),(45,0)]
DS=(10,0,2,3,5,7,9);DX=[(55,1),(50,1),(51,0),(46,0),(48,1),(55,1),(53,0),(53,0)]
NS=(9,11,0,2,4,5,7);NX=[(53,0),(53,0),(55,0),(55,0),(52,1),(57,1),(55,0),(55,0)]
QUARTER=[(1,None)]*4
def chase_p(k):
    B=60/146;mx=Mix(32*B);x=k[0]=='x';prog=CX if x else CH
    if k[0]=='t':
        V=lambda *a,**w:line(mx,a[0],B,0,*a[1:],**w)
        if k=='t1': V(CT,'F Horn - muted sustain',0,.8,.95,.15);V(CT,'Violin Section - pizzicato',12,.7,.5,-.2)
        if k=='t2': M=mel(CH,CS,[[(4,4)],[(2,2),(2,4)],[(3,4),(1,2)],[(2,1),(2,0)]],69,86,77);V(M,'Violin Section - tremolo',0,.7,.8,-.25,1.05,.5);strings(mx,M,B,'tremolo',-12,.65,.6,.25,1.05,.5)
        if k=='t3': M=mel(CH,CS,[[(.5,0),(.5,1),(.5,2),(.5,4),(.5,2),(.5,1),(.5,2),(.5,0)],[(1,4),(.5,2),(.5,1),(1,0),(1,None)]],74,93,81);V(M,'Flute - staccato',0,.75,.9,.2);V(M,'Violin Section - pizzicato',-12,.7,.6,-.3)
        if k=='t4': V(mel(CH,CS,[[(.5,0),(.5,0),(1,4),(2,None)],[(4,None)]],62,79,69),'Trumpet - staccato',0,.85,.85,.3);V(mel(CH,CS,[[(2,None),(.5,4),(.5,4),(1,2)],[(.5,0),(.5,2),(1.5,4),(1.5,None)]],50,65,57),'Tenor Trombone - staccato',0,.85,.8,-.3)
        if k=='t5': M=mel(CH,CS,[[(1.5,0),(.5,1),(1,2),(1,0)],[(3,4),(1,None)],[(1.5,4),(.5,2),(2,1)],[(2,0),(1,2),(1,1)]],45,62,50);V(M,'Tenor Trombone - vibrato sustain',0,.85,.9,.1);V(M,'Cello Section - vibrato sustain',0,.7,.6,-.2)
        if k=='t6': V(mel(CH,CS,[[(.75,0),(.75,2),(.5,4),(.75,4),(.75,2),(.5,1)],[(.75,2),(.75,1),(.5,0),(2,None)],[(.5,4),(.5,4),(.5,2),(.5,4),(.75,2),(.75,1),(.5,0)],[(1.5,2),(.5,1),(1,0),(1,None)]],67,88,74),'Solo Violin - spiccato',0,.85,1,.15)
        return mx
    for b in range(8):
        t0=b*4*B;r,mi=prog[b];ch=tri(r,mi);lo=spread(ch,50);hi=spread(ch,62);f=k[0]=='f';q=k[0]=='q' or k=='x1'
        P=[0,0,2,0,1,0,2,0,3,0,2,0,1,0,2,1] if b%2==0 else [0,0,2,0,1,0,2,0,3,2,3,2,1,2,3,4]
        if k=='q1':
            for i in range(8): mx.put(note('Cello Section - spiccato',lo[P[i*2]],.7 if i in(0,3,6) else .5),t0+i*B/2,.75,.2,.3)
            for i in(0,1.5,3): mx.put(note('Cello Section - tight pizzicato',r-12,.8),t0+i*B,.8,-.1,.3)
        elif k in('q2','x1'):
            for i in range(8): mx.put(note('Harp',[hi[0],hi[1],hi[2],hi[3],hi[4],hi[3],hi[2],hi[1]][i],.7 if i else .85),t0+i*B/2,.75,-.3+.08*i,.45)
            for m in ch: mx.put(note(near('tremolo',m),m,.55,4*B,.4),t0,.36,(m%5-2)*.2,.5)
            for i in(0,2): mx.put(timp(r,.6),t0+i*B,.45,0,.35)
        elif k in('m2',):
            for i in(0,.5,.75,1,1.5,1.75,2,2.5,2.75,3,3.5,3.75): mx.put(note('Cello Section - spiccato',lo[0 if i%1==0 else 2 if i%1==.5 else 1],.75 if i%1==0 else .55),t0+i*B,.75,.25,.22);mx.put(note(near('spiccato',hi[0 if i%1==0 else 1]),hi[0 if i%1==0 else 1],.65 if i%1==0 else .5),t0+i*B,.6,-.3,.25)
            for i in(0,2,3.5): mx.put(note('Tuba - staccato',r-12,.75),t0+i*B,.55,.1,.2)
            for i in range(8): mx.put(hit('Tambourine',i%3,.6 if i%2 else .4),t0+i*B/2,.2,.4,.15)
            for i in(0,2.5): mx.put(timp(r,.75),t0+i*B,.5,0,.3)
        else:
            for i in range(16):
                a=1 if i in(0,6,12) else .62+.1*(i%2==0);mx.put(note('Cello Section - spiccato',lo[P[i]],.75*a),t0+i*B/4,.72,.25,.22);mx.put(note(near('spiccato',hi[P[i]]),hi[P[i]],.7*a),t0+i*B/4,.62,-.35,.25)
            for i in((0,1.5,3) if not f else (0,.5,1.5,2,3,3.5)): mx.put(note('Tuba - staccato',r-12,.75),t0+i*B,.5,.1,.2);mx.put(note('Cello Section - tight pizzicato',r-12,.8),t0+i*B,.7,.1,.2)
            for i in((0,3) if not f else (0,1.5,3,3.5)): mx.put(timp(r,.7+.15*(i==0)),t0+i*B,.5,0,.3)
            for i in range(8): mx.put(hit('HHAT',0,.36 if i%2 else .5),t0+i*B/2,.24,.4,.1)
            for i in(1,3): mx.put(hit('SNARE',2,.7),t0+i*B,.35,-.1,.3)
        if f:
            if k=='f1':
                for i,m in enumerate(spread(ch,57)[:3]): mx.put(note('Tenor Trombone - staccato',m,.75),t0,.4,(i-1)*.3,.35);mx.put(note('Tenor Trombone - staccato',m,.65),t0+1.5*B,.35,(i-1)*.3,.35)
            else:
                for i in(0,.75,2.5):
                    for j,m in enumerate(spread(ch,62)[:3]): mx.put(note('Trumpet - staccato',m,.75),t0+i*B,.32,(j-1)*.35,.35)
                for i in range(16): mx.put(hit('SNARE',2,.25+.2*(i%4==0)+.012*i*(b%4==3)),t0+i*B/4,.2,-.15,.25)
            if b==0: mx.put(hit('Cymbals',5,.8),t0,.3,.2,.4)
        if x: # its own tune: the horn alone, then with the trumpets as it builds
            for i in range(4 if k=='x2' else 0): mx.put(timp(r,.4+.05*b),t0+(2+i/2)*B,.4,0,.4)
        if b==7 and k!='q1' and k!='q2':
            for i in range(8): mx.put(timp(45 if x else 38,.35+.07*i),t0+(3+i/8)*B,.45,0,.4)
    if x:
        M=mel(CX,CS,[[(2,4),(2,2)],[(3,4),(1,2)],[(2,2),(1,1),(1,0)],[(4,2)]],62,77,69);line(mx,M,B,0,'F Horn - muted sustain',0,.8,.9,.1)
        if k=='x2': line(mx,M,B,0,'Trumpet - vibrato sustain',0,.8,.6,-.15);line(mx,mel(CX,CS,[[(1,0),(1,2),(1,4),(1,2)]],69,86,77),B,0,'Violin Section - tremolo',0,.65,.5,-.3)
    return mx
def drumline_p(k):
    B=60/138;mx=Mix(32*B);x=k[0]=='x';prog=DX if x else DH
    def snare(t,v,g=1): mx.put(hit('Snare',(9,11,7,3,6)[min(4,int(v*5))],.35+.65*v),t,.5*g,-.12,.22);mx.put(hit('Snare',(9,11,7,3,6)[min(4,int(v*5))],.35+.6*v),t+.009,.3*g,.35,.22)
    if k[0]=='t':
        V=lambda *a,**w:line(mx,a[0],B,0,*a[1:],**w)
        if k=='t1': V(DT,'Trumpet - vibrato sustain',0,.85,.8,.15,.88);V(DT,'F Horn - muted sustain',-12,.8,.7,-.2,.9)
        if k=='t2': V(mel(DH,DS,[[(.5,0),(.5,2),(.5,4),(.5,2),(.5,1),(.5,2),(1,0)],[(.5,4),(.5,2),(.5,1),(.5,0),(1,2),(1,None)]],67,86,74),'Clarinet - staccato',0,.8,.95,-.2);V(mel(DH,DS,[[(2,None),(1,4),(1,2)],[(4,None)]],79,96,84),'Flute - staccato',0,.7,.6,.35)
        if k=='t3': V(mel(DH,DS,[[(1,4),(1,2),(.5,1),(.5,2),(1,0)],[(1.5,2),(.5,4),(2,None)]],77,94,82),'Flute - staccato',0,.8,.8,.2);V(mel(DH,DS,[[(1,4),(1,2),(.5,1),(.5,2),(1,0)],[(1.5,2),(.5,4),(2,None)]],77,94,82),'Marimba',0,.7,.7,-.2)
        if k=='t4': V(mel(DH,DS,[[(1,0),(.5,0),(.5,2),(1.5,4),(.5,2)],[(1,1),(1,2),(1.5,0),(.5,None)]],46,63,53),'Tenor Trombone - vibrato sustain',0,.9,1,.1,.88)
        if k=='t5': V(mel(DH,DS,[[(.5,4),(.5,None),(.5,4),(.5,2),(2,None)],[(4,None)]],65,82,72),'Trumpet - staccato',0,.9,.9,.3);V(mel(DH,DS,[[(2,None),(.5,2),(.5,None),(.5,1),(.5,0)],[(.5,0),(.5,0),(.5,2),(.5,4),(1,4),(1,None)]],50,67,58),'Tenor Trombone - staccato',0,.9,.8,-.3)
        if k=='t6': M=mel(DH,DS,[[(3,4),(1,2)],[(4,1)],[(2,2),(2,4)],[(3,0),(1,None)]],58,75,65);V(M,'F Horn - muted sustain',0,.8,.95,-.1,1);V(M,'Flute - vibrato sustain',12,.6,.5,.25,1)
        return mx
    for b in range(8):
        t0=b*4*B;r,mi=prog[b];ch=tri(r,mi);low=r-12 if r>50 else r;f=k[0]=='f'
        if k in('q1','q2','m1','f1','f2','x2'):
            for i,v in enumerate(CAD[b%4]):
                if v and not (k=='q2' and i%4 and v<8): snare(t0+i*B/4,v/10*(.9 if k=='q1' else .55 if k=='q2' else .8),1 if k=='q1' else .4 if k=='q2' else .72)
                if k=='f2' and b%4==3 and i>=8: snare(t0+(i+.5)*B/4,.4,.7)
        if k=='q1':
            for i in range(4): mx.put(hit('Snare',(0,1)[i%2],.7),t0+(i+.5)*B,.25,.4,.2)   # (sticks)
        if k in('q1','m1','f1','f2','x2'):
            for i,g in((0,48),(1.5,62),(2,48),(3,55),(3.5,70)) if b%2 else ((0,48),(2,48),(2.75,62),(3,70)): mx.put(bdrum(.85,g*2.3,g),t0+i*B,.5 if k!='q1' else .4,(g-58)/40,.25)
        if k in('q2','x1'):
            for i in(0,2): mx.put(note('Tuba - staccato',low if i==0 else low+7 if low<44 else low-5,.6),t0+i*B,.7,0,.25)
            for i in(.5,1,1.5,2.5,3,3.5):
                for j in((0,1) if i%1 else (2,)): mx.put(note('Marimba',spread(ch,62)[j],.55),t0+i*B,.45,.3-.3*j,.35)
            if k=='x1': mx.put(bdrum(.7),t0,.4)
        if k=='m2': # half as fast, and heavy
            mx.put(bdrum(.95),t0,.65,0,.3);mx.put(bdrum(.7),t0+1.5*B,.5,0,.3);snare(t0+2*B,1,1.2);mx.put(hit('Cymbals',6,.6),t0+2*B,.18,.3,.3)
            for i in(3,3.25,3.5,3.75) if b%2 else(3.5,): snare(t0+i*B,.5,.8)
            mx.put(note('Tuba - sustain',low,.8,3.4*B),t0,.8,0,.25)
            for j,m in enumerate(spread(ch,53)[:3]): mx.put(note('Tenor Trombone - vibrato sustain',m,.65,3.6*B,.2),t0,.4,(j-1)*.35,.4)
        if k in('m1','f1','f2','x2'):
            if b%4==0: mx.put(hit('Cymbals',6,.7),t0,.22,.3,.3)
            for i in(1,3): mx.put(hit('HHAT',0,.6),t0+i*B,.25,.4,.15)
            for i in((0,1.5,2,3) if b%2==0 else (0,.75,1.5,2.5,3.5)): mx.put(note('Tuba - staccato',low,.8),t0+i*B,.8,0,.2)
            for i in((.5,1.5,2.75) if b%2==0 else (.5,2,3)):
                for j,m in enumerate(spread(ch,57)[:3]): mx.put(note('Tenor Trombone - staccato',m,.75),t0+i*B,.42,(j-1)*.3,.3)
        if k=='f1':
            for i in range(8): mx.put(note('Clarinet - staccato',spread(ch,70)[(0,1,2,1,3,2,1,2)[i]],.6),t0+i*B/2,.4,-.4,.3)
        if k=='f2':
            for i in((0,.5,2.5) if b%2==0 else (0,1,1.5,3)):
                for j,m in enumerate(spread(ch,65)[:3]): mx.put(note('Trumpet - staccato',m,.8),t0+i*B,.36,(j-1)*.4,.3)
        if b==7 and (f or x or k=='m2'):
            for i in range(12): snare(t0+(2+i/6)*B,.25+.05*i,.8)
    if x:
        M=mel(DX,DS,[[(2,4),(2,2)],[(3,2),(1,1)],[(1,2),(1,4),(2,2)],[(3,0),(1,None)]],62,79,69);line(mx,M,B,0,'Bassoon - vibrato sustain' if k=='x1' else 'Trumpet - vibrato sustain',-12 if k=='x1' else 0,.8,.8,.1,.95)
        if k=='x2': line(mx,M,B,0,'F Horn - muted sustain',-12,.8,.7,-.2,.95)
    return mx
def night_p(k):
    B=60/124;mx=Mix(32*B);Pn='Plucked guitar';x=k[0]=='x';prog=NX if x else NH;f=k[0]=='f'
    if k[0]=='t':
        def both(T,g=.55,up=0,bright=.35):
            for bb,d,m in T:
                if m is not None: mx.put(synth(m+up,d*B*.95,.75,bright,.02,.2,.06),bb*B,g,0,.4)
        V=lambda *a,**w:line(mx,a[0],B,0,*a[1:],**w)
        if k=='t1': V(NT,Pn,0,.9,.9,0,1.3,.5);both(NT,.55,-12)
        if k=='t2': both(mel(NH,NS,[[(3,4),(1,2)],[(4,2)],[(2,4),(2,1)],[(4,0)]],64,81,72),1,0,.5)
        if k=='t3': V(mel(NH,NS,[[(.5,4),(.5,2),(.5,0),(.5,2),(.5,4),(.5,2),(1,1)],[(.5,2),(.5,1),(.5,0),(.5,2),(2,None)]],76,93,84),Pn,0,.8,1,.15,1.5,.5)
        if k=='t4': V(mel(NH,NS,[[(.75,0),(.75,2),(.5,4),(.75,2),(.75,4),(.5,2)],[(.75,1),(.75,2),(.5,0),(2,None)]],64,81,72),'Marimba',0,.8,1,-.2,1,.4)
        if k=='t5': M=mel(NH,NS,[[(2,0),(1,1),(1,2)],[(3,4),(1,2)],[(2,2),(2,1)],[(3,0),(1,None)]],52,69,60);V(M,'Bassoon - vibrato sustain',0,.8,1,.1,1.05,.5);both(M,.3,12,.25)
        if k=='t6': V(mel(NH,NS,[[(1,4),(.5,None),(.5,4),(.5,2),(.5,4),(1,None)],[(1,2),(.5,None),(.5,1),(.5,2),(.5,0),(1,None)]],72,89,79),'Violin Section - pizzicato',0,.85,1,-.15,1,.45);V(mel(NH,NS,[[(3,None),(1,0)],[(3,None),(1,2)]],84,96,88),'Marimba',-12,.7,.6,.4)
        return mx
    kick=k in('m1','m2','f1','f2','x2') or k=='q2'
    for i in range(32 if kick else 0):
        if k=='q2' and i%4: continue
        a=int(i*B*SR);n=int(.32*SR);mx.pump[a:a+n]=np.minimum(mx.pump[a:a+n],np.linspace(.25 if k!='q2' else .6,1,n)**.8)
    for b in range(8):
        t0=b*4*B;r,mi=prog[b];ch=tri(r,mi);hi=spread(ch,64)
        for m in spread(ch,55)[:4]: mx.put(synth(m,4*B,.55,.16 if k[0]=='q' else .25+(.03*b if x else 0),.05,.4),t0,.5,0,.5,.8)
        if k in('q1','x1'):
            for i,q in enumerate((0,1,2,3,2,1,2,1)): mx.put(note(Pn,hi[q],.65+.1*(i==0)),t0+i*B/2,.7,.1,.45)
            mx.put(note(Pn,r-12,.7),t0,.8,-.2,.4);mx.put(note(Pn,r-12,.6),t0+2.5*B,.6,-.2,.4)
        if k in('q2','m1','f1','f2','x2'):
            for i in range(16):
                o={'q2':.15,'m1':.55,'f1':1,'f2':1,'x2':.3+.09*b}[k];mx.put(synth(hi[(0,2,1,3,2,1,3,2,0,2,1,4,2,3,1,2)[i]],B*.22,.8*(1 if i%4==0 else .7),.25+.55*o,.004,.12,.07,5),t0+i*B/4,.85,(-.3,.3)[i&1],.3,.3)
        if k=='m2':
            for i in(.5,1.5,2,3,3.5):
                for m in hi[:3]: mx.put(note(Pn,m,.72,.3*B if i!=2 else .8*B),t0+i*B,.5,.1,.35,.3)
        if k!='q1' and k!='x1':
            for i in((0,.75,1.5,2.5,3.25) if k!='q2' else (0,2.5)): mx.put(synth(r-24 if r>52 else r-12,B*.5,.9,.32,.006,.08,.03),t0+i*B,.95,0,.05,.5)
            for i in range(4):
                if k!='q2' or i==0: mx.put(bdrum(.85,130,50,.26),t0+i*B,.62 if k!='q2' else .45,0,.06)
        if k[0]=='m' or f or k=='x2':
            for i in range(4): mx.put(hit('HHAT',2 if i==3 else 0,.5),t0+(i+.5)*B,.3,.3,.12)
            for i in range(16): mx.put(hit('Maraca',i%3,.4+.2*(i%4==2)),t0+i*B/4,.2,-.4,.1)
        if k in('m2','f1','f2'):
            for i in(1,3): mx.put(hit('SNARE',0,.7),t0+i*B,.42 if f else .32,0,.35)
        if k=='f1':
            for i in(0,1.5,3): mx.put(note('Marimba',hi[1]+12*(i==3),.6),t0+i*B,.42,.45,.4)
        if k=='f2':
            for m in spread(ch,76)[:2]: mx.put(note('Violin Section - tremolo',m,.55,4*B,.2),t0,.36,.3,.5,.4)
            for i in range(8): mx.put(hit('HHAT',0,.5),t0+(i/2+.25)*B,.2,.35,.1)
        if f and b==0: mx.put(hit('CRASH',0,.7),t0,.3,.2,.4)
        if k=='x2' and b>=6:
            for i in range(8 if b==6 else 16): mx.put(hit('SNARE',0,.3+.03*i),t0+i*(B/2 if b==6 else B/4),.3,0,.35)
    if x:
        M=mel(NX,NS,[[(3,4),(1,2)],[(2,1),(2,2)],[(3,4),(1,1)],[(4,2)]],69,86,76);line(mx,M,B,0,'Violin Section - tremolo',0,.7,.6,-.1,1.05,.5)
        for bb,d,m in M: mx.put(synth(m-12,d*B*.95,.7,.3 if k=='x1' else .5,.03,.25,.08),bb*B,.55,.1,.45)
    return mx
# ---- 4, 5 and 6: Back Roads, School Bus and First Light. Each is one bar of backing told how full to be, and its tunes; the menu's part,
# the pieces of a race, the last 400 and the ending are all made of those
GT='Plucked guitar'
def clap(mx,t,g=.5): # a few people
    for i,p in enumerate((-.4,.1,.45)): mx.put(hit('Clap',int(R.integers(len(I['Clap']))),.8),t+.006*i,g*.6,p,.3)
BA=[(43,0),(50,0),(52,1),(48,0),(43,0),(50,0),(48,0),(50,0)];BC=[(52,1),(48,0),(43,0),(50,0),(45,1),(48,0),(50,0),(50,0)];BS=(7,9,11,0,2,4,6)
UA=[(52,1),(45,0),(52,1),(45,0),(48,0),(50,0),(52,1),(47,0)];UC=[(45,1),(45,1),(52,1),(52,1),(48,0),(48,0),(47,0),(47,0)];US=(4,6,7,9,11,1,2)
LA=[(48,0),(43,0),(45,1),(53,0),(48,0),(43,0),(53,0),(55,0)];LC=[(50,1),(45,1),(53,0),(48,0),(50,1),(45,1),(53,0),(55,0)];LS=(0,2,4,5,7,9,11)
REEL=[(i*.5,.5,m) for i,m in enumerate([71,74,79,78,76,74,71,74, 69,74,78,76,74,72,69,66, 67,71,76,74,71,67,64,67, 72,76,79,81,79,76,74,72, 71,74,79,78,76,74,71,74, 69,74,78,81,78,76,74,72, 72,71,72,76,79,76,74,72, 74,78,81,78,79,None,79,None])]
RIFF=tune([(76,.75),(79,.25),(81,.5),(79,.5),(76,.5),(74,.5),(76,1), (None,1),(71,.5),(74,.5),(76,.75),(74,.25),(71,1), (76,.75),(79,.25),(81,.5),(79,.5),(83,.5),(81,.5),(79,1), (None,.5),(81,.5),(79,.5),(76,.5),(73,1),(None,1),
    (79,1.5),(76,.5),(72,1),(76,1), (78,1.5),(74,.5),(69,1),(74,1), (76,.75),(79,.25),(81,.5),(79,.5),(76,.5),(74,.5),(71,1), (75,.5),(None,.5),(78,.5),(None,.5),(83,1),(None,1)])
DAWN=tune([(67,3),(72,1),(74,3),(71,1),(76,2),(74,1),(72,1),(69,4),(67,3),(72,1),(79,3),(76,1),(77,2),(76,1),(72,1),(74,4)])
def backroads_b(mx,B,t0,b,r,mi,k):
    # a string band: a boot on the boards, upright bass, guitar. G major
    ch=tri(r,mi);hi=spread(ch,55);low=r if r<50 else r-12;f=k[0]=='f';q=k[0]=='q' or k in('x1','menu')
    if k!='q2':
        for i,m in((0,low),(2,low+7 if low+7<52 else low-5)): mx.put(note('Upright bass',m,.8,1.6*B,.1),t0+i*B,.95,0,.12)
        if b%2 and not q: mx.put(note('Upright bass',low+(4 if not mi else 3),.6,.5*B,.08),t0+3.5*B,.7,0,.12)
    if k in('q2','menu','x1'): # picked, one string at a time
        for i,j in enumerate((0,2,1,3,2,4,3,1)): mx.put(note(GT,hi[j],.85 if i==0 else .7,1.4*B),t0+i*B/2,.8,-.25,.35)
        if k=='q2': mx.put(note('Upright bass',low,.7,3.5*B,.2),t0,.8,0,.2)
    else: # a bass note, a chop, and a brush up between
        for i in range(4):
            if i%2==0: mx.put(note(GT,hi[0]-(12 if hi[0]>58 else 0),.8,1.2*B),t0+i*B,.8,-.3,.25)
            else:
                for j,m in enumerate(hi[1:5]): mx.put(note(GT,m,.8,.32*B,.06),t0+i*B+.012*j,.55,-.3,.25)
            if k!='q1':
                for j,m in enumerate(hi[4:1:-1]): mx.put(note(GT,m,.55,.3*B,.06),t0+(i+.5)*B+.009*j,.4,-.3,.25)
    if not q:
        for i in(0,2) if k!='f2' else (0,1.5,2): mx.put(bdrum(.75,120,60,.22),t0+i*B,.55,.05,.12)
        for i in range(8): mx.put(hit('Tambourine',i%3,.5 if i%2 else .35),t0+i*B/2,.2,.45,.15)
    if k in('m2','f1','f2','x2'): [clap(mx,t0+i*B,.55) for i in(1,3)]
    if k=='m2': # the fiddles sawing away underneath
        for i in range(8): mx.put(note('Solo Violin - spiccato',hi[2 if i%4 else 3]+12*(hi[2]<62),.6 if i%4 else .8),t0+i*B/2,.35,.35,.25)
    if f:
        for i in range(16): mx.put(hit('Maraca',i%3,.5 if i%4==2 else .35),t0+i*B/4,.18,.5,.1)
    if k=='f1':
        for i in range(8): mx.put(note('Flute - staccato',spread(ch,79)[(0,1,2,1)[i%4]],.55),t0+i*B/2,.3,-.45,.35)
    if k=='f2':
        for i in(.5,1.5,2.5,3.5):
            for j,m in enumerate(spread(ch,67)[:2]): mx.put(note('Solo Violin - spiccato',m,.8),t0+i*B,.4,.4-.2*j,.25)
    if k=='x2' and b>=6: [mx.put(bdrum(.5+.04*i,120,60,.2),t0+i*B/2,.45,0,.15) for i in range(8)]
def backroads_t(k):
    M=lambda T,lo,hi,P=BA:mel(P,BS,T,lo,hi)
    if k=='t1': return [(REEL,'Solo Violin - spiccato',0,.9,1,.2,1,.28),([(b+.25,d,m) for b,d,m in REEL if b%1==0 and m],'Solo Violin - spiccato',0,.6,.5,.2,1,.28)]
    if k=='t2': X=M([[(3,4),(1,2)],[(2,1),(2,2)],[(1.5,4),(.5,2),(2,0)],[(3,2),(1,None)]],69,86);return [(X,'Flute - vibrato sustain',0,.8,.9,.2,1.03,.45),(X,'Violin Section - tremolo',0,.7,.55,-.15,1.03,.45)]
    if k=='t3': return [(M([[(1,0),(.5,2),(.5,4),(1,2),(.5,1),(.5,0)],[(.5,2),(.5,4),(.5,2),(.5,1),(2,0)]],67,86),GT,0,.95,1,.15,1.3,.35)]
    if k=='t4': return [(M([[(.5,0),(.5,0),(.5,2),(.5,0),(.5,4),(.5,2),(1,0)],[(.5,2),(.5,1),(.5,0),(.5,1),(1,2),(1,None)],[(.5,4),(.5,4),(.5,2),(.5,4),(.5,1),(.5,2),(1,4)],[(1,2),(1,1),(1.5,0),(.5,None)]],60,77),'Solo Violin - spiccato',0,.95,1,.2,1,.28)]
    if k=='t5': return [(M([[(.75,4),(.25,2),(.5,4),(.5,2),(1,0),(1,2)],[(.75,1),(.25,2),(.5,1),(.5,0),(2,None)]],79,96),'Flute - staccato',0,.8,1,-.1,1,.35)]
    if k=='t6': return [(M([[(1,0),(1,2),(1,4),(1,None)],[(4,None)]],50,67),'Bassoon - vibrato sustain',0,.85,1,-.3,.9,.3),(M([[(4,None)],[(.5,4),(.5,2),(.5,4),(.5,2),(1,1),(1,0)]],74,91),'Flute - staccato',0,.8,.9,.3,1,.35)]
    X=M([[(3,2),(1,4)],[(2,4),(1,2),(1,0)],[(3,2),(1,1)],[(2,1),(2,2)]],69,86,BC);return [(X,'Flute - vibrato sustain',0,.75,.8,.1,1.03,.5)]+([(X,'Violin Section - tremolo',0,.7,.6,-.2,1.03,.45)] if k=='x2' else [])
def bus_b(mx,B,t0,b,r,mi,k):
    # an organ, an upright bass and a drum kit, all on the off beat, and horns. E minor, with a bright fourth
    ch=tri(r,mi)+[r+10];org=spread(ch,57)[:4];low=r-12 if r-12>=40 else r;f=k[0]=='f';q=k[0]=='q' or k in('x1','menu')
    if low>50: low-=12
    W=((0,0,.5),(.75,0,.2),(1.5,7,.4),(2.25,10,.2),(2.5,12,.4),(3.25,10,.2),(3.5,7,.4)) if b%2==0 else ((0,0,.5),(.75,12,.2),(1.5,10,.4),(2,7,.4),(2.75,5 if mi else 4,.2),(3,3 if mi else 4,.4),(3.5,-1 if low>41 else 7,.4))
    if k=='m2': W=((0,0,1.2),(1.5,0,.3),(2.5,7,.8),(3.5,10,.4)) if b%2==0 else ((0,0,1.2),(1.5,12,.3),(2,10,.4),(3,7,.8))
    for i,u,d in W: mx.put(note('Upright bass stopped' if k=='q1' else 'Upright bass',low+u,.9 if i==0 else .75,d*B*1.3,.06),t0+i*B,1,0,.08)
    if k in('q1','x1','menu','m2'):
        for m in org: mx.put(note('Organ A',m,.75,3.9*B,.2),t0,.2 if k=='menu' else .42,-.35,.4)
    if k not in('q1','x1','m2'):
        for i,d in(((.5,.2),(1.25,.2),(1.5,.35),(2.75,.2),(3.5,.35)) if b%2==0 else ((.5,.2),(1.5,.6),(2.75,.2),(3.25,.45))):
            for m in org: mx.put(note('Organ A',m,.85,d*B,.03),t0+i*B,.55 if k in('q2','m1') else .36 if k!='menu' else .15,-.35,.22)
    for i in((0,.75,2.5) if b%2==0 else (0,1.75,2.5,3.75)) if k!='m2' else (0,2.75): mx.put(bdrum(.85,120,55,.24),t0+i*B,.6 if not q else .38,0,.08)
    if q: [clap(mx,t0+i*B,.45) for i in(1,3)]
    elif k=='m2': mx.put(hit('SNARE',0,.8),t0+2*B,.45,.05,.3);mx.put(hit('SNARE',0,.3),t0+3.75*B,.3,.05,.2)
    else:
        for i in(1,3): mx.put(hit('SNARE',0,.75),t0+i*B,.42,.05,.2)
        if b%2: mx.put(hit('SNARE',0,.35),t0+2.25*B,.35,.05,.2)
    for i in range(16):
        if not(k=='m2' or q) or i%2==0: mx.put(hit('HHAT',2 if i==14 and b%2 and not q else 0,(.6,.3,.45,.3)[i%4]),t0+i*B/4,.25 if not q else .17,.35,.08)
    if f: [clap(mx,t0+i*B,.35) for i in(1,3)]
    if k in('f1','x2'):
        for i in((1.5,3.25) if b%2==0 else (.5,1.5,3)):
            for j,m in enumerate(spread(tri(r,mi),62)[:3]): mx.put(note('Trumpet - staccato' if j else 'Tenor Trombone - staccato',m-(12 if j==0 else 0),.85),t0+i*B,.4,(j-1)*.4,.25)
    if k=='f2': # the horns lean on it
        for j,m in enumerate(spread(tri(r,mi),62)[:3]):
            for i,d in((0,.4),(.75,2)) if b%2==0 else ((0,.4),(1,.4),(2.5,1.2)): mx.put(note('Trumpet - vibrato sustain' if j else 'Tenor Trombone - vibrato sustain',m-(12 if j==0 else 0),.75,d*B,.06),t0+i*B,.34,(j-1)*.4,.3)
        for i in(.5,1.5,2.5,3.5): mx.put(hit('Tambourine',int(i)%3,.6),t0+i*B,.22,-.4,.15)
def bus_t(k):
    M=lambda T,lo,hi,P=UA:mel(P,US,T,lo,hi)
    if k=='t1': return [(RIFF,'Organ A',0,.9,.75,-.1,.95,.25),(RIFF,'Vibraphone',0,.9,.8,.25,1.1,.3)]
    if k=='t2': return [(M([[(.75,0),(.75,2),(.5,4),(.5,None),(.5,4),(1,2)],[(.5,None),(.5,2),(.5,1),(.5,0),(2,None)]],69,88),'Vibraphone',0,.9,1,.15,1.6,.4)]
    if k=='t3': return [(M([[(1.5,4),(.5,2),(2,4)],[(1,2),(1,1),(2,0)],[(.5,None),(.5,4),(1,4),(1,2),(1,1)],[(3,0),(1,None)]],67,84),'Trumpet - vibrato sustain',0,.85,1,.15,.92,.35)]
    if k=='t4': return [(M([[(.75,0),(.75,0),(.5,2),(1,1),(1,0)],[(1.5,4),(.5,2),(1,0),(1,None)]],45,62),'Tenor Trombone - vibrato sustain',0,.9,1,-.1,.85,.25)]
    if k=='t5': return [(M([[(.25,0),(.25,1),(.5,2),(.5,4),(.5,2),(.5,None),(.5,4),(.5,2),(.5,1)],[(.5,2),(.5,None),(.25,2),(.25,1),(.5,0),(2,None)]],67,88),'Clarinet - staccato',0,.85,1,-.2,1,.3)]
    if k=='t6': return [(M([[(.5,4),(.25,None),(.25,4),(.5,2),(.5,4),(2,None)],[(4,None)]],65,82),'Trumpet - staccato',0,.9,1,.3,1,.25),(M([[(2.5,None),(.5,0),(.5,2),(.5,0)],[(.75,4),(.75,2),(.5,0),(2,None)]],50,65),'Tenor Trombone - staccato',0,.9,.9,-.3,1,.25)]
    X=M([[(1.5,4),(.5,2),(2,4)],[(1,2),(1,1),(2,0)]],69,86,UC);return [(X,'Vibraphone' if k=='x1' else 'Trumpet - vibrato sustain',0,.85,.8,.15,1.2 if k=='x1' else .92,.35)]+([(M([[(1.5,4),(.5,2),(2,4)],[(1,2),(1,1),(2,0)]],45,62,UC),'Tenor Trombone - vibrato sustain',0,.8,.6,-.2,.92,.35)] if k=='x2' else [])
def light_b(mx,B,t0,b,r,mi,k):
    # the sun coming up over the course: harp and strings, and under them something as steady as feet. C major
    ch=tri(r,mi);hi=spread(ch,60);f=k[0]=='f';q=k[0]=='q' or k in('x1','menu')
    if k!='m2':
        for i in range(8): mx.put(note('Harp',hi[(0,2,1,3,2,4,3,1)[i]]+(12 if b%4==3 and i>5 else 0),.6+.15*(i==0)),t0+i*B/2,.65 if k!='q2' else .4,-.35+.09*i,.5)
    for m in spread(ch,48)[:4]: mx.put(note(near('tremolo',m),m,.55 if q else .7,4.1*B,.5),t0,.3 if q else .36,(m%5-2)*.2,.55)
    if k!='q1' and k!='menu': mx.put(note('Upright bass',r-12 if r-12>=40 else r,.7,3.8*B,.3),t0,.6,.1,.3)
    if k=='q2':
        for i in(0,1.5,3): mx.put(note('Violin Section - pizzicato',hi[2 if i==1.5 else 3],.6),t0+i*B,.45,.3,.5)
    if not q:
        for i in range(8): m=hi[0 if i%4 else 1];mx.put(note(near('spiccato',m),m,.7 if i%4==0 else .5),t0+i*B/2,.6,.3,.3);mx.put(note('Cello Section - spiccato',spread(ch,48)[0],.7 if i%4==0 else .48),t0+i*B/2,.6,-.2,.3)
        for i in(0,2.5) if not f else (0,1.5,2,3.5): mx.put(timp(r,.6 if not f else .8),t0+i*B,.5,0,.45)
    if k=='m2': # sixteenths, light on their feet
        for i in range(16): m=hi[(0,1,2,1,3,2,1,2)[i%8]];mx.put(note('Violin Section - pizzicato' if i%2 else 'Flute - staccato',m+(12 if i%2==0 else 0),.6 if i%4==0 else .42),t0+i*B/4,.42,(-.35,.35)[i%2],.45)
    if f or k=='x2':
        for m in spread(ch,72)[:2]: mx.put(note('Violin Section - tremolo',m,.65,4*B,.3),t0,.34,-.3,.55)
        mx.put(bdrum(.8,90,42,.45),t0,.5,0,.4);mx.put(bdrum(.6,90,42,.45),t0+2*B,.45,0,.4)
    if f:
        for j,m in enumerate(spread(ch,55)[:4]): mx.put(note('Tenor Trombone - vibrato sustain' if m<62 else 'Trumpet - vibrato sustain',m,.7,(3.9 if k=='f1' else 1.4)*B,.35),t0,.36,(j-1.5)*.3,.5)
        if k=='f2':
            for j,m in enumerate(spread(ch,55)[:4]): mx.put(note('Tenor Trombone - vibrato sustain' if m<62 else 'Trumpet - vibrato sustain',m,.7,2.3*B,.3),t0+1.5*B,.36,(j-1.5)*.3,.5)
            for i in(0,1,1.5,2,2.5,2.75,3,3.5): mx.put(hit('Snare',9,.45 if i in(0,2) else .3),t0+i*B,.24,.15,.45)
    if k=='x2': [mx.put(timp(r,.35+.04*b+.02*i),t0+(2+i/4)*B,.42,0,.5) for i in range(8)]
def light_t(k):
    M=lambda T,lo,hi,P=LA:mel(P,LS,T,lo,hi)
    if k=='t1': return [(DAWN,'F Horn - muted sustain',0,.8,1,.1,1.04,.5)]
    if k=='t2': return [(M([[(2,2),(2,4)],[(3,2),(1,1)],[(2,4),(2,2)],[(4,1)]],72,89),'Flute - vibrato sustain',0,.7,1,-.15,1.05,.55)]
    if k=='t3': X=M([[(1,4),(1,2),(1,4),(1,None)],[(1,2),(1,1),(2,0)]],79,96);return [(X,'Glockenspiel',0,.6,.5,.3,1.5,.5),(X,'Harp',-12,.8,.9,.2,1.5,.5)]
    if k=='t4': return [(M([[(3,0),(1,1)],[(2,2),(2,4)],[(3,2),(1,0)],[(3,1),(1,None)]],50,67),'Bassoon - vibrato sustain',0,.8,1,-.1,1.03,.5)]
    if k=='t5': return [(M([[(1.5,0),(.5,2),(2,4)],[(3,4),(1,2)],[(1.5,2),(.5,1),(2,0)],[(3,2),(1,None)]],67,84),'Trumpet - vibrato sustain',0,.8,1,.1,1,.5)]
    if k=='t6': return [(M([[(.5,0),(.5,2),(1,4),(.5,2),(.5,4),(1,None)],[(.5,4),(.5,2),(1,1),(2,None)]],72,89),'Clarinet - staccato',0,.8,1,.2,1.2,.5)]
    X=M([[(2,2),(2,4)],[(3,2),(1,1)],[(2,4),(2,2)],[(4,2)]],69,84,LC);return [(X,'Flute - vibrato sustain' if k=='x1' else 'Trumpet - vibrato sustain',0,.75,.85,-.1,1.03,.55)]
ALSO={'backroads':(backroads_b,backroads_t,BA,BC,1.0),'bus':(bus_b,bus_t,UA,UC,.9),'light':(light_b,light_t,LA,LC,2.0)}
def turn_in(mx,w,B,t,big): # into the next eight
    if w=='backroads': [mx.put(bdrum(.4+.05*i,120,60,.2),t+(2+i/4)*B,.4,0,.15) for i in range(8)]
    elif w=='bus': [mx.put(hit('SNARE',0,.35+.08*i),t+(3+i/4)*B,.4,.05,.2) for i in range(4)]
    elif big: [mx.put(timp(43,.35+.05*i),t+(2+i/4)*B,.45,0,.5) for i in range(8)]
def crash(mx,w,t,g=1):
    if w=='bus': mx.put(hit('CRASH',0,.65),t,.28*g,.2,.3)
    if w=='light': mx.put(hit('Cymbals',5,.75),t,.3*g,.2,.5)
def also_p(w,k):
    bar,tunes,A,C,_=ALSO[w];B=60/BPM[w][1];mx=Mix(32*B);x=k[0]=='x'
    if k[0]!='t':
        for b,(r,mi) in enumerate(C if x else A): bar(mx,B,b*4*B,b,r,mi,k)
        if k in('f1','f2'): crash(mx,w,0)
        if k in('m1','f1','f2','x2'): turn_in(mx,w,B,28*B,k!='m1')
    if k[0] in'tx':
        for T,*a in tunes(k): line(mx,T,B,0,*a)
    return mx
def also(w,sc,bars):
    bar,tunes,A,C,rev=ALSO[w];B=60/BPM[w][0 if sc=='menu' else 2];mx=Mix(bars*4*B)
    if sc=='menu':
        for b in range(bars): bar(mx,B,b*4*B,b,*A[b%8],'menu')
        T={'backroads':'t2','bus':'t2','light':'t1'}[w];T,*a=tunes(T)[0];line(mx,T,B,(bars-8)*4*B,*a);return mx.out(rev*1.25)
    if sc=='last':
        for s in range(bars//8):
            u=(0,0,2,2,3)[s];k=('f1','f2','f1','f2','f2')[s];crash(mx,w,s*32*B)
            for b,(r,mi) in enumerate(A): bar(mx,B,(s*8+b)*4*B,b,r+u,mi,k)
            for T,i,up,*a in tunes(('t1','t5' if w!='bus' else 't3','t1','t2' if w!='bus' else 't3','t1')[s]): line(mx,T,B,s*32*B,'Trumpet - vibrato sustain' if u and i[:6]=='F Horn' else i,up+u,*a)
            if s in(2,4):
                X={'backroads':('t2',1),'bus':('t1',0),'light':('t1',0)}[w];T=tunes(X[0])[X[1]][0];line(mx,T,B,s*32*B,'Trumpet - vibrato sustain',u,.8,.6,-.15,.95,.4)
            turn_in(mx,w,B,(s*8+7)*4*B,True)
        return mx.out(rev,(4,bars*4*B*.6))
    # the line: up to the home chord and stop, or ring
    P={'backroads':((0,48,0),(2,50,0),(4,43,0)),'bus':((0,48,0),(2,50,0),(4,52,1)),'light':((0,53,0),(2,55,0),(4,48,0))}[w]
    for t,r,mi in P:
        d=2 if t<4 else 6
        if w=='backroads':
            for i in((0,1) if t<4 else (0,)):
                for j,m in enumerate(spread(tri(r,mi),43)[:9]): mx.put(note(GT,m,.9,(.8 if t<4 else 9)*B),(t+i)*B+.013*j,.55,-.2,.35)
            mx.put(note('Upright bass',r if r<50 else r-12,.9,d*B),t*B,.95,0,.2);clap(mx,(t+1)*B if t<4 else t*B,.7);mx.put(bdrum(.8,120,60,.22),t*B,.6)
        elif w=='bus':
            for m in spread(tri(r,mi)+[r+10],52)[:6]: mx.put(note('Organ A',m,.8,d*.9*B if t<4 else 3*B,.4),t*B,.28,-.3,.3)
            for i in((0,.75) if t<4 else (0,)):
                for j,m in enumerate(spread(tri(r,mi),62)[:3]): mx.put(note('Trumpet - staccato' if t<4 else 'Trumpet - vibrato sustain',m,.9,1.2*B),(t+i)*B,.42,(j-1)*.4,.3)
            mx.put(note('Upright bass',r-12,.95,d*B),t*B,1,0,.1);mx.put(bdrum(.9),t*B,.7);mx.put(hit('SNARE',0,.8),(t+1)*B if t<4 else t*B,.4);crash(mx,w,t*B,.8)
        else:
            for m in spread(tri(r,mi),48)[:7]: mx.put(note(near('tremolo',m),m,.7,d*B,.9),t*B,.42,(m%5-2)*.2,.6)
            for j,m in enumerate(spread(tri(r,mi),57)[:4]): mx.put(note('Tenor Trombone - vibrato sustain' if m<62 else 'Trumpet - vibrato sustain',m,.75,d*.95*B,.6),t*B,.4,(j-1.5)*.3,.6)
            mx.put(timp(r,.9),t*B,.7,0,.5);crash(mx,w,t*B,1.2 if t==4 else .6)
    L={'backroads':[(0,.5,72),(.5,.5,76),(1,1,79),(2,.5,74),(2.5,.5,78),(3,1,81),(4,3,79)],'bus':[(0,1,79),(1,1,76),(2,1,78),(3,1,81),(4,3,83)],'light':[(0,2,77),(2,1,79),(3,1,83),(4,6,84)]}[w]
    line(mx,L,B,0,{'backroads':'Flute - vibrato sustain','bus':'Vibraphone','light':'Trumpet - vibrato sustain'}[w],0,.85,.8,.15,1,.45)
    if w=='backroads': line(mx,L,B,0,'Solo Violin - spiccato',0,.95,.8,-.1,1,.35)
    return mx.out(rev*1.2)
for _w in ALSO: globals()[_w]=(lambda w:lambda sc,bars:also(w,sc,bars))(_w);globals()[_w+'_p']=(lambda w:lambda k:also_p(w,k))(_w)
PIECES=('q1','q2','m1','m2','f1','f2','x1','x2','t1','t2','t3','t4','t5','t6')
def piece(w,k):
    # eight bars and what rings after them; the quiet ones are quiet, and a tune sits a little under the fullest backing
    y=globals()[w+'_p'](k).out({'chase':1.3,'drumline':1.05,'night':1.4,'backroads':1.0,'bus':.9,'light':1.9}[w]);n=int((32*60/BPM[w][1]+2.5)*SR);y=y[:n].copy();y[-int(SR*.8):]*=np.linspace(1,0,int(SR*.8))[:,None]**1.5
    return y*{'q':.55,'m':.75,'f':.92,'x':.62 if k=='x1' else .8,'t':.6}[k[0]]

BPM={'chase':(92,146,154),'drumline':(104,138,150),'night':(84,124,132),'backroads':(104,126,132),'bus':(98,118,124),'light':(76,88,92)}
if __name__=='__main__':
    # which takes are true to their label, and where they really sit
    for g,L in I.items():
        for s in L: s['use']=abs(s['cent'])<=(45 if g!='Upright bass stopped' else 90) and not (s.get('oct') and g in('Upright bass','Organ A'));s['at']=(s['m'] or 0)+(12 if g=='Glockenspiel' or g=='Piano Meg' else 0)+s['cent']/100
        if g=='Timpani':
            for s in L: s['at']=s['m']+.5;s['use']=s['pk']>.1   # (measured: all of them half a step over)
        if not any(s['use'] for s in L):
            for s in L: s['use']=True;s['at']=s['m'] or 0
    out=sys.argv[2];os.makedirs(out,exist_ok=True);W=(sys.argv[3] if len(sys.argv)>3 else ','.join(BPM)).split(',');SC=(sys.argv[4] if len(sys.argv)>4 else 'menu,last,end,'+','.join(PIECES)).split(',')
    BARS={'chase':(12,24,40,3),'drumline':(12,20,40,3),'night':(12,16,40,3),'backroads':(12,0,40,3),'bus':(12,0,40,3),'light':(12,0,40,3)}
    for w in W:
        for sc in SC:
            if sc in PIECES: y=piece(w,sc);sf.write(f'{out}/{w}-{sc}.wav',y,SR);print(w,sc,'%.1f s'%(len(y)/SR),'peak %.2f'%np.abs(y).max(),flush=True);continue
            n=int(sys.argv[5]) if len(sys.argv)>5 else BARS[w][('menu','race','last','end').index(sc)];y=globals()[w](sc,n);sf.write(f'{out}/{w}-{sc}.wav',y,SR);print(w,sc,'%.1f s'%(len(y)/SR),'peak %.2f'%np.abs(y).max(),flush=True)
    json.dump({w:{sc:240/b for sc,b in zip(('menu','race','last'),BPM[w])} for w in BPM},open(f'{out}/bars.json','w'))
    J=f'{out}/used.json';u=json.load(open(J)) if os.path.exists(J) else {}
    for k,v in USED.items(): u[k]=sorted(set(u.get(k,[]))|v)
    json.dump(u,open(J,'w'))
