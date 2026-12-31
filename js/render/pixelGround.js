// The ground in the pixel style, drawn as pixel art at the art resolution: grass tufts and blades,
// clover, thin bare spots, pebbles and roots on the trails, mud clods with water in the ruts, and
// fallen leaves as flecks. Each mark is a few whole art pixels in 3-5 tones of its material,
// seeded by where it lies on the course, so it stays put as the ground goes by. Big areas stay
// flat color: the patches and mown stripes come from sideScenery.js and chaseScenery.js.

import { groundTop } from './sideScenery.js';
import { clamp, mix, rgbToHex } from '../util.js';
import { ramp, posterize, posterizeSteps } from './pixel.js';
import { lineAt } from './sideScenery.js';
import { onLaid } from './sideMapped.js';

/** @typedef {import('./chase.js').Theme} Theme */
/** @typedef {import('./chase.js').Track} Track */
/** @typedef {import('./chase.js').Sample} Sample */
/** @typedef {import('./chaseScenery.js').ChaseScenery} ChaseScenery */
/**
 * The side view, as far as its ground needs it (scene.js).
 * @typedef {{ theme: Theme, dpr: number, track: Track, topDepth: number, wide: number, px: (s: number, l: number) => number, W: number, H: number, dpm: number,
 *   farTreeBase: number, wet?: boolean, race: { weather?: { state(): { snow: number, rain: number } } | null },
 *   inWoods(s: number): boolean, gy(s: number): number, sx(s: number): number, ly(s: number, l: number): number }}
 *   SideScene
 */
/**
 * @typedef {'grass' | 'rough' | 'clover' | 'dry' | 'bare' | 'earthD' | 'earthL' | 'pebble' | 'root' | 'mud' | 'water'
 * | 'leaf' | 'scrub' | 'lawn' | 'tar'} Kind
 */
/**
 * @typedef {{ X: number, Y: number, u: number, v: number, big: boolean }} At where a mark lies, its shape (u, v) and
 * size
 */

const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#a8662a', '#c97a2c'];
/** a hash of (i, salt), 0..1 (shared by the behind view) @param {number} i @param {number} salt */
export const rnd = (i, salt) => {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Pixels collected by color and filled in one path each: (X, Y) are whole art pixels. */
export class PxBatch {
  constructor() { /** @type {Map<string, number[]>} */ this.m = new Map(); }
  /** @param {number} X @param {number} Y @param {string} col @param {number} [w] @param {number} [h] */
  px(X, Y, col, w = 1, h = 1) {
    let r = this.m.get(col);
    if (!r) this.m.set(col, (r = []));
    r.push(X, Y, w, h);
  }
  /** @param {CanvasRenderingContext2D} ctx @param {number} a art pixels per unit of ctx's transform */
  draw(ctx, a) {
    const invA = 1 / a;
    for (const [col, r] of this.m) {
      const len = r.length;
      if (!len) continue;
      ctx.fillStyle = col;
      for (let i = 0; i < len; i += 4) ctx.fillRect(r[i] * invA, r[i + 1] * invA, r[i + 2] * invA, r[i + 3] * invA);
      r.length = 0;
    }
  }
}

/** every color a mark has had: its place in COLS, and there what it is in a picture's memory @type {Map<string, number>} */
const COL = new Map(), /** @type {number[]} */ COLS = [], /** @type {string[]} */ NAMES = [];
/**
 * Marks put in one picture and drawn once: a wide start has twenty thousand pixels of them, and each a call of its own was
 * most of the side view's ground. The same picture as a PxBatch's, whose colors lie over each other in the order they
 * first came: a color's rank here, kept for each pixel put.
 */
class Stamps {
  constructor() {
    this.w = 0; this.h = 0; this.high = 0; this.top = 0; this.bot = 0; this.n = 0; this.off = /** @type {PxBatch | null} */ (null);
    this.rank = new Uint16Array(64); this.d = new Uint32Array(0); this.z = new Uint16Array(0);
    /** @type {HTMLCanvasElement | null} */ this.c = null; /** @type {CanvasRenderingContext2D | null} */ this.x = null; /** @type {ImageData | null} */ this.img = null;
  }
  /** for a picture w by h art pixels, a of them to a unit of ctx's (where they don't lie on whole pixels: drawn one by one)
   * @param {CanvasRenderingContext2D} ctx @param {number} a @param {number} w @param {number} h */
  begin(ctx, a, w, h) {
    this.off = ctx.globalAlpha === 1 && whole(ctx, a) ? null : new PxBatch();
    w = Math.ceil(w); h = Math.ceil(h);
    if (!this.off && (w !== this.w || h > this.h)) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      this.c = c; this.x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
      this.img = this.x.createImageData(w, h); this.d = new Uint32Array(this.img.data.buffer); this.z = new Uint16Array(w * h);
      this.w = w; this.h = h;
    }
    if (this.rank.length < COLS.length + 64) this.rank = new Uint16Array(COLS.length + 256);
    this.rank.fill(0); this.n = 0; this.top = this.high = h; this.bot = 0;
  }
  /** a mark (shapeOf) at X, Y @param {number[]} M @param {number} X @param {number} Y */
  put(M, X, Y) {
    if (this.off) { for (let i = 0; i < M.length; i += 5) this.off.px(X + M[i + 1], Y + M[i + 2], NAMES[M[i]], M[i + 3], M[i + 4]); return; }
    const { w, high, rank, d, z } = this;
    for (let i = 0; i < M.length; i += 5) {
      const k = M[i], R = rank[k] || (rank[k] = ++this.n);
      const x0 = Math.max(0, X + M[i + 1]), x1 = Math.min(w, X + M[i + 1] + M[i + 3]), y0 = Math.max(0, Y + M[i + 2]), y1 = Math.min(high, Y + M[i + 2] + M[i + 4]);
      if (x0 >= x1 || y0 >= y1) continue;
      if (y0 < this.top) this.top = y0;
      if (y1 > this.bot) this.bot = y1;
      for (let y = y0; y < y1; y++) for (let x = x0, o = y * w + x0; x < x1; x++, o++) if (z[o] <= R) { z[o] = R; d[o] = COLS[k]; }
    }
  }
  /** @param {CanvasRenderingContext2D} ctx @param {number} a */
  end(ctx, a) {
    if (this.off) { this.off.draw(ctx, a); this.off = null; return; }
    const { w, top, bot } = this, H = bot - top;
    if (H <= 0) return;
    const x = /** @type {CanvasRenderingContext2D} */ (this.x), sm = ctx.imageSmoothingEnabled;
    x.putImageData(/** @type {ImageData} */ (this.img), 0, 0, 0, top, w, H);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(/** @type {HTMLCanvasElement} */ (this.c), 0, top, w, H, 0, top / a, w / a, H / a);
    ctx.imageSmoothingEnabled = sm;
    this.d.fill(0, top * w, bot * w); this.z.fill(0, top * w, bot * w);
  }
}
/** the page's one */ const STAMPS = new Stamps();
/** whether art pixels lie on whole pixels of ctx's canvas (its own numbers are half as fine) @param {CanvasRenderingContext2D} ctx @param {number} a */
function whole(ctx, a) {
  const t = ctx.getTransform();
  return t.b === 0 && t.c === 0 && Math.abs(t.a / a - 1) < 1e-6 && Math.abs(t.d / a - 1) < 1e-6 && t.e % 1 === 0 && t.f % 1 === 0;
}

/** @type {WeakMap<Theme, ReturnType<typeof makeKit>>} */
const kits = new WeakMap();
/** The tones of each material, dark to light, from the scene palette's own ramps. @param {Theme} theme */
function makeKit(theme) {
  /** @param {string} h @param {number} [n] @param {number} [d] @param {number} [l] */
  const r = (h, n = 9, d, l) => ramp(h, n, d, l).map((p) => rgbToHex(...p));
  const g = r(theme.grass), ro = r(theme.rough), dt = r(theme.dirt), md = r(mix(theme.dirt, '#3e2b1d', 0.5), 7);
  return {
    grass: [g[1], g[2], g[3], g[6], g[7]],
    rough: [ro[1], ro[2], ro[3], ro[6], ro[7]],
    clover: r(mix(theme.rough, '#2f5a2a', 0.5), 5, 0.6, 0.4),
    dry: r(mix(theme.rough, '#c9c46a', 0.5), 5, 0.5, 0.4),
    dirt: [dt[1], dt[2], dt[4], dt[6], dt[7]],
    mud: [md[0], md[1], md[2], md[4]],
    water: [r(mix(theme.sky[1], '#59646e', 0.35), 3)[1], r(mix(theme.sky[1], '#ffffff', 0.4), 3)[1]],
    // a dry country's stones are the trail's own decomposed granite, not gray
    stone: [dt[2], dt[5], dt[7]], // the ground's own tones, never a gray square on it
    scrub: r(mix(theme.rough, '#6f7d5a', 0.7), 5, 0.6, 0.4), // sage and buckwheat
    root: ['#33261c', '#54443a', '#7a6650'],
    lawn: r('#5d8a38', 5, 0.55, 0.45), // watered turf, whatever the country
    tar: ['#55575a', '#7a7c7e', '#8d8b84'], // cracks and grit on asphalt and concrete
  };
}
/** @param {Theme} th */
const kitOf = (th) => { let k = kits.get(th); if (!k) kits.set(th, (k = makeKit(th))); return k; };

/** @type {[number, number, number][][]} stamps: [dx, dy, tone] from the anchor (the foot of the mark) */
const BLADES = [
  [[0, 0, 1], [0, -1, 3]],
  [[0, 0, 0], [1, 0, 1], [1, -1, 3], [0, -1, 2]],
  [[-1, 0, 1], [0, 0, 0], [1, 0, 1], [-1, -1, 2], [0, -1, 3], [1, -1, 2], [0, -2, 4]],
  [[0, 0, 1], [-1, -1, 2], [1, -1, 3]],
  [[0, 0, 0], [0, -1, 1], [1, -2, 3], [-1, -1, 2]],
];
/** @type {[number, number, number][]} */
const CLOVER = [[-1, 0, 1], [0, 0, 0], [1, 0, 1], [-1, -1, 2], [0, -1, 3], [1, -1, 2], [2, 0, 1]];

/** @typedef {ReturnType<typeof makeKit>} Kit */
/** Emit a stamp pattern directly into PxBatch without allocating intermediate arrays.
 * @param {PxBatch} B @param {At} p @param {string[]} T @param {[number, number, number][]} pat */
function emitStamp(B, p, T, pat) {
  const { X, Y } = p;
  for (let i = 0; i < pat.length; i++) {
    const e = pat[i];
    B.px(X + e[0], Y + e[1], T[e[2]]);
  }
}
/** @param {PxBatch} B @param {At} p @param {string[]} T */
function emitBlades(B, p, T) {
  if (p.big) { emitStamp(B, p, T, BLADES[Math.floor(p.u * BLADES.length)]); return; }
  if (p.u > 0.8) { B.px(p.X, p.Y, T[3]); B.px(p.X, p.Y - 1, T[4]); return; }
  B.px(p.X, p.Y, T[p.u < 0.6 ? 1 : 3]);
}
/** @type {Record<Kind, (B: PxBatch, K: Kit, p: At) => void>} */
const DRAW = {
  grass: (B, K, p) => emitBlades(B, p, K.grass),
  rough: (B, K, p) => emitBlades(B, p, K.rough),
  clover: (B, K, p) => emitStamp(B, p, K.clover, CLOVER),
  dry: (B, K, p) => {
    if (p.big && p.v < 0.5) { emitStamp(B, p, K.dry, BLADES[2 + Math.floor(p.u * 3)]); return; } // a standing clump
    B.px(p.X, p.Y, K.dry[2]); B.px(p.X + 1, p.Y - 1, K.dry[3]); if (p.big) B.px(p.X - 1, p.Y, K.dry[1]);
  },
  bare: (B, K, p) => {
    const n = 2 + Math.floor(p.u * (p.big ? 4 : 2));
    B.px(p.X, p.Y, K.dirt[3], n);
    if (p.big) B.px(p.X + 1, p.Y + 1, K.dirt[2], Math.max(1, n - 2));
  },
  earthD: (B, K, p) => B.px(p.X, p.Y, K.dirt[p.u < 0.6 ? 1 : 0], p.big && p.u < 0.5 ? 2 : 1),
  earthL: (B, K, p) => {
    B.px(p.X, p.Y, K.dirt[p.u < 0.7 ? 3 : 4], p.big && p.u < 0.5 ? 2 : 1);
    if (p.big && p.v < 0.3) B.px(p.X + 1, p.Y - 1, K.dirt[4]);
  },
  pebble: (B, K, p) => {
    const S = K.stone;
    if (p.big && p.u < 0.5) { B.px(p.X, p.Y, S[1], 2); B.px(p.X, p.Y - 1, S[2]); B.px(p.X, p.Y + 1, S[0], 2); return; }
    B.px(p.X, p.Y, S[p.u < 0.75 ? 1 : 2]);
    if (p.big) B.px(p.X, p.Y + 1, S[0]);
  },
  root: (B, K, p) => {
    const n = 3 + Math.floor(p.u * 4);
    B.px(p.X, p.Y, K.root[0], n); B.px(p.X + 1, p.Y - 1, K.root[2], Math.max(1, n - 3));
  },
  mud: (B, K, p) => {
    if (p.big) { B.px(p.X, p.Y, K.mud[0], 2); B.px(p.X, p.Y - 1, K.mud[2]); B.px(p.X + 1, p.Y - 1, K.mud[1]); return; }
    B.px(p.X, p.Y, K.mud[p.u < 0.5 ? 0 : 2]);
  },
  water: (B, K, p) => {
    const n = 1 + Math.floor(p.u * (p.big ? 3 : 2));
    B.px(p.X, p.Y, K.water[1], n); B.px(p.X - 1, p.Y + 1, K.water[0], n + 1);
  },
  scrub: (B, K, p) => {
    const T = K.scrub;
    if (!p.big) { B.px(p.X, p.Y, T[1]); B.px(p.X, p.Y - 1, T[3]); return; }
    B.px(p.X - 1, p.Y, T[0], 4); B.px(p.X - 1, p.Y - 1, T[1], 3); B.px(p.X, p.Y - 2, T[3], 2); B.px(p.X + 1, p.Y - 1, T[2]);
  },
  leaf: (B, _K, p) => B.px(p.X, p.Y, AUTUMN[Math.floor(p.u * AUTUMN.length)], p.big && p.v < 0.5 ? 2 : 1),
  lawn: (B, K, p) => emitBlades(B, p, K.lawn),
  tar: (B, K, p) => B.px(p.X, p.Y, K.tar[Math.floor(p.u * 3)], p.big && p.v < 0.4 ? 2 : 1),
};
/** @param {PxBatch} B @param {Theme} th @param {Kind} kind @param {At} p */
const mark = (B, th, kind, p) => DRAW[kind](B, kitOf(th), p);
/** a mark's pixels from where it lies, for Stamps.put: color, x, y, width, height in fives @param {Theme} th @param {Kind} kind
 * @param {{ u: number, v: number }} p @param {boolean} big */
function shapeOf(th, kind, { u, v }, big) {
  /** @type {number[]} */ const M = [];
  const to = { px(/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ col, w = 1, h = 1) {
    let k = COL.get(col);
    if (k === undefined) {
      const c = parseInt(col.slice(1), 16);
      COL.set(col, (k = COLS.length)); NAMES.push(col); COLS.push((0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16)) >>> 0);
    }
    M.push(k, x, y, w, h);
  } };
  mark(/** @type {PxBatch} */ (/** @type {unknown} */ (to)), th, kind, { X: 0, Y: 0, u, v, big });
  return M;
}

/**
 * Patches: smooth noise over the ground (s along the course, l across it, in meters), so marks
 * gather in clumps and drifts rather than lying evenly like static.
 * @param {number} s @param {number} l @param {number} salt
 */
const patch = (s, l, salt) => {
  const x = s / 3.2, y = l / 1.4, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  /** @param {number} i @param {number} j */
  const h = (i, j) => rnd(i * 7919 + j * 104729, salt);
  const a = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * sx, b = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * sx;
  return a + (b - a) * sy;
};
/** how thick marks lie here (0..1) @param {number} s @param {number} l */
const thick = (s, l) => 0.35 + patch(s, l, 24) * 0.9;

/**
 * What lies on grass beside the course (open ground or the woods).
 * @param {number} r @param {number} s @param {number} l @param {boolean} woods @param {boolean} leaves @returns {Kind}
 */
function fieldKind(r, s, l, woods, leaves, dry = false) {
  if (dry && !woods) { // dry golden grass, sage scrub, bare decomposed granite between
    const pc = patch(s, l, 22), pd = patch(s, l, 23);
    if (pc > 0.55 && r < 0.18 + (pc - 0.55) * 1.4) return 'scrub';
    if (pd > 0.62 && r < 0.3) return 'bare';
    return r < 0.88 ? 'dry' : 'rough';
  }
  if (woods) {
    const pl = patch(s, l, 21);
    if (leaves && r < 0.1 + pl * 0.75) return 'leaf'; // drifts of leaves
    if (r > 0.97) return 'root';
    return r < 0.9 - pl * 0.4 ? 'rough' : 'earthL';
  }
  const pc = patch(s, l, 22), pd = patch(s, l, 23);
  if (leaves && r < 0.06) return 'leaf';
  if (pc > 0.62 && r < 0.25 + (pc - 0.62) * 2) return 'clover'; // a clover clump
  if (pd > 0.66 && r < 0.2 + (pd - 0.66) * 2) return r < 0.15 ? 'bare' : 'dry'; // a dry, thin patch
  return r < 0.94 ? 'rough' : 'dry';
}

/** @typedef {{ t: string, wet: number, leaves: boolean, onLine: boolean, edge: boolean, mud: number, dry?: boolean }} Ground */
/** @typedef {(r: number, s: number, l: number, g: Ground, earth: Kind) => Kind | null} Pick */
/** @type {Pick} churned clods, and water lying in the ruts */
const mudKind = (r, s, l, g) => {
  if (r < 0.55) return 'mud';
  return r < 0.55 + clamp(g.wet, 0, 1) * 0.2 && patch(s, l * 2, 26) > 0.5 ? 'water' : 'earthD';
};
/** @type {Pick} */
const grassKind = (r, s, l, g) => {
  // as much detail as the field beside it (fainter, sparser marks left it a flat green slab):
  // the same grass off the line, on it the same turf trodden, more of it dry and worn bare
  if (!g.onLine) return fieldKind(r, s, l, false, g.leaves, g.dry);
  if (r < 0.7) return 'rough';
  return r < 0.88 ? 'dry' : 'bare';
};
/** @type {Pick} */
const woodsKind = (r, s, l, g, earth) => {
  if (g.leaves && r < 0.08 + patch(s, l, 21) * 0.4) return 'leaf';
  if (g.edge && r > 0.9) return 'root';
  return r < 0.97 ? earth : 'pebble';
};
/** @type {Pick} stones lie in stony stretches */
const trailKind = (r, s, l, g, earth) => (r < (patch(s, l, 25) > 0.6 ? 0.55 : g.dry ? 0.985 : 0.94) ? earth : 'pebble');
/** @type {Partial<Record<string, Pick>>} */
const PICK = { grass: grassKind, woods: woodsKind, dirt: trailKind, gravel: trailKind, sand: trailKind };
/**
 * What lies on the course: g.t its terrain; onLine on the worn running line; edge near the side.
 * @param {number} r @param {number} s @param {number} l @param {Ground} g @returns {Kind | null}
 */
function courseKind(r, s, l, g) {
  if (g.t === 'paved' || g.t === 'track') return null;
  if (g.t === 'mud' || (g.onLine && g.mud > 0.45)) return mudKind(r, s, l, g, 'mud');
  if (g.t === 'grass' && g.dry) return r < 0.5 ? 'lawn' : null; // a watered lawn in a dry country (Mt. SAC's)
  return PICK[g.t]?.(r, s, l, g, patch(s, l, 25) < 0.45 ? 'earthD' : 'earthL') ?? null;
}

// --- the side view ------------------------------------------------------------------------
/**
 * A place in the field where a mark may lie: its slot c (half meters across), the draw r it lies there by if under how
 * thick marks are (th, less far off and in snow), where it is, what it is, its own two draws, and its shapes (shapeOf).
 * @typedef {{ c: number, r: number, s: number, ll: number, th: number, kind: Kind, u: number, v: number,
 *   near?: number[], far?: number[] }} Place
 */
/** @typedef {{ w: number, lo: number, hi: number, L: Place[] }} FieldMeter one meter's places, for slots lo to hi */
/** each side view's meters worked out so far @type {WeakMap<object, { of: unknown, th: unknown, m: Map<number, FieldMeter> }>} */
const FIELD = new WeakMap();
/** a view's meters, at most max of them (the oldest go first: those behind)
 * @template T @param {WeakMap<object, { of: unknown, th: unknown, m: Map<number, T> }>} all @param {SideScene} sc @param {number} max */
function keptMeters(all, sc, max) {
  let K = all.get(sc);
  if (!K || K.of !== sc.track || K.th !== sc.theme) all.set(sc, (K = { of: sc.track, th: sc.theme, m: new Map() }));
  for (const k of K.m.keys()) { if (K.m.size <= max) break; K.m.delete(k); }
  return K.m;
}
/**
 * The places of meter m from slot c0 to c1, worked out once: the same every frame, whatever the camera does, and most
 * slots never hold a mark. @param {SideScene} sc @param {Map<number, FieldMeter>} K @param {number} m @param {number} c0 @param {number} c1
 */
function fieldAt(sc, K, m, c0, c1) {
  const had = K.get(m);
  if (had && had.lo <= c0 && had.hi >= c1) return had;
  const tr = sc.track, sm = clamp(m, 0, tr.D), w = tr.widthAt(sm), woods = sc.inWoods(sm), leaves = !!sc.theme.leaves, mapped = !!(/** @type {any} */ (sc).chase?.ready);
  // (some to spare: the camera rises and falls)
  const lo = Math.min(c0 - 6, had?.lo ?? c0), hi = Math.max(c1 + 6, had?.hi ?? c1);
  /** @type {Place[]} */ const L = [];
  for (let c = lo; c < hi; c++) {
    const l = c / 2;
    if (l > -0.5 && l < w + 0.4) continue;
    const key = m * 4099 + c, r = rnd(key, 1), s = m + rnd(key, 2), ll = l + rnd(key, 3) * 0.5, th = (woods ? 0.7 : 0.6) * thick(s, ll);
    if (r <= th && !(mapped && onLaid(/** @type {any} */ (sc), s, ll))) L.push({ c, r, s, ll, th, kind: fieldKind(rnd(key, 4), s, ll, woods, leaves, !!sc.theme.dry), u: rnd(key, 5), v: rnd(key, 6) });
  }
  const F = { w, lo, hi, L };
  K.set(m, F);
  return F;
}

/**
 * The field either side of the course, from the bottom of the screen to the far edge. @param {SideScene} sc @param
 * {CanvasRenderingContext2D} ctx @param {number} s0 @param {number} s1
 */
export function pxFieldSide(sc, ctx, s0, s1) {
  const a = sc.dpr, top = sc.topDepth, B = STAMPS, snow = clamp(sc.race.weather?.state().snow ?? 0, 0, 1);
  const K = keptMeters(FIELD, sc, Math.max(260, (s1 - s0) * 3));
  B.begin(ctx, a, sc.W * a, sc.H * a);
  for (let m = Math.floor(s0 - sc.wide); m < s1 + sc.wide; m++) {
    const yTop = groundTop(/** @type {any} */ (sc), m) * a;
    const c0 = (-Math.ceil((sc.H - sc.gy(m)) / sc.dpm) - 1) * 2, { w, L } = fieldAt(sc, K, m, c0, Math.ceil(top * 2));
    for (const p of L) {
      const { c, r, s, ll, th } = p;
      if (c < c0) continue;
      if (c >= top * 2) break;
      const l = c / 2, far = l > 0 ? clamp((l - w) / (top - w + 1), 0, 1) : 0;
      if (r > th * (1 - far * 0.75) * (1 - snow * 0.8)) continue;
      const Y = Math.round(sc.ly(s, ll) * a);
      if (Y < yTop + 1) continue;
      if (far < 0.45) B.put((p.near ??= shapeOf(sc.theme, p.kind, p, true)), Math.round(sc.px(s, ll) * a), Y);
      else B.put((p.far ??= shapeOf(sc.theme, p.kind, p, false)), Math.round(sc.px(s, ll) * a), Y);
    }
  }
  B.end(ctx, a);
}

const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/**
 * The ground before a building past the field (sidePaint.js), in its picture: as the field's far edge is where they meet, and going on up from there, paler, in
 * the field's own drier and greener patches, tufts and leaves. @param {Uint32Array} px the picture, w across @param {number} w @param {number} is the color
 * that stands for ground in it @param {{ theme: Theme, air: string, foot: number, k: number, s: number, l: number, haze: number }} o foot: the row the field's edge is at; k: pixels a
 * meter; s, l: where on the course's map its left side and its foot are; haze: how much of the air's color is over it at least
 */
export function pxBank(px, w, is, o) { for (const G = bankSteps(px, w, is, o); !G.next().done;); }
/** pxBank, some tenths of a millisecond's worth at a time @param {Uint32Array} px @param {number} w @param {number} is @param {Parameters<typeof pxBank>[3]} o @returns {Generator<void, void>} */
export function* bankSteps(px, w, is, { theme, air, foot, k, s, l, haze }) {
  const STEP = 0.06, n = px.length;
  let most = 0, m = 0;
  for (let i = 0; i < n; i++) { if (px[i] === is) most++; if (i % 200000 === 199999) yield; }
  if (!most) return;
  const on = new Uint32Array(most);
  for (let i = 0; m < most; i++) { if (px[i] === is) on[m++] = i; if (i % 200000 === 199999) yield; }
  const abgr = (/** @type {string} */ c) => { const q = parseInt(c.slice(1), 16); return (0xff000000 | ((q & 255) << 16) | (q & 0xff00) | (q >> 16)) >>> 0; };
  const pale = (/** @type {number} */ up) => clamp(Math.max(0.5, haze) + up * 0.018, 0, 0.72), T = ['#000000', theme.rough, '#ffffff'].map((c) => mix(theme.rough, c, 0.09));
  const C = new Uint32Array(3 * 64);
  const col = (/** @type {number} */ tone, /** @type {number} */ h) => (C[tone * 64 + h] ||= abgr(mix(T[tone], air, h * STEP)));
  for (let q = 0; q < most; q++) {
    if (q % 3000 === 2999) yield;
    const i = on[q];
    const x = i % w, y = (i - x) / w, up = Math.max(0, foot - y) / k, dot = (DOTS[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
    px[i] = col(clamp(Math.floor(patch(s + x / k, l + up * 5, 31) * 3.4 - 0.7 + dot), 0, 2), Math.floor(pale(up) / STEP + dot));
  }
  const ground = new Uint8Array(n);
  for (let q = 0; q < most; q++) { ground[on[q]] = 1; if (q % 200000 === 199999) yield; }
  const seed = Math.round(s * 7 + l * 131);
  for (let q = 0; q < most; q++) {
    if (q % 6000 === 5999) yield;
    const i = on[q], r = rnd(i, seed);
    // (its upper edge in blades, not a ruled line along the wall)
    if (i >= w && !ground[i - w] && r > 0.55) px[i - w] = px[i];
    if (r > 0.016) continue;
    const x = i % w, y = (i - x) / w, up = Math.max(0, foot - y) / k, h = pale(up), M = shapeOf(theme, fieldKind(rnd(i, seed + 1), s + x / k, l + up * 5, false, !!theme.leaves, !!theme.dry), { u: rnd(i, seed + 2), v: rnd(i, seed + 3) }, false);
    for (let j = 0; j < M.length; j += 5) for (let b = 0; b < M[j + 4]; b++) for (let a = 0; a < M[j + 3]; a++) {
      const X = x + M[j + 1] + a, q = (y + M[j + 2] + b) * w + X;
      if (X >= 0 && X < w && ground[q]) px[q] = abgr(mix(NAMES[M[j]], air, h));
    }
  }
}

/**
 * The course surface between a and b: tufts beside the running line, the line worn to earth or
 * churned to mud, pebbles, roots and leaves on the trails.
 * @param {SideScene} sc @param {CanvasRenderingContext2D} ctx @param {number} a0 @param {number} b0
 */
export function pxCourseSide(sc, ctx, a0, b0) {
  const tr = sc.track, st = sc.race.weather?.state(), B = STAMPS, still = sc.wet ? 0.4 : 0;
  const wet = clamp(tr.wet + (st ? st.rain * 0.6 : still), 0, 1), snow = st?.snow ?? 0, dpr = sc.dpr;
  const K = keptMeters(COURSE, sc, Math.max(130, (b0 - a0) * 2)), lie = 1 - snow * 0.6;
  B.begin(ctx, dpr, sc.W * dpr, sc.H * dpr);
  for (let m = Math.floor(a0); m < b0; m++) {
    const sm = clamp(m, 0, tr.D), i = tr.idx(sm), w = tr.widthAt(sm), ln = lineAt(tr, m, w, i);
    const hw = Math.min(w * 0.5, 0.9 + w * 0.04);
    let L = K.get(m);
    if (!L) K.set(m, (L = courseAt(m, w)));
    /** @type {Ground} */
    const g = { t: tr.terr[i], wet, leaves: !!sc.theme.leaves, onLine: false, edge: false, mud: 0, dry: !!sc.theme.dry };
    for (const p of L) {
      if (p.r > p.th * lie) continue;
      g.onLine = Math.abs(p.l - ln.lc) < hw * 1.15; g.edge = p.l < 0.5 || p.l > w - 0.5;
      g.mud = (g.onLine ? ln.mud : ln.firm) + wet * 0.3;
      // (what it is hangs on the ground's wet only in mud: else it's the same till the line moves on or off it)
      const muddy = g.t === 'mud' || (g.onLine && g.mud > 0.45), on = g.onLine ? 1 : 0;
      if (muddy || p.on !== on) {
        const kind = courseKind(p.k, p.s, p.l, g);
        if (kind !== p.kind) { p.kind = kind; p.M = kind && shapeOf(sc.theme, kind, p, true); }
        p.on = muddy ? -1 : on;
      }
      if (p.M) B.put(p.M, Math.round(sc.sx(p.s) * dpr), Math.round(sc.ly(p.s, p.l) * dpr));
    }
  }
  B.end(ctx, dpr);
}
/**
 * A place on the course where a mark may lie: its draw r, under how thick marks are there (th, less in snow), where it is, the
 * draw its kind goes by (k), its own two draws, and the kind it was and its shape (M), on the running line or off it (on: 1 or 0;
 * -1 to be asked again).
 * @typedef {{ r: number, th: number, s: number, l: number, k: number, u: number, v: number, kind: Kind | null, M: number[] | null, on: number }} CoursePlace
 */
/** each side view's meters of course worked out so far @type {WeakMap<object, { of: unknown, th: unknown, m: Map<number, CoursePlace[]> }>} */
const COURSE = new WeakMap();
/** the places of meter m, w wide, worked out once @param {number} m @param {number} w */
function courseAt(m, w) {
  /** @type {CoursePlace[]} */ const L = [];
  for (let c = 0; c < w * 3; c++) {
    const key = m * 7919 + c, r = rnd(key, 1), l = (c + rnd(key, 3)) / 3, s = m + rnd(key, 2), th = 0.55 * thick(s, l);
    if (r <= th) L.push({ r, th, s, l, k: rnd(key, 4), u: rnd(key, 5), v: rnd(key, 6), kind: null, M: null, on: -1 });
  }
  return L;
}

// --- the behind view ----------------------------------------------------------------------
/**
 * @typedef {{ scn: ChaseScenery, a: Sample, q: number, W: number, Hl: number, snow: number, mud: number, rut: number,
 *   woods: boolean, g: Ground, B: PxBatch, gk: ((m: number, off: number) => string | null) | null }} Strip
 */
/**
 * One strip of ground near the camera, into the scenery's art-resolution layer x. Marks are
 * seeded by meter and slot, and more slots open as the ground comes nearer, so marks never jump
 * about: a strip just gains detail as it approaches.
 * @param {ChaseScenery} scn @param {CanvasRenderingContext2D | null} x @param {Sample} a @param {Sample} b
 * @param {{ woods: boolean, fade: number, reach: number, zones?: 'both' | 'field' | 'course', into?: PxBatch | null,
 *   cy?: number }} o
 */
export function pxChaseStrip(scn, x, a, b, { woods, fade, reach, zones = 'both', into = null, cy = Infinity }) {
  const aw = scn.aerial;
  const wxs = scn.wxs, q = scn.lq, grass = a.terr === 'grass' ? 0.4 : 0;
  const wet = wxs ? Math.max(0, wxs.wet) + wxs.rain * 0.3 : 0;
  /** @type {Strip} */
  const S = {
    scn, a, q, W: scn.sc.W * q, woods, B: into ?? new PxBatch(), snow: clamp(wxs?.snow ?? 0, 0, 1),
    // the ground beside the course where the venue's map says what it is (a lawn, a parking lot, trees)
    gk: aw ? (m, off) => { const [x0, y0] = scn.cv.side(scn.cv.at(m), off); return aw.kindM(x0, y0); } : null,
    // marks below the view (under the console) aren't made, nor those a nearer crest hides
    Hl: Math.min((scn.layer?.height ?? Infinity) + 3, cy * q),
    mud: a.mud + grass * wet, rut: a.rut + grass * wet,
    g: { t: a.terr, wet, leaves: !!scn.sc.theme.leaves, onLine: false, edge: false, mud: 0, dry: !!scn.sc.theme.dry },
  };
  for (let m = Math.ceil(a.s); m < b.s; m++) {
    if (zones !== 'field') zoneMarks(S, m, 0, 0, a.hw);
    if (zones === 'course') continue;
    // the field either side in bands a few meters across, each with its own share of marks (one
    // wide zone ran out of marks close up and left the field bare)
    // (far off a meter holds few marks: one band takes the whole field)
    const B0 = S.scn.basis(m, a.hw), ppa = B0 ? B0.k * q : 0;
    const bw = clamp(400 / Math.max(1, Math.min(60, (ppa * ppa) / DENS)), 6, Math.max(6, reach));
    for (const side of [-1, 1]) for (let k = 0, o0 = 0; o0 < reach; k++, o0 += bw) {
      const w = Math.min(bw, reach - o0);
      zoneMarks(S, m, side * (k + 1), side * (a.hw + o0 + w / 2), w / 2);
    }
  }
  if (x) { x.globalAlpha = fade; S.B.draw(x, q); x.globalAlpha = 1; }
}
// marks are drawn full size wherever a meter is more than a few art pixels across: switching to
// specks of a pixel at 14 made the ground near the camera look unlike the rest (a box around it)
const BIG_PPA = 4;
// one mark to this many art pixels of ground, near or far
const DENS = 70;
/**
 * What lies on the field at (s, l): as on any field, or as the venue's map has the ground there.
 * @param {string | null} gk @param {number} r @param {[number, number, boolean]} at s, l, under trees @param {Ground} g
 * @returns {Kind | null}
 */
function groundKind(gk, r, [s, l, woods], g) {
  if (gk === 'asphalt' || gk === 'concrete' || gk === 'roof' || gk === 'track') return r < 0.1 ? 'tar' : null;
  if (gk === 'lawn') return r < 0.08 ? 'clover' : 'lawn';
  if (gk === 'sand') return r < 0.35 ? 'bare' : r < 0.7 ? 'earthL' : 'dry';
  return fieldKind(r, s, l, woods, g.leaves, g.dry);
}
/**
 * The marks on meter m of one zone across: the course (0), or a band of the field either side (-1, 1 next
 * to the course, then -2, 2 and on outward).
 * @param {Strip} S @param {number} m @param {number} zone @param {number} off its center @param {number} half its half
 *   width
 */
function zoneMarks(S, m, zone, off, half) {
  const { scn, a, q, g } = S, Bs = scn.basis(m, off);
  if (!Bs) return;
  const ppa = Bs.k * q, n = Math.min(Math.round(Math.min(60, (ppa * ppa) / DENS) * half * 2), 400);
  // close to the camera one straight-line map can't reach across the whole zone: each meter
  // across gets its own
  /** @type {Map<number, import('./chaseScenery.js').Basis | null> | null} */
  // nor across a wide band of field: bending onto the land and around the bends, its far marks came off
  // the ground into the sky
  const cells = Bs.d < Math.min(half * 4, 30) || (zone && half > 4) ? new Map() : null;
  if (!cells && Math.min(Bs.y - Math.abs(Bs.uy) * half, Bs.y - Math.abs(Bs.uy) * half + Bs.vy) * q > S.Hl) return;
  if (zone) { // a band of field wholly off to one side of the view
    const L = scn.basis(m, off - half), R = scn.basis(m, off + half);
    if (L && R) {
      const xs = [L.x, L.x + L.vx, R.x, R.x + R.vx].map((v) => v * q);
      if (Math.max(...xs) < -3 || Math.min(...xs) > S.W + 3) return;
    }
  }
  /** the art pixel (u, v) from the zone's center lands on, if in view @param {number} u @param {number} v */
  const pixel = (u, v) => {
    const c0 = Math.round(off + u);
    if (cells && !cells.has(c0)) cells.set(c0, scn.basis(m, c0));
    const B = cells ? cells.get(c0) : Bs, du = cells ? off + u - c0 : u;
    if (!B) return null;
    const X = Math.round((B.x + B.ux * du + B.vx * v) * q), Y = Math.round((B.y + B.uy * du + B.vy * v) * q);
    return X < -3 || X > S.W + 3 || Y > S.Hl ? null : [X, Y];
  };
  const gk = zone && S.gk ? S.gk(m, off) : null, woods = gk === 'tree' || (S.woods && !gk);
  if (gk === 'water') return;
  for (let j = 0; j < n; j++) {
    const key = m * 9973 + j * 7 + zone * 100003 + 11, u = (rnd(key, 1) * 2 - 1) * half, v = rnd(key, 2), P = pixel(u, v);
    if (!P) continue;
    const r = rnd(key, 3), s = m + v, l = off + u;
    if (rnd(key, 6) > thick(s, l) * (1 - S.snow * (zone ? 0.97 : 0.85))) continue; // snow lying covers most of it
    g.onLine = Math.abs(u) < a.hw * 0.4; g.edge = Math.abs(u) > a.hw * 0.7;
    g.mud = (g.onLine ? S.rut : S.mud) > 0.6 ? 1 : 0;
    const kind = zone ? groundKind(gk, r, [s, l, woods], g) : courseKind(r, s, l, g);
    // close up, flecks of earth on a trail are flat squares of nearly its own color, and a full
    // cover of them reads as a blotchy grid: keep one in five
    if ((kind === 'earthD' || kind === 'earthL' || kind === 'pebble') && !zone && rnd(key, 7) > 0.08) continue;
    if (kind) mark(S.B, scn.sc.theme, kind, { X: P[0], Y: P[1], u: rnd(key, 4), v: rnd(key, 5), big: ppa > BIG_PPA });
  }
}

// --- sky and distance -----------------------------------------------------------------------
/** The backdrop tile in a few flat tones. @param {HTMLCanvasElement} backTile */
export function flattenScene(backTile) { posterize(backTile, 6); }
/** the same in a few pieces @param {HTMLCanvasElement} backTile */
export const flattenSceneSteps = (backTile) => posterizeSteps(backTile, 6);
/**
 * Clouds in three tones with a stepped fringe, and the far tree line. @param {{ cloudTile?: HTMLCanvasElement | null,
 * farTreeTile?: HTMLCanvasElement | null }} sc
 */
export function flattenFar(sc) { const g = flattenFarSteps(sc); while (!g.next().done); }
/** the same in a few pieces @param {Parameters<typeof flattenFar>[0]} sc @returns {Generator<void, void>} */
export function* flattenFarSteps(sc) {
  yield* posterizeSteps(sc.cloudTile, 3, { alpha: [0, 0.5, 1] }); yield;
  yield* posterizeSteps(sc.farTreeTile, 3);
}
/**
 * a patch tile faded out toward its rim, so its flat shape is rounded, never the tile's box @param {HTMLCanvasElement}
 * c
 */
function rim(c) {
  const x = c.getContext('2d');
  if (!x) return c;
  x.save(); x.globalCompositeOperation = 'destination-in'; x.translate(c.width / 2, c.height / 2);
  x.scale(c.width / 2, c.height / 2);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, '#000'); g.addColorStop(0.45, '#000'); g.addColorStop(0.95, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
  return c;
}
/**
 * The side view's tiles (sideScenery.js): clouds, the middle tree line, the canopy, and the patches
 * and shadows laid on the ground.
 * @param {{ clouds: HTMLCanvasElement, mid: HTMLCanvasElement, canopy?: HTMLCanvasElement | null, litter?: unknown,
 *   blobs: Record<string, HTMLCanvasElement[]>, shadow?: HTMLCanvasElement[] | null, soil?: HTMLCanvasElement[] | null
 *   } | null} S
 */
export function flattenSide(S) { const g = flattenSideSteps(S); while (!g.next().done); }
/** flattenSide a tile at a time, a big one in pieces (Scene.prewarm) @param {Parameters<typeof flattenSide>[0]} S @returns {Generator<void, void>} */
export function* flattenSideSteps(S) {
  if (!S) return;
  yield* posterizeSteps(S.clouds, 3, { alpha: [0, 0.5, 1] }); yield;
  yield* posterizeSteps(S.mid, 4); yield;
  yield* posterizeSteps(S.canopy, 6); yield;
  for (const k in S.blobs) for (const c of S.blobs[k]) { posterize(rim(c), 1, { alpha: [0, 0.2, 0.4] }); yield; }
  S.litter = null; // leaves lie as pixel flecks instead (pxFieldSide)
  for (const c of S.shadow ?? []) { posterize(rim(c), 1, { alpha: [0, 0.15, 0.3] }); yield; } // rimmed, or each tree shadow lay as a box
  for (const c of S.soil ?? []) posterize(rim(c), 1, { alpha: [0, 0.2, 0.35] });
}
/** pxLine's triangles for the 3D picture's stand-in canvas, kept from line to line */
let PXT = new Float64Array(1024);
/**
 * A line in whole device pixels, at least one wide, for the pixel style: a stroked hairline is
 * thinner than a pixel there, and the palette pass broke it into dashes that crawled as the
 * camera moved.
 * @param {CanvasRenderingContext2D} ctx @param {number[]} pts x, y pairs in the context's units @param {string} col
 * @param {number} w the width in the context's units @param {import('./steadyPeople.js').SteadyPeople} [also] told of each piece of it
 * @param {boolean} [whole] its points each put on a whole pixel (a hanging rope's, in the 3D picture, had a kink at every one, that crept along it as you ran)
 */
// eslint-disable-next-line max-params -- a line's own, and who else is to know
export function pxLine(ctx, pts, col, w, also, whole = true) {
  const m = ctx.getTransform(), A = Math.abs(m.a) || 1, n = Math.max(1, Math.round(w * A));
  const rec = /** @type {any} */ (ctx).isRec;
  if (rec) { // the stand-in for the canvas that puts it in the 3D picture: a strip n pixels thick a segment, which it
    // draws in whole pixels anyway (a square a pixel was hundreds of them a rope, every frame)
    // (into a scratch array kept from line to line, its numbers handed on: an array a line was much of a frame's garbage)
    if (PXT.length < pts.length * 12) PXT = new Float64Array(Math.max(pts.length * 12, PXT.length * 2));
    const T = PXT, c0 = n / 2 - (n >> 1);
    let X0 = 0, Y0 = 0, k = 0;
    for (let i = 0; i < pts.length; i += 2) {
      // (on the same pixels the squares were: a square n wide began n >> 1 left of the point)
      const x1 = m.a * pts[i] + m.e, y1 = m.d * pts[i + 1] + m.f, X1 = (whole ? Math.round(x1) : x1) + c0, Y1 = (whole ? Math.round(y1) : y1) + c0;
      if (i) {
        also?.line(Math.round(X0 - c0), Math.round(Y0 - c0), Math.round(X1 - c0), Math.round(Y1 - c0), n);
        const flat = Math.abs(X1 - X0) >= Math.abs(Y1 - Y0), h = n / 2;
        const ox = flat ? 0 : h, oy = flat ? h : 0, ex = flat ? h * Math.sign(X1 - X0 || 1) : 0, ey = flat ? 0 : h * Math.sign(Y1 - Y0 || 1);
        const a0 = X0 - ex, b0 = Y0 - ey, a1 = X1 + ex, b1 = Y1 + ey;
        T[k] = a0 - ox; T[k + 1] = b0 - oy; T[k + 2] = 0; T[k + 3] = 0; T[k + 4] = a1 - ox; T[k + 5] = b1 - oy; T[k + 6] = 0; T[k + 7] = 0;
        T[k + 8] = a1 + ox; T[k + 9] = b1 + oy; T[k + 10] = 0; T[k + 11] = 0; T[k + 12] = a0 - ox; T[k + 13] = b0 - oy; T[k + 14] = 0;
        T[k + 15] = 0; T[k + 16] = a1 + ox; T[k + 17] = b1 + oy; T[k + 18] = 0; T[k + 19] = 0; T[k + 20] = a0 + ox; T[k + 21] = b0 + oy;
        T[k + 22] = 0; T[k + 23] = 0; k += 24;
      }
      X0 = X1; Y0 = Y1;
    }
    const f = ctx.fillStyle; ctx.fillStyle = col; /** @type {any} */ (ctx).fillTris(T, k); ctx.fillStyle = f;
    return;
  }
  /** @type {number[][]} */ const sq = [];
  const path = rec ? { rect: (/** @type {number[]} */ ...r) => sq.push(r) } : new Path2D();
  let X0 = 0, Y0 = 0;
  for (let i = 0; i < pts.length; i += 2) {
    const X1 = Math.round(m.a * pts[i] + m.e), Y1 = Math.round(m.d * pts[i + 1] + m.f);
    if (i) {
      const steps = Math.max(Math.abs(X1 - X0), Math.abs(Y1 - Y0), 1);
      for (let j = i === 2 ? 0 : 1; j <= steps; j++) {
        const x = Math.round(X0 + ((X1 - X0) * j) / steps) - (n >> 1), y = Math.round(Y0 + ((Y1 - Y0) * j) / steps) - (n >> 1);
        path.rect(x, y, n, n); also?.rect(x, y, n, n);
      }
    }
    X0 = X1; Y0 = Y1;
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = col;
  if (rec) for (const r of sq) ctx.fillRect(r[0], r[1], r[2], r[3]); else ctx.fill(/** @type {Path2D} */ (path));
  ctx.restore();
}
