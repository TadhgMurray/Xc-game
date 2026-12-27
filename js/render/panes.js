// A window with many small panes in a wall the race comes right up to (Hopkinton's barn), in the behind view: drawn as one piece,
// each frame anew, in whole pixels. As faces of the wall's own, every bar went to the pixels by itself: they came out thick and
// thin, some not at all, and stepped at different places where the wall is seen at an angle.

import { PROJ } from './sceneryShared.js';

/** @typedef {{ p: import('./solids.js').P3[], n: [number, number], frame: string, glass: string[] }} Panes p: its corners as one looks at it, from the
 *   lower left around to the right; n: how many panes across and up; frame: its frame's and bars' color; glass: its panes', most of them the first */

/** where each corner is, x and y in the picture's pixels and how far off, and how big a meter is there @type {number[][]} */
const AT = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
/** where pane i of n begins (e 0) or ends (1) over so many pixels, g between two: the same from both sides @param {number} i @param {number} n
 * @param {number} len @param {number} g @param {0 | 1} e */
const edge = (i, n, len, g, e) => (2 * i + e <= n ? Math.round(((i + e) * (len + g)) / n) : len + g - Math.round(((n - i - e) * (len + g)) / n)) - g * e;

/** @param {import('./chase.js').ChaseView} v @param {any} rec what is drawn into the 3D picture with (chaseGL.js RecCtx) @param {Panes[]} list
 * @param {(c: string, d: number) => string} fog */
export function drawPanes(v, rec, list, fog) {
  for (let q = 0; q < list.length; q++) {
    const W = list[q];
    rec.begin(1);
    const M = rec.m;
    let k = 0, i = 0;
    for (; i < 4; i++) {
      const p = W.p[i], a = AT[i];
      if (!v.projTo(p[0], p[1], p[2])) break;
      a[0] = M[0] * PROJ[0] + M[4]; a[1] = M[3] * PROJ[1] + M[5]; a[2] = PROJ[2]; k += (PROJ[3] * M[0]) / 4;
    }
    if (i < 4) continue;
    const [A, B, C, D] = AT, x0 = Math.round((A[0] + D[0]) / 2), w = Math.round((B[0] + C[0]) / 2) - x0;
    if (w < 3 || x0 + w < 0 || x0 > rec.canvas.width) continue; // (from behind its right is on its left)
    M[0] = M[3] = 1; M[1] = M[2] = M[4] = M[5] = 0;
    const hl = A[1] - D[1], hr = B[1] - C[1], same = Math.abs(hl - hr) < 2, bar = Math.max(1, Math.round(k * 0.045)), rim = Math.max(1, Math.round(k * 0.08));
    const wi = w - 2 * rim, nx = Math.max(1, Math.min(W.n[0], Math.floor((wi + bar) / (2 + bar)))), ny = Math.max(1, Math.min(W.n[1], Math.floor((Math.min(hl, hr) - 2 * rim + bar) / (2 + bar))));
    if (wi < 1) continue;
    const fall = C[1] - D[1], top = (/** @type {number} */ x) => Math.round(Math.abs(fall) < 2.5 ? D[1] + fall / 2 : D[1] + (fall * (x + 0.5)) / w), // (all but level: level)
       high = (/** @type {number} */ x) => Math.round(same ? (hl + hr) / 2 : hl + ((hr - hl) * (x + 0.5)) / w);
    const l0 = 1 / Math.min(A[2], D[2]), r0 = 1 / Math.min(B[2], C[2]);
    for (let a = 0; a < w;) { // a stretch of it at a time that is level in the picture: frame, bars and panes step together
      const y = top(a), h = high(a);
      let b = a + 1;
      while (b < w && top(b) === y && high(b) === h) b++;
      const d = Math.min(1 / (l0 + ((r0 - l0) * a) / w), 1 / (l0 + ((r0 - l0) * b) / w)), hi = h - 2 * rim; // (in front of the wall behind all of the stretch)
      rec.d = Math.max(0.05, d - 0.1 - d * 0.004);
      rec.fillStyle = fog(W.frame, d); rec.fillRect(x0 + a, y, b - a, h);
      for (let c = 0; c < nx && hi > 0; c++) {
        const l = Math.max(a, rim + edge(c, nx, wi, bar, 0)), r = Math.min(b, rim + edge(c, nx, wi, bar, 1));
        if (r > l) for (let j = 0; j < ny; j++) {
          const t = edge(j, ny, hi, bar, 0), u = edge(j, ny, hi, bar, 1), o = (c * 7 + j * 5 + q * 3) % 11;
          rec.fillStyle = fog(W.glass[o === 4 || o === 9 ? 1 : 0], d); rec.fillRect(x0 + l, y + rim + t, r - l, u - t);
        }
      }
      a = b;
    }
    rec.end();
  }
}
