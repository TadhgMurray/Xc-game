// The woods in the side view: where the trees measured beside the course close over the land, and what grows under them, always clear of the
// course and of where people stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OPEN, viewOf } from '../tools/structures.mjs';
import { canopyDepth, roofDepth, roofSolid } from '../js/render/sideScenery.js';
import { sideWoods } from '../js/render/sideWoods.js';
import { treePlan } from '../js/render/pixelArt.js';

test('side view: woods stand where the course says and where they were measured, and nowhere else', async () => {
  const share = (/** @type {{ at: Uint8Array }} */ W) => W.at.reduce((a, b) => a + b, 0) / W.at.length;
  /** @type {Record<string, number>} */ const got = {};
  for (const c of OPEN) {
    if (!['wingate', 'bartlett', 'polegreen', 'laeken', 'hopkinton', 'bowdoin'].includes(c.id)) continue;
    const v = await viewOf(c, { teams: 2 }), tr = v.sc.track, W = sideWoods(v.sc);
    got[c.id] = share(W);
    assert.equal(W.at.length, tr.D + 1);
    for (let m = 0; m <= tr.D; m++) if (tr.terr[m] === 'woods') assert.equal(W.at[m], 1, `${c.id} ${m} m: its own woods stay`);
    let last = -1;
    for (const [a, b] of W.runs) {
      assert.ok(a > last && b > a && b <= tr.D, `${c.id}: ${a} to ${b} m`);
      assert.ok(a === 0 || !W.at[a - 1], 'a run begins where the woods do');
      last = b;
    }
  }
  assert.ok(got.wingate > 0.5 && got.bartlett > 0.8 && got.bowdoin > 0.2, JSON.stringify(got));
  assert.ok(got.polegreen === 0 && got.laeken === 0, `open courses stay open ${JSON.stringify(got)}`);
});

test('side view: a clump of brush is the same each time, its plants all inside its picture', () => {
  for (const kind of ['bush', 'fern', 'brush', 'wall']) for (let i = 1; i < 30; i++) {
    const P = /** @type {any} */ (treePlan(kind, i * 91, true));
    assert.deepEqual(P, treePlan(kind, i * 91, true));
    for (const q of P.parts) {
      const half = (q.h * q.wk) / P.wk / 2;
      assert.ok(q.x - half > -1e-9 && q.x + half < 1 + 1e-9 && q.y + q.h <= 1.001, `${kind}: ${JSON.stringify(q)}`);
    }
  }
});
test('side view: a tree\'s top is left out behind a roof of leaves, never behind bare limbs', () => {
  const sc = (/** @type {string} */ trees, runs = [[0, 500]]) => /** @type {any} */ ({ pixel: true, theme: { trees }, side: { canopy: { height: 200 }, stand: { runs } }, H: 700, W: 1200, insetBottom: 0,
    insetTop: 0, ppm: 20, basePpm: 20, dpr: 1, dpm: 10, track: { D: 5000, widthAt: () => 5 }, ly: () => 500, vd: () => 5, depthScale: () => 1, sx: (/** @type {number} */ s) => s * 20 });
  for (const kind of ['autumn', 'summer', 'conifer', 'oak']) { const r = roofSolid(sc(kind), 100, 160); assert.ok(r && r.y > 0, kind); }
  for (const kind of ['bare', 'poplar']) assert.equal(roofSolid(sc(kind), 100, 160), null, kind);
  assert.equal(roofSolid(sc('autumn', [[900, 1200]]), 100, 160), null, 'nor out in the open');
});
test('side view: the brush in a winter wood is brown, as it is from behind', () => {
  const cols = (/** @type {boolean} */ winter) => new Set(/** @type {any} */ (treePlan('brush', 77, false, winter)).parts.map((/** @type {any} */ q) => q.col));
  const summer = cols(false), winter = cols(true);
  for (const c of winter) assert.ok(!summer.has(c), c);
});
test('side view: the roof of leaves holds still while the camera goes along under it', () => {
  // a rise and a dip in the ground under it, the frame's two ends going over them a few centimeters at a time
  const ly = (/** @type {number} */ s) => 330 - 60 * Math.exp(-(((s - 200) / 9) ** 2)), at = (/** @type {number} */ s0) => /** @type {any} */ ({ pixel: true, theme: { trees: 'autumn' }, side: { canopy: { height: 230 }, stand: { runs: [[0, 500]] } },
    H: 768, W: 1200, insetBottom: 0, ppm: 30, basePpm: 30, dpr: 1, track: { D: 5000, widthAt: () => 5 }, ly, vd: () => 5, depthScale: () => 1, s0 });
  let was = 0, way = 0, turns = 0, least = 999;
  for (let s0 = 140; s0 < 230; s0 += 0.07) {
    const hh = canopyDepth(at(s0), s0, s0 + 45), d = Math.sign(Math.round(hh * 1e6) - Math.round(was * 1e6));
    if (was && d) { if (way && d !== way) turns++; way = d; }
    was = hh; least = Math.min(least, hh);
  }
  assert.ok(least < 200, 'it makes room for the runners on the rise');
  assert.ok(turns <= 1, `down once and up once, not ${turns} turns`);
});
test('side view: no roof is drawn far from the woods, or where it would be a sliver', () => {
  const sc = (/** @type {number} */ y) => /** @type {any} */ ({ pixel: true, theme: { trees: 'autumn' }, side: { canopy: { height: 230 }, stand: { runs: [[100, 200]] } }, H: 768, W: 1200, insetBottom: 0, ppm: 30, basePpm: 30, dpr: 1,
    track: { D: 5000, widthAt: () => 5 }, ly: () => y, vd: () => 5, depthScale: () => 1 });
  assert.ok(roofDepth(sc(500), 120, 160) > 100);
  assert.ok(roofDepth(sc(500), 210, 250) > 100, 'sliding up out of the frame past their edge');
  assert.equal(roofDepth(sc(500), 300, 340), 0);
  assert.equal(roofDepth(sc(110), 120, 160), 0);
});
test('side view: a pine wood is of four greens, dark to light', () => {
  const g = new Set(Array.from({ length: 40 }, (_, i) => parseInt(/** @type {any} */ (treePlan('conifer', i * 53, false)).col.slice(3, 5), 16)));
  assert.equal(g.size, 4);
  assert.ok(Math.max(...g) - Math.min(...g) > 35, [...g].join());
});
