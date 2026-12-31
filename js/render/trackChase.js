// Track and indoor venues seen by the camera behind (chase.js): the stands and the padded wall
// as textured planes along each strip of the course, the infield in world space (mown stripes,
// runways, pits, mats, circles, the water jump; indoors the arena floor with pools of light),
// the lane lines, marks and numbers, the rubber's grain near the camera, the discus cage and the
// banners under an indoor roof. Textures are drawn once per venue and kept by camera.

import { RNG, mix, shade, rgba, clamp, hashStr } from '../util.js';
import { detourDepth } from '../sim/trackEvents.js';
import { pitBarrier, standPush, waterPit } from './steeple.js';
import { farFrom } from './trackGround.js';
import { PlaneLayer, texOf } from './planeLayer.js';
import { standAt, standKind } from './stadium.js';
import { standSize, venueLook } from './venueLook.js';
import { bankAmount, bankLift } from '../data/oval.js';
import { rowTex, seenOf, hull, ROW, KINDS } from './crowdRows.js';
import { inField, runsOf } from './infields.js';
import { trackWet, wetColor, wetSky } from './wetTrack.js';
import { TAU, hash, boxes, canvas } from './sceneryShared.js';
import {
  seatsFor, crowdAt, paintStand, paintAds, paintFront, trackMarks, waterJump, poolSprite, SHIRTS, SKIN, adCols, SAND, MAT_BLUE,
  MAT_RED, SURFACE,
} from './trackPaint.js';

/** @typedef {import('./sceneryShared.js').ChaseCam} ChaseCam0 */
/** @typedef {import('./sceneryShared.js').Theme} Theme */
/** @typedef {import('./sceneryShared.js').Oval} Oval */
/** @typedef {import('./sceneryShared.js').Stand} Stand */
/** @typedef {import('./sceneryShared.js').StripEnd} StripEnd */
/** @typedef {import('./sceneryShared.js').Proj} Proj */
/** @typedef {import('./sceneryShared.js').P3} P3 */
/** @typedef {import('./sceneryShared.js').Fog} Fog */
/** @typedef {import('./sceneryShared.js').Edge} Edge */
/** @typedef {import('./trackPaint.js').Mark} Mark */
/** @typedef {import('./planeLayer.js').Tex} Tex */
/** @typedef {import('./stadium.js').StandKind} StandKind */
/**
 * The camera behind, with what a track adds: the oval, the venue's look, an indoor hall's walls.
 * @typedef {ChaseCam0 & { sc: ChaseCam0['sc'] & { theme: Theme, gfx: string, W: number, pixel?: boolean,
 *   eyes?: boolean, staged?: unknown, dpr?: number }, laid?: boolean, floor?: boolean, cam?: { x: number, y: number }, vergeW: (q: any) => number,
 *   path?: (ctx: CanvasRenderingContext2D, pts: P3[]) => boolean,
 *   geom: Oval | null, indoor: boolean, hall?: { h: number, long: boolean, x0: number, x1: number, y0: number,
 *   y1: number } }} ChaseCam
 */
/** @typedef {{ at: (lv: number, mip: number) => Tex, h: number, avg: string }} StandTex */
/** the oval a track view draws (only tracks get here) @param {ChaseCam} view */
function ovalOfView(view) {
  if (!view.geom) throw new Error('not a track');
  return view.geom;
}
/**
 * The infield's frame: the curb's outline, the center, unit vectors along (u) and across (n) the
 * straights, the radius inside the curb, half a straight and the ground's height.
 * @typedef {{ curb: [number, number][], cx: number, cy: number, ux: number, uy: number, nx: number,
 *   ny: number, Rk: number, sh: number, z: number, stripes?: P3[][], aprons?: P3[][] }} Infield
 */
/** What a venue keeps per camera. */
/**
 * @typedef {{ stex: Map<string, StandTex>, ads?: Record<string, Tex[]>, lines?: [number, number, number][], planes?: Planes, belts?: ReturnType<typeof beltsOf>, inf?: Infield, marks?: Mark[],
 *   nums?: HTMLCanvasElement, above?: HTMLCanvasElement, far?: import('./trackGround.js').Far }} ViewCache
 */
/** @type {WeakMap<object, ViewCache>} */
const CACHES = new WeakMap();
/** @param {ChaseCam} view @returns {ViewCache} */
function cacheOf(view) {
  let C = CACHES.get(view);
  if (!C) CACHES.set(view, (C = { stex: new Map() }));
  return C;
}

// ------------------------------------------------------------------ textured planes
const PXM = 24, TEXM = 40, TEXW = PXM * TEXM;
/** The stands' seats and the wall's boards of a frame, each pixel of them looked up in true perspective (planeLayer.js), before what is around them is
 * drawn: which strips have them, by their near end. */
class Planes {
  layer = new PlaneLayer();
  /** @type {Map<StripEnd, { x: number, y: number }[]>} */ seats = new Map();
  /** @type {Map<StripEnd, Proj[]>} */ wall = new Map();
  /** (the rail on the outside of a bend, those behind it) @type {Map<StripEnd, { x: number, y: number }[]>} */ rail = new Map();
}
/**
 * A strip of plane from one line beside the course to another (the offset and height of each), its corners in turn if all of it is before the lens.
 * @param {ChaseCam} view @param {Edge} edge @param {StripEnd} a @param {StripEnd} b @param {number[]} lines (the second's at the far end too, if it is another there) @param {[number, number]} push how far
 * an outside water jump pushes it back at each end @returns {{ Q: Proj[], w: [number, number] } | null} w: how long it is along each line
 */
function cornersOf(view, edge, a, b, [o1, h1, o2, h2, o3 = o2, h3 = h2], [pA, pB], [lA, lB] = [0, 0]) {
  const P = [edge(a, o1 + pA, h1 + lA), edge(b, o1 + pB, h1 + lB), edge(b, o3 + pB, h3 + lB), edge(a, o2 + pA, h2 + lA)], Q = [];
  for (const p of P) { const q = view.proj(...p); if (!q) return null; Q.push(q); }
  const far = (/** @type {number[]} */ p, /** @type {number[]} */ q) => Math.max(0.01, Math.hypot(q[0] - p[0], q[1] - p[1]));
  return { Q, w: [far(P[0], P[1]), far(P[3], P[2])] };
}
/**
 * Every row of a strip of stand from its corners alone: the rows go evenly from the first to the last, so where each is on the screen follows from those two
 * (over the distance), with eight points to work out and not eight a row.
 * @param {ChaseCam} view @param {Edge} edge @param {StripEnd} a @param {StripEnd} b @param {[number, number, number]} from the boards, the seats' foot behind them and its height
 * @param {[number, number]} za @param {[number, number]} zb how deep and high it is at each end @param {[number, number]} push @param {[number, number]} lift
 * @returns {(f: number, lo: number, hi: number) => { Q: Proj[], w: [number, number] } | null} how far back, from 0 to 1, and from and to what height over its seats
 */
// eslint-disable-next-line max-params -- a strip's two ends, each with its size, push and lift
function rowsAt(view, edge, a, b, [o0, o, h], za, zb, push, lift) {
  const T = 2, ends = [[a, za, push[0], lift[0]], [b, zb, push[1], lift[1]]].map((e) => {
    const [q, z, p, l] = /** @type {[StripEnd, [number, number], number, number]} */ (e);
    return [[o, 0], [o, T], [z[0], 0], [z[0], T]].map(([off, up]) => { const P = edge(q, o0 + off + p, (off === o ? h : z[1]) + l + up), s = view.proj(...P); return s && { x: P[0], y: P[1], d: s.d, sx: s.x * s.d, sy: s.y * s.d, kd: s.k * s.d }; });
  });
  if (ends.some((e) => e.some((p) => !p))) return (f, lo, hi) => cornersOf(view, edge, a, b, [o0 + o + (za[0] - o) * f, h + (za[1] - h) * f + lo, o0 + o + (za[0] - o) * f, h + (za[1] - h) * f + hi, o0 + o + (zb[0] - o) * f, h + (zb[1] - h) * f + hi], push, lift);
  const E = /** @type {{ x: number, y: number, d: number, sx: number, sy: number, kd: number }[][]} */ (ends);
  const pt = (/** @type {number} */ e, /** @type {number} */ f, /** @type {number} */ up) => {
    const [A, B, C, D] = E[e], u = up / T, wa = (1 - f) * (1 - u), wb = (1 - f) * u, wc = f * (1 - u), wd = f * u, d = A.d * wa + B.d * wb + C.d * wc + D.d * wd;
    return { x: (A.sx * wa + B.sx * wb + C.sx * wc + D.sx * wd) / d, y: (A.sy * wa + B.sy * wb + C.sy * wc + D.sy * wd) / d, d, k: A.kd / d };
  };
  return (f, lo, hi) => {
    const [A, , C] = E[0], [B, , D] = E[1], w = Math.max(0.01, Math.hypot((B.x - A.x) * (1 - f) + (D.x - C.x) * f, (B.y - A.y) * (1 - f) + (D.y - C.y) * f));
    return { Q: [pt(0, f, lo), pt(1, f, lo), pt(1, f, hi), pt(0, f, hi)], w: [w, w] };
  };
}
/** how many screen pixels one of a texture's covers there @param {Proj[]} Q @param {number} rows @param {number} len */
const sizeOf = ([A0, B0, , A1], rows, len) => Math.max(Math.hypot(A1.x - A0.x, A1.y - A0.y) / rows, Math.hypot(B0.x - A0.x, B0.y - A0.y) / (len * PXM));
/** the seats' foot by the kind of stand: how far behind the wall, how high, and how near they are drawn one by one (m) @type {Record<StandKind, [number, number, number]>} */
const SEATS = { berm: [0.5, 0, 260], bleach: [0.6, 0.7, 260], arena: [0.3, 1, 200], grand: [0.5, 1, 260], open: [0.5, 1, 260], none: [0.5, 1, 260] };
/** how much of a straight there is at a point of the lap, 0 to 1: the floor along it is wider there, the bends' banks reach the rail @param {ChaseCam} view @param {number} s */
const walkAt = (view, s) => (view.geom ? 1 - bankAmount(view.geom, view.lapPos(s)) : 1);
/** how much higher a stand is behind that wider floor, m */ const LIFT = 0.95;
const WALL = 3.5; // from the outside lane to the padded wall
/** a strip begins where it is cut: a hair on, or it could be told as the end of the one before */ const CUT = 1e-4;
/** a strip's place along its 40 m tile of texture, in its pixels @param {ChaseCam} view @param {number} s */
const tileAt = (view, s) => { const p = view.lapPos(s + CUT); return (p - Math.floor(p / TEXM) * TEXM) * PXM; };
/** where a track is cut into strips: every so many meters of the lap, all of them parts of a 40 m tile */ const CUTS = [20, 10, 20 / 3, 5, 4, 10 / 3, 2.5, 2, 5 / 3];
/**
 * How far it is to the next cut in a track, some `far` meters on. The cuts are places on the track, where a tile of the stands or a stand begins among them: cut
 * from the camera on, every strip went along with it, and the bends, the stands' ends and the crowd in them were never twice in the same place.
 * @param {ChaseCam} view @param {number} s @param {number} far
 */
export function trackStep(view, s, far) {
  const p = view.lapPos(s), w = CUTS.find((c) => c <= far * 1.26) ?? CUTS[CUTS.length - 1];
  let q = Math.min(view.lap, (Math.floor(p / w + 1e-3) + 1) * w);
  for (const st of view.sc.course.stands ?? []) for (const e of [st[0], st[1]]) if (e > p + 0.02 && e < q) q = e;
  return Math.max(0.02, q - p);
}
/**
 * A frame's seats and boards, far to near, before the strips are drawn (chaseTrackside).
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {StripEnd[]} S @param {number[]} depth how far off each strip is @param {Edge} edge
 */
export function chaseStands(view, ctx, S, depth, edge) {
  const C = cacheOf(view), P = (C.planes ??= new Planes()), { sc } = view, steeple = !!sc.race.steeple, { layer } = P;
  P.seats.clear(); P.wall.clear(); P.rail.clear(); layer.begin(ctx);
  const look = venueLook(sc.course), own = seatsFor(sc.course).c[0], big = Math.abs(ctx.getTransform().a) || 1, flat = /** @type {[number, number]} */ ([0, 0]);
  for (let j = S.length - 2; j >= 0; j--) {
    const a = S[j], b = S[j + 1], d = depth[j], lp = view.lapPos(a.s + CUT), st = standAt(sc.course, lp), o0 = a.hw + WALL, len = b.s - a.s, u0 = tileAt(view, a.s);
    /** @type {[number, number]} */ const push = steeple ? [standPush(view, a.s), standPush(view, b.s)] : look.walk ? [walkAt(view, a.s) * look.walk, walkAt(view, b.s) * look.walk] : [0, 0];
    /** @type {[number, number]} */ const lift = look.walk && st ? [walkAt(view, a.s) * LIFT, walkAt(view, b.s) * LIFT] : [0, 0];
    if (st) {
      const kind = standKind(st), [o, h0, near] = SEATS[kind], h = venueLook(sc.course).foot ?? h0, za = standSize(sc.course, st, lp), zb = standSize(sc.course, st, lp + len - 2 * CUT);
      const K = d < near ? cornersOf(view, edge, a, b, [o0 + o, h, o0 + za[0], za[1], o0 + zb[0], zb[1]], push, lift) : null;
      if (K) {
        const t = standTex(view, st), r = sizeOf(K.Q, t.h, len), mip = r > 0.95 ? 0 : r > 0.48 ? 1 : r > 0.24 ? 2 : 3;
        // how full this stretch of stand is, by the 40 m tile it is in (the tiles join at a stair)
        const thin = Math.min(0.95, (1 - crowdAt(sc.course, Math.floor(lp / TEXM) * TEXM + TEXM / 2)) * 1.6), lv = sc.theme.packed || thin < 0.25 ? 0 : thin < 0.72 ? 1 : 2, up = K.Q[0].k * big > 5 && kind !== 'none', tex = t.at(up ? 3 : lv, mip), k = 1 / (1 << mip);
        if (layer.plane(K.Q[0], K.Q[1], K.Q[3], K.Q[2], { tex, u: [u0 * k, (u0 + len * PXM) * k], v: [tex.h, 0], w: K.w })) {
          P.seats.set(a, K.Q);
          if (up) { // near enough to be told apart: in rows, the farthest first
            const berm = kind === 'berm', n = berm ? 6 : clamp(Math.round(st[2] / 0.85), 6, 40), pts = [...K.Q];
            const big1 = (/** @type {number} */ k) => Math.max(0, Math.min(3, Math.floor(Math.log2(ROW.pxm / (k * big)) + 0.35))), stairs = berm ? flat : /** @type {[number, number]} */ ([stairsOf(kind), 1.1]), at = rowsAt(view, edge, a, b, [o0, o, h], za, zb, push, lift);
            for (let i = n - 1; i >= 0; i--) {
              const kd = i * 3 % KINDS, [lo, hi] = seenOf(true, kd, berm ? 2 : lv, !i), R = at((i + 0.12) / n, lo, hi);
              if (!R) continue;
              const w = big1(R.Q[0].k), row = rowTex(true, kd, berm ? 2 : lv, w, stairs, own, wideOf(R.Q, len)), m = 1 / (1 << w), v0 = (u0 / PXM) * ROW.pxm;
              layer.plane(R.Q[0], R.Q[1], R.Q[3], R.Q[2], { tex: row, u: [v0 * m, (v0 + len * ROW.pxm) * m], v: [row.h * (1 - lo / ROW.high), row.h * (1 - hi / ROW.high)], w: R.w, cut: true });
              if (!i || i === n - 1) pts.push(...R.Q);
            }
            P.seats.set(a, hull(pts));
          }
        }
      }
    } else if (sc.theme.rail && d < 150 && !(look.floor && walkAt(view, (a.s + b.s) / 2) < 0.5)) { // no stand here: they stand along the rail, three deep
      const pts = [];
      for (const [o, h, n] of [[1.75, 0.3, 4], [1.1, 0.15, 1], [0.45, 0, 2]]) {
        const [lo, hi] = seenOf(false, n, 0, o < 1), R = cornersOf(view, edge, a, b, [o0 + o, h + lo, o0 + o, h + hi], push);
        if (!R) continue;
        const w = Math.max(0, Math.min(3, Math.floor(Math.log2(ROW.pxm / (R.Q[0].k * big)) + 0.35))), row = rowTex(false, n, o < 1 ? 0 : 1, w, flat, own, wideOf(R.Q, len)), m = 1 / (1 << w), v0 = (u0 / PXM) * ROW.pxm;
        layer.plane(R.Q[0], R.Q[1], R.Q[3], R.Q[2], { tex: row, u: [v0 * m, (v0 + len * ROW.pxm) * m], v: [row.h * (1 - lo / ROW.high), row.h * (1 - hi / ROW.high)], w: R.w, cut: true });
        pts.push(...R.Q);
      }
      if (pts.length) P.seats.set(a, hull(pts));
    }
    const bend = look.floor && walkAt(view, (a.s + b.s) / 2) < 0.5;
    const rb = look.walk && st ? [1, 2] : [0, 1], K = d < 150 && (st || !bend) ? cornersOf(view, edge, a, b, [o0, rb[0], o0, rb[1]], push, lift) : null; // (before a raised stand, along its front)
    // (the boards read left to right as seen from the track)
    if (K) {
      const r = sizeOf(K.Q, 48, len), mip = r > 0.8 ? 0 : r > 0.4 ? 1 : r > 0.2 ? 2 : 3, k = 1 / (1 << mip), tex = adsTex(view, mip, look.floor ? st ? 'smoked' : 'tube' : look.front), cut = look.front === 'rail';
      if (layer.plane(K.Q[0], K.Q[1], K.Q[3], K.Q[2], { tex, u: [(TEXW - u0) * k, (TEXW - u0 - len * PXM) * k], v: [tex.h, 0], w: K.w, cut })) P.wall.set(a, K.Q);
    }
    if (bend && d < 150) { // the rail right on the track's edge, and behind it, on the hall's floor, those who watch from there
      const pts = [], o1 = a.hw + RAIL, low = /** @type {[number, number]} */ ([-liftAt(view, a.s), -liftAt(view, b.s)]);
      for (const [o, n] of [[1.35, 4], [0.5, 2]]) {
        const [lo, hi] = seenOf(false, n, 0, false), R = cornersOf(view, edge, a, b, [o1 + o, lo, o1 + o, hi], flat, low);
        if (!R) continue;
        const w = Math.max(0, Math.min(3, Math.floor(Math.log2(ROW.pxm / (R.Q[0].k * big)) + 0.35))), row = rowTex(false, n, 1, w, flat, own, wideOf(R.Q, len)), m = 1 / (1 << w), v0 = (u0 / PXM) * ROW.pxm;
        layer.plane(R.Q[0], R.Q[1], R.Q[3], R.Q[2], { tex: row, u: [v0 * m, (v0 + len * ROW.pxm) * m], v: [row.h * (1 - lo / ROW.high), row.h * (1 - hi / ROW.high)], w: R.w, cut: true });
        pts.push(...R.Q);
      }
      const K = cornersOf(view, edge, a, b, [o1, 0, o1, 1.1], flat);
      if (K) {
        const r = sizeOf(K.Q, 48, len), mip = r > 0.8 ? 0 : r > 0.4 ? 1 : r > 0.2 ? 2 : 3, k = 1 / (1 << mip), tex = adsTex(view, mip, 'tube');
        layer.plane(K.Q[0], K.Q[1], K.Q[3], K.Q[2], { tex, u: [(TEXW - u0) * k, (TEXW - u0 - len * PXM) * k], v: [tex.h, 0], w: K.w, cut: true });
        pts.push(...K.Q);
      }
      if (pts.length) P.rail.set(a, hull(pts));
    }
  }
  layer.end(ctx);
}
/**
 * The rows of the crowd the stands and rails around a lap have, each to be made before the race (Scene.prewarm): the first look at a stand from a way off made
 * seven at once, a long pause as a bend came out. Those seen more nearly end on last. @param {ChaseCam} view @returns {(() => void)[]}
 */
export function crowdAhead(view) {
  const { sc } = view, { course } = sc, look = venueLook(course), own = seatsFor(course).c[0];
  /** @type {Map<string, [boolean, number, number, [number, number]]>} */ const R = new Map(), add = (/** @type {[boolean, number, number, [number, number]]} */ ...r) => { R.set(r.join(), r); };
  let rail = false;
  for (let m = 5; m < view.lap; m += 10) {
    const lp = view.lapPos(m), st = standAt(course, lp), kind = st && standKind(st);
    if (!kind) { rail ||= !!sc.theme.rail; continue; }
    if (kind === 'none') continue;
    const thin = Math.min(0.95, (1 - crowdAt(course, Math.floor(lp / TEXM) * TEXM + TEXM / 2)) * 1.6), lv = kind === 'berm' ? 2 : sc.theme.packed || thin < 0.25 ? 0 : thin < 0.72 ? 1 : 2;
    for (let k = 0; k < KINDS; k++) add(true, k, lv, kind === 'berm' ? [0, 0] : [stairsOf(kind), 1.1]);
  }
  if (rail) { add(false, 4, 1, [0, 0]); add(false, 1, 1, [0, 0]); add(false, 2, 0, [0, 0]); }
  if (look.floor) { add(false, 4, 1, [0, 0]); add(false, 2, 1, [0, 0]); }
  return [1, 2, 4].flatMap((w) => [...R.values()].map(([sit, k, lv, stairs]) => () => { for (const mip of [1, 0]) rowTex(sit, k, lv, mip, stairs, own, w); }));
}
/** how far outside the last lane the rail of a bend is, m */ const RAIL = 0.35;
/** how high the bank lifts a track's outside at s, m @param {ChaseCam} view @param {number} s */
const liftAt = (view, s) => (view.geom ? bankLift(view.geom, view.lapPos(s), 99) : 0);

/** how many times as wide those in a row are drawn, by how nearly end on it is seen @param {Proj[]} Q @param {number} len */
const wideOf = ([A, B], len) => { const q = Math.hypot(B.x - A.x, B.y - A.y) / len / Math.max(0.01, (A.k + B.k) / 2); return q > 0.62 ? 1 : q > 0.31 ? 2 : 4; };
/** how far apart the stairs in a stand are, m (standLook's sections) @param {StandKind} kind */ const stairsOf = (kind) => (kind === 'arena' ? 10 : 13);
/**
 * The stand textures for the camera behind: one per kind and size of stand at a venue. Three fills
 * of the stand (full, half empty, mostly empty), each at three sizes for near, middle and far,
 * made when first needed.
 * @param {ChaseCam} view @param {Stand} st @returns {StandTex}
 */
function standTex(view, st) {
  const course = view.sc.course, kind = standKind(st), key = `${kind}:${st[2]}:${st[3]}`, C = cacheOf(view);
  const had = C.stex.get(key);
  if (had) return had;
  const seed = hashStr(course.id + key), grass = course.theme.grass;
  const rows = kind === 'berm' ? 12 : clamp(Math.round(st[2] / 0.85), 6, 40), hpx = rows * (kind === 'berm' ? 12 : 16);
  const [base, bx] = canvas(TEXW, hpx), [ov, ox] = canvas(TEXW, hpx);
  if (kind === 'berm') bermTex(bx, ox, grass, seed);
  else paintStand(bx, { ...standLook(kind, rows, seatsFor(course)), x0: 0, y0: 0, w: TEXW, h: hpx, pxm: PXM, rows,
      seed }, ox);
  /** @type {HTMLCanvasElement | null} */ let bare = null;
  const empty = () => {
    if (bare) return bare;
    const [c, x] = canvas(TEXW, hpx);
    if (kind === 'berm') boxes(x, shade(grass, -0.05), [0, 0, TEXW, hpx]); else paintStand(x, { ...standLook(kind, rows, seatsFor(course)), density: 0, x0: 0, y0: 0, w: TEXW, h: hpx, pxm: PXM, rows, seed });
    return (bare = c);
  };
  /** @type {Map<number, Tex>} */ const made = new Map();
  /** @param {number} lv how empty @param {number} mip how much smaller */
  const at = (lv, mip) => {
    const k = lv * 4 + mip, was = made.get(k);
    if (was) return was;
    const f = 1 / (1 << mip), [c, x] = canvas(Math.round(TEXW * f), Math.max(4, Math.round(hpx * f)));
    x.imageSmoothingQuality = 'high';
    x.drawImage(lv === 3 ? empty() : base, 0, 0, c.width, c.height);
    if (lv && lv < 3) { x.globalAlpha = lv === 1 ? 0.5 : 0.95; // (3: the seats alone)
      x.drawImage(ov, 0, 0, c.width, c.height); }
    const t = texOf(c, x);
    made.set(k, t);
    return t;
  };
  let avg = '#4a4d55';
  if (kind === 'berm') avg = shade(grass, -0.08);
  else if (kind === 'arena') avg = '#3a3036';
  const t = { at, h: hpx, avg };
  C.stex.set(key, t);
  return t;
}
/**
 * How each kind of stand's seating looks from behind.
 * @param {StandKind} kind @param {number} rows @param {import('./trackPaint.js').Seats} seats
 */
function standLook(kind, rows, seats) {
  const indoor = kind === 'arena', bleach = kind === 'bleach';
  let riser = '#40464e', concourse = 0;
  if (bleach) riser = '#59616a';
  else if (indoor) riser = '#2a2d33';
  if (kind === 'grand' && rows > 18) concourse = 0.42;
  else if (kind === 'open' && rows > 24) concourse = 0.5;
  return {
    density: bleach ? 0.6 : 0.92, drop: 0.6, seat: bleach ? ['#c3c8cd', '#b2b8be'] : seats.c, mosaic: seats.mosaic,
    section: indoor ? 10 : 13, riser, concourse, shadow: kind === 'grand' ? 0.42 : 0, gloom: indoor ? 0.5 : 0,
  };
}
/**
 * A grass bank's texture: the grass, people sitting on blankets; the overlay hides half of them.
 * @param {CanvasRenderingContext2D} bx @param {CanvasRenderingContext2D} ox @param {string} g @param {number} seed
 */
function bermTex(bx, ox, g, seed) {
  const R = new RNG(seed), hpx = 144;
  boxes(bx, shade(g, -0.05), [0, 0, TEXW, hpx]);
  for (let i = 0; i < 2600; i++) {
    bx.fillStyle = R.next() < 0.5 ? rgba(shade(g, -0.3), 0.4) : rgba(mix(g, '#f4f0c8', 0.3), 0.35);
    bx.fillRect(R.next() * TEXW, R.next() * hpx, 1, 2);
  }
  for (let i = 0; i < 520; i++) {
    const px = R.next() * TEXW, py = 4 + R.next() * (hpx - 8), blank = R.next() < 0.35, gone = R.next();
    if (blank) boxes(bx, R.pick(['#c8102e', '#2f5c9e', '#f2c230', '#e8e4da', '#7b4fa0']), [px - 4, py + 2, 12, 4]);
    boxes(bx, R.pick(SHIRTS), [px, py - 1, 4, 5]);
    boxes(bx, R.pick(SKIN), [px + 0.8, py - 4, 2.6, 3]);
    if (gone < 0.5) boxes(ox, shade(g, -0.05), [px - 0.5, py - 4.5, 5, 10]);
  }
}
/** The padded wall's ad boards. @param {ChaseCam} view @param {number} mip how much smaller @param {string} [front] what is there */
function adsTex(view, mip, front = venueLook(view.sc.course).front) {
  const C = cacheOf(view), L = ((C.ads ??= {})[front ?? ''] ??= []), was = L[mip];
  if (was) return was;
  const [c, x] = canvas(TEXW, 48);
  if (front) paintFront(x, front, [TEXW, 48], PXM);
  else paintAds(x, [0, 0, TEXW, 48], { pxm: PXM, seed: hashStr(view.sc.course.id) + 3, boardM: 5.5 });
  if (!mip) return (L[0] = texOf(c, x));
  const [d, y] = canvas(TEXW >> mip, 48 >> mip);
  y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, d.width, d.height);
  return (L[mip] = texOf(d, y));
}

// ------------------------------------------------------------------ trackside
/**
 * What the trackside painters share along one strip: its ends and distance, the stand there, how
 * far an outside water jump pushes it back, a plane between two lines in one color (quad), haze
 * far away, and its seats (tex: chaseStands), false if it has none to be seen one by one.
 * @typedef
 *   {{ d: number, lp: number, o0: number, quad: (o1: number, h1: number, o2: number, h2: number, col: string) => void,
 *   haze: (o1: number, h1: number, o2: number, h2: number) => void, tex: () => boolean, fog: Fog, look: import('./venueLook.js').VenueLook, rib: (pts: [number, number][], col: string, wid: number) => void }} Side
 */
/**
 * Outside the track along one segment: the apron, then the stand (or a fence), with the padded
 * wall and its ad boards in front. Drawn far to near with the shoulders.
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {StripEnd} a @param {StripEnd} b
 * @param {number} d @param {Edge} edge @param {Fog} fog
 */
// eslint-disable-next-line max-params -- the call shape chase.js uses
export function chaseTrackside(view, ctx, a, b, d, edge, fog) {
  const sc = view.sc, th = sc.theme, steeple = !!sc.race.steeple;
  const P = cacheOf(view).planes, seats = P?.seats.get(a), wall = P?.wall.get(a), rail = P?.rail.get(a), floor = venueLook(sc.course).floor;
  // room for an outside water jump
  const { walk } = venueLook(sc.course), fA = walk ? walkAt(view, a.s) : 0, fB = walk ? walkAt(view, b.s) : 0;
  const pA = steeple ? standPush(view, a.s) : fA * (walk ?? 0), pB = steeple ? standPush(view, b.s) : fB * (walk ?? 0);
  // (the grass past it, over the foot of the boards farther on)
  const w = view.vergeW(a);
  view.poly(ctx, [edge(a, a.hw + 3 + pA, 0), edge(b, b.hw + 3 + pB, 0), edge(b, b.hw + w, 0), edge(a, a.hw + w, 0)], fog(th.grass, d), true);
  const lA = floor ? -liftAt(view, a.s) : 0, lB = floor ? -liftAt(view, b.s) : 0, in0 = floor ? 0.3 : 0; // (a hall's floor, level behind the bank)
  const apron = [edge(a, a.hw + in0, 0.01 + lA), edge(b, b.hw + in0, 0.01 + lB), edge(b, b.hw + 3 + (floor ? 0.6 : 0) + pB, 0.01 + lB), edge(a, a.hw + 3 + (floor ? 0.6 : 0) + pA, 0.01 + lA)];
  view.poly(ctx, apron, fog(floor ? floor : shade(surfaceNow(sc, d / 70), walk ? -0.2 : -0.08), d), true);
  if (floor) view.poly(ctx, [edge(a, a.hw, 0.012), edge(b, b.hw, 0.012), edge(b, b.hw + 0.3, 0.012), edge(a, a.hw + 0.3, 0.012)], fog(shade(surfaceNow(sc, d / 70), -0.05), d), true); // // (its joins closed: no grass between)
  const lp = view.lapPos(a.s + CUT), st = standAt(sc.course, lp), o0 = a.hw + WALL;
  /** @type {Side['quad']} */ let quad;
  const za = st ? standSize(sc.course, st, lp) : null, zb = st ? standSize(sc.course, st, lp + b.s - a.s - 2 * CUT) : null, off = o0, ft = st ? venueLook(sc.course).foot ?? SEATS[standKind(st)][1] : 0;
  // (a point of the stand as if it were as big all the way along, put where it is at that end)
  const at = (/** @type {StripEnd} */ e, /** @type {number} */ p, /** @type {[number, number] | null} */ z, /** @type {number} */ o, /** @type {number} */ h) =>
    (st && z ? edge(e, off + (o - off) * z[0] / st[2] + p, (h <= ft ? h : h <= st[3] ? ft + (h - ft) * (z[1] - ft) / (st[3] - ft) : z[1] + h - st[3]) + (h >= ft ? (e === a ? fA : fB) * LIFT : 0)) : edge(e, o + p, h));
  quad = (o1, h1, o2, h2, col) => {
    view.poly(ctx, [at(a, pA, za, o1, h1), at(b, pB, zb, o1, h1), at(b, pB, zb, o2, h2), at(a, pA, za, o2, h2)], col);
  };
  const hazeCol = rgba(th.sky[1], clamp((d - 60) / 400, 0, 0.6));
  /** @type {Side} */
  const S = {
    d, lp, o0, quad, fog, look: venueLook(sc.course),
    rib: (pts, col, wid) => { // (a beam at each fifth meter of the lap)
      const len = b.s - a.s;
      for (let m = Math.ceil(lp / 5 - 1e-3) * 5; m < lp + len; m += 5) {
        const t = clamp((m - lp) / len, 0, 1);
        lineW(view, ctx, pts.map(([o, h]) => { const A = at(a, pA, za, o0 + o, h), B = at(b, pB, zb, o0 + o, h); return /** @type {P3} */ ([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]); }), fog(col, d), wid);
      }
    },
    haze: (o1, h1, o2, h2) => { if (d > 90) quad(o1, h1, o2, h2, hazeCol); },
    tex: () => { if (seats) P?.layer.fill(ctx, seats, wall); return !!seats; }, // (and the boards below them)
  };
  if (st) {
    const next = standAt(sc.course, view.lapPos(b.s + 0.05));
    // (where another goes on from it, not quite as steep: the sliver between the two slopes, or a line of sky showed there)
    if (next && next !== st) {
      const slopes = [SEATS[standKind(st)], [st[2], st[3]], [next[2], next[3]], SEATS[standKind(next)]];
      view.poly(ctx, slopes.map(([o, h]) => edge(b, o0 + o + pB, h)), fog(standTex(view, st).avg, d), true);
    }
    if (S.look.front === 'rail' && standKind(st) !== 'berm') { const [o, h0] = SEATS[standKind(st)], h = S.look.foot ?? h0; quad(o0 - 0.6, 0.015, o0 + o, 0.015, fog('#8d9194', d)); if (walk) quad(o0, h, o0 + o, h, fog('#8d9194', d)); quad(o0 + (walk ? 0 : o), 0, o0 + (walk ? 0 : o), h, fog(shade(S.look.wall, -0.12), d)); } // (what is under the rail)
    standSide(S, standKind(st), st, standTex(view, st));
    // where it begins and where it ends, what is seen of it end on
    const before = standAt(sc.course, view.lapPos(a.s - 0.05)), I = infieldOf(view), cam = /** @type {{ x: number, y: number } | undefined} */ (view.cam);
    for (const [e, p, z, other, way] of /** @type {[StripEnd, number, [number, number] | null, Stand | null, number][]} */ ([[a, pA, za, before, -1], [b, pB, zb, next, 1]])) {
      if (other === st || !cam) continue;
      const A = edge(e, 0, 0), B = edge(e, 10, 0), tx = -(B[1] - A[1]) / 10, ty = (B[0] - A[0]) / 10, on = edge(way < 0 ? b : a, 0, 0), s = Math.sign((A[0] - on[0]) * tx + (A[1] - on[1]) * ty) || 1;
      if (((cam.x - A[0]) * tx + (cam.y - A[1]) * ty) * s <= 0) continue; // (from behind it)
      const roofed = standKind(st) === 'grand' && (!other || standKind(other) !== 'grand');
      if (other && !roofed) continue;
      standEnd({ view, ctx, fog, d, look: S.look, I, P: (o, h) => at(e, p, z, o0 + o, h) }, standKind(st), st, !other);
    }
    if (floor && lA + lB < -0.05) view.poly(ctx, [edge(a, o0 + pA, lA), edge(b, o0 + pB, lB), edge(b, o0 + pB, 0.05), edge(a, o0 + pA, 0.05)], fog(shade(S.look.wall, -0.12), d), true);
    if (walk) { quad(o0 - 0.02, 0, o0 - 0.02, 0.14, fog('#8b9195', d)); if (fA > 0.5) quad(o0 - 0.02, 0.62, o0 - 0.02, 0.7, fog('#b81d2a', d)); } // (a skirting, and a line along the wall)
  } else if (rail) { /* (nothing between the rail and the hall's wall) */ }
  else if (seats) { quad(o0 - 0.6, 0.015, o0 + 2.4, 0.015, fog('#8d9194', d)); P?.layer.fill(ctx, seats); } // (those along the rail)
  else { // a chain-link fence behind the wall, and whatever the venue has beyond it
    quad(o0 + 1.5, 0, o0 + 1.5, 2.3, rgba('#46505a', 0.28));
    quad(o0 + 1.5, 2.25, o0 + 1.5, 2.4, fog('#6c757e', d));
  }
  // the padded wall with ad boards, all the way around
  const r0 = walk && st ? 1 : 0;
  if (rail && !st) { P?.layer.fill(ctx, rail); return; }
  if (wall) { if (!seats || !st || S.look.front === 'rail') P?.layer.fill(ctx, wall); if (d > 90) quad(o0, r0, o0, r0 + 1.0, hazeCol); } else quad(o0, r0, o0, r0 + 1.0, fog(S.look.front ? S.look.front === 'rail' ? '#b9bfc1' : S.look.front : adCols(hashStr(sc.course.id) + 3)[Math.floor(lp / 5.5) % 4], d));
  if (S.look.front !== 'rail') quad(o0, 0.95, o0, 1.05, fog(S.look.front ? shade(S.look.front, 0.3) : '#f4f4f2', d));
  if (rail) P?.layer.fill(ctx, rail);
}
/**
 * One kind of stand along a strip, from the camera behind: its seating as a textured plane near
 * the camera (a flat color far off), and what it has around it.
 * @param {Side} S @param {StandKind} kind @param {Stand} st @param {StandTex} t
 */
function standSide({ d, lp, o0, quad, haze, tex, fog, look, rib }, kind, st, t) {
  const [, , dep, ht] = st;
  const [o, h0] = SEATS[kind], h = look.foot ?? h0, seats = (/** @type {string} */ col = t.avg) => { if (!tex()) quad(o0 + o, h, o0 + dep, ht, fog(col, d)); };
  switch (kind) {
    case 'berm':
      seats();
      haze(o0 + 0.5, 0, o0 + dep, ht);
      return;
    case 'bleach':
      quad(o0 + dep, 0, o0 + dep, ht + 1, fog('#6d757d', d));
      seats('#9aa1a8');
      quad(o0 + dep - 0.2, ht + 0.9, o0 + dep, ht + 1.05, fog('#c3c8cd', d));
      haze(o0 + 0.6, 0.7, o0 + dep, ht);
      return;
    case 'arena': { // steep seats, a rail along the top; on a balcony, what holds it up and a lit ribbon board along its front
      if (h > 2) {
        quad(o0 + dep * 0.6, 0, o0 + dep * 0.6, h, fog(shade(look.wall, -0.45), d));
        quad(o0 + o, h - 0.25, o0 + dep * 0.6, h - 0.25, fog(shade(look.wall, -0.6), d));
        rib([[0.8, 0], [0.8, h - 0.2]], look.post, 0.5);
      }
      seats();
      if (h > 2) { quad(o0 + o, h - 0.7, o0 + o, h + 0.1, fog('#23262b', d)); quad(o0 + o, h + 0.1, o0 + o, h + 0.55, fog(look.back, d)); quad(o0 + o, h + 0.95, o0 + o, h + 1.02, fog('#c9ced2', d)); }
      quad(o0 + dep, ht, o0 + dep, ht + 0.7, fog(shade(look.wall, -0.1), d)); quad(o0 + dep, ht + 1.02, o0 + dep, ht + 1.1, fog('#c9ced2', d));
      if (dep < 10 || h > 2) return;
      const m = o0 + dep * 0.5;
      quad(m, ht * 0.5, m, ht * 0.5 + 0.55, fog('#15171b', d));
      const lit = ['#d8262e', '#f2c230', '#3d7ee0', '#e8e8e8'][Math.floor(lp / 21) % 4];
      if (Math.floor(lp / 7) % 3 !== 1) quad(m, ht * 0.5 + 0.08, m, ht * 0.5 + 0.47, fog(lit, d * 0.5));
      return;
    }
    case 'none': return;
    case 'grand': case 'open':
      seats();
      haze(o0 + 0.5, 1.0, o0 + dep, ht);
      if (kind !== 'grand') {
        quad(o0 + dep, ht, o0 + dep, ht + 0.5, fog(look.wall, d)); quad(o0 + dep, ht + 1.02, o0 + dep, ht + 1.12, fog('#b9bfc5', d)); // the parapet and the rail along the top
        return;
      }
      // the back wall, then the roof: its dark underside, lit along the front, and the fascia
      quad(o0 + dep, ht, o0 + dep, ht + 4.6, fog(look.back, d));
      quad(o0 + dep * 0.28, ht + 4.4, o0 + dep + 1, ht + 5.0, fog(look.under, d));
      if (d < 170) rib([[dep, ht + 0.2], [dep * 0.86, ht + 3.3], [dep * 0.28, ht + 4.42]], look.rib, 0.5);
      quad(o0 + dep * 0.28, ht + 4.35, o0 + dep * 0.28, ht + 5.1, fog(look.edge, d));
      quad(o0 + dep * 0.28 + 0.6, ht + 4.42, o0 + dep * 0.28 + 1.6, ht + 4.5, fog('#fff6d8', d * 0.6));
  }
}

/**
 * A stand seen end on: the steps the seats stand on, what holds them up with the dark between, the rail up the side, and the roof's end.
 * @param {{ view: ChaseCam, ctx: CanvasRenderingContext2D, fog: Fog, d: number, look: import('./venueLook.js').VenueLook, I: Infield, P: (o: number, h: number) => P3 }} E P: a point of it, how far back and how high
 * @param {StandKind} kind @param {Stand} st @param {boolean} open nothing goes on from it: the whole end is seen
 */
function standEnd({ view, ctx, fog, d, look, P }, kind, st, open) {
  const [, , dep, ht] = st, [o, h0] = SEATS[kind], h = kind === 'berm' ? 0 : look.foot ?? h0, poly = (/** @type {[number, number][]} */ q, /** @type {string} */ col) => view.poly(ctx, q.map(([x, y]) => P(x, y)), fog(col, d), true);
  const line = (/** @type {[number, number][]} */ q, /** @type {string} */ col, /** @type {number} */ w) => lineW(view, ctx, q.map(([x, y]) => P(x, y)), fog(col, d), w);
  const slope = (/** @type {number} */ x) => h + (ht - h) * clamp((x - o) / (dep - o), 0, 1);
  if (kind === 'berm') { poly([[0.5, 0], [dep, ht], [dep + 6, 0]], shade(view.sc.theme.grass, -0.16)); return; }
  if (open) {
    const n = clamp(Math.round(dep / (d > 70 ? 2.4 : 0.85)), 3, 34), wall = look.wall, steps = /** @type {[number, number][]} */ ([]);
    for (let i = 0; i < n; i++) { const y = h + ((ht - h) * (i + 1)) / n; steps.push([o + ((dep - o) * i) / n, y], [o + ((dep - o) * (i + 1)) / n, y]); }
    if (kind === 'bleach') { // planks on a steel frame
      poly([[o, 0], [o, h], [dep, ht], [dep, 0]], '#3b4147');
      const m = Math.max(2, Math.round(dep / 2.2));
      for (let i = 0; i <= m; i++) {
        const x = o + ((dep - o) * i) / m, x2 = o + ((dep - o) * Math.min(m, i + 1)) / m;
        line([[x, 0], [x, slope(x)]], '#c3c8cd', 0.1); line([[x, 0], [x2, slope(x2)]], '#99a1a8', 0.07);
      }
      line([[o, h], [dep, ht]], '#d5d9dc', 0.16);
      for (let i = 1; i < steps.length; i += 2) line([[steps[i][0] - 0.5, steps[i][1]], steps[i]], '#e3e6e8', 0.1);
    } else {
      const low = h > 2 ? h - 0.7 : 0;
      poly([[o, low], ...(h > 0 ? /** @type {[number, number][]} */ ([[o, h]]) : []), ...steps, [dep + 0.35, ht], [dep + 0.35, low]], shade(wall, -0.06));
      line([[o, h], ...steps], shade(wall, 0.22), 0.09); // (the light along each step)
      if (h > 2) for (const x of [o + 0.4, dep * 0.6]) line([[x, 0], [x, low]], look.post, 0.5);
      // the bays under the seats, between columns
      const bay = clamp(dep / 5, 1.8, 4.2), head = 1.5;
      for (let x = o + 1.2; x + bay * 0.72 < dep; x += bay) {
        const x2 = x + bay * 0.72, y1 = slope(x) - head, y2 = slope(x2) - head;
        if (y1 < low + 1.6) continue;
        poly([[x, low + 0.02], [x, y1], [x2, y2], [x2, low + 0.02]], shade(wall, -0.62)); poly([[x, low + 0.02], [x, y1], [x + bay * 0.13, y1 + 0.1], [x + bay * 0.13, low + 0.02]], shade(wall, -0.32)); // (and how thick they are)
      }
    }
    if (d < 130) { // the rail up the side
      const m = Math.max(3, Math.round(dep / 1.8)), up = /** @type {[number, number][]} */ ([]);
      for (let i = 0; i <= m; i++) { const x = o + ((dep - o) * i) / m, y = slope(x) + 0.45; up.push([x, y + 0.95]); line([[x, y - 0.4], [x, y + 0.95]], '#c9ced2', 0.05); }
      line(up, '#dfe3e5', 0.07); line(up.map(([x, y]) => [x, y - 0.45]), '#c9ced2', 0.04);
    }
  }
  if (kind !== 'grand') return;
  // the wall behind the last row, and the roof's end: thick at the back, thin in front
  poly([[dep, ht], [dep, ht + 4.6], [dep + 0.6, ht + 4.8], [dep + 0.6, 0], [dep, 0]], shade(look.back, -0.12));
  poly([[dep * 0.28, ht + 4.4], [dep * 0.28, ht + 5.1], [dep + 1.2, ht + 6], [dep + 1.2, ht + 4.1]], look.roof);
  line([[dep * 0.28, ht + 4.42], [dep + 1.2, ht + 4.12]], look.edge, 0.14); line([[dep, ht * 0.96], [dep * 0.7, ht + 4.3]], look.rib, 0.42);
}

// ------------------------------------------------------------------ the infield
/** the long jump by each straight: how far inside the curb, and where its pit ends from the middle of the straight, m */
export const JUMP = { in: 4.4, end: 21 };
/**
 * The infield's frame, in world space, made once per camera.
 * @param {ChaseCam} view @returns {Infield}
 */
export function infieldOf(view) {
  const C = cacheOf(view);
  if (C.inf) return C.inf;
  const g = ovalOfView(view), lap = view.lap, off = view.sc.track.offset;
  const at = (/** @type {number} */ p) => view.at((((p - off) % lap) + lap) % lap);
  /** @type {[number, number][]} */
  const curb = [];
  for (let p = 0; p < lap; p += 2) {
    const s = (((p - off) % lap) + lap) % lap;
    curb.push(view.side(view.at(s), -view.hw(Math.max(0, s)) - 0.05));
  }
  // the frame: the oval's own middle, and along the straights as they are drawn. (By the middles of the straights as measured it lay turned: the line
  // eases into its bends and so its straights lie some 5 m on, and the long jumps ran out under the lanes.)
  const n = curb.length, cx = curb.reduce((v, p) => v + p[0], 0) / n, cy = curb.reduce((v, p) => v + p[1], 0) / n;
  const hd = (/** @type {number} */ p) => { const a = at(p - 1), b = at(p + 1), d = Math.hypot(b.x - a.x, b.y - a.y); return [(b.x - a.x) / d, (b.y - a.y) / d]; };
  const h = hd(lap - g.str / 2), k = hd(g.bend + g.str / 2), ul = Math.hypot(h[0] - k[0], h[1] - k[1]);
  const ux = (h[0] - k[0]) / ul, uy = (h[1] - k[1]) / ul, hm = at(lap - g.str / 2), out = (hm.x - cx) * uy - (hm.y - cy) * ux < 0 ? 1 : -1;
  const nx = uy * out, ny = -ux * out, across = Math.abs((hm.x - cx) * nx + (hm.y - cy) * ny); // (n: from the home straight to the back)
  C.inf = { curb, cx, cy, ux, uy, nx, ny, Rk: across - view.hw(0), sh: g.str / 2, z: view.z(0) };
  return C.inf;
}
/** Keeps the part of a polygon where sign * (along - lim) >= 0. @param {Infield} I @returns {(poly: [number, number][], lim: number, sign: number) => [number, number][]} */
function cutter(I) {
  const alOf = (/** @type {[number, number]} */ [x, y]) => (x - I.cx) * I.ux + (y - I.cy) * I.uy;
  /**
   * keep the part of a polygon where sign * (along - lim) >= 0 @param {[number, number][]} poly @param {number} lim
   * @param {number} sign
   */
  const cut = (poly, lim, sign) => {
    /** @type {[number, number][]} */
    const out = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length], vp = sign * (alOf(p) - lim), vq = sign * (alOf(q) - lim);
      if (vp >= 0) out.push(p);
      if (vp >= 0 !== vq >= 0) {
        const t = vp / (vp - vq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    return out;
  };
  return cut;
}
/**
 * Every other 5.5 m stripe across the infield, as polygons cut to the curb.
 * @param {Infield} I @param {number} Lmax @returns {P3[][]}
 */
function stripesOf(I, Lmax) {
  if (I.stripes) return I.stripes;
  const cut = cutter(I);
  I.stripes = [];
  for (let al = -Lmax, i = 0; al < Lmax; al += 5.5, i++) {
    if (i % 2) continue;
    const poly = cut(cut(I.curb, al, 1), al + 5.5, -1);
    if (poly.length >= 3) I.stripes.push(poly.map(([x, y]) => [x, y, I.z + 0.006]));
  }
  return I.stripes;
}
/**
 * A point of the infield frame, `al` along and `ac` across. @param {Infield} I @param {number} al @param {number} ac
 * @returns {[number, number]}
 */
export const W2 = (I, al, ac) => [I.cx + I.ux * al + I.nx * ac, I.cy + I.uy * al + I.ny * ac];
/**
 * A point of the infield frame at height z above the ground. @param {Infield} I @param {number} al @param {number} ac
 * @param {number} z @returns {P3}
 */
const W3 = (I, al, ac, z) => [...W2(I, al, ac), I.z + z];
/**
 * A rectangle in the infield frame: along a0..a1, across c0..c1, z above the ground.
 * @param {Infield} I @param {[number, number, number, number]} r @param {number} [z] @returns {P3[]}
 */
const rectW = (I, [a0, a1, c0, c1], z = 0.01) => [W3(I, a0, c0, z), W3(I, a1, c0, z), W3(I, a1, c1, z),
    W3(I, a0, c1, z)];
/**
 * A disc (or, from a0 to a1, a slice of one) in the infield frame.
 * @param {Infield} I @param {[number, number, number]} c along, across, radius
 * @param {{ a0?: number, a1?: number, n?: number, z?: number }} [o] @returns {P3[]}
 */
function discW(I, [al, ac, r], { a0 = 0, a1 = TAU, n = 18, z = 0.012 } = {}) {
  const out = a1 - a0 < TAU - 1e-6 ? [W3(I, al, ac, z)] : [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((a1 - a0) * i) / n;
    out.push(W3(I, al + Math.cos(t) * r, ac + Math.sin(t) * r, z));
  }
  return out;
}
/**
 * A polyline on the ground, in world points, in short projected pieces.
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {P3[]} pts @param {string} col
 * @param {number} wid
 */
function lineW(view, ctx, pts, col, wid) {
  ctx.strokeStyle = col;
  for (let i = 0; i + 1 < pts.length; i++) {
    const A = pts[i], B = pts[i + 1];
    const n = Math.max(1, Math.min(10, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 6)));
    let prev = view.proj(...A);
    for (let j = 1; j <= n; j++) {
      const t = j / n, q = view.proj(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
      if (q && prev && view.sc.eyes && q.d < 25) { // (through a runner's own eyes: a stroke as thick as its far end is there was a slab)
        const a = Math.max(0.3, (wid * prev.k) / 2), b = Math.max(0.3, (wid * q.k) / 2), flat = Math.abs(q.x - prev.x) >= Math.abs(q.y - prev.y) ? 1 : 0, up = 1 - flat;
        ctx.fillStyle = col; ctx.beginPath();
        ctx.moveTo(prev.x - a * up, prev.y - a * flat); ctx.lineTo(q.x - b * up, q.y - b * flat); ctx.lineTo(q.x + b * up, q.y + b * flat); ctx.lineTo(prev.x + a * up, prev.y + a * flat);
        ctx.fill();
      } else if (q && prev) {
        ctx.lineWidth = Math.max(0.6, wid * q.k);
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
      prev = q;
    }
  }
}

/**
 * What the infield painters share: the camera, the frame, a filled polygon fogged by its first
 * point's distance, a line on the ground at `z` (a, b in the frame), and the surface color.
 * @typedef {{ view: ChaseCam, ctx: CanvasRenderingContext2D, I: Infield, fog: Fog, surf: string, z: number,
 *   fogP: (q: P3[], col: string) => void,
 *   line: (p: [number, number, number, number], col: string, wid: number, dz?: number) => void,
 *   flat?: { x: CanvasRenderingContext2D, k: number, w: number, h: number } }} Ground flat: seen from above (fieldFromAbove), k pixels a meter
 */
/**
 * The infield, in world space: the curb's oval filled with mown stripes (indoors, the arena floor)
 * and the field-event areas. (Not clipped to the curb: what goes past it goes under the track, drawn next.)
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {Fog} fog @param {unknown} [_horizon] (unused)
 */
export function chaseInfield(view, ctx, fog, _horizon) {
  if (view.floor) { arenaBeds(groundFor(view, ctx, fog)); return; }
  if (view.laid) { bedsOf(groundFor(view, ctx, fog)); infieldPit(groundFor(view, ctx, fog)); return; }
  const sc = view.sc, I = infieldOf(view), th = sc.theme, z = I.z + 0.005;
  // the curb's outline, projected and clipped at the near plane
  /** @type {P3[]} */
  const curb = I.curb.map(([x, y]) => [x, y, z]);
  if (!view.poly(ctx, curb, view.indoor ? th.grass : shade(th.grass, -0.04))) return;
  /** @type {Ground} */
  const G = {
    view, ctx, I, fog, z, surf: surfaceNow(sc, 0.6),
    fogP: (q, col) => {
      const c = view.proj(...q[0]);
      view.poly(ctx, q, c ? fog(col, c.d) : col);
    },
    line: ([a0, c0, a1, c1], col, wid, dz = 0.01) => lineW(view, ctx,
        [[...W2(I, a0, c0), z + dz], [...W2(I, a1, c1), z + dz]], col, wid),
  };
  if (view.indoor) arenaFloor(G);
  else fieldOutdoors(G, I.sh + I.Rk + 2);
  // the steeplechase water jump inside the second bend, when this race doesn't use it
  const S = !view.indoor && !sc.race.steeple ? waterJump(sc.course) : null;
  if (S && !S.out) infieldWater(G, S);
}
/** what the painters below share, for what stands on a ground already laid @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {Fog} fog @returns {Ground} */
function groundFor(view, ctx, fog) {
  const I = infieldOf(view);
  return { view, ctx, I, fog, z: I.z + 0.005, surf: surfaceNow(view.sc, 0.6), fogP: (q, col) => { const c = view.proj(...q[0]); view.poly(ctx, q, c ? fog(col, c.d) : col); },
    line: ([a0, c0, a1, c1], col, wid, dz = 0.01) => lineW(view, ctx, [[...W2(I, a0, c0), I.z + 0.005 + dz], [...W2(I, a1, c1), I.z + 0.005 + dz]], col, wid) };
}
/** @param {Ground} G */
function infieldPit(G) { const { sc } = G.view, S = !sc.race.steeple ? waterJump(sc.course) : null; if (S && !S.out) waterPitOf(G, S); }
/** The infield from straight above, all that is laid flat on its grass: what drawGround looks up. @param {ChaseCam} view @returns {{ field: HTMLCanvasElement, half: [number, number], far: import('./trackGround.js').Far }} */
export function fieldFromAbove(view) {
  const C = cacheOf(view), I = infieldOf(view), half = /** @type {[number, number]} */ ([I.sh + I.Rk + 1, I.Rk + 1]);
  const fine = [];
  if (!C.far) for (let p = 0; p < view.lap; p++) { const s = (((p - view.sc.track.offset) % view.lap) + view.lap) % view.lap; fine.push(view.side(view.at(s), -view.hw(Math.max(0, s)))); }
  const far = (C.far ??= farFrom(I, fine));
  if (C.above) return { field: C.above, half, far };
  const w = view.sc.W * (view.sc.dpr || 1) > 1000 ? 4096 : 2048, h = Math.round((w * half[1]) / half[0]), [c, x] = canvas(w, h), k = w / (2 * half[0]);
  /** @type {ChaseCam} */ const flat = /** @type {ChaseCam} */ (/** @type {unknown} */ ({ sc: view.sc, geom: view.geom, lap: view.lap, cam: { x: 0, y: 0 }, at: view.at.bind(view), side: view.side.bind(view), hw: view.hw.bind(view), z: view.z.bind(view), indoor: false,
    proj: (/** @type {number} */ X, /** @type {number} */ Y) => { const dx = X - I.cx, dy = Y - I.cy; return { x: w / 2 + (dx * I.ux + dy * I.uy) * k, y: h / 2 + (dx * I.nx + dy * I.ny) * k, d: 1, k }; },
    /** @param {CanvasRenderingContext2D} g @param {P3[]} pts @param {string} col */
    poly(g, pts, col) { g.beginPath(); pts.forEach((p, i) => { const q = /** @type {Proj} */ (flat.proj(...p)); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }); g.closePath(); g.fillStyle = col; g.fill(); return true; } }));
  const G = groundFor(view, x, (col) => col);
  G.view = flat; G.surf = view.sc.course.surface ?? SURFACE;
  G.fogP = (q, col) => { flat.poly(x, q, col); };
  G.line = ([a0, c0, a1, c1], col, wid) => { x.strokeStyle = col; x.lineWidth = wid * k; x.beginPath(); x.moveTo(w / 2 + a0 * k, h / 2 + c0 * k); x.lineTo(w / 2 + a1 * k, h / 2 + c1 * k); x.stroke(); };
  G.flat = { x, k, w, h };
  if (view.indoor) arenaFlat(G); else fieldFlat(G);
  const S = !view.indoor && !view.sc.race.steeple ? waterJump(view.sc.course) : null;
  if (S && !S.out) waterPath(G, S);
  C.above = c;
  return { field: c, half, far };
}
/** the grass kept between the curb and the ends' track surface, how far past the middle of the infield that begins, m; the pole vault's lines in from the curb */
const VERGE = 2.2, APRON = 2, VAULT = 10.2;
/** where the discus cage and the shot put are, past the end of the straights and to the sides, m */ const THROW = { al: 9, ac: 13 };
/** The ends of the infield, laid with track surface to within 2.2 m of the curb all the way around. @param {Infield} I @returns {P3[][]} */
function apronsOf(I) {
  if (I.aprons) return I.aprons;
  const cut = cutter(I), n = I.curb.length;
  const line = /** @type {[number, number][]} */ (I.curb.map((p, i) => {
    const a = I.curb[(i + n - 1) % n], b = I.curb[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l, y = (b[0] - a[0]) / l;
    const k = x * (I.cx - p[0]) + y * (I.cy - p[1]) > 0 ? VERGE : -VERGE;
    return [p[0] + x * k, p[1] + y * k];
  }));
  return (I.aprons = [1, -1].map((e) => cut(line, e * (I.sh + APRON), e).map(([x, y]) => [x, y, I.z + 0.0065])));
}
/**
 * A block standing on the infield: its sides, far ones first, and its top.
 * @param {Ground} G @param {[number, number, number, number]} r along a0..a1, across c0..c1 @param {number} h m high @param {string} side @param {string} top
 */
function block({ view, I, fogP }, [a0, a1, c0, c1], h, side, top) {
  const c = /** @type {any} */ (view).cam ?? { x: 0, y: 0 }, Q = /** @type {[number, number][]} */ ([[a0, c0], [a1, c0], [a1, c1], [a0, c1]]);
  const far = (/** @type {number} */ i) => { const j = (i + 1) % 4, [x, y] = W2(I, (Q[i][0] + Q[j][0]) / 2, (Q[i][1] + Q[j][1]) / 2); return Math.hypot(x - c.x, y - c.y); };
  for (const i of [0, 1, 2, 3].sort((p, q) => far(q) - far(p))) {
    const j = (i + 1) % 4;
    fogP([W3(I, ...Q[i], 0.01), W3(I, ...Q[j], 0.01), W3(I, ...Q[j], h), W3(I, ...Q[i], h)], shade(side, i % 2 ? -0.08 : -0.2));
  }
  fogP(Q.map(([a, b]) => W3(I, a, b, h)), top);
}
/** A pole, or a bar between two. @param {Ground} G @param {[number, number, number]} p along, across, up @param {[number, number, number]} q @param {string} col @param {number} wid */
function rod({ view, ctx, I, fog }, p, q, col, wid) {
  const A = view.proj(...W3(I, ...p)), B = view.proj(...W3(I, ...q));
  if (!A || !B) return;
  ctx.strokeStyle = fog(col, A.d); ctx.lineWidth = Math.max(0.8, wid * A.k);
  ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
}
/** @param {string} c */ const bluish = (c) => { const n = parseInt(c.slice(1), 16); return (n & 255) > (n >> 16) + 20; };
/** A landing bed with its two standards and the bar over its front. @param {Ground} G @param {number} al its front, along @param {number} dir which way it is jumped
 * @param {number} ac @param {[number, number, number, number, number]} m deep, half wide, high, the bar, the standards */
function landingBed(G, al, dir, ac, [deep, half, h, bar, post]) {
  const th = G.view.sc.theme, mat = th.mat ?? (bluish(G.view.sc.course.surface ?? SURFACE) ? MAT_RED : MAT_BLUE), top = mix(mat, '#ffffff', 0.2), seam = mix(mat, '#ffffff', 0.55), side = mix(mat, '#101522', 0.28);
  const vault = bar > 3, f = al - dir * 0.15, front = vault ? 1.5 : 0, w = Math.min(half - 0.1, 2.3), cam = /** @type {any} */ (G.view).cam, [fx, fy] = W2(G.I, al, ac), [bx, by] = W2(G.I, al + dir * deep, ac);
  const box = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ c0, /** @type {number} */ c1, /** @type {number} */ hh) => {
    const r = /** @type {[number, number, number, number]} */ ([Math.min(a0, a1), Math.max(a0, a1), c0, c1]);
    block(G, r, hh, side, top);
    const Q = [[r[0], c0], [r[1], c0], [r[1], c1], [r[0], c1]];
    for (let i = 0; i < 4; i++) rod(G, [Q[i][0], Q[i][1], hh], [Q[(i + 1) % 4][0], Q[(i + 1) % 4][1], hh], seam, 0.07); // (its piping)
  };
  const pad = () => {
    box(al, al + dir * deep, ac - half, ac + half, h);
    for (const t of [1 / 3, 2 / 3]) rod(G, [al + dir * deep * t, ac - half, h], [al + dir * deep * t, ac + half, h], shade(mat, -0.1), 0.05);
  };
  // the vault's pad comes forward on both sides of the box the pole is planted in, its bar over the box
  const arms = () => { for (const e of [-1, 1]) box(al - dir * front, al, ac + e * 0.5, ac + e * half, h * 0.85); };
  const stands = () => {
    for (const e of [-1, 1]) {
      const c = ac + e * (vault ? half + 0.35 : w);
      block(G, [f - 0.45, f + 0.45, c - 0.16, c + 0.16], 0.12, '#3a3f48', '#565c66');
      rod(G, [f, c, 0.1], [f, c, post], '#aeb4bb', 0.13); rod(G, [f, c, 0.1], [f, c, post], '#eef0f1', 0.06);
    }
    rod(G, [f, ac - (vault ? half + 0.3 : w), bar], [f, ac + (vault ? half + 0.3 : w), bar], '#ffd21f', 0.07);
  };
  const pads = PADS.get(G.view) ?? new Map(), at = `${al} ${ac} ${G.I.ux}`; PADS.set(G.view, pads);
  if (!pads.has(at)) pads.set(at, { z: G.I.z + h, Q: [[al, ac - half], [al + dir * deep, ac - half], [al + dir * deep, ac + half], [al, ac + half]].map(([a, c]) => W2(G.I, a, c)) });
  const nearFront = Math.hypot(fx - cam.x, fy - cam.y) < Math.hypot(bx - cam.x, by - cam.y);
  if (nearFront) { pad(); if (vault) arms(); stands(); } else { stands(); if (vault) arms(); pad(); }
}
/**
 * Outdoors, laid out as an arena is: mown stripes; beside each straight the long and triple jump and inside it the pole vault, the one the other way
 * around from the other; both ends in track surface, the high jump in the middle of turn one's, the javelin down the middle of turn two's with
 * the discus and hammer cage on one side of it, the shot put on the other and the water jump around behind them.
 * @param {Ground} G @param {number} Lmax
 */
function fieldOutdoors(G, Lmax) {
  const { view, I, fogP } = G, th = view.sc.theme;
  const light = mix(th.grass, '#f6f1c4', 0.1); // the lighter stripes over the darker grass
  for (const q of stripesOf(I, Lmax)) fogP(q, light);
  fieldFlat(G); bedsOf(G);
}
/** The frame turned a quarter: along it is across the oval. @param {Infield} I @returns {Infield} */
const turned = (I) => ({ ...I, ux: I.nx, uy: I.ny, nx: -I.ux, ny: -I.uy });
/** @param {ChaseCam} view */ const planOf = (view) => { const F = inField(view.sc.course), I = infieldOf(view); return F ? { F, runs: runsOf(F, I.Rk) } : null; };
/** where the high jump's pad begins @param {Infield} I @param {ReturnType<typeof planOf>} plan */ const highAt = (I, plan) => (plan?.F.jumps === 'ends' ? I.sh + 26.8 : I.sh + 21);
/** What stands on it: the pole vaults' beds, the high jump's and the shot's stop board. @param {Ground} G */
function bedsOf(G) {
  const { I } = G, sh = I.sh, d2 = -sh - THROW.al, plan = planOf(G.view);
  if (plan) { for (const r of plan.runs) for (const [at, dir] of r.beds) landingBed(r.turn ? { ...G, I: turned(I) } : G, at, dir, r.c, [6, 3, 0.8, 4.6, 5.4]); } else for (const dir of [-1, 1]) landingBed(G, -dir * 24, -dir, dir * (I.Rk - VAULT), [6, 3, 0.8, 4.6, 5.4]);
  landingBed(G, highAt(I, plan), 1, 0, [4, 3, 0.7, 2, 2.4]); // the high jump, run at from the middle of the infield
  block(G, [d2 + 1.07, d2 + 1.2, THROW.ac - 0.6, THROW.ac + 0.6], 0.1, '#e8e6df', '#f6f5f0');
  // benches by the ends, with bags under them
  for (const [al, ac] of /** @type {[number, number][]} */ ([[sh + 17, -11], [sh + 17, 11], [d2 - 5, 3], [d2 + 3, -19]])) { block(G, [al, al + 0.4, ac - 1.2, ac + 1.2], 0.45, '#aab0b5', '#d5d9dc'); block(G, [al + 0.7, al + 1.1, ac - 0.9, ac - 0.3], 0.3, '#23262e', '#33373f'); block(G, [al + 0.8, al + 1.15, ac + 0.2, ac + 0.8], 0.32, '#7a1f2b', '#96303c'); }
}
/** A field of a track's own (infields.js): what is laid around it, the turf and its lines, and the run-ups. @param {Ground} G @param {NonNullable<ReturnType<typeof planOf>>} plan */
function ownField(G, { F, runs }) {
  const { view, ctx, I, fog, surf, fogP } = G, [hl, hw] = F.half, th = view.sc.theme, turf = F.turf ?? th.grass, round = F.round ?? surf, white = '#eef0ec', fl = G.flat;
  const curb = I.curb.map(([x, y]) => /** @type {P3} */ ([x, y, I.z + 0.006]));
  view.poly(ctx, curb, fog(round, 40));
  if (F.round && F.jumps === 'sides') fogP(rectW(I, [-hl - 3, hl + 3, -hw - 3.4, hw + 3.4], 0.007), shade(turf, -0.06)); // (turf a little past the lines)
  if (F.pitch === 'football') fogP(rectW(I, [-hl - 1.6, hl + 1.6, -hw - 1.6, hw + 1.6], 0.008), white);
  fogP(rectW(I, [-hl, hl, -hw, hw], 0.009), turf);
  if (fl) { // mown a shade lighter and darker in turn
    for (let a = -hl, i = 0; a < hl - 0.1; a += hl / 10, i++) if (i % 2) fogP(rectW(I, [a, a + hl / 10, -hw, hw]), mix(turf, '#f6f1c4', 0.07));
  }
  const bar = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ c0, /** @type {number} */ c1) => fogP(rectW(I, [a0, a1, c0, c1], 0.011), white);
  if (F.pitch === 'football') {
    const goal = hl - 9.14;
    if (F.ends) for (const e of [-1, 1]) fogP(rectW(I, [Math.min(e * goal, e * hl), Math.max(e * goal, e * hl), -hw, hw], 0.01), F.ends);
    for (let i = 0; i <= 20; i++) { const a = -goal + (goal / 10) * i; bar(a - 0.06, a + 0.06, -hw, hw); }
    for (const e of [-1, 1]) if (!F.ends) bar(e * hl - 0.1, e * hl + 0.1, -hw, hw);
    if (fl) {
      const { x, k, w, h } = fl, put = (/** @type {string} */ t, /** @type {number} */ al, /** @type {number} */ ac, /** @type {number} */ turn, /** @type {number} */ size, /** @type {string} */ col, wide = 99) => { x.save(); x.translate(w / 2 + al * k, h / 2 + ac * k); x.rotate(turn); x.font = `900 ${size * k}px Archivo, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, 0, 0, wide * k); x.restore(); };
      x.fillStyle = white;
      for (let y = 1; y < 100; y++) if (y % 5) for (const c of [-hw + 0.3, -3, 3, hw - 1.1]) x.fillRect(w / 2 + (-goal + y * 0.9144) * k, h / 2 + c * k, Math.max(1, 0.1 * k), 0.8 * k); // (hash marks)
      for (let i = 1; i < 10; i++) for (const e of [-1, 1]) put(String(i > 5 ? 100 - i * 10 : i * 10).split('').join(' '), -goal + i * 9.144, e * (hw - 7.3), e > 0 ? 0 : Math.PI, 2.3, white);
      (F.words ?? []).forEach((t, i) => put(t, (i ? 1 : -1) * (hl - 4.57), 0, i ? Math.PI / 2 : -Math.PI / 2, 7.4, F.ink ?? white, 40));
      if (F.mid) { x.fillStyle = F.ends ?? '#7d1f2c'; if (!F.ends) put(F.mid, 0, 0, 0, 12, '#a02c3a'); else { put(F.mid, 0, 0, 0, 11.4, white); put(F.mid, 0, 0, 0, 10, F.ink ?? white); } }
    }
  } else if (F.pitch === 'soccer') {
    for (const a of [-hl, 0, hl]) bar(a - 0.07, a + 0.07, -hw, hw);
    for (const c of [-hw, hw]) bar(-hl, hl, c - 0.07, c + 0.07);
    for (const e of [-1, 1]) for (const [dp, wd] of [[16.5, 20.16], [5.5, 9.16]]) { const a = e * (hl - dp); bar(a - 0.07, a + 0.07, -wd, wd); for (const c of [-wd, wd]) bar(Math.min(a, e * hl), Math.max(a, e * hl), c - 0.07, c + 0.07); }
    const ring = discW(I, [0, 0, 9.15], { n: 40, z: 0.011 }); lineW(view, ctx, [...ring, ring[0]], fog(white, 40), 0.14);
  }
  // the run-ups, and what they land in
  for (const r of runs) {
    const T = r.turn ? { ...G, I: turned(I) } : G, rub = F.round ? surf : mix(surf, '#2a0f0a', 0.16);
    fogP(rectW(T.I, [r.a[0], r.a[1], r.c - 0.61, r.c + 0.61], 0.012), rub);
    for (const c of [r.c - 0.61, r.c + 0.61]) fogP(rectW(T.I, [r.a[0], r.a[1], c - 0.03, c + 0.03], 0.013), white);
    for (const b of r.boards) fogP(rectW(T.I, [b - 0.1, b + 0.1, r.c - 0.61, r.c + 0.61], 0.014), '#f6f6f0');
    for (const [a0, a1] of r.sand) {
      if (!fl) { fogP(rectW(T.I, [Math.min(a0, a1), Math.max(a0, a1), r.c - 1.45, r.c + 1.45], 0.014), SAND); continue; }
      const { x, w, h } = fl;
      x.save(); if (r.turn) { x.translate(w / 2, h / 2); x.rotate(Math.PI / 2); x.translate(-w / 2, -h / 2); }
      sandPit(G, a0, a1, r.c); x.restore();
    }
  }
}
/**
 * A jumping pit from above: raked sand in a sunk box with a rubber lip, dug up where they land. @param {Ground} G @param {number} a0 its end by the board @param {number} a1 @param {number} c its middle, across
 */
function sandPit(G, a0, a1, c) {
  const { x, k, w, h } = /** @type {NonNullable<Ground['flat']>} */ (G.flat), l = Math.min(a0, a1), r = Math.max(a0, a1), X = (/** @type {number} */ a) => w / 2 + a * k, Y = (/** @type {number} */ q) => h / 2 + q * k, half = 1.45, R = new RNG(Math.round(a0 * 31 + c * 7) + 900);
  const rect = (/** @type {number} */ b, /** @type {string} */ col) => { x.fillStyle = col; x.fillRect(X(l - b), Y(c - half - b), (r - l + 2 * b) * k, (2 * half + 2 * b) * k); };
  rect(0.45, shade(G.surf, -0.12)); rect(0.14, '#c9c6bd'); rect(0, SAND);
  x.save(); x.beginPath(); x.rect(X(l), Y(c - half), (r - l) * k, 2 * half * k); x.clip();
  const u = 0.09, tones = [-0.09, -0.045, 0, 0.04, 0.08];
  for (let a = l; a < r; a += u) for (let q = -half; q < half; q += u) { x.fillStyle = shade(SAND, tones[Math.floor(R.next() * 5)] - 0.05); x.fillRect(X(a), Y(c + q), u * k + 1, u * k + 1); }
  for (let q = -half + 0.1; q < half; q += 0.22) { // (the rake's furrows, each with a light and a dark side)
    for (const [dq, col] of /** @type {[number, string][]} */ ([[0, shade(SAND, -0.2)], [0.08, shade(SAND, 0.14)]])) {
      x.strokeStyle = rgba(col, 0.5); x.lineWidth = 0.05 * k; x.beginPath();
      for (let a = l; a <= r; a += 0.5) x.lineTo(X(a), Y(c + q + dq + Math.sin(a * 1.7 + q * 9) * 0.03));
      x.stroke();
    }
  }
  const s = Math.sign(a1 - a0);
  for (let i = 0; i < 7; i++) { // where they came down: a hollow, and what was pushed out of it
    const a = a0 + s * R.range(3.6, 6.6), q = c + R.range(-0.7, 0.7), e = R.range(0.22, 0.42);
    for (const [da, m, col] of /** @type {[number, number, string][]} */ ([[0.22, 1.15, shade(SAND, 0.13)], [0, 1, shade(SAND, -0.2)]])) { x.fillStyle = rgba(col, 0.75); x.beginPath(); x.ellipse(X(a + s * da), Y(q), e * m * k, e * 0.62 * k, 0, 0, TAU); x.fill(); }
  }
  x.fillStyle = 'rgba(60,40,20,.38)'; x.fillRect(X(l), Y(c - half), (r - l) * k, 0.13 * k); x.fillRect(X(l), Y(c - half), 0.13 * k, 2 * half * k);
  x.restore();
}
/** The lines painted along the infield, which are drawn as lines and not as part of its picture. @param {ChaseCam} view @returns {[number, number, number][]} from, to, across */
export function infieldLines(view) {
  const C = cacheOf(view), I = infieldOf(view), { sh, Rk } = I, L = /** @type {[number, number, number][]} */ ([]);
  if (C.lines) return C.lines;
  const two = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c, /** @type {number} */ e) => { for (const s of [-e, e]) L.push([Math.min(a, b), Math.max(a, b), c + s]); };
  if (view.indoor) {
    const n = view.sc.theme.sprint ?? 6, lw = 1.13;
    for (let i = 0; i <= n; i++) L.push([-sh - 12, sh + 8, (i - n / 2) * lw]);
    for (const dir of [-1, 1]) { two(-sh - 2, sh + 2, dir * (Rk - 5.2), 0.61); two(-sh + 2, sh - 2, dir * ARENA_JUMP, 0.61); }
  } else {
    if (!inField(view.sc.course)) for (const dir of [-1, 1]) { two(-dir * 34, dir * 12, dir * (Rk - JUMP.in), 0.61); two(dir * 20, -dir * 24, dir * (Rk - VAULT), 0.61); }
    two(-sh - 23, -sh + 3, 0, 2);
  }
  return (C.lines = L);
}
/** how far across the long jump is under a roof, m */ const ARENA_JUMP = 8;
/** A hall's floor from above. @param {Ground} G */
function arenaFlat(G) {
  const { view, I, fogP, line, surf } = G, { sh, Rk } = I, th = view.sc.theme, n = th.sprint ?? 6, lw = 1.13, hw = n / 2 * lw, own = th.sprintCol ?? surf, run = th.sprintCol ?? surf;
  fogP(rectW(I, [-sh - 12, sh + 8, -hw, hw]), own);
  for (const al of [-sh - 8, sh + 2]) line([al, -hw, al, hw], '#f4f4ee', 0.1);
  for (const [a, col] of /** @type {[number, string][]} */ ([[-sh - 6.5, '#e8c93a'], [-sh - 5, '#e8c93a']])) for (let i = 0; i < n; i++) line([a, (i - n / 2) * lw + 0.3, a, (i - n / 2) * lw + 0.8], col, 0.08);
  const { x, k, w, h } = /** @type {NonNullable<Ground['flat']>} */ (G.flat);
  x.fillStyle = '#f4f4ee'; x.font = `800 ${0.95 * k}px Archivo, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const al of [-sh - 9.4, sh + 4]) for (let i = 0; i < n; i++) { x.save(); x.translate(w / 2 + al * k, h / 2 + (i - n / 2 + 0.5) * lw * k); x.rotate(Math.PI / 2); x.fillText(String(i + 1), 0, 0); x.restore(); }
  for (const dir of [-1, 1]) {
    const cp = dir * (Rk - 5.2), cl = dir * ARENA_JUMP, p0 = dir > 0 ? -sh - 6 : sh - 2;
    fogP(rectW(I, [-sh - 2, sh + 2, cp - 0.61, cp + 0.61]), run); fogP(rectW(I, [-sh + 2, sh - 2, cl - 0.61, cl + 0.61]), run);
    sandPit(G, dir > 0 ? p0 + 8 : p0, dir > 0 ? p0 : p0 + 8, cl);
    fogP(rectW(I, [dir > 0 ? -sh + 4 : sh - 4.2, dir > 0 ? -sh + 4.2 : sh - 4, cl - 0.61, cl + 0.61]), '#f6f6f0');
  }
  fogP(discW(I, [-sh - 12.5, 0, 1.3], { n: 24 }), '#8f8d88');
}
/** What stands on it: the vaults' pads and the high jump's. @param {Ground} G */
function arenaBeds(G) {
  const { I } = G;
  for (const dir of [-1, 1]) landingBed(G, dir * (I.sh + 3.4), dir, dir * (I.Rk - 5.2), [4.4, 2.4, 0.8, 4.4, 5.2]);
  landingBed(G, I.sh + 10, 1, 0, [2.6, 2.4, 0.7, 2, 2.4]);
}
/** What is laid flat on it. @param {Ground} G */
function fieldFlat(G) {
  const { view, ctx, I, fog, surf, fogP, line } = G, sh = I.sh, Rk = I.Rk, white = (/** @type {number} */ d) => fog('#ffffff', d);
  const plan = planOf(view);
  if (plan) ownField(G, plan); else for (const q of apronsOf(I)) view.poly(ctx, q, fog(surf, 40));
  for (const dir of plan ? [] : [-1, 1]) {
    const c = dir * (Rk - JUMP.in), a0 = -dir * 34, a1 = dir * 12, ap = dir * JUMP.end; // long and triple jump, well clear of the curb
    fogP(rectW(I, [Math.min(a0, a1), Math.max(a0, a1), c - 0.61, c + 0.61], 0.01), surf);
    if (G.flat) { sandPit(G, a1, ap, c); for (const bd of [2, 11]) fogP(rectW(I, [a1 - dir * bd - 0.1, a1 - dir * bd + 0.1, c - 0.61, c + 0.61]), '#f6f6f0'); } else {
    for (const e of [-0.61, 0.61]) line([a0, c + e, a1, c + e], white(60), 0.05);
    fogP(rectW(I, [Math.min(a1, ap), Math.max(a1, ap), c - 1.6, c + 1.6], 0.012), '#d9d6cd'); // (the pit's edging)
    fogP(rectW(I, [Math.min(a1, ap) + 0.12, Math.max(a1, ap) - 0.12, c - 1.48, c + 1.48], 0.014), SAND);
    for (let i = 1; i < 6; i++) line([a1 + dir * (0.5 + i * 1.35), c - 1.3, a1 + dir * (0.2 + i * 1.35), c + 1.3], shade(SAND, -0.12), 0.1, 0.012); // (raked)
    for (const bd of [2, 11]) fogP(rectW(I, [a1 - dir * bd - 0.1, a1 - dir * bd + 0.1, c - 0.61, c + 0.61], 0.016), '#f6f6f0');
    }
    const v = dir * (Rk - VAULT), v0 = dir * 20, v1 = -dir * 24; // the pole vault, run the other way
    fogP(rectW(I, [Math.min(v0, v1), Math.max(v0, v1), v - 0.61, v + 0.61], 0.01), surf);
    if (!G.flat) for (const e of [-0.61, 0.61]) line([v0, v + e, v1, v + e], white(60), 0.05);
  }
  // the javelin: two lines on the surface and the arc it is thrown from
  const j1 = -sh - 23, j0 = -sh + 3;
  fogP(rectW(I, [-sh - APRON - 0.1, j0, -2, 2], 0.01), surf);
  if (!G.flat) for (const e of [-2, 2]) line([j1, e, j0, e], white(50), 0.06);
  lineW(view, ctx, discW(I, [j0 - 7.75, 0, 8], { a0: -0.2527, a1: 0.2527, n: 10, z: 0.014 }).slice(1), white(40), 0.09);
  if (!plan || plan.F.pitch === 'plain') for (const e of [-1, 1]) line([j0, e * 2, j0 + 56, e * 16], rgba('#ffffff', 0.5), 0.05);
  // the cage's circle and the shot put's, each with its sector; the shot's is laid with cinders
  const d2 = -sh - THROW.al, sp = Math.tan(0.3047);
  if (!plan) fogP([W3(I, d2 + 3, THROW.ac - 3 * sp, 0.009), W3(I, d2 + 21, THROW.ac - 21 * sp, 0.009), W3(I, d2 + 21, THROW.ac + 21 * sp, 0.009), W3(I, d2 + 3, THROW.ac + 3 * sp, 0.009)], '#b9a385');
  for (const [ac, r, reach] of [[-THROW.ac, 1.25, 58], [THROW.ac, 1.07, 21]]) {
    fogP(discW(I, [d2, ac, r + 0.35]), '#a5a39c');
    lineW(view, ctx, discW(I, [d2, ac, r], { n: 16, z: 0.016 }), white(50), 0.06);
    if (!plan || plan.F.pitch === 'plain') for (const e of [-1, 1]) line([d2 + r, ac + e * r * sp, d2 + reach, ac + e * reach * sp], rgba('#ffffff', 0.55), 0.05);
  }
}
/**
 * The arena floor: the sprint straightaway down the middle, pole vault and long jump runways, a
 * high jump fan in the first bend and the shot put in the second, then pools of light under the
 * roof's lamps.
 * @param {Ground} G
 */
function arenaFloor(G) {
  const { view, ctx, I, fog, surf, fogP, line } = G, sh = I.sh, Rk = I.Rk;
  fogP(rectW(I, [-sh - 12, sh + 8, -3.4, 3.4], 0.008), surf);
  for (let k = 0; k <= 6; k++) line([-sh - 12, -3.4 + k * (6.8 / 6), sh + 8, -3.4 + k * (6.8 / 6)], fog('#ffffff', 30),
      0.04);
  for (const al of [-sh - 8, sh + 2]) line([al, -3.4, al, 3.4], fog('#ffffff', 30), 0.06, 0.012);
  // pole vault nearest the straights (mats in the bends), long and triple jump inside them
  for (const dir of [-1, 1]) {
    const cp = dir * (Rk - 5.2), cl = dir * 8; // (a mat over a meter from the curb)
    fogP(rectW(I, [-sh - 2, sh + 2, cp - 0.6, cp + 0.6], 0.008), surf);
    const m0 = dir > 0 ? sh + 2 : -sh - 7;
    fogP(rectW(I, [m0, m0 + 5, cp - 2.5, cp + 2.5], 0.55), MAT_BLUE);
    fogP(rectW(I, [m0, m0 + 5, cp - 2.5, cp - 2.2], 0.56), MAT_RED);
    fogP(rectW(I, [-sh + 2, sh - 2, cl - 0.6, cl + 0.6], 0.008), surf);
    const p0 = dir > 0 ? -sh - 6 : sh - 2;
    fogP(rectW(I, [p0 - 0.15, p0 + 8.15, cl - 1.5, cl + 1.5], 0.01), shade(SAND, -0.2));
    fogP(rectW(I, [p0, p0 + 8, cl - 1.35, cl + 1.35], 0.012), SAND);
  }
  fogP(discW(I, [sh + 10, 0, 4.5], { n: 16, z: 0.006 }), surf);
  fogP(rectW(I, [sh + 9, sh + 12, -2.5, 2.5], 0.5), MAT_RED);
  fogP(discW(I, [-sh - 8, 0, 1.6]), '#8f8d88');
  lineW(view, ctx, discW(I, [-sh - 8, 0, 1.07], { n: 16, z: 0.016 }), fog('#ffffff', 30), 0.05);
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false; // (nearest-pixel scaling is much cheaper, and smooth enough here)
  for (let al = -sh - Rk * 0.55; al < sh + Rk * 0.55; al += 9) {
    for (let ac = -Rk + 4; ac < Rk - 3.5; ac += 7) lightPool(G, al, ac);
  }
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = prevSmooth;
}
/**
 * A pool of light on the arena floor. A pool drawn as an ellipse through four points only works
 * while it is small against its distance: one right by the camera came out as a pale wash over
 * the whole picture for a frame. Near ones fade out instead (they are beside the camera).
 * @param {Ground} G @param {number} al @param {number} ac
 */
function lightPool({ view, ctx, I, z }, al, ac) {
  const p = view.proj(...W2(I, al, ac), z);
  if (!p || p.k < 0.4) return;
  const q = [[3, 0], [-3, 0], [0, 3], [0, -3]].map(([da, dc]) => view.proj(...W2(I, al + da, ac + dc), z));
  if (q.some((v) => !v)) return;
  const qs = /** @type {Proj[]} */ (q), fade = clamp((Math.min(...qs.map((v) => v.d)) - 6) / 8, 0, 1);
  if (!fade) return;
  const xs = qs.map((v) => v.x), ys = qs.map((v) => v.y);
  const rx = (Math.max(...xs) - Math.min(...xs)) / 2, ry = (Math.max(...ys) - Math.min(...ys)) / 2;
  if (rx < 3 || p.x + rx < 0 || p.x - rx > view.sc.W) return;
  ctx.globalAlpha = fade;
  ctx.drawImage(poolSprite(), p.x - rx, p.y - ry, 2 * rx, 2 * ry);
}
/**
 * The steeplechase water jump when the race doesn't use it: the path of track surface off the oval and back between its lines, and the pit.
 * @param {Ground} G @param {import('./sceneryShared.js').WaterPlan} S
 */
function infieldWater(G, S) { waterPath(G, S); waterPitOf(G, S); }
/** along the lap and across from the curb, where the path off the oval goes @param {Ground} G */
function waterPlace({ view, I }) {
  const off = view.sc.track.offset, L = view.lap, hw = view.hw(0);
  const Q = (/** @type {number} */ p) => view.at((((p - off) % L) + L) % L);
  /**
   * @param {import('./sceneryShared.js').PathPt} a @param {number} d @param {number} l @param {number} [h]
   * @returns {P3}
   */
  const Lp = (a, d, l, h = 0.02) => [...view.side(a, -hw + d + l), I.z + h];
  return { Q, Lp };
}
/** @param {Ground} G @param {import('./sceneryShared.js').WaterPlan} S */
function waterPath(G, S) {
  const { view, surf, fogP, ctx, fog } = G, { Q, Lp } = waterPlace(G);
  /** @type {P3[][]} */ const edges = [[], []];
  for (let p = S.a; p < S.b; p += 2) {
    const p2 = Math.min(S.b, p + 2), qa = Q(p), qb = Q(p2), da = detourDepth(S, p), db = detourDepth(S, p2);
    if (!da && !db) continue;
    fogP([Lp(qa, da, -0.1), Lp(qb, db, -0.1), Lp(qb, db, 3.76), Lp(qa, da, 3.76)], surf);
    edges[0].push(Lp(qa, da, 0, 0.022)); edges[1].push(Lp(qa, da, 3.66, 0.022));
  }
  const c = view.proj(...Lp(Q(S.pW), -5, 1.8)), d = c?.d ?? 60;
  for (const e of edges) lineW(view, ctx, e, fog('#f1eee8', d), 0.05);
}
/** @param {Ground} G @param {import('./sceneryShared.js').WaterPlan} S */
function waterPitOf(G, S) {
  const { view, fogP } = G, { Q, Lp } = waterPlace(G), dd = detourDepth(S, S.pW);
  waterPit((l, u, h) => Lp(Q(S.pW + u), dd, l, h), (q, col) => fogP(q, col), view.sc.theme.sky[0], 0, 1);
}

/** the surface as it is today @param {any} sc @param {number} k as wetColor's */
function surfaceNow(sc, k) { const w = trackWet(sc), c = sc.course.surface ?? SURFACE; return w ? wetColor(c, w, wetSky(sc), k) : c; }
// ------------------------------------------------------------------ the lanes
/**
 * The track along one segment: lane one's wear, the painted marks, the lane numbers, then the
 * lane lines and the curb. (The surface itself is drawn by the caller.)
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {StripEnd} a @param {StripEnd} b
 * @param {number} d @param {Edge} edge @param {Fog} fog
 */
// eslint-disable-next-line max-params -- the call shape chase.js uses
export function chaseLanes(view, ctx, a, b, d, edge, fog) {
  const sc = view.sc, nl = ovalOfView(view).lanes, lwA = (2 * a.hw) / nl, lwB = (2 * b.hw) / nl;
  /** @param {number} l0 @param {number} l1 @param {string} col */
  const strip = (l0, l1, col) => view.poly(ctx, [edge(a, -a.hw + l0 * lwA, 0.025), edge(b, -b.hw + l0 * lwB, 0.025),
    edge(b, -b.hw + l1 * lwB, 0.025), edge(a, -a.hw + l1 * lwA, 0.025)], col);
  if (sc.theme.lanes2) for (let k = 1; k < nl; k += 2) strip(k, k + 1, fog(sc.theme.lanes2, d));
  if (d < 160 && !view.laid) strip(0.12, 0.88, fog(shade(surfaceNow(sc, d / 70), -0.08), d));
  const L = view.lap, pa = view.lapPos(a.s), len = b.s - a.s;
  const ahead = (/** @type {number} */ p) => (p - pa < 0 ? p - pa + L : p - pa); // meters from a to lap position p
  if (d < 220) laneMarks(view, ctx, { a, b, d, edge, fog, lw: [lwA, lwB], ahead });
  for (const pN of view.indoor ? [2.5] : [2.5, 202.5]) { // lane numbers just past the finish, read by a runner
    const u = ahead(pN);
    if (u < len && d <= 90) laneNumbers(view, ctx, edge, [a, a.s + u, lwA]);
  }
  if (view.laid) return;
  // lane lines, stroked together; lane 1's inside line is the curb: white, raised, with a shadow inside it
  const kOf = (/** @type {number} */ k) => view.proj(...edge(a, -a.hw + k * lwA, 0.03))?.k ?? 1e6, k0 = kOf(1), k1 = kOf(nl);
  // (the head turned, or on a bend, those near the lens are seen across: as strips on the ground, for a stroke as thick as they are near came out as slabs)
  const flat = d < 25 && (!!(/** @type {{ turned?: number }} */ (view).turned) || !!sc.eyes || Math.max(k0, k1) > 1.5 * Math.min(k0, k1));
  ctx.beginPath();
  let kk = 0;
  for (let k = 1; k <= nl; k++) {
    if (flat) {
      const at = (/** @type {StripEnd} */ q, /** @type {number} */ lw, /** @type {number} */ w) => edge(q, -q.hw + k * lw + w, 0.03);
      view.poly(ctx, [at(a, lwA, -0.025), at(b, lwB, -0.025), at(b, lwB, 0.025), at(a, lwA, 0.025)], fog('#f6f4ee', d));
      continue;
    }
    const p1 = view.proj(...edge(a, -a.hw + k * lwA, 0.03)), p2 = view.proj(...edge(b, -b.hw + k * lwB, 0.03));
    if (!p1 || !p2) continue;
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); kk = Math.max(kk, p1.k);
  }
  if (kk && !(sc.staged && kk < 25)) { // (straight across the infield they'd be all there was to see of the far one)
    // (as fine as a pixel, and fainter where the lanes close up: whole, they ran together into white on the far bend)
    const q0 = view.proj(...edge(a, -a.hw + lwA, 0.03)), q1 = view.proj(...edge(a, -a.hw + 2 * lwA, 0.03)), e1 = view.proj(...edge(b, -b.hw + lwB, 0.03));
    const l = q0 && e1 ? Math.hypot(e1.x - q0.x, e1.y - q0.y) : 0, gap = q0 && q1 && e1 && l > 0.01 ? Math.abs((q1.x - q0.x) * (e1.y - q0.y) - (q1.y - q0.y) * (e1.x - q0.x)) / l : 99, px = gap * (sc.dpr || 1);
    ctx.globalAlpha = clamp((px - 1) / 6, 0.22, 1); ctx.strokeStyle = fog('#f6f4ee', d); ctx.lineWidth = Math.max(0.7, 0.05 * kk); ctx.stroke(); ctx.globalAlpha = 1;
  }
  const off = -a.hw, offB = -b.hw;
  view.poly(ctx, [edge(a, off - 0.16, 0.02), edge(b, offB - 0.16, 0.02), edge(b, offB - 0.02, 0.02),
    edge(a, off - 0.02, 0.02)], fog('#3d4a3a', d));
  view.poly(ctx, [edge(a, off - 0.05, 0.06), edge(b, offB - 0.05, 0.06), edge(b, offB + 0.02, 0.04),
    edge(a, off + 0.02, 0.04)], fog('#f7f7f3', d));
}
/**
 * The painted marks whose lap position falls in this strip.
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx
 * @param {{ a: StripEnd, b: StripEnd, d: number, edge: Edge, fog: Fog, lw: [number, number],
 *   ahead: (p: number) => number }} strip
 */
function laneMarks(view, ctx, { a, b, d, edge, fog, lw: [lwA, lwB], ahead }) {
  const len = b.s - a.s;
  for (const m of (cacheOf(view).marks ??= trackMarks(view.sc.course))) {
    const u = ahead(m.p);
    if (u >= len) continue;
    const t = u / len, lw = lwA + (lwB - lwA) * t, line = m.kind === 'line';
    const q = { a: view.at(a.s + u), z: a.z + (b.z - a.z) * t, s: a.s + u, hw: a.hw + (b.hw - a.hw) * t };
    const q2 = { a: view.at(a.s + u + (line ? 0.05 : 0.3)), z: q.z, s: q.s + 0.05, hw: q.hw };
    const l0 = line ? m.k - 1 : m.k - 0.8, l1 = line ? m.k : m.k - 0.55;
    const pts = [edge(q, -q.hw + l0 * lw, 0.03), edge(q2, -q.hw + l0 * lw, 0.03), edge(q2, -q.hw + l1 * lw, 0.03),
      edge(q, -q.hw + l1 * lw, 0.03)];
    view.poly(ctx, pts, fog(m.col, d));
  }
}
/**
 * The lane numbers at race position s, painted from a sheet of them.
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {Edge} edge
 * @param {[StripEnd, number, number]} at the strip's near end, s, a lane's width
 */
function laneNumbers(view, ctx, edge, [a, s, lw]) {
  const nl = ovalOfView(view).lanes, C = cacheOf(view), sheet = (C.nums ??= numberSheet(nl));
  const q = { a: view.at(s), z: a.z, s, hw: a.hw }, q2 = { a: view.at(s + 1.1), z: a.z, s: s + 1.1, hw: a.hw };
  for (let k = 1; k <= nl; k++) {
    const P0 = view.proj(...edge(q, -q.hw + (k - 0.82) * lw, 0.03));
    const P1 = view.proj(...edge(q, -q.hw + (k - 0.18) * lw, 0.03));
    const P2 = view.proj(...edge(q2, -q.hw + (k - 0.82) * lw, 0.03));
    if (!P0 || !P1 || !P2) continue;
    ctx.save(); ctx.globalAlpha = 0.9;
    ctx.transform((P1.x - P0.x) / 64, (P1.y - P0.y) / 64, (P2.x - P0.x) / 64, (P2.y - P0.y) / 64, P0.x, P0.y);
    ctx.drawImage(sheet, (k - 1) * 64, 0, 64, 64, 0, 64, 64, -64);
    ctx.restore();
  }
}
/** @param {number} n */
function numberSheet(n) {
  const [c, x] = canvas(64 * n, 64);
  x.fillStyle = '#ffffff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '700 60px "Barlow Condensed", sans-serif';
  for (let k = 1; k <= n; k++) x.fillText(String(k), (k - 0.5) * 64, 34);
  return c;
}

/**
 * The rubber's grain close to the camera, fixed to the track (only in the realistic style).
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {number} cs
 */
export function chaseTrackGrain(view, ctx, cs) {
  const sc = view.sc;
  if (sc.gfx !== 'real') return;
  const surf = surfaceNow(sc, 0.8), paths = [new Path2D(), new Path2D()];
  for (let m = Math.ceil(cs + 1); m < cs + 18; m++) {
    const z = view.z(m), hw = view.hw(m), n = Math.round(view.lapPos(m));
    for (let j = 0; j < 10; j++) {
      const off = (hash(n * 26 + j, 81) * 2 - 1) * hw, along = hash(n * 26 + j, 82);
      const [x, y] = view.side(view.at(m + along), off), p = view.proj(x, y, z + view.bank(m, off) + 0.03);
      if (!p || p.k < 12) continue;
      const r = (0.012 + hash(n * 26 + j, 83) * 0.02) * p.k;
      paths[j & 1].rect(p.x - r, p.y - r * 0.3, r * 2, Math.max(1, r * 0.6));
    }
  }
  ctx.fillStyle = mix(surf, '#fff2e0', 0.35); ctx.fill(paths[0]);
  ctx.fillStyle = shade(surf, -0.35); ctx.fill(paths[1]);
}

// ------------------------------------------------------------------ standing in the infield
/** what the athletes keep warm in */ const SWEATS = ['#23262e', '#22304f', '#8b8f98', '#c8102e', '#2b2d33', '#3f68ac', '#5a1f28', '#dedbd2', '#2e5f48', '#17191f', '#d08a24', '#3b3f48', '#6a1f3a', '#26334f'];
/** who is on the infield @typedef {{ x: number, y: number, z: number, who: import('./sceneryShared.js').Fan }} Person */
/** each view's jump mats, their corners and how high they are @type {WeakMap<object, Map<string, { z: number, Q: [number, number][] }>>} */ const PADS = new WeakMap();
/**
 * How far down someone standing in the infield is seen, where a mat between is before them. @param {ChaseCam} view @param {number} x @param {number} y
 * @returns {number} the row of the screen their legs are hidden from
 */
export function padBefore(view, x, y) {
  const { x: X, y: Y } = /** @type {{ x: number, y: number }} */ (view.cam), dx = x - X, dy = y - Y; let low = Infinity;
  for (const { z, Q } of PADS.get(view)?.values() ?? []) { // (the line of sight, where it leaves the mat)
    let far = -1;
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = Q[i], [bx, by] = Q[(i + 1) & 3], ex = bx - ax, ey = by - ay, det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-9) continue;
      const t = ((ax - X) * ey - (ay - Y) * ex) / det, u = ((ax - X) * dy - (ay - Y) * dx) / det;
      if (u >= 0 && u <= 1 && t > far && t > 0 && t < 1) far = t;
    }
    const p = far > 0 ? view.proj(X + dx * far, Y + dy * far, z) : null;
    if (p && p.y < low) low = p.y;
  }
  return low;
}
/** @type {WeakMap<object, { sc: unknown, wet: unknown, cold: unknown, L: Person[] }>} */ const PEOPLE = new WeakMap();
/**
 * Those on a hall's floor, warming up and waiting, clear of the curb, the runways, the pads and the sprint lanes. @param {Infield} I @param {number} n @param {number} seed @param {(al: number, ac: number, official: boolean) => void} put
 */
function floorPeople(I, n, seed, put) {
  const { sh, Rk } = I, had = /** @type {[number, number][]} */ ([]);
  for (let i = 0; i < n * 12 && had.length < n; i++) {
    const al = (hash(seed, i, 1) * 2 - 1) * (sh + Rk - 3), ac = (hash(seed, i, 2) * 2 - 1) * (Rk - 2.8), b = Math.abs(ac), over = Math.max(0, Math.abs(al) - sh);
    if (Math.hypot(over, ac) > Rk - 3.2 || b < 5.2 && Math.abs(al) < sh + 13 || Math.abs(b - ARENA_JUMP) < 1.9 && Math.abs(al) < sh + 7 || Math.abs(b - (Rk - 5.2)) < (over ? 3.2 : 1.1) && Math.abs(al) < sh + 9) continue;
    if (had.some(([x, y]) => Math.hypot(x - al, y - ac) < 0.8)) continue;
    had.push([al, ac]); put(al, ac, had.length % 9 === 0);
  }
}
/**
 * The officials at the field events and the athletes waiting their turn, all well inside the curb. @param {ChaseCam} view @returns {Person[]}
 */
export function infieldPeople(view) {
  const sc = /** @type {any} */ (view.sc), had = PEOPLE.get(view);
  if (had && had.sc === sc.race && had.wet === sc.wet && had.cold === sc.cold) return had.L;
  const I = infieldOf(view), seed = hashStr(sc.course.id), L = /** @type {Person[]} */ ([]);
  /** @param {number} al @param {number} ac @param {boolean} official */
  const put = (al, ac, official) => {
    const how = hash(seed % 997 + L.length % 28 * 7, 12); // (which way they stand: to the lens, half turned, or with their back to it)
    const m = seed % 9973 + L.length * 131, r = (/** @type {number} */ k) => hash(m, k), [x, y] = W2(I, al + r(1) - 0.5, ac + (r(2) - 0.5) * 0.8);
    const kit = SWEATS[L.length % SWEATS.length];
    L.push({ x, y, z: I.z, who: { ...sc.fan(seed % 9973 + L.length % 28 * 131), sign: undefined, flag: null, cheer: 0, close: true, turn: how < 0.3 ? 'back' : how < 0.52 ? 'left' : how < 0.74 ? 'right' : undefined, coat: official ? '#e9e6dc' : kit, pants: official ? '#b9a988' : '#23262c', hat: official && L.length % 28 < 20 ? '#f4f1e8' : null } });
  };
  if (view.indoor) floorPeople(I, sc.theme.floor ?? 22, seed, put);
  const { walk } = venueLook(sc.course), g = view.geom;
  if (walk && g) { // on the floor outside the track, along the straights: warming up, in twos and threes, and watching
    const out = I.Rk + g.lanes * g.laneW;
    for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
      const al = -I.sh + 3 + (I.sh * 2 - 6) * ((Math.floor(i / 2) + 0.5) / 13) + (i % 2 ? 0.5 : -0.5) + (hash(seed, i, side + 5) - 0.5) * 1.6;
      put(al, side * (out + 1.9 + hash(seed, i, side + 9) * (walk + 0.4)), i % 11 === 0);
    }
  }
  if (view.indoor) { /* (done) */ } else if (planOf(view)) for (const r of planOf(view)?.runs ?? []) {
    const at = (/** @type {number} */ al, /** @type {number} */ ac, /** @type {boolean} */ o) => (r.turn ? put(-ac, al, o) : put(al, ac, o)), inw = Math.sign(-r.c);
    for (const [b] of r.sand) { at(b + Math.sign(b) * 3, r.c + inw * 2.3, true); at(b - Math.sign(b) * 3, r.c + inw * 1.7, true); }
    for (const [b] of r.beds) at(b - Math.sign(b) * 2, r.c + inw * 3.3, true);
    for (let i = 0; i < 9; i++) at(-16 + i * 3.7, r.c + inw * (1.7 + i % 3 * 0.9), false);
  } else for (const dir of [-1, 1]) {
    const c = dir * (I.Rk - JUMP.in), v = dir * (I.Rk - VAULT);
    for (const [al, out] of [[JUMP.end - 6, 2.6], [13, 2.2]]) put(dir * al, c - dir * out, true); // at the sand
    for (let i = 0; i < 5; i++) put(-dir * (35.5 + i * 1.9), c - dir * (2.4 + i % 2 * 1.3), false); // by the end of the runway
    put(-dir * 21, v - dir * 3.4, true);
    for (let i = 0; i < 4; i++) put(dir * (14 + i * 2.8), v - dir * (2.4 + i % 2 * 1.2), false);
  }
  const t = -I.sh - THROW.al;
  if (!view.indoor) {
  put(t + 1, THROW.ac - 4, true); put(t + 14, THROW.ac - 7, true); put(t + 17, THROW.ac - 7.6, true);
  for (let i = 0; i < 4; i++) put(t - 2 - i * 0.3, THROW.ac - 4 + i * 1.5, false);
  }
  PEOPLE.set(view, { sc: sc.race, wet: sc.wet, cold: sc.cold, L });
  return L;
}
/** the belt between a hall's track and the floor beside it, along the straights: 2 m of it and the post at its start, each at its own distance (those on the
 * floor stand behind it, the runners before it) @param {ChaseCam} view @returns {{ x: number, y: number, draw: (ctx: CanvasRenderingContext2D, fog: Fog) => void }[]} */
export function beltsOf(view) {
  const g = view.geom, C = cacheOf(view);
  if (!g || !venueLook(view.sc.course).floor) return [];
  if (C.belts) return C.belts;
  const I = infieldOf(view), off = I.Rk + g.lanes * g.laneW + 0.7, L = /** @type {{ x: number, y: number, draw: (ctx: CanvasRenderingContext2D, fog: Fog) => void }[]} */ ([]);
  for (const side of [-1, 1]) for (let al = -I.sh + 7; al < I.sh - 7; al += 2) {
    const A = W2(I, al, side * off), B = W2(I, al + 2, side * off), end = al + 2 >= I.sh - 7;
    L.push({ x: (A[0] + B[0]) / 2, y: (A[1] + B[1]) / 2, draw: (ctx, fog) => {
      const a = view.proj(A[0], A[1], I.z), b = view.proj(B[0], B[1], I.z);
      if (!a || !b || a.k < 3) return;
      const post = (/** @type {Proj} */ p) => { const w = Math.max(1, 0.06 * p.k); ctx.fillStyle = fog('#1c1e21', p.d); ctx.fillRect(p.x - w / 2, p.y - 0.98 * p.k, w, 0.98 * p.k); ctx.fillRect(p.x - 0.17 * p.k, p.y - 0.05 * p.k, 0.34 * p.k, 0.05 * p.k); };
      ctx.fillStyle = fog('#c01f2e', a.d); ctx.beginPath(); ctx.moveTo(a.x, a.y - 0.95 * a.k); ctx.lineTo(b.x, b.y - 0.95 * b.k); ctx.lineTo(b.x, b.y - 0.88 * b.k); ctx.lineTo(a.x, a.y - 0.88 * a.k); ctx.fill();
      post(a); if (end) post(b);
    } });
  }
  return (C.belts = L);
}
/** @typedef {{ s: number, k: 'cage' | 'wbar', noClip: true }} InfieldItem */
/**
 * Things standing in the infield, sorted with the runners: the discus cage, and the water jump's
 * barrier when the race doesn't use it.
 * @param {ChaseCam} view @param {number} cs @param {number} sMax @returns {InfieldItem[]}
 */
export function chaseInfieldItems(view, cs, sMax) {
  if (view.indoor) return [];
  const g = ovalOfView(view), pc = view.lapPos(cs), L = view.lap;
  /** @type {InfieldItem[]} */
  const out = [];
  /** @param {number} p @param {InfieldItem['k']} k */
  const add = (p, k) => {
    const ds = (((p - pc) % L) + L) % L;
    for (const s of [cs + ds, cs + ds - L]) if (s > cs + 2 && s < sMax) out.push({ s, k, noClip: true });
  };
  add(g.bend + g.str + g.bend * 0.5, 'cage');
  const S = view.sc.race.steeple ? null : waterJump(view.sc.course);
  if (S && !S.out) add(S.pW, 'wbar');
  return out;
}
/**
 * The discus cage (a net on poles, open toward the middle) or the water jump's barrier.
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {Fog} fog @param {{ k: 'cage' | 'wbar' }} it
 */
export function drawInfieldItem(view, ctx, fog, it) {
  const I = infieldOf(view);
  switch (it.k) {
    case 'wbar': return waterBarrier(view, ctx, fog, I);
    case 'cage': return discusCage(view, ctx, fog, I);
  }
}
/** @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {Fog} fog @param {Infield} I */
function waterBarrier(view, ctx, fog, I) {
  const S = waterJump(view.sc.course);
  if (!S) return;
  const dd = detourDepth(S, S.pW), L = view.lap, s = (((S.pW - view.sc.track.offset) % L) + L) % L, a = view.at(s), hw = view.hw(0);
  pitBarrier(view, ctx, (l, u, z) => [...view.side(u ? view.at(s + u) : a, -hw + dd + l), I.z + z], 0.914, fog);
}
/** @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {Fog} fog @param {Infield} I */
function discusCage(view, ctx, fog, I) {
  const al = -I.sh - THROW.al, ac = -THROW.ac, R = 3.5, H = 5.5;
  const c = view.proj(...W2(I, al, ac), I.z);
  if (!c) return;
  const pts = Array.from({ length: 11 }, (_, i) => {
    const t = Math.PI * 0.2 + (i / 10) * Math.PI * 1.6;
    return W2(I, al + Math.cos(t) * R, ac + Math.sin(t) * R);
  });
  ctx.globalAlpha = 0.24;
  for (let i = 0; i < 10; i++) {
    view.poly(ctx, [[...pts[i], I.z], [...pts[i + 1], I.z], [...pts[i + 1], I.z + H], [...pts[i], I.z + H]],
        fog('#262c32', c.d));
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = fog('#3a4046', c.d);
  for (const q of pts) {
    const b = view.proj(...q, I.z), t = view.proj(...q, I.z + H);
    if (!b || !t) continue;
    ctx.lineWidth = Math.max(1, 0.08 * b.k); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
  }
  ctx.lineWidth = 1; ctx.beginPath();
  pts.forEach((q, i) => {
    const t = view.proj(...q, I.z + H);
    if (!t) return;
    if (i) ctx.lineTo(t.x, t.y); else ctx.moveTo(t.x, t.y);
  });
  ctx.stroke();
}

/**
 * Indoors, banners hung from the roof along the walls of the hall (camera behind).
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {number} z0
 */
export function hallBanners(view, ctx, z0) {
  const hl = view.hall;
  if (!hl) return;
  const cols = view.sc.theme.hall?.banners ?? ['#7a1f2b', '#1f3a68', '#2a2d33', '#8a6d1f', '#1f5a3a'];
  const [u0, u1] = hl.long ? [hl.x0, hl.x1] : [hl.y0, hl.y1];
  const top = hl.h - 3.2, bot = hl.h - 9.5, bw = 2.4;
  for (const side of [0, 1]) {
    const wall = hl.long ? [hl.y0, hl.y1][side] : [hl.x0, hl.x1][side], w0 = wall + (side ? -0.4 : 0.4);
    for (let u = u0 + 10, i = 0; u < u1 - 8; u += 13, i++) {
      /** @param {number} du @param {number} zz @returns {P3} */
      const P = (du, zz) => (hl.long ? [u + du, w0, z0 + zz] : [w0, u + du, z0 + zz]);
      const a = view.proj(...P(-bw / 2, top)), c = view.proj(...P(-bw / 2, bot));
      if (!a || !c || a.k < 0.6) continue;
      const col = cols[(i + side * 2) % cols.length];
      view.poly(ctx, [P(-bw / 2, top), P(bw / 2, top), P(bw / 2, bot + 0.6), P(0, bot), P(-bw / 2, bot + 0.6)], col);
      view.poly(ctx, [P(-bw / 2, top - 0.5), P(bw / 2, top - 0.5), P(bw / 2, top - 0.75), P(-bw / 2, top - 0.75)],
          '#e8e2cf');
      const lo = top - 3.6, hi = top - 2.2;
      view.poly(ctx, [P(-bw * 0.3, hi), P(bw * 0.3, hi), P(bw * 0.3, lo), P(-bw * 0.3, lo)], 'rgba(255,255,255,0.75)');
    }
  }
}
