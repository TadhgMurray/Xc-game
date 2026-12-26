// What a runner in the behind view puts in the 3D picture's list (js/render/chaseGL.js): their sprite and plain shadow are written straight in
// (GroundGL.figure and oval), the very corners the canvas's calls make of them (RecCtx), and in the order they would be.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const G = /** @type {any} */ (globalThis);
G.document ??= { createElement: () => ({ getContext: () => null }) };
const { GroundGL, RecCtx } = await import('../js/render/chaseGL.js');
const { PixelImage } = await import('../js/render/pixelImage.js');
const { SPR, ALL0, ALL1, corner } = await import('../js/render/spriteCorner.js');

const img = new PixelImage(20, 40, new Uint32Array(800).fill(0xff102030));
function list() {
  const g = Object.create(GroundGL.prototype), ent = { t: null, u0: 0.25, v0: 0.5, su: 0.01, sv: 0.02, b0: corner(9, 9), b1: corner(29, 49) };
  Object.assign(g, { cv: { width: 800, height: 600 }, atlasTex: {}, whiteEntry: { t: null, b0: ALL0, b1: ALL1 }, rows: new Float32Array(1024), rn: 1, sn: 0,
    sv: new Float32Array(SPR * 4 * 64), runs: [], boxes: new Float64Array(16), bn: 0, bm: 0, profs: [], dirty: [Infinity, Infinity, -Infinity, -Infinity], spriteEntry: () => ent });
  g.sc = new Uint32Array(g.sv.buffer);
  const x = new RecCtx(g, /** @type {any} */ ({ canvas: {}, globalAlpha: 1 }));
  x.base = [2, 0, 0, 2, 3, 5]; x.begin(37);
  return { g, x };
}
/** all of it that is drawn from @param {any} g */
const all = (g) => ({ corners: [...g.sc.subarray(0, g.sn)], rows: [...g.rows.subarray(0, g.rn * 8)], runs: g.runs.map((/** @type {any[]} */ r) => r.slice(1)), boxes: [...g.boxes.subarray(0, g.bn)],
  profs: g.profs.map((/** @type {any} */ p) => p === img), dirty: [...g.dirty] });

test("a runner's sprite and shadow are the same corners as the canvas's calls make", () => {
  let n = 0;
  for (const [X, Y] of [[100, 120], [-9, 30], [399, 299], [-300, 50], [50, 900]]) for (const r of [1.3, 3, 9, 20, 40]) for (const a of [1, 0.55, 0.002]) {
    const A = list(), B = list(), css = 'rgba(12,18,10,0.26)';
    for (let i = 0; i < 2; i++) { // (two, so one run goes on from the last)
      A.x.globalAlpha = a; A.x.fillStyle = css; A.x.beginPath(); A.x.ellipse(X, Y, r, r * 0.22, 0, 0, Math.PI * 2); A.x.fill();
      A.x.drawImage(img, X - 5, Y - 20, 20.5, 41);
      const m = B.x.m;
      B.g.oval(m, X, Y, r, r * 0.22, css, a, B.x.d);
      B.g.figure(img, m[0] * (X - 5) + m[4], m[3] * (Y - 20) + m[5], m[0] * (X - 5 + 20.5) + m[4], m[3] * (Y - 20 + 41) + m[5], a, B.x.d);
    }
    assert.deepEqual(all(B.g), all(A.g), `at ${X}, ${Y}, ${r} wide, alpha ${a}`);
    n += A.g.sn;
  }
  assert.ok(n > 1000);
});
