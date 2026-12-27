// What structures are made with (structures.js, mtsacBuildings.js): a frame to place things in, boxes, railings, the joints in concrete.

/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {import('./solids.js').Solids} Solids */
/** @typedef {{ x: number, y: number, tx: number, ty: number, z: number }} Frame a place to build from: u meters ahead along
 * (tx, ty), w to its right, heights from z */

/** @param {Frame} F @returns {(u: number, w: number, h: number) => P3} */
export const placer = (F) => (u, w, h) => [F.x + F.tx * u + F.ty * w, F.y + F.ty * u - F.tx * w, F.z + h];

export const CONC = '#c4c0b6', CONC_LT = '#d6d3ca', CONC_DK = '#a8a49a', STEEL = '#9aa2a8', JOINT = '#938f85', WHITE = '#e9e8e4', BRICK = '#9a5a48', GLASS = '#3d4b59';

/** a box between u0..u1, w0..w1, h0..h1 @param {Solids} S @param {ReturnType<typeof placer>} P @param {number[]} b [u0, u1, w0, w1, h0, h1]
 * @param {string} col @param {{ top?: string, fine?: boolean }} [o] */
export function box(S, P, [u0, u1, w0, w1, h0, h1], col, { top = col, fine = false } = {}) {
  const f = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]];
  S.loft([f.map(([u, w]) => P(u, w, h0)), f.map(([u, w]) => P(u, w, h1))], col, { cap: top, fine });
}

/** a rail on posts through points a, b, ... each on what it stands on @param {Solids} S @param {P3[]} pts @param {string} col
 * @param {{ h?: number, gap?: number, bars?: number[], t?: number }} [o] */
export function railing(S, pts, col, { h = 1.05, gap = 2.4, bars = [1, 0.55], t = 0.06 } = {}) {
  const up = (/** @type {P3} */ p, /** @type {number} */ d) => /** @type {P3} */ ([p[0], p[1], p[2] + d]);
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / gap));
    for (const k of bars) S.beam(up(a, h * k), up(b, h * k), t, t, col, true, k === bars[0] ? 0 : h * (bars[0] - bars[1]));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const p = /** @type {P3} */ ([0, 1, 2].map((q) => a[q] + ((b[q] - a[q]) * k) / n));
      S.beam(up(p, -0.1), up(p, h), t, t, col, true, l / n);
    }
  }
}

/**
 * The joints between a concrete wall's castings: a line up it every 2.4 m or so and one along it at each lift's height
 * (a big blank face read as a sheet of card close by). Seen from near only.
 * @param {Solids} S @param {(a: number, h: number, o: number) => P3} at a point of the wall, a along it, h up, o out from it
 * @param {number} a0 @param {number} a1 @param {number} foot @param {(a: number) => number} top the wall's top at a
 */
// eslint-disable-next-line max-params -- a wall's face
export function joints(S, at, a0, a1, foot, top) {
  const n = Math.max(1, Math.round((a1 - a0) / 2.4)), A = Array.from({ length: n + 1 }, (_, i) => a0 + ((a1 - a0) * i) / n), T = 0.07;
  const o = at(a0, 0, 0), e = at(a0, 0, 1), w = at(a1, 0, 0), turn = (w[0] - o[0]) * (e[1] - o[1]) - (w[1] - o[1]) * (e[0] - o[0]) > 0; // (which way around is outward)
  const quad = (/** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ h0, /** @type {number} */ h1) => {
    const q = [[x0, h0], [x1, h0], [x1, h1], [x0, h1]].map(([a, h]) => at(a, h, 0.02));
    S.face(turn ? q.reverse() : q, JOINT, true);
  };
  for (const a of A.slice(1, -1)) if (top(a) - foot > 0.8) quad(a - T / 2, a + T / 2, foot, Math.min(top(a - T / 2), top(a + T / 2)) - 0.02);
  for (let h = foot + 2.6; h < foot + 30; h += 2.4) for (let i = 0; i < n; i++) {
    // (as far along its piece as the wall is higher than that)
    let x0 = A[i], x1 = A[i + 1];
    while (x0 < x1 && top(x0) < h + 0.15) x0 += 0.2;
    while (x1 > x0 && top(x1) < h + 0.15) x1 -= 0.2;
    if (x1 - x0 > 0.3) quad(x0, x1, h, h + T);
  }
}
