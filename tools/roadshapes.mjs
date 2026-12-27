// Roads and paving that don't look like a road from the course: laid by hand in pieces that swell and shrink, side by side with each
// one's curb across the other's asphalt, with scraps of grass left between, or with a step where one mapped way joins the next.
//   node tools/roadshapes.mjs [course ...] [--all] [--scraps] [--json FILE]   (--all: the small ones too; --scraps: what js/data/roadScraps.js holds)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OPEN, viewOf } from './structures.mjs';
import { lidarOf } from '../js/render/lidar.js';
import { groundOf, onAsphalt, onGround, shouldersOf } from '../js/render/xcTracks.js';
import { SCRAPS } from '../js/data/roadScraps.js';
import { ROAD, roadGeom, tapers } from '../js/render/chaseRoads.js';

/** how far from the course's edge a runner makes a road's shape out (m) */ const SEEN = 150;
/** the raster's cell (m) */ const C = 0.5;
/** a road's width may change this much of itself in REACH meters */ const SWING = 0.15, REACH = 20;
/** grass closed in by asphalt smaller than this is a scrap and no island (m2) */ const SCRAP = 30;
const ASPHALT = new Set(['m', 'l', 'p', 's']);

/** @typedef {{ what: 'swell' | 'curb' | 'scrap' | 'step', x: number, y: number, off: number, size: number, kind: string }} Fault
 *   size: the swing (of 1), the curb's meters, the scrap's m2, or the step's meters */

/** @param {number[][]} q four corners @param {number} x @param {number} y */
function inside(q, x, y) {
  let s = 0;
  for (let k = 0; k < 4; k++) { const [px, py] = q[k], [qx, qy] = q[(k + 1) % 4]; s += (qx - px) * (y - py) - (qy - py) * (x - px) > 0 ? 1 : -1; }
  return Math.abs(s) === 4;
}

/** an outline round points, over the shoulders that close them in too @param {number[][]} L @returns {number[]} */
function around(L) {
  const P = L.flatMap(([x, y]) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [x + 1.6 * Math.cos((k * Math.PI) / 4), y + 1.6 * Math.sin((k * Math.PI) / 4)])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (/** @type {number[][]} */ Q) => { /** @type {number[][]} */ const h = []; for (const p of Q) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0.05) h.pop(); h.push(p); } return h.slice(0, -1); };
  return [...half(P), ...half([...P].reverse())].flatMap((p) => p.map((q) => Math.round(q * 10) / 10));
}

/** @param {any} v @param {number[][] | null} [scraps] filled with the outlines of the scraps of grass there are, those paved already too @returns {Fault[]} */
export function roadFaults(v, scraps = null) {
  const { X, Y, hwL, lap } = v, roads = (v.roads ?? lidarOf(v.sc.course.id)?.osm?.roads ?? []).filter((/** @type {any[]} */ r) => ASPHALT.has(r[0]) && !(r[2] & 2));
  // (not footpaths: grass between those is grass)
  const laid = groundOf(v).filter((/** @type {any} */ l) => (l.g.surf === 'road' || l.g.surf === 'paved' && (!l.g.way || l.g.way.some((/** @type {number[]} */ p) => p[2] > 6.5))) && !l.g.litter && !l.g.col);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let p = 0; p < lap; p++) { x0 = Math.min(x0, X[p]); x1 = Math.max(x1, X[p]); y0 = Math.min(y0, Y[p]); y1 = Math.max(y1, Y[p]); }
  x0 -= SEEN; y0 -= SEEN; x1 += SEEN; y1 += SEEN;
  const off = (/** @type {number} */ x, /** @type {number} */ y) => { let b = Infinity; for (let p = 0; p < lap; p += 2) { const d = Math.hypot(X[p] - x, Y[p] - y) - hwL[p]; if (d < b) b = d; } return Math.max(0, b); };
  /** @type {Fault[]} */ const out = [];
  const put = (/** @type {Fault['what']} */ what, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ size, /** @type {string} */ kind) => { const d = off(x, y); if (d <= SEEN) out.push({ what, x: Math.round(x), y: Math.round(y), off: Math.round(d), size: Math.round(size * 100) / 100, kind }); };

  // how wide each piece laid by hand is, every meter or so along it
  for (const { rows, g } of laid) {
    if (!g.way) continue; // (a band is an outline traced: as wide as it is)
    const m = rows.map((/** @type {number[][]} */ r) => { const a = r[0], b = r[r.length - 1]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; });
    let worst = 0, at = 0;
    for (let i = 0; i < m.length; i++) for (let j = i + 1, l = 0; j < m.length; j++) {
      l += Math.hypot(m[j][0] - m[j - 1][0], m[j][1] - m[j - 1][1]); if (l > REACH) break;
      const s = Math.abs(m[i][2] - m[j][2]) / Math.max(m[i][2], m[j][2]); if (s > worst) { worst = s; at = i; }
    }
    if (worst > SWING && Math.max(...m.map((/** @type {number[]} */ q) => q[2])) > 5) put('swell', m[at][0], m[at][1], worst, g.surf);
  }
  // a step where one way of a road joins the next
  const drawn = tapers(roads), ends = roads.flatMap((/** @type {any[]} */ r) => [[r[3], r[4], r[1], r], [r[r.length - 2], r[r.length - 1], r[1], r]]);
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const a = ends[i], b = ends[j]; if (a[3] === b[3] || Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.5) continue;
    if (ends.filter((/** @type {any[]} */ e) => Math.hypot(e[0] - a[0], e[1] - a[1]) <= 1.5).length > 2) continue; // (a junction)
    if (Math.abs(a[2] - b[2]) > 1.2 && Math.abs(a[2] - b[2]) / Math.max(a[2], b[2]) > SWING && ![a, b].some((e) => { const t = drawn.get(roads.indexOf(e[3])); return t && (t[0] || t[2]); })) put('step', a[0], a[1], Math.abs(a[2] - b[2]), a[3][0] + b[3][0]);
  }
  // every curb as it is drawn, by whether asphalt that isn't its own lies under it
  const { road } = roadGeom({ roads }, () => 0), grit = [1, 3, 5].map((k) => parseInt(ROAD.shoulder.slice(k, k + 2), 16) / 255);
  /** whose curb it is: the road whose edge is nearest it @param {number} x @param {number} y */
  const own = (x, y) => {
    let b = Infinity, w = -1;
    roads.forEach((/** @type {any[]} */ r, /** @type {number} */ i) => {
      for (let k = 3; k + 3 < r.length; k += 2) { const dx = r[k + 2] - r[k], dy = r[k + 3] - r[k + 1], t = Math.max(0, Math.min(1, ((x - r[k]) * dx + (y - r[k + 1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.abs(Math.hypot(r[k] + dx * t - x, r[k + 1] + dy * t - y) - r[1] / 2 - 0.6); if (d < b) { b = d; w = i; } }
    });
    return w;
  };
  /** @type {Map<string, [number, number, number]>} */ const curb = new Map();
  const over = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ l, /** @type {string} */ k) => {
    const q = `${k}|${Math.round(x / 30)}|${Math.round(y / 30)}`, was = curb.get(q); curb.set(q, [was?.[0] ?? x, was?.[1] ?? y, (was?.[2] ?? 0) + l]);
  };
  for (let t = 0; t < road.I.length; t += 6) { // (two triangles a piece, its corners 0 1 of one end and 4 of the other)
    const [a, b, c] = [road.I[t], road.I[t + 1], road.I[t + 2]].map((n) => n * 13); if (grit.some((g, k) => Math.abs(road.V[a + 3 + k] - g) > 0.004)) continue;
    const d = road.I[t + 4] * 13, mx = (road.V[a] + road.V[b]) / 2, my = (road.V[a + 1] + road.V[b + 1]) / 2, nx = (road.V[c] + road.V[d]) / 2, ny = (road.V[c + 1] + road.V[d + 1]) / 2, l = Math.hypot(nx - mx, ny - my), n = Math.ceil(l / 2);
    for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, x = mx + (nx - mx) * f, y = my + (ny - my) * f; if (onAsphalt(roads, x, y) && !onGround(v, x, y) && onAsphalt(roads, x, y, own(x, y))) over(x, y, l / n, 'map'); }
  }
  groundOf(v).forEach((/** @type {any} */ { rows, g }, /** @type {number} */ i) => {
    if (g.surf !== 'road') return;
    for (const { rows: R } of shouldersOf(v, i)) for (let j = 1; j < R.length; j++) {
      const x = (R[j][0][0] + R[j][1][0]) / 2, y = (R[j][0][1] + R[j][1][1]) / 2;
      if (onAsphalt(roads, x, y) || groundOf(v).some((/** @type {any} */ o) => o.rows !== rows && (o.g.surf === 'road' || o.g.surf === 'paved') && o.rows.some((/** @type {number[][]} */ b, /** @type {number} */ q) => q > 0 && inside([o.rows[q - 1][0], o.rows[q - 1][b.length - 1], b[b.length - 1], b[0]], x, y)))) over(x, y, Math.hypot(R[j][0][0] - R[j - 1][0][0], R[j][0][1] - R[j - 1][0][1]), 'laid');
    }
  });
  for (const [k, [x, y, l]] of curb) put('curb', x, y, l, k.split('|')[0]);
  // scraps of grass closed in: what of the raster the outside doesn't reach
  const nx = Math.ceil((x1 - x0) / C), ny = Math.ceil((y1 - y0) / C), M = new Uint8Array(nx * ny);
  const four = (/** @type {number[][]} */ q) => {
    const ya = Math.max(0, Math.floor((Math.min(...q.map((p) => p[1])) - y0) / C)), yb = Math.min(ny - 1, Math.ceil((Math.max(...q.map((p) => p[1])) - y0) / C));
    for (let j = ya; j <= yb; j++) {
      const y = y0 + (j + 0.5) * C; let a = Infinity, b = -Infinity;
      for (let k = 0; k < q.length; k++) { const [px, py] = q[k], [qx, qy] = q[(k + 1) % q.length]; if ((py <= y) !== (qy <= y)) { const t = px + ((y - py) / (qy - py)) * (qx - px); a = Math.min(a, t); b = Math.max(b, t); } }
      if (b > a) for (let i = Math.max(0, Math.round((a - x0) / C)); i < Math.min(nx, Math.round((b - x0) / C)); i++) M[j * nx + i] = 1;
    }
  };
  for (const r of roads) for (let k = 3; k + 3 < r.length; k += 2) {
    const [ax, ay, bx, by] = [r[k], r[k + 1], r[k + 2], r[k + 3]], l = Math.hypot(bx - ax, by - ay) || 1, h = r[1] / 2 + 1.2, nxx = (-(by - ay) / l) * h, nyy = ((bx - ax) / l) * h, ex = ((bx - ax) / l) * h * 0.5, ey = ((by - ay) / l) * h * 0.5;
    four([[ax + nxx - ex, ay + nyy - ey], [bx + nxx + ex, by + nyy + ey], [bx - nxx + ex, by - nyy + ey], [ax - nxx - ex, ay - nyy - ey]]);
  }
  for (const { rows } of laid) for (let i = 1; i < rows.length; i++) four([rows[i - 1][0], rows[i - 1][rows[i - 1].length - 1], rows[i][rows[i].length - 1], rows[i][0]]);
  for (const { rows, g } of groundOf(v)) if (g.isle) for (let i = 1; i < rows.length; i++) { // (one that is there: no scrap)
    const q = [rows[i - 1][0], rows[i - 1][rows[i - 1].length - 1], rows[i][rows[i].length - 1], rows[i][0]]; four(q);
  }
  if (!scraps) for (const p of SCRAPS[v.sc.course.id] ?? []) four(Array.from({ length: p.length / 2 }, (_, k) => [p[k * 2], p[k * 2 + 1]]));
  const st = new Int32Array(nx * ny);
  for (let s = 0; s < nx * ny; s++) {
    if (M[s]) continue;
    let n = 0, h = 0, sx = 0, sy = 0; st[n++] = s; M[s] = 2;
    while (h < n) { const c = st[h++], i = c % nx, j = (c - i) / nx; sx += i; sy += j; if (i && !M[c - 1]) { M[c - 1] = 2; st[n++] = c - 1; } if (i < nx - 1 && !M[c + 1]) { M[c + 1] = 2; st[n++] = c + 1; } if (j && !M[c - nx]) { M[c - nx] = 2; st[n++] = c - nx; } if (j < ny - 1 && !M[c + nx]) { M[c + nx] = 2; st[n++] = c + nx; } }
    const a = n * C * C; if (a < SCRAP && a >= 1) {
      put('scrap', x0 + (sx / n + 0.5) * C, y0 + (sy / n + 0.5) * C, a, 'grass');
      if (scraps && off(x0 + (sx / n + 0.5) * C, y0 + (sy / n + 0.5) * C) <= SEEN) scraps.push(around(Array.from(st.subarray(0, n), (c) => [x0 + ((c % nx) + 0.5) * C, y0 + (Math.floor(c / nx) + 0.5) * C])));
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const A = process.argv.slice(2), jf = A.includes('--json') ? A[A.indexOf('--json') + 1] : null, ids = A.filter((a, i) => !a.startsWith('--') && A[i - 1] !== '--json');
  /** @type {Record<string, Fault[]>} */ const res = {};
  for (const c of OPEN) {
    if (ids.length && !ids.includes(c.id)) continue;
    const v = await viewOf(c, { teams: 8 });
    if (A.includes('--scraps')) { /** @type {number[][]} */ const L = []; roadFaults(v, L); if (L.length) console.log(`  ${c.id}: ${JSON.stringify(L)},`); continue; } // (js/data/roadScraps.js, a line a course)
    const F = res[c.id] = roadFaults(v);
    for (const f of F) if (A.includes('--all') || f.what !== 'curb' || f.size > 3) console.log(`${c.id}: ${f.what} (${f.kind}) ${f.size} at ${f.x}, ${f.y}, ${f.off} m off`);
  }
  if (jf) writeFileSync(jf, JSON.stringify(res));
}
