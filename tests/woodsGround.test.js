// The forest floor is drawn where the woods are (js/render/chaseGL.js nearJob): by lap meters, as the course's points
// are, in a race that starts partway around the lap too. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Track } = await import('../js/sim/track.js');
const { buildPlan } = await import('../js/sim/plan.js');
const { GroundGL } = await import('../js/render/chaseGL.js');
const { ChaseView } = await import('../js/render/chase.js');

test('woods ground: every race takes its woods from the same lap meters as the plan, wherever on the lap it starts', () => {
  let around = 0;
  for (const course of COURSES) {
    if (course.track || !course.s.some((q) => q[3] === 'woods')) continue;
    for (const div of ['hsB', 'colM']) {
      const track = new Track(course, raceDistance(course, div)), plan = buildPlan(course, track);
      const view = { ...plan, ways: ChaseView.prototype.ways, sc: { track }, gnd: { x0: 0, y0: 0, C: 4, nx: 1, ny: 1 } };
      const [c] = GroundGL.prototype.nearJob.call({ v: view, job: (/** @type {string} */ _n, /** @type {any[]} */ a) => a });
      let off = 0;
      for (let p = 0; p < plan.lap; p++) if (!!c.wd[p] !== (plan.terrL[p] === 'woods')) off++;
      assert.equal(off, 0, `${course.id} ${div}: ${off} m of the lap`);
      if (track.offset > 0) around++;
    }
  }
  assert.ok(around >= 8, `races that start partway around: ${around}`);
});
