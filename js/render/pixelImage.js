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
  }
}
