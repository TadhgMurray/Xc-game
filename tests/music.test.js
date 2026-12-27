// The menu music starts at the first press a browser counts, keeps trying till it does, and stays off when it was left off or paused.
// (tools/music.cjs checks the same in a real browser.)
import test from 'node:test';
import assert from 'node:assert/strict';

/** @type {Record<string, Function[]>} */ let on = {};
let allowed = false; // the browser lets sound play
/** a node or param that takes any call and any setting @returns {any} */
const any = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : any()), set: () => true, apply: () => any() });
class Ctx {
  state = 'suspended'; currentTime = 0; sampleRate = 48000; destination = any(); /** @type {any} */ onstatechange = null; /** @type {Ctx | null} */ static last = null;
  constructor() { Ctx.last = this; }
  createDynamicsCompressor() { return any(); }
  createGain() { return any(); }
  createBuffer(/** @type {number} */ _c, /** @type {number} */ n) { return { getChannelData: () => new Float32Array(n) }; }
  async resume() { if (allowed && this.state !== 'running') { this.state = 'running'; this.onstatechange?.(); } }
}
for (const k of ['createBiquadFilter', 'createOscillator', 'createDelay', 'createWaveShaper', 'createBufferSource', 'createStereoPanner', 'createPeriodicWave', 'createConvolver']) /** @type {any} */ (Ctx.prototype)[k] = any;
const put = (/** @type {string} */ k, /** @type {any} */ v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
/** @type {Record<string, string>} */ let kept = {};
const listen = { addEventListener: (/** @type {string} */ k, /** @type {Function} */ f) => { (on[k] ??= []).push(f); }, removeEventListener() {} };
put('localStorage', { getItem: (/** @type {string} */ k) => kept[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { kept[k] = v; }, removeItem: (/** @type {string} */ k) => { delete kept[k]; } });
put('window', listen); put('AudioContext', Ctx); put('location', { search: '', href: 'http://x/', origin: 'http://x', pathname: '/' });
put('MutationObserver', class { observe() {} }); put('requestIdleCallback', (/** @type {Function} */ f) => f());
put('document', { ...listen, body: {}, hidden: false, querySelectorAll: () => [] });

let n = 0;
/** the game opened, as a visit finds it @param {object} [saved] */
async function visit(saved) {
  on = {}; allowed = false; Ctx.last = null; if (saved) kept = { 'harrier.music2': JSON.stringify(saved) };
  const { music } = await import(`../js/music/index.js?v=${n++}`); await music.init(); return music;
}
const press = async (/** @type {string} */ k, /** @type {any} */ e = { target: { closest: () => null } }) => { for (const f of on[k] ?? []) f(e); await new Promise((r) => setTimeout(r, 0)); };
const quit = (/** @type {any} */ m) => m._debug().playing && press('click', { target: { closest: () => ({ dataset: { mus: 'pause' } }) } }); // (its clock stopped)

test('the first press the browser counts starts it, however many came before', async () => {
  const m = await visit({}); assert.equal(m._debug().playing, false);
  await press('pointerdown'); assert.equal(m._debug().playing, false, 'a finger going down is not a press to a browser');
  allowed = true; await press('pointerup'); assert.equal(m._debug().playing, true);
  await quit(m);
});
test('stopped by the browser later, the next press or coming back to the tab starts it again', async () => {
  const m = await visit({}); allowed = true; await press('keydown'); const c = /** @type {Ctx} */ (Ctx.last);
  for (const k of ['click', 'visibilitychange']) { c.state = 'interrupted'; assert.equal(m._debug().playing, false); await press(k); assert.equal(m._debug().playing, true, k); }
  await quit(m);
});
test('paused or off, it stays so on the next visit', async () => {
  let m = await visit({}); allowed = true; await press('keydown'); await quit(m); assert.equal(m._debug().playing, false);
  kept = { ...kept }; m = await visit(); allowed = true; await press('click'); assert.equal(m._debug().playing, false, 'paused last time');
  m = await visit({ src: 'off' }); allowed = true; await press('click'); assert.equal(m._debug().playing, false); assert.equal(Ctx.last, null, 'nothing made for it');
});
