// @ts-check
// What stands by a course besides its fences (js/data/mapped THINGS, from OpenStreetMap: tools/lidar/mapped.py), each of closed solids on the
// ground as drawn: race day's parked cars, goals, hoops, a ball field's bags, playgrounds, bleachers, power lines, lampposts, signs.

/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {import('./solids.js').Solids} Solids */
/** a parked car's colors (most are white, black, gray or silver) */
const CARS = ['#e6e7e6', '#26292d', '#7c8186', '#b9bdc0', '#e6e7e6', '#383c42', '#8f2f2b', '#2f4a73', '#5d6166', '#c9c6bd', '#394f3f', '#26292d'];
const WOOD = '#6f5b47', GALV = '#9ba19f', WHITE = '#eceae2', RUBBER = '#1d1e20', GLASS = '#30383f';

/** the ground each covers, from its middle: to its left and right, and behind and in front of it (m) @type {Record<string, [number, number, number, number]>} */
const FOOT = { C: [-0.95, 0.95, -2.3, 2.3], K: [-3.75, 3.75, -0.1, 2], O: [-2.95, 2.95, -0.1, 1.75], H: [-0.95, 0.95, -1, 0.6], Y: [-7.2, 3.4, -1.4, 1.4], E: [-5.4, 5.4, -2.9, 2.9], W: [-1.75, 2.5, -0.85, 0.85], e: [-1.2, 1.2, -0.2, 0.2], i: [-0.8, 0.8, -0.2, 0.3], m: [-1.6, 1.6, -0.2, 0.7] };
/** whether all of one is clear of the course @param {string} kind @param {number} a @param {number} x @param {number} y @param {(x: number, y: number, m: number) => boolean} clear */
export function yardClear(kind, a, x, y, clear) {
  const F = FOOT[kind]; if (!F) return clear(x, y, 0.8);
  const c = Math.cos(a), s = Math.sin(a), nr = Math.ceil((F[1] - F[0]) / 1.2), nd = Math.ceil((F[3] - F[2]) / 1.2);
  for (let i = 0; i <= nr; i++) for (let j = 0; j <= nd; j++) { const r = F[0] + ((F[1] - F[0]) * i) / nr, d = F[2] + ((F[3] - F[2]) * j) / nd; if (!clear(x - s * r + c * d, y + c * r + s * d, 0.5)) return false; }
  return true;
}

/** One of them by itself. @param {Solids} S @param {string} kind @param {number} a which way it faces @param {P3} o @param {number} n its number
 * @param {(x: number, y: number) => number} land @returns {boolean} whether it is one */
export function yardThing(S, kind, a, o, n, land) {
  const f = [Math.cos(a), Math.sin(a)], [x, y, z] = o;
  if (!'CKOHYEelmuiqSpQoDJWA'.includes(kind)) return false;
  const s = S.begin('fence', `yard ${kind} ${n}`);
  const at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => /** @type {P3} */ ([x - f[1] * r + f[0] * d, y + f[0] * r + f[1] * d, z + h]);
  /** on the ground there, not at its middle's height */
  const on = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => { const p = at(r, d, 0); p[2] = land(p[0], p[1]) + h; return p; };
  const pole = (/** @type {number} */ h, /** @type {number} */ w, /** @type {string} */ c, r = 0, d = 0) => S.beam(on(r, d, -0.3), at(r, d, h), w, w, c, true, 40); // (never under a pixel wide: from afar it would come and go)
  switch (kind) {
    case 'C': car(S, on, CARS[(n * 7 + Math.round(Math.abs(x) * 3)) % CARS.length], (n * 5 + Math.round(Math.abs(y))) % 5 < 2, s); break;
    case 'K': { // a soccer goal, its mouth toward the middle of the field: posts, bar, and the net's frame behind
      const c = WHITE;
      for (const r of [-3.66, 3.66]) { S.beam(on(r, 0, -0.2), at(r, 0, 2.44), 0.12, 0.12, c); S.beam(at(r, 0, 2.4), at(r, 0.9, 2.4), 0.07, 0.07, c, true, 2); S.beam(at(r, 0.9, 2.4), on(r, 1.9, 0.05), 0.06, 0.06, c, true, 2); }
      S.beam(at(-3.72, 0, 2.44), at(3.72, 0, 2.44), 0.12, 0.12, c); S.beam(on(-3.66, 1.9, 0.05), on(3.66, 1.9, 0.05), 0.06, 0.06, c, true, 2);
      for (let r = -3.3; r < 3.4; r += 0.6) { S.beam(at(r, 0.9, 2.4), on(r, 1.9, 0.05), 0.014, 0.014, '#dfe2e0', true, 0.6); S.beam(at(r, 0, 2.42), at(r, 0.9, 2.4), 0.014, 0.014, '#dfe2e0', true, 0.6); }
      for (const t of [0.25, 0.5, 0.75]) S.beam(at(-3.66, 0.9 + t, 2.4 * (1 - t)), at(3.66, 0.9 + t, 2.4 * (1 - t)), 0.014, 0.014, '#dfe2e0', true, 0.6);
      break;
    }
    case 'O': // a football goal: one bent post, the bar, two uprights
      S.beam(on(0, 1.6, -0.3), at(0, 1.6, 2.2), 0.22, 0.22, '#e3c64a'); S.beam(at(0, 1.6, 2.1), at(0, 0, 3.05), 0.18, 0.18, '#e3c64a');
      S.beam(at(-2.9, 0, 3.05), at(2.9, 0, 3.05), 0.14, 0.14, '#e3c64a'); for (const r of [-2.82, 2.82]) S.beam(at(r, 0, 3.05), at(r, 0, 9.1), 0.11, 0.11, '#e3c64a'); break;
    case 'H': pole(3.3, 0.14, '#55595c', 0, -0.9); S.beam(at(0, -0.9, 3.2), at(0, 0, 3.4), 0.12, 0.12, '#55595c'); S.beam(at(-0.9, 0.05, 3.45), at(0.9, 0.05, 3.45), 0.05, 1.05, WHITE);
      S.beam(at(-0.24, 0.32, 3.05), at(0.24, 0.32, 3.05), 0.48, 0.05, '#d2622e'); break;
    case 'Y': play(S, on, at); break;
    case 'A': S.beam(on(-0.2, 0, 0.02), on(0.2, 0, 0.02), 0.4, 0.1, WHITE); break;
    case 'E': tower(S, on, at); break;
    case 'e': pole(10, 0.28, WOOD); S.beam(at(-1.2, 0, 9.3), at(1.2, 0, 9.3), 0.12, 0.14, WOOD); for (const r of [-1.1, -0.5, 0.5, 1.1]) S.beam(at(r, 0, 9.3), at(r, 0, 9.62), 0.1, 0.1, '#8b9aa0', true, 0.6);
      if (n % 4 === 1) S.beam(at(0.32, 0.1, 7.6), at(0.32, 0.1, 8.5), 0.42, 0.42, '#8d9395'); break;
    case 'l': pole(5.6, 0.13, '#4b5154'); S.beam(at(0, 0, 5.55), at(0, 1.1, 5.7), 0.08, 0.08, '#4b5154'); S.beam(at(0, 0.75, 5.66), at(0, 1.35, 5.7), 0.26, 0.12, '#6a7073'); break;
    case 'm': pole(17, 0.3, GALV); for (const h of [15.6, 16.8]) { S.beam(at(-1.6, 0, h), at(1.6, 0, h), 0.12, 0.12, GALV); S.beam(at(-1.62, 0.24, h - 0.05), at(1.62, 0.24, h - 0.05), 0.32, 0.5, '#d9dbd6'); for (const r of [-0.81, 0, 0.81]) S.beam(at(r - 0.05, 0.27, h - 0.05), at(r + 0.05, 0.27, h - 0.05), 0.34, 0.54, '#6a7073', true, 0.8); } break;
    case 'u': S.beam(on(0, 0, -0.1), at(0, 0, 0.95), 0.56, 0.56, n % 3 ? '#3e4a41' : '#4c4f52'); S.beam(at(-0.31, 0, 0.97), at(0.31, 0, 0.97), 0.62, 0.08, '#2c302d'); break;
    case 'i': for (const r of [-0.6, 0.6]) pole(1.9, 0.1, WOOD, r); S.beam(at(-0.62, 0.04, 1.35), at(0.62, 0.04, 1.35), 0.07, 0.8, '#4a5a48'); S.beam(at(-0.52, 0.09, 1.35), at(0.52, 0.09, 1.35), 0.03, 0.64, '#d9d5c4');
      S.beam(at(-0.8, 0.05, 1.95), at(0.8, 0.05, 1.95), 0.45, 0.08, WOOD); break;
    case 'q': S.beam(on(0, 0, -0.1), at(0, 0, 0.88), 0.3, 0.3, '#8c8f8e'); S.beam(at(-0.22, 0.08, 0.92), at(0.22, 0.08, 0.92), 0.42, 0.1, '#b9bdbc'); break;
    case 'S': pole(2.2, 0.07, GALV); { const c = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k + 0.5) * Math.PI / 4), R = (/** @type {number} */ d) => c.map((t) => at(Math.cos(t) * 0.38, d, 2.35 + Math.sin(t) * 0.38)); S.loft([R(0.05), R(0.08)], '#b3322b', { cap: '#b3322b' }); } break;
    case 'J': pole(2.3, 0.12, WOOD); S.beam(at(-0.1, 0.08, 2), at(0.75, 0.08, 2), 0.04, 0.16, '#7c674d'); S.beam(at(-0.75, 0.08, 1.75), at(0.1, 0.08, 1.75), 0.04, 0.16, '#7c674d'); break;
    case 'p': pole(2.2, 0.05, WHITE); S.beam(at(0, 0.02, 1.98), at(0.5, 0.02, 1.98), 0.03, 0.36, n % 2 ? '#c63a30' : '#e2c63e'); break;
    case 'Q': S.beam(on(0, 0, -0.1), at(0, 0, 0.62), 0.26, 0.26, '#b8372c'); S.beam(at(-0.24, 0, 0.44), at(0.24, 0, 0.44), 0.14, 0.14, '#b8372c'); S.beam(at(0, 0, 0.62), at(0, 0, 0.74), 0.16, 0.16, '#d5d2c6'); break;
    case 'o': S.beam(on(0, 0, -0.2), at(0, 0, 0.95), 0.16, 0.16, n % 2 ? WOOD : '#c9b13f'); break;
    case 'D': pole(1.5, 0.07, GALV); S.beam(at(-0.34, 0, 0.68), at(0.34, 0, 0.68), 0.68, 0.16, '#8b8f8e'); S.beam(at(-0.3, 0, 1.36), at(0.3, 0, 1.36), 0.6, 0.12, '#d3b23c');
      for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 4; S.wire(at(Math.cos(t) * 0.28, Math.sin(t) * 0.28, 1.3), at(Math.cos(t) * 0.1, Math.sin(t) * 0.1, 0.76), 0.012, GALV, 0.3); } break;
    default: // 'W', a bus stop: its shelter, open to the road, and the sign
      for (const [r, d] of [[-1.5, -0.6], [1.5, -0.6], [-1.5, 0.6], [1.5, 0.6]]) S.beam(on(r, d, -0.2), at(r, d, 2.3), 0.09, 0.09, '#4a5053'); S.beam(at(-1.7, 0, 2.36), at(1.7, 0, 2.36), 1.6, 0.12, '#5b6265');
      S.beam(at(-1.46, -0.6, 1.15), at(1.46, -0.6, 1.15), 0.04, 1.7, '#8fa3aa'); S.beam(at(-1.2, -0.3, 0.45), at(1.2, -0.3, 0.45), 0.36, 0.06, '#7d674c'); for (const r of [-0.9, 0.9]) S.beam(on(r, -0.3, -0.1), at(r, -0.3, 0.42), 0.08, 0.08, '#4a5053');
      pole(2.7, 0.07, GALV, 2.2, 0.5); S.beam(at(2.2, 0.55, 2.5), at(2.2, 0.55, 2.72), 0.42, 0.05, '#2f5f96');
  }
  return true;
}

/** a parked car, or an SUV: body, cabin with its glass, wheels @param {Solids} S @param {(r: number, d: number, h: number) => P3} on @param {string} c @param {boolean} tall @param {import('./solids.js').Structure} s */
function car(S, on, c, tall, s) {
  // (stands on its four wheels: a plane through where they touch)
  const W = [[-0.8, -1.35], [0.8, -1.35], [0.8, 1.35], [-0.8, 1.35]].map(([r, d]) => on(r, d, 0)[2]), z0 = (W[0] + W[1] + W[2] + W[3]) / 4, zr = (W[1] + W[2] - W[0] - W[3]) / 3.2, zd = (W[2] + W[3] - W[0] - W[1]) / 5.4;
  if (Math.hypot(zr, zd) > 0.17 || Math.abs(W[0] - W[1] + W[2] - W[3]) > 0.24) return; // (nobody parks on that)
  const at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => { const p = on(r, d, 0); p[2] = z0 + r * zr + d * zd + h; return p; };
  const ring = (/** @type {number} */ w, /** @type {number} */ d0, /** @type {number} */ d1, /** @type {number} */ h) => [at(-w, d0, h), at(w, d0, h), at(w, d1, h), at(-w, d1, h)];
  const H = tall ? 0.18 : 0, roof = tall ? 1.72 : 1.42;
  S.loft([ring(0.86, -2.15, 2.15, 0.26), ring(0.9, -2.25, 2.2, 0.52), ring(0.82, -2.1, 1.98, 0.89 + H)], c, { cap: c });
  S.beam(at(0, -1.96, 0.17), at(0, 1.94, 0.17), 1.46, 0.3, RUBBER); // (what is dark under it, wheels and all, from afar)
  S.loft([ring(0.8, tall ? -2 : -1.65, 1.05, 0.8 + H), ring(0.66, tall ? -1.75 : -1, 0.35, roof - 0.05)], GLASS, { cap: c });
  S.loft([ring(0.68, tall ? -1.8 : -1.05, 0.4, roof - 0.12), ring(0.62, tall ? -1.7 : -0.9, 0.28, roof)], c, { cap: c });
  for (const [r, d] of [[-0.8, -1.35], [0.8, -1.35], [0.8, 1.35], [-0.8, 1.35]]) {
    const R = (/** @type {number} */ o) => Array.from({ length: 8 }, (_, k) => at(r + o, d + Math.cos((k + 0.5) * Math.PI / 4) * 0.34, 0.31 + Math.sin((k + 0.5) * Math.PI / 4) * 0.34));
    S.loft([R(-0.11), R(0.11)], RUBBER, { cap: '#6d7276', fine: true });
  }
  const lamp = (/** @type {number} */ r, /** @type {number} */ d, /** @type {string} */ k) => S.beam(at(r - 0.16, d, 0.66 + H / 2), at(r + 0.16, d, 0.66 + H / 2), 0.06, 0.14, k, true, 1);
  for (const r of [-0.62, 0.62]) { lamp(r, 2.16, '#e8e6d8'); lamp(r, -2.25, '#a1302a'); }
  s.foot.push(/** @type {any} */ (ring(0.95, -2.3, 2.3, 0).map((p) => [p[0], p[1]])));
}

/** a playground: a tower with a slide and a roof, a swing beside it @param {Solids} S @param {(r: number, d: number, h: number) => P3} on @param {(r: number, d: number, h: number) => P3} at */
function play(S, on, at) {
  for (const r of [-0.8, 0.8]) for (const d of [-0.8, 0.8]) S.beam(on(r, d, -0.2), at(r, d, 2.9), 0.13, 0.13, '#3f6b4a');
  S.beam(at(-0.85, 0, 1.4), at(0.85, 0, 1.4), 1.7, 0.1, '#8b7355');
  const e = [[-1.05, -1.05], [1.05, -1.05], [1.05, 1.05], [-1.05, 1.05]];
  S.loft([e.map(([r, d]) => at(r, d, 2.8)), e.map(([r, d]) => at(r * 0.08, d * 0.08, 3.6))], '#b8472f', { cap: '#b8472f' });
  for (const d of [-0.8, 0.8]) S.beam(at(-0.8, d, 1.95), at(0.8, d, 1.95), 0.05, 0.7, '#3d6fa3');
  S.beam(at(0.8, 0, 1.42), on(3.1, 0, 0.28), 0.6, 0.07, '#d9b13a'); for (const d of [-0.32, 0.32]) S.beam(at(0.8, d, 1.52), on(3.1, d, 0.38), 0.06, 0.2, '#c79f2c');
  S.beam(on(3.05, 0, -0.2), on(3.05, 0, 0.27), 0.5, 0.1, '#c79f2c');
  for (let k = 1; k < 5; k++) S.beam(at(-1.15 + k * 0.05, -0.35, k * 0.3), at(-1.15 + k * 0.05, 0.35, k * 0.3), 0.07, 0.07, '#7c8386'); for (const d of [-0.38, 0.38]) S.beam(on(-1.2, d, -0.15), at(-0.86, d, 1.95), 0.07, 0.07, '#7c8386');
  for (const r of [-3.4, -7]) for (const d of [-1.1, 1.1]) S.beam(on(r, d, -0.2), at(r, 0, 2.35), 0.1, 0.1, '#3d6fa3'); S.beam(at(-7.05, 0, 2.35), at(-3.35, 0, 2.35), 0.12, 0.12, '#3d6fa3');
  for (const r of [-4.4, -6]) { for (const k of [-0.24, 0.24]) S.beam(at(r + k, 0, 2.32), at(r + k, 0, 0.5), 0.03, 0.03, '#5f6568', true, 0.5); S.beam(at(r - 0.27, 0, 0.5), at(r + 0.27, 0, 0.5), 0.2, 0.05, RUBBER); }
}

/** a pylon: four legs leaning in, their braces, three arms @param {Solids} S @param {(r: number, d: number, h: number) => P3} on @param {(r: number, d: number, h: number) => P3} at */
function tower(S, on, at) {
  const w = (/** @type {number} */ h) => (h < 20 ? 2.7 - (h / 20) * 1.9 : 0.8 - (h - 20) * 0.045), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], Z = [0, 6, 11, 15.5, 20, 24, 28, 31];
  for (const [i, j] of C) { S.beam(on(i * w(0), j * w(0), -0.3), at(i * w(20), j * w(20), 20), 0.24, 0.24, GALV, true, 40); S.beam(at(i * w(20), j * w(20), 20), at(i * w(31), j * w(31), 31), 0.18, 0.18, GALV, true, 40); }
  for (let k = 0; k + 1 < Z.length; k++) for (let c = 0; c < 4; c++) {
    const [i, j] = C[c], [m, n] = C[(c + 1) % 4], a = w(Z[k]), b = w(Z[k + 1]), lo = (/** @type {number} */ r, /** @type {number} */ d) => (k ? at(r, d, Z[k]) : on(r, d, 0.2));
    S.beam(lo(i * a, j * a), at(m * b, n * b, Z[k + 1]), 0.1, 0.1, GALV, true, 2.4); S.beam(lo(m * a, n * a), at(i * b, j * b, Z[k + 1]), 0.1, 0.1, GALV, true, 2.4); S.beam(at(i * b, j * b, Z[k + 1]), at(m * b, n * b, Z[k + 1]), 0.1, 0.1, GALV, true, 2.4);
  }
  for (const [h, r] of ARMS) for (const s of [-1, 1]) { S.beam(at(s * 0.5, 0, h), at(s * r, 0, h + 0.3), 0.2, 0.2, GALV, true, 40); S.beam(at(s * 0.4, 0, h + 1.5), at(s * r, 0, h + 0.35), 0.12, 0.12, GALV, true, 12); S.beam(at(s * r, 0, h + 0.3), at(s * r, 0, h - 1.1), 0.12, 0.12, '#7f8f95', true, 1.5); }
}
/** a pylon's arms: how high and how far out */
const ARMS = [[20, 4.6], [24, 5.4], [28, 4.2]];

/** What of it has a length: a net, and the wires from one pole to the next, hanging. @param {Solids} S @param {string} kind @param {number} h @param {number[]} c x, y, ...
 * @param {(x: number, y: number) => number} land @param {(x: number, y: number, m: number) => boolean} clear @param {number} n @returns {boolean} whether it is one */
export function yardLine(S, kind, h, c, land, clear, n) {
  if (kind === 'B' || kind === 'G') { // a shed, or a roof on posts, by its outline
    /** @type {number[][]} */ const P = []; for (let k = 0; k + 1 < c.length; k += 2) P.push([c[k], c[k + 1]]);
    if (!P.every(([x, y], i) => { const q = P[(i + 1) % P.length]; return [0, 0.5].every((t) => clear(x + (q[0] - x) * t, y + (q[1] - y) * t, 1.2)); })) return true;
    let area = 0; P.forEach(([x, y], i) => { const q = P[(i + 1) % P.length]; area += x * q[1] - q[0] * y; }); if (area < 0) P.reverse();
    const Z = P.map(([x, y]) => land(x, y)), top = Math.max(...Z) + h, s = S.begin('fence', `yard shed ${n}`), side = ['#8f8a7c', '#a39a86', '#7b6a55', '#9aa09b'][n % 4], roof = ['#5f5a55', '#77716a', '#6b4a3c'][n % 3];
    s.foot.push(/** @type {any} */ (P));
    const O = P.map(([x, y], i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], l = Math.hypot(x - a[0], y - a[1]) || 1, m = Math.hypot(b[0] - x, b[1] - y) || 1, e = [(y - a[1]) / l + (b[1] - y) / m, -(x - a[0]) / l - (b[0] - x) / m]; return [x + e[0] * 0.25, y + e[1] * 0.25]; });
    if (kind === 'B') S.prism(P, Z.map((z) => z - 1.5), top, side);
    else for (const [i, [x, y]] of P.entries()) { const [ox, oy] = O[i], X = x + (x - ox), Y = y + (y - oy); S.beam([X, Y, land(X, Y) - 0.2], [X, Y, top + 0.02], 0.16, 0.16, '#6d6a63'); }
    S.prism(O, top, top + 0.22, roof, roof, 0);
    return true;
  }
  if (kind === 'v') {
    const [ax, ay, bx, by] = c; if (![0, 0.25, 0.5, 0.75, 1].every((t) => clear(ax + (bx - ax) * t, ay + (by - ay) * t, 0.8))) return true;
    S.begin('fence', `yard net ${n}`);
    const a = /** @type {P3} */ ([ax, ay, land(ax, ay)]), b = /** @type {P3} */ ([bx, by, land(bx, by)]), up = (/** @type {number} */ t, /** @type {number} */ z) => /** @type {P3} */ ([ax + (bx - ax) * t, ay + (by - ay) * t, a[2] + (b[2] - a[2]) * t + z]);
    for (const t of [0, 1]) S.beam(up(t, -0.2), up(t, h + 0.05), 0.09, 0.09, '#3c4a40');
    S.beam(up(0, h - 0.04), up(1, h - 0.04), 0.04, 0.09, WHITE); const lo = h > 1.5 ? h - 1 : 0.06, m = Math.max(4, Math.round(Math.hypot(bx - ax, by - ay) / 0.45));
    for (let i = 1; i < m; i++) S.wire(up(i / m, lo), up(i / m, h - 0.06), 0.012, '#3a3f3d', 0.45); for (const k of [0.1, 0.4, 0.7]) S.wire(up(0, lo + (h - lo) * k), up(1, lo + (h - lo) * k), 0.012, '#3a3f3d', 0.45);
    return true;
  }
  if (kind !== 'x' && kind !== 'X') return false;
  /** @type {number[][]} */ const P = []; for (let k = 0; k + 1 < c.length; k += 2) P.push([c[k], c[k + 1]]);
  S.begin('fence', `yard wires ${n}`).hung = true;
  const out = kind === 'X' ? ARMS.flatMap(([z, r]) => [[z - 1.1, -r], [z - 1.1, r]]) : [[9.6, -1.1], [9.6, -0.5], [9.6, 0.5], [9.6, 1.1]];
  /** which way the arms lie at each: square to the line there */
  const N = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, land(P[i][0], P[i][1])]; });
  for (let i = 0; i + 1 < P.length; i++) {
    const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), m = Math.max(2, Math.min(8, Math.round(L / 16))), sag = Math.min(kind === 'X' ? 7 : 1.6, (L * L) / (kind === 'X' ? 9000 : 3200) * 1.0 + L * 0.004);
    for (const [z, r] of out) {
      const at = (/** @type {number} */ t) => /** @type {P3} */ ([P[i][0] + N[i][0] * r + (P[i + 1][0] + N[i + 1][0] * r - P[i][0] - N[i][0] * r) * t, P[i][1] + N[i][1] * r + (P[i + 1][1] + N[i + 1][1] * r - P[i][1] - N[i][1] * r) * t,
        N[i][2] + (N[i + 1][2] - N[i][2]) * t + z - 4 * sag * t * (1 - t)]);
      for (let k = 0; k < m; k++) S.beam(at(k / m), at((k + 1) / m), kind === 'X' ? 0.035 : 0.022, kind === 'X' ? 0.035 : 0.022, '#5c6468', true, kind === 'X' ? 2.4 : 1.2);
    }
  }
  return true;
}

/** bleachers: rows of benches going up, away from the field @param {Solids} S @param {number} a which way they run @param {P3} o @param {number} l half their length @param {number} w half how deep
 * @param {(x: number, y: number) => number} land @param {number} n @param {boolean} flip whether the field is the other way */
export function bleachers(S, a, [x, y], l, w, land, n, flip) {
  const f = [Math.cos(a), Math.sin(a)], g = flip ? -1 : 1, s = S.begin('fence', `yard bleachers ${n}`), rows = Math.max(3, Math.min(9, Math.round((w * 2) / 0.72)));
  const xy = (/** @type {number} */ r, /** @type {number} */ d) => [x + f[0] * r - f[1] * d * g, y + f[1] * r + f[0] * d * g], base = Math.max(...[-l, 0, l].flatMap((r) => [-w, w].map((d) => { const [p, q] = xy(r, d); return land(p, q); })));
  const at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => { const [p, q] = xy(r, d); return /** @type {P3} */ ([p, q, base + h]); };
  for (let i = 0; i < rows; i++) { const d = -w + 0.36 + i * 0.72, h = 0.45 + i * 0.32; S.beam(at(-l, d, h), at(l, d, h), 0.28, 0.06, '#b9bdbc'); if (i) S.beam(at(-l, d - 0.36, h - 0.36), at(l, d - 0.36, h - 0.36), 0.3, 0.05, '#a3a8a7'); }
  const m = Math.max(1, Math.round(l / 1.2)), top = 0.38 + (rows - 1) * 0.32, d0 = -w + 0.36, d1 = d0 + (rows - 1) * 0.72;
  for (let i = 0; i <= m; i++) {
    const r = -l + 0.1 + (i / m) * (2 * l - 0.2), foot = (/** @type {number} */ d) => { const p = at(r, d, 0); p[2] = land(p[0], p[1]) - 0.2; return p; };
    S.beam(at(r, d0, 0.38), at(r, d1, top), 0.08, 0.1, '#7f8686'); S.beam(foot(d1), at(r, d1, top + 1), 0.08, 0.08, '#7f8686'); S.beam(foot(d0), at(r, d0, 0.42), 0.08, 0.08, '#7f8686'); if (rows > 4) S.beam(foot((d0 + d1) / 2), at(r, (d0 + d1) / 2, (0.38 + top) / 2), 0.08, 0.08, '#7f8686');
  }
  S.beam(at(-l + 0.1, d1, top + 1), at(l - 0.1, d1, top + 1), 0.06, 0.06, '#7f8686'); s.foot.push(/** @type {any} */ ([[-l, -w], [l, -w], [l, w], [-l, w]].map(([r, d]) => xy(r, d))));
}
