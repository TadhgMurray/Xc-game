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
