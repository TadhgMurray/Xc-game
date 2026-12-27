// The running stride (js/render/gait.js): a knee that gives, a heel that comes up, more of both the faster they go.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDS, RACE, bendAt, downFor, gaitOf, through } from '../js/render/gait.js';
import { computePose, runLegs } from '../js/render/runner.js';

const RAD = Math.PI / 180, STEPS = Array.from({ length: 100 }, (_, i) => i / 100);

test('gait: the knee is never locked, gives under the weight, and folds more the faster they run', () => {
  const folds = [], lifts = [];
  for (const g of [0, 1, RACE, 2]) {
    const all = STEPS.map((u) => bendAt(u, g)), down = all.slice(0, Math.floor(downFor(g) * 100));
    assert.ok(Math.min(...all.map((b) => b.knee)) > 17 * RAD, `gait ${g}: a locked knee`);
    assert.ok(Math.max(...down.map((b) => b.knee)) > all[0].knee + 10 * RAD, `gait ${g}: the knee gives after the landing`);
    folds.push(Math.max(...all.map((b) => b.knee))); lifts.push(Math.max(...all.map((b) => b.thigh)));
  }
  for (let i = 1; i < 4; i++) { assert.ok(folds[i] > folds[i - 1] - 3 * RAD, 'the heel comes up as much or more'); assert.ok(lifts[i] > lifts[i - 1], 'the thigh lifts more'); }
  assert.ok(lifts[3] > 65 * RAD, 'nearly level in a sprint');
});

test('gait: a foot lands each half turn, in front of the hips by less than half a meter, and none goes through the ground', () => {
  assert.ok(through(LANDS + 1e-6) < 0.001 && Math.abs(LANDS - Math.PI) < 0.05, 'as the footstep is heard');
  for (const g of [0, 1, RACE, 2]) {
    assert.ok(runLegs(LANDS, 1, g).legs[0].ax < 0.45, `gait ${g}: the foot far out in front`);
    let last = runLegs(-0.05, 1, g).hipY;
    for (let p = 0; p < Math.PI * 2; p += 0.05) {
      const { legs, hipY } = runLegs(p, 1, g);
      for (const L of legs) assert.ok(hipY + L.fy > 0 && hipY + L.ay > 0.02, `gait ${g} at ${p.toFixed(2)}: under the ground`);
      assert.ok(Math.abs(hipY - last) < 0.03, `gait ${g} at ${p.toFixed(2)}: the hips jump`); last = hipY;
    }
  }
});

test('gait: a jog, a race, a kick and a sprint each look different, inside the same sprites', () => {
  const at = (/** @type {number} */ intensity) => Array.from({ length: 8 }, (_, f) => computePose(((f + 0.5) / 8) * Math.PI * 2, { height: 1.75, gait: 1, intensity, lean: 0.12 }));
  const P = [0.75, 1, 1.22, 1.45].map(at);
  for (let i = 1; i < 4; i++) assert.ok(Math.max(...P[i].map((p, f) => Math.abs(p.legs[0].ay - P[i - 1][f].legs[0].ay))) > 0.05, `effort ${i}`);
  assert.equal(gaitOf(1), RACE); assert.equal(gaitOf(2), 2);
  for (const p of [0.92, 1, 1.08].flatMap((gait) => Array.from({ length: 8 }, (_, f) => computePose(((f + 0.5) / 8) * Math.PI * 2, { height: 1.95, gait, intensity: 1.45, lean: 0.17 }))))
    for (const L of p.legs) assert.ok(Math.abs(L.fx) < 0.95, 'a foot out of the sprite');
});
