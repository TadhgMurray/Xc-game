// The behind view of a race to come, made while the page before it is being read: the race's own Scene, on a canvas nobody
// sees yet, made ready between the frames as the race screen itself would (warmPump.js), and handed to the race screen as
// far as it has got (raceScreen.js). One is kept, for one race; another begun, or the page left, lets it go.

import { WarmPump } from './warmPump.js';
import { stopAhead } from '../render/ahead.js';
import { cutWork, dropEarly, workerOn } from '../render/buildPool.js';
import { dropPlanted } from '../render/planted.js';
import { Scene } from '../render/scene.js';
import { store } from '../util.js';
import { barHeight } from './raceScreen.js';

/** @typedef {import('../sim/race.js').Race} Race */
/** the longest piece of it at a time, ms (a piece can be longer) */ const PIECE = 6;
/** nothing of it is made for so long after a finger or the wheel moved the page (ms): scrolling stays smooth */ const HOLD = 180;
/** how often it is looked at (ms): what waits on the GPU has no answer to wake it, and the page may have been left */ const LOOK = 40;
/** and let go of once its page has been gone so long (ms): the race's own page takes it in the same press */ const GONE = 4000;

/** @typedef {{ scene: Scene, pump: WarmPump, still: () => boolean, timer: ReturnType<typeof setInterval>, left: number }} Kept */
/** @type {Kept | null} */
let kept = null;
let touched = -Infinity;
const touch = () => { touched = performance.now(); if (kept) kept.pump.off(); };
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
function sized(cv, W, H) {
  Object.defineProperty(cv, 'clientWidth', { configurable: true, value: W });
  Object.defineProperty(cv, 'clientHeight', { configurable: true, value: H });
}

/** Whether a view can be made before its race. @param {Race} race */
export const canBegin = (race) => workerOn() && typeof document !== 'undefined' && !race.course.track && !race.course.indoor && store.get('harrier.viewPick') !== 'side';

/**
 * Begin on the view of a race. @param {Race} race it, or one that will look the same (Scene.looksLike)
 * @param {() => boolean} still whether the page it is set up on is still there @param {string} [mode] what you do in it (raceScreen.js)
 */
export function beginView(race, still, mode = 'player') {
  if (kept && kept.scene.looksLike(race)) { kept.still = still; if (race !== kept.scene.race) kept.scene.swapRace(race); return; }
  dropView();
  if (!canBegin(race)) return;
  stopAhead(); dropEarly(); dropPlanted();
  const n = ++turn, bit = (/** @type {() => void} */ f) => setTimeout(() => { if (n === turn && !kept && still()) f(); }, 0);
  // (a piece at a time: all at once it held the page up for a tenth of a second on a phone)
  bit(() => { barFor(race, mode); bit(() => start(race, still, mode)); });
}
/** the last begun @type {number} */ let turn = 0;
/** @param {Race} race @param {() => boolean} still @param {string} mode */
function start(race, still, mode) {
  const cv = document.createElement('canvas'), W = window.innerWidth, H = window.innerHeight;
  cv.className = 'race-cv';
  sized(cv, W, H);
  const scene = new Scene(cv);
  scene.view = 'chase';
  scene.insetBottom = barFor(race, mode);
  scene.setRace(/** @type {any} */ (race));
  /** @type {Kept} */ const k = (kept = { scene, pump: new WarmPump(), still, left: 0, timer: setInterval(() => look(k), LOOK) });
  for (const e of ['scroll', 'wheel', 'pointerdown', 'touchmove']) document.addEventListener(e, touch, { passive: true, capture: true });
}
/** @param {Kept} k */
function look(k) {
  if (kept !== k) return;
  const t = performance.now();
  if (!k.still()) { if (!k.left) { k.left = t; k.pump.off(); } if (t - k.left > GONE) dropView(); return; }
  k.left = 0;
  if (!k.pump.done && t - touched > HOLD) k.pump.on(() => k.scene.warmUp(PIECE));
}
function stop() {
  const k = kept;
  kept = null; turn++;
  if (!k) return null;
  k.pump.off(); clearInterval(k.timer);
  for (const e of ['scroll', 'wheel', 'pointerdown', 'touchmove']) document.removeEventListener(e, touch, { capture: true });
  return k.scene;
}
/** let go of: its jobs on the workers with it */
export function dropView() {
  const s = stop();
  if (!s) return;
  s.dispose(); cutWork();
}
/** The view made for a race, as far as it has got, or one that looks the same; none: null. @param {Race} race @returns {Scene | null} */
export function takeView(race) {
  const s = stop();
  if (!s) return null;
  if (!s.looksLike(race)) { s.dispose(); cutWork(); return null; }
  if (s.race !== race) s.swapRace(race);
  delete /** @type {any} */ (s.cv).clientWidth; delete /** @type {any} */ (s.cv).clientHeight;
  return s;
}
/** (for the tests, and tools timing the way in) */
export const viewKept = () => kept && { scene: kept.scene, done: kept.pump.done };
