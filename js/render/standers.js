// What stands by a cross country course in the 3D behind view, by where it stands: the fans, the crowds, the distance boards, the
// mills, the bales, the barriers at the end. (By the meter of the course ahead, as it was, those on the hill across a loop weren't
// there until the way to them was under 650 m, and then they all were at once.) Worked out once for a race's course.
//
// A lap run again has other people at the same place: there is whoever the lens passes next, so nobody changes but behind it.

import { ownFans } from './ownFans.js';
import { clamp } from '../util.js';
import { barrier, standing, tentPeople } from './chaseProps.js';
import { job, restWorkers, wait } from './buildPool.js';
import { drive } from './ground.js';
import { blocksTo } from './farFans.js';
import { lampsOf } from './light.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/** L: them; X: where each stands and how far around it reaches (x, y, z, r); A: from which meter of the lens's to which each is there; B: how big (of the
 * picture's pixels a meter) a fan is one of far's up to (farFans.js: those are drawn with the ground, once far is there: baking, their pictures being made of args); of: what they were worked out for
 * @typedef {{ of: unknown[], L: Item[], X: Float64Array, A: Float64Array, B: Float64Array, far: import('./farFans.js').Baked | null, args: any[], baking: import('./buildPool.js').Job | null }} Standers */

/** @param {import('../sim/track.js').Track} tr @param {string} type */
const featuresOf = (tr, type) => tr.features.filter((x) => x.type === type);
/** how far past where it stands the lens has gone by it, m */ const BY = 3;
/** a barrier farther than this is only its faces (chaseProps.js farBarrier), m */ const PLAIN = 60;
/** a far fan is made ready to be drawn near from this share of the size they will be */ const SOON = 0.5;
/** a box to ask the ground about */ const B = new Float32Array(8);

/** a farther one isn't a pixel of the picture: chaseProps.js fan() draws them no smaller @param {View} v @param {number} unit */
const farthest = (v, unit) => v.sc.opts.reach ?? Math.max(650, (v.F * unit) / 1.2);

/** the course goes over the same ground again where it comes this near itself (m, between middles) */ const SAME = 7;
/**
 * For each meter of the race, the last one before it that was on the same ground and the next one that will be (-1: none), by where
 * the course goes: a course of three laps is laid as one long way at some places. @param {View} v @returns {Generator<void, { was: Int32Array, next: Int32Array }>}
 */
export function* sameGround(v) {
  const had = SAMES.get(v);
  if (had?.X === v.X && had.D === v.sc.track.D) return had.r;
  const n = v.sc.track.D + 41, was = new Int32Array(n).fill(-1), next = new Int32Array(n).fill(-1), P = new Float64Array(n * 2);
  /** @type {Map<number, number[]>} */ const G = new Map();
  const cell = (/** @type {number} */ x, /** @type {number} */ y) => Math.floor(x / SAME) * 100003 + Math.floor(y / SAME);
  for (let m = 0; m < n; m++) { const p = v.at(m); P[m * 2] = p.x; P[m * 2 + 1] = p.y; }
  yield;
  for (let m = 0; m < n; m++) {
    if (m % 500 === 499) yield;
    const x = P[m * 2], y = P[m * 2 + 1];
    let b = -1; // (of those before it, the last visit's nearest)
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of G.get(cell(x + i * SAME, y + j * SAME)) ?? []) {
      if (m - q < 150 || (P[q * 2] - x) ** 2 + (P[q * 2 + 1] - y) ** 2 > SAME * SAME) continue;
      if (b < 0 || q > b + 50) b = q;
      else if (q > b - 50 && (P[q * 2] - x) ** 2 + (P[q * 2 + 1] - y) ** 2 < (P[b * 2] - x) ** 2 + (P[b * 2 + 1] - y) ** 2) b = q;
    }
    was[m] = b;
    if (b >= 0 && next[b] < 0) next[b] = m;
    const c = cell(x, y), L = G.get(c);
    if (L) L.push(m); else G.set(c, [m]);
  }
  // (the nearest to each going one way isn't always each other's: a meter between two that are passed again is passed again)
  for (let m = 1; m < n - 1; m++) if (next[m] < 0) for (let d = 1; d < 5 && next[m] < 0; d++) { const q = next[m - d] ?? -1; if (q >= 0 && (next[m + 1] >= 0 || next[m + 2] >= 0 || next[m + 3] >= 0)) next[m] = q; }
  SAMES.set(v, { X: v.X, D: v.sc.track.D, r: { was, next } });
  return { was, next };
}
/** the last found for a view, and the course it was for @type {WeakMap<View, { X: unknown, D: number, r: { was: Int32Array, next: Int32Array } }>} */ const SAMES = new WeakMap();

/** the lens's meters between which who stands at race meter m is there @param {{ was: Int32Array, next: Int32Array }} W @param {number} m @returns {[number, number]} */
const turns = ({ was, next }, m) => [was[m] >= 0 ? was[m] + BY : -Infinity, next[m] >= 0 ? m + BY : Infinity];

/** what they go by: another, and they are worked out again @param {View} v */
const asked = (v) => [v.sc.theme, v.gnd, v.terrain, v.sc.race, v.sc.cold, v.sc.wet, v.sc.sunDir];

/** worked out some meters at a time @param {View} v @returns {Generator<void, Standers>} */
export function* standSteps(v) {
  const tr = v.sc.track, D = tr.D, bridges = v.bridgesOf(), scn = v.scn;
  const of = asked(v), F = /** @type {import('./farFans.js').Far[]} */ ([]), S = /** @type {number[]} */ ([]), L = /** @type {Item[]} */ ([]), X = /** @type {number[]} */ ([]), A = /** @type {number[]} */ ([]);
  /** @param {Item} it @param {number[]} at @param {number} r @param {[number, number]} when */
  const put = (it, at, r, when) => { if (it.k !== 'mill' && it.k !== 'hay' && it.k !== 'lamp') it.on = at; L.push(it); S.push(0); X.push(at[0], at[1], at[2], r); A.push(when[0], when[1]); };
  const same = yield* sameGround(v), mine = ownFans(v);
  yield;
  for (let m = 0; m <= D + 40; m++) {
    if (m % 50 === 49) yield; // (a couple of milliseconds: what the workers send back meanwhile waits on it)
    const one = /** @type {any[]} */ ([]);
    v.alongAt(one, m, bridges);
    if (scn && m >= 1 && m < D + 30) one.push(...scn.crowdAt(m));
    if (mine) for (const f of mine.get(m) ?? []) if (f.once) one.push({ k: 'fan', s: f.s, m: f.m, side: f.side, off: f.off, kept: true });
    if (!one.length) continue;
    const when = turns(same, m);
    for (const it of one) {
      if (it.k === 'fan') {
        const at = standing(v, it.s, it.side * (v.hw(it.s) + it.off)), who = v.sc.fan(it.m);
        put(it, at, 1.6, when); it.kept = true; S[S.length - 1] = blocksTo(who);
        F.push({ x: at[0], y: at[1], z: at[2], from: when[0], to: when[1], who });
        continue;
      }
      const [sd, off] = v.kmPlace(it.s);
      put(it, standing(v, it.s, sd * (v.hw(it.s) + off)), 2.5, when);
    }
  }
  yield;
  for (const k of /** @type {const} */ (['mill', 'hay'])) for (const f of featuresOf(tr, k)) {
    const s = k === 'mill' ? f.at + 9.5 : f.at + 0.3;
    put(/** @type {Item} */ ({ s, clipS: s, k, f }), standing(v, clamp(f.at, 0, D), 0), k === 'mill' ? 16 : v.hw(f.at) + 1, turns(same, clamp(Math.round(f.at), 0, D)));
  }
  if (v.sc.light?.lamps) for (const { s, side } of lampsOf(tr)) { // (a lamp finds its own room beside the way, up to 50 m off it)
    const [from, to] = turns(same, clamp(Math.round(s), 0, D + 40));
    put(/** @type {Item} */ ({ s, k: 'lamp', side }), standing(v, s, 0), 20, [from, Math.min(to, s - 1)]);
  }
  for (const b of v.ropes?.bars ?? []) {
    const it = (/** @type {boolean} */ faces) => /** @type {any} */ ({ s: b.m, k: 'scn', ...(faces ? { faces } : {}), ...(b.late ? { late: true } : {}), draw: (/** @type {any} */ ctx, /** @type {any} */ fog, /** @type {any} */ _i, w = v) => barrier(w, ctx, b, fog) });
    const at = standing(v, b.m, b.side * b.o);
    put({ ...it(false), afar: { ...it(true), on: at } }, at, 2.5, [-Infinity, Infinity]);
  }
  if (scn) for (const t of scn.dayThings()) if (t.kind === 'tent') for (const p of tentPeople(v, t)) F.push({ ...p, from: -Infinity, to: Infinity });
  return { of, far: null, args: [F, v.sc.sunDir ?? 1], baking: null, B: Float64Array.from(S), L, X: Float64Array.from(X), A: Float64Array.from(A) };
}

/** whether those worked out are for what there is now @param {View} v */
export const standsNow = (v) => { const W = v.stand; return !!W && asked(v).every((q, i) => q === W.of[i]); };
/** the small pictures of the far fans begun, on a worker: once the ground is made (the race waits on that, and these kept the workers from it) @param {Standers} W */
export const bakeFar = (W) => (W.baking ??= job('farFans', W.args));
/** the far fans' pictures waited for @param {Standers} W @returns {Generator<unknown, void>} */
export function* farSteps(W) { W.far ??= yield* wait(bakeFar(W)); }

/** those of them the lens can see, onto items @param {View} v @param {Item[]} items @param {number} cs */
export function standItems(v, items, cs) {
  if (!standsNow(v)) { // (not made with the view: all of it now)
    v.stand = drive(standSteps(v));
    drive(farSteps(v.stand));
  }
  const W = /** @type {Standers} */ (v.stand);
  if (!W.far) { // (nothing waited for them: no rehearsal where there's no graphics card, chase.js)
    const j = bakeFar(W);
    if (j.done) { W.far = j.value; restWorkers(); } else if (!j.sent) drive(farSteps(W));
  }
  const { L, X, A, B: small } = W, cx = v.cam.x, cy = v.cam.y;
  const far = farthest(v, v.artUnit()), R2 = far * far, art = (v.F * v.artUnit()) / 3, cards = v.glv?.fans.ok !== false && v.sc.pixel, pp = v.sc.pp;
  if (pp) pp.blocksFar = !!cards;
  const fx = v.cy_, fy = v.sy_, soon = (art / (5.5 * SOON)) ** 2; // (past there a fan is only ever one of the far)
  for (let i = 0, a = 0, o = 0; i < L.length; i++, a += 2, o += 4) {
    const dx = X[o] - cx, dy = X[o + 1] - cy;
    if (dx * fx + dy * fy < -20 || (cards && small[i] && dx * dx + dy * dy > soon) || cs <= A[a] || cs > A[a + 1]) continue;
    if (small[i] && cards) { // (with the ground, but its next picture asked for as it comes near)
      const k = art / Math.max(0.1, v.csz(X[o], X[o + 1], X[o + 2]));
      if (k < small[i] - 0.01) {
        const it = L[i];
        if (k > small[i] * SOON && pp && it.k === 'fan' && inSight(v, X[o], X[o + 1], X[o + 2], 1.6)) pp.fanSoon(v.sc.fan(it.m), (k * 3) / v.artUnit(), v.sc.time, !!v.sc.cold);
        continue;
      }
    }
    if (dx * dx + dy * dy > R2 || !inSight(v, X[o], X[o + 1], X[o + 2], X[o + 3])) continue;
    const it = L[i];
    if (/** @type {any} */ (it).late && !v._laid) continue; // (over the start's ground: up with its ropes)
    if (it.k === 'mill') { if (it.f.at + 14 > cs + 1) it.s = Math.max(cs + 1, it.f.at + 9.5); } // (sorted by its far end while the lens passes it)
    else if (it.k === 'hay' && it.f.at < cs + 0.5 && it.f.at > cs - 3) continue; // (under the lens)
    items.push(it.k === 'scn' && dx * dx + dy * dy > PLAIN * PLAIN ? /** @type {any} */ (it).afar ?? it : it);
  }
}

/** whether the lens could see what stands at (x, y, z), r around: in the picture, and no hill before it @param {View} v @param {number} x @param {number} y
 * @param {number} z @param {number} r */
// eslint-disable-next-line max-params -- a couple of thousand a frame
export function inSight(v, x, y, z, r) {
  const g = v.glv;
  if (!g) return true;
  if (g.out(x, y, z + 1, r + 1)) return false;
  B[2] = x - r; B[3] = y - r; B[4] = z - 0.5; B[5] = x + r; B[6] = y + r; B[7] = z + 2 + r;
  return !g.hid(B, 0, 0, 0);
}
