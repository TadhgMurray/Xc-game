import test from 'node:test';
import assert from 'node:assert/strict';
import { sunClear } from '../js/render/chaseRunner.js';

/** @param {any} st @param {string} [weather] @param {boolean} [indoor] */
const sc = (st, weather = 'clear', indoor = false) => /** @type {any} */ ({ course: { weather, indoor }, race: { weather: st && { state: () => st } } });
test('runners throw a shadow from the sun only when it is out', () => {
  assert.equal(sunClear(sc({ dark: 0, fog: 0 })), 1);
  assert.equal(sunClear(sc({ dark: 0.15, fog: 0 })), 0); // cloud
  assert.equal(sunClear(sc({ dark: 0, fog: 0.6 })), 0);
  const drizzle = sunClear(sc({ dark: 0.055, fog: 0 }));
  assert.ok(drizzle > 0 && drizzle < 1);
  assert.equal(sunClear(sc(null)), 1); // a track, with no weather of its own
  assert.equal(sunClear(sc(null, 'overcast')), 0);
  assert.equal(sunClear(sc(null, 'clear', true)), 0);
});
