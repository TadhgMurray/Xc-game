// The page's side of the behind view drawn on a worker (viewWorker.js; ?viewworker=0 in the address: not). The page keeps the
// race, the sound and the panels, and sends the race's places as soon as the worker has drawn the last. For what isn't drawn there
// (the side view, several people on one screen, a race it can't draw: viewPack.js drawable), or if it fails, the page draws as ever.

import { letAheadGo } from '../render/ahead.js';
import { pageFacts, shrunk } from '../render/standIn.js';
import { VIEW } from '../render/viewOpts.js';
import { drawable, pack, pictureOf, roomFor } from '../render/viewPack.js';

/** @typedef {import('../render/scene.js').Scene} Scene */

const Q = typeof location !== 'undefined' ? location.search : '';
/** (nor on a machine of two or three cores: spriteCrew.js; nor for the tools that drive the page a frame at a time and look at it, ?film, unless asked) */
const ON = (/[?&]film\b/.test(Q) ? /[?&]viewworker=1\b/ : /^(?!.*[?&]viewworker=0\b)/).test(Q) && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && navigator.hardwareConcurrency >= 4
  && typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function';
/** what the drawing asks the settings for */
const KEPT = ['harrier.gfx', 'harrier.front', 'harrier.camHeight'];
/** the most a picture moves on by (s), however long the last one took */
const MOST = 0.25;
/** the most of the race one picture may move on by (s of its own time), as on the page (raceScreen.js paced): without it one drawn late at
 * 32x was followed by a jump of up to five seconds of race */
const HOLD = 0.05;

/** @param {Scene} scene @param {boolean} alone one person's own race, on a screen of their own @returns {ViewHand | null} */
export function viewHand(scene, alone) {
  if (!ON || !alone || !drawable(scene.race)) return null;
  try { return new ViewHand(scene); } catch (e) { console.warn('view worker unavailable', e); return null; }
}

export class ViewHand {
  /** @param {Scene} scene the page's own, which has the settings, and draws what isn't drawn there */
  constructor(scene) {
    this.scene = scene;
    /** it is ready to draw */ this.warm = false;
    /** it failed, or is over with: the page draws */ this.gone = false;
    /** pictures drawn */ this.n = 0;
    /** how long since the picture last sent, s */ this.owed = 0;
    /** something has moved since */ this.fresh = false;
    this.busy = false;
    /** the race brought up to the moment, as a picture is about to be sent (raceScreen.js) @type {(() => void) | null} */ this.late = null;
    /** its canvas is on the screen, over the page's own */ this.shown = false;
    /** @type {(() => void) | null} */ this.idle = null;
    const el = document.getElementById('view-worker'), url = new URL(el?.getAttribute('href') ?? 'js/viewWorker.js', document.baseURI);
    // (what the drawing is asked for in the page's address, asked for there)
    for (const [k, v] of new URLSearchParams(Q)) url.searchParams.set(k, v);
    const q = pictureOf(scene.race), room = roomFor(scene.race);
    /** @type {Float64Array<ArrayBuffer> | null} */ this.A = new Float64Array(room);
    this.w = new Worker(url, { type: 'module' });
    this.w.onmessage = (e) => { this.hear(e.data); };
    this.w.onerror = (e) => { this.fail(e.message); };
    const cv = (this.cv = document.createElement('canvas'));
    cv.className = 'race-cv'; cv.style.display = 'none';
    const off = cv.transferControlToOffscreen();
    /** @type {unknown[]} what it was last told */ this.told = [];
    /** @type {number[][] | null} */ this.covers = null;
    try { this.w.postMessage({ k: 'start', page: pageFacts(['build-worker', 'sprite-worker'], KEPT), cv: off, W: scene.W, H: scene.H, q }, [off]); } catch (e) { this.w.terminate(); throw e; }
    /** the height of the bar below the picture, as last told while it got ready */ this.bar = -1;
    this.W = scene.W; this.H = scene.H; this.dpr = window.devicePixelRatio;
    scene.cv.after(cv);
    scene.opts.chaseAway = true; // (the page makes no behind view of its own)
    letAheadGo();
  }
  /** the picture is its to draw */
  get on() { return !this.gone && this.scene.view === 'chase' && this.scene.fixedS === null; }
  /** it is ready to draw; until then told of the bar below the picture, whose height its sky and tree lines are made for */
  ready() {
    const b = this.scene.insetBottom;
    if (!this.warm && b !== this.bar) { this.bar = b; this.w.postMessage({ k: 'bar', b }); }
    return this.warm;
  }
  /** @param {{ k: string, A?: Float64Array<ArrayBuffer>, in?: string, err?: string, url?: string }} m */
  hear(m) {
    if (this.gone) return;
    if (m.k === 'err') { this.fail(m.err); return; }
    if (m.k === 'warm') { this.warm = true; return; }
    if (m.k === 'shrink') { const { url = '' } = m; void shrunk(url).then((im) => { this.w.postMessage({ k: 'small', url, im }, im ? [im] : []); }); return; }
    this.A = m.A ?? null; this.busy = false; this.n++;
    if (this.on && !this.shown) this.show(true); // (not before: it'd be where the race was when last seen from behind)
    if (this.fresh && this.on) { this.late?.(); this.send(); } else this.idle?.();
  }
  /** @param {unknown} why */
  fail(why) { console.warn('view worker let go', why); this.dispose(); }
  /** the picture moved on by dt: drawn as soon as the one before is. False where the page is to draw it @param {number} dt */
  draw(dt) {
    const s = this.scene;
    // (the side view made here as ever, a piece a frame, and once asked for its pictures: the race is drawn there meanwhile)
    if (this.on && this.warm) { s.dtLast = dt; s.frameNo++; s.pp?.tick(); if ((s.turning ?? 0) > 0) s.turn(); else s.prewarm(); }
    if (!this.on || !this.warm) { if (this.shown) this.show(false); return false; }
    this.moved(dt);
    if (!this.busy) this.send();
    return true;
  }
  /** the race has moved on by dt since @param {number} dt */
  moved(dt) { this.owed = Math.min(MOST, this.owed + dt); this.fresh = true; }
  /** how much further the race may go before the next picture is sent (s): one that takes long is followed by no greater step than the page's */
  room() { return this.on && this.warm ? Math.max(0, HOLD - this.owed) : Infinity; }
  /** @param {boolean} on */
  show(on) { this.shown = on; this.cv.style.display = on ? '' : 'none'; }
  send() {
    const { scene, A } = this;
    if (!A) return;
    this.tell();
    pack(A, scene.race, scene, this.owed, VIEW);
    this.owed = 0; this.fresh = false; this.busy = true; this.A = null;
    this.w.postMessage({ k: 'draw', A }, [A.buffer]);
  }
  /** what has been changed since it was last told */
  tell() {
    const s = this.scene, t = this.told, dpr = window.devicePixelRatio;
    if (s.W !== this.W || s.H !== this.H || dpr !== this.dpr) { this.W = s.W; this.H = s.H; this.dpr = dpr; this.w.postMessage({ k: 'size', W: s.W, H: s.H, dpr }); }
    if (s.covers !== this.covers) { this.covers = s.covers; this.w.postMessage({ k: 'over', covers: s.covers }); }
    if (t.length && t[0] === s.rival && t[1] === s.highlightTeam && t[2] === s.labels && t[3] === s.ghost) return;
    const first = !t.length;
    this.told = [s.rival, s.highlightTeam, s.labels, s.ghost];
    this.w.postMessage({ k: 'set', rival: s.rival?.idx ?? -1, team: s.highlightTeam, labels: s.labels, zoom: first ? s.zoom : null, ghost: s.ghost && { ...s.ghost, ph: undefined } });
  }
  /** (for the tests and tools) once all that was sent is drawn @returns {Promise<void>} */
  settled() { return this.busy ? new Promise((r) => { this.idle = () => { this.idle = null; r(); }; }) : Promise.resolve(); }
  dispose() {
    if (this.gone) return;
    this.gone = true; this.w.terminate(); this.cv.remove(); this.idle?.();
    this.scene.opts.chaseAway = false;
  }
}
