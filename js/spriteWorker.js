// Sprites made ahead off the page's thread (render/spriteBake.js): a description in, its pixels back, moved rather
// than copied. Drawn on a canvas of the worker's own, the same way the page draws them.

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

/** its colors, 0xRRGGBB, each once and first seen first: the very ones the page would find looking through it (pixelPeople.js
 * keepPx) @param {PixelImage} im @returns {Int32Array} */
function colors(im) {
  const px = im.px, seen = new Set();
  let last = 0;
  for (let y = im.by0; y < im.by1; y++) for (let i = im.at(im.bx0, y), e = i + im.bx1 - im.bx0; i < e; i++) {
    const v = px[i];
    if (v === last || !(v >>> 24)) continue;
    last = v; seen.add(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255));
  }
  return Int32Array.from(seen);
}

globalThis.onmessage = (/** @type {MessageEvent} */ e) => {
  const { id, box, f, o, sun, spec } = e.data;
  try {
    const { px, pp, cut } = spritePixels(box, f, drawOf(spec), o, sun);
    // (px is an array of its own, or the one the canvas was read into: never shared with the next bake; pp is px at f 1)
    const side = spec.kind === 's', pic = side ? picture(box, pp, cut) : null, im = new PixelImage(box[0], box[1], pp, cut), cols = colors(im), prof = im.prof;
    const T = [px.buffer, cols.buffer, prof.buffer]; if (pp !== px) T.push(pp.buffer);
    globalThis.postMessage({ id, px, pp: pp === px ? null : pp, cut, pic, cols, prof }, { transfer: pic ? [...T, pic] : T });
  } catch (err) {
    globalThis.postMessage({ id, err: String(/** @type {any} */ (err)?.stack ?? err) });
  }
};
