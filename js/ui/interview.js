// The interview after a big result (js/game/interview.js): one question and three buttons, over the week or the season's end.

import { esc } from '../util.js';
import { interviewOf, reply } from '../game/interview.js';
import { saveCareer } from '../game/career.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('../game/career.js').Career} Career */

/** '' when nobody is asking. @param {Career} c */
export function interviewHtml(c) {
  const x = interviewOf(c);
  return x ? `<div class="chute" id="press"><h3>Interview</h3><p>${esc(x.who)} “${esc(x.ask)}”</p>
  <div class="says">${x.say.map((s) => `<button class="btn" data-reply="${s.k}">${s.k === 'none' ? s.t : `“${esc(s.t)}”`}</button>`).join('')}</div></div>` : '';
}
/** Once the page is up. @param {Career} c */
export function interviewClicks(c) {
  const box = $opt('#press'), x = box && interviewOf(c);
  if (!box || !x) return;
  box.onclick = (e) => {
    const k = /** @type {HTMLElement} */ (e.target).closest('[data-reply]')?.getAttribute('data-reply'), s = x.say.find((o) => o.k === k);
    if (!s) return;
    box.onclick = null;
    $('p', box).textContent = `${s.k === 'none' ? 'No comment.' : `You: “${s.t}”`} ${reply(c, x, s.k)}`;
    $('.says', box).remove();
    saveCareer(c);
  };
}
