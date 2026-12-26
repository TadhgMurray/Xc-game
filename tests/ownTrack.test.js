// The state meets of Louisiana and West Virginia finish on a track with straights and bends of its own, longer and tighter than
// a standard one's: the race runs on its lanes, the line stays where the course map has it, and the lap joins on from there.
import test from 'node:test';
import assert from 'node:assert/strict';

const { courseById } = await import('../js/data/courses.js');
const { buildPlan } = await import('../js/sim/plan.js');
const { Track } = await import('../js/sim/track.js');
const { PAVED } = await import('../js/data/paved.js');
const { trackAt } = await import('../js/render/xcTracks.js');

for (const [id, D, last, ends] of /** @type {[string, number, number, [number, string][]][]} */ ([
  ['natchitoches', 4828, 280, [[0, 'turf'], [-60, 'turf'], [58, 'track'], [-78, 'track']]],
  ['cabell', 5000, 230, [[0, 'turf'], [-75, 'turf'], [70, 'track']]],
])) {
  const course = /** @type {any} */ (courseById(id)), plan = /** @type {any} */ (buildPlan(course, new Track(course, D))), o = plan.ovals[0];

  test(`${course.name}: the finish is on the track as it was measured`, () => {
    assert.equal(plan.ovals.length, 1);
    assert.equal(o.str, course.oval400.str);
    assert.ok(Math.abs(o.r - course.oval400.r) < 0.01);
    for (let p = course.lap - last; p < course.lap; p++) {
      const dx = plan.X[p] - o.x, dy = plan.Y[p] - o.y, a = dx * o.ux + dy * o.uy, b = dy * o.ux - dx * o.uy;
      const d = Math.hypot(Math.max(0, Math.abs(a) - o.str / 2), b) - o.r;
      assert.ok(d > o.w / 2 - 1 && d < o.w / 2 + 1, `${d.toFixed(1)} m out from the curb at ${p}`);
    }
    // the finish where the map has it, and no jump from there to the way back to the start
    const M = course.map[0], P = plan.placed ?? null, q = course.lap - 1;
    assert.ok(Math.hypot(plan.X[0] - plan.X[q], plan.Y[0] - plan.Y[q]) < 1.2);
    if (P) assert.ok(Math.hypot(M[0] * P.k + P.ox - plan.X[0], -M[1] * P.k + P.oy - plan.Y[0]) < 3);
  });

  test(`${course.name}: grass inside the track where the photo has it`, () => {
    const v = /** @type {any} */ ({ sc: { course, race: { plan } } });
    for (const [a, what] of ends) assert.equal(trackAt(v, o.x + a * o.ux, o.y + a * o.uy), what, `${a} m along`);
  });
}

test('Hawaii Prep: the race cuts across the track, whose ends inside are red and whose field is grass', () => {
  const course = /** @type {any} */ (courseById('hpa')), o = PAVED.hpa.oval, v = /** @type {any} */ ({ sc: { course, race: { plan: null } } });
  if (!o) throw new Error('no track');
  const at = (/** @type {number} */ a, /** @type {number} */ b) => trackAt(v, o.at[0] + a * o.u[0] - b * o.u[1], o.at[1] + a * o.u[1] + b * o.u[0]);
  assert.equal(at(0, 0), 'turf'); assert.equal(at(-68, 0), 'track'); assert.equal(at(70, 0), 'track');
  assert.equal(at(0, o.r + 5), 'track'); assert.equal(at(0, o.r + 13), null);
});
