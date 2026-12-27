// The award ceremony, over the results: the places honored called up from the last to the winner, then the teams, then everyone
// together. The race is saved and its results are on the page under it before it opens, so nothing waits for it, and it can be
// left at any moment. It is drawn in the scene its race was run in, kept since (aheadView.js), or in one of its own where there's none.

import { esc, fmtTime, ordinal } from '../util.js';
import { Scene } from '../render/scene.js';
import { blobOf, sent, Stage, yourPlace } from '../render/ceremony.js';
import { photoCall, yourCall } from '../game/ceremony.js';
import { fullName, shortName } from '../sim/athlete.js';
import { borrowRested, dropRested, restedOf, restView } from './aheadView.js';
import { holdAhead } from './aheadMeet.js';
import { keepPhoto, photoKey } from './awardPhoto.js';
import { Pacer } from './pacer.js';
import { $ } from './screenTypes.js';
import { FarView } from './viewHand.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('../game/ceremony.js').Ceremony} Ceremony */
/** @typedef {import('../game/ceremony.js').Yours & { coach?: boolean }} Yours */

/** how long each call stays up by itself, s (the last picture stays) */
const STAY = { one: 3.4, group: 6, team: 4.6, all: 0 };
/** how long its call is up before the season's picture is taken, s */ const POSE = 1.2;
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

/** Its pictures drawn on the page: in the scene its race was run in, or, where that is gone, one of its own. */
class NearPic {
  /** @param {Race} race @param {Ceremony} C @param {Yours} y @param {Scene | null} was the race's own */
  constructor(race, C, y, was) {
    this.was = was; this.gone = false; this.ready = false;
    this.cv = was?.cv ?? document.createElement('canvas'); this.cv.className = 'race-cv';
    this.scene = was ?? new Scene(this.cv, { noPrewarm: true });
    this.scene.view = 'chase'; this.scene.insetBottom = 0;
    if (!was) this.scene.setRace(race);
    this.stage = this.scene.staged = new Stage(this.scene, C, race.meetName, y, race.teams[y.team ?? '']?.colors ?? null);
  }
  /** some more of it made */
  more() {
    const t0 = performance.now();
    do {
      if (this.scene.warmUp(20) && this.stage.ahead(20, 0)) { this.ready = true; return; }
    } while (performance.now() - t0 < 20);
  }
  /** @param {number} dt @param {number} i the call on show */
  frame(dt, i) {
    if (i !== this.stage.now) this.stage.show(i);
    this.scene.frame(dt); this.stage.ahead(4); // (the next call's, while this one is up)
  }
  resize() { this.scene.resize(); }
  /** @param {number} i @returns {Promise<Blob | null>} */
  photo(i) { return blobOf(this.stage.photo(i)); }
  /** its place for the next race over that land, or let go of */
  close() {
    const { scene } = this;
    scene.staged = null;
    if (!this.was || !restView(scene)) scene.dispose();
  }
}
/** The same on the worker its race was drawn on (viewWorker.js), which has the course still: the page only says which call it is at. */
class FarPic {
  /** @param {FarView} far @param {Race} race @param {Ceremony} C @param {Yours} y */
  constructor(far, race, C, y) {
    this.far = far; this.cv = far.cv; this.ready = false; this.busy = false; this.owed = 0; this.closed = false;
    /** told once it is ready @type {(() => void) | null} */ this.told = null;
    /** @type {((b: Blob | null) => void) | null} */ this.taken = null;
    far.awards = this;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.post({ k: 'stage', C: sent(C), name: race.meetName, yours: { me: y.me, team: y.team }, colors: race.teams[y.team ?? '']?.colors ?? null, still, ...this.size() });
  }
  size() { return { W: window.innerWidth, H: window.innerHeight, dpr: window.devicePixelRatio || 1, clouds: null }; }
  /** the worker failed, or went on to another race */
  get gone() { return this.far.gone || this.far.awards !== this; }
  /** @param {Record<string, unknown>} m */
  post(m) { if (!this.gone) this.far.w.postMessage(m); }
  /** @param {{ k: string, blob?: Blob | null }} m */
  hear(m) {
    if (m.k === 'staged') { this.ready = true; this.told?.(); } else if (m.k === 'awarded') this.busy = false; else if (m.k === 'photo') { this.taken?.(m.blob ?? null); this.taken = null; if (this.closed) this.far.awards = null; }
  }
  more() { /* (the worker is at it) */ }
  /** @param {number} dt @param {number} i */
  frame(dt, i) {
    this.owed = Math.min(0.1, this.owed + dt);
    if (this.busy) return;
    this.busy = true; this.post({ k: 'award', i, dt: this.owed }); this.owed = 0;
  }
  resize() { this.post({ k: 'size', ...this.size() }); }
  /** @param {number} i @returns {Promise<Blob | null>} */
  photo(i) { return new Promise((r) => { this.taken = r; this.post({ k: 'photo', i }); }); }
  close() {
    const { far } = this;
    this.cv.remove(); this.cv.style.display = 'none';
    if (this.gone) return;
    this.closed = true; this.post({ k: 'unstage' }); if (!this.taken) far.awards = null; // (or once its last picture has come)
    if (!restView(far)) far.dispose();
  }
}
/** The picture kept with the season (awardPhoto.js), if this ceremony has one. @param {NearPic | FarPic} pic @param {Race} race @param {Ceremony} C @param {Yours} y @param {number} i its call */
function takePhoto(pic, race, C, y, i) {
  const { award } = race.cfg, key = award?.keeps?.[y.me ?? ''] ?? award?.keep, c = C.calls[i], T = c?.k === 'team' ? C.teams.find((t) => t.place === c.place) : null;
  if (!key || !c) return;
  void pic.photo(i).then((b) => keepPhoto(photoKey(key, race.course), b, line(race.meetName, T ? `${ordinal(T.place)}, ${T.name}` : ordinal(yourPlace(C, y))))).catch((e) => { console.warn('award picture', e); });
}

class CeremonyView {
  /** @param {Race} race @param {Ceremony} C @param {Yours} y */
  constructor(race, C, y) {
    this.race = race; this.C = C; this.y = y; this.i = 0; this.t = 0; this.warm = false; this.mine = yourCall(C, y); this.snap = photoCall(C, y, !!y.coach);
    /** @type {HTMLElement[]} */ this.under = []; /** @type {HTMLElement | null} */ this.back = null; this.raf = 0;
    this.root = document.createElement('div');
    this.root.className = 'replay awards'; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Awards');
    this.root.innerHTML = `<p class="ca-top"><span>${esc(race.meetName)}</span><b>${esc(C.title)}</b></p>
      <div class="race-load">Loading course…</div><div class="ca-card" aria-live="polite" hidden></div>
      <div class="ca-bar"><button class="btn go" data-ca="next">Next<kbd>Space</kbd></button>${this.mine >= 0 ? '<button class="btn" data-ca="you">You<kbd>Y</kbd></button>' : ''}<button class="btn" data-ca="skip">Skip<kbd>Esc</kbd></button></div>`;
    /** the next race, begun on, waits for this one @type {(() => void) | null} */ this.resume = holdAhead();
  }
  /** Its pictures begun on, by whoever has the course already. @param {boolean} [own] from nothing: the worker let it go */
  draw(own = false) {
    const was = own ? null : borrowRested(this.race);
    if (was instanceof FarView) {
      /** @type {NearPic | FarPic} */ this.pic = was.awards instanceof FarPic && !was.awards.closed ? was.awards : new FarPic(was, this.race, this.C, this.y);
      if (this.pic.told) this.kept = true; // (taken as it was made ready: readyCeremony)
    } else {
      if (!was) dropRested(); // (two of them at once is more than a phone has room for)
      this.pic = new NearPic(this.race, this.C, this.y, was);
    }
    this.warm = false; this.pic.cv.style.display = '';
    this.root.prepend(this.pic.cv); this.pic.resize();
  }
  /** its picture is taken */ kept = false;
  /** over the results @param {HTMLElement} page */
  open(page) {
    this.back = /** @type {HTMLElement | null} */ (document.activeElement);
    /** the results under it: out of reach till it's closed */ this.under = /** @type {HTMLElement[]} */ ([...page.children]);
    page.prepend(this.root);
    try { this.draw(); } catch (e) { this.root.remove(); this.resume?.(); throw e; }
    for (const x of this.under) x.inert = true;
    this.root.onclick = (e) => this.press(/** @type {HTMLElement} */ (e.target).closest('[data-ca]')?.getAttribute('data-ca'));
    document.addEventListener('keydown', this.onKey); window.addEventListener('resize', this.onResize);
    $('[data-ca=next]', this.root).focus({ preventScroll: true });
    this.last = performance.now();
    if (FILM) FILM.ceremony = this;
    this.begin();
    this.raf = requestAnimationFrame(this.tick);
  }
  last = 0;
  pacer = new Pacer();
  /** the course is there, or its loading is shown */
  begin() {
    this.warm = !!this.pic?.ready;
    $('.race-load', this.root).hidden = this.warm;
    if (this.warm) this.card();
  }
  /** @param {string | null | undefined} k */
  press(k) {
    if (k === 'skip' || (k === 'next' && this.i === this.C.calls.length - 1)) this.close();
    else if (k === 'next') this.to(this.i + 1);
    else if (k === 'you' && this.mine >= 0) this.to(this.mine);
  }
  /** on to a call @param {number} i */
  to(i) {
    const end = i === this.C.calls.length - 1;
    this.i = i; this.t = 0;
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
  onResize = () => { this.pic?.resize(); };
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
    if (this.pic?.gone) this.draw(true);
    const pic = /** @type {NearPic | FarPic} */ (this.pic);
    if (!this.warm) {
      pic.more();
      if (!pic.ready) { $('.race-load', this.root).hidden = false; return; }
      this.begin();
    }
    pic.frame(dt, this.i);
    if (!this.kept && this.i === this.snap && this.t > POSE) this.take();
    this.t += dt;
    if (this.i < this.C.calls.length - 1 && this.t >= STAY[this.C.calls[this.i].k]) this.to(this.i + 1);
  }
  /** the picture kept with the season */
  take() { if (!this.kept && this.pic) { this.kept = true; takePhoto(this.pic, this.race, this.C, this.y, this.snap); } }
  close() {
    cancelAnimationFrame(this.raf); this.root.onclick = null;
    document.removeEventListener('keydown', this.onKey); window.removeEventListener('resize', this.onResize);
    if (this.warm && !this.pic?.gone) this.take(); // (skipped before it came to it)
    this.root.remove(); this.pic?.close();
    for (const x of this.under) x.inert = false;
    if (FILM) FILM.ceremony = null;
    this.back?.focus?.({ preventScroll: true });
    this.resume?.(); this.resume = null;
  }
}

/**
 * Make a race's ceremony ready while its results are read, where that costs the page nothing: on the worker the race was drawn on, which has
 * its course. Anywhere else nothing is made until it is asked for. @param {Race} race @param {Ceremony} C @param {Yours} y @param {() => void} ready told once it is
 */
export function readyCeremony(race, C, y, ready) {
  const far = restedOf(race);
  if (!(far instanceof FarView) || far.awards) return;
  const p = new FarPic(far, race, C, y);
  p.told = () => { takePhoto(p, race, C, y, photoCall(C, y, !!y.coach)); ready(); };
}
/** @param {HTMLElement} page the results @param {Race} race @param {Ceremony} C @param {Yours} y */
export function openCeremony(page, race, C, y) {
  const v = new CeremonyView(race, C, y);
  v.open(page);
  return v;
}
