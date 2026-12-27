// The barn at Hopkinton in the side view (sideBarn.js): in whole pixels, whole boards, no two bays the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { farSide, worn } from '../js/render/sideBarn.js';
import { hideSun } from '../js/render/sunLight.js';
import { dryBehind } from '../js/render/barn.js';
import { readFile } from 'node:fs/promises';

/** the barn's far side as the boxes it is made of, k px to a meter @param {number} k */
function boxes(k) {
  const px = (/** @type {number} */ v) => Math.round(v * k), W = px(23), /** @type {{ x: number, y: number, w: number, h: number, c: string }[]} */ out = [];
  const c = /** @type {any} */ ({ fillStyle: '', fillRect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) { out.push({ x, y, w, h, c: this.fillStyle }); } });
  const far = px(8.3), S = { k, m: 23, q: Math.max(1, Math.round(k / 16)), far, stall: far + px(1.1), post: far + px(1.6), near: far + px(2.3), way: Array.from({ length: W }, (_, x) => far + px(4) - Math.floor(x / 150)) };
  farSide(c, S);
  return { out, S, W };
}

test('all of the barn is on whole pixels, at the sizes there are', () => {
  for (const k of [10.6, 13.2, 15, 15.8, 31.5, 74.3]) for (const b of boxes(k).out) assert.ok([b.x, b.y, b.w, b.h].every(Number.isInteger) && b.w >= 0 && b.h >= 0, `${k}: ${JSON.stringify(b)}`);
});
test('its beams, its loft and its rail go from end to end, and its rafters from the eave to the ridge, evenly', () => {
  const { out, S, W } = boxes(15), eave = S.far - Math.round(4.9 * 15);
  assert.ok(out.filter((b) => b.x === 0 && b.w === W).length > 10, 'whole timbers');
  const at = [...new Set(out.filter((b) => b.y === 0 && b.h === eave && b.w > 1).map((b) => b.x))].sort((a, b) => a - b), gap = at.slice(1).map((x, i) => x - at[i]);
  assert.equal(at.length, 21, 'four to a bay'); assert.ok(Math.max(...gap) - Math.min(...gap) <= 1, `${gap}`);
});
test('no two of its bays have the same hay, and every bale is a whole one', () => {
  const { out, S, W } = boxes(15), deck = S.post - Math.round(2.72 * 15), bay = Math.round(4.42 * 15), gold = new Set(['#a88a48', '#b99a55', '#c4a763']);
  const at = [0, 1, 2, 3, 4].map((i) => JSON.stringify(out.filter((b) => gold.has(b.c) && b.y < deck && b.y + b.h <= deck && b.x >= 7 + i * bay && b.x + b.w < 7 + (i + 1) * bay + 4).map((b) => [b.x - i * bay, deck - b.y, b.w, b.h])));
  assert.equal(new Set(at).size, 5); assert.ok(at.every((s) => s.length > 40));
  const bales = out.filter((b) => gold.has(b.c) && b.w === Math.round(0.94 * 15) && b.h === Math.round(0.4 * 15));
  assert.equal(bales.length, 11 + 5 + 6 + 2); assert.ok(bales.every((b) => b.x > 0 && b.x + b.w < W));
});
test('the ground out of its doors is bare by the door and grass by the end, with no straight edge', () => {
  for (const left of [false, true]) {
    const n = 90, /** @type {number[]} */ on = Array(n).fill(0), c = /** @type {any} */ ({ fillStyle: '', fillRect(/** @type {number} */ x) { on[left ? n - 1 - x : x]++; } });
    worn(c, 15, 1, Array(n).fill(10), Array(n).fill(50), left);
    assert.ok(on[0] > 30, `${on[0]} of 40 by the door`); assert.ok(on[n - 1] < 6, `${on[n - 1]} at the end`);
    assert.ok(on.slice(1).every((v, i) => Math.abs(v - on[i]) < 12), `${on}`);
  }
});

test('a low sun behind the barn does not shine on its inside wall, and is itself again past its end', async () => {
  const sun = { x: 300, y: 100, clear: 1, hid: 0 }, sc = /** @type {any} */ ({ W: 400, sun });
  hideSun(sc, 50, 380, 60); assert.equal(sun.hid, 1);
  hideSun(sc, 0, 40, 60); assert.equal(sun.hid, 1, 'what stands beside it does not bring it back');
  sun.hid = 0; hideSun(sc, -200, 280, 60); assert.equal(sun.hid, 0, 'past its end');
  sun.hid = 0; hideSun(sc, -200, 300, 60); assert.equal(sun.hid, 0.5, 'half of it at the edge');
  // (the barn says so as it is drawn; and the sun is hidden by nothing when a frame begins, or one hidden from the side stayed so from behind)
  assert.match(await readFile(new URL('../js/render/sideBarn.js', import.meta.url), 'utf8'), /hideSun\(sc, x \/ A,/);
  assert.match(await readFile(new URL('../js/render/sunLight.js', import.meta.url), 'utf8'), /S\.hid = 0;/);
});

test('from behind, no rain falls under the barn\'s roof: in it only past the far door, before it none in its doorway', () => {
  // a camera on the way through it, a m in from the first door, 2 m up, looking level down its middle
  const A = [357.6, -335.8], B = [366.6, -345], C = [373.1, -318.8], l = Math.hypot(C[0] - A[0], C[1] - A[1]), u = [(C[0] - A[0]) / l, (C[1] - A[1]) / l], mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const view = (/** @type {number} */ a) => ({ cam: { x: mid[0] + u[0] * a, y: mid[1] + u[1] * a, z: 2 }, cx: 640, cyS: 360, F: 900, cy_: u[0], sy_: u[1], cp_: 1, sp_: 0 });
  const drops = Array.from({ length: 400 }, (_, i) => i), dryOf = (/** @type {number} */ a, /** @type {any[]} */ on = []) => { const f = dryBehind(view(a), 0, on); assert.ok(f); return f; };
  const wet = (/** @type {(x: number, y: number, i: number) => boolean} */ f, /** @type {number} */ x, /** @type {number} */ y) => drops.filter((i) => !f(x, y, i)).length;
  const inside = dryOf(10), before = dryOf(-10);
  // inside: none on its walls, its roof or its floor, some through the far door
  for (const [x, y] of [[100, 360], [1200, 360], [640, 20], [640, 700]]) assert.equal(wet(inside, x, y), 0, `${x}, ${y}`);
  assert.ok(wet(inside, 640, 360) > 100 && wet(inside, 640, 360) < 400);
  // a runner seen against the door has none on them
  assert.equal(wet(dryOf(10, [{ x: 640, y: 300, k: 90 }]), 640, 360), 0);
  // in front of it: all the rain on its walls and over it, and what falls short of the door in the doorway
  for (const [x, y] of [[100, 360], [1200, 360], [640, 20]]) assert.equal(wet(before, x, y), 400, `${x}, ${y}`);
  assert.ok(wet(before, 640, 480) > 20 && wet(before, 640, 480) < 200);
  // the nearer the door, the less of it, so it does not stop all at once; and past the barn there is nothing to ask
  const near = [-12, -8, -5, -2.5, -0.5].map((a) => wet(dryOf(a), 640, 480));
  assert.deepEqual(near, [...near].sort((p, q) => q - p)); assert.equal(near[4], 0);
  assert.equal(dryBehind(view(l + 1), 0), null);
});
