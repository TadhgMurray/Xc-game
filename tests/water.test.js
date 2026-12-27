// Open water round a course (js/data/osm water, tools/lidar/osmfeat.py --water): its sheet covers exactly what its shore
// goes round, lies level on still water, and keeps clear of the course.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { inWater } from '../js/render/chaseRoads.js';
import { waterGeom, lakeBeds, lakeLevels } from '../js/render/lakes.js';
import { meshZ } from '../js/render/ground.js';
import { PACK, UNPACK } from '../js/render/buildJobs.js';
import { buildPlan } from '../js/sim/plan.js';
import { Track } from '../js/sim/track.js';
import { routed } from '../js/sim/route.js';
import { startOf } from '../js/sim/startWidth.js';
import { courseById, raceDistance } from '../js/data/courses.js';

/** the area of a sheet's triangles @param {{ V: Float32Array, I: Uint32Array }} g @param {number} n its first n indices */
const sheet = (g, n = g.I.length) => {
  let a = 0;
  for (let k = 0; k < n; k += 3) {
    const [p, q, r] = [g.I[k], g.I[k + 1], g.I[k + 2]].map((i) => [g.V[13 * i], g.V[13 * i + 1]]);
    a += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2;
  }
  return a;
};

/** whether a sheet covers (x, y) @param {{ V: Float32Array, I: Uint32Array }} g @param {number} x @param {number} y */
const covers = (g, x, y) => {
  for (let k = 0; k < g.I.length; k += 3) {
    const s = [0, 1, 2].map((e) => { const a = 13 * g.I[k + e], b = 13 * g.I[k + ((e + 1) % 3)]; return (g.V[b] - g.V[a]) * (y - g.V[a + 1]) - (g.V[b + 1] - g.V[a + 1]) * (x - g.V[a]); });
    if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) return true;
  }
  return false;
};

/** a ground of 4 m cells round a water, this high @param {(x: number, y: number) => number} z */
const land = (z) => {
  const G = { x0: -40, y0: -40, C: 4, nx: 60, ny: 45, Z: new Float32Array(61 * 46) };
  for (let j = 0; j <= G.ny; j++) for (let i = 0; i <= G.nx; i++) G.Z[j * 61 + i] = z(G.x0 + 4 * i, G.y0 + 4 * j);
  return /** @type {import('../js/render/ground.js').Ground} */ (/** @type {unknown} */ (G));
};

test('water: a pond with an island is covered but for the island, and lies level', () => {
  const w = [2, 4, 0, 0, 60, 0, 60, 40, 0, 40, 4, 20, 10, 20, 20, 30, 20, 30, 10];
  const levels = lakeLevels([w], () => 3), g = waterGeom([w], () => 3, levels);
  // (its pieces lap over each other, so what they cover is asked, not their area; and the bank is a strip 0.6 m wide round both shores)
  for (let x = -5.1; x < 66; x += 0.9) for (let y = -5.1; y < 46; y += 0.9) {
    if (inWater([w], x, y) && !covers(g, x, y)) assert.fail(`no water at ${x.toFixed(1)}, ${y.toFixed(1)}`);
    if (!inWater([w], x, y, 0.45) && covers(g, x, y)) assert.fail(`water on the land at ${x.toFixed(1)}, ${y.toFixed(1)}`);
  }
  assert.ok(Math.abs(sheet(g.bank) - 0.6 * (200 + 40)) < 25, `the bank's area ${sheet(g.bank)}`);
  for (let i = 0; i < g.V.length; i += 13) assert.equal(g.V[i + 2], Math.fround(/** @type {number} */ (levels[0])));
});

test('water: a lake whose bed the course beside it lifts is over it all the way to the shore, and under its banks', () => {
  // (a course 10 m west of the shore, half a meter above the lake: the ground eases down over 30 m)
  const W = [[1, 4, 0, 0, 161, 3, 158, 90, 2, 87]], was = land((x) => 3 + 0.45 * Math.exp(-Math.max(0, x) / 12)), kept = was.Z.slice();
  const { G, levels } = lakeBeds(was, W), L = /** @type {number} */ (levels[0]);
  assert.deepEqual(was.Z, kept, 'the ground given is left as it is');
  for (let x = -12; x < 175; x += 1.3) for (let y = -12; y < 102; y += 1.3) {
    if ([[-2.5, 0], [2.5, 0], [0, -2.5], [0, 2.5]].every(([a, b]) => inWater(W, x + a, y + b))) assert.ok(meshZ(G, x, y) < L, `under the ground at ${x.toFixed(0)}, ${y.toFixed(0)}`);
    if (!inWater(W, x, y, 1.5)) assert.ok(meshZ(G, x, y) > L, `over its bank at ${x.toFixed(0)}, ${y.toFixed(0)}`);
  }
});
test('water: a river runs down with the land, which is left as it is', () => {
  const W = [[1, 4, 0, 0, 160, 0, 160, 20, 0, 20]], G = land((x) => 9 - x * 0.03), b = lakeBeds(G, W);
  assert.equal(b.G, G); assert.equal(b.levels[0], null);
  const { V } = waterGeom(W, (x, y) => meshZ(G, x, y), b.levels);
  for (let i = 0; i < V.length; i += 13) assert.ok(Math.abs(V[i + 2] - meshZ(G, V[i], V[i + 1]) - 0.15) < 0.15);
});

/** @type {{ id: string, W: number[][] }[]} */ const wet = [];
for (const f of readdirSync(new URL('../js/data/osm/', import.meta.url))) {
  const { OSM } = await import(`../js/data/osm/${f}`);
  if (OSM.water) wet.push({ id: f.slice(0, -3), W: /** @type {number[][]} */ (OSM.water) });
}
test('water: some courses have it', () => assert.ok(wet.length >= 2));
for (const { id, W } of wet) test(`water: ${id} runs clear of it, as wide as its biggest start`, () => {
  const lap = /** @type {any} */ (courseById(id));
  for (const D of new Set([lap.lap ?? 5000, ...['hsB', 'colM', 'colW'].map((d) => raceDistance(lap, /** @type {any} */ (d)))])) {
    const c = routed(lap, D), p = buildPlan(c, new Track(c, D, { startWidth: startOf(220) })); // (the way each race really goes)
    for (const w of W) for (let r = 0, i = 1; r < w[0]; r++) {
      const n = w[i];
      for (let k = 0; k < n; k++) {
        const x = w[i + 1 + 2 * k], y = w[i + 2 + 2 * k];
        for (let j = 0; j < p.X.length; j++) {
          const d = Math.hypot(p.X[j] - x, p.Y[j] - y), h = p.hwL[j];
          if (d < Math.max(4.5, h + 0.6)) assert.fail(`${D} m: the shore ${d.toFixed(1)} m from the course's middle at ${j}, ${h.toFixed(1)} m to its edge`);
        }
      }
      i += 1 + 2 * n;
    }
    for (let j = 0; j < p.X.length; j += 5) assert.ok(!inWater(W, p.X[j], p.Y[j]), `the course is in the water at ${j}`);
  }
});

test('water: who may stand where', () => {
  const w = [[2, 4, 0, 0, 60, 0, 60, 40, 0, 40, 4, 20, 10, 20, 20, 30, 20, 30, 10]];
  assert.ok(inWater(w, 5, 5));
  assert.ok(!inWater(w, 25, 15, 1), 'the island is dry');
  assert.ok(!inWater(w, -2, 5, 1) && inWater(w, -2, 5, 3), 'the shore, near and nearer');
});

test('water: what the build worker is sent keeps every part of a map: roads, buildings, rails and water', () => {
  const osm = { roads: [['road', 6, 0, 0, 50, 0], ['path', 2, 0, 9, 50, 9]], blds: [[8, 0, 0, 10, 0, 10, 10]], rails: [[1, 2, 3, 4]], water: [[1, 4, 0, 0, 60, 0, 60, 40, 0, 40]] };
  for (const o of [osm, { roads: osm.roads, blds: osm.blds }]) {
    const p = PACK.osmGeom([o, 7]), got = UNPACK.osmGeom(structuredClone(p.args, { transfer: p.move }));
    assert.deepEqual(got, [o, 7]);
  }
});
