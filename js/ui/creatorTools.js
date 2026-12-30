// What the creator's tools do to a course (creatorEdit.js), worked out with no page: a stroke made into points, short laps, hills raised and
// flattened, the land painted, things in rows and bunches, and where on the land a press on the view from the ground lands.

import { clamp } from '../util.js';
import { AREAS, BUILDINGS, FENCES, HIGH, JUMPS, LAND, LIMITS, PROPS, cutsOf, fromHouse, fromShore, heightOf, lapWith, lineOf, nearestOn, placeAt, raceOf, roomAt } from '../game/ownCourse.js';

/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('../game/ownCourse.js').Line} Line */
/** the lists of the doc's that things are kept in @typedef {'trees' | 'ponds' | 'blds' | 'fences' | 'jumps' | 'props'} ThingList */

/** the edge of the land the line keeps off (m) */ export const EDGE = 40;
export const onLand = (/** @type {number} */ v, m = 0) => clamp(v, m, LAND - m);
/** @template T @param {T[]} l @param {number} i @param {T} x */
export const put = (l, i, x) => l.map((q, k) => (k === i ? x : q));

// ---------------------------------------------------------------- the line drawn in one stroke
/** the points of a path that matter: no other is further than tol from the way between them (Douglas-Peucker) @param {number[][]} P @param {number} tol @returns {number[][]} */
function fewer(P, tol) {
  if (P.length < 3) return P;
  const [a, b] = [P[0], P[P.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let worst = 0, at = 0;
  for (let i = 1; i < P.length - 1; i++) {
    const d = L < 1e-6 ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (P[i][1] - a[1]) - (b[1] - a[1]) * (P[i][0] - a[0])) / L;
    if (d > worst) { worst = d; at = i; }
  }
  return worst <= tol ? [a, b] : [...fewer(P.slice(0, at + 1), tol).slice(0, -1), ...fewer(P.slice(at), tol)];
}
/** a path's points every step meters, a shaky hand smoothed @param {number[][]} path @param {number} step */
function steady(path, step) {
  /** @type {number[][]} */ const out = [path[0]]; let left = step;
  for (let i = 1; i < path.length; i++) {
    let [x, y] = path[i - 1]; const [bx, by] = path[i];
    for (let d = Math.hypot(bx - x, by - y); d >= left && d > 0; d = Math.hypot(bx - x, by - y)) { x += ((bx - x) * left) / d; y += ((by - y) * left) / d; out.push([x, y]); left = step; }
    left -= Math.hypot(bx - x, by - y);
  }
  const end = path[path.length - 1];
  if (Math.hypot(end[0] - out[out.length - 1][0], end[1] - out[out.length - 1][1]) > 1) out.push(end);
  for (let it = 0; it < 2; it++) { const o = out.map((p) => p.slice()); for (let i = 1; i < out.length - 1; i++) for (const c of [0, 1]) out[i][c] = (o[i - 1][c] + 2 * o[i][c] + o[i + 1][c]) / 4; }
  return out;
}
/** how long a path is (m) @param {number[][]} P */
const longOf = (P) => P.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0);
/**
 * A stroke as the points of a line, no more than most of them. It closes when it ends near where it began. @param {number[][]} path x, y @param {number} [most]
 * @returns {{ pts: number[][], loop: boolean } | null} null: too short to be a line
 */
export function strokeToPoints(path, most = 30) {
  const len = path.length > 1 ? longOf(path) : 0;
  if (len < 60) return null;
  const P = steady(path, 8), a = P[0], b = P[P.length - 1], loop = len > 250 && Math.hypot(a[0] - b[0], a[1] - b[1]) < Math.max(45, len * 0.05);
  if (loop) { P.pop(); P.push([a[0], a[1]]); }
  let mid = 0; if (loop) P.forEach((p, i) => { if (Math.hypot(p[0] - a[0], p[1] - a[1]) > Math.hypot(P[mid][0] - a[0], P[mid][1] - a[1])) mid = i; });
  for (let tol = 8; ; tol *= 1.25) {
    let L = loop ? [...fewer(P.slice(0, mid + 1), tol), ...fewer(P.slice(mid), tol).slice(1, -1)] : fewer(P, tol);
    L = L.filter((p, i) => !i || Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) > 16);
    if (L.length > most) continue;
    if (loop && L.length < 4) { const n = P.length - 1; L = [0, 1, 2, 3].map((k) => P[Math.round((k * n) / 4)]); }
    return { pts: L.map((p) => [onLand(p[0], EDGE), onLand(p[1], EDGE)]), loop };
  }
}
/**
 * A stroke put into the course: a new line, or, where it starts and ends on the one there is, that stretch of it drawn again, or an open line carried on.
 * @param {OwnDoc} doc @param {number[][]} path @param {number} near how close to the line is on it (m) @returns {Partial<OwnDoc> | null}
 */
export function redrawn(doc, path, near = 30) {
  const l = lineOf(doc), n = doc.pts.length, a = path[0], b = path[path.length - 1];
  const whole = path.length > 1 && strokeToPoints(path)?.loop && longOf(path) > Math.max(400, (l?.len ?? 0) * 0.4); // (all the way around again: a new line)
  if (l && path.length > 1 && !whole) {
    const A = nearestOn(l, a[0], a[1]), B = nearestOn(l, b[0], b[1]), wide = Math.max(...path.map((p) => nearestOn(l, p[0], p[1]).off));
    if (!doc.loop && A.off < near && l.d[A.i] > l.len - near && B.off >= near) return joined(doc, path, near);
    if (A.off < near && B.off < near && wide > near * 0.7 && Math.abs(l.d[A.i] - l.d[B.i]) > 20 && longOf(path) > 60) {
      let [u, v, P] = [l.u[A.i], l.u[B.i], path];
      const ahead = ((v - u) % n + n) % n;
      if (doc.loop ? ahead > n / 2 : v < u) { [u, v] = [v, u]; P = path.slice().reverse(); } // (drawn the other way: the way it is run stays)
      const got = strokeToPoints(P, clamp(LIMITS.pts - n, 4, 24)), g = doc.pts[Math.floor(u) % n].slice(2);
      if (!got) return null;
      const kept = doc.loop ? Array.from({ length: n }, (_, i) => (Math.ceil(v) + i) % n).filter((_, i) => Math.ceil(v) + i <= Math.floor(u) + (u < v ? n : 0)).map((i) => doc.pts[i]) : null;
      const [before, after] = kept ? [kept, kept.slice(0, 1)] : [doc.pts.slice(0, Math.floor(u) + 1), doc.pts.slice(Math.ceil(v))], far = (/** @type {number[]} */ p, /** @type {number[] | undefined} */ q) => !q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 24;
      const fresh = got.pts.filter((p) => far(p, before[before.length - 1]) && far(p, after[0])).map((p) => [...p, ...g]);
      return withFin(doc, { pts: [...before, ...fresh, ...(kept ? [] : after)] });
    }
  }
  const got = strokeToPoints(path);
  return got && { pts: got.pts.map((p) => [...p, 0, 1]), loop: got.loop, fin: 0, dist: 0, ...(got.loop ? {} : { laps: 1 }), cuts: [], order: [] };
}
/** an open line carried on from its end, and closed where that comes back to its start @param {OwnDoc} doc @param {number[][]} path @param {number} near @returns {Partial<OwnDoc> | null} */
function joined(doc, path, near) {
  const got = strokeToPoints(path, clamp(LIMITS.pts - doc.pts.length, 2, 30)), end = doc.pts[doc.pts.length - 1], first = doc.pts[0];
  if (!got) return null;
  const pts = got.pts.filter((p) => Math.hypot(p[0] - end[0], p[1] - end[1]) > 24), last = pts[pts.length - 1], loop = !!last && doc.pts.length + pts.length > 3 && Math.hypot(last[0] - first[0], last[1] - first[1]) < near * 1.5;
  if (loop) pts.pop();
  return { pts: [...doc.pts, ...pts.map((p) => [...p, end[2], end[3]])], loop, ...(loop ? { fin: 0, laps: 1 } : {}) };
}
/** other points, the finish where it was on the land @param {OwnDoc} doc @param {{ pts: number[][] }} d @returns {Partial<OwnDoc>} */
function withFin(doc, d) {
  const l = lineOf(doc), m = lineOf({ ...doc, ...d });
  if (!doc.loop || !l || !m) return d;
  const at = l.u.findIndex((u) => u >= doc.fin), i = Math.max(0, at);
  return { ...d, fin: m.u[nearestOn(m, l.X[i], l.Y[i]).i] };
}

// ---------------------------------------------------------------- laps
/** what each way around is called: Long for the whole line, Short for one that saves some of it @param {OwnDoc} doc @returns {string[]} */
export function lapNames(doc) {
  /** @type {Record<string, number>} */ const n = {};
  const names = cutsOf(doc).map((c) => (c && c.len > c.b - c.a + 1 ? 'Longer' : 'Short'));
  return ['Long', ...names.map((t) => { n[t] = (n[t] ?? 0) + 1; return names.filter((x) => x === t).length > 1 ? `${t} ${n[t]}` : t; })];
}
/** how long a lap each way is (m) @param {OwnDoc} doc @returns {number[]} */
export const lapLengths = (doc) => { const l = lineOf(doc), lap = l ? Math.round(l.len) : 0; return [lap, ...cutsOf(doc).map((c) => lapWith(lap, c))]; };
/** the race's laps, first to last, as a list that can be changed @param {OwnDoc} doc @returns {number[]} */
export const lapList = (doc) => (doc.order.length ? doc.order : Array.from({ length: Math.max(1, Math.round(raceOf(doc)?.laps ?? 1)) }, () => 0));
/** in words: 1 short, 2 long @param {OwnDoc} doc */
export function lapsSaid(doc) {
  const names = lapNames(doc), /** @type {Map<number, number>} */ n = new Map();
  for (const k of lapList(doc)) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].map(([k, c]) => `${c} ${names[k].toLowerCase()}`).join(', ');
}
/** the laps put down as l @param {number[]} l @returns {Partial<OwnDoc>} */
export const withLaps = (l) => ({ order: l.some((k) => k) ? l : [], laps: l.length, dist: 0 });
/** a short way drawn: kept, and the first lap run that way @param {OwnDoc} doc @param {number[][]} P its points, both ends on the line @returns {Partial<OwnDoc> | null} null: it comes to nothing */
export function withCut(doc, P) {
  const l = lineOf(doc); if (!l || P.length < 2 || doc.cuts.length >= LIMITS.cuts) return null;
  const i = nearestOn(l, P[0][0], P[0][1]).i, cuts = [...doc.cuts, [l.terr[i], 1, ...P.flat()]], made = cutsOf({ ...doc, cuts });
  if (!made[made.length - 1]) return null;
  const was = lapList(doc), laps = was.length > 1 ? [cuts.length, ...was.slice(1)] : [cuts.length, 0];
  return { cuts, ...withLaps(laps) };
}
/** a place on the line nearest to one, if it is near enough @param {OwnDoc} doc @param {number} x @param {number} y @param {number} near @returns {[number, number] | null} */
export function snap(doc, x, y, near) { const l = lineOf(doc); if (!l) return null; const { i, off } = nearestOn(l, x, y); return off > near ? null : [l.X[i], l.Y[i]]; }

/** how high the line is all the way of a lap, every 10 m or so, and how much it goes up in the whole race @param {OwnDoc} doc */
export function climbOf(doc) {
  const l = lineOf(doc), r = raceOf(doc);
  if (!l || !r) return { Z: /** @type {number[]} */ ([]), up: 0 };
  const z = heightOf(doc), n = clamp(Math.round(l.len / 10), 20, 600), Z = Array.from({ length: n + 1 }, (_, i) => { const [x, y] = placeAt(l, l.loop && i === n ? 0 : (i / n) * l.len); return z(x, y); });
  const gain = (/** @type {number[]} */ H) => { let up = 0; for (let i = 1; i < H.length; i++) up += Math.max(0, H[i] - H[i - 1]); return up; };
  if (!r.way) return { Z, up: Math.round(gain(Z) * r.laps) };
  // (laps that go different ways: each stretch of them, one after another)
  const cuts = cutsOf(doc), /** @type {number[]} */ H = [];
  for (const w of r.way) {
    if (typeof w === 'number') { const c = cuts[-1 - w]; if (c) for (let i = 0; i < c.X.length; i += 5) H.push(z(c.X[i], c.Y[i])); continue; }
    for (let m = w[0]; m < w[1]; m += 10) { const [x, y] = placeAt(l, r.finish + (m / r.lap) * l.len); H.push(z(x, y)); }
  }
  return { Z, up: Math.round(gain(H)) };
}

// ---------------------------------------------------------------- the land
/** The land raised (up above 0) or lowered under a brush: the hill there already grows, or one is laid. @param {number[][]} hills @param {number} x @param {number} y @param {number} r
 * @param {number} dir 1 or -1 @returns {number[][] | null} null: as many as there can be */
export function raised(hills, x, y, r, dir) { // eslint-disable-line max-params -- a brush: where, how big, which way
  const i = hills.findIndex((h) => Math.hypot(h[0] - x, h[1] - y) < r * 0.45 && Math.abs(h[2] - r) < r * 0.35), by = dir * Math.max(1, Math.round((r * HIGH) / 9));
  if (i < 0) return hills.length >= LIMITS.hills ? null : [...hills, [Math.round(x), Math.round(y), r, by]];
  const [hx, hy, R, h] = hills[i], top = Math.round(R * HIGH), to = clamp(h + by, -top, top);
  return to === h ? hills : to ? put(hills, i, [hx, hy, R, to]) : hills.filter((_, k) => k !== i);
}
/** hills and hollows brought down toward the land by itself @param {number[][]} hills @param {number} x @param {number} y @param {number} r */
export const flattened = (hills, x, y, r) => hills.flatMap((h) => {
  if (Math.hypot(h[0] - x, h[1] - y) > Math.max(r, h[2] * 0.4)) return [h];
  const to = Math.trunc(h[3] * 0.75);
  return Math.abs(to) < 2 ? [] : [[h[0], h[1], h[2], to]];
});
/** the land painted: what the new ground hides is taken off the list @param {number[][]} areas @param {number} x @param {number} y @param {number} r @param {number} k which (AREAS)
 * @returns {number[][] | null} null: as many as there can be */
export function painted(areas, x, y, r, k) { // eslint-disable-line max-params -- a brush: where, how big, what with
  const top = areas.findLast((a) => Math.hypot(a[0] - x, a[1] - y) < a[2]);
  if (top?.[3] === k && Math.hypot(top[0] - x, top[1] - y) < Math.max(4, Math.min(top[2], r) * 0.5) && top[2] >= r * 0.8) return areas;
  const left = areas.filter((a) => Math.hypot(a[0] - x, a[1] - y) + a[2] > r);
  return left.length >= LIMITS.areas ? null : [...left, [Math.round(x), Math.round(y), r, k]];
}
/** what the brush covers taken away: painted ground, or woods @param {number[][]} l @param {number} x @param {number} y @param {number} r */
export const wiped = (l, x, y, r) => { const left = l.filter((a) => Math.hypot(a[0] - x, a[1] - y) > r + a[2] * 0.3); return left.length === l.length ? l : left; };

// ---------------------------------------------------------------- what stands on it
/** what can be put down, in its sets: [its set, what that is called, its things], each thing by its list's letter and its number there
 * @type {[string, string, [string, string][]][]} */
export const SETS = [
  ['jump', 'Jumps', JUMPS.map((j, i) => [`j${i}`, j.label])],
  ...(/** @type {[('race' | 'farm' | 'park'), string][]} */ ([['race', 'Race day'], ['farm', 'Farm'], ['park', 'Park']])).map(([k, t]) => /** @type {[string, string, [string, string][]]} */ ([k, t, PROPS.flatMap((p, i) => (p.set === k ? [/** @type {[string, string]} */ ([`p${i}`, p.label])] : []))])),
  ['built', 'Buildings', BUILDINGS.map((b, i) => [`b${i}`, b.label])], ['fence', 'Fences', FENCES.map((f, i) => [`f${i}`, f.label])], ['wild', 'Trees and water', [['t0', 'Tree'], ['w0', 'Pond']]],
];
/** @type {Record<string, ThingList>} */ const LISTS = { j: 'jumps', p: 'props', b: 'blds', f: 'fences', t: 'trees', w: 'ponds' };
/** which list a thing goes in, and its number @param {string} t @returns {{ k: ThingList, n: number }} */
export const listOf = (t) => ({ k: LISTS[t[0]], n: Number(t.slice(1)) });
/** what one put down is called @param {OwnDoc} doc @param {string} k @param {number} i */
export function calledOf(doc, k, i) {
  const o = /** @type {any} */ (doc)[k]?.[i];
  if (!o) return '';
  return k === 'blds' ? BUILDINGS[o[2]].label : k === 'props' ? PROPS[o[2]].label : k === 'jumps' ? JUMPS[o[2]].label : k === 'fences' ? FENCES[o[4]].label : k === 'trees' ? 'Tree' : k === 'ponds' ? 'Pond' : k === 'names' ? o[2] : k === 'areas' ? AREAS[o[3]].label : k === 'hills' ? (o[3] < 0 ? 'Hollow' : 'Hill') : '';
}
/** how far from its middle one reaches (m) @param {ThingList} k @param {number} n */
export const reachOf = (k, n) => (k === 'props' ? PROPS[n].r : k === 'blds' ? Math.hypot(BUILDINGS[n].w, BUILDINGS[n].d) / 2 : k === 'trees' ? 3 : k === 'jumps' ? 4 : 10);
/** how far apart they stand in a row (m) @param {ThingList} k @param {number} n */
export const gapOf = (k, n) => (k === 'trees' ? 9 : k === 'blds' ? BUILDINGS[n].w + 6 : Math.max(3, reachOf(k, n) * 2.2));
/** which way one is put down: along the line where that is near, or as said (degrees) @param {OwnDoc} doc @param {number} x @param {number} y @param {number} [or] */
export function facing(doc, x, y, or = 0) {
  const l = lineOf(doc); if (!l) return or;
  const { i, off } = nearestOn(l, x, y), a = Math.max(0, i - 3), b = Math.min(l.n - 1, i + 3);
  return off > 60 ? or : wayDeg(l.X[b] - l.X[a], l.Y[b] - l.Y[a]);
}
const wayDeg = (/** @type {number} */ dx, /** @type {number} */ dy) => (Math.round((Math.atan2(dy, dx) * 180) / Math.PI) + 360) % 360;
/** on the running line, a short way's too, with room to spare @param {OwnDoc} doc @param {ThingList} k @param {number[]} o as its list has it */
export function inWay(doc, k, o) {
  if (k === 'jumps' || k === 'fences') return false;
  const l = lineOf(doc), r = k === 'trees' ? 3 : k === 'props' ? PROPS[o[2]].r * 0.7 + 1 : 4, off = (/** @type {number} */ x, /** @type {number} */ y) => (k === 'ponds' ? fromShore(o, x, y) : k === 'blds' ? fromHouse(o, x, y) : Math.hypot(o[0] - x, o[1] - y));
  if (!l) return false;
  // (what stands keeps off the wide start too, where it would be left out on race day; fans are kept behind its ropes)
  const R = k === 'props' && PROPS[o[2]].k === 'fans' ? null : raceOf(doc);
  for (let i = 0; i < l.n; i += 2) if (off(l.X[i], l.Y[i]) < (R ? roomAt(l, i, R, R.lap) : l.w[i] / 2) + r) return true;
  return cutsOf(doc).some((c) => !!c && c.X.some((x, i) => i % 2 === 0 && off(x, c.Y[i]) < c.w / 2 + r));
}
/** places every gap meters along the way drawn, and which way it goes there @param {number[][]} path @param {number} gap @returns {number[][]} x, y, degrees */
export function rowAlong(path, gap) {
  /** @type {number[][]} */ const out = []; let left = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], d = Math.hypot(bx - ax, by - ay);
    if (d < 1e-6) continue;
    for (; left <= d; left += gap) out.push([ax + ((bx - ax) * left) / d, ay + ((by - ay) * left) / d, wayDeg(bx - ax, by - ay)]);
    left -= d;
  }
  return out;
}
/** Places scattered in a brush, none nearer than gap to another or to those there already. @param {number} x @param {number} y @param {number} r @param {number} gap @param {number[][]} had
 * @param {() => number} rnd 0 to 1 @returns {number[][]} x, y, degrees */
export function scatter(x, y, r, gap, had, rnd) { // eslint-disable-line max-params -- a brush: where, how big, how thick
  const want = clamp(Math.round((r * r) / (gap * gap * 1.6)), 1, 14), /** @type {number[][]} */ out = [], near = had.filter((o) => Math.hypot(o[0] - x, o[1] - y) < r + gap);
  for (let i = 0; i < want * 8 && out.length < want; i++) {
    const a = rnd() * Math.PI * 2, q = r * Math.sqrt(rnd()), p = [Math.round(x + Math.cos(a) * q), Math.round(y + Math.sin(a) * q), Math.floor(rnd() * 360)];
    if (p[0] < 0 || p[1] < 0 || p[0] > LAND || p[1] > LAND || [...near, ...out].some((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) < gap)) continue;
    out.push(p);
  }
  return out;
}
/** these places as rows of a thing's list, those on the running line left out, and no more than there is room for @param {OwnDoc} doc @param {string} thing @param {number[][]} at x, y, degrees @returns {number[][]} */
export function things(doc, thing, at) {
  const { k, n } = listOf(thing), half = k === 'blds' ? 180 : 360;
  return at.map(([x, y, a]) => { const p = [Math.round(onLand(x)), Math.round(onLand(y))]; return k === 'trees' ? p : [...p, n, facing(doc, x, y, a) % half]; }).filter((o) => !inWay(doc, k, o)).slice(0, Math.max(0, LIMITS[k] - doc[k].length));
}

// ---------------------------------------------------------------- pressed from the ground
/** Where a line of sight meets the land. @param {number[]} o from: x, y, z @param {number[]} d which way (one long) @param {(x: number, y: number) => number} land its height @param {number} [far]
 * @returns {[number, number, number] | null} null: the sky, or further than far */
export function rayToLand(o, d, land, far = 900) {
  const over = (/** @type {number} */ t) => o[2] + d[2] * t - land(o[0] + d[0] * t, o[1] + d[1] * t);
  let a = 0;
  if (over(0) <= 0) return null;
  for (let t = 0.5; t < far; t += 0.4 + t * 0.02) {
    if (over(t) > 0) { a = t; continue; }
    let b = t;
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (over(m) > 0) a = m; else b = m; }
    const x = o[0] + d[0] * b, y = o[1] + d[1] * b;
    return [x, y, land(x, y)];
  }
  return null;
}
