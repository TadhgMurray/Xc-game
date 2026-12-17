// A sprite's pixels from a plain description of it, the same here on the page and on the sprite worker
// (js/spriteWorker.js): a runner from behind at a frame of the stride and a size, or a fan facing the lens at a
// moment of their cheer and a size. The page asks the worker for the sprites it will most likely want next
// (pixelPeople.js plan), and takes them only where it would have baked the very same pixels itself.

import { bakeTemp, outlineInto, phaseOf } from './pixel.js';
import { proxyOf, shadeInto } from './pixelFine.js';
import { drawRunnerBack } from './runner.js';
import { drawSpectatorFront } from './spectators.js';

/** @typedef {import('./runner.js').BackOpts} BackOpts */
/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {import('./sceneryShared.js').Look} Look */
/** @typedef {import('./sceneryShared.js').Kit} Kit */
/** @typedef {(x: CanvasRenderingContext2D, X: number, Y: number, f: number) => void} DrawFine */
/**
 * What a sprite is, in plain numbers and objects (cloned to the worker as they are).
 * @typedef {{ kind: 'b', k: number, at: number, look: Look, kit: Kit, o: BackOpts }
 *   | { kind: 'f', k: number, sp: Fan, tf: number, o: { cold?: boolean } }} Spec
 */

/** the drawing a description stands for @param {Spec} d @returns {DrawFine} */
export function drawOf(d) {
  if (d.kind === 'b') return (x, X, Y) => drawRunnerBack(x, X, Y, d.k, phaseOf(d.at), d.look, d.kit, d.o);
  return (x, X, Y) => drawSpectatorFront(x, X, Y, d.k, d.sp, d.tf, d.o);
}

/** a sprite's shaded pixels before their outline, kept from bake to bake */
let SHADED = new Uint32Array(4096);
/**
 * A sprite's pixels (fine) and its proxy's (art pixels): drawn, shaded and outlined, the first two in scratch arrays
 * kept bake to bake, only the outlined pixels kept. box [w, h, ox, oy] art pixels, f fine pixels to one.
 * @param {number[]} box @param {number} f @param {DrawFine} draw @param {{ ss: number, cover: number }} o
 * @param {number} sunDir @returns {{ px: Uint32Array, pp: Uint32Array }}
 */
export function spritePixels([wc, hc, ox, oy], f, draw, o, sunDir) {
  const w = wc * f, h = hc * f;
  const { px: raw, own } = bakeTemp(w, h, (/** @type {CanvasRenderingContext2D} */ x) => draw(x, ox * f, oy * f, f), o);
  if (SHADED.length < w * h) SHADED = new Uint32Array(Math.max(w * h, SHADED.length * 2));
  shadeInto(raw, w, h, sunDir, SHADED);
  // (outlined into the array the canvas was read into, where that is free now and its size: no new one)
  const px = outlineInto(SHADED, w, h, own ? raw : new Uint32Array(w * h));
  return { px, pp: f > 1 ? proxyOf(px, w, h, f) : px };
}
