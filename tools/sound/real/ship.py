# The recordings as the game loads them, into data/sound/: what every race needs (race.mp3), each ground by itself, and rain, so a race
# fetches only its own. After cut.py: python3 ship.py
import json,os,subprocess,numpy as np
H=os.path.dirname(os.path.abspath(__file__));O=os.path.join(H,'../../../data/sound');os.makedirs(O,exist_ok=True);J=json.load(open(f'{H}/race.json'));SR=J['rate']
x=np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',f'{H}/race.wav','-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True,check=True).stdout,np.float32)
F={}
for k,L in J['at'].items():
    if k!='breath': F.setdefault(k.split(':')[1] if ':' in k else 'rain' if k=='rain' else 'race',{})[k.split(':')[0]]=L   # (the light breathing isn't used)
out={}
for f,G in F.items():
    pad=np.zeros(int(.06*SR),np.float32);S=[pad];t=len(pad);out[f]={'at':{}}
    for k,L in G.items():
        for a,n in L: y=x[round(a*SR):round(a*SR)+int(n*SR)];out[f]['at'].setdefault(k,[]).append([round(t/SR,5),round(len(y)/SR,5)]);S+=[y,pad];t+=len(y)+len(pad)
    out[f]['secs']=round(t/SR,4);subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-b:a','64k',f'{O}/{f}.mp3'],input=np.concatenate(S).tobytes(),check=True)
json.dump(out,open(f'{O}/cuts.json','w'),separators=(',',':'));print({f:(round(v['secs']),os.path.getsize(f'{O}/{f}.mp3')//1024) for f,v in out.items()})
