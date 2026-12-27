// The race through recordings (js/raceReal.js) and the new music (js/music/band.js), with stand-ins for the browser's audio and its
// fetch: what is fetched, what is started and when. How they sound isn't tested here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { kinds } from './raceKinds.mjs';

const CUTS = JSON.parse(fs.readFileSync(new URL('../data/sound/cuts.json', import.meta.url), 'utf8'));
let now = 0, down = false; /** @type {string[]} */ let asked = [];
/** every sound begun @type {{ at: number, end: number, loop: boolean, name: string, off: number, over?: () => void }[]} */ const played = [];
function ok(/** @type {number} */ v) { assert.ok(Number.isFinite(v), `a level or a pitch that isn't a number: ${v}`); }
const param = () => ({ value: 0, cancelScheduledValues: ok, setValueAtTime: ok, setTargetAtTime: ok, exponentialRampToValueAtTime: ok, linearRampToValueAtTime: ok });
const node = (o = {}) => ({ connect() {}, disconnect() {}, addEventListener() {}, gain: param(), frequency: param(), Q: param(), pan: param(), playbackRate: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), detune: param(), offset: param(), ...o });
const buffer = (/** @type {number} */ n, /** @type {number} */ sr, name = '') => { /** @type {Float32Array | null} */ let d = null; return { name, length: n, sampleRate: sr, duration: n / sr, getChannelData: () => (d ??= new Float32Array(n).fill(0.01)) }; };
const source = () => { /** @type {any} */ const s = node({ start(at = now, off = 0, d = Infinity) { s.p = { at: at || now, off, end: s.loop ? Infinity : (at || now) + Math.min(d, s.buffer?.duration ?? Infinity), loop: !!s.loop, name: s.buffer?.name ?? '' }; s.p.over = () => s.onended?.(); played.push(s.p); }, stop(at = now) { if (s.p) s.p.end = Math.min(s.p.end, at || now); } }); return s; };
class Ctx {
  sampleRate = 8000; state = 'running'; destination = node();
  get currentTime() { return now; }
  createGain() { return node(); } createBiquadFilter() { return node(); } createStereoPanner() { return node(); } createDynamicsCompressor() { return node(); } createWaveShaper() { return node(); } createConvolver() { return node(); } createDelay() { return node({ delayTime: param() }); } createChannelSplitter() { return node(); }
  createOscillator() { return source(); } createBufferSource() { return source(); }
  createBuffer(/** @type {number} */ _c, /** @type {number} */ n, /** @type {number} */ sr) { return buffer(n, sr); }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
  /** @param {{ name: string }} b */ decodeAudioData(b) { const n = b.name.replace('.mp3', ''), secs = CUTS[n]?.secs ?? 40; return Promise.resolve(buffer(secs * 400, 400, n)); }
}
const G = /** @type {any} */ (globalThis);
G.AudioContext = Ctx; G.OfflineAudioContext = Ctx;
let counting = false;
G.document = { baseURI: 'http://x/', hidden: false, addEventListener() {}, getElementById: () => null, querySelector: () => (counting ? {} : null), querySelectorAll: () => [] };
G.window = { addEventListener() {} };
G.fetch = (/** @type {string} */ u) => { const f = u.split('/').pop() ?? ''; asked.push(f); if (down) return Promise.reject(new Error('away')); return Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(fs.readFileSync(new URL(`../data/sound/${f}`, import.meta.url), 'utf8'))), arrayBuffer: () => Promise.resolve({ name: f, slice() { return this; } }) }); };
const { sound } = await import('../js/audio.js'), { REAL, settled } = await import('../js/raceReal.js'), { BAND, Band, NAMES, nextEight } = await import('../js/music/band.js'), { herd } = await import('../js/raceHerd.js');
const ORDER = [...BAND.songs], wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** @param {string} kind @param {{ from?: number, lead?: number, secs: number, speed?: number, on?: boolean, set?: (real: any, P: any) => void }} o */
async function run(kind, { from = 0, lead = 0, secs, speed = 1, on = true, set }) {
  REAL.on = on; now = 1; asked = []; const race = (await kinds())[kind](3), P = race.player ?? race.order[0], dt = 1 / 60; while (race.t < from) race.step(dt);
  sound.begin(race); sound.unlock(); const up = (d = dt) => sound.update({ race, focus: P, P, speed, dt: d, view: 'chase' });
  for (let k = 0; k < 40; k++) up(1e-6); for (let k = 0; k < 200 && (k < 3 || !settled() || (on && !sound._debug().sess?.real?.ready)); k++) { await wait(5); up(1e-6); }
  set?.(sound._debug().sess?.real, P); played.length = 0; let most = 0; const gun = now + lead;
  for (let k = 0; k < (lead + secs) * 60; k++) {
    counting = now > gun - 1.95 && now < gun;
    if (now >= gun) for (let j = 0; j < speed; j++) race.step(dt);
    for (const r of race.runners) r.phase += dt * (0.55 + r.v * 0.18) * Math.PI * 2 * Math.min(speed, 2.5);
    now += dt; for (const p of played) if (p.over && p.end <= now) { p.over(); p.over = undefined; }
    up(); if (k % 6 === 0) most = Math.max(most, played.filter((p) => !p.loop && p.at <= now && p.end > now).length);
    if (k % 300 === 0) await wait();
  }
  const real = sound._debug().sess?.real; sound.end(true); counting = false;
  return { race, real, most, gun, one: played.filter((p) => !p.loop), perSec: played.filter((p) => !p.loop).length / secs };
}
/** which piece of the files one was @param {{ name: string, off: number }} p */
const piece = (p) => Object.entries(CUTS[p.name]?.at ?? {}).find(([, L]) => /** @type {number[][]} */ (L).some(([t]) => Math.abs(t - p.off) < 0.002))?.[0] ?? null;

test('on for everyone; turned off, nothing is fetched and the race sounds as it did', async () => {
  assert.equal(REAL.on, true); assert.equal(BAND.on, true);
  const { real, one } = await run('vcp154', { secs: 3, on: false });
  assert.equal(real, null); assert.deepEqual(asked, []); assert.ok(one.length > 5);
});
test('on: only this course\'s grounds are fetched, once, and a full field stays within what a phone can mix', async () => {
  const a = await run('mtsac210', { secs: 10 });
  assert.ok(a.real?.ready); assert.ok(asked.includes('race.mp3')); assert.ok(!asked.includes('mud.mp3') && !asked.includes('rain.mp3'), asked.join());
  assert.ok(a.perSec > 2.5, `${a.perSec} a second`); assert.ok(a.most <= 40, `${a.most} at once`); assert.ok(a.one.some((p) => piece(p) === 'gun'), 'no gun');
  await run('mtsac210', { secs: 1 }); assert.deepEqual(asked, [], 'fetched again');
});
test('sped up nobody\'s steps are picked out', async () => {
  for (const speed of [4, 32]) { const { perSec } = await run('mtsac210', { from: 30, secs: 4, speed }); assert.ok(perSec < 2, `${speed}x: ${perSec} a second`); }
});
test('a race heard is the race it would have been', async () => {
  const { race } = await run('vcp154', { secs: 20 }), alone = (await kinds()).vcp154(3); for (let k = 0; k < 1200; k++) alone.step(1 / 60);
  const of = (/** @type {any} */ x) => x.runners.map((/** @type {any} */ r) => [r.s, r.l, r.v, r.w]); assert.deepEqual(of(race), of(alone));
});
test('a heart before the gun, faster as it comes, and none after; no hard breathing early on', async () => {
  const { one, gun } = await run('vcp154', { lead: 12, secs: 15 }), beats = one.filter((p) => p.name === '' && p.at < gun).map((p) => p.at), late = one.filter((p) => p.at > gun + 0.05);
  assert.ok(beats.length > 10, `${beats.length} beats`); const gaps = beats.slice(1).map((t, i) => t - beats[i]); assert.ok(gaps[gaps.length - 1] < gaps[0] - 0.2, `${gaps[0]} then ${gaps[gaps.length - 1]}`);
  assert.ok(!late.some((p) => p.name === '' && Math.abs(p.end - p.at - 0.62) < 0.01), 'a beat after the gun'); assert.ok(!late.some((p) => piece(p) === 'hard'), 'hard breathing in the first seconds');
});
test('hard breathing in the middle of a race, where there is hardly a crowd, though nobody is spent yet', async () => {
  const { race, one } = await run('vcp154', { from: 330, secs: 40 }), P = race.player, n = one.filter((p) => piece(p) === 'hard').length;
  assert.ok(P.s / race.D > 0.3 && race.D - P.s > 500 && P.w / P.ph.dprime > 0.25, `at ${P.s} of ${race.D}, ${P.w / P.ph.dprime} left`); assert.ok(n >= 5, `${n} breaths`);
});
test('a cowbell at a few places and a bullhorn once or twice, where there are people, never two together, in the woods or at the start', async () => {
  const { noisesOf, fansOf } = await import('../js/raceReal.js'), { RNG } = await import('../js/util.js'), { soloRace } = await import('../js/ui/quick.js'), { COURSES } = await import('../js/data/courses.js'); let some = 0;
  for (const c of COURSES) for (const div of ['hsB', 'colM']) {
    const race = soloRace(new RNG(5), /** @type {any} */ ({ kind: 'xc', course: c.id, div, field: 'champ', role: 'race', level: 'star', str: 'allround', name: 'A B', players: 1, mp: [] })), L = noisesOf(race, fansOf(race), Math.random), horns = L.filter((q) => q.horn).length;
    assert.ok(horns <= 2 && L.length - horns <= 4, `${c.id}: ${L.length}`); if (horns && L.length > 2) some++;
    for (const q of L) { assert.ok(q.m >= 250 && q.m <= race.D - 40, `${c.id}: at ${q.m}`); assert.notEqual(race.track.terr[race.track.idx(q.m)], 'woods'); for (const o of L) assert.ok(o === q || Math.abs(o.m - q.m) >= 220, `${c.id}: ${o.m} and ${q.m}`); }
  }
  assert.ok(some > COURSES.length, `${some} races with both`);
  // heard as they're passed, one side, a bell for a few seconds and a shout once; not again behind you, nor when it's sped up
  const set = (/** @type {any} */ real, /** @type {any} */ P) => { real.noises = [{ m: P.s + 40, sd: 1, horn: false, next: 0 }, { m: P.s + 260, sd: -1, horn: true, next: 0 }]; };
  const of = (/** @type {{ one: typeof played }} */ x, /** @type {string} */ k) => x.one.filter((p) => piece(p) === k), a = await run('vcp154', { from: 100, secs: 65, set }), bells = of(a, 'bell'), horn = of(a, 'horn');
  assert.ok(bells.length >= 1 && bells.length <= 3, `${bells.length} bells`); assert.equal(horn.length, 1); assert.ok(horn[0].at > Math.max(...bells.map((p) => p.end)) + 10);
  const b = await run('vcp154', { from: 100, secs: 12, speed: 8, set }); assert.equal(of(b, 'bell').length + of(b, 'horn').length, 0);
});
test('its files can\'t be had: the race sounds as it did', async () => {
  const fresh = await import('../js/raceReal.js?away'); down = true; fresh.REAL.on = true; const race = (await kinds()).vcp154(3), ac = /** @type {any} */ (new Ctx());
  fresh.RaceReal.prepare(race); const r = /** @type {any} */ (fresh.RaceReal.for(ac, race, /** @type {any} */ ({ quiet: () => false }))); await wait(20); down = false;
  assert.equal(r.frame({ race, focus: race.player, speed: 1, dt: 0.016 }), false);
});
test('muted: nothing fetched, nothing started; a race ended leaves nothing playing, whoever it was for', async () => {
  const quiet = await import('../js/raceReal.js?muted'); asked = []; quiet.REAL.on = true; const K = await kinds(), ac = /** @type {any} */ (new Ctx()), race = K.vcp154(3);
  const r = /** @type {any} */ (quiet.RaceReal.for(ac, race, /** @type {any} */ ({ quiet: () => true }))); for (let k = 0; k < 100; k++) assert.equal(r.frame({ race, focus: race.player, speed: 1, dt: 0.2 }), true); assert.deepEqual(asked, []);
  for (const kind of Object.keys(K)) { const { real } = await run(kind, { secs: 2 }); assert.ok(real?.ready, kind); const left = played.filter((p) => p.loop && p.end > now + 0.01); assert.equal(left.length, 0, `${kind}: ${left.length} still going`); }
});
test('the field\'s feet: the same for the same seed, level, and no step at the join', () => {
  const x = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 7) * 0.1), o = { runs: [x], from: 32000, rate: 22050, n: 4, secs: 1, seed: 5 }, [L, R] = herd(o), [M] = herd(o);
  assert.deepEqual(L, M); let e = 0; for (let i = 0; i < L.length; i++) e += L[i] ** 2 + R[i] ** 2; assert.ok(Math.abs(Math.sqrt(e / L.length / 2) - 0.08) < 1e-3);
  let step = 0; for (let i = 1; i < L.length; i++) step = Math.max(step, Math.abs(L[i] - L[i - 1])); assert.ok(Math.abs(L[0] - L[L.length - 1]) <= step * 1.5);
});
test('the music through a race: in after the gun, the last 400 on a bar, its ending at the line, then the menu\'s', async () => {
  BAND.songs = ['chase']; now = 10; played.length = 0; const b = new Band(/** @type {any} */ (new Ctx()), /** @type {any} */ (node())), race = /** @type {any} */ ({ t: 0, D: 1000 }), r = /** @type {any} */ ({ s: 0, done: false }), o = { paused: false, speed: 1, beside: true };
  b.setScene('race', 0.4); b.play(); for (let k = 0; k < 40; k++) { b.race(race, r, o); await wait(k > 28 ? 2 : 0); }
  assert.equal(played.length, 0, 'before the gun'); const L = /** @type {any} */ (b.bar);
  const go = async (/** @type {number} */ secs) => { for (let k = 0; k < secs * 60; k++) { now += 1 / 60; race.t += 1 / 60; if (!r.done) r.s += 0.1; if (r.s >= 1000) r.done = true; b.race(race, r, o); if (k % 12 === 0) b.pump(); if (k % 600 === 0) await wait(); } };
  await go(260); assert.equal(b.beside, true); b.setScene('menu', 0.3); assert.equal(b.beside, false, 'left at the race\'s level'); b.pause(); const P = played.map((p) => p.name.split('-')[1].replace(/^[qmfxt]\d$/, 'race')).filter((x, i, a) => x !== a[i - 1]);
  assert.deepEqual(P, ['race', 'last', 'end', 'menu']);
  const first = played[0], last = /** @type {any} */ (played.find((p) => p.name === 'chase-last')); assert.ok(first.at > 10.9 && first.at < 11.2, `in at ${first.at - 10}`);
  const bars = (last.at - first.at) / L.race; assert.ok(Math.abs(bars - Math.round(bars)) < 0.05, `${bars} bars`);
});
test('a race\'s music, eight bars at a time: quiet and big, on the beat of the one before, fetched as it comes, and hardly the same twice', async () => {
  BAND.songs = ['drumline']; now = 10; asked = []; played.length = 0; const b = new Band(/** @type {any} */ (new Ctx()), /** @type {any} */ (node())), race = /** @type {any} */ ({ t: 0, D: 8000 }), r = /** @type {any} */ ({ s: 0, done: false }), o = { paused: false, speed: 1, beside: true };
  b.setScene('race', 0.4); b.play(); for (let k = 0; k < 300 * 60; k++) { if (k > 60) { now += 1 / 60; race.t += 1 / 60; r.s += 0.09; } b.race(race, r, o); if (k % 12 === 0) { b.pump(); await wait(); } if (k === 60 * 30) assert.ok(asked.length < 8, `${asked.length} files in the first half minute`); }
  b.pause(); BAND.songs = ORDER; const L = /** @type {any} */ (b.bar).race * 8, S = played.filter((p) => p.name[9] !== 't'), T = played.filter((p) => p.name[9] === 't'); assert.ok(S.length > 18, `${S.length}`); assert.equal(new Set(asked).size, asked.length, 'fetched twice');
  S.forEach((p, i) => { if (i) assert.ok(Math.abs(p.at - S[i - 1].at - L) < 0.001, `a gap at ${i}`); }); for (const p of T) assert.ok(S.some((q) => q.at === p.at), 'a tune off by itself');
  const had = /** @type {import('../js/music/band.js').Eight[]} */ ([]); for (let k = 0; k < 110; k++) had.push(nextEight(had)); // (an 8K at 1x, 25 minutes)
  had.forEach((e, i) => { if (i) { assert.notEqual(e.back, had[i - 1].back); if (e.tune) { assert.notEqual(e.tune, had[i - 1].tune); assert.ok(!had.slice(Math.max(0, i - 20), i).some((x) => x.back === e.back && x.tune === e.tune), `${e.back} with ${e.tune} again at ${i}`); } } });
});
test('the songs: Chase first and every other one, never the same twice running; one picked is the only one', () => {
  BAND.songs = ORDER; const b = new Band(/** @type {any} */ (new Ctx()), /** @type {any} */ (node())), L = [b.song]; for (let k = 0; k < 20; k++) { b.setScene('race', 0.4); b.setScene('menu', 0.3); L.push(b.song); }
  assert.equal(L[0], 'chase'); assert.deepEqual([...new Set(L)].sort(), ['backroads', 'bus', 'chase', 'drumline', 'light', 'night']); const R = L.slice(1); assert.equal(R[0], 'chase', 'the first race has the song the menu had');
  assert.ok(R.every((x, i) => !i || x !== R[i - 1]), R.join()); assert.ok(R.filter((x) => x === 'chase').length >= R.length / 2);
  b.choose('night'); for (let k = 0; k < 4; k++) { b.setScene('race', 0.4); assert.equal(b.song, 'night'); b.setScene('menu', 0.3); } b.choose(''); b.newSong(); assert.equal(b.song, 'chase');
});
test('every file there is a place for is there', () => {
  for (const f of Object.keys(CUTS)) assert.ok(fs.existsSync(new URL(`../data/sound/${f}.mp3`, import.meta.url)), f);
  for (const s of Object.keys(NAMES)) for (const k of ['menu', 'last', 'end', 'q1', 'q2', 'm1', 'm2', 'f1', 'f2', 'x1', 'x2', 't1', 't2', 't3', 't4', 't5', 't6']) assert.ok(fs.existsSync(new URL(`../data/sound/${s}-${k}.mp3`, import.meta.url)), `${s}-${k}`);
});
