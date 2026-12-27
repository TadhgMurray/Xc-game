// Sprites' pixels given back once nothing can use them (js/render/pixelPeople.js got, trimAhead): those made ahead that
// nobody took, and one come back when it was no longer wanted; never one that is kept or drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { PixelPeople } = await import('../js/render/pixelPeople.js');

const people = () => new PixelPeople(/** @type {any} */ ({ timeScale: 1, dpr: 1, fine: 1, art: { width: 800, height: 600 } }));
const made = () => { const px = new Uint32Array(6).fill(0xff102030); return { px, pp: px, cut: [0, 0, 2, 3], at: 0, prof: Int16Array.of(0, 2, 0, 2), cols: Uint32Array.of(0x302010) }; };

test('one made ahead and never taken is let go of, with the count of what is kept; one just made stays', () => {
  const pp = people(), b = made();
  pp.got('a', made()); const a = /** @type {any} */ (pp.ahead.get('a')); assert.equal(pp.aheadPx, 6);
  pp.frameNo += 200; pp.got('b', b);
  assert.equal(a.px.length, 0); assert.equal(pp.ahead.get('b')?.px.length, 6); assert.equal(pp.aheadPx, 6);
  assert.notEqual(pp.ahead.get('b')?.px, b.px, 'copied: the one it came in goes back to the worker');
  assert.deepEqual([...pp.ahead.keys()], ['b']);
});

test('one come back twice is let go of, the first kept; one taken keeps its pixels for good', () => {
  const pp = people(), a = made(); let shut = 0;
  const again = { ...made(), canvas: /** @type {any} */ ({ close() { shut++; } }) };
  pp.got('a', a); pp.got('a', again);
  const px = pp.ahead.get('a')?.px; assert.deepEqual(px, a.px); assert.equal(pp.aheadPx, 6);
  assert.equal(shut, 1, 'and its picture');
  const s = pp.sprite([2, 3, 1, 2], () => assert.fail('made already'), { ss: 1, cover: 1 }, 'a');
  pp.frameNo += 1000; pp.got('c', made());
  assert.equal(s.px, px); assert.equal(s.px.length, 6); assert.equal(pp.aheadPx, 6);
});

test('one the store lets go keeps its pixels while anybody has it to stand in, and gives them back the frame after nobody does', () => {
  const pp = people(), px = () => new Uint32Array(4).fill(1);
  const make = (/** @type {number} */ size) => () => { const a = px(); return /** @type {any} */ ({ px: a, pp: a, size, on: 0, out: false }); };
  const a = /** @type {any} */ (pp.get('a', make(1e6), true)), b = /** @type {any} */ (pp.get('b', make(1e6), true));
  pp.fanFor(5, a); pp.fanFor(5, a); pp.fanFor(6, a); assert.equal(a.on, 2);
  const c = /** @type {any} */ (pp.get('c', make(24e6), true)); // (no room for the others)
  assert.ok(a.out && b.out && !c.out);
  assert.equal(b.px.length, 4, 'not in the very frame'); pp.tick(); assert.equal(b.px.length, 0); assert.equal(a.px.length, 4);
  pp.fanFor(5, c); pp.tick(); assert.equal(a.px.length, 4, 'one has it still');
  pp.fanFor(6, c); pp.fanFor(7, a); pp.tick(); assert.equal(a.px.length, 4, 'wanted again the same frame');
  pp.fanFor(7, c); pp.fanFor(8, a); pp.fanFor(8, c); pp.tick(); assert.equal(a.px.length, 0, 'and there twice: given back once');
  assert.equal(c.px.length, 4);
});

test('its outline has a place in the store too, given back with its pixels, and its colors are kept only if the palette lacks one', () => {
  const pp = people(), q = pp.sc.quant = /** @type {any} */ ({ on: new Set([1, 2]), has: (/** @type {number} */ c) => q.on.has(c), keep: (/** @type {number} */ c) => { q.on.add(c); } });
  const one = (/** @type {number[]} */ ...cols) => ({ ...made(), prof: Int16Array.of(0, 1, 0, 1), cols: Uint32Array.from(cols) });
  const S = pp.mem.store, lent = S.lent;
  pp.got('x', /** @type {any} */ (one(1, 2))); pp.got('y', /** @type {any} */ (one(2, 3)));
  const x = /** @type {any} */ (pp.ahead.get('x')), y = /** @type {any} */ (pp.ahead.get('y'));
  assert.equal(x.known, q); assert.equal(x.cols, undefined); assert.deepEqual([...y.cols], [2, 3]); assert.equal(y.known, undefined);
  assert.deepEqual([...x.prof], [0, 1, 0, 1]);
  pp.empty(x); pp.empty(y); assert.equal(S.lent, lent); assert.equal(x.prof.length, 0);
});
