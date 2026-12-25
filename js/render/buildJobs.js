// The pure-number parts of making a race's behind view (chase.js, chaseGL.js): the ground's fit, how near each of its
// corners is to the course, the trees' meshes, the land's coarser levels far off, the roads and buildings around the
// course, and every mesh's pieces. Run on a worker where there is one (buildPool.js, js/buildWorker.js), so the page
// doesn't freeze while they're made; else here, a piece at a time, as before. Numbers in, typed arrays out: the same
// numbers either way.

import { clamp } from '../util.js';
import { solveGround, agreeSteps, meshZ } from './ground.js';
import { gridLodSteps } from './groundLod.js';
import { treeGeometry } from './lidar.js';
import { roadGeom, bldGeom } from './chaseRoads.js';
import { meshOf } from './solids.js';

const S = 13; // numbers a corner (chaseGL.js)

/**
 * A mesh's pieces (Mesh.parts), and its indices put in their order. free: triangles are gathered by the square of land
 * they're on (64 m); else they stay in order, a run of 768 indices a piece.
 * @param {Float32Array} V @param {Uint32Array} I @param {number} prim @param {boolean} free
 * @param {number[] | null} [origin] @returns {{ I: Uint32Array, P: Float32Array, K: Int32Array }}
 */
export function pieces(V, I, prim, free, origin = /** @type {number[] | null} */ (null)) {
  const nT = Math.floor(I.length / prim);
  /** @type {number[]} each primitive's piece */ let key = [];
  const order = Uint32Array.from({ length: nT }, (_, t) => t);
  if (free && nT) {
    const TS = 64;
    let x0 = Infinity, y0 = Infinity;
    if (origin) [x0, y0] = origin;
    else for (let k = 0; k < I.length; k++) { x0 = Math.min(x0, V[I[k] * S]); y0 = Math.min(y0, V[I[k] * S + 1]); }
    // (the skirt out to the haze: its own pieces, by where its first corner is clamped to)
    const cx = new Float64Array(nT), cy = new Float64Array(nT);
    for (let t = 0; t < nT; t++) {
      let sx = 0, sy = 0;
      for (let e = 0; e < prim; e++) { const o = I[t * prim + e] * S; sx += V[o]; sy += V[o + 1]; }
      cx[t] = sx / prim; cy[t] = sy / prim;
    }
    const kx = (/** @type {number} */ t) => Math.max(0, Math.min(255, Math.floor((cx[t] - x0) / TS)));
    const ky = (/** @type {number} */ t) => Math.max(0, Math.min(255, Math.floor((cy[t] - y0) / TS)));
    key = Array.from({ length: nT }, (_, t) => ky(t) * 256 + kx(t));
    order.sort((a, b) => key[a] - key[b] || a - b);
  } else key = Array.from({ length: nT }, (_, t) => Math.floor((t * prim) / 768));
  const J = new Uint32Array(nT * prim), P = [], K = [];
  let start = 0;
  for (let r = 0; r < nT; r++) {
    const t = order[r];
    for (let e = 0; e < prim; e++) J[r * prim + e] = I[t * prim + e];
    const last = r === nT - 1 || key[order[r + 1]] !== key[t];
    if (!last) continue;
    let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, f = -Infinity, g = -Infinity;
    for (let k = start * prim; k < (r + 1) * prim; k++) {
      const o = J[k] * S;
      a = Math.min(a, V[o]); b = Math.min(b, V[o + 1]); c = Math.min(c, V[o + 2]);
      d = Math.max(d, V[o]); f = Math.max(f, V[o + 1]); g = Math.max(g, V[o + 2]);
    }
    P.push(start * prim, (r + 1 - start) * prim, a, b, c - 1, d, f, g + 3); // (a little room: banks, the rope's lift)
    K.push(key[t]);
    start = r + 1;
  }
  return { I: J, P: Float32Array.from(P), K: Int32Array.from(K) };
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
 * it. @param {Float32Array} V @param {Uint32Array} I @param {number} prim @param {boolean} free @param {number[] | null} origin
 * @returns {Generator<void, MeshParts>}
 */
// eslint-disable-next-line require-yield
export function* parts(V, I, prim, free, origin) {
  const p = pieces(V, I, prim, free, origin);
  return { I: p.I, P: p.P, K: p.K, use: pieceUse(cornerUse(V, V.length / S), p.I, p.P) };
}
/** @typedef {{ I: Uint32Array, P: Float32Array, K: Int32Array, use: Uint8Array }} MeshParts */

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
    if (I.length) { out.push({ V, prim: 3, lod, r: yield* parts(V, I, 3, true, origin) }); yield; }
    if (L.length) { out.push({ V, prim: 2, lod, r: yield* parts(V, L, 2, !!origin, origin) }); yield; }
  }
  return out;
}

/**
 * A grid of the land's blocks and their levels (groundLod.js), and on the first making of it which tiles each block
 * looks up and its colors, weights and slopes as two textures' numbers (GroundGL.gridMesh, gridTextures).
 * @param {Float32Array} V @param {{ nx: number, ny: number, even: number[], B: number, mark: Uint8Array | null, full?: boolean,
 *   mask: Uint8Array | null, first?: boolean, maxTex?: number }} o mask: per cell, whether it is drawn (none: all of them);
 *   first: the use and the textures too; maxTex: the largest texture there may be
 * @returns {Generator<void, { L: import('./groundLod.js').GridLod, use: Uint8Array | null, tex: Float32Array[] | null }>}
 */
export function* gridJob(V, o) {
  const { nx, ny, mask } = o, cx = nx - 1;
  const draw = mask ? (/** @type {number} */ a, /** @type {number} */ b) => mask[b * cx + a] === 1 : () => true;
  const L = yield* gridLodSteps(V, { nx, ny, even: o.even, B: o.B, mark: o.mark, full: o.full, draw });
  if (!o.first) return { L, use: null, tex: null };
  const use = pieceUse(cornerUse(V, nx * ny), L.I, L.P);
  return { L, use, tex: Math.max(nx, ny) > (o.maxTex ?? 0) ? null : gridTex(V, nx, ny) };
}
/** a grid's colors, weights and slopes as two textures' numbers (GroundGL.gridTextures): null where a corner has more
 * than the shader takes for granted @param {Float32Array} V @param {number} nx @param {number} ny */
function gridTex(V, nx, ny) {
  const A = new Float32Array(nx * ny * 4), B = new Float32Array(nx * ny * 4);
  for (let j = 0, o = 0; j < nx * ny; j++, o += S) {
    A[j * 4] = V[o + 3]; A[j * 4 + 1] = V[o + 4]; A[j * 4 + 2] = V[o + 5]; A[j * 4 + 3] = V[o + 6];
    B[j * 4] = V[o + 7]; B[j * 4 + 1] = V[o + 10]; B[j * 4 + 2] = V[o + 11];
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
      const q = j * N + i, d = Math.hypot(G.x0 + i * G.C - x, G.y0 + j * G.C - y) - hw;
      if (d < dist[q]) dist[q] = d;
      if (wd[p]) woods[q] = Math.max(woods[q], clamp(1 - (d - 24) / 18, 0, 1));
    }
  }
  return { dist, woods };
}

/**
 * The roads and buildings around the course (chaseRoads.js) on the one ground as its mesh is drawn.
 * @param {import('./lidar.js').OsmFeat} osm @param {import('./ground.js').Ground} G
 * @returns {Generator<void, { R: Pick<ReturnType<typeof roadGeom>, 'road' | 'paint' | 'lanes'> & { held: ReturnType<typeof meshOf> }, B: ReturnType<typeof bldGeom> }>}
 *   held: what the bridges are, as a mesh
 */
export function* osmGeom(osm, G) {
  const hz = (/** @type {number} */ x, /** @type {number} */ y) => meshZ(G, x, y);
  const { road, paint, lanes, bridges } = roadGeom(osm, hz);
  yield;
  return { R: { road, paint, lanes, held: meshOf(bridges, false) }, B: bldGeom(osm, hz) };
}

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
  parts, treeMeshes, gridJob, nearField, osmGeom, solveGround, agree: agreeSteps, photoBytes,
});
/** those the worker makes its own way (async) */
export const ASYNC = /** @type {Record<string, (...a: any[]) => Promise<any>>} */ ({ photoBytes: photoPixels });
