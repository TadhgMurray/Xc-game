// The menus by controller. Fetched the first time a pad is seen (js/main.js), and it runs only while one is plugged in.
// The stick or the pad moves the focus to the nearest thing that can be pressed that way, A presses it, B goes back,
// Start pauses. In a race the pads are the players' own (multi.js), and only Start is read here.

import { gamepads } from './screenFit.js';

/** @typedef {'up' | 'down' | 'left' | 'right'} Dir */
/** @typedef {{ left: number, right: number, top: number, bottom: number }} Box */

const WAIT = 400, EVERY = 120; // (held: how long until it repeats, and how often)
const GRACE = 500; // after a race's own controls give way to a card: a press meant for the race isn't one on the card
const PRESSABLE = 'button, a[href], summary, select, textarea, input:not([type=hidden]), [tabindex="0"]';
const FAR = 1e5; // (after everything else)

/** The nearest box that way, or -1. Left and right keep to the row while there's more of it. @param {Box} from @param {Box[]} boxes @param {Dir} dir */
export function nearest(from, boxes, dir) {
  const side = dir === 'left' || dir === 'right', back = dir === 'up' || dir === 'left';
  /** a box along the way and across it @param {Box} b */
  const turn = (b) => {
    const [a0, a1, c0, c1] = side ? [b.left, b.right, b.top, b.bottom] : [b.top, b.bottom, b.left, b.right];
    return back ? [-a1, -a0, c0, c1] : [a0, a1, c0, c1];
  };
  const [, f1, g0, g1] = turn(from);
  let best = -1, low = Infinity;
  boxes.forEach((b, i) => {
    const [a0, a1, c0, c1] = turn(b), off = Math.max(0, c0 - g1, g0 - c1);
    if (a0 < f1 - 6 || a1 <= f1 ) return;
    const n = Math.max(0, a0 - f1) + off * 2.5 + Math.abs(c0 + c1 - g0 - g1) * 0.05 + (side && off > 0 ? FAR : 0);
    if (n < low) { low = n; best = i; }
  });
  return best;
}

const $ = (/** @type {string} */ s) => /** @type {HTMLElement | null} */ (document.querySelector(s));
const shown = (/** @type {Element | null} */ el) => !!el && el.checkVisibility({ visibilityProperty: true });
/** the card over everything, if there is one */
function card() {
  const m = $('#modal');
  if (m?.hidden === false) return m;
  return [...document.querySelectorAll('.overlay')].reverse().find((o) => shown(o) && o.querySelector('button')) ?? null;
}
/** The pads belong to the players: a race is on, and no card is over it. */
export const racing = () => !!$('#scr-race.on') && !card();
/** @returns {HTMLElement[]} */
function targets() {
  const root = card() ?? document.body;
  return /** @type {HTMLElement[]} */ ([...root.querySelectorAll(PRESSABLE)])
    .filter((el) => !(/** @type {HTMLButtonElement} */ (el)).disabled && !el.closest('[inert]') && el.tabIndex >= 0 && shown(el) && el.getClientRects().length);
}

/** where the focus last was, for a page made again without it @type {{ box: Box, page: string } | null} */
let last = null;
const pageName = () => `${$('.screen.on')?.id} ${!!card()} ${$('.screen.on h2')?.textContent ?? ''}`;
/** @param {HTMLElement} el */
function focusOn(el) {
  document.documentElement.classList.add('pad');
  el.focus({ preventScroll: true });
  const r = el.getBoundingClientRect();
  if (!el.closest('.foot-bar') && (r.top < 80 || r.bottom > innerHeight - 130)) el.scrollIntoView({ block: 'center' });
  last = { box: el.getBoundingClientRect(), page: pageName() };
}
/** what has the focus, if it can be pressed */
function current() {
  const el = /** @type {HTMLElement | null} */ (document.activeElement);
  if (!el || el === document.body || !el.matches(PRESSABLE) || !shown(el)) return null;
  const over = card();
  return over && !over.contains(el) ? null : el;
}
/** Somewhere to start from: where it was if the page is the same one, else the page's main button. */
function settle() {
  const list = targets();
  if (!list.length) return;
  if (last?.page === pageName()) {
    const { box } = last, far = (/** @type {HTMLElement} */ el) => { const r = el.getBoundingClientRect(); return Math.hypot(r.left - box.left, r.top - box.top); };
    focusOn(list.reduce((a, b) => (far(b) < far(a) ? b : a)));
    return;
  }
  focusOn(list.find((el) => el.matches('.btn.go, .bib')) ?? list.find((el) => !/^\s*←/.test(el.textContent ?? '')) ?? list[0]);
}
/** a choice or a number, one on or one back @param {HTMLElement} el @param {number} by */
function change(el, by) {
  if (el instanceof HTMLSelectElement) {
    const i = el.selectedIndex + by;
    if (i < 0 || i >= el.options.length) return;
    el.selectedIndex = i;
  } else if (by > 0) (/** @type {HTMLInputElement} */ (el)).stepUp(); else (/** @type {HTMLInputElement} */ (el)).stepDown();
  for (const k of ['input', 'change']) el.dispatchEvent(new Event(k, { bubbles: true }));
}
const turns = (/** @type {HTMLElement} */ el) => el.matches('select, input[type=range], input[type=number]');
/** @param {Dir} dir */
function move(dir) {
  const at = current();
  if (!at) { settle(); return; }
  if (turns(at) && (dir === 'left' || dir === 'right')) { change(at, dir === 'right' ? 1 : -1); return; }
  const list = targets().filter((el) => el !== at), low = !!at.closest('.foot-bar');
  // (the bar at the foot is always in sight, over the page: it comes after everything else, and before the top)
  const boxes = list.map((el) => {
    const r = el.getBoundingClientRect(), foot = !!el.closest('.foot-bar');
    let d = 0; if (foot && !low) d = FAR; else if (low && !foot && dir !== 'up') d = -FAR; // (along the bar: not to what's passing under it)
    return { left: r.left, right: r.right, top: r.top + d, bottom: r.bottom + d };
  });
  const i = nearest(at.getBoundingClientRect(), boxes, dir), foot = dir === 'up' && !low ? list.find((el) => el.closest('.foot-bar')) : undefined;
  const to = list[i] ?? foot;
  if (to) focusOn(to);
}
function press() {
  const at = current();
  if (!at) settle();
  else if (at instanceof HTMLSelectElement) change(at, at.selectedIndex + 1 < at.options.length ? 1 : -at.selectedIndex);
  else if (!at.matches('textarea, input[type=text], input[type=number], input[type=range]')) at.click();
}
/** As the phone's Back button (popstate, js/main.js); a card is closed, and the title stays put. */
function back() {
  const m = $('#modal'), over = card();
  if (m?.hidden === false) { m.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
  if (over) { /** @type {HTMLElement | null} */ (over.querySelector('[data-o=resume]'))?.click(); return; }
  if (!$('#scr-title.on')) history.back();
}
/** Start: pause the race, or on with it. */
function start() {
  const go = /** @type {HTMLElement | null} */ (card()?.querySelector('[data-o=resume]') ?? (racing() ? $('#h-pause') : null));
  go?.click();
}

/** @param {Gamepad} gp */
function read(gp) {
  const { buttons, axes } = gp, b = (/** @type {number} */ k) => !!buttons.at(k)?.pressed, ax = (/** @type {number} */ k) => axes.at(k) ?? 0;
  return { up: b(12) || ax(1) < -0.5, down: b(13) || ax(1) > 0.5, left: b(14) || ax(0) < -0.5, right: b(15) || ax(0) > 0.5, a: b(0), b: b(1), start: b(9) };
}
/** @typedef {ReturnType<typeof read>} Read */
const DIRS = /** @type {Dir[]} */ (['up', 'down', 'left', 'right']);
/** each pad as it was @type {Map<number, Read>} */
const was = new Map();
let raf = 0, held = /** @type {Dir | null} */ (null), next = 0, quiet = 0, looked = 0;

/** @param {number} t */
function tick(t) {
  const pads = gamepads();
  raf = pads.length ? requestAnimationFrame(tick) : 0;
  if (!raf) { was.clear(); document.documentElement.classList.remove('pad'); return; }
  const on = racing();
  if (on) quiet = t + GRACE;
  /** @type {Dir | null} */ let dir = null, hit = '';
  for (const gp of /** @type {Gamepad[]} */ (pads)) {
    const now = read(gp), old = was.get(gp.index) ?? now; // (a pad just seen: what's down on it already isn't a press)
    was.set(gp.index, now);
    dir ??= DIRS.find((d) => now[d]) ?? null;
    for (const k of /** @type {const} */ (['a', 'b', 'start'])) if (now[k] && !old[k]) hit = k;
  }
  if (hit === 'start') start();
  if (on || t < quiet) { held = dir; next = t + WAIT; return; }
  if (dir !== held) { held = dir; next = t + WAIT; if (dir) move(dir); } else if (dir && t >= next) { next = t + EVERY; move(dir); }
  if (hit === 'a') press(); else if (hit === 'b') back();
  // (another page came up while the pad is what's being used: show where it is)
  if (t - looked > 250) { looked = t; if (document.documentElement.classList.contains('pad') && !current()) settle(); }
}
const wake = () => { raf ||= requestAnimationFrame(tick); };

/** From the first pad on. */
export function startPads() {
  window.addEventListener('gamepadconnected', wake);
  // (a hand on the mouse, the screen or the keys: the outline is the keyboard's again)
  for (const k of ['pointerdown', 'keydown']) window.addEventListener(k, (e) => { if (e.isTrusted) document.documentElement.classList.remove('pad'); }, true);
  wake();
}
