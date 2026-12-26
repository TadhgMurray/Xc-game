# addb.py id n,n,... ['[[h,x,y,...],...]'] : the listed roofs of t/roofs_<id>.json into tools/lidar/buildings.json (walls to the eaves), plus any given by hand
import sys,json,os
S='/tmp/harrier-work/';f='/home/user/Xc-game/tools/lidar/buildings.json';D=json.load(open(f)) if os.path.exists(f) else {}
i=sys.argv[1];R={r[0]:r for r in json.load(open(S+f't/roofs_{i}.json'))};D[i]=[[max(2.4,R[int(n.strip('c'))][1])]+R[int(n.strip('c'))][9 if 'c' in n else 5] for n in sys.argv[2].split(',') if n]+(json.loads(sys.argv[3]) if len(sys.argv)>3 else [])
open(f,'w').write('{\n'+',\n'.join(f' {json.dumps(k)}: {json.dumps(v)}' for k,v in D.items())+'\n}\n');print(i,len(D[i]))
