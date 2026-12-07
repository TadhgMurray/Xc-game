// Scenery drawn pixel by pixel for the pixel style: trees by species, lit from the sun's side,
// built from leaf clumps with dithered shading and a dark edge on the shadow side; nothing
// here is a filtered copy of a smooth drawing. Everything is seeded, and the same tree drawn
// at another size keeps its shape, so a tree coming closer never changes into another tree.

import { RNG, clamp } from '../util.js';
import { ramp } from './pixel.js';

const TAU = Math.PI * 2;
const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#a8662a', '#c97a2c', '#9a7a2a'];
const SUMMER = ['#5d7f3a', '#6b8a3e', '#4f7436', '#7c8f3e'];
// 2x2 ordered dither, centred on zero
const B2 = [-0.375, 0.125, 0.375, -0.125];
const b2 = (x, y) => B2[((y & 1) << 1) | (x & 1)];
const hash = (x, y, s) => {
  let v = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
  v = Math.imul(v ^ (v >>> 13), 1274126177); v ^= v >>> 16;
  return (v >>> 0) / 4294967296;
};
// packed colour for a Uint32Array over ImageData (little-endian RGBA)
export const pk = (rgb) => (0xff000000 | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0]) >>> 0;
const tones = (hex, n, dark = 0.8, light = 0.6) => ramp(hex, n, dark, light).map(pk);

// a small pixel canvas
export class Pix {
  constructor(w, h) { this.w = Math.max(1, Math.ceil(w)); this.h = Math.max(1, Math.ceil(h)); this.d = new Uint32Array(this.w * this.h); }
  set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  // a line `wd` pixels thick, colour from fn(x, y, u across -1..1) or a fixed colour
  line(x0, y0, x1, y1, wd, col) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const r = wd / 2;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (wd <= 1.2) { this.set(Math.round(x), Math.round(y), typeof col === 'function' ? col(Math.round(x), Math.round(y), 0) : col); continue; }
      for (let dx = Math.floor(-r); dx <= Math.ceil(r); dx++) for (let dy = Math.floor(-r); dy <= Math.ceil(r); dy++) {
        if (dx * dx + dy * dy > r * r + 0.3) continue;
        const px = Math.round(x + dx), py = Math.round(y + dy);
        this.set(px, py, typeof col === 'function' ? col(px, py, clamp(dx / Math.max(0.5, r), -1, 1)) : col);
      }
    }
  }
  canvas() {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(this.d.buffer), this.w, this.h), 0, 0);
    return c;
  }
  // darken the figure's edge pixels that face away from the light (dx, dy: the light's side)
  rim(dark, sx, sy = -1) {
    const { w, h, d } = this, out = d.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      const away = (!this.get(x - sx, y) && sx) || !this.get(x, y - sy);
      if (away) out[i] = dark;
    }
    this.d = out;
  }
}

// --- trees ----------------------------------------------------------------------------------
// The tree's shape, worked out once from its seed in units of its height, so it can be drawn
// at any size and stay the same tree.
export function treePlan(kind, seed, autumn) {
  const R = new RNG(seed);
  const P = { kind, seed };
  const conifer = kind === 'conifer', euc = kind === 'eucalyptus', poplar = kind === 'poplar', bare = kind === 'bare', palm = kind === 'palm';
  P.wk = conifer ? 0.4 : poplar ? 0.3 : palm ? 0.8 : euc ? 0.85 : bare ? 0.9 : 0.95;
  P.cx = 0.5 + R.range(-0.03, 0.03);
  if (conifer) { P.tiers = R.int(6, 9); P.lean = R.range(-0.02, 0.02); P.bot = R.range(0.6, 0.84); P.col = R.pick(['#2c4632', '#2f4a36', '#34503a', '#2a4030']); return P; }
  if (palm) { P.bend = R.range(-0.12, 0.12); const n = R.int(8, 11); P.fronds = Array.from({ length: n }, (_, i) => ({ a: (i / n) * TAU + R.range(-0.2, 0.2), L: R.range(0.3, 0.42), droop: R.range(0.6, 1.1) })); return P; }
  // branches: from the fork, as fractions of the height (y up from the ground)
  P.fork = poplar ? 0.12 : euc ? R.range(0.34, 0.44) : R.range(0.24, 0.32);
  P.limbs = [];
  const limb = (x, y, ang, len, w, d) => {
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    P.limbs.push([x, y, ex, ey, w]);
    if (d <= 0) return;
    const n = bare ? (d > 2 ? 2 : 3) : 2;
    for (let i = 0; i < n; i++) limb(ex, ey, ang + R.range(-0.7, 0.7) * (poplar ? 0.4 : 1), len * R.range(0.55, 0.75), w * 0.62, d - 1);
  };
  const nL = poplar ? 4 : euc ? 3 : R.int(3, 4), depth = bare ? 4 : 2;
  for (let i = 0; i < nL; i++) {
    const a = Math.PI / 2 + (i - (nL - 1) / 2) * (poplar ? 0.12 : R.range(0.38, 0.55)) + R.range(-0.1, 0.1);
    limb(P.cx, P.fork, a, (poplar ? 0.4 : bare ? 0.26 : 0.22) * R.range(0.9, 1.15), bare ? 0.03 : 0.035, depth);
  }
  if (bare) return P;
  // the crown: leaf clumps round the limb ends and through the crown
  const crx = (P.wk * (poplar ? 0.4 : 0.46)), cry = poplar ? 0.42 : euc ? 0.3 : 0.34, ccy = poplar ? 0.56 : 0.62;
  P.crown = { crx, cry, ccy };
  P.clumps = [];
  const r0 = Math.min(crx, cry) * (poplar ? 0.45 : euc ? 0.3 : 0.36);
  for (const [, , ex, ey] of P.limbs) P.clumps.push([ex + R.range(-1, 1) * crx * 0.12, ey + R.range(-0.4, 1) * cry * 0.12, r0 * R.range(0.75, 1.1)]);
  const nC = poplar ? 18 : euc ? 10 : 14;
  for (let i = 0; i < nC; i++) { const a = R.range(0, TAU), d = Math.sqrt(R.next()) * 0.82; P.clumps.push([P.cx + Math.cos(a) * d * crx, ccy + Math.sin(a) * d * cry, r0 * R.range(0.7, 1.05)]); }
  for (const q of P.clumps) { q[0] = clamp(q[0], 0.5 - P.wk / 2 + q[2] * 1.1, 0.5 + P.wk / 2 - q[2] * 1.1); q[1] = clamp(q[1], P.fork + q[2] * 0.6, 1 - q[2] * 1.05); }
  if (euc) P.clumps = P.clumps.filter(() => !R.chance(0.25));
  P.holes = Array.from({ length: euc ? 7 : poplar ? 2 : 4 }, () => [P.cx + R.range(-0.6, 0.6) * crx, ccy + R.range(-0.6, 0.3) * cry, R.range(0.012, 0.03)]);
  // leaf colours: autumn colours where the course has autumn trees, else greens
  const base = euc ? R.pick(['#7d8b6a', '#86947a', '#6f7d5e']) : autumn ? R.pick(AUTUMN) : R.pick(SUMMER);
  const alt = euc ? base : autumn ? (R.chance(0.4) ? R.pick(['#6d8a3a', '#7c8f3e', '#8a8f3a']) : R.pick(AUTUMN)) : R.pick(SUMMER);
  P.cols = [base, alt]; P.altK = R.range(0.15, 0.4);
  P.salt = R.int(0, 1e6);
  return P;
}

// Draw a planned tree h pixels tall. sunDir: -1 light from the left, 1 from the right.
export function pixelTree(P, h, sunDir = 1) {
  h = Math.max(6, Math.round(h));
  const w = Math.max(3, Math.round(h * P.wk) + 2);
  const px = new Pix(w, h);
  const X = (u) => (P.cx - 0.5) * h + w / 2 + (u - P.cx) * h, Y = (v) => h - 1 - v * h; // plan units → pixels
  const lx = sunDir * 0.6, ly = -0.8;
  const barkHex = P.kind === 'eucalyptus' ? '#d4cab6' : P.kind === 'palm' ? '#8a7558' : P.kind === 'conifer' ? '#4a3a2e' : '#54443a';
  const bark = tones(barkHex, 4, 0.7, 0.45);
  const barkAt = (x, y, u) => {
    let t = 1.6 + u * sunDir * 1.3 + (hash(x >> 0, y >> 1, 7) - 0.5) * 0.9;
    if (P.kind === 'eucalyptus' && hash(x >> 1, y >> 2, 9) < 0.25) t -= 1; // peeling bark patches
    return bark[clamp(Math.round(t), 0, 3)];
  };
  if (P.kind === 'conifer') {
    const leaf = tones(P.col, 5, 0.75, 0.5);
    const cx = w / 2 + P.lean * h, top = 1, bot = h * P.bot; // forest pines are bare low down
    px.line(cx, h - 1, cx, bot - 2, Math.max(1, h * 0.03), barkAt);
    const n = P.tiers;
    for (let i = 0; i < n; i++) {
      const y0 = top + ((bot - top) * i) / n * 0.92, y1 = top + ((bot - top) * (i + 1)) / n + h * 0.03;
      const hw = (w / 2 - 1) * Math.pow((i + 1) / n, 0.85);
      for (let y = Math.floor(y0); y <= y1; y++) {
        const u = (y - y0) / Math.max(1, y1 - y0);
        const half = hw * (0.25 + 0.75 * u);
        for (let x = Math.floor(cx - half - 1); x <= cx + half + 1; x++) {
          const e = Math.abs(x - cx) / Math.max(0.6, half);
          // a ragged, drooping edge: needles hang in sprays
          if (e > 1 + (hash(x, y, P.seed) - 0.6) * 0.5 * (u > 0.6 ? 1 : 0.3)) continue;
          let t = 2 + ((x - cx) / Math.max(1, hw)) * sunDir * 1.4 - u * 1.1 + (1 - i / n) * 0.4 + (hash(x, y >> 1, P.seed + 1) - 0.5) * 0.9 + b2(x, y);
          px.set(x, y, leaf[clamp(Math.round(t), 0, 4)]);
        }
      }
    }
    px.rim(leaf[0], -sunDir, 1);
    return px.canvas();
  }
  if (P.kind === 'palm') {
    const leaf = tones('#5f7a3a', 5, 0.7, 0.5);
    const tx = (v) => w / 2 + Math.sin(v * 2.2) * P.bend * h;
    for (let v = 0; v < 0.78; v += 1 / h) px.line(tx(v), Y(v), tx(v), Y(v), Math.max(1, h * 0.035), (x, y, u) => (Math.round(v * h) % 4 === 0 ? bark[0] : barkAt(x, y, u)));
    const hx = tx(0.78), hy = Y(0.78);
    for (const f of P.fronds) {
      let x = hx, y = hy;
      const steps = Math.round(f.L * h);
      for (let i = 0; i < steps; i++) {
        const t = i / steps, ang = f.a, dy = -Math.sin(ang) * 0.5 + t * f.droop;
        x += Math.cos(ang); y += dy;
        const lit = Math.cos(ang) * sunDir > 0 ? 3 : 1;
        px.set(Math.round(x), Math.round(y), leaf[clamp(lit - (t > 0.7 ? 1 : 0), 0, 4)]);
        if (t > 0.15 && i % 2 === 0) px.set(Math.round(x), Math.round(y + 1), leaf[clamp(lit - 1, 0, 4)]);
        if (t > 0.2 && t < 0.85) px.set(Math.round(x - Math.sin(ang)), Math.round(y + Math.cos(ang) * 0.5 + 1), leaf[clamp(lit - 2, 0, 4)]);
      }
    }
    return px.canvas();
  }
  // trunk and limbs
  const tw = Math.max(1, h * (P.kind === 'bare' ? 0.04 : 0.045));
  const forkY = Y(P.fork);
  for (let y = h - 1; y >= forkY - tw; y--) {
    const flare = y > h - 1 - tw * 1.5 ? 1 + ((y - (h - 1 - tw * 1.5)) / (tw * 1.5)) * 0.7 : 1;
    const half = (tw / 2) * flare * (1 - (h - 1 - y) / h * 0.3), cx = X(P.cx);
    for (let x = Math.floor(cx - half); x <= cx + half; x++) px.set(x, y, barkAt(x, y, clamp((x - cx) / Math.max(0.5, half), -1, 1)));
  }
  for (const [x0, y0, x1, y1, lw] of P.limbs) px.line(X(x0), Y(y0), X(x1), Y(y1), Math.max(1, lw * h), barkAt);
  if (P.kind === 'bare') {
    // fine twigs: a haze of single pixels round the outer branches
    const tw2 = bark[0];
    for (const [, , ex, ey] of P.limbs) for (let k = 0; k < 6; k++) {
      const a = hash(ex * 1000, ey * 1000, k) * TAU, L = 0.02 + hash(ex * 900, ey * 700, k + 9) * 0.05;
      px.line(X(ex), Y(ey), X(ex + Math.cos(a) * L * 0.6), Y(ey + Math.abs(Math.sin(a)) * L), 1, tw2);
    }
    return px.canvas();
  }
  // the crown
  const { crx, cry, ccy } = P.crown;
  const colA = tones(P.cols[0], 5, 0.8, 0.55), colB = tones(P.cols[1], 5, 0.8, 0.55);
  const clumps = P.clumps.map((q, i) => ({ x: X(q[0]), y: Y(q[1]), r: Math.max(1.2, q[2] * h), i, s: ((q[0] - P.cx) * lx - (q[1] - ccy) * ly) / crx }));
  clumps.sort((a, b) => b.s - a.s);
  // front clump first, and a pixel once written is left: the same picture as painting them
  // back to front, without working out the hidden pixels
  const done = new Uint8Array(w * h);
  for (const c of clumps) {
    const pal = hash(c.i, 3, P.salt) < P.altK ? colB : colA;
    const ph = hash(c.i, 4, P.salt) * TAU, sy = P.kind === 'eucalyptus' ? 1.3 : 1.08;
    // the ragged edge only needs working out in a ring: well inside is leaf, well outside isn't
    const rIn = Math.max(0, c.r * 0.74 - 0.55), rOut = c.r * 1.26 + 0.55;
    for (let y = Math.floor(c.y - c.r * 1.25); y <= c.y + c.r * 1.25; y++) for (let x = Math.floor(c.x - c.r * 1.25); x <= c.x + c.r * 1.25; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h || done[y * w + x]) continue;
      const dx = x - c.x, dy = (y - c.y) * sy, d2 = dx * dx + dy * dy;
      if (d2 > rOut * rOut) continue;
      if (d2 > rIn * rIn) {
        const a = Math.atan2(dy, dx), rr = c.r * (1 + 0.16 * Math.sin(a * 5 + ph) + 0.1 * Math.sin(a * 9 + ph * 2)) + (hash(x, y, P.salt) - 0.5) * 1.1;
        if (d2 > rr * rr) continue;
      }
      const loc = (dx * lx + dy * ly) / c.r, crown = ((x - X(P.cx)) * lx + (y - Y(ccy)) * ly) / (crx * h);
      let t = 2.1 + loc * 1.25 + crown * 0.9 + (hash(x >> 1, y >> 1, P.salt + 5) - 0.5) * 0.7 + b2(x, y) * 0.55;
      if (hash(x, y, P.salt + 6) < 0.05) t += 1.2; // a leaf catching the light
      px.set(x, y, pal[clamp(Math.round(t), 0, 4)]); done[y * w + x] = 1;
    }
  }
  // sky through the crown, with a branch showing in the bigger gaps
  for (const [hx, hy, hr] of P.holes) {
    const cx = X(hx), cy = Y(hy), r = Math.max(0.8, hr * h);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r * 1.4); x <= cx + r * 1.4; x++) {
      const dx = (x - cx) / 1.4, dy = y - cy;
      if (dx * dx + dy * dy <= r * r) px.set(x, y, r > 2.5 && Math.abs(dy + dx * 0.6) < 0.7 ? bark[0] : 0);
    }
  }
  px.rim(colA[0], -sunDir, 1);
  return px.canvas();
}

// The trunk of a tree right beside the camera, drawn straight at the art resolution over the
// tree's sprite (which is put down in 2x2 blocks at that size): a lit edge on the sun's
// side, a shadow side, and bark lines laid out as fractions of the trunk, so they keep their
// place as the tree grows on screen. (cx, yb): the foot of the trunk in art pixels; hA: the
// tree's height in art pixels. Returns rectangles [x, y, w, h, colour].
export function trunkRects(P, cx, yb, hA, sunDir = 1) {
  if (P.kind === 'palm') return [];
  const con = P.kind === 'conifer', out = [];
  const hex = (c) => '#' + [c & 255, (c >> 8) & 255, (c >> 16) & 255].map((v) => v.toString(16).padStart(2, '0')).join('');
  const bark = tones(P.kind === 'eucalyptus' ? '#d4cab6' : con ? '#4a3a2e' : '#54443a', 4, 0.7, 0.45).map(hex);
  // the same outline as the sprite's trunk (pixelTree): tapering a little, flared at the foot
  const h0 = Math.max(1, (hA * (con ? 0.03 : P.kind === 'bare' ? 0.04 : 0.045)) / 2), fl = con ? 1.35 : 1.7;
  const c0 = cx + (con ? P.lean * hA : 0), top = Math.round(yb - hA * (con ? 1 - P.bot : P.fork) - 2 * h0), y0 = Math.round(yb);
  const ext = (x) => { // the rows a column of the trunk covers, and its shade
    const u = (x + 0.5 - c0) / h0, au = Math.abs(u);
    let yTop;
    if (au <= 1) yTop = con ? top : Math.max(top, Math.round(yb - Math.min(1, (1 - au) / 0.3) * hA));
    else if (au < fl) yTop = Math.round(yb - 3 * h0 * (1 - (au - 1) / (fl - 1)));
    else return null;
    const lit = clamp(u, -1, 1) * sunDir;
    const t = au > 1 ? (lit > 0 ? 1 : 0) : lit > 0.72 ? 3 : lit < -0.62 ? 0 : lit < 0.05 ? 1 : 2;
    return yTop < y0 ? [yTop, t] : null;
  };
  // the trunk in flat bands of shade: dark on the shadow side, a lit edge on the sun's side
  const xa = Math.floor(c0 - h0 * fl), xb = Math.ceil(c0 + h0 * fl);
  for (let x = xa; x <= xb; x++) { const e = ext(x); if (e) out.push([x, e[0], 1, y0 - e[0], bark[e[1]]]); }
  // fissures in the bark: broken 1-pixel lines running up the trunk, a shade darker, wandering
  // a pixel to either side; and a few lighter flecks of bark catching the light
  const nf = Math.max(2, Math.round(h0 / 2.2)), seg = Math.max(2, hA / 90);
  for (let k = 0; k < nf; k++) {
    const fx = c0 + h0 * (-0.8 + (1.6 * (k + 0.3 + hash(k, 1, P.seed | 0) * 0.4)) / nf);
    for (let j = 0, yB = y0; ; j++) {
      const yT = Math.round(yb - (j + 1) * seg);
      const x = Math.round(fx + (hash(k, j >> 2, (P.seed | 0) + 3) - 0.5) * 1.6), e = ext(x);
      if (!e || yB <= e[0]) break;
      if (hash(k, j, (P.seed | 0) + 7) < 0.72 && e[1] > 0) out.push([x, Math.max(e[0], yT), 1, yB - Math.max(e[0], yT), bark[e[1] - 1]]);
      else if (e[1] === 2 && hash(k, j, (P.seed | 0) + 9) < 0.12) out.push([x + (sunDir > 0 ? 1 : -1), Math.max(e[0], yT), 1, Math.min(2, yB - Math.max(e[0], yT)), bark[3]]);
      yB = yT;
    }
  }
  return out;
}

// size bands for scaled trees: exact while small, then about 8% apart
// (then about 40% apart above 240 pixels, where a tree is mostly off the top of the screen)
export function treeBand(h) {
  if (h <= 24) return Math.max(6, Math.round(h));
  if (h <= 240) { const st = Math.max(2, Math.round(h * 0.08)); return Math.round(h / st) * st; }
  return Math.round(240 * Math.SQRT2 ** Math.ceil(Math.log(h / 240) / Math.log(Math.SQRT2) - 0.25));
}
