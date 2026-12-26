// Lane Community College: the race ends with 300 m on the college's own blue track, set where the aerial photo has it.
import test from 'node:test';
import assert from 'node:assert/strict';

const { courseById } = await import('../js/data/courses.js');
const { buildPlan } = await import('../js/sim/plan.js');
const { Track } = await import('../js/sim/track.js');
const { trackAt, trackColor } = await import('../js/render/xcTracks.js');

const course = /** @type {any} */ (courseById('lane')), plan = /** @type {any} */ (buildPlan(course, new Track(course, 5000))), o = plan.ovals[0];

test('the track lies the way it was measured, and the race runs its last 300 m on it', () => {
  assert.equal(plan.ovals.length, 1);
  assert.ok(Math.abs(Math.atan2(o.uy, o.ux) - course.oval400.turn) < 1e-3);
  const on = (/** @type {number} */ p) => {
    const dx = plan.X[p] - o.x, dy = plan.Y[p] - o.y, a = dx * o.ux + dy * o.uy, b = dy * o.ux - dx * o.uy;
    const d = Math.hypot(Math.max(0, Math.abs(a) - o.str / 2), b) - o.r;
    return d > 0 && d < o.w;
  };
  let n = 0; for (let p = course.lap - 300; p < course.lap; p++) if (on(p)) n++;
  assert.ok(n > 280, `${n} m of the last 300 on the track`);
});

test('it is blue, and a track no one gave a color is the usual red', () => {
  assert.equal(trackColor({ sc: { course } }), course.oval400.col);
  assert.equal(trackColor({ sc: { course: /** @type {any} */ (courseById('mtsac')) } }), null);
});

test('the field inside it is grass, but for the blue at its north end', () => {
  const v = /** @type {any} */ ({ sc: { course, race: { plan } } }), at = (/** @type {number} */ a) => trackAt(v, o.x + a * o.ux, o.y + a * o.uy);
  assert.equal(at(0), 'turf'); assert.equal(at(70), 'turf'); assert.equal(at(-50), 'turf'); assert.equal(at(-65), 'track');
});
