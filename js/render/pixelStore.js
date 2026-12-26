// Room for sprites' pixels that is used again: a sprite made ahead comes in a buffer lent by the worker (a lot), is copied into a place of
// about its size here, and gives the place back when nobody has it any more; the buffer goes back to the worker to be filled again. With a
// buffer of its own for each, some 700 MB of them a race at 32x, the browser's long collections came four and five times a race: it
// starts one when what the page holds has grown by so much, buffers and all.

/** places come in these many sizes to each doubling (so at most a fifth of one is left over), in blocks of SMALL numbers, or BIG for the bigger
 * ones; more than half of BIG has an array of its own */
const STEPS = 4, SMALL = 1 << 14, BIG = 1 << 18, LEAST = 64;
/** empty blocks kept for whichever size next wants one, of each kind (the rest are given back) */
const SPARE = 8;
/** no pixels: what a sprite has once its own are given back */
export const NO_PX = new Uint32Array(0);

/** @typedef {{ all: Uint32Array, bytes: Uint8Array, of: PixelStore, size: number, cls: number, free: number[] }} Block all: its numbers, bytes: the same for
 * the GPU (one view of the block, not one a sprite sent), of: whose it is, size: of each place in it, free: the places nobody has */

/** the block a buffer is, in any store @type {WeakMap<ArrayBufferLike, Block>} */
const BLOCKS = new WeakMap();
/** @param {ArrayBufferLike} buf @returns {Uint8Array | undefined} */
export const bytesOf = (buf) => BLOCKS.get(buf)?.bytes;
/** pixels nobody has any more, back to the store they are from (views at two fine grids have one each, and a runner may keep a sprite of
 * either): once each. False if they are in none @param {Uint32Array | Int16Array} a */
export function giveBack(a) {
  const b = BLOCKS.get(a.buffer);
  b?.of.give(a, b);
  return !!b;
}

/** which size a sprite of n pixels has @param {number} n */
const classOf = (n) => (n <= LEAST ? 0 : Math.ceil(Math.log2(n / LEAST) * STEPS - 1e-9));
/** @param {number} c */
const sizeOf = (c) => Math.ceil(LEAST * 2 ** (c / STEPS));

export class PixelStore {
  constructor() {
    /** by size, the blocks with a place free @type {Block[][]} */ this.open = [];
    /** how many blocks have places in them */ this.blocks = 0;
    /** the empty ones, small and big @type {Uint32Array[][]} */ this.spare = [[], []];
    /** the buffer of the block place() last found one in @type {ArrayBufferLike} */ this.buf = NO_PX.buffer;
    /** how many numbers all its blocks have, and how many are lent, for tools */ this.held = 0; this.lent = 0;
  }
  /** room for n pixels, whatever was there last still in it @param {number} n @returns {Uint32Array} */
  take(n) {
    if (!n) return NO_PX;
    const cls = classOf(n), size = sizeOf(cls);
    if (size > BIG / 2) return new Uint32Array(n);
    const at = this.place(cls, size);
    return new Uint32Array(this.buf, at * 4, n);
  }
  /** a free place of a size, in the block whose buffer is buf @param {number} cls @param {number} size @returns {number} where in it */
  place(cls, size) {
    const L = (this.open[cls] ??= []), b = L.length ? L[L.length - 1] : this.more(cls, size), at = /** @type {number} */ (b.free.pop());
    if (!b.free.length) L.pop();
    this.lent += size; this.buf = b.all.buffer;
    return at;
  }
  /** another block of places of a size @param {number} cls @param {number} size @returns {Block} */
  more(cls, size) {
    const big = size * 8 > SMALL ? 1 : 0;
    let all = this.spare[big].pop();
    if (!all) { all = new Uint32Array(big ? BIG : SMALL); this.held += all.length; }
    /** @type {Block} */ const b = { all, bytes: new Uint8Array(all.buffer), of: this, size, cls, free: [] };
    for (let at = all.length - size; at >= 0; at -= size) b.free.push(at);
    BLOCKS.set(all.buffer, b); this.blocks++; this.open[cls].push(b);
    return b;
  }
  /** a's pixels, in a place here @param {Uint32Array} a @returns {Uint32Array} */
  copy(a) { const p = this.take(a.length); p.set(a); return p; }
  /** as many smaller numbers (a sprite's outline), in a place of the same kind @param {Int16Array} a @returns {Int16Array} */
  copy16(a) {
    const n = a.length, cls = classOf((n + 1) >> 1), size = sizeOf(cls);
    if (!n || size > BIG / 2) return a.slice();
    const at = this.place(cls, size), q = new Int16Array(this.buf, at * 4, n);
    q.set(a);
    return q;
  }
  /** a place in one of its blocks free again (giveBack) @param {Uint32Array | Int16Array} a @param {Block} b */
  give(a, b) {
    const L = this.open[b.cls];
    if (!b.free.length) L.push(b);
    b.free.push(a.byteOffset / 4); this.lent -= b.size;
    if (b.free.length < Math.floor(b.all.length / b.size) || L.length < 2) return; // (one of each size stays, empty or not)
    L.splice(L.indexOf(b), 1); this.blocks--; BLOCKS.delete(a.buffer);
    const S = this.spare[b.all.length === BIG ? 1 : 0];
    if (S.length < SPARE) S.push(b.all);
    else { this.held -= b.all.length; /** @type {any} */ (b.all.buffer).transfer?.(0); }
  }
}
