# av.py id d hmin keep : trunks within d m of the line and taller than hmin -> av/<id>.json for avoid lists (adds to what is there)
import json,subprocess,sys,re,os
i,d,h,k=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]);os.makedirs('av',exist_ok=True);p=f'av/{i}.json';A=json.load(open(p)) if os.path.exists(p) else []
for m in re.finditer(r'\((\d+), (\d+)\) ([\d.]+) [LR] ([\d.]+)',subprocess.run(['python3','bin/trunks.py',i,d],capture_output=True,text=True).stdout):
    q=[int(m[1]),int(m[2]),k]
    if float(m[4])>=h and not any(abs(q[0]-a[0])+abs(q[1]-a[1])<6 for a in A): A.append(q)
json.dump(A,open(p,'w'));print(i,len(A))
