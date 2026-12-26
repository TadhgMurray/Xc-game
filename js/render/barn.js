// The old barn at Hopkinton Fairgrounds, by the last climb. In no map: its corners are from the course's aerial photo, its heights from
// the laser scan (USGS 3DEP, 2015: ground 117.3 m, eaves 122.4, ridge 125.8), its look from the host club's drawing of it: brown boards
// upright, dark under the eaves, a shingled gable with two small windows, a wide door with a barred light over it. Which end has the
// door no source says: here the one to the open ground, where the course comes up.
/** @typedef {import('./solids.js').P3} P3 */
const BOARD = '#7a573a', BOARDS = ['#6d4c32', '#86633f', '#64452d'], STAIN = '#3c2a1e', SHINGLE = '#6a5541', TRIM = '#5a3f2a', ROOF = '#a3a2a0', DOOR = '#5d4029', DARK = '#26201b', BAR = '#8b7359';
/** its corners: the door's end left and right as one faces it from outside, and how long it is that way @type {[number, number][]} */
const [A, B, C] = [[357.7, -335.9], [366.7, -345.1], [373.2, -318.9]];

/** @param {import('./solids.js').Solids} S @param {(x: number, y: number) => number} land */
export function barn(S, land) {
  const w = Math.hypot(B[0] - A[0], B[1] - A[1]), l = Math.hypot(C[0] - A[0], C[1] - A[1]), ux = (C[0] - A[0]) / l, uy = (C[1] - A[1]) / l, vx = uy, vy = -ux;
  /** a from its door's end, b across from its left side, z @returns {P3} */ const at = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ z) => [A[0] + ux * a + vx * b, A[1] + uy * a + vy * b, z];
  const g = (/** @type {number} */ a, /** @type {number} */ b) => { const [x, y] = at(a, b, 0); return land(x, y); };
  let lo = Infinity, sum = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) { const z = g((l * i) / 8, (w * j) / 4); lo = Math.min(lo, z); sum += z / 45; }
  const z0 = lo - 0.5, eave = sum + 5.1, ridge = sum + 8.5, pitch = (ridge - eave) / (w / 2);
  S.begin('house', 'the barn').foot.push([at(0, 0, 0), at(0, w, 0), at(l, w, 0), at(l, 0, 0)].map((q) => /** @type {[number, number]} */ ([q[0], q[1]])));
  const ring = (/** @type {number} */ a) => [at(a, 0, z0), at(a, 0, eave), at(a, w / 2, ridge), at(a, w, eave), at(a, w, z0)];
  S.loft([ring(0), ring(l)], (k) => [BOARD, ROOF, ROOF, BOARD, DARK][k], { cap: BOARD });
  for (const s of [-1, 1]) { // its roof, a slab a side, out past the walls
    const q = (/** @type {number} */ a) => { const b1 = w / 2 + s * (w / 2 + 0.4), e = eave - 0.4 * pitch; return [at(a, w / 2, ridge + 0.02), at(a, b1, e + 0.02), at(a, b1, e + 0.2), at(a, w / 2, ridge + 0.2)]; };
    S.loft([q(-0.35), q(l + 0.35)], ROOF, { cap: TRIM });
  }
  /** a face on a wall: k 0 the door's end, 1 the far one, 2 and 3 its left and right sides; from u0 to u1 along it, z over the ground's middle */
  const on = (/** @type {number} */ k, /** @type {number[][]} */ p, /** @type {string} */ c, out = 0.05, fine = false) => {
    const q = p.map(([u, z]) => (k === 0 ? at(-out, u, z) : k === 1 ? at(l + out, u, z) : k === 2 ? at(u, -out, z) : at(u, w + out, z)));
    S.face(k === 0 || k === 3 ? q : q.reverse(), c, fine);
  };
  const box = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ a, /** @type {number} */ b) => [[u0, a], [u1, a], [u1, b], [u0, b]];
  const rnd = (/** @type {number} */ i) => { const v = Math.sin(i * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); };
  for (const k of [0, 1, 2, 3]) {
    const n = k < 2 ? w : l;
    for (let u = 0.25, i = k * 100; u < n - 0.5; i++) { // boards of other browns, and the dark that rain left under the eaves
      const d = 0.25 + rnd(i) * 0.35, stain = 0.35 + rnd(i + 50) * (k < 2 ? 0.5 : 1.3);
      if (i % 2) on(k, box(u, u + d, z0 + 0.1, eave - 0.05), BOARDS[i % 3], 0.03, true);
      on(k, box(u, u + d, eave - 0.1 - stain, eave - 0.1), STAIN, 0.045, true);
      u += d;
    }
    for (const u of [0, n - 0.24]) on(k, box(u, u + 0.24, z0 + 0.1, eave - 0.05), TRIM, 0.055);
  }
  for (const k of [0, 1]) { // the gables
    on(k, [[0.35, eave + 0.05], [w - 0.35, eave + 0.05], [w / 2, ridge - 0.2]], SHINGLE, 0.04);
    for (let z = eave + 0.5; z < ridge - 0.6; z += 0.45) { const b = (z - eave) / pitch + 0.45; on(k, box(b, w - b, z, z + 0.07), TRIM, 0.05, true); }
    for (const u of [w / 2 - 1.5, w / 2 + 0.6]) { on(k, box(u - 0.1, u + 1, eave + 0.7, eave + 1.95), TRIM, 0.06); on(k, box(u, u + 0.9, eave + 0.8, eave + 1.85), DARK, 0.07); }
  }
  // the door in the middle of its end, the light over it with its bars
  const zd = Math.max(g(0, w / 2 - 1.7), g(0, w / 2 + 1.7)), top = Math.min(zd + 3.4, eave - 1);
  on(0, box(w / 2 - 1.95, w / 2 + 1.95, z0 + 0.1, eave - 0.12), TRIM, 0.06); on(0, box(w / 2 - 1.7, w / 2 + 1.7, z0 + 0.1, top), DOOR, 0.07);
  on(0, box(w / 2 - 1.7, w / 2 + 1.7, top + 0.15, eave - 0.3), DARK, 0.07);
  for (let u = w / 2 - 1.5; u < w / 2 + 1.6; u += 0.3) on(0, box(u, u + 0.06, top + 0.15, eave - 0.3), BAR, 0.08, true);
}
