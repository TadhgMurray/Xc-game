// The bridges by the courses (tools/bridges.mjs): the real ones near the runners are drawn, each over something, down to
// the ground at its ends; and where the course itself runs over a footbridge, it has its planks and rails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lidarOf } from '../js/render/lidar.js';
import { landOf } from '../js/render/chaseGL.js';
import { clearBy, wayOf } from '../js/render/drape.js';
import { archOver, bridgeEnds, inWater, roadGeom, toBanks, waysOf } from '../js/render/chaseRoads.js';
import { railOut } from '../js/render/xcTracks.js';
import { OPEN, viewOf } from '../tools/structures.mjs';
import { faultsOf } from '../tools/bridges.mjs';

/** how high a structure's highest level face is at its middle, over 0 @param {import('../js/render/solids.js').Structure} s */
const deckOf = (s) => Math.max(...s.faces.filter((f) => f.n[2] > 0.95).flatMap((f) => f.p.filter((q) => Math.abs(q[0] - 10) < 4).map((q) => q[2])));

test('bridges: a footbridge arches over a creek the ground hardly shows, and clears a road by a truck', () => {
  const flat = () => 0, line = [0, 0, 20, 0];
  const [low] = roadGeom({ roads: [['f', 2, 2, ...line]] }, flat).bridges, [high] = roadGeom({ roads: [['f', 2, 6, ...line]] }, flat).bridges;
  assert.ok(deckOf(low) > 0.4 && deckOf(low) < 2.5, `${deckOf(low)}`);
  assert.ok(deckOf(high) > 4.5, `${deckOf(high)}`);
  for (const s of [low, high]) { assert.equal(s.ends.length, 2); for (const e of s.ends) assert.ok(Math.abs(e.p[2]) < 0.35, `an end ${e.p[2]} m up`); }
});

test("bridges: a road's bridge that the land doesn't show is plain road there, unless it is over water", () => {
  const road = { roads: [['s', 7, 2, 0, 0, 40, 0]] };
  assert.equal(roadGeom(road, () => 0).bridges.length, 0);
  assert.equal(roadGeom({ ...road, water: [[1, 4, 15, -20, 25, -20, 25, 20, 15, 20]] }, () => 0).bridges.length, 1);
  assert.equal(roadGeom(road, (x) => (x > 5 && x < 35 ? -6 : 0)).bridges.length, 1);
});

test('bridges: a course run over a footbridge has its rails there, clear of the way, and no rope', async () => {
  const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === 'hershey')), { meters: 5000 });
  assert.ok(v.decks.length >= 4);
  assert.equal(v.structs.filter((/** @type {any} */ s) => s.kind === 'path deck').length, v.decks.length);
  assert.equal(v.bridgesOf().length, v.decks.length);
});

test('bridges: where the course runs over one, the planks go on under both rails', async () => {
  let n = 0;
  for (const id of ['hershey', 'killens', 'harlow', 'sunkenmeadow']) {
    const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { meters: 5000 }), P = v.planks();
    v.decks.forEach((/** @type {{ at: number, len: number }} */ { at, len }, /** @type {number} */ i) => {
      for (let s = at - len / 2 + 1; s < at + len / 2 - 1; s += 0.7) for (const sd of [-1, 1]) {
        const o = railOut(v, s, sd) + 0.12, [x, y] = v.side(v.at(s), sd * o);
        n++;
        assert.ok(o > v.hw(s) && inWater([[1, P[i].length / 2, ...P[i]]], x, y), `${id}: bare ground by the rail at ${s.toFixed(1)}`);
      }
    });
  }
  assert.ok(n > 100, `${n}`);
});

test('bridges: few real ones within 100 m of a course are missing, and none goes nowhere', async () => {
  /** @type {string[]} */ const miss = [], ghost = [];
  for (const id of ['hershey', 'killens', 'genesee', 'ridges', 'mcalpine', 'yankton', 'woodward', 'penrose', 'wakemed', 'oakville']) {
    const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { teams: 8 });
    for (const f of faultsOf(v)) if (f.off < 100) (f.what === 'missing' ? miss : f.what === 'ghost' || f.what === 'end' ? ghost : []).push(`${id} ${f.kind} ${f.x}, ${f.y}`);
  }
  assert.deepEqual([miss, ghost], [[], []]);
});

test("bridges: no tuft on a bridge's planks, in the water or on its bank", async () => {
  let n = 0;
  for (const id of ['hershey', 'killens', 'harlow']) {
    const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { meters: 5000 }), tr = v.sc.track;
    for (const { at, len } of v.decks) for (let m = Math.floor(at - len / 2) - 3; m < at + len / 2 + 3; m++) {
      const T = v.scn.tuftRow(m, tr.terr[tr.idx(m)]);
      for (let k = 0; k < T.n; k++) {
        const o = k * 15, s = m + T.V[o + 9], on = Math.abs(T.V[o + 12]) < v.hw(s);
        n++;
        assert.ok(!v.wetAt(T.V[o + 2], T.V[o + 3], 0.7), `${id}: in the water at ${s.toFixed(1)}`);
        assert.ok(!on || Math.abs(s - at) > len / 2, `${id}: on the planks at ${s.toFixed(1)}`);
      }
    }
  }
  assert.ok(n > 50, `${n}`);
});

test('bridges: one that comes out onto the course stands, and stops at its edge', async () => {
  for (const [id, x, y] of /** @type {const} */ ([['oakville', 477, -442], ['ridges', 474, -679], ['mcalpine', 417, -51]])) {
    const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { meters: 5000 }), clear = v.clearOf();
    const f = v.roads.filter((/** @type {any[]} */ r) => r[0] === 'f' && r.some((q, k) => k > 2 && k % 2 && Math.hypot(q - x, r[k + 1] - y) < 3));
    assert.equal(f.length, 1, `${id}: it stands`);
    for (let k = 3; k < f[0].length; k += 2) assert.ok(clear(f[0][k], f[0][k + 1], f[0][1] / 2), `${id}: off the course at ${f[0][k]}, ${f[0][k + 1]}`);
  }
});

test('water: no tree and no bush stands in it', async () => {
  for (const id of ['oakville', 'killens', 'mcalpine']) {
    const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { meters: 5000 });
    let n = 0;
    for (const c of v.aTrees.values()) for (const t of c) { n++; assert.ok(!v.wetAt(t.x, t.y, 0), `${id}: ${t.x}, ${t.y}`); }
    assert.ok(n > 1000);
  }
});

test("bridges: Van Cortlandt's old railway bridge goes over the course, well above the runners", async () => {
  const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === 'vcp')), { meters: 5000 });
  const [f] = v.roads.filter((/** @type {any[]} */ r) => r[0] === 'f' && Math.hypot(r[3] - 767, r[4] + 866.5) < 5), n = f.length;
  let near = 1e9, p0 = 0;
  for (let p = 0; p < v.lap; p++) { const d = Math.hypot(v.X[p] - 768, v.Y[p] + 851.5); if (d < near) { near = d; p0 = p; } }
  assert.ok(near < 5);
  assert.ok(Math.min(v.landZ(f[3], f[4]), v.landZ(f[n - 2], f[n - 1])) - v.landZ(v.X[p0], v.Y[p0]) > 3.5);
});

test("bridges: Van Cortlandt's footbridge over the parkway meets both banks, the road in its cutting below", async () => {
  const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === 'vcp')), { meters: 8000 });
  const s = v.structs.concat(roadGeom({ roads: v.roads }, v.landZ.bind(v)).bridges).find((/** @type {any} */ q) => q.ends?.length === 2 && q.ends.some((/** @type {any} */ e) => Math.hypot(e.p[0] - 957.2, e.p[1] + 841.6) < 4));
  assert.ok(s, 'it stands');
  const road = v.landZ(954.4, -828.5);
  for (const { p } of s.ends) { assert.ok(Math.abs(p[2] - v.landZ(p[0], p[1])) < 0.35, 'an end on its bank'); assert.ok(p[2] - road > 3.5, `${(p[2] - road).toFixed(1)} m over the road`); }
});

test('ground: dug and raised for a structure once, however many races are made over it', async () => {
  for (const [id, x, y] of /** @type {[string, number, number][]} */ ([['vcp', 954.4, -828.5], ['mtsac', 360.7, -382.6]])) {
    const make = () => viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { meters: 5000 }), a = await make(), was = a.landZ(x, y);
    assert.equal((await make()).landZ(x, y), was, id);
    assert.equal(a.landZ(x, y), was, `${id}: the first one's, still`);
  }
});

test('a road bridge the map ends at the foot of its bank goes on to the top of it, but not onto the course', () => {
  // (a cutting 40 m wide with its floor from 10 to 30, its banks up to 5 m; the map's bridge from 6 to 34, halfway up them)
  const hz = (/** @type {number} */ x) => 5 * Math.min(1, Math.max(0, Math.abs(x - 20) - 10) / 10), osm = { roads: [['s', 7, 2, 6, 0, 34, 0], ['s', 7, 0, 34, 0, 90, 0]] };
  const far = () => true, [r, on] = toBanks(osm, hz, far).roads;
  assert.ok(r[3] < 1 && r[r.length - 2] > 39, `from ${r[3]} to ${r[r.length - 2]}`);
  assert.ok(Math.abs(on[3] - r[r.length - 2]) < 0.01 && on[5] === 90, 'the road begins where the bridge ends');
  assert.equal(toBanks(osm, hz, (x) => x > 6).roads[0][3], 6);
  assert.equal(toBanks(osm, () => 0, far).roads[0], osm.roads[0]); // (level ground: as the map has it)
});

test('a bridge the land leaves too low for what goes under it rises in its middle, no steeper than a street', () => {
  const hz = (/** @type {number} */ x) => (x > 5 && x < 115 ? -3.5 : 0), osm = { roads: [['s', 7, 2, 0, 0, 120, 0], ['p', 7, 0, 60, -50, 60, 50]] }, W = waysOf(osm), [e] = bridgeEnds(W, hz);
  assert.ok(e);
  assert.ok(Math.abs(archOver(W, 0, e, hz) - 1) < 0.01);
  assert.ok(archOver(W, 0, e, (x) => 3 * hz(x)) === 0); // (high enough)
  assert.ok(archOver(W, 0, e, () => 0) <= 2); // (by one in fifteen at most)
  assert.equal(archOver(W.slice(0, 1), 0, e, () => 0), 0); // (over nothing)
});

test("a road bridge's piers stand beside what goes under it, not on it, and a ramp's bridge meets the deck it joins", () => {
  // (a road 100 m long over a cutting, a wide road under its middle, where its piers would stand, and a ramp up from the side onto its deck)
  const hz = (/** @type {number} */ x) => (x > 3 && x < 97 ? -7 : 0), under = ['p', 18, 0, 50, -60, 50, 60], osm = { roads: [['m', 11, 3, 0, 0, 100, 0], under, ['p', 12, 0, 28, -60, 28, 60], ['l', 5.5, 3, 0, -9, 60, -4]] };
  const { bridges } = roadGeom(osm, hz), piers = bridges.flatMap((b) => b.posts ?? []).filter((p) => !p.end);
  assert.ok(piers.length >= 3, `${piers.length} piers`);
  for (const { c } of piers) for (const [x] of c) assert.ok(Math.abs(x - 50) > 9 && Math.abs(x - 28) > 6, `one at ${x.toFixed(1)}`);
  const e = bridgeEnds(waysOf(osm), hz)[3];
  assert.ok(e && !e.land[1] && Math.abs(e.z[1]) < 0.1, 'its end is up at the deck');
});

for (const id of ['vcp', 'bethpage', 'johnhunt']) test(`${id}: no pier or end wall of a road bridge stands on a road that goes under it`, async () => {
  const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { teams: 2 }), hz = landOf(v), osm = toBanks(/** @type {any} */ (lidarOf(id)?.osm), hz, clearBy(wayOf(v))), low = waysOf(osm).filter((w) => !w.on && 'mlpsrail'.includes(w.kind));
  let n = 0;
  for (const b of roadGeom(osm, hz).bridges) for (const { c, end, up } of b.posts ?? []) {
    if (up < 0.5) continue; // (in the bank)
    n++;
    for (const w of low) {
      if (end && b.ends.some(({ p }) => [w.xy.slice(0, 2), w.xy.slice(-2)].some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 2.6))) continue; // (its own road)
      for (let k = 0; k + 3 < w.xy.length; k += 2) for (const [x, y] of c) {
        const [ax, ay] = [w.xy[k], w.xy[k + 1]], dx = w.xy[k + 2] - ax, dy = w.xy[k + 3] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        assert.ok(Math.hypot(ax + dx * t - x, ay + dy * t - y) > w.w / 2, `${end ? 'an end wall' : 'a pier'} at ${x.toFixed()}, ${y.toFixed()} on ${w.kind} ${w.w}`);
      }
    }
  }
  assert.ok(n > 3, `${n} stand clear of the ground`);
});

test('the path on from a footbridge and a creek bed show: only their edges are worn away', () => {
  for (const kind of ['t', 'b']) {
    const { V } = roadGeom({ roads: [[kind, 2.4, 4, 0, 0, 40, 0]] }, () => 0).road;
    let mid = 0; for (let k = 0; k < V.length; k += 13) if (Math.abs(V[k + 1]) < 0.01) mid = Math.max(mid, V[k + 12]);
    assert.ok(mid > 1.8, `${kind}: ${mid}`); // (one and how far in from its edge: chaseGL.js uWorn, all gone at one)
  }
});
