// The land's grids (chaseGL.js groundMesh, landMesh) drawn coarser far off. A grid is cut into blocks of about 64 m;
// each block is made beforehand at a few levels of detail, and drawn each frame at the coarsest whose heights stray
// from the full grid's by well under a pixel at its distance.
//
// A level is a quadtree over the block's cells: a square of the full grid's cells is drawn as two triangles where
// that strays less than the level allows from the full grid, else as its four quarters, down to single cells. Every
// square is split the way the full grid's cells are (corner (i + s, j) to (i, j + s)), so each triangle drawn is made
// of whole full-grid triangles, and how far it strays is largest at one of the full grid's corners: measured exactly.
// Where the course, a trail or a road lies on the ground (drawn a hair nearer than it, Mesh.bias), no square stands
// over the full grid at all: it would hide them.
//
// Where a square meets smaller ones (inside a block, or across to the next block at another level) the gap between
// its edge and their corners is filled (a fan of thin upright triangles in the line between them): no crack shows.
// Colors, tiles' weights and light come from the full grid where each pixel falls (the shader: GroundGL uGrid), so
// only the land's height changes, by a fraction of a pixel.

import { grown, trim } from './corners.js';

/**
 * @typedef {{ nbx: number, nby: number, bx: number[], by: number[], nx: number, kind: Int8Array, I: Uint32Array | Uint16Array,
 *   at: Int32Array, nv: Uint8Array, err: Float32Array, edge: Uint32Array, P: Float32Array }} GridLod
 * A grid's blocks (nbx by nby; bx, by: the cells they start at, and the end): kind 1 drawn at any of its levels,
 * 0 always in full (cells not on the grid's spacing), -1 none of its cells drawn. I: every block's levels' indices
 * (16 bits each, from the block's first corner: packLod);
 * per block and level (up to LV): at, first index and how many; err, how far it strays (m); edge, which corners along
 * each side it has (bits: south, north, west, east). nv: how many levels a block has. P: per block as Mesh.parts.
 */

/** how far (m) each level may stray from the full grid: the first is the full grid itself, cell by cell */
const EPS = [-1, 0.01, 0.02, 0.04, 0.08, 0.16, 0.32, 0.64, 1.28, 2.56, 5.12, 10.24];
export const LV = EPS.length;
const S = 13; // numbers a corner (chaseGL.js)

/**
 * The grid's blocks' edges, in cells: from 0, then from the first cell on the grid's spacing every B to the last
 * such, then the grid's end. @param {number} n cells @param {number} e0 @param {number} e1 its cells on the grid's
 * spacing, e0 to e1 (not counting e1) @param {number} B @returns {number[]}
 */
function cuts(n, e0, e1, B) {
  const c = [0];
  if (e0 > 0) c.push(e0);
  for (let a = e0 + B; a < e1; a += B) c.push(a);
  if (e1 > c[c.length - 1] && e1 < n) c.push(e1);
  c.push(n);
  return c;
}

/**
 * A block worked on, its numbers in arrays used over and over (a grid has a thousand blocks and more, each made at up to
 * twelve levels): its corners' heights, which of its cells are drawn, which corners something lies by, and its squares.
 */
class Work {
  /** @param {Float32Array} V @param {number} nx @param {number} ny @param {number} B a block's size (a power of two) */
  constructor(V, nx, ny, B) {
    this.V = V; this.nx = nx; this.ny = ny; this.B = B; this.W = B + 1;
    this.z = new Float64Array(this.W * this.W); this.by = new Uint8Array(this.W * this.W);
    // a square's measures, worked out once each: how far it strays from the full grid at any of its corners (e), and
    // how far over it at the corners of the cells something lies on (over); the squares of a size one after another from at[s]
    /** @type {number[]} */ this.at = [];
    let n = 0;
    for (let s = B; s >= 1; s >>= 1) { this.at[s] = n; n += (B / s) ** 2; }
    this.e = new Float64Array(n); this.over = new Float64Array(n); this.full = new Uint8Array(n); this.has = new Uint8Array(n);
    /** a level's squares, x, y, s each from the block's first cell */ this.sq = new Int32Array(B * B * 3); this.nsq = 0; this.err = 0;
    this.used = new Uint8Array(0);
    /** every level's indices so far */ this.I = new Uint32Array(1 << 16); this.n = 0;
  }
  /** a block taken up: which of its cells are drawn @param {number[]} blk A, Bq, w, h @param {(a: number, b: number) => boolean} draw */
  cells([A, Bq, w, h], draw) {
    const { B, full, at } = this;
    this.has.fill(0);
    const c = at[1];
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) full[c + y * B + x] = x < w && y < h && draw(A + x, Bq + y) ? 1 : 0;
    for (let s = 2; s <= B; s *= 2) {
      const m = B / s, k = at[s], f = at[s / 2], g = m * 2;
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
        const o = f + y * 2 * g + x * 2;
        full[k + y * m + x] = full[o] & full[o + 1] & full[o + g] & full[o + g + 1];
      }
    }
  }
  /** its corners' heights, and which something lies by (a cell round one marked, across the block's edge too: something
   * lying up to it there) @param {number[]} blk @param {Uint8Array | null} mark */
  heights([A, Bq], mark) {
    const { V, nx, ny, W, z, by } = this, cx = nx - 1, cy = mark ? mark.length / cx : 0;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const a = A + x, b = Bq + y;
      z[y * W + x] = a < nx && b < ny ? V[(b * nx + a) * S + 2] : 0;
      by[y * W + x] = mark && ((b > 0 && b <= cy && ((a > 0 && a <= cx && mark[(b - 1) * cx + a - 1]) || (a < cx && mark[(b - 1) * cx + a]))) ||
        (b < cy && ((a > 0 && a <= cx && mark[b * cx + a - 1]) || (a < cx && mark[b * cx + a])))) ? 1 : 0;
    }
  }
  /** a square's measures, into e and over at k @param {number} x @param {number} y @param {number} s @param {number} k */
  measure(x, y, s, k) {
    const { z, by, W } = this, o = y * W + x, z00 = z[o], z10 = z[o + s], z01 = z[o + s * W], z11 = z[o + s * W + s];
    const dx0 = z10 - z00, dy0 = z01 - z00, dx1 = z01 - z11, dy1 = z10 - z11;
    let e = 0, over = 0;
    for (let b = 0; b <= s; b++) {
      const w = b / s, r = o + b * W;
      for (let a = 0; a <= s; a++) {
        const u = a / s, d = (u + w <= 1 ? z00 + u * dx0 + w * dy0 : z11 + (1 - u) * dx1 + (1 - w) * dy1) - z[r + a];
        if (d > e) e = d; else if (-d > e) e = -d;
        if (d > over && by[r + a]) over = d;
      }
    }
    this.e[k] = e; this.over[k] = over; this.has[k] = 1;
  }
  /** the squares drawn at a level (eps: how far one may stray; under 0 the full grid, cell by cell), into sq, and how
   * far they stray, err @param {number} eps */
  level(eps) { this.nsq = 0; this.err = 0; this.go(0, 0, this.B, eps); }
  /** @param {number} x @param {number} y @param {number} s @param {number} eps */
  go(x, y, s, eps) {
    const k = this.at[s] + (y / s) * (this.B / s) + x / s;
    if (s === 1) { if (this.full[k]) this.put(x, y, 1); return; }
    if (eps >= 0 && this.full[k]) {
      if (!this.has[k]) this.measure(x, y, s, k);
      if (this.e[k] <= eps && this.over[k] <= 1e-4) { this.put(x, y, s); if (this.e[k] > this.err) this.err = this.e[k]; return; }
    }
    const h = s / 2;
    this.go(x, y, h, eps); this.go(x + h, y, h, eps); this.go(x, y + h, h, eps); this.go(x + h, y + h, h, eps);
  }
  /** @param {number} x @param {number} y @param {number} s */
  put(x, y, s) {
    const o = this.nsq++ * 3;
    if (o >= this.sq.length) { const q = new Int32Array(this.sq.length * 2 + 3); q.set(this.sq); this.sq = q; }
    this.sq[o] = x; this.sq[o + 1] = y; this.sq[o + 2] = s;
  }
  /** a block not on the grid's spacing: its cells drawn, one by one @param {number[]} blk A, Bq, w, h
   * @param {(a: number, b: number) => boolean} draw */
  cellsOf([A, Bq, w, h], draw) {
    this.nsq = 0; this.err = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (draw(A + x, Bq + y)) this.put(x, y, 1);
  }
  /**
   * The squares' triangles (as indices into the grid's corners), onto I: two a square, and the fillers where a square's
   * side meets smaller squares' corners inside the block; which corners along each side of the block it has into edge at
   * j. @param {number[]} blk the block's first cell, and its size in cells (A, Bq, w, h) @param {Uint32Array} edge @param {number} j
   */
  triangles([A, Bq, w, h], edge, j) {
    const { sq, nsq, nx } = this, W = w + 1, size = W * (h + 1);
    if (this.used.length < size) this.used = new Uint8Array(size); else this.used.fill(0, 0, size);
    const used = this.used;
    for (let i = 0; i < nsq * 3; i += 3) {
      const o = sq[i + 1] * W + sq[i], s = sq[i + 2];
      used[o] = used[o + s] = used[o + s * W] = used[o + s * W + s] = 1;
    }
    for (let i = 0; i < nsq * 3; i += 3) {
      const x = sq[i], y = sq[i + 1], s = sq[i + 2], p = (Bq + y) * nx + A + x, q = p + s * nx, o = y * W + x;
      // (room for the two triangles, and for a filler at every corner of its four sides)
      if (this.n + 6 + 12 * s > this.I.length) { this.I = grown(this.I, this.I.length * 2); }
      const I = this.I;
      let n = this.n;
      I[n++] = p; I[n++] = p + s; I[n++] = q; I[n++] = p + s; I[n++] = q + s; I[n++] = q;
      this.n = n;
      if (s === 1) continue;
      // its sides (not the block's own: those are filled as drawn, against the next block's level)
      if (y !== 0) this.fan(s, o, 1, p, 1);
      if (y + s !== h) this.fan(s, o + s * W, 1, q, 1);
      if (x !== 0) this.fan(s, o, W, p, nx);
      if (x + s !== w) this.fan(s, o + s, W, p + s, nx);
    }
    const bits = (/** @type {number} */ n, /** @type {number} */ o, /** @type {number} */ d) => {
      let m = 0;
      for (let t = 0; t <= n; t++) if (used[o + t * d]) m |= 1 << t;
      return m;
    };
    edge[j] = bits(w, 0, 1); edge[j + 1] = bits(w, h * W, 1); edge[j + 2] = bits(h, 0, W); edge[j + 3] = bits(h, w, W);
  }
  /**
   * Fill between a side of s cells and the corners on it in between: a fan from its first corner over them.
   * @param {number} s @param {number} o its first corner in used, d on from one to the next @param {number} d
   * @param {number} v its first corner in the grid, e on from one to the next @param {number} e
   */
  // eslint-disable-next-line max-params -- a side, both ways it is numbered
  fan(s, o, d, v, e) {
    const { used, I } = this;
    let prev = -1, n = this.n;
    for (let t = 1; t < s; t++) {
      if (!used[o + t * d]) continue;
      if (prev > 0) { I[n++] = v; I[n++] = v + prev * e; I[n++] = v + t * e; }
      prev = t;
    }
    if (prev > 0) { I[n++] = v; I[n++] = v + prev * e; I[n++] = v + s * e; }
    this.n = n;
  }
}

/**
 * A grid's blocks and every level of each (a generator: it yields between rows of blocks, so the page can breathe).
 * @param {Float32Array} V the grid's corners, nx by ny, 13 numbers each (x, y, z first)
 * @param {{ nx: number, ny: number, even: number[], draw: (a: number, b: number) => boolean, mark: Uint8Array | null,
 *   B: number, full?: boolean }} o corners across and down; even: the cells on the grid's own spacing (a0, b0, a1, b1,
 *   the last not counted; blocks run from a0, b0 by B); draw: whether a cell is drawn; mark: per cell, whether
 *   something lies on it; full: only the full grid (no coarser levels)
 * @returns {Generator<void, GridLod>}
 */
export function* gridLodSteps(V, o) {
  const { nx, ny, even, B } = o, cx = nx - 1;
  const bx = cuts(cx, even[0], even[2], B), by = cuts(ny - 1, even[1], even[3], B), nbx = bx.length - 1, nby = by.length - 1, NB = nbx * nby;
  const L = { nbx, nby, bx, by, nx, kind: new Int8Array(NB), I: new Uint32Array(0), at: new Int32Array(NB * LV * 2), nv: new Uint8Array(NB),
    err: new Float32Array(NB * LV), edge: new Uint32Array(NB * LV * 4), P: new Float32Array(NB * 8) };
  const K = new Work(V, nx, ny, B);
  for (let q = 0; q < nby; q++) {
    for (let p = 0; p < nbx; p++) block(L, K, o, q * nbx + p);
    yield;
  }
  L.I = trim(K.I, K.n);
  return L;
}

/**
 * A grid's indices in half the room: each how far on it is from its block's first corner. The list is the largest thing
 * a race keeps (25 MB at Tom Sawyer Park as whole numbers). Left as it is where a block is too large for that. @param {GridLod} L
 */
export function packLod(L) {
  const { nbx, nby, bx, by, nx, at, nv, I } = L, most = (/** @type {number[]} */ c) => c.reduce((m, v, i) => (i ? Math.max(m, v - c[i - 1]) : m), 0);
  if (I instanceof Uint16Array || most(by) * nx + most(bx) > 65535) return;
  const J = new Uint16Array(I.length);
  for (let bi = 0; bi < nbx * nby; bi++) {
    if (!nv[bi]) continue;
    // (a block's levels lie one after another)
    const o = first(L, bi), j = (bi * LV + nv[bi] - 1) * 2;
    for (let i = at[bi * LV * 2], e = at[j] + at[j + 1]; i < e; i++) J[i] = I[i] - o;
  }
  L.I = J;
}
/** a block's first corner @param {GridLod} L @param {number} bi */
const first = ({ nbx, bx, by, nx }, bi) => { const p = bi % nbx; return by[(bi - p) / nbx] * nx + bx[p]; };

/**
 * One block's levels, into L and K.I. @param {GridLod} L @param {Work} K
 * @param {Parameters<typeof gridLodSteps>[1]} o @param {number} bi
 */
function block(L, K, o, bi) {
  const { nbx, bx, by, nx, at, err, edge, nv, kind, P } = L, { even, draw, mark, B } = o;
  const p = bi % nbx, q = (bi - p) / nbx, A = bx[p], Bq = by[q], w = bx[p + 1] - A, h = by[q + 1] - Bq, blk = [A, Bq, w, h];
  const box = boxOf(K.V, nx, blk, draw);
  P.set([K.n, 0, ...box], bi * 8);
  const regular = A >= even[0] && A < even[2] && Bq >= even[1] && Bq < even[3] && w <= B && h <= B;
  if (box[0] === Infinity) { kind[bi] = -1; return; }
  kind[bi] = regular ? 1 : 0;
  if (regular) { K.cells(blk, draw); if (!o.full) K.heights(blk, mark); }
  let lastN = -1, lastErr = -1;
  for (let k = 0; k < (regular && !o.full ? LV : 1); k++) {
    // (a block not on the grid's spacing: its cells one by one)
    if (regular) K.level(EPS[k]); else K.cellsOf(blk, draw);
    const n0 = K.n, j = bi * LV + nv[bi];
    K.triangles(blk, SIDES, 0);
    if (K.n - n0 === lastN && K.err === lastErr) { K.n = n0; continue; } // (no coarser than the one before)
    lastN = K.n - n0; lastErr = K.err;
    nv[bi]++;
    at[j * 2] = n0; at[j * 2 + 1] = lastN; err[j] = lastErr;
    edge.set(SIDES, j * 4);
    if (K.nsq === 1) break; // (one square: none coarser)
  }
  P[bi * 8 + 1] = at[bi * LV * 2 + 1];
}
/** a level's sides, before it is known to be kept */
const SIDES = new Uint32Array(4);

/** the box around a block's cells drawn (x0, y0, z0, x1, y1, z1, with the room Mesh.parts has), x0 Infinity if none
 * @param {Float32Array} V @param {number} nx @param {number[]} blk A, Bq, w, h @param {(a: number, b: number) => boolean} draw */
function boxOf(V, nx, blk, draw) {
  const [A, Bq, w, h] = blk;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  const one = (/** @type {number} */ c) => {
    const x = V[c * S], y = V[c * S + 1], z = V[c * S + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  };
  for (let b = Bq; b < Bq + h; b++) {
    let was = -2; // (the last cell drawn in this row: its right-hand corners are this one's left)
    for (let a = A; a < A + w; a++) {
      if (!draw(a, b)) continue;
      const c = b * nx + a;
      if (was !== a - 1) { one(c); one(c + nx); }
      one(c + 1); one(c + nx + 1); was = a;
    }
  }
  return [x0, y0, z0 - 1, x1, y1, z1 + 3];
}

/**
 * Each block's level this frame: the coarsest that strays less than tol pixels at its distance.
 * @param {GridLod} L @param {Int8Array} out each block's level
 * @param {{ cam: { x: number, y: number, z: number }, cy: number, sy: number, cp: number, sp: number, px: number }} lens
 *   where it is, which way it looks (cos, sin of its yaw and pitch), pixels a meter at a meter off (F)
 * @param {number} tol pixels
 */
export function gridLodPick(L, out, lens, tol) {
  const { P, err, kind, nv } = L, NB = kind.length, { cam, cy, sy, cp, sp, px } = lens;
  // (which of a box's corners is nearest, by the way the lens looks: the same one of every box)
  const nx = cy * cp >= 0 ? 2 : 5, ny = sy * cp >= 0 ? 3 : 6, nz = sp <= 0 ? 4 : 7;
  for (let bi = 0; bi < NB; bi++) {
    out[bi] = 0;
    if (kind[bi] !== 1 || nv[bi] < 2) continue;
    // (a height off by e at depth q in front of the lens is about e F / q pixels: the box's nearest corner's depth)
    const i = bi * 8;
    const cx = (P[i + 2] + P[i + 5]) * 0.5 - cam.x, cy0 = (P[i + 3] + P[i + 6]) * 0.5 - cam.y, cz = (P[i + 4] + P[i + 7]) * 0.5 - cam.z;
    const qc = (cx * cy + cy0 * sy) * cp - cz * sp;
    const q = ((P[i + nx] - cam.x) * cy + (P[i + ny] - cam.y) * sy) * cp - (P[i + nz] - cam.z) * sp;
    const dEff = Math.max(q, qc * 0.65, 10);
    const lim = (tol * dEff) / (px * 1.05);
    for (let k = nv[bi] - 1; k > 0; k--) if (err[bi * LV + k] <= lim) { out[bi] = k; break; }
  }
}

/**
 * The indices drawn: each block seen at its level, and the fillers where its sides meet the next block's corners, in
 * groups by which tiles they look up (use) and whether coarse. From frame to frame all but a few of the blocks stay
 * as they are, so each keeps its place in the buffer and only those that change are written and sent up (all of them,
 * every frame the lens moved, was up to a megabyte a frame). A place given up is filled with triangles of no size, and
 * taken by a later block that fits; all are laid out afresh once too much of what is drawn is such filling.
 */
export class GridIndex {
  /** @param {GridLod} L @param {Uint8Array} use each block's tiles (Mesh.use) @param {number} B cells across a block */
  constructor(L, use, B) {
    const NB = L.kind.length;
    this.L = L; this.use = use; this.B = B;
    // (each block at its largest, and a filler along each side)
    let all = 0, one = 0;
    for (let bi = 0; bi < NB; bi++) {
      let m = 0;
      for (let k = 0; k < L.nv[bi]; k++) m = Math.max(m, L.at[(bi * LV + k) * 2 + 1]);
      all += m + 12 * B; one = Math.max(one, m + 12 * B);
    }
    /** what is on the GPU */ this.buf = new Uint32Array(all); this.tmp = new Uint32Array(one);
    /** each block's place: its first index, how many it has, how many there is room for; its group (-1: not drawn) */
    this.off = new Int32Array(NB); this.len = new Int32Array(NB); this.cap = new Int32Array(NB); this.key = new Int16Array(NB).fill(-1);
    /** each block's level and those next to it, packed, as drawn (-1: not drawn) */ this.sig = new Int32Array(NB).fill(-1);
    /** the groups' stretches of the buffer @type {{ at: number, end: number, max: number, holes: number[] }[]} max 0: none of it drawn */
    this.reg = Array.from({ length: 32 }, () => ({ at: 0, end: 0, max: 0, holes: [] }));
    // (all of fixed size, and counted: nothing is made anew from frame to frame)
    /** what was written since the last update: first, end, ... */ this.up = new Int32Array(NB * 6 + 64); this.nUp = 0;
    /** what to draw: first, how many, use, coarse (0, 1), four numbers a group */ this.groups = new Int32Array(32 * 4); this.nGroups = 0;
    /** blocks changed */ this.ch = new Int32Array(NB); this.nCh = 0;
  }
  /** a block's level and its neighbors', packed @param {Int8Array} lev @param {number} bi */
  sigOf(lev, bi) {
    const l = lev[bi], { nbx, nby } = this.L;
    if (!l) return 0; // (the full grid has every corner: no fillers)
    const p = bi % nbx, q = (bi - p) / nbx;
    return l | (q > 0 ? lev[bi - nbx] : 0) << 4 | (q < nby - 1 ? lev[bi + nbx] : 0) << 8 | (p > 0 ? lev[bi - 1] : 0) << 12 | (p < nbx - 1 ? lev[bi + 1] : 0) << 16;
  }
  /** a block's indices into b at n @param {Int8Array} lev @param {number} bi @param {Uint32Array} b @param {number} n @returns {number} written after */
  write(lev, bi, b, n) {
    const { at, I } = this.L, j = (bi * LV + lev[bi]) * 2;
    const o = I instanceof Uint16Array ? first(this.L, bi) : 0; // (packLod)
    for (let i = at[j], e = i + at[j + 1]; i < e; i++) b[n++] = o + I[i];
    return lev[bi] ? sides(this.L, lev, bi, b, n) : n;
  }
  /**
   * Brought up to this frame: what changed in up, what to draw in groups. @param {Int8Array} lev each block's level
   * @param {Uint8Array} seen each block, whether it is seen @returns {boolean} whether anything changed
   */
  update(lev, seen) {
    const { kind } = this.L, { sig, key, off, len, cap, buf, tmp, reg, ch } = this, NB = kind.length;
    this.nUp = 0;
    let nc = 0;
    for (let bi = 0; bi < NB; bi++) {
      const s = kind[bi] >= 0 && seen[bi] ? this.sigOf(lev, bi) : -1;
      if (s !== sig[bi]) { sig[bi] = s; ch[nc++] = bi; }
    }
    if (!nc) return false;
    if (nc > NB / 4) return this.fresh(lev);
    // (places given up first, for those that need one)
    for (let c = 0; c < nc; c++) {
      const bi = ch[c], k = sig[bi] < 0 ? -1 : (this.use[bi] << 1) | (lev[bi] ? 1 : 0), was = key[bi];
      if (was >= 0 && k !== was) this.free(bi, reg[was]);
      key[bi] = k;
    }
    for (let c = 0; c < nc; c++) {
      const bi = ch[c];
      if (key[bi] < 0) continue;
      const n = this.write(lev, bi, tmp, 0), r = reg[key[bi]];
      if (!r.max) return this.fresh(lev);
      if (cap[bi] < n) {
        if (cap[bi]) this.free(bi, r);
        let h = 0;
        while (h < r.holes.length && r.holes[h + 1] < n) h += 2;
        if (h < r.holes.length) { off[bi] = r.holes[h]; r.holes[h] += n; if (!(r.holes[h + 1] -= n)) r.holes.splice(h, 2); }
        else if (r.end + n <= r.max) { off[bi] = r.end; r.end += n; } else return this.fresh(lev);
        cap[bi] = n;
      }
      const o = off[bi], was = len[bi];
      for (let i = 0; i < n; i++) buf[o + i] = tmp[i];
      if (was > n) buf.fill(0, o + n, o + was);
      len[bi] = n; this.wrote(o, o + Math.max(n, was));
    }
    let drawn = 0, live = 0;
    for (const r of reg) drawn += r.end - r.at;
    for (let bi = 0; bi < NB; bi++) live += len[bi];
    if (drawn > live * 1.25 + 3000) return this.fresh(lev);
    this.merge(); this.list();
    return true;
  }
  /** a stretch of the buffer written @param {number} a @param {number} b its end */
  wrote(a, b) { if (b > a) { this.up[this.nUp++] = a; this.up[this.nUp++] = b; } }
  /** a block's place given up @param {number} bi @param {{ holes: number[] }} r */
  free(bi, r) {
    const o = this.off[bi], n = this.len[bi];
    this.buf.fill(0, o, o + n); this.wrote(o, o + n);
    r.holes.push(o, this.cap[bi]); this.len[bi] = this.cap[bi] = 0;
  }
  /** all of them laid out afresh, a group after another, with a little room after each @param {Int8Array} lev */
  fresh(lev) {
    const { L, sig, key, off, len, cap, buf, reg } = this, NB = sig.length, most = 12 * this.B;
    this.nUp = 0; len.fill(0);
    for (const r of reg) { r.at = r.end = r.max = 0; r.holes.length = 0; } cap.fill(0);
    let need = 0; // (the most the rest can take)
    for (let bi = 0; bi < NB; bi++) {
      key[bi] = sig[bi] < 0 ? -1 : (this.use[bi] << 1) | (lev[bi] ? 1 : 0);
      if (key[bi] >= 0) need += L.at[(bi * LV + lev[bi]) * 2 + 1] + most;
    }
    let n = 0;
    for (let g = 0; g < 32; g++) {
      const at = n;
      for (let bi = 0; bi < NB; bi++) {
        if (key[bi] !== g) continue;
        need -= L.at[(bi * LV + lev[bi]) * 2 + 1] + most;
        off[bi] = n; n = this.write(lev, bi, buf, n); len[bi] = cap[bi] = n - off[bi];
      }
      if (n === at) continue;
      const max = n + Math.min(((n - at) >> 2) + 3000, buf.length - n - need);
      const r = reg[g]; r.at = at; r.end = n; r.max = max; this.wrote(at, n); n = max;
    }
    this.list();
    return true;
  }
  /** what was written, in order, stretches close to each other as one */
  merge() {
    const { up, nUp } = this;
    for (let k = 2; k < nUp; k += 2) {
      const a = up[k], b = up[k + 1];
      let j = k;
      for (; j > 0 && up[j - 2] > a; j -= 2) { up[j] = up[j - 2]; up[j + 1] = up[j - 1]; }
      up[j] = a; up[j + 1] = b;
    }
    let n = 0;
    for (let k = 0; k < nUp; k += 2) {
      if (n && up[k] - up[n - 1] < 1024) up[n - 1] = Math.max(up[n - 1], up[k + 1]);
      else { up[n] = up[k]; up[n + 1] = up[k + 1]; n += 2; }
    }
    this.nUp = n;
  }
  /** what to draw */
  list() {
    const G = this.groups;
    let n = 0;
    for (let g = 0; g < 32; g++) {
      const r = this.reg[g];
      if (r.end > r.at) { G[n++] = r.at; G[n++] = r.end - r.at; G[n++] = g >> 1; G[n++] = g & 1; }
    }
    this.nGroups = n;
  }
}

/**
 * The fillers along a coarse block's sides, against the corners the blocks next to it have there at their levels
 * this frame (a block not drawn coarse, or none: all of them). @param {GridLod} L @param {Int8Array} lev
 * @param {number} bi @param {Uint32Array} buf @param {number} n written so far @returns {number} written after
 */
function sides(L, lev, bi, buf, n) {
  const { nbx, nby, bx, by, nx, edge } = L, p = bi % nbx, q = (bi - p) / nbx, A = bx[p], Bq = by[q];
  const w = bx[p + 1] - A, h = by[q + 1] - Bq, own = (bi * LV + lev[bi]) * 4;
  for (let e = 0; e < 4; e++) {
    const pn = p + DP[e], qn = q + DQ[e], len = e < 2 ? w : h;
    const nb = pn >= 0 && qn >= 0 && pn < nbx && qn < nby ? qn * nbx + pn : -1;
    // (the next block's side facing this one: its north for this one's south, and so on)
    const theirs = nb >= 0 && lev[nb] ? edge[(nb * LV + lev[nb]) * 4 + (e ^ 1)] : 2 ** (len + 1) - 1, mine = edge[own + e];
    if (!(theirs & ~mine)) continue;
    const y0 = e === 1 ? h : 0, x0 = e === 3 ? w : 0, dx = e < 2 ? 1 : 0;
    n = fill(mine, theirs & (2 ** (len + 1) - 1), (Bq + y0) * nx + A + x0, dx ? 1 : nx, buf, n);
  }
  return n;
}
const DP = [0, 0, -1, 1], DQ = [-1, 1, 0, 0];

/**
 * Along one side: each of this block's stretches (between its corners there, mine), a fan over the other block's
 * corners in between (theirs). @param {number} mine @param {number} theirs none past the side's end
 * @param {number} v0 the grid's corner the side starts at @param {number} dv and from each to the next
 * @param {Uint32Array} buf @param {number} n @returns {number}
 */
// eslint-disable-next-line max-params -- an array and a function a side were garbage, every frame
function fill(mine, theirs, v0, dv, buf, n) {
  let s0 = 0, prev = -1;
  for (let t = 1, any = (mine | theirs) >> 1; any; t++, any >>= 1) {
    const m = (mine >> t) & 1;
    if (!m && (theirs >> t) & 1) {
      if (prev >= 0) { buf[n++] = v0 + s0 * dv; buf[n++] = v0 + prev * dv; buf[n++] = v0 + t * dv; }
      prev = t;
    }
    if (!m) continue;
    if (prev >= 0) { buf[n++] = v0 + s0 * dv; buf[n++] = v0 + prev * dv; buf[n++] = v0 + t * dv; }
    s0 = t; prev = -1;
  }
  return n;
}
