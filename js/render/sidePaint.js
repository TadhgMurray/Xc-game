// The side view's buildings painted (sideBuilt.js puts them in the picture): which of a course's solids stand on its far side, where each is
// seen from, and its own faces, windows, doors and roof, as a picture seen square on, the nearest face found by depth.

import { clamp, hexToRgb } from '../util.js';
import { lit, triangles } from './solids.js';
import { bldSolids } from './chaseRoads.js';
import { landOf } from './chaseGL.js';
import { modeDown } from './pixel.js';
import { BEFORE_TREES, farScale, sizeOf } from './sideBuilt.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./solids.js').Face} Face */
/** @typedef {import('./sideBuilt.js').Frame} Frame */
/** @typedef {import('./sideBuilt.js').Stood} Stood */
/** @typedef {import('./sideBuilt.js').Built} Built */
/** @typedef {{ px: Uint32Array, w: number, h: number, ox: number, oy: number }} Pic its pixels, and which of them its place on the ground is */

/** no house is drawn from farther than this (m), no landmark than that */ const HOUSE = 200, MARK = 320;
/** the course's own things, which the side view draws as it goes by (sideFeatures.js, mtsacSide), or that stand on the near edge of the field */
const OWN = new Set(['course bridge', 'mill', 'tent', 'balloon', 'berm', 'wall', 'rail', 'bus', 'car', 'deck']);

/**
 * Faces seen from the course's left, square on and a little from above, the nearest at every point.
 * @param {Face[]} faces @param {Frame} F @param {{ k: number, z: number, l: number, tilt: number, deep: number, fine: boolean, air: number[], haze: number }} o
 *   k: pixels a meter; z: the ground's height there; l: where its front is; tilt: how much a meter back is up the picture; deep: how far
 *   under the ground to go; fine: with its small parts; air, haze: the air's color and how much of it there is
 * @returns {Generator<void, Pic | null>} a piece at a time: a grandstand is twenty thousand faces
 */
export function* paintSide(faces, F, { k, z, l, tilt, deep, fine, air, haze }) {
  const SS = 2, q = k * SS, /** @type {number[][]} */ T = [], /** @type {number[]} */ C = [];
  let x0 = Infinity, x1 = -Infinity, y1 = 0;
  let i = 0;
  for (const f of faces) {
    if (++i % 600 === 0) yield;
    if (f.fine && !fine) continue;
    if (f.n[0] * F.ty - f.n[1] * F.tx - tilt * f.n[2] > -0.01) continue; // (turned away)
    const P = f.p.map(([x, y, h]) => {
      const u = (x - F.x) * F.tx + (y - F.y) * F.ty, d = (x - F.x) * F.ty - (y - F.y) * F.tx + F.edge - l;
      return [u * q, (h - z + d * tilt) * q, d - h * tilt];
    }), light = lit(f.n) * (1 - haze);
    let up = -Infinity;
    for (const p of P) up = Math.max(up, p[1]);
    if (up < -deep * q) continue;
    for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
    y1 = Math.max(y1, up);
    const c = [0, 1, 2].map((i) => Math.min(255, Math.round(f.c[i] * 255 * light + air[i] * haze))), I = triangles(f.p);
    for (let i = 0; i < I.length; i += 3) { T.push([...P[I[i]], ...P[I[i + 1]], ...P[I[i + 2]]]); C.push((0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0); }
  }
  if (!T.length) return null;
  const ox = Math.ceil(-x0 / SS) + 1, w = ox + Math.ceil(x1 / SS) + 1, oy = Math.ceil(y1 / SS) + 1, h = oy + Math.ceil(deep * k);
  if (w < 1 || h < 1 || w * h > 4e6) return null;
  const W = w * SS, H = h * SS, px = new Uint32Array(W * H), D = new Float32Array(W * H).fill(Infinity);
  const to = { px, D, W, H, ox: ox * SS, oy: oy * SS };
  for (let n = 0; n < T.length; n++) { if (n % 600 === 599) yield; tri(T[n], C[n], to); }
  return { px: modeDown(px, w, h, SS, 2), w, h, ox, oy };
}
/** one triangle, where it is the nearest yet @param {number[]} t its corners: across, up, depth @param {number} c
 * @param {{ px: Uint32Array, D: Float32Array, W: number, H: number, ox: number, oy: number }} o */
function tri(t, c, { px, D, W, H, ox, oy }) {
  const ax = t[0] + ox, ay = oy - t[1], bx = t[3] + ox, by = oy - t[4], cx = t[6] + ox, cy = oy - t[7], A = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(A) < 1e-9) return;
  const du = t[5] - t[2], dv = t[8] - t[2], r1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5)), E = [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]];
  for (let r = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); r <= r1; r++) {
    const y = r + 0.5;
    let l = Infinity, m = -Infinity;
    for (const [px0, py0, px1, py1] of E) {
      if ((py0 <= y) === (py1 <= y)) continue;
      const x = px0 + ((y - py0) / (py1 - py0)) * (px1 - px0);
      l = Math.min(l, x); m = Math.max(m, x);
    }
    for (let i = Math.max(0, Math.ceil(l - 0.5)), e = Math.min(W - 1, Math.ceil(m - 0.5) - 1); i <= e; i++) {
      const x = i + 0.5 - ax, v = y - ay, d = t[2] + ((x * (cy - ay) - v * (cx - ax)) * du + (v * (bx - ax) - x * (by - ay)) * dv) / A, at = r * W + i;
      if (d < D[at]) { D[at] = d; px[at] = c; }
    }
  }
}

/**
 * The meters of a course a place is straight across from, on its far side (right of the way it runs), the nearest first.
 * @param {{ m: number, x: number, y: number, tx: number, ty: number }[]} way the course, a point every few meters
 * @param {number} x @param {number} y @returns {{ m: number, d: number, i: number }[]}
 */
export function acrossFrom(way, x, y) {
  const out = [], n = way.length, D2 = (/** @type {number} */ i) => { const dx = x - way[i].x, dy = y - way[i].y; return dx * dx + dy * dy; };
  let a = Infinity, b = D2(0);
  for (let i = 0; i < n; i++) {
    const c = i + 1 < n ? D2(i + 1) : Infinity;
    if (b < a && b <= c) {
      const w = way[i], off = (x - w.x) * w.ty - (y - w.y) * w.tx;
      // (before the start and past the finish too, as far as the picture goes; in the crook of a sharp turn it is across from neither side)
      const u = (x - w.x) * w.tx + (y - w.y) * w.ty;
      if (off > 0 && Math.abs(u) < (i === 0 || i === n - 1 ? 90 : 12)) out.push({ m: w.m + u, d: off, i });
    }
    a = b; b = c;
  }
  return out.sort((p, q) => p.d - q.d);
}

/** all that stands beside the course, each with where it is seen from @param {Scene} sc @param {Built} B @returns {Generator<void, void>} */
function* stand(sc, B) {
  const v = /** @type {any} */ (sc.chase), tr = sc.track, land = landOf(v), D = tr.D, /** @type {{ m: number, x: number, y: number, tx: number, ty: number }[]} */ way = [];
  for (let m = 0; ; m = Math.min(D, m + 4)) { const a = v.at(m); way.push({ m, x: a.x, y: a.y, tx: a.tx, ty: a.ty }); if (m >= D) break; }
  yield;
  /** @type {Stood[]} */ const list = [];
  const put = (/** @type {string} */ name, /** @type {number[][]} */ foot, /** @type {number} */ tall, /** @type {number} */ far, /** @type {() => Face[]} */ faces) => {
    let x = 0, y = 0;
    for (const p of foot) { x += p[0] / foot.length; y += p[1] / foot.length; }
    const had = /** @type {number[]} */ ([]);
    for (const c of acrossFrom(way, x, y)) {
      if (c.d > far + 60) break;
      const on = clamp(c.m, 0, D), a = v.at(on), F = { x: a.x, y: a.y, tx: a.tx, ty: a.ty, edge: tr.widthAt(on) / 2 };
      let l = Infinity, u0 = Infinity, u1 = -Infinity, z = 0, n = 0;
      const at = foot.map((p) => { const u = (p[0] - F.x) * F.tx + (p[1] - F.y) * F.ty, o = (p[0] - F.x) * F.ty - (p[1] - F.y) * F.tx + F.edge; l = Math.min(l, o); u0 = Math.min(u0, u); u1 = Math.max(u1, u); return o; });
      // (one too low to show over the first trees isn't made)
      const size = farScale(l), apart = 100 / size + (u1 - u0);
      if (l < F.edge * 2 + 0.3 || l > far || tall * size * sc.basePpm < (size < BEFORE_TREES ? 30 : 14) || had.some((m) => Math.abs(m - c.m) < apart)) continue;
      foot.forEach((p, i) => { if (at[i] < l + 1.5) { z += land(p[0], p[1]); n++; } }); // (the ground at its front)
      had.push(c.m);
      list.push({ name, s: on, l, a: u0, b: u1, tall, F, faces, z: z / n, cv: null, k: 0, ox: 0, oy: 0, wait: false });
    }
  };
  let i = 0;
  for (const s of v.structs) {
    if (OWN.has(s.kind) || !s.faces.length) continue;
    const foot = s.foot.flat();
    let z0 = Infinity, z1 = -Infinity;
    for (const f of s.faces) for (const p of f.p) { if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
    if (foot.length) put(s.name, foot, z1 - z0, s.kind === 'house' || s.name.startsWith('building ') ? HOUSE : MARK, () => s.faces);
    if (++i % 8 === 0) yield;
  }
  for (const b of v.houses ?? []) {
    const foot = [];
    for (let k = 1; k + 1 < b.length; k += 2) foot.push([b[k], b[k + 1]]);
    const no = i++;
    if (foot.length > 2) put(`house ${no}`, foot, b[0], HOUSE, () => bldSolids([b], land, no)[0]?.faces ?? []);
    if (i % 60 === 0) yield;
  }
  list.sort((p, q) => q.l - p.l);
  B.list = list;
}
/** Stands and paints them, a few milliseconds' worth a step @param {Scene} sc @param {Built} B @returns {Generator<void, void>} */
export function* work(sc, B) {
  if (!B.list.length) yield* stand(sc, B);
  const air = hexToRgb(sc.theme.sky[1]), fog = sc.course.weather === 'fog';
  // (each at the size it has at the speed the race is run at)
  const ppm = sc.basePpm * sc.zoomTarget * sc.dpr;
  for (const t of B.list) {
    const far = t.l > B.top, k = ppm * sizeOf(sc, B, t), p = yield* paintSide(t.faces(), t.F, { k, z: t.z, l: t.l, tilt: far ? 0.1 : 0.22, deep: far ? 0.3 : 3, fine: k > 3,
      air, haze: Math.min(0.75, (far ? 0.12 + t.l / 900 : 0.3 * clamp((t.l - 6) / (B.top - 6), 0, 1) * 0.5) * (fog ? 2.2 : 1)) });
    t.k = k; t.cv = null;
    if (p) {
      const c = document.createElement('canvas'); c.width = p.w; c.height = p.h;
      c.getContext('2d', { willReadFrequently: true })?.putImageData(new ImageData(new Uint8ClampedArray(/** @type {ArrayBuffer} */ (p.px.buffer)), p.w, p.h), 0, 0);
      t.cv = c; t.ox = p.ox; t.oy = p.oy;
      if ((sc.race?.t ?? 0) > 0 && sc.frameNo - B.seen < 3) t.wait = true; // (with the race on: once it is out of the picture)
    }
    yield;
  }
}
