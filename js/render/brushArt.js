// The brush's own pictures (undergrowth.js): bushes, ferns, young trees, painted a leaf at a time into one small texture, so what
// grows under the trees has leaves of the same grain as the crowns over it, twigs, a ragged edge and gaps to see through.
// Worked out in plain numbers, never on a canvas: a page and a worker make the same to the last bit.

/** the texture's size, and a plant's cell in it: SW wide, SH or twice that high */
export const AW = 1024, AH = 1024, SW = 64, SH = 64;
/** where each kind's pictures are: the first's column, its row (of SH), how many there are, how many rows high, how many columns wide */
export const ART = { bush: [0, 0, 8, 1], fern: [8, 0, 4, 1], thicket: [12, 0, 4, 1], sapling: [0, 1, 8, 2], pole: [8, 1, 8, 2],
  clump: [0, 4, 8, 1], needles: [8, 4, 8, 1], bare: [8, 6, 4, 2, 2], slim: [4, 6, 4, 2], round: [0, 8, 4, 2, 2], wide: [8, 8, 4, 2, 2], birch: [0, 10, 4, 2, 2], pine: [0, 12, 8, 4, 2],
  pad: [8, 10, 4, 1], spray: [12, 10, 4, 1], tuft: [8, 11, 4, 1], frond: [12, 11, 4, 1],
  palm: [0, 5, 4, 1], shelf: [4, 5, 4, 1], fine: [8, 5, 4, 1], curtain: [0, 6, 4, 2] };
/** the first row (of SH) of the whole crowns: each twice as fine as the rest, for a tree is the one picture from far off to right by the lens */ export const CROWNS = 8;

/** @typedef {(x: number, y: number, tone: number, wood?: boolean) => void} Dot tone 0 (deep in it) to 4 (in the light) */
/** @typedef {(a: number[], f: (dot: Dot, k: number) => void) => Generator<void, void>} Each every picture of a kind, one at a time */

/** the nearest of the five tones leaves have, each in the middle of its own (chaseGL.js FS_B tells them apart at 30, 78, 138 and 192): a clump that lay
 * between two was now the one, now the other as it came nearer @param {number} t 0 to 240 */
const toneOf = (t) => t < 30 ? 6 : t < 78 ? 54 : t < 138 ? 108 : t < 192 ? 165 : 222;

/** a plant's cell: x from its middle, y up from the ground @param {Uint8Array} A @param {number} cx @param {number} cy @param {number} h @param {number} w @returns {Dot} */
const dotIn = (A, cx, cy, h, w) => (x, y, tone, wood = false) => {
  const i = Math.round(x + w / 2), j = h - 1 - Math.round(y);
  if (i < 1 || i > w - 2 || j < 1 || j >= h) return;
  const o = ((cy + j) * AW + cx + i) * 4;
  A[o] = wood ? Math.round(Math.max(0, Math.min(4, tone)) * 60) : toneOf(tone * 60); A[o + 1] = wood ? 255 : 0; A[o + 3] = 255;
};
/** how far apart a clump's three tones are */ const APART = 0.9;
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
/**
 * A crown as one body: the outline of a few big rounds together, light along its top edge, the most of it one tone, dark under it; leaves only where one tone or the
 * crown itself ends. @param {Dot} dot @param {() => number} R @param {number[][]} C the rounds: x, y, how wide, how high @param {number} tone its middle's @param {number} cap how deep the light goes @param {number} deep how far down
 * the dark begins, of its height @param {Kind} [kind] @param {number} [far] how far apart the tones are
 */
function mass(dot, R, C, tone, cap, deep, kind = BROAD, far = 1) {
  const top = new Float32Array(200).fill(-1), foot = new Float32Array(200).fill(999), [L, W] = kind, y0 = Math.min(...C.map((c) => c[1] - c[3])), y1 = Math.max(...C.map((c) => c[1] + c[3]));
  for (const [x, y, w, h] of C) for (let i = Math.ceil(-w); i <= w; i++) { const k = Math.round(x + i) + 100, d = h * Math.sqrt(Math.max(0, 1 - (i / w) ** 2)); top[k] = Math.max(top[k], y + d); foot[k] = Math.min(foot[k], y - d); }
  const a = R() * 6.28, at = (/** @type {number} */ x, /** @type {number} */ y) => {
    const k = Math.max(0, Math.min(199, Math.round(x) + 100)), w = Math.sin(x * 0.3 + a) * 1.6;
    return tone + (top[k] - y < cap * (1 - Math.abs(x) * 0.012) + w ? far : y < y0 + (y1 - y0) * deep + w * 1.4 ? -far * 1.15 : 0);
  };
  for (let k = 0; k < 200; k++) for (let y = Math.ceil(foot[k]); y <= top[k]; y++) if (C.some((c) => ((k - 100 - c[0]) / c[2]) ** 2 + ((y - c[1]) / c[3]) ** 2 <= 1)) dot(k - 100, y, at(k - 100, y));
  for (const [x, y, w, h] of C) for (let i = 0, n = Math.round((w + h) * 3.1 / (W * 2.6)); i < n; i++) {
    const t = (i + R() * 0.6) / n * 6.2832, X = x + Math.cos(t) * w * 0.98, Y = y + Math.sin(t) * h * 0.98;
    if (C.some((c) => c[0] !== x && ((X - c[0]) / c[2]) ** 2 + ((Y - c[1]) / c[3]) ** 2 < 0.8)) continue;
    leaf(dot, X, Y, Math.atan2(Math.sin(t) - 0.3, Math.cos(t)), L * (0.8 + R() * 0.4), W, at(X, Math.min(Y, y + h - 1)));
  }
  for (let k = 0; k < 200; k += 3) if (top[k] > 0) { leaf(dot, k - 100, top[k] - cap - 1, R() * 3.14, L, W, tone + (R() < 0.5 ? far : 0)); leaf(dot, k - 100, y0 + (y1 - y0) * deep, R() * 3.14, L, W, at(k - 100, foot[k]) < tone && foot[k] < y0 + (y1 - y0) * deep - 2 ? tone - (R() < 0.5 ? far * 1.15 : 0) : tone); }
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
/** the same, a picture of it at a time @param {boolean} [whole] the whole crowns too (the side view has its own) @returns {Generator<void, Uint8Array>} */
export function* brushSteps(whole = true) {
  const A = new Uint8Array(AW * AH * 4);
  let q = 7919;
  const R = () => (q = (q * 16807) % 2147483647) / 2147483647;
  /** @type {Each} */
  const each = function* ([c, r, n, tall, wide = 1], f) { for (let k = 0; k < n; k++) { f(dotIn(A, (c + k * wide) * SW, r * SH, tall * SH, wide * SW), k); yield; } };
  yield* each(ART.bush, (dot, k) => { // a rounded heap of clumps on a few stems, down to the ground: broad leaves, small ones, long ones going up, by turns
    const kind = [BROAD, SMALL, LONG, BROAD][k % 4], high = [40, 33, 47, 52][k % 4], wide = [25, 28, 21, 23][k % 4];
    for (let i = 0; i < 5; i++) { const u = (i / 4) * 2 - 1; twig(dot, [u * 4, 0], [u * wide * 0.7, high * 0.6], u * 3, 0.9, 2); }
    mass(dot, R, [[0, high * 0.45, wide * 0.8, high * 0.42], [-wide * 0.42, high * 0.33, wide * 0.52, high * 0.31], [wide * 0.44, high * 0.36, wide * 0.5, high * 0.33]], 1.8, 5, 0.3, kind, 0.95);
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
  yield* boughs(R, each);
  yield* more(each);
  if (whole) { yield* trees(R, each); yield* leaves(R, each); }
  return A;
}

/** what the side view's crowns are hung with, and bare trees @param {() => number} R @param {Each} each @returns {Generator<void, void>} */
function* boughs(R, each) {
  yield* each(ART.clump, (dot0) => {
    const dot = /** @type {Dot} */ ((x, y, t) => dot0(x, y, Math.min(t, 4))); // (its twigs in the leaves' own dark: brown ones were holes)
    // a bough's leaves: four to six clumps on a few twigs, the lower before the upper
    const n = 4 + Math.floor(R() * 3), root = [(R() - 0.5) * 16, 10 + R() * 6];
    /** @type {number[][]} */ const E = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + R() * 0.7; E.push([Math.cos(a) * 15.5, 32 + Math.sin(a) * 13]); }
    for (const e of E) twig(dot, root, e, (R() - 0.5) * 8, 0.7, 2);
    E.push([(R() - 0.5) * 6, 33]); E.sort((a, b) => b[1] - a[1]);
    for (const [x, y] of E) { const r = 11 + R() * 3; clump(dot, R, Math.max(r * 1.15 - 28, Math.min(28 - r * 1.15, x)), Math.max(5 + r, Math.min(59 - r, y)), r * 1.15, r * 0.88, 1.8 + (y - 32) * 0.03); }
  });
  yield* each(ART.needles, (dot0) => {
    const dot = /** @type {Dot} */ ((x, y, t) => dot0(x, y, t)); // a pine's: flat boughs one over the other, needles hanging along each
    const n = 5;
    twig(dot, [0, 4], [0, 60], 0, 0.6, 2);
    for (let i = n - 1; i >= 0; i--) { const s = i & 1 ? 1 : -1, y = 17 + (i / (n - 1)) * 34; clump(dot, R, s * (6 + R() * 4), y, 19 - i * 1.4, 8.5, 1.5 + i * 0.2, NEEDLE); }
  });
  yield* bareTrees(each);
}


/** a leaf's, a small one's and a needle's shape in the whole crowns, which are twice as fine */
const FINE = /** @type {Kind} */ ([4.4, 2, 0.25]), FINE_S = /** @type {Kind} */ ([3.2, 1.5, 0.3]), FINE_N = /** @type {Kind} */ ([7, 1.2, 0.55]);
/**
 * One clump of a crown: an uneven round, tilted, lit as a ball is, so its light and its dark lie as crescents: level ones ran together from
 * clump to clump, and a crown was a stack of shelves. @param {Dot} dot @param {() => number} R @param {number} x @param {number} y @param {number} r half its width
 * @param {number} flat how high it is, of that @param {number} tilt @param {number} tone its middle's @param {Kind} kind
 */
function tuft(dot, R, x, y, r, flat, tilt, tone, kind) {
  const [L, W, hang] = kind, p = R() * 6.28, q = R() * 6.28, lx = (R() - 0.6) * 0.8, c = Math.cos(tilt), s = Math.sin(tilt);
  const edge = (/** @type {number} */ t) => 1 + 0.13 * Math.sin(3 * t + p) + 0.08 * Math.sin(5 * t + q);
  /** its tone at a point of it, or -9 out of it @param {number} i @param {number} j */
  const at = (i, j) => {
    const a = (i * c + j * s) / r, b = (j * c - i * s) / (r * flat), k = edge(Math.atan2(b, a)), d = (a * a + b * b) / (k * k);
    if (d > 1) return -9;
    const l = (i / r) * lx + (j / (r * flat)) * 0.8 + Math.sqrt(1 - d) * 0.42;
    return tone + (l > 0.68 ? 1 : l < 0 ? -1 : 0);
  };
  const m = Math.ceil(r * 1.25);
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const t = at(i, j); if (t > -9) dot(x + i, y + j, t); }
  for (let k = 0, n = Math.round((r * (1 + flat) * 3.1) / (W * 2.3)), a0 = R() * 6.28; k < n; k++) { // the leaves along its edge
    const t = a0 + ((k + R() * 0.7) / n) * 6.2832, e = edge(t) * 0.93, a = Math.cos(t) * r * e, b = Math.sin(t) * r * flat * e, i = a * c - b * s, j = a * s + b * c;
    leaf(dot, x + i, y + j, Math.atan2(j / r - hang * 1.2, i / r), L * (0.8 + R() * 0.45), W, Math.max(tone - 1, at(i * 0.93, j * 0.93)));
  }
  for (let k = 0, n = Math.round(r * r * flat * 0.05); k < n; k++) { // and in it, where one tone ends and the next begins
    const t = R() * 6.2832, d = R() * 0.8 * r, i = Math.cos(t) * d, j = Math.sin(t) * d * flat, o = at(i, j + (R() - 0.5) * L * 2.4);
    if (o > -9) leaf(dot, x + i, y + j, t, L * 0.9, W, o);
  }
}
/** a limb, thinner as it goes, its light side to the left @param {Dot} dot @param {number[]} from x, y @param {number[]} to x, y @param {number} w0 how thick @param {number} w1 @param {number} bend */
function limb(dot, [x0, y0], [x1, y1], w0, w1, bend) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  for (let k = 0; k <= n; k++) {
    const t = k / n, r = (w0 + (w1 - w0) * t) / 2, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * bend;
    for (let j = -Math.floor(r); j <= r; j++) for (let i = -Math.floor(r); i <= r; i++) if (i * i + j * j <= r * r + 0.3) dot(x + i, y + j, 2 + (i - j < -r * 0.5 ? 1 : i - j > r * 0.6 ? -1.8 : 0), true);
  }
}
/**
 * The whole crowns, each as it is from first sight to the moment it is passed: its trunk comes on up into it and parts into limbs, which show
 * between its clumps and under them. @param {() => number} R @param {Each} each @returns {Generator<void, void>}
 */
function* trees(R, each) {
  /**
   * @param {Dot} dot @param {{ body: (x: number, y: number) => boolean, big: number, small: number, n: number, few: number, room: number, back: number[][], trunk: number, up: number,
   *   limbs: number, wide: number, kind: Kind }} o body: whether a place is in the crown; big, small: its clumps' sizes; n: how many of the big, few: of the small;
   *   room: how far apart, of their sizes; back: its dark behind; trunk: how thick; up: how high it goes
   */
  const crown = (dot, { body, big, small, n, few, room, back, trunk, up, limbs, wide, kind }) => {
    /** @type {number[][]} */ const C = [];
    const put = (/** @type {number} */ many, /** @type {number} */ r0, /** @type {number} */ r1, /** @type {number} */ far) => {
      for (let i = 0, t = 0; i < many && t < 900; t++) {
        const r = r0 + (r1 - r0) * R(), x = (R() * 2 - 1) * (wide - r), y = 9 + r * 0.8 + R() * (112 - r * 1.7);
        if (!body(x, y) || C.some((q) => Math.hypot(q[0] - x, (q[1] - y) * 1.15) < (q[2] + r) * far)) continue;
        C.push([x, y, r]); i++;
      }
    };
    put(n, big * 0.8, big * 1.15, room); put(few, small * 0.75, small * 1.25, room * 0.94);
    for (const [x, y, r, flat] of back) tuft(dot, R, x, y, r, flat, (R() - 0.5) * 0.6, 0.6, kind);
    for (const q of C) q.push(q[1] + (R() - 0.5) * 34 - (q[2] - small) * 0.6);
    C.sort((a, b) => b[3] - a[3]);
    const hang = (/** @type {number[]} */ [x, y, r]) => tuft(dot, R, x, y, r, 0.8 + R() * 0.22, (R() - 0.5) * 0.9 - x * 0.007, 1.75 + (y - 60) * 0.012 + (R() - 0.5) * 0.5, kind);
    // (some behind its wood, the most of them before it: a limb shows where two of those leave a gap)
    const behind = C.filter((_, i) => i % 5 < 2), before = C.filter((_, i) => i % 5 > 1);
    behind.forEach(hang);
    const x1 = (R() - 0.5) * 10, at = (/** @type {number} */ y) => x1 * (y / up) ** 1.5, far = [...C].sort((a, b) => a[1] - b[1]).filter((q) => Math.abs(q[0]) > 9);
    limb(dot, [0, 0], [x1, up], trunk, 2, 0);
    for (let i = 0; i < Math.min(limbs, far.length); i++) { // (two under all the leaves, the rest up through them)
      const [x, y] = i < 2 ? far[i] : far[2 + Math.floor(((i - 2) / Math.max(1, limbs - 2)) * (far.length - 2))], y0 = Math.max(2 + i * 3, Math.min(up - 8, y - Math.abs(x) * (0.55 + R() * 0.3)));
      limb(dot, [at(y0), y0], [x * 0.95, y + 1], trunk * (0.62 - (y0 / up) * 0.25), 1.8, -Math.abs(x) * 0.1);
    }
    before.forEach(hang);
  };
  const oval = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ w, /** @type {number} */ h) => (/** @type {number} */ x, /** @type {number} */ y) => ((x - cx) / w) ** 2 + ((y - cy) / h) ** 2 < 1;
  yield* each(ART.round, (dot, k) => crown(dot, { // a maple: a full oval, close
    body: oval(0, 64, 46, 50), big: 19, small: 11, n: 8, few: 11, room: 0.78, back: [[0, 74, 33, 0.95], [-17, 54, 22, 0.8], [18, 55, 22, 0.8]], trunk: 7, up: 96, limbs: 7, wide: 57, kind: k & 1 ? FINE_S : FINE }));
  yield* each(ART.wide, (dot, k) => crown(dot, { // an oak: broad, on heavy limbs, the sky between its clumps
    body: (x, y) => oval(0, 50, 54, 62)(x, y) && y > 20 + Math.abs(x) * 0.12, big: 18, small: 10, n: 8, few: 10, room: 0.85, back: k & 1 ? [[8, 74, 24, 0.8], [-18, 56, 20, 0.7]] : [[-6, 78, 25, 0.8], [20, 54, 20, 0.7]], trunk: 8, up: 88, limbs: 9, wide: 58, kind: FINE }));
  yield* each(ART.birch, (dot) => crown(dot, { // small light leaves, loose, on a slim crown: its white trunk is seen to the top
    body: oval(0, 62, 36, 58), big: 13, small: 8, n: 8, few: 12, room: 0.86, back: [[0, 78, 13, 1.2]], trunk: 5, up: 112, limbs: 6, wide: 52, kind: FINE_S }));
  yield* each(ART.pine, (dot0, k) => { // boughs off one stem, each a spray of its own, no two alike: a spruce to the ground, or a white pine, broad and open
    const dot = /** @type {Dot} */ ((x, y, t) => dot0(x, y, t)), H = 248, lean = (R() - 0.5) * 8, open = k & 1;
    twig(dot, [0, 0], [lean, H - 6], 0, 0.8, 4);
    const step = open ? 25 : 18;
    for (let y = H - 14; y > (open ? 36 : 30); y -= step * (0.8 + R() * 0.4)) { // (from its point down, each layer before the one over it)
      const f = y / H, w = open ? 50 * Math.min(1, (1 - f) * 2 + 0.16) * (0.75 + R() * 0.3) : 54 * (1 - f) ** 0.9 + 4, x = lean * f, m = w > 26 ? 3 : w > 14 ? 2 : 1;
      for (const i of m > 2 ? [0, 2, 1] : m > 1 ? [0, 1] : [0]) { const u = m > 1 ? (i / (m - 1)) * 2 - 1 : 0, r = m > 1 ? w * (m > 2 ? 0.46 : 0.6) : Math.max(7, w); const most = 55 - r * 1.1; clump(dot, R, Math.max(-most, Math.min(most, x + u * (w - r) + (open ? (R() - 0.5) * 12 : 0))), y - Math.abs(u) * w * 0.16, r * 1.1, Math.max(7, step * 0.62), 1.6 + f * 0.5 - (m === 3 && i === 1 ? -0.25 : 0), FINE_N); }
    }
  });
}

/** a tree with no leaves on: from where its trunk comes into its crown, up through it, limbs off it all the way around and up, theirs off them, and
 * twigs at the ends of all, each bending up toward the light. Numbers of their own @param {Each} each @returns {Generator<void, void>} */
function* bareTrees(each) {
  let q = 6011;
  const R = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (const [art, wide, thick] of /** @type {[number[], number, number][]} */ ([[ART.bare, 59, 7], [ART.slim, 28, 4]])) yield* each(art, (dot, k) => {
    const mid = 66 + (k & 1) * 6;
    /** how light its wood is there, a crown being round: the twigs up on the sun's side in it, those low down and away from it in the shade, in tufts
     * lighter and darker as a leafy crown's are @param {number} x @param {number} y @param {number} own its own light, by its thickness */
    const lit = (x, y, own) => { const u = x / wide, v = (y - mid) / 60; return Math.round((own + (-u * 0.75 + v * 1.15) + Math.sin(x * 0.17 + k * 2 + y * 0.05) * Math.sin(y * 0.15 + k) * 0.55) * 2.5) / 2.5; };
    /** whether that is inside its crown: a tall oval, widest a little over half way up */
    const inside = (/** @type {number} */ x, /** @type {number} */ y) => y > 4 && (x / wide) ** 2 + ((y - mid) / (y > mid ? 124 - mid : mid + 6)) ** 2 < 1;
    /** one limb, n more times to part @param {number} x @param {number} y @param {number} a which way (up: half pi) @param {number} l how long @param {number} w how thick @param {number} n */
    const limb = (x, y, a, l, w, n) => {
      const steps = Math.ceil(l), bend = (R() - 0.5) * 0.016, side = R() < 0.5 ? 1 : -1, off = n ? (n < 2 && wide > 40 ? 1 : 2) + Math.floor(l / 17) : 0;
      for (let i = 0, next = 0.3 + R() * 0.12, m = 0; i <= steps; i++) {
        const t = i / steps, W = Math.max(1, w * (1 - t * 0.62));
        for (let d = 0; d < W; d++) dot(x + Math.sin(a) * (d - (W - 1) / 2), y - Math.cos(a) * (d - (W - 1) / 2), lit(x, y, W < 1.6 ? 2.1 : d < W * 0.4 ? 3 : d < W * 0.75 ? 1.8 : 0.8), true);
        if (m < off && t >= next) {
          const s = m & 1 ? -side : side;
          limb(x, y, a + s * (0.5 + R() * 0.4), l * (0.42 + R() * 0.2) * (1.15 - t * 0.35), Math.max(1, W * 0.62), n - 1); m++; next += (0.98 - next) / (off - m + 1) * (0.7 + R() * 0.5);
        }
        if (!inside(x, y) && i > 2) break;
        a += bend + (1.571 - a) * (n ? 0.007 : 0.012) + (R() - 0.5) * 0.09; x += Math.cos(a); y += Math.sin(a);
      }
    };
    // its trunk, wandering a little, and what comes off it, the lowest first: long and out, then shorter and steeper toward its top
    const top = 100, lean = (R() - 0.5) * 8, sway = R() * 6.28, n = wide > 40 ? 11 : 9, at = (/** @type {number} */ y) => lean * (y / top) + Math.sin(y * 0.05 + sway) * 1.6 * (y / top) ** 0.6;
    for (let y = 0; y <= top; y += 0.7) { const W = Math.max(1, thick * (1 - (y / top) * 0.85)); for (let d = 0; d < W; d++) dot(at(y) + d - (W - 1) / 2, y, W < 1.6 ? 1.5 : d < W * 0.4 ? 3 : d < W * 0.75 ? 1.8 : 0.8, true); }
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), y = 5 + f * 78 + R() * 5, s = (i + k) & 1 ? 1 : -1;
      limb(at(y), y, 1.571 + s * (1.0 - f * 0.5 + (R() - 0.5) * 0.25), (wide * 1.02) * (1 - f * 0.42) * (0.85 + R() * 0.25), Math.max(1.4, thick * (0.62 - f * 0.3)), 3);
    }
    limb(at(top), top, 1.571 + (R() - 0.5) * 0.3, 24, 1.4, 2);
  });
}

/** the same for a palm, a white pine, a birch and a willow, numbers of their own (added, they changed none of the others) @param {Each} each @returns {Generator<void, void>} */
function* more(each) {
  let q = 4099;
  const R = () => (q = (q * 16807) % 2147483647) / 2147483647;
  yield* each(ART.palm, (dot) => { // a palm's whole head: fronds out of one place, up and over and down, their leaflets hanging, light on the upper ones
    const n = 17, order = [0, 16, 1, 15, 2, 14, 3, 13, 4, 12, 5, 11, 6, 10, 7, 9, 8];
    for (const o of order) {
      const a = -0.75 + (o / (n - 1)) * (Math.PI + 1.5) + (R() - 0.5) * 0.16, L = 27 + R() * 4, up = Math.sin(a), out = Math.cos(a), tone = 1 + Math.max(-0.4, up) * 1.7 + (o & 1 ? 0.45 : -0.35);
      for (let t = 0.05; t <= 1; t += 0.03) {
        const x = out * L * t, y = 33 + up * L * 0.95 * t - (0.25 + Math.abs(out) * 0.75) * 15 * t * t, w = 5.5 * Math.sin(Math.min(1, t * 0.85 + 0.12) * Math.PI) ** 0.6 + 0.8;
        for (let d = 0; d <= w; d += 0.7) { dot(x + (up > 0.8 ? d : out * d * 0.4), y - d * (up > 0.8 ? 0.5 : 1), tone - (d > w * 0.55 ? 0.8 : 0)); if (up > 0.8 || d < w * 0.35) dot(x - (up > 0.8 ? d : out * d * 0.4), y + d * (up > 0.8 ? -0.5 : 1), tone + 0.5); }
      }
    }
  });
  yield* each(ART.shelf, (dot0, k) => { // a white pine's: a soft flat plume, wide and thin, turned up at its end
    const m = k & 1 ? -1 : 1, dot = /** @type {Dot} */ ((x, y, t) => dot0(x * m, y, t));
    for (const [x, y, w, h] of [[-19, 24, 10, 7], [19, 30, 10, 7], [-5, 24, 13, 8], [8, 27, 13, 8], [-12, 36, 11, 7], [13, 41, 11, 7], [0, 43, 12, 8]]) clump(dot, R, x + (R() - 0.5) * 3, y + (R() - 0.5) * 3, w, h, 1.45 + (y - 30) * 0.03, [5, 0.9, -0.9]);
  });
  yield* each(ART.fine, (dot0, k) => { // a birch's: small light leaves in loose hanging rounds, the sky between
    const m = k & 1 ? -1 : 1, dot = /** @type {Dot} */ ((x, y, t) => dot0(x * m, y, t));
    for (const [x, y, w, h] of [[-17, 38, 9, 8], [15, 42, 10, 8], [-1, 50, 11, 8], [0, 32, 11, 9], [-15, 20, 8, 8], [14, 23, 9, 9], [1, 13, 8, 7]]) {
      const X = x + (R() - 0.5) * 5, Y = y + (R() - 0.5) * 4; clump(dot, R, X, Y, w, h, 1.7 + (y - 30) * 0.03, SMALL);
      for (let i = 0; i < 7; i++) leaf(dot, X + (R() - 0.5) * 2.4 * w, Y + (R() - 0.75) * 2.4 * h, R() * 3, 2, 1.1, 1.3 + R() * 1.4);
    }
  });
  yield* each(ART.curtain, (dot0, k) => { // a willow's: strands hanging from a rounded top to all lengths, thin leaves down each
    const m = k & 1 ? -1 : 1, dot = /** @type {Dot} */ ((x, y, t) => dot0(x * m, y, t));
    for (let i = 0; i < 26; i++) { // (the back ones first, darker)
      const f = i / 25, x = ((i * 0.618) % 1 - 0.5) * 50, e = Math.abs(x) / 25, top = 112 - e * e * 26 - R() * 6, end = 4 + (i % 3 ? 20 : 0) + R() * (i % 3 ? 48 : 22) + e * 12, tone = 0.4 + f * 1.1 + (R() - 0.5) * 1.5;
      for (let y = top; y > end; y -= 2.8) { const X = x * (1 + 0.1 * Math.min(1, (top - y) / 40)) + Math.sin(y * 0.05 + i) * 1.6, s = Math.round(y / 2.8) & 1 ? 1 : -1; leaf(dot, X + s * 1.1, y, -1.57 + s * 0.4, 4, y < end + 16 ? 0.8 : 1.5, tone + (y > top - 18 ? 0.9 : y < end + 12 ? -0.4 : 0)); }
    }
    for (const [x, y, w, h] of [[-13, 103, 11, 8], [13, 104, 11, 8], [0, 113, 14, 9]]) clump(dot, R, x, y, w, h, 2.1, [4.2, 1, 0.9]);
  });
}

/** what a tree of several pictures is hung with (treeShapes.js), each a bough's leaves @param {() => number} R @param {Each} each @returns {Generator<void, void>} */
function* leaves(R, each) {
  yield* each(ART.pad, (dot0, k) => { // a broad bough from the side: rounds on top, a ragged level foot, a little sky through it
    const m = k & 1 ? -1 : 1, dot = /** @type {Dot} */ ((x, y, t) => dot0(x * m, y, t)), s = k > 1 ? 1 : 0;
    for (const [x, y, w, h] of [[-15, 22, 12, 10], [15, 21, 12, 10], [-4 + s * 6, 41, 14, 12], [-17, 34, 11, 10], [16, 35, 11, 10], [1, 24, 14, 11], [-9, 14, 10, 7], [9 + s * 3, 13, 10, 7]]) clump(dot, R, x + (R() - 0.5) * 4, y + (R() - 0.5) * 4, w, h, 1.35 + (y - 26) * 0.036, [3.2, 1.5, 0.35]);
  });
  yield* each(ART.spray, (dot0, k) => { // a gum's: long leaves hanging in bunches, ragged below, gaps
    const m = k & 1 ? -1 : 1, dot = /** @type {Dot} */ ((x, y, t, w) => dot0(x * m, y, t, w)), HANG = /** @type {Kind} */ ([5, 1.1, 1.5]);
    for (const [x, y, w, h] of [[0, 46, 15, 11], [-14, 37, 11, 11], [14, 35, 11, 12], [-3, 28, 12, 12], [-14, 20, 8, 10], [12, 18, 8, 10]]) {
      const X = x + (R() - 0.5) * 5, Y = y + (R() - 0.5) * 4; clump(dot, R, X, Y, w, h, 1.45 + (y - 30) * 0.03, HANG);
      for (let i = 0; i < 9; i++) leaf(dot, X + (R() - 0.5) * 1.8 * w, Y - h * (0.7 + R() * 0.5), -1.57 + (R() - 0.5) * 0.5, 5.5, 1.1, 1 + R());
    }
  });
  yield* each(ART.tuft, (dot0, k) => { // a pine's or a cypress's: flat, needles up and out all around, the light on top
    const m = k & 1 ? -1 : 1, dot = /** @type {Dot} */ ((x, y, t) => dot0(x * m, y, t));
    for (const [x, y, w, h] of [[-16, 22, 11, 8], [15, 24, 12, 9], [0, 20, 14, 8], [-9, 35, 12, 10], [9, 38, 12, 10], [0, 46, 9, 8]]) clump(dot, R, x + (R() - 0.5) * 4, y + (R() - 0.5) * 3, w, h, 1.3 + (y - 26) * 0.036, [4.6, 0.9, -0.5]);
  });
  yield* each(ART.frond, (dot0, k) => { // a fir's: a bough falling away to both sides, its needles hanging, longer here and shorter there
    const m = k & 1 ? -1 : 1, dot = /** @type {Dot} */ ((x, y, t) => dot0(x * m, y, t)), HANG = /** @type {Kind} */ ([5, 1, 1.3]);
    for (const [x, y, w, h] of [[-21, 15, 8, 6], [21, 17, 8, 6], [-13, 24, 10, 7], [14, 26, 10, 7], [1, 21, 12, 8], [-6, 35, 10, 8], [7, 38, 9, 7], [0, 48, 7, 7]]) {
      const X = x + (R() - 0.5) * 5, Y = y + (R() - 0.5) * 4; clump(dot, R, X, Y, w, h, 1.4 + (y - 28) * 0.032, HANG);
      for (let i = 0; i < 6; i++) leaf(dot, X + (R() - 0.5) * 1.9 * w, Y - h * (0.8 + R() * 0.6), -1.57 + (x / 30) * 0.7 + (R() - 0.5) * 0.4, 5, 0.9, 0.9 + R() * 0.8);
    }
  });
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
    if (g / n > 127 ? n > 2 || (n && ((x * 7 + y * 13 + level * 5) & 3) < (level > 1 ? n - 1 : n)) : n > 1) { B[o] = g / n > 127 ? t / n : toneOf(t / n); B[o + 1] = g / n > 127 ? 255 : 0; B[o + 3] = 255; }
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
  for (const [c, r, n, tall] of Object.values(ART)) if (r < CROWNS) for (let k = 0; k < n; k++) { // (a crown is all of its cell: crowns.js FILLS)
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
