// The replay, over the results: a stretch of the race, or all of it, played back (js/game/replay.js) in a scene of its own, from
// behind the runner unless you pick the side view. Closing it lets go of the scene and leaves the results as they were.

import { distLabel, raceTitle } from './results.js';
import { cardOf, loadCard } from './loadCard.js';
import { esc, fmtTime, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { Scene } from '../render/scene.js';
import { NEXT_VIEW, VIEW_NAME, showView, viewOf } from '../render/viewOpts.js';
import { dropRested } from './aheadView.js';
import { Replay, decidedText } from '../game/replay.js';
import { holdAhead } from './aheadMeet.js';
import { Pacer } from './pacer.js';
import { $, $canvas } from './screenTypes.js';

/** @typedef {import('../game/replay.js').Tape} Tape */
/** @typedef {NonNullable<ReturnType<typeof import('../game/replay.js').decided>>} Stretch */

/** how long it takes (s), and the most times life it runs at to do that */
const SHOW = 10, FAST = 4;
/** what the whole race can be watched at */ const RATES = [1, 2, 4, 8, 16];
/** two or three words in the bar */ const whoIs = (/** @type {import('../sim/types.js').Runner} */ r, /** @type {boolean} */ relay) => (relay ? r.team?.name ?? '' : fullName(r.ath));
/** the film tools' page (?film): driven a frame at a time by its step, never by the clock */
const FILM = /** @type {any} */ (globalThis).__film;

class ReplayView {
  /** @param {HTMLElement} page @param {Tape} tape @param {Stretch | null} W null: the whole race @param {string | null} team */
  constructor(page, tape, W, team) {
    this.rp = new Replay(tape, W);
    this.t = this.rp.t0; this.slow = false; this.warm = false;
    this.whole = !W; this.paused = false; this.said = '';
    this.rate = !W ? 4 : Math.min(FAST, Math.max(1, (this.rp.t1 - this.rp.t0) / SHOW));
    this.back = /** @type {HTMLElement | null} */ (document.activeElement);
    this.root = document.createElement('div');
    this.root.className = 'replay'; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Replay');
    this.root.innerHTML = `<canvas class="race-cv"></canvas><p class="rp-say"><b>Replay</b> <span>${W ? esc(decidedText(tape, W)) : ''}</span></p>
      <div class="race-load"></div>
      <div class="rp-bar">${W ? '' : this.timeline(tape)}<button class="btn" data-rp="close">← Results</button>${W ? '<button class="btn" data-rp="slow" aria-pressed="false">Slow</button>'
        : `<button class="btn" data-rp="pause">Pause</button><button class="btn" data-rp="rate" aria-label="Speed">${this.rate}x</button>`}<button class="btn" data-rp="view">Side view</button>${W ? '<button class="btn" data-rp="again">Again</button>' : ''}</div>`;
    /** the results under it: out of reach till it's closed */ this.under = /** @type {HTMLElement[]} */ ([...page.children]);
    loadCard($('.race-load', this.root), { ...cardOf(tape.race, this.rp.F, raceTitle(tape.race), `${tape.race.div.label}, ${distLabel(tape.race)}`), out: '' }, this.root);
    page.prepend(this.root); // (first on the page: the phone's Back button looks for its ←)
    /** the next race, begun on, waits for this one @type {(() => void) | null} */ this.resume = holdAhead();
    // (couldn't be drawn: gone again, not left over the results)
    try {
      dropRested(); // (two of them at once is more than a phone has room for)
      this.scene = new Scene($canvas('.race-cv', this.root), { noPrewarm: true });
      this.scene.setRace(this.rp.race);
    } catch (e) { this.root.remove(); this.resume(); throw e; }
    for (const x of this.under) x.inert = true;
    showView(this.scene, 'chase'); this.scene.follow = this.rp.F; this.scene.highlightTeam = team;
    this.scene.insetBottom = $('.rp-bar', this.root).offsetHeight;
    this.root.onclick = (e) => this.press(/** @type {HTMLElement} */ (e.target).closest('[data-rp]')?.getAttribute('data-rp'));
    document.addEventListener('keydown', this.onKey); window.addEventListener('resize', this.onResize);
    /** @type {HTMLElement} */ (this.root.querySelector(W ? '[data-rp=slow]' : '[data-rp=pause]')).focus({ preventScroll: true });
    if (!W) {
      const at = this.at(), who = /** @type {HTMLSelectElement} */ ($('.rp-who', this.root));
      at.oninput = () => { this.start(this.rp.t0 + (Number(at.value) / 1000) * (this.rp.t1 - this.rp.t0)); };
      who.onchange = () => { this.scene.follow = this.rp.race.runners[+who.value]; this.scene.snapCamera(); this.said = ''; this.tell(); };
    }
    this.pacer = new Pacer(); this.last = performance.now();
    if (FILM) FILM.replay = this;
    this.raf = requestAnimationFrame(this.tick);
  }
  /** @returns {HTMLInputElement} */ at() { return /** @type {HTMLInputElement} */ ($('.rp-at', this.root)); }
  /** the whole race's own row: where in it, and who is followed @param {Tape} tape */
  timeline(tape) {
    const { race } = tape, L = race.results().map((x) => x.r), rest = race.runners.filter((r) => !L.includes(r)), relay = !!race.relay;
    return `<label class="rp-row"><span>Follow</span><select class="rp-who">${[...L, ...rest].map((r) => `<option value="${r.idx}"${r.idx === this.rp.F.idx ? ' selected' : ''}>${esc(`${r.place ? `${ordinal(r.place)}, ` : ''}${whoIs(r, relay)}`)}</option>`).join('')}</select></label>
      <input type="range" class="rp-at" min="0" max="1000" value="0" step="1" aria-label="Where in the race">`;
  }
  /** the clock, and where the one followed is in it */
  tell() {
    const { race } = this.rp, r = /** @type {import('../sim/types.js').Runner} */ (this.scene.follow), left = Math.round((race.D - r.s) / 10) * 10, relay = !!race.relay;
    const say = `${fmtTime(Math.max(0, this.t), 0)}. ${whoIs(r, relay)}, ${ordinal(r.done ? r.place || r.curPlace : r.curPlace)}${r.out ? ', out' : r.done ? ', finished' : `, ${left.toLocaleString('en-US')} m to go`}`;
    if (say !== this.said) { this.said = say; $('.rp-say span', this.root).textContent = say; }
    const at = this.at(), v = String(Math.round(((this.t - this.rp.t0) / (this.rp.t1 - this.rp.t0)) * 1000));
    if (at.value !== v) { at.value = v; at.setAttribute('aria-valuetext', fmtTime(Math.max(0, this.t), 0)); }
  }
  /** @param {string | null | undefined} k */
  press(k) {
    if (k === 'close') { this.close(); return; }
    if (k === 'again') this.start();
    if (k === 'pause') {
      if (this.t >= this.rp.t1) { this.start(); this.paused = false; } else this.paused = !this.paused;
      this.playing();
    }
    if (k === 'rate') { this.rate = RATES[(RATES.indexOf(this.rate) + 1) % RATES.length]; $('[data-rp=rate]', this.root).textContent = `${this.rate}x`; }
    if (k === 'slow') {
      this.slow = !this.slow; const b = $('[data-rp=slow]', this.root); b.classList.toggle('on', this.slow); b.setAttribute('aria-pressed', String(this.slow));
      if (this.t >= this.rp.t1) this.start();
    }
    if (k === 'view') {
      const to = NEXT_VIEW[viewOf(this.scene)];
      showView(this.scene, to); this.warm = false;
      $('[data-rp=view]', this.root).textContent = VIEW_NAME[NEXT_VIEW[to]];
      if (to === 'side') this.scene.snapCamera();
    }
  }
  playing() { const b = $('[data-rp=pause]', this.root), t = this.paused || this.t >= this.rp.t1 ? 'Play' : 'Pause'; if (b.textContent !== t) b.textContent = t; }
  /** put to a time in it @param {number} [t] */
  start(t = this.rp.t0) { this.t = t; this.rp.to(this.t); for (const r of this.rp.race.runners) r.vl = r.l; this.scene.snapCamera(); }
  onResize = () => { this.scene.resize(); };
  /** @param {KeyboardEvent} e */
  onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); this.close(); } };
  /** @param {number} now */
  tick = (now) => {
    if (!this.root.isConnected) { this.close(); return; } // (another page was put up over it)
    this.raf = requestAnimationFrame(this.tick);
    if (FILM?.hold || !this.pacer.due(now)) return;
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    const t0 = performance.now();
    this.step(dt);
    this.pacer.done(performance.now() - t0);
  };
  /** @param {number} dt */
  step(dt) {
    const { scene } = this;
    if (!this.warm) {
      const t0 = performance.now();
      while (!(this.warm = scene.warmUp()) && performance.now() - t0 < 20);
      $('.race-load', this.root).hidden = this.warm;
      if (!this.warm) return;
    }
    const rate = this.paused ? 0 : this.slow ? 1 : this.rate, left = this.rp.t1 - this.t;
    // (at the end the picture holds)
    this.t += Math.min(dt * rate, left); this.rp.to(this.t);
    scene.timeScale = left > 0 ? rate : 0;
    scene.frame(left > 0 && rate ? dt : 0);
    if (this.whole) { this.tell(); this.playing(); }
  }
  close() {
    cancelAnimationFrame(this.raf); this.root.onclick = null;
    document.removeEventListener('keydown', this.onKey); window.removeEventListener('resize', this.onResize);
    this.scene.dispose(); this.root.remove();
    for (const x of this.under) x.inert = false;
    if (FILM) FILM.replay = null;
    this.back?.focus?.({ preventScroll: true });
    this.resume?.(); this.resume = null;
  }
}

/** @param {HTMLElement} page the results @param {Tape} tape @param {Stretch | null} W null: the whole race @param {string | null} [team] ringed, in a coach's race */
export const openReplay = (page, tape, W, team = null) => new ReplayView(page, tape, W, team);
