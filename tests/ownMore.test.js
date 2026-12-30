// What a player's own course can have besides its line and its land: jumps, laps that go different ways, names, and what stands about.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } });
const { cleanDoc, courseOf, raceOf, cutsOf, lineOf } = await import('../js/game/ownCourse.js');
const { encodeCourse, decodeCourse } = await import('../js/game/ownCode.js');
const { troubles, canRace, without, madeLong } = await import('../js/game/ownCheck.js');
const { Race } = await import('../js/sim/race.js');
const { raceDistance, timesId } = await import('../js/data/courses.js');
const { makeField, BASE_LEVEL, scoringFor } = await import('../js/game/fields.js');
const { RNG } = await import('../js/util.js');

const base = { name: 'Heron Park', look: 'midwest', season: 'fall', roll: 1, seed: 7, loop: true, laps: 2, pts: [[500, 500, 0, 2], [1000, 480, 0, 2], [1150, 800, 1, 1], [1000, 1100, 0, 1], [500, 1120, 0, 1], [380, 800, 0, 1]] };
const cut = [0, 1, 1060, 650, 800, 760, 470, 960];
const more = { ...base, cuts: [cut], order: [1, 0, 0], jumps: [[1150, 800, 0], [1000, 1100, 1], [700, 1140, 2], [500, 1120, 4]], names: [[1150, 800, 'Heron Bend']], props: [[600, 600, 0, 90], [650, 600, 9, 350]], areas: [[800, 800, 60, 3]] };
const run = (c) => { const D = raceDistance(c, 'hsB'), f = makeField(new RNG(3), { divKey: 'hsB', nTeams: 3, level: BASE_LEVEL.hs }), r = new Race({ course: c, divKey: 'hsB', distance: D, entrants: f.entrants, teams: f.teams, playerIds: [], scoring: scoringFor('hs'), meetName: 'x', seed: 5 }); for (let i = 0; i < 60000 && !r.done; i++) r.step(0.1); return { r, D }; };

test('an old doc is as it was: none of the new, and its times kept', () => {
  const d = cleanDoc(base), c = courseOf(d);
  assert.deepEqual([d.cuts, d.order, d.jumps, d.props, d.areas, d.names], [[], [], [], [], [], []]);
  assert.deepEqual(c.features, []);
  assert.equal(timesId(courseOf(cleanDoc({ ...base, props: more.props })).id), timesId(c.id));
  assert.notEqual(timesId(courseOf(cleanDoc({ ...base, jumps: more.jumps })).id), timesId(c.id));
});
test('all of it goes in a code and comes back, and nothing past what there can be', () => {
  const d = cleanDoc(more), o = decodeCourse(encodeCourse(d));
  assert.deepEqual(/** @type {any} */ (o).doc, d);
  const full = cleanDoc({ ...base, hills: Array(500).fill([800, 800, 60, 5]), woods: Array(500).fill([800, 800, 60]), trees: Array(900).fill([1, 2]), props: Array(900).fill([1, 2, 3, 4]), names: Array(99).fill([1, 2, 'Oak Hill']), fences: Array(99).fill([1, 2, 3, 4, 1]), cuts: Array(9).fill([0, 1, ...Array(99).fill(700)]) });
  const code = encodeCourse(full); assert.ok(code.length < 9000, String(code.length)); assert.deepEqual(/** @type {any} */ (decodeCourse(code)).doc, full);
  assert.equal(cleanDoc({ ...base, names: [[1, 2, 'fuck']] }).names.length, 0);
});
test('laps that go different ways are run in their order', () => {
  const d = cleanDoc(more), R = raceOf(d), [c] = cutsOf(d), lap = Math.round(lineOf(d).len);
  assert.ok(canRace(d), JSON.stringify(troubles(d)));
  assert.equal(R.D, 3 * lap - (c.b - c.a) + Math.round(c.len));
  const { r, D } = run(courseOf(d));
  assert.equal(D, R.D); assert.ok(r.results().length > 15 && r.results().every((x) => x.r.time > 300), "all home");
  assert.equal(r.track.lap, D);
  assert.ok(r.track.features.filter((f) => f.type === 'hay').length >= 4 && r.track.features.some((f) => f.leap));
  assert.ok(r.track.course.s.some((s) => s[2] === 'Heron Bend') && r.track.course.s.some((s) => s[2] === 'The Short Way'));
  const five = madeLong(d, R.D - 250); assert.equal(raceOf(five).D, R.D - 250); assert.equal(run(courseOf(five)).D, R.D - 250);
});
test('a way that comes to nothing, or into the water, is told and taken away', () => {
  const d = cleanDoc({ ...more, cuts: [[0, 1, 1060, 650, 1062, 655]] }); assert.ok(troubles(d).some((t) => t.k === 'cut' && t.stop));
  const wet = cleanDoc({ ...more, ponds: [[800, 760, 40, 1, 0]] }), t = troubles(wet).find((x) => x.k === 'cut'); assert.ok(t);
  assert.ok(canRace(t.fix.to(wet))); assert.deepEqual(without(cleanDoc({ ...more, cuts: [cut, cut], order: [2, 1, 0] }), 0).order, [1, 0, 0]);
});
