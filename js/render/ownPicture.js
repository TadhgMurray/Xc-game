// A player's own land from above, in pixels: for the creator's map (ui/creatorMap.js) and under the course on its cards and small maps (overview.js).

import { clamp } from '../util.js';
import { OWN } from '../data/courses.js';
import { AREAS, JUMPS, LAND, PROPS, cornersOf, heightOf, lineOf, nearestOn, shoreOf } from '../game/ownCourse.js';
import { LOOKS, SEASONS } from '../game/ownLooks.js';

/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
const rgb = (/** @type {string} */ h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hash = (/** @type {number} */ i, /** @type {number} */ j) => (Math.imul((i * 73856093) ^ (j * 19349663), 2654435761) >>> 0) / 4294967296;
/** the trees' colors by the time of year: some of each @type {Record<string, string[]>} */
const CROWNS = { summer: ['#3f7a34', '#4a8a3b', '#356a30'], spring: ['#6aa348', '#7fb457', '#579140'], fall: ['#b5762c', '#c9952f', '#a4502a', '#7f7a35'], winter: ['#8a7c69', '#7b6d5c', '#978a77'] };
const NEEDLES = ['#335c38', '#2c5033', '#3d6a40'];

/** the ground: its color shaded by the lie of the land, a line every 5 m up @param {OwnDoc} doc @param {number} n so many squares each way */
export function groundOf(doc, n) {
  const cv = document.createElement('canvas'), x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), z = heightOf(doc), S = LAND / n, H = new Float32Array((n + 1) * (n + 1)), look = LOOKS[doc.look].theme, m = SEASONS[doc.season].month;
  cv.width = cv.height = n;
  for (let j = 0, q = 0; j <= n; j++) for (let i = 0; i <= n; i++) H[q++] = z(i * S, j * S);
  const dull = m < 3 ? 0.35 : 0, base = rgb(look.grass).map((v, i) => v * (1 - dull) + [150, 146, 120][i] * dull + 14), img = x.createImageData(n, n), D = img.data;
  for (let j = 0, p = 0; j < n; j++) for (let i = 0; i < n; i++, p += 4) {
    const q = j * (n + 1) + i, h = H[q], gx = (H[q + 1] - h) / S, gy = (H[q + n + 1] - h) / S, up = Math.floor(h / 5);
    // (lit from the northwest; a little of every square's own)
    let k = 1 + clamp((gx + gy) * 1.7, -0.34, 0.3) + (hash(i, j) - 0.5) * 0.05 + clamp(h, -30, 90) * 0.0016;
    if (n > 150 && (Math.floor(H[q + 1] / 5) !== up || Math.floor(H[q + n + 1] / 5) !== up)) k *= 0.87;
    for (let c = 0; c < 3; c++) D[p + c] = clamp(base[c] * k, 0, 255);
    D[p + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return cv;
}
/** what stands on it, and the water: drawn over the ground, k pixels to the meter @param {CanvasRenderingContext2D} x @param {OwnDoc} doc @param {number} k */
export function dressLand(x, doc, k) {
  const poly = (/** @type {[number, number][]} */ p, /** @type {string} */ fill, dx = 0, dy = 0) => { x.beginPath(); for (const [a, b] of p) x.lineTo((a + dx) * k, (b + dy) * k); x.closePath(); x.fillStyle = fill; x.fill(); };
  // the land painted, its edge ragged as laid ground is
  for (const [a, b, r, g] of doc.areas) {
    poly(blob(a, b, r), AREAS[g].col);
    const q = 6, dots = Math.round((r * r) / (q * q * 3)), light = g === 7 ? ['#e6c94f', '#d86f9a', '#fffbef'] : ['rgba(255,255,230,.2)', 'rgba(30,30,20,.16)'];
    for (let i = 0; i < dots; i++) { const t = hash(i, a) * 6.2832, d = r * 0.92 * Math.sqrt(hash(b, i)); x.fillStyle = light[i % light.length]; x.fillRect(Math.round((a + Math.cos(t) * d) * k), Math.round((b + Math.sin(t) * d) * k), Math.max(1, k * 2), Math.max(1, k * 2)); }
  }
  for (const p of doc.ponds) { poly(shoreOf(p, 1.07), '#5d6b46'); poly(shoreOf(p), '#3f78a8'); poly(shoreOf(p, 0.8), '#4a86b8', p[2] * 0.04, p[2] * 0.05); }
  const colors = LOOKS[doc.look].needles ? NEEDLES : CROWNS[doc.season], G = 12, n = Math.ceil(LAND / G), in_ = new Uint8Array(n * n);
  for (const [a, b, r] of doc.woods) for (let j = Math.max(0, Math.floor((b - r) / G)); j <= Math.min(n - 1, (b + r) / G); j++) for (let i = Math.max(0, Math.floor((a - r) / G)); i <= Math.min(n - 1, (a + r) / G); i++) if ((i * G + G / 2 - a) ** 2 + (j * G + G / 2 - b) ** 2 < r * r) in_[j * n + i] = 1;
  const px = Math.max(1, k * 2), crown = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ s, /** @type {string} */ c) => {
    const X = Math.round((a * k) / px) * px, Y = Math.round((b * k) / px) * px, R = Math.max(px, Math.round((s * k) / px) * px);
    x.fillStyle = 'rgba(20,30,25,.38)'; x.fillRect(X - R + px, Y - R + px, R * 2, R * 2);
    x.fillStyle = c; x.fillRect(X - R, Y - R + px, R * 2, R * 2 - px * 2); x.fillRect(X - R + px, Y - R, R * 2 - px * 2, R * 2);
    x.fillStyle = 'rgba(255,255,220,.22)'; x.fillRect(X - R + px, Y - R + px, R - px, R - px);
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (in_[j * n + i]) crown((i + 0.2 + hash(i, j) * 0.6) * G, (j + 0.2 + hash(j, i + 9) * 0.6) * G, 5 + hash(i + 3, j) * 2.5, colors[Math.floor(hash(i, j + 5) * colors.length)]);
  for (const [a, b] of doc.trees) crown(a, b, 6, colors[Math.floor(hash(a, b) * colors.length)]);
  for (const f of doc.fences) { x.strokeStyle = ['#efe6d2', '#2f5a2c', '#8b8a86', '#55606a'][f[4]]; x.lineWidth = Math.max(1.5, k * (f[4] === 1 ? 4 : 2.2)); x.beginPath(); x.moveTo(f[0] * k, f[1] * k); x.lineTo(f[2] * k, f[3] * k); x.stroke(); }
  for (const b of doc.blds) { const c = cornersOf(b), wall = ['#8a3f35', '#c9b48e', '#b5623f', '#e4dfd2', '#8d8f86'][b[2]]; poly(c, 'rgba(20,24,30,.4)', 4, 4); poly(c, wall); poly([c[0], c[1], [(c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2], [(c[0][0] + c[3][0]) / 2, (c[0][1] + c[3][1]) / 2]], 'rgba(255,255,255,.2)'); }
  for (const p of doc.props) propMark(x, p, p[0] * k, p[1] * k, k, 2);
  const l = doc.jumps.length ? lineOf(doc) : null;
  if (l) for (const j of doc.jumps) { const { i, off } = nearestOn(l, j[0], j[1]); if (off < 25) jumpMark(x, j[2], { x: l.X[i] * k, y: l.Y[i] * k, a: wayAt(l, i), w: l.w[i], k }); }
}
/** a patch of land's edge @param {number} a @param {number} b @param {number} r @returns {[number, number][]} */
export const blob = (a, b, r, n = 28) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, m = r * (0.95 + 0.05 * Math.sin(3 * t + a) + 0.04 * Math.sin(7 * t + b)); return [a + Math.cos(t) * m, b + Math.sin(t) * m]; });
/** which way the line goes at its point i @param {import('../game/ownCourse.js').Line} l @param {number} i */
export const wayAt = (l, i) => { const a = Math.max(0, i - 2), b = Math.min(l.n - 1, i + 2); return Math.atan2(l.Y[b] - l.Y[a], l.X[b] - l.X[a]); };
/** what stands about, from above: how long and how wide (m), its color and its top's @type {Record<string, [number, number, string, string]>} */
export const TOPS = { fans: [6, 2.4, '#d8452e', '#2f6fb0'], tent: [4, 4, '#f3efe2', '#d3ccb8'], flag: [1.6, 1, '#d8452e', '#f2b705'], banner: [5, 1, '#2f6fb0', '#fffbef'], stand: [14, 6, '#8d93a6', '#c3c8d4'], loos: [6, 1.6, '#3f7d8c', '#a9d3dc'], bus: [12, 2.8, '#e3a51f', '#f7cf62'], C: [4.6, 2, '#b8392c', '#e2705f'],
  stack: [4.4, 3.4, '#cda544', '#ecd07b'], tractor: [4, 2.4, '#2f7a34', '#f2c230'], windmill: [5, 5, '#e9e2cf', '#8a4a32'], silo: [5, 5, '#a9b1ba', '#dfe4e8'], scarecrow: [1.6, 0.8, '#8a5a30', '#e0b04a'], pumpkins: [4, 3, '#d9731c', '#f0a048'], logs: [4.4, 2, '#7a4f2b', '#b98a55'],
  rock: [3.4, 2.8, '#7d7f7c', '#b2b4ae'], table: [2.2, 1.8, '#8d6236', '#c1935c'], l: [1, 1, '#3a4048', '#ffe9a0'], Y: [12, 10, '#c99b5a', '#d8452e'], K: [7.4, 2, '#fffbef', '#c9d1c6'], fountain: [6, 6, '#a8a69c', '#6fb1d8'] };
/** one of the PROPS from above, no smaller than least @param {CanvasRenderingContext2D} x @param {number[]} p @param {number} X where in the picture @param {number} Y @param {number} k pixels to the meter @param {number} least pixels */
export function propMark(x, p, X, Y, k, least) { // eslint-disable-line max-params -- a drawing's
  const kind = PROPS[p[2]].k, [w, d, col, top] = TOPS[kind] ?? [3, 3, '#8d6236', '#c1935c'], f = Math.max(k, least / Math.min(w, d)), W = w * f, D = d * f, round = kind === 'silo' || kind === 'fountain' || kind === 'rock' || kind === 'windmill';
  x.save(); x.translate(X, Y); x.fillStyle = 'rgba(20,24,30,.38)'; x.rotate((p[3] * Math.PI) / 180);
  const shape = (/** @type {string} */ c, /** @type {number} */ a, /** @type {number} */ b, dx = 0, dy = 0) => { x.fillStyle = c; if (round) { x.beginPath(); x.ellipse(dx, dy, a / 2, b / 2, 0, 0, 7); x.fill(); } else x.fillRect(dx - a / 2, dy - b / 2, a, b); };
  shape('rgba(20,24,30,.38)', W, D, f * 0.7, f * 0.7); shape(col, W, D);
  if (kind === 'fans' || kind === 'pumpkins') for (let i = 0; i < 6; i++) { x.fillStyle = kind === 'fans' ? ['#fffbef', '#2f6fb0', '#f2b705'][i % 3] : top; x.fillRect(-W / 2 + ((i + 0.3) * W) / 6, (i % 2 ? -0.35 : 0.05) * D, W / 9, D * 0.4); } else if (kind === 'windmill') { x.strokeStyle = top; x.lineWidth = Math.max(1, f * 0.8); x.beginPath(); for (const a of [0.8, 2.37]) { x.moveTo(-Math.cos(a) * W * 0.8, -Math.sin(a) * W * 0.8); x.lineTo(Math.cos(a) * W * 0.8, Math.sin(a) * W * 0.8); } x.stroke(); } else if (kind === 'K') shape(top, W * 0.9, D * 0.55, 0, D * 0.1); else shape(top, W * 0.62, D * 0.5, -W * 0.06, -D * 0.08);
  x.restore();
}
/** what is jumped, across the line there @param {CanvasRenderingContext2D} x @param {number} n which (JUMPS) @param {{ x: number, y: number, a: number, w: number, k: number, least?: number }} at a: which way the line goes; least: no thinner (pixels) */
export function jumpMark(x, n, { x: X, y: Y, a, w, k, least = 2 }) {
  const { k: kind, w: long } = JUMPS[n], W = Math.max(least * 2.4, w * k * (kind === 'creek' ? 1.7 : kind === 'pit' || kind === 'pond' ? 0.95 : 1)), L = Math.max(least, long * k);
  x.save(); x.translate(X, Y); x.rotate(a);
  const bar = (/** @type {string} */ c, l = L, b = W, dx = 0) => { x.fillStyle = c; x.fillRect(dx - l / 2, -b / 2, l, b); };
  if (kind === 'hay') { bar('#8d6a22', L + 2, W + 2); bar('#e8c558'); for (let i = 1; i < 5; i++) { x.fillStyle = '#a8842f'; x.fillRect(-L / 2, -W / 2 + (i * W) / 5, L, 1); } } else if (kind === 'log') { bar('#3f2714', L + 2, W + 2); bar('#8a5a30'); bar('#b98a55', L * 0.35, W, -L * 0.15); } else if (kind === 'creek') { bar('#d8e6ea', L + 2); bar('#3f78a8'); bar('#76b3d6', L * 0.3, W * 0.86, -L * 0.1); } else {
    for (const [c, m] of /** @type {[string, number][]} */ (kind === 'pond' ? [['#5d6b46', 1.15], ['#3f78a8', 1], ['#76b3d6', 0.5]] : [['#6f5539', 1.1], ['#4c3626', 0.9]])) { x.fillStyle = c; x.beginPath(); x.ellipse(0, 0, Math.max(least * 0.7, (L / 2) * 1.15) * m, (W / 2) * m, 0, 0, 7); x.fill(); }
  }
  x.restore();
}
/** @type {Map<string, HTMLCanvasElement>} */ const made = new Map();
/** the whole of it as one picture, kept for a while @param {OwnDoc} doc @param {string} id @param {boolean} [again] made anew: it has changed */
export function pictureOf(doc, id, again = false) {
  let cv = again ? undefined : made.get(id);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = cv.height = 800;
    const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
    x.imageSmoothingEnabled = false; x.drawImage(groundOf(doc, 200), 0, 0, 800, 800); dressLand(x, doc, 0.5);
    made.set(id, cv);
    if (made.size > 12) made.delete(/** @type {string} */ (made.keys().next().value));
  }
  return cv;
}
OWN.picture = (id) => { const c = OWN.get(id); return c?.own && typeof document !== 'undefined' ? pictureOf(c.own, c.id) : null; };
