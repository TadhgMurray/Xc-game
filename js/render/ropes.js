// @ts-check
// The rope along a cross country course, as it stands on the ground: worked out once from the whole way the race goes, and the
// same all race, whichever stretch is being run. It lies along the outside of all the ground the race uses: where two stretches
// cross, both are open and the ropes come up to the corners, each ending at a stake; where legs run together there is none
// between them, and it opens out where they part. Where a later stretch runs over the ground the whole field started on, many
// times as wide, its own rope is put up once the field has gone through (n0, after). Read by race meter alone (at, hw), so it
// holds for any route.
import { ownTrack } from './xcTracks.js';
import { mtsacRoped } from './mtsacProps.js';

/** @typedef {import('./chase.js').ChaseView} View */
/**
 * The rope between two stakes, about 6 m of it: x0, y0, z0 .. of 13 points along it (P, 39 numbers a span), the ground under its middle
 * (M, x, y, z), the course's meter at each end (S) and which side of the way it is on.
 * @typedef {{ n: number, n0: number, after: number, P: Float32Array, M: Float32Array, S: Float32Array, side: Int8Array, last: Uint8Array,
 *   inWay: (x: number, y: number, s: number) => boolean, clear: (x: number, y: number, late: boolean) => number }} Ropes
 * n0: how many of them stand from the start (first in the lists); the rest are put up once everyone is past race meter `after`.
 * inWay: whether something at (x, y), by the way at race meter s, stands in another stretch's; clear: how far outside them all it is (negative: inside), late: once the field has gone from the start
 */

/** how far inside its edge every runner keeps (m): a rope no further in than this is in nobody's way */ const LANE = 0.45;
const CELL = 8, STAKES = 6, BEHIND = 8, NEAR = 8; // meters: the squares the way is looked up by, from stake to stake, the field behind the line, a rope near enough to serve
/** points of the rope from stake to stake, less one */ export const PTS = 12;

/** every race meter's strip across the course, by the squares it touches @param {View} v @returns {Generator<void, Way>} */
function* wayOf(v) {
  const D = v.sc.track.D, n = D + 1 + BEHIND, A = new Float64Array(n * 6), at = new Map();
  /** the race meter each meter's ground was first run at (its own index, where that's now) */ const first = new Int32Array(n).fill(-1);
  // the start's funnel (track.js): how wide the way is where it ends, and the last meter it is wider than that by more than a step
  const end = Math.min(D, v.sc.course.funnel ?? 520), base = v.hw(end);
  let wide = end;
  while (wide > 0 && v.hw(wide) < base + 2) wide--;
  /** @type {Way} */ const W = { n, A, at, first, base, wide: wide + BEHIND };
  for (let i = 0; i < n; i++) {
    if (i % 500 === 499) yield;
    const s = i - BEHIND, a = v.at(s), h = v.hw(s), o = i * 6;
    A[o] = a.x; A[o + 1] = a.y; A[o + 2] = a.tx; A[o + 3] = a.ty; A[o + 4] = h; A[o + 5] = Math.abs(a.k);
    // (the same ground on a later lap: one place, as wide as it ever is)
    first[i] = i;
    let near = 0.8, off = 0;
    if (s >= 0) for (const j of at.get(key(a.x, a.y)) ?? []) {
      const q = j * 6, dx = a.x - A[q], dy = a.y - A[q + 1], d = Math.hypot(dx, dy);
      if (i - j > 60 && j > W.wide && d < near && Math.abs(A[q + 2] * a.tx + A[q + 3] * a.ty) > 0.97) { first[i] = j; near = d; off = Math.abs(dx * A[q + 3] - dy * A[q + 2]); }
    }
    const f = first[i];
    if (f !== i) {
      let wider = false;
      for (let j = f - 1; j <= f + 1; j++) if (first[j] === j && A[j * 6 + 4] < h + off) { A[j * 6 + 4] = h + off; wider = true; }
      if (!wider) continue;
    }
    const lap = f !== i, add = (/** @type {number} */ k) => { const c = at.get(k); if (!c) at.set(k, [f]); else if (c[c.length - 1] !== f && (!lap || !c.includes(f))) c.push(f); };
    // (the squares half a meter before and after it: a point just over a square's edge is on it too; further where it starts, ends or widens all at once: no other meter's strip has those)
    const lone = i === 0 || i === n - 1 || Math.abs(h - v.hw(s - 1)) > 0.3 || Math.abs(h - v.hw(s + 1)) > 0.3, w = h + off + 1;
    for (const b of lone ? [-0.8, 0.8] : [-0.5, 0.5]) for (let u = -w, cx = NaN, cy = NaN; ; u = Math.min(w, u + 2)) {
      const x = Math.floor((a.x + a.ty * u + a.tx * b) / CELL), y = Math.floor((a.y - a.tx * u + a.ty * b) / CELL);
      if (x !== cx || y !== cy) {
        add(cell(x, y));
        if (x !== cx && y !== cy && cx === cx) { add(cell(x, cy)); add(cell(cx, y)); } // (cut across a square's corner: both beside it too)
        cx = x; cy = y;
      }
      if (u >= w) break;
    }
  }
  return W;
}
/** base, wide: half the way's width where the start's funnel ends, and the last of its strips that is wider
 * @typedef {{ n: number, A: Float64Array, at: Map<number, number[]>, first: Int32Array, base: number, wide: number }} Way */
/** @param {number} x @param {number} y */ const cell = (x, y) => x * 100003 + y;
/** @param {number} x @param {number} y */ const key = (x, y) => cell(Math.floor(x / CELL), Math.floor(y / CELL));

/**
 * How far inside another stretch's edge (x, y) is, at most (negative: outside them all): one more than a bend away from meter s.
 * @param {Way} W @param {number} x @param {number} y @param {number} s NaN: any stretch @param {number} [bend] how far along it counts as another, at least
 * @param {boolean} [late] once the field has gone from the start: its ground only where it's crossed, and only as wide as the way goes on
 */
// eslint-disable-next-line max-params -- asked for every meter of the way, in place
function deep({ A, at, base, wide }, x, y, s, bend = 0, late = false) {
  const L = at.get(key(x, y)), i0 = s + BEHIND;
  let most = -9;
  if (!L) return most;
  const q = Math.max(0, i0 | 0) * 6, h0 = s === s ? A[q + 4] : 0;
  for (let k = 0; k < L.length; k++) {
    const i = L[k], o = i * 6, gone = late && i <= wide, h = gone ? base : A[o + 4];
    if (gone && s === s && Math.abs(A[o + 2] * A[q + 2] + A[o + 3] * A[q + 3]) > 0.7) continue;
    if (Math.abs(i - i0) < (bend || 2 * Math.max(h, h0) + 12)) continue;
    const dx = x - A[o], dy = y - A[o + 1], u = Math.abs(dx * A[o + 3] - dy * A[o + 2]);
    if (h - u > most && Math.abs(dx * A[o + 2] + dy * A[o + 3]) <= 0.8 + 0.6 * u * A[o + 5]) most = h - u;
  }
  return most;
}

/**
 * The whole course's rope, a piece at a time. @param {View} v @param {number} to the race meter the run-in's barriers start at
 * @returns {Generator<void, Ropes>}
 */
export function* ropeSteps(v, to) {
  const W = yield* wayOf(v), tr = v.sc.track, D = tr.D, mtsac = v.sc.course.id === 'mtsac', { A, first } = W;
  const bridges = tr.features.filter((f) => f.type === 'bridge');
  /** each length of it: x, y, race meter a point @type {Run[]} */ const runs = [];
  /** the rope up already, by the squares it is in @type {Map<number, number[]>} */ const up = new Map();
  const E = new Float64Array(3 * (Math.floor(D) + 2));
  for (const side of [-1, 1]) {
    // how deep each meter's edge is in another stretch (99: none is wanted there)
    for (let s = 0; s <= D; s++) {
      if (s % 400 === 399) yield;
      const i = s + BEHIND, o = s * 3;
      E[o + 2] = 99;
      if (first[i] !== i || s > to || tr.terr[tr.idx(s)] === 'track' || (mtsac && !mtsacRoped(tr, s, side)) || bridges.some((f) => s >= f.at - (f.len ?? 20) / 2 - 1 && s <= f.at + (f.len ?? 20) / 2 + 1)) continue;
      const [x, y] = v.side(v.at(s), side * A[i * 6 + 4]);
      E[o] = x; E[o + 1] = y;
      if (ownTrack(v, x, y)) continue;
      E[o + 2] = deep(W, x, y, s);
      // (inside a hairpin the edge folds back over the way: straight across the fold, 97)
      if (E[o + 2] <= LANE && deep(W, x, y, s, 5) > LANE) E[o + 2] = 97;
      if (E[o + 2] <= LANE && beside(up, x, y, s, false)) E[o + 2] = 98; // (one rope between two legs that share an edge, not two)
    }
    // back from where it is in the way to the other's very edge: the corner (never on to a meter with no edge of its own, 99: that has no place)
    for (const step of [1, -1]) for (let s = step > 0 ? 0 : Math.floor(D); s >= 0 && s <= D; s += step) {
      if (!(E[s * 3 + 2] > LANE && E[s * 3 + 2] < 90)) continue;
      while (s + step >= 0 && s + step <= D && E[(s + step) * 3 + 2] > LANE && E[(s + step) * 3 + 2] < 90) s += step;
      for (let n = 0; n < 3 && s + step >= 0 && s + step <= D && E[(s + step) * 3 + 2] > 0.05 && E[(s + step) * 3 + 2] < 90; n++) { s += step; E[s * 3 + 2] = LANE + 0.001; }
    }
    /** @type {number[]} */ let L = [];
    let fold = 0, cur = 2; // (cur: 0 a rope that stands from the start, 1 one put up later, 2 none)
    const done = () => {
      const late = cur === 1;
      trim(W, L, late);
      if (long(L) > (late ? 2 : 5)) { runs.push({ L, side, late }); for (let k = 0; k < L.length; k += 3) { const c = key(L[k], L[k + 1]), g = up.get(c); if (g) g.push(L[k], L[k + 1], L[k + 2], +late); else up.set(c, [L[k], L[k + 1], L[k + 2], +late]); } }
      L = [];
    };
    const which = (/** @type {number} */ s) => { const o = s * 3, e = E[o + 2]; return e <= LANE ? 0 : e < 90 && deep(W, E[o], E[o + 1], s, 0, true) <= LANE && !beside(up, E[o], E[o + 1], s, true) ? 1 : 2; };
    let short = -1;
    for (let s = 0; s <= D; s++) {
      const o = s * 3, e = E[o + 2], n = L.length;
      if (e === 97) { fold = s; continue; }
      let c = which(s);
      // (too short to stand alone, by one that is put up later: a part of that)
      if (c === 0 && cur !== 0 && s > short) { let t = s; while (t < D && t < s + 7 && E[t * 3 + 2] <= LANE) t++; if (t < s + 7 && (cur === 1 || which(t) === 1)) short = t - 1; }
      if (c === 0 && s <= short) c = 1;
      if (c !== cur) {
        /** @type {number[]} */ const next = [], was = cur, had = L;
        if (c === 0 && s > 0) corner(W, v, next, side, s, -1, false);
        if (c === 1 && was === 2 && s > 0) corner(W, v, next, side, s, -1, true);
        if (had.length && (was === 0 || c === 2)) corner(W, v, had, side, s - 1, 1, was === 1);
        // (the one put up later is tied to the ends of those that were there)
        const tie = (/** @type {number[]} */ a, /** @type {number[]} */ b) => { if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 3.5) return a; return []; };
        if (was === 0 && c === 1 && n) next.push(...tie(had.slice(-3), [E[o], E[o + 1]]));
        if (was === 1 && c === 0 && n) had.push(...tie(next.length ? next : [E[o], E[o + 1], s], had.slice(-3)));
        if (had.length) done();
        L = next; cur = c;
      } else if (c < 2 && n && Math.hypot(E[o] - L[n - 3], E[o + 1] - L[n - 2]) > (s - fold < 2 ? 15 : 3.5)) done(); // (the way widens all at once: a start)
      if (c < 2) L.push(E[o], E[o + 1], s);
    }
    done();
  }
  yield;
  const all = spare([...runs.filter((r) => !r.late), ...tied(W, v, runs)]);
  meet(W, all);
  return yield* spansOf(v, W, all);
}

/** no end of a rope in anybody's way, where the way widens all at once @param {Way} W @param {number[]} L @param {boolean} late */
function trim(W, L, late) {
  const into = (/** @type {number} */ k) => deep(W, L[k], L[k + 1], L[k + 2], 5, late) > LANE;
  for (let n = 0; n < 4 && L.length > 3 && into(L.length - 3); n++) L.length -= 3;
  for (let n = 0; n < 4 && L.length > 3 && into(0); n++) L.splice(0, 3);
}

/** the ropes put up later, left out where the start's own stands within NEAR of them, further out, and tied to it there
 * @param {Way} W @param {View} v @param {Run[]} runs @returns {Run[]} */
function tied(W, v, runs) {
  /** @type {Map<number, number[]>} */ const posts = new Map();
  for (const { L, late } of runs) if (!late) for (let k = 0; k < L.length; k += 3) if (L[k + 2] + BEHIND <= W.wide) { const c = key(L[k], L[k + 1]), g = posts.get(c); if (g) g.push(L[k], L[k + 1]); else posts.set(c, [L[k], L[k + 1]]); }
  const by = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ s, /** @type {number} */ side) => {
    const a = v.at(s), [ox, oy] = v.side({ ...a, x: 0, y: 0 }, side);
    let d = NEAR * NEAR, /** @type {[number, number] | null} */ to = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const g = posts.get(key(x + i * CELL, y + j * CELL)) ?? []; for (let k = 0; k < g.length; k += 2) { const q = (g[k] - x) ** 2 + (g[k + 1] - y) ** 2; if (q < d && (g[k] - x) * ox + (g[k + 1] - y) * oy > -0.3) { d = q; to = [g[k], g[k + 1]]; } } }
    // (nobody's way between)
    if (to) for (let k = 1; k < 5; k++) if (deep(W, x + ((to[0] - x) * k) / 5, y + ((to[1] - y) * k) / 5, NaN, 0, true) > LANE) return null;
    return to;
  };
  /** @type {Run[]} */ const out = [];
  for (const { L, side, late } of runs) if (late) {
    /** @type {number[]} */ let N = [];
    /** @type {[number, number] | null} */ let was = null;
    for (let k = 0; k <= L.length; k += 3) {
      const end = k === L.length, to = end ? null : by(L[k], L[k + 1], L[k + 2], side);
      if (!end && !to) { if (!N.length && was) N.push(...was, L[k + 2]); N.push(L[k], L[k + 1], L[k + 2]); }
      if ((end || to) && N.length) { if (to) N.push(...to, L[k + 2]); if (long(N) > 5) out.push({ L: N, side, late }); N = []; }
      was = to;
    }
  }
  return out;
}

/** the ropes without the short ones that only stand beside another, 2.5 m from it at most (a stub between two ropes that open and close)
 * @param {Run[]} runs @returns {Run[]} */
function spare(runs) {
  /** @type {Map<number, number[]>} */ const posts = new Map();
  runs.forEach(({ L, late }, r) => { for (let k = 0; k < L.length; k += 3) { const c = key(L[k], L[k + 1]), g = posts.get(c); if (g) g.push(L[k], L[k + 1], r, +late); else posts.set(c, [L[k], L[k + 1], r, +late]); } });
  /** @type {Set<number>} */ const gone = new Set();
  const served = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ late) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const g = posts.get(key(x + i * 2.5, y + j * 2.5)) ?? []; for (let k = 0; k < g.length; k += 4) if (g[k + 2] !== r && g[k + 3] <= late && !gone.has(g[k + 2]) && (g[k] - x) ** 2 + (g[k + 1] - y) ** 2 < 6.25) return true; }
    return false;
  };
  runs.forEach(({ L, late }, r) => { if (long(L) > 20) return; for (let k = 0; k < L.length; k += 3) if (!served(L[k], L[k + 1], r, +late)) return; gone.add(r); });
  return runs.filter((_, r) => !gone.has(r));
}

/** a length of rope: x, y, race meter a point; late: put up once the field has gone from the start @typedef {{ L: number[], side: number, late: boolean }} Run */
/** how long a line is @param {number[]} L */
const long = (L) => { let d = 0; for (let k = 3; k < L.length; k += 3) d += Math.hypot(L[k] - L[k - 3], L[k + 1] - L[k - 2]); return d; };

/** whether a rope of another stretch stands within 2 m of (x, y) @param {Map<number, number[]>} up @param {number} x @param {number} y @param {number} s
 * @param {boolean} late for one put up later (one that stands from the start can't count on those) */
// eslint-disable-next-line max-params -- where, and of which rope
function beside(up, x, y, s, late) {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const g = up.get(key(x + i * 2, y + j * 2));
    if (g) for (let k = 0; k < g.length; k += 4) if (+late >= g[k + 3] && Math.abs(g[k + 2] - s) > 40 && (g[k] - x) ** 2 + (g[k + 1] - y) ** 2 < 4) return true;
  }
  return false;
}

/** the rope run on from meter s to just where the other stretch's edge is, up to a meter on @param {Way} W @param {View} v @param {number[]} L
 * @param {number} side @param {number} s @param {number} way @param {boolean} late */
// eslint-disable-next-line max-params -- where, which way, and of which rope
function corner(W, v, L, side, s, way, late) {
  if (s + way < 0 || s + way > v.sc.track.D) return;
  const h0 = W.A[W.first[s + BEHIND] * 6 + 4], h1 = W.A[W.first[s + way + BEHIND] * 6 + 4];
  let a = 0, b = 1;
  const at = (/** @type {number} */ f) => v.side(v.at(s + way * f), side * (h0 + (Math.abs(h1 - h0) > 1 ? 0 : (h1 - h0) * f))), into = (/** @type {number} */ f) => { const [x, y] = at(f); return deep(W, x, y, s, 0, late); };
  if (into(0) > 0.05 || !(into(1) > 0.05)) return;
  for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (into(m) > 0.05) b = m; else a = m; }
  if (a > 0.05) { const [x, y] = at(a); L.push(x, y, s + way * a); }
}

/** ropes that end within a few meters of each other with nobody's way between them, joined at one stake @param {Way} W @param {Run[]} runs */
function meet(W, runs) {
  /** @type {{ L: number[], end: number, x: number, y: number, late: boolean, done: boolean }[]} */ const ends = [];
  for (const { L, late } of runs) for (const end of [0, 1]) { const k = end ? L.length - 3 : 0; ends.push({ L, end, x: L[k], y: L[k + 1], late, done: false }); }
  // (the nearest pairs first: only what is left over reaches further)
  for (const reach of [3.5, 7, 11]) for (const e of ends) {
    if (e.done) continue;
    /** @type {typeof ends[0] | null} */ let to = null;
    let d = reach;
    for (const q of ends) { const r = q === e || q.done || q.late !== e.late ? 99 : Math.hypot(q.x - e.x, q.y - e.y); if (r < d) { d = r; to = q; } }
    if (!to || d < 0.05) continue;
    let clear = true;
    for (let k = 1; k < 6 && clear; k++) clear = deep(W, e.x + ((to.x - e.x) * k) / 6, e.y + ((to.y - e.y) * k) / 6, NaN, 0, e.late) < LANE;
    if (!clear) continue;
    if (e.end) e.L.push(to.x, to.y, e.L[e.L.length - 1]); else e.L.unshift(to.x, to.y, e.L[2]);
    e.done = to.done = true;
  }
  // (one that ends beside another rope is tied to that, or run straight on to one a little way ahead)
  /** @type {Map<number, number[]>} */ const posts = new Map();
  runs.forEach(({ L, late }, r) => { for (let k = 0; k < L.length; k += 3) { const c = key(L[k], L[k + 1]), g = posts.get(c); if (g) g.push(L[k], L[k + 1], r, +late); else posts.set(c, [L[k], L[k + 1], r, +late]); } });
  for (const e of ends) if (!e.done) {
    const n = e.L.length, b = e.end ? n - 6 : 3, l = Math.hypot(e.x - e.L[b], e.y - e.L[b + 1]) || 1, ux = (e.x - e.L[b]) / l, uy = (e.y - e.L[b + 1]) / l;
    let d = 11 ** 2, /** @type {[number, number] | null} */ to = null;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const g = posts.get(key(e.x + i * CELL, e.y + j * CELL)) ?? [];
      for (let k = 0; k < g.length; k += 4) { const q = (g[k] - e.x) ** 2 + (g[k + 1] - e.y) ** 2; if (q < d && runs[g[k + 2]].L !== e.L && +e.late >= g[k + 3] && (q < 3.5 ** 2 || (g[k] - e.x) * ux + (g[k + 1] - e.y) * uy > 0.8 * Math.sqrt(q))) { d = q; to = [g[k], g[k + 1]]; } }
    }
    if (!to || d < 0.05) continue;
    const [x, y] = to;
    if ([1, 2, 3, 4, 5, 6, 7].some((k) => deep(W, e.x + ((x - e.x) * k) / 8, e.y + ((y - e.y) * k) / 8, NaN, 0, e.late) > LANE)) continue;
    if (e.end) e.L.push(x, y, e.L[e.L.length - 1]); else e.L.unshift(x, y, e.L[2]);
    e.done = true;
  }
}

/** the ropes set on their stakes: one at each end and every 6 m or so between @param {View} v @param {Way} W @param {Run[]} runs
 * @returns {Generator<void, Ropes>} */
function* spansOf(v, W, runs) {
  const counts = runs.map(({ L }) => Math.max(1, Math.round(long(L) / STAKES))), n = counts.reduce((a, b) => a + b, 0), Q = (PTS + 1) * 3;
  /** @type {Ropes} */
  const R = { n, n0: counts.reduce((a, b, r) => a + (runs[r].late ? 0 : b), 0), after: W.wide - BEHIND, P: new Float32Array(n * Q), M: new Float32Array(n * 3), S: new Float32Array(n * 2), side: new Int8Array(n), last: new Uint8Array(n),
    inWay: (x, y, s) => deep(W, x, y, W.first[Math.max(0, Math.min(W.n - 1, Math.round(s) + BEHIND))] - BEHIND) > LANE, clear: (x, y, late) => -deep(W, x, y, NaN, 0, late) };
  let i = 0;
  for (let r = 0; r < runs.length; r++) {
    const { L, side } = runs[r], m = counts[r] * PTS, step = long(L) / m;
    let k = 0, been = 0, seg = Math.hypot(L[3] - L[0], L[4] - L[1]);
    for (let j = 0; j <= m; j++) {
      const want = j * step;
      while (k + 6 < L.length && been + seg < want) { been += seg; k += 3; seg = Math.hypot(L[k + 3] - L[k], L[k + 4] - L[k + 1]); }
      const f = Math.max(0, Math.min(1, (want - been) / (seg || 1))), x = L[k] + (L[k + 3] - L[k]) * f, y = L[k + 1] + (L[k + 4] - L[k + 1]) * f, z = v.landZ(x, y), s = L[k + 2] + (L[k + 5] - L[k + 2]) * f;
      const c = j % PTS, sp = i + Math.floor(j / PTS);
      // (a stake is the end of one length and the start of the next)
      if (j < m) put(R, sp, c, x, y, z, s);
      if (c === 0 && j) put(R, sp - 1, PTS, x, y, z, s);
    }
    for (let q = 0; q < counts[r]; q++) R.side[i + q] = side;
    R.last[i + counts[r] - 1] = 1;
    i += counts[r];
    if (r % 6 === 5) yield;
  }
  return R;
}
/** point c of span i, where the ground is at z @param {Ropes} R @param {number} i @param {number} c @param {number} x @param {number} y @param {number} z @param {number} s */
// eslint-disable-next-line max-params -- a point and where it goes
function put(R, i, c, x, y, z, s) {
  const o = (i * (PTS + 1) + c) * 3;
  R.P[o] = x; R.P[o + 1] = y; R.P[o + 2] = z + 0.86 - 0.09 * Math.sin((Math.PI * c) / PTS);
  if (c === PTS / 2) { R.M[i * 3] = x; R.M[i * 3 + 1] = y; R.M[i * 3 + 2] = z; }
  if (c === 0) R.S[i * 2] = s;
  if (c === PTS) R.S[i * 2 + 1] = s;
}
