// A tree the lens is about to go through fades out whole just before, one it passes under or beside stays (fadeTrees.js).
// Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FadeTrees, left, triDist2 } from '../js/render/fadeTrees.js';

const tree = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ h, /** @type {number} */ base, /** @type {number} */ r) => (
  { x, y, z: 0, h, base, r: [r, r, r, r * 0.7], near: true, leafy: 0.9, col: /** @type {[number, number, number]} */ ([0.3, 0.4, 0.2]) });
/** along the x axis, the lens 2.35 m up and 7.5 m behind: how much of a tree is left at each step @param {any} t @param {number} step */
function run(t, step) {
  const F = new FadeTrees([t], [0.5, 0.5, 0.7], [0.3, 0.27, 0.24]), out = [], way = (/** @type {number} */ s) => [s, 0, 2.35];
  for (let s = 0; s < 100; s += step) { const q = F.now({ s, back: 7.5, lat: 0, up: 2.35, cam: { x: s, y: 0 }, way })[0]; out.push([s + 7.5, q ? q.a : 1]); }
  return out;
}

test('a tree in the way of the lens is solid until just before the runner is at it, then goes evenly, and is back once behind', () => {
  const A = run(tree(50, 1, 6, 1.5, 4), 0.1), go = A.filter(([, a]) => a < 1), first = go[0][0], gone = go.filter(([, a]) => a === 0);
  assert.ok(first > 38 && first < 47, `begins with the runner at ${first}`);
  assert.ok(gone[0][0] - first > 3.5 && gone[0][0] < 50, `gone with the runner at ${gone[0][0]}`);
  for (let k = 1; k < A.length; k++) if (A[k][0] < 60) assert.ok(A[k][1] <= A[k - 1][1] && A[k - 1][1] - A[k][1] < 0.06, `${A[k]}`);
  assert.equal(A.at(-1)?.[1], 1);
});
test('one over the lens, or beside it, stays as it is', () => {
  for (const t of [tree(50, 1, 14, 6, 5), tree(50, 7, 6, 1.5, 4)]) assert.ok(run(t, 0.1).every(([, a]) => a === 1));
});
test('at 32x it still goes over a few pictures, never at once', () => {
  const A = run(tree(60, 1, 6, 1.5, 4), 3), going = A.filter(([, a]) => a > 0 && a < 1).length;
  assert.ok(going >= 3, `${going} pictures`);
});
test('over the course before a race, a tree in front of what it shows goes, and is back once behind; one to the side stays', () => {
  const see = (/** @type {any} */ t) => {
    const F = new FadeTrees([t], [0.5, 0.5, 0.7], [0.3, 0.27, 0.24]), out = [], way = (/** @type {number} */ s) => [s, 0, 6.5];
    for (let s = 0; s < 80; s += 0.7) { const q = F.now({ s, back: 16, lat: 0, up: 0, cam: { x: s, y: 0, z: 6.5 }, way, sight: [[s + 16, 0, 0.8], [s + 50, 0, 0.8]] })[0]; out.push(q ? q.a : 1); }
    return out;
  };
  const A = see(tree(50, 1, 14, 9, 3));
  assert.ok(A.includes(0) && A.at(-1) === 1 && A[0] === 1);
  assert.ok(see(tree(50, 12, 14, 9, 3)).every((a) => a === 1));
});
test('how near a point is to a triangle, and how much is left', () => {
  const V = new Float64Array(39); V[13] = 4; V[27] = 4;
  for (const [p, d] of /** @type {[number[], number][]} */ ([[[1, 1, 3], 9], [[-3, -4, 0], 25], [[2, -2, 0], 4], [[4, 4, 0], 8], [[7, 0, 4], 25]])) assert.ok(Math.abs(triDist2(V, 0, 13, 26, p) - d) < 1e-9, `${p}`);
  assert.equal(left(9, 0), 1); assert.equal(left(0, 0), 0);
});
