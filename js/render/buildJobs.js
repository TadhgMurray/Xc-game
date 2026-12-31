// The pure-number parts of making a race's behind view (chase.js, chaseGL.js): the ground's fit, how near each of its
// corners is to the course, the trees' meshes, the land's coarser levels far off, the roads and buildings around the
// course, and every mesh's pieces. Run on a worker where there is one (buildPool.js, js/buildWorker.js), so the page
// doesn't freeze while they're made; else here, a piece at a time, as before. Numbers in, typed arrays out: the same
// numbers either way.

import { clamp } from '../util.js';
import { letGo } from './corners.js';
import { solveGround, agreeSteps, meshZ } from './ground.js';
import { gridLodSteps, packLod } from './groundLod.js';
import { treeGeometry, treeNo } from './lidar.js';
import { crownCards } from './crowns.js';
import { LINES, ROADS, clearBy, drapeSteps, liftBy } from './drape.js';
import { roadGeom, toBanks, bldGeom } from './chaseRoads.js';
import { waterGeom } from './lakes.js';
import { meshOf } from './solids.js';
import { bakeSteps } from './farFans.js';
import { landSteps } from './grassLand.js';
import { artSteps, underJob } from './undergrowth.js';
import { facesJob, treePics } from './sideJobs.js';

const S = 13; // numbers a corner (chaseGL.js)

/**
 * A mesh's pieces (Mesh.parts), and its indices put in their order. free: triangles are gathered by the square of land
 * they're on (64 m); else they stay in order, a run of 768 indices a piece.
 * @param {Float32Array} V @param {Uint32Array} I @param {number} prim @param {boolean} free
 * @param {number[] | null} [origin] @param {boolean} [faced] a closed thing's (faceWays) @returns {{ I: Uint32Array, P: Float32Array, K: Int32Array, F: Float32Array | null }}
 */
export function pieces(V, I, prim, free, origin = /** @type {number[] | null} */ (null), faced = false) { // eslint-disable-line max-params
  const nT = Math.floor(I.length / prim);
  /** each primitive's piece */ const key = new Int32Array(nT);
  /** the primitives in their pieces' order (null: as they come) @type {Uint32Array | null} */ let order = null;
  if (free && nT) {
    const TS = 64;
    let x0 = Infinity, y0 = Infinity;
    if (origin) [x0, y0] = origin;
    else for (let k = 0; k < I.length; k++) { const o = I[k] * S; if (V[o] < x0) x0 = V[o]; if (V[o + 1] < y0) y0 = V[o + 1]; }
    // (the skirt out to the haze: its own pieces, by where its first corner is clamped to)
    const at = new Uint32Array(65537);
    for (let t = 0; t < nT; t++) {
      let sx = 0, sy = 0;
      for (let e = 0; e < prim; e++) { const o = I[t * prim + e] * S; sx += V[o]; sy += V[o + 1]; }
      const kx = Math.max(0, Math.min(255, Math.floor((sx / prim - x0) / TS))), ky = Math.max(0, Math.min(255, Math.floor((sy / prim - y0) / TS)));
      at[(key[t] = ky * 256 + kx) + 1]++;
    }
    // (counted into place: those of one piece as they come)
    for (let k = 0; k < 65536; k++) at[k + 1] += at[k];
    order = new Uint32Array(nT);
    for (let t = 0; t < nT; t++) order[at[key[t]]++] = t;
  } else for (let t = 0; t < nT; t++) key[t] = Math.floor((t * prim) / 768);
  const J = new Uint32Array(nT * prim), P = [], K = [], F = /** @type {number[]} */ ([]);
  let start = 0;
  for (let r = 0; r < nT; r++) {
    const t = order ? order[r] : r;
    for (let e = 0; e < prim; e++) J[r * prim + e] = I[t * prim + e];
    const last = r === nT - 1 || key[order ? order[r + 1] : r + 1] !== key[t];
    if (!last) continue;
    let k = start * prim;
    for (const n of faced ? faceWays(V, J, k, (r + 1) * prim, F) : [(r + 1 - start) * prim]) {
      const k0 = k;
      let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, f = -Infinity, g = -Infinity;
      for (; k < k0 + n; k++) {
        const o = J[k] * S, x = V[o], y = V[o + 1], z = V[o + 2];
        if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > f) f = y; if (z < c) c = z; if (z > g) g = z;
      }
      P.push(k0, n, a, b, c - 1, d, f, g + 3); // (a little room: banks, the rope's lift)
      K.push(key[t]);
    }
    start = r + 1;
  }
  return { I: J, P: Float32Array.from(P), K: Int32Array.from(K), F: faced ? Float32Array.from(F) : null };
}
/** bars are put in lots by their gaps too: up to each of these, m, and more */ const GAPS = [0.4, 1, 2.2];
/** a piece of fewer indices than this isn't parted by the way its faces look */ const FEW = 1500;
/**
 * A piece of closed things put in lots by the way their faces look, so that those that all look away from the lens needn't be sent (half
 * of all a stand's rails and seats): the indices from a to b put in the lots' order. @param {Float32Array} V @param {Uint32Array} J @param {number} a @param {number} b
 * @param {number[]} F a lot's middle way (x, y, z), the sine of the most any of it is off that, 2 if it may look any way, and if all of it is bars that
 * go once they are too close to tell apart (chaseGL.js VS), the widest gap between any: put on the end @returns {number[]} how many indices each lot has
 */
function faceWays(V, J, a, b, F) {
  if (b - a < FEW) { F.push(0, 0, 0, 2, 0); return [b - a]; }
  /** @type {{ I: number[], N: number[], s: number[], gap: number }[]} */ const L = Array.from({ length: 11 * (GAPS.length + 2) }, () => ({ I: [], N: [], s: [0, 0, 0], gap: 0 }));
  for (let k = a; k < b; k += 3) {
    const p = J[k] * S, q = J[k + 1] * S, r = J[k + 2] * S, ux = V[q] - V[p], uy = V[q + 1] - V[p + 1], uz = V[q + 2] - V[p + 2], vx = V[r] - V[p], vy = V[r + 1] - V[p + 1], vz = V[r + 2] - V[p + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, h = Math.hypot(x, y, z);
    // (up, down, one of eight ways around; too thin to say: any way)
    const g0 = Math.min(V[p + 9], V[q + 9], V[r + 9]), gap = g0 > 0 ? Math.max(V[p + 9], V[q + 9], V[r + 9]) : 0;
    let w = 0;
    if (gap) { w = 1; while (w <= GAPS.length && gap > GAPS[w - 1]) w++; }
    const G = L[w * 11 + (h < 1e-7 ? 10 : z > 0.7 * h ? 8 : z < -0.7 * h ? 9 : Math.floor((Math.atan2(y, x) / Math.PI + 1) * 4 + 0.5) & 7)];
    G.gap = Math.max(G.gap, gap);
    G.I.push(J[k], J[k + 1], J[k + 2]);
    if (h >= 1e-7) { G.N.push(x / h, y / h, z / h); G.s[0] += x / h; G.s[1] += y / h; G.s[2] += z / h; }
  }
  const out = [];
  let o = a;
  for (const { I, N, s, gap } of L) {
    if (!I.length) continue;
    J.set(I, o); o += I.length; out.push(I.length);
    const h = Math.hypot(s[0], s[1], s[2]);
    let c = 1;
    for (let i = 0; i < N.length; i += 3) c = Math.min(c, (N[i] * s[0] + N[i + 1] * s[1] + N[i + 2] * s[2]) / h);
    if (!N.length || !(c > 0.1)) F.push(0, 0, 0, 2, gap); else F.push(s[0] / h, s[1] / h, s[2] / h, Math.sqrt(Math.max(0, 1 - c * c)), gap);
  }
  return out;
}

/** which of the four tiles each corner has any of, a bit each @param {Float32Array} V @param {number} n corners */
function cornerUse(V, n) {
  const vb = new Uint8Array(n);
  for (let j = 0, o = 6; j < n; j++, o += S) vb[j] = (V[o] ? 1 : 0) | (V[o + 1] ? 2 : 0) | (V[o + 2] ? 4 : 0) | (V[o + 3] ? 8 : 0);
  return vb;
}
/** which of the four tiles each piece's corners have any of (Mesh.use) @param {Uint8Array} vb @param {Uint32Array} I
 * @param {Float32Array} P */
function pieceUse(vb, I, P) {
  const use = new Uint8Array(P.length / 8);
  for (let i = 0; i < P.length; i += 8) {
    let b = 0;
    for (let k = P[i], e = P[i] + P[i + 1]; k < e; k++) b |= vb[I[k]];
    use[i / 8] = b;
  }
  return use;
}

/**
 * A mesh's pieces, its indices in their order and which tiles each piece looks up (GroundGL.mesh): free as mesh() has
 * it. @param {Float32Array} V @param {Uint32Array} I @param {number} prim @param {boolean} free @param {number[] | null} origin @param {boolean} [faced]
 * @returns {Generator<void, MeshParts>}
 */
// eslint-disable-next-line require-yield
export function* parts(V, I, prim, free, origin, faced = false) { // eslint-disable-line max-params
  const p = pieces(V, I, prim, free, origin, faced);
  return { I: p.I, P: p.P, K: p.K, F: p.F, use: pieceUse(cornerUse(V, V.length / S), p.I, p.P) };
}
/** @typedef {{ I: Uint32Array, P: Float32Array, K: Int32Array, F: Float32Array | null, use: Uint8Array }} MeshParts F: which way each piece's faces look, if they were put in lots by that (faceWays) */

/**
 * The venue's trees' meshes (GroundGL.treeMesh): the ones far from the course as their crowns' shapes; those near it
 * grown in full, drawn only in the squares of land near the lens (lod 1), and as their crowns' shapes past them (lod 2).
 * Each group its triangles and its twigs (lines), sharing the group's corners.
 * @param {import('./lidar.js').TreeIn[]} trees @param {[number, number, number]} sun @param {[number, number, number]} bark
 * @param {number[]} O the fixed grid's corner the squares are counted from
 * @param {0 | 1 | 2} [part] all the groups (0), or only the far trees' (1) or only the near trees' two (2): the far and
 *   the near made side by side, on two workers
 * @returns {Generator<void, { V: Float32Array, prim: number, lod: 0 | 1 | 2, r: MeshParts }[]>}
 */
export function* treeMeshes(trees, sun, bark, O, part = 0) {
  /** @type {{ V: Float32Array, prim: number, lod: 0 | 1 | 2, r: MeshParts }[]} */ const out = [];
  const near = trees.filter((t) => t.near);
  for (const [ts, lod] of /** @type {[import('./lidar.js').TreeIn[], 0 | 1 | 2][]} */ ([[trees.filter((t) => !t.near), 0], [near, 1],
    [near.map((t) => ({ ...t, near: false })), 2]])) {
    if (!ts.length || (part === 1 && lod) || (part === 2 && !lod)) continue;
    const { V, I, L } = treeGeometry(ts, sun, bark), origin = lod ? O : null;
    yield;
    // (as GroundGL.mesh makes them: bias none, so triangles free; lines free only on the fixed grid)
    if (I.length) { out.push({ V, prim: 3, lod, r: yield* parts(V, I, 3, true, origin) }); letGo(I); yield; }
    if (L.length) { out.push({ V, prim: 2, lod, r: yield* parts(V, L, 2, !!origin, origin) }); letGo(L); yield; }
  }
  return out;
}

/** the trees' leaves (crowns.js) @param {import('./lidar.js').TreeIn[]} trees */
// eslint-disable-next-line require-yield
function* crownJob(trees) { return crownCards(trees, treeNo); }

/**
 * A grid of the land's blocks and their levels (groundLod.js), and on the first making of it which tiles each block
 * looks up and its colors, weights and slopes as two textures' numbers (GroundGL.gridMesh, gridTextures).
 * @param {Float32Array} V @param {{ nx: number, ny: number, even: number[], B: number, mark: Uint8Array | null, full?: boolean,
 *   mask: Uint8Array | null, first?: boolean, maxTex?: number }} o mask: per cell, whether it is drawn (none: all of them);
 *   first: the use and the textures too; maxTex: the largest texture there may be
 * @returns {Generator<void, { L: import('./groundLod.js').GridLod, use: Uint8Array | null, tex: Uint8Array[] | null }>}
 */
export function* gridJob(V, o) {
  const { nx, ny, mask } = o, cx = nx - 1;
  const draw = mask ? (/** @type {number} */ a, /** @type {number} */ b) => mask[b * cx + a] === 1 : () => true;
  const L = yield* gridLodSteps(V, { nx, ny, even: o.even, B: o.B, mark: o.mark, full: o.full, draw });
  if (!o.first) { packLod(L); return { L, use: null, tex: null }; }
  const use = pieceUse(cornerUse(V, nx * ny), /** @type {Uint32Array} */ (L.I), L.P);
  packLod(L);
  return { L, use, tex: Math.max(nx, ny) > (o.maxTex ?? 0) ? null : gridTex(V, nx, ny) };
}
/** a grid's colors, weights and slopes as two textures' numbers (GroundGL.gridTextures): null where a corner has more
 * than the shader takes for granted @param {Float32Array} V @param {number} nx @param {number} ny */
function gridTex(V, nx, ny) {
  // (made whole numbers of here: done on the page, it was a frozen tenth of a second on a phone)
  const A = new Uint8Array(nx * ny * 4), B = new Uint8Array(nx * ny * 4), by = (/** @type {number} */ v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let j = 0, o = 0; j < nx * ny; j++, o += S) {
    A[j * 4] = by(V[o + 3]); A[j * 4 + 1] = by(V[o + 4]); A[j * 4 + 2] = by(V[o + 5]); A[j * 4 + 3] = by(V[o + 6]);
    B[j * 4] = by(V[o + 7]); B[j * 4 + 1] = by(V[o + 10] * 0.25 + 0.5); B[j * 4 + 2] = by(V[o + 11] * 0.25 + 0.5); B[j * 4 + 3] = 255;
    if (V[o + 8] || V[o + 9] || V[o + 12] !== 1) return null;
  }
  return [A, B];
}

/**
 * How near each of the ground's corners is to the course, and how much of that is woods (GroundGL.nearField).
 * @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, hwL: ArrayLike<number>, lap: number, wd: Uint8Array }} c the
 * course's middle and half width, a lap meter each, and whether each lap meter is in the woods
 * @param {{ x0: number, y0: number, C: number, nx: number, ny: number }} G
 * @returns {Generator<void, { dist: Float32Array, woods: Float32Array }>}
 */
export function* nearField({ X, Y, hwL, lap, wd }, G) {
  const N = G.nx + 1, M = (G.nx + 1) * (G.ny + 1);
  const dist = new Float32Array(M).fill(1e9), woods = new Float32Array(M);
  const R = 48;
  for (let p = 0; p < lap; p += 1) {
    if (p && !(p % 400)) yield;
    const x = X[p], y = Y[p], hw = hwL[p];
    const i0 = Math.max(0, Math.floor((x - R - G.x0) / G.C)), i1 = Math.min(G.nx, Math.ceil((x + R - G.x0) / G.C));
    const j0 = Math.max(0, Math.floor((y - R - G.y0) / G.C)), j1 = Math.min(G.ny, Math.ceil((y + R - G.y0) / G.C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = j * N + i, dx = G.x0 + i * G.C - x, dy = G.y0 + j * G.C - y, far = dx * dx + dy * dy, w = wd[p];
      // (most corners in reach are nearer another meter, and past the woods' edge: only those that may not be are
      // measured, with room for the rounding)
      const lim = Math.max(0, dist[q] + hw) + 1e-3, lw = Math.max(0, 42 + hw) + 1e-3;
      if (far > lim * lim && (!w || far > lw * lw)) continue;
      const d = Math.hypot(dx, dy) - hw;
      if (d < dist[q]) dist[q] = d;
      if (w) woods[q] = Math.max(woods[q], clamp(1 - (d - 24) / 18, 0, 1));
    }
  }
  return { dist, woods };
}

/** @typedef {{ V: Float32Array, I: Uint32Array }} Laid */
/**
 * The roads and water around the course (chaseRoads.js) on the one ground as its mesh is drawn.
 * @param {import('./lidar.js').OsmFeat & { laid?: Float64Array, scraps?: number[][] }} osm laid: xcTracks.js laidAsphalt, scraps: roadScraps.js @param {import('./ground.js').Ground} G @param {ArrayLike<number>} way the course (drape.js wayOf)
 * @param {(number | import('./lakes.js').Flow | null)[]} [levels] its waters' (lakes.js)
 * @returns {Generator<void, { R: Pick<ReturnType<typeof roadGeom>, 'lanes'> & { road: Laid, paint: Laid, held: ReturnType<typeof meshOf> }, W: ReturnType<typeof waterGeom> | null }>}
 *   held: what the bridges are, as a mesh
 */
export function* osmGeom(osm, G, way, levels = []) {
  const hz = (/** @type {number} */ x, /** @type {number} */ y) => meshZ(G, x, y);
  const { road: r, paint: p, lanes, bridges } = roadGeom(toBanks(osm, hz, clearBy(way)), hz), lift = liftBy(way);
  yield;
  const road = yield* drapeSteps(r.V, r.I, G, lift, r.on, ROADS), paint = yield* drapeSteps(p.V, p.I, G, lift, p.on, LINES);
  return { R: { road, paint, lanes, held: meshOf(bridges, false) }, W: osm.water?.length ? waterGeom(osm.water, hz, levels, osm.decks) : null };
}
/**
 * And its buildings: a job of their own, the last asked for, made while the page lays out the rest. @param {number[][]} blds
 * @param {import('./ground.js').Ground} G @param {ArrayLike<number>} way @param {number} [px] the drawn pixels a meter is, a meter off (ChaseView.pixels)
 * @returns {Generator<void, Laid>}
 */
// eslint-disable-next-line require-yield
export function* houses(blds, G, way, px = Infinity) { return bldGeom({ blds }, (x, y) => meshZ(G, x, y), way, px); }

/**
 * The venue's photograph's pixels (RGBA, as WebGL would have them from the picture: GroundGL.photoOf), decoded off the
 * page's thread: only on the worker (photoPixels); here, none, and the photograph goes up from the picture itself.
 * @param {string | Blob} src its address, or its file's bytes as the page fetched them (lidar.js)
 * @returns {Generator<void, { w: number, h: number, px: Uint8Array } | null>}
 */
// eslint-disable-next-line require-yield
export function* photoBytes(src) { void src; return null; }
/** photoBytes on the worker @param {string | Blob} src @returns {Promise<{ w: number, h: number, px: Uint8Array } | null>} */
export async function photoPixels(src) {
  if (typeof OffscreenCanvas === 'undefined' || typeof globalThis.createImageBitmap === 'undefined') return null;
  let blob = typeof src === 'string' ? null : src;
  if (!blob) {
    const r = await fetch(/** @type {string} */ (src));
    if (!r.ok) return null;
    blob = await r.blob();
  }
  const bm = await globalThis.createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'default' });
  const w = bm.width, h = bm.height, c = new OffscreenCanvas(w, h), x = c.getContext('2d');
  if (!x) return null;
  x.drawImage(bm, 0, 0);
  bm.close();
  const d = x.getImageData(0, 0, w, h).data;
  return { w, h, px: new Uint8Array(d.buffer, d.byteOffset, d.length) };
}

/** the jobs, by name: each a generator of the numbers asked for */
export const JOBS = /** @type {Record<string, (...a: any[]) => Generator<unknown, any>>} */ ({
  sideFaces: facesJob,
  parts, treeMeshes, gridJob, nearField, osmGeom, houses, farFans: bakeSteps, grassLand: landSteps, solveGround, agree: agreeSteps, photoBytes, under: underJob, brushArt: artSteps, crowns: crownJob,
});
/** those the worker makes its own way (async) */
export const ASYNC = /** @type {Record<string, (...a: any[]) => Promise<any>>} */ ({ photoBytes: photoPixels, sideTrees: treePics });

const TN = 29; // numbers a tree (packTrees)
/** @param {import('./lidar.js').TreeIn[]} ts */
function packTrees(ts) {
  const a = new Float64Array(ts.length * TN);
  let o = 0;
  for (const t of ts) {
    a[o] = t.x; a[o + 1] = t.y; a[o + 2] = t.z; a[o + 3] = t.h; a[o + 4] = t.base;
    a[o + 5] = t.r[0]; a[o + 6] = t.r[1]; a[o + 7] = t.r[2]; a[o + 8] = t.r[3];
    a[o + 9] = t.near ? 1 : 0; a[o + 10] = t.open ? 1 : 0; a[o + 11] = t.shrub ? 1 : 0; a[o + 12] = t.oak ? 1 : 0;
    a[o + 13] = t.leafy; a[o + 14] = t.col[0]; a[o + 15] = t.col[1]; a[o + 16] = t.col[2]; a[o + 17] = t.stem ? 1 : 0; a[o + 18] = t.over ? 1 : 0; a[o + 19] = t.kind ?? 0; a[o + 20] = t.grown ? 1 : 0; a[o + 21] = t.way ? 1 : 0; for (let i = 0; i < 7; i++) a[o + 22 + i] = t.way?.[i] ?? 0;
    o += TN;
  }
  return a;
}
/** @param {Float64Array} a @returns {import('./lidar.js').TreeIn[]} */
function unpackTrees(a) {
  const ts = [];
  for (let o = 0; o < a.length; o += TN) {
    ts.push({ x: a[o], y: a[o + 1], z: a[o + 2], h: a[o + 3], base: a[o + 4], r: /** @type {[number, number, number, number]} */ ([a[o + 5], a[o + 6], a[o + 7], a[o + 8]]),
      near: !!a[o + 9], open: !!a[o + 10], stem: !!a[o + 17], over: !!a[o + 18], shrub: !!a[o + 11], oak: !!a[o + 12], kind: a[o + 19], grown: !!a[o + 20], way: a[o + 21] ? Array.from(a.subarray(o + 22, o + 29)) : null, leafy: a[o + 13],
      col: /** @type {[number, number, number]} */ ([a[o + 14], a[o + 15], a[o + 16]]) });
  }
  return ts;
}
/** rows of numbers as one array: how many rows, each one's length, then all their numbers @param {number[][]} rows */
function packRows(rows) {
  let n = 1 + rows.length;
  for (const r of rows) n += r.length;
  const a = new Float64Array(n);
  a[0] = rows.length;
  let o = 1 + rows.length;
  for (let i = 0; i < rows.length; i++) { const r = rows[i]; a[1 + i] = r.length; for (let k = 0; k < r.length; k++) a[o++] = r[k]; }
  return a;
}
/** @param {Float64Array} a @returns {number[][]} */
function unpackRows(a) {
  const n = a[0], rows = [];
  for (let i = 0, o = 1 + n; i < n; i++) { rows.push(Array.from(a.subarray(o, o + a[1 + i]))); o += a[1 + i]; }
  return rows;
}
/** The jobs whose thousands of small objects are sent to the worker as arrays of numbers, moved to it: copied as they
 * are, one by one, they held the page up (buildPool.js job). move: the arrays made here for it
 * @type {Record<string, (a: any[]) => { args: any[], move: ArrayBuffer[] } | null>} */
export const PACK = {
  // (copied here in one go: copied by the sending, a large mesh took twice as long)
  parts: ([V, I, ...r]) => { if (!ArrayBuffer.isView(V)) return null; const v = /** @type {Float32Array} */ (V).slice(), i = I.slice(); return { args: [v, i, ...r], move: [v.buffer, i.buffer] }; },
  gridJob: ([V, o]) => { if (!ArrayBuffer.isView(V)) return null; const v = /** @type {Float32Array} */ (V).slice(); return { args: [v, o], move: [v.buffer] }; },
  crowns: ([ts, ...r]) => { const a = packTrees(ts); return { args: [a, ...r], move: [a.buffer] }; },
  treeMeshes: ([ts, ...r]) => { const a = packTrees(ts); return { args: [a, ...r], move: [a.buffer] }; },
  houses: ([blds, ...r]) => { const a = packRows(blds); return { args: [a, ...r], move: [a.buffer] }; },
  osmGeom: ([osm, ...r]) => {
    const roads = packRows(osm.roads.map((/** @type {any[]} */ x) => x.slice(1))), blds = packRows(osm.blds), rails = osm.rails ? packRows(osm.rails) : null, water = osm.water ? packRows(osm.water) : null;
    return { args: [{ kinds: osm.roads.map((/** @type {any[]} */ x) => x[0]), roads, blds, rails, water, decks: osm.decks, laid: osm.laid, scraps: osm.scraps }, ...r], move: [roads, blds, rails, water].flatMap((x) => (x ? [x.buffer] : [])) };
  },
};
/** and as they were (on the worker) @type {Record<string, (a: any[]) => any[]>} */
export const UNPACK = {
  parts: (a) => a,
  gridJob: (a) => a,
  crowns: ([a, ...r]) => [unpackTrees(a), ...r],
  treeMeshes: ([a, ...r]) => [unpackTrees(a), ...r],
  houses: ([a, ...r]) => [unpackRows(a), ...r],
  osmGeom: ([p, ...r]) => [{ roads: unpackRows(p.roads).map((x, i) => [p.kinds[i], ...x]), blds: unpackRows(p.blds), ...(p.rails ? { rails: unpackRows(p.rails) } : {}), ...(p.water ? { water: unpackRows(p.water) } : {}), ...(p.decks ? { decks: p.decks } : {}), ...(p.laid ? { laid: p.laid } : {}), ...(p.scraps ? { scraps: p.scraps } : {}) }, ...r],
};
