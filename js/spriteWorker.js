// Sprites made ahead off the page's thread (render/spriteBake.js): a description in, its pixels back, moved rather
// than copied. Drawn on a canvas of the worker's own, the same way the page draws them.

import { drawOf, spritePixels } from './render/spriteBake.js';

globalThis.onmessage = (/** @type {MessageEvent} */ e) => {
  const { id, box, f, o, sun, spec } = e.data;
  try {
    const { px, pp, cut } = spritePixels(box, f, drawOf(spec), o, sun);
    // (px is an array of its own, or the one the canvas was read into: never shared with the next bake; pp is px at f 1)
    globalThis.postMessage({ id, px, pp: pp === px ? null : pp, cut }, { transfer: pp === px ? [px.buffer] : [px.buffer, pp.buffer] });
  } catch (err) {
    globalThis.postMessage({ id, err: String(/** @type {any} */ (err)?.stack ?? err) });
  }
};
