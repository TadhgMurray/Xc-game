"""The table of climate.py build: each place's odds and what each kind of weather is like there. js/data/climate.js says how to read it."""
import collections, datetime as dt, json, os, re, statistics as st
from zoneinfo import ZoneInfo
from climate import GRID, HALF, HOT, KINDS, MORNING, REPO, SKIES, TEST, TZ, WET, WINDY, YEARS, bin_, day, kind, num, places, reports, skies

LAPSE = 0.0065  # deg C a meter: a course higher than its station is that much colder

def label(R):
    """{(date, hour): (kind, share or 'light', amount, temp, wind, from)}: every hour once, by the report nearest it"""
    by = {}
    for y, t, r in R:
        k = kind(r)
        if not k: continue
        h = round(t.hour + t.minute / 60); off = abs(t.hour + t.minute / 60 - h); key = (t.date(), h)
        if key not in by or off < by[key][0]: by[key] = (off, (*k[0], None)[:3] + ((num(r['tmpf']) - 32) / 1.8, num(r['sknt']) * 0.5144, num(r['drct'])))
    return {k: v[1] for k, v in by.items()}

def grid(D, i, p, wet):
    """The same from NASA's hourly analysis. wet: mm in the hour from which it counts as rain falling here (over 50 km some falls somewhere much of the time)"""
    by, tz, a = {}, ZoneInfo(TZ.get(i, 'Pacific/Auckland')), p['hours'][0] - (p['hours'][0] == MORNING[0])
    for y in YEARS:
        J = json.load(open(f'{D}/grid-{i}-{y}.json')); G, up = J['properties']['parameter'], J['geometry']['coordinates'][2]
        mid = dt.datetime(y, 1, 1) + dt.timedelta(days=day(p))
        for k, t in G['T2M'].items():
            at = dt.datetime.strptime(k, '%Y%m%d%H').replace(tzinfo=dt.timezone.utc).astimezone(tz).replace(tzinfo=None)
            if not (a <= at.hour <= p['hours'][1] and abs((at - mid).days) <= HALF): continue
            d, w, f, r, c = (G[x][k] for x in ('T2MDEW', 'WS10M', 'WD10M', 'PRECTOTCORR', 'CLOUD_AMT'))
            if min(t, d, w, r) < -90: continue
            t += (up - p['z']) * LAPSE; d += (up - p['z']) * LAPSE
            if r >= wet: q = ('snow' if t <= 1 else 'sleet' if t <= 2 else 'heavy' if r >= wet + 4 else 'rain' if r >= wet + 1 else 'drizzle')
            elif t - d <= 1.8 and w < 2.5: q = 'fog' if t - d <= 0.4 else 'mist'
            elif t >= HOT: q = 'heat'
            elif w >= WINDY: q = 'wind'
            else: q = sky(c)
            by[(at.date(), at.hour)] = (q, 1, None, t, w, f)
    return by
def sky(c): return 'clear' if c < 60 else 'partly' if c < 97 else 'overcast'  # percent of it under cloud, as from above
def high(D, i, p, by, tz):
    """of the hours the station calls clear, the parts that are so, partly cloudy and overcast"""
    n = collections.Counter()
    for y in SKIES:
        for k, c in skies(D, i, p, y).items():
            at = dt.datetime.strptime(k, '%Y%m%d%H').replace(tzinfo=dt.timezone.utc).astimezone(tz)
            if c >= 0 and by.get((at.date(), at.hour), ' ')[0] == 'clear': n[sky(c)] += 1
    return [(k, n[k] / sum(n.values())) for k in ('clear', 'partly', 'overcast') if n[k]] or [('clear', 1)]
def haze(R):
    """how often in 10,000 fair reports (clear, partly cloudy, hot) there is haze, smoke or dust, or a view under 10 km"""
    n = [0, 0]
    for _, _, r in R:
        k = kind(r)
        if k and k[0][0] in ('clear', 'partly', 'heat'): n[0] += 1; n[1] += bool(re.search('HZ|FU|DU', r['wxcodes'])) or (num(r['vsby']) or 10) < 6
    return round(n[1] / max(1, n[0]) * 10000)
def share(by, ks): return sum(v[0] in ks for v in by.values()) / len(by)

def build(D, only=()):
    hazy = {}; P = {i: p for i, p in json.load(open(f'{D}/places.json')).items() if not only or i in only}; now = places(); all_, light = {}, []
    if not only and set(P) != set(now): raise SystemExit('pick again: ' + ', '.join(sorted(set(P) ^ set(now))))
    rf = os.path.join(REPO, 'tools/climate/record.json'); jf = os.path.join(REPO, 'js/data/climate.js')
    rec = json.load(open(rf)) if os.path.exists(rf) else {}
    out = {m[1]: json.loads(m[2]) for m in re.finditer(r'^(\w+): (\[.*\]),$', open(jf).read(), re.M)} if only else {}
    known = rec.get('_', {}); rec = rec if only else {}
    for i, p in P.items():
        s = p['station']
        if s: R = list(reports(D, s['id'], bin_(p), YEARS, p, ZoneInfo(s['tz']))); all_[i] = label(R); hazy[i] = haze(R)
        light += [v[2] for v in all_.get(i, {}).values() if v[1] == 'light' and v[2] is not None]
    # a light rain is a drizzle where it brings under 1 mm in the hour; where no amount is given, as often as where one is
    split = known['split'] if only else sum(x < 1 for x in light) / len(light)
    if not only: print(f'light rain with an amount: {len(light)} hours, {split:.0%} of them under 1 mm')
    wet = known.get('wet')
    if not only:
        gap = {w / 20: sum(share(grid(D, i, P[i], w / 20), WET) - share(all_[i], WET) for i in TEST) for w in range(1, 41)}
        wet = min(gap, key=lambda w: abs(gap[w])); print(f'the grid: rain from {wet} mm an hour')
        for i in TEST:
            G = grid(D, i, P[i], wet); print(' ', i, 'grid / station:', ', '.join(f'{k} {share(G, {k}):.1%} / {share(all_[i], {k}):.1%}' for k in KINDS))
    for i, p in P.items():
        s = p['station']; by = all_[i] if s else grid(D, i, p, wet); dz = (s['z'] - p['z']) * LAPSE if s else 0
        W, T, V, days, rose = collections.Counter(), collections.defaultdict(list), collections.defaultdict(list), collections.defaultdict(set), [0.0] * 8
        turn, low, n = {'dry': [0, 0], 'gray': [0, 0], 'wet': [0, 0]}, collections.Counter(), 0
        up = high(D, i, p, by, ZoneInfo(s['tz'])) if s else None
        flat = lambda v: v[0] if v[1] != 'light' or v[2] is None or v[2] < 1 else 'rain'
        for (d, h), v in by.items():
            if h <= 8 and p['hours'] == list(MORNING): low[v[0]] += 1; low['all'] += 1
            if h < p['hours'][0]: continue
            n += 1; q, how, mm, t, w, a = v; t += dz
            for q, part in up if q == 'clear' and s else [(q, 1)] if how != 'light' else [('drizzle', split), ('rain', 1 - split)] if mm is None else [('drizzle' if mm < 1 else 'rain', 1)]:
                W[q] += part; T[q].append(t); V[q].append(w); days[q].add(d)
            if a is not None and w > 1: rose[round(a / 45) % 8] += w
            nxt = by.get((d, h + 1))
            if nxt:
                was = 'wet' if flat(v) in WET else 'gray' if flat(v) in ('overcast', 'fog') else 'dry'
                turn[was][0] += 1; turn[was][1] += (flat(nxt) in WET) != (was == 'wet')
        years = len({d.year for d, _ in by})
        # (a kind seen on one day in twenty years is left out: as likely as not a fault of the instrument)
        K = [k for k in KINDS if W[k] and len(days[k]) >= 2]; tot = sum(W[k] for k in K)
        sd = lambda a, least, few: round(max(least, st.pstdev(a) if len(a) > 3 else few), 1)
        rows = [[KINDS.index(k), max(1, round(W[k] / tot * 10000)), round(st.mean(T[k]), 1), sd(T[k], 0.8, 2), round(st.mean(V[k]), 1), sd(V[k], 0.3, 1)] for k in K]
        q = lambda a: round(a[1] / a[0], 3) if a[0] >= 40 else None
        rs = sum(rose) or 1; early = [round(low[k] / low['all'] * 10000) if low['all'] else dict((KINDS[r[0]], r[1]) for r in rows).get(k, 0) for k in ('mist', 'fog')]
        dry = q(turn['dry']) or 0
        out[i] = [rows, [dry, dry if q(turn['gray']) is None else q(turn['gray']), q(turn['wet']) or 0.4], [round(x / rs * 100) for x in rose], early + [hazy.get(i, 0)]]
        rec[i] = dict(station=s['id'] if s else 'NASA POWER', name=s['name'] if s else 'hourly analysis', km=s['km'] if s else 0, up=round(s['z'] - p['z']) if s else 0, hours=n, years=years, month=p['month'], clock=p['hours'],
                      temp=round(sum(sum(T[k]) for k in K) / sum(len(T[k]) for k in K), 1), was=p['temp'], wind=round(sum(sum(V[k]) for k in K) / sum(len(V[k]) for k in K), 1), odds={k: round(W[k] / tot, 4) for k in K},
                      left={k: len(days[k]) for k in KINDS if W[k] and k not in K}, wetDays=len({d for k in WET for d in days[k]}))
        if n < 2000 or years < 14: print('few reports:', i, n, years)
    head = f'''// How often each kind of weather comes at each course and outdoor track, in its race hours within {HALF} days of its race's, from
// {YEARS[0]}-{YEARS[-1]} hourly reports of the nearest good weather station (tools/climate/climate.py; do not edit). The reports: Iowa
// Environmental Mesonet, Iowa State University, in the public domain; for {len(GRID)} places with no station near, NASA's POWER analysis
// (free to use with credit, CC BY 4.0: registry.opendata.aws/nasa-power).
// A place: [kinds, turns, winds, early]. kinds: [which of KINDS, how often in 10,000, temperature and its spread, wind and its spread
// (deg C and m/s at 10 m)], one report being one kind, the first that fits: heat is {HOT} deg C and up, wind {WINDY} m/s and up (both
// dry), fog under 1 km of view, mist under 5 km or lying low on a cool, clear, still morning, partly 3 to 7 eighths of cloud
// (what a station can't see, high cloud, is from NASA's CERES satellites).
// turns: the chance that it is wet an hour later when dry, when gray, and dry when wet. winds: percent from the north, northeast ...
// northwest. early: how often in 10,000 there is mist, and fog, at 7 and 8 in the morning; and haze, of all fair hours.
// THE ODDS OF A PLACE STAY AS THEY ARE once players have them: the race of the day and a career's meets are worked out from them each
// time, so others would change races already run. New places are only added.
/** @typedef {{'snow'|'sleet'|'heavy'|'rain'|'drizzle'|'fog'|'mist'|'heat'|'wind'|'clear'|'partly'|'overcast'}} WxKind */
/** @type {{WxKind[]}} */
export const KINDS = {json.dumps(KINDS).replace('"', "'")};
/** @type {{Record<string, [number[][], number[], number[], number[]]>}} */
export const CLIMATE_AT = {{
'''
    open(jf, 'w').write(head + ''.join(f"{i}: {json.dumps(v, separators=(',', ':'))},\n" for i, v in sorted(out.items())) + '};\n')
    rec['_'] = dict(split=round(split, 3), wet=wet)
    json.dump(rec, open(rf, 'w'), separators=(',', ':'), sort_keys=True); open(rf, 'a').write('\n')
    print(len(out), 'places')
