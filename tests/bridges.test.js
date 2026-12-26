// The bridges by the courses (tools/bridges.mjs): the real ones near the runners are drawn, each over something, down to
// the ground at its ends; and where the course itself runs over a footbridge, it has its planks and rails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { roadGeom } from '../js/render/chaseRoads.js';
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
