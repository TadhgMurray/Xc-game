// What runners have on besides the uniform (js/render/clothes.js), and the bottle before a cold race (js/game/oil.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clothesFor } from '../js/render/clothes.js';
import { oilHere, oilOn, oilRace, putOil } from '../js/game/oil.js';

const N = 4000, day = (/** @type {number} */ temp, o = {}) => ({ temp, snow: false, sun: 1, ...o });
/** the share of a big field with something on @param {any} d @param {(w: any) => unknown} is */
const share = (d, is) => Array.from({ length: N }, (_, i) => clothesFor(`r${i}`, d, '#f2c230')).filter((w) => w && is(w)).length / N;
const near = (/** @type {number} */ a, /** @type {number} */ b, by = 0.03) => assert.ok(Math.abs(a - b) < by, `${a}, not about ${b}`);

test('undershirts and tights only when it is freezing or snows, sleeves and gloves in the cool, none of it in the mild', () => {
  for (const d of [day(-3), day(2, { snow: true })]) { near(share(d, (w) => w.under), 0.34); near(share(d, (w) => w.tights), 0.067, 0.02); assert.ok(share(d, (w) => w.gloves) > 0.7); }
  assert.equal(share(day(4), (w) => w.under || w.tights), 0);
  assert.ok(share(day(4), (w) => w.sleeves) > 0.1 && share(day(4), (w) => w.gloves) > 0.2 && share(day(4), (w) => w.gloves) < 0.5);
  assert.equal(share(day(12), (w) => w.under || w.tights || w.sleeves || w.gloves), 0);
});
test('dark glasses on some in the sun, few without it and none at night; clear ones the same always', () => {
  near(share(day(15), (w) => w.eyes === 'sun'), 0.15); assert.ok(share(day(15, { sun: 0 }), (w) => w.eyes === 'sun') < 0.04); assert.equal(share(day(15, { sun: -1 }), (w) => w.eyes === 'sun'), 0);
  for (const sun of [1, 0, -1]) near(share(day(15, { sun }), (w) => w.eyes === 'clear'), 0.05, 0.015);
  assert.deepEqual(clothesFor('a7', day(-2), '#f2c230'), clothesFor('a7', day(-2), '#f2c230'));
});
test('the bottle: before some really cold races, the same each time it is looked for, and for the one race', () => {
  const s = { seed: 5, season: 1, wi: 3 }, meet = (/** @type {number} */ i) => ({ key: 'm' + i, name: 'Meet ' + i }), all = Array.from({ length: 1000 }, (_, i) => oilHere(s, meet(i), 0));
  near(all.filter(Boolean).length / 1000, 0.6, 0.06);
  assert.deepEqual(all, Array.from({ length: 1000 }, (_, i) => oilHere(s, meet(i), 0)));
  const i = all.indexOf(true);
  assert.equal(oilHere(s, meet(i), 6), false); assert.equal(oilHere(s, { ...meet(i), track: true }, 0), false);
  assert.equal(/** @type {any} */ (oilRace(s, {}, ['me'])).oil, undefined);
  putOil(s); assert.ok(oilOn(s)); assert.deepEqual(oilRace(s, {}, ['me']), { oil: ['me'] });
  s.wi++; assert.equal(oilOn(s), false);
});
