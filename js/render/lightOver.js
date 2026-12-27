// The light of a race run at night (light.js) on its finished picture: the dark, with the lamps' pools of light in it, and the
// lamps' glow. The dark is a small picture of light, Q art pixels to each of its own, in even steps like the rest, which the
// palette pass multiplies what it makes by (gpuQuant.js; darken here where that is done in JavaScript). The lamps and their glow
// go on the page after it. (Morning's and evening's low sun: sunLight.js. Mist: mist.js.)
import { clamp, hexToRgb, lerp } from '../util.js';
import { GAP, GLOW, LAMP_H, lampsOf } from './light.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** a lamp's place on the picture (css pixels) and k pixels a meter there @typedef {{ x: number, y: number, k: number }} Head */
/** what shines in this frame: put in as it is drawn, so none that isn't @typedef {{ heads: Head[], masts: Head[], board: number[] | null }} Shining */
/** colors down the picture: how far down (0 to 1) and which @typedef {[number, number[]][]} Stops */

/** art pixels to one of the light's */ export const Q = 3;
/** in how many steps */ const STEP = 255 / 28;
const LUT = [0, 0.5, 0.75, 0.25].map((b) => Uint8Array.from({ length: 256 }, (_, v) => Math.min(255, Math.floor(v / STEP + b) * STEP)));
const rgb = (/** @type {string} */ h) => hexToRgb(h);
const DARK = { land: ['#1b2348', '#3a4472', '#5f6b98', '#7683b0'].map(rgb), track: ['#2a3154', '#5b6188', '#525e8c', '#6a77a6'].map(rgb) };
/** lighter under trees, where the lamps' light is thrown back: the runners between two of them */ const WOODS = rgb('#97a1c8');
const LAMP = [255, 238, 205], WASH = [0.95 * 185, 0.95 * 180, 0.95 * 160];
/** a pool's light from its middle out: this much at 0.45 of its reach, none at the end */ const KNEE = 0.45, AT_KNEE = 0.8;

/** the picture of light, one for everything drawn here @type {ImageData | null} */ let MAP = null;
/** the color so far down @param {Stops} stops @param {number} t @param {number[]} out */
function down(stops, t, out) {
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [a, A] = stops[i], [b, B] = stops[i + 1], f = clamp((t - a) / (b - a || 1), 0, 1);
  for (let k = 0; k < 3; k++) out[k] = lerp(A[k], B[k], f);
}
const mixed = (/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number} */ t) => a.map((v, i) => lerp(v, b[i], t));

/** rows of light, brighter where a lamp's pool is @type {Float32Array} */ let ROWS = new Float32Array(0);
const C3 = [0, 0, 0];
/** each row's color, before any lamp @param {number} h @param {number} full how many rows the whole page has @param {Stops} stops @param {((t: number) => number) | null} wash how much of the stadium's light */
function rows(h, full, stops, wash) {
  if (ROWS.length < h * 3) ROWS = new Float32Array(h * 3);
  for (let y = 0; y < h; y++) {
    const t = (y + 0.5) / full, u = wash?.(t) ?? 0;
    down(stops, t, C3);
    for (let k = 0; k < 3; k++) ROWS[y * 3 + k] = Math.min(255, C3[k] + WASH[k] * u);
  }
}
/** the picture of light made from them @param {ImageData} im */
function fill(im) {
  const { width: w, height: h, data: D } = im;
  for (let y = 0, o = 0; y < h; y++) {
    const r = ROWS[y * 3], g = ROWS[y * 3 + 1], b = ROWS[y * 3 + 2];
    for (let x = 0; x < w; x++, o += 4) { D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = 255; }
  }
}
/** a pool of light in it, no darker anywhere for it @param {ImageData} im @param {number[]} p its middle, how far it reaches across and down, how bright
 * @param {number} hz the horizon's row, over which there is only a haze of it @param {number} up over how many rows that ends */
function pool({ width: w, height: h, data: D }, [cx, cy, rx, ry, a], hz, up) {
  const y0 = Math.max(0, Math.floor(cy - ry), Math.floor(hz - up)), y1 = Math.min(h - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    const v = (y + 0.5 - cy) / ry, left = 1 - v * v;
    if (left <= 0) continue;
    const e = (y + 0.5 - (hz - up)) / (up * 1.14), m = a * (e < 0.55 ? Math.max(0, e) * 0.4 : lerp(0.22, 1, clamp((e - 0.55) / 0.45, 0, 1)));
    const half = rx * Math.sqrt(left), x0 = Math.max(0, Math.floor(cx - half)), x1 = Math.min(w - 1, Math.ceil(cx + half));
    for (let x = x0, o = (y * w + x0) * 4; x <= x1; x++, o += 4) {
      const u = (x + 0.5 - cx) / rx, d = Math.sqrt(u * u + v * v);
      if (d >= 1) continue;
      const i = m * (d < KNEE ? 1 - (1 - AT_KNEE) * d / KNEE : AT_KNEE * (1 - d) / (1 - KNEE));
      if (LAMP[0] * i > D[o]) D[o] = LAMP[0] * i;
      if (LAMP[1] * i > D[o + 1]) D[o + 1] = LAMP[1] * i;
      if (LAMP[2] * i > D[o + 2]) D[o + 2] = LAMP[2] * i;
    }
  }
}
/** in even steps, the ones between dithered @param {ImageData} im */
function steps({ width: w, height: h, data: D }) {
  for (let y = 0, o = 0; y < h; y++) {
    const A = LUT[(y & 1) * 2], B = LUT[(y & 1) * 2 + 1];
    for (let x = 0; x < w; x++, o += 4) { const T = x & 1 ? B : A; D[o] = T[D[o]]; D[o + 1] = T[D[o + 1]]; D[o + 2] = T[D[o + 2]]; D[o + 3] = T[D[o + 3]]; }
  }
}
/**
 * A night's light on this frame, for its palette pass: Q art pixels to each of its own (null: no lamps are lit).
 * @param {Scene} sc @param {number} hz the horizon, down the page @returns {ImageData | null}
 */
export function darkOf(sc, hz) {
  if (!sc.light.lamps) return null;
  const { W, H, artPx, devDpr } = sc, A = (artPx * Q) / devDpr, full = H / A;
  return night(sc, { A, w: Math.ceil(W / A), h: Math.ceil(Math.min(full, (sc.clipRow + 2) / Q)), full, Hv: H - sc.insetBottom, hz }); // (none of what the page covers)
}
/** two of its rows, blended @type {Int32Array} */ let ROW = new Int32Array(0);
/** color v with this much of its red, green and blue, 65536 for all @param {number} v @param {number} r @param {number} g @param {number} b */
const part = (v, r, g, b) => ((v & 255) * r + 32768) >>> 16 | (((v >> 8) & 255) * g + 32768) >>> 16 << 8 | (((v >> 16) & 255) * b + 32768) >>> 16 << 16 | 0xff000000;
/** The picture's pixels in that light, in place, as the shader has them: each its own blend of the four nearest. @param {ImageData} img @param {ImageData} M */
export function darken(img, M) {
  const w = img.width, h = Math.min(img.height, M.height * Q), P = new Int32Array(img.data.buffer, img.data.byteOffset, w * h), D = M.data, n = M.width;
  if (ROW.length < (n + 2) * 3) ROW = new Int32Array((n + 2) * 3);
  const R = ROW, last = (n + 1) * 3;
  for (let y = 0, i = 0; y < h; y++) {
    const m = (y / Q) | 0, a = m * n * 4, b = clamp(m + y - m * Q - 1, 0, M.height - 1) * n * 4, end = i + w;
    // (thirds, down and then across: two of the nearest and one of the next, or all of the nearest in its middle. 7311 / 256: 65536 / (9 * 255))
    for (let o = 3, q = 0; o < last; o += 3, q += 4) for (let k = 0; k < 3; k++) R[o + k] = ((2 * D[a + q + k] + D[b + q + k]) * 7311) >> 8;
    for (let k = 0; k < 3; k++) { R[k] = R[k + 3]; R[last + k] = R[last - 3 + k]; }
    for (let c = 3; i < end; c += 3) {
      const r = R[c], g = R[c + 1], l = R[c + 2];
      P[i] = part(P[i], 2 * r + R[c - 3], 2 * g + R[c - 2], 2 * l + R[c - 1]); i++;
      if (i < end) { P[i] = part(P[i], 3 * r, 3 * g, 3 * l); i++; }
      if (i < end) { P[i] = part(P[i], 2 * r + R[c + 3], 2 * g + R[c + 4], 2 * l + R[c + 5]); i++; }
    }
  }
}
/** @typedef {{ A: number, w: number, h: number, full: number, Hv: number, hz: number }} Size A: css pixels to one of the light's; w, h: how many of those,
 * full: down to the foot of the page; hz: the horizon */
/** how much of the way ahead is under trees @param {Scene} sc @param {number} s */
function woodsBy(sc, s) {
  let n = 0;
  for (let i = 0; i < 16; i++) if (sc.inWoods(clamp(s + i * 4, 0, sc.track.D - 1))) n++;
  return n / 16;
}
/** The dark, but for where a lamp shines: what none reaches keeps enough light to run by. @param {Scene} sc @param {Size} o */
function night(sc, { A, w, h, full, Hv, hz }) {
  const tr = !!sc.course.track, on = sc.shining, m = MAP?.width === w && MAP.height === h ? MAP : (MAP = new ImageData(w, h)), at = clamp(hz / sc.H, 0.05, 0.95), [a, b, c, d] = tr ? DARK.track : DARK.land;
  const wood = tr ? 0 : Math.max(sc.light.park, woodsBy(sc, sc.view === 'chase' ? sc.chase?.cs ?? 0 : sc.camS));
  // (a stadium is lit from its masts: even over the track, fading into the stands)
  const y0 = (hz - Hv * 0.2) / sc.H, y1 = (hz + Hv * 0.12) / sc.H;
  rows(h, full, [[0, a], [at * 0.85, b], [at, mixed(c, WOODS, wood * 0.6)], [1, mixed(d, WOODS, wood)]], tr ? (t) => clamp((t - y0) / (y1 - y0), 0, 1) : null);
  fill(m);
  if (!tr) for (const p of pools(sc, A, hz)) pool(m, p, hz / A, (Hv * 0.22) / A);
  if (on.board) screen(m, on.board.map((v) => v / A));
  steps(m);
  return m;
}
/** the scoreboard's own light @param {ImageData} im @param {number[]} b */
function screen({ width: w, height: h, data: D }, [x0, y0, x1, y1]) {
  for (let y = Math.max(0, Math.round(y0)); y < Math.min(h, Math.round(y1)); y++) for (let x = Math.max(0, Math.round(x0)), o = (y * w + x) * 4; x < Math.min(w, Math.round(x1)); x++, o += 4) D[o] = D[o + 1] = D[o + 2] = 255;
}
/** the lamps' pools on the ground, in the light's pixels @param {Scene} sc @param {number} A @param {number} hz @returns {number[][]} */
function pools(sc, A, hz) {
  /** @type {number[][]} */ const P = [], v = sc.view === 'chase' ? sc.chase : null, all = lampsOf(sc.track);
  if (!v) {
    const k = sc.ppm, far = sc.W / 2 / k + 16;
    for (const { s } of all) if (Math.abs(s - sc.camS) < far) {
      const y0 = sc.ly(s, 0), y1 = sc.ly(s, sc.track.widthAt(clamp(s, 0, sc.track.D))); // (from the near edge of the way to the far one)
      P.push([sc.sx(s) / A, ((y0 + y1) / 2 - 0.8 * k) / A, (13 * k) / A, (6.4 * k + (y0 - y1) / 2) / A, 1]);
    }
    return P;
  }
  const cs = v.cs ?? 0;
  for (const { s, side } of all) {
    if (s < cs - 20 || s > cs + 230) continue;
    const q = v.spot(s), hw = v.hw(s), p = v.pt(q, side * (hw + 3) * 0.15);
    if (!p) continue;
    const flat = clamp((p.y - hz) / (sc.H * 0.6), 0.08, 0.34), fade = clamp(1.25 - (s - cs) / 230, 0.25, 1), near = Math.min(1, 60 / p.k + 0.55); // (right by the lens it is no brighter than elsewhere)
    P.push([p.x / A, (p.y - 0.8 * p.k) / A, (Math.max(13, hw + 7) * p.k) / A, Math.max(1, ((12 * flat + 2.2) * p.k) / A), fade * near]);
  }
  return P;
}

/** the glow around a lamp: strongest in its middle, nothing long before its edge @returns {HTMLCanvasElement} */
function glowPic() {
  const n = 48, cv = document.createElement('canvas'), [r, g, b] = GLOW.col;
  cv.width = cv.height = n;
  const c = /** @type {Ctx} */ (cv.getContext('2d')), im = c.createImageData(n, n), D = im.data;
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    const d = Math.min(1, Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2));
    D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = 255 * (1 - d) ** 2.4;
  }
  c.putImageData(im, 0, 0);
  return cv;
}
/** @type {HTMLCanvasElement | null} */ let PIC = null;
/** that glow, so many art pixels across, by how many @type {Map<number, HTMLCanvasElement>} */ const GLOWS = new Map();
/** @param {number} n */
function glowOf(n) {
  let cv = GLOWS.get(n);
  if (!cv) {
    if (GLOWS.size > 60) GLOWS.clear();
    cv = document.createElement('canvas'); cv.width = cv.height = n;
    /** @type {Ctx} */ (cv.getContext('2d')).drawImage((PIC ??= glowPic()), 0, 0, n, n);
    GLOWS.set(n, cv);
  }
  return cv;
}
/** The lamps themselves, as bright as by day, and their glow, on the page once the picture is: in its art pixels still. What shone in this frame is
 * done with. @param {Scene} sc @param {Ctx} out */
export function glows(sc, out) {
  const on = sc.shining, { heads, masts } = on, A = sc.artPx, k = sc.devDpr / A, dx = Math.round(sc.sub[0]), dy = Math.round(sc.sub[1]);
  if (sc.light.lamps && (heads.length || masts.length)) {
    out.save(); out.setTransform(A, 0, 0, A, dx, dy); out.globalCompositeOperation = 'screen'; out.imageSmoothingEnabled = false; // (a row of them far off no white wall)
    const at = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ by) => {
      const n = Math.round(2 * r * k), l = Math.round((x - r) * k), t = Math.round((y - r) * k);
      if (by > 0.02 && n > 0 && l < sc.W * k && t < sc.H * k && l + n > 0 && t + n > 0) { out.globalAlpha = by; out.drawImage(glowOf(n), l, t); }
    };
    for (const q of heads) {
      const bw = Math.max(2, Math.round(q.k * 1.5 * k)), bh = Math.max(1, Math.round(q.k * 0.55 * k));
      out.globalAlpha = 1; out.fillStyle = '#ece6cf'; out.fillRect(Math.round(q.x * k - bw / 2), Math.round(q.y * k - bh), bw, bh);
      at(q.x, q.y - bh / k / 2, GLOW.reach * q.k + 2 / k, GLOW.by * GLOW.seen(q.k));
    }
    for (const q of masts) at(q.x, q.y, q.k, GLOW.by);
    out.restore();
  }
  heads.length = masts.length = 0; on.board = null;
}

/** A lamp on its post, as it stands in the picture. @param {Ctx} ctx @param {Head} p its foot @param {Shining} on @param {number} a an art pixel */
export function lampPost(ctx, p, on, a) {
  const { k } = p, y = p.y - LAMP_H * k, w = Math.max(a, k * 0.16), bw = Math.max(2 * a, k * 1.5), bh = Math.max(a, k * 0.55);
  ctx.fillStyle = '#4a5064'; ctx.fillRect(p.x - w / 2, y, w, LAMP_H * k);
  ctx.fillStyle = '#fffbe8'; ctx.fillRect(p.x - bw / 2, y - bh, bw, bh);
  on.heads.push({ x: p.x, y, k });
}
/** the lamps, seen from the side: all of them across the way, so one is in the picture @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
export function sideLamps(sc, ctx, s0, s1) {
  for (const { s } of lampsOf(sc.track)) {
    if (s < s0 - GAP / 4 || s > s1 + GAP / 4) continue;
    lampPost(ctx, { x: sc.sx(s), y: sc.ly(s, sc.track.widthAt(clamp(s, 0, sc.track.D)) + 1.5), k: sc.ppm * 0.8 }, sc.shining, sc.artPx / sc.devDpr);
  }
}
