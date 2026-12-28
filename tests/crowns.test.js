// The trees' leaves are pictures turned to the lens (js/render/crowns.js, brushArt.js): what is drawn of each is all of it, they keep their
// place in the crown the laser measured, and they shrink without going bald or turning to one flat shade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AH, ART, AW, SH, SW, brushArt, halfArt } from '../js/render/brushArt.js';
import { FILLS, crownCards, footOf, stemOf } from '../js/render/crowns.js';
import { treeGeometry, treeNo } from '../js/render/lidar.js';

const A = brushArt();
const tree = (/** @type {object} */ o) => /** @type {any} */ ({ x: 100, y: -50, z: 20, h: 16, base: 6, r: [3, 4, 3.5, 2], near: true, open: true, stem: true, leafy: 0.9, kind: 0, col: [0.3, 0.4, 0.2], ...o });
/** each corner of its pictures: how high over the ground, how far to the side */
function corners(/** @type {any} */ t) {
  const { V, I } = crownCards([t], treeNo), S = new Int16Array(V.buffer), out = [];
  for (let i = 0; i < V.length; i += 7) out.push([V[i + 2] - t.z + S[i * 2 + 11] / 100, Math.hypot(V[i] - t.x, V[i + 1] - t.y) + Math.abs(S[i * 2 + 10]) / 100]);
  return { out, n: I.length / 6 };
}
/** how many columns wide a kind's pictures are @param {string} name @returns {number} */
const wideOf = (name) => ART[/** @type {keyof typeof ART} */ (name)][4] ?? 1;
/** a pixel of a cell @param {string} name @param {number} k @param {number} x @param {number} y */
const px = (name, k, x, y) => ((ART[/** @type {keyof typeof ART} */ (name)][1] * SH + y) * AW + (ART[/** @type {keyof typeof ART} */ (name)][0] + k * wideOf(name)) * SW + x) * 4;

test('nothing of a picture is left out by the box it is drawn in, and no two pictures share a place', () => {
  const taken = new Set();
  for (const [name, [c, r, m, tall]] of Object.entries(ART)) for (let k = 0; k < m * wideOf(name); k++) for (let j = 0; j < tall; j++) {
    const q = `${c + k},${r + j}`;
    assert.ok(!taken.has(q) && (c + k + 1) * SW <= AW && (r + j + 1) * SH <= AH, `${name} ${k}`); taken.add(q);
  }
  for (const [name, [x0, x1, y0, y1]] of Object.entries(FILLS)) for (let k = 0; k < ART[/** @type {keyof typeof ART} */ (name)][2]; k++) for (let y = 0; y < ART[/** @type {keyof typeof ART} */ (name)][3] * SH; y++) for (let x = 0; x < SW * wideOf(name); x++) {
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
test('a tree is the one picture near and far, never changed for another as it comes up', () => {
  for (const kind of [0, 1, 2, 3]) {
    const [a, b] = [true, false].map((near) => crownCards([tree({ near, kind })], treeNo));
    assert.deepEqual(new Uint8Array(a.V.buffer), new Uint8Array(b.V.buffer), `${kind}`);
    assert.deepEqual([...a.near], [9999]);
  }
  assert.equal(corners(tree({ h: 0 })).n, 0);
});
test('no picture is drawn out wide: a flat broad crown is several side by side, out to its edge', () => {
  for (const kind of [0, 1]) for (const [w, base, h] of [[10, 4.4, 7.3], [10.9, 1, 4.2], [8, 3, 12], [3, 5, 16]]) for (const shrub of [false, true]) {
    const { V } = crownCards([tree({ near: false, kind, shrub, h, base: shrub ? 0 : base, r: [w, w, w * 0.9, w * 0.8] })], treeNo), S = new Int16Array(V.buffer), what = JSON.stringify({ kind, w, h, shrub });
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
    const [c, r, many, tall] = ART.round, n = many * wideOf('round'), x0 = (c * SW) / s, x1 = ((c + n) * SW) / s, y0 = (r * SH) / s, y1 = ((r + tall) * SH) / s, T = [];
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
    const [c, r, m, tall] = ART[name], n = m * wideOf(name), s = SW >> level, H = (SH * tall) >> level;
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
  for (const name of /** @type {const} */ (['clump', 'needles', 'round', 'wide', 'birch', 'pine', 'sapling', 'pole'])) for (let k = 0; k < ART[name][2]; k++) {
    const H = ART[name][3] * SH, W = SW * wideOf(name), on = (/** @type {number} */ x, /** @type {number} */ y) => (A[px(name, k, x, y) + 3] && !A[px(name, k, x, y) + 1] ? 1 : 0), n = [0, 0, 0, 0];
    for (let x = 0; x < W; x++) { n[0] += on(x, 1); n[1] += on(x, H - 1); }
    for (let y = 0; y < H; y++) { n[2] += on(1, y); n[3] += on(W - 2, y); }
    assert.ok(Math.max(...n) <= 4, `${name} ${k}: ${n}`);
  }
});

test('a trunk goes up into its crown: as wide as the one in its picture where they meet, and right under it', () => {
  for (const kind of [0, 1, 2, 3]) for (const pruned of [false, true]) for (const h of [8, 16, 28]) {
    const t = tree({ kind, h, base: h * 0.5, pruned }), { V } = treeGeometry([t], [0.6, 0.3, 0.74], [0.3, 0.27, 0.25]), C = crownCards([t], treeNo).V, what = JSON.stringify({ kind, pruned, h });
    let top = -Infinity, x = 0, y = 0, n = 0, wide = 0;
    for (let i = 0; i < V.length; i += 13) top = Math.max(top, V[i + 2]);
    for (let i = 0; i < V.length; i += 13) if (V[i + 2] > top - 0.2) { x += V[i]; y += V[i + 1]; n++; }
    for (let i = 0; i < V.length; i += 13) if (V[i + 2] > top - 0.2) wide = Math.max(wide, Math.hypot(V[i] - x / n, V[i + 1] - y / n));
    assert.ok(top - t.z > footOf(t), `${what}: it stops short of its crown`);
    // (seen from all round, three sides are on average about 0.81 as wide as what is round)
    assert.ok(wide > 0.04 && Math.abs((wide * 0.81) / stemOf(t) - 1) < 0.06, `${what}: ${(wide * 0.81).toFixed(2)} m, its picture's ${stemOf(t).toFixed(2)}`);
    let near = Infinity; for (let i = 0; i < C.length; i += 7) near = Math.min(near, Math.hypot(C[i] - x / n, C[i + 1] - y / n));
    assert.ok(near < h * 0.02 + 0.05, `${what}: its crown is ${near.toFixed(2)} m to the side`);
  }
});
test('a tree cut back beside the course has no leaf under its crown\'s foot, and none farther out than it was cut to', () => {
  for (const kind of [0, 1, 2, 3]) for (const base of [5, 9, 12]) for (const w of [2, 3, 6]) {
    const t = tree({ kind, base, r: [w, w, w, w], pruned: true }), { out } = corners(t), what = JSON.stringify({ kind, base, w });
    assert.ok(Math.min(...out.map((q) => q[0])) >= base - 0.02, what);
    if (kind !== 2) assert.ok(Math.max(...out.map((q) => q[1])) <= w + 0.02, `${what}: ${Math.max(...out.map((q) => q[1]))}`);
  }
});
