// Open water round a course (js/data/osm water, tools/lidar/osmfeat.py --water): its sheet covers exactly what its shore
// goes round, lies level on still water, and keeps clear of the course.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { waterGeom } from '../js/render/chaseRoads.js';
import { PACK, UNPACK } from '../js/render/buildJobs.js';
import { buildPlan } from '../js/sim/plan.js';
import { Track } from '../js/sim/track.js';
import { courseById } from '../js/data/courses.js';

/** the area of a sheet's triangles @param {{ V: Float32Array, I: Uint32Array }} g @param {number} n its first n indices */
const sheet = (g, n = g.I.length) => {
  let a = 0;
  for (let k = 0; k < n; k += 3) {
    const [p, q, r] = [g.I[k], g.I[k + 1], g.I[k + 2]].map((i) => [g.V[13 * i], g.V[13 * i + 1]]);
    a += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2;
  }
  return a;
};

test('water: a pond with an island is covered but for the island', () => {
  const w = [2, 4, 0, 0, 60, 0, 60, 40, 0, 40, 4, 20, 10, 20, 20, 30, 20, 30, 10];
  const { water, glint } = waterGeom([w], () => 3);
  // (the bank is a strip 0.7 m wide round both shores, on top)
  const a = sheet(water), bank = 0.7 * (200 + 40);
  assert.ok(Math.abs(a - bank - 2300) < 70, `area ${a - bank}`);
  assert.ok(glint.I.length > 0);
  for (let i = 2; i < water.V.length; i += 13) assert.ok(Math.abs(water.V[i] - 3) < 0.1);
});

/** @type {{ id: string, W: number[][] }[]} */ const wet = [];
for (const f of readdirSync(new URL('../js/data/osm/', import.meta.url))) {
  const { OSM } = await import(`../js/data/osm/${f}`);
  if (OSM.water) wet.push({ id: f.slice(0, -3), W: /** @type {number[][]} */ (OSM.water) });
}
test('water: some courses have it', () => assert.ok(wet.length >= 2));
for (const { id, W } of wet) test(`water: ${id} runs clear of it`, () => {
  const c = /** @type {any} */ (courseById(id)), p = buildPlan(c, new Track(c, c.lap ?? 5000, { startWidth: 50 }));
  for (const w of W) for (let r = 0, i = 1; r < w[0]; r++) {
    const n = w[i];
    for (let k = 0; k < n; k++) {
      const x = w[i + 1 + 2 * k], y = w[i + 2 + 2 * k];
      let d = Infinity;
      for (let j = 0; j < p.X.length; j++) d = Math.min(d, (p.X[j] - x) ** 2 + (p.Y[j] - y) ** 2);
      assert.ok(Math.sqrt(d) > 4.5, `the shore ${Math.sqrt(d).toFixed(1)} m from the course's middle`);
    }
    i += 1 + 2 * n;
  }
});

test('water: what the build worker is sent keeps every part of a map: roads, buildings, rails and water', () => {
  const osm = { roads: [['road', 6, 0, 0, 50, 0], ['path', 2, 0, 9, 50, 9]], blds: [[8, 0, 0, 10, 0, 10, 10]], rails: [[1, 2, 3, 4]], water: [[1, 4, 0, 0, 60, 0, 60, 40, 0, 40]] };
  for (const o of [osm, { roads: osm.roads, blds: osm.blds }]) {
    const p = PACK.osmGeom([o, 7]), got = UNPACK.osmGeom(structuredClone(p.args, { transfer: p.move }));
    assert.deepEqual(got, [o, 7]);
  }
});
