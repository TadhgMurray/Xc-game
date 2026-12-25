// An online race the host skips to the end of (js/ui/multiNet.js hold, js/ui/runOut.js): while it is run on in slices the others hear
// of it as it stood, stay in step, and end with the host's results; the results are those of the race run on in one go.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } });
const { buildMpRace } = await import('../js/ui/quickMulti.js');
const { netHooks } = await import('../js/ui/multiNet.js');
const { decodeInput, decodeWireFrame } = await import('../js/net/protocol.js');

const { cleanSky } = await import('../js/net/skySync.js');
const { weatherText } = await import('../js/ui/results.js');
const { raceDay } = await import('../js/sim/rating.js');

const PEOPLE = ['pa', 'pb'].map((pid, i) => ({ pid, name: `Person ${'AB'[i]}`, kit: ['red', 'blue'][i], level: 'star', str: 'allround' }));
const table = (race) => race.runners.map((r) => [r.idx, r.done, r.time == null ? null : Math.round(r.time * 1000), r.place]);

/** @param {any} setup @param {'slices' | 'at once'} how */
function run(setup, how) {
  let clock = 1000;
  const real = performance.now, every = globalThis.setInterval;
  /** @type {(() => void)[]} */ const timers = [];
  performance.now = () => clock;
  // (the host's own timer, which goes on while its picture stands)
  globalThis.setInterval = /** @type {any} */ ((f, ms) => { if (ms === 250) timers.push(f); return 0; });
  try {
    /** @type {any[]} */ const wire = [];
    let ended = 0, resync = 0, still = false;
    /** @type {any[]} */ const told = [];
    const device = (pid, host, send) => {
      const race = buildMpRace(setup, PEOPLE), on = {}, state = { speed: 8, countdown: 0, paused: false }, el = { style: {} };
      const S = { pid, lobby: { rid: 1 }, on: (ev, f) => { (on[ev] ??= []).push(f); return () => {}; }, say: () => true, sendSnap: (m) => send('snap', m),
        sendInput: (m) => send('input', m), finish: (fin, cut, sky) => send('lobby', { rid: 1, ph: 'done', res: { rid: 1, fin, cut, sky: cleanSky(JSON.parse(JSON.stringify(sky ?? null))) } }) };
      const H = netHooks(race, /** @type {any} */ (S), { host });
      const api = { root: { classList: { add() {}, remove() {} } }, state, app: { toast() {} }, setSpeed: (v) => { state.speed = v; }, overlay: () => el, closeOverlay() {},
        end() { ended++; }, cleanup() {} };
      H.attach?.(/** @type {any} */ (api));
      if (host) state.speed = 8;
      return { race, H, state, hear: (ev, ...a) => { for (const f of on[ev] ?? []) f(...a); } };
    };
    const host = device('pa', true, (ev, m) => { if (still && ev === 'snap') told.push(decodeWireFrame(m)); wire.push({ at: clock + 60, to: 'pb', ev, m }); });
    const guest = device('pb', false, (ev, m) => { const d = decodeInput(m); if (d?.resync) resync++; wire.push({ at: clock + 60, to: 'pa', ev, m: d }); });
    for (const r of [...host.race.humans, ...guest.race.humans]) Object.assign(r.ctrl, setup.cuts ? { auto: false, touched: true, dialSet: true, effort: 0.7 } : { auto: true, touched: true }); // (slow: out early)
    const carry = () => { while (wire.length && wire[0].at <= clock) { const w = wire.shift(); if (w.to === 'pa') host.hear(w.ev, 'pb', w.m); else guest.hear(w.ev, w.m); } };
    for (let k = 0; k < 40000 && !(host.race.humans.every((r) => r.done) && host.race.t % 5 > 3); k++) {
      clock += 50; carry(); host.H.advance?.(0.05); host.H.frame?.(0.05); guest.H.advance?.(0.05);
    }
    assert.ok(!host.race.done && host.H.canFinish?.(), 'some are still running when the players are in');
    const t = host.race.t, dry = weatherText(host.race);
    host.state.paused = true;
    if (how === 'at once') host.race.simulateToEnd(0.25);
    else {
      host.H.hold?.(); still = true;
      let n = 0;
      for (const g = host.race.endSteps(0.25); !g.next().done;) {
        // (a slow phone: 8 s of slices, and a press that comes late)
        if (++n % 8) continue;
        clock += 250; carry(); for (const f of timers) f(); guest.H.advance?.(0.25);
        if (n === 80) host.hear('input', 'pb', { rid: 1, effort: 1.3, surge: true, follow: false, auto: false, touched: true, dip: false, steer: 1, resync: true, steerAssist: false });
      }
      clock += 1000; for (const f of timers) f();
      assert.ok(host.race.done && n > 100);
      still = false;
    }
    assert.equal(ended, 0, 'only the screen ends it');
    host.H.ended?.(); clock += 1000; carry();
    return { t, dry, host, guest, told, resync };
  } finally { performance.now = real; globalThis.setInterval = every; }
}

for (const [name, setup] of /** @type {[string, any][]} */ ([
  ['cross country', { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 77 }],
  ['both players cut before the rain comes', { kind: 'xc', place: 'mtsac', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 38, cuts: 'brutal' }],
  ['wet, another course', { kind: 'xc', place: 'mtsac', div: 'hsG', ev: 0, field: 'inv', weather: 'rain', seed: 5 }],
])) test(`online, ${name}: skipped to the end in slices, the same race on both devices as at once`, () => {
  const a = run(setup, 'at once'), b = run(setup, 'slices');
  assert.equal(b.t, a.t);
  assert.deepEqual(table(b.host.race), table(a.host.race));
  assert.deepEqual(table(b.guest.race), table(b.host.race));
  assert.deepEqual(table(a.guest.race), table(a.host.race));
  // and the results page says the same of the day on both, though the guest's race stopped where the host's was skipped
  assert.equal(weatherText(b.guest.race), weatherText(b.host.race));
  assert.deepEqual(raceDay(b.guest.race), raceDay(b.host.race));
  if (setup.cuts) assert.notEqual(b.dry, weatherText(b.host.race), 'the weather turned after the players were out');
  // told all the while, of one tick, standing still, with nothing for the guest to fall out of step over
  assert.ok(b.told.length > 10, `${b.told.length}`);
  assert.equal(new Set(b.told.map((m) => `${m.kind} ${m.tick} ${m.ck}`)).size, 1);
  assert.equal(b.told[0].kind, 'lockstep');
  assert.equal(b.resync, a.resync);
});
