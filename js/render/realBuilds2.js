// More buildings modeled on the real ones (realBuilds.js): Van Cortlandt House (Van Cortlandt Park), the pool's bathhouse at Morley Field
// (Balboa Park), Elizabeth Lyle Robbie Stadium (Griak). Each one's place, outline and heights are measured in the course's laser scan
// (USGS 3DEP) and on the aerial photo; what its walls look like is from photographs:
//   Van Cortlandt House  historichousetrust.org, from the southeast and the east; its back, toward its garden, and the cottage's north side are in none: their
//                        windows are a guess, the cottage's dormers are from the aerial
//   the bathhouse        sohosandiego.org, its front from the west; its other sides are plain here
//   the stadium          gophersports.com, from the field, on the ground and from the air; its back is plain here
// Meters of the course's own world, heights over the ground there.

/* eslint max-params: off -- faces by their corners, sizes and colors */
import { covers, frame, lowest, on, wall } from './realBuilds.js';
import { box, placer, railing } from './structureParts.js';

/** @typedef {import('./realBuilds.js').P2} P2 */
/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {import('./solids.js').Solids} Solids */
/** @typedef {import('./realBuilds.js').Land} Land */
/** @typedef {ReturnType<typeof placer>} Place */
/** @typedef {ReturnType<typeof wall>} Side */

/** a piece of roof, from a rectangle up to a smaller one (or a line) @param {Solids} S @param {Place} P @param {number[]} a [u0, u1, w0, w1, h]
 * @param {number[]} b @param {string | ((k: number) => string)} col @param {string} [cap] */
const roof = (S, P, a, b, col, cap) => S.loft([a, b].map(([u0, u1, w0, w1, h]) => [P(u0, w0, h), P(u1, w0, h), P(u1, w1, h), P(u0, w1, h)]), col, cap ? { cap } : undefined);
/** the four sides of a rectangle @param {Place} P @param {number} u0 @param {number} u1 @param {number} w0 @param {number} w1 @returns {{ s: Side, n: Side, e: Side, w: Side }} s: at w0,
 * n: at w1, e: at u0, w: at u1 */
function sides(P, u0, u1, w0, w1) {
  /** @type {P2} */ const m = [(u0 + u1) / 2, (w0 + w1) / 2];
  return { s: wall(P, [u0, w0], [u1, w0], m), n: wall(P, [u0, w1], [u1, w1], m), e: wall(P, [u0, w0], [u0, w1], m), w: wall(P, [u1, w0], [u1, w1], m) };
}

// ---------------------------------------------------------------- Van Cortlandt House
const FIELDSTONE = '#978c78', FIELDSTONE_DK = '#857b6a', BRICK = '#ad5f49', TRIM = '#eceae2', SLATE = '#84928f', SLATE_DK = '#6f7b7a', PANE = '#56656f';
/** a sash window set in red brick @param {Solids} S @param {Side} W @param {number} a @param {number} h0 @param {number} h1 @param {number} [half] */
function brickWindow(S, W, a, h0, h1, half = 0.56) {
  on(S, W, [a - half - 0.42, a + half + 0.42, h0 - 0.3, h1 + 0.42], BRICK, 0.03);
  on(S, W, [a - half - 0.12, a + half + 0.12, h0 - 0.14, h1 + 0.1], TRIM, 0.06); on(S, W, [a - half, a + half, h0, h1], PANE, 0.09);
  on(S, W, [a - 0.04, a + 0.04, h0, h1], TRIM, 0.11, true); on(S, W, [a - half, a + half, (h0 + h1) / 2 - 0.05, (h0 + h1) / 2 + 0.05], TRIM, 0.11, true);
}
/** a dormer: a white box with a small gable, looking out over a wall @param {Solids} S @param {Side} W @param {number} a @param {number} h0 @param {number} h1 @param {number} deep
 * how far back into the roof it goes @param {number} out @param {string} top its roof's color */
function dormer(S, W, a, h0, h1, deep, out, top, half = 0.72) {
  const ring = (/** @type {number} */ o, e = 0) => [W.at(a - half - e, h1, o), W.at(a + half + e, h1, o), W.at(a, h1 + 0.75 + e * 0.4, o)];
  S.loft([out, out - deep].map((o) => [W.at(a - half, h0, o), W.at(a + half, h0, o), W.at(a + half, h1, o), W.at(a - half, h1, o)]), TRIM, { cap: TRIM });
  S.loft([ring(out + 0.18, 0.2), ring(out - deep, 0.2)], (k) => (k ? top : TRIM), { cap: TRIM });
  on(S, W, [a - 0.42, a + 0.42, h0 + 0.35, h1 - 0.1], PANE, out + 0.05); on(S, W, [a - 0.03, a + 0.03, h0 + 0.35, h1 - 0.1], TRIM, out + 0.07, true);
}
/** a porch before a door: steps, white posts, a small roof @param {Solids} S @param {Side} W @param {number} a @param {number} floor */
function stoop(S, W, a, floor) {
  /** @param {number} a0 @param {number} a1 @param {number} o0 @param {number} o1 @param {number} h0 @param {number} h1 @param {string} col */
  const slab = (a0, a1, o0, o1, h0, h1, col) => S.loft([h0, h1].map((h) => [W.at(a0, h, o0), W.at(a1, h, o0), W.at(a1, h, o1), W.at(a0, h, o1)]), col, { cap: col });
  slab(a - 1.7, a + 1.7, 0, 2, -0.4, floor, SLATE_DK);
  for (let i = 0; i < 4; i++) slab(a - 1.1, a + 1.1, 1.9, 2.3 + i * 0.32, -0.4, floor - (floor * (i + 1)) / 5, SLATE_DK);
  on(S, W, [a - 0.95, a + 0.95, floor, floor + 2.75], TRIM, 0.05); on(S, W, [a - 0.55, a + 0.55, floor, floor + 2.15], '#dcdcd4', 0.09); on(S, W, [a - 0.55, a + 0.55, floor + 2.25, floor + 2.6], PANE, 0.09);
  S.loft([[0, floor + 3.35], [2.25, floor + 2.95]].map(([o, h]) => [W.at(a - 1.9, h - 0.3, o), W.at(a + 1.9, h - 0.3, o), W.at(a + 1.9, h, o), W.at(a - 1.9, h, o)]), (k) => (k === 2 ? SLATE_DK : TRIM), { cap: TRIM });
  for (const s of [-1, 1]) {
    S.beam(W.at(a + s * 1.55, floor, 1.85), W.at(a + s * 1.55, floor + 2.75, 1.85), 0.16, 0.16, TRIM);
    railing(S, [W.at(a + s * 1.6, floor, 0.1), W.at(a + s * 1.6, floor, 1.9)], TRIM, { h: 0.9, gap: 0.3, bars: [1, 0.12], t: 0.06 });
    S.beam(W.at(a + s * 1.15, floor + 0.85, 1.95), W.at(a + s * 1.15, 0.85, 3.4), 0.07, 0.07, TRIM, true);
  }
}
/** an L of gray and brown fieldstone, two stories over a cellar, its windows set in brick; a roof of green-gray slate steep below and nearly flat above, with
 * white dormers to the south and the east; the caretaker's cottage of the same stone behind it. u west along the south front from its east corner, w north
 * @param {Solids} S @param {Land} land */
export function vanCortlandtHouse(S, land) {
  const z = land(694, -1781), P = frame([698.4, -1797.8], [681.3, -1794.6], z), eave = 8.9;
  S.begin('building', 'Van Cortlandt House');
  covers(S, P, [[0, 0], [17.4, 0], [17.4, 8], [7.2, 8], [7.2, 16.1], [9, 16.1], [9, 21.9], [16.4, 21.9], [16.4, 31], [0.9, 31], [0.9, 23.5], [2.3, 23.5], [2.3, 16.1], [0, 16.1]]);
  const lo = lowest(land, [P(0, 0, 0), P(17.4, 0, 0), P(16.4, 31, 0), P(0.9, 31, 0)]) - z - 0.5;
  box(S, P, [0, 17.4, 0, 8, lo, eave - 0.6], FIELDSTONE); box(S, P, [0, 7.2, 7.9, 16.1, lo, eave - 0.6], FIELDSTONE);
  // the white cornice, and the roof in its two slopes: the wing's north end goes straight up
  box(S, P, [-0.05, 17.45, -0.05, 8.05, eave - 0.6, eave], TRIM); box(S, P, [-0.05, 7.25, 8, 16.1, eave - 0.6, eave], TRIM);
  box(S, P, [-0.45, 17.85, -0.45, 8.45, eave - 0.05, eave + 0.15], TRIM); box(S, P, [-0.45, 7.65, 8.4, 16.1, eave - 0.05, eave + 0.15], TRIM);
  const h = eave + 0.15, m = 11.3, t = 12.5;
  roof(S, P, [-0.4, 17.8, -0.4, 8.4, h], [1, 16.4, 1, 7, m], SLATE); roof(S, P, [0.85, 16.55, 0.85, 7.15, m - 0.02], [0.95, 16.45, 0.95, 7.05, m + 0.2], TRIM);
  roof(S, P, [0.95, 16.45, 0.95, 7.05, m + 0.2], [3.6, 13.6, 3.9, 4.1, t], SLATE_DK);
  roof(S, P, [-0.4, 7.6, 5, 16.1, h], [1, 6.2, 5, 16.1, m], (k) => (k === 2 ? FIELDSTONE_DK : SLATE)); roof(S, P, [0.85, 6.35, 5, 16.15, m - 0.02], [0.95, 6.25, 5, 16.15, m + 0.2], TRIM);
  roof(S, P, [0.95, 6.25, 4, 16.1, m + 0.2], [3.5, 3.7, 4, 16.1, t], (k) => (k === 2 ? FIELDSTONE_DK : SLATE_DK));
  // chimneys: a tall one of brick up the wing's end, one in the middle, one at the west end
  box(S, P, [2.7, 4.6, 16, 17, lo, 14.4], BRICK); box(S, P, [2.6, 4.7, 15.9, 17.1, 14.4, 14.65], FIELDSTONE_DK);
  for (const [u, w] of [[5.2, 8.2], [15.8, 5.6]]) { box(S, P, [u - 0.75, u + 0.75, w - 0.5, w + 0.5, 11, 13.6], BRICK); box(S, P, [u - 0.85, u + 0.85, w - 0.6, w + 0.6, 13.6, 13.8], FIELDSTONE_DK); }
  const M = sides(P, 0, 17.4, 0, 8), E = sides(P, 0, 7.2, 0, 16.1), base = 1.25, up = [5.55, 7.65], dn = [2.05, 4.2];
  // the south front and the east side: five windows across and a door in the middle, three dormers
  for (const W of [M.s, E.e]) {
    for (let i = 0; i < 5; i++) { const a = (W.l * (i + 0.5)) / 5; brickWindow(S, W, a, up[0], up[1]); if (i !== 2) { brickWindow(S, W, a, dn[0], dn[1]); on(S, W, [a - 0.7, a + 0.7, 0.25, 0.8], BRICK, 0.03); on(S, W, [a - 0.5, a + 0.5, 0.3, 0.7], PANE, 0.06); } }
    stoop(S, W, W.l / 2, base);
    for (const k of [0.2, 0.5, 0.8]) dormer(S, W, W.l * k, eave + 0.3, eave + 1.95, 2.6, -0.45, SLATE_DK);
  }
  for (const [W, L] of /** @type {[Side, number[]][]} */ ([[M.w, [2.2, 5.8]], [M.n, [9.2, 12.2, 15.2]], [E.w, [10.2, 13.8]], [E.n, [1.3, 6]]])) for (const a of L) { brickWindow(S, W, a, up[0], up[1]); if (W !== E.n) brickWindow(S, W, a, dn[0], dn[1]); }
  // the way through to the cottage, and the cottage: low walls, a steep slate roof
  box(S, P, [2.3, 9, 16, 24, lo, 3.6], FIELDSTONE); roof(S, P, [2, 9.3, 16.1, 26.4, 3.6], [5.6, 5.7, 16.1, 26.4, 5.6], SLATE);
  box(S, P, [0.9, 16.4, 21.9, 31, lo, 3.8], FIELDSTONE); box(S, P, [0.7, 16.6, 21.6, 31.3, 3.7, 3.9], TRIM);
  roof(S, P, [0.9, 16.4, 21.5, 31.4, 3.9], [0.9, 16.4, 26.35, 26.55, 7.2], (k) => (k % 2 ? FIELDSTONE_DK : SLATE));
  for (const u of [1.5, 15.9]) { box(S, P, [u - 0.45, u + 0.45, 25.9, 27, 5, 8.5], FIELDSTONE_DK); box(S, P, [u - 0.55, u + 0.55, 25.8, 27.1, 8.5, 8.7], SLATE_DK); }
  const C = sides(P, 0.9, 16.4, 21.9, 31);
  for (const k of [0.2, 0.5, 0.8]) dormer(S, C.n, C.n.l * k, 4.2, 5.4, 2.2, -0.5, SLATE_DK, 0.6);
  for (const a of [9.6, 12, 14.4]) dormer(S, C.s, a, 4.2, 5.2, 2, -0.5, SLATE_DK, 0.5);
  for (const k of [0.12, 0.3, 0.7, 0.88]) brickWindow(S, C.n, C.n.l * k, 1, 2.7, 0.45);
  on(S, C.n, [C.n.l / 2 - 0.6, C.n.l / 2 + 0.6, 0, 2.5], TRIM, 0.05); on(S, C.n, [C.n.l / 2 - 0.45, C.n.l / 2 + 0.45, 0, 2.2], '#4f6b5c', 0.08);
  for (const W of [C.e, C.w]) { brickWindow(S, W, 2.6, 1, 2.7, 0.45); brickWindow(S, W, 6.5, 1, 2.7, 0.45); }
}

// ---------------------------------------------------------------- the bathhouse at Morley Field
/** cream stucco in the Spanish manner: two stories in the middle under a tiled roof, a door framed in painted tile at the top of brick steps, green windows;
 * long low wings around open courts with a strip of tiled roof along the front. u north along its front (the west side), w east toward the pool
 * @param {Solids} S @param {Land} land */
export function morleyPool(S, land) {
  const z = land(396, -171), P = frame([385.9, -195.5], [385.9, -146.2], z);
  const STUCCO = '#ddcdb4', TILE = '#b5563c', RED = '#93372c', GREEN = '#2d5a4a', GLASS = '#46525a', FLAT = '#c9c7c0', STEP = '#a8654c', CAPITAL = '#e8dcc6';
  S.begin('building', 'the bathhouse');
  covers(S, P, [[0, 0], [49.3, 0], [49.3, 11.2], [7.1, 11.2], [7.1, 13.6], [-4.8, 13.6], [-4.8, 11], [0, 11]]);
  const lo = Math.min(0, lowest(land, [P(-4.8, -3, 0), P(49.3, -3, 0), P(49.3, 11.2, 0), P(-4.8, 13.6, 0)]) - z) - 0.4;
  // the middle
  const [m0, m1, top] = [18.7, 29.4, 6.1], mid = (m0 + m1) / 2;
  box(S, P, [m0, m1, 0, 11, lo, top], STUCCO, { top: FLAT }); roof(S, P, [m0 - 0.6, m1 + 0.6, -0.7, 8.2, top], [m0 + 3.4, m1 - 3.4, 3.6, 5.6, 7.5], TILE, STUCCO);
  const F = wall(P, [m0, 0], [m1, 0], [mid, 5]), c = F.l / 2;
  on(S, F, [-0.05, F.l + 0.05, 4.02, 4.2], CAPITAL, 0.1);
  for (const a of [1.75, 3.85, c + 1.5, F.l - 1.75]) { on(S, F, [a - 0.62, a + 0.62, 4.3, 5.6], GREEN, 0.05); on(S, F, [a - 0.5, a - 0.05, 4.4, 5.5], GLASS, 0.08); on(S, F, [a + 0.05, a + 0.5, 4.4, 5.5], GLASS, 0.08); }
  for (const a of [2.8, 4.8, c + 0.5, c + 2.5]) { on(S, F, [a - 0.22, a + 0.22, 5.3, 5.62], CAPITAL, 0.12); on(S, F, [a - 0.2, a + 0.2, 5.22, 5.3], RED, 0.13, true); }
  on(S, F, [c - 1.85, c + 1.85, 0, 3], RED, 0.05); on(S, F, [c - 1.72, c + 1.72, 0, 2.88], '#7f9a94', 0.08); on(S, F, [c - 1.25, c + 1.25, 0, 2.45], CAPITAL, 0.1);
  on(S, F, [c - 0.95, c + 0.95, 0, 2.05], GREEN, 0.12); for (const s of [-1, 1]) on(S, F, [c + s * 0.48 - 0.3, c + s * 0.48 + 0.3, 1, 1.85], GLASS, 0.14);
  for (const a of [1.9, F.l - 1.9]) { on(S, F, [a - 0.55, a + 0.55, 1.45, 2.7], CAPITAL, 0.04); on(S, F, [a - 0.32, a + 0.32, 1.5, 2.55], GLASS, 0.07); for (const k of [-0.5, -0.17, 0.17, 0.5]) on(S, F, [a + k - 0.04, a + k + 0.04, 1.3, 2.8], GREEN, 0.2, true); on(S, F, [a - 0.55, a + 0.55, 2.7, 2.8], GREEN, 0.2, true); }
  // brick steps up to the door, a big white jar at each side
  const foot = Math.min(-0.5, land(...at2(P(mid, -3, 0))) - z);
  for (let i = 0; i < 5; i++) box(S, P, [mid - 4, mid + 4, -1.6 - i * 0.36, i ? -1.24 - i * 0.36 : 0.1, lo, -0.02 + (foot * i) / 5], STEP);
  for (const s of [-1, 1]) {
    box(S, P, [mid + s * 4.7 - 0.7, mid + s * 4.7 + 0.7, -2.4, 0, lo, 0.1], CAPITAL, { top: STEP });
    const jar = (/** @type {number} */ r, /** @type {number} */ h) => Array.from({ length: 8 }, (_, i) => P(mid + s * 4.7 + r * Math.cos((i * Math.PI) / 4), -1.6 + r * Math.sin((i * Math.PI) / 4), h));
    S.loft([jar(0.35, 0.1), jar(0.58, 0.7), jar(0.45, 1.3)], CAPITAL, { cap: '#f1eee6' });
  }
  // the wings: rooms around a court, the front wall with its strip of tiles
  for (const [a, b] of [[7.1, m0], [m1, 49.3]]) {
    box(S, P, [a, b, 0.5, 3.2, lo, 4], STUCCO, { top: FLAT }); box(S, P, [a, b, 7.6, 11.2, lo, 3.8], STUCCO, { top: FLAT });
    for (const u of [a, b - 2.6]) box(S, P, [u, u + 2.6, 3, 7.8, lo, 3.9], STUCCO, { top: FLAT });
    S.loft([[0.45, 3.65], [-0.45, 3.05]].map(([w, h]) => [P(a, w, h - 0.12), P(b, w, h - 0.12), P(b, w, h), P(a, w, h)]), TILE, { cap: TILE });
    on(S, wall(P, [a, 0.5], [b, 0.5], [mid, 5]), [0, b - a, 3.88, 4], RED, 0.05);
    const back = wall(P, [a, 11.2], [b, 11.2], [mid, 5]);
    for (let q = 2.4; q < b - a - 1; q += 4.2) { on(S, back, [q - 0.7, q + 0.7, 2.1, 3], GREEN, 0.04); on(S, back, [q - 0.58, q + 0.58, 2.2, 2.9], GLASS, 0.07); }
  }
  // the yard at the south end, its wall, the sheds in it
  box(S, P, [0, 0.3, 1, 11, lo, 2.6], STUCCO); box(S, P, [0.2, 7.2, 1, 1.3, lo, 2.6], STUCCO); box(S, P, [0.3, 7.2, 8.4, 11.4, lo, 3.7], STUCCO, { top: FLAT }); box(S, P, [-4.8, 3.2, 11, 13.6, lo, 4.6], STUCCO, { top: FLAT });
}
/** @param {P3} p @returns {P2} */
const at2 = (p) => [p[0], p[1]];

// ---------------------------------------------------------------- Elizabeth Lyle Robbie Stadium
/** a soccer stadium: one long stand of maroon and aluminum benches facing east over the field, behind it a maroon press box with a stepped top and a big white sign,
 * windows all along under it, on a floor of tan block. u south along the top of the stand, w west, away from the field @param {Solids} S @param {Land} land */
export function robbieStadium(S, land) {
  const z = land(652, -526), P = frame([644.2, -499.4], [644.2, -552.2], z);
  const MAROON = '#8c3036', MAROON_LT = '#93353b', BLOCK = '#b8956c', CREAM = '#e9e4d6', METAL = '#c3c7c8', METAL_DK = '#8e9496', DECK = '#a9adae', PANE = '#46545e', ROOF = '#85766a', GOLD = '#e0ae3a', DARK = '#3a3432';
  const L = 52.8, F = -8.4, walk = 1.9, high = 5.7;
  S.begin('stand', 'Robbie Stadium');
  covers(S, P, [[-3.4, F - 2], [L + 3.4, F - 2], [L + 3.4, 5], [41.2, 5], [41.2, 7], [35.2, 10.4], [30.2, 14.4], [22.2, 14.4], [17.4, 10.4], [12.3, 7], [12.3, 0], [-3.4, 0]]);
  const lo = lowest(land, [P(-3.4, F - 2, 0), P(L + 3.4, F - 2, 0), P(L + 3.4, 0, 0), P(22, 14.4, 0)]) - z - 0.4;
  // the stand: a row to each step, open underneath at the front
  const n = 11, d = -F / n, rise = (high - walk) / n;
  for (let i = 0; i < n; i++) {
    const w = F + i * d, h = walk + i * rise;
    box(S, P, [0, L, w, w + d, i > 3 ? h - 0.9 : h - 0.25, h], DECK); box(S, P, [0.3, L - 0.3, w + 0.36, w + 0.66, h + 0.34, h + 0.44], i % 3 === 1 ? METAL : MAROON_LT);
  }
  for (let i = 1; i < 5; i++) { const u = (L * i) / 5; for (let k = 0; k < n; k++) box(S, P, [u - 0.65, u + 0.65, F + k * d, F + (k + 1) * d - 0.02, walk + k * rise, walk + k * rise + 0.46], METAL); } // (the aisles)
  box(S, P, [-3.4, L + 3.4, F - 1.9, F + 0.02, walk - 0.25, walk], DECK);
  for (let u = -3; u <= L + 3; u += 4.7) for (const w of [F - 1.7, F + 1.6]) S.beam(P(u, w, lo), P(u, w, walk - 0.2 + (w > F ? 0.6 : 0)), 0.2, 0.2, METAL_DK);
  for (const u of [0.1, L - 0.1]) S.loft([[F, walk - 0.25], [0, high - 0.25]].map(([w, h]) => [P(u - 0.08, w, h - 0.5), P(u + 0.08, w, h - 0.5), P(u + 0.08, w, h + 0.4), P(u - 0.08, w, h + 0.4)]), METAL_DK, { cap: METAL_DK });
  box(S, P, [0, L, -0.1, 0.05, lo, high], METAL_DK);
  const rail = { h: 1.1, gap: 1.2, bars: [1, 0.5], t: 0.06 };
  railing(S, [P(-3.4, F - 1.85, walk), P(L + 3.4, F - 1.85, walk)], METAL, rail); railing(S, [P(0, 0, high), P(12.3, 0, high)], METAL, rail); railing(S, [P(41.2, 0, high), P(L, 0, high)], METAL, rail);
  for (const u of [0, L]) railing(S, [P(u, F, walk + 0.2), P(u, 0, high)], METAL, rail);
  // the ramp up at the south end
  box(S, P, [L + 0.2, L + 5.6, -4, 4.6, 0.7, 1.1], DECK); for (const w of [-4, 4.6]) S.beam(P(L + 5.4, w, lo), P(L + 5.4, w, 0.8), 0.2, 0.2, METAL_DK); railing(S, [P(L + 5.6, -4, 1.1), P(L + 5.6, 4.6, 1.1), P(L + 0.3, 4.6, 1.1)], METAL, rail);
  // the team's shelters under the front of it, their long sign
  box(S, P, [12, 41.2, F - 3.3, F - 2, 0, 0.1], DECK); box(S, P, [12, 41.2, F - 3.4, F - 3.15, 1.05, 2.1], DARK);
  const Q = wall(P, [12, F - 3.4], [41.2, F - 3.4], [25, 0]);
  for (const a of [4.5, 16.6]) { on(S, Q, [a, a + 7.6, 1.35, 1.8], GOLD, 0.03, true); for (let k = 1; k < 12; k++) on(S, Q, [a + k * 0.63 - 0.08, a + k * 0.63 + 0.05, 1.35, 1.8], DARK, 0.05, true); }
  on(S, Q, [13.8, 14.9, 1.2, 1.95], MAROON_LT, 0.04); for (const a of [0.2, 14.6, 29]) S.beam(P(12 + a, F - 3.2, lo), P(12 + a, F - 3.2, 1.2), 0.15, 0.15, DARK);
  S.begin('building', "Robbie Stadium's press box");
  // tan block below, terraces at each side with a white edge
  for (const [a, b] of [[12.3, 17.5], [35.1, 41.2]]) { box(S, P, [a, b, 0.05, 7, lo, 6.1], BLOCK, { top: ROOF }); box(S, P, [a - 0.1, b + 0.1, -0.02, 0.35, 6.1, 6.5], CREAM); for (let k = 0; k < 3; k++) box(S, P, [a + 1 + k * 1.4, a + 1.5 + k * 1.4, 2, 2.6, 6.1, 7], MAROON); }
  for (const [a, b] of [[17.4, 22.2], [30.2, 35.2]]) box(S, P, [a, b, 7, 13.2, lo, 4.4], BLOCK, { top: ROOF });
  // the box: its two front corners cut off
  const cut = /** @type {P2[]} */ ([[19, 0.05], [33.6, 0.05], [35.2, 1.8], [35.2, 10.4], [17.4, 10.4], [17.4, 1.8]]), at = (/** @type {number} */ h) => cut.map(([u, w]) => P(u, w, h));
  S.loft([at(lo), at(5.9)], BLOCK); S.loft([at(5.9), at(8.7)], MAROON);
  S.loft([at(8.7), cut.map(([u, w]) => P(u, w, 12.7 - w * 0.17))], MAROON_LT, { cap: ROOF });
  box(S, P, [22.2, 30.2, 10.3, 14.4, lo, 10], BLOCK, { top: ROOF }); box(S, P, [22, 30.4, 10.3, 14.6, 9.7, 10.1], CREAM);
  // its face, stepping up to the middle, a pale edge along the steps
  const steps = [[19, 13], [20.6, 13.35], [22, 13.75], [23.3, 14.15], [24.7, 14.5]], mid = 26.3;
  for (const [i, [u, h]] of steps.entries()) {
    const e = steps[i + 1]?.[0] ?? mid;
    for (const [a, b] of [[u, e], [2 * mid - e, 2 * mid - u]]) { box(S, P, [a, b, -0.12, 0.3, 8.9, h], MAROON); box(S, P, [a - 0.06, b + 0.06, -0.22, 0.4, h, h + 0.2], CREAM); }
  }
  const G = wall(P, [19, -0.12], [33.6, -0.12], [mid, 5]), g = G.l / 2;
  on(S, G, [0, G.l, 8.7, 9], CREAM, 0.06); on(S, G, [1.6, G.l - 1.6, 9.9, 12.7], CREAM, 0.05);
  // (its words, too small to read from the course: University of Minnesota, Elizabeth Lyle Robbie Stadium)
  for (const [h0, h1, half] of [[11.9, 12.25, 2.7], [11.1, 11.6, 4], [10.3, 10.8, 1.7]]) for (let a = g - half; a < g + half - 0.1; a += 0.42) on(S, G, [a, a + 0.3, h0, h1], MAROON, 0.08, true);
  for (const [a, b] of /** @type {[P2, P2][]} */ ([[[19, 0.05], [33.6, 0.05]], [[33.6, 0.05], [35.2, 1.8]], [[35.2, 1.8], [35.2, 6]], [[17.4, 1.8], [17.4, 6]], [[17.4, 1.8], [19, 0.05]]])) {
    const W = wall(P, a, b, [mid, 5]), k = Math.max(1, Math.round(W.l / 1.45));
    on(S, W, [0, W.l, 8.6, 8.85], CREAM, 0.07);
    for (let i = 0; i < k; i++) { const s = W.l / k; on(S, W, [i * s + 0.12, (i + 1) * s - 0.12, 6.2, 7.7], PANE, 0.06); on(S, W, [i * s + 0.12, (i + 1) * s - 0.12, 7.85, 8.45], '#5f707b', 0.06); }
  }
  // the lights at each end of the field's side
  for (const u of [-6, L + 7.6]) {
    const [x, y] = at2(P(u, -9.6, 0)), g0 = land(x, y) - z - 0.4;
    S.beam(P(u, -9.6, g0), P(u, -9.6, 20.6), 0.3, 0.3, METAL);
    for (const h of [19.4, 20.6]) { S.beam(P(u - 1.8, -9.6, h), P(u + 1.8, -9.6, h), 0.14, 0.14, METAL_DK); for (let k = -1.5; k < 2; k += 1) box(S, P, [u + k - 0.3, u + k + 0.3, -10.1, -9.7, h - 0.3, h + 0.25], CREAM); }
  }
}
