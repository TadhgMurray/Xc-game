// The training tour: a short guided first week, in the career hub and the team manager.
//
// Each step points at one real thing on the hub (a ring around it, the rest dimmed, a small card
// beside it) and ends with the player doing something: Next, or the thing itself (pick a focus,
// press Train). The overlay never blocks the page: clicks go through the dimmed area to the hub.
// The card is placed above, below or beside the target so it never covers it, and the page is
// scrolled to make room. Where it lives on the save, and when it starts: js/game/tutorial.js.

import { showPart } from './board.js';
import { esc } from '../util.js';
import * as G from '../game/tutorial.js';
import * as K from '../game/career.js';
import * as W from '../game/workouts.js';
import { FOCUS } from '../game/training.js';
import { $, $opt, $$ } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {'career' | 'manager'} Kind */
/** The career or the program: the tour keeps its place on it (js/game/tutorial.js).
 * @typedef {import('../game/career.js').Career | import('../game/manager.js').Dynasty} Save */
/** Elements to ring. @typedef {() => HTMLElement[]} Target */
/**
 * What a step shows. `at`: candidate targets, best first; the first that fits on screen with the card
 * is used. `action`: a selector; clicking a match on the page moves the tour on (no Next button).
 * @typedef {{ title: string, html: string, at: Target[], action?: string, hint?: string, last?: boolean }} Card
 */
/** A step: `make` gives null when there is nothing to show (the step is skipped). @typedef {{ id: string, make: (save: Save) => Card | null }} Step */
/** @typedef {{ key: string, steps: Step[], ready: () => boolean }} Tour */
/** @typedef {'below' | 'above' | 'right' | 'left' | 'dock-b' | 'dock-t'} Place */
/** @typedef {{ top: number, left: number, bottom: number, right: number, h: number, w: number }} Rect */
/** @typedef {{ w: number, h: number }} Size */
/**
 * The running tour. `scroll`: 'step' scrolls to a new step's target, 'soft' only if it's out of sight.
 * @typedef {{ app: App, save: Save, kind: Kind, saveFn: () => void, tour: Tour, root: HTMLElement, ring: HTMLElement,
 *   card: HTMLElement, shown: number, place: Place | null, size: Record<number, Size> | null, hold: number, raf: number,
 *   scroll: 'soft' | 'step' | false, st: Card | null, i: number }} Running
 */

// --- the steps ---------------------------------------------------------------------------------
/** @param {string} sel */
const inWeek = (sel) => $$(`#scr-page .week-card ${sel}`);
/** @param {string} sel @returns {Target} */
const one = (sel) => () => inWeek(sel).slice(0, 1);
const PLAY = ['train', 'train-to', 'race', 'sim', 't-race', 't-sim', 't-rest', 'watch'].map((a) => `[data-act="${a}"]`).join(', ');
// the buttons that play the week (Train, Race it, Simulate...)
const lastRow = () => $$('#scr-page .foot-b');
const playButtons = () => lastRow().flatMap((r) => $$('button', r));
const flash = () => $$('#flash');
const FOCUS_LABEL = /** @type {Record<string, { label: string } | undefined>} */ (FOCUS);

/** the career tour's step on the coach's plan (a program has no such step) @param {Save} c @returns {Card | null} */
function coachStep(c) {
  if (!('ath' in c)) return null;
  const cp = K.coachPlanFor(c) ?? W.coachWeek(c);
  const what = cp ? `<b>${esc(W.lc(FOCUS_LABEL[cp.focus]?.label ?? cp.focus))}, ${cp.miles} miles</b>` : 'this week';
  return {
    title: "The coach's plan",
    html: c.plan?.auto
      ? `Coach has you down for ${what}. If you change anything, it becomes your plan.`
      : `Coach would do ${what}. Tap <b>Coach's plan</b> to switch back.`,
    at: [() => inWeek('.tp-h'), one('[data-tr="auto"]')],
  };
}

/** @type {Step[]} */
const CAREER = [
  { id: 'fitness', make: () => ({
    title: 'Fitness and fatigue',
    html: 'Fitness builds over weeks. Fatigue comes from the last week or two and fades fast.',
    at: [() => inWeek('.meters .meter').slice(0, 3), () => inWeek('.meters .meter').slice(0, 2)],
  }) },
  { id: 'form', make: () => ({
    title: 'Form',
    html: 'Roughly how you\'d race once this week\'s plan is done. You want to be fit without carrying much fatigue.',
    at: [one('#formbox'), one('#formbox .fb-num')],
  }) },
  { id: 'coach', make: coachStep },
  { id: 'focus', make: () => ({
    title: 'Pick a focus', html: '<b>Pick a focus for the week.</b>', at: [one('.presets')],
    action: '[data-tr-preset]', hint: 'Tap a focus to go on',
  }) },
  { id: 'miles', make: () => ({
    title: 'Mileage',
    html: 'More miles build fitness but leave you more tired, and a big jump from one week to the next is how people get hurt. You can tap a day in bold to swap it.',
    at: [() => [...inWeek('.tp-miles'), ...$$('#risk')], one('.tp-miles')],
  }) },
  { id: 'train', make: () => {
    const train = $$('#scr-page .foot-bar [data-act="train"]').at(0);
    return {
      title: train ? 'Train the week' : 'Race week',
      html: train ? `Press <b>${esc(train.textContent.trim())}</b>.` : 'Race it or sim it.',
      at: [playButtons, lastRow], action: PLAY,
      hint: train ? 'Press the button to go on' : 'Race or simulate to go on',
    };
  } },
  { id: 'report', make: () => ($opt('#flash') ? {
    title: "The week's report",
    html: 'What you ran this week and what it did to your ratings.',
    at: [flash, () => $$('#flash > .log')],
  } : null) },
  { id: 'season', make: () => (inWeek('.splan').length ? {
    title: 'The season plan',
    html: 'The weeks count down to the race you\'re peaking for, marked ★. Use <b>Peak for…</b> to pick a different one.',
    at: [one('.splan'), one('.splan-h')], last: true,
  } : null) },
];

/** @returns {Card | null} */
function talksStep() {
  const talk = $$('#scr-page .week-card [data-talk]').at(0)?.closest('.decide');
  if (talk instanceof HTMLElement) {
    return {
      title: 'Team talk', html: 'Pick a talk to suit the team.',
      at: [() => [talk], () => $$('.dopts', talk), () => $$(':scope > .label, :scope > p', talk)],
    };
  }
  return inWeek('.splan').length ? {
    title: 'Peaking and team talks',
    html: 'Both groups are peaking for the ★ race, and you\'ll give a team talk before each championship.',
    at: [one('.splan'), one('.splan-h')],
  } : null;
}

/** @type {Step[]} */
const MANAGER = [
  { id: 'groups', make: () => {
    const other = inWeek('.grp-tabs button:not(.on)').at(0);
    return {
      title: 'Two training groups',
      html: `Each group gets a week of its own. <b>Tap ${esc(other ? other.textContent.split('·')[0].trim() : 'the other group')}.</b>`,
      at: [one('.grp-tabs')], action: '[data-grp]', hint: 'Tap a group to go on',
    };
  } },
  { id: 'buyin', make: () => {
    const rows = $$('#scr-page .hub [data-ath]');
    return rows.length ? {
      title: 'Personality and buy-in',
      html: 'Runners who have bought into your training get more out of it. Tap one to see how far they have, or to make them your project.',
      at: [() => rows.slice(0, 3), () => rows.slice(0, 1)],
    } : null;
  } },
  { id: 'talks', make: talksStep },
  { id: 'train', make: () => {
    const train = $$('#scr-page .foot-bar [data-act="train"]').length > 0;
    return {
      title: train ? 'Train the week' : 'Meet week',
      html: train ? 'Press <b>Train this week</b>.' : 'Coach it live or sim it.',
      at: [playButtons, lastRow], action: PLAY,
      hint: train ? 'Press the button to go on' : 'Coach or simulate to go on',
    };
  } },
  { id: 'report', make: () => ($opt('#flash') ? {
    title: "The week's report",
    html: 'How the week went. If someone is sore, give them an easier week next.',
    at: [flash, () => $$('#flash > .log'), () => $$('#flash h3')], last: true,
  } : null) },
];

/** @type {Record<Kind, Tour>} */
const TOURS = {
  career: { key: 'career-hub', steps: CAREER, ready: () => true },
  // the manager's tour lives on the This week tab
  manager: { key: 'mgr-hub', steps: MANAGER, ready: () => !!$opt('#tabs [data-tab="week"].on') },
};
export const STEP_COUNT = { career: CAREER.length, manager: MANAGER.length };

// --- the hooks ---------------------------------------------------------------------------------
// The "How training works" link, for the week card.
/** @param {Kind} kind */
export const link = (kind, t = 'How training works') => `<button type="button" class="tut-link" data-tut="${kind}">${t}</button>`;

/**
 * Call at the end of every hub render.
 * @param {App} app @param {Save} save the career or the program @param {Kind} kind @param {() => void} saveFn stores it
 */
export function onHub(app, save, kind, saveFn) {
  const b = $opt(`#scr-page [data-tut="${kind}"]`);
  if (b) b.onclick = (e) => { e.stopPropagation(); G.replay(save); saveFn(); show(app, save, kind, saveFn, true); };
  if (G.active(save)) show(app, save, kind, saveFn, false);
  else close();
}

// --- the overlay -------------------------------------------------------------------------------
/** @type {Running | null} */
let T = null;
const M = 8, GAP = 12, PAD = 6; // screen margin, gap to the target, ring padding
const reduced = () => 'matchMedia' in window && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** @param {App} app @param {Save} save @param {Kind} kind @param {() => void} saveFn @param {boolean} restart */
function show(app, save, kind, saveFn, restart) {
  if (T?.save !== save || T.kind !== kind) {
    close();
    const root = document.createElement('div');
    root.className = 'tut';
    root.innerHTML = '<div class="tut-ring" aria-hidden="true"></div><div class="tut-card" role="dialog" aria-modal="false" aria-labelledby="tut-t" tabindex="-1"></div>';
    document.body.appendChild(root);
    const [ring, card] = /** @type {HTMLElement[]} */ ([...root.children]);
    T = { app, save, kind, saveFn, tour: TOURS[kind], root, ring, card, shown: -1, place: null, size: null, hold: 0, raf: 0,
      scroll: false, st: null, i: 0 };
    card.addEventListener('click', onCard);
    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
  }
  Object.assign(T, { app, saveFn });
  if (restart) T.shown = -1;
  render();
}
function close() {
  if (!T) return;
  cancelAnimationFrame(T.raf);
  document.removeEventListener('click', onDocClick, true);
  document.removeEventListener('keydown', onKey);
  window.removeEventListener('resize', onResize);
  T.root.remove();
  T = null;
}
const onResize = () => { if (T) { T.size = null; T.place = null; T.scroll ||= 'soft'; } };

// whether the hub is on screen (not a race, the results or the menu)
/** @param {Running} t */
const atHub = (t) => t.app.pageKey === t.tour.key && $('#scr-page').classList.contains('on');
/** the step to show from `i` on, skipping steps with nothing to show @param {Running} t @param {number} i */
function stepFrom(t, i) {
  for (; i < t.tour.steps.length; i++) {
    const st = t.tour.steps[i].make(t.save);
    if (st && cands(st).length) return { st, i };
  }
  return null;
}
// Work out the current step and fill the card.
function render() {
  if (!T) return;
  if (!atHub(T)) { close(); return; } // picked up again on the next hub
  const n = T.tour.steps.length, at = G.stepOf(T.save, n);
  let i = at, st = null;
  if (T.tour.ready()) {
    const found = stepFrom(T, i);
    if (!found) { finish('done'); return; }
    ({ st, i } = found);
    if (i !== at) { G.setStep(T.save, i); T.saveFn(); }
  }
  T.st = st; T.i = i;
  if (st) fill(T, st, i, n);
  cancelAnimationFrame(T.raf);
  T.raf = requestAnimationFrame(frame);
}
/** @param {Running} t @param {Card} st @param {number} i @param {number} n */
function fill(t, st, i, n) {
  const act = st.action ? $$(st.action, $('#scr-page')).filter((b) => b.offsetParent) : [];
  const blocked = st.action && !act.some((b) => !(/** @type {HTMLButtonElement} */ (b).disabled)); // nothing to press: let Next through
  const kept = t.card.contains(document.activeElement); // keyboard users stay in the card
  const skip = st.last ? '<span></span>' : '<button type="button" class="btn small ghost" data-tut-x="skip">Skip tour</button>';
  const go = st.action && !blocked ? `<span class="tut-hint">${esc(st.hint ?? 'Do it to go on')}</span>`
    : `<button type="button" class="btn small dark" data-tut-x="next">${st.last ? 'Done' : 'Next'}</button>`;
  t.card.innerHTML = `<div class="tut-top"><span class="tut-n">Training tour, ${i + 1} of ${n}</span></div>
      <h4 id="tut-t">${esc(st.title)}</h4><p class="tut-p" aria-live="polite">${st.html}</p>
      <div class="tut-btns">${skip}${go}</div>`;
  t.size = null;
  t.scroll ||= 'soft'; // the hub was drawn again: scroll only if the target is out of sight
  const fresh = t.shown !== i;
  if (fresh) { t.shown = i; t.place = null; t.scroll = 'step'; }
  if (kept || fresh) ((kept ? $opt('[data-tut-x="next"]', t.card) : null) ?? t.card).focus({ preventScroll: true });
}
/** @param {'done' | 'skipped'} how */
function finish(how) {
  if (!T) return;
  const { save, saveFn, app } = T;
  G.finish(save, how); saveFn();
  close();
  if (how === 'skipped') app.toast('Tour off.', 2400);
}
function next() {
  if (!T) return;
  if (T.st?.last) { finish('done'); return; }
  G.setStep(T.save, T.i + 1); T.saveFn();
  render();
}
/** @param {MouseEvent} e */
function onCard(e) {
  const x = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-tut-x]'))?.dataset.tutX;
  if (x === 'skip') finish(T?.st?.last ? 'done' : 'skipped');
  if (x === 'next') next();
}
// The week played while the card still pointed at something else: the tour is of the first week, so it goes to the week's
// report, and it's over once that has been passed by too. (It used to stay, the page dimmed, for as long as it was ignored.)
/** @param {Partial<Element> | null} tgt */
function playedOn(tgt) {
  const b = /** @type {HTMLButtonElement | null | undefined} */ (tgt?.closest?.(PLAY));
  if (!T || !b || b.disabled || !playButtons().includes(b)) return false;
  const report = T.tour.steps.findIndex((x) => x.id === 'report');
  if (T.i >= report) finish('done');
  else { G.setStep(T.save, report); T.saveFn(); T.shown = -1; setTimeout(() => { if (T) render(); }, 0); }
  return true;
}
// Doing the thing (a focus, Train) moves the tour on. The hub's own click handler re-renders it.
/** @param {MouseEvent} e */
function onDocClick(e) {
  if (!T?.st || !T.root.isConnected) return;
  const tgt = /** @type {Partial<Element> | null} */ (e.target);
  if (T.st.action !== PLAY && playedOn(tgt)) return;
  if (!T.st.action) return;
  const b = /** @type {HTMLButtonElement | null | undefined} */ (tgt?.closest?.(T.st.action));
  if (!b || b.disabled || !$('#scr-page').contains(b)) return;
  G.setStep(T.save, T.i + 1); T.saveFn();
  T.shown = -1;
  setTimeout(() => { if (T) render(); }, 0); // in case the click didn't re-render the hub
}
/** @param {KeyboardEvent} e */
function onKey(e) {
  if (e.key !== 'Escape' || !T || T.root.hidden || !$('#modal').hidden) return;
  finish('skipped');
}

// --- placing the ring and the card -------------------------------------------------------------
/** @param {HTMLElement} el */
const vis = (el) => el.isConnected && el.getClientRects().length > 0;
/** @param {Card} st */
const cands = (st) => {
  const all = st.at.map((f) => f()), seen = () => all.map((els) => els.filter(vis)).filter((els) => els.length), now = seen();
  if (now.length) return now;
  // (it may be under another tab of the coach's page, on a phone)
  const el = all.flat().find((x) => x.isConnected && x.closest('[data-part].off'));
  if (el) showPart(el);
  return el ? seen() : now;
};
/** @param {HTMLElement[]} els @returns {Rect} */
function union(els) {
  let t = Infinity, l = Infinity, b = -Infinity, r = -Infinity;
  for (const el of els) {
    const q = el.getBoundingClientRect();
    t = Math.min(t, q.top); l = Math.min(l, q.left); b = Math.max(b, q.bottom); r = Math.max(r, q.right);
  }
  return { top: t - PAD, left: l - PAD, bottom: b + PAD, right: r + PAD, h: b - t + 2 * PAD, w: r - l + 2 * PAD };
}
// the card's size at a given width (cached until the content or the window changes)
/** @param {Running} t @param {number} w @returns {Size} */
function cardSize(t, w) {
  t.size ??= {};
  if (!(w in t.size)) { t.card.style.width = w + 'px'; t.size[w] = { w, h: t.card.offsetHeight }; }
  return t.size[w];
}

function frame() {
  if (!T) return;
  T.raf = requestAnimationFrame(frame);
  // the hub has gone (another screen, or the menu): stop, and pick up again on the next hub
  if (!atHub(T)) { close(); return; }
  if (!T.st && T.tour.ready()) { render(); return; }
  const hide = !T.st || !T.tour.ready() || !$('#modal').hidden;
  T.root.hidden = hide;
  if (!T.st || hide) return;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const wide = vh < 520 && vw > vh; // a phone held sideways: a wider, shorter card
  const main = cardSize(T, Math.min(wide ? 560 : 380, vw - 2 * M));
  const list = cands(T.st);
  if (!list.length) { T.root.hidden = true; return; }
  // the best target that fits on screen with the card above or below it
  const els = list.find((c) => union(c).h + GAP + main.h + 2 * M <= vh) ?? list[list.length - 1];
  const R = els[0].closest('.foot-bar') ? union(els) : scrollTo(T, union(els), main, vh); // (the bar doesn't scroll)
  place(T, R, main, vw, vh);
}
/** Scroll the page to make room for the target and the card; where the target is then. @param {Running} t @param {Rect} R @param {Size} main @param {number} vh */
function scrollTo(t, R, main, vh) {
  const inSight = R.top >= M && R.bottom <= vh - M && (vh - M - R.bottom - GAP >= main.h || R.top - GAP - M >= main.h);
  if (t.scroll === 'soft' && inSight) t.scroll = false;
  if (!t.scroll) return R;
  t.scroll = false;
  t.place = null;
  const page = $('#scr-page'), H = R.h + GAP + main.h;
  const want = H + 2 * M <= vh ? Math.max(M, (vh - H) / 2) : M; // the target's top, with the card under it
  const max = page.scrollHeight - page.clientHeight;
  const to = Math.max(0, Math.min(max, page.scrollTop + R.top - want));
  if (Math.abs(to - page.scrollTop) <= 2) return R;
  const dy = to - page.scrollTop;
  page.scrollTo({ top: to, behavior: reduced() ? 'auto' : 'smooth' });
  t.hold = performance.now() + (reduced() ? 0 : 700);
  return { ...R, top: R.top - dy, bottom: R.bottom - dy };
}

/** @param {Running} t @param {Rect} R @param {Size} main @param {number} vw @param {number} vh */
function placeFor(t, R, main, vw, vh) {
  const below = vh - M - R.bottom - GAP, above = R.top - GAP - M, right = vw - M - R.right - GAP, left = R.left - GAP - M;
  const sideW = Math.min(360, Math.max(right, left));
  /** @param {Place} p */
  const fits = (p) => {
    if (p === 'below') return below >= main.h;
    if (p === 'above') return above >= main.h;
    return sideW >= 240 && cardSize(t, Math.floor(sideW)).h <= vh - 2 * M && (p === 'right' ? right : left) >= sideW;
  };
  // keep the side the card is on while it still fits (and while the page scrolls to the step)
  if (!t.place || (performance.now() > t.hold && !fits(t.place))) {
    t.place = /** @type {Place[]} */ (['below', 'above', 'right', 'left']).find(fits) ?? (below >= above ? 'dock-b' : 'dock-t');
  }
  return { p: t.place, sideW };
}

/** @param {Running} t @param {Rect} R @param {Size} main @param {number} vw @param {number} vh */
function place(t, R, main, vw, vh) {
  const { p, sideW } = placeFor(t, R, main, vw, vh);
  const ring = { ...R }, side = p === 'right' || p === 'left', size = side ? cardSize(t, Math.floor(sideW)) : main;
  let x = clampN((R.left + R.right) / 2 - size.w / 2, M, vw - M - size.w), y = M;
  if (side) {
    x = p === 'right' ? R.right + GAP : R.left - GAP - size.w;
    y = clampN(R.top, M, vh - M - size.h);
  } else if (p === 'below') y = clampN(R.bottom + GAP, M, vh - M - size.h);
  else if (p === 'above') y = clampN(R.top - GAP - size.h, M, vh - M - size.h);
  // too tall to show whole: the card sits at one edge and the ring stops short of it
  else if (p === 'dock-b') { y = vh - M - size.h; ring.bottom = Math.min(ring.bottom, y - GAP); }
  else ring.top = Math.max(ring.top, y + size.h + GAP);
  if (p === 'below' && y < R.bottom + GAP) ring.bottom = Math.min(ring.bottom, y - GAP); // mid-scroll
  if (p === 'above' && y + size.h > R.top - GAP) ring.top = Math.max(ring.top, y + size.h + GAP);
  ring.top = Math.max(ring.top, 2); ring.bottom = Math.min(ring.bottom, vh - 2);
  ring.left = Math.max(ring.left, 2); ring.right = Math.min(ring.right, vw - 2);
  const rs = t.ring.style, cs = t.card.style;
  rs.transform = `translate(${ring.left}px, ${ring.top}px)`;
  rs.width = Math.max(0, ring.right - ring.left) + 'px'; rs.height = Math.max(0, ring.bottom - ring.top) + 'px';
  cs.width = size.w + 'px';
  cs.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  t.card.dataset.place = p;
  // the little arrow points at the middle of the target
  const ax = p === 'below' || p === 'above' ? clampN((R.left + R.right) / 2 - x, 18, size.w - 18)
    : clampN((R.top + R.bottom) / 2 - y, 18, size.h - 18);
  cs.setProperty('--ax', Math.round(ax) + 'px');
}
/** @param {number} v @param {number} lo @param {number} hi */
const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
