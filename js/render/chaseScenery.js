// The camera behind, cross country: what makes it look like a TV camera following the
// runners around a real course. chase.js draws the course as strips, far to near, and calls
// in here for each one:
//  - the ground: mown stripes and patches of paler, darker and bare grass across the
//    field, and near the camera a real texture (chaseBaked.js) mapped onto the ground in
//    perspective, so it streams past and gets finer with distance; the racing line worn paler,
//    then to earth on bends and climbs; ruts, shine, footprints and puddles when it is wet;
//    fallen leaves under trees
//  - whole trees and their shadows
//  - race day: team tents, parked buses or cars, crowds several deep on the hills and at
//    the finish, crowd barriers and an inflatable arch at the start (drawn by chaseProps.js)
// All detail is seeded from its place on the course (no flicker); what is the same every frame
// is drawn once (chaseBaked.js).

import { inSight } from './standers.js';
import { FIELDS, onGround, onRoad, trackAt } from './xcTracks.js';
import { fanPlace, onGrass } from './dayPlaces.js';
import { clamp, hexInt, mix, shade, rgba, RNG, hashStr } from '../util.js';
import { THING } from './tuftsGL.js';
import { PxBatch, pxChaseStrip, rnd as H1 } from './pixelGround.js';
import { cached, cachedSteps, lookKey } from './bakeCache.js';
import { AUTUMN, TP, TPPM, makeTiles, tileSteps, skyPanoSteps, lineSteps, treeSprites, treeSpriteSteps } from './chaseBaked.js';
import { underTent, barrier, startArch } from './chaseProps.js';
import { PROJ, SIDE, courseClearGrid } from './sceneryShared.js';
import { behindTallAt, tallNear } from './structures.js';
import { PAVED } from '../data/paved.js';
import { aerialWorld, pavedGround } from './aerialWorld.js';
/** @type {WeakMap<object, Vec3[] & { z?: number, cv?: object }>} a tree's shade on the ground */
const SHADE = new WeakMap();

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Sample} Sample */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Tree} Tree */
/** @typedef {import('./chase.js').Proj} Proj */
/** @typedef {import('./chase.js').Weather} Weather */
/** @typedef {import('./chase.js').Vec3} Vec3 */
/** @typedef {import('./chaseBaked.js').TreeSprite} TreeSprite */
/** @typedef {import('./chaseBaked.js').Banded} Banded */
/**
 * A point on the ground and the screen vectors for a meter across (u) and along (v) the course there.
 * @typedef {{ x: number, y: number, ux: number, uy: number, vx: number, vy: number, d: number, k: number,
 *   s: number, off: number }} Basis
 */
/**
 * Something standing by the course on race day.
 * @typedef {{ p: number, x: number, y: number, tx: number, ty: number, side: number, kind: 'tent' | 'bus' | 'car',
 *   team: Parameters<typeof import('./runner.js').kitFor>[0] | null, whose?: number | null, seed: number, margin: number }} Thing
 */
/** @typedef {{ d: number, col: string, fog: Fog, cy?: number }} Look how a strip is drawn: its depth, color and haze (cy: the crest line it is hidden below) */
/** @typedef {Look & { woods: boolean, vw: number, dA: number, dB: number, special: boolean }} Verge */
/** @typedef {{ woods: boolean, vw: number, dA: number, dB: number, special: boolean }} Near */

const TAU = Math.PI * 2;
/** smooth 1D value noise, 0..1 @param {number} x @param {number} salt */
const noise1 = (x, salt) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return H1(i, salt) * (1 - u) + H1(i + 1, salt) * u;
};
const TEX_NEAR = 20; // meters ahead the ground texture reaches (fading over the last 40%)
// in the pixel style the marks go all the way out, beyond TEX_NEAR straight onto the picture: the
// ground looks the same however far off (stopping short left a box around the course near the camera)
const TEX_PIXEL = 600;
// the nearest ground marks are placed from (the camera sees the ground from about 4 m out)
export const NEAR_BASIS = 2;
// A shape r meters across can be laid on the ground with basis() (a straight-line map from one
// point) only while it is small against its distance; close up, the map throws its far side up
// the screen (patches drawn as wedges across the sky), so blob() projects each point of a near one.
/** @param {Basis} B @param {number} r */
export const flatOK = (B, r) => r <= B.d * 0.4;
/** how far through a list of thresholds x is @param {number} x @param {number[]} T */
const rank = (x, T) => { let n = 0; for (let i = 0; i < T.length; i++) if (x >= T[i]) n++; return n; };
/** the shares of a tuft's kinds */ const LEAVES = [0.45, 0.75], BLADES = [0.22, 0.72, 0.9];
/** where groundTo puts its answer */ const SPOT = new Float64Array(3);
/** what tuft() is told of the tuft to make, written over for each
 * @type {{ hw: number, onT: string, edge: number, land?: (off: number) => string | null, at?: number, keep: number, minK: number }} */
const TUFT_O = { hw: 0.5, onT: '', edge: 0, land: undefined, at: undefined, keep: 0.5, minK: 0.5 };
/** which texture a stretch of course gets @param {string} terr @param {number} mud */
const courseTex = (terr, mud) => {
  if (terr === 'mud' || (mud > 0.6 && terr !== 'paved')) return 'mud';
  if (terr === 'grass') return 'trample';
  return terr === 'woods' || terr === 'dirt' ? 'dirt' : 'grit';
};
/**
 * The racing line at a sample: how worn (I), half its width and its center. It hugs the inside of
 * bends, and where the field has cut a line into soft ground (mud lines) it follows that.
 * @param {Sample} q @param {number} mud
 */
function lineAt(q, mud) {
  const k = q.a.k, bend = clamp(Math.abs(k) * 22, 0, 1), climb = clamp(Math.abs(q.g) * 9, 0, 1);
  const I = clamp(0.3 + 0.35 * bend + 0.3 * climb + 0.6 * mud, 0, 1);
  const w = clamp(q.hw * 0.3 + 0.5, 0.7, 3.4) * (0.8 + 0.4 * I);
  const lean = -Math.sign(k) * Math.min(Math.abs(k) * q.hw * 10, 0.42) * q.hw;
  let c = clamp(lean + (noise1(q.s / 31, 503) - 0.5) * q.hw * 0.35, -q.hw + w, q.hw - w);
  if (q.lo !== null && q.hw > w) c = c + (clamp(q.lo, -q.hw + w, q.hw - w) - c) * clamp(q.ck * 2.5, 0, 1);
  return { I, w, c };
}

// Where the race-day things stand: rows of team tents along the run-in and by the start, and
// buses (USA) or cars parked further out. g is the course loop sampled every meter: X, Y, the
// unit tangent TX, TY, the half width hw, the loop length lap and the loop positions of the
// finish and start. Nothing is placed within its margin of any part of the course, so a row
// along one leg never lands on a neighboring leg. Deterministic for a given seed.
/** whether (x, y) is in a footprint [x0, y0, x1, y1, ...] or within m of its walls @param {number[]} p @param {number} x
 * @param {number} y @param {number} m */
function nearHouse(p, x, y, m) {
  if (Math.abs(p[0] - x) + Math.abs(p[1] - y) > 900) return false;
  let o = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ax = p[j], ay = p[j + 1], bx = p[i], by = p[i + 1], dx = bx - ax, dy = by - ay;
    if ((ay > y) !== (by > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) o = !o;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    if ((ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2 < m * m) return true;
  }
  return o;
}

/**
 * @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, TX: ArrayLike<number>, TY: ArrayLike<number>,
 *   hw: ArrayLike<number>, lap: number, finish: number, start: number, teams?: Thing['team'][], seed?: number,
 *   usa?: boolean, ends?: boolean, terr?: ArrayLike<string>, clear?: (x: number, y: number, m: number) => boolean,
 *   taken?: (x: number, y: number) => boolean }} g taken: ground where nothing of the day's is put up
 * @returns {Thing[]}
 */
export function raceDayLayout(g) {
  const { X, Y, TX, TY, hw, lap, terr } = g, R = new RNG(((g.seed ?? 0) | 0) + 91), teams = g.teams ?? [];
  const clear = g.clear ?? courseClearGrid(X, Y, hw, lap, 3, g.ends);
  /** @type {Thing[]} */ const things = [];
  /** @param {number} p0 @param {number} p1 @param {Thing['kind']} kind @param {number} dist @param {number} gap */
  const row = (p0, p1, kind, dist, gap) => {
    for (const side of [1, -1]) {
      let placed = 0;
      for (let p = p0; p < p1; p += gap * R.range(1, 1.6)) {
        const q = ((Math.round(p) % lap) + lap) % lap, d = hw[q] + dist + R.range(-1.5, 1.5);
        if (terr?.[q] === 'track') continue;
        const x = X[q] + TY[q] * side * d, y = Y[q] - TX[q] * side * d;
        if (!clear(x, y, dist * 0.6) || g.taken?.(x, y)) continue;
        const whose = teams.length ? R.next() : null, team = whose === null ? null : teams[Math.floor(whose * teams.length)];
        things.push({ p: q, x, y, tx: TX[q], ty: TY[q], side, kind, team, whose, seed: R.int(0, 1e6), margin: dist * 0.6 });
        placed++;
      }
      if (placed > 3) break; // one side is enough where there's room
    }
  };
  row(g.finish - 330, g.finish - 60, 'tent', 13, 4.2);
  row(g.start - 60, g.start + 90, 'tent', 16, 4.2);
  row(g.start - 160, g.start + 40, g.usa ? 'bus' : 'car', 46, g.usa ? 13.5 : 3.2);
  return things;
}

/** what's baked for a course and style is kept under @param {View['sc']} sc */
export const bakedKey = (sc) => `${lookKey(sc.course)}|${sc.style}|${sc.gfx}|${sc.dpr}`;
/** the ground's tiles for it made ahead, one a step, each put on the picture's own canvas as a pattern once, unseen: a tile
 * is only painted when first used, and the lot at once was a sixth of a second on a slow phone
 * @param {View['sc']} sc @returns {Generator<unknown, void>} */
export function* groundTiles(sc) {
  yield* cachedSteps(`tiles|${bakedKey(sc)}`, function* () {
    const g = tileSteps(sc.theme, sc.gfx === 'real', hashStr(sc.course.id));
    for (;;) {
      const n = g.next();
      if (n.done) return n.value;
      sc.ctx.createPattern(n.value, 'repeat');
      yield;
    }
  });
}

/** tufts()'s bases, kept from row to row @type {Basis} */ const MID = { x: 0.5, y: 0.5, ux: 0.5, uy: 0.5, vx: 0.5, vy: 0.5, d: 0.5, k: 0.5, s: 0.5, off: 0.5 };
/** @type {Basis} */ const MID2 = { ...MID };
const VY = new Float64Array(3);
/**
 * Which of a row's tufts are drawn when it is seen k big (keep: how thick they stand at that size), by where each starts in V, in
 * V's order: kept until one more would be, since most of a far row's are not. @param {TuftRow} T
 * @param {number} k @param {number} keep @returns {number[]}
 */
export function tuftsSeen(T, k, keep) {
  if (k >= T.at && k < T.nextK && keep >= T.keep && keep < T.nextKeep) return T.L;
  const { V, L } = T;
  let c = 0, nk = Infinity, nq = Infinity;
  for (let q = 0, o = 0; q < T.n; q++, o += TUFT) {
    const v = V[o];
    if (v > keep) { if (v < nq) nq = v; continue; }
    if (v >= 0 && keep <= 0) { nq = Number.MIN_VALUE; continue; }
    if (k < V[o + 1]) { if (V[o + 1] < nk) nk = V[o + 1]; continue; }
    L[c++] = o;
  }
  L.length = c; T.at = k; T.keep = keep; T.nextK = nk; T.nextKeep = nq;
  return L;
}
/** each row of tufts made, a number of its own */ let GEN = 0;
/** tuftOrder's, kept */ let KEYS = new Float64Array(512), SEEN = new Uint16Array(512);
/** a row's tufts for the graphics card: order: where each starts in V, those drawn from furthest off first; K: how big the row is seen
 * when each is first drawn; N: things (blades) up to and with it; n: all of them; flat: the sides with leaves or stones; scrub: a bush might hide some; x, y, z: a
 * place in its midst @typedef {{ gen: number, K: number[], N: number[], order: number[], n: number, flat: number, scrub: boolean, x: number, y: number, z: number }} TuftSort */
/** @param {TuftRow} T @param {TuftSort} S @param {number} Q how fast they thicken as the row nears (tuftsTo's keep) */
export function tuftOrder(T, S, Q) {
  const { V, n } = T, O = S.order, K = S.K;
  if (KEYS.length < n) { KEYS = new Float64Array(n * 2); SEEN = new Uint16Array(n * 2); }
  O.length = K.length = S.N.length = n;
  for (let i = 0, o = 0; i < n; i++, o += TUFT) { const a = V[o + 1]; KEYS[i] = K[i] = V[o] < 0 ? a : Math.max(a, 4 + Q * V[o]); }
  // (the numbers alone put in order, then each tuft to its number's place, the first of equals first: a sort that asks of two at a
  // time was a fifth of the grass's work)
  const U = KEYS.subarray(0, n).sort(); SEEN.fill(0, 0, n);
  for (let i = 0; i < n; i++) {
    const k = K[i]; let lo = 0, hi = n;
    while (lo < hi) { const h = (lo + hi) >> 1; if (U[h] < k) lo = h + 1; else hi = h; }
    O[lo + SEEN[lo]++] = i * TUFT;
  }
  S.gen = T.gen; S.n = 0; S.flat = 0; S.scrub = false;
  for (let i = 0; i < T.n; i++) { const o = O[i]; K[i] = U[i]; S.n += V[o + 5] < 4 ? V[o + 14] : 1; S.N[i] = S.n; if (V[o + 5] >= 4) S.flat |= 1 << V[o + 10]; if (V[o + 8] > 0) S.scrub = true; }
  if (T.n) { S.x = V[2]; S.y = V[3]; S.z = V[4]; }
}
/** the row's things in that order into A, THING numbers each: how many @param {TuftRow} T @param {TuftSort} S @param {Float32Array} A */
export function tuftList(T, S, A) {
  const { V, B } = T;
  let w = 0;
  for (const o of S.order) {
    const kind = V[o + 5], blade = kind < 4, nb = blade ? V[o + 14] : 1, H = V[o + 6] * V[o + 7];
    for (let j = 0, e = V[o + 13]; j < nb; j++, e += 3, w += THING) {
      A[w] = V[o + 2] - S.x; A[w + 1] = V[o + 3] - S.y; A[w + 2] = V[o + 4] - S.z;
      if (blade) { A[w + 4] = (j - nb / 2) * 0.012 * V[o + 7]; A[w + 5] = (B[e] * 0.7 + B[e + 1] * 0.3) * H; A[w + 6] = H; A[w + 7] = H * B[e + 2]; }
      else if (kind < 7) { A[w + 4] = B[e] * V[o + 6]; A[w + 5] = B[e + 1] * V[o + 6]; } else A[w + 4] = V[o + 6];
      A[w + 8] = o / TUFT; A[w + 9] = kind; A[w + 10] = V[o + 10];
    }
  }
  return S.n;
}
/** how far toward the lens from a tuft it is looked for a bush (hidByScrub), meters */
const SCRUB_AT = [0.8, 1.6, 2.6, 4];
/** a tuft's numbers, for hidByScrub */ const HID = new Array(12).fill(0.5);
export class ChaseScenery {
  /** @type {Weather | undefined} */ wxs = undefined;
  /** @type {((s: number, off: number, x: number, y: number, k: number) => void) | undefined} each grass tuft's spot and
   * where on the picture it stands, as it is drawn (tools/groundcheck.mjs) */ probe = undefined;
  /** @type {{ on: unknown[], R: (TuftRow | undefined)[], ahead?: number } | undefined} tufts' rows kept from frame to frame */ _rows;
  /** @type {HTMLCanvasElement | null} */ layer = null;
  /** @type {Ctx | null} */ lctx = null;
  /** @type {Ctx | null} */ lx = null;
  lq = 1; lW = 0; lHv = 0; lTop = 0; warmK = 0;
  /** @type {Generator<unknown, void> | undefined} what warm makes, under way */ warmG;
  /** @type {{ a: Sample, b: Sample, o: Near } | null} */ pend = null;
  /** @type {Thing[] | null} */ things = null;
  /** the far tents' shades, for a ground @type {{ G: unknown, M: Map<Thing, Item> } | undefined} */ _shades;
  /** the deep crowd by the meter, for a theme @type {{ th: unknown, at: Map<number, Item[]> } | undefined} */ _crowd;
  /** @type {string | null} */ skyKey = null;
  /** @type {{ c: HTMLCanvasElement, q: number } | null} */ pano = null;
  /** @type {string | null} */ tlKey = null;
  /** @type {(HTMLCanvasElement & { q: number })[] | null} */ tl = null;
  /** the sky and tree lines of a new height, under way (chaseBaked.js)
   * @type {{ [k in 'sky' | 'lines']?: { key: string, g: Generator<unknown, unknown> } }} */ later = {};
  /** @type {Record<string, TreeSprite[]>} */ spr = {};

  /** @param {View} cv */
  constructor(cv) {
    const sc = cv.sc;
    this.cv = cv; this.sc = sc; this.th = sc.theme; this.real = sc.gfx === 'real';
    this.seed = hashStr(sc.course.id);
    this.stripeAng = H1(this.seed, 1) * Math.PI;
    this.stripeW = 4 + H1(this.seed, 2) * 2.5;
    this.stripeK = 0.05 + H1(this.seed, 3) * 0.035;
    /** the far ground's marks, batched (farBatch) @type {{ field: PxBatch, course: PxBatch }} */
    this.far = { field: new PxBatch(), course: new PxBatch() };
    /** the venue's ground from above, where it has a map of it */
    this.aerial = aerialWorld(sc.course, sc.race.plan);
    // what's baked once for a course and style, and kept for the next race there (bakeCache.js)
    this.bk = bakedKey(sc);
    const T = cached(`tiles|${this.bk}`, () => makeTiles(this.th, this.real, this.seed));
    /** @type {Record<string, CanvasPattern>} */ this.pat = {};
    for (const k in T) this.pat[k] = /** @type {CanvasPattern} */ (sc.ctx.createPattern(T[k], 'repeat'));
  }

  // ------------------------------------------------------------ helpers
  /** how far ahead of the camera a sample is @param {Sample} a */
  near(a) { return a.s - (this.cv.cs ?? 0); }
  /** how wet the ground is */
  /** how wet the ground looks: the weather's, or what lies from earlier rain (ruts, darker mud) */
  wet() {
    const w = this.wxs, now = w ? Math.max(0, w.wet) + w.rain * 0.3 : 0;
    return Math.max(now, (this.sc.lying ?? 0) * 0.6);
  }
  /**
   * Screen point and screen vectors for one meter across (u) and one meter along (v) the course.
   * None for ground nearer the camera than `near` m (by default NEAR_BASIS: below the bottom of
   * the picture, where the straight-line map is so steep that marks placed with it land all over).
   * @param {number} s @param {number} off @param {number} [near] @param {Basis | null} [out] put in this one, not a new one
   * @returns {Basis | null}
   */
  basis(s, off, near = NEAR_BASIS, out = null) {
    const cv = this.cv, A = cv.at(s), B = cv.at(s + 1), z0 = cv.z(s), z1 = cv.z(s + 1);
    cv.sideTo(A, off); const x0 = SIDE[0], y0 = SIDE[1];
    cv.sideTo(A, off + 1); const x1 = SIDE[0], y1 = SIDE[1];
    cv.sideTo(B, off); const x2 = SIDE[0], y2 = SIDE[1];
    const land = !!cv.terrain, hA = land ? cv.hw(s) : 0;
    // on the ground as it is drawn there (fieldZ): at the course's own height, a tuft beside it across a hillside hung
    // in the air over the downhill side
    if (!cv.projTo(x0, y0, cv.fieldZ(x0, y0, z0, off, hA)) || PROJ[2] < near) return null;
    const x = PROJ[0], y = PROJ[1], d = PROJ[2], k = PROJ[3];
    if (!cv.projTo(x1, y1, cv.fieldZ(x1, y1, z0, off + 1, hA))) return null;
    const ux = PROJ[0] - x, uy = PROJ[1] - y;
    if (!cv.projTo(x2, y2, cv.fieldZ(x2, y2, z1, off, land ? cv.hw(s + 1) : 0))) return null;
    const vx = PROJ[0] - x, vy = PROJ[1] - y;
    if (!out) return { x, y, ux, uy, vx, vy, d, k, s, off };
    out.x = x; out.y = y; out.ux = ux; out.uy = uy; out.vx = vx; out.vy = vy; out.d = d; out.k = k; out.s = s; out.off = off;
    return out;
  }
  /** basis(m, off, 0.4, out)'s d, k and vy (the rest left as it was), for the tufts' rows: left, middle and right of each
   * (g 0, 1, 2), its points on the ground kept while the row is near @param {number} m @param {number} g @param {number} off
   * @param {Basis} out @returns {Basis | null} */
  rowBasis(m, g, off, out) {
    const cv = this.cv, K = (this._rowAt ??= { G: null, T: null, P: new Float64Array(256 * 3 * 10).fill(NaN) }), P = K.P, o = ((m & 255) * 3 + g) * 10;
    if (K.G !== cv.gnd || K.T !== cv.terrain) { K.G = cv.gnd; K.T = cv.terrain; P.fill(NaN); }
    if (P[o] !== m) {
      const A = cv.at(m), B = cv.at(m + 1), z0 = cv.z(m), z1 = cv.z(m + 1), land = !!cv.terrain, hA = land ? cv.hw(m) : 0;
      P[o] = m;
      for (let i = 0; i < 3; i++) {
        const f = i === 1 ? off + 1 : off, q = o + 1 + i * 3;
        cv.sideTo(i === 2 ? B : A, f); const x = SIDE[0], y = SIDE[1];
        P[q] = x; P[q + 1] = y; P[q + 2] = cv.fieldZ(x, y, i === 2 ? z1 : z0, f, i === 2 && land ? cv.hw(m + 1) : hA);
      }
    }
    if (!cv.projTo(P[o + 1], P[o + 2], P[o + 3]) || PROJ[2] < 0.4) return null;
    const y = PROJ[1], d = PROJ[2], k = PROJ[3];
    if (!cv.projTo(P[o + 4], P[o + 5], P[o + 6]) || !cv.projTo(P[o + 7], P[o + 8], P[o + 9])) return null;
    out.vy = PROJ[1] - y; out.d = d; out.k = k;
    return out;
  }
  /** @type {{ G: any, T: any, P: Float64Array } | undefined} */ _rowAt;
  /** the ground at s (A: cv.at(s)), off m across, as it is drawn (as basis() puts it), into SPOT
   * @param {import('./chase.js').At} A @param {number} s @param {number} off */
  groundTo(A, s, off) {
    const cv = this.cv;
    let o = off;
    if (o * A.k < 0) {
      const lim = 0.75 / Math.abs(A.k), u = Math.abs(o), knee = lim * 0.5;
      if (u > knee) o = (o < 0 ? -1 : 1) * (knee + (lim - knee) * Math.tanh((u - knee) / (lim - knee)));
    }
    const x0 = A.x + A.ty * o, y0 = A.y - A.tx * o;
    SPOT[2] = cv.fieldZ(x0, y0, cv.z(s), off, cv.terrain ? cv.hw(s) : 0); SPOT[0] = x0; SPOT[1] = y0;
  }
  /**
   * A blob on the ground: center (u, v) meters from the basis, radius r, a wobbly outline of n points.
   * @param {Ctx | Path2D | { moveTo(x: number, y: number): void, lineTo(x: number, y: number): void, closePath(): void
   *   }} ctx
   * @param {Basis} B @param {[number, number, number]} at u, v, r @param {number} salt @param {number} [n]
   */
  blob(ctx, B, [u, v, r], salt, n = 9) {
    const cv = this.cv, exact = !flatOK(B, r + Math.hypot(u, v)), pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, rr = r * (0.72 + 0.5 * H1(salt * 13 + i, 17));
      const du = u + Math.cos(a) * rr, dv = v + Math.sin(a) * rr * 0.8;
      if (!exact) { pts.push(B.x + B.ux * du + B.vx * dv, B.y + B.uy * du + B.vy * dv); continue; }
      const s = B.s + dv, off = B.off + du, [x, y] = cv.side(cv.at(s), off), p = cv.proj(x, y, cv.fieldZ(x, y, cv.z(s), off, cv.terrain ? cv.hw(s) : 0));
      if (!p) return; // reaching behind the camera: off the bottom of the picture anyway
      pts.push(p.x, p.y);
    }
    for (let i = 0; i < pts.length; i += 2) {
      if (i) ctx.lineTo(pts[i], pts[i + 1]); else ctx.moveTo(pts[i], pts[i + 1]);
    }
    ctx.closePath();
  }
  /**
   * Fill the ground quad between two course samples and two offsets with a texture, mapped in
   * perspective: two triangles, each with the exact affine map from texture to screen.
   * @param {Ctx} ctx @param {CanvasPattern} pat @param {Sample} a @param {Sample} b @param {[number, number, number]}
   *   o o0, o1, alpha
   */
  texQuad(ctx, pat, a, b, [o0, o1, alpha]) {
    const cv = this.cv, P = [];
    for (const [q, off] of /** @type {[Sample, number][]} */ ([[a, o0], [a, o1], [b, o1], [b, o0]])) {
      const p = cv.proj(...cv.edge(q, off, 0.02)); if (!p) return;
      P.push(p);
    }
    const base = Math.floor(a.s / TP) * TP, ou = Math.floor(o0 / TP) * TP;
    const tA = -(a.s - base) * TPPM, tB = -(b.s - base) * TPPM, u0 = (o0 - ou) * TPPM, u1 = (o1 - ou) * TPPM;
    const T = [[u0, tA], [u1, tA], [u1, tB], [u0, tB]];
    ctx.globalAlpha = alpha; ctx.fillStyle = pat;
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
      const t0 = T[i], t1 = T[j], t2 = T[k], p0 = P[i], p1 = P[j], p2 = P[k];
      const ux = t1[0] - t0[0], uy = t1[1] - t0[1], vx = t2[0] - t0[0], vy = t2[1] - t0[1], det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-6) continue;
      const px1 = p1.x - p0.x, py1 = p1.y - p0.y, px2 = p2.x - p0.x, py2 = p2.y - p0.y;
      const A = (px1 * vy - px2 * uy) / det, C = (px2 * ux - px1 * vx) / det;
      const Bm = (py1 * vy - py2 * uy) / det, D = (py2 * ux - py1 * vx) / det;
      if (!isFinite(A + C + Bm + D)) continue;
      // grow the triangle a hair about its center so neighbors overlap instead of leaving seams
      const cxT = (t0[0] + t1[0] + t2[0]) / 3, cyT = (t0[1] + t1[1] + t2[1]) / 3;
      const sz = Math.max(4,
          Math.min(Math.hypot(px1, py1), Math.hypot(px2, py2), Math.hypot(p2.x - p1.x, p2.y - p1.y)));
      const g = 1 + 1.2 / sz;
      ctx.save();
      ctx.transform(A, Bm, C, D, p0.x - A * t0[0] - C * t0[1], p0.y - Bm * t0[0] - D * t0[1]);
      ctx.beginPath();
      [t0, t1, t2].forEach((t, n) => {
        const x = cxT + (t[0] - cxT) * g, y = cyT + (t[1] - cyT) * g;
        if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ the field beside the course
  /**
   * One strip of shoulder (already filled flat by chase.js): stripes, patches, snow, and texture near.
   * @param {Ctx} ctx @param {Sample} a @param {Sample} b @param {Verge} o
   */
  verge(ctx, a, b, o) {
    const cv = this.cv, near = this.near(a), L = a.hw + o.vw, snow = this.wxs?.snow ?? 0;
    // no mown stripes: in pixel art the faint bands came out as hard-edged boxes across the field
    if (!o.woods && !o.special && near < 150 && !this.sc.pp) this.stripes(ctx, a, b, o, near);
    if (near < 55 && !o.special) this.patches(ctx, a, b, o, near);
    if (snow > 0.03) { // snow lying on the grass
      ctx.globalAlpha = clamp(snow * 0.85, 0, 0.85);
      cv.poly(ctx, [cv.edge(a, -L), cv.edge(b, -L), cv.edge(b, L), cv.edge(a, L)], o.fog('#eef1f6', o.d));
      ctx.globalAlpha = 1;
    }
    if (near < TEX_NEAR && this.lx) this.nearStrip(this.lx, a, b, o);
    else if (this.sc.pixel && near < TEX_PIXEL && !o.special) pxChaseStrip(this, null, a, b,
        { woods: o.woods, fade: 1, reach: o.vw, zones: 'field', into: this.farBatch('field'), cy: o.cy });
  }
  /**
   * Mown stripes across open grass, at a fixed angle on the map, so they don't follow the course
   * around its bends; they fade into the haze.
   * @param {Ctx} ctx @param {Sample} a @param {Sample} b @param {Verge} o @param {number} near
   */
  stripes(ctx, a, b, o, near) {
    const cv = this.cv, dx = Math.cos(this.stripeAng), dy = Math.sin(this.stripeAng), w = this.stripeW, L = a.hw + o.vw;
    const ends = [a, b].map((q) => ({ p: q.a.x * dx + q.a.y * dy, n: q.a.ty * dx - q.a.tx * dy }));
    /** the stripes an end crosses @param {{ p: number, n: number }} e */
    const range = ({ p, n }) => {
      const v1 = p - L * n, v2 = p + L * n;
      return [Math.floor(Math.min(v1, v2) / w), Math.floor(Math.max(v1, v2) / w)];
    };
    /**
     * where stripe k crosses an end, as offsets @param {{ p: number, n: number }} e @param {number} k @returns
     * {number[] | null}
     */
    const span = ({ p, n }, k) => {
      if (Math.abs(n) < 1e-3) return Math.floor(p / w) === k ? [-L, L] : null;
      const o1 = (k * w - p) / n, o2 = ((k + 1) * w - p) / n, lo = Math.min(o1, o2), hi = Math.max(o1, o2);
      return hi < -L || lo > L ? null : [Math.max(-L, lo), Math.min(L, hi)];
    };
    /** a stripe that misses one end meets it at the edge it leaves by @param {number[] | null} X */
    const pin = (X) => ((X?.[0] ?? 0) < 0 ? [-L, -L] : [L, L]);
    const [ra, rb] = ends.map(range);
    ctx.beginPath();
    let any = false;
    for (let k = Math.min(ra[0], rb[0]); k <= Math.max(ra[1], rb[1]); k++) {
      const A = k & 1 ? null : span(ends[0], k), B = k & 1 ? null : span(ends[1], k);
      if (!A && !B) continue;
      const [A0, A1] = A ?? pin(B), [B0, B1] = B ?? pin(A);
      any = cv.path(ctx, [cv.edge(a, A0), cv.edge(b, B0), cv.edge(b, B1), cv.edge(a, A1)]) || any;
    }
    if (!any) return;
    const fadeK = clamp(1 - near / 150, 0, 1), k = this.stripeK * (this.real ? 1 : 1.3) * (0.35 + 0.65 * fadeK);
    ctx.fillStyle = ctx.strokeStyle = o.fog(shade(o.col, k * Math.min(1, fadeK * 4)), o.d);
    ctx.fill();
    ctx.lineWidth = 1 / (ctx.getTransform().a || 1); ctx.stroke(); // no seam where it meets the next strip's piece
  }
  /**
   * Patches: yellow-green, deep green, damp and thin bare ground, seeded per meter; one path per
   * kind of patch for the strip.
   * @param {Ctx} ctx @param {Sample} a @param {Sample} b @param {Verge} o @param {number} near
   */
  patches(ctx, a, b, { woods, vw, col, fog, d }, near) {
    const th = this.th, step = near < 30 ? 1 : 2;
    /** @type {[Basis, number, number][][]} */ const P = [[], [], [], []];
    for (let m = Math.ceil(a.s / step) * step; m < b.s; m += step) {
      for (let j = 0; j < 2; j++) {
        const salt = m * 7 + j;
        if (H1(salt, 301) > 0.75) continue;
        const side = H1(salt, 302) < 0.5 ? -1 : 1, off = side * (a.hw + 0.5 + H1(salt, 303) * Math.min(vw, 40));
        const B = this.basis(m, off, 0.35), r = (1.2 + H1(salt, 304) * 2.8) * step;
        if (B && B.k >= 0.5) P[rank(H1(salt, 305), [0.35, 0.7, 0.88])].push([B, r, salt]);
      }
    }
    const kinds = woods ? [shade(col, -0.12), mix(col, th.dirt, 0.35), shade(col, -0.12), mix(col, th.dirt, 0.35)]
      : [mix(col, '#c9c46a', 0.22), shade(mix(col, '#2f5a2a', 0.2), -0.06), shade(mix(col, '#3c4a38', 0.3), -0.1),
          mix(col, th.dirt, 0.4)];
    P.forEach((list, i) => {
      /** @param {number} rk @param {number} dSalt @param {number} t */
      const fill = (rk, dSalt, t) => {
        ctx.beginPath(); for (const [B, r, salt] of list) this.blob(ctx, B, [0, 0, r * rk], salt + dSalt);
        ctx.fillStyle = fog(mix(col, kinds[i], t), d); ctx.fill();
      };
      if (!list.length) return;
      fill(1, 0, this.real ? 0.5 : 0.6);
      if (this.real && near < 32) fill(0.6, 3, 0.75);
    });
  }

  // ------------------------------------------------------------ texture near the camera
  // Texture mapped in perspective is the costliest thing here, so it goes into a layer at
  // reduced resolution, put over the ground once all of it is drawn. Each strip first
  // clears the layer where it covers it, so ground beyond a crest stays hidden.
  /** @param {number} W @param {number} Hv @param {number} dpr */
  beginLayer(W, Hv, dpr) {
    const q = this.sc.pixel ? 1 : 0.5, w = Math.ceil(W * dpr * q), h = Math.ceil(Hv * dpr * q);
    // pixel style: at the art resolution
    let x = this.lctx;
    if (x?.canvas.width !== w || x.canvas.height !== h) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      x = this.lctx = /** @type {Ctx} */ (c.getContext('2d'));
      // nearest texels: nearly three times cheaper than filtered in perspective, and the layer is
      // smoothed when it is scaled up onto the screen anyway
      x.imageSmoothingEnabled = false;
      this.layer = c;
    }
    this.lq = dpr * q; this.lW = W; this.lHv = Hv;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h);
    x.setTransform(this.lq, 0, 0, this.lq, 0, 0);
    this.lx = x; this.lTop = Hv;
  }
  /**
   * The marks on the ground beyond the layer, every strip's in one batch (drawn strip by strip they
   * cost a third of the frame), each left out where a nearer crest hides it.
   * @param {'field' | 'course'} k
   */
  farBatch(k) { return this.far[k]; }
  /**
   * The marks on a stretch of the course outside the one in view (where it comes back near), into
   * the far batch: flush it after. @param {{ s: number, hw: number, terr: string, mud: number, rut: number }} a @param {{ s: number }} b @param
   * {number} cy
   */
  otherCourse(a, b, cy) {
    if (!this.lq) return;
    pxChaseStrip(this, null, /** @type {Sample} */ (/** @type {unknown} */ (a)), /** @type {Sample} */ (/** @type {unknown} */ (b)),
        { woods: false, fade: 1, reach: 0, zones: 'course', into: this.far.course, cy });
  }
  /** @param {Ctx} ctx @param {'field' | 'course'} k */
  flushFar(ctx, k) { if (this.lq) this.far[k].draw(ctx, this.lq); }
  /** @param {Ctx} ctx */
  endLayer(ctx) {
    const x = this.lx, L = this.layer;
    if (!x || !L) return;
    if (this.pend) { const P = this.pend; this.pend = null; this.nearDraw(x, P.a, P.b, P.o); }
    const top = Math.max(0, Math.floor(this.lTop) - 2), q = this.lq;
    if (top < this.lHv) ctx.drawImage(L, 0, top * q, L.width, L.height - top * q, 0, top, this.lW, this.lHv - top);
    this.lx = null;
  }
  /**
   * One near strip of ground into the layer. Strips come far to near; two neighbors are drawn as
   * one (fewer, bigger fills).
   * @param {Ctx} x @param {Sample} a @param {Sample} b @param {Near} o
   */
  nearStrip(x, a, b, o) {
    const P = this.pend;
    this.pend = null;
    if (P?.a === b && !P.o.special && !o.special) { this.nearDraw(x, a, P.b, o); return; }
    if (P) this.nearDraw(x, P.a, P.b, P.o);
    this.pend = { a, b, o };
  }
  /** the field, the course and what lies on them @param {Ctx} x @param {Sample} a @param {Sample} b @param {Near} o */
  nearDraw(x, a, b, o) {
    const cv = this.cv, near = this.near(a), L = a.hw + o.vw;
    // clear what farther strips put where this one lies
    x.globalCompositeOperation = 'destination-out';
    cv.poly(x, [cv.edge(a, -L, -o.dA), cv.edge(b, -L, -o.dB), cv.edge(b, L, -o.dB), cv.edge(a, L, -o.dA)], '#000');
    x.globalCompositeOperation = 'source-over';
    if (o.special) return;
    const p = cv.proj(...cv.edge(b, 0)); if (p) this.lTop = Math.min(this.lTop, p.y - 0.4 * p.k);
    if (this.sc.pixel) { this.nearPixel(x, a, b, { woods: o.woods, fade: 1, reach: o.vw }); return; }
    const fade = clamp((TEX_NEAR - near) / (TEX_NEAR * 0.4), 0, 1), reach = Math.min(o.vw, 6 + near * 1.3);
    for (const side of [-1, 1]) {
      const o0 = side * a.hw, o2 = side * (a.hw + reach);
      this.texQuad(x, o.woods ? this.pat.litter : this.pat.verge, a, b, [Math.min(o0, o2), Math.max(o0, o2), fade]);
    }
    if (this.th.leaves && near < 22) this.leafScatter(x, a, b, [o.woods ? 9 : 3, a.hw, a.hw + 7], fade);
    this.nearCourse(x, a, b, fade);
  }
  /** the course near the camera @param {Ctx} x @param {Sample} a @param {Sample} b @param {number} fade */
  nearCourse(x, a, b, fade) {
    const near = this.near(a), terr = a.terr, grassy = terr === 'grass', wet = this.wet(), soak = grassy ? wet * 0.4 :
        0;
    const mud = clamp(a.mud + soak, 0, 1.2), rut = clamp(a.rut + soak, 0, 1.2);
    this.texQuad(x, this.pat[courseTex(terr, mud)], a, b, [-a.hw, a.hw, fade]);
    if (grassy && rut > 0.45) this.texQuad(x, this.pat.mud, a, b,
        [-a.hw * 0.4, a.hw * 0.4, fade * clamp((rut - 0.45) * 2, 0, 0.8)]);
    if (near < 20) this.prints(x, a, b, mud, fade);
    if (this.th.leaves && near < 22 && terr !== 'paved') this.leafScatter(x, a, b,
        [terr === 'woods' ? 3 : 1, a.hw * 0.55, a.hw], fade);
    this.puddles(x, a, b, wet, (c) => c);
  }
  /**
   * The pixel style: flat ground with pixel marks on it (pixelGround.js), mud and puddles.
   * @param {Ctx} x @param {Sample} a @param {Sample} b @param {{ woods: boolean, fade: number, reach: number }} o
   */
  nearPixel(x, a, b, o) {
    const cv = this.cv, wet = this.wet(), w = a.hw * 0.4;
    const mud = clamp(a.rut + (a.terr === 'grass' ? wet * 0.4 : 0), 0, 1.2);
    if (a.terr === 'grass' && mud > 0.45) { // the churned line
      x.globalAlpha = o.fade * clamp((mud - 0.45) * 2, 0, 0.8);
      cv.poly(x, [cv.edge(a, -w), cv.edge(b, -w), cv.edge(b, w), cv.edge(a, w)], mix(this.th.dirt, '#3e2b1d', 0.55));
      x.globalAlpha = 1;
    }
    pxChaseStrip(this, x, a, b, o);
    this.puddles(x, a, b, wet, (c) => c);
  }
  /**
   * Leaves lying on the ground between two offsets (both sides), seeded per meter.
   * @param {Ctx} ctx @param {Sample} a @param {Sample} b @param {[number, number, number]} o per meter, o0, o1 @param
   *   {number} fade
   */
  leafScatter(ctx, a, b, [perM, o0, o1], fade) {
    const paths = AUTUMN.map(() => new Path2D());
    let any = false;
    for (let m = Math.ceil(a.s); m < b.s; m++) {
      for (const side of [-1, 1]) {
        const B = this.basis(m, side * o0); if (!B || B.k < 4) continue;
        for (let j = 0; j < perM; j++) {
          const salt = m * 31 + j + (side > 0 ? 17 : 0);
          const u = side * (o1 - o0) * Math.pow(H1(salt, 401), 1.6), v = H1(salt, 402);
          const r = 0.045 + H1(salt, 403) * 0.04, ang = H1(salt, 404) * Math.PI, ca = Math.cos(ang) * r;
          const sa = Math.sin(ang) * r;
          const P = paths[Math.floor(H1(salt, 405) * AUTUMN.length)];
          /** @param {number} du @param {number} dv @returns {[number, number]} */
          const pt = (du, dv) => [B.x + B.ux * (u + du) + B.vx * (v + dv), B.y + B.uy * (u + du) + B.vy * (v + dv)];
          P.moveTo(...pt(ca, sa)); P.lineTo(...pt(-sa * 0.5, ca * 0.5)); P.lineTo(...pt(-ca, -sa));
          P.lineTo(...pt(sa * 0.5, -ca * 0.5));
          P.closePath();
          any = true;
        }
      }
    }
    if (!any) return;
    ctx.globalAlpha = fade * (this.real ? 0.9 : 1);
    paths.forEach((P, i) => { ctx.fillStyle = this.real ? shade(AUTUMN[i], -0.08) : AUTUMN[i]; ctx.fill(P); });
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ the course
  /** the color of a strip of course before its detail (chase.js's flat fill) @param {Sample} a @param {string} base */
  courseColor(a, base) { return shade(base, (noise1(a.s / 9, 501) - 0.5) * 0.06); }
  /**
   * one strip of the course (already filled flat by chase.js, inside its crest clip) @param {Ctx} ctx @param {Sample}
   * a @param {Sample} b @param {Look} o
   */
  course(ctx, a, b, o) {
    const near = this.near(a), terr = a.terr, wet = this.wet();
    const mud = clamp(a.rut + (terr === 'grass' ? wet * 0.4 : 0), 0, 1.2);
    if (terr === 'grass' || terr === 'woods' || terr === 'dirt') this.racingLine(ctx, a, b, { ...o, mud, wet, near });
    if (near >= TEX_NEAR && this.sc.pixel && near < TEX_PIXEL) pxChaseStrip(this, null, a, b,
        { woods: false, fade: 1, reach: 0, zones: 'course', into: this.farBatch('course'), cy: o.cy });
    if (near >= TEX_NEAR) this.puddles(ctx, a, b, wet, o.fog);
  }
  /**
   * The racing line: on grass trampled paler, worn to earth on bends and climbs, and churned to mud
   * when it's wet, with ruts along a muddy line and a glint of water in them.
   * @param {Ctx} ctx @param {Sample} a @param {Sample} b @param {Look & { mud: number, wet: number, near: number }} o
   */
  racingLine(ctx, a, b, { d, col, fog, mud, wet, near }) {
    const cv = this.cv, th = this.th, A = lineAt(a, mud), B = lineAt(b, mud);
    const worn = mud > 0.45 ? mix(th.dirt, '#3a2818', clamp((mud - 0.45) * 1.4, 0, 0.75)) : th.dirt;
    /** @param {number} ca @param {number} cb @param {number} w @param {number} h @returns {Vec3[]} */
    const quad = (ca, cb, w, h) =>
        [cv.edge(a, ca - w, h), cv.edge(b, cb - w, h), cv.edge(b, cb + w, h), cv.edge(a, ca + w, h)];
    /** @param {number} wk @param {number} t */
    const draw = (wk, t) => {
      const q = [cv.edge(a, A.c - A.w * wk, 0.025), cv.edge(b, B.c - B.w * wk, 0.025),
          cv.edge(b, B.c + B.w * wk, 0.025), cv.edge(a, A.c + A.w * wk, 0.025)];
      cv.poly(ctx, q, fog(mix(col, worn, clamp(t * (A.I + B.I) / 2, 0, 1)), d));
    };
    if (near <= 220 && a.terr === 'grass') {
      if (near < 90) draw(1.7, 0.28);
      draw(1, near < 90 ? 0.62 : 0.5);
      if (mud > 0.5 && near < 120) draw(0.45, 0.9);
    } else if (near <= 220 && mud > 0.4) draw(1, 0.45);
    if (mud <= 0.55 || near >= 160) return;
    for (const r of [-0.55, 0.05, 0.6]) {
      const ra = A.c + r * A.w, rb = B.c + r * B.w, rw = 0.09;
      cv.poly(ctx, quad(ra, rb, rw, 0.03), fog(mix(worn, '#1e140c', 0.45), d));
      if (wet > 0.25 && H1(Math.floor(a.s / 3) * 3 + Math.round(r * 10), 511) < wet) {
        cv.poly(ctx, quad(ra, rb, rw * 0.5, 0.032), fog(mix(th.sky[1], '#8a949c', 0.35), d));
      }
    }
  }
  /**
   * Puddles on soft ground as it fills: the sky reflected, a dark rim.
   * @param {Ctx} ctx @param {Sample} a @param {Sample} b @param {number} wet @param {Fog} fog
   */
  puddles(ctx, a, b, wet, fog) {
    const th = this.th, tr = this.sc.track, terr = a.terr;
    wet = Math.max(wet, this.sc.lying ?? 0); // standing water from earlier rain, even on a dry day
    if (terr === 'paved' || terr === 'track' || wet <= 0.06) return;
    const soak = tr.soak[tr.idx(clamp(a.s, 0, tr.D))];
    if (soak < 0.3) return;
    for (let m = Math.ceil(a.s / 2) * 2; m < b.s; m += 2) {
      const k = m / 2;
      if (H1(k, 211) >= wet * soak * 0.55) continue;
      const off = (H1(k, 213) * 2 - 1) * a.hw * 0.7, r = 0.45 + H1(k, 215) * 0.8 * (0.6 + wet);
      const B = this.basis(m + H1(k, 216), off, 0.35); if (!B) continue;
      /** @param {[number, number, number]} at @param {number} salt @param {number} n @param {string} col */
      const blob = (at, salt, n, col) =>
          { ctx.beginPath(); this.blob(ctx, B, at, salt, n); ctx.fillStyle = col; ctx.fill(); };
      // a gray sky seen in muddy water, darker than the sky itself: paler, puddles read as slabs
      blob([0, 0, r * 1.12], k, 16, fog(mix(th.dirt, '#20160e', 0.55), B.d));
      blob([0, 0.04, r], k, 16, fog(mix(mix(th.sky[1], '#3e464e', 0.6), mix(th.dirt, '#20160e', 0.4), 0.45), B.d));
      if (B.k > 8) blob([-r * 0.2, -r * 0.25, r * 0.4], k + 5, 12, rgba(mix(th.sky[1], '#ffffff', 0.3), 0.3));
    }
  }
  /**
   * Footprints and spike marks in soft ground.
   * @param {Ctx} ctx @param {Sample} a @param {Sample} b @param {number} mud @param {number} fade
   */
  prints(ctx, a, b, mud, fade) {
    const terr = a.terr, heavy = terr === 'mud' || mud > 0.6;
    if (!heavy && terr !== 'dirt' && terr !== 'woods' && mud <= 0.35) return;
    const dark = new Path2D(), lite = new Path2D(), per = heavy ? 7 : 3;
    for (let m = Math.ceil(a.s); m < b.s; m++) {
      const B = this.basis(m, 0); if (!B || B.k < 5) continue;
      for (let j = 0; j < per; j++) {
        const salt = m * 17 + j, u = (H1(salt, 601) * 2 - 1) * a.hw * (0.25 + 0.6 * H1(salt, 606)), v = H1(salt, 602);
        const at = /** @type {[number, number, number]} */ ([u, v, (H1(salt, 603) - 0.5) * 0.35]);
        footprint(lite, B, at, -0.012); footprint(dark, B, at, 0);
      }
    }
    const base = heavy ? mix(this.th.dirt, '#3e2b1d', 0.5) : this.th.dirt;
    ctx.globalAlpha = fade * 0.55; ctx.fillStyle = mix(base, '#f2e6cc', 0.35); ctx.fill(lite);
    ctx.globalAlpha = fade * 0.6; ctx.fillStyle = shade(base, -0.45); ctx.fill(dark);
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ the sky and trees
  /**
   * The pictures the first frame needs, one a call, so they can be made while the start sheet is
   * read (Scene.warmUp): true once there are none left to make.
   * @param {number} Hv
   */
  warm(Hv) {
    const g = (this.warmG ??= this.warmSteps(Hv));
    return !!g.next().done;
  }
  /** what warm makes, a piece a step (the sky a cloud at a time) @param {number} Hv @returns {Generator<unknown, void>} */
  *warmSteps(Hv) {
    for (let k = 1; k <= 3; k++) {
      this.warmK = k;
      if (k === 1 && this.sc.course.weather !== 'fog') yield* skyPanoSteps(this, this.cv.F, Hv);
      else yield* lineSteps(this, Hv, k === 3 ? 1 : 0);
      yield;
    }
    this.warmK = 4;
  }
  /** @param {import('../sim/types.js').TreeKind[]} kinds */
  loadTrees(kinds) { this.spr = treeSprites(this, kinds); }
  /** loadTrees, a tree at a time @param {import('../sim/types.js').TreeKind[]} kinds @returns {Generator<unknown, void>} */
  *loadTreeSteps(kinds) { this.spr = yield* treeSpriteSteps(this, kinds); }
  /**
   * Draw one tree (from chase.js): the sprite in bands (its shadow goes down with the ground, shadows()).
   * @param {Ctx} ctx @param {Tree} t @param {Proj} p
   */
  drawTree(ctx, t, p) {
    const sc = this.sc, spr = this.spr[t.kind][t.v];
    /** @type {Banded | null} */ let S = null;
    let img;
    if ('px' in spr) img = spr.px;
    else { // (the fine drawing from 260 px tall, back to the coarse under 230: on the line it swapped frame by frame)
      const hi = /** @type {any} */ (t).__hi ? p.k * t.h > 230 : p.k * t.h > 260;
      /** @type {any} */ (t).__hi = hi; S = hi ? spr.hi : spr.lo; img = S.c;
    }
    const h = t.h * p.k, w = (h * img.width) / img.height;
    if (p.x + w < 0 || p.x - w > sc.W || h < 2) return;
    const fade = 1 - clamp(p.d / 900, 0, 1) * 0.6;
    ctx.globalAlpha = fade;
    const x0 = p.x - w / 2, y0 = p.y - h;
    if (!S) sc.drawPxTree(ctx, img, p.x, p.y, h, t); // the pixel style
    else if (h < 90) ctx.drawImage(img, x0, y0, w, h);
    else {
      const sx = w / img.width, sy = h / img.height;
      for (const [by0, by1, bx0, bx1] of S.b) {
        const dy0 = y0 + by0 * sy, dh = (by1 - by0) * sy;
        if (dy0 <= sc.H && dy0 + dh >= 0) ctx.drawImage(img, bx0, by0, bx1 - bx0, by1 - by0, x0 + bx0 * sx, dy0,
            (bx1 - bx0) * sx, dh);
      }
    }
    ctx.globalAlpha = 1;
  }
  /**
   * The trees' shadows, laid on the ground before anything stands on it, so a shadow never paints over a
   * runner, a fan or a rail that stands nearer the lens than the tree. Each is the crown's patch of shade,
   * an ellipse thrown away from the sun, flat on the slope; none in fog.
   * @param {Ctx} ctx @param {{ t: Tree, z: number, d: number, cy: number }[]} list
   */
  shadows(ctx, list) {
    if ((this.wxs?.fog ?? 0) > 0.5) return;
    for (const { t, z, d, cy } of list) {
      if (d > 600) continue;
      // close by, one crown's shade is half the screen, a dark blob with no tree to throw it in view
      const fade = (1 - clamp(d / 900, 0, 1) * 0.6) * clamp((d - 10) / 30, 0, 1);
      if (fade <= 0) continue;
      if (cy < this.sc.H) { ctx.save(); ctx.beginPath(); ctx.rect(-this.sc.W, -this.sc.H, 3 * this.sc.W, cy + this.sc.H); ctx.clip(); }
      this.treeShadow(ctx, t, z, fade);
      if (cy < this.sc.H) ctx.restore();
    }
  }
  /**
   * A tree's shadow: the crown's shade on the ground, away from the sun, fainter when it's overcast.
   * @param {Ctx} ctx @param {Tree} t @param {number} z @param {number} fade
   */
  treeShadow(ctx, t, z, fade) {
    const cv = this.cv, th = this.th, over = this.sc.course.weather !== 'clear' || (this.wxs?.dark ?? 0) > 0.12;
    // the shade never moves (the sun stands still through a race): its outline on the ground is found once
    let pts = SHADE.get(t);
    if (!pts || pts.z !== z || pts.cv !== cv) {
      const az = th.sun[0] * TAU + Math.PI, r = clamp(t.h * 0.28, 1.2, 4.5);
      const off = Math.min(1.5, t.h * (0.06 + (1 - th.sun[1]) * 0.09)), ra = r + off * 0.5; // (the trunk well inside its shade: thrown further, a shade looked off its tree)
      const ex = Math.cos(az), ey = Math.sin(az), nx = -ey, ny = ex, cx = t.x + ex * off, cy = t.y + ey * off;
      pts = Object.assign(/** @type {Vec3[]} */ ([]), { z, cv });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU, u = Math.cos(a) * ra, v = Math.sin(a) * r;
        const x = cx + ex * u + nx * v, y = cy + ey * u + ny * v;
        pts.push([x, y, cv.groundZ(x, y, z) + 0.03]);
      }
      SHADE.set(t, pts);
    }
    cv.poly(ctx, pts, rgba(shade(this.th.rough, -0.45), (over ? 0.14 : 0.3) * fade)); // the ground's color, darker
  }

  // ------------------------------------------------------------ race day
  /** the tents, buses or cars by the course, where they stand: laid out once @returns {Thing[]} */
  dayThings() {
    const cv = this.cv, sc = this.sc;
    if (this.things) return this.things;
    // (none where a house or one of the venue's buildings stands)
    const built = [...(cv.houses ?? []).map((b) => b.slice(1)), ...(cv.blocks ?? []).map((b) => b.pts.flat())];
    const day = raceDayLayout({
      X: cv.X, Y: cv.Y, TX: cv.TX, TY: cv.TY, hw: cv.hwL, lap: cv.lap, finish: cv.lapPos(sc.track.D), start: cv.lapPos(0),
      clear: cv.link ? cv.clearOf() : undefined, teams: /** @type {Thing['team'][]} */ (Object.values(sc.race.teams)), seed: this.seed,
      usa: sc.course.country === 'USA', terr: cv.terrL,
      taken: (x, y) => ((!PAVED[sc.course.id]?.oval || !!FIELDS[sc.course.id]) && !!trackAt(cv, x, y, 4)) || !!cv.wetAt?.(x, y, 4), // (nor on a running track or its field, nor in a lake; paved.js's own track with no field of its own: onGrass)
    }).filter((t) => !built.some((p) => nearHouse(p, t.x, t.y, t.kind === 'bus' ? 6 : 3)));
    return (this.things = onGrass(cv, day, (x, y, m) => built.some((p) => nearHouse(p, x, y, m))));
  }
  /** another race's teams in the tents: where each stands is the same whoever they are (raceDayLayout) */
  newTeams() {
    const teams = /** @type {Thing['team'][]} */ (Object.values(this.sc.race.teams));
    for (const t of this.things ?? []) if (typeof t.whose === 'number') t.team = teams[Math.floor(t.whose * teams.length)];
  }
  /**
   * Add this frame's race-day things to chase.js's list of items (sorted far to near there): tents,
   * buses or cars, crowds, barriers along the run-in and the start arch.
   * @param {Item[]} list @param {number} cs @param {number} sMax
   */
  items(list, cs, sMax) {
    const cv = this.cv, D = this.sc.track.D, lap = cv.lap, pc = cv.lapPos(cs), sc = this.sc;
    for (const t of this.dayThings()) {
      if (t.kind !== 'tent') continue; // (a bus or a car is all in structures.js)
      let ds = t.p - pc; ds = ((ds % lap) + lap) % lap; if (ds > lap / 2) ds -= lap;
      const s = cs + ds;
      // wx, wy: where it stands, for chase.js to stand it on the nearest ground drawn there (reground)
      if (cv.glv && cv.gnd) {
        if (!inSight(cv, t.x, t.y, cv.landZ(t.x, t.y), 3)) continue;
        if (Math.hypot(t.x - cv.cam.x, t.y - cv.cam.y) > 60) { // (its shade alone, the same every frame)
          if (this._shades?.G !== cv.gnd) this._shades = { G: cv.gnd, M: new Map() };
          let it = this._shades.M.get(t);
          if (!it) this._shades.M.set(t, it = /** @type {Item} */ (/** @type {any} */ ({ s, k: 'scn', wx: t.x, wy: t.y, faces: true, draw: (/** @type {any} */ ctx, /** @type {any} */ _f, /** @type {any} */ q, w = cv) => underTent(w, ctx, t, q.s) })));
          list.push(it);
          continue;
        }
      }
      if ((cv.glv && cv.gnd) || (s > cs + 2 && s < sMax)) list.push(
          { s, k: 'scn', wx: t.x, wy: t.y, draw: (ctx, _fog, it) => underTent(cv, ctx, t, it.s) });
    }
    const tr = sc.track;
    if (!cv.glv) this.crowds(list, cs, sMax); // (in 3D: standers.js, and the barriers)
    if (!cv.glv) for (let mm = Math.ceil(Math.max(cs + 2, D - 150) / 2.5) * 2.5; mm < Math.min(sMax, D + 25); mm += 2.5) {
      if (tr.terr[tr.idx(clamp(mm, 0, D - 1))] === 'track') continue;
      for (const side of [-1, 1]) list.push({ s: mm, k: 'scn', draw: (ctx, fog) => barrier(cv, ctx, mm, side, fog) });
    }
    if (cs < 0 && sMax > 0) list.push(
        { s: 0, k: 'scn', draw: (ctx, fog) => startArch(cv, ctx, fog) });
  }
  /**
   * crowds several deep on the hills and in the last few hundred meters @param {Item[]} list @param {number} cs @param
   * {number} sMax
   */
  crowds(list, cs, sMax) {
    const C = this._crowd?.th === this.th ? this._crowd.at : (this._crowd = { th: this.th, at: new Map() }).at;
    for (let mm = Math.ceil(cs + 4); mm < Math.min(sMax, this.sc.track.D + 30); mm++) {
      let L = C.get(mm); // (the same fans at a meter every frame: worked out once, for the 3D view)
      if (!L) { L = this.crowdAt(mm); if (this.cv.glv) C.set(mm, L); }
      for (const it of L) list.push(it);
    }
  }
  /** the deep crowd's fans at meter mm @param {number} mm @returns {Item[]} */
  crowdAt(mm) {
    const tr = this.sc.track, D = tr.D, i = tr.idx(clamp(mm, 0, D - 1)), fin = D - mm < 320, hot = mm < 140 || fin || tr.grade[i] > 0.04;
    if (!hot || tr.terr[i] === 'woods' || tr.terr[i] === 'track') return [];
    const rows = fin ? 3 + Number(D - mm < 150) : 2;
    /** @type {Item[]} */ const L = [];
    for (let r = 1; r < rows; r++) {
      const salt = mm * 5 + r;
      if (H1(salt, 721) > this.th.crowd * (fin ? 0.45 : 0.19)) continue;
      const side = H1(salt, 723) < 0.5 ? -1 : 1, at = fanPlace(this.cv, mm + H1(salt, 722), side, 1.2 + r * 0.8 + H1(salt, 724) * 0.5);
      if (at) L.push({ s: at[0], k: 'fan', m: mm * 7 + r * 3, side, off: at[1], ...(this.cv.glv ? { kept: true } : {}) });
    }
    return L;
  }
  /** the course is roped from the start to here; after it, barriers */
  barrierFrom() { return this.sc.track.D - 150; }

  // ------------------------------------------------------------ standing detail near the camera
  /**
   * Grass blades and tufts stand up from the ground (they don't flatten with distance, so they
   * read as grass where a texture can't); clods and stones on a trail. Fixed to the ground by the
   * meter, drawn in a few batched paths. What stands in a meter's row, and where, is the same every frame: worked out
   * once (tuftRow), so a frame only puts each on the picture.
   * @param {Ctx} ctx @param {(s: number) => number} clipY
   */
  tufts(ctx, clipY) {
    const cv = this.cv, th = this.th, cs = cv.cs ?? 0, D = this.sc.track.D, real = this.real, W = this.sc.W, tr = this.sc.track;
    const P = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const tall = tallNear(cv.tall, cv.cam, 80); // (most often none)
    const { x: camX, y: camY, z: camZ } = cv.cam, { cy_, sy_, cp_, sp_, F, cx, cyS } = cv;
    // from just behind the lens (looking down a hill or around a bend, ground a meter or two ahead is well up the
    // picture at the sides): each tuft is kept or dropped by where it lands, not by its row
    for (let m = Math.ceil(cs - 2); m < cs + 80; m++) {
      const mid = this.rowBasis(m, 1, 0, MID);
      if (!mid || mid.k < 1.2) continue;
      const keep = clamp((mid.k - 4) / (real ? 30 : 45), 0, 1);
      if (keep <= 0 && !th.dry) continue;
      const i = tr.idx(clamp(m, 0, D - 1)), onT = m > D - 1 && tr.terr[i] !== 'track' ? 'grass' : tr.terr[i];
      if (keep <= 0 && (onT === 'track' || onT === 'paved')) continue;
      const cy = clipY(m), T = this.tuftRow(m, onT), { V, B } = T, L = tuftsSeen(T, mid.k, keep), n = L.length;
      /** how steeply the ground is seen left, middle and right, where something needs it (NaN: not asked yet) */
      const vy = VY; vy[0] = NaN; vy[1] = mid.vy; vy[2] = NaN;
      for (let q = 0; q < n; q++) {
        const o = L[q];
        // (cv.proj, worked in place)
        const dx = V[o + 2] - camX, dy = V[o + 3] - camY, dz = V[o + 4] - camZ, fwd = dx * cy_ + dy * sy_, d = fwd * cp_ - dz * sp_;
        if (d < NEAR) continue;
        const x = cx + ((dx * sy_ - dy * cy_) * F) / d, y = cyS - ((fwd * sp_ + dz * cp_) * F) / d;
        if (y > cy || y < -40 || x < -20 || x > W + 20) continue;
        if (tall.length && behindTallAt(tall, cv.cam, V, o)) continue;
        if (V[o + 8] && this.hidAt(V, o)) continue;
        const k = F / d, kind = V[o + 5], path = P[kind];
        this.probe?.(m + V[o + 9], V[o + 12], x, y, k); // (tools/groundcheck.mjs: where each lands, against the ground drawn there)
        if (kind < 4) { // blades (V + 6: how tall, B: each blade's lean, twice, and its top)
          const kt = k * V[o + 7], H = V[o + 6] * kt, nb = V[o + 14];
          let e = V[o + 13];
          for (let j = 0; j < nb; j++, e += 3) {
            const lean = B[e] * H * 0.7 + B[e + 1] * H * 0.3, bx = x + (j - nb / 2) * 0.012 * kt;
            path.moveTo(bx, y);
            path.quadraticCurveTo(bx + lean * 0.3, y - H * 0.6, bx + lean, y - H * B[e + 2]);
          }
          continue;
        }
        const g = V[o + 10], r = V[o + 6] * k;
        if (Number.isNaN(vy[g])) vy[g] = (this.rowBasis(m, g, (g - 1) * (cv.hw(m) + 3), MID2) ?? mid).vy;
        const v = vy[g];
        if (kind < 7) { // a leaf (filled, so closed without saying so: closePath was a tenth of the whole frame's time)
          const e = V[o + 13], ca = B[e] * r, sa = B[e + 1] * r, sq = clamp(Math.abs(v) / Math.max(1, k) * 2, 0.35, 0.8);
          path.moveTo(x + ca, y + sa * sq); path.lineTo(x - sa * 0.45, y + ca * 0.45 * sq); path.lineTo(x - ca, y - sa * sq);
          path.lineTo(x + sa * 0.45, y - ca * 0.45 * sq);
        } else { // a clod or a stone, its shadow side
          path.moveTo(x + r, y); // a new subpath, or it joins the last stone with a line
          path.ellipse(x, y, r, r * clamp(Math.abs(v) / Math.max(1, k) * 2.2, 0.3, 0.7), 0, 0, TAU);
        }
      }
    }
    const g = th.rough;
    // (one width for them all, the far ones': by the last row's distance, as it was, every blade was 5 or 6 thick, and took 15
    // times as long to draw, wherever the course doubles back and that row stands by the lens)
    ctx.lineCap = 'round'; ctx.lineWidth = real ? 1 : 1.5;
    // half see-through, so each takes the ground's own color under it (solid, in the theme's one grass color, over the
    // photograph's ground they read as dark specks, dirt scattered on the grass)
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = shade(g, real ? -0.17 : -0.2); ctx.stroke(P[0]);
    ctx.strokeStyle = shade(g, -0.1); ctx.stroke(P[1]);
    ctx.strokeStyle = mix(g, '#f1edc0', 0.3); ctx.stroke(P[2]);
    ctx.strokeStyle = mix(g, '#d9c26a', 0.5); ctx.stroke(P[3]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#8a5a2c'; ctx.fill(P[4]); ctx.fillStyle = '#b07a36'; ctx.fill(P[5]); ctx.fillStyle = '#6e4a2a'; ctx.fill(P[6]);
    ctx.fillStyle = shade(th.dirt, -0.12); ctx.fill(P[7]);
    ctx.fillStyle = mix(th.dirt, '#fff2d6', 0.12); ctx.fill(P[8]);
  }
  /**
   * tufts(), by the graphics card (tuftsGL.js): each row there is sent, and how many of its things to draw. The same things in the
   * same places: what hides one is asked here still, of those that anything might. @param {import('./tuftsGL.js').TuftsGL} G @param {(s: number) => number} clipY
   */
  tuftsTo(G, clipY) {
    const cv = this.cv, th = this.th, cs = cv.cs ?? 0, D = this.sc.track.D, tr = this.sc.track, cam = cv.cam, Q = this.real ? 30 : 45; // (as tuftSort's)
    this.tuftsAhead(G);
    const tall = tallNear(cv.tall, cam, 80), vy = VY, lines = G.L;
    G.begin();
    for (let m = Math.ceil(cs - 2); m < cs + 80; m++) {
      const mid = this.rowBasis(m, 1, 0, MID);
      if (!mid || mid.k < 1.2) continue;
      const k = mid.k, keep = clamp((k - 4) / Q, 0, 1);
      if (keep <= 0 && !th.dry) continue;
      const i = tr.idx(clamp(m, 0, D - 1)), onT = m > D - 1 && tr.terr[i] !== 'track' ? 'grass' : tr.terr[i];
      if (keep <= 0 && (onT === 'track' || onT === 'paved')) continue;
      const cy = clipY(m), T = this.tuftRow(m, onT), S = this.tuftSort(T);
      if (!G.has(m, T.gen)) G.put(m, T.gen, tuftList(T, S, G.room(S.n)));
      // (sorted by how big a row has to be seen for each to be drawn: so many of the first)
      let lo = 0, hi = S.K.length;
      while (lo < hi) { const h = (lo + hi) >> 1; if (S.K[h] <= k) lo = h + 1; else hi = h; }
      if (!lo) continue;
      const { V } = T;
      if (tall.length || S.scrub || G.hides(m)) for (let q = 0; q < lo; q++) {
        const o = S.order[q];
        G.hide(m, o / TUFT, (tall.length > 0 && behindTallAt(tall, cam, V, o)) || (V[o + 8] > 0 && this.hidAt(V, o)));
      }
      vy[1] = mid.vy;
      for (let g = 0; g < 3; g += 2) vy[g] = S.flat & (1 << g) ? (this.rowBasis(m, g, (g - 1) * (cv.hw(m) + 3), MID2) ?? mid).vy : 0;
      G.row(m, S.N[lo - 1], S.x - cam.x, S.y - cam.y, S.z - cam.z, cy, vy);
    }
    this.tuftsSoon(G, Math.ceil(cs - 2), Math.ceil(cs + 80));
    if (G.L !== lines) this.tuftsTo(G, clipY); // (a row with more than there was room for: the list made anew, and all of them sent again)
  }
  /** in a frame with few new rows, some of those to come (made already: tuftsAhead) sent up too, m0 being the first in view and m1 the first past it.
   * (Sent as they came into view, a late frame at 32 times the speed had up to 29 of them at once, 700 KB.)
   * @param {import('./tuftsGL.js').TuftsGL} G @param {number} m0 @param {number} m1 */
  tuftsSoon(G, m0, m1) {
    const K = this._rows, end = Math.min(m0 + G.rows, K?.ahead ?? 0);
    for (let m = m1; K && m < end && G.sent < SOON; m++) {
      const T = K.R[m & 255];
      if (!T || T.m !== m || G.has(m, T.gen)) continue;
      const S = this.tuftSort(T);
      G.put(m, T.gen, tuftList(T, S, G.room(S.n)));
    }
  }
  /** a row's tufts in the order they come into view, worked out once @param {TuftRow} T @returns {TuftSort} */
  tuftSort(T) {
    const S = (T.S ??= { gen: 0, K: [], N: [], order: [], n: 0, flat: 0, scrub: false, x: 0, y: 0, z: 0 });
    if (S.gen !== T.gen) tuftOrder(T, S, this.real ? 30 : 45);
    return S;
  }
  /**
   * The rows past those in view made ready, as many as are kept (AHEAD), a few milliseconds a frame: all of them before the gun, while
   * the picture stands still, then as many as have gone by. (At 32 times the speed ten new ones a frame come into view, at first by
   * code that has hardly run yet and four times as slow as later: made as they came, 10 to 20 ms of a frame on a slow computer.)
   * @param {import('./tuftsGL.js').TuftsGL} G
   */
  tuftsAhead(G) {
    const tr = this.sc.track, D = tr.D, m0 = Math.ceil((this.cv.cs ?? 0) - 2), end = Math.min(m0 + AHEAD, Math.ceil(D + 70)), t0 = performance.now(), ms = this.sc.race?.t === 0 ? 3 : 1.5;
    let m = this._rows?.ahead ?? m0;
    if (m < m0 || m > m0 + AHEAD) m = m0; // (the lens is somewhere else)
    for (; m < end; m++) {
      const i = tr.idx(clamp(m, 0, D - 1)), T = this.tuftRow(m, m > D - 1 && tr.terr[i] !== 'track' ? 'grass' : tr.terr[i]);
      G.room(this.tuftSort(T).n);
      if (this._rows) this._rows.ahead = m + 1;
      if (performance.now() - t0 > ms) return;
    }
  }
  /** each kind's color, as tufts() has them: r, g, b, how solid @returns {Float32Array} */
  tuftColors() {
    const th = this.th, g = th.rough, key = `${g}|${th.dirt}|${this.real}`;
    if (this._tuftCol?.key !== key) {
      const C = [shade(g, this.real ? -0.17 : -0.2), shade(g, -0.1), mix(g, '#f1edc0', 0.3), mix(g, '#d9c26a', 0.5), '#8a5a2c', '#b07a36', '#6e4a2a', shade(th.dirt, -0.12), mix(th.dirt, '#fff2d6', 0.12)];
      this._tuftCol = { key, C: Float32Array.from(C.flatMap((c) => { const n = hexInt(c); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]; })) };
    }
    return this._tuftCol.C;
  }
  /** what grows here, for the graphics card (grassGL.js) @returns {{ dry: boolean, fall: boolean, Q: number, C: Float32Array }} */
  grassOf() {
    const th = this.th, G = this._grass;
    G.dry = !!th.dry; G.fall = th.trees === 'bare' || th.trees === 'autumn' || !!th.leaves; G.Q = this.real ? 30 : 45; G.C = this.tuftColors();
    return G;
  }
  /** @type {{ dry: boolean, fall: boolean, Q: number, C: Float32Array }} */ _grass = { dry: false, fall: false, Q: 30, C: new Float32Array(36) };
  /** @type {{ key: string, C: Float32Array } | undefined} */ _tuftCol;
  /** the rows tufts() will ask for from here, worked out a row a step @returns {Generator<void, void>} */
  *tuftSteps() {
    const cv = this.cv, th = this.th, cs = cv.cs ?? 0, D = this.sc.track.D, tr = this.sc.track;
    for (let m = Math.ceil(cs - 2); m < cs + 80; m++) {
      const mid = this.rowBasis(m, 1, 0, MID);
      if (!mid || mid.k < 1.2 || (!th.dry && mid.k <= 4)) continue;
      const i = tr.idx(clamp(m, 0, D - 1)), onT = m > D - 1 && tr.terr[i] !== 'track' ? 'grass' : tr.terr[i];
      if (mid.k <= 4 && (onT === 'track' || onT === 'paved')) continue;
      this.tuftSort(this.tuftRow(m, onT)); // (as tuftsTo will want it)
      yield;
    }
  }
  /**
   * What stands in meter m's row (onT: the going there): kept for the rows near the lens, made again if the ground they
   * stand on is another. @param {number} m @param {string} onT @returns {TuftRow}
   */
  tuftRow(m, onT) {
    const cv = this.cv, th = this.th, K = (this._rows ??= { on: [], R: new Array(256), ahead: undefined });
    const O = K.on; // (asked for each row in view, every frame)
    if (O[0] !== cv.gnd || O[1] !== cv.terrain || O[2] !== cv.scrub || O[3] !== this.aerial) { K.on = [cv.gnd, cv.terrain, cv.scrub, this.aerial]; K.R.fill(undefined); K.ahead = undefined; }
    const had = K.R[m & 255];
    if (had && had.m === m) return had;
    const hw = cv.hw(m), aw = this.aerial, at = aw ? cv.at(m) : null;
    // (in the lists of the row that was here before: new ones for the rows coming into view, a few kilobytes each and
    // kept for seconds, were the most of what the collector's long pauses had to clear)
    /** @type {TuftRow} */ const T = had ?? { m, gen: 0, V: [], B: [], n: 0, nb: 0, L: [], at: NaN, keep: 0, nextK: 0, nextKeep: 0 };
    T.m = m; T.n = 0; T.nb = 0; T.at = NaN; T.gen = ++GEN;
    // what the land is beside the course there (a venue's aerial): no straw on a road, a parking lot or a lawn
    const land = at && aw ? (/** @type {number} */ off) => { cv.sideTo(at, off); return aw.kindM(SIDE[0], SIDE[1]); } : undefined;
    // (what each is told, in the one object)
    const o = TUFT_O; o.hw = hw; o.onT = onT; o.land = land; o.edge = 0;
    const lo = -(hw + 6), hi = hw + 6;
    for (let u = Math.floor(lo); u < hi; u++) {
      const cell = (m * 211 + u + 4096) * 4;
      for (let j = 0; j < 4; j++) { o.at = u; o.keep = H1(cell, 811); o.minK = j ? STEP[j] * (0.6 + 0.8 * H1(cell + j, 899)) : 0; this.tuft(T, cell + j, o); }
    }
    // a dry country's trail runs between banks of straw-colored grass, thick right to its edge
    if (th.dry && onT !== 'track' && onT !== 'paved') {
      o.at = undefined; o.keep = -1; o.minK = 0;
      for (let j = 0; j < 16; j++) { o.edge = j % 2 ? 1 : -1; this.tuft(T, 90000 + m * 16 + j, o); }
    }
    o.land = undefined;
    return (K.R[m & 255] = T);
  }
  /** whether any scrub is within reach of hidByScrub() from (x, y): looked for in blocks of 4 m by 4, each asked once
   * @param {number} x @param {number} y */
  scrubNear(x, y) {
    const S = this.cv.scrub;
    if (!S) return false;
    let N = this._scrubN;
    const w = (S.nx >> 2) + 1, h = (S.ny >> 2) + 1;
    if (!N || N.S !== S) N = this._scrubN = { S, on: new Uint8Array(w * h) }; // (0: not asked, 1: none, 2: some)
    const i0 = Math.max(0, Math.floor(x - S.x0 - 4.01) >> 2), i1 = Math.min(w - 1, Math.floor(x - S.x0 + 4.01) >> 2);
    const j0 = Math.max(0, Math.floor(y - S.y0 - 4.01) >> 2), j1 = Math.min(h - 1, Math.floor(y - S.y0 + 4.01) >> 2);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let q = N.on[j * w + i];
      if (!q) {
        q = 1;
        for (let b = j * 4; b < Math.min(S.ny, j * 4 + 4); b++) for (let a = i * 4; a < Math.min(S.nx, i * 4 + 4); a++) if (S.H[b * S.nx + a] > 0) q = 2;
        N.on[j * w + i] = q;
      }
      if (q === 2) return true;
    }
    return false;
  }
  /** @type {{ S: any, on: Uint8Array } | undefined} */ _scrubN;
  /**
   * Whether a tuft at (x, y), where the course is zs high, is in a bush or behind one from the lens (a bush taller than
   * the line from the lens to the tuft's top where it stands). (Its place as tuft() worked it out: worked out again
   * from its meter, every tuft every frame, it was a good part of the frame's garbage.)
   * @param {number} x @param {number} y @param {number} zs @param {number} th
   */
  hidByScrub(x, y, zs, th) { const V = HID; V[2] = x; V[3] = y; V[8] = th; V[11] = zs; return this.hidAt(V, 0); }
  /** hidByScrub() of the tuft at o in its row's V. (Its four numbers given one by one were an object each, for each tuft, every
   * frame.) @param {number[]} V @param {number} o */
  hidAt(V, o) {
    const cv = this.cv, x = V[o + 2], y = V[o + 3], zs = V[o + 11], th = V[o + 8];
    if (cv.scrubAt(x, y) > 0) return true;
    const c = cv.cam, dx = c.x - x, dy = c.y - y, D = Math.sqrt(dx * dx + dy * dy);
    if (D < 1.5) return false;
    const camH = Math.max(0.5, c.z - zs), ux = dx / D, uy = dy / D;
    for (let i = 0; i < 4; i++) {
      const a = SCRUB_AT[i];
      if (a >= D - 0.5) break;
      const h = cv.scrubAt(x + ux * a, y + uy * a);
      if (h > 0 && h > th + (camH - th) * (a / D)) return true;
    }
    return false;
  }
  /**
   * One tuft of blades, a fallen leaf, or a clod or stone, into its meter's row (none where nothing stands).
   * @param {TuftRow} T @param {number} salt
   * @param {{ hw: number, onT: string, edge: number, land?: (off: number) => string | null, at?: number, keep: number,
   *   minK: number }} o at: in the meter across from here; keep, minK: drawn once the row is seen this big
   */
  tuft(T, salt, { hw, onT, edge, land, at, keep, minK }) {
    // (the edge's straw from a little off the course's edge: from right on it, the tall blades leaned in over the course)
    const off = edge ? edge * (hw + 0.4 + H1(salt, 801) ** 1.5 * 5.5) : at !== undefined ? at + H1(salt, 801) : (H1(salt, 801) * 2 - 1) * (hw + 6);
    const on = Math.abs(off) < hw, t = on ? onT : 'grass';
    if (onT === 'track' && !on && this.th.dry) return; // a stadium's mown infield and its concrete: no straw on them
    if (on && t === 'grass' && H1(salt, 806) < 0.6) return; // trampled flat on the line
    const g = on ? null : land?.(off) ?? null;
    if (g && (pavedGround(g) || g === 'water' || g === 'sand')) return;
    const cv = this.cv, i = Number(off >= -hw * 0.5) + Number(off > hw * 0.5), dv = H1(salt, 802), s = T.m + dv;
    // not in the scrub, nor (tufts) behind a bush from the lens (they're drawn over the 3D picture, the bushes in it)
    const scrub = cv.scrub && !on ? tall0(this.th, on, onT, g, edge) : 0;
    const A = cv.atNow(s);
    if (scrub) { cv.sideTo(A, off); if (cv.scrubAt(SIDE[0], SIDE[1]) > 0) return; }
    const h2 = H1(salt, 803);
    // a dry country's shoulders stand knee-high (foxtail and wild oats gone to straw)
    const tall = this.th.dry && !on && onT !== 'track' && g !== 'lawn' ? (edge ? 3 + 2.6 * H1(salt, 808) : 2.6 + 2 * H1(salt, 808)) : 1; // a stadium infield is mown
    // fallen leaves, blown out of the woods: the fall's, and the bare trees' of a November race
    const fall = this.th.trees === 'bare' || this.th.trees === 'autumn' || this.th.leaves;
    let kind, size;
    const B = T.B, b0 = T.nb; // (its shape from here on)
    let nb = 0;
    if (fall && t !== 'paved' && H1(salt, 812) < (on ? 0.22 : 0.3)) {
      const a = H1(salt, 814) * TAU;
      kind = 4 + rank(H1(salt, 815), LEAVES); size = 0.035 + H1(salt, 813) * 0.04; B[b0] = Math.cos(a); B[b0 + 1] = Math.sin(a); T.nb = b0 + 2;
    } else if (t === 'grass' || t === 'woods' || (t === 'dirt' && !on)) { // three to five blades fanning out
      kind = rank(h2, BLADES); size = 0.05 + h2 * 0.09;
      nb = 3 + Math.floor(H1(salt, 804) * 3);
      for (let q = 0, e = b0; q < nb; q++, e += 3) {
        B[e] = q / (nb - 1) - 0.5; B[e + 1] = H1(salt + q, 805) - 0.5; B[e + 2] = 0.75 + 0.25 * H1(salt + q, 807);
      }
      T.nb = b0 + nb * 3;
    } else if (t !== 'paved' && H1(salt, 809) < 0.25) { kind = h2 < 0.5 ? 7 : 8; size = 0.02 + h2 * 0.035; } // now and then a clod or a stone
    else return;
    // each put exactly where its spot of ground is drawn: the straight-line map from three points across the course
    // (bases) strayed off it by a meter or more where the ground bends across a wide field or a hillside, and around
    // a bend (the course's sides squeezed on its inside), so tufts stood in the air or sank into the ground there
    this.groundTo(A, s, off);
    const x = SPOT[0], y = SPOT[1], z = SPOT[2];
    // (nor on the rest of a running track, nor on a mapped road beside the course: over one it crosses, its own ground lies on top)
    if (trackAt(cv, x, y) === 'track' || onGround(cv, x, y) || (!on && onRoad(cv, x, y))) { T.nb = b0; return; }
    const V = T.V, o = T.n++ * TUFT;
    V[o] = keep; V[o + 1] = minK; V[o + 2] = x; V[o + 3] = y; V[o + 4] = z; V[o + 5] = kind; V[o + 6] = size; V[o + 7] = tall;
    V[o + 8] = scrub && this.scrubNear(x, y) ? scrub : 0; V[o + 9] = dv; V[o + 10] = i; V[o + 11] = cv.z(s); V[o + 12] = off; V[o + 13] = b0; V[o + 14] = nb;
  }
}
/**
 * What stands in a meter of the course (tuftRow): m the meter, n how many things; TUFT numbers each in V: shown once the
 * row's density is this (-1: always) and its scale this, where it stands (x, y, z), what it is (0 to 3 blades by color,
 * 4 to 6 a leaf by color, 7, 8 a clod, a stone), its size, how tall the grass is, how tall for the scrub to hide it (0:
 * no scrub), how far into the meter, which side of the course (0, 1, 2), how high the course is there, how far
 * across, and its shape: where in B it starts, and how many blades. (The lists may be longer than what is in them.)
 * @typedef {{ m: number, V: number[], B: number[], n: number, nb: number, L: number[], at: number, keep: number,
 *   nextK: number, nextKeep: number, gen: number, S?: TuftSort }} TuftRow (L to nextKeep: tuftsSeen's)
 */
/** rows kept ready from the lens on (fewer than are kept, 256, so none takes the place of one in view) */ const AHEAD = 250;
/** rows of tufts sent up in a frame before any that aren't in view yet wait for the next */ const SOON = 6;
const TUFT = 15, STEP = [0, 35, 80, 150], NEAR = 0.35; // (NEAR: chase.js's)
/** about how tall a tuft stands (m), for whether a bush hides it @param {any} th @param {boolean} on @param {string} onT
 * @param {string | null} g @param {number} edge */
const tall0 = (th, on, onT, g, edge) => (th.dry && !on && onT !== 'track' && g !== 'lawn' ? (edge ? 0.6 : 0.5) : 0.2);
/**
 * One footprint's outline into a path, laid with basis B: at (u, v), turned by ang, moved sh along.
 * @param {Path2D} P @param {Basis} B @param {[number, number, number]} at u, v, ang @param {number} sh
 */
function footprint(P, B, [u, v, ang], sh) {
  const ca = Math.cos(ang), sa = Math.sin(ang), L = 0.15, Wd = 0.055;
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * TAU, du0 = Math.cos(t) * Wd * (Math.sin(t) > 0 ? 0.85 : 1), dv0 = Math.sin(t) * L + sh;
    const du = du0 * ca - dv0 * sa, dv = du0 * sa + dv0 * ca;
    const x = B.x + B.ux * (u + du) + B.vx * (v + dv), y = B.y + B.uy * (u + du) + B.vy * (v + dv);
    if (i) P.lineTo(x, y); else P.moveTo(x, y);
  }
  P.closePath();
}
