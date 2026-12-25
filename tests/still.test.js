// What stands still in the behind view, drawn by the graphics card: the same picture as drawn a piece at a time on the page.
// (The pictures themselves, whole: tools/gpucount.cjs --ways 9 --off hazed, which needs a browser.)
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() { /* */ }, removeItem() { /* */ } };
const { drawShrub, shrubOf } = await import('../js/render/mtsacProps.js');
const { hexInt, mix } = await import('../js/util.js');

const SKY = '#c9d8e6', D = 850, K = 0.26;
const fog = Object.assign((c, d) => mix(c, SKY, Math.min(1, d / D) * K), { D, K });
/** a stand-in for the canvas (rec: for the 3D picture's), keeping each pixel's color */
function canvas(rec, dpr) {
  const px = new Map(), at = (x, y) => `${x},${y}`;
  return { px, isRec: rec, canvas: { width: 1280, height: 720 }, fillStyle: '', getTransform: () => ({ a: dpr, d: dpr, e: 0, f: 0 }), save() { /* */ }, restore() { /* */ }, setTransform() { /* */ },
    fillRect(x, y, w, h) { for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) px.set(at(i, j), this.fillStyle); },
    // (as the graphics card does: each pixel the picture's color at its middle, paled by k)
    hazed(im, x, y, w, h, u, v, k) {
      this.whole = true;
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
        const p = im.px[im.at(Math.floor(((i + 0.5) / w) * u * im.width), Math.floor((v + ((j + 0.5) / h) * (1 - v)) * im.height))];
        if (p >>> 24) px.set(at(x + i, y + j), mix(`#${[p & 255, (p >> 8) & 255, (p >> 16) & 255].map((c) => c.toString(16).padStart(2, '0')).join('')}`, SKY, k));
      }
    } };
}

test('a shrub drawn as one picture is the shrub drawn a cell at a time', () => {
  let whole = 0, all = 0;
  for (let n = 0; n < 400; n++) {
    const d = 11 + (n % 40) * 9.37, k = 900 / d, dpr = n % 3 ? 1 : 2, o = shrubOf([n, n % 2 ? 1 : -1, 2, 0.4 + (n % 17) * 0.1, (n * 0.6180339) % 1]);
    const v = { spot: () => ({}), hw: () => 3, pt: () => ({ x: 300.3 + n * 0.37, y: 400.7 + n * 0.21, k, d }), sc: { sunDir: n % 5 ? 1 : -1 }, glv: { hazed: { sky: hexInt(SKY) } } };
    const A = canvas(false, dpr), B = canvas(true, dpr);
    drawShrub(v, A, o, fog); drawShrub(v, B, o, fog);
    assert.deepEqual([...B.px].sort(), [...A.px].sort(), `shrub ${n}, ${d.toFixed(1)} m off`);
    all++; if (B.whole) whole++;
  }
  assert.ok(whole > all * 0.6, `most go as one picture (${whole} of ${all})`);
});
