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

/**
 * @typedef {{ nbx: number, nby: number, bx: number[], by: number[], nx: number, kind: Int8Array, I: Uint32Array,
 *   at: Int32Array, nv: Uint8Array, err: Float32Array, edge: Uint32Array, P: Float32Array, key?: Int16Array,
 *   order?: Int32Array }} GridLod
 * A grid's blocks (nbx by nby; bx, by: the cells they start at, and the end): kind 1 drawn at any of its levels,
 * 0 always in full (cells not on the grid's spacing), -1 none of its cells drawn. I: every block's levels' indices;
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
 * A block's squares, how far each strays from the full grid (e: at any of its corners; over: how far over it, at
 * the corners of the cells something lies on), each worked out once.
 */
class Quad {
  /** @param {Float32Array} V @param {number} nx @param {number[]} at the block's first cell, and its size (a power of two)
   * @param {(a: number, b: number) => boolean} has whether a cell is drawn here @param {Uint8Array | null} mark cells something lies on */
  constructor(V, nx, at, has, mark) {
    this.V = V; this.nx = nx; this.A = at[0]; this.Bq = at[1]; this.B = at[2]; this.has = has; this.mark = mark;
    /** @type {Map<number, { e: number, over: number, full: boolean }>} */ this.m = new Map();
  }
  /** @param {number} a @param {number} b */
  z(a, b) { return this.V[(b * this.nx + a) * S + 2]; }
  /** a square's measures @param {number} x @param {number} y its first cell, from the block's @param {number} s */
  get(x, y, s) {
    const k = (s * 64 + y) * 64 + x;
    let r = this.m.get(k);
    if (!r) { r = this.measure(x, y, s); this.m.set(k, r); }
    return r;
  }
  /** @param {number} x @param {number} y @param {number} s */
  measure(x, y, s) {
    const A = this.A + x, Bq = this.Bq + y, mark = this.mark, cx = this.nx - 1;
    let full = true;
    for (let b = Bq; b < Bq + s && full; b++) for (let a = A; a < A + s; a++) if (!this.has(a, b)) { full = false; break; }
    if (!full || s === 1) return { e: 0, over: 0, full };
    const z00 = this.z(A, Bq), z10 = this.z(A + s, Bq), z01 = this.z(A, Bq + s), z11 = this.z(A + s, Bq + s);
    let e = 0, over = 0;
    for (let b = Bq; b <= Bq + s; b++) for (let a = A; a <= A + s; a++) {
      const u = (a - A) / s, w = (b - Bq) / s;
      const d = (u + w <= 1 ? z00 + u * (z10 - z00) + w * (z01 - z00) : z11 + (1 - u) * (z01 - z11) + (1 - w) * (z10 - z11)) - this.z(a, b);
      if (Math.abs(d) > e) e = Math.abs(d);
      // (a corner of a cell something lies on)
      if (d > over && mark && cornerMarked(mark, cx, mark.length / cx, a, b)) over = d;
    }
    return { e, over, full };
  }
  /**
   * The squares drawn at a level (eps: how far one may stray), each [x, y, s] from the block's first cell, and how
   * far they stray. @param {number} eps @returns {{ sq: number[][], err: number }}
   */
  level(eps) {
    /** @type {number[][]} */ const sq = [];
    let err = 0;
    const go = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ s) => {
      // (the full grid: no square larger than a cell measured)
      const r = s > 1 && eps < 0 ? NONE : this.get(x, y, s);
      if (r.full && (s === 1 || (r.e <= eps && r.over <= Math.min(0.03 + eps * 0.2, 0.35)))) { sq.push([x, y, s]); err = Math.max(err, r.e); return; }
      if (s === 1) return;
      const h = s / 2;
      go(x, y, h); go(x + h, y, h); go(x, y + h, h); go(x + h, y + h, h);
    };
    go(0, 0, this.B);
    return { sq, err };
  }
}

/** a square drawn as smaller ones whatever it is */
const NONE = { e: Infinity, over: Infinity, full: false };

/** is a cell round corner c marked (one each side of a square's edge too: something lying up to it there) @param
 * {Uint8Array} mark @param {number} cx cells across @param {number} cy cells down @param {number} a @param {number} b */
function cornerMarked(mark, cx, cy, a, b) {
  for (let j = Math.max(0, b - 1); j <= Math.min(cy - 1, b); j++) {
    for (let i = Math.max(0, a - 1); i <= Math.min(cx - 1, a); i++) if (mark[j * cx + i]) return true;
  }
  return false;
}

/**
 * A level's triangles (as indices into the grid's corners): two a square, and the fillers where a square's side
 * meets smaller squares' corners inside the block; and which corners along each side of the block it has.
 * @param {number[][]} sq @param {number} nx @param {number[]} blk the block's first cell, and its size in cells (A, Bq, w, h)
 * @returns {{ I: number[], edge: number[] }}
 */
function triangles(sq, nx, blk) {
  const [A, Bq, w, h] = blk, W = w + 1, used = new Uint8Array(W * (h + 1)), I = [];
  for (const [x, y, s] of sq) for (const [i, j] of [[x, y], [x + s, y], [x, y + s], [x + s, y + s]]) used[j * W + i] = 1;
  const vi = (/** @type {number} */ x, /** @type {number} */ y) => (Bq + y) * nx + A + x;
  for (const [x, y, s] of sq) {
    const p = vi(x, y), q = vi(x, y + s);
    I.push(p, p + s, q, p + s, q + s, q);
    if (s === 1) continue;
    // its sides (not the block's own: those are filled as drawn, against the next block's level)
    for (const [x0, y0, dx, out] of /** @type {[number, number, number, boolean][]} */ ([
      [x, y, 1, y === 0], [x, y + s, 1, y + s === h], [x, y, 0, x === 0], [x + s, y, 0, x + s === w]])) {
      if (!out) fan(I, s, (t) => used[(y0 + (1 - dx) * t) * W + x0 + dx * t] === 1, (t) => vi(x0 + dx * t, y0 + (1 - dx) * t));
    }
  }
  const bits = (/** @type {number} */ n, /** @type {(t: number) => number} */ at) => {
    let m = 0;
    for (let t = 0; t <= n; t++) if (used[at(t)]) m |= 1 << t;
    return m;
  };
  const edge = [bits(w, (t) => t), bits(w, (t) => h * W + t), bits(h, (t) => t * W), bits(h, (t) => t * W + w)];
  return { I, edge };
}

/**
 * Fill between a side of s cells and the corners on it in between (on: whether its corner t is one): a fan from its
 * first corner over them. @param {number[]} I out @param {number} s @param {(t: number) => boolean} on
 * @param {(t: number) => number} vi the grid's corner at t along it
 */
function fan(I, s, on, vi) {
  let prev = -1;
  for (let t = 1; t < s; t++) {
    if (!on(t)) continue;
    if (prev > 0) I.push(vi(0), vi(prev), vi(t));
    prev = t;
  }
  if (prev > 0) I.push(vi(0), vi(prev), vi(s));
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
  /** @type {Uint32Array[]} */ const chunks = [];
  let base = 0;
  for (let q = 0; q < nby; q++) {
    /** @type {number[]} */ const I = [];
    for (let p = 0; p < nbx; p++) block(L, V, o, q * nbx + p, { I, base });
    chunks.push(Uint32Array.from(I)); base += I.length;
    yield;
  }
  L.I = new Uint32Array(base);
  for (let k = 0, o2 = 0; k < chunks.length; o2 += chunks[k].length, k++) L.I.set(chunks[k], o2);
  return L;
}

/**
 * One block's levels, into L and out.I. @param {GridLod} L @param {Float32Array} V
 * @param {Parameters<typeof gridLodSteps>[1]} o @param {number} bi @param {{ I: number[], base: number }} out
 */
function block(L, V, o, bi, out) {
  const { nbx, bx, by, nx, at, err, edge, nv, kind, P } = L, { even, draw, mark, B } = o, I = out.I;
  const p = bi % nbx, q = (bi - p) / nbx, A = bx[p], Bq = by[q], w = bx[p + 1] - A, h = by[q + 1] - Bq;
  const box = boxOf(V, nx, [A, Bq, w, h], draw);
  P.set([out.base + I.length, 0, ...box], bi * 8);
  const regular = A >= even[0] && A < even[2] && Bq >= even[1] && Bq < even[3] && w <= B && h <= B;
  if (box[0] === Infinity) { kind[bi] = -1; return; }
  kind[bi] = regular ? 1 : 0;
  const has = (/** @type {number} */ a, /** @type {number} */ b) => a < A + w && b < Bq + h && draw(a, b);
  const quad = new Quad(V, nx, [A, Bq, regular ? B : 1], has, mark);
  let last = '';
  for (let k = 0; k < (regular && !o.full ? LV : 1); k++) {
    // (a block not on the grid's spacing: its cells one by one)
    const lv = regular ? quad.level(EPS[k]) : { sq: cellsOf([A, Bq, w, h], draw), err: 0 };
    const T = triangles(lv.sq, nx, [A, Bq, w, h]), sig = `${T.I.length}|${lv.err}`;
    if (sig === last) continue; // (no coarser than the one before)
    last = sig;
    const j = bi * LV + nv[bi]++;
    at[j * 2] = out.base + I.length; at[j * 2 + 1] = T.I.length; err[j] = lv.err;
    edge.set(T.edge, j * 4);
    for (const x of T.I) I.push(x);
    if (lv.sq.length === 1) break; // (one square: none coarser)
  }
  P[bi * 8 + 1] = at[bi * LV * 2 + 1];
}

/** a block's cells drawn, one by one, as squares from its first cell @param {number[]} blk A, Bq, w, h
 * @param {(a: number, b: number) => boolean} draw */
function cellsOf(blk, draw) {
  const [A, Bq, w, h] = blk;
  /** @type {number[][]} */ const sq = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (draw(A + x, Bq + y)) sq.push([x, y, 1]);
  return sq;
}

/** the box around a block's cells drawn (x0, y0, z0, x1, y1, z1, with the room Mesh.parts has), x0 Infinity if none
 * @param {Float32Array} V @param {number} nx @param {number[]} blk A, Bq, w, h @param {(a: number, b: number) => boolean} draw */
function boxOf(V, nx, blk, draw) {
  const [A, Bq, w, h] = blk;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let b = Bq; b < Bq + h; b++) for (let a = A; a < A + w; a++) {
    if (!draw(a, b)) continue;
    for (const c of [b * nx + a, b * nx + a + 1, (b + 1) * nx + a, (b + 1) * nx + a + 1]) {
      const x = V[c * S], y = V[c * S + 1], z = V[c * S + 2];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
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
  for (let bi = 0; bi < NB; bi++) {
    out[bi] = 0;
    if (kind[bi] !== 1 || nv[bi] < 2) continue;
    // (a height off by e at depth q in front of the lens is about e F / q pixels: the box's nearest corner's depth)
    const i = bi * 8;
    const cx = (P[i + 2] + P[i + 5]) * 0.5 - cam.x, cy0 = (P[i + 3] + P[i + 6]) * 0.5 - cam.y, cz = (P[i + 4] + P[i + 7]) * 0.5 - cam.z;
    const qc = (cx * cy + cy0 * sy) * cp - cz * sp;
    let q = Infinity;
    for (let c = 0; c < 8; c++) {
      const ex = P[i + 2 + (c & 1 ? 3 : 0)] - cam.x, ey = P[i + 3 + (c & 2 ? 3 : 0)] - cam.y, ez = P[i + 4 + (c & 4 ? 3 : 0)] - cam.z;
      q = Math.min(q, (ex * cy + ey * sy) * cp - ez * sp);
    }
    const dEff = Math.max(q, qc * 0.65, 10);
    const lim = (tol * dEff) / (px * 1.05);
    for (let k = nv[bi] - 1; k > 0; k--) if (err[bi * LV + k] <= lim) { out[bi] = k; break; }
  }
}

/**
 * This frame's indices: each block seen at its level, and the fillers where its sides meet the next block's corners,
 * in groups by which tiles they look up (use) and whether coarse. @param {GridLod} L @param {Int8Array} lev each
 * block's level @param {(bi: number) => boolean} seen @param {Uint8Array} use each block's tiles (Mesh.use)
 * @param {Uint32Array} buf room for them @returns {{ n: number, groups: number[] }} indices written; groups: first, how
 * many, use, coarse (0, 1), four numbers a group
 */
export function gridLodGather(L, lev, seen, use, buf) {
  const { kind, at, I } = L, NB = kind.length;
  // (a block's group: its tiles, and whether coarse; the blocks seen sorted by it, a count a group)
  const key = L.key ??= new Int16Array(NB), order = L.order ??= new Int32Array(NB), cnt = new Int32Array(33);
  for (let bi = 0; bi < NB; bi++) {
    key[bi] = kind[bi] >= 0 && seen(bi) ? (use[bi] << 1) | (lev[bi] ? 1 : 0) : -1;
    if (key[bi] >= 0) cnt[key[bi] + 1]++;
  }
  for (let g = 0; g < 32; g++) cnt[g + 1] += cnt[g];
  const end = cnt.slice(1);
  for (let bi = 0; bi < NB; bi++) if (key[bi] >= 0) order[cnt[key[bi]]++] = bi;
  let n = 0;
  /** @type {number[]} */ const groups = [];
  for (let g = 0, r = 0; g < 32; g++) {
    const st = n;
    for (; r < end[g]; r++) {
      const bi = order[r], j = (bi * LV + lev[bi]) * 2;
      buf.set(I.subarray(at[j], at[j] + at[j + 1]), n); n += at[j + 1];
      if (lev[bi]) n = sides(L, lev, bi, buf, n);
    }
    if (n > st) groups.push(st, n - st, g >> 1, g & 1);
  }
  return { n, groups };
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
    const vi = (/** @type {number} */ t) => (Bq + y0 + (1 - dx) * t) * nx + A + x0 + dx * t;
    n = fill([mine, theirs, len], vi, buf, n);
  }
  return n;
}
const DP = [0, 0, -1, 1], DQ = [-1, 1, 0, 0];

/**
 * Along one side: each of this block's stretches (between its corners there, mine), a fan over the other block's
 * corners in between (theirs), len cells long. @param {number[]} side mine, theirs, len @param {(t: number) =>
 * number} vi @param {Uint32Array} buf @param {number} n @returns {number}
 */
function fill(side, vi, buf, n) {
  const [mine, theirs, len] = side;
  let s0 = 0, prev = -1;
  for (let t = 1; t <= len; t++) {
    const m = (mine >> t) & 1;
    if (!m && (theirs >> t) & 1) {
      if (prev >= 0) { buf[n++] = vi(s0); buf[n++] = vi(prev); buf[n++] = vi(t); }
      prev = t;
    }
    if (!m) continue;
    if (prev >= 0) { buf[n++] = vi(s0); buf[n++] = vi(prev); buf[n++] = vi(t); }
    s0 = t; prev = -1;
  }
  return n;
}
