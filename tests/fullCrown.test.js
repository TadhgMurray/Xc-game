import test from 'node:test';
import assert from 'node:assert/strict';
import { fullCrown } from '../js/render/chase.js';

test('a crown is only ever brought down, stays off the ground, and is the same every time', () => {
  for (const kind of ['conifer', 'palm', 'autumn', undefined]) for (let i = 0; i < 200; i++) {
    const h = 6 + (i % 25), b0 = h * 0.6, r0 = [2, 3, 2.5, 1], a = fullCrown(kind, h, b0, r0, i);
    assert.ok(a.base <= b0 && a.base >= h * 0.11, `${kind} ${i}: foot at ${a.base} of ${h}`);
    assert.equal(a.r.length, 4);
    assert.ok(a.r.every((v) => v > 0 && v <= 3 * 1.35 + 1e-9));
    assert.deepEqual(fullCrown(kind, h, b0, r0, i), a);
    assert.deepEqual(r0, [2, 3, 2.5, 1]); // (the scan's own numbers left alone)
  }
});
test('a conifer comes to a point, and a low crown is not lifted', () => {
  const { r } = fullCrown('conifer', 20, 12, [3, 3, 3, 3], 5);
  assert.ok(r[0] > r[1] && r[1] > r[2] && r[2] > r[3]);
  assert.equal(fullCrown('autumn', 20, 1, [3, 3, 3, 3], 5).base, 1);
});
test('a crown in leaf is round: a heap of clumps where its shape is seen, one ball inside a wood, never a bipyramid', async () => {
  const { treeGeometry } = await import('../js/render/lidar.js');
  const t = { x: 0, y: 0, z: 0, h: 14, base: 3, r: [3, 4, 4, 2], leafy: 0.9, col: [0.4, 0.5, 0.2] };
  const tris = (o) => treeGeometry([{ ...t, ...o }], [0.5, 0.5, 0.7], [0.3, 0.3, 0.3]).I.length / 3;
  assert.equal(tris({ near: false, open: false }), 18); // (a ball's 20 less its underside)
  const g = treeGeometry([{ ...t, near: false, open: true }], [0.5, 0.5, 0.7], [0.3, 0.3, 0.3]);
  let wood = 0;
  for (let i = 0; i < g.I.length; i += 3) if (g.V[g.I[i] * 13 + 7] < 0.5) wood++; // (13 numbers a corner, the eighth: is it a leaf)
  const heap = g.I.length / 3 - wood; // (three balls', less what is deep in one another)
  assert.ok(heap <= 54 && heap > 36, `${heap}`);
  assert.equal(wood, 3); // (and its trunk: a crown that starts this high hung in the air)
  assert.ok(tris({ near: true }) >= 80);
});
