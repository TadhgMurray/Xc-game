# bld.py id [margin m] [scale] : the photo with the game's buildings (magenta, height), roads (yellow, class), water (cyan), the lap (red) -> t/bld_<id>.jpg
import sys,json,subprocess;sys.path.insert(0,'/tmp/harrier-work/bin');import os
from rtlib import *
from PIL import Image,ImageDraw
i=sys.argv[1];M=float(sys.argv[2]) if len(sys.argv)>2 else 250;Z=float(sys.argv[3]) if len(sys.argv)>3 else 1
for c in('line','placed'):
    if os.path.exists(S+f'rt/{c}_{i}.json'):os.remove(S+f'rt/{c}_{i}.json')
k=course(i);J=json.loads(subprocess.run(['node','--input-type=module','-e',f"const o=Object.values(await import('{R}js/data/osm/{i}.js'))[0];console.log(JSON.stringify(o))"],capture_output=True,text=True).stdout)
im=Image.open(S+k.o[0]).convert('RGB');L=k.px(k.W);m=M/k.o[2];b=[int(max(0,L[:,0].min()-m)),int(max(0,L[:,1].min()-m)),int(min(im.size[0],L[:,0].max()+m)),int(min(im.size[1],L[:,1].max()+m))]
im=im.crop(b);im=im.resize((int(im.size[0]*Z),int(im.size[1]*Z)));g=ImageDraw.Draw(im);f=lambda w:[tuple((p-b[:2])*Z) for p in k.px(np.array(w,float).reshape(-1,2))]
for q in J.get('water',[]):
    a=1
    for _ in range(q[0]):
        n=q[a];w=q[a+1:a+1+2*n];a+=1+2*n;g.line(f(w)+f(w)[:1],fill=(0,255,255),width=2)
for q in J['roads']:p=f(q[3:]);g.line(p,fill=(255,230,0) if q[0]!='p' else (255,140,0),width=2);g.text(p[len(p)//2],f'{q[0]}{q[1]}{"B" if q[2] else ""}',fill='white')
for q in J.get('blds',[]):p=f(q[1:]);g.line(p+p[:1],fill=(255,0,255),width=3);g.text(p[0],str(q[0]),fill='white')
P_=json.loads(subprocess.run(['node','--input-type=module','-e',f"const m=await import('{R}js/data/paved.js');console.log(JSON.stringify(m.PAVED['{i}']?.ground??[]))"],capture_output=True,text=True).stdout)
for q in P_:
    for l in ([q['way']] if 'way' in q else q['band']):g.line(f([p[:2] for p in l]),fill=(0,255,0),width=2)
g.line(f(k.W),fill=(255,40,0),width=2)
im.save(S+f't/bld_{i}.jpg',quality=85);print(im.size,'blds',len(J.get('blds',[])),'other',[a for a in J if a not in('roads','blds','water')])
