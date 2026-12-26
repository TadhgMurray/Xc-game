// A race run to its end by the computer without the page standing still: in short slices, behind a card
// that says how far along it is. The steps are the ones Race.simulateToEnd takes, in the same order and of the same
// length, and a race draws only on its own random numbers, so every result is the same to the last digit.

import { rateRaceSteps } from '../sim/rating.js';
import { decidedOnce } from '../game/replay.js';

/** @typedef {import('../sim/race.js').Race} Race */
/** @typedef {{ modal: (html: string) => HTMLElement, closeModal: () => void }} Modals the part of the app used here */

/** how long the race is run on before the page has a turn (ms: only the bar moves meanwhile, and on a slow phone turns every
 * 8 or 16 ms made it half as long again), and how long between two moves of the bar */
const SLICE = 40, MOVE = 250;

/** the page's turn: whatever is waiting (a frame, a tap), without the 4 ms and more a timer waits */
const breathe = () => new Promise((/** @type {(v?: unknown) => void} */ go) => {
  const c = new MessageChannel();
  c.port1.onmessage = () => { c.port1.close(); go(); };
  c.port2.postMessage(0);
});

/** the card on the screen: a frame drawn with it (or a moment gone, where none are: a page put away) */
const shown = () => new Promise((/** @type {(v?: unknown) => void} */ go) => {
  setTimeout(go, 60);
  globalThis.requestAnimationFrame?.(() => { void breathe().then(go); });
});

/** how much of a race is run: its runners' way along it, on average @param {Race} race */
export function runShare(race) {
  let s = 0;
  for (const r of race.runners) s += r.done ? 1 : Math.max(0, Math.min(1, r.s / race.D));
  return race.done ? 1 : s / Math.max(1, race.runners.length);
}

/**
 * Races run to their ends one after another, dt seconds a step. Nothing else can be pressed meanwhile (the card is
 * locked, as when a save is being mended: Back and Escape leave it be), so what follows finds the page as it was.
 * @template {Race} R @param {Modals} app @param {(() => R | null)[]} races each made when its turn comes (null: none to run)
 * @param {number} dt @param {(race: R, i: number) => void | Promise<void>} [each] after each is run
 * @param {() => void} [note] after every step
 */
export async function runOutAll(app, races, dt, each, note) {
  await behind(app, 'Running the race', async (bar) => {
    for (let i = 0; i < races.length; i++) {
      const race = races[i]();
      if (!race) continue;
      await inSlices(race.endSteps(dt), () => { bar((i + runShare(race)) / races.length); }, note);
      await each?.(race, i);
    }
  });
}
/** A step at a time to its end, the page given its turns. @template T @param {Generator<unknown, T>} g
 * @param {(at: any, end: boolean) => void} moved the bar put right, every so often (told what the last step gave) and at the end @param {() => void} [note] after every step @returns {Promise<T>} */
async function inSlices(g, moved, note) {
  for (let at = -Infinity; ;) {
    const t0 = performance.now();
    /** @type {IteratorResult<unknown, T>} */ let r;
    while (!(r = g.next()).done) { note?.(); if (performance.now() - t0 >= SLICE) break; }
    if (r.done || t0 - at > MOVE) { at = t0; moved(r.value, !!r.done); }
    if (r.done) return r.value;
    await breathe();
  }
}
/**
 * Work of the game's own that is mostly nothing and now and then races to be run: at once if it's short, else behind the
 * card, the page given its turns. Then `then`, at once too if it was. @template T, A @param {Modals} app @param {string} title
 * @param {Generator<A, T>} g @param {(at: A) => number} share how much of it is done, 0 to 1, by what the last step gave @param {(v: T, waited: boolean) => void} then
 */
export function runSteps(app, title, g, share, then) {
  const t0 = performance.now();
  let r = g.next();
  while (!r.done && performance.now() - t0 < SLICE) r = g.next();
  if (r.done) { then(r.value, false); return; }
  void behind(app, title, (bar) => inSlices(g, (at, end) => { bar(end ? 1 : share(at)); })).then((v) => { then(v, true); });
}
/** The card up while `work` is done, locked. @template T @param {Modals} app @param {string} title
 * @param {(bar: (share: number) => void) => Promise<T>} work @returns {Promise<T>} */
async function behind(app, title, work) {
  const m = app.modal(`<h3>${title}</h3><div class="meter"><div class="bar"><i></i></div></div>`);
  const bar = /** @type {HTMLElement} */ (m.querySelector('i')), card = /** @type {HTMLElement} */ (m.firstElementChild);
  const keys = (/** @type {Event} */ e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  m.dataset.lock = '1'; m.onclick = null; m.classList.add('running');
  card.tabIndex = -1; card.focus({ preventScroll: true });
  for (const k of ['keydown', 'keyup']) window.addEventListener(k, keys, true);
  try {
    await shown();
    return await work((share) => { bar.style.width = `${(share * 100).toFixed(1)}%`; });
  } finally {
    for (const k of ['keydown', 'keyup']) window.removeEventListener(k, keys, true);
    m.classList.remove('running'); delete m.dataset.lock; app.closeModal();
  }
}
/** What a race's results ask of it, made while its end is still on the screen, a few milliseconds a frame: its ratings, and the move
 * that decided it (with the page itself, one frame of a tenth of a second, over half of one on a slow computer).
 * @param {Race} race @param {import('../game/replay.js').Tape | null} [tape] @returns {(ms: number) => boolean} whether it is all made */
export function resultsAhead(race, tape = null) {
  const g = (function* () {
    if (!race._ratings && !race.cuts) { const rr = yield* rateRaceSteps(race); race._ratings ??= rr; }
    yield;
    if (tape) decidedOnce(tape);
  })();
  let over = false;
  return (ms) => {
    try { for (const t0 = performance.now(); !over && performance.now() - t0 < ms;) over = !!g.next().done; } catch (e) { over = true; console.warn('results', e); } // (as where they are shown: results.js)
    return over;
  };
}
/** its field's ratings, a slice at a time (the bar is full: a moment more of it), as its results will have them (a cut
 * race's have none) @param {Race} race */
async function rateIn(race) {
  if (!race.done || race._ratings || race.cuts) return;
  try {
    const g = rateRaceSteps(race);
    for (;;) {
      const t0 = performance.now();
      let r = g.next();
      while (!r.done && performance.now() - t0 < SLICE) r = g.next();
      if (r.done) { race._ratings = r.value; return; }
      await breathe();
    }
  } catch (e) { console.warn('ratings', e); } // (as where they are shown: results.js)
}
/** one race run to its end, and rated @param {Modals} app
 * @param {Race | (() => Race)} race or what makes it, once the card is up @param {number} [dt] @param {() => void} [note] after every step
 * @param {() => boolean} [ready] more of what its results need made, a piece a call, the card still up: false once it all is */
// eslint-disable-next-line max-params -- the last two are for a race on the screen
export const runOut = (app, race, dt = 0.25, note = undefined, ready = undefined) => runOutAll(app, [typeof race === 'function' ? race : () => race], dt, async (r) => {
  await rateIn(r);
  while (ready?.()) await breathe();
}, note);
