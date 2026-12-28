// The camera behind stands still while nothing moves: held at the line before the gun it crept, picture by picture, wherever the runner stood off
// to one side (the limit on how far off them it may look was put on its last picture's way over and over), and it came to a different place at
// 30 pictures a second than at 144, so it jerked with every uneven frame.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { ChaseView } = await import('../js/render/chase.js');
const { chasePlan } = await import('../js/render/chasePlan.js');
const { angDiff } = await import('../js/sim/plan.js');

function viewOf(course, divKey) {
  const f = makeField(new RNG(7), { divKey, nTeams: 6 });
  const race = new Race({ course, divKey, distance: raceDistance(course, divKey), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 7, weather: false });
  const cv = Object.create(ChaseView.prototype);
  cv.sc = { race, track: race.track, course, theme: course.theme, treeKinds: [course.theme.trees], timeScale: 1 };
  Object.assign(cv, chasePlan(race.plan, !!course.exact), { geom: null, indoor: false });
  return cv;
}

test('at the line before the gun the camera does not move, wherever the runner stands', () => {
  let off = 0;
  for (const c of COURSES) for (const div of ['colM', 'hsB']) {
    const cv = viewOf(c, div), R = cv.sc.race.runners;
    for (const f of [R[0], R[R.length >> 1], R[R.length - 1]]) {
      f.vl = f.l; cv.sc.follow = f; cv.cs = null; cv.lastF = null;
      cv.setCamera(0); const yaw = cv.yaw, x = cv.cam.x;
      if (Math.abs(angDiff(cv.aim, yaw)) > 1e-3) off++;
      for (let i = 0; i < 200; i++) cv.setCamera(0);
      assert.equal(cv.yaw, yaw, `${c.id} ${div}`); assert.equal(cv.cam.x, x);
    }
  }
  assert.ok(off > 5, `only ${off} starts were near the limit: this checks nothing`);
});

test('even frames or uneven, 30 a second or 144, it comes to the same place', () => {
  const c = COURSES.find((x) => x.id === 'harkness'), at = (/** @type {number[]} */ dts) => {
    const cv = viewOf(c, 'colM'), f = cv.sc.race.runners.at(-1);
    f.vl = f.l; cv.sc.follow = f; cv.cs = null; cv.lastF = null; cv.setCamera(0);
    f.s += 20; for (let t = 0, i = 0; t < 0.5 - 1e-9; i++) { const dt = Math.min(dts[i % dts.length], 0.5 - t); t += dt; cv.setCamera(dt); }
    return cv.yaw;
  };
  const a = at([1 / 30]);
  for (const d of [[1 / 60], [1 / 144], [1 / 30, 1 / 144, 1 / 90]]) assert.ok(Math.abs(angDiff(at(d), a)) < 0.004, `${d}: ${angDiff(at(d), a)}`);
});
