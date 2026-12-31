// Which kind each measured tree by a course is drawn as, and its leaves' color on the day: by its woods (look.js), the season (seasons.js) and the photograph.
import { clamp, hexToRgb } from '../util.js';
import { evergreen } from '../data/regions.js';
import { SET, kindAt, leafAt, woodKind, woodLeaf } from './look.js';
import { KIND } from './treeShapes.js';
/** @param {string} hex @returns {[number, number, number]} */
const rgb = (hex) => /** @type {[number, number, number]} */ (hexToRgb(hex).map((v) => v / 255));
/** scrub's green (coyote brush, gorse, chaparral: darker and greener than the dry grass around it), a little of the
 * photograph's own color in it (a gray photo pixel made the scrub gray lumps) @param {number} i @param {number[] | null} pc
 * @returns {[number, number, number]} */
function scrubCol(i, pc) {
  const base = rgb(['#4f6232', '#56693a', '#46592e', '#5d6c3c'][i % 4]);
  if (!pc) return base;
  // (a bush's lit side, most of it, comes out a quarter over this: at the grass's own brightness, it was a pale
  // ghost on the lawn; a bush stands darker than the grass around it)
  const lum = 0.3 * pc[0] + 0.55 * pc[1] + 0.15 * pc[2], k = clamp(0.3 / Math.max(0.05, lum), 0.6, 1.2);
  return /** @type {[number, number, number]} */ (base.map((c, j) => clamp((c * 0.75 + pc[j] * k * 0.25) * 0.8, 0, 1)));
}
/** a tree's own numbers, 0 to 1 @param {number} a @param {number} b */
const H = (a, b) => (Math.imul((a * 73856093) ^ (b * 19349663), 83492791) >>> 0) / 4294967296;
const TWIGS = ['#54483e', '#5b4e43', '#4e443d', '#5c4c40'].map(rgb), AWAY = rgb('#a8998b'), OAKS = ['#6e5038', '#785a3e', '#634732'].map(rgb);
/** which kinds' names are evergreen */ const EVER = new Set(Object.keys(KIND).filter(evergreen).map((k) => KIND[k]));
/**
 * A measured tree (chase.js plantLidar) as it is drawn (lidar.js TreeIn). @param {any} course @param {any} th its colors on the day
 * @param {((x: number, y: number, r: number) => [number, number, number] | null) | null} ph the photograph's color at a place
 * @param {any} t @param {number} i its own number @param {number} z the land's height there @returns {import('./lidar.js').TreeIn}
 */
export function treeOf(course, th, ph, t, i, z) {
  const L = t.L, bareDay = th.trees === 'bare', pc = ph ? ph(t.x, t.y, Math.max(1, L.r[1] * 0.35)) : null, at = { x: t.x, y: t.y, z, h: t.h, base: L.base, way: L.way, r: L.r, near: L.near, open: L.open, stem: !!L.stem, shrub: !!L.shrub, over: !!L.over };
  if (L.shrub) return { ...at, kind: 0, grown: false, leafy: bareDay ? 0.45 : 0.9, col: bareDay ? scrubCol(i, pc) : rgb(SET.under[i % SET.under.length]) };
  // (the photograph is a summer one: a dark crown, not yellow-green, and tall for its width, is a conifer's)
  const broad = pc ? (pc[0] + pc[1]) / 2 - pc[2] * 0.9 + H(i, 3) * 0.12 > 0.17 : th.trees !== 'conifer' && !th.pines;
  const kind = woodKind(course, t, H(i, 9), t.h > 9 && (!broad || t.h > 3.4 * Math.max(...L.r))), grown = !!L.grown, kin = kindAt(t.x, t.y, H(i, 9));
  const own = woodLeaf(kind, H(i, 7));
  if (EVER.has(kind)) return { ...at, base: L.b0, kind, grown, leafy: 0.9, col: own ?? leafAt('pine', H(i, 7), 2) };
  // its leaves on the ground: some of them by November, all but an oak's here and there in winter
  const oak = bareDay && H(i, 1) < 0.1, bare = (bareDay && !oak) || (th.season === 'late' && H(i, 11) < 0.34) || (th.season === 'dusk' && H(i, 11) < 0.12);
  if (oak) return { ...at, kind: kin, grown: false, leafy: 0.8, oak, col: OAKS[Math.floor(H(i, 2) * 3)] };
  // (bare: those by the course dark and clear, those behind them paler row by row, or a wood was one tangle)
  if (bare) { const a = TWIGS[Math.floor(H(i, 2) * 4)], b = Math.round((L.back ?? 0) * 4) / 4, k = 0.95 + H(i, 4) * 0.1; return { ...at, kind: kin, grown: false, leafy: 0.45, oak, back: b, col: /** @type {[number, number, number]} */ (a.map((v, j) => (v + (AWAY[j] - v) * b) * k)) }; }
  const of = th.season === 'dusk' ? (H(i, 12) < 0.45 ? 'late' : 'green') : th.season === 'spring' || th.season === 'late' ? th.season : th.season === 'turn' ? (H(i, 12) < 0.3 ? 'fall' : 'green') : th.trees === 'autumn' || th.leaves ? 'fall' : 'green';
  const tone = kind === KIND.field ? 1 : kind === KIND.birch ? 3 : H(i, 6) < 0.34 ? 1 : H(i, 6) < 0.6 ? kin : H(i, 6) < 0.82 ? 0 : 3;
  return { ...at, base: L.b0, kind, grown, leafy: 0.9, col: (of === 'fall' || of === 'late' ? null : own) ?? leafAt(of, H(i, 7), tone) };
}
