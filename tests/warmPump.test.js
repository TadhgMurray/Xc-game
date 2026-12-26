// A race made ready between the frames (js/ui/warmPump.js): on from piece to piece, not spinning while it waits on a worker, woken by
// the worker's answer, and over once all is made or the race is left.
import test from 'node:test';
import assert from 'node:assert/strict';

const doc = { hidden: false };
/** a test with a page to be in, taken away after (the other test files have none, or their own) @param {string} name @param {() => Promise<void>} f */
const paged = (name, f) => test(name, async () => {
  const g = /** @type {any} */ (globalThis), had = Object.getOwnPropertyDescriptor(g, 'document');
  Object.defineProperty(g, 'document', { configurable: true, writable: true, value: doc });
  try { await f(); } finally { if (had) Object.defineProperty(g, 'document', had); else delete g.document; }
});
const { WarmPump } = await import('../js/ui/warmPump.js');
const { waitOff } = await import('../js/render/buildPool.js');
const nap = (/** @type {number} */ ms) => new Promise((r) => { setTimeout(r, ms); });

paged('it goes on by itself till all is made, and once only', async () => {
  const P = new WarmPump(); let n = 0;
  const step = () => { const t = performance.now(); while (performance.now() - t < 3); return ++n >= 12; };
  assert.ok(P.on(step)); assert.equal(n, 0, 'nothing in the frame itself');
  await nap(120);
  assert.ok(P.done); assert.equal(n, 12); assert.equal(P.ch, null, 'let go');
  assert.ok(P.on(step)); await nap(20); assert.equal(n, 12, 'no more of it');
});
paged('waiting on a worker it stops, till the answer or the next frame', async () => {
  const P = new WarmPump(); let n = 0, wait = true;
  const step = () => { n++; if (wait) { waitOff(); return false; } return true; };
  P.on(step); await nap(30); assert.equal(n, 1);
  P.on(step); await nap(30); assert.equal(n, 2, 'a frame asks once');
  wait = false; P.ask(); await nap(30); assert.ok(P.done); assert.equal(n, 3);
});
paged('left, or the page hidden: no more is made, and a piece that fails is tried again the next frame', async () => {
  const P = new WarmPump(); let n = 0;
  P.on(() => { n++; return false; }); await nap(5); P.off(); const at = n; await nap(20); assert.equal(n, at);
  doc.hidden = true; assert.equal(new WarmPump().on(() => true), false, 'the frames do it'); doc.hidden = false;
  const Q = new WarmPump(), was = console.error; let k = 0; console.error = () => { /* told */ };
  const bad = () => { if (++k === 1) throw new Error('once'); return true; };
  Q.on(bad); await nap(20); assert.equal(k, 1); Q.on(bad); await nap(20); console.error = was; assert.ok(Q.done);
});
