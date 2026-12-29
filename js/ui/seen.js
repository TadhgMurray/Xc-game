// Stars for how good an athlete looks (game/seen.js): dark ones for now, gray for what they could be.

import { esc } from '../util.js';
import { starsOf, SURE } from '../game/seen.js';

/** @param {number} n */
const inWords = (n) => `${n >= 1 ? Math.floor(n) : ''}${n % 1 ? (n > 1 ? ' and a half' : 'half') : ''}`;
/** @param {number} now @param {number} [pot] @param {string} [more] said after it */
export function starRow(now, pot = now, more = '') {
  const t = `${inWords(now)} of 5 stars${pot > now ? `, could be ${inWords(pot)}` : ''}${more ? `, ${more}` : ''}`;
  return `<span class="sst" role="img" aria-label="${esc(t)}" title="${esc(t)}" style="--now:${now * 20}%;--pot:${pot * 20}%"><i></i><b></b></span>`;
}
/** How good they look. @param {import('../game/seen.js').Of} d @param {import('../game/seen.js').Seen} a @param {Parameters<typeof starsOf>[2]} [o] */
export function seenHtml(d, a, o) { const s = starsOf(d, a, o); const row = starRow(s.now, s.pot, SURE[s.sure]); return s.sure ? row : `<span class="sst-w">${row}<small class="sst-q" title="A guess so far">?</small></span>`; }
/** One thing about them, now. @param {import('../game/seen.js').Of} d @param {import('../game/seen.js').Seen} a @param {number} real @param {string} what */
export const partHtml = (d, a, real, what) => starRow(starsOf(d, a, { real, what }).now);
