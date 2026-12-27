// Which stride a runner is drawn in (js/render/pace.js): by how fast they really go, and not back and forth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gaitAt, gaitFor, gaitNow, newPace } from '../js/render/pace.js';
import { RACE } from '../js/render/gait.js';

const runner = (/** @type {number} */ cs, more = {}) => /** @type {any} */ ({ ph: { cs }, v: cs, vEq: cs, ...more });
/** as they run on at a share of what they can hold, 60 frames a second @param {any} p @param {any} r @param {number} from @param {number} secs @param {(t: number) => number} rel */
function run(p, r, from, secs, rel) {
  const seen = [];
  for (let i = 0; i <= secs * 60; i++) { const t = from + i / 60; r.v = r.vEq = r.ph.cs * rel(t); const g = gaitNow(p, r, t); if (seen.at(-1) !== g) seen.push(g); }
  return seen;
}

test('pace: a fast runner strides bigger than a slow one, a little bigger than before at an ordinary race pace', () => {
  const [a, b, c] = [5000 / 840, 5000 / 1020, 5000 / 1200].map((v) => gaitNow(newPace(), runner(v), 100));
  assert.ok(a > b && b > c); assert.ok(b > RACE && b < RACE + 0.15);
  assert.equal(gaitFor(runner(5), false), gaitNow(newPace(), runner(5), 100), 'from behind the same');
  for (let v = 1; v < 11; v += 0.1) assert.ok(gaitAt(v + 0.1) >= gaitAt(v) && gaitAt(v) <= 2 && gaitAt(v) >= 0);
});

test('pace: they shorten as they slow and lengthen as they kick, once each; a wobble or a stumble changes nothing', () => {
  const p = newPace(), r = runner(5.2), race = gaitNow(p, r, 100);
  assert.deepEqual(run(p, r, 100, 60, (t) => 1 + 0.08 * Math.sin(t)), [race]);
  assert.deepEqual(run(p, r, 160, 60, (t) => 0.91 + 0.02 * Math.sin(t * 3)), [race], 'at the edge of the next');
  assert.deepEqual(run(p, r, 220, 8, (t) => (t > 226 && t < 226.3 ? 0.6 : 1)), [race], 'a moment');
  const slow = run(p, r, 228, 20, () => 0.82); assert.equal(slow.length, 2); assert.ok(slow[1] < race);
  const kick = run(p, r, 248, 30, () => 1.4); assert.ok(kick.at(-1) > race + 0.2); assert.deepEqual(kick, [...kick].sort((x, y) => x - y));
});

test('pace: nobody is slow at the gun; after the finish they jog, and one who is spent looks it', () => {
  const p = newPace(), r = runner(5.2), race = gaitNow(newPace(), runner(5.2), 100);
  assert.deepEqual(run(p, r, 0, 9, (t) => Math.min(1, t / 4)), [race]);
  assert.ok(gaitNow(newPace(), runner(5.2, { v: 3, vEq: 3, done: true }), 900) < 0.7);
  assert.ok(gaitNow(newPace(), runner(5.2, { v: 4.4, vEq: 4.4, bonk: true }), 900) < race - 0.2);
  assert.equal(gaitNow(newPace(), /** @type {any} */ ({}), 5), RACE);
});
