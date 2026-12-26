// The picture's height changes in a race (the bar below it grows by a row): the sky and the tree lines for the new height are made a few
// steps a frame, with the old ones drawn until then, never all in one frame (js/render/chaseBaked.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { skyPano, lines } from '../js/render/chaseBaked.js';

/** a context that draws nothing @returns {any} */
const ctx = () => new Proxy({}, { get: (o, k) => k in o ? /** @type {any} */ (o)[k] : k === 'getImageData' ? (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w,
  /** @type {number} */ h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ({ addColorStop() { /* none */ } }) });
/** @param {(tick: (n: number) => void) => void} f with a page to make canvases in, and a clock that goes on 1 ms each time it's read */
function paged(f) {
  const g = /** @type {any} */ (globalThis), had = Object.getOwnPropertyDescriptor(g, 'document'), now = performance.now;
  let t = 0, by = 1; performance.now = () => (t += by);
  Object.defineProperty(g, 'document', { configurable: true, writable: true, value: { createElement: () => { const c = ctx(); return { width: 1, height: 1, getContext: () => c }; } } });
  try { f((n) => { by = n; }); } finally { performance.now = now; if (had) Object.defineProperty(g, 'document', had); else delete g.document; }
}
/** @param {string} bk @returns {any} */
const scene = (bk) => ({ bk, real: true, seed: 1, later: {}, skyKey: null, pano: null, tlKey: null, tl: null, th: { trees: 'oak', sky: ['#4080c0', '#c0d8e8'] },
  sc: { dpr: 1, pixel: false, sunDir: 1, course: { weather: 'clear' } } });

test('a new height: the old sky and tree lines are drawn until the new ones are made', () => paged(() => {
  const S = scene('one'), sky = skyPano(S, 800, 544), tl = lines(S, 544);
  let n = 0; while (skyPano(S, 800, 497) === sky) { assert.equal(lines(S, 497), tl, 'the lines wait for the sky'); assert.ok(++n < 500); }
  assert.ok(n > 5, `over many frames (${n})`);
  assert.equal(S.skyKey, '800:497');
  let m = 0; while (lines(S, 497) === tl) assert.ok(++m < 500);
  assert.ok(m > 5, `and the lines (${m})`); assert.equal(S.tlKey, '497');
  assert.equal(skyPano(S, 800, 544), sky, 'back again: the one it had, at once'); assert.equal(lines(S, 544)[0], tl[0]);
}));
test('a height that changes again on the way, and a very different one', () => paged(() => {
  const S = scene('two'), sky = skyPano(S, 800, 544);
  assert.equal(skyPano(S, 800, 497), sky); assert.equal(skyPano(S, 800, 520), sky); assert.equal(skyPano(S, 800, 544), sky);
  let n = 0; while (skyPano(S, 800, 520) === sky) assert.ok(++n < 500);
  assert.equal(S.skyKey, '800:520');
  const was = S.pano; assert.notEqual(skyPano(S, 800, 1100), was, 'too far off to stand in: made at once');
}));
