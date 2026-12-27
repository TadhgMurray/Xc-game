// The award ceremony, over the results: the places honored called up from the last to the winner, then the teams, then everyone
// together. The race is saved and its results are on the page under it before it opens, so nothing waits for it, and it can be
// left at any moment. It has a scene of its own, as the replay has (replay.js), whichever view the race was run in.

import { esc, fmtTime, ordinal } from '../util.js';
import { Scene } from '../render/scene.js';
import { Stage } from '../render/ceremony.js';
import { photoCall, yourCall } from '../game/ceremony.js';
import { fullName, shortName } from '../sim/athlete.js';
import { dropRested } from './aheadView.js';
import { holdAhead } from './aheadMeet.js';
import { keepPhoto, photoKey } from './awardPhoto.js';
import { Pacer } from './pacer.js';
import { $, $canvas } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('../game/ceremony.js').Ceremony} Ceremony */
/** @typedef {import('../game/ceremony.js').Yours & { coach?: boolean }} Yours */

/** how long each call stays up by itself, s (the last picture stays) */
const STAY = { one: 3.4, group: 6, team: 4.6, all: 0 };
/** the longest piece of it made at a time while the results are read, ms; and nothing for so long after the page was moved */ const PIECE = 6, HOLD = 180;
const METALS = ['var(--gold)', 'var(--silver)', 'var(--bronze)'];
/** the film tools' page (?film): driven a frame at a time by its step, never by the clock */
const FILM = /** @type {any} */ (globalThis).__film;

/** what a championship or a team's are called, several of them @param {string} w */
const many = (w) => (/^All-American\b/.test(w) ? w.replace('All-American', 'All-Americans') : w.replace(/medal$/, 'medals'));
/** @param {string[]} L */
const line = (...L) => L.filter(Boolean).join(', ');

/** What the card says at a call: its place or places, a name, a line and a time or score. @param {Ceremony} C @param {number} i @param {Yours} y */
export function cardOf(C, i, y) {
  const c = C.calls[i], metal = (/** @type {number} */ p) => METALS[p - 1] ?? '#4f86c6', W = C.who[0];
  if (c.k === 'one') {
    const r = C.who[c.from - 1];
    return { n: String(c.from), name: esc(fullName(r.ath)), sub: esc(line(c.word, r.team?.name ?? '')), end: fmtTime(r.time), metal: metal(c.from) };
  }
  if (c.k === 'group') {
    const L = C.who.slice(c.from - 1, c.to).map((r, j) => `<li${r.ath.id === y.me || (y.team && r.teamId === y.team) ? ' class="me"' : ''}><i>${c.from + j}</i> ${esc(shortName(r.ath))} <em>${esc(r.team?.name ?? '')}</em></li>`);
    return { n: `${c.from}–${c.to}`, name: esc(many(c.word)), sub: `<ol>${L.join('')}</ol>`, end: '', metal: metal(9) };
  }
  if (c.k === 'team') {
    const t = C.teams.find((x) => x.place === c.place);
    return { n: String(c.place), name: esc(t?.name ?? ''), sub: esc(line(c.word, `places ${t?.places.join(', ') ?? ''}`).replace(/^p/, 'P')), end: `${t?.score ?? ''} pts`, metal: metal(c.place) };
  }
  return { n: `1–${C.n}`, name: esc(C.head), sub: esc(`Won by ${line(fullName(W.ath), W.team?.name ?? '')}`), end: '', metal: metal(1) };
}

class CeremonyView {
  /** its view begun on, unseen. @param {Race} race @param {Ceremony} C @param {Yours} y */
  constructor(race, C, y) {
    this.race = race; this.C = C; this.y = y; this.i = 0; this.t = 0; this.warm = false; this.mine = yourCall(C, y);
    /** @type {HTMLElement[]} */ this.under = []; /** @type {HTMLElement | null} */ this.back = null; this.raf = 0;
    this.root = document.createElement('div');
    this.root.className = 'replay awards'; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Awards');
    this.root.innerHTML = `<canvas class="race-cv"></canvas><p class="ca-top"><span>${esc(race.meetName)}</span><b>${esc(C.title)}</b></p>
      <div class="race-load">Loading course…</div><div class="ca-card" aria-live="polite" hidden></div>
      <div class="ca-bar"><button class="btn go" data-ca="next">Next<kbd>Space</kbd></button>${this.mine >= 0 ? '<button class="btn" data-ca="you">You<kbd>Y</kbd></button>' : ''}<button class="btn" data-ca="skip">Skip<kbd>Esc</kbd></button></div>`;
    // (on no page yet, its canvas has no size of its own: the size it will have)
    this.cv = $canvas('.race-cv', this.root);
    Object.defineProperty(this.cv, 'clientWidth', { configurable: true, value: window.innerWidth });
    Object.defineProperty(this.cv, 'clientHeight', { configurable: true, value: window.innerHeight });
    /** the next race, begun on, waits for this one @type {(() => void) | null} */ this.resume = holdAhead();
    try {
      dropRested(); // (two of them at once is more than a phone has room for)
      this.scene = new Scene(this.cv, { noPrewarm: true });
      this.scene.view = 'chase';
      this.scene.setRace(race);
      this.stage = this.scene.staged = new Stage(this.scene, C, race.meetName, y, race.teams[y.team ?? '']?.colors ?? null);
    } catch (e) { this.resume(); throw e; }
  }
  /** some more of its view made. @param {number} ms @returns {boolean} whether it is all there, the first picture too */
  make(ms) {
    if (this.warm) return true;
    if (!this.scene.warmUp(ms)) return false;
    if (!this.seen && !this.stage.ahead(ms, 0)) return false; // (its figures first, or its first frame makes them all)
    if (!this.seen) { this.seen = true; this.scene.frame(0); return false; }
    if (!this.kept && !(this.kept = this.photo(ms))) return false;
    return (this.warm = this.stage.ahead(ms, 0));
  }
  /** The picture kept with the season, taken once (awardPhoto.js). @param {number} ms @returns {boolean} whether it is, or there's none to take */
  photo(ms) {
    const { award } = this.race.cfg, key = award?.keeps?.[this.y.me ?? ''] ?? award?.keep, i = photoCall(this.C, this.y, !!this.y.coach), { stage, scene } = this;
    if (!key || i < 0) return true;
    if (!stage.ahead(ms, i)) return false;
    const c = this.C.calls[i], { base, head } = stage.room(c.k === 'group'), T = c.k === 'team' ? this.C.teams.find((t) => t.place === c.place) : null;
    stage.show(i, true); scene.frame(0);
    void keepPhoto(photoKey(key, this.race.course), this.cv, [head / 2 / scene.H, Math.min(1, base / scene.H + 0.07)], line(this.race.meetName, T ? `${ordinal(T.place)}, ${T.name}` : ordinal(stage.you)));
    stage.show(this.i, true);
    return true;
  }
  /** its picture is taken */ kept = false;
  /** its first frame drawn, the longest there is */ seen = false;
  /** over the results @param {HTMLElement} page */
  open(page) {
    this.back = /** @type {HTMLElement | null} */ (document.activeElement);
    /** the results under it: out of reach till it's closed */ this.under = /** @type {HTMLElement[]} */ ([...page.children]);
    page.prepend(this.root);
    for (const k of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(this.cv, k);
    this.scene.resize();
    for (const x of this.under) x.inert = true;
    this.root.onclick = (e) => this.press(/** @type {HTMLElement} */ (e.target).closest('[data-ca]')?.getAttribute('data-ca'));
    document.addEventListener('keydown', this.onKey); window.addEventListener('resize', this.onResize);
    $('[data-ca=next]', this.root).focus({ preventScroll: true });
    this.last = performance.now();
    if (FILM) FILM.ceremony = this;
    if (this.warm) this.shown();
    this.raf = requestAnimationFrame(this.tick);
  }
  last = 0;
  pacer = new Pacer();
  shown() { $('.race-load', this.root).hidden = true; this.card(); }
  /** @param {string | null | undefined} k */
  press(k) {
    if (k === 'skip' || (k === 'next' && this.i === this.C.calls.length - 1)) this.close();
    else if (k === 'next') this.to(this.i + 1);
    else if (k === 'you' && this.mine >= 0) this.to(this.mine);
  }
  /** on to a call @param {number} i */
  to(i) {
    const end = i === this.C.calls.length - 1;
    this.i = i; this.t = 0; this.stage.show(i);
    if (this.warm) this.card();
    $('[data-ca=next]', this.root).innerHTML = end ? 'Done<kbd>Space</kbd>' : 'Next<kbd>Space</kbd>';
    $('[data-ca=skip]', this.root).hidden = end;
  }
  card() {
    const c = cardOf(this.C, this.i, this.y), el = $('.ca-card', this.root);
    el.style.setProperty('--mc', c.metal);
    el.innerHTML = `<div class="n">${c.n}</div><div class="w"><b class="nm">${c.name}</b><div class="sb">${c.sub}</div></div>${c.end ? `<div class="tm">${c.end}</div>` : ''}`;
    el.hidden = false;
    $('.ca-top b', this.root).textContent = this.C.calls[this.i].k === 'team' ? 'Team awards' : this.C.title;
  }
  onResize = () => { this.scene.resize(); };
  /** @param {KeyboardEvent} e */
  onKey = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const on = /** @type {HTMLElement | null} */ (document.activeElement)?.closest('[data-ca]');
    /** @type {string | null} */ let k = null;
    if (e.key === 'Escape') k = 'skip'; else if (e.key === 'y' || e.key === 'Y') k = 'you';
    else if (e.key === 'ArrowRight' || ((e.key === ' ' || e.key === 'Enter') && !on)) k = 'next';
    if (k) { e.preventDefault(); this.press(k); }
  };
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
    const { scene, stage } = this;
    if (!this.warm) {
      const t0 = performance.now();
      while (!this.make(20) && performance.now() - t0 < 20);
      if (!this.warm) return;
      this.shown();
    }
    scene.frame(dt);
    stage.ahead(4); // (the next call's, while this one is up)
    this.t += dt;
    if (this.i < this.C.calls.length - 1 && this.t >= STAY[this.C.calls[this.i].k]) this.to(this.i + 1);
  }
  close() {
    cancelAnimationFrame(this.raf); this.root.onclick = null;
    document.removeEventListener('keydown', this.onKey); window.removeEventListener('resize', this.onResize);
    this.scene.dispose(); this.root.remove(); if (kept === this) kept = null;
    for (const x of this.under) x.inert = false;
    if (FILM) FILM.ceremony = null;
    this.back?.focus?.({ preventScroll: true });
    this.resume?.(); this.resume = null;
  }
}

/** the one made ready, on the results it is for @type {CeremonyView | null} */
let kept = null;
/** let go of, where another view is to be made (a replay) or its page is gone */
export function dropCeremony() { kept?.close(); kept = null; }
/**
 * Make a race's ceremony ready while its results are read, a little at a time and none of it while the page is scrolled.
 * @param {HTMLElement} page the results @param {Race} race @param {Ceremony} C @param {Yours} y @param {() => void} ready told once it is
 */
export function readyCeremony(page, race, C, y, ready) {
  dropCeremony();
  const at = page.firstElementChild, v = (kept = new CeremonyView(race, C, y));
  let touched = -Infinity, told = false;
  const touch = () => { touched = performance.now(); }, on = ['scroll', 'wheel', 'pointerdown', 'touchmove'];
  for (const e of on) document.addEventListener(e, touch, { passive: true, capture: true });
  const look = () => {
    const here = at?.isConnected && page.classList.contains('on');
    if (kept === v && !here) dropCeremony();
    if (kept !== v || (told && v.root.isConnected)) { for (const e of on) document.removeEventListener(e, touch, { capture: true }); return; }
    if (told) { setTimeout(look, 250); return; }
    try {
      if (!v.root.isConnected && !document.hidden && performance.now() - touched > HOLD) v.make(PIECE);
    } catch (e) { console.warn('awards', e); dropCeremony(); return; }
    if (v.warm) { told = true; ready(); }
    setTimeout(look, told ? 250 : 4);
  };
  look();
}
/** @param {HTMLElement} page the results @param {Race} race @param {Ceremony} C @param {Yours} y */
export function openCeremony(page, race, C, y) {
  const v = (kept ??= new CeremonyView(race, C, y));
  v.open(page);
  return v;
}
