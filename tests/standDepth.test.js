// How far off what stands by a course is, for what is in front of it: from where it stands, not from the middle of the course at its meter
// (beside a wide start or in a bend that was many meters farther, and the ground in between hid people to the neck).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ChaseView } from '../js/render/chase.js';
import { clockAt } from '../js/render/chaseProps.js';

test('a fan is as far off as where they stand', () => {
  const v = Object.create(ChaseView.prototype);
  v.csz = (/** @type {number} */ x) => x; v.z = () => 0; v.atNow = (/** @type {number} */ s) => ({ x: s, y: 0 });
  const D = v.glPlace([{ k: 'fan', s: 90, side: 1, off: 1, d: 55, on: [38, 20, 0] }, { k: 'km', s: 60 }]);
  assert.equal(D[0], 38); assert.equal(D[1], 60);
});
test("a track's clock is on the infield, just past the line", () => {
  const v = /** @type {any} */ ({ at: (/** @type {number} */ s) => s, hw: () => 3, side: (/** @type {number} */ s, /** @type {number} */ o) => [s, o] });
  assert.deepEqual(clockAt(v, 400), [402, -4.6]);
});
