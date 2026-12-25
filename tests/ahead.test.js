// A course begun while its race is being set up (js/render/ahead.js): what the race's view takes is what it would have
// made itself, and nothing begun for another race is taken.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField } = await import('../js/game/fields.js');
const { ahead, dropEarly, job, same } = await import('../js/render/buildPool.js');
const { aheadSteps } = await import('../js/render/aheadSteps.js');
const { dropPlanted, takePlanted } = await import('../js/render/planted.js');
const { ChaseView } = await import('../js/render/chase.js');
const { chasePlan } = await import('../js/render/chasePlan.js');
const { aerialWorld } = await import('../js/render/aerialWorld.js');
const { treeKindsOf } = await import('../js/render/backdrop.js');
const { lidarOf, lidarPending, loadLidar } = await import('../js/render/lidar.js');

const race = (course, divKey, nTeams) => {
  const f = makeField(new RNG(5), { divKey, nTeams });
  return new Race({ course, divKey, distance: raceDistance(course, divKey), entrants: f.entrants, teams: f.teams, seed: 5 });
};
/** a race's own view, planted */
const planted = (course, r) => {
  const v = Object.create(ChaseView.prototype);
  Object.assign(v, { gnd: null, open: null, aTrees: new Map(), blocks: [], raised: [], fields: [], geom: null, indoor: false }, chasePlan(r.plan, !!course.exact));
  v.sc = { course, track: r.track, race: r, theme: course.theme, treeKinds: treeKindsOf(course.theme) };
  v.scn = { aerial: aerialWorld(course, r.plan) };
  for (const _ of v.plantSteps());
  return v;
};
const from = (course, r) => ({ plan: r.plan, land: lidarOf(course.id), theme: course.theme, kinds: treeKindsOf(course.theme), track: r.track });
/** a raised field as numbers alone: its two functions as their answers round it */
const plain = (k, x) => (k !== 'raised' ? x : x.map((r) => {
  const { at, local, ...o } = r, P = Array.from({ length: 900 }, (_, i) => [(i % 30) * 8 - 120, Math.floor(i / 30) * 8 - 120]);
  return { ...o, at: P.map(([a, b]) => at(a, b)), local: P.map(([a, b]) => local(a, b)) };
}));
const KEYS = ['gnd', 'zc', 'aTrees', 'buckets', 'millSide', 'terrain', 'blocks', 'fields', 'raised', 'scrub', 'fieldLift', 'fieldKind'];

for (const id of ['vcp', 'mtsac', 'lavern']) test(`${id}: planted ahead, the race's view gets just what it would have made`, async () => {
  const course = COURSES.find((c) => c.id === id);
  loadLidar(id); while (lidarPending(id)) await new Promise((r) => setTimeout(r, 20));
  dropPlanted(); dropEarly();
  const r = race(course, 'hsB', 12), own = planted(course, r);
  for (const _ of aheadSteps(course, r.track.D, r.runners.length));
  const got = takePlanted(from(course, r));
  assert.ok(got, 'taken: the same course, distance and field');
  for (const k of KEYS) assert.deepEqual(plain(k, k in got ? got[k] : own[k] ?? []), plain(k, own[k] ?? []), k);
  assert.equal(takePlanted(from(course, r)), null, 'once');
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
