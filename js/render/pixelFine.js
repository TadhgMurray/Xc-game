// People on a finer pixel grid than the ground (the pixel style). The race is drawn at the art
// resolution (pixel.js); people are drawn there too, as coarse stand-ins ("proxies"), so that
// everything drawn after them (a tree, the front tape, rain) covers them as it should. Each
// proxy is the fine sprite shrunk by the fine factor f. When the frame goes on screen, every
// person is drawn again from the fine sprite, only where their proxy still shows in the
// finished art frame:
// - a cell (art pixel) belongs to the last person whose proxy was put there (`id`), and still
//   shows them if its color is the one the proxy put there (`col`);
// - a fine pixel of the person in their own showing cell is drawn; a clear one there gets the
//   color of the nearest cell beside it that isn't them, or keeps someone behind them;
// - a fine pixel that spills into a cell that isn't theirs is drawn if that cell shows something
//   drawn before them and a cell beside it shows them.
// Pure array work, so it is tested without a canvas (tests/pixelPeople.test.js).

/**
 * A baked person: fine pixels (w x h) and their coarse proxy (pw x ph), RGBA little-endian.
 * @typedef {{ px: Uint32Array, w: number, h: number, pp: Uint32Array, pw: number, ph: number,
 *   spans?: Int16Array }} FineSprite
 */
/** @typedef {[number, number, number, number]} Box [x0, y0, x1, y1) */
/** @typedef {{ spr: FineSprite, cx: number, cy: number, fx: number, fy: number, alpha: number }} FineRec */

const R8 = (/** @type {number} */ v) => v & 255;
const G8 = (/** @type {number} */ v) => (v >>> 8) & 255;
const B8 = (/** @type {number} */ v) => (v >>> 16) & 255;
const opaque = (/** @type {number} */ v) => v >>> 24 !== 0;

/**
 * Fine pixels per art pixel: a whole divisor of A (device pixels per art pixel), chosen so a fine
 * pixel is as near one CSS pixel as it can be. 1 means no finer grid.
 * @param {number} A @param {number} [dpr] @returns {number}
 */
export function fineFactor(A, dpr = 1) {
  let best = 1, bd = Infinity;
  for (let f = 2; f <= A; f++) {
    const d = Math.abs(Math.log(A / f / dpr));
    if (A % f === 0 && d < bd - 1e-9) { bd = d; best = f; }
  }
  return best;
}

/**
 * The proxy of a fine sprite: each art pixel takes the commonest color of the fine pixels in it.
 * @param {Uint32Array} px @param {number} w @param {number} h @param {number} f @returns {Uint32Array}
 */
export function proxyOf(px, w, h, f) {
  const pw = w / f, ph = h / f, out = new Uint32Array(pw * ph);
  // (the colors of a cell in the order first seen, and how many of each: a Map cleared each cell cost more)
  const C = { cols: new Uint32Array(f * f), cnt: new Uint16Array(f * f) };
  for (let cy = 0; cy < ph; cy++) for (let cx = 0; cx < pw; cx++) out[cy * pw + cx] = cellMode(px, (cy * f) * w + cx * f, [w, f], C);
  return out;
}
/**
 * the commonest opaque color of the f x f cell at px[at] (rows w apart), the first seen winning a tie; 0 if none
 * @param {Uint32Array} px @param {number} at @param {number[]} wf [w, f] @param {{ cols: Uint32Array, cnt: Uint16Array }} C scratch
 */
function cellMode(px, at, [w, f], { cols, cnt }) {
  let k = 0;
  for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) {
    const v = px[at + dy * w + dx];
    if (!opaque(v)) continue;
    let j = 0;
    while (j < k && cols[j] !== v) j++;
    if (j < k) cnt[j]++; else { cols[k] = v; cnt[k++] = 1; }
  }
  let best = 0, bn = 0;
  for (let j = 0; j < k; j++) if (cnt[j] > bn) { best = cols[j]; bn = cnt[j]; }
  return best;
}

/**
 * For each row, the columns compose() needs to look at: those within 2f of an opaque pixel in
 * rows within 2f. [from, to) pairs; from >= to for a row with nothing near.
 * @param {Uint32Array} px @param {number} w @param {number} h @param {number} f @returns {Int16Array}
 */
function spansOf(px, w, h, f) {
  const lo = new Int16Array(h).fill(w), hi = new Int16Array(h).fill(-1), m = 2 * f, out = new Int16Array(2 * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (opaque(px[y * w + x])) {
    lo[y] = Math.min(lo[y], x);
    hi[y] = x;
  }
  for (let y = 0; y < h; y++) {
    let a = w, b = -1;
    for (let k = Math.max(0, y - m); k <= Math.min(h - 1, y + m); k++) {
      a = Math.min(a, lo[k]);
      b = Math.max(b, hi[k]);
    }
    if (b >= 0) { out[2 * y] = Math.max(0, a - m); out[2 * y + 1] = Math.min(w, b + 1 + m); }
  }
  return out;
}

export class FineLayer {
  /** w x h art pixels, f fine pixels per art pixel @param {number} w @param {number} h @param {number} f */
  constructor(w, h, f) {
    this.w = w; this.h = h; this.f = f;
    this.id = new Int32Array(w * h).fill(-1);
    this.col = new Uint32Array(w * h);
    this.vis = new Uint8Array(w * h);
    this.under = new Uint32Array(w * h); // under a faded person: what their proxy was laid over
    this.buf = new Uint32Array(w * f * h * f); // the fine picture of the people, cleared after use
    /** @type {FineRec[]} */
    this.recs = [];
    /** @type {Box[]} the fine pixels touched this frame, in a few boxes around the people */
    this.boxes = [];
    /** @type {Uint32Array} */
    this.art = this.col; // while composing: the art frame, and the person being drawn
    this.cur = 0;
  }
  reset() {
    if (this.recs.length) this.id.fill(-1);
    this.recs.length = 0;
  }
  /**
   * A person put down this frame: proxy top-left at art pixel (cx, cy), fine sprite top-left at
   * fine pixel (fx, fy). A faded person (alpha below 1) also gives `under`: the art pixels their
   * proxy was laid over.
   * @param {{ spr: FineSprite, cx: number, cy: number, fx: number, fy: number, alpha?: number }} rec
   * @param {Uint32Array} [under]
   */
  add(rec, under) {
    const idx = this.recs.length, { w, h, id, col } = this, { spr, cx, cy } = rec, { pp, pw, ph } = spr;
    const alpha = rec.alpha ?? 1;
    this.recs.push({ ...rec, alpha });
    for (let y = Math.max(0, -cy); y < Math.min(ph, h - cy); y++) for (let x = Math.max(0, -cx); x < Math.min(pw,
        w - cx); x++) {
      const v = pp[y * pw + x], q = (cy + y) * w + cx + x;
      if (!opaque(v)) continue;
      id[q] = idx;
      const u = under?.[y * pw + x];
      if (u === undefined) col[q] = v;
      else { this.under[q] = u; col[q] = blend(v, u, alpha); }
    }
  }
  /** Which cells still show the person put there (art: the frame before the palette pass). @param {Uint32Array} art */
  look(art) {
    const { id, col, vis, recs } = this;
    for (let i = 0; i < id.length; i++) {
      const r = id[i];
      vis[i] = r >= 0 && (art[i] === col[i] || (recs[r].alpha < 1 && near3(art[i], col[i]))) ? 1 : 0;
    }
  }
  /**
   * The color of a cell beside q (fine pixel (gx, gy) in it) that doesn't show person idx,
   * nearest first, or -1.
   * @param {Uint32Array} art @param {number} q @param {number} gx @param {number} gy @param {number} idx
   */
  behind(art, q, gx, gy, idx) {
    const { w, f } = this, cx = q % w, cy = (q / w) | 0, sx = gx - cx * f, sy = gy - cy * f;
    const dx = 2 * sx + 1 < f ? -1 : 1, dy = 2 * sy + 1 < f ? -1 : 1;
    const ex = dx < 0 ? sx + 0.5 : f - sx - 0.5, ey = dy < 0 ? sy + 0.5 : f - sy - 0.5;
    /** @type {[number, number][]} */
    const order = ex <= ey ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    order.push([dx, dy], [-dx, 0], [0, -dy]);
    for (const [ox, oy] of order) {
      const v = this.other(art, cx + ox, cy + oy, idx);
      if (v !== -1) return v;
    }
    return -1;
  }
  /** @param {Uint32Array} art @param {number} x @param {number} y @param {number} idx */
  other(art, x, y, idx) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    const r = y * this.w + x;
    return this.id[r] === idx && this.vis[r] ? -1 : art[r];
  }
  /** does a cell beside q show person idx? @param {number} q @param {number} idx */
  near(q, idx) {
    const { w, h, id, vis } = this, x = q % w, y = (q / w) | 0;
    const shows = (/** @type {number} */ r) => id[r] === idx && vis[r] === 1;
    return (x > 0 && shows(q - 1)) || (x < w - 1 && shows(q + 1))
      || (y > 0 && shows(q - w)) || (y < h - 1 && shows(q + w));
  }
  /**
   * Draw everyone into buf (fine pixels, w*f x h*f). Returns the box touched, or null.
   * @param {Uint32Array} art @returns {Box | null}
   */
  compose(art) {
    const { w, f, buf } = this, FW = w * f, FH = this.h * f;
    /** @type {Box[]} */
    const boxes = [];
    this.art = art;
    for (let idx = 0; idx < this.recs.length; idx++) {
      const { spr, fx, fy, alpha } = this.recs[idx], { px, w: sw, h: sh } = spr;
      const sp = (spr.spans ??= spansOf(px, sw, sh, f));
      const a0 = Math.max(0, -fx), a1 = Math.min(sw, FW - fx), b0 = Math.max(0, -fy), b1 = Math.min(sh, FH - fy);
      if (a0 >= a1 || b0 >= b1) continue;
      boxes.push([fx + a0, fy + b0, fx + a1, fy + b1]);
      this.cur = idx;
      for (let j = b0; j < b1; j++) {
        const gy = fy + j, row = ((gy / f) | 0) * w, o = gy * FW;
        for (let i = Math.max(a0, sp[2 * j]), e = Math.min(a1, sp[2 * j + 1]); i < e; i++) {
          const gx = fx + i, q = row + ((gx / f) | 0), v = px[j * sw + i], b = buf[o + gx];
          buf[o + gx] = alpha < 1 ? this.faded(q, v, b, alpha) : this.solid(q, gx, gy, v, b);
        }
      }
    }
    this.boxes = merge(boxes);
    if (!boxes.length) return null;
    return [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])),
      Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
  }
  /**
   * Fine pixel (gx, gy), in cell q, of the person being drawn (this.cur): v their pixel there, b
   * what the picture holds so far. Returns what it becomes.
   * @param {number} q @param {number} gx @param {number} gy @param {number} v @param {number} b
   */
  solid(q, gx, gy, v, b) {
    const idx = this.cur, own = this.id[q];
    if (opaque(v)) return (own >= idx ? this.vis[q] === 1 : this.near(q, idx)) ? v : b;
    if (own !== idx || !this.vis[q] || opaque(b)) return b;
    const k = this.behind(this.art, q, gx, gy, idx);
    return k === -1 ? this.art[q] : k;
  }
  /**
   * The same for a faded person: mixed with whoever is behind them, or what their proxy covered.
   * @param {number} q @param {number} v @param {number} b @param {number} alpha
   */
  faded(q, v, b, alpha) {
    const idx = this.cur, own = this.id[q], mine = own === idx && this.vis[q] === 1;
    if (!opaque(v)) return mine && !opaque(b) ? this.under[q] : b;
    if (!(own === idx ? mine : own < idx && this.near(q, idx))) return b;
    const back = own === idx ? this.under[q] : this.art[q];
    return blend(v, opaque(b) ? b : back, alpha);
  }
  /** clear what compose drew */
  clear() {
    const FW = this.w * this.f;
    for (const b of this.boxes) for (let y = b[1]; y < b[3]; y++) this.buf.fill(0, y * FW + b[0], y * FW + b[2]);
    this.boxes = [];
  }
}

/**
 * Boxes that overlap or nearly touch, merged: the people in a few boxes that together cover
 * much less than the one box around them all.
 * @param {Box[]} boxes @param {number} [gap] @returns {Box[]}
 */
function merge(boxes, gap = 6) {
  /** @type {Box[]} */
  const out = boxes.map((b) => [b[0], b[1], b[2], b[3]]);
  for (let joined = true; joined;) {
    joined = false;
    for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) {
      const a = out[i], b = out[j];
      if (a[0] > b[2] + gap || b[0] > a[2] + gap || a[1] > b[3] + gap || b[1] > a[3] + gap) continue;
      out[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
      out.splice(j, 1); joined = true;
    }
  }
  return out;
}

/**
 * a over b (both opaque, RGBA little-endian) at alpha t
 * @param {number} a @param {number} b @param {number} t @returns {number}
 */
export function blend(a, b, t) {
  const u = 1 - t, ch = (/** @type {(v: number) => number} */ c) => Math.round(c(a) * t + c(b) * u);
  return (0xff000000 | (ch(B8) << 16) | (ch(G8) << 8) | ch(R8)) >>> 0;
}
/** @param {number} a @param {number} b */
const near3 = (a, b) => Math.abs(R8(a) - R8(b)) <= 3 && Math.abs(G8(a) - G8(b)) <= 3 && Math.abs(B8(a) - B8(b)) <= 3;

const WARM = 0xffd6f6ff, COOL = 0xff341a18; // (255, 246, 214) and (24, 26, 52)
/**
 * Pixel shading for a sprite, as a pixel artist would put it in by hand: each patch of color
 * gets a light edge on the side the light comes from (lx: -1 from the left, 1 from the right, and
 * from above) and a shaded edge on the far side. Returns a new array.
 * @param {Uint32Array} px @param {number} w @param {number} h @param {number} [lx]
 * @param {{ light?: number, dark?: number }} [o] @returns {Uint32Array}
 */
export function shadeSprite(px, w, h, lx = 1, { light = 0.2, dark = 0.2 } = {}) {
  if (light === 0.2 && dark === 0.2 && (lx === 1 || lx === -1)) return shadeInto(px, w, h, lx, new Uint32Array(w * h));
  const out = px.slice();
  /** @param {number} v @param {number} x @param {number} y */
  const edge = (v, x, y) => {
    const u = x < 0 || y < 0 || x >= w || y >= h ? 0 : px[y * w + x];
    if (!opaque(u)) return true;
    const dr = R8(v) - R8(u), dg = G8(v) - G8(u), db = B8(v) - B8(u);
    return 2 * dr * dr + 4 * dg * dg + 3 * db * db > 3000;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = px[y * w + x];
    if (!opaque(v)) continue;
    const lit = edge(v, x + lx, y) || edge(v, x, y - 1), shade = edge(v, x - lx, y) || edge(v, x, y + 1);
    if (lit !== shade) out[y * w + x] = lit ? tint(v, WARM, light) : tint(v, COOL, dark);
  }
  return out;
}
/** each channel (0 to 255) moved a fifth of the way to the light's and the shade's: [warm r, g, b, cool r, g, b] */
const TINT = [R8(WARM), G8(WARM), B8(WARM), R8(COOL), G8(COOL), B8(COOL)].map((t) =>
  Uint8Array.from({ length: 256 }, (_, c) => Math.round(c + (t - c) * 0.2)));
/** is u (a pixel beside v, 0 off the sprite) the edge of v's patch: clear, or a color far from v's @param {number} v @param {number} u */
const edgeOf = (v, u) => {
  if (!(u >>> 24)) return true;
  const dr = (v & 255) - (u & 255), dg = ((v >>> 8) & 255) - ((u >>> 8) & 255), db = ((v >>> 16) & 255) - ((u >>> 16) & 255);
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db > 3000;
};
/**
 * shadeSprite (light and shade a fifth each, the light from one side, lx 1 or -1) into out, at least w * h long; px's
 * first w * h are the sprite's pixels (px may be longer). With box [x0, y0, x1, y1), only what is in it. Returns out.
 * @template {Uint32Array} T
 * @param {Uint32Array} px @param {number} w @param {number} h @param {number} lx @param {T} out
 * @param {number[] | null} [box] @returns {T}
 */
// eslint-disable-next-line max-params -- shadeSprite's, and where to
export function shadeInto(px, w, h, lx, out, box = null) {
  const [wr, wg, wb, cr, cg, cb] = TINT;
  const w1 = w - 1, h1 = h - 1;
  const bx0 = box ? box[0] : 0, by0 = box ? box[1] : 0, bx1 = box ? box[2] : w, by1 = box ? box[3] : h;
  for (let y = by0; y < by1; y++) {
    const innerY = y > 0 && y < h1;
    for (let x = bx0, i = y * w + x; x < bx1; x++, i++) {
      const v = px[i];
      if (!(v >>> 24)) { out[i] = v; continue; }
      let lit, shade;
      if (innerY && x > 0 && x < w1) {
        const vr = v & 255, vg = (v >>> 8) & 255, vb = (v >>> 16) & 255;
        let u = px[i + lx];
        let dr = vr - (u & 255), dg = vg - ((u >>> 8) & 255), db = vb - ((u >>> 16) & 255);
        lit = !(u >>> 24) || 2 * dr * dr + 4 * dg * dg + 3 * db * db > 3000;
        if (!lit) {
          u = px[i - w];
          dr = vr - (u & 255); dg = vg - ((u >>> 8) & 255); db = vb - ((u >>> 16) & 255);
          lit = !(u >>> 24) || 2 * dr * dr + 4 * dg * dg + 3 * db * db > 3000;
        }
        u = px[i - lx];
        dr = vr - (u & 255); dg = vg - ((u >>> 8) & 255); db = vb - ((u >>> 16) & 255);
        shade = !(u >>> 24) || 2 * dr * dr + 4 * dg * dg + 3 * db * db > 3000;
        if (!shade) {
          u = px[i + w];
          dr = vr - (u & 255); dg = vg - ((u >>> 8) & 255); db = vb - ((u >>> 16) & 255);
          shade = !(u >>> 24) || 2 * dr * dr + 4 * dg * dg + 3 * db * db > 3000;
        }
      } else {
        const xl = x + lx, xs = x - lx;
        lit = edgeOf(v, xl >= 0 && xl < w ? px[i + lx] : 0) || edgeOf(v, y > 0 ? px[i - w] : 0);
        shade = edgeOf(v, xs >= 0 && xs < w ? px[i - lx] : 0) || edgeOf(v, y < h1 ? px[i + w] : 0);
      }
      if (lit === shade) { out[i] = v; continue; }
      const R = lit ? wr : cr, G = lit ? wg : cg, B = lit ? wb : cb;
      out[i] = ((v & 0xff000000) | (B[(v >>> 16) & 255] << 16) | (G[(v >>> 8) & 255] << 8) | R[v & 255]) >>> 0;
    }
  }
  return out;
}
/** v moved toward `to` by k, keeping v's alpha @param {number} v @param {number} to @param {number} k */
function tint(v, to, k) {
  const ch = (/** @type {(v: number) => number} */ c) => Math.round(c(v) + (c(to) - c(v)) * k);
  return ((v & 0xff000000) | (ch(B8) << 16) | (ch(G8) << 8) | ch(R8)) >>> 0;
}
