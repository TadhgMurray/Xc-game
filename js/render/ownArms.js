// Your own arms, as you see them running (firstPerson.js): bare from the shoulder, the elbow about square, a loose half-closed hand. They are
// modeled once in the round (a forearm and a hand with a thumb and four fingers), posed by the same swing as every runner's (runner.js
// computePose), and drawn an art pixel at a time in the runners' own tones: flat skin, the light's edge, the shaded side, a dark outline.

import { hexToRgb } from '../util.js';
import { gaitOf } from './gait.js';

/** @typedef {[number, number, number]} V3 */
/** @typedef {{ P: Float32Array, N: Float32Array, A: Float32Array, M: Uint8Array, I: Uint16Array }} Mesh corners (x out from the back of the hand, y
 * along the arm to the fingers, z to the thumb; the wrist at 0), their normals, how much of the open air each sees (0 to 1), what each is
 * (0 skin, 1 a nail), and the triangles */

// ---------------------------------------------------------------- the model, meters
/** the forearm's cross sections from the elbow to the wrist: how far along, half as wide back to palm and thumb to little finger, and how far the middle is
 * to the back and the thumb */
const FORE = [[-0.262, 0.036, 0.040, 0.002, -0.003], [-0.235, 0.041, 0.045, 0.002, -0.001], [-0.195, 0.0425, 0.0475, 0.001, 0.002], [-0.150, 0.0385, 0.044, 0, 0.002],
  [-0.100, 0.031, 0.037, 0, 0.001], [-0.055, 0.0245, 0.0315, 0, 0], [-0.020, 0.0205, 0.0285, 0, 0], [0.004, 0.0195, 0.0285, 0, 0], [0.022, 0.017, 0.030, 0, 0]];
/** each finger, little finger last: its knuckle (y, z), its three bones, their thickness there, and how far each joint is bent (radians) */
const FINGERS = [
  { y: 0.091, z: 0.0290, L: [0.042, 0.025, 0.020], r: 0.0106, b: [0.80, 1.30, 0.62], fan: 0.00 },
  { y: 0.095, z: 0.0098, L: [0.045, 0.028, 0.021], r: 0.0108, b: [0.98, 1.40, 0.62], fan: -0.01 },
  { y: 0.091, z: -0.0096, L: [0.042, 0.027, 0.021], r: 0.0103, b: [1.10, 1.44, 0.62], fan: 0.01 },
  { y: 0.083, z: -0.0276, L: [0.034, 0.021, 0.018], r: 0.0092, b: [1.20, 1.40, 0.60], fan: 0.04 }];
/** the thumb's joints, and its thickness at each: along the side of the first finger, its end resting on it */
const THUMB = [[-0.006, 0.016, 0.020, 0.0165], [-0.019, 0.050, 0.041, 0.0135], [-0.025, 0.081, 0.0480, 0.0118], [-0.035, 0.107, 0.0475, 0.0094]];

/** a rounded cone's distance: from a (its radius ra) to b (rb) @param {number[]} p @param {number[]} a @param {number[]} b @param {number} ra @param {number} rb */
function cone(p, a, b, ra, rb) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
  const t = Math.max(0, Math.min(1, (px * x + py * y + pz * z) / (x * x + y * y + z * z)));
  return Math.hypot(px - x * t, py - y * t, pz - z * t) - ra - (rb - ra) * t;
}
/** the two of them run together over k m @param {number} a @param {number} b @param {number} k */
const blend = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** the bones of the fingers, end to end with their thickness @type {number[][][]} */
const BONES = FINGERS.map((f) => {
  let x = 0.002, y = f.y, z = f.z, bend = 0;
  const out = [[x, y, z, f.r * 1.06]];
  f.L.forEach((l, i) => {
    bend += f.b[i];
    x -= Math.sin(bend) * l; y += Math.cos(bend) * l * Math.cos(f.fan); z += Math.sin(f.fan) * l * (i ? 0.2 : 1);
    out.push([x, y, z, f.r * [0.98, 0.9, 0.78][i]]);
  });
  return out;
});
/** the forearm @param {number[]} p */
function fore(p) {
  let i = 0; const y = Math.max(FORE[0][0], Math.min(FORE[FORE.length - 1][0], p[1]));
  while (i < FORE.length - 2 && y > FORE[i + 1][0]) i++;
  const a = FORE[i], b = FORE[i + 1], t = (y - a[0]) / (b[0] - a[0]), at = (/** @type {number} */ k) => a[k] + (b[k] - a[k]) * t;
  const rx = at(1), rz = at(2), u = (p[0] - at(3)) / rx, v = (p[2] - at(4)) / rz, q = Math.hypot(u, v), side = (q - 1) * Math.min(rx, rz) * (q > 1e-6 ? 1 : 1);
  const over = p[1] - y; // (past an end: rounded off)
  return over ? Math.hypot(Math.max(side, 0), over) + Math.min(side, 0) - (over < 0 ? 0.012 : 0) * 0 : side;
}
/** the palm: a rounded slab, wider and thinner to the knuckles @param {number[]} p */
function palm(p) {
  const t = Math.max(0, Math.min(1, p[1] / 0.088)), hw = 0.026 + 0.0125 * t, th = 0.0155 - 0.0025 * t, r = 0.0115;
  const arch = 0.004 * (1 - (p[2] / 0.04) ** 2); // (the back of it is a little round)
  const dx = Math.max(Math.abs(p[0] - arch + 0.004) - th + r, 0), dz = Math.max(Math.abs(p[2] + 0.001) - hw + r, 0), dy = p[1] > 0.082 ? p[1] - 0.082 : Math.min(p[1] - 0.004, 0);
  return Math.hypot(dx, dz, dy) - r;
}
/** the forearm and the hand, all of it: how far outside it is a point @param {number[]} p */
export function handAt(p) {
  let d = fore(p);
  d = blend(d, Math.hypot((p[0] - 0.010) * 1.1, p[1] + 0.012, p[2] + 0.017) - 0.0125, 0.012); // (the bone at the wrist)
  d = blend(d, palm(p), 0.024);
  d = blend(d, cone(p, [-0.012, 0.012, 0.014], [-0.020, 0.048, 0.030], 0.0165, 0.0135), 0.014); // (the ball of the thumb)
  d = blend(d, cone(p, [-0.014, 0.036, 0.030], [-0.007, 0.076, 0.028], 0.010, 0.0085), 0.016); // (the web between it and the first finger)
  let f = 9;
  for (const B of BONES) {
    let g = 9; // (each finger one piece, a crease between it and the next)
    for (let i = 0; i < 3; i++) g = blend(g, cone(p, B[i], B[i + 1], B[i][3], B[i + 1][3]), 0.003);
    f = Math.min(f, g);
  }
  d = blend(d, f, 0.010); // (the knuckles round over into the back of the hand)
  let t = 9;
  for (let i = 0; i < 3; i++) t = blend(t, cone(p, THUMB[i], THUMB[i + 1], THUMB[i][3], THUMB[i + 1][3]), 0.005);
  return blend(d, t, 0.0008 + 0.0132 * Math.max(0, Math.min(1, (0.068 - p[1]) / 0.02)));
}
/** the upper arm on its own, the elbow at 0 and the shoulder along y @param {number[]} p */
const upperAt = (p) => blend(cone(p, [0, 0, 0], [0, 0.13, 0.004], 0.036, 0.046), cone(p, [0, 0.13, 0.004], [0, 0.29, 0], 0.046, 0.05), 0.02);

/** a grid over a shape: where it begins, its cells' size, how many corners each way, how far outside the shape each is (D), and which corner of the surface lies in each cell (id)
 * @typedef {{ lo: number[], h: number, nx: number, ny: number, nz: number, D: Float32Array, id: Int32Array }} Grid */
/** @typedef {(p: number[]) => number} Shape how far outside it a point is */
/** a block of the grid, cells a side */ const BLOCK = 4;
/** what is worked out of it so far (mesh: a rest after PIECE of it) */ let did = 0;
const POINT = [0, 0, 0];

/** the block from cell i, j, k on, how far each of its corners is outside; true if the surface may go through it (by its middle: one it is nowhere near is all inside or
 * all outside) @param {Grid} G @param {Shape} F @param {number} i @param {number} j @param {number} k */
function measure({ lo, h, nx, ny, nz, D }, F, i, j, k) { // (a grid, a shape and a place)
  const p = POINT;
  p[0] = lo[0] + (i + 1.5) * h; p[1] = lo[1] + (j + 1.5) * h; p[2] = lo[2] + (k + 1.5) * h;
  const mid = F(p), off = Math.abs(mid) > h * BLOCK * 0.95; did++;
  for (let e = 0; e < BLOCK ** 3; e++) {
    const a = i + (e & 3), b = j + ((e >> 2) & 3), c = k + (e >> 4);
    if (a >= nx || b >= ny || c >= nz) continue;
    let d = mid;
    if (!off) { p[0] = lo[0] + a * h; p[1] = lo[1] + b * h; p[2] = lo[2] + c * h; d = F(p); did++; }
    D[a + nx * (b + ny * c)] = d;
  }
  return !off;
}
/** where in a cell the surface goes through it, the middle of where it crosses its edges, into POINT; false where it doesn't @param {Grid} G @param {number} o the cell */
function crossed({ D, nx, ny }, o) {
  const s = [1, nx, nx * ny], c = [0, 0, 0]; let x = 0, y = 0, z = 0, m = 0;
  for (let e = 0; e < 12; e++) {
    const ax = e >> 2; c[ax] = 0; c[(ax + 1) % 3] = e & 1; c[(ax + 2) % 3] = (e >> 1) & 1;
    const at = o + c[0] + c[1] * s[1] + c[2] * s[2], a = D[at], d = D[at + s[ax]];
    if ((a < 0) === (d < 0)) continue;
    c[ax] = a / (a - d); x += c[0]; y += c[1]; z += c[2]; m++;
  }
  if (m) { POINT[0] = x / m; POINT[1] = y / m; POINT[2] = z / m; }
  return m > 0;
}
/** the surface's corner by a point q near it: where it is, which way it faces, and how open it lies @param {{ P: number[], N: number[], A: number[], M: number[] }} O @param {Shape} F
 * @param {number[]} q @param {number} E a step to tell its slope by */
function corner({ P, N, A, M }, F, q, E) {
  const d = F(q), g = [0, 0, 0], u = [0, 0, 0];
  for (let a = 0; a < 3; a++) { q[a] += E; g[a] = F(q) - d; q[a] -= E; }
  const l = Math.hypot(g[0], g[1], g[2]) || 1;
  for (let a = 0; a < 3; a++) g[a] /= l;
  P.push(q[0] - g[0] * d, q[1] - g[1] * d, q[2] - g[2] * d); N.push(g[0], g[1], g[2]);
  // (the air it sees: how far a point off it is from everything, against how far it would be off a flat)
  let all = 0, first = 0;
  for (const r of OPEN) { for (let a = 0; a < 3; a++) u[a] = q[a] + g[a] * r; const v = Math.max(0, Math.min(1, F(u) / r)); if (r === OPEN[0]) first = v; all += v; }
  A.push(Math.min(first + 0.15, all / 3 + 0.08, 1)); M.push(0); did += 7;
}
/** the triangles between the corners of cells side by side @param {Grid} G @returns {number[]} */
function sides({ nx, ny, nz, D, id }) {
  /** @type {number[]} */ const I = [], s = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 3; i < (nx - 1) * 3; i++) {
    const ax = i % 3, o = (i - ax) / 3 + nx * (j + ny * k), a = D[o] < 0;
    if (a === D[o + s[ax]] < 0) continue;
    const u = s[(ax + 1) % 3], v = s[(ax + 2) % 3], c = [id[o], id[o - u], id[o - u - v], id[o - v]];
    if (a) I.push(c[0], c[1], c[2], c[0], c[2], c[3]); else I.push(c[0], c[2], c[1], c[0], c[3], c[2]);
  }
  return I;
}
/**
 * A shape's surface as triangles (surface nets: a corner in each cell it goes through), a piece at a time. @param {Shape} F
 * @param {number[]} lo @param {number[]} hi @param {number} h the cells' size @returns {Generator<void, Mesh>}
 */
function* mesh(F, lo, hi, h) {
  const [nx, ny, nz] = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), n = nx * ny * nz, B = BLOCK;
  /** @type {Grid} */ const G = { lo, h, nx, ny, nz, D: new Float32Array(n), id: new Int32Array(n).fill(-1) };
  const rest = () => { if (did <= PIECE) return false; did = 0; return true; };
  /** @type {number[]} */ const near = [];
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    if (measure(G, F, i, j, k)) near.push(i, j, k);
    if (rest()) yield;
  }
  const O = { P: /** @type {number[]} */ ([]), N: /** @type {number[]} */ ([]), A: /** @type {number[]} */ ([]), M: /** @type {number[]} */ ([]) }, q = [0, 0, 0], W = B + 1;
  // (a block's far faces are its neighbors' cells: one cell before it looked through too)
  for (let b = 0; b < near.length; b += 3) for (let e = 0; e < W ** 3; e++) {
    const i = near[b] - 1 + (e % W), j = near[b + 1] - 1 + (Math.floor(e / W) % W), k = near[b + 2] - 1 + Math.floor(e / W / W), o = i + nx * (j + ny * k);
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1 || G.id[o] >= 0 || !crossed(G, o)) continue;
    q[0] = lo[0] + (i + POINT[0]) * h; q[1] = lo[1] + (j + POINT[1]) * h; q[2] = lo[2] + (k + POINT[2]) * h;
    G.id[o] = O.M.length; corner(O, F, q, h * 0.3);
    if (rest()) yield;
  }
  return { P: Float32Array.from(O.P), N: Float32Array.from(O.N), A: Float32Array.from(O.A), M: Uint8Array.from(O.M), I: Uint16Array.from(sides(G)) };
}
/** how much of it is worked out at a time: some half a millisecond */ const PIECE = 500, OPEN = [0.004, 0.009, 0.016];
/** @type {{ hand: Mesh, upper: Mesh } | null} */ let made = null;
/** @type {Generator<void, { hand: Mesh, upper: Mesh }> | null} */ let making = null;
/** the arm, modeled a piece at a time for ms milliseconds, or all that is left; null until it is whole @param {number} [ms] */
export function armModel(ms = Infinity) {
  if (made) return made;
  making ??= model();
  for (const t0 = performance.now(); ;) {
    const r = making.next();
    if (r.done) { making = null; return (made = r.value); }
    if (performance.now() - t0 > ms) return null;
  }
}
function* model() {
  const hand = yield* mesh(handAt, [-0.085, -0.285, -0.060], [0.056, 0.150, 0.066], 0.005), upper = yield* mesh(upperAt, [-0.06, -0.05, -0.06], [0.06, 0.35, 0.06], 0.012);
  // the thumb's nail: on the back of its last bone
  const [, , a, b] = THUMB, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  for (let i = 0; i < hand.M.length; i++) {
    const x = hand.P[i * 3] - a[0], y = hand.P[i * 3 + 1] - a[1], z = hand.P[i * 3 + 2] - a[2], t = (x * d[0] + y * d[1] + z * d[2]) / L / L;
    if (t > 0.62 && t < 1.22 && hand.N[i * 3] * 0.45 + hand.N[i * 3 + 2] * 0.89 > 0.8 && Math.hypot(x - d[0] * t, y - d[1] * t, z - d[2] * t) < 0.013) hand.M[i] = 1;
  }
  return { hand, upper };
}

// ---------------------------------------------------------------- the swing
/** @param {V3} a @param {V3} b @returns {V3} */ const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {V3} a @returns {V3} */ const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/**
 * An arm at a moment of the stride, from the eyes: right, forward, up, meters. @param {number} side 1 the right one, -1 the left
 * @param {number} phase the runner's @param {{ effort: number, spent: number, k: number, arm: number }} o effort: how hard they run (1: all they can hold); spent:
 * 0 to 1; k: their height over 1.75 m; arm: how wide they swing
 */
export function armPose(side, phase, { effort, spent, k, arm }) {
  const g = gaitOf(effort), p = side > 0 ? phase : phase + Math.PI;
  // (as computePose has it: forward as the leg on its side goes back. A tired one swings less, low, late to come up, the hands hanging open)
  const s = Math.sin(p - 0.97 - 0.12 * spent), f = -s, up = Math.max(0, f);
  const amp = (0.46 + 0.13 * g + 0.02 * g * g) * arm * (1 - 0.06 * spent);
  const sa = -0.15 + 0.03 * spent + amp * f, ef0 = 1.62 + (0.2 + 0.1 * g) * f + 0.05 * spent;
  // (never so far up that its underside faces the eyes: eased into a slope of some 50 degrees)
  const fa0 = sa + ef0, fa1 = fa0 > 1.9 ? 1.9 + 0.55 * Math.tanh((fa0 - 1.9) / 0.55) : fa0, ef = fa1 - sa;
  const out = 0.17 + 0.05 * Math.max(0, -f), inw = 0.13 + 0.13 * up + 0.05 * spent + (side > 0 ? 0.02 : -0.02), fa = sa + ef;
  const S = /** @type {V3} */ ([side * 0.195 * k, -0.055 * k, -0.235 * k - 0.006 * spent + 0.006 * f]);
  const u = unit([side * Math.sin(out), Math.sin(sa) * Math.cos(out), -Math.cos(sa) * Math.cos(out)]);
  const E = /** @type {V3} */ ([S[0] + u[0] * 0.29 * k, S[1] + u[1] * 0.29 * k, S[2] + u[2] * 0.29 * k]);
  const F = unit([-side * Math.sin(inw), Math.sin(fa) * Math.cos(inw), -Math.cos(fa) * Math.cos(inw)]);
  // the hand: its thumb up and turned a little in, so some of its back shows; the wrist loose, a moment behind the arm
  const d = F[2], T0 = unit([-F[0] * d, -F[1] * d, 1 - F[2] * d]), W = cross(F, T0), turning = Math.cos(p - 1.25), pr = 0.84 - 0.26 * turning + 0.08 * spent + (side > 0 ? 0.05 : -0.06);
  const T = unit([T0[0] * Math.cos(pr) - side * W[0] * Math.sin(pr), T0[1] * Math.cos(pr) - side * W[1] * Math.sin(pr), T0[2] * Math.cos(pr) - side * W[2] * Math.sin(pr)]);
  const lag = Math.cos(p - 0.97 - 0.12 * spent); // (up: the hand trails down; down: up)
  return { S, E, F, T, X: /** @type {V3} */ (cross(F, T).map((v) => v * side)), nod: 0.10 * lag * (0.7 + 0.3 * g) - 0.12 - 0.07 * spent, k };
}

// ---------------------------------------------------------------- the drawing
/** the runners' tones (pixelFine.js): the light's side a fifth of the way to its color, the shaded one a fifth to the shade's; and deeper, for what the fingers shade
 * @param {number[]} c @param {number[]} to @param {number} t */
const toward = (c, to, t) => c.map((v, i) => Math.round(v + (to[i] - v) * t));
const WARM = [255, 246, 214], COOL = [24, 26, 52], INK = [26, 20, 28];
const pack = (/** @type {number[]} */ c) => (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
/** @param {string} hex @returns {number[]} light, own, shaded, deep, line inside, outline, nail, the light's edge on what is in the light */
function tones(hex) {
  const c = hexToRgb(hex), own = c.map((v) => Math.round(v * 0.985));
  const lum = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255; // (a dark skin's light side less: as much of the way there was twice as far)
  return [toward(c, WARM, 0.08 + 0.09 * lum), own, toward(c.map((v) => Math.round(v * 0.9)), COOL, 0.07), toward(c, COOL, 0.24), toward(c, INK, 0.45), toward(c, INK, 0.62), toward(c, [255, 222, 206], 0.18 + 0.30 * lum), toward(c, WARM, 0.14 + 0.12 * lum)].map(pack);
}
/** the picture being made: how far off each pixel is, and its tone @type {Float32Array} */ let Zb = new Float32Array(0);
/** @type {Uint8Array} */ let To = new Uint8Array(0);
/** a mesh's corners on the picture: x, y, 1 / depth and light, by fours @type {Float32Array} */ let Q = new Float32Array(0);

/** a glove comes this far down the forearm, and a sleeve (over it) this far up, m from the wrist */ const CUFF = -0.035, HEM = 0.004;
/** what of the picture the arm covers: x and y from, x and y to */ const BOX = [0, 0, 0, 0];

/**
 * A mesh drawn into the picture. @param {Mesh} m @param {ArrayLike<number>} T its corners to the lens (right, up, depth): three across, three along, three up, then where
 * its 0 is @param {number} k its size @param {number} nod how far the hand is bent at the wrist (0: it is no hand)
 * @param {{ F: number, cx: number, cy: number, w: number, h: number, L: V3 }} v @param {number} part 0 the hand, 1 the arm
 * @param {number} [hem] where what is on it ends or begins, m from the wrist (none: it is bare) @param {boolean} [glove] a glove on it
 */
function raster(m, T, k, nod, { F, cx, cy, w, h, L }, part, hem = Infinity, glove = false) { // eslint-disable-line max-params -- a mesh and how it stands
  const n = m.P.length / 3, { P, N, A } = m, cb1 = Math.cos(nod), sb1 = Math.sin(nod);
  // (the light as the mesh has it, so no normal need be turned)
  const la = T[0] * L[0] + T[1] * L[1] + T[2] * L[2], lb = T[3] * L[0] + T[4] * L[1] + T[5] * L[2], le = T[6] * L[0] + T[7] * L[1] + T[8] * L[2];
  if (Q.length < n * 4) Q = new Float32Array(n * 4);
  let bx0 = w, by0 = h, bx1 = 0, by1 = 0;
  for (let i = 0, j = 0, o = 0; i < n; i++, j += 3, o += 4) {
    const a = P[j] * k; let b = P[j + 1], e = P[j + 2], nb = N[j + 1], ne = N[j + 2];
    if (nod && b > -0.025) { // (bent smoothly over a few centimeters)
      let cb = cb1, sb = sb1;
      if (b < 0.025) { const t = (b + 0.025) / 0.05, r = nod * t * t * (3 - 2 * t); cb = Math.cos(r); sb = Math.sin(r); }
      const y = b * cb - e * sb; e = b * sb + e * cb; b = y;
      const v = nb * cb - ne * sb; ne = nb * sb + ne * cb; nb = v;
    }
    b *= k; e *= k;
    const d = T[2] * a + T[5] * b + T[8] * e + T[11];
    if (d < 0.03) { Q[o + 2] = 0; continue; }
    const x = cx + ((T[0] * a + T[3] * b + T[6] * e + T[9]) * F) / d, y = cy - ((T[1] * a + T[4] * b + T[7] * e + T[10]) * F) / d;
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
    Q[o] = x; Q[o + 1] = y; Q[o + 2] = 1 / d;
    Q[o + 3] = (N[j] * la + nb * lb + ne * le) * (0.55 + 0.45 * A[i]) - (1 - A[i]) * 0.75;
  }
  if (bx1 <= 0 || by1 <= 0 || bx0 >= w || by0 >= h) return;
  BOX[0] = Math.max(0, Math.min(BOX[0], Math.floor(bx0) - 1)); BOX[1] = Math.max(0, Math.min(BOX[1], Math.floor(by0) - 1));
  BOX[2] = Math.min(w, Math.max(BOX[2], Math.ceil(bx1) + 1)); BOX[3] = Math.min(h, Math.max(BOX[3], Math.ceil(by1) + 1));
  const { I, M } = m;
  for (let t = 0; t < I.length; t += 3) {
    const ia = I[t], ib = I[t + 1], ic = I[t + 2], a = ia * 4, b = ib * 4, c = ic * 4;
    if (!Q[a + 2] || !Q[b + 2] || !Q[c + 2]) continue;
    const ax = Q[a], ay = Q[a + 1], bx = Q[b], by = Q[b + 1], gx = Q[c], gy = Q[c + 1], ar = (bx - ax) * (gy - ay) - (by - ay) * (gx - ax);
    if (ar >= 0 || (ay > h && by > h && gy > h)) continue; // (facing away, or below the picture)
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, gx) - 0.5)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, gx) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, gy) - 0.5)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, gy) - 0.5)), on = P[ia * 3 + 1] > hem, nail = !glove && M[ia] + M[ib] + M[ic] > 1, what = (part << 4) | (on ? 32 : 0);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (gy - py) - (by - py) * (gx - px)) / ar, v = ((gx - px) * (ay - py) - (gy - py) * (ax - px)) / ar, q = 1 - u - v;
      if (u < -1e-4 || v < -1e-4 || q < -1e-4) continue;
      const z = u * Q[a + 2] + v * Q[b + 2] + q * Q[c + 2], o = y * w + x;
      if (z <= Zb[o]) continue;
      Zb[o] = z;
      const l = u * Q[a + 3] + v * Q[b + 3] + q * Q[c + 3];
      To[o] = (nail && l > -0.1 ? 7 : 4 - Number(l > -0.40) - Number(l > 0.12) - Number(l > 0.80)) | what;
    }
  }
}
/**
 * One arm, on a picture w by h art pixels: its skin's tones, its outline, clear elsewhere. @param {ReturnType<typeof armPose>} A @param {number} side
 * @param {{ F: number, cx: number, cy: number, w: number, h: number, pitch: number, turn: number, sun: number, skin: string, glove?: string | null, sleeve?: string | null }} o the lens: F, its middle (cx, cy), how far down it looks,
 * how far the head is turned (left more), which side the light is on: the picture is of what it covers alone
 * @returns {{ px: Uint32Array, x: number, y: number, w: number, h: number } | null}
 */
export function drawArm(A, side, { F, cx, cy, w, h, pitch, turn, sun, skin, glove, sleeve }) {
  const { hand, upper } = /** @type {NonNullable<typeof made>} */ (armModel()), n = w * h, c = Math.cos(pitch), s = Math.sin(pitch), ct = Math.cos(turn), st = Math.sin(turn);
  if (Zb.length < n) { Zb = new Float32Array(n); To = new Uint8Array(n); }
  Zb.fill(0, 0, n); To.fill(0, 0, n); BOX[0] = w; BOX[1] = h; BOX[2] = BOX[3] = 0;
  // (from the eyes to the lens: right, up, depth)
  const out3 = (/** @type {number[]} */ [x, y, z]) => { const Y = y * ct - x * st; return [x * ct + y * st, z * c + Y * s, Y * c - z * s]; };
  const L = /** @type {V3} */ (unit([sun * 0.62, 0.66, -0.42])), v = { F, cx, cy, w, h, L }, { E, F: D, T, X, k } = A;
  const hem = sleeve ? HEM : CUFF, wrist = [E[0] + D[0] * 0.262 * k, E[1] + D[1] * 0.262 * k, E[2] + D[2] * 0.262 * k];
  raster(side < 0 ? mirrored(hand) : hand, [...out3(X), ...out3(D), ...out3(T), ...out3(wrist)], k, A.nod, v, 0, sleeve ?? glove ? hem : undefined, !!glove);
  const U = unit([A.S[0] - E[0], A.S[1] - E[1], A.S[2] - E[2]]), R = unit(cross(U, [0, 1, 0]));
  raster(upper, [...out3(R), ...out3(U), ...out3(cross(R, U)), ...out3(E)], k, 0, v, 1);
  const [x0, y0, x1, y1] = BOX;
  if (x1 <= x0) return null;
  plain(w, BOX);
  const fore = tones(sleeve ?? skin), palm = tones(glove ?? skin), W = x1 - x0, out = new Uint32Array(W * (y1 - y0));
  // a line where one thing stands in front of another (a finger, the thumb, the wrist before the arm), and all around it
  for (let y = y0, q = 0; y < y1; y++) for (let x = x0, i = y * w + x0; x < x1; x++, i++, q++) {
    const l = x > 0 ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y > 0 ? i - w : i, d = y < h - 1 ? i + w : i;
    if (!To[i]) { const by = To[l] || To[r] || To[u] || To[d]; if (by) out[q] = (by & 32 ? palm : fore)[5]; continue; }
    const C = To[i] & 32 ? palm : fore;
    const z = 1 / Zb[i] - 0.009; // (nearer than that by a centimeter: in front of this)
    if ((Zb[l] && 1 / Zb[l] < z) || (Zb[r] && 1 / Zb[r] < z) || (Zb[u] && 1 / Zb[u] < z) || (Zb[d] && 1 / Zb[d] < z)) { out[q] = C[4]; To[i] |= 8; }
  }
  // and by it, as on every runner (pixelFine.js shadeInto), a light edge to the light's side and a shaded one away from it
  const end = (/** @type {number} */ i) => !To[i] || (To[i] & 8) > 0;
  for (let y = y0, q = 0; y < y1; y++) for (let x = x0, i = y * w + x0; x < x1; x++, i++, q++) {
    const t = To[i] & 15;
    if (!t || t > 7) continue;
    const C = To[i] & 32 ? palm : fore, a = x + sun, b = x - sun, lit = (a >= 0 && a < w && end(i + sun)) || (y > 0 && end(i - w)), dim = (b >= 0 && b < w && end(i - sun)) || (y < h - 1 && end(i + w));
    let c = C[t > 4 ? 6 : t - 1];
    if (lit !== dim && t < 5) c = lit ? C[t === 1 ? 7 : 0] : C[Math.min(t, 3)];
    out[q] = c;
  }
  return { px: out, x: x0, y: y0, w: W, h: y1 - y0 };
}
/** scratch: a patch's pixels, and those looked at */ let PATCH = new Int32Array(256), SEEN = new Uint8Array(0);
/** the pixels of one tone that hang together with i, into PATCH; how many @param {number} i @param {number} w @param {number} n */
function patch(i, w, n) {
  const t = To[i]; let m = 1; PATCH[0] = i; SEEN[i] = 1;
  for (let j = 0; j < m; j++) {
    const o = PATCH[j], x = o % w;
    for (const q of [x ? o - 1 : -1, x < w - 1 ? o + 1 : -1, o - w, o + w]) {
      if (q < 0 || q >= n || SEEN[q] || To[q] !== t) continue;
      if (m === PATCH.length) { const P = new Int32Array(m * 2); P.set(PATCH); PATCH = P; }
      SEEN[q] = 1; PATCH[m++] = q;
    }
  }
  return m;
}
/** a patch of light or shade too small to be a shape (SMALL pixels, by its tone) is given its skin's own tone: they were specks and blots @param {number} w @param {number[]} box */
function plain(w, [x0, y0, x1, y1]) {
  const n = y1 * w, SMALL = [0, 80, 0, 24];
  if (SEEN.length < n) SEEN = new Uint8Array(n);
  SEEN.fill(0, 0, n);
  for (let y = y0; y < y1; y++) for (let i = y * w + x0, e = y * w + x1; i < e; i++) {
    const t = To[i];
    if (!t || SEEN[i] || ((t & 15) !== 1 && (t & 15) !== 3)) continue;
    const m = patch(i, w, n);
    if (m < SMALL[t & 15]) for (let j = 0; j < m; j++) To[PATCH[j]] = (t & 0xf0) | 2;
  }
}
/** @type {Mesh | null} */ let left = null;
/** the other hand's: turned over, its triangles the other way round @param {Mesh} m @returns {Mesh} */
function mirrored(m) {
  if (left) return left;
  const I = m.I.slice();
  for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  return (left = { ...m, I });
}
