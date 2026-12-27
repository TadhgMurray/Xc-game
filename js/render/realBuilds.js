// Buildings seen from the course that are modeled on the real ones: Belmont Mansion and Ridgeland's barn (Belmont Plateau), Fisher Hall
// at Horace Mann (Van Cortlandt Park), the Stock Farm's brick barn (Stanford), the Atomium (Laeken); more in realBuilds2.js. Each one's place, outline and heights are measured in the
// course's laser scan (USGS 3DEP) and on the aerial photo; what its walls look like is from photographs:
//   Belmont Mansion  Wikimedia Commons, A563 (2017) and WTP A11 Techserv 1 and 2; its back is in none, of its low wing only the near end
//   Ridgeland's barn Historic American Buildings Survey, PA,51-PHILA,395-21 to 23, from the air; what color it is there isn't known: its roof is from the aerial
//   Fisher Hall      culturenow.org (Gruzen Samton), from the school's side: the windows toward the park are a guess
//   the brick barn   Stanford's campus map, building 14-860, from the east: its back, toward the course, is plain
//   the Atomium      atomium.be, the_atomium_in_figures (its sizes) and its pictures of it; which spheres have legs is from the aerial
// Meters of the course's own world, heights over the ground there.

/* eslint max-params: off -- faces by their corners, sizes and colors */
import { box, placer, railing } from './structureParts.js';
import { morleyPool, robbieStadium, vanCortlandtHouse } from './realBuilds2.js';

/** @typedef {[number, number]} P2 */
/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {import('./solids.js').Solids} Solids */
/** @typedef {(x: number, y: number) => number} Land */
/** @typedef {(a: number, h: number, o?: number) => P3} Wall a point on a wall: a along it, h up, o out from it */

/** a wall from one place to another in a building's own frame, looking away from (iu, iw) @param {ReturnType<typeof placer>} P
 * @param {P2} from @param {P2} to @param {P2} inn @returns {{ at: Wall, l: number, n: P2 }} */
export function wall(P, [u0, w0], [u1, w1], [iu, iw]) {
  const l = Math.hypot(u1 - u0, w1 - w0), du = (u1 - u0) / l, dw = (w1 - w0) / l, s = (iu - u0) * dw - (iw - w0) * du > 0 ? -1 : 1, nu = dw * s, nw = -du * s;
  const o = P(0, 0, 0), q = P(nu, nw, 0);
  return { l, n: [q[0] - o[0], q[1] - o[1]], at: (a, h, out = 0) => P(u0 + du * a + nu * out, w0 + dw * a + nw * out, h) };
}
/** a flat piece on a wall: a window, a shutter, a stripe @param {Solids} S @param {ReturnType<typeof wall>} W @param {number[]} b [from, to, bottom, top]
 * @param {string} col @param {number} [out] @param {boolean} [fine] */
export function on(S, W, [a0, a1, h0, h1], col, out = 0.05, fine = false) {
  const q = [W.at(a0, h0, out), W.at(a1, h0, out), W.at(a1, h1, out), W.at(a0, h1, out)];
  const x = q[1][0] - q[0][0], y = q[1][1] - q[0][1];
  S.face(y * W.n[0] - x * W.n[1] < 0 ? q.reverse() : q, col, fine);
}
/** the lowest ground along an outline @param {Land} land @param {P3[]} p */
export const lowest = (land, p) => p.reduce((lo, a, i) => {
  const b = p[(i + 1) % p.length];
  for (let k = 0; k < 6; k++) lo = Math.min(lo, land(a[0] + ((b[0] - a[0]) * k) / 6, a[1] + ((b[1] - a[1]) * k) / 6));
  return lo;
}, Infinity);
/** a frame from a toward b, its heights from z @param {P2} a @param {P2} b @param {number} z */
export function frame(a, b, z) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return placer({ x: a[0], y: a[1], tx: (b[0] - a[0]) / l, ty: (b[1] - a[1]) / l, z });
}
/** the outline it covers, for what grows and stands there @param {Solids} S @param {ReturnType<typeof placer>} P @param {P2[]} f */
export const covers = (S, P, f) => { S.cur.foot.push(f.map(([u, w]) => { const q = P(u, w, 0); return [q[0], q[1]]; })); };

// ---------------------------------------------------------------- Belmont Mansion
/** three stories of cream-painted brick with gray cornerstones and green shutters, a porch on three sides, a walk with a white railing on
 * its roof. u south along its front (the east side), w back from it @param {Solids} S @param {Land} land */
function belmontMansion(S, land) {
  const z = land(58, -560), P = frame([56.5, -551], [51.6, -570.4], z);
  const CREAM = '#e6cda2', QUOIN = '#aab0b3', TRIM = '#eceae2', SHUT = '#2d5a3e', PANE = '#56656f', PORCH = '#a3a49f', ROOF = '#776e65', STONE = '#8b7d70', IRON = '#8f979b';
  const [N, Z, E, B] = [3.6, 16.2, 3.4, 12]; // (the house itself, inside its porch)
  S.begin('building', 'Belmont Mansion');
  covers(S, P, [[0, 0], [20, 0], [20, 12], [12, 12], [12, 17.5], [7.2, 17.5], [7.2, 12], [0, 12]]);
  const lo = lowest(land, [P(0, 0, 0), P(20, 0, 0), P(20, 17.5, 0), P(0, 17.5, 0)]) - z - 0.5;
  box(S, P, [N, Z, E, B, lo, 9.6], CREAM); box(S, P, [7.2, 12, B - 0.1, 17.5, lo, 8.9], CREAM); box(S, P, [6.8, 12.4, B - 0.1, 17.9, 8.9, 9.3], TRIM);
  // its front stands out a little in the middle, under a low gable
  const [f0, f1] = [6.1, 13.7], mid = (f0 + f1) / 2;
  box(S, P, [f0, f1, E - 0.5, E + 0.1, lo, 9.6], CREAM);
  const G = [[f0 - 0.5, 9.95], [f1 + 0.5, 9.95], [mid, 11.7]].map(([u, h]) => [P(u, E - 0.95, h), P(u, E + 4, h)]);
  S.loft([G.map((g) => g[0]), G.map((g) => g[1])], (k) => [TRIM, ROOF, ROOF][k], { cap: TRIM });
  const D = wall(P, [f0, E - 0.95], [f1, E - 0.95], [mid, 8]);
  const q = [D.at(0.6, 10.15, 0.04), D.at(f1 - f0 - 0.6, 10.15, 0.04), D.at((f1 - f0) / 2, 11.35, 0.04)], x = q[1][0] - q[0][0], y = q[1][1] - q[0][1];
  S.face(y * D.n[0] - x * D.n[1] < 0 ? q.reverse() : q, CREAM);
  // the cornice, the hipped roof, the walk on it
  box(S, P, [N - 0.6, Z + 0.6, E - 0.6, B + 0.6, 9.6, 10], TRIM); box(S, P, [f0 - 0.5, f1 + 0.5, E - 1, E, 9.6, 9.95], TRIM);
  const R = [[N - 0.6, E - 0.6, 10], [Z + 0.6, E - 0.6, 10], [Z + 0.6, B + 0.6, 10], [N - 0.6, B + 0.6, 10]], T = [[7.6, 5.7, 11.6], [12.2, 5.7, 11.6], [12.2, 9.9, 11.6], [7.6, 9.9, 11.6]];
  S.loft([R, T].map((r) => r.map(([u, w, h]) => P(u, w, h))), ROOF, { cap: TRIM });
  box(S, P, [7.5, 12.3, 5.6, 10, 11.4, 12.3], TRIM);
  railing(S, [P(7.6, 5.7, 12.3), P(12.2, 5.7, 12.3), P(12.2, 9.9, 12.3), P(7.6, 9.9, 12.3), P(7.6, 5.7, 12.3)], TRIM, { h: 1.1, gap: 0.35, bars: [1, 0.12], t: 0.07 });
  S.beam(P(9.9, 7.8, 12.2), P(9.9, 7.8, 17.5), 0.12, 0.12, TRIM);
  for (const u of [N + 1.4, Z - 1.4]) { box(S, P, [u - 0.45, u + 0.45, 8.6, 10, 9.9, 13.4], CREAM); box(S, P, [u - 0.55, u + 0.55, 8.5, 10.1, 13.4, 13.65], TRIM); }
  // windows with their shutters: three over three in front, at each end one above another
  const win = (/** @type {ReturnType<typeof wall>} */ W, /** @type {number} */ a, /** @type {number} */ h0, /** @type {number} */ h1, half = 0.55, head = false, shut = SHUT) => {
    on(S, W, [a - half - 0.12, a + half + 0.12, h0 - 0.15, h1 + 0.1], TRIM, 0.04); on(S, W, [a - half, a + half, h0, h1], PANE, 0.08);
    on(S, W, [a - 0.04, a + 0.04, h0, h1], TRIM, 0.1, true); on(S, W, [a - half, a + half, (h0 + h1) / 2 - 0.05, (h0 + h1) / 2 + 0.05], TRIM, 0.1, true);
    for (const s of [-1, 1]) { const c = a + s * (half + 0.42); on(S, W, [c - 0.28, c + 0.28, h0 - 0.05, h1 + 0.05], shut, 0.1); }
    if (head) on(S, W, [a - half - 0.35, a + half + 0.35, h1 + 0.15, h1 + 0.5], STONE, 0.05);
  };
  const F = wall(P, [f0, E - 0.5], [f1, E - 0.5], [mid, 8]);
  for (const a of [1.5, 3.8, 6.1]) { win(F, a, 7.1, 8.6, 0.48); win(F, a, 4.6, 6.4, 0.55, true); win(F, a, a === 3.8 ? 0.2 : 0.8, 2.8, 0.5, false, TRIM); }
  for (const u of [N, Z]) {
    const W = wall(P, [u, E], [u, B], [mid, 8]);
    win(W, 2, 7.1, 8.6, 0.42); win(W, 2, 4.6, 6.3, 0.35); win(W, 2, 0.8, 2.8, 0.45, false, TRIM);
    on(S, W, [5.95, 6.85, 7.05, 8.65], SHUT, 0.08); // (its shutters closed)
    // cornerstones, big and small by turns, on this wall and the front's
    const C = wall(P, [u, E], [u === N ? f0 : f1, E], [mid, 8]);
    for (let i = 0; i < 16; i++) { const h = 0.2 + i * 0.58, w = i % 2 ? 0.75 : 0.5; on(S, W, [0, w, h, h + 0.5], QUOIN, 0.06); on(S, C, [0, w, h, h + 0.5], QUOIN, 0.06); }
  }
  // the porch: a low tin roof falling away from the house on posts, on three sides
  const eave = 3.15, top = 4.1, out = [[0, 12], [0, 0], [20, 0], [20, 12]], inn = [[N, 12], [N, E], [Z, E], [Z, 12]];
  for (let i = 0; i < 3; i++) {
    const [a, b] = [out[i], out[i + 1]], [c, d] = [inn[i + 1], inn[i]];
    const up = [P(a[0], a[1], eave + 0.18), P(b[0], b[1], eave + 0.18), P(c[0], c[1], top), P(d[0], d[1], top)], dn = [P(a[0], a[1], eave), P(b[0], b[1], eave), P(c[0], c[1], top - 0.2), P(d[0], d[1], top - 0.2)];
    S.loft([dn, up], TRIM, { cap: PORCH });
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 2.5);
    for (let k = i ? 0 : 0; k <= n; k++) {
      const t = 0.02 + (0.96 * k) / n, p = P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0);
      const g = Math.min(-0.1, land(p[0], p[1]) - z - 0.3);
      S.beam([p[0], p[1], z + g], [p[0], p[1], z + eave + 0.05], 0.2, 0.2, IRON);
    }
  }
}

/** the mansion's low wing to the west: the same cream walls and white trim, brown shingled roofs hipped at the ends @param {Solids} S @param {Land} land */
function receptionHall(S, land) {
  const z = land(17, -568), CREAM = '#e6cda2', TRIM = '#eceae2', ROOF = '#8a6c58', PANE = '#56656f';
  S.begin('building', "Belmont Mansion's wing");
  // [the middle, half its length and depth, its eaves, its ridge], long ways east and west
  const t = [0.963, -0.269], V = /** @type {[number, number, number, number, number, number][]} */ ([[-4.2, -565.2, 9.4, 12.2, 3.6, 6.8], [16, -572.4, 12.5, 4, 3.6, 5.6], [31.5, -570.8, 6.3, 6.6, 3.8, 6.4]]);
  for (const [x, y, a, b, eave, peak] of V) {
    const P = placer({ x, y, tx: t[0], ty: t[1], z }), f = [[-a, -b], [a, -b], [a, b], [-a, b]], lo = lowest(land, f.map(([u, w]) => P(u, w, 0))) - z - 0.4;
    covers(S, P, /** @type {P2[]} */ (f));
    box(S, P, [-a, a, -b, b, lo, eave], CREAM); box(S, P, [-a - 0.4, a + 0.4, -b - 0.4, b + 0.4, eave, eave + 0.2], TRIM);
    // (its ridge the longer way)
    const e = Math.min(a, b) * 0.8, [ra, rb] = a > b ? [a - e, 0.15] : [0.15, b - e], g = 0.4;
    S.loft([[[-a - g, -b - g], [a + g, -b - g], [a + g, b + g], [-a - g, b + g]].map(([u, w]) => P(u, w, eave + 0.2)), [[-ra, -rb], [ra, -rb], [ra, rb], [-ra, rb]].map(([u, w]) => P(u, w, peak))], ROOF);
    for (const [p, q] of /** @type {[P2, P2][]} */ ([[[-a, -b], [a, -b]], [[-a, b], [a, b]], [[a, -b], [a, b]], [[-a, -b], [-a, b]]])) {
      const W = wall(P, p, q, [0, 0]), n = Math.max(1, Math.round(W.l / 3.4));
      for (let i = 0; i < n; i++) pane(S, W, (W.l * (i + 0.5)) / n, 0.9, 2.6, PANE, TRIM);
    }
  }
  const P = placer({ x: 31.5, y: -570.8, tx: t[0], ty: t[1], z });
  box(S, P, [-0.5, 0.5, 2, 3, 4, 8], CREAM); box(S, P, [-0.6, 0.6, 1.9, 3.1, 8, 8.25], TRIM);
}

// ---------------------------------------------------------------- Ridgeland's barn
/** a white bank barn: a wide gable to the east with two rows of windows, a porch along its foot, a pergola on around the north side.
 * u south along its east side, w back from it @param {Solids} S @param {Land} land */
function ridgelandBarn(S, land) {
  const z = land(331, -353), P = frame([349.8, -338.2], [339.1, -357.6], z);
  const PAINT = '#ddd8cb', ROOF = '#96584a', TRIM = '#efece3', PANE = '#4d5a62', DECK = '#c9c5b9', DOOR = '#6b5a49';
  S.begin('building', "Ridgeland's barn");
  covers(S, P, [[0, 0], [22.2, 0], [22.2, 14], [0, 14]]);
  const lo = lowest(land, [P(0, 0, 0), P(22.2, 0, 0), P(22.2, 14, 0), P(0, 14, 0)]) - z - 0.5, foot = land(...xy(P(11, 1, 0))) - z;
  const [u0, u1, w0, w1, ridge, eave, peak] = [3.2, 21.6, 4.6, 14, 11, 3.9, 8.3];
  const prof = (/** @type {number} */ w) => [P(u0, w, lo), P(u1, w, lo), P(u1, w, eave), P(ridge, w, peak), P(u0, w, eave)];
  S.loft([prof(w0), prof(w1)], (k) => [PAINT, PAINT, ROOF, ROOF, PAINT][k], { cap: PAINT });
  // its roof stands over its walls
  for (const [u, h] of [[u0 - 0.5, eave - 0.24], [u1 + 0.5, eave - 0.21]]) S.loft([[w0 - 0.5], [w1 + 0.5]].map(([w]) => [P(u, w, h), P(ridge, w, peak + 0.05), P(ridge, w, peak + 0.25), P(u, w, h + 0.2)]), ROOF, { cap: TRIM });
  box(S, P, [ridge - 0.5, ridge + 0.5, 8, 9, peak - 0.3, peak + 1.4], '#a08478');
  const E = wall(P, [u0, w0], [u1, w0], [ridge, 10]), l = u1 - u0;
  for (let i = 0; i < 6; i++) { const a = (l * (i + 0.5)) / 6; pane(S, E, a, 0.9, 2.5, PANE, TRIM); }
  for (const a of [ridge - u0 - 2.4, ridge - u0 + 2.4]) pane(S, E, a, 4.1, 5.5, PANE, TRIM);
  for (let i = 0; i < 5; i++) { const a = (l * (i + 0.5)) / 5; on(S, E, [a - 0.7, a + 0.7, foot + 0.1, foot + 2.2], i === 2 ? DOOR : PANE); }
  const W = wall(P, [u0, w1], [u1, w1], [ridge, 10]);
  on(S, W, [l / 2 - 3, l / 2 - 0.2, 0, 2.6], DOOR); for (const a of [2.6, l - 3, l - 6]) pane(S, W, a, 1, 2.3, PANE, TRIM);
  // the porch, and the pergola
  S.loft([w0 + 0.1, 1.2].map((w, i) => { const h = i ? foot + 2.6 : foot + 3.1; return [P(u0, w, h), P(u1, w, h), P(u1, w, h + 0.2), P(u0, w, h + 0.2)]; }), DECK, { cap: TRIM });
  for (let i = 0; i <= 6; i++) { const u = u0 + 0.2 + ((l - 0.4) * i) / 6, g = land(...xy(P(u, 1.35, 0))) - z - 0.3; S.beam(P(u, 1.35, g), P(u, 1.35, foot + 2.65), 0.18, 0.18, TRIM); }
  for (let i = 0; i <= 4; i++) { const w = 1.4 + i * 3.1, g = land(...xy(P(0.5, w, 0))) - z - 0.3; S.beam(P(0.5, w, g), P(0.5, w, foot + 2.7), 0.18, 0.18, TRIM); S.beam(P(0.1, w, foot + 2.75), P(u0, w, foot + 2.75), 0.12, 0.16, TRIM, true); }
  S.beam(P(0.5, 1, foot + 2.62), P(0.5, 14, foot + 2.62), 0.12, 0.16, TRIM);
}
/** @param {P3} p @returns {P2} */
const xy = (p) => [p[0], p[1]];
/** a window in its white frame, a on along its wall @param {Solids} S @param {ReturnType<typeof wall>} W @param {number} a @param {number} h0 @param {number} h1
 * @param {string} glass @param {string} trim */
export function pane(S, W, a, h0, h1, glass, trim) {
  on(S, W, [a - 0.6, a + 0.6, h0 - 0.12, h1 + 0.12], trim, 0.04); on(S, W, [a - 0.48, a + 0.48, h0, h1], glass, 0.07);
  on(S, W, [a - 0.04, a + 0.04, h0, h1], trim, 0.09, true); on(S, W, [a - 0.48, a + 0.48, (h0 + h1) / 2 - 0.04, (h0 + h1) / 2 + 0.04], trim, 0.09, true);
}

// ---------------------------------------------------------------- Fisher Hall
/** red brick banded with pale stone, built as a fan on the edge of the hill: rings stepping up toward a clock tower at its south corner
 * @param {Solids} S @param {Land} land */
function fisherHall(S, land) {
  const BRICK = '#ad5f49', STONE = '#ddd3c0', PANE = '#55656f', ROOF = '#e4e3de', PAVE = '#b9ab9b', GLASS = '#7f959c', FRAME = '#e8e4d8';
  const [cx, cy] = [453.7, -1503], z = land(440, -1490) - 8, rad = Math.PI / 180; // (heights from 8 m under the school's field, which its terrace is level with)
  const at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => /** @type {P3} */ ([cx + r * Math.cos(d * rad), cy + r * Math.sin(d * rad), z + h]);
  S.begin('building', 'Fisher Hall');
  const A = (/** @type {number} */ d0, /** @type {number} */ d1, n = 12) => Array.from({ length: n + 1 }, (_, i) => d0 + ((d1 - d0) * i) / n);
  S.cur.foot.push([[cx, cy], ...A(-4, 62).map((d) => xy(at(47.4, d, 0)))], [[454.2, -1502.9], [467.2, -1509.2], [459.6, -1520.9], [447.8, -1514.6]], [[467, -1503.5], [499, -1503.5], [499, -1508.8], [467, -1512.5]]);
  const lo = lowest(land, A(-4, 62).map((d) => at(47.4, d, 0))) - z - 0.6;
  /** a piece of a ring @param {number} r0 @param {number} r1 @param {number} d0 @param {number} d1 @param {number} h0 @param {number} h1 @param {string} top */
  const ring = (r0, r1, d0, d1, h0, h1, top, col = BRICK) => S.loft(A(d0, d1, Math.max(2, Math.round((d1 - d0) / 5.5))).map((d) => [at(r0, d, h0), at(r1, d, h0), at(r1, d, h1), at(r0, d, h1)]), (k) => [col, col, top, col][k], { cap: col });
  /** a band, or a row of windows, around a ring's outside @param {number} r @param {number} d0 @param {number} d1 @param {number} h0 @param {number} h1 @param {string} col @param {number} o */
  const band = (r, d0, d1, h0, h1, col, o) => { const L = A(d0, d1, Math.max(1, Math.round((d1 - d0) / 5.5))); for (let i = 0; i + 1 < L.length; i++) S.face([at(r + o, L[i], h0), at(r + o, L[i + 1], h0), at(r + o, L[i + 1], h1), at(r + o, L[i], h1)], col); };
  const row = (/** @type {number} */ r, /** @type {number} */ d0, /** @type {number} */ d1, /** @type {number} */ h0, /** @type {number} */ h1, /** @type {number} */ step, half = 0.3) => {
    for (let d = d0 + step / 2; d < d1; d += step) { band(r, d - step * half - 0.25, d + step * half + 0.25, h0 - 0.2, h1 + 0.25, STONE, 0.05); band(r, d - step * half, d + step * half, h0, h1, PANE, 0.1); }
  };
  ring(34, 47.4, -4, 62, lo, 7, PAVE); band(47.4, -4, 62, 6.4, 7, STONE, 0.12); ring(47, 47.4, -4, 13, 7, 8, STONE); ring(47, 47.4, 31, 62, 7, 8, STONE);
  for (let h = 3.2; h > lo + 1.5; h -= 4.2) { row(47.4, -3, 61, h, h + 2, 4); band(47.4, -4, 62, h - 1, h - 0.7, STONE, 0.06); }
  // the dining hall on the terrace, glass to the park
  ring(35, 48, 13, 31, 6.9, 11, ROOF, BRICK); band(48, 13, 31, 10.4, 11, STONE, 0.12); band(48, 13.8, 30.2, 7.6, 10.1, GLASS, 0.06);
  for (let d = 13.8; d < 30.4; d += 2.05) band(48, d - 0.16, d + 0.16, 7.6, 10.1, FRAME, 0.12);
  // the two rings behind it, and what they stand around
  ring(27, 35, 0, 61, 6.9, 17, ROOF); band(35, 0, 61, 16.3, 17, STONE, 0.12); row(35, 32, 60, 8, 10.4, 5); row(35, 1, 61, 12.4, 14.8, 5);
  ring(14.3, 28, 0, 61, 6.9, 22, ROOF); band(28, 0, 61, 21.3, 22, STONE, 0.12); row(28, 1, 61, 18.2, 20.2, 6);
  S.prism([[cx, cy], ...A(0, 61, 6).map((d) => at(14.8, d, 0))].map(([x, y]) => [x, y]), z - 0.5, z + 16, BRICK, ROOF);
  // the flat end of the fan, toward the school, and the hall with the arches beside it
  const flat = (/** @type {number} */ d, /** @type {P2} */ inn) => (/** @type {number} */ r0, /** @type {number} */ r1) => {
    const a = at(r0, d, 0), b = at(r1, d, 0), Q = placer({ x: 0, y: 0, tx: 1, ty: 0, z });
    return wall(Q, [a[0], -a[1]], [b[0], -b[1]], [inn[0], -inn[1]]);
  };
  const west = flat(61, [480, -1490]), south = flat(0, [480, -1490]);
  for (const [r0, r1, hs] of /** @type {[number, number, number[]][]} */ ([[15, 27.5, [9, 13, 17.4]], [28.5, 34.5, [9, 13]]])) for (const h of hs) for (const W of [west(r0, r1), south(r0, r1)]) {
    const n = Math.round((r1 - r0) / 3.2);
    for (let i = 0; i < n; i++) { const a = ((r1 - r0) * (i + 0.5)) / n; on(S, W, [a - 1, a + 1, h - 0.2, h + 2.2], STONE); on(S, W, [a - 0.8, a + 0.8, h, h + 2], PANE, 0.1); }
  }
  const H = [[454.2, -1502.9], [467.2, -1509.2], [459.6, -1520.9], [447.8, -1514.6]], hl = lowest(land, /** @type {P3[]} */ (H.map(([x, y]) => [x, y, 0]))) - 0.5;
  S.prism(H, hl, z + 17.6, BRICK, ROOF);
  const Q = placer({ x: 0, y: 0, tx: 1, ty: 0, z }), hall = wall(Q, [447.8, 1514.6], [454.2, 1502.9], [460, 1512]);
  on(S, hall, [0, hall.l, 17, 17.6], STONE, 0.1);
  for (let i = 0; i < 3; i++) { const a = 2.4 + i * 4.2; on(S, hall, [a - 1.7, a + 1.7, 8, 14.6], STONE); on(S, hall, [a - 1.35, a + 1.35, 8, 13.4], PANE, 0.1); on(S, hall, [a - 0.95, a + 0.95, 13.4, 14.2], PANE, 0.1); }
  // the glass-roofed gallery along the south side
  const g0 = lowest(land, [at(18, -10, 0), at(43, -7, 0)]) - 0.5;
  S.prism([[471, -1508.6], [497, -1508.6], [497, -1503], [471, -1503]], g0, z + 8, BRICK, GLASS);
  const gal = wall(Q, [471, 1508.6], [497, 1508.6], [480, 1500]);
  on(S, gal, [0, gal.l, 7.3, 8], STONE, 0.1); for (let a = 2.6; a < gal.l; a += 4.2) { on(S, gal, [a - 1.2, a + 1.2, 2.8, 5.6], STONE); on(S, gal, [a - 0.95, a + 0.95, 3, 5.4], PANE, 0.1); }
  for (let x = 473.5; x < 497; x += 3.1) S.beam([x, -1508.5, z + 8.05], [x, -1503.1, z + 8.05], 0.16, 0.1, FRAME, true, 3.1);
  // the clock tower
  const t = 28 * rad, T = placer({ x: 469.8, y: -1508.6, tx: Math.cos(t), ty: Math.sin(t), z }), tl = lowest(land, [T(-2.2, -2.2, 0), T(2.2, 2.2, 0), T(2.2, -2.2, 0), T(-2.2, 2.2, 0)]) - z - 0.5;
  box(S, T, [-2.1, 2.1, -2.1, 2.1, tl, 29.6], BRICK); box(S, T, [-2.35, 2.35, -2.35, 2.35, 29.6, 30.1], STONE); box(S, T, [-2.25, 2.25, -2.25, 2.25, 23.4, 23.8], STONE);
  for (const [a, b] of /** @type {[P2, P2][]} */ ([[[-2.1, -2.1], [2.1, -2.1]], [[2.1, -2.1], [2.1, 2.1]], [[2.1, 2.1], [-2.1, 2.1]], [[-2.1, 2.1], [-2.1, -2.1]]])) {
    const W = wall(T, a, b, [0, 0]);
    const disc = (/** @type {number} */ r, /** @type {string} */ c, /** @type {number} */ o) => { const p = Array.from({ length: 12 }, (_, i) => W.at(2.1 + r * Math.cos(i * 30 * rad), 26.7 + r * Math.sin(i * 30 * rad), o)), u = p[3], v = p[0], x = v[0] - u[0], y = v[1] - u[1]; S.face(y * W.n[0] - x * W.n[1] < 0 ? p.reverse() : p, c); };
    disc(1.45, '#4a4a48', 0.05); disc(1.25, '#f1eee4', 0.09);
    on(S, W, [2.04, 2.16, 26.7, 27.7], '#2a2a2a', 0.13, true); on(S, W, [2.1, 2.85, 26.64, 26.78], '#2a2a2a', 0.13, true);
  }
}

// ---------------------------------------------------------------- the Stock Farm's brick barn
/** a long brick stable: a tall parapet to the yard on the east, with a shingled lean-to along it, its roof falling to a low
 * back wall. u south along the yard side, w back from it @param {Solids} S @param {Land} land */
function brickBarn(S, land) {
  const z = land(431, -347), P = frame([434.7, -347.9], [421.6, -397.6], z);
  const BRICK = '#ad5f49', BRICK_DK = '#8a4838', ROOF = '#77736b', SHINGLE = '#a9805f', RED = '#93372c', PANE = '#46525a', CAP = '#5b5f62', PALE = '#c9b7a6';
  const L = 51.4, D = 8.2, top = 7, back = 4.1;
  S.begin('building', 'the brick barn');
  covers(S, P, [[0, -2.6], [L, -2.6], [L, D], [0, D]]);
  const lo = lowest(land, [P(0, -2.6, 0), P(L, -2.6, 0), P(L, D, 0), P(0, D, 0)]) - z - 0.4;
  S.loft([0, L].map((u) => [P(u, 0.4, lo), P(u, 0.4, 6.3), P(u, D, back), P(u, D, lo)]), (k) => [BRICK, ROOF, BRICK, BRICK][k], { cap: BRICK });
  box(S, P, [0, L, 0, 0.45, lo, top], BRICK, { top: CAP });
  for (const u of [0, L]) box(S, P, [u - 0.35, u + 0.35, -0.25, 0.6, lo, top + 0.45], BRICK, { top: CAP });
  const F = wall(P, [0, 0], [L, 0], [20, 5]), B = wall(P, [0, D], [L, D], [20, 5]);
  on(S, F, [0.4, L - 0.4, top - 0.75, top - 0.5], BRICK_DK, 0.06); on(S, F, [0.4, L - 0.4, top - 0.12, top], CAP, 0.06);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (L * (i + 0.5)) / n;
    on(S, F, [a - 0.85, a + 0.85, 3.75, 5.25], BRICK_DK, 0.04); on(S, F, [a - 0.65, a + 0.65, 3.85, 4.85], PANE, 0.08); on(S, F, [a - 0.05, a + 0.05, 3.85, 4.85], RED, 0.1, true);
    const w = i % 3 ? 1.5 : 1; // (doors and glass, framed in red)
    on(S, F, [a - w, a + w, 0, 2.6], RED, 0.04); on(S, F, [a - w + 0.18, a - 0.09, 0.2, 2.4], PANE, 0.08); on(S, F, [a + 0.09, a + w - 0.18, 0.2, 2.4], PANE, 0.08);
  }
  on(S, F, [0.4, L - 0.4, 0, 0.35], PALE, 0.03);
  // the lean-to's roof, on brackets
  S.loft([[-0.05, 3.55], [-2.5, 2.75]].map(([w, h]) => [P(0.4, w, h - 0.16), P(L - 0.4, w, h - 0.16), P(L - 0.4, w, h), P(0.4, w, h)]), SHINGLE, { cap: CAP });
  for (let i = 0; i <= n; i++) { const u = 0.6 + ((L - 1.2) * i) / n; S.beam(P(u, -0.05, 1.7), P(u, -2.2, 2.7), 0.12, 0.12, CAP, true); }
  // its back: plain brick, a row of small openings up under the eave
  on(S, B, [0, L, back - 0.25, back], CAP, 0.12);
  for (let i = 0; i < n; i++) { const a = (L * (i + 0.5)) / n; on(S, B, [a - 0.55, a + 0.55, 2.2, 3.1], BRICK_DK, 0.04); on(S, B, [a - 0.4, a + 0.4, 2.3, 2.95], PANE, 0.07); }
}

// ---------------------------------------------------------------- the Atomium
/** a crystal of iron, 165 billion times life size: nine steel spheres 18 m across, at the corners and the middle of a cube 47 m
 * along each edge that stands on one corner, joined by tubes of 3.3 m along its edges and to its middle; 102 m in all. Three of its spheres
 * have legs, stairs in them. It is polished: each sphere shows the sky above and the ground below @param {Solids} S @param {Land} land */
function atomium(S, land) {
  const [cx, cy] = [-385.2, 38], z = land(cx, cy), a = 47, R = 9, r = a * Math.sqrt(2 / 3), up = a / Math.sqrt(3), z0 = 11.6, rad = Math.PI / 180;
  const SKY = ['#dfe8ee', '#c3d2de', '#9db4c8', '#7f99b0'], EARTH = ['#566066', '#857b69', '#a3957c', '#8a7f6c'], TUBE = '#c9ccca', LEG = '#dcdcd6', PANE = '#3d4b59';
  const at = (/** @type {number} */ q, /** @type {number} */ d, /** @type {number} */ h) => /** @type {P3} */ ([cx + q * Math.cos(d * rad), cy + q * Math.sin(d * rad), z + h]);
  const low = [59, 179, 299].map((d) => at(r, d, z0 + up)), high = [-1, 119, 239].map((d) => at(r, d, z0 + 2 * up)), foot = at(0, 0, z0), mid = at(0, 0, z0 + 1.5 * up), top = at(0, 0, z0 + 3 * up);
  S.begin('building', 'the Atomium');
  const ground = (/** @type {number} */ d, /** @type {number} */ q) => { const p = at(q, d, 0); return /** @type {P3} */ ([p[0], p[1], land(p[0], p[1]) - 0.4]); };
  // the pavilion under it
  const base = Array.from({ length: 16 }, (_, i) => xy(at(13, i * 22.5, 0)));
  S.cur.foot.push(base);
  S.prism(base, lowest(land, base.map(([x, y]) => [x, y, 0])) - 0.5, z + 3.6, PANE, TUBE);
  // the tubes, between the spheres' skins
  const tube = (/** @type {P3} */ p, /** @type {P3} */ q, /** @type {number} */ w, /** @type {number} */ e) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), u = p.map((v, i) => (q[i] - v) / l), k = Math.hypot(u[0], u[1]);
    const s = k < 0.01 ? [1, 0, 0] : [-u[1] / k, u[0] / k, 0], t = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]];
    S.loft([e, l - e].map((m) => Array.from({ length: 8 }, (_, i) => { const c = w * Math.cos(i * 45 * rad), n = w * Math.sin(i * 45 * rad); return /** @type {P3} */ (p.map((v, j) => v + u[j] * m + s[j] * c + t[j] * n)); })), TUBE);
  };
  for (const p of low) { tube(foot, p, 1.65, R - 0.4); tube(mid, p, 1.65, R - 0.4); }
  for (const p of high) { tube(top, p, 1.65, R - 0.4); tube(mid, p, 1.65, R - 0.4); for (const q of low) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < a) tube(q, p, 1.65, R - 0.4); }
  tube(foot, mid, 1.65, R - 0.4); tube(mid, top, 1.65, R - 0.4);
  // the spheres: bright toward the sky, dark where they show the edge of the trees, the paving under that
  const N = 16, B = 8;
  for (const c of [...low, ...high, foot, mid, top]) {
    const pt = (/** @type {number} */ i, /** @type {number} */ b) => { const e = (90 - (b * 180) / B) * rad, d = ((i * 360) / N) * rad; return /** @type {P3} */ ([c[0] + R * Math.cos(e) * Math.cos(d), c[1] + R * Math.cos(e) * Math.sin(d), c[2] + R * Math.sin(e)]); };
    for (let b = 0; b < B; b++) for (let i = 0; i < N; i++) {
      const q = b === 0 ? [pt(0, 0), pt(i, 1), pt(i + 1, 1)] : b === B - 1 ? [pt(i, b), pt(0, B), pt(i + 1, b)] : [pt(i, b), pt(i, b + 1), pt(i + 1, b + 1), pt(i + 1, b)];
      S.face(q, b < 4 ? (c === top && b === 2 && i % 2 ? PANE : SKY[b]) : EARTH[b - 4], false, false);
    }
  }
  // two legs under each of the three low ones, stairs between them
  for (const [i, d] of [59, 179, 299].entries()) {
    const g = ground(d, 50), s = [-Math.sin(d * rad), Math.cos(d * rad)], b = low[i], n = [Math.cos(d * rad), Math.sin(d * rad)];
    const side = (/** @type {number} */ k, /** @type {number} */ t) => /** @type {P3} */ ([g[0] + (b[0] + n[0] * 3 - g[0]) * t + s[0] * k * (5 - 2.6 * t), g[1] + (b[1] + n[1] * 3 - g[1]) * t + s[1] * k * (5 - 2.6 * t), g[2] + (b[2] - R + 1.2 - g[2]) * t]);
    for (const k of [-1, 1]) S.beam(side(k, 0), side(k, 1), 1.5, 1.2, LEG);
    for (let t = 1; t < 7; t++) S.beam(side(-1, t / 7), side(1, t / 7), 0.6, 0.5, LEG);
  }
}

/** each course's: what draws it, and the middle of each outline on the map it stands in place of (its place, whatever its number in the list)
 * @type {Partial<Record<string, { build: ((S: Solids, land: Land) => void)[], from: P2[] }>>} */
const REAL = {
  mandria: { build: [], from: [[441.5, -32]] }, // (the castle: castle.js)
  belmont: { build: [belmontMansion, receptionHall, ridgelandBarn], from: [[43, -558], [17, -568], [337, -348]] },
  vcp: { build: [fisherHall, vanCortlandtHouse], from: [[483, -1496], [694, -1781]] },
  balboa: { build: [morleyPool], from: [[394, -187]] },
  griak: { build: [robbieStadium], from: [[642, -526]] },
  laeken: { build: [atomium], from: [[-385, 38]] },
  stanfordgc: { build: [brickBarn], from: [[424, -372]] },
};
/** (one that a race's own wide start or finish runs over is left out there) @param {string} id @param {Solids} S @param {Land} land
 * @param {(x: number, y: number, m: number) => boolean} clear whether a place is m clear of the course (ChaseView.clearOf) */
export function realBuilds(id, S, land, clear) {
  for (const f of REAL[id]?.build ?? []) {
    const n = S.list.length;
    f(S, land);
    if (S.list.slice(n).some((s) => s.faces.some((q) => q.p.some(([x, y]) => !clear(x, y, 0))))) S.list.length = n;
  }
}
/** whether one of these stands in place of a mapped building @param {string} id @param {number[]} b [height, x0, y0, ...] */
export function realInstead(id, b) {
  const R = REAL[id];
  if (!R) return false;
  const n = (b.length - 1) >> 1;
  let x = 0, y = 0;
  for (let k = 0; k < n; k++) { x += b[1 + 2 * k] / n; y += b[2 + 2 * k] / n; }
  return R.from.some((p) => Math.hypot(p[0] - x, p[1] - y) < 4);
}
/** whether one of these stands at a place, give or take 40 m @param {string} id @param {number} x @param {number} y */
export const realNear = (id, x, y) => !!REAL[id]?.from.some((p) => Math.hypot(p[0] - x, p[1] - y) < 40);
