// What stands still beside a cross country course (the rope, its stakes, Mt. SAC's fences), put into the 3D picture's
// batch of triangles straight from numbers kept from frame to frame. Drawn as everything else there is, each by a
// drawing function on a stand-in canvas (chaseGL.js RecCtx), a length of fence was a few dozen calls, each with its
// color as a string and its corners looked up again: many times what putting the corners on the picture takes.
//
// The numbers are the drawing functions' own (record: what one draws, kept once), worked out in the same order with the
// same arithmetic, so what comes out is the same to the pixel.

import { clamp, hexInt, mixInt, shade } from '../util.js';
import { rnd as H1 } from './pixelGround.js';
import { SIDE } from './sceneryShared.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chaseGL.js').GroundGL} GroundGL */
/** @typedef {[number, number, number]} Vec3 */
/** the air's color as a number and how much of it there is: over fogD meters, up to fogK @typedef {{ sky: number, fogD: number, fogK: number }} Air */
/**
 * A thing's shapes: n four-cornered faces, STRIDE numbers each: its corners (x, y, z in turn), its color before the
 * haze, how it is drawn (SHADED, VEIL, FACING), how solid, and for FACING the middle of its column and the way it faces.
 * x, y: where its haze is measured from; ball: a ball around all of it (x, y, z, radius).
 * @typedef {{ n: number, Q: Float64Array, x: number, y: number, ball: number[] }} Still
 */

const NEAR = 0.35; // (chase.js's)
const STRIDE = 19, SPR = 7;
/** a face's color darkened (a post's side) */ const SHADED = 1;
/** see-through by how far off it is (chain-link) */ const VEIL = 2;
/** drawn only when the lens is on its side (a column's) */ const FACING = 4;
export const SIDE_SHADE = -0.12;
/** how solid chain-link's mesh is, d meters off @param {number} d */
export const veil = (d) => 0.16 + 0.14 * Math.min(1, d / 120);

/** a color of one number as a sprite's vertex has it (r, g, b, 255: four bytes) @param {number} c */
const pack = (c) => ((c >> 16) | (c & 0xff00) | ((c & 255) << 16) | 0xff000000) >>> 0;
/** a color through d meters of air (ChaseView.haze's fog, in numbers) @param {Air} A @param {number} c @param {number} d */
const hazed = (A, c, d) => mixInt(c, A.sky, clamp(d / A.fogD, 0, 1) * A.fogK);

/**
 * What a drawing function draws, kept: it is run once on a stand-in for the view that notes down its shapes.
 * @param {View} v @param {(v: View, ctx: any, fog: (c: string) => string) => void} draw
 * @returns {Still | null} null if it draws something that can't be kept so
 */
export function record(v, draw) {
  /** @type {number[]} */ const Q = [], /** @type {Map<string, [number, number]>} */ of = new Map();
  /** @type {Still} */ const S = { n: 0, Q: new Float64Array(0), x: 0, y: 0, ball: [] };
  let ok = true, /** @type {number[] | null} */ facing = null;
  const ctx = { globalAlpha: 1, veil: false };
  const fog = (/** @type {string} */ c) => {
    const n = hexInt(c);
    if (n < 0) ok = false; else { of.set(c, [n, 0]); of.set(shade(c, SIDE_SHADE), [n, SHADED]); }
    return c;
  };
  const rec = /** @type {any} */ (Object.create(v));
  rec.keeping = {
    from: (/** @type {number} */ x, /** @type {number} */ y) => { S.x = x; S.y = y; },
    ball: (/** @type {number[]} */ ...b) => { S.ball = b; },
    facing: (/** @type {number[] | null} */ f) => { facing = f; },
  };
  rec.poly = (/** @type {any} */ _c, /** @type {Vec3[]} */ pts, /** @type {string} */ col) => {
    const c = of.get(col);
    if (!c || pts.length !== 4) { ok = false; return; }
    for (const p of pts) Q.push(p[0], p[1], p[2]);
    Q.push(c[0], c[1] | (ctx.veil ? VEIL : 0) | (facing ? FACING : 0), ctx.globalAlpha, ...(facing ?? [0, 0, 0, 0]));
    S.n++;
  };
  draw(rec, ctx, fog);
  if (!ok || S.ball.length !== 4) return null;
  S.Q = new Float64Array(Q);
  return S;
}

/** a face's four corners as the lens has them: x, y on the picture (canvas pixels) and how far off */
const X = new Float64Array(12);
/** and as the near plane's cut wants them @type {Vec3[]} */ const CUT = [[0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]];

/**
 * A kept thing into the batch, as poly() of each of its faces on RecCtx puts it there.
 * @param {View} v @param {GroundGL} g @param {Still} S @param {number[]} M the canvas's matrix @param {Air} A
 */
export function drawStill(v, g, S, M, A) {
  const b = S.ball;
  if (g.out(b[0], b[1], b[2], b[3])) return;
  const { x: camX, y: camY, z: camZ } = v.cam, { cy_: cy, sy_: sy, cp_: cp, sp_: sp, F, cx, cyS } = v, Q = S.Q;
  const d0 = Math.hypot(S.x - camX, S.y - camY), W = g.cv.width, H = g.cv.height, w = g.whiteEntry;
  if (!w) return;
  const m0 = M[0], m1 = M[1], m2 = M[2], m3 = M[3], m4 = M[4], m5 = M[5];
  g.svRoom(S.n * SPR * 4);
  const V = g.sv, C = g.sc, first = g.sn, P = X;
  let o = first, X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity, was = -1, plain = 0, dark = 0;
  for (let q = 0, i = 0; q < S.n; q++, i += STRIDE) {
    const how = Q[i + 13];
    if (how & FACING && Q[i + 17] * (camX - Q[i + 15]) + Q[i + 18] * (camY - Q[i + 16]) <= 0) continue;
    let near = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 12; k += 3) {
      const dx = Q[i + k] - camX, dy = Q[i + k + 1] - camY, dz = Q[i + k + 2] - camZ, fwd = dx * cy + dy * sy;
      const d = fwd * cp - dz * sp;
      if (!(d >= NEAR)) { near++; continue; }
      const x = cx + ((dx * sy - dy * cy) * F) / d, y = cyS - ((fwd * sp + dz * cp) * F) / d;
      const px = m0 * x + m2 * y + m4, py = m1 * x + m3 * y + m5;
      P[k] = px; P[k + 1] = py; P[k + 2] = d - 0.3;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    if (near === 4) continue;
    const c0 = Q[i + 12];
    if (c0 !== was) { was = c0; plain = hazed(A, c0, d0); dark = -1; }
    let c = plain;
    if (how & SHADED) { if (dark < 0) dark = mixInt(plain, 0, -SIDE_SHADE); c = dark; }
    const alpha = how & VEIL ? veil(d0) : Q[i + 14];
    if (near) { // (cut at the near plane: beside the lens, a few of them)
      g.sn = o; if (o > first) g.solid(first, X0, Y0, X1, Y1);
      for (let k = 0; k < 4; k++) { CUT[k][0] = Q[i + k * 3]; CUT[k][1] = Q[i + k * 3 + 1]; CUT[k][2] = Q[i + k * 3 + 2]; }
      v.cutFan(g, CUT, M, [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255], alpha);
      const rest = { ...S, n: S.n - q - 1, Q: Q.subarray(i + STRIDE) };
      drawStill(v, g, rest, M, A); // (the rest of it: its vertices go in after these)
      return;
    }
    if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) continue;
    if (x0 < X0) X0 = x0; if (x1 > X1) X1 = x1;
    if (y0 < Y0) Y0 = y0; if (y1 > Y1) Y1 = y1;
    const col = pack(c);
    for (let k = 0; k < 12; k += 3) {
      const d = P[k + 2];
      V[o] = P[k]; V[o + 1] = P[k + 1]; V[o + 2] = w.u0; V[o + 3] = w.v0; V[o + 4] = 1 / (d > NEAR ? d : NEAR); V[o + 5] = alpha; C[o + 6] = col;
      o += SPR;
    }
  }
  if (o > first) { g.sn = o; g.solid(first, X0, Y0, X1, Y1); }
}

/** four corners of one color standing d off into the batch, whole canvas pixels: the first vertex they take is o
 * @param {GroundGL} g @param {number} o @param {number[]} p x, y of each @param {number} z one over d @param {number} alpha @param {number} col */
function put4(g, o, p, z, alpha, col) {
  const V = g.sv, C = g.sc, { u0, v0 } = /** @type {{ u0: number, v0: number }} */ (g.whiteEntry);
  for (let k = 0; k < 8; k += 2, o += SPR) { V[o] = p[k]; V[o + 1] = p[k + 1]; V[o + 2] = u0; V[o + 3] = v0; V[o + 4] = z; V[o + 5] = alpha; C[o + 6] = col; }
  return o;
}
const P4 = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];

/**
 * Two meters of rope (chaseProps.js rope) into the batch: a strip a segment, n whole pixels thick (pixelGround.js pxLine).
 * @param {View} v @param {GroundGL} g @param {Float64Array} R its five points from o on @param {number} o
 * @param {number} col its color @param {number} d how far off it stands @param {number[]} M @param {Air} A
 */
// eslint-disable-next-line max-params -- a couple of hundred times a frame
export function drawRope(v, g, R, o, col, d, M, A) {
  const W = g.cv.width, H = g.cv.height;
  if (!g.whiteEntry) return;
  const { x: camX, y: camY, z: camZ } = v.cam, { cy_: cy, sy_: sy, cp_: cp, sp_: sp, F, cx, cyS } = v, p = P4;
  g.svRoom(4 * SPR * 4);
  const first = g.sn, a = Math.abs(M[0]) || 1;
  let n = 0, d0 = 0, w = 1, c0 = 0, alpha = 1, c = 0, X0 = 0, Y0 = 0, e = first, z = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = o; i < o + 15; i += 3) {
    const dx = R[i] - camX, dy = R[i + 1] - camY, dz = R[i + 2] - camZ, fwd = dx * cy + dy * sy, dd = fwd * cp - dz * sp;
    if (dd < NEAR) continue;
    const x = cx + ((dx * sy - dy * cy) * F) / dd, y = cyS - ((fwd * sp + dz * cp) * F) / dd;
    if (!n++) {
      d0 = dd; const k0 = F / dd, px = 0.016 * k0 * a;
      if (px < 1) alpha = Math.max(0.18, px, clamp((45 - d0) / 25, 0, 1));
      w = Math.max(1, Math.round(0.016 * k0 * a)); c0 = w / 2 - (w >> 1); c = pack(hazed(A, col, d0)); z = 1 / Math.max(d, NEAR);
      X0 = Math.round(M[0] * x + M[4]) + c0; Y0 = Math.round(M[3] * y + M[5]) + c0;
      continue;
    }
    const x2 = Math.round(M[0] * x + M[4]) + c0, y2 = Math.round(M[3] * y + M[5]) + c0, h = w / 2;
    const flat = Math.abs(x2 - X0) >= Math.abs(y2 - Y0), ox = flat ? 0 : h, oy = flat ? h : 0;
    const ex = flat ? h * Math.sign(x2 - X0 || 1) : 0, ey = flat ? 0 : h * Math.sign(y2 - Y0 || 1);
    const ax = X0 - ex, ay = Y0 - ey, bx = x2 + ex, by = y2 + ey;
    p[0] = ax - ox; p[1] = ay - oy; p[2] = bx - ox; p[3] = by - oy; p[4] = bx + ox; p[5] = by + oy; p[6] = ax + ox; p[7] = ay + oy;
    for (let k = 0; k < 8; k += 2) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); y0 = Math.min(y0, p[k + 1]); y1 = Math.max(y1, p[k + 1]); }
    e = put4(g, e, p, z, alpha, c);
    X0 = x2; Y0 = y2;
  }
  if (e === first || x1 < 0 || y1 < 0 || x0 > W || y0 > H) return;
  g.sn = e; g.solid(first, x0, y0, x1, y1);
}

const STAKE_C = hexInt('#ece8de'), FLAG_C = ['#e2231a', '#f5c400', '#1f5fbf', '#f4f4f0', '#e2231a'].map(hexInt);
/** where a stake stands and its flag's color (-1: none) @typedef {{ x: number, y: number, z: number, flag: number }} StakeAt */
/** @param {View} v @param {number} s @param {number} side @returns {StakeAt} */
export function stakeAt(v, s, side) {
  const a = v.at(s), off = side * v.hw(s);
  v.sideTo(a, off);
  const x = SIDE[0], y = SIDE[1];
  return { x, y, z: v.z(s) + 0 + v.xslope(a, off), flag: H1(s, 61) >= 0.35 ? -1 : FLAG_C[Math.floor(H1(s, 62) * 5)] };
}
/**
 * A stake and its flag (chaseProps.js stake) into the batch.
 * @param {View} v @param {GroundGL} g @param {StakeAt} S @param {{ s: number, side: number }} it @param {number} d how far off it stands
 * @param {number[]} M @param {Air} A
 */
// eslint-disable-next-line max-params -- a hundred times a frame
export function drawStake(v, g, S, it, d, M, A) {
  const W = g.cv.width, H = g.cv.height, { x: camX, y: camY, z: camZ } = v.cam, { cy_: cy, sy_: sy, cp_: cp, sp_: sp, F } = v, p = P4;
  const dx = S.x - camX, dy = S.y - camY, dz = S.z - camZ, fwd = dx * cy + dy * sy, dd = fwd * cp - dz * sp, k = F / dd;
  if (dd < NEAR || k < 1.5 || !g.whiteEntry) return;
  const x = v.cx + ((dx * sy - dy * cy) * F) / dd, y = v.cyS - ((fwd * sp + dz * cp) * F) / dd, z = 1 / Math.max(d, NEAR);
  const n = Math.max(1, Math.round(clamp(0.028 * k, 1, 5) * (Math.abs(M[0]) || 1)));
  const xl = Math.round(M[0] * x + M[4]) - (n >> 1), yb = Math.round(M[3] * y + M[5]), yt = Math.round(M[3] * (y - 0.95 * k) + M[5]);
  const xr = xl + n, y1 = yt + Math.max(1, yb - yt);
  g.svRoom(2 * SPR * 4);
  if (!(xr < 0 || y1 < 0 || xl > W || yt > H)) {
    p[0] = xl; p[1] = yt; p[2] = xr; p[3] = yt; p[4] = xr; p[5] = y1; p[6] = xl; p[7] = y1;
    const o = g.sn; g.sn = put4(g, o, p, z, 1, pack(hazed(A, STAKE_C, dd))); g.solid(o, xl, yt, xr, y1);
  }
  if (S.flag < 0) return;
  const t = y - 0.95 * k, fw = 0.26 * k * -it.side, wave = Math.sin(v.sc.time * 5 + it.s) * 0.03 * k;
  const bx = x + fw, by = t + 0.08 * k + wave, cy1 = t + 0.18 * k;
  p[0] = M[0] * x + M[2] * t + M[4]; p[1] = M[1] * x + M[3] * t + M[5]; p[2] = M[0] * bx + M[2] * by + M[4]; p[3] = M[1] * bx + M[3] * by + M[5];
  p[4] = p[6] = M[0] * x + M[2] * cy1 + M[4]; p[5] = p[7] = M[1] * x + M[3] * cy1 + M[5]; // (a triangle: its last corner twice)
  const x0 = Math.min(p[0], p[2], p[4]), x1 = Math.max(p[0], p[2], p[4]), y0 = Math.min(p[1], p[3], p[5]), y2 = Math.max(p[1], p[3], p[5]);
  if (x1 < 0 || y2 < 0 || x0 > W || y0 > H) return;
  const o = g.sn; g.sn = put4(g, o, p, z, 1, pack(hazed(A, S.flag, dd))); g.solid(o, x0, y0, x1, y2);
}

/** a pattern of cells NC across and NR up (sun: lit from which side): five numbers a rectangle: its columns from and to, its
 * rows' top and foot, its color @typedef {{ NC: number, NR: number, sun: number, L: Uint8Array }} Cells */
/** the cells' column edges and row edges on the picture */ const CX = new Float64Array(64), CY = new Float64Array(64);
/** its colors in the haze */ const CC = new Float64Array(8);
/**
 * A pattern of cells (Mt. SAC's brush) into the batch, its low corner at x0, y0, each cell cw by ch, in whole canvas pixels.
 * @param {GroundGL} g @param {Cells} K @param {number} x0 @param {number} y0 @param {number} cw @param {number} ch
 * @param {number[]} col @param {number} far how much air it is seen through @param {number} d how far off it stands @param {Air} A
 */
// eslint-disable-next-line max-params -- a couple of hundred times a frame
export function drawCells(g, K, x0, y0, cw, ch, col, far, d, A) {
  const w = g.whiteEntry, L = K.L, n = L.length, W = g.cv.width, H = g.cv.height;
  if (!w) return;
  // (up to a row over its height: its outline is ragged)
  let top = 1;
  for (let i = 2; i < n; i += 5) if (L[i] > top) top = L[i];
  for (let i = 0; i <= K.NC; i++) CX[i] = x0 + Math.round(i * cw);
  for (let j = 0; j <= top; j++) CY[j] = y0 - Math.round(j * ch);
  for (let i = 0; i < col.length; i++) CC[i] = pack(hazed(A, col[i], far));
  g.svRoom((n / 5) * SPR * 4);
  const V = g.sv, C = g.sc, first = g.sn, z = 1 / Math.max(d, NEAR), u0 = w.u0, v0 = w.v0;
  let o = first, X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
  for (let i = 0; i < n; i += 5) {
    const xl = CX[L[i]], xr = CX[L[i + 1]], yt = CY[L[i + 2]], yb = CY[L[i + 3]], c = CC[L[i + 4]];
    if (xr < 0 || yb < 0 || xl > W || yt > H) continue;
    if (xl < X0) X0 = xl; if (xr > X1) X1 = xr; if (yt < Y0) Y0 = yt; if (yb > Y1) Y1 = yb;
    V[o] = xl; V[o + 1] = yt; V[o + 2] = u0; V[o + 3] = v0; V[o + 4] = z; V[o + 5] = 1; C[o + 6] = c;
    V[o + 7] = xr; V[o + 8] = yt; V[o + 9] = u0; V[o + 10] = v0; V[o + 11] = z; V[o + 12] = 1; C[o + 13] = c;
    V[o + 14] = xr; V[o + 15] = yb; V[o + 16] = u0; V[o + 17] = v0; V[o + 18] = z; V[o + 19] = 1; C[o + 20] = c;
    V[o + 21] = xl; V[o + 22] = yb; V[o + 23] = u0; V[o + 24] = v0; V[o + 25] = z; V[o + 26] = 1; C[o + 27] = c;
    o += 28;
  }
  if (o > first) { g.sn = o; g.solid(first, X0, Y0, X1, Y1); }
}
