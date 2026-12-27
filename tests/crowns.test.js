// The trees' leaves are pictures turned to the lens (js/render/crowns.js, brushArt.js): what is drawn of each is all of it, they keep their
// place in the crown the laser measured, and they shrink without going bald or turning to one flat shade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AH, ART, AW, LEAF_MAP, SH, SW, brushArt, halfArt } from '../js/render/brushArt.js';
import { BOUGHS, FILLS, crownCards } from '../js/render/crowns.js';
import { treeNo } from '../js/render/lidar.js';

const A = brushArt(), SUN = /** @type {[number, number, number]} */ ([0.6, 0.3, 0.74]);
const tree = (/** @type {object} */ o) => /** @type {any} */ ({ x: 100, y: -50, z: 20, h: 16, base: 6, r: [3, 4, 3.5, 2], near: true, open: true, stem: true, leafy: 0.9, kind: 0, col: [0.3, 0.4, 0.2], ...o });
/** each corner of its pictures: how high over the ground, how far to the side */
function corners(/** @type {any} */ t) {
  const { V, I } = crownCards([t], SUN, treeNo), S = new Int16Array(V.buffer), out = [];
  for (let i = 0; i < V.length; i += 7) out.push([V[i + 2] - t.z + S[i * 2 + 11] / 100, Math.hypot(V[i] - t.x, V[i + 1] - t.y) + Math.abs(S[i * 2 + 10]) / 100]);
  return { out, n: I.length / 6 };
}
/** a pixel of a cell @param {string} name @param {number} k @param {number} x @param {number} y */
const px = (name, k, x, y) => ((ART[/** @type {keyof typeof ART} */ (name)][1] * SH + y) * AW + (ART[/** @type {keyof typeof ART} */ (name)][0] + k) * SW + x) * 4;

test('nothing of a picture is left out by the box it is drawn in, and no two pictures share a place', () => {
  const taken = new Set();
  for (const [name, [c, r, n, tall]] of Object.entries(ART)) for (let k = 0; k < n; k++) for (let j = 0; j < tall; j++) {
    const q = `${c + k},${r + j}`;
    assert.ok(!taken.has(q) && (c + k + 1) * SW <= AW && (r + j + 1) * SH <= AH, `${name} ${k}`); taken.add(q);
  }
  for (const [name, [x0, x1, y0, y1]] of Object.entries(FILLS)) for (let k = 0; k < 8; k++) for (let y = 0; y < ART[/** @type {keyof typeof ART} */ (name)][3] * SH; y++) for (let x = 0; x < SW; x++) {
    if (A[px(name, k, x, y) + 3]) assert.ok(x >= x0 && x < x1 && y >= y0 && y < y1, `${name} ${k}: ${x}, ${y}`);
  }
});
test('a crown stays where it was measured, and over the course no leaf hangs lower than it', () => {
  for (const near of [true, false]) for (const kind of [0, 1, 2]) for (const h of [6, 16, 30]) for (const base of [2, h * 0.5]) {
    const { out } = corners(tree({ near, kind, h, base, over: true })), what = JSON.stringify({ near, kind, h, base });
    assert.ok(Math.min(...out.map((q) => q[0])) >= Math.min(Math.max(base, 1.2), h * 0.6) - 0.02, what);
    assert.ok(Math.max(...out.map((q) => q[0])) < h * 1.25 + 1, what);
    assert.ok(Math.max(...out.map((q) => q[1])) < Math.max(4 * 1.08, h * 0.42) * 1.7 + 1, what);
  }
});
test('a tree far off is one picture, a near one its boughs too, which are gone before they are small', () => {
  assert.equal(corners(tree({ near: false })).n, 1);
  assert.ok(corners(tree({})).n >= 7 && corners(tree({})).n <= 13);
  assert.deepEqual([...crownCards([tree({})], SUN, treeNo).near].sort((a, b) => a - b), [BOUGHS, 9999]);
  assert.equal(corners(tree({ h: 0 })).n, 0);
});
test('no picture is drawn out wide: a flat broad crown is several side by side, out to its edge', () => {
  for (const kind of [0, 1]) for (const [w, base, h] of [[10, 4.4, 7.3], [10.9, 1, 4.2], [8, 3, 12], [3, 5, 16]]) for (const shrub of [false, true]) {
    const { V } = crownCards([tree({ near: false, kind, shrub, h, base: shrub ? 0 : base, r: [w, w, w * 0.9, w * 0.8] })], SUN, treeNo), S = new Int16Array(V.buffer), what = JSON.stringify({ kind, w, h, shrub });
    let out = 0;
    for (let i = 0; i < V.length; i += 28) {
      const q = [0, 7, 14, 21].map((k) => [S[(i + k) * 2 + 10], S[(i + k) * 2 + 11]]), X = q.map((v) => v[0]), Y = q.map((v) => v[1]);
      assert.ok(Math.max(...X) - Math.min(...X) < 1.6 * (Math.max(...Y) - Math.min(...Y)), what);
      out = Math.max(out, Math.hypot(V[i] - 100, V[i + 1] + 50) + Math.max(...X) / 100);
    }
    if (!shrub) assert.ok(out > w * 0.8, `${what} ${out}`);
  }
});
test('no round bushes: scrub is bushes with leaves, down to the ground', () => {
  for (const near of [true, false]) { const { out, n } = corners(tree({ shrub: true, base: 0, h: 2, r: [1.5, 1.5, 1.5, 1.5], near })); assert.ok(n >= 1 && Math.min(...out.map((q) => q[0])) <= 0); }
});
test('shrunk, a crown keeps its cover and its light and shade', () => {
  let B = A, w = AW, h = AH;
  const of = (/** @type {Uint8Array} */ X, /** @type {number} */ W, /** @type {number} */ s) => {
    const [c, r, n] = ART.round, x0 = (c * SW) / s, x1 = ((c + n) * SW) / s, y0 = (r * SH) / s, y1 = ((r + 1) * SH) / s, T = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (X[(y * W + x) * 4 + 3]) T.push(X[(y * W + x) * 4]);
    const m = T.reduce((a, b) => a + b, 0) / T.length;
    return { cover: T.length / ((x1 - x0) * (y1 - y0)), spread: Math.sqrt(T.reduce((a, b) => a + (b - m) ** 2, 0) / T.length) };
  };
  const full = of(A, AW, 1);
  for (let k = 0, s = 2; k < 3; k++, s *= 2) {
    B = halfArt(B, w, h, k); w >>= 1; h >>= 1;
    const q = of(B, w, s);
    assert.ok(q.cover > full.cover * 0.95 && q.cover < full.cover * 1.5, `${s}: ${q.cover.toFixed(2)} of ${full.cover.toFixed(2)}`);
    assert.ok(q.spread > full.spread * 0.5, `${s}: ${q.spread.toFixed(1)} of ${full.spread.toFixed(1)}`);
  }
});

test('leaves are clumps of one tone each, near and far, not dots: next to no leaf pixel differs from all four beside it', () => {
  for (let B = A, w = AW, h = AH, level = 0; level < 4; B = halfArt(B, w, h, level), w >>= 1, h >>= 1, level++) for (const name of /** @type {const} */ (['bush', 'clump', 'round', 'wide', 'pine', 'needles'])) {
    const [c, r, n, tall] = ART[name], s = SW >> level, H = (SH * tall) >> level;
    let all = 0, alone = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < s * n - 1; x++) {
      const o = (((r * SH) >> level) + y) * w + c * s + x, at = (/** @type {number} */ q) => (B[q * 4 + 3] && !B[q * 4 + 1] ? B[q * 4] : -999);
      if (at(o) < 0) continue;
      all++; if ([o - 1, o + 1, o - w, o + w].every((q) => Math.abs(at(q) - at(o)) > 24)) alone++;
    }
    assert.ok(alone / all < 0.11, `${name} ${level}: ${alone} of ${all}`);
  }
});
test('no crown or bough is cut off straight at the edge of its picture', () => {
  for (const name of /** @type {const} */ (['clump', 'needles', 'round', 'wide', 'pine', 'sapling', 'pole'])) for (let k = 0; k < 8; k++) {
    const H = ART[name][3] * SH, on = (/** @type {number} */ x, /** @type {number} */ y) => (A[px(name, k, x, y) + 3] && !A[px(name, k, x, y) + 1] ? 1 : 0), n = [0, 0, 0, 0];
    for (let x = 0; x < SW; x++) { n[0] += on(x, 1); n[1] += on(x, H - 1); }
    for (let y = 0; y < H; y++) { n[2] += on(1, y); n[3] += on(SW - 2, y); }
    assert.ok(Math.max(...n) <= 4, `${name} ${k}: ${n}`);
  }
});
test('close by, a leaf has one color: every pixel of the leaf map points to the middle of its leaf, which is there', () => {
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const o = ((LEAF_MAP[1] + y) * AW + LEAF_MAP[0] + x) * 4;
    assert.ok(Math.abs(A[o] - 128) <= 6 * 16 && Math.abs(A[o + 1] - 128) <= 6 * 16 && !(A[o] % 16) && !(A[o + 1] % 16), `${x}, ${y}`);
  }
});
