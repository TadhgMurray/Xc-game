// Every tree that stands in the open comes down to the ground however far off it is (js/render/lidar.js treeGeometry): a
// far one was its crown alone, and hung in the sky over a hilltop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { treeGeometry } from '../js/render/lidar.js';

const SUN = /** @type {[number, number, number]} */ ([0.6, 0.3, 0.74]), BARK = /** @type {[number, number, number]} */ ([0.3, 0.27, 0.25]);
const tree = (/** @type {object} */ o) => /** @type {any} */ ({ x: 100, y: -50, z: 20, h: 14, base: 5, r: [2.5, 3.5, 3, 1.5], near: false, open: false, stem: true, leafy: 0.9, col: [0.3, 0.4, 0.2], ...o });
/** the lowest corner any triangle has, over the ground; whether they are all one piece up from there is by height: no gap over 0.3 m between them */
function foot(/** @type {any} */ t) {
  const { V, I } = treeGeometry([t], SUN, BARK), spans = [];
  for (let i = 0; i < I.length; i += 3) { const z = [I[i], I[i + 1], I[i + 2]].map((k) => V[k * 13 + 2] - t.z); spans.push([Math.min(...z), Math.max(...z)]); }
  spans.sort((a, b) => a[0] - b[0]);
  let top = spans[0][1], gap = 0;
  for (const [a, b] of spans) { gap = Math.max(gap, a - top); top = Math.max(top, b); }
  return { low: spans[0][0], gap, n: I.length / 3 };
}
// (well into it: on a slope the ground's low side is under the trunk's middle)
test('a tree in the open reaches the ground from any distance, high or low its crown', () => {
  for (const near of [true, false]) for (const open of [true, false]) for (const base of [1.2, 2, 4, 7, 9]) for (const h of [5, 14, 28]) for (const leafy of [0.45, 0.8, 0.9]) {
    const q = foot(tree({ near, open, base, h, leafy })), what = JSON.stringify({ near, open, base, h, leafy });
    assert.ok(q.low <= -0.8 && q.low > -2, `${what}: its foot at ${q.low.toFixed(1)} m`); assert.ok(q.gap < 0.3, `${what}: a gap of ${q.gap.toFixed(1)} m`);
  }
});
test('a far tree costs three sides of trunk at most, and one inside a wood none', () => {
  assert.equal(foot(tree({})).n, 3); assert.equal(foot(tree({ open: true })).n, 3);
  assert.equal(treeGeometry([tree({ stem: false, base: 3 })], SUN, BARK).I.length, 0);
});
