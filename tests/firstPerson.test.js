// First person (js/render/firstPerson.js, ownArms.js): the lens at the runner's eyes and moving softly, still where less motion is asked for; their own arms made a
// piece at a time, one up as the other is down, off the middle of the picture; and the button's way round the three views.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, TRACKS, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { ChaseView } = await import('../js/render/chase.js');
const { chasePlan } = await import('../js/render/chasePlan.js');
const { ovalOf } = await import('../js/data/oval.js');
const { angDiff } = await import('../js/sim/plan.js');
const V = await import('../js/render/viewOpts.js');
const { armModel, armPose, drawArm } = await import('../js/render/ownArms.js');

/** @param {string} id @returns {any} */
function raceOn(id) {
  const course = /** @type {any} */ ([...COURSES, ...TRACKS].find((c) => c.id === id)), f = makeField(new RNG(7), { divKey: 'colM', nTeams: 4 });
  return new Race(/** @type {any} */ ({ course, divKey: 'colM', distance: course.track ? 1500 : raceDistance(course, 'colM'), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 7, weather: false }));
}
/** the view as ChaseView.build lays it out, without a canvas @param {any} race @returns {any} */
function viewOn(race) {
  const { course } = race, cv = Object.create(ChaseView.prototype);
  cv.sc = { race, track: race.track, course, theme: course.theme, treeKinds: [course.theme.trees], timeScale: 1, eyes: true, hays: [], gaze: 0, stride(/** @type {any} */ r, /** @type {number} */ d) { r.phase += d; } };
  return Object.assign(cv, course.track ? race.plan : chasePlan(race.plan, !!course.exact), { geom: course.track ? ovalOf(course) : null, indoor: !!course.indoor, wasEyes: true, turned: 0, eyeZ: NaN, yaw: NaN });
}

test('the lens is at the eyes of the runner followed, and turns and tilts softly', () => {
  for (const id of ['mtsac', 'holmdel', 'hayward']) {
    const race = raceOn(id), v = viewOn(race), f = (v.sc.follow = race.runners[4]), dt = 1 / 60; let turn = 0, tilt = 0, up = 0;
    for (let k = 0; k < 60 * 90; k++) {
      race.step(dt); f.vl = f.l;
      const y = v.yaw, p = v.pitch, z = v.cam?.z;
      v.setCamera(dt);
      const ground = v.edge({ a: v.at(f.s), z: v.zOn(f.s), s: f.s }, v.laneOf(f), 0), high = v.cam.z - ground[2];
      assert.ok(Math.abs(high - f.ath.look.height * 0.935) < 0.12, `${id}: ${high} m up`);
      assert.ok(Math.hypot(v.cam.x - ground[0], v.cam.y - ground[1]) < 0.03, id);
      if (k > 5) { turn = Math.max(turn, Math.abs(angDiff(v.yaw, y)) / dt); tilt = Math.max(tilt, Math.abs(v.pitch - p) / dt); up = Math.max(up, Math.abs(v.cam.z - z)); }
    }
    assert.ok(turn < 1.31 && tilt < 0.3 && up < 0.03, `${id}: turns ${turn}, tilts ${tilt} a second, ${up} m up or down a frame`);
  }
});
test('no bounce where less motion is asked for', () => {
  const race = raceOn('hayward'), v = viewOn(race), f = (v.sc.follow = race.runners[4]), was = V.VIEW.still;
  /** how far up and down it goes on the flat */
  const bounce = () => { let a = Infinity, b = -Infinity; for (let k = 0; k < 120; k++) { race.step(1 / 60); f.vl = f.l; v.setCamera(1 / 60); a = Math.min(a, v.cam.z); b = Math.max(b, v.cam.z); } return b - a; };
  for (let k = 0; k < 600; k++) race.step(1 / 60);
  try { V.VIEW.still = false; const on = bounce(); assert.ok(on > 0.02 && on < 0.05, `${on}`); V.VIEW.still = true; bounce(); assert.ok(bounce() < 0.002); } finally { V.VIEW.still = was; }
});
test('the arms: made a piece at a time, one up as the other is down, and out of the middle', () => {
  let n = 0; while (!armModel(0)) n++;
  assert.ok(n > 100, `in ${n} pieces`);
  const o = { F: 300, cx: 213, cy: 95, w: 427, h: 200, pitch: 0.37, turn: 0, sun: 1, skin: '#8d5a3a' };
  for (const effort of [1, 1.3]) {
    let both = 0;
    for (let k = 0; k < 48; k++) {
      const [L, R] = [-1, 1].map((side) => drawArm(armPose(side, (k / 48) * Math.PI * 2, { effort, spent: 0, k: 1, arm: 1 }), side, o));
      if (L && R) both++;
      for (const [a, side] of /** @type {const} */ ([[L, -1], [R, 1]])) if (a) {
        assert.ok(a.y > 110, `${a.y}: never up before the course ahead`);
        assert.ok(side < 0 ? a.x + a.w < 180 : a.x > 246, `on its own side: ${a.x} to ${a.x + a.w}`);
      }
    }
    assert.equal(both, 0, 'never both in the picture');
  }
  const top = (/** @type {any} */ q) => drawArm(q, 1, o)?.y ?? 999, pose = [...Array(48).keys()].map((k) => armPose(1, (k / 48) * Math.PI * 2, { effort: 1.2, spent: 0, k: 1, arm: 1 })).sort((a, b) => top(a) - top(b))[0], bare = pose && drawArm(pose, 1, o), wool = pose && drawArm(pose, 1, { ...o, glove: '#3c3d46' });
  assert.ok(bare && wool); assert.equal(wool.px.length, bare.px.length); assert.notDeepEqual(wool.px, bare.px);
  const tall = { ...o, h: 300 }, long = drawArm(/** @type {any} */ (pose), 1, { ...tall, sleeve: '#2255cc' }), both = drawArm(/** @type {any} */ (pose), 1, { ...tall, glove: '#3c3d46', sleeve: '#2255cc' });
  assert.ok(long && both); assert.notDeepEqual(long.px, drawArm(/** @type {any} */ (pose), 1, tall)?.px); assert.notDeepEqual(both.px, long.px);
});
test('behind, side, first person and round again; a new player begins behind', () => {
  const sc = /** @type {any} */ ({ view: 'chase', eyes: false }), seen = [];
  for (let k = 0; k < 4; k++) { seen.push(V.viewOf(sc)); V.showView(sc, V.NEXT_VIEW[V.viewOf(sc)]); }
  assert.deepEqual(seen, ['chase', 'side', 'eyes', 'chase']);
  assert.deepEqual([null, undefined, 'x', 'side', 'eyes'].map(V.cleanView), ['chase', 'chase', 'chase', 'side', 'eyes']);
});
