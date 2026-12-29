// The interview after a race that mattered (js/game/interview.js), offered on its results under what else there is to do or see:
// the results never wait for it, and it is loaded when you say yes (interviewView.js).

import { esc } from '../util.js';
import { answered, interviewAfter } from '../game/interview.js';
import { saveCareer } from '../game/career.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('../game/interview.js').Tone} Tone */
/** The interview there is to have, and what is done with what you say. @typedef {{ x: import('../game/interview.js').Interview, meet: string, say: (said: Tone[]) => ReturnType<typeof answered> }} Talk */

/** The interview after a race of your own, or null. The race is recorded. @param {import('../game/career.js').Career} c @param {Race} race @param {import('../game/career.js').Meet} meet @returns {Talk | null} */
export function talkAfter(c, race, meet) {
  const x = interviewAfter(c, /** @type {any} */ (race), meet);
  if (!x) return null;
  saveCareer(c);
  return { x, meet: meet.name, say: (said) => { const r = answered(c, x, said); saveCareer(c); return r; } };
}
/** on the results @param {Talk} t */
export const pressHtml = (t) => `<div class="rp-offer" id="res-press"><p><b>Interview</b> ${esc(t.x.from)} would like a word.</p><button class="btn">Talk</button></div>`;
/** @param {Race} race @param {Talk} t */
export function pressClicks(race, t) {
  const box = $('#res-press'), pg = $('#scr-page');
  $('button', box).onclick = () => { void import('./interviewView.js').then((m) => { if (box.isConnected && !$opt('.replay', pg)) m.openInterview(pg, race, t, (n) => { box.innerHTML = `<p tabindex="-1"><b>Interview</b> ${n ? `${esc(t.x.from)} has what you said.` : 'You kept walking.'}</p>`; $('p', box).focus({ preventScroll: true }); }); }).catch((e) => { console.warn('interview', e); }); };
}
