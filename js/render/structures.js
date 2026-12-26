// What is built on a course, as closed solids standing on the ground as drawn (solids.js): Mt. SAC's stadium,
// footbridge, tower, scoreboard and walls, a venue's buildings (js/data/aerials.js), mills, bridges' curbs and rails, the
// team tents, buses and cars. Each is made once, from its real footprint, with its ends, back and top, and for a bridge
// what leads up to it; the 3D view sends them to the card once (chaseGL.js structMesh), and draws nothing of them
// afresh each frame. tools/structures.mjs lists and measures every one on every course; tests/structures.test.js holds
// them, and any new course's, to being whole.

import { clamp, shade } from '../util.js';
import { Solids, lit } from './solids.js';
import { rnd as H1 } from './pixelGround.js';
import { kitFor } from './runner.js';
import { grandstand } from './oaklawn.js';
import { GAUNTLET_WALL, RAIL, TRACK0, onStretch } from './mtsacProps.js';
import { alongside, railOut, onLink, trackAt } from './xcTracks.js';
import { placeLandmarks } from './landmarks.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {(x: number, y: number) => number} Land */
/** @typedef {{ x: number, y: number, tx: number, ty: number, z: number }} Frame a place to build from: u meters ahead along
 * (tx, ty), w to its right, heights from z */
/** @typedef {{ u: [number, number], w: [number, number] }} Span */

/** @param {Frame} F @returns {(u: number, w: number, h: number) => P3} */
const placer = (F) => (u, w, h) => [F.x + F.tx * u + F.ty * w, F.y + F.ty * u - F.tx * w, F.z + h];

const CONC = '#c4c0b6', CONC_LT = '#d6d3ca', CONC_DK = '#a8a49a', STEEL = '#9aa2a8', JOINT = '#938f85', WHITE = '#e9e8e4', BRICK = '#9a5a48', GLASS = '#3d4b59';

/**
 * Everything built on the view's course that is there whoever races. @param {View} v once its ground, land and buildings are known (ChaseView.plant)
 * @param {Land} land the ground's height as drawn @returns {Generator<void, import('./solids.js').Structure[]>}
 */
export function* structureSteps(v, land) {
  const S = new Solids(), course = v.sc.course;
  for (const [i, b] of (v.blocks ?? []).entries()) { building(S, b, land, `building ${i}`); if (i % 16 === 15) yield; }
  yield;
  if (course.id === 'mtsac') yield* mtsac(S, v, land);
  if (course.id === 'oaklawn') grandstand(S, land);
  /** @type {Set<string>} */ const at = new Set(); // (one a lap: a race of several laps lists each once a lap, at the one place)
  for (const f of v.sc.track.features ?? []) {
    const lap = v.sc.track.lap, k = `${f.type} ${Math.round(((f.at % lap) + lap) % lap)}`;
    if (at.has(k)) continue;
    at.add(k);
    if (f.type === 'mill') mill(S, v, /** @type {any} */ (f), land);
    if (f.type === 'bridge') courseBridge(S, v, /** @type {any} */ (f), land);
  }
  /** @type {Set<number>} */ const decks = new Set();
  for (const d of v.decks ?? []) { const lap = v.sc.track.lap, k = Math.round((((d.at % lap) + lap) % lap) / 4); if (!decks.has(k)) { decks.add(k); pathDeck(S, v, d, land); } }
  if (course.landmarks?.some((l) => l.kind === 'greatballoon')) for (const l of placeLandmarks(course, v)) if (l.kind === 'greatballoon') balloon(S, l, land);
  return S.list;
}
/** What the day of the race brings: its tents, buses and cars. Apart from the rest, which is the same whoever races and is
 * made before the race is (aheadSteps.js). @param {View} v @param {Land} land @returns {Generator<void, import('./solids.js').Structure[]>} */
export function* dayStructureSteps(v, land) {
  const S = new Solids();
  for (const [i, t] of (v.scn?.dayThings() ?? []).entries()) { dayThing(S, t, land, i); if (i % 32 === 31) yield; }
  return S.list;
}

/** what is open under its top: grass beyond it shows */
const SEEN_THROUGH = new Set(['tent', 'light mast', 'tower', 'shade', 'scoreboard']);
/** @typedef {{ p: [number, number][], x0: number, x1: number, y0: number, y1: number, top: number }} Tall the ground something solid covers, its bounds, and the height of its top */
/** @param {[number, number][]} p @param {import('./solids.js').Structure} s @returns {Tall} */
function tallOf(p, s) {
  let [x0, x1, y0, y1, top] = [Infinity, -Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (const f of s.faces) if (!f.fine && !f.decal) for (const q of f.p) if (q[2] > top && q[0] > x0 - 0.3 && q[0] < x1 + 0.3 && q[1] > y0 - 0.3 && q[1] < y1 + 0.3) top = q[2];
  return { p, x0, x1, y0, y1, top };
}
/** those of them within reach of the lens @param {Tall[] | undefined} T @param {{ x: number, y: number }} c @param {number} reach */
export const tallNear = (T, c, reach) => (T ?? []).filter((t) => t.x0 < c.x + reach && t.x1 > c.x - reach && t.y0 < c.y + reach && t.y1 > c.y - reach);
/**
 * Whether one of them stands between the lens c and a spot on the ground (the grass is drawn over the 3D picture: all
 * that lay beyond a pier showed through it). @param {Tall[]} T @param {{ x: number, y: number, z: number }} c @param {number} x @param {number} y @param {number} z
 */
export function behindTall(T, c, x, y, z) { AT3[2] = x; AT3[3] = y; AT3[4] = z; return behindTallAt(T, c, AT3, 0); }
/** a spot's numbers, for behindTall */ const AT3 = [0.5, 0.5, 0.5, 0.5, 0.5];
/** behindTall() of the spot at V[o + 2], V[o + 3], V[o + 4], a tuft's in its row (chaseScenery.js). (Given one by one they were an
 * object each, for every tuft there is, every frame.) @param {Tall[]} T @param {{ x: number, y: number, z: number }} c @param {number[]} V @param {number} o */
export function behindTallAt(T, c, V, o) {
  const x = V[o + 2], y = V[o + 3], z = V[o + 4];
  const dx = x - c.x, dy = y - c.y;
  for (const { p, x0, x1, y0, y1, top } of T) {
    if ((x < x0 && c.x < x0) || (x > x1 && c.x > x1) || (y < y0 && c.y < y0) || (y > y1 && c.y > y1)) continue;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const ex = p[i][0] - p[j][0], ey = p[i][1] - p[j][1], q = dx * ey - dy * ex;
      if (Math.abs(q) < 1e-9) continue;
      const ax = p[j][0] - c.x, ay = p[j][1] - c.y, t = (ax * ey - ay * ex) / q, u = (ax * dy - ay * dx) / q;
      if (t > 0 && t < 1 && u >= 0 && u <= 1 && c.z + (z - c.z) * t < top) return true;
    }
  }
  return false;
}

/**
 * How tall what is built by the course stands, a meter at a time, put in with the scrub (ChaseView.scrub): the tufts of
 * grass are drawn over the 3D picture, and one in a wall or behind it showed through. @param {View} v
 * @param {import('./solids.js').Structure[]} list
 */
export function buildsInScrub(v, list) {
  const clear = v.clearOf(), F = list.flatMap((s) => s.foot.filter((p) => p.some(([x, y], i) => {
    const q = p[(i + 1) % p.length], n = Math.ceil(Math.hypot(q[0] - x, q[1] - y) / 4);
    for (let k = 0; k <= n; k++) if (!clear(x + ((q[0] - x) * k) / (n || 1), y + ((q[1] - y) * k) / (n || 1), 9)) return true;
    return false;
  })).map((p) => ({ p, h: s.kind === 'wall' ? 12 : 40, s })));
  if (!F.length) return;
  v.tall = [...v.tall ?? [], ...F.filter(({ s }) => !SEEN_THROUGH.has(s.kind)).map(({ p, s }) => tallOf(p, s))];
  const S = v.scrub, xs = F.flatMap(({ p }) => p.map((q) => q[0])), ys = F.flatMap(({ p }) => p.map((q) => q[1]));
  const min = (/** @type {number[]} */ a) => a.reduce((m, q) => Math.min(m, q), Infinity), max = (/** @type {number[]} */ a) => a.reduce((m, q) => Math.max(m, q), -Infinity);
  const x0 = Math.floor(Math.min(min(xs) - 2, S?.x0 ?? Infinity)), y0 = Math.floor(Math.min(min(ys) - 2, S?.y0 ?? Infinity));
  const nx = Math.ceil(Math.max(max(xs) + 2, S ? S.x0 + S.nx : -Infinity) - x0), ny = Math.ceil(Math.max(max(ys) + 2, S ? S.y0 + S.ny : -Infinity) - y0), H = new Uint8Array(nx * ny);
  if (S) for (let j = 0; j < S.ny; j++) H.set(S.H.subarray(j * S.nx, (j + 1) * S.nx), (j + S.y0 - y0) * nx + S.x0 - x0);
  const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ h) => { const k = Math.floor(y - y0) * nx + Math.floor(x - x0); if (H[k] < h) H[k] = h; };
  for (const { p, h } of F) {
    // (a row at a time: between each two sides it crosses)
    const Y = p.map((q) => q[1]), by = max(Y);
    for (let y = Math.floor(min(Y)) + 0.5; y < by; y++) {
      /** @type {number[]} */ const C = [];
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y)) C.push(((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]);
      C.sort((a, b) => a - b);
      for (let i = 0; i + 1 < C.length; i += 2) for (let x = Math.ceil(C[i] - 0.5) + 0.5; x < C[i + 1]; x++) put(x, y, h);
    }
    p.forEach(([x, y], i) => { const q = p[(i + 1) % p.length], n = Math.ceil(Math.hypot(q[0] - x, q[1] - y) * 2) || 1; for (let k = 0; k < n; k++) put(x + ((q[0] - x) * k) / n, y + ((q[1] - y) * k) / n, h); });
  }
  v.scrub = { x0, y0, nx, ny, H };
}

/** The roads around a course (OpenStreetMap), a bridge of theirs that would stand in its way (a big race's start can be 80 m
 * across) laid on the ground instead. @param {View} v @param {any[][]} roads [kind, lanes, bits (2: a bridge), x, y, ...]
 * @param {(x: number, y: number) => number} land @returns {Generator<void, any[][]>} a road a step */
export function* clearRoads(v, roads, land) {
  /** @type {any[][]} */ const out = [];
  // (the way is far from most of a road: how far off, at most, a point can be and still count as alongside it)
  let far = 0; for (let p = 0; p < v.lap; p++) far = Math.max(far, v.hwL[p]);
  const F2 = (far + 8) ** 2 + 14 ** 2;
  /** as laid on the ground (a footbridge: its path) @param {any[]} r */
  const laid = (r) => [r[0] === 'f' ? 't' : r[0], r[1], r[0] === 'f' ? r[2] & 8 : r[2] & ~2, ...r.slice(3)];
  const clear = v.clearOf(), D = v.sc.track.D, had = (v.sc.track.features ?? []).filter((f) => f.type === 'bridge');
  /** @type {NonNullable<View['decks']>} */ const decks = [];
  v.decks = decks;
  /** whether the course itself runs over a footbridge (its line is within a few meters of the map's): then its planks and rails are the course's there (v.decks, pathDeck), as
   * wide as it is @param {any[]} r */
  const runsOn = (r) => {
    let len = 0; for (let k = 3; k + 3 < r.length; k += 2) len += Math.hypot(r[k + 2] - r[k], r[k + 3] - r[k + 1]);
    const mx = (r[3] + r[r.length - 2]) / 2, my = (r[4] + r[r.length - 1]) / 2, reach = (len / 2 + far + 6) ** 2;
    /** @type {number[]} */ let on = [];
    let any = false;
    const done = () => {
      if (on.length >= len * 0.5) {
        any = true;
        const a = on[0], b = on[on.length - 1], at = (a + b) / 2;
        if (on.every((s) => v.hw(s) <= 5) && !had.some((f) => Math.abs(f.at - at) < (f.len ?? 20) / 2 + len)) decks.push({ type: 'bridge', at, len: Math.max(4, b - a) });
      }
      on = [];
    };
    for (let s = 0; s <= D; s++) {
      const c = v.at(s);
      let hit = false;
      if ((c.x - mx) ** 2 + (c.y - my) ** 2 < reach) for (let k = 3; k + 3 < r.length && !hit; k += 2) {
        const ux = r[k + 2] - r[k], uy = r[k + 3] - r[k + 1], l = Math.hypot(ux, uy) || 1, t = ((c.x - r[k]) * ux + (c.y - r[k + 1]) * uy) / l;
        hit = t > -1 && t < l + 1 && Math.abs((c.x - r[k]) * uy - (c.y - r[k + 1]) * ux) / l < v.hw(s) + 5.5 && Math.abs(ux * c.tx + uy * c.ty) / l > 0.75;
      }
      if (hit) on.push(s); else if (on.length) done();
    }
    if (on.length) done();
    return any;
  };
  /** @param {any[]} r */
  const one = (r) => {
    if (!(r[2] & 2)) return r;
    if (r[0] === 'f' && runsOn(r)) return ['u', 8, 0, ...r.slice(3)]; // (not drawn, but no tuft or tree grows there)
    const room = r[0] === 'f' ? r[1] / 2 + 0.9 : 5, n = r.length, z0 = land(r[3], r[4]), z1 = land(r[n - 2], r[n - 1]);
    /** how high a footbridge's planks are there: from one end to the other @param {number} x @param {number} y */
    const deck = (x, y) => { const a = Math.hypot(x - r[3], y - r[4]), b = Math.hypot(x - r[n - 2], y - r[n - 1]); return z0 + ((z1 - z0) * a) / (a + b || 1); };
    for (let k = 3; k + 3 < n; k += 2) {
      const m = Math.ceil(Math.hypot(r[k + 2] - r[k], r[k + 3] - r[k + 1]) / 4) || 1;
      for (let i = 0; i <= m; i++) {
        const x = r[k] + ((r[k + 2] - r[k]) * i) / m, y = r[k + 1] + ((r[k + 3] - r[k + 1]) * i) / m;
        if (onLink(v, x, y, room)) return laid(r);
        for (let p = 0; p < v.lap; p += 2) if ((x - v.X[p]) ** 2 + (y - v.Y[p]) ** 2 < F2 && alongside(v, p, x, y, room) > 0 && (r[0] === 'f' ? deck(x, y) - land(x, y) : Math.max(z0, z1) - land(v.X[p], v.Y[p])) < 3) return laid(r);
      }
    }
    return r;
  };
  /** a path cut where the course is: worn ground beside it, not over it @param {any[]} r @returns {any[][]} */
  const cut = (r) => {
    /** @type {any[][]} */ const L = [];
    /** @type {number[]} */ let on = [];
    const end = (/** @type {number} */ f) => { if (on.length >= 4) L.push([r[0], r[1], f, ...on]); on = []; };
    for (let k = 3; k + 3 < r.length; k += 2) {
      const m = Math.ceil(Math.hypot(r[k + 2] - r[k], r[k + 3] - r[k + 1]) / 2) || 1;
      for (let i = 0; i < m + (k + 5 >= r.length ? 1 : 0); i++) {
        const x = r[k] + ((r[k + 2] - r[k]) * i) / m, y = r[k + 1] + ((r[k + 3] - r[k + 1]) * i) / m;
        if (clear(x, y, r[1] / 2 + 0.3)) on.push(x, y); else end(r[2] | 4);
      }
    }
    end(r[2]);
    return L;
  };
  /** whether the course goes by within 26 m of an end of a bridge over a road, straight on: its ramp there is steep, to be down before it @param {any[]} r */
  const near = (r) => [[3, 5], [r.length - 2, r.length - 4]].some(([a, b]) => {
    const ux = r[a] - r[b], uy = r[a + 1] - r[b + 1], l = Math.hypot(ux, uy) || 1;
    for (let d = 1; d <= 26; d++) if (!clear(r[a] + (ux * d) / l, r[a + 1] + (uy * d) / l, r[1] / 2 + 0.5)) return true;
    return false;
  });
  for (const r of roads) {
    const path = r[0] === 't' || r[0] === 'b';
    if (path) out.push(...cut(r));
    else { const q = one(r); if (r[0] === 'f' && q[0] === 't') out.push(...stopped(r, q, clear, cut)); else out.push(q === r && r[0] === 'f' && r[2] & 4 && near(r) ? [r[0], r[1], r[2] | 16, ...r.slice(3)] : q); }
    if (r[2] & 2 || path) yield;
  }
  return out;
}

/** a footbridge that comes out onto the course stops at its edge, if most of it is clear; else it is a path on the ground
 * @param {any[]} r as it is @param {any[]} g laid on the ground @param {(x: number, y: number, m: number) => boolean} clear
 * @param {(r: any[]) => any[][]} cut @returns {any[][]} */
function stopped(r, g, clear, cut) {
  /** @type {number[]} */ const P = [];
  for (let k = 3; k + 3 < r.length; k += 2) {
    const m = Math.ceil(Math.hypot(r[k + 2] - r[k], r[k + 3] - r[k + 1])) || 1;
    for (let i = 0; i < m + (k + 5 >= r.length ? 1 : 0); i++) P.push(r[k] + ((r[k + 2] - r[k]) * i) / m, r[k + 1] + ((r[k + 3] - r[k + 1]) * i) / m);
  }
  const n = P.length / 2;
  let a = 0, b = 0;
  for (let i = 0, from = 0; i <= n; i++) if (i === n || !clear(P[2 * i], P[2 * i + 1], r[1] / 2 + 0.5)) { if (i - from > b - a) { a = from; b = i; } from = i + 1; }
  if (b - a < 6 || b - a < n * 0.6) return [g];
  const rest = [P.slice(0, 2 * a + 2), P.slice(2 * b - 2)].filter((p) => p.length >= 4).flatMap((p) => cut([...g.slice(0, 3), ...p]));
  return [[...r.slice(0, 3), ...P.slice(2 * a, 2 * b)], ...rest];
}

/** The houses around a course (OpenStreetMap) that stand clear of it: one mapped over it (a finish tent, a stand, a footprint
 * a few meters out) was a wall across the way. @param {View} v @param {number[][]} blds @returns {number[][]} */
export function clearHouses(v, blds) {
  const clear = v.clearOf(), { X, Y, hwL, n: lap } = v.ways();
  // (most are nowhere near it: the 64 m squares it comes within a square of)
  /** @type {Set<number>} */ const by = new Set(), sq = (/** @type {number} */ x, /** @type {number} */ y) => Math.floor(x / 64) * 100003 + Math.floor(y / 64);
  for (let p = 0; p < lap; p += 8) for (const i of [-64, 0, 64]) for (const j of [-64, 0, 64]) by.add(sq(X[p] + i, Y[p] + j));
  return blds.filter((b) => {
    let far = true, big = 0;
    for (let k = 1; k + 1 < b.length && far; k += 2) {
      const e = k + 3 < b.length ? k + 2 : 1, n = Math.ceil(Math.max(Math.abs(b[e] - b[k]), Math.abs(b[e + 1] - b[k + 1])) / 60) || 1;
      big = Math.max(big, Math.abs(b[k] - b[1]), Math.abs(b[k + 1] - b[2]));
      for (let i = 0; i < n; i++) if (by.has(sq(b[k] + ((b[e] - b[k]) * i) / n, b[k + 1] + ((b[e + 1] - b[k + 1]) * i) / n))) far = false;
    }
    if (far && big < 120) return true; // (a bigger one could be all around it)
    const p = /** @type {[number, number][]} */ ([]);
    for (let k = 1; k + 1 < b.length; k += 2) p.push([b[k], b[k + 1]]);
    for (let i = 0; i < p.length; i++) {
      const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2);
      for (let k = 0; k < n; k++) if (!clear(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, 0.8)) return false;
    }
    // (the course wholly inside one: a hall's outline)
    const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])), y0 = Math.min(...p.map((q) => q[1])), y1 = Math.max(...p.map((q) => q[1]));
    if ((x1 - x0) * (y1 - y0) > 400) for (let q = 0; q < lap; q += Math.max(2, Math.floor(hwL[q]))) if (X[q] > x0 && X[q] < x1 && Y[q] > y0 && Y[q] < y1 && inside(p, X[q], Y[q])) return false;
    return true;
  });
}

/** whether a point is on ground a structure covers, or within m of it @param {import('./solids.js').Structure[]} list
 * @returns {(x: number, y: number) => boolean} */
export function builtOn(list) {
  const P = list.flatMap((s) => s.foot).map((p) => ({ p, x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])) }));
  return (x, y) => P.some(({ p, x0, x1, y0, y1 }) => x > x0 && x < x1 && y > y0 && y < y1 && inside(p, x, y));
}
/** @param {[number, number][]} p @param {number} x @param {number} y */
function inside(p, x, y) {
  let o = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) o = !o;
  return o;
}

// ---------------------------------------------------------------- without a graphics card
/** @type {WeakMap<object, { x: number, y: number, F: { p: P3[], n: P3, col: string, x: number, y: number, z: number }[] }[]>} */
const CELLS = new WeakMap();
/**
 * The structures as things drawn on the canvas (no WebGL2 there): their faces by the 8 m of ground they stand on, each lot
 * sorted in with the runners and the trees, those facing the lens far to near.
 * @param {View} v @param {import('./solids.js').Structure[]} list @param {import('./chase.js').Item[]} items
 */
export function structItems(v, list, items) {
  const S = v._S ?? [];
  if (!S.length || !list.length) return;
  let C = CELLS.get(list);
  if (!C) {
    C = [];
    for (const s of list) {
      /** @type {Map<string, { x: number, y: number, F: any[] }>} */ const M = new Map();
      for (const f of s.faces) {
        if (f.fine || s.kind === 'course bridge') continue; // (its rails are drawn with the course: chaseProps.js railings)
        const m = [0, 1, 2].map((k) => f.p.reduce((a, q) => a + q[k], 0) / f.p.length), key = `${Math.floor(m[0] / 8)}|${Math.floor(m[1] / 8)}`, k = lit(f.n) * 255;
        let c = M.get(key);
        if (!c) { M.set(key, (c = { x: 0, y: 0, F: [] })); C.push(c); }
        c.F.push({ p: f.p, n: f.n, col: `#${f.c.map((q) => Math.min(255, Math.round(q * k)).toString(16).padStart(2, '0')).join('')}`, x: m[0], y: m[1], z: m[2] });
      }
      for (const c of M.values()) { c.x = c.F.reduce((a, f) => a + f.x, 0) / c.F.length; c.y = c.F.reduce((a, f) => a + f.y, 0) / c.F.length; }
    }
    CELLS.set(list, C);
  }
  for (const c of C) {
    const f = v.ahead(c.x, c.y, 60);
    if (!f || f < 3 || f > 900) continue;
    items.push({ s: v.sAtDepth(S, Math.max(4, f)), d: Math.max(4, f), land: true, k: 'scn', wx: c.x, wy: c.y, draw: (ctx, fog) => {
      const { x, y, z } = v.cam, L = [];
      for (const q of c.F) if ((x - q.x) * q.n[0] + (y - q.y) * q.n[1] + (z - q.z) * q.n[2] > 0) L.push({ q, d: Math.hypot(q.x - x, q.y - y, q.z - z) });
      L.sort((a, b) => b.d - a.d);
      for (const { q, d } of L) v.poly(ctx, q.p, fog(q.col, d));
    } });
  }
}

// ---------------------------------------------------------------- pieces
/** a box between u0..u1, w0..w1, h0..h1 @param {Solids} S @param {ReturnType<typeof placer>} P @param {number[]} b [u0, u1, w0, w1, h0, h1]
 * @param {string} col @param {{ top?: string, fine?: boolean }} [o] */
function box(S, P, [u0, u1, w0, w1, h0, h1], col, { top = col, fine = false } = {}) {
  const f = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]];
  S.loft([f.map(([u, w]) => P(u, w, h0)), f.map(([u, w]) => P(u, w, h1))], col, { cap: top, fine });
}
/** a shape in (w, h) drawn out from u0 to u1, closed at both ends @param {Solids} S @param {ReturnType<typeof placer>} P
 * @param {number} u0 @param {number} u1 @param {number[][]} prof @param {import('./solids.js').Col} col
 * @param {{ cap?: string, fine?: boolean }} [o] */
const drawn = (S, P, u0, u1, prof, col, o) => S.loft([u0, u1].map((u) => prof.map(([w, h]) => P(u, w, h))), col, o);
/** a rail on posts through points a, b, ... each on what it stands on @param {Solids} S @param {P3[]} pts @param {string} col
 * @param {{ h?: number, gap?: number, bars?: number[], t?: number }} [o] */
function railing(S, pts, col, { h = 1.05, gap = 2.4, bars = [1, 0.55], t = 0.06 } = {}) {
  const up = (/** @type {P3} */ p, /** @type {number} */ d) => /** @type {P3} */ ([p[0], p[1], p[2] + d]);
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / gap));
    for (const k of bars) S.beam(up(a, h * k), up(b, h * k), t, t, col, true);
    for (let k = i ? 1 : 0; k <= n; k++) {
      const p = /** @type {P3} */ ([0, 1, 2].map((q) => a[q] + ((b[q] - a[q]) * k) / n));
      S.beam(up(p, -0.1), up(p, h), t, t, col, true);
    }
  }
}
/**
 * The joints between a concrete wall's castings: a line up it every 2.4 m or so and one along it at each lift's height
 * (a big blank face read as a sheet of card close by). Seen from near only.
 * @param {Solids} S @param {(a: number, h: number, o: number) => P3} at a point of the wall, a along it, h up, o out from it
 * @param {number} a0 @param {number} a1 @param {number} foot @param {(a: number) => number} top the wall's top at a
 */
// eslint-disable-next-line max-params -- a wall's face
function joints(S, at, a0, a1, foot, top) {
  const n = Math.max(1, Math.round((a1 - a0) / 2.4)), A = Array.from({ length: n + 1 }, (_, i) => a0 + ((a1 - a0) * i) / n), T = 0.07;
  const o = at(a0, 0, 0), e = at(a0, 0, 1), w = at(a1, 0, 0), turn = (w[0] - o[0]) * (e[1] - o[1]) - (w[1] - o[1]) * (e[0] - o[0]) > 0; // (which way around is outward)
  const quad = (/** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ h0, /** @type {number} */ h1) => {
    const q = [[x0, h0], [x1, h0], [x1, h1], [x0, h1]].map(([a, h]) => at(a, h, 0.02));
    S.face(turn ? q.reverse() : q, JOINT, true);
  };
  for (const a of A.slice(1, -1)) if (top(a) - foot > 0.8) quad(a - T / 2, a + T / 2, foot, Math.min(top(a - T / 2), top(a + T / 2)) - 0.02);
  for (let h = foot + 2.6; h < foot + 30; h += 2.4) for (let i = 0; i < n; i++) {
    // (as far along its piece as the wall is higher than that)
    let x0 = A[i], x1 = A[i + 1];
    while (x0 < x1 && top(x0) < h + 0.15) x0 += 0.2;
    while (x1 > x0 && top(x1) < h + 0.15) x1 -= 0.2;
    if (x1 - x0 > 0.3) quad(x0, x1, h, h + T);
  }
}
/**
 * A stair on a solid base: from its top (at a, height top) going toward (du, dw) down to the ground, or to height `to`.
 * @param {Solids} S @param {ReturnType<typeof placer>} P @param {{ u: number, w: number, du: number, dw: number, top: number,
 *   to?: number, wide: number, run?: number, base: number }} o base: how low its foot is set
 * @param {(u: number, w: number) => number} ground heights in the frame @returns {[number, number, number]} where its foot is
 */
function stair(S, P, { u, w, du, dw, top, to, wide, run = 0.42, base }, ground) {
  const RISE = 0.26, /** @type {number[][]} */ prof = [[-0.2, top], [0, top]]; // (its top set back into what it leads down from)
  let t = 0, h = top;
  for (let i = 0; i < 120; i++) {
    const g = to ?? ground(u + du * (t + run), w + dw * (t + run));
    if (h - RISE <= g + 0.05) break;
    h -= RISE; prof.push([t, h], [t + run, h]); t += run;
  }
  prof.push([t, base], [-0.2, base]);
  // (across it: square to the way it goes)
  const ring = (/** @type {number} */ e) => prof.map(([d, z]) => P(u + du * d - dw * e, w + dw * d + du * e, z));
  S.loft([ring(-wide / 2), ring(wide / 2)], (k) => (k % 2 === 0 || k > prof.length - 4 ? CONC : CONC_LT), { cap: CONC_DK });
  for (const sg of [-1, 1]) joints(S, (d, z, o) => { const e = sg * (wide / 2 + o); return P(u + du * d - dw * e, w + dw * d + du * e, z); }, 0, t, base, (d) => top - RISE * Math.min(Math.round(t / run), Math.floor(d / run + 1.001)));
  for (const e of [-wide / 2 + 0.08, wide / 2 - 0.08]) {
    const q = (/** @type {number} */ d, /** @type {number} */ z) => P(u + du * d - dw * e, w + dw * d + du * e, z);
    railing(S, [q(0.1, top), q(Math.max(0.3, t - run / 2), h)], STEEL);
  }
  return [u + du * t, w + dw * t, h];
}

// ---------------------------------------------------------------- a venue's buildings
const WALLS = ['#c9b99a', '#b8ab95', '#a89478', '#bfb4a2', '#c4a882']; // stucco and block in sun
const ROOF = '#a9a59b', DECK = '#dedad2', DECK_IN = '#3b3d40';
/**
 * A building from its footprint: walls down into the lowest ground under it, a roof with its cornice, a band of windows a
 * story broken by piers; a big low one an open parking structure, slab edges and parapets over dark decks.
 * @param {Solids} S @param {import('./aerialBuildings.js').Block} b @param {Land} land @param {string} name
 */
function building(S, b, land, name) {
  const pts = b.sign < 0 ? b.pts.slice().reverse() : b.pts, n = pts.length, zs = pts.map(([x, y]) => land(x, y));
  S.begin('building', name).foot.push(pts);
  const z = b.z, top = Math.max(z + b.h, Math.max(...zs) + 2.6) + (b.deck ? 1.05 : 0), h = top - z;
  const base = WALLS[Math.abs(Math.round(b.cx * 7.31 + b.cy * 3.17)) % WALLS.length], col = b.deck ? DECK : base;
  S.prism(pts, Math.min(z, ...zs) - 0.5, top, col, b.deck ? '#9c9a94' : ROOF);
  const levels = b.deck ? Math.max(2, Math.round((h - 1.05) / 3)) : Math.max(1, Math.round(h / 3.8)), fh = (b.deck ? h - 1.05 : h) / levels;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [cx, cy] = pts[(i + 1) % n], len = Math.hypot(cx - ax, cy - ay);
    if (len < 0.05) continue;
    const ex = (cx - ax) / len, ey = (cy - ay) / len, nx = ey, ny = -ex;
    /** what lies on the wall, from a0 to a1 along it, h0 to h1 up, `out` proud of it */
    const on = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ h0, /** @type {number} */ h1, /** @type {number} */ out, /** @type {string} */ c, fine = false) =>
      S.face([[a0, h0], [a1, h0], [a1, h1], [a0, h1]].map(([a, t]) => /** @type {P3} */ ([ax + ex * a + nx * out, ay + ey * a + ny * out, z + t])), c, fine);
    if (!b.deck) { on(0, len, h - 0.45, h, 0.12, shade(base, 0.14)); on(0, len, 0, 0.5, 0.12, shade(base, -0.24)); }
    if (len < 4) continue;
    const ins = b.deck ? 0.5 : Math.min(len * 0.12, 1.2), bays = Math.max(1, Math.round(len / (b.deck ? 8.5 : 3.5)));
    for (let f = 0; f < levels; f++) {
      const t0 = b.deck ? f * fh + (f ? 1.05 : 0.2) : f * fh + fh * 0.32, t1 = b.deck ? (f + 1) * fh - 0.35 : f * fh + fh * 0.78;
      if (t1 - t0 < 0.6) continue;
      on(ins, len - ins, t0, t1, 0.12, b.deck ? DECK_IN : GLASS);
      const w = b.deck ? 0.28 : 0.24, step = (len - 2 * ins) / bays;
      for (let k = 1; k < bays; k++) on(ins + k * step - w, ins + k * step + w, t0, t1, 0.2, col, true);
    }
    if (b.deck && len > 24) for (let a = 12; a < len - 6; a += 24) {
      const q = /** @type {P3} */ ([ax + ex * a - nx * 0.4, ay + ey * a - ny * 0.4, top - 0.2]);
      S.beam(q, [q[0], q[1], top + 5.5], 0.14, 0.14, '#8a8d90');
      S.beam([q[0] - nx * 1.2, q[1] - ny * 1.2, top + 5.5], [q[0] + nx * 0.5, q[1] + ny * 0.5, top + 5.5], 0.3, 0.14, '#8a8d90');
    }
  }
}

// ---------------------------------------------------------------- Mt. SAC
/** Hilmer Lodge Stadium's own frame: the home straight 48 m before the line, ahead the way it is run. Its stands' real
 * footprints (OpenStreetMap ways 1224943225 and 1224943224) are in it, so they stand by the track in every race, the
 * longer ones' stadium swung around with it. @param {View} v @returns {Frame} */
function lodgeFrame(v) {
  const s = v.sc.track.D - 48, a = v.at(s);
  return { x: a.x, y: a.y, tx: a.tx, ty: a.ty, z: v.z(s) };
}
/** the longest stretch of u0..u1 (at least `min`) whose ground, out from w0 to w1, no stretch of the course comes over
 * (raced further than a lap the course swings the stadium over the Gauntlet) @param {View} v @param {ReturnType<typeof placer>} P
 * @param {Span} at @param {number} min @returns {[number, number] | null} */
function clearRun(v, P, { u: [u0, u1], w: [w0, w1] }, min) {
  const { X, Y, hwL, lap } = v, N = Math.ceil((u1 - u0) / 3), ok = /** @type {boolean[]} */ ([]), near = /** @type {number[]} */ ([]);
  // (only the course's meters that come near it)
  const [mx, my] = P((u0 + u1) / 2, (w0 + w1) / 2, 0), reach = Math.hypot(u1 - u0, w1 - w0) / 2 + 3;
  for (let p = 0; p < lap; p += 2) if ((X[p] - mx) ** 2 + (Y[p] - my) ** 2 < (hwL[p] + reach) ** 2) near.push(p);
  // (nor over the rest of its running track, which a longer race's stadium swings away from)
  const clearAt = (/** @type {number} */ u) => {
    for (let w = w0; w <= w1 + 1.9; w += 2) {
      const [x, y] = P(u, Math.min(w, w1), 0);
      if (onLink(v, x, y, 2.5) || trackAt(v, x, y, 2) || near.some((p) => alongside(v, p, x, y, 2.5) > 0)) return false;
    }
    return true;
  };
  // (a piece at both of its ends, and its middle)
  for (let i = 0; i < N; i++) {
    ok.push([0, 0.5, 1].every((k) => clearAt(u0 + ((i + k) * (u1 - u0)) / N)));
  }
  let best = [0, 0], a = -1;
  for (let i = 0; i <= N; i++) { if (ok[i] && a < 0) a = i; if (!ok[i] && a >= 0) { if (i - a > best[1] - best[0]) best = [a, i]; a = -1; } }
  const r = /** @type {[number, number]} */ (best.map((k) => u0 + (k * (u1 - u0)) / N));
  return r[1] - r[0] >= min ? r : null;
}

const SHIRTS = ['#c8423a', '#2f5d8a', '#e8e4da', '#3c7a46', '#d9a63a', '#5a4a7a', '#2b2d33', '#8a8f96'];
const SKIN = ['#e0b48e', '#c48a5e', '#8d5a3a', '#f0c8a4'];
/**
 * A raked stand on the ground from w0 back: its front wall, its rows, a walkway between two banks if it has two, a solid
 * behind and at both ends, walls up both sides, seats, aisles and the people in them; its top's height.
 * @param {Solids} S @param {ReturnType<typeof placer>} P @param {{ u: [number, number], w0: number, front: number, banks: number[],
 *   rise: number, seats: string[][], salt: number, back?: number, full: number }} o rows in each bank; back: the least height of its top; full: how many of its seats are taken
 * @param {(u: number, w: number) => number} ground
 */
function* rake(S, P, { u: [u0, u1], w0, front, banks, rise, seats, salt, back = 0, full }, ground) {
  const T = 0.85, WALK = 2.2, STEP = 1.1, rows = /** @type {{ w: number, h: number, bank: number }[]} */ ([]);
  const depth = banks.reduce((a, n) => a + n * T, 0) + (banks.length - 1) * WALK;
  // (its foot in the lowest ground it stands on)
  let base = -1.5;
  for (let u = u0; u < u1 + 4; u += 4) for (let w = w0; w < w0 + depth + 4; w += 4) base = Math.min(base, ground(Math.min(u, u1), Math.min(w, w0 + depth)) - 0.5);
  // high enough that no land shows through its rows
  /** @param {number} f @param {number} r */
  const lay = (f, r) => {
    rows.length = 0;
    const prof = [[w0, base], [w0, f]];
    let w = w0, h = f;
    banks.forEach((n, b) => {
      if (b) { w += WALK; prof.push([w, h]); h += STEP; prof.push([w, h]); }
      for (let i = 0; i < n; i++) { rows.push({ w, h, bank: b }); w += T; prof.push([w, h]); if (i < n - 1) { h += r; prof.push([w, h]); } }
    });
    return { prof, h };
  };
  /** (the rows stand as far back however high they are: measured once) @type {Map<number, number>} */ const G = new Map();
  const need = (/** @type {number} */ w) => {
    let g = G.get(w);
    if (g === undefined) { g = -Infinity; for (let u = u0; u <= u1; u += 4) g = Math.max(g, ground(u, w)); G.set(w, g += 0.3); }
    return g;
  };
  yield;
  let f = front, r = rise;
  for (let k = 0; k < 300; k++) {
    const { h } = lay(f, r), low = rows.findIndex((q) => Math.max(need(q.w), need(q.w + T)) > q.h);
    if (low < 0 && h >= back) break;
    if (r < 0.75 && (low < 0 || low > 3)) r += 0.01; else f += 0.1;
  }
  const { prof, h: top } = lay(f, r), w1 = w0 + depth;
  yield;
  S.cur.foot.push([[u0, w0], [u1, w0], [u1, w1], [u0, w1]].map(([u, w]) => { const p = P(u, w, 0); return [p[0], p[1]]; }));
  drawn(S, P, u0, u1, [...prof, [w1, base]], (k) => (k === 0 ? CONC_LT : k % 2 ? CONC : CONC_DK), { cap: CONC });
  yield;
  // a wall up each side, over the rows' ends, and along the back
  const side = [[w0 - 0.1, base], [w0 - 0.1, f + 1]];
  let rowAt = 0;
  banks.forEach((n, b) => { const a = rows[rowAt], z = rows[rowAt + n - 1]; if (b) side.push([a.w, a.h + 1]); side.push([z.w + T, z.h + 1]); rowAt += n; });
  side.push([w1 + 0.15, top + 1], [w1 + 0.15, base]);
  for (const u of [u0 - 0.3, u1]) drawn(S, P, u, u + 0.3, side, CONC_LT);
  const cap = side.slice(1, -1), over = (/** @type {number} */ w) => { let k = 0; while (k < cap.length - 2 && cap[k + 1][0] < w) k++; const [a, b] = [cap[k], cap[k + 1]]; return a[1] + ((b[1] - a[1]) * clamp(w - a[0], 0, b[0] - a[0])) / (b[0] - a[0] || 1); };
  for (const [u, sg] of [[u0 - 0.3, -1], [u1 + 0.3, 1]]) {
    joints(S, (w, h, o) => P(u + sg * o, w, h), w0 - 0.1, w1 + 0.15, base, (w) => over(w) - 0.25);
    for (let k = 0; k + 1 < cap.length; k++) { // its coping, a paler edge along the top
      const [a, b] = [cap[k], cap[k + 1]], q = [[a[0], a[1] - 0.25], [b[0], b[1] - 0.25], b, a].map(([w, h]) => P(u + sg * 0.03, w, h));
      S.face(sg > 0 ? q.reverse() : q, WHITE);
    }
  }
  drawn(S, P, u0, u1, [[w1 - 0.1, top - 0.5], [w1 - 0.1, top + 1], [w1 + 0.15, top + 1], [w1 + 0.15, top - 0.5]], CONC_LT);
  railing(S, [P(u0, w0 + 0.1, f), P(u1, w0 + 0.1, f)], STEEL);
  if (banks.length > 1) { const q = rows[banks[0]]; railing(S, [P(u0, q.w + 0.1, q.h), P(u1, q.w + 0.1, q.h)], STEEL); }
  // the seats: a bench a row between the aisles, and the people on it
  const n = Math.max(1, Math.round((u1 - u0) / 11)), sec = (u1 - u0) / n;
  for (const [i, q] of rows.entries()) {
    if (i % 4 === 3) yield;
    for (let k = 0; k < n; k++) {
      const a = u0 + k * sec + 0.65, b = u0 + (k + 1) * sec - 0.65, C = seats[q.bank], parts = C.length > 1 ? 3 : 1;
      for (let j = 0; j < parts; j++) {
        const pa = a + ((b - a) * j) / parts, pb = a + ((b - a) * (j + 1)) / parts, c = C[Math.floor(H1(i * 31 + k * 7 + j, salt) * C.length)];
        drawn(S, P, pa, pb, [[q.w + 0.36, q.h - 0.02], [q.w + 0.36, q.h + 0.42], [q.w + 0.72, q.h + 0.42], [q.w + 0.72, q.h + 0.8], [q.w + 0.8, q.h + 0.8], [q.w + 0.8, q.h - 0.02]], c);
      }
      for (let u = a + 0.4; u < b - 0.3; u += 0.62) {
        const key = Math.round(u * 16) * 53 + i * 7;
        if (H1(key, salt + 1) > full) continue;
        person(S, P, u + H1(key, salt + 2) * 0.12, q.w + 0.5, q.h + 0.42, key);
      }
      if (k && i % 2 === 0) box(S, P, [u0 + k * sec - 0.5, u0 + k * sec + 0.5, q.w + T - 0.32, q.w + T, q.h - 0.02, q.h + r / 2], '#d8c24a', { fine: true });
    }
  }
  return { top, w1, front: f, rows };
}
/** someone seated: their body and head @param {Solids} S @param {ReturnType<typeof placer>} P @param {number} u @param {number} w
 * @param {number} h @param {number} key */
// eslint-disable-next-line max-params -- where they sit
function person(S, P, u, w, h, key) {
  const shirt = SHIRTS[Math.floor(H1(key, 63) * SHIRTS.length)], skin = SKIN[Math.floor(H1(key, 64) * SKIN.length)];
  // (what shows from the course: the front and sides, and the top of the head; the row behind hides the rest)
  const part = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ b, /** @type {number} */ z0, /** @type {number} */ z1, /** @type {string} */ c) => {
    const q = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ z) => P(u + i, w + j, h + z);
    S.face([q(-a0, -b, z0), q(a0, -b, z0), q(a1, -b, z1), q(-a1, -b, z1)].reverse(), c, true);
    S.face([q(a0, -b, z0), q(a0, b, z0), q(a1, b, z1), q(a1, -b, z1)].reverse(), c, true); S.face([q(-a0, b, z0), q(-a0, -b, z0), q(-a1, -b, z1), q(-a1, b, z1)].reverse(), c, true);
    if (z1 > 0.6) S.face([q(-a1, -b, z1), q(a1, -b, z1), q(a1, b, z1), q(-a1, b, z1)].reverse(), c, true);
  };
  part(0.2, 0.23, 0.13, 0, 0.52, shirt);
  part(0.1, 0.1, 0.1, 0.52, 0.78, skin);
}

/** @param {Solids} S @param {View} v @param {Land} land @returns {Generator<void, void>} */
function* mtsac(S, v, land) {
  const F = lodgeFrame(v), P = placer(F), ground = (/** @type {number} */ u, /** @type {number} */ w) => { const [x, y] = P(u, w, 0); return land(x, y) - F.z; };
  yield* westStand(S, v, P, ground);
  yield;
  // the visitors' bleachers across the oval: aluminum benches on a concrete base, set in the bank
  const Q = placer({ x: F.x, y: F.y, tx: -F.tx, ty: -F.ty, z: F.z }), e = clearRun(v, Q, { u: [-81, 52], w: [93, 113] }, 12);
  if (e) {
    S.begin('stand', 'east bleachers');
    yield* rake(S, Q, { u: e, w0: 93, front: 1.6, banks: [23], rise: 0.4, seats: [['#b9bec2']], salt: 811, full: 0.3 }, (u, w) => ground(-u, -w));
  }
  yield;
  // the light masts where they stand, behind the stands (OpenStreetMap's, in the stadium's frame)
  for (const [u, w] of [[-5, 53.5], [31.5, 53.5], [84, 33], [-60, 26], [71, -114], [-55, -114], [32, -114], [-14, -114]]) {
    if (clearRun(v, P, { u: [u - 1.5, u + 1.5], w: [w - 1.5, w + 1.5] }, 2)) mast(S, P, u, w, ground(u, w), 34, [Math.sign(12 - u) * 0.3, -Math.sign(w)]);
  }
  yield;
  berm(S, v, land);
  yield;
  footbridge(S, v, land);
  yield;
  yield* gauntletWall(S, v, land);
  yield;
  // these once, on the lap's last time around, which every race runs (a race meter's place is the same each time)
  const base = v.sc.track.D - v.sc.track.lap;
  summitTower(S, v, land, base + 3634);
  shadeRoof(S, v, land, base + 3652);
  scoreboard(S, v, land);
}

/**
 * The grandstand and field house (OpenStreetMap way 1224943225: 133 m by 42, the photos of its opening): a concrete wall by the
 * track, a lower bank of maroon and gray seats, a walkway, an upper bank of aluminum ones, the press box and the long white
 * canopy over it, on the field house's brick, open to view at its south end where the Gauntlet comes by.
 * @param {Solids} S @param {View} v @param {ReturnType<typeof placer>} P @param {(u: number, w: number) => number} ground
 */
function* westStand(S, v, P, ground) {
  const run = clearRun(v, P, { u: [-53.5, 78], w: [9, 50.5] }, 24);
  if (!run) return;
  const [u0, u1] = run, mid = (u0 + u1) / 2, half = (u1 - u0) / 2, W0 = 30.75, W1 = 50.5;
  S.begin('stand', 'grandstand');
  yield;
  let hi = -Infinity, lo = -2;
  for (let u = u0; u <= u1; u += 1.5) for (let w = W0; w <= W1; w += 1.5) { const g = ground(u, w); hi = Math.max(hi, g); lo = Math.min(lo, g - 0.6); }
  const { top: D, w1 } = yield* rake(S, P, { u: run, w0: 9, front: 2.6, banks: [9, 13], rise: 0.42, seats: [['#7a2f3c', '#8b8d90', '#7a2f3c'], ['#c3c8cc']], salt: 801, back: hi + 0.9, full: 0.5 }, ground);
  // the field house under and behind it, its deck level with the top row
  const HOUSE = [u0 - 0.3, u1 + 0.3, w1 + 0.1, W1];
  const n0 = S.cur.faces.length, o = P(0, 0, 0), q = P(0, 1, 0);
  box(S, P, [...HOUSE, lo, D - 0.7], BRICK, { top: CONC });
  // (less its side against the stand's back, never seen: without a graphics card it was drawn over the seats)
  S.cur.faces = S.cur.faces.filter((f, k) => k < n0 || (q[0] - o[0]) * f.n[0] + (q[1] - o[1]) * f.n[1] > -0.9);
  box(S, P, [HOUSE[0] - 0.25, HOUSE[1] + 0.25, w1 + 0.1, W1 + 0.25, D - 0.75, D], CONC_LT);
  S.cur.foot.push([[HOUSE[0], w1], [HOUSE[1], w1], [HOUSE[1], W1], [HOUSE[0], W1]].map(([u, w]) => { const p = P(u, w, 0); return [p[0], p[1]]; }));
  railing(S, [P(HOUSE[0], w1 + 0.5, D), P(HOUSE[0], W1, D), P(HOUSE[1], W1, D), P(HOUSE[1], w1 + 3.6, D)], STEEL);
  // windows on what shows of the brick: the south end and the back
  for (const [h0, h1] of [[1.2, 3], [5.2, 7], [9.2, 11]]) {
    if (h1 > D - 1) continue;
    for (let w = w1 + 7; w < W1 - 2.4; w += 3.4) if (ground(HOUSE[1] + 0.3, w) < h0 - 0.4) S.face([P(HOUSE[1] + 0.12, w, h0), P(HOUSE[1] + 0.12, w, h1), P(HOUSE[1] + 0.12, w + 2.2, h1), P(HOUSE[1] + 0.12, w + 2.2, h0)], GLASS);
    for (let u = u0 + 3; u < u1 - 3; u += 5) if (Math.max(ground(u, W1 + 0.3), ground(u + 3, W1 + 0.3)) < h0 - 0.4) S.face([P(u, W1 + 0.12, h0), P(u, W1 + 0.12, h1), P(u + 3, W1 + 0.12, h1), P(u + 3, W1 + 0.12, h0)].reverse(), GLASS);
  }
  // the press box: two stories, glass toward the track
  const b0 = mid - half * 0.45, b1 = mid + half * 0.45, b = [b0, b1, w1 + 0.6, w1 + 7];
  box(S, P, [...b, D - 0.1, D + 6.8], WHITE);
  for (const [h0, h1] of [[0.9, 2.7], [4, 6]]) {
    S.face([P(b0 + 0.8, b[2] - 0.12, D + h0), P(b0 + 0.8, b[2] - 0.12, D + h1), P(b1 - 0.8, b[2] - 0.12, D + h1), P(b1 - 0.8, b[2] - 0.12, D + h0)], GLASS);
    for (let u = b0 + 4; u < b1 - 2; u += 3.6) S.face([P(u, b[2] - 0.2, D + h0), P(u, b[2] - 0.2, D + h1), P(u + 0.3, b[2] - 0.2, D + h1), P(u + 0.3, b[2] - 0.2, D + h0)], WHITE, true);
    for (const [u, sg] of [[b0 - 0.12, -1], [b1 + 0.12, 1]]) {
      const q = [P(u, b[2] + 0.8, D + h0), P(u, b[2] + 0.8, D + h1), P(u, b[3] - 0.8, D + h1), P(u, b[3] - 0.8, D + h0)];
      S.face(sg > 0 ? q : q.reverse(), GLASS);
    }
  }
  // the canopy, its front edge up over the upper bank, on white piers behind the press box
  const c0 = mid - half * 0.84, c1 = mid + half * 0.84;
  drawn(S, P, c0, c1, [[w1 - 9.5, D + 10.4], [w1 + 12.5, D + 8.2], [w1 + 12.5, D + 7.7], [w1 + 8, D + 7.5], [w1 - 9.5, D + 10.05]], WHITE);
  const np = Math.max(2, Math.round((c1 - c0) / 16));
  for (let i = 0; i <= np; i++) { const u = c0 + 1.2 + ((c1 - c0 - 2.4) * i) / np; box(S, P, [u - 0.8, u + 0.8, w1 + 7.2, w1 + 8.8, D - 0.1, D + 7.9], WHITE); }
  // the stair up the south end, in two flights beside each other, a landing between (the photo of its field house)
  if (u1 > 77) {
    const e = HOUSE[1], half2 = D / 2, wL = w1 + 4, foot = Math.min(ground(e + 1, wL), ground(e + 3, wL), ground(e + 3, W1)) - 1;
    const t = stair(S, P, { u: e + 1, w: wL, du: 0, dw: 1, top: D, to: half2, wide: 1.8, base: foot }, ground);
    box(S, P, [e + 0.1, e + 3.9, t[1], t[1] + 2, foot, t[2]], CONC, { top: CONC_LT });
    railing(S, [P(e + 0.15, t[1] + 1.95, t[2]), P(e + 3.85, t[1] + 1.95, t[2]), P(e + 3.85, t[1], t[2])], STEEL);
    const g = stair(S, P, { u: e + 3, w: t[1], du: 0, dw: -1, top: t[2], wide: 1.8, base: foot }, ground);
    S.cur.ends.push({ p: P(e + 3, g[1] - 0.2, g[2]), to: 'ground' });
    S.cur.foot.push([[e, wL - 6], [e + 4, wL - 6], [e + 4, t[1] + 2], [e, t[1] + 2]].map(([u, w]) => { const p = P(u, w, 0); return [p[0], p[1]]; }));
  }
}

/** a light mast: a tapered pole on its footing, two crossarms of lamps facing (du, dw) @param {Solids} S
 * @param {ReturnType<typeof placer>} P @param {number} u @param {number} w @param {number} g the ground there @param {number} H
 * @param {number[]} to */
// eslint-disable-next-line max-params -- where it stands
function mast(S, P, u, w, g, H, to) {
  S.begin('light mast', `light mast ${Math.round(u)}, ${Math.round(w)}`);
  const ring = (/** @type {number} */ r, /** @type {number} */ h) => Array.from({ length: 8 }, (_, k) => P(u + r * Math.cos((k * Math.PI) / 4), w + r * Math.sin((k * Math.PI) / 4), h));
  S.loft([ring(0.7, g - 1), ring(0.7, g + 0.8)], CONC);
  S.loft([ring(0.42, g + 0.6), ring(0.24, g + H)], '#8a9298');
  const l = Math.hypot(to[0], to[1]), f = [to[0] / l, to[1] / l], c = [-f[1], f[0]];
  for (const h of [H - 0.4, H - 1.9]) {
    S.beam(P(u - c[0] * 2.7, w - c[1] * 2.7, g + h), P(u + c[0] * 2.7, w + c[1] * 2.7, g + h), 0.2, 0.2, '#6f767c');
    for (let k = -2; k <= 2; k++) S.beam(P(u + c[0] * k * 1.15 - f[0] * 0.1, w + c[1] * k * 1.15 - f[1] * 0.1, g + h + 0.45), P(u + c[0] * k * 1.15 + f[0] * 0.5, w + c[1] * k * 1.15 + f[1] * 0.5, g + h + 0.3), 0.85, 0.85, '#dfe5ea');
  }
}

/** a run of the course's meters as stretches where `on` holds @param {number} a @param {number} b @param {number} step
 * @param {(s: number) => boolean} on @returns {number[][]} */
function runs(a, b, step, on) {
  const out = [];
  let R = /** @type {number[]} */ ([]);
  for (let s = a; s <= b + 0.01; s += step) { if (on(Math.min(s, b))) R.push(Math.min(s, b)); else { if (R.length > 1) out.push(R); R = []; } }
  if (R.length > 1) out.push(R);
  return out;
}

/** The grass bank around the oval's north bend behind its curb wall, down to the ground at its back and its ends (the south
 * bend has a concrete apron: the aerial photograph).
 * @param {Solids} S @param {View} v @param {Land} land */
function berm(S, v, land) {
  const tr = v.sc.track, base = tr.D - tr.lap, built = builtOn(S.list), clear = v.clearOf(), GRASS = '#adb866';
  // (where the course bends to the right so sharply that the bank's back would fold over itself, none)
  const opens = (/** @type {number} */ s) => { const [ax, ay] = v.side(v.at(s - 1), v.hw(s) + 17), [bx, by] = v.side(v.at(s + 1), v.hw(s) + 17), t = v.at(s); return (bx - ax) * t.tx + (by - ay) * t.ty > 0.6; };
  const F = lodgeFrame(v), north = (/** @type {number} */ s) => { const a = v.at(s); return (a.x - F.x) * F.tx + (a.y - F.y) * F.ty < 0; };
  const free = (/** @type {number} */ s) => [3.5, 5.5, 8, 10.5, 13, 15, 17].every((o) => { const [x, y] = v.side(v.at(s), v.hw(s) + o); return clear(x, y, 1.5) && !built(x, y); }) && opens(s) && north(s);
  runs(base + TRACK0 + 6, tr.D - 106, 2, free).forEach((R, i) => {
    if (R.length < 5) return;
    S.begin('berm', `berm ${i}`);
    const sec = R.map((s, k) => {
      const e = Math.max(0.3, Math.min(1, Math.min(k, R.length - 1 - k) / 6)), a = v.at(s), at = (/** @type {number} */ o, /** @type {number} */ h) => { const [x, y] = v.side(a, v.hw(s) + o); return /** @type {P3} */ ([x, y, land(x, y) + h]); };
      return [at(3.5, -1), at(3.5, 0.1 + 0.8 * e), at(3.8, 0.1 + 0.8 * e), at(5.3, 0.1 + 1.3 * e), at(6.8, 0.1 + 1.6 * e), at(8.4, 0.1 + 1.9 * e), at(10, 0.1 + 2.1 * e), at(12.5, 0.1 + 1.9 * e), at(14.7, 0.05 + e), at(17, -0.05), at(17, -1)];
    });
    S.cur.foot.push(/** @type {any} */ ([...sec.map((q) => [q[0][0], q[0][1]]), ...sec.map((q) => [q[9][0], q[9][1]]).reverse()]));
    S.loft(sec, (k) => (k === 0 || k === 1 ? '#c8c6be' : GRASS), { cap: GRASS });
  });
}

/** Goff's Gauntlet's white retaining wall, thick, capped and ended, the stadium's iron fence on it (video 11:20).
 * @param {Solids} S @param {View} v @param {Land} land */
function* gauntletWall(S, v, land) {
  const tr = v.sc.track, base = tr.D - tr.lap, [a, b] = GAUNTLET_WALL[0], iron = '#22262b', O = 1.2;
  // (it ends at the running track's edge, not out in its lanes)
  const ends = (/** @type {number} */ s) => { const [x, y] = v.side(v.at(s), v.hw(s) + O); return !!trackAt(v, x, y, RAIL); };
  // (and is open where the way from one lap to the next leaves the Gauntlet)
  const gate = (/** @type {number} */ s) => { const [x, y] = v.side(v.at(s), v.hw(s) + O); return onLink(v, x, y, 1); };
  for (const [i, R] of runs(base + a, base + b, 2, (s) => !onStretch(v, s, O, O + 0.4) && !ends(s) && !gate(s)).entries()) {
    S.begin('wall', `gauntlet wall ${i}`);
    const at = (/** @type {number} */ s, /** @type {number} */ o, /** @type {number} */ h) => { const [x, y] = v.side(v.at(s), v.hw(s) + o); return /** @type {P3} */ ([x, y, land(x, y) + h]); };
    S.loft(R.map((s) => [at(s, O, -0.8), at(s, O, 1.1), at(s, O + 0.35, 1.1), at(s, O + 0.35, -0.8)]), '#dcd8ce');
    S.loft(R.map((s) => [at(s, O - 0.06, 1.08), at(s, O - 0.06, 1.22), at(s, O + 0.41, 1.22), at(s, O + 0.41, 1.08)]), '#eeebe4');
    S.cur.foot.push(/** @type {any} */ ([...R.map((s) => at(s, O - 0.1, 0).slice(0, 2)), ...R.map((s) => at(s, O + 0.9, 0).slice(0, 2)).reverse()]));
    const m = O + 0.17;
    for (let k = 0; k + 1 < R.length; k++) {
      if (k % 12 === 11) yield;
      for (const h of [1.42, 2.55]) S.beam(at(R[k], m, h), at(R[k + 1], m, h), 0.06, 0.06, iron, true);
      S.beam(at(R[k], m, 1.15), at(R[k], m, 2.7), 0.09, 0.09, iron, true);
      for (let j = 1; j < 8; j++) { const s = R[k] + ((R[k + 1] - R[k]) * j) / 8; S.beam(at(s, m, 1.4), at(s, m, 2.6), 0.035, 0.035, iron, true); }
    }
    S.beam(at(R[R.length - 1], m, 1.15), at(R[R.length - 1], m, 2.7), 0.09, 0.09, iron, true);
  }
}

/**
 * The blue steel footbridge over the Lot L road (OpenStreetMap way 1228383237, 17.6 m, square across the road; video 5:40):
 * trusses on two concrete piers, a landing at each end with a stair down beside the road, and beyond it the bank the footpath
 * comes down, to the ground. @param {Solids} S @param {View} v @param {Land} land
 */
function footbridge(S, v, land) {
  const at = v.sc.track.D - v.sc.track.lap + 2596, half = 1.4, top = 5.35;
  // (raced further than a lap, the course is joined into a loop and other stretches of it come close by: the bridge then
  // stands at the nearest place with room for its stairs; a bank to its path on each side with room for one)
  const place = (/** @type {number} */ s) => { const a = v.at(s); return { x: a.x, y: a.y, tx: a.tx, ty: a.ty, z: v.z(s) }; };
  const room = (/** @type {number} */ q, /** @type {number} */ sd, /** @type {[number, number]} */ u, /** @type {number} */ w0, /** @type {number} */ w1) => {
    const L = Math.max(9.4, v.hw(q) + 3);
    return !!clearRun(v, placer(place(q)), { u, w: sd < 0 ? [-L - w1, -L - w0] : [L + w0, L + w1] }, u[1] - u[0] - 0.1);
  };
  // which way a side's stair goes down: back the way the runners come, or on, or (2) straight out from the road, where a
  // big race's start is on that ground
  const way = (/** @type {number} */ q, /** @type {number} */ sd) => (room(q, sd, [-15, 2], 0.5, 3.1) ? -1 : room(q, sd, [-2, 15], 0.5, 3.1) ? 1 : room(q, sd, [-1.5, 1.5], 0.5, 14) ? 2 : 0);
  let s = -1;
  for (let d = 0; d <= 80 && s < 0; d += 4) for (const q of [at + d, at - d]) if (s < 0 && way(q, -1) && way(q, 1)) s = q;
  if (s < 0) return;
  const F = place(s), z = F.z, P = placer(F), L = Math.max(9.4, v.hw(s) + 3);
  const ground = (/** @type {number} */ u, /** @type {number} */ w) => { const [x, y] = P(u, w, 0); return land(x, y) - z; };
  S.begin('footbridge', 'footbridge over Lot L');
  const blue = '#3d6c96', dark = '#2f5578', path = '#cfcabd', grass = shade(v.sc.theme.rough, -0.04);
  const cover = (/** @type {number[][]} */ q) => S.cur.foot.push(/** @type {any} */ (q.map(([u, w]) => P(u, w, 0).slice(0, 2))));
  box(S, P, [-half, half, -L - 0.2, L + 0.2, top - 0.35, top], '#8b949a', { top: path });
  for (const e of [-half, half]) {
    const c = e < 0 ? blue : dark, n = 8;
    S.beam(P(e, -L, top - 0.1), P(e, L, top - 0.1), 0.18, 0.36, c);
    S.beam(P(e, -L, top + 1.9), P(e, L, top + 1.9), 0.18, 0.2, c);
    for (let i = 0; i <= n; i++) {
      const w = -L + (2 * L * i) / n;
      S.beam(P(e, w, top - 0.1), P(e, w, top + 1.9), 0.14, 0.14, c);
      if (i < n) { const w2 = -L + (2 * L * (i + 1)) / n, [p, q] = i % 2 ? [w, w2] : [w2, w]; S.beam(P(e, p, top), P(e, q, top + 1.8), 0.1, 0.1, c); }
    }
    railing(S, [P(e * 0.9, -L, top), P(e * 0.9, L, top)], blue, { h: 1.1, gap: 2.3, bars: [1, 0.75, 0.5, 0.25] });
  }
  for (const sd of [-1, 1]) {
    const g = Math.min(ground(0, sd * L), ground(0, sd * (L + 3.2)), ground(-2, sd * (L + 1)), ground(2, sd * (L + 1))) - 1;
    // the pier under its end and the landing on it
    box(S, P, [-1.7, 1.7, Math.min(sd * (L - 1), sd * (L + 3)), Math.max(sd * (L - 1), sd * (L + 3)), g, top - 0.35], CONC);
    for (const e of [-1, 1]) joints(S, (a, h, o) => P(e * (1.7 + o), sd * a, h), L - 1, L + 3, g, () => top - 0.4);
    joints(S, (a, h, o) => P(a, sd * (L - 1 - o), h), -1.7, 1.7, g, () => top - 0.4);
    box(S, P, [-1.8, 1.8, Math.min(sd * (L + 0.2), sd * (L + 3.1)), Math.max(sd * (L + 0.2), sd * (L + 3.1)), top - 0.4, top], CONC_LT, { top: path });
    cover([[-1.8, sd * (L - 1)], [1.8, sd * (L - 1)], [1.8, sd * (L + 3.1)], [-1.8, sd * (L + 3.1)]]);
    // the stair, beside the road
    const to = way(s, sd), go = to === 2 ? 0 : to, w = sd * (L + 1.65), f = stair(S, P, go ? { u: 1.8 * go, w, du: go, dw: 0, top, wide: 2, base: g } : { u: 0, w: sd * (L + 3.1), du: 0, dw: sd, top, wide: 2, base: g }, ground);
    S.cur.ends.push({ p: P(f[0] + 0.2 * go, f[1] + (go ? 0 : 0.2 * sd), f[2]), to: 'ground' });
    cover(go ? [[1.8 * go, w - 1.4], [1.8 * go, w + 1.4], [f[0] + go, w + 1.4], [f[0] + go, w - 1.4]] : [[-1.4, w], [1.4, w], [1.4, f[1] + sd], [-1.4, f[1] + sd]]);
    const banks = !!go && room(s, sd, [-5, 5], 0, 27);
    if (!go) for (const e of [-1.7, 1.7]) railing(S, [P(e, sd * (L + 0.3), top), P(e, sd * (L + 3), top)], STEEL);
    else railing(S, [P(-1.7 * go, sd * (L + 0.3), top), P(-1.7 * go, sd * (L + 3), top), ...(banks ? [] : [P(1.7 * go, sd * (L + 3), top)])], STEEL);
    if (!banks) continue;
    // the bank the path comes down on, one in four, its sides grassed, to where it meets the ground
    /** @type {number[][]} */ const T = [];
    for (let t = 0; t < 60; t += 1.5) { const wt = sd * (L + 3 + t), h = top - t / 4, gr = Math.max(ground(0, wt), ground(-1.3, wt), ground(1.3, wt)); T.push([wt, Math.max(h, gr + 0.06)]); if (h <= gr + 0.06 && t > 3) { const we = sd * (L + 4.5 + t); T.push([we, ground(0, we) + 0.05]); break; } }
    const G = (/** @type {number} */ u, /** @type {number} */ wt) => ground(u, wt) - 0.1;
    S.loft(T.map(([wt, h]) => { const k = Math.max(0.3, h - ground(0, wt)) * 1.4, o = 1.3 + k; return [[-o, G(-o, wt)], [-1.35, h - 0.05], [-1.2, h], [1.2, h], [1.35, h - 0.05], [o, G(o, wt)], [o, G(o, wt) - 0.8], [-o, G(-o, wt) - 0.8]].map(([u, q]) => P(u, wt, q)); }),
        (k) => (k > 0 && k < 4 ? path : grass), { cap: grass });
    const end = T[T.length - 1], wide = (/** @type {number} */ h) => 1.3 + h * 1.4;
    S.cur.ends.push({ p: P(0, end[0], end[1]), to: 'ground' });
    cover([[-wide(top), T[0][0]], [wide(top), T[0][0]], [1.6, end[0]], [-1.6, end[0]]]);
    for (const e of [-1.15, 1.15]) railing(S, T.filter((q) => q[1] - ground(0, q[0]) > 0.7).map(([wt, h]) => P(e, wt, h)), STEEL, { gap: 3 });
  }
}

/** Reservoir Hill's lattice tower: four legs leaning in to the top, a ring of struts and a cross on each side a stage,
 * on four footings (frames 8:50-9:30). @param {Solids} S @param {View} v @param {Land} land @param {number} s */
function summitTower(S, v, land, s) {
  const [x, y] = v.side(v.at(s), v.hw(s) + 12), a = v.at(s), P = placer({ x, y, tx: a.tx, ty: a.ty, z: land(x, y) }), H = 24, col = '#c2c8ce', n = 7;
  S.begin('tower', 'summit tower').foot.push([[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]].map(([u, w]) => { const p = P(u, w, 0); return [p[0], p[1]]; }));
  const g = (/** @type {number} */ u, /** @type {number} */ w) => { const p = P(u, w, 0); return land(p[0], p[1]) - land(x, y); };
  const at = (/** @type {number} */ k, /** @type {number} */ t) => { const r = 1.15 - 0.85 * t, [i, j] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k % 4]; return P(i * r, j * r, H * t); };
  for (let k = 0; k < 4; k++) {
    const [i, j] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k], q = g(i * 1.15, j * 1.15);
    box(S, P, [i * 1.15 - 0.4, i * 1.15 + 0.4, j * 1.15 - 0.4, j * 1.15 + 0.4, q - 0.8, Math.max(q, 0) + 0.35], CONC);
    S.beam(at(k, 0), at(k, 1), 0.16, 0.16, col);
    for (let m = 1; m <= n; m++) {
      S.beam(at(k, m / n), at(k + 1, m / n), 0.09, 0.09, col);
      S.beam(at(k + m % 2, (m - 1) / n), at(k + 1 - m % 2, m / n), 0.07, 0.07, col);
    }
  }
  S.beam(P(0, 0, H - 0.2), P(0, 0, H + 3), 0.1, 0.1, col);
  for (const [i, j] of [[0.6, 0], [-0.6, 0], [0, 0.6]]) S.beam(P(i, j, H - 2.6), P(i, j, H - 0.6), 0.28, 0.28, '#e4e6e8');
}

/** The shade shelter by the tower (video 9:30): a flat roof on four posts, 8 m by 4. @param {Solids} S @param {View} v
 * @param {Land} land @param {number} s */
function shadeRoof(S, v, land, s) {
  let a = v.at(s);
  const spot = () => [9, 14, 20, -9, -14, -20, 30, -30, 42, -42].find((o) => clearRun(v, placer({ ...a, z: 0 }), { u: [-5, 5], w: [Math.sign(o) * v.hw(s) + o - 2.4, Math.sign(o) * v.hw(s) + o + 2.4] }, 9.9));
  let off = spot();
  // (raced from up there, its start is all the summit: behind the line)
  if (!off && s > 25) { s -= 25; a = v.at(s); off = spot(); }
  if (!off) return;
  const [x, y] = v.side(a, Math.sign(off) * v.hw(s) + off), P0 = placer({ x, y, tx: a.tx, ty: a.ty, z: 0 }), g = [];
  for (const u of [-4, 4]) for (const w of [-2, 2]) { const p = P0(u, w, 0); g.push(land(p[0], p[1])); }
  const z = Math.max(...g), P = placer({ x, y, tx: a.tx, ty: a.ty, z });
  S.begin('shade', 'summit shade').foot.push([[-4.4, -2.4], [4.4, -2.4], [4.4, 2.4], [-4.4, 2.4]].map(([u, w]) => { const p = P(u, w, 0); return [p[0], p[1]]; }));
  let i = 0;
  for (const u of [-4, 4]) for (const w of [-2, 2]) { const h = g[i++] - z; S.beam(P(u, w, h - 0.4), P(u, w, 2.7), 0.12, 0.12, '#6c7176'); }
  box(S, P, [-4.3, 4.3, -2.3, 2.3, 2.6, 2.8], '#3b4046');
}

/** The scoreboard behind the oval's south bend, its face to the field: 31 m wide on its legs (the aerial
 * photograph). None where the race starts over its ground: a 10K,
 * and the biggest fields' 5K.
 * @param {Solids} S @param {View} v @param {Land} land */
function scoreboard(S, v, land) {
  const F = lodgeFrame(v), [x, y] = placer(F)(108.4, -40.2, 0), at = { x, y, tx: F.tx, ty: F.ty }, P0 = placer({ ...at, z: 0 });
  if (!clearRun(v, P0, { u: [-1, 2.8], w: [-15.7, 15.7] }, 3.7)) return;
  const g = (/** @type {number} */ u, /** @type {number} */ w) => { const p = P0(u, w, 0); return land(p[0], p[1]); }, z = land(x, y), P = placer({ ...at, z });
  S.begin('scoreboard', 'scoreboard').foot.push([[-1, -15.7], [3, -15.7], [3, 15.7], [-1, 15.7]].map(([u, w]) => { const p = P(u, w, 0); return [p[0], p[1]]; }));
  for (const w of [-13.2, -4.4, 4.4, 13.2]) {
    box(S, P, [0.1, 1.1, w - 0.4, w + 0.4, Math.min(g(0, w), g(1, w)) - z - 0.8, 6], '#c9c6bd');
    S.beam(P(2.4, w, g(2.4, w) - z - 0.3), P(1, w, 5), 0.3, 0.3, '#a9a69d');
  }
  box(S, P, [0, 1.2, -15.5, 15.5, 5.6, 14], '#eceae4');
  // the screen in the middle, the clock and the scores to each side of it, the school's name along the top
  const panel = (/** @type {number[]} */ [w0, w1, h0, h1], /** @type {number} */ u, /** @type {string} */ col) => S.face([P(u, w0, h0), P(u, w1, h0), P(u, w1, h1), P(u, w0, h1)], col);
  panel([-14.9, 14.9, 6.3, 13.3], -0.1, '#1a2230');
  panel([-14.2, 14.2, 12, 12.9], -0.18, '#7a2f3c');
  panel([-6.6, 6.6, 6.9, 11.4], -0.18, '#2d3a4e');
  for (const e of [-1, 1]) for (const w of [8, 11.8]) panel([Math.min(e * w, e * (w + 2.8)), Math.max(e * w, e * (w + 2.8)), 7.6, 10.4], -0.18, '#2d3a4e');
  for (let w = -15; w < 15.3; w += 5) box(S, P, [1.15, 1.35, w - 0.1, w + 0.1, 5.7, 13.9], '#b5b2a8', { fine: true });
}

// ---------------------------------------------------------------- the rest of the courses
/** The Great Park's tethered balloon in Irvine, down on its landing (the aerial photograph; 36 m tall by the city's page):
 * the deck, the gondola's ring, its lines and the ball in gores of two oranges. @param {Solids} S
 * @param {{ x: number, y: number }} at @param {Land} land */
function balloon(S, { x, y }, land) {
  const N = 14, z = land(x, y), P = placer({ x, y, tx: 1, ty: 0, z });
  const ring = (/** @type {number} */ r, /** @type {number} */ h) => Array.from({ length: N }, (_, i) => P(r * Math.cos((i / N) * 2 * Math.PI), r * Math.sin((i / N) * 2 * Math.PI), h));
  const low = Math.min(...ring(9, 0).map(([a, b]) => land(a, b) - z));
  S.begin('balloon', 'great park balloon').foot.push(ring(9.2, 0).map(([a, b]) => [a, b]));
  S.loft([ring(9, low - 0.5), ring(9, 1.2)], CONC, { cap: CONC_LT, bare: 1 });
  S.loft([ring(3.6, 1.1), ring(3.6, 3)], '#5a5148');
  const R = 11.2, C = 24.6, at = (/** @type {number} */ a) => ring(R * Math.cos(a), C + R * Math.sin(a));
  const from = ring(3.5, 2.9), to = at(-0.72);
  for (let i = 0; i < N; i += 2) S.beam(from[i], to[i], 0.16, 0.16, '#8a7a66');
  S.loft([-1.45, -1.05, -0.65, -0.25, 0.15, 0.55, 0.95, 1.3, 1.5].map(at), (k) => (k % 2 ? '#f4a23c' : '#e8841c'), { cap: '#e8841c' });
}

/** An old mill beside the course (chaseProps.js mill; its wheel, turning, is drawn there): plastered walls on a stone base,
 * windows and a door, a tiled roof with its two slopes, eaves and gables. @param {Solids} S @param {View} v
 * @param {{ at: number }} f @param {Land} land */
function mill(S, v, f, land) {
  const F = millFrame(v, f), L = 7.5, Wd = 9, Hw = 6.5, Hr = 9.6, sd = F.side;
  const P = placer(F), Q = (/** @type {number} */ u, /** @type {number} */ w, /** @type {number} */ h) => P(u, sd * w, h);
  let g = 0;
  for (const u of [-L, 0, L]) for (const w of [0, Wd]) { const p = Q(u, w, 0); g = Math.min(g, land(p[0], p[1]) - F.z); }
  S.begin('mill', `mill@${f.at}`).foot.push([[-L, 0], [L, 0], [L, Wd], [-L, Wd]].map(([u, w]) => { const p = Q(u, w, 0); return [p[0], p[1]]; }));
  const ends = (/** @type {number[][]} */ prof, /** @type {number} */ e) => [-e, e].map((u) => prof.map(([w, h]) => Q(u, w, h)));
  S.loft(ends([[0, g - 0.6], [0, Hw], [Wd / 2, Hr], [Wd, Hw], [Wd, g - 0.6]], L), '#cbb797');
  S.loft(ends([[-0.12, g - 0.6], [-0.12, 1.2], [Wd + 0.12, 1.2], [Wd + 0.12, g - 0.6]], L + 0.12), '#93836a');
  const k = (Hr - Hw) / (Wd / 2), e = 0.6; // the roof: a slab on each slope, out past the walls all around
  S.loft(ends([[-e, Hw - e * k + 0.05], [Wd / 2, Hr + 0.05], [Wd + e, Hw - e * k + 0.05], [Wd + e, Hw - e * k + 0.35], [Wd / 2, Hr + 0.4], [-e, Hw - e * k + 0.35]], L + 0.5), '#9a4b31', { cap: '#7c3a26' });
  /** what lies on a wall @param {(a: number, h: number) => P3} on @param {number[]} b @param {string} c @param {boolean} flip */
  const lie = (on, [a0, a1, h0, h1], c, flip) => { const q = [on(a0, h0), on(a1, h0), on(a1, h1), on(a0, h1)]; S.face(flip ? q.reverse() : q, c); };
  for (const [w, out] of [[0, -1], [Wd, 1]]) {
    const on = (/** @type {number} */ o) => (/** @type {number} */ a, /** @type {number} */ h) => Q(a, w + out * o, h), flip = (out > 0) !== (sd > 0);
    for (const u of [-6, -3, 0, 3.4]) { lie(on(0.1), [u - 0.1, u + 1.3, 3.5, 5.3], '#ece4d2', flip); lie(on(0.18), [u, u + 1.2, 3.6, 5.2], '#3a3530', flip); }
    lie(on(0.2), [-4.6, -3.2, 0, 2.4], '#5b4632', flip); lie(on(0.2), [-1.5, -0.3, 1.5, 2.7], '#3a3530', flip);
  }
  for (const out of [-1, 1]) {
    const on = (/** @type {number} */ a, /** @type {number} */ h) => Q(out * (L + 0.2), a, h), flip = (out > 0) !== (sd > 0);
    lie(on, [3.3, 5.1, 0, 2.5], '#5b4632', !flip); lie(on, [3.7, 5, 3.8, 5.2], '#3a3530', !flip);
  }
}
/** where a mill stands, and which side of the course @param {View} v @param {{ at: number }} f @returns {Frame & { side: number }} */
export function millFrame(v, f) {
  const side = v.millSide.get(Math.round(v.lapPos(f.at))) ?? 1, s0 = f.at + 2, c = v.at(s0), o = side * (v.hw(s0) + 5.5);
  const F = { x: c.x + c.ty * o, y: c.y - c.tx * o, tx: c.tx, ty: c.ty, z: v.z(s0) - 0.3, side };
  // (up a slope, set as high as its uphill side needs: its stone foot was under the bank there)
  if (v.gnd) for (const u of [-7.5, 0, 7.5]) for (const w of [0, 9]) { const p = placer(F)(u, side * w, 0); F.z = Math.max(F.z, v.landZ(p[0], p[1]) - 0.9); }
  return F;
}

/** A bridge the course runs over: a stone parapet with a rail over it along each edge (what passes under goes in behind it, Traffic.under), all of its length (it is centered on `at`,
 * chaseProps.js spanOf), each end turned down into the ground. @param {Solids} S @param {View} v @param {{ at: number, len?: number }} f @param {Land} land */
function courseBridge(S, v, f, land) {
  const len = f.len ?? 20, a = f.at - len / 2, b = f.at + len / 2, rail = '#33403b', D = v.sc.track.D, clear = v.clearOf();
  S.begin('course bridge', `bridge@${f.at}`);
  for (const sd of [-1, 1]) {
    const at = (/** @type {number} */ s, /** @type {number} */ o, /** @type {number} */ h) => { const q = Math.max(0, Math.min(D, s)), [x, y] = v.side(v.at(q), sd * (v.hw(q) + o)); return /** @type {P3} */ ([x, y, land(x, y) + h]); };
    // (none across the way in where another stretch of the course comes onto it)
    for (const R of runs(a, b, 1, (s) => [-1, 0, 1].every((d) => [0.35, 0.82].every((o) => { const p = at(s + d, o, 0); return clear(p[0], p[1], 0.4); })))) {
      S.loft(R.map((s) => [at(s, 0.35, -0.8), at(s, 0.35, 0.95), at(s, 0.7, 0.95), at(s, 0.7, -0.8)]), '#a09c90');
      for (let k = 0; k + 1 < R.length; k++) S.beam(at(R[k], 0.52, 1.25), at(R[k + 1], 0.52, 1.25), 0.07, 0.07, rail);
      for (const s of R.filter((_, k) => k % 2 === 0)) S.beam(at(s, 0.52, 0.9), at(s, 0.52, 1.28), 0.1, 0.1, rail);
      for (const s of [R[0], R[R.length - 1]]) S.beam(at(s, 0.62, -0.8), at(s, 0.62, 1.5), 0.5, 0.5, '#a5a297'); // its end posts, stone
    }
  }
}

/** A footbridge the course runs over (clearRoads finds it; its planks are the course's own color there, chaseGL.js courseMesh): a
 * timber rail along each edge, just outside it, on a beam down its side into the bank. @param {Solids} S @param {View} v
 * @param {{ at: number, len: number }} d @param {Land} land */
function pathDeck(S, v, d, land) {
  const n = Math.max(2, Math.round(d.len / 1.6)), clear = v.clearOf(), D = v.sc.track.D, wood = '#7b6a54';
  S.begin('path deck', `deck@${Math.round(d.at)}`);
  for (const sd of [-1, 1]) {
    // (how far out the rail runs at each post: clear of the way's edge as it bends there)
    const out = Array.from({ length: n + 3 }, (_, i) => railOut(v, Math.max(0, Math.min(D, d.at - d.len / 2 + (d.len * (i - 1)) / n)), sd));
    const at = (/** @type {number} */ i, /** @type {number} */ o, /** @type {number} */ h) => {
      const s = Math.max(0, Math.min(D, d.at - d.len / 2 + (d.len * i) / n)), k = Math.floor(i) + 1, w = out[k] + (out[Math.min(n + 2, k + 1)] - out[k]) * (i - Math.floor(i));
      const [x, y] = v.side(v.at(s), sd * (w + o));
      return /** @type {P3} */ ([x, y, Math.max(land(x, y), v.z(s) - 0.4) + h]);
    };
    for (const R of runs(0, n, 1, (i) => [-0.75, -0.4, 0, 0.4, 0.75].every((e) => [0.12, 0.45].every((o) => { const p = at(i + e, o, 0); return clear(p[0], p[1], 0.02); })))) {
      S.loft(R.map((i) => [at(i, 0.12, -0.9), at(i, 0.12, 0.12), at(i, 0.42, 0.12), at(i, 0.42, -0.9)]), '#6b5c49');
      R.forEach((i, k) => {
        S.beam(at(i, 0.3, -0.1), at(i, 0.3, 1.12), 0.12, 0.12, wood);
        if (k) for (const [h, t] of [[1.14, 0.1], [0.78, 0.07], [0.44, 0.07]]) S.beam(at(R[k - 1], 0.3, h), at(i, 0.3, h), 0.07, t, wood);
      });
    }
  }
}

const CARS = ['#c8ccd0', '#2b2f36', '#8a1c22', '#1f3f6e', '#e8e8e4', '#5a6068', '#2f5a3a'];
/** the tents among a view's structures put up again in place of those there, their teams others (ChaseScenery.newTeams) @param {View} v @param {Land} land */
export function newTents(v, land) {
  const S = new Solids(), at = new Map((v.structs ?? []).map((s, i) => [s.name, i]));
  for (const [i, t] of (v.scn?.dayThings() ?? []).entries()) if (t.kind === 'tent') dayThing(S, t, land, i);
  const L = v.structs?.slice() ?? [];
  for (const s of S.list) L[/** @type {number} */ (at.get(s.name))] = s;
  v.structs = L;
}
/** a wheel: eight sides, its axle across @param {Solids} S @param {ReturnType<typeof placer>} P @param {number} u @param {number} w
 * @param {number} r @param {number} t */
// eslint-disable-next-line max-params -- where it is
function wheel(S, P, u, w, r, t) {
  S.loft([w - t / 2, w + t / 2].map((q) => Array.from({ length: 8 }, (_, k) => P(u + r * Math.cos(((k + 0.5) * Math.PI) / 4), q, r * 0.92 + r * Math.sin(((k + 0.5) * Math.PI) / 4)))), '#1c1d1f');
}
/** A race-day thing: a team's canopy on its four legs, a bus or a car on its wheels. @param {Solids} S
 * @param {import('./chaseScenery.js').Thing} t @param {Land} land @param {number} i */
function dayThing(S, t, land, i) {
  const zz = (/** @type {ReturnType<typeof placer>} */ P, /** @type {number} */ u, /** @type {number} */ w) => { const p = P(u, w, 0); return land(p[0], p[1]); };
  if (t.kind === 'tent') {
    const kit = t.team ? kitFor(t.team) : { primary: '#2f5c9e', secondary: '#ffffff' }, h = 1.5, C = [[-h, -h], [h, -h], [h, h], [-h, h]];
    const P0 = placer({ x: t.x, y: t.y, tx: t.tx, ty: t.ty, z: 0 }), g = C.map(([u, w]) => zz(P0, u, w)), z = land(t.x, t.y), P = placer({ x: t.x, y: t.y, tx: t.tx, ty: t.ty, z });
    S.begin('tent', `tent ${i}`);
    C.forEach(([u, w], k) => S.beam(P(u * 0.97, w * 0.97, g[k] - z - 0.1), P(u * 0.97, w * 0.97, 2.15), 0.06, 0.06, '#d8d8d4'));
    const ring = (/** @type {number} */ r, /** @type {number} */ q) => C.map(([u, w]) => P(u * r, w * r, q));
    S.loft([ring(1, 2.1), ring(1, 2.4), ring(0.02, 3.15)], kit.primary);
    C.forEach(([u, w], k) => { const [u1, w1] = C[(k + 1) % 4], e = 1.03; S.face([P(u * e, w * e, 2.2), P(u * e, w * e, 2.3), P(u1 * e, w1 * e, 2.3), P(u1 * e, w1 * e, 2.2)], kit.secondary, true); });
    return;
  }
  const bus = t.kind === 'bus', tx = bus ? t.tx : -t.ty, ty = bus ? t.ty : t.tx, len = bus ? 11 : 4.4, wd = bus ? 2.5 : 1.8, wb = bus ? [-3.6, 3.4] : [-1.35, 1.35], R = bus ? 0.48 : 0.33;
  // it stands on its wheels, tipped as the ground is under them
  const P0 = placer({ x: t.x, y: t.y, tx, ty, z: 0 }), hF = (zz(P0, wb[1], -0.8) + zz(P0, wb[1], 0.8)) / 2, hB = (zz(P0, wb[0], -0.8) + zz(P0, wb[0], 0.8)) / 2;
  const hL = (zz(P0, wb[0], -0.8) + zz(P0, wb[1], -0.8)) / 2, hR = (zz(P0, wb[0], 0.8) + zz(P0, wb[1], 0.8)) / 2, z = (hF + hB) / 2, su = (hF - hB) / (wb[1] - wb[0]), sw = (hR - hL) / 1.6;
  const P = (/** @type {number} */ u, /** @type {number} */ w, /** @type {number} */ h) => /** @type {P3} */ ([t.x + tx * u + ty * w, t.y + ty * u - tx * w, z + su * (u - (wb[0] + wb[1]) / 2) + sw * w + h]);
  S.begin(t.kind, `${t.kind} ${i}`);
  for (const u of wb) for (const w of [-1, 1]) wheel(S, P, u, w * (wd / 2 - 0.12), R, 0.26);
  const l = len / 2, w = wd / 2;
  if (bus) { // a yellow school bus: body, hood, windows, its black strips
    const yel = '#f0b416';
    box(S, P, [-l, l - 1.5, -w, w, 0.45, 2.9], yel, { top: '#e8e4d8' }); box(S, P, [l - 1.5, l, -w * 0.88, w * 0.88, 0.45, 1.6], yel);
    for (const sg of [-1, 1]) {
      const lie = (/** @type {number[]} */ [a, b, h0, h1], /** @type {number} */ o, /** @type {string} */ c) => { const q = [P(a, sg * (w + o), h0), P(b, sg * (w + o), h0), P(b, sg * (w + o), h1), P(a, sg * (w + o), h1)]; S.face(sg > 0 ? q : q.reverse(), c); };
      const door = sg > 0 ? 1.1 : 0; // (on the curb side, by the driver)
      lie([-l + 0.5, l - 1.7 - door, 1.7, 2.5], 0.08, '#2a3036'); lie([-l, l - 1.5 - door, 1.2, 1.32], 0.08, '#1b1b1b'); lie([-l, l - 1.5 - door, 0.72, 0.8], 0.08, '#1b1b1b');
      for (let u = -l + 1.4; u < l - 2.2 - door; u += 1.05) lie([u, u + 0.16, 1.7, 2.5], 0.09, yel);
      if (door) { lie([l - 2.5, l - 1.65, 0.55, 2.55], 0.08, '#2a3036'); lie([l - 2.11, l - 2.04, 0.55, 2.55], 0.09, yel); }
    }
    const f = l - 1.5 + 0.08;
    S.face([P(f, -1, 1.7), P(f, -1, 2.55), P(f, 1, 2.55), P(f, 1, 1.7)], '#2a3036'); S.face([P(-l - 0.08, -1, 1.7), P(-l - 0.08, 1, 1.7), P(-l - 0.08, 1, 2.5), P(-l - 0.08, -1, 2.5)], '#2a3036');
    return;
  }
  const col = CARS[Math.floor(H1(t.seed, 5) * CARS.length)];
  drawn(S, (a, b, c) => P(b, a, c), -w, w, [[-l, 0.25], [-l, 0.85], [-l + 0.3, 0.95], [l - 1, 0.92], [l, 0.75], [l, 0.25]], col);
  S.loft([[-1.7, 1.15, 0.92, w - 0.04], [-1.2, 0.5, 1.42, w - 0.22]].map(([a, b, h, q]) => [P(a, -q, h), P(b, -q, h), P(b, q, h), P(a, q, h)]), '#2b333b', { cap: shade(col, 0.05) });
}
