// The screen a jump or a throw is played on: the picture, the one button (a key, a thumb or a controller's A), and the card between attempts.
import { store } from '../util.js';
import { sound } from '../audio.js';
import { bake } from '../field/bake.js';
import { Ground, Stage } from '../field/stage.js';
import { boardTo, dress } from '../field/dress.js';
import { High, Vault } from '../field/over.js';
import { landsIn, madeIn, Ring, Spear } from '../field/ring.js';
import { Long, Triple } from '../field/runway.js';
import { Noise } from '../field/noise.js';
import { kitFor } from '../render/runner.js';
import { $, $opt, hit } from './screenTypes.js';
import { overPicture } from './fieldStrip.js';
import { gamepads } from './screenFit.js';
import { padsFor } from './padMenu.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../field/act.js').Act} Act */
/** @typedef {import('../field/act.js').Try} Try */
/** @typedef {import('../field/base.js').FieldKey} FieldKey */
/** @typedef {import('../field/bake.js').View} View */
/** @typedef {import('../game/fieldMeet.js').Who} Who */

/** @type {Record<FieldKey, new (o: Try) => Act>} */
const ACTS = { long: Long, triple: Triple, high: High, vault: Vault, shot: Ring, discus: Ring, hammer: Ring, weight: Ring, javelin: Spear };
/** which pictures an event needs @param {FieldKey} ev @param {number} M @returns {View[]} */
function viewsFor(ev, M) {
  if (ev === 'long' || ev === 'triple') return ['side']; if (ev === 'high' || ev === 'vault') return [ev]; const from = madeIn(ev); return from === 'put' ? ['put'] : [from, landsIn(M)];
}
const PRESS = new Set(['Space', 'Enter', 'NumpadEnter']);
/** what the button is called, by what's in hand */
export function keysText() { if (document.documentElement.classList.contains('pad')) return 'A'; return matchMedia('(pointer: coarse)').matches ? 'Press anywhere' : 'Space'; }

export class FieldPlay {
  /** @param {App} app @param {{ title: string, onLeave: () => void }} o */
  constructor(app, { title, onLeave }) {
    this.app = app; this.onLeave = onLeave; this.title = title; this.noise = new Noise(); /** @type {Act | null} */ this.act = null; /** @type {((a: Act | null) => void) | null} */ this.done = null; this.last = 0; this.down = false; this.playing = false; this.paused = false; this.gone = false; this.stale = true; this.padWas = false; this.raf = 0;
    /** what a press does while the others go @type {(() => void) | null} */ this.skip = null; 
    /** each frame's work, ms: read by the tests @type {number[]} */
    this.cost = [];
    app.show('race'); this.root = $('#scr-race');
    this.root.innerHTML = `<div class="fld"><canvas id="f-stage"></canvas><div class="fld-bar"><b id="f-title"></b>${sound.button()}<button class="cbtn" id="h-pause">Pause</button></div><div class="fld-over" id="f-card" hidden></div><p class="fld-say" id="f-say" aria-live="polite"></p></div>`;
    $('#f-title').textContent = title; this.S = new Stage(/** @type {HTMLCanvasElement} */ ($('#f-stage'))); this.card = $('#f-card'); this.off = new AbortController(); this.listen(); padsFor(() => this.playing && !this.paused);
    const go = (/** @type {number} */ now) => { if (this.gone) return; this.raf = requestAnimationFrame(go); this.frame(now); }; this.raf = requestAnimationFrame(go);
  }
  /** @param {string} t */
  name(t) { this.title = t; $('#f-title').textContent = t; }
  listen() {
    const { signal } = this.off, on = (/** @type {EventTarget} */ el, /** @type {string} */ k, /** @type {(e: any) => void} */ f) => el.addEventListener(k, f, { signal });
    on(window, 'keydown', (e) => this.key(e)); on(window, 'keyup', (e) => { if (PRESS.has(e.code)) this.release(e.timeStamp); }); on(window, 'blur', () => this.release(performance.now())); on(window, 'pointerup', (e) => this.release(e.timeStamp)); on(window, 'pointercancel', (e) => this.release(e.timeStamp)); on(window, 'resize', () => { this.stale = true; });
    on(this.root, 'pointerdown', (e) => { if (/** @type {Element} */ (e.target).closest('button, .fld-card, input, select, .card')) return; e.preventDefault(); this.press(e.timeStamp); }); on(this.root, 'contextmenu', (e) => { if (this.playing) e.preventDefault(); });
    on(this.root, 'click', (e) => { if (hit(e)?.id === 'h-pause') this.pause(); }); on(document, 'visibilitychange', () => { if (document.hidden && this.playing) this.pause(); });
  }
  /** @param {KeyboardEvent} e */
  key(e) {
    if (e.code === 'KeyM' && !e.repeat) { sound.toggle(); return; } if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!e.repeat) this.pause(); return; } if (this.paused) return;
    if (PRESS.has(e.code)) { const at = document.activeElement; if (at instanceof HTMLElement && at.closest('button') && this.root.contains(at) && !this.playing) return; e.preventDefault(); if (!e.repeat) this.press(e.timeStamp); return; }
    if (this.card.hidden) return; const step = { ArrowLeft: ['push', -1], KeyA: ['push', -1], ArrowRight: ['push', 1], KeyD: ['push', 1], ArrowUp: ['bar', 1], KeyW: ['bar', 1], ArrowDown: ['bar', -1], KeyS: ['bar', -1] }[e.code]; if (step && this.turn(String(step[0]), Number(step[1]))) e.preventDefault();
  }
  /** one on or one back in a row of choices on the card @param {string} k @param {number} by */
  turn(k, by) { const L = /** @type {HTMLElement[]} */ ([...this.card.querySelectorAll(`[data-k=${k}] button`)]), i = L.findIndex((b) => b.getAttribute('aria-pressed') === 'true'); if (i < 0) return false; L[Math.max(0, Math.min(L.length - 1, i + by))].click(); return true; }
  /** @param {number} at */
  press(at) {
    sound.unlock(); this.noise.wake(); if (this.paused) return; const { act } = this; if (!this.playing || !act) { this.skip?.(); return; }
    this.catchUp(at); if (act.result) { if (act.since > 0.35) act.over = true; return; } if (!this.down) act.press(); this.down = true;
  }
  /** @param {number} at */
  release(at) { if (this.down && this.playing) { this.catchUp(at); this.act?.release(); } this.down = false; }
  /** run the picture on to the very moment the button moved, not the next frame @param {number} at */
  catchUp(at) { if (at > this.last && at <= performance.now() + 1) this.advance(at); }
  /** @param {number} now */
  advance(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)), { act } = this; this.last = now; if (!act || !this.playing || this.paused) return;
    act.step(dt); this.S.tick(dt); if (act.over) { this.playing = false; this.stale = true; const f = this.done; this.done = null; f?.(act); }
  }
  /** @param {number} now */
  frame(now) {
    this.pad(); if (!this.act || document.hidden) { this.last = now; return; } if (now > this.last) this.advance(now); if (!this.playing && !this.stale) return;
    const t = performance.now(); this.S.fit(); this.act.draw(this.S); this.S.end(); if (this.playing) overPicture(this.S, this.act, keysText()); this.stale = false; this.cost.push(performance.now() - t); if (this.cost.length > 600) this.cost.shift();
  }
  /** a controller's A, while an attempt is on or the others go (on a card it's the menus' own) */
  pad() {
    let on = false; for (const p of gamepads()) if (p?.buttons[0]?.pressed) on = true; if (on === this.padWas) return; this.padWas = on; const at = performance.now();
    if (!on) this.release(at); else if (this.playing || this.skip) this.press(at);
  }
  // ---------------------------------------------------------------- an attempt
  /** the stadium's pictures for an event, painted for it @param {FieldKey} ev @param {{ course: import('./screenTypes.js').Course, hour?: string, M: number }} o */
  async ready(ev, { course, hour, M }) {
    /** @type {Partial<Record<View, Ground>>} */ const gs = {};
    for (const v of viewsFor(ev, M)) { const g = new Ground(v, await bake(v, course, hour)); dress(g, ev, { far: M, board: ev === 'triple' ? boardTo(M) : 2 }); gs[v] = g; } if (this.gone) return false; this.S.gs = gs; return true;
  }
  /** a still of them about to go, behind the card @param {Try} o */
  idle(o) { for (const g of Object.values(this.S.gs)) g.reset(); this.act = new ACTS[o.ev]({ ...o, form: 1 }); this.playing = false; this.stale = true; }
  /** one attempt, played; null: they left @param {Try} o @returns {Promise<Act | null>} */
  attempt(o) {
    for (const g of Object.values(this.S.gs)) g.reset(); this.act = new ACTS[o.ev](o); this.card.hidden = true; this.last = performance.now(); this.playing = true; this.down = false; this.padWas = gamepads().some((p) => !!p?.buttons[0]?.pressed); /* (what's down already is what chose this) */ /** @type {HTMLElement | null} */ (document.activeElement)?.blur?.(); return new Promise((ok) => { this.done = ok; });
  }
  /** you, as an attempt needs you @param {Who} w @param {number} M a good mark, m @param {number} tired */
  doer({ ath, team }, M, tired) {
    const k = kitFor(team), { look } = ath, h = Number(/** @type {{ height?: number }} */ (look).height); return { look: { skin: look.skin, hair: look.hair, hairStyle: look.hairStyle, shoe: look.shoe, band: true }, kit: { primary: k.primary, secondary: k.secondary, shorts: hex(k.shorts) }, h: h > 1.4 && h < 2.3 ? h : { M: 1.84, F: 1.74 }[ath.sex === 'F' ? 'F' : 'M'], M, tired };
  }
  // ---------------------------------------------------------------- the card
  /** @param {string} html @param {(b: HTMLElement) => void} [click] @param {{ still?: boolean }} [o] still: nothing on it takes the focus */
  show(html, click, { still = false } = {}) {
    this.card.innerHTML = `<div class="fld-card">${html}</div>`; this.card.hidden = false; this.card.classList.toggle('overlay', !still); this.card.onclick = (e) => { const b = hit(e); if (b) click?.(b); }; if (!still) $opt('.btn.go', this.card)?.focus({ preventScroll: true });
  }
  /** what happened, for somebody who can't see it @param {string} t */
  say(t) { $('#f-say').textContent = t; }
  pause() {
    if (this.gone) return; const old = $opt('#f-pause'); if (old) { this.resume(); return; } this.paused = true; this.release(performance.now()); $('#h-pause').textContent = 'Play'; const o = document.createElement('div'); o.className = 'overlay'; o.id = 'f-pause';
    o.innerHTML = `<div class="card"><h3>Paused</h3><p>${this.title}</p>${sound.panel()}<div class="btn-row" style="margin-top:14px"><button class="btn go" data-o="resume">Resume</button><button class="btn ghost" data-o="leave">Leave the event</button></div></div>`;
    o.onclick = (e) => { const b = hit(e); if (b?.dataset.o === 'resume') this.resume(); if (b?.dataset.o === 'leave') this.leave(); }; this.root.append(o); $('[data-o=resume]', o).focus();
  }
  resume() { $opt('#f-pause')?.remove(); this.paused = false; this.last = performance.now(); $('#h-pause').textContent = 'Pause'; this.stale = true; if (!this.card.hidden) $opt('.btn.go', this.card)?.focus({ preventScroll: true }); }
  leave() { this.close(); this.onLeave(); }
  /** put away: nothing of it listens or draws any more */
  close() { if (this.gone) return; this.gone = true; cancelAnimationFrame(this.raf); this.off.abort(); padsFor(() => false); this.noise.end(); this.playing = false; const f = this.done; this.done = null; f?.(null); this.skip?.(); this.S.gs = {}; }
}
/** a color as the figure takes it, from one that may be rgb() @param {string} c */
function hex(c) { if (c.startsWith('#')) return c; const n = c.match(/\d+/g)?.slice(0, 3) ?? ['26', '31', '48']; return `#${n.map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`; }
/** how hard you went last, kept for the next event */
export const pushKept = () => { const n = Number(store.get('harrier.fieldpush')); return n >= 0 && n <= 2 ? n : 1; };
/** @param {number} n */
export const keepPush = (n) => store.set('harrier.fieldpush', n);
