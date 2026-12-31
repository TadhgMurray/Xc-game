// The pixel graphics style (the default). The race is drawn at a low "art" resolution, then put on
// screen with hard square pixels. Every pixel of the frame is snapped to a natural palette built
// from the course's own colors (ramps that go cooler into shadow and warmer into light). People
// are baked into pixel sprites: drawn large, then each art pixel takes the commonest color under
// it, with a darker outline. Sprite colors are left alone by the palette pass, so every team
// keeps its own uniform. Name tags are drawn afterward at full resolution (scene.js).

import { lookShades } from './look.js';
import { hexToRgb, mix } from '../util.js';
import { letGo } from './corners.js';
import { inField } from './infields.js';

/** @typedef {'pixel'} Style */
/** @typedef {import('../util.js').RGB} RGB [r, g, b] */
/** @typedef {{ width: number, height: number, data: Uint8ClampedArray }} Pixels ImageData, or one like it */

/** @type {Style[]} */
const STYLES = ['pixel'];
/** pixel art is the sole graphics style @param {unknown} _v @returns {Style} */
export const styleFrom = (_v) => 'pixel';
/** @param {unknown} _s @returns {Style} */
export const nextStyle = (_s) => STYLES[0];

/** the picture is as near this many art pixels wide as whole ones come to: a 1920 px screen's, with somebody just ahead some 70 of them tall */
const WIDE = 480;
/** held upright it is its height that people's size goes by, and they are as big as in a picture this many times its height wide */
const TALL = 0.83;
/** and no more art pixels than this in all, beyond what there were (a phone's own graphics card has to paint them) */
const MOST = 190000;
/**
 * Device pixels per art pixel: a whole number, so every art pixel is the same size on screen, and the one that has a runner most nearly as many
 * of them tall on every screen. (By the width of the window in steps of 440, a runner was made of 57 at one size, 71 at another, 52 on a phone.)
 * @param {number} cssW @param {number} [dpr] @param {number} [cssH] the race's picture's height (0: a view of a split
 * screen or the photo finish, by its width alone)
 */
export function artScale(cssW, dpr = 1, cssH = 0) {
  const was = Math.max(1, Math.round(Math.max(2, Math.round(cssW / 440)) * dpr)), w = Math.max(cssW, cssH * TALL) * dpr;
  if (!cssH) return was;
  // (the whole number most nearly right as a ratio, up or down)
  const n = Math.max(1, Math.floor(w / WIDE)), near = w / WIDE / n > (n + 1) / (w / WIDE) ? n + 1 : n;
  return Math.min(was, Math.max(near, Math.ceil(dpr * Math.sqrt((cssW * cssH) / MOST))));
}

/** the most dots a picture on a graphics card is drawn with (a 2560 px screen's own; a 4K one's go in fours) */
const FINEST = 3.8e6;
/** the same for a picture as sharp as the screen is: a dot of it to a CSS pixel, where there is a graphics card to paint so many (gpuQuant.js); artScale's still says how
 * big people are in the side view @param {number} cssW @param {number} dpr @param {number} cssH */
export const fineScale = (cssW, dpr, cssH) => Math.max(1, Math.floor(dpr), Math.ceil(dpr * Math.sqrt((cssW * cssH) / FINEST)));
/** how many of those dots a square of a person is across: people are pixel art still, in the big dots the whole picture had (artScale), everything else as sharp as it goes
 * @param {number} bold artScale @param {number} A fineScale */
export const peopleBlocks = (bold, A) => Math.max(1, Math.round(bold / A));
/** and how many the side view's near trees' squares are, and the thinnest line: halfway to that @param {number} cssW @param {number} dpr @param {number} cssH @param {number} A fineScale */
export const thingBlocks = (cssW, dpr, cssH, A) => Math.max(1, Math.round((Math.max(cssW, cssH * TALL) * dpr) / A / 800));

/** @type {RGB} */
const COOL = [22, 28, 48], WARM = [255, 243, 204];
/**
 * A ramp of n shades of a color, dark to light: shadows lean blue and lights lean warm.
 * @param {string} hex @param {number} [n] @param {number} [dark] @param {number} [light] @returns {RGB[]}
 */
export function ramp(hex, n = 7, dark = 0.8, light = 0.6) {
  /** @type {RGB} */
  const c = hexToRgb(hex);
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : -1 + (2 * i) / (n - 1), tgt = t < 0 ? COOL : WARM, k = t < 0 ? -t * dark : t * light;
    /** @param {0 | 1 | 2} j @returns {number} */
    const at = (j) => Math.round(c[j] + (tgt[j] - c[j]) * k);
    return /** @type {RGB} */ ([at(0), at(1), at(2)]);
  });
}

/** @type {[string, number][]} colors a race picture is made of, whatever the course */
const NATURAL = [
  ['#4a3a2c', 5], ['#7a6650', 4], ['#d8cfbd', 3], // bark, pale bark (eucalyptus, birch)
  ['#2c4632', 5], ['#4c6e4a', 4], ['#7d8b6a', 4], // conifer, leaf, eucalyptus
  ['#c8641e', 4], ['#d98b2b', 4], ['#b8452a', 4], ['#e2b13c', 4], ['#8a8f3a', 4], // fall
  ['#d8b75a', 4], ['#6c7f86', 5], ['#eef2f8', 4], // straw, water, snow
  ['#8e8e88', 5], ['#5a5e60', 4], ['#3e2b1d', 4], // paving, asphalt, wet mud
];

/** the courses with big brick buildings beside them (realBuilds.js): brick went to orange or to maroon, there being nothing between
 * @type {Set<string>} */
const BRICKED = new Set(['vcp', 'stanfordgc']);

/** weighted color distance, squared @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export function dist2(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
}

/**
 * The palette for one course: long ramps for its grass, rough and earth, shorter ones for the
 * distance, the sky's gradient and the common materials. Near-duplicates are dropped.
 * @param {{ grass: string, rough: string, dirt: string, back: string, sky: string[], mat?: string, hall?: { wall: string[] } }} theme
 * @param {{ id?: string, surface?: string, indoor?: boolean, weather?: string, features?: { type: string }[], s?: any[] }} [course]
 * @param {boolean | 'fog' | 'wet'} [gray] whether the sky is gray at any time in the race ('wet': and its ground wet), or it is run in fog
 * @param {string[]} [more] colors of its own
 */
export function scenePalette(theme, course = {}, gray = course.weather === 'fog' ? 'fog' : course.weather === 'rain' || course.weather === 'drizzle' ? 'wet' : !!course.weather && course.weather !== 'clear', more = /** @type {string[]} */ ([])) {
  /** @type {RGB[]} */
  const P = [];
  /** @param {RGB} rgb @param {number} [near] how close to one already there is too close */
  const add = (rgb, near = 60) => { if (!P.some((q) => dist2(q, rgb) < near)) P.push(rgb); };
  /** @type {[string, number, number?, number?][]} */
  const ramps = [[theme.grass, 9], [theme.rough, 9], [theme.dirt, 9], [mix(theme.dirt, '#3e2b1d', 0.5), 7],
    [theme.back, 7, 0.6, 0.5], [mix(theme.back, theme.sky[1], 0.5), 5, 0.5, 0.5]];
  for (const [h, n, d, l] of ramps) ramp(h, n, d, l).forEach((c) => add(c));
  // the ground's shades close together: with nine of them, light falling a little more or less on a field went from one
  // shade to the next at a hard edge, in dark and light patches no real grass has
  const ground = [theme.grass, theme.rough, theme.dirt, mix(theme.dirt, '#3e2b1d', 0.5), mix(theme.grass, theme.rough, 0.5),
    mix(theme.rough, theme.dirt, 0.5)];
  if (course.surface) { // (a track: its pads' reds and blues and its sand too, or they went to the brown nearest them)
    ground.push(course.surface, mix(course.surface, theme.grass, 0.5));
    for (const h of [theme.mat ?? '#b8322e', '#2b5fa8', '#d9c08e', ...(theme.hall ? [theme.hall.wall[0]] : [])]) ramp(h, 15, 0.6, 0.6).forEach((c) => add(c, 30));
    const F = inField(course);
    for (const h of [F?.round, F?.turf, F?.ends, F?.ink]) if (h) ramp(h, 7, 0.4, 0.4).forEach((c) => add(c, 40));
  }
  for (const h of ground) ramp(h, 33).forEach((c) => add(c, 14));
  // (and its grass paler and grayer, as the aerial photograph has it beside a road or in a dry field: with only the full greens
  // there, such grass went to a stone gray in patches)
  for (const h of [theme.grass, theme.rough]) for (const c of ramp(h, 17, 0.6, 0.4)) for (const k of [0.2, 0.4, 0.6]) {
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    add(/** @type {RGB} */ (c.map((v) => Math.round(v + (l - v) * k))), 40);
  }
  // (and with fog over it, more the farther off: with the clear day's shades only, a path went from tan to gray, and grass from
  // green to blue-green, all along one line across it)
  if (gray === 'fog') {
    const air = hexToRgb(theme.sky[1]);
    for (let k = 1; k <= 9; k++) for (const h of ground) for (const c of ramp(h, 17, 0.5, 0.3)) add(/** @type {RGB} */ (c.map((v, i) => Math.round(v + ((air[i] - v) * k) / 11))), 40);
  }
  for (let i = 0; i <= 6; i++) add(hexToRgb(mix(theme.sky[0], theme.sky[1], i / 6)));
  // the sky as it is drawn (chaseBaked.js sky(): from a darker top through the middle to a paler foot), and that with
  // the sun's glow and the clouds' white over it: snapped to the nearest of the few sky colors above, the glow and the
  // clouds' soft edges came out as a lavender band and streaks of strong blue
  const top = mix(theme.sky[0], '#3c4a5c', 0.12), mid = mix(mix(theme.sky[0], '#ffffff', 0.4), theme.sky[1], 0.3); // (chaseBaked skyMid)
  const low = mix(mix(theme.sky[1], theme.sky[0], 0.18), '#ffffff', 0.08);
  for (let i = 0; i <= 10; i++) {
    const c = i <= 6 ? mix(top, mid, i / 6) : mix(mid, low, (i - 6) / 4);
    for (const [w, a] of [['#ffffff', 0], ['#fffae6', 0.2], ['#fffae6', 0.45], ['#ffffff', 0.3], ['#ffffff', 0.6], ['#c8ccd4', 0.4]])
      add(hexToRgb(mix(c, /** @type {string} */ (w), /** @type {number} */ (a))));
  }
  // a gray sky, as dark as it gets when it rains (chaseBaked.js sky(): each band darkened, then all of it), and its clouds
  // over that: with only the shades above, one band in the middle of it went to a gray of its own, a slab across the sky
  if (gray) {
    for (let k = 0; k <= 9; k++) {
      const dark = 0.15 + k * 0.05, a = mix(theme.sky[0], '#3c4a5c', 0.12 + dark * 0.4), b = mix(mid, '#9aa0a6', dark * 0.35);
      const e = mix(low, '#c8ccd0', dark * 0.3), lit = mix(theme.sky[1], '#ffffff', 0.3), under = mix(theme.sky[0], '#4a5058', 0.5);
      for (let i = 0; i <= 18; i++) {
        const t = i / 18, c = t < 0.62 ? mix(a, b, t / 0.62) : mix(b, e, (t - 0.62) / 0.38);
        add(hexToRgb(mix(c, '#4a525c', dark * 0.45)), 30);
        for (const q of [mix(c, lit, 0.3), mix(c, lit, 0.6), mix(c, under, 0.3), mix(c, under, 0.6)]) add(hexToRgb(mix(q, '#4a525c', dark * 0.45)));
      }
    }
  }
  ramp(theme.sky[0], 5, 0.55, 0.5).forEach((c) => add(c));
  ramp(mix(theme.sky[1], '#ffffff', 0.5), 5, 0.55, 0.6).forEach((c) => add(c));
  for (const [h, n] of NATURAL) ramp(h, n).forEach((c) => add(c));
  if (course.surface) ramp(course.surface, 7).forEach((c) => add(c));
  if (BRICKED.has(course.id ?? '')) for (const h of ['#8f4c3c', '#a65a45', '#b66c56']) add(hexToRgb(h));
  // (a barn the race runs through: its boards and its hay, in shade too, which had only the ground's shades to go to: green)
  if (course.features?.some((f) => f.type === 'barn')) for (const h of BARN) ramp(h, 11, 0.62, 0.3).forEach((c) => add(c, 24));
  if (course.id === 'mandria') for (const h of CASTLE) ramp(h, 13, 0.62, 0.35).forEach((c) => add(c, 20));
  // (a red track in the wet, plain and with the gray sky in it: it went to orange or to brown)
  if (gray === 'wet' && course.s?.some((q) => q[3] === 'track')) for (const h of ['#8f4c3b', '#a35844', '#b4614a', '#86574a', '#946052', '#a5705f', '#8c6d63', '#a08478', '#5f2f26', '#6e382d', '#7c4134']) add(hexToRgb(h), 40);
  for (const h of more) add(hexToRgb(h), 24);
  if (course.indoor) ramp('#30333a', 7, 0.7, 0.8).forEach((c) => add(c));
  for (const g of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 0.96]) {
    add([Math.round(20 + g * 230), Math.round(20 + g * 228), Math.round(22 + g * 222)]);
  }
  return P;
}

/** old boards, wet, dry and new, and hay (barn.js) */
const BARN = ['#4b3828', '#8f714f', '#a87a49', '#7d6b5a', '#b0914e', '#705a41'];

/** a castle's brick, tiles and plaster, a floor's carpet and turf (castle.js) */
const CASTLE = ['#cf9279', '#b8654a', '#d9d2c4', '#d5ddd3', '#8a2440', '#c4918b', '#4f8b43'];

/** asphalt, its shoulders and paving, as chaseRoads.js and chaseGL.js color them */
const LAID = ['#55585b', '#5c5f62', '#5f6164', '#696a6b', '#7a7a76', '#8e8e88'];
/** how close (dist2) a color has to be to one of laidGrays to be made that */
const LAID_NEAR = 80;

/**
 * The grays of the roads and lots, darker and lighter as the land turns to the sun and on into the haze (chaseGL.js).
 * With the scene's few grays only, a flat road went from its own gray to a green one at a hard straight edge some way on.
 * Apart from the palette, for what is that very gray only: among its colors they took gray-green hills and walls too.
 * @param {{ sky: string[] }} theme @returns {RGB[]}
 */
export function laidGrays(theme) {
  /** @type {RGB[]} */
  const P = [];
  for (const h of LAID) for (let k = -4; k <= 4; k++) for (let f = 0; f <= 16; f++) {
    const c = hexToRgb(mix(mix(h, k > 0 ? '#ffffff' : '#000000', Math.abs(k) * 0.035), theme.sky[1], f / 26));
    if (!P.some((q) => dist2(q, c) < 24)) P.push(c);
  }
  return P;
}

/** how close (dist2) a color has to be to one of leafShades to be made that */
const LEAF_NEAR = 220;
/**
 * The leaves' colors in the light and the shade, as chaseGL.js FS_B draws them. Apart from the palette, for what is nearly that shade only:
 * among its colors they took red flags too. @param {any} theme @param {any} [course] @returns {RGB[]}
 */
export function leafShades(theme = null, course = null) { return lookShades(course, theme?.season); }

/** as far off (dist2) as a color may be from the palette's and still be made one of them */
const FAR = 9 * 34 * 34;
/** a cell of the table with a kept color in it (Quantizer.lut) */ const KEPT = -3;

/**
 * Snaps a frame to the palette. Colors far from every palette color (an ad, a tent, a uniform)
 * are left as they are; colors marked with keep() (the sprites'), and those as good as them, are never touched.
 */
export class Quantizer {
  /** @param {RGB[]} pal @param {RGB[]} [laid] the roads' grays (laidGrays) @param {RGB[]} [leaf] fall's leaves (leafShades) */
  constructor(pal, laid = [], leaf = []) {
    this.pal = pal; this.leaf = leaf;
    /** the roads' grays by green: those near enough for each, as they come (all of them for each color was slow)
     * @type {(RGB[] | undefined)[]} */ this.laid = [];
    const reach = Math.floor(Math.sqrt(LAID_NEAR / 4));
    for (const q of laid) for (let g = Math.max(0, q[1] - reach); g <= Math.min(255, q[1] + reach); g++) (this.laid[g] ??= []).push(q);
    /** the leaves' shades by green, as the grays are @type {(RGB[] | undefined)[]} */ this.leafG = [];
    const far = Math.floor(Math.sqrt(LEAF_NEAR / 4));
    for (const q of leaf) for (let g = Math.max(0, q[1] - far); g <= Math.min(255, q[1] + far); g++) (this.leafG[g] ??= []).push(q);
    const n = pal.length;
    this.palR = new Uint8Array(n);
    this.palG = new Uint8Array(n);
    this.palB = new Uint8Array(n);
    this.palHex = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const q = pal[i];
      this.palR[i] = q[0]; this.palG[i] = q[1]; this.palB[i] = q[2];
      this.palHex[i] = (q[0] << 16) | (q[1] << 8) | q[2];
    }
    /** each cell of 4 x 4 x 4 colors: its palette color, -1 not asked for yet, -2 left as it is, KEPT the same for a kept color lying in it. (All of its cell, as in
     * the graphics card's pass, gpuQuant.js: a hot day's tint, or a gray one's, over the picture moves every sprite's color a little) */
    this.lut = new Int32Array(1 << 18).fill(-1);
    this.lutPx = new Uint32Array(1 << 18);
    this.keepBits = new Uint8Array(1 << 21);
    /** @type {((rgb: number) => void) | null} the GPU pass's table follows (gpuQuant.js) */
    this.onKeep = null;
    /** which race's colors are kept (forget): another each time */ this.era = {};
    /** the colors its sky can have (skyFill.js skyCells), left as they are in the rows above skyTo @type {Uint8Array | null} */ this.sky = null; this.skyTo = 0;
    // nearest()'s row: the green and blue last asked for, and (once asked for again) the colors near enough to them to
    // be the answer for some red: their reds, how far off the green and blue are, and which they are
    this.rowG = -1; this.rowB = -1; this.rowN = -1;
    this.rowR = new Int32Array(n); this.rowD = new Int32Array(n); this.rowHex = new Int32Array(n);
  }
  /** whether a color is kept already @param {number} rgb 0xRRGGBB */
  has(rgb) { return (this.keepBits[rgb >>> 3] & (1 << (rgb & 7))) !== 0; }
  /** @param {number} rgb 0xRRGGBB */
  keep(rgb) {
    const i = rgb >>> 3, bit = 1 << (rgb & 7);
    if (this.keepBits[i] & bit) return;
    this.keepBits[i] |= bit;
    this.lut[((rgb >>> 6) & 0x3f000) | ((rgb >>> 4) & 0xfc0) | ((rgb >>> 2) & 63)] = KEPT;
    this.onKeep?.(rgb);
  }
  /** none kept: another race, its own pictures to be made (Scene.again) */
  forget() { this.keepBits.fill(0); for (let i = 0; i < this.lut.length; i++) if (this.lut[i] === KEPT) this.lut[i] = -1; this.era = {}; }
  /** the roads' gray this is, or -1 @param {number} r @param {number} g @param {number} b */
  laidGray(r, g, b) {
    const near = this.laid[g];
    if (!near || Math.abs(r - g) > 24 || Math.abs(b - g) > 40) return -1;
    let best = -1, bd = LAID_NEAR;
    for (const q of near) {
      const dr = r - q[0], dg = g - q[1], db = b - q[2], d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (d < bd) { bd = d; best = (q[0] << 16) | (q[1] << 8) | q[2]; }
    }
    return best;
  }
  /**
   * the palette color for (r, g, b) as 0xRRGGBB, or -2 to leave it @param {number} r @param {number} g @param
   * {number} b
   */
  nearest(r, g, b) {
    const own = this.laidGray(r, g, b);
    if (own >= 0) return own;
    const q = this.inPal(r, g, b);
    return this.leaf.length && (r > b || g > b) ? this.leafShade(r, g, b, q) : q;
  }
  /** the leaves' shade this is, where that is nearer than the palette's color q @param {number} r @param {number} g @param {number} b @param {number} q */
  leafShade(r, g, b, q) {
    const near = this.leafG[g];
    if (!near) return q;
    let bd = r > g ? LEAF_NEAR : 45;
    if (q >= 0) { const dr = r - (q >> 16), dg = g - ((q >> 8) & 255), db = b - (q & 255); const own = 2 * dr * dr + 4 * dg * dg + 3 * db * db; if (own < 110) return q; bd = Math.min(bd, own); } // (what the palette has is left: the ground's shades)
    for (const c of near) {
      const dr = r - c[0], dg = g - c[1], db = b - c[2], d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (d < bd) { bd = d; q = (c[0] << 16) | (c[1] << 8) | c[2]; }
    }
    return q;
  }
  /** @param {number} r @param {number} g @param {number} b */
  inPal(r, g, b) {
    if (g === this.rowG && b === this.rowB) return this.inRow(r);
    this.rowG = g; this.rowB = b; this.rowN = -1;
    let best = -2, bd = FAR;
    const pR = this.palR, pG = this.palG, pB = this.palB, pH = this.palHex, n = pR.length;
    for (let i = 0; i < n; i++) {
      const dr = r - pR[i], dg = g - pG[i], db = b - pB[i];
      const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (d < bd) { bd = d; best = pH[i]; }
    }
    return best;
  }
  /** inPal(), for the green and blue it was last asked for (the palette's table asks for 64 reds of each: gpuQuant.js
   * buildStep): the colors too far off in those two alone left out, the rest in the palette's order, so the answer is the
   * same one @param {number} r */
  inRow(r) {
    const R = this.rowR, D = this.rowD, X = this.rowHex;
    if (this.rowN < 0) {
      const g = this.rowG, b = this.rowB, pG = this.palG, pB = this.palB;
      let m = 0;
      for (let i = 0; i < pG.length; i++) {
        const dg = g - pG[i], db = b - pB[i], d = 4 * dg * dg + 3 * db * db;
        if (d < FAR) { R[m] = this.palR[i]; D[m] = d; X[m++] = this.palHex[i]; }
      }
      this.rowN = m;
    }
    let best = -2, bd = FAR;
    for (let i = 0, n = this.rowN; i < n; i++) {
      const dr = r - R[i], d = 2 * dr * dr + D[i];
      if (d < bd) { bd = d; best = X[i]; }
    }
    return best;
  }
  /**
   * Whole pixels at a time, and a run of one color is looked up once.
   * @template {Pixels} T @param {T} img @param {number} [_ox] @param {number} [_oy] (unused) @returns {T}
   */
  apply(img, _ox, _oy) {
    const px = new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height);
    const lut = this.lut, lutPx = this.lutPx;
    const sky = this.sky, above = sky ? this.skyTo * img.width : 0;
    let last = -1, put = -1;
    for (let i = 0, len = px.length; i < len; i++) {
      const v = px[i];
      if (i === above) last = -1;
      if (v === last) { if (put !== -1) px[i] = put; continue; }
      last = v; put = -1;
      const r = v & 255, g = (v >>> 8) & 255, b = (v >>> 16) & 255;
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      if (i < above && sky?.[key]) continue;
      let q = lut[key];
      if (q === -1) {
        q = lut[key] = this.nearest((r & 252) + 2, (g & 252) + 2, (b & 252) + 2);
        lutPx[key] = q === -2 ? 0 : (((q & 255) << 16) | (q & 0xff00) | (q >>> 16)) >>> 0;
      }
      if (q < 0) continue;
      put = ((v & 0xff000000) | lutPx[key]) >>> 0;
      px[i] = put;
    }
    return img;
  }
}

let snapBuf = new Uint8ClampedArray(0);
let snapBuf32 = new Int32Array(snapBuf.buffer);
const SNAP_MIN_L = Math.floor(0.0225 * 65025);
const SNAP_MAX_R2 = 0.0036 * 65025;

/**
 * An edge drawn smoothed leaves pixels part one side and part the other; at the art's scale those in-between colors
 * show as a fringe along every edge. Each such pixel (on the line between its left and right, or upper and lower,
 * neighbors, and they far apart) is given the color of the side it is nearer. A lone pixel unlike both its
 * neighbors (a blade, a stone) is left. Done in place. @param {Pixels} img
 */
export function snapEdges(img) {
  const W = img.width, H = img.height, d = img.data, nBytes = W * H * 4;
  if (snapBuf.length < nBytes) {
    snapBuf = new Uint8ClampedArray(nBytes);
    snapBuf32 = new Int32Array(snapBuf.buffer);
  }
  const src32 = snapBuf32;
  const dst32 = new Int32Array(d.buffer, d.byteOffset, W * H);
  src32.set(dst32);
  for (let y = 1; y < H - 1; y++) {
    let p = y * W + 1, cv = src32[p - 1], rv = src32[p];
    for (let x = 1; x < W - 1; x++, p++) {
      const lv = cv; cv = rv; rv = src32[p + 1];
      const uv = src32[p - W], dv = src32[p + W];
      const c0 = cv & 255, c1 = (cv >>> 8) & 255, c2 = (cv >>> 16) & 255;
      let best = SNAP_MIN_L, pick = cv;
      // (between the two: from 0.08 to 0.92 of the way from one to the other, and no farther off that line than SNAP_MAX_R2. In whole
      // numbers, with no division: over leaves, where every pixel is unlike the next, this is most of the pass)
      if (cv !== lv && cv !== rv && lv !== rv) {
        const a0 = lv & 255, a1 = (lv >>> 8) & 255, a2 = (lv >>> 16) & 255;
        const er = (rv & 255) - a0, eg = ((rv >>> 8) & 255) - a1, eb = ((rv >>> 16) & 255) - a2;
        const L = (er * er + eg * eg + eb * eb) | 0;
        if (L > best) {
          const cr = c0 - a0, cg = c1 - a1, cb = c2 - a2, dot = (cr * er + cg * eg + cb * eb) | 0;
          if (dot * 25 >= 2 * L && dot * 25 <= 23 * L && (cr * cr + cg * cg + cb * cb - SNAP_MAX_R2) * L <= dot * dot) {
            best = L; pick = dot + dot < L ? lv : rv;
          }
        }
      }
      if (cv !== uv && cv !== dv && uv !== dv) {
        const a0 = uv & 255, a1 = (uv >>> 8) & 255, a2 = (uv >>> 16) & 255;
        const er = (dv & 255) - a0, eg = ((dv >>> 8) & 255) - a1, eb = ((dv >>> 16) & 255) - a2;
        const L = (er * er + eg * eg + eb * eb) | 0;
        if (L > best) {
          const cr = c0 - a0, cg = c1 - a1, cb = c2 - a2, dot = (cr * er + cg * eg + cb * eb) | 0;
          if (dot * 25 >= 2 * L && dot * 25 <= 23 * L && (cr * cr + cg * cg + cb * cb - SNAP_MAX_R2) * L <= dot * dot) pick = dot + dot < L ? uv : dv;
        }
      }
      if (pick !== cv) dst32[p] = (cv & 0xff000000) | (pick & 0x00ffffff);
    }
  }
}

// --- sprites --------------------------------------------------------------------------------
/**
 * The commonest opaque color in one ss x ss block starting at `at` (rows W apart), or 0 when
 * fewer than `cover` subpixels are covered. cols and cnt are scratch, ss * ss long.
 * @param {Uint32Array} src @param {number} at
 * @param {{ W: number, ss: number, cover: number, cols: Uint32Array, cnt: Uint8Array }} B
 */
function blockMode(src, at, B) {
  const { W, ss, cover, cols, cnt } = B;
  let n = 0, k = 0;
  for (let dy = 0, row = at; dy < ss; dy++, row += W) {
    for (let dx = 0; dx < ss; dx++) {
      const v = src[row + dx];
      if (v >>> 24 < 128) continue;
      n++;
      const o = (v | 0xff000000) >>> 0;
      let f = 0;
      while (f < k && cols[f] !== o) f++;
      if (f < k) cnt[f]++; else { cols[k] = o; cnt[k++] = 1; }
    }
  }
  if (n < cover) return 0;
  let bi = 0;
  for (let f = 1; f < k; f++) if (cnt[f] > cnt[bi]) bi = f;
  return cols[bi];
}

/**
 * The commonest color among each block of ss x ss subpixels, if at least `cover` of them are
 * covered: a downsample with no blending, so thin limbs stay one pixel wide and solid.
 * @param {Uint32Array} src RGBA little-endian, (w*ss) x (h*ss)
 * @param {number} w @param {number} h @param {number} ss @param {number} cover
 * @returns {Uint32Array<ArrayBuffer>} w x h
 */
export function modeDown(src, w, h, ss, cover) {
  return modeDownInto(src, [w, h, ss, cover], new Uint32Array(w * h));
}
/**
 * modeDown into out (at least w * h long; its first w * h written, clear where nothing shows): the one and two
 * subpixel blocks the sprites are baked at worked out directly, with no scratch lists.
 * @template {Uint32Array} T
 * @param {Uint32Array} src @param {number[]} size [w, h, ss, cover] @param {T} out @returns {T}
 */
export function modeDownInto(src, [w, h, ss, cover], out) {
  const W = w * ss, n = w * h;
  if (cover > ss * ss) { out.fill(0, 0, n); return out; }
  if (ss === 1 && cover >= 1) {
    for (let i = 0; i < n; i++) { const v = src[i]; out[i] = v >>> 24 < 128 ? 0 : (v | 0xff000000) >>> 0; }
    return out;
  }
  if (ss === 2 && cover >= 1) {
    for (let py = 0, b = 0; py < h; py++) {
      for (let px = 0, at = 2 * py * W; px < w; px++, b++, at += 2) out[b] = mode4(src[at], src[at + 1], src[at + W], src[at + W + 1], cover);
    }
    return out;
  }
  const B = { W, ss, cover, cols: new Uint32Array(ss * ss), cnt: new Uint8Array(ss * ss) };
  for (let py = 0, b = 0; py < h; py++) {
    const row0 = py * ss * W;
    for (let px = 0; px < w; px++, b++) out[b] = blockMode(src, row0 + px * ss, B);
  }
  return out;
}
/**
 * blockMode of a 2 x 2 block (a, c above d, e): the commonest of those at least half opaque, the first seen of those
 * as common, or 0 with fewer than cover of them
 * @param {number} a @param {number} c @param {number} d @param {number} e @param {number} cover
 */
// eslint-disable-next-line max-params -- the block's four, kept in registers
function mode4(a, c, d, e, cover) {
  const ia = a >>> 24 >= 128, ic = c >>> 24 >= 128, id = d >>> 24 >= 128, ie = e >>> 24 >= 128;
  if (+ia + +ic + +id + +ie < cover) return 0;
  const oa = (a | 0xff000000) >>> 0, oc = (c | 0xff000000) >>> 0, od = (d | 0xff000000) >>> 0, oe = (e | 0xff000000) >>> 0;
  // each in turn, counted against all four; a later one only if more common
  const na = ia ? 1 + +(ic && oc === oa) + +(id && od === oa) + +(ie && oe === oa) : 0;
  const nc = ic ? +(ia && oa === oc) + 1 + +(id && od === oc) + +(ie && oe === oc) : 0;
  const nd = id ? +(ia && oa === od) + +(ic && oc === od) + 1 + +(ie && oe === od) : 0;
  const ne = ie ? +(ia && oa === oe) + +(ic && oc === oe) + +(id && od === oe) + 1 : 0;
  let best = oa, bn = na;
  if (nc > bn) { best = oc; bn = nc; }
  if (nd > bn) { best = od; bn = nd; }
  if (ne > bn) best = oe;
  return best;
}

/**
 * A darker edge around a sprite: each empty pixel next to the figure takes a deep shade of the
 * color beside it, so the figure reads against grass, mud or track.
 * @param {Uint32Array} px @param {number} w @param {number} h @param {number} [k] @returns {Uint32Array<ArrayBuffer>}
 */
export function outline(px, w, h, k = 0.62) {
  return outlineInto(px, w, h, px.slice(), k);
}
/**
 * outline into out (w * h long, not px): px's first w * h copied into it, and the edge put around them.
 * @template {Uint32Array} T
 * With box [x0, y0, x1, y1), only what is in it is read, and out is that box alone, clear to begin with; px is clear just outside it.
 * @param {Uint32Array} px @param {number} w @param {number} h @param {T} out @param {number} [k] @param {number[] | null} [box] @returns {T}
 */
// eslint-disable-next-line max-params -- outline's, and where to
export function outlineInto(px, w, h, out, k = 0.62, box = null) {
  if (!box && out !== px) out.set(px.length === w * h ? px : px.subarray(0, w * h));
  const bx0 = box ? box[0] : 0, by0 = box ? box[1] : 0, bx1 = box ? box[2] : w, by1 = box ? box[3] : h;
  const T = inkFor(k), TR = T[0], TG = T[1], TB = T[2], w1 = w - 1, h1 = h - 1;
  for (let y = by0, o = 0; y < by1; y++) for (let x = bx0, i = y * w + x; x < bx1; x++, i++, o++) {
    const p = px[i];
    if (p >>> 24) { if (box) out[o] = p; continue; }
    // the first of left, right, below and above that is drawn (tried in turn, with no array made a pixel)
    const l = x > 0 ? px[i - 1] : 0, r = x < w1 ? px[i + 1] : 0, d = y < h1 ? px[i + w] : 0, u = y > 0 ? px[i - w] : 0;
    if (!(l | r | d | u)) continue; // (nothing by it, as by most)
    let v = 0;
    if (l >>> 24) v = l;
    else if (r >>> 24) v = r;
    else if (d >>> 24) v = d;
    else if (u >>> 24) v = u;
    if (!v) continue;
    out[o] = (0xff000000 | (TB[(v >> 16) & 255] << 16) | (TG[(v >> 8) & 255] << 8) | TR[v & 255]) >>> 0;
  }
  return out;
}
/** @type {Map<number, Uint8Array[]>} each outline darkness's channel tables */
const INK = new Map();
/**
 * each channel's value (0 to 255) taken k of the way to the outline's ink: red, green, blue tables @param {number} k
 * @returns {Uint8Array[]}
 */
function inkFor(k) {
  let T = INK.get(k);
  if (T) return T;
  const ink = [26, 20, 28];
  T = ink.map((c) => Uint8Array.from({ length: 256 }, (_, v) => Math.round(v + (c - v) * k)));
  INK.set(k, T);
  return T;
}

/** rgb (0xRRGGBB) of every opaque color in a sprite @param {Uint32Array} px */
export function spriteColors(px) {
  /** @type {Set<number>} */
  const s = new Set();
  for (const v of px) if (v >>> 24) s.add(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255));
  return s;
}

/** @typedef {{ ss?: number, cover?: number, line?: boolean, onColors?: (c: Set<number>) => void }} BakeOpts */
/** @type {CanvasRenderingContext2D | null} */
let scratch = null;
/**
 * Draw `draw(ctx)` into a w x h sprite (art pixels), baked as above. Returns a canvas.
 * @param {number} w @param {number} h @param {(x: CanvasRenderingContext2D) => void} draw @param {BakeOpts} [o]
 */
export function bake(w, h, draw, o = {}) {
  w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
  const px = bakePx(w, h, draw, o);
  o.onColors?.(spriteColors(px));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d', { willReadFrequently: true })?.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0);
  return c;
}
/**
 * The same, as pixels (Uint32Array, w x h).
 * @param {number} w @param {number} h @param {(x: CanvasRenderingContext2D) => void} draw @param {BakeOpts} [o]
 */
export function bakePx(w, h, draw, { ss = 3, cover = 3, line = true } = {}) {
  const px = modeDown(rasterize(w, h, draw, ss), w, h, ss, cover);
  return line ? outline(px, w, h) : px;
}
/** w x h drawn at ss subpixels a pixel on the scratch canvas: its subpixels, RGBA little-endian @param {number} w
 * @param {number} h @param {(x: CanvasRenderingContext2D) => void} draw @param {number} ss */
function rasterize(w, h, draw, ss) {
  const W = w * ss, H = h * ss;
  if (!scratch || scratch.canvas.width < W || scratch.canvas.height < H) {
    // (the same kind of canvas on the page as on the sprite worker, js/spriteWorker.js: a page's own smooths the edge of a
    // clip and this kind doesn't, so runners' singlets came out differently by where they were made. The page's own where
    // the browser has no other: there is no worker there either)
    // (large enough at once for nearly every sprite: grown a sprite at a time it was made anew several times a race)
    const cw = Math.max(W, scratch?.canvas.width ?? 0, 512), ch = Math.max(H, scratch?.canvas.height ?? 0, 768);
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cw, ch) : document.createElement('canvas');
    c.width = cw; c.height = ch;
    scratch = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
  }
  const x = scratch;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
  x.setTransform(ss, 0, 0, ss, 0, 0);
  x.save(); draw(x); x.restore();
  return new Uint32Array(x.getImageData(0, 0, W, H).data.buffer);
}
/** @type {Uint32Array} */
let tmp = new Uint32Array(4096);
/**
 * bakePx with no outline, with no array made for it: at one subpixel a pixel, in the array the canvas's pixels were read
 * into (own: the caller's, w * h long, to keep or use again), else in a scratch array kept from bake to bake, good only
 * until the next bakeTemp (its first w * h are the pixels). For a sprite worked on further and kept as an array of its
 * own, with none made and let go each bake.
 * @param {number} w @param {number} h @param {(x: CanvasRenderingContext2D) => void} draw @param {{ ss: number, cover: number }} o
 * @returns {{ px: Uint32Array, own: boolean }}
 */
export function bakeTemp(w, h, draw, { ss, cover }) {
  const src = rasterize(w, h, draw, ss);
  if (ss === 1) return { px: modeDownInto(src, [w, h, ss, cover], src), own: true }; // (each pixel from its own subpixel)
  if (tmp.length < w * h) tmp = new Uint32Array(Math.max(w * h, tmp.length * 2));
  modeDownInto(src, [w, h, ss, cover], tmp);
  letGo(src); // (four times a small sprite's own size: left to a collection, they brought on a long one every few seconds)
  return { px: tmp, own: false };
}

// --- the run cycle --------------------------------------------------------------------------
export const FRAMES = 8;
/** which of the 8 frames a gait phase shows @param {number} phase */
export const frameOf = (phase) => (((Math.floor((phase / (Math.PI * 2)) * FRAMES) % FRAMES) + FRAMES) % FRAMES);
/** the phase frame f is drawn at @param {number} f */
export const phaseOf = (f) => ((f + 0.5) / FRAMES) * Math.PI * 2;
/**
 * Sprite sizes come in bands (art pixels per meter), so a runner a little nearer or further
 * re-uses a sprite rather than being scaled into mush.
 * @param {number} k
 */
export function band(k) {
  if (k < 14) return Math.max(1, Math.round(k));
  return Math.round(14 * 1.06 ** Math.round(Math.log(k / 14) / Math.log(1.06)));
}

// --- flat color ----------------------------------------------------------------------------
/**
 * k-means colors for a sample S (sorted light to dark), starting from its own spread.
 * @param {RGB[]} S @param {number} n
 */
function kmeans(S, n) {
  const m = Math.min(n, S.length);
  /** @param {RGB} p @returns {RGB} */
  const copy = (p) => [p[0], p[1], p[2]];
  let C = Array.from({ length: m }, (_, i) => copy(S[Math.floor(((i + 0.5) / m) * S.length)]));
  /** @param {ArrayLike<number>} p */
  const near = (p) => {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < m; i++) { const e = dist2(p, C[i]); if (e < bd) { bd = e; bi = i; } }
    return bi;
  };
  for (let it = 0; it < 6; it++) {
    const sum = C.map(() => [0, 0, 0, 0]);
    for (const p of S) { const s = sum[near(p)]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    C = C.map((q, i) => {
      const [r, g, b, k] = sum[i];
      return k ? /** @type {RGB} */ ([Math.round(r / k), Math.round(g / k), Math.round(b / k)]) : q;
    });
  }
  return { C, near };
}

/**
 * Flatten a picture (a cloud tile, a far tree line, a sky) into n flat colors with hard edges,
 * as a pixel artist would paint it, by k-means; each pixel's alpha is snapped to the nearest of
 * `alpha` (so a soft edge becomes a step). Works on the pixel data in place.
 * @param {Uint8ClampedArray} d @param {number} n @param {{ alpha?: number[] }} [o]
 */
export function posterizeData(d, n, o) { const g = dataSteps(d, n, o); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** the same in a few pieces @param {Uint8ClampedArray} d @param {number} n @param {{ alpha?: number[] }} [o] @returns {Generator<void, RGB[]>} */
function* dataSteps(d, n, { alpha = [0, 1] } = {}) {
  const A = Uint8Array.from({ length: 256 }, (_, v) => {
    const a = v / 255;
    return Math.round(alpha.reduce((best, l) => (Math.abs(l - a) < Math.abs(best - a) ? l : best)) * 255);
  });
  const on = new Int32Array(d.length >> 2);
  let m = 0;
  for (let j = 3; j < d.length; j += 4) { const a = A[d[j]]; d[j] = a; if (a) on[m++] = j - 3; }
  if (!m) return [];
  yield;
  const step = Math.max(1, Math.floor(m / 3000)), S = /** @type {RGB[]} */ ([]);
  for (let k = 0; k < m; k += step) { const j = on[k]; S.push([d[j], d[j + 1], d[j + 2]]); }
  /** @param {RGB} p */
  const lum = (p) => p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
  S.sort((p, q) => lum(p) - lum(q));
  yield;
  const { C, near } = kmeans(S, n);
  yield;
  // each color met is looked up once
  /** @type {Map<number, RGB>} */
  const seen = new Map();
  let was = -1, q = C[0]; // (the color before, as often as not this one too)
  for (let k = 0; k < m; k++) {
    if (k && !(k % 100000)) yield;
    const j = on[k], key = (d[j] << 16) | (d[j + 1] << 8) | d[j + 2];
    if (key !== was) {
      const has = seen.get(key);
      if (has) q = has; else seen.set(key, (q = C[near(d.subarray(j, j + 3))]));
      was = key;
    }
    d[j] = q[0]; d[j + 1] = q[1]; d[j + 2] = q[2];
  }
  return C;
}
/**
 * @template {HTMLCanvasElement | null | undefined} T @param {T} c @param {number} n @param {{ alpha?: number[] }} [o]
 * @returns {T}
 */
export function posterize(c, n, o) {
  for (const _ of posterizeSteps(c, n, o));
  return c;
}
/** the same in a few pieces (a sky in one was 50 ms of a phone's page) @param {HTMLCanvasElement | null | undefined} c @param {number} n
 * @param {{ alpha?: number[] }} [o] @returns {Generator<void, void>} */
export function* posterizeSteps(c, n, o) {
  const x = c?.width && c.height ? c.getContext('2d') : null;
  if (!x) return;
  const img = x.getImageData(0, 0, x.canvas.width, x.canvas.height);
  yield;
  yield* dataSteps(img.data, n, o);
  yield;
  x.putImageData(img, 0, 0);
}
