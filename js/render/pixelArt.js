// Scenery drawn pixel by pixel for the pixel style: trees by species, lit from the sun's side,
// built from leaf clumps with dithered shading and a dark edge on the shadow side; nothing
// here is a filtered copy of a smooth drawing. Everything is seeded, and the same tree drawn
// at another size keeps its shape, so a tree coming closer never changes into another tree.

import { RNG, clamp } from '../util.js';
import { ramp } from './pixel.js';
import { TAU, hash } from './sceneryShared.js';

/** @typedef {import('./sceneryShared.js').Seg} Seg */
/** @typedef {[number, number, number, number, number]} Limb [x0, y0, x1, y1, width], plan units */
/** @typedef {{ kind: string, seed: number, wk: number, cx: number }} PlanBase wk: width over height */
/** @typedef {PlanBase & { form: 'conifer', tiers: number, lean: number, bot: number, col: string }} ConiferPlan */
/** @typedef {PlanBase & { form: 'palm', bend: number, fronds: { a: number, L: number, droop: number }[] }} PalmPlan */
/** @typedef {PlanBase & { form: 'bare', fork: number, limbs: Limb[] }} BarePlan */
/**
 * A broadleaf crown: leaf clumps [x, y, r] and holes [x, y, r] in plan units, two leaf colors.
 * @typedef {PlanBase & { form: 'crown', fork: number, limbs: Limb[], crown: { crx: number, cry: number, ccy: number },
 *   clumps: number[][], holes: number[][], cols: string[], altK: number, salt: number }} CrownPlan
 */
/** @typedef {ConiferPlan | PalmPlan | BarePlan | CrownPlan} TreePlan */
/** @typedef {(x: number, y: number, u: number) => number} Shader color at (x, y), u across the line -1..1 */

const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#a8662a', '#c97a2c', '#9a7a2a'];
const SUMMER = ['#5d7f3a', '#6b8a3e', '#4f7436', '#7c8f3e'];
// 2x2 ordered dither, centered on zero
const B2 = [-0.375, 0.125, 0.375, -0.125];
const b2 = (/** @type {number} */ x, /** @type {number} */ y) => B2[((y & 1) << 1) | (x & 1)];
/** packed color for a Uint32Array over ImageData (little-endian RGBA) @param {number[]} rgb */
const pk = (rgb) => (0xff000000 | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0]) >>> 0;
/** @param {string} hex @param {number} n @param {number} dark @param {number} light @returns {number[]} */
const tones = (hex, n, dark, light) => ramp(hex, n, dark, light).map(pk);
/** @type {Record<string, string | undefined>} */
const BARK = { eucalyptus: '#c2b49a', palm: '#8a7558', conifer: '#4a3a2e' };
/** @param {TreePlan} P */
const barkHex = (P) => BARK[P.kind] ?? '#54443a';
// by species: width over height, limbs from the fork and their length; trunk width by form
/** @type {Record<string, number | undefined>} */
const WIDTH = { conifer: 0.4, poplar: 0.3, palm: 0.8, eucalyptus: 0.85, bare: 0.8, oak: 1.3 };
/** @type {Record<string, number | undefined>} */
const LIMBS = { poplar: 4, eucalyptus: 3, oak: 5 };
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
 * @param {string} kind @param {number} seed @param {boolean} autumn @returns {TreePlan}
 */
export function treePlan(kind, seed, autumn) {
  const R = new RNG(seed);
  const wk = WIDTH[kind] ?? 0.95;
  const cx = 0.5 + R.range(-0.03, 0.03);
  if (kind === 'conifer') {
    return { form: 'conifer', kind, seed, wk, cx, tiers: R.int(6, 9), lean: R.range(-0.02, 0.02),
        bot: R.range(0.6, 0.84), col: R.pick(['#2c4632', '#2f4a36', '#34503a', '#2a4030']) };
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
    limb(cx, fork, a, len * R.range(0.9, 1.15), [bare ? 0.03 : 0.035, bare ? 4 : 2]);
  }
  if (bare) return { form: 'bare', kind, seed, wk, cx, fork, limbs };
  return { form: 'crown', kind, seed, wk, cx, fork, limbs, ...crownPlan(R, { kind, wk, cx, fork, limbs }, autumn) };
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
  let cry = 0.34, rk = 0.36, nC = 14, nH = 4;
  if (kind === 'oak') { cry = 0.36; rk = 0.42; nC = 26; nH = 2; } // a low dense dome, dark
  else if (poplar) { cry = 0.42; rk = 0.45; nC = 18; nH = 2; } else if (euc) { cry = 0.36; rk = 0.3; nC = 18; nH = 7; } // wispy, hanging, gappy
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
  const holes = Array.from({ length: nH },
      () => [cx + R.range(-0.6, 0.6) * crx, ccy + R.range(-0.6, 0.3) * cry, R.range(0.012, 0.03)]);
  const cols = kind === 'oak' ? [R.pick(['#3b4f2d', '#425632', '#36482a']), R.pick(['#4f6238', '#33442a'])] :
    leafCols(R, euc, autumn);
  return { crown: { crx, cry, ccy: kind === 'oak' ? 0.56 : ccy }, clumps, holes, cols, altK: R.range(0.15, 0.4),
      salt: R.int(0, 1e6) };
}
/** @param {RNG} R @param {boolean} euc @param {boolean} autumn @returns {string[]} */
function leafCols(R, euc, autumn) {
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
    case 'conifer': conifer(px, P, sunDir, barkAt); break;
    case 'palm': palm(px, P, sunDir, [bark[0], barkAt]); break;
    case 'bare': limbsOf(px, P, barkAt, bark[0]); break;
    case 'crown': limbsOf(px, P, barkAt, bark[0]); crown(px, P, sunDir); break;
  }
  return px.canvas();
}

/** @param {Pix} px @param {ConiferPlan} P @param {number} sunDir @param {Shader} barkAt */
function conifer(px, P, sunDir, barkAt) {
  const { w, h } = px, leaf = tones(P.col, 5, 0.75, 0.5);
  const cx = w / 2 + P.lean * h, top = 1, bot = h * P.bot; // forest pines are bare low down
  px.line([cx, h - 1, cx, bot - 2], Math.max(1, h * 0.03), barkAt);
  const n = P.tiers;
  for (let i = 0; i < n; i++) {
    const y0 = top + ((bot - top) * i) / n * 0.92, y1 = top + ((bot - top) * (i + 1)) / n + h * 0.03;
    const hw = (w / 2 - 1) * Math.pow((i + 1) / n, 0.85);
    for (let y = Math.floor(y0); y <= y1; y++) {
      const u = (y - y0) / Math.max(1, y1 - y0), half = hw * (0.25 + 0.75 * u);
      for (let x = Math.floor(cx - half - 1); x <= cx + half + 1; x++) {
        // a ragged, drooping edge: needles hang in sprays
        if (Math.abs(x - cx) / Math.max(0.6,
            half) > 1 + (hash(x, y, P.seed) - 0.6) * 0.5 * (u > 0.6 ? 1 : 0.3)) continue;
        const t = 2 + ((x - cx) / Math.max(1, hw)) * sunDir * 1.4 - u * 1.1 + (1 - i / n) * 0.4 + (hash(x, y >> 1,
            P.seed + 1) - 0.5) * 0.9 + b2(x, y);
        px.set(x, y, leaf[clamp(Math.round(t), 0, 4)]);
      }
    }
  }
  px.rim(leaf[0], -sunDir, 1);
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
 * @param {Pix} px @param {BarePlan | CrownPlan} P @param {Shader} barkAt @param {number} twig
 */
function limbsOf(px, P, barkAt, twig) {
  const { w, h } = px, X = (/** @type {number} */ u) => (P.cx - 0.5) * h + w / 2 + (u - P.cx) * h;
  const Y = (/** @type {number} */ v) => h - 1 - v * h;
  const tw = Math.max(1, h * (P.form === 'bare' ? 0.04 : 0.045)), cx = X(P.cx);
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
    px.line([X(x0), Y(y0), X(x1), Y(y1)], Math.max(1, lw * h), barkAt);
  }
  if (P.form !== 'bare' || h < 40) return;
  // a small tree's twigs would fill in solid at a pixel wide each: fewer of them, so it stays see-through
  const nT = Math.round(clamp(h / 12, 1, 9));
  for (const [, , ex, ey] of P.limbs) for (let k = 0; k < nT; k++) {
    const a = hash(ex * 1000, ey * 1000, k) * TAU, L = 0.025 + hash(ex * 900, ey * 700, k + 9) * 0.06;
    px.line([X(ex), Y(ey), X(ex + Math.cos(a) * L * 0.6), Y(ey + Math.abs(Math.sin(a)) * L)], 1, twig);
  }
}

/** the end of hash() (sceneryShared.js): its three numbers already mixed and added @param {number} v */
function hash3(v) {
  v = Math.imul(v ^ (v >>> 13), 1274126177); v ^= v >>> 16;
  return (v >>> 0) / 4294967296;
}
/**
 * The crown: clumps from the front back (a pixel once written is left, the same picture as
 * painting them back to front), then sky through the holes with a branch in the bigger gaps.
 * @param {Pix} px @param {CrownPlan} P @param {number} sunDir
 */
function crown(px, P, sunDir) {
  const { w, h } = px, X = (/** @type {number} */ u) => (P.cx - 0.5) * h + w / 2 + (u - P.cx) * h;
  const Y = (/** @type {number} */ v) => h - 1 - v * h;
  const { crx, ccy } = P.crown, lx = sunDir * 0.6, ly = -0.8;
  const colA = tones(P.cols[0], 5, 0.8, 0.55), colB = tones(P.cols[1], 5, 0.8, 0.55);
  const clumps = P.clumps.map((q,
      i) => ({ x: X(q[0]), y: Y(q[1]), r: Math.max(1.2, q[2] * h), i,
          s: ((q[0] - P.cx) * lx - (q[1] - ccy) * ly) / crx }));
  clumps.sort((a, b) => b.s - a.s);
  // (thousands of pixels a tree, and several trees a frame at speed: the hashes of a row's and a pixel's place are
  // worked out here, as hash() has them, and a sine only where the edge could still go either way; skip: from a pixel
  // painted, how far on the next one that may not be is, 0 for one not painted)
  const skip = new Uint16Array(w * h), out = px.d, sy = P.kind === 'eucalyptus' ? 1.3 : 1.08, salt = P.salt;
  const cx0 = X(P.cx), cy0 = Y(ccy), wide = crx * h;
  const s0 = Math.imul(salt, 2246822519), s5 = Math.imul(salt + 5, 2246822519), s6 = Math.imul(salt + 6, 2246822519);
  for (const c of clumps) {
    const pal = hash(c.i, 3, salt) < P.altK ? colB : colA, ph = hash(c.i, 4, salt) * TAU, r = c.r;
    const cp = Math.cos(ph), sp = Math.sin(ph), cp2 = Math.cos(ph * 2), sp2 = Math.sin(ph * 2);
    // the ragged edge only needs working out in a ring: well inside is leaf, well outside isn't
    const rIn = Math.max(0, r * 0.74 - 0.55), rOut = r * 1.26 + 0.55, in2 = rIn * rIn, out2 = rOut * rOut;
    const x0 = Math.max(0, Math.floor(c.x - r * 1.25)), x1 = Math.min(w - 1, c.x + r * 1.25);
    for (let y = Math.max(0, Math.floor(c.y - r * 1.25)); y <= Math.min(h - 1, c.y + r * 1.25); y++) {
      const dy = (y - c.y) * sy, dy2 = dy * dy, row = y * w, hy = Math.imul(y, 668265263);
      const hy5 = (Math.imul(y >> 1, 668265263) + s5) | 0, crY = (y - cy0) * ly, locY = dy * ly;
      if (dy2 > out2) continue;
      for (let x = x0; x <= x1; x++) {
        const on = skip[row + x];
        if (on) {
          let e = x + on;
          while (e <= x1 && skip[row + e]) e += skip[row + e];
          skip[row + x] = e - x;
          if (e > x1) break;
          x = e;
        }
        const dx = x - c.x, d2 = dx * dx + dy2;
        if (d2 > out2) continue;
        const hx = (Math.imul(x, 374761393) + hy) | 0;
        if (d2 > in2) {
          const e = (hash3((hx + s0) | 0) - 0.5) * 1.1, d = Math.sqrt(d2);
          if (d > r * 1.2601 + e) continue;
          if (d > r * 0.7399 + e) {
            // the sines of 5 and 9 times the angle by multiplying its cosine and sine up: as good but for the last
            // digits, so what is that close to the edge is worked out the long way
            const c1 = dx / d, s1 = dy / d, c2 = c1 * c1 - s1 * s1, s2 = 2 * c1 * s1, c4 = c2 * c2 - s2 * s2, s4 = 2 * c2 * s2;
            const c8 = c4 * c4 - s4 * s4, s8 = 2 * c4 * s4;
            const q = r * (1 + 0.16 * ((s4 * c1 + c4 * s1) * cp + (c4 * c1 - s4 * s1) * sp) +
              0.1 * ((s8 * c1 + c8 * s1) * cp2 + (c8 * c1 - s8 * s1) * sp2)) + e;
            if (d > q + 1e-6) continue;
            if (d > q - 1e-6) {
              const a = Math.atan2(dy, dx), rr = r * (1 + 0.16 * Math.sin(a * 5 + ph) + 0.1 * Math.sin(a * 9 + ph * 2)) + e;
              if (d2 > rr * rr) continue;
            }
          }
        }
        const loc = (dx * lx + locY) / r, cr = ((x - cx0) * lx + crY) / wide;
        let t = 2.1 + loc * 1.25 + cr * 0.9 + (hash3((Math.imul(x >> 1, 374761393) + hy5) | 0) - 0.5) * 0.7 + b2(x, y) * 0.55;
        if (hash3((hx + s6) | 0) < 0.05) t += 1.2; // a leaf catching the light
        out[row + x] = pal[clamp(Math.round(t), 0, 4)]; skip[row + x] = 1;
      }
    }
  }
  holes(px, P);
  px.rim(colA[0], -sunDir, 1);
}

/** sky through the crown, with a branch showing in the bigger gaps @param {Pix} px @param {CrownPlan} P */
function holes(px, P) {
  const { w, h } = px, X = (/** @type {number} */ u) => (P.cx - 0.5) * h + w / 2 + (u - P.cx) * h;
  const Y = (/** @type {number} */ v) => h - 1 - v * h;
  const branch = tones(barkHex(P), 4, 0.7, 0.45)[0];
  for (const [hx, hy, hr] of P.holes) {
    const cx = X(hx), cy = Y(hy), r = Math.max(0.8, hr * h);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r * 1.4); x <= cx + r * 1.4; x++) {
      const dx = (x - cx) / 1.4, dy = y - cy;
      if (dx * dx + dy * dy <= r * r) px.set(x, y, r > 2.5 && Math.abs(dy + dx * 0.6) < 0.7 ? branch : 0);
    }
  }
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
  if (P.form === 'palm') return [];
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
