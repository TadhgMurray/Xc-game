// Planning a race on the start sheet (js/game/racePlan.js): a small link, and under it, once asked for, the hill
// profile. A tap on it puts a flag there; each flag is a surge or the place you go for home from, and can be moved or
// taken away.

import { esc, clamp } from '../util.js';
import { MOST, RacePlan, placeFor, groundAt } from '../game/racePlan.js';
import { drawProfile } from '../render/overview.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('../game/racePlan.js').Flag} Flag */

/** the last plan run with, for running the same race again @type {{ of: string, flags: Flag[] } | null} */
let last = null;
/** a flag's move left or right (m) */
const STEP = 50;

export class PlanSheet {
  /** @param {Race} race @param {HTMLElement} root the race screen */
  constructor(race, root) {
    this.race = race; this.root = root;
    /** @type {Flag[]} */ this.flags = [];
    this.open = false;
  }
  /** The plan as the race goes off, or null for none. @param {boolean} again run again, with no sheet: the plan you had */
  made(again) {
    const of = `${this.race.course.id}:${this.race.D}`;
    if (!again) last = this.flags.length ? { of, flags: this.flags } : null;
    return last?.of === of ? new RacePlan(this.race, last.flags) : null;
  }
  html() { return `<div class="st-sec rplan" id="rplan">${this.inside()}</div>`; }
  inside() {
    if (!this.open) return '<button class="linkbtn" data-plan="open" aria-expanded="false">Plan your race</button>';
    const rows = this.flags.map((f, i) => {
      const b = (/** @type {string} */ k, /** @type {string} */ t, /** @type {string} */ label, on = false) => `<button class="chip${on ? ' on' : ''}" data-plan="${k}" data-i="${i}" aria-label="${label}">${t}</button>`;
      return `<div class="rp-f"><span><b>${(f.s / 1000).toFixed(2)} km</b> ${esc(groundAt(this.race, f.s))}</span><span class="chips">${b('surge', 'Surge', 'Surge here', f.k === 'surge')}${b('home', 'Go for home', 'Go for home here', f.k === 'home')}${b('back', '◀', 'Earlier')}${b('on', '▶', 'Later')}${b('off', '✕', 'Take the flag away')}</span></div>`;
    }).join('');
    const more = this.flags.length < MOST ? `<p class="muted">Tap the profile to put a flag there${this.flags.length ? '' : `, ${MOST} at most`}.</p>` : '';
    return `<h4>Your plan</h4><button class="rplan-prof" data-plan="add" aria-label="Put a flag on the hill profile"><canvas id="rplan-cv"></canvas></button>${rows}${more}`;
  }
  /** A click on the sheet; true if it was for the plan. @param {HTMLElement} b @param {MouseEvent} e */
  click(b, e) {
    const k = b.dataset.plan, i = Number(b.dataset.i), f = this.flags[i];
    if (!k) return false;
    if (k === 'open') { this.open = true; this.show(); }
    else if (k === 'add' && e.detail) { const r = b.getBoundingClientRect(); this.add(clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1) * this.race.D); }
    else if (k === 'add') this.addAnywhere();
    else if (f) this.change(k, i, f);
    return true;
  }
  /** @param {string} k @param {number} i @param {Flag} f */
  change(k, i, f) {
    if (k === 'off') this.flags.splice(i, 1);
    else if (k === 'surge' || k === 'home') f.k = k;
    else { const to = placeFor(this.flags.filter((x) => x !== f), f.s + (k === 'on' ? STEP : -STEP), this.race.D); if (to != null) f.s = to; }
    this.show();
  }
  /** @param {number} s */
  add(s) {
    const D = this.race.D, at = this.flags.length < MOST ? placeFor(this.flags, s, D) : null;
    if (at == null) return;
    this.flags.push({ k: D - at < 900 ? 'home' : 'surge', s: at });
    this.flags.sort((a, b) => a.s - b.s);
    this.show();
  }
  /** (from the keyboard: halfway, or 800 m to go when that's taken) */
  addAnywhere() { const { D } = this.race, n = this.flags.length; this.add(D / 2); if (this.flags.length === n) this.add(D - 800); }
  show() {
    const el = $opt('#rplan', this.root);
    if (!el) return;
    const a = document.activeElement, held = a instanceof HTMLElement && el.contains(a) ? `[data-plan="${a.dataset.plan ?? ''}"]${a.dataset.i ? `[data-i="${a.dataset.i}"]` : ''}` : '';
    el.innerHTML = this.inside();
    if (held) ($opt(held, el) ?? $opt('button', el))?.focus();
    if (this.open) drawProfile($('#rplan-cv', el), { track: this.race.track, plan: this.flags, bg: '#0c0d0c' });
  }
}
