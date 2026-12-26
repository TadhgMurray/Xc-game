// The fans' pictures in the view from behind (pixelPeople.js fan): one made for each look a fan has, no more. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Lately } from '../js/render/lately.js';

const { fanMoves, PixelPeople } = await import('../js/render/pixelPeople.js');
const { drawSpectatorFront } = await import('../js/render/spectators.js');

/** all a drawing does, written down @param {(ctx: any) => void} draw */
function drawn(draw) {
  /** @type {string[]} */ const log = [];
  draw(new Proxy({}, {
    get: (_, k) => (k === 'canvas' ? { width: 99, height: 99 } : (/** @type {any[]} */ ...a) => { log.push(`${String(k)} ${a.join()}`); return { addColorStop() {} }; }),
    set: (_, k, v) => { log.push(`${String(k)} = ${v}`); return true; } }));
  return log.join('\n');
}
/** @param {object} o @returns {any} */
const fanOf = (o) => ({ h: 1.75, coat: '#335577', pants: '#222233', skin: '#d9a57a', hat: null, umbrella: null, cheer: 0.8, seed: 41, build: 1, flag: null, ...o });
const FANS = [fanOf({}), fanOf({ cheer: 0.5, seed: 9 }), fanOf({ cheer: 0.1 }), fanOf({ umbrella: '#aa2222' }), fanOf({ umbrella: '#aa2222', cheer: 0.5 }),
  fanOf({ flag: ['#aa0000', '#ffffff'], seed: 77 }), fanOf({ hat: '#223344', seed: 5 })];

test('a fan who is said not to move is drawn the same at every moment, and one who does move is not', () => {
  let still = 0, move = 0;
  for (const sp of FANS) for (const k of [2, 4, 5, 6, 9, 14, 30, 60]) {
    const D = new Set([0, 1, 2, 3, 4, 5].map((at) => drawn((c) => drawSpectatorFront(c, 20, 60, k, sp, (((at + 0.5) / 6) * Math.PI * 2 - sp.seed) / 7, {}))));
    if (fanMoves(sp, k)) { move++; assert.ok(D.size > 1, `cheer ${sp.cheer}, ${k} a meter`); } else { still++; assert.equal(D.size, 1, `cheer ${sp.cheer}, ${k} a meter`); }
  }
  assert.ok(still > 20 && move > 10);
});

test('a fan seen the same again takes the picture they had: none made, none asked for', () => {
  const sc = { dpr: 1, timeScale: 1, opts: {} };
  /** @type {any} */ const P = Object.create(PixelPeople.prototype);
  let made = 0, asked = 0;
  Object.assign(P, { sc, f: 1, art: { height: 400 }, frameNo: 0, bt: 0, ff: 0, fans: new Lately(), fanAt: new Map(), fanQ: new WeakMap(), cache: new Lately(), mem: { px: 0 },
    ahead: new Lately(), going: new Set(), put() {}, planning: () => true, plan: () => { asked++; },
    sprite: () => { made++; return { size: 1 }; } });
  const run = (/** @type {any} */ sp, /** @type {number} */ s, /** @type {number} */ t) => { P.frameNo++; made = 0; asked = 0; assert.equal(P.fan(null, 0, 0, s, sp, t, { cold: false }), true); return [made, asked]; };
  const far = fanOf({});
  run(far, 4, 0);
  for (let i = 1; i < 90; i++) assert.deepEqual(run(far, 4, i / 60), [0, 0], 'far off, cheering: one picture');
  assert.equal(P.cache.size, 1);
  const near = fanOf({ seed: 12 });
  let n = 0;
  for (let i = 0; i < 90; i++) n += run(near, 30, i / 60)[0];
  assert.equal(n, 6, 'near by: one for each moment of it');
  assert.equal(P.cache.size, 7);
  assert.deepEqual(run(near, 40, 0)[0], 1, 'another size: another picture');
  P.sc.timeScale = 16; P.fan(null, 0, 0, 40, near, 3, { cold: true });
  assert.equal(P.cache.size, 9, 'and another in the cold');
});
