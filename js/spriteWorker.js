// Sprites made ahead off the page's thread (render/spriteBake.js): descriptions in, their pixels back, a few
// milliseconds' worth to a message, moved rather than copied. Drawn on a canvas of the worker's own, the same way the page draws them.

import { PixelImage } from './render/pixelImage.js';
import { drawOf, spritePixels } from './render/spriteBake.js';

/** a sprite's proxy as a picture ready to be drawn on a canvas: the side view draws its on one, and a canvas made on the page
 * for each, 20 and more a frame where the slope changes under a pack, took longer than all the rest of taking them
 * @param {number[]} box @param {Uint32Array} px @param {number[]} [cut] @returns {ImageBitmap | null} */
function picture([w, h], px, cut = [0, 0, w, h]) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return null;
  if (px.length) x.putImageData(new ImageData(new Uint8ClampedArray(/** @type {ArrayBuffer} */ (px.buffer), px.byteOffset, px.length * 4), cut[2] - cut[0]), cut[0], cut[1]);
  return c.transferToImageBitmap();
}

/** its colors, 0xRRGGBB, each once: the very ones the page would find looking through it (pixelPeople.js keepPx)
 * @param {number[]} box @param {Uint32Array} px @param {number[]} [cut] @returns {number[]} */
function colors([w, h], px, cut) {
  const im = new PixelImage(w, h, px, cut), seen = new Set();
  for (let y = im.by0; y < im.by1; y++) for (let x = im.bx0; x < im.bx1; x++) {
    const v = px[im.at(x, y)];
    if (v >>> 24) seen.add(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255));
  }
  return [...seen];
}

/** how long (ms) it makes sprites for before it sends back those made */
const LOT = 4;
globalThis.onmessage = (/** @type {MessageEvent} */ e) => {
  /** @type {any[]} (the first says how long, ms, the lot took: took) */ let made = [];
  /** @type {Transferable[]} */ let T = [];
  let t0 = performance.now();
  const send = () => { if (made.length) { made[0].took = performance.now() - t0; globalThis.postMessage(made, { transfer: T }); } made = []; T = []; t0 = performance.now(); };
  for (const { id, box, f, o, sun, spec } of e.data) {
    try {
      const { px, pp, cut } = spritePixels(box, f, drawOf(spec), o, sun);
      // (px is an array of its own, or the one the canvas was read into: never shared with the next bake; pp is px at f 1)
      const side = spec.kind === 's', pic = side ? picture(box, pp, cut) : null, cols = side ? colors(box, pp, cut) : null;
      made.push({ id, px, pp: pp === px ? null : pp, cut, pic, cols });
      T.push(px.buffer); if (pp !== px) T.push(pp.buffer); if (pic) T.push(pic);
    } catch (err) {
      made.push({ id, err: String(/** @type {any} */ (err)?.stack ?? err) });
    }
    if (performance.now() - t0 > LOT) send();
  }
  send();
};
