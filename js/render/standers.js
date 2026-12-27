// What stands by a cross country course in the 3D behind view, by where it stands: the fans, the crowds, the distance boards, the
// mills, the bales, the barriers at the end. (By the meter of the course ahead, as it was, those on the hill across a loop weren't
// there until the way to them was under 650 m, and then they all were at once.) Worked out once for a race's course.
//
// A lap run again has other people at the same place: there is whoever the lens passes next, so nobody changes but behind it.

import { clamp } from '../util.js';
import { barrier, standing, tentPeople } from './chaseProps.js';
import { bakeSteps, blocksTo } from './farFans.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/** L: them; X: where each stands and how far around it reaches (x, y, z, r); A: from which meter of the lens's to which each is there; B: how big (of the
 * picture's pixels a meter) a fan is one of far's up to (farFans.js: those are drawn with the ground); of: what they were worked out for
 * @typedef {{ of: unknown[], L: Item[], X: Float64Array, A: Float64Array, B: Float64Array, far: import('./farFans.js').Baked }} Standers */

/** @param {import('../sim/track.js').Track} tr @param {string} type */
const featuresOf = (tr, type) => tr.features.filter((x) => x.type === type);
/** how far past where it stands the lens has gone by it, m */ const BY = 3;
/** a barrier farther than this is only its faces (chaseProps.js farBarrier), m */ const PLAIN = 60;
/** a far fan is made ready to be drawn near from this share of the size they will be */ const SOON = 0.5;
/** a box to ask the ground about */ const B = new Float32Array(8);

/** a farther one isn't a pixel of the picture: chaseProps.js fan() draws them no smaller @param {View} v @param {number} unit */
const farthest = (v, unit) => v.sc.opts.reach ?? Math.max(650, (v.F * unit) / 1.2);

/** the lens's meters between which who stands at race meter m is there @param {View} v @param {number} m @returns {[number, number]} */
function turns(v, m) {
  const tr = v.sc.track, R = v.sc.course.route;
  let was = -1, next = -1;
  if (R && m >= 0 && m <= tr.D) {
    for (let q = R.same[m]; q >= 0; q = R.again[q]) if (q < m) was = q; else if (q > m) { next = q; break; }
  } else if (!R) { was = m - v.lap; next = m + v.lap <= tr.D + 40 ? m + v.lap : -1; }
  return [was >= 0 ? was + BY : -Infinity, next >= 0 ? m + BY : Infinity];
}

/** what they go by: another, and they are worked out again @param {View} v */
const asked = (v) => [v.sc.theme, v.gnd, v.terrain, v.sc.race, v.sc.cold, v.sc.wet, v.sc.sunDir];

/** worked out some meters at a time @param {View} v @returns {Generator<void, Standers>} */
export function* standSteps(v) {
  const tr = v.sc.track, D = tr.D, bridges = featuresOf(tr, 'bridge'), scn = v.scn;
  const of = asked(v), F = /** @type {import('./farFans.js').Far[]} */ ([]), S = /** @type {number[]} */ ([]), L = /** @type {Item[]} */ ([]), X = /** @type {number[]} */ ([]), A = /** @type {number[]} */ ([]);
  /** @param {Item} it @param {number[]} at @param {number} r @param {[number, number]} when */
  const put = (it, at, r, when) => { L.push(it); S.push(0); X.push(at[0], at[1], at[2], r); A.push(when[0], when[1]); };
  for (let m = 0; m <= D + 40; m++) {
    if (m % 200 === 199) yield;
    const one = /** @type {any[]} */ ([]);
    v.alongAt(one, m, bridges);
    if (scn && m >= 1 && m < D + 30) one.push(...scn.crowdAt(m));
    if (!one.length) continue;
    const when = turns(v, m);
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
    put(/** @type {Item} */ ({ s, clipS: s, k, f }), standing(v, clamp(f.at, 0, D), 0), k === 'mill' ? 16 : v.hw(f.at) + 1, turns(v, Math.round(f.at)));
  }
  if (scn) for (let m = Math.ceil((D - 150) / 2.5) * 2.5; m < D + 25; m += 2.5) {
    if (tr.terr[tr.idx(clamp(m, 0, D - 1))] === 'track') continue;
    for (const side of [-1, 1]) {
      const at = standing(v, m, side * (v.hw(m) + 0.2));
      // (one across another stretch's way, only once that has been run)
      const it = (/** @type {boolean} */ faces) => /** @type {any} */ ({ s: m, k: 'scn', ...(faces ? { faces } : {}), draw: (/** @type {any} */ ctx, /** @type {any} */ fog, /** @type {any} */ _i, w = v) => barrier(w, ctx, m, side, fog) });
      put({ ...it(false), afar: it(true) }, at, 2.5, [v.ropes?.inWay(at[0], at[1], m) ? m - 650 : -Infinity, Infinity]);
    }
  }
  if (scn) for (const t of scn.dayThings()) if (t.kind === 'tent') for (const p of tentPeople(v, t)) F.push({ ...p, from: -Infinity, to: Infinity });
  const far = yield* bakeSteps(F, v.sc.sunDir ?? 1);
  return { of, far, B: Float64Array.from(S), L, X: Float64Array.from(X), A: Float64Array.from(A) };
}

/** those of them the lens can see, onto items @param {View} v @param {Item[]} items @param {number} cs */
export function standItems(v, items, cs) {
  let W = v.stand;
  if (!W || asked(v).some((q, i) => q !== W?.of[i])) {
    const g = standSteps(v);
    let r = g.next();
    while (!r.done) r = g.next();
    W = v.stand = r.value;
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
        if (k > small[i] * SOON && pp && it.k === 'fan' && inSight(v, X[o], X[o + 1], X[o + 2], 1.6)) pp.fanSoon(v.sc.fan(it.m), (k * 3) / v.artUnit(), !!v.sc.cold);
        continue;
      }
    }
    if (dx * dx + dy * dy > R2 || !inSight(v, X[o], X[o + 1], X[o + 2], X[o + 3])) continue;
    const it = L[i];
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
