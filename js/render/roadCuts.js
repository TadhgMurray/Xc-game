// A road in a cutting that the land's 4 m grid has filled level, where a footbridge goes over it from bank to bank: sunk again under
// the bridge, so that its deck meets both banks (it had a ramp down at each end, off ground that is really as high as the deck).

import { clamp } from '../util.js';

/** by course: the bridge, from end to end, and how deep the road lies below its ends as drawn (m) @type {Record<string, [number, number, number, number, number][]>} */
const CUTS = {
  // the footbridge over the parkway: its ends at 23.0 and 22.7 m, the road at 17.7 (USGS 3DEP, 1 m)
  vcp: [[957.2, -841.6, 951.6, -815.5, 5.3]],
};
/** half the cutting's floor and how wide its banks are, and how far along the road it goes on as deep and is gone */
const FLOOR = 6, SIDE = 5, FULL = 14, GONE = 80;

/** @param {{ sc: { course: { id: string } }, ways(): { X: ArrayLike<number>, Y: ArrayLike<number>, hwL: ArrayLike<number>, n: number } }} v
 * @param {import('./ground.js').Ground} G @param {any[][] | undefined} roads the course's roads (lidar.js) */
export function sinkRoads(v, G, roads) {
  for (const [x0, y0, x1, y1, deep] of CUTS[v.sc.course.id] ?? []) {
    const bx = (x0 + x1) / 2, by = (y0 + y1) / 2, L = Math.hypot(x1 - x0, y1 - y0), tx = (x1 - x0) / L, ty = (y1 - y0) / L;
    const w = v.ways(), R = GONE + 20, N = G.nx + 1;
    /** @type {number[][]} */ const S = [], /** @type {number[][]} */ C = [];
    for (const r of roads ?? []) if (r[0] === 'm') for (let k = 3; k + 3 < r.length; k += 2) if (Math.hypot(r[k] - bx, r[k + 1] - by) < R || Math.hypot(r[k + 2] - bx, r[k + 3] - by) < R) S.push([r[k], r[k + 1], r[k + 2], r[k + 3], r[1] / 2]);
    for (let p = 0; p < w.n; p++) if (Math.hypot(w.X[p] - bx, w.Y[p] - by) < R + 20) C.push([w.X[p], w.Y[p], w.hwL[p]]);
    for (let j = Math.max(0, Math.floor((by - GONE - G.y0) / G.C)); j <= Math.min(G.ny, (by + GONE - G.y0) / G.C); j++) for (let i = Math.max(0, Math.floor((bx - GONE - G.x0) / G.C)); i <= Math.min(G.nx, (bx + GONE - G.x0) / G.C); i++) {
      const x = G.x0 + i * G.C, y = G.y0 + j * G.C, far = clamp((GONE - Math.hypot(x - bx, y - by)) / (GONE - FULL), 0, 1);
      if (!far) continue;
      let d = Infinity, c = Infinity;
      for (const [ax, ay, ex, ey, hw] of S) { const ux = ex - ax, uy = ey - ay, t = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1), 0, 1); d = Math.min(d, Math.hypot(ax + ux * t - x, ay + uy * t - y) - hw); }
      for (const [ax, ay, hw] of C) c = Math.min(c, Math.hypot(ax - x, ay - y) - hw);
      // (by the bridge no wider than it: its ends are on the banks)
      const u = (x - bx) * tx + (y - by) * ty, o = Math.abs((x - bx) * ty - (y - by) * tx), under = Math.max(clamp((L / 2 - 1 - Math.abs(u)) / SIDE, 0, 1), clamp((o - 8) / 12, 0, 1));
      // (its floor from one grass edge to the other, both ways of the road in one cutting; and the course's own ground left as it is)
      G.Z[j * N + i] -= deep * far * far * (3 - 2 * far) * under * clamp((FLOOR - 2 + SIDE - d) / SIDE, 0, 1) * clamp((c - 3) / 5, 0, 1);
    }
  }
}
/** what the cuts of a course are worked out from, as numbers (what its ground is kept under: groundStore.js) @param {string} id @param {any[][] | undefined} roads */
export const cutsOf = (id, roads) => (CUTS[id] ? [...CUTS[id].flat(), FLOOR, SIDE, FULL, GONE, ...(roads ?? []).filter((r) => r[0] === 'm').flatMap((r) => r.slice(1))] : []);
