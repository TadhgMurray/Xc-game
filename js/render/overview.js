// Course map and elevation profile, for the race HUD and the course atlas.

import { clamp, mix } from '../util.js';
import { ovalOf, mapOval, ovalPoint, trackWidth, ovalSections } from '../data/oval.js';
import { PHOTO_MAPS } from '../data/photoMaps.js';
import { OWN } from '../data/courses.js';

const AERIAL_IDS = new Set(['mtsac', 'lavern']);
/** @type {typeof import('../data/aerials.js') | null} */
let aerialMod = null;
/** @type {Promise<void> | null} */
let aerialModP = null;
/** the photographs fetched, again run once they are here @param {() => void} [again] */
function loadAerials(again) {
  if (aerialMod) return aerialMod;
  if (!aerialModP) aerialModP = import('../data/aerials.js').then((m) => { aerialMod = m; }).catch(() => {});
  if (again) aerialModP.then(() => { if (aerialMod) again(); });
  return null;
}

/** @typedef {number[]} Pt  [x, y] */
/** @typedef {{ pts: Pt[], cum: number[], len: number }} Path */
/** @typedef {{ n: number, x0: number, y0: number, x1: number, y1: number, z: number[] }} Grid */
/** @typedef {{ at?: number[], dir: number, dist: number, name?: string, kind: string }} Mark */
/**
 * @typedef {object} MapCourse
 * @property {object} [route]  one race's real route (sim/route.js): its map goes from the start to the finish
 * @property {string} id
 * @property {number} lap
 * @property {number[][]} map  points in map units (0-100)
 * @property {number[][]} elev  [lap meters, height] keypoints
 * @property {Array<[number, number, string, string, number]>} s  sections: start, end, name, terrain, width
 * @property {boolean} [track]
 * @property {{ type: string, at: number, len?: number }[]} [features]
 * @property {Mark[]} [landmarks]
 * @property {Grid} [grid]
 * @property {number[][]} [stands]  [p0, p1, depth, height] in lap meters
 * @property {{ grass?: string }} [theme]
 * @property {string} [surface]
 * @property {import('../sim/types.js').Course['oval']} [oval]
 */
/** @typedef {import('../sim/race.js').Race} Race */
/** @typedef {Race['runners'][number]} Runner */
/**
 * @typedef {object} MapOpts
 * @property {Race} [race]  draws the minimap with the field on it
 * @property {boolean} [labels]  the atlas: section names, landmarks, km markers
 * @property {unknown} [highlightTeam]
 * @property {string} [labelHalo]
 * @property {string} [labelInk]
 * @property {string} [casing]  accepted, not used
 * @property {boolean} [thick]  accepted, not used
 * @property {import('../sim/coachSpot.js').Coach} [coach]  a coach on the course: the spots, and where the coach is
 * @property {Flag[]} [plan]  the flags of a planned race (js/game/racePlan.js)
 */
/** @typedef {{ P: (p: Pt) => Pt, at?: (pos: number, lane?: number) => Pt }} Placer */
/** @typedef {CanvasRenderingContext2D} Ctx */

const TAU = Math.PI * 2;

/** size the backing store to the canvas box (at most 2x) @param {HTMLCanvasElement} cv */
export function setupCanvas(cv) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
  const w = Math.round(W * dpr), h = Math.round(H * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const ctx = /** @type {Ctx} */ (cv.getContext('2d'));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W, H };
}

/** a Catmull-Rom curve through the points, with its running length @param {Pt[]} pts @param {number} [seg] */
export function smoothPath(pts, seg = 10) {
  /** @type {Pt[]} */ const out = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    /** @param {number} d @param {number} t */
    const c = (d, t) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * (t * t)
      + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * (t * t * t));
    for (let k = 0; k < seg; k++) out.push([c(0, k / seg), c(1, k / seg)]);
  }
  out.push(pts[n - 1]);
  const cum = [0];
  for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0],
    out[i][1] - out[i - 1][1]));
  return { pts: out, cum, len: cum[cum.length - 1] };
}

/** the point a fraction of the way along a path @param {Path} path @param {number} frac @returns {Pt} */
export function pointAt(path, frac) {
  const d = clamp(frac, 0, 1) * path.len, { cum, pts } = path;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m; else hi = m; }
  const t = (d - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
}

/** @type {WeakMap<object, Path>} */
const pathCache = new WeakMap();
/** the course line, smoothed (cached) @param {{ map: number[][], route?: object }} course */
export function coursePath(course) {
  let p = pathCache.get(course);
  if (!p) pathCache.set(course, (p = smoothPath(course.map, course.route ? 1 : 10))); // (a real route's is every 5 m already)
  return p;
}

/** @type {Record<string, string | undefined>} */
const SURF = { grass: '#6f9a45', dirt: '#b38a5c', woods: '#556b3a', mud: '#5b4330', paved: '#8a8a8a', gravel: '#a39a8a',
  sand: '#d8c39a', track: '#b5523b' };

/** height at s from [s, m] keypoints, eased between them @param {number[][]} e @param {number} s */
function elevAt(e, s) {
  const k = e.findIndex((p, i) => i < e.length - 1 && s >= p[0] && s <= e[i + 1][0]);
  if (k < 0) return e[e.length - 1][1];
  const t = (s - e[k][0]) / ((e[k + 1][0] - e[k][0]) || 1), u = t * t * (3 - 2 * t);
  return e[k][1] + (e[k + 1][1] - e[k][1]) * (t * 0.35 + u * 0.65);
}

/** bilinear sample of a w x h grid @param {ArrayLike<number>} z @param {number} w @param {number} h @param {number} u
 * @param {number} v */
function bilerp(z, w, h, u, v) {
  u = clamp(u, 0, w - 1.001); v = clamp(v, 0, h - 1.001);
  const iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
  /** @param {number} a @param {number} b */
  const Z = (a, b) => z[b * w + a];
  return (Z(iu, iv) * (1 - fu) + Z(iu + 1, iv) * fu) * (1 - fv) + (Z(iu, iv + 1) * (1 - fu) + Z(iu + 1,
    iv + 1) * fu) * fv;
}

/** a course's real elevation grid as a height function @param {Grid} g */
const gridHeight = (g) => /** @param {number} x @param {number} y */ (x, y) =>
  bilerp(g.z, g.n, g.n, ((x - g.x0) / (g.x1 - g.x0)) * (g.n - 1), ((y - g.y0) / (g.y1 - g.y0)) * (g.n - 1));

/** heights spread out from the course line (inverse distance) @param {MapCourse} course */
function spreadHeight(course) {
  const path = coursePath(course), /** @type {number[][]} */ smp = [];
  for (let k = 0; k < 160; k++) { const f = k / 160, [x, y] = pointAt(path, f); smp.push([x, y, elevAt(course.elev,
    f * course.lap)]); }
  const lo = Math.min(...smp.map((q) => q[2]));
  return /** @param {number} x @param {number} y */ (x, y) => {
    let ws = 0, zs = 0, dmin = Infinity;
    for (const q of smp) { const d2 = (q[0] - x) ** 2 + (q[1] - y) ** 2 + 4, w = 1 / (d2 * d2); ws += w;
      zs += w * q[2]; dmin = Math.min(dmin, d2); }
    // far from the course, settle toward the lowest ground rather than inventing hills
    const far = clamp((Math.sqrt(dmin) - 10) / 30, 0, 1);
    return (zs / ws) * (1 - far * 0.6) + lo * far * 0.6;
  };
}

/** @typedef {{ z: Float32Array, lo: number, hi: number, x0: number, x1: number, y0: number, y1: number, GX: number, GY:
 * number }} Field */
// A height field over the part of the map the canvas shows (dom: [x0, y0, x1, y1] in map units), for
// contours and hill shading: from the course's real elevation grid where it has one (course.grid,
// in map units), else spread out from the course line, so wide thumbnails get terrain to their edges.
/** @type {WeakMap<object, Map<string, Field>>} */
const fieldCache = new WeakMap();
/** @param {MapCourse} course @param {number[]} dom */
function heightField(course, dom) {
  const x0 = Math.floor(dom[0]), y0 = Math.floor(dom[1]), x1 = Math.ceil(dom[2]), y1 = Math.ceil(dom[3]);
  const key = `${x0},${y0},${x1},${y1}`;
  let per = fieldCache.get(course);
  if (!per) fieldCache.set(course, (per = new Map()));
  const hit = per.get(key);
  if (hit) return hit;
  const GX = clamp(Math.round((56 * (x1 - x0)) / 116), 24, 160), GY = clamp(Math.round((56 * (y1 - y0)) / 116), 24,
    160);
  const height = course.grid ? gridHeight(course.grid) : spreadHeight(course), z = new Float32Array(GX * GY);
  // the lowest and highest ground near the course (not the far corners of a wide canvas)
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
    const x = x0 + ((x1 - x0) * i) / (GX - 1), y = y0 + ((y1 - y0) * j) / (GY - 1), o = j * GX + i;
    z[o] = height(x, y);
    if (x >= -8 && x <= 108 && y >= -8 && y <= 108) { lo = Math.min(lo, z[o]); hi = Math.max(hi, z[o]); }
  }
  if (!(hi >= lo)) for (const v of z) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const out = { z, lo, hi, x0, x1, y0, y1, GX, GY };
  per.set(key, out);
  return out;
}

const EDGES = [[0, 1], [1, 2], [3, 2], [0, 3]];
/** marching squares: segments where the field crosses level c @param {Field} F @param {number} c @param {(a: Pt, b: Pt)
 * => void} emit */
function contour(F, c, emit) {
  const { z, GX, GY } = F;
  for (let j = 0; j < GY - 1; j++) for (let i = 0; i < GX - 1; i++) {
    const v = [z[j * GX + i], z[j * GX + i + 1], z[(j + 1) * GX + i + 1], z[(j + 1) * GX + i]];
    const at = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], pts = [];
    for (const [p, q] of EDGES) {
      if ((v[p] < c) === (v[q] < c)) continue;
      const t = (c - v[p]) / (v[q] - v[p]);
      pts.push([at[p][0] + (at[q][0] - at[p][0]) * t, at[p][1] + (at[q][1] - at[p][1]) * t]);
    }
    if (pts.length >= 2) emit(pts[0], pts[1]);
    if (pts.length === 4) emit(pts[2], pts[3]);
  }
}

/** begin a path through points 0..n @param {Ctx} ctx @param {number} n @param {(i: number) => Pt} f */
function trace(ctx, n, f) {
  ctx.beginPath();
  for (let i = 0; i <= n; i++) { const [x, y] = f(i); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
}
/** a filled-and-edged circle @param {Ctx} ctx @param {number} x @param {number} y @param {number} r */
function dot(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }

const OPEN = '#f2e7a6', FOREST = '#cfe3b4', THICK = '#9fc98a', WATER = '#8fc6e6', MAG = '#c2186b';

// --- the stadium, for track venues ---------------------------------------------------
// The oval in map units (course.map): straights 48.08 long, bends of radius 20.96 about
// (25.96, 50) and (74.04, 50), so 1 m = 0.5697 units. Lap position 0 is the finish line at
// the end of the home straight (bottom right); the race runs counterclockwise from there.
// `off` is meters-in-map-units outward from the measured line. Returns [x, y, nx, ny].
const OV = mapOval(ovalOf(null));
/** @param {number} pos @param {number} [off] @param {ReturnType<typeof mapOval>} [ov] */
export const ovalAt = (pos, off = 0, ov = OV) => ovalPoint(ov, pos, off);

// A stadium from above: the oval in its surface color with lane lines, the infield, and the
// stands, framed on the oval with the stands running off the edges of a small canvas.
/** @param {Ctx} ctx @param {number} W @param {number} H @param {MapCourse} course @param {boolean} mini @returns
 * {Placer} */
function paintStadium(ctx, W, H, course, mini) {
  const g = ovalOf(course), O = mapOval(g), tw = trackWidth(g), L = g.lap, k = O.k;
  const inner = -0.3 * k, outer = inner + tw * k, apron = outer + 2.2 * k, m = mini ? 1.5 : 6, pad = mini ? 2 : 0;
  const bx0 = O.cx0 - O.r - apron - m, bx1 = O.cx1 + O.r + apron + m, by0 = O.cy - O.r - apron - m,
    by1 = O.cy + O.r + apron + m;
  const sc = Math.min((W - pad * 2) / (bx1 - bx0), (H - pad * 2) / (by1 - by0));
  const ox = W / 2 - ((bx0 + bx1) / 2) * sc, oy = H / 2 - ((by0 + by1) / 2) * sc;
  /** @param {Pt} p @returns {Pt} */
  const P = (p) => [ox + p[0] * sc, oy + p[1] * sc];
  /** @param {number} pos @param {number} off */
  const on = (pos, off) => P(ovalPoint(O, pos, off));
  /** @param {number} off */
  const ring = (off) => { trace(ctx, 199, (i) => on((i * L) / 200, off)); ctx.closePath(); };
  const grass = course.theme?.grass ?? '#4f8a3c';
  if (!mini) { ctx.fillStyle = mix(grass, '#d9d6cb', 0.72); ctx.fillRect(0, 0, W, H); }
  paintStands(ctx, course.stands ?? [], [on, apron + 1.5 * k, k], mini);
  // apron, track, infield (mown in stripes on the big map)
  if (!mini) {
    ring(apron); ctx.fillStyle = '#e7e4da'; ctx.fill();
  }
  ring(outer); ctx.fillStyle = course.surface ?? '#a8452f'; ctx.fill();
  ring(inner); ctx.fillStyle = grass; ctx.fill();
  if (!mini) {
    ctx.save(); ring(inner); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let x = O.cx0 - O.r, i = 0; x < O.cx1 + O.r; x += 6, i++) if (i % 2) ctx.fillRect(P([x, 0])[0], 0, 6 * sc, H);
    ctx.restore();
  }
  laneLines(ctx, ring, [inner, outer, g.laneW * k], [g.lanes, sc, mini ? 1 : 0]);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = mini ? 1.4 : 2; trace(ctx, 1, (i) => on(0, i ? outer : inner));
    ctx.stroke();
  return { P, at: (pos, l = 0.6) => on(pos, inner + clamp(l, 0, tw) * k) };
}

// lane lines: every lane when there is room, else just the edges
/** @param {Ctx} ctx @param {(off: number) => void} ring @param {number[]} offs inner, outer, lane width
 *  @param {number[]} k lanes, pixels per map unit, 1 on the minimap */
function laneLines(ctx, ring, [inner, outer, lw], [lanes, sc, mini]) {
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = mini ? 0.7 : 1;
  ring(inner); ctx.stroke(); ring(outer); ctx.stroke();
  if (lw * sc < 1 || mini) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = clamp(lw * sc * 0.35, 0.5, 0.8);
  for (let i = 1; i < lanes; i++) { ring(inner + i * lw); ctx.stroke(); }
}

// stands: concrete tiers, darker the higher they rise, with a line per few rows and a roof edge
/** @param {Ctx} ctx @param {number[][]} stands @param {[(pos: number, off: number) => Pt, number, number]} frame
 *  placer, first row's offset, map units a meter @param {boolean} mini */
function paintStands(ctx, stands, [on, o0, k], mini) {
  /** @param {number} p0 @param {number} p1 @param {number} a @param {number} b */
  const band = (p0, p1, a, b) => {
    const n = Math.max(2, Math.ceil((p1 - p0) / 4));
    trace(ctx, 2 * n + 1, (i) => (i <= n ? on(p0 + ((p1 - p0) * i) / n, a) : on(p0 + ((p1 - p0) * (2 * n + 1 - i)) / n,
      b)));
    ctx.closePath();
  };
  for (const [p0, p1, depth, height] of stands) {
    const o1 = o0 + depth * k;
    band(p0, p1, o0, o1); ctx.fillStyle = mix('#8b9098', '#4d535c', clamp((height - 10) / 14, 0, 1)); ctx.fill();
    if (mini) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.8;
    for (let d = 3; d < depth - 1; d += 3) { band(p0 + 0.01, p1 - 0.01, o0 + d * k, o0 + d * k); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.2; band(p0, p1, o0, o1); ctx.stroke();
  }
}

/**
 * What the cross-country map painters share.
 * @typedef {object} Sheet
 * @property {Ctx} ctx
 * @property {number} W
 * @property {number} H
 * @property {MapCourse} course
 * @property {Path} path
 * @property {number} sc  pixels per map unit
 * @property {number} ox
 * @property {number} oy
 * @property {(p: Pt) => Pt} P
 * @property {(s: number) => Pt} at  the point at a lap distance
 * @property {(s0: number, s1: number, n?: number) => void} line  a path along the course
 * @property {boolean} full  the atlas
 * @property {boolean} mini  the race minimap
 * @property {number} thick  the course line's width
 * @property {number[][]} boxes  placed symbols and labels, for labels to keep clear of
 */

// ground: runnable forest, with open land and thicker wood along the course, and water
/** @param {Sheet} m */
function paintGround({ ctx, W, H, course, sc, at, line, full }) {
  ctx.fillStyle = FOREST; ctx.fillRect(0, 0, W, H);
  for (const x of course.s) {
    const t = x[3], open = t === 'grass' || t === 'sand' || t === 'paved' || (t === 'mud' && x[4] > 6);
    let col = t === 'woods' ? THICK : '#e4e7b0';
    if (open) col = OPEN;
    ctx.strokeStyle = col;
    ctx.lineWidth = (open ? Math.max(14, x[4] * 0.9) : 9) * sc * (full ? 1 : 1.2);
    line(x[0], x[1]); ctx.stroke();
  }
  for (const f of course.features ?? []) {
    if (f.type !== 'water') continue;
    const [x, y] = at(f.at + (f.len ?? 15) / 2);
    ctx.fillStyle = WATER; ctx.beginPath(); ctx.ellipse(x, y, 3.2 * sc, 2.2 * sc, 0, 0, TAU); ctx.fill();
  }
}

// hill shading at twice the field's resolution, light from the north-west (flat ground untouched,
// shadows light and warm), and contours with every fifth one an index line
/** @param {Sheet} m */
function paintHills({ ctx, W, H, course, path, sc, ox, oy, full }) {
  const F = heightField(course, [-ox / sc - 2, -oy / sc - 2, (W - ox) / sc + 2, (H - oy) / sc + 2]),
    range = F.hi - F.lo;
  if (!(range > 2)) return;
  const { GX, GY } = F, cw = F.x1 - F.x0, ch = F.y1 - F.y0;
  /** @param {number} i */
  const toX = (i) => ox + (F.x0 + (cw * i) / (GX - 1)) * sc;
  /** @param {number} j */
  const toY = (j) => oy + (F.y0 + (ch * j) / (GY - 1)) * sc;
  const K = 2, SX = (GX - 1) * K + 1, SY = (GY - 1) * K + 1, shade = document.createElement('canvas');
  shade.width = SX; shade.height = SY;
  const sx = /** @type {Ctx} */ (shade.getContext('2d')), img = sx.createImageData(SX, SY), px = img.data;
  const mpu = course.lap / path.len, cx = (cw / (SX - 1)) * mpu, cy = (ch / (SY - 1)) * mpu, ex = clamp(40 / range, 3,
    12);
  /** @param {number} u @param {number} v */
  const zb = (u, v) => bilerp(F.z, GX, GY, u / K, v / K);
  for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) {
    const dx = ((zb(i + 1, j) - zb(i - 1, j)) / (2 * cx)) * ex, dy = ((zb(i, j + 1) - zb(i, j - 1)) / (2 * cy)) * ex;
    const lit = clamp((dx * 0.7 + dy * 0.7 + 1) / Math.sqrt(dx * dx + dy * dy + 1) - 1, -0.45, 0.4),
      o = (j * SX + i) * 4;
    px.set(lit > 0 ? [255, 252, 238, lit * (full ? 150 : 120)] : [96, 92, 52, -lit * (full ? 95 : 75)], o);
  }
  sx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(shade, toX(0), toY(0), toX(GX - 1) - toX(0), toY(GY - 1) - toY(0));
  const step = [1, 2, 2.5, 5, 10, 20, 25, 50].find((v) => range / v <= (full ? 9 : 6)) ?? 50;
  for (let c = Math.ceil(F.lo / step) * step; c <= F.hi; c += step) {
    const index = Math.round(c / step) % 5 === 0;
    ctx.strokeStyle = `rgba(176,104,48,${index ? 0.75 : 0.5})`; ctx.lineWidth = (index ? 1.4 : 0.8) * (full ? 1 : 0.8);
    ctx.beginPath();
    contour(F, c, (a, b) => { ctx.moveTo(toX(a[0]), toY(a[1])); ctx.lineTo(toX(b[0]), toY(b[1])); });
    ctx.stroke();
  }
}

// the course: a magenta overprint as on an orienteering map, with bridges, section nodes (atlas)
// and direction arrows
/** @param {Sheet} m */
function paintRoute(m) {
  const { ctx, course, line, mini, thick } = m, aerial = fromAir(course.id);
  ctx.strokeStyle = mini || aerial ? 'rgba(30,20,10,0.6)' : 'rgba(255,255,255,0.9)'; ctx.lineWidth = thick + (mini ? 2.5 : 3);
  line(0, course.lap); ctx.stroke();
  for (const x of course.s) {
    ctx.strokeStyle = aerial ? '#f5a428' : mini ? (SURF[x[3]] ?? '#9ab') : MAG; ctx.lineWidth = thick;
    if (!mini && (x[3] === 'paved' || x[3] === 'gravel')) ctx.setLineDash([thick * 1.6, thick * 1.1]);
    line(x[0], x[1]); ctx.stroke(); ctx.setLineDash([]);
  }
  if (mini) return;
  paintBridges(m);
  paintArrows(m);
}

/** bridges: a pair of rails either side of the line @param {Sheet} m */
function paintBridges({ ctx, course, at, thick }) {
  for (const f of course.features ?? []) {
    if (f.type !== 'bridge') continue;
    const h = (f.len ?? 20) / 2, [x0, y0] = at(f.at - h), [x1, y1] = at(f.at + h);
    const L = Math.hypot(x1 - x0, y1 - y0) || 1, o = thick + 2.5, nx = (-(y1 - y0) / L) * o, ny = ((x1 - x0) / L) * o;
    ctx.strokeStyle = '#222'; ctx.lineWidth = 1.4;
    for (const g of [-1, 1]) { trace(ctx, 1, (i) => (i ? [x1 + nx * g, y1 + ny * g] : [x0 + nx * g, y0 + ny * g]));
      ctx.stroke(); }
  }
}

/** @param {Sheet} m */
function paintArrows({ ctx, course, at, full, thick }) {
  // section boundaries (atlas): small nodes on the line, not white ticks that read as gaps
  if (full) {
    for (const x of course.s) {
      if (x[0] <= 0) continue;
      const [bx, by] = at(x[0]);
      ctx.fillStyle = MAG; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3;
      dot(ctx, bx, by, thick * 0.6 + 1.2); ctx.fill(); ctx.stroke();
    }
  }
  // direction arrows: solid magenta heads with a fine white edge, so they read as arrows
  const n = full ? 9 : 5, r = full ? 7.5 : 5;
  for (let k = 0; k < n; k++) {
    const s = ((k + 0.5) / n) * course.lap, [x, y] = at(s), [x2, y2] = at(s + 6), a = Math.atan2(y2 - y, x2 - x);
    /** @param {number} da @param {number} d */
    const pt = (da, d) => [x + Math.cos(a + da) * d, y + Math.sin(a + da) * d];
    ctx.fillStyle = MAG; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.1;
    trace(ctx, 3, (i) => [pt(0, r), pt(-0.62, -r * 0.9), pt(0, -r * 0.35), pt(0.62, -r * 0.9)][i]);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

// km markers (atlas), the start (a triangle pointing the way) and finish (a double circle)
/** @param {Sheet} m */
function paintMarks({ ctx, course, at, full, mini, boxes }) {
  if (full) {
    ctx.font = '700 10px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (course.route) paintKms(ctx, course, at, boxes);
    else for (let k = 1000; k < course.lap - 150; k += 1000) {
      const [x, y] = at(k);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = MAG; ctx.lineWidth = 1.6; dot(ctx, x, y, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = MAG; ctx.fillText(`${k / 1000}K`, x, y + 0.5);
      boxes.push([x - 9, y - 9, x + 9, y + 9]);
    }
  }
  const [sx0, sy0] = at(0), [sx1, sy1] = at(12), a = Math.atan2(sy1 - sy0, sx1 - sx0);
  const r = [6.5, 5, 9][full ? 2 : Number(mini)];
  ctx.strokeStyle = mini ? '#fff' : MAG; ctx.lineWidth = full ? 2.2 : 1.8;
  trace(ctx, 2, (k) => [sx0 + Math.cos(a + (k * TAU) / 3) * r, sy0 + Math.sin(a + (k * TAU) / 3) * r]);
  ctx.closePath(); ctx.stroke();
  // (a real route finishes where it does, not back at its start)
  const [fx, fy] = course.route ? at(course.lap) : [sx0, sy0];
  if (!mini || course.route) for (const rr of [r * 0.55, r * 0.85]) { dot(ctx, fx, fy, rr); ctx.stroke(); }
  boxes.push([sx0 - r, sy0 - r, sx0 + r, sy0 + r]);
  if (course.route) boxes.push([fx - r, fy - r, fx + r, fy + r]);
}

/** a real route's km markers: those that come at the same place, on another time past it, on one board
 * @param {Ctx} ctx @param {MapCourse} course @param {(s: number) => Pt} at @param {number[][]} boxes */
function paintKms(ctx, course, at, boxes) {
  /** @type {{ x: number, y: number, k: number[] }[]} */ const signs = [];
  for (let k = 1; k * 1000 < course.lap - 150; k++) {
    const [x, y] = at(k * 1000), by = signs.find((g) => Math.hypot(g.x - x, g.y - y) < 17);
    if (by) by.k.push(k); else signs.push({ x, y, k: [k] });
  }
  for (const { x, y, k } of signs) {
    const t = `${k.join(', ')}K`, w = Math.max(8, ctx.measureText(t).width / 2 + 5);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = MAG; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(x - w, y - 8, w * 2, 16, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = MAG; ctx.fillText(t, x, y + 0.5);
    boxes.push([x - w - 1, y - 9, x + w + 1, y + 9]);
  }
}

/** @type {Record<string, string | undefined>} */
const LM_NAMES = { house: 'Manor house', stadium: 'Stadium', ctower: 'California Tower', london: 'City of London',
  arthur: "Arthur's Seat", barn: 'Farm', pits: 'Pit buildings', church: 'Church' };

/** label placement tests against the route, the labels so far and the canvas edge @param {Sheet} m */
function clearance({ W, H, course, path, at, thick, boxes }) {
  const /** @type {Pt[]} */ route = [], n = Math.ceil(path.len * 1.2), clear = thick / 2 + 2.5;
  for (let k = 0; k <= n; k++) route.push(at((k / n) * course.lap));
  /** @param {number[]} b */
  const ok = (b) => b[0] >= 2 && b[2] <= W - 2 && b[1] >= 2 && b[3] <= H - 2
    && !boxes.some((o) => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]));
  /** @param {number[]} b */
  const free = (b) => ok(b) && !route.some(([x,
    y]) => x > b[0] - clear && x < b[2] + clear && y > b[1] - clear && y < b[3] + clear);
  return { ok, free };
}

/** text with a halo @param {Ctx} ctx @param {string} text @param {number} x @param {number} y
 *  @param {[string, string, number]} ink fill, halo, halo width */
function halo(ctx, text, x, y, [fill, edge, w]) {
  ctx.textAlign = 'left'; ctx.lineWidth = w; ctx.strokeStyle = edge; ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

// landmarks (atlas): a square, or an arrow at the edge pointing off the map, named on a clear side
/** @param {Sheet} m */
function paintLandmarks(m) {
  const { ctx, W, H, course, path, P, boxes } = m, { ok, free } = clearance(m), kmu = course.lap / path.len;
  ctx.font = 'italic 600 11px Barlow, sans-serif'; ctx.textBaseline = 'middle';
  for (const lm of course.landmarks ?? []) {
    const b = (lm.dir * Math.PI) / 180, [mx, my] = lm.at ?? [50 + (Math.sin(b) * lm.dist) / kmu,
      50 - (Math.cos(b) * lm.dist) / kmu];
    const name = lm.name ?? LM_NAMES[lm.kind] ?? lm.kind, [x, y] = lmSymbol(ctx, P([mx, my]), W, H);
    const tw = ctx.measureText(name).width, right = x <= W * 0.6;
    const spots = [[right ? x + 9 : x - 9 - tw, y], [right ? x - 9 - tw : x + 9, y], [x - tw / 2, y - 13], [x - tw / 2,
      y + 13]]
      .map(([tx, ty]) => ({ tx, ty, box: [tx - 2, ty - 8, tx + tw + 2, ty + 8] }));
    const sp = spots.find((o) => free(o.box)) ?? spots.find((o) => ok(o.box)) ?? spots[0];
    halo(ctx, name, sp.tx, sp.ty, ['#333', 'rgba(255,255,255,0.85)', 3]);
    boxes.push(sp.box, [x - 5, y - 5, x + 5, y + 5]);
  }
}

/** a landmark's square, or an arrow at the edge pointing off the map; returns where it went
 *  @param {Ctx} ctx @param {Pt} p @param {number} W @param {number} H @returns {Pt} */
function lmSymbol(ctx, [px, py], W, H) {
  ctx.fillStyle = '#3b3b3b';
  if (px >= 8 && px <= W - 8 && py >= 8 && py <= H - 8) { ctx.fillRect(px - 3.5, py - 3.5, 7, 7); return [px, py]; }
  const x = clamp(px, 14, W - 14), y = clamp(py, 14, H - 14);
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(py - y, px - x));
  trace(ctx, 2, (i) => [[7, 0], [-4, -5], [-4, 5]][i]); ctx.fill(); ctx.restore();
  return [x, y];
}

/** places for a section's name along it and out from the line on either side, nearest first
 *  @param {(s: number) => Pt} at @param {number} s0 @param {number} len @param {number} tw */
function nameSpots(at, s0, len, tw) {
  const cands = [];
  for (const d of [9, 14, 20, 28, 38, 50]) for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) for (const sgn of [1, -1]) {
    const s = s0 + len * f, [cx, cy] = at(s), [qx, qy] = at(s + Math.min(8, len * 0.1));
    const L = Math.hypot(qx - cx, qy - cy) || 1, nx = (-(qy - cy) / L) * sgn, ny = ((qx - cx) / L) * sgn;
    const px = cx + nx * d, py = cy + ny * d, mid = Math.abs(nx) < 0.35;
    // anchor the label's near edge at the offset point, on the side the normal points to
    let bx = nx > 0 ? px : px - tw;
    if (mid) bx = px - tw / 2;
    const by = mid ? py + ny * 7 : py;
    cands.push({ d, cx, cy, bx, by, box: [bx - 2, by - 8, bx + tw + 2, by + 8] });
  }
  return cands;
}

// section names (atlas): try spots along the section and outward from the line on either side, nearest
// first, and take the first clear of the route and every label placed; a name pushed well away from its
// section gets a leader line back to it
/** @param {Sheet} m @param {MapOpts} opts */
function paintSectionNames(m, opts) {
  const { ctx, course, at, thick, boxes } = m, { ok, free } = clearance(m), seen = new Set();
  ctx.font = '600 12px Barlow, sans-serif';
  for (const [s0, s1, name] of course.s) {
    if (seen.has(name)) continue;
    const cands = nameSpots(at, s0, s1 - s0, ctx.measureText(name).width);
    const pick = cands.find((c) => free(c.box)) ?? cands.find((c) => c.d <= 14 && ok(c.box));
    if (!pick) continue;
    boxes.push(pick.box); seen.add(name);
    const { cx, cy, box } = pick;
    if (pick.d > 20) {
      const ex = clamp(cx, box[0], box[2]), ey = clamp(cy, box[1] + 3, box[3] - 3), dl = (Math.hypot(ex - cx,
        ey - cy) || 1) / (thick / 2 + 2);
      ctx.strokeStyle = 'rgba(40,40,40,0.55)'; ctx.lineWidth = 1;
      trace(ctx, 1, (i) => (i ? [ex, ey] : [cx + (ex - cx) / dl, cy + (ey - cy) / dl])); ctx.stroke();
    }
    halo(ctx, name, pick.bx, pick.by, [opts.labelInk ?? '#1a1a1a', opts.labelHalo ?? 'rgba(255,255,255,0.92)', 4]);
  }
}

// --- a venue from above, in pixels (Mt. SAC) -----------------------------------------------
// Each cell of the aerial grid one pixel of art: every kind of ground in a few shades, trees and
// roofs lit from the north-west with a shadow to the south-east, the fields mown in stripes and
// the hills dotted with scrub. Drawn under the route at the map's scale, unsmoothed.
/** @type {Record<string, string[]>} */
const AER_PAL = {
  dry: ['#c7ab6c', '#bfa264', '#b69a5e', '#cdb478'], lawn: ['#6f9a45', '#7ba54e'], tree: ['#3f5f2c', '#4c6e34', '#5d7f3e',
    '#2f4a22'],
  asphalt: ['#5d5f63', '#64666a', '#585a5e'], roof: ['#c9c8c3', '#bdbcb7', '#a9a8a3', '#dcdbd6'], concrete: ['#d8d4c6',
    '#cfcbbd'],
  water: ['#4fa9d8', '#6bbbe2'], track: ['#b8503e', '#c25a46'], sand: ['#d6c08e', '#cdb684'],
};
/** a steady hash of a cell, 0..1 @param {number} i @param {number} j @param {number} k */
const cellHash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** @type {Map<string, HTMLCanvasElement>} */
const aerialArt = new Map();
/** the aerial's art, one pixel a cell (cached) @param {string} id */
function aerialCanvas(id) {
  const hit = aerialArt.get(id);
  if (hit) return hit;
  const mod = aerialMod;
  if (!mod) return null;
  const a = mod.AERIALS[id], { w, h } = a, g = mod.aerialCells(a), kinds = Object.keys(AER_PAL);
  const order = ['dry', 'lawn', 'tree', 'asphalt', 'roof', 'concrete', 'water', 'track', 'sand'];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = /** @type {Ctx} */ (cv.getContext('2d')), img = x.createImageData(w, h), px = img.data;
  /** @param {number} i @param {number} j */
  const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? -1 : g[j * w + i]);
  const TREE = order.indexOf('tree'), ROOF = order.indexOf('roof'), LAWN = order.indexOf('lawn'), DRY = order.indexOf('dry');
  /** @param {string} c @returns {number[]} */
  const rgb = (c) => [1, 3, 5].map((o) => parseInt(c.slice(o, o + 2), 16));
  const pal = Object.fromEntries(kinds.map((k) => [k, AER_PAL[k].map(rgb)]));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = at(i, j), kind = order[c], P = pal[kind], r = cellHash(i, j, 1);
    let col = P[Math.floor(r * P.length) % P.length].slice();
    if (c === LAWN) col = P[Math.floor((i * 0.13 + j * 0.99) / 3) % 2]; // mown stripes
    if (c === DRY && cellHash(i, j, 2) < 0.07) col = rgb('#7d7a4a'); // a scrub bush
    if (c === TREE) { // a crown: lit where the north-west is open, dark where the south-east is
      if (at(i - 1, j) !== TREE || at(i, j - 1) !== TREE) col = pal.tree[2];
      else if (at(i + 1, j) !== TREE || at(i, j + 1) !== TREE) col = pal.tree[3];
    }
    if (c === ROOF && (at(i + 1, j) !== ROOF || at(i, j + 1) !== ROOF)) col = pal.roof[2];
    // shadows cast south-east by trees and buildings
    if (c !== TREE && c !== ROOF && (at(i - 1, j - 1) === TREE || at(i - 1, j - 1) === ROOF || at(i, j - 1) === ROOF))
      col = col.map((v) => v * 0.72);
    px.set([...col.map(Math.round), 255], (j * w + i) * 4);
  }
  x.putImageData(img, 0, 0);
  aerialArt.set(id, cv);
  return cv;
}
// A venue's own aerial photograph (USGS NAIP, made small by tools/lidar/thumbs.py), fetched once; maps drawn before
// it comes are drawn again when it does.
/** @type {Map<string, HTMLImageElement | null>} */ const photos = new Map();
/** @type {Map<string, Set<() => void>>} */ const photoWait = new Map();
/** @type {WeakSet<HTMLImageElement>} the photographs decoded (or that couldn't be): ready to draw */ const decoded = new WeakSet();
/** whether the venue is drawn from the air (its photograph, or Mt. SAC's art) @param {string} id */
const fromAir = (id) => AERIAL_IDS.has(id) || !!PHOTO_MAPS[id] || (id.startsWith('own_') && !!OWN.picture);
/** a player's own land is a picture as wide as its map (render/ownPicture.js) */ const OWN_MAP = [100, 0, 0, 100, 0, 0];
/** the photograph, if it has come (starting it if not) @param {string} id @param {() => void} [again] @param {boolean} [prio] @returns {HTMLImageElement | HTMLCanvasElement | null} */
function photoOf(id, again, prio = false) {
  if (id.startsWith('own_')) return OWN.picture?.(id) ?? null;
  if (!PHOTO_MAPS[id] || typeof Image === 'undefined') return null;
  const im = photos.get(id);
  if (im && decoded.has(im) && im.complete && im.naturalWidth) return im;
  if (again) { if (!photoWait.has(id)) photoWait.set(id, new Set()); photoWait.get(id)?.add(again); }
  if (im === undefined) {
    const n = new Image(); photos.set(id, n);
    n.decoding = 'async';
    if (prio && 'fetchPriority' in n) /** @type {any} */ (n).fetchPriority = 'high';
    // (decoded off the page's thread before the maps waiting for it are drawn again: drawn first, it was decoded there, in
    // the middle of the menu's first second)
    const ready = () => { decoded.add(n); const w = photoWait.get(id); photoWait.delete(id); for (const f of w ?? []) f(); };
    let triedJpg = false;
    n.onload = () => { n.decode().then(ready, ready); };
    n.onerror = () => {
      if (!triedJpg) {
        triedJpg = true;
        try { n.src = new URL(`img/thumb/${id}.jpg`, document.baseURI).href; return; } catch { /* fall through */ }
      }
      photos.set(id, null); photoWait.delete(id);
    };
    try { n.src = new URL(`img/thumb/${id}.webp`, document.baseURI).href; } catch { photos.set(id, null); }
  }
  return null;
}
/**
 * The course cards' photographs fetched a few at a time, in the order given, so they are there when their cards are
 * scrolled to; a card on screen asks for its own at once, and waits behind no more than these few.
 * @param {string[]} ids @param {() => boolean} live false once they aren't wanted (the page has gone: a race is loading)
 */
export function preloadThumbs(ids, live) {
  if (typeof Image === 'undefined') return;
  const queue = ids.filter((id) => PHOTO_MAPS[id] && photos.get(id) === undefined);
  /** @type {string[]} */ let going = [];
  const pump = () => {
    if (!live()) return;
    going = going.filter((id) => { const im = photos.get(id); return im && !decoded.has(im); });
    while (going.length < 4 && queue.length) { const id = /** @type {string} */ (queue.shift()); if (photos.get(id) === undefined) { photoOf(id); going.push(id); } }
    if (queue.length) setTimeout(pump, 50);
  };
  pump();
}
/** venues whose card picture is a map drawn from their LiDAR (land shaded, contours, each tree), no photo being free */
const RELIEF = new Set(['abbotstown', 'belgrade', 'fukuoka', 'holyrood', 'kololo', 'moesgaard', 'parliament']);
/** the photograph under the course @param {Sheet} m @param {HTMLImageElement | HTMLCanvasElement} im */
function paintPhoto({ ctx, course, sc, ox, oy, W, H }, im) {
  ctx.fillStyle = PHOTO_MAPS[course.id] ? (RELIEF.has(course.id) ? '#d6deb2' : '#6f7a52') : course.theme?.grass ?? '#6f7a52'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.setTransform(ctx.getTransform().multiply(new DOMMatrix([sc, 0, 0, sc, ox, oy])).multiply(new DOMMatrix(PHOTO_MAPS[course.id] ?? OWN_MAP)));
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, 0, 0, 1, 1);
  ctx.restore();
  if (!RELIEF.has(course.id)) return;
  // (the land drawn ends where its survey does: it goes over into plain grass there, not at a line)
  const [a, , , d, e, f] = PHOTO_MAPS[course.id], x0 = ox + e * sc, y0 = oy + f * sc, x1 = x0 + a * sc, y1 = y0 + d * sc, n = 26;
  for (const [x, y, dx, dy, on] of /** @type {[number, number, number, number, boolean][]} */ ([[x0, 0, 1, 0, x0 > 0], [x1, 0, -1, 0, x1 < W], [0, y0, 0, 1, y0 > 0], [0, y1, 0, -1, y1 < H]])) {
    if (!on) continue;
    const g = ctx.createLinearGradient(x, y, x + dx * n, y + dy * n); g.addColorStop(0, '#d6deb2'); g.addColorStop(1, '#d6deb200'); ctx.fillStyle = g;
    ctx.fillRect(dx ? Math.min(x, x + dx * n) - 1 : 0, dy ? Math.min(y, y + dy * n) - 1 : 0, dx ? n + 1 : W, dy ? n + 1 : H);
  }
}
/** the venue from above, under the course @param {Sheet} m */
function paintAerial({ ctx, course, sc, ox, oy, W, H }) {
  const mod = aerialMod, a = mod?.AERIALS[course.id], art = a ? aerialCanvas(course.id) : null;
  if (!a || !art) return;
  const T = a.T;
  ctx.fillStyle = AER_PAL.dry[0]; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.setTransform(ctx.getTransform().multiply(new DOMMatrix([sc, 0, 0, sc, ox, oy])).multiply(new DOMMatrix(T)));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, 0, 0);
  ctx.restore();
}

/**
 * A map's offset along one side, moved so the photo covers it, but never so far that the course leaves it.
 * @param {number} o the offset @param {number} sc @param {number[]} photo where it starts and how long it is, map units
 * @param {number} size the box's, px @param {number[]} c the course's ends, map units, and the room around it, px
 */
export function overPhoto(o, sc, [p0, len], size, [c0, c1, pad]) {
  const lo = size - (p0 + len) * sc, hi = -p0 * sc; // (the photo's far edge at the box's end; its near edge at the start)
  const want = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, o)); // (too small to cover it: in the middle)
  return Math.min(Math.max(want, Math.min(o, pad - c0 * sc)), Math.max(o, size - pad - c1 * sc));
}

// The static part of a map: ground, vegetation, contours, the course and its symbols.
/** @param {Ctx} ctx @param {number} W @param {number} H @param {MapCourse} course @param {MapOpts} opts @returns
 * {Placer} */
function paintBase(ctx, W, H, course, opts) {
  const full = !!opts.labels, mini = !!opts.race;
  if (course.track) return paintStadium(ctx, W, H, course, mini);
  const path = coursePath(course), pad = mini ? 6 : 10, L = course.lap;
  // a map in its own 0-100 square, framed whole; one in meters off an aerial (Mt. SAC's), framed on the course
  let [bx0, by0, bx1, by1] = [0, 0, 100, 100];
  // on a photograph: framed on the course itself, the photo filling around it
  // (framed on the map's whole square, a long thin course was a sliver in the middle of a wide card)
  const tight = !!photoOf(course.id);
  let whole = Math.min(W - pad * 2, H - pad * 2) / 100; // (what the whole square is drawn at)
  const inMeters = course.map.some(([x, y]) => x < -1 || y < -1 || x > 101 || y > 101);
  if (inMeters) whole = 0;
  if (tight || inMeters) {
    [bx0, by0, bx1, by1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of course.map) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
  }
  // (with names on it, room is left around for them, but it is never smaller than the whole square would be)
  const room = full && tight ? [pad + Math.min(70, W * 0.1), pad + 18] : [pad, pad], fit = Math.min((W - room[0] * 2) / Math.max(1, bx1 - bx0), (H - room[1] * 2) / Math.max(1, by1 - by0));
  const sc = !tight ? fit : full ? Math.max(fit, whole) : fit * 0.92;
  let ox = W / 2 - ((bx0 + bx1) / 2) * sc, oy = H / 2 - ((by0 + by1) / 2) * sc;
  if (tight && !(full && RELIEF.has(course.id))) { // moved so the photo's own edge isn't in the picture, as far as the course stays in it
    const [a, , , d, e, f] = PHOTO_MAPS[course.id] ?? OWN_MAP;
    ox = overPhoto(ox, sc, [e, a], W, [bx0, bx1, pad]); oy = overPhoto(oy, sc, [f, d], H, [by0, by1, pad]);
  }
  /** @param {Pt} p @returns {Pt} */
  const P = (p) => [ox + p[0] * sc, oy + p[1] * sc];
  /** @param {number} s */
  const at = (s) => P(pointAt(path, s === L ? 1 : (((s % L) + L) % L) / L)); // the finish is the line's end, not its start
  /** @type {Sheet} */
  const m = { ctx, W, H, course, path, sc, ox, oy, P, at, full, mini, thick: [2.4, 2.6, 3.2][full ? 2 : Number(mini)],
    boxes: [],
    line: (s0, s1, n = Math.max(12, Math.ceil(Math.abs(s1 - s0) / 6))) => trace(ctx, n, (k) => at(s0 + ((s1 - s0) * k) / n)) };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const aerial = fromAir(course.id), photo = photoOf(course.id);
  if (photo) paintPhoto(m, photo);
  else if (AERIAL_IDS.has(course.id) && aerialMod) paintAerial(m);
  else if (!mini) { paintGround(m); paintHills(m); }
  if (!photo && AERIAL_IDS.has(course.id) && !aerialMod) loadAerials();
  paintRoute(m); paintMarks(m);
  if (full) { if (!aerial) paintLandmarks(m); paintSectionNames(m, opts); } // from above, the landmarks are drawn
  return { P };
}

/** @type {WeakMap<HTMLCanvasElement, Placer & { key: string, c: HTMLCanvasElement }>} */
const bases = new WeakMap();
/** @type {Map<string, any>} the same, by what was painted */
const baseByKey = new Map();

/** what a map's static part is kept under, on a canvas W x H at dpr @param {MapCourse} course @param {[number, number, number]} at
 * @param {MapOpts} opts @param {unknown} ph its photograph, if that has come */
const baseKey = (course, [W, H, dpr], opts, ph) => `${course.id}|${course.route ? course.lap : ''}|${W}|${H}|${dpr}|${!!opts.labels}|${!!opts.race}|${course.map.length}|${opts.casing ?? ''}|${ph ? 1 : 0}|${AERIAL_IDS.has(course.id) && aerialMod ? 1 : 0}`;
/**
 * How near a card's map is to being drawn: 2, painted before at this size (it only has to be copied); 1, all there to be
 * painted; 0, its photograph on the way (asked for now if it wasn't), and `come` called when it is here.
 * @param {HTMLCanvasElement} cv @param {unknown} courseIn @param {MapOpts} opts @param {() => void} come
 */
export function mapNear(cv, courseIn, opts, come) {
  const course = /** @type {MapCourse} */ (courseIn), ph = photoOf(course.id, come, true);
  if (PHOTO_MAPS[course.id] && !ph && photos.get(course.id) !== null) return 0;
  const { W, H } = setupCanvas(cv);
  return baseByKey.has(baseKey(course, [W, H, cv.width / Math.max(1, W)], opts, ph)) ? 2 : 1;
}

// Map: the course on an orienteering-style map; with a race, runners as dots on top.
/** @param {Element | null} el @param {unknown} courseIn @param {MapOpts} [opts] */
export function drawMap(el, courseIn, opts = {}) {
  const cv = /** @type {HTMLCanvasElement} */ (el), course = /** @type {MapCourse} */ (courseIn);
  const { ctx, W, H } = setupCanvas(cv), dpr = cv.width / Math.max(1, W);
  if (!cv.width || !cv.height) return; // (hidden: drawn when shown)
  const ph = photoOf(course.id, () => { if (cv.isConnected) drawMap(cv, course, opts); }, !opts.race);
  const aer = AERIAL_IDS.has(course.id);
  if (!ph && aer && !aerialMod) loadAerials(() => { if (cv.isConnected) drawMap(cv, course, opts); });
  const key = baseKey(course, [W, H, dpr], opts, ph);
  let base = bases.get(cv);
  if (base?.key !== key) {
    // painted once for any canvas of the same size (a menu re-rendered makes new canvases)
    base = baseByKey.get(key);
    if (!base) {
      const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
      const x = /** @type {Ctx} */ (c.getContext('2d')); x.setTransform(dpr, 0, 0, dpr, 0, 0);
      base = { key, c, ...paintBase(x, W, H, course, opts) };
      if (baseByKey.size > 120) baseByKey.clear();
      baseByKey.set(key, base);
    }
    bases.set(cv, base);
  }
  ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(base.c, 0, 0); ctx.restore();
  const race = opts.race;
  if (!race) return;
  const { P, at } = base, path = coursePath(course), tr = race.track, u = W < 100 ? 0.75 : 1;
  // the way from one lap to the next
  const link = race.plan?.link, pl = race.plan?.placed;
  const onLink = (/** @type {number} */ i) => (link && pl ? P([(link.X[i] - pl.ox) / pl.k, (pl.oy - link.Y[i]) / pl.k]) : P([0, 0]));
  if (link) {
    ctx.lineCap = 'round'; ctx.setLineDash([3 * u, 3.5 * u]); ctx.strokeStyle = '#f5a428'; ctx.lineWidth = 1.8 * u;
    trace(ctx, 60, (i) => onLink(Math.round((i / 60) * (link.m - 1)))); ctx.stroke(); ctx.setLineDash([]);
  }
  // on a track, runners sit in their lanes on the drawn oval
  /** @param {Runner} r */
  const pos = (r) => {
    const s = Math.max(0, r.s), q = link ? tr.linkAt(s) : -1;
    if (at) return at(tr.lapPos(s), r.l);
    return link && q >= 0 ? onLink(Math.min(link.m - 1, Math.round(q))) : P(pointAt(path, tr.lapPos(s) / course.lap));
  };
  mapField(ctx, race, pos, opts.highlightTeam, u);
  /** @param {number} p */
  const lp = (p) => (at ? at(p, 0) : P(pointAt(path, p / course.lap)));
  if (opts.plan) for (const f of opts.plan) { const [x, y] = pos(/** @type {Runner} */ ({ s: f.s, l: 0 })); flag(ctx, x, y, 12 * u, f.k); }
  if (opts.coach) {
    mapCoach(ctx, opts.coach, lp, race.teams[opts.coach.teamId]?.colors ?? ['#fff', '#000'], [u, race.t]);
  }
}

/**
 * The places a coach can stand as small rings, and the coach as a diamond in the team's color
 * (on the move: part way across, as the crow flies).
 * @param {Ctx} ctx @param {import('../sim/coachSpot.js').Coach} c @param {(p: number) => Pt} lp @param {string[]} col
 * @param {[number, number]} ut the scale, and the race clock
 */
function mapCoach(ctx, c, lp, col, [u, t]) {
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2 * u;
  for (const s of c.spots) { const [x, y] = lp(s.p); dot(ctx, x, y, 3 * u); ctx.stroke(); }
  let [x, y] = lp(c.spots[c.at ?? c.move?.to ?? 0].p);
  if (c.move) {
    const from = lp(c.spots[c.stood.at(-1) ?? 0].p), to = lp(c.spots[c.move.to].p);
    const k = clamp((t - c.move.t0) / Math.max(0.1, c.move.t1 - c.move.t0), 0, 1);
    x = from[0] + (to[0] - from[0]) * k; y = from[1] + (to[1] - from[1]) * k;
  }
  const r = 5.5 * u;
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
  ctx.fillStyle = col[0]; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6 * u; ctx.stroke();
}

/** the field as dots, the leader ringed, the humans in their colors
 *  @param {Ctx} ctx @param {Race} race @param {(r: Runner) => Pt} pos @param {unknown} mine @param {number} u */
function mapField(ctx, race, pos, mine, u) {
  for (const r of race.runners) {
    if (r.done || r.s < 0 || r.isPlayer) continue;
    const [x, y] = pos(r);
    ctx.fillStyle = r.team?.colors[0] ?? '#fff';
    dot(ctx, x, y, (mine && r.teamId === mine ? 3.4 : 2.2) * u); ctx.fill();
  }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u;
  const L = race.order.find((r) => !r.done);
  if (L) { const [x, y] = pos(L); dot(ctx, x, y, 5 * u); ctx.stroke(); }
  for (const pl of race.humans) {
    if (pl.done) continue;
    const [x, y] = pos(pl);
    ctx.fillStyle = pl.tag ?? '#e2231a'; dot(ctx, x, y, 5 * u); ctx.fill(); ctx.stroke();
  }
}

/**
 * @typedef {object} ProfileOpts
 * @property {import('../sim/race.js').Track} [track]  the race's own course, laps and all
 * @property {Race} [race]
 * @property {unknown} [course]  one lap, for the atlas
 * @property {Runner | null} [focus]
 * @property {unknown} [highlightTeam]
 * @property {boolean} [labels]  section names
 * @property {boolean} [axis]  meter and km axes
 * @property {boolean} [surface]  the fill colored by surface
 * @property {string} [bg]
 * @property {string} [ink]
 * @property {string} [mute]
 * @property {string} [labelInk]
 * @property {import('../sim/coachSpot.js').Coach} [coach]  a coach on the course: where they'll see the runners go by
 * @property {Flag[]} [plan]  the flags of a planned race
 */
/** @typedef {{ start: number, end: number, name: string }} Span */
/** @typedef {import('../game/racePlan.js').Flag} Flag */

/** the profile's distance, heights, surfaces and sections @param {ProfileOpts} opts */
function profileOf({ track, course: c }) {
  if (track) return { D: track.D, elev: (/** @type {number} */ s) => track.elevAt(s),
    terr: (/** @type {number} */ s) => track.terr[track.idx(s)], secs: /** @type {Span[]} */ (track.sections) };
  const course = /** @type {MapCourse} */ (c);
  return { D: course.lap, elev: (/** @type {number} */ s) => elevAt(course.elev, s),
    terr: (/** @type {number} */ s) => course.s.find((x) => s >= x[0] && s < x[1])?.[3] ?? 'grass',
    secs: course.s.map((x) => ({ start: x[0], end: x[1], name: x[2] })) };
}

/** @type {WeakMap<HTMLCanvasElement, { key: string, c: HTMLCanvasElement, ml: number, base: number, top: number, lo: number, span: number }>} */
const profBases = new WeakMap();

// Elevation profile across the whole race (or one lap for the atlas). On a track there is
// nothing to profile, so the race console gets the lap strip instead.
/** @param {Element | null} el @param {ProfileOpts} opts */
export function drawProfile(el, opts) {
  if (opts.race?.course.track) { drawLapStrip(el, opts); return; }
  const cv = /** @type {HTMLCanvasElement} */ (el), { ctx, W, H } = setupCanvas(cv);
  if (!cv.width || !cv.height) return;
  const dpr = cv.width / Math.max(1, W);
  const { D, elev, terr, secs } = profileOf(opts), ink = opts.ink ?? '#fff',
    mute = opts.mute ?? 'rgba(255,255,255,0.55)';
  const [bottom, strip] = opts.axis ? [18, 8] : [4, 6], top = opts.labels ? 22 : 6, bg = opts.bg ?? '#0c241a';
  const cid = opts.race?.course.id ?? /** @type {MapCourse | undefined} */ (opts.course)?.id ?? '';
  const key = `${cid}|${D}|${W}|${H}|${dpr}|${!!opts.axis}|${!!opts.labels}|${!!opts.surface}|${bg}|${ink}|${mute}|${opts.labelInk ?? ''}`;
  let pb = profBases.get(cv);
  if (pb?.key !== key) {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const x = /** @type {Ctx} */ (c.getContext('2d')); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { lo, span, yTicks } = heights(elev, D);
    x.font = '600 11px Barlow, sans-serif';
    const ml = opts.axis ? Math.ceil(Math.max(20, ...yTicks.map((v) => x.measureText(`${v} m`).width))) + 8 : 0;
    const base = H - bottom - strip;
    /** @param {number} s */
    const X = (s) => ml + (s / D) * (W - ml);
    /** @param {number} e */
    const Y = (e) => top + (base - top) * (1 - (e - lo) / span);
    if (opts.axis) {
      x.textAlign = 'right'; x.textBaseline = 'middle';
      for (const v of yTicks) {
        const y = Y(v); if (y < top - 2 || y > base + 1) continue;
        x.fillStyle = 'rgba(255,255,255,0.09)'; x.fillRect(ml, Math.round(y), W - ml, 1);
        x.fillStyle = mute; x.fillText(`${v} m`, ml - 6, y);
      }
    }
    profileFill(x, { D, elev, terr, X, Y, base, strip, ml, W, bg, ink, surface: !!opts.surface });
    x.fillStyle = mute;
    kmTicks(x, X, [D, W, H, bottom], !!opts.axis);
    if (opts.labels) profileLabels(x, secs, [X, top, base, W], [opts.labelInk, ink]);
    pb = { key, c, ml, base, top, lo, span };
    profBases.set(cv, pb);
  }
  ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(pb.c, 0, 0); ctx.restore();
  /** @param {number} s */
  const X = (s) => pb.ml + (s / D) * (W - pb.ml);
  /** @param {number} e */
  const Y = (e) => pb.top + (pb.base - pb.top) * (1 - (e - pb.lo) / pb.span);
  if (opts.coach) profileCoach(ctx, opts.coach, [X, pb.top, pb.base]);
  if (opts.plan) for (const f of opts.plan) { const y = Y(elev(f.s)); flag(ctx, X(f.s), y, Math.min(16, Math.max(9, y - 1)), f.k); }
  if (opts.race?.cuts) profileCuts(ctx, opts.race.cuts, opts.focus?.s ?? 0, [X, H - bottom]);
  if (opts.race) profileField(ctx, opts.race, opts, [X, Y, D]);
}
/** a guillotine race's cuts: a red post at each, gray once it's behind you @param {Ctx} ctx @param {import('../sim/guillotine.js').Cut[]} cuts @param {number} at @param {[(s: number) => number, number]} frame */
function profileCuts(ctx, cuts, at, [X, foot]) {
  for (const c of cuts) {
    const x = Math.round(X(c.s));
    ctx.fillStyle = c.s < at ? '#6b7390' : '#ff4a3a';
    ctx.fillRect(x - 1, 2, 2, foot - 2); ctx.fillRect(x - 4, 2, 8, 4);
  }
}
/** a planned race's flag on its pole: red for a surge, green for going home @param {Ctx} ctx @param {number} x @param {number} y its foot @param {number} h @param {'surge' | 'home'} k */
function flag(ctx, x, y, h, k) {
  const X = Math.round(x), T = Math.round(y - h), w = Math.round(h * 0.6);
  ctx.fillStyle = '#10131f'; ctx.fillRect(X - 1, T - 1, 3, h + 1); ctx.fillRect(X, T - 1, w + 2, w + 1);
  ctx.fillStyle = '#fff'; ctx.fillRect(X, T, 1, h);
  ctx.fillStyle = k === 'home' ? '#35c46a' : '#ff5a3c'; ctx.fillRect(X + 1, T, w, w - 1);
}
/**
 * Where the coach stands, on the profile: a flag at each place the runners go by them (on the
 * move, at the spot they're heading for, hollow).
 * @param {Ctx} ctx @param {import('../sim/coachSpot.js').Coach} c @param {[(s: number) => number, number, number]} frame
 */
function profileCoach(ctx, c, [X, top, base]) {
  const i = c.at ?? c.move?.to;
  if (i == null) return;
  for (const s of c.spots[i].passes) {
    const x = Math.round(X(s));
    ctx.fillStyle = 'rgba(242,194,48,0.9)'; ctx.fillRect(x, top, 1.5, base - top);
    ctx.beginPath(); ctx.moveTo(x + 1.5, top); ctx.lineTo(x + 8, top + 3); ctx.lineTo(x + 1.5, top + 6); ctx.closePath();
    if (c.move) { ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 1; ctx.stroke(); } else ctx.fill();
  }
}

/**
 * @typedef {object} ProfileFrame
 * @property {number} D
 * @property {(s: number) => number} elev
 * @property {(s: number) => string} terr
 * @property {(s: number) => number} X
 * @property {(e: number) => number} Y
 * @property {number} base  the bottom of the profile, where the surface strip starts
 * @property {number} strip
 * @property {number} ml  the axis margin
 * @property {number} W
 * @property {string} bg
 * @property {string} ink  the line
 * @property {boolean} surface  color the fill by surface
 */
/** @param {Ctx} ctx @param {ProfileFrame} f */
function profileFill(ctx, { D, elev, terr, X, Y, base, strip, ml, W, bg, ink, surface }) {
  // fill by surface down to a strip along the bottom that always shows the ground underfoot;
  // without surface colors, one translucent shape (overlapping slivers would stripe it)
  if (W - ml <= 0) return; // hidden (split screen): nothing to fill
  const step = Math.max(2, D / (W - ml));
  if (!surface) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.moveTo(X(0), base);
    for (let s = 0; s <= D; s += step) ctx.lineTo(X(s), Y(elev(s)));
    ctx.lineTo(X(D), Y(elev(D))); ctx.lineTo(X(D), base); ctx.closePath(); ctx.fill();
  }
  for (let s = 0; s < D; s += step) {
    const col = SURF[terr(s)] ?? '#888', x0 = X(s), w = X(s + step) - x0 + 0.6;
    if (surface) { ctx.fillStyle = mix(col, bg, 0.15); ctx.fillRect(x0, Y(elev(s)), w, base - Y(elev(s))); }
    ctx.fillStyle = surface ? col : mix(col, bg, 0.2);
    ctx.fillRect(x0, base, w, strip);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(ml, base, W - ml, 1);
  ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let s = 0; s <= D; s += step) { const y = Y(elev(s)); if (s) ctx.lineTo(X(s), y); else ctx.moveTo(X(s), y); }
  ctx.stroke();
}

/** the height range to draw, at least 15 m so a flat course is a low band rather than a hairline,
 *  and the meter ticks on it @param {(s: number) => number} elev @param {number} D */
function heights(elev, D) {
  let lo = Infinity, hi = -Infinity;
  for (let s = 0; s <= D; s += 10) { const v = elev(s); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const span = Math.max(hi - lo, 15);
  lo -= (span - (hi - lo)) * 0.4;
  const yStep = [1, 2, 5, 10, 20, 25, 50, 100].find((v) => span / v <= 4) ?? 100, yTicks = [];
  for (let v = Math.ceil(lo / yStep) * yStep; v <= lo + span + 0.01; v += yStep) yTicks.push(v);
  return { lo, span, yTicks };
}

/** km ticks along the bottom, numbered with the axis (every other one on a narrow canvas)
  * @param {Ctx} ctx @param {(s: number) => number} X @param {number[]} size D, W, H, bottom margin @param {boolean}
  * axis */
function kmTicks(ctx, X, [D, W, H, bottom], axis) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (let k = 1000; k < D; k += 1000) {
    ctx.fillRect(X(k), H - bottom, 1, 4);
    if (axis && (W > 360 || (k / 1000) % 2 === 0)) ctx.fillText(`${k / 1000}K`, X(k), H - 3);
  }
}

/** section starts and names along the top
 *  @param {Ctx} ctx @param {Span[]} secs @param {[(s: number) => number, number, number, number]} frame
 *  @param {[string | undefined, string]} inks */
function profileLabels(ctx, secs, [X, top, base, W], [labelInk, ink]) {
  ctx.font = '600 12px Barlow, sans-serif'; ctx.textAlign = 'left';
  let lastX = -999;
  for (const s of secs) {
    const x = X(s.start), tw = ctx.measureText(s.name).width;
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; if (!labelInk) ctx.fillRect(x, top - 4, 1, base - top + 4);
    if (x - lastX > 8 && X(s.end) - x > Math.min(tw, 60) && x + 3 + tw <= W) { // (one the picture's edge would cut: left out)
      ctx.fillStyle = labelInk ?? ink; ctx.fillText(s.name,
      x + 3, 14); lastX = x + tw + 6; }
  }
}

/** the field as ticks on the line, the focus runner as a red marker
  * @param {Ctx} ctx @param {Race} race @param {ProfileOpts} opts @param {[(s: number) => number, (e: number) => number,
  * number]} frame */
function profileField(ctx, race, opts, [X, Y, D]) {
  const tr = race.track;
  for (const r of race.runners) {
    if (r.done || r.isPlayer || r.s < 0) continue;
    const mine = opts.highlightTeam && r.teamId === opts.highlightTeam;
    ctx.fillStyle = mine ? (r.team?.colors[0] ?? '#fff') : 'rgba(255,255,255,0.75)';
    ctx.fillRect(X(r.s) - 0.5, Y(tr.elevAt(r.s)) - 5, 1.5, 4);
  }
  const P = race.player ?? opts.focus;
  if (P) { const y = Y(tr.elevAt(clamp(P.s, 0, D))); pointer(ctx, X(clamp(P.s, 0, D)), [y - 3, y - 12]); }
}
/** a red marker pointing down, tip to top @param {Ctx} ctx @param {number} x @param {number[]} ys */
function pointer(ctx, x, [y, top]) {
  ctx.fillStyle = '#e2231a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  trace(ctx, 2, (i) => [[x, y], [x - 5, top], [x + 5, top]][i]); ctx.closePath(); ctx.fill(); ctx.stroke();
}

const COND = '"Barlow Condensed", "Arial Narrow", sans-serif';

// The track console: one segment per lap (the first may be a part lap, as in a 1500 m) with
// the focus runner's lap times and the lap they're on lit and timed live; below it, the oval
// unrolled from the finish line with the whole field on it.
/** @param {Element | null} el @param {ProfileOpts} opts */
export function drawLapStrip(el, opts) {
  const cv = /** @type {HTMLCanvasElement} */ (el), { ctx, W, H } = setupCanvas(cv);
  ctx.clearRect(0, 0, W, H);
  const race = /** @type {Race} */ (opts.race), F = opts.focus ?? race.player ?? race.order[0];
  const ah = clamp(Math.round(H * 0.38), 16, 28);
  lapRow(ctx, race, F, [W, ah]);
  ovalRow(ctx, race, F, opts, [W, H, ah]);
}

/** the laps as [start, end] with the focus runner's times at each, if run
 *  @param {Race} race @param {Runner | undefined} F */
function lapsOf(race, F) {
  /** @type {(number | undefined)[]} */
  const sp = F?.splits ?? [];
  /** @type {{ a: number, b: number, start?: number, end?: number | null }[]} */
  const laps = [];
  let prev = 0, si = -1; // si: the lap's index into race.splitAt, or -1 for a closing part lap
  /** @param {number} b @param {number} k */
  const add = (b, k) => {
    const start = laps.length ? sp[si] : 0; // sp[-1] is undefined: the lap before was a part lap
    laps.push({ a: prev, b, start, end: k < 0 && F?.done ? F.time : sp[k] }); si = k;
  };
  race.splitAt.forEach((x, i) => { if (x > prev + 0.5) add(x, i); prev = x; });
  if (race.D > prev + 0.5) add(race.D, -1);
  return laps;
}

/** the text in a lap's box: its time, the live clock, or its name
  * @param {{ start?: number, end?: number | null }} lap @param {string} name @param {number | null} now the race clock, on the
  * lap being run */
function lapText({ start, end }, name, now) {
  if (end != null && start != null) return (end - start).toFixed(1);
  if (now == null) return name;
  return start != null ? (now - start).toFixed(1) : '';
}

/** a lap's box: filled once run, the current one with its progress and an edge, else outlined
 *  @param {Ctx} ctx @param {(inset: number) => void} box @param {boolean} done @param {(() => void) | null} progress */
function lapBox(ctx, box, done, progress) {
  if (done) { ctx.fillStyle = 'rgba(255,255,255,0.2)'; box(0); ctx.fill(); return; }
  if (!progress) { ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; box(0.5); ctx.stroke(); return; }
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; box(0); ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(226,35,26,0.6)'; progress(); ctx.restore();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; box(0); ctx.stroke();
}

/** a lap's time or name in its box; the current lap's, when it doesn't fit, comes back for a pill
 *  @param {Ctx} ctx @param {string} txt @param {number[]} at x, width, height @param {boolean[]} state lit, current */
function lapLabel(ctx, txt, [x0, w, ah], [lit, isCur]) {
  const tw = ctx.measureText(txt).width;
  if (isCur && txt && tw > w - 4) return { x: x0 + w / 2, txt, tw, font: ctx.font };
  if (txt && tw <= w - 4) { ctx.fillStyle = lit ? '#fff' : 'rgba(255,255,255,0.5)'; ctx.fillText(txt, x0 + w / 2,
    1 + ah / 2 + 1); }
  return null;
}

/** the laps, timed: done ones with their time, the current one filling up and clocked
 *  @param {Ctx} ctx @param {Race} race @param {Runner | undefined} F @param {number[]} size */
function lapRow(ctx, race, F, [W, ah]) {
  const D = race.D, laps = lapsOf(race, F), fs = clamp(F ? F.s : 0, 0, D);
  const cur = !F || F.done ? -1 : laps.findIndex((l) => fs < l.b - 0.01), gap = laps.length > 16 ? 1 : 2, y0 = 1;
  const fonts = ah >= 22 ? ['600 12', '700 15'] : ['600 11', '700 13']; // plain, lit
  /** @param {number} x @param {number} w @param {number} [i] */
  const box = (x, w, i = 0) => { ctx.beginPath(); ctx.roundRect(x + i, y0 + i, w - 2 * i, ah - 2 * i, 3); };
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  /** @type {{ x: number, txt: string, tw: number, font: string } | null} */
  let pill = null;
  for (const [i, lap] of laps.entries()) {
    const { a, b } = lap, x0 = (a / D) * (W + gap), w = Math.max(1, (b / D) * (W + gap) - x0 - gap), isCur = i === cur;
    const done = lap.end != null && lap.start != null, lit = done || isCur;
    const txt = lapText(lap, i === laps.length - 1 ? 'Bell' : `L${i + 1}`, isCur ? race.t : null);
    lapBox(ctx, (k) => box(x0, w, k), done, isCur ? () => ctx.fillRect(x0, y0, w * clamp((fs - a) / (b - a), 0, 1),
      ah) : null);
    ctx.font = `${fonts[Number(lit)]}px ${COND}`;
    pill = lapLabel(ctx, txt, [x0, w, ah], [lit, isCur]) ?? pill;
  }
  if (!pill) return;
  // the lap being run always shows its clock, even when its segment is too narrow
  const { x, txt, tw } = pill, px = clamp(x - tw / 2 - 4, 0, W - tw - 8);
  ctx.font = pill.font; ctx.fillStyle = '#e2231a'; box(px, tw + 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(txt, px + tw / 2 + 4, 1 + ah / 2 + 1);
}

/** the oval unrolled from the finish line, bends shaded, with the field on it
  * @param {Ctx} ctx @param {Race} race @param {Runner | undefined} F @param {ProfileOpts} opts @param {number[]} size
  * */
function ovalRow(ctx, race, F, opts, [W, H, ah]) {
  const g = ovalOf(race.course), by = ah + 13, bh = clamp(Math.round(H * 0.12), 6, 9), ly = by + bh + 9;
  /** @param {number} p */
  const X = (p) => (p / g.lap) * W;
  ovalSections(g).forEach(([a, b], i) => { ctx.fillStyle = `rgba(255,255,255,${i % 2 ? 0.1 : 0.17})`;
    ctx.fillRect(X(a) + 1, by, X(b) - X(a) - 2, bh); });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, by - 3, 2, bh + 6); ctx.fillRect(W - 2, by - 3, 2, bh + 6);
  if (ly + 5 <= H) {
    ctx.font = `600 11px ${COND}`; ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.textAlign = 'center';
    for (const [a, b, name] of ovalSections(g)) ctx.fillText(W < 300 ? name.replace(' straight', '') : name,
      (X(a) + X(b)) / 2, ly);
  }
  const y = by + bh / 2;
  stripField(ctx, race, F, opts.highlightTeam, (r) => [X(race.track.lapPos(Math.max(0, r.s))), y]);
}

/** the field on the unrolled oval: dots, the leader ringed, the focus runner marked
  * @param {Ctx} ctx @param {Race} race @param {Runner | undefined} F @param {unknown} team @param {(r: Runner) => Pt}
  * at */
function stripField(ctx, race, F, team, at) {
  const lead = race.order.find((r) => !r.done);
  for (const r of race.runners) {
    if (r.done || r.s < 0 || r === F) continue;
    const mine = team && r.teamId === team, [x, y] = at(r);
    ctx.fillStyle = mine ? (r.team?.colors[0] ?? '#fff') : 'rgba(255,255,255,0.8)';
    dot(ctx, x, y, mine ? 3.2 : 2.4); ctx.fill();
  }
  if (lead && lead !== F) { ctx.strokeStyle = '#f5c400'; ctx.lineWidth = 1.5; const [lx, ly] = at(lead); dot(ctx, lx,
    ly, 4.5); ctx.stroke(); }
  if (F && !F.done) { const [x, y] = at(F); pointer(ctx, x, [y + 1, y - 9]); }
}
