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

export class SteadyPeople {
  constructor() {
    /** how far the one followed is past a whole art pixel, art pixels: everyone is drawn this much back... */ this.x = 0; this.y = 0;
    /** ...and the picture around them put on screen this much on @type {number[]} left, top, right, bottom in fours, CSS pixels */
    this.boxes = [];
    /** someone is held, and the art pixel they are on */ this.held = false; this.cx = 0; this.cy = 0;
    /** @type {WeakMap<object, { x: number, y: number, no: number }>} how many art pixels each was from the one held, and in which frame */ this.on = new WeakMap();
    this.no = 0; this.a = 1; /** where the last placed go, CSS pixels @type {[number, number]} */ this.at = [0, 0];
  }
  /** a frame begun: where on it the one followed is, CSS pixels, a art pixels to each (null: nobody held)
   * @param {{ x: number, y: number } | null | undefined} p @param {number} a */
  hold(p, a) {
    this.boxes.length = 0; this.no++; this.a = a; this.held = !!p;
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
    const w = 0.62 * k;
    this.boxes.push(x - w + Math.min(0, tx), y - 2.15 * k + Math.min(0, ty), x + w + Math.max(0, tx), y + 0.25 * k + Math.max(0, ty));
  }
  /** the parts of the picture with people in, put on screen again where they belong: img at (dx, dy), w by h, is there
   * already; A device pixels an art pixel, sub the camera's fraction of one (device pixels), css device pixels a CSS one
   * @param {CanvasRenderingContext2D} out @param {CanvasImageSource} img
   * @param {{ dx: number, dy: number, w: number, h: number, A: number, sub: number[], css: number }} o */
  blit(out, img, { dx, dy, w, h, A, sub, css }) {
    const B = this.boxes, px = Math.round(sub[0] + this.x * A), py = Math.round(sub[1] + this.y * A);
    if (!B.length || (px === dx && py === dy)) return;
    out.save(); out.beginPath();
    for (let i = 0; i < B.length; i += 4) {
      // (whole screen pixels, and inside the picture: its own edge rows are stretched over what the shift uncovers)
      const x0 = Math.max(Math.floor(B[i] * css), dx, px), y0 = Math.max(Math.floor(B[i + 1] * css), dy, py);
      const x1 = Math.min(Math.ceil(B[i + 2] * css), dx + w, px + w), y1 = Math.min(Math.ceil(B[i + 3] * css), dy + h, py + h);
      if (x1 > x0 && y1 > y0) out.rect(x0, y0, x1 - x0, y1 - y0);
    }
    out.clip(); out.drawImage(img, px, py, w, h); out.restore();
    B.length = 0;
  }
}
