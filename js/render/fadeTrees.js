// A tree the lens itself is about to go through fades out, the whole of it evenly, just before the runner gets to it,
// and is there again once it is behind. One it only passes under, or beside, stays as it is: what counts is where the
// tree's own leaves and boughs are, as drawn (its wood's triangles, its leaves' pictures), against the way the lens will go. The others' mesh leaves it
// out meanwhile (chaseGL.js uGone, by the number each tree's corners carry), and it is drawn by itself after everything
// else, so what stands behind it shows through.
import { crownCards } from './crowns.js';
import { treeGeometry, treeNo } from './lidar.js';
import { BV } from './undergrowth.js';

/** a leaf or bough this near the lens is in its way, m */ const TOUCH = 0.35;
/** the lens's way is looked at this often, m */ const STEP = 0.5;
/** how far before the tree the runner is as it begins to go, and as it is gone, m (some 0.8 s of a race) */ const FROM = 5, GONE = 0.6;
/** the fewest pictures it goes in, however fast the race is run */ const LEAST = 6;
/** a stem this near a line of sight is in it, m, and the most trees gone for that at once */ const STEM = 1.6, SIGHTS = 6;
/** the most that fade at once in a race, and in all (uGone's, uGone2's four each) */ export const MOST = 4, MOST2 = 8;

/** how near a point is to a triangle of V (its corners at p, q and r), squared
 * @param {ArrayLike<number>} V @param {number} p @param {number} q @param {number} r @param {number[]} at */
export function triDist2(V, p, q, r, at) {
  // (the point nearest it, by which side of the triangle's edges it falls: Ericson, Real-Time Collision Detection 5.1.5)
  const ax = V[p], ay = V[p + 1], az = V[p + 2], bx = V[q] - ax, by = V[q + 1] - ay, bz = V[q + 2] - az, cx = V[r] - ax, cy = V[r + 1] - ay, cz = V[r + 2] - az;
  const x = at[0] - ax, y = at[1] - ay, z = at[2] - az, off = (/** @type {number} */ v, /** @type {number} */ w) => (x - bx * v - cx * w) ** 2 + (y - by * v - cy * w) ** 2 + (z - bz * v - cz * w) ** 2;
  const d1 = bx * x + by * y + bz * z, d2 = cx * x + cy * y + cz * z; if (d1 <= 0 && d2 <= 0) return off(0, 0);
  const bb = bx * bx + by * by + bz * bz, cc = cx * cx + cy * cy + cz * cz, bc = bx * cx + by * cy + bz * cz, d3 = d1 - bb, d4 = d2 - bc, d5 = d1 - bc, d6 = d2 - cc;
  if (d3 >= 0 && d4 <= d3) return off(1, 0);
  if (d6 >= 0 && d5 <= d6) return off(0, 1);
  const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return off(d1 / (d1 - d3), 0);
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return off(0, d2 / (d2 - d6));
  if (va <= 0 && d4 >= d3 && d5 >= d6) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return off(1 - w, w); }
  const k = 1 / (va + vb + vc); return off(vb * k, vc * k);
}

/** Where a way first comes within TOUCH of a tree as drawn: which of its points, or -1
 * @param {{ V: ArrayLike<number>, I: ArrayLike<number> }} g @param {number[][]} way points x, y, z in order, STEP apart */
export function meets({ V, I }, way) {
  for (const [k, at] of way.entries()) for (let i = 0; i < I.length; i += 3) if (triDist2(V, I[i] * 13, I[i + 1] * 13, I[i + 2] * 13, at) < TOUCH * TOUCH) return k;
  return -1;
}

/** The same for its leaves, each picture of them a round of leaves as wide as it is and as high (crowns.js) @param {ArrayLike<number>} R five each: its middle, half its width, half its height @param {number[][]} way */
export function brushes(R, way) {
  for (const [k, at] of way.entries()) for (let i = 0; i < R.length; i += 5) {
    const w = R[i + 3], h = R[i + 4], d = Math.hypot((at[0] - R[i]) / w, (at[1] - R[i + 1]) / w, (at[2] - R[i + 2]) / h);
    if ((d - 0.92) * Math.min(w, h) < TOUCH) return k;
  }
  return -1;
}
/** @param {Float32Array} V crowns.js corners, four to a picture */
function rounds(V) {
  const S = new Int16Array(V.buffer), R = new Float32Array((V.length / BV / 4) * 5);
  for (let o = 0, i = 0; o < V.length; o += BV * 4, i += 5) {
    let w = 0, z0 = Infinity, z1 = -Infinity;
    for (let q = 0; q < 4; q++) { const e = (o + q * BV) * 2, z = S[e + 11] / 100; w = Math.max(w, Math.abs(S[e + 10]) / 100); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    R.set([V[o], V[o + 1], V[o + 2] + (z0 + z1) / 2, Math.max(w, 0.05), Math.max((z1 - z0) / 2, 0.05)], i);
  }
  return R;
}

/** how much of a tree is left, 1 to 0, with the runner so far before it @param {number} d m @param {number} step how far a picture takes them, m */
export function left(d, step) {
  const k = Math.min(1, Math.max(0, (d - GONE) / Math.max(FROM - GONE, step * LEAST)));
  return k * k * (3 - 2 * k);
}

/** @typedef {{ t: import('./lidar.js').TreeIn, no: number, R: number, V: Float32Array, I: Uint32Array, L: Uint32Array, C: { V: Float32Array, I: Uint32Array }, R5: Float32Array, box: Float32Array, lat: number, up: number, to: number, at: number, a: number, hid?: boolean, vao: any }} Tried
 * at: the meter of the way the lens meets it, or Infinity; a: how much of it is drawn; lat, up: the lens's own way, when
 * that was worked out; to: how far along it (a number of STEPs) */
export class FadeTrees {
  /** @param {import('./lidar.js').TreeIn[]} trees those by the course @param {[number, number, number]} sun @param {[number, number, number]} bark as treeGeometry has them */
  constructor(trees, sun, bark) {
    this.trees = trees.filter((t) => !t.shrub && t.h); this.sun = sun; this.bark = bark;
    /** those near the lens now @type {Map<number, Tried>} */ this.near = new Map();
    /** where those were last looked for */ this.x = Infinity; this.y = Infinity;
    /** the lens's meter of the course, last picture @type {number | null} */ this.s = null;
    /** a tree let go of @type {(q: Tried) => void} */ this.drop = () => {};
  }
  /** the trees within some 45 m of the lens, their meshes made once each @param {number} x @param {number} y */
  round(x, y) {
    if (Math.hypot(x - this.x, y - this.y) < 8) return;
    this.x = x; this.y = y;
    const had = this.near; this.near = new Map();
    for (const t of this.trees) {
      const R = Math.max(...t.r) * 1.35 + 0.05 * t.h + 0.5 + (t.grown ? 0.12 * t.h : 0);
      if (Math.abs(t.x - x) > 45 + R || Math.abs(t.y - y) > 45 + R) continue;
      const no = treeNo(t.x, t.y) + 1, q = had.get(no);
      had.delete(no);
      this.near.set(no, q ?? /** @type {Tried} */ ({ t, no, R, V: EMPTY, I: NONE, L: NONE, C: { V: EMPTY, I: NONE }, R5: EMPTY, box: EMPTY, lat: NaN, up: NaN, to: 0, at: Infinity, a: 1, vao: null }));
    }
    for (const q of had.values()) if (q.vao) this.drop(q);
  }
  /**
   * The trees fading or gone in this picture. @param {{ s: number, back: number, lat: number, up: number, cam: { x: number, y: number }, way: (s: number) => number[], sight?: number[][] }} o
   * s: the lens's meter; back: how far behind the runner it is; lat, up: how far across the course and over it; way: where the lens is at a meter;
   * sight: the places on the course it is there to show, the nearest first (over the course before a race: a tree in front of one goes too)
   * @returns {Tried[]}
   */
  now({ s, back, lat, up, cam, way, sight }) {
    const step = this.s === null ? 0 : s - this.s, cut = this.s === null || step < -1 || step > 40;
    const first = Math.ceil(s / STEP), end = Math.ceil((s + back + Math.max(FROM, step * LEAST) + 3) / STEP);
    this.s = s; this.round(cam.x, cam.y);
    /** @type {number[][] | null} */ let pts = null;
    const out = [];
    if (sight) this.clear(cam, sight, cut);
    const u = way(s), w = way(s + 1), dx = w[0] - u[0], dy = w[1] - u[1];
    for (const q of this.near.values()) {
      const past = (q.t.x - cam.x) * dx + (q.t.y - cam.y) * dy < -q.R; // all of it behind the lens
      if (past) { q.a = 1; q.at = Infinity; q.lat = NaN; q.hid = false; continue; }
      if (q.a === 1 || cut) {
        // (from where it was looked at to already; all of it again as the lens moves over, until it begins to go)
        if (cut || !(Math.abs(q.lat - lat) < 0.2 && Math.abs(q.up - up) < 0.2)) { q.lat = lat; q.up = up; q.to = first; q.at = Infinity; }
        if (q.at === Infinity && q.to < end) { this.meet(q, pts ??= Array.from({ length: end - first }, (_, k) => way((first + k) * STEP)), first); q.to = end; }
      }
      const to = q.hid ? 0 : q.at === Infinity ? 1 : left(q.at - s - back, Math.max(0, step));
      q.a = cut ? to : Math.max(to, q.a - 1 / LEAST); // (never at once)
      if (q.a < 1) out.push(q);
    }
    return out.sort((p, q) => p.a - q.a).slice(0, sight ? MOST2 : MOST);
  }
  /** The trees between the lens and what it is there to show: gone till they are behind it @param {{ x: number, y: number, z?: number }} cam @param {number[][]} sight @param {boolean} cut it has only just come here */
  clear(cam, sight, cut) {
    let n = 0; for (const q of this.near.values()) { if (cut) q.hid = false; if (q.hid) n++; }
    const at = [cam.x, cam.y, cam.z ?? 0], by = [...this.near.values()].map((q) => ({ q, d: Math.hypot(q.t.x - at[0], q.t.y - at[1]) })).sort((a, b) => a.d - b.d);
    for (const { q, d } of by) {
      if (n >= SIGHTS) return;
      if (!q.hid && sight.some((to, k) => {
        const L = Math.hypot(to[0] - at[0], to[1] - at[1]); if (d > L + q.R || L < 1) return false;
        const ux = (to[0] - at[0]) / L, uy = (to[1] - at[1]) / L, a = (q.t.x - at[0]) * ux + (q.t.y - at[1]) * uy, off = Math.abs((q.t.x - at[0]) * uy - (q.t.y - at[1]) * ux);
        if (a > 0.5 && a < L - 1 && off < STEM) return true;
        if (k > 1 || off > q.R) return false; // (leaves: only over the stretch it is at)
        this.shape(q);
        const n = Math.ceil(L), pts = []; for (let i = 1; i < n - 1; i++) pts.push(at.map((v, j) => v + ((to[j] - v) * i) / n));
        return brushes(q.R5, pts) >= 0;
      })) { q.hid = true; n++; }
    }
  }
  /** its mesh, once @param {Tried} q */
  shape(q) { if (!q.box.length) { const g = treeGeometry([q.t], this.sun, this.bark); q.V = g.V; q.I = g.I; q.L = g.L; q.C = crownCards([q.t], treeNo); q.R5 = rounds(q.C.V); q.box = boxOf(g.V, q.R5); } }
  /** Where the lens's way meets a tree, from where it was looked at to: q.at @param {Tried} q @param {number[][]} pts its points @param {number} first the first one's number */
  meet(q, pts, first) {
    const by = pts.map((_, k) => k).filter((k) => first + k >= q.to && Math.hypot(pts[k][0] - q.t.x, pts[k][1] - q.t.y) < q.R);
    if (!by.length) return;
    this.shape(q);
    const W = by.map((j) => pts[j]), a = meets(q, W), b = brushes(q.R5, W), k = a < 0 ? b : b < 0 ? a : Math.min(a, b);
    if (k >= 0) q.at = (first + by[k]) * STEP;
  }
}
/** @param {Float32Array} V @param {Float32Array} R */
function boxOf(V, R) {
  const B = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < V.length; i += 13) for (let k = 0; k < 3; k++) { B[k] = Math.min(B[k], V[i + k]); B[k + 3] = Math.max(B[k + 3], V[i + k]); }
  for (let i = 0; i < R.length; i += 5) for (let k = 0; k < 3; k++) { const w = R[i + (k < 2 ? 3 : 4)]; B[k] = Math.min(B[k], R[i + k] - w); B[k + 3] = Math.max(B[k + 3], R[i + k] + w); }
  return B;
}
const EMPTY = new Float32Array(0), NONE = new Uint32Array(0);
