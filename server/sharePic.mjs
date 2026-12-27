// The picture a shared link shows where it is sent (server/share.mjs): 1200 by 630, drawn here from the few numbers kept, with no browser and no
// packages. What goes where is js/game/shareCard.js pictureOf, as in the game's own picture; the letters are the game's (shareFont.json, made by
// tools/sharefont.py); the finish behind them is a small picture made ahead (img/finish/, tools/finishpics.cjs). Nothing anybody sent is opened as a picture.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { DOTS, LINE, WIDE, pictureOf } from '../js/game/shareCard.js';

const deflate = promisify(zlib.deflate);
const W = WIDE.w, H = WIDE.h;
/** @type {Record<string, { em: number, g: Record<string, [number, number[][]]> }> | null} */ let faces = null;
const facesNow = () => (faces ??= JSON.parse(fs.readFileSync(new URL('./shareFont.json', import.meta.url), 'utf8')));

/** a letter as this face has it: without its marks where it has none with them, else nothing @param {string} f @param {string} c */
function glyph(f, c) { const { g } = facesNow()[f]; return g[c] ?? g[c.normalize('NFKD')[0]] ?? null; }
/** a line with only what can be drawn @param {string} f @param {string} t */
const letters = (f, t) => [...t.normalize('NFC')].map((c) => glyph(f, c)).filter(Boolean);
/** @param {string} f @param {string} t @param {number} s */
export const wide = (f, t, s) => letters(f, t).reduce((w, g) => w + g[0], 0) * (s / facesNow()[f].em);
/** whether most of a name can be drawn @param {string} t */
export const canDraw = (t) => { const L = [...t.normalize('NFC')].filter((c) => c !== ' '); return L.filter((c) => glyph('lcd', c)).length * 2 > L.length; };

/** @param {string} c #rgb, #rrggbb or rgba(r,g,b,a) @returns {[number, number, number, number]} */
function color(c) {
  if (c[0] !== '#') { const [r, g, b, a] = (c.match(/[\d.]+/g) ?? []).map(Number); return [r, g, b, a ?? 1]; }
  const h = c.length === 4 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
}

class Page {
  constructor() { this.px = Buffer.alloc(W * H * 3); /** how much of each pixel the letters being drawn cover */ this.a = new Float32Array(W * H + 1); }
  /** @param {number} i a pixel @param {number[]} c @param {number} k how much of it, 0 to 1 */
  mix(i, c, k) { const { px } = this, o = i * 3; for (let j = 0; j < 3; j++) px[o + j] += (c[j] - px[o + j]) * k; }
  /** @param {number} x @param {number} y @param {number} w @param {number} h @param {string} col */
  rect(x, y, w, h, col) {
    const c = color(col);
    for (let j = Math.max(0, Math.round(y)); j < Math.min(H, Math.round(y + h)); j++) for (let i = Math.max(0, Math.round(x)); i < Math.min(W, Math.round(x + w)); i++) this.mix(j * W + i, c, c[3]);
  }
  /** the dotted board @param {number} y @param {number} h */
  strip(y, h) {
    const on = color(DOTS.on), dot = color(DOTS.c), n = DOTS.by, cell = Array.from({ length: n * n }, (_, i) => Math.min(1, Math.max(0, DOTS.r + 0.3 - Math.hypot((i % n) + 0.5 - n / 2, Math.floor(i / n) + 0.5 - n / 2))));
    for (let j = y; j < y + h; j++) for (let i = 0; i < W; i++) { const at = j * W + i; this.mix(at, on, 1); const k = cell[((j - y) % n) * n + (i % n)]; if (k) this.mix(at, dot, k); }
    this.rect(0, y, W, LINE.h, LINE.c);
  }
  /** a side of a shape: how much of each pixel right of it is covered, as differences along the row @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
  side(x0, y0, x1, y1) {
    if (y0 === y1) return;
    const { a } = this, dir = y0 < y1 ? 1 : -1;
    if (dir < 0) { [x0, x1] = [x1, x0]; [y0, y1] = [y1, y0]; }
    const slope = (x1 - x0) / (y1 - y0);
    let x = x0 + (y0 < 0 ? -y0 * slope : 0);
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++) {
      const dy = Math.min(y + 1, y1) - Math.max(y, y0), nx = x + slope * dy, d = dy * dir, lo = Math.min(x, nx), hi = Math.max(x, nx), i0 = Math.floor(lo), i1 = Math.ceil(hi), row = y * W;
      x = nx;
      if (i1 >= W || i0 < 0) { if (i0 < W) a[row + Math.max(0, i0)] += d; continue; }
      if (i1 <= i0 + 1) { const m = (lo + hi) / 2 - i0; a[row + i0] += d * (1 - m); a[row + i0 + 1] += d * m; continue; }
      const s = 1 / (hi - lo), f0 = lo - i0, a0 = 0.5 * s * (1 - f0) * (1 - f0), f1 = hi - i1 + 1, am = 0.5 * s * f1 * f1;
      a[row + i0] += d * a0;
      if (i1 === i0 + 2) a[row + i0 + 1] += d * (1 - a0 - am);
      else { const a1 = s * (1.5 - f0); a[row + i0 + 1] += d * (a1 - a0); for (let i = i0 + 2; i < i1 - 1; i++) a[row + i] += d * s; const a2 = a1 + (i1 - i0 - 3) * s; a[row + i1 - 1] += d * (1 - a2 - am); }
      a[row + i1] += d * am;
    }
  }
  /** the shape put down in a color, and the board clean for the next @param {string} col @param {number} y0 @param {number} y1 */
  fill(col, y0, y1) {
    const c = color(col), { a } = this;
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++) {
      let on = 0;
      for (let i = y * W; i < (y + 1) * W; i++) { on += a[i]; a[i] = 0; const k = Math.min(1, Math.abs(on)); if (k > 0.004) this.mix(i, c, k * c[3]); }
    }
    a[H * W] = 0;
  }
  /** @param {import('../js/game/shareCard.js').Text} o @param {number} dx @param {number} dy @param {string} col */
  letters({ f, s, x, y, t, a }, dx, dy, col) {
    const k = s / facesNow()[f].em, w = wide(f, t, s);
    let at = x + dx - (a === 'r' ? w : a === 'c' ? w / 2 : 0);
    for (const [adv, shape] of letters(f, t)) { for (const p of shape) this.contour(p, at, y + dy, k); at += adv * k; }
    this.fill(col, y + dy - s * 1.2, y + dy + s * 0.5);
  }
  /** a letter's outline, its curves in short pieces @param {number[]} p @param {number} ox @param {number} oy @param {number} k */
  contour(p, ox, oy, k) {
    const n = p.length / 3, X = (/** @type {number} */ i) => ox + p[(i % n) * 3] * k, Y = (/** @type {number} */ i) => oy - p[(i % n) * 3 + 1] * k, on = (/** @type {number} */ i) => p[(i % n) * 3 + 2];
    let b = 0; while (b < n && !on(b)) b++;
    let x = b < n ? X(b) : (X(0) + X(n - 1)) / 2, y = b < n ? Y(b) : (Y(0) + Y(n - 1)) / 2;
    if (b === n) b = -1;
    for (let i = b + 1; i <= b + n; i++) {
      if (on(i)) { this.side(x, y, X(i), Y(i)); x = X(i); y = Y(i); continue; }
      const cx = X(i), cy = Y(i), end = on(i + 1), ex = end ? X(i + 1) : (cx + X(i + 1)) / 2, ey = end ? Y(i + 1) : (cy + Y(i + 1)) / 2, m = 5, sx = x, sy = y;
      for (let j = 1; j <= m; j++) { const u = j / m, v = 1 - u, qx = v * v * sx + 2 * v * u * cx + u * u * ex, qy = v * v * sy + 2 * v * u * cy + u * u * ey; this.side(x, y, qx, qy); x = qx; y = qy; }
      if (end) i++;
    }
  }
  /** @param {import('../js/game/shareCard.js').Text} o */
  text(o) {
    for (const [dx, dy, c] of o.sh ?? []) { if (o.out && c === o.out.c) this.edge(o, dx, dy); this.letters(o, dx, dy, c); }
    if (o.out) { this.edge(o, 0, 0); for (const [dx, dy, c] of o.sh ?? []) if (c !== o.out.c) this.letters(o, dx, dy, c); }
    this.letters(o, 0, 0, o.c);
  }
  /** @param {import('../js/game/shareCard.js').Text} o @param {number} x @param {number} y */
  edge(o, x, y) { const e = o.out; if (e) for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) this.letters(o, x + a * e.by, y + b * e.by, e.c); }
  /** the course's outline, white in a dark casing, a red square at the finish @param {number[][]} p @param {number} s */
  way(p, s) {
    const X = p.map((q) => q[0]), Y = p.map((q) => q[1]), m = s / 2 + 6, x0 = Math.max(0, Math.floor(Math.min(...X) - m)), y0 = Math.max(0, Math.floor(Math.min(...Y) - m)), x1 = Math.min(W, Math.ceil(Math.max(...X) + m)), y1 = Math.min(H, Math.ceil(Math.max(...Y) + m)), w = x1 - x0;
    const D = new Float32Array(w * (y1 - y0)).fill(99);
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
      for (let y = Math.max(y0, Math.floor(Math.min(ay, by) - m)); y < Math.min(y1, Math.max(ay, by) + m); y++) for (let x = Math.max(x0, Math.floor(Math.min(ax, bx) - m)); x < Math.min(x1, Math.max(ax, bx) + m); x++) {
        const px = x + 0.5 - ax, py = y + 0.5 - ay, u = Math.min(1, Math.max(0, (px * dx + py * dy) / l)), d = Math.hypot(px - dx * u, py - dy * u), k = (y - y0) * w + x - x0;
        if (d < D[k]) D[k] = d;
      }
    }
    for (const [r, c] of /** @type {[number, string][]} */ ([[s / 2 + 4, LINE.c], [s / 2, '#ffffff']])) { const q = color(c); D.forEach((d, i) => { const k = Math.min(1, Math.max(0, r + 0.5 - d)); if (k) this.mix((y0 + Math.floor(i / w)) * W + x0 + (i % w), q, k); }); }
    const [ex, ey] = p[p.length - 1];
    this.rect(ex - 11, ey - 11, 22, 22, LINE.c); this.rect(ex - 7, ey - 7, 14, 14, '#c4361f');
  }
  /** the finish, each of its pixels as big as fills the picture's width @param {Finish} im */
  frame(im) {
    const k = W / im.w;
    for (let y = 0; y < H; y++) { const r = Math.min(im.h - 1, Math.floor(y / k)) * im.w; for (let x = 0; x < W; x++) im.px.copy(this.px, (y * W + x) * 3, (r + Math.floor(x / k)) * 3, (r + Math.floor(x / k)) * 3 + 3); }
  }
}

/** @typedef {{ w: number, h: number, px: Buffer }} Finish */
/** One of our own finish pictures: a PNG with a palette or in plain colors, 8 bits. @param {Buffer} b @returns {Finish} */
export function readPng(b) {
  let w = 0, h = 0, kind = 0, /** @type {Buffer | null} */ pal = null; const parts = [];
  for (let o = 8; o < b.length;) {
    const n = b.readUInt32BE(o), k = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n);
    if (k === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); kind = d[9]; if (d[8] !== 8 || d[12] || ![2, 3, 6].includes(kind)) throw new Error('not one of ours'); } else if (k === 'PLTE') pal = d; else if (k === 'IDAT') parts.push(d);
    o += n + 12;
  }
  const by = kind === 3 ? 1 : kind === 2 ? 3 : 4, z = zlib.inflateSync(Buffer.concat(parts)), row = w * by, raw = Buffer.alloc(row * h), px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    const f = z[y * (row + 1)], s = y * (row + 1) + 1, o = y * row;
    for (let i = 0; i < row; i++) {
      const l = i >= by ? raw[o + i - by] : 0, u = y ? raw[o + i - row] : 0, c = y && i >= by ? raw[o + i - row - by] : 0;
      let p = 0;
      if (f === 1) p = l; else if (f === 2) p = u; else if (f === 3) p = (l + u) >> 1; else if (f === 4) { const q = l + u - c, dl = Math.abs(q - l), du = Math.abs(q - u), dc = Math.abs(q - c); p = dl <= du && dl <= dc ? l : du <= dc ? u : c; }
      raw[o + i] = z[s + i] + p;
    }
  }
  for (let i = 0; i < w * h; i++) for (let j = 0; j < 3; j++) px[i * 3 + j] = kind === 3 && pal ? pal[raw[i] * 3 + j] : raw[i * by + j];
  return { w, h, px };
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
/** @param {string} k @param {Buffer} d */
export function chunk(k, d) {
  const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(k, 4, 'latin1'); d.copy(b, 8);
  let c = 0xffffffff; for (let i = 4; i < d.length + 8; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  b.writeUInt32BE((c ^ 0xffffffff) >>> 0, d.length + 8);
  return b;
}
/** @param {Buffer} px W by H, 3 a pixel @returns {Promise<Buffer>} */
async function writePng(px) {
  const raw = Buffer.alloc(H * (W * 3 + 1)), head = Buffer.alloc(13);
  for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', await deflate(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

/** @param {import('../js/game/shareCard.js').Card} c @param {Finish} finish @param {number[] | null} [arch] @returns {Promise<Buffer>} a PNG */
export function drawShared(c, finish, arch = null) {
  const P = new Page(), card = canDraw(c.name) ? c : { ...c, name: 'A runner' };
  for (const o of pictureOf(card, { arch, wide })) {
    if (o.k === 'frame') P.frame(finish); else if (o.k === 'strip') P.strip(o.y, o.h); else if (o.k === 'rect') P.rect(o.x, o.y, o.w, o.h, o.c); else if (o.k === 'way') P.way(o.p, o.s); else P.text(o);
  }
  return writePng(P.px);
}
