// Atmospheric passes shared by the pixel style: lit clouds, horizon haze and sun light leak.

import { rgba } from '../util.js';
import { canvas, linGrad } from './sceneryShared.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @param {HTMLCanvasElement} c */
const ctx2d = (c) => /** @type {Ctx} */ (c.getContext('2d', { willReadFrequently: true }));

/** Clouds: bright tops, gray flat bases. @param {HTMLCanvasElement} c */
export function lightClouds(c) {
  const x = ctx2d(c);
  x.save(); x.globalCompositeOperation = 'source-atop';
  x.fillStyle = linGrad(x, [0, 0, 0, c.height], [[0, 'rgba(255,255,255,0.35)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(70,78,92,0.35)']]);
  x.fillRect(0, 0, c.width, c.height);
  x.restore();
  return c;
}

// Distance: tint a far layer toward the sky's haze.
/** @param {HTMLCanvasElement} c @param {number} px @param {string | null} [haze] @param {number} [amt] */
export function soften(c, px, haze = null, amt = 0) {
  const [o, x] = canvas(c.width, c.height);
  if (px) x.filter = `blur(${px}px)`;
  x.drawImage(c, 0, 0);
  if (px) x.filter = 'none';
  if (haze && amt) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = rgba(haze, amt); x.fillRect(0, 0, o.width, o.height); }
  return o;
}

/** Warm light from the sun's side, cool shadow on the other.
 * @param {Ctx} ctx @param {number} W @param {number} H @param {number} sunX @param {boolean} [warm] */
export function lightLeak(ctx, W, H, sunX, warm = true) {
  ctx.fillStyle = linGrad(ctx, [sunX < W / 2 ? 0 : W, 0, sunX < W / 2 ? W : 0, H], [
    [0, warm ? 'rgba(255,214,150,0.10)' : 'rgba(220,230,255,0.06)'], [1, 'rgba(30,50,80,0.06)'],
  ]);
  ctx.fillRect(0, 0, W, H);
}
