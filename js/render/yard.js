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
 * @param {(x: number, y: number) => number} land @param {number} [tall] a pole's height (m), as the laser scan has it; a car's kind, if it's one of the odd ones (ODD)
 * @returns {boolean} whether it is one */
// eslint-disable-next-line max-params -- a thing, where it is and how tall
export function yardThing(S, kind, a, o, n, land, tall = 0) {
  const f = [Math.cos(a), Math.sin(a)], [x, y, z] = o;
  if (!'CKOHYEelmuiqSpQoDJWA'.includes(kind)) return false;
  const s = S.begin('fence', `yard ${kind} ${n}`);
  const at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => /** @type {P3} */ ([x - f[1] * r + f[0] * d, y + f[0] * r + f[1] * d, z + h]);
  /** on the ground there, not at its middle's height */
  const on = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => { const p = at(r, d, 0); p[2] = land(p[0], p[1]) + h; return p; };
  const pole = (/** @type {number} */ h, /** @type {number} */ w, /** @type {string} */ c, r = 0, d = 0) => S.beam(on(r, d, -0.3), at(r, d, h), w, w, c, true, 40); // (never under a pixel wide: from afar it would come and go)
  switch (kind) {
    case 'C': if (tall) odd(S, tall, on, s); else car(S, on, CARS[(n * 7 + Math.round(Math.abs(x) * 3)) % CARS.length], (n * 5 + Math.round(Math.abs(y))) % 5 < 2, s); break;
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
    case 'E': tower(S, on, at, tall || 31); break;
    case 'e': { const H = tall || 10, w = 0.2 + H * 0.008; pole(H, w, WOOD); S.beam(at(-1.2, 0, H - 0.7), at(1.2, 0, H - 0.7), 0.12, 0.14, WOOD); for (const r of [-1.1, -0.5, 0.5, 1.1]) S.beam(at(r, 0, H - 0.7), at(r, 0, H - 0.38), 0.1, 0.1, '#8b9aa0', true, 0.6);
      if (n % 4 === 1) S.beam(at(0.32, 0.1, H - 2.4), at(0.32, 0.1, H - 1.5), 0.42, 0.42, '#8d9395'); break; }
    case 'l': { const H = tall || 5.6, w = 0.1 + H * 0.007; // (a tall one stands by a road, its arm over it; a short one's lamp is on its top)
      pole(H, w, '#4b5154');
      if (H < 4.6) S.beam(at(0, 0, H - 0.1), at(0, 0, H + 0.4), 0.34, 0.34, '#d8d6c8'); else { S.beam(at(0, 0, H - 0.05), at(0, H * 0.2, H + 0.1), 0.08, 0.08, '#4b5154'); S.beam(at(0, H * 0.2 - 0.35, H + 0.06), at(0, H * 0.2 + 0.25, H + 0.1), 0.26, 0.12, '#6a7073'); }
      break; }
    case 'm': { const H = tall || 17; pole(H, 0.2 + H * 0.006, GALV); for (const h of [H - 1.4, H - 0.2]) { S.beam(at(-1.6, 0, h), at(1.6, 0, h), 0.12, 0.12, GALV); S.beam(at(-1.62, 0.24, h - 0.05), at(1.62, 0.24, h - 0.05), 0.32, 0.5, '#d9dbd6'); for (const r of [-0.81, 0, 0.81]) S.beam(at(r - 0.05, 0.27, h - 0.05), at(r + 0.05, 0.27, h - 0.05), 0.34, 0.54, '#6a7073', true, 0.8); }
      break; }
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
  if (Math.hypot(zr, zd) > 0.36 || Math.abs(W[0] - W[1] + W[2] - W[3]) > 0.6) return; // (nobody parks on that)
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

const PAINT = ['#b8472f', '#3d6fa3', '#3f7d4a', '#d0a02c', '#6a4b8a', '#2f8a86'];
/** A piece of a playground as the laser scan has it: which way its long side goes, and c: where, half its length and width, how tall, how much of that is full, and
 * its color from the air where it has one. A long thin frame is swings, what is low a rider or a bench, the rest a climbing frame of decks, posts, roofs and a slide.
 * @param {Solids} S @param {number} deg @param {number[]} c @param {(x: number, y: number) => number} land @param {(x: number, y: number, m: number) => boolean} clear @param {number} n */
// eslint-disable-next-line max-params -- a piece and the ground it stands on
export function playPiece(S, deg, c, land, clear, n) {
  const [x, y, l, w, h, full = 1] = c, a = (deg * Math.PI) / 180, f = [Math.cos(a), Math.sin(a)], xy = (/** @type {number} */ r, /** @type {number} */ d) => [x + f[0] * r - f[1] * d, y + f[1] * r + f[0] * d];
  for (let i = 0; i <= 4; i++) for (const d of [-w, 0, w]) { const [p, q] = xy(-l + (l * i) / 2, d); if (!clear(p, q, 1)) return; }
  const s = S.begin('fence', `yard play ${n}`), z = land(x, y), at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ u) => /** @type {P3} */ ([...xy(r, d), z + u]), on = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ u) => { const [p, q] = xy(r, d); return /** @type {P3} */ ([p, q, land(p, q) + u]); };
  const own = c.length > 8 ? '#' + c.slice(6, 9).map((v) => v.toString(16).padStart(2, '0')).join('') : null, k = Math.floor(Math.abs(x * 3 + y * 7)), post = own ?? PAINT[k % 6], roof = own ?? PAINT[(k + 2) % 6], trim = PAINT[(k + 3) % 6];
  s.foot.push(/** @type {any} */ ([[-l, -w], [l, -w], [l, w], [-l, w]].map(([r, d]) => xy(r, d))));
  if (h < 1.35) { // a rider on its spring, or a low bench or beam
    if (l < 1) { S.beam(on(0, 0, -0.1), at(0, 0, 0.45), 0.16, 0.16, '#5f6568'); S.beam(at(-0.42, 0, 0.55), at(0.42, 0, 0.55), 0.26, 0.24, post); S.beam(at(0.3, 0, 0.6), at(0.42, 0, h), 0.2, 0.2, post); }
    else { for (const r of [-l * 0.8, l * 0.8]) S.beam(on(r, 0, -0.2), at(r, 0, h * 0.8), 0.12, 0.12, '#5f6568'); S.beam(at(-l, 0, h * 0.8), at(l, 0, h * 0.8), 0.36, 0.1, post); }
    return;
  }
  if (h < 3.7 && l > 1.7 && w < l * 0.55 && full < 0.86) { // swings: a frame at each end (and between, on a long one), the bar, a seat every meter and a half
    const bays = Math.max(1, Math.round(l / 2.2)), u = Math.max(0.7, Math.min(1.2, w));
    for (let i = 0; i <= bays; i++) { const r = -l + (2 * l * i) / bays; for (const d of [-u, u]) S.beam(on(r, d, -0.2), at(r, 0, h), 0.1, 0.1, post); }
    S.beam(at(-l, 0, h), at(l, 0, h), 0.12, 0.12, post);
    for (let i = 0; i < bays; i++) for (const t of [0.3, 0.7]) { const r = -l + (2 * l * (i + t)) / bays; for (const e of [-0.23, 0.23]) S.beam(at(r + e, 0, h), at(r + e, 0, 0.5), 0.03, 0.03, '#5f6568', true, 0.5); S.beam(at(r - 0.27, 0, 0.5), at(r + 0.27, 0, 0.5), 0.2, 0.05, RUBBER); }
    return;
  }
  // decks on posts, as many as fit; a roof on the tallest, a slide off one end, a ladder up the other
  const na = Math.max(1, Math.min(5, Math.round((2 * l) / 2))), nb = Math.max(1, Math.min(3, Math.round((2 * w) / 2.2))), pa = (2 * l) / na, pb = (2 * w) / nb, top = Math.max(1.9, h - 0.75);
  /** whether there's a deck there: about as many as the scan's points fill @param {number} i @param {number} j */
  const is = (i, j) => na * nb < 2 || (i + j) % 2 === 0 || ((k >> (i + j)) & 7) / 8 < full;
  let best = 0;
  for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
    if (!is(i, j)) continue;
    const r = -l + pa * (i + 0.5), d = -w + pb * (j + 0.5), ha = Math.min(pa, 2.2) / 2 - 0.08, hb = Math.min(pb, 2.2) / 2 - 0.08, tallest = (i + j) % 2 === 0, deck = tallest ? Math.min(2.2, h * 0.42) : Math.min(1.4, h * 0.3), up = tallest ? top : deck + 0.95;
    for (const p of [-ha, ha]) for (const q of [-hb, hb]) S.beam(on(r + p, d + q, -0.2), at(r + p, d + q, up), 0.12, 0.12, post);
    S.beam(at(r - ha, d, deck), at(r + ha, d, deck), 2 * hb, 0.1, '#8b7355');
    for (const q of [-hb, hb]) S.beam(at(r - ha, d + q, deck + 0.5), at(r + ha, d + q, deck + 0.5), 0.05, 0.6, trim);
    if (tallest) { const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; S.loft([e.map(([p, q]) => at(r + p * (ha + 0.2), d + q * (hb + 0.2), up - 0.05)), e.map(([p, q]) => at(r + p * ha * 0.1, d + q * hb * 0.1, Math.max(up + 0.4, h)))], roof, { cap: roof }); best ||= deck; }
  }
  const e = l + Math.max(1.2, best * 1.3), d = -w + pb / 2; // (the slide goes out past the rest: the scan has it too low to count)
  if (best && [l, e].every((r) => clear(...(/** @type {[number, number]} */ (xy(r, d))), 1))) { S.beam(at(l - 0.3, d, best), on(e, d, 0.3), 0.55, 0.08, trim); for (const q of [-0.28, 0.28]) S.beam(at(l - 0.3, d + q, best + 0.1), on(e, d + q, 0.4), 0.06, 0.2, trim); S.beam(on(e - 0.05, d, -0.2), on(e - 0.05, d, 0.28), 0.4, 0.1, '#5f6568'); }
}

/** a pylon H tall: four legs leaning in, their braces, three arms (two on a small one) @param {Solids} S @param {(r: number, d: number, h: number) => P3} on @param {(r: number, d: number, h: number) => P3} up @param {number} H */
function tower(S, on, up, H) {
  const k = H / 31, m = 0.35 + 0.65 * k, at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => up(r * m, d * m, h * k), low = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => on(r * m, d * m, h);
  const w = (/** @type {number} */ h) => (h < 20 ? 2.7 - (h / 20) * 1.9 : 0.8 - (h - 20) * 0.045), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], Z = H < 20 ? [0, 9, 16, 20, 26, 31] : [0, 6, 11, 15.5, 20, 24, 28, 31];
  for (const [i, j] of C) { S.beam(low(i * w(0), j * w(0), -0.3), at(i * w(20), j * w(20), 20), 0.24 * m, 0.24 * m, GALV, true, 40); S.beam(at(i * w(20), j * w(20), 20), at(i * w(31), j * w(31), 31), 0.18 * m, 0.18 * m, GALV, true, 40); }
  for (let q = 0; q + 1 < Z.length; q++) for (let c = 0; c < 4; c++) {
    const [i, j] = C[c], [u, n] = C[(c + 1) % 4], a = w(Z[q]), b = w(Z[q + 1]), lo = (/** @type {number} */ r, /** @type {number} */ d) => (q ? at(r, d, Z[q]) : low(r, d, 0.2));
    S.beam(lo(i * a, j * a), at(u * b, n * b, Z[q + 1]), 0.1, 0.1, GALV, true, 2.4); S.beam(lo(u * a, n * a), at(i * b, j * b, Z[q + 1]), 0.1, 0.1, GALV, true, 2.4); S.beam(at(i * b, j * b, Z[q + 1]), at(u * b, n * b, Z[q + 1]), 0.1, 0.1, GALV, true, 2.4);
  }
  for (const [h, r] of ARMS) for (const s of [-1, 1]) { S.beam(at(s * 0.5, 0, h), at(s * r, 0, h + 0.3), 0.2 * m, 0.2 * m, GALV, true, 40); S.beam(at(s * 0.4, 0, h + 1.5), at(s * r, 0, h + 0.35), 0.12, 0.12, GALV, true, 12); S.beam(at(s * r, 0, h + 0.3), at(s * r, 0, h - 1.1), 0.12, 0.12, GALV, true, 12); }
}
/** a pylon's arms: how high and how far out, on one 31 m tall */
const ARMS = [[20, 4.6], [24, 5.4], [28, 4.2]];

/** What of it has a length: a net, and the wires from one pole to the next, hanging. @param {Solids} S @param {string} kind @param {any} h how high; for wires, how tall each pole is @param {number[]} c x, y, ...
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
  const T = P.map((_, i) => (Array.isArray(h) ? h[i] : 0) || (kind === 'X' ? 31 : 10)); // (how tall each pole is)
  /** where each wire hangs at a pole H tall: how high, how far out @param {number} H */
  const hung = (H) => (kind === 'X' ? ARMS.flatMap(([z, r]) => [-1, 1].map((s) => [((z - 1.1) * H) / 31, s * r * (0.35 + (0.65 * H) / 31)])) : [-1.1, -0.5, 0.5, 1.1].map((r) => [H - 0.4, r])), at0 = T.map(hung);
  /** which way the arms lie at each: square to the line there */
  const N = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, land(P[i][0], P[i][1])]; });
  for (let i = 0; i + 1 < P.length; i++) {
    const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), m = Math.max(2, Math.min(8, Math.round(L / 16))), sag = Math.min(kind === 'X' ? 7 : 1.6, (L * L) / (kind === 'X' ? 9000 : 3200) * 1.0 + L * 0.004);
    for (let w = 0; w < at0[i].length; w++) {
      const [z, r] = at0[i][w], [y, q] = at0[i + 1][w];
      const at = (/** @type {number} */ t) => /** @type {P3} */ ([P[i][0] + N[i][0] * r + (P[i + 1][0] + N[i + 1][0] * q - P[i][0] - N[i][0] * r) * t, P[i][1] + N[i][1] * r + (P[i + 1][1] + N[i + 1][1] * q - P[i][1] - N[i][1] * r) * t,
        N[i][2] + (N[i + 1][2] - N[i][2]) * t + z + (y - z) * t - 4 * sag * t * (1 - t)]);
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

/** The cars nobody expects, one in a lot at about two courses in three (tools/lidar/mapped.py rare): 1 an ice cream truck, 2 a hot dog on wheels, 3 a silver
 * wedge with its doors up and its tires' tracks on fire, 4 a flower van with a surfboard, 5 a monster truck, 6 a very small car with a very big key in its back,
 * 7 a spiked shoe on wheels, 8 a hawk's own: wings, tail and beak. @param {Solids} S @param {number} kind @param {(r: number, d: number, h: number) => P3} on @param {import('./solids.js').Structure} s */
function odd(S, kind, on, s) {
  const W = [[-0.8, -1.35], [0.8, -1.35], [0.8, 1.35], [-0.8, 1.35]].map(([r, d]) => on(r, d, 0)[2]), z0 = (W[0] + W[1] + W[2] + W[3]) / 4, zr = (W[1] + W[2] - W[0] - W[3]) / 3.2, zd = (W[2] + W[3] - W[0] - W[1]) / 5.4;
  if (Math.hypot(zr, zd) > 0.36) return;
  const at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => { const p = on(r, d, 0); p[2] = z0 + r * zr + d * zd + h; return p; };
  const ring = (/** @type {number} */ w, /** @type {number} */ d0, /** @type {number} */ d1, /** @type {number} */ h) => [at(-w, d0, h), at(w, d0, h), at(w, d1, h), at(-w, d1, h)];
  const box = (/** @type {number} */ w, /** @type {number} */ d0, /** @type {number} */ d1, /** @type {number} */ h0, /** @type {number} */ h1, /** @type {string} */ c) => S.beam(at(0, d0, (h0 + h1) / 2), at(0, d1, (h0 + h1) / 2), 2 * w, h1 - h0, c);
  const wheels = (/** @type {number} */ R, /** @type {number} */ w, /** @type {number} */ r, /** @type {number} */ d, cap = '#6d7276') => { for (const i of [-r, r]) for (const j of [-d, d]) { const T = (/** @type {number} */ o) => Array.from({ length: 10 }, (_, k) => at(i + o, j + Math.cos((k + 0.5) * Math.PI / 5) * R, R - 0.02 + Math.sin((k + 0.5) * Math.PI / 5) * R)); S.loft([T(-w), T(w)], RUBBER, { cap }); } };
  /** a round thing lying along the car: how far along, how wide, how high its middle is @param {number[][]} P @param {string} c */
  const roll = (P, c, r = 0) => S.loft(P.map(([d, q, h]) => Array.from({ length: 10 }, (_, k) => at(r + Math.cos((k * Math.PI) / 5) * q, d, h + Math.sin((k * Math.PI) / 5) * q))), c, { cap: c });
  switch (kind) {
    case 1: wheels(0.36, 0.12, 0.86, 1.5); box(1, -2.4, 1.2, 0.45, 2.6, '#f1ece0'); box(1.02, -2.42, 1.22, 1.15, 1.45, '#e58aa6'); box(0.95, 1.2, 2.35, 0.45, 1.35, '#f1ece0'); S.loft([ring(0.92, 1.18, 2.1, 1.34), ring(0.88, 1.18, 1.6, 2.2)], GLASS, { cap: '#f1ece0' });
      S.beam(at(0.98, -1.7, 1.95), at(0.98, 0.3, 1.95), 0.12, 0.7, '#3a2c2c'); S.beam(at(1.3, -1.8, 2.42), at(1.3, 0.4, 2.42), 0.7, 0.07, '#e58aa6'); // (its window, under an awning)
      S.loft([[0.06, 2.55], [0.42, 3.4]].map(([q, h]) => Array.from({ length: 8 }, (_, k) => at(Math.cos((k * Math.PI) / 4) * q, -0.6 + Math.sin((k * Math.PI) / 4) * q, h))), '#c98d4b'); S.loft([[0.5, 3.38], [0.52, 3.65], [0.3, 3.95], [0.05, 4.15]].map(([q, h]) => Array.from({ length: 8 }, (_, k) => at(Math.cos((k * Math.PI) / 4) * q, -0.6 + Math.sin((k * Math.PI) / 4) * q, h))), '#f6dbe3'); break;
    case 2: wheels(0.34, 0.12, 0.8, 1.45); box(0.92, -2.2, 2.2, 0.35, 0.75, '#c9362b'); roll([[-2.5, 0.35, 1.02], [-2.2, 0.55, 1.05], [2.2, 0.55, 1.05], [2.5, 0.35, 1.02]], '#d99a4e', -0.42); roll([[-2.5, 0.35, 1.02], [-2.2, 0.55, 1.05], [2.2, 0.55, 1.05], [2.5, 0.35, 1.02]], '#d99a4e', 0.42);
      roll([[-3.1, 0.12, 1.55], [-2.8, 0.36, 1.48], [2.8, 0.36, 1.48], [3.1, 0.12, 1.55]], '#a8402c'); for (let i = 0; i < 9; i++) S.beam(at(i % 2 ? 0.2 : -0.2, -2.3 + i * 0.5, 1.86), at(i % 2 ? -0.2 : 0.2, -1.8 + i * 0.5, 1.86), 0.12, 0.09, '#f0c22e'); break;
    case 3: wheels(0.33, 0.13, 0.82, 1.35, '#c3c7c9'); S.loft([ring(0.88, -2.1, 2.2, 0.28), ring(0.92, -2.15, 2.3, 0.55), ring(0.86, -2.05, 1.9, 0.82)], '#b4b9bb', { cap: '#b4b9bb' }); S.loft([ring(0.8, -1.3, 1, 0.8), ring(0.6, -0.9, 0.1, 1.2)], GLASS, { cap: '#a5abad' });
      for (const e of [-1, 1]) { S.beam(at(e * 0.62, -0.35, 1.2), at(e * 1.25, -0.35, 1.95), 0.9, 0.08, '#b4b9bb'); S.beam(at(e * 0.4, -2.05, 0.95), at(e * 0.4, -1.35, 1.1), 0.4, 0.3, '#5a6063'); for (let i = 0; i < 6; i++) S.beam(on(e * 0.82, -2.6 - i * 0.55, 0), on(e * 0.82, -2.6 - i * 0.55, 0.42 - i * 0.05), 0.2, 0.3, i % 2 ? '#f6b32c' : '#ea5b22'); }
      S.beam(at(-0.7, -2.18, 0.68), at(0.7, -2.18, 0.68), 0.05, 0.1, '#7fd4ff'); break;
    case 4: wheels(0.34, 0.12, 0.8, 1.35, '#e6e3d6'); box(0.88, -2.15, 2.1, 0.35, 1.05, '#e38b2f'); S.loft([ring(0.88, -2.15, 2.1, 1.04), ring(0.8, -2.05, 1.75, 1.85)], '#f3eedc', { cap: '#f3eedc' }); for (const e of [-1, 1]) { S.beam(at(e * 0.85, -1.7, 1.45), at(e * 0.85, 1.4, 1.45), 0.06, 0.42, GLASS); for (const [d, c] of /** @type {[number, string][]} */ ([[-1.5, '#d9467a'], [-0.4, '#4a9b57'], [0.7, '#d9467a']])) { S.beam(at(e * 0.9, d - 0.2, 0.72), at(e * 0.9, d + 0.2, 0.72), 0.05, 0.16, c); S.beam(at(e * 0.9, d, 0.52), at(e * 0.9, d, 0.92), 0.05, 0.16, c); } }
      S.beam(at(0, 1.86, 1.42), at(0, 1.95, 1.42), 1.45, 0.45, GLASS); roll([[-1.6, 0.05, 2.02], [-1, 0.09, 2.02], [1.4, 0.09, 2.02], [2.2, 0.04, 2.12]], '#58b3c4', 0.3); S.beam(at(0.3, -1.5, 2.02), at(0.3, 1.9, 2.05), 0.55, 0.07, '#58b3c4'); break;
    case 5: wheels(0.85, 0.3, 1.05, 1.5, '#9aa0a3'); for (const d of [-1.5, 1.5]) S.beam(at(-1, d, 0.85), at(1, d, 0.85), 0.16, 0.16, '#3a3d40'); box(0.7, -1.9, 1.9, 1.25, 1.5, '#3a3d40'); S.loft([ring(0.95, -2.3, 2.3, 1.5), ring(0.98, -2.35, 2.35, 1.85), ring(0.92, -2.3, 2.2, 2.2)], '#2f8f3e', { cap: '#2f8f3e' }); S.loft([ring(0.86, -0.7, 1, 2.18), ring(0.72, -0.45, 0.5, 2.85)], GLASS, { cap: '#2f8f3e' });
      for (const e of [-1, 1]) for (let i = 0; i < 4; i++) S.beam(at(e * 0.98, 2 - i * 0.55, 1.75), at(e * 0.98, 1.6 - i * 0.55, 1.95), 0.05, 0.14, '#f0b429'); for (const r of [-0.55, 0, 0.55]) S.beam(at(r, -0.4, 2.95), at(r, -0.28, 2.95), 0.24, 0.2, '#f2e6a8'); break;
    case 6: wheels(0.24, 0.08, 0.5, 0.62, '#e6e3d6'); S.loft([ring(0.55, -1, 1, 0.22), ring(0.58, -1.05, 1.05, 0.5), ring(0.52, -0.95, 0.9, 0.75)], '#d23c32', { cap: '#d23c32' }); S.loft([ring(0.5, -0.7, 0.5, 0.74), ring(0.4, -0.5, 0.2, 1.25)], GLASS, { cap: '#f0c22e' }); for (const e of [-0.36, 0.36]) S.beam(at(e, 1.02, 0.55), at(e, 1.1, 0.55), 0.24, 0.24, '#f5f1dc');
      S.beam(at(0, -1, 0.65), at(0, -1.45, 0.65), 0.1, 0.1, '#c9a23a'); for (const e of [-0.32, 0.32]) S.beam(at(e, -1.5, 0.35), at(e, -1.5, 0.95), 0.36, 0.1, '#c9a23a'); break;
    case 7: wheels(0.32, 0.12, 0.72, 1.3); S.loft([ring(0.78, -2.3, 2.35, 0.42), ring(0.84, -2.35, 2.5, 0.72)], '#f2f0e8', { cap: '#f2f0e8' }); S.loft([ring(0.78, -2.25, 2.4, 0.7), ring(0.72, -2.2, 1.7, 1.15), ring(0.6, -2.15, 0.5, 1.55), ring(0.5, -2.1, -0.4, 2)], '#e0442f', { cap: '#1d1e20' }); // (its spikes under it, its laces up the front)
      for (let i = 0; i < 5; i++) S.beam(at(-0.42 + i * 0.03, 1.5 - i * 0.42, 1.24 + i * 0.17), at(0.42 - i * 0.03, 1.5 - i * 0.42, 1.24 + i * 0.17), 0.12, 0.08, '#f2f0e8'); for (const e of [-1, 1]) { S.beam(at(e * 0.75, -1.4, 1.25), at(e * 0.77, 0.9, 0.85), 0.06, 0.18, '#f0c22e'); for (const d of [1.7, 2.1]) S.beam(at(e * 0.4, d, 0.2), at(e * 0.4, d, 0.44), 0.07, 0.07, '#9aa0a3'); } break;
    default: wheels(0.33, 0.12, 0.8, 1.35); S.loft([ring(0.86, -2.15, 2.1, 0.26), ring(0.9, -2.25, 2.15, 0.55), ring(0.82, -2.1, 1.9, 0.95)], '#6b4a33', { cap: '#6b4a33' }); S.loft([ring(0.78, -1.5, 0.95, 0.93), ring(0.6, -1, 0.3, 1.42)], GLASS, { cap: '#6b4a33' });
      for (const e of [-1, 1]) { S.beam(at(e * 0.7, -0.2, 1.3), at(e * 1.9, -0.9, 2.15), 1.1, 0.09, '#8a6243'); S.beam(at(e * 1.75, -0.8, 2.05), at(e * 2.5, -1.5, 2.2), 0.8, 0.07, '#4a3323'); S.beam(at(e * 0.45, 2.02, 0.95), at(e * 0.45, 2.12, 0.95), 0.3, 0.3, '#f0c22e'); }
      S.beam(at(0, -2, 0.95), at(0, -3, 1.3), 1.1, 0.08, '#a4532f'); S.loft([[0.3, 2.05, 0.8], [0.03, 2.6, 0.55]].map(([q, d, h]) => [at(-q, d, h - q * 0.6), at(q, d, h - q * 0.6), at(q, d, h + q * 0.6), at(-q, d, h + q * 0.6)]), '#e8b22c', { cap: '#e8b22c' });
  }
  s.foot.push(/** @type {any} */ (ring(1, -2.4, 2.4, 0).map((p) => [p[0], p[1]])));
}
