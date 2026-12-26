// The host of an online race goes in the middle of it, and another player's game goes on with it (js/net/session.js take,
// js/ui/multiNet.js takeOver): the same race for all who are left, and nobody stands still for long. The real sessions and
// races, on a clock and a slow, uneven connection of the test's.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } });
const { buildMpRace, CHECKS } = await import('../js/ui/quickMulti.js');
const { netHooks } = await import('../js/ui/multiNet.js');
const { takeDial } = await import('../js/sim/race.js');
const { HostSession, GuestSession } = await import('../js/net/session.js');
const { KIT_KEYS } = await import('../js/game/multi.js');

const SETUP = { kind: 'track', place: 'hayward', div: 'hsB', ev: 1609, field: 'inv', weather: 'settled', seed: 5 };
const dice = (n) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
/** (to the millisecond, as the results are sent) */
const table = (race) => race.runners.map((r) => [r.idx, Math.round(r.time * 1000), r.place]);

/**
 * @param {{ speed?: number, tabs?: number, delay?: number, jitter?: number, setup?: object, at?: Record<number, (X: any) => void>, late?: boolean, max?: number }} o
 *   at: what happens when the race is this far on, s; late: one more comes to watch
 */
function play({ speed = 8, tabs = 4, delay = 60, jitter = 40, setup = SETUP, at = {}, max = 400 }) {
  let clock = 1000;
  const realNow = performance.now, realEvery = globalThis.setInterval, roll = dice(speed + tabs);
  performance.now = () => clock; globalThis.setInterval = /** @type {any} */ (() => 0);
  /** @type {{ at: number, go: () => void }[]} */ let wire = [];
  const chans = [], last = new Map(), D = [];
  const chan = (pid) => {
    const c = { pid, open: true, down: false, up: () => !c.down, ear: true, hs: {}, on(t, f) { (c.hs[t] ??= []).push(f); }, presence() {}, onPeers() {}, leave() { c.open = false; c.ear = false; },
      emit(t, d) {
        if (!c.open) return;
        const m = JSON.stringify(d);
        for (const o of chans) {
          if (o === c) continue;
          const k = pid + o.pid, when = Math.max(clock + delay + roll() * jitter, last.get(k) ?? 0); last.set(k, when);
          wire.push({ at: when, go: () => { if (o.open && o.ear) for (const f of o.hs[t] ?? []) f(JSON.parse(m)); } });
        }
      } };
    chans.push(c); return c;
  };
  const base = { kits: KIT_KEYS, ok: CHECKS, now: () => clock, manual: true, code: 'ABCD' };
  const pump = () => { const due = wire.filter((w) => w.at <= clock).sort((a, b) => a.at - b.at); if (due.length) wire = wire.filter((w) => w.at > clock); for (const w of due) w.go(); };
  const screen = (S, L, watch = false) => {
    const race = buildMpRace(L.setup, L.pl.map(({ ping: _p, ...p }) => p)), el = { style: {} }, st = race.step, X = { S, pid: S.pid, race, state: { speed: 2, countdown: 0, paused: false, ended: false }, notes: [], still: 0, cards: [], watch };
    X.ran = 0; race.step = function (dt) { X.ran++; return st.call(this, dt); };
    X.H = netHooks(race, S, { host: S.isHost, onLobby: () => {} });
    const api = { root: { classList: { add() {}, remove() {} } }, state: X.state, app: { toast: (t) => X.notes.push(t) }, setSpeed: (v) => { X.state.speed = v; }, overlay: (h) => { X.cards.push(h); return el; }, closeOverlay() {}, end() {}, cleanup() { X.off = true; X.H.cleanup(); } };
    X.H.attach(/** @type {any} */ (api));
    D.push(X); return X;
  };
  const step = (ms) => { for (let e = clock + ms; clock < e;) { clock += 20; pump(); beat(); } };
  const all = [];
  let beats = 0;
  const beat = () => { if (++beats % 50 === 0) for (const s of all) s.live().tick(); else if (beats % 5 === 0) for (const s of all) { const L = s.live(); if (L.state?.kind === 'taking') L.takeTick(); } };
  try {
    const host = new HostSession(/** @type {any} */ (chan('p0')), { ...base, pid: 'p0', me: { name: 'Ana', kit: 'red' }, setup: { ...setup, speed, full: true } });
    all.push(host);
    for (let i = 1; i < tabs; i++) { const g = new GuestSession(/** @type {any} */ (chan(`p${i}`)), { ...base, pid: `p${i}`, me: { name: ['Ben', 'Cleo', 'Dan', 'Eve'][i - 1], kit: 'blue' }, handoff: true }); all.push(g); step(300); }
    step(2500);
    const info = host.start(77);
    for (const s of all.slice(1)) s.on('lobby', (L) => { if (L.ph === 'race' && !D.some((x) => x.S === s) && L.pl.some((p) => p.pid === s.pid)) screen(s, L); });
    screen(host, { setup: info.setup, pl: info.players });
    step(1500);
    const API = { D, all, chans, step, clock: () => clock, late: () => { const g = new GuestSession(/** @type {any} */ (chan('p9')), { ...base, pid: 'p9', me: { name: 'Zoe', kit: 'gold' }, handoff: true }); all.push(g); g.on('lobby', (L) => { if (L.ph === 'race' && !D.some((x) => x.S === g)) screen(g, L, true); }); } };
    const todo = Object.entries(at).map(([t, f]) => ({ t: Number(t), f })).sort((a, b) => a.t - b.t);
    for (let n = 0; n < max * 50 && !D.every((x) => x.off || x.gone || x.state.ended); n++) {
      clock += 20; pump(); beat();
      for (const x of D) {
        if (x.off || x.gone || x.state.ended) continue;
        const me = x.race.humans.find((r) => r.pid === x.pid), t0 = x.race.t;
        if (me && !me.done && t0 > 3) { const k = Math.floor(t0 / 7) + Number(x.pid[1]); if (k !== x.k) { x.k = k; takeDial(x.race, me); Object.assign(me.ctrl, { touched: true, effort: 0.95 + (k % 5) * 0.02, surge: k % 6 === 0 }); } }
        x.H.advance(0.02); x.H.frame?.(0.02);
        if (x.race.t === t0) { x.quiet = (x.quiet ?? 0) + 20; if (t0 > 0) x.still = Math.max(x.still, x.quiet); } else x.quiet = 0;
        if (x.race.done && !x.off) { x.state.ended = true; x.H.cleanup(); x.H.ended?.(); }
      }
      const t = Math.max(...D.filter((x) => !x.gone).map((x) => x.race.t));
      while (todo.length && t >= todo[0].t) todo.shift()?.f(API);
    }
    step(3000);
    return { D: D.sort((a, b) => (a.pid < b.pid ? -1 : 1)), all };
  } finally { performance.now = realNow; globalThis.setInterval = realEvery; }
}
const leave = (i) => ({ D, all }) => { D.find((x) => x.pid === `p${i}`).gone = true; all[i].live().close(); };
const cut = (i) => ({ D, chans }) => { D.find((x) => x.pid === `p${i}`).gone = true; chans[i].open = false; };
const same = (list, what) => { for (const x of list) { assert.ok(x.race.done, `${what}: ${x.pid} is through`); assert.deepEqual(table(x.race), table(list[0].race), `${what}: ${x.pid}`); } };

test('the host leaves: the next player\'s game goes on, all have the same race, and stand still for a moment at most', () => {
  for (const speed of [2, 8, 32]) {
    const { D, all } = play({ speed, at: { 60: leave(0) } }), left = D.slice(1);
    assert.equal(left.length, 3); same(left, `${speed}x`);
    assert.deepEqual(all.map((s) => s.live().isHost), [true, true, false, false], 'Ben has it');
    assert.equal(all[1].live().lobby.ph, 'done'); assert.equal(all[2].lobby?.res?.rid, 1);
    for (const x of left) assert.ok(x.still < 1000, `${speed}x: ${x.pid} stood still ${x.still} ms`);
  }
});
test('the host\'s connection dies: gone on with after a few seconds; and again when the next host goes too', () => {
  const { D, all } = play({ speed: 4, tabs: 5, at: { 50: cut(0), 120: leave(1), 170: cut(2) } }), left = D.slice(3);
  same(left, 'three hosts gone'); assert.ok(all[3].live().isHost && !all[4].live().isHost);
  for (const x of left) assert.ok(x.still < 5600, `${x.pid} stood still ${x.still} ms`);
  const r = left[0].race; for (const p of ['p0', 'p1', 'p2']) assert.ok(r.humans.find((h) => h.pid === p).done, 'their runners run on');
});
test('the last one left goes on alone; a host only quiet for a moment keeps the race', () => {
  const { D } = play({ speed: 8, tabs: 2, at: { 60: leave(0) } });
  assert.ok(D[1].race.done); assert.ok(D[1].still < 1000, String(D[1].still));
  const q = play({ speed: 4, tabs: 3, at: { 50: (X) => { X.chans[0].open = false; X.back = X.clock() + 2000; X.D.find((x) => x.pid === 'p0').H.advance = ((f) => (dt) => { if (X.clock() > X.back) X.chans[0].open = true; f(dt); })(X.D.find((x) => x.pid === 'p0').H.advance); } } });
  same(q.D, 'quiet for 2 s'); assert.ok(q.all[0].live().isHost && !q.all[1].live().isHost);
});
test('a host whose connection comes back: a guest from then on, shown where the others are', () => {
  let X0;
  const { D, all } = play({ speed: 4, tabs: 4, at: { 50: (X) => { X0 = X; X.chans[0].open = X.chans[0].ear = false; X.when = X.clock() + 9000; const f = X.D.find((x) => x.pid === 'p0').H.frame; X.D.find((x) => x.pid === 'p0').H.frame = (dt) => { if (X.clock() > X.when) X.chans[0].open = X.chans[0].ear = true; f(dt); }; } } });
  assert.ok(X0); same(D.slice(1), 'the others');
  assert.deepEqual(all.map((s) => s.live().isHost), [false, true, false, false]);
  assert.ok(D[0].race.done); assert.deepEqual(table(D[0].race), table(D[1].race), 'the times it is told are the others\'');
});
test('one guest who hears nothing for a while doesn\'t take the race from the rest', () => {
  const { D, all } = play({ speed: 4, tabs: 4, at: { 50: (X) => { X.chans[1].ear = false; X.when = X.clock() + 6000; const h = X.D.find((x) => x.pid === 'p2').H, f = h.advance; h.advance = (dt) => { if (X.clock() > X.when) X.chans[1].ear = true; f(dt); }; } } });
  same([D[0], D[2], D[3]], 'the rest'); assert.deepEqual(all.map((s) => s.live().isHost), [true, false, false, false]);
  assert.deepEqual(D[1].race.runners.map((r) => r.place), D[0].race.runners.map((r) => r.place));
});
test('a connection gone for longer than the host says things again: what was missed is told, and the race run on', () => {
  for (const speed of [2, 8, 32]) for (const ms of [3000, 7000]) {
    // (nothing gets through either way, and its own game knows it: no one else takes the race)
    const { D, all } = play({ speed, tabs: 3, at: { 50: (X) => {
      const c = X.chans[1], x = X.D.find((d) => d.pid === 'p1'), h = x.H, f = h.advance; c.ear = c.open = false; c.down = true; const till = X.clock() + ms;
      h.advance = (dt) => { if (X.clock() > till && c.down) { c.ear = c.open = true; c.down = false; } f(dt); };
    } } });
    same(D, `${speed}x, ${ms} ms`); assert.deepEqual(all.map((s) => s.live().isHost), [true, false, false]);
    assert.ok(D[1].ran > D[1].race.t * 10 - 2, `${speed}x, ${ms} ms: run here to the end (${D[1].ran} of ${D[1].race.t * 10})`);
  }
});
test('one who was cut off when the host left, and is back once the others are through: the same results', () => {
  const { D } = play({ speed: 32, tabs: 4, at: { 60: (X) => {
    const c = X.chans[3], h = X.D.find((d) => d.pid === 'p3').H, f = h.advance; c.ear = c.open = false; c.down = true; const till = X.clock() + 12000;
    h.advance = (dt) => { if (X.clock() > till && c.down) { c.ear = c.open = true; c.down = false; } f(dt); };
  }, 90: leave(0) } });
  same(D.slice(1), 'back late');
});
test('one who leaves while the race is being taken over: their runner is on auto-pace from the start of it', () => {
  let seen = null;
  play({ speed: 8, tabs: 4, at: { 50: ({ D, all, step }) => { leave(0)({ D, all }); step(300); leave(2)({ D, all }); }, 62: ({ D }) => {
    seen = D.find((d) => d.pid === 'p1').race.humans.map((h) => [h.pid, !!h.ctrl.auto]);
  } } });
  assert.deepEqual(seen, [['p0', true], ['p1', false], ['p2', true], ['p3', false]]);
});
test('all but one leave, one after the other: the last one runs it to its end, and the others\' runners go on auto-pace', () => {
  for (const gap of [0, 3, 6, 12, 40]) {
    let seen = null;
    const { D } = play({ speed: 8, tabs: 4, at: { 50: leave(0), [50.1 + gap]: leave(1), [50.2 + 2 * gap]: leave(2), 200: (X) => {
      const r = X.D.find((d) => d.pid === 'p3').race; seen = r.humans.slice(0, 3).map((h) => [h.pid, !!h.ctrl.auto, !!h.ctrl.surge]);
    } } });
    const x = D.find((d) => d.pid === 'p3');
    assert.ok(x.race.done && x.S.live().isHost, `${gap} s apart: run to the end`);
    assert.deepEqual(seen, [['p0', true, false], ['p1', true, false], ['p2', true, false]], `${gap} s apart`);
  }
});
test('nobody left who runs the race: it is over, and says so', () => {
  const { D } = play({ speed: 4, tabs: 1, at: { 20: (X) => X.late(), 60: leave(0) }, max: 60 }), z = D.find((x) => x.watch);
  assert.ok(z, 'someone watches'); assert.ok(z.off); assert.ok(z.cards.some((h) => /The host has left/.test(h)));
});
