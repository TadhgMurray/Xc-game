// The pro men's long track races (RaceConfig.far): as fast as real ones, and only where a race asks for it. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } });
const { RNG } = await import('../js/util.js');
const { DIVISIONS, courseById } = await import('../js/data/courses.js');
const { farK } = await import('../js/sim/athlete.js');
const { Race } = await import('../js/sim/race.js');
const { dayFor } = await import('../js/sim/forecast.js');
const { rate, rateRace } = await import('../js/sim/rating.js');
const { noteRace, raceFrom, okRace } = await import('../js/game/runLog.js');
const { cleanSetup } = await import('../js/net/protocol.js');
const { buildMpRace, raceCheck } = await import('../js/ui/quickMulti.js');
const { soloRace, quickState } = await import('../js/ui/quick.js');
const { sameRunnerRace } = await import('../js/ui/sameRunner.js');
const { trackKey, sameKey } = await import('../js/game/boards.js');

/** @param {string} track @param {string} div @param {number} ev @param {any} [o] */
function make(track, div, ev, { seed = 3, role = 'race', far = true, field = 'inv' } = {}) {
  const st = quickState({ kind: 'track', track, div: /** @type {any} */ (div) }, {});
  st.ev[/** @type {any} */ (DIVISIONS[/** @type {'proM'} */ (div)]).tier] = ev; Object.assign(st, { role, far, field });
  return soloRace(new RNG(seed), st);
}
/** @param {any} race */
const winner = (race) => { race.simulateToEnd(0.2); return Math.min(...race.runners.map((/** @type {any} */ r) => r.time)); };
/** @param {any} race */
const speeds = (race) => race.runners.map((/** @type {any} */ r) => r.ph.cs);

test('more speed from the mile to 3000 m, all of it to 5000, less of it at 10,000, for the pro men alone', () => {
  const F = /** @type {[number, number][]} */ (DIVISIONS.proM.far);
  assert.deepEqual([800, 1500, 1609.344].map((D) => farK(F, D)), [1, 1, 1]);
  assert.ok(farK(F, 3000) > 1.02 && farK(F, 3000) === farK(F, 5000)); assert.ok(farK(F, 10000) > 1 && farK(F, 10000) < farK(F, 5000));
  assert.ok(Object.entries(DIVISIONS).every(([k, d]) => k === 'proM' || !d.far));
  for (const [div, ev, more] of /** @type {[string, number, boolean][]} */ ([['proM', 5000, true], ['proM', 1500, false], ['proM', 3001, false], ['proW', 5000, false], ['colM', 5000, false], ['hsB', 3200, false]])) {
    const a = speeds(make('hayward', div, ev)), b = speeds(make('hayward', div, ev, { far: false }));
    if (more) assert.ok(a.every((/** @type {number} */ x, /** @type {number} */ i) => x > b[i] * 1.02), `${div} ${ev}`); else assert.deepEqual(a, b, `${div} ${ev}`);
  }
});

test('Oslo and Monaco 5000s are won in Oslo and Monaco times, a championship field\'s slower', () => {
  const mean = (/** @type {string} */ t) => { let s = 0; for (let i = 1; i <= 12; i++) s += winner(make(t, 'proM', 5000, { seed: i, role: 'watch' })) / 12; return s; };
  const oslo = mean('bislett'), monaco = mean('louis2'), des = mean('drake');
  assert.ok(oslo > 755 && oslo < 782, `Oslo ${oslo}`); assert.ok(monaco > 755 && monaco < 784, `Monaco ${monaco}`);
  assert.ok(des > oslo + 8, `Des Moines ${des}`);
});

test('warmth in Monaco, after dark, costs the men a quarter of what it did, and other places and people are as they were', () => {
  const at = (/** @type {string} */ div, /** @type {number} */ ev, /** @type {boolean} */ far, track = 'louis2') => /** @type {any} */ (make(track, div, ev, { far })).weather;
  assert.equal(at('proM', 5000, true).hot, 0.25); assert.equal(at('proM', 5000, false).hot, 1); assert.ok(at('proM', 5000, true).zero !== at('proM', 5000, false).zero);
  for (const [div, ev, track] of /** @type {[string, number, string][]} */ ([['proW', 5000, 'louis2'], ['proM', 1500, 'louis2'], ['proM', 800, 'louis2'], ['proM', 5000, 'icahn'], ['proM', 5000, 'hayward']])) for (const k of ['hot', 'zero']) assert.equal(at(div, ev, true, track)[k], at(div, ev, false, track)[k], `${div} ${ev} ${track}`);
  const cfg = make('louis2', 'proM', 5000).cfg, on = (/** @type {number} */ temp) => winner(new Race({ ...cfg, forecast: { .../** @type {any} */ (dayFor(/** @type {any} */ (courseById('louis2')), 7, 'clear').forecast), temp } }));
  assert.ok(on(32) > on(20) * 1.004, 'a hot night still costs');
});

test('a race from before is the race it was: its note, a Same runner board, an online game of an older version', () => {
  const now = make('hayward', 'proM', 5000), was = make('hayward', 'proM', 5000, { far: false });
  const a = /** @type {any} */ (JSON.parse(JSON.stringify(noteRace(now)))), b = /** @type {any} */ (JSON.parse(JSON.stringify(noteRace(was))));
  assert.ok(okRace(a) && okRace(b)); assert.equal(a.far, 1); assert.ok(!('far' in b));
  assert.deepEqual(speeds(raceFrom(a)), speeds(now)); assert.deepEqual(speeds(raceFrom(b)), speeds(was));
  assert.ok(!sameRunnerRace(sameKey(trackKey(false, 'proM', 5000)), 'Ann Lee').cfg.far);
  const ok = /** @type {any} */ ({ track: () => true, course: () => true, div: () => true, event: () => true });
  const people = /** @type {any} */ ([{ pid: 'a', name: 'Ana', kit: 'red', level: 'star', str: 'allround' }, { pid: 'b', name: 'Ben', kit: 'blue', level: 'star', str: 'allround' }]);
  const on = (/** @type {any} */ o) => buildMpRace(/** @type {any} */ (cleanSetup({ kind: 'track', place: 'hayward', div: 'proM', ev: 5000, field: 'inv', weather: 'live', wx: 'random', seed: 9, far: true, ...o }, ok)), people);
  assert.ok(on({}).cfg.far); assert.equal(raceCheck(on({})), raceCheck(on({}))); assert.notEqual(raceCheck(on({})), raceCheck(on({ far: undefined })));
  assert.equal(raceCheck(on({ ev: 1500 })), raceCheck(on({ ev: 1500, far: undefined })), 'a 1500 is the same race');
});

test('a time is rated as what it is worth: a 5000 by the table, and a steeplechase as before', () => {
  const o = /** @type {any} */ ({ course: 'hayward', D: 5000, sex: 'M', div: 'proM' }), S = { ...o, D: 3001 };
  const a = /** @type {any} */ (rate(770, { ...o, far: true })), b = /** @type {any} */ (rate(770, o));
  assert.ok(Math.abs(a.pts - b.pts) <= 2, `${a.pts} ${b.pts}`);
  assert.deepEqual(rate(485, { ...S, far: true }), rate(485, S));
  // (the same runner's 1500 beside it: worth what they run)
  assert.ok(/** @type {any} */ (rate(208, { ...o, D: 1500, far: true })).pts > /** @type {any} */ (rate(208, { ...o, D: 1500 })).pts + 30);
  const race = make('bislett', 'proM', 5000); race.simulateToEnd(0.2); assert.ok(rateRace(race));
});
