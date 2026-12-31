// Runners held still on the screen. The pixel style turns its cameras in whole art pixels (3 screen pixels on a laptop)
// and puts the finished picture on screen the rest of the way over (Scene.blit), so the land glides. A runner, though, is
// put down on whole art pixels too, and each went to the nearest one on its own: the one you follow, who should stand
// still on the screen, was carried off by the picture's shift a screen pixel at a time and then sprang three back, many
// times a second, at any frame rate, and all those near them too.
//
// So everyone is put down where the one followed lands on a whole art pixel, and the part of the picture they are in goes
// on screen by the shift that puts that runner where they really are. The one followed is then never more than half a
// screen pixel out, and the rest move over an art pixel only as they gain or lose ground on them.
//
// That part is only them, to the pixel, and the edge of their shadow. The ground right by them once went too (a box around each, then an
// art pixel around them), and every line on it stepped there: a rope, a lane line, the edge of a road. What of the picture beneath
// still shows past them, less than an art pixel on one side, is covered with the ground next to it, which stays where it is
// (edges). A rope in front of someone is put on again last.

/** smaller than this on screen (CSS pixels to the meter), a runner is left to the picture's own shift */
export const STEADY_K = 20;
/** how far past a whole art pixel a runner goes before the next is theirs: at a half, one just between two went to and fro */
const STAY = 0.7;
/** the grid the parts of the picture are cut on, art pixels */
const CELL = 4;

/** rows of the picture are looked through 1 << LOT pixels at a time: most of those have nobody in them */
const LOT = 5;
/** which lots of the rows something was put in @typedef {{ W: number, H: number, w: number, on: Uint8Array }} Lots */

/** @typedef {import('./pixelImage.js').PixelImage} PixelImage */
/** the runs being found */ let FOUND = new Int16Array(3 * 1024);
/** each run of a picture's pixels: its row, first column and last (not in it), in threes @param {PixelImage} im @returns {Int16Array} */
export function outline(im) {
  if (im.runs) return im.runs;
  const { px, stride, cx, cy, bx0, bx1, by0, by1, b } = im;
  let O = FOUND, n = 0;
  for (let y = by0; y < by1; y += b) { // (a row of its squares at a time: the rest of each has the same runs)
    const p = (y - cy) * stride - cx, row = n;
    for (let x = bx0; x < bx1; x += b) {
      if (!(px[p + x] >>> 24)) continue;
      const from = x;
      while (x < bx1 && px[p + x] >>> 24) x += b;
      if (n + 3 > O.length) { FOUND = new Int16Array(O.length * 2); FOUND.set(O); O = FOUND; }
      O[n++] = y; O[n++] = from; O[n++] = Math.min(x, bx1);
    }
    const m = n - row, more = Math.min(b, by1 - y);
    if (n + m * more > O.length) { FOUND = new Int16Array(Math.max(O.length * 2, n + m * more)); FOUND.set(O); O = FOUND; }
    for (let k = 1; k < more; k++) for (let i = row; i < row + m; i += 3) { O[n++] = y + k; O[n++] = O[i + 1]; O[n++] = O[i + 2]; }
  }
  return (im.runs = O.slice(0, n));
}
/** shown, in a mask */ const ON = 0xff000000;
/** in own: a shadow is there, and the rest of it: whose */ const DARK = 0x8000, WHO = 0x7fff;

export class SteadyPeople {
  constructor() {
    /** how far the one followed is past a whole art pixel, art pixels: everyone is drawn this much back... */ this.x = 0; this.y = 0;
    /** ...and the picture around them put on screen this much on left, top, right, bottom in fours, CSS pixels: the first
     * n numbers of a list kept from frame to frame (emptied and grown again each time, it was made afresh every frame) */
    this.boxes = new Float64Array(1024); this.n = 0;
    /** those cut up (cut) @type {number[]} */ this.rects = []; this.cells = new Uint8Array(0);
    /** someone is held, and the art pixel they are on */ this.held = false; this.cx = 0; this.cy = 0;
    /** @type {WeakMap<object, { x: number, y: number, no: number }>} how many art pixels each was from the one held, and in which frame */ this.on = new WeakMap();
    this.no = 0; this.a = 1; /** the picture turned about (tx, ty), CSS pixels, by an angle of cosine c and sine s */ this.c = 1; this.s = 0; this.tx = 0; this.ty = 0;
    /** each one's picture (null: none, all their box goes), and by nines: where it is and how large, art pixels, and how it is turned with the picture
     * or leans (its place in art pixels from CSS ones, as a canvas's transform; the first NaN: upright) @type {(PixelImage | null)[]} */ this.pics = []; this.who = new Float64Array(2304);
    /** the picture put down since place(), and where @type {PixelImage | null} */ this.pic = null; this.X = 0; this.Y = 0; this.by = 1; this.T = new Float64Array(6).fill(NaN);
    /** the ovals of their shadows and rings, CSS pixels: middle, half its size, how thick its line is (0: filled) and how many runners were drawn before it, in sixes */ this.ovals = new Float64Array(1536); this.no4 = 0;
    /** the shadows the sun throws, corners of quarters, art pixels, in eights */ this.quads = new Float64Array(8192); this.nq = 0;
    /** the ropes as rectangles, art pixels: left, top, width, height, and how many runners were drawn before it, in fives */ this.ropes = new Float64Array(10240); this.nr = 0;
    /** whose each pixel is (from 1), with DARK where a shadow is, and the parts of the picture put on again: them, the ropes, and what covers them on one side, from beside and
     * from above or below */ this.own = new Uint16Array(0); /** where in it anything is */ this.lots = lotsOf(0, 0);
    /** @type {Record<'them' | 'rope' | 'side' | 'over', { mask: ImageData | null, cv: HTMLCanvasElement | null, any: boolean, lots: Lots | null }>} */
    this.parts = { them: part(), rope: part(), side: part(), over: part() };
    /** the part of the picture someone is in, art pixels: left, top, right, bottom */ this.part = [0, 0, 0, 0];
    /** where the last placed go, CSS pixels @type {[number, number]} */ this.at = [0, 0];
  }
  /** a frame begun: where on it the one followed is, CSS pixels, a art pixels to each (null: nobody held). On a
   * banked track the picture is turned by roll about (tx, ty): everything told of here is before that, as it is drawn
   * @param {{ x: number, y: number } | null | undefined} p @param {number} a @param {{ roll: number, cx: number, cyS: number }} [v] */
  hold(p, a, v) {
    const roll = v?.roll ?? 0; this.c = Math.cos(roll); this.s = Math.sin(roll); this.tx = v?.cx ?? 0; this.ty = v?.cyS ?? 0;
    this.n = this.no4 = this.nr = this.nq = 0; this.no++; this.a = a; this.held = !!p;
    const X = p ? p.x * a : 0, Y = p ? p.y * a : 0;
    this.cx = Math.round(X); this.cy = Math.round(Y); this.x = X - this.cx; this.y = Y - this.cy;
  }
  /** where runner r, at (x, y), is put down, CSS pixels: on a whole art pixel, the one they were on while they are near it
   * @param {object} r @param {number} x @param {number} y */
  place(r, x, y) {
    this.pic = null;
    const { a, at, no } = this, X = x * a - this.x - this.cx, Y = y * a - this.y - this.cy;
    if (!this.held) { at[0] = x; at[1] = y; return at; }
    let o = this.on.get(r);
    if (!o) this.on.set(r, (o = { x: 0, y: 0, no: -9 }));
    const was = o.no >= no - 1;
    if (!was || Math.abs(X - o.x) > STAY) o.x = Math.round(X);
    if (!was || Math.abs(Y - o.y) > STAY) o.y = Math.round(Y);
    o.no = no; at[0] = (this.cx + o.x) / a; at[1] = (this.cy + o.y) / a;
    return at;
  }
  /** the picture of the one just placed, put down at (X, Y), art pixels, by times its size; T: turned, a canvas's transform from CSS pixels to art ones, (X, Y) being before it
   * @param {PixelImage} im @param {number} X @param {number} Y @param {number} by @param {ArrayLike<number> | null} [T] */
  // eslint-disable-next-line max-params -- called for each runner, every frame
  figure(im, X, Y, by, T = null) {
    this.pic = im; this.X = X; this.Y = Y; this.by = by; this.T[0] = NaN;
    if (T) for (let k = 0; k < 6; k++) this.T[k] = T[k];
  }
  /** an oval of their shadow, or a ring w thick, CSS pixels @param {number} x @param {number} y @param {number} rx @param {number} ry @param {number} [w] */
  // eslint-disable-next-line max-params -- the same
  shade(x, y, rx, ry, w = 0) {
    if (!this.x && !this.y) return;
    const n = this.no4; let O = this.ovals;
    if (n + 6 > O.length) { this.ovals = new Float64Array(O.length * 2); this.ovals.set(O); O = this.ovals; }
    O[n] = x; O[n + 1] = y; O[n + 2] = rx; O[n + 3] = ry; O[n + 4] = w; O[n + 5] = this.n / 4; this.no4 = n + 6;
  }
  /** the shadow the sun throws: corners, x and y in art pixels, and the quarters they make, four of them each @param {ArrayLike<number>} P @param {ArrayLike<number>} Q */
  thrown(P, Q) {
    if (!this.x && !this.y) return;
    let S = this.quads;
    if (this.nq + Q.length * 2 > S.length) { this.quads = new Float64Array(S.length * 2); this.quads.set(S); S = this.quads; }
    for (let i = 0; i < Q.length; i++) { S[this.nq++] = P[Q[i] * 2]; S[this.nq++] = P[Q[i] * 2 + 1]; }
  }
  /** a piece of a rope, or a stake, art pixels @param {number} x @param {number} y @param {number} w @param {number} h */
  rect(x, y, w, h) {
    if (!this.x && !this.y) return;
    const n = this.nr; let S = this.ropes;
    if (n + 5 > S.length) { this.ropes = new Float64Array(S.length * 2); this.ropes.set(S); S = this.ropes; }
    S[n] = x; S[n + 1] = y; S[n + 2] = w; S[n + 3] = h; S[n + 4] = this.n / 4; this.nr = n + 5;
  }
  /** a rope straight from one art pixel to another, w thick @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} w */
  line(x0, y0, x1, y1, w) {
    if (!this.x && !this.y) return;
    const W = 4096, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), b = w >> 1; // (W: wider than any picture)
    if (n > W) return; // (right by the lens, nearly all of it outside)
    // (a square at each step, those side by side or one over another as one: a rope by the lens was ten thousand of them)
    let l = Math.round(x0), t = Math.round(y0), r = l, d = t;
    for (let j = 1; j <= n; j++) {
      const x = Math.round(x0 + ((x1 - x0) * j) / n), y = Math.round(y0 + ((y1 - y0) * j) / n);
      if ((y === t && y === d) || (x === l && x === r)) { if (x < l) l = x; else if (x > r) r = x; if (y < t) t = y; else if (y > d) d = y; continue; }
      this.rect(l - b, t - b, r - l + w, d - t + w); l = r = x; t = d = y;
    }
    this.rect(l - b, t - b, r - l + w, d - t + w);
  }
  /** a runner drawn, their feet at (x, y), k CSS pixels to the meter; (tx, ty) how far their shadow goes
   * @param {number} x @param {number} y @param {number} k @param {number} [tx] @param {number} [ty] */
  add(x, y, k, tx = 0, ty = 0) {
    if (!this.x && !this.y) return;
    const w = 0.62 * k, { c, s } = this, i = this.n / 4, o = i * 9;
    if (o + 9 > this.who.length) { const W = this.who; this.who = new Float64Array(W.length * 2); this.who.set(W); }
    const W = this.who;
    this.pics[i] = this.pic; this.pic = null;
    W[o] = this.X; W[o + 1] = this.Y; W[o + 2] = this.by; W.set(this.T, o + 3);
    const l = x - w + Math.min(0, tx), r = x + w + Math.max(0, tx), t = y - 2.15 * k + Math.min(0, ty), b = y + 0.25 * k + Math.max(0, ty);
    if (!s) { this.box(l, t, r, b); return; }
    // (turned with the picture, and the box that holds it)
    const mx = (l + r) / 2 - this.tx, my = (t + b) / 2 - this.ty, hw = ((r - l) * c + (b - t) * Math.abs(s)) / 2, hh = ((b - t) * c + (r - l) * Math.abs(s)) / 2;
    const X = this.tx + mx * c - my * s, Y = this.ty + mx * s + my * c;
    this.box(X - hw, Y - hh, X + hw, Y + hh);
  }
  /** @param {number} l @param {number} t @param {number} r @param {number} b */
  box(l, t, r, b) {
    let B = this.boxes; const n = this.n;
    if (n + 4 > B.length) { this.boxes = new Float64Array(B.length * 2); this.boxes.set(B); B = this.boxes; }
    B[n] = l; B[n + 1] = t; B[n + 2] = r; B[n + 3] = b; this.n = n + 4;
  }
  /** The people put on screen again where they belong: img at (dx, dy), w by h, is there
   * already; A device pixels an art pixel, sub the camera's fraction of one (device pixels), css device pixels a CSS one.
   * One small draw a rectangle, none over another: a clip to all of them cost a graphics card three whole screens more.
   * @param {CanvasRenderingContext2D} out @param {HTMLCanvasElement} img
   * @param {{ dx: number, dy: number, w: number, h: number, A: number, sub: number[], css: number, end?: number, px?: ImageData }} o px: img's pixels, if they are at hand; end: the
   * first art row the page covers (nothing is drawn from there on, and the people's mask would be left black) */
  blit(out, img, { dx, dy, w, h, A, sub, css, end = Infinity, px: pic }) {
    const { c, s } = this, px = Math.round(sub[0] + (this.x * c - this.y * s) * A), py = Math.round(sub[1] + (this.x * s + this.y * c) * A);
    if (this.n && (px !== dx || py !== dy)) {
      const o = { px, py, css, A }, W = Math.round(w / A), H = Math.min(Math.round(h / A), end), n = this.cut(W, H, o), R = this.rects, [l, t, r, b] = this.part;
      if (n) {
        this.people(W, H, o);
        const of = pic?.width === W ? new Uint32Array(pic.data.buffer, pic.data.byteOffset, pic.width * pic.height) : null; // (their colors straight in, no canvas drawn over another)
        this.edges(W, H, Math.sign(px - dx), Math.sign(py - dy), of);
        const { them, rope, side, over } = this.parts, lay = (/** @type {typeof them} */ q, /** @type {number} */ x, /** @type {number} */ y) => {
          if (q.any) out.drawImage(only(q, of ? null : img, this.part, x, y), l, t, r - l, b - t, dx + l * A, dy + t * A, (r - l) * A, (b - t) * A);
        };
        lay(side, Math.sign(px - dx), 0); lay(over, 0, Math.sign(py - dy));
        const P = only(them, of ? null : img, this.part, 0, 0);
        for (let i = 0; i < n; i += 4) {
          const x = R[i], y = R[i + 1], cw = R[i + 2] - x, ch = R[i + 3] - y;
          out.drawImage(P, x, y, cw, ch, px + x * A, py + y * A, cw * A, ch * A);
        }
        lay(rope, 0, 0);
      }
    }
    this.n = this.nr = this.no4 = this.nq = 0;
  }
  /** whose each pixel is and where a shadow is, in own @param {number} W @param {number} H @param {{ px: number, py: number, css: number, A: number }} o */
  people(W, H, { px, py, css, A }) {
    if (this.own.length < W * H) { this.own = new Uint16Array(W * H); this.lots = lotsOf(W, H); }
    else { wipe(this.lots, this.own); if (this.lots.W !== W || this.lots.H < H) this.lots = lotsOf(W, H); }
    const M = this.own, { who, pics, boxes: B, ovals: O, quads: S, a, lots: L, part: [, top, , end] } = this;
    for (let i = 0; i < this.nq; i += 8) quarter(M, L, top, end, S, i);
    for (let i = 0, k = 0, o = 0; i <= this.n; i += 4, o += 9) {
      const v = Math.min(WHO, i / 4 + 1);
      for (; k < this.no4 && O[k + 5] <= i / 4; k += 6) this.oval(O[k + 4] ? v : 0, W, k);
      if (i === this.n) break;
      const im = pics[i / 4], X = who[o], Y = who[o + 1], by = who[o + 2];
      if (!im) { // (drawn some other way: all their box)
        const x0 = Math.max(0, Math.floor((B[i] * css - px) / A)), x1 = Math.min(W, Math.ceil((B[i + 2] * css - px) / A));
        for (let y = Math.max(top, Math.floor((B[i + 1] * css - py) / A)), y1 = Math.min(end, Math.ceil((B[i + 3] * css - py) / A)); y < y1; y++) { mark(L, y, x0, x1); for (let x = x0; x < x1; x++) M[y * W + x] = v; }
        continue;
      }
      if (!Number.isNaN(who[o + 3])) { turned(M, v, L, top, end, im, who, o, a); continue; }
      const Z = outline(im);
      if (by === 1 && Number.isInteger(X) && Number.isInteger(Y)) { // (nearly everyone)
        for (let z = 0; z < Z.length; z += 3) {
          const y = Y + Z[z];
          if (y < top || y >= end) continue;
          const x0 = Math.max(0, X + Z[z + 1]), x1 = Math.min(W, X + Z[z + 2]);
          mark(L, y, x0, x1);
          for (let q = y * W + x0, e = y * W + x1; q < e; q++) M[q] = v; // (short: a fill took longer)
        }
        continue;
      }
      // (a pixel is what its middle shows)
      for (let z = 0; z < Z.length; z += 3) {
        const x0 = Math.max(0, Math.ceil(X + Z[z + 1] * by - 0.5)), x1 = Math.min(W, Math.ceil(X + Z[z + 2] * by - 0.5));
        for (let y = Math.max(top, Math.ceil(Y + Z[z] * by - 0.5)), y1 = Math.min(end, Math.ceil(Y + (Z[z] + 1) * by - 0.5)); y < y1; y++) { mark(L, y, x0, x1); for (let x = x0; x < x1; x++) M[y * W + x] = v; }
      }
    }
  }
  /** an oval, or a ring, as it is drawn: turned with the picture @param {number} v whose ring (0: a shadow) @param {number} W @param {number} k which */
  oval(v, W, k) {
    const M = this.own, O = this.ovals, { c, s, a, tx, ty, part: [, top, , end] } = this, w = O[k + 4] / 2, rx = O[k + 2] + w, ry = O[k + 3] + w, nx = O[k + 2] - w, ny = O[k + 3] - w;
    const mx = O[k] - tx, my = O[k + 1] - ty, X = tx + mx * c - my * s, Y = ty + mx * s + my * c, hw = Math.hypot(rx * c, ry * s), hh = Math.hypot(rx * s, ry * c);
    const x0 = Math.max(0, Math.floor((X - hw) * a)), x1 = Math.min(W, Math.ceil((X + hw) * a));
    for (let y = Math.max(top, Math.floor((Y - hh) * a)), y1 = Math.min(end, Math.ceil((Y + hh) * a)); y < y1; y++) { mark(this.lots, y, x0, x1); for (let x = x0; x < x1; x++) {
      const p = (x + 0.5) / a - X, q = (y + 0.5) / a - Y, e = p * c + q * s, f = q * c - p * s;
      if ((e / rx) ** 2 + (f / ry) ** 2 <= 1 && !(w && nx > 0 && ny > 0 && (e / nx) ** 2 + (f / ny) ** 2 < 1)) M[y * W + x] = v || M[y * W + x] | DARK;
    } }
  }
  /** What goes where, ex and ey being which way (-1 to 1): them, and the edge of their shadow, so its inside, and what lies in it, stays; on
   * the side they come from what is next to them, over what the picture beneath still shows of them there; and the ropes no one is in front of.
   * @param {number} W @param {number} H @param {number} ex @param {number} ey @param {Uint32Array | null} C the picture's
   * colors, where they are at hand: what is next to them then goes in side whole, else in side and over, those pixels only marked */
  // eslint-disable-next-line max-params -- once a frame
  edges(W, H, ex, ey, C) {
    const M = this.own, Z = this.part, [l, t, r, b] = Z, { them, side, over, rope } = this.parts, S = this.ropes;
    const { lots } = this, lit = lots.on, T = clean(them, W, H, lots), X = clean(side, W, H, lots), Y = C ? X : clean(over, W, H, lots), dy = ey * W;
    for (let y = t; y < b; y++) {
      const up = ey && y - ey >= 0 && y - ey < H, on = ey && y + ey < b && y + ey >= t;
      for (let i = y * lots.w + (l >> LOT), j = (l >> LOT) << LOT; j < r; i++, j += 1 << LOT) for (let x = lit[i] ? Math.max(l, j) : r, n = Math.min(r, j + (1 << LOT)), q = y * W + x; x < n; x++, q++) {
        const m = M[q];
        if (!m) continue;
        const back = ex && x - ex >= 0 && x - ex < W, fore = ex && x + ex >= 0 && x + ex < W;
        if (m & WHO) {
          T[q] = C ? C[q] : ON;
          if (back && !(M[q - ex] & WHO)) X[q] = C ? C[q - ex] : ON; else if (up && !(M[q - dy] & WHO)) Y[q] = C ? C[q - dy] : ON;
        } else if (back && !M[q - ex]) { T[q] = C ? C[q] : ON; X[q] = C ? C[q - ex] : ON; }
        else if (up && !M[q - dy]) { T[q] = C ? C[q] : ON; Y[q] = C ? C[q - dy] : ON; }
        else if ((fore && !M[q + ex]) || (on && !M[q + dy])) T[q] = C ? C[q] : ON;
      }
    }
    them.any = true; side.any = !!ex || !!C; over.any = !!ey && !C; rope.any = this.nr > 0;
    if (!this.nr) return;
    const P = clean(rope, W, H, null), O = /** @type {Lots} */ (rope.lots);
    for (let i = 0; i < this.nr; i += 5) {
      const x0 = Math.max(l, S[i]), x1 = Math.min(r, S[i] + S[i + 2]), y0 = Math.max(t, S[i + 1]), y1 = Math.min(b, S[i + 1] + S[i + 3]), most = S[i + 4];
      // (nor where someone in front of it comes over it, from the pixel before)
      for (let y = y0; y < y1; y++) { mark(O, y, x0, x1); for (let k = y * W + x0, e = y * W + x1; k < e; k++) if ((M[k] & WHO) <= most && !(ex && (M[k - ex] & WHO) > most) && !(ey && (M[k - dy] & WHO) > most)) { P[k] = C ? C[k] : ON; T[k] = 0; } }
    }
  }
  /** the boxes grown out to cells of CELL art pixels, and those cut into rectangles that don't overlap: runs along each row,
   * a run the same as one in the row above added to it. In this.rects, art pixels of the picture (W by H, its corner at
   * device pixel (px, py)): left, top, right, bottom in fours, and all they are in in this.part. How many numbers
   * @param {number} W @param {number} H @param {{ px: number, py: number, css: number, A: number }} o */
  cut(W, H, { px, py, css, A }) {
    const B = this.boxes, cw = Math.ceil(W / CELL), ch = Math.ceil(H / CELL), R = this.rects, C = CELL * A;
    if (this.cells.length < cw * ch) this.cells = new Uint8Array(cw * ch); else this.cells.fill(0, 0, cw * ch);
    const M = this.cells;
    const P = this.part;
    let top = ch, end = 0;
    P[0] = W; P[1] = H; P[2] = P[3] = 0;
    for (let i = 0; i < this.n; i += 4) {
      const x0 = Math.max(0, Math.floor((B[i] * css - px) / C)), x1 = Math.min(cw, Math.ceil((B[i + 2] * css - px) / C));
      const y0 = Math.max(0, Math.floor((B[i + 1] * css - py) / C)), y1 = Math.min(ch, Math.ceil((B[i + 3] * css - py) / C));
      if (x1 <= x0 || y1 <= y0) continue;
      for (let y = y0; y < y1; y++) M.fill(1, y * cw + x0, y * cw + x1);
      P[0] = Math.min(P[0], x0 * CELL); P[1] = Math.min(P[1], y0 * CELL); P[2] = Math.max(P[2], Math.min(W, x1 * CELL)); P[3] = Math.max(P[3], Math.min(H, y1 * CELL));
      top = Math.min(top, y0); end = Math.max(end, y1);
    }
    let n = 0, open = 0; // (open: the first rectangle that may reach the row above's foot)
    for (let y = top; y < end; y++) {
      const from = n;
      for (let x = 0; x < cw; x++) {
        const x0 = x;
        if (!M[y * cw + x]) continue;
        while (x < cw && M[y * cw + x]) x++;
        const l = x0 * CELL, r = Math.min(W, x * CELL), t = y * CELL, b = Math.min(H, t + CELL);
        let k = open;
        while (k < from && !(R[k + 3] === t && R[k] === l && R[k + 2] === r)) k += 4;
        if (k < from) R[k + 3] = b; else { R[n] = l; R[n + 1] = t; R[n + 2] = r; R[n + 3] = b; n += 4; }
      }
      while (open < n && R[open + 3] <= y * CELL) open += 4;
    }
    return n;
  }
}

/** a part of the picture put on again: which pixels, those on a canvas of its own (made when first wanted), and whether there are any @returns {{ mask: ImageData | null, cv: HTMLCanvasElement | null, any: boolean, lots: Lots | null }} */
function part() { return { mask: null, cv: null, any: false, lots: null }; }
/** @param {number} W @param {number} H @returns {Lots} */
function lotsOf(W, H) { const w = (W >> LOT) + 1; return { W, H, w, on: new Uint8Array(w * H) }; }
/** something put in row y from x0 to x1 (not in it) @param {Lots} L @param {number} y @param {number} x0 @param {number} x1 */
function mark(L, y, x0, x1) { for (let i = y * L.w + (x0 >> LOT), e = y * L.w + ((x1 - 1) >> LOT); i <= e; i++) L.on[i] = 1; }
/** what was put in A cleared again @param {Lots} L @param {Uint32Array | Uint16Array} A */
function wipe(L, A) {
  const { W, w, on } = L;
  for (let i = on.indexOf(1); i >= 0; i = on.indexOf(1, i)) {
    // (as many in a row at once as there are)
    const y = Math.floor(i / w), end = (y + 1) * w, from = i;
    while (i < end && on[i]) on[i++] = 0;
    const a = y * W + ((from - y * w) << LOT), b = Math.min(y * W + ((i - y * w) << LOT), (y + 1) * W);
    A.fill(0, a, b);
  }
}
/** its pixels, W by H, none of them in it @param {ReturnType<typeof part>} q @param {number} W @param {number} H @param {Lots | null} L where they will be put (null: marked as they are) @returns {Uint32Array} */
function clean(q, W, H, L) {
  if (q.mask?.width !== W || q.mask.height !== H || !q.lots) { q.mask = new ImageData(W, H); q.lots = lotsOf(W, H); }
  const M = new Uint32Array(q.mask.data.buffer);
  wipe(q.lots, M);
  if (L) q.lots.on.set(L.on.subarray(0, q.lots.on.length));
  return M;
}
/** img where the part's pixels are, moved (x, y) art pixels, on its canvas @param {ReturnType<typeof part>} q @param {HTMLCanvasElement | null} img (null: its colors are in it already) @param {number[]} at the
 * part of the picture they are in @param {number} dx @param {number} dy @returns {HTMLCanvasElement} */
function only(q, img, [l, t, r, b], dx, dy) {
  const c = (q.cv ??= document.createElement('canvas')), mask = /** @type {ImageData} */ (q.mask), { width: w, height: h } = mask, f = (img?.width ?? w) / w; // (f: finer people, pixelFine.js)
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  x.putImageData(mask, 0, 0, l, t, r - l, b - t);
  if (!img) return c;
  // (none from past its edge: its pixels would be half see-through there)
  const x0 = Math.max(l, dx), y0 = Math.max(t, dy), x1 = Math.min(r, w + dx), y1 = Math.min(b, h + dy);
  x.globalCompositeOperation = 'source-atop'; x.imageSmoothingEnabled = false;
  x.drawImage(img, (x0 - dx) * f, (y0 - dy) * f, (x1 - x0) * f, (y1 - y0) * f, x0, y0, x1 - x0, y1 - y0);
  return c;
}
/** four corners of S from i, a shadow where a pixel's middle is in them (its first corner sees all of it) @param {Uint16Array} M @param {Lots} L @param {number} top @param {number} end
 * @param {Float64Array} S @param {number} i */
// eslint-disable-next-line max-params -- a hundred runners' a frame
function quarter(M, L, top, end, S, i) {
  const { W } = L;
  const y0 = Math.max(top, Math.ceil(Math.min(S[i + 1], S[i + 3], S[i + 5], S[i + 7]) - 0.5)), y1 = Math.min(end - 1, Math.floor(Math.max(S[i + 1], S[i + 3], S[i + 5], S[i + 7]) - 0.5));
  for (let y = y0; y <= y1; y++) {
    const v = y + 0.5; let l = Infinity, r = -Infinity;
    for (let k = 0, j = 6; k < 8; j = k, k += 2) {
      const a = S[i + j + 1], b = S[i + k + 1];
      if ((a <= v) === (b <= v)) continue;
      const x = S[i + j] + ((v - a) / (b - a)) * (S[i + k] - S[i + j]);
      if (x < l) l = x;
      if (x > r) r = x;
    }
    const x0 = Math.max(0, Math.ceil(l - 0.5)), x1 = Math.min(W - 1, Math.floor(r - 0.5));
    mark(L, y, x0, x1 + 1);
    for (let q = y * W + x0, e = y * W + x1; q <= e; q++) M[q] |= DARK;
  }
}
/** where each row of a picture begins among its runs (turned) */ let ROW = new Int32Array(256);
/** a picture turned, as it is drawn: each pixel is the one its middle falls on @param {Uint16Array} M @param {number} v @param {Lots} L @param {number} top @param {number} end
 * @param {PixelImage} im @param {Float64Array} P @param {number} o where in P: its place, size and turn (who) @param {number} a art pixels to a CSS one */
// eslint-disable-next-line max-params -- the same
function turned(M, v, L, top, end, im, P, o, a) {
  const { W } = L;
  const X = P[o], Y = P[o + 1], n = P[o + 2] / a, A = P[o + 3], B = P[o + 4], C = P[o + 5], D = P[o + 6], E = P[o + 7] + (A * X + C * Y) / a, F = P[o + 8] + (B * X + D * Y) / a;
  const { px, stride, cx, cy, bx0, bx1, by0, by1 } = im, det = (A * D - B * C) * n;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [i, j] of [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]]) {
    const x = E + (A * i + C * j) * n, y = F + (B * i + D * j) * n;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (!det) return;
  const l = Math.max(0, Math.floor(x0)), f = Math.min(W, Math.ceil(x1)), di = D / det, dj = -B / det, wi = 1 / di, wj = 1 / dj, FINE = 1e-6;
  if (!(di > 0) || Math.abs(dj) > 0.5) { // (never so far over, or the other way about: each pixel by itself)
    for (let y = Math.max(top, Math.floor(y0)), e = Math.min(end, Math.ceil(y1)); y < e; y++) { mark(L, y, l, f); for (let x = l; x < f; x++) {
      const p = x + 0.5 - E, q = y + 0.5 - F, i = Math.floor((p * D - q * C) / det), j = Math.floor((q * A - p * B) / det);
      if (i >= bx0 && i < bx1 && j >= by0 && j < by1 && px[(j - cy) * stride - cx + i] >>> 24) M[y * W + x] = v;
    } }
    return;
  }
  // (a little over: a row of the screen follows a row of the picture for a while, and goes from run to run of its pixels)
  const Z = outline(im), rows = by1 - by0;
  if (ROW.length <= rows) ROW = new Int32Array(rows * 2);
  for (let r = 0, z = 0; r <= rows; r++) { while (z < Z.length && Z[z] < by0 + r) z += 3; ROW[r] = z; }
  for (let y = Math.max(top, Math.floor(y0)), e = Math.min(end, Math.ceil(y1)); y < e; y++) {
    const q = y + 0.5 - F, qA = q * A, qC = q * C, i0 = ((0.5 - E) * D - qC) / det, j0 = (qA - (0.5 - E) * B) / det;
    let j = Math.floor((qA - (l + 0.5 - E) * B) / det);
    for (let x = l; x < f;) {
      // (the first pixel of the next row of it; one right between two is worked out in full)
      let t = f;
      if (dj) {
        const at = ((dj > 0 ? j + 1 : j) - j0) * wj;
        if (at < f + 1) {
          t = Math.ceil(at);
          if (t - at < FINE || t - at > 1 - FINE) { t = Math.max(x + 1, t - 1); while (t < f && Math.floor((qA - (t + 0.5 - E) * B) / det) === j) t++; }
          t = Math.min(f, Math.max(x + 1, t));
        }
      }
      if (j >= by0 && j < by1) for (let z = ROW[j - by0], n = ROW[j - by0 + 1], lo = i0 + x * di - 1, hi = i0 + t * di + 1; z < n; z += 3) {
        const m = Z[z + 1], o1 = Z[z + 2];
        if (o1 < lo) continue;
        if (m > hi) break;
        // (where the run begins and ends, by the pixels' middles)
        let a0 = x, a1 = t;
        if (m > lo) {
          const at = (m - i0) * wi; a0 = Math.ceil(at);
          if (a0 - at < FINE || a0 - at > 1 - FINE) { a0--; while (Math.floor(((a0 + 0.5 - E) * D - qC) / det) < m) a0++; }
          if (a0 < x) a0 = x;
        }
        if (o1 < hi) {
          const at = (o1 - i0) * wi; a1 = Math.ceil(at);
          if (a1 - at < FINE || a1 - at > 1 - FINE) { a1--; while (Math.floor(((a1 + 0.5 - E) * D - qC) / det) < o1) a1++; }
          if (a1 > t) a1 = t;
        }
        if (a0 >= a1) continue;
        mark(L, y, a0, a1);
        for (let k = y * W + a0, g = y * W + a1; k < g; k++) M[k] = v;
      }
      if (t < f) j = dj > 0 ? j + 1 : j - 1;
      x = t;
    }
  }
}
