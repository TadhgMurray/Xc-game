// Open water round a course (js/data/osm water, tools/lidar/osmfeat.py --water): its sheet covers exactly what its shore
// goes round, lies level on still water, and keeps clear of the course.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { waterGeom, inWater, wetNear } from '../js/render/chaseRoads.js';
import { PACK, UNPACK } from '../js/render/buildJobs.js';
import { buildPlan } from '../js/sim/plan.js';
import { Track } from '../js/sim/track.js';
import { START_WATER } from '../js/data/startWater.js';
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

test('water: a pond with an island is covered but for the island', () => {
  const w = [2, 4, 0, 0, 60, 0, 60, 40, 0, 40, 4, 20, 10, 20, 20, 30, 20, 30, 10];
  const { water, glint } = waterGeom([w], () => 3);
  // (the bank is a strip 0.7 m wide round both shores, on top)
  const a = sheet(water), bank = 0.7 * (200 + 40);
  assert.ok(Math.abs(a - bank - 2300) < 70, `area ${a - bank}`);
  assert.ok(glint.I.length > 0);
  for (let i = 2; i < water.V.length; i += 13) assert.ok(Math.abs(water.V[i] - 3) < 0.2);
});

test('water: a lake whose bed the course beside it lifts is over it all the way to the shore', () => {
  // (a course 10 m west of the shore, half a meter above the lake: the ground eases down over 30 m)
  const hz = (/** @type {number} */ x) => 3 + 0.45 * Math.exp(-Math.max(0, x) / 12);
  const { water: { V, I } } = waterGeom([[1, 4, 0, 0, 160, 0, 160, 90, 0, 90]], hz);
  for (let k = 0; k < I.length; k += 3) for (const [a, b, c] of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) {
    const at = (/** @type {number} */ o) => a * V[13 * I[k] + o] + b * V[13 * I[k + 1] + o] + c * V[13 * I[k + 2] + o];
    assert.ok(at(2) > hz(at(0)), `under the ground at ${at(0).toFixed(0)}, ${at(1).toFixed(0)}`);
  }
});

/** @type {{ id: string, W: number[][], F: any[][] }[]} */ const wet = [];
for (const f of readdirSync(new URL('../js/data/osm/', import.meta.url))) {
  const { OSM: OSM } = await import(`../js/data/osm/${f}`);
  if (OSM.water) wet.push({ id: f.slice(0, -3), W: /** @type {number[][]} */ (OSM.water), F: OSM.roads.filter((/** @type {any[]} */ r) => r[0] === 'f') });
}
test('water: some courses have it', () => assert.ok(wet.length >= 2));
/** whether the course at (x, y), h to its edge, is on a footbridge: the water goes on under it (structures.js clearRoads) @param {any[][]} F @param {number} x @param {number} y @param {number} h
 * @param {number} [past] or this far past its end */
const onBridge = (F, x, y, h, past = 0) => F.some((r) => {
  for (let k = 3; k + 3 < r.length; k += 2) {
    const dx = r[k + 2] - r[k], dy = r[k + 3] - r[k + 1], l = Math.hypot(dx, dy), t = ((x - r[k]) * dx + (y - r[k + 1]) * dy) / l;
    if (t > -past - 1 && t < l + past + 1 && Math.abs((x - r[k]) * dy - (y - r[k + 1]) * dx) / l < h + 5.5 + past / 2) return true;
  }
  return false;
});
for (const { id, W: W0, F } of wet) test(`water: ${id} runs clear of it, as wide as its biggest start`, () => {
  const lap = /** @type {any} */ (courseById(id));
  for (const D of new Set([lap.lap ?? 5000, ...['hsB', 'colM', 'colW'].map((d) => raceDistance(lap, /** @type {any} */ (d)))])) {
    const c = routed(lap, D), p = buildPlan(c, new Track(c, D, { startWidth: startOf(220) })); // (the way each race really goes)
    const W = START_WATER[id]?.[Math.round(D)] ?? W0, over = Array.from(p.X, (x, j) => p.hwL[j] <= 5 && onBridge(F, x, p.Y[j], p.hwL[j]));
    // (just off a bridge's end the water under it is near: only not on the way itself)
    const by = Array.from(p.X, (x, j) => p.hwL[j] <= 5 && onBridge(F, x, p.Y[j], p.hwL[j], 8));
    for (const w of W) for (let r = 0, i = 1; r < w[0]; r++) {
      const n = w[i];
      for (let k = 0; k < n; k++) {
        const x = w[i + 1 + 2 * k], y = w[i + 2 + 2 * k];
        for (let j = 0; j < p.X.length; j++) {
          if (by[j]) continue;
          const d = Math.hypot(p.X[j] - x, p.Y[j] - y), h = p.hwL[j];
          if (d < Math.max(4.5, h + 0.6)) assert.fail(`${D} m: the shore ${d.toFixed(1)} m from the course's middle at ${j}, ${h.toFixed(1)} m to its edge`);
        }
      }
      i += 1 + 2 * n;
    }
    for (let j = 1; j + 1 < p.X.length; j++) if (by[j] && !over[j]) {
      const dx = p.X[j + 1] - p.X[j - 1], dy = p.Y[j + 1] - p.Y[j - 1], l = Math.hypot(dx, dy) || 1;
      for (const o of [-p.hwL[j], 0, p.hwL[j]]) assert.ok(!inWater(W, p.X[j] - (dy / l) * o, p.Y[j] + (dx / l) * o), `${D} m: the course is in the water off a bridge's end at ${j}`);
    }
    for (let j = 0; j < p.X.length; j += 5) assert.ok(over[j] || !inWater(W, p.X[j], p.Y[j]), `the course is in the water at ${j}`);
  }
});

test('water: none on the planks of a bridge over it, all of it either side', () => {
  const river = [1, 4, -40, -5, 40, -5, 40, 5, -40, 5], deck = [-2, -9, 2, -9, 2, 9, -2, 9];
  const { water: { V, I } } = waterGeom([river], () => 0, [deck]);
  const a = sheet({ V, I }), bank = 0.7 * (2 * 76 + 20);
  assert.ok(Math.abs(a - bank - 760) < 15, `area ${a - bank}`);
  for (let k = 0; k < I.length; k += 3) { const x = (V[13 * I[k]] + V[13 * I[k + 1]] + V[13 * I[k + 2]]) / 3; assert.ok(Math.abs(x) > 1.6, `over the planks at ${x}`); }
});

test('water: a river running downhill is one sheet, with no slit between its rows', () => {
  const w = [1, 9, 0, 0, 90, 5, 170, -8, 172, 9, 120, 14, 118, 60, 104, 61, 100, 21, 3, 17], hz = (/** @type {number} */ x, /** @type {number} */ y) => 0.03 * x + 1.5 * Math.sin(x / 9) * Math.cos(y / 7);
  const { water: { V, I } } = waterGeom([w], hz), deep = I.length - 9 * 6; // (its bank's nine lengths last)
  /** @type {Map<string, number>} */ const E = new Map(), at = (/** @type {number} */ i) => `${V[13 * i].toFixed(2)},${V[13 * i + 1].toFixed(2)}`;
  for (let k = 0; k < deep; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = at(I[k + a]), q = at(I[k + b]); if (p !== q) { const e = p < q ? `${p}|${q}` : `${q}|${p}`; E.set(e, (E.get(e) ?? 0) + 1); } }
  // an edge of one triangle only is on the shore
  for (const [e, n] of E) if (n === 1) {
    const [x, y, u, v] = e.split(/[,|]/).map(Number), mx = (x + u) / 2, my = (y + v) / 2;
    assert.ok(inWater([w], mx, my, 0.05) && ![0, 1, 2, 3].every((k) => inWater([w], mx + 0.1 * Math.cos(k * 1.571), my + 0.1 * Math.sin(k * 1.571))), `a slit at ${e}`);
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
    const h = PACK.houses([o.blds, 7]);
    assert.deepEqual(UNPACK.houses(structuredClone(h.args, { transfer: h.move })), [o.blds, 7]);
  }
});

test('water: asked by its own square of the map (wetNear), a spot is as wet as asked of all of it', async () => {
  let n = 0, wet = 0;
  for (const id of ['hershey', 'sunkenmeadow', 'killens', 'mcalpine']) {
    const { OSM: OSM } = await import(`../js/data/osm/${id}.js`), W = OSM.water;
    let k = 1; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (const w of W) for (let i = 2; i < 2 + 2 * w[1]; i += 2) for (let r = 0; r < 4; r++) {
      const x = w[i] + (rnd() - 0.5) * 24, y = w[i + 1] + (rnd() - 0.5) * 24, m = [0, 0.4, 0.8, 1, 3][n++ % 5], a = inWater(W, x, y, m);
      assert.equal(wetNear(W, x, y, m), a, `${id} (${x}, ${y}) within ${m}`); if (a) wet++;
    }
  }
  assert.ok(wet > 1000 && n - wet > 1000, `${wet} of ${n}`);
});
