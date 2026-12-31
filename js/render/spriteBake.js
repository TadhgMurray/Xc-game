// A sprite's pixels from a plain description of it, the same here on the page and on the sprite worker
// (js/spriteWorker.js): a runner from behind or from the side at a frame of the stride and a size, or a fan facing the lens at a
// moment of their cheer and a size. The page asks the worker for the sprites it will most likely want next
// (pixelPeople.js plan), and takes them only where it would have baked the very same pixels itself.

import { letGo } from './corners.js';
import { bakeTemp, outlineInto, phaseOf } from './pixel.js';
import { proxyOf, shadeInto } from './pixelFine.js';
import { computePose, drawRunnerBack, drawRunnerFigure } from './runner.js';
import { drawSpectatorFront } from './spectators.js';

/** @typedef {import('./runner.js').BackOpts} BackOpts */
/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {import('./sceneryShared.js').Look} Look */
/** @typedef {import('./sceneryShared.js').Kit} Kit */
/** @typedef {(x: CanvasRenderingContext2D, X: number, Y: number, f: number) => void} DrawFine */
/**
 * What a sprite is, in plain numbers and objects (cloned to the worker as they are).
 * @typedef {{ kind: 'b', k: number, at: number, look: Look, kit: Kit, o: BackOpts }
 *   | { kind: 's', k: number, at: number, look: Look, kit: Kit, pose: Parameters<typeof computePose>[1], o: Parameters<typeof drawRunnerFigure>[4] }
 *   | { kind: 'f', k: number, sp: Fan, tf: number, o: { cold?: boolean } }} Spec
 */

/** the drawing a description stands for @param {Spec} d @returns {DrawFine} */
export function drawOf(d) {
  if (d.kind === 'b') return (x, X, Y) => drawRunnerBack(x, X, Y, d.k, phaseOf(d.at), d.look, d.kit, d.o);
  if (d.kind === 's') return (x, X, Y) => { x.translate(X, Y); x.scale(d.k, -d.k); drawRunnerFigure(x, computePose(phaseOf(d.at), d.pose), d.look, d.kit, d.o); };
  return (x, X, Y) => drawSpectatorFront(x, X, Y, d.k, d.sp, d.tf, d.o);
}

/** the box round what is drawn in a sprite, grown by one for its outline and by two (what the outline looks at), [x0, y0, x1, y1) */
const BOX = [0, 0, 0, 0], BOX2 = [0, 0, 0, 0];
/** BOX and BOX2 of the first w * h of px; false if nothing is drawn @param {Uint32Array} px @param {number} w @param {number} h */
function boxOf(px, w, h) {
  const n = w * h;
  let a = 0, b = n - 1;
  while (a < n && !(px[a] >>> 24)) a++;
  if (a === n) { BOX.fill(0); return false; }
  while (!(px[b] >>> 24)) b--;
  const y0 = Math.floor(a / w), y1 = Math.floor(b / w) + 1;
  let x0 = w, x1 = 0;
  for (let y = y0; y < y1; y++) {
    const at = y * w;
    for (let x = 0; x < x0; x++) if (px[at + x] >>> 24) x0 = x;
    for (let x = w - 1; x >= x1; x--) if (px[at + x] >>> 24) x1 = x + 1;
  }
  for (const [B, m] of /** @type {[number[], number][]} */ ([[BOX, 1], [BOX2, 2]])) {
    B[0] = Math.max(0, x0 - m); B[1] = Math.max(0, y0 - m); B[2] = Math.min(w, x1 + m); B[3] = Math.min(h, y1 + m);
  }
  return true;
}

/** the same made of squares b pixels wide, where the picture around it is drawn finer than people are (pixel.js peopleBlocks)
 * @param {number[]} box @param {number} b @param {DrawFine} draw @param {{ ss: number, cover: number, b?: number }} o @param {number} sunDir @param {import('./pixelStore.js').PixelStore} [store]
 * @returns {{ px: Uint32Array, pp: Uint32Array, cut?: number[] }} */
// eslint-disable-next-line max-params -- as spritePixels
function inBlocks([w, h, ox, oy], b, draw, o, sunDir, store) {
  const small = [Math.ceil(w / b), Math.ceil(h / b), Math.floor(ox / b), Math.floor(oy / b)];
  const at = spritePixels(small, 1, (x, X, Y, f) => { x.save(); x.scale(1 / b, 1 / b); draw(x, X * b, Y * b, f); x.restore(); }, { ss: o.ss, cover: o.cover }, sunDir);
  const [x0, y0, x1, y1] = at.cut ?? [0, 0, 0, 0], sw = x1 - x0, dx = ox - small[2] * b, dy = oy - small[3] * b;
  const cut = [Math.min(w, x0 * b + dx), Math.min(h, y0 * b + dy), Math.min(w, x1 * b + dx), Math.min(h, y1 * b + dy)], W = cut[2] - cut[0], H = cut[3] - cut[1];
  const px = store ? store.take(W * H).fill(0) : new Uint32Array(W * H);
  const from = at.px;
  for (let y = 0, q = 0; y < H; y += b, q += sw) {
    const z = y * W; // (a row of them, and the same again as often as they are high)
    for (let x = 0, s = q; x < W; s++) { const c = from[s]; for (const e = Math.min(W, x + b); x < e; x++) px[z + x] = c; }
    for (let k = 1; k < b && y + k < H; k++) px.copyWithin(z + k * W, z, z + W);
  }
  return { px, pp: px, cut };
}
/** a sprite's shaded pixels before their outline, kept from bake to bake */
let SHADED = new Uint32Array(4096);
/**
 * A sprite's pixels (fine) and its proxy's (art pixels): drawn, shaded and outlined, the first two in scratch arrays
 * kept bake to bake, only the outlined pixels kept. box [w, h, ox, oy] art pixels, f fine pixels to one.
 * @param {number[]} box @param {number} f @param {DrawFine} draw @param {{ ss: number, cover: number, b?: number }} o
 * At f 1 the two are one array, of only the box cut [x0, y0, x1, y1) of the picture, the rest being empty: over half of a
 * runner's or a fan's is, and thousands are kept.
 * @param {number} sunDir @param {import('./pixelStore.js').PixelStore} [store] where that array is had from (f 1), else a new one
 * @returns {{ px: Uint32Array, pp: Uint32Array, cut?: number[] }}
 */
// eslint-disable-next-line max-params -- the page's own, and where to put it
export function spritePixels(box, f, draw, o, sunDir, store) {
  if (o.b && o.b > 1 && f === 1) return inBlocks(box, o.b, draw, o, sunDir, store);
  const [wc, hc, ox, oy] = box;
  const w = wc * f, h = hc * f;
  const { px: raw, own } = bakeTemp(w, h, (/** @type {CanvasRenderingContext2D} */ x) => draw(x, ox * f, oy * f, f), o);
  if (SHADED.length < w * h) SHADED = new Uint32Array(Math.max(w * h, SHADED.length * 2));
  // (only in the box round what is drawn: over half of these pictures is empty)
  const any = boxOf(raw, w, h);
  if (f === 1) {
    if (any) shadeInto(raw, w, h, sunDir, SHADED, BOX2);
    if (own) letGo(raw); // (left to a collection, the canvas's pixels read each bake piled up until a long one came)
    const n = (BOX[2] - BOX[0]) * (BOX[3] - BOX[1]), px = store ? store.take(n).fill(0) : new Uint32Array(n);
    if (any) outlineInto(SHADED, w, h, px, undefined, BOX);
    return { px, pp: px, cut: BOX.slice() };
  }
  shadeInto(raw, w, h, sunDir, SHADED);
  // (outlined into the array the canvas was read into, where that is free now and its size: no new one)
  const px = outlineInto(SHADED, w, h, own ? raw : new Uint32Array(w * h));
  return { px, pp: proxyOf(px, w, h, f) };
}
