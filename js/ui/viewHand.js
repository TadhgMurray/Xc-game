// The page's side of the race drawn on a worker (viewWorker.js; ?viewworker=0 in the address: not). The page keeps the
// race, the sound and the panels, and sends the race's places as soon as the worker has drawn the last. For what isn't drawn there
// (several people sharing one picture, a race it can't draw: viewPack.js drawable), or if it fails, the page draws as ever.

import { letAheadGo } from '../render/ahead.js';
import { keptNow, pageFacts, shrunk } from '../render/standIn.js';
import { looksLike, madeFor, sameLand } from '../render/scene.js';
import { VIEW } from '../render/viewOpts.js';
import { pageClouds } from '../render/sideScenery.js';
import { drawable, pack, pictureOf, roomFor } from '../render/viewPack.js';
import { store } from '../util.js';

/** @typedef {import('../render/scene.js').Scene} Scene */

const Q = typeof location !== 'undefined' ? location.search : '';
/** (nor on a machine of two or three cores: spriteCrew.js; nor for the tools that drive the page a frame at a time and look at it, ?film, unless asked) */
const ON = (/[?&]film\b/.test(Q) ? /[?&]viewworker=1\b/ : /^(?!.*[?&]viewworker=0\b)/).test(Q) && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && navigator.hardwareConcurrency >= 4
  && typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function';
/** what the drawing asks the settings for */
const KEPT = ['harrier.gfx', 'harrier.front', 'harrier.camHeight', 'harrier.shape'];
/** the most a picture moves on by (s), however long the last one took */
const MOST = 0.25;
/** the most of the race one picture may move on by (s of its own time), as on the page (raceScreen.js paced): without it one drawn late at
 * 32x was followed by a jump of up to five seconds of race */
const HOLD = 0.05;

/** @param {Scene} scene @param {boolean} alone one person's own race, on a screen of their own @param {FarView | null} [far] its view, begun
 * on there before it or kept from the last @returns {ViewHand | null} */
export function viewHand(scene, alone, far = null) {
  if (!ON || !alone || !drawable(scene.race)) { far?.dispose(); dropAhead(); return null; }
  try { return new ViewHand(scene, far); } catch (e) { console.warn('view worker unavailable', e); return null; }
}
/** whether a race's view would be drawn there @param {Scene['race']} race */
export const farAble = (race) => ON && race.humans.length === 1 && drawable(race);

/** whether the finish of a race that is over can be drawn there (finishPic.js) @param {Scene['race']} race */
export const farShot = (race) => ON && drawable(race);

/** the worker with a race to come begun on it @type {{ w: Worker, timer: ReturnType<typeof setInterval> } | null} */
let begun = null;
/** a page left so long (ms) and no race begun: it goes */
const LEFT = 5000;
/** @param {Worker} w @param {() => boolean} still */
function begin(w, still) {
  if (begun) clearInterval(begun.timer);
  let left = 0;
  begun = { w, timer: setInterval(() => { if (still()) left = 0; else if ((left += 1000) >= LEFT) dropAhead(); }, 1000) };
  w.onmessage = (e) => { if (e.data.k === 'shrink') small(w, e.data.url); else if (e.data.k === 'err') { console.warn('view not begun early', e.data.err); dropAhead(); } };
  w.onerror = () => { dropAhead(); };
}

/** a worker, with the drawing's code on its way */
function open() {
  const el = document.getElementById('view-worker'), url = new URL(el?.getAttribute('href') ?? 'js/viewWorker.js', document.baseURI);
  // (what the drawing is asked for in the page's address, asked for there)
  for (const [k, v] of new URLSearchParams(Q)) url.searchParams.set(k, v);
  const w = new Worker(url, { type: 'module' });
  try { w.postMessage({ k: 'open', page: pageFacts(['build-worker', 'sprite-worker'], KEPT) }); } catch (e) { w.terminate(); throw e; }
  return w;
}
const small = (/** @type {Worker} */ w, /** @type {string} */ url) => { void shrunk(url).then((im) => { w.postMessage({ k: 'small', url, im }, im ? [im] : []); }); };
/**
 * A race of your own to come: its ground and pictures made there while the page before it is read, not here (ahead.js), where the
 * race would have no use for them. @param {import('../render/chase.js').Course} course @param {number} D @param {number} n
 * @param {() => boolean} still whether that page is still up @param {import('../data/hours.js').Hour} [hour] the light it is run in @param {import('../data/climate.js').WxKind | null} [wx] and the weather, where it is known
 * @returns {boolean} false where the page draws, and is to begin on them itself
 */
export function viewAhead(course, D, n, still, hour = 'day', wx = null) {
  if (!ON || course.track) return false;
  try {
    const w = begun?.w ?? open();
    begin(w, still);
    w.postMessage({ k: 'ahead', course, D, n, hour, wx });
    return true;
  } catch (e) { console.warn('view not begun early', e); dropAhead(); return false; }
}
/** What any race over a course needs, on its way there. @param {string} id the course's @param {() => boolean} still
 * @param {FarView | null} far a view there already: its worker is told @returns {boolean} false where the page draws */
export function viewLoad(id, still, far) {
  if (!ON) return false;
  try {
    const w = far?.w ?? begun?.w ?? open();
    if (!far) begin(w, still);
    w.postMessage({ k: 'load', id });
    return true;
  } catch (e) { console.warn('view not begun early', e); dropAhead(); return false; }
}
function takeAhead() { const w = begun?.w; if (begun) clearInterval(begun.timer); begun = null; return w; }
export function dropAhead() { takeAhead()?.terminate(); }

/** A race's view on the worker: before the race (aheadView.js), in it (ViewHand), and after, for the next over that land. The scene is the
 * worker's own; here is what it was made for. What the page asks of a Scene it keeps, it asks of this */
export class FarView {
  /** @param {Scene['race']} race @param {{ W: number, H: number, bar?: number, early?: boolean, land?: boolean,
   *   view?: Scene['view'], eyes?: boolean, clouds?: ImageData | null }} o the picture's size and the height of the
   * bar below it; early: before its race (land: only the land and the sky as yet); clouds: the side view's (pageClouds) */
  constructor(race, { W, H, bar = -1, early = false, land = false, view = 'chase', eyes = false, clouds = null }) {
    /** @type {import('../render/scene.js').MadeFor} */ this.made = madeFor(race);
    /** it is ready to draw, as far as it was asked for */ this.warm = false;
    /** it failed, or was let go of */ this.gone = false;
    /** the last thing asked for that it says when it's ready with */ this.n = 1;
    this.W = W; this.H = H; this.bar = bar; this.dpr = window.devicePixelRatio || 1;
    /** the race's own, while there is one @type {ViewHand | null} */ this.hand = null;
    /** told of the picture of its finish asked for (shoot), or that there is none @type {((m: Shot | null) => void) | null} */ this.shot = null;
    /** its award ceremony, once it is over (ceremony.js) @type {{ hear(m: any): void } | null} */ this.awards = null;
    const cv = (this.cv = document.createElement('canvas'));
    cv.className = 'race-cv'; cv.style.display = 'none';
    const off = cv.transferControlToOffscreen();
    this.w = takeAhead() ?? open();
    this.w.onmessage = (e) => { this.hear(e.data); };
    this.w.onerror = (e) => { this.fail(e.message); };
    try { this.w.postMessage({ k: 'start', n: 1, kept: keptNow(KEPT), win: [window.innerWidth, window.innerHeight], dpr: this.dpr, cv: off, W, H, bar: Math.max(0, bar), early, land, view, eyes, clouds, q: pictureOf(race) }, [off]); } catch (e) { this.w.terminate(); throw e; }
    letAheadGo();
  }
  get race() { return this.made.race; }
  looksLike(/** @type {Scene['race']} */ race) { return !this.gone && looksLike(this.made, race); }
  sameLand(/** @type {Scene['race']} */ race) { return !this.gone && sameLand(this.made, race); }
  /** a race that looks the same in its place */
  swapRace(/** @type {Scene['race']} */ race) { this.put(race, false); }
  /** another over the same land, after the one before it */
  again(/** @type {Scene['race']} */ race) { this.put(race, true); }
  /** @param {Scene['race']} race @param {boolean} again */
  put(race, again) {
    this.made = madeFor(race); this.warm = false; this.awards = null;
    // (its course and way are there already, and what is kept by them)
    this.w.postMessage({ k: 'race', n: ++this.n, again, kept: keptNow(KEPT), q: { ...pictureOf(race), course: null, plan: null } });
  }
  /** the race is on: all of it made, for a picture of its size, seen as it is there @param {ViewHand} hand */
  take(hand) {
    const { scene } = hand, { W, H } = scene;
    this.hand = hand; this.awards = null; this.warm = false; this.W = W; this.H = H; this.dpr = window.devicePixelRatio;
    this.w.postMessage({ k: 'on', n: ++this.n, W, H, dpr: this.dpr, view: scene.view, eyes: scene.eyes, clouds: pageClouds(scene) });
  }
  /** (not a track's: it is ready in no time, and is made afresh on the page too) */
  canRest() { return this.warm && !this.gone && !this.race.course.track; }
  /** the race is over: kept for the next (Scene.rest) */
  rest() { this.hand = null; this.w.postMessage({ k: 'rest' }); }
  /** @param {{ k: string, n?: number, A?: Float64Array<ArrayBuffer>, err?: string, url?: string, shape?: string | null }} m */
  hear(m) {
    if (this.gone) return;
    if (m.k === 'err') this.fail(m.err);
    else if (m.k === 'shrink') small(this.w, m.url ?? '');
    else if (m.k === 'warm') { if (m.n === this.n) { this.warm = true; if (m.shape) store.setRaw('harrier.shape', m.shape); } }
    else if (m.k === 'shot') { this.shot?.(/** @type {any} */ (m)); this.shot = null; }
    else (this.awards ?? this.hand)?.hear(m);
  }
  /** A picture of a moment of its race, of this size: finishMoment.js. @param {Scene['race']} race @param {number} i who it is of @param {number} W @param {number} H @param {number} bar how much of its foot is covered @returns {Promise<Shot | null>} */
  shoot(race, i, W, H, bar) {
    if (this.gone) return Promise.resolve(null);
    const A = new Float64Array(roomFor(race));
    pack(A, race, { timeScale: 1, zoomTarget: 1, insetBottom: bar, hideBottom: 0, follow: race.runners[i], ghost: null, fixedS: null }, 0, { see: false, high: false });
    return new Promise((r) => { this.shot = r; this.w.postMessage({ k: 'shot', A, i, W, H, bar }, [A.buffer]); });
  }
  /** @param {unknown} why */
  fail(why) { console.warn('view worker let go', why); const h = this.hand; this.dispose(!!h); h?.leave(true); }
  /** @param {boolean} [stay] its last picture stays up, till whoever has it (cv) takes it down */
  dispose(stay = false) { if (this.gone) return; this.gone = true; this.w.terminate(); this.shot?.(null); this.shot = null; if (!stay) this.cv.remove(); }
  /** let go of, its worker left for the next to be begun there, if that comes soon */
  giveBack() {
    if (this.gone || begun) { this.dispose(); return; }
    this.gone = true; this.cv.remove();
    begin(this.w, () => false);
    this.w.postMessage({ k: 'drop' });
  }
}

/** @typedef {{ im: ImageBitmap, arch: number[] | null }} Shot arch: where the finish's arch is on it: left, top, right */
/** what one view was last told @typedef {{ W: number, H: number, dpr: number, covers: number[][] | null, told: unknown[] }} Told */
/** @param {Scene} s @param {Told} was @param {(m: Record<string, unknown>) => void} post */
function tellOf(s, was, post) {
  const t = was.told, dpr = window.devicePixelRatio;
  if (s.W !== was.W || s.H !== was.H || dpr !== was.dpr) { was.W = s.W; was.H = s.H; was.dpr = dpr; post({ k: 'size', W: s.W, H: s.H, dpr, clouds: pageClouds(s) }); }
  if (s.covers !== was.covers) { was.covers = s.covers; post({ k: 'over', covers: s.covers }); }
  if (t.length && t[0] === s.rival && t[1] === s.highlightTeam && t[2] === s.labels && t[3] === s.ghost) return;
  was.told = [s.rival, s.highlightTeam, s.labels, s.ghost];
  post({ k: 'set', rival: s.rival?.idx ?? -1, team: s.highlightTeam, labels: s.labels, zoom: t.length ? null : s.zoom, ghost: s.ghost && { ...s.ghost, ph: undefined } });
}

export class ViewHand {
  /** @param {Scene} scene the page's own, which has the settings, and draws what isn't drawn there @param {FarView | null} [far] */
  constructor(scene, far = null) {
    this.scene = scene;
    /** it failed, or is over with: the page draws */ this.gone = false;
    /** the page has its own picture made already (SplitHand) */ this.made = false;
    /** pictures drawn */ this.n = 0;
    /** how long since the picture last sent, s */ this.owed = 0;
    /** something has moved since */ this.fresh = false;
    this.busy = false;
    /** the race brought up to the moment, as a picture is about to be sent, and what is to be done once it is (raceScreen.js) @type {(() => (() => void) | void) | null} */ this.late = null;
    /** its canvas is on the screen, over the page's own */ this.shown = false;
    /** @type {(() => void) | null} */ this.idle = null;
    /** @type {Float64Array<ArrayBuffer> | null} */ this.A = new Float64Array(roomFor(scene.race));
    /** @type {unknown[]} what it was last told */ this.told = [];
    /** @type {number[][] | null} */ this.covers = null;
    this.W = scene.W; this.H = scene.H; this.dpr = window.devicePixelRatio;
    this.far = far ?? new FarView(scene.race, { W: scene.W, H: scene.H, view: scene.view, eyes: scene.eyes, clouds: pageClouds(scene) });
    if (far) far.take(this); else this.far.hand = this;
    this.w = this.far.w; this.cv = this.far.cv;
    scene.cv.after(this.cv);
    scene.opts.away = true; // (the page makes no pictures of its own)
  }
  /** it is ready to draw */
  get warm() { return this.far.warm; }
  /** the picture is its to draw */
  get on() { return !this.gone; }
  /** it is ready to draw; until then told of the bar below the picture, whose height its sky and tree lines are made for */
  ready() {
    const b = this.scene.insetBottom;
    if (!this.warm && b !== this.far.bar) { this.far.bar = b; this.w.postMessage({ k: 'bar', b }); }
    return this.warm;
  }
  /** a picture is drawn @param {{ A?: Float64Array<ArrayBuffer> }} m */
  hear(m) {
    if (this.gone) return;
    this.A = m.A ?? null; this.busy = false; this.n++;
    if (this.on && !this.shown) this.show(true); // (not before: it'd be where the race was when last seen from behind)
    if (this.fresh && this.on) { const after = this.late?.(); try { this.send(); } finally { after?.(); } } else this.idle?.();
  }
  /** the picture moved on by dt: drawn as soon as the one before is. False where the page is to draw it @param {number} dt */
  draw(dt) {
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
    pack(A, scene.race, scene, this.owed, VIEW, scene.view === 'side');
    this.owed = 0; this.fresh = false; this.busy = true; this.A = null;
    this.w.postMessage({ k: 'draw', A }, [A.buffer]);
  }
  /** what has been changed since it was last told */
  tell() { tellOf(this.scene, this, (m) => { this.w.postMessage(m); }); }
  /** (for the tests and tools) once all that was sent is drawn @returns {Promise<void>} */
  settled() { return this.busy ? new Promise((r) => { this.idle = () => { this.idle = null; r(); }; }) : Promise.resolve(); }
  /** the race is over: its view, if it is one to keep @param {boolean} [stay] it failed: its last picture stays up
   * @returns {FarView | null} */
  leave(stay = false) {
    if (this.gone) return null;
    this.gone = true; this.far.hand = null; this.idle?.();
    if (!stay) { this.cv.remove(); this.show(false); }
    this.scene.opts.away = false;
    if (this.far.canRest()) return this.far;
    this.far.dispose();
    return null;
  }
  dispose() { this.leave()?.dispose(); }
}

/** @param {Scene[]} scenes a split screen's views of one race (splitScreen.js) @param {() => number} artW @returns {SplitHand | null} */
export function splitHand(scenes, artW) {
  if (!ON || !drawable(scenes[0].race)) return null;
  try { return new SplitHand(scenes, artW); } catch (e) { console.warn('view worker unavailable', e); return null; }
}
/** A split screen's views, all drawn by one worker, one after another, from one race there: a picture of each is asked for at once, and the
 * next once they are all drawn. To the race's screen it is as a ViewHand is. */
export class SplitHand {
  /** @param {Scene[]} scenes the page's own @param {() => number} artW the whole screen's width */
  constructor(scenes, artW) {
    this.scenes = scenes; this.artW = artW;
    this.gone = this.warm = this.busy = this.fresh = this.made = false; this.n = this.owed = 0;
    /** (its pictures are in the players' own parts of the screen) @type {HTMLCanvasElement | null} */ this.cv = null;
    /** @type {ViewHand['late']} */ this.late = null;
    /** @type {(() => void) | null} */ this.idle = null;
    const { race } = scenes[0], dpr = window.devicePixelRatio || 1, n = roomFor(race);
    /** @type {Float64Array<ArrayBuffer>[] | null} */ this.A = scenes.map(() => new Float64Array(n));
    /** @type {(Told & { bar: number, art: number })[]} */ this.was = scenes.map((s) => ({ W: s.W, H: s.H, dpr, covers: null, told: [], bar: s.insetBottom, art: artW() }));
    this.cvs = scenes.map((s) => { const c = document.createElement('canvas'); c.className = s.cv.className; return c; });
    const w = (this.w = open()), offs = this.cvs.map((c) => c.transferControlToOffscreen());
    w.onmessage = (e) => { this.hear(e.data); };
    w.onerror = (e) => { this.fail(e.message); };
    try {
      w.postMessage({ k: 'split', kept: keptNow(KEPT), win: [window.innerWidth, window.innerHeight], dpr, q: pictureOf(race),
        views: scenes.map((s, i) => ({ cv: offs[i], W: s.W, H: s.H, bar: s.insetBottom, view: s.view, eyes: s.eyes, art: artW(), clouds: pageClouds(s), res: s.opts.res, reach: s.opts.reach, near: s.opts.near })) }, offs);
    } catch (e) { w.terminate(); throw e; }
    letAheadGo();
  }
  get on() { return !this.gone; }
  /** all of them ready to draw */
  ready() {
    if (!this.warm) this.scenes.forEach((s, i) => { const t = this.was[i]; if (t.bar !== s.insetBottom) { t.bar = s.insetBottom; this.w.postMessage({ k: 'bar', i, b: t.bar }); } });
    return this.warm;
  }
  /** @param {{ k: string, A?: Float64Array<ArrayBuffer>[], err?: string, url?: string }} m */
  hear(m) {
    if (this.gone) return;
    if (m.k === 'err') this.fail(m.err);
    else if (m.k === 'shrink') small(this.w, m.url ?? '');
    else if (m.k === 'warm') this.warm = true;
    else {
      this.A = m.A ?? null; this.busy = false;
      if (!this.n++) this.scenes.forEach((s, i) => { s.cv.after(this.cvs[i]); });
      if (this.fresh) { const after = this.late?.(); try { this.send(); } finally { after?.(); } } else this.idle?.();
    }
  }
  /** @param {number} dt */
  draw(dt) {
    if (this.gone || !this.warm) return false;
    this.moved(dt);
    if (!this.busy) this.send();
    return true;
  }
  /** @param {number} dt */
  moved(dt) { this.owed = Math.min(MOST, this.owed + dt); this.fresh = true; }
  room() { return this.on && this.warm ? Math.max(0, HOLD - this.owed) : Infinity; }
  send() {
    const { A } = this, art = this.artW();
    if (!A) return;
    this.scenes.forEach((s, i) => {
      const t = this.was[i];
      if (t.art !== art) { t.art = art; t.W = -1; } // (its art pixels are as big as the whole screen's would be)
      tellOf(s, t, (m) => { this.w.postMessage({ ...m, i, art }); });
      pack(A[i], s.race, s, this.owed, VIEW, s.view === 'side');
    });
    this.owed = 0; this.fresh = false; this.busy = true; this.A = null;
    this.w.postMessage({ k: 'draws', A }, A.map((a) => a.buffer));
  }
  /** @returns {Promise<void>} */
  settled() { return this.busy ? new Promise((r) => { this.idle = () => { this.idle = null; r(); }; }) : Promise.resolve(); }
  /** @param {unknown} why */
  fail(why) { console.warn('view worker let go', why); this.leave(true); }
  /** @param {boolean} [stay] its last pictures stay up till the page has its own (clear) @returns {null} */
  leave(stay = false) {
    if (!this.gone) { this.gone = true; this.w.terminate(); this.idle?.(); }
    if (!stay) this.clear();
    return null;
  }
  clear() { for (const c of this.cvs) c.remove(); }
}
