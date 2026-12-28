// @ts-check
// Where two legs of a course run side by side with next to nothing between them (out along a trail and back along it), they are one trail: drawn as one, with no strip of
// grass down its middle and no ropes there. Read by race meter alone, like the ropes.

/** @typedef {import('./chase.js').ChaseView} View */
/** the most ground between two legs of one trail (m); how nearly side by side they run; how long for; how far along the race the other leg is, at least */ const GAP = 2.5, ALONG = 0.95, LEAST = 24, OTHER = 60, CELL = 24;
/** where they draw apart a little and come together again: the most ground between them there (m), and how long for */ const BULGE = 5, BRIEF = 100;

/** How much wider each meter's way is on its left (2s) and its right (2s + 1), to meet the leg beside it: 0 for nearly all; none on a track. @param {View} v @returns {Generator<void, Float32Array>} */
export function* oneSteps(v) {
  const D = v.sc.track.D, n = Math.floor(D) + 1;
  if (v.sc.course.track) return new Float32Array(0);
  const W = new Float32Array(n * 2), F = new Float32Array(n * 2), A = new Float32Array(n * 5), at = new Map();
  const key = (/** @type {number} */ x, /** @type {number} */ y) => Math.floor(x / CELL) * 100003 + Math.floor(y / CELL);
  for (let s = 0; s < n; s++) {
    if (s % 1000 === 999) yield;
    const a = v.at(s), k = key(a.x, a.y), g = at.get(k);
    A.set([a.x, a.y, a.tx, a.ty, v.hw(s)], s * 5);
    if (s % 2) continue;
    if (g) g.push(s); else at.set(k, [s]);
  }
  for (let s = 0; s < n; s++) {
    if (s % 400 === 399) yield;
    const o = s * 5, x = A[o], y = A[o + 1], h = A[o + 4];
    if (h > 9) continue; // (a start field)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of at.get(key(x + i * CELL, y + j * CELL)) ?? []) {
      const p = q * 5;
      if (Math.abs(q - s) < OTHER || A[p + 4] > 9 || Math.abs(A[o + 2] * A[p + 2] + A[o + 3] * A[p + 3]) < ALONG) continue;
      const dx = A[p] - x, dy = A[p + 1] - y;
      if (Math.abs(dx * A[o + 2] + dy * A[o + 3]) > 1.2) continue;
      const off = dx * A[o + 3] - dy * A[o + 2], gap = Math.abs(off) - h - A[p + 4], k = s * 2 + (off > 0 ? 1 : 0);
      if (gap > -0.6 && gap <= GAP) W[k] = Math.max(W[k], gap / 2 + 0.9);
      else if (gap > GAP && gap <= BULGE) F[k] = Math.max(F[k], gap / 2 + 0.9);
    }
  }
  for (const k of [0, 1]) for (let s = 1; s < n; s++) {
    if (W[s * 2 + k] || !F[s * 2 + k] || !W[s * 2 - 2 + k]) continue;
    let e = s; while (e < n && !W[e * 2 + k] && F[e * 2 + k]) e++;
    if (e < n && W[e * 2 + k] && e - s <= BRIEF) for (let m = s; m < e; m++) W[m * 2 + k] = F[m * 2 + k];
    s = e;
  }
  // (not where they only pass each other)
  for (const k of [0, 1]) for (let s = 0; s < n; s++) {
    if (!W[s * 2 + k]) continue;
    let e = s, last = s;
    while (e < n && e - last < 5) { if (W[e * 2 + k]) last = e; e++; }
    for (let m = s; m <= last; m++) if (last - s < LEAST) W[m * 2 + k] = 0; else if (!W[m * 2 + k]) W[m * 2 + k] = W[(m - 1) * 2 + k];
    s = last;
  }
  return W;
}
