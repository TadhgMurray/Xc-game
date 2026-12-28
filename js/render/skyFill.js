// The sky's color in the pixel style, for both views: from the blue overhead to the pale air at the horizon in many close
// steps, each going over into the next in a wide dither, so no edge shows anywhere across it; gray as it clouds over, in
// rain and in fog. And which colors a sky can come out in (skyCells): over the horizon the palette pass leaves those as
// they are. Snapped to the palette it fell apart into a few broad bands.
import { clamp, hashStr, hexToRgb, mix } from '../util.js';
import { sunIn } from './skyEase.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {{ sky: string[], heat?: unknown }} Theme */
/** its colors at these parts of the way down to the horizon @typedef {[number, string][]} Stops */

/** over how much of the picture's height it goes from the one to the other */ export const DEEP = 0.75;
/** a step is this many shades (of 255), of the color that changes most */ const FINE = 3;
/** (two by two: a pixel's neighbors on either side are alike then, and the palette pass is quick over them: pixel.js snapEdges) */ const DITHER = [0.125, 0.625, 0.875, 0.375];

/** the sky's middle color, between its blue and its pale foot @param {Theme} th */
export const skyMid = (th) => mix(mix(th.sky[0], '#ffffff', 0.4), th.sky[1], 0.3);
/**
 * (the middle of the sky the blue paled with white, then warmed: straight from the blue to the cream it went through a
 * gray lavender, a band of it across the sky)
 * @param {Theme} th @param {{ dark: number, fog: number, cloud: number }} w how dark the weather makes it, how foggy, and how far it has
 * clouded over (0 to 1 each) @returns {Stops}
 */
export function skyStops(th, { dark, fog, cloud }) {
  const top = mix(th.sky[0], '#3c4a5c', 0.12 + dark * 0.4), low = mix(mix(th.sky[1], th.sky[0], 0.18), '#ffffff', 0.08);
  const C = [mix(top, '#8a9098', fog * 0.6), mix(skyMid(th), '#9aa0a6', dark * 0.35 + fog * 0.5), mix(low, '#c8ccd0', dark * 0.3)];
  const G = ['#a3a8ae', '#b4b7ba', '#c6c6c4'], k = cloud * 0.75;
  return [[0, mix(C[0], G[0], k)], [0.62, mix(C[1], G[1], k)], [1, mix(C[2], G[2], k)]];
}
/** a gradient's color so far along @param {number[][]} C @param {Stops} S @param {number} t @param {number[]} out */
function along(C, S, t, out) {
  let i = 0;
  while (i < S.length - 2 && t > S[i + 1][0]) i++;
  const f = clamp((t - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1);
  for (let k = 0; k < 3; k++) out[k] = C[i][k] + (C[i + 1][k] - C[i][k]) * f;
}
/** a clear day is one of the really fine ones this often: 1 in */ const LOVELY = 3;
/** whether a race has one of those, its lakes bluer and the sun strong on them: settled by its own forecast, so it is the same for everybody @param {Scene} sc */
export function fineDay(sc) {
  const fc = /** @type {any} */ (sc.race.weather)?.fc;
  if (!fc || fc.sky !== 'clear' || (fc.type ?? 'clear') !== 'clear' || sc.light.lamps) return false;
  return fc.sun === 'bright' || hashStr(`fine ${sc.course.id} ${fc.wind.to} ${fc.ground} ${fc.temp}`) % LOVELY === 0;
}
/** how clouded over it is now: all of it where the day is overcast (its forecast, or the course's usual sky), and as rain comes @param {Scene} sc */
export function cloudedOver(sc) {
  const w = sc.race.weather, sky = /** @type {any} */ (w)?.fc?.sky ?? sc.course.weather;
  return Math.max(sky === 'clear' ? 0 : 1, sunIn('clear', w?.state().dark ?? 0));
}

/** one of it for each size of picture (the two views', a split screen's), made again as the weather changes @type {Map<string, { cv: HTMLCanvasElement, key: string }>} */ const MADE = new Map();
/** @param {Stops} S @param {number} w @param {number} h art pixels */
function picture(S, w, h) {
  const size = `${w}|${h}`, key = S.flat().join(), was = MADE.get(size);
  if (was?.key === key) return was.cv;
  if (!was && MADE.size > 5) MADE.clear();
  const cv = was?.cv ?? document.createElement('canvas'), few = document.createElement('canvas'), C = S.map((q) => hexToRgb(q[1]));
  few.width = 2; few.height = h;
  const c = /** @type {CanvasRenderingContext2D} */ (few.getContext('2d')), im = c.createImageData(2, h), D = im.data, a = [0, 0, 0], b = [0, 0, 0];
  // (steps all the way down, as many as its colors need: every pixel is one of the two steps it lies between)
  let n = 1;
  for (let i = 1; i < S.length; i++) n = Math.max(n, Math.max(...C[i].map((v, k) => Math.abs(v - C[i - 1][k]))) / FINE / (S[i][0] - S[i - 1][0]));
  n = Math.ceil(n);
  for (let y = 0, o = 0; y < h; y++) {
    const t = ((y + 0.5) / h) * n, f = Math.floor(t);
    along(C, S, f / n, a); along(C, S, Math.min(1, (f + 1) / n), b);
    for (let x = 0; x < 2; x++, o += 4) {
      const q = t - f > DITHER[(y & 1) * 2 + (x & 1)] ? b : a;
      D[o] = Math.round(q[0]); D[o + 1] = Math.round(q[1]); D[o + 2] = Math.round(q[2]); D[o + 3] = 255;
    }
  }
  c.putImageData(im, 0, 0);
  cv.width = w; cv.height = h;
  const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d', { alpha: false }));
  x.fillStyle = /** @type {CanvasPattern} */ (x.createPattern(few, 'repeat')); x.fillRect(0, 0, w, h);
  MADE.set(size, { cv, key });
  return cv;
}
/**
 * The sky over the picture, down to the horizon. @param {Scene} sc @param {CanvasRenderingContext2D} ctx @param {Stops} S
 * @param {number} hz the horizon @param {[deep: number, under?: number]} far how far up the gradient goes from there, and its foot on under it
 */
export function fillSky(sc, ctx, S, hz, [deep, under = 2]) {
  const a = 1 / sc.dpr, w = Math.ceil(sc.W / a), h = Math.max(8, Math.round(deep / a)), y = Math.round(hz / a) - h;
  if (y > 0) { ctx.fillStyle = S[0][1]; ctx.fillRect(0, 0, sc.W, y * a); }
  ctx.drawImage(picture(S, w, h), 0, y * a, w * a, h * a);
  ctx.fillStyle = S[S.length - 1][1]; ctx.fillRect(0, (y + h) * a, sc.W, under);
}

const GLOW = [255, 247, 224], DARK = [74, 82, 92], GLOOM = [36, 44, 54], FOG = [225, 225, 218], HEAT = [255, 200, 120];
/** One of the sky's colors in the sun's light, more and less of it, and with the weather's tints over it, marked. @param {Uint8Array} M @param {number[]} c
 * @param {{ dark: number, fog: number, heat: boolean }} w */
function weathered(M, c, { dark, fog, heat }) {
  const q = [0, 0, 0], hazes = fog ? [0.25 * fog, 0.32 * fog, 0.4 * fog] : [0];
  for (let glow = 0; glow <= (dark < 0.3 ? 0.9 : 0); glow += 0.1) for (const f of hazes) {
    for (let k = 0; k < 3; k++) {
      let v = c[k] + (GLOW[k] - c[k]) * glow;
      if (dark > 0.02) { v += (DARK[k] - v) * dark * 0.45; v += (GLOOM[k] - v) * dark * 0.42; }
      v += (FOG[k] - v) * f;
      q[k] = heat ? v + (HEAT[k] - v) * 0.06 : v;
    }
    // (and the cells next to it: the browser rounds as it likes. 4 apart, so its own is always one)
    for (let i = 0; i < 8; i++) M[(clamp(q[0] + (i & 1 ? 2 : -2), 0, 255) >> 2 << 12) | (clamp(q[1] + (i & 2 ? 2 : -2), 0, 255) >> 2 << 6) | (clamp(q[2] + (i & 4 ? 2 : -2), 0, 255) >> 2)] = 1;
  }
}
/** @type {WeakMap<object, Map<string, Uint8Array>>} */ const CELLS = new WeakMap();
/**
 * The colors a course's sky can come out in, by the palette pass's cells (6 bits of each color: r << 12 | g << 6 | b): at each part of it, by
 * how dark it is, with the weather's tints over it, and in the sun's light. @param {Theme} th @param {boolean} foggy @returns {Uint8Array}
 */
export function skyCells(th, foggy) {
  const key = String(foggy);
  let of = CELLS.get(th);
  if (!of) CELLS.set(th, (of = new Map()));
  let M = of.get(key);
  if (M) return M;
  of.set(key, (M = new Uint8Array(1 << 18)));
  const c = [0, 0, 0];
  for (const fog of foggy ? [0, 0.5, 1] : [0]) for (const cloud of [0, 0.5, 1]) for (let dark = 0; dark < 0.61; dark += 0.05) {
    const S = skyStops(th, { dark, fog, cloud }), C = S.map((x) => hexToRgb(x[1]));
    for (let t = 0; t <= 1; t += 1 / 32) { along(C, S, t, c); weathered(M, c, { dark, fog, heat: !!th.heat }); }
  }
  return M;
}

/** the water's shades from the dark of its banks' trees in it to the sky's color */ export const WATER_STEPS = 32;
/** of those, how many to its own */ const OWN = 12;
/** @typedef {{ key: string, era: object | null, bank: number[], deep: number[], sky: number[], gold: number[], path: number }} Water */
/** @type {WeakMap<object, Water>} */ const WATER = new WeakMap();
/**
 * Open water's colors now: the trees across it, dark; its own, blue-gray with a little of the sky overhead in it; and the sky's low down, a fifth
 * darker than that is; as gray as the sky. And how much of a low sun lies on it. Each shade kept by the palette pass, with the weather's tint
 * over it: snapped to the palette it lay in slabs. @param {Scene} sc @returns {Water}
 */
export function waterOf(sc) {
  // (made ready before the first frame: the weather is not asked, on the worker it has not been sent yet)
  const st = sc.frameNo ? sc.race.weather?.state() : null, dark = st?.dark ?? 0, low = sc.light.hour === 'morning' || sc.light.hour === 'evening';
  const tint = /** @type {number[][]} */ ([]); // (as Scene.drawWeather lays them on: rgb, and how thick)
  if (dark > 0.02) tint.push([36, 44, 54, dark * 0.42]);
  if (sc.theme.heat && (!st || st.rain < 0.1)) tint.push([255, 200, 120, 0.06]);
  // (and the fog's, thick at the horizon and none at one's feet: Scene.fog)
  const wash = Math.round((st?.fog ?? 0) * 20) / 20, most = Math.ceil(wash * 38);
  // (at night less of it: the lamps' light doesn't lie on it as on grass, and it shone, paler than the sky over it)
  const S = skyStops(sc.theme, { dark, fog: st?.fog ?? 0, cloud: sc.frameNo ? cloudedOver(sc) : 0 }), by = (/** @type {string} */ c, /** @type {number} */ k) => hexToRgb(c).map((v) => v * k * (sc.light.lamps ? 0.7 : 1));
  // (blue as the day is: under a clear sky blue, quietly, as the grass and the trees around it are; on a really fine day a strong bright one; gray under a gray sky)
  const blue = clamp(1 - Math.max(sc.frameNo ? cloudedOver(sc) : 0, dark * 1.6, wash, sc.course.weather === 'clear' ? 0 : 0.75), 0, 1);
  const fine = sc.frameNo && fineDay(sc) ? blue : 0;
  const deep = by(mix(mix('#4a6472', mix('#33637c', '#0f72ac', fine), blue), S[0][1], 0.22 - 0.1 * blue), 0.94), sky = by(mix(mix(S[1][1], S[2][1], 0.35), mix('#8db6c8', '#66c4f7', fine), blue * (0.6 + 0.18 * fine)), 0.8 + blue * 0.1 + fine * 0.07), bank = by(mix(mix('#37493f', mix('#2c4a4a', '#125a63', fine), blue), S[0][1], 0.1), 0.95);
  // (gold in the path of a low sun, and white by day where the sun is out)
  const path = low ? Math.min(1, sc.sun.p) * sc.sun.clear : sc.light.lamps ? 0 : blue * (fine ? 0.85 : 0.5), gold = hexToRgb(low ? '#ffd98c' : '#fff6de'), key = `${bank}|${deep}|${sky}|${tint.join()}|${wash}`, era = sc.quant?.era ?? null;
  let w = WATER.get(sc);
  if (!w) WATER.set(sc, (w = { key: '', era: null, bank, deep, sky, gold, path }));
  w.path = path;
  if (w.key === key && w.era === era) return w;
  Object.assign(w, { key, era, bank, deep, sky, gold });
  const at = [bank, deep, sky, w.gold], ends = [0, OWN, WATER_STEPS, WATER_STEPS * 1.5];
  for (let i = 0; sc.quant && i <= ends[3]; i++) {
    const k = Number(i >= OWN) + Number(i >= WATER_STEPS), f = (i - ends[k]) / (ends[k + 1] - ends[k]);
    const c = at[k].map((v, j) => tint.reduce((u, q) => u + (q[j] - u) * q[3], v + (at[k + 1][j] - v) * f));
    for (let q = 0; q <= most; q++) {
      const [r, g, u] = c.map((v, j) => Math.round(v + (FOG[j] - v) * q * 0.01));
      for (let x = Math.max(0, r - 1); x <= Math.min(255, r + 1); x++) for (let y = Math.max(0, g - 1); y <= Math.min(255, g + 1); y++) for (let z = Math.max(0, u - 1); z <= Math.min(255, u + 1); z++) sc.quant.keep((x << 16) | (y << 8) | z);
    }
  }
  return w;
}
