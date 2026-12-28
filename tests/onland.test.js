// Roads, paths, lots and running tracks lie on the ground as it is drawn, all of them (js/render/drape.js): none of it under
// the ground, which came up through half a road on a side slope in a jagged line, and none in the air.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drapeSteps, liftBy, strays } from '../js/render/drape.js';
import { drive, meshZ } from '../js/render/ground.js';
import { OPEN, viewOf } from '../tools/structures.mjs';
import { lies } from '../tools/onland.mjs';

const S = 13;
/** a bumpy ground of 4 m cells on a side slope */
const G = /** @type {any} */ ({ x0: 0, y0: 0, C: 4, nx: 30, ny: 30, Z: Float32Array.from({ length: 31 * 31 }, (_, q) => (q % 31) * 0.4 + Math.sin(q * 1.7) * 0.3) });
/** a mesh of corners (x, y, height, red) and triangles @param {number[][]} P @param {number[]} I */
const mesh = (P, I) => ({ V: Float32Array.from(P.flatMap(([x, y, z, c]) => [x, y, z, c, 0, 0, 0, 0, 0, 0, 0, 0, 1])), I });
const lay = (/** @type {any} */ m, /** @type {number[] | null} */ on = null) => drive(drapeSteps(m.V, m.I, G, liftBy([60, 60]), on));

test('drape: a road is split until it lies on the land, with no gap between its pieces or to its shoulder', () => {
  // (a road up the ground, and a shoulder beside it with corners of its own)
  const P = [[50, 10, 0, 0], [58, 10, 0, 0], [50, 110, 0, 0], [58, 110, 0, 0], [58, 10, 0, 1], [59, 10, 0, 1], [58, 110, 0, 1], [59, 110, 0, 1]];
  const { V, I } = lay(mesh(P, [0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]));
  assert.ok(I.length / 3 > 40);
  let area = 0, last = 0;
  /** @type {Map<string, number>} */ const sides = new Map();
  const at = (/** @type {number} */ i) => `${V[i * S]},${V[i * S + 1]}`;
  for (let k = 0; k < I.length; k += 3) {
    const T = [I[k], I[k + 1], I[k + 2]], p = T.flatMap((i) => [V[i * S], V[i * S + 1], V[i * S + 2]]);
    assert.ok(strays(G, p, 1) < 0.12, 'on the land');
    area += Math.abs((p[3] - p[0]) * (p[7] - p[1]) - (p[6] - p[0]) * (p[4] - p[1])) / 2;
    assert.ok(V[T[0] * S + 3] >= last, 'in the order they were'); last = V[T[0] * S + 3];
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const n = [at(T[a]), at(T[b])].sort().join(' '); sides.set(n, (sides.get(n) ?? 0) + 1); }
  }
  assert.ok(Math.abs(area - 900) < 0.01, 'all of it, once');
  // (a side only one piece has is on the outside: anywhere else it is a hair's gap)
  for (const [n, c] of sides) if (c === 1) { const [a, b] = n.split(' ').map((q) => q.split(',').map(Number)); assert.ok([50, 59].some((x) => a[0] === x && b[0] === x) || [10, 110].some((y) => a[1] === y && b[1] === y), n); }
});

test('drape: level ground, a bridge and a rail are left as they are', () => {
  const flat = { ...G, Z: new Float32Array(31 * 31).fill(3) }, m = mesh([[50, 10, 0, 0], [58, 10, 0, 0], [50, 110, 0, 0], [58, 110, 0, 0]], [0, 1, 2, 1, 3, 2]);
  assert.equal(drive(drapeSteps(m.V, m.I, flat, liftBy([60, 60]))).I.length, 6);
  const b = lay(mesh([[50, 10, 9, 0], [58, 10, 9, 0], [50, 110, 9, 0]], [0, 1, 2]), [NaN, NaN, NaN]);
  assert.deepEqual([b.I.length, b.V[2], b.V[S + 2]], [3, 9, 9], 'a bridge');
  const r = lay(mesh([[50, 10, 0, 0], [50, 10, 0, 0], [50, 40, 0, 0]], [0, 1, 2]), [0.9, 1.15, 0.9]);
  assert.equal(r.I.length, 3);
  assert.ok(Math.abs(r.V[S + 2] - meshZ(G, 50, 10) - 1.15) < 0.05, 'a rail stands over the land');
});

for (const id of ['hershey', 'ohiontr', 'vcp', 'mtsac', 'oaklawn', 'franklin']) test(`on the land: all that is flat at ${id}`, async () => {
  const c = OPEN.find((x) => x.id === id);
  assert.ok(c);
  const L = lies(await viewOf(c, { teams: 8 }));
  assert.ok(Object.keys(L).length);
  // (a spot in forty thousand may be: a piece 20 cm across at most is left as it is on a crease of the land)
  for (const [k, r] of Object.entries(L)) assert.ok(r.n > 0 && r.under * 4e4 <= r.n && !r.over, `${k}: ${r.under} spots under the ground, ${r.over} in the air, worst at ${r.at}`);
});
