// The sky's color (js/render/skyFill.js): close steps with no edge between them, gray as it clouds over, left alone by the palette pass; and the water's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fineDay, skyCells, skyStops, waterOf, WATER_STEPS } from '../js/render/skyFill.js';
import { Quantizer } from '../js/render/pixel.js';
import { hexToRgb } from '../js/util.js';

const TH = { sky: ['#7ea6d8', '#e6dcc8'] };
const spread = (/** @type {string} */ c) => { const [r, , b] = hexToRgb(c); return b - r; };

test('clouded over, the sky is gray, in its blue and in its foot', () => {
  const clear = skyStops(TH, { dark: 0, fog: 0, cloud: 0 }), gray = skyStops(TH, { dark: 0.15, fog: 0, cloud: 1 });
  assert.ok(spread(clear[0][1]) > 45);
  for (const [, c] of gray) assert.ok(Math.abs(spread(c)) < 32, c);
});
test('the palette pass leaves the sky\'s colors as they are above the horizon, and only there', () => {
  const q = new Quantizer([60, 100, 140, 180, 220].flatMap((v) => [[v, v, v], [v, v, v + 30]])), W = 4, H = 8;
  q.sky = skyCells(TH, true); q.skyTo = 4;
  for (const w of [{ dark: 0, fog: 0, cloud: 0 }, { dark: 0.02, fog: 0, cloud: 0.5 }, { dark: 0, fog: 0, cloud: 1 }]) for (const [, c] of skyStops(TH, w)) {
    const rgb = hexToRgb(c), data = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) data.set([...rgb, 255], i * 4);
    const out = q.apply({ width: W, height: H, data }).data;
    assert.deepEqual([...out.slice(0, 3)], rgb);
    assert.deepEqual([...out.slice(3 * W * 4, 3 * W * 4 + 3)], rgb);
    assert.notDeepEqual([...out.slice(4 * W * 4, 4 * W * 4 + 3)], rgb);
  }
});
test('few enough colors are the sky\'s for the land\'s to be snapped as before', () => {
  assert.ok(skyCells(TH, false).reduce((a, b) => a + b, 0) < (1 << 18) * 0.06);
});
test('water has the sky in it: gray under a gray one, and every shade of it kept', () => {
  const sc = (/** @type {string} */ sky, /** @type {number} */ dark) => /** @type {any} */ ({
    frameNo: 1, theme: TH, course: { weather: 'clear' }, light: { hour: 'day' }, sun: { p: 0, clear: 0 }, quant: new Quantizer([[10, 10, 10]]),
    race: { weather: { fc: { sky, wind: { to: 1 }, ground: 0, temp: 14 }, state: () => ({ dark, fog: 0, rain: 0 }) } } });
  const a = sc('clear', 0), b = sc('overcast', 0.15), A = waterOf(a), B = waterOf(b);
  assert.ok(A.sky[2] - A.sky[0] !== B.sky[2] - B.sky[0]);
  assert.ok(A.path > 0 && B.path === 0); // (the sun on it where it is out)
  for (const [p, q, n] of /** @type {[number[], number[], number][]} */ ([[A.bank, A.deep, 12], [A.deep, A.sky, WATER_STEPS - 12]])) for (let i = 0; i <= n; i++) {
    const c = p.map((v, k) => Math.round(v + (q[k] - v) * i / n));
    assert.ok(a.quant.has((c[0] << 16) | (c[1] << 8) | c[2]));
  }
  // (and darker than the sky over it, by a tenth at least, or it looks like ice)
  const over = hexToRgb(skyStops(TH, { dark: 0, fog: 0, cloud: 0 })[1][1]);
  const light = (/** @type {number[]} */ c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; // (as light as it looks: it may be bluer than the sky)
  assert.ok(light(A.sky) < light(over) * 0.9);
  for (let k = 0; k < 3; k++) assert.ok(A.deep[k] < A.sky[k] && A.bank[k] < A.deep[k]);
  assert.equal(waterOf(a), A);
  // (and with the fog over it, from none at one's feet to all of it at the horizon)
  const f = sc('fog', 0); f.race.weather.state = () => ({ dark: 0, fog: 1, rain: 0 });
  const F = waterOf(f);
  for (let q = 0; q <= 0.38; q += 0.013) { const c = F.deep.map((v, k) => Math.round(v + ([225, 225, 218][k] - v) * q)); assert.ok(f.quant.has((c[0] << 16) | (c[1] << 8) | c[2]), `fog ${q}`); }
});

test('about one clear day in three is a really fine one, never a clouded or a wet one or a night, and it is the same each time it is asked', () => {
  let n = 0;
  for (let i = 0; i < 600; i++) {
    const sc = (/** @type {object} */ fc, lamps = false) => /** @type {any} */ ({ course: { id: 'oakville' }, light: { lamps }, race: { weather: { fc: { sky: 'clear', type: 'clear', wind: { to: i % 7 }, ground: 0, temp: i / 10, ...fc } } } });
    const f = fineDay(sc({})); n += Number(f); assert.equal(fineDay(sc({})), f);
    for (const x of [sc({ sky: 'overcast' }), sc({ type: 'rain' }), sc({}, true)]) assert.ok(!fineDay(x));
    assert.ok(fineDay(sc({ sun: 'bright' })));
  }
  assert.ok(n > 150 && n < 250, String(n));
});
