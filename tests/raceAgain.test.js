// The same race again in the scene of the one before (js/ui/aheadView.js restView, js/render/scene.js again): the palette's table is what a
// new race's is, once the last race's sprite colors are let go of.
import test from 'node:test';
import assert from 'node:assert/strict';

const { Quantizer, scenePalette } = await import('../js/render/pixel.js');
const { GpuQuant } = await import('../js/render/gpuQuant.js');
const { COURSES } = await import('../js/data/courses.js');

const pal = () => scenePalette(COURSES.find((c) => c.id === 'vcp').theme, {});
const tableOf = (/** @type {any} */ q) => {
  const g = Object.create(GpuQuant.prototype);
  Object.assign(g, { q, lut: new Uint8Array(512 * 512 * 4), built: false, twin: null, cells: new Uint16Array(8192), nCells: 0 });
  q.onKeep = null;
  while (!g.buildStep());
  return g;
};
/** as the pass has it: a cell's color, or left as it is */
const said = (/** @type {Uint8Array} */ L) => { const o = L.slice(); for (let i = 0; i < o.length; i += 4) if (!o[i + 3]) o[i] = o[i + 1] = o[i + 2] = 0; return o; };
const kept = Array.from({ length: 3000 }, (_, i) => (i * 2654435761 >>> 8) & 0xffffff);

test('the table on the GPU as it was before the race', () => {
  const fresh = said(tableOf(new Quantizer(pal())).lut), q = new Quantizer(pal());
  for (const c of kept) q.keep(c); // (some before it is built)
  const g = tableOf(q);
  assert.notDeepEqual(said(g.lut), fresh);
  q.forget(); g.forget();
  assert.deepEqual(said(g.lut), fresh);
  assert.ok(g.dirty && !g.lutUp && !g.nCells, 'all of it goes up again');
});
test('and no color of a palette is taken for one left alone', () => {
  for (const c of COURSES) for (const p of scenePalette(c.theme, c)) assert.ok(!(p[0] === 1 && !p[1] && !p[2]), c.id);
});
test('the pass without a GPU too', () => {
  const px = () => ({ width: 60, height: 50, data: new Uint8ClampedArray(Uint32Array.from(kept, (c) => (0xff000000 | (c & 255) << 16 | c & 0xff00 | c >> 16) >>> 0).buffer) });
  const q = new Quantizer(pal()), fresh = new Quantizer(pal()).apply(px()).data, era = q.era;
  for (const c of kept) q.keep(c);
  assert.deepEqual(q.apply(px()).data, px().data, 'kept: left as they are');
  q.forget();
  assert.deepEqual(q.apply(px()).data, fresh);
  assert.notEqual(q.era, era, 'the sky\'s colors are to be kept again');
});
