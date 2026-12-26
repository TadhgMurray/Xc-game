// A race's way and ground made before it, a piece at a time (js/sim/raceSteps.js), is what the race makes itself, and it uses it.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {} });
const { COURSES, raceDistance } = await import('../js/data/courses.js'), { Race } = await import('../js/sim/race.js'), { wayAhead } = await import('../js/sim/raceSteps.js');
const { makeField, scoringFor } = await import('../js/game/fields.js'), { RNG } = await import('../js/util.js');

test('a race whose way was made first runs just as one that made its own', () => {
  for (let i = 0; i < COURSES.length; i += 23) {
    // (a copy of the course with a map of its own: nothing kept from the other race)
    const div = /** @type {const} */ (['hsB', 'colM', 'proM'])[i % 3], own = COURSES[i], ahead = { ...own, map: [...own.map] }, D = raceDistance(own, div);
    const race = (/** @type {any} */ course) => { const f = makeField(new RNG(i + 1), { divKey: div, nTeams: 8 }); return new Race({ course, divKey: div, distance: D, seed: i, entrants: f.entrants, teams: f.teams, scoring: scoringFor('college') }); };
    let n = 0; for (const g = wayAhead(ahead, D, race(own).runners.length); !g.next().done;) n++;
    assert.ok(n >= 3, `${own.id}: in pieces`);
    const a = race(own), b = race(ahead);
    assert.equal(b.plan, race(ahead).plan, `${own.id}: the plan is kept`);
    assert.deepEqual(b.plan.X, a.plan.X); assert.deepEqual(b.plan.K, a.plan.K);
    for (let k = 0; k < 30; k++) { a.step(0.5); b.step(0.5); }
    assert.deepEqual(b.runners.map((r) => [r.s, r.l, r.w]), a.runners.map((r) => [r.s, r.l, r.w]), own.id);
  }
});
