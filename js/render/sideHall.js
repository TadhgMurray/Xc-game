// The castle at La Mandria (castle.js) in the side view as the race runs through it, its near wall left off up to the ground floor's ceiling: the green hall in the
// tower, the Galleria delle Carrozze, the passage to the main door, the upper floor and the roof over them. Painted once for a size, small, a pixel of it for each of the
// scene's own, and put down that many times as large: the rooms are 57 m long, and painted as fine as the screen they were 70 MB.
import { ROOMS, SPAN } from './castle.js';
import { hideSun } from './sunLight.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** The picture's measures: k pixels to a meter up, u to a meter of the castle along; how far down from its top the far walls' feet, the rail, the way's far edge are, and
 * the way's near edge at each pixel along @typedef {{ k: number, u: number, wall: number, green: number, rail: number, far: number, way: number[], used?: Set<string> }} Size used: the colors it is painted in */

/** how high its roofs' tops are, the wing's eaves, the tower's, the ceiling, m over the floor */ const TOP = 15.6, WING = 10.8, TOWER = 13.2, OVER = 7.6;
/** how far past the way the gallery's windows, the green hall's far wall and the rail before the carriages are, m; and how much floor there is this side of it */ const AWAY = { wall: 4.2, green: 3.1, rail: 0.4, near: 0.75 };
const BRICK = '#c58871', BRICK_DK = '#a96f59', PIER = '#d29a83', STONE = '#e3ddcf', TILE = '#b8654a', TILE_DK = '#9c5340', SHUT = '#7f8570', PANE = '#4b5560', DARK = '#33241c', DARK_LT = '#4f392c', IRON = '#3a3634';
const WHITE = '#e4dfd4', VAULT = '#efebe2', RIB = '#d6cfc1', LINE = '#c5bdad', BLIND = '#faf7ee', GREEN = '#cdd8cd', FRAME = '#5f7a76', CREAM = '#dfcbb8', GOLD = '#a5803f', PINK = '#c4918b', CARPET = '#8a2440', TURF = '#4f8b43', TURF_LT = '#5a9450', BOARD = '#b18c5c', STONES = '#a9a398', SEAT = '#b0683c';

/** any number to one from 0 to 1 @param {number} i @param {number} k */
const rnd = (i, k) => { const v = Math.sin(i * 91.7 + k * 17.3 + 3.1) * 43758.5453; return v - Math.floor(v); };

/** All of it @param {Ctx} c @param {Size} S */
export function paintHall(c, S) {
  const { k, u, way } = S, W = way.length, px = (/** @type {number} */ v) => Math.round(v * k), X = (/** @type {number} */ a) => Math.round(a * u);
  const box = (/** @type {string} */ col, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => { if (w > 0 && h > 0) { if (col[0] === '#') S.used?.add(col); c.fillStyle = col; c.fillRect(x, y, w, h); } };
  /** from a to b along and z0 to z1 up a wall whose foot is at y */
  const on = (/** @type {number} */ y, /** @type {string} */ col, /** @type {number[]} */ [a, b, z0, z1]) => { const x = X(a), t = y - px(z1); box(col, x, t, Math.max(1, X(b) - x), Math.max(1, y - px(z0) - t)); };
  const { wall, green, rail, far } = S, A = ROOMS.salone[1] + 0.05, B = ROOMS.gallery[0] - 0.05, C = ROOMS.gallery[1] + 0.05, D = ROOMS.porch[0] - 0.05, E = SPAN;

  // the upper floors, their windows with shutters, the roofs
  on(wall, BRICK, [0, B, OVER - 0.4, TOWER]); on(wall, BRICK, [B, E, OVER - 0.4, WING]);
  for (let i = 0; i < 90; i++) { const a = rnd(i, 1) * (E - 1.4), z = OVER + rnd(i, 2) * (a < B ? 5.3 : 2.9); on(wall, i % 3 ? '#bd806a' : PIER, [a, a + 0.5 + rnd(i, 3), z, z + 0.06]); }
  const upper = (/** @type {number} */ a, /** @type {number} */ z, /** @type {number} */ h) => { on(wall, STONE, [a - 0.75, a + 0.75, z - 0.12, z + h + 0.12]); on(wall, PANE, [a - 0.62, a + 0.62, z, z + h]); on(wall, STONE, [a - 0.05, a + 0.05, z, z + h]); for (const f of [0.33, 0.67]) on(wall, STONE, [a - 0.62, a + 0.62, z + h * f - 0.03, z + h * f + 0.03]); for (const s of [-1, 1]) { on(wall, SHUT, [a + s * 1.12 - 0.34, a + s * 1.12 + 0.34, z, z + h]); for (let q = 0.2; q < h; q += 0.25) on(wall, '#6b715e', [a + s * 1.12 - 0.28, a + s * 1.12 + 0.28, z + q, z + q + 0.05]); } };
  for (const a of [3.9, 10.6, 17.3]) { upper(a, 8.3, 1.4); upper(a, 10.9, 1.5); }
  for (let a = 24.5; a < E - 2; a += 6.55) upper(a, 8.1, 2);
  on(wall, PIER, [0, B, 10.2, 10.45]); on(wall, PIER, [0, B, TOWER - 0.45, TOWER]); on(wall, PIER, [B, E, WING - 0.45, WING]);
  const roof = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ z0, /** @type {number} */ z1, /** @type {number} */ hip) => { const n = px(z1) - px(z0); for (let i = 0; i < n; i++) { const f = i / n, x0 = X(a + hip * f), x1 = X(b - hip * f); box((i & 1) ? TILE_DK : TILE, x0, wall - px(z0) - i - 1, x1 - x0, 1); for (let x = x0 + Math.floor(rnd(i, 31) * 12); x < x1 - 4; x += 5 + Math.floor(rnd(x, i) * 16)) box('#c4775a', x, wall - px(z0) - i - 1, 4, 1); } on(wall, TILE_DK, [a, b, z0 - 0.08, z0 + 0.08]); };
  roof(-0.3, B + 0.3, TOWER, TOP, 4); roof(B + 0.3, E, WING, TOWER + 0.6, 0);
  for (const a of [28, 41.5]) { on(wall, BRICK_DK, [a, a + 0.9, TOWER - 0.4, TOWER + 1.5]); on(wall, TILE_DK, [a - 0.1, a + 1, TOWER + 1.5, TOWER + 1.75]); }
  on(wall, BRICK_DK, [0, E, OVER - 0.4, OVER]); // (the floor between, cut through)

  /** a room: its far wall, and its vault, in bays between ribs, paler toward its top */
  const room = (/** @type {number} */ y, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ z, /** @type {number} */ bays, /** @type {string} */ col) => {
    on(y, col, [a, b, 0, z]);
    const t0 = wall - px(OVER - 0.4), t1 = y - px(z), h = t1 - t0;
    for (let i = 0; i < h; i++) box(i / h < 0.3 ? '#ded8cb' : i / h < 0.62 ? '#e8e3d8' : VAULT, X(a), t0 + i, X(b) - X(a), 1);
    for (let i = 0; i < bays; i++) { // (each bay's own arch on the wall, and the shade where its vault meets the next)
      const x0 = X(a + ((b - a) * i) / bays), x1 = X(a + ((b - a) * (i + 1)) / bays), n = x1 - x0;
      for (let x = 0; x < n; x++) { const f = (x + 0.5) / n, q = Math.round(h * (0.2 + 0.72 * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)))); box(col, x0 + x, t1 - q + Math.round(h * 0.08), 1, q - Math.round(h * 0.08)); box(LINE, x0 + x, t1 - q + Math.round(h * 0.08), 1, 1); }
      box(RIB, x0 - 1, t0, 3, h);
    }
    on(y, VAULT, [a, b, z - 0.3, z]); on(y, LINE, [a, b, z - 0.4, z - 0.3]);
  };
  const lamp = (/** @type {number} */ y, /** @type {number} */ a, /** @type {number} */ z) => { for (const [w, h, v] of [[0.62, 0.3, 0.34], [0.48, 0.62, 0.3], [0.28, 0.85, 0.28]]) on(y, '#fffaf0', [a - w, a + w, z + v, z + v + h]); on(y, '#fff3cf', [a - 0.27, a + 0.27, z + 0.14, z + 0.28]); on(y, GOLD, [a - 0.14, a + 0.14, z, z + 0.14]); };
  const picture = (/** @type {number} */ y, /** @type {number[]} */ [a, b, z0, z1], /** @type {string[]} */ P) => { on(y, GOLD, [a - 0.16, b + 0.16, z0 - 0.16, z1 + 0.16]); on(y, P[0], [a, b, z0, z1]); on(y, P[1], [a, b, z0, z0 + (z1 - z0) * 0.36]); const m = (a + b) / 2; on(y, P[2], [m - 0.3, m + 0.3, z0 + 0.25, z0 + (z1 - z0) * 0.62]); on(y, '#d9b395', [m - 0.13, m + 0.13, z0 + (z1 - z0) * 0.62, z0 + (z1 - z0) * 0.62 + 0.27]); };

  // the green hall: panels, mirrors, a portrait, a settee
  room(green, 0, A, 5, 4, GREEN);
  for (let i = 0; i < 4; i++) {
    const a = 1.6 + i * 4.75, b = a + 3.7;
    for (const q of [[a, b, 1.1, 1.17], [a, b, 4.2, 4.27], [a, a + 0.07, 1.1, 4.2], [b - 0.07, b, 1.1, 4.2]]) on(green, '#cfb7a9', q);
    if (i % 2) { on(green, FRAME, [a + 0.7, b - 0.7, 0, 4]); on(green, '#b9c6c2', [a + 0.92, b - 0.92, 2.6, 3.8]); on(green, '#d5dedb', [a + 1.1, a + 1.3, 2.7, 3.7]); on(green, '#3f5552', [a + 0.92, b - 0.92, 0, 2.4]); on(green, '#4d6562', [a + 1.1, b - 1.1, 0.3, 2.1]); }
    else picture(green, [a + 0.8, b - 0.8, 1.7, 3.8], i ? ['#3d4a56', '#2d3427', '#1f2530'] : ['#27313f', '#4a3c30', '#6d2c32']);
    if (i) lamp(green, a - 0.52, 2.4);
  }
  on(green, '#a98f83', [0, A, 0, 0.4]);
  // the gallery: its windows, blinds down, each the day behind it
  room(wall, B, C, 5.4, 4, WHITE);
  for (let i = 0; i < 4; i++) {
    const a = B + ((C - B) * (i + 0.5)) / 4, w = 1.2;
    on(wall, '#d3ccbd', [a - w - 0.3, a + w + 0.3, 1.1, 4.8]); on(wall, BLIND, [a - w, a + w, 1.35, 4.55]); for (const x of [-w, -0.05, w - 0.1]) on(wall, LINE, [a + x, a + x + 0.1, 1.35, 4.55]); for (const z of [2.4, 3.5]) on(wall, '#d8d1c1', [a - w, a + w, z, z + 0.07]);
    if (i) lamp(wall, a - (C - B) / 8, 2.9);
  }
  on(wall, '#b7aea0', [B, C, 0, 0.22]);
  // the passage: a dark door, the lamps, the arch of the gallery's end
  room(wall, D, E, 5.6, 2, CREAM); on(wall, DARK, [D + 3.1, D + 5.3, 0, 3.6]); for (const a of [D + 3.3, D + 4.3]) for (const z of [0.3, 1.9]) on(wall, DARK_LT, [a, a + 0.8, z, z + 1.4]); lamp(wall, D + 1.7, 2.7); lamp(wall, D + 7, 2.7);

  // the floors: stone with a sun laid in it, pink and then crimson, stone; the race's turf over them on its boards
  const floor = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ y, /** @type {string} */ col) => { for (let x = X(a); x < Math.min(W, X(b)); x++) box(col, x, y, 1, way[x] + px(AWAY.near) - y); };
  floor(0, A, green, '#cfc7ba'); floor(A, B, green, '#beb5a6'); floor(B, C, wall, PINK); floor(B, C, rail + 1, CARPET); floor(C, E, wall, STONES);
  for (let i = 0; i < 16; i++) { const a = 2 + i * 1.12, z = Math.abs(i - 7.5) / 8; box('#b58d80', X(a), green + Math.round((far - green) * (0.25 + 0.4 * z)), Math.max(2, X(0.7)), Math.max(1, Math.round((far - green) * 0.14))); }
  for (let i = 0; i < 26; i++) { const x = X(C + 0.4 + rnd(i, 21) * (E - C - 1.6)), y = wall + 1 + Math.floor(rnd(i, 22) * (far - wall - 3)); box('#968f84', x, y, X(0.5), 1); }
  for (let x = 0; x < W; x++) { box(BOARD, x, far - 1, 1, way[x] - far + 3); box(TURF, x, far, 1, way[x] - far + 1); }
  for (let i = 0; i < 260; i++) { const x = Math.floor(rnd(i, 23) * (W - 3)), y = far + 1 + Math.floor(rnd(i, 24) * (way[x] - far - 2)); box(i & 1 ? TURF_LT : '#467d3c', x, y, 2 + (i % 3), 1); }
  for (let x = 0; x < W; x++) { const y = way[x] + px(AWAY.near); box(BRICK_DK, x, y, 1, Math.max(2, px(0.3))); box(PIER, x, y, 1, 1); } // (the near wall, cut off at its foot)

  // what stands in them: a settee and a chair; nine carriages, their fronts to the way, the rail before them
  const feet = green + Math.round((far - green) * 0.12);
  on(feet, GOLD, [8.7, 10.7, 0.35, 1.15]); on(feet, '#c9ab6d', [8.8, 10.6, 0.45, 1.05]); on(feet, '#d8bd84', [8.7, 10.7, 0.36, 0.55]); for (const a of [8.75, 10.55]) on(feet, '#7b5a2c', [a, a + 0.1, 0, 0.4]); on(feet, GOLD, [18.2, 18.9, 0.4, 1.1]); on(feet, '#c9ab6d', [18.2, 18.9, 0.4, 0.55]); for (const a of [18.2, 18.8]) on(feet, '#7b5a2c', [a, a + 0.1, 0, 0.45]);
  for (let i = 0; i < 9; i++) carriage(rail - Math.max(2, Math.round((rail - wall) * 0.3)), B + 1.75 + i * 2.85, [0, 1, 2, 1, 0, 2, 1, 0, 2][i], i);
  for (let a = B + 1.2; a < C; a += 3.3) on(rail, IRON, [a, a + 0.07, 0, 0.98]);
  on(rail, IRON, [B + 1.2, C - 0.5, 0.9, 0.98]);
  for (let i = 0; i < 4; i++) { const a = B + 3.15 + i * 5.7; on(rail, IRON, [a, a + 0.07, 0, 0.9]); on(rail, '#f1eee6', [a - 0.22, a + 0.28, 0.85, 1.15]); }

  // the walls across, cut where the way goes through them: their far parts to the doorway's edge, the end walls' of brick and stone
  for (const [a, b, y, col] of /** @type {[number, number, number, string][]} */ ([[0, 0.8, far - 2, PIER], [A, B, far - 2, '#d3cbbd'], [C, D, far - 2, '#d3cbbd'], [E - 0.8, E, far - 2, STONE]])) {
    const t = wall - px(OVER - 0.4), x = X(a), w = Math.max(3, X(b) - x); box(col, x, t, w, y - t); box('rgba(60,40,30,0.28)', x + w - Math.max(1, w >> 2), t, Math.max(1, w >> 2), y - t); box(col === PIER ? BRICK_DK : LINE, x, t, 1, y - t);
    box(col === PIER || col === STONE ? STONE : FRAME, x, y - px(3.95), w, y - (y - px(3.95))); box('rgba(40,30,24,0.3)', x + w - Math.max(1, w >> 2), y - px(3.95), Math.max(1, w >> 2), px(3.95));
  }

  /** a carriage from its front: two wheels edge on, its body, seats, lamps, its shafts down before it @param {number} y @param {number} a @param {number} kind @param {number} i */
  function carriage(y, a, kind, i) {
    const body = ['#1f1c1d', '#2f2122', '#26302b'][i % 3], seat = i % 2 ? SEAT : '#4a5a6e', wood = i % 3 ? '#b98d52' : '#8c5a2f';
    box('rgba(60,30,30,0.35)', X(a - 0.9), y - 1, X(1.8), 2);
    for (const s of [-0.82, 0.72]) { on(y, wood, [a + s, a + s + 0.12, 0, 1.16]); on(y, IRON, [a + s, a + s + 0.12, 0, 0.1]); on(y, IRON, [a + s, a + s + 0.12, 1.08, 1.16]); }
    on(y, wood, [a - 0.8, a + 0.8, 0.52, 0.62]);
    if (kind === 0) { on(y, body, [a - 0.62, a + 0.62, 0.72, 2.12]); on(y, body, [a - 0.5, a + 0.5, 2.1, 2.24]); on(y, '#8fa0a6', [a - 0.45, a + 0.45, 1.4, 1.95]); on(y, '#b4c2c6', [a - 0.4, a - 0.25, 1.45, 1.9]); on(y, i % 2 ? '#6b2329' : '#2c3b57', [a - 0.45, a + 0.45, 0.85, 1.2]); on(y, seat, [a - 0.5, a + 0.5, 1.22, 1.38]); }
    if (kind === 1) { on(y, '#171516', [a - 0.64, a + 0.64, 1.2, 1.9]); on(y, body, [a - 0.62, a + 0.62, 0.74, 1.3]); on(y, seat, [a - 0.5, a + 0.5, 1.26, 1.6]); on(y, body, [a - 0.5, a + 0.5, 1.02, 1.24]); }
    if (kind === 2) { on(y, body, [a - 0.64, a + 0.64, 0.75, 1.14]); on(y, seat, [a - 0.56, a + 0.56, 1.2, 1.4]); on(y, body, [a - 0.56, a + 0.56, 1.42, 1.76]); for (const s of [-0.62, 0.56]) on(y, IRON, [a + s, a + s + 0.06, 1.1, 2.3]); on(y, '#d9cfb8', [a - 0.74, a + 0.74, 2.26, 2.42]); on(y, '#b9ad93', [a - 0.74, a + 0.74, 2.22, 2.28]); }
    for (const s of [-0.78, 0.66]) on(y, '#e0c98a', [a + s, a + s + 0.12, 1.3, 1.56]);
    for (const s of [-0.34, 0.26]) on(y, wood, [a + s, a + s + 0.08, 0.05, 0.6]);
  }
}

/** the picture there is, for a size @type {{ key: string, cv: HTMLCanvasElement | null, slope: number, used: Set<string>, era: object | null, foot: number[] }} */ const PAINTED = { key: '', cv: null, slope: 0, used: new Set(), era: null, foot: [] };
/** The rooms from race meter a to b, behind the runners @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b */
export function hallBack(sc, ctx, a, b) {
  const A = sc.dpr, q = Math.max(1, Math.round((sc.ppm * A) / 16)), k = Math.round((sc.ppm * A * 10) / q) / 10, mid = (a + b) / 2, w = sc.track.widthAt(mid), W = Math.max(40, Math.round((b - a) * k));
  const top = sc.ly(mid, w + AWAY.wall) * A - TOP * k * q - 4 * q, row = (/** @type {number} */ l) => Math.round((sc.ly(mid, l) * A - top) / q), near = (/** @type {number} */ s) => (sc.gy(s) * A - top) / q;
  const rows = [w + AWAY.wall, w + AWAY.green, w + AWAY.rail, w].map(row), key = [k, q, W, rows, Math.round(near(mid))].join(), slope = near(a) - near(b);
  if (PAINTED.key !== key || Math.abs(PAINTED.slope - slope) > 2) {
    if (sc.sx(b + 14) < 0 || sc.sx(a - 14) > sc.W) return; // (not before it is all but in the picture)
    const way = Array.from({ length: W }, (_, x) => Math.round(near(a + ((x + 0.5) / W) * (b - a)))), cv = document.createElement('canvas');
    cv.width = W; cv.height = Math.max(...way) + Math.ceil(k * 1.2);
    paintHall(/** @type {Ctx} */ (cv.getContext('2d')), { k, u: W / SPAN, wall: rows[0], green: rows[1], rail: rows[2], far: rows[3], way, used: PAINTED.used });
    PAINTED.key = key; PAINTED.slope = slope; PAINTED.cv = cv; PAINTED.era = null;
    const nk = Math.round(AWAY.near * k) + Math.max(2, Math.round(0.3 * k)); // (paintHall's near wall)
    PAINTED.foot = Array.from({ length: Math.ceil((W * q) / A / 8) }, (_, i) => ((way[Math.min(W - 1, Math.floor(((i * 8 + 4) * A) / q))] + nk) * q) / A);
  }
  const cv = PAINTED.cv;
  if (!cv) return;
  // (left as painted, as people are: snapped to the palette below the horizon and not above it, a wall was of two colors with a line across it)
  if (sc.quant && PAINTED.era !== sc.quant.era) { PAINTED.era = sc.quant.era; for (const c of PAINTED.used) sc.quant.keep(parseInt(c.slice(1), 16)); }
  // (the camera's part rounded apart from the castle's own, as the barn's: sideBarn.js)
  const cx = Math.round(-sc.camS * sc.ppm * A), cy = Math.round(sc.camElev * sc.ppm * sc.ex * A), x = (cx + Math.round(sc.sx(a) * A + sc.camS * sc.ppm * A)) / A, y = (cy + Math.round(top - sc.camElev * sc.ppm * sc.ex * A)) / A, wide = (W * q) / A, high = (cv.height * q) / A;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, x, y, wide, high); ctx.imageSmoothingEnabled = smooth;
  hideSun(sc, x, x + wide, y + (3 * k * q) / A);
  sc.under = [x, y, wide, high, PAINTED.foot];
  sc.dry = (u, v) => u > x && u < x + wide && v > y && v < y + high; // (nothing falls in it)
}
