// Things that stand still in the behind view (chase.js), kept as the corners of their faces: worked out once from the code
// that draws them (keptOf), then every frame only put through the lens, straight into the 3D picture's list of shapes
// (GroundGL). Drawn a face at a time through the canvas's stand-in (RecCtx), each was a path, a color written out and read
// back, a cut at the near plane and a box of its own, some thousands of them a frame. The same numbers are worked out in the
// same order, so the picture is the same to the pixel (tools/gpucount.cjs --ways 9 --off kept).

import { ropeOn } from './snow.js';
import { clamp, hexInt, mixInt } from '../util.js';
import { SPR } from './spriteCorner.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chaseGL.js').GroundGL} GroundGL */
/** the lens's near plane (chase.js's) */ const NEAR = 0.35;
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
  const { cam, cy_: cy, sy_: sy, cp_: cp, sp_: sp, F, cx, cyS } = v, { P, C, A, cull, cols } = K, n = C.length, sky = g.kept?.sky ?? -1;
  const ent = g.whiteEntry, tex = g.atlasTex, D = g.dirty, runs = g.runs;
  if (sky < 0 || !fog.D || !ent || !tex || !g.sv || !D || !runs) return false;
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
  const V = g.sv, U = /** @type {Uint32Array<ArrayBuffer>} */ (g.sc), W = g.cv.width, H = g.cv.height, first = g.sn / (SPR * 4);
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
      V[o] = X; V[o + 1] = Y; V[o + 2] = 1 / (dd > NEAR ? dd : NEAR); V[o + 3] = a; U[o + 4] = col; U[o + 5] = 0;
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

/** What was kept for a stretch now behind the lens let go: the course is run one way, so it isn't asked for again (and is made again if it is).
 * L: the list, i: the first of it still in view, n: how many before that @param {any[]} L @param {number} i @param {number} n */
export function letGo(L, i, n) {
  for (let k = Math.max(0, i - n); k < i; k++) if (L[k]) L[k] = undefined;
}

/** where a still thing stands, for the ground and the land it was worked out on (G, T). A: x, y, z on the course's middle at its
 * meter, then (stakes) x, y, z at its edge and its flag's color. (Numbers side by side: read off the things themselves, which are of a
 * dozen shapes, each number was an object made, a few thousand of them a frame.)
 * @typedef {{ G: any, T: any, A: Float64Array }} Place */
/** a still thing: its meter, s, never changes @typedef {{ s: number, side?: number, pl?: Place }} Placed */
/** where a still thing stands, worked out once @param {View} v @param {Placed} it @returns {Float64Array} */
export function placed(v, it) {
  const p = it.pl;
  if (p && p.G === v.gnd && p.T === v.terrain) return p.A;
  const a = v.at(it.s), A = Float64Array.of(a.x, a.y, v.z(it.s), NaN, NaN, NaN, -1);
  it.pl = { G: v.gnd, T: v.terrain, A };
  return A;
}

/** a color d meters off, paled as fog() pales it, as the 3D picture packs it @param {number} c @param {number} d
 * @param {number} sky @param {{ D?: number, K?: number }} fog */
function hazy(c, d, sky, fog) {
  const m = mixInt(c, sky, clamp(d / (fog.D ?? 1), 0, 1) * (fog.K ?? 0));
  return ((m >> 16) | (m & 0xff00) | ((m & 255) << 16) | 0xff000000) >>> 0;
}
/** shapes' corners on their way into the list: four, x, y each, a shape */ const QUADS = new Float64Array(32);
/** shape i's corners @param {number} i @param {number} a @param {number} b @param {number} c @param {number} d @param {number} e @param {number} f
 * @param {number} g @param {number} h */
// eslint-disable-next-line max-params -- written in place, hundreds of times a frame
const corners = (i, a, b, c, d, e, f, g, h) => { const Q = QUADS, o = i * 8; Q[o] = a; Q[o + 1] = b; Q[o + 2] = c; Q[o + 3] = d; Q[o + 4] = e; Q[o + 5] = f; Q[o + 6] = g; Q[o + 7] = h; };

/** whether the 3D picture can take a stake or a rope straight (the pixel style's, whole pixels wide)
 * @param {GroundGL} g @param {View} v @param {{ D?: number }} fog */
const direct = (g, v, fog) => !!(g.kept && g.whiteEntry && g.atlasTex && g.sv && g.runs && g.dirty && fog.D && v.sc.pp);

const POLE = hexInt('#ece8de');
/** a flag's length, its height and how far down its tip is, in whole pixels: k: pixels a meter, t: the time, s: which stake's @param {number} k @param {number} t
 * @param {number} s @returns {[number, number, number]} */
export const flagPx = (k, t, s) => {
  const h = Math.max(2, Math.round(0.18 * k)), step = Math.floor(t * 6 + s * 0.7);
  return [Math.max(2, Math.round(0.26 * k)), h, h / 2 + Math.round(Math.sin(step * 0.9) * 0.035 * k)];
};
/**
 * A stake of the rope's, and its flag, as chaseProps.js stake() draws them: false if it has to. dd: how far off it is sorted
 * @param {GroundGL} g @param {View} v @param {Placed & { side: number }} it @param {number} dd @param {{ D?: number, K?: number }} fog
 * @param {ArrayLike<number>} M the canvas's matrix @param {(s: number) => number} flagOf a stake's flag's color (-1: it has none)
 */
export function drawStake(g, v, it, dd, fog, M, flagOf) {
  if (!direct(g, v, fog)) return false;
  const A = placed(v, it);
  if (Number.isNaN(A[3])) {
    const q = { a: v.at(it.s), z: v.z(it.s), s: it.s }, [x, y, z] = v.edge(q, it.side * v.hw(it.s), 0);
    A[3] = x; A[4] = y; A[5] = z;
  }
  if (Number.isNaN(A[6])) A[6] = flagOf(it.s);
  const X = A[3], Y = A[4], Z = A[5];
  if (g.out(X, Y, Z, 2)) return true;
  const { cam, F } = v, dx = X - cam.x, dy = Y - cam.y, dz = Z - cam.z, fwd = dx * v.cy_ + dy * v.sy_, d = fwd * v.cp_ - dz * v.sp_;
  if (d < NEAR) return true;
  const k = F / d;
  if (k < 1.5) return true;
  const px = v.cx + ((dx * v.sy_ - dy * v.cy_) * F) / d, py = v.cyS - ((fwd * v.sp_ + dz * v.cp_) * F) / d, sky = /** @type {{ sky: number }} */ (g.kept).sky;
  const w = clamp(0.028 * k, 1, 5), n = Math.max(1, Math.round(w * (Math.abs(M[0]) || 1)));
  const x = Math.round(M[0] * px + M[4]) - (n >> 1), yb = Math.round(M[3] * (py + (A[7] || 0) * k) + M[5]), yt = Math.round(M[3] * (py - 0.95 * k) + M[5]), y1 = yt + Math.max(1, yb - yt);
  corners(0, x, yt, x + n, yt, x + n, y1, x, y1); v.sc.steady.rect(x, yt, n, y1 - yt);
  strip(g, 1, hazy(ropeOn(POLE, v.lies ?? 0), d, sky, fog), 1, dd);
  if (A[6] < 0) return true;
  // (in whole pixels from the top of its stake, and its flutter a few times a second: cut out afresh each picture from wherever it fell between
  // the pixels, it was another shape every time)
  const [fw, fh, tip] = flagPx(k * (Math.abs(M[0]) || 1), v.sc.time, it.s), ax = x + (it.side < 0 ? 0 : n), bx = ax - fw * it.side;
  corners(0, ax, yt, bx, yt + tip, bx, yt + tip, ax, yt + fh);
  strip(g, 1, hazy(A[6], d, sky, fog), 1, dd);
  return true;
}

/**
 * Two meters of the rope, as chaseProps.js rope() and pxLine draw them: false if they have to. R, o, st: its five points,
 * where in R the first is and how many numbers on each next one; c: its color @param {GroundGL} g @param {View} v @param {{ P: ArrayLike<number>, o: number, st: number }} it @param {number} c
 * @param {number} dd @param {{ D?: number, K?: number }} fog @param {ArrayLike<number>} M
 */
// eslint-disable-next-line max-params -- called some dozens of times a frame
export function drawRope(g, v, { P: R, o, st }, c, dd, fog, M) {
  if (!direct(g, v, fog)) return false;
  if (g.out(R[o + 2 * st], R[o + 2 * st + 1], R[o + 2 * st + 2], st)) return true;
  const { cam, F, cy_: cy, sy_: sy, cp_: cp, sp_: sp } = v, P = ROPE_PX;
  if (v.sc.eyes) return nearRope(g, v, { P: R, o, st }, c, dd, fog, M);
  let n = 0, k0 = 0, d0 = 0;
  for (let i = o, e = o + 5 * st; i < e; i += st) {
    const dx = R[i] - cam.x, dy = R[i + 1] - cam.y, dz = R[i + 2] - cam.z, fwd = dx * cy + dy * sy, d = fwd * cp - dz * sp;
    if (d < NEAR) continue;
    if (!n) { k0 = F / d; d0 = d; }
    P[n++] = v.cx + ((dx * sy - dy * cy) * F) / d; P[n++] = v.cyS - ((fwd * sp + dz * cp) * F) / d;
  }
  if (n < 4) return true;
  const A = Math.abs(M[0]) || 1, px = 0.016 * k0 * A, a = px < 1 ? Math.max(0.18, px, clamp((45 - d0) / 25, 0, 1)) : 1;
  const w = Math.max(1, Math.round(0.016 * k0 * A)), h = w / 2, c0 = h - (w >> 1), col = hazy(c, d0, /** @type {{ sky: number }} */ (g.kept).sky, fog);
  let X0 = 0, Y0 = 0;
  for (let i = 0; i < n; i += 2) {
    // (not in whole pixels: its points each put on one, the rope between them had a kink at every one, that crept along it as you ran)
    const X1 = M[0] * P[i] + M[4] + c0, Y1 = M[3] * P[i + 1] + M[5] + c0;
    if (i) {
      v.sc.steady.line(Math.round(X0 - c0), Math.round(Y0 - c0), Math.round(X1 - c0), Math.round(Y1 - c0), w);
      const flat = Math.abs(X1 - X0) >= Math.abs(Y1 - Y0), ox = flat ? 0 : h, oy = flat ? h : 0;
      const ex = flat ? h * Math.sign(X1 - X0 || 1) : 0, ey = flat ? 0 : h * Math.sign(Y1 - Y0 || 1);
      const a0 = X0 - ex, b0 = Y0 - ey, a1 = X1 + ex, b1 = Y1 + ey;
      corners(i / 2 - 1, a0 - ox, b0 - oy, a1 - ox, b1 - oy, a1 + ox, b1 + oy, a0 + ox, b0 + oy);
    }
    X0 = X1; Y0 = Y1;
  }
  strip(g, n / 2 - 1, col, a, dd);
  return true;
}
/**
 * A length of rope seen through a runner's own eyes, an arm's length off: as thick at each of its points as it is there (one thickness a length
 * was a step at every join), and cut at the lens where it goes by. drawRope's own otherwise.
 * @param {GroundGL} g @param {View} v @param {{ P: ArrayLike<number>, o: number, st: number }} it @param {number} c @param {number} dd @param {any} fog @param {ArrayLike<number>} M
 */
// eslint-disable-next-line max-params -- drawRope's
function nearRope(g, v, { P: R, o, st }, c, dd, fog, M) {
  const { cam, F, cy_: cy, sy_: sy, cp_: cp, sp_: sp } = v, A = Math.abs(M[0]) || 1;
  let m = 0, d0 = 0, r0 = 0, u0 = 0, had = false, a = 1, at = 0;
  for (let i = o, e = o + 5 * st; i < e; i += st) {
    const dx = R[i] - cam.x, dy = R[i + 1] - cam.y, dz = R[i + 2] - cam.z, fwd = dx * cy + dy * sy, d = fwd * cp - dz * sp, r = dx * sy - dy * cy, u = fwd * sp + dz * cp;
    if (had && (d >= NEAR || d0 >= NEAR)) {
      const t0 = d0 < NEAR ? (NEAR - d0) / (d - d0) : 0, t1 = d < NEAR ? (NEAR - d0) / (d - d0) : 1, da = d0 + (d - d0) * t0, db = d0 + (d - d0) * t1;
      const xa = M[0] * (v.cx + ((r0 + (r - r0) * t0) * F) / da) + M[4], ya = M[3] * (v.cyS - ((u0 + (u - u0) * t0) * F) / da) + M[5];
      const xb = M[0] * (v.cx + ((r0 + (r - r0) * t1) * F) / db) + M[4], yb = M[3] * (v.cyS - ((u0 + (u - u0) * t1) * F) / db) + M[5];
      const wa = Math.max(1, (0.016 * F * A) / da) / 2, wb = Math.max(1, (0.016 * F * A) / db) / 2;
      if (!m) { at = da; const px = (0.016 * F * A) / da; a = px < 1 ? Math.max(0.18, px, clamp((45 - da) / 25, 0, 1)) : 1; }
      v.sc.steady.line(Math.round(xa), Math.round(ya), Math.round(xb), Math.round(yb), Math.max(1, Math.round(wa * 2)));
      if (Math.abs(xb - xa) >= Math.abs(yb - ya)) corners(m, xa, ya - wa, xb, yb - wb, xb, yb + wb, xa, ya + wa);
      else corners(m, xa - wa, ya, xb - wb, yb, xb + wb, yb, xa + wa, ya);
      m++;
    }
    d0 = d; r0 = r; u0 = u; had = true;
  }
  if (m) strip(g, m, hazy(c, at, /** @type {{ sky: number }} */ (g.kept).sky, fog), a, dd);
  return true;
}
/** a rope's points on the picture */ const ROPE_PX = new Float64Array(10);
/** the first n of QUADS into the 3D picture's list, in one color at one distance, in or out of the picture together (GroundGL.push)
 * @param {GroundGL} g @param {number} n @param {number} col @param {number} a @param {number} d */
function strip(g, n, col, a, d) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n * 8; i += 2) { const x = QUADS[i], y = QUADS[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0 || y1 < 0 || x0 > g.cv.width || y0 > g.cv.height || !(a > 0.003)) return;
  const tex = g.atlasTex, runs = /** @type {any[]} */ (g.runs), D = /** @type {number[]} */ (g.dirty);
  g.svRoom(n * 4 * SPR);
  const V = /** @type {Float32Array} */ (g.sv), U = /** @type {Uint32Array<ArrayBuffer>} */ (g.sc), z1 = 1 / Math.max(d, NEAR), first = g.sn / (SPR * 4);
  let o = g.sn;
  for (let i = 0; i < n * 8; i += 2, o += SPR) { V[o] = QUADS[i]; V[o + 1] = QUADS[i + 1]; V[o + 2] = z1; V[o + 3] = a; U[o + 4] = col; U[o + 5] = 0; }
  g.sn = o;
  const last = runs[runs.length - 1];
  if (last && last[0] === tex && last[1] + last[2] === first) last[2] += n; else runs.push([tex, first, n]);
  g.box(x0, y0, x1, y1, null);
  if (x0 < D[0]) D[0] = x0; if (y0 < D[1]) D[1] = y0; if (x1 > D[2]) D[2] = x1; if (y1 > D[3]) D[3] = y1;
}

/** a drawing's colors in the haze, as many as it has */ const CELL_COL = new Uint32Array(8);
/**
 * A drawing made of cells of solid color (a shrub), straight into the 3D picture as RecCtx.fillRect puts them there, one by one: false if it
 * can't. C: five numbers a rectangle, its color's place in pal, and its cells, left, right, bottom, top (cells up from its foot)
 * @param {GroundGL} g @param {ArrayLike<number>} C @param {number[]} pal @param {{ x: number, y: number, cw: number, ch: number, d: number, dd: number }} at
 * its left and its foot (pixels), a cell's width and height, how far off it is, and that as it is sorted @param {{ D?: number, K?: number }} fog
 */
export function drawCells(g, C, pal, at, fog) {
  const ent = g.whiteEntry, tex = g.atlasTex, D = g.dirty, runs = g.runs;
  if (!g.kept || !ent || !tex || !g.sv || !D || !runs || !fog.D) return false;
  for (let i = 0; i < pal.length; i++) CELL_COL[i] = hazy(pal[i], at.d, g.kept.sky, fog);
  g.svRoom((C.length / 5) * 4 * SPR);
  const V = g.sv, U = /** @type {Uint32Array<ArrayBuffer>} */ (g.sc), W = g.cv.width, H = g.cv.height, z1 = 1 / Math.max(at.dd, NEAR), first = g.sn / (SPR * 4), { x, y, cw, ch } = at;
  let o = g.sn, X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
  for (let i = 0; i < C.length; i += 5) {
    const col = CELL_COL[C[i]], x0 = x + Math.round(C[i + 1] * cw), x1 = x + Math.round(C[i + 2] * cw), y1 = y - Math.round(C[i + 3] * ch), y0 = y - Math.round(C[i + 4] * ch);
    if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) continue;
    for (let q = 0; q < 4; q++, o += SPR) { V[o] = q === 1 || q === 2 ? x1 : x0; V[o + 1] = q < 2 ? y0 : y1; V[o + 2] = z1; V[o + 3] = 1; U[o + 4] = col; U[o + 5] = 0; }
    if (x0 < X0) X0 = x0; if (y0 < Y0) Y0 = y0; if (x1 > X1) X1 = x1; if (y1 > Y1) Y1 = y1;
  }
  if (o === g.sn) return true;
  g.sn = o;
  const last = runs[runs.length - 1], n = o / (SPR * 4) - first;
  if (last && last[0] === tex && last[1] + last[2] === first) last[2] += n; else runs.push([tex, first, n]);
  g.box(X0, Y0, X1, Y1, null);
  if (X0 < D[0]) D[0] = X0; if (Y0 < D[1]) D[1] = Y0; if (X1 > D[2]) D[2] = X1; if (Y1 > D[3]) D[3] = Y1;
  return true;
}
