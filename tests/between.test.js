// An online race drawn between its ticks (ui/between.js). Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Between } from '../js/ui/between.js';
import { kinds } from './raceKinds.mjs';
import { LOCKSTEP_DT, raceChecksum } from '../js/net/protocol.js';

test('drawn sixty times a second it moves on every frame, and the race is untouched', async () => {
  const all = await kinds(''), a = all.dual(4), b = all.dual(4), mid = new Between(a), r = a.runners[3];
  let acc = 0, ticks = 0, last = NaN, still = 0, most = 0, frames = 0;
  while (ticks < 400) {
    acc += 1 / 60;
    while (acc >= LOCKSTEP_DT) { acc -= LOCKSTEP_DT; ticks++; mid.tick(); a.step(LOCKSTEP_DT); b.step(LOCKSTEP_DT); }
    const s = r.s, l = r.l;
    mid.put(acc / LOCKSTEP_DT);
    if (a.t > 5) { frames++; if (r.s - last < 0.01) still++; most = Math.max(most, r.s - last); }
    last = r.s;
    mid.back();
    assert.ok(Object.is(r.s, s) && Object.is(r.l, l));
  }
  assert.ok(frames > 1000);
  assert.equal(still, 0);
  assert.ok(most < 0.25, `${most} m in a frame`);
  assert.equal(raceChecksum(a), raceChecksum(b));
  for (const x of a.runners) assert.ok(Object.is(x.s, b.runners[x.idx].s) && Object.is(x.l, b.runners[x.idx].l));
});

test('someone put elsewhere, and a race that is over, are drawn where they are', () => {
  const race = { runners: [{ s: 10, l: 1 }, { s: 20, l: 2 }], done: false }, mid = new Between(race);
  mid.put(0.5); assert.equal(race.runners[0].s, 10); // (no tick yet)
  mid.tick(); race.runners[0].s = 11; race.runners[1].s = 90;
  mid.put(0.5); assert.deepEqual(race.runners.map((r) => r.s), [10.5, 90]);
  mid.back(); assert.deepEqual(race.runners.map((r) => r.s), [11, 90]);
  race.done = true; mid.put(0.5); assert.equal(race.runners[0].s, 11);
});
