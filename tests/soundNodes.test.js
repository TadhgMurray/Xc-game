// The nodes short sounds go through, used again (js/soundNodes.js): never while something still sounds through them, and few made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SoundNodes } from '../js/soundNodes.js';

/** a stand-in for the browser's audio: what each node is connected to, and what its levels were set to */
function world() {
  const made = { filter: 0, gain: 0, pan: 0 }, ac = { currentTime: 0 };
  const param = () => ({ value: -1, cleared: 0, cancelScheduledValues() { this.cleared++; } });
  const node = (/** @type {'filter' | 'gain' | 'pan'} */ k) => { made[k]++; return { to: /** @type {any} */ (null), gain: param(), frequency: param(), Q: param(), pan: param(), type: '', connect(/** @type {any} */ d) { assert.equal(this.to, null, 'still connected'); this.to = d; }, disconnect() { this.to = null; } }; };
  const a = /** @type {any} */ (Object.assign(ac, { createBiquadFilter: () => node('filter'), createGain: () => node('gain'), createStereoPanner: () => node('pan') }));
  const src = () => /** @type {any} */ ({ to: null, onended: null, connect(/** @type {any} */ d) { this.to = d; }, disconnect() { this.to = null; } });
  return { made, a, N: new SoundNodes(a), src };
}
const out = /** @type {any} */ ({ name: 'out' });

test('a chain is kept once its last sound has ended and its filter has rung out, and used for the next', () => {
  const { made, a, N, src } = world(), p = N.pan(0.4, out), g = /** @type {any} */ (N.gain(p)), f = /** @type {any} */ (N.filter('lowpass', 400, 1, g)), g2 = N.gain(p), s = src(), o = src();
  N.play(s, f); N.play(o, g2);
  s.onended(); assert.equal(f.to, g, 'the filter was cut off as it rang'); assert.equal(g.to, p);
  a.currentTime = 1; const other = N.gain(out); // (the filter has rung out: it and its gain are kept, the panner still has a sound in it)
  assert.equal(f.to, null); assert.equal(other, g); assert.equal(/** @type {any} */ (p).to, out, 'the panner was taken from a sound still playing');
  o.onended(); assert.equal(/** @type {any} */ (p).to, null);
  assert.equal(N.pan(-0.2, out), p); assert.equal(N.filter('highpass', 900, 2, out), f);
  assert.equal(f.type, 'highpass'); assert.equal(f.frequency.value, 900); assert.ok(f.frequency.cleared > 1, 'the last sound\'s glide is still planned');
  assert.equal(other.gain.value, 0); assert.deepEqual(made, { filter: 1, gain: 2, pan: 1 });
});
test('a sound the browser hasn\'t said is over keeps its nodes: more are made', () => {
  const { made, a, N, src } = world(), all = new Set();
  for (let i = 0; i < 300; i++) { const f = N.filter('bandpass', 1000, 1, N.gain(out)); all.add(f); N.play(src(), f); a.currentTime += 0.1; }
  assert.equal(all.size, 300); assert.equal(made.filter, 300);
});
test('ten minutes of footsteps go through a few nodes', () => {
  const { made, a, N, src } = world(), on = /** @type {{ s: any, end: number }[]} */ ([]);
  for (let i = 0; i < 12000; i++) {
    a.currentTime += 0.05; while (on.length && on[0].end <= a.currentTime) on.shift()?.s.onended();
    const s = src(); N.play(s, N.filter('bandpass', 1000, 1, N.gain(N.pan(0, out)))); on.push({ s, end: a.currentTime + 0.15 });
  }
  assert.ok(made.filter < 12 && made.gain < 12 && made.pan < 12, JSON.stringify(made)); assert.ok(N.used.size < 40);
});
