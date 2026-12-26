// Mist lying at daybreak (light.js fog.low): thickest at the foot of the far trees, thinner up them and toward the lens, and
// none over what is near. Drawn into the scene itself: from behind, MIST_D from the lens, so whoever is nearer stands
// clear of it; from the side, before anyone on the course. In even flat steps, like the sky.
import { clamp } from '../util.js';

/** @typedef {import('./scene.js').Scene} Scene */

/** how far from the lens it begins, m (where the ground is as far down the picture as it reaches) */ export const MIST_D = 16;
/** where the land it lies on is looked for, m ahead */ export const MIST_AT = [60, 90, 130, 180];
/** pale gray once the low sun's gold is over it (lightOver.js) */ export const MIST_COL = '#e2ecfc';
const MOST = 0.55, STEPS = 9;
/** how far up and down it thins out, in parts of the view's height */ const UP = 0.09, DOWN = 0.11;

/** where each step ends, thickest first, in those parts */
const ENDS = Array.from({ length: STEPS }, (_, i) => Math.sqrt(-Math.log((STEPS - i - 0.5) / STEPS)));
/** whether any lies in this race @param {Scene} sc */
export const misty = (sc) => sc.light?.fog.low > 0.03;
/** All of it across the picture, the horizon hz down it, a strip at a time: none over another.
 * @param {Scene} sc @param {number} hz @param {(y: number, h: number, alpha: number) => void} put */
export function mist(sc, hz, put) {
  const a = 1 / sc.dpr, Hv = sc.H - sc.insetBottom, low = clamp(sc.light.fog.low, 0, 1) * MOST, at = (/** @type {number} */ y) => Math.round(y / a) * a;
  let up = at(hz), down = up;
  for (let i = 0; i < STEPS; i++) {
    const k = low * (STEPS - i) / STEPS, y0 = at(hz - ENDS[i] * UP * Hv), y1 = at(hz + ENDS[i] * DOWN * Hv);
    if (up > y0) put(y0, up - y0, k);
    if (y1 > down) put(down, y1 - down, k);
    up = Math.min(up, y0); down = Math.max(down, y1);
  }
}
/** the same onto a canvas @param {Scene} sc @param {CanvasRenderingContext2D} ctx @param {number} hz */
export function mistOn(sc, ctx, hz) {
  ctx.fillStyle = MIST_COL;
  mist(sc, hz, (y, h, k) => { ctx.globalAlpha = k; ctx.fillRect(0, y, sc.W, h); });
  ctx.globalAlpha = 1;
}
