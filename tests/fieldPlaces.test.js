// Where the pits, rings, cages and runways are (js/data/fieldPlaces.js): whole, off the lanes, and the size such things are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_PLACES, NOT_SEEN, onOval } from '../js/data/fieldPlaces.js';
import { TRACKS } from '../js/data/courses.js';
import { OUTDOOR_OVAL } from '../js/data/oval.js';

/** how far outside the inside edge of the track, below 0 for inside it @param {number[]} p @param {number} str @param {number} R */
const out = ([x, y], str, R) => Math.hypot(Math.max(0, Math.abs(x) - str / 2), y) - R;
/** @param {number[]} a @param {number[]} b */
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('every stadium has its places, or a reason it has none', () => {
  assert.deepEqual([...Object.keys(FIELD_PLACES), ...Object.keys(NOT_SEEN)].sort(), TRACKS.map((t) => t.id).sort());
  for (const [id, s] of Object.entries(FIELD_PLACES)) {
    assert.ok(s.photo && s.cm > 0 && s.list.length, id);
    for (const k of ['long', 'vault']) assert.ok(s.list.some((p) => p.k === k), `${id} ${k}`);
  }
});
test('nothing that is stood on or landed on is in a lane, there or on the oval the game draws', () => {
  for (const [id, s] of Object.entries(FIELD_PLACES)) {
    const G = OUTDOOR_OVAL;
    assert.ok(Math.abs(2 * s.str + 2 * Math.PI * (s.R + 0.3) - (id === 'franklinfield' ? 379.5 : 400)) < 3.5, `${id}: a lap`); // (Franklin Field's 400 m is measured in its fourth lane)
    for (const p of s.list) for (const q of [p.pit, p.mat, p.ring, p.k === 'jav' ? null : p.run?.[0], p.k === 'jav' ? null : p.run?.[1]]) {
      if (!q) continue;
      const a = out([...q].slice(0, 2), s.str, s.R), b = out(onOval(s, [q[0], q[1]]), G.str, G.R);
      for (const d of [a, b]) assert.ok(d < 0 || d > 7 * 1.22, `${id} ${p.k} ${q} is in a lane (${d.toFixed(1)})`);
    }
  }
});
test('pits, mats and runways are the size they should be', () => {
  for (const [id, s] of Object.entries(FIELD_PLACES)) for (const p of s.list) {
    const what = `${id} ${p.k} ${p.run ?? p.ring ?? p.mat}`;
    if (p.k === 'long' && p.pit) {
      const l = Math.max(p.pit[2], p.pit[3]), w = Math.min(p.pit[2], p.pit[3]);
      assert.ok(l >= 7 && l <= 11.5 && w >= 2.7 && w <= 4.3, what);
      if (p.run) assert.ok(Math.abs(far(p.run[1], p.pit) - l / 2) < 2, `${what} ends at its pit`);
    }
    if (p.k === 'vault' && p.mat && p.run) assert.ok(far(p.run[1], p.mat) < 9, what);
    if (p.k === 'long' || p.k === 'vault') assert.ok(p.run && far(p.run[0], p.run[1]) >= (p.sure === false ? 30 : 34), `${what} is long enough`);
    if (p.k === 'jav' && p.sure !== false) assert.ok(p.run && far(p.run[0], p.run[1]) >= 20, what);
    if (p.k === 'shot' || p.k === 'cage') assert.ok(p.ring && p.to != null, what);
  }
});
