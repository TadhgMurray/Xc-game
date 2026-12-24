// The small target on screen (js/game/targets.js): a card where the race's questions go, above the console on the
// right, and never with one of them: while a question is up the card is away, and it comes back after.

import { esc } from '../util.js';
import { $ } from './screenTypes.js';

/** @typedef {import('../game/targets.js').Targets} Targets */

export class TargetCard {
  /** @param {HTMLElement} root the race screen */
  constructor(root) {
    this.root = root;
    /** @type {HTMLElement | null} */ this.el = null;
    this.html = '';
  }
  clear() { this.el?.remove(); this.el = null; this.html = ''; }
  /** @param {Targets} T @param {boolean} on nothing else is up, and you're still running */
  update(T, on) {
    const g = on ? T.cur : null;
    if (!g) { if (this.el) this.clear(); return; }
    const [what, how] = T.words(g), word = g.res === 'made' ? 'Made it' : 'Missed';
    const html = `<p><b>${g.res ? word : 'Target'}</b> ${esc(what)}</p>${g.res ? '' : `<small>${esc(how)}</small>`}`;
    if (!this.el) { this.el = document.createElement('div'); $('.hud', this.root).appendChild(this.el); }
    if (this.html === html) return;
    this.html = html; this.el.innerHTML = html;
    this.el.className = `target${g.res ? ` ${g.res}` : ''}`;
  }
}
