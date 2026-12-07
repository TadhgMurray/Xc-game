// Banked indoor ovals as drawn: the bank is level on the straights, rises smoothly into each
// bend with no crease, keeps the lanes evenly spaced across the slope, and is flat on
// unbanked tracks; both cameras raise the outside of the track and leave the kerb and the
// infield on the floor. Imported by sim.test.js. Only the parts that don't need a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';

const { INDOOR_TRACKS, localIndoor } = await import('../js/data/indoor.js');
const { TRACKS } = await import('../js/data/courses.js');
const { ovalOf, OUTDOOR_OVAL, bankAmount, bankLift, BANK_EASE, trackWidth } = await import('../js/data/oval.js');
const { Scene } = await import('../js/render/scene.js');
const { ChaseView } = await import('../js/render/chase.js');

const BANKED = INDOOR_TRACKS.filter((c) => ovalOf(c).bank > 0);
const outer = (g, p) => bankLift(g, p, trackWidth(g));

test('bank: every championship indoor venue is banked; local fieldhouses and outdoor tracks are flat', () => {
  assert.equal(BANKED.length, INDOOR_TRACKS.length);
  const flat = [OUTDOOR_OVAL, ...TRACKS.filter((c) => !c.indoor).map(ovalOf), ovalOf(localIndoor(INDOOR_TRACKS[0], { name: 'Fieldhouse' }))];
  for (const g of flat) for (let p = 0; p < g.lap; p += 0.5) {
    assert.equal(bankAmount(g, p), 0);
    assert.equal(bankLift(g, p, 3), 0);
  }
});

test('bank: level on the straights and at the finish line, full through the middle of each bend', () => {
  for (const c of BANKED) {
    const g = ovalOf(c), L = g.lap, full = trackWidth(g) * Math.tan((g.bank * Math.PI) / 180);
    assert.equal(bankAmount(g, 0), 0, `${c.id}: the finish line is on the flat`);
    for (let p = g.bend; p <= g.bend + g.str; p += 0.25) assert.equal(outer(g, p), 0, `${c.id}: back straight at ${p}`);
    for (let p = 2 * g.bend + g.str; p < L; p += 0.25) assert.equal(outer(g, p), 0, `${c.id}: home straight at ${p}`);
    for (const b0 of [0, g.bend + g.str]) for (let p = b0 + BANK_EASE; p <= b0 + g.bend - BANK_EASE; p += 0.25) {
      assert.ok(Math.abs(outer(g, p) - full) < 1e-9, `${c.id}: full bank at ${p}`);
    }
    // a 10-12 degree bank puts the outside lane about a metre above the kerb
    assert.ok(full > 0.9 && full < 1.4, `${c.id}: ${full.toFixed(2)} m`);
  }
});

test('bank: rises and falls smoothly, with no crease in the surface', () => {
  const h = 0.05;
  for (const c of BANKED) {
    const g = ovalOf(c), L = g.lap, n = Math.round(L / h);
    const z = Array.from({ length: n + 3 }, (_, i) => outer(g, (i - 1) * h)); // wraps past the finish
    let maxSlope = 0, maxJerk = 0, prevCurv = null;
    for (let i = 1; i < z.length - 1; i++) {
      const slope = (z[i + 1] - z[i - 1]) / (2 * h), curv = (z[i + 1] - 2 * z[i] + z[i - 1]) / (h * h);
      maxSlope = Math.max(maxSlope, Math.abs(slope));
      if (prevCurv != null) maxJerk = Math.max(maxJerk, Math.abs(curv - prevCurv));
      prevCurv = curv;
    }
    // the steepest the outside edge climbs along the lap: gentle, spread over the whole
    // easement (a straight ramp over it would climb full / BANK_EASE)
    const full = trackWidth(g) * Math.tan((g.bank * Math.PI) / 180);
    assert.ok(maxSlope < (2 * full) / BANK_EASE && maxSlope < 0.2, `${c.id}: the bank climbs ${maxSlope.toFixed(3)} m per metre at most`);
    // its curvature changes gradually too (a crease, or a ramp that eases in only to the
    // first order, makes the curvature jump where the ramp starts)
    assert.ok(maxJerk < 0.005, `${c.id}: curvature jumps by ${maxJerk.toFixed(4)}`);
    // and the height never steps
    for (let i = 1; i < z.length; i++) assert.ok(Math.abs(z[i] - z[i - 1]) < 0.01);
  }
});

test('bank: the lanes stay evenly spaced across the slope, the outside highest', () => {
  for (const c of BANKED) {
    const g = ovalOf(c), p = g.bend / 2, lift = (k) => bankLift(g, p, k * g.laneW);
    for (let k = 1; k <= g.lanes; k++) assert.ok(Math.abs(lift(k) - lift(k - 1) - lift(1)) < 1e-9, `${c.id}: lane ${k}`);
    assert.equal(lift(0), 0, 'the kerb is on the floor');
    assert.equal(bankLift(g, p, -2), 0, 'so is the infield');
    assert.equal(bankLift(g, p, trackWidth(g) + 3), lift(g.lanes), 'beyond the outside lane the apron is level with it');
  }
});

// just enough of a Scene for its side-view heights: the camera is outside the near track,
// depth 0 its outer edge and depth w the kerb, the far side's band beyond the infield
function sideOf(c, offset = 0) {
  const sc = Object.create(Scene.prototype), g = ovalOf(c), w = trackWidth(g);
  Object.assign(sc, { geom: g, ppm: 40, topDepth: 36, track: { D: 1600, offset, widthAt: () => w } });
  return { sc, g, w };
}

test('bank, side view: a near bend lifts its outside edge towards the camera, not its kerb', () => {
  for (const c of BANKED) {
    const { sc, g, w } = sideOf(c), mid = g.bend / 2;
    assert.ok(sc.bankY(mid, 0) > 10, `${c.id}: the outer edge rises`);
    assert.equal(sc.bankY(mid, w), 0, 'the kerb stays on the floor');
    assert.equal(sc.bankY(mid, w + 5), 0, 'and so does the infield');
    for (let l = 0.5; l <= w; l += 0.5) assert.ok(sc.bankY(mid, l) < sc.bankY(mid, l - 0.5), 'lower towards the kerb');
    // drawn lower than life (the camera looks down at a shallow angle) but still a clear rise
    assert.ok(sc.bankY(mid, 0) < outer(g, mid) * sc.ppm);
    // the far side across the infield rises at its outer edge on a bend, not on a straight
    const f0 = sc.topDepth - 3.6, f1 = sc.topDepth - 1.0;
    assert.equal(sc.bankY(mid, f0), 0);
    assert.ok(sc.bankY(mid, f1) > 0);
    assert.equal(sc.bankY(g.bend + g.str / 2, f1), 0);
    assert.equal(sc.bankY(g.bend + g.str / 2, 0), 0, 'nothing rises on the straights');
  }
  // a flat track: no lift at all
  const { sc } = sideOf(localIndoor(INDOOR_TRACKS[0], { name: 'Fieldhouse' }));
  sc.gy = () => 500; sc.vd = (s, l) => l; sc.dpm = 12;
  assert.equal(sc.ly(30, 0), 500);
});

test('bank, camera behind: the outside of the bend is raised, the kerb is not', () => {
  for (const c of BANKED) {
    const g = ovalOf(c), w = trackWidth(g);
    const v = Object.create(ChaseView.prototype);
    Object.assign(v, { geom: g, lap: g.lap, sc: { track: { offset: 0, D: 1600, widthAt: () => w } } });
    const mid = g.bend / 2;
    assert.equal(v.bank(mid, -w / 2), 0, `${c.id}: the kerb`);
    assert.ok(v.bank(mid, w / 2) > 1.5, `${c.id}: the outside, exaggerated like the hills`);
    assert.equal(v.bank(g.bend + g.str / 2, w / 2), 0, `${c.id}: the back straight`);
  }
});
