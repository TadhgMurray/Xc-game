// Where the side view's course runs through woods: where the course says so, and where the trees measured on its ground (lidar.js) close
// over the land beside it. Only what is drawn hangs on this; the running goes by the course's own ground (track.terr).
import { lidarOf, lidarTrees } from './lidar.js';

/** how far out from the course's middle the land is looked at (m), on the side the view looks to */ const OUT = [6, 9, 12, 16, 20];
const CELL = 3, KEY = (/** @type {number} */ x, /** @type {number} */ y) => (x + 8192) * 16384 + y + 8192;

/**
 * Each meter of the race, 1 in the woods. @param {import('./scene.js').Scene} sc @returns {{ at: Uint8Array, runs: [number, number][] }}
 */
export function sideWoods(sc) {
  const tr = sc.track, N = tr.D + 1, at = new Uint8Array(N), L = lidarOf(sc.course.id), P = sc.race.plan;
  for (let m = 0; m < N; m++) at[m] = tr.terr[tr.idx(m)] === 'woods' ? 1 : 0;
  if (L) {
    /** the ground under a crown, in squares @type {Set<number>} */ const roof = new Set();
    for (const t of lidarTrees(L)) {
      const r = (t.r[0] + t.r[1] + t.r[2] + t.r[3]) / 4;
      if (t.h < 6 || t.base === 0) continue;
      for (let x = Math.floor((t.x - r) / CELL); x * CELL <= t.x + r; x++) for (let y = Math.floor((t.y - r) / CELL); y * CELL <= t.y + r; y++) {
        if (Math.hypot((x + 0.5) * CELL - t.x, (y + 0.5) * CELL - t.y) <= r + 1) roof.add(KEY(x, y));
      }
    }
    // how much of it is roofed, each ten meters
    const T = 10, K = Math.ceil(N / T), share = new Float32Array(K + 1);
    for (let k = 0; k < K; k++) {
      let n = 0, of = 0;
      for (let m = k * T; m < Math.min(N, k * T + T); m += 3) {
        const p = Math.floor(tr.lapPos(m)) % P.n;
        for (const o of OUT) { of++; if (roof.has(KEY(Math.floor((P.X[p] + P.TY[p] * o) / CELL), Math.floor((P.Y[p] - P.TX[p] * o) / CELL)))) n++; }
      }
      share[k] = n / of;
    }
    // woods from where they close in to where they open out; not a few trees, nor a gap of a few steps
    let from = -1;
    for (let k = 0; k <= K; k++) {
      const s = k < K ? (share[Math.max(0, k - 1)] + share[k] * 2 + share[Math.min(K - 1, k + 1)]) / 4 : 0;
      if (from < 0 && s > 0.72) from = k;
      else if (from >= 0 && s <= 0.55) { if (k - from >= 4) at.fill(1, from * T, Math.min(N, k * T)); from = -1; }
    }
  }
  /** @type {[number, number][]} */ const runs = [];
  for (let m = 0; m < N;) {
    let e = m;
    while (e < N && at[e] === at[m]) e++;
    if (at[m]) runs.push([m, e === N ? tr.D : e]);
    else if (m && e < N && e - m < 25) { at.fill(1, m, e); runs[runs.length - 1][1] = e; }
    m = e;
  }
  for (let i = runs.length - 1; i > 0; i--) if (runs[i][0] - runs[i - 1][1] < 1) { runs[i - 1][1] = runs[i][1]; runs.splice(i, 1); }
  return { at, runs };
}
