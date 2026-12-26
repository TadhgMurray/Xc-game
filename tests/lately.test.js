// The behind view's pictures by when they were last used (js/render/lately.js): as a Map does it if each is deleted and set again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lately } from '../js/render/lately.js';

test('the same order as a Map with each one used deleted and set again, whatever is done to it', () => {
  const L = new Lately(), M = new Map(); let r = 5; const rnd = (/** @type {number} */ n) => (r = (r * 48271) % 2147483647) % n;
  for (let i = 0; i < 20000; i++) {
    const k = rnd(40), what = rnd(10);
    if (what < 5) { const v = M.get(k); if (v !== undefined) { M.delete(k); M.set(k, v); } assert.equal(L.use(k), v); }
    else if (what < 8) { L.set(k, i); M.set(k, i); }
    else assert.equal(L.delete(k), M.delete(k));
    assert.equal(L.size, M.size); assert.equal(L.get(k), M.get(k)); assert.equal(L.has(k), M.has(k));
    assert.equal(L.first?.key, [...M.keys()][0]);
    if (i % 50 === 0) assert.deepEqual(L.keys(), [...M.keys()]);
  }
});

test('one deleted holds on to nothing', () => {
  const L = new Lately(); L.set('a', { big: 1 }).set('b', { big: 2 }).set('c', { big: 3 });
  const p = /** @type {any} */ (L.at.get('b')); L.delete('b');
  assert.deepEqual(p, { key: 'b', value: undefined, before: null, after: null }); assert.deepEqual(L.keys(), ['a', 'c']);
});
