# tnm.py id project crs : a USGS LAZ project's tiles over a course's box -> work/<id>_en.npz (for surveys not in the EPT index)
import sys,json,math,subprocess,urllib.request,urllib.parse,numpy as np
S='/tmp/harrier-work/';T='/home/user/Xc-game/tools/lidar/';id,proj,crs=sys.argv[1:4]
F=json.load(open(T+f'fits/{id}.json'));b=json.load(open(S+f'work/{id}.c.json'))[id]['bbox'];A=np.array(F['A']);m=320
W=[b[0]-m,b[1]-m,b[2]+m,b[3]+m];EN=np.array([[W[0],W[1]],[W[2],W[1]],[W[2],W[3]],[W[0],W[3]]])@A[:,:2].T+A[:,2]
E=[EN[:,0].min()-5,EN[:,1].min()-5,EN[:,0].max()+5,EN[:,1].max()+5];kx=111320*math.cos(math.radians(F['lat']))
bb=f"{F['lon']+E[0]/kx},{F['lat']+E[1]/110540},{F['lon']+E[2]/kx},{F['lat']+E[3]/110540}"
u='https://tnmaccess.nationalmap.gov/api/v1/products?'+urllib.parse.urlencode(dict(bbox=bb,datasets='Lidar Point Cloud (LPC)',max=200,outputFormat='JSON'))
import os
d=json.load(open(S+f'tnm_{id}.json')) if os.environ.get('TJ') else json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'harrier-course-tool/1.0'}),timeout=120))
L=[i['downloadURL'] for i in d['items'] if proj in i['downloadURL']];print(id,len(L),'tiles',[l[-20:] for l in L])
subprocess.run([sys.executable,T+'lazfetch.py','--crs',crs,'--lat',str(F['lat']),'--lon',str(F['lon']),'--box',*map(str,E),'--out',S+f'work/{id}_en.npz',*L],check=True)
z=np.load(S+f'work/{id}_en.npz');print('z',np.percentile(z['z'],[1,50,99]),'classes',np.unique(z['c'],return_counts=True))
