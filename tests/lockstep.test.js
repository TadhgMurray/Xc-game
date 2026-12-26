// Lockstep online races: the host and a guest each run the race, the host sends only ticks,
// checksums and control changes, and the two races must come out the same.
import test from 'node:test';
import assert from 'node:assert/strict';

const { takeDial, DIP_M } = await import('../js/sim/race.js');
const { buildMpRace } = await import('../js/ui/quickMulti.js');
const P = await import('../js/net/protocol.js');
const { holdCtrls, hostLockStep, lockStep } = await import('../js/net/lockstep.js');

const SETUP = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 77 };
const HUM = [{ pid: 'pa', name: 'Ana Ortiz', kit: 'red', level: 'star', str: 'allround' }, { pid: 'pb', name: 'Ben Cole', kit: 'blue', level: 'star', str: 'allround' }];
const LAG = 3; // ticks each way between the machines

// the race screen's own moves on a runner (js/ui/raceScreen.js)
const steer = (r, dir) => { r.ctrl.steer = dir; if (!dir) r.lt = r.l; };
const tryDip = (race, r) => { if (!r.done && race.D - r.s < DIP_M && r.dipAt == null) r.ctrl.dip = true; };

/** Each person presses at their own times, on their own machine; returns both races. */
function twoMachines() {
  const host = buildMpRace(SETUP, HUM), guest = buildMpRace(SETUP, HUM);
  const hHeld = holdCtrls(host), gHeld = holdCtrls(guest), n = host.runners.length;
  const A = host.humans.find((r) => r.pid === 'pa'), Bh = host.humans.find((r) => r.pid === 'pb');
  const Bg = guest.humans.find((r) => r.pid === 'pb');
  const out = { tick: 0, lastCtrl: new Map(), changes: [] };
  /** @type {[number, unknown][]} */ const toGuest = [], toHost = [];
  const pending = new Map(), hostCk = new Map();
  let hostTick = 0, gTick = 0, checked = 0;
  const guestSteps = () => {
    while (gTick < hostTick && !guest.done) {
      gTick++;
      lockStep(guest, gHeld, 1, pending.get(gTick)); pending.delete(gTick);
      const ck = hostCk.get(gTick);
      if (ck != null) { checked++; assert.equal(P.raceChecksum(guest), ck, `the races part at tick ${gTick}`); }
    }
  };
  for (let k = 1; !host.done && k < 30000; k++) {
    // the host's player, between ticks
    if (k === 300) { takeDial(host, A); A.ctrl.effort += 0.03; }
    if (k === 900) A.ctrl.surge = true;
    if (k === 960) A.ctrl.surge = false;
    if (k === 1500) { steer(A, 1); steer(A, 0); } // a tap shorter than a tick
    if (k === 2000) { steer(A, -1); }
    if (k === 2030) { steer(A, 0); }
    tryDip(host, A);
    // the guest's player, on the guest's (later) tick: their own race doesn't move until the host's does
    let sent = false;
    if (gTick === 400) { takeDial(guest, Bg); Bg.ctrl.effort -= 0.02; sent = true; }
    if (gTick === 1100) { Bg.ctrl.surge = true; sent = true; }
    if (gTick === 1180) { Bg.ctrl.surge = false; sent = true; }
    if (gTick === 1700) { steer(Bg, -1); sent = true; }
    if (gTick === 1760) { steer(Bg, 0); sent = true; }
    if (!Bg.ctrl.dip && guest.D - Bg.s < DIP_M && Bg.dipAt == null) { tryDip(guest, Bg); sent = true; }
    if (sent) toHost.push([k + LAG, JSON.parse(JSON.stringify(P.encodeInput(1, { ...Bg.ctrl, effortSet: true })))]);
    while (toHost.length && toHost[0][0] <= k) P.applyInput(host, Bh, P.decodeInput(toHost.shift()[1]));
    // the host's tick, and every fourth a frame
    out.tick++;
    hostLockStep(host, hHeld, 1, out);
    while (out.changes.length && out.changes[0].tick < out.tick - 25) out.changes.shift();
    if (out.tick % 4 === 0 || host.done) {
      toGuest.push([k + LAG, P.encodeLockstepFrame({ rid: 1, tick: out.tick, sp: 2, ck: P.raceChecksum(host), changes: out.changes })]);
    }
    while (toGuest.length && toGuest[0][0] <= k) {
      const f = P.decodeLockstepFrame(toGuest.shift()[1], n);
      hostTick = Math.max(hostTick, f.tick); hostCk.set(f.tick, f.ck);
      for (const ch of f.changes) {
        if (ch.tick <= gTick) continue;
        const list = pending.get(ch.tick) ?? []; pending.set(ch.tick, list);
        if (!list.some((x) => x.idx === ch.idx)) list.push(ch);
      }
    }
    guestSteps();
  }
  for (const [, m] of toGuest) { const f = P.decodeLockstepFrame(m, n); hostTick = Math.max(hostTick, f.tick); hostCk.set(f.tick, f.ck); for (const ch of f.changes) if (ch.tick > gTick) { const l = pending.get(ch.tick) ?? []; pending.set(ch.tick, l); if (!l.some((x) => x.idx === ch.idx)) l.push(ch); } }
  guestSteps();
  return { host, guest, A, Bh, checked };
}

test('lockstep: the host\'s race and a guest\'s are the same race, whenever each person presses', () => {
  const { host, guest, A, Bh, checked } = twoMachines();
  assert.ok(host.done && guest.done, 'both races are run');
  assert.ok(checked > 1000, `the guest checked the host's checksums (${checked})`);
  const at = (race) => race.runners.map((r) => [r.idx, r.s, r.l, r.time, r.place]);
  assert.deepEqual(at(guest), at(host), 'every runner, to the last bit');
  // and the presses did something: the two players' runners aren't where the computer would have put them
  assert.ok(A.ctrl.dialSet && Bh.ctrl.touched, 'both dials were moved');
  assert.ok(A.dipAt != null && Bh.dipAt != null, 'both players dipped at the line');
});

test('lockstep: a press on the screen waits for the tick, and the dip clears when it is done', () => {
  const race = buildMpRace(SETUP, HUM), held = holdCtrls(race), out = { tick: 0, lastCtrl: new Map(), changes: [] };
  const A = race.humans[0];
  out.tick++; hostLockStep(race, held, 1, out);
  A.ctrl.surge = true;
  assert.equal(held[0].ctrl.surge, false, 'not yet: the race runs on the held controls between ticks');
  out.tick++; hostLockStep(race, held, 1, out);
  assert.equal(held[0].ctrl.surge, true, 'taken up at the tick');
  assert.equal(A.ctrl, held[0].want, 'the screen keeps its own controls');
  assert.deepEqual(out.changes.at(-1), { tick: 2, idx: A.idx, effort: -1, sw: 1, steer: 0 });
});

test('lockstep: a player who takes the pace while their runner is with someone\'s move drops it at the same tick in every race', () => {
  let dropped = 0;
  for (let seed = 1; seed < 40 && dropped < 3; seed++) {
    const a = buildMpRace({ ...SETUP, seed }, HUM), b = buildMpRace({ ...SETUP, seed }, HUM), ah = holdCtrls(a), bh = holdCtrls(b);
    for (const r of [a.humans[1], b.humans[1]]) Object.assign(r.ctrl, { auto: true, touched: true });
    const out = { tick: 0, lastCtrl: new Map(), changes: [] }, B = b.humans[1], A = a.humans[1];
    let at = 0;
    while (out.tick < 4000 && (!at || out.tick < at + 600)) {
      if (!at && B.cover) { at = out.tick; takeDial(b, B); assert.equal(B.cover, null, 'the screen drops it on the spot'); }
      if (at && out.tick === at + LAG) P.applyInput(a, A, P.decodeInput(P.encodeInput(1, { ...B.ctrl, effortSet: true })));
      out.tick++; out.changes = [];
      hostLockStep(a, ah, 1, out);
      lockStep(b, bh, 1, out.changes);
      assert.equal(P.raceChecksum(b), P.raceChecksum(a), `seed ${seed}, tick ${out.tick}`);
    }
    if (at) dropped++;
  }
  assert.ok(dropped, 'it came up');
});
