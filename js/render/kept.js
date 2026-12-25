// Things that stand still in the behind view (chase.js), kept as the corners of their faces: worked out once from the code
// that draws them (keptOf), then every frame only put through the lens, straight into the 3D picture's list of shapes
// (GroundGL). Drawn a face at a time through the canvas's stand-in (RecCtx), each was a path, a color written out and read
// back, a cut at the near plane and a box of its own, some thousands of them a frame. The same numbers are worked out in the
// same order, so the picture is the same to the pixel (tools/gpucount.cjs --ways 9 --off kept).

import { clamp, hexInt, mixInt } from '../util.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chaseGL.js').GroundGL} GroundGL */
/** the lens's near plane (chase.js's), and numbers a shape's corner (chaseGL.js's SPR) */ const NEAR = 0.35, SPR = 7;
/** an alpha that goes by how far off the thing is, for ctx.globalAlpha while a thing is kept (chain-link's) */
export const VEIL = -1;
/** VEIL's alpha d meters off @param {number} d */
export const veil = (d) => 0.16 + 0.14 * Math.min(1, d / 120);

/**
 * A thing kept: P its faces' corners, twelve numbers a face; C each face's color, by its place in cols; A its alpha; cull: which
 * way each faces and from where (nx, ny, x, y: only drawn from in front; nx NaN: from anywhere), or null; cols: the colors in the
 * clear, and how much each is darkened once it's in the haze; rx, ry: from where its haze is measured; x, y, z, r: a ball it is in
 * @typedef {{ P: Float64Array, C: Uint8Array, A: Float64Array, cull: Float64Array | null, cols: { c: number, k: number }[], rx: number, ry: number,
 *   x: number, y: number, z: number, r: number }} Kept
 */

/**
 * The view as a thing is drawn to be kept: poly notes its faces. far: where the thing's haze is measured from (set by the
 * drawing); cull: what the next face faces. @typedef {View & { keeps: View, ref: number[], cull: number[] | null }} Keeper
 */
/** @type {WeakMap<View, Keeper>} */ const KEEPERS = new WeakMap();
/** @type {{ p: number[], c: string, a: number, cull: number[] | null }[]} the faces of the thing being kept */ let faces = [];
/** a stand-in for the canvas: only its alpha is asked about */ const CTX = { globalAlpha: 1 };
/** a color darkened after the haze, while a thing is kept @param {string} c @param {number} k */
export const darker = (c, k) => `${c}|${k}`;

/** @param {View} v @returns {Keeper} */
function keeperOf(v) {
  let w = KEEPERS.get(v);
  if (w) return w;
  w = /** @type {Keeper} */ (Object.create(v));
  w.keeps = v; w.glv = null; w.ref = [NaN, NaN]; w.cull = null;
  w.poly = (_c, pts, col) => {
    faces.push({ p: pts.flatMap((q) => [q[0], q[1], q[2]]), c: col, a: CTX.globalAlpha, cull: /** @type {Keeper} */ (w).cull });
    return true;
  };
  KEEPERS.set(v, w);
  return w;
}

/**
 * What draw draws, kept: null if it isn't faces of four corners in colors that can be paled as numbers.
 * @param {View} v @param {(w: View, ctx: any, fog: (c: string) => string) => void} draw @returns {Kept | null}
 */
export function keep(v, draw) {
  const w = keeperOf(v), was = faces, F = /** @type {typeof faces} */ ([]);
  faces = F;
  w.ref = [NaN, NaN]; w.cull = null; CTX.globalAlpha = 1;
  try { draw(w, CTX, (c) => c); } finally { faces = was; }
  const n = F.length, P = new Float64Array(n * 12), C = new Uint8Array(n), A = new Float64Array(n), names = [...new Set(F.map((f) => f.c))];
  const cols = names.map((s) => { const [c, k] = s.split('|'); return { c: hexInt(c), k: Number(k ?? 0) }; });
  if (!n || names.length > 255 || cols.some((c) => c.c < 0 || c.k > 0) || F.some((f) => f.p.length !== 12) || Number.isNaN(w.ref[0])) return null;
  F.forEach((f, i) => { P.set(f.p, i * 12); C[i] = names.indexOf(f.c); A[i] = f.a; });
  const cull = F.some((f) => f.cull) ? new Float64Array(F.flatMap((f) => f.cull ?? [NaN, 0, 0, 0])) : null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  const [x, y, z] = lo.map((a, i) => (a + hi[i]) / 2);
  return { P, C, A, cull, cols, rx: w.ref[0], ry: w.ref[1], x, y, z, r: Math.hypot(hi[0] - x, hi[1] - y, hi[2] - z) + 0.1 };
}

/** the colors of the thing being drawn, in the haze */ const COL = new Uint32Array(256);

/**
 * A kept thing into the picture, as drawing it would put it there: false if it can't go this way (a part of it nearer than
 * the near plane, to be cut there): draw it, then. @param {GroundGL} g @param {View} v @param {Kept} K
 * @param {{ D?: number, K?: number }} fog @param {ArrayLike<number>} M the canvas's matrix
 */
export function drawKept(g, v, K, fog, M) {
  if (g.out(K.x, K.y, K.z, K.r)) return true;
  const { cam, cy_: cy, sy_: sy, cp_: cp, sp_: sp, F, cx, cyS } = v, { P, C, A, cull, cols } = K, n = C.length, sky = g.hazed?.sky ?? -1;
  const ent = g.whiteEntry, D = g.dirty, runs = g.runs;
  if (sky < 0 || !fog.D || !ent || !g.sv || !D || !runs) return false;
  const { x: camX, y: camY, z: camZ } = cam;
  // (is any of it near the lens? a ball that isn't is asked no more)
  const near = (K.x - camX) * cy * cp + (K.y - camY) * sy * cp - (K.z - camZ) * sp - K.r < NEAR;
  if (near) for (let i = 0; i < P.length; i += 3) if (((P[i] - camX) * cy + (P[i + 1] - camY) * sy) * cp - (P[i + 2] - camZ) * sp < NEAR) return false;
  const d0 = Math.hypot(K.rx - camX, K.ry - camY), t = clamp(d0 / fog.D, 0, 1) * (fog.K ?? 0);
  for (let i = 0; i < cols.length; i++) {
    let c = mixInt(cols[i].c, sky, t);
    if (cols[i].k) c = mixInt(c, 0, -cols[i].k);
    COL[i] = ((c >> 16) | (c & 0xff00) | ((c & 255) << 16) | 0xff000000) >>> 0;
  }
  g.svRoom(n * 4 * SPR);
  const V = g.sv, U = g.sc, W = g.cv.width, H = g.cv.height, { t: tex, u0, v0 } = ent, first = g.sn / (SPR * 4);
  const m0 = M[0], m1 = M[1], m2 = M[2], m3 = M[3], m4 = M[4], m5 = M[5];
  let o = g.sn, X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    if (cull && cull[i * 4] * (camX - cull[i * 4 + 2]) + cull[i * 4 + 1] * (camY - cull[i * 4 + 3]) <= 0) continue;
    const a = A[i] === VEIL ? veil(d0) : A[i], col = COL[C[i]], at = o;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let q = i * 12, e = q + 12; q < e; q += 3) {
      // (View.nearCut's numbers and RecCtx.world's, in their order)
      const dx = P[q] - camX, dy = P[q + 1] - camY, dz = P[q + 2] - camZ, fwd = dx * cy + dy * sy, d = fwd * cp - dz * sp;
      const x = cx + ((dx * sy - dy * cy) * F) / d, y = cyS - ((fwd * sp + dz * cp) * F) / d;
      const X = m0 * x + m2 * y + m4, Y = m1 * x + m3 * y + m5, dd = d - 0.3;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      V[o] = X; V[o + 1] = Y; V[o + 2] = u0; V[o + 3] = v0; V[o + 4] = 1 / (dd > NEAR ? dd : NEAR); V[o + 5] = a; U[o + 6] = col;
      o += SPR;
    }
    if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) { o = at; continue; } // (off the picture)
    if (x0 < X0) X0 = x0; if (y0 < Y0) Y0 = y0; if (x1 > X1) X1 = x1; if (y1 > Y1) Y1 = y1;
  }
  if (o === g.sn) return true;
  g.sn = o;
  const last = runs[runs.length - 1], m = o / (SPR * 4) - first;
  if (last && last[0] === tex && last[1] + last[2] === first) last[2] += m; else runs.push([tex, first, m]);
  g.box(X0, Y0, X1, Y1, null);
  if (X0 < D[0]) D[0] = X0; if (Y0 < D[1]) D[1] = Y0; if (X1 > D[2]) D[2] = X1; if (Y1 > D[3]) D[3] = Y1;
  return true;
}
