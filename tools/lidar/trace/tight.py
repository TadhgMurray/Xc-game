import json,sys,numpy as np
S='/tmp/harrier-work/'
for i in sys.argv[1:]:
    T=json.load(open(S+f'tr/{i}.en.json'));X,Y,s=map(np.array,(T['X'],T['Y'],T['s']));g=lambda v:(np.roll(v,-3)-np.roll(v,3))/6;a,b=g(X),g(Y);K=np.abs(a*g(b)-b*g(a))/(a*a+b*b)**1.5
    k=np.flatnonzero(K>1/7.5);print(i,sorted({(int(s[j]//15*15),round(1/K[max(0,j-9):j+9].max(),1),int(X[j]),int(Y[j])) for j in k[::6]}) )
