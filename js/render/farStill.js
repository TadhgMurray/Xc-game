// The far country held still in the side view. The pixel style's side view is drawn from a camera on whole art pixels, and the
// finished picture put on screen the rest of the way over (Scene.blit, this.sub: up to half an art pixel each way), so the
// course glides. What barely moves (the sky, clouds, hills and trees behind the course) was carried by that too: over a little,
// back again, up and down, many times a second.
//
// So all in front of it is drawn on a canvas of its own, then onto the art canvas over the far country: the one picture, with
// its weather and its palette, as before. Where that canvas is empty the far country shows, and there the finished picture goes
// on screen where it is; the rest goes on over it, moved by the camera's fraction.

/** @typedef {CanvasRenderingContext2D} Ctx */

/** @param {number} w @param {number} h @param {HTMLCanvasElement | null} was @returns {HTMLCanvasElement} */
function sized(w, h, was) {
  const c = was ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return c;
}

export class FarStill {
  constructor() {
    /** what is in front of the far country, this frame @type {HTMLCanvasElement | null} */ this.near = null;
    /** @type {Ctx | null} */ this.ctx = null;
    /** where that is, all or nothing; then the finished picture there @type {HTMLCanvasElement | null} */ this.front = null;
    /** the finished picture, the far country reaching an art pixel in under what's in front of it @type {HTMLCanvasElement | null} */ this.back = null;
    /** the far country alone @type {HTMLCanvasElement | null} */ this.hole = null;
    /** @type {ImageData | undefined} */ this.fd = undefined; /** @type {ImageData | undefined} */ this.bd = undefined;
    /** the art rows, from the top, the far country may show in (0: this frame isn't cut in two) */ this.rows = 0;
  }
  /** what is in front begun: its canvas, empty, to be drawn on as art would be. (art's own context is made by make, with its
   * thinnest line: scene.js) @param {HTMLCanvasElement} art @param {(c: HTMLCanvasElement) => Ctx} make @param {number} k art pixels a CSS one */
  begin(art, make, k) {
    if (!this.near || !this.ctx || this.near.width !== art.width || this.near.height !== art.height) {
      this.near = sized(art.width, art.height, this.near); this.ctx = make(this.near);
    }
    const x = this.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, art.width, art.height);
    x.setTransform(k, 0, 0, k, 0, 0);
    return x;
  }
  /** all of it drawn: onto the art canvas, over the far country, which shows no lower than row `rows`
   * @param {Ctx} to @param {number} rows */
  end(to, rows) {
    const n = /** @type {HTMLCanvasElement} */ (this.near);
    to.save(); to.setTransform(1, 0, 0, 1, 0, 0); to.globalAlpha = 1; to.drawImage(n, 0, 0); to.restore();
    this.rows = Math.max(0, Math.min(n.height, Math.ceil(rows)));
  }
  /** the finished picture (as big as the art canvas) cut in two, front and back
   * @param {CanvasImageSource} img @param {ImageData} [px] its pixels, where they are at hand (no graphics card to do it) */
  cut(img, px) {
    const n = /** @type {HTMLCanvasElement} */ (this.near), w = n.width, h = this.rows;
    const F = (this.front = sized(w, h, this.front)), B = (this.back = sized(w, h, this.back));
    const f = /** @type {Ctx} */ (F.getContext('2d')), b = /** @type {Ctx} */ (B.getContext('2d', { alpha: false }));
    if (px && this.ctx) {
      const N = this.ctx.getImageData(0, 0, w, h);
      if (this.fd?.width !== w || this.fd.height !== h) { this.fd = new ImageData(w, h); this.bd = new ImageData(w, h); }
      const D = /** @type {ImageData} */ (this.bd), u = (/** @type {ImageData} */ d) => new Uint32Array(d.data.buffer, 0, w * h);
      part(new Uint32Array(px.data.buffer, px.data.byteOffset, w * h), u(N), u(this.fd), u(D), w);
      f.putImageData(this.fd, 0, 0); b.putImageData(D, 0, 0);
      return;
    }
    // (all or nothing: the softened edge of a hill is part of the hill, and laid over itself comes out whole)
    f.globalCompositeOperation = 'copy'; f.drawImage(n, 0, 0);
    f.globalCompositeOperation = 'source-over'; for (let i = 0; i < 4; i++) f.drawImage(n, 0, 0);
    // (an art pixel more of the far country all around, under the edge of what's in front as that moves over)
    const H = (this.hole = sized(w, h, this.hole)), x = /** @type {Ctx} */ (H.getContext('2d'));
    x.globalCompositeOperation = 'copy'; x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'destination-out'; x.drawImage(F, 0, 0);
    b.drawImage(img, 0, 0); for (const [i, j] of ROUND) b.drawImage(H, i, j);
    f.globalCompositeOperation = 'source-in'; f.drawImage(img, 0, 0);
  }
}
/** as cut does it, by the pixel: P the finished picture, N what is in front, F and B the two parts made, w wide
 * @param {Uint32Array} P @param {Uint32Array} N @param {Uint32Array} F @param {Uint32Array} B @param {number} w */
export function part(P, N, F, B, w) {
  for (let i = 0, len = N.length; i < len;) {
    for (let x = 0, was = false; x < w; x++, i++) {
      const p = P[i], on = N[i] >>> 24 > FAINT;
      F[i] = on ? p : 0; B[i] = p;
      // (where one meets the other, across or down)
      if (x && on !== was) { if (on) B[i] = P[i - 1]; else B[i - 1] = p; }
      if (i >= w && on !== (F[i - w] !== 0)) { if (on) B[i] = P[i - w]; else B[i - w] = p; }
      was = on;
    }
  }
}
const FAINT = 24; // of 255: less of it than this is the far country, a little tinted
const ROUND = [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]];
