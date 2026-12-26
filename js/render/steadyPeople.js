// Runners held still on the screen. The pixel style turns its cameras in whole art pixels (3 screen pixels on a laptop)
// and puts the finished picture on screen the rest of the way over (Scene.blit), so the land glides. A runner, though, is
// put down on whole art pixels too, and each went to the nearest one on its own: the one you follow, who should stand
// still on the screen, was carried off by the picture's shift a screen pixel at a time and then sprang three back, many
// times a second, at any frame rate, and all those near them too.
//
// So everyone is put down where the one followed lands on a whole art pixel, and the part of the picture they are in goes
// on screen by the shift that puts that runner where they really are. The one followed is then never more than half a
// screen pixel out, and the rest move over an art pixel only as they gain or lose ground on them.

/** smaller than this on screen (CSS pixels to the meter), a runner is left to the picture's own shift */
export const STEADY_K = 20;
/** how far past a whole art pixel a runner goes before the next is theirs: at a half, one just between two went to and fro */
const STAY = 0.7;
/** the grid the parts of the picture are cut on, art pixels */
const CELL = 4;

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
    /** where the last placed go, CSS pixels @type {[number, number]} */ this.at = [0, 0];
  }
  /** a frame begun: where on it the one followed is, CSS pixels, a art pixels to each (null: nobody held). On a
   * banked track the picture is turned by roll about (tx, ty): everything told of here is before that, as it is drawn
   * @param {{ x: number, y: number } | null | undefined} p @param {number} a @param {{ roll: number, cx: number, cyS: number }} [v] */
  hold(p, a, v) {
    const roll = v?.roll ?? 0; this.c = Math.cos(roll); this.s = Math.sin(roll); this.tx = v?.cx ?? 0; this.ty = v?.cyS ?? 0;
    this.n = 0; this.no++; this.a = a; this.held = !!p;
    const X = p ? p.x * a : 0, Y = p ? p.y * a : 0;
    this.cx = Math.round(X); this.cy = Math.round(Y); this.x = X - this.cx; this.y = Y - this.cy;
  }
  /** where runner r, at (x, y), is put down, CSS pixels: on a whole art pixel, the one they were on while they are near it
   * @param {object} r @param {number} x @param {number} y */
  place(r, x, y) {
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
  /** a runner drawn, their feet at (x, y), k CSS pixels to the meter; (tx, ty) how far their shadow goes
   * @param {number} x @param {number} y @param {number} k @param {number} [tx] @param {number} [ty] */
  add(x, y, k, tx = 0, ty = 0) {
    if (!this.x && !this.y) return;
    const w = 0.62 * k, { c, s } = this;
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
  /** The parts of the picture with people in, put on screen again where they belong: img at (dx, dy), w by h, is there
   * already; A device pixels an art pixel, sub the camera's fraction of one (device pixels), css device pixels a CSS one.
   * One small draw a rectangle, none over another: a clip to all of them cost a graphics card three whole screens more.
   * @param {CanvasRenderingContext2D} out @param {HTMLCanvasElement} img
   * @param {{ dx: number, dy: number, w: number, h: number, A: number, sub: number[], css: number }} o
   * @param {(r: number[], X: number, Y: number) => HTMLCanvasElement | null} [how] to put a part on
   * another way: art pixels r (x, y, w, h) at device pixel (X, Y); a picture back: from that, as usual (Scene.blit) */
  blit(out, img, { dx, dy, w, h, A, sub, css }, how) {
    const { c, s } = this, px = Math.round(sub[0] + (this.x * c - this.y * s) * A), py = Math.round(sub[1] + (this.x * s + this.y * c) * A);
    if (this.n && (px !== dx || py !== dy)) {
      const W = Math.round(w / A), n = this.cut(W, Math.round(h / A), { px, py, css, A }), R = this.rects, f = img.width / W; // (f: finer people, pixelFine.js)
      for (let i = 0; i < n; i += 4) {
        const x = R[i], y = R[i + 1], cw = R[i + 2] - x, ch = R[i + 3] - y;
        if (how && !how([x, y, cw, ch], px + x * A, py + y * A)) continue;
        out.drawImage(img, x * f, y * f, cw * f, ch * f, px + x * A, py + y * A, cw * A, ch * A);
      }
    }
    this.n = 0;
  }
  /** the boxes grown out to cells of CELL art pixels, and those cut into rectangles that don't overlap: runs along each row,
   * a run the same as one in the row above added to it. In this.rects, art pixels of the picture (W by H, its corner at
   * device pixel (px, py)): left, top, right, bottom in fours. How many numbers
   * @param {number} W @param {number} H @param {{ px: number, py: number, css: number, A: number }} o */
  cut(W, H, { px, py, css, A }) {
    const B = this.boxes, cw = Math.ceil(W / CELL), ch = Math.ceil(H / CELL), R = this.rects, C = CELL * A;
    if (this.cells.length < cw * ch) this.cells = new Uint8Array(cw * ch); else this.cells.fill(0, 0, cw * ch);
    const M = this.cells;
    let top = ch, end = 0;
    for (let i = 0; i < this.n; i += 4) {
      const x0 = Math.max(0, Math.floor((B[i] * css - px) / C)), x1 = Math.min(cw, Math.ceil((B[i + 2] * css - px) / C));
      const y0 = Math.max(0, Math.floor((B[i + 1] * css - py) / C)), y1 = Math.min(ch, Math.ceil((B[i + 3] * css - py) / C));
      if (x1 <= x0 || y1 <= y0) continue;
      for (let y = y0; y < y1; y++) M.fill(1, y * cw + x0, y * cw + x1);
      top = Math.min(top, y0); end = Math.max(end, y1);
    }
    let n = 0, open = 0; // (open: the first rectangle that may reach the row above's foot)
    for (let y = top; y < end; y++) {
      const from = n;
      for (let x = 0; x < cw; x++) {
        if (!M[y * cw + x]) continue;
        const x0 = x;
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
