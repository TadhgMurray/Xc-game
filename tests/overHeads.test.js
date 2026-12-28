// Over the width a course is run on (its ropes and half a meter past them) nothing of a tree or a bush hangs lower than 2.7 m: no trunk, no limb, no leaf, on
// any course. By what is really drawn there: the wood's triangles and the leaves' pictures, turned any way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { OPEN, viewOf } from '../tools/structures.mjs';
import { brushOf, treeGeometry, treeNo } from '../js/render/lidar.js';
import { crownCards } from '../js/render/crowns.js';
import { treeOf } from '../js/render/treeKinds.js';
import { HEADROOM } from '../js/render/chase.js';
import { BUSH, DARK, FERN, PN, guessBrush, plantUnder, treesFlat } from '../js/render/undergrowth.js';

const [HIGH, PAST] = HEADROOM, G = 16;
/** how far a point is past the width that is run on (less than 0: over it), and how high the course is there @param {any} v */
function widthOf(v) {
  const w = v.over(), grid = new Map(), key = (/** @type {number} */ a, /** @type {number} */ b) => (a + 4096) * 8192 + b + 4096;
  for (let p = 0; p < w.n; p++) { const k = key(Math.floor(w.X[p] / G), Math.floor(w.Y[p] / G)), c = grid.get(k); if (c) c.push(p); else grid.set(k, [p]); }
  /** @type {Map<number, number>} how far the middle of each meter of ground is, once found */ const far = new Map();
  const of = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) => {
    let d = 99, at = -1; const m = Math.ceil((r + 14) / G), i = Math.floor(x / G), j = Math.floor(y / G);
    for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) for (const p of grid.get(key(i + a, j + b)) ?? []) { const q = Math.hypot(w.X[p] - x, w.Y[p] - y) - w.hwL[p] - PAST; if (q < d) { d = q; at = p; } }
    return { d, z: at < 0 ? 0 : v.landZ(w.X[at], w.Y[at]) };
  };
  return (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) => {
    const i = Math.floor(x), j = Math.floor(y), k = key(i, j); let q = far.get(k);
    if (q === undefined) far.set(k, (q = of(i + 0.5, j + 0.5, 0).d));
    return q - r > 1 ? { d: q - 0.75, z: 0 } : of(x, y, r);
  };
}
/** @template T @param {Generator<unknown, T>} g @returns {T} */
const run = (g) => { let r; while (!(r = g.next()).done); return r.value; };

/** @param {any} v @param {any} course @returns {Promise<{ wood: number, leaves: number, bushes: number, trees: number, say: string }>} */
export async function lowOver(v, course, theme = course.theme) {
  const at = widthOf(v), T = [];
  for (const cell of v.aTrees.values()) for (const t of cell) if (t.L && at(t.x, t.y, 6).d < 20) T.push(treeOf(course, theme, null, t, treeNo(t.x, t.y), v.landZ(t.x, t.y)));
  let wood = 0, leaves = 0, bushes = 0, say = '';
  const note = (/** @type {string} */ s) => { if (say.length < 600) say += `${s}; `; };
  for (const t of T) {
    const { V, I, L } = treeGeometry([t], [0.6, 0.3, 0.74], [0.3, 0.27, 0.25]); let bad = false;
    const line = (/** @type {number} */ a, /** @type {number} */ b) => {
      for (let k = 0; k <= 4 && !bad; k++) {
        const f = k / 4, p = [0, 1, 2].map((c) => V[a * 13 + c] * (1 - f) + V[b * 13 + c] * f);
        if (p[2] < t.z - 0.05) continue;
        const q = at(p[0], p[1], 0); if (q.d < 0 && p[2] < q.z + HIGH) { bad = true; note(`${course.id} wood of kind ${t.kind} h ${t.h}, ${(-q.d).toFixed(2)} m in, ${(p[2] - q.z).toFixed(1)} m up`); }
      }
    };
    for (let i = 0; i < I.length && !bad; i += 3) { line(I[i], I[i + 1]); line(I[i + 1], I[i + 2]); }
    for (let i = 0; i < L.length && !bad; i += 2) line(L[i], L[i + 1]);
    if (bad) wood++;
    const C = crownCards([t], treeNo), S = new Int16Array(C.V.buffer); let low = false;
    for (let c = 0; c < C.V.length && !low; c += 32) {
      let w = 0, z0 = Infinity; for (let q = 0; q < 4; q++) { w = Math.max(w, Math.abs(S[(c + q * 8) * 2 + 10]) / 100); z0 = Math.min(z0, S[(c + q * 8) * 2 + 11] / 100); }
      const q = at(C.V[c], C.V[c + 1], w); if (q.d < w && C.V[c + 2] + z0 < q.z + HIGH) { low = true; note(`${course.id} ${t.shrub ? 'bush' : 'leaves'} of kind ${t.kind} h ${t.h}, ${(w - q.d).toFixed(2)} m in, ${(C.V[c + 2] + z0 - q.z).toFixed(1)} m up`); }
    }
    if (low) { if (t.shrub) bushes++; else leaves++; }
  }
  const f = new URL(`../js/data/brush/${course.id}.js`, import.meta.url), way = v.over(), F = treesFlat(v.aTrees.values());
  const P = run(plantUnder(existsSync(f) ? brushOf((await import(f.href)).BRUSH) : run(guessBrush(way, F, true)), way, F, false));
  for (let i = 0; i < P.length; i += PN) {
    const k = P[i + 5], w = k === BUSH || k === FERN ? P[i + 4] * 1.25 : P[i + 3] * (k === DARK ? 0.67 : 0.27), q = at(P[i], P[i + 1], w);
    if (q.d < w) { bushes++; note(`${course.id} plant ${k}, ${(w - q.d).toFixed(2)} m in`); }
  }
  return { wood, leaves, bushes, trees: T.length, say };
}

if (!process.env.SOME) test('nothing of a tree or a bush hangs in the runners\' way, on any course', async () => {
  let trees = 0, bad = 0; const said = [];
  for (const c of OPEN) {
    const r = await lowOver(await viewOf(c, { div: 'colM' }), c);
    trees += r.trees; const n = r.wood + r.leaves + r.bushes; bad += n; if (n) said.push(`${c.id}: ${r.wood} wood, ${r.leaves} leaves, ${r.bushes} bushes (${r.say.slice(0, 220)})`);
  }
  assert.ok(trees > 50000, `${trees} trees by the courses`);
  assert.equal(bad, 0, said.join('\n'));
});
