// Snow on the ground (js/render/snow.js): nothing under a roof, the rope shows against it; and what lies when a race begins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roofsOf, ropeHex, sheltered } from '../js/render/snow.js';
import { LiveWeather } from '../js/sim/weather.js';
import { RNG } from '../js/util.js';

/** a flat square at height z, looking up @param {number} x0 @param {number} y0 @param {number} w @param {number} z */
const square = (x0, y0, w, z) => ({ p: [[x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + w, z], [x0, y0 + w, z]], n: [0, 0, 1] });
/** as chaseGL.js has solids: 13 numbers a corner, its normal last @param {ReturnType<typeof square>[]} fs */
function mesh(fs) {
  /** @type {number[]} */ const V = [], /** @type {number[]} */ I = [];
  for (const f of fs) { const b = V.length / 13; for (const p of f.p) V.push(...p, 0, 0, 0, 0, 0, 0, 0, ...f.n); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  return { V: Float32Array.from(V), I: Uint32Array.from(I) };
}

test('a tent keeps the snow off the ground under it, a closed building and what is low do not count', () => {
  const S = (/** @type {string} */ kind, /** @type {number} */ z) => /** @type {any} */ ({ kind, name: '', faces: [square(10, 20, 6, z)], ends: [], foot: [] });
  const [r, ...more] = roofsOf([S('tent', 3), S('building', 3), S('tent', 1)], () => 0);
  assert.equal(more.length, 0);
  assert.deepEqual(r.slice(0, 2), [13, 23]); assert.deepEqual(r.slice(4, 6), [3, 3]);
  assert.ok(r[6] > 2 && r[6] < 3, 'from under its roof down');
});

test('a floor under a roof is left bare, the roof and the ground beside it are not', () => {
  const { V, I } = mesh([square(0, 0, 8, 4), square(2, 2, 2, 0.5), square(20, 2, 2, 0.5)]);
  sheltered(V, I, V, I);
  const up = (/** @type {number} */ f) => V[f * 4 * 13 + 12];
  assert.equal(up(0), 1); assert.ok(up(1) < 0.6, 'under it'); assert.equal(up(2), 1);
});

test('the rope is itself without snow and darker on it', () => {
  assert.equal(ropeHex('#f0ece0', 0), '#f0ece0');
  const lum = (/** @type {string} */ c) => parseInt(c.slice(1, 3), 16);
  assert.ok(lum(ropeHex('#f0ece0', 0.2)) < 0xf0 && lum(ropeHex('#f0ece0', 1)) < 0x80);
});

test('some snow lies at the gun on a day of snow, it is only seen, and a dry day has none to draw', () => {
  const fc = (/** @type {any} */ o) => /** @type {any} */ ({ v: 1, course: 'griak', temp: -1, sky: 'overcast', rain0: 0, kind0: null, ground: 0, pFrozen: 0, base: 0, pRain: 0, window: [0.3, 0.8], peak: 0.3, tempDrop: 0, wind: { speed: 2, to: 1 }, pWind: 0, windKind: 'up', ...o });
  const at = (/** @type {any} */ o) => new LiveWeather(/** @type {any} */ ({ D: 5000, course: { id: 'griak' }, track: { setWind() {} } }), fc(o), new RNG(3));
  const snow = at({ type: 'snow', rain0: 0.4, kind0: 'snow' }), dry = at({});
  assert.ok(snow.canSnow && snow.lain > 0.35 && snow.state().snow >= snow.lain);
  assert.equal(snow.snow, 0, 'the race goes by what falls in it');
  assert.ok(!dry.canSnow); assert.equal(dry.state().snow, 0);
});
