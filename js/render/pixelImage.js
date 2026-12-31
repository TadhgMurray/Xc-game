// A baked pixel sprite (w x h, RGBA little-endian) with its per-column opaque span profile.
// Kept in its own tiny module so pixelPeople.js does not pull in the 3D chase WebGL stack on the title screen.

/**
 * P: each column of a picture, the first and last rows at least half opaque in it (-1 where none), from its pixels in the
 * box cut [x0, y0, x1, y1), made of squares b pixels wide @param {Int16Array} P @param {Uint32Array} px @param {number[]} cut @param {number} b
 */
function columns(P, px, [x0, y0, x1], b) {
  // (down from the top to the first and up from the bottom to the last: what lies between needn't be looked at)
  const w = x1 - x0, n = px.length;
  for (let i = 0; i < w; i += b) {
    let a = i, z = n - w + i;
    while (a < n && px[a] >>> 24 < 128) a += w * b;
    if (a >= n) continue;
    while (px[z] >>> 24 < 128) z -= w;
    for (let j = i; j < i + b && j < w; j++) { P[2 * (x0 + j)] = y0 + (a - i) / w; P[2 * (x0 + j) + 1] = y0 + (z - i) / w; }
  }
}

/**
 * A picture known by its pixels alone (a baked sprite: w x h, RGBA little-endian) that the 3D picture draws as it would a
 * frozen canvas of them (drawImage), with no canvas made for it: a canvas a sprite, and three weak tables' entries each,
 * made and let go many a frame at speed, were much of what the page's collections had to go through.
 */
export class PixelImage {
  /** px: its pixels, or only those in the box cut [x0, y0, x1, y1), the rest being empty
   * @param {number} w @param {number} h @param {Uint32Array} px @param {number[]} [cut] @param {Int16Array} [prof] its columns, where they
   * are known (the worker that drew it looked: spriteWorker.js) @param {number} [b] it is made of squares this many pixels wide, from the corner of cut on (spriteBake.js) */
  // eslint-disable-next-line max-params -- a picture, and what is known of it
  constructor(w, h, px, cut = [0, 0, w, h], prof = undefined, b = 1) {
    this.width = w; this.height = h; this.px = px;
    /** where it is on the GPU (chaseGL.js Entry) @type {any} */ this._gpu = null;
    /** whether each pixel is known to be all there or not at all (a baked sprite's: pixel.js modeDown), so there is nothing to multiply
     * by its alpha on the way to the GPU: the browser does that pixel by pixel, more than half of what sending one took */ this.solid = false;
    // (px's rows are this long, its first pixel at cx, cy)
    this.stride = cut[2] - cut[0]; this.cx = cut[0]; this.cy = cut[1]; this.b = b;
    /** each run of its pixels, once looked for (steadyPeople.js outline) @type {Int16Array | null} */ this.runs = null;
    const P = /** @type {Int16Array & { h?: number }} */ (prof ?? new Int16Array(2 * w).fill(-1));
    P.h = h;
    if (!prof) columns(P, px, cut, b);
    this.prof = P;
    // the box of what is drawn in it (columns bx0 to bx1, rows by0 to by1, the last of each not in it; bx1 0 if nothing
    // is): over half a runner's or a fan's picture is empty around them, and only this need go to the GPU
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let i = 0; i < w; i++) {
      const t = P[2 * i];
      if (t < 0) continue;
      if (x0 === w) x0 = i;
      x1 = i + 1;
      if (t < y0) y0 = t;
      if (P[2 * i + 1] >= y1) y1 = P[2 * i + 1] + 1;
    }
    this.bx0 = x0; this.bx1 = x1; this.by0 = y0; this.by1 = y1;
  }
  /** where the pixel at column x, row y is in px (inside the box drawn) @param {number} x @param {number} y */
  at(x, y) { return (y - this.cy) * this.stride + x - this.cx; }
}
