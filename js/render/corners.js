// A mesh's corners as they're made, 13 numbers each (chaseGL.js), straight into the 32-bit floats they end up as: a
// plain array of millions of numbers, copied into one at the end, was a good part of making the trees and houses.

export class Corners {
  /** @param {number} [n] room for this many corners to begin with */
  constructor(n = 4096) { this.a = new Float32Array(n * 13); /** how many numbers so far */ this.length = 0; }
  /** a corner: where it is, its color, its four weights, its normal
   * @param {number} x @param {number} y @param {number} z @param {number} r @param {number} g @param {number} b
   * @param {number} w0 @param {number} w1 @param {number} w2 @param {number} w3 @param {number} nx @param {number} ny @param {number} nz */
  push(x, y, z, r, g, b, w0, w1, w2, w3, nx, ny, nz) {
    const o = this.length;
    let a = this.a;
    if (o + 13 > a.length) { a = new Float32Array(a.length * 2); a.set(this.a); this.a = a; }
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = r; a[o + 4] = g; a[o + 5] = b;
    a[o + 6] = w0; a[o + 7] = w1; a[o + 8] = w2; a[o + 9] = w3; a[o + 10] = nx; a[o + 11] = ny; a[o + 12] = nz;
    this.length = o + 13;
  }
  /** the corners, in an array of just their size */
  done() { return this.a.slice(0, this.length); }
}
