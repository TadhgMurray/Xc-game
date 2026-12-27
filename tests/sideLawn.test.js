// A venue's map in the side view (sideAerial.js): its lawns are there before the view from behind is made, from the same work, and a
// building known only with the race on comes in while it is out of the picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSES } from '../js/data/courses.js';
import { Track } from '../js/sim/track.js';
import { buildPlan } from '../js/sim/plan.js';
import { ChaseView } from '../js/render/chase.js';
import { fieldMapSteps } from '../js/render/aerialFields.js';
import { sideBuildings, sideMapGround } from '../js/render/sideAerial.js';

/** @param {string} id */
function sceneAt(id) {
  const course = /** @type {any} */ (COURSES.find((c) => c.id === id)), track = new Track(course, 8000, { startWidth: 40 }), race = { t: 0, plan: buildPlan(course, track), track };
  const sc = /** @type {any} */ ({ course, track, race, theme: course.theme, topDepth: 60, ppm: 10, sx: (/** @type {number} */ s) => s * 10, ly: (/** @type {number} */ s, /** @type {number} */ l) => 300 - l * 3 });
  sc.chase = Object.assign(Object.create(ChaseView.prototype), { sc, ready: false, lawn: null, blocks: [], geom: null, open: null });
  return sc;
}
/** how many shapes the map puts on the ground from s0 to s1 @param {any} sc @param {number} s0 @param {number} s1 */
function shapes(sc, s0, s1) {
  let n = 0;
  sideMapGround(sc, /** @type {any} */ ({ beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() { n++; } }), s0, s1);
  return n;
}

test('the lawns are there before the view from behind is, and are its own', () => {
  for (const id of ['mtsac', 'lavern']) {
    const sc = sceneAt(id), v = sc.chase;
    assert.equal(shapes(sc, 0, 8000), 0);
    for (const _ of v.lawnSteps());
    assert.equal(v.ready, false);
    assert.ok(shapes(sc, 0, 8000) > 0, id);
    const g = fieldMapSteps(v, v.lawn, id).next(); // (kept: nothing left to do)
    assert.ok(g.done && g.value.lift === v.fieldLift && g.value.kind === v.fieldKind);
  }
  const sc = sceneAt('vcp');
  for (const _ of sc.chase.lawnSteps());
  assert.equal(sc.chase.lawn, null);
});

test('a building ready with the race on comes in once it is out of the picture', () => {
  const sc = sceneAt('lavern'), v = sc.chase;
  for (const _ of v.lawnSteps());
  // a house 20 m to the far side, at 500 m and at 900
  const house = (/** @type {number} */ m) => { const a = v.at(m), P = (/** @type {number} */ u, /** @type {number} */ d) => [a.x + a.tx * u + a.ty * d, a.y + a.ty * u - a.tx * d]; return { pts: [P(0, 20), P(8, 20), P(8, 28), P(0, 28)], h: 6, cx: a.x, cy: a.y }; };
  const done = () => { v.blocks = [house(500), house(900)]; v.ready = true; v.scn = { aerial: v.lawn }; };
  sc.race.t = 5; assert.equal(sideBuildings(sc, 480, 540).length, 0);
  done();
  assert.equal(sideBuildings(sc, 480, 540).length, 0, 'in the picture: not yet');
  assert.equal(sideBuildings(sc, 485, 545).length, 0);
  assert.equal(sideBuildings(sc, 880, 940).length, 1, 'the other one was never in it');
  assert.equal(sideBuildings(sc, 480, 540).length, 1, 'it has been out of it since');
  // before the gun, at once
  const s2 = sceneAt('lavern'), w = s2.chase; for (const _ of w.lawnSteps());
  assert.equal(sideBuildings(s2, 480, 540).length, 0);
  w.blocks = v.blocks; w.ready = true; w.scn = { aerial: w.lawn };
  assert.equal(sideBuildings(s2, 480, 540).length, 1);
});
