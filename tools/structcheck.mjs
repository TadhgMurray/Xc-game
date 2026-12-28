// What makes a structure whole, measured (tools/structures.mjs lists every course's; tests/structures.test.js holds
// them to it). A structure is its faces as they are drawn; each check says how far off it is, in meters:
//   open: length of face edges, clear of the ground, that no other face meets: the rim of an open side
//   hollow: rays from a runner's lens that hit the back of a face first (faces wound outward): seen from inside
//   float: how far over the ground its lowest part stands (each part that touches no other)
//   sunk: how far the land comes up through its top
//   cross: how far into the course's way it reaches, lower than a runner's head and a bit
//   turned: windows, doors and trim that face into the wall they lie on, so none sees them
//   ends: how far each end of what carries a path is from what it leads to
import { alongside, trackAt } from '../js/render/xcTracks.js';
import { triangles } from '../js/render/solids.js';

/** @typedef {[number, number, number]} P3 */
/** @typedef {{ p: P3[], fine?: boolean, decal?: boolean }} F */
/** @typedef {{ kind: string, name: string, faces: F[], ends?: { p: P3, to: string, r?: number }[], wound?: boolean }} S */

export const HEAD = 2.6, EYE = 2.4;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function boxOf(p) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const q of p) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], q[k]); b[k + 3] = Math.max(b[k + 3], q[k]); }
  return b;
}
const apart = (a, b, m) => a[0] > b[3] + m || b[0] > a[3] + m || a[1] > b[4] + m || b[1] > a[4] + m || a[2] > b[5] + m || b[2] > a[5] + m;

/** the squared distance from q to triangle a b c */
function triDist2(q, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), n = cross(ab, ac), nn = dot(n, n);
  if (nn > 1e-14) {
    const aq = sub(q, a), k = dot(aq, n), p = [q[0] - n[0] * k / nn, q[1] - n[1] * k / nn, q[2] - n[2] * k / nn];
    if (dot(cross(ab, sub(p, a)), n) >= 0 && dot(cross(sub(c, b), sub(p, b)), n) >= 0 && dot(cross(sub(a, c), sub(p, c)), n) >= 0) return (k * k) / nn;
  }
  let d = Infinity;
  for (const [u, w] of [[a, b], [b, c], [c, a]]) {
    const e = sub(w, u), t = Math.max(0, Math.min(1, dot(sub(q, u), e) / (dot(e, e) || 1))), r = [u[0] + e[0] * t - q[0], u[1] + e[1] * t - q[1], u[2] + e[2] * t - q[2]];
    d = Math.min(d, dot(r, r));
  }
  return d;
}
/** a polygon's narrowest extent: a rail, a rope or a painted line is a line, not a side */
function narrow(p) {
  let m = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], e = sub(p[(i + 1) % p.length], a), l = Math.hypot(...e);
    if (l < 1e-6) continue;
    let far = 0;
    for (const q of p) { const c = cross(e, sub(q, a)); far = Math.max(far, Math.hypot(...c) / l); }
    m = Math.min(m, far);
  }
  return m;
}
/** faces by the 4 m cubes they touch, to find those near a point or along a ray */
class Near {
  constructor(faces) {
    this.F = faces; this.M = new Map();
    faces.forEach((f, i) => { const b = f.b; for (let x = Math.floor((b[0] - 0.3) / 4); x <= Math.floor((b[3] + 0.3) / 4); x++) for (let y = Math.floor((b[1] - 0.3) / 4); y <= Math.floor((b[4] + 0.3) / 4); y++) {
      const k = x * 100003 + y; let L = this.M.get(k); if (!L) this.M.set(k, (L = [])); L.push(i); } });
  }
  at(q) { return this.M.get(Math.floor(q[0] / 4) * 100003 + Math.floor(q[1] / 4)) ?? []; }
}

/**
 * Everything wrong with a structure. @param {S} st @param {{ land: (x: number, y: number) => number,
 *   lane: (x: number, y: number) => { off: number, z: number } | null, eyes: P3[] }} at land: the ground's height as
 *   drawn; lane: at a point on the course, how far inside its edge, and the course's height; eyes: lenses on the course
 * @returns {{ open: number, hollow: number, float: number, sunk: number, cross: number, ends: number, turned: number, at?: P3 }}
 */
export function check(st, { land, lane, eyes }) {
  const seen = new Set(), F = [];
  for (const f of st.faces) {
    if (f.p.length < 3) continue;
    const key = f.p.map((q) => q.map((v) => v.toFixed(2)).join()).sort().join('|');
    if (!st.wound && seen.has(key)) continue; // (the same side drawn from two places)
    seen.add(key);
    F.push({ p: f.p, b: boxOf(f.p), decal: !!f.decal, fine: !!f.fine, thin: narrow(f.p) < 0.3, T: triangles(f.p) });
  }
  const big = F.filter((f) => !f.fine && !f.decal), all = new Near(F), out = { open: 0, hollow: 0, float: 0, sunk: 0, cross: 0, ends: 0, turned: 0 };
  // open rims
  for (const f of big) {
    if (f.thin) continue;
    for (let i = 0; i < f.p.length; i++) {
      const a = f.p[i], b = f.p[(i + 1) % f.p.length], l = Math.hypot(...sub(b, a)), n = Math.max(2, Math.min(12, Math.round(l)));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        if (q[2] < land(q[0], q[1]) + 0.25) continue;
        if (!all.at(q).some((j) => F[j] !== f && !apart(F[j].b, [...q, ...q], 0.2) && F[j].T.some((_, m) => m % 3 === 0 &&
          triDist2(q, F[j].p[F[j].T[m]], F[j].p[F[j].T[m + 1]], F[j].p[F[j].T[m + 2]]) < 0.04))) { out.open += l / n; out.at ??= q; }
      }
    }
  }
  // parts that touch no other: each must stand on the ground
  const par = F.map((_, i) => i), root = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (const L of all.M.values()) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = root(L[i]), b = root(L[j]);
    if (a !== b && !apart(F[L[i]].b, F[L[j]].b, 0.16)) par[a] = b;
  }
  const low = new Map();
  F.forEach((f, i) => { const r = root(i); let m = low.get(r) ?? Infinity; for (const q of f.p) m = Math.min(m, q[2] - land(q[0], q[1])); low.set(r, m); });
  if (!st.hung) for (const m of low.values()) out.float = Math.max(out.float, m);
  // the land up through its top; into the course's way
  for (const f of big) {
    for (let m = 0; m < f.T.length; m += 3) {
      const [a, b, c] = [f.p[f.T[m]], f.p[f.T[m + 1]], f.p[f.T[m + 2]]], N = cross(sub(b, a), sub(c, a)), L = Math.hypot(...N), up = Math.abs(N[2]) / (L || 1) > 0.5;
      const n = Math.max(1, Math.min(24, Math.ceil(Math.max(Math.hypot(...sub(b, a)), Math.hypot(...sub(c, a)), Math.hypot(...sub(c, b))) / 1.5)));
      for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) {
        const u = i / n, w = j / n, q = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * w), g = land(q[0], q[1]);
        // (not where it comes down into the bank at its end: there the land is beside it)
        if (up && L > 2 && st.wound && N[2] > 0 && !(st.ends ?? []).some((e) => Math.hypot(e.p[0] - q[0], e.p[1] - q[1]) < (e.r ?? 12))) { if (g - q[2] > out.sunk) { out.sunk = g - q[2]; if (out.sunk > LIMIT.sunk) out.at = q; } }
        const o = lane(q[0], q[1]);
        if (o && q[2] > o.z + 0.1 && q[2] < o.z + HEAD) { if (o.off > out.cross) { out.cross = o.off; if (o.off > LIMIT.cross) out.at = q; } }
      }
    }
  }
  if (!st.wound) { // (no inside known: its highest part under the land)
    let top = -Infinity;
    for (const f of F) for (const q of f.p) top = Math.max(top, q[2] - land(q[0], q[1]));
    out.sunk = Math.max(0, -top);
  }
  for (const e of st.ends ?? []) out.ends = Math.max(out.ends, Math.abs(e.p[2] - land(e.p[0], e.p[1])));
  if (st.wound && eyes.length) out.hollow = hollow(F.filter((f) => !f.decal), eyes, land);
  if (st.wound) out.turned = turned(F, out);
  return out;
}
/** what lies on a wall and is wound the wrong way round: the wall is just before it, facing it, and not just behind it */
function turned(F, out) {
  let bad = 0;
  const W = new Near(F.filter((f) => !f.decal && !f.thin)); // (not a post or rail it stands behind)
  for (const f of F) {
    if (!f.decal) continue;
    const [a, b, c] = [f.p[f.T[0]], f.p[f.T[1]], f.p[f.T[2]]], n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n), m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
    if (l < 1e-6 || Math.abs(n[2]) > 0.9 * l) continue; // (a floor lies under what stands on it)
    const u = n.map((v) => v / l), L = W.at(m).map((j) => W.F[j]).filter((w) => !apart(w.b, [...m, ...m], 0.25));
    const wall = (/** @type {number} */ way) => L.some((w) => { for (let k = 0; k < w.T.length; k += 3) {
      const [p, q, r] = [w.p[w.T[k]], w.p[w.T[k + 1]], w.p[w.T[k + 2]]], N = cross(sub(q, p), sub(r, p)), A = Math.hypot(...N);
      if (A < 1e-9 || way * dot(N, u) > -0.8 * A) continue;
      const t = dot(sub(p, m), N) / dot(u, N) * way; // (how far off it is that way)
      if (t > 1e-4 && t < 0.25 && triDist2([0, 1, 2].map((i) => m[i] + u[i] * way * t), p, q, r) < 1e-6) return true;
    } return false; });
    if (wall(1) && !wall(-1)) { bad++; out.at ??= m; }
  }
  return bad;
}
/** rays from the lenses to the middles of its faces that meet the back of a face first, above the ground */
function hollow(F, eyes, land) {
  let bad = 0;
  /** what a ray meets first: how far along it, and whether it is the back of it @param {number[]} e @param {number[]} d */
  const first = (e, d) => {
    let best = Infinity, back = false;
    for (const f of F) {
      const ray = boxHit(f.b, e, d);
      if (!ray) continue;
      for (let m = 0; m < f.T.length; m += 3) {
        const a = f.p[f.T[m]], ab = sub(f.p[f.T[m + 1]], a), ac = sub(f.p[f.T[m + 2]], a), n = cross(ab, ac), dn = dot(d, n);
        if (Math.abs(dn) < 1e-9) continue;
        const t = dot(sub(a, e), n) / dn;
        if (t <= 1e-4 || t > best + 1e-7 || (t > best - 1e-7 && !(back && dn < 0))) continue; // (a flat thing's two sides, one on the other: the one that faces it is seen)
        const q = [e[0] + d[0] * t, e[1] + d[1] * t, e[2] + d[2] * t], r = sub(q, a), nn = dot(n, n);
        const u = dot(cross(r, ac), n) / nn, w = dot(cross(ab, r), n) / nn;
        if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
        best = t; back = dn > 0;
      }
    }
    return { best, back };
  };
  const step = Math.max(1, Math.floor(F.length / 60));
  for (const e of eyes) for (let i = 0; i < F.length; i += step) {
    const T0 = F[i], c = [0, 1, 2].map((k) => (T0.p[T0.T[0]][k] + T0.p[T0.T[1]][k] + T0.p[T0.T[2]][k]) / 3), d = sub(c, e);
    if (c[2] < land(c[0], c[1])) continue;
    const { best, back } = first(e, d);
    // (and just beside it too: a ray along the very edge of a face can miss it by a rounding)
    if (back && best < 1.001 && !first(e, [d[0] + 0.006, d[1] - 0.006, d[2] + 0.004]).back) continue;
    if (back && best < 1.001) {
      const q = [0, 1, 2].map((k) => e[k] + d[k] * best);
      if (q[2] <= land(q[0], q[1]) + 0.05) continue;
      // (not through the ground: a ray that dips under it on the way is no line of sight)
      const n = Math.ceil(Math.hypot(d[0], d[1]) * best / 0.5);
      let clear = true;
      for (let k = 1; k < n && clear; k++) { const t = (best * k) / n; if (e[2] + d[2] * t < land(e[0] + d[0] * t, e[1] + d[1] * t)) clear = false; }
      if (clear) bad++;
    }
  }
  return bad;
}
function boxHit(b, e, d) {
  let t0 = 0, t1 = 1.01;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (e[k] < b[k] - 1e-6 || e[k] > b[k + 3] + 1e-6) return false; continue; }
    let u = (b[k] - 1e-6 - e[k]) / d[k], w = (b[k + 3] + 1e-6 - e[k]) / d[k];
    if (u > w) [u, w] = [w, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, w);
    if (t0 > t1) return false;
  }
  return true;
}

/** what each measure may be before it is a fault */
export const LIMIT = { open: 1, hollow: 0, float: 0.25, sunk: 0.15, cross: 0.05, ends: 0.35, turned: 0 };
/** the faults in a check's numbers, in words @param {ReturnType<typeof check>} r */
export function faults(r) {
  const out = [];
  if (r.open > LIMIT.open) out.push(`open side (${r.open.toFixed(0)} m of bare edge)`);
  if (r.hollow > LIMIT.hollow) out.push(`seen from inside (${r.hollow} rays)`);
  if (r.float > LIMIT.float) out.push(`floats ${r.float.toFixed(1)} m`);
  if (r.sunk > LIMIT.sunk) out.push(`land ${r.sunk.toFixed(1)} m over its top`);
  if (r.cross > LIMIT.cross) out.push(`${r.cross.toFixed(1)} m into the course`);
  if (r.ends > LIMIT.ends) out.push(`an end ${r.ends.toFixed(1)} m from what it leads to`);
  if (r.turned > LIMIT.turned) out.push(`${r.turned} windows, doors or trim facing into the wall`);
  return out;
}

/** a view's ground, course and lenses as check() wants them @param {any} v @param {(x: number, y: number) => number} land */
export function placeOf(v, land) {
  const G = new Map(), { X, Y, lap } = v, C = 48; // (as far as the widest start reaches to each side)
  for (let p = 0; p < lap; p++) { const k = Math.floor(X[p] / C) * 100003 + Math.floor(Y[p] / C); let L = G.get(k); if (!L) G.set(k, (L = [])); L.push(p); }
  // (a hall's way turns in it: only what is beside a meter of it is on that meter, not what is ahead)
  const halls = v.sc.track.features?.filter((f) => f.hall).map((f) => [f.at - v.sc.track.offset, f.len ?? 0]) ?? [];
  const past = (p, x, y) => halls.some(([a, n]) => p >= a - 3 && p <= a + n + 3) && Math.abs((x - X[p]) * v.TX[p] + (y - Y[p]) * v.TY[p]) > 0.7 * (Math.hypot(v.TX[p], v.TY[p]) || 1);
  const zc = (p) => (v.zc ? v.zc[p] : land(X[p], Y[p]));
  const lane = (x, y) => {
    let best = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of G.get((Math.floor(x / C) + i) * 100003 + Math.floor(y / C) + j) ?? []) {
      const o = alongside(v, p, x, y, 0);
      if (o > 0 && !past(p, x, y) && (!best || o > best.off)) best = { off: o, z: zc(p) };
    }
    // (and on the way from one lap to the next)
    const l = v.link, w = l && { ...l, hwL: l.hw, sc: { track: { offset: v.sc.track.linkAt(0) } } };
    for (let i = 0; w && i < w.m; i++) { const o = alongside(w, i, x, y, 0); if (o > 0 && (!best || o > best.off)) best = { off: o, z: land(l.X[i], l.Y[i]) }; }
    // (and all of its running track, the part not raced too)
    if (!best && trackAt(v, x, y, -0.2)) best = { off: 1, z: land(x, y) };
    return best;
  };
  /** the lenses that may see a structure: on the course, within 160 m of it, a dozen at most */
  const eyesOf = (st) => {
    const b = boxOf(st.faces.flatMap((f) => f.p)), L = [];
    for (let p = 0; p < lap; p += 8) {
      const dx = Math.max(b[0] - X[p], 0, X[p] - b[3]), dy = Math.max(b[1] - Y[p], 0, Y[p] - b[4]), d = Math.hypot(dx, dy);
      if (d < 160) L.push([d, /** @type {P3} */ ([X[p], Y[p], zc(p) + EYE])]);
    }
    L.sort((a, c) => a[0] - c[0]);
    const near = L.slice(0, 4), rest = L.slice(4), n = Math.min(8, rest.length);
    return [...near, ...Array.from({ length: n }, (_, i) => rest[Math.floor((i * rest.length) / n)])].map((q) => q[1]);
  };
  return { land, lane, eyesOf };
}
