// Your coach on the course, on screen (js/game/myCoach.js): where to stand on the start sheet, and the call as you go by.

import { esc } from '../util.js';
import { courseSpots } from '../sim/coachSpot.js';
import { coachPick } from '../game/myCoach.js';
import { $ } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */

/** The start sheet's pick: no coach, or a place. @param {Race} race */
export function coachPicker(race) {
  const spots = courseSpots(race), cur = coachPick(), on = cur && (spots.some((s) => s.label === cur) ? cur : spots[0].label);
  const chip = (/** @type {string} */ k, /** @type {string} */ t, /** @type {string} */ tip) => `<button class="chip${k === on ? ' on' : ''}" data-mycoach="${esc(k)}" title="${esc(tip)}">${esc(t)}</button>`;
  return `<div class="st-sec my-coach"><h4>Your coach</h4><div class="chips">${chip('', 'No coach', 'Run it on your own')}${spots.map((s) => chip(s.label, s.label, s.name)).join('')}</div>
    <p class="muted">Calls out what you can't see as you go by.</p></div>`;
}

export class CoachCall {
  /** @param {HTMLElement} root the race screen @param {string} [who] whose words they are */
  constructor(root, who = 'Coach') { this.root = root; this.who = who; this.text = ''; /** @type {HTMLElement | null} */ this.el = null; }
  /** @param {string} text '' for nothing */
  show(text) {
    if (text === this.text) return;
    this.text = text;
    this.el?.remove(); this.el = null;
    if (!text) return;
    const el = document.createElement('div');
    el.className = 'coach-call'; el.innerHTML = `<b>${this.who}</b> ${esc(text)}`;
    $('.hud', this.root).appendChild(el); this.el = el;
  }
}
