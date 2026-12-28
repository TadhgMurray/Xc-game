// The rope along every cross country course at every distance it is raced over, checked without a browser: every runner's
// lane walked over the whole race, and each place listed where a rope, a stake, a barrier or anything else stands in it,
// and each where a side has no rope and no reason for that.
//   node tools/ropecheck.mjs [course[@meters] ...] [--part I/N] [--list] [--json FILE]
// Only the route as the view gives it is read (at, hw: by race meter), so it holds for any route.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DIVISIONS, raceDistance } from '../js/data/courses.js';
import { mtsacRoped } from '../js/render/mtsacProps.js';
import { ownTrack } from '../js/render/xcTracks.js';
import { PTS, ropeSteps } from '../js/render/ropes.js';
import { OPEN, viewOf } from './structures.mjs';

/** how far inside its edge a runner keeps, at least (m): nearer the edge than this, nothing is in a lane */
export const EDGE = 0.5;
const CELL = 10;

/** meters of ground behind the start's line the field stands on before the gun */
const BACK = 8;
/** the race's whole path in cells: each race meter's place, way, half width and bend; a meter is in every cell its strip across the course
 * touches @param {any} v */
export function pathOf(v) {
  const D = v.sc.track.D, n = D + 1 + BACK, P = new Float64Array(n * 6), G = new Map();
  for (let i = 0; i < n; i++) {
    const t = i - BACK, a = v.at(t), h = v.hw(t);
    P.set([a.x, a.y, a.tx, a.ty, h, a.k], i * 6);
    const seen = new Set();
    for (let o = -h - 2; ; o = Math.min(h + 2, o + 2)) {
      const x = a.x + a.ty * o, y = a.y - a.tx * o;
      for (const dx of [-1.5, 1.5]) for (const dy of [-1.5, 1.5]) seen.add(Math.floor((x + dx) / CELL) * 100003 + Math.floor((y + dy) / CELL));
      if (o >= h + 2) break;
    }
    for (const k of seen) { const c = G.get(k); if (c) c.push(i); else G.set(k, [i]); }
  }
  return { P, G, n };
}
/**
 * Each pass of the race over (x, y): the meter it is square across from, how deep inside the edge it is there (negative: outside).
 * (A strip a meter long across the course, not all within half its width: a start 90 m wide doesn't reach 45 m back behind its line.)
 * @param {ReturnType<typeof pathOf>} W @param {number} x @param {number} y @param {number} [out] so far outside too
 * @returns {{ t: number, deep: number, d: number }[]}
 */
export function passes({ P, G }, x, y, out = 0) {
  const L = [];
  for (const i of G.get(Math.floor(x / CELL) * 100003 + Math.floor(y / CELL)) ?? []) {
    const o = i * 6, dx = x - P[o], dy = y - P[o + 1], along = Math.abs(dx * P[o + 2] + dy * P[o + 3]), off = dx * P[o + 3] - dy * P[o + 2], d = Math.abs(off), deep = P[o + 4] - d;
    if (deep > -out && along <= 0.55 + 0.5 * d * Math.abs(P[o + 5])) L.push({ t: i - BACK, deep, d });
  }
  L.sort((p, q) => p.t - q.t);
  const r = [];
  for (const q of L) { const l = r.at(-1); if (l && q.t - l.last <= 3) { l.last = q.t; if (q.deep > l.deep) Object.assign(l, { t: q.t, deep: q.deep, d: q.d }); } else r.push({ ...q, last: q.t }); }
  return r;
}

/** consecutive meters of one side made places @param {{ s: number, side: number, [k: string]: any }[]} L */
function places(L) {
  L.sort((a, b) => (a.what < b.what ? -1 : a.what > b.what ? 1 : a.side - b.side || a.s - b.s));
  const r = [];
  for (const q of L) { const l = r.at(-1); if (l && l.side === q.side && l.what === q.what && q.s - l.to <= 8) { l.to = q.s; l.n++; if ((q.deep ?? 0) > (l.deep ?? 0)) Object.assign(l, { deep: q.deep, t: q.t }); } else r.push({ ...q, from: q.s, to: q.s, n: 1 }); }
  return r;
}

/** where a rope swings to and fro: 15 degrees or more one way and as much back within 6 m @param {import('../js/render/ropes.js').Ropes} R */
export function kinks(R) {
  /** @type {{ s: number, side: number, what: string, deep: number }[]} */ const out = [];
  /** @type {number[][]} */ let P = [];
  const Q = (PTS + 1) * 3, line = (/** @type {number} */ side) => {
    // a point every half meter, and which way it goes over the next meter
    /** @type {number[][]} */ const E = [];
    let been = 0;
    for (let k = 1; k < P.length; k++) {
      const [ax, ay, s] = P[k - 1], [bx, by] = P[k], d = Math.hypot(bx - ax, by - ay);
      for (; E.length * 0.5 <= been + d; ) { const f = (E.length * 0.5 - been) / (d || 1); E.push([ax + (bx - ax) * f, ay + (by - ay) * f, s]); }
      been += d;
    }
    const H = E.slice(0, -2).map(([x, y], k) => Math.atan2(E[k + 2][1] - y, E[k + 2][0] - x)), T = H.slice(1).map((h, k) => Math.atan2(Math.sin(h - H[k]), Math.cos(h - H[k])) * 57.3);
    for (let k = 0, last = -99; k < T.length; k++) {
      const W = T.slice(k, k + 12), l = W.reduce((a, t) => a + Math.max(0, t), 0), w = Math.min(l, l - W.reduce((a, t) => a + t, 0)), had = out[out.length - 1];
      if (w <= 15) continue;
      if (k - last > 20) out.push({ s: E[Math.min(E.length - 1, k + 6)][2], side, what: 'kink', deep: w }); else had.deep = Math.max(had.deep, w);
      last = k;
    }
  };
  for (let i = 0; i < R.n; i++) {
    for (let c = P.length ? 1 : 0; c <= PTS; c++) P.push([R.P[i * Q + c * 3], R.P[i * Q + c * 3 + 1], R.S[i * 2] + ((R.S[i * 2 + 1] - R.S[i * 2]) * c) / PTS]);
    if (R.last[i]) { line(R.side[i]); P = []; }
  }
  return out;
}

/** @param {any} v the view of a race (structures.mjs viewOf) */
export function ropesOf(v) {
  const tr = v.sc.track, D = tr.D, W = pathOf(v), ropeTo = v.scn.barrierFrom(), mtsac = v.sc.course.id === 'mtsac', t0 = performance.now();
  const R = v.ropes = drive(ropeSteps(v, ropeTo)), ms = performance.now() - t0;
  Object.assign(v, { glv: {}, _fanI: [], _fanTh: v.sc.theme });
  const bridges = tr.features.filter((/** @type {any} */ f) => f.type === 'bridge');
  const onBridge = (/** @type {number} */ s) => bridges.some((/** @type {any} */ f) => Math.abs(s - f.at) < (f.len ?? 20) / 2 + 3);
  const I = (/** @type {number} */ s) => (Math.min(D, Math.round(s)) + BACK) * 6;
  /** whether the pass at t is another than the one at s @param {number} s @param {number} t */
  const other = (s, t) => Math.abs(s - t) >= 2 * Math.max(W.P[I(s) + 4], W.P[I(t) + 4]) + 12;
  /** how it lies to it: across, beside, or the same way on another lap @param {number} s @param {number} t */
  const lie = (s, t) => { const P = W.P, i = I(s), j = I(t), c = P[i + 2] * P[j + 2] + P[i + 3] * P[j + 3];
    return Math.hypot(P[i] - P[j], P[i + 1] - P[j + 1]) < 1.5 && Math.abs(c) > 0.95 ? 'lap' : Math.abs(c) < 0.7 ? 'cross' : 'beside'; };
  const over = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ s, /** @type {number} */ more, from = -99) => passes(W, x, y).filter((q) => q.deep > more && q.t > from && other(s, q.t)).sort((a, c) => c.deep - a.deep)[0];
  const inWay = [], gaps = [], fans = [], fence = [], cells = new Map(), Q = (PTS + 1) * 3;
  for (let i = 0; i < R.n; i++) for (let c = 0; c <= PTS; c++) {
    // (the later ones go up once everyone is 3 m past there: ropesUp in chase.js)
    const o = i * Q + c * 3, x = R.P[o], y = R.P[o + 1], s = R.S[i * 2] + ((R.S[i * 2 + 1] - R.S[i * 2]) * c) / PTS, side = R.side[i], q = over(x, y, s, EDGE, i < R.n0 ? -99 : R.after + 3);
    if (q) inWay.push({ s, side, what: `${c % PTS ? 'rope' : 'stake'} ${lie(s, q.t)}`, t: q.t, deep: q.deep });
    const k = `${Math.floor(x / 4)}|${Math.floor(y / 4)}`, l = cells.get(k); if (l) l.push([x, y]); else cells.set(k, [[x, y]]);
  }
  const bars = R.bars.flatMap((b) => [0, 0.25, 0.5, 0.75, 1].map((f) => ({ b, x: b.at[0] + (b.at[2] - b.at[0]) * f, y: b.at[1] + (b.at[3] - b.at[1]) * f })));
  /** how many of its meters have a rope along them too */ let both = 0;
  for (const { x, y } of bars) { let d = 9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cells.get(`${Math.floor(x / 4) + i}|${Math.floor(y / 4) + j}`) ?? []) d = Math.min(d, Math.hypot(q[0] - x, q[1] - y)); if (d < 1.4) both += 0.5; }
  for (const { x, y } of bars) { const k = `${Math.floor(x / 4)}|${Math.floor(y / 4)}`, l = cells.get(k); if (l) l.push([x, y]); else cells.set(k, [[x, y]]); }
  const roped = (/** @type {number} */ x, /** @type {number} */ y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cells.get(`${Math.floor(x / 4) + i}|${Math.floor(y / 4) + j}`) ?? []) if (Math.hypot(q[0] - x, q[1] - y) < 2.5) return true; return false; };
  /** the start's own rope within 8 m, where the way runs over the start's ground */
  const start = (/** @type {number} */ x, /** @type {number} */ y) => { for (let i = 0; i < R.n0 * (PTS + 1) * 3; i += 6) if (Math.abs(R.P[i] - x) < 9 && Math.hypot(R.P[i] - x, R.P[i + 1] - y) < 9) return true; return false; };
  /** whether the way bends so hard there that its inner edge hardly moves on, or folds back (the rope goes straight past) */
  const folds = (/** @type {number} */ s, /** @type {number} */ side) => { const a = v.at(s), [x0, y0] = v.side(v.at(s - 1), side * v.hw(s - 1)), [x1, y1] = v.side(v.at(s + 1), side * v.hw(s + 1)); return (x1 - x0) * a.tx + (y1 - y0) * a.ty < 1; };
  // each side of each meter: roped, or why not
  /** @type {Record<string, number>} */ const why = {};
  for (let s = 0; s < ropeTo - 2; s += 2) for (const side of [-1, 1]) {
    const [x, y] = v.side(v.at(s), side * v.hw(s)), r = roped(x, y) ? 'roped' : tr.terr[tr.idx(s)] === 'track' || ownTrack(v, x, y) ? 'track' : mtsac && !mtsacRoped(tr, s, side) ? 'fence' : onBridge(s) ? 'bridge'
      : [0, -2, 2].some((d) => v.one?.[Math.max(0, Math.min(D, s + d)) * 2 + (side > 0 ? 1 : 0)]) ? 'one trail with the leg beside it' : s > R.after && passes(W, x, y).some((q) => q.t <= R.after + 2 && lie(s, q.t) !== 'cross') ? 'in the start\'s own ropes'
      : passes(W, x, y, 1).some((q) => other(s, q.t) && (s <= R.after || q.t > R.after || lie(s, q.t) === 'cross')) ? 'another way' : folds(s, side) ? 'inside a hairpin' : s > R.after && passes(W, x, y).some((q) => q.t <= R.after) && start(x, y) ? 'the start\'s rope by it' : '';
    if (r) why[r] = (why[r] ?? 0) + 2; else gaps.push({ s, side, what: 'gap' });
  }
  // each end of each rope: at another's, at the edge of another stretch, at a fence, a track, a bridge, a building or water, or at the start or the run-in's barriers
  const loose = [];
  for (let i = 0; i < R.n; i++) for (const e of [0, 1]) if (e ? R.last[i] : !i || R.last[i - 1]) {
    const o = i * Q + e * PTS * 3, x = R.P[o], y = R.P[o + 1], s = R.S[i * 2 + e], side = R.side[i];
    let by = s < 3 || s > ropeTo - 4 || onBridge(s) || passes(W, x, y, 1.6).some((q) => other(s, q.t));
    // (or a step further on: the flat end of the start's ground, or the finish)
    for (let q = 1; q <= 2 && !by; q++) { const t = Math.max(0, Math.min(D, s + (e ? q : -q))), [ex, ey] = v.side(v.at(t), side * v.hw(t)); by = passes(W, ex, ey, 0).some((k) => other(s, k.t)); }
    for (let j = 0; j < R.n && !by; j++) if (Math.abs(j - i) > 1 || (e ? j > i : j < i)) for (let c = 0; c <= PTS; c++) { const p = j * Q + c * 3; if (Math.hypot(R.P[p] - x, R.P[p + 1] - y) < 2.5) by = true; }
    by ||= bars.some((b) => Math.hypot(b.x - x, b.y - y) < 0.3);
    for (let q = s - 4; q <= s + 4 && !by; q++) { const [ex, ey] = v.side(v.at(q), side * v.hw(q)); by = tr.terr[tr.idx(Math.max(0, Math.min(D, Math.round(q))))] === 'track' || ownTrack(v, ex, ey) || (mtsac && !mtsacRoped(tr, q, side)) || v.builtAt(ex, ey) || v.wetAt(ex, ey, 1); }
    if (!by) loose.push({ s, side, what: `end${i < R.n0 ? '' : ' late'}` });
  }
  for (let mm = 0; mm < D; mm++) for (const i of [v._fanI[mm] ?? (() => { /** @type {any[]} */ const L = []; v.fanAt(L, mm, bridges); return L[0]; })(), ...v.scn.crowdAt(mm)]) {
    if (!i) continue;
    const [x, y] = v.side(v.at(i.s), i.side * (v.hw(i.s) + i.off)), q = passes(W, x, y).find((p) => p.deep > 0.1);
    if (q) fans.push({ s: mm, side: i.side, what: 'fan', t: q.t, deep: q.deep });
  }
  // the run-in's barriers: there all race, or (late) from when the field is off the start's ground
  for (const { b, x, y } of bars) { const q = passes(W, x, y).find((p) => p.deep > EDGE && (!b.late || p.t > R.after + 3)); if (q) fence.push({ s: b.m, side: b.side, what: 'barrier', t: q.t, deep: q.deep }); }
  // trees, bushes, and what is built
  /** @type {any[]} */ const things = [], trees = new Set([...(v.aTrees?.values() ?? [])].flat().concat((v.buckets ?? []).flat()));
  for (const t of trees) { const shrub = !!t.L?.shrub, q = passes(W, t.x, t.y).find((p) => p.deep > (shrub ? 0.3 : 0.1)); if (q) things.push({ s: q.t, side: 0, what: shrub ? 'bush' : 'tree', deep: q.deep }); }
  for (const t of v.scn.dayThings()) { const q = passes(W, t.x, t.y, 1.5)[0]; if (q) things.push({ s: q.t, side: 0, what: t.kind, deep: q.deep }); }
  for (let k = 1000; k < D; k += 1000) { const [sd, o, late] = v.kmPlace(k), [x, y] = v.side(v.at(k), sd * (v.hw(k) + o)), q = passes(W, x, y).find((p) => p.deep > EDGE && !(late && p.t <= R.after + 3)); if (q) things.push({ s: k, side: sd, what: 'km board', deep: q?.deep ?? o, t: q?.t }); }
  return { D, ms, n: R.n, late: R.n - R.n0, both, kinks: kinks(R), inWay: places(inWay), gaps: places(gaps), loose, fans: places(fans), fence: places(fence), things, why };
}
const drive = (/** @type {Generator<void, any>} */ g) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };

/** every distance a course is raced over, and who runs it @param {any} c @returns {[number, string][]} */
export const distances = (c) => { const M = new Map(); for (const k of Object.keys(DIVISIONS)) { const d = raceDistance(c, /** @type {any} */ (k)); if (!M.has(d)) M.set(d, k); } return [...M]; };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const A = process.argv.slice(2), opt = (/** @type {string} */ k) => (A.includes(k) ? A[A.indexOf(k) + 1] : null), list = A.includes('--list');
  const ids = A.filter((a, i) => !a.startsWith('--') && !['--part', '--json'].includes(A[i - 1])), [pi, pn] = (opt('--part') ?? '1/1').split('/').map(Number);
  /** @type {[any, number, string][]} */
  const races = (ids.length ? ids : OPEN.map((c) => c.id)).flatMap((id) => { const [n, m] = id.split('@'), c = OPEN.find((q) => q.id === n); if (!c) throw new Error(`no course ${n}`); return distances(c).filter(([d]) => !m || d === +m).map(([d, k]) => /** @type {[any, number, string]} */ ([c, d, k])); }).filter((_, i) => i % pn === pi - 1);
  /** @type {any[]} */ const out = [];
  const K = ['kinks', 'inWay', 'gaps', 'loose', 'fans', 'fence', 'things'];
  const m = (/** @type {any[]} */ L) => L.reduce((a, q) => a + (q.what === 'gap' ? q.n * 2 : /^rope/.test(q.what) ? q.n / 2 : 0), 0);
  for (const [c, d, div] of races) {
    const r = ropesOf(await viewOf(c, { div, meters: d }));
    out.push({ id: c.id, div, ...r });
    const kinds = /** @type {Record<string, number>} */ ({}); for (const q of r.inWay) if (/^rope/.test(q.what)) kinds[q.what] = (kinds[q.what] ?? 0) + q.n / 2;
    console.log(`${c.id}@${d}: ${K.map((k) => `${k} ${r[k].length}${m(r[k]) ? ` (${m(r[k])} m)` : ''}`).join(', ')} | ${r.n} lengths (${r.late} later) in ${r.ms.toFixed(0)} ms | ${JSON.stringify(kinds)} | ${JSON.stringify(r.why)}`);
    if (list) for (const k of K) for (const q of r[k]) console.log(`   ${k} ${q.what} ${q.from ?? q.s}-${q.to ?? q.s} side ${q.side}${q.t != null ? ` in the way at ${q.t}` : ''}${q.deep != null ? `, ${q.deep.toFixed(1)} m in` : ''}`);
  }
  console.log(`${out.length} races: ${K.map((k) => `${k} ${out.reduce((a, r) => a + r[k].length, 0)} places on ${new Set(out.filter((r) => r[k].length).map((r) => r.id)).size} courses, ${out.reduce((a, r) => a + m(r[k]), 0)} m`).join('; ')}`);
  const j = opt('--json'); if (j) writeFileSync(j, JSON.stringify(out));
}
