// The race's questions on screen (sim/moments.js): a card above the console, on the right, with
// what's happening, yes (Y) and no (X), and a bar for the time left. It goes by itself when the
// moment passes; nothing waits on it.

import { esc, clamp, ordinal } from '../util.js';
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

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
/** the one to beat: who decides the team race @param {import('../sim/moments.js').One} x @param {Runner} o */
function oneText(x, o) {
  const team = esc(o.team?.name ?? 'Their'), whose = o.team ? `${team}'${team.endsWith('s') ? '' : 's'}` : team, n = NTH.at(x.n - 1), man = o.ath.sex === 'F' ? 'woman' : 'man';
  return `<b>${whose} ${n && x.n > 0 ? `${n} ${man}` : 'runner'}</b> is ${Math.max(5, Math.round(x.gap / 5) * 5)} m ahead.<br>Pass ${esc(shortName(o.ath))} and your team goes up to ${ordinal(x.to)}.`;
}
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
  if (m.k === 'one' && o && m.one) return `<p>${oneText(m.one, o)}</p>${btns(`Go and get ${him(o.ath)}`, 'Own race')}<i class="mo-t"></i>`;
  if (m.k === 'pack' && o) return `<p>Teammate ${nm} is on your shoulder.</p>${btns(`Bring ${him(o.ath)}`, 'Own race')}<i class="mo-t"></i>`;
  const why = assist === 'full' ? ', and your reserve lasts a sprint from here' : '';
  return `<p><span class="mo-d"></span> m to go${why}.</p>${btns('Kick for home', 'Not yet')}`;
}

export class MomentCard {
  /** @param {HTMLElement} root the race screen */
  constructor(root) {
    this.root = root;
    /** @type {HTMLElement | null} */ this.el = null;
    /** @type {Moment | null} */ this.of = null; this.at = 0;
    /** where the card's inside begins, how wide it is, and the pixels its time bar ends on */ this.x0 = 0; this.wide = 0; this.a = -1; this.b = -1;
    const known = (/** @type {ResizeObserverEntry[]} */ [{ target: e }]) => { this.x0 = e.getBoundingClientRect().left + e.clientLeft; this.wide = e.clientWidth; this.a = -1; };
    this.ro = typeof ResizeObserver === 'function' ? new ResizeObserver(known) : null;
  }
  /** it has been up long enough to have been seen: on a pad Y and X answer it, and are auto and follow until then */
  get settled() { return !!this.el && performance.now() - this.at > 600; }
  clear() { if (this.el) this.ro?.disconnect(); this.el?.remove(); this.el = null; this.of = null; }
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
      this.el = el; this.of = m; this.wide = 0; this.at = performance.now();
      this.ro?.disconnect(); this.ro?.observe(el);
    }
    const bar = $opt('.mo-t', this.el), d = $opt('.mo-d', this.el), m10 = String(Math.round(toGo / 10) * 10);
    if (bar && isFinite(m.until)) this.time(bar, clamp((m.until - race.t) / (m.until - m.t), 0, 1));
    if (d && d.textContent !== m10) d.textContent = m10;
  }
  /** the time left, written only once its bar is a pixel shorter (as bars.js) @param {HTMLElement} bar @param {number} left 0 to 1 */
  time(bar, left) {
    const x = this.x0 + Math.floor(left * this.wide * 64) / 64, a = Math.round(x * (globalThis.devicePixelRatio || 1)), b = Math.round(x);
    if (this.wide && a === this.a && b === this.b) return;
    if (this.wide) { this.a = a; this.b = b; }
    bar.style.width = `${left * 100}%`;
  }
  /** A tap or Y (yes) or X (no), while the card is up. Who you've gone after, if it was the one to beat. @param {Race} race @param {Runner} P @param {boolean} yes @returns {Runner | null} */
  answer(race, P, yes) {
    const m = P.moment;
    if (!m || !this.el) return null;
    answerMoment(race, P, yes);
    this.clear();
    return m.k === 'one' && yes ? m.who : null;
  }
}
