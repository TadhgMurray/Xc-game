// A clip with a soft edge where the browser's own is hard: a canvas on no page cuts whole pixels (so on a worker: viewWorker.js), one on
// the page shades those the edge crosses. The side view's picture is the same drawn on either.

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @type {Ctx | null} what is to be cut, drawn alone; kept, as one is wanted most frames */ let layer = null;

/**
 * A fill or a picture, with ctx clipped to a path, where a clip is hard: drawn on a canvas of its own, cut there to the path filled (a fill's
 * edge is soft anywhere), and put down so. One at a time, as a clip does it: several cut at once came out a shade off where they lie
 * over one another.
 * @param {Ctx} ctx @param {(x: Ctx) => void} path traces it, from beginPath on @param {(x: Ctx) => void} draw
 */
export function cut(ctx, path, draw) {
  const { width: w, height: h } = ctx.canvas, x = clear(w, h);
  x.save();
  x.setTransform(ctx.getTransform()); x.imageSmoothingEnabled = ctx.imageSmoothingEnabled; x.imageSmoothingQuality = ctx.imageSmoothingQuality;
  x.save(); draw(x); x.restore();
  x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; path(x); x.fill();
  x.restore();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(x.canvas, 0, 0); ctx.restore();
}
/** the layer, that big, with nothing on it @param {number} w @param {number} h @returns {Ctx} */
function clear(w, h) {
  layer ??= /** @type {Ctx} */ (document.createElement('canvas').getContext('2d', { willReadFrequently: true }));
  const c = layer.canvas;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else layer.clearRect(0, 0, w, h);
  return layer;
}
