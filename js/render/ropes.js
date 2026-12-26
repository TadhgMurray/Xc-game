// @ts-check
// The rope along a cross country course, as it stands on the ground: worked out once from the whole way the race goes, and the
// same all race, whichever stretch is being run. It lies along the outside of all the ground the race uses: where two stretches
// cross, both are open and the ropes come up to the corners, each ending at a stake; where legs run together there is none
// between them, and it opens out where they part. It is read by race meter alone (at, hw), so it holds for any route.
import { ownTrack } from './xcTracks.js';
import { mtsacRoped } from './mtsacProps.js';

/** @typedef {import('./chase.js').ChaseView} View */
/**
 * The rope between two stakes, about 6 m of it: x0, y0, z0 .. of 13 points along it (P, 39 numbers a span), the ground under its middle
 * (M, x, y, z), the course's meter at each end (S) and which side of the way it is on.
 * @typedef {{ n: number, P: Float32Array, M: Float32Array, S: Float32Array, side: Int8Array, last: Uint8Array,
 *   inWay: (x: number, y: number, s: number) => boolean, clear: (x: number, y: number) => boolean }} Ropes
 * inWay: whether something at (x, y), by the way at race meter s, stands in another stretch's; clear: whether it is outside them all
 */

/** how far inside its edge every runner keeps (m): a rope no further in than this is in nobody's way */ const LANE = 0.45;
const CELL = 8, STAKES = 6, BEHIND = 8; // meters: the squares the way is looked up by, from stake to stake, the field behind the line
/** points of the rope from stake to stake, less one */ export const PTS = 12;

/** every race meter's strip across the course, by the squares it touches @param {View} v @returns {Generator<void, Way>} */
function* wayOf(v) {
  const D = v.sc.track.D, n = D + 1 + BEHIND, A = new Float64Array(n * 6), at = new Map();
  /** the race meter each meter's ground was first run at (its own index, where that's now) */ const first = new Int32Array(n).fill(-1);
  /** @type {Way} */ const W = { n, A, at, first };
  for (let i = 0; i < n; i++) {
    if (i % 500 === 499) yield;
    const s = i - BEHIND, a = v.at(s), h = v.hw(s), o = i * 6;
    A[o] = a.x; A[o + 1] = a.y; A[o + 2] = a.tx; A[o + 3] = a.ty; A[o + 4] = h; A[o + 5] = Math.abs(a.k);
    // (the same ground on a later lap: one place, as wide as it ever is)
    first[i] = i;
    let near = 0.8, off = 0;
    if (s >= 0) for (const j of at.get(key(a.x, a.y)) ?? []) {
      const q = j * 6, dx = a.x - A[q], dy = a.y - A[q + 1], d = Math.hypot(dx, dy);
      if (i - j > 60 && j >= BEHIND && d < near && Math.abs(A[q + 2] * a.tx + A[q + 3] * a.ty) > 0.97) { first[i] = j; near = d; off = Math.abs(dx * A[q + 3] - dy * A[q + 2]); }
    }
    const f = first[i];
    if (f !== i) {
      let wider = false;
      for (let j = f - 1; j <= f + 1; j++) if (first[j] === j && A[j * 6 + 4] < h + off) { A[j * 6 + 4] = h + off; wider = true; }
      if (!wider) continue;
    }
    const lap = f !== i, add = (/** @type {number} */ k) => { const c = at.get(k); if (!c) at.set(k, [f]); else if (c[c.length - 1] !== f && (!lap || !c.includes(f))) c.push(f); };
    // (where it starts, ends or widens all at once, the squares just before and after it too: no other meter's strip has those)
    const lone = i === 0 || i === n - 1 || Math.abs(h - v.hw(s - 1)) > 0.3 || Math.abs(h - v.hw(s + 1)) > 0.3, w = h + off + 1;
    for (const b of lone ? [-0.8, 0.8] : [0]) for (let u = -w, cx = NaN, cy = NaN; ; u = Math.min(w, u + 2)) {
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
/** @typedef {{ n: number, A: Float64Array, at: Map<number, number[]>, first: Int32Array }} Way */
/** @param {number} x @param {number} y */ const cell = (x, y) => x * 100003 + y;
/** @param {number} x @param {number} y */ const key = (x, y) => cell(Math.floor(x / CELL), Math.floor(y / CELL));

/**
 * How far inside another stretch's edge (x, y) is, at most (negative: outside them all): one more than a bend away from meter s.
 * @param {Way} W @param {number} x @param {number} y @param {number} s NaN: any stretch @param {number} [bend] how far along it counts as another, at least
 */
function deep({ A, at }, x, y, s, bend = 0) {
  const L = at.get(key(x, y)), i0 = s + BEHIND;
  let most = -9;
  if (!L) return most;
  const h0 = s === s ? A[Math.max(0, i0 | 0) * 6 + 4] : 0;
  for (let k = 0; k < L.length; k++) {
    const i = L[k], o = i * 6, h = A[o + 4];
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
  /** each length of it: x, y, race meter a point @type {{ L: number[], side: number }[]} */ const runs = [];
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
      if (E[o + 2] <= LANE && beside(up, x, y, s)) E[o + 2] = 98; // (one rope between two legs that share an edge, not two)
    }
    // back from where it is in the way to the other's very edge: the corner
    for (const step of [1, -1]) for (let s = step > 0 ? 0 : Math.floor(D); s >= 0 && s <= D; s += step) {
      if (!(E[s * 3 + 2] > LANE && E[s * 3 + 2] < 90)) continue;
      while (s + step >= 0 && s + step <= D && E[(s + step) * 3 + 2] > LANE) s += step;
      for (let n = 0; n < 3 && s + step >= 0 && s + step <= D && E[(s + step) * 3 + 2] > 0.05; n++) { s += step; E[s * 3 + 2] = LANE + 0.001; }
    }
    /** @type {number[]} */ let L = [];
    let fold = 0;
    const done = () => { trim(W, L); if (long(L) > 5) { runs.push({ L, side }); for (let k = 0; k < L.length; k += 3) { const c = key(L[k], L[k + 1]), g = up.get(c); if (g) g.push(L[k], L[k + 1], L[k + 2]); else up.set(c, [L[k], L[k + 1], L[k + 2]]); } } L = []; };
    for (let s = 0; s <= D; s++) {
      const o = s * 3, ok = E[o + 2] <= LANE, n = L.length;
      if (E[o + 2] === 97) { fold = s; continue; }
      if (ok && n && Math.hypot(E[o] - L[n - 3], E[o + 1] - L[n - 2]) > (s - fold < 2 ? 15 : 3.5)) done(); // (the way widens all at once: a start)
      if (ok && !L.length && s > 0) corner(W, v, L, side, s, -1);
      if (ok) L.push(E[o], E[o + 1], s); else if (L.length) { corner(W, v, L, side, s - 1, 1); done(); }
    }
    done();
  }
  yield;
  meet(W, runs);
  return yield* spansOf(v, W, runs);
}

/** no end of a rope in anybody's way, where the way widens all at once @param {Way} W @param {number[]} L */
function trim(W, L) {
  const into = (/** @type {number} */ k) => deep(W, L[k], L[k + 1], L[k + 2], 5) > LANE;
  for (let n = 0; n < 4 && L.length > 3 && into(L.length - 3); n++) L.length -= 3;
  for (let n = 0; n < 4 && L.length > 3 && into(0); n++) L.splice(0, 3);
}

/** how long a line is @param {number[]} L */
const long = (L) => { let d = 0; for (let k = 3; k < L.length; k += 3) d += Math.hypot(L[k] - L[k - 3], L[k + 1] - L[k - 2]); return d; };

/** whether a rope of another stretch stands within a step of (x, y) @param {Map<number, number[]>} up @param {number} x @param {number} y @param {number} s */
function beside(up, x, y, s) {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const g = up.get(key(x + i * 0.9, y + j * 0.9));
    if (g) for (let k = 0; k < g.length; k += 3) if (Math.abs(g[k + 2] - s) > 40 && (g[k] - x) ** 2 + (g[k + 1] - y) ** 2 < 0.8) return true;
  }
  return false;
}

/** the rope run on from meter s to just where the other stretch's edge is, up to a meter on @param {Way} W @param {View} v @param {number[]} L
 * @param {number} side @param {number} s @param {number} way */
function corner(W, v, L, side, s, way) {
  if (s + way < 0 || s + way > v.sc.track.D) return;
  const h0 = W.A[W.first[s + BEHIND] * 6 + 4], h1 = W.A[W.first[s + way + BEHIND] * 6 + 4];
  let a = 0, b = 1;
  const at = (/** @type {number} */ f) => v.side(v.at(s + way * f), side * (h0 + (Math.abs(h1 - h0) > 1 ? 0 : (h1 - h0) * f))), into = (/** @type {number} */ f) => { const [x, y] = at(f); return deep(W, x, y, s); };
  if (into(0) > 0.05 || !(into(1) > 0.05)) return;
  for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (into(m) > 0.05) b = m; else a = m; }
  if (a > 0.05) { const [x, y] = at(a); L.push(x, y, s + way * a); }
}

/** ropes that end within a few steps of each other with nobody's way between them, joined at one stake @param {Way} W @param {{ L: number[], side: number }[]} runs */
function meet(W, runs) {
  /** @type {{ L: number[], end: number, x: number, y: number, done: boolean }[]} */ const ends = [];
  for (const { L } of runs) for (const end of [0, 1]) { const k = end ? L.length - 3 : 0; ends.push({ L, end, x: L[k], y: L[k + 1], done: false }); }
  for (const e of ends) {
    if (e.done) continue;
    /** @type {typeof ends[0] | null} */ let to = null;
    let d = 3.5;
    for (const q of ends) { const r = q === e || q.done ? 9 : Math.hypot(q.x - e.x, q.y - e.y); if (r < d) { d = r; to = q; } }
    if (!to || d < 0.05) continue;
    let clear = true;
    for (let k = 1; k < 6 && clear; k++) clear = deep(W, e.x + ((to.x - e.x) * k) / 6, e.y + ((to.y - e.y) * k) / 6, NaN) < LANE;
    if (!clear) continue;
    if (e.end) e.L.push(to.x, to.y, e.L[e.L.length - 1]); else e.L.unshift(to.x, to.y, e.L[2]);
    e.done = to.done = true;
  }
}

/** the ropes set on their stakes: one at each end and every 6 m or so between @param {View} v @param {Way} W @param {{ L: number[], side: number }[]} runs
 * @returns {Generator<void, Ropes>} */
function* spansOf(v, W, runs) {
  const counts = runs.map(({ L }) => Math.max(1, Math.round(long(L) / STAKES))), n = counts.reduce((a, b) => a + b, 0), Q = (PTS + 1) * 3;
  /** @type {Ropes} */
  const R = { n, P: new Float32Array(n * Q), M: new Float32Array(n * 3), S: new Float32Array(n * 2), side: new Int8Array(n), last: new Uint8Array(n),
    inWay: (x, y, s) => deep(W, x, y, W.first[Math.max(0, Math.min(W.n - 1, Math.round(s) + BEHIND))] - BEHIND) > LANE, clear: (x, y) => deep(W, x, y, NaN) < -0.5 };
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
