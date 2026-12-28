// @ts-check
// The rope along a cross country course, as it stands on the ground: worked out once from the whole way the race goes, and the
// same all race, whichever stretch is being run. It lies along the outside of all the ground the race uses: where two stretches
// cross, both are open and the ropes come up to the corners, each ending at a stake; where legs run together there is none
// between them, and it opens out where they part. Where a later stretch runs over the ground the whole field started on, many
// times as wide, its own rope is put up once the field has gone through (n0, after). Read by race meter alone (at, hw), so it
// holds for any route.
import { ownTrack } from './xcTracks.js';
import { oneSteps } from './oneTrail.js';
import { mtsacRoped } from './mtsacProps.js';

/** @typedef {import('./chase.js').ChaseView} View */
/**
 * The rope between two stakes, about 6 m of it: x0, y0, z0 .. of 13 points along it (P, 39 numbers a span), the ground under its middle
 * (M, x, y, z), the course's meter at each end (S) and which side of the way it is on.
 * @typedef {{ n: number, n0: number, after: number, gates: { from: number, to: number, use: number[] }[], P: Float32Array, M: Float32Array, S: Float32Array, side: Int8Array, last: Uint8Array,
 *   bars: Bar[], within: (x: number, y: number) => boolean, inWay: (x: number, y: number, s: number) => boolean, clear: (x: number, y: number, late: boolean) => number }} Ropes
 * n0: how many of them stand from the start (first in the lists); the rest are put up once everyone is past race meter `after`.
 * gates: past those (from, to: which spans), a rope across each stretch where it leaves or crosses another: up but while a pass comes through it (use: from which race meter to which), see gateUp;
 * bars: the run-in's barriers (barsOf);
 * within: whether someone standing at (x, y), back from the edge of the way, is on the wrong side of a rope moved out from it (even), in it, or in a wall;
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
  const bridges = v.bridgesOf(); // (those have rails)
  const barns = tr.features.filter((f) => f.type === 'barn');
  /** each length of it: x, y, race meter a point @type {Run[]} */ const runs = [];
  /** the rope up already, by the squares it is in @type {Map<number, number[]>} */ const up = new Map();
  const one = (v.one ??= yield* oneSteps(v)); // (two legs that are one trail: nothing between them)
  const E = new Float64Array(3 * (Math.floor(D) + 2));
  /** the mouths of other stretches along each side @type {Gate[]} */ const mouths = [], again = passesOf(W);
  for (const side of [-1, 1]) {
    // how deep each meter's edge is in another stretch (99: none is wanted there)
    for (let s = 0; s <= D; s++) {
      if (s % 400 === 399) yield;
      const i = s + BEHIND, o = s * 3;
      E[o + 2] = 99;
      if (first[i] !== i || s > to || tr.terr[tr.idx(s)] === 'track' || (mtsac && !mtsacRoped(tr, s, side)) || bridges.some((f) => s >= f.at - (f.len ?? 20) / 2 - 1 && s <= f.at + (f.len ?? 20) / 2 + 1) || barns.some((f) => s > f.at - 1 && s < f.at + (f.len ?? 0) + 1)) continue;
      const [x, y] = v.side(v.at(s), side * A[i * 6 + 4]);
      E[o] = x; E[o + 1] = y;
      if (ownTrack(v, x, y)) continue;
      if (one[Math.floor(s) * 2 + (side > 0 ? 1 : 0)]) { E[o + 2] = 98; continue; }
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
    mouths.push(...mouthsOf(W, E, D, side, again));
    /** @type {number[]} */ let L = [];
    let fold = 0, cur = 2; // (cur: 0 a rope that stands from the start, 1 one put up later, 2 none)
    const done = () => {
      const late = cur === 1;
      trim(W, L, late);
      if (long(L) > (late ? 2 : 5)) { runs.push({ L, side, late }); for (let k = 0; k < L.length; k += 3) { const c = key(L[k], L[k + 1]), g = up.get(c); if (g) g.push(L[k], L[k + 1], L[k + 2], +late); else up.set(c, [L[k], L[k + 1], L[k + 2], +late]); } }
      L = [];
    };
    const which = (/** @type {number} */ s) => { const o = s * 3, e = E[o + 2]; return e <= LANE ? 0 : e < 90 && !retraced(W, E[o], E[o + 1], s) && deep(W, E[o], E[o + 1], s, 0, true) <= LANE && !beside(up, E[o], E[o + 1], s, true) ? 1 : 2; };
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
  const moved = even(v, W, all), bars = to < D ? barsOf(v, W, to, all) : [];
  yield;
  const stand = to < D ? cut(W, all, bars) : all;
  return yield* spansOf(v, W, stand, moved, bars, gatesTo(v, mouths, stand));
}

/** whether (x, y), beside a later lap at meter s, is on the start's ground run over again along it: the start's own wide ropes are that lap's too, with none inside them
 * @param {Way} W @param {number} x @param {number} y @param {number} s */
function retraced({ A, at, wide }, x, y, s) {
  const q = (s + BEHIND) * 6;
  for (const i of at.get(key(x, y)) ?? []) {
    const o = i * 6, dx = x - A[o], dy = y - A[o + 1];
    if (i <= wide && s + BEHIND - i > 60 && Math.abs(A[o + 2] * A[q + 2] + A[o + 3] * A[q + 3]) > 0.8 && Math.abs(dx * A[o + 2] + dy * A[o + 3]) <= 1.5 && Math.abs(dx * A[o + 3] - dy * A[o + 2]) < A[o + 4]) return true;
  }
  return false;
}

/** a rope across the mouth of a stretch that isn't being run yet, or any more: L: its points, as a Run's; use: from which race meter to which each pass comes through it
 * @typedef {{ L: number[], side: number, late: boolean, use: number[] }} Gate */
/** a mouth wider than this along the way (m) isn't one: two stretches side by side; how long before it is run through a pass counts as another time */ const MOUTH = 60, APART = 150;
/** every race meter run over each meter's ground (a later lap over the same) @param {Way} W @returns {Map<number, number[]>} */
function passesOf({ first, n }) {
  /** @type {Map<number, number[]>} */ const M = new Map();
  for (let i = 0; i < n; i++) if (first[i] !== i) { const g = M.get(first[i]); if (g) g.push(i); else M.set(first[i], [i]); }
  return M;
}
/** the stretches of one side's edge that lie across another's way: where no rope can stand all race @param {Way} W @param {Float64Array} E @param {number} D @param {number} side
 * @param {Map<number, number[]>} again @returns {Gate[]} */
function mouthsOf(W, E, D, side, again) {
  /** @type {Gate[]} */ const out = [];
  for (let s = 1; s < D; s++) {
    if (!(E[s * 3 + 2] > LANE && E[s * 3 + 2] < 90)) continue;
    const a = s;
    while (s < D && E[s * 3 + 2] > LANE && E[s * 3 + 2] < 90) s++;
    if (s >= D || s - a > MOUTH || s - a < 2 || E[(a - 1) * 3 + 2] >= 99 || E[s * 3 + 2] >= 99) continue;
    /** @type {number[]} */ const L = [], /** @type {Set<number>} */ by = new Set();
    for (let m = a - 1; m <= s; m++) {
      const x = E[m * 3], y = E[m * 3 + 1];
      L.push(x, y, m);
      for (const i of W.at.get(key(x, y)) ?? []) {
        const o = i * 6, dx = x - W.A[o], dy = y - W.A[o + 1], u = Math.abs(dx * W.A[o + 3] - dy * W.A[o + 2]);
        if (Math.abs(i - BEHIND - m) > 5 && W.A[o + 4] - u > 0.05 && Math.abs(dx * W.A[o + 2] + dy * W.A[o + 3]) <= 0.8 + 0.6 * u * W.A[o + 5]) { by.add(i - BEHIND); for (const j of again.get(i) ?? []) by.add(j - BEHIND); }
      }
    }
    // (whoever runs along this edge themselves isn't coming through it)
    const own = [a, ...(again.get(a + BEHIND) ?? []).map((j) => j - BEHIND)], M = [...by].filter((m) => !own.some((o) => Math.abs(m - o) < 5)).sort((p, q) => p - q), /** @type {number[]} */ use = [];
    for (const m of M) { if (use.length && m - use[use.length - 1] < 30) use[use.length - 1] = m; else use.push(m, m); }
    const clear = (/** @type {number} */ o) => { for (let k = 0; k < use.length; k += 2) if (use[k] < o + APART && use[k + 1] > o - APART) return false; return true; };
    let runs = use.length > 0;
    for (let k = 0; k < use.length; k += 2) if (use[k + 1] - use[k] > MOUTH) runs = false; // (along it, not through it)
    if (runs && own.some(clear)) out.push({ L, side, late: false, use });
  }
  return out;
}
/** each tied to the ropes that end beside it; none that has a building or a barrier in it @param {View} v @param {Gate[]} gates @param {Run[]} runs @returns {Gate[]} */
function gatesTo(v, gates, runs) {
  /** @type {number[]} */ const ends = [];
  for (const { L, late } of runs) if (!late) ends.push(L[0], L[1], L[L.length - 3], L[L.length - 2]);
  return gates.filter(({ L }) => {
    for (const k of [0, L.length - 3]) {
      let d = 5 * 5, to = -1;
      for (let q = 0; q < ends.length; q += 2) { const r = (ends[q] - L[k]) ** 2 + (ends[q + 1] - L[k + 1]) ** 2; if (r < d) { d = r; to = q; } }
      if (to < 0) return false; // (nothing to close: no rope there either)
      if (k) L.push(ends[to], ends[to + 1], L[k + 2]); else L.unshift(ends[to], ends[to + 1], L[2]);
    }
    for (let k = 0; k < L.length; k += 3) if (byWall(v, L[k], L[k + 1], 0.3)) return false;
    return long(L) > 3;
  });
}

/** a panel of the run-in's barriers: the race meter it starts at, its side, how far from the way's middle its ends are, where they stand (x, y, x, y);
 * late: put up with the late ropes @typedef {{ m: number, side: number, o: number, o2: number, at: number[], late: boolean, over?: boolean }} Bar over: across the way, not along it */
/** from one barrier's start to the next's, how far outside its own edge one may stand (m), and a rope this near one gives way to it */ const PANEL = 2.5, OUT = 10, BY = 2;
/** past the line it opens out into a pen where everyone stops: how long (m), and the gap they leave it by */ const PEN = 46, EXIT = 4;
/**
 * The barriers along the run-in. Like the rope they stand all race on the outside of all the ground it uses, so where laps share the run-in they are
 * out at the edge of the widest; none stands across another stretch, which is left open, but over the start's ground, once the field has gone.
 * @param {View} v @param {Way} W @param {number} from @param {Run[]} runs @returns {Bar[]}
 */
function barsOf(v, W, from, runs) {
  const tr = v.sc.track, D = tr.D, /** @type {Bar[]} */ out = [], none = NaN;
  /** how far in anyone's way (x, y) is (the start's ground run along here: not once the field has gone from it) @param {number} x @param {number} y @param {number} m @param {boolean} late */
  const into = (x, y, m, late) => deep(W, x, y, late ? Math.min(D, m) : NaN, late ? 0.001 : 0, late);
  for (const side of [-1, 1]) {
    const first = Math.ceil(from / PANEL);
    /** how far from the middle the foot at meter m stands, out of everyone's way @param {number} m @param {boolean} late */
    const foot = (m, late) => {
      const a = v.at(m), h = v.hw(m) + 0.2, d = (/** @type {number} */ o) => { const [x, y] = v.side(a, side * o); return into(x, y, m, late); };
      if (d(h) <= 0.05) return h;
      for (let o = h + 0.2; o <= h + OUT; o += 0.2) if (d(o) <= -0.1) return o;
      return none;
    };
    /** @type {number[][]} */ const F = [];
    for (let k = first; k * PANEL < D + PEN + PANEL; k++) F.push([foot(k * PANEL, false), foot(k * PANEL, true)]);
    for (let k = 0; k + 1 < F.length; k++) {
      const m = (first + k) * PANEL;
      if (m >= D + PEN || tr.terr[tr.idx(Math.max(0, Math.min(D - 1, m)))] === 'track') continue;
      for (const late of [false, true]) {
        const o = F[k][+late], o2 = F[k + 1][+late];
        if (!(Math.abs(o2 - o) < (m >= D ? 3 : 2))) continue;
        const [x0, y0] = v.side(v.at(m), side * o), [x1, y1] = v.side(v.at(m + PANEL), side * o2);
        if ([0.25, 0.5, 0.75].some((f) => into(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, m, late) > LANE)) continue;
        const b = { m, side, o, o2, at: [x0, y0, x1, y1], late };
        // (over the start's ground, where its own rope stands: that stays)
        if (late && runs.some((r) => !r.late && near(r.L, [b], BY))) continue;
        out.push(b);
        break;
      }
    }
  }
  // across its far end, from one side's last to near the other's: they walk out at the corner
  const m = Math.ceil((D + PEN) / PANEL) * PANEL, a = v.at(m), sides = [-1, 1].map((side) => out.find((b) => b.side === side && Math.abs(b.m + PANEL - m) < 0.1));
  if (sides[0] && sides[1]) for (let o = -sides[0].o2, n = Math.max(1, Math.round((sides[0].o2 + sides[1].o2 - EXIT) / PANEL)), w = (sides[0].o2 + sides[1].o2 - EXIT) / n, k = 0; k < n; k++, o += w) {
    const [x0, y0] = v.side(a, o), [x1, y1] = v.side(a, o + w), late = [false, true].find((l) => ![0, 0.5, 1].some((f) => into(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, m, l) > LANE));
    if (late !== undefined) out.push({ m, side: 1, o, o2: o + w, at: [x0, y0, x1, y1], late, over: true });
  }
  // (no one or two of them alone)
  const at = new Set(out.map((b) => b.side * (b.m + 9)));
  return out.filter((b) => { if (b.over) return true; let n = 1; for (const d of [-PANEL, PANEL]) for (let m = b.m + 9 + d; n < 3 && at.has(b.side * m); m += d) n++; return n > 2; });
}
/** whether a line comes within r of one of them @param {number[]} L @param {Bar[]} bars @param {number} r */
const near = (L, bars, r) => { for (let k = 0; k < L.length; k += 3) if (nearest(bars, L[k], L[k + 1], r)) return true; return false; };
/** the nearest point of the barriers to (x, y), closer than r @param {Bar[]} bars @param {number} x @param {number} y @param {number} r @returns {[number, number] | null} */
function nearest(bars, x, y, r) {
  /** @type {[number, number] | null} */ let to = null;
  let most = r * r;
  for (const { at: [ax, ay, bx, by] } of bars) {
    if (Math.abs(ax - x) > r + 5 || Math.abs(ay - y) > r + 5) continue;
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), px = ax + dx * t, py = ay + dy * t, d = (px - x) ** 2 + (py - y) ** 2;
    if (d < most) { most = d; to = [px, py]; }
  }
  return to;
}
/** the ropes without what runs along a barrier: each ends at it, and one that ended just short of it goes on to it @param {Way} W @param {Run[]} runs
 * @param {Bar[]} bars @returns {Run[]} */
function cut(W, runs, bars) {
  const stand = bars.filter((b) => !b.late), /** @type {Run[]} */ out = [];
  for (const { L, side, late } of runs) {
    const B = late ? bars : stand;
    /** @type {number[]} */ let N = [];
    let tied = 0;
    /** on to the barrier from the end at k @param {number} k @param {number} r @param {boolean} back */
    const tie = (k, r, back) => {
      const to = nearest(B, N[k], N[k + 1], r);
      if (!to || Math.hypot(to[0] - N[k], to[1] - N[k + 1]) < 0.05 || [1, 2, 3, 4].some((q) => deep(W, N[k] + ((to[0] - N[k]) * q) / 5, N[k + 1] + ((to[1] - N[k + 1]) * q) / 5, NaN, 0, late) > LANE)) return;
      tied++;
      if (back) N.push(to[0], to[1], N[k + 2]); else N.unshift(to[0], to[1], N[k + 2]);
    };
    const done = () => {
      tied = 0;
      if (N.length) { tie(0, 5, false); tie(N.length - 3, 5, true); if (long(N) > (tied > 1 ? 2 * BY + 1 : 1)) out.push({ L: N, side, late }); }
      N = [];
    };
    for (let k = 0; k < L.length; k += 3) if (nearest(B, L[k], L[k + 1], BY)) done(); else N.push(L[k], L[k + 1], L[k + 2]);
    done();
  }
  return out;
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
  for (const reach of [3.5, 7, 10]) for (const e of ends) {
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
  // (one that ends beside another rope is tied to that)
  /** @type {Map<number, number[]>} */ const posts = new Map();
  runs.forEach(({ L, late }, r) => { for (let k = 0; k < L.length; k += 3) { const c = key(L[k], L[k + 1]), g = posts.get(c); if (g) g.push(L[k], L[k + 1], r, +late); else posts.set(c, [L[k], L[k + 1], r, +late]); } });
  for (const e of ends) if (!e.done) {
    let d = 3.5 ** 2, /** @type {[number, number] | null} */ to = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const g = posts.get(key(e.x + i * 3.5, e.y + j * 3.5)) ?? [];
      for (let k = 0; k < g.length; k += 4) { const q = (g[k] - e.x) ** 2 + (g[k + 1] - e.y) ** 2; if (q < d && runs[g[k + 2]].L !== e.L && +e.late >= g[k + 3]) { d = q; to = [g[k], g[k + 1]]; } }
    }
    if (!to || d < 0.05) continue;
    const [x, y] = to;
    if ([1, 2, 3, 4].some((k) => deep(W, e.x + ((x - e.x) * k) / 5, e.y + ((y - e.y) * k) / 5, NaN, 0, e.late) > LANE)) continue;
    if (e.end) e.L.push(x, y, e.L[e.L.length - 1]); else e.L.unshift(x, y, e.L[2]);
    e.done = true;
  }
}

/** how far from where it was a rope is moved to run even (m), how far to each side of a kink, and what counts as one: that much of a turn
 * one way and that much back (radians) within REACH / 2 */ const MOST = 1.6, REACH = 12, KINK = 0.2;
/** the furthest in the way a rope drawn even may come: a little short of LANE */ const NIGH = 0.35;
/** whether (x, y) is in a building close to the course, or within m of its wall @param {View} v @param {number} x @param {number} y @param {number} m */
export function byWall(v, x, y, m) {
  for (const { p, x0, x1, y0, y1 } of v.tall ?? []) {
    if (x < x0 - m || x > x1 + m || y < y0 - m || y > y1 + m) continue;
    let o = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [ax, ay] = p[j], [bx, by] = p[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(ax + dx * t - x, ay + dy * t - y) < m) return true;
      if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) o = !o;
    }
    if (o) return true;
  }
  return false;
}

/**
 * Kinks taken out: where two passes run side by side a few meters apart, the rope goes from the edge of one to the edge of the other and
 * swung out and in between. Pulled even there, away from the way and never further into it than it was, nor nearer a wall than half a meter.
 * @param {View} v @param {Way} W @param {Run[]} runs @returns {number[]} each point moved: from x, y, how far, which way (dx, dy)
 */
function even(v, W, runs) {
  /** @type {number[]} */ const moved = [];
  /** ropes tied end to end are one line here: which end of which rope is at each place @type {Map<string, [number, number][]>} */ const ends = new Map();
  const name = (/** @type {number[]} */ L, /** @type {number} */ k) => `${L[k].toFixed(2)},${L[k + 1].toFixed(2)}`;
  runs.forEach(({ L }, r) => { for (const e of [0, 1]) { const n = name(L, e ? L.length - 3 : 0), g = ends.get(n); if (g) g.push([r, e]); else ends.set(n, [[r, e]]); } });
  /** @param {number} r @param {number} e @returns {[number, number] | null} */
  const next = (r, e) => { const g = ends.get(name(runs[r].L, e ? runs[r].L.length - 3 : 0)) ?? [], q = g.length === 2 ? g.find((a) => a[0] !== r) : null; return q && runs[q[0]].late === runs[r].late ? q : null; };
  /** @type {Set<number>} */ const seen = new Set();
  for (let r0 = 0; r0 < runs.length; r0++) {
    if (seen.has(r0)) continue;
    // back to where the line begins, then along it
    let r = r0, e = 0;
    for (/** @type {[number, number] | null} */ let q = next(r, e), n = 0; q && q[0] !== r0 && n < runs.length; q = next(r, e), n++) { r = q[0]; e = 1 - q[1]; }
    /** each point of it: its place, where that is kept @type {number[]} */ const P = [];
    /** @type {[number[], number][][]} */ const own = [];
    /** @type {[number, number] | null} */ let to = [r, e];
    while (to && !seen.has(to[0])) {
      const q = to;
      const { L } = runs[q[0]], n = L.length / 3;
      seen.add(q[0]);
      for (let j = 0; j < n; j++) { const k = (q[1] ? n - 1 - j : j) * 3; if (!j && own.length) own[own.length - 1].push([L, k]); else { P.push(L[k], L[k + 1]); own.push([[L, k]]); } }
      to = next(q[0], 1 - q[1]);
    }
    smooth(v, W, P, own, runs[r].late, moved);
  }
  return moved;
}

/** @param {View} v @param {Way} W @param {number[]} P a line's points @param {[number[], number][][]} own where each is kept @param {boolean} late
 * @param {number[]} moved */
// eslint-disable-next-line max-params -- a line, and where it is kept
function smooth(v, W, P, own, late, moved) {
  const n = own.length, at = new Float64Array(n), turn = new Float64Array(n);
  for (let k = 1; k < n; k++) at[k] = at[k - 1] + Math.hypot(P[k * 2] - P[k * 2 - 2], P[k * 2 + 1] - P[k * 2 - 1]);
  // (the way it goes over a meter each side of a point)
  const way = (/** @type {number} */ a, /** @type {number} */ b) => Math.atan2(P[b * 2 + 1] - P[a * 2 + 1], P[b * 2] - P[a * 2]);
  for (let k = 1, a = 0, b = 1; k + 1 < n; k++) {
    while (a + 1 < k && at[k] - at[a + 1] >= 0.9) a++;
    while (b < n - 1 && (b <= k || at[b] - at[k] < 0.9)) b++;
    const t = way(k, b) - way(a, k);
    turn[k] = Math.atan2(Math.sin(t), Math.cos(t)) * Math.min(1, (at[k + 1] - at[k - 1]) / 2 / 0.9);
  }
  for (let k = 1, last = -1; k + 1 < n; k++) {
    if (k <= last) continue;
    let l = 0, r = 0, q = k;
    for (; q + 1 < n && at[q] - at[k] < REACH / 2; q++) if (turn[q] > 0) l += turn[q]; else r -= turn[q];
    if (Math.min(l, r) < KINK) continue;
    let a = k, b = q - 1;
    while (a > 0 && at[k] - at[a] < REACH / 2) a--;
    while (b < n - 1 && at[b] - at[q - 1] < REACH / 2) b++;
    pull(v, W, P, own, a, b, late, moved);
    last = q - 1;
  }
}

/** points a to b of a line drawn even between them @param {View} v @param {Way} W @param {number[]} P @param {[number[], number][][]} own @param {number} a @param {number} b @param {boolean} late
 * @param {number[]} moved */
// eslint-disable-next-line max-params -- a stretch of a line, and where it is kept
function pull(v, W, P, own, a, b, late, moved) {
  const was = P.slice(a * 2, b * 2 + 2), most = [];
  /** how far in the way (x, y) is, asked for from point q's own meter (a rope put up later is let be on the start's old ground along it)
   * @param {number} x @param {number} y @param {number} q */
  const depth = (x, y, q) => { const [L, i] = own[q][0]; return deep(W, x, y, L[i + 2], 0.001, late); };
  /** how far in the way the rope is at most from (x, y) to point q @param {number} x @param {number} y @param {number} q */
  const between = (x, y, q) => {
    const dx = P[q * 2] - x, dy = P[q * 2 + 1] - y, n = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 0.8));
    let d = -9;
    for (let i = 1; i < n; i++) d = Math.max(d, depth(x + (dx * i) / n, y + (dy * i) / n, q));
    return d;
  };
  for (let k = a; k <= b; k++) { const d = depth(P[k * 2], P[k * 2 + 1], k); most.push(d > LANE ? d : Math.max(0, Math.min(0.25, d))); }
  /** the same on the way from each to the next @type {number[]} */ const mid = [];
  for (let k = a + 1; k <= b; k++) mid.push(Math.max(NIGH, between(P[k * 2], P[k * 2 + 1], k - 1)));
  /** whether point k at (x, y) would have the rope further in the way on the way to point q than it was @param {number} x @param {number} y @param {number} k @param {number} q */
  const into = (x, y, k, q) => { const d = between(x, y, q); return d > NIGH && d > between(P[k * 2], P[k * 2 + 1], q); };
  // (freely first; where a straight between two points then cuts into the way around a bend, again and with an eye on those)
  for (const wary of [false, true]) {
    for (let i = 0; i < 60; i++) for (let k = a + 1; k < b; k++) {
      const o = (k - a) * 2, da = Math.hypot(P[k * 2] - P[k * 2 - 2], P[k * 2 + 1] - P[k * 2 - 1]), db = Math.hypot(P[k * 2 + 2] - P[k * 2], P[k * 2 + 3] - P[k * 2 + 1]), f = da / (da + db || 1);
      // (halfway to straight between its neighbors, where it lies between them now)
      const x = (P[k * 2] + P[k * 2 - 2] + (P[k * 2 + 2] - P[k * 2 - 2]) * f) / 2, y = (P[k * 2 + 1] + P[k * 2 - 1] + (P[k * 2 + 3] - P[k * 2 - 1]) * f) / 2;
      if (Math.hypot(x - was[o], y - was[o + 1]) > MOST || depth(x, y, k) > most[k - a] || byWall(v, x, y, 0.5)) continue;
      if (wary && (into(x, y, k, k - 1) || into(x, y, k, k + 1))) continue;
      P[k * 2] = x; P[k * 2 + 1] = y;
    }
    let cuts = false;
    for (let k = a + 1; k <= b && !cuts; k++) cuts = between(P[k * 2], P[k * 2 + 1], k - 1) > mid[k - a - 1];
    if (wary || !cuts) break;
    for (let k = 0; k < was.length; k++) P[a * 2 + k] = was[k];
  }
  for (let k = a + 1; k < b; k++) {
    const x = was[(k - a) * 2], y = was[(k - a) * 2 + 1], d = Math.hypot(P[k * 2] - x, P[k * 2 + 1] - y);
    for (const [L, i] of own[k]) { L[i] = P[k * 2]; L[i + 1] = P[k * 2 + 1]; }
    if (d > 0.15) moved.push(x, y, d, (P[k * 2] - x) / d, (P[k * 2 + 1] - y) / d);
  }
}

/** the ropes set on their stakes: one at each end and every 6 m or so between @param {View} v @param {Way} W @param {Run[]} stand
 * @param {number[]} moved @param {Bar[]} bars @param {Gate[]} gates @returns {Generator<void, Ropes>} */
// eslint-disable-next-line max-params -- all that stands along the way
function* spansOf(v, W, stand, moved, bars, gates) {
  const runs = [...stand, ...gates], counts = runs.map(({ L }) => Math.max(1, Math.round(long(L) / STAKES))), all = counts.reduce((a, b) => a + b, 0), n = counts.slice(0, stand.length).reduce((a, b) => a + b, 0), Q = (PTS + 1) * 3;
  /** @type {Ropes} */
  const R = { n, n0: stand.reduce((a, r, i) => a + (r.late ? 0 : counts[i]), 0), gates: [], after: W.wide - BEHIND, P: new Float32Array(all * Q), M: new Float32Array(all * 3), S: new Float32Array(all * 2), side: new Int8Array(all), last: new Uint8Array(all), bars,
    within: (x, y) => {
      if (byWall(v, x, y, 0.3)) return true;
      for (let k = 0; k < moved.length; k += 5) {
        const dx = x - moved[k], dy = y - moved[k + 1];
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) continue;
        const out = dx * moved[k + 3] + dy * moved[k + 4];
        if (out > -1 && out < moved[k + 2] + 0.9 && Math.abs(dx * moved[k + 4] - dy * moved[k + 3]) < 0.8) return true;
      }
      return false;
    },
    inWay: (x, y, s) => deep(W, x, y, W.first[Math.max(0, Math.min(W.n - 1, Math.round(s) + BEHIND))] - BEHIND) > LANE, clear: (x, y, late) => -deep(W, x, y, NaN, 0, late) };
  let i = 0;
  for (let r = 0; r < runs.length; r++) {
    const { L, side } = runs[r], m = counts[r] * PTS, step = long(L) / m;
    let k = 0, been = 0, seg = Math.hypot(L[3] - L[0], L[4] - L[1]);
    for (let j = 0; j <= m; j++) {
      const want = j * step;
      while (k + 6 < L.length && been + seg < want) { been += seg; k += 3; seg = Math.hypot(L[k + 3] - L[k], L[k + 4] - L[k + 1]); }
      const f = Math.max(0, Math.min(1, (want - been) / (seg || 1))), x = L[k] + (L[k + 3] - L[k]) * f, y = L[k + 1] + (L[k + 4] - L[k + 1]) * f, z = v.landZ(x, y) + v.dugAt(x, y), s = L[k + 2] + (L[k + 5] - L[k + 2]) * f;
      const c = j % PTS, sp = i + Math.floor(j / PTS);
      // (a stake is the end of one length and the start of the next)
      if (j < m) put(R, sp, c, x, y, z, s);
      if (c === 0 && j) put(R, sp - 1, PTS, x, y, z, s);
    }
    for (let q = 0; q < counts[r]; q++) R.side[i + q] = side;
    R.last[i + counts[r] - 1] = 1;
    if (r >= stand.length) R.gates.push({ from: i, to: i + counts[r], use: gates[r - stand.length].use });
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

/** a branch is opened by when the leader is this near it (m), and from how far when nobody sees it done */ const OPENS = [90, 260];
/**
 * Whether the rope across a mouth is up. Down while anyone is coming through it: from before the leader gets there until the last of them is past. Taken down and put up
 * out of the picture where it can be. @param {number[]} use @param {boolean | undefined} was @param {number} lead the race meter of whoever is furthest on @param {number} tail of the last still running
 * @param {boolean} seen
 */
// eslint-disable-next-line max-params -- where the field is, and what stands
export function gateUp(use, was, lead, tail, seen) {
  let near = false, now = false;
  for (let k = 0; k < use.length; k += 2) {
    if (tail > use[k + 1] + 5) continue;
    if (lead > use[k] - OPENS[0]) now = true;
    if (lead > use[k] - OPENS[1]) near = true;
  }
  if (now) return false;
  if (was === undefined) return !near;
  return seen ? was : !near;
}
