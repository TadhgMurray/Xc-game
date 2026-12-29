// Textured planes in true perspective, for the canvas of the behind view: a stadium's seats and the boards on its wall. A canvas pattern is laid by an affine
// map, right along one line of a plane and off everywhere else, so what was painted on it slid about as the camera went by. Here each pixel looks up what
// is painted where its own ray meets the plane. All of a frame's planes go into one picture, far to near, and each is then filled from it in its turn.

/** @typedef {import('./sceneryShared.js').Proj} Proj */
/** a texture's own pixels @typedef {{ px: Uint32Array, w: number, h: number }} Tex */
/** what lies over one plane: the texture, the texture's columns at its ends and rows at its foot and top, and how long it is (m) along its foot and top
 * @typedef {{ tex: Tex, u: [number, number], v: [number, number], w: [number, number], cut?: boolean }} Lay cut: it has gaps, and what is behind it shows through them */

/** a canvas's pixels, for looking up @param {HTMLCanvasElement} c @param {CanvasRenderingContext2D} x @returns {Tex} */
export const texOf = (c, x) => ({ px: new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer), w: c.width, h: c.height });

/** how far a plane goes past its corners when filled, so that no seam shows between two (canvas units) */ const GROW = 0.6;

/** and how far past them it is looked up (the canvas's pixels) */ const EDGE = 0.3;
/** pixels between two looked up exactly */ const SPAN = 4;

export class PlaneLayer {
  w = 0; h = 0;
  /** @type {HTMLCanvasElement | null} */ c = null;
  /** @type {CanvasRenderingContext2D | null} */ x = null;
  /** @type {ImageData | null} */ img = null;
  /** @type {CanvasPattern | null} */ pat = null;
  buf = new Uint32Array(0); lo = new Float64Array(0); hi = new Float64Array(0);
  /** the canvas's transform */ m = [1, 0, 0, 1, 0, 0];
  /** what was drawn in this frame: x0, y0, x1, y1 */ box = [0, 0, 0, 0];
  /** the corners on the canvas */ X = new Float64Array(16); Y = new Float64Array(16);

  /** a frame begins @param {CanvasRenderingContext2D} ctx */
  begin(ctx) {
    const { width: w, height: h } = ctx.canvas, t = ctx.getTransform();
    this.m = [t.a, t.b, t.c, t.d, t.e, t.f];
    if (w !== this.w || h !== this.h || !this.x) {
      this.w = w; this.h = h;
      const c = (this.c ??= document.createElement('canvas')); c.width = w; c.height = h;
      this.x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
      this.img = this.x.createImageData(w, h); this.buf = new Uint32Array(this.img.data.buffer);
      this.lo = new Float64Array(h); this.hi = new Float64Array(h);
    }
    if (this.box[3] > this.box[1]) this.buf.fill(0, this.box[1] * w, Math.min(h, this.box[3]) * w); // (nothing of the frame before between those with gaps)
    this.box = [w, h, 0, 0]; this.pat = null;
  }
  /**
   * One plane, over what is there: its foot from A0 to B0, its top from A1 to B1 (along a bend the top is the longer; both run the same way).
   * @param {Proj} A0 @param {Proj} B0 @param {Proj} A1 @param {Proj} B1 @param {Lay} lay @returns {boolean} false: seen edge on
   */
  plane(A0, B0, A1, B1, { tex, u: [u0, u1], v: [v0, v1], w: [w0, w1], cut }) {
    const { m, X, Y, w: W, h: H, lo, hi, buf } = this, Q = [A0, B0, B1, A1];
    for (let i = 0; i < 4; i++) { X[i] = m[0] * Q[i].x + m[2] * Q[i].y + m[4]; Y[i] = m[1] * Q[i].x + m[3] * Q[i].y + m[5]; }
    const ax = X[1] - X[0], ay = Y[1] - Y[0], bx = X[3] - X[0], by = Y[3] - Y[0], det = ax * by - bx * ay;
    if (Math.abs(det) < 1e-3) return false;
    const y0 = Math.max(0, Math.floor(Math.min(Y[0], Y[1], Y[2], Y[3]) - EDGE)), y1 = Math.min(H, Math.ceil(Math.max(Y[0], Y[1], Y[2], Y[3]) + EDGE));
    if (y0 >= y1 || Math.max(X[0], X[1], X[2], X[3]) < -1 || Math.min(X[0], X[1], X[2], X[3]) > W + 1) return true;
    // the columns it takes in each row: each edge followed down the rows it goes through
    for (let y = y0; y < y1; y++) { lo[y] = 1e9; hi[y] = -1e9; }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3, k = Y[i] < Y[j] ? i : j, l = k === i ? j : i, top = Y[k], end = Y[l], g = (X[l] - X[k]) / Math.max(end - top, 1e-6), a = Math.max(y0, Math.floor(top)), n = Math.min(y1 - 1, Math.floor(end));
      let x = a > top ? X[k] + g * (a - top) : X[k];
      for (let y = a; y <= n; y++) { // (where it comes into the row, and where it leaves it)
        const was = x; x = y + 1 < end ? X[k] + g * (y + 1 - top) : X[l];
        if (was < x) { if (was < lo[y]) lo[y] = was; if (x > hi[y]) hi[y] = x; } else { if (x < lo[y]) lo[y] = x; if (was > hi[y]) hi[y] = was; }
      }
    }
    // (a row more at each end: it is filled a little past its corners)
    const r0 = Math.max(0, Math.floor(Math.min(Y[0], Y[1], Y[2], Y[3]))), r1 = Math.floor(Math.max(Y[0], Y[1], Y[2], Y[3]));
    if (r0 > y0 && r0 < y1) { lo[r0 - 1] = lo[r0]; hi[r0 - 1] = hi[r0]; }
    if (r1 + 1 < y1 && r1 >= y0) { lo[r1 + 1] = lo[r1]; hi[r1 + 1] = hi[r1]; }
    // over the picture these go evenly: 1 / depth (d), and what share of the way up a point is (v) and how far along from the middle (t), over the depth
    const d0 = 1 / A0.d, d1 = 1 / B0.d, d2 = 1 / A1.d, ox = X[0], oy = Y[0];
    const dx = ((d1 - d0) * by - (d2 - d0) * ay) / det, dy = ((d2 - d0) * ax - (d1 - d0) * bx) / det, vx = (-d2 * ay) / det, vy = (d2 * ax) / det;
    const t0 = -w0 * d0, t1 = w0 * d1 - t0, t2 = -w1 * d2 - t0, tx = (t1 * by - t2 * ay) / det, ty = (t2 * ax - t1 * bx) / det;
    const { px, w: tw, h: th } = tex, dv = v1 - v0, du = (u1 - u0) / 2, um = (u0 + u1) / 2, ww = w1 - w0;
    const uLo = Math.max(0, Math.min(u0, u1)), uHi = Math.min(tw - 0.01, Math.max(u0, u1) - 0.01), vHi = th - 0.01, { box } = this;
    for (let y = y0; y < y1; y++) {
      const x0 = Math.max(0, Math.floor(lo[y] - EDGE)), x1 = Math.min(W, Math.ceil(hi[y] + EDGE));
      if (x0 >= x1) continue;
      if (x0 < box[0]) box[0] = x0;
      if (x1 > box[2]) box[2] = x1;
      const Yc = y + 0.5 - oy, Xc = x0 + 0.5 - ox;
      let d = d0 + dx * Xc + dy * Yc, v = vx * Xc + vy * Yc, t = t0 + tx * Xc + ty * Yc, q = w0 * d + ww * v, k = 1 / (q * d); // (one division for the two)
      let c = um + du * t * d * k, r = v0 + dv * v * q * k;
      // looked up exactly every fourth pixel and evenly between them: a twentieth of a pixel off on average
      for (let o = y * W + x0, e = y * W + x1; o < e;) {
        const n = Math.min(SPAN, e - o); d += dx * n; v += vx * n; t += tx * n; q = w0 * d + ww * v; k = 1 / (q * d);
        const c2 = um + du * t * d * k, r2 = v0 + dv * v * q * k, cs = (c2 - c) / n, rs = (r2 - r) / n;
        if (cut) {
          for (const z = o + n; o < z; o++) {
            const p = r < 0 || r >= th ? 0 : px[(r | 0) * tw + ((c < uLo ? uLo : c > uHi ? uHi : c) | 0)], al = p >>> 24; c += cs; r += rs;
            if (al > 150) buf[o] = p | 0xff000000;
            else if (al > 24 && buf[o]) { // (glass, and the edges of far-off figures)
              const q = buf[o], i = 255 - al;
              buf[o] = 0xff000000 | (((p >> 16 & 255) * al + (q >> 16 & 255) * i) / 255 & 255) << 16 | (((p >> 8 & 255) * al + (q >> 8 & 255) * i) / 255 & 255) << 8 | (((p & 255) * al + (q & 255) * i) / 255 & 255);
            } else if (al > 90) buf[o] = p | 0xff000000;
          }
        } else for (const z = o + n; o < z; o++) {
          // (a pixel past its edge: what is at the edge)
          buf[o] = px[((r < 0 ? 0 : r > vHi ? vHi : r) | 0) * tw + ((c < uLo ? uLo : c > uHi ? uHi : c) | 0)]; c += cs; r += rs;
        }
        c = c2; r = r2;
      }
    }
    if (y0 < box[1]) box[1] = y0;
    if (y1 > box[3]) box[3] = y1;
    return true;
  }
  /** they are all in it @param {CanvasRenderingContext2D} ctx */
  end(ctx) {
    const [x0, y0, x1, y1] = this.box;
    if (x1 <= x0 || y1 <= y0 || !this.x || !this.c || !this.img) return;
    // (a canvas no taller than they are: a pattern is a copy of all of it)
    const tall = Math.min(this.h, Math.ceil((y1 - y0) / 32) * 32);
    if (this.c.height !== tall) this.c.height = tall;
    this.x.putImageData(this.img, 0, -y0, x0, y0, x1 - x0, y1 - y0);
    this.pat = ctx.createPattern(this.c, 'no-repeat');
    this.pat?.setTransform(new DOMMatrix([1, 0, 0, 1, 0, y0]));
  }
  /** some of them put down, at once: none in front of another @param {CanvasRenderingContext2D} ctx @param {({ x: number, y: number }[] | undefined)[]} Qs the corners of each, in turn */
  fill(ctx, ...Qs) {
    if (!this.pat) return;
    // (on the canvas's own pixels, so that they are copied as they are)
    const { m, X, Y } = this, grow = GROW * Math.hypot(m[0], m[1]);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = this.pat; ctx.beginPath();
    for (const Q of Qs) {
      if (!Q) continue;
      const n = Q.length; let cx = 0, cy = 0;
      for (let i = 0; i < n; i++) { const { x, y } = Q[i]; X[i] = m[0] * x + m[2] * y + m[4]; Y[i] = m[1] * x + m[3] * y + m[5]; cx += X[i] / n; cy += Y[i] / n; }
      for (let i = 0; i < n; i++) {
        const dx = X[i] - cx, dy = Y[i] - cy, l = Math.hypot(dx, dy) || 1, x = X[i] + (dx / l) * grow, y = Y[i] + (dy / l) * grow;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill(); ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
  }
}
