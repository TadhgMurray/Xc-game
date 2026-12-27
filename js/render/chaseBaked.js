// The behind view's backdrop, and what it paints once for a cross country course and keeps for the
// next race there (bakeCache.js): the ground textures near the camera; the sky, a gradient and a deck of clouds in
// perspective (big overhead, small and flat at the horizon) that turns with the camera; two tree
// lines in front of the backdrop, paler and bluer with distance; and broadleaf trees drawn whole,
// their crowns starting low.

import { clamp, mix, shade, rgba, RNG } from '../util.js';
import { posterizeSteps } from './pixel.js';
import { bandFill, rnd as H1 } from './pixelGround.js';
import { cachedSteps } from './bakeCache.js';
import { drive } from './ground.js';
import { angDiff } from '../sim/plan.js';
import { sunGlow, easeTo } from './skyEase.js';
import { drawSun } from './sunLight.js';
import { sunClear } from './chaseRunner.js';
import { landmarks } from './chaseProps.js';
import { skyline, drawSkyline } from './horizon.js';
import { TAU, AUTUMN, canvas as makeCanvas, linGrad, leafClumps } from './sceneryShared.js';
export { AUTUMN };

/** @typedef {import('./chaseScenery.js').ChaseScenery} Scn */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {{ c: HTMLCanvasElement, b: number[][] }} Banded a sprite, and the x extent drawn in each of its bands */
/**
 * @typedef {{ px: HTMLCanvasElement } | { lo: Banded, hi: Banded }} TreeSprite the pixel style's, or two sizes banded
 */

/** @param {number} w @param {number} h */
const canvas = (w, h) => { const [c, x] = makeCanvas(w, h); return { c, x }; };

// ------------------------------------------------------------ ground textures
export const TP = 2, TPPM = 112; // texture tiles: TP meters square at TPPM pixels a meter
const TS = TP * TPPM;
/**
 * @typedef {{ x: Ctx, R: RNG, real: boolean, wrap: (px: number, py: number, r: number, draw: (qx: number, qy: number)
 *   => void) => void }} Brush
 */
/**
 * A seamless tile: `wrap` draws a mark at each copy of a point that reaches into the tile.
 * @param {RNG} R @param {boolean} real @param {(b: Brush) => void} fn
 */
function tile(R, real, fn) {
  const { c, x } = canvas(TS, TS);
  fn({ x, R, real, wrap: (px, py, r, draw) => {
    for (const dx of [-TS, 0, TS]) for (const dy of [-TS, 0, TS]) {
      const qx = px + dx, qy = py + dy;
      if (qx >= -r && qx <= TS + r && qy >= -r && qy <= TS + r) draw(qx, qy);
    }
  } });
  return c;
}
/**
 * blades of grass standing up (in texture space +y is toward the camera) @param {Brush} B @param {string} base @param
 * {[number, number, number, number, number]} o n, len0, len1, alpha, width
 */
function blades({ x, R, wrap }, base, [n, l0, l1, alpha, w]) {
  x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = R.next() * TS, py = R.next() * TS, L = (l0 + R.next() * (l1 - l0)) * TPPM;
    const lean = (R.next() - 0.5) * L * 0.6, t = R.next();
    x.strokeStyle = rgba(mix(base, '#d8c070', 0.55), alpha);
    if (t < 0.9) x.strokeStyle = rgba(mix(base, '#f2eebf', 0.32), alpha * 0.9);
    if (t < 0.45) x.strokeStyle = rgba(shade(base, -0.38), alpha);
    x.lineWidth = w * (0.7 + R.next() * 0.6);
    wrap(px, py, L, (qx, qy) => { x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + lean, qy - L); x.stroke(); });
  }
}
/**
 * flattened dots of color @param {Brush} B @param {string[]} cols @param {[number, number, number, number?]} o n, r0,
 * r1, flat
 */
function dots({ x, R, wrap }, cols, [n, r0, r1, flat = 0.7]) {
  for (let i = 0; i < n; i++) {
    const px = R.next() * TS, py = R.next() * TS, r = (r0 + R.next() * (r1 - r0)) * TPPM, a = R.next() * Math.PI;
    x.fillStyle = cols[Math.floor(R.next() * cols.length)];
    wrap(px, py, r, (qx, qy) => { x.beginPath(); x.ellipse(qx, qy, r, r * flat, a, 0, TAU); x.fill(); });
  }
}
/** clumps of clover leaves @param {Brush} B @param {string} base @param {number} n */
function clover({ x, R, real, wrap }, base, n) {
  for (let i = 0; i < n; i++) {
    const px = R.next() * TS, py = R.next() * TS, k = 3 + Math.floor(R.next() * 6);
    const col = rgba(mix(base, '#2e6b3a', 0.35), real ? 0.55 : 0.7), hi = rgba(mix(base, '#b9d38a', 0.3), 0.5);
    wrap(px, py, 14, (qx, qy) => {
      for (let j = 0; j < k; j++) {
        const ox = (H1(i * 9 + j, 5) - 0.5) * 18, oy = (H1(i * 9 + j, 6) - 0.5) * 10;
        x.fillStyle = col; x.beginPath(); x.arc(qx + ox, qy + oy, 2.4, 0, TAU); x.fill();
        x.fillStyle = hi; x.beginPath(); x.arc(qx + ox - 0.6, qy + oy - 0.8, 1, 0, TAU); x.fill();
      }
    });
  }
}
/**
 * fallen leaves (with a vein in the real style) @param {Brush} B @param {number} n @param {string[]} cols @param
 * {number} size
 */
function leaves({ x, R, real, wrap }, n, cols, size) {
  for (let i = 0; i < n; i++) {
    const px = R.next() * TS, py = R.next() * TS, r = size * (0.7 + R.next() * 0.6) * TPPM, a = R.next() * Math.PI;
    const col = cols[Math.floor(R.next() * cols.length)];
    wrap(px, py, r, (qx, qy) => {
      x.fillStyle = col; x.beginPath(); x.ellipse(qx, qy, r, r * 0.55, a, 0, TAU); x.fill();
      if (!real) return;
      x.strokeStyle = 'rgba(40,25,10,0.25)'; x.lineWidth = 0.8;
      x.beginPath(); x.moveTo(qx - Math.cos(a) * r, qy - Math.sin(a) * r);
      x.lineTo(qx + Math.cos(a) * r, qy + Math.sin(a) * r); x.stroke();
    });
  }
}
/**
 * soft patches a few centimeters to a few decimeters across @param {Brush} B @param {string[]} cols @param {[number,
 * number, number]} o n, r0, r1
 */
function mottle({ x, R, real, wrap }, cols, [n, r0, r1]) {
  for (let i = 0; i < n; i++) {
    const px = R.next() * TS, py = R.next() * TS, r = (r0 + R.next() * (r1 - r0)) * TPPM;
    const col = cols[Math.floor(R.next() * cols.length)], a = R.next() * Math.PI;
    wrap(px, py, r * 1.3, (qx, qy) => {
      x.fillStyle = col;
      if (real) { const g =
          x.createRadialGradient(qx, qy, r * 0.2, qx, qy, r); g.addColorStop(0, col); g.addColorStop(1,
          rgba('#000000', 0)); x.fillStyle = g; }
      x.beginPath(); x.ellipse(qx, qy, r * 1.3, r * 0.8, a, 0, TAU); x.fill();
    });
  }
}
/**
 * Short strokes lying flat at random angles: pine needles (angle drawn first, length in pixels)
 * or trampled blades (length in meters, then angle and a shade).
 * @param {Brush} B @param {number} n @param {(i: number, t: number) => string} col
 * @param {[boolean, number, number, number, number]} o needles, len0, len span, flat, width
 */
function strands({ x, R, wrap }, n, col, [needles, l0, dl, flat, w]) {
  x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = R.next() * TS, py = R.next() * TS, a0 = needles ? R.next() * Math.PI : 0;
    const L = needles ? l0 + R.next() * dl : (l0 + R.next() * dl) * TPPM, a = needles ? a0 : R.next() * Math.PI;
    x.strokeStyle = col(i, needles ? 0 : R.next()); x.lineWidth = w;
    wrap(px, py, L, (qx, qy) =>
        { x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(a) * L, qy + Math.sin(a) * L * flat); x.stroke(); });
  }
}
/** what lies on the woods floor @param {import('./chase.js').Theme} th */
const litterOf = (th) => {
  if (th.trees === 'conifer') return ['#6b4a2c', '#7d5a36', '#4f3a26', '#8a6a3e'];
  return th.trees === 'autumn' || th.leaves ? [...AUTUMN, '#7a5230', '#5e4026'] :
      ['#6b4a2c', '#8a6238', '#5a3f28', '#9a7444'];
};

/** the ground detail tiles, all at once (or tileSteps) @param {import('./chase.js').Theme} th @param {boolean} real
 * @param {number} seed @returns {Record<string, HTMLCanvasElement>} */
export const makeTiles = (th, real, seed) => drive(tileSteps(th, real, seed));
/**
 * Ground detail tiles, drawn over a flat base of about the same color (so they can fade out with
 * distance without changing the color of the ground).
 * A tile a step, handed over as it is made.
 * @param {import('./chase.js').Theme} th @param {boolean} real @param {number} seed
 * @returns {Generator<HTMLCanvasElement, Record<string, HTMLCanvasElement>>}
 */
export function* tileSteps(th, real, seed) {
  const R = new RNG(seed), litter = litterOf(th), wood = mix(th.rough, '#2c3a22', 0.45);
  const mud = mix(th.dirt, '#3e2b1d', 0.5), g = th.grass;
  /** @param {(b: Brush) => void} fn @returns {Generator<HTMLCanvasElement, HTMLCanvasElement>} */
  const T = function* (fn) { const c = tile(R, real, fn); yield c; return c; };
  /** @param {number} a @param {number} b */
  const by = (a, b) => (real ? a : b);
  const r = th.rough;
  return {
    verge: yield* T((B) => { // the field: patches of paler and darker grass, clover, bare spots, blades
      mottle(B, [rgba(mix(r, '#d4cf78', 0.4), by(0.4, 0.32)), rgba(shade(r, -0.22), by(0.4, 0.3)),
          rgba(mix(r, '#3d6b34', 0.3), 0.35)], [by(34, 20), 0.08, 0.26]);
      dots(B, [rgba(mix(r, th.dirt, 0.6), by(0.45, 0.5))], [by(16, 8), 0.02, 0.06, 0.6]);
      clover(B, r, by(14, 9));
      blades(B, r, real ? [1100, 0.035, 0.11, 0.45, 1.3] : [300, 0.05, 0.12, 0.75, 2.2]);
    }),
    litter: yield* T((B) => { // the woods floor: leaf litter (or needles) on dark earth and moss
      dots(B, [rgba(shade(th.dirt, -0.25), 0.45), rgba(mix(wood, '#5a7a3a', 0.3), 0.35)], [40, 0.04, 0.1, 0.6]);
      if (th.trees === 'conifer') strands(B, 900, (i) => rgba(litter[i % litter.length], 0.8), [true, 4, 6, 0.6, 1.1]);
      else leaves(B, by(380, 160), litter.map((c) => rgba(c, by(0.85, 0.95))), by(0.035, 0.05));
      blades(B, wood, [by(200, 60), 0.03, 0.08, 0.4, 1.2]);
    }),
    trample: yield* T((B) => { // the racing line through grass: blades laid flat along it, paler, some bare earth
      mottle(B, [rgba(mix(g, '#e6dca0', 0.45), 0.42), rgba(mix(g, th.dirt, 0.55), 0.4), rgba(shade(g, -0.2), 0.32)],
          [by(36, 22), 0.06, 0.22]);
      dots(B, [rgba(mix(g, th.dirt, 0.7), 0.45)], [by(40, 18), 0.015, 0.05, 0.6]);
      strands(B, by(650, 200), (_, t) => (t < 0.4 ? rgba(shade(g, -0.3), 0.5) : rgba(mix(g, '#ece6b4', 0.45), 0.5)),
          [false, 0.03, 0.07, 0.5, by(1.2, 1.8)]);
      blades(B, g, [by(260, 80), 0.02, 0.05, 0.4, 1.1]);
    }),
    dirt: yield* T((B) => { // a packed earth trail: grit and small stones
      dots(B, [rgba(shade(th.dirt, -0.3), 0.4), rgba(mix(th.dirt, '#fff4dc', 0.35), 0.35)],
          [by(900, 300), 0.004, 0.014, 0.8]);
      stones(B, th.dirt, by(40, 18));
      if (th.leaves) leaves(B, by(30, 14), litter.map((c) => rgba(c, 0.75)), 0.03);
    }),
    mud: yield* T((B) => { // churned mud: dark clods, prints pressed in, wet shine
      dots(B, [rgba(shade(mud, -0.4), 0.45), rgba(mix(mud, '#a08868', 0.3), 0.3)], [by(260, 110), 0.015, 0.06, 0.55]);
      prints(B, mud);
      shine(B, mix(th.sky[1], '#ffffff', 0.3), by(30, 16));
    }),
    grit: yield* T((B) => dots(B, ['rgba(40,40,40,0.25)', 'rgba(255,255,255,0.25)'], [by(1400, 400), 0.004, 0.012, 0.9])),
  };
}
/** small stones, each with its shadow @param {Brush} B @param {string} b @param {number} n */
function stones({ x, R, wrap }, b, n) {
  for (let i = 0; i < n; i++) {
    const px = R.next() * TS, py = R.next() * TS, r = (0.012 + R.next() * 0.025) * TPPM;
    wrap(px, py, r + 2, (qx, qy) => {
      x.fillStyle = rgba(shade(b, -0.45), 0.4); x.beginPath(); x.ellipse(qx + 0.8, qy + 1.2, r, r * 0.65, 0, 0, TAU);
      x.fill();
      x.fillStyle = mix(b, '#e8e0cc', 0.45); x.beginPath(); x.ellipse(qx, qy, r, r * 0.65, 0, 0, TAU); x.fill();
    });
  }
}
/** footprints pressed into mud @param {Brush} B @param {string} b */
function prints({ x, R, wrap }, b) {
  for (let i = 0; i < 22; i++) {
    const px = R.next() * TS, py = R.next() * TS, a = (R.next() - 0.5) * 0.6;
    wrap(px, py, 20, (qx, qy) => {
      x.fillStyle = rgba(shade(b, -0.5), 0.45); x.beginPath(); x.ellipse(qx, qy, 6, 13, a, 0, TAU); x.fill();
      x.strokeStyle = rgba(mix(b, '#c8b090', 0.35), 0.35); x.lineWidth = 1.2;
      x.beginPath(); x.ellipse(qx - 0.5, qy - 1, 6.5, 13.5, a, Math.PI * 0.9, Math.PI * 1.9); x.stroke();
    });
  }
}
/** the sky caught in wet smears @param {Brush} B @param {string} sky @param {number} n */
function shine({ x, R, real, wrap }, sky, n) {
  for (let i = 0; i < n; i++) {
    const px = R.next() * TS, py = R.next() * TS, w = 6 + R.next() * 18;
    wrap(px, py, w, (qx, qy) => {
      x.fillStyle = rgba(sky, real ? 0.28 : 0.35);
      x.beginPath(); x.ellipse(qx, qy, w, 1.6 + R.next() * 1.5, (R.next() - 0.5) * 0.3, 0, TAU); x.fill();
    });
  }
}

/** how foggy it is (0..1) @param {Scn} scn */
const fogOf = (scn) => scn.wxs?.fog ?? (scn.sc.course.weather === 'fog' ? 1 : 0);

/** the sky's middle color, between its blue and its pale foot @param {{ sky: string[] }} th */
export const skyMid = (th) => mix(mix(th.sky[0], '#ffffff', 0.4), th.sky[1], 0.3);
/**
 * The sky: a gradient (in flat steps in the pixel style), then the cloud panorama, darkened in rain.
 * @param {Scn} scn @param {Ctx} ctx @param {number} W @param {number} Hv @param {number} horizon
 */
export function sky(scn, ctx, W, Hv, horizon) {
  // tools/inspect.cjs: the whole picture one color no scenery has before anything is drawn, so wherever it still
  // shows below the horizon afterward the land has a hole in it
  if (/** @type {any} */ (globalThis).__inspect?.sky) { ctx.fillStyle = '#ff00ff'; ctx.fillRect(-W, -Hv, 3 * W, 3 * Hv); return; }
  const cv = scn.cv, th = scn.th, F = cv.F, sc = scn.sc, dark = scn.wxs?.dark ?? 0, fogK = fogOf(scn);
  // (the middle of the sky the blue paled with white, then warmed: straight from the blue to the cream it went
  // through a gray lavender, a band of it across the sky)
  const g = ctx.createLinearGradient(0, horizon - Hv * 0.75, 0, horizon), mid = skyMid(th);
  const top = mix(th.sky[0], '#3c4a5c', 0.12 + dark * 0.4), low = mix(mix(th.sky[1], th.sky[0], 0.18), '#ffffff', 0.08);
  /** @type {[number, string][]} */
  const stops = [[0, mix(top, '#8a9098', fogK * 0.6)], [0.62, mix(mid, '#9aa0a6', dark * 0.35 + fogK * 0.5)],
      [1, mix(low, '#c8ccd0', dark * 0.3)]];
  // (a low sun's sky under cloud: gray, not the blue that comes out right only with the sun's own light on it)
  const cloud = sc.light.hour === 'morning' || sc.light.hour === 'evening' ? 0.75 * (1 - sc.sun.clear) : 0;
  if (cloud > 0) for (const [i, col] of ['#a3a8ae', '#b4b7ba', '#c6c6c4'].entries()) stops[i][1] = mix(stops[i][1], col, cloud);
  for (const [t, col] of stops) g.addColorStop(t, col);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));
  // (in many narrow bands: in nine, the palest, cream at the horizon, stood as one wide stripe over the hills)
  if (sc.pixel) {
    bandFill(ctx, stops, horizon - Hv * 0.75, horizon, W, 18, 0, Math.max(0, horizon + 2), sc.dpr);
    // (each band's color kept by the palette pass: snapped to the scene's palette the eighteen came out as two, a
    // blue-gray sky over a hard-edged cream stripe)
    const q = /** @type {any} */ (sc).quant;
    if (q) for (let k = 0; k <= 18; k++) {
      const t = k / 18; let i = 0;
      while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
      const c = mix(stops[i][1], stops[i + 1][1], clamp((t - stops[i][0]) / Math.max(1e-6, stops[i + 1][0] - stops[i][0]), 0, 1));
      q.keep(parseInt(c.slice(1, 7), 16));
    }
  }
  if (fogK > 0.6) return;
  const P = skyPano(scn, F, Hv), r = P.q, pw = P.c.width / r, ph = P.c.height / r;
  // (and the clouds' own colors: snapped to the palette, white clouds came out as dull blue-gray bars)
  const qk = /** @type {any} */ (sc).quant;
  if (sc.pixel && qk && /** @type {any} */ (P).kept !== qk.era) {
    /** @type {any} */ (P).kept = qk.era;
    const d = /** @type {CanvasRenderingContext2D} */ (P.c.getContext('2d', { willReadFrequently: true })).getImageData(0, 0, P.c.width, P.c.height).data;
    const seen = new Set();
    for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 8) seen.add((d[k] << 16) | (d[k + 1] << 8) | d[k + 2]);
    if (seen.size < 4000) for (const c of seen) qk.keep(c);
  }
  const x0 = ((((cv.cx + cv.yaw * F + sc.time * 3) % pw) + pw) % pw) - pw, y = Math.round((horizon + 2 - ph) * r) / r;
  // it turns, and drifts slowly
  ctx.globalAlpha = 1 - fogK * 0.8;
  for (let x = x0; x < W; x += pw) if (x + pw > 0) ctx.drawImage(P.c, Math.round(x * r) / r, y, pw, ph);
  ctx.globalAlpha = 1;
  if (dark > 0.02) { ctx.fillStyle = rgba('#4a525c', dark * 0.45); ctx.fillRect(0, 0, W, Math.max(0, horizon + 2)); }
}
/**
 * The cloud panorama for a lens F and a picture Hv high: painted at reduced resolution (soft anyway),
 * then scaled once to screen pixels, so each frame is a plain copy at whole pixels.
 * @param {Scn} scn @param {number} F @param {number} Hv
 */
export function skyPano(scn, F, Hv) {
  const key = `${Math.round(F)}:${Math.round(Hv)}`, P = scn.pano;
  if (scn.skyKey === key && P) return P;
  if (P && standsIn(scn.skyKey, key) && !later(scn, 'sky', key, () => skyPanoSteps(scn, F, Hv))) return P;
  return drive(skyPanoSteps(scn, F, Hv));
}
/**
 * The picture's height changed in a race (the bar below it grew by a row): the sky and the tree lines for it made a few
 * milliseconds a frame, with those of the old height drawn until they're ready. All in one frame they froze the race for
 * 0.3 s, and 1.9 s on a computer four times slower. True once made (and kept: bakeCache.js).
 * @param {Scn} scn @param {'sky' | 'lines'} what @param {string} key @param {() => Generator<unknown, unknown>} make
 */
function later(scn, what, key, make) {
  const L = scn.later;
  if (L[what]?.key !== key) L[what] = { key, g: make() };
  const g = /** @type {{ g: Generator<unknown, unknown> }} */ (L[what]).g, t0 = performance.now();
  do if (g.next().done) { L[what] = undefined; return true; } while (performance.now() - t0 < 3);
  return false;
}
/** whether two sizes (F:Hv, or Hv) are near enough for the one's pictures to stand in for the other's a moment
 * @param {string | null} a @param {string} b */
function standsIn(a, b) {
  const q = b.split(':');
  return !!a && a.split(':').every((v, i) => Math.abs(+v - +q[i]) < 0.25 * +q[i]);
}
/** skyPano a piece at a time: a cloud a step (ChaseScenery.warm) @param {Scn} scn @param {number} F @param {number} Hv
 * @returns {Generator<unknown, { c: HTMLCanvasElement, q: number }>} */
export function* skyPanoSteps(scn, F, Hv) {
  const key = `${Math.round(F)}:${Math.round(Hv)}`;
  if (scn.skyKey === key && scn.pano) return scn.pano;
  // (not made yet: kept, under its key, only once it is)
  const pano = yield* cachedSteps(`sky|${scn.bk}|${key}`, function* () {
    const S = yield* makeSky(scn, F, Hv), r = Math.min(2, scn.sc.dpr || 1);
    yield;
    const { c, x } = canvas(Math.round((S.c.width / S.q) * r), Math.round((S.c.height / S.q) * r));
    x.drawImage(S.c, 0, 0, c.width, c.height);
    x.getImageData(0, 0, 1, 1);
    yield;
    if (scn.sc.pixel) yield* posterizeSteps(c, 5, { alpha: [0, 0.3, 0.6, 1] }); // flat clouds with stepped edges
    yield;
    veil(scn, x, c.width, c.height);
    return { c, q: r };
  });
  scn.skyKey = key;
  return (scn.pano = pano);
}
/** the clouds, one a step @param {Scn} scn @param {number} F @param {number} Hv @returns {Generator<void, { c: HTMLCanvasElement, q: number }>} */
function* makeSky(scn, F, Hv) {
  const th = scn.th, real = scn.real, wx = scn.sc.course.weather, q = real ? 0.5 : 0.75, pw = Math.round(TAU * F),
      ph = Math.round(Hv * 0.8);
  const { c, x } = canvas(Math.round(pw * q), Math.round(ph * q)), R = new RNG(scn.seed + 41);
  x.scale(q, q);
  const over = wx !== 'clear', rain = wx === 'rain' || wx === 'drizzle', haze = mix(th.sky[1], '#ffffff', 0.1);
  const lit = mix(th.sky[1], '#ffffff', over ? 0.3 : 0.65);
  // (a fair-weather cloud's base a soft gray of the sky around it: of the deep blue overhead, it was a streak of strong
  // blue under each cloud, low down in the pale sky)
  const shadow = over ? mix(th.sky[0], '#4a5058', rain ? 0.6 : 0.45) : mix(mix(th.sky[0], th.sky[1], 0.5), '#9aa2ac', 0.5);
  const tmp = canvas(1, 1);
  for (const cl of cloudsOf(R, over, pw, ph, th.clouds)) {
    yield;
    // (low ones, far off, pale with the air and not so flat: thin and dark-based they read as blue-gray bars)
    const w = cl.w, depth = cl.up / ph, hgt = w * (over ? 0.2 : 0.3) * (0.7 + 0.3 * depth), bx = w * 0.6;
    const by = hgt * 1.9;
    const cw = Math.ceil(w * 1.2 * q) + 4, ch = Math.ceil(hgt * 2.3 * q) + 4;
    tmp.c.width = cw; tmp.c.height = ch; tmp.x.setTransform(q, 0, 0, q, 0, 0);
    const air = clamp(1 - depth * 2.5, 0, 1) * 0.75;
    cloud(tmp.x, new RNG(cl.seed), { w, hgt, bx, by, over, real, lit: mix(lit, haze, air * 0.5), shadow: mix(shadow, haze, air) });
    x.globalAlpha = (over ? 0.55 : 0.75) + 0.25 * depth; // far clouds sink into the haze
    for (const dx of [-pw, 0, pw]) {
      const X = cl.u + dx - bx;
      if (X <= pw && X + w * 1.2 >= 0) x.drawImage(tmp.c, 0, 0, cw, ch, X, ph - 2 - cl.up - by + hgt * 0.04, cw / q,
          ch / q);
    }
    x.globalAlpha = 1;
    x.getImageData(0, 0, 1, 1); // (drawn as it goes: else all of them when it is first read)
  }
  return { c, q };
}
/**
 * The veil of haze over the clouds, thicker toward the horizon (overcast, a gray deck over it all), only where there
 * is cloud. Laid on after the clouds are cut to flat tones: cut with them, its fade to the horizon came out as a
 * hard-edged cream stripe across the whole sky.
 * @param {Scn} scn @param {Ctx} x @param {number} w @param {number} h
 */
function veil(scn, x, w, h) {
  const th = scn.th, over = scn.sc.course.weather !== 'clear', haze = mix(th.sky[1], '#ffffff', 0.1);
  const v = x.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, rgba(over ? mix(th.sky[0], '#b8bcc0', 0.3) : haze, over ? 0.18 : 0));
  v.addColorStop(0.75, rgba(haze, over ? 0.2 : 0.08)); v.addColorStop(1, rgba(haze, 0.55));
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = v; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'source-over';
}
/**
 * Many small, flat clouds low down (they are far off), fewer big ones overhead: where each is
 * (u around the panorama, up from the horizon), how wide, and its seed; low ones first.
 * @param {RNG} R @param {boolean} over @param {number} pw @param {number} ph
 */
function cloudsOf(R, over, pw, ph, many = 1) {
  return Array.from({ length: over ? 120 : 34 * many }, () => {
    const up = 3 + Math.pow(R.next(), over ? 1.15 : 1.5) * ph * 0.97;
    return { u: R.next() * pw, up, w: up * R.range(over ? 1.8 : 1.3, over ? 3.4 : 2.6), seed: R.int(0, 1e6) };
  }).sort((a, b) => a.up - b.up);
}
/**
 * One cloud into its own canvas: puffs, then light from above and a gray flat base.
 * @param {Ctx} t @param {RNG} r2
 * @param {{ w: number, hgt: number, bx: number, by: number, over: boolean, real: boolean, lit: string, shadow: string
 *   }} o
 */
function cloud(t, r2, { w, hgt, bx, by, over, real, lit, shadow }) {
  for (let k = 0; k < (over ? 16 : 11); k++) {
    const f = r2.range(0.04, 0.96), bump = Math.sin(f * Math.PI) ** (over ? 1.4 : 0.7);
    const r = hgt * (0.3 + bump * r2.range(0.35, 0.75)), px = bx - w / 2 + f * w, py = by - r * r2.range(0.45, 0.9);
    t.fillStyle = '#fff';
    if (real) {
      const g = t.createRadialGradient(px, py, r * 0.2, px, py, r);
      g.addColorStop(0, '#fff'); g.addColorStop(0.75, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      t.fillStyle = g;
    }
    t.beginPath(); t.arc(px, py, r, 0, TAU); t.fill();
  }
  t.globalCompositeOperation = 'source-atop';
  const g = t.createLinearGradient(0, by - hgt * 1.4, 0, by);
  g.addColorStop(0, lit); g.addColorStop(0.45, mix(lit, shadow, 0.3)); g.addColorStop(1, shadow);
  t.fillStyle = real ? g : lit; t.fillRect(0, 0, w * 1.2, hgt * 2.3);
  if (!real) { t.fillStyle = shadow; t.fillRect(0, by - hgt * 0.35, w * 1.2, hgt); }
  t.globalCompositeOperation = 'destination-out';
  // a gray deck's base fades out: cut straight, the thin streaks read as hard gray slabs
  // (and not along one straight line: faded on a level, a big one overhead still ended in a ruled gray edge)
  if (over) {
    const n = 40, sw = (w * 1.2) / n, p1 = r2.range(0, TAU), p2 = r2.range(0, TAU);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, end = Math.sin(u * Math.PI);
      const lift = hgt * (0.1 + 0.3 * (0.5 + 0.3 * Math.sin(u * 7 + p1) + 0.2 * Math.sin(u * 17 + p2)) + 0.35 * (1 - end));
      const top = by - lift - hgt * 0.4, cut = t.createLinearGradient(0, top, 0, by - lift);
      cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, '#000');
      t.fillStyle = cut; t.fillRect(i * sw - 0.5, top, sw + 1, hgt * 0.4);
      t.fillStyle = '#000'; t.fillRect(i * sw - 0.5, by - lift, sw + 1, hgt * 2);
    }
  }
  t.fillStyle = '#000'; t.fillRect(0, by - hgt * 0.04, w * 1.2, hgt * 2);
  t.globalCompositeOperation = 'source-over';
}

/**
 * Two tree lines in front of the course's backdrop: a far one, pale and blue with the air between,
 * and a nearer one with darker, more distinct crowns.
 * @param {Scn} scn @param {Ctx} ctx @param {number} W @param {number} Hv @param {number} horizon
 */
export function treeLines(scn, ctx, W, Hv, horizon) {
  const cv = scn.cv, fogK = fogOf(scn);
  lines(scn, Hv).forEach((c, i) => {
    const r = c.q, tw = c.width / r, th = c.height / r;
    // as the land turns: whatever is at the horizon moves F a radian of turn, the way the hills drawn in the
    // world do (turning has no parallax; this went the other way, so the far land spun against the hills)
    let x0 = (cv.yaw * cv.F + i * 0.37 * tw) % tw;
    if (x0 > 0) x0 -= tw;
    ctx.globalAlpha = 1 - fogK * (i ? 0.6 : 0.85);
    const y = Math.round((horizon + 2 + i - th) * r) / r; // whole device pixels: a plain copy, no filtering
    for (let x = x0; x < W; x += tw) ctx.drawImage(c, Math.round(x * r) / r, y, tw, th);
  });
  ctx.globalAlpha = 1;
}
/**
 * The far and near tree lines for a picture Hv high (made once, and kept: bakeCache.js).
 * @param {Scn} scn @param {number} Hv
 */
export function lines(scn, Hv) {
  const key = `${Math.round(Hv)}`;
  if (scn.tlKey === key && scn.tl) return scn.tl;
  // (after the sky, not both in a frame)
  if (scn.tl && standsIn(scn.tlKey, key) && (scn.later.sky || !later(scn, 'lines', key, () => bothLines(scn, Hv)))) return scn.tl;
  scn.tlKey = key;
  return (scn.tl = drive(bothLines(scn, Hv)));
}
/** @param {Scn} scn @param {number} Hv @returns {Generator<unknown, (HTMLCanvasElement & { q: number })[]>} */
function* bothLines(scn, Hv) { return [yield* lineSteps(scn, Hv, 0), yield* lineSteps(scn, Hv, 1)]; }
/** one of them, a few trees at a time (ChaseScenery.warmSteps: in one go it was half a second on a slow phone)
 * @param {Scn} scn @param {number} Hv @param {number} i 0 the far one, 1 the near
 * @returns {Generator<unknown, HTMLCanvasElement & { q: number }>} */
export function* lineSteps(scn, Hv, i) {
  return yield* cachedSteps(`tl${i}|${scn.bk}|${Math.round(Hv)}`, function* () {
    const c = yield* i ? makeTreeLine(scn, Hv * 0.075, 0.42, 67) : makeTreeLine(scn, Hv * 0.05, 0.66, 61);
    if (scn.sc.pixel) { yield; yield* posterizeSteps(c, i ? 3 : 2); }
    return c;
  });
}
/** @type {Record<string, string[]>} the greens of a far tree line, by kind of tree */
const GREENS = {
  conifer: ['#26402c', '#2e4a34', '#22382a'], bare: ['#5b5048', '#665a50', '#4f4640'],
      poplar: ['#6a6a48', '#5f5a48', '#77744e'],
  palm: ['#6b7a4a', '#7d8b6a', '#5e6c46'], eucalyptus: ['#6b7a4a', '#7d8b6a', '#5e6c46'],
};
/** @param {Scn} scn @param {number} h @param {number} haze @param {number} salt
 * @returns {Generator<unknown, HTMLCanvasElement & { q: number }>} */
function* makeTreeLine(scn, h, haze, salt) {
  const th = scn.th, k = th.trees, hz = th.sky[1], q = Math.min(2, scn.sc.dpr || 1), w = 2400, H = h * 1.6;
  const R = new RNG(scn.seed + salt);
  const { c, x } = canvas(Math.round(w * q), Math.max(1, Math.round(H * q))); // a sliver of view still makes one
  x.scale(q, q);
  const blueHaze = mix(hz, '#8fa3b8', 0.35), greens = GREENS[k] ?? ['#4f6b34', '#5d7a3a', '#3f5a2c'];
  /** @param {string} col @param {number} [t] */
  const tint = (col, t = 0) => mix(col, blueHaze, clamp(haze * (k === 'conifer' ? 0.72 : 1) + t, 0, 1)); // (dark woods show through it)
  const pal = k === 'autumn' ? [...AUTUMN, ...greens] : greens;
  x.fillStyle = tint(pal[0], 0.05); x.fillRect(0, H - h * 0.28, w, h * 0.3);
  // a solid band so the line has no gaps at its foot
  for (let px = -30, n = 1; px < w + 30; n++) {
    if (n % 6 === 0) yield;
    const r = h * R.range(0.18, 0.42), col = tint(pal[Math.floor(R.next() * pal.length)], R.range(-0.05, 0.05));
    const T = { x, R, real: scn.real, sun: scn.sc.sunDir, px, r, col, h, yb: H, salt, cy: H - h * 0.25 - r * 0.5 +
        Math.sin(px / 170 + salt) * h * 0.12 };
    farTree(T, k, 0);
    if (px < 40) farTree(T, k, w);
    if (px > w - 40) farTree(T, k, -w);
    px += r * R.range(0.7, 1.3) * (k === 'conifer' ? 0.6 : 1);
  }
  const g = x.createLinearGradient(0, H - h * 0.6, 0, H); // the haze settles at the foot of the line
  g.addColorStop(0, rgba(hz, 0)); g.addColorStop(1, rgba(hz, 0.45 * (1 - haze * 0.5)));
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, w, H);
  x.globalCompositeOperation = 'source-over';
  return Object.assign(c, { q });
}
/**
 * One tree of a far tree line, `ox` along from where it stands.
 * @param {{ x: Ctx, R: RNG, real: boolean, sun: number, px: number, r: number, col: string, h: number, yb: number, cy:
 *   number,
 *   salt: number }} T
 * @param {string} k the kind of tree @param {number} ox
 */
function farTree({ x, R, real, sun, px, r, col, h, yb, cy, salt }, k, ox) {
  const X = px + ox, foot = yb - h * 0.2;
  if (k === 'conifer') {
    // three tiers of boughs, each wider than the one over it, closing into a wood at the foot (one thin triangle each,
    // the line read as a city's towers in the haze)
    const hh = r * R.range(1.7, 2.5), wd = r * 0.95;
    x.fillStyle = col;
    for (const [top, bot, w] of [[1, 0.55, 0.5], [0.78, 0.28, 0.78], [0.5, 0, 1]]) {
      x.beginPath(); x.moveTo(X - wd * w, foot - hh * bot); x.lineTo(X, foot - hh * top); x.lineTo(X + wd * w, foot - hh * bot); x.fill();
    }
    x.fillRect(X - wd, foot - 1, wd * 2, h);
    if (real) { x.fillStyle = rgba('#ffffff', 0.06); x.beginPath(); x.moveTo(X, foot - hh); x.lineTo(X + wd * sun, foot); x.lineTo(X, foot); x.fill(); }
  } else if (k === 'bare' || k === 'poplar') {
    const tall = k === 'poplar' ? 2.6 : 1.4;
    x.fillStyle = rgba(col, 0.5); x.beginPath();
    x.ellipse(X, cy - r * (tall - 1) * 0.6, r * (k === 'poplar' ? 0.45 : 1.1), r * tall * 0.75, 0, 0, TAU); x.fill();
    x.strokeStyle = rgba(col, 0.8); x.lineWidth = 0.8;
    for (let j = 0; j < 5; j++) {
      x.beginPath(); x.moveTo(X, foot);
      x.quadraticCurveTo(X + R.range(-0.4, 0.4) * r, cy, X + R.range(-1, 1) * r * (k === 'poplar' ? 0.4 : 1), cy - r *
          tall * R.range(0.5, 1.1));
      x.stroke();
    }
  } else if (real) { // a crown of small leaf clumps, lit on top and on the sun's side
    const r3 = new RNG(Math.floor(px * 7) + salt);
    x.fillStyle = shade(col, -0.12); x.beginPath(); x.arc(X, cy + r * 0.1, r * 0.85, 0, TAU); x.fill();
    leafClumps(x, r3, { cx: X, cy, r, col, sun: sun || 1, n: 26, rx: 1.1, base: -0.2, w0: 0.16, w1: 0.28, h0: 0.12, h1: 0.2 });
  } else {
    x.fillStyle = col; x.beginPath(); x.arc(X, cy, r, 0, TAU); x.fill();
    x.fillStyle = shade(col, 0.1); x.beginPath(); x.arc(X - r * 0.2, cy - r * 0.25, r * 0.5, 0, TAU); x.fill();
  }
}

// ------------------------------------------------------------ trees
/**
 * Broadleaf trees (fall and eucalyptus) drawn whole, with the crown starting low, as trees beside
 * a course do; other kinds come from the scene. Two sizes each, and each split into bands so the
 * empty canvas around the trunk isn't drawn. The pixel style: the scene's pixel trees.
 * @param {Scn} scn @param {import('../sim/types.js').TreeKind[]} kinds @returns {Record<string, TreeSprite[]>}
 */
export function treeSprites(scn, kinds) { return drive(treeSpriteSteps(scn, kinds)); }
/** treeSprites, a tree at a time (Chase.buildSteps) @param {Scn} scn @param {import('../sim/types.js').TreeKind[]} kinds
 * @returns {Generator<unknown, Record<string, TreeSprite[]>>} */
export function* treeSpriteSteps(scn, kinds) {
  const sc = scn.sc;
  return yield* cachedSteps(`trees|${scn.bk}|${kinds.join(',')}`, function* () {
    /** @type {Record<string, TreeSprite[]>} */ const out = {};
    for (const kd of kinds) {
      const all = (out[kd] = /** @type {TreeSprite[]} */ ([]));
      for (let i = 0; i < 6; i++) {
        if (sc.pixel) all.push({ px: sc.makeTree(kd, new RNG(sc.seed + i * 17 + 5), 120) });
        else {
          /** @param {number} hPx */
          const mk = (hPx) =>
              (kd === 'autumn' || kd === 'eucalyptus' ? makeTree(scn, kd, new RNG(sc.seed + i * 17 + 5), hPx) :
              sc.makeTree(kd, new RNG(sc.seed + i * 17), hPx));
          const lo = bands(mk(240));
          yield;
          all.push({ lo, hi: bands(mk(620)) });
        }
        yield;
      }
    }
    return out;
  });
}
/**
 * split a sprite into horizontal bands, each with the x extent of what is drawn in it @param {HTMLCanvasElement} c
 * @returns {Banded}
 */
function bands(c, n = 12) {
  const w = c.width, h = c.height, d = c.getContext('2d')?.getImageData(0, 0, w, h).data ??
      new Uint8ClampedArray(w * h * 4), b = [];
  for (let i = 0; i < n; i++) {
    const y0 = Math.floor((i * h) / n), y1 = Math.floor(((i + 1) * h) / n);
    let lo = w, hi = -1;
    for (let y = y0; y < y1; y++) {
      const row = y * w;
      for (let x = 0; x < lo; x++) if (d[(row + x) * 4 + 3] > 6) { lo = x; break; }
      for (let x = w - 1; x > hi; x--) if (d[(row + x) * 4 + 3] > 6) { hi = x; break; }
    }
    if (hi >= lo) b.push([y0, y1, Math.max(0, lo - 1), Math.min(w, hi + 2)]);
  }
  return { c, b };
}
/**
 * A broadleaf tree hPx high: a trunk lit on the sun's side, limbs from the fork up into the crown,
 * and clumps of leaves around the limb ends.
 * @param {Scn} scn @param {string} kind @param {RNG} R @param {number} hPx
 */
function makeTree(scn, kind, R, hPx) {
  const real = scn.real, euc = kind === 'eucalyptus', sunDir = scn.sc.sunDir || 1;
  const wPx = Math.round(hPx * (euc ? 0.8 : 0.95));
  const { c, x } = canvas(wPx, hPx), cx = wPx / 2 + R.range(-0.03, 0.03) * wPx, base = hPx;
  const bark = euc ? '#c2b49a' : '#4a3a2c', barkD = shade(bark, -0.35), fork = hPx * (euc ? 0.42 : R.range(0.24, 0.32));
  const tw = hPx * (euc ? 0.03 : 0.042), tg = x.createLinearGradient(cx - tw, 0, cx + tw, 0);
  tg.addColorStop(0, sunDir < 0 ? shade(bark, 0.15) : barkD);
  tg.addColorStop(1, sunDir < 0 ? barkD : shade(bark, 0.15));
  x.fillStyle = real ? tg : bark;
  x.beginPath(); x.moveTo(cx - tw * 1.6, base);
  x.quadraticCurveTo(cx - tw, base - tw, cx - tw * 0.75, base - fork * 0.3);
  x.lineTo(cx - tw * 0.55, base - fork - tw); x.lineTo(cx + tw * 0.55, base - fork - tw);
  x.lineTo(cx + tw * 0.75, base - fork * 0.3);
  x.quadraticCurveTo(cx + tw, base - tw, cx + tw * 1.6, base); x.fill();
  /** @type {number[][]} */
  const limbs = [];
  /**
   * @param {number} bx @param {number} by @param {number} ang @param {number} len @param {[number, number]} wd width,
   * depth
   */
  const limb = (bx, by, ang, len, [w, d]) => {
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    x.strokeStyle = bark;
    if (real) x.strokeStyle = Math.cos(ang) * sunDir > 0 ? shade(bark, 0.08) : barkD;
    x.lineWidth = w; x.lineCap = 'round';
    x.beginPath(); x.moveTo(bx, by);
    x.quadraticCurveTo((bx + ex) / 2 + R.range(-0.15, 0.15) * len, (by + ey) / 2, ex, ey); x.stroke();
    limbs.push([ex, ey]);
    if (d > 0) for (let i = 0; i < 2; i++) limb(ex, ey, ang + R.range(-0.6, 0.6), len * R.range(0.55, 0.72),
        [w * 0.6, d - 1]);
  };
  const nL = euc ? 3 : R.int(3, 4);
  for (let i = 0; i < nL; i++) {
    const a = -Math.PI / 2 + (i - (nL - 1) / 2) * R.range(0.38, 0.55) + R.range(-0.1, 0.1);
    limb(cx, base - fork, a, hPx * R.range(0.2, 0.27), [tw * 1.1, 2]);
  }
  crown(x, R, { euc, real, sunDir, limbs, cx, wPx, hPx, fork });
  return c;
}
/**
 * The crown: clumps of leaves around the limb ends and through the crown, back to front, lit from
 * above and the sun's side, with a few gaps so sky and limbs show through.
 * @param {Ctx} x @param {RNG} R
 * @param {{ euc: boolean, real: boolean, sunDir: number, limbs: number[][], cx: number, wPx: number, hPx: number,
 *   fork: number }} o
 */
function crown(x, R, { euc, real, sunDir, limbs, cx, wPx, hPx, fork }) {
  const col0 = euc ? R.pick(['#5e6c4e', '#66735a', '#55654a']) : R.pick(AUTUMN);
  let col1 = col0;
  if (!euc) col1 = R.chance(0.35) ? R.pick(['#6d8a3a', '#7c8f3e', '#8a8f3a']) : R.pick(AUTUMN);
  const { keep, r0, ccy, crx, cry } = clumpsOf(R, euc, { limbs, cx, wPx, hPx, fork }), lx = sunDir * 0.6, ly = -0.8;
  /** @param {number[]} p */
  const score = (p) => ((p[0] - cx) * lx + (p[1] - ccy) * ly) / crx;
  keep.sort((a, b) => score(a) - score(b));
  for (const [qx, qy] of keep) {
    const s0 = score([qx, qy]), r = r0 * R.range(0.75, 1.15), col = R.chance(0.7) ? col0 : col1;
    if (real) leafClump(x, R, { qx, qy, r, col, s0, lx, ly, leaf: Math.max(1.2, hPx * 0.011) });
    else { // the cartoon style: a shadow, the clump, a lit cap
      const P = [[qx, qy + r * 0.22, r, -0.3], [qx, qy, r * 0.95, clamp(s0 * 0.12, -0.1, 0.1)],
          [qx + sunDir * r * 0.28, qy - r * 0.3, r * 0.5, 0.16]];
      for (const [px, py, pr, k] of P) { x.fillStyle =
          shade(col, k); x.beginPath(); x.arc(px, py, pr, 0, TAU); x.fill(); }
    }
  }
  if (!real) speckle(x, R, col0, [cx, ccy, crx, cry, hPx * 0.008]);
}
/**
 * A little speckle so the cartoon crown isn't a flat blob.
 * @param {Ctx} x @param {RNG} R @param {string} col @param {[number, number, number, number, number]} e the crown's
 *   center and radii, the dot size
 */
function speckle(x, R, col, [cx, cy, rx, ry, r]) {
  for (let i = 0; i < 60; i++) {
    const a = R.range(0, TAU), d = Math.sqrt(R.next());
    x.fillStyle = R.chance(0.5) ? rgba(shade(col, 0.25), 0.6) : rgba(shade(col, -0.35), 0.6);
    x.beginPath(); x.arc(cx + Math.cos(a) * d * rx * 0.9, cy + Math.sin(a) * d * ry * 0.9, r, 0, TAU); x.fill();
  }
}
/**
 * Where the crown's clumps go: around the limb ends and through the crown, inside the canvas, with
 * a few left out; and the crown's center height, radii and the clumps' size.
 * @param {RNG} R @param {boolean} euc
 * @param {{ limbs: number[][], cx: number, wPx: number, hPx: number, fork: number }} o
 */
function clumpsOf(R, euc, { limbs, cx, wPx, hPx, fork }) {
  const ccy = hPx * (euc ? 0.4 : 0.42), crx = wPx * (euc ? 0.4 : 0.46), cry = hPx * (euc ? 0.34 : 0.38);
  /** @type {number[][]} */
  const clumps = [];
  for (const [lx, ly] of limbs) {
    if (((lx - cx) / crx) ** 2 + ((ly - ccy) / cry) ** 2 < 1 || R.chance(0.5)) clumps.push(
        [lx + R.range(-1, 1) * crx * 0.15, ly + R.range(-1, 0.4) * cry * 0.15]);
  }
  for (let i = 0; i < 16; i++) { const a = R.range(0, TAU), d = Math.sqrt(R.next()) *
      0.85; clumps.push([cx + Math.cos(a) * d * crx, ccy + Math.sin(a) * d * cry]); }
  const r0 = Math.min(crx, cry) * (euc ? 0.24 : 0.3);
  for (const p of clumps) { p[0] = clamp(p[0], r0 * 1.05, wPx - r0 * 1.05); p[1] =
      clamp(p[1], r0 * 1.05, hPx - fork * 0.85); }
  return { keep: clumps.filter(() => !R.chance(euc ? 0.3 : 0.12)), r0, ccy, crx, cry };
}
/**
 * One clump of a real-style crown: leaves in four shades, lit by where they sit in it.
 * @param {Ctx} x @param {RNG} R
 * @param {{ qx: number, qy: number, r: number, col: string, s0: number, lx: number, ly: number, leaf: number }} o
 */
function leafClump(x, R, { qx, qy, r, col, s0, lx, ly, leaf }) {
  const pal = [shade(col, -0.45), shade(col, -0.18), col, mix(col, '#fff1c8', 0.25)];
  for (let i = 0; i < 42; i++) {
    const a = R.range(0, TAU), d = Math.sqrt(R.next()) * r, px = qx + Math.cos(a) * d, py = qy + Math.sin(a) * d * 0.85;
    const t = clamp(0.4 + s0 * 0.28 + ((Math.cos(a) * lx + Math.sin(a) * ly) * d / r) * 0.3 + (R.next() - 0.5) * 0.3,
        0, 0.999);
    x.fillStyle = pal[Math.floor(t * 4)];
    x.beginPath(); x.ellipse(px, py, leaf * R.range(0.8, 1.6), leaf * R.range(0.6, 1), R.range(0, Math.PI), 0, TAU);
    x.fill();
  }
}

// ------------------------------------------------------------ the backdrop, each frame
/**
 * The behind view's sky, sun, clouds and the distant land.
 * @param {View} v @param {Frame} F @param {number} fogD how far off the haze is complete
 */
export function backdrop(v, F, fogD) {
  const { ctx, W, Hv, horizon, wxs } = F, sc = v.sc, th = sc.theme, scn = v.scn;
  if (scn) sky(scn, ctx, W, Hv, horizon);
  else {
    ctx.fillStyle = linGrad(ctx, [0, horizon - Hv * 0.6, 0, horizon], [[0, th.sky[0]], [1, th.sky[1]]]);
    ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));
  }
  // the sun's glow fades as the sky darkens (eased, so it never blinks out), and is drawn whenever
  // any of it reaches the picture, so it slides in from the edge as the camera turns
  const dA = angDiff(th.sun[0] * TAU, v.yaw);
  const glow = (v.glowE = easeTo(v.glowE, sunGlow(wxs, sc.course.weather), F.dt));
  const sx = v.cx - Math.tan(clamp(dA, -1.2, 1.2)) * v.F, sR = Hv * 0.45;
  if (sc.light.hour === 'morning' || sc.light.hour === 'evening') {
    drawSun(sc, ctx, { x: v.cx - Math.tan(clamp(dA, -1.5, 1.5)) * v.F, hz: horizon, f: v.F, ahead: Math.abs(dA) < 0.35, clear: Math.min(glow, sunClear(sc)) });
  } else if (glow > 0.01 && Math.abs(dA) < 1.2 && sx > -sR && sx < W + sR) {
    const sy = horizon - (0.75 - th.sun[1]) * Hv * 0.5, g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sR);
    g.addColorStop(0, rgba('#fffae6', 0.75 * glow)); g.addColorStop(0.15, rgba('#fff6dc', 0.25 * glow));
    g.addColorStop(1, 'rgba(255,246,220,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, horizon + 4);
  }
  if (!scn) { sc.farLayers(); strip(v, F, sc.cloudTile, [0.5, horizon - Hv * 0.05, sc.time * 5]); }
  // the real hills around the course where they are known, then the venue's own skyline in front
  const real = skyline(sc.course.id ?? '');
  if (real) drawSkyline(v, F, real);
  strip(v, F, (real && sc.backTileChase) || sc.backTile, [0.85, horizon + 4]);
  if (scn) treeLines(scn, ctx, W, Hv, horizon); else strip(v, F, sc.farTreeTile, [0.95, horizon + 3]);
  ctx.fillStyle = linGrad(ctx, [0, horizon, 0, F.H], [[0, F.fog(th.rough, fogD)], [0.25, F.fog(th.rough, fogD * 0.35)], [1, shade(th.rough, -0.08)]]);
  ctx.fillRect(0, Math.max(0, horizon), W, F.H);
  landmarks(v, F);
}
/**
 * A painted strip repeated across the view, turning with the camera.
 * @param {View} v @param {Frame} F @param {HTMLCanvasElement | null | undefined} img
 * @param {[number, number, number?]} at parallax, bottom, drift
 */
function strip(v, F, img, [, bottom, drift = 0]) {
  if (!img) return;
  const tw = img.width / v.sc.dpr, th = img.height / v.sc.dpr;
  // as the land turns (see treeLines): turning moves everything at the horizon alike, whatever its parallax
  let x0 = (v.yaw * v.F - drift) % tw;
  if (x0 > 0) x0 -= tw;
  for (let x = x0; x < F.W; x += tw) F.ctx.drawImage(img, x, bottom - th, tw, th);
}
