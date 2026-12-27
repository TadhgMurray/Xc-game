// The time of day each race is run at, and its light: by day nothing changes, and a race's result never does.
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } });
const { courseById, DIVISIONS } = await import('../js/data/courses.js');
const { HOURS, cleanHour, clockText, hourOf, hourText, startTime } = await import('../js/data/hours.js');
const { lampsOf, lightOf, themeIn } = await import('../js/render/light.js');
const { lookKey } = await import('../js/render/bakeCache.js');
const { cleanSetup } = await import('../js/net/protocol.js');
const { pictureOf, raceFrom } = await import('../js/render/viewPack.js');
const { CHECKS } = await import('../js/ui/quickMulti.js');
const { soloRace, quickState } = await import('../js/ui/quick.js');
const { RNG } = await import('../js/util.js');

const at = (/** @type {string} */ meetName, /** @type {string} */ id, D = 5000, div = 'colM') => startTime({ course: courseById(id), meetName, D, div: /** @type {any} */ (DIVISIONS)[div] });

test('a meet is always run at its own time, the real one where it is known', () => {
  assert.equal(at('Great Park Nationals', 'wood')?.hour, 'night');
  assert.equal(at('Toka Sticks Golf Club Invitational', 'toka')?.hour, 'night');
  assert.equal(at('Payton Jordan Invitational', 'stanford')?.hour, 'night');
  assert.equal(at('NCAA Outdoor Championships', 'hayward', 1500)?.hour, 'evening');
  assert.equal(at('US Championships', 'drake', 1500, 'proM')?.hour, 'day');
  assert.equal(at('NCAA Championships', 'lavern')?.t, '10:10');
  assert.deepEqual(at('Holmdel Park Invitational', 'holmdel', 5000, 'hsB'), at('Holmdel Park Invitational, JV race', 'holmdel', 5000, 'hsB'));
  assert.equal(startTime({ course: { ...courseById('drake'), indoor: true }, meetName: 'x', D: 1609, div: DIVISIONS.hsB }), null);
});
test('no cross country race is run in the dark where there are no lights', () => {
  for (const id of ['vcp', 'mtsac', 'holmdel', 'crystal', 'lavern', 'bathurst']) for (const n of ['Dual meet', 'Invitational', 'Championship', 'Nationals', 'World champs']) {
    for (const d of ['hsB', 'hsG', 'colM', 'colW', 'proM', 'proW']) assert.notEqual(at(`${courseById(id)?.name} ${n}`, id, 5000, d)?.hour, 'night', `${id} ${n} ${d}`);
  }
});
test('the big track meets are in the evening or at night', () => {
  for (const n of ['State championship', 'Big Ten Outdoor Championships', 'Weltklasse Zürich', 'League championship', 'West sectional']) assert.match(String(at(n, 'letzigrund', 1609)?.hour), /evening|night/, n);
});
test('a race at random has one of the times such races have there: by its seed, the same for everybody', () => {
  const run = (/** @type {string} */ id, /** @type {any} */ div, /** @type {string} */ label, /** @type {number} */ D) => {
    /** @type {Record<string, number>} */ const n = {};
    for (let seed = 0; seed < 300; seed++) {
      const course = courseById(id), race = { course, D, div: DIVISIONS[/** @type {'hsB'} */ (div)], meetName: `${course?.name} ${label}`, cfg: { hour: 'random', seed } }, h = hourOf(race);
      assert.equal(hourOf(structuredClone(race)), h);
      assert.match(hourText(race), /^\d+:\d\d [ap]m$/);
      n[h] = (n[h] ?? 0) + 1;
    }
    return n;
  };
  const vcp = run('vcp', 'hsB', 'Invitational', 4000), hay = run('hayward', 'colM', 'NCAA final', 5000);
  assert.ok(vcp.morning > 30 && vcp.day > 30 && !vcp.night && !vcp.evening, JSON.stringify(vcp));
  assert.ok(hay.evening + hay.night > 150 && !hay.morning, JSON.stringify(hay));
  assert.deepEqual(run('toka', 'hsB', 'Invitational', 5000), { night: 300 }); // (lit for its own meet, and raced only then)
});
test('a quick race with no choice yet is at random, and one everybody has keeps its meet\'s own time', () => {
  assert.equal(quickState({}, {}).hour, 'random'); assert.equal(quickState({ hour: /** @type {any} */ ('noon') }, {}).hour, 'random');
  const { hour: _, ...own } = quickState({ course: 'toka' }, {}), race = soloRace(new RNG(5), own);
  assert.equal(race.cfg.hour, undefined); assert.equal(hourOf(race), 'night');
});
test('a quick race is run at the hour picked, everywhere it is drawn', () => {
  const st = quickState({ course: 'vcp', hour: /** @type {any} */ ('night') }, {}), race = soloRace(new RNG(5), st);
  assert.equal(hourOf(race), 'night'); assert.equal(hourText(race), 'night');
  assert.equal(hourOf(raceFrom(structuredClone({ ...pictureOf(/** @type {any} */ (race)), track: { ...race.track } }))), 'night');
  const own = soloRace(new RNG(5), { ...quickState({ course: 'vcp' }, {}), hour: undefined });
  assert.equal(own.cfg.hour, undefined); assert.match(hourText(own), /^\d+:\d\d am$/);
  // the light says nothing of how it is run
  while (!race.done) { race.step(0.25); own.step(0.25); }
  assert.deepEqual(race.runners.map((r) => r.time), own.runners.map((r) => r.time));
});
test('the hour a host picks reaches everyone, and nothing else does', () => {
  const s = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 3 };
  assert.equal(cleanSetup({ ...s, hour: 'evening' }, CHECKS)?.hour, 'evening'); assert.equal(cleanSetup({ ...s, hour: 'random' }, CHECKS)?.hour, 'random');
  for (const hour of [undefined, 'noon', 7, 'constructor']) assert.ok(!('hour' in /** @type {object} */ (cleanSetup({ ...s, hour }, CHECKS))));
  assert.equal(cleanHour('toString'), null);
  assert.equal(clockText('12:05'), '12:05 pm'); assert.equal(clockText('00:10'), '12:10 am'); assert.equal(clockText('21:15'), '9:15 pm');
});
test('by day a course is lit as it was; each other light has its own colors, always the same', () => {
  const c = /** @type {any} */ (courseById('vcp'));
  assert.equal(themeIn(c.theme, 'day'), c.theme);
  assert.equal(lookKey(c, themeIn(c.theme, 'day')), lookKey(c));
  const L = lightOf(c, null, 'day');
  assert.deepEqual([L.exposure, L.glow, L.shafts, L.grade, L.long, L.lamps, L.fog.low], [1, 0, 0, null, 1, false, 0]);
  const keys = new Set(Object.keys(HOURS).map((h) => lookKey(c, themeIn(c.theme, /** @type {any} */ (h)))));
  assert.equal(keys.size, 4);
  for (const h of /** @type {const} */ (['morning', 'evening', 'night'])) {
    assert.equal(themeIn(c.theme, h), themeIn(c.theme, h));
    const { dir } = lightOf(c, null, h).sun;
    assert.ok(Math.abs(Math.hypot(...dir) - 1) < 1e-9);
    for (const k of ['grass', 'rough', 'dirt']) assert.equal(themeIn(c.theme, h)[k], c.theme[k]); // (the ground is kept from day to day)
  }
});
test('lamps stand all along the way, at the same places each time around', () => {
  const race = soloRace(new RNG(5), quickState({ course: 'vcp', div: 'colM' }, {})), L = lampsOf(race.track), lap = race.track.lapAt;
  assert.equal(lampsOf(race.track), L);
  for (let i = 1; i < L.length; i++) assert.ok(L[i].s > L[i - 1].s && L[i].s - L[i - 1].s < 60);
  const spots = new Set(L.filter((x) => x.s < race.D).map((x) => Math.floor(lap[x.s] / 24)));
  assert.ok(spots.size <= Math.ceil(Math.max(...lap) / 24) + 1);
});
test('mist lies only on a morning with a reason for it, on some and not all, always the same ones', () => {
  const vcp = courseById('vcp'), fc = { sky: 'clear', rain0: 0, ground: 0.1, temp: 8, wind: { speed: 1, to: 0 } };
  const low = (/** @type {object} */ o, hour = /** @type {any} */ ('morning'), c = vcp) => lightOf(c, { fc: { ...fc, ...o } }, hour).fog.low;
  /** @param {object} o @param {any} [c] of 200 races, how many */
  const many = (o, c) => Array.from({ length: 200 }, (_, i) => low({ wind: { speed: 1, to: i / 40 }, ...o }, 'morning', c)).filter((v) => v > 0).length;
  assert.ok(many({}) > 140 && many({}) < 195 && many({}, courseById('penrose')) < 80);
  assert.equal(low({}), low({}));
  assert.equal(low({ sky: 'fog', ground: -0.1, temp: 25 }), 1);
  for (const o of [{ temp: 23 }, { sky: 'overcast', ground: -0.1 }, { rain0: 0.3 }, { sky: 'fog', rain0: 0.3 }]) assert.equal(many(o), 0, JSON.stringify(o));
  assert.equal(low({ wind: { speed: 5, to: 0 } }), 0);
  for (const h of ['day', 'evening', 'night']) assert.equal(low({ sky: 'fog' }, h), 0, h);
  for (const id of ['hayward', 'mtsac']) assert.equal(many({}, courseById(id)), 0, id);
});
