// Mt. SAC's three big buildings by the course, each as it is: the Gateway parking structure (2021: four levels, a ramp along its
// front, a brick stair tower at two corners, the covered bridges from them), the gymnasium and its pools with their grandstand
// (2023), and the Champions parking structure (2020: one level under a deck that is flush with the ground on its far sides,
// cars and nine tennis courts on top). Footprints from the aerial photograph of 2026, heights from USGS's laser scan of 2023, walls
// from the builder's photographs. All positions here are meters east and south of lat 34.04690, lon -117.84130.

import { box, placer, railing, CONC, CONC_LT, STEEL } from './structureParts.js';

/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {import('./solids.js').Solids} Solids */
/** @typedef {(x: number, y: number) => number} Land */
/** @typedef {[number, number]} P2 */

/** a place in the world: the scan laid on the game's land (0.35 m off it on average over 25,000 places) @param {number} e @param {number} s @returns {P2} */
export const campus = (e, s) => [1.0209 * e - 0.00829 * s - 17.771, -0.00829 * e - 1.0209 * s + 27.519];

const WHITE = '#fbf9f2', WHITE_DK = '#e4e1d8', DARK = '#4a4b4f', DARK_LO = '#3a3b3f', BRICK = '#9a6a4e', BRICK_DK = '#7d543d', GRAY = '#75787c', GRAY_DK = '#5c5f63', ROOF = '#efede7', DECK = '#b4b0a6',
  GLASS = '#a3cdc8', GLASS_DK = '#5d7a80', RED = '#8c1f33', POOL = '#3fa9bd', COURT = '#7a3a45', COURT_OUT = '#b9b4a8';
const PAINT = ['#e9e9e6', '#2c2e33', '#8b9096', '#c9ccce', '#7c2226', '#2f4b78', '#4e5257'];

/** a frame along the line from one place to another, up from z: u along it, w to its right @param {P2} a @param {P2} b @param {number} z */
function frame(a, b, z) {
  const [x, y] = campus(...a), [x1, y1] = campus(...b), l = Math.hypot(x1 - x, y1 - y);
  return { P: placer({ x, y, tx: (x1 - x) / l, ty: (y1 - y) / l, z }), L: l };
}
/** the outline of these places, and the least and the most the ground is at them @param {P2[]} q @param {Land} land */
function outline(q, land) {
  const pts = q.map(([e, s]) => campus(e, s)), z = pts.map(([x, y]) => land(x, y));
  return { pts, lo: Math.min(...z), hi: Math.max(...z) };
}
/** what lies on the wall between two corners, a0 to a1 along it and h0 to h1 up; the outline runs so that outside is to its right
 * @param {Solids} S @param {P2} a @param {P2} b @param {number} z */
function wall(S, a, b, z) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ex = (b[0] - a[0]) / L, ey = (b[1] - a[1]) / L;
  const on = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ h0, /** @type {number} */ h1, /** @type {string} */ c, out = 0.12, fine = false) =>
    S.face([[a0, h0], [a1, h0], [a1, h1], [a0, h1]].map(([t, h]) => /** @type {P3} */ ([a[0] + ex * t + ey * out, a[1] + ey * t - ex * out, z + h])), c, fine);
  return { L, on };
}
/** every wall of an outline, outside to its right whichever way it was given @param {Solids} S @param {P2[]} pts @param {number} z
 * @param {(w: ReturnType<typeof wall>, k: number) => void} draw k: the number of the side as given */
function walls(S, pts, z, draw) {
  let A = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; }
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; draw(A > 0 ? wall(S, p, q, z) : wall(S, q, p, z), i); }
}
/** a garage's open side: a dark opening a level between its slabs, and the columns before them
 * @param {ReturnType<typeof wall>} w @param {[number, number][]} open each level's opening @param {number} bay */
function openings({ L, on }, open, bay) {
  const n = Math.max(1, Math.round(L / bay));
  for (const [h0, h1] of open) {
    on(0.6, L - 0.6, h0, h1, DARK);
    on(0.6, L - 0.6, h0, h0 + (h1 - h0) * 0.36, DARK_LO, 0.16);
    for (let i = 1; i < n; i++) on((L * i) / n - 0.36, (L * i) / n + 0.36, h0, h1, WHITE, 0.2);
  }
}
/** glass from floor to roof, its bars a few meters apart @param {ReturnType<typeof wall>} w @param {number} h0 @param {number} h1 */
function curtain({ L, on }, h0, h1, c = GLASS, bar = '#dfe6e4', from = 0.3, to = L - 0.3) {
  on(from, to, h0, h1, c);
  on(from, to, h0, h0 + (h1 - h0) * 0.3, GLASS_DK, 0.15);
  for (let a = from + 1.6; a < to - 0.5; a += 3.2) on(a - 0.09, a + 0.09, h0, h1, bar, 0.2, true);
}
/** cars parked in a row, nose in, some places empty @param {Solids} S @param {ReturnType<typeof placer>} P @param {number} u0 @param {number} u1
 * @param {number} w @param {number} h @param {number} salt @param {number} full */
function cars(S, P, u0, u1, w, h, salt, full) {
  for (let u = u0, k = salt; u < u1; u += 2.8, k++) {
    const r = Math.abs(Math.sin(k * 12.9898 + salt * 4.1) * 43758.5) % 1;
    if (r > full) continue;
    const c = PAINT[Math.floor(r * 977) % PAINT.length];
    box(S, P, [u - 0.9, u + 0.9, w - 2.2, w + 2.2, h, h + 0.95], c);
    box(S, P, [u - 0.8, u + 0.8, w - 1.1, w + 1.3, h + 0.95, h + 1.5], '#30353b', { top: c });
  }
}
/** a lamp over a lot, two heads @param {Solids} S @param {P3} p @param {number} h */
function lamp(S, [x, y, z], h) {
  S.beam([x, y, z], [x, y, z + h], 0.18, 0.18, GRAY_DK);
  S.beam([x - 0.9, y, z + h], [x + 0.9, y, z + h], 0.4, 0.14, GRAY_DK);
}

/** The covered bridge along these places: its roof, its floor, its rails and posts, and the piers it stands on
 * @param {Solids} S @param {[number, number, number][]} way east, south and the roof's height over the ground at its start @param {Land} land @param {string} name @param {P2} foot */
function walkway(S, way, land, name, foot) {
  S.begin('building', name);
  const z = land(...campus(...foot)), HW = 2.3, P = way.map(([e, s, h]) => /** @type {P3} */ ([...campus(e, s), z + h]));
  // square across the way at each of its corners
  const N = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  const slab = (/** @type {number} */ h0, /** @type {number} */ h1, /** @type {number} */ hw, /** @type {string} */ c) => S.loft(P.map((p, i) => [[1, h0], [1, h1], [-1, h1], [-1, h0]].map(([k, h]) => /** @type {P3} */ ([p[0] + N[i][0] * hw * k, p[1] + N[i][1] * hw * k, p[2] + h]))), c);
  slab(-0.45, 0, HW + 0.5, WHITE); slab(-4.5, -3.9, HW, WHITE_DK);
  for (const k of [-1, 1]) for (let i = 0; i + 1 < P.length; i++) {
    const at = (/** @type {number} */ t, /** @type {number} */ h) => /** @type {P3} */ ([0, 1, 2].map((d) => P[i][d] + (P[i + 1][d] - P[i][d]) * t + (d < 2 ? (N[i][d] + (N[i + 1][d] - N[i][d]) * t) * (HW - 0.15) * k : h)));
    const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), n = Math.max(1, Math.round(l / 4.5));
    S.beam(at(0, -3.35), at(1, -3.35), 0.08, 1.1, GRAY_DK);
    for (let j = 0; j <= n; j++) S.beam(at(j / n, -3.9), at(j / n, -0.4), 0.22, 0.22, GRAY);
  }
  let run = 9;
  for (let i = 0; i + 1 < P.length; i++) {
    const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
    for (; run < l; run += 19) {
      const t = run / l, x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, y = P[i][1] + (P[i + 1][1] - P[i][1]) * t, g = land(x, y), r = [];
      for (let q = 0; q < 8; q++) r.push([x + Math.cos((q * Math.PI) / 4) * 0.75, y + Math.sin((q * Math.PI) / 4) * 0.75]);
      S.prism(r, g - 0.6, P[i][2] + (P[i + 1][2] - P[i][2]) * t - 4.4, CONC_LT); S.cur.foot.push(/** @type {P2[]} */ (r));
    }
    run -= l;
  }
}

/** The Gateway parking structure. @param {Solids} S @param {Land} land */
function gateway(S, land) {
  // (its frame: from its west corner along Temple Avenue; the ramp and the course are on its right)
  const a = /** @type {P2} */ ([8.9, 99.2]), b = /** @type {P2} */ ([103.6, 45.4]), W = 67, RW = 11.4, L = 111, LV = 3.36, T = 3 * LV, TOP = T + 1.1;
  const g0 = outline([a, b, [136, 103], [41.5, 157]], land), { P } = frame(a, b, g0.hi - 0.2), at = (/** @type {number} */ u, /** @type {number} */ w) => /** @type {P2} */ (P(u, w, 0).slice(0, 2));
  const z = g0.hi - 0.2, base = g0.lo - z - 0.8;
  S.begin('building', 'Gateway parking structure').foot.push([at(-10, -4), at(L + 3, -4), at(L + 0.4, W + RW), at(4, W + RW)]);
  box(S, P, [0, L, 0, W, base, TOP], WHITE, { top: DECK });
  /** @type {[number, number][]} */ const open = [[0.25, LV - 0.4], [LV + 0.95, 2 * LV - 0.4], [2 * LV + 0.95, T - 0.45]];
  walls(S, [at(0, 0), at(L, 0), at(L, W), at(0, W)], z, (w, k) => {
    openings(w, open, 9);
    // (along the avenue a steel screen in the shape of the hills)
    if (!k) for (let i = 0; i < 6; i++) { const u = (w.L * (i + 0.5)) / 6, q = w.L / 11; w.on(u - q, u + q, 1.2, 4 + (i % 3), GRAY, 0.5); w.on(u - q / 2, u + q / 2, 4 + (i % 3), 6 + (i % 3), GRAY, 0.5); }
  });
  // the ramp up its front, from the ground to the top deck, on a row of tall columns
  const up = (/** @type {number} */ u) => T * Math.min(1, Math.max(0, (u - 4) / 96)), R = [4, 28, 52, 76, 100, L];
  S.loft(R.map((u) => [[W, up(u) - 0.55], [W + RW, up(u) - 0.55], [W + RW, up(u) + 1.1], [W, up(u) + 1.1]].map(([w, h]) => P(u, w, Math.max(h, base)))), WHITE, { cap: WHITE });
  for (let i = 1; i <= 12; i++) {
    const u = (L * i) / 12 - 0.55, h = up(u) - 0.5;
    if (h > 0.6) box(S, P, [u - 0.5, u + 0.5, W + RW - 0.9, W + RW + 0.12, base, h], WHITE);
  }
  for (const h of [LV, 2 * LV]) box(S, P, [L - 0.9, L - 0.2, W, W + RW - 0.8, h - 0.4, h + 0.85], WHITE);
  // cars and lamps on the top deck
  for (const [w, k] of [[8, 1], [22, 2], [27.4, 3], [40, 4], [45.4, 5], [60, 6]]) cars(S, P, 12, L - 14, w, TOP - 0.05, k * 31, 0.55 - k * 0.05);
  for (const w of [24.7, 42.7]) for (let u = 18; u < L - 8; u += 18) lamp(S, P(u, w, TOP), 6);
  // the stair towers: brick, a white wall at one end, a wide flat roof over the open landings at the other
  for (const [u0, u1, w0, w1, h] of [[-9.4, 2.6, 0.4, 25, 15], [L - 5.5, L + 5, -3, 17.4, 15.4]]) {
    S.begin('building', 'Gateway stair tower').foot.push([at(u0, w0), at(u1, w0), at(u1, w1), at(u0, w1)]);
    box(S, P, [u0 + 1.5, u1 - 1, w0 + 7, w1 - 2.2, base, h - 1.2], BRICK);
    box(S, P, [u0 + 0.6, u1 - 0.2, w1 - 2.2, w1, base, h - 1.2], WHITE);
    box(S, P, [u0, u1, w0, w1, h - 1.2, h], WHITE);
    walls(S, [at(u0 + 1.5, w0 + 7), at(u1 - 1, w0 + 7), at(u1 - 1, w1 - 2.2), at(u0 + 1.5, w1 - 2.2)], z, (w) => {
      for (let f = 0; f < 4; f++) { w.on(1, Math.min(3.6, w.L - 1), f * LV + 0.9, f * LV + 2.6, DARK); w.on(0.05, w.L - 0.05, f * LV + LV - 0.12, f * LV + LV, BRICK_DK, 0.13); }
    });
    for (let f = 1; f < 4; f++) box(S, P, [u0 + 1.5, u1 - 1, w0 + 1.6, w0 + 7, f * LV - 0.25, f * LV], CONC_LT);
    for (const u of [u0 + 1.9, u1 - 1.4]) S.beam(P(u, w0 + 2, base), P(u, w0 + 2, h - 1.2), 0.4, 0.4, GRAY);
    for (let f = 0; f < 3; f++) S.beam(P(f % 2 ? u1 - 2 : u0 + 2.4, w0 + 4.2, f * LV), P(f % 2 ? u0 + 2.4 : u1 - 2, w0 + 4.2, (f + 1) * LV), 1.6, 0.3, GRAY);
  }
}

/** The gymnasium: its glass hall under the wide white roof, the brick wing with its long window, the glass upper floor at its east
 * end, the low wing along the avenue. @param {Solids} S @param {Land} land */
function gymnasium(S, land) {
  const hall = /** @type {P2[]} */ ([[210, 0], [264, -11], [273, 42], [219, 52]]), wing = /** @type {P2[]} */ ([[263, -16], [342, -20], [345, 28], [326, 29], [326, 36], [273, 38]]), low = /** @type {P2[]} */ ([[219, -16], [283, -28], [339, -25], [341, -19], [262, -12], [221, -4]]),
    annex = /** @type {P2[]} */ ([[219, 51.5], [231, 49], [236, 75], [222, 76]]);
  const O = outline([...hall, ...wing, ...low], land), z = O.hi - 0.1, base = O.lo - 0.8;
  const part = (/** @type {string} */ name, /** @type {P2[]} */ q, /** @type {number} */ h, /** @type {string} */ c) => { const p = q.map(([e, s]) => campus(e, s)); S.begin('building', name).foot.push(p); S.prism(p, base, z + h, c, ROOF); return p; };
  /** a flat roof out past the walls @param {P2[]} q @param {number} h0 @param {number} h1 */
  const roof = (q, h0, h1) => { const r = q.map(([e, s]) => campus(e, s)); S.loft([r.map(([x, y]) => /** @type {P3} */ ([x, y, z + h0])), r.map(([x, y]) => /** @type {P3} */ ([x, y, z + h1]))], WHITE, { cap: ROOF }); };
  walls(S, part('gymnasium hall', hall, 13, WHITE_DK), z, (w, k) => {
    curtain(w, 0.4, 12.9);
    if (k > 1) { w.on(0, w.L, 4.6, 5.8, WHITE, 0.5); w.on(0, w.L, 0, 0.6, CONC, 0.25); } // (the balcony's edge)
  });
  roof([[206.5, -3.4], [266, -14.6], [276, 44], [217, 57]], 13, 14.4);
  walls(S, part('gymnasium', wing, 11.6, BRICK), z, (w, k) => {
    w.on(0, w.L, 11, 11.6, WHITE); w.on(0, w.L, 4.4, 4.6, BRICK_DK);
    if (k === 0 || k === 1) { w.on(0.1, w.L - 0.1, 0.2, 4.6, CONC_LT, 0.14); curtain(w, 4.8, 11.4, k ? GLASS : '#9dbcbd'); }
    if (k === 5) curtain(w, 4.6, 11, '#8fb0b2');
    if (k === 4) { // the long window over the entrance court, and the doors under it
      w.on(8, w.L - 7, 5.6, 8.4, GLASS_DK); for (let a = 11; a < w.L - 8; a += 3) w.on(a - 0.08, a + 0.08, 5.6, 8.4, '#d8d6cf', 0.18, true);
      w.on(w.L - 24, w.L - 9, 0.2, 3, GLASS_DK); w.on(w.L - 26, w.L - 7, 3.2, 3.7, WHITE, 0.8);
    }
    if (k === 2 || k === 3) w.on(2, w.L - 1.6, 5.6, 8.4, GLASS_DK);
  });
  walls(S, part('gymnasium low wing', low, 5.4, BRICK), z, (w, k) => { w.on(0, w.L, 4.9, 5.4, WHITE_DK); if (k < 2) w.on(3, w.L - 3, 2.6, 3.8, GLASS_DK); });
  walls(S, part('pool house', annex, 5.2, BRICK), z, (w) => { w.on(0, w.L, 4.6, 5.2, WHITE); w.on(1.5, w.L - 1.5, 2.8, 3.8, GLASS_DK); });
}

/** The pools and the grandstand over them, its back a red screen toward the street. @param {Solids} S @param {Land} land */
function pools(S, land) {
  const O = outline([[147, 15], [163, 10], [175, 69], [158, 72]], land), z = O.hi, { P, L } = frame([147, 14.5], [157.5, 71.5], z), base = O.lo - z - 0.8;
  // (the street is on its right, the pools on its left)
  S.begin('building', 'pool grandstand').foot.push(O.pts);
  // the stand's two end walls lean out over the pool; its seats between them
  for (const [u0, u1] of [[0, 1.4], [L - 1.4, L]]) S.loft([u0, u1].map((u) => [[0, base], [0, 13.8], [-17.5, 13.8], [-11, base]].map(([w, h]) => P(u, w, h))), WHITE);
  S.loft([1.4, L - 1.4].map((u) => [[0, base], [0, 13.8], [-1.2, 13.8], [-4, 11.2], [-13.5, 5], [-14.5, 5], [-14.5, 3.8], [-6, 3.8], [-6, base]].map(([w, h]) => P(u, w, h))), (k) => (k === 3 ? '#a3a8ac' : k > 3 && k < 7 ? WHITE : GRAY));
  box(S, P, [-1, L + 1, -18.5, 0.8, 13.8, 15.4], WHITE, { top: ROOF });
  walls(S, [P(0, 0, 0), P(L, 0, 0), P(L, -11, 0), P(0, -11, 0)].map((p) => /** @type {P2} */ ([p[0], p[1]])), z, (w, k) => {
    if (k) return;
    w.on(4, w.L - 2, 5.4, 12.9, RED);
    for (let a = 4; a < w.L - 2.2; a += 3.4) w.on(a - 0.1, a + 0.1, 5.4, 12.9, '#6d1728', 0.2);
    for (const h of [7.9, 10.4]) w.on(4, w.L - 2, h - 0.1, h + 0.1, '#6d1728', 0.2);
    w.on(0, w.L, 4.6, 4.8, GRAY_DK);
  });
  S.begin('building', 'pools');
  const zp = Math.max(...[[177, 14], [206, 10], [206, 72], [184, 74], [208, 112], [186, 112], [166, 11]].map(([e, s]) => land(...campus(e, s)))) + 0.3;
  for (const [deck, water] of /** @type {[P2[], P2[][]][]} */ ([
    [[[165.5, 10], [205, 3], [215, 74], [177, 76]], [[[174, 13], [195, 9], [201, 34], [178, 38]], [[178.5, 39], [201, 35.5], [203, 46], [180, 50]], [[180, 51.5], [203, 47.5], [207, 70], [185, 75]]]],
    [[[180, 76.2], [215, 74.2], [214, 112], [205, 122], [190, 125], [180, 116]], [[[186, 81], [208.5, 81], [208, 98.5], [185.5, 98.5]], [[185.5, 100.5], [208, 100.5], [207.5, 111], [185.5, 111]]]]])) {
    const d = deck.map(([e, s]) => campus(e, s)); S.cur.foot.push(d); S.prism(d, zp - 7, zp, CONC, '#d3cfc4');
    for (const q of water) {
      const p = q.map(([e, s]) => campus(e, s)), on = (/** @type {P2} */ a, /** @type {P2} */ b, /** @type {number} */ k) => /** @type {P3} */ ([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, zp + 0.1]);
      S.prism(p, zp - 1, zp + 0.06, WHITE, POOL);
      for (let j = 1; j < 8; j++) S.beam(on(p[0], p[3], j / 8), on(p[1], p[2], j / 8), 0.16, 0.04, '#e8efef', true);
    }
  }
  for (const [e, s] of [[178, 80], [180, 109], [218, 79], [217, 108]]) { const [x, y] = campus(e, s), g = Math.min(land(x, y), zp); S.beam([x, y, g - 0.5], [x, y, zp + 17], 0.4, 0.4, STEEL); S.beam([x, y - 2, zp + 17], [x, y + 2, zp + 17], 0.5, 0.35, STEEL); }
}

/** The Champions parking structure. @param {Solids} S @param {Land} land */
function champions(S, land) {
  /** @type {P2[]} */ const edge = [[203, 146.5], [262, 111], [288, 74.5], [354, 74.5], [354, 174], [346, 203], [341, 245], [283.5, 280], [279.5, 275]];
  const { pts, lo } = outline(edge, land), z = Math.max(...[[358, 95], [358, 120], [358, 145]].map(([e, s]) => land(...campus(e, s)))) + 0.12; // (flush with the plaza on its far side)
  S.begin('building', 'Champions parking structure').foot.push(pts);
  S.prism(pts, lo - 0.8, z, WHITE_DK, DECK);
  // (its west and south sides stand clear of the ground: the open level under the deck, a parapet over it)
  walls(S, pts, z, (w, k) => {
    if (k !== 0 && k !== 6 && k !== 8) return;
    const foot = Math.min(...[0.1, 0.5, 0.9].map((t) => { const i = k, a = edge[i], b = edge[(i + 1) % edge.length]; return land(...campus(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); })) - z;
    if (foot < -2.4) openings(w, [[Math.max(foot + 0.5, -3.7), -0.75]], 8.6);
    w.on(0, w.L, -0.6, 0.02, WHITE);
  });
  for (const i of [0, 6, 8]) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length], l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(l / 24));
    S.beam([x0, y0, z + 0.5], [x1, y1, z + 0.5], 0.3, 1, WHITE);
    for (let j = 0; j < n; j++) { const at = (/** @type {number} */ t) => /** @type {P3} */ ([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z + 1]); railing(S, [at(j / n), at((j + 1) / n)], GRAY_DK, { h: 0.5, gap: 4, bars: [1] }); }
  }
  // cars in their rows, along the street's side and across from it
  const row = (/** @type {P2} */ a, /** @type {P2} */ b, /** @type {number} */ salt, /** @type {number} */ full) => { const f = frame(a, b, z); cars(S, f.P, 1.6, f.L - 1.2, 0, 0, salt, full); };
  row([209, 146], [270, 109], 3, 0.8); row([224, 151], [276, 121], 7, 0.7); row([229, 157], [276, 130], 11, 0.5); row([262, 214], [286, 252], 17, 0.75); row([270, 210], [292, 247], 23, 0.5);
  row([290, 206], [321, 206], 29, 0.7); row([289, 219], [314, 219], 31, 0.8); row([289, 270], [330, 246], 37, 0.55);
  for (const [e, s] of [[229, 158], [246, 148], [250, 190], [268, 180], [268, 232], [297, 226], [318, 236]]) { const [x, y] = campus(e, s); lamp(S, [x, y, z], 6.5); }
  // the nine courts in their three yards, fenced, and the shade roofs along them
  for (const [s0, s1, d] of [[77, 113, 0], [117, 154, -2.5], [158, 194, -4]]) {
    const yard = /** @type {P2[]} */ ([[291 + d, s0], [349 + d, s0], [349 + d, s1], [291 + d, s1]]), y = yard.map(([e, s]) => campus(e, s)), flat = (/** @type {P2[]} */ q, /** @type {string} */ c, /** @type {number} */ h, fine = false) => {
      const p = q.map(([e, s]) => /** @type {P3} */ ([...campus(e, s), z + h])); S.face(p.reverse(), c, fine); };
    flat(yard, COURT_OUT, 0.05);
    for (let i = 0; i < 3; i++) {
      const e = 296 + d + i * 18.4;
      flat([[e, s0 + 7], [e + 11, s0 + 7], [e + 11, s1 - 6], [e, s1 - 6]], COURT, 0.1);
      const f = frame([e, (s0 + s1) / 2], [e + 11, (s0 + s1) / 2], z); box(S, f.P, [0, f.L, -0.04, 0.04, 0, 0.95], '#3f4246', { fine: true });
    }
    railing(S, [...y, y[0]].map((p) => /** @type {P3} */ ([p[0], p[1], z])), '#2c2f33', { h: 3, gap: 6, bars: [1, 0.66, 0.33] });
  }
  for (const [e, s0, s1] of [[287.5, 74, 92], [286.5, 94, 107], [284.5, 121, 146], [283, 162, 190]]) {
    const { P, L } = frame([e, s0], [e, s1], z);
    box(S, P, [0, L, -2.8, 2.8, 4.2, 4.6], '#a9b7c2', { top: '#b8c4cd' });
    for (let i = 0; i <= 4; i++) S.beam(P(0.4 + ((L - 0.8) * i) / 4, 0, 0), P(0.4 + ((L - 0.8) * i) / 4, 0, 4.2), 0.24, 0.24, GRAY);
  }
  for (const [q, h] of /** @type {[P2[], number][]} */ ([[[[323, 203], [337, 203], [337, 211], [323, 211]], 4.3], [[[337, 203], [343.5, 203], [342, 228], [336.5, 228]], 6.2]])) {
    const p = q.map(([e, s]) => campus(e, s)); S.prism(p, z, z + h, BRICK, ROOF, 0);
    walls(S, p, z, (w) => { w.on(0, w.L, h - 0.7, h, WHITE); w.on(1.2, Math.min(w.L - 1.2, 3.4), 0.1, 2.3, GRAY_DK); });
  }
  // the two stair halls at the street: a white frame around dark red steel
  for (const [a, b] of /** @type {[P2, P2][]} */ ([[[201.5, 146], [210, 160.5]], [[271.5, 264], [279.5, 277.5]]])) {
    const F = frame(a, b, z), g = Math.min(...[a, b].map(([e, s]) => land(...campus(e, s)))) - z - 0.8;
    S.begin('building', 'Champions stair hall').foot.push([F.P(0, -1, 0), F.P(F.L, -1, 0), F.P(F.L, 7, 0), F.P(0, 7, 0)].map((p) => /** @type {P2} */ ([p[0], p[1]])));
    box(S, F.P, [1, F.L - 1, 0, 6, g, 3.9], '#5a2530'); box(S, F.P, [F.L - 1, F.L, -0.6, 6.6, g, 3.9], WHITE); box(S, F.P, [0, F.L, -1, 7, 3.9, 4.7], WHITE);
    walls(S, [F.P(1, 0, 0), F.P(F.L - 1, 0, 0), F.P(F.L - 1, 6, 0), F.P(1, 6, 0)].map((p) => /** @type {P2} */ ([p[0], p[1]])), z, (w) => { for (const h of [g + 1.4, 0.4]) w.on(1, w.L - 1, h, h + 2.6, GLASS_DK); });
  }
}

/** Where the bridge over Temple Avenue comes to: a stair hall under its own roof, and on from it an open deck to the bank
 * @param {Solids} S @param {Land} land */
function northEnd(S, land) {
  const z = land(...campus(3, 95)), P = (/** @type {number} */ e, /** @type {number} */ s, /** @type {number} */ h) => /** @type {P3} */ ([...campus(e, s), z + h]), TOP = 13.8 - 3.9;
  const slab = (/** @type {number[]} */ [e0, e1, s0, s1], /** @type {number} */ h0, /** @type {number} */ h1, /** @type {string} */ c) => S.prism([P(e0, s0, 0), P(e1, s0, 0), P(e1, s1, 0), P(e0, s1, 0)].map((p) => /** @type {P2} */ ([p[0], p[1]])), z + h0, z + h1, c, c, h0 < 0 ? 1 : 0);
  const foot = Math.min(...[[-35, -31], [-22, -31], [-22, -43], [-35, -43]].map(([e, s]) => land(...campus(e, s)))) - z - 0.8;
  S.begin('building', 'stair hall over Temple Avenue').foot.push([[-35, -31], [-22, -31], [-22, -43], [-35, -43]].map(([e, s]) => campus(e, s)));
  slab([-36, -21, -43.5, -30], 14.6, 15.7, WHITE); slab([-35, -22, -43, -40.2], TOP - 0.6, TOP, WHITE_DK); slab([-35, -22, -40.2, -31], TOP - 0.6, TOP, WHITE_DK);
  slab([-35, -30.6, -42, -33], foot, 14.6, WHITE_DK); // the lift and the stair's back wall
  for (const [e, s] of [[-22.6, -42.4], [-22.6, -31.6]]) S.beam(P(e, s, foot), P(e, s, 14.6), 0.4, 0.4, GRAY);
  // and down a little to the bank's top (the bank as drawn is not quite as high as the deck)
  const end = -66, hill = Math.max(...[-29.6, -27, -24.4].map((e) => land(...campus(e, end)))) - z + 0.08, D = 0.7;
  S.begin('building', 'deck to the hillside').foot.push([[-29.6, -43], [-24.4, -43], [-24.4, end], [-29.6, end]].map(([e, s]) => campus(e, s)));
  S.loft([[-42.9, TOP], [end, hill]].map(([s, h]) => [P(-29.6, s, h - D), P(-24.4, s, h - D), P(-24.4, s, h), P(-29.6, s, h)]), WHITE_DK); S.cur.ends = [{ p: P(-27, end, hill), to: 'ground' }];
  for (const e of [-29.4, -24.6]) railing(S, [P(e, -43, TOP), P(e, end, hill)], GRAY_DK);
}

/** All of it. @param {Solids} S @param {Land} land @returns {Generator<void, void>} */
export function* campusBuildings(S, land) {
  gateway(S, land); yield;
  walkway(S, [[3, 95, 12], [-14, 73, 12.4], [-24.5, 52, 13.2], [-27, 38, 13.6], [-27, -31, 13.8]], land, 'covered bridge over Temple Avenue', [3, 95]); northEnd(S, land);
  walkway(S, [[107, 44, 10.8], [146, 14, 10.8], [158, 7, 10.4], [208, -1.5, 10.2]], land, 'covered bridge to the gymnasium', [107, 44]); yield;
  gymnasium(S, land); yield;
  pools(S, land); yield;
  champions(S, land);
}
