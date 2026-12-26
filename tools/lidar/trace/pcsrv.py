# pcsrv.py [port] : answers /x?bbox=a,b,c,d&w=&h=[&year=] (EPSG:3857) with a NAIP jpeg from Planetary Computer (public, no key): newest year covering the box
import sys,json,math,io,time,urllib.request,urllib.parse
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from PIL import Image
P='https://planetarycomputer.microsoft.com/api/';UA={'User-Agent':'harrier-course-tool/1.0'};R=6378137.0
def get(u,n=5):
    for q in range(n):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=120).read()
        except Exception as e: err=e; time.sleep(2+3*q)
    raise err
ll=lambda x,y:(math.degrees(x/R),math.degrees(2*math.atan(math.exp(y/R))-math.pi/2)); C={}
def items(b):
    a,c=ll(b[0],b[1]),ll(b[2],b[3]); k=tuple(round(v,3) for v in (*a,*c))
    if k not in C: C[k]=[(f['properties']['datetime'][:4],f['id']) for f in json.loads(get(P+f'stac/v1/search?collections=naip&bbox={a[0]},{a[1]},{c[0]},{c[1]}&limit=60'))['features']]
    return C[k]
def pic(b,w,h,year=None):
    im=Image.new('RGBA',(w,h)); it=items(b); ys=sorted({y for y,_ in it},reverse=True)
    for y in ([year]+[z for z in ys if z<year] if year else ys):
        for d,i in it:
            if d!=y: continue
            u=P+f'data/v1/item/bbox/{b[0]},{b[1]},{b[2]},{b[3]}/{w}x{h}.png?collection=naip&item={i}&assets=image&asset_bidx=image%7C1,2,3&coord_crs=epsg:3857&dst_crs=epsg:3857&resampling=bilinear'
            try: t=Image.open(io.BytesIO(get(u))).convert('RGBA')
            except Exception as e: print('skip',i,e,flush=True); continue
            o=t.copy(); o.alpha_composite(im); im=o
        if im.getchannel('A').getextrema()[0]==255: print(y,b,flush=True); return im
    raise Exception('not covered')
class H(BaseHTTPRequestHandler):
    def do_GET(s):
        q=dict(urllib.parse.parse_qsl(urllib.parse.urlparse(s.path).query))
        try:
            f=io.BytesIO(); pic([float(v) for v in q['bbox'].split(',')],int(q['w']),int(q['h']),q.get('year')).convert('RGB').save(f,'JPEG',quality=95); d=f.getvalue(); s.send_response(200)
        except Exception as e: d=str(e).encode(); s.send_response(502); print('ERR',e,flush=True)
        s.send_header('Content-Length',str(len(d))); s.end_headers(); s.wfile.write(d)
    def log_message(*a): pass
ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1]) if len(sys.argv)>1 else 8899),H).serve_forever()
