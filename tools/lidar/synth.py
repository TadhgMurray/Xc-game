#!/usr/bin/env python3
"""
A course with no open airborne laser scan (most outside the US): the same cloud fetch.py would give
(x east, y north in metres from the fit's lat/lon, z, class, return number, number of returns), made from
  - the land: the best open elevation model of the ground there (--dtm: a national one by its key in national() below,
    any GDAL-readable path or URL, or Copernicus GLO-30; see make.py's docstring for the order to try them in)
  - the trees: Meta and WRI's global canopy height map (1 m, from satellite photos and GEDI lidar)
  - the buildings: OpenStreetMap's footprints (from geofit.py's cache), as tall as they're tagged or 7 m
so make.py builds its land, trees and roofs exactly as for a scanned one.

  python3 synth.py --fit fits/holyrood.json --box E0 N0 E1 N1 --osm osmcache/holyrood --dtm glo30 --out work/holyrood_en.npz
"""
import argparse, glob, math, os, re, sys, xml.etree.ElementTree as ET
import numpy as np, rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser()
ap.add_argument('--fit', required=True); ap.add_argument('--box', type=float, nargs=4, required=True)
ap.add_argument('--osm', default=None, help='geofit.py cache files, this prefix (<prefix>_a_b.xml)')
ap.add_argument('--dtm', default='glo30', help='glo30, or a GDAL-readable URL/path of a ground model (any CRS)')
ap.add_argument('--dsm-trees', type=float, default=0.7, help='glo30 is a surface model: take this much of the canopy off it')
ap.add_argument('--out', required=True)
o = ap.parse_args()
import json
F = json.load(open(o.fit)); lat0, lon0 = F['lat'], F['lon']
R = 6378137.0
mx0 = math.radians(lon0) * R; my0 = math.log(math.tan(math.pi / 4 + math.radians(lat0) / 2)) * R
k = 1 / math.cos(math.radians(lat0))
E0, N0, E1, N1 = o.box
os.environ.setdefault('GDAL_HTTP_USERAGENT', 'harrier-course-tool/1.0')
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')

def grid(res):
    """a web-mercator grid over the box, res ground metres a cell: (transform, w, h, e of each column, n of each row)"""
    w, h = int((E1 - E0) / res) + 1, int((N1 - N0) / res) + 1
    tr = from_origin(mx0 + E0 * k, my0 + N1 * k, res * k, res * k)
    return tr, w, h, E0 + (np.arange(w) + 0.5) * res, N1 - (np.arange(h) + 0.5) * res

def warp(src_path, res, band=1, rs=Resampling.bilinear, nodata=None):
    tr, w, h, _, _ = grid(res)
    out = np.full((h, w), np.nan, np.float32)
    with rasterio.open(src_path) as ds:
        reproject(rasterio.band(ds, band), out, dst_transform=tr, dst_crs='EPSG:3857', resampling=rs,
                  src_nodata=nodata if nodata is not None else ds.nodata, dst_nodata=np.nan)
    return out

# ---------------------------------------------------------------- the land
GS = 2.0
_, gw, gh, ge, gn = grid(GS)
def glo30():
    from rasterio.merge import merge
    lats = range(math.floor(lat0 + N0 / 110540) - 1, math.floor(lat0 + N1 / 110540) + 1)
    lons = range(math.floor(lon0 + E0 / (111320 * math.cos(math.radians(lat0)))) - 1, math.floor(lon0 + E1 / (111320 * math.cos(math.radians(lat0)))) + 1)
    acc = np.full((gh, gw), np.nan, np.float32)
    for la in lats:
        for lo in lons:
            n = f'Copernicus_DSM_COG_10_{"N" if la >= 0 else "S"}{abs(la):02d}_00_{"E" if lo >= 0 else "W"}{abs(lo):03d}_00_DEM'
            try: z = warp(f'/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', GS, rs=Resampling.cubic)
            except Exception as e: continue
            acc = np.where(np.isnan(acc), z, acc)
    return acc
def dogami(service, cx, cy, res, out):
    """a piece of the State of Oregon's lidar mosaics, written to a file"""
    import urllib.request
    w, h = int((cx[1] - cx[0]) / k / res), int((cy[1] - cy[0]) / k / res)
    url = (f'https://gis.dogami.oregon.gov/arcgis/rest/services/lidar/{service}/ImageServer/exportImage?'
           f'bbox={cx[0]},{cy[0]},{cx[1]},{cy[1]}&bboxSR=3857&imageSR=3857&size={w},{h}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image')
    open(out, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=300).read())
def national(kind):
    """a national ground model's piece over the box, fetched to a file (WCS), then warped like any other"""
    import urllib.request, tempfile
    from rasterio.warp import transform
    cx = [mx0 + E0 * k - 60, mx0 + E1 * k + 60]; cy = [my0 + N0 * k - 60, my0 + N1 * k + 60]
    if kind == 'es':  # IGN MDT05 (5 m, CC BY 4.0)
        lo, la = transform('EPSG:3857', 'EPSG:4258', cx, cy)
        url = ('https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&CoverageId=Elevacion4258_5'
               f'&SUBSET=Lat({la[0]},{la[1]})&SUBSET=Long({lo[0]},{lo[1]})&FORMAT=image/tiff')
    elif kind == 'pl':  # GUGiK NMT (1 m), asked for at 2 m
        x, y = transform('EPSG:3857', 'EPSG:2180', [cx[0], cx[1], cx[1], cx[0]], [cy[0], cy[0], cy[1], cy[1]])
        b = (min(x), min(y), max(x), max(y)); w, h = int((b[2] - b[0]) / 2), int((b[3] - b[1]) / 2)
        url = ('https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF?SERVICE=WCS&VERSION=1.0.0'
               f'&REQUEST=GetCoverage&COVERAGE=DTM_PL-KRON86-NH_TIFF&CRS=EPSG:2180&BBOX={b[0]},{b[1]},{b[2]},{b[3]}&WIDTH={w}&HEIGHT={h}&FORMAT=image/tiff')
    elif kind == 'us':  # USGS 3DEP seamless DEM (1 m where scanned), public domain
        b = (cx[0], cy[0], cx[1], cy[1]); w, h = int((E1 - E0 + 120) / GS), int((N1 - N0 + 120) / GS)
        url = ('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?'
               f'bbox={b[0]},{b[1]},{b[2]},{b[3]}&bboxSR=3857&imageSR=3857&size={w},{h}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image')
    elif kind == 'us-nc':  # North Carolina: NC OneMap's DEM03 (3 ft cells from the state's 2014-2017 lidar, in US feet): newer than 3DEP in Wake County
        b = (cx[0], cy[0], cx[1], cy[1]); w, h = int((E1 - E0 + 120) / GS), int((N1 - N0 + 120) / GS)
        url = ('https://services.nconemap.gov/secure/rest/services/Elevation/DEM03/ImageServer/exportImage?'
               f'bbox={b[0]},{b[1]},{b[2]},{b[3]}&bboxSR=3857&imageSR=3857&size={w},{h}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image')
    elif kind == 'us-or':  # Oregon: the state's lidar ground model (DOGAMI, 3 ft cells, in international feet), where 3DEP's clouds have holes (Portland)
        dogami('DIGITAL_TERRAIN_MODEL_MOSAIC', cx, cy, GS, f := tempfile.NamedTemporaryFile(suffix='.tif', delete=False).name)
        z = warp(f, GS); z[(z < -300) | (z > 40000)] = np.nan
        return z * 0.3048
    elif kind == 'it-pie':  # Piedmont: RIPRESA AEREA ICE 2009-2011 DTM 5 m from airborne lidar (CC BY 4.0, geoportale.piemonte.it)
        x, y = transform('EPSG:3857', 'EPSG:32632', [cx[0], cx[1], cx[1], cx[0]], [cy[0], cy[0], cy[1], cy[1]])
        b = (int(min(x)) // 5 * 5, int(min(y)) // 5 * 5, int(max(x)) // 5 * 5 + 5, int(max(y)) // 5 * 5 + 5)
        url = ('https://geomap.reteunitaria.piemonte.it/ws/taims/rp-01/taimsdtmwcs/wcs_ice_2009_2011_dtm?service=WCS&request=GetCoverage&version=1.0.0'
               f'&COVERAGE=DTM&CRS=EPSG:32632&BBOX={b[0]},{b[1]},{b[2]},{b[3]}&RESX=5&RESY=5&FORMAT=image/tiff')
    elif kind == 'au-nsw':  # NSW: Spatial Services' 2 m contours (from its lidar, CC BY 4.0), the land between them interpolated
        return nsw_contours(cx, cy)
    elif kind == 'jp':  # GSI 5 m DEM (DEM5A laser survey, then DEM5B photogrammetry, then the 10 m DEM10B), elevation PNG tiles
        return gsi_tiles(cx, cy)
    elif kind == 'it-lom':  # Lombardy: DTM 5X5 (ed. 2015, CC BY 4.0, Regione Lombardia), from its image service
        b = (cx[0], cy[0], cx[1], cy[1]); w, h = int((E1 - E0 + 120) / 5), int((N1 - N0 + 120) / 5)
        url = ('https://www.cartografia.servizirl.it/arcgis2/rest/services/BaseMap/DTM5_RL_img/ImageServer/exportImage?'
               f'bbox={b[0]},{b[1]},{b[2]},{b[3]}&bboxSR=3857&imageSR=3857&size={w},{h}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image')
    elif kind in ('dk', 'uk', 'be', 'mapterhorn'): return terrarium('https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', 15, cx, cy)
    elif kind == 'au': return terrarium('https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', 14, cx, cy)  # Australia: Geoscience Australia's 5 m lidar ground model (CC BY 4.0), 4 m tiles
    else: return warp(kind, GS)
    f = tempfile.NamedTemporaryFile(suffix='.tif', delete=False).name
    open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=300).read())
    z = warp(f, GS); z[(z < -100) | (z > 9000)] = np.nan
    if kind == 'us-nc': z *= 1200 / 3937
    return z
def nsw_contours(cx, cy):
    """NSW: no anonymous DEM download (Elvis is an emailed order), but the Elevation and Depth theme's contours (2 m, drawn from
    its lidar) can be queried: their vertices, every metre or two, triangulated and interpolated onto the grid"""
    import urllib.request, json as _json
    from scipy.interpolate import griddata
    U = 'https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Elevation_and_Depth_Theme/MapServer/2/query'
    px, py, pz = [], [], []; off = 0
    while True:
        q = (f'{U}?geometry={cx[0]},{cy[0]},{cx[1]},{cy[1]}&geometryType=esriGeometryEnvelope&inSR=3857&outSR=3857&spatialRel=esriSpatialRelIntersects'
             f'&outFields=elevation&returnGeometry=true&resultOffset={off}&resultRecordCount=1000&f=json')
        d = _json.loads(urllib.request.urlopen(urllib.request.Request(q, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=120).read())
        for f in d.get('features', []):
            z = f['attributes']['elevation']
            for path in f['geometry'].get('paths', []):
                a = np.array(path)
                for (x0, y0), (x1, y1) in zip(a[:-1], a[1:]):
                    n = max(1, int(math.hypot(x1 - x0, y1 - y0) / 2)); t = np.arange(n) / n
                    px.extend(x0 + (x1 - x0) * t); py.extend(y0 + (y1 - y0) * t); pz.extend([z] * n)
        if not d.get('exceededTransferLimit'): break
        off += len(d['features'])
    print('  contours: points', len(pz), 'heights %g..%g' % (min(pz), max(pz)), flush=True)
    _, w, h, ee, nn = grid(GS)
    X, Y = np.meshgrid(mx0 + ee * k, my0 + nn * k)
    Z = griddata((np.array(px), np.array(py)), np.array(pz, np.float32), (X, Y), method='linear').astype(np.float32)
    from scipy import ndimage as ndi
    m = np.isnan(Z); Zf = np.where(m, np.nanmean(Z), Z)
    return np.where(m, np.nan, ndi.gaussian_filter(Zf, 4)).astype(np.float32)  # (8 m: no creases along each line)
def terrarium(url, z, cx, cy):
    """elevation tiles of 512 px (terrarium: R * 256 + G + B / 256 - 32768). Denmark: the national lidar ground model (DHM/Terræn,
    0.4 m, CC BY 4.0, Klimadatastyrelsen; its own servers want an account), as mapterhorn.com serves it openly: zoom 15 is 1.3 m there.
    The UK: the Environment Agency's 1 m composite and Scotland's lidar (OGL), the same way (used for the relief maps' surroundings).
    --dtm mapterhorn: anywhere else it has a survey (its attribution.json: mainland Portugal and Spain, coastal Sardinia, Slovakia...).
    Only where Mapterhorn's source is a real survey: elsewhere it stops at zoom 12, Copernicus GLO-30 again"""
    import urllib.request, tempfile, io as _io
    from concurrent.futures import ThreadPoolExecutor
    S0 = 2 * math.pi * R; T = S0 / 2 ** z
    tx0, tx1 = int((cx[0] + S0 / 2) // T), int((cx[1] + S0 / 2) // T); ty0, ty1 = int((S0 / 2 - cy[1]) // T), int((S0 / 2 - cy[0]) // T)
    H = np.full(((ty1 - ty0 + 1) * 512, (tx1 - tx0 + 1) * 512), np.nan, np.float32)
    def one(q):
        tx, ty = q
        u = url.format(z=z, x=tx, y=ty)
        try: data = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=60).read()
        except urllib.error.HTTPError as ex:
            if ex.code == 404: return  # (no survey there)
            raise
        a = np.asarray(Image.open(_io.BytesIO(data)).convert('RGB')).astype(np.float32)
        H[(ty - ty0) * 512:(ty - ty0 + 1) * 512, (tx - tx0) * 512:(tx - tx0 + 1) * 512] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    with ThreadPoolExecutor(6) as ex: list(ex.map(one, [(x, y) for x in range(tx0, tx1 + 1) for y in range(ty0, ty1 + 1)]))
    f = tempfile.NamedTemporaryFile(suffix='.tif', delete=False).name
    with rasterio.open(f, 'w', driver='GTiff', width=H.shape[1], height=H.shape[0], count=1, dtype='float32', crs='EPSG:3857',
                       transform=from_origin(tx0 * T - S0 / 2, S0 / 2 - ty0 * T, T / 512, T / 512), nodata=np.nan) as ds: ds.write(H, 1)
    return warp(f, GS, rs=Resampling.average if T / 512 < GS * k else Resampling.bilinear)
def gsi_tiles(cx, cy):
    """Japan: GSI's elevation tiles (cyberjapandata.gsi.go.jp/xyz/dem5a_png, 出典: 国土地理院, terms compatible with CC BY 4.0):
    RGB = round(h * 100) as a 24-bit signed integer, (128, 0, 0) where there's none. The finest that covers each cell wins."""
    import urllib.request, tempfile, io as _io
    S0 = 2 * math.pi * R
    out = None
    for name, z in (('dem5a_png', 15), ('dem5b_png', 15), ('dem_png', 14)):
        T = S0 / 2 ** z
        tx0, tx1 = int((cx[0] + S0 / 2) // T), int((cx[1] + S0 / 2) // T); ty0, ty1 = int((S0 / 2 - cy[1]) // T), int((S0 / 2 - cy[0]) // T)
        H = np.full(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), np.nan, np.float32)
        for ty in range(ty0, ty1 + 1):
            for tx in range(tx0, tx1 + 1):
                try: data = urllib.request.urlopen(urllib.request.Request(f'https://cyberjapandata.gsi.go.jp/xyz/{name}/{z}/{tx}/{ty}.png',
                                                                          headers={'User-Agent': 'harrier-course-tool/1.0'}), timeout=60).read()
                except Exception: continue
                a = np.asarray(Image.open(_io.BytesIO(data)).convert('RGB')).astype(np.int64)
                v = (a[..., 0] << 16) + (a[..., 1] << 8) + a[..., 2]
                h = np.where(v < 2 ** 23, v, v - 2 ** 24).astype(np.float32) * 0.01; h[v == 2 ** 23] = np.nan
                H[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = h
        f = tempfile.NamedTemporaryFile(suffix='.tif', delete=False).name
        with rasterio.open(f, 'w', driver='GTiff', width=H.shape[1], height=H.shape[0], count=1, dtype='float32', crs='EPSG:3857',
                           transform=from_origin(tx0 * T - S0 / 2, S0 / 2 - ty0 * T, T / 256, T / 256), nodata=np.nan) as ds: ds.write(H, 1)
        zz = warp(f, GS)
        print('  ', name, 'covers %.0f%%' % (100 * np.isfinite(zz).mean()), flush=True)
        out = zz if out is None else np.where(np.isnan(out), zz, out)
        if not np.isnan(out).any(): break
    return out
Z = glo30() if o.dtm == 'glo30' else national(o.dtm)
if np.isnan(Z).all(): sys.exit('no land')
if np.isnan(Z).mean() > 0.001 and o.dtm in ('dk', 'uk', 'be', 'mapterhorn', 'au'):
    print('land: %.0f%% has no survey, from GLO-30' % (100 * np.isnan(Z).mean())); Z = np.where(np.isnan(Z), glo30(), Z)
if np.isnan(Z).any():  # (holes: the nearest)
    from scipy import ndimage as ndi
    _, (ii, jj) = ndi.distance_transform_edt(np.isnan(Z), return_indices=True); Z = Z[ii, jj]
print('land', o.dtm[:60], gw, gh, 'z %.1f..%.1f' % (np.nanmin(Z), np.nanmax(Z)), flush=True)

# ---------------------------------------------------------------- the trees: canopy height, 1.2 m
def quadkey(la, lo, z=9):
    n = 2 ** z; x = int((lo + 180) / 360 * n)
    y = int((1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * n)
    return ''.join(str(((x >> (i - 1)) & 1) + 2 * ((y >> (i - 1)) & 1)) for i in range(z, 0, -1))
CS = 1.2
_, cw, ch_, ce, cn = grid(CS)
CHM = np.zeros((ch_, cw), np.float32)
KXd = 111320 * math.cos(math.radians(lat0))
keys = {quadkey(lat0 + n / 110540, lon0 + e / KXd) for e in (E0, E1) for n in (N0, N1)}
for q in keys:
    try:
        c = warp(f'/vsicurl/https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/{q}.tif', CS,
                 rs=Resampling.nearest, nodata=255)
        CHM = np.where(np.isnan(c), CHM, np.maximum(CHM, np.nan_to_num(c)))
    except Exception as e: print('canopy', q, e)
if o.dtm == 'us-or':  # Oregon's own canopy heights, from the same lidar: each crown as it was measured
    import tempfile
    dogami('CANOPY_HEIGHT_MODEL_MOSAIC', [mx0 + E0 * k - 60, mx0 + E1 * k + 60], [my0 + N0 * k - 60, my0 + N1 * k + 60], 1.0, f := tempfile.NamedTemporaryFile(suffix='.tif', delete=False).name)
    CHM = np.nan_to_num(warp(f, CS)).astype(np.float32) * 0.3048; CHM[(CHM < 0) | (CHM > 90)] = 0
print('canopy', cw, ch_, 'cells over 3 m: %.1f%%' % (100 * (CHM > 3).mean()), flush=True)

# ---------------------------------------------------------------- the buildings (OSM), 1 m
BS = 1.0
bw, bh = int(E1 - E0) + 1, int(N1 - N0) + 1
bimg = Image.new('F', (bw, bh), 0.0); dr = ImageDraw.Draw(bimg)
nb = 0
if o.osm:
    def en(lo, la):
        mx = math.radians(lo) * R; my = math.log(math.tan(math.pi / 4 + math.radians(la) / 2)) * R
        return (mx - mx0) / k, (my - my0) / k
    seen = set()
    for f in sorted(glob.glob(o.osm + '_*.xml')):
        try: root = ET.parse(f).getroot()
        except Exception: continue
        nodes = {nd.get('id'): (float(nd.get('lon')), float(nd.get('lat'))) for nd in root.iter('node')}
        for wy in root.iter('way'):
            if wy.get('id') in seen: continue
            tags = {t.get('k'): t.get('v') for t in wy.iter('tag')}
            if 'building' not in tags or tags.get('building') in ('no', 'roof', 'construction') or tags.get('location') == 'underground': continue
            pts = [nodes[nd.get('ref')] for nd in wy.iter('nd') if nd.get('ref') in nodes]
            if len(pts) < 4: continue
            seen.add(wy.get('id'))
            try: hgt = float(re.sub(r'[^0-9.]', '', tags.get('height', '')) or 0)
            except ValueError: hgt = 0
            if not hgt and tags.get('building:levels'):
                try: hgt = 3.2 * float(tags['building:levels']) + 1.5
                except ValueError: pass
            if not hgt: hgt = {'house': 8, 'garage': 3, 'shed': 3, 'garages': 3, 'hut': 3, 'kiosk': 3, 'toilets': 3.5, 'church': 15,
                               'apartments': 15, 'commercial': 10, 'industrial': 9, 'stadium': 16, 'grandstand': 9}.get(tags['building'], 7)
            xy = [en(*p) for p in pts]
            dr.polygon([(e - E0, N1 - n) for e, n in xy], fill=float(min(hgt, 80)))
            nb += 1
B = np.asarray(bimg)
print('buildings', nb, flush=True)

# a surface model (glo30) stands partly on the treetops in woods: take some of the canopy, smoothed to its 30 m, off it
if o.dtm == 'glo30' and o.dsm_trees > 0:
    from scipy import ndimage as ndi
    cg = ndi.uniform_filter(CHM, int(30 / CS))
    from scipy.interpolate import RegularGridInterpolator as RGI
    cgi = RGI((cn[::-1], ce), cg[::-1], bounds_error=False, fill_value=0)
    EG, NG = np.meshgrid(ge, gn)
    Z = Z - o.dsm_trees * cgi(np.stack([NG.ravel(), EG.ravel()], 1)).reshape(Z.shape)
# ---------------------------------------------------------------- the cloud
from scipy.interpolate import RegularGridInterpolator
land = RegularGridInterpolator((gn[::-1], ge), Z[::-1], bounds_error=False, fill_value=None)
xs, ys, zs, cs, nrs = [], [], [], [], []
EE, NN = np.meshgrid(ge, gn)
xs.append(EE.ravel()); ys.append(NN.ravel()); zs.append(Z.ravel()); cs.append(np.full(EE.size, 2)); nrs.append(np.ones(EE.size))
# trees: not where a building stands
EE, NN = np.meshgrid(ce, cn)
bi = np.clip((EE - E0).astype(int), 0, bw - 1); bj = np.clip((N1 - NN).astype(int), 0, bh - 1)
t = (CHM > 0.6) & (B[bj, bi] == 0)
te, tn, th = EE[t], NN[t], CHM[t]
tz = land(np.stack([tn, te], 1))
xs.append(te); ys.append(tn); zs.append(tz + th); cs.append(np.full(te.size, 5)); nrs.append(np.full(te.size, 2))
# roofs, flat, one return
jj, ii = np.nonzero(B > 0)
re_, rn_ = E0 + ii + 0.5, N1 - jj - 0.5
rz = land(np.stack([rn_, re_], 1)) + B[jj, ii]
for _ in range(3):  # (three returns a metre: build.py takes a roof for a patch with more than 1.5)
    xs.append(re_); ys.append(rn_); zs.append(rz); cs.append(np.ones(re_.size)); nrs.append(np.ones(re_.size))
cat = lambda L, ty: np.concatenate(L).astype(ty)
x, y = cat(xs, np.float32), cat(ys, np.float32)
np.savez_compressed(o.out, x=x, y=y, z=cat(zs, np.float32), c=cat(cs, np.uint8), rn=np.ones(x.size, np.uint8), nr=cat(nrs, np.uint8))
print('points', x.size, '->', o.out)
