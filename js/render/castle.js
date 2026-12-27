// The Castello della Mandria, whose front wing every lap of La Mandria that climbs to it runs through (its way: js/sim/plan.js MANDRIA_HALL), as the 2022
// European championships did: in at the south end, along the Galleria delle Carrozze, out at the main door.
// Its outline and its courts are OpenStreetMap's; its ground is the lidar's (283 m). From photos (the park's, the province's, a guide's of 2019): brick, two
// floors with a balcony at every window over the galleries, piers between them with a stone ball on each, a gable with a sundial over the white
// eight-sided frame of the main door, towers of three floors at the front's ends, tile roofs; the gallery, white and vaulted, its windows' blinds down, nine
// carriages along them, a black arched door with a fan light; the ground floor hall with a garden door in its end, a round window over that, a sun laid in its floor.
// FIDAL and the team manual: synthetic grass on boards laid through it for the race.
// Guessed: that that hall is the south tower's and its garden door the way in, the widths of the rooms, all heights (by the people in the photos), which
// carriage is which, the passage inside the main door. The doorways are 3.9 m wide, some 1 m more than they look in the photos, for a field to run through.
/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {[number, number, number]} RGB */
import { rgbOf } from './solids.js';

/** the front's south corner, and the way along the front and in from it */
const X0 = 486.95, Y0 = -102.48, UX = 0.4595, UY = 0.8882;
/** a along the front from its south corner, b in from it, z @returns {P3} */
const at = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ z) => [X0 + UX * a - UY * b, Y0 + UY * a + UX * b, z];
/** the way in: the middle of the doorways along the wing, the main door's middle, half a doorway, and how high they are, m */
const WAY = 9.9, GATE = 52, HALF = 1.95, HEAD = 3.8;
/** how much wider the doorway to the passage is, on the side the way turns to */ const WIDER = 0.4;
/** a wall's thickness; the front of the towers is at 0, of the wing between them at FRONT */ const T = 0.8, FRONT = 3;
/** the rooms the race goes through: a from and to, b from and to, their cornice and the top of their vault over the floor (their faces E clear of the walls that stand around them) */
const E = 0.05; export const ROOMS = { salone: [T + E, 20.4 - E, 4.9, 14.9, 5, 7.6], gallery: [21.2 + E, 47.6 - E, FRONT + T + E, 12.6, 5.4, 7.2], porch: [48.4 + E, 55.6 - E, FRONT + T + E, 20.1 - E, 5.6, 6.9] };
/** how far it is through them, along the way: to the turn, around it and out */ export const SPAN = GATE - 4.8 + (Math.PI / 2) * 4.8 + WAY - 4.8 - FRONT + 0.3;

const BRICK = '#cf9279', PIER = '#d8a089', BRICK_DK = '#b9705a', STONE = '#e6e1d4', STONE_DK = '#bdb6a6', TILE = ['#b8654a', '#c06d4f', '#ac5b42', '#c4775a'], SHUT = '#7f8570', PANE = '#4b5560', IRON = '#2f2c2a';
const WHITE = '#e9e5db', VAULT = '#f1eee6', LINE = '#cdc6b8', MINT = '#d5ddd3', MINT_LN = '#cfb7a9', CREAM = '#e2cfbd', DARK = '#33241c', DARK_LT = '#4a3529', BLIND = '#f7f4ea', GOLD = '#a5803f', CARPET = '#8a2440', PINK = '#c4918b';
const TURF = ['#4f8b43', '#578f49'], BOARD = '#b18c5c', STEEL = '#8d8f92', WOOD = '#b98d52', LEATHER = '#b0683c', LAMP = '#fff3cf';
/** any number to one from 0 to 1 @param {number} i @param {number} [k] */
const rnd = (i, k = 0) => { const v = Math.sin(i * 91.7 + k * 17.3 + 3.1) * 43758.5453; return v - Math.floor(v); };
/** @param {string} a @param {string} b @param {number} t @returns {RGB} */
const mix = (a, b, t) => { const p = rgbOf(a), q = rgbOf(b); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };

/** the middle of the way from the south door to the main one, a point about every meter: a, b, and the way it goes there @returns {number[][]} */
export function hallWay() {
  const out = [], R = 4.8, c = GATE - R;
  for (let a = -1.5; a < c; a += 1.1) out.push([a, WAY, 1, 0]);
  for (let k = 0; k <= 9; k++) { const t = (k / 9) * Math.PI / 2; out.push([c + R * Math.sin(t), WAY - R + R * Math.cos(t), Math.cos(t), -Math.sin(t)]); }
  for (let b = WAY - R - 1; b > 1.2; b -= 1.1) out.push([GATE, b, 0, -1]);
  return out;
}
/** how far from the middle of the way a point of the hall is, m @param {number} x @param {number} y */
export function hallOff(x, y) {
  const a = (x - X0) * UX + (y - Y0) * UY, b = (y - Y0) * UX - (x - X0) * UY;
  return Math.min(...hallWay().slice(1).map((q, i, L) => { const p = i ? L[i - 1] : q, dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((a - p[0]) * dx + (b - p[1]) * dy) / l)); return Math.hypot(a - p[0] - dx * t, b - p[1] - dy * t); }));
}

/** The ground it stands on, a point every 6 m of it and of 6 m around it @returns {[number, number][]} */
export function castleSite() {
  /** @type {[number, number][]} */ const out = [];
  for (let a = -6; a <= 108; a += 6) for (let b = a > 20 && a < 78 ? -13 : -6; b <= 281; b += 6) out.push([X0 + UX * a - UY * b, Y0 + UY * a + UX * b]);
  return out;
}

/** a pale color as bright as a white room is, in a shade of which the walls outside stand @param {string | RGB} c @returns {RGB} */
const bright = (c) => { const [r, g, b] = typeof c === 'string' ? rgbOf(c) : c; return [r * 1.1, g * 1.1, b * 1.1]; };

/** @param {import('./solids.js').Solids} S @param {(x: number, y: number) => number} land */
export function castle(S, land) {
  const g = (/** @type {number} */ a, /** @type {number} */ b) => { const [x, y] = at(a, b, 0); return land(x, y); };
  const F = Math.max(...hallWay().map(([a, b]) => g(a, b))), low = F - 2.2; // (its floor, by the way through it)
  const plan = (/** @type {number[][]} */ q) => q.map(([a, b]) => /** @type {[number, number]} */ (at(a, b, 0).slice(0, 2)));
  const slab = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ b0, /** @type {number} */ b1) => plan([[a0, b0], [a0, b1], [a1, b1], [a1, b0]]);
  /** a flat piece, its corners in the castle's own measures (z over its floor), turned to face the way n goes */
  const flat = (/** @type {number[][]} */ p, /** @type {number[]} */ n, /** @type {string | RGB} */ c, fine = false, decal = true) => {
    let x = 0, y = 0, z = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const q = p[j], r = p[i]; x += (q[1] - r[1]) * (q[2] + r[2]); y += (q[2] - r[2]) * (q[0] + r[0]); z += (q[0] - r[0]) * (q[1] + r[1]); }
    const w = p.map(([a, b, h]) => at(a, b, F + h));
    S.face(x * n[0] + y * n[1] + z * n[2] < 0 ? w.reverse() : w, c, fine, decal);
  };
  /** on an upright plane: k 'a' or 'b' is what is the same all over it (at d), s the side of it one looks from, p: along it and up */
  const on = (/** @type {'a' | 'b'} */ k, /** @type {number} */ d, /** @type {number} */ s, /** @type {number[][]} */ p, /** @type {string | RGB} */ c, out = 0.03, fine = true) =>
    flat(p.map(([u, z]) => (k === 'a' ? [d + s * out, u, z] : [u, d + s * out, z])), k === 'a' ? [s, 0, 0] : [0, s, 0], c, fine);
  const box = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ z0, /** @type {number} */ z1) => [[u0, z0], [u1, z0], [u1, z1], [u0, z1]];
  const disc = (/** @type {number} */ u, /** @type {number} */ z, /** @type {number} */ r, n = 12, from = 0, to = 2) => Array.from({ length: to - from < 2 ? n + 1 : n }, (_, i) => { const t = (from + ((to - from) * i) / n) * Math.PI; return [u + Math.cos(t) * r, z + Math.sin(t) * r]; });
  /** a solid box */
  const solid = (/** @type {number[]} */ [a0, a1, b0, b1, z0, z1], /** @type {string} */ c, top = c, fine = true) =>
    S.loft([z0, z1].map((z) => [at(a0, b0, F + z), at(a0, b1, F + z), at(a1, b1, F + z), at(a1, b0, F + z)]), c, { cap: top, fine });
  const beam = (/** @type {number[]} */ p, /** @type {number[]} */ q, /** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ c) => S.beam(at(p[0], p[1], F + p[2]), at(q[0], q[1], F + q[2]), w, h, c, true);

  // ------------------------------------------------ its walls: the front wing and its towers hollow, open at the doors; the rest whole
  const W = S.begin('building', 'the castle'), TOWER = 13.8, WING = 10.8;
  const wall = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ b0, /** @type {number} */ b1, /** @type {number} */ top) => { const p = slab(a0, a1, b0, b1); W.foot.push(p); S.prism(p, low, F + top, BRICK); };
  const over = (/** @type {number[]} */ q, /** @type {number} */ top) => solid([...q, HEAD, top], BRICK, BRICK, false);
  wall(0, T, 0, WAY - HALF, TOWER); wall(0, T, WAY + HALF, 19.5, TOWER); over([0, T, WAY - HALF, WAY + HALF], TOWER);
  wall(T, 21.2, 0, T, TOWER); wall(T, 21.2, 19.5 - T, 19.5, TOWER);
  wall(20.4, 21.2, T, WAY - HALF, TOWER); wall(20.4, 21.2, WAY + HALF, 19.5 - T, TOWER); over([20.4, 21.2, WAY - HALF, WAY + HALF], TOWER);
  wall(21.2, GATE - HALF, FRONT, FRONT + T, WING); wall(GATE + HALF, 77.7, FRONT, FRONT + T, WING); over([GATE - HALF, GATE + HALF, FRONT, FRONT + T], WING);
  wall(21.2, 77.7, 20.9 - T, 20.9, WING);
  wall(47.6, 48.4, FRONT + T, WAY - HALF - WIDER, WING - 1); wall(47.6, 48.4, WAY + HALF, 20.1, WING - 1); over([47.6, 48.4, WAY - HALF - WIDER, WAY + HALF], WING - 1);
  wall(55.6, 56.4, FRONT + T, 20.1, WING - 1);
  wall(77.7, 101.7, 0, 20.9, TOWER);

  /** a roof, two slopes and their ends, over four corners in turn, its ridge from the middle of the first side to the middle of the third (in: hipped so far) */
  const roof = (/** @type {number[][]} */ q, /** @type {number} */ eave, /** @type {number} */ up, hip = 0, seed = 1) => {
    const m0 = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], m1 = [(q[2][0] + q[3][0]) / 2, (q[2][1] + q[3][1]) / 2], l = Math.hypot(m1[0] - m0[0], m1[1] - m0[1]), f = hip / l;
    const r0 = [m0[0] + (m1[0] - m0[0]) * f, m0[1] + (m1[1] - m0[1]) * f], r1 = [m1[0] - (m1[0] - m0[0]) * f, m1[1] - (m1[1] - m0[1]) * f];
    S.loft([q.map(([a, b]) => at(a, b, F + eave)), q.map(([a, b]) => at(a, b, F + eave + 0.22))], '#8d5542', { cap: TILE[0] });
    const e = eave + 0.24, n = Math.max(2, Math.round(l / 5)), L = (/** @type {number[]} */ p, /** @type {number[]} */ r, /** @type {number} */ t) => p.map((v, i) => v + (r[i] - v) * t);
    // (each slope in strips across it, no two alike: the tiles are of all ages)
    for (const [A, B] of [[q[0], q[3]], [q[1], q[2]]]) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const c = (/** @type {number} */ t, /** @type {number} */ h) => [...L(L(A, B, t), L(r0, r1, t), h), e + up * h], p = [c(i / n, j / 3), c((i + 1) / n, j / 3), c((i + 1) / n, (j + 1) / 3), c(i / n, (j + 1) / 3)];
      flat(p, [0, 0, 1], mix(TILE[Math.floor(rnd(i * 7 + j, seed) * 4)], TILE[(i + j) & 3], 0.5), false, false);
    }
    for (const [a, b, r, s] of /** @type {[number[], number[], number[], number][]} */ ([[q[0], q[1], r0, 0], [q[3], q[2], r1, 1]])) flat([[...a, e], [...b, e], [...r, e + up]], hip ? [0, 0, 1] : s ? [m1[0] - m0[0], m1[1] - m0[1], 0] : [m0[0] - m1[0], m0[1] - m1[1], 0], hip ? TILE[1] : BRICK, false, false);
    S.beam(at(r0[0], r0[1], F + e + up), at(r1[0], r1[1], F + e + up), 0.4, 0.16, '#a4563f');
  };
  roof([[20.8, FRONT - 0.5], [20.8, 21.4], [78, 21.4], [78, FRONT - 0.5]], WING, 4.6, 0, 1);
  roof([[-0.5, -0.5], [-0.5, 20], [21.7, 20], [21.7, -0.5]], TOWER, 4.4, 9, 2);
  roof([[77.2, -0.5], [77.2, 21.4], [102.2, 21.4], [102.2, -0.5]], TOWER, 4.4, 10, 3);
  for (const [a, b, z] of [[27, 8, 14.6], [36, 15.5, 14.8], [44.5, 8, 14.6], [62, 8, 14.6], [70, 15.5, 14.8], [8, 5, 17], [15, 14, 17.2], [86, 6, 17], [95, 14, 17.4]]) { solid([a - 0.45, a + 0.45, b - 0.45, b + 0.45, z - 2.6, z + 0.9], BRICK_DK, BRICK_DK, false); solid([a - 0.55, a + 0.55, b - 0.55, b + 0.55, z + 0.9, z + 1.15], TILE[2], TILE[2], false); }

  // ------------------------------------------------ the outside, as in the photos
  /** a window: its panes, its frame, and its shutters: open against the wall, or shut */
  const window = (/** @type {'a' | 'b'} */ k, /** @type {number} */ d, /** @type {number} */ s, /** @type {number} */ u, /** @type {number} */ z, /** @type {number} */ w, /** @type {number} */ h, open = 1) => {
    on(k, d, s, box(u - w / 2 - 0.1, u + w / 2 + 0.1, z - 0.12, z + h + 0.1), STONE_DK, 0.02, false);
    on(k, d, s, box(u - w / 2, u + w / 2, z, z + h), open ? PANE : SHUT, 0.045, false);
    if (open) { for (const x of [0, -w / 2 + 0.05, w / 2 - 0.05]) on(k, d, s, box(u + x - 0.045, u + x + 0.045, z, z + h), STONE, 0.06); for (const f of [0.03, 0.36, 0.68, 0.97]) on(k, d, s, box(u - w / 2, u + w / 2, z + h * f - 0.035, z + h * f + 0.035), STONE, 0.06); }
    else on(k, d, s, box(u - 0.03, u + 0.03, z, z + h), '#5d6352', 0.06);
    if (open) for (const e of [-1, 1]) { const x = u + e * (w * 0.78 + 0.08); on(k, d, s, box(x - w * 0.25, x + w * 0.25, z, z + h), SHUT, 0.05, false); for (let q = 0.12; q < h - 0.1; q += 0.24) on(k, d, s, box(x - w * 0.2, x + w * 0.2, z + q, z + q + 0.06), '#666c59', 0.065); }
  };
  const band = (/** @type {'a' | 'b'} */ k, /** @type {number} */ d, /** @type {number} */ s, /** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ z, /** @type {number} */ h, /** @type {number} */ out, c = PIER) => {
    const e = d + s * out, lo = Math.min(d, e) - (s < 0 ? 0 : 0.05), hi = Math.max(d, e) + (s < 0 ? 0.05 : 0);
    solid(k === 'a' ? [lo, hi, u0, u1, z, z + h] : [u0, u1, lo, hi, z, z + h], c, c, false);
  };
  // the towers: three rows of windows, bands between the floors, their corners built out
  for (const [k, d, s, u0, u1, U] of /** @type {['a' | 'b', number, number, number, number, number[]][]} */ ([['b', 0, -1, 0, 21.2, [3.9, 10.6, 17.3]], ['b', 0, -1, 77.7, 101.7, [81.8, 89.7, 97.6]], ['a', 0, -1, 0, 19.5, [3.4, WAY, 16.3]], ['b', 19.5, 1, 0, 5.4, []], ['a', 101.7, 1, 0, 20.9, [4, 10.4, 16.8]]])) {
    for (const u of U) { const door = k === 'a' && d === 0 && u === WAY; if (!door) window(k, d, s, u, 1.7, 1.25, 2.7, rnd(u, d) < 0.35 ? 0 : 1); if (!door) window(k, d, s, u, 6.4, 1.3, 2.5); window(k, d, s, u, 10.6, 1.2, 1.7, rnd(u, 5) < 0.3 ? 0 : 1); }
    band(k, d, s, u0, u1, 5.4, 0.3, 0.14); band(k, d, s, u0, u1, 9.7, 0.22, 0.12); band(k, d, s, u0, u1, TOWER - 0.5, 0.5, 0.3);
    for (const u of [u0, u1 - 0.9]) for (const [z0, z1] of [[0, 5.4], [5.7, 9.7], [9.92, 13.3]]) band(k, d, s, u, u + 0.9, z0 ? z0 : -1.6, z0 ? z1 - z0 : z1 + 1.6, 0.12);
  }
  // the wing: tall piers with a stone ball on each, a window below and one with a balcony above in every bay, the last beside the door to nothing but its gable
  const bays = [...[0, 1, 2, 3].map((i) => 21.2 + 6.55 * (i + 0.5)), ...[0, 1, 2, 3].map((i) => 56.6 + 5.27 * (i + 0.5))], piers = [21.8, 27.75, 34.3, 40.85, 61.87, 67.14, 72.4, 77.1];
  band('b', FRONT, -1, 21.2, 47.4, WING - 0.55, 0.55, 0.34); band('b', FRONT, -1, 56.6, 77.7, WING - 0.55, 0.55, 0.34); band('b', FRONT, -1, 21.2, 77.7, 6.5, 0.24, 0.16);
  for (const a of piers) {
    solid([a - 0.62, a + 0.62, FRONT - 0.55, FRONT + 0.05, -1.6, 0.6], BRICK_DK, BRICK_DK, false); solid([a - 0.55, a + 0.55, FRONT - 0.48, FRONT + 0.05, 0.6, 6.6], PIER, PIER, false); solid([a - 0.72, a + 0.72, FRONT - 0.66, FRONT + 0.05, 6.6, 6.95], PIER, PIER, false);
    solid([a - 0.42, a + 0.42, FRONT - 0.5, FRONT + 0.05, 6.95, 7.9], PIER, STONE_DK, false); solid([a - 0.22, a + 0.22, FRONT - 0.42, FRONT + 0.02, 7.9, 8.15], STONE_DK);
    const r = (/** @type {number} */ q, /** @type {number} */ z) => Array.from({ length: 6 }, (_, i) => at(a + Math.cos(i * 1.047) * q, FRONT - 0.2 + Math.sin(i * 1.047) * q, F + z)); S.loft([r(0.12, 8.15), r(0.29, 8.32), r(0.29, 8.55), r(0.1, 8.74)], STONE, { fine: true });
  }
  /** a balcony: its slab on two brackets, its iron rail */
  const balcony = (/** @type {number} */ a, /** @type {number} */ w, /** @type {number} */ z, /** @type {number} */ f) => {
    solid([a - w, a + w, f - 0.95, f + 0.02, z - 0.18, z], STONE, STONE, false); for (const e of [-0.7, 0.7]) solid([a + w * e - 0.11, a + w * e + 0.11, f - 0.65, f + 0.02, z - 0.6, z - 0.18], STONE_DK);
    const p = [[a - w + 0.06, f], [a - w + 0.06, f - 0.88], [a + w - 0.06, f - 0.88], [a + w - 0.06, f]];
    for (const h of [0.12, 0.98]) for (let i = 0; i < 3; i++) beam([...p[i], z + h], [...p[i + 1], z + h], 0.045, 0.045, IRON);
    for (let x = a - w + 0.06; x <= a + w; x += 0.24) beam([x, f - 0.88, z], [x, f - 0.88, z + 0.98], 0.028, 0.028, IRON);
  };
  bays.forEach((a, i) => { window('b', FRONT, -1, a, 2.1, 1.3, 2.7, i % 3 === 1 ? 0 : 1); window('b', FRONT, -1, a, 7.22, 1.35, 2.5); balcony(a, 1.25, 7.2, FRONT); on('b', FRONT, -1, box(a - 0.75, a + 0.75, 0.5, 1.5), BRICK_DK, 0.02); });
  // the main door's bay: it stands forward, its corners in courses, a gable over it with the sundial, shields, three flags
  const f0 = FRONT - 0.5;
  for (const s of [-1, 1]) { const a = GATE + s * 3.75; solid([a - 0.85, a + 0.85, f0 - 0.2, FRONT + 0.05, -1.6, WING], PIER, PIER, false); solid([a - 1, a + 1, f0 - 0.38, FRONT + 0.05, 6.5, 6.9], PIER, PIER, false); for (let z = 0.4; z < 10; z += 0.62) on('b', f0 - 0.2, -1, box(a - 0.85, a + 0.85, z, z + 0.05), BRICK_DK, 0.02); on('b', f0 - 0.2, -1, disc(a, 9, 0.36, 8), STONE, 0.04); }
  { // (its wall, the door's eight-sided frame cut out of it)
    const lo = GATE - 2.9, hi = GATE + 2.9, z1 = 5.5, w = HALF;
    for (const [q, z] of [[[lo, GATE - w, f0, FRONT + 0.02], -1.6], [[GATE + w, hi, f0, FRONT + 0.02], -1.6]]) S.loft([/** @type {number} */ (z), WING].map((h) => { const [a, b, c, d] = /** @type {number[]} */ (q); return [at(a, c, F + h), at(a, d, F + h), at(b, d, F + h), at(b, c, F + h)]; }), BRICK, { cap: BRICK });
    solid([GATE - w, GATE + w, f0, FRONT + 0.02, z1, WING], BRICK, BRICK, false);
    solid([GATE - w, GATE + w, f0 + 0.2, FRONT, HEAD, z1], PANE, PANE, false); // (the glass over its doors)
    for (const x of [-0.65, 0.65]) solid([GATE + x - 0.04, GATE + x + 0.04, f0 + 0.14, f0 + 0.2, HEAD, z1], DARK_LT); solid([GATE - w, GATE + w, f0 + 0.05, f0 + 0.3, HEAD, HEAD + 0.24], STONE, STONE, false);
    for (const s of [-1, 1]) { S.loft([f0 - 0.13, f0 + 0.25].map((b) => [[w, -0.4], [w + 0.55, -0.4], [w + 0.55, 4.9], [w, 4.5]].map(([x, z]) => at(GATE + s * x, b, F + z))), STONE); S.loft([f0 - 0.13, f0 + 0.25].map((b) => [[w, 4.5], [w + 0.55, 4.9], [1.05, 6.05], [0.8, z1]].map(([x, z]) => at(GATE + s * x, b, F + z))), STONE); }
    S.loft([f0 - 0.13, f0 + 0.25].map((b) => [[-1.05, 6.05], [-0.8, z1], [0.8, z1], [1.05, 6.05]].map(([x, z]) => at(GATE + x, b, F + z))), STONE);
    on('b', f0, -1, [[-w, 4.5], [-w, z1], [-0.8, z1]].map(([x, z]) => [GATE + x, z]), BRICK, 0.02, false); on('b', f0, -1, [[w, 4.5], [w, z1], [0.8, z1]].map(([x, z]) => [GATE + x, z]), BRICK, 0.02, false);
  }
  window('b', f0, -1, GATE, 7.5, 1.3, 2.3); balcony(GATE, 2.2, 7.48, f0);
  for (const t of [0.2, 0.34, 0.5, 0.66, 0.8]) { const c = Math.cos(t * Math.PI), s = Math.sin(t * Math.PI); on('b', f0, -1, [[c * 2, s * 2], [c * 2.6, s * 2.6], [c * 2.6 + 0.05, s * 2.6], [c * 2 + 0.05, s * 2]].map(([x, z]) => [GATE + x, 8.3 + z]), BRICK_DK, 0.02); }
  S.loft([f0, 11.5].map((b) => [[-4.9, WING], [4.9, WING], [0, WING + 3.3]].map(([x, z]) => at(GATE + x, b, F + z))), BRICK, { cap: BRICK });
  for (const s of [-1, 1]) {
    S.loft([f0 - 0.45, 11.6].map((b) => [[-5.4, 0], [0, 3.6], [0, 3.95], [-5.4, 0.35]].map(([x, z]) => at(GATE + s * -x, b, F + WING - 0.1 + z))), TILE[1], { cap: PIER });
    band('b', f0 - 0.1, -1, GATE + (s > 0 ? 2.8 : -5.3), GATE + (s > 0 ? 5.3 : -2.8), WING - 0.4, 0.4, 0.35);
  }
  on('b', f0, -1, disc(GATE, WING + 1.3, 0.72, 14), STONE, 0.04, false); on('b', f0, -1, disc(GATE, WING + 1.3, 0.56, 14), '#f0e2ae', 0.055); on('b', f0, -1, disc(GATE, WING + 1.3, 0.12, 6), IRON, 0.07);
  for (const e of [-0.6, 0.6]) beam([GATE + e, f0 - 0.1, WING + 3.7], [GATE + e * 0.2, f0 + 0.4, WING + 5], 0.05, 0.05, IRON); solid([GATE - 0.3, GATE + 0.3, f0 + 0.05, f0 + 0.6, WING + 4.7, WING + 5.1], '#4c6259', '#5c7469', false); // (its bell)
  [['#29479b', '#29479b', '#29479b'], ['#2f8a4f', '#f1eee6', '#c8313a'], ['#c8313a', '#f1eee6', '#c8313a']].forEach((C, i) => {
    const a = GATE - 1.3 + i * 1.3, x = f0 - 0.95; beam([a, x + 0.05, 7.9], [a, x - 0.9, 10.6], 0.05, 0.05, '#c9c5ba');
    C.forEach((c, j) => { for (const s of [-1, 1]) flat([[a + 0.06 + j * 0.3, x - 0.85, 10.3], [a + 0.36 + j * 0.3, x - 0.85, 10.2], [a + 0.33 + j * 0.27, x - 0.6, 8.55], [a + 0.05 + j * 0.27, x - 0.6, 8.65]], [0, s, 0], c, true); });
  });
  // the garden door, where the race goes in: a stone frame, the round window over it
  for (const s of [-1, 1]) band('a', 0, -1, WAY + s * (HALF + 0.22) - 0.22, WAY + s * (HALF + 0.22) + 0.22, -1.2, HEAD + 1.2, 0.16, STONE);
  band('a', 0, -1, WAY - HALF - 0.44, WAY + HALF + 0.44, HEAD, 0.34, 0.2, STONE);
  on('a', 0, -1, disc(WAY, HEAD + 0.34, 1.5, 10, 0, 1), STONE, 0.05, false); on('a', 0, -1, disc(WAY, HEAD + 0.36, 1.24, 10, 0, 1), PANE, 0.07, false);
  for (const t of [0.2, 0.4, 0.6, 0.8]) { const c = Math.cos(t * Math.PI) * 1.24, z = Math.sin(t * Math.PI) * 1.24; on('a', 0, -1, [[WAY - 0.04, HEAD + 0.36], [WAY + 0.04, HEAD + 0.36], [WAY + c + 0.04, HEAD + 0.36 + z], [WAY + c - 0.04, HEAD + 0.36 + z]], STONE, 0.085); }
  on('a', 0, -1, disc(WAY, 7.7, 1.1, 14), STONE, 0.04, false); on('a', 0, -1, disc(WAY, 7.7, 0.88, 14), PANE, 0.06, false); on('a', 0, -1, box(WAY - 0.05, WAY + 0.05, 6.85, 8.55), STONE, 0.075); on('a', 0, -1, box(WAY - 0.86, WAY + 0.86, 7.65, 7.75), STONE, 0.075);
  // the gravel in front of it
  for (let a = 22; a < 78; a += 2.5) for (let b = -13; b < 2.9; b += 2) {
    const e = b + 13 < 2 ? rnd(a, 9) * 1.6 : 0, p = [[a, b + e], [a + 2.5, b + e], [a + 2.5, b + 2], [a, b + 2]].map(([x, y]) => [x, y, g(x, y) - F + 0.05]); flat(p, [0, 0, 1], mix('#c9bfae', '#c2b7a5', rnd(a, b)));
  }

  // ------------------------------------------------ the wings behind it, around its courts
  const R = S.begin('building', 'the castle\'s courts');
  /** a wing from corner to corner, windows down one side of it @param {number[][]} q */
  const back = (q, /** @type {number} */ eave, /** @type {number} */ up, /** @type {number} */ seed) => { R.foot.push(plan(q)); S.prism(plan(q), low, F + eave, BRICK); roof(q, eave, up, 0, seed); };
  back([[6, 19.6], [15.6, 19.6], [14, 274.5], [1, 274.5]], 9.2, 3, 4); back([[86, 21], [96.8, 21], [96.4, 275.4], [87.4, 275.4]], 9.2, 3, 5);
  back([[15.4, 99.6], [15.3, 115.3], [87, 116], [85.6, 99.8]], 8.6, 3.6, 6); back([[14, 176], [14.4, 192.7], [87.4, 193], [86.2, 176.8]], 8.6, 3.6, 7); back([[14, 255.2], [6, 274.4], [92, 275.2], [86.8, 255.4]], 10, 3.8, 8);
  for (let b = 26; b < 270; b += 7) { const a = 6 - (5 * (b - 19.6)) / 254.9; for (const [z, h] of [[1.6, 2.2], [5.9, 2]]) { on('a', a, -1, box(b - 0.65, b + 0.65, z, z + h), rnd(b, z) < 0.4 ? SHUT : PANE, 0.12, false); } }
  solid([43.5, 47.5, 271, 275, 8, 17], BRICK, TILE[2], false); solid([43.2, 47.8, 270.7, 275.3, 17, 17.6], PIER, TILE[1], false);

  // ------------------------------------------------ inside
  const IN = S.begin('building', 'inside the castle'); // (no foot: no side of it is seen from the course, and the floor's keeps off what grows)
  /** an upright wall of a room, seen from inside: whole but for the doorways in it (from, to, how high) */
  const inner = (/** @type {'a' | 'b'} */ k, /** @type {number} */ d, /** @type {number} */ s, /** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ top, /** @type {string} */ c, /** @type {number[][]} */ gaps = []) => {
    let u = u0;
    for (const [p, q, h] of [...gaps, [u1, u1, 0]]) { for (let x = u; x < p - 0.01;) { const e = p - x < 4.5 ? p : x + 3; on(k, d, s, box(x, e, -0.6, top), bright(c), 0, false); x = e; } if (h) on(k, d, s, box(p, q, h, top), bright(c), 0, false); u = q; }
  };
  /** a vault over a room, across it or along it, and what of the walls is under its ends */
  const vault = (/** @type {number[]} */ [a0, a1, b0, b1, z0, z1], /** @type {'a' | 'b'} */ k, /** @type {string} */ c, /** @type {string} */ ends, /** @type {number} */ parts) => {
    const N = 10, [u0, u1, v0, v1] = k === 'a' ? [a0, a1, b0, b1] : [b0, b1, a0, a1], m = (v0 + v1) / 2, r = (v1 - v0) / 2;
    const p = (/** @type {number} */ i) => { const t = (i / N) * Math.PI; return [m - Math.cos(t) * r, z0 + (z1 - z0) * Math.sin(t) ** 0.8]; };
    const P = (/** @type {number} */ u, /** @type {number[]} */ q) => (k === 'a' ? [u, q[0], q[1]] : [q[0], u, q[1]]);
    for (let j = 0; j < parts; j++) for (let i = 0; i < N; i++) {
      const [q, w] = [p(i), p(i + 1)], s = u0 + ((u1 - u0) * j) / parts, e = u0 + ((u1 - u0) * (j + 1)) / parts, dv = m - (q[0] + w[0]) / 2, n = k === 'a' ? [0, dv, -3] : [dv, 0, -3];
      flat([P(s, q), P(e, q), P(e, w), P(s, w)], n, bright(mix(c, LINE, 0.1 + 0.45 * Math.abs(i - 4.5) / 4.5)), false, false);
      if (j) for (const x of [s]) flat([P(x - 0.22, [q[0] + dv * 0.02, q[1] - 0.05]), P(x + 0.22, [q[0] + dv * 0.02, q[1] - 0.05]), P(x + 0.22, [w[0] + dv * 0.02, w[1] - 0.05]), P(x - 0.22, [w[0] + dv * 0.02, w[1] - 0.05])], n, bright(mix(c, LINE, 0.62))); // (its ribs)
    }
    for (const [u, s] of [[u0, 1], [u1, -1]]) flat(Array.from({ length: N + 1 }, (_, i) => P(u, p(i))), k === 'a' ? [s, 0, 0] : [0, s, 0], bright(ends), false, false);
    // the cornice around it
    for (const [d, s] of [[b0, 1], [b1, -1]]) { on('b', d, s, box(a0, a1, z0 - 0.3, z0), bright(VAULT), 0.1, false); on('b', d, s, box(a0, a1, z0 - 0.38, z0 - 0.3), LINE, 0.08); }
    for (const [d, s] of [[a0, 1], [a1, -1]]) { on('a', d, s, box(b0, b1, z0 - 0.3, z0), bright(VAULT), 0.1, false); on('a', d, s, box(b0, b1, z0 - 0.38, z0 - 0.3), LINE, 0.08); }
  };
  const gap = [WAY - HALF, WAY + HALF, HEAD], last = [WAY - HALF - WIDER, WAY + HALF, HEAD];
  /** a lamp on a wall: a bowl that lights the wall over it */
  const lamp = (/** @type {'a' | 'b'} */ k, /** @type {number} */ d, /** @type {number} */ s, /** @type {number} */ u, /** @type {number} */ z) => {
    const [a, b] = k === 'a' ? [d + s * 0.24, u] : [u, d + s * 0.24], r = (/** @type {number} */ q, /** @type {number} */ h) => Array.from({ length: 6 }, (_, i) => at(a + Math.cos(i * 1.047) * q, b + Math.sin(i * 1.047) * q, F + h));
    S.loft([r(0.07, z), r(0.24, z + 0.16), r(0.27, z + 0.24)], LAMP, { fine: true }); on(k, d, s, disc(u, z + 0.55, 0.62, 10), '#fffaf0', 0.012); on(k, d, s, disc(u, z + 0.5, 0.36, 8), '#fffdf6', 0.018);
  };
  /** a picture in a gold frame */
  const picture = (/** @type {'a' | 'b'} */ k, /** @type {number} */ d, /** @type {number} */ s, /** @type {number[]} */ [u0, u1, z0, z1], /** @type {string[]} */ C) => {
    on(k, d, s, box(u0 - 0.14, u1 + 0.14, z0 - 0.14, z1 + 0.14), GOLD, 0.07, false); on(k, d, s, box(u0 - 0.05, u1 + 0.05, z0 - 0.05, z1 + 0.05), '#6d5127', 0.08); on(k, d, s, box(u0, u1, z0, z1), C[0], 0.09, false);
    const w = u1 - u0, h = z1 - z0; on(k, d, s, [[u0, z0], [u1, z0], [u1, z0 + h * 0.3], [u0 + w * 0.4, z0 + h * 0.42], [u0, z0 + h * 0.34]], C[1], 0.1); on(k, d, s, box(u0 + w * 0.4, u0 + w * 0.6, z0 + h * 0.16, z0 + h * 0.66), C[2], 0.11); on(k, d, s, disc(u0 + w * 0.5, z0 + h * 0.74, Math.min(w, h) * 0.07, 6), '#d9b395', 0.11);
  };

  { // the ground floor hall: pale green, its moldings, mirrors and windows, the sun in its floor
    const [a0, a1, b0, b1, z0] = ROOMS.salone;
    inner('a', a0, 1, b0, b1, z0, MINT, [gap]); inner('a', a1, -1, b0, b1, z0, MINT, [gap]); inner('b', b0, 1, a0, a1, z0, MINT); inner('b', b1, -1, a0, a1, z0, MINT);
    vault(ROOMS.salone, 'a', VAULT, '#e6e6de', 4);
    for (const [d, s] of [[b0, 1], [b1, -1]]) {
      for (let i = 0; i < 4; i++) { // panels, every other a mirror in a green-blue frame
        const p = a0 + 0.8 + i * 4.7, q = p + 3.9;
        for (const x of [box(p, q, 1.1, 1.16), box(p, q, 4.3, 4.36), box(p, p + 0.06, 1.1, 4.3), box(q - 0.06, q, 1.1, 4.3)]) on('b', d, s, x, MINT_LN, 0.02);
        if (i % 2 === (s > 0 ? 1 : 0)) { on('b', d, s, box(p + 0.9, q - 0.9, -0.1, 4.1), '#56706d', 0.05, false); on('b', d, s, box(p + 1.1, q - 1.1, 2.7, 3.9), '#b9c6c2', 0.07, false); on('b', d, s, box(p + 1.1, q - 1.1, 0, 2.5), '#3f5552', 0.07, false); } else picture('b', d, s, [p + 1, q - 1, 1.7, 3.9], s > 0 ? ['#27313f', '#4a3c30', '#6d2c32'] : ['#3d4a56', '#2d3427', '#1f2530']);
        lamp('b', d, s, p - 0.4, 2.5);
      }
      on('b', d, s, box(a0, a1, -0.3, 0.42), '#a98f83', 0.03, false);
    }
    for (const b of [6.25, 13.55]) { on('a', a0, 1, box(b - 0.75, b + 0.75, 1.1, 3.75), '#c8cfc6', 0.03, false); on('a', a0, 1, [...box(b - 0.55, b + 0.55, 1.3, 3.2), [b, 3.55]].slice(0, 4), BLIND, 0.05, false); for (const x of [-0.55, 0, 0.51]) on('a', a0, 1, box(b + x, b + x + 0.05, 1.3, 3.2), '#5f7572', 0.065); for (const z of [1.3, 1.75, 2.2, 2.65, 3.15]) on('a', a0, 1, box(b - 0.55, b + 0.55, z, z + 0.05), '#5f7572', 0.065); }
    for (const [d, s] of [[a0, 1], [a1, -1]]) { // the doorways' green-blue frames; the round window, over the garden door alone
      for (const e of [-1, 1]) on('a', d, s, box(WAY + e * (HALF + 0.2) - 0.2, WAY + e * (HALF + 0.2) + 0.2, -0.2, HEAD + 0.1), '#56706d', 0.06, false);
      on('a', d, s, [[WAY - HALF - 0.5, HEAD], [WAY + HALF + 0.5, HEAD], [WAY + HALF + 0.5, HEAD + 0.25], [WAY, HEAD + 0.6], [WAY - HALF - 0.5, HEAD + 0.25]], '#5f7a76', 0.08, false);
    }
    on('a', a0, 1, disc(WAY, 6.35, 0.95, 14), MINT_LN, 0.03, false); on('a', a0, 1, disc(WAY, 6.35, 0.8, 14), '#fbf8ee', 0.05, false); for (const t of [0, 0.25, 0.5, 0.75]) { const c = Math.cos(t * Math.PI) * 0.8, z = Math.sin(t * Math.PI) * 0.8, n = [-z / 25, c / 25]; on('a', a0, 1, [[WAY - c + n[0], 6.35 - z + n[1]], [WAY - c - n[0], 6.35 - z - n[1]], [WAY + c - n[0], 6.35 + z - n[1]], [WAY + c + n[0], 6.35 + z + n[1]]], '#8f9a90', 0.065); }
    // its two leaves, open into the room; a billiard table, a settee and chairs, two stands of racks along the walls
    for (const e of [-1, 1]) { const b = WAY + e * (HALF + 0.03); solid([a0 + 0.1, a0 + 1.9, Math.min(b, b + e * 0.06), Math.max(b, b + e * 0.06), 0.02, HEAD - 0.1], '#5f7a76'); for (const z of [1.2, 2, 2.8]) on('b', b, -e, box(a0 + 0.3, a0 + 1.7, z, z + 0.7), '#cfd8dc', 0.012); }
    solid([12.6, 15.2, 12.6, 14, 0.72, 0.9], '#5a3524', '#2f6b4f'); solid([12.45, 15.35, 12.45, 14.15, 0.6, 0.72], '#6e4129'); for (const a of [12.7, 15]) for (const b of [12.7, 13.9]) solid([a - 0.09, a + 0.09, b - 0.09, b + 0.09, -0.1, 0.6], '#5a3524');
    for (const [a, w] of [[4.2, 0.9], [6.1, 0.35], [2.6, 0.35], [16.6, 0.9]]) { solid([a - w, a + w, 5.32, 5.97, 0.38, 0.5], GOLD, '#c9ab6d'); solid([a - w, a + w, 5.24, 5.34, 0.5, 1.15], GOLD); for (const x of [a - w + 0.05, a + w - 0.05]) solid([x - 0.04, x + 0.04, 5.82, 5.92, -0.1, 0.38], '#7b5a2c'); }
    solid([18.4, 19.4, 14.2, 14.7, -0.1, 1.9], '#4a2f20', '#5d3d2a'); solid([1.9, 2.7, 14.1, 14.7, -0.1, 2.1], '#4a2f20', '#5d3d2a');
  }
  { // the gallery: white, its blinds down, lamps down its other side
    const [a0, a1, b0, b1, z0] = ROOMS.gallery;
    inner('a', a0, 1, b0, b1, z0, WHITE, [gap]); inner('a', a1, -1, b0, b1, z0, WHITE, [last]); inner('b', b0, 1, a0, a1, z0, WHITE); inner('b', b1, -1, a0, a1, z0, WHITE);
    vault(ROOMS.gallery, 'a', VAULT, WHITE, 4);
    for (let i = 0; i < 4; i++) {
      const a = 21.2 + 6.55 * (i + 0.5) + 0.05, w = 1.15;
      on('b', b0, 1, [...box(a - w - 0.3, a + w + 0.3, 1.2, 4.55), [a, 4.95]].slice(0, 4), '#dcd6c9', 0.02, false); on('b', b0, 1, box(a - w, a + w, 1.45, 4.35), bright(BLIND), 0.045, false);
      for (const x of [-w, -0.03, w - 0.06]) on('b', b0, 1, box(a + x, a + x + 0.06, 1.45, 4.35), '#c9c1af', 0.06); for (const z of [1.45, 2.4, 3.35, 4.3]) on('b', b0, 1, box(a - w, a + w, z, z + 0.05), '#d6cfbf', 0.06);
      if (i < 3) picture('b', b1, -1, [a + 1.9, a + 4.6, 1.9, 3.7], [['#58707f', '#4b5a3c', '#7a4a34'], ['#7d8a86', '#5c5137', '#2e2a2a'], ['#6e6a5c', '#3f4a34', '#8a3a34']][i]);
      lamp('b', b1, -1, a, 2.7); on('b', b0, 1, box(a - 2.9, a - 2.45, -0.2, z0 - 0.38), VAULT, 0.05, false);
    }
    for (const [d, s] of [[b0, 1], [b1, -1]]) on('b', d, s, box(a0, a1, -0.3, 0.2), '#b7aea0', 0.03, false);
    // the ends' doorways: arched, a fan light of black iron over dark leaves, those open against the wall
    fan('a', a0, 1, WHITE); fan('a', a1, -1, WHITE, WIDER);
    const kinds = [0, 1, 2, 1, 0, 2, 1, 0, 2];
    kinds.forEach((k, i) => carriage(a0 + 1.75 + i * 2.85, b0 + 0.55, k, i));
    for (let i = 0; i < 4; i++) { const a = a0 + 3.15 + i * 5.7; solid([a - 0.03, a + 0.03, 7.45, 7.51, 0, 1], STEEL); solid([a - 0.2, a + 0.2, 7.35, 7.6, 0, 0.05], WOOD); flat([[a - 0.22, 7.5, 1], [a + 0.22, 7.5, 1], [a + 0.22, 7.3, 1.24], [a - 0.22, 7.3, 1.24]], [0, 1, 1], '#f1eee6', true); }
    for (let i = 0; i < 8; i++) { const a = a0 + 1.2 + i * 3.3; solid([a - 0.03, a + 0.03, 7.74, 7.8, 0, 0.95], IRON); if (i < 7) beam([a, 7.77, 0.92], [a + 3.3, 7.77, 0.92], 0.035, 0.05, IRON); } // (the rail along them)
  }
  { // the passage in from the main door: to the court its gate is shut
    const [a0, a1, b0, b1, z0] = ROOMS.porch;
    inner('a', a0, 1, b0, b1, z0, CREAM, [last]); inner('a', a1, -1, b0, b1, z0, CREAM); inner('b', b0, 1, a0, a1, z0, CREAM, [[GATE - HALF, GATE + HALF, HEAD]]); inner('b', b1, -1, a0, a1, z0, CREAM);
    vault(ROOMS.porch, 'b', '#eadfce', CREAM, 3);
    fan('a', a0, 1, CREAM, WIDER); on('b', b0, 1, box(GATE - HALF + 0.1, GATE + HALF - 0.1, HEAD + 0.15, 5.1), '#dfe6e8', 0.03, false); for (const x of [-0.65, 0.6]) on('b', b0, 1, box(GATE + x, GATE + x + 0.08, HEAD + 0.15, 5.1), DARK, 0.05);
    on('b', b1, -1, box(GATE - 1.7, GATE + 1.7, -0.1, 4.6), DARK, 0.05, false); for (const x of [-1.5, -0.7, 0.1, 0.9]) for (const z of [0.3, 1.7, 3.1]) on('b', b1, -1, box(GATE + x, GATE + x + 0.6, z, z + 1.2), DARK_LT, 0.07);
    for (const b of [WAY, 15.5]) { on('a', a1, -1, box(b - 1, b + 1, -0.1, 3.4), DARK, 0.05, false); for (const x of [-0.85, 0.1]) for (const z of [0.25, 1.75]) on('a', a1, -1, box(b + x, b + x + 0.75, z, z + 1.35), DARK_LT, 0.07); }
    for (const b of [6.6, 12.8, 18]) lamp('a', a1, -1, b, 2.8); lamp('a', a0, 1, 14.5, 2.8);
    for (const s of [-1, 1]) solid([GATE + s * (HALF + 0.06) - 0.05, GATE + s * (HALF + 0.06) + 0.05, FRONT + T, FRONT + T + 1.85, 0.03, HEAD - 0.05], DARK_LT, DARK); // (its leaves, open)
  }
  /** a doorway's arch on a wall: glass between iron bars over it @param {'a' | 'b'} k @param {number} d @param {number} s @param {string} c @param {number} [wider] */
  function fan(k, d, s, c, wider = 0) {
    on(k, d, s, disc(WAY, HEAD, 1.55, 12, 0, 1), LINE, 0.02, false); on(k, d, s, disc(WAY, HEAD, 1.42, 12, 0, 1), DARK, 0.04, false);
    for (let i = 0; i < 6; i++) { const r = (/** @type {number} */ q, /** @type {number} */ t) => [WAY + Math.cos(t) * q, HEAD + Math.sin(t) * q], t0 = (i / 6) * Math.PI + 0.05, t1 = ((i + 1) / 6) * Math.PI - 0.05; on(k, d, s, [r(0.72, t0), r(1.32, t0), r(1.32, t1), r(0.72, t1)], '#dfe9df', 0.055); on(k, d, s, [r(0.12, t0), r(0.62, t0), r(0.62, t1), r(0.12, t1)], '#e9f0e6', 0.055); }
    for (const e of [-1, 1]) { const o = e < 0 ? -wider : 0; on(k, d, s, box(WAY + e * (HALF + 0.12) - 0.12 + o, WAY + e * (HALF + 0.12) + 0.12 + o, -0.2, HEAD), LINE, 0.03, false); on(k, d, s, box(WAY + e * (HALF + 0.72) - 0.42 + o, WAY + e * (HALF + 0.72) + 0.42 + o, 0.02, HEAD - 0.1), c === WHITE && e > 0 ? WHITE : DARK, 0.05, false); }
  }
  /** one of the nine carriages, its back to the windows: 0 closed, 1 open with its hood down, 2 a brake with rows of seats */
  function carriage(/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ k, /** @type {number} */ i) {
    const body = ['#1f1c1d', '#2a1f1f', '#232a26'][i % 3], seat = i % 2 ? LEATHER : '#3d4a5a', w = 0.62, wood = i % 3 ? WOOD : '#8c5a2f';
    for (const [y, r] of [[b + 0.65, 0.58], [b + 2.35, 0.44]]) {
      beam([a - 0.8, y, r], [a + 0.8, y, r], 0.07, 0.07, IRON);
      for (const s of [-0.8, 0.8]) for (let q = 0; q < 10; q++) { const t = (q / 10) * 6.283, u = ((q + 1) / 10) * 6.283; beam([a + s, y + Math.cos(t) * r, r + Math.sin(t) * r], [a + s, y + Math.cos(u) * r, r + Math.sin(u) * r], 0.05, 0.06, q % 2 ? wood : IRON); if (q < 5) beam([a + s, y - Math.cos(t) * r, r - Math.sin(t) * r], [a + s, y + Math.cos(t) * r, r + Math.sin(t) * r], 0.035, 0.035, wood); }
    }
    beam([a, b + 0.3, 0.7], [a, b + 2.6, 0.7], 0.12, 0.08, wood); beam([a - 0.3, b + 2.5, 0.55], [a - 0.3, b + 3.15, 0.35], 0.05, 0.05, wood); beam([a + 0.3, b + 2.5, 0.55], [a + 0.3, b + 3.15, 0.35], 0.05, 0.05, wood);
    const side = (/** @type {number[][]} */ p, /** @type {string} */ c) => S.loft([a - w, a + w].map((x) => p.map(([y, z]) => at(x, b + y, F + z))), c, { fine: true });
    if (k === 0) { side([[0.55, 0.75], [1.85, 0.75], [2, 1.2], [1.9, 2.1], [0.45, 2.15], [0.4, 1.2]], body); for (const s of [-1, 1]) { on('a', a + s * w, s, box(b + 0.85, b + 1.55, 1.3, 1.9), '#8fa0a6', 0.02); on('a', a + s * w, s, box(b + 0.8, b + 1.6, 0.85, 1.2), i % 2 ? '#6b2329' : '#2c3b57', 0.02); } on('b', b + 1.96, 1, box(a - 0.45, a + 0.45, 1.35, 1.9), '#8fa0a6', 0.06); solid([a - 0.5, a + 0.5, b + 2.1, b + 2.55, 1.25, 1.4], seat); beam([a, b + 2.2, 0.8], [a, b + 2.3, 1.25], 0.5, 0.1, body); }
    if (k === 1) { side([[0.5, 0.95], [0.75, 0.72], [1.75, 0.72], [2, 1.05], [1.95, 1.3], [0.45, 1.35]], body); side([[0.15, 1.2], [0.5, 1.2], [0.6, 1.75], [0.35, 1.9], [0.1, 1.7]], '#171516'); solid([a - 0.5, a + 0.5, b + 0.65, b + 1.1, 1.2, 1.42], seat); solid([a - 0.5, a + 0.5, b + 2.05, b + 2.5, 1.3, 1.46], seat); beam([a, b + 2.1, 0.8], [a, b + 2.25, 1.3], 0.5, 0.1, body); }
    if (k === 2) { side([[0.3, 0.75], [2.5, 0.75], [2.6, 1.1], [0.25, 1.1]], body); for (const y of [0.4, 1.15, 1.95]) { solid([a - 0.58, a + 0.58, b + y, b + y + 0.4, 1.3, 1.42], seat); solid([a - 0.58, a + 0.58, b + y - 0.08, b + y, 1.3, 1.75], body); } for (const x of [-0.58, 0.58]) for (const y of [0.35, 2.4]) beam([a + x, b + y, 1.1], [a + x, b + y, 2.25], 0.03, 0.03, IRON); solid([a - 0.68, a + 0.68, b + 0.2, b + 2.6, 2.25, 2.32], '#d9cfb8', '#e2d9c4'); }
    for (const s of [-1, 1]) solid([a + s * 0.7 - 0.05, a + s * 0.7 + 0.05, b + 2.05, b + 2.15, 1.3, 1.55], '#c9b273'); // (its lamps)
  }

  // ------------------------------------------------ its floors, and what was laid over them for the race
  IN.close = IN.faces.filter((f) => f.fine); IN.faces = IN.faces.filter((f) => !f.fine);
  S.begin('barn floor', 'the castle\'s floors').foot.push(slab(0, 21.2, 0, 19.5), slab(21.2, 77.7, FRONT, 20.9), slab(22, 78, -13, FRONT)); // (and the forecourt's gravel)
  const lay = (/** @type {number[][]} */ p, /** @type {string | RGB} */ c, up = 0.045, fine = false) => flat(p.map(([a, b]) => [a, b, g(a, b) - F + up]), [0, 0, 1], c, fine);
  const tiles = (/** @type {number[]} */ [a0, a1, b0, b1], /** @type {number} */ n, /** @type {number} */ m, /** @type {(i: number, j: number) => RGB} */ c) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const [p, q, r, s] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n, b0 + ((b1 - b0) * j) / m, b0 + ((b1 - b0) * (j + 1)) / m]; lay([[p, r], [q, r], [q, s], [p, s]], c(i, j)); } };
  tiles([0, 20.8, 4.9, 14.9], 24, 12, (i, j) => mix('#cfc7ba', '#c2b8aa', rnd(i, j)));
  for (let i = 0; i < 18; i++) { const t = (i / 18) * 6.283, c = [10.6, WAY], r = (/** @type {number} */ q, /** @type {number} */ s) => [c[0] + Math.cos(t + s) * q * 1.7, c[1] + Math.sin(t + s) * q]; lay([r(0.6, 0), r(4.4, -0.075), r(4.7, 0), r(4.4, 0.075)], '#b58d80', 0.058, true); }
  tiles([20.8, 48, FRONT + T, 7.7], 12, 3, (i, j) => mix(PINK, '#b98680', rnd(i, j))); tiles([20.8, 48, 7.7, 12.6], 12, 3, (i, j) => mix(CARPET, '#7c1f39', rnd(i, j + 4)));
  tiles([48, 55.6, FRONT, 20.1], 7, 14, (i, j) => mix('#a9a398', '#958f84', rnd(i, j + 9)));
  const Q = hallWay(), side = (/** @type {number[]} */ [a, b, x, y], /** @type {number} */ o) => [a - y * o, b + x * o];
  for (let i = 1; i < Q.length; i++) {
    lay([side(Q[i - 1], -1.88), side(Q[i], -1.88), side(Q[i], 1.88), side(Q[i - 1], 1.88)], mix(TURF[i & 1], TURF[0], rnd(i) * 0.6), 0.075);
    for (const s of [-1, 1]) lay([side(Q[i - 1], s * 1.88), side(Q[i], s * 1.88), side(Q[i], s * 1.95), side(Q[i - 1], s * 1.95)], BOARD, 0.08, true);
  }
}

/** The view from behind at the castle: which of the rain its roof keeps off (barn.js dryBehind, there for two doors in line). In the wing only what falls past the main
 * door is seen, by way of it; before the south door, none past it. @param {Parameters<typeof import('./barn.js').dryBehind>[0]} v @param {number} land its floor @param {import('./barn.js').Stood[]} [on]
 * @returns {import('./barn.js').Dry | null} */
export function dryHall(v, land, on = []) {
  const { cam, cy_, sy_, cp_, sp_ } = v, dx = cam.x - X0, dy = cam.y - Y0, a = dx * UX + dy * UY, b = dy * UX - dx * UY, top = land + HEAD - cam.z, foot = land - cam.z - 0.1;
  const inside = a >= 0 && a < 55.6 && b >= FRONT && b < 20;
  if (!inside && a > -0.01) return null; // (out of it)
  return (x, y, i) => {
    const X = (x - v.cx) / v.F, Y = (v.cyS - y) / v.F, f = cp_ + Y * sp_, gx = f * cy_ + X * sy_, gy = f * sy_ - X * cy_, up = Y * cp_ - sp_, da = gx * UX + gy * UY, db = gy * UX - gx * UY, away = 2 + 34 * ((i * 0.618034) % 1);
    const high = (/** @type {number} */ t) => t * up < top && t * up > foot;
    if (!inside) { const t = da > 0 ? -a / da : Infinity; return away > t && Math.abs(b + t * db - WAY) < HALF && high(t); }
    const t = db < 0 ? (FRONT - b) / db : Infinity;
    // (from the gallery, the main door is seen through the doorway before it, or behind its wall)
    const past = (/** @type {number} */ q) => { const u = b + ((q - a) / da) * db; return u > WAY - HALF - WIDER && u < WAY + HALF; }, shut = a < 48 && !((a > 47.6 || past(47.6)) && past(48.4));
    return shut || !(away > t && Math.abs(a + t * da - GATE) < HALF && high(t)) || on.some((r) => Math.abs(x - r.x) < 0.5 * r.k && y > r.y && y < r.y + 2.1 * r.k);
  };
}
