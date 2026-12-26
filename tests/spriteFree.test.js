// Sprites' pixels given back once nothing can use them (js/render/pixelPeople.js got, trimAhead): those made ahead that
// nobody took, and one come back when it was no longer wanted; never one that is kept or drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { PixelPeople } = await import('../js/render/pixelPeople.js');

const people = () => new PixelPeople(/** @type {any} */ ({ timeScale: 1, dpr: 1, fine: 1, art: { width: 800, height: 600 } }));
const made = () => { const px = new Uint32Array(6).fill(0xff102030); return { px, pp: px, cut: [0, 0, 2, 3], at: 0 }; };

test('one made ahead and never taken is let go of, with the count of what is kept; one just made stays', () => {
  const pp = people(), a = made(), b = made();
  pp.got('a', a); assert.equal(pp.aheadPx, 6);
  pp.frameNo += 200; pp.got('b', b);
  assert.equal(a.px.length, 0); assert.equal(b.px.length, 6); assert.equal(pp.aheadPx, 6);
  assert.deepEqual([...pp.ahead.keys()], ['b']);
});

test('one come back twice is let go of, the first kept; one taken keeps its pixels for good', () => {
  const pp = people(), a = made(); let shut = 0;
  const again = { ...made(), canvas: /** @type {any} */ ({ close() { shut++; } }) };
  pp.got('a', a); pp.got('a', again);
  assert.equal(again.px.length, 0); assert.equal(a.px.length, 6); assert.equal(pp.aheadPx, 6);
  assert.equal(shut, 1, 'and its picture');
  const s = pp.sprite([2, 3, 1, 2], () => assert.fail('made already'), { ss: 1, cover: 1 }, 'a');
  pp.frameNo += 1000; pp.got('c', made());
  assert.equal(s.px, a.px); assert.equal(s.px.length, 6); assert.equal(pp.aheadPx, 6);
});

test('the ones used longest ago go first when it is full, whatever order they are used in, and none is moved in the map', () => {
  const pp = people(), order = /** @type {string[]} */ ([]); let r = 7, moves = 0;
  const set = pp.cache.set.bind(pp.cache); pp.cache.set = (k, v) => { moves++; return set(k, v); };
  for (let i = 0; i < 4000; i++) {
    r = (r * 1103515245 + 12345) % 2147483648;
    const k = `k${r % 37}`, at = order.indexOf(k), n = moves;
    pp.get(k, () => /** @type {any} */ ({ size: 1e6 }), true);
    assert.equal(moves, n + (at < 0 ? 1 : 0));
    if (at >= 0) order.splice(at, 1);
    order.push(k); if (order.length > 24) order.shift();
    assert.deepEqual([...pp.cache.keys()].sort(), [...order].sort()); assert.equal(pp.mem.px, order.length * 1e6);
  }
  const L = []; for (let s = pp.mem.old; s; s = s.next ?? null) L.push(s.key);
  assert.deepEqual(L, order);
});
