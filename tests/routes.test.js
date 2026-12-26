// Races on their real routes (js/data/routes.js, js/sim/route.js): each one whole, smooth and where its course's own line
// lies, and a race with no route on the course as it was. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, courseById } = await import('../js/data/courses.js');
const { ROUTES } = await import('../js/data/routes.js');
const { routed } = await import('../js/sim/route.js');
const { Track } = await import('../js/sim/track.js');
const { buildPlan } = await import('../js/sim/plan.js');

for (const [id, R] of Object.entries(ROUTES)) test(`the real routes at ${id}`, () => {
  const c = courseById(id), base = buildPlan(c, new Track(c, Math.floor(c.lap)));
  for (const [key, race] of Object.entries(R.races)) {
    const D = Number(key), q = routed(c, D), at = `${id} ${D} m`, whole = race.run[0];
    if (q === c) { assert.deepEqual(race.run, [[c.lap - D, c.lap]], `${at}: as it was only where it is the end of the lap`); continue; }
    const r = q.route, tr = new Track(q, D), P = buildPlan(q, tr);
    assert.ok(q.lap === D && P.n === D + 1 && tr.offset === 0 && !tr.link, `${at}: its lap is the race`);
    assert.ok(Math.abs(r.m / D - 1) < 0.08, `${at}: ${Math.round(r.m)} m on the map`);
    for (let i = 1; i <= D; i++) {
      const d = Math.hypot(P.X[i] - P.X[i - 1], P.Y[i] - P.Y[i - 1]);
      assert.ok(Math.abs(d - r.m / D) < 0.1, `${at}: ${d.toFixed(2)} m from ${i - 1} to ${i}`);
      assert.ok(Math.abs(tr.elev[i] - tr.elev[i - 1]) < 0.3, `${at}: a step up of ${(tr.elev[i] - tr.elev[i - 1]).toFixed(2)} m at ${i}`);
      assert.ok(Math.abs(P.K[i]) < 1 / 6.5, `${at}: a bend of ${(1 / Math.abs(P.K[i])).toFixed(1)} m at ${i}`);
    }
    // (a step to the side at a join is shared between the two stretches: no more than half the widest, 11 m)
    let off = 0;
    for (let i = 0; i <= D; i++) { const p = Math.round(r.of[i]); if (p < c.lap) off = Math.max(off, Math.hypot(P.X[i] - base.X[p], P.Y[i] - base.Y[p])); }
    assert.ok(off < 9, `${at}: ${off.toFixed(1)} m off the course's own line`);
    if (typeof whole !== 'number') assert.ok(Math.hypot(P.X[0] - base.X[whole[0]], P.Y[0] - base.Y[whole[0]]) < 1, `${at}: it starts where its map has it`);
    assert.ok(q.s[0][0] === 0 && q.s.at(-1)[1] === D && q.s.every((s, i) => s[1] > s[0] && (!i || s[0] === q.s[i - 1][1])), `${at}: its stretches one after another`);
    for (let i = 0; i <= D; i++) {
      const s = r.same[i];
      assert.ok(s <= i && Math.hypot(P.X[i] - P.X[s], P.Y[i] - P.Y[s]) < 13, `${at}: ${i} and ${s} aren't the same ground`);
      if (r.again[i] >= 0) assert.ok(r.again[i] > i && r.same[r.again[i]] === s, `${at}: the next time at ${i}`);
    }
  }
});

test('a course with no route for a race is the very same course', () => {
  for (const c of COURSES) for (const D of [3000, 4000, 5000, 8000, 10000]) if (!ROUTES[c.id]?.races[D]) assert.equal(routed(c, D), c);
});

test('a course in other weather runs the same route, and a race at another length its own', () => {
  const c = courseById('griak'), a = routed(c, 5000), wet = routed({ ...c, mud: 0.9 }, 5000);
  assert.ok(wet.mud === 0.9 && wet.route.X === a.route.X && wet.map === a.map && wet.s === a.s);
  assert.equal(routed(a, 5000), a);
  assert.equal(routed(a, 8000), c);
  assert.equal(routed(a, 6000), routed(c, 6000));
});
