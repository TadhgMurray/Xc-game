// What the woods are: which kinds of trees stand where, and their colors. One place for the behind view, the side view and the palette.
import { hexToRgb } from '../util.js';
const hh = (/** @type {number} */ a, /** @type {number} */ b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;
/** a slow drift over the land, 0 to 1 @param {number} x @param {number} y @param {number} size m @param {number} salt */
export function drift(x, y, size, salt) {
  const X = x / size, Y = y / size, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const at = (/** @type {number} */ a, /** @type {number} */ b) => hh(a * 7919 + salt, b);
  const q = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  return Math.max(0, Math.min(0.9999, (q - 0.5) * 1.5 + 0.5)); // (its ends as often as its middle)
}
/** their leaves: fall's and summer's by kind (a maple's, an oak's, a pine's, a birch's), the pines', what grows under them */
export const SET = { fall: ['#b9522c', '#98683a', '#30493a', '#cfa040'], green: ['#527a36', '#456234', '#30493a', '#7f9a4c'], pine: ['#30493a', '#385240'], under: ['#46583a', '#4c5e3c'] };
/** how light each of a picture's five tones is, dark to light */ export const LIGHT = [0.56, 0.68, 0.86, 1.02, 1.2];
/** the wood in the crowns' pictures, dark and a birch's, and how light its three tones are */ export const WOOD = [[0.31, 0.275, 0.247], [0.64, 0.61, 0.54]], GRAIN = [0.72, 0.94, 1.12];
/** a tree's kind: they stand in groups, as they grow @param {number} x @param {number} y @param {number} u its own number */
export function kindAt(x, y, u) {
  const q = drift(x, y, 30, 5) + (u - 0.5) * 0.24;
  return q < 0.4 ? 0 : q < 0.78 ? 1 : 3;
}
/** how much lighter or darker than its kind a tree is */ const OWN = [0.95, 1.05];
/** a tree's leaves @param {'fall' | 'green' | 'pine'} of @param {number} u its own number @param {number} kind @returns {[number, number, number]} 0 to 1 */
export function leafAt(of, u, kind) {
  const L = SET[of], k = OWN[Math.floor(u * 4) & 1] / 255, q = hexToRgb(of === 'pine' ? L[u < 0.5 ? 0 : 1] : L[kind]);
  return [q[0] * k, q[1] * k, q[2] * k];
}
/** every color they have, in each light: the palette's (pixel.js), and their wood's. A tree is the same colors from first sight to the moment it is passed
 * @returns {[number, number, number][]} */
export function lookShades() {
  const P = /** @type {[number, number, number][]} */ ([]);
  for (const [L, K] of /** @type {[string[], number[]][]} */ ([[[...SET.fall, ...SET.green, ...SET.pine], OWN], [SET.under, [1]]])) for (const h of L) for (const l of LIGHT) for (const k of K) {
    const c = /** @type {[number, number, number]} */ (hexToRgb(h).map((v) => Math.round(Math.min(255, v * l * k))));
    if (!P.some((q) => 2 * (q[0] - c[0]) ** 2 + 4 * (q[1] - c[1]) ** 2 + 3 * (q[2] - c[2]) ** 2 < 40)) P.push(c);
  }
  for (const w of WOOD) for (const l of GRAIN) P.push(/** @type {[number, number, number]} */ (w.map((v) => Math.round(v * l * 255))));
  return P;
}
