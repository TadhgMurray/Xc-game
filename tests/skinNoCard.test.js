// A runner's skin and shirt come out the same with a graphics card and without one, through a hot day's tint and a gray day's: the pass without
// (pixel.js Quantizer.apply) leaves the same cells alone as the card's table (gpuQuant.js). It left only the very colors, and in the heat skin went olive.
import test from 'node:test';
import assert from 'node:assert/strict';

const { Quantizer, scenePalette } = await import('../js/render/pixel.js');
const { GpuQuant } = await import('../js/render/gpuQuant.js');
const { COURSES } = await import('../js/data/courses.js');

const SKINS = ['#f3cfb3', '#e6b48c', '#c98d5f', '#8d5a3a', '#4c2c1d'];
const COLORS = [...SKINS, '#c8241e', '#1d3a8a', '#0f5c3a', '#f2c230', '#ffffff', '#16181d'].map((c) => parseInt(c.slice(1), 16));
/** a flat tint laid over a color, as a canvas does @param {number} c @param {number[]} t */
const under = (c, [r, g, b, a]) => [c >> 16, (c >> 8) & 255, c & 255].map((v, i) => Math.round(v + ([r, g, b][i] - v) * a));
const TINTS = { none: [0, 0, 0, 0], heat: [255, 200, 120, 0.06], gloom: [36, 44, 54, 0.084], dark: [36, 44, 54, 0.25] };

/** the card's table, made as the page makes it @param {any} q */
const tableOf = (q) => {
  const g = Object.create(GpuQuant.prototype);
  Object.assign(g, { q, lut: new Uint8Array(512 * 512 * 4), built: false, twin: null, cells: new Uint16Array(8192), nCells: 0 });
  while (!g.buildStep());
  return g.lut;
};
/** what the card's pass makes of a flat patch of a color @param {Uint8Array} L @param {number[]} c */
const card = (L, [r, g, b]) => { const i = (((b >> 5) * 64 + (g >> 2)) * 512 + ((b >> 2) & 7) * 64 + (r >> 2)) * 4; return L[i + 3] ? [...L.slice(i, i + 3)] : [r, g, b]; };

for (const id of ['mtsac', 'vcp']) test(`skins and shirts at ${id}, with and without a card`, () => {
  const course = /** @type {any} */ (COURSES.find((c) => c.id === id)), q = new Quantizer(scenePalette(course.theme, course));
  for (const c of COLORS) q.keep(c);
  const L = tableOf(q);
  for (const [name, t] of Object.entries(TINTS)) {
    const px = COLORS.map((c) => under(c, t)), img = { width: px.length, height: 1, data: new Uint8ClampedArray(px.flatMap((p) => [...p, 255])) };
    q.apply(/** @type {any} */ (img));
    px.forEach((p, i) => assert.deepEqual([...img.data.slice(i * 4, i * 4 + 3)], card(L, p), `${name}: #${COLORS[i].toString(16).padStart(6, '0')}`));
  }
});
test('a color a hair off a kept one is left as it is, and let go of with it', () => {
  const course = /** @type {any} */ (COURSES.find((c) => c.id === 'mtsac')), q = new Quantizer(scenePalette(course.theme, course));
  const one = () => q.apply(/** @type {any} */ ({ width: 1, height: 1, data: new Uint8ClampedArray([0x91, 0x62, 0x42, 255]) })).data;
  const was = [...one()];
  assert.notDeepEqual(was.slice(0, 3), [0x91, 0x62, 0x42]);
  q.keep(0x906040); assert.deepEqual([...one()].slice(0, 3), [0x91, 0x62, 0x42]);
  q.forget(); assert.deepEqual([...one()], was);
});
