// What the woods are: which kinds of trees stand where, and their colors. One place for the behind view, the side view and the palette.
import { hexToRgb } from '../util.js';
import { WOODS } from '../data/woods.js';
import { regionOf } from '../data/regions.js';
import { KIND } from './treeShapes.js';
const hh = (/** @type {number} */ a, /** @type {number} */ b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;
/** a slow drift over the land, 0 to 1 @param {number} x @param {number} y @param {number} size m @param {number} salt */
export function drift(x, y, size, salt) {
  const X = x / size, Y = y / size, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const at = (/** @type {number} */ a, /** @type {number} */ b) => hh(a * 7919 + salt, b);
  const q = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  return Math.max(0, Math.min(0.9999, (q - 0.5) * 1.5 + 0.5)); // (its ends as often as its middle)
}
/** their leaves: fall's, summer's, November's and spring's by kind (a maple's, an oak's, a pine's, a birch's), the pines', what grows under them */
export const SET = { fall: ['#b9522c', '#98683a', '#30493a', '#cfa040'], green: ['#527a36', '#456234', '#30493a', '#7f9a4c'], late: ['#86492f', '#7c5a38', '#30493a', '#a5823f'], spring: ['#6b9344', '#74904a', '#30493a', '#92ad58'], pine: ['#30493a', '#385240'], under: ['#46583a', '#4c5e3c'] };
/** how light each of a picture's five tones is, dark to light */ export const LIGHT = [0.56, 0.68, 0.86, 1.02, 1.2];
/** the wood in the crowns' pictures, dark and a birch's, and how light its three tones are */ export const WOOD = [[0.31, 0.275, 0.247], [0.64, 0.61, 0.54]], GRAIN = [0.72, 0.94, 1.12];
/** a tree's kind: they stand in groups, as they grow @param {number} x @param {number} y @param {number} u its own number */
export function kindAt(x, y, u) {
  const q = drift(x, y, 30, 5) + (u - 0.5) * 0.24;
  return q < 0.4 ? 0 : q < 0.78 ? 1 : 3;
}
/** the leaves of the kinds of treeShapes.js, two of each: a live oak's dull dark olive, a blue gum's gray green, a ponderosa's yellower than a fir's */
const OWNS = /** @type {Record<number, string[]>} */ ({ [KIND.live]: ['#4a5735', '#566140'], [KIND.tallpine]: ['#4b5f3a', '#43563a'], [KIND.youngpine]: ['#5a7043', '#50653d'], [KIND.fir]: ['#2f4838', '#385240'],
  [KIND.gum]: ['#66755a', '#5a6b52'], [KIND.cypress]: ['#33492f', '#3d5236'],
  [KIND.whitepine]: ['#3a5848', '#456451'], [KIND.redwood]: ['#2f4a34', '#3b543a'], [KIND.palm]: ['#5a7639', '#688041'], [KIND.willow]: ['#7c974f', '#6d8a47'] });
/** what grows by a course: what is known of it (js/data/woods.js), or what its country has (js/data/regions.js) @param {any} course @returns {{ mix: [string, number][], low?: [number, string], air?: string }} */
export const woodsOf = (course) => WOODS[course.id] ?? regionOf(course);
/** which kind of tree one is; they stand in groups, as they grow
 * @param {any} course @param {{ x: number, y: number, h: number, L: { r: number[], b0?: number } }} t @param {number} u its own number @param {boolean} slim tall for its width, and dark */
export function woodKind(course, t, u, slim) {
  const W = woodsOf(course);
  if (W.low && t.h < W.low[0]) return KIND[W.low[1]];
  if (slim && W.mix.some(([k]) => k === 'fir')) return KIND.fir;
  let q = Math.max(0, Math.min(0.999, drift(t.x, t.y, 42, 11) + (u - 0.5) * 0.3)) * 100;
  for (const [k, n] of W.mix) { if (q < n) return KIND[k]; q -= n; }
  return KIND[W.mix[0][0]];
}
/** its leaves' color, null: as look 3 has them (a maple's or an oak's of the season) @param {number} kind @param {number} u @returns {[number, number, number] | null} */
export function woodLeaf(kind, u) { const L = OWNS[kind]; return L ? /** @type {[number, number, number]} */ (hexToRgb(L[u < 0.5 ? 0 : 1]).map((v) => v / 255)) : null; }
/** how much lighter or darker than its kind a tree is */ const OWN = [0.95, 1.05];
/** a tree's leaves @param {'fall' | 'green' | 'pine' | 'late' | 'spring'} of @param {number} u its own number @param {number} kind @returns {[number, number, number]} 0 to 1 */
export function leafAt(of, u, kind) {
  const L = SET[of], k = OWN[Math.floor(u * 4) & 1] / 255, q = hexToRgb(of === 'pine' ? L[u < 0.5 ? 0 : 1] : L[kind]);
  return [q[0] * k, q[1] * k, q[2] * k];
}
/** every color they have, in each light: the palette's (pixel.js), and their wood's. A tree is the same colors from first sight to the moment it is passed
 * @param {any} [course] the kinds it has, and the shade inside their crowns @param {string} [season] seasons.js @returns {[number, number, number][]} */
export function lookShades(course = null, season = '') {
  const W = course ? woodsOf(course) : null, on = season === 'late' || season === 'dusk' ? SET.late : season === 'spring' ? SET.spring : [], own = W ? [...new Set([...W.mix.map((m) => m[0]), ...(W.low ? [W.low[1]] : [])])].flatMap((k) => OWNS[KIND[k]] ?? []) : [];
  const P = /** @type {[number, number, number][]} */ ([]);
  for (const [L, K] of /** @type {[string[], number[]][]} */ ([[[...SET.fall, ...SET.green, ...SET.pine], OWN], [SET.under, [1]], [own, [1, 0.66]], [W ? [...SET.fall, ...SET.green] : [], [0.66]], [on, [...OWN, 0.66]]])) for (const h of L) for (const l of LIGHT) for (const k of K) {
    const c = /** @type {[number, number, number]} */ (hexToRgb(h).map((v) => Math.round(Math.min(255, v * l * k))));
    if (!P.some((q) => 2 * (q[0] - c[0]) ** 2 + 4 * (q[1] - c[1]) ** 2 + 3 * (q[2] - c[2]) ** 2 < 40)) P.push(c);
  }
  for (const w of WOOD) for (const l of GRAIN) P.push(/** @type {[number, number, number]} */ (w.map((v) => Math.round(v * l * 255))));
  return P;
}
