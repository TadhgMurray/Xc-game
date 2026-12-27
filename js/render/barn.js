// The old barn at Hopkinton Fairgrounds, which every full lap runs straight through (its course: js/data/xcCourses2.js). In no map: its
// corners are from the course's aerial photo, its heights from the laser scan (USGS 3DEP, 2015: ground 117.3 m, eaves 122.4, ridge
// 125.8), its outside from the host club's photo of the southwest end: upright boards of all widths, near black where rain runs down them
// and tan where the eaves keep it off, a gable of level boards bleached in patches, two windows of small panes, a long white light over
// a wide door of two brown leaves. The club's drawings look through it, doors open, between two rows of posts.
// Guessed, as New England barns of its kind are (a drive from gable to gable, stalls along one side, the hay on the other, lofts over both):
// that the far end is like the near one, the frame, all that stands inside, which boards let light through.
/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {[number, number, number]} RGB */
import { rgbOf, Solids } from './solids.js';

/** its corners: the end the course comes in at, left and right as one faces it from outside, and how long it is that way @type {[number, number][]} */
const [A, B, C] = [[357.6, -335.8], [366.6, -345], [373.1, -318.8]];
/** half the doorway, half the way between the posts, a wall's thickness, m */ const DOOR = 1.95, AISLE = 2.6, T = 0.16;
const FRAME = '#6a4c33', BEAM = '#5d432d', TRIM = '#3d2f25', WHITE = '#d3d0c6', PANE = '#232830', IRON = '#2e2c2b', HAY = ['#a88a48', '#b99a55', '#93773b', '#c4a763'];
/** the floor's earth, from a door in */ const FLOOR = ['#9a7f5c', '#836a4c', '#705a41', '#665139'];

/** any number to one from 0 to 1 @param {number} i @param {number} [k] */
const rnd = (i, k = 0) => { const v = Math.sin(i * 91.7 + k * 17.3 + 3.1) * 43758.5453; return v - Math.floor(v); };
/** @param {RGB} a @param {RGB} b @param {number} t @returns {RGB} */
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const [SOOT, BROWN, TAN, OCHRE, GRAY, IN0, IN1, IN2] = ['#2a2320', '#4b3828', '#8f714f', '#a87a49', '#7d6b5a', '#33251a', '#4a3625', '#634932'].map((h) => /** @type {RGB} */ (rgbOf(h)));
/** a board's color, l from black with wet to tan @param {number} l @returns {RGB} */
const wood = (l) => (l < 0.35 ? mix(SOOT, BROWN, Math.max(0, l) / 0.35) : mix(BROWN, TAN, Math.min(1, (l - 0.35) / 0.65)));

/** @param {import('./solids.js').Solids} S @param {(x: number, y: number) => number} land @param {number} az where the sun is */
export function barn(S, land, az) {
  const w = Math.hypot(B[0] - A[0], B[1] - A[1]), l = Math.hypot(C[0] - A[0], C[1] - A[1]), ux = (C[0] - A[0]) / l, uy = (C[1] - A[1]) / l, vx = uy, vy = -ux, m = w / 2;
  /** a in from the end the course comes in at, b across from its left side, z @returns {P3} */ const at = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ z) => [A[0] + ux * a + vx * b, A[1] + uy * a + vy * b, z];
  const g = (/** @type {number} */ a, /** @type {number} */ b) => { const [x, y] = at(a, b, 0); return land(x, y); };
  let lo = Infinity, sum = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) { const z = g((l * i) / 8, (w * j) / 4); lo = Math.min(lo, z); sum += z / 45; }
  const z0 = lo - 0.5, way = Math.max(g(0, m), g(l, m)), eave = Math.max(sum + 5.1, way + 4.7), ridge = eave + 3.4, pitch = (ridge - eave) / m, top = way + 3.5;
  const plan = (/** @type {number[][]} */ q) => q.map(([a, b]) => /** @type {[number, number]} */ (at(a, b, 0).slice(0, 2)));
  const slab = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ b0, /** @type {number} */ b1) => plan([[a0, b0], [a0, b1], [a1, b1], [a1, b0]]);

  /** @type {In['boxes']} */ const boxes = []; /** @type {In['holes']} */ const holes = [];
  // its walls, each as thick as its boards and posts: what stands on the ground, the doorways open between
  const W = S.begin('house', 'the barn');
  for (const p of [slab(0, l, 0, T), slab(0, l, w - T, w), ...[0, l - T].flatMap((a) => [slab(a, a + T, T, m - DOOR), slab(a, a + T, m + DOOR, w - T)])]) { W.foot.push(p); S.prism(p, z0, eave, '#463629'); }
  for (const a of [0, l - T]) { // over the door, and the gable
    const end = (/** @type {number} */ b0, /** @type {number} */ z1, /** @type {number} */ b2, /** @type {number} */ z2) => [a, a + T].map((q) => [at(q, b0, z1), at(q, b2, z1), at(q, b2, z2), at(q, b0, z2)]);
    S.loft(end(m - DOOR, top, m + DOOR, eave), TRIM);
    S.loft([a, a + T].map((q) => [at(q, 0, eave), at(q, w, eave), at(q, m, ridge)]), '#6f5b48');
  }
  for (const s of [-1, 1]) { // its roof, a slab a side, out past the walls
    const q = (/** @type {number} */ a) => { const b1 = m + s * (m + 0.4), e = eave - 0.4 * pitch; return [at(a, m, ridge + 0.02), at(a, b1, e + 0.02), at(a, b1, e + 0.2), at(a, m, ridge + 0.2)]; };
    S.loft([q(-0.35), q(l + 0.35)], (k) => ['#4a3827', TRIM, '#8f8d8a', TRIM][k], { cap: TRIM });
  }
  /** a face flat on a side: k 0 the near end, 1 the far one, 2 and 3 its left and right sides, 4 to 7 the same walls from inside; p: along it and up */
  const on = (/** @type {number} */ k, /** @type {number[][]} */ p, /** @type {string | RGB} */ c, out = 0.05, fine = false) => {
    const d = k > 3 ? -T - out : out, e = k & 3, q = p.map(([u, z]) => (e === 0 ? at(-d, u, z) : e === 1 ? at(l + d, u, z) : e === 2 ? at(u, -d, z) : at(u, w + d, z)));
    S.face((e === 0 || e === 3) === k < 4 ? q : q.reverse(), c, fine);
  };
  const box = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ a, /** @type {number} */ b) => [[u0, a], [u1, a], [u1, b], [u0, b]];
  /** the ground along a wall */ const foot = (/** @type {number} */ k, /** @type {number} */ u) => (k === 0 ? g(0, u) : k === 1 ? g(l, u) : k === 2 ? g(u, 0) : g(u, w));

  // upright boards, no two as wide, each its own weather: tan under the eaves, black where the rain runs, gray and bleached between
  for (const k of [0, 1, 2, 3]) {
    const n = k < 2 ? w : l, light = (/** @type {number} */ u) => (k < 2 ? 0.1 + 0.3 * (k ? 1 - u / n : u / n) : k === 3 ? 0.34 : 0.14); // (the near end's right half is the paler one, in the photo)
    for (let u = 0, i = k * 400 + 1; u < n - 0.02; i++) {
      const v = Math.min(n, u + 0.17 + rnd(i) * 0.24), end = n - v < 0.12 ? n : v, inDoor = k < 2 && end > m - DOOR && u < m + DOOR, low = inDoor ? top : Math.min(foot(k, u), foot(k, end)) - 0.05;
      const own = light(u) + (rnd(i, 1) - 0.5) * 0.62, wet = 0.3 + rnd(i, 2) * 0.5, H = eave - low, cells = Math.max(1, Math.round(H / 0.5)), streak = 0.2 + rnd(i, 15) * 0.25;
      if (rnd(i, 7) < 0.045 && !inDoor) { on(k, box(u, end, low, eave), mix(TAN, OCHRE, rnd(i, 8)), 0.03, true); u = end; continue; } // (a board put in since)
      for (let c = 0; c < cells; c++) {
        const f = (c + 0.5) / cells, dry = Math.max(0, f - 0.8) * 5, run = f < 0.85 ? -0.26 * Math.max(0, 1 - Math.abs(f - wet) / streak) : 0, q = own + dry * 0.7 + run + (rnd(i * 13 + c, 3) - 0.5) * 0.13 - (f < 0.12 ? 0.15 : 0);
        const col = rnd(i, 4) < 0.2 ? mix(wood(q), GRAY, 0.4) : dry > 0.4 ? mix(wood(q), OCHRE, 0.5) : wood(q);
        on(k, box(u + 0.012, end - 0.012, low + (H * c) / cells, low + (H * (c + 1)) / cells), col, 0.03, true);
      }
      if (rnd(i, 5) < 0.5) { const x = u + (end - u) * (0.3 + rnd(i, 6) * 0.4), z = low + H * rnd(i, 9) * 0.6; on(k, box(x, x + 0.022, z, z + 0.5 + rnd(i, 10) * 1.6), SOOT, 0.036, true); } // (a check in its grain)
      u = end;
    }
    // the timber it stands on, field stones under it, its corners
    for (let u = 0.02, i = k * 90; u < n - 0.05; i++) {
      const v = Math.min(n - 0.02, u + 0.3 + rnd(i, 11) * 0.45), z = foot(k, (u + v) / 2);
      if (k > 1 || v < m - DOOR - 0.1 || u > m + DOOR + 0.1) { on(k, box(u, v, z - 0.3, z + 0.1 + rnd(i, 12) * 0.08), mix([0.36, 0.35, 0.34], [0.55, 0.53, 0.5], rnd(i, 13)), 0.07, true); on(k, box(u, v, z + 0.14, z + 0.34), mix(BROWN, GRAY, 0.3 + rnd(i, 14) * 0.3), 0.06, true); }
      u = v;
    }
    for (const u of [0, n - 0.2]) on(k, box(u, u + 0.2, z0 + 0.1, eave - 0.05), TRIM, 0.055);
    if (k > 1) on(k, box(0, n, eave - 0.24, eave - 0.05), TRIM, 0.05);
  }
  // from inside: the same boards in shade, day between some of them, brighter through the wall to the sun
  for (const k of [4, 5, 6, 7]) {
    const n = k < 6 ? w : l;
    for (let u = T, i = k * 400; u < n - T - 0.02; i++) {
      const v = Math.min(n - T, u + 0.2 + rnd(i) * 0.26), inDoor = k < 6 && v > m - DOOR && u < m + DOOR, low = inDoor ? top : Math.min(foot(k - 4, u), foot(k - 4, v)) - 0.05, H = eave - low;
      for (let c = 0; c < 3; c++) on(k, box(u, v, low + (H * c) / 3, low + (H * (c + 1)) / 3), rnd(i * 5 + c, 3) < 0.5 ? mix(IN0, IN1, rnd(i, c)) : mix(IN1, IN2, rnd(i, c + 4) * 0.8), 0.02);
      const open = rnd(i, 21), sunny = open < 0.2 && rnd(i, 24) < 0.75; // (of those day shows through, the ones the sun gets in by: from the wall's foot up)
      if (!inDoor && open < 0.42) { const a = sunny ? low + 0.08 : low + 0.3 + rnd(i, 22) * 1.4, b = Math.min(eave - 0.1, a + (sunny ? 1.6 : 0.8) + rnd(i, 23) * 2.6); if (sunny) holes.push({ k: k - 4, u0: v - 0.05 - rnd(i, 25) * 0.09, u1: v + 0.03, z0: a, z1: b, k0: 0.5 }); on(k, box(v - 0.014 - open * 0.03, v + 0.01, a, b), k === 6 ? '#f0dcae' : '#b8a88c', 0.03, true); }
      u = v;
    }
    if (k > 5) for (const h of [1.5, 3]) for (let u = T; u < l - 1; u += 4.5) S.beam(at(u, k === 6 ? T + 0.06 : w - T - 0.06, g(u, k === 6 ? 0 : w) + h), at(Math.min(l - T, u + 4.5), k === 6 ? T + 0.06 : w - T - 0.06, g(Math.min(l, u + 4.5), k === 6 ? 0 : w) + h), 0.1, 0.14, BEAM, true); // (girts)
  }

  for (const k of [0, 1]) { // the gables: level boards, bleached and black in patches
    for (let z = eave, i = k * 60 + 5; z < ridge - 0.12; i++) {
      const h = 0.2 + rnd(i) * 0.12, y = Math.min(ridge - 0.02, z + h), e0 = (z - eave) / pitch, e1 = (y - eave) / pitch;
      for (let u = e0, j = 0; u < w - e0 - 0.02; j++) {
        const v = Math.min(w - e0, u + 0.35 + rnd(i * 31 + j, 1) * 1), f = (z - eave) / (ridge - eave), q = (f < 0.12 ? 0.05 : 0.5) + (rnd(i * 31 + j, 2) - 0.5) * 0.75 + (rnd(i, 3) - 0.5) * 0.3;
        const p = [[u, z + 0.01], [v, z + 0.01], [Math.min(v, w - e1), y], [Math.max(u, e1), y]];
        if (p[2][0] > p[3][0]) on(k, p, rnd(i * 17 + j, 4) < 0.3 ? mix(wood(q), GRAY, 0.5) : wood(q), 0.03, true);
        u = v;
      }
      z += h;
    }
    on(k, box(0.05, w - 0.05, eave - 0.1, eave + 0.1), '#33271f', 0.055);
    for (const s of [-1, 1]) on(k, [[m + s * (m + 0.02), eave - 0.02], [m, ridge], [m, ridge - 0.26], [m + s * (m - 0.36), eave - 0.02]][s > 0 ? 'slice' : 'reverse'](), TRIM, 0.06); // (the rakes)
    // its two windows, three panes by five, and the light over the door, fourteen by three, as in the photo: fewer from afar (panes.js)
    const light = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ nx, /** @type {number} */ nz, r = 0.06) => {
      for (let i = 0, c = (u1 - u0) / (nx > 9 ? nx / 2 : nx), p = Math.round((u1 - u0) / c); i < p; i++) holes.push({ k, u0: u0 + i * c + 0.04, u1: u0 + (i + 1) * c - 0.04, z0: a, z1: b, k0: 0.55 });
      on(k, box(u0 - r - 0.07, u1 + r + 0.07, a - r - 0.1, b + r + 0.1), TRIM, 0.065); on(k + 4, box(u0 - r - 0.04, u1 + r + 0.04, a - r - 0.04, b + r + 0.04), TRIM, 0.035);
      for (const e of [-0.09, T + 0.05]) { // (from outside and from inside: panes.js)
        const x = k ? l - e : e, L = box(u0 - r, u1 + r, a - r, b + r).map(([u, z]) => at(x, u, z)), turn = (e < 0) === !k;
        (W.panes ??= []).push({ p: turn ? L : [L[1], L[0], L[3], L[2]], n: [nx, nz], frame: e < 0 ? WHITE : IN_SASH, glass: e < 0 ? [PANE, '#46505c'] : ['#cfd8dc', '#bcc8cf'] });
      }
    };
    for (const u of [m - 2.05, m + 1.25]) light(u, u + 0.8, eave + 0.55, eave + 1.95, 3, 5);
    light(m - DOOR + 0.1, m + DOOR - 0.1, top + 0.36, Math.min(eave - 0.3, top + 0.95), 14, 3, 0.08);
    holes.push({ k, u0: m - DOOR, u1: m + DOOR, z0: foot(k, m) + 0.02, z1: top, k0: 0.5 });
    // the doorway's frame, a heavy head over it
    for (const u of [m - DOOR - 0.24, m + DOOR]) on(k, box(u, u + 0.24, foot(k, u) - 0.05, top), '#46382b', 0.07);
    on(k, box(m - DOOR - 0.3, m + DOOR + 0.3, top, top + 0.24), '#4d3d2e', 0.08);
    // its two leaves, slid open along the wall inside on their rail
    const face = k ? l - T - 0.1 : T + 0.1, dir = k ? -1 : 1;
    for (const s of [-1, 1]) {
      const b0 = m + s * (DOOR + 0.02), b1 = m + s * (DOOR + 1.95), z = g(face, (b0 + b1) / 2) + 0.12;
      for (let j = 0; j < 8; j++) { const p = b0 + ((b1 - b0) * j) / 8, q = b0 + ((b1 - b0) * (j + 0.96)) / 8; solid(face, face + dir * 0.05, Math.min(p, q), Math.max(p, q), z, top + 0.05, mix([0.3, 0.17, 0.09], [0.47, 0.3, 0.16], rnd(j + k * 9, s + 2))); }
      for (const h of [0.5, 1.7, 2.9]) solid(face + dir * 0.05, face + dir * 0.09, Math.min(b0, b1), Math.max(b0, b1), z + h, z + h + 0.16, '#57391f');
      for (const f of [0.2, 0.8]) S.beam(at(face + dir * 0.1, b0 + (b1 - b0) * f, top - 0.3), at(face + dir * 0.1, b0 + (b1 - b0) * f, top + 0.2), 0.06, 0.05, IRON, true);
    }
    S.beam(at(face + dir * 0.06, m - 4, top + 0.22), at(face + dir * 0.06, m + 4, top + 0.22), 0.06, 0.09, IRON);
  }

  // the roof: sheets of old metal, their seams, rust down from the nails and along the eaves
  const roof = (/** @type {number} */ s, /** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ t0, /** @type {number} */ t1, /** @type {string | RGB} */ c, out = 0.03) => {
    const p = [[a0, t0], [a0, t1], [a1, t1], [a1, t0]].map(([a, t]) => { const d = t * (m + 0.4); return at(a, m + s * d, ridge + 0.2 - d * pitch + out); });
    S.face(s > 0 ? p : p.reverse(), c, true);
  };
  for (const s of [-1, 1]) for (let a = -0.35, i = s * 50 + 60; a < l + 0.3; a += 0.76, i++) {
    const e = Math.min(l + 0.35, a + 0.76);
    for (let j = 0; j < 3; j++) { const c = mix([0.5, 0.5, 0.5], [0.66, 0.65, 0.63], rnd(i * 3 + j)); roof(s, a, e, j / 3, (j + 1) / 3, rnd(i * 3 + j, 2) < 0.16 ? mix(c, [0.47, 0.3, 0.2], 0.45) : c); }
    if (rnd(i, 4) < 0.6) { const x = a + rnd(i, 5) * 0.5, t = rnd(i, 6) * 0.6; roof(s, x, x + 0.12 + rnd(i, 7) * 0.16, t, t + 0.12 + rnd(i, 8) * 0.28, mix([0.5, 0.42, 0.36], [0.5, 0.31, 0.2], rnd(i, 9)), 0.045); }
    roof(s, a, a + 0.05, 0, 1, '#6f6e6c', 0.05);
    if (rnd(i, 10) < 0.7) roof(s, a, e, 0.955, 1, '#7a6250', 0.045);
  }
  S.beam(at(-0.36, m, ridge + 0.24), at(l + 0.36, m, ridge + 0.24), 0.36, 0.07, '#7d7b78');
  // and from under it: its boards, no two alike, light where one has shrunk
  for (const s of [-1, 1]) for (let j = 0; j < 15; j++) for (let a = T, i = j * 40 + s * 7; a < l - T - 0.1; i++) {
    const e = Math.min(l - T, a + 2.4 + rnd(i) * 2.6), d0 = (j / 15) * (m - 0.2), d1 = ((j + 0.94) / 15) * (m - 0.2), p = (/** @type {number} */ b, /** @type {number} */ u) => at(u, m + s * b, ridge - b * pitch - 0.02), q = [p(d0, a), p(d0, e), p(d1, e), p(d1, a)];
    S.face(s > 0 ? q : q.reverse(), mix(IN0, IN2, 0.25 + rnd(i, 1) * 0.6)); a = e;
  }

  /** a box in the barn's own frame */
  function solid(/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ b0, /** @type {number} */ b1, /** @type {number} */ z1, /** @type {number} */ z2, /** @type {string | RGB} */ c, /** @type {string | RGB} */ c2 = c) {
    boxes.push({ q: [a0, a1, b0, b1, z1, z2], c: typeof c2 === 'string' ? rgbOf(c2) : c2 });
    const r = (/** @type {number} */ z) => [at(a0, b0, z), at(a0, b1, z), at(a1, b1, z), at(a1, b0, z)];
    S.loft([r(z1), r(z2)], hex(c), { cap: hex(c2), fine: true });
  }

  // the frame: posts either side of the way on their stones, a beam along each row, a tie across at each pair, braces, rafters, purlins
  const n = 5, zb = eave - 0.35, bay = (l - 0.9) / n, post = (/** @type {number} */ i) => 0.45 + bay * i, loft = way + 2.72;
  for (const b of [m - AISLE, m + AISLE]) S.beam(at(T, b, zb + 0.3), at(l - T, b, zb + 0.3), 0.24, 0.28, FRAME);
  for (let i = 0; i <= n; i++) {
    const a = post(i);
    for (const s of [-1, 1]) {
      const b = m + s * AISLE, z = g(a, b);
      S.prism(plan([[a - 0.13, b - 0.13], [a - 0.13, b + 0.13], [a + 0.13, b + 0.13], [a + 0.13, b - 0.13]]), z - 0.4, zb + 0.2, FRAME); boxes.push({ q: [a - 0.13, a + 0.13, b - 0.13, b + 0.13, z - 0.4, zb + 0.2], c: rgbOf(FRAME) });
      solid(a - 0.24, a + 0.24, b - 0.24, b + 0.24, z - 0.3, z + 0.13, '#6f6b66', '#7f7a74');
      S.beam(at(a, b, zb - 1), at(a, m + s * (AISLE - 1.05), zb), 0.13, 0.15, FRAME, true);
      for (const e of [-1, 1]) if (a + e > 0.5 && a + e < l - 0.5) S.beam(at(a, b, zb - 0.8), at(a + e * 0.95, b, zb + 0.22), 0.12, 0.14, BEAM, true);
      for (const x of [z + 1.1, z + 2.1]) { const p = [at(a - 0.05, b - s * 0.145, x), at(a + 0.03, b - s * 0.145, x), at(a + 0.03, b - s * 0.145, x + 0.5), at(a - 0.05, b - s * 0.145, x + 0.5)]; S.face(s > 0 ? p.reverse() : p, '#543b27', true); } // (checks in it)
      S.beam(at(a, b, loft - 0.18), at(a, m + s * (m - T), loft - 0.18), 0.16, 0.2, BEAM); // (what the loft lies on)
    }
    S.beam(at(a, T, zb), at(a, w - T, zb), 0.22, 0.26, FRAME);
    S.beam(at(a, m, ridge - 0.5), at(a, m, zb), 0.14, 0.14, BEAM, true);
  }
  for (let a = 0.45; a < l; a += bay / 4) for (const s of [-1, 1]) S.beam(at(a, m, ridge - 0.12), at(a, m + s * (m - T), eave + T * pitch - 0.1), 0.1, 0.14, BEAM, true);
  for (const s of [-1, 1]) S.beam(at(T, m + s * m * 0.5, ridge - m * 0.5 * pitch - 0.24), at(l - T, m + s * m * 0.5, ridge - m * 0.5 * pitch - 0.24), 0.14, 0.18, FRAME);

  /** a bale, along the barn or across it */
  const bale = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ z, /** @type {number} */ i, across = false) => {
    const [da, db] = across ? [0.24, 0.47] : [0.47, 0.24], c = /** @type {RGB} */ (mix(rgbOf(HAY[i & 3]), rgbOf(HAY[(i * 7 + 1) & 3]), rnd(i)));
    solid(a - da, a + da, b - db, b + db, z, z + 0.38, c, mix(c, [0.85, 0.74, 0.46], 0.35));
    for (const f of [-0.45, 0.45]) if (across) solid(a - da - 0.012, a + da + 0.012, b + db * f - 0.012, b + db * f + 0.012, z, z + 0.392, '#6b5427'); else solid(a + da * f - 0.012, a + da * f + 0.012, b - db - 0.012, b + db + 0.012, z, z + 0.392, '#6b5427');
  };
  /** loose hay in a heap, h high: paler toward its top, dark where it lies, straws every way over it and out past its edge; by: another lies against it, 1 further in, -1 nearer the door */
  const heap = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ ra, /** @type {number} */ rb, /** @type {number} */ z, /** @type {number} */ h, /** @type {number} */ i, by = 0) => {
    boxes.push({ q: [a - ra * 0.85, a + ra * 0.85, b - rb * 0.85, b + rb * 0.85, z, z + h * 0.75], c: null });
    const N = 13, UP = [[1.04, 0], [1.02, 0.13], [0.9, 0.36], [0.73, 0.6], [0.52, 0.81], [0.28, 0.95], [0.05, 1]], mid = at(a, b, z + h * 0.2);
    /** @param {number} f how far up, in rings @param {number} t around, in corners @returns {P3} */
    const on = (f, t) => {
      const j = Math.min(UP.length - 2, Math.floor(f)), e = f - j, k = Math.floor(t), q = t - k, w = (/** @type {number} */ s) => 0.86 + rnd(i * 20 + ((k + s) % N), 1) * 0.24 + rnd(i * 20 + ((k + s) % N), j + 2) * 0.06;
      const r = (UP[j][0] + (UP[j + 1][0] - UP[j][0]) * e) * (w(0) + (w(1) - w(0)) * q), y = UP[j][1] + (UP[j + 1][1] - UP[j][1]) * e, c = (t / N) * Math.PI * 2;
      return at(a + Math.cos(c) * ra * r, b + Math.sin(c) * rb * r, z + h * y);
    };
    /** a triangle, turned to face out */ const tri = (/** @type {P3} */ p, /** @type {P3} */ q, /** @type {P3} */ s, /** @type {string | RGB} */ c) => {
      const x = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], y = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
      const o = (x[1] * y[2] - x[2] * y[1]) * (p[0] - mid[0]) + (x[2] * y[0] - x[0] * y[2]) * (p[1] - mid[1]) + (x[0] * y[1] - x[1] * y[0]) * (p[2] - mid[2]);
      S.face(o < 0 ? [p, s, q] : [p, q, s], c, true);
    };
    const tone = (/** @type {number} */ f, /** @type {number} */ s) => mix(rgbOf('#6b5328'), rgbOf(HAY[3]), Math.min(1, Math.max(0, 0.12 + 0.13 * f + (rnd(i * 31 + Math.round(f * 40), s) - 0.5) * 0.22)));
    for (let j = 0; j < UP.length - 1; j++) for (let k = 0; k < N; k++) {
      const c = tone(j + 0.5, k), A = on(j, k), D = on(j + 1, k), B2 = on(j, k + 1), C2 = on(j + 1, k + 1);
      S.face([A, C2, B2], c, true, false); S.face([A, D, C2], tone(j + 0.9, k + 40), true, false);
    }
    S.face(Array.from({ length: N }, (_, k) => on(0, k)), '#5a4522', true, false); S.face(Array.from({ length: N }, (_, k) => on(UP.length - 1, N - 1 - k)), HAY[3], true, false); // (its underside, its top)
    const hid = (/** @type {P3} */ p) => { const x = p[0] - at(0, 0, 0)[0], y = p[1] - at(0, 0, 0)[1], u = x * ux + y * uy, s = x * vx + y * vy; return Math.min(u, s, l - u, w - s) < T + 0.3 || (u - a) * by > ra * 0.45 || (by && Math.abs(u - a) > ra * 0.75); };
    for (let q = 0, e = Math.round(26 + 60 * Math.min(1.4, h)); q < e; q++) { // (straws)
      const f = rb < 0.7 ? 2 + rnd(q, i + 0.3) * 3.4 : 0.5 + rnd(q, i + 0.3) * 4.9, t = rnd(q, i + 0.6) * N, A = on(f, t), far = 0.75 + rnd(q, 51) * 0.7, B2 = on(Math.max(0, Math.min(5.9, f + (rnd(q, 52) - 0.5) * 1.5)), (t + (rnd(q, 53) - 0.5) * 2 * far + N) % N), up = 0.035, wd = 0.045;
      for (const p of [A, B2]) { const x = p[0] - mid[0], y = p[1] - mid[1], u = Math.hypot(x, y) || 1; p[0] += (x / u) * up * (p === B2 ? 2.4 : 1); p[1] += (y / u) * up * (p === B2 ? 2.4 : 1); p[2] += up; }
      if (hid(A) || hid(B2)) continue; // (against a wall, or that one)
      const x = [B2[0] - A[0], B2[1] - A[1], B2[2] - A[2]], o = [A[0] - mid[0], A[1] - mid[1], (A[2] - mid[2]) * 1.3], e3 = [x[1] * o[2] - x[2] * o[1], x[2] * o[0] - x[0] * o[2], x[0] * o[1] - x[1] * o[0]], el = Math.hypot(e3[0], e3[1], e3[2]) || 1;
      tri(A, [A[0] + (e3[0] / el) * wd, A[1] + (e3[1] / el) * wd, A[2] + (e3[2] / el) * wd], B2, q % 3 ? mix(rgbOf(HAY[3]), [0.9, 0.8, 0.52], rnd(q, 54) * 0.6) : '#7a6230');
    }
  };
  // the lofts over both sides: planks, hay to the roof, some hanging over the edge
  for (const s of [-1, 1]) {
    const b0 = m + s * (AISLE + 0.02), b1 = m + s * (m - T - 0.02), lo2 = Math.min(b0, b1), hi2 = Math.max(b0, b1);
    for (let j = 0; j < 9; j++) solid(T + 0.02, l - T - 0.02, lo2 + ((hi2 - lo2) * j) / 9, lo2 + ((hi2 - lo2) * (j + 0.97)) / 9, loft - 0.08, loft, mix(IN1, IN2, rnd(j, s + 3)));
    for (let i = 0; i < n; i++) {
      const a = post(i) + bay / 2, k = i * 2 + (s > 0 ? 1 : 0), mid = m + s * (AISLE + 1.85), kind = rnd(k, 31);
      if (kind < 0.55) { heap(a - 0.6, mid, 1.7, 1.6, loft, 1.5 + rnd(k, 32) * 0.7, k, 1); heap(a + 0.9, mid + s * 0.2, 1.2, 1.4, loft, 1 + rnd(k, 33) * 0.8, k + 20, -1); }
      else for (let q = 0; q < 4; q++) for (let r = 0; r < 4 - (q >> 1); r++) for (let u = 0; u < 2; u++) if (rnd(k * 40 + q * 9 + r + u * 60, 34) < 0.9) bale(a - 1.45 + r * 0.97 + (q & 1) * 0.2, m + s * (AISLE + 0.45 + u * 0.52), loft + q * 0.385, k * 9 + q + r);
      for (let q = 0; q < 5; q++) { const x = post(i) + 0.4 + rnd(k * 6 + q, 35) * (bay - 0.8), d = 0.15 + rnd(k * 6 + q, 36) * 0.3, p = [at(x, b0 - s * 0.03, loft + 0.03), at(x + 0.12 + rnd(q, k) * 0.2, b0 - s * 0.03, loft + 0.03), at(x + 0.1, b0 - s * 0.03, loft - d)]; S.face(s > 0 ? p.reverse() : p, HAY[q & 3], true); } // (wisps over the edge)
    }
    S.beam(at(T, b0, loft + 0.75), at(l - T, b0, loft + 0.75), 0.05, 0.1, BEAM, true);
  }
  for (const a of [post(3) + 0.8, post(3) + 1.7, post(3) + 2.6, post(3) + 3.5, post(4) + 0.6, post(4) + 1.6]) S.beam(at(a, m - AISLE, zb + 0.46), at(a + (rnd(a) - 0.5) * 0.4, m + AISLE, zb + 0.46), 0.09, 0.09, '#7a5f42', true); // (poles laid over the ties)
  heap(post(3) + 2.2, m + 0.3, 1.7, 1.6, zb + 0.5, 0.55, 77);

  // stalls down the left side: partitions of old boards, a manger, a gate to each, straw on the floor
  const plank = (/** @type {number} */ i) => mix(IN2, TAN, rnd(i, 41) * 0.45), front = m - AISLE - 1.15;
  for (let i = 0; i <= n; i++) { const a = post(i), z = g(a, 2); for (let j = 0; j < 5; j++) solid(a - 0.03, a + 0.03, T, front, z + 0.08 + j * 0.27, z + 0.33 + j * 0.27, plank(i * 6 + j)); solid(a - 0.07, a + 0.07, front - 0.07, front + 0.07, z - 0.1, z + 1.55, FRAME); }
  for (let i = 0; i < n; i++) {
    const a = post(i) + 0.08, e = post(i + 1) - 0.08, gate = i % 2 ? a : e - 1.3, z = Math.min(g(a, front), g(e, front));
    for (let j = 0; j < 4; j++) { const y = z + 0.12 + j * 0.3; solid(i % 2 ? a + 1.36 : a, i % 2 ? e : e - 1.36, front - 0.02, front + 0.02, y, y + 0.24, plank(i * 9 + j + 50)); }
    for (let j = 0; j < 4; j++) solid(gate, gate + 1.3, front + 0.02, front + 0.06, z + 0.2 + j * 0.33, z + 0.32 + j * 0.33, '#7b5d3f');
    S.beam(at(gate + 0.05, front + 0.07, z + 0.24), at(gate + 1.25, front + 0.07, z + 1.27), 0.03, 0.1, '#7b5d3f', true);
    solid(a + 0.4, e - 0.4, T + 0.05, T + 0.6, z + 0.45, z + 0.85, '#5b4630', '#a88a48'); solid(a + 0.5, a + 0.6, T + 0.1, T + 0.5, z - 0.2, z + 0.46, BEAM); solid(e - 0.6, e - 0.5, T + 0.1, T + 0.5, z - 0.2, z + 0.46, BEAM);
    heap((a + e) / 2, 1.6, 1.4, 0.9, g((a + e) / 2, 1.6) - 0.05, 0.28, i + 40);
  }
  // down the right: a bench with tools over it, the baled hay, a farm wagon, the loose hay, old boards and barrels
  const R = w - T, bench = post(0) + 0.3, zt = g(bench + 1.5, R - 0.4);
  solid(bench, bench + 3.2, R - 0.75, R - 0.05, zt + 0.82, zt + 0.92, '#8a6a47'); for (const a of [bench + 0.1, bench + 2.95]) for (const b of [R - 0.7, R - 0.2]) solid(a, a + 0.12, b, b + 0.12, zt - 0.2, zt + 0.83, BEAM);
  solid(bench + 0.4, bench + 0.95, R - 0.6, R - 0.3, zt + 0.92, zt + 1.2, '#6b2f26'); solid(bench + 2.3, bench + 2.5, R - 0.65, R - 0.4, zt + 0.92, zt + 1.1, IRON);
  const wall = (/** @type {number} */ a, /** @type {number} */ z) => at(a, R - 0.13, zt + z);
  for (const [a, z, h, head] of [[0.3, 1.35, 1.3, 0], [0.75, 1.35, 1.2, 1], [1.2, 1.3, 1.35, 2], [2.9, 1.35, 1.25, 1], [3.35, 1.3, 1.3, 0]]) { // a fork, a rake, a shovel
    S.beam(wall(bench + a, z), wall(bench + a, z + h - 0.25), 0.035, 0.035, '#a98658', true);
    if (head === 0) { S.beam(wall(bench + a - 0.1, z), wall(bench + a + 0.1, z), 0.03, 0.03, IRON, true); for (const q of [-0.09, -0.03, 0.03, 0.09]) S.beam(wall(bench + a + q, z), wall(bench + a + q, z - 0.3), 0.015, 0.015, '#8b8c8d', true); }
    if (head === 1) { S.beam(wall(bench + a - 0.28, z), wall(bench + a + 0.28, z), 0.04, 0.04, '#7a5a38', true); for (let q = -0.25; q < 0.3; q += 0.1) S.beam(wall(bench + a + q, z), wall(bench + a + q, z - 0.1), 0.015, 0.015, '#7a5a38', true); }
    if (head === 2) solid(bench + a - 0.12, bench + a + 0.12, R - 0.15, R - 0.12, zt + z - 0.28, zt + z + 0.02, '#77797b');
  }
  S.beam(wall(bench + 1.65, 1.9), wall(bench + 2.45, 1.55), 0.02, 0.16, '#8f9293', true); S.beam(wall(bench + 1.5, 1.95), wall(bench + 1.68, 1.87), 0.04, 0.14, '#7a5a38', true); // (a saw)
  for (let k = 0; k < 10; k++) { const t = (k / 10) * 6.283, u = ((k + 1) / 10) * 6.283; S.beam(wall(bench + 2.05 + Math.cos(t) * 0.17, 2.3 + Math.sin(t) * 0.2), wall(bench + 2.05 + Math.cos(u) * 0.17, 2.3 + Math.sin(u) * 0.2), 0.05, 0.05, '#b39a6a', true); } // (a coil of rope)
  { const a0 = post(1) + 0.75, z = g(a0 + 1.4, R - 1) - 0.02; for (let q = 0; q < 5; q++) for (let r = 0; r < 3; r++) for (let u = 0; u < 3; u++) if (q + u < 6 && !(q === 4 && r === 2)) bale(a0 + r * 0.97 + (q & 1) * 0.12, R - 0.35 - u * 0.52, z + q * 0.385, q * 9 + r * 3 + u); }
  { // the wagon: its bed with staked sides, four spoked wheels, its tongue down
    const a = post(2) + 2.15, b = R - 1.05, z = g(a, b), q = z + 0.78, red = '#7a3b2c';
    solid(a - 1.5, a + 1.5, b - 0.62, b + 0.62, q, q + 0.1, '#7d6248');
    for (const s of [-1, 1]) for (const h of [0.12, 0.34]) solid(a - 1.5, a + 1.5, b + s * 0.62 - 0.03, b + s * 0.62 + 0.03, q + h, q + h + 0.17, red);
    for (const e of [-1.5, 1.5]) solid(a + e - 0.03, a + e + 0.03, b - 0.62, b + 0.62, q + 0.12, q + 0.5, red);
    for (const e of [-1.05, 1.05]) {
      S.beam(at(a + e, b - 0.75, z + 0.5), at(a + e, b + 0.75, z + 0.5), 0.09, 0.09, IRON, true); solid(a + e - 0.12, a + e + 0.12, b - 0.4, b + 0.4, z + 0.52, q + 0.01, BEAM);
      for (const s of [-1, 1]) for (let k = 0; k < 12; k++) {
        const t = (k / 12) * 6.283, u = ((k + 1) / 12) * 6.283, r = e < 0 ? 0.52 : 0.44, y = z + r, v = b + s * 0.76;
        S.beam(at(a + e + Math.cos(t) * r, v, y + Math.sin(t) * r), at(a + e + Math.cos(u) * r, v, y + Math.sin(u) * r), 0.06, 0.06, '#54402e', true);
        if (k % 2) S.beam(at(a + e, v, y), at(a + e + Math.cos(t) * r, v, y + Math.sin(t) * r), 0.035, 0.035, '#8a5a3c', true);
      }
    }
    S.beam(at(a - 1.4, b, z + 0.55), at(a - 2.05, b, z + 0.06), 0.08, 0.08, BEAM, true);
    heap(a, b, 1.4, 0.56, q + 0.08, 0.7, 92);
  }
  heap(post(3) + 1.5, R - 1.15, 1.6, 1.25, g(post(3) + 1.5, R - 1) - 0.1, 1.9, 61); heap(post(3) + 3.1, R - 1.3, 1.1, 1, g(post(3) + 3, R - 1) - 0.1, 1.1, 62);
  S.beam(at(post(3) + 0.5, R - 2.2, g(post(3) + 0.5, R - 2.2) + 0.3), at(post(3) + 1.1, R - 1.9, g(post(3) + 0.5, R - 2.2) + 1.65), 0.035, 0.035, '#a98658', true); // (a fork stood in it)
  for (const [a, b, c] of /** @type {[number, number, number][]} */ ([[post(4) + 3, R - 0.45, 0], [post(4) + 3.72, R - 0.5, 1], [post(4) + 3.35, R - 1.1, 2], [post(0) + 3.95, R - 0.5, 3]])) { // barrels
    const z = g(a, b) - 0.03, ring = (/** @type {number} */ r, /** @type {number} */ y) => Array.from({ length: 10 }, (_, k) => at(a + Math.cos(k * 0.6283) * r, b + Math.sin(k * 0.6283) * r, z + y)), H = [0, 0.14, 0.2, 0.42, 0.62, 0.68, 0.86];
    S.loft(H.map((y) => ring(0.26 + 0.07 * Math.sin((y / 0.86) * Math.PI), y)), (k) => ['#7b5a3a', '#6a4b2f', '#85633f'][(k + c) % 3], { cap: '#5a4129', fine: true });
    for (const y of [0.13, 0.66]) S.loft([ring(0.305, y), ring(0.31, y + 0.06)], '#4a4643', { fine: true });
  }
  for (let j = 0; j < 7; j++) { const a = post(4) + 0.4 + j * 0.24, z = g(a, R - 0.7); S.beam(at(a, R - 0.75 + rnd(j) * 0.2, z), at(a + 0.12, R - 0.1, z + 2 + rnd(j, 2) * 0.5), 0.17, 0.03, hex(plank(j + 80)), true); } // (old boards against the wall)
  { const a = post(2) - 0.42, b = m + AISLE + 0.12, z = g(a, b); for (const e of [-0.2, 0.2]) S.beam(at(a + e, b + 0.75, z), at(a + e, b - 0.06, loft + 0.6), 0.05, 0.07, '#8f7049', true); // the ladder up
    for (let q = 0.3; q < loft - z + 0.3; q += 0.3) { const f = q / (loft + 0.6 - z), y = b + 0.75 - 0.81 * f; S.beam(at(a - 0.2, y, z + q), at(a + 0.2, y, z + q), 0.035, 0.035, '#8f7049', true); } }
  // lanterns on the posts, and a string of lights from post to post for the race
  for (const s of [-1, 1]) {
    const b = m + s * (AISLE - 0.2);
    for (let i = 0; i < n; i++) {
      const a0 = post(i), sag = (/** @type {number} */ f) => at(a0 + bay * f, b, zb - 0.02 - 0.42 * 4 * f * (1 - f));
      for (let k = 0; k < 8; k++) S.beam(sag(k / 8), sag((k + 1) / 8), 0.018, 0.018, '#241f1b', true);
      for (let k = 1; k < 8; k++) { const [x, y, z] = sag(k / 8); S.beam([x, y, z - 0.02], [x, y, z - 0.11], 0.065, 0.065, k % 2 ? '#ffe6a6' : '#ffd27a', true); }
    }
    for (const i of s > 0 ? [1, 3] : [2, 4]) { const a = post(i), z = g(a, b) + 2.25, e = m + s * (AISLE - 0.28); S.beam(at(a, m + s * (AISLE - 0.1), z + 0.42), at(a, e, z + 0.42), 0.03, 0.03, IRON, true); solid(a - 0.08, a + 0.08, e - 0.08, e + 0.08, z, z + 0.05, IRON); solid(a - 0.06, a + 0.06, e - 0.06, e + 0.06, z + 0.05, z + 0.27, '#ffdf8e'); solid(a - 0.09, a + 0.09, e - 0.09, e + 0.09, z + 0.27, z + 0.33, IRON); S.beam(at(a, e, z + 0.33), at(a, e, z + 0.43), 0.02, 0.02, IRON, true); }
  }

  // the floor, bare earth in the shade, lighter by the doors, chaff trodden into it (the sun on it: barnSun)
  const rows = 46, wide = 13, step = (l - T) / rows, across = (w - 2 * T) / wide;
  const lay = (/** @type {number[][]} */ p, /** @type {string | RGB} */ c, up = 0.04, fine = false) => S.face(p.map(([a, b]) => at(a, b, g(a, b) + up)), c, fine);
  const inside = /** @type {RGB} */ (mix(IN1, IN2, 0.4));
  boxes.push({ q: [l - T, l, 0, m - DOOR, z0, ridge], c: inside }, { q: [l - T, l, m + DOOR, w, z0, ridge], c: inside }, { q: [l - T, l, m - DOOR, m + DOOR, top, ridge], c: inside },
    { q: [0, l, w - T, w, z0, eave], c: inside }, { q: [0, l, 0, T, z0, eave], c: inside });
  W.sun = barnSun({ at, g, l, w, m, ux, uy, vx, vy, boxes, holes, floor: (a, b) => earth(Math.max(0, Math.min(rows - 1, Math.floor((a - T / 2) / step))), Math.max(0, Math.min(wide - 1, Math.floor((b - T) / across)))) }, az);
  /** the floor's color, a square of it @param {number} i @param {number} j @returns {RGB} */
  function earth(i, j) {
    const by = Math.min(i / 2.6, (rows - 1 - i) / 1.6), off = Math.abs(T + across * (j + 0.5) - m), r = rnd(i * 13 + j, 51);
    return mix(rgbOf(FLOOR[off < 2.2 && by < 3 ? Math.floor(by) : 3]), r < 0.5 ? [0.3, 0.22, 0.15] : [0.62, 0.5, 0.32], (off > 1.5 ? 0.3 : 0.14) * Math.abs(r - 0.5) * 2);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < wide; j++) {
    const a0 = T / 2 + step * i, b0 = T + across * j; lay([[a0, b0], [a0, b0 + across], [a0 + step, b0 + across], [a0 + step, b0]], earth(i, j));
  }
  for (let i = 0; i < 150; i++) { const a = 0.4 + rnd(i, 52) * (l - 0.9), e = rnd(i, 53), b = m + (i % 2 ? 1 : -1) * (1.5 + e * e * 2.2), t = rnd(i, 54) * 3.14, q = 0.05 + rnd(i, 55) * 0.13; lay([[a, b], [a - Math.sin(t) * 0.03, b + Math.cos(t) * 0.03], [a + Math.cos(t) * q, b + Math.sin(t) * q]].sort((x, y) => x[0] - y[0]).slice(0, 3), HAY[i & 3], 0.055, true); }
  // (no grass, tree or fan in it: all the ground under its roof)
  S.begin('barn floor', 'the barn\'s floor').foot.push(slab(0, l, 0, w));
}
/** the sash of a light from inside */ const IN_SASH = '#8b7a66';
/** @param {string | RGB} c */
const hex = (c) => (typeof c === 'string' ? c : `#${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`);

/** The sun inside the barn: in at the near door, through the panes and between some of the boards, each patch of it followed along the sun's way to the
 * first thing it meets (the floor, a post, a bale, a stall, a wall) and laid on that, fainter the farther it has come and toward its end. Drawn while the sky is clear (sunIn).
 * @param {In} IN @param {number} az where the sun is (the course's theme), as high as all the ground is lit from (chaseGL.js) @returns {import('./solids.js').SunIn} */
function barnSun(IN, az) {
  const sun = [Math.cos(az) * Math.cos(0.6), Math.sin(az) * Math.cos(0.6), Math.sin(0.6)], S = new Solids();
  const { at, g, l, w, m, ux, uy, vx, vy, boxes, holes, floor } = IN, da = -(sun[0] * ux + sun[1] * uy), db = -(sun[0] * vx + sun[1] * vy), dz = -sun[2], D = [da, db, dz];
  /** where a hole's point u, z is, on its wall's inside @param {number} k @param {number} u @param {number} z */
  const from = (k, u, z) => (k === 0 ? [T, u, z] : k === 1 ? [l - T, u, z] : k === 2 ? [u, T, z] : [u, w - T, z]);
  const open = holes.filter((h) => (h.k === 0 ? da > 0.05 : h.k === 1 ? da < -0.05 : h.k === 2 ? db > 0.05 : db < -0.05));
  /** the first thing light from p meets: how far, which box (-1: the floor), which side of it @param {number[]} p @returns {[number, number, number]} */
  const meets = (p) => {
    let best = (p[2] - g(p[0], p[1])) / -dz;
    for (let i = 0; i < 4; i++) best = (p[2] - g(p[0] + da * best, p[1] + db * best)) / -dz;
    let what = -1, side = 5;
    for (let i = 0; i < boxes.length; i++) {
      const q = boxes[i].q;
      let t0 = 0.02, t1 = best, s = -1;
      for (let c = 0; c < 3 && t0 <= t1; c++) {
        if (Math.abs(D[c]) < 1e-6) { if (p[c] < q[2 * c] || p[c] > q[2 * c + 1]) t1 = -1; continue; }
        const n = ((D[c] > 0 ? q[2 * c] : q[2 * c + 1]) - p[c]) / D[c], f = ((D[c] > 0 ? q[2 * c + 1] : q[2 * c]) - p[c]) / D[c];
        if (n > t0) { t0 = n; s = c; }
        t1 = Math.min(t1, f);
      }
      if (t0 < t1) { best = t0; what = i; side = s; }
    }
    return [best, what, side];
  };
  for (const h of open) {
    const du = h.u1 - h.u0, wide = du > 0.5, nu = wide ? Math.ceil(du / 0.2) : 3, nz = Math.max(1, Math.ceil((h.z1 - h.z0) / 0.12));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nz; j++) {
      // (soft at its sides, and toward the end the light from highest up makes)
      const e = wide ? (i === 0 || i === nu - 1 ? 0.6 : 1) : i === 1 ? 1 : 0.45, f = (j + 0.5) / nz, k0 = h.k0 * e * Math.min(1, (1 - f) / 0.4 + 0.12);
      const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => from(h.k, h.u0 + (du * a) / nu, h.z0 + ((h.z1 - h.z0) * b) / nz)), M = P.map(meets), [, what, side] = M[0];
      if (M.some((q) => q[1] !== what || (what >= 0 && q[2] !== side) || q[2] < 0) || (what >= 0 && !boxes[what].c)) continue;
      const way = M[0][0], k = k0 * (1 - 0.4 * Math.min(1, way / 12));
      if (k < 0.05) continue;
      const R = P.map((p, q) => [p[0] + da * M[q][0], p[1] + db * M[q][0], p[2] + dz * M[q][0]]), mid = R[0], c = what < 0 ? floor(mid[0], mid[1]) : /** @type {RGB} */ (boxes[what].c);
      const q = R.map(([a, b, z]) => (what < 0 ? at(a, b, g(a, b) + 0.065) : at(a - (side === 0 ? Math.sign(da) * 0.014 : 0), b - (side === 1 ? Math.sign(db) * 0.014 : 0), z + (side === 2 ? 0.014 : 0))));
      const x = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], y = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
      const out = (x[1] * y[2] - x[2] * y[1]) * sun[0] + (x[2] * y[0] - x[0] * y[2]) * sun[1] + (x[0] * y[1] - x[1] * y[0]) * sun[2]; // (turned to the sun)
      S.face(out < 0 ? q.reverse() : q, mix(c, SUN, k), true);
    }
  }
  // and where a runner on the way is in it, a step every quarter of a meter along and across, by three heights of them
  const N = Math.ceil(l * 4), W = Math.ceil(AISLE * 8), L = new Float32Array(N * W);
  for (let i = 0; i < N; i++) for (let j = 0; j < W; j++) for (const up of [0.5, 1.1, 1.6]) {
    const a = (i + 0.5) / 4, b = m - AISLE + (j + 0.5) / 4, z = g(a, b) + up;
    for (const h of open) {
      const t = h.k < 2 ? (a - (h.k ? l : 0)) / da : (b - (h.k === 2 ? 0 : w)) / db;
      if (t < 0) continue;
      const u = h.k < 2 ? b - db * t : a - da * t, y = z - dz * t;
      if (u > h.u0 - 0.12 && u < h.u1 + 0.12 && y > h.z0 && y < h.z1) { L[i * W + j] += 1 / 3; break; }
    }
  }
  return { faces: S.cur.faces, L, N, W };
}
/** the sun's color on what it falls on */ const SUN = /** @type {RGB} */ ([0.93, 0.8, 0.55]);
/** the barn as built, for its light: its measures, all that can stand in the light's way (no color: hay, which only stops it), the openings it comes in by
 * (k: which wall) and the floor's color @typedef {{ at: (a: number, b: number, z: number) => P3, g: (a: number, b: number) => number, l: number, w: number, m: number, ux: number, uy: number,
 *   vx: number, vy: number, boxes: { q: number[], c: RGB | null }[], holes: { k: number, u0: number, u1: number, z0: number, z1: number, k0: number }[], floor: (a: number, b: number) => RGB }} In */

/** What sun comes into the course's barn now, if any: as the sky was when the camera (at race meter s) was last far from it, so it never comes or goes
 * before one's eyes. @param {{ structs?: import('./solids.js').Structure[], sunIn?: import('./solids.js').SunIn | null }} v @param {import('../sim/types.js').Feature[]} list @param {number} s
 * @param {() => number} clear how clear the sky is, 0 to 1 */
export function sunInto(v, list, s, clear) {
  if (!list.some((f) => f.type === 'barn')) { v.sunIn = null; return; }
  if (v.sunIn !== undefined && underRoof(list, s, 60) > 0) return;
  v.sunIn = (clear() >= 0.5 && v.structs?.find((q) => q.sun)?.sun) || null;
}

/** whether race meter s is in a barn: nobody stands there to watch @param {import('../sim/types.js').Feature[]} list @param {number} s */
export const inBarn = (list, s) => list.some((f) => f.type === 'barn' && s >= f.at - 1 && s <= f.at + (f.len ?? 0) + 1);

/** How light it is on a runner under a barn's roof, from the shade to full in the sun that comes in @param {import('../sim/types.js').Feature[]} list
 * @param {number} s @param {number} off off the middle of the way, right of it more @param {number} roof underRoof there @param {import('./solids.js').SunIn | null | undefined} sun what comes in, if any does now */
export function barnLight(list, s, off, roof, sun) {
  let k = 0;
  if (sun) for (const f of list) if (f.type === 'barn') {
    const x = (s - f.at) * 4 - 0.5, i = Math.floor(x), j = Math.floor((off + AISLE) * 4), { L, N, W } = sun;
    if (i >= 0 && i + 1 < N && j >= 0 && j < W) k = L[i * W + j] + (L[(i + 1) * W + j] - L[i * W + j]) * (x - i);
  }
  return 1 - 0.24 * (1 - k) * roof;
}

/** @typedef {(x: number, y: number, i: number) => boolean} Dry whether drop i of the rain, or flake of the snow, at x, y of the picture is under a roof */
/** How far off drop i falls, m: near ones and far, always the same for each */ const awayOf = (/** @type {number} */ i) => 2 + 34 * ((i * 0.618034) % 1);
/** a runner's box in the picture @typedef {{ x: number, y: number, k: number }} Stood */

/** The view from behind by the barn: which of the rain it keeps off. Inside, only what falls past the far door is seen, and that by way of the door; from
 * in front of it, none beyond its doorway. Null past it, and beside it. @param {{ cam: { x: number, y: number, z: number }, cx: number, cyS: number, F: number, cy_: number, sy_: number,
 * cp_: number, sp_: number }} v the camera @param {number} land the ground at its doors
 * @param {Stood[]} [on] the runners in the barn: none on them either, seen against the door @returns {Dry | null} */
export function dryBehind(v, land, on = []) {
  const w = Math.hypot(B[0] - A[0], B[1] - A[1]), l = Math.hypot(C[0] - A[0], C[1] - A[1]), ux = (C[0] - A[0]) / l, uy = (C[1] - A[1]) / l, { cam, cy_, sy_, cp_, sp_ } = v;
  const dx = cam.x - A[0], dy = cam.y - A[1], a = dx * ux + dy * uy, b = dx * uy - dy * ux - w / 2, top = land + 3.5 - cam.z, foot = land - cam.z;
  if (a >= l || (a >= 0 && Math.abs(b) > w / 2)) return null;
  return (x, y, i) => {
    // (its way from the eye, for each meter off it is: along the barn, across it, up)
    const X = (x - v.cx) / v.F, Y = (v.cyS - y) / v.F, f = cp_ + Y * sp_, gx = f * cy_ + X * sy_, gy = f * sy_ - X * cy_, up = Y * cp_ - sp_, da = gx * ux + gy * uy, db = gx * uy - gy * ux;
    const by = (/** @type {number} */ t) => Math.abs(b + t * db) < DOOR && t * up < top && t * up > foot, away = awayOf(i);
    const out = da > 0 ? (l - a) / da : Infinity, past = away > out && by(out);
    if (a < 0) { const t = da > 0 ? -a / da : Infinity; return away > t && by(t) && !past; }
    return !past || on.some((r) => Math.abs(x - r.x) < 0.5 * r.k && y > r.y && y < r.y + 2.1 * r.k);
  };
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

/** How far in a hall the lens is at race meter s, for what the air pales: 0 outside, 1 from 4 m in; and back to 0 by `end` meters before its far door (what lies outside that door
 * is paled before it comes into view) @param {import('../sim/types.js').Feature[]} list @param {number} s @param {number} [end] */
export function hallIn(list, s, end = 0) {
  for (let i = 0; i < list.length; i++) {
    const f = list[i], d = s - f.at, l = (f.len ?? 0) - end;
    if (f.hall && d > -4 && d < l + 4) return Math.min(1, (d + 4) / 8, (l + 4 - d) / 8);
  }
  return 0;
}

/** How much of a hall is ahead of or around the lens at race meter s, where mist would lie on its walls: 0 past 45 m before it, 1 from 20 m before it to its far door
 * @param {import('../sim/types.js').Feature[]} list @param {number} s */
export function hallNear(list, s) {
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    if (f.hall && s > f.at - 45 && s < f.at + (f.len ?? 0) + 12) return Math.min(1, (s - f.at + 45) / 25, (f.at + (f.len ?? 0) + 12 - s) / 12);
  }
  return 0;
}

/** How much nearer the camera comes to a runner at race meter s: up to 1 as they turn out of a hall by a door in its side, or its corner would hide them
 * @param {import('../sim/types.js').Feature[]} list @param {number} s */
export function closeIn(list, s) {
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    if (!f.hall) continue;
    const d = s - f.at - (f.len ?? 0), k = Math.min(1, Math.max(0, Math.min(d + 17, 13 - d) / 8));
    if (k) return k * k * (3 - 2 * k);
  }
  return 0;
}
