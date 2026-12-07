// The pixel graphics style (the default). The race is drawn at a low "art" resolution, about
// 400 pixels across on a laptop, then put on screen with hard square pixels. Before it goes up,
// every pixel of the frame is snapped to a natural palette built from the course's own colours
// (ramps that go cooler and bluer into shadow and warmer into light), with ordered dithering
// for the in-between tones, so gradients become dither bands and soft edges become pixel steps.
// People are baked into pixel sprites: drawn large, then each art pixel takes the commonest
// colour under it (no blending), and a darker outline goes round the figure. Sprite colours are
// left alone by the palette pass, so every team keeps its own kit colours.
//
// Name tags are drawn afterwards at full resolution (scene.js), so they stay sharp.

import { clamp, hexToRgb, mix } from '../util.js';

// --- the style setting ----------------------------------------------------------------------
export const STYLES = ['pixel', 'real', 'cartoon'];
// a saved choice stays; no choice (or anything unknown) is the pixel style
export const styleFrom = (v) => (STYLES.includes(v) ? v : 'pixel');
export const nextStyle = (s) => STYLES[(STYLES.indexOf(styleFrom(s)) + 1) % STYLES.length];

// Device pixels per art pixel: a whole number, so every art pixel is the same size on screen.
// About 440 CSS pixels per art pixel-row of screen: 3 on a 1280 px laptop, 2 on a phone.
export function artScale(cssW, dpr = 1) {
  const css = Math.max(2, Math.round(cssW / 440));
  return Math.max(1, Math.round(css * dpr));
}

// --- the palette ----------------------------------------------------------------------------
const COOL = [22, 28, 48], WARM = [255, 243, 204];
// A ramp of n shades of a colour, dark to light. The shadows lean blue and the lights lean
// warm, as a pixel artist would shade it.
export function ramp(hex, n = 7, dark = 0.8, light = 0.6) {
  const c = hexToRgb(hex), out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : -1 + (2 * i) / (n - 1);
    const tgt = t < 0 ? COOL : WARM, k = t < 0 ? -t * dark : t * light;
    out.push(c.map((v, j) => Math.round(v + (tgt[j] - v) * k)));
  }
  return out;
}

// colours a race picture is made of, whatever the course
const NATURAL = [
  ['#4a3a2c', 5], ['#7a6650', 4], ['#d8cfbd', 3], // bark, pale bark (eucalyptus, birch)
  ['#2c4632', 5], ['#4c6e4a', 4], ['#7d8b6a', 4], // conifer, leaf, eucalyptus
  ['#c8641e', 4], ['#d98b2b', 4], ['#b8452a', 4], ['#e2b13c', 4], ['#8a8f3a', 4], // autumn
  ['#d8b75a', 4], ['#6c7f86', 5], ['#eef2f8', 4], // straw, water, snow
  ['#8e8e88', 5], ['#5a5e60', 4], ['#3e2b1d', 4], // paving, tarmac, wet mud
];

export function dist2(a, b) { const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return 2 * dr * dr + 4 * dg * dg + 3 * db * db; }

// The palette for one course: long ramps for its grass, rough and earth, shorter ones for
// the distance, the sky's gradient and the common materials. Near-duplicates are dropped.
export function scenePalette(theme, course = {}) {
  const P = [];
  const add = (rgb) => { if (!P.some((q) => dist2(q, rgb) < 60)) P.push(rgb); };
  const mud = mix(theme.dirt, '#3e2b1d', 0.5);
  for (const h of [theme.grass, theme.rough, theme.dirt]) ramp(h, 9).forEach(add);
  ramp(mud, 7).forEach(add);
  ramp(theme.back, 7, 0.6, 0.5).forEach(add);
  ramp(mix(theme.back, theme.sky[1], 0.5), 5, 0.5, 0.5).forEach(add);
  for (let i = 0; i <= 6; i++) add(hexToRgb(mix(theme.sky[0], theme.sky[1], i / 6)));
  ramp(theme.sky[0], 5, 0.55, 0.5).forEach(add);
  ramp(mix(theme.sky[1], '#ffffff', 0.5), 5, 0.55, 0.6).forEach(add);
  for (const [h, n] of NATURAL) ramp(h, n).forEach(add);
  if (course.surface) ramp(course.surface, 7).forEach(add);
  if (course.indoor) ramp('#30333a', 7, 0.7, 0.8).forEach(add);
  for (const g of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 0.96]) add([Math.round(20 + g * 230), Math.round(20 + g * 228), Math.round(22 + g * 222)]);
  return P;
}

// 4x4 ordered (Bayer) dither thresholds, centred on zero
const BAYER = Float32Array.from([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], (v) => (v + 0.5) / 16 - 0.5);

// Snaps a frame to the palette. Colours far from every palette colour (an advert, a tent, a
// kit) are left as they are; colours marked with keep() (the sprites') are never touched.
export class Quantizer {
  constructor(pal, { amp = (globalThis.PXAMP ?? 0), pass = 34 } = {}) {
    this.pal = pal; this.amp = amp; this.pass = 9 * pass * pass;
    this.lut = new Int32Array(1 << 18).fill(-1);
    this.keepBits = new Uint8Array(1 << 21);
  }
  keep(rgb) { this.keepBits[rgb >>> 3] |= 1 << (rgb & 7); }
  kept(rgb) { return (this.keepBits[rgb >>> 3] & (1 << (rgb & 7))) !== 0; }
  // the palette colour for (r, g, b) as 0xRRGGBB, or -2 to leave it
  nearest(r, g, b) {
    let best = -2, bd = this.pass;
    const c = [r, g, b];
    for (const q of this.pal) { const d = dist2(c, q); if (d < bd) { bd = d; best = (q[0] << 16) | (q[1] << 8) | q[2]; } }
    return best;
  }
  // img: ImageData; (ox, oy) shift the dither pattern so it moves with the ground
  apply(img, ox = 0, oy = 0) {
    if (!this.amp) return this.applyFlat(img);
    const d = img.data, w = img.width, h = img.height, lut = this.lut, kb = this.keepBits, amp = this.amp;
    for (let y = 0; y < h; y++) {
      const row = ((y + oy) & 3) * 4;
      for (let x = 0, i = y * w * 4; x < w; x++, i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const rgb = (r << 16) | (g << 8) | b;
        if (kb[rgb >>> 3] & (1 << (rgb & 7))) continue;
        const t = BAYER[row + ((x + ox) & 3)] * amp;
        const rr = clamp(r + t, 0, 255) >> 2, gg = clamp(g + t, 0, 255) >> 2, bb = clamp(b + t, 0, 255) >> 2;
        const key = (rr << 12) | (gg << 6) | bb;
        let v = lut[key];
        if (v === -1) v = lut[key] = this.nearest((rr << 2) + 2, (gg << 2) + 2, (bb << 2) + 2);
        if (v === -2) continue;
        d[i] = v >> 16; d[i + 1] = (v >> 8) & 255; d[i + 2] = v & 255;
      }
    }
    return img;
  }
  // no dither: whole pixels at a time, and a run of one colour is looked up once
  applyFlat(img) {
    const px = new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height);
    const lut = this.lut, kb = this.keepBits;
    let last = -1, put = -1;
    for (let i = 0; i < px.length; i++) {
      const v = px[i];
      if (v === last) { if (put !== -1) px[i] = put; continue; }
      last = v; put = -1;
      const r = v & 255, g = (v >>> 8) & 255, b = (v >>> 16) & 255, rgb = (r << 16) | (g << 8) | b;
      if (kb[rgb >>> 3] & (1 << (rgb & 7))) continue;
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      let q = lut[key];
      if (q === -1) q = lut[key] = this.nearest((r & 252) + 2, (g & 252) + 2, (b & 252) + 2);
      if (q === -2) continue;
      put = ((v & 0xff000000) | ((q & 255) << 16) | (q & 0xff00) | (q >>> 16)) >>> 0;
      px[i] = put;
    }
    return img;
  }
}

// --- sprites --------------------------------------------------------------------------------
// The commonest colour among each block of ss x ss subpixels, if at least `cover` of them
// are covered: a downsample with no blending, so thin limbs stay one pixel wide and solid.
// src: Uint32Array (RGBA little-endian) of size (w*ss) x (h*ss). Returns Uint32Array w x h.
export function modeDown(src, w, h, ss, cover) {
  const W = w * ss, out = new Uint32Array(w * h), n2 = ss * ss;
  const cols = new Uint32Array(n2), cnt = new Uint8Array(n2);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    let n = 0, k = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0, j = (py * ss + sy) * W + px * ss; sx < ss; sx++, j++) {
      const v = src[j];
      if (v >>> 24 < 128) continue;
      n++;
      const o = (v | 0xff000000) >>> 0;
      let f = 0;
      for (; f < k; f++) if (cols[f] === o) { cnt[f]++; break; }
      if (f === k) { cols[k] = o; cnt[k++] = 1; }
    }
    if (n < cover) continue;
    let bi = 0;
    for (let f = 1; f < k; f++) if (cnt[f] > cnt[bi]) bi = f;
    out[py * w + px] = cols[bi];
  }
  return out;
}

// A darker edge round a sprite: each empty pixel next to the figure takes a deep shade of the
// colour beside it, so the figure reads against grass, mud or track. `sides` limits it
// (e.g. no outline on top of a figure lit from above).
export function outline(px, w, h, k = 0.62) {
  const out = px.slice(), ink = [26, 20, 28];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (px[i] >>> 24) continue;
    let v = 0;
    if (x > 0 && px[i - 1] >>> 24) v = px[i - 1];
    else if (x < w - 1 && px[i + 1] >>> 24) v = px[i + 1];
    else if (y < h - 1 && px[i + w] >>> 24) v = px[i + w];
    else if (y > 0 && px[i - w] >>> 24) v = px[i - w];
    if (!v) continue;
    const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
    out[i] = (0xff000000 | (Math.round(b + (ink[2] - b) * k) << 16) | (Math.round(g + (ink[1] - g) * k) << 8) | Math.round(r + (ink[0] - r) * k)) >>> 0;
  }
  return out;
}

// rgb (0xRRGGBB) of every opaque colour in a sprite
export function spriteColours(px) {
  const s = new Set();
  for (const v of px) if (v >>> 24) s.add(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255));
  return s;
}

let scratch = null;
// Draw `draw(ctx)` into a w x h sprite (art pixels), baked as above. Returns a canvas.
export function bake(w, h, draw, o = {}) {
  w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
  const px = bakePx(w, h, draw, o);
  if (o.onColours) o.onColours(spriteColours(px));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0);
  return c;
}
// the same, as pixels (Uint32Array, w x h)
export function bakePx(w, h, draw, { ss = 3, cover = 3, line = true } = {}) {
  const W = w * ss, H = h * ss;
  if (!scratch || scratch.width < W || scratch.height < H) {
    scratch = document.createElement('canvas');
    scratch.width = Math.max(W, scratch?.width || 0, 64); scratch.height = Math.max(H, scratch?.height || 0, 64);
    scratch.x = scratch.getContext('2d', { willReadFrequently: true });
  }
  const x = scratch.x;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
  x.setTransform(ss, 0, 0, ss, 0, 0);
  x.save(); draw(x); x.restore();
  const src = new Uint32Array(x.getImageData(0, 0, W, H).data.buffer);
  const px = modeDown(src, w, h, ss, cover);
  return line ? outline(px, w, h) : px;
}

// --- the run cycle --------------------------------------------------------------------------
export const FRAMES = 8;
// which of the 8 frames a gait phase shows, and the phase that frame is drawn at
export const frameOf = (phase) => (((Math.floor((phase / (Math.PI * 2)) * FRAMES) % FRAMES) + FRAMES) % FRAMES);
export const phaseOf = (f) => ((f + 0.5) / FRAMES) * Math.PI * 2;
// sprite sizes come in bands (art pixels per metre), so a runner a little nearer or further
// re-uses a sprite rather than being scaled into mush
export function band(k) {
  if (k < 14) return Math.max(1, Math.round(k));
  return Math.round(14 * 1.06 ** Math.round(Math.log(k / 14) / Math.log(1.06)));
}

// --- flat colour ----------------------------------------------------------------------------
// Flatten a picture (a cloud tile, a far tree line, a sky) into n flat colours with hard edges,
// as a pixel artist would paint it: the colours are found by k-means, starting from the
// picture's own light-to-dark spread, and each pixel's alpha is snapped to the nearest of
// `alpha` (so a soft edge becomes a step). Works on the pixel data in place.
export function posterizeData(d, n, { alpha = [0, 1] } = {}) {
  // each alpha level snapped, by table
  const A = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    const a = v / 255;
    let best = alpha[0];
    for (const l of alpha) if (Math.abs(l - a) < Math.abs(best - a)) best = l;
    A[v] = Math.round(best * 255);
  }
  const on = new Int32Array(d.length >> 2);
  let m = 0;
  for (let j = 3; j < d.length; j += 4) { const a = A[d[j]]; d[j] = a; if (a) on[m++] = j - 3; }
  if (!m) return [];
  const step = Math.max(1, Math.floor(m / 3000)), S = [];
  for (let k = 0; k < m; k += step) { const j = on[k]; S.push([d[j], d[j + 1], d[j + 2]]); }
  const lum = (p) => p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
  S.sort((p, q) => lum(p) - lum(q));
  let C = Array.from({ length: Math.min(n, S.length) }, (_, i) => S[Math.floor(((i + 0.5) / Math.min(n, S.length)) * S.length)].slice());
  const near = (p) => { let bi = 0, bd = Infinity; for (let i = 0; i < C.length; i++) { const e = dist2(p, C[i]); if (e < bd) { bd = e; bi = i; } } return bi; };
  for (let it = 0; it < 6; it++) {
    const sum = C.map(() => [0, 0, 0, 0]);
    for (const p of S) { const s = sum[near(p)]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    C = C.map((q, i) => (sum[i][3] ? sum[i].slice(0, 3).map((v) => Math.round(v / sum[i][3])) : q));
  }
  // every pixel to its nearest colour (the same as near(), without making an array a pixel)
  const nearRGB = (r, g, b) => { let bi = 0, bd = Infinity; for (let i = 0; i < C.length; i++) { const c = C[i], dr = r - c[0], dg = g - c[1], db = b - c[2], e = 2 * dr * dr + 4 * dg * dg + 3 * db * db; if (e < bd) { bd = e; bi = i; } } return bi; };
  // each colour met is looked up once, in a table keyed by rgb (open addressing)
  let cap = 4096, keys = new Int32Array(cap).fill(-1), vals = new Uint8Array(cap), used = 0;
  const slot = (key) => { let h = Math.imul(key, 0x9e3779b1) >>> 0; for (h &= cap - 1; keys[h] !== -1 && keys[h] !== key; h = (h + 1) & (cap - 1)); return h; };
  let last = -1, q = null;
  for (let k = 0; k < m; k++) {
    const j = on[k], key = (d[j] << 16) | (d[j + 1] << 8) | d[j + 2];
    if (key !== last) {
      last = key;
      let h = slot(key);
      if (keys[h] === -1) {
        if (++used > cap >> 1) {
          const ok = keys, ov = vals; cap <<= 1; keys = new Int32Array(cap).fill(-1); vals = new Uint8Array(cap);
          for (let i = 0; i < ok.length; i++) if (ok[i] !== -1) { const h2 = slot(ok[i]); keys[h2] = ok[i]; vals[h2] = ov[i]; }
          h = slot(key);
        }
        keys[h] = key; vals[h] = nearRGB(d[j], d[j + 1], d[j + 2]);
      }
      q = C[vals[h]];
    }
    d[j] = q[0]; d[j + 1] = q[1]; d[j + 2] = q[2];
  }
  return C;
}
export function posterize(c, n, o) {
  if (!c || !c.width || !c.height) return c;
  const x = c.getContext('2d'), img = x.getImageData(0, 0, c.width, c.height);
  posterizeData(img.data, n, o);
  x.putImageData(img, 0, 0);
  return c;
}
