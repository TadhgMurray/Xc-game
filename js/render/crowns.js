// The leaves of the 3D trees (lidar.js has their wood): every crown a picture out of brushArt.js, a leaf at a time, standing in the
// measured crown's place and turned to the lens. It is the one picture from first sight to the moment it is passed: nothing is changed for
// anything else as the lens comes up to it, it only gets bigger.

import { AH, ART, AW, SH, SW } from './brushArt.js';
import { GROWN, HEADS, KIND, clearOf, grow, overHeads } from './treeShapes.js';
import { BV } from './undergrowth.js';

/** what a corner's last byte says of a crown's picture (chaseGL.js VS_B; a plant's is 200): a crown; one of several side by side, which has no trunk of its own; a bare tree, its wood its own color */
export const CROWN = 230, SIDE = 231, BARE = 241;
/** a bough's leaves on a tree of several pictures: where it is, not before its own trunk */ const PAD = 200;
/** how light the leaves inside a crown are, of those outside (look.js) */ export const DIM = 0.66;
/** the one picture that stands for each kind of treeShapes.js away from the course */
const ONE = /** @type {Record<number, number>} */ ({ [KIND.live]: 1, [KIND.tallpine]: 2, [KIND.fir]: 2, [KIND.youngpine]: 2, [KIND.gum]: 3, [KIND.cypress]: 1, [KIND.tall]: 0, [KIND.field]: 1,
  [KIND.whitepine]: 2, [KIND.redwood]: 2, [KIND.willow]: 3, [KIND.birch]: 3 });

/** what each kind's pictures fill of their cells: first column, last, first row, last (tests/crowns.test.js) */
export const FILLS = /** @type {Record<string, [number, number, number, number]>} */ ({ bush: [1, 63, 0, 64], clump: [0, 64, 4, 60], needles: [0, 64, 0, 64],
  round: [0, 128, 0, 128], birch: [10, 118, 0, 128], wide: [0, 128, 0, 128], pine: [4, 124, 0, 256], bare: [0, 128, 0, 128], slim: [0, 64, 0, 128],
  pad: [0, 64, 0, 64], spray: [0, 64, 0, 64], tuft: [0, 64, 0, 64], frond: [0, 64, 0, 64], palm: [0, 64, 0, 64], shelf: [0, 64, 0, 64], fine: [0, 64, 0, 64], curtain: [0, 64, 0, 128] });

/** by cell: how many rows high and columns wide its picture is, and what of it that fills @type {number[][]} */ const CELLS = [];
for (const [name, [c, r, m, tall, wide = 1]] of Object.entries(ART)) if (FILLS[name]) for (let k = 0; k < m * wide; k++) CELLS[r * (AW / SW) + c + k] = [tall, wide, ...FILLS[name]];

/** a hash of integers to [0, 1) @param {number} a @param {number} b */
const hh = (a, b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;

/** how high up a tree's crown starts @param {import('./lidar.js').TreeIn} t */
export const footOf = (t) => { const H = Math.max(t.h, 3); return under(t, Math.min(Math.max(t.base, 1.2), H * 0.6), Math.max(...t.r, 0.6) * 1.08); };
/** a crown's foot over the runners' heads where it reaches out over the course, if there is enough of it above them @param {import('./lidar.js').TreeIn} t @param {number} base @param {number} w */
const under = (t, base, w) => { const up = HEADS(t) + 0.02; return base < up && !clearOf(t, 0, 0, w) && t.h > up + 1.2 ? up : base; };
/** no leaves on it @param {import('./lidar.js').TreeIn} t */ export const isBare = (t) => t.leafy < 0.6 && !t.oak;
/** where its crown is drawn from @param {import('./lidar.js').TreeIn} t */ export const drawnFrom = (t) => (isBare(t) ? shape(t)[0] : footOf(t));
/** the most a tree leans, twice over */ const LEAN = 0.09;
/** how far a tree leans, to the side for every meter up: its crown is over its trunk's top @param {number} k its number (lidar.js treeNo) @returns {[number, number]} */
export const leanOf = (k) => [(hh(k, 11) - 0.5) * LEAN, (hh(k, 12) - 0.5) * LEAN];
/** a tree's crown as it is drawn: where it starts, how high it is, how wide half of it @param {import('./lidar.js').TreeIn} t @returns {[number, number, number]} */
function shape(t) {
  const s = shapeOf(t), b = under(t, s[0], s[2]); // (over the course: from over their heads up)
  return b > s[0] ? [b, s[1] - (b - s[0]), s[2]] : s;
}
/** (anywhere else) @param {import('./lidar.js').TreeIn} t @returns {[number, number, number]} */
function shapeOf(t) {
  const H = Math.max(t.h, 3), base = footOf(t), CH = H - base, r = Math.max(...t.r, 0.6);
  if (isBare(t)) { const b = under(t, Math.min(base, H * 0.24), Math.min(r, H * 0.36)), C = H - b; return [b, C, Math.min(Math.max(r * 1.08, C * 0.3), C * 0.56)]; } // (a tree with no leaves on is higher than wide, whatever the laser made of it)
  // (never much slimmer than it is tall: the laser cuts a wood's crowns up where they meet)
  if (t.kind === KIND.fir || t.kind === KIND.youngpine) { const b = t.kind === KIND.fir ? Math.min(Math.max(t.base, 0.3), H * 0.32) : 0.2; return [b, H - b, Math.min(Math.max(r, H * 0.17), H * (t.kind === KIND.fir ? 0.23 : 0.33)) * 1.1]; }
  if (t.kind === KIND.redwood) { const b = Math.max(H * 0.22, Math.min(t.base, H * 0.5)); return [b, H - b, Math.min(Math.max(r, H * 0.1), H * 0.15) * 1.1]; }
  if (t.kind === KIND.whitepine) { const b = Math.max(H * 0.18, Math.min(t.base, H * 0.5)); return [b, H - b, Math.min(Math.max(r, H * 0.17), H * 0.27)]; }
  if (t.kind === KIND.tallpine) return [Math.max(H * 0.36, base), H - Math.max(H * 0.36, base), Math.min(Math.max(r, H * 0.17), H * 0.24)];
  return [base, CH, t.kind === 2 ? Math.max(r, CH * 0.2) : t.kind === 3 ? Math.max(Math.min(r, CH * 0.4), CH * 0.3) * 1.5 : Math.max(r * 1.08, CH * 0.42)];
}
/** how wide a picture may be drawn for how high it is @param {number} CH @param {number} own as it was painted */
const widest = (CH, own) => (CH * own * 1.25) / 2;
/** half how thick a tree in leaf is where its crown starts: as thick as the trunk in its picture (brushArt.js trees) @param {import('./lidar.js').TreeIn} t */
export function stemOf(t) {
  const [, CH, w] = shape(t);
  if (isBare(t)) return Math.max(0.07, w < CH * 0.36 ? (w * 4) / 64 : (w * 7) / 128);
  const one = ONE[t.kind ?? 0] ?? t.kind, pine = one === 2, most = widest(CH, pine ? 0.47 : 1);
  return Math.max(0.07, (w <= most ? w : Math.max(most * 0.92, w * 0.06)) * (pine ? 4 : one === 3 ? 5 : one === 1 ? 9 : 7) / 128);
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
    if (t.way) { const p = overHeads(t, { x, y, z0: z0 + z - t.z, z1: z1 + z - t.z, w }); x = p.x; y = p.y; z0 = p.z0 - z + t.z; z1 = p.z1 - z + t.z; w = p.w; }
    const key = Math.floor(t.x / SQ) * 65536 + Math.floor(t.y / SQ);
    let L = sq.get(key);
    if (!L) sq.set(key, (L = []));
    L.push(t.x + x, t.y + y, z, N & 1 ? w : -w, z0, z1, cell, t.col[0] * k, t.col[1] * k, t.col[2] * k, kind, t.shrub ? 0 : no(t.x, t.y) + 1); n++;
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
    if ((t.grown || t.kind === KIND.palm) && GROWN.has(t.kind ?? 0)) {
      grow(t, k).pads.forEach((p, j) => put(t, PAD, (hh(k, 300 + j) * 64) | 0, p.x, p.y, t.z, p.w, p.z0, p.z1, cellOf(ART[p.art], u(400 + j)), p.dark ? DIM : 1));
      continue;
    }
    const [base, CH, w] = shape(t), one = ONE[t.kind ?? 0] ?? t.kind, cone = t.kind === KIND.fir || t.kind === KIND.youngpine || t.kind === KIND.redwood ? 0 : t.kind === KIND.tallpine || t.kind === KIND.whitepine ? 1 : -1;
    if (isBare(t)) { // bare: the whole of it one picture, limbs and twigs (rings of sprays on limbs drawn apart were a scrub of twigs held up flat)
      const [lx, ly] = leanOf(k);
      put(t, BARE + Math.round((t.back ?? 0) * 8), k, lx * base, ly * base, t.z, w, base - (t.over ? 0 : CH * 0.03), base + CH, cellOf(w < CH * 0.36 ? ART.slim : ART.bare, u(21)));
      continue;
    }
    const pine = one === 2, art = pine ? ART.pine : one === 3 ? ART.birch : one === 1 ? ART.wide : ART.round;
    if (cone >= 0) { put(t, CROWN, k, 0, 0, t.z, w, base, base + CH, art[1] * (AW / SW) + (Math.floor(u(21) * 4) * 2 + cone) * 2, 1); continue; }
    const [lx, ly] = leanOf(k);
    abreast(k, w, CH, pine ? 0.47 : 1).forEach(([x, y, s, q], j) => {
      put(t, x || y ? SIDE : CROWN, k + j, x + lx * base, y + ly * base, t.z, s, base - (t.over ? 0 : CH * 0.03), base + CH * q, cellOf(art, u(21 + j)), 1);
    });
  }
  const V = new Float32Array(n * 4 * BV), U8 = new Uint8Array(V.buffer), U16 = new Uint16Array(V.buffer), I16 = new Int16Array(V.buffer), I = new Uint32Array(n * 6);
  const P = new Float32Array(sq.size * 8), near = new Float32Array(sq.size);
  let v = 0, i = 0, p = 0;
  for (const L of sq.values()) {
    const i0 = i, B = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let o = 0; o < L.length; o += 12) {
      const w = L[o + 3], z = L[o + 2], z0 = L[o + 4], z1 = L[o + 5], cell = L[o + 6], col = cell % (AW / SW), row = Math.floor(cell / (AW / SW));
      const [tall, wide, left, right, top, foot] = CELLS[cell], H = tall * SH;
      for (let q = 0; q < 4; q++) {
        const px = q & 1 ? right : left, py = q >> 1 ? top : foot, e = (v + q) * BV;
        V[e] = L[o]; V[e + 1] = L[o + 1]; V[e + 2] = z; V[e + 7] = L[o + 11];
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
