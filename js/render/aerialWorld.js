// A venue's ground from above (js/data/aerials.js) laid over the behind view's world: what kind of
// ground lies at a world point, where its trees stand and which cells are roofs, so the field
// beside the course, the trees and the buildings are where they are on the real ground.

import { AERIALS, aerialCells, GROUND } from '../data/aerials.js';

/**
 * @typedef {object} AerialWorld
 * @property {(x: number, y: number) => string | null} kind  the ground at a world point (null off the grid)
 * @property {(x: number, y: number) => string | null} kindM  the ground most of the cells around a world point are (a lone
 *   cell of another kind, a misread speck in the photo, isn't): for what grows on it and its color
 * @property {(x: number, y: number) => [number, number]} frac  the cell at a world point, fractional (its middle at i + 0.5)
 * @property {(x: number, y: number) => number} index  the cell at a world point (-1 off the grid)
 * @property {(i: number, j: number) => [number, number]} world  the middle of cell (i, j) in the world
 * @property {Uint8Array} cells
 * @property {() => Uint8Array} most  as kindM has them, every cell
 * @property {number} w
 * @property {number} h
 * @property {number} size  a cell's width in meters
 */

/** @type {WeakMap<object, AerialWorld>} */
const cache = new WeakMap();

/**
 * The aerial of a course, placed in its world, or null if it has none.
 * @param {{ id: string }} course @param {{ placed?: { k: number, ox: number, oy: number }, mk: number }} plan
 * @returns {AerialWorld | null}
 */
export function aerialWorld(course, plan) {
  const a = AERIALS[course.id];
  if (!a) return null;
  const hit = cache.get(plan);
  if (hit) return hit;
  const { k, ox, oy } = plan.placed ?? { k: plan.mk, ox: 0, oy: 0 }, [ta, tb, tc, td, te, tf] = a.T;
  const det = ta * td - tb * tc, cells = aerialCells(a), { w, h } = a;
  /** @type {Uint8Array | undefined} */ let major;
  /** @type {AerialWorld} */
  const out = {
    cells, w, h, size: Math.hypot(ta, tb) * k,
    kind(x, y) { const q = out.index(x, y); return q < 0 ? null : GROUND[cells[q]]; },
    kindM(x, y) { const q = out.index(x, y); return q < 0 ? null : GROUND[(major ??= majority(cells, w, h))[q]]; },
    most: () => (major ??= majority(cells, w, h)),
    frac(x, y) {
      const mx = (x - ox) / k - te, my = -(y - oy) / k - tf;
      return [(td * mx - tc * my) / det, (-tb * mx + ta * my) / det];
    },
    index(x, y) {
      const mx = (x - ox) / k - te, my = -(y - oy) / k - tf;
      const i = Math.floor((td * mx - tc * my) / det), j = Math.floor((-tb * mx + ta * my) / det);
      return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i;
    },
    world(i, j) {
      const mx = ta * (i + 0.5) + tc * (j + 0.5) + te, my = tb * (i + 0.5) + td * (j + 0.5) + tf;
      return [mx * k + ox, -my * k + oy];
    },
  };
  cache.set(plan, out);
  return out;
}

/**
 * Each cell as the kind most of the 3 x 3 round it are (itself when none has more than 4 of the 9).
 * @param {Uint8Array} cells @param {number} w @param {number} h @returns {Uint8Array}
 */
function majority(cells, w, h) {
  const out = cells.slice(), n = new Uint8Array(16);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    n.fill(0);
    let best = cells[j * w + i], bn = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const c = cells[(j + b) * w + i + a], k = ++n[c];
      if (k > bn) { bn = k; best = c; }
    }
    if (bn > 4) out[j * w + i] = best;
  }
  return out;
}

/** ground a runner could see under its feet as paved: no grass on it @param {string | null} g */
export const pavedGround = (g) => g === 'asphalt' || g === 'concrete' || g === 'roof' || g === 'track';

/** the shoulder's flat color on each kind of ground (null: the theme's own) @type {Record<string, string | null>} */
export const GROUND_COL = {
  dry: null, lawn: '#5d8a38', tree: '#8c7444', asphalt: '#66686b', roof: '#9a988f', concrete: '#b6b1a4',
  water: '#4f8fb0', track: '#b4503e', sand: '#cdb487',
};
