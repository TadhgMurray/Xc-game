// The behind view of a race to come, made while the page before it is being read: the race's own Scene, on a canvas nobody
// sees yet, made ready between the frames as the race screen itself would (warmPump.js), and handed to the race screen as
// far as it has got (raceScreen.js). One is kept, for one race; another begun, or the page left, lets it go.
// A race's own Scene is kept the same way once it is over, for the same race run again or the next over that land (rest).

import { seasonDay } from '../render/seasons.js';
import { WarmPump } from './warmPump.js';
import { hourOf } from '../data/hours.js';
import { stopAhead } from '../render/ahead.js';
import { dropBaked, lookedAt, raced } from '../render/bakeCache.js';
import { cutWork, dropEarly, workerOn } from '../render/buildPool.js';
import { dropPlanted } from '../render/planted.js';
import { Scene } from '../render/scene.js';
import { showView } from '../render/viewOpts.js';
import { raceDay, ratingSteps } from '../sim/rating.js';
import { routeSteps } from '../sim/route.js';
import { startOf } from '../sim/startWidth.js';
import { store } from '../util.js';
import { barHeight } from './raceScreen.js';
import { FIELD } from './raceWarm.js';
import { farAble, FarView } from './viewHand.js';

/** @typedef {import('../sim/race.js').Race} Race */
/** the longest piece of it at a time, ms (a piece can be longer) */ const PIECE = 6;
/** nothing of it is made for so long after a finger or the wheel moved the page (ms): scrolling stays smooth */ const HOLD = 180;
/** how often it is looked at (ms): what waits on the GPU has no answer to wake it, and the page may have been left */ const LOOK = 40;
/** and let go of once its page has been gone so long (ms): the race's own page takes it in the same press */ const GONE = 1500;

/** @typedef {Scene | FarView} View a race's behind view, on the page or on the worker that draws it (viewHand.js)
 * @typedef {{ scene: View, pump: WarmPump | null, still: () => boolean, timer: ReturnType<typeof setInterval>, left: number }} Kept */
/** @type {Kept | null} */
let kept = null;
/** the last race's, over @type {{ scene: View, timer: ReturnType<typeof setInterval> } | null} */
let resting = null;
/** how long after that page is gone it is still kept (ms): the page a quick race is set up on begins on its race a second or so after it is opened */
const REST = 4000;
let touched = -Infinity;
const touch = () => { touched = performance.now(); kept?.pump?.off(); };
/** the height of the bar below the race's picture, by the page's size and what the race is for: the sky is made for the height above it
 * @type {Map<string, number>} */
const bars = new Map();
const barKey = (/** @type {string} */ mode) => `${window.innerWidth}x${window.innerHeight}|${mode}`;
/** as a race has it @param {string} mode @param {number} b */
export const noteBar = (mode, b) => { bars.set(barKey(mode), b); };
/** as the next will have it: as the last had it, or laid out once, unseen @param {Race} race @param {string} mode */
function barFor(race, mode) {
  const k = barKey(mode);
  if (!bars.has(k)) bars.set(k, barHeight(race));
  return bars.get(k) ?? 0;
}

/** a canvas on no page has no size on one: the size it will have @param {HTMLCanvasElement} cv @param {number} W @param {number} H */
export function sized(cv, W, H) {
  Object.defineProperty(cv, 'clientWidth', { configurable: true, value: W });
  Object.defineProperty(cv, 'clientHeight', { configurable: true, value: H });
}

/** A phone, or little memory: the view is made only as far as the land and the sky, the meshes and textures (150 MB) left for
 * the race itself. (Few browsers tell the memory: then by the screen.) */
export function small() {
  const m = /** @type {{ deviceMemory?: number }} */ (navigator).deviceMemory;
  if (m) return m <= 4;
  try { return Math.min(screen.width, screen.height) <= 500 && matchMedia('(pointer: coarse)').matches; } catch { return false; }
}

/** Whether the view of a race over a course can be made before it: the behind view, and that picked. (If not, what it stands on can: aheadMeet.js aheadRace.)
 * @param {{ id?: string, track?: unknown, indoor?: unknown }} course */
export const viewEarly = (course) => workerOn() && typeof document !== 'undefined' && !course.track && !course.indoor && store.get('harrier.viewPick') !== 'side';
/** @param {Race} race */
const canBegin = (race) => viewEarly(race.course);

/**
 * Begin on the view of a race. @param {Race} race it, or one that will look the same (Scene.looksLike)
 * @param {() => boolean} still whether the page it is set up on is still there @param {string} [mode] what you do in it (raceScreen.js)
 */
export function beginView(race, still, mode = 'player') {
  if (kept?.scene.looksLike(race)) { kept.still = still; if (race !== kept.scene.race) kept.scene.swapRace(race); return; }
  dropView(true);
  sheetSoon(race);
  const was = canBegin(race) ? takeRested(race) : null;
  if (was) { keep(was, still); return; }
  dropRested(true);
  if (!canBegin(race)) return;
  stopAhead(); dropEarly(); dropPlanted(); dropBaked(race.course.id); // (one course's pictures kept, not those of all looked at)
  const n = ++turn, bit = (/** @type {() => void} */ f) => setTimeout(() => { if (n === turn && !kept && still()) f(); }, 0);
  // (a piece at a time: all at once it held the page up for a tenth of a second on a phone)
  bit(() => { barFor(race, mode); bit(() => start(race, still, mode)); });
}
/** ms after a view is begun until the rest is: nobody presses start sooner, and what the page is still at goes first */ const SHEET = 300;
/** What else the press would wait for, once the view needs none of the page's time: the start sheet's words on the course and the day, and
 * the way of the small race its code is made ready by (raceWarm.js). A piece at a time, and kept. @param {Race} race */
function sheetSoon(race) {
  const all = function* () {
    yield* ratingSteps(race.course, race.D, raceDay(race));
    yield* routeSteps(race.course, race.D, startOf(Math.min(FIELD, race.runners.length)));
  }, g = all();
  let tries = 0;
  const on = () => {
    if (!kept && tries++ < 20) { setTimeout(on, 100); return; } // (not begun on yet)
    if (kept?.scene.race !== race) return;
    if (performance.now() - touched < HOLD || (kept.pump && !kept.pump.done)) { setTimeout(on, HOLD); return; }
    try { if (!g.next().done) setTimeout(on, 0); } catch (e) { console.warn('start sheet not begun early', e); }
  };
  if (!race.course.track && !race.relay) setTimeout(on, SHEET);
}
/**
 * The same for a race still to be made: where it goes first, a piece at a time (kept: most of what making it takes).
 * @param {{ course: import('../sim/types.js').Course, D: number, n: number }} o its course, meters and runners
 * @param {() => Race} make @param {() => boolean} still @param {string} [mode]
 */
export function beginRace({ course, D, n }, make, still, mode) {
  const g = routeSteps(course, D, startOf(n)), t = ++turn;
  const on = () => {
    if (t !== turn || !still()) return;
    try { if (!g.next().done) setTimeout(on, 0); else {
      const race = make();
      setTimeout(() => { if (t === turn && still()) beginView(race, still, mode); }, 0);
    } } catch (e) { console.warn('race not begun early', e); }
  };
  setTimeout(on, 0);
}
/** the last begun @type {number} */ let turn = 0;
/** first person picked: its arms are made then too */
const eyesOn = () => store.get('harrier.viewPick') === 'eyes';
/** @param {Race} race @param {() => boolean} still @param {string} mode */
function start(race, still, mode) {
  if (mode === 'player' && farAble(race)) {
    try { keep(new FarView(race, { W: window.innerWidth, H: window.innerHeight, bar: barFor(race, mode), early: true, land: small(), eyes: eyesOn() }), still); return; } catch (e) { console.warn('view worker unavailable', e); }
  }
  const cv = document.createElement('canvas'), W = window.innerWidth, H = window.innerHeight;
  cv.className = 'race-cv';
  sized(cv, W, H);
  const scene = new Scene(cv);
  showView(scene, eyesOn() ? 'eyes' : 'chase'); scene.landOnly = small();
  scene.insetBottom = barFor(race, mode);
  lookedAt(race.course.id, () => { scene.setRace(/** @type {any} */ (race)); });
  keep(scene, still);
}
/** made ready between the frames, while its page is there (on the worker by itself) @param {View} scene @param {() => boolean} still */
function keep(scene, still) {
  /** @type {Kept} */ const k = (kept = { scene, pump: scene instanceof FarView ? null : new WarmPump(), still, left: 0, timer: setInterval(() => look(k), LOOK) });
  for (const e of ['scroll', 'wheel', 'pointerdown', 'touchmove']) document.addEventListener(e, touch, { passive: true, capture: true });
}
/** @param {Kept} k */
function look(k) {
  if (kept !== k) return;
  const t = performance.now(), { scene, pump } = k;
  if (scene instanceof FarView && scene.gone) { stop(); return; }
  if (!k.still()) { if (!k.left) { k.left = t; pump?.off(); } if (t - k.left > GONE) { dropView(); dropBaked(''); } return; }
  k.left = 0;
  if (pump && !(scene instanceof FarView) && !pump.done && t - touched > HOLD) pump.on(() => lookedAt(scene.course.id, () => scene.warmUp(PIECE)));
}
function stop() {
  const k = kept;
  kept = null; turn++;
  if (!k) return null;
  k.pump?.off(); clearInterval(k.timer);
  for (const e of ['scroll', 'wheel', 'pointerdown', 'touchmove']) document.removeEventListener(e, touch, { capture: true });
  return k.scene;
}
/**
 * A race over: its scene kept for the next one over that land (its canvas with it), if it can be; false: the caller's to let go of.
 * Only as long as the page after it is up (its results, or the page the race was set up on; not the menu), or the race after is begun from
 * them. @param {View} scene
 */
export function restView(scene) {
  dropRested();
  if (!workerOn() || !scene.canRest()) return false;
  scene.rest();
  let gone = 0;
  /** @type {Element | null} */ let page = null;
  const look = () => {
    page ??= document.querySelector('.screen.on:not(#scr-race)')?.firstElementChild ?? null;
    const t = performance.now();
    if (!page || (page.isConnected && page.closest('.on:not(#scr-title)'))) gone = t; else if (t - gone > REST) dropRested();
  };
  gone = performance.now();
  resting = { scene, timer: setInterval(look, 250) };
  return true;
}
/** (more: the worker it is on is left for another) @param {View} v @param {boolean} [more] */
const letGo = (v, more) => { if (more && v instanceof FarView) v.giveBack(); else v.dispose(); };
/** the last race's let go of (another scene is to be made: a replay, a race of several players) @param {boolean} [more] another view to come on its worker */
export function dropRested(more) {
  const r = resting;
  resting = null;
  if (r) { clearInterval(r.timer); letGo(r.scene, more); }
}
/** the last race's, still here, if that is this one @param {Race} race */
export const restedOf = (race) => (resting && resting.scene.race === race && !(resting.scene instanceof FarView && resting.scene.gone) ? resting.scene : null);
/** the same, taken for its award ceremony and given back after it (restView) @param {Race} race */
export function borrowRested(race) {
  const s = restedOf(race);
  if (s) { clearInterval(resting?.timer); resting = null; }
  return s;
}
/** it, for a race over the same land; for another it is let go of @param {Race} race */
function takeRested(race) {
  const r = resting;
  if (!r) return null;
  if (!r.scene.sameLand(race)) { dropRested(true); return null; }
  resting = null; clearInterval(r.timer);
  if (r.scene instanceof FarView) { r.scene.again(race); return r.scene; }
  const { cv } = r.scene;
  sized(cv, window.innerWidth, window.innerHeight);
  r.scene.again(/** @type {any} */ (race));
  return r.scene;
}
/** let go of: its jobs on the workers with it @param {boolean} [more] another to come on its worker */
export function dropView(more) {
  const s = stop();
  if (!s) return;
  letGo(s, more); if (!(s instanceof FarView)) cutWork();
}
/** whether a race of n over D meters of a course has the last one's view still here to take @param {unknown} course @param {number} D @param {number} n
 * @param {import('../data/hours.js').Hour} [hour] the light it is run in @param {import('../data/climate.js').WxKind | null} [wx] and the weather, where it is known */
export function restsOver(course, D, n, hour = 'day', wx = null) {
  const was = resting?.scene.race;
  return !!was && was.course === course && was.D === D && startOf(was.runners.length) === startOf(n) && hourOf(was) === hour && (seasonDay(course, was.weather?.fc) ?? null) === wx;
}
/** the view on the worker, made or kept, if there is one */
export const farNow = () => { const v = kept?.scene ?? resting?.scene; return v instanceof FarView && !v.gone ? v : null; };
/** The view made for a race, as far as it has got, or one that looks the same; none: null.
 * @param {Race} race @param {boolean} alone whether the worker may draw it (viewHand.js) @returns {View | null} */
export function takeView(race, alone) {
  let s = stop();
  const had = s;
  if (s && !s.looksLike(race)) { letGo(s, true); if (!(s instanceof FarView)) cutWork(); s = null; }
  if (s) dropRested(); else if (!alone && resting?.scene instanceof FarView) dropRested(); else s = takeRested(race);
  if (!s) return null;
  if (s instanceof FarView) {
    if (alone) { if (s === had) s.swapRace(race); return s; }
    s.dispose(); return null;
  }
  if (s.race !== race) s.swapRace(race);
  s.landOnly = false; raced(race.course.id);
  delete /** @type {any} */ (s.cv).clientWidth; delete /** @type {any} */ (s.cv).clientHeight;
  return s;
}
/** (for the tests, and tools timing the way in) */
export const viewKept = () => kept && { scene: kept.scene, done: kept.pump ? kept.pump.done : kept.scene instanceof FarView && kept.scene.warm };
/** (the same) */
export const viewResting = () => resting?.scene ?? null;
