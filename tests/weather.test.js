// Race-day weather (js/sim/weather.js): forecasts, changes during the race, and what they do
// to the ground and the times. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, TRACKS, raceDistance, courseById } = await import('../js/data/courses.js');
const { Race, meetForecast } = await import('../js/sim/race.js');
const W = await import('../js/sim/weather.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const K = await import('../js/game/career.js');
const { HS_TEAMS } = await import('../js/data/names.js');

function race(id, div, seed, cfg = {}) {
  const course = courseById(id);
  const f = makeField(new RNG(seed), { divKey: div, nTeams: 5 });
  return new Race({ course, divKey: div, distance: raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor(div.startsWith('pro') ? 'pro' : div.startsWith('hs') ? 'hs' : 'college'), seed, ...cfg });
}
// a forecast with everything fixed: rain0 from the start, nothing changes unless asked
const fixed = (o = {}) => ({ v: 1, temp: 10, sky: o.rain0 ? 'overcast' : 'clear', rain0: 0, kind0: o.rain0 ? 'rain' : null, ground: 0, pFrozen: 0, base: 0, pRain: 0, pHeavier: 0, pEase: 0, window: [0.3, 0.5], peak: 0.6, tempDrop: 2, wind: { speed: 2, to: 0 }, pWind: 0, windKind: 'up', ...o });

test('forecasts are honest numbers, and say so in plain lines', () => {
  for (const c of COURSES) for (let s = 1; s <= 25; s++) {
    const fc = W.makeForecast(c, new RNG(s * 31 + 7), { typicalWind: 3 });
    for (const k of ['pRain', 'pHeavier', 'pEase', 'pWind', 'pFrozen']) if (fc[k] != null) assert.ok(fc[k] >= 0 && fc[k] <= 1, `${c.id} ${k}`);
    assert.ok(fc.window[0] < fc.window[1] && fc.window[0] >= 0 && fc.window[1] <= 1);
    assert.ok(fc.rain0 >= 0 && fc.rain0 <= 1 && Number.isFinite(fc.temp));
    assert.ok(fc.kind0 == null || ['rain', 'sleet', 'snow'].includes(fc.kind0));
    if (fc.kind0 === 'snow' || fc.kind0 === 'sleet') assert.ok(W.CLIMATE[c.id].snow > 0 && fc.temp <= 5, `${c.id}: frozen only at cold venues`);
    const lines = W.forecastLines(fc, c);
    assert.ok(lines.length >= 1 && lines.length <= 4); // nothing is said of what is as usual
    if (/chance of (light )?rain/.test(W.forecastShort(fc))) assert.ok(!lines.some((l) => /chance of (light )?rain/.test(l)), 'the chance of rain is said once');
    assert.ok(lines.every((l) => l.length > 10 && !/undefined|NaN/.test(l)), lines.join(' | '));
    assert.ok(!/undefined|NaN/.test(W.forecastShort(fc)));
  }
  // the chances are the chances: over many days at a wet venue, rain arrives about as often as forecast
  const glen = courseById('glendoveer');
  let said = 0, came = 0, n = 0;
  for (let s = 1; s <= 400; s++) {
    const fc = W.makeForecast(glen, new RNG(s), { typicalWind: 2 });
    if (fc.rain0 > 0) continue;
    n++; said += fc.pRain;
    if (W.realise(fc, new RNG(s + 99991)).some((e) => e.say === 'starts')) came++;
  }
  assert.ok(Math.abs(came / n - said / n) < 0.08, `forecast ${(said / n).toFixed(2)}, came ${(came / n).toFixed(2)}`);
});

test('the same seed gives the same weather and the same race', () => {
  const a = race('parliament', 'proM', 11), b = race('parliament', 'proM', 11);
  assert.deepEqual(a.forecast, b.forecast);
  assert.deepEqual(a.weather.events, b.weather.events);
  a.simulateToEnd(0.25); b.simulateToEnd(0.25);
  assert.deepEqual(a.results().map((r) => r.r.time), b.results().map((r) => r.r.time));
  assert.equal(a.weather.summary(), b.weather.summary());
  // and a different seed can give different weather
  const seen = new Set();
  for (let s = 1; s <= 12; s++) seen.add(JSON.stringify(race('parliament', 'proM', s).forecast));
  assert.ok(seen.size > 6);
});

test('a wet day is slower by a believable amount, and soaks the soft ground', () => {
  const time = (fc, seed) => { const r = race('lavern', 'colM', seed, { forecast: fc }); r.simulateToEnd(0.25); return r; };
  let dry = 0, heavy = 0, soft = 0;
  let mudDry = 0, mudWet = 0;
  for (const seed of [2]) {
    const d = time(fixed(), seed), h = time(fixed({ rain0: 0.8 }), seed), s = time(fixed({ rain0: 0.8, ground: 0.35 }), seed);
    dry += d.results()[0].r.time; heavy += h.results()[0].r.time; soft += s.results()[0].r.time;
    for (let i = 0; i < d.track.D; i += 10) { mudDry += d.track.mudAt(i); mudWet += h.track.mudAt(i); }
  }
  const pc = (x) => (x / dry - 1) * 100;
  assert.ok(pc(heavy) > 1 && pc(heavy) < 5, `heavy rain throughout: ${pc(heavy).toFixed(2)}% slower`);
  assert.ok(pc(soft) > pc(heavy) && pc(soft) < 8, `heavy rain on a soaked course: ${pc(soft).toFixed(2)}% slower`);
  assert.ok(mudWet > mudDry * 1.2, 'rain softens the course');
});

test('rain that arrives mid-race is called, softens the ground and shows in the results', () => {
  const fc = fixed({ pRain: 1, window: [0.25, 0.3], peak: 0.85 });
  const r = race('vcp', 'hsB', 5, { forecast: fc });
  const ev = r.weather.events;
  assert.ok(ev.length && ev[0].say === 'starts' && ev[0].f >= 0.25 && ev[0].f <= 0.3);
  const wet0 = r.track.wet;
  assert.equal(r.weather.state().rain, 0);
  r.simulateToEnd(0.25);
  assert.ok(r.track.wet > wet0 + 0.1, 'the ground got wetter');
  assert.ok(r.events.some((e) => e.type === 'weather' && /rain|drizzle/i.test(e.text)), 'commentary on the rain');
  assert.match(r.weather.summary(), /from \d\.\d mi/); // high school at Van Cortlandt: in miles
  assert.match(r.weather.chip().text, /°C · wind \d+ m\/s/);
});

test('wind can freshen mid-race; snow falls and lies only when cold', () => {
  const up = race('parliament', 'proM', 4, { forecast: fixed({ pWind: 1, windKind: 'up', wind: { speed: 2, to: 1 } }) });
  up.simulateToEnd(0.25);
  assert.ok(up.wind.speed > 3.5, `wind now ${up.wind.speed}`);
  assert.ok(up.events.some((e) => e.type === 'weather' && /wind/.test(e.text)));
  const cold = race('holyrood', 'proM', 4, { forecast: fixed({ temp: -1, rain0: 0.7, kind0: 'snow', sky: 'overcast' }) });
  assert.ok(cold.weather.state().snowing);
  cold.simulateToEnd(0.25);
  assert.ok(cold.weather.snow > 0.25, 'snow lying by the end');
  assert.match(cold.weather.summary(), /snow/i);
  const warm = race('holyrood', 'proM', 4, { forecast: fixed({ temp: 9, rain0: 0.7 }) });
  warm.simulateToEnd(0.25);
  assert.equal(warm.weather.snow, 0);
});

test('the career meet preview shows the forecast the race then uses; a track has one outdoors, and no weather without it', () => {
  const c = K.newCareer({ first: 'Wx', last: 'Test', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack' });
  const e = c.sched.find((x) => x.meet && !x.meet.track);
  const fc = K.meetForecastFor(c, e.meet);
  assert.deepEqual(K.meetForecastFor(c, e.meet), fc, 'stable between looks');
  c.wi = c.sched.indexOf(e);
  const r = K.buildMeet(c, e.meet);
  assert.deepEqual(r.forecast, fc);
  assert.deepEqual(r.wind, fc.wind);
  assert.ok(!TRACKS[0].indoor && meetForecast(TRACKS[0], 1)); assert.equal(meetForecast(/** @type {any} */ (TRACKS.find((x) => x.indoor)), 1), null);
  const f = makeField(new RNG(1), { divKey: 'colM', nTeams: 2 });
  const t = new Race({ course: TRACKS[0], divKey: 'colM', distance: 5000, entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 1 });
  assert.ok(!t.weather);
});

// Coldest and warmest month's mean temperature, °C: NOAA's U.S. Climate Normals 1991-2020, the nearest
// station with all twelve months
const NORMALS = {
  riverside: [13.4, 26.8], // Riverside Citrus Exp, CA (USC00047473)
  pomona: [12.3, 25.3], // Pomona/Fairplex, CA (USC00047050)
  wartburg: [-8.8, 22.3], // Tripoli, IA (USC00138339)
  lubbock: [5.7, 27.3], // Lubbock Wfo, TX (USC00415409)
  ohiontr: [-1.2, 23.7], // Newark Heath Ap, OH (USW00004858)
  colfax: [-0.6, 19.8], // Pullman 2 Nw, WA (USC00456789)
  lockhaven: [-3.0, 22.8], // Lock Haven Sewage Plt, PA (USC00365109)
  fortdodge: [-8.7, 22.4], // Ft Dodge 5NNW, IA (USC00132999)
  ames: [-6.8, 22.9], // Ames Muni Ap, IA (USW00094989)
  unm: [2.7, 26.1], // Albuquerque Intl Ap, NM (USW00023050)
  genesee: [-3.2, 22.4], // Rochester Gtr Intl Ap, NY (USW00014768)
  fredonia: [-2.3, 22.3], // Fredonia, NY (USC00303033)
  cedarville: [-1.0, 23.4], // Xenia 6 Sse, OH (USC00339361)
  calvin: [-4.6, 21.8], // East Grand Rapids, MI (USC00202375)
  pennstate: [-2.7, 22.3], // State College, PA (USC00368449)
  thetford: [-7.9, 20.8], // Union Village Dam, VT (USC00438556)
  principia: [-0.7, 25.9], // St Charles Co Ap, MO (USW00053904)
  devens: [-3.9, 22.4], // Fitchburg Muni Ap, MA (USW00004780)
  stjames: [-4.9, 22.8], // Lisle-Morton Arboretum, IL (USC00115097)
  bethpage: [0, 24.1], // Farmingdale Ap, NY (USW00054787)
  killens: [2.2, 25.5], // Dover, DE (USC00072730)
  ponaganset: [-3.0, 21.6], // North Foster, RI (USC00375270)
  oakville: [4.6, 25.8], // Moulton 2, AL (USC00015635)
  queensbury: [-7.4, 21.3], // Glens Falls Farm, NY (USC00303284)
  gardner: [-5.5, 20.9], // Ashburnham, MA (USC00190190)
  goddard: [-1.0, 23.6], // Providence T. F. Green, RI (USW00014765)
  masterson: [1.1, 24.8], // Lexington Bluegrass Airport, KY (USW00093820)
  polegreen: [2.6, 25.8], // Sandston, VA (USC00447541)
  highland: [-2.6, 22.3], // Norton, MA (USC00195984)
  gcsu: [7.5, 27.7], // Milledgeville, GA (USC00095874)
  bourbon: [0, 24.4], // Cynthiana, KY (USC00151998)
  belfast: [-6.8, 19.3], // Belfast, ME (USC00170480)
  ungxc: [5.8, 26], // Gainesville, GA (USW00053838)
  deerfield: [-2.1, 23.1], // Woonsocket, RI (USC00379423)
  rvxc: [-0.7, 24.2], // Mount Holly, NJ (USC00286964)
  amend: [-2.8, 22.9], // Billings, MT (USW00024033)
  choctaw: [8.3, 27.8], // Jackson, MS (USW00003940)
  natchitoches: [9.7, 29.7], // Natchitoches, LA (USC00166582)
  parkhurst: [-12.2, 20.9], // Jamestown, ND (USW00014919)
  cabell: [1.9, 25.4], // Pea Ridge, WV (USC00466912)
  hpa: [19.4, 23.1], // Puukohola Heiau, HI (USC00518422), 4.6 cooler for being 710 m higher
  spokane: [-1.6, 21.7], // Spokane, WA (USW00024157)
  abbey: [15.4, 27.4], // Saint Leo, FL (USC00087851)
  blueriver: [-2.2, 23.6], // Shelbyville, IN (USC00127999)
  timpanogos: [0.3, 26], // Provo, UT (USC00427064)
  cottonwood: [8.4, 29.5], // Waco, TX (USC00419417)
  silvercreek: [-1.8, 23.6], // Akron, OH (USW00014813)
};
test('every venue has a believable year: its warmest and coldest months', () => {
  const odd = { belgrade: 'its race day was a 24 °C one in March' };
  for (const [id, [swing, month]] of Object.entries(W.SEASON)) {
    const c = courseById(id), jul = W.seasonTemp(c, 7.65), jan = W.seasonTemp(c, 1.65);
    const hot = Math.max(jul, jan), cold = Math.min(jul, jan);
    assert.ok(month >= 1 && month < 13, `${id}: month ${month}`);
    assert.ok(Math.abs(swing) <= 17, `${id}: swing ${swing}`); // (North Dakota has 16.6)
    if (!(id in odd)) assert.ok(hot > 13.5 && hot < 34 && cold > -15, `${id}: ${cold.toFixed(1)} to ${hot.toFixed(1)} °C`);
    const n = NORMALS[id];
    if (!n) continue;
    assert.ok(Math.abs(swing - (n[1] - n[0]) / 2) < 0.2, `${id}: swing ${swing} against ${n}`);
    // race days are run in the daytime, so a venue's year may sit a little above the monthly means
    assert.ok(hot - n[1] > -1 && hot - n[1] < 8 && cold - n[0] > -1 && cold - n[0] < 8, `${id}: ${cold.toFixed(1)} to ${hot.toFixed(1)} against ${n}`);
  }
});

test('weather: below freezing has a real minus', () => {
  const at = courseById('nuttycombe') ?? COURSES[0];
  const fc = { ...meetForecast(at, 3, 'x', 11), temp: -4 };
  assert.match(W.forecastShort(fc), /^−4°C/);
  assert.match(W.forecastLines(fc)[0], /^−4°C/);
});
