// A baked pixel sprite (w x h, RGBA little-endian) with its per-column opaque span profile.
// Kept in its own tiny module so pixelPeople.js does not pull in the 3D chase WebGL stack on the title screen.

/**
 * P: each column of w x h pixels, the first and last rows at least half opaque in it (-1 where none)
 * @param {Int16Array} P @param {Uint32Array} px @param {number} w @param {number} h
 */
function columns(P, px, w, h) {
  // (row by row, the way the pixels lie)
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) if (px[k] >>> 24 >= 128) { if (P[2 * i] < 0) P[2 * i] = j; P[2 * i + 1] = j; }
}

/**
 * A picture known by its pixels alone (a baked sprite: w x h, RGBA little-endian) that the 3D picture draws as it would a
 * frozen canvas of them (drawImage), with no canvas made for it: a canvas a sprite, and three weak tables' entries each,
 * made and let go many a frame at speed, were much of what the page's collections had to go through.
 */
export class PixelImage {
  /** @param {number} w @param {number} h @param {Uint32Array} px */
  constructor(w, h, px) {
    this.width = w; this.height = h; this.px = px;
    const P = /** @type {Int16Array & { h?: number }} */ (new Int16Array(2 * w).fill(-1));
    P.h = h;
    columns(P, px, w, h);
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
}
