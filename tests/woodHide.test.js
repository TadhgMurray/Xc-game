// What a wood hides of the trees behind it (woodHide.js): only what is seen through more than a hundred meters of it, under a closed roof.
// It never leaves out a tree seen over the top, across a clearing, or from close by.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WoodHide, woodCells } from '../js/render/woodHide.js';

/** @template T @param {Generator<unknown, T>} g @returns {T} */
const run = (g) => { let r; while (!(r = g.next()).done); return r.value; };
/** a wood of trees 15 m tall, every 5 m, from x = 0 to 200, less where bare says so @param {(x: number, y: number) => boolean} [bare] */
const wood = (bare = () => false) => {
  const T = [];
  for (let x = 0; x <= 200; x += 5) for (let y = -60; y <= 60; y += 5) if (!bare(x, y)) T.push(x, y, 15, 4);
  return new Float32Array(T);
};
const hideOf = (/** @type {Float32Array} */ T) => {
  const o = run(woodCells(T, null));
  assert.ok(o);
  return run(new WoodHide(o).over(() => 0));
};
/** a square of trees behind it, by its box @param {number} x @param {number} [top] */
const box = (x, top = 14) => [0, 0, x, -10, 0, x + 20, 10, top];
/** asked afresh @param {WoodHide} W @param {number[]} P @param {{ x: number, y: number, z: number }} cam */
const hidden = (W, P, cam) => W.hidden(P, 0, cam, new Uint8Array(1));
const LENS = { x: -10, y: 0, z: 2.5 };

test('a wood hides the trees behind more than a hundred meters of it', () => {
  const W = hideOf(wood());
  assert.ok(hidden(W, box(205, 8), LENS), 'behind two hundred meters');
  assert.ok(!hidden(W, box(70, 8), LENS), 'only seventy meters in');
});

test('a tree seen over the wood, or by a lens above it, is never left out', () => {
  const W = hideOf(wood());
  assert.ok(!hidden(W, box(205, 40), LENS), 'its top stands over the roof');
  assert.ok(!hidden(W, box(205, 14), { x: -10, y: 0, z: 40 }), 'the lens is up over the wood');
});

test('a clearing or a path lets the far side be seen', () => {
  const W = hideOf(wood((x) => x > 40 && x < 160));
  assert.ok(!hidden(W, box(205, 8), LENS), 'forty meters of wood on each side of open ground');
  const P = hideOf(wood((x, y) => y > -12 && y < 12));
  assert.ok(!hidden(P, box(205, 8), LENS), 'a ride cut straight through');
});

test('what was hidden stays so until there is clearly less wood before it: nothing blinks at the line', () => {
  const W = hideOf(wood()), was = new Uint8Array(1), P = box(130, 8);
  let turns = 0, last = null;
  for (let i = 0; i < 400; i++) {
    const h = W.hidden(P, 0, { ...LENS, x: 6 + Math.sin(i) * 3 }, was);
    W.n++;
    if (last !== null && h !== last) turns++;
    last = h;
  }
  assert.ok(turns <= 1, `${turns} turns while the lens sways`);
});

test('no roof is made of bushes, or of nothing', () => {
  assert.equal(run(woodCells(new Float32Array(0), null)), null);
  const T = wood(); for (let i = 2; i < T.length; i += 4) T[i] = 4;
  assert.ok(!hidden(hideOf(T), box(205, 3), LENS));
});
