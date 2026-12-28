// The leaves of the 3D trees (lidar.js has their wood): every crown a picture out of brushArt.js, a leaf at a time, standing in the
// measured crown's place and turned to the lens. It is the one picture from first sight to the moment it is passed: nothing is changed for
// anything else as the lens comes up to it, it only gets bigger.

import { AH, ART, AW, SH, SW } from './brushArt.js';
import { BV } from './undergrowth.js';

/** what a corner's last byte says of a crown's picture (chaseGL.js VS_B; a plant's is 200): a crown; one of several side by side, which has no trunk of its own; a bare tree, its wood its own color */
export const CROWN = 230, SIDE = 231, BARE = 241;

/** what each kind's pictures fill of their cells: first column, last, first row, last (tests/crowns.test.js) */
export const FILLS = /** @type {Record<string, [number, number, number, number]>} */ ({ bush: [1, 63, 0, 64], twigs: [0, 64, 0, 64], clump: [0, 64, 4, 60], needles: [0, 64, 0, 64],
  round: [0, 128, 0, 128], birch: [10, 118, 0, 128], wide: [0, 128, 0, 128], pine: [4, 124, 0, 256], bare: [0, 64, 0, 128] });

/** a hash of integers to [0, 1) @param {number} a @param {number} b */
const hh = (a, b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;

/** how high up a tree's crown starts @param {import('./lidar.js').TreeIn} t */
export const footOf = (t) => { const H = Math.max(t.h, 3); return Math.min(Math.max(t.base, 1.2), H * (t.pruned ? 0.85 : 0.6)); };
/** the most a tree leans, twice over */ const LEAN = 0.09;
/** how far a tree leans, to the side for every meter up: its crown is over its trunk's top @param {number} k its number (lidar.js treeNo) @param {import('./lidar.js').TreeIn} t @returns {[number, number]} */
export const leanOf = (k, t) => { const m = t.leafy < 0.6 && !t.oak ? 0 : t.pruned ? LEAN / 2 : LEAN; return [(hh(k, 11) - 0.5) * m, (hh(k, 12) - 0.5) * m]; };
/** a tree's crown as it is drawn: where it starts, how high it is, how wide half of it @param {import('./lidar.js').TreeIn} t @returns {[number, number, number]} */
function shape(t) {
  const H = Math.max(t.h, 3), base = footOf(t), CH = H - base, r = Math.max(...t.r, 0.6);
  if (t.pruned && t.kind !== 2) return [base, CH, Math.max(0.6, r - base * LEAN * 0.36)]; // (as wide as it was cut, however it leans)
  // (never much slimmer than it is tall: the laser cuts a wood's crowns up where they meet)
  return [base, CH, t.kind === 2 ? Math.max(r, CH * 0.2) : t.kind === 3 ? Math.max(Math.min(r, CH * 0.4), CH * 0.3) * 1.5 : Math.max(r * 1.08, CH * 0.42)];
}
/** how wide a picture may be drawn for how high it is @param {number} CH @param {number} own as it was painted */
const widest = (CH, own) => (CH * own * 1.25) / 2;
/** half how thick a tree in leaf is where its crown starts: as thick as the trunk in its picture (brushArt.js trees) @param {import('./lidar.js').TreeIn} t */
export function stemOf(t) {
  const [, CH, w] = shape(t), pine = t.kind === 2, most = widest(CH, pine ? 0.47 : 1);
  return Math.max(0.07, (w <= most ? w : Math.max(most * 0.92, w * 0.06)) * (pine ? 4 : t.kind === 3 ? 5 : t.kind === 1 ? 9 : 7) / 128);
}
/**
 * The trees' leaves (corners as undergrowth.js has its plants'), gathered by squares of land.
 * @param {import('./lidar.js').TreeIn[]} trees @param {(x: number, y: number) => number} no a tree's number (lidar.js treeNo)
 * @returns {{ V: Float32Array, I: Uint32Array, P: Float32Array, near: Float32Array }} P, near: its pieces (Mesh.parts, nears)
 */
export function crownCards(trees, no) {
  const SQ = 48;
  /** each picture: x, y, z of its foot, half its width (less than 0: mirrored), its foot and top over that, its cell, r, g, b, what it is @type {Map<number, number[]>} */ const sq = new Map();
  let n = 0;
  /** @param {import('./lidar.js').TreeIn} t @param {number} kind @param {number} N */
  const put = (t, kind, N, x = 0, y = 0, z = 0, w = 1, z0 = 0, z1 = 1, cell = 0, k = 1) => {
    const key = Math.floor(t.x / SQ) * 65536 + Math.floor(t.y / SQ);
    let L = sq.get(key);
    if (!L) sq.set(key, (L = []));
    L.push(t.x + x, t.y + y, z, N & 1 ? w : -w, z0, z1, cell, t.col[0] * k, t.col[1] * k, t.col[2] * k, kind); n++;
  };
  /** pictures side by side over a crown as wide as w each way and h high, each as wide for its height as it was painted (one drawn out wide was smeared
   * into bars): where each is from the middle, how wide half of it, how high of h (lower toward its edge: a flat top was a hedge in the air). @param {number} k @param {number} w @param {number} h @param {number} own how wide it is painted, of its height @returns {number[][]} */
  const abreast = (k, w, h, own) => {
    const most = widest(h, own);
    if (w <= most) return [[0, 0, w, 1]];
    const s = Math.max(most * 0.92, w * 0.06), out = /** @type {number[][]} */ ([]);
    let ring = w - s;
    for (; ring > s * 0.4; ring -= s * 1.5) { // (rings of them, the outermost first)
      const n = Math.max(2, Math.round((ring * 6.2832) / (s * 1.45))), a0 = hh(k, 45 + out.length) * 6.2832;
      for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.2832; const q = (1 - 0.3 * (ring / w) ** 2) * (0.84 + hh(k, 100 + out.length) * 0.24); out.push([Math.cos(a) * ring, Math.sin(a) * ring, s * Math.min(1, q * 1.1), q]); }
    }
    if (ring > -s * 0.9) out.push([0, 0, s, 1]);
    return out;
  };
  const cellOf = (/** @type {number[]} */ [c, r, m, , wide = 1], /** @type {number} */ u) => r * (AW / SW) + c + Math.floor(u * m) * wide;
  for (const t of trees) {
    if (!t.h) continue; // (a pole the laser took for a tree)
    const k = no(t.x, t.y), u = (/** @type {number} */ q) => hh(k, q);
    if (t.shrub) { // several bushes in one another
      const rr = Math.max(...t.r, 0.6), H = Math.max(t.h, 0.6), m = t.near ? 2 + Math.min(3, Math.floor(rr / 0.9)) : rr > 1.6 ? 2 : 1;
      for (let i = 0; i < m; i++) {
        const a = u(60 + i) * 6.2832, d = i ? rr * (0.35 + 0.35 * u(70 + i)) : 0, h = H * (i ? 0.75 + 0.45 * u(80 + i) : 1.15) * 1.25;
        abreast(k + i, Math.max(h * 0.5, (m > 1 ? 0.75 : 1.15) * rr), h, 1).forEach(([x, y, s, q], j) => put(t, CROWN, k + i + j, Math.cos(a) * d + x, Math.sin(a) * d + y, t.z - 0.12 - (d + Math.hypot(x, y)) * 0.1, s, 0, h * q, cellOf(ART.bush, u(90 + i + j)), 0.88 + 0.24 * u(95 + i + j)));
      }
      continue;
    }
    const [base, CH, w] = shape(t);
    if (t.leafy < 0.6 && !t.oak) { // bare: its limbs, or near a few sprays of twigs on those drawn (lidar.js)
      const wide = 2 * w > 0.75 * (base + CH); // (a broad one: sprays of limbs on the trunk lidar.js gives it)
      if (wide) abreast(k, w, base * 0.4 + CH, 1).forEach(([x, y, s], j) => put(t, BARE, k + j, x, y, t.z, s, base * 0.6, base + CH, cellOf(ART.twigs, u(21 + j))));
      else put(t, BARE, k, 0, 0, t.z, Math.max(w, 1), 0, base + CH, cellOf(ART.bare, u(21)));
      continue;
    }
    const pine = t.kind === 2, art = pine ? ART.pine : t.kind === 3 ? ART.birch : t.kind === 1 ? ART.wide : ART.round;
    const [lx, ly] = leanOf(k, t);
    abreast(k, w, CH, pine ? 0.47 : 1).forEach(([x, y, s, q], j) => {
      put(t, x || y ? SIDE : CROWN, k + j, x + lx * base, y + ly * base, t.z, s, base - (t.over || t.pruned ? 0 : CH * 0.03), base + CH * q, cellOf(art, u(21 + j)), 1);
    });
  }
  const V = new Float32Array(n * 4 * BV), U8 = new Uint8Array(V.buffer), U16 = new Uint16Array(V.buffer), I16 = new Int16Array(V.buffer), I = new Uint32Array(n * 6);
  const P = new Float32Array(sq.size * 8), near = new Float32Array(sq.size), kinds = Object.entries(ART);
  let v = 0, i = 0, p = 0;
  for (const L of sq.values()) {
    const i0 = i, B = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let o = 0; o < L.length; o += 11) {
      const w = L[o + 3], z = L[o + 2], z0 = L[o + 4], z1 = L[o + 5], cell = L[o + 6], col = cell % (AW / SW), row = Math.floor(cell / (AW / SW));
      const [name, [, , , tall, wide = 1]] = /** @type {[string, number[]]} */ (kinds.find(([, [c, r, m, , wide = 1]]) => r === row && col >= c && col < c + m * wide)), [left, right, top, foot] = FILLS[name], H = tall * SH;
      for (let q = 0; q < 4; q++) {
        const px = q & 1 ? right : left, py = q >> 1 ? top : foot, e = (v + q) * BV;
        V[e] = L[o]; V[e + 1] = L[o + 1]; V[e + 2] = z;
        for (let c = 0; c < 3; c++) U8[e * 4 + 12 + c] = Math.min(255, L[o + 7 + c] * 255);
        U8[e * 4 + 15] = L[o + 10];
        U16[e * 2 + 8] = Math.round(((col * SW + px) / AW) * 65535); U16[e * 2 + 9] = Math.round(((row * SH + py) / AH) * 65535);
        I16[e * 2 + 10] = Math.round(((px / (SW * wide)) * 2 - 1) * w * 100); I16[e * 2 + 11] = Math.round((z0 + (z1 - z0) * (1 - py / H)) * 100); I16[e * 2 + 12] = Math.round((z0 + z1) * 50); I16[e * 2 + 13] = Math.round((z1 - z0) * 100); // (its middle, which it is placed by, and how high it is)
      }
      I.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i); v += 4; i += 6;
      const W = Math.abs(w);
      B[0] = Math.min(B[0], L[o] - W); B[1] = Math.min(B[1], L[o + 1] - W); B[2] = Math.min(B[2], z + z0); B[3] = Math.max(B[3], L[o] + W); B[4] = Math.max(B[4], L[o + 1] + W); B[5] = Math.max(B[5], z + z1);
    }
    P.set([i0, i - i0, ...B], p * 8); near[p++] = 9999;
  }
  return { V, I, P, near };
}
