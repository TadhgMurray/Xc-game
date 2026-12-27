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
// That part is a box around each. A piece of rope in the box went with it, and jumped up and down against the rest: so of someone
// with a rope in their box it is only them, their shadow and an art pixel around them (outline), and the rope there is put on again
// last, where it belongs, but where someone is in front of it.

/** smaller than this on screen (CSS pixels to the meter), a runner is left to the picture's own shift */
export const STEADY_K = 20;
/** how far past a whole art pixel a runner goes before the next is theirs: at a half, one just between two went to and fro */
const STAY = 0.7;
/** the grid the parts of the picture are cut on, art pixels */
const CELL = 4;

/** @typedef {import('./pixelImage.js').PixelImage} PixelImage */
/** @type {WeakMap<PixelImage, [Int16Array, Int16Array]>} */ const OUTLINES = new WeakMap();
/** a picture's outline, and the same with an art pixel around it (the picture beneath has them up to an art pixel over): row, first
 * column and last (not in it), in threes. @param {PixelImage} im @returns {[Int16Array, Int16Array]} */
export function outline(im) {
  let o = OUTLINES.get(im);
  if (o) return o;
  const { px, stride, cx, cy, bx0, bx1, by0, by1 } = im, w = bx1 - bx0 + 2;
  /** @type {number[]} */ const out = [];
  if (bx1 <= bx0) { OUTLINES.set(im, (o = [new Int16Array(0), new Int16Array(0)])); return o; }
  // (each row three times over, a pixel to each side, into the rows around: Q, its first column bx0 - 1 and first row by0 - 1)
  const Q = new Uint8Array(w * (by1 - by0 + 2));
  for (let y = by0; y < by1; y++) {
    const p = (y - cy) * stride - cx, q = (y - by0 + 1) * w + 1 - bx0;
    for (let x = bx0; x < bx1; x++) {
      if (!(px[p + x] >>> 24)) continue;
      const from = x;
      while (x < bx1 && px[p + x] >>> 24) x++;
      out.push(y, from, x);
      for (let k = -w; k <= w; k += w) for (let e = q + k + x, i = q + k + from - 1; i <= e; i++) Q[i] = 1;
    }
  }
  const own = Int16Array.from(out);
  out.length = 0;
  for (let i = 0, y = by0 - 1; y <= by1; y++) for (let x = 0; x < w; x++, i++) {
    if (!Q[i]) continue;
    const from = x;
    while (x < w && Q[i]) { x++; i++; }
    out.push(y, bx0 - 1 + from, bx0 - 1 + x);
    x--; i--;
  }
  OUTLINES.set(im, (o = [own, Int16Array.from(out)]));
  return o;
}
/** someone's (their number is added), or by them */ const ON = 0xff000000;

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
    /** each one's picture (null: none, all their box goes), and by eights: where it is and how large, art pixels, and how far their shadow
     * goes from which feet, CSS pixels @type {(PixelImage | null)[]} */ this.pics = []; this.who = new Float64Array(2048);
    /** the picture put down since place(), and where @type {PixelImage | null} */ this.pic = null; this.X = 0; this.Y = 0; this.by = 1;
    /** the ovals of their shadows, art pixels: middle and half its size, in fours */ this.ovals = new Float64Array(1024); this.no4 = 0;
    /** the ropes as rectangles, art pixels: left, top, width, height, and how many runners were drawn before it, in fives */ this.ropes = new Float64Array(10240); this.nr = 0;
    /** @type {ImageData | null} */ this.mask = null;
    /** @type {ImageData | null} */ this.ropeMask = null;
    /** the part of the picture with a rope by someone in it, art pixels: left, top, right, bottom */ this.part = [0, 0, 0, 0];
    /** each one's kind (cut) @type {number[]} */ this.kinds = [];
    /** on a track: lines run by everyone, so all of them are held alone, as by a rope */ this.lines = false;
    /** the cells with a rope in */ this.roped = new Uint8Array(0); /** whether each has a rope in their box */ this.by1 = new Uint8Array(256);
    /** the people alone, and the ropes @type {HTMLCanvasElement | null} */ this.cv = null; /** @type {HTMLCanvasElement | null} */ this.ropeCv = null;
    /** where the last placed go, CSS pixels @type {[number, number]} */ this.at = [0, 0];
  }
  /** a frame begun: where on it the one followed is, CSS pixels, a art pixels to each (null: nobody held). On a
   * banked track the picture is turned by roll about (tx, ty): everything told of here is before that, as it is drawn
   * @param {{ x: number, y: number } | null | undefined} p @param {number} a @param {{ roll: number, cx: number, cyS: number }} [v] */
  hold(p, a, v) {
    const roll = v?.roll ?? 0; this.c = Math.cos(roll); this.s = Math.sin(roll); this.tx = v?.cx ?? 0; this.ty = v?.cyS ?? 0;
    this.n = this.no4 = this.nr = 0; this.no++; this.a = a; this.held = !!p;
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
  /** the picture of the one just placed, put down at (X, Y), art pixels, by times its size @param {PixelImage} im @param {number} X @param {number} Y @param {number} by */
  figure(im, X, Y, by) { this.pic = im; this.X = X; this.Y = Y; this.by = by; }
  /** an oval of their shadow, CSS pixels @param {number} x @param {number} y @param {number} rx @param {number} ry */
  shade(x, y, rx, ry) {
    if (!this.x && !this.y) return;
    const n = this.no4, { a } = this; let O = this.ovals;
    if (n + 4 > O.length) { this.ovals = new Float64Array(O.length * 2); this.ovals.set(O); O = this.ovals; }
    O[n] = x * a; O[n + 1] = y * a; O[n + 2] = rx * a + 1; O[n + 3] = ry * a + 1; this.no4 = n + 4;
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
    for (let j = 0; j <= n; j++) this.rect(Math.round(x0 + ((x1 - x0) * j) / n) - b, Math.round(y0 + ((y1 - y0) * j) / n) - b, w, w);
  }
  /** a runner drawn, their feet at (x, y), k CSS pixels to the meter; (tx, ty) how far their shadow goes
   * @param {number} x @param {number} y @param {number} k @param {number} [tx] @param {number} [ty] */
  add(x, y, k, tx = 0, ty = 0) {
    if (!this.x && !this.y) return;
    const w = 0.62 * k, { c, s, a } = this, i = this.n / 4, o = i * 8;
    if (o + 8 > this.who.length) { const W = this.who; this.who = new Float64Array(W.length * 2); this.who.set(W); }
    const W = this.who;
    this.pics[i] = s ? null : this.pic; // (turned with the picture: all their box)
    W[o] = this.X; W[o + 1] = this.Y; W[o + 2] = this.by; W[o + 3] = x * a; W[o + 4] = y * a; W[o + 5] = 0.3 * k * a; W[o + 6] = tx * a; W[o + 7] = ty * a;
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
   * @param {{ dx: number, dy: number, w: number, h: number, A: number, sub: number[], css: number, end?: number }} o end: the
   * first art row the page covers (nothing is drawn from there on, and the people's mask would be left black) */
  blit(out, img, { dx, dy, w, h, A, sub, css, end = Infinity }) {
    const { c, s } = this, px = Math.round(sub[0] + (this.x * c - this.y * s) * A), py = Math.round(sub[1] + (this.x * s + this.y * c) * A);
    if (this.n && (px !== dx || py !== dy)) {
      const o = { px, py, css, A }, W = Math.round(w / A), H = Math.min(Math.round(h / A), end), n = this.cut(W, H, o), R = this.rects, P = this.part;
      const them = P[2] ? this.people(img, W, H, o) : img;
      for (let i = 0; i < n; i += 4) {
        const x = R[i], y = R[i + 1], cw = R[i + 2] - x, ch = R[i + 3] - y;
        out.drawImage(this.kinds[i / 4] > 1 ? them : img, x, y, cw, ch, px + x * A, py + y * A, cw * A, ch * A);
      }
      if (P[2] && this.nr) {
        const [l, t, r, b] = P;
        this.ropeCv = only(this.ropeCv, /** @type {ImageData} */ (this.ropeMask), img, P);
        out.drawImage(this.ropeCv, l, t, r - l, b - t, dx + l * A, dy + t * A, (r - l) * A, (b - t) * A);
      }
    }
    this.n = this.nr = this.no4 = 0;
  }
  /** the finished picture where those with a rope by them are, and nothing else
   * @param {HTMLCanvasElement} img @param {number} W @param {number} H @param {{ px: number, py: number, css: number, A: number }} o @returns {HTMLCanvasElement} */
  people(img, W, H, { px, py, css, A }) {
    if (this.mask?.width !== W || this.mask.height !== H) this.mask = new ImageData(W, H);
    const D = this.mask, M = new Uint32Array(D.data.buffer), { who, pics, ovals: O, boxes: B, by1: near, part: [, top, , end] } = this;
    M.fill(0, top * W, end * W);
    let v = ON;
    const row = (/** @type {number} */ y, /** @type {number} */ x0, /** @type {number} */ x1) => {
      if (y >= top && y < end) for (let i = y * W + Math.max(0, x0), e = y * W + Math.min(W, x1); i < e; i++) M[i] = v; // (short: a fill took longer)
    };
    /** someone's picture's outline @param {Int16Array} S @param {number} X @param {number} Y @param {number} by */
    const rows = (S, X, Y, by) => {
      if (by === 1 && Number.isInteger(X) && Number.isInteger(Y)) { // (nearly everyone)
        for (let k = 0; k < S.length; k += 3) {
          const y = Y + S[k];
          if (y < top || y >= end) continue;
          for (let i = y * W + Math.max(0, X + S[k + 1]), e = y * W + Math.min(W, X + S[k + 2]); i < e; i++) M[i] = v;
        }
        return;
      }
      for (let k = 0; k < S.length; k += 3) {
        for (let y = Math.floor(Y + S[k] * by), y1 = Math.ceil(Y + (S[k] + 1) * by); y < y1; y++) row(y, Math.floor(X + S[k + 1] * by), Math.ceil(X + S[k + 2] * by));
      }
    };
    for (let i = 0; i < this.no4; i += 4) {
      for (let y = Math.floor(O[i + 1] - O[i + 3]); y <= O[i + 1] + O[i + 3]; y++) {
        const u = (y - O[i + 1]) / O[i + 3], r = O[i + 2] * Math.sqrt(Math.max(0, 1 - u * u));
        row(y, Math.floor(O[i] - r), Math.ceil(O[i] + r));
      }
    }
    for (let i = 0, o = 0; i < this.n; i += 4, o += 8) {
      const im = pics[i / 4];
      if (!near[i / 4]) continue;
      if (!im) {
        const x0 = Math.floor((B[i] * css - px) / A), x1 = Math.ceil((B[i + 2] * css - px) / A);
        for (let y = Math.floor((B[i + 1] * css - py) / A), y1 = Math.ceil((B[i + 3] * css - py) / A); y < y1; y++) row(y, x0, x1);
        continue;
      }
      rows(outline(im)[1], who[o], who[o + 1], who[o + 2]);
      // (the shadow the sun throws, from the feet to the head's end)
      const tx = who[o + 6], ty = who[o + 7], hw = who[o + 5], n = Math.ceil(Math.abs(ty));
      if (tx || ty) for (let j = 0; j <= n; j++) {
        const t = n ? j / n : 0, x = who[o + 3] + tx * t, most = hw + (n ? Math.abs(tx) / n : Math.abs(tx));
        row(Math.round(who[o + 4] + ty * t), Math.floor(x - most), Math.ceil(x + most));
      }
    }
    // (themselves, over what is only by them: the nearest of them where there are several)
    for (let i = 0, o = 0; i < this.n; i += 4, o += 8) {
      const im = pics[i / 4];
      v = ON + i / 4 + 1;
      if (im && near[i / 4]) rows(outline(im)[0], who[o], who[o + 1], who[o + 2]);
    }
    if (this.nr) this.apart(M, W, H);
    return (this.cv = only(this.cv, D, img, this.part));
  }
  /** the ropes taken from the people's part M, W by H, where nobody is in front of them, and into a part of their own
   * @param {Uint32Array} M @param {number} W @param {number} H */
  apart(M, W, H) {
    const S = this.ropes, [l, t, r, b] = this.part;
    if (this.ropeMask?.width !== W || this.ropeMask.height !== H) this.ropeMask = new ImageData(W, H);
    const P = new Uint32Array(this.ropeMask.data.buffer);
    P.fill(0, t * W, b * W);
    for (let i = 0; i < this.nr; i += 5) {
      const x0 = Math.max(l, S[i]), x1 = Math.min(r, S[i] + S[i + 2]), y0 = Math.max(t, S[i + 1]), y1 = Math.min(b, S[i + 1] + S[i + 3]), most = ON + S[i + 4];
      for (let y = y0; y < y1; y++) for (let k = y * W + x0, e = y * W + x1; k < e; k++) if (M[k] <= most) P[k] = ON;
    }
    for (let y = t; y < b; y++) for (let k = y * W + l, e = y * W + r; k < e; k++) if (P[k]) M[k] = 0;
  }
  /** the cells the ropes are in, cw by ch @param {number} cw @param {number} ch */
  ropeCells(cw, ch) {
    if (this.roped.length < cw * ch) this.roped = new Uint8Array(cw * ch); else this.roped.fill(0, 0, cw * ch);
    const S = this.ropes, Q = this.roped;
    for (let i = 0; i < this.nr; i += 5) {
      const x0 = Math.max(0, Math.floor(S[i] / CELL)), x1 = Math.min(cw - 1, Math.floor((S[i] + S[i + 2] - 1) / CELL));
      const y0 = Math.max(0, Math.floor(S[i + 1] / CELL)), y1 = Math.min(ch - 1, Math.floor((S[i + 1] + S[i + 3] - 1) / CELL));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) Q[y * cw + x] = 1;
    }
    return Q;
  }
  /** the boxes grown out to cells of CELL art pixels, and those cut into rectangles that don't overlap: runs along each row,
   * a run the same as one in the row above added to it. In this.rects, art pixels of the picture (W by H, its corner at
   * device pixel (px, py)): left, top, right, bottom in fours, and in this.kinds 2 for one with only people with a rope by them in it. How many numbers
   * @param {number} W @param {number} H @param {{ px: number, py: number, css: number, A: number }} o */
  cut(W, H, { px, py, css, A }) {
    const B = this.boxes, cw = Math.ceil(W / CELL), ch = Math.ceil(H / CELL), R = this.rects, K = this.kinds, C = CELL * A;
    if (this.cells.length < cw * ch) this.cells = new Uint8Array(cw * ch); else this.cells.fill(0, 0, cw * ch);
    const M = this.cells;
    const Q = this.nr ? this.ropeCells(cw, ch) : null, near = this.by1.length < this.n / 4 ? (this.by1 = new Uint8Array(this.n / 2)) : this.by1, P = this.part;
    let top = ch, end = 0;
    P[0] = W; P[1] = H; P[2] = P[3] = 0;
    for (let i = 0; i < this.n; i += 4) {
      const x0 = Math.max(0, Math.floor((B[i] * css - px) / C)), x1 = Math.min(cw, Math.ceil((B[i + 2] * css - px) / C));
      const y0 = Math.max(0, Math.floor((B[i + 1] * css - py) / C)), y1 = Math.min(ch, Math.ceil((B[i + 3] * css - py) / C));
      let by = this.lines ? 1 : 0;
      if (Q) for (let y = y0; y < y1 && !by; y++) for (let x = x0; x < x1 && !by; x++) by = Q[y * cw + x];
      near[i / 4] = by;
      if (x1 <= x0 || y1 <= y0) continue;
      if (by) {
        for (let y = y0; y < y1; y++) for (let k = y * cw + x0, e = y * cw + x1; k < e; k++) M[k] ||= 2;
        P[0] = Math.min(P[0], x0 * CELL); P[1] = Math.min(P[1], y0 * CELL); P[2] = Math.max(P[2], Math.min(W, x1 * CELL)); P[3] = Math.max(P[3], Math.min(H, y1 * CELL));
      } else for (let y = y0; y < y1; y++) M.fill(1, y * cw + x0, y * cw + x1);
      top = Math.min(top, y0); end = Math.max(end, y1);
    }
    let n = 0, open = 0; // (open: the first rectangle that may reach the row above's foot)
    for (let y = top; y < end; y++) {
      const from = n;
      for (let x = 0; x < cw; x++) {
        const kind = M[y * cw + x], x0 = x;
        if (!kind) continue;
        while (x < cw && M[y * cw + x] === kind) x++;
        const l = x0 * CELL, r = Math.min(W, x * CELL), t = y * CELL, b = Math.min(H, t + CELL);
        let k = open;
        while (k < from && !(R[k + 3] === t && R[k] === l && R[k + 2] === r && K[k / 4] === kind)) k += 4;
        if (k < from) R[k + 3] = b; else { R[n] = l; R[n + 1] = t; R[n + 2] = r; R[n + 3] = b; K[n / 4] = kind; n += 4; }
        x--; // (one of the other kind may begin right here)
      }
      while (open < n && R[open + 3] <= y * CELL) open += 4;
    }
    return n;
  }
}

/** img where mask is, on cv (made if it isn't there), the part l, t, r, b of it @param {HTMLCanvasElement | null} cv @param {ImageData} mask
 * @param {HTMLCanvasElement} img @param {number[]} part @returns {HTMLCanvasElement} */
function only(cv, mask, img, [l, t, r, b]) {
  const c = cv ?? document.createElement('canvas'), { width: w, height: h } = mask, f = img.width / w; // (f: finer people, pixelFine.js)
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  x.putImageData(mask, 0, 0, l, t, r - l, b - t);
  x.globalCompositeOperation = 'source-atop'; x.drawImage(img, l * f, t * f, (r - l) * f, (b - t) * f, l, t, r - l, b - t);
  return c;
}
