// Closed solids: everything built that stands on a course (js/render/structures.js, chaseRoads.js) is made of these,
// so it has every side it should: a shape swept or raised from its real footprint comes with its ends, its back and its
// top, each face wound outward. No drawing here and nothing of the page's: numbers in, a mesh's corners out
// (chaseGL.js: position, color, texture weights (none: plain color), normal, 13 floats).

/** @typedef {[number, number, number]} P3 */
/** @typedef {{ p: P3[], c: number[], fine: boolean, n: P3, decal: boolean }} Face p: its corners, counterclockwise from outside; fine:
 * only drawn near the lens; n: its outward normal; decal: it lies on a solid's side (a window), not one of its own */
/**
 * One structure: what it is, its faces, and for one that carries something (a bridge, a stair) its ends, each where it
 * must meet the ground or another structure. foot: the ground it covers (trees, fans and brush keep off it).
 * hung: held up by others (wires, by their poles).
 * @typedef {{ kind: string, name: string, hung?: boolean, faces: Face[], ends: { p: P3, to: string, r?: number }[], foot: [number, number][][], posts?: { c: number[][], up: number, end: boolean }[], panes?: import('./panes.js').Panes[], sun?: SunIn, close?: Face[] }} Structure close: what of it is only drawn from near by (chaseGL.js)
 * @typedef {{ faces: Face[], L: Float32Array, N: number, W: number }} SunIn the sun that comes into a barn: on what it falls, and how much of a runner is in it, by where they are (barn.js)
 */
/** @typedef {string | ((k: number) => string)} Col a color, or one for each side of a loft */

/** the colors read so far (a stand's crowd is thousands of faces in a few dozen) @type {Map<string, [number, number, number]>} */
const RGB = new Map();
/** @param {string} hex @returns {[number, number, number]} shared: not to be written to */
export function rgbOf(hex) {
  let c = RGB.get(hex);
  if (!c) { const n = parseInt(hex.slice(1), 16); RGB.set(hex, (c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255])); }
  return c;
}

/** a polygon's normal times twice its area (Newell's) @param {P3[]} p @returns {P3} */
export function areaNormal(p) {
  let x = 0, y = 0, z = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[j], b = p[i];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [x, y, z];
}

/**
 * A polygon cut into triangles, whatever its shape (an L or a stair's side as well as a square), by its corners' numbers,
 * three each, wound as it is. @param {P3[]} p @returns {number[]}
 */
export function triangles(p) {
  const n = p.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];
  const N = areaNormal(p), ax = Math.abs(N[0]), ay = Math.abs(N[1]), az = Math.abs(N[2]);
  // flat on the plane it is widest on, turned so it winds counterclockwise there
  const [u, w] = az >= ax && az >= ay ? [0, 1] : ax >= ay ? [1, 2] : [2, 0], sg = Math.sign(az >= ax && az >= ay ? N[2] : ax >= ay ? N[0] : N[1]) || 1;
  const cross = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c) =>
    sg * ((p[b][u] - p[a][u]) * (p[c][w] - p[a][w]) - (p[b][w] - p[a][w]) * (p[c][u] - p[a][u]));
  const L = Array.from({ length: n }, (_, i) => i), out = [];
  while (L.length > 3) {
    const m = L.length;
    let cut = -1;
    for (let i = 0; i < m && cut < 0; i++) {
      const a = L[(i + m - 1) % m], b = L[i], c = L[(i + 1) % m], k = cross(a, b, c);
      if (k < 0) continue; // a hollow corner
      if (k > 1e-12 && L.some((q) => q !== a && q !== b && q !== c && cross(a, b, q) >= -1e-12 && cross(b, c, q) >= -1e-12 && cross(c, a, q) >= -1e-12
          && !same(p[q], p[a]) && !same(p[q], p[b]) && !same(p[q], p[c]))) continue; // another corner inside it
      cut = i;
    }
    if (cut < 0) cut = 0;
    const a = L[(cut + m - 1) % m], b = L[cut], c = L[(cut + 1) % m];
    if (cross(a, b, c) > 1e-12) out.push(a, b, c);
    L.splice(cut, 1);
  }
  out.push(L[0], L[1], L[2]);
  return out;
}
/** @param {P3} a @param {P3} b */
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;

/** Structures, made one after another: start one (begin), then its solids. */
export class Solids {
  constructor() {
    /** @type {Structure[]} */ this.list = [];
    /** @type {Structure} */ this.cur = { kind: '', name: '', faces: [], ends: [], foot: [] };
  }
  /** a new structure: all made after is part of it @param {string} kind @param {string} name @returns {Structure} */
  begin(kind, name) {
    this.cur = { kind, name, faces: [], ends: [], foot: [] };
    this.list.push(this.cur);
    return this.cur;
  }
  /** a face, wound as given (what lies on a solid's side: a window, a stripe) @param {P3[]} p @param {string | number[]} col
   * @param {boolean} [fine] @param {boolean} [decal] */
  face(p, col, fine = false, decal = true) {
    const n = areaNormal(p), d = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    if (d < 1e-7) return;
    this.cur.faces.push({ p, c: typeof col === 'string' ? rgbOf(col) : col, fine, n: [n[0] / d, n[1] / d, n[2] / d], decal });
  }
  /**
   * A solid through a row of rings, each the same number of corners around: its sides from ring to ring and a cap at
   * each end, all wound outward whichever way the rings were given.
   * @param {P3[][]} R @param {Col} col a color, or each side's by its number around the ring @param {{ cap?: string, fine?: boolean, bare?: number }} [o]
   *   bare: ends left without a cap, being out of sight in the ground or in another solid: 1 the first, 2 both
   */
  loft(R, col, { cap, fine = false, bare = 0 } = {}) {
    const n = R[0].length, /** @type {[P3[], string][]} */ F = [], of = typeof col === 'string' ? () => col : col;
    for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < n; k++) {
      const a = R[i][k], b = R[i][(k + 1) % n], c = R[i + 1][(k + 1) % n], d = R[i + 1][k];
      const q = same(a, b) || same(b, c) || same(c, d) || same(d, a) ? [a, b, c, d].filter((p, j, L) => !same(p, L[(j + 1) % 4])) : [a, b, c, d];
      if (q.length < 3) continue;
      // (four corners not in one plane: two triangles, so each is drawn and lit as it lies)
      if (q.length === 4) {
        const m = areaNormal(q), l = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]) || 1, e = Math.abs((c[0] - a[0]) * m[0] + (c[1] - a[1]) * m[1] + (c[2] - a[2]) * m[2]) / l
          + Math.abs((d[0] - b[0]) * m[0] + (d[1] - b[1]) * m[1] + (d[2] - b[2]) * m[2]) / l + Math.abs((b[0] - a[0]) * m[0] + (b[1] - a[1]) * m[1] + (b[2] - a[2]) * m[2]) / l;
        if (e > 0.01) { F.push([[a, b, c], of(k)], [[a, c, d], of(k)]); continue; }
      }
      F.push([/** @type {P3[]} */ (q), of(k)]);
    }
    const capC = cap ?? of(0);
    F.push([R[0].slice().reverse(), capC], [R[R.length - 1], capC]);
    // wound outward: a solid's volume by its faces is positive
    const o = R[0][0];
    let vol = 0;
    for (const [p] of F) for (let k = 1; k + 1 < p.length; k++) {
      const a = p[0], b = p[k], c = p[k + 1], ax = a[0] - o[0], ay = a[1] - o[1], az = a[2] - o[2];
      const bx = b[0] - o[0], by = b[1] - o[1], bz = b[2] - o[2], cx = c[0] - o[0], cy = c[1] - o[1], cz = c[2] - o[2];
      vol += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (bare) F.splice(F.length - 2, bare);
    for (const [p, c] of F) this.face(vol < 0 ? p.slice().reverse() : p, c, fine, false);
  }
  /**
   * A footprint raised from z0, in the ground (so with no floor: see loft's bare), to z1 (z0 each corner's own, or one for all). @param {number[][]} foot
   * @param {number | number[]} z0 @param {number} z1 @param {string} side @param {string} [top] @param {number} [bare]
   */
  // eslint-disable-next-line max-params -- a footprint, its heights and colors
  prism(foot, z0, z1, side, top = side, bare = 1) {
    this.loft([foot.map(([x, y], i) => /** @type {P3} */ ([x, y, typeof z0 === 'number' ? z0 : z0[i]])), foot.map(([x, y]) => /** @type {P3} */ ([x, y, z1]))],
      side, { cap: top, bare });
  }
  /** a beam from a to b, w wide and h deep (h: up and down, but for an upright one) @param {P3} a @param {P3} b
   * @param {number} w @param {number} h @param {string} col @param {boolean} [fine] @param {number} [gap] a fine one's: how far apart
   * those like it stand (m), so that far off, where they can't be told apart, they are left out together (chaseGL.js uThin) */
  // eslint-disable-next-line max-params -- a beam, its size and color
  beam(a, b, w, h, col, fine = false, gap = 0) {
    const [dx, dy, dz] = sub(b, a), l = Math.hypot(dx, dy, dz);
    if (l < 1e-4) return;
    const f = Math.hypot(dx, dy), nx = f > 1e-4 * l ? -dy / f : 0, ny = f > 1e-4 * l ? dx / f : 1; // across it, level
    const ux = (ny * dz) / l, uy = (-nx * dz) / l, uz = (nx * dy - ny * dx) / l; // and square to both
    const ring = (/** @type {P3} */ p) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => {
      const x = (nx * i * w + ux * j * h) / 2, y = (ny * i * w + uy * j * h) / 2, z = (uz * j * h) / 2, q = [p[0] + x, p[1] + y, p[2] + z];
      return /** @type {P3} */ (/** @type {unknown} */ (fine ? [...q, x, y, z, gap] : q));
    });
    this.loft([ring(a), ring(b)], col, { fine });
  }
  /** a wire of an upright fence from a to b, w wide: flat in the fence, seen from both its sides, a third of what a beam takes to draw
   * @param {P3} a @param {P3} b @param {number} w @param {string} col @param {number} gap */
  wire(a, b, w, col, gap) {
    const [dx, dy, dz] = sub(b, a), f = Math.hypot(dx, dy), l = Math.hypot(f, dz); if (l < 1e-4) return;
    const x = f > 1e-4 * l ? (-dx * dz) / f / l * w / 2 : w / 2, y = f > 1e-4 * l ? (-dy * dz) / f / l * w / 2 : 0, z = (f / l) * w / 2;
    const at = (/** @type {P3} */ q, /** @type {number} */ k) => /** @type {P3} */ (/** @type {unknown} */ ([q[0] + x * k, q[1] + y * k, q[2] + z * k, x * k, y * k, z * k, gap]));
    const q = [at(a, -1), at(b, -1), at(b, 1), at(a, 1)];
    this.face(q, col, true, false); this.face(q.slice().reverse(), col, true, false);
  }
}
/** @param {P3} a @param {P3} b @returns {P3} */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** how light a face is by the way it faces, a little on top of the picture's own light: undersides in shade
 * @param {P3} n */
export const lit = (n) => (n[2] < -0.3 ? 0.62 : 0.9 + 0.1 * (n[0] * 0.5 + n[1] * 0.8) + 0.06 * Math.max(0, n[2]));

/** @typedef {{ V: Float32Array, I: Uint32Array }} Mesh */
/** The structures' faces as a mesh's corners and triangles: the fine ones, or the rest. @param {Structure[]} list
 * @param {boolean} fine @returns {Mesh} */
export function meshOf(list, fine) {
  const g = meshOfSteps(list, fine);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** two meshes as one @param {Mesh} a @param {Mesh} b @returns {Mesh} */
export function joined(a, b) {
  const V = new Float32Array(a.V.length + b.V.length), I = new Uint32Array(a.I.length + b.I.length), o = a.V.length / 13;
  V.set(a.V); V.set(b.V, a.V.length); I.set(a.I);
  for (let i = 0; i < b.I.length; i++) I[a.I.length + i] = b.I[i] + o;
  return { V, I };
}
/** meshOf, a piece at a time @param {Structure[]} list @param {boolean} fine @returns {Generator<void, Mesh>} */
export function* meshOfSteps(list, fine) {
  let nv = 0, ni = 0, o = 0, m = 0, c = 0;
  for (const s of list) for (const f of s.faces) if (f.fine === fine) { nv += f.p.length; ni += 3 * (f.p.length - 2); }
  const V = new Float32Array(nv * 13), I = new Uint32Array(ni);
  for (const s of list) for (const f of s.faces) {
    if (f.fine !== fine) continue;
    if (++c % 3000 === 0) yield;
    const b = o / 13, k = lit(f.n);
    const r = Math.min(1, f.c[0] * k), g = Math.min(1, f.c[1] * k), bl = Math.min(1, f.c[2] * k);
    for (const q of f.p) {
      V[o] = q[0]; V[o + 1] = q[1]; V[o + 2] = q[2]; V[o + 3] = r; V[o + 4] = g; V[o + 5] = bl;
      // (a beam's corner: from its middle, and its gap)
      if (q.length > 3) for (let j = 3; j < 7; j++) V[o + 3 + j] = /** @type {number[]} */ (q)[j];
      V[o + 10] = f.n[0]; V[o + 11] = f.n[1]; V[o + 12] = f.n[2];
      o += 13;
    }
    if (f.p.length === 4 && convex(f)) { I[m] = b; I[m + 1] = b + 1; I[m + 2] = b + 2; I[m + 3] = b; I[m + 4] = b + 2; I[m + 5] = b + 3; m += 6; }
    else for (const t of triangles(f.p)) I[m++] = b + t;
  }
  return { V, I: I.slice(0, m) };
}
/** @param {Face} f */
function convex({ p, n }) {
  for (let i = 0; i < 4; i++) {
    const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
    if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < -1e-9) return false;
  }
  return true;
}
