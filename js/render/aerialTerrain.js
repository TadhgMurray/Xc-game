// The ground of a venue that has a map of it (js/data/aerials.js), as a mesh round the whole course in
// the behind view: its height worked out from the course's own heights near each point, its colour
// from the map (lawns, car parks, the track, dry hillside). The course and its verge are drawn on
// top of it. Without it the view had ground only along the course itself, so where the course comes
// back near itself (the stadium seen from the Return Airstrip, Reservoir Hill from the Valley Loop)
// the far stretch, its stands and its finish arch hung in the sky with nothing under them.

import { shade, mix, hexToRgb, rgbToHex } from '../util.js';
import { GROUND_COL } from './aerialWorld.js';
import { rnd as H1 } from './pixelGround.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./aerialWorld.js').AerialWorld} AerialWorld */
/**
 * @typedef {{ x0: number, y0: number, C: number, nx: number, ny: number, Z: Float32Array, col: string[][] }} Terrain
 *   nx by ny cells of C metres from (x0, y0); Z the height at each of the (nx + 1) by (ny + 1) corners; col each
 *   cell's colour in FAR steps, from its own near by to the land's far off
 */

const C = 24, PAD = 420, REACH = 700, FAR = 5, NEAR_D = 140, FAR_D = 420;
// paved and built-on ground far off: one flat grey cell seen edge-on was a long grey bar across the
// hills, so from NEAR_D to FAR_D a cell eases to the land round it
const MADE = new Set(['asphalt', 'roof', 'concrete', 'water', 'track', 'sand']);

/**
 * @param {View} v @param {AerialWorld} aw @param {(p: number) => number} zLap the drawn height of the course at lap metre p
 * @param {string} rough the dry ground's colour
 * @returns {Terrain}
 */
export function buildTerrain(v, aw, zLap, rough) {
  const { X, Y, lap } = v;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let p = 0; p < lap; p++) { x0 = Math.min(x0, X[p]); x1 = Math.max(x1, X[p]); y0 = Math.min(y0, Y[p]); y1 = Math.max(y1, Y[p]); }
  x0 -= PAD; y0 -= PAD; x1 += PAD; y1 += PAD;
  const nx = Math.ceil((x1 - x0) / C), ny = Math.ceil((y1 - y0) / C);
  // the course every 4 m, in buckets of 48 m
  const B = 48, grid = new Map();
  let zSum = 0, zN = 0;
  for (let p = 0; p < lap; p += 4) {
    const k = `${Math.floor(X[p] / B)},${Math.floor(Y[p] / B)}`;
    let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(p);
    zSum += zLap(p); zN++;
  }
  const zMean = zSum / Math.max(1, zN), Z = new Float32Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * C, y = y0 + j * C, gx = Math.floor(x / B), gy = Math.floor(y / B);
    // the heights of the course round it, the nearest counting most; far from any of it, the venue's mean
    let w = 1 / 250 ** 2, s = zMean * w, dn = Infinity, w2 = 1e-30, s2 = 0;
    for (let u = -5; u <= 5; u++) for (let t = -5; t <= 5; t++) for (const p of grid.get(`${gx + u},${gy + t}`) ?? []) {
      const d2 = (X[p] - x) ** 2 + (Y[p] - y) ** 2, k = 1 / (d2 + 144) ** 1.3; // soft: nearest-only made cliffs between stretches
      w += k; s += zLap(p) * k;
      const k2 = 1 / (d2 + 36) ** 2.5; w2 += k2; s2 += zLap(p) * k2; // sharp: the nearest stretch, eased between two
      dn = Math.min(dn, d2);
    }
    // by the course, its own height: smoothed, the land stood metres above the stadium's track (the camera under it,
    // the sky a wall of grass) and below a switchback's upper leg (a trail in the sky)
    const zs = w2 > 1e-29 ? s2 / w2 : s / w;
    Z[j * (nx + 1) + i] = zs + (s / w - zs) * Math.max(0, Math.min(1, (Math.sqrt(dn) - 10) / 150));
  }
  // a cell's colour: what most of the map under it is, a shade either way so the land isn't one flat sheet
  /** @type {string[]} */ const own = new Array(nx * ny);
  const made = new Uint8Array(nx * ny);
  const land = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    /** @type {Record<string, number>} */ const n = {};
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const g = aw.kind(x0 + (i + (a + 0.5) / 3) * C, y0 + (j + (b + 0.5) / 3) * C) ?? 'dry';
      n[g] = (n[g] ?? 0) + 1;
    }
    let best = 'dry', bn = -1;
    for (const g in n) if (n[g] > bn) { bn = n[g]; best = g; }
    let c = GROUND_COL[best] ?? rough;
    if (best === 'tree') c = mix(rough, '#4d5a2e', 0.45); // a grove from afar: its canopy darkens the land
    else if (best === 'roof') c = GROUND_COL.concrete ?? rough;
    const k = j * nx + i, jit = (H1(i * 131 + j, 917) - 0.5) * 0.04;
    own[k] = shade(c, jit); made[k] = MADE.has(best) ? 1 : 0;
    land.set(hexToRgb(MADE.has(best) ? mix(rough, '#7d7a4a', (n.tree ?? 0) / 9) : c), k * 3);
  }
  // each cell lit by its slope against the sun: one flat colour, a hillside read as a wall
  const az = (v.sc.theme.sun?.[0] ?? 0.3) * Math.PI * 2, el = 0.55, N1 = nx + 1;
  const Lx = Math.cos(az) * Math.cos(el), Ly = Math.sin(az) * Math.cos(el), Lz = Math.sin(el);
  /** @param {number} i @param {number} j */
  const light = (i, j) => {
    const a = Z[j * N1 + i], b = Z[j * N1 + i + 1], c = Z[(j + 1) * N1 + i], d = Z[(j + 1) * N1 + i + 1];
    const gx = (b - a + d - c) / (2 * C), gy = (c - a + d - b) / (2 * C), L = Math.hypot(gx, gy, 1);
    return Math.max(-0.32, Math.min(0.22, ((-gx * Lx - gy * Ly + Lz) / L - Lz) * 0.9));
  };
  // far off, the land's colour spread over 5 by 5 cells: cell by cell it was stripes of gold and
  // olive across each far hillside
  /** @type {string[][]} */ const col = new Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let r = 0, g = 0, b = 0, w = 0;
    for (let t = -2; t <= 2; t++) for (let u = -2; u <= 2; u++) {
      const a = i + u, c = j + t;
      if (a < 0 || c < 0 || a >= nx || c >= ny) continue;
      const q = (c * nx + a) * 3, kw = 3 - Math.max(Math.abs(u), Math.abs(t));
      r += land[q] * kw; g += land[q + 1] * kw; b += land[q + 2] * kw; w += kw;
    }
    const k = j * nx + i, far = rgbToHex(r / w, g / w, b / w), lit = light(i, j);
    // a field or a grove is half the land round it even close by: its own colour alone, square by square, was a
    // hillside of hard-edged blocks; a car park or the track keeps more of its own
    const k0 = made[k] ? 0.3 : 0.55;
    col[k] = Array.from({ length: FAR }, (_, s) => shade(mix(own[k], far, k0 + (1 - k0) * s / (FAR - 1)), lit));
  }
  return { x0, y0, C, nx, ny, Z, col };
}

const MARK_D = 220, MARKS = 26;
/**
 * Scrub, dry grass and stones dotted over a near cell, fixed to the ground (seeded by the cell), so
 * a hillside isn't one flat sheet of colour: more of them show as the cell comes nearer.
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Terrain} T @param {number} i @param {number} j
 * @param {number} d @param {(col: string, d: number) => string} fog
 */
function marks(v, ctx, T, i, j, d, fog) {
  const base = T.col[j * T.nx + i][0], n = Math.round(MARKS * Math.min(1, (MARK_D - d) / 60));
  const pal = [fog(shade(base, -0.38), d), fog(mix(base, '#5d6a34', 0.55), d), fog(shade(base, 0.22), d), fog(mix(base, '#3f4a26', 0.7), d)];
  const id = j * 7919 + i * 104729, ap = 1 / (v.sc.dpr || 1); // one art pixel, in the ctx's units
  for (let t = 0; t < n; t++) {
    const u = H1(id + t, 401), w = H1(id + t, 402), x = T.x0 + (i + u) * T.C, y = T.y0 + (j + w) * T.C;
    const p = v.proj(x, y, terrainZ(T, x, y) + 0.05);
    if (!p || p.x < -8 || p.x > v.sc.W + 8) continue;
    const kind = Math.floor(H1(id + t, 403) * 4), r = (kind === 2 ? 0.25 : 0.55 + H1(id + t, 404) * 0.6) * p.k;
    if (r * 2 < ap * 0.8) continue; // under an art pixel it would only shimmer
    const w2 = Math.max(ap, r * 2), h2 = Math.max(ap, r * (kind === 2 ? 0.6 : 1.1));
    ctx.fillStyle = pal[kind];
    ctx.fillRect(p.x - w2 / 2, p.y - h2, w2, h2);
  }
}

/** the land's height at a world point (the venue's mean off the mesh) @param {Terrain} T @param {number} x @param {number} y */
export function terrainZ(T, x, y) {
  const fx = (x - T.x0) / T.C, fy = (y - T.y0) / T.C;
  const i = Math.max(0, Math.min(T.nx - 1, Math.floor(fx))), j = Math.max(0, Math.min(T.ny - 1, Math.floor(fy)));
  const u = Math.max(0, Math.min(1, fx - i)), w = Math.max(0, Math.min(1, fy - j)), N = T.nx + 1;
  const a = T.Z[j * N + i], b = T.Z[j * N + i + 1], c = T.Z[(j + 1) * N + i], d = T.Z[(j + 1) * N + i + 1];
  return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
}

/**
 * The land in view, far cells first, hazed with distance; the course and its verge go down over it.
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Terrain} T @param {(col: string, d: number) => string} fog
 */
export function drawTerrain(v, ctx, T, fog) {
  const cam = v.cam, fx = v.cy_, fy = v.sy_, { x0, y0, nx, ny, Z, col } = T, N = nx + 1;
  const i0 = Math.max(0, Math.floor((cam.x - REACH - x0) / C)), i1 = Math.min(nx - 1, Math.ceil((cam.x + REACH - x0) / C));
  const j0 = Math.max(0, Math.floor((cam.y - REACH - y0) / C)), j1 = Math.min(ny - 1, Math.ceil((cam.y + REACH - y0) / C));
  /** @type {number[]} */ const list = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const cx = x0 + (i + 0.5) * C - cam.x, cy = y0 + (j + 0.5) * C - cam.y, d = Math.hypot(cx, cy);
    if (d > REACH) continue;
    const fwd = cx * fx + cy * fy, lat = Math.abs(-cx * fy + cy * fx);
    if (fwd < -C || lat > fwd * 1.5 + C * 1.5) continue; // behind the lens or well out of the side of the view
    list.push(Math.round(d) * 1e7 + j * N + i);
  }
  list.sort((a, b) => b - a);
  for (const key of list) {
    const d = Math.floor(key / 1e7), id = key - d * 1e7, j = Math.floor(id / N), i = id - j * N;
    const xa = x0 + i * C, ya = y0 + j * C;
    v.poly(ctx, [[xa, ya, Z[j * N + i]], [xa + C, ya, Z[j * N + i + 1]], [xa + C, ya + C, Z[(j + 1) * N + i + 1]],
      [xa, ya + C, Z[(j + 1) * N + i]]], fog(col[j * nx + i][Math.round(Math.max(0, Math.min(1, (d - NEAR_D) / (FAR_D - NEAR_D))) * (FAR - 1))], d), true);
    if (d < MARK_D) marks(v, ctx, T, i, j, d, fog);
  }
}
