import { test } from 'node:test';
import assert from 'node:assert/strict';

/** @type {Map<string, string>} */ const kept = new Map();
Object.assign(globalThis, { localStorage: { getItem: (/** @type {string} */ k) => kept.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { kept.set(k, v); }, removeItem: (/** @type {string} */ k) => { kept.delete(k); } } });
const { keepMine, mine, placeOf } = await import('../js/net/marks.js');

test('nothing is set until you say so, and where a time would come', () => {
  assert.equal(mine().on, null); assert.equal(mine().name, ''); assert.equal(kept.has('harrier.marks'), false);
  const m = keepMine({ on: true, name: 'Tess Q', id: 'd2' });
  assert.equal(m.key.length, 40); assert.equal(keepMine({}).key, m.key);
  const row = (/** @type {string} */ id, /** @type {number} */ t) => ({ id, n: id, rn: '', r: null, t, d: '2026-12-26', e: 1 });
  const b = { rows: [row('d1', 100), row('d2', 110), row('d3', 120)], of: 3, me: 2, old: [], Ds: [] }, key = 't|o|hsB|800';
  assert.equal(placeOf(b, key, 99), 1); assert.equal(placeOf(b, key, 105), 2);
  assert.equal(placeOf(b, key, 110), 0); assert.equal(placeOf(b, key, 130), 0); // (no better than your own)
  assert.equal(placeOf(b, 'd|20813', 90), 0); // (the first try stands)
  assert.equal(placeOf({ ...b, rows: b.rows.filter((r) => r.id !== 'd2'), of: 2, me: null }, key, 130), 3);
  assert.equal(placeOf({ ...b, rows: [row('d1', 100)], of: 100, me: null }, key, 130), 0); // (full, and slower than the last)
});
