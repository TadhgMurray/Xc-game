// The ground of a venue that has a map of it (js/data/aerials.js), as a mesh around the whole course in
// the behind view: its height worked out from the course's own heights near each point, its color
// from the map (lawns, parking lots, the track, dry hillside). The course and its shoulder are drawn on
// top of it. Without it the view had ground only along the course itself, so where the course comes
// back near itself (the stadium seen from the Return Airstrip, Reservoir Hill from the Valley Loop)
// the far stretch, its stands and its finish arch hung in the sky with nothing under them.

import { shade, mix, mixInt, hexInt, hexOf, hexToRgb, rgbToHex } from '../util.js';
import { GROUND_COL } from './aerialWorld.js';
import { rnd as H1 } from './pixelGround.js';
import { DEMS } from '../data/aerialDem.js';
import { groundZ, drive } from './ground.js';
import { lidarOf, lidarZ, lidarIn } from './lidar.js';

/** @type {Map<string, ((x: number, y: number) => number) | null>} */
const demCache = new Map();
/**
 * The real land's height at a world point (m), for a venue with one (js/data/aerialDem.js), or null.
 * @param {string} id @param {{ k: number, ox: number, oy: number }} [placed] where the course's map lies in the world
 * @returns {((x: number, y: number) => number) | null}
 */
export function demOf(id, placed) {
  const L = lidarOf(id);
  const key = (placed ? `${id}|${placed.k}|${placed.ox}|${placed.oy}` : id) + (L ? '|L' : '');
  if (demCache.has(key)) return demCache.get(key) ?? null;
  const d = DEMS[id];
  let f = null;
  if (d) {
    const bin = atob(d.b64), H = new Float32Array(d.nx * d.ny);
    for (let k = 0; k < H.length; k++) H[k] = 100 + (bin.charCodeAt(2 * k) | (bin.charCodeAt(2 * k + 1) << 8)) / 10;
    const fit = d.fit;
    // a world point to its map point, and that to the grid
    f = (/** @type {number} */ x0, /** @type {number} */ y0) => {
      let x = x0, y = y0;
      if (fit && placed) {
        const mx = (x0 - placed.ox) / placed.k, my = (placed.oy - y0) / placed.k;
        x = fit[0] * mx + fit[1] * my + fit[4]; y = fit[2] * mx + fit[3] * my + fit[5];
      }
      const fx = Math.max(0, Math.min(d.nx - 1.001, (x - d.x0) / d.step)), fy = Math.max(0, Math.min(d.ny - 1.001, (y - d.y0) / d.step));
      const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, w = fy - j, q = j * d.nx + i;
      return (H[q] * (1 - u) + H[q + 1] * u) * (1 - w) + (H[q + d.nx] * (1 - u) + H[q + d.nx + 1] * u) * w;
    };
  }
  // measured from the air (lidar.js, 4 m, in the same meters as the grid: no fit): that, eased into the grid at its edge
  if (L && !f) { // measured only from the air: that, its edge carried on past it
    f = (/** @type {number} */ x, /** @type {number} */ y) => {
      const xc = Math.min(Math.max(x, L.x0 + L.step), L.x0 + (L.nx - 1) * L.step), yc = Math.min(Math.max(y, L.y0 + L.step), L.y0 + (L.ny - 1) * L.step);
      return /** @type {number} */ (lidarZ(L, xc, yc));
    };
  } else if (L && f) {
    const g = f;
    f = (/** @type {number} */ x, /** @type {number} */ y) => {
      const e = lidarIn(L, x, y);
      if (e <= 8) return g(x, y);
      const z = /** @type {number} */ (lidarZ(L, x, y)), w = Math.min(1, (e - 8) / 60);
      return w >= 1 ? z : g(x, y) * (1 - w) + z * w;
    };
  }
  demCache.set(key, f);
  return f;
}

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./aerialWorld.js').AerialWorld} AerialWorld */
/**
 * @typedef {{ x0: number, y0: number, C: number, nx: number, ny: number, Z: Float32Array, col: string[][], off: Uint8Array,
 *   CR: Float32Array, RGB: Uint8Array, gnd?: import('./ground.js').Ground | null }} Terrain
 *   nx by ny cells of C meters from (x0, y0); Z the height at each of the (nx + 1) by (ny + 1) corners; col each
 *   cell's color in FAR steps, from its own near by to the land's far off
 */

const LAND_EX = 1.0, C = 16, PAD = 420, REACH = 3000, FAR = 10, NEAR_D = 140, FAR_D = 420;
// paved and built-on ground far off: one flat gray cell seen edge-on was a long gray bar across the
// hills, so from NEAR_D to FAR_D a cell eases to the land around it
const MADE = new Set(['asphalt', 'roof', 'concrete', 'water', 'track', 'sand']);

/**
 * @param {View} v @param {AerialWorld} aw @param {(p: number) => number} zLap the drawn height of the course at lap meter p
 * @param {string} rough the dry ground's color
 * @param {import('./ground.js').Ground | null} [gnd] the venue's one ground (ground.js): where it reaches, the land is
 *   it (eased to the land as below over its last 60 m), so the land, the course and all that stands on them agree
 * @returns {Terrain}
 */
export const buildTerrain = (v, aw, zLap, rough, gnd = null) => drive(buildTerrainSteps(v, aw, zLap, rough, gnd));
/** buildTerrain a few rows at a time (a generator: it yields between them)
 * @param {View} v @param {AerialWorld} aw @param {(p: number) => number} zLap @param {string} rough
 * @param {import('./ground.js').Ground | null} [gnd] @returns {Generator<void, Terrain>} */
export function* buildTerrainSteps(v, aw, zLap, rough, gnd = null) {
  const { X, Y, lap } = v, dem = demOf(v.sc.course.id, v.placed);
  // with the real land's heights: the land is those (as steep as the course's are drawn), and only what
  // the course's own heights differ from them by is spread out from the course as below, so the course still
  // lies on it exactly
  // (the hills a little steeper than they are, as the course's are: as steep as the course's they stood up as walls)
  const ground = dem ? (/** @type {number} */ x, /** @type {number} */ y) => dem(x, y) * LAND_EX : () => 0;
  const zOf = (/** @type {number} */ p) => zLap(p) - ground(X[p], Y[p]);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let p = 0; p < lap; p++) { x0 = Math.min(x0, X[p]); x1 = Math.max(x1, X[p]); y0 = Math.min(y0, Y[p]); y1 = Math.max(y1, Y[p]); }
  x0 -= PAD; y0 -= PAD; x1 += PAD; y1 += PAD;
  const nx = Math.ceil((x1 - x0) / C), ny = Math.ceil((y1 - y0) / C);
  // the course every 4 m, in buckets of 48 m (a flat array of buckets over the box, each point's height worked out once)
  const B = 48, bx0 = Math.floor(x0 / B) - 6, by0 = Math.floor(y0 / B) - 6;
  const bnx = Math.floor(x1 / B) + 7 - bx0, bny = Math.floor(y1 / B) + 7 - by0;
  /** @type {(number[] | undefined)[]} */ const grid = new Array(bnx * bny);
  const zP = new Float64Array(lap);
  let zSum = 0, zN = 0;
  for (let p = 0; p < lap; p += 4) {
    const k = (Math.floor(Y[p] / B) - by0) * bnx + Math.floor(X[p] / B) - bx0;
    (grid[k] ??= []).push(p);
    zP[p] = zOf(p); zSum += zP[p]; zN++;
  }
  const zMean = zSum / Math.max(1, zN), Z = new Float32Array((nx + 1) * (ny + 1)), DN = new Float32Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    if (!i && !(j & 3)) yield;
    const x = x0 + i * C, y = y0 + j * C, gx = Math.floor(x / B), gy = Math.floor(y / B);
    // how much of the venue's one ground this corner is: all of it, most often, and then only how far the course is matters
    const e = gnd ? Math.min(x - gnd.x0, gnd.x0 + gnd.nx * gnd.C - x, y - gnd.y0, gnd.y0 + gnd.ny * gnd.C - y) : 0;
    const kg = Math.max(0, Math.min(1, e / 60));
    if (gnd && kg === 1) {
      let dn = Infinity;
      for (let t = -5; t <= 5; t++) for (let u = -5; u <= 5; u++) {
        const c = grid[(gy + t - by0) * bnx + gx + u - bx0];
        if (c) for (const p of c) { const d2 = (X[p] - x) ** 2 + (Y[p] - y) ** 2; if (d2 < dn) dn = d2; }
      }
      DN[j * (nx + 1) + i] = Math.sqrt(dn); Z[j * (nx + 1) + i] = groundZ(gnd, x, y);
      continue;
    }
    // the heights of the course around it, the nearest counting most; far from any of it, the venue's mean
    let w = 1 / 250 ** 2, s = zMean * w, dn = Infinity, w2 = 1e-30, s2 = 0, pn = -1;
    for (let t = -5; t <= 5; t++) for (let u = -5; u <= 5; u++) {
      const c = grid[(gy + t - by0) * bnx + gx + u - bx0];
      if (c) for (const p of c) {
        const d2 = (X[p] - x) ** 2 + (Y[p] - y) ** 2, k = 1 / (d2 + 144) ** 1.3; // soft: nearest-only made cliffs between stretches
        w += k; s += zP[p] * k;
        const k2 = 1 / (d2 + 36) ** 2.5; w2 += k2; s2 += zP[p] * k2; // sharp: the nearest stretch, eased between two
        if (d2 < dn) { dn = d2; pn = p; }
      }
    }
    // by the course, its own height: smoothed, the land stood meters above the stadium's track (the camera under it,
    // the sky a wall of grass) and below a switchback's upper leg (a trail in the sky)
    const zs = w2 > 1e-29 ? s2 / w2 : s / w;
    DN[j * (nx + 1) + i] = Math.sqrt(dn);
    const zRaw = ground(x, y) + zs + (s / w - zs) * Math.max(0, Math.min(1, (Math.sqrt(dn) - 10) / 150));
    // beside the trail the land rises no steeper than a bank (1 in 4) above the course nearest it: the real sidehill
    // cuts, seen through this lens, stood up as walls filling the sky over the trail
    // (level with the trail to 2 m past its edge: higher, the land beside it stood over the lens)
    const lim = pn >= 0 ? 0.25 * Math.max(0, Math.sqrt(dn) - (v.hwL?.[pn] ?? 3) - 2) : Infinity, zc = pn >= 0 ? zLap(pn) : 0;
    // (what stands above that is pressed down, not cut off: cut off, the bank was one flat wedge)
    // only by the trail: from 40 m out it eases back to the land as it is, so a real hill seen over the course still
    // stands as high as it does (and there's no step where the easing ends)
    const ease = Math.max(0, Math.min(1, (140 - Math.sqrt(dn)) / 100));
    Z[j * (nx + 1) + i] = zRaw <= zc + lim ? zRaw : zRaw - (zRaw - zc - lim) * 0.7 * ease;
    if (gnd && kg > 0) Z[j * (nx + 1) + i] += (groundZ(gnd, x, y) - Z[j * (nx + 1) + i]) * kg;
  }
  // a cell's color: what most of the map under it is, a shade either way so the land isn't one flat sheet
  /** @type {string[]} */ const own = new Array(nx * ny);
  const made = new Uint8Array(nx * ny);
  const land = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!i && !(j & 7)) yield;
    /** @type {Record<string, number>} */ const n = {};
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const g = aw.kind(x0 + (i + (a + 0.5) / 3) * C, y0 + (j + (b + 0.5) / 3) * C) ?? 'dry';
      n[g] = (n[g] ?? 0) + 1;
    }
    let best = 'dry', bn = -1;
    for (const g in n) if (n[g] > bn) { bn = n[g]; best = g; }
    let c = GROUND_COL[best] ?? rough;
    if (best === 'tree') c = mix(rough, '#5d6232', 0.22); // a grove: its canopy darkens the land a little (its trees stand on it)
    else if (best === 'roof') c = GROUND_COL.concrete ?? rough;
    const k = j * nx + i, jit = (H1(i * 131 + j, 917) - 0.5) * 0.025;
    own[k] = shade(c, jit); made[k] = MADE.has(best) ? 1 : 0;
    land.set(hexToRgb(MADE.has(best) ? mix(rough, '#7d7a4a', (n.tree ?? 0) / 9) : c), k * 3);
  }
  // each cell lit by its slope against the sun: one flat color, a hillside read as a wall
  const az = (v.sc.theme.sun?.[0] ?? 0.3) * Math.PI * 2, el = 0.55, N1 = nx + 1;
  const Lx = Math.cos(az) * Math.cos(el), Ly = Math.sin(az) * Math.cos(el), Lz = Math.sin(el);
  /** @param {number} i @param {number} j */
  const light = (i, j) => { // the slope over the cells around it: cell by cell the shading was a patchwork of slabs
    const ia = Math.max(0, i - 2), ib = Math.min(nx, i + 3), ja = Math.max(0, j - 2), jb = Math.min(ny, j + 3);
    const gx = (Z[j * N1 + ib] + Z[(j + 1) * N1 + ib] - Z[j * N1 + ia] - Z[(j + 1) * N1 + ia]) / (2 * (ib - ia) * C);
    const gy = (Z[jb * N1 + i] + Z[jb * N1 + i + 1] - Z[ja * N1 + i] - Z[ja * N1 + i + 1]) / (2 * (jb - ja) * C);
    const L = Math.hypot(gx, gy, 1);
    return Math.max(-0.22, Math.min(0.16, ((-gx * Lx - gy * Ly + Lz) / L - Lz) * 0.7));
  };
  // far off, the land's color spread over 5 by 5 cells: cell by cell it was stripes of gold and
  // olive across each far hillside
  // (colors as numbers from here on: thousands of cells, ten steps each)
  const col = new Int32Array(nx * ny * FAR), byte = (/** @type {number} */ q) => Math.max(0, Math.min(255, Math.round(q)));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!i && !(j & 7)) yield;
    let r = 0, g = 0, b = 0, w = 0;
    for (let t = -2; t <= 2; t++) for (let u = -2; u <= 2; u++) {
      const a = i + u, c = j + t;
      if (a < 0 || c < 0 || a >= nx || c >= ny) continue;
      const q = (c * nx + a) * 3, kw = 3 - Math.max(Math.abs(u), Math.abs(t));
      r += land[q] * kw; g += land[q + 1] * kw; b += land[q + 2] * kw; w += kw;
    }
    const k = j * nx + i, far = (byte(r / w) << 16) | (byte(g / w) << 8) | byte(b / w), lit = light(i, j);
    // a field or a grove is half the land around it even close by: its own color alone, square by square, was a
    // hillside of hard-edged blocks; a parking lot or the track keeps more of its own
    const k0 = made[k] ? 0.3 : 0.55, me = hexInt(own[k]), to = lit < 0 ? 0 : 0xffffff, by = Math.abs(lit);
    for (let s = 0; s < FAR; s++) col[k * FAR + s] = mixInt(mixInt(me, far, k0 + (1 - k0) * s / (FAR - 1)), to, by);
  }
  // and each cell's color as the 3 by 3 round it: cell by cell, a far hillside was a stack of flat slabs
  // (kept as numbers too, for the pieces a middle-distance cell is shaded in between its corners)
  /** @type {string[][]} */ const soft = new Array(nx * ny);
  const RGB = new Uint8Array(nx * ny * FAR * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!i && !(j & 7)) yield;
    /** @type {string[]} */ const own = (soft[j * nx + i] = []);
    for (let s = 0; s < FAR; s++) {
      let r = 0, g = 0, b = 0, w = 0;
      for (let t = -1; t <= 1; t++) for (let u = -1; u <= 1; u++) {
        const a = i + u, c = j + t;
        if (a < 0 || c < 0 || a >= nx || c >= ny) continue;
        const q = col[(c * nx + a) * FAR + s], kw = u || t ? 1 : 2;
        r += (q >> 16) * kw; g += ((q >> 8) & 255) * kw; b += (q & 255) * kw; w += kw;
      }
      const o = ((j * nx + i) * FAR + s) * 3;
      own.push(hexOf(((RGB[o] = byte(r / w)) << 16) | ((RGB[o + 1] = byte(g / w)) << 8) | (RGB[o + 2] = byte(b / w))));
    }
  }
  // the cells well clear of the course (not under its shoulder), which may stand up in front of what is behind them
  const off = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    off[j * nx + i] = Math.min(DN[j * N1 + i], DN[j * N1 + i + 1], DN[(j + 1) * N1 + i], DN[(j + 1) * N1 + i + 1]) > 34 ? 1 : 0;
  }
  // each corner's color close by, the cells around it averaged: near cells are drawn in pieces shaded between their
  // corners, as one flat color each a hillside beside the trail was a wall of hard-edged boxes
  const CR = new Float32Array(N1 * (ny + 1) * 3);
  yield;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    if (!i && !(j & 15)) yield;
    let r = 0, g = 0, b = 0, w = 0;
    for (const [a, c] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) {
      if (a < 0 || c < 0 || a >= nx || c >= ny) continue;
      const q = col[(c * nx + a) * FAR]; r += q >> 16; g += (q >> 8) & 255; b += q & 255; w++;
    }
    CR.set([r / w, g / w, b / w], (j * N1 + i) * 3);
  }
  return { x0, y0, C, nx, ny, Z, col: soft, off, CR, RGB, gnd };
}

const MARK_D = 220, MARKS = 12, LOD_D = 260, SHRUB_D = 620, BLEND_D = 650;

/** A corner's far color (step st), the cells around it averaged @param {Terrain} T @param {number} a @param {number} b
 * @param {number} st @returns {number[]} */
function cornerRGB(T, a, b, st) {
  const { nx, ny, RGB } = T, o = [0, 0, 0];
  let w = 0;
  for (let c = b - 1; c <= b; c++) for (let e = a - 1; e <= a; e++) {
    if (e < 0 || c < 0 || e >= nx || c >= ny) continue;
    const q = ((c * nx + e) * FAR + st) * 3;
    o[0] += RGB[q]; o[1] += RGB[q + 1]; o[2] += RGB[q + 2]; w++;
  }
  return o.map((x) => x / (w || 1));
} // past LOD_D the land in cells of 2 by 2
/**
 * Scrub, dry grass and stones dotted over a near cell, fixed to the ground (seeded by the cell), so
 * a hillside isn't one flat sheet of color: more of them show as the cell comes nearer.
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Terrain} T @param {number} i @param {number} j
 * @param {number} d @param {(col: string, d: number) => string} fog
 */
function marks(v, ctx, T, i, j, d, fog) {
  const base = T.col[j * T.nx + i][0];
  let n = Math.round(MARKS * Math.min(1, (MARK_D - d) / 60));
  if (d < 120) { // near, as many as the cell covers art pixels (one to 60 of them): a bank beside the trail is big in view
    const q = v.scn?.lq ?? 1 / 3, xa = T.x0 + i * T.C, ya = T.y0 + j * T.C;
    const cs = [[xa, ya], [xa + T.C, ya], [xa + T.C, ya + T.C], [xa, ya + T.C]].map(([x, y]) => v.proj(x, y, terrainZ(T, x, y)));
    if (cs.every(Boolean)) {
      let A = 0;
      for (let k = 0; k < 4; k++) { const a = /** @type {any} */ (cs[k]), b = /** @type {any} */ (cs[(k + 1) % 4]); A += a.x * b.y - b.x * a.y; }
      n = Math.max(n, Math.min(360, Math.round((Math.abs(A) / 2) * q * q / 60)));
    } else n = Math.max(n, 200);
  }
  const pal = [fog(shade(base, -0.38), d), fog(mix(base, '#5d6a34', 0.55), d), fog(shade(base, 0.22), d), fog(mix(base, '#3f4a26', 0.7), d)];
  const id = j * 7919 + i * 104729, ap = 1 / (v.sc.dpr || 1); // one art pixel, in the ctx's units
  for (let t = 0; t < n; t++) {
    const u = H1(id + t, 401), w = H1(id + t, 402), x = T.x0 + (i + u) * T.C, y = T.y0 + (j + w) * T.C;
    const p = v.proj(x, y, terrainZ(T, x, y) + 0.05);
    // (one under the lens was a slab across the sky)
    if (!p || p.d < 5 || p.x < -8 || p.x > v.sc.W + 8) continue;
    const kind = Math.floor(H1(id + t, 403) * 4), r = (kind === 2 ? 0.25 : 0.55 + H1(id + t, 404) * 0.6) * p.k;
    if (t % 2 && d < 90) { // a tuft of dry grass: a few blades standing up from the slope
      const bh = (0.35 + H1(id + t, 405) * 0.4) * p.k;
      if (bh < ap * 1.5) continue;
      ctx.fillStyle = t % 4 === 1 ? pal[0] : pal[2];
      const hh = Math.min(bh, ap * 9), sp = Math.min(Math.max(ap, 0.12 * p.k), ap * 2);
      for (let q = -1; q <= 1; q++) ctx.fillRect(p.x + q * sp, p.y - hh * (1 - Math.abs(q) * 0.35), ap, hh * (1 - Math.abs(q) * 0.35));
      continue;
    }
    if (r * 2 < ap * 0.8) continue; // under an art pixel it would only shimmer
    // close by no bigger than a few art pixels: life size under the lens, a mark was a slab across the view
    const w2 = Math.min(ap * 6, Math.max(ap, r * 2)), h2 = Math.min(ap * 4, Math.max(ap, r * (kind === 2 ? 0.6 : 1.1)));
    ctx.fillStyle = pal[kind];
    ctx.fillRect(p.x - w2 / 2, p.y - h2, w2, h2);
  }
}

/** the land's height at a world point (the venue's mean off the mesh) @param {Terrain} T @param {number} x @param {number} y */
export function terrainZ(T, x, y) {
  const g = T.gnd;
  if (g) { // on the one ground where it reaches (the mesh's own corners there are it, but between them it curves)
    const e = Math.min(x - g.x0, g.x0 + g.nx * g.C - x, y - g.y0, g.y0 + g.ny * g.C - y);
    if (e >= 60) return groundZ(g, x, y);
    if (e > 0) return terrainMesh(T, x, y) + (groundZ(g, x, y) - terrainMesh(T, x, y)) * (e / 60);
  }
  return terrainMesh(T, x, y);
}
/** the mesh's own height at a world point, straight between its corners @param {Terrain} T @param {number} x @param {number} y */
function terrainMesh(T, x, y) {
  const fx = (x - T.x0) / T.C, fy = (y - T.y0) / T.C;
  const i = Math.max(0, Math.min(T.nx - 1, Math.floor(fx))), j = Math.max(0, Math.min(T.ny - 1, Math.floor(fy)));
  const u = Math.max(0, Math.min(1, fx - i)), w = Math.max(0, Math.min(1, fy - j)), N = T.nx + 1;
  const a = T.Z[j * N + i], b = T.Z[j * N + i + 1], c = T.Z[(j + 1) * N + i], d = T.Z[(j + 1) * N + i + 1];
  return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
}

/**
 * The land in view, far cells first, hazed with distance; the course and its shoulder go down over it.
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Terrain} T @param {(col: string, d: number) => string} fog
 */
export function drawTerrain(v, ctx, T, fog) {
  const cam = v.cam, fx = v.cy_, fy = v.sy_, { x0, y0, nx, ny } = T, N = nx + 1;
  const i0 = Math.max(0, Math.floor((cam.x - REACH - x0) / C)), i1 = Math.min(nx - 1, Math.ceil((cam.x + REACH - x0) / C));
  const j0 = Math.max(0, Math.floor((cam.y - REACH - y0) / C)), j1 = Math.min(ny - 1, Math.ceil((cam.y + REACH - y0) / C));
  /** @type {number[]} */ const list = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const L = lod(T, i, j, cam);
    if (!L || L.d > REACH) continue;
    const d = L.d, cx = x0 + (i + L.k / 2) * C - cam.x, cy = y0 + (j + L.k / 2) * C - cam.y;
    const fwd = cx * fx + cy * fy, lat = Math.abs(-cx * fy + cy * fx);
    if (fwd < -C * 2 * L.k || lat > fwd * 1.5 + C * 3 * L.k) continue; // behind the lens or well out of the side of the view
    if (stands(v, T, i, j, d, cx, cy)) continue; // drawn with the things it stands in front of (terrainItems)
    list.push(Math.round(d) * 1e7 + j * N + i);
  }
  list.sort((a, b) => b - a);
  for (const key of list) {
    const d = Math.floor(key / 1e7), id = key - d * 1e7, j = Math.floor(id / N), i = id - j * N;
    cell(v, ctx, T, i, j, d, fog, lod(T, i, j, v.cam)?.k ?? 1);
  }
}

/**
 * How a cell is drawn at the lens's distance: past LOD_D the land goes in blocks of 2 by 2, and the block as a
 * whole decides (by its own middle), so along the change no cell is left to nobody and none drawn twice. Null: not
 * drawn (another cell's block covers it). @param {Terrain} T @param {number} i @param {number} j
 * @param {{ x: number, y: number }} cam @returns {{ k: number, d: number } | null}
 */
function lod(T, i, j, cam) {
  const { x0, y0, nx, ny } = T, bi = i & ~1, bj = j & ~1;
  if (bi + 2 <= nx && bj + 2 <= ny && Math.hypot(x0 + (bi + 1) * C - cam.x, y0 + (bj + 1) * C - cam.y) > LOD_D) {
    if (i !== bi || j !== bj) return null;
    return { k: 2, d: Math.hypot(x0 + (bi + 1) * C - cam.x, y0 + (bj + 1) * C - cam.y) };
  }
  return { k: 1, d: Math.hypot(x0 + (i + 0.5) * C - cam.x, y0 + (j + 0.5) * C - cam.y) };
}

/** one cell of the land, d from the lens @param {View} v @param {CanvasRenderingContext2D} ctx @param {Terrain} T
 * @param {number} i @param {number} j @param {number} d @param {(col: string, d: number) => string} fog
 * @param {number} k cells across (2 past LOD_D) */
function cell(v, ctx, T, i, j, d, fog, k) {
  const { x0, y0, nx, Z, col } = T, N = nx + 1, xa = x0 + i * C, ya = y0 + j * C, kC = k * C;
  const n = d < 40 ? 4 : d < NEAR_D ? 2 : 1;
  if (n > 1) { // in n by n pieces, each its corners' colors and heights eased between
    const { CR } = T, q = (/** @type {number} */ a, /** @type {number} */ b) => (b * N + a) * 3;
    const c00 = q(i, j), c10 = q(i + 1, j), c01 = q(i, j + 1), c11 = q(i + 1, j + 1);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const u = (a + 0.5) / n, w = (b + 0.5) / n, m = [0, 1, 2].map((e) => (CR[c00 + e] * (1 - u) + CR[c10 + e] * u) * (1 - w)
          + (CR[c01 + e] * (1 - u) + CR[c11 + e] * u) * w);
      const pts = [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]].map(/** @returns {[number, number, number]} */ ([s, t]) => {
        const x = xa + (s / n) * C, y = ya + (t / n) * C; return [x, y, terrainZ(T, x, y)];
      });
      // a piece the lens stands in: clipped at the lens it filled the view (the course is drawn over there)
      if (pts.some(([x, y, z]) => v.cs3(x, y, z)[2] < 1.5)) continue;
      v.poly(ctx, pts, fog(rgbToHex(m[0], m[1], m[2]), d), true);
    }
  } else {
    const st = Math.round(Math.max(0, Math.min(1, (d - NEAR_D) / (FAR_D - NEAR_D))) * (FAR - 1));
    if (d < BLEND_D) { // in 2 by 2 pieces, each shaded between the corners: one flat color a cell, a green field on
      // a gold hillside was a hard-edged square
      const c4 = [[i, j], [i + k, j], [i, j + k], [i + k, j + k]].map(([a, b]) => cornerRGB(T, a, b, st));
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
        const u = (a + 0.5) / 2, w = (b + 0.5) / 2, m = [0, 1, 2].map((e) => (c4[0][e] * (1 - u) + c4[1][e] * u) * (1 - w)
            + (c4[2][e] * (1 - u) + c4[3][e] * u) * w);
        const pts = [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]].map(/** @returns {[number, number, number]} */ ([p, q]) => {
          const x = xa + (p / 2) * kC, y = ya + (q / 2) * kC; return [x, y, terrainZ(T, x, y)];
        });
        v.poly(ctx, pts, fog(rgbToHex(m[0], m[1], m[2]), d), true);
      }
    } else {
      v.poly(ctx, [[xa, ya, Z[j * N + i]], [xa + kC, ya, Z[j * N + i + k]], [xa + kC, ya + kC, Z[(j + k) * N + i + k]],
        [xa, ya + kC, Z[(j + k) * N + i]]], fog(col[j * nx + i][st], d), true);
    }
  }
  if (d < MARK_D) marks(v, ctx, T, i, j, d, fog);
  else if (d < SHRUB_D) shrubs(v, ctx, T, i, j, k, d, fog);
}

/**
 * Past the near marks, the chaparral: a few dark bushes on each cell, meters across, so a far hillside reads as
 * the dry grass dotted with scrub it is, not one sheet of color. @param {View} v @param {CanvasRenderingContext2D} ctx
 * @param {Terrain} T @param {number} i @param {number} j @param {number} k cells across (2 past LOD_D)
 * @param {number} d @param {(col: string, d: number) => string} fog
 */
function shrubs(v, ctx, T, i, j, k, d, fog) {
  const n = 3 * k * k, ap = 1 / (v.sc.dpr || 1), id = j * 7919 + i * 104729;
  const dark = fog('#4b5530', d), mid = fog('#626a3a', d);
  for (let t = 0; t < n; t++) {
    if (H1(id + t, 411) > 0.55) continue;
    const x = T.x0 + (i + H1(id + t, 412) * k) * T.C, y = T.y0 + (j + H1(id + t, 413) * k) * T.C;
    const p = v.proj(x, y, terrainZ(T, x, y));
    if (!p || p.d < 8 || p.x < -8 || p.x > v.sc.W + 8) continue;
    const sz = 1.6 + H1(id + t, 414) * 2.6, w = Math.max(ap, sz * p.k), h = Math.max(ap, sz * 0.55 * p.k);
    if (w > ap * 16) continue;
    ctx.fillStyle = H1(id + t, 415) < 0.5 ? dark : mid;
    ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  }
}

/**
 * Whether a cell (d from the lens, its middle cx, cy from it) is drawn sorted in with what stands on the land:
 * well clear of the course and not behind the lens. @param {View} v @param {Terrain} T
 * @param {number} i @param {number} j @param {number} d @param {number} cx @param {number} cy
 */
function stands(v, T, i, j, d, cx, cy) {
  // all of it (a crest hides what is past it as much as a steep face does), but under the shoulder: that lies on it
  return !!T.off[j * T.nx + i] && d >= 6 && cx * v.cy_ + cy * v.sy_ >= -C;
}

/**
 * The hillsides that face the lens, clear of the course, as items sorted in with the trees and runners: drawn
 * only under everything, a hill beside the course was painted over by the trees, the course and the runners
 * beyond it. Each sorts by its far corner, so what stands on it comes after it.
 * @param {View} v @param {Terrain} T @param {import('./chase.js').Item[]} items
 */
export function terrainItems(v, T, items) {
  const S = v._S ?? [];
  if (!S.length) return;
  const cam = v.cam, fx = v.cy_, fy = v.sy_, { x0, y0, nx, ny } = T;
  const i0 = Math.max(0, Math.floor((cam.x - REACH - x0) / C)), i1 = Math.min(nx - 1, Math.ceil((cam.x + REACH - x0) / C));
  const j0 = Math.max(0, Math.floor((cam.y - REACH - y0) / C)), j1 = Math.min(ny - 1, Math.ceil((cam.y + REACH - y0) / C));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const L = lod(T, i, j, cam);
    if (!L || L.d > REACH) continue;
    const d = L.d, k = L.k, cx = x0 + (i + k / 2) * C - cam.x, cy = y0 + (j + k / 2) * C - cam.y;
    const fwd = cx * fx + cy * fy, lat = Math.abs(-cx * fy + cy * fx);
    if (fwd < -C * 2 * k || lat > fwd * 1.5 + C * 3 * k) continue; // as drawTerrain culls
    if (!stands(v, T, i, j, d, cx, cy)) continue;
    let far = 0;
    for (const [u, w] of [[0, 0], [k, 0], [0, k], [k, k]]) {
      far = Math.max(far, (x0 + (i + u) * C - cam.x) * fx + (y0 + (j + w) * C - cam.y) * fy);
    }
    items.push({ s: v.sAtDepth(S, far + 0.5), d: far + 0.5, k: 'scn', land: true, draw: (ctx, fog) => cell(v, ctx, T, i, j, d, fog, k) });
  }
}
