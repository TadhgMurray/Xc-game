// A night's light on the picture (js/render/lightOver.js darken): as the palette pass's shader has it, a small picture of light, blended.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { darken, Q } from '../js/render/lightOver.js';

/** @param {number} width @param {number} height @param {(x: number, y: number, k: number) => number} f */
const pic = (width, height, f) => /** @type {ImageData} */ (/** @type {unknown} */ ({
  width, height, data: Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i % 4 === 3 ? 255 : f((i >> 2) % width, Math.floor((i >> 2) / width), i % 4))),
}));

test('full light leaves the picture as it was, none leaves it black, and it stays solid', () => {
  for (const [v, by] of [[255, 1], [0, 0]]) {
    const im = pic(20, 11, (x, y, k) => (x * 31 + y * 17 + k * 70) % 256), was = im.data.slice();
    darken(im, pic(7, 4, () => v));
    im.data.forEach((c, i) => assert.equal(c, i % 4 === 3 ? 255 : was[i] * by));
  }
});
test('each pixel is multiplied by the four nearest of the light, blended, whatever the size', () => {
  const at = (/** @type {number} */ v, /** @type {number} */ n) => Math.min(n - 1, Math.max(0, v));
  for (const [w, h] of [[21, 12], [20, 11], [19, 10]]) {
    const M = pic(Math.ceil(w / Q), Math.ceil(h / Q), (x, y, k) => (x * 83 + y * 47 + k * 29) % 256), im = pic(w, h, (x, y, k) => (x * 13 + y * 7 + k * 50) % 256), was = im.data.slice();
    darken(im, M);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
      const u = (x + 0.5) / Q - 0.5, v = (y + 0.5) / Q - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const L = (/** @type {number} */ p, /** @type {number} */ q) => M.data[(at(q, M.height) * M.width + at(p, M.width)) * 4 + k];
      const by = (L(i, j) * (1 - a) + L(i + 1, j) * a) * (1 - b) + (L(i, j + 1) * (1 - a) + L(i + 1, j + 1) * a) * b;
      assert.ok(Math.abs(im.data[(y * w + x) * 4 + k] - (was[(y * w + x) * 4 + k] * by) / 255) < 1.1, `${w} x ${h}, ${x}, ${y}`);
    }
  }
});
test('what the page covers, below the light, is left alone', () => {
  const im = pic(9, 12, () => 200);
  darken(im, pic(3, 2, () => 0));
  assert.equal(im.data[(6 * 9) * 4], 200); assert.equal(im.data[(5 * 9) * 4], 0);
});
