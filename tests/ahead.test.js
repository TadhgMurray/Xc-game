// A course begun while its race is being set up (js/render/ahead.js): what the race's view takes is what it would have
// made itself, and nothing begun for another race is taken.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG, hashStr } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField } = await import('../js/game/fields.js');
const { ahead, dropEarly, job, jobs, same } = await import('../js/render/buildPool.js');
const { aheadSteps } = await import('../js/render/aheadSteps.js');
const { dropPlanted, isPlanted, keepPlanting, takePlanted, takePlanting } = await import('../js/render/planted.js');
const { ChaseView } = await import('../js/render/chase.js');
const { chasePlan } = await import('../js/render/chasePlan.js');
const { aerialWorld } = await import('../js/render/aerialWorld.js');
const { treeKindsOf } = await import('../js/render/backdrop.js');
const { GroundGL } = await import('../js/render/chaseGL.js');
const { ChaseScenery } = await import('../js/render/chaseScenery.js');
const { meshOf } = await import('../js/render/solids.js');
const { lidarOf, lidarPending, loadLidar } = await import('../js/render/lidar.js');

const race = (course, divKey, nTeams) => {
  const f = makeField(new RNG(5), { divKey, nTeams });
  return new Race({ course, divKey, distance: raceDistance(course, divKey), entrants: f.entrants, teams: f.teams, seed: 5 });
};
/** a race's own view, planted, and with what is built there (whole) */
const planted = (course, r, whole = true) => {
  const v = Object.create(ChaseView.prototype);
  Object.assign(v, { gnd: null, open: null, aTrees: new Map(), blocks: [], raised: [], fields: [], geom: null, indoor: false }, chasePlan(r.plan, !!course.exact));
  v.sc = { course, track: r.track, race: r, theme: course.theme, treeKinds: treeKindsOf(course.theme) };
  v.scn = { aerial: aerialWorld(course, r.plan) };
  for (const _ of v.plantSteps());
  if (whole) for (const _ of v.builtSteps());
  return v;
};
const from = (course, r) => ({ plan: r.plan, land: lidarOf(course.id), theme: course.theme, kinds: treeKindsOf(course.theme), track: r.track });
/** a raised field as numbers alone: its two functions as their answers round it */
const plain = (k, x) => (k !== 'raised' ? x : x.map((r) => {
  const { at, local, ...o } = r, P = Array.from({ length: 900 }, (_, i) => [(i % 30) * 8 - 120, Math.floor(i / 30) * 8 - 120]);
  return { ...o, at: P.map(([a, b]) => at(a, b)), local: P.map(([a, b]) => local(a, b)) };
}));
/** what is built there, and whether a point is in any of it @param {any} v */
const built = (v) => ({ structs: v.structs, houses: v.houses, at: v.buckets.flat().slice(0, 400).concat(v.structs.flatMap((q) => q.foot.flat().map(([x, y]) => ({ x: x + 0.3, y: y + 0.3 })))).map((t) => v.builtAt(t.x, t.y)) });
/** the arguments of the job for the roads and houses, as a view's ground asks for it @param {any} v */
const osmArgs = (v) => { const g = Object.create(GroundGL.prototype); g.v = v; g.job = (_n, a) => a; return g.osmJob(); };
const KEYS = ['tall', 'roads', 'houses', 'gnd', 'zc', 'aTrees', 'buckets', 'millSide', 'terrain', 'blocks', 'fields', 'raised', 'scrub', 'fieldLift', 'fieldKind'];

for (const id of ['vcp', 'mtsac', 'lavern']) test(`${id}: planted ahead, the race's view gets just what it would have made`, async () => {
  const course = COURSES.find((c) => c.id === id);
  loadLidar(id); while (lidarPending(id)) await new Promise((r) => setTimeout(r, 20));
  dropPlanted(); dropEarly();
  const r = race(course, 'hsB', 12), own = planted(course, r);
  for (const _ of aheadSteps(course, r.track.D, r.runners.length));
  const got = takePlanted(from(course, r));
  assert.ok(got, 'taken: the same course, distance and field');
  for (const k of KEYS) assert.deepEqual(plain(k, k in got ? got[k] : own[k] ?? []), plain(k, own[k] ?? []), k);
  assert.deepEqual(built(got), built(own));
  assert.ok(own.structs.length || id === 'lavern', 'something is built there');
  assert.ok(!own.structs.length || got.structM, 'and its meshes are made');
  for (const fine of got.structM ? [false, true] : []) assert.deepEqual(got.structM.M[+fine], meshOf(own.structs, fine));
  // (the very job the race's view asks for, or it is made twice)
  const g = Object.assign(Object.create(ChaseView.prototype), chasePlan(r.plan, !!course.exact), { sc: own.sc, scn: own.scn }, got), a = osmArgs(g), early = () => { const G = aheadSteps(course, r.track.D, r.runners.length); while (!ahead(() => G.next()).done); };
  assert.ok(a ? same(a, osmArgs(own)) : !osmArgs(own));
  if (a) { early(); assert.ok(jobs().some((j) => j.name === 'osmGeom' && same(j.args, a)), 'the roads and houses job begun early is the one wanted'); dropPlanted(); }
  // what the race itself brings, stood on either: the same
  for (const v of [own, g]) {
    v.scn = Object.assign(Object.create(ChaseScenery.prototype), { cv: v, sc: v.sc, seed: hashStr(id), th: course.theme, things: null, aerial: own.scn.aerial });
    const n = v.structs.length;
    for (const _ of v.daySteps());
    assert.ok(v.structs.length > n, 'tents');
  }
  assert.deepEqual(built(g), built(own)); assert.deepEqual([g.scrub, g.aTrees, g.buckets], [own.scrub, own.aTrees, own.buckets]);
  assert.equal(takePlanted(from(course, r)), null, 'once');
  // the race starting while that is still being made: at any step, what is taken is the course planted, and the view makes the rest
  let parts = 0;
  for (const past of [0, 1, 3, 6]) { // steps past the one it is handed over at
    const G = aheadSteps(course, r.track.D, r.runners.length);
    while (!isPlanted()) G.next();
    for (let k = 0; k < past; k++) G.next();
    const part = takePlanted(from(course, r));
    if (!part.stood) parts++;
    const w = Object.assign(Object.create(ChaseView.prototype), chasePlan(r.plan, !!course.exact), { sc: own.sc, scn: { aerial: own.scn.aerial } }, part);
    for (const _ of w.builtSteps());
    const o = planted(course, r);
    assert.deepEqual(built(w), built(o), `stopped ${past} steps on`);
    assert.deepEqual([w.scrub, w.aTrees, w.buckets], [o.scrub, o.aTrees, o.buckets]);
  }
  assert.ok(parts, 'stopped before all was made');
  // the race starting before it is all planted: its view goes on with the rest, wherever it had come to, and has the same
  let all = 0; { const G = aheadSteps(course, r.track.D, r.runners.length); while (!isPlanted()) { G.next(); all++; } dropPlanted(); }
  const whole = planted(course, r);
  let went = 0;
  for (const at of [0.03, 0.2, 0.5, 0.8, 0.97]) {
    const G = aheadSteps(course, r.track.D, r.runners.length);
    for (let k = 0; k < Math.floor(all * at); k++) G.next();
    assert.ok(!isPlanted(), 'not all planted yet');
    const o = from(course, r), h = takePlanting(o);
    if (h) { keepPlanting(o, (function* () { went++; yield* h.run; })(), h.made); }
    const w = planted(course, r);
    for (const k of KEYS) assert.deepEqual(plain(k, w[k] ?? []), plain(k, whole[k] ?? []), `${k}, begun ${at} of the way`);
    assert.deepEqual(built(w), built(whole), `built, begun ${at} of the way`);
    assert.equal(takePlanting(o), null, 'once');
  }
  assert.ok(went >= 3, `gone on with ${went} times`);
  { // (another distance or field: begun again)
    const G = aheadSteps(course, r.track.D, r.runners.length), o = race(course, 'colM', 12);
    for (let k = 0; k < all / 2; k++) G.next();
    if (o.plan !== r.plan || o.track.D !== r.track.D) assert.equal(takePlanting(from(course, o)), null);
    dropPlanted();
  }
  // a wider field, another distance: not what this race would have made
  for (const [div, n] of [['hsB', 30], ['colM', 12]]) {
    for (const _ of aheadSteps(course, r.track.D, r.runners.length));
    const o = race(course, div, n);
    if (o.plan !== r.plan || o.track.D !== r.track.D) assert.equal(takePlanted(from(course, o)), null, `${div} ${n}`);
  }
  dropPlanted(); dropEarly();
});

test('a job begun early is taken only by the very same one', () => {
  const a = [Float32Array.of(1, 0, NaN), { n: 3, L: [[1, 2], null] }], b = () => [Float32Array.of(1, 0, NaN), { n: 3, L: [[1, 2], null] }];
  const j = ahead(() => job('nearField', a));
  const c = b(); c[0][1] = -0;
  assert.notEqual(job('nearField', c), j);
  assert.notEqual(job('nearField', [Float64Array.of(1, 0, NaN), b()[1]]), j);
  assert.notEqual(job('parts', b()), j);
  assert.equal(job('nearField', b()), j);
  assert.notEqual(job('nearField', b()), j, 'once');
  assert.ok(!same({ a: 1 }, { b: 1 }) && !same([1, 2], [1]) && !same(null, {}) && same('x', 'x'));
});

test('the elevation asked for meter after meter is the one found by searching from the start', async () => {
  const { elevAtLap } = await import('../js/sim/track.js'), { COURSES } = await import('../js/data/courses.js');
  const { lerp, smooth } = await import('../js/util.js');
  const plain = (e, p) => {
    for (let k = 0; k < e.length - 1; k++) if (p >= e[k][0] && p <= e[k + 1][0]) {
      const t = (p - e[k][0]) / (e[k + 1][0] - e[k][0] || 1);
      return lerp(e[k][1], e[k + 1][1], lerp(t, smooth(t), 0.65));
    }
    return e[e.length - 1][1];
  };
  // (forward, at the keypoints themselves, back, and out of order: a step up at one place, and a list that isn't sorted)
  const odd = [[[0, 1], [5, 2], [5, 4], [9, 3]], [[0, 1], [6, 5], [3, 2], [9, 7]], [[0, 3]]].map((elev) => ({ elev, lap: 9 }));
  for (const c of [...COURSES, ...odd]) {
    const P = [...c.elev.map((x) => x[0]), -1, c.lap + 1];
    for (let p = 0; p <= c.lap; p += 3.7) P.push(p);
    for (let p = c.lap; p > 0; p -= 61.3) P.push(p);
    for (const p of P) assert.ok(Object.is(elevAtLap(/** @type {any} */ (c), p), plain(c.elev, p)), `${p}`);
  }
});

test('a meet counted on a copy is the race then run, and the career is left alone', async () => {
  globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {} });
  const K = await import('../js/game/career.js'), { HS_TEAMS } = await import('../js/data/names.js');
  const c = K.newCareer({ first: 'T', last: 'R', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack' });
  let n = 0;
  for (let w = 0; w < 20 && n < 3; w++) {
    const e = K.current(c), meet = K.meetSkipped(c, e) ? null : K.meetOf(e), was = JSON.stringify(c);
    const m = meet && !meet.track ? K.meetSetup(structuredClone(c), meet) : null;
    assert.equal(JSON.stringify(c), was);
    K.advanceWeek(c);
    if (m && meet) { const r = K.buildMeet(c, meet); n++; assert.deepEqual([r.course.id, r.track.D, r.runners.length], [m.course.id, m.distance, m.entrants.length]); }
    K.nextWeek(c);
  }
  assert.equal(n, 3);
});
