// A tree's shadow in the side view and on the menu lies on the land (js/render/sideScenery.js landOval): it leans with a slope, and none
// of it is past the far edge of the field, where it hung in the sky, nor on the wrong side of the course's edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { landOval, groundTop } from '../js/render/sideScenery.js';

/** a side view of a course that climbs, or drops, k m a meter @param {number} k @param {number} w */
const view = (k, w) => {
  const sc = { topDepth: 14, farTreeBase: 105, dpm: 10, ppm: 24, track: { D: 5000, widthAt: () => w }, sx: (/** @type {number} */ s) => s * 24, wide: 0, px: (/** @type {number} */ s) => sc.sx(s), gy: (/** @type {number} */ s) => 250 - s * k * 24,
    vd: (/** @type {number} */ _s, /** @type {number} */ l) => (w <= 11 ? l : l <= w ? (l * 11) / w : 11 + (l - w) * 0.5), ly: (/** @type {number} */ s, /** @type {number} */ l) => sc.gy(s) - sc.vd(s, l) * 10 };
  return /** @type {any} */ (sc);
};
const drawn = (/** @type {any} */ sc, /** @type {any[]} */ a) => {
  /** @type {[number, number][]} */ const P = [], put = (/** @type {number} */ x, /** @type {number} */ y) => { P.push([x, y]); };
  /** @type {any} */ (landOval)(sc, { moveTo: put, lineTo: put, closePath() {} }, ...a);
  return P;
};
test('a shadow never leaves the ground, on the flat or a hill, on a trail or a wide field', () => {
  for (const k of [-0.2, 0, 0.1, 0.25]) for (const w of [4, 11, 30]) {
    const sc = view(k, w); let d = w + 1;
    while (sc.ly(100, d) > groundTop(sc, 100) + 2) d += 0.1; // (a tree at the skyline)
    const P = drawn(sc, [[100, d], [3, 3], [w, Infinity]]);
    assert.ok(P.some(([x, y]) => Math.abs(y - groundTop(sc, x / 24)) < 0.01), 'it goes all the way to the field\'s far edge');
    assert.ok(P.length > 8);
    for (const [x, y] of P) {
      const g = groundTop(sc, x / 24);
      assert.ok(y >= g - 0.01, `slope ${k}, width ${w}: ${(g - y).toFixed(1)} px over the field's edge`);
      assert.ok(y <= sc.ly(x / 24, w) + 0.01, 'the field\'s part stays off the course');
    }
  }
});
test('nothing is drawn of a shadow all on the other side of the course\'s edge', () => {
  assert.equal(drawn(view(0, 6), [[100, 12], [2, 2], [-1, 6]]).length, 0);
});
test('the field goes by with the course at its near edge, and slower and slower to its far one', async () => {
  const { Scene } = await import('../js/render/scene.js');
  const sc = Object.assign(Object.create(Scene.prototype), { W: 1280, ppm: 24, camS: 500, topDepth: 11.6, course: {}, track: { D: 5000, widthAt: () => 6 }, vd: (/** @type {number} */ _s, /** @type {number} */ l) => l, sx: (/** @type {number} */ s) => 640 + (s - 500) * 24 });
  assert.equal(sc.px(520, 5), sc.sx(520), 'on the course');
  let was = Infinity;
  for (let l = 6; l < 12; l += 0.5) { const x = sc.px(520, l); assert.ok(x <= was && x > 640, `${l}`); was = x; }
  assert.ok(sc.px(500 + 1280 / 48 + sc.wide, 11.6) >= 1280, 'and all that shows is asked for');
});
