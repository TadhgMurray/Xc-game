// The course before you race it: a flight over the whole of it, with its stretches, climbs, downhills and sharp turns named as they come.
// Only if you ask for it: a button on the start sheet, where it flies the race's own picture, and in the course atlas, in a picture of its
// own (openPreview). The lens is render/flyCam.js.

import { cardOf, loadCard } from './loadCard.js';
import { clamp, esc } from '../util.js';
import { drawProfile } from '../render/overview.js';
import { courseNotes } from '../sim/courseNotes.js';
import { $, $canvas } from './screenTypes.js';
import { panRate } from '../render/flyCam.js';
import { Scene } from '../render/scene.js';
import { showView } from '../render/viewOpts.js';
import { dropRested } from './aheadView.js';
import { holdAhead } from './aheadMeet.js';
import { Pacer } from './pacer.js';

/** @typedef {import('./screenTypes.js').Race} Race */

/** meters a second over it, slower into what is worth a look, and the least and most a whole course takes (s) */
const PACE = 42, SLOW = 0.6, LEAST = 50, MOST = 130;
/** the most it turns (radians a second, at 1x): slower around a sharp turn, not whipped around it */ const TURN = 0.75;
/** and it slows and picks up over about this long (s) */ const SOFT = 0.5;
/** how fast it can go by, and how fast it does: as last picked */ const SPEEDS = [0.5, 1, 2, 4]; let speed = 1;
/** a note is up from this far before it starts (m) */ const AHEAD = 45;
/** a caption stays up this long at the least (s) */ const STAY = 1.6;
/** where it starts: behind the line, over those standing on it (m) */ const FROM = -14;

/** the film tools' page (?film): driven a frame at a time by its step, never by the clock */
const FILM = /** @type {any} */ (globalThis).__film;

export class Preview {
  /** @param {{ race: Race, root: HTMLElement, back: string, fly: (s: number | null) => void, closed: () => void }} o where it goes, what its way out is called, the lens put somewhere,
   * and what's left to do after */
  constructor({ race, root, back, fly, closed }) {
    this.race = race; this.fly = fly; this.closed = closed; this.s = FROM; this.on = true; this.held = 0; this.over = false; this.now = 0;
    const tr = (this.tr = race.track), D = tr.D;
    this.notes = courseNotes(tr);
    this.v = clamp(D / PACE, LEAST, MOST); this.v = D / this.v;
    this.was = /** @type {HTMLElement | null} */ (document.activeElement);
    const el = (this.el = document.createElement('div'));
    el.className = 'cprev'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'The course');
    el.innerHTML = `<div class="cp-say"><b></b><span></span></div>
      <div class="cp-foot"><div class="cp-prof" title="Press anywhere to go there"><canvas></canvas><i></i></div>
        <div class="rp-bar cp-bar"><button class="btn" data-cp="close">← ${esc(back)}</button><button class="btn" data-cp="hold">Pause</button><button class="btn" data-cp="next">Next part</button><span class="speed" role="group" aria-label="Speed">${SPEEDS.map((v) => `<button class="cbtn" data-cp-v="${v}">${v === 0.5 ? '½' : v}×</button>`).join('')}</span></div></div>`;
    root.append(el);
    this.b = $('.cp-say b', el); this.t = $('.cp-say span', el); this.mark = $('.cp-prof i', el); this.prof = $canvas('.cp-prof canvas', el);
    el.onclick = (e) => {
      const to = /** @type {HTMLElement} */ (e.target), k = to.closest('[data-cp]')?.getAttribute('data-cp'), v = to.closest('[data-cp-v]')?.getAttribute('data-cp-v');
      if (k) this.press(k);
      else if (v) this.pace(Number(v));
      else if (to.closest('.cp-prof')) { const r = this.prof.getBoundingClientRect(); this.go(((e.clientX - r.left) / r.width) * D); }
    };
    document.addEventListener('keydown', this.onKey, true);
    /** @type {HTMLElement} */ (el.querySelector('[data-cp=next]')).focus({ preventScroll: true });
    this.draw(); fly(this.s); this.pace(speed);
  }
  /** how much of the page its foot covers (px) */
  foot() { return $('.cp-foot', this.el).offsetHeight; }
  draw() { drawProfile(this.prof, { track: this.tr, labels: this.prof.clientWidth > 520, surface: true, bg: '#0c0d0c' }); }
  /** @param {KeyboardEvent} e */
  onKey = (e) => {
    const k = { Escape: 'close', ArrowRight: 'next', KeyP: 'hold', ArrowUp: 'faster', ArrowDown: 'slower' }[e.code];
    if (!k) { if (e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space') e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation(); this.press(k);
  };
  /** @param {string} k */
  press(k) {
    if (k === 'close') { this.close(); return; }
    if (k === 'hold') { if (this.s >= this.tr.D) this.go(FROM); else this.run(!this.on); return; }
    if (k === 'faster' || k === 'slower') { this.pace(SPEEDS[clamp(SPEEDS.indexOf(speed) + (k === 'faster' ? 1 : -1), 0, SPEEDS.length - 1)]); return; }
    const nx = this.tr.nextSection(clamp(this.s + 5, 0, this.tr.D)); this.go(nx ? nx.start - 5 : this.tr.D);
  }
  /** how fast it goes by @param {number} v */
  pace(v) { speed = v; for (const b of this.el.querySelectorAll('[data-cp-v]')) { const on = Number(b.getAttribute('data-cp-v')) === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }
  /** @param {boolean} on */
  run(on) { this.on = on; $('[data-cp=hold]', this.el).textContent = this.s >= this.tr.D ? 'Again' : on ? 'Pause' : 'Play'; }
  /** @param {number} s */
  go(s) { this.s = clamp(s, FROM, this.tr.D); this.held = this.now = 0; this.run(this.s < this.tr.D); this.fly(this.s); this.say(); }
  /** the lens on by dt (s) @param {number} dt */
  step(dt) {
    if (this.over) return;
    this.held -= dt;
    const { D } = this.tr;
    if (this.on && this.s < D) {
      const n = this.near();
      // (told of a turn a little early, to have slowed by it)
      const want = Math.min(this.v * (n || this.s < 40 ? SLOW : 1), TURN / Math.max(1e-6, panRate(this.tr, this.s), panRate(this.tr, this.s + 12)));
      this.now += (want - this.now) * (1 - Math.exp((-dt * Math.max(1, speed)) / SOFT));
      this.s = Math.min(D, this.s + dt * speed * this.now);
      this.fly(this.s);
      if (this.s >= D) this.run(false);
    }
    this.say();
  }
  /** what is worth a word here: the turn if there is one, or what you are on @returns {import('../sim/courseNotes.js').Note | undefined} */
  near() {
    const at = this.notes.filter((n) => this.s > n.s - AHEAD && this.s < n.to - (n.k === 'turn' ? 0 : 15));
    return at.find((n) => n.k === 'turn') ?? at.at(-1);
  }
  say() {
    const { tr, s } = this, at = clamp(s, 0, tr.D - 1), sec = tr.sectionAt(at).name, n = this.near(), L = tr.lap, laps = tr.D > L * 1.4 ? `Lap ${Math.floor((tr.offset + at) / L) + 1}. ` : '';
    if (this.held <= 0 || !n || n !== this.said) {
      const t = s >= tr.D - 5 && !/finish/i.test(sec) ? 'The finish' : n ? n.t : '';
      if (this.t.textContent !== t && (this.held <= 0 || t)) { this.t.textContent = t; this.held = t ? STAY : 0; this.said = n; }
    }
    const b = `${laps}${sec}`;
    if (this.b.textContent !== b) this.b.textContent = b;
    this.mark.style.left = `${(at / tr.D) * 100}%`;
  }
  close() {
    if (this.over) return;
    this.over = true;
    document.removeEventListener('keydown', this.onKey, true);
    this.el.remove(); this.fly(null); this.closed();
    this.was?.focus?.({ preventScroll: true });
  }
}

/** a course looked over from outside a race: a picture of its own over the page, let go of when it's closed */
class PreviewPage {
  /** @param {HTMLElement} page @param {Race} race @param {string} back what its way out is called */
  constructor(page, race, back) {
    this.warm = false;
    const root = (this.root = document.createElement('div'));
    root.className = 'replay'; root.innerHTML = '<canvas class="race-cv"></canvas><div class="race-load"></div>';
    this.under = /** @type {HTMLElement[]} */ ([...page.children]);
    loadCard($('.race-load', root), { ...cardOf(race, null, race.course.name, race.course.place ?? ''), name: '', no: null, out: '' }, root);
    page.prepend(root); // (first on the page: the phone's Back button looks for its ←)
    /** the next race, begun on, waits for this one @type {(() => void) | null} */ this.resume = holdAhead();
    try {
      dropRested(); // (two of them at once is more than a phone has room for)
      this.scene = new Scene($canvas('.race-cv', root), { noPrewarm: true });
      this.scene.setRace(race);
    } catch (e) { root.remove(); this.resume(); throw e; }
    const { scene } = this;
    this.pv = new Preview({ race, root, back, fly: (s) => { scene.fly = s; }, closed: () => { this.close(); } });
    for (const x of this.under) x.inert = true;
    showView(scene, 'chase'); this.onResize();
    window.addEventListener('resize', this.onResize);
    this.pacer = new Pacer(); this.last = performance.now();
    if (FILM) FILM.preview = this;
    this.raf = requestAnimationFrame(this.tick);
  }
  onResize = () => { this.scene.insetBottom = this.pv.foot(); this.scene.resize(); this.pv.draw(); };
  /** @param {number} now */
  tick = (now) => {
    if (!this.root.isConnected) { this.pv.close(); return; } // (another page was put up over it)
    this.raf = requestAnimationFrame(this.tick);
    if (FILM?.hold || !this.pacer.due(now)) return;
    const dt = Math.min(0.1, (now - this.last) / 1000), t0 = performance.now(); this.last = now;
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
    this.pv.step(dt); scene.frame(dt);
  }
  close() {
    cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.onResize);
    this.scene.dispose(); this.root.remove();
    for (const x of this.under) x.inert = false;
    if (FILM) FILM.preview = null;
    this.resume?.(); this.resume = null;
  }
}
/** @param {HTMLElement} page @param {Race} race nobody runs it @param {string} back */
export const openPreview = (page, race, back) => new PreviewPage(page, race, back);
