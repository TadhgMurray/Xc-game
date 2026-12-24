// The small target on screen (js/game/targets.js): the console's status line, and never while one of the race's
// questions is up or a jump is coming: it goes, and is back after.

import { esc } from '../util.js';

/** @typedef {import('../game/targets.js').Targets} Targets */

/** @param {Targets | null | undefined} T @returns {string} '' for nothing to say */
export function targetSpan(T) {
  const g = T?.cur;
  if (!T || !g) return '';
  const [what, how] = T.words(g);
  if (g.res) return `<span class="tgt ${g.res}">${g.res === 'made' ? 'Made it' : 'Missed'}: ${esc(what[0].toLowerCase() + what.slice(1))}</span>`;
  return `<span class="tgt">${esc(what)} <small>${esc(how)}</small></span>`;
}
