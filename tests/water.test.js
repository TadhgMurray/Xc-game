// Open water round a course (js/data/osm water, tools/lidar/osmfeat.py --water): its sheet covers exactly what its shore
// goes round, lies level on still water, and keeps clear of the course.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { inWater, wetNear } from '../js/render/chaseRoads.js';
import { waterGeom, lakeBeds, lakeLevels } from '../js/render/lakes.js';
import { meshZ } from '../js/render/ground.js';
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
  // (its pieces lap over each other, so what they cover is asked, not their area)
  for (let x = -5.1; x < 66; x += 0.9) for (let y = -5.1; y < 46; y += 0.9) {
    if (inWater([w], x, y) && !covers(g, x, y)) assert.fail(`no water at ${x.toFixed(1)}, ${y.toFixed(1)}`);
    if (!inWater([w], x, y, 0.45) && covers(g, x, y)) assert.fail(`water on the land at ${x.toFixed(1)}, ${y.toFixed(1)}`);
  }
  assert.equal(g.bank.I.length, 0, 'a level lake has no line of earth round it');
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
test('water: the course beside a lake stays where it is: the lake lies under it, or follows the land where that is too deep', () => {
  // (a course 3 m wide each way along the west shore, 4.5 m from the water, this much lower than the land the lake is in)
  const W = [[1, 4, 0, 0, 160, 0, 160, 90, 0, 90]], n = 90, way = { X: new Float64Array(n).fill(-4.5), Y: Float64Array.from({ length: n }, (_, k) => k), hw: new Float64Array(n).fill(3) };
  for (const [dip, flat] of [[0, true], [0.3, true], [0.5, true], [0.9, false]]) {
    const was = land((x) => 3 - (x < 4 ? +dip : 0)), { G, levels } = lakeBeds(was, W, way), L = levels[0];
    assert.equal(typeof L === 'number', flat, `a dip of ${dip} m`);
    for (let y = 1; y < 89; y++) for (const x of [-7.5, -4.5, -4]) {
      assert.ok(Math.abs(meshZ(G, x, y) - meshZ(was, x, y)) < 1e-6, `the course moved by ${meshZ(G, x, y) - meshZ(was, x, y)} m at ${x}, ${y}`);
      if (typeof L === 'number') assert.ok(meshZ(G, x, y) > L + 0.1, 'the course is over the lake');
    }
  }
});
test('water: one the course runs over on a bridge leaves the land by the course as it is', () => {
  const W = [[1, 4, 0, 0, 160, 0, 160, 90, 0, 90]], G = land(() => 3), way = { X: Float64Array.of(60, 61, 62), Y: Float64Array.of(40, 40, 40), hw: Float64Array.of(3, 3, 3) }, b = lakeBeds(G, W, way);
  assert.ok(typeof b.levels[0] === 'object' && b.levels[0]?.keep.size);
  for (let x = 57; x <= 65; x++) for (let y = 37; y <= 43; y++) assert.equal(meshZ(b.G, x, y), 3, `${x}, ${y}`);
  const { V } = waterGeom(W, (x, y) => meshZ(b.G, x, y), b.levels); // (and the water over it there)
  for (let i = 0; i < V.length; i += 13) assert.ok(V[i + 2] > meshZ(b.G, V[i], V[i + 1]) - 0.35, `${V[i]}, ${V[i + 1]}: ${V[i + 2]}`);
});
test('water: a river runs down with the land and is level from bank to bank, its bed under it', () => {
  // (a valley, 1.5 m up from its middle at the shores)
  const W = [[1, 4, 0, 0, 160, 0, 160, 20, 0, 20]], G = land((x, y) => 9 - x * 0.03 + Math.abs(y - 10) * 0.15), b = lakeBeds(G, W), { V } = waterGeom(W, (x, y) => meshZ(b.G, x, y), b.levels);
  /** @type {Map<number, number[]>} */ const at = new Map();
  for (let i = 0; i < V.length; i += 13) { const L = at.get(Math.round(V[i])) ?? []; at.set(Math.round(V[i]), L); L.push(V[i + 2]); }
  for (const [x, Z] of at) if (x > 5 && x < 155) {
    assert.ok(Math.max(...Z) - Math.min(...Z) < 0.12, `level across at ${x}: ${Math.min(...Z)} to ${Math.max(...Z)}`); // (it hung 1.5 m lower in its middle)
    assert.ok(Math.abs(Z[0] - (9 - x * 0.03)) < 0.7, `down with the land at ${x}: ${Z[0]}`);
  }
  for (let x = 10; x < 150; x += 3) for (let y = 5; y <= 15; y++) assert.ok(meshZ(b.G, x, y) < 9 - x * 0.03 + 0.1, `under water at ${x}, ${y}`);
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
  for (const levels of [[null], [0.15]]) { // (one that runs down with the land, and a level one)
    const { V, I, bank } = waterGeom([river], () => 0, levels, [deck]), a = sheet({ V, I }) - (levels[0] === null ? 0 : (0.1 + 0.2) * 172);
    assert.ok(Math.abs(a - 760) < 15, `area ${a}`);
    if (levels[0] === null) assert.ok(Math.abs(sheet(bank) - 0.6 * (2 * 76 + 20)) < 8, `its bank ${sheet(bank)}`);
  for (let k = 0; k < I.length; k += 3) { const x = (V[13 * I[k]] + V[13 * I[k + 1]] + V[13 * I[k + 2]]) / 3; assert.ok(Math.abs(x) > 1.6, `over the planks at ${x}`); }
  }
});

test('water: a river running downhill is one sheet, with no slit between its rows', () => {
  const w = [1, 9, 0, 0, 90, 5, 170, -8, 172, 9, 120, 14, 118, 60, 104, 61, 100, 21, 3, 17], hz = (/** @type {number} */ x, /** @type {number} */ y) => 0.03 * x + 1.5 * Math.sin(x / 9) * Math.cos(y / 7);
  const { V, I } = waterGeom([w], hz, [null]), deep = I.length;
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
