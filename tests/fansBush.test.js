// Fans don't stand in a bush (js/render/dayPlaces.js fanPlace): only their legs showed under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fanPlace } from '../js/render/dayPlaces.js';

/** a straight course along x, 4 m wide each way, with a bush where bush says @param {(x: number, y: number) => number} bush */
const view = (bush) => /** @type {any} */ ({ at: (/** @type {number} */ s) => s, hw: () => 4, side: (/** @type {number} */ s, /** @type {number} */ o) => [s, o], fanOK: () => true, scrubAt: bush, sc: { course: { id: 'none' } } });
test('a fan stands where it would, or by the bush that is there', () => {
  assert.deepEqual(fanPlace(view(() => 0), 100, 1, 2), [100, 2]);
  const bush = (/** @type {number} */ x, /** @type {number} */ y) => (Math.hypot(x - 100, y - 6) < 2.5 ? 1.6 : 0), at = fanPlace(view(bush), 100, 1, 2);
  assert.ok(at && bush(at[0], 4 + at[1]) === 0 && Math.abs(at[0] - 100) < 8 && at[1] < 6, `${at}`);
  assert.deepEqual(fanPlace(view(() => 0.3), 100, 1, 2), [100, 2]); // (low growth hides nobody)
  assert.deepEqual(fanPlace(view(() => 2), 100, 1, 2), [100, 2]); // (scrub everywhere: at the edge)
});
