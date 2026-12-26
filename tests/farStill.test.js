// The far country in the side view isn't carried by the camera's fraction of an art pixel (farStill.js): the finished picture
// cut in two, what is in front moved over and the far country left where it is, with nothing uncovered between them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { part } from '../js/render/farStill.js';

const W = 9, H = 7, FAR = 0xff112200, NEAR = 0xffaa0000, A = 3;
/** a picture, every pixel its own color, with something in front where on(x, y) */
function cut(on) {
  const n = W * H, P = new Uint32Array(n), N = new Uint32Array(n), F = new Uint32Array(n), B = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const it = on(i % W, Math.floor(i / W)); P[i] = (it ? NEAR : FAR) + i; N[i] = it ? 0xff000000 : 0; }
  part(P, N, F, B, W);
  return { P, N, F, B };
}
const isFar = (v) => (v & 0xffff00) >>> 0 === (FAR & 0xffff00) >>> 0;
const SHAPES = { 'a tree': (x, y) => x > 2 && x < 6 && y > 1, 'the ground': (_, y) => y > 3, 'a slope': (x, y) => y > x / 2 + 1, 'one pixel': (x, y) => x === 4 && y === 3, 'nothing': () => false };

test('the two parts are the finished picture again', () => {
  for (const [name, on] of Object.entries(SHAPES)) {
    const { P, N, F, B } = cut(on);
    for (let i = 0; i < P.length; i++) {
      assert.equal(F[i], N[i] ? P[i] : 0, name);
      if (!N[i]) assert.equal(B[i], P[i], name);
    }
  }
});

test('what is in front moved over by up to half an art pixel uncovers only far country', () => {
  for (const [name, on] of Object.entries(SHAPES)) {
    const { N, F, B } = cut(on);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let Y = A; Y < (H - 1) * A; Y++) for (let X = A; X < (W - 1) * A; X++) { // screen pixels
        const f = Math.floor((Y - dy) / A) * W + Math.floor((X - dx) / A), b = Math.floor(Y / A) * W + Math.floor(X / A);
        if (!F[f] && N[b]) assert.ok(isFar(B[b]), `${name}, ${dx},${dy}: a copy of it shows behind it at ${X},${Y}`);
      }
    }
  }
});

test('a faint tint over the far country is part of the far country', () => {
  const P = Uint32Array.of(FAR, FAR, NEAR), F = new Uint32Array(3), B = new Uint32Array(3);
  part(P, Uint32Array.of(0, 0x0a000000, 0xff000000), F, B, 3);
  assert.deepEqual([...F], [0, 0, NEAR]);
  assert.deepEqual([...B], [FAR, FAR, FAR]);
});
