// @ts-check
// Snow lying on the ground, for both views: what stands under a roof stays bare (roofsOf, sheltered: the behind view, whose
// patches chaseGL.js makes itself), the side view's ground gets the same patches (sideSnow), and the rope is darker against it.
import { clamp } from '../util.js';
import { meshOf } from './solids.js';

/** @typedef {[number, number, number, number, number, number, number, number]} Roof the ground a roof keeps the snow off: its middle, which way it is long, half its length and half
 * its width, its lowest height, and how much higher it is a meter further in from its long sides */
/** open under their tops, or run under @param {import('./solids.js').Structure} s */
const open = (s) => s.name === 'the barn' || /^(tent|shade|stand|course bridge|footbridge|path bridge|path deck|road bridge)$/.test(s.kind);
/** what is up-facing enough to be a roof */ const UP = 0.42, HEAD = 1.6;

/** @param {import('./solids.js').Structure[]} list @param {(x: number, y: number) => number} land @returns {Roof[]} */
export function roofsOf(list, land) {
  /** @type {Roof[]} */ const out = [];
  for (const s of list) {
    if (!open(s)) continue;
    let ux = 1, uy = 0, best = 0;
    const F = s.faces.filter((f) => {
      if (f.fine || f.decal || f.n[2] < UP) return false;
      let x = 0, y = 0, z = 0;
      for (const p of f.p) { x += p[0] / f.p.length; y += p[1] / f.p.length; z += p[2] / f.p.length; }
      if (z - land(x, y) < HEAD) return false;
      f.p.forEach((p, i) => { const q = f.p[(i + 1) % f.p.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (l > best) { best = l; ux = dx / l; uy = dy / l; } });
      return true;
    });
    if (!F.length) continue;
    let [a0, a1, b0, b1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const f of F) for (const [x, y, z] of f.p) {
      const a = x * ux + y * uy, b = y * ux - x * uy;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    if (b1 - b0 > a1 - a0) { [ux, uy] = [-uy, ux]; [a0, a1, b0, b1] = [b0, b1, -a1, -a0]; }
    const a = (a0 + a1) / 2, b = (b0 + b1) / 2, hw = (b1 - b0) / 2;
    out.push([a * ux - b * uy, a * uy + b * ux, ux, uy, (a1 - a0) / 2, hw, z0 - 0.3, s.name === 'the barn' ? (z1 - z0) / hw : 0]);
  }
  return out;
}

/** What lies under a roof in a mesh of solids (its corners V, 13 numbers each; I), marked by a normal half as long, which the shader leaves bare.
 * @param {Float32Array} V @param {ArrayLike<number>} I @param {Float32Array} RV @param {ArrayLike<number>} RI the mesh its roofs are in */
export function sheltered(V, I, RV, RI) {
  const C = 4, key = (/** @type {number} */ x, /** @type {number} */ y) => x * 65536 + y;
  /** @type {Map<number, number[]>} */ const at = new Map();
  for (let i = 0; i < RI.length; i += 3) {
    const a = RI[i] * 13, b = RI[i + 1] * 13, c = RI[i + 2] * 13;
    if (RV[a + 12] < UP || Math.abs((RV[b] - RV[a]) * (RV[c + 1] - RV[a + 1]) - (RV[c] - RV[a]) * (RV[b + 1] - RV[a + 1])) < 2) continue;
    const x0 = Math.floor(Math.min(RV[a], RV[b], RV[c]) / C), x1 = Math.floor(Math.max(RV[a], RV[b], RV[c]) / C), y0 = Math.floor(Math.min(RV[a + 1], RV[b + 1], RV[c + 1]) / C), y1 = Math.floor(Math.max(RV[a + 1], RV[b + 1], RV[c + 1]) / C);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = key(x, y), l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
  }
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 13, b = I[i + 1] * 13, c = I[i + 2] * 13;
    if (V[a + 12] < UP) continue;
    const x = (V[a] + V[b] + V[c]) / 3, y = (V[a + 1] + V[b + 1] + V[c + 1]) / 3, z = (V[a + 2] + V[b + 2] + V[c + 2]) / 3;
    if (at.get(key(Math.floor(x / C), Math.floor(y / C)))?.some((q) => over(RV, RI, q, x, y) > z + 0.4)) for (const o of [a, b, c]) half(V, o + 10);
  }
}
/** Which of a building's faces lie under a roof of its own @param {import('./solids.js').Face[]} faces @returns {Set<import('./solids.js').Face>} */
export function underOwn(faces) {
  const up = faces.filter((f) => f.n[2] >= UP), /** @type {Set<import('./solids.js').Face>} */ out = new Set(), s = { kind: '', name: '', faces: up, ends: [], foot: [] }, roofs = meshOf([s], false);
  for (const fine of [false, true]) {
    const { V, I } = fine ? meshOf([s], true) : { V: roofs.V.slice(), I: roofs.I };
    sheltered(V, I, roofs.V, roofs.I);
    let o = 0;
    for (const f of up) if (f.fine === fine) { if (Math.hypot(V[o + 10], V[o + 11], V[o + 12]) < 0.6) out.add(f); o += 13 * f.p.length; }
  }
  return out;
}
/** How much a face that looks up this far keeps of what falls on it, as chaseGL.js snowAt has it @param {number} up */
export const keeps = (up) => step(UP, 0.7, up);
/** How much snow it takes to lie at a place, x and y in meters: the side view's patches @param {number} x @param {number} y */
export function needAt(x, y) {
  const at = (/** @type {number} */ v) => ((Math.floor(v * RES) % N) + N) % N;
  return needs()[at(y) * N + at(x)] / 1.15;
}
/** a normal made half as long, if it isn't yet @param {Float32Array} V @param {number} j where it is */
function half(V, j) {
  const l = Math.hypot(V[j], V[j + 1], V[j + 2]);
  if (l > 0.6) for (const i of [j, j + 1, j + 2]) V[i] *= 0.5 / l;
}
/** how high a triangle is over (x, y): -Infinity if it isn't there @param {Float32Array} V @param {ArrayLike<number>} I @param {number} i @param {number} x @param {number} y */
function over(V, I, i, x, y) {
  const a = I[i] * 13, b = I[i + 1] * 13, c = I[i + 2] * 13, bx = V[b] - V[a], by = V[b + 1] - V[a + 1], cx = V[c] - V[a], cy = V[c + 1] - V[a + 1], px = x - V[a], py = y - V[a + 1], d = bx * cy - cx * by;
  const u = (px * cy - cx * py) / d, w = (bx * py - px * by) / d;
  return u < 0 || w < 0 || u + w > 1 ? -Infinity : V[a + 2] + u * (V[b + 2] - V[a + 2]) + w * (V[c + 2] - V[a + 2]);
}

/** the rope and its stakes on snow: a gray-blue that shows against it */
const ON_SNOW = [104, 116, 134];
/** a color of the rope's as it is with so much snow lying @param {number} c 0xrrggbb @param {number} snow */
export function ropeOn(c, snow) {
  const k = clamp((snow - 0.08) / 0.2, 0, 1);
  if (!k) return c;
  const m = (/** @type {number} */ s, /** @type {number} */ i) => Math.round(((c >> s) & 255) + (ON_SNOW[i] - ((c >> s) & 255)) * k) << s;
  return m(16, 0) | m(8, 1) | m(0, 2);
}
/** @param {string} c #rrggbb @param {number} snow */
export const ropeHex = (c, snow) => (snow > 0.08 ? '#' + ropeOn(parseInt(c.slice(1), 16), snow).toString(16).padStart(6, '0') : c);

/** the side view's patches: a square of ground this many meters across, over and over, so many pixels to the meter */ const TILE = 48, RES = 4;
const N = TILE * RES;
/** @type {Float32Array | null} how much snow it takes to cover each */ let need = null;
function needs() {
  if (need) return need;
  need = new Float32Array(N * N);
  for (const [n, k, salt] of [[20, 0.6, 3], [100, 0.4, 9]]) {
    const L = Float32Array.from({ length: n * n }, (_, i) => { const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return v - Math.floor(v); });
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = (x * n) / N, Y = (y * n) / N, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), i1 = (i + 1) % n, j1 = ((j + 1) % n) * n;
      need[y * N + x] += k * ((L[j * n + i] * (1 - u) + L[j * n + i1] * u) * (1 - w) + (L[j1 + i] * (1 - u) + L[j1 + i1] * u) * w);
    }
  }
  return need;
}
/** @param {number} a @param {number} b @param {number} x */
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** @type {Map<string, { k: number, p: CanvasPattern | null }>} the last made of each */ const MADE = new Map();
/** the patches with so much snow, as chaseGL.js snowAt has them: w: across a course that wide, trodden along the middle (0: open ground)
 * @param {CanvasRenderingContext2D} ctx @param {number} snow @param {number} w */
function patches(ctx, snow, w) {
  const q = Math.round(snow * 40) / 40, id = w ? 'way' : 'field', was = MADE.get(id), k = q + w * 10;
  if (was?.k === k) return was.p;
  const Q = needs(), c = document.createElement('canvas');
  c.width = N; c.height = N;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')), im = g.createImageData(N, N), D = im.data;
  for (let y = 0, i = 0; y < N; y++) {
    const m = (y + 0.5) / RES, trod = w ? step(0.7, 2.2, Math.min(m, w - m)) * 0.42 : 0, on = q * 1.15 - trod;
    for (let x = 0; x < N; x++, i++) { const n = Q[i]; D[i * 4] = 237; D[i * 4 + 1] = 241; D[i * 4 + 2] = 246; D[i * 4 + 3] = 240 * step(n - 0.1, n + 0.08, on); }
  }
  g.putImageData(im, 0, 0);
  const p = ctx.createPattern(c, 'repeat');
  MADE.set(id, { k, p });
  return p;
}
/**
 * Snow on the side view's ground from meter s0 to s1: the patches lie on it, a strip of them at a time turned to its slope.
 * @param {CanvasRenderingContext2D} ctx @param {number} snow @param {number} s0 @param {number} s1
 * @param {{ x: (s: number) => number, y0: (s: number) => number, y1: (s: number) => number, foot: (s: number) => number, w: number, dpm: number, bare?: (s: number) => boolean }} o
 * y0, y1: from where to where on the picture (the lower first); foot: where the patches begin, dpm pixels a meter; w: the course's width, or 0
 */
export function sideSnow(ctx, snow, s0, s1, o) {
  const p = patches(ctx, snow, o.w), L = 4;
  if (!p) return;
  const { a: A, e: E } = ctx.getTransform(), whole = (/** @type {number} */ x) => (Math.round(x * A + E) - E) / A; // (strips meet between two pixels: no seam)
  ctx.save(); ctx.fillStyle = p;
  for (let s = Math.floor(s0 / L) * L; s < s1; s += L) {
    if (o.bare?.(s + L / 2)) continue;
    const a = o.x(s), b = o.x(s + L), xa = whole(a), xb = whole(b), f = o.foot(s), g = (o.foot(s + L) - f) / (b - a), u = (b - a) / (L * RES);
    const at = ((s % TILE) + TILE) % TILE;
    p.setTransform(new DOMMatrix([u, g * u, 0, -o.dpm / RES, a, f]).translate(-at * RES, 0));
    ctx.beginPath(); ctx.moveTo(xa, o.y0(s)); ctx.lineTo(xb, o.y0(s + L)); ctx.lineTo(xb, o.y1(s + L)); ctx.lineTo(xa, o.y1(s)); ctx.fill();
  }
  ctx.restore();
}
