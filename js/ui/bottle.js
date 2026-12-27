// The bottle on a race week's page (game/oil.js), full or empty. It says nothing about itself.

import { oilHere, oilOn } from '../game/oil.js';

/** @param {Parameters<typeof oilHere>[0]} s @param {Parameters<typeof oilHere>[1]} meet @param {number | null | undefined} temp */
export function bottleHtml(s, meet, temp) {
  if (!oilHere(s, meet, temp)) return '';
  const on = oilOn(s), B = (/** @type {string} */ c, /** @type {number[]} */ [x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  const glass = B('#3d4a2a', [3, 0, 3, 2]) + B('#5f7040', [3, 2, 3, 4]) + B('#5f7040', [2, 6, 5, 1]) + B('#5f7040', [1, 7, 7, 11]);
  return `<button type="button" class="bottle" data-oil="1" aria-label="A bottle"${on ? ' disabled' : ''}><svg viewBox="0 0 9 18" width="18" height="36" shape-rendering="crispEdges" aria-hidden="true">${glass}${on ? B('#a9b48d', [2, 8, 5, 8]) + B('#c9a227', [2, 16, 5, 1]) : B('#c9a227', [2, 9, 5, 8])}${B('#e4ecd0', [2, 8, 1, 6])}</svg></button>`;
}
