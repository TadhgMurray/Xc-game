// A word in the finish chute, on the results of a career race (js/game/chute.js): three things to say, or leave it.

import { esc } from '../util.js';
import { chuteOf, speak } from '../game/chute.js';
import { saveCareer } from '../game/career.js';
import { $ } from './screenTypes.js';

/** @typedef {import('../game/chute.js').Chute} Chute */
/** @typedef {import('../game/career.js').Career} Career */
/** @typedef {Pick<Chute, 'nm' | 'gap' | 'won' | 'say'> & { pick: (k: Chute['say'][number]['k']) => string }} Word */

/** The word to have after a race of your own, or null. @param {Career} c @param {import('./screenTypes.js').Race} race
 * @param {import('../game/career.js').Meet} meet @param {number} wi the week it was in @returns {Word | null} */
export function wordAfter(c, race, meet, wi) {
  const x = chuteOf(c, race, meet, wi);
  return x && { ...x, pick: (k) => { const t = speak(c, x, k); saveCareer(c); return t; } };
}
/** @param {Word} w */
export const chuteHtml = (w) => `<div class="chute"><h3>In the finish chute</h3><p>${esc(w.nm)} is right beside you, ${w.gap < 0.1 ? 'level with you' : `${w.gap.toFixed(1)} s ${w.won ? 'behind' : 'ahead'}`} at the line.</p>
  <div class="says">${w.say.map((x) => `<button class="btn" data-say="${x.k}">${x.k === 'none' ? x.t : `"${esc(x.t)}"`}</button>`).join('')}</div></div>`;
/** @param {Word} w */
export function chuteClicks(w) {
  const box = $('.chute');
  box.onclick = (e) => {
    const k = /** @type {HTMLElement} */ (e.target).closest('[data-say]')?.getAttribute('data-say'), x = w.say.find((o) => o.k === k);
    if (!x) return;
    box.onclick = null;
    $('p', box).textContent = `${x.k === 'none' ? 'You say nothing.' : `You: "${x.t}"`} ${w.pick(x.k)}`;
    $('.says', box).remove();
  };
}
