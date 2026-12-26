# ortho.py id lat lon reach res [url]: open aerial photo as reg/<id>.png, pixel (i,j) -> east=-reach+i*res, north=reach-j*res from lat/lon (local mercator metres)
import sys,math,io,urllib.request
from PIL import Image
id,la,lo,reach,res=sys.argv[1],*map(float,sys.argv[2:6]); url=sys.argv[6] if len(sys.argv)>6 else 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox={b0},{b1},{b2},{b3}&bboxSR=3857&imageSR=3857&size={w},{h}&format=jpgpng&f=image'
R=6378137.0;k=1/math.cos(math.radians(la));X=math.radians(lo)*R;Y=math.log(math.tan(math.pi/4+math.radians(la)/2))*R
n=int(2*reach/res);T=900;im=Image.new('RGB',(n,n))
for j in range(0,n,T):
    for i in range(0,n,T):
        w,h=min(T,n-i),min(T,n-j)
        e0,e1=-reach+i*res,-reach+(i+w)*res;n1,n0=reach-j*res,reach-(j+h)*res
        u=url.format(b0=X+e0*k,b1=Y+n0*k,b2=X+e1*k,b3=Y+n1*k,w=w,h=h)
        import time
        d=None
        for q in range(6):
            try: d=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'harrier-course-tool/1.0'}),timeout=100).read(); Image.open(io.BytesIO(d)).load(); break
            except Exception as e: d=None; print(id,q,str(e)[:60],flush=True); time.sleep(4+4*q)
        if d is None: sys.exit(id+' FAILED, nothing written')
        im.paste(Image.open(io.BytesIO(d)).convert('RGB'),(i,j))
im.save(f'reg/{id}.png');print(id,im.size)
