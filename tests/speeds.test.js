// Online races at every speed (js/net/pace.js, js/ui/multiNet.js): the same race on every device over slow, uneven and lossy
// connections, shown at an even pace; who decides the speed; the finish at 2x; a device too slow for it.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } });
const { buildMpRace } = await import('../js/ui/quickMulti.js');
const { netHooks } = await import('../js/ui/multiNet.js');
const { takeDial } = await import('../js/sim/race.js');
const P = await import('../js/net/protocol.js');
const { Follow, SpeedPick, holds, topSpeed, ownWait, stepOf } = await import('../js/net/pace.js');

const XC = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 77 };
const MILE = { kind: 'track', place: 'hayward', div: 'hsB', ev: 1609, field: 'inv', weather: 'settled', seed: 5 };
const PEOPLE = ['pa', 'pb', 'pc'].map((pid, i) => ({ pid, name: `Person ${'ABC'[i]}`, kit: ['red', 'blue', 'gold'][i], level: 'star', str: 'allround' }));
const table = (race) => race.runners.map((r) => [r.idx, r.time, r.place, r.s, r.l]);
/** a steady stream of chance */
const dice = (n) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };

/**
 * Three devices on a clock of the test's. delay: ms one way, jitter: up to this much more, lose: the share of messages lost,
 * tcp: lost ones come late instead, and hold up those after them (as over the relay).
 * @param {any} o
 */
export function online({ setup = XC, speed = 2, full = false, pub = false, delay = 40, jitter = 20, lose = 0, tcp = false, fps = 60, slow = null, each = () => {}, press = true }) {
  let clock = 1000, extra = 0;
  const real = performance.now, every = globalThis.setInterval, roll = dice(speed * 7 + delay);
  performance.now = () => clock + extra;
  globalThis.setInterval = /** @type {any} */ (() => 0);
  try {
    /** @type {{ at: number, go: () => void }[]} */ let wire = [];
    const last = new Map();
    const post = (key, go) => {
      let at = clock + delay + roll() * jitter;
      if (roll() < lose) { if (!tcp) return; at += 200 + delay * 2; }
      if (tcp) { at = Math.max(at, last.get(key) ?? 0); last.set(key, at); }
      wire.push({ at, go });
    };
    const ls = { ...setup, speed, ...(full ? { full: true } : {}) };
    /** @type {any[]} */ const all = [];
    const device = (pid, host) => {
      const race = buildMpRace(setup, PEOPLE), on = {}, state = { speed: 2, countdown: 0, paused: false }, el = { style: {} };
      const D = { pid, race, state, resync: 0, snaps: 0, moves: [], hear: (ev, ...a) => { for (const f of on[ev] ?? []) f(...a); } };
      const S = { pid, lobby: { rid: 1, gv: 2, setup: ls, pl: PEOPLE, pub }, list: () => PEOPLE.map((p) => ({ ...p, ping: delay * 2 })),
        on: (ev, f) => { (on[ev] ??= []).push(f); return () => {}; }, say: () => true, finish() {},
        sendSnap: (m) => { const b = m.slice(); if (P.decodeWireFrame(b, race.runners.length).kind === 'snap') D.snaps++; for (const g of all) if (g !== D) post(g.pid, () => g.hear('snap', b)); },
        sendInput: (m) => { const b = P.packInput(m), i = P.decodeInput(P.unpackInput(b)); if (i.resync) D.resync++; post('up' + pid, () => all[0].hear('input', pid, i)); } };
      D.H = netHooks(race, /** @type {any} */ (S), { host });
      D.H.attach(/** @type {any} */ ({ root: { classList: { add() {}, remove() {} } }, state, app: { toast() {} }, setSpeed: (v) => { state.speed = v; }, overlay: () => el, closeOverlay() {}, end() {}, cleanup() {} }));
      if (slow?.pid === pid) { const step = race.step.bind(race); race.step = (dt) => { extra += slow.ms; step(dt); }; }
      all.push(D);
      return D;
    };
    const host = device('pa', true); device('pb', false); device('pc', false);
    const dt = 1 / fps;
    let n = 0;
    for (; n < 200000 && !(host.race.done && wire.length === 0 && all.every((d) => d.race.done || d.resync)); n++) {
      const t0 = clock;
      const due = wire.filter((w) => w.at <= clock).sort((a, b) => a.at - b.at); if (due.length) { wire = wire.filter((w) => w.at > clock); for (const w of due) w.go(); }
      for (const d of all) {
        const t = d.race.t, me = d.race.humans.find((r) => r.pid === d.pid);
        // everyone keeps at their controls
        if (press && !me.done && t > 5) {
          const k = Math.floor(t / 9) + 'abc'.indexOf(d.pid[1]);
          if (k !== d.k) { d.k = k; takeDial(d.race, me); me.ctrl.touched = true; me.ctrl.effort = 0.96 + (k % 5) * 0.02; me.ctrl.surge = k % 7 === 0; me.ctrl.steer = [0, 1, 0, -1][k % 4]; if (!me.ctrl.steer) me.lt = me.l; }
          if (d.race.D - me.s < 6 && me.dipAt == null) me.ctrl.dip = true;
        }
        // (a slow one draws again only once it is through with the last frame)
        if (clock < (d.busy ?? 0)) continue;
        const at = d.race.t, took = Math.min(0.1, d.at ? (clock - d.at) / 1000 : dt);
        d.at = clock; extra = 0;
        d.H.advance(took); if (d === host) d.H.frame(took);
        d.busy = clock + extra; extra = 0;
        if (at > 0 && !d.race.done) d.moves.push({ m: d.race.t - at, sp: host.state.speed, own: d.state.speed });
        d.H.between?.(); d.H.drawn?.();
      }
      each({ all, host, clock, n });
      clock = Math.max(clock, t0 + dt * 1000);
    }
    for (const d of all) d.H.cleanup();
    return { all, host, wall: n * dt };
  } finally { performance.now = real; globalThis.setInterval = every; }
}

const LINKS = /** @type {[string, any][]} */ ([['near', { delay: 40, jitter: 20 }], ['100 ms, 2% lost', { delay: 100, jitter: 60, lose: 0.02 }],
  ['250 ms, 5% lost', { delay: 250, jitter: 120, lose: 0.05 }], ['250 ms, 5% held up', { delay: 250, jitter: 80, lose: 0.05, tcp: true }]]);
for (const speed of [1, 2, 4, 8, 16, 32]) for (const [name, link] of LINKS) {
  test(`${speed}x, ${name}: one race on three devices, shown evenly`, () => {
    const { all, host } = online({ setup: speed < 4 ? MILE : XC, speed, full: true, ...link });
    for (const d of all.slice(1)) {
      assert.equal(d.resync, 0, `${d.pid} never fell out of step`);
      assert.ok(d.race.done, `${d.pid} is home`);
      assert.deepEqual(table(d.race), table(host.race));
      // (whole ticks: at 1x a tick comes every sixth frame)
      const win = 15, sums = [];
      for (let i = 120; i + win < d.moves.length; i += 5) { const w = d.moves.slice(i, i + win); if (w.every((x) => x.sp === speed && x.own === speed)) sums.push(w.reduce((a, x) => a + x.m, 0) / (win / 60) / speed); }
      const stood = sums.filter((x) => x < 0.4).length / sums.length, rushed = sums.filter((x) => x > 1.9).length / sums.length;
      if (process.env.SHOW) console.log(speed, name, d.pid, 'stood', (stood * 100).toFixed(2), 'rushed', (rushed * 100).toFixed(2), 'min', Math.min(...sums).toFixed(2), 'max', Math.max(...sums).toFixed(2));
      assert.ok(stood < 0.02 && rushed < 0.02, `stood ${stood}, rushed ${rushed}`);
    }
  });
}

test('the last 320 m come down to 2x on every screen, and the chosen speed comes back after', () => {
  const seen = new Set();
  const { all } = online({ setup: XC, speed: 32, delay: 100, jitter: 40, each: ({ all: A }) => {
    for (const d of A) { if (d.race.done || d.resync) continue; for (const r of d.race.humans) if (!r.done && d.race.D - r.s < 320) { seen.add(d.pid); assert.ok(d.state.speed <= 2, `${d.pid} at ${d.state.speed}x, ${Math.round(d.race.D - r.s)} m to go`); } }
  } });
  assert.equal(seen.size, 3);
  for (const d of all) assert.deepEqual(table(d.race), table(all[0].race));
});

test('who decides: the host among friends, everyone still running in an open race', () => {
  const run = ['a', 'b', 'c'], o = { running: run, now: 0 };
  const F = new SpeedPick({ speed: 2, top: 16 });
  F.want('a', 8, { host: true, ...o }); assert.equal(F.speed, 8);
  F.want('a', 32, { host: true, ...o }); assert.equal(F.speed, 8, 'past what a device holds');
  F.want('b', 4, { host: false, ...o }); assert.equal(F.speed, 8); assert.equal(F.ask?.v, 4);
  F.want('a', 4, { host: true, ...o }); assert.equal(F.speed, 4); assert.equal(F.ask, null);
  const S = new SpeedPick({ speed: 2, open: true });
  S.want('a', 8, { host: true, ...o }); assert.equal(S.speed, 2, 'the host asks too');
  S.want('b', 8, { host: false, ...o }); S.want('b', 8, { host: false, ...o }); assert.equal(S.speed, 2);
  S.settle(['a', 'b'], 100); assert.equal(S.speed, 8, 'the one who hadn\'t is home');
  S.want('b', 4, { host: false, running: ['a', 'b'], now: 200 }); S.settle(['a', 'b'], 15300); assert.equal(S.ask, null, 'let go after a while');
  S.want('z', 1, { host: false, running: ['a'], now: 0 }); assert.equal(S.ask, null, 'someone home, or watching, has no say');
});

test('an open race: a guest asks, the others agree, and it changes for all', () => {
  let asked = 0, k = 0; const lines = new Set();
  const { all, host } = online({ setup: XC, speed: 2, pub: true, delay: 100, jitter: 40, lose: 0.02, each: ({ all: A }) => {
    const t = A[0].race.t;
    if (k === 0 && t > 30) { k = 1; A[1].H.askSpeed(16); }
    if (k === 1 && t > 45) { k = 2; assert.equal(A[0].state.speed, 2, 'one of three'); A[2].H.askSpeed(16); }
    if (k === 2 && t > 55) { k = 3; assert.equal(A[0].state.speed, 2); A[0].H.askSpeed(16); }
    if (k === 3 && t > 90) { k = 4; for (const d of A) assert.equal(d.state.speed, 16); asked++; }
    lines.add(k);
  } });
  assert.equal(asked, 1);
  for (const d of all) { assert.equal(d.resync, 0); assert.deepEqual(table(d.race), table(host.race)); }
});

test('a guest\'s device too slow for it: told where everyone is, and in to the end with the same result; the others don\'t wait', () => {
  const a = online({ setup: MILE, speed: 32, full: true, slow: { pid: 'pc', ms: 6 }, press: false });
  const [host, b, c] = a.all;
  assert.ok(c.resync > 0 && host.snaps > 0); assert.equal(b.resync, 0);
  assert.deepEqual(table(b.race), table(host.race));
});

test('a host too slow for it comes down a speed, with no rush to make it up', () => {
  const { all } = online({ setup: XC, speed: 32, full: true, slow: { pid: 'pa', ms: 5 }, press: false });
  assert.ok(all[0].state.speed <= 16, `${all[0].state.speed}`);
  for (const d of all) assert.deepEqual(table(d.race), table(all[0].race));
});

test('what a device holds: by its step in the trial and the size of the race', () => {
  assert.equal(holds(undefined, 154), 32); assert.equal(holds(23, 154), 32);
  assert.ok(holds(1200, 154) < holds(1200, 12)); assert.equal(holds(1e6, 12), 2, 'never less than the usual');
  const t = topSpeed([{ pc: 23, n: 'a' }, { pc: 900, n: 'b' }, {}], 100);
  assert.ok(t.top < 32 && t.by?.n === 'b'); assert.ok(t.top * 10 * 900 * stepOf(100) <= 3e5);
});

test('the host\'s own presses count no sooner than a guest\'s above 2x', () => {
  assert.equal(ownWait(2, [100]), 0); assert.equal(ownWait(8, []), 0);
  assert.ok(ownWait(8, [200]) > ownWait(8, [50])); assert.ok(ownWait(8, [5000]) <= 0.6);
  assert.equal(ownWait(8, [30, 200, 60]), ownWait(8, [200]), 'the slowest link in the room');
  if (process.env.SHOW) console.log([40, 80, 200, 300, 500].map((p) => `${p} ms: ${ownWait(8, [p]).toFixed(2)} s`).join(', '));
});

test('the wire: speeds, asks and what a frame covers survive the trip, and an older reader is left alone', async () => {
  const f = P.decodeLockstepFrame(P.encodeLockstepFrame({ rid: 3, tick: 900, sp: 32, ck: 7, changes: [], from: 640, ask: { v: 8, idx: 2, yes: 1, need: 3 } }), 5);
  assert.deepEqual([f.from, f.ask, f.sp], [640, { v: 8, idx: 2, yes: 1, need: 3 }, 32]);
  assert.equal(P.decodeLockstepFrame(P.encodeLockstepFrame({ rid: 3, tick: 900 }), 5).from, undefined);
  const b = P.packAsk(16, 37), i = P.decodeInput(P.unpackInput(P.packInput(P.encodeInput(1, { ask: b }))));
  assert.equal(P.askOf(i.ask), 16); assert.notEqual(P.packAsk(16, 38), b);
  const { CHECKS } = await import('../js/ui/quickMulti.js');
  assert.deepEqual([P.cleanSetup({ ...XC, speed: 8, full: true }, CHECKS)?.speed, P.cleanSetup({ ...XC, speed: 7 }, CHECKS)?.speed, P.cleanSetup({ ...XC, speed: 2 }, CHECKS)?.speed], [8, undefined, undefined]);
});

test('following: an even pace whatever way the messages come', () => {
  const F = new Follow(); F.heard(0, 8);
  let last = 0; const d = dice(4);
  for (let i = 1; i < 2000; i++) { if (i % 6 === 0 && d() > 0.05) F.heard(i / 60 * 80 - d() * 6, 8); const p = F.on(1 / 60, i / 60 * 80); assert.ok(p >= last); if (i > 200) assert.ok(p - last < 80 / 60 * 1.6, `${p - last}`); last = p; }
});

test('a game from before speeds is told so in the lobby, isn\'t waited for, and isn\'t in the race', async () => {
  const { HostSession } = await import('../js/net/session.js'), { CHECKS, raceCheck, sentCheck, sameCheck } = await import('../js/ui/quickMulti.js'), { KIT_KEYS } = await import('../js/game/multi.js');
  /** @type {Record<string, ((d: any) => void)[]>} */ const hs = {}, sent = [];
  const chan = { emit: (t, d) => sent.push([t, d]), on: (t, f) => (hs[t] ??= []).push(f), presence() {}, onPeers() {}, leave() {} };
  const H = new HostSession(/** @type {any} */ (chan), { pid: 'pa', code: 'ABCD', me: { name: 'Ana' }, kits: KIT_KEYS, ok: CHECKS, setup: XC, manual: true });
  const hello = (from, o) => { for (const f of hs.hello) f({ v: P.PROTO, from, name: from, kit: 'blue', ready: false, ...o }); };
  hello('old1', {}); hello('old1', {}); hello('new1', { ready: true, gv: 2 });
  assert.equal(H.chat.length, 1, 'told once'); assert.match(H.chat[0].t, /old1.*older version.*Reload/i);
  assert.ok(H.chat[0].t.length <= P.CHAT_LEN);
  assert.ok(H.allReady());
  assert.deepEqual(H.start(4).players.map((p) => p.pid), ['pa', 'new1']);
  const race = buildMpRace(XC, PEOPLE);
  assert.notEqual(sentCheck(race), raceCheck(race), 'and one that comes to watch isn\'t shown a race of its own');
  assert.ok(sameCheck(race, { ck: sentCheck(race), gv: 2 }) && sameCheck(race, { ck: raceCheck(race) }), 'a newer game in an older room goes on as before');
});
