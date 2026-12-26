// The race's sound (js/audio.js) with nothing to play it on: a stand-in for the browser's audio that counts what is asked
// of it, so what a race would start can be held to its limits. How it sounds isn't tested here (tools/sound/rec.cjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { kinds } from './raceKinds.mjs';
import { crowdSamples } from '../js/voices.js';

/** every sound started: when, and until when */ const played = /** @type {{ at: number, end: number }[]} */ ([]);
let now = 0;
const param = () => { const p = { value: 0, cancelScheduledValues: ok, setValueAtTime: ok, setTargetAtTime: ok, exponentialRampToValueAtTime: ok, linearRampToValueAtTime: ok }; return p; };
function ok(/** @type {number} */ v) { assert.ok(Number.isFinite(v), `a level or a pitch that isn't a number: ${v}`); }
const node = (o = {}) => ({ connect() {}, disconnect() {}, addEventListener() {}, gain: param(), frequency: param(), Q: param(), pan: param(), playbackRate: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), ...o });
const source = () => { /** @type {any} */ const s = node({ start(at = now, _o = 0, d = Infinity) { s.p = { at, end: s.loop ? Infinity : at + d }; if (!s.loop) played.push(s.p); }, stop(at = now) { if (s.p) s.p.end = at; } }); return s; };
class Ctx {
  createChannelSplitter() { return node(); }
  sampleRate = 8000; state = 'running'; destination = node();
  get currentTime() { return now; }
  createGain() { return node(); } createBiquadFilter() { return node(); } createStereoPanner() { return node(); } createDynamicsCompressor() { return node(); }
  createWaveShaper() { return node(); }
  createOscillator() { return source(); } createBufferSource() { return source(); }
  createBuffer(/** @type {number} */ _c, /** @type {number} */ n, /** @type {number} */ sr) { const d = new Float32Array(n); return { length: n, sampleRate: sr, duration: n / sr, getChannelData: () => d }; }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
}

test('without audio every way into the sound does nothing, and throws nothing', async () => {
  const { sound } = await import('../js/audio.js?none'), race = (await kinds()).t1500(3);
  assert.equal(sound.available(), false);
  sound.unlock(); sound.begin(race); sound.update({ race, focus: race.player, P: race.player }); sound.preview(); sound.end();
});

/** a race run with its sound @param {string} kind @param {{ from?: number, secs: number, speed: number, view?: string }} o */
async function run(kind, { from = 0, secs, speed, view = 'chase' }) {
  globalThis.AudioContext = /** @type {any} */ (Ctx);
  const { sound } = await import('../js/audio.js'), race = (await kinds())[kind](3), P = race.player, dt = 1 / 60;
  now = 0;
  while (race.t < from) race.step(dt);
  sound.begin(race); sound.unlock(); played.length = 0;
  let most = 0;
  for (let k = 0; k < secs * 60; k++) {
    for (let j = 0; j < speed; j++) race.step(dt);
    for (const r of race.runners) r.phase += dt * (0.55 + r.v * 0.18) * Math.PI * 2 * Math.min(speed, 2.5);
    now += dt; sound.update({ race, focus: P, P, speed, dt, view });
    if (k % 6 === 0) most = Math.max(most, played.filter((p) => p.at <= now && p.end > now).length);
  }
  sound.end(true);
  return { race, most, perSec: played.length / secs };
}

test('a full field at the gun: no more sounds at once than a phone can mix', async () => {
  const { most, perSec } = await run('mtsac210', { secs: 10, speed: 1 });
  assert.ok(perSec > 5, `the race is silent: ${perSec} a second`);
  assert.ok(most <= 90, `${most} at once`); assert.ok(perSec <= 200, `${perSec} a second`);
});
test('sped up it goes quieter, not into a clatter', async () => {
  for (const speed of [8, 32]) { const { perSec } = await run('mtsac210', { from: 30, secs: 4, speed }); assert.ok(perSec < 3, `${speed}x: ${perSec} a second`); }
});
test('a race heard is the race it would have been', async () => {
  const { race } = await run('vcp154', { secs: 20, speed: 1 }), alone = (await kinds()).vcp154(3);
  for (let k = 0; k < 1200; k++) alone.step(1 / 60);
  assert.deepEqual(race.runners.map((/** @type {any} */ r) => [r.s, r.l, r.v, r.w]), alone.runners.map((/** @type {any} */ r) => [r.s, r.l, r.v, r.w]));
});
test('the crowd\'s voices are the same every time, in range, and loop without a click', () => {
  const make = () => { const V = crowdSamples(); let r = V.next(); while (!r.done) r = V.next(); return r.value; }, a = make(), b = make();
  assert.equal(a.length, 2);
  a.forEach((x, i) => {
    assert.deepEqual(x, b[i]);
    let top = 0, step = 0; for (let k = 0; k < x.length; k++) { top = Math.max(top, Math.abs(x[k])); if (k) step = Math.max(step, Math.abs(x[k] - x[k - 1])); }
    assert.ok(top > 0.5 && top <= 1, `its peak: ${top}`); assert.ok(Math.abs(x[0] - x[x.length - 1]) <= step, 'a step at the join');
  });
});
test('a race opened while the crowd\'s voices are still being made has its crowd', async () => {
  globalThis.AudioContext = /** @type {any} */ (Ctx);
  const { sound } = await import('../js/audio.js?again'), K = await kinds();
  const open = () => { const race = K.t1500(3); sound.begin(race); sound.unlock(); sound.update({ race, focus: race.player, P: race.player }); return sound._debug().sess.beds.srcs; };
  const first = open(), n = first.length, second = open();
  assert.equal(second.length, n, 'the voices were ready at once: this test tests nothing');
  for (let k = 0; k < 400 && second.length === n; k++) await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(second.length, n + 4); assert.equal(first.length, n);
  sound.end(true);
});
test('the loudest tops are rounded off, never cut flat, and all below them is left alone', async () => {
  const { TOPS, topsCurve } = await import('../js/audio.js'), c = topsCurve(), at = (/** @type {number} */ x) => { const p = ((x / TOPS.over + 1) / 2) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(p)); return c[i] + (c[i + 1] - c[i]) * (p - i); };
  for (let x = -TOPS.from; x <= TOPS.from; x += 0.0137) assert.ok(Math.abs(at(x) - x) < 1e-6, `${x} became ${at(x)}`);
  for (let i = 1; i < c.length; i++) assert.ok(c[i] >= c[i - 1]);
  assert.ok(c[c.length - 1] < 1 && at(1.5) > 0.95);
});
test('the runners around you: eight at most, their own feet, and nobody once it\'s sped up', async () => {
  const { Kit, Near } = await import('../js/soundKit.js'), race = (await kinds()).mtsac210(3), f = race.player, dt = 1 / 60, ac = new Ctx(), kit = new Kit(ac), near = new Near(kit, node());
  now = 0; played.length = 0; for (let k = 0; k < 600; k++) race.step(dt);
  const go = (/** @type {number} */ speed) => {
    let steps = 0, most = 0; const buf = ac.createBuffer(1, 800, 8000), last = new Map();
    for (let k = 0; k < 300; k++) {
      race.step(dt); now += dt; for (const r of race.runners) r.phase += dt * (0.55 + r.v * 0.18) * Math.PI * 2;
      near.frame(race, f, dt, speed, (r, s) => { steps++; assert.notEqual(r, f); if (last.has(r)) assert.ok(now - last.get(r) > 0.2, 'two steps at once'); last.set(r, now); kit.play(buf, s.g); });
      const on = near.strips.filter((s) => s.who); most = Math.max(most, on.length); assert.equal(new Set(on.map((s) => s.who)).size, on.length, 'one runner on two channels');
    }
    return { steps, most };
  };
  const a = go(1), b = go(8);
  assert.equal(a.most, 8); assert.ok(a.steps > 60 && a.steps < 150, `${a.steps} steps in 5 s`); assert.deepEqual(b, { steps: 0, most: 0 });
  assert.ok(kit.live <= kit.max);
});
// the sounds of js/raceSounds.js, on or off: every one of them by itself and all of them at once
for (const on of [['start'], ['pack'], ['crowd'], ['ground'], ['start', 'pack', 'crowd', 'ground']]) test(`from samples (${on.join(', ')}): in a full field, on a track, from the side, sped up, and the same race`, async () => {
  const { ON, settled } = await import('../js/raceSounds.js'), was = { ...ON };
  for (const k of /** @type {(keyof typeof ON)[]} */ (Object.keys(ON))) ON[k] = on.includes(k);
  try {
    // (asked for by a race, made between turns of the page, and taken in one a frame)
    for (let k = 0; k < 60; k++) { for (const kind of ['mtsac210', 't1500']) await run(kind, { secs: 0.4, speed: 1 }); if (settled()) break; await new Promise((r) => { setTimeout(r, 400); }); }
    assert.ok(settled(), 'the samples never came');
    for (const [kind, view] of [['mtsac210', 'chase'], ['mtsac210', 'side'], ['t1500', 'chase']]) {
      const { most, perSec, race } = await run(kind, { secs: 10, speed: 1, view }), alone = (await kinds())[kind](3);
      assert.ok(perSec > 3, `silent: ${perSec} a second`); assert.ok(most <= 90, `${most} at once`); assert.ok(perSec <= 200, `${perSec} a second`);
      for (let k = 0; k < 600; k++) alone.step(1 / 60);
      assert.deepEqual(race.runners.map((/** @type {any} */ r) => [r.s, r.l, r.v]), alone.runners.map((/** @type {any} */ r) => [r.s, r.l, r.v]));
    }
    for (const speed of [8, 32]) { const { perSec } = await run('mtsac210', { from: 30, secs: 4, speed }); assert.ok(perSec < 3, `${speed}x: ${perSec} a second`); }
  } finally { Object.assign(ON, was); }
});
test('the crowd stands where the camera behind draws it', async () => {
  const { fansOf } = await import('../js/raceSounds.js'), { ChaseView } = await import('../js/render/chase.js'), { ChaseScenery } = await import('../js/render/chaseScenery.js'), K = await kinds();
  for (const kind of ['vcp154', 'mtsac210']) {
    const race = K[kind](3), F = fansOf(race), sc = { track: race.track, theme: race.course.theme, course: race.course };
    // (nothing in anyone's way: which are left out for a wall or the course's other leg is the picture's alone to know)
    const cv = { sc, side: () => [1e6, 1e6], at: () => 0, hw: () => 3, fanOK: () => true, terrL: null }, deep = { sc, cv, th: sc.theme };
    let n = 0;
    for (let m = 0; m < race.D; m++) {
      const a = /** @type {any[]} */ ([]); ChaseView.prototype.fanNew.call(/** @type {any} */ (cv), a, m, []);
      const want = [...a, ...ChaseScenery.prototype.crowdAt.call(/** @type {any} */ (deep), m)].map((f) => f.side); n += want.length;
      assert.deepEqual(F[m].map((f) => f[0]), want, `${kind} at ${m} m`);
    }
    assert.ok(n > 100, `${n} people`);
  }
});
