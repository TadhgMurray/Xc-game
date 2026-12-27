#!/usr/bin/env python3
"""How often each kind of weather comes at every course and outdoor track, at its race hours in its racing month, from the hourly
reports of the nearest good weather station: 20 years of them (2005-2024). Writes js/data/climate.js.

    python3 tools/climate/climate.py pick   DIR     the stations: near, at about the same height, and with reports of sky and weather
    python3 tools/climate/climate.py fetch  DIR     their reports (some 200 MB, kept in DIR so that only what is missing is asked for)
    python3 tools/climate/climate.py build  DIR     the table

With courses named after DIR, only theirs, in a minute or two: `pick DIR newcourse`, `fetch DIR newcourse`, `build DIR newcourse`.

The reports are METARs from the Iowa Environmental Mesonet (mesonet.agron.iastate.edu), whose materials are "in the public domain and
may be used freely by anyone for any lawful purpose"; it asks to be named. Nothing but standard Python, and node for the courses.
"""
import csv, datetime as dt, io, json, math, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.join(HERE, '../..'); IEM = 'https://mesonet.agron.iastate.edu/'
YEARS, PROBE, HALF = range(2005, 2025), (2008, 2014, 2022), 20  # days each side of the race's
NEAR, HIGH, TRIES = 130, 0.1, 5  # km at most; km a meter of height counts as; stations looked at for each place
# the outdoor tracks: lat, lon, meters up, the month of its meet (as SEASON in js/sim/weather.js counts them)
TRACKS = {'hayward': (44.0422, -123.0705, 135, 6.45), 'drake': (41.6050, -93.6560, 260, 4.9), 'hilmer': (34.0449, -117.8437, 220, 4.55),
          'franklinfield': (39.9500, -75.1900, 10, 4.8), 'myers': (30.2797, -97.7310, 160, 4.0), 'stanford': (37.4330, -122.1590, 25, 5.05),
          'arcadia': (34.1290, -118.0360, 150, 4.35), 'icahn': (40.7930, -73.9240, 5, 6.3), 'bislett': (59.9250, 10.7330, 40, 6.4),
          'louis2': (43.7276, 7.4156, 10, 7.33), 'letzigrund': (47.3828, 8.5036, 410, 9.15)}
AT = {'mtsac': (34.04690, -117.84130), 'lavern': (39.46024, -87.26064)}  # (courses with no fit)
# stations chosen by hand: the nearest was on a hilltop, or had a gap
SET = {'mandria': 'LIMF', 'bydgoszcz': 'EPBY', 'carleton': 'FBL', 'stolaf': 'FBL', 'harlow': 'BDU', 'galway': 'F70'}
# no station near, or one with other weather (over the range, on the dry coast): NASA's hourly analysis (power.larc.nasa.gov), which
# is rain, cloud, wind and temperature over some 50 km, told apart as at Christchurch and Wellington, where both are known (table.py)
GRID = ['barge', 'spa', 'saxton', 'agrodome', 'massey', 'bathurst', 'hpa']; TEST = {'halswell': 'NZCH', 'trentham': 'NZWN', 'stromlo': 'YSCB'}
# a station's machine sees no cloud above some 3,700 m, and pilots are told of none above 1,500: how often a "clear" sky is one, by satellite
SKIES = (2006, 2010, 2014, 2018, 2022)
# race hours on the clock there: cross country's are the morning's
MORNING, NIGHT, HOURS = (8, 12), (18, 22), {'toka': (18, 21), 'wood': (18, 21), 'yankton': (19, 22), 'brookside': (18, 21), 'bathurst': (16, 19)}

# the kinds of weather, each report one of them, the first that fits
KINDS = ['snow', 'sleet', 'heavy', 'rain', 'drizzle', 'fog', 'mist', 'heat', 'wind', 'clear', 'partly', 'overcast']
HOT, WINDY = 27, 8  # deg C; m/s (a fresh breeze)


def get(url, tries=6):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'climate-table/1.0'}), timeout=300) as r: return r.read()
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ConnectionError) as e:
            print('  again:', e, flush=True); time.sleep(5 * 2 ** i)
    raise SystemExit('no answer: ' + url[:200])

def kept(path, url):
    if not os.path.exists(path):
        b = get(url); open(path + '.part', 'wb').write(b); os.replace(path + '.part', path); time.sleep(0.2 if 'power.larc' in url else 1.5)
    return open(path, encoding='utf-8', errors='replace').read()

def places():
    js = ("Promise.all([import('./js/data/courses.js'),import('./js/sim/weather.js')]).then(([C,W])=>console.log(JSON.stringify("
          "C.COURSES.map(c=>[c.id,W.SEASON[c.id][1],c.temp]))))")
    out = {}
    for i, month, temp in json.loads(subprocess.run(['node', '-e', js], cwd=REPO, capture_output=True, text=True, check=True).stdout):
        if i in AT: la, lo = AT[i]
        else: F = json.load(open(os.path.join(REPO, f'tools/lidar/fits/{i}.json'))); la, lo = F['lat'], F['lon']
        z = float(re.search(r'"z0": *([-0-9.]+)', open(os.path.join(REPO, f'js/data/lidar/{i}.js')).read(4000))[1])
        out[i] = dict(lat=la, lon=lo, z=z, month=month, hours=HOURS.get(i, MORNING), temp=temp)
    for i, (la, lo, z, m) in TRACKS.items(): out[i] = dict(lat=la, lon=lo, z=z, month=m, hours=NIGHT, temp=None)
    return out

def km(a, b, c, d):
    p = math.pi / 180; h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))
def day(P): return round((P['month'] - 1) * 30.44) % 365  # of the year, from 0
def bin_(P): return day(P) // 10 * 10 + 5  # (reports are asked for ten days' worth of places at a time)

def ask(D, b, year, ids):
    """The reports of some stations around a day of the year. Files are by station, so nothing is asked for twice."""
    os.makedirs(f'{D}/obs', exist_ok=True)
    f = lambda s: f'{D}/obs/{s}-{b}-{year}.csv'
    want = sorted(s for s in ids if not os.path.exists(f(s)))
    for k in range(0, len(want), 25):
        part = want[k:k + 25]; mid = dt.datetime(year, 1, 1) + dt.timedelta(days=b)
        a, z = mid - dt.timedelta(days=HALF + 6), mid + dt.timedelta(days=HALF + 7)
        q = [('station', s) for s in part] + [('data', x) for x in 'tmpf dwpf sknt drct vsby skyc1 skyc2 skyc3 skyc4 wxcodes p01i'.split()]
        q += [('sts', a.strftime('%Y-%m-%dT00:00Z')), ('ets', z.strftime('%Y-%m-%dT00:00Z')), ('tz', 'Etc/UTC'), ('format', 'onlycomma'), ('missing', 'M'), ('trace', 'T'), ('report_type', '3')]
        t = get(IEM + 'cgi-bin/request/asos.py?' + urllib.parse.urlencode(q)).decode('utf-8', 'replace')
        head, *rows = t.splitlines()
        if not head.startswith('station,valid'): raise SystemExit('not reports: ' + t[:300])
        by = {s: [] for s in part}
        for r in rows:
            s = r.split(',', 1)[0]
            if s in by: by[s].append(r)
        for s in part: open(f(s), 'w').write('\n'.join([head] + by[s]))
        print(f'  day {b}, {year}: {len(part)} stations, {len(rows)} reports', flush=True); time.sleep(1.5)

num = lambda x: None if x in ('M', '', None) else float(x)
def reports(D, s, b, years, P, tz):
    """[(year, local time, report)] at a place's race hours, near its day."""
    out = []
    for y in years:
        f = f'{D}/obs/{s}-{b}-{y}.csv'
        if not os.path.exists(f): continue
        mid = dt.datetime(y, 1, 1) + dt.timedelta(days=day(P))
        for r in csv.DictReader(open(f)):
            t = dt.datetime.strptime(r['valid'], '%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone.utc).astimezone(tz).replace(tzinfo=None)
            h = t.hour + t.minute / 60
            if P['hours'][0] - (1.6 if P['hours'][0] == MORNING[0] else 0.6) <= h <= P['hours'][1] + 0.6 and abs((t - mid).days) <= HALF: out.append((y, t, r))
    return out

def sky(r):
    """how much cloud, 0 to 4 (clear, few, scattered, broken, all over), or None"""
    c = [r[f'skyc{i}'].strip() for i in (1, 2, 3, 4)]; k = {'CLR': 0, 'SKC': 0, 'NCD': 0, 'NSC': 0, 'CAV': 0, 'FEW': 1, 'SCT': 2, 'BKN': 3, 'OVC': 4, 'VV': 4}
    v = [k[x[:3].strip()] for x in c if x[:3].strip() in k]
    if v: return max(v)
    return 0 if (num(r['vsby']) or 0) >= 6 and r['wxcodes'] in ('M', '') else None  # (CAVOK: no cloud below 1,500 m, and 10 km of view)

def kind(r):
    """One report's weather: [(kind, share)], or None where it can't be told. A light rain of unknown amount is shared out (SPLIT)."""
    t, d, v, w = num(r['tmpf']), num(r['dwpf']), num(r['vsby']), num(r['sknt'])
    if t is None or v is None or w is None: return None
    t = (t - 32) / 1.8; d = None if d is None else (d - 32) / 1.8; w *= 0.5144; c = sky(r)
    codes = [] if r['wxcodes'] == 'M' else [x for x in r['wxcodes'].split() if not x.startswith(('VC', 'RE'))]
    has = lambda *k: any(any(x in q for x in k) for q in codes)
    if has('SN', 'SG', 'PL', 'GS', 'IC') or (has('UP', 'FZRA', 'FZDZ') and t <= 2):
        return [('snow' if has('SN', 'SG') and not has('RA', 'DZ', 'PL') and t <= 1 else 'sleet', 1)]
    p = r['p01i']; p = 0.0 if p == 'T' else num(p); p = None if p is None else p * 25.4
    if has('RA', 'UP', 'GR'):
        if any(x.startswith('+') for x in codes): return [('heavy', 1)]
        if any('RA' in x and not x.startswith('-') for x in codes): return [('rain', 1)]
        return [('drizzle', 'light', p)]
    if has('DZ'): return [('drizzle', 1)]
    if (any(re.fullmatch(r'(FZ)?FG', x) for x in codes) or v < 0.62) and not has('HZ', 'FU', 'DU', 'SA', 'BLSN'): return [('fog', 1)]
    raw = r['wxcodes']
    if re.search(r'MIFG|BCFG|PRFG', raw) or (has('BR') and v <= 3): return [('mist', 1)]
    if d is not None and t < 15 and t > -2 and t - d <= 1.5 and w < 2 and (c is not None and c <= 2): return [('mist', 1)]
    if t >= HOT: return [('heat', 1)]
    if w >= WINDY: return [('wind', 1)]
    if c is None: return None
    return [('clear' if c <= 1 else 'partly' if c <= 3 else 'overcast', 1)]
WET = {'snow', 'sleet', 'heavy', 'rain', 'drizzle'}

AIRPORT = re.compile(r'\b(AP|ARPT|AIRPORT|AIR|MUNI|MUNICIPAL|FIELD|INTL|INTERNATIONAL|TERMINAL|AFB|NAS)\b')
def stations(D):
    os.makedirs(D, exist_ok=True); S = []
    for r in csv.reader(io.StringIO(kept(f'{D}/stations.csv', IEM + 'sites/networks.php?network=_ALL_&format=csv&nohtml=on'))):
        if len(r) < 8 or r[6].strip(): continue
        net = r[7].strip(); old = net.endswith('_DCP') and re.fullmatch('[A-Z]{3}', r[0]) and AIRPORT.search(r[1].upper())
        if not net.endswith('ASOS') and not old: continue
        # (some big airports are listed with the river gauges only, from the day they were put there: their reports go back as far as the others')
        try: S.append(dict(id=r[0], name=r[1], lat=float(r[2]), lon=float(r[3]), z=float(r[4]), since='' if old else r[5][:4], net=net))
        except ValueError: pass
    return S
def zone(D, s):
    for f in json.loads(kept(f'{D}/net-{s["net"]}.json', IEM + f'geojson/network/{s["net"]}.geojson'))['features']:
        if f['properties']['sid'] == s['id']: return f['properties']['tzname']
    raise SystemExit('no time zone: ' + s['id'])

def pick(D, only=()):
    S, P, near = stations(D), {i: p for i, p in places().items() if not only or i in only}, {}
    for i, p in P.items():
        c = []
        for s in S:
            if abs(s['lat'] - p['lat']) > 1.5 or (s['since'] > '2008' and s['id'] not in SET.values()): continue
            k = km(p['lat'], p['lon'], s['lat'], s['lon'])
            if k <= NEAR: c.append((k + HIGH * abs(s['z'] - p['z']), k, s))
        near[i] = [] if i in GRID else [x for x in c if x[2]['id'] == SET[i]] if i in SET else sorted(c, key=lambda x: x[0])[:TRIES]
    for b in sorted({bin_(p) for p in P.values()}):
        for y in PROBE: ask(D, b, y, {s['id'] for i, p in P.items() if bin_(p) == b for _, _, s in near[i]})
    out = {}
    for i, p in P.items():
        best = None
        for cost, k, s in near[i]:
            z = zone(D, s); n = []
            for y in PROBE:
                R = [x for x in reports(D, s['id'], bin_(p), [y], p, ZoneInfo(z)) if x[1].hour + x[1].minute / 60 > p['hours'][0] - 0.6]; hours = {(t.date(), round(t.hour + t.minute / 60)) for _, t, r in R if kind(r)}
                n.append(len(hours) / ((2 * HALF + 1) * (p['hours'][1] - p['hours'][0] + 1)))
            # (a station that says little of the weather itself, "M" always, is no good)
            says = sum(r['wxcodes'] != 'M' for _, _, r in reports(D, s['id'], bin_(p), PROBE, p, ZoneInfo(z)))
            s = dict(s, km=round(k), tz=z, whole=[round(x, 2) for x in n], says=says)
            if sorted(n)[1] >= 0.8 and says >= 5 and min(n) > 0.4: best = s; break
            if best is None or sum(n) > sum(best['whole']) + 0.6: best = best if best and best['says'] >= 5 and sum(best['whole']) >= sum(n) else s
        out[i] = dict(p, station=best); b = best
        print(i, f"{b['id']} {b['name']}, {b['km']} km, {b['z'] - p['z']:+.0f} m, {b['whole']}, {b['says']}" if b else 'the grid' if i in GRID else 'NONE', flush=True)
    f = f'{D}/places.json'; was = json.load(open(f)) if only and os.path.exists(f) else {}
    json.dump({**was, **out}, open(f, 'w'), indent=1)

def skies(D, i, p, y):
    mid = dt.datetime(y, 1, 1) + dt.timedelta(days=day(p)); a, z = (mid + dt.timedelta(days=x) for x in (-HALF - 1, HALF + 1))
    if z.year > y: z = dt.datetime(y, 12, 31)
    if a.year < y: a = dt.datetime(y, 1, 1)
    return json.loads(kept(f'{D}/sky-{i}-{y}.json', 'https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=CLOUD_AMT&community=RE&time-standard=UTC&format=JSON'
                                 f"&latitude={p['lat']}&longitude={p['lon']}&start={a:%Y%m%d}&end={z:%Y%m%d}"))['properties']['parameter']['CLOUD_AMT']
TZ = {'hpa': 'Pacific/Honolulu', 'bathurst': 'Australia/Sydney', 'stromlo': 'Australia/Sydney'}  # (the rest: New Zealand)
def fetch(D, only=()):
    P = {i: p for i, p in json.load(open(f'{D}/places.json')).items() if not only or i in only}
    for i in P:
        if i in GRID or i in TEST:
            la, lo = P[i]['lat'], P[i]['lon']
            for y in YEARS: kept(f'{D}/grid-{i}-{y}.json', 'https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=T2M,T2MDEW,WS10M,WD10M,PRECTOTCORR,CLOUD_AMT&community=RE&time-standard=UTC&format=JSON'
                                 f'&latitude={la}&longitude={lo}&start={y}0101&end={y}1231')
            print('  grid', i, flush=True)
    P = {i: p for i, p in P.items() if p['station']}
    for i, p in P.items():
        for y in SKIES: skies(D, i, p, y)
    print('  the skies', flush=True)
    for b in sorted({bin_(p) for p in P.values()}):
        for y in YEARS: ask(D, b, y, {p['station']['id'] for p in P.values() if bin_(p) == b})

if __name__ == '__main__':
    if len(sys.argv) < 3 or sys.argv[1] not in ('pick', 'fetch', 'build'): raise SystemExit(__doc__)
    if sys.argv[1] == 'build':
        sys.path.insert(0, HERE); import table; table.build(sys.argv[2], sys.argv[3:])
    else: globals()[sys.argv[1]](sys.argv[2], sys.argv[3:])
