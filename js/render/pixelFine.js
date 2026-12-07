// People on a finer pixel grid than the ground (the pixel style). The race is drawn at the art
// resolution (pixel.js); people are drawn there too, as coarse stand-ins ("proxies"), so that
// everything drawn after them (a tree, the front tape, rain) covers them as it should. Each
// proxy is the fine sprite shrunk by the fine factor f. When the frame goes on screen, every
// person is drawn again from the fine sprite (f x f fine pixels per art pixel, about one CSS
// pixel each), only where their proxy still shows in the finished art frame:
// - a cell (art pixel) belongs to the last person whose proxy was put there (`id`), and still
//   shows them if its colour is the one the proxy put there (`col`) — anything drawn over it
//   since changed it;
// - a fine pixel of the person in their own showing cell is drawn; a clear one there gets the
//   colour of the nearest cell beside it that isn't them (the ground behind, near enough on
//   flat pixel ground), or keeps the fine pixel of someone behind them already drawn there;
// - a fine pixel that spills into a cell that isn't theirs (the proxy and the fine sprite can
//   be up to half a cell apart) is drawn if that cell shows something drawn before them and a
//   cell beside it shows them.
// Pure array work, so it is tested without a canvas (tests/pixelPeople.test.js).

// Fine pixels per art pixel: a whole divisor of A (device pixels per art pixel), so both grids
// sit on whole device pixels, chosen so a fine pixel is as near one CSS pixel as it can be.
// 1 means no finer grid.
export function fineFactor(A, dpr = 1) {
  let best = 1, bd = Infinity;
  for (let f = 2; f <= A; f++) {
    if (A % f) continue;
    const d = Math.abs(Math.log(A / f / dpr));
    if (d < bd - 1e-9) { bd = d; best = f; }
  }
  return best;
}

// The proxy of a fine sprite: each art pixel takes the commonest colour of the fine pixels in
// it, if any are covered. px: Uint32Array (RGBA little-endian), w x h fine pixels, both
// multiples of f.
export function proxyOf(px, w, h, f) {
  const pw = w / f, ph = h / f, out = new Uint32Array(pw * ph);
  const cols = new Uint32Array(f * f), cnt = new Uint8Array(f * f);
  for (let cy = 0; cy < ph; cy++) for (let cx = 0; cx < pw; cx++) {
    let k = 0;
    for (let sy = 0; sy < f; sy++) for (let sx = 0, j = (cy * f + sy) * w + cx * f; sx < f; sx++, j++) {
      const v = px[j];
      if (!(v >>> 24)) continue;
      let q = 0;
      for (; q < k; q++) if (cols[q] === v) { cnt[q]++; break; }
      if (q === k) { cols[k] = v; cnt[k++] = 1; }
    }
    if (!k) continue;
    let bi = 0;
    for (let q = 1; q < k; q++) if (cnt[q] > cnt[bi]) bi = q;
    out[cy * pw + cx] = cols[bi];
  }
  return out;
}

// For each row of a fine sprite, the columns compose() needs to look at: those within 2f of an
// opaque pixel in rows within 2f (every art pixel the proxy covers lies inside). Int16Array of
// [from, to) pairs; from >= to for a row with nothing near.
export function spansOf(px, w, h, f) {
  const lo = new Int16Array(h).fill(w), hi = new Int16Array(h).fill(-1), m = 2 * f, out = new Int16Array(2 * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * w + x] >>> 24) { if (x < lo[y]) lo[y] = x; hi[y] = x; }
  for (let y = 0; y < h; y++) {
    let a = w, b = -1;
    for (let k = Math.max(0, y - m); k <= Math.min(h - 1, y + m); k++) { if (lo[k] < a) a = lo[k]; if (hi[k] > b) b = hi[k]; }
    out[2 * y] = b < 0 ? 0 : Math.max(0, a - m); out[2 * y + 1] = b < 0 ? 0 : Math.min(w, b + 1 + m);
  }
  return out;
}

export class FineLayer {
  // w x h art pixels, f fine pixels per art pixel
  constructor(w, h, f) {
    this.w = w; this.h = h; this.f = f;
    this.id = new Int32Array(w * h).fill(-1);
    this.col = new Uint32Array(w * h);
    this.vis = new Uint8Array(w * h);
    this.under = new Uint32Array(w * h); // under a faded person: what their proxy was laid over
    this.buf = new Uint32Array(w * f * h * f); // the fine picture of the people, cleared after use
    this.recs = [];
    this.box = null; // the fine pixels touched this frame: [x0, y0, x1, y1)
    this.boxes = []; // the same in a few boxes that cover only round the people
  }
  reset() {
    if (this.recs.length) this.id.fill(-1);
    this.recs.length = 0;
  }
  // A person put down this frame: spr = { px, w, h (fine), pp, pw, ph (proxy) }, proxy top-left
  // at art pixel (cx, cy), fine sprite top-left at fine pixel (fx, fy). A faded person (alpha
  // below 1) also gives `under`: the art pixels their proxy was laid over (Uint32Array, pw x ph).
  add(spr, cx, cy, fx, fy, alpha = 1, under = null) {
    const idx = this.recs.length, { w, h, id, col } = this;
    this.recs.push({ spr, cx, cy, fx, fy, alpha });
    const { pp, pw, ph } = spr;
    for (let y = 0; y < ph; y++) {
      const gy = cy + y;
      if (gy < 0 || gy >= h) continue;
      for (let x = 0; x < pw; x++) {
        const v = pp[y * pw + x];
        if (!(v >>> 24)) continue;
        const gx = cx + x;
        if (gx < 0 || gx >= w) continue;
        const q = gy * w + gx;
        id[q] = idx;
        if (alpha < 1) { const u = under[y * pw + x]; this.under[q] = u; col[q] = blend(v, u, alpha); } else col[q] = v;
      }
    }
  }
  // art: the art frame as drawn, before anything recolours it (the palette pass). Which cells
  // still show the person put there. A faded person's cells are matched to within rounding.
  look(art) {
    const { id, col, vis, recs } = this, n = id.length;
    for (let i = 0; i < n; i++) {
      const r = id[i];
      if (r < 0) { vis[i] = 0; continue; }
      const a = art[i], c = col[i];
      vis[i] = a === c || (recs[r].alpha < 1 && near3(a, c)) ? 1 : 0;
    }
  }
  // a cell beside q (fine pixel (gx, gy) in it) that doesn't show person idx, nearest first;
  // its colour in the art frame, or -1
  behind(art, q, gx, gy, idx) {
    const { w, h, f } = this;
    const cx = q % w, cy = (q / w) | 0, sx = gx - cx * f, sy = gy - cy * f;
    const dx = 2 * sx + 1 < f ? -1 : 1, dy = 2 * sy + 1 < f ? -1 : 1;
    const ex = dx < 0 ? sx + 0.5 : f - sx - 0.5, ey = dy < 0 ? sy + 0.5 : f - sy - 0.5;
    let v;
    if (ex <= ey) { if ((v = this.other(art, cx + dx, cy, idx)) !== -1 || (v = this.other(art, cx, cy + dy, idx)) !== -1) return v; }
    else if ((v = this.other(art, cx, cy + dy, idx)) !== -1 || (v = this.other(art, cx + dx, cy, idx)) !== -1) return v;
    if ((v = this.other(art, cx + dx, cy + dy, idx)) !== -1 || (v = this.other(art, cx - dx, cy, idx)) !== -1) return v;
    return this.other(art, cx, cy - dy, idx);
  }
  other(art, x, y, idx) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    const r = y * this.w + x;
    return this.id[r] === idx && this.vis[r] ? -1 : art[r];
  }
  // does a cell beside q show person idx?
  near(q, idx) {
    const { w, h, id, vis } = this, x = q % w, y = (q / w) | 0;
    return (x > 0 && id[q - 1] === idx && vis[q - 1]) || (x < w - 1 && id[q + 1] === idx && vis[q + 1])
      || (y > 0 && id[q - w] === idx && vis[q - w]) || (y < h - 1 && id[q + w] === idx && vis[q + w]);
  }
  // Draw everyone into buf (fine pixels, w*f x h*f). Returns the box touched, or null.
  compose(art) {
    if (!this.recs.length) return null;
    const { w, f, id, vis, buf } = this, FW = w * f, FH = this.h * f;
    let x0 = FW, y0 = FH, x1 = 0, y1 = 0;
    const boxes = (this.boxes = []);
    for (let idx = 0; idx < this.recs.length; idx++) {
      const { spr, fx, fy, alpha } = this.recs[idx], { px, w: sw, h: sh } = spr, sp = spr.spans || (spr.spans = spansOf(px, sw, sh, f));
      const a0 = Math.max(0, -fx), a1 = Math.min(sw, FW - fx), b0 = Math.max(0, -fy), b1 = Math.min(sh, FH - fy);
      if (a0 >= a1 || b0 >= b1) continue;
      x0 = Math.min(x0, fx + a0); x1 = Math.max(x1, fx + a1); y0 = Math.min(y0, fy + b0); y1 = Math.max(y1, fy + b1);
      boxes.push([fx + a0, fy + b0, fx + a1, fy + b1]);
      if (alpha < 1) { this.faded(idx, art, sp); continue; }
      for (let j = b0; j < b1; j++) {
        const gy = fy + j, row = ((gy / f) | 0) * w, o = gy * FW;
        for (let i = Math.max(a0, sp[2 * j]), e = Math.min(a1, sp[2 * j + 1]); i < e; i++) {
          const gx = fx + i, q = row + ((gx / f) | 0), v = px[j * sw + i], own = id[q];
          if (v >>> 24) {
            if (own >= idx ? vis[q] : this.near(q, idx)) buf[o + gx] = v;
          } else if (own === idx && vis[q] && !(buf[o + gx] >>> 24)) {
            const b = this.behind(art, q, gx, gy, idx);
            buf[o + gx] = b === -1 ? art[q] : b;
          }
        }
      }
    }
    if (x0 >= x1) return (this.box = null);
    this.boxes = merge(boxes);
    return (this.box = [x0, y0, x1, y1]);
  }
  // a faded person: their fine pixels mixed with whoever is behind them, or what their proxy was
  // laid over
  faded(idx, art, sp) {
    const { w, f, id, vis, buf, under } = this, FW = w * f, FH = this.h * f;
    const { spr, fx, fy, alpha } = this.recs[idx], { px, w: sw, h: sh } = spr;
    const a0 = Math.max(0, -fx), a1 = Math.min(sw, FW - fx), b0 = Math.max(0, -fy), b1 = Math.min(sh, FH - fy);
    if (a0 >= a1 || b0 >= b1) return;
    for (let j = b0; j < b1; j++) {
      const gy = fy + j, row = ((gy / f) | 0) * w, o = gy * FW;
      for (let i = Math.max(a0, sp[2 * j]), e = Math.min(a1, sp[2 * j + 1]); i < e; i++) {
        const gx = fx + i, q = row + ((gx / f) | 0), v = px[j * sw + i], own = id[q], b = buf[o + gx];
        if (v >>> 24) {
          if (own === idx ? vis[q] : own < idx && this.near(q, idx)) buf[o + gx] = blend(v, b >>> 24 ? b : own === idx ? under[q] : art[q], alpha);
        } else if (own === idx && vis[q] && !(b >>> 24)) buf[o + gx] = under[q];
      }
    }
  }
  // clear what compose drew
  clear() {
    if (!this.box) return;
    const FW = this.w * this.f;
    for (const b of this.boxes) for (let y = b[1]; y < b[3]; y++) this.buf.fill(0, y * FW + b[0], y * FW + b[2]);
    this.box = null; this.boxes = [];
  }
}

// Boxes [x0, y0, x1, y1) that overlap or nearly touch, merged: the people in a few boxes that
// together cover much less than the one box round them all
export function merge(boxes, gap = 6) {
  const out = boxes.map((b) => b.slice());
  for (let joined = true; joined;) {
    joined = false;
    for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) {
      const a = out[i], b = out[j];
      if (a[0] > b[2] + gap || b[0] > a[2] + gap || a[1] > b[3] + gap || b[1] > a[3] + gap) continue;
      a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]);
      out.splice(j, 1); joined = true;
    }
  }
  return out;
}

// a over b (both opaque, RGBA little-endian) at alpha
export function blend(a, b, t) {
  const u = 1 - t;
  const r = (a & 255) * t + (b & 255) * u, g = ((a >>> 8) & 255) * t + ((b >>> 8) & 255) * u, bl = ((a >>> 16) & 255) * t + ((b >>> 16) & 255) * u;
  return (0xff000000 | (Math.round(bl) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
}
const near3 = (a, b) => Math.abs((a & 255) - (b & 255)) <= 3 && Math.abs(((a >>> 8) & 255) - ((b >>> 8) & 255)) <= 3 && Math.abs(((a >>> 16) & 255) - ((b >>> 16) & 255)) <= 3;

// Pixel shading for a sprite, as a pixel artist would put it in by hand: each patch of colour
// (a limb, the singlet, the hair) gets a light edge on the side the light comes from (lx: -1
// from the left, 1 from the right, and from above) and a shaded edge on the far side. A patch
// two pixels thick gets one of each. px: Uint32Array, w x h; returns a new array.
export function shadeSprite(px, w, h, lx = 1, { light = 0.2, dark = 0.2 } = {}) {
  const out = px.slice();
  const edge = (v, x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return true;
    const u = px[y * w + x];
    if (!(u >>> 24)) return true;
    const dr = (v & 255) - (u & 255), dg = ((v >>> 8) & 255) - ((u >>> 8) & 255), db = ((v >>> 16) & 255) - ((u >>> 16) & 255);
    return 2 * dr * dr + 4 * dg * dg + 3 * db * db > 3000;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = px[y * w + x];
    if (!(v >>> 24)) continue;
    const lit = edge(v, x + lx, y) || edge(v, x, y - 1), shade = edge(v, x - lx, y) || edge(v, x, y + 1);
    if (lit === shade) continue;
    out[y * w + x] = lit ? tint(v, WARM, light) : tint(v, COOL, dark);
  }
  return out;
}
const WARM = [255, 246, 214], COOL = [24, 26, 52];
function tint(v, to, k) {
  const r = v & 255, g = (v >>> 8) & 255, b = (v >>> 16) & 255;
  return ((v & 0xff000000) | (Math.round(b + (to[2] - b) * k) << 16) | (Math.round(g + (to[1] - g) * k) << 8) | Math.round(r + (to[0] - r) * k)) >>> 0;
}
