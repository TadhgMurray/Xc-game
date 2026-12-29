// An interview at the finish (js/game/interview.js), over the results of a career race: the side view of the finish with you, a reporter
// and a camera (render/interviewStage.js), each question under it and your answers. It can be left at any moment.

import { esc, fmtTime, ordinal } from '../util.js';
import { Scene } from '../render/scene.js';
import { frameFor, InterviewStage } from '../render/interviewStage.js';
import { Pacer } from './pacer.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('../game/interview.js').Tone} Tone */
/** @typedef {import('./interview.js').Talk} Talk */

/** how long the reporter has the microphone to ask, and you to answer, s */ const ASK = 1.3, ANSWER = 1.9;

/** what it did, in a few words @param {{ fans: number, mood: number }} r */
const did = ({ fans, mood }) => [fans ? `About ${fans} more people follow you for it.` : '', mood > 0.004 ? 'Your morale is up a little.' : ''].filter(Boolean).join(' ') || 'It goes in your diary.';

class InterviewView {
  /** @param {Race} race @param {Talk} t @param {(answered: number) => void} [done] */
  constructor(race, t, done) {
    this.race = race; this.talk = t; this.done = done; this.i = 0;
    this.you = /** @type {any} */ (race.runners.find((r) => r.ath.id === 'me') ?? race.player); this.wait = 0; this.next = () => {};
    this.root = document.createElement('div'); this.root.className = 'replay press'; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Interview');
    const P = this.you;
    this.root.innerHTML = `<div class="iv-pic"><canvas></canvas></div>
      <p class="iv-top"><span>${esc(t.meet)}</span><b>${P?.time ? `${ordinal(P.place)}, ${fmtTime(P.time)}` : ''}</b></p><button class="btn iv-skip" data-iv="skip">Skip<kbd>Esc</kbd></button>
      <div class="iv-say chute" aria-live="polite"></div>`;
    this.cv = /** @type {HTMLCanvasElement} */ ($('canvas', this.root)); this.box = $('.iv-say', this.root);
    this.raf = 0; this.last = 0; this.pacer = new Pacer(); /** @type {Scene | null} */ this.scene = null; /** @type {InterviewStage | null} */ this.stage = null; this.busy = false;
  }
  /** @param {HTMLElement} page */
  open(page) {
    this.under = /** @type {HTMLElement[]} */ ([...page.children]);
    page.prepend(this.root);
    for (const x of this.under) x.inert = true;
    this.root.onclick = (e) => { const b = /** @type {HTMLElement} */ (e.target).closest('[data-iv],[data-say]'); if (b?.getAttribute('data-iv')) { if (b.getAttribute('data-iv') === 'skip') this.close(); else this.next(); } else if (b) this.answer(/** @type {Tone} */ (b.getAttribute('data-say'))); };
    document.addEventListener('keydown', this.onKey); window.addEventListener('resize', this.fit);
    this.fit(); this.ask();
    this.last = performance.now(); this.raf = requestAnimationFrame(this.tick);
  }
  /** the panel as high as its longest question needs, and the picture in what is left: neither moves from one to the next */
  fit = () => {
    const { box } = this, was = box.innerHTML; box.style.minHeight = '';
    let high = 0; for (const [i] of this.talk.x.qs.entries()) { box.innerHTML = this.askHtml(i); high = Math.max(high, box.offsetHeight); }
    box.innerHTML = was; box.style.minHeight = `${high}px`;
    const W = window.innerWidth, H = window.innerHeight, dpr = Math.max(1, window.devicePixelRatio || 1), f = frameFor({ W, H, dpr, panel: H - box.offsetTop });
    Object.assign(this.cv.style, { width: `${f.w}px`, height: `${f.h}px`, transform: `scale(${f.z / dpr})` });
    let sc = this.scene;
    if (!sc) { sc = this.scene = new Scene(this.cv, { noPrewarm: true, sideOnly: true, dpr: 1 }); sc.view = 'side'; sc.setRace(/** @type {any} */ (this.race)); }
    sc.opts.near = 1; sc.resize(true); sc.opts.near = f.ppm / sc.basePpm; sc.resize(true);
    const { why } = this.talk.x, award = /** @type {any} */ (this.race.cfg).award, title = why === 'world' || why === 'nation' || why === 'state', t = this.stage?.t ?? 0, talk = this.stage?.talk ?? 'ask';
    let mood = /** @type {'good' | 'bad' | 'plain'} */ ('plain'); if (title) mood = 'good'; else if (why === 'lost') mood = 'bad';
    this.stage = sc.press = new InterviewStage(sc, this.you, { mood, medal: award && title ? 1 : null, frame: f });
    this.stage.t = t; this.stage.talk = talk; this.stage.aim();
  };
  /** @param {number} i */
  askHtml(i) {
    const { x } = this.talk, q = x.qs[i];
    return `<h3>${esc(x.from)}</h3><p>“${esc(q.ask)}”</p><div class="says">${q.say.map((s, j) => `<button class="btn" data-say="${s.k}">“${esc(s.t)}”<kbd>${j + 1}</kbd></button>`).join('')}</div>`;
  }
  ask() { this.box.innerHTML = this.askHtml(this.i); this.set('ask', ASK, () => this.set('wait')); this.busy = false; $('.btn', this.box).focus({ preventScroll: true }); }
  /** who has the microphone, for how long, and what then @param {'ask' | 'answer' | 'wait'} who @param {number} [s] @param {() => void} [then] */
  set(who, s = 0, then = () => {}) { if (this.stage) this.stage.talk = who; this.wait = s; this.then = then; }
  then = () => {};
  /** @param {Tone} k */
  answer(k) {
    const { x } = this.talk, s = x.qs[this.i]?.say.find((o) => o.k === k); if (!s || this.busy) return;
    this.busy = true; this.said.push(k);
    const end = this.i === x.qs.length - 1, line = end ? this.finish() : '';
    this.box.innerHTML = `<h3>You</h3><p>“${esc(s.t)}”</p>${end ? `<p class="iv-did">${esc(line)}</p>` : ''}<div class="says"><button class="btn go" data-iv="next">${end ? 'Done' : 'Next'}<kbd>Space</kbd></button></div>`;
    this.next = () => { if (end) this.close(); else { this.i++; this.ask(); } };
    this.set('answer', ANSWER, () => { if (end) this.set('wait'); else this.next(); });
    $('.btn', this.box).focus({ preventScroll: true });
  }
  told = false;
  /** what you've said @type {Tone[]} */ said = [];
  /** the results under it: out of reach till it's closed @type {HTMLElement[]} */ under = [];
  finish() { this.told = true; return did(this.talk.say(this.said)); }
  /** @param {KeyboardEvent} e */
  onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat) { if (e.key === 'Enter' || e.key === ' ') e.preventDefault(); return; } // (held down, it answered the next one too)
    const on = /** @type {HTMLElement | null} */ (document.activeElement)?.closest('[data-iv],[data-say]'), n = Number(e.key), b = /** @type {HTMLElement | undefined} */ (n ? this.box.querySelectorAll('[data-say]')[n - 1] : undefined);
    if (e.key === 'Escape') this.close(); else if (b) b.click(); else if ((e.key === ' ' || e.key === 'Enter') && !on && this.busy) this.next(); else return;
    e.preventDefault();
  };
  /** @param {number} now */
  tick = (now) => {
    if (!this.root.isConnected) { this.close(); return; }
    this.raf = requestAnimationFrame(this.tick);
    if (!this.pacer.due(now)) return;
    const dt = Math.min(0.1, (now - this.last) / 1000), t0 = performance.now(); this.last = now;
    this.scene?.frame(dt); this.pacer.done(performance.now() - t0);
    if (this.wait > 0 && (this.wait -= dt) <= 0) this.then();
  };
  close() {
    cancelAnimationFrame(this.raf); document.removeEventListener('keydown', this.onKey); window.removeEventListener('resize', this.fit); this.root.onclick = null;
    if (!this.told) this.finish(); // (what was said before leaving counts, and nobody asks again)
    this.root.remove(); if (this.scene) { this.scene.press = null; this.scene.dispose(); this.scene = null; }
    for (const x of this.under) x.inert = false;
    this.done?.(this.said.length);
  }
}
/** @param {HTMLElement} page the results @param {Race} race @param {Talk} t @param {(answered: number) => void} [done] what to do once it's closed, told how many you answered */
export function openInterview(page, race, t, done) {
  if ($opt('.replay', page)) return null;
  const v = new InterviewView(race, t, done); v.open(page); return v;
}
