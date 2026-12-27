// The brush's own pictures (undergrowth.js): bushes, ferns, young trees, painted a leaf at a time into one small texture, so what
// grows under the trees has leaves of the same grain as the crowns over it, twigs, a ragged edge and gaps to see through.
// Worked out in plain numbers, never on a canvas: a page and a worker make the same to the last bit.

/** the texture's size, and a plant's cell in it: SW wide, SH or twice that high */
export const AW = 1024, AH = 512, SW = 64, SH = 64;
/** where each kind's pictures are: the first's column, its row (of SH), how many there are, how many rows high */
export const ART = { bush: [0, 0, 8, 1], fern: [8, 0, 4, 1], thicket: [12, 0, 4, 1], sapling: [0, 1, 8, 2], pole: [8, 1, 8, 2],
  twigs: [0, 3, 8, 1], clump: [0, 4, 8, 1], needles: [8, 4, 8, 1], round: [0, 5, 8, 1], wide: [8, 5, 8, 1], pine: [0, 6, 8, 2], bare: [8, 6, 8, 2] };

/** @typedef {(x: number, y: number, tone: number, wood?: boolean) => void} Dot tone 0 (deep in it) to 4 (in the light) */
/** @typedef {(a: number[], f: (dot: Dot, k: number) => void) => Generator<void, void>} Each every picture of a kind, one at a time */

/** a plant's cell: x from its middle, y up from the ground @param {Uint8Array} A @param {number} cx @param {number} cy @param {number} h @returns {Dot} */
const dotIn = (A, cx, cy, h) => (x, y, tone, wood = false) => {
  const i = Math.round(x + SW / 2), j = h - 1 - Math.round(y);
  if (i < 1 || i > SW - 2 || j < 1 || j >= h) return;
  const o = ((cy + j) * AW + cx + i) * 4;
  A[o] = Math.round(Math.max(0, Math.min(4, tone)) * 60); A[o + 1] = wood ? 255 : 0; A[o + 3] = 255;
};
/** how far apart a clump's three tones are */ const APART = 0.95;
/** a leaf, or a few together: long one way, pointed at both ends, one tone @param {Dot} dot @param {number} x @param {number} y @param {number} a which way @param {number} l half its length
 * @param {number} w half its width @param {number} tone */
function leaf(dot, x, y, a, l, w, tone) {
  const c = Math.cos(a), s = Math.sin(a), r = Math.ceil(l);
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const u = (i * c + j * s) / l, v = Math.abs(j * c - i * s);
    if (u * u < 1 && v <= w * (1 - u * u) + 0.25) dot(x + i, y + j, tone);
  }
}
/** what a clump's leaves are like: half as long, half as wide, and how far they hang (0: straight out from the middle, 1: down) @typedef {[number, number, number]} Kind */
const BROAD = /** @type {Kind} */ ([3.2, 1.5, 0.25]), SMALL = /** @type {Kind} */ ([2.1, 1.1, 0.1]), LONG = /** @type {Kind} */ ([4.4, 1.1, -0.35]), NEEDLE = /** @type {Kind} */ ([4.6, 0.8, 0.55]);
/**
 * A clump of leaves: a dark underside, over it the most of it, over that a top in the light, each one tone, calm inside and all leaves at its edge.
 * @param {Dot} dot @param {() => number} R @param {number} x @param {number} y @param {number} rx @param {number} ry @param {number} tone its middle's @param {Kind} [kind]
 */
function clump(dot, R, x, y, rx, ry, tone, kind = BROAD) {
  const [L, W, hang] = kind;
  for (const [up, sx, sy, d] of [[-0.2, 1, 0.94, -APART], [0.18, 0.94, 0.68, 0], [0.46, 0.7, 0.42, APART]]) {
    const cy = y + up * ry, ax = Math.max(1, rx * sx - L * 0.7), ay = Math.max(1, ry * sy - L * 0.5), n = Math.max(5, Math.round((ax + ay) * 3.1 / (W * 2.1))), a0 = R() * 6.28;
    for (let j = -Math.ceil(ay); j <= ay; j++) for (let i = -Math.ceil(ax); i <= ax; i++) if ((i / ax) ** 2 + (j / ay) ** 2 <= 1) dot(x + i, cy + j, tone + d);
    for (let k = 0; k < n; k++) {
      const a = a0 + ((k + R() * 0.7) / n) * 6.2832, c = Math.cos(a), s = Math.sin(a), out = 0.9 + R() * 0.22;
      leaf(dot, x + c * ax * out, cy + s * ay * out, Math.atan2(s - hang * 1.4, c), L * (0.8 + R() * 0.4), W, tone + d);
    }
  }
  // (a few leaves to be told inside it)
  for (let k = 0, n = Math.round(rx * ry * 0.022); k < n; k++) { const a = R() * 6.2832, d = 0.35 + R() * 0.4; leaf(dot, x + Math.cos(a) * d * rx, y + (Math.sin(a) * d * 0.7 + 0.1) * ry, a, L, W * 1.1, tone + (Math.sin(a) > 0 ? APART * 0.6 : -APART * 0.6)); }
}
/** a twig, bending as it goes @param {Dot} dot @param {number[]} from x, y @param {number[]} to x, y @param {number} bend @param {number} tone @param {number} [wide] */
function twig(dot, [x0, y0], [x1, y1], bend, tone, wide = 1) {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.3) + 1;
  for (let k = 0; k <= n; k++) {
    const t = k / n, x = x0 + (x1 - x0) * t + Math.sin(t * Math.PI) * bend, y = y0 + (y1 - y0) * t;
    for (let w = 0; w < wide * (1 - t * 0.5); w++) dot(x + w, y, tone + (w ? -0.6 : 0.2), true);
  }
}
/** the texture @returns {Uint8Array} RGBA: how light, whether wood (or leaf), nothing, whether there at all */
export function brushArt() { const g = brushSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** the same, a picture of it at a time @returns {Generator<void, Uint8Array>} */
export function* brushSteps() {
  const A = new Uint8Array(AW * AH * 4);
  let q = 7919;
  const R = () => (q = (q * 16807) % 2147483647) / 2147483647;
  /** @type {Each} */
  const each = function* ([c, r, n, tall], f) { for (let k = 0; k < n; k++) { f(dotIn(A, (c + k) * SW, r * SH, tall * SH), k); yield; } };
  yield* each(ART.bush, (dot, k) => { // a rounded heap of clumps on a few stems, down to the ground: broad leaves, small ones, long ones going up, by turns
    const kind = [BROAD, SMALL, LONG, BROAD][k % 4], high = [40, 33, 47, 52][k % 4], wide = [25, 28, 21, 23][k % 4], n = [7, 9, 7, 8][k % 4];
    for (let i = 0; i < 5; i++) { const u = (i / 4) * 2 - 1; twig(dot, [u * 4, 0], [u * wide * 0.7, high * 0.6], u * 3, 0.9, 2); }
    /** @type {number[][]} */ const C = [];
    for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n) * 2 - 1, f = i & 1 ? 0.36 : 0.74; C.push([u * wide * (f > 0.5 ? 0.62 : 0.8), 3 + high * f * (1 - u * u * 0.35), f]); }
    C.push([0, high * 0.86, 0.9]);
    C.sort((a, b) => b[2] - a[2]);
    clump(dot, R, 0, high * 0.42, wide * 0.8, high * 0.36, 0.6, kind);
    for (const [x, y, f] of C) { const r = 8.5 + R() * 2.5; clump(dot, R, x + (R() - 0.5) * 4, y, r * 1.12, r * 0.86, 1.35 + f * 0.75, kind); }
  });
  yield* each(ART.fern, (dot) => { // fronds arching from the middle, a leaflet either side of each
    for (let i = 0; i < 13; i++) {
      const u = (i / 12) * 2 - 1, far = 13 + R() * 14, up = (24 - Math.abs(u) * 11) * (0.75 + R() * 0.4), x0 = u * 3 + (R() - 0.5) * 6;
      for (let t = 0.05; t <= 1; t += 0.045) {
        const x = x0 + u * far * t, y = up * Math.sin(Math.min(1, t * 0.95) * 2.35), w = (1 - t) * 4.5 + 0.6, tone = 1.0 + t * 1.8;
        for (let d = 0; d <= w; d++) { dot(x + u * d * 0.4, y + d * 0.8, tone + 0.5); dot(x + u * d * 0.4, y - d * 0.8, tone - 0.9); }
      }
    }
    for (let i = 0; i < 9; i++) leaf(dot, (R() - 0.5) * 50, R() * 2.5, R() * 3, 1.6, 0.8, 1 + R() * 2); // (fallen leaves at its foot)
  });
  yield* each(ART.thicket, (dot) => { // the woods' own dark, behind: many thin stems, leaves at every height
    for (let i = 0; i < 9; i++) { const x = (R() - 0.5) * 54; twig(dot, [x, 0], [x + (R() - 0.5) * 12, 34 + R() * 24], (R() - 0.5) * 6, 0.8); }
    for (let i = 0; i < 9; i++) { const f = 1 - i / 9; clump(dot, R, (R() - 0.5) * 38, 6 + f * 42, 10 + R() * 3, 7 + R() * 2, 0.9 + f * 0.6); }
  });
  yield* each(ART.sapling, (dot, k) => { // a thin trunk to the top, light leaves in small layers from a third of the way up
    const lean = (R() - 0.5) * 12, H = 108 + (k % 3) * 4;
    const at = (/** @type {number} */ y) => lean * Math.pow(y / H, 1.4);
    twig(dot, [0, 0], [lean, H - 4], 0, 1.5, 2);
    for (let y = H * 0.3; y < H; y += 6 + R() * 3) {
      const t = (y - H * 0.3) / (H * 0.7), s = R() < 0.5 ? -1 : 1, w = (5 + 17 * Math.sin(Math.min(1, t * 1.15 + 0.16) * Math.PI * 0.93)) * (0.65 + R() * 0.45), x = at(y);
      twig(dot, [x, y], [x + s * w, y + w * 0.45], 0, 1.1);
      clump(dot, R, x + s * w * 0.6, y + w * 0.34, 5.5 + w * 0.28, 4.6, 1.6 + t * 0.7, SMALL);
      if (t > 0.3) clump(dot, R, x - s * w * 0.3, y + 3, 5, 4, 1.4 + t * 0.6, SMALL);
    }
  });
  yield* each(ART.pole, (dot) => { // a young tree gone up for the light: bare most of the way, a small high crown
    const lean = (R() - 0.5) * 14;
    twig(dot, [0, 0], [lean, 118], (R() - 0.5) * 4, 1.4, 2);
    for (let i = 0; i < 3; i++) { const y = 30 + R() * 45, s = R() < 0.5 ? -1 : 1; twig(dot, [lean * y / 118, y], [lean * y / 118 + s * (6 + R() * 8), y + 5 + R() * 5], 0, 1); }
    for (let i = 0; i < 8; i++) { const f = 1 - i / 8, y = 76 + f * 40, w = 14 * Math.sin(((y - 68) / 58) * Math.PI); clump(dot, R, lean * y / 118 + (R() - 0.5) * 2 * w, y, 8, 6, 1.4 + f * 0.7); }
  });
  yield* trees(R, each);
  leafMap(A, R);
  return A;
}

/** where the leaf map is: one cell of the texture, which goes on into itself at its sides */ export const LEAF_MAP = [8 * SW, 3 * SH];
/** Leaves over one another, for a picture drawn far bigger than it was painted: of each pixel, how far it is from the middle of its leaf (128: none, 16 a
 * pixel) across and up, and how light that leaf is. A leaf there is the color the picture has at its middle (chaseGL.js FS_B). @param {Uint8Array} A @param {() => number} R */
function leafMap(A, R) {
  for (let y = 0; y < SH; y++) { const o = ((LEAF_MAP[1] + y) * AW + LEAF_MAP[0]) * 4; A.fill(128, o, o + SW * 4); } // (between them: its own color)
  for (let k = 0; k < 900; k++) {
    const x = Math.floor(R() * SW), y = Math.floor(R() * SH), a = R() * 6.2832, c = Math.cos(a), s = Math.sin(a), l = 3.6 + R() * 1.6, w = 2.1 + R() * 0.7, tone = 40 + Math.floor(R() * 3) * 88;
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
      const u = (i * c + j * s) / l, v = Math.abs(j * c - i * s);
      if (u * u >= 1 || v > w * (1 - u * u) + 0.3) continue;
      const o = ((LEAF_MAP[1] + ((y + j + SH) % SH)) * AW + LEAF_MAP[0] + ((x + i + SW) % SW)) * 4;
      A[o] = 128 - i * 16; A[o + 1] = 128 - j * 16; A[o + 2] = tone; A[o + 3] = 255;
    }
  }
}

/** the trees' own: what a near crown is hung with, and whole crowns for those far off @param {() => number} R
 * @param {Each} each @returns {Generator<void, void>} */
function* trees(R, each) {
  yield* each(ART.clump, (dot) => { // a bough's leaves: four to six clumps on a few twigs, the lower before the upper
    const n = 4 + Math.floor(R() * 3), root = [(R() - 0.5) * 16, 10 + R() * 6];
    /** @type {number[][]} */ const E = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + R() * 0.7; E.push([Math.cos(a) * 15.5, 32 + Math.sin(a) * 13]); }
    for (const e of E) twig(dot, root, e, (R() - 0.5) * 8, 0.7, 2);
    E.push([(R() - 0.5) * 6, 33]); E.sort((a, b) => b[1] - a[1]);
    for (const [x, y] of E) { const r = 11 + R() * 3; clump(dot, R, Math.max(r * 1.15 - 28, Math.min(28 - r * 1.15, x)), Math.max(5 + r, Math.min(59 - r, y)), r * 1.15, r * 0.88, 1.8 + (y - 32) * 0.03); }
  });
  yield* each(ART.needles, (dot) => { // a pine's: flat boughs one over the other, needles hanging along each
    const n = 5;
    twig(dot, [0, 4], [0, 60], 0, 0.6, 2);
    for (let i = n - 1; i >= 0; i--) { const s = i & 1 ? 1 : -1, y = 17 + (i / (n - 1)) * 34; clump(dot, R, s * (6 + R() * 4), y, 19 - i * 1.4, 8.5, 1.5 + i * 0.2, NEEDLE); }
  });
  /** a whole crown: its limbs, then its clumps, the top ones first and each lower one before it @param {Dot} dot @param {number} tall
   * @param {(f: number) => number} half how wide it is, f of the way up @param {number} n @param {number} size */
  const crown = (dot, tall, half, n, size) => {
    const lean = (R() - 0.5) * 5;
    for (let i = 0; i < 7; i++) { const f = 0.45 + R() * 0.45, s = i & 1 ? 1 : -1; twig(dot, [0, 2], [lean + s * half(f) * (0.4 + R() * 0.4), tall * f], s * 3, 0.5, i ? 1 : 3); }
    /** @type {number[][]} */ const C = [];
    for (let i = 0; i < n; i++) { const f = 0.12 + 0.76 * ((i + R() * 0.6) / n), u = ((i * 0.618 + R() * 0.2) % 1) * 2 - 1; C.push([lean * f + u * Math.max(0, half(f) - size * 0.8), f * tall, u]); }
    for (let i = 0; i < 9; i++) { const f = 0.24 + (i / 9) * 0.56; clump(dot, R, (R() - 0.5) * 0.9 * half(f), f * tall, size * 1.1, size * 0.8, 0.75); } // (the dark inside)
    C.sort((a, b) => b[1] - a[1]);
    for (const [x, y, u] of C) { const q = size * (0.85 + R() * 0.35); clump(dot, R, Math.max(q * 1.2 - 29, Math.min(29 - q * 1.2, x)), Math.max(q + 3.5, Math.min(y, tall - q * 0.6)), q * 1.15, q * 0.86, 1.75 + (y / tall - 0.5) * 0.9 - u * u * 0.2); }
  };
  yield* each(ART.round, (dot, k) => crown(dot, 60, (f) => 27 * Math.sin(Math.min(1, f * 0.93 + 0.1) * Math.PI) ** 0.55 * (k & 1 ? 0.92 : 1), 13, 9.5)); // (maple, ash)
  yield* each(ART.wide, (dot, k) => crown(dot, 58, (f) => 29 * Math.min(1, 0.45 + f * 1.3) * Math.min(1, (1 - f) * 3.4 + 0.25) * (k & 1 ? 0.94 : 1), 12, 10)); // (oak: broad at the shoulders)
  yield* each(ART.pine, (dot, k) => { // boughs off one stem, each a spray of its own, no two alike: a spruce to the ground, or a white pine, broad and open
    const H = 124, lean = (R() - 0.5) * 4, open = k & 1;
    twig(dot, [0, 0], [lean, H - 3], 0, 0.8, 2);
    const step = open ? 13 : 9.5;
    for (let y = H - 7; y > (open ? 18 : 15); y -= step * (0.8 + R() * 0.4)) { // (from its point down, each layer before the one over it)
      const f = y / H, w = open ? 25 * Math.min(1, (1 - f) * 2 + 0.16) * (0.75 + R() * 0.3) : 27 * (1 - f) ** 0.9 + 2, x = lean * f, m = w > 13 ? 3 : w > 7 ? 2 : 1;
      for (let i = 0; i < m; i++) { const u = m > 1 ? (i / (m - 1)) * 2 - 1 : 0, r = m > 1 ? w * (m > 2 ? 0.46 : 0.6) : Math.max(3.5, w); clump(dot, R, x + u * (w - r) + (open ? (R() - 0.5) * 6 : 0), y - Math.abs(u) * w * 0.16, r * 1.1, Math.max(3.5, step * 0.62), 1.6 + f * 0.5 - (m === 3 && i === 1 ? -0.25 : 0), NEEDLE); }
    }
  });
  /** limbs off limbs, thinner each time @param {Dot} dot @param {number} x @param {number} y @param {number} a which way @param {number} l how long @param {number} n how many more times */
  const branch = (dot, x, y, a, l, n) => {
    const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l;
    twig(dot, [x, y], [x1, y1], (R() - 0.5) * l * 0.12, 1.4 + (3 - n) * 0.35, n > 2 ? 2 : 1);
    if (n) for (let i = 0, m = 2 + (R() < 0.6 ? 1 : 0); i < m; i++) branch(dot, x1 - Math.cos(a) * l * 0.3 * R(), y1 - Math.sin(a) * l * 0.3 * R(), a * 0.9 + 0.157 + (i - (m - 1) / 2) * 0.7 + (R() - 0.5) * 0.4, l * (0.62 + R() * 0.18), n - 1);
  };
  yield* each(ART.bare, (dot) => { for (let i = 0; i < 3; i++) branch(dot, 0, 2, 1.571 + (i - 1) * 0.3 + (R() - 0.5) * 0.15, 36 + R() * 6, 5); });
  yield* each(ART.twigs, (dot) => { for (let i = 0; i < 4; i++) branch(dot, (R() - 0.5) * 12, 4, 1.571 + (i - 1.5) * 0.45, 17 + R() * 4, 4); });
}

/** the next size down of the texture: a pixel there where two of its four are, as light as they are together, so a clump far off is its top, its
 * middle and its underside, and never dots
 * @param {Uint8Array} A @param {number} w @param {number} h @param {number} [level] @returns {Uint8Array} */
export function halfArt(A, w, h, level = 1) {
  const W = w >> 1, H = h >> 1, B = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let n = 0, t = 0, g = 0;
    for (const o of [(y * 2 * w + x * 2) * 4, (y * 2 * w + x * 2 + 1) * 4, ((y * 2 + 1) * w + x * 2) * 4, ((y * 2 + 1) * w + x * 2 + 1) * 4]) if (A[o + 3] > 127) { n++; t += A[o]; g += A[o + 1]; }
    const o = (y * W + x) * 4;
    // (twigs thin out as they shrink, for the sky to show between them)
    if (g / n > 127 ? n > 2 || (n && ((x * 7 + y * 13 + level * 5) & 3) < n) : n > 1) { B[o] = t / n; B[o + 1] = g / n > 127 ? 255 : 0; B[o + 3] = 255; }
  }
  return B;
}

/** @typedef {[number, number, number, number]} Box the first column, the one past the last, the first row, the one past the last */
/**
 * The boxes to draw of each cell, none of its empty edges in them: one, or two where that is a good deal less to draw (a thin trunk, and
 * the crown over it). By cell: its row times AW / SW, and its column. @param {Uint8Array} A @returns {Map<number, Box[]>}
 */
export function boundsOf(A) {
  /** @type {Map<number, Box[]>} */ const M = new Map();
  for (const [c, r, n, tall] of Object.values(ART)) for (let k = 0; k < n; k++) {
    const H = tall * SH, L = new Int16Array(H).fill(SW), R = new Int16Array(H);
    for (let y = 0; y < H; y++) for (let x = 0; x < SW; x++) if (A[((r * SH + y) * AW + (c + k) * SW + x) * 4 + 3]) { if (x < L[y]) L[y] = x; if (x >= R[y]) R[y] = x + 1; }
    /** the rows from a to b (to whole pixels of its quarter size too) @param {number} a @param {number} b @returns {Box} */
    const box = (a, b) => {
      while (a < b && !R[a]) a++;
      let l = SW, q = 0;
      for (let y = a; y < b; y++) { l = Math.min(l, L[y]); q = Math.max(q, R[y]); }
      return [Math.floor(l / 4) * 4, Math.ceil(q / 4) * 4, Math.floor(a / 4) * 4, b];
    };
    const area = (/** @type {Box} */ [x0, x1, y0, y1]) => Math.max(0, x1 - x0) * (y1 - y0), all = box(0, H);
    let best = [all], least = area(all) * 0.8;
    for (let y = all[2] + 8; y < H - 4; y += 4) { const two = [box(0, y), box(y, H)], m = area(two[0]) + area(two[1]); if (m < least) { least = m; best = two; } }
    M.set(r * (AW / SW) + c + k, best);
  }
  return M;
}
