// @ts-check
// What the map has by a course besides its streets and buildings (js/data/mapped, from OpenStreetMap: tools/lidar/mapped.py), as it lies on the ground:
// footpaths, drives and dirt roads, streams, parking lots, courts and ball fields with their lines, a golf course's greens and bunkers.
// What of it stands (goals, lampposts, parked cars): fences.js. Numbers in, corners out; chaseGL.js drapes them on the land.
import { lidarOf } from './lidar.js';
import { rgbOf, triangles } from './solids.js';

/** @typedef {{ WAYS: any[][], AREAS: any[][], LINES: any[][], THINGS: any[][] }} Mapped */
/** how each kind of ground is laid: its share of the four textures (grass, earth, mud, grit), and how hard its edge is: 0 paved, 1 loose, 2 grass, 3 water */
const LAY = [[0, 0, 0, 1], [0, 1, 0, 0], [0.25, 0, 0, 0], [0, 0, 0, 0]], HARD = [2, 1, 1.4, 1.4];
/** how far (m) a worn edge goes (chaseGL.js EDGE) */
const EDGE = 0.4;

/** @param {string} id @returns {Mapped | null} */
const of = (id) => /** @type {any} */ (lidarOf(id)?.osm)?.mapped ?? null;

/** a line's points, how far across it at each (square to it; at a corner, along the corner's middle) @param {number[][]} P @returns {number[][]} */
function sides(P) {
  return P.map((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l, y = (b[0] - a[0]) / l;
    const q = P[i ? i - 1 : 1], m = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, c = Math.abs((-(p[1] - q[1]) * x + (p[0] - q[0]) * y) / m);
    return [x / Math.max(0.6, c), y / Math.max(0.6, c)];
  });
}
/** @param {any[]} w @param {number} from @returns {number[][]} */
const points = (w, from) => { /** @type {number[][]} */ const P = []; for (let k = from; k + 1 < w.length; k += 2) P.push([w[k], w[k + 1]]); return P; };
/** its corners rounded, and a point every 6 m at the most: a path is not a row of straights @param {number[][]} P */
function rounded(P) {
  const out = [P[0]];
  for (let i = 1; i < P.length; i++) {
    const b = P[i], a = out[out.length - 1], c = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!c) { out.push(b); break; }
    const m = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(3, l * 0.4, m * 0.4), turn = ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (l * m || 1);
    if (turn > 0.97 || r < 0.3) { out.push(b); continue; }
    const p = [b[0] + ((a[0] - b[0]) * r) / l, b[1] + ((a[1] - b[1]) * r) / l], q = [b[0] + ((c[0] - b[0]) * r) / m, b[1] + ((c[1] - b[1]) * r) / m];
    out.push(p, [(p[0] + 2 * b[0] + q[0]) / 4, (p[1] + 2 * b[1] + q[1]) / 4], q);
  }
  return out;
}

/** The ground of it that lies under the course's own, or what crosses over it: corners of 13 numbers (chaseGL.js), the triangles, and how
 * far over what it lies on each corner is. @param {string} id @param {boolean} over @returns {{ V: number[], I: number[], on: number[] } | null} */
export function mappedGround(id, over) {
  const M = of(id);
  if (!M) return null;
  /** @type {number[]} */ const V = [], /** @type {number[]} */ I = [], /** @type {number[]} */ on = [];
  /** @type {number[]} */ let c = [], /** @type {number[]} */ w = [], up = 0;
  const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ d) => { on.push(up); V.push(x, y, 0, c[0], c[1], c[2], w[0], w[1], w[2], w[3], 0, 0, 1 + d); return V.length / 13 - 1; };
  for (const a of M.AREAS) {
    if (!!a[2] !== over) continue;
    const P = points(a, 3), N = P.length; if (N < 3) continue;
    let s = 0; for (let i = 0; i < N; i++) { const q = P[(i + 1) % N]; s += P[i][0] * q[1] - q[0] * P[i][1]; }
    if (s < 0) P.reverse();
    c = rgbOf(a[1]); w = LAY[a[0]]; up = a[0] === 2 ? 0.006 : 0; const hard = a[0] ? HARD[a[0]] : 5, out = EDGE / hard, b = V.length / 13;
    for (const [x, y] of P) put(x, y, 99);
    for (const t of triangles(P.map(([x, y]) => [x, y, 0]))) I.push(b + t);
    // (and out past it all around, its worn edge)
    const O = P.map((p, i) => {
      const q = P[(i + N - 1) % N], r = P[(i + 1) % N], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, m = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1;
      const n = [(p[1] - q[1]) / l + (r[1] - p[1]) / m, -(p[0] - q[0]) / l - (r[0] - p[0]) / m], k = Math.max(0.5, n[0] * n[0] + n[1] * n[1]);
      return [p[0] + (n[0] * out * 2) / k, p[1] + (n[1] * out * 2) / k];
    });
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, p = put(P[i][0], P[i][1], 2 * EDGE), q = put(P[j][0], P[j][1], 2 * EDGE), r = put(O[j][0], O[j][1], 0), t = put(O[i][0], O[i][1], 0);
      I.push(t, r, p, r, q, p);
    }
  }
  M.WAYS.forEach((a, n) => {
    if (!!a[3] !== over) return;
    const P = rounded(points(a, 4)), S = sides(P), hard = HARD[a[0]], h = a[2] / 2, out = EDGE / hard, b = V.length / 13;
    c = rgbOf(a[1]); w = LAY[a[0]]; up = 0.008 + (n % 5) * 0.002;
    P.forEach(([x, y], i) => {
      for (const [o, d] of [[-h - out, 0], [0, (h + out) * hard], [h + out, 0]]) put(x + S[i][0] * o, y + S[i][1] * o, d);
      if (i) for (const k of [0, 1]) { const p = b + i * 3 + k; I.push(p - 3, p - 2, p, p - 2, p + 1, p); }
    });
  });
  return I.length ? { V, I, on } : null;
}

/** What of its ground is near a course in pieces a few meters across, those underneath first: for the side view (sideMapped.js), which lays each by the course. No water: it draws its own.
 * @param {Mapped | null | undefined} M @param {(x: number, y: number, r: number) => boolean} close whether anything within r m of a point is near it @returns {Generator<{ c: string, P: number[][] }, void>} */
export function* groundPieces(M, close) {
  if (!M) return;
  for (const a of M.AREAS) {
    if (a[0] === 3 || a.length < 9) continue;
    const P = points(a, 3), T = triangles(P.map(([x, y]) => [x, y, 0]));
    for (let i = 0; i + 2 < T.length; i += 3) {
      const todo = [[P[T[i]], P[T[i + 1]], P[T[i + 2]]]];
      for (let t = todo.pop(); t; t = todo.pop()) {
        const [p, q, r] = t, d = [[p, q, r], [q, r, p], [r, p, q]].map(([u, v, w]) => ({ u, v, w, l: Math.hypot(u[0] - v[0], u[1] - v[1]) })).sort((g, h) => h.l - g.l)[0];
        if (!close((d.u[0] + d.v[0]) / 2, (d.u[1] + d.v[1]) / 2, d.l)) continue;
        if (d.l < 7) { yield { c: a[1], P: t }; continue; }
        const m = [(d.u[0] + d.v[0]) / 2, (d.u[1] + d.v[1]) / 2]; // (halved across its longest side)
        todo.push([d.u, m, d.w], [m, d.v, d.w]);
      }
    }
  }
  const ribbon = (/** @type {number[][]} */ Q, /** @type {number} */ h, /** @type {string} */ c) => {
    const P = [Q[0]];
    for (let i = 1; i < Q.length; i++) { const [a, b] = [Q[i - 1], Q[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3) || 1; for (let j = 1; j <= n; j++) P.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); }
    const S = sides(P), out = [];
    for (let i = 1; i < P.length; i++) if (close(P[i][0], P[i][1], 3)) {
      const e = (/** @type {number} */ k, /** @type {number} */ s) => [P[k][0] + S[k][0] * h * s, P[k][1] + S[k][1] * h * s];
      out.push({ c, P: [e(i - 1, -1), e(i, -1), e(i, 1), e(i - 1, 1)] });
    }
    return out;
  };
  for (const a of M.WAYS) if (a[0] !== 3 && a.length > 7) yield* ribbon(rounded(points(a, 4)), a[2] / 2, a[1]);
  for (const row of M.LINES) for (const a of row[0] < 0 ? stalls(row) : [row]) yield* ribbon(points(a, 2), Math.max(0.12, a[0]) / 2, a[1]);
}

/** a row of parking stalls' lines: how many (less than 0), color, where the first begins, which way they go @param {any[]} row @returns {any[][]} */
function stalls([n, color, x, y, deg]) {
  const a = (deg * Math.PI) / 180, u = [Math.cos(a), Math.sin(a)], out = [];
  for (let i = 0; i <= -n; i++) { const p = [x + u[0] * i * 2.75, y + u[1] * i * 2.75]; out.push([0.11, color, p[0] + u[1] * 2.4, p[1] - u[0] * 2.4, p[0] - u[1] * 2.4, p[1] + u[0] * 2.4]); }
  return out;
}
/** Its painted lines: as paintMesh's in chaseGL.js (each corner with which way its edge is, and half its width). @param {string} id @returns {{ V: number[], I: number[], on: number[] } | null} */
export function mappedLines(id) {
  const M = of(id);
  if (!M?.LINES.length) return null;
  /** @type {number[]} */ const V = [], /** @type {number[]} */ I = [];
  for (const row of M.LINES) for (const a of row[0] < 0 ? stalls(row) : [row]) {
    const P = points(a, 2), S = sides(P), h = a[0] / 2, c = rgbOf(a[1]);
    P.forEach(([x, y], i) => {
      for (const e of [-1, 1]) V.push(x + S[i][0] * e * h, y + S[i][1] * e * h, 0, c[0], c[1], c[2], 0, 0, 0, 0, S[i][0] * e, S[i][1] * e, h);
      if (i) { const p = V.length / 13 - 2; I.push(p - 2, p - 1, p, p - 1, p + 1, p); }
    });
  }
  return { V, I, on: new Array(V.length / 13).fill(0.02) };
}

/** its pieces by the 16 m square, 3 m to spare: a way's (x0, y0, x1, y1, half as wide) and an area's triangles @type {WeakMap<object, Map<number, number[][]>>} */
const SQUARES = new WeakMap();
const SQ = 16, sq = (/** @type {number} */ a, /** @type {number} */ b) => (a + 4096) * 8192 + b + 4096;
/** @param {Mapped} M */
function squaresOf(M) {
  let G = SQUARES.get(M);
  if (G) return G;
  SQUARES.set(M, G = new Map());
  const put = (/** @type {number[]} */ p, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1) => {
    for (let x = Math.floor((x0 - 3) / SQ); x <= Math.floor((x1 + 3) / SQ); x++) for (let y = Math.floor((y0 - 3) / SQ); y <= Math.floor((y1 + 3) / SQ); y++) {
      const k = sq(x, y), L = /** @type {Map<number, number[][]>} */ (G).get(k); if (L) L.push(p); else /** @type {Map<number, number[][]>} */ (G).set(k, [p]);
    }
  };
  for (const a of M.WAYS) for (let k = 4; k + 3 < a.length; k += 2) {
    const n = Math.ceil(Math.hypot(a[k + 2] - a[k], a[k + 3] - a[k + 1]) / SQ) || 1, h = a[2] / 2;
    for (let i = 0; i < n; i++) {
      const [x0, y0, x1, y1] = [i / n, (i + 1) / n].flatMap((t) => [a[k] + (a[k + 2] - a[k]) * t, a[k + 1] + (a[k + 3] - a[k + 1]) * t]);
      put([x0, y0, x1, y1, h], Math.min(x0, x1) - h, Math.min(y0, y1) - h, Math.max(x0, x1) + h, Math.max(y0, y1) + h);
    }
  }
  for (const a of M.AREAS) {
    const P = points(a, 3), T = triangles(P.map(([x, y]) => [x, y, 0]));
    for (let i = 0; i + 2 < T.length; i += 3) {
      const [p, q, r] = [P[T[i]], P[T[i + 1]], P[T[i + 2]]];
      put([...p, ...q, ...r], Math.min(p[0], q[0], r[0]), Math.min(p[1], q[1], r[1]), Math.max(p[0], q[0], r[0]), Math.max(p[1], q[1], r[1]));
    }
  }
  return G;
}
/** whether a point is on it, or within m of it (3 at the most) @param {string} id @param {number} x @param {number} y @param {number} [m] */
export function onMapped(id, x, y, m = 0) {
  const M = of(id), L = M && squaresOf(M).get(sq(Math.floor(x / SQ), Math.floor(y / SQ)));
  if (L) for (let i = 0; i < L.length; i++) { // (nothing made: asked for each tuft that comes into view)
    const q = L[i];
    if (q.length === 5) { if (apart(q, 0, x, y) < q[4] + m) return true; continue; }
    const a = side(q, 0, 2, x, y), b = side(q, 2, 4, x, y), c = side(q, 4, 0, x, y);
    if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) return true;
    if (m && (apart(q, 0, x, y) < m || apart(q, 2, x, y) < m || Math.hypot(q[4] - x, q[5] - y) < m)) return true;
  }
  return false;
}
/** which side of a piece's side @param {number[]} q @param {number} i @param {number} j @param {number} x @param {number} y */
const side = (q, i, j, x, y) => (q[j] - q[i]) * (y - q[i + 1]) - (q[j + 1] - q[i + 1]) * (x - q[i]);
/** how far a point is from the side of a piece that begins at i @param {number[]} q @param {number} i @param {number} x @param {number} y */
function apart(q, i, x, y) {
  const dx = q[i + 2] - q[i], dy = q[i + 3] - q[i + 1], t = Math.max(0, Math.min(1, ((x - q[i]) * dx + (y - q[i + 1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(q[i] + dx * t - x, q[i + 1] + dy * t - y);
}
/** how near a lot's edge (m) a tree the scan has in it really grows beside it: the scan has its crown's middle (tools/lidar/mapped.py INTO) */
const INTO = 9;
/** Where a trunk goes that the scan has in the middle of a path, or just inside a parking lot or a court: beside it. @param {string} id @param {number} x @param {number} y @returns {[number, number]} */
export function besidePath(id, x, y) {
  const M = of(id), L = M && squaresOf(M).get(sq(Math.floor(x / SQ), Math.floor(y / SQ)));
  if (!L) return [x, y];
  for (const q of L) if (q.length === 5) {
    const d = apart(q, 0, x, y), to = q[4] + 0.45;
    if (d >= to || q[4] > 2.5) continue;
    const l = Math.hypot(q[2] - q[0], q[3] - q[1]) || 1, nx = -(q[3] - q[1]) / l, ny = (q[2] - q[0]) / l, o = (x - q[0]) * nx + (y - q[1]) * ny, k = (o < 0 ? -to : to) - o;
    return [x + nx * k, y + ny * k];
  }
  if (L.some((q) => q.length > 5)) for (const a of M.AREAS) {
    if (a[0] !== 0 || a.length < 9) continue;
    let inside = false, near = Infinity; const at = [x, y], n = a.length;
    for (let i = 3, j = n - 2; i + 1 < n; j = i, i += 2) {
      const ax = a[j], ay = a[j + 1], bx = a[i], by = a[i + 1];
      if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), px = ax + dx * t, py = ay + dy * t, d = Math.hypot(px - x, py - y);
      if (d < near) { near = d; const k = (d + 0.7) / (d || 1); at[0] = x + (px - x) * k; at[1] = y + (py - y) * k; }
    }
    if (inside) return near < INTO ? [at[0], at[1]] : [x, y];
  }
  return [x, y];
}
