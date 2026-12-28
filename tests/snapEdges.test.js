// The palette pass's crisp edges: the quick way of finding a pixel that is part one side and part the other against the plain way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { snapEdges } from '../js/render/pixel.js';

/** the plain way: along the line from a to b, how far c is and how far off it @param {number[]} c @param {number[]} a @param {number[]} b @param {number} min */
function between(c, a, b, min) {
  const e = b.map((v, i) => v - a[i]), q = c.map((v, i) => v - a[i]), L = e.reduce((s, v) => s + v * v, 0);
  if (L <= min) return null;
  const t = q.reduce((s, v, i) => s + v * e[i], 0) / L, off = q.reduce((s, v, i) => s + (v - t * e[i]) ** 2, 0);
  return t >= 0.08 && t <= 0.92 && off <= 0.0036 * 65025 ? { L, to: t < 0.5 ? a : b } : null;
}
test('crisp edges: the quick way gives what the plain way does, for flat color, for edges and for leaves', () => {
  let seed = 7, changed = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 24; n++) {
    const W = 60, H = 40, data = new Uint8ClampedArray(W * H * 4), few = Array.from({ length: 2 + n }, () => [rnd() * 255, rnd() * 255, rnd() * 255]);
    for (let i = 0; i < W * H; i++) {
      const a = few[Math.floor(rnd() * few.length)], b = few[Math.floor(rnd() * few.length)], t = rnd() < 0.5 ? 0 : rnd();
      for (let k = 0; k < 3; k++) data[i * 4 + k] = a[k] + (b[k] - a[k]) * t + (n % 3) * rnd() * 6;
      data[i * 4 + 3] = 255;
    }
    const was = data.slice(), at = (/** @type {number} */ x, /** @type {number} */ y) => Array.from(was.subarray((y * W + x) * 4, (y * W + x) * 4 + 3));
    snapEdges(/** @type {any} */ ({ width: W, height: H, data }));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let want = at(x, y);
      if (x && y && x < W - 1 && y < H - 1) {
        const c = want, h = between(c, at(x - 1, y), at(x + 1, y), 0.0225 * 65025), v = between(c, at(x, y - 1), at(x, y + 1), h?.L ?? 0.0225 * 65025);
        want = (v ?? h)?.to ?? c;
        if (v || h) changed++;
      }
      assert.deepEqual(Array.from(data.subarray((y * W + x) * 4, (y * W + x) * 4 + 3)), want, `${n}: ${x}, ${y}`);
    }
  }
  assert.ok(changed > 1000, `${changed} pixels were part one side and part the other`);
});
