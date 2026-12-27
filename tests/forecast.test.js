// The weather by what really comes at a place (js/sim/forecast.js, js/data/climate.js): its odds, picking a kind, and that a race
// from before it still has the weather it had. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } });
const { RNG } = await import('../js/util.js');
const { COURSES, TRACKS, courseById } = await import('../js/data/courses.js');
const { CLIMATE_AT, KINDS } = await import('../js/data/climate.js');
const F = await import('../js/sim/forecast.js');
const W = await import('../js/sim/weather.js');
const { meetForecast } = await import('../js/sim/race.js');
const { cleanSetup } = await import('../js/net/protocol.js');
const { buildMpRace, raceCheck, CHECKS, localPlayers } = await import('../js/ui/quickMulti.js');
const { soloRace, quickState } = await import('../js/ui/quick.js');
const { dailyRace } = await import('../js/ui/daily.js');
const { dailyOn } = await import('../js/game/daily.js');
const { dayCourse } = await import('../js/render/dayLook.js');

const HUM = [{ name: 'Ana', kit: 'red', level: 'star', str: 'allround' }, { name: 'Ben', kit: 'blue', level: 'star', str: 'allround' }];
const setup = (o = {}) => ({ kind: 'xc', place: 'glendoveer', div: 'hsB', ev: 0, field: 'dual', weather: 'live', seed: 31, ...o });
const roll = (id, s, o) => /** @type {any} */ (F.rollForecast(/** @type {any} */ (courseById(id)), new RNG(s), o));

test('every course and outdoor track has its odds (a new one: tools/climate/climate.py pick, fetch, build DIR itsname)', () => {
  for (const c of [...COURSES, ...TRACKS.filter((t) => !t.indoor)]) {
    const at = CLIMATE_AT[c.id];
    assert.ok(at, `${c.id} has no weather yet`);
    const all = at[0].reduce((a, r) => a + r[1], 0);
    assert.ok(Math.abs(all - 1e4) < 12 && at[0].every((r) => r.length === 6 && r.every(Number.isFinite) && KINDS[r[0]]), `${c.id}: ${all}`);
    assert.ok(Math.abs(at[2].reduce((a, b) => a + b, 0) - 100) < 5 && at[1].every((p) => p >= 0 && p <= 1), c.id);
  }
});
test('kinds come as often as the records say, each as what it is', () => {
  for (const id of ['glendoveer', 'balboa', 'carleton', 'toka', 'parliament', 'cinque']) {
    const odds = /** @type {Record<string, number>} */ (F.oddsAt(/** @type {any} */ (courseById(id)))), n = 6000, got = /** @type {Record<string, number>} */ ({});
    for (let s = 0; s < n; s++) {
      const fc = roll(id, s * 7919 + 13);
      got[fc.type] = (got[fc.type] ?? 0) + 1;
      if (fc.type === 'heat') assert.ok(fc.temp >= 27); else if (fc.rain0 === 0 && fc.type !== 'fog') assert.ok(fc.temp < 27, `${id} ${fc.type} ${fc.temp}`);
      assert.equal(fc.type === 'wind' ? fc.wind.speed >= 8 : true, true);
      assert.equal(fc.rain0 > 0, ['drizzle', 'rain', 'heavy', 'sleet', 'snow'].includes(fc.type));
      for (const k of ['pRain', 'pHeavier', 'pEase', 'pWind', 'pFrozen']) if (fc[k] != null) assert.ok(fc[k] >= 0 && fc[k] <= 1, k);
      if (s < 60) for (const l of [...W.forecastLines(fc), W.forecastShort(fc)]) assert.ok(!/undefined|NaN|null/.test(l), l);
    }
    for (const k of Object.keys({ ...odds, ...got })) assert.ok(Math.abs((got[k] ?? 0) / n - (odds[k] ?? 0)) < 0.025, `${id} ${k}: ${(got[k] ?? 0) / n}, the records ${odds[k]}`);
  }
});
test('a kind picked is what it is all race, and only what comes there is offered', () => {
  const at = (id) => F.wxChoices(/** @type {any} */ (courseById(id))).map(([k]) => k);
  assert.ok(!at('balboa').includes('snow') && !at('balboa').includes('sleet'), at('balboa').join());
  assert.ok(at('carleton').includes('snow') && at('glendoveer').includes('rain'));
  assert.equal(F.wxAt({ id: 'balboa' }, 'snow'), null);
  assert.deepEqual(F.wxChoices(null), []);
  for (const c of COURSES) for (const [k] of F.wxChoices(c)) for (let s = 0; s < 6; s++) {
    const fc = /** @type {any} */ (F.dayFor(c, s, k).forecast);
    assert.equal(fc.type, k);
    assert.deepEqual(W.realise(fc, new RNG(s)), [], `${c.id} ${k} changes`);
  }
});
test('early in the morning there is more mist, and nothing else changes', () => {
  let more = 0;
  for (let s = 0; s < 3000; s++) {
    const a = roll('vcp', s), b = roll('vcp', s, { early: true });
    if (a.type !== b.type) { more++; assert.ok(['mist', 'fog'].includes(b.type)); }
    assert.deepEqual({ ...b, type: a.type, sun: a.sun, sky: a.sky }, a);
  }
  const at = CLIMATE_AT.vcp, had = at[0].reduce((x, r) => x + (['mist', 'fog'].includes(KINDS[r[0]]) ? r[1] : 0), 0);
  assert.ok(Math.abs(more / 3000 - (at[3][0] + at[3][1] - had) / 1e4) < 0.03, `${more / 3000}`);
});
test('the sun is as the day is', () => {
  const n = /** @type {Record<string, number>} */ ({});
  for (let s = 0; s < 3000; s++) {
    const { type, sun } = roll('balboa', s); n[sun] = (n[sun] ?? 0) + 1;
    assert.ok({ mist: 'misty', fog: 'misty', clear: 'bright clear hazy', partly: 'clear hazy', wind: 'clear hazy', heat: 'clear hazy' }[type]?.includes(sun) ?? sun === 'none', `${type} ${sun}`);
  }
  assert.ok(n.bright > 90 && n.bright < 260, JSON.stringify(n));
});
test('a meet at another time of year: no snow in September, none of the summer in November', () => {
  for (let s = 0; s < 800; s++) {
    assert.ok(!['snow', 'sleet'].includes(roll('carleton', s, { month: 9.2 }).type));
    assert.notEqual(roll('toka', s, { month: 1 }).type, 'heat');
  }
});
test('online, everyone has the same day, and a game from before it is told so', () => {
  for (const wx of ['random', 'rain', 'fog']) {
    const s = /** @type {any} */ (cleanSetup(JSON.parse(JSON.stringify(setup({ wx }))), CHECKS));
    assert.equal(s.wx, wx);
    const a = buildMpRace(s, /** @type {any} */ (HUM)), b = buildMpRace(s, /** @type {any} */ (HUM));
    assert.deepEqual(a.forecast, b.forecast);
    assert.deepEqual(a.weather?.events, b.weather?.events);
    if (wx !== 'random') assert.equal(a.forecast?.type, wx);
    assert.notEqual(raceCheck(a), raceCheck(buildMpRace(/** @type {any} */ (setup()), /** @type {any} */ (HUM))));
  }
  assert.equal(/** @type {any} */ (cleanSetup(setup({ wx: 'lava' }), CHECKS)).wx, undefined);
  assert.equal(buildMpRace(/** @type {any} */ (setup({ wx: 'random', weather: 'settled' })), /** @type {any} */ (HUM)).weather, null);
});
test('what was run before keeps its weather', () => {
  const st = quickState({ course: 'glendoveer', wx: /** @type {any} */ ('snow') }, {});
  assert.equal(st.wx, 'snow'); assert.equal(quickState({ wx: /** @type {any} */ ('lava') }, {}).wx, 'random');
  assert.ok(soloRace(new RNG(5), st).forecast?.type);
  assert.equal(soloRace(new RNG(5), { ...st, wx: undefined, mp: localPlayers(undefined) }).forecast?.type, undefined);
  assert.equal(dailyRace(dailyOn(F.FROM_DAY - 1), 'X').forecast?.type, undefined);
  assert.ok(dailyRace(dailyOn(F.FROM_DAY), 'X').forecast?.type);
  const c = courseById('glendoveer');
  assert.equal(meetForecast(c, 5, 'k', 11, true)?.type, undefined); assert.ok(meetForecast(c, 5, 'k', 11)?.type);
  assert.ok(F.wasBefore(0) && !F.wasBefore(Date.UTC(2027, 1, 1)));
});
test('a course looks as the day is, and as itself where that is its own sky', () => {
  const v = /** @type {any} */ (courseById('vcp')), g = /** @type {any} */ (courseById('glendoveer'));
  assert.equal(dayCourse(v, null), v); assert.equal(dayCourse(v, 'clear'), v); assert.equal(dayCourse(g, 'rain'), g);
  assert.equal(dayCourse(v, 'rain').weather, 'rain'); assert.equal(dayCourse(v, 'rain'), dayCourse(v, 'heavy'));
  assert.equal(dayCourse(g, 'clear').weather, 'clear'); assert.notDeepEqual(dayCourse(g, 'clear').theme.sky, g.theme.sky);
});
test('records by weather: every day is the kind it says, and the book keeps each kind apart', async () => {
  const R = await import('../js/game/records.js'), none = new Set();
  for (const c of COURSES) for (let s = 0; s < 40; s++) {
    const fc = /** @type {any} */ (F.dayFor(c, s, null, 'morning').forecast), k = F.wxOf({ course: c, weather: {}, forecast: fc });
    if (k) assert.equal(k, fc.type); else { none.add(fc.type); assert.ok(!F.oddsAt(c)?.[/** @type {'fog'} */ (fc.type)], `${c.id} ${fc.type}`); }
  }
  assert.ok([...none].every((k) => k === 'mist' || k === 'fog'), [...none].join()); // (a mist so rare there that there's nothing to pick)
  assert.equal(F.wxOf({ course: { id: 'glendoveer' }, weather: {}, forecast: /** @type {any} */ ({ temp: 10, rain0: 0, wind: { speed: 2, to: 0 } }) }), null);
  const race = (/** @type {string} */ wx, /** @type {number} */ t) => {
    const r = /** @type {any} */ (soloRace(new RNG(31), { ...quickState({ kind: 'xc', course: 'glendoveer', div: 'hsB', field: 'dual' }, {}), wx }));
    r.runners.forEach((/** @type {any} */ x, /** @type {number} */ i) => { x.time = t + i; x.done = true; x.place = i + 1; }); r.results = () => r.runners.map((/** @type {any} */ x, /** @type {number} */ i) => ({ r: x, place: i + 1 }));
    return { r, out: R.recordRace(r) };
  };
  R.clearBook();
  const a = race('clear', 900), D = Math.round(a.r.D); race('rain', 950); const c = race('rain', 940), n = a.r.course.id;
  const times = (/** @type {string} */ wx) => R.topList(n, 'hsB', D, undefined, wx).slice(0, 2).map((m) => m.t);
  assert.deepEqual([times(''), times('clear'), times('rain'), times('fog')], [[900, 901], [900, 901], [940, 941], []]);
  assert.equal(R.topList(n, 'hsB', D)[0].w, 'clear');
  const me = (/** @type {string} */ wx) => R.pbsFor(n, 'hsB', D, { career: null, wx }).length;
  assert.deepEqual([me(''), me('rain'), me('snow')], [1, 1, 0]);
  assert.ok(c.out.lines.some((l) => /^Your best here in rain/.test(l.t)), c.out.lines.map((l) => l.t).join(' | '));
  R.clearBook();
});
