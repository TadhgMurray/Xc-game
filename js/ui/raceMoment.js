// The race's questions on screen (sim/moments.js): a card above the console, on the right, with
// what's happening, yes (Y) and no (X), and a bar for the time left. It goes by itself when the
// moment passes; nothing waits on it.

import { esc, clamp } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { answerMoment } from '../sim/moments.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('../sim/moments.js').Moment} Moment */
/** @typedef {import('./raceScreen.js').Assist} Assist */

/**
 * Whether a race on this screen asks the player anything: one player, not online or split, not a relay.
 * @param {Race} race @param {string} mode @param {unknown} mp the multiplayer hooks, if any
 */
export const offersMoments = (race, mode, mp) => mode === 'player' && !mp && race.humans.length === 1 && !race.relay;

/** @param {import('../sim/types.js').Athlete} a */
const him = (a) => (a.sex === 'F' ? 'her' : 'him');
/** @param {string} yes @param {string} no */
const btns = (yes, no) => `<div class="mo-b"><button class="cbtn on" data-mo="yes">${yes}<kbd>Y</kbd></button><button class="cbtn" data-mo="no">${no}<kbd>X</kbd></button></div>`;

/** @param {Moment} m @param {Runner} P @param {Assist} assist */
function cardHtml(m, P, assist) {
  const o = m.who, nm = o ? `<b>${esc(shortName(o.ath))}</b>` : '';
  if (m.k === 'move' && o) {
    const team = o.team && o.team !== P.team ? ` <small>${esc(o.team.short)}</small>` : '';
    return `<p>${nm}${team} makes a move.</p>${btns(`Go with ${him(o.ath)}`, `Let ${him(o.ath)} go`)}<i class="mo-t"></i>`;
  }
  if (m.k === 'hill' && m.hill) {
    const h = m.hill, e = m.est;
    const cost = e && assist !== 'none' ? `<small>Attacking it: about ${Math.max(1, Math.round(e.saved))} s quicker up it, for ${Math.max(1, Math.round(e.cost * 100))}% of your reserve.</small>` : '';
    return `<p><b>${esc(h.name)}</b> ahead: ${Math.round(h.len / 10) * 10} m, up ${Math.round(h.rise)} m.${cost ? `<br>${cost}` : ''}</p>${btns('Attack it', 'Run it even')}<i class="mo-t"></i>`;
  }
  if (m.k === 'pack' && o) return `<p>Teammate ${nm} is on your shoulder.</p>${btns(`Bring ${him(o.ath)}`, 'Own race')}<i class="mo-t"></i>`;
  const why = assist === 'full' ? ', and your reserve lasts a sprint from here' : '';
  return `<p><span class="mo-d"></span> m to go${why}.</p>${btns('Kick for home', 'Not yet')}`;
}

export class MomentCard {
  /** @param {HTMLElement} root the race screen */
  constructor(root) {
    this.root = root;
    /** @type {HTMLElement | null} */ this.el = null;
    /** @type {Moment | null} */ this.of = null;
  }
  clear() { this.el?.remove(); this.el = null; this.of = null; }
  /**
   * Show the player's moment, if any. With no assists the kick isn't offered from as far out as
   * the reserve would last (that would say so), only from 300 m.
   * @param {Race} race @param {Runner} P @param {Assist} assist @param {boolean} on
   */
  update(race, P, assist, on) {
    const m = on && race.moments && !P.done ? (P.moment?.held ? null : P.moment) ?? null : null, toGo = race.legEnd(P) - P.s;
    if (!m || (m.k === 'kick' && assist === 'none' && toGo > 300)) { this.clear(); return; }
    if (this.of !== m || !this.el) {
      this.clear();
      const el = document.createElement('div');
      el.className = `moment mo-${m.k}`;
      el.innerHTML = cardHtml(m, P, assist);
      $('.hud', this.root).appendChild(el);
      this.el = el; this.of = m;
    }
    const bar = $opt('.mo-t', this.el), d = $opt('.mo-d', this.el), m10 = String(Math.round(toGo / 10) * 10);
    if (bar && isFinite(m.until)) bar.style.width = `${clamp((m.until - race.t) / (m.until - m.t), 0, 1) * 100}%`;
    if (d && d.textContent !== m10) d.textContent = m10;
  }
  /** A tap or Y (yes) or X (no), while the card is up. @param {Race} race @param {Runner} P @param {boolean} yes */
  answer(race, P, yes) {
    if (!P.moment || !this.el) return;
    answerMoment(race, P, yes);
    this.clear();
  }
}
