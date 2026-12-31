// Sprites made ahead off the page's thread (render/spriteBake.js): descriptions in, their pixels back, a few
// milliseconds' worth to a message, all in one buffer (render/spriteLot.js) that comes back to be filled again. Drawn on a canvas of the worker's own, the same way the page draws them.

import { letGo } from './render/corners.js';
import { PixelImage } from './render/pixelImage.js';
import { drawOf, spritePixels } from './render/spriteBake.js';
import { lotSize, packLot } from './render/spriteLot.js';

/** a sprite's proxy as a picture ready to be drawn on a canvas: the side view draws its on one, and a canvas made on the page
 * for each, 20 and more a frame where the slope changes under a pack, took longer than all the rest of taking them
 * @param {number[]} box @param {Uint32Array} px @param {number[]} [cut] @returns {ImageBitmap | null} */
function picture([w, h], px, cut = [0, 0, w, h]) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return null;
  if (px.length) x.putImageData(new ImageData(new Uint8ClampedArray(/** @type {ArrayBuffer} */ (px.buffer), px.byteOffset, px.length * 4), cut[2] - cut[0]), cut[0], cut[1]);
  return c.transferToImageBitmap();
}

/** its colors, 0xRRGGBB, each once and first seen first: the very ones the page would find looking through it (pixelPeople.js keepPx)
 * @param {PixelImage} im @returns {number[]} */
function colors(im) {
  const px = im.px, seen = new Set();
  let last = 0;
  for (let y = im.by0; y < im.by1; y++) for (let i = im.at(im.bx0, y), e = i + im.bx1 - im.bx0; i < e; i++) {
    const v = px[i];
    if (v === last || !(v >>> 24)) continue;
    last = v; seen.add(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255));
  }
  return [...seen];
}

/** how long (ms) it makes sprites for before it sends back those made */
const LOT = 4;
/** buffers the page has sent back, and how many are kept @type {ArrayBuffer[]} */
const spare = [], KEEP = 8;
/** a buffer of at least n bytes: the smallest there is, else a new one @param {number} n */
function room(n) {
  let k = -1;
  spare.forEach((b, i) => { if (b.byteLength >= n && (k < 0 || b.byteLength < spare[k].byteLength)) k = i; });
  return k < 0 ? new ArrayBuffer(Math.max(1 << 16, 2 ** Math.ceil(Math.log2(n)))) : spare.splice(k, 1)[0];
}
/** @param {ArrayBuffer[]} L */
function had(L) {
  spare.push(...L);
  if (spare.length > KEEP) { spare.sort((a, b) => b.byteLength - a.byteLength); spare.length = KEEP; }
}
globalThis.onmessage = (/** @type {MessageEvent} */ e) => {
  /** @type {any[]} */ let made = [];
  let t0 = performance.now();
  // (took: how long, ms, the lot did; pics: the side view's)
  const send = () => {
    if (made.length) {
      const buf = room(lotSize(made) * 4), side = made.some((a) => a.pic);
      packLot(made, buf);
      for (const { px, pp } of made) { letGo(px); if (pp) letGo(pp); }
      const pics = side ? made.map((a) => a.pic ?? null) : null;
      globalThis.postMessage({ buf, took: performance.now() - t0, pics }, { transfer: [buf, ...(pics ?? []).filter(Boolean)] });
    }
    made = []; t0 = performance.now();
  };
  for (const { id, box, f, o, sun, spec, back } of e.data) {
    if (back) { had(back); continue; }
    try {
      const { px, pp, cut } = spritePixels(box, f, drawOf(spec), o, sun);
      // (px is an array of its own, or the one the canvas was read into: never shared with the next bake; pp is px at f 1)
      const side = spec.kind === 's', pic = side ? picture(box, pp, cut) : null, im = new PixelImage(box[0], box[1], pp, cut, undefined, f === 1 ? o.b : 1);
      made.push({ id, px, pp: pp === px ? null : pp, cut, pic, cols: colors(im), prof: im.prof });
    } catch (err) {
      made.push({ id, err: String(/** @type {any} */ (err)?.stack ?? err) });
    }
    if (performance.now() - t0 > LOT) send();
  }
  send();
};
