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
/** a leaf of a few pixels, some way around @param {Dot} dot @param {number} x @param {number} y @param {number} tone @param {number} u */
function leaf(dot, x, y, tone, u) {
  dot(x, y, tone);
  const k = Math.floor(u * 6);
  if (k === 0) dot(x + 1, y, tone);
  else if (k === 1) { dot(x + 1, y + 1, tone); dot(x + 1, y, tone - 0.7); }
  else if (k === 2) { dot(x - 1, y + 1, tone); dot(x - 1, y, tone - 0.7); }
  else if (k === 3) dot(x, y + 1, tone);
  else if (k === 4) { dot(x + 1, y, tone); dot(x + 2, y - 1, tone - 0.6); }
}
/** a twig, bending as it goes @param {Dot} dot @param {number[]} from x, y @param {number[]} to x, y @param {number} bend @param {number} tone @param {number} [wide] */
function twig(dot, [x0, y0], [x1, y1], bend, tone, wide = 1) {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.3) + 1;
  for (let k = 0; k <= n; k++) {
    const t = k / n, x = x0 + (x1 - x0) * t + Math.sin(t * Math.PI) * bend, y = y0 + (y1 - y0) * t;
    for (let w = 0; w < wide * (1 - t * 0.5); w++) dot(x + w, y, tone + (w ? -0.6 : 0.2), true);
  }
}
/** leaves about a point: fewer and fewer toward its edge, dark under, light on top @param {Dot} dot @param {() => number} R
 * @param {number} x @param {number} y @param {number} rx @param {number} ry @param {number} thick leaves for each pixel of it @param {number} [tone] */
function spray(dot, R, x, y, rx, ry, thick, tone = 0) {
  const n = Math.round(Math.PI * rx * ry * thick);
  /** @type {number[][]} */ const L = [];
  for (let k = 0; k < n; k++) { const a = R() * 6.2832, d = Math.pow(R(), 0.62), u = Math.cos(a) * d, v = Math.sin(a) * d; L.push([x + u * rx * (0.85 + R() * 0.3), y + v * ry * (0.85 + R() * 0.3), 1.9 + v * 1.5 + (R() - 0.5) * 1.5 + tone, R()]); }
  L.sort((a, b) => a[2] - b[2]); // (the light ones over the dark)
  for (const [a, b, t, u] of L) leaf(dot, a, b, t, u);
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
  yield* each(ART.bush, (dot, k) => { // many stems from one root, leaves out along them, down to the ground
    const n = 6 + Math.floor(R() * 4), high = 34 + (k % 4) * 7, wide = 22 + R() * 6;
    /** @type {number[][]} */ const ends = [];
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1 + (R() - 0.5) * 0.25; ends.push([u * wide * 0.8, high * (0.95 - u * u * 0.5) * (0.72 + R() * 0.3)]); }
    for (let i = 0; i < 9; i++) spray(dot, R, (R() - 0.5) * wide * 1.5, 5 + R() * high * 0.35, 7, 5, 0.3, -1.3);
    for (const [x, y] of ends) twig(dot, [x * 0.12, 0], [x, y], (R() - 0.5) * 8, 1.2);
    for (const [x, y] of ends) {
      for (const t of [0.42, 0.7]) spray(dot, R, x * t + (R() - 0.5) * 8, y * t + (R() - 0.5) * 6, 6 + R() * 3, 5 + R() * 2, 0.3, -0.5 + t * 0.4);
      spray(dot, R, x, y - 2, 6 + R() * 3, 5.5 + R() * 3, 0.36, 0.2);
      if (R() < 0.6) twig(dot, [x, y], [x + x * 0.12 + (R() - 0.5) * 6, y + 5 + R() * 5], 1, 1.4); // (a shoot sticking out)
    }
  });
  yield* each(ART.fern, (dot) => { // fronds arching from the middle, a leaflet either side of each
    for (let i = 0; i < 13; i++) {
      const u = (i / 12) * 2 - 1, far = 13 + R() * 14, up = (24 - Math.abs(u) * 11) * (0.75 + R() * 0.4), x0 = u * 3 + (R() - 0.5) * 6;
      for (let t = 0.05; t <= 1; t += 0.045) {
        const x = x0 + u * far * t, y = up * Math.sin(Math.min(1, t * 0.95) * 2.35), w = (1 - t) * 4.5 + 0.6, tone = 1.1 + t * 1.8 + (R() - 0.5);
        for (let d = 0; d <= w; d++) { dot(x + u * d * 0.4, y + d * 0.8, tone + 0.5); dot(x + u * d * 0.4, y - d * 0.8, tone - 0.9); }
      }
    }
    for (let i = 0; i < 26; i++) leaf(dot, (R() - 0.5) * 50, R() * 2.5, 1 + R() * 2, R()); // (fallen leaves at its foot)
  });
  yield* each(ART.thicket, (dot) => { // the woods' own dark, behind: many thin stems, leaves at every height
    for (let i = 0; i < 9; i++) { const x = (R() - 0.5) * 54; twig(dot, [x, 0], [x + (R() - 0.5) * 12, 34 + R() * 24], (R() - 0.5) * 6, 0.8); }
    for (let i = 0; i < 30; i++) { const y = Math.pow(R(), 1.2) * 50; spray(dot, R, (R() - 0.5) * 48, 3 + y, 5 + R() * 4, 4 + R() * 3, 0.3, -0.9 + y * 0.018); }
  });
  yield* each(ART.sapling, (dot, k) => { // a thin trunk to the top, light leaves in small layers from a third of the way up
    const lean = (R() - 0.5) * 12, H = 112 + (k % 3) * 5;
    const at = (/** @type {number} */ y) => lean * Math.pow(y / H, 1.4);
    twig(dot, [0, 0], [lean, H - 4], 0, 1.5, 2);
    for (let y = H * 0.3; y < H; y += 4.5 + R() * 3) {
      const t = (y - H * 0.3) / (H * 0.7), s = R() < 0.5 ? -1 : 1, w = (5 + 17 * Math.sin(Math.min(1, t * 1.15 + 0.16) * Math.PI * 0.93)) * (0.65 + R() * 0.45), x = at(y);
      twig(dot, [x, y], [x + s * w, y + w * 0.45], 0, 1.1);
      spray(dot, R, x + s * w * 0.72, y + w * 0.36, 4 + w * 0.26, 3.2 + R() * 1.6, 0.34, (R() - 0.4) * 0.6);
      spray(dot, R, x - s * w * 0.4, y + 2, 4 + w * 0.2, 3, 0.26, -0.5);
    }
  });
  yield* each(ART.pole, (dot) => { // a young tree gone up for the light: bare most of the way, a small high crown
    const lean = (R() - 0.5) * 14;
    twig(dot, [0, 0], [lean, 118], (R() - 0.5) * 4, 1.4, 2);
    for (let i = 0; i < 3; i++) { const y = 30 + R() * 45, s = R() < 0.5 ? -1 : 1; twig(dot, [lean * y / 118, y], [lean * y / 118 + s * (6 + R() * 8), y + 5 + R() * 5], 0, 1); }
    for (let i = 0; i < 13; i++) { const y = 78 + R() * 40, w = 15 * Math.sin(((y - 70) / 56) * Math.PI); spray(dot, R, lean * y / 118 + (R() - 0.5) * 2 * w, y, 5 + R() * 3, 4 + R() * 2, 0.32, (y - 98) * 0.03); }
  });
  yield* trees(R, each);
  return A;
}

/** the trees' own: what a near crown is hung with, and whole crowns for those far off @param {() => number} R
 * @param {Each} each @returns {Generator<void, void>} */
function* trees(R, each) {
  yield* each(ART.clump, (dot) => { // a bough's leaves: sprays along a few twigs, light on top, gaps between
    const n = 7 + Math.floor(R() * 3), root = [(R() - 0.5) * 20, 14 + R() * 10];
    /** @type {number[][]} */ const E = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + R() * 0.7, d = 13 + R() * 9; E.push([Math.cos(a) * d * 1.05, 32 + Math.sin(a) * d * 0.85]); }
    for (let i = 0; i < 6; i++) spray(dot, R, (R() - 0.5) * 30, 18 + R() * 22, 9, 6, 0.24, -1.5);
    for (const e of E) twig(dot, root, e, (R() - 0.5) * 8, 0.7);
    E.sort((a, b) => a[1] - b[1]);
    for (const [x, y] of [...E, [0, 30], [-6, 38], [8, 40]]) spray(dot, R, x, y, 8 + R() * 3, 6 + R() * 2.5, 0.3, (y - 32) * 0.022 + (R() - 0.5) * 0.4);
    for (let i = 0; i < 26; i++) { const a = R() * 6.2832, d = 24 + R() * 5; leaf(dot, Math.cos(a) * d, 32 + Math.sin(a) * d * 0.9, 1.4 + Math.sin(a) + R(), R()); }
  });
  yield* each(ART.needles, (dot) => { // a pine's: boughs hanging out either way, tufts of needles along each, the low ones dark
    /** @type {number[][]} */ const T = [];
    for (let i = 0; i < 11; i++) {
      const y = 6 + i * 4.6 + R() * 5, s = i & 1 ? 1 : -1, far = (27 - Math.abs(i - 4) * 1.7) * (0.65 + R() * 0.35), fall = 0.12 + R() * 0.3;
      for (let d = 0.05; d < 1; d += 0.17) T.push([s * far * d + (R() - 0.5) * 3, y - far * d * d * fall + (R() - 0.5) * 3, d]);
    }
    T.sort((p, q) => p[1] - q[1]);
    for (const [x, y, d] of T) spray(dot, R, x, y, 5 + R() * 2, 3 + R() * 1.5, 0.36, (y - 30) * 0.02 + d * 0.5 - 0.4 + (R() - 0.5) * 0.9);
  });
  /** a whole crown: its limbs, then a heap of sprays, the low dark ones first @param {Dot} dot @param {number} tall
   * @param {(f: number) => number} half how wide it is, f of the way up @param {number} n @param {number} size */
  const crown = (dot, tall, half, n, size) => {
    const lean = (R() - 0.5) * 5;
    for (let i = 0; i < 7; i++) { const f = 0.45 + R() * 0.45, s = i & 1 ? 1 : -1; twig(dot, [0, 2], [lean + s * half(f) * (0.4 + R() * 0.4), tall * f], s * 3, 0.5, i ? 1 : 3); }
    /** @type {number[][]} */ const C = [];
    for (let i = 0; i < n; i++) { const f = 0.08 + 0.84 * ((i + R()) / n), u = (R() * 2 - 1) ** 1; C.push([lean * f + u * Math.max(0, half(f) - size * 0.55), f * tall, u]); }
    for (let i = 0; i < n * 0.6; i++) { const f = 0.15 + R() * 0.65; spray(dot, R, (R() - 0.5) * 1.5 * half(f), f * tall, size, size * 0.7, 0.26, -1.5); }
    for (const [x, y, u] of C) spray(dot, R, x, y, size * (0.8 + R() * 0.5), size * (0.62 + R() * 0.3), 0.34, (y / tall - 0.55) * 1.5 + (R() - 0.5) * 0.9 - u * u * 0.3);
  };
  yield* each(ART.round, (dot, k) => crown(dot, 60, (f) => 27 * Math.sin(Math.min(1, f * 0.93 + 0.1) * Math.PI) ** 0.55 * (k & 1 ? 0.92 : 1), 24, 8.5)); // (maple, ash)
  yield* each(ART.wide, (dot, k) => crown(dot, 58, (f) => 29 * Math.min(1, 0.45 + f * 1.3) * Math.min(1, (1 - f) * 3.4 + 0.25) * (k & 1 ? 0.94 : 1), 22, 9)); // (oak: broad at the shoulders)
  yield* each(ART.pine, (dot, k) => { // boughs off one stem, each a spray of its own, no two alike: a spruce to the ground, or a white pine, broad and open
    const H = 124, lean = (R() - 0.5) * 4, open = k & 1;
    twig(dot, [0, 0], [lean, H - 3], 0, 0.8, 2);
    /** @type {number[][]} */ const B = [];
    for (let y = open ? 14 : 5; y < H - 3; y += (open ? 5.2 : 3.4) * (0.6 + R() * 0.8)) {
      const f = y / H, w = open ? 26 * Math.min(1, (1 - f) * 2.2 + 0.16) * (0.45 + R() * 0.55) : 27 * (1 - f) ** 0.85 * (0.6 + R() * 0.45) + 2;
      B.push([y, R() < 0.5 ? w : -w], [y + R() * 3, (R() < 0.5 ? 0.6 : 0.9) * (R() < 0.5 ? w : -w)]);
    }
    for (const [y, w] of B) {
      const far = Math.abs(w), s = Math.sign(w), up = open ? 0.12 + R() * 0.2 : -0.3 - R() * 0.15, x0 = lean * y / H;
      for (let i = 0, m = Math.max(2, Math.round(far / 4.5)); i < m; i++) { const d = (i + 0.7) / m; spray(dot, R, x0 + s * far * d * 0.9, y + far * d * up, 4.6, open ? 3 : 2.6, 0.42, y / H * 0.5 - 0.5 + d * 0.5 + (R() - 0.5) * 0.7); }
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

/** the next size down of the texture: a pixel there where enough of its four are, so a bush far off is no thinner; as light as one of them more
 * than as all (their mean, a few sizes down, was one smooth shade)
 * @param {Uint8Array} A @param {number} w @param {number} h @param {number} [level] @returns {Uint8Array} */
export function halfArt(A, w, h, level = 1) {
  const W = w >> 1, H = h >> 1, B = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let n = 0, t = 0, g = 0, one = 0;
    const at = (x * 7 + y * 13 + level * 5) & 3;
    let e = 0;
    for (const o of [(y * 2 * w + x * 2) * 4, (y * 2 * w + x * 2 + 1) * 4, ((y * 2 + 1) * w + x * 2) * 4, ((y * 2 + 1) * w + x * 2 + 1) * 4]) { if (A[o + 3] > 127) { n++; t += A[o]; g += A[o + 1]; if (e === at || !one) one = A[o]; } e++; }
    const o = (y * W + x) * 4;
    // (twigs thin out as they shrink, for the sky to show between them; leaves keep their cover)
    if (g / n > 127 ? n > 2 || (n && at < n) : n > (at ? 1 : 0)) { B[o] = one * 0.6 + (t / n) * 0.4; B[o + 1] = g / n > 127 ? 255 : 0; B[o + 3] = 255; }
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
