// What stands beside a few well-known courses and is in no map as it is: White Stadium and the old bear dens at Franklin Park, the
// finish building, the pavilion and the awards stand at LaVern Gibson, the amphitheater and the restrooms at Woodward Park. Each one's
// place, outline and heights are measured in the course's laser scan (USGS 3DEP: Boston 2021, Terre Haute 2017, Fresno 2021) and
// looked at on the aerial photo. Meters of the course's own world, heights over the ground there.

/* eslint max-params: off -- faces and beams by their corners, sizes and colors */
import { shade } from '../util.js';

/** @typedef {[number, number]} P2 */
/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {import('./solids.js').Solids} Solids */
/** @typedef {(x: number, y: number) => number} Land */

const CONC = '#dcd9d0', CONC_LT = '#eae8e1', CONC_DK = '#c3bfb4', GLASS = '#3d4b59', WHITE = '#e9e8e4';
const PAINT = '#efece2', EDGE = '#8d8a80', LINE = '#aaa79b', DIRT = '#b5af9f', STAIN = '#cdc7b6', STAIN2 = '#d9d3c4', PATCH = '#f6f4ed', PANE = '#4a4f50', DOOR = '#a5282a', BENCH = '#4d5a4a';
const MORTAR = '#5d5347', TILE = '#7d5a48', TILES = ['#6e4d3d', '#8a6551', '#75543f'], BLOCKS = ['#8d7656', '#7b6549', '#9c8662', '#85817a', '#716656', '#a38a5f', '#8f8a82', '#6b5945'], PALE = ['#b9bcb6', '#adb1ac', '#c4c5be'];
const RUST = '#74392a', RUST_DK = '#55302a', ROOF = '#a4503a', IVY = ['#3f5a2b', '#4c6a33', '#35502a', '#5b7538'], STONE_LT = '#a69e8f';
const METAL = '#cfd6d4', GREEN = '#7f9890', WOOD = '#8b6f58', BROWN = '#7d6a5f';

/** the lowest ground along an outline, and the highest @param {Land} land @param {number[][]} p @returns {[number, number]} */
function under(land, p) {
  let lo = Infinity, hi = -Infinity;
  p.forEach(([x, y], i) => {
    const [bx, by] = p[(i + 1) % p.length], n = Math.ceil(Math.hypot(bx - x, by - y) / 3) || 1;
    for (let k = 0; k < n; k++) { const z = land(x + ((bx - x) * k) / n, y + ((by - y) * k) / n); lo = Math.min(lo, z); hi = Math.max(hi, z); }
  });
  return [lo, hi];
}
/** a frame: u along from a to b, w to its right (o: from a) @param {P2} a @param {P2} b @param {number} [sg] 1: w to the right, -1: the left */
function frame(a, b, sg = 1) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l;
  return { l, at: (/** @type {number} */ u, /** @type {number} */ w, /** @type {number} */ z) => /** @type {P3} */ ([a[0] + tx * u + ty * w * sg, a[1] + ty * u - tx * w * sg, z]) };
}
/** a face on a solid's side, whichever way its corners were given: turned to look along (nx, ny) @param {Solids} S @param {P3[]} q @param {string} c
 * @param {number} nx @param {number} ny @param {boolean} [fine] */
function on(S, q, c, nx, ny, fine = false) {
  const [a, b, d] = q, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  S.face((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny < 0 ? q.slice().reverse() : q, c, fine);
}
/** a course's own numbers from 0 to 1, always the same @param {number} i */
const rnd = (i) => { const q = Math.sin(i * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };

// ---------------------------------------------------------------- White Stadium
/** How far back from the track its stands reach, by the meters along them: straight at both ends, a bow between */
const BOW = [[0, 20], [18.6, 20], [19, 24], [25, 27.5], [30, 30.1], [35, 32.3], [40, 34.1], [45, 35.2], [50, 35.9], [55, 36.4], [60, 36.4], [65, 35.9], [70, 35], [75, 33.8], [80, 32.1], [85, 29.8],
  [90, 27.3], [97.6, 23], [98, 20], [116.6, 20]];
/** the height of the upper seats, w back from the track */
const seat = (/** @type {number} */ w) => 3.5 + (w - 9.4) * 0.372;
/**
 * One of its two stands of white concrete: a lower bank, a walk, the upper bank, its bowed back wall. (As it stood before it was rebuilt:
 * the races on this course were run past it.) @param {Solids} S @param {Land} land @param {P2} a @param {P2} b its foot by the track @param {number} sg
 * @param {string} name @param {boolean} box with the press box on top
 */
function stand(S, land, a, b, sg, name, box) {
  const F = frame(a, b, sg), track = F.at(F.l / 2, -6, 0), z = land(track[0], track[1]), P = (/** @type {number} */ u, /** @type {number} */ w, /** @type {number} */ h) => F.at(u, w, z + h);
  const foot = [...BOW.map(([u, w]) => P(u, w, 0)), P(116.6, 0, 0), P(0, 0, 0)].map((q) => [q[0], q[1]]), lo = Math.min(-0.6, under(land, foot)[0] - z - 0.6);
  S.begin('stand', name).foot.push(/** @type {P2[]} */ (foot));
  const prof = (/** @type {number} */ w) => [[0, lo], [0, 1.35], [6.4, 2.55], [9.4, 2.7], [9.4, 3.5], [w - 0.4, seat(w - 0.4)], [w - 0.4, seat(w) + 0.35], [w, seat(w) + 0.35], [w, lo]];
  S.loft(BOW.map(([u, w]) => prof(w).map(([q, h]) => P(u, q, h))), (k) => [CONC, CONC_DK, CONC_LT, CONC, CONC_DK, PAINT, EDGE, PAINT, CONC][k], { cap: PAINT });
  // its rows of benches, dark green slats: steps from the side
  const reach = (/** @type {number} */ w) => { // from where to where the stand is that deep
    /** @type {[number, number]} */ const r = [0, 116.6];
    if (w > 20) for (let i = 0; i + 1 < BOW.length; i++) {
      const [u0, w0] = BOW[i], [u1, w1] = BOW[i + 1], u = u0 + ((u1 - u0) * (w - w0)) / (w1 - w0 || 1);
      if (w0 < w && w1 >= w) r[0] = u;
      if (w0 >= w && w1 < w) r[1] = u;
    }
    return r;
  };
  for (let i = 1; i < 32; i++) {
    const w = i < 6 ? i * 1.03 : 9.4 + (i - 5.4) * 1.03, h = (i < 6 ? 1.35 + w * 0.1875 : seat(w)) + 0.16, [u0, u1] = reach(w + 1);
    if (u1 - u0 > 4) S.beam(P(u0 + 0.25, w, h), P(u1 - 0.25, w, h), 0.62, 0.4, BENCH);
  }
  backWall(S, land, P, sg, lo, box);
  // both ends: the same lines carried round, small windows under the upper seats
  for (const [u, e] of [[0, -1], [116.6, 1]]) {
    const o = P(u + e, 0, 0), q = P(u, 0, 0), nx = o[0] - q[0], ny = o[1] - q[1], base = land(...xy(P(u + e, 10, 0))) - z, top = (/** @type {number} */ w) => (w < 9.4 ? 1.35 + w * 0.17 : seat(w));
    const put = (/** @type {number} */ w0, /** @type {number} */ w1, /** @type {number} */ h0, /** @type {number} */ h1, /** @type {string} */ c, d = 0.03, fine = false) =>
      on(S, [P(u + e * d, w0, base + h0), P(u + e * d, w1, base + h0), P(u + e * d, w1, base + h1), P(u + e * d, w0, base + h1)], c, nx, ny, fine);
    on(S, [P(u + e * 0.02, 0, lo), P(u + e * 0.02, 20, lo), P(u + e * 0.02, 20, base + 0.45), P(u + e * 0.02, 0, base + 0.45)], DIRT, nx, ny);
    for (const h of LINES) { let w = 0.2; while (w < 19 && top(w) - 0.5 < base + h) w += 0.4; if (w < 19) put(w, 19.9, h, h + 0.1, LINE, 0.03, true); }
    for (let w = 11.6; w < 19; w += 2.4) if (top(w) - 0.6 > base + 3.5) put(w, w + 1.1, 2.3, 3.45, PANE, 0.05);
    on(S, [P(u + e * 0.03, 9.5, seat(9.5) - 0.3), P(u + e * 0.03, 19.9, seat(19.9) - 0.3), P(u + e * 0.03, 19.9, seat(19.9)), P(u + e * 0.03, 9.5, seat(9.5))], EDGE, nx, ny);
    for (let i = 0; i < 7; i++) { const w = 10 + rnd(i + u) * 9.4; put(w, w + 0.12 + rnd(i + 31) * 0.2, top(w) - base - 0.35 - 0.6 - rnd(i + 9) * 1.6, top(w) - base - 0.3, STAIN, 0.025, true); }
  }
  if (!box) return;
  // the raised middle, its back one with the wall's: the press box
  const [u0, u1, w0, h1] = [48, 74, 31.2, 15.7], /** @type {[number, number][]} */ back = [[74, 34.1], [70, 35], [65, 35.9], [60, 36.4], [55, 36.4], [50, 35.9], [48, 35.6]];
  S.prism([[u0, w0], [u1, w0], ...back].map(([u, w]) => P(u, w - (w > w0 ? 0.06 : 0), 0)), z + seat(w0) - 0.5, z + h1, PAINT, EDGE, 0);
  const f = P(0, -1, 0), g = P(0, 0, 0);
  on(S, [P(u0 + 0.6, w0 - 0.05, h1 - 2.3), P(u1 - 0.6, w0 - 0.05, h1 - 2.3), P(u1 - 0.6, w0 - 0.05, h1 - 0.9), P(u0 + 0.6, w0 - 0.05, h1 - 0.9)], GLASS, f[0] - g[0], f[1] - g[1]);
}
/** @param {P3} p @returns {P2} */
const xy = (p) => [p[0], p[1]];
/** the lines run around it, in meters over the ground: above, between and below its two bands of windows */
const LINES = [1.65, 2.05, 2.8, 3.55, 4.6, 5.45, 5.85, 6.35];
/** where its windows are, out from the middle to each side: one, then in twos and threes */
const PANES = [6.2, 11.6, 13.6, 19, 21, 26.4, 28.2, 30, 35, 36.8, 41.6, 43.4, 48, 52];
/**
 * The back of a stand: smooth white concrete, with lines run around it between two bands of windows, a dark edge on top and what the rain
 * has left under that. The west one has its red door in the middle, under a ledge between two round piers, the figures over it and seven
 * small windows one above the other. (By the photographs of it, Boston Preservation Alliance and The Arts Fuse, 2024. The name cut in it is left out.)
 * @param {Solids} S @param {Land} land @param {(u: number, w: number, h: number) => P3} P @param {number} sg @param {number} lo @param {boolean} door
 */
function backWall(S, land, P, sg, lo, door) {
  const z = P(0, 0, 0)[2], deep = (/** @type {number} */ u) => { for (let i = 0; i + 1 < BOW.length; i++) if (u <= BOW[i + 1][0]) return BOW[i][1] + ((BOW[i + 1][1] - BOW[i][1]) * (u - BOW[i][0])) / (BOW[i + 1][0] - BOW[i][0]); return 20; };
  const top = (/** @type {number} */ u) => (door && u > 48 && u < 74 ? 15.7 : seat(deep(u)) + 0.35), foot = (/** @type {number} */ u) => land(...xy(P(u, deep(u) + 0.6, 0))) - z, M = 60.8, G = foot(M);
  /** on the wall from u0 to u1, heights over the track, d out from it: bent where the wall is */
  const put = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {(u: number) => number} */ a, /** @type {(u: number) => number} */ b, /** @type {string} */ c, d = 0.03, fine = false) => {
    const U = [u0, ...BOW.map((q) => q[0]).filter((u) => u > u0 + 1e-6 && u < u1 - 1e-6), u1];
    for (let i = 0; i + 1 < U.length; i++) {
      const [p, q] = [U[i], U[i + 1]], A = P(p, deep(p), 0), B = P(q, deep(q), 0), l = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = ((B[1] - A[1]) / l) * sg, ny = (-(B[0] - A[0]) / l) * sg;
      const at = (/** @type {P3} */ o, /** @type {number} */ h) => /** @type {P3} */ ([o[0] + nx * d, o[1] + ny * d, z + h]);
      on(S, [at(A, a(p)), at(B, a(q)), at(B, b(q)), at(A, b(p))], c, nx, ny, fine);
    }
  };
  const flat = (/** @type {number} */ h) => () => G + h, box = (/** @type {number} */ u, /** @type {number} */ w, /** @type {number} */ h0, /** @type {number} */ h1, /** @type {string} */ c, d = 0.05, fine = false) => put(u - w / 2, u + w / 2, flat(h0), flat(h1), c, d, fine);
  put(0, 116.6, () => lo, (u) => foot(u) + 0.45, DIRT, 0.02);
  put(0, 48, (u) => top(u) - 0.35, top, EDGE); put(74, 116.6, (u) => top(u) - 0.35, top, EDGE); if (door) put(48.1, 73.9, () => 15.35, () => 15.7, EDGE); else put(48, 74, (u) => top(u) - 0.35, top, EDGE);
  for (const h of LINES) if (door) { put(0.2, M - 3.4, flat(h), flat(h + 0.1), LINE); put(M + 3.4, 116.4, flat(h), flat(h + 0.1), LINE); } else put(0.2, 116.4, (u) => foot(u) + h, (u) => foot(u) + h + 0.1, LINE);
  for (const o of PANES) for (const e of [-1, 1]) for (const [h0, h1] of [[2.3, 3.45], [5.1, 6.2]]) {
    const u = M + o * e, g = door ? G : foot(u);
    if (g + h1 > top(u) - 0.6) continue;
    put(u - 0.72, u + 0.72, () => g + h0 - 0.1, () => g + h1 + 0.1, LINE, 0.04, true); put(u - 0.6, u + 0.6, () => g + h0, () => g + h1, PANE, 0.055);
  }
  // what the rain left: streaks down from the edge, longer and shorter, and a paler patch here and there where it was painted over
  for (let i = 0; i < 90; i++) { const u = 1 + rnd(i * 3 + 400) * 114, w = 0.12 + rnd(i * 3 + 401) * 0.3, l = 0.5 + rnd(i * 3 + 402) ** 2 * 5; if (u < 47.5 || u > 74.5 || (u > 49 && u < 73)) put(u, u + w, (q) => Math.max(foot(q) + 6.8, top(q) - 0.35 - l), (q) => top(q) - 0.33, i % 3 ? STAIN : STAIN2, 0.024, true); }
  for (let i = 0; i < 26; i++) { const u = 3 + rnd(i * 5 + 800) * 104, w = 1.2 + rnd(i * 5 + 801) * 2.4, h = 6.8 + rnd(i * 5 + 802) * 6, k = 0.6 + rnd(i * 5 + 803) * 1.6; if (foot(u) + h + k < Math.min(top(u), top(u + w)) - 0.6) put(u, u + w, (q) => foot(q) + h, (q) => foot(q) + h + k, PATCH, 0.022); }
  if (!door) return;
  for (let i = 0; i < 7; i++) { box(M, 1.05, 7.35 + i * 1.2 - 0.1, 8.05 + i * 1.2 + 0.1, LINE, 0.04, true); box(M, 0.85, 7.35 + i * 1.2, 8.05 + i * 1.2, PANE); }
  for (const o of [1.2, 1.8, 2.4]) for (const e of [-1, 1]) box(M + o * e, 0.1, 4.6, 15.2, LINE, 0.035, true);
  // the door, its piers and its ledge
  const slab = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ out, /** @type {number} */ h0, /** @type {number} */ h1, /** @type {string} */ c) => {
    const n = 4, q = Array.from({ length: n + 1 }, (_, i) => { const u = u0 + ((u1 - u0) * i) / n, t = Math.min(i, n - i) / (n / 2); return P(u, deep(u) + out * (0.55 + 0.45 * Math.min(1, t * 1.6)), 0); });
    S.prism([P(u0, deep(u0) - 0.3, 0), ...q, P(u1, deep(u1) - 0.3, 0)], z + G + h0, z + G + h1, c, EDGE, 0);
  };
  box(M, 3.4, 0, 3.15, DOOR, 0.05); box(M, 0.08, 0, 3.15, '#6e1c1a', 0.06, true); box(M, 4.2, -0.4, 0.12, CONC_DK, 0.055);
  slab(M - 3.2, M - 1.75, 0.8, -0.7, 3.7, PAINT); slab(M + 1.75, M + 3.2, 0.8, -0.7, 3.7, PAINT); slab(M - 3.9, M + 3.9, 1.25, 3.6, 4.1, PAINT);
  // the figures over it, in relief: lit and in shade
  for (const [u, h, w, k, c] of /** @type {[number, number, number, number, string][]} */ ([[-0.9, 5.2, 0.5, 1.5, PATCH], [-0.45, 5.6, 0.45, 1.3, STAIN], [0, 4.9, 0.6, 1.7, PATCH], [0.5, 5.5, 0.4, 1.4, STAIN2], [0.95, 5.3, 0.5, 1.4, PATCH],
    [-0.9, 6.3, 0.35, 0.36, WHITE], [0.05, 6.55, 0.35, 0.36, WHITE], [0.95, 6.35, 0.35, 0.36, WHITE], [-0.3, 4.6, 1.5, 0.35, STAIN], [0.7, 4.55, 0.8, 0.5, PATCH]])) box(M + u, w, h, h + k, c, 0.05 + 0.004 * h, true);
}

// ---------------------------------------------------------------- the bear dens
/** the stone walls of their three yards: how high, and their middle line, with how much higher the wall curves up there @type {[number, [number, number, number?][]][]} */
const DENS = [
  [3.1, [[773.7, -165], [778.8, -162.9, 0.4], [782, -166.2, 0.6], [784.4, -166.9, 1.1], [787, -167.7, 1.6], [789.5, -167.3, 1.9], [794.6, -166.5, 1.9]]],
  [3.5, [[799.7, -173], [808.6, -185.6], [814, -192]]],
  [3.1, [[823.8, -162.9], [819, -163.5, 0.2], [814.3, -165.2, 0.7]]],
  [3, [[847.4, -164], [853, -166], [859.4, -168.9]]],
  [3.3, [[859.8, -225.1], [866.8, -227.7, 0.2], [869.2, -228.5, 0.7], [871, -229.2, 1.1], [873.3, -230.1, 1.4], [882.3, -233.4, 1.4]]],
  [3.4, [[882.2, -233.5], [884.4, -224], [885, -213], [884, -203], [880.4, -191], [875, -182], [867, -175]]],
];
/** and the iron bars on their open sides, level on top whatever the ground does: how high, how wide the metal roof over them (0: none), the line @type {[number, number, P2[]][]} */
const BARS = [
  [3.9, 2.8, [[774.3, -165.6], [785, -179.6], [796.3, -194.6]]], // (the front, by the path)
  [3.8, 2.4, [[796.3, -194.2], [802, -190], [808.4, -185.6]]],
  [3.5, 0, [[814, -191.9], [820, -189], [827, -187]]],
  [3.3, 0, [[826.8, -187.2], [825, -175], [823.4, -162.8]]],
  [3.1, 0, [[847.7, -164.2], [843.2, -176], [840.8, -187.6]]],
  [3.6, 0, [[840.8, -187.5], [847, -190.6], [853, -195.2], [858, -202], [860.4, -210], [861, -218], [860, -225.2]]],
];
/** the three small houses in them: how high, their corners @type {[number, P2[]][]} */
const HOUSES = [
  [3.7, [[794.6, -166.4], [799.4, -173.2], [806, -168.7], [814.4, -165.6], [811.4, -157.2], [804.4, -160]]],
  [3.7, [[859, -169.4], [866.4, -175.2], [871.6, -168], [864, -162.4]]],
  [4.2, [[884.4, -205.4], [884.8, -214], [894.2, -214], [893, -204.4]]],
];
/** which way is square to a line at each of its corners, as long as keeps what follows it as wide @param {(readonly [number, number, number?])[]} L @returns {P2[]} */
const square = (L) => L.map((b, i) => {
  const a = L[Math.max(0, i - 1)], c = L[Math.min(L.length - 1, i + 1)], u = [b[0] - a[0], b[1] - a[1]], w = [c[0] - b[0], c[1] - b[1]];
  const p = Math.hypot(u[0], u[1]), q = Math.hypot(w[0], w[1]), x = (p ? u[0] / p : 0) + (q ? w[0] / q : 0), y = (p ? u[1] / p : 0) + (q ? w[1] / q : 0), l = Math.hypot(x, y), k = i && i < L.length - 1 ? 2 / l : 1;
  return [(y / l) * k, (-x / l) * k];
});
/** the outline of a strip along a line, e to each side @param {(readonly [number, number, number?])[]} L @param {P2[]} N @param {number} e @returns {P2[]} */
const strip = (L, N, e) => [...L.map((q, i) => /** @type {P2} */ ([q[0] + N[i][0] * e, q[1] + N[i][1] * e])), ...L.map((q, i) => /** @type {P2} */ ([q[0] - N[i][0] * e, q[1] - N[i][1] * e])).reverse()];
/**
 * Roofless yards left as they were when the bears went: walls of big coursed blocks with a tiled edge, some of them painted over pale, ivy down
 * them, and rusty bars on the open sides, at the front under a metal roof. (As the Historic American Buildings Survey of 2005 describes
 * them and photographs of 2018 and 2019 show them; which sides are bars, by the scan: tops dead level over falling ground.) @param {Solids} S @param {Land} land
 */
function bearDens(S, land) {
  const T = 0.47;
  DENS.forEach(([h, L], n) => {
    const s = S.begin('den', `bear dens, wall ${n}`), N = square(L), top = L.map(([x, y, k = 0]) => land(x, y) + h + k);
    const ring = (/** @type {number} */ i, /** @type {number} */ t, /** @type {number} */ e, /** @type {number | null} */ d0, /** @type {number} */ d1) => { // between the i-th corner and the next, t of the way
      const j = Math.min(L.length - 1, i + 1), m = (/** @type {number} */ a, /** @type {number} */ b) => a + (b - a) * t, x = m(L[i][0], L[j][0]), y = m(L[i][1], L[j][1]), nx = m(N[i][0], N[j][0]), ny = m(N[i][1], N[j][1]), z = m(top[i], top[j]);
      const z0 = d0 === null ? land(x, y) - 1.2 : z + d0;
      return [[-1, z0], [1, z0], [1, z + d1], [-1, z + d1]].map(([k, q]) => /** @type {P3} */ ([x + nx * k * e, y + ny * k * e, q]));
    };
    S.loft(L.map((_, i) => ring(i, 0, T, null, -0.22)), MORTAR); s.foot.push(strip(L, N, T));
    for (let i = 0; i + 1 < L.length; i++) {
      // its edge: tiled lengths, not all quite level any more, one gone here and there
      const l = Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]), m = Math.max(1, Math.round(l / 1.3));
      for (let k = 0; k < m; k++) { const q = n * 57 + i * 19 + k, a = rnd(q) * 0.1; if (rnd(q + 0.5) > 0.1) S.loft([k / m, (k + 1) / m].map((t) => ring(i, t, T + 0.13, -0.26, a - 0.04)), TILES[q % 3], { cap: TILE }); }
      for (const sg of [-1, 1]) {
        const A = [0, 1].map((t) => ring(i, t, T, null, -0.22)[sg > 0 ? 1 : 0]);
        blocks(S, land, A[0], A[1], [top[i] - 0.22, top[i + 1] - 0.22], N[i][0] * sg, N[i][1] * sg, n * 97 + i * 31 + sg);
      }
    }
    for (const [i, j] of [[0, 1], [L.length - 1, L.length - 2]]) { const q = ring(i, 0, T, null, -0.22); blocks(S, land, q[0], q[1], [top[i] - 0.22, top[i] - 0.22], L[i][0] - L[j][0], L[i][1] - L[j][1], n * 97 + 900 + i); }
  });
  BARS.forEach(([h, roof, L], n) => {
    const s = S.begin('shade', `bear dens, bars ${n}`), N = square(L), len = L.slice(1).map((q, i) => Math.hypot(q[0] - L[i][0], q[1] - L[i][1]));
    let mean = 0; L.forEach(([x, y]) => { mean += land(x, y) / L.length; });
    const z = mean + h, eave = z - (roof ? 0.62 : 0.1), at = (/** @type {number} */ i, /** @type {number} */ t, /** @type {number} */ o = 0) => /** @type {P2} */ ([L[i][0] + (L[i + 1][0] - L[i][0]) * t + N[i][0] * o, L[i][1] + (L[i + 1][1] - L[i][1]) * t + N[i][1] * o]);
    s.foot.push(strip(L, N, roof ? roof / 2 : 0.2));
    len.forEach((l, i) => {
      const post = Math.max(1, Math.round(l / 4.4)), bars = Math.round(l / 0.38), up = (/** @type {P2} */ p, /** @type {number} */ z0, /** @type {number} */ z1, /** @type {number} */ w, /** @type {string} */ c, fine = false) => S.beam([p[0], p[1], z0], [p[0], p[1], z1], w, w, c, fine);
      for (let k = i ? 1 : 0; k <= post; k++) { const p = at(i, k / post); up(p, land(p[0], p[1]) - 0.6, eave + 0.05, 0.2, RUST); }
      for (let k = 1; k < bars; k++) { // (one out of eleven gone, one leaning)
        const q = n * 211 + i * 71 + k, p = at(i, k / bars), g = land(p[0], p[1]);
        if (rnd(q) > 0.09) S.beam([p[0], p[1], g - 0.2], [...(rnd(q) > 0.95 ? at(i, (k + 0.8) / bars) : p), roof ? eave : z + 0.25], 0.085, 0.085, q % 4 ? RUST_DK : RUST);
      }
      for (const d of [0.35, 0.5]) { const a = at(i, 0), b = at(i, 1), f = (/** @type {P2} */ p) => land(p[0], p[1]) + (eave - land(p[0], p[1])) * (d === 0.5 ? 0.6 : 0.12); S.beam([a[0], a[1], f(a)], [b[0], b[1], f(b)], 0.09, 0.09, RUST); }
      const a = at(i, 0), b = at(i, 1); S.beam([a[0], a[1], eave], [b[0], b[1], eave], 0.16, 0.2, RUST);
    });
    if (!roof) return;
    const e = roof / 2;
    S.loft(L.map(([x, y], i) => [[-e, -0.62], [-e, -0.7], [0, -0.12], [e, -0.7], [e, -0.62], [0, 0]].map(([o, d]) => /** @type {P3} */ ([x + N[i][0] * o, y + N[i][1] * o, z + d]))), (k) => [RUST_DK, RUST_DK, RUST_DK, RUST_DK, ROOF, ROOF][k], { cap: RUST });
    len.forEach((l, i) => { // the seams of its sheets, and where it has rusted through its paint
      for (let k = 1; k < l / 1.1; k++) for (const o of [-1, 1]) {
        const q = (/** @type {number} */ d, /** @type {number} */ w) => { const p = at(i, (k * 1.1 + d) / l, w * o); return /** @type {P3} */ ([p[0], p[1], z - (0.62 * w) / e + 0.02]); }, w = rnd(k * 7 + i * 3 + o) > 0.7 ? 0.8 : 0.07;
        if (k * 1.1 + w > l) continue;
        const c = [q(0, 0.03), q(w, 0.03), q(w, e - 0.03), q(0, e - 0.03)], up = (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[2][0] - c[0][0]) > 0;
        S.face(up ? c : c.reverse(), w > 0.1 ? '#8a4231' : '#8f4634', true);
      }
    });
  });
  HOUSES.forEach(([h, p], n) => {
    S.begin('den', `bear dens, house ${n}`).foot.push(p);
    const [lo, hi] = under(land, p), top = (lo + hi) / 2 + h, cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
    S.prism(p, lo - 0.6, top - 0.25, MORTAR, STONE_LT); S.prism(grown(p, 0.12), top - 0.3, top, TILE, STONE_LT, 0);
    p.forEach((q, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - q[0], b[1] - q[1]), nx = (b[1] - q[1]) / l, ny = -(b[0] - q[0]) / l, o = Math.sign(((q[0] + b[0]) / 2 - cx) * nx + ((q[1] + b[1]) / 2 - cy) * ny); blocks(S, land, q, b, [top - 0.3, top - 0.3], nx * o, ny * o, 700 + n * 41 + i); });
  });
}
/** A wall's face from a to b, laid in courses: each block its own brown or gray, those painted over pale lie together, low on the wall; ivy hangs over it
 * here and there. @param {Solids} S @param {Land} land @param {number[]} a @param {number[]} b @param {[number, number]} top at a and at b
 * @param {number} nx @param {number} ny the way it looks @param {number} salt */
function blocks(S, land, a, b, top, nx, ny, salt) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.hypot(nx, ny), C = 0.46;
  const P = (/** @type {number} */ u, /** @type {number} */ z, d = 0.02) => /** @type {P3} */ ([a[0] + ((b[0] - a[0]) * u) / l + (nx / f) * d, a[1] + ((b[1] - a[1]) * u) / l + (ny / f) * d, z]), tz = (/** @type {number} */ u) => top[0] + ((top[1] - top[0]) * u) / l;
  const z0 = Math.floor((Math.min(land(a[0], a[1]), land(b[0], b[1])) - 0.4) / C) * C, zt = Math.max(...top);
  for (let r = 0; z0 + r * C < zt; r++) for (let u = 0, k = 0; u < l - 0.05; k++) {
    const q = salt * 13 + r * 101 + k * 7, w = Math.min(l - u, 0.55 + rnd(q) * 0.95), v = Math.min(l, u + w), z = z0 + r * C, t0 = Math.min(z + C - 0.05, tz(u)), t1 = Math.min(z + C - 0.05, tz(v)), mid = u + w / 2;
    if (Math.min(t0, t1) > z + 0.08 && v - u > 0.12) {
      const worn = Math.sin(mid * 0.55 + salt) + Math.sin(mid * 0.21 + salt * 2.3) + 0.6 - (z - land(a[0] + ((b[0] - a[0]) * mid) / l, a[1] + ((b[1] - a[1]) * mid) / l)) * 0.75;
      on(S, [P(u + 0.03, z), P(v - 0.03, z), P(v - 0.03, t1), P(u + 0.03, t0)], worn > 0.45 + rnd(q + 1) * 0.5 ? PALE[Math.floor(rnd(q + 2) * 3)] : BLOCKS[Math.floor(rnd(q + 3) * BLOCKS.length)], nx, ny, true);
    }
    u = v;
  }
  for (let i = 0; i < l / 6; i++) { // ivy: thick at the edge, thinner down the wall
    if (rnd(salt * 3 + i * 11) < 0.35) continue;
    const m = rnd(salt * 3 + i * 11 + 1) * l, w = 0.9 + rnd(salt * 3 + i * 11 + 2) * 1.6, long = 0.9 + rnd(salt * 3 + i * 11 + 3) * 2;
    for (let k = 0; k < 34; k++) {
      const q = salt * 5 + i * 77 + k * 3, down = rnd(q) ** 1.6 * long, u = m + (rnd(q + 1) - 0.5) * 2 * w * (1 - (0.6 * down) / long), e = 0.17 + rnd(q + 2) * 0.16;
      if (u < e || u > l - e) continue;
      const z = tz(u) + 0.1 - down;
      on(S, [P(u - e, z - e * 0.6, 0.2), P(u + e * 0.4, z - e, 0.2), P(u + e, z + e * 0.5, 0.2), P(u - e * 0.3, z + e, 0.2)], IVY[k % 4], nx, ny);
    }
  }
}
/** an outline a little wider, about its middle @param {P2[]} p @param {number} d @returns {P2[]} */
function grown(p, d) {
  const x = p.reduce((s, q) => s + q[0], 0) / p.length, y = p.reduce((s, q) => s + q[1], 0) / p.length;
  return p.map((q) => { const l = Math.hypot(q[0] - x, q[1] - y); return [q[0] + ((q[0] - x) / l) * d, q[1] + ((q[1] - y) / l) * d]; });
}
// ---------------------------------------------------------------- roofs with walls or posts under them
/** A long roof with a ridge over walls: from a to b along one eave, deep to its right. @param {Solids} S @param {Land} land
 * @param {{ a: P2, b: P2, deep: number, eave: number, ridge: number, wall: string, roof: string, glass?: number, gap?: number }} o glass: which side has windows (1 the far one, -1 the near one) */
function gabled(S, land, { a, b, deep, eave, ridge, wall, roof, glass = 0, gap = 3.4 }) {
  const F = frame(a, b), O = 0.5, c = [F.at(O, O, 0), F.at(F.l - O, O, 0), F.at(F.l - O, deep - O, 0), F.at(O, deep - O, 0)].map((q) => /** @type {P2} */ ([q[0], q[1]])), [lo, hi] = under(land, c), z = (lo + hi) / 2;
  S.cur.foot.push(c);
  const m = deep / 2, rise = (/** @type {number} */ w) => eave + ((ridge - eave) * (m - Math.abs(w - m))) / m, P = (/** @type {number} */ u, /** @type {number} */ w, /** @type {number} */ h) => F.at(u, w, z + h);
  S.loft([O, F.l - O].map((u) => [[O, lo - z - 0.5], [deep - O, lo - z - 0.5], [deep - O, rise(O) - 0.1], [m, ridge - 0.1], [O, rise(O) - 0.1]].map(([w, h]) => P(u, w, h))), wall);
  S.loft([0, F.l].map((u) => [[0, eave - 0.18], [m, ridge - 0.2], [deep, eave - 0.18], [deep, eave], [m, ridge], [0, eave]].map(([w, h]) => P(u, w, h))), roof, { cap: shade(roof, -0.1) });
  if (!glass) return;
  const w = glass > 0 ? deep - O + 0.04 : O - 0.04, n = Math.max(1, Math.round((F.l - 3) / gap)), q = F.at(0, glass, 0), g = F.at(0, 0, 0);
  for (let i = 0; i < n; i++) { const u = 1.5 + ((F.l - 3) * i) / n; on(S, [P(u + 0.3, w, 1), P(u + (F.l - 3) / n - 0.3, w, 1), P(u + (F.l - 3) / n - 0.3, w, Math.min(2.2, eave - 0.4)), P(u + 0.3, w, Math.min(2.2, eave - 0.4))], GLASS, q[0] - g[0], q[1] - g[1]); }
}
/** The finish building by the line, its press box over the north end, the pavilion across the straight, and the pillars of the old Terre Haute
 * House hotel at the awards stand. @param {Solids} S @param {Land} land */
function lavern(S, land) {
  S.begin('stand', 'finish building');
  gabled(S, land, { a: [-204.7, -401.8], b: [-220.1, -439.9], deep: 10.3, eave: 2.8, ridge: 4.2, wall: WHITE, roof: METAL, glass: -1 });
  /** @type {P2[]} */ const T = [[-204.8, -403.5], [-196.9, -406.5], [-193.2, -396.7], [-201, -393.7]], U = /** @type {P2[]} */ ([[-203.1, -402], [-199.3, -403.4], [-196.9, -396.5], [-200.7, -395.2]]);
  const [lo, hi] = under(land, T), z = (lo + hi) / 2;
  S.cur.foot.push(T);
  S.prism(T, lo - 0.5, z + 5.5, WHITE, CONC_DK); S.prism(grown(T, 0.15), z + 5.3, z + 5.6, METAL, CONC_DK, 0); S.prism(U, z + 5.4, z + 9.6, WHITE, METAL, 0); S.prism(grown(U, 0.25), z + 9.6, z + 9.9, METAL, METAL, 0);
  for (const [p, h0, h1] of /** @type {[P2[], number, number][]} */ ([[T, 3.1, 4.6], [U, 7.2, 8.9]])) for (let i = 1; i < 4; i++) { // glass to the course, up it and down it
    const [a, b] = [p[i % 3], p[(i % 3) + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l;
    const q = (/** @type {number} */ t, /** @type {number} */ h) => /** @type {P3} */ ([a[0] + (b[0] - a[0]) * t + nx * 0.05, a[1] + (b[1] - a[1]) * t + ny * 0.05, z + h]);
    on(S, [q(0.08, h0), q(0.92, h0), q(0.92, h1), q(0.08, h1)], GLASS, nx, ny);
  }
  // the pavilion: a green roof falling to all four sides, on posts
  S.begin('shade', 'pavilion');
  const F = frame([-102.5, -328.5], [-116.7, -319.8]), W = 24.6, L = 16.7, c = [[0, 0], [L, 0], [L, W], [0, W]].map(([u, w]) => F.at(u, w, 0)), y = land(-103.2, -313.7), k = L / 2;
  S.cur.foot.push(c.map((q) => /** @type {P2} */ ([q[0], q[1]])));
  const e = c.map((q) => /** @type {P3} */ ([q[0], q[1], y + 2.95])), r0 = F.at(k, k, y + 6), r1 = F.at(k, W - k, y + 6), d = e.map((q) => /** @type {P3} */ ([q[0], q[1], y + 2.7]));
  for (const [p, col] of /** @type {[P3[], string][]} */ ([[[e[0], e[1], r0], GREEN], [[e[1], e[2], r1, r0], GREEN], [[e[2], e[3], r1], GREEN], [[e[3], e[0], r0, r1], GREEN], ...[0, 1, 2, 3].map((i) => /** @type {[P3[], string]} */ ([[d[i], d[(i + 1) % 4], e[(i + 1) % 4], e[i]], WHITE])), [[d[3], d[2], d[1], d[0]], WHITE]])) S.face(up(p, F.at(k, W / 2, y + 3.4)), col, false, false);
  for (const w of [0.8, W / 4, W / 2, (W * 3) / 4, W - 0.8]) for (const u of [0.8, L - 0.8]) { const q = F.at(u, w, 0); S.beam([q[0], q[1], land(q[0], q[1]) - 0.3], [q[0], q[1], y + 2.75], 0.3, 0.3, WHITE); }
  // the pillars, and the low wall around their court
  S.begin('stand', 'awards stand');
  const G = land(-84, -418.5);
  for (let i = 0; i < 6; i++) {
    const x = -82.5 - i * 0.7, w = -423.1 + i * 1.9, o = 0.38, g = land(x, w), oct = (/** @type {number} */ q) => Array.from({ length: 8 }, (_, j) => [x + q * Math.cos((j * Math.PI) / 4), w + q * Math.sin((j * Math.PI) / 4)]);
    S.prism(oct(0.6), g - 0.4, G + 0.9, CONC_DK, CONC_LT); S.prism(oct(o), G + 0.8, G + 6.8, CONC_LT, CONC_LT, 0); S.prism(oct(0.6), G + 6.7, G + 7.3, CONC_LT, CONC_LT, 0);
    S.cur.foot.push(/** @type {P2[]} */ (oct(0.8)));
  }
  for (const [a, b] of /** @type {[P2, P2][]} */ ([[[-92.4, -410.9], [-85.4, -412.8]], [[-91.4, -413.8], [-87.9, -426.2]], [[-87.2, -429.4], [-84.2, -424.9]]])) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = ((b[1] - a[1]) / l) * 0.2, ny = (-(b[0] - a[0]) / l) * 0.2, p = /** @type {P2[]} */ ([[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]]);
    S.cur.foot.push(p); S.prism(p, under(land, p)[0] - 0.4, G + 1.1, STONE_LT, CONC_LT);
  }
}
/** a face turned to look away from a point inside @param {P3[]} p @param {P3} o @returns {P3[]} */
function up(p, o) {
  const [a, b, c] = p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return (u[1] * w[2] - u[2] * w[1]) * (a[0] - o[0]) + (u[2] * w[0] - u[0] * w[2]) * (a[1] - o[1]) + (u[0] * w[1] - u[1] * w[0]) * (a[2] - o[2]) < 0 ? p.slice().reverse() : p;
}

// ---------------------------------------------------------------- the Rotary Amphitheater
/** its cloth, stretched from masts to the ground's edge: corners (x, y, height over the ground under its middle), and its triangles by them */
const CLOTH = /** @type {P3[]} */ ([
  [609, -526, 12.9], [616.5, -530.3, 11.7], [624, -533.8, 10], [632, -538.3, 8.8], [640, -541.3, 7.1], [647, -540.7, 7.4], [653.6, -538, 7.9], [654.8,
  -544, 7.4], [657, -550, 7.3], [665, -556, 8.7], [674, -560.5, 9.7], [681, -565.5, 11.8], [687.5, -568.6, 12.9], [682.5, -572, 12.6], [679.5, -579,
  12.9], [675, -574.8, 13.3], [671.7, -571.2, 13.6], [669.5, -579, 13.6], [668, -587, 12.9], [661, -588.2, 12.7], [654.5, -591, 12.9], [648, -590,
  12.8], [640.5, -590.8, 12.9], [634, -587.5, 12.8], [627, -586, 12.8], [621, -581.5, 12.7], [615.7, -577.5, 12.9], [611.5, -571, 12.7], [608, -566,
  12.8], [606.2, -559, 12.8], [604.6, -552.3, 12.9], [605.5, -545, 12.7], [605.3, -538.3, 12.9], [608, -532, 12.7], [610.5, -547, 13.3], [616, -541.6,
  13.6], [618.5, -545.5, 11.8], [620.8, -550, 10.2], [619.6, -556, 11.9], [618.4, -561, 13.6], [612, -557, 13.3], [616.4, -540.3, 13.6], [631, -542.6,
  10.7], [632.6, -554.2, 10.6], [640.6, -562.4, 10.6], [651.2, -564.5, 10.6], [661, -559.6, 10.6], [648.6, -547, 9.7], [633, -576, 15.1], [653.6,
  -579.6, 13.6], [671.4, -571, 13.5], [629.5, -566.5, 10.3], [643.8, -574, 10.2], [660, -570.5, 10.6], [640, -553, 7.3], [650.2, -557.1, 6.1], [625.7,
  -573.4, 13.6], [638.1, -581.7, 13.9], [650, -545.2, 10.4], [620.5, -560.6, 14.2], [620.4, -541.5, 12.9], [672.8, -569.5, 14.3], [656.7, -552.5, 6.1],
  [632, -544.3, 11.7], [650.3, -548.1, 10.2], [651, -562, 10.4], [639.5, -550.9, 6.2], [634.7, -553.2, 10.4],
]);
const PANELS = [
  37, 42, 60, 2, 41, 60, 41, 2, 1, 42, 2, 60, 2, 42, 3, 11, 13, 12, 58, 7, 6, 19, 49, 20, 49, 21, 20, 40, 29, 28, 29, 40, 30, 41, 33, 32, 33, 41, 1, 33,
  1, 0, 35, 41, 32, 41, 35, 60, 5, 58, 6, 5, 4, 47, 58, 5, 47, 21, 57, 22, 57, 21, 49, 52, 57, 49, 27, 39, 28, 39, 40, 28, 45, 49, 53, 45, 52, 49, 31,
  34, 32, 34, 35, 32, 34, 31, 30, 13, 15, 14, 50, 46, 53, 46, 45, 53, 46, 10, 9, 62, 46, 9, 8, 62, 9, 57, 23, 22, 23, 48, 24, 48, 23, 57, 48, 57, 52,
  55, 46, 62, 36, 37, 60, 35, 36, 60, 17, 50, 53, 17, 19, 18, 49, 17, 53, 19, 17, 49, 61, 13, 11, 61, 15, 13, 10, 61, 11, 61, 46, 50, 46, 61, 10, 56,
  27, 26, 56, 39, 27, 25, 56, 26, 48, 56, 24, 56, 25, 24, 55, 64, 47, 64, 55, 62, 8, 64, 62, 64, 58, 47, 58, 64, 7, 64, 8, 7, 46, 65, 45, 55, 65, 46,
  44, 48, 52, 44, 65, 55, 45, 44, 52, 65, 44, 45, 16, 61, 50, 61, 16, 15, 17, 16, 50, 51, 56, 48, 44, 51, 48, 4, 66, 47, 56, 59, 39, 51, 59, 56, 63, 42,
  37, 63, 66, 4, 63, 4, 3, 42, 63, 3, 54, 44, 55, 54, 55, 47, 66, 54, 47, 59, 38, 39, 38, 43, 37, 43, 63, 37, 43, 51, 44, 43, 59, 51, 43, 38, 59, 63,
  67, 66, 43, 67, 63, 67, 54, 66, 54, 67, 44, 67, 43, 44,
], MASTS = [16, 39, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50];
/** @param {Solids} S @param {Land} land */
function woodward(S, land) {
  S.begin('shade', 'amphitheater');
  const z = land(645, -560), n = PANELS.length / 3, T = Array.from({ length: n }, (_, i) => PANELS.slice(i * 3, i * 3 + 3)), P = (/** @type {number} */ i, /** @type {number} */ d) => /** @type {P3} */ ([CLOTH[i][0], CLOTH[i][1], CLOTH[i][2] + z - d]);
  const rim = new Map(T.flatMap((t) => t.map((a, k) => [a * 1000 + t[(k + 1) % 3], [a, t[(k + 1) % 3]]])));
  for (const [i, t] of T.entries()) { const c = i % 3 ? '#ddd6cb' : '#d3c3b8'; S.face(t.map((a) => P(a, 0)), c, false, false); S.face(t.map((a) => P(a, 0.12)).reverse(), '#b9b2a8', false, false); }
  for (const [a, b] of rim.values()) if (!rim.has(b * 1000 + a)) S.face([P(a, 0.12), P(b, 0.12), P(b, 0), P(a, 0)], WHITE, false, false);
  const edge = [...rim.values()].filter(([a, b]) => !rim.has(b * 1000 + a)).map(([a]) => a);
  for (const [i, w] of /** @type {[number, number][]} */ ([...MASTS.map((m) => [m, 0.45]), ...edge.filter((_, k) => k % 3 === 0).map((m) => [m, 0.25])])) {
    const [x, y, t] = P(i, 0.05), g = land(x, y);
    if (t - g > 1) { S.beam([x, y, g - 0.4], [x, y, t], w, w, '#8f9599'); S.cur.foot.push([[x - 0.4, y - 0.4], [x + 0.4, y - 0.4], [x + 0.4, y + 0.4], [x - 0.4, y + 0.4]]); }
  }
  S.begin('stand', 'restrooms');
  gabled(S, land, { a: [488.9, -618.4], b: [477.7, -616.9], deep: 20.4, eave: 2.9, ridge: 4.3, wall: WOOD, roof: BROWN });
}

/** What the maps have in these places, which this stands for instead: every mapped house with its middle in one of these boxes (x0, y0, x1, y1)
 * @type {Record<string, number[][] | undefined>} */
const INSTEAD = { franklin: [[835, -240, 900, -155], [560, -495, 745, -340]], woodward: [[600, -595, 690, -524]] };
/** @param {string} id @param {number[]} b a mapped house's row: its height, its corners */
export function builtInstead(id, b) {
  const B = INSTEAD[id];
  if (!B) return false;
  let x = 0, y = 0; const n = (b.length - 1) / 2;
  for (let k = 1; k + 1 < b.length; k += 2) { x += b[k] / n; y += b[k + 1] / n; }
  return B.some((q) => x > q[0] && x < q[2] && y > q[1] && y < q[3]);
}
/** the flat landmarks that stand here for real, so aren't drawn in the view behind the runner as well @type {Record<string, string>} */
export const BUILT_FLAT = { franklin: 'stadium' };
// the courses with something of their own here
/** @type {Record<string, ((S: Solids, land: Land) => void) | undefined>} */
const OWN = {
  franklin(S, land) {
    stand(S, land, [613.5, -486.6], [594, -371.6], -1, 'White Stadium, west', true); stand(S, land, [709.5, -468.6], [690, -352.6], 1, 'White Stadium, east', false);
    bearDens(S, land);
  },
  lavern, woodward,
};
/** @param {string} id @param {Solids} S @param {Land} land */
export const ownBuilds = (id, S, land) => OWN[id]?.(S, land);
