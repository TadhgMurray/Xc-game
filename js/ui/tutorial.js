// The training tour: a short guided first week, in the career hub and the team manager.
//
// Each step points at one real thing on the hub (a ring around it, the rest dimmed, a small card
// beside it) and ends with the player doing something: Next, or the thing itself (pick a focus,
// press Train). The overlay never blocks the page: clicks go through the dimmed area to the hub.
// The card is placed above, below or beside the target so it never covers it, and the page is
// scrolled to make room. Where it lives on the save, and when it starts: js/game/tutorial.js.

import { $, $$, esc } from '../util.js';
import * as G from '../game/tutorial.js';
import * as K from '../game/career.js';
import * as W from '../game/workouts.js';
import { FOCUS } from '../game/training.js';

// --- the steps ---------------------------------------------------------------------------------
// A step's `make(save)` returns { title, html, at, action } or null when there is nothing to show
// (the step is then skipped). `at`: candidate targets, best first, each a function returning the
// elements to ring; the first that fits on screen with the card is used. `action`: a selector;
// clicking a match on the page moves the tour on (no Next button).
const inWeek = (sel) => $$(`#scr-page .week-card ${sel}`);
const one = (sel) => () => inWeek(sel).slice(0, 1);
const PLAY = '[data-act="train"], [data-act="train-to"], [data-act="race"], [data-act="sim"], [data-act="t-race"], [data-act="t-sim"], [data-act="t-rest"], [data-act="watch"]';
// the buttons that play the week (Train, Race it, Simulate...)
const playButtons = () => inWeek('.btn-row').slice(-1).flatMap((r) => $$('button', r));
const linesLike = (re) => $$('#flash .log p').filter((p) => re.test(p.textContent));

const CAREER = [
  { id: 'fitness', make: () => ({
    title: 'Fitness and fatigue',
    html: 'Fitness comes from weeks of steady miles: it rises slowly and fades slowly. Fatigue is the last week or two of work: it builds fast, and nearly half of it is gone a week later. Readiness is mostly the first minus the second.',
    at: [() => inWeek('.meters .meter').slice(0, 3), () => inWeek('.meters .meter').slice(0, 2)],
  }) },
  { id: 'form', make: () => ({
    title: 'Form',
    html: 'This is how race day would feel after the week you have planned. You want lots of fitness and little fatigue on the big days. Change the plan and it updates.',
    at: [one('#formbox'), one('#formbox .fb-num')],
  }) },
  { id: 'coach', make: (c) => {
    const cp = K.coachPlanFor(c) || W.coachWeek(c);
    const what = cp ? `<b>${esc(W.lc(FOCUS[cp.focus]?.label || cp.focus))}, ${cp.miles} miles</b>` : 'this week';
    return {
      title: "The coach's plan",
      html: c.plan?.auto
        ? `Your coach has written this week: ${what}, to suit this point in the season. Change anything and the week is yours; tap <b>Coach's plan</b> to hand it back.`
        : `You are writing your own weeks. Your coach would go for ${what}. Tap <b>Coach's plan</b> to hand the week back.`,
      at: [() => inWeek('.tp-h'), one('[data-tr="auto"]')],
    };
  } },
  { id: 'focus', make: () => ({
    title: 'Pick a focus',
    html: "A focus sets Tuesday's and Thursday's sessions and the long run. Base builds the engine, Threshold the pace you can hold, Hills your climbing, Speed your kick, and Recovery sheds fatigue. <b>Pick one for this week.</b>",
    at: [one('.presets')],
    action: '[data-tr-preset]',
    hint: 'Tap a focus to go on',
  }) },
  { id: 'miles', make: () => ({
    title: 'Mileage',
    html: 'The week\'s miles, spread over the days above (tap a bold day to swap its session). More miles build more fitness over the weeks but add fatigue now, and a sudden jump raises the injury risk shown below.',
    at: [() => [...inWeek('.tp-miles'), ...$$('#risk')], one('.tp-miles')],
  }) },
  { id: 'train', make: () => {
    const train = inWeek('[data-act="train"]')[0];
    return {
      title: train ? 'Train the week' : 'Race week',
      html: train
        ? `When the week looks right, press <b>${esc(train.textContent.trim())}</b>. The seven days are played out and you get a report on what they did.`
        : 'This week ends with a race. Race it or simulate it, and the week\'s training is done along the way. The report comes after.',
      at: [playButtons, () => inWeek('.btn-row').slice(-1)],
      action: PLAY,
      hint: train ? 'Press the button to go on' : 'Race or simulate to go on',
    };
  } },
  { id: 'report', make: () => ($('#flash') ? {
    title: "The week's report",
    html: 'How the key sessions went, which ratings went up and the session behind each, and how fitness and fatigue moved. Fitness moves a little each week toward what your training can support; fatigue follows the last week or two.',
    at: [() => $$('#flash'), () => [...linesLike(/^Training gains/), ...linesLike(/^Fitness \d/)], () => linesLike(/^Fitness \d/)],
  } : null) },
  { id: 'season', make: () => (inWeek('.splan').length ? {
    title: 'The season plan',
    html: 'The weeks count down to the race you peak for (★): base, build, sharpen, then a taper so you arrive fresh. <b>Peak for…</b> picks a different race. Replay this tour any time from <b>How training works</b>.',
    at: [one('.splan'), one('.splan-h')],
    last: true,
  } : null) },
];

const MANAGER = [
  { id: 'groups', make: () => {
    const other = inWeek('.grp-tabs button:not(.on)')[0];
    return {
      title: 'Two training groups',
      html: `The racing seven train as the varsity and everyone else as the JV, each on its own week. The plan editor below works the same for both. <b>Tap ${esc(other ? other.textContent.split('·')[0].trim() : 'the other group')} to see its week.</b>`,
      at: [one('.grp-tabs')],
      action: '[data-grp]',
      hint: 'Tap a group to go on',
    };
  } },
  { id: 'buyin', make: () => {
    const rows = $$('#scr-page .hub [data-ath]');
    if (!rows.length) return null;
    return {
      title: 'Personality and buy-in',
      html: 'Every runner has a personality, and the bar is their buy-in: bought-in runners get up to 15% more out of training. Racers lose it when left out of the seven, grinders when the miles drop. Tap a runner to make them your project.',
      at: [() => rows.slice(0, 3), () => rows.slice(0, 1)],
    };
  } },
  { id: 'talks', make: () => {
    const talk = $$('#scr-page .week-card [data-talk]')[0]?.closest('.decide');
    if (talk) return { title: 'Team talk', html: 'Before a championship you pick a team talk. It changes race-day form by personality: worriers like calm, racers like fired up, freshmen like no pressure.', at: [() => [talk], () => $$('.dopts', talk), () => $$(':scope > .label, :scope > p', talk)] };
    return inWeek('.splan').length ? {
      title: 'Peaking and team talks',
      html: 'Both groups build toward the championship you peak for (★). Before each championship a team talk appears up here: worriers like calm, racers like fired up, freshmen like no pressure.',
      at: [one('.splan'), one('.splan-h')],
    } : null;
  } },
  { id: 'train', make: () => {
    const train = inWeek('[data-act="train"]')[0];
    return {
      title: train ? 'Train the week' : 'Meet week',
      html: train
        ? 'Press <b>Train this week</b>. Everyone trains with their group, and each runner\'s load (easy, normal or push, on the Roster tab) scales their miles.'
        : 'This week ends with a meet. Coach it live or simulate it, and the week\'s training is done along the way.',
      at: [playButtons, () => inWeek('.btn-row').slice(-1)],
      action: PLAY,
      hint: train ? 'Press the button to go on' : 'Coach or simulate to go on',
    };
  } },
  { id: 'report', make: () => ($('#flash') ? {
    title: "The week's report",
    html: "The week in short: how each group's session went (Team workouts has every runner's reps), who is sore and who isn't bought in. Ease a sore runner's load and it settles. Replay this tour from <b>How training works</b>.",
    at: [() => $$('#flash'), () => $$('#flash .log p').slice(0, 3), () => $$('#flash h3')],
    last: true,
  } : null) },
];

const TOURS = {
  career: { key: 'career-hub', steps: CAREER, ready: () => true },
  // the manager's tour lives on the This week tab
  manager: { key: 'mgr-hub', steps: MANAGER, ready: () => !!$('#tabs [data-tab="week"].on') },
};
export const STEP_COUNT = { career: CAREER.length, manager: MANAGER.length };

// --- the hooks ---------------------------------------------------------------------------------
// The "How training works" link, for the week card.
export const link = (kind) => `<button type="button" class="tut-link" data-tut="${kind}">How training works</button>`;

// Call at the end of every hub render. `save`: the career or the programme; `saveFn` stores it.
export function onHub(app, save, kind, saveFn) {
  const b = $(`#scr-page [data-tut="${kind}"]`);
  if (b) b.onclick = (e) => { e.stopPropagation(); G.replay(save); saveFn(); show(app, save, kind, saveFn, true); };
  if (G.active(save)) show(app, save, kind, saveFn, false);
  else close();
}

// --- the overlay -------------------------------------------------------------------------------
let T = null; // the running tour
const M = 8, GAP = 12, PAD = 6; // screen margin, gap to the target, ring padding
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function show(app, save, kind, saveFn, restart) {
  if (!T || T.save !== save || T.kind !== kind) {
    close();
    const root = document.createElement('div');
    root.className = 'tut';
    root.innerHTML = '<div class="tut-ring" aria-hidden="true"></div><div class="tut-card" role="dialog" aria-modal="false" aria-labelledby="tut-t" tabindex="-1"></div>';
    document.body.appendChild(root);
    T = { app, save, kind, saveFn, tour: TOURS[kind], root, ring: root.firstChild, card: root.lastChild, shown: -1, place: null, size: null, hold: 0 };
    T.card.addEventListener('click', onCard);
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
const atHub = () => T.app.pageKey === T.tour.key && $('#scr-page').classList.contains('on');
// Work out the current step (skipping steps with nothing to show) and fill the card.
function render() {
  if (!T) return;
  if (!atHub()) return close(); // picked up again on the next hub
  const steps = T.tour.steps, n = steps.length;
  let i = G.stepOf(T.save, n), st = null;
  if (T.tour.ready()) {
    for (; i < n; i++) { st = steps[i].make(T.save); if (st && cands(st).length) break; st = null; }
    if (!st) return finish('done');
    if (i !== G.stepOf(T.save, n)) { G.setStep(T.save, i); T.saveFn(); }
  }
  T.st = st; T.i = i;
  if (st) {
    const act = st.action ? $$(st.action, $('#scr-page')).filter((b) => b.offsetParent) : [];
    const blocked = st.action && !act.some((b) => !b.disabled); // nothing to press: let Next through
    const kept = T.card.contains(document.activeElement); // keyboard users stay in the card
    T.card.innerHTML = `<div class="tut-top"><span class="tut-n">Training tour · ${i + 1} of ${n}</span></div>
      <h4 id="tut-t">${esc(st.title)}</h4><p class="tut-p" aria-live="polite">${st.html}</p>
      <div class="tut-btns">${st.last ? '<span></span>' : '<button type="button" class="btn small ghost" data-tut-x="skip">Skip tour</button>'}${st.action && !blocked ? `<span class="tut-hint">${esc(st.hint || 'Do it to go on')}</span>` : `<button type="button" class="btn small dark" data-tut-x="next">${st.last ? 'Done' : 'Next'}</button>`}</div>`;
    T.size = null;
    T.scroll ||= 'soft'; // the hub was drawn again: scroll only if the target is out of sight
    const fresh = T.shown !== i;
    if (fresh) { T.shown = i; T.place = null; T.scroll = 'step'; }
    if (kept || fresh) (kept && $('[data-tut-x="next"]', T.card) || T.card).focus({ preventScroll: true });
  }
  cancelAnimationFrame(T.raf);
  T.raf = requestAnimationFrame(frame);
}
function finish(how) {
  if (!T) return;
  const { save, saveFn, app } = T;
  G.finish(save, how); saveFn();
  close();
  if (how === 'skipped') app.toast('Tour off. "How training works" in the week card brings it back.', 3600);
}
function next() {
  if (!T) return;
  if (T.st?.last) return finish('done');
  G.setStep(T.save, T.i + 1); T.saveFn();
  render();
}
function onCard(e) {
  const x = e.target.closest('[data-tut-x]')?.dataset.tutX;
  if (x === 'skip') finish(T.st?.last ? 'done' : 'skipped');
  if (x === 'next') next();
}
// Doing the thing (a focus, Train) moves the tour on. The hub's own click handler re-renders it.
function onDocClick(e) {
  if (!T?.st?.action || !T.root.isConnected) return;
  const b = e.target.closest?.(T.st.action);
  if (!b || b.disabled || !$('#scr-page').contains(b)) return;
  G.setStep(T.save, T.i + 1); T.saveFn();
  T.shown = -1;
  setTimeout(() => T && render(), 0); // in case the click didn't re-render the hub
}
function onKey(e) {
  if (e.key !== 'Escape' || !T || T.root.hidden || !$('#modal').hidden) return;
  finish('skipped');
}

// --- placing the ring and the card -------------------------------------------------------------
const vis = (el) => el && el.isConnected && el.getClientRects().length > 0;
function cands(st) { return st.at.map((f) => (f() || []).filter(vis)).filter((els) => els.length); }
function union(els) {
  let t = Infinity, l = Infinity, b = -Infinity, r = -Infinity;
  for (const el of els) { const q = el.getBoundingClientRect(); t = Math.min(t, q.top); l = Math.min(l, q.left); b = Math.max(b, q.bottom); r = Math.max(r, q.right); }
  return { top: t - PAD, left: l - PAD, bottom: b + PAD, right: r + PAD, get h() { return this.bottom - this.top; }, get w() { return this.right - this.left; } };
}
// the card's size at a given width (cached until the content or the window changes)
function cardSize(w) {
  T.size ||= {};
  if (!T.size[w]) { T.card.style.width = w + 'px'; T.size[w] = { w, h: T.card.offsetHeight }; }
  return T.size[w];
}

function frame() {
  if (!T) return;
  T.raf = requestAnimationFrame(frame);
  const page = $('#scr-page');
  // the hub has gone (another screen, or the menu): stop, and pick up again on the next hub
  if (!atHub()) return close();
  if (!T.st && T.tour.ready()) return render();
  const hide = !T.st || !T.tour.ready() || !$('#modal').hidden;
  T.root.hidden = hide;
  if (hide) return;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const wide = vh < 520 && vw > vh; // a phone held sideways: a wider, shorter card
  const main = cardSize(Math.min(wide ? 560 : 380, vw - 2 * M));
  const list = cands(T.st);
  if (!list.length) { T.root.hidden = true; return; }
  // the best target that fits on screen with the card above or below it
  let els = list[list.length - 1];
  for (const c of list) { if (union(c).h + GAP + main.h + 2 * M <= vh) { els = c; break; } }
  let R = union(els);
  if (T.scroll === 'soft' && R.top >= M && R.bottom <= vh - M && (vh - M - R.bottom - GAP >= main.h || R.top - GAP - M >= main.h)) T.scroll = false;
  if (T.scroll) {
    T.scroll = false;
    const H = R.h + GAP + main.h;
    const want = H + 2 * M <= vh ? Math.max(M, (vh - H) / 2) : M; // the target's top, with the card under it
    const max = page.scrollHeight - page.clientHeight;
    const to = Math.max(0, Math.min(max, page.scrollTop + R.top - want));
    if (Math.abs(to - page.scrollTop) > 2) {
      const dy = to - page.scrollTop;
      page.scrollTo({ top: to, behavior: reduced() ? 'auto' : 'smooth' });
      R = { ...R, top: R.top - dy, bottom: R.bottom - dy, h: R.h, w: R.w };
      T.hold = performance.now() + (reduced() ? 0 : 700);
    }
    T.place = null;
  }
  place(R, main, vw, vh, wide);
}

function place(R, main, vw, vh, wide) {
  const below = vh - M - R.bottom - GAP, above = R.top - GAP - M;
  const sideW = Math.min(360, Math.max(vw - M - R.right - GAP, R.left - GAP - M));
  const fits = (p) => (p === 'below' ? below >= main.h : p === 'above' ? above >= main.h : sideW >= 240 && cardSize(Math.floor(sideW)).h <= vh - 2 * M && (p === 'right' ? vw - M - R.right - GAP : R.left - GAP - M) >= sideW);
  // keep the side the card is on while it still fits (and while the page scrolls to the step)
  if (!T.place || (performance.now() > T.hold && !fits(T.place))) T.place = ['below', 'above', 'right', 'left'].find(fits) || (below >= above ? 'dock-b' : 'dock-t');
  const p = T.place;
  let ring = { ...R }, x, y, size = main;
  if (p === 'right' || p === 'left') {
    size = cardSize(Math.floor(sideW));
    x = p === 'right' ? R.right + GAP : R.left - GAP - size.w;
    y = clampN(R.top, M, vh - M - size.h);
  } else {
    x = clampN((R.left + R.right) / 2 - size.w / 2, M, vw - M - size.w);
    if (p === 'below') y = clampN(R.bottom + GAP, M, vh - M - size.h);
    else if (p === 'above') y = clampN(R.top - GAP - size.h, M, vh - M - size.h);
    // too tall to show whole: the card sits at one edge and the ring stops short of it
    else if (p === 'dock-b') { y = vh - M - size.h; ring.bottom = Math.min(ring.bottom, y - GAP); }
    else { y = M; ring.top = Math.max(ring.top, y + size.h + GAP); }
  }
  if (p === 'below' && y < R.bottom + GAP) ring.bottom = Math.min(ring.bottom, y - GAP); // mid-scroll
  if (p === 'above' && y + size.h > R.top - GAP) ring.top = Math.max(ring.top, y + size.h + GAP);
  ring.top = Math.max(ring.top, 2); ring.bottom = Math.min(ring.bottom, vh - 2);
  ring.left = Math.max(ring.left, 2); ring.right = Math.min(ring.right, vw - 2);
  const rs = T.ring.style, cs = T.card.style;
  rs.transform = `translate(${ring.left}px, ${ring.top}px)`;
  rs.width = Math.max(0, ring.right - ring.left) + 'px'; rs.height = Math.max(0, ring.bottom - ring.top) + 'px';
  cs.width = size.w + 'px';
  cs.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  T.card.dataset.place = p;
  // the little arrow points at the middle of the target
  const ax = p === 'below' || p === 'above' ? clampN((R.left + R.right) / 2 - x, 18, size.w - 18) : clampN((R.top + R.bottom) / 2 - y, 18, size.h - 18);
  cs.setProperty('--ax', Math.round(ax) + 'px');
}
const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
