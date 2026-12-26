// The pictures made before a race that never came are let go of (js/render/bakeCache.js, picturesAhead.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeAhead, cached, dropBaked } from '../js/render/bakeCache.js';

test('pictures made ahead go when another course is begun, but not those a race has used', () => {
  const run = (/** @type {Generator<unknown, unknown>} */ g) => { while (!g.next().done); };
  const make = (/** @type {string} */ k) => (function* () { yield; cached(k, () => k + '!'); })();
  const has = (/** @type {string} */ k) => { let had = true; cached(k, () => { had = false; return ''; }); return had; };
  for (const [k, id] of [['a1', 'A'], ['a2', 'A'], ['b1', 'B']]) run(bakeAhead(k, id, make(k)));
  assert.ok(has('a1')); // (a race asked for it)
  dropBaked('B');
  assert.ok(has('a1')); assert.ok(has('b1')); assert.ok(!has('a2'));
});
