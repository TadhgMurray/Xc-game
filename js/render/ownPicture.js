// A player's own land from above, in pixels: for the creator's map (ui/creatorMap.js) and under the course on its cards and small maps (overview.js).

import { clamp } from '../util.js';
import { OWN } from '../data/courses.js';
import { LAND, cornersOf, heightOf, shoreOf } from '../game/ownCourse.js';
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
}
/** @type {Map<string, HTMLCanvasElement>} */ const made = new Map();
/** the whole of it as one picture, kept for a while @param {OwnDoc} doc @param {string} id */
export function pictureOf(doc, id) {
  let cv = made.get(id);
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
