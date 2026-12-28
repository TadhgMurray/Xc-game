// The "Next choice" button: the race run fast until it needs you. It stops, back at the speed you had, when the race asks something, your
// rival comes near, the reserve is nearly gone, the finish is close, or you press anything. Your effort stays where you left it. Only a
// race of your own: nobody else's would run at 8x with it.

import { wholeReserve } from '../sim/athlete.js';
import { $$ } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */

const FAST = 8;
/** a rival this near (m), the reserve this low (share of all of it), this far from home (m): it's yours again */
const NEAR = 10, LOW = 0.2, HOME = 330;
/** the least it runs before the reserve, already low, or a rival, already near, stops it again (race seconds) */ const APART = 30;

/** (a phone on its side has room for the first word) */ const NAME = 'Next<span> choice</span>';
/** the button, by the speeds and (a phone, where they fill the row) by Push @param {'d' | 'p'} at */
export const nextButton = (at) => `<button class="cbtn nextc nextc-${at}" data-nextc="1" title="Run on at 8× until the race needs you (B)">${NAME}</button>`;

export class NextChoice {
  /** @param {{ race: Race, root: HTMLElement, state: { speed: number }, setSpeed: (s: number, user?: boolean) => void, rival: { r: Runner } | null }} v */
  constructor(v) {
    this.v = v; this.on = false;
    /** the speed to go back to */ this.back = 1;
    /** how it stood when it was pressed */ this.was = { near: false, low: false, t: 0 };
  }
  /** nothing left to run on to @param {Runner | null | undefined} P */
  over(P) { return !P || P.done || !!P.out || this.v.race.D - P.s < HOME; }
  press() {
    const { race, state } = this.v, P = race.player;
    if (this.on) { this.stop(); return; }
    if (!P || this.over(P) || (P.moment && !P.moment.held)) return;
    this.on = true; this.back = state.speed; this.was = { near: this.near(P), low: this.low(P), t: race.t };
    this.v.setSpeed(FAST, false); this.show();
  }
  /** @param {Runner} P */
  near(P) { const r = this.v.rival?.r; return !!r && !r.done && Math.abs(r.s - P.s) < NEAR; }
  /** @param {Runner} P */
  low(P) { return P.w / wholeReserve(P) < LOW; }
  /** @param {boolean} [keep] another speed was picked: that one stays */
  stop(keep = false) {
    if (!this.on) return;
    this.on = false;
    if (!keep) this.v.setSpeed(this.back, false);
    this.show();
  }
  /** after each step of the race: true when it has just stopped */
  note() {
    if (!this.on) return false;
    const { race } = this.v, P = race.player;
    if (!P) return false;
    const near = this.near(P), low = this.low(P), late = race.t - this.was.t > APART;
    const need = this.over(P) || P.bonk || !!P.fall || (!!P.moment && !P.moment.held) || (near && (!this.was.near || late)) || (low && (!this.was.low || late));
    if (!near) this.was.near = false;
    if (need) this.stop();
    return need;
  }
  show() {
    const t = this.on ? 'Stop' : NAME;
    for (const b of $$('[data-nextc]', this.v.root)) { b.classList.toggle('on', this.on); b.innerHTML = t; }
  }
  /** put away once there's nothing left to run on to */
  hud() { const off = this.over(this.v.race.player); for (const b of $$('[data-nextc]', this.v.root)) if (b.hidden !== off) b.hidden = off; }
}
