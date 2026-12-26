// The board of the man with the sign is copied into the sprites' canvas, which is in plain memory: it must be there too, or a
// page with a graphics card waits for the card at each copy (js/render/spectators.js signBoard). No such card where the tests run.
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** a context that draws nothing, but keeps the pictures copied into it @param {any} canvas @param {any[]} [drawn] @returns {any} */
const ctx = (canvas, drawn = []) => new Proxy(/** @type {any} */ ({ canvas, drawImage: (/** @type {any} */ i) => { drawn.push(i); } }), {
  get: (o, k) => (k in o ? o[k] : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });

test('the sign board is made to be read', async () => {
  /** @type {any[]} */ const made = [], drawn = [];
  /** @type {any} */ (globalThis).document = { createElement: () => { const c = /** @type {any} */ ({ width: 0, height: 0 }); c.getContext = (/** @type {string} */ k, /** @type {any} */ o) => { c.opts = o; return ctx(c); }; made.push(c); return c; } };
  const { drawSpectatorFront, signReady } = await import('../js/render/spectators.js');
  signReady(); assert.equal(made.length, 0, 'not before its letters have come');
  /** @type {any} */ (globalThis).document.fonts = { check: () => true };
  signReady(); assert.equal(made.length, 1);
  const man = /** @type {any} */ ({ h: 1.8, coat: '#c9a46a', pants: '#c9a46a', skin: '#f1c9a5', hat: null, umbrella: null, cheer: 0, seed: 7, build: 1, flag: null, sign: true });
  drawSpectatorFront(ctx(null, drawn), 100, 200, 60, man, 0);
  assert.equal(drawn.length, 1); assert.equal(made.length, 1);
  assert.equal(made[0].opts?.willReadFrequently, true);
});
