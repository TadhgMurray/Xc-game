// Mist at daybreak (js/render/mist.js): how it lies on the picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mist, misty } from '../js/render/mist.js';

const scene = (/** @type {number} */ low) => /** @type {any} */ ({ dpr: 1 / 3, W: 900, H: 720, insetBottom: 60, light: { fog: { low } } });
/** @param {number} low @param {number} hz */
function strips(low, hz) {
  /** @type {[number, number, number][]} */ const L = [];
  mist(scene(low), hz, (y, h, k) => L.push([y, h, k]));
  return L.sort((a, b) => a[0] - b[0]);
}
test('mist lies in strips side by side, thickest where the land is and thinner up and down from there', () => {
  const L = strips(1, 260.7), thick = L.map((s) => s[2]), top = thick.indexOf(Math.max(...thick));
  assert.ok(L.length > 9);
  for (let i = 1; i < L.length; i++) {
    assert.ok(Math.abs(L[i][0] - (L[i - 1][0] + L[i - 1][1])) < 1e-6); // (no gap, and none twice as thick)
    assert.ok(i > top + 1 ? thick[i] < thick[i - 1] : i <= top ? thick[i] > thick[i - 1] : thick[i] <= thick[i - 1]);
  }
  for (const [y, h] of L) for (const v of [y, h]) assert.ok(Math.abs(v / 3 - Math.round(v / 3)) < 1e-6); // (whole art pixels)
  assert.ok(Math.abs(L[top][0] + L[top][1] - 260.7) < 2);
  assert.ok(L[0][0] > 150 && L[L.length - 1][0] < 400);
});
test('less of it is thinner, and with none there is none', () => {
  assert.ok(Math.max(...strips(0.5, 260).map((s) => s[2])) < 0.6 * Math.max(...strips(1, 260).map((s) => s[2])));
  assert.equal(misty(scene(0)), false); assert.equal(misty(scene(0.5)), true);
  assert.ok(!misty(/** @type {any} */ ({})));
});
