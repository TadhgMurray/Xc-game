# Three more pieces for the owner to choose from, not in the game: python3 new.py <folder with wav/, the notes by number> <out folder> [backroads,bus,light]
import sys,json,os,numpy as np
H=os.path.dirname(os.path.abspath(__file__));src=open(os.environ.get('BAND',H+'/band.py')).read();g=globals();F=__file__;g['__file__']=os.environ.get('BAND',H+'/band.py');exec(compile(src[:src.index("if __name__=='__main__':")],'band','exec'),g)
EX=json.load(open(os.environ.get('INSTN',H+'/instn.json')))
for k,v in EX.items(): I.setdefault(k,v)
for n,L in I.items():
    for s in L: s['use']=(s['cent'] is not None and (abs(s['cent'])<=45 or n=='Upright bass stopped')) and s.get('oct',0)==0 or n in('Timpani',);s['at']=(s['m'] or 0)+(12 if n=='Glockenspiel' else 0)+s['cent']/100
    if n=='Timpani':
        for s in L: s['at']=s['m']+.5;s['use']=s['pk']>.1
    if not any(s['use'] for s in L):
        for s in L: s['use']=True
G='Plucked guitar'
def clap(mx,t,g=.5): # a few people
    for i,p in enumerate((-.4,.1,.45)): mx.put(hit('Clap',int(R.integers(len(I['Clap']))),.8),t+.006*i,g*.6,p,.3)

def backroads():
    # a string band on the back of a truck: fiddle, guitar, upright bass, a boot on the boards. G major
    B=60/126;A=[(43,0),(50,0),(52,1),(48,0),(43,0),(50,0),(48,0),(50,0)];C=[(52,1),(48,0),(43,0),(50,0),(45,1),(48,0),(50,0),(50,0)]
    plan=[('i',A),('a',A),('a2',A),('b',C),('q',A),('b2',C),('f',A),('f',A)];mx=Mix((len(plan)*8+2)*4*B);GS=(7,9,11,0,2,4,6)
    reel=[71,74,79,78,76,74,71,74, 69,74,78,76,74,72,69,66, 67,71,76,74,71,67,64,67, 72,76,79,81,79,76,74,72, 71,74,79,78,76,74,71,74, 69,74,78,81,78,76,74,72, 72,71,72,76,79,76,74,72, 74,78,81,78,79,None,79,None]
    slow=[[(3,4),(1,2)],[(2,1),(2,2)],[(1.5,4),(.5,2),(2,0)],[(3,2),(1,None)]]
    for n,(k,P) in enumerate(plan):
        s0=n*32*B;full=k in('f','b2','a2')
        for b,(r,mi) in enumerate(P):
            t0=s0+b*4*B;ch=tri(r,mi);hi=spread(ch,55);low=r if r<50 else r-12
            if k!='i' or b>=4:
                for i,m in((0,low),(2,low+7 if low+7<52 else low-5)): mx.put(note('Upright bass',m-0,.8,1.6*B,.1),t0+i*B,.95,0,.12)
                if b%2: mx.put(note('Upright bass',low+(4 if not mi else 3),.6,.5*B,.08),t0+3.5*B,.7,0,.12)
            # the guitar: a bass note, a chop, and a brush up between
            for i in range(4):
                if i%2==0: mx.put(note(G,hi[0]-(12 if hi[0]>58 else 0),.8,1.2*B),t0+i*B,.8,-.3,.25)
                else:
                    for j,m in enumerate(hi[1:5]): mx.put(note(G,m,.8,.32*B,.06),t0+i*B+.012*j,.55,-.3,.25)
                if k!='q':
                    for j,m in enumerate(hi[4:1:-1]): mx.put(note(G,m,.55,.3*B,.06),t0+(i+.5)*B+.009*j,.4,-.3,.25)
            if k not in('i','q'):
                for i in(0,2): mx.put(bdrum(.75,120,60,.22),t0+i*B,.55,.05,.12)
                for i in range(8): mx.put(hit('Tambourine',i%3,.5 if i%2 else .35),t0+i*B/2,.2,.45,.15)
            if full or k=='b': [clap(mx,t0+i*B,.55) for i in(1,3)]
            if k=='f':
                for i in range(16): mx.put(hit('Maraca',i%3,.5 if i%4==2 else .35),t0+i*B/4,.18,.5,.1)
        if k in('a','a2','f'):
            for i,m in enumerate(reel):
                if m is None: continue
                t=s0+i*B/2;mx.put(note('Solo Violin - spiccato',m,.95 if i%4==0 else .78,.5*B),t,.8,.2,.28)
                if k!='a' and i%2==0: mx.put(note('Solo Violin - spiccato',m,.6),t+B/4,.5,.2,.28)
                if k=='f': mx.put(note('Flute - staccato',m+12 if m<79 else m,.7),t,.45,-.15,.35)
        if k in('b','b2'):
            M=mel(C,GS,slow,66,83,74);line(mx,M,B,s0,'Flute - vibrato sustain',0,.8,.8,.2,1.03,.45);line(mx,M,B,s0,'Violin Section - tremolo',0,.7,.5,-.1,1.03,.45)
            if k=='b2': line(mx,mel(C,GS,[[(.5,0),(.5,2),(.5,4),(.5,2)]*2],74,91,81),B,s0,'Flute - staccato',0,.6,.45,-.3)
        if k=='q': line(mx,mel(A,GS,[[(1,0),(.5,2),(.5,4),(1,2),(1,0)],[(1.5,2),(.5,1),(2,0)]],67,86,74),B,s0,G,0,.95,.9,.15,1.2,.35);line(mx,mel(A,GS,[[(4,2)],[(4,4)]],74,88,79),B,s0,'Flute - vibrato sustain',0,.5,.35,-.3,1.04,.6)
    e=len(plan)*32*B
    for j,m in enumerate(spread(tri(43,0),43)[:9]): mx.put(note(G,m,.9),e+.014*j,.6,-.2,.35)
    mx.put(note('Upright bass',43,.9),e,.9);mx.put(bdrum(.8),e,.6);clap(mx,e,.7);line(mx,[(0,3,79)],B,e,'Flute - vibrato sustain',0,.8,.7,.2,1,.5);return mx.out(1.0)

def bus():
    # an organ, a vibraphone, an upright bass and a horn section, all on the off beat. E minor, with a bright fourth
    B=60/118;A=[(52,1),(45,0),(52,1),(45,0),(48,0),(50,0),(52,1),(47,0)];C=[(45,1),(45,1),(52,1),(52,1),(48,0),(48,0),(47,0),(47,0)]
    plan=[('i',A),('a',A),('a2',A),('b',C),('q',A),('a2',A),('f',A)];mx=Mix((len(plan)*8+2)*4*B);ES=(4,6,7,9,11,1,2)
    riff=tune([(76,.75),(79,.25),(81,.5),(79,.5),(76,.5),(74,.5),(76,1), (None,1),(71,.5),(74,.5),(76,.75),(74,.25),(71,1), (76,.75),(79,.25),(81,.5),(79,.5),(83,.5),(81,.5),(79,1), (None,.5),(81,.5),(79,.5),(76,.5),(73,1),(None,1),
        (79,1.5),(76,.5),(72,1),(76,1), (78,1.5),(74,.5),(69,1),(74,1), (76,.75),(79,.25),(81,.5),(79,.5),(76,.5),(74,.5),(71,1), (75,.5),(None,.5),(78,.5),(None,.5),(83,1),(None,1)])
    for n,(k,P) in enumerate(plan):
        s0=n*32*B;full=k in('a2','f')
        for b,(r,mi) in enumerate(P):
            t0=s0+b*4*B;ch=tri(r,mi)+[r+10];org=spread(ch,57)[:4];low=r-12 if r-12>=40 else r
            if low>50: low-=12
            W=((0,0,.5),(.75,0,.2),(1.5,7,.4),(2.25,10,.2),(2.5,12,.4),(3.25,10,.2),(3.5,7,.4)) if b%2==0 else ((0,0,.5),(.75,12,.2),(1.5,10,.4),(2,7,.4),(2.75,5 if mi else 4,.2),(3,3 if mi else 4,.4),(3.5,-1 if low>41 else 7,.4))
            for i,u,d in W: mx.put(note('Upright bass stopped' if k=='q' else 'Upright bass',low+u,.9 if i==0 else .75,d*B*1.3,.06),t0+i*B,1.0,0,.08)
            if k!='q':
                for i,d in(((.5,.2),(1.25,.2),(1.5,.35),(2.75,.2),(3.5,.35)) if b%2==0 else ((.5,.2),(1.5,.6),(2.75,.2),(3.25,.45))):
                    for j,m in enumerate(org): mx.put(note('Organ A',m,.75,d*B,.03),t0+i*B,.3,-.35,.22)
            else:
                for m in org: mx.put(note('Organ A',m,.6,3.9*B,.2),t0,.2,-.35,.4)
            if k!='i' or b>=4:
                for i in((0,.75,2.5) if b%2==0 else (0,1.75,2.5,3.75)): mx.put(bdrum(.85,120,55,.24),t0+i*B,.6 if k!='q' else .4,0,.08)
                if k!='q':
                    for i in(1,3): mx.put(hit('SNARE',0,.75),t0+i*B,.42,.05,.2)
                    if b%2: mx.put(hit('SNARE',0,.35),t0+2.25*B,.35,.05,.2)
                else: [clap(mx,t0+i*B,.5) for i in(1,3)]
            for i in range(16): mx.put(hit('HHAT',2 if i==14 and b%2 else 0,(.6,.3,.45,.3)[i%4]),t0+i*B/4,.25,.35,.08)
            if full: [clap(mx,t0+i*B,.35) for i in(1,3)]
            if full or k=='b':
                for i in((1.5,3.25) if b%2==0 else (.5,1.5,3)):
                    for j,m in enumerate(spread(tri(r,mi),62)[:3]): mx.put(note('Trumpet - staccato' if j else 'Tenor Trombone - staccato',m-(12 if j==0 else 0),.85),t0+i*B,.42,(j-1)*.4,.25)
            if b==0 and n: mx.put(hit('CRASH',0,.65),t0,.28,.2,.3)
            if b==7: [mx.put(hit('SNARE',0,.35+.08*i),t0+(3+i/4)*B,.4,.05,.2) for i in range(4)]
        if k in('a','a2','f'):
            line(mx,riff,B,s0,'Vibraphone' if k=='a' else 'Trumpet - staccato' if 0 else 'Organ A',0,.9,.95 if k=='a' else .55,.2,.95,.25)
            if k!='a': line(mx,riff,B,s0,'Vibraphone',0,.9,.7,.25,1.1,.3)
            if k=='f': line(mx,riff,B,s0,'Trumpet - vibrato sustain',0,.85,.6,-.1,.85,.3)
        if k=='b': line(mx,mel(C,ES,[[(1.5,4),(.5,2),(2,4)],[(1,2),(1,1),(2,0)]],69,86,76),B,s0,'Trumpet - vibrato sustain',0,.8,.75,.15,.92,.35);line(mx,mel(C,ES,[[(1.5,4),(.5,2),(2,4)],[(1,2),(1,1),(2,0)]],45,62,54),B,s0,'Tenor Trombone - vibrato sustain',0,.8,.6,-.2,.92,.35)
        if k=='q': line(mx,mel(A,ES,[[(.75,0),(.75,2),(.5,4),(.5,None),(.5,4),(1,2)],[(.5,None),(.5,2),(.5,1),(.5,0),(2,None)]],69,88,78),B,s0,'Vibraphone',0,.9,1.0,.15,1.6,.45)
    e=len(plan)*32*B
    for m in spread([52,55,59,62],52)[:7]: mx.put(note('Organ A',m,.8,2.4*B,.3),e,.3,-.3,.3)
    for j,m in enumerate(spread(tri(52,1),59)[:4]): mx.put(note('Trumpet - staccato' if m>64 else 'Tenor Trombone - staccato',m,.9),e,.5,(j-1.5)*.3,.3)
    mx.put(note('Upright bass',40,.95),e,1);mx.put(bdrum(.9),e,.7);mx.put(hit('CRASH',0,.8),e,.35,.2,.4);mx.put(note('Vibraphone',88,.9),e,.6,.2,.4);return mx.out(.9)

def light():
    # the sun coming up over the course: harp and strings, a horn, slowly more. C major
    B=60/84;A=[(48,0),(43,0),(45,1),(53,0),(48,0),(43,0),(53,0),(55,0)];C=[(50,1),(45,1),(53,0),(48,0),(50,1),(45,1),(53,0),(55,0)]
    plan=[('i',A[:4]),('a',A),('b',C),('a2',A),('f',C),('f2',A)];mx=Mix((44+2)*4*B);CS_=(0,2,4,5,7,9,11);b0=0
    T=tune([(67,3),(72,1),(74,3),(71,1),(76,2),(74,1),(72,1),(69,4),(67,3),(72,1),(79,3),(76,1),(77,2),(76,1),(72,1),(74,4)])
    for k,P in plan:
        s0=b0*4*B;b0+=len(P);big=k in('f','f2')
        for b,(r,mi) in enumerate(P):
            t0=s0+b*4*B;ch=tri(r,mi);hi=spread(ch,60);swell=1+.03*b
            for i in range(8): mx.put(note('Harp',hi[(0,2,1,3,2,4,3,1)[i]]+(12 if b%4==3 and i>5 else 0),.6+.15*(i==0)),t0+i*B/2,.65,-.35+.09*i,.5)
            for m in spread(ch,48)[:4]: mx.put(note(near('tremolo',m),m,.6 if not big else .75,4.1*B,.5),t0,.34*swell,(m%5-2)*.2,.55)
            if k!='i':
                mx.put(note('Upright bass' if k!='f2' else 'Tuba - sustain',r-12 if r-12>=40 else r,.7,3.8*B,.3),t0,.6,.1,.3)
            if k in('b','a2','f','f2'): # feet: something steady underneath
                for i in range(8): mx.put(note(near('spiccato',hi[0 if i%4 else 1]),hi[0 if i%4 else 1],.6 if i%4==0 else .45),t0+i*B/2,.5,.3,.3);mx.put(note('Cello Section - spiccato',spread(ch,48)[0],.6 if i%4==0 else .4),t0+i*B/2,.5,-.2,.3)
            if k in('a2','f','f2'):
                for i in(0,2.5) if not big else (0,1.5,2,3.5): mx.put(timp(r,.6 if not big else .8),t0+i*B,.5,0,.45)
                for m in spread(ch,72)[:2]: mx.put(note('Violin Section - tremolo',m,.5+.15*big,4*B,.3),t0,.34,-.3,.55)
            if big:
                for j,m in enumerate(spread(ch,55)[:4]): mx.put(note('Tenor Trombone - vibrato sustain' if m<62 else 'Trumpet - vibrato sustain',m,.7,3.9*B,.35),t0,.36,(j-1.5)*.3,.5)
                mx.put(bdrum(.8,90,42,.45),t0,.5,0,.4);mx.put(bdrum(.6,90,42,.45),t0+2*B,.45,0,.4)
                for i in range(4): mx.put(hit('Snare',9,.3+.1*(i==0)),t0+(i+.0)*B,.15,.2,.5)
            if b==0 and k in('a2','f','f2'): mx.put(hit('Cymbals',5,.75),t0,.35,.2,.5)
            if b==len(P)-1 and k in('b','a2','f'): [mx.put(timp(43,.35+.05*i),t0+(2+i/4)*B,.45,0,.5) for i in range(8)]
        if k=='a': line(mx,T,B,s0,'F Horn - muted sustain',-0,.75,.9,.1,1.04,.55)
        if k=='b': line(mx,mel(C,CS_,[[(2,2),(2,4)],[(3,2),(1,1)],[(2,4),(2,2)],[(4,2)]],67,84,76),B,s0,'Flute - vibrato sustain',0,.65,.75,-.15,1.05,.6)
        if k=='a2': line(mx,T,B,s0,'F Horn - muted sustain',0,.8,.8,.1,1.04,.55);line(mx,T,B,s0,'Flute - vibrato sustain',12,.65,.6,-.2,1.04,.5)
        if k=='f': line(mx,mel(C,CS_,[[(2,2),(2,4)],[(3,2),(1,1)],[(2,4),(2,2)],[(4,2)]],67,84,76),B,s0,'Trumpet - vibrato sustain',0,.75,.7,.1,1.03,.5)
        if k=='f2': line(mx,T,B,s0,'Trumpet - vibrato sustain',0,.85,.75,.15,1.03,.5);line(mx,T,B,s0,'F Horn - muted sustain',-12,.85,.7,-.2,1.03,.5);line(mx,[(b_,d,m) for b_,d,m in T],B,s0,'Glockenspiel',12,.6,.3,.35,1.5,.6)
    e=44*4*B
    for m in spread(tri(48,0),48)[:8]: mx.put(note('Cello Section - tremolo' if m<62 else 'Violin Section - tremolo',m,.7,5*B,1.2),e,.45,(m%5-2)*.2,.6)
    for m in spread(tri(48,0),60)[:4]: mx.put(note('Trumpet - vibrato sustain',m,.7,4*B,1),e,.4,(m%5-2)*.2,.6)
    mx.put(timp(48,.9),e,.7,0,.5);mx.put(hit('Cymbals',5,.9),e,.45,.2,.5);mx.put(note('Harp',84,.8),e,.6);return mx.out(2.4)
if __name__=='__main__':
    os.makedirs(sys.argv[2],exist_ok=True)
    for w in(sys.argv[3] if len(sys.argv)>3 else 'backroads,bus,light').split(','):
        y=globals()[w]();n=np.flatnonzero(np.abs(y).max(1)>.002)[-1];y=y[:n];sf.write(f'{sys.argv[2]}/{w}.wav',y,SR);print(w,'%.1f s peak %.2f'%(len(y)/SR,np.abs(y).max()),flush=True)
    u={k:sorted(v) for k,v in USED.items()};json.dump(u,open(f"{sys.argv[2]}/used-{'-'.join(sys.argv[3:4])}.json",'w'))
