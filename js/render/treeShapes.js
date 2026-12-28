// Trees of real kinds: how the trunk, the limbs and the leaves of each sit. A tree by the course is several pictures, each of a bough's leaves and each fixed
// at its own place in the crown, on limbs that are there in 3D: so the air under an oak is air, and it can be run under. Nothing of it changes as the lens comes up to it.
// lidar.js draws the wood of it, crowns.js the leaves.

/** the kinds, after look.js's own four (maple, oak, pine, birch), which are one picture each */
export const KIND = /** @type {Record<string, number>} */ ({ live: 4, tallpine: 5, fir: 6, gum: 7, cypress: 8, tall: 9, field: 10, youngpine: 11, whitepine: 12, redwood: 13, palm: 14, willow: 15, birch: 16 });
/** their bark */
export const BARK = /** @type {Record<number, [number, number, number]>} */ ({ 4: [0.27, 0.24, 0.21], 5: [0.45, 0.325, 0.255], 6: [0.29, 0.23, 0.19], 7: [0.72, 0.67, 0.58],
  8: [0.50, 0.46, 0.40], 9: [0.31, 0.27, 0.24], 10: [0.31, 0.27, 0.24], 11: [0.33, 0.25, 0.20],
  12: [0.34, 0.30, 0.27], 13: [0.43, 0.30, 0.23], 14: [0.49, 0.43, 0.35], 15: [0.36, 0.31, 0.25], 16: [0.80, 0.78, 0.72] });
/** a hash of integers to [0, 1) @param {number} a @param {number} b */
const hh = (a, b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;
const TAU = Math.PI * 2;

/** @typedef {[number, number, number]} V3 @typedef {{ a: V3, b: V3, ra: number, rb: number }} Limb from a to b, how thick at each; from the tree's own foot
 * @typedef {{ x: number, y: number, z0: number, z1: number, w: number, art: 'pad' | 'spray' | 'tuft' | 'frond' | 'palm' | 'shelf' | 'fine' | 'curtain', dark?: boolean }} Pad a bough's leaves: its middle, foot and top, half its width */

/** Whether something as wide as w each way, x, y from a tree's foot, is all clear of the width the course is run over: right about its trunk, or on the side
 * away from it (t.way, chase.js roomOf) @param {import('./lidar.js').TreeIn} t @param {number} x @param {number} y @param {number} w */
export const clearOf = (t, x, y, w) => { const a = t.way; return !a || Math.hypot(x, y) + w <= a[5] || x * a[0] + y * a[1] + w <= a[2] - a[3]; };
/** how high what isn't clear of it begins: over the runners' heads @param {import('./lidar.js').TreeIn} t */
export const HEADS = (t) => t.way?.[6] ?? 0;
/** leaves over the course and lower than the runners' heads: lifted over them where they reach high enough, else drawn in to the tree
 * @template {{ x: number, y: number, z0: number, z1: number, w: number }} T @param {import('./lidar.js').TreeIn} t @param {T} p @param {boolean} [inward] a bough of a tree that has them to the ground: rather in than up @returns {T} */
export function overHeads(t, p, inward = false) {
  const up = HEADS(t); if (p.z0 >= up || clearOf(t, p.x, p.y, p.w)) return p;
  const a = /** @type {number[]} */ (t.way), h = p.z1 - p.z0, room = a[5];
  if (t.shrub || (inward && room > p.w * 0.6) || p.z1 < up + Math.min(1, h * 0.5)) {
    const w = Math.min(p.w, Math.max(0.12, room * 0.8)), d = Math.hypot(p.x, p.y) || 1, k = Math.min(1, Math.max(0, room - w) / d);
    p.x *= k; p.y *= k; p.z1 = p.z0 + h * Math.max(0.55, w / p.w); p.w = w;
  } else { p.z0 = up; p.z1 = Math.max(p.z1, up + h * 0.6); }
  return p;
}
/** wood from a to b, bent up beside its trunk where straight it was at the runners' height over the course @param {import('./lidar.js').TreeIn} t @param {V3} a @param {V3} b @param {number} r how thick @returns {V3[]} */
export function woodOver(t, a, b, r) {
  if (!t.way) return [a, b];
  const up = HEADS(t) + r * 1.3 + 0.1, bad = (/** @type {number[]} */ q) => q[2] < up && !clearOf(t, q[0], q[1], r + 0.1), lift = (/** @type {V3} */ q) => /** @type {V3} */ (bad(q) ? [q[0], q[1], up] : q);
  a = lift(a); b = lift(b);
  for (let i = 1; i < 12; i++) {
    const f = i / 12;
    if (!bad([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f])) continue;
    const lo = a[2] < up ? a : b, hi = lo === a ? b : a, A = up + 0.05; // (its low end is by the trunk: up from there, and then out)
    const m = /** @type {V3} */ ([lo[0] + (hi[0] - lo[0]) * 0.04, lo[1] + (hi[1] - lo[1]) * 0.04, A]);
    return hi[2] < A ? [a, /** @type {V3} */ ([m[0], m[1], A]), /** @type {V3} */ ([hi[0], hi[1], A])] : [a, m, b];
  }
  return [a, b];
}

/** half how wide a palm's head is @param {import('./lidar.js').TreeIn} t */
const palmHead = (t) => Math.min(Math.max(...t.r, 1.8), 3.4);
/** @param {import('./lidar.js').TreeIn} t @param {number} k its number @returns {{ trunk: [number, number, number, number][], limbs: Limb[], pads: Pad[] }} trunk: one piece from its roots up, x, y, z and how thick */
export function grow(t, k) {
  let c = 0;
  const R = () => hh(7001 + c++, k), H = Math.max(t.h, 3), r = Math.max(...t.r, 0.8), way = t.way;
  /** @type {Limb[]} */ const limbs = [];
  /** @type {Pad[]} */ const pads = [];
  /** @type {[number, number, number, number][]} */ const trunk = [];
  const limb = (/** @type {V3} */ a, /** @type {V3} */ b, /** @type {number} */ ra, /** @type {number} */ rb) => { const L = woodOver(t, a, b, ra); L.slice(1).forEach((q, i) => limbs.push({ a: L[i], b: q, ra: i ? (ra + rb) / 2 : ra, rb: i + 2 < L.length ? (ra + rb) / 2 : rb })); };
  /** how far from the course's edge @param {number} x @param {number} y */
  const off = (x, y) => (way ? Math.abs(x * way[0] + y * way[1] - way[2]) - way[3] : 99);
  /** no leaf hangs lower than this there: over the path, as high as the scan has them @param {number} x @param {number} y @param {number} w */
  const low = (x, y, w) => { const o = way ? off(x, y) - w * 0.8 : 99; return o < 0.6 ? /** @type {number[]} */ (way)[4] : o < 2.2 ? Math.max(0.1, /** @type {number[]} */ (way)[4] * (1.27 - o * 0.45)) : 0.1; };
  const pad = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ top, /** @type {number} */ w, /** @type {number} */ tall, /** @type {Pad['art']} */ art = 'pad', dark = false) => {
    let h = w * tall, z0 = top - h; const lo = low(x, y, w);
    if (z0 < lo) { z0 = lo; h = Math.max(h * 0.85, Math.min(h, top - lo)); }
    const p = overHeads(t, { x, y, z0, z1: z0 + h, w, art, dark }, art === 'frond' || art === 'shelf'); pads.push(p); return p;
  };
  // from under the ground (deep enough for its low side on a slope) wide at the roots, narrowing the whole way to where it parts, and closed over there inside its limbs
  const foot = (/** @type {V3} */ to, /** @type {number} */ tw, /** @type {number} */ up, more = 0) => {
    const at = (/** @type {number} */ z, /** @type {number} */ r) => { const f = Math.max(0, z) / to[2]; trunk.push([to[0] * f, to[1] * f, z, r * tw]); }, fl = Math.min(1, to[2] * 0.4);
    at(-1.3, 2.1); at(0.02, 1.72); at(0.22 * fl, 1.38); at(0.6 * fl, 1.14); at(1.15 * fl, 1.02); at(to[2], up); if (!more) at(to[2] + tw * 0.8, up * 0.3);
  };
  const K = t.kind;
  if (K === KIND.live || K === KIND.field) {
    // wide and low: trunks leaning apart from the ground, limbs far out and nearly level, a dome of leaves on the outside of it, dark and open inside
    const live = K === KIND.live, S = r * 1.02, tw = live ? Math.min(0.42, 0.1 + H * 0.028) : Math.min(0.6, 0.12 + H * 0.024), zf = live ? Math.min(1.5, H * 0.17) : H * 0.26, n = live ? 2 + (R() < 0.55 ? 1 : 0) : 3;
    const a0 = way && t.over ? Math.atan2(way[1], way[0]) + (R() - 0.5) * 0.5 : R() * TAU, B = (R() - 0.5) * 0.12 * H, bow = way ? Math.max(-way[5] * 0.4, Math.min(way[5] * 0.4, B)) : B;
    /** @type {V3} */ const F = [Math.cos(a0) * bow, Math.sin(a0) * bow, zf]; foot(F, tw, 0.95);
    /** @type {{ az: number, at: V3 }[]} */ const stems = [];
    for (let i = 0; i < n; i++) {
      const az = a0 + (i / n) * TAU + (R() - 0.5) * 0.6, d = S * (0.26 + R() * 0.12), z = H * (0.5 + R() * 0.08);
      /** @type {V3} */ const m = [F[0] + Math.cos(az) * d * 0.45, F[1] + Math.sin(az) * d * 0.45, zf + (z - zf) * 0.62], /** @type {V3} */ e = [F[0] + Math.cos(az) * d, F[1] + Math.sin(az) * d, z];
      for (const q of [m, e]) q[2] = Math.max(q[2], off(q[0], q[1]) < 0.6 ? low(q[0], q[1], 0) + 0.3 : 0);
      limb([F[0] * 0.8, F[1] * 0.8, F[2] - tw * 1.1], m, tw * 0.8, tw * 0.6); limb(m, e, tw * 0.6, tw * 0.45); stems.push({ az, at: e });
    }
    const reach = (/** @type {Pad} */ p, /** @type {number} */ az, /** @type {number} */ thick) => { // a limb to a bough: out and up, then level into its leaves
      const s = stems.reduce((q, v) => (Math.cos(v.az - az) > Math.cos(q.az - az) ? v : q)), e = /** @type {V3} */ ([p.x * 0.96, p.y * 0.96, p.z0 + (p.z1 - p.z0) * 0.34]), f = 0.5 + R() * 0.15;
      const m = /** @type {V3} */ ([s.at[0] + (e[0] - s.at[0]) * f, s.at[1] + (e[1] - s.at[1]) * f + (R() - 0.5) * 0.5, Math.max(low(s.at[0] + (e[0] - s.at[0]) * f, s.at[1] + (e[1] - s.at[1]) * f, 0) + 0.15, s.at[2] + (e[2] - s.at[2]) * f + H * 0.07)]);
      limb(s.at, m, tw * thick, tw * thick * 0.7); limb(m, e, tw * thick * 0.7, 0.05);
    };
    for (const [d, m, top, w] of /** @type {[number, number, number, number][]} */ ([[0.8, 13, 0.7, 0.25], [0.52, 9, 0.93, 0.27], [0.22, 4, 1.05, 0.28]])) {
      const b0 = R() * TAU;
      for (let i = 0; i < m; i++) {
        const az = b0 + (i / m) * TAU + (R() - 0.5) * 0.35, D = S * d * (0.92 + R() * 0.16), p = pad(Math.cos(az) * D, Math.sin(az) * D, H * top * (0.92 + R() * 0.16), S * w * (0.88 + R() * 0.26), Math.max(1.5, Math.min(1.95, (H * 0.6) / (S * w))));
        if (d > 0.6 || (d > 0.3 && i & 1)) reach(p, az, d > 0.6 ? 0.42 : 0.34);
      }
    }
    // (away from the path its skirt comes down near the ground)
    if (live) for (let i = 0, b0 = R() * TAU; i < 11; i++) {
      const az = b0 + (i / 11) * TAU, D = S * 0.86, x = Math.cos(az) * D, y = Math.sin(az) * D, w = S * 0.25 * (0.85 + R() * 0.3);
      if (off(x, y) - w > 1.4 && R() < 0.8) pad(x, y, H * (0.4 + R() * 0.12), w, 1.8);
    }
    // its inside, from under it: the shade
    for (let i = 0, b0 = R() * TAU; i < 8; i++) { const az = b0 + (i / 8) * TAU, D = S * (i & 1 ? 0.28 : 0.56), w = S * 0.26; pad(Math.cos(az) * D, Math.sin(az) * D, H * (i & 1 ? 0.8 : 0.7), w, Math.max(0.9, Math.min(1.4, (H * 0.36) / w)), 'pad', true); }
  } else if (K === KIND.tall) {
    // a tree of the woods: a straight trunk, its limbs going up from high on it, the leaves a loose oval up in the light
    const base = Math.max(H * 0.3, Math.min(t.base, H * 0.62)), CH = H - base, S = Math.max(r, CH * 0.3), tw = Math.min(0.5, 0.09 + H * 0.013), lean = (R() - 0.5) * 0.06 * H, a0 = R() * TAU;
    const X = Math.cos(a0) * lean, Y = Math.sin(a0) * lean, zf = base + CH * 0.12; foot([X, Y, zf], tw, 0.75, 1); trunk.push([X * 1.4, Y * 1.4, base + CH * 0.72, tw * 0.25]);
    for (const [f, d, m, w, dark] of /** @type {[number, number, number, number, boolean?][]} */ ([[0.34, 0.7, 6, 0.36], [0.64, 0.66, 6, 0.38], [0.9, 0.4, 4, 0.38], [1.03, 0, 1, 0.36], [0.36, 0.3, 2, 0.38, true]])) {
      const b0 = R() * TAU;
      for (let i = 0; i < m; i++) {
        const az = b0 + (i / m) * TAU + (R() - 0.5) * 0.5, D = S * d * (0.85 + R() * 0.3), hi = S * w * (0.88 + R() * 0.24), p = pad(X + Math.cos(az) * D, Y + Math.sin(az) * D, base + CH * f * (0.95 + R() * 0.12), hi, Math.min(1.85, Math.max(1.2, (CH * 0.45) / hi)), 'pad', !!dark);
        if (!dark && f < 0.8 && i % 2 === 0) { const z = zf + CH * (f - 0.34) * 0.5; limb([X, Y, z], [p.x * 0.55 + X * 0.45, p.y * 0.55 + Y * 0.45, z + (p.z0 - z) * 0.62 + CH * 0.06], tw * 0.4, tw * 0.26); limb([p.x * 0.55 + X * 0.45, p.y * 0.55 + Y * 0.45, z + (p.z0 - z) * 0.62 + CH * 0.06], [p.x, p.y, (p.z0 + p.z1) / 2], tw * 0.26, 0.05); }
      }
    }
  } else if (K === KIND.gum) {
    // blue gum: pale trunks parting low and going up a long way, leaves in hanging bunches at the ends of them, sky between
    const S = Math.max(Math.min(r, H * 0.32), H * 0.15), tw = Math.min(0.75, 0.12 + H * 0.02), zf = H * (0.14 + R() * 0.14), n = 2 + Math.floor(R() * 2.4), a0 = R() * TAU; foot([(R() - 0.5) * 0.3, (R() - 0.5) * 0.3, zf], tw, 0.9);
    for (let i = 0; i < n; i++) {
      const az = a0 + (i / n) * TAU + (R() - 0.5) * 0.7, d = S * (0.36 + R() * 0.2), top = H * (0.78 + R() * 0.16), /** @type {V3} */ m = [Math.cos(az) * d * 0.55, Math.sin(az) * d * 0.55, zf + (top - zf) * 0.5], /** @type {V3} */ e = [Math.cos(az) * d, Math.sin(az) * d, top];
      limb([0, 0, zf - tw * 1.2], m, tw * 0.74, tw * 0.42); limb(m, e, tw * 0.42, tw * 0.14);
      for (let j = 0, q = 5; j < q; j++) {
        const f = j / (q - 1), z = H * (0.48 + f * 0.4), u = (z - m[2]) / (e[2] - m[2]), b = az + (j & 1 ? 1 : -1) * (0.5 + R() * 0.8), l = S * (0.34 + R() * 0.3) * (1 - f * 0.45), from = /** @type {V3} */ (u < 0 ? [m[0] * (z / m[2]), m[1] * (z / m[2]), z] : [m[0] + (e[0] - m[0]) * u, m[1] + (e[1] - m[1]) * u, z]), w = S * (0.27 + R() * 0.1);
        const p = pad(from[0] + Math.cos(b) * l, from[1] + Math.sin(b) * l, z + H * 0.1, w, 1.25, 'spray'); limb(from, [p.x, p.y, p.z0 + (p.z1 - p.z0) * 0.8], tw * 0.16, 0.05);
      }
      pad(e[0], e[1], H * (0.95 + R() * 0.07), S * 0.36, 1.2, 'spray');
    }
  } else if (K === KIND.tallpine) {
    // an old pine: a straight bare trunk, short crooked limbs, needles in bunches at their ends, a rounded ragged top
    const base = Math.max(H * 0.36, Math.min(t.base, H * 0.62)), CH = H - base, S = Math.max(Math.min(r, H * 0.22), H * 0.14), tw = Math.min(0.5, 0.1 + H * 0.013), a0 = R() * TAU; foot([0, 0, base], tw, 0.8, 1); trunk.push([0, 0, H * 0.96, 0.07]);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const f = i / n, az = a0 + i * 2.4 + (R() - 0.5) * 0.7, d = S * (0.3 + 0.5 * Math.sin((0.22 + f * 0.7) * Math.PI)) * (0.6 + R() * 0.4), z = base + CH * (f * 0.9 + 0.03), w = S * (0.6 - f * 0.12) * (0.8 + R() * 0.35), p = pad(Math.cos(az) * d, Math.sin(az) * d, z + CH * 0.16, w, 1.45, 'tuft');
      limb([0, 0, z - CH * 0.03], [p.x, p.y, p.z0 + (p.z1 - p.z0) * 0.4], tw * 0.24, 0.05);
    }
    pad(0, 0, H * 1.01, S * 0.55, 1.6, 'tuft');
  } else if (K === KIND.fir) {
    // a Douglas fir or a spruce: one straight trunk to its point, boughs all around it in uneven tiers, hanging, the lowest the longest; by a wood's inside bare below
    const base = Math.max(way ? 0.6 : 0.3, Math.min(t.base * 0.8, H * 0.34)), CH = H - base, S = Math.min(Math.max(r, H * 0.16), H * 0.22), tw = Math.min(0.55, 0.08 + H * 0.013), a0 = R() * TAU; foot([0, 0, base], tw, 0.85, 1); trunk.push([0, 0, H * 0.93, 0.05]);
    for (let f = 0.02, i = 0; f < 0.9; i++) {
      const W = S * (1 - f) ** 0.8, m = f < 0.35 ? 5 : f < 0.7 ? 4 : 3;
      for (let j = 0; j < m; j++) {
        const az = a0 + i * 1.1 + (j / m) * TAU + (R() - 0.5) * 0.5, l = W * (0.82 + R() * 0.34), w = Math.max(0.35, l * (0.5 + (m === 3 ? 0.12 : 0))), z = base + CH * (f + (R() - 0.5) * 0.05), l0 = l * 0.56; pad(Math.cos(az) * l0, Math.sin(az) * l0, z + w * 1.05, w, 1.5, 'frond');
      }
      if (f < 0.6) pad(0, 0, base + CH * f + W * 0.62, W * 0.5, 1.1, 'frond', true);
      f += 0.1 * (0.85 + R() * 0.3);
    }
    pad(0, 0, H * 1.01, S * 0.24, 3.2, 'frond');
  } else if (K === KIND.cypress) {
    // Monterey cypress and pine: a stout trunk parting into a few bare gray limbs, flat plates of leaves on top, widest up there
    const S = Math.max(Math.min(r, H * 0.42), H * 0.2), tw = Math.min(0.8, 0.14 + H * 0.022), zf = H * (0.2 + R() * 0.16), n = 3, a0 = R() * TAU, wind = 0.12 * S; foot([wind * 0.4, 0, zf], tw, 0.85);
    for (let i = 0; i < n; i++) {
      const az = a0 + (i / n) * TAU + (R() - 0.5) * 0.7, d = S * (0.3 + R() * 0.2), top = H * (0.72 + R() * 0.12), /** @type {V3} */ e = [wind + Math.cos(az) * d, Math.sin(az) * d, top]; limb([wind * 0.36, 0, zf - tw * 1.1], e, tw * 0.7, tw * 0.3);
      for (let j = 0; j < 4; j++) {
        const f = j / 3, b = az + (j - 1.5) * 0.62 + (R() - 0.5) * 0.4, D = S * (0.86 - (j % 2) * 0.36) * (0.85 + R() * 0.25), p = pad(wind + Math.cos(b) * D, Math.sin(b) * D, H * (0.72 + (1 - D / S) * 0.26 + R() * 0.08 - (f === 1 ? 0.12 : 0)), S * (0.36 + R() * 0.08), 0.95, 'tuft');
        const g = 0.55 + R() * 0.3; limb([wind * 0.4 + (e[0] - wind * 0.4) * g, e[1] * g, zf + (top - zf) * g], [p.x, p.y, p.z0 + (p.z1 - p.z0) * 0.35], tw * 0.26, 0.06);
      }
    }
    pad(wind, 0, H * 1.0, S * 0.44, 0.7, 'tuft'); pad(wind, 0, H * 0.84, S * 0.5, 0.6, 'tuft', true);
  } else if (K === KIND.whitepine) {
    // a white pine: a straight trunk a long way up, limbs level in rings with air between them, a flat soft plume along each, one side longer than the other, the top broken
    const base = Math.max(H * 0.2, Math.min(t.base, H * 0.55)), CH = H - base, S = Math.max(Math.min(r, H * 0.26), H * 0.17), tw = Math.min(0.55, 0.1 + H * 0.014), a0 = R() * TAU, lee = R() * TAU; foot([0, 0, base], tw, 0.8, 1); trunk.push([0, 0, H * 0.95, 0.06]);
    const rings = Math.max(4, Math.min(7, Math.round(CH / 2.6)));
    for (let i = 0; i < rings; i++) {
      const f = i / rings, m = f < 0.7 ? 4 : 3, W = S * (f < 0.15 ? 0.8 : 1 - f * 0.55);
      for (let j = 0; j < m; j++) {
        const az = a0 + i * 0.9 + (j / m) * TAU + (R() - 0.5) * 0.5, l = W * (0.55 + 0.17 * Math.cos(az - lee)) * (0.85 + R() * 0.3), w = W * (0.42 + R() * 0.12), z = base + CH * (f + 0.05 + (R() - 0.5) * 0.05), p = pad(Math.cos(az) * l, Math.sin(az) * l, z + w * 0.85, w, 1.05, 'shelf');
        limb([0, 0, z - l * 0.08], [p.x * 1.15, p.y * 1.15, p.z0 + (p.z1 - p.z0) * 0.42], tw * 0.22, 0.04);
      }
      if (f > 0.1) pad(0, 0, base + CH * (f + 0.1), W * 0.42, 1, 'shelf', true);
    }
    pad(0, 0, H * 1.01, S * 0.36, 1.25, 'shelf');
  } else if (K === KIND.redwood) {
    // a coast redwood: a great trunk, wide at its roots, straight to its point, a narrow crown of short drooping boughs from high on it
    const base = Math.max(H * 0.24, Math.min(t.base, H * 0.55)), CH = H - base, S = Math.max(Math.min(r, H * 0.15), H * 0.095), tw = Math.min(1.1, 0.12 + H * 0.015), a0 = R() * TAU; foot([0, 0, base], tw, 0.72, 1); trunk.push([0, 0, H * 0.95, 0.06]);
    for (let f = 0, i = 0; f < 0.92; i++) {
      const W = S * (f < 0.1 ? 0.75 : (1 - f) ** 0.55), m = f < 0.6 ? 4 : 3;
      for (let j = 0; j < m; j++) { const az = a0 + i * 0.9 + (j / m) * TAU + (R() - 0.5) * 0.6, l = W * (0.5 + R() * 0.22), w = Math.max(0.4, W * (0.5 + R() * 0.12)); pad(Math.cos(az) * l, Math.sin(az) * l, base + CH * (f + (R() - 0.5) * 0.04) + w * 0.9, w, 1.45, 'frond'); }
      f += 0.105 * (0.85 + R() * 0.3);
    }
    pad(0, 0, H * 1.01, S * 0.3, 3, 'frond');
  } else if (K === KIND.palm) {
    // a palm: one bare trunk, hardly thinner at the top, a little bowed, and a head of fronds
    const S = palmHead(t), tw = 0.2, b = (R() - 0.5) * 0.08 * H, z = H - S * 0.6;
    for (const [f, w] of [[-1.3 / z, 1.5], [0.02 / z, 1.45], [0.5 / z, 1.1], [0.35, 0.95], [0.7, 0.88], [1, 0.85]]) trunk.push([b * Math.max(0, f) ** 2, 0, f * z, tw * w]);
    for (let i = 0; i < 3; i++) { const a = R() * TAU, d = i ? S * 0.14 : 0; pad(b + Math.cos(a) * d, Math.sin(a) * d, H + S * (0.4 - i * 0.12), S * (1 - i * 0.08), 2, 'palm', i === 2); }
  } else if (K === KIND.willow) {
    // a weeping willow: a short thick trunk, limbs up and out, a round top, and strands hanging from all around it nearly to the ground, but over the path
    const S = Math.max(r, H * 0.36), tw = Math.min(0.7, 0.14 + H * 0.028), zf = H * (0.2 + R() * 0.06), a0 = R() * TAU, n = 4; foot([0, 0, zf], tw, 0.95);
    for (let i = 0; i < n; i++) { const az = a0 + (i / n) * TAU + (R() - 0.5) * 0.5, d = S * 0.5; limb([0, 0, zf - tw], [Math.cos(az) * d, Math.sin(az) * d, H * 0.72], tw * 0.6, tw * 0.2); }
    for (const [d, m, top, w, tall] of [[0.76, 11, 0.8, 0.23, 2.9], [0.45, 7, 0.95, 0.25, 2.7], [0.05, 2, 1.02, 0.34, 1.6]]) for (let i = 0, b0 = R() * TAU; i < m; i++) {
      const az = b0 + (i / m) * TAU + (R() - 0.5) * 0.4, D = S * d * (0.9 + R() * 0.2), W = S * w * (0.9 + R() * 0.25), up = H * top * (0.93 + R() * 0.12);
      pad(Math.cos(az) * D, Math.sin(az) * D, up, W, Math.min(tall, (up - H * 0.07) / W), 'curtain');
    }
    for (let i = 0, b0 = R() * TAU; i < 5; i++) { const az = b0 + (i / 5) * TAU; pad(Math.cos(az) * S * 0.36, Math.sin(az) * S * 0.36, H * 0.82, S * 0.27, 1.5, 'curtain', true); }
  } else if (K === KIND.birch) {
    // a birch: one to three thin white trunks from one root, leaning apart, thin limbs going up, small leaves in a loose narrow crown
    const base = Math.max(H * 0.22, Math.min(t.base, H * 0.5)), S = Math.max(Math.min(r, H * 0.26), H * 0.15), tw = Math.min(0.18, 0.05 + H * 0.006), n = 1 + Math.floor(R() * 2.6), a0 = R() * TAU, zf = n > 1 ? 0.5 : base; foot([0, 0, zf], tw * (n > 1 ? 1.35 : 1), 0.9, 1);
    if (n < 2) trunk.push([0, 0, H * 0.92, 0.04]);
    for (let i = 0; i < n; i++) {
      const az = a0 + (i / n) * TAU, d = n > 1 ? S * 0.5 : 0, /** @type {V3} */ e = [Math.cos(az) * d, Math.sin(az) * d, H * (0.9 - i * 0.05)]; if (n > 1) limb([0, 0, zf - 0.2], e, tw * 0.95, 0.05);
      const q = n > 1 ? 6 : 11;
      for (let j = 0; j < q; j++) {
        const f = j / (q - 1), z = base + (H - base) * (0.1 + f * 0.72), g = z / e[2], b = az + j * 2.4 + (R() - 0.5) * 0.6, l = S * (0.62 - f * 0.34) * (0.7 + R() * 0.5), p = pad(e[0] * g + Math.cos(b) * l, e[1] * g + Math.sin(b) * l, z + S * 0.42, S * (0.44 - f * 0.1), 1.35, 'fine');
        limb([e[0] * g, e[1] * g, z - l * 0.5], [p.x, p.y, (p.z0 + p.z1) / 2], tw * 0.3, 0.03);
      }
      pad(e[0], e[1], H * (1.01 - i * 0.05), S * 0.34, 1.5, 'fine');
    }
  }
  // (its trunk clear of the width they run over: straighter up, and its roots no wider than there is room for)
  if (way) {
    const up = HEADS(t); let k = 1;
    for (const [x, y, z, w] of trunk) if (z < up && !clearOf(t, x, y, w * 1.2)) k = Math.min(k, way[5] / (Math.hypot(x, y) + w * 1.2));
    if (k < 1) for (const q of trunk) if (q[2] < up + 0.5) { q[0] *= k; q[1] *= k; q[3] *= k; }
  }
  return { trunk, limbs, pads };
}
/** the kinds grown so by the course (the others are one picture: a fir is a cone) */
export const GROWN = new Set([KIND.live, KIND.tallpine, KIND.gum, KIND.cypress, KIND.fir, KIND.tall, KIND.field, KIND.whitepine, KIND.redwood, KIND.palm, KIND.willow, KIND.birch]);
