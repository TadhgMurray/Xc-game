// The low sun of a morning's or an evening's race (js/render/sunLight.js): how strong it is, and its light on the picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { before, drawSun, lookOf, lookOver, RARE, SUN, sunPower } from '../js/render/sunLight.js';
import { hexToRgb } from '../js/util.js';

const AHEAD = { n: 4, TX: Float32Array.of(1, 1, 0, 0), TY: Float32Array.of(0, 0, 1, 1) }, AWAY = { n: 4, TX: Float32Array.of(-1, -1, 0, 0), TY: Float32Array.of(0, 0, 1, 1) };
/** @param {any} [o] */
const scene = ({ hour = 'evening', sky = 'clear', type = undefined, sun = undefined, low = 0, temp = 12, plan = AHEAD } = {}) => /** @type {any} */ ({
  view: 'chase', light: { hour, fog: { low } }, theme: { sun: [0, 0.6, '#ffffff'] }, course: { id: 'vcp', weather: 'clear' }, dpr: 1, W: 400, H: 240, insetBottom: 0, dtLast: 0.1,
  race: { plan, weather: { fc: { sky, type, sun, temp, ground: 0.1, wind: { to: 40, speed: 1 } } } }, sun: { x: 0, y: 0, p: 1, clear: 0, long: 0 },
});
const ctx = /** @type {any} */ ({ beginPath() {}, arc() {}, fill() {} });

test('the sun is as strong as the sky is clear, and seldom very bright: the same for everybody in a race', () => {
  for (const o of [{ sky: 'fog' }, { type: 'partly' }, { low: 0.7 }]) assert.equal(sunPower(scene(o)), SUN.soft);
  let bright = 0;
  for (let i = 0; i < 1200; i++) {
    const p = sunPower(scene({ temp: i / 40 }));
    assert.equal(sunPower(scene({ temp: i / 40 })), p);
    if (p > SUN.clear) bright++; else assert.equal(p, SUN.clear);
    assert.equal(sunPower(scene({ temp: i / 40, plan: AWAY })), SUN.clear); // (never where nobody runs at it)
  }
  assert.ok(Math.abs(bright / 1200 - (SUN.bright > SUN.clear ? 1 / RARE : 0)) < 0.05, `${bright}`); // (held back: as strong as the clear one)
});
test('a forecast that names its sun has that one', () => {
  for (const [sun, p] of /** @type {const} */ ([['none', 0], ['hazy', SUN.soft], ['misty', SUN.soft], ['clear', SUN.clear], ['bright', SUN.bright]])) assert.equal(sunPower(scene({ sun })), p);
  assert.equal(sunPower(scene({ sun: 'bright', plan: AWAY })), SUN.clear);
  const sc = scene({ sun: 'none' });
  drawSun(sc, ctx, { x: 200, hz: 100, f: 300, ahead: true, clear: 1 });
  assert.equal(sc.sun.clear, 0);
});
test('the bright one is eased off while it is straight ahead, a little at a time', () => {
  let sc = scene();
  for (let i = 0; sunPower(sc) !== SUN.bright; i++) sc = scene({ temp: i / 7 });
  let was = Infinity;
  for (let i = 0; i < 200; i++) {
    drawSun(sc, ctx, { x: 200, hz: 100, f: 300, ahead: true, clear: 1 });
    assert.ok(sc.sun.p <= was + 1e-9 && (was === Infinity || was - sc.sun.p < 0.03));
    was = sc.sun.p;
  }
  assert.equal(was, SUN.clear);
});
test('a stronger sun gives more light, whatever its strengths are set to', () => {
  let was = 0;
  for (const p of [0.65, 0.8, 1, 1.5, 2]) {
    const sc = scene();
    sc.sun = { x: 200, y: 60, p, clear: 1, long: 0 };
    const k = /** @type {NonNullable<ReturnType<typeof lookOf>>} */ (lookOf(sc, 100)).k[0];
    assert.ok(k > was, `${p}: ${k}`);
    was = k;
  }
});
test('by day, at night and indoors it does nothing', () => {
  for (const hour of ['day', 'night']) assert.equal(lookOf(scene({ hour }), 100), null);
  const sc = scene(); sc.course.indoor = true;
  assert.equal(lookOf(sc, 100), null);
});
test('its gold is on what stands around it, less and less further off, and none low in the picture', () => {
  const sc = scene();
  drawSun(sc, ctx, { x: 200, hz: 100, f: 300, ahead: false, clear: 1 });
  const L = /** @type {NonNullable<ReturnType<typeof lookOf>>} */ (lookOf(sc, 100)), w = 400, h = 240, data = new Uint8ClampedArray(w * h * 4).fill(90);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  lookOver(/** @type {any} */ ({ width: w, height: h, data }), L);
  const red = (/** @type {number} */ x, /** @type {number} */ y) => { // (over a patch: it is dithered)
    let n = 0;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) n += data[((y + j) * w + x + i) * 4] / 64;
    return n;
  };
  let was = Infinity;
  for (let x = 200; x < 392; x += 16) { const r = red(x, 72); assert.ok(r <= was + 0.5 && (was === Infinity || was - r < 25), `${x}: ${was} to ${r}`); was = r; }
  assert.ok(red(200, 72) > red(392, 72) + 30);
  assert.ok(Math.abs(red(200, 200) - red(20, 200)) < 1);
  for (let i = 3; i < data.length; i += 4) assert.equal(data[i], 255);
});
test('a sky meant for that light comes out in the color meant', () => {
  const S = { evening: [[0.89, 0.89, 1.02], [1.09, 1.01, 0.88]], morning: [[0.9, 0.95, 1.05], [1.04, 1.02, 0.97]] };
  for (const hour of /** @type {const} */ (['morning', 'evening'])) for (const hex of ['#8fb1cf', '#d0c0a8', '#808080']) {
    const [s, k] = S[hour];
    hexToRgb(before(hour, hex)).forEach((v, i) => assert.ok(Math.abs(v * (s[i] + (k[i] - s[i]) * v / 255) - hexToRgb(hex)[i]) < 1.5));
  }
});
test('from the side its gold is in the sky alone: what goes by it keeps its color', () => {
  const sc = scene(); sc.view = 'side'; sc.sun = { x: 200, y: 60, p: 1, clear: 1, long: 0 };
  assert.deepEqual(/** @type {any} */ (lookOf(sc, 100)).k, [0, 0, 0]);
});
