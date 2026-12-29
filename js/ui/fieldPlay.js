// The screen a jump or a throw is played on: the picture, the buttons (two to tap by turns and one to time: keys, thumbs or a controller's), and the card between attempts.
import { store } from '../util.js';
import { sound } from '../audio.js';
import { bake } from '../field/bake.js';
import { Ground, Stage } from '../field/stage.js';
import { boardTo, dress } from '../field/dress.js';
import { High, Vault } from '../field/over.js';
import { landsIn, madeIn, Ring, Spear } from '../field/ring.js';
import { Long, Triple } from '../field/runway.js';
import { Camp, pitch } from '../field/camp.js';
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
/** the two that are tapped by turns, by key and by a controller's button */
const TAPS = /** @type {Record<string, number>} */ ({ KeyQ: 0, KeyA: 0, ArrowLeft: 0, KeyE: 1, KeyD: 1, ArrowRight: 1 }), PADS = [[4, 6, 14], [5, 7, 15]];
/** what the button is called, by what's in hand */
export function keysText() { if (document.documentElement.classList.contains('pad')) return 'A'; return matchMedia('(pointer: coarse)').matches ? 'Press up here' : 'Space'; }

export class FieldPlay {
  /** @param {App} app @param {{ title: string, onLeave: () => void }} o */
  constructor(app, { title, onLeave }) {
    this.app = app; this.onLeave = onLeave; this.title = title; this.noise = new Noise(); /** @type {Act | null} */ this.act = null; /** where they wait between goes, while they do @type {Camp | null} */ this.camp = null; /** @type {((a: Act | null) => void) | null} */ this.done = null; this.last = 0; this.down = false; this.playing = false; this.paused = false; this.gone = false; this.stale = true; this.padWas = false; /** which of the two each finger is on @type {Map<number, number>} */ this.fingers = new Map(); this.padTaps = [false, false]; this.raf = 0;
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
    on(window, 'keydown', (e) => this.key(e)); on(window, 'keyup', (e) => { if (PRESS.has(e.code)) this.release(e.timeStamp); if (e.code in TAPS) this.act?.untap(TAPS[e.code]); }); on(window, 'blur', () => { this.release(performance.now()); this.act?.untap(0); this.act?.untap(1); }); on(window, 'pointerup', (e) => this.lift(e)); on(window, 'pointercancel', (e) => this.lift(e)); on(window, 'resize', () => { this.stale = true; });
    on(this.root, 'pointerdown', (e) => { if (/** @type {Element} */ (e.target).closest('button, .fld-card, input, select, .card')) return; e.preventDefault(); this.finger(e); }); on(this.root, 'contextmenu', (e) => { if (this.playing) e.preventDefault(); });
    on(this.root, 'click', (e) => { if (hit(e)?.id === 'h-pause') this.pause(); }); on(document, 'visibilitychange', () => { if (document.hidden && this.playing) this.pause(); });
  }
  /** a finger down: low on the screen it's one of the two to tap, higher up it's the press. (A mouse only presses.) @param {PointerEvent} e */
  finger(e) {
    const low = e.pointerType !== 'mouse' && this.playing && !this.act?.result && e.clientY > (this.S.tall ? this.S.pads : window.innerHeight / 2); if (!low) { this.press(e.timeStamp); return; }
    const i = Number(e.clientX > window.innerWidth / 2); this.fingers.set(e.pointerId, i); this.tap(i, e.timeStamp);
  }
  /** @param {PointerEvent} e */
  lift(e) { const i = this.fingers.get(e.pointerId); if (i === undefined) this.release(e.timeStamp); else { this.fingers.delete(e.pointerId); this.act?.untap(i); } }
  /** @param {number} i @param {number} at */
  tap(i, at) { sound.unlock(); this.noise.wake(); if (this.paused || !this.playing) return; this.catchUp(at); this.act?.tap(i); }
  /** @param {KeyboardEvent} e */
  key(e) {
    if (e.code === 'KeyM' && !e.repeat) { sound.toggle(); return; } if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!e.repeat) this.pause(); return; } if (this.paused) return;
    if (PRESS.has(e.code)) { const at = document.activeElement; if (at instanceof HTMLElement && at.closest('button') && this.root.contains(at) && !this.playing) return; e.preventDefault(); if (!e.repeat) this.press(e.timeStamp); return; }
    if (this.playing && e.code in TAPS) { e.preventDefault(); if (!e.repeat) this.tap(TAPS[e.code], e.timeStamp); return; }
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
  /** the camp, while nobody's jumping: half as often as an attempt is drawn @param {number} now @param {Camp} camp */
  rest(now, camp) { const dt = (now - this.last) / 1000; if (dt < 0.03 && !this.stale) return; this.last = now; if (!this.paused) camp.step(Math.min(0.1, Math.max(0, dt))); this.S.fit(); camp.draw(this.S); this.S.end(); this.stale = false; }
  /** @param {number} now */
  frame(now) {
    this.pad(); if (this.camp && !this.playing && !document.hidden) { this.rest(now, this.camp); return; } if (!this.act || document.hidden) { this.last = now; return; } if (now > this.last) this.advance(now); if (!this.playing && !this.stale) return;
    const t = performance.now(); this.S.fit(); this.act.draw(this.S); this.S.end(); if (this.playing) overPicture(this.S, this.act, keysText()); this.stale = false; this.cost.push(performance.now() - t); if (this.cost.length > 600) this.cost.shift();
  }
  /** a controller's shoulders, the two to tap */
  padTap() { const L = gamepads(), at = performance.now(); PADS.forEach((all, i) => { const on = L.some((p) => all.some((k) => p?.buttons[k]?.pressed)); if (on === this.padTaps[i]) return; this.padTaps[i] = on; if (on) this.tap(i, at); else this.act?.untap(i); }); }
  /** a controller's A, while an attempt is on or the others go (on a card it's the menus' own) */
  pad() {
    this.padTap();
    let on = false; for (const p of gamepads()) if (p?.buttons[0]?.pressed) on = true; if (on === this.padWas) return; this.padWas = on; const at = performance.now();
    if (!on) this.release(at); else if (this.playing || this.skip) this.press(at);
  }
  // ---------------------------------------------------------------- an attempt
  /** the stadium's pictures for an event, painted for it @param {FieldKey} ev @param {{ course: import('./screenTypes.js').Course, hour?: string, M: number }} o */
  async ready(ev, { course, hour, M }) {
    /** @type {Partial<Record<View, Ground>>} */ const gs = {};
    for (const v of viewsFor(ev, M)) { const g = new Ground(v, await bake(v, course, hour)); dress(g, ev, { far: M, board: ev === 'triple' ? boardTo(M) : 2 }); gs[v] = g; } if (this.gone) return false; if (this.S.gs.camp) gs.camp = this.S.gs.camp; this.S.gs = gs; return true;
  }
  /** the camp's own picture, and who's in it: you, the others, and their teams' colors @param {{ course: import('./screenTypes.js').Course, hour?: string }} place @param {Who} me @param {Who[]} others */
  async settle({ course, hour }, me, others) {
    if (!this.S.gs.camp) { const g = new Ground('camp', await bake('camp', course, hour)); if (this.gone) return false; const seen = new Map([me, ...others].map((w) => { const k = kitFor(w.team); return [k.primary, /** @type {[string, string]} */ ([hex(k.primary), hex(k.secondary)])]; })); pitch(g, [...seen.values()].slice(0, 4)); this.S.gs.camp = g; }
    this.camp = new Camp(this.doer(me, 1, 0), others.map((w) => this.doer(w, 1, 0)), 'warm'); this.stale = true; return !this.gone;
  }
  /** back to it, off to the side @param {import('../field/camp.js').Mode} mode */
  idle(mode) { this.playing = false; this.stale = true; this.camp?.to(mode); }
  /** one attempt, played; null: they left @param {Try} o @returns {Promise<Act | null>} */
  attempt(o) {
    for (const g of Object.values(this.S.gs)) g.reset(); this.act = new ACTS[o.ev](o); this.camp?.to('back'); this.card.hidden = true; this.last = performance.now(); this.playing = true; this.down = false; this.fingers.clear(); this.padWas = gamepads().some((p) => !!p?.buttons[0]?.pressed); /* (what's down already is what chose this) */ /** @type {HTMLElement | null} */ (document.activeElement)?.blur?.(); return new Promise((ok) => { this.done = ok; });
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
export const pushKept = () => { const n = Number(store.get('harrier.fieldpush') ?? 1); return n >= 0 && n <= 2 ? n : 1; };
/** @param {number} n */
export const keepPush = (n) => store.set('harrier.fieldpush', n);
