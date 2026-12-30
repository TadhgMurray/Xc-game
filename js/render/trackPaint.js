// What both cameras paint at a track: the seating of a stand row by row (seat colors by
// section, the crowd, stairs, vomitories under a concourse, the roof's shadow), the advertising
// boards with their made-up wordmarks, the painted marks on the oval, how full the stands are
// around the lap, and the soft light sprites under an indoor roof. Everything is seeded, so
// nothing shimmers.

import { racecastBoard } from './racecast.js';
import { RNG, clamp, hashStr, mix, shade } from '../util.js';
import { ovalOf } from '../data/oval.js';
import { eventPlan } from '../sim/trackEvents.js';
import { SC3000 } from '../data/events.js';
import { hash, boxes, canvas } from './sceneryShared.js';

/** @typedef {import('./sceneryShared.js').SceneCourse} SceneCourse */
/** @typedef {import('./sceneryShared.js').WaterPlan} WaterPlan */
/** @typedef {{ c: string[], mosaic?: boolean }} Seats */
/** @typedef {'line' | 'bar' | 'tri'} MarkKind */
/** A painted mark: lap position, lane, color and kind. */
/** @typedef {{ p: number, k: number, col: string, kind: MarkKind }} Mark */

// what a crowd wears, seen from across a stadium: mostly dark and neutral, some color
export const SHIRTS = ['#2a2f3a', '#1e2230', '#3b3f47', '#55606e', '#e6e2d8', '#c9c3b6', '#8f2a2a', '#2c4f86',
  '#c08a2a', '#3f6b45', '#d8d2c4', '#5a4a6a', '#b0402e', '#1f2a44', '#eeebe4', '#704030', '#6d7680', '#c8102e',
  '#f2c230', '#4f86c0'];
export const SKIN = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#5a3624', '#e5b48f'];
export const AD_COLS = ['#1d3f8a', '#c8102e', '#f2f2f2', '#14532d', '#111111', '#f2c230', '#0f6e8c', '#e86a1c'];
/** a venue's boards: its own three colors and white, in turn @param {number} seed */
export const adCols = (seed) => { const n = Math.abs(seed | 0), D = ['#1d3f8a', '#14532d', '#111111', '#0f6e8c', '#2a2f3a'], B = ['#c8102e', '#1d3f8a', '#e86a1c', '#0f6e8c', '#7a1f2b']; return [D[n % 5], '#f2f2f2', D[n % 5], B[(n >> 3) % 5]]; };
// made-up sponsor wordmarks: nothing real
const WORDS = ['HARRIER', 'ATHLETICS', 'RUN CLUB', 'SPIKES', 'TRACK', 'TIMING', 'WATER', 'SPORT', 'STRIDE', 'PACE',
  'CITY BANK', 'RADIO'];
export const SAND = '#d9c08e', MAT_BLUE = '#2b5fa8', MAT_RED = '#b8322e', SURFACE = '#b5523b';

// Seat colors by venue: two colors that alternate by section, or a mosaic of them.
// From photographs for Hayward, Icahn, Monaco, Letzigrund, Stanford, the Armory and New Balance; a look for each of the rest.
/** @type {Record<string, Seats>} */
const SEATS = {
  hayward: { c: ['#2f7a3c', '#27692f'] },
  drake: { c: ['#2d4c7a', '#3a5c8e'] },
  hilmer: { c: ['#545b63', '#646b73'] },
  franklinfield: { c: ['#6e2a31', '#2d466e'], mosaic: true },
  myers: { c: ['#8a4a22', '#9c5a2c'] },
  stanford: { c: ['#c9b48f', '#bda780'] },
  arcadia: { c: ['#b9bec4', '#a7aeb5'] },
  icahn: { c: ['#2456a8', '#2c63ba'] },
  bislett: { c: ['#4f565e', '#5e666f'] },
  louis2: { c: ['#e0b81e', '#d2a715'] },
  letzigrund: { c: ['#8e4030', '#7c382b'] },
  armory: { c: ['#2257a8', '#1c4a92'] },
  bu: { c: ['#7a2228', '#3b3e45'] },
  tyson: { c: ['#6d1d2b', '#7d2433'] },
  abq: { c: ['#2f4f7a', '#3f4a56'] },
  tracknb: { c: ['#8f9498', '#b3272d'], mosaic: true },
};
const SEAT_SETS = [['#2f4f6f', '#3a5f82'], ['#33483a', '#41594a'], ['#6a2a31', '#7c343b'], ['#4a5058', '#5a616a']];
/** @param {{ id: string }} course @returns {Seats} */
export function seatsFor(course) {
  return SEATS[course.id] ?? { c: SEAT_SETS[hashStr(course.id || 'x') % SEAT_SETS.length] };
}

/**
 * How full the stands are at lap position p: fullest along the home straight and the finish,
 * thinner around the far side; a small meet is thinner everywhere.
 * @param {SceneCourse} course @param {number} p
 */
export function crowdAt(course, p) {
  const g = ovalOf(course), L = g.lap;
  p = ((p % L) + L) % L;
  const home0 = L - g.str;
  const dHome = p >= home0 || p < 12 ? 0 : Math.min(p - 12, home0 - p);
  const near = clamp(1 - dHome / 45, 0, 1);
  const big = clamp(course.theme.crowd / 2.2, 0.35, 1);
  return clamp(big * (0.5 + 0.5 * near), 0.15, 1);
}
/**
 * The far side's crowd as seen from the side camera thins away from the finish. @param {SceneCourse} course
 * @param {number} p
 */
export const thinAt = (course, p) => 1 - crowdAt(course, p);

// ------------------------------------------------------------------ stands, painted
/**
 * How to paint a stand: the rectangle, pixels a meter, rows, seat colors, section width
 * (meters), whether there are stairs, how full it is (density) and how many leave with the
 * thin overlay (drop), a concourse row (as a share of the rows), the roof's shadow and the
 * indoor gloom (as shares of the height and its darkness).
 * @typedef {{ x0: number, y0: number, w: number, h: number, pxm: number, rows: number, seed: number,
 *   seat?: string[], mosaic?: boolean, section?: number, aisle?: boolean, riser?: string, walk?: string,
 *   stair?: string, concourse?: number, density?: number, drop?: number, shadow?: number,
 *   gloom?: number }} StandPaint
 */
/**
 * What paintStand works out once: row height, section width, aisle width, seat width and the
 * concourse row; secOf gives the section a pixel is in.
 * @typedef {StandPaint & { rh: number, secW: number, aw: number, seatW: number, conc: number,
 *   seats: string[], riserC: string, secOf: (px: number) => number }} StandGeom
 */

/**
 * One stand's seating seen face on: rows from the back (top) to the front (bottom), seat backs
 * colored by section, the crowd, stairs between sections, vomitories under a concourse, and the
 * roof's shadow over the upper rows. `ov`, if given, gets the seats some of those people sit in,
 * drawn empty: laid over the full crowd it thins it out.
 * @param {CanvasRenderingContext2D} x @param {StandPaint} o @param {CanvasRenderingContext2D | null} [ov]
 */
export function paintStand(x, o, ov = null) {
  const R = new RNG(o.seed | 0), G = standGeom(o), { x0, y0, w, h, rows, rh, secW, aw, conc } = G;
  boxes(x, G.riserC, [x0, y0, w, h]);
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * rh;
    if (r === conc) {
      boxes(x, o.walk ?? '#8d949b', [x0, y, w, rh]);
      boxes(x, 'rgba(0,0,0,0.3)', [x0, y + rh * 0.78, w, rh * 0.22]);
      continue;
    }
    seatRow(x, G, r);
    crowdRow(x, ov, G, [R, r]);
  }
  if (aw) { // stairs between the sections, with a handrail down the middle
    for (let sx = x0; sx < x0 + w; sx += secW) {
      boxes(x, o.stair ?? '#7f868d', [sx, y0, aw, h]);
      x.fillStyle = 'rgba(0,0,0,0.22)';
      for (let r = 0; r < rows; r++) x.fillRect(sx, y0 + r * rh + rh * 0.8, aw, Math.max(0.6, rh * 0.2));
      if (aw > 3) boxes(x, 'rgba(235,238,240,0.7)', [sx + aw / 2 - 0.4, y0, 0.8, h]);
    }
  }
  if (conc > 0) { // vomitories: tunnel mouths under the concourse
    for (let sx = x0; sx < x0 + w; sx += secW) {
      const cx = sx + secW * 0.55, vw = 2.8 * o.pxm, vy = y0 + (conc + 1) * rh, vh = rh * 3;
      boxes(x, '#16191d', [cx - vw / 2, vy, vw, vh]);
      boxes(x, 'rgba(220,224,228,0.6)', [cx - vw / 2 - 1, vy, 1, vh], [cx + vw / 2, vy, 1, vh]);
    }
  }
  for (const c of ov ? [x, ov] : [x]) standLight(c, G);
}
/** @param {StandPaint} o @returns {StandGeom} */
function standGeom(o) {
  const rows = Math.max(3, o.rows | 0), secW = Math.max(20, (o.section ?? 14) * o.pxm);
  return {
    ...o, rows, rh: o.h / rows, secW, aw: o.aisle === false ? 0 : Math.max(1.5, 1.1 * o.pxm),
    seatW: Math.max(1.2, 0.5 * o.pxm), conc: o.concourse ? Math.round(rows * o.concourse) : -9,
    seats: o.seat ?? ['#4a5058',
        '#5a616a'], riserC: o.riser ?? '#3a3f46', secOf: (px) => Math.floor((px - o.x0) / secW),
  };
}
/**
 * One row's seat backs in their section colors (a mosaic scatters the other color), and the
 * shadow of the row in front.
 * @param {CanvasRenderingContext2D} x @param {StandGeom} G @param {number} r
 */
function seatRow(x, G, r) {
  const { x0, w, rh, secW, seatW, seats } = G, y = G.y0 + r * rh;
  for (let sx = x0, si = 0; sx < x0 + w; sx += secW, si++) {
    boxes(x, seats[si % seats.length], [sx, y + rh * 0.28, Math.min(secW, x0 + w - sx), rh * 0.58]);
  }
  if (G.mosaic) {
    for (let px = x0; px < x0 + w; px += seatW) {
      if (hash(Math.round(px * 7) + r * 9173, 3) < 0.4) {
        boxes(x, seats[(G.secOf(px) + 1) % seats.length], [px, y + rh * 0.28, seatW, rh * 0.58]);
      }
    }
  }
  boxes(x, 'rgba(0,0,0,0.3)', [x0, y + rh * 0.86, w, rh * 0.14]);
}
/**
 * One row's crowd, fuller in some sections than others, none in the stairs or tunnel mouths;
 * the overlay gets the seats of those who leave when it thins.
 * @param {CanvasRenderingContext2D} x @param {CanvasRenderingContext2D | null} ov @param {StandGeom} G
 * @param {[RNG, number]} at the random stream and the row
 */
function crowdRow(x, ov, G, [R, r]) {
  const { x0, w, rh, secW, seatW, aw, conc, seats, pxm } = G, y = G.y0 + r * rh;
  const dens = G.density ?? 0.85, drop = G.drop ?? 0.55, bw = seatW * (seatW >= 7 ? 0.78 : 0.9);
  for (let px = x0 + R.range(0, seatW); px < x0 + w; px += seatW * R.range(0.92, 1.12)) {
    const u = R.next(), dr = R.next(), cs = R.next(), ck = R.next();
    const si = G.secOf(px), inSec = px - x0 - si * secW;
    const inAisle = aw && inSec < aw;
    const inVom = conc > 0 && r > conc && r <= conc + 3 && Math.abs(inSec - secW * 0.55) < 1.4 * pxm;
    if (inAisle || inVom || u > dens * (0.78 + 0.22 * hash(si + (G.seed | 0), 7))) continue;
    person(x, [px, y, bw, rh], [u, dr, cs, ck], seatW >= 7, seats);
    if (ov && dr < drop) {
      boxes(ov, G.riserC, [px - 0.3, y + rh * 0.02 - (seatW >= 7 ? rh * 0.5 : 0), bw + 0.6, rh * (seatW >= 7 ? 0.78 : 0.28)]);
      boxes(ov, G.mosaic ? seats[0] : seats[si % seats.length], [px - 0.3, y + rh * 0.28, bw + 0.6, rh * 0.6]);
    }
  }
}
/** what someone wears, a third in the home colors and all of it less loud than a shirt in the hand: from across a stadium @param {string} c @param {string} home @param {number} r */
const quiet = (c, home, r) => (r < 0.36 ? mix(shade(home, r < 0.18 ? 0.22 : -0.12), '#d8d4ca', r < 0.06 ? 0.7 : 0.06) : mix(c, '#4a4e57', 0.32));
/**
 * Someone in a seat at (px, y), bw wide in a row rh tall, drawn by their random draws: big
 * enough to draw, shoulders, a head, some with a cap or dark hair; else two blocks.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number, number]} at
 * @param {[number, number, number, number]} draws @param {boolean} big @param {string[]} seats
 */
function person(x, [px, y, bw, rh], [u, dr, cs, ck], big, seats) {
  const shirt = quiet(SHIRTS[Math.floor(cs * SHIRTS.length)], seats[0], cs * 97 % 1), skin = SKIN[Math.floor(ck * SKIN.length)];
  if (!big) {
    boxes(x, shirt, [px, y + rh * 0.32, bw, rh * 0.56]);
    boxes(x, skin, [px + bw * 0.2, y + rh * 0.04, bw * 0.6, rh * 0.3]);
    return;
  }
  // (taller than the row, over the knees of whoever sits behind; lit from the left, a dark gap to the next, legs in front)
  const up = -rh * (0.22 + 0.2 * (u * 13 % 1)), lean = (dr * 7 % 1 - 0.5) * bw * 0.16, cx = px + bw / 2 + lean, hw = Math.min(bw * 0.3, rh * 0.2), hy = y + rh * 0.12 + up;
  boxes(x, 'rgba(10,12,18,0.5)', [px + bw * 0.86, y + rh * 0.3 + up, bw * 0.3, rh * 0.62 - up]);
  boxes(x, shirt, [px, y + rh * 0.42 + up, bw, rh * 0.42 - up], [px + bw * 0.12, y + rh * 0.34 + up, bw * 0.76, rh * 0.1]);
  boxes(x, shade(shirt, 0.2), [px, y + rh * 0.42 + up, bw * 0.26, rh * 0.36 - up]); boxes(x, shade(shirt, -0.28), [px + bw * 0.72, y + rh * 0.42 + up, bw * 0.28, rh * 0.42 - up]);
  boxes(x, dr * 11 % 1 < 0.6 ? '#23262e' : '#4a5a74', [px + bw * 0.08, y + rh * 0.8, bw * 0.84, rh * 0.2]);
  if (cs * 31 % 1 < 0.22) boxes(x, skin, [px + bw * 0.16, y + rh * 0.62, bw * 0.68, rh * 0.12]); // (hands in the lap)
  boxes(x, skin, [cx - hw, hy - hw, hw * 2, hw * 2.2]); boxes(x, shade(skin, -0.22), [cx + hw * 0.4, hy - hw, hw * 0.6, hw * 2.2]);
  boxes(x, dr > 0.8 ? SHIRTS[Math.floor(u * 97) % SHIRTS.length] : ['#2a2420', '#4a3020', '#1a1816', '#8a6238', '#6b6660'][Math.floor(ck * 53 % 1 * 5)], [cx - hw * 1.08, hy - hw * 1.3, hw * 2.16, hw * 0.95]);
}
/**
 * The roof's shadow (a hard-edged band over the upper rows) and, indoors, the gloom of the back
 * rows: painted only over what is already there.
 * @param {CanvasRenderingContext2D} c @param {StandGeom} G
 */
function standLight(c, G) {
  const { x0, y0, w, h, rh, shadow, gloom } = G;
  if (shadow) {
    c.save(); c.globalCompositeOperation = 'source-atop';
    const sy = y0 + h * shadow;
    boxes(c, 'rgba(8,12,20,0.38)', [x0, y0, w, sy - y0]);
    const g = c.createLinearGradient(0, sy, 0, sy + Math.max(2, rh * 1.5));
    g.addColorStop(0, 'rgba(8,12,20,0.38)'); g.addColorStop(1, 'rgba(8,12,20,0)');
    boxes(c, g, [x0, sy, w, Math.max(2, rh * 1.5)]);
    c.restore();
  }
  if (gloom) {
    c.save(); c.globalCompositeOperation = 'source-atop';
    const g = c.createLinearGradient(0, y0, 0, y0 + h);
    g.addColorStop(0, `rgba(6,8,12,${gloom})`); g.addColorStop(1, 'rgba(6,8,12,0)');
    boxes(c, g, [x0, y0, w, h]);
    c.restore();
  }
}

/** What is along the track where it isn't boards: a metal rail with glass under it, or cloth or a wall of one color. @param {CanvasRenderingContext2D} x @param {string} front
 * @param {[number, number]} size of what is painted @param {number} pxm pixels a meter along it */
export function paintFront(x, front, [W, H], pxm) {
  x.save(); x.scale(1, H / 48);
  const post = 1.5 * pxm;
  if (front === 'tube') { // (bare gray pipe)
    x.clearRect(0, 0, W, 48);
    for (let m = 0; m < W; m += pxm * 1.25) { x.fillStyle = '#8f969b'; x.fillRect(m, 1, 1.7, 47); x.fillStyle = '#b9bfc3'; x.fillRect(m, 1, 0.7, 47); }
    for (const y of [0, 21]) { x.fillStyle = '#b4babe'; x.fillRect(0, y, W, 2.6); x.fillStyle = '#7c8388'; x.fillRect(0, y + 2, W, 0.9); }
    x.restore(); return;
  }
  if (front === 'smoked') { // (dark glass on a wall)
    x.clearRect(0, 0, W, 48);
    x.fillStyle = 'rgba(52,64,70,.78)'; x.fillRect(0, 3, W, 45);
    for (let m = 0; m < W; m += post) { x.fillStyle = 'rgba(150,170,178,.35)'; x.fillRect(m + 4, 6, 7, 40); x.fillStyle = '#20272b'; x.fillRect(m, 2, 1.4, 46); }
    x.fillStyle = '#d5d9db'; x.fillRect(0, 0, W, 3); x.fillStyle = '#8c9498'; x.fillRect(0, 3, W, 1);
    x.restore(); return;
  }
  if (front !== 'rail') {
    x.fillStyle = front; x.fillRect(0, 0, W, 48);
    for (let m = 0; m < W; m += post * 1.6667) { x.fillStyle = shade(front, -0.3); x.fillRect(m, 0, 1.5, 48); x.fillStyle = shade(front, 0.14); x.fillRect(m + 1.5, 0, 1.5, 48); }
    x.fillStyle = shade(front, 0.25); x.fillRect(0, 0, W, 3); x.fillStyle = shade(front, -0.3); x.fillRect(0, 43, W, 5);
    x.restore(); return;
  }
  x.clearRect(0, 0, W, 48);
  x.fillStyle = 'rgba(178,200,206,.34)'; x.fillRect(0, 8, W, 30);
  x.fillStyle = '#d9dcdd'; x.fillRect(0, 38, W, 10); x.fillStyle = '#9ea4a7'; x.fillRect(0, 46, W, 2);
  for (let m = 0; m < W; m += post) { x.fillStyle = '#c3c8cb'; x.fillRect(m, 2, 2.6, 38); x.fillStyle = '#7e868b'; x.fillRect(m + 2.6, 4, 1, 36); }
  x.fillStyle = '#e4e7e8'; x.fillRect(0, 0, W, 3.4); x.fillStyle = '#8c9498'; x.fillRect(0, 3.4, W, 1.2); x.fillStyle = '#c3c8cb'; x.fillRect(0, 18, W, 1.8);
  x.restore();
}
/**
 * Advertising boards along the edge of the track: panels of color with a wordmark.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number, number]} rect x0, y0, w, h
 * @param {{ pxm: number, seed: number, hz?: (col: string) => string, boardM?: number }} o
 *   hz: the haze over a color; boardM: meters a board
 */
export function paintAds(x, [x0, y0, w, h], { pxm, seed, hz = (c) => c, boardM = 6 }) {
  const R = new RNG(seed | 0);
  const cols = adCols(seed);
  let px = x0, i = Math.floor(R.range(0, cols.length));
  x.save(); x.beginPath(); x.rect(x0, y0, w, h); x.clip();
  for (let n = 0; px < x0 + w; n++) {
    const bw = Math.max(30, boardM * pxm * R.range(0.85, 1.2) * (n % 4 === 3 ? 2.1 : 1));
    if (n % 4 === 1 || n % 4 === 3) { // (every other one Racecast's: its logo, then its address)
      racecastBoard(x, [px, y0, bw - 1, h], n % 4 === 1, hz); boxes(x, 'rgba(0,0,0,0.35)', [px + bw - 1, y0, 1, h]);
      px += bw; continue;
    }
    const col = cols[i % cols.length], light = col === '#f2f2f2' || col === '#f2c230';
    boxes(x, hz(col), [px, y0, bw - 1, h]);
    boxes(x, 'rgba(0,0,0,0.35)', [px + bw - 1, y0, 1, h]);
    boxes(x, 'rgba(255,255,255,0.14)', [px, y0, bw - 1, Math.max(1, h * 0.12)]);
    const word = WORDS[Math.floor(R.range(0, WORDS.length))];
    if (h >= 6) adWord(x, [px, y0, bw, h], word, () => {
      if (light) return '#16243b';
      return R.next() < 0.25 ? '#f2c230' : '#ffffff';
    }, hz);
    else boxes(x, hz(light ? '#16243b' : '#ffffff'), [px + bw * 0.25, y0 + h * 0.4, bw * 0.5, Math.max(1, h * 0.22)]);
    px += bw; i += 1;
  }
  x.restore();
}
/**
 * A board's wordmark, as big as fits; on a long board drawn wider, up to a little over twice
 * its width.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number, number]} board
 * @param {string} word @param {() => string} ink @param {(col: string) => string} hz
 */
function adWord(x, [px, y0, bw, h], word, ink, hz) {
  let fs = h * 0.8;
  x.font = `800 ${fs}px "Barlow Condensed", sans-serif`;
  const tw = x.measureText(word).width;
  if (tw > bw * 0.82) {
    fs *= (bw * 0.82) / tw;
    x.font = `800 ${fs}px "Barlow Condensed", sans-serif`;
  }
  x.fillStyle = hz(ink());
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const st = Math.min(2.2, Math.max(1, (bw * 0.55) / Math.min(tw, bw * 0.82)));
  x.save(); x.translate(px + bw / 2, y0 + h * 0.56); x.scale(st, 1); x.fillText(word, 0, 0); x.restore();
}

// ------------------------------------------------------------------ the oval's markings
/**
 * Painted marks by lap position for each lane. A rough copy of a real marking plan, kept simple:
 * the 400 m and 200 m starts are staggered, the 800 m break line crosses lanes 2 to 8 where the
 * back straight begins, relay changeover zones are marked by colored bars.
 * @param {SceneCourse} course @returns {Mark[]}
 */
export function trackMarks(course) {
  const g = ovalOf(course), L = g.lap, f = L / 400;
  /** @type {Mark[]} */
  const out = [];
  /** [lap position of lane 1, meters added per lane outward, color, kind, first lane] */
  /** @type {[number, number, string, MarkKind, number?][]} */
  const plan = /** @type {[number, number, string, MarkKind, number?][] | undefined} */ (course.painted) ?? (g.indoor
    ? [
      [0, 3.6 * f * 2, '#ffffff', 'line', 2], // 200 m start
      [g.bend, 0, '#2f9e4a', 'line', 2], // the break line
      [L - 10, 0, '#2f6fd6', 'bar'], [10, 0, '#2f6fd6', 'bar'], // relay zone
    ]
    : [
      [0, 7.04, '#ffffff', 'line', 2], // 400 m start, staggered (lane 1 starts on the finish line)
      [200, 3.52, '#ffffff', 'line'], // 200 m start
      [g.bend, 0, '#2f9e4a', 'line', 2], // 800 m break line
      [300 - 10, 3.52, '#f2c230', 'bar'], [300 + 20, 3.52, '#f2c230', 'bar'], // 4x100 m zones
      [390, 0, '#2f6fd6', 'bar'], [10, 0, '#2f6fd6', 'bar'], // 4x400 m zones
      [100, 3.52, '#f2c230', 'tri'],
    ]);
  for (const [p, st, col, kind, from = 1] of plan) {
    for (let k = from; k <= g.lanes; k++) out.push({ p: (((p + st * (k - 1)) % L) + L) % L, k, col, kind });
  }
  return out.sort((a, b) => a.p - b.p);
}

/** The steeplechase water jump's plan, if the venue has one. @param {SceneCourse} course @returns {WaterPlan | null} */
export function waterJump(course) {
  if (course.indoor) return null;
  // (the sim's plan types its steeple as it starts out: null)
  const plan = eventPlan(course, SC3000);
  return plan?.steeple ?? null;
}

// ------------------------------------------------------------------ light sprites
/** @type {Record<'glow' | 'pool', HTMLCanvasElement | undefined>} */
const SPRITES = { glow: undefined, pool: undefined };
/** The glow around a lamp under the hall's roof, drawn once. */
export function lampGlow() {
  return (SPRITES.glow ??= radial(64, 48, [32, 16, 1, 32], [[0, 'rgba(255,248,224,0.4)'], [1, 'rgba(255,248,224,0)']]));
}
/** A soft pool of light on the arena floor, drawn once. */
export function poolSprite() {
  return (SPRITES.pool ??= radial(128, 128, [64, 64, 0, 64], [[0, 'rgba(255,246,222,0.24)'],
    [0.5, 'rgba(255,246,222,0.1)'], [1, 'rgba(255,246,222,0)']]));
}
/**
 * A canvas filled with a radial gradient centered at (cx, cy) from radius r0 to r1.
 * @param {number} w @param {number} h @param {[number, number, number, number]} circle cx, cy, r0, r1
 * @param {[number, string][]} stops
 */
function radial(w, h, [cx, cy, r0, r1], stops) {
  const [c, x] = canvas(w, h), g = x.createRadialGradient(cx, cy, r0, cx, cy, r1);
  for (const [t, col] of stops) g.addColorStop(t, col);
  boxes(x, g, [0, 0, w, h]);
  return c;
}
