// Guillotine races online: the same cuts on every device, whether it runs the race itself (lockstep) or joined late, or was
// away for a while, and is told of it by the host. These are the race screen's own hooks (js/ui/multiNet.js) on a clock of
// the test's, with a page and a connection that are only lists.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
const OWN = /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } });
globalThis.localStorage ??= OWN;
/** this file's own store for one test, whatever another file run with it has set (sim.test.js) @param {any} t */
const ownStore = (t) => { const was = globalThis.localStorage; globalThis.localStorage = OWN; mem.clear(); t.after(() => { globalThis.localStorage = was; }); };
const { buildMpRace, raceCheck, cutsIn, fieldSize } = await import('../js/ui/quickMulti.js');
const { netHooks } = await import('../js/ui/multiNet.js');
const { keepCuts, cutBook } = await import('../js/game/cutBook.js');
const { cutsOf, cleanCuts } = await import('../js/net/cutSync.js');
const { cleanSetup, encodeSnapBin, decodeWireFrame } = await import('../js/net/protocol.js');
const { CHECKS } = await import('../js/ui/quickMulti.js');

const SETUP = /** @type {any} */ ({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 77, cuts: 'standard' });
const PEOPLE = ['pa', 'pb', 'pc', 'pd'].map((pid, i) => ({ pid, name: `Person ${'ABCD'[i]}`, kit: ['red', 'blue', 'gold', 'green'][i], level: 'star', str: 'allround' }));

/** a device: its own race, its screen and its end of the connection */
function device(pid, host, send, setup = SETUP, people = PEOPLE) {
  const race = buildMpRace(setup, people), on = {};
  const state = { speed: 8, countdown: 0, paused: false };
  const S = { pid, lobby: { rid: 1 }, on: (ev, f) => { (on[ev] ??= []).push(f); return () => {}; }, say: () => true,
    sendSnap: (m) => send('snap', m), sendInput: (m) => send('input', m), finish: (fin, cut) => send('lobby', { rid: 1, ph: 'done', res: { rid: 1, fin, cut } }) };
  const H = netHooks(race, S, { host });
  const el = { style: {} }, api = { root: { classList: { add() {}, remove() {} } }, state, app: { toast() {} }, setSpeed: (v) => { state.speed = v; }, overlay: () => el, closeOverlay() {}, end() {}, cleanup() {} };
  H.attach(/** @type {any} */ (api));
  if (host) state.speed = 8;
  return { pid, race, H, state, hear: (ev, ...a) => { for (const f of on[ev] ?? []) f(...a); } };
}

/** A race with a guest who is there throughout, one away for a minute and more of it, and one who comes to watch late. */
function online(setup = SETUP, people = PEOPLE) {
  let clock = 1000;
  const real = performance.now;
  performance.now = () => clock;
  try {
    /** @type {{ at: number, to: string, ev: string, m: any }[]} */ const wire = [];
    const guests = [], away = new Set();
    const host = device('pa', true, (ev, m) => { for (const g of guests) if (!away.has(g.pid)) wire.push({ at: clock + 60, to: g.pid, ev, m }); }, setup, people);
    const join = (pid) => { guests.push(device(pid, false, (ev, m) => { if (!away.has(pid)) wire.push({ at: clock + 60, to: 'pa', ev, m: [pid, m] }); }, setup, people)); };
    join('pb'); join('pc');
    // (the messages are decoded for the host, as its session does)
    const { decodeInput } = /** @type {any} */ (online.P);
    let left = false, back = false, late = false;
    for (let k = 0; k < 20000 && !host.race.done; k++) {
      clock += 50;
      const t = host.race.t;
      if (!left && t > 150) { left = true; away.add('pc'); }
      if (left && !back && t > 215) host.hear('gone', 'pc');
      if (!back && t > 330) { back = true; away.delete('pc'); host.hear('back', 'pc'); }
      if (!late && t > 420) { late = true; join('late'); }
      const pb = guests[0], B = pb.race.humans[1];
      if (pb.race.t > 60 && pb.race.t < 70) { B.ctrl.touched = true; B.ctrl.dialSet = true; B.ctrl.effort = 1.02; }
      // (pressed while one is away, who runs on without it: their race parts from the host's)
      const A = host.race.humans[0];
      if (t > 180 && t < 190) { A.ctrl.touched = true; A.ctrl.dialSet = true; A.ctrl.effort = 1.06; A.ctrl.steer = 1; }
      if (t > 200 && t < 210) A.ctrl.steer = 0;
      while (wire.length && wire[0].at <= clock) {
        const w = wire.shift();
        if (w.to === 'pa') host.hear(w.ev, w.m[0], decodeInput(w.m[1])); else guests.find((g) => g.pid === w.to)?.hear(w.ev, w.m);
      }
      host.H.advance(0.05); host.H.frame(0.05);
      for (const g of guests) g.H.advance(0.05);
    }
    host.H.ended();
    const before = guests.map((g) => ({ pid: g.pid, outs: g.race.outs.map((r) => [r.idx, r.place, r.out.t]) }));
    clock += 5000;
    for (const w of wire) if (w.to !== 'pa') guests.find((g) => g.pid === w.to)?.hear(w.ev, w.m);
    return { host, guests, before };
  } finally { performance.now = real; }
}
online.P = await import('../js/net/protocol.js');

const cutTable = (race) => [...race.outs].sort((a, b) => a.place - b.place).map((r) => [r.idx, r.place, r.out.cut.k, Math.round(r.out.t * 1000), Math.round(r.out.gap * 100) / 100]);
const near = (a, b) => a.length === b.length && a.every((x, i) => x.every((v, j) => Math.abs(v - b[i][j]) <= (j > 2 ? 2 : 0)));

test('guillotine online: a guest, one who was away and came back, and one who came late all have the same cuts', () => {
  const { host, guests, before } = online(), want = cutTable(host.race);
  assert.ok(host.race.done && host.race.outs.length === 79, 'the race is run, and 79 are out');
  for (const [i, g] of guests.entries()) {
    assert.ok(near(cutTable(g.race), want), `${g.pid}: everyone out, their places, at which cut and when`);
    assert.ok(before[i].outs.length > 70, `${g.pid} had most of it before the results came (${before[i].outs.length})`);
    assert.ok(g.race.done, `${g.pid}: the race is over`);
    assert.deepEqual(g.race.results().map((x) => x.r.idx), host.race.results().map((x) => x.r.idx), `${g.pid}: the same results`);
    assert.deepEqual(g.race.cuts.map((c) => [c.last?.idx, c.over]), host.race.cuts.map((c) => [c.last?.idx, c.over]), `${g.pid}: the last to go on at each`);
    assert.ok(g.race.outs.every((r) => r.done && r.time === null) && g.race.finishers.every((r) => !r.out));
  }
  // (the one there throughout, and the one away for a while, had worked every one of them out for itself, to the last bit)
  const exact = new Map(host.race.outs.map((r) => [r.idx, r.out.t]));
  assert.equal(before[0].outs.length, 79);
  for (const [idx, , at] of before[0].outs) assert.equal(at, exact.get(idx), 'the one there throughout ran the same race');
  for (const [idx, , at] of before[1].outs) assert.equal(at, exact.get(idx), 'and the one who came back');
  assert.ok(before[2].outs.some(([idx, , at]) => at !== exact.get(idx)), 'the late one was told');
});

test('guillotine online: watching one adds nothing to your list; running one does', (t) => {
  const { guests } = online({ ...SETUP, field: 'people' });
  ownStore(t);
  assert.deepEqual(keepCuts(guests[2].race), []); assert.equal(cutBook().standard, undefined);
  assert.equal(keepCuts(guests[0].race).length, 1); assert.equal(cutBook().standard?.n, 1);
});

test('guillotine online: only people, four of them, one out at a time', () => {
  const setup = { ...SETUP, field: 'people' }, { host, guests } = online(setup), want = cutTable(host.race);
  assert.deepEqual(host.race.cuts.map((c) => c.keep), [3, 2]);
  for (const g of guests) assert.ok(near(cutTable(g.race), want), g.pid);
});

test('guillotine online: the setting is checked, and is only a guillotine race where there can be one', () => {
  assert.equal(cleanSetup(SETUP, CHECKS)?.cuts, 'standard');
  assert.equal('cuts' in /** @type {any} */ (cleanSetup({ ...SETUP, cuts: 'nonsense' }, CHECKS)), false);
  const { cuts: _, ...plain } = SETUP;
  assert.notEqual(raceCheck(buildMpRace(SETUP, PEOPLE)), raceCheck(buildMpRace(plain, PEOPLE)), 'a game that does not know the rule is told its race differs');
  assert.equal(buildMpRace({ ...SETUP, field: 'people' }, PEOPLE.slice(0, 3)).cuts, null, 'three people race an ordinary race');
  assert.equal(cutsIn({ ...SETUP, kind: 'track', place: 'hayward', ev: 1600 }), null, 'no room in a 1600');
  for (const n of [1, 3, 9]) for (const div of ['hsB', 'proM']) for (const field of ['dual', 'inv', 'people']) for (const o of [{ kind: 'xc', place: 'vcp', ev: 0 }, { kind: 'track', place: 'hayward', ev: 5000 }]) {
    const s = { ...SETUP, ...o, div, field, cuts: undefined }, H = Array.from({ length: n }, (_, i) => ({ ...PEOPLE[i % 4], pid: `p${i}` }));
    assert.equal(fieldSize(s, H), buildMpRace(s, H).runners.length, `${n} ${div} ${field} ${s.kind}`);
  }
});

test('guillotine online: what is told of the cuts survives the trip, and an ordinary race says nothing of them', () => {
  const race = /** @type {any} */ (buildMpRace(SETUP, PEOPLE)), n = race.runners.length;
  while (race.outs.length < 30) race.step(0.1);
  const cut = cutsOf(race), o = { rid: 1, q: 1, sp: 2 }, f = decodeWireFrame(encodeSnapBin(race, { ...o, cut }), n);
  assert.deepEqual(/** @type {any} */ (f).c, cut);
  assert.deepEqual(encodeSnapBin(race, { ...o, cut: null }), encodeSnapBin(race, o));
  assert.deepEqual(cleanCuts([1, 5, 2], n), []);
  assert.deepEqual(cleanCuts([n, 5000, 2, 1, 3, 5000, 4, 1], n), [3, 5000, 4, 1], 'no such runner');
});
