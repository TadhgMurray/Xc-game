// Weather on outdoor tracks: the average day there is what a race there always was, heat helps the short races and costs the long ones, a race from before
// it is as it was, and none of it indoors. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } });
const { RNG } = await import('../js/util.js');
const { TRACKS, courseById } = await import('../js/data/courses.js');
const { heatShare, heatCost, heatTime, zeroOf } = await import('../js/sim/trackDay.js');
const { Race, meetForecast } = await import('../js/sim/race.js');
const { dayFor } = await import('../js/sim/forecast.js');
const { meetFront } = await import('../js/game/meetFront.js');
const { rateRace, raceDay, dayParts, conditions } = await import('../js/sim/rating.js');
const { trackWet, wetColor, wetShades } = await import('../js/render/wetTrack.js');
const { buildMpRace, raceCheck } = await import('../js/ui/quickMulti.js');
const { soloRace, quickState } = await import('../js/ui/quick.js');
const { RunRecorder, whole, stepsIn, TICK } = await import('../js/game/runLog.js');
const { checkSteps } = await import('../js/game/markCheck.js');

const HAYWARD = /** @type {any} */ (courseById('hayward')), OUT = TRACKS.filter((t) => !t.indoor), IN = TRACKS.filter((t) => t.indoor);
/** a quick track race @param {string} track @param {number} ev meters @param {any} [o] */
const quick = (track, ev, o = {}) => { const st = quickState({ kind: 'track', track, div: 'colM', ...o }, {}); st.ev.college = ev; if (o.role) Object.assign(st, { role: o.role, wx: o.wx }); return soloRace(new RNG(o.seed ?? 5), st); };
/** the winner's time with this forecast @param {any} cfg @param {any} forecast */
function won(cfg, forecast) {
  const race = new Race({ ...cfg, forecast, ...(forecast ? {} : { weather: false }) });
  for (let i = 0; i < 60000 && !race.done; i++) race.step(0.1);
  return Math.min(...race.runners.map((r) => r.time ?? Infinity));
}

test('heat helps the sprints, an 800 a little, a 1500 not at all, and costs more and more from there: all of it from 5000 m on, and in cross country always', () => {
  assert.deepEqual([100, 400, 800, 1500, 3000, 5000, 10000].map((D) => heatShare(HAYWARD, D)), [-0.25, -0.25, -0.1, 0, 0.5, 1, 1]);
  assert.equal(heatShare(/** @type {any} */ (courseById('vcp')), 800), 1);
  assert.equal(heatCost(35, 0), 1); assert.equal(heatCost(18), 1); assert.ok(heatCost(30) > 1.04); assert.equal(heatCost(5), 1);
  // (what any track event can call: by what one runner runs)
  const by = [100, 200, 400, 600, 800, 1000, 1500, 2000, 3000, 5000].map((D) => heatTime(D, 30));
  assert.ok(by.every((x, i) => !i || x >= by[i - 1]), String(by));
  assert.ok(by[0] < 0.99 && by[0] > 0.98, 'about 1% for a sprint'); assert.ok(by[4] < 1 && by[4] > 0.99); assert.equal(by[6], 1); assert.ok(by[8] > 1.02);
  assert.equal(heatTime(100, 32), heatTime(100, 40), 'no more past 32'); assert.ok(heatTime(100, 5) > 1, 'and a cold day is slower');
});

test('each outdoor track has a sound average day; off the track there is none to set', () => {
  assert.ok(OUT.length > 3 && IN.length);
  for (const c of OUT) for (const D of [800, 5000]) { const z = zeroOf(c, D, 0.03); assert.ok(z > 0.93 && z < 1.05, `${c.id} ${D}: ${z}`); }
  assert.equal(zeroOf(/** @type {any} */ (courseById('vcp')), 5000, 0.03), 1);
});

test('a track race has weather outdoors only, and without its forecast it is the race it was', () => {
  assert.ok(quick('hayward', 1500).weather, 'outdoors');
  const inside = quick(IN[0].id, 800); assert.equal(inside.weather, null); assert.equal(inside.cfg.forecast ?? null, null);
  assert.equal(meetForecast(IN[0], 3, 'a'), null); assert.ok(meetForecast(HAYWARD, 3, 'a'));
  const { cfg } = quick('hayward', 800), was = new Race({ ...cfg, forecast: undefined });
  assert.equal(was.weather, null);
  assert.ok(won(cfg, undefined) < 150);
});

test('a hot day costs a 5000 its time and gives an 800 a little', () => {
  const day = (/** @type {any} */ cfg, /** @type {number} */ temp) => ({ ...dayFor(HAYWARD, cfg.seed, 'clear').forecast, temp });
  const diff = (/** @type {any} */ race) => won(race.cfg, day(race.cfg, 32)) / won(race.cfg, day(race.cfg, 16)) - 1;
  const long = quick('hayward', 5000), short = quick('hayward', 800);
  assert.deepEqual([long.D, short.D], [5000, 800]);
  assert.ok(diff(long) > 0.02, `5000: ${diff(long)}`); assert.ok(diff(short) < -0.002 && diff(short) > -0.02, `800: ${diff(short)}`);
});

test('online: the same day for everyone, and a game from before it is told that its race is another', () => {
  const people = [{ name: 'Ana', kit: 'red', level: 'star', str: 'allround' }, { name: 'Ben', kit: 'blue', level: 'star', str: 'allround' }];
  const make = (/** @type {any} */ o = {}) => buildMpRace(/** @type {any} */ ({ kind: 'track', place: 'hayward', div: 'colM', ev: 1500, field: 'inv', weather: 'live', wx: 'random', seed: 31, ...o }), /** @type {any} */ (people));
  const a = make(), b = make(), old = make({ wx: undefined });
  assert.ok(a.weather); assert.equal(raceCheck(a), raceCheck(b));
  assert.equal(old.weather, null); assert.notEqual(raceCheck(a), raceCheck(old));
});

test('a run sent from a track is run again in its weather, and gets no board of that weather', async () => {
  const race = quick('hayward', 800, { role: 'race', wx: 'heavy' }), rec = new RunRecorder(race), c = race.player.ctrl, k = { over: 0 };
  assert.equal(race.forecast?.type, 'heavy');
  Object.assign(c, { auto: false, touched: true, dialSet: true, effort: 1 });
  while (!race.player.done) { const n = whole(0.09, k), m = stepsIn(n); rec.before(n); for (let j = 0; j < m; j++) race.step(n / TICK / m); rec.after(); }
  const steps = await checkSteps(JSON.parse(JSON.stringify({ o: rec.note, l: rec.log })));
  let x = steps.next(); while (!x.done) x = steps.next();
  assert.ok(x.value, 'the same run'); assert.equal(x.value.key[0], 't'); assert.equal(x.value.wx, undefined);
});

test('a hot day\'s 800 is rated as one that had help, and its page says so', () => {
  const cfg = quick('hayward', 800).cfg, race = new Race({ ...cfg, forecast: { ...dayFor(HAYWARD, cfg.seed, 'clear').forecast, temp: 31 } });
  for (let i = 0; i < 6000 && !race.done; i++) race.step(0.1);
  const day = raceDay(race), c = conditions(HAYWARD, 800, day);
  assert.ok(Math.abs(day.temp - 31) < 3, `${day.temp}`); assert.ok(c.parts.heat < 0); assert.ok(Math.abs(c.parts.rain) < 1e-3, `${c.parts.rain}`);
  assert.match(dayParts(c, day).join(), /°C/); assert.ok(rateRace(race));
});

test('the summer meets are as strong as the real ones, and no other place is touched', () => {
  const at = (/** @type {string} */ id, ev = 1500) => Number(meetFront(id, 'proM', ev));
  assert.ok(at('louis2') > at('bislett') && at('bislett') > at('icahn')); assert.ok(at('louis2', 3000) > at('louis2') && at('louis2', 3000) < at('louis2', 5000));
  assert.equal(meetFront('louis2', 'proM', 3001), null, 'a steeplechase'); assert.equal(meetFront('louis2', 'colM', 1500), null);
  for (const c of TRACKS) if (!['louis2', 'bislett', 'letzigrund', 'icahn', 'myers'].includes(c.id)) for (const d of /** @type {const} */ (['proM', 'proW', 'colM', 'hsB'])) assert.equal(meetFront(c.id, d, 1500, 'champ'), null, c.id);
  assert.equal(meetFront('myers', 'colM', 800, 'inv'), null); assert.ok(meetFront('myers', 'colM', 800, 'champ')); assert.equal(meetFront('myers', 'hsB', 1609, 'champ'), meetFront('myers', 'hsB', 1600, 'champ'));
  // Monaco's 1500 in Monaco's times (3:26.7 and 3:28.3), New York's 800 in New York's (1:44.6 to 1:45.1)
  const mean = (/** @type {string} */ track, /** @type {number} */ ev) => {
    let sum = 0;
    for (let s = 1; s <= 8; s++) { const st = quickState({ kind: 'track', track, div: 'proM' }, {}); st.ev.pro = ev; st.role = 'watch'; const { cfg } = soloRace(new RNG(s), st); sum += won(cfg, dayFor(/** @type {any} */ (courseById(track)), cfg.seed, null).forecast) / 8; }
    return sum;
  };
  const mc = mean('louis2', 1500), ny = mean('icahn', 800);
  assert.ok(mc > 204 && mc < 211, `Monaco ${mc}`); assert.ok(ny > 103 && ny < 107, `New York ${ny}`);
});

test('the track is wet with the rain of the race, a while after it too, and never indoors', () => {
  const sc = (/** @type {any} */ course, /** @type {any} */ st, weather = {}) => /** @type {any} */ ({ course, race: { weather: Object.assign(weather, { state: () => ({ rain: 0, snow: 0, dark: 0, snowing: false, ...st }) }) }, theme: { sky: ['#6fa8dc', '#cfe2f3'] } });
  assert.equal(trackWet(sc(HAYWARD, {})), 0);
  const w = {}; assert.ok(trackWet(sc(HAYWARD, { rain: 0.7 }, w)) > 0.7); assert.ok(trackWet(sc(HAYWARD, {}, w)) > 0.3, 'after it stopped');
  assert.equal(trackWet(sc(IN[0], { rain: 0.7 })), 0); assert.equal(trackWet(sc(HAYWARD, { rain: 0.7, snowing: true })), 0);
  assert.equal(wetColor('#a04030', 0, '#ffffff'), '#a04030'); assert.notEqual(wetColor('#a04030', 1, '#ffffff'), '#a04030');
  assert.ok(wetShades(sc(HAYWARD, {})).length); assert.equal(wetShades(sc(IN[0], {})).length, 0);
});
