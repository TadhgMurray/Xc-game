// The side view's buildings painted (sideBuilt.js puts them in the picture): which of a course's solids stand on its far side, where each is
// seen from, and its own faces, windows, doors and roof, as a picture seen square on, the nearest face found by depth.

import { clamp, hexToRgb } from '../util.js';
import { lit, triangles } from './solids.js';
import { bldSolids } from './chaseRoads.js';
import { landOf } from './chaseGL.js';
import { WAIT, job, restWorkers, run, workerOn } from './buildPool.js';
import { SS, facesJob } from './sideJobs.js';
import { driving } from './ground.js';
import { pixelTree } from './pixelArt.js';
import { bankSteps } from './pixelGround.js';
import { farScale, sizeOf, snowOn } from './sideBuilt.js';
import { layBeside } from './sideMapped.js';
import { lidarOf } from './lidar.js';
import { keeps, needAt, underOwn } from './snow.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./solids.js').Face} Face */
/** @typedef {import('./sideBuilt.js').Frame} Frame */
/** @typedef {import('./sideBuilt.js').Stood} Stood */
/** @typedef {import('./sideBuilt.js').Built} Built */
/** @typedef {{ px: Uint32Array, w: number, h: number, ox: number, oy: number, white?: Uint32Array }} Pic its pixels, and which of them its place on the ground is; white: what each is with snow on it, on a day of that (0: none lies there) */

/** no house is drawn from farther than this (m), no landmark than that; but one so tall it stands high in the picture (TALL css px) is, to the last */ const HOUSE = 200, MARK = 320, TALL = 90, LAST = 700;
/** the first tree line behind the field (sideScenery.js drawSideMid) goes by at 0.34 of the course's speed, and is no real one: what is built is in front of it
 * until well past where it would be, with the trees that really stand before it (treesBefore). Where none are known, a street's houses are behind it from nearer */ const STREET = 0.42, SHOWN = 0.25;
/** what stands for ground in a picture, until it is painted (bankSteps), and how far past a building's ends its own goes on (m) */ const GROUND = 0xff030201, PAST = 9;
/** snow, as it lies on the ground (snow.js) */ const SNOW = [237, 241, 246];
/** the course's own things, which the side view draws as it goes by (sideFeatures.js, mtsacSide), or that stand on the near edge of the field */
const OWN = new Set(['fence', 'course bridge', 'mill', 'tent', 'berm', 'wall', 'rail', 'bus', 'car', 'deck']);

/**
 * Faces seen from the course's left, square on and a little from above, the nearest at every point.
 * @param {Face[]} faces @param {Frame} F @param {{ k: number, z: number, l: number, tilt: number, deep: number, fine: boolean, air: number[], haze: number, snowy?: boolean }} o
 *   k: pixels a meter; z: the ground's height there; l: where its front is; tilt: how much a meter back is up the picture; deep: how far
 *   under the ground to go; fine: with its small parts; air, haze: the air's color and how much of it there is; snowy: snow can lie on it
 * @returns {Generator<unknown, Pic | null>} a piece at a time: a grandstand is twenty thousand faces
 */
export function* paintSide(faces, F, { k, z, l, tilt, deep, fine, air, haze, snowy }) {
  const q = k * SS, /** @type {number[]} */ C = [], /** @type {number[]} */ S = [], bare = snowy ? underOwn(faces) : null;
  let x0 = Infinity, x1 = -Infinity, y1 = 0, /** the triangles' corners (tri), nine numbers each */ T = new Float64Array(9 * 256), n = 0;
  let i = 0;
  for (const f of faces) {
    if (++i % 100 === 0) yield;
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
    const land = /** @type {any} */ (f).ground, on = !bare || bare.has(f) ? 0 : land ? 1 : 0.94 * keeps(f.n[2]), // (and on the land it stands on)
      s = on > 0.2 ? [0, 1, 2].map((i) => Math.round(c[i] + (SNOW[i] * Math.min(1, light + 0.04) + air[i] * haze - c[i]) * on)) : null;
    if ((n + I.length) * 3 > T.length) { const t = new Float64Array(Math.max(T.length * 2, (n + I.length) * 3)); t.set(T); T = t; }
    for (const p of I) { const v = P[p]; T[n * 3] = v[0]; T[n * 3 + 1] = v[1]; T[n * 3 + 2] = v[2]; n++; }
    for (let i = 0; i < I.length; i += 3) { C.push(land ? GROUND : (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0); if (bare) S.push(s ? (0xff000000 | (s[2] << 16) | (s[1] << 8) | s[0]) >>> 0 : 0); }
  }
  if (!n) return null;
  const ox = Math.ceil(-x0 / SS) + 1, w = ox + Math.ceil(x1 / SS) + 1, oy = Math.ceil(y1 / SS) + 1, h = oy + Math.ceil(deep * k);
  if (w < 1 || h < 1 || w * h > 4e6) return null;
  const { px, white } = yield* (w * h < HERE ? facesJob : sent)(T.slice(0, n * 3), Uint32Array.from(C), bare ? Uint32Array.from(S) : null, { w, h, ox, oy });
  return { px, w, h, ox, oy, ...(white && { white }) };
}
/** a picture this small (pixels) is painted here: there and back again took longer, a frame at the least */ const HERE = 4000;
/** how many buildings are begun at once, for the worker never to be out of them */ const AT_ONCE = 12;
/** @param {any[]} args facesJob's, for a worker */ const sent = (...args) => run('sideFaces', args);
/** about how many pixels are put on a canvas between one stop (yield) and the next: some tenths of a millisecond */
const PIECE = 240000;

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

/** Whether a building shows, and then whether it is in front of the first tree line. One too low to show over the trees isn't made
 * @param {number} l how far off @param {number} tall m @param {number} ppm css px a meter on the course @param {boolean} mark a landmark
 * @param {boolean} scanned the trees that stand there are known @returns {'before' | 'behind' | null} */
// eslint-disable-next-line max-params -- a building, and what is known of where it stands
export function shows(l, tall, ppm, mark, scanned) {
  const size = farScale(l), high = tall * size * ppm, before = size >= (mark || scanned ? SHOWN : STREET);
  const last = mark ? MARK : HOUSE;
  if (l > (high >= TALL ? LAST : last) || high < (before ? 14 : 30)) return null;
  return before ? 'before' : 'behind';
}

/** How far one is looked down on (its roof's rise in the picture, to its depth): a big flat roof seen from the ground is an edge, not a field
 * @param {Stood} t @param {boolean} far */
export function tiltOf(t, far) {
  let near = Infinity, back = -Infinity;
  for (const f of t.foot) for (const q of f) { const o = (q[0] - t.F.x) * t.F.ty - (q[1] - t.F.y) * t.F.tx; near = Math.min(near, o); back = Math.max(back, o); }
  return Math.min(far ? 0.1 : 0.22, ((far ? 0.25 : 0.5) * t.tall) / Math.max(1, back - near));
}

/** whether two looks at one building are the same picture: from as far off, along the same way @param {Stood} p @param {Stood} q */
export const alike = (p, q) => Math.abs(p.l - q.l) < 0.5 && Math.abs(p.a - q.a) < 0.5 && Math.abs(p.b - q.b) < 0.5 && p.F.tx * q.F.tx + p.F.ty * q.F.ty > 0.9998 && p.before === q.before;

/** the names of what stands by itself (fences.js, yard.js), and how far off the small of it is drawn */ const LOOSE = /^(yard |thing |play|bleachers)/, SMALL = 60;
/** the ground some faces are over, as a box @param {Face[]} faces @returns {number[][]} */
function boxOf(faces) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const f of faces) for (const [x, y] of f.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** all that stands beside the course, each with where it is seen from @param {Scene} sc @param {Built} B @returns {Generator<void, void>} */
function* stand(sc, B) {
  const v = /** @type {any} */ (sc.chase), tr = sc.track, land = landOf(v), D = tr.D, scanned = v.aTrees?.size > 0, /** @type {{ m: number, x: number, y: number, tx: number, ty: number }[]} */ way = [];
  for (let m = 0; ; m = Math.min(D, m + 4)) { const a = v.at(m); way.push({ m, x: a.x, y: a.y, tx: a.tx, ty: a.ty }); if (m >= D) break; }
  yield;
  /** @type {Stood[]} */ const list = [];
  const put = (/** @type {string} */ name, /** @type {number[][][]} */ feet, /** @type {number} */ tall, /** @type {boolean} */ mark, /** @type {() => Face[]} */ faces, loose = false) => {
    const foot = feet.flat(); let x = 0, y = 0;
    for (const p of foot) { x += p[0] / foot.length; y += p[1] / foot.length; }
    const had = /** @type {number[]} */ ([]);
    for (const c of acrossFrom(way, x, y)) {
      if (c.d > LAST + 60) break;
      const on = clamp(c.m, 0, D), a = v.at(on), F = { x: a.x, y: a.y, tx: a.tx, ty: a.ty, edge: tr.widthAt(on) / 2 };
      let l = Infinity, u0 = Infinity, u1 = -Infinity;
      for (const p of foot) { const u = (p[0] - F.x) * F.tx + (p[1] - F.y) * F.ty, o = (p[0] - F.x) * F.ty - (p[1] - F.y) * F.tx + F.edge; l = Math.min(l, o); u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
      const apart = 100 / farScale(l) + (u1 - u0), at = shows(l, tall, sc.basePpm, mark, scanned);
      if (l < F.edge * 2 + 0.3 || !at || (loose && tall < 4 && l > SMALL) || had.some((m) => Math.abs(m - c.m) < apart)) continue;
      had.push(c.m);
      list.push({ name, s: on, l, a: u0, b: u1, tall, up: tall, F, foot: feet, before: at === 'before', mark, faces, z: 0, cv: null, k: 0, ox: 0, oy: 0, wait: false, loose });
    }
  };
  let i = 0;
  for (const s of v.structs) {
    const loose = s.kind === 'fence' && LOOSE.test(s.name) && !s.hung; // (what stands by itself: the fences and wires go by the course, sideMapped.js)
    if ((OWN.has(s.kind) && !loose) || !s.faces.length) continue;
    let foot = s.foot;
    let z0 = Infinity, z1 = -Infinity;
    for (const f of s.faces) for (const p of f.p) { if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
    if (loose) { foot = [boxOf(s.faces)]; put(s.name, foot, z1 - z0 - 0.3, z1 - z0 > 12, () => s.faces, true); if (++i % 60 === 0) yield; continue; }
    if (foot.length) put(s.name, foot, z1 - z0, !(s.kind === 'house' || s.name.startsWith('building ')), () => s.faces);
    if (++i % 8 === 0) yield;
  }
  for (const b of v.houses ?? []) {
    const foot = [];
    for (let k = 1; k + 1 < b.length; k += 2) foot.push([b[k], b[k + 1]]);
    const no = i++;
    if (foot.length > 2) put(`house ${no}`, [foot], b[0], false, () => bldSolids([b], land, no)[0]?.faces ?? []);
    if (i % 60 === 0) yield;
  }
  list.sort((p, q) => q.l - p.l);
  B.list = list;
}
/** a row of heights without its dips (way 1) or its rises (-1) narrower than 2r + 1 places @param {number[]} H @param {number} r @param {number} way @returns {number[]} */
function level(H, r, way) {
  const n = H.length, most = (/** @type {number[]} */ q) => way * Math.max(...q.map((h) => h * way)), wide = Array.from({ length: n + 2 * r }, (_, j) => most(H.slice(Math.max(0, j - 2 * r), j + 1)));
  return H.map((_, i) => -way * Math.max(...wide.slice(i, i + 2 * r + 1).map((h) => -h * way)));
}
/**
 * The land along a building's front, as faces from it down to the lowest of it: on a slope its wall comes down to the ground, not into it or short of it. It goes on
 * a little past both ends, lower and lower: cut off with the wall it was a step, and what is between two buildings stood in a slot.
 * Sets how high its foot is (z). deep: how far under that it goes on (0: no land made). @param {Stood} t @param {(x: number, y: number) => number} land @param {number} deep @param {number} [tilt] @returns {Face[]}
 */
export function bank(t, land, deep, tilt = 0) {
  const { F } = t, n = Math.max(2, Math.ceil((t.b - t.a) / 0.8)), P = t.foot.map((q) => q.map(([x, y]) => [(x - F.x) * F.tx + (y - F.y) * F.ty, (x - F.x) * F.ty - (y - F.y) * F.tx]));
  const at = (/** @type {number} */ u, /** @type {number} */ o) => [F.x + u * F.tx + o * F.ty, F.y + u * F.ty - o * F.tx], /** @type {number[][]} */ G = [];
  for (let i = 0; i <= n; i++) {
    const u = t.a + 0.01 + ((t.b - t.a - 0.02) * i) / n;
    let o = Infinity;
    for (const q of P) for (let j = 0, k = q.length - 1; j < q.length; k = j++) if ((q[j][0] <= u) !== (q[k][0] <= u)) o = Math.min(o, q[k][1] + ((u - q[k][0]) / (q[j][0] - q[k][0])) * (q[j][1] - q[k][1]));
    if (o === Infinity) continue;
    const [x, y] = at(u, o); G.push([u, o, land(x, y)]);
  }
  const Z = G.length ? G.map((g) => g[2]) : t.foot.flat().map(([x, y]) => land(x, y));
  // (on the field beside the course the land is there already, as the course rises and falls: it stands halfway up that)
  if (!deep) { t.z = Z.reduce((a, z) => a + z, 0) / Z.length; return []; }
  t.z = Math.min(...Z);
  // (what is too narrow to be land is left out: a slit where a post stands forward, a spike where a wall steps back and comes forward again)
  const a1 = n / (t.b - t.a), seen = level(level(G.map(([, o, z]) => z + o * tilt), Math.round(1.6 * a1), 1), Math.round(5 * a1), -1);
  for (const [i, g] of G.entries()) g[2] = seen[i] - g[1] * tilt;
  if (G.length) for (const [e, way] of /** @type {[number[], number][]} */ ([[G[0], -1], [G[G.length - 1], 1]])) for (let d = 0.8; d <= PAST; d += 0.8) {
    const u = e[0] + way * d, [x, y] = at(u, e[1]), g = [u, e[1], t.z - deep + Math.max(0, land(x, y) - t.z + deep) * (1 - (d / PAST) ** 2)];
    if (way > 0) G.push(g); else G.unshift(g);
  }
  const /** @type {(Face & { ground: true })[]} */ out = [], p3 = (/** @type {number} */ u, /** @type {number} */ o, /** @type {number} */ z) => /** @type {[number, number, number]} */ ([...at(u, o), z]);
  for (let i = 1; i < G.length; i++) {
    const [a, b] = [G[i - 1], G[i]], o = Math.min(a[1], b[1]) - 0.4, z = t.z - deep - Math.max(0, o + F.edge - t.l) * tilt;
    out.push({ p: [p3(a[0], o, z), p3(b[0], o, z), p3(b[0], o, b[2]), p3(a[0], o, a[2])], c: [0, 0, 0], fine: false, n: [-F.ty, F.tx, 0], decal: true, ground: true });
  }
  return out;
}
/**
 * A building's faces without the windows and doors that its bank (above) would cut across: on a slope the lowest row is partly in the ground, and half a window
 * standing on the grass looks sunk. @param {Face[]} faces @param {Face[]} own the bank's @param {Stood} t @param {number} tilt @returns {Face[]}
 */
export function clearOf(faces, own, t, tilt) {
  if (!own.length) return faces;
  const { F } = t, step = 0.5, H = new Float32Array(Math.ceil((t.b - t.a) / step) + 2).fill(-Infinity);
  const uv = (/** @type {number[]} */ [x, y, z]) => { const o = (x - F.x) * F.ty - (y - F.y) * F.tx; return [((x - F.x) * F.tx + (y - F.y) * F.ty - t.a) / step, z + o * tilt]; };
  for (const { p } of own) for (const q of [p[2], p[3]]) { const [i, y] = uv(q), a = Math.floor(i); if (a < -1) continue; for (let j = Math.max(0, a - 1); j <= a + 1 && j < H.length; j++) H[j] = Math.max(H[j], y); }
  return faces.filter(({ p, n, decal }) => {
    if (!decal || p.length !== 4 || Math.abs(n[2]) > 0.1) return true;
    let z0 = Infinity, z1 = -Infinity, u0 = Infinity, u1 = -Infinity, y0 = Infinity;
    for (const q of p) { const [i, y] = uv(q); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); u0 = Math.min(u0, i); u1 = Math.max(u1, i); y0 = Math.min(y0, y); }
    // (as high as a window, a row of them or a door; not a wall, nor the dark band at its foot)
    if (z1 - z0 < 0.9 || z1 - z0 > 2.6) return true;
    for (let j = Math.max(0, Math.floor(u0)); j <= u1 && j < H.length; j++) if (H[j] > y0 + 0.15) return false;
    return true;
  });
}
/** The scanned trees that stand between the course and a building, far to near: how far along from it and how high in its own picture's pixels
 * @param {any[]} trees @param {Stood} t @param {number} from past this (m from the course) @param {Stood[]} [nearer] buildings before it: a tree that is before one of
 * them too is in that one's picture (in both, the nearer wall cut it down the middle) @returns {{ t: any, x: number, h: number, o: number }[]} */
export function treesBefore(trees, t, from, nearer = []) {
  const out = [];
  for (const q of trees) {
    const c = q.L?.shrub || q.h < 3 ? null : standsBefore(q, t, from);
    if (!c || nearer.some((o) => standsBefore(q, o, from))) continue;
    // (a landmark's front is left clear, with trees by its sides: some stand in the way of all of it)
    if (t.mark && c.u > t.a + 0.12 * (t.b - t.a) && c.u < t.b - 0.12 * (t.b - t.a)) continue;
    out.push({ t: q, x: c.u * t.k, h: c.h * t.k, o: c.o });
  }
  return out.sort((a, b) => b.o - a.o).slice(-60);
}
/** where a tree is before a building, any of it: how far along (m there), how high, and how far from the course @param {any} q @param {Stood} t @param {number} from */
function standsBefore(q, t, from) {
  const { F } = t, u = (q.x - F.x) * F.tx + (q.y - F.y) * F.ty, o = (q.x - F.x) * F.ty - (q.y - F.y) * F.tx + F.edge;
  if (o < Math.max(from, t.l * 0.35) || o > t.l + 1) return null;
  const r = farScale(o) / farScale(t.l), h = q.h * r; // (nearer, so bigger, and farther to the side)
  return u * r < t.a - 0.4 * h || u * r > t.b + 0.4 * h ? null : { u: u * r, h, o };
}
/** how long ago one was used: 50 if it never was @param {number[]} had @param {(h: number) => boolean} is */
const apart = (had, is) => { const at = had.findLastIndex(is); return at < 0 ? 50 : had.length - at; };
/** Which of its kind's shapes each tree has, and whether it is turned around: the one of them that was used longest ago along the course, and never its
 * neighbor's, so no two alike are near each other @param {{ x: number, kind: string, shapes: number, own: number }[]} trees x: where along the course; shapes: how
 * many its kind has; own: the one it has in the behind view @returns {{ v: number, turned: boolean }[]} */
export function unlike(trees) {
  const out = trees.map(() => ({ v: 0, turned: false })), used = /** @type {Map<string, number[]>} */ (new Map());
  for (const i of [...trees.keys()].sort((a, b) => trees[a].x - trees[b].x)) {
    const { kind, shapes: n, own } = trees[i];
    if (!n) continue;
    const had = used.get(kind) ?? used.set(kind, []).get(kind) ?? [], last = had[had.length - 1] ?? -1;
    let best = -1, since = -1;
    for (let q = 0; q < 2 * n; q++) {
      const c = ((own + (q >> 1)) % n) * 2 + (q & 1), ago = apart(had, (h) => h >> 1 === c >> 1) * 99 + apart(had, (h) => h === c); // (each shape once, before any again turned around)
      if (n > 1 && last >> 1 === c >> 1 && last >= 0) continue;
      if (ago > since) { best = c; since = ago; }
    }
    had.push(best); if (had.length > 4 * n) had.shift();
    out[i] = { v: best >> 1, turned: (best & 1) === 1 };
  }
  return out;
}
/** @param {HTMLCanvasElement} s @returns {HTMLCanvasElement} */
function mirrored(s) {
  const c = document.createElement('canvas'), x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true })); c.width = s.width; c.height = s.height;
  x.translate(s.width, 0); x.scale(-1, 1); x.drawImage(s, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

/**
 * Where snow comes to lie on a picture, what takes the least of it first (sideBuilt.js snowOn). @param {Pic} p @param {CanvasRenderingContext2D} x the picture as it is with
 * the trees before it: on those none is put @param {number} left @param {number} up where p is in it @param {number} k pixels a meter @returns {import('./sideBuilt.js').Lying | null}
 */
// eslint-disable-next-line max-params -- a picture, and where it is
export function lying({ px, w, h, white }, x, left, up, k) {
  if (!white?.some(Boolean)) return null;
  const now = new Uint32Array(x.getImageData(left, up, w, h).data.buffer), /** @type {[number, number][]} */ L = [];
  for (let i = 0; i < white.length; i++) if (white[i] && now[i] === px[i]) L.push([i, needAt((i % w) / k, (Math.floor(i / w) * 3) / k)]); // (a roof's meters up the picture are fewer than they are on it)
  L.sort((a, b) => a[1] - b[1]);
  return { box: [left, up, w, h], at: Uint32Array.from(L, (q) => q[0]), need: Float32Array.from(L, (q) => q[1]), was: Uint32Array.from(L, (q) => px[q[0]]), white: Uint32Array.from(L, (q) => white[q[0]]), n: 0, lies: 0 };
}

/** Stands and paints them, a few milliseconds' worth a step @param {Scene} sc @param {Built} B @returns {Generator<unknown, void>} WAIT where all there is left to do is a worker's */
export function* work(sc, B) {
  if (!B.list.length) yield* stand(sc, B);
  { const tr = sc.track, w = /** @type {any} */ (sc.chase), way = []; for (let m = 0; ; m = Math.min(tr.D, m + 4)) { const a = w.at(m); way.push({ m, x: a.x, y: a.y, tx: a.tx, ty: a.ty, edge: tr.widthAt(m) / 2 }); if (m >= tr.D) break; } B.beside = yield* layBeside(lidarOf(sc.course.id)?.osm, way, B.top); }
  const v = /** @type {any} */ (sc.chase), land = landOf(v), air = hexToRgb(sc.theme.sky[1]), fog = sc.course.weather === 'fog', snowy = !!sc.race.weather?.canSnow, trees = [...(v.aTrees?.values() ?? [])].flat();
  /** @type {Map<string, HTMLCanvasElement>} */ const T = new Map(), /** the trees before the air's color is over them @type {Map<string, HTMLCanvasElement>} */ BARE = new Map();
  // (each at the size it has at the speed the race is run at)
  const ppm = sc.basePpm * sc.zoomTarget * sc.dpr;
  /** @type {Map<string, Stood[]>} */ const had = new Map();
  // the trees before each, those nearer than another building in that one's picture; and a look for each tree
  const shapes = (/** @type {any} */ q) => sc.sprites[q.kind] ?? sc.side?.main, before = /** @type {Map<Stood, ReturnType<typeof treesBefore>>} */ (new Map()), look = /** @type {Map<any, { v: number, turned: boolean }>} */ (new Map());
  for (const t of B.list) {
    if (t.l <= B.top) break;
    t.k = ppm * sizeOf(sc, B, t); before.set(t, t.loose ? [] : treesBefore(trees, t, B.top, B.list.filter((o) => !o.loose && o.l < t.l && o.l > B.top && Math.abs(o.s - t.s) < 60)));
    yield;
  }
  const all = new Map([...before].flatMap(([t, G]) => G.map((g) => [g.t, t.s + g.x / t.k]))), T1 = [...all.keys()];
  for (const [i, q] of unlike(T1.map((q) => ({ x: all.get(q) ?? 0, kind: String(q.kind), shapes: shapes(q)?.length ?? 0, own: q.v }))).entries()) look.set(T1[i], q);
  yield;
  const drawn = treesAhead(B.list.flatMap((t) => (before.get(t) ?? []).map((g) => treeOf(g))));
  /** which tree g is: its plan, how high it is drawn and whether turned around, and its name @param {{ t: any, h: number }} g */
  function treeOf(g) {
    const { v, turned } = look.get(g.t) ?? { v: 0, turned: false }, h = Math.round(g.h / 2) * 2;
    return { plan: /** @type {any} */ (shapes(g.t)?.[v])?.plan, h, sun: turned ? -sc.sunDir : sc.sunDir, turned, as: `${g.t.kind}|${v}|${turned}|${h}` }; // (turned around, its light is on the sun's side again)
  }
  /** those being painted @type {Set<Stood>} */ const busy = new Set();
  // (the buildings first, and they can be shown: then the cars, poles and goals; a few at once, so that there is something to do while a worker has one)
  for (const loose of [false, true]) {
    /** @type {Generator<unknown, void>[]} */ let on = [];
    for (const L = B.list.filter((o) => !!o.loose === loose), I = L[Symbol.iterator]();;) {
      while (on.length < (workerOn() && !driving() ? AT_ONCE : 1)) { const t = I.next().value; if (!t) break; on.push(one(t)); }
      if (!on.length) break;
      let idle = true;
      const left = [];
      for (const g of on) { const q = g.next(); if (!q.done) left.push(g); if (q.done || q.value !== WAIT) { idle = false; yield; } }
      on = left;
      if (idle) yield WAIT;
    }
    B.ready = true;
  }
  if (workerOn()) restWorkers(); // (all race long there is nothing more for them: buildPool.js)
  /** @param {Stood} t @returns {Generator<unknown, void>} */
  function* one(t) {
    // (the course comes by here again, on its next lap: the one picture does for both)
    const seen = had.get(t.name) ?? [], twin = t.l > B.top && seen.find((o) => alike(o, t)), late = () => (sc.race?.t ?? 0) > 0 && sc.frameNo - B.seen < 3; // (with the race on: once it is out of the picture)
    if (twin) { while (busy.has(twin)) yield WAIT; t.cv = twin.cv; t.k = twin.k; t.ox = twin.ox; t.oy = twin.oy; t.z = twin.z; t.up = twin.up; t.snow = twin.snow; if (late()) t.wait = true; return; }
    had.set(t.name, [...seen, t]); busy.add(t);
    const far = t.l > B.top, k = (t.k = ppm * sizeOf(sc, B, t)), deep = far ? 0.3 : 3;
    const haze = Math.min(0.75, (far ? 0.12 + t.l / 900 : 0.15 * clamp((t.l - 6) / (B.top - 6), 0, 1)) * (fog ? 2.2 : 1));
    const tilt = tiltOf(t, far), own = t.loose ? (t.z = land((t.foot[0][0][0] + t.foot[0][2][0]) / 2, (t.foot[0][0][1] + t.foot[0][2][1]) / 2), []) : bank(t, land, far ? deep : 0, tilt), p = yield* paintSide([...clearOf(t.faces(), own, t, tilt), ...own], t.F, { k, z: t.z, l: t.l, tilt, deep, fine: k > 3, air, haze, snowy });
    t.cv = null; t.snow = null;
    if (p) {
      yield;
      if (own.length) yield* bankSteps(p.px, p.w, GROUND, { theme: sc.theme, air: sc.theme.sky[1], foot: p.oy, k, s: t.s - p.ox / k, l: t.l, haze });
      const G = before.get(t) ?? [], left = Math.ceil(Math.max(0, ...G.map((g) => g.h * 0.5 - g.x - p.ox))), up = Math.ceil(Math.max(0, ...G.map((g) => g.h + 2 - p.oy)));
      const right = Math.ceil(Math.max(0, ...G.map((g) => g.h * 0.5 + g.x + p.ox - p.w))), cv = document.createElement('canvas'); cv.width = p.w + left + right; cv.height = p.h + up;
      const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d', { willReadFrequently: true }));
      const im = new ImageData(new Uint8ClampedArray(/** @type {ArrayBuffer} */ (p.px.buffer)), p.w, p.h), rows = Math.ceil(PIECE / p.w);
      for (let r = 0; r < p.h; r += rows) { x.putImageData(im, left, up, 0, r, p.w, rows); yield; }
      t.ox = p.ox + left; t.oy = p.oy + up; t.up = p.oy / k;
      for (const g of G) {
        const q = treeOf(g), air2 = Math.round(haze * 20) / 20;
        if (!q.plan || q.h < 4) continue;
        const key = `${q.as}|${air2}`;
        let s = T.get(key);
        if (!s) {
          // (drawn once a size, then a copy for each far-off building's air: the same few trees were drawn over and over)
          let b = BARE.get(q.as);
          if (!b) { BARE.set(q.as, (b = yield* drawn(q))); yield; }
          s = document.createElement('canvas'); s.width = b.width; s.height = b.height;
          T.set(key, s);
          const y = /** @type {CanvasRenderingContext2D} */ (s.getContext('2d', { willReadFrequently: true }));
          y.drawImage(b, 0, 0); y.globalCompositeOperation = 'source-atop'; y.fillStyle = `rgba(${air.map(Math.round).join()},${air2})`; y.fillRect(0, 0, s.width, s.height);
          yield;
        }
        x.drawImage(s, Math.round(t.ox + g.x - s.width / 2), t.oy - s.height);
      }
      t.cv = cv;
      if (p.white) { yield; t.snow = lying(p, x, left, up, k); snowOn(sc, t, true); }
      if (late()) t.wait = true;
    }
    busy.delete(t);
  }
}
/** @typedef {{ plan: any, h: number, sun: number, turned: boolean, as: string }} Tree */
/** how many trees are drawn at a time, and how long one is waited for before it is drawn here after all (ms) */ const LOT = 24, PATIENCE = 4000;
/** Trees drawn by a worker in the order they will be wanted, a lot at a time (sideJobs.js treePics), or here where there is none @param {Tree[]} list @returns {(q: Tree) => Generator<unknown, HTMLCanvasElement>} */
function treesAhead(list) {
  const all = [...new Map(list.filter((q) => q.plan && q.h >= 4).map((q) => [q.as, q])).values()], at = new Map(all.map((q, i) => [q.as, i])), /** @type {import('./buildPool.js').Job[]} */ jobs = [];
  const more = () => {
    const n = jobs.length, L = all.slice(n * LOT, (n + 1) * LOT);
    if (L.length && workerOn() && !driving() && (!n || jobs[n - 1].done)) jobs.push(job('sideTrees', [L.map((q) => [q.plan, q.h, q.sun, q.turned]), document.baseURI]));
  };
  more();
  return function* (q) {
    const i = at.get(q.as) ?? -1, k = Math.floor(i / LOT);
    for (const t0 = performance.now(); i >= 0 && all[i].plan === q.plan && workerOn() && !driving() && performance.now() - t0 < PATIENCE;) {
      more();
      const j = jobs[k];
      if (j?.done) return canvasOf(j.value[i % LOT]);
      if (j && !j.sent) break;
      yield WAIT;
    }
    const c = pixelTree(q.plan, q.h, q.sun);
    return q.turned ? mirrored(c) : c;
  };
}
/** @param {import('./sideJobs.js').Pic} p @returns {HTMLCanvasElement} */
function canvasOf({ w, h, px }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d', { willReadFrequently: true })?.putImageData(new ImageData(new Uint8ClampedArray(/** @type {ArrayBuffer} */ (px.buffer)), w, h), 0, 0);
  return c;
}
