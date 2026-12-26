# pw.py id margin z : stdin lines "surf x,y,w x,y,w ..." in the px of t/bld_<id>.jpg shown at 1/z -> world, as paved.js ways
import sys;sys.path.insert(0,'/tmp/harrier-work/bin')
from rtlib import *
i,M,z=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]);k=course(i);L=k.px(k.W);m=M/k.o[2];b=np.array([int(max(0,L[:,0].min()-m)),int(max(0,L[:,1].min()-m))])
if M<0:b=np.zeros(2)
for l in sys.stdin:
    l=l.split()
    if not l:continue
    q=np.array([[float(v) for v in a.split(',')] for a in l[1:]]);w=k.wo(q[:,:2]*z+b)
    print("    { surf: '%s', way: [%s] },"%(l[0],', '.join('[%g, %g, %g]'%(round(x,1),round(y,1),c) for (x,y),c in zip(w,q[:,2]))))
