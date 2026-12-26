// A race's light (light.js) laid over its finished picture, before it goes on the page: morning's and evening's warm low sun,
// the mist at daybreak, and at night the dark with the lamps' pools of light in it. A small picture of light, a few art
// pixels to each of its own, in even steps like the rest, multiplied with what is there; the lamps' glow is added.
// By day nothing is done.
import { clamp, hexToRgb, lerp } from '../util.js';
import { GAP, LAMP_H, lampsOf } from './light.js';
import { sunIn } from './skyEase.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** a lamp's place on the picture (css pixels) and k pixels a meter there @typedef {{ x: number, y: number, k: number }} Head */
/** what shines in this frame: put in as it is drawn, so none that isn't @typedef {{ heads: Head[], masts: Head[], board: number[] | null }} Shining */
/** colors down the picture: how far down (0 to 1) and which @typedef {[number, number[]][]} Stops */

/** art pixels to one of the light's */ const Q = 3;
/** in how many steps */ const STEP = 255 / 28;
const LUT = [0, 0.5, 0.75, 0.25].map((b) => Uint8Array.from({ length: 256 }, (_, v) => Math.min(255, Math.floor(v / STEP + b) * STEP)));
const rgb = (/** @type {string} */ h) => hexToRgb(h);
const WARM = { morning: ['#fff2e2', '#ffe3bd', '#f4d9b8'].map(rgb), evening: ['#f6dce6', '#ffd3a2', '#e9c3ae'].map(rgb) };
/** with the sun behind cloud */ const DULL = { morning: rgb('#eef0f4'), evening: rgb('#c9cbdc') };
const DARK = { land: ['#1b2348', '#3a4472', '#5f6b98', '#7683b0'].map(rgb), track: ['#2a3154', '#5b6188', '#525e8c', '#6a77a6'].map(rgb) };
/** lighter under trees, where the lamps' light is thrown back: the runners between two of them */ const WOODS = rgb('#97a1c8');
const LAMP = [255, 238, 205], WASH = [0.95 * 185, 0.95 * 180, 0.95 * 160], MIST = [255, 228, 196];
/** a pool's light from its middle out: this much at 0.45 of its reach, none at the end */ const KNEE = 0.45, AT_KNEE = 0.8;

/** the small pictures, one of each for everything drawn here @type {Record<string, { cv: HTMLCanvasElement, c: Ctx, im: ImageData, key: string }>} */ const MAPS = {};
/** @param {string} name @param {number} w @param {number} h */
function map(name, w, h) {
  let m = MAPS[name];
  if (!m || m.im.width !== w || m.im.height !== h) {
    const cv = m?.cv ?? document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = /** @type {Ctx} */ (cv.getContext('2d', { willReadFrequently: true }));
    m = MAPS[name] = { cv, c, im: c.createImageData(w, h), key: '' };
  }
  return m;
}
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
/** laid over the picture @param {Ctx} out @param {number} A its pixels to one of the light's @param {HTMLCanvasElement} cv @param {GlobalCompositeOperation} how
 * @param {number} [y0] only these rows of it @param {number} [n] */
function put(out, A, cv, how, y0 = 0, n = cv.height) {
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
  out.imageSmoothingEnabled = true; out.imageSmoothingQuality = 'low'; out.globalCompositeOperation = how;
  out.drawImage(cv, 0, y0, cv.width, n, 0, y0 * A, cv.width * A, n * A); out.restore();
}

/**
 * The finished picture in its light, in art pixels still (a quarter of the work it is on the page): what goes on the page instead of it.
 * @param {Scene} sc @param {HTMLCanvasElement} img @param {number} k its pixels to an art pixel @returns {HTMLCanvasElement}
 */
export function lit(sc, img, k) {
  const { width: w, height: h } = img, n = Math.min(h, Math.ceil((sc.clipRow + 2) * k)); // (none of what the page covers)
  const cv = (sc.litCv ??= document.createElement('canvas'));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = /** @type {Ctx} */ (cv.getContext('2d', { alpha: false }));
  c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.globalAlpha = 1; c.globalCompositeOperation = 'copy';
  c.drawImage(img, 0, 0, w, n, 0, 0, w, n); c.globalCompositeOperation = 'source-over';
  lightOver(sc, c, k, n / k);
  return cv;
}

/** @param {Scene} sc @param {Ctx} out the picture @param {number} k its pixels to an art pixel @param {number} [rows] how many rows of art pixels of it show */
export function lightOver(sc, out, k, rows = Infinity) {
  const L = sc.light, on = sc.shining;
  if (L.hour !== 'day' && !sc.course.indoor) {
    const { W, H, artPx, devDpr } = sc, A = (artPx * Q) / devDpr, full = H / A, Hv = H - sc.insetBottom, v = sc.view === 'chase' ? sc.chase : null;
    const hz = v ? v.cyS - v.F * Math.tan(v.pitch) : sc.horizonY + Hv * 0.06; // the horizon, down the picture
    const o = { A, w: Math.ceil(W / A), h: Math.ceil(Math.min(full, rows / Q)), full, Hv, hz, px: Q * k };
    if (L.lamps) night(sc, out, o); else low(sc, out, o);
  }
  on.heads.length = on.masts.length = 0; on.board = null;
}
/** @typedef {{ A: number, w: number, h: number, full: number, Hv: number, hz: number, px: number }} Size A: css pixels to one of the light's; w, h: how many of those,
 * full: down to the foot of the page; hz: the horizon; px: the picture's pixels to one */
/** A low sun: gold where it reaches, cooler toward the feet; made again only as the horizon moves @param {Scene} sc @param {Ctx} out @param {Size} o */
function low(sc, out, { A, w, h, full, Hv, hz, px }) {
  const { hour, fog } = sc.light, k = /** @type {'morning' | 'evening'} */ (hour), ov = 0.7 * sunIn(sc.course.weather, sc.race.weather?.state().dark ?? 0);
  const m = map('light', w, h), at = clamp(Math.round((hz / A) * 4) / 4 / full, 0.05, 0.95), key = `${k}|${at}|${Math.round(ov * 64)}`;
  if (m.key !== key) {
    const [a, b, c] = WARM[k].map((x) => mixed(x, DULL[k], ov));
    rows(h, full, [[0, a], [at, b], [1, c]], null); fill(m.im); steps(m.im); m.c.putImageData(m.im, 0, 0); m.key = key;
  }
  put(out, px, m.cv, 'multiply');
  if (!(fog.low > 0.03)) return;
  // the mist, at the foot of the far trees
  const y0 = clamp(Math.floor((hz - Hv * 0.13) / A), 0, h - 1), y1 = clamp(Math.ceil((hz + Hv * 0.11) / A), y0 + 1, h), f = map('mist', w, h), D = f.im.data, was = `${y0}|${y1}|${hour}`;
  if (f.key !== was) {
    D.fill(0);
    for (let y = y0; y < y1; y++) {
      const t = (y + 0.5 - y0) / (y1 - y0), a = 127 * fog.low * (t < 0.55 ? t / 0.55 : (1 - t) / 0.45);
      for (let x = 0, q = y * w * 4; x < w; x++, q += 4) { D[q] = MIST[0]; D[q + 1] = MIST[1]; D[q + 2] = MIST[2]; D[q + 3] = a; }
    }
    steps(f.im); f.c.putImageData(f.im, 0, 0); f.key = was;
  }
  put(out, px, f.cv, 'source-over', y0, y1 - y0);
}

/** how much of the way ahead is under trees @param {Scene} sc @param {number} s */
function woodsBy(sc, s) {
  let n = 0;
  for (let i = 0; i < 16; i++) if (sc.inWoods(clamp(s + i * 4, 0, sc.track.D - 1))) n++;
  return n / 16;
}
/** The dark, but for where a lamp shines: what none reaches keeps enough light to run by. @param {Scene} sc @param {Ctx} out @param {Size} o */
function night(sc, out, { A, w, h, full, Hv, hz, px }) {
  const tr = !!sc.course.track, on = sc.shining, m = map('light', w, h), at = clamp(hz / sc.H, 0.05, 0.95), [a, b, c, d] = tr ? DARK.track : DARK.land;
  const wood = tr ? 0 : Math.max(sc.light.park, woodsBy(sc, sc.view === 'chase' ? sc.chase?.cs ?? 0 : sc.camS));
  // (a stadium is lit from its masts: even over the track, fading into the stands)
  const y0 = (hz - Hv * 0.2) / sc.H, y1 = (hz + Hv * 0.12) / sc.H;
  m.key = '';
  rows(h, full, [[0, a], [at * 0.85, b], [at, mixed(c, WOODS, wood * 0.6)], [1, mixed(d, WOODS, wood)]], tr ? (t) => clamp((t - y0) / (y1 - y0), 0, 1) : null);
  fill(m.im);
  if (!tr) for (const p of pools(sc, A, hz)) pool(m.im, p, hz / A, (Hv * 0.22) / A);
  if (on.board) screen(m.im, on.board.map((v) => v / A));
  steps(m.im); m.c.putImageData(m.im, 0, 0);
  put(out, px, m.cv, 'multiply');
  glows(sc, out, px / A);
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

/** a glow, in rings @param {number[]} col @returns {HTMLCanvasElement} */
function ring(col) {
  const n = 32, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const c = /** @type {Ctx} */ (cv.getContext('2d')), im = c.createImageData(n, n), D = im.data;
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
    D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = d >= 1 ? 0 : 255 * (d < KNEE ? 1 - (1 - AT_KNEE) * d / KNEE : AT_KNEE * (1 - d) / (1 - KNEE));
  }
  steps(im); c.putImageData(im, 0, 0);
  return cv;
}
/** @type {{ lamp: HTMLCanvasElement, mast: HTMLCanvasElement } | null} */ let RINGS = null;
/** the lamps themselves, as bright as by day, and their glow @param {Scene} sc @param {Ctx} out @param {number} k its pixels to a css pixel */
function glows(sc, out, k) {
  const { heads, masts, board } = sc.shining, R = (RINGS ??= { lamp: ring([255, 240, 200]), mast: ring([235, 240, 255]) }), a = sc.artPx / sc.devDpr, side = sc.view !== 'chase';
  if (!heads.length && !masts.length && !board) return;
  const sn = (/** @type {number} */ x) => Math.round(x / a) * a;
  out.save(); out.setTransform(k, 0, 0, k, 0, 0); out.globalCompositeOperation = 'screen'; out.imageSmoothingEnabled = true; // (a row of them far off no white wall)
  const at = (/** @type {HTMLCanvasElement} */ cv, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ by) => { out.globalAlpha = by; out.drawImage(cv, sn(x - r), sn(y - r), sn(2 * r), sn(2 * r)); };
  for (const q of heads) {
    const r = Math.min(sc.W, (side ? 2.6 : 5.5) * q.k + 3 * a * Q), bw = Math.max(2 * a, sn(q.k * 1.5)), bh = Math.max(a, sn(q.k * 0.55));
    out.globalAlpha = 1; out.fillStyle = '#ece6cf'; out.fillRect(sn(q.x - bw / 2), sn(q.y - bh), bw, bh);
    at(R.lamp, q.x, q.y, r, side ? 0.45 : 0.5 * clamp(q.k / 24, 0.12, 1));
  }
  for (const q of masts) at(R.mast, q.x, q.y, q.k, 0.75);
  out.restore();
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
