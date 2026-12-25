// A mesh's corners and indices as they're made, straight into the 32-bit numbers they end up as: a plain array of millions
// of numbers, copied into one at the end, was a good part of making the trees and houses. Each array outgrown is let go at
// once: left to a collection, a course's trees being made held a few hundred MB at once, and a phone may close a page for it.

/** an array done with (nothing may read it again): its memory given back now, where the browser can
 * @param {{ buffer: ArrayBufferLike } | null | undefined} a */
export function letGo(a) { /** @type {any} */ (a?.buffer)?.transfer?.(0); }

/** the first n numbers of a, in an array of just their size; a is done with
 * @template {Float32Array | Uint32Array} T @param {T} a @param {number} n @returns {T} */
export function trim(a, n) {
  if (n === a.length) return a;
  const b = /** @type {T} */ (a.slice(0, n));
  letGo(a);
  return b;
}
/** a's numbers in an array of n; a is done with @template {Float32Array | Uint32Array} T @param {T} a @param {number} n @returns {T} */
export function grown(a, n) {
  const b = /** @type {T} */ (new (/** @type {any} */ (a.constructor))(n));
  b.set(a);
  letGo(a);
  return b;
}

/** corners, 13 numbers each (chaseGL.js) */
export class Corners {
  /** @param {number} [n] room for this many corners to begin with */
  constructor(n = 4096) { this.a = new Float32Array(n * 13); /** how many numbers so far */ this.length = 0; }
  /** a corner: where it is, its color, its four weights, its normal
   * @param {number} x @param {number} y @param {number} z @param {number} r @param {number} g @param {number} b
   * @param {number} w0 @param {number} w1 @param {number} w2 @param {number} w3 @param {number} nx @param {number} ny @param {number} nz */
  push(x, y, z, r, g, b, w0, w1, w2, w3, nx, ny, nz) {
    const o = this.length;
    let a = this.a;
    if (o + 13 > a.length) a = this.a = grown(a, a.length * 2);
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = r; a[o + 4] = g; a[o + 5] = b;
    a[o + 6] = w0; a[o + 7] = w1; a[o + 8] = w2; a[o + 9] = w3; a[o + 10] = nx; a[o + 11] = ny; a[o + 12] = nz;
    this.length = o + 13;
  }
  /** the corners, in an array of just their size (no more can be added) */
  done() { return trim(this.a, this.length); }
}

/** indices, two (a line) or three (a triangle) at a time */
export class Indices {
  /** @param {number} [n] room for this many to begin with */
  constructor(n = 4096) { this.a = new Uint32Array(n); this.length = 0; }
  /** @param {number} p @param {number} q */
  two(p, q) {
    const o = this.length;
    let a = this.a;
    if (o + 2 > a.length) a = this.a = grown(a, a.length * 2 + 2);
    a[o] = p; a[o + 1] = q;
    this.length = o + 2;
  }
  /** @param {number} p @param {number} q @param {number} r */
  three(p, q, r) {
    const o = this.length;
    let a = this.a;
    if (o + 3 > a.length) a = this.a = grown(a, a.length * 2 + 3);
    a[o] = p; a[o + 1] = q; a[o + 2] = r;
    this.length = o + 3;
  }
  /** in an array of just their size (no more can be added) */
  done() { return trim(this.a, this.length); }
}
