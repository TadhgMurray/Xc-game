// The old barn at Hopkinton Fairgrounds, which every full lap runs straight through (its course: js/data/xcCourses2.js). In no map: its
// corners are from the course's aerial photo, its heights from the laser scan (USGS 3DEP, 2015: ground 117.3 m, eaves 122.4, ridge
// 125.8), its look from the host club's photo and drawings of it: brown boards upright, dark under the eaves, a shingled gable with two
// small windows, a wide door in the middle of the southwest end with a barred light over it, and, the doors open, a clear way
// through its whole length between two rows of posts. That the far end is the same, how far apart the posts are and the frame over
// them no source says: those are as such barns are built.
/** @typedef {import('./solids.js').P3} P3 */
const BOARD = '#7a573a', BOARDS = ['#6d4c32', '#86633f', '#64452d'], STAIN = '#3c2a1e', SHINGLE = '#6a5541', TRIM = '#5a3f2a', ROOF = '#a3a2a0', DARK = '#26201b', BAR = '#8b7359';
/** inside: the boards, the posts and beams, the roof's underside, in its shade */ const IN = '#4b3726', FRAME = '#6b4e35', UNDER = '#5a4431', GAP = '#b39a72';
/** its corners: the end the course comes in at, left and right as one faces it from outside, and how long it is that way @type {[number, number][]} */
const [A, B, C] = [[357.6, -335.8], [366.6, -345], [373.1, -318.8]];
/** the floor's earth, from a door in */ const FLOOR = ['#9a7f5c', '#836a4c', '#705a41', '#665139'];
/** half the doorway, half the way between the posts, a wall's thickness, m */ const DOOR = 1.95, AISLE = 2.6, T = 0.16;

/** @param {import('./solids.js').Solids} S @param {(x: number, y: number) => number} land */
export function barn(S, land) {
  const w = Math.hypot(B[0] - A[0], B[1] - A[1]), l = Math.hypot(C[0] - A[0], C[1] - A[1]), ux = (C[0] - A[0]) / l, uy = (C[1] - A[1]) / l, vx = uy, vy = -ux, m = w / 2;
  /** a in from the end the course comes in at, b across from its left side, z @returns {P3} */ const at = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ z) => [A[0] + ux * a + vx * b, A[1] + uy * a + vy * b, z];
  const g = (/** @type {number} */ a, /** @type {number} */ b) => { const [x, y] = at(a, b, 0); return land(x, y); };
  let lo = Infinity, sum = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) { const z = g((l * i) / 8, (w * j) / 4); lo = Math.min(lo, z); sum += z / 45; }
  const z0 = lo - 0.5, way = Math.max(g(0, m), g(l, m)), eave = Math.max(sum + 5.1, way + 4.7), ridge = eave + 3.4, pitch = (ridge - eave) / m, top = way + 3.5;
  const plan = (/** @type {number[][]} */ q) => q.map(([a, b]) => /** @type {[number, number]} */ (at(a, b, 0).slice(0, 2)));
  const slab = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ b0, /** @type {number} */ b1) => plan([[a0, b0], [a0, b1], [a1, b1], [a1, b0]]);

  // its walls, each as thick as its boards and posts: what stands on the ground, the doorways open between
  const W = S.begin('house', 'the barn');
  for (const p of [slab(0, l, 0, T), slab(0, l, w - T, w), ...[0, l - T].flatMap((a) => [slab(a, a + T, T, m - DOOR), slab(a, a + T, m + DOOR, w - T)])]) { W.foot.push(p); S.prism(p, z0, eave, BOARD); }
  for (const a of [0, l - T]) { // over the door, and the gable
    const end = (/** @type {number} */ b0, /** @type {number} */ z1, /** @type {number} */ b2, /** @type {number} */ z2) => [a, a + T].map((q) => [at(q, b0, z1), at(q, b2, z1), at(q, b2, z2), at(q, b0, z2)]);
    S.loft(end(m - DOOR, top, m + DOOR, eave), BOARD, { cap: BOARD });
    S.loft([a, a + T].map((q) => [at(q, 0, eave), at(q, w, eave), at(q, m, ridge)]), BOARD, { cap: BOARD });
  }
  for (const s of [-1, 1]) { // its roof, a slab a side, out past the walls
    const q = (/** @type {number} */ a) => { const b1 = m + s * (m + 0.4), e = eave - 0.4 * pitch; return [at(a, m, ridge + 0.02), at(a, b1, e + 0.02), at(a, b1, e + 0.2), at(a, m, ridge + 0.2)]; };
    S.loft([q(-0.35), q(l + 0.35)], (k) => [UNDER, TRIM, ROOF, TRIM][k], { cap: TRIM });
  }
  /** a face on a wall: k 0 the near end, 1 the far one, 2 and 3 its left and right sides, 4 to 7 the same walls from inside; from u0 to u1 along it */
  const on = (/** @type {number} */ k, /** @type {number[][]} */ p, /** @type {string} */ c, out = 0.05, fine = false) => {
    const d = k > 3 ? -T - out : out, e = k & 3, q = p.map(([u, z]) => (e === 0 ? at(-d, u, z) : e === 1 ? at(l + d, u, z) : e === 2 ? at(u, -d, z) : at(u, w + d, z)));
    S.face((e === 0 || e === 3) === k < 4 ? q : q.reverse(), c, fine);
  };
  const box = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ a, /** @type {number} */ b) => [[u0, a], [u1, a], [u1, b], [u0, b]];
  const rnd = (/** @type {number} */ i) => { const v = Math.sin(i * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); };
  /** whether a board from u to v of an end crosses its doorway */ const door = (/** @type {number} */ k, /** @type {number} */ u, /** @type {number} */ v) => (k & 3) < 2 && v > m - DOOR - 0.2 && u < m + DOOR + 0.2;
  for (const k of [0, 1, 2, 3]) {
    const n = k < 2 ? w : l;
    for (let u = 0.25, i = k * 100; u < n - 0.5; i++) { // boards of other browns, and the dark that rain left under the eaves
      const d = 0.25 + rnd(i) * 0.35, stain = 0.35 + rnd(i + 50) * (k < 2 ? 0.5 : 1.3), low = door(k, u, u + d) ? top + 0.2 : z0 + 0.1;
      if (i % 2) on(k, box(u, u + d, low, eave - 0.05), BOARDS[i % 3], 0.03, true);
      on(k, box(u, u + d, Math.max(low, eave - 0.1 - stain), eave - 0.1), STAIN, 0.045, true);
      u += d;
    }
    for (const u of [0, n - 0.24]) on(k, box(u, u + 0.24, z0 + 0.1, eave - 0.05), TRIM, 0.055);
    // from inside: the boards in shade, day between some of them
    if (k > 1) on(k + 4, box(T, l - T, z0 + 0.1, eave - 0.02), IN, 0.02);
    else for (const p of [box(T, m - DOOR, z0 + 0.1, eave), box(m + DOOR, w - T, z0 + 0.1, eave), box(m - DOOR, m + DOOR, top, eave), [[T, eave], [w - T, eave], [m, ridge - 0.05]]]) on(k + 4, p, IN, 0.02);
    for (let u = 0.6, i = k * 100 + 40; u < n - 0.6; u += 0.5 + rnd(i) * 0.9, i++) { const a = rnd(i + 9) * 1.6; if (!door(k, u, u)) on(k + 4, box(u, u + 0.025, way + 0.3 + a, eave - 0.3 - rnd(i + 21) * 1.4), GAP, 0.03, true); }
  }
  for (const k of [0, 1]) { // the gables
    on(k, [[0.35, eave + 0.05], [w - 0.35, eave + 0.05], [m, ridge - 0.2]], SHINGLE, 0.04);
    for (let z = eave + 0.5; z < ridge - 0.6; z += 0.45) { const b = (z - eave) / pitch + 0.45; on(k, box(b, w - b, z, z + 0.07), TRIM, 0.05, true); }
    for (const u of [m - 1.5, m + 0.6]) { on(k, box(u - 0.1, u + 1, eave + 0.7, eave + 1.95), TRIM, 0.06); on(k, box(u, u + 0.9, eave + 0.8, eave + 1.85), DARK, 0.07); on(k + 4, box(u, u + 0.9, eave + 0.8, eave + 1.85), '#cfd6d8', 0.04); }
    // the doorway's frame, the light over it with its bars
    for (const [u0, u1, a, b] of [[m - DOOR - 0.25, m - DOOR, z0 + 0.1, eave - 0.12], [m + DOOR, m + DOOR + 0.25, z0 + 0.1, eave - 0.12], [m - DOOR, m + DOOR, top, top + 0.22]]) on(k, box(u0, u1, a, b), TRIM, 0.06);
    on(k, box(m - DOOR + 0.2, m + DOOR - 0.2, top + 0.34, eave - 0.3), DARK, 0.07); on(k + 4, box(m - DOOR + 0.2, m + DOOR - 0.2, top + 0.34, eave - 0.3), '#c4c8c4', 0.04);
    for (let u = m - DOOR + 0.35; u < m + DOOR - 0.2; u += 0.3) { on(k, box(u, u + 0.06, top + 0.34, eave - 0.3), BAR, 0.08, true); on(k + 4, box(u, u + 0.06, top + 0.34, eave - 0.3), IN, 0.05, true); }
  }
  // the frame: posts either side of the way, a beam along each row and one across at each pair, the rafters
  const n = 5, zb = eave - 0.35;
  for (const b of [m - AISLE, m + AISLE]) S.beam(at(T, b, zb + 0.3), at(l - T, b, zb + 0.3), 0.22, 0.26, FRAME);
  for (let i = 0; i <= n; i++) {
    const a = 0.45 + ((l - 0.9) * i) / n;
    for (const s of [-1, 1]) {
      const b = m + s * AISLE;
      S.prism(plan([[a - 0.12, b - 0.12], [a - 0.12, b + 0.12], [a + 0.12, b + 0.12], [a + 0.12, b - 0.12]]), g(a, b) - 0.4, zb + 0.2, FRAME);
      S.beam(at(a, b + s * 0.1, zb - 0.9), at(a, m + s * (AISLE - 0.95), zb - 0.02), 0.12, 0.12, FRAME, true); // (its brace)
      S.beam(at(a, m, ridge - 0.12), at(a, m + s * (m - T), eave + T * pitch - 0.1), 0.14, 0.16, FRAME);
    }
    S.beam(at(a, T, zb), at(a, w - T, zb), 0.2, 0.24, FRAME);
  }
  // the floor, bare earth in the shade, lighter by the doors
  const rows = 23, wide = 6;
  for (let i = 0; i < rows; i++) for (let j = 0; j < wide; j++) {
    const a0 = T / 2 + ((l - T) * i) / rows, a1 = a0 + (l - T) / rows, b0 = T + ((w - 2 * T) * j) / wide, b1 = b0 + (w - 2 * T) / wide, by = Math.min(i, rows - 1 - i), mid = j === 2 || j === 3;
    S.face([[a0, b0], [a0, b1], [a1, b1], [a1, b0]].map(([a, b]) => at(a, b, g(a, b) + 0.04)), FLOOR[mid && by < 3 ? by : 3]);
  }
  // (no grass, tree or fan in it: all the ground under its roof)
  S.begin('barn floor', 'the barn\'s floor').foot.push(slab(0, l, 0, w));
}

/** How far under a barn's roof race meter s is: 0 outside, 1 a few meters in from its doors. @param {import('../sim/types.js').Feature[]} list the course's
 * features @param {number} s @param {number} [ease] over how many meters, from as far before a door to as far past it */
export function underRoof(list, s, ease = 1.5) {
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    if (f.type !== 'barn') continue;
    const d = Math.min(s - f.at, f.at + (f.len ?? 0) - s);
    if (d > -ease) return Math.min(1, (d + ease) / (2 * ease));
  }
  return 0;
}
