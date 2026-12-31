// Scenery drawn pixel by pixel for the pixel style: trees by species, lit from the sun's side,
// built from leaf clumps with dithered shading and a dark edge on the shadow side; nothing
// here is a filtered copy of a smooth drawing. Everything is seeded, and the same tree drawn
// at another size keeps its shape, so a tree coming closer never changes into another tree.

import { RNG, clamp, hexToRgb } from '../util.js';
import { ramp } from './pixel.js';
import { leavesNow } from './leafFile.js';
import { ART, AW, CROWNS, SH, SW, brushSteps, halfArt } from './brushArt.js';
import { TAU, hash } from './sceneryShared.js';
import { LIGHT, SET } from './look.js';

/** @typedef {import('./sceneryShared.js').Seg} Seg */
/** @typedef {[number, number, number, number, number]} Limb [x0, y0, x1, y1, width], plan units */
/** @typedef {{ kind: string, seed: number, wk: number, cx: number }} PlanBase wk: width over height */
/** @typedef {PlanBase & { form: 'conifer', tiers: number, lean: number, bot: number, col: string }} ConiferPlan */
/** @typedef {PlanBase & { form: 'palm', bend: number, fronds: { a: number, L: number, droop: number }[] }} PalmPlan */
/** @typedef {PlanBase & { form: 'bare', fork: number, limbs: Limb[] }} BarePlan */
/**
 * A broadleaf crown: leaf clumps [x, y, r] and holes [x, y, r] in plan units, two leaf colors.
 * @typedef {PlanBase & { form: 'crown', fork: number, limbs: Limb[], crown: { crx: number, cry: number, ccy: number },
 *   clumps: number[][], cols: string[], altK: number, salt: number }} CrownPlan
 */
/** @typedef {{ of: 'bush' | 'fern' | 'thicket' | 'sapling', k: number, x: number, y: number, h: number, wk: number, lit: number, flip: boolean, col: string, green: boolean }} PlantPart
 *   one plant in the picture: where its middle and foot are and how tall (shares of the picture), which of its kind, how much lighter */
/** @typedef {PlanBase & { form: 'plant', parts: PlantPart[] }} PlantPlan what grows under the trees */
/** @typedef {ConiferPlan | PalmPlan | BarePlan | CrownPlan | PlantPlan} TreePlan */
/** @typedef {(x: number, y: number, u: number) => number} Shader color at (x, y), u across the line -1..1 */

const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#a8662a', '#c97a2c', '#9a7a2a'];
const SUMMER = ['#5d7f3a', '#6b8a3e', '#4f7436', '#7c8f3e'];
/** the brush in a winter wood, as it is from behind (chaseGL.js underJob) */ const WINTER = ['#5c4e3e', '#685a44', '#544e3c', '#4a5632'];
/** packed color for a Uint32Array over ImageData (little-endian RGBA) @param {number[]} rgb */
const pk = (rgb) => (0xff000000 | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0]) >>> 0;
/** @param {string} hex @param {number} n @param {number} dark @param {number} light @returns {number[]} */
const tones = (hex, n, dark, light) => ramp(hex, n, dark, light).map(pk);
/** a leaf's five tones @param {string} hex @param {number} [k] */
const leafTones = (hex, k = 1) => LIGHT.map((l) => pk(hexToRgb(hex).map((v) => Math.min(255, Math.round(v * l * k)))));
/** @type {Record<string, string | undefined>} */
const BARK = { birch: '#a59e8e', eucalyptus: '#c2b49a', palm: '#8a7558', conifer: '#4a3a2e' };
/** @param {TreePlan} P */
const barkHex = (P) => BARK[P.kind] ?? '#54443a';
// by species: width over height, limbs from the fork and their length; trunk width by form
/** @type {Record<string, number | undefined>} */
const WIDTH = { conifer: 0.4, birch: 0.55, maple: 0.85, broad: 1.15, poplar: 0.3, palm: 0.8, eucalyptus: 0.85, bare: 0.8, oak: 1.3, bush: 1.15, fern: 1.7, thicket: 1.1, sapling: 0.55, brush: 2.4, wall: 0.95 };
/** @type {Record<string, number | undefined>} */
const LIMBS = { poplar: 4, birch: 4, eucalyptus: 3, oak: 5 };
/** @type {Record<string, number | undefined>} */
const LIMB_LEN = { poplar: 0.4, bare: 0.25, oak: 0.3 };
/** @type {Record<string, number | undefined>} */
const TRUNK = { conifer: 0.03, bare: 0.04 };

// a small pixel canvas
class Pix {
  /** @param {number} w @param {number} h */
  constructor(w, h) {
    this.w = Math.max(1, Math.ceil(w));
    this.h = Math.max(1, Math.ceil(h));
    this.d = new Uint32Array(this.w * this.h);
    /** @type {Uint16Array | undefined} the last thick line over each pixel, by its number (line) */ this.by = undefined;
    this.nBy = 0;
  }
  /** @param {number} x @param {number} y @param {number} c */
  set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  /** @param {number} x @param {number} y */
  get(x, y) { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  /**
   * a line wd pixels thick, in a fixed color or one from a shader @param {Seg} s @param {number} wd
   * @param {number | Shader} col
   */
  line([x0, y0, x1, y1], wd, col) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), r = wd / 2;
    const at = typeof col === 'function' ? col : () => col, { w, h, d } = this;
    if (wd <= 1.2) {
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
        if (x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = at(x, y, 0);
      }
      return;
    }
    // from the last of it back, a pixel once painted left: what painting it all in order ends as, each shaded once
    const by = (this.by ??= new Uint16Array(w * h)), id = ++this.nBy, a = Math.floor(-r), b = Math.ceil(r), r2 = r * r + 0.3;
    for (let i = n; i >= 0; i--) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      for (let dx = b; dx >= a; dx--) for (let dy = b; dy >= a; dy--) {
        if (dx * dx + dy * dy > r2) continue;
        const px = Math.round(x + dx), py = Math.round(y + dy), k = py * w + px;
        if (px < 0 || py < 0 || px >= w || py >= h || by[k] === id) continue;
        by[k] = id; d[k] = at(px, py, clamp(dx / Math.max(0.5, r), -1, 1));
      }
    }
  }
  canvas() {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    c.getContext('2d', { willReadFrequently: true })?.putImageData(new ImageData(new Uint8ClampedArray(this.d.buffer), this.w, this.h), 0, 0);
    return c;
  }
  /**
   * darken the figure's edge pixels that face away from the light (sx, sy: the light's side) @param {number} dark
   * @param {number} sx @param {number} sy
   */
  rim(dark, sx, sy) {
    const { w, h, d } = this, out = d.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      const a = x - sx, b = y - sy;
      if ((sx && (a < 0 || a >= w || !d[y * w + a])) || b < 0 || b >= h || !d[b * w + x]) out[i] = dark;
    }
    this.d = out;
  }
}

// --- trees ----------------------------------------------------------------------------------
/**
 * The tree's shape, worked out once from its seed in units of its height, so it can be drawn
 * at any size and stay the same tree.
 * @param {string} kind @param {number} seed @param {boolean} autumn @param {boolean} [winter] the leaves are down (for brush) @returns {TreePlan}
 */
export function treePlan(kind, seed, autumn, winter = false) {
  const R = new RNG(seed);
  const wk = WIDTH[kind] ?? 0.95;
  const cx = 0.5 + R.range(-0.03, 0.03);
  if (kind === 'bush' || kind === 'fern' || kind === 'brush' || kind === 'wall') return plantPlan(R, kind, seed, winter ? WINTER : SUMMER);
  if (kind === 'conifer') {
    return { form: 'conifer', kind, seed, wk, cx, tiers: R.int(6, 9), lean: R.range(-0.02, 0.02),
        bot: R.range(0.6, 0.84), col: R.pick(PINES) };
  }
  if (kind === 'palm') {
    const bend = R.range(-0.12, 0.12), n = R.int(8, 11);
    return { form: 'palm', kind, seed, wk, cx, bend,
        fronds: Array.from({ length: n },
            (_, i) => ({ a: (i / n) * TAU + R.range(-0.2, 0.2), L: R.range(0.3, 0.42), droop: R.range(0.6, 1.1) })) };
  }
  const euc = kind === 'eucalyptus', poplar = kind === 'poplar', bare = kind === 'bare', oak = kind === 'oak';
  // branches: from the fork, as fractions of the height (y up from the ground)
  let fork = 0.12;
  if (oak) fork = R.range(0.14, 0.2); // a coast live oak: a short trunk, the limbs spreading low
  else if (!poplar) fork = euc ? R.range(0.34, 0.44) : R.range(0.24, 0.32);
  /** @type {Limb[]} */
  const limbs = [];
  /** @param {number} x @param {number} y @param {number} ang @param {number} len @param {number[]} wd [width, depth] */
  const limb = (x, y, ang, len, [w, d]) => {
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    limbs.push([x, y, ex, ey, w]);
    if (d <= 0) return;
    const n = bare && d <= 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      let a = ang + R.range(-0.7, 0.7) * (poplar ? 0.4 : 1);
      // a winter oak or sycamore: the branches climb, so the crown is a dome, not a flat-topped umbrella
      if (bare) a += (Math.PI / 2 - a) * 0.45;
      limb(ex, ey, a, len * R.range(bare ? 0.62 : 0.55, bare ? 0.8 : 0.75), [w * 0.62, d - 1]);
    }
  };
  const nL = LIMBS[kind] ?? R.int(3, 4);
  for (let i = 0; i < nL; i++) {
    const a = Math.PI / 2 + (i - (nL - 1) / 2) * (poplar ? 0.12 : oak ? R.range(0.42, 0.5) :
        R.range(bare ? 0.26 : 0.38, bare ? 0.4 : 0.55)) +
        R.range(-0.1, 0.1);
    const len = LIMB_LEN[kind] ?? 0.22;
    limb(cx, fork, a, len * R.range(0.9, 1.15), [bare ? 0.023 : 0.035, bare ? 4 : 2]);
  }
  if (bare) return { form: 'bare', kind, seed, wk, cx, fork, limbs };
  return { form: 'crown', kind, seed, wk: wk * 1.18, cx, fork, limbs, ...crownPlan(R, { kind, wk, cx, fork, limbs }, autumn) };
}

/**
 * The crown: leaf clumps around the limb ends and through it, holes, and leaf colors (fall
 * colors where the course has fall trees, else greens).
 * @param {RNG} R @param {{ kind: string, wk: number, cx: number, fork: number, limbs: Limb[] }} P
 * @param {boolean} autumn
 */
function crownPlan(R, { kind, wk, cx, fork, limbs }, autumn) {
  const euc = kind === 'eucalyptus', poplar = kind === 'poplar';
  const crx = wk * (poplar ? 0.4 : 0.46), ccy = poplar ? 0.56 : 0.62;
  let cry = 0.34, rk = 0.36, nC = 14;
  if (kind === 'oak') { cry = 0.36; rk = 0.42; nC = 26;; } // a low dense dome, dark
  else if (poplar) { cry = 0.42; rk = 0.45; nC = 18;; } else if (euc) { cry = 0.36; rk = 0.3; nC = 18;; } // wispy, hanging, gappy
  const r0 = Math.min(crx, cry) * rk;
  const clumps = limbs.map(([, , ex, ey]) => [ex + R.range(-1, 1) * crx * 0.12, ey + R.range(-0.4, 1) * cry * 0.12,
      r0 * R.range(0.75, 1.1)]);
  for (let i = 0; i < nC; i++) {
    const a = R.range(0, TAU), d = Math.sqrt(R.next()) * 0.82;
    clumps.push([cx + Math.cos(a) * d * crx, ccy + Math.sin(a) * d * cry, r0 * R.range(0.7, 1.05)]);
  }
  for (const q of clumps) {
    q[0] = clamp(q[0], 0.5 - wk / 2 + q[2] * 1.1, 0.5 + wk / 2 - q[2] * 1.1);
    q[1] = clamp(q[1], fork + q[2] * 0.6, 1 - q[2] * 1.05);
  }
  if (kind === 'broad') { // (an oak's shelves)
    clumps.length = 0; for (const [u, v, q] of [[0.05, 0.62, 0.42], [-0.5, 0.42, 0.42], [0.52, 0.3, 0.42], [-0.66, 0, 0.36], [0.64, -0.14, 0.38], [-0.05, 0.05, 0.42], [-0.4, -0.45, 0.34], [0.3, -0.5, 0.32]]) clumps.push([cx + u * crx, ccy + v * cry, Math.min(crx, cry) * q * R.range(0.9, 1.1)]);
  } else if (kind === 'birch') { for (const q of clumps) q[2] *= 0.72; }
  const K3 = /** @type {Record<string, number>} */ ({ maple: 0, broad: 1, birch: 3 })[kind], set = autumn ? SET.fall : SET.green;
  const cols = K3 !== undefined ? [set[K3], set[K3]] : kind === 'oak' ? [R.pick(['#3b4f2d', '#425632', '#36482a']), R.pick(['#4f6238', '#33442a'])] :
    leafCols(R, euc, autumn);
  return { crown: { crx, cry, ccy: kind === 'oak' ? 0.56 : ccy }, clumps, cols, altK: R.range(0.15, 0.4),
      salt: R.int(0, 1e6) };
}
/** @param {RNG} R @param {boolean} euc @param {boolean} autumn @returns {string[]} */
function leafCols(R, euc, autumn) {
  if (!euc) { const L = autumn ? SET.fall : SET.green; const c = R.pick(L.filter((_, i) => i !== 2)); return [c, c]; }
  if (euc) return [R.pick(['#55654a', '#5e6c4e', '#4c5c44']), R.pick(['#6a7458', '#4a5a40'])]; // dusty blue-olive
  if (!autumn) return [R.pick(SUMMER), R.pick(SUMMER)];
  return [R.pick(AUTUMN), R.chance(0.4) ? R.pick(['#6d8a3a', '#7c8f3e', '#8a8f3a']) : R.pick(AUTUMN)];
}

/**
 * Draw a planned tree h pixels tall. sunDir: -1 light from the left, 1 from the right.
 * @param {TreePlan} P @param {number} h @param {number} [sunDir] @returns {HTMLCanvasElement}
 */
export function pixelTree(P, h, sunDir = 1) {
  h = Math.max(6, Math.round(h));
  const px = new Pix(Math.max(3, Math.round(h * P.wk) + 2), h);
  const bark = tones(barkHex(P), 4, 0.7, 0.45);
  /** @type {Shader} */
  const barkAt = (x, y, u) => {
    let t = 1.6 + u * sunDir * 1.3 + (hash(x >> 0, y >> 1, 7) - 0.5) * 0.9;
    if (P.kind === 'eucalyptus' && hash(x >> 1, y >> 2, 9) < 0.4) t -= 1.2; // peeling bark, gray and tan strips
    return bark[clamp(Math.round(t), 0, 3)];
  };
  switch (P.form) {
    case 'conifer': conifer(px, P, sunDir, barkAt, bark); break;
    case 'palm': palm(px, P, sunDir, [bark[0], barkAt]); break;
    case 'bare': { // (its twigs light up on the sun's side and dark low down and away from it, as leaves are)
      const w = tones('#6e5d4f', 5, 0.62, 0.5), { w: W } = px;
      limbsOf(px, P, barkAt, (x, y) => w[clamp(Math.round(2.6 - (y / h) * 4.6 + ((x - W / 2) / W) * sunDir * 2.6 + (h > 30 ? hash(x >> 2, y >> 2, 5) : 0.5)), 0, 4)]);
      break;
    }
    case 'plant': plant(px, P, sunDir); break;
    case 'crown': { // (its limbs show through the gaps, its trunk stands before the leaves behind it)
      const wood = new Pix(px.w, px.h);
      limbsOf(wood, P, barkAt, bark[0]);
      crown(px, P, sunDir, bark);
      for (let i = 0; i < px.d.length; i++) px.d[i] ||= wood.d[i];
    }
  }
  return px.canvas();
}

/** a pine's greens, far enough apart for one to stand out from the next */ const PINES = ['#24392f', '#2a4030', '#34503a', '#46633f'];
/** Boughs of needles all the way up, each layer over the one below it, cut to a point: every layer goes out as it comes down, light at its
 * tips and dark where the one above shades it. @param {Pix} px @param {ConiferPlan} P @param {number} sunDir @param {Shader} barkAt @param {number[]} bark */
function conifer(px, P, sunDir, barkAt, bark) {
  const { w, h } = px, leaf = leafTones(P.col, 1.2), cx = w / 2 + P.lean * h, bot = h * P.bot; // forest pines are bare low down
  const wood = new Pix(w, h), n = P.tiers + 3;
  wood.line([cx, h - 1, cx, h * 0.04], Math.max(1, h * 0.03), barkAt);
  for (let k = 0; k < 4; k++) { // (a few dead limbs under them)
    const y = bot + (h - bot) * hash(k, 1, P.seed) * 0.5, l = w * (0.1 + hash(k, 2, P.seed) * 0.14) * (k & 1 ? 1 : -1);
    wood.line([cx, y, cx + l, y + Math.abs(l) * 0.15], 1, bark[0]);
  }
  /** how far down its layer a row is, 0 to 1 @param {number} y */
  const down = (y) => { const q = (y / bot) * P.tiers + P.seed * 0.37; return q - Math.floor(q); };
  for (let i = 0; i < n; i++) {
    const f = (i + 0.6) / n, half = (w / 2 - 1) * f, m = Math.max(1, Math.round(1 + f * 2.4)), s = Math.max(3, (half * 1.5) / m + h * 0.035);
    for (let k = 0; k < m; k++) {
      const u = m > 1 ? (k / (m - 1)) * 2 - 1 : 0, sd = P.seed + i * 11 + k, x = cx + u * Math.max(0, half - s * 0.8) + (hash(sd, 3) - 0.5) * s * 0.5;
      putLeaves(px, ART.needles, Math.floor(hash(sd, 4) * 8), { x, y: bot * f + s * (0.75 + hash(sd, 5) * 0.4 + Math.abs(u) * 0.2), w: s * 2, h: s * 1.7, flip: hash(sd, 6) < 0.5, pal: leaf, wood: bark,
        across: sunDir * 1.4 / w, lit: (b) => (-cx / (w / 2)) * sunDir * 0.7 + (down(b) - 0.55) * 0.9 });
    }
  }
  for (let y = 0; y < Math.min(h, bot); y++) {
    const out = (w / 2 - 1) * (y / bot) * (0.74 + 0.26 * down(y)) + 0.6;
    for (let x = 0; x < w; x++) if (Math.abs(x - cx) > out + hash(y * w + x, 9, P.seed) * h * 0.012) px.d[y * w + x] = 0;
  }
  for (let i = 0; i < px.d.length; i++) px.d[i] ||= wood.d[i];
}

/** @param {Pix} px @param {PalmPlan} P @param {number} sunDir @param {[number, Shader]} bark [ring color, shader] */
function palm(px, P, sunDir, [ring, barkAt]) {
  const { w, h } = px, leaf = tones('#5f7a3a', 5, 0.7, 0.5);
  const tx = (/** @type {number} */ v) => w / 2 + Math.sin(v * 2.2) * P.bend * h;
  const Y = (/** @type {number} */ v) => h - 1 - v * h;
  for (let v = 0; v < 0.78; v += 1 / h) px.line([tx(v), Y(v), tx(v), Y(v)], Math.max(1, h * 0.035),
      (x, y, u) => (Math.round(v * h) % 4 === 0 ? ring : barkAt(x, y, u)));
  const hx = tx(0.78), hy = Y(0.78);
  for (const f of P.fronds) {
    let x = hx, y = hy;
    const steps = Math.round(f.L * h), lit = Math.cos(f.a) * sunDir > 0 ? 3 : 1;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      x += Math.cos(f.a); y += -Math.sin(f.a) * 0.5 + t * f.droop;
      px.set(Math.round(x), Math.round(y), leaf[clamp(lit - (t > 0.7 ? 1 : 0), 0, 4)]);
      if (t > 0.15 && i % 2 === 0) px.set(Math.round(x), Math.round(y + 1), leaf[clamp(lit - 1, 0, 4)]);
      if (t > 0.2 && t < 0.85) px.set(Math.round(x - Math.sin(f.a)), Math.round(y + Math.cos(f.a) * 0.5 + 1),
          leaf[clamp(lit - 2, 0, 4)]);
    }
  }
}

/**
 * The trunk and limbs; a bare tree also gets a haze of fine twigs around its outer branches.
 * @param {Pix} px @param {BarePlan | CrownPlan} P @param {Shader} barkAt @param {number | Shader} twig
 */
function limbsOf(px, P, barkAt, twig) {
  const { w, h } = px, X = (/** @type {number} */ u) => (P.cx - 0.5) * h + w / 2 + (u - P.cx) * h;
  const Y = (/** @type {number} */ v) => h - 1 - v * h;
  const tw = Math.max(1, h * (P.form === 'bare' ? 0.036 : 0.045)), cx = X(P.cx);
  for (let y = h - 1; y >= Y(P.fork) - tw; y--) {
    const flare = y > h - 1 - tw * 1.5 ? 1 + ((y - (h - 1 - tw * 1.5)) / (tw * 1.5)) * 0.7 : 1;
    const half = (tw / 2) * flare * (1 - (h - 1 - y) / h * 0.3);
    for (let x = Math.floor(cx - half); x <= cx + half; x++) px.set(x, y,
        barkAt(x, y, clamp((x - cx) / Math.max(0.5, half), -1, 1)));
  }
  for (const [x0, y0, x1, y1, lw] of P.limbs) {
    // in a small bare tree, a branch thinner than a third of a pixel is mostly left out, so the
    // crown reads as a see-through haze of twigs and not a solid cap
    if (P.form === 'bare' && lw * h < 0.33 && hash(x1 * 977, y1 * 613, 3) > (lw * h) / 0.33) continue;
    px.line([X(x0), Y(y0), X(x1), Y(y1)], Math.max(1, lw * h), P.form === 'bare' && lw * h < 1.6 ? twig : barkAt);
  }
  if (P.form !== 'bare' || h < 40) return;
  // a small tree's twigs would fill in solid at a pixel wide each: fewer of them, so it stays see-through
  const nT = Math.round(clamp(h / 12, 1, 9));
  for (const [, , ex, ey] of P.limbs) for (let k = 0; k < nT; k++) {
    const a = hash(ex * 1000, ey * 1000, k) * TAU, L = 0.03 + hash(ex * 900, ey * 700, k + 9) * 0.075;
    px.line([X(ex), Y(ey), X(ex + Math.cos(a) * L * 0.6), Y(ey + Math.abs(Math.sin(a)) * L)], 1, twig);
  }
}

/** the leaves' pictures (brushArt.js; codes), and at half, a quarter and an eighth of the size; made once @type {Uint8Array[] | null} */ let leafArt = null;
/** @returns {Uint8Array[]} */
export function leaves() {
  while (!leafArt) leafStep();
  return leafArt;
}
/** @type {Generator<void, Uint8Array[]> | null} */ let leafG = null;
/** one of the leaves' pictures made: true once they all are. (All in one go, 45 ms, held up the page) */
export function leafStep() {
  if (leafArt) return true;
  const r = (leafG ??= leafSteps()).next();
  if (r.done) { leafArt = r.value; leafG = null; }
  return !!r.done;
}
function* leafSteps() {
  const made = leavesNow(); // (their file here: nothing to paint)
  if (made) return made.slice(0, 4).map((a, k) => codes(a.subarray(0, (AW >> k) * (CROWNS * SH >> k) * 4)));
  const art = [(yield* brushSteps(false)).subarray(0, AW * CROWNS * SH * 4)];
  for (let k = 0, w = AW, h = CROWNS * SH; k < 3; k++, w >>= 1, h >>= 1) { yield; art.push(halfArt(art[k], w, h, k)); }
  yield;
  return art.map(codes);
}
/** a picture's pixels in a byte each: 0 nothing, 1 and 2 dark and light wood, from 3 up a leaf, how light it is @param {Uint8Array} A */
function codes(A) {
  const C = new Uint8Array(A.length >> 2);
  for (let i = 0, o = 0; i < C.length; i++, o += 4) if (A[o + 3]) C[i] = A[o + 1] > 127 ? (A[o] > 90 ? 2 : 1) : 3 + A[o];
  return C;
}
/** the picture's column at each of the pixels across (putLeaves) */ let COL = new Uint8Array(512);
/**
 * One of the leaves' pictures put down behind what is there already: its leaves in pal's five shades, its wood in wood's.
 * @param {Pix} px @param {number[]} cell its picture (ART) @param {number} k which of them
 * @param {{ x: number, y: number, w: number, h: number, flip: boolean, pal: number[], wood: number[], lit: (y: number) => number, across?: number }} o
 *   x: its middle, y: its foot, w and h: how big (pixels), lit: how much lighter it is in a row of px, at its left end, and across: how much more
 *   for each pixel from there
 */
function putLeaves(px, [c, r, n, tall], k, { x, y, w, h, flip, pal, wood, lit, across = 0 }) {
  const lv = clamp(Math.round(Math.log2(SW / w)), 0, 3), A = leaves()[lv], cw = SW >> lv, ch = (SH * tall) >> lv, aw = AW >> lv;
  const x0 = Math.round(x - w / 2), y0 = Math.round(y - h), ox = (c + (k % n)) * cw, oy = (r * SH) >> lv, nw = Math.max(1, Math.round(w)), nh = Math.max(1, Math.round(h));
  if (COL.length < nw) COL = new Uint8Array(nw * 2);
  for (let i = 0; i < nw; i++) { const u = Math.floor(((i + 0.5) / nw) * cw); COL[i] = flip ? cw - 1 - u : u; }
  const d = px.d, i0 = Math.max(0, -x0), i1 = Math.min(nw, px.w - x0);
  for (let j = Math.max(0, -y0); j < nh && y0 + j < px.h; j++) {
    const row = (oy + Math.floor(((j + 0.5) / nh) * ch)) * aw + ox, to = (y0 + j) * px.w + x0, up = lit(y0 + j) + x0 * across + 0.5;
    for (let i = i0; i < i1; i++) {
      if (d[to + i]) continue;
      const q = A[row + COL[i]];
      if (!q) continue;
      if (q < 3) { d[to + i] = wood[q - 1]; continue; }
      const t = (q - 3) / 60 + up + i * across;
      d[to + i] = pal[t < 1 ? 0 : t >= 4 ? 4 : t | 0];
    }
  }
}
/** a clump is all of it as light as its middle: lit row by row, they all changed tone in the same row, a line across the leaves @param {number} v @returns {() => number} */
const one = (v) => () => v;
/**
 * The crown: boughs of leaves, the ones in the light first (each is put down behind those there already), then the limbs.
 * @param {Pix} px @param {CrownPlan} P @param {number} sunDir @param {number[]} bark
 */
function crown(px, P, sunDir, bark) {
  const { w, h } = px, X = (/** @type {number} */ u) => (P.cx - 0.5) * h + w / 2 + (u - P.cx) * h;
  const Y = (/** @type {number} */ v) => h - 1 - v * h;
  const { crx, ccy } = P.crown, lx = sunDir * 0.6, ly = -0.8, cx0 = X(P.cx), cy0 = Y(ccy), wide = crx * h;
  const colA = leafTones(P.cols[0]), colB = leafTones(P.cols[1]), hard = 0.6;
  const across = lx * hard / wide, lit = (/** @type {number} */ y) => ((y - cy0) * ly - cx0 * lx) * hard / wide; // (less than a tone each way, for every bough to keep its own light top and dark foot)
  const clumps = P.clumps.map((q, i) => ({ q, i, s: ((q[0] - P.cx) * lx - (q[1] - ccy) * ly) / crx }));
  clumps.sort((a, b) => b.s - a.s);
  for (const { q, i } of clumps) {
    const r = Math.max(2, q[2] * h * 1.42);
    putLeaves(px, ART.clump, Math.floor(hash(i, 5, P.salt) * 8), { x: clamp(X(q[0]), Math.min(r, w / 2), Math.max(w - r, w / 2)), y: Math.max(2 * r, Y(q[1]) + r), w: r * 2, h: r * 2, flip: hash(i, 6, P.salt) < 0.5,
      pal: hash(i, 3, P.salt) < P.altK ? colB : colA, wood: bark, lit: one(lit(Y(q[1])) + X(q[0]) * across) });
  }
}
/** how much of the roof, from the top, has no gap in it */ export const ROOF_SOLID = 0.42;
/**
 * The roof of the woods from below, for the side view: boughs of the trees' own leaves, the lowest darkest, its lower edge in and out;
 * it goes on into itself at the sides. @param {HTMLCanvasElement} c
 * @param {{ seed: number, trees: string, autumn: boolean, ppm: number }} o
 */
export function leafRoof(c, { seed, trees, autumn, ppm }) {
  const w = c.width, h = c.height, px = new Pix(w, h), R = new RNG(seed), pine = trees === 'conifer', r = ppm * 1.5;
  const bark = tones('#54443a', 4, 0.7, 0.45), f = [R.range(0, TAU), R.range(0, TAU), R.range(0, TAU)]; // (roofPals comes after these: hungBough)
  const pals = roofPals(R, trees, autumn);
  const edge = (/** @type {number} */ x) => { const u = (x / w) * TAU; return h * (0.72 + 0.12 * Math.sin(u * 3 + f[0]) + 0.08 * Math.sin(u * 7 + f[1]) + 0.05 * Math.sin(u * 17 + f[2])); };
  const lit = (/** @type {number} */ y) => 0.25 - (y / h) * 1.1;
  // (those at the edge hang before the ones higher up)
  for (let y = 1; y > -0.1; y -= (r * 0.55) / h) for (let x = 0, n = Math.round(w / (r * 0.95)); x < n; x++) {
    const X = ((x + R.next()) / n) * w, Y = edge(X) * y + R.range(-0.4, 0.4) * r, s = r * R.range(0.8, 1.3), k = R.int(0, 7), flip = R.chance(0.5);
    const pal = pals[Math.floor(clamp(0.5 + 0.5 * Math.sin((X / w) * TAU * 2 + f[1]) + R.range(-0.08, 0.08), 0, 0.999) * 6)];
    const v = one(lit(Y - s));
    for (const o of [-w, 0, w]) if (X + o > -s && X + o < w + s) putLeaves(px, pine ? ART.needles : ART.clump, k, { x: X + o, y: Y, w: s * 2, h: s * 2, flip, pal, wood: bark, lit: v });
  }
  // (no gap above its solid part: what is under that isn't drawn)
  for (let i = 0, e = w * Math.ceil(h * ROOF_SOLID); i < e; i++) px.d[i] ||= pals[0][0];
  const x = c.getContext('2d'); if (!x) return;
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(px.canvas(), 0, 0); x.restore();
}
/** the roof's leaves, six colors of them (a pine wood's nearly black against the light, for the pines to stand out from)
 * @param {RNG} R @param {string} trees @param {boolean} autumn */
const roofPals = (R, trees, autumn) => Array.from({ length: 6 }, () => tones(trees === 'conifer' ? R.pick(['#1c2c22', '#203226', '#1a2a24']) : leafCols(R, trees === 'eucalyptus', autumn)[0], 5, 0.8, trees === 'conifer' ? 0.16 : 0.5)).map((p, i) => (trees === 'conifer' || trees === 'eucalyptus' ? p : leafTones((autumn ? SET.fall : SET.green)[i < 3 ? 0 : 1])));
/**
 * The boughs a trunk by the lens goes up into, under the roof (leafRoof, of the same seed): thick at the top, thin below, where its limbs show
 * between them. @param {{ seed: number, trees: string, autumn: boolean, ppm: number }} o @param {number} n which one @param {number} deep the roof's height
 * @returns {HTMLCanvasElement} its middle over the trunk's, its top at the roof's
 */
export function hungBough({ seed, trees, autumn, ppm }, n, deep) {
  const R = new RNG(seed), pine = trees === 'conifer', bark = tones('#54443a', 4, 0.7, 0.45);
  for (let i = 0; i < 3; i++) R.next(); // (to where the roof's colors begin)
  const pals = roofPals(R, trees, autumn), Q = new RNG(seed + 71 + n * 13), w = Math.round(deep * 2.6), h = Math.round(deep * 1.75), px = new Pix(w, h);
  const lit = (/** @type {number} */ y) => 0.2 - y / h;
  for (let i = 0; i < 64; i++) {
    const v = 1 - Math.pow(i / 64, 0.8), u = Q.range(-1, 1), low = 0.5 + 0.44 * Math.sqrt(1 - u * u), s = ppm * (0.65 + Q.next() ** 2 * 1.1) * (1 - v * 0.2), at = Math.min(h - 1, low * v * h + s * 0.6);
    putLeaves(px, pine ? ART.needles : ART.clump, Q.int(0, 7), { x: w / 2 + u * (w / 2 - s), y: at, w: s * 2, h: s * Q.range(1.5, 2.2), flip: Q.chance(0.5),
      pal: pals[(n * 2 + (Q.chance(0.5) ? 1 : 0)) % 6], wood: bark, lit: one(lit(at - s)) });
  }
  return px.canvas();
}
/** what grows under the trees, the front ones first @param {Pix} px @param {PlantPlan} P @param {number} sunDir */
function plant(px, P, sunDir) {
  const { w, h } = px, bark = tones(barkHex(P), 4, 0.7, 0.45);
  for (const q of P.parts) {
    const x = q.x * w, pw = q.h * h * q.wk;
    putLeaves(px, ART[q.of], q.k, { x, y: h - q.y * h, w: pw, h: q.h * h, flip: q.flip, pal: q.green ? leafTones(q.col, 0.86) : tones(q.col, 5, 0.8, 0.5), wood: bark,
      across: sunDir * 0.9 / pw, lit: () => q.lit - (x / pw) * sunDir * 0.9 });
  }
}
/** a plant by itself, or several in one picture, far quicker to draw: a clump of brush, a stretch of thicket with young trees in it
 * @param {RNG} R @param {string} kind @param {number} seed @param {string[]} green @returns {PlantPlan} */
function plantPlan(R, kind, seed, green) {
  const wk = WIDTH[kind] ?? 1;
  /** @type {PlantPart[]} */ const parts = [];
  /** @param {PlantPart['of']} of @param {number} x @param {number} y @param {number} h @param {number} lit */
  const put = (of, x, y, h, lit) => {
    const pw = WIDTH[of] ?? 1, half = Math.min(0.5, (h * pw) / wk / 2);
    parts.push({ of, k: R.int(0, 7), x: clamp(x, half, 1 - half), y, h, wk: pw, lit, flip: R.chance(0.5), col: R.pick(green === WINTER ? green : SET.under), green: green !== WINTER });
  };
  if (kind === 'brush') {
    for (let i = 0; i < 2; i++) put(R.chance(0.3) ? 'fern' : 'bush', R.next(), 0, R.range(0.32, 0.5), 0);
    for (let i = 0; i < 3; i++) put('bush', (i + R.next()) / 3, R.range(0.05, 0.22), R.range(0.5, 0.76), -0.2);
  } else if (kind === 'wall') {
    for (let i = 0; i < 3; i++) put('bush', (i + R.next()) / 3, R.range(0, 0.05), R.range(0.22, 0.34), -0.2);
    for (let i = 0; i < 2; i++) put('sapling', (i + R.next()) / 2, R.range(0.02, 0.06), R.range(0.65, 0.92), -0.5);
    for (let i = 0; i < 3; i++) put('thicket', (i + 0.5 + R.range(-0.15, 0.15)) / 3, 0.05, R.range(0.42, 0.62), -1);
  } else put(/** @type {PlantPart['of']} */ (kind), 0.5, 0, 1, 0);
  return { form: 'plant', kind, seed, wk, cx: 0.5, parts };
}

/**
 * The trunk of a tree right beside the camera, drawn straight at the art resolution over the
 * tree's sprite: a lit edge on the sun's side, a shadow side, and bark lines laid out as
 * fractions of the trunk, so they keep their place as the tree grows on screen. (cx, yb): the
 * foot of the trunk in art pixels; hA: the tree's height. Returns rectangles [x, y, w, h, color].
 * @param {TreePlan} P @param {number} cx @param {number} yb @param {number} hA @param {number} [sunDir]
 * @returns {[number, number, number, number, string][]}
 */
export function trunkRects(P, cx, yb, hA, sunDir = 1) {
  if (P.form === 'palm' || P.form === 'plant') return [];
  /** @type {[number, number, number, number, string][]} */
  const out = [];
  const hex = (/** @type {number} */ c) => '#' + [c & 255, (c >> 8) & 255,
      (c >> 16) & 255].map((v) => v.toString(16).padStart(2, '0')).join('');
  const bark = tones(barkHex(P), 4, 0.7, 0.45).map(hex), con = P.form === 'conifer';
  // the same outline as the sprite's trunk: tapering a little, flared at the foot
  const h0 = Math.max(1, (hA * (TRUNK[P.form] ?? 0.045)) / 2), fl = con ? 1.35 : 1.7;
  const c0 = cx + (con ? P.lean * hA : 0), top = Math.round(yb - hA * (con ? 1 - P.bot : P.fork) - 2 * h0);
  const y0 = Math.round(yb);
  const ext = trunkCols(P, { c0, h0, fl, top, yb, hA, sunDir });
  for (let x = Math.floor(c0 - h0 * fl); x <= Math.ceil(c0 + h0 * fl); x++) {
    const e = ext(x);
    if (e) out.push([x, e[0], 1, y0 - e[0], bark[e[1]]]);
  }
  fissures(out, ext, { P, c0, h0, yb, hA, sunDir, bark });
  return out;
}

/**
 * Fissures in the bark: broken 1-pixel lines up the trunk, a shade darker, wandering a pixel
 * either side; and a few lighter flecks of bark catching the light.
 * @param {[number, number, number, number, string][]} out @param {(x: number) => number[] | null} ext
 * @param {{ P: TreePlan, c0: number, h0: number, yb: number, hA: number, sunDir: number, bark: string[] }} T
 */
function fissures(out, ext, { P, c0, h0, yb, hA, sunDir, bark }) {
  const y0 = Math.round(yb), nf = Math.max(2, Math.round(h0 / 2.2)), seg = Math.max(2, hA / 90), sd = P.seed | 0;
  for (let k = 0; k < nf; k++) {
    const fx = c0 + h0 * (-0.8 + (1.6 * (k + 0.3 + hash(k, 1, sd) * 0.4)) / nf);
    for (let j = 0, yB = y0; ; j++) {
      const yT = Math.round(yb - (j + 1) * seg), x = Math.round(fx + (hash(k, j >> 2, sd + 3) - 0.5) * 1.6), e = ext(x);
      if (!e || yB <= e[0]) break;
      const y = Math.max(e[0], yT);
      if (hash(k, j, sd + 7) < 0.72 && e[1] > 0) out.push([x, y, 1, yB - y, bark[e[1] - 1]]);
      else if (e[1] === 2 && hash(k, j, sd + 9) < 0.12) out.push([x + (sunDir > 0 ? 1 : -1), y, 1, Math.min(2, yB - y),
          bark[3]]);
      yB = yT;
    }
  }
}

/**
 * For trunkRects: the top row a column of the trunk covers from, and its shade, or null.
 * @param {TreePlan} P
 * @param {{ c0: number, h0: number, fl: number, top: number, yb: number, hA: number, sunDir: number }} T
 * @returns {(x: number) => number[] | null}
 */
function trunkCols(P, { c0, h0, fl, top, yb, hA, sunDir }) {
  const y0 = Math.round(yb), con = P.form === 'conifer';
  return (x) => {
    const u = (x + 0.5 - c0) / h0, au = Math.abs(u), lit = clamp(u, -1, 1) * sunDir;
    if (au >= fl) return null;
    let yTop = Math.round(yb - 3 * h0 * (1 - (au - 1) / (fl - 1))), t = lit > 0 ? 1 : 0;
    if (au <= 1) {
      yTop = con ? top : Math.max(top, Math.round(yb - Math.min(1, (1 - au) / 0.3) * hA));
      if (lit > 0.72) t = 3;
      else if (lit < -0.62) t = 0;
      else t = lit < 0.05 ? 1 : 2;
    }
    return yTop < y0 ? [yTop, t] : null;
  };
}

/**
 * Size bands for scaled trees: exact while small, then about 8% apart (then about 40% apart above
 * 240 pixels, where a tree is mostly off the top of the screen).
 * @param {number} h
 */
export function treeBand(h) {
  if (h <= 24) return Math.max(6, Math.round(h));
  if (h <= 240) { const st = Math.max(2, Math.round(h * 0.08)); return Math.round(h / st) * st; }
  return Math.round(240 * Math.SQRT2 ** Math.ceil(Math.log(h / 240) / Math.log(Math.SQRT2) - 0.25));
}
