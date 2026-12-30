// Boot, title screen with a live attract-mode race, and simple screen routing.

import { seen } from './ui/errorLog.js';
import { keepPresses } from './ui/press.js';
import { music } from './music/index.js';
import { $, $$, esc, RNG, store, clamp } from './util.js';
import { hasSave, readIndex, byRecent, isSlotKey } from './game/slots.js';

/**
 * A screen's code failed to load: after a new version goes up, a page from before can ask for a
 * file that has gone. Load the page afresh, once a minute at most; otherwise just log it.
 * @param {unknown} err
 */
function loadFailed(err) {
  console.error(err);
  const msg = String(/** @type {Error} */ (err)?.message ?? err);
  if (!/dynamically imported module|module script failed|Importing a module|error loading dynamically/i.test(msg)) return;
  const last = Number(sessionStorage.getItem('harrier.reloadAt') || 0);
  if (Date.now() - last < 60e3) return;
  sessionStorage.setItem('harrier.reloadAt', String(Date.now()));
  location.reload();
}

/** an element the page always has @param {string} sel */
const el = (sel) => /** @type {HTMLElement} */ ($(sel));
/** @type {Promise<typeof import('./ui/profile.js')> | null} */
let profP = null;
const loadProfile = () => (profP ??= import('./ui/profile.js'));

const app = {
  loadFailed,
  /** @type {string | null} */ pageKey: null,
  /** @type {ReturnType<typeof setTimeout> | undefined} */ tt: undefined,
  /** @param {string} name */
  show(name) {
    if (name !== 'page') seen(name);
    for (const s of $$('.screen')) s.classList.toggle('on', s.id === 'scr-' + name);
    // a step in the browser's history once off the title, so the phone's Back button comes to the game (see popstate)
    if (name !== 'title' && !history.state?.harrier) { try { history.pushState({ harrier: 1 }, ''); } catch { /* sandboxed */ } }
    if (name !== 'title') attract.stop();
  },
  // Render a page. Re-rendering the same view (same key) keeps the scroll position
  // and keyboard focus, so changing a setting doesn't throw you back to the top.
  // `keep`: the part of the page (a selector) that is to be the very elements it was, not made again.
  /** @param {string} html @param {string | null} [key] @param {string} [keep] */
  page(html, key = null, keep = '') {
    const p = el('#scr-page'), same = key != null && key === this.pageKey && p.classList.contains('on'),
      top = p.scrollTop;
    const fsel = same ? focusSelector(document.activeElement, p) : null;
    const foot = !!document.activeElement?.closest('#scr-page .foot-bar'); // (pressed there: the next page's own button is ready for the next press)
    const kept = same && keep ? p.querySelector(keep) : null;
    if (!kept || !pageAround(p, kept, html, keep)) p.innerHTML = html;
    if (!same) p.classList.remove('lk-trail', 'lk-track', 'lk-plain'); // (the last page's look: pageKit.js wear)
    this.pageKey = key; seen(key ?? p.querySelector('h1, h2')?.textContent ?? 'page');
    this.show('page');
    p.scrollTop = same ? top : 0;
    if (fsel) { try { /** @type {HTMLElement | null} */ (p.querySelector(fsel))?.focus({ preventScroll: true });
      } catch { /* selector from odd ids */ } }
    if (foot && !p.contains(document.activeElement)) /** @type {HTMLElement | null} */ (p.querySelector('.foot-bar .btn.go:not(:disabled)'))?.focus({ preventScroll: true });
  },
  home() {
    this.show('title'); renderMenu(); attract.start();
    import('./game/profiles.js').then((m) => m.setCareerOwner(null)).catch(() => {});
    loadProfile().then((m) => { m.autoSync(); }).catch(() => {});
    if (store.get('harrier.reportsWaiting')) import('./ui/report.js').then((m) => m.flushReports()).catch(() => {});
  },
  /** @param {string} html */
  modal(html) {
    const m = el('#modal'); m.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`;
      m.hidden = false;
    m.onclick = (e) => { if (e.target === m) app.closeModal(); };
    if (!m.contains(document.activeElement)) /** @type {HTMLElement | null} */ (m.querySelector('button, [href], input, select, textarea'))?.focus({ preventScroll: true });
    return m;
  },
  closeModal() { const m = el('#modal'); if (m.dataset.lock) return; m.hidden = true; m.innerHTML = ''; },
  /** @param {string} msg @param {number} [ms] */
  toast(msg, ms = 2600) {
    const t = el('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(this.tt); this.tt = setTimeout(() => (t.hidden = true), ms);
  },
};
/** @type {{ harrier?: typeof app }} */ (/** @type {unknown} */ (window)).harrier = app;

/**
 * The page made again around a part of it that stays where it is: taken out and put back, a list of courses had its every card styled
 * and laid out again. @param {HTMLElement} p @param {Element} kept @param {string} html @param {string} keep its selector @returns {boolean} false: it has no place in the new page
 */
function pageAround(p, kept, html, keep) {
  const t = document.createElement('template'); t.innerHTML = html;
  /** @type {[Element, Element][]} */ const up = []; // each of what it's in, and the new page's own
  /** @type {Element | null} */ let a = kept, b = t.content.querySelector(keep);
  for (; a && b && a.parentElement !== p; a = a.parentElement, b = b.parentElement) if (a.parentElement?.tagName !== b.parentElement?.tagName) return false; else if (a.parentElement && b.parentElement) up.push([a.parentElement, b.parentElement]);
  if (!a || b?.parentNode !== t.content) return false;
  let at = kept, was = /** @type {Element} */ (t.content.querySelector(keep));
  const around = (/** @type {Element} */ into, /** @type {ParentNode} */ from) => {
    for (const n of [...into.childNodes]) if (n !== at) n.remove();
    let past = false;
    for (const n of [...from.childNodes]) { if (n === was) past = true; else if (past) into.append(n); else at.before(n); }
  };
  for (const [now, next] of up) {
    around(now, next);
    for (const { name } of [...now.attributes]) if (!next.hasAttribute(name)) now.removeAttribute(name);
    for (const { name, value } of next.attributes) if (now.getAttribute(name) !== value) now.setAttribute(name, value);
    at = now; was = next;
  }
  around(p, t.content);
  return true;
}

/** a selector for the focused element, to focus it again after a re-render @param {Element | null} el @param {Element}
 * root */
function focusSelector(el, root) {
  if (!el || el === root || !root.contains(el)) return null;
  if (el.id) return '#' + CSS.escape(el.id);
  const at = [...el.attributes].find((a) => a.name.startsWith('data-'));
  const grp = el.closest('[data-k]')?.getAttribute('data-k'); // (two settings can have a choice of the same name)
  return at ? `${grp ? `[data-k="${CSS.escape(grp)}"] ` : ''}${el.tagName.toLowerCase()}[${at.name}="${CSS.escape(at.value)}"]` : null;
}

/** the save played last of a mode with save slots, for the Continue button's second line @param {string} key */
const lastSave = (key) => { const s = byRecent(readIndex(key))[0]; return s ? [s.name, s.more].filter(Boolean).join(', ') : ''; };
/** the saved games to go on with, most important first (career and coaching: the save played last, not the picker) */
const CONTINUE = [
  { has: () => hasSave('harrier.career'), k: 'careerLast', t: 'Continue career', sub: () => lastSave('harrier.career') },
  { has: () => hasSave('harrier.dynasty'), k: 'managerLast', t: 'Continue coaching', sub: () => lastSave('harrier.dynasty') },
  { has: () => !!store.get('harrier.coach'), k: 'coach', t: 'Continue (old coach save)' },
  { has: () => !!store.get('harrier.shared'), k: 'shared', t: 'Continue shared career' },
];
// 'manager' is the coach mode (a high school or college team; saved as harrier.dynasty). The
// older coach-your-own-runners mode ('coach', harrier.coach) is only there to finish a save.
const MENU = [
  ['career', 'Career', 'High school to the pros'], ['manager', 'Coach', 'High school or college'],
  ['quick', 'Quick race', 'Pick a course and go'], ['track', 'Track and field', 'Sprints, jumps and throws'],
  ['multi', 'Race friends', 'One screen or online'], ['creator', 'Course creator', 'Draw your own and race it'],
  ['atlas', 'Course atlas', 'Maps of every course'], ['records', 'Records', 'Your PRs and top 10s'],
];
const OLD_COACH = ['coach', 'Continue (old coach save)'];
/** a menu button @param {string} k @param {string} t @param {string} [sub] @param {string} [cls] */
const bib = (k, t, sub = '', cls = 'bib') =>
  `<button class="${cls}" data-go="${k}"><span class="lbl">${t}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</button>`;
function renderMenu() {
  const cont = CONTINUE.find((c) => c.has());
  loadProfile().then((m) => { try { el('#who').innerHTML = m.whoStrip(); } catch (e) { console.warn('profiles', e); } }).catch(() => {});
  // an old coach save that isn't the main "continue" still gets its own entry, after Coach
  const menu = store.get('harrier.coach') && cont?.k !== 'coach' ? [...MENU.slice(0, 2), OLD_COACH, ...MENU.slice(2)] : MENU;
  el('#menu').innerHTML = `
    ${cont ? bib(cont.k, cont.t, esc(cont.sub?.() ?? ''), 'bib cont') : ''}
    ${bib('daily', 'Race of the day', '&nbsp;', 'bib day')}
    ${menu.map(([k, t, sub]) => bib(k, t, sub)).join('\n    ')}
    ${(store.raw('harrier.past')?.length ?? 0) > 2 ? bib('past', 'Past careers', '', 'bib wide') : ''}
    <p class="foot-links"><button class="report-link" data-go="share">Share Harrier</button><button class="report-link" data-go="report">Report a problem</button></p>`;
  dailySub();
}
/** the race of the day's line on its button: how you did today and your days in a row (the course is a surprise until you open it) */
function dailySub() {
  import('./game/daily.js').then((D) => {
    const today = D.dayOf(), t = D.tryOn(today), run = D.streak(today), sub = $('#menu [data-go=daily] .sub');
    if (sub) sub.textContent = [t && D.tryText(t), run > 1 && `${run} days in a row`].filter(Boolean).join(', ');
  }).catch((e) => console.warn('race of the day', e));
}
/** Lazy-load side-effect UI modules once needed (pixel portraits and live league races). */
let extrasP = /** @type {Promise<unknown> | null} */ (null);
const loadExtras = () => (extrasP ??= Promise.all([import('./ui/look.js'), import('./ui/leagueLive.js')]).catch(() => {}));

/** Pages' code, asked for once and kept: a tap on one already here goes straight to it (even code that is here, import()
 * hands over some tasks later, and behind the title's race those were a third of a second on a slow phone).
 * @template T @param {() => Promise<T>} load @returns {() => Promise<T>} */
const kept = (load) => {
  /** @type {Promise<T> | null} */ let p = null;
  return () => (p ??= load().catch((/** @type {unknown} */ e) => { p = null; throw e; }));
};
const CODE = {
  quick: kept(() => import('./ui/quick.js')),
  atlas: kept(() => import('./ui/atlas.js')),
  creator: kept(() => import('./ui/creator.js')),
  multi: kept(() => import('./ui/lobby.js')),
  daily: kept(() => import('./ui/daily.js')),
  records: kept(() => import('./ui/records.js')),
  career: kept(() => loadExtras().then(() => import('./ui/career.js'))),
  manager: kept(() => loadExtras().then(() => import('./ui/manager.js'))),
};

/**
 * A save that won't open (damaged, or from a version this one can't read): said so, with a copy to keep and a way
 * to start again. It used to fail without a word, and as the same buttons start a new game, the mode was locked.
 * @param {string} key @param {string} what
 */
const saveBroke = (key, what) => (/** @type {unknown} */ err) => {
  const msg = String(/** @type {Error} */ (err)?.message ?? err);
  if (/dynamically imported module|module script failed|Importing a module|error loading dynamically/i.test(msg)) { loadFailed(err); return; }
  console.error(err);
  const m = app.modal(`<h3>Your ${what} won't open</h3><p>Something in the save is damaged. Keep a copy if you'd like to report it, then start again.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn" data-sb="copy">Download a copy</button><button class="btn dark" data-sb="del">Delete it and start again</button><button class="btn ghost" data-sb="no">Not now</button></div>`);
  m.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-sb]'), k = /** @type {HTMLElement | null} */ (b)?.dataset.sb;
    if (k === 'copy') {
      let raw = ''; try { raw = localStorage.getItem(key) ?? ''; } catch { /* none */ }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
      a.download = `${key.replace('harrier.', 'harrier-')}-save.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } else if (k === 'del') { store.del(key); app.closeModal(); app.toast('Deleted. Pick the mode again to start a new one.'); }
    else if (k === 'no') app.closeModal();
  });
};
/** each says when its page is up @type {Record<string, (a: typeof app) => unknown>} */
const GO = {
  quick: (a) => CODE.quick().then((m) => m.quickRace(a, { kind: 'xc' })).catch(loadFailed),
  track: (a) => CODE.quick().then((m) => m.quickRace(a, { kind: 'track', tf: true })).catch(loadFailed),
  daily: (a) => CODE.daily().then((m) => { const r = m.dailyReady(); return new Promise((ok) => { setTimeout(ok, 0); }).then(() => { m.dailyPage(a, r); }); }).catch(loadFailed),
  atlas: (a) => CODE.atlas().then((m) => m.atlas(a)).catch(loadFailed),
  creator: (a) => CODE.creator().then((m) => m.creatorHome(a)).catch(loadFailed),
  multi: (a) => CODE.multi().then((m) => m.multiEntry(a)).catch(loadFailed),
  career: (a) => CODE.career().then((m) => m.careerEntry(a)).catch(saveBroke('harrier.career', 'career')),
  past: (a) => import('./ui/pastCareers.js').then((m) => m.pastPage(a)).catch(loadFailed),
  careerLast: (a) => CODE.career().then((m) => m.continueCareer(a)).catch(saveBroke('harrier.career', 'career')),
  manager: (a) => CODE.manager().then((m) => m.managerEntry(a)).catch(saveBroke('harrier.dynasty', 'coaching save')),
  managerLast: (a) => CODE.manager().then((m) => m.continueDynasty(a)).catch(saveBroke('harrier.dynasty', 'coaching save')),
  // the old coach mode only goes on with a save; a new coach starts with a team
  coach: (a) => { if (!store.get('harrier.coach')) return GO.manager(a); return loadExtras().then(() => import('./ui/coach.js')).then((m) => m.coachEntry(a)).catch(saveBroke('harrier.coach', 'coaching save')); },
  music: (a) => import('./ui/musicPage.js').then((m) => m.musicPage(a)).catch(loadFailed),
  records: (a) => CODE.records().then((m) => m.recordsPage(a)).catch(loadFailed),
  shared: (a) => loadExtras().then(() => import('./ui/mpCareer.js')).then((m) => m.sharedEntry(a)).catch(loadFailed),
  share: () => { const b = $('#menu [data-go=share]'); void import('./ui/share.js').then((m) => m.shareGame(/** @type {HTMLElement} */ (b))).catch(loadFailed); },
  report: () => import('./ui/report.js').then((m) => m.openReport({ screen: 'title', course: attract.race?.course.id })).catch(loadFailed),
};
// a save the browser refused (its storage for the game is full): told, at most every half minute
let saveFailAt = 0;
window.addEventListener('harrier:savefail', () => {
  if (Date.now() - saveFailAt < 30e3) return;
  saveFailAt = Date.now();
  app.toast('Couldn\'t save: the browser\'s storage for the game is full. Delete an old career or save from its page to make room.', 9000);
});
// A game saved by another tab of this browser: this tab's copy is out of date, and its next save would have undone the
// other tab's play. Its saves stop, and it reloads to carry on from the other tab's.
// (and the careers and coaching saves waiting in their slots, and the slots' index: slots.js)
const GAME_KEYS = new Set(['harrier.career', 'harrier.dynasty', 'harrier.coach', 'harrier.shared', 'harrier.teams']);
window.addEventListener('storage', (e) => {
  if (!e.key || !(GAME_KEYS.has(e.key) || isSlotKey(e.key))) return;
  if (el('#scr-title').classList.contains('on')) { renderMenu(); return; } // (nothing open: the menu's buttons brought up to date)
  store.frozen.add(e.key);
  if (el('#modal').dataset.lock) return;
  const m = app.modal('<h3>Saved in another tab</h3><p>This game was played on in another tab, so this tab is out of date. Reload to carry on from where the other tab got to.</p><div class="row" style="margin-top:12px"><button class="btn go" data-reload>Reload</button></div>');
  m.dataset.lock = '1'; m.onclick = null;
  /** @type {HTMLElement} */ (m.querySelector('[data-reload]')).onclick = () => location.reload();
});
// The browser's (or the phone's) Back button: back a screen in the game, not off the site. It does what the screen's own
// ← button does; in a race it pauses. Where a screen has no way back (a result to go on from), it stays put.
window.addEventListener('popstate', () => {
  if (/^#(own|course)=/.test(location.hash)) return; // (a course's link opened in this page: not a step back)
  const again = () => { try { history.pushState({ harrier: 1 }, ''); } catch { /* sandboxed */ } };
  const m = el('#modal');
  if (!m.hidden) { if (!m.dataset.lock) app.closeModal(); again(); return; }
  const on = $('.screen.on');
  if (!on || on.id === 'scr-title') { history.back(); return; } // (the title: Back goes on off the site)
  if (on.id === 'scr-race') {
    const p = /** @type {HTMLElement | null} */ (on.querySelector('#h-pause'));
    const out = /** @type {HTMLElement | null} */ (on.querySelector('.overlay [data-o=leave]'));
    if (out?.offsetParent && /^←/.test(out.textContent ?? '')) out.click(); // (back from the start sheet, nothing run)
    else if (p && p.textContent?.trim() === 'Pause') p.click();
    again(); return;
  }
  const back = [.../** @type {NodeListOf<HTMLElement>} */ (on.querySelectorAll('button, a'))]
    .find((b) => b.offsetParent && (b.dataset.ca === 'skip' || /^\s*←/.test(b.textContent ?? '')));
  back?.click();
  if (!el('#scr-title').classList.contains('on')) again();
});
// The menus by controller, from the first one seen
window.addEventListener('gamepadconnected', () => { import('./ui/padMenu.js').then((m) => m.startPads()).catch(() => {}); }, { once: true });
// Escape closes a dialog, as a click outside it does (a listener, not onkeydown: dialogs set their own)
el('#modal').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el('#modal').hidden && !el('#modal').dataset.lock) { e.stopPropagation(); app.closeModal(); } });
el('#mus-fab').addEventListener('click', () => GO.music(app));
el('#menu').addEventListener('click', (e) => {
  const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-go]'));
  const go = b?.dataset.go;
  if (!b || !go || !Object.hasOwn(GO, go) || b.getAttribute('aria-busy')) return;
  if (!b.classList.contains('bib')) { GO[go](app); return; }
  // (it stays down, and where its page takes longer than a moment the loading screen is up; the race behind the menu stands meanwhile: on a
  // slow phone it had half of the time the page was being made in)
  b.setAttribute('aria-busy', 'true'); attract.still = true;
  let up = false, here = () => { up = true; };
  loadCardJs().then((m) => { if (!up) here = m.waitCard($('.lbl', b)?.textContent ?? ''); }).catch(() => {});
  Promise.resolve(GO[go](app)).finally(() => { up = true; here(); attract.still = false; b.removeAttribute('aria-busy'); });
});
keepPresses();
// music: started by the first tap or key; back from signing in to Spotify, straight to the Music page
music.init().then((back) => { if (back) GO.music(app); }).catch((e) => console.warn('music', e));
// (on the game's own server: "a device has the game open", for the stats page's visitor counts)
import('./net/visit.js').then((m) => m.startVisits()).catch(() => {});
el('#who').addEventListener('click', (e) => {
  const b = /** @type {Element} */ (e.target).closest('button');
  if (b) { loadExtras(); loadProfile().then((m) => m.onWho(app, b, () => renderMenu())).catch(loadFailed); }
});

for (const ev of ['pointerover', 'pointerdown', 'focusin']) el('#menu').addEventListener(ev, (e) => { // (a hand on its way to it)
  const go = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-go]'))?.dataset.go ?? '', k = { careerLast: 'career', managerLast: 'manager', track: 'quick' }[go] ?? go;
  if (go === 'quick') CODE.quick().then((m) => m.headStart()).catch(() => {});
  else if (Object.hasOwn(CODE, k)) CODE[/** @type {keyof typeof CODE} */ (k)]().catch(() => {});
}, { passive: true });

const loadCardJs = kept(() => import('./ui/loadCard.js'));
/** the code of the page most likely asked for next, fetched once the title has its picture and nothing else to do (not
 * where the visitor's browser is saving data): after the tap it was over half the wait for the page on a phone */
function nextPage() {
  if (!el('#scr-title').classList.contains('on') || /** @type {any} */ (navigator).connection?.saveData) return;
  const k = CONTINUE.find((c) => c.has())?.k, get = () => {
    const race = () => CODE.quick().then((m) => m.raceCode().then(() => { if (!k && store.get('harrier.quick')) m.headStart(); })); // (a race's code too, after it: Quick race was dead to a press till it came; and where they last raced, its land)
    if (k === 'careerLast') CODE.career().then(race).catch(() => {});
    else if (k === 'managerLast') CODE.manager().then((m) => { m.readyAhead(); return race(); }).catch(() => {});
    else race().catch(() => {});
    void restOfCode();
  };
  const idle = globalThis.requestIdleCallback;
  if (typeof idle === 'function') idle(get, { timeout: 1000 }); else get();
}

/** then the other pages', one at a time with a rest between: each was fetched only once it was pressed, most of a second away */
async function restOfCode() {
  for (const get of [loadCardJs, ...Object.values(CODE)]) {
    await new Promise((ok) => { setTimeout(ok, 700); });
    if (!el('#scr-title').classList.contains('on')) return; // (off to a page: it has the line to itself; again when the title is next up)
    await get().catch(() => {});
  }
}

// --- attract mode: a real race, simulated live behind the menu --------------
/** @type {Record<import('./sim/types.js').DivKey, import('./sim/types.js').Tier>} */
const TIER_OF = { proM: 'pro', proW: 'pro', colM: 'college', colW: 'college', hsB: 'hs', hsG: 'hs' };
/** @type {import('./sim/types.js').DivKey[]} */
const DIV_KEYS = ['proM', 'proW', 'colM', 'colW', 'hsB', 'hsG'];
/** @typedef {import('./render/scene.js').Scene} Scene */
/** @typedef {import('./sim/race.js').Race} Race */
/** @type {Promise<{ Scene: typeof import('./render/scene.js').Scene, Race: typeof import('./sim/race.js').Race,
 *   makeField: typeof import('./game/fields.js').makeField, scoringFor: typeof import('./game/fields.js').scoringFor,
 *   COURSES: typeof import('./data/courses.js').COURSES, raceDistance: typeof import('./data/courses.js').raceDistance,
 *   wayAhead: typeof import('./sim/raceSteps.js').wayAhead }> | null} */
let attractModsP = null;
const loadAttractMods = () => (attractModsP ??= Promise.all([
  import('./render/scene.js'), import('./sim/race.js'), import('./game/fields.js'), import('./data/courses.js'), import('./sim/raceSteps.js'),
]).then(([s, r, f, c, w]) => ({
  Scene: s.Scene, Race: r.Race, makeField: f.makeField, scoringFor: f.scoringFor,
  COURSES: c.COURSES, raceDistance: c.raceDistance, wayAhead: w.wayAhead,
})));

const attract = {
  raf: 0, t0: 0, idx: Math.floor(Math.random() * 100), age: 0, fade: 0, cap: '', later: false, shown: false, still: false,
  /** @type {Scene | null} */ scene: null,
  /** @type {Race | null} */ race: null,
  /** @type {Generator<void, void> | null} the next race, made a piece at a time (nextSteps) */ pend: null,
  /** @type {Awaited<ReturnType<typeof loadAttractMods>> | null} */ mods: null,
  /** @type {ResizeObserver | null} */ ro: null,
  /** @type {HTMLCanvasElement | null} */ snap: null,
  /** @type {(() => void) | null} */ onResize: null,
  start() {
    if (this.raf) return;
    // Start importing attract modules immediately (async, non-blocking) so the title scene appears fast.
    const scene = this.scene;
    if (!scene || !this.mods) {
      if (this.later) return;
      this.later = true;
      loadAttractMods().then((mods) => {
        this.mods = mods;
        this.later = false;
        if (!el('#scr-title').classList.contains('on')) return; // gone from the title meanwhile
        // (only ever the side view: none of the megabytes of a venue's land and photo the behind view draws)
        this.scene = new mods.Scene(/** @type {HTMLCanvasElement} */ (el('#attract')), { noPrewarm: true, sideOnly: true });
        this.start();
      }).catch((e) => { this.later = false; console.error(e); });
      return;
    }
    // frame the race in the part of the screen the menu panel leaves showing, so nobody is cut
    // off at the waist; the panel's height changes with the screen and with what the menu holds
    const wrap = $('.title-wrap');
    const fit = () => {
      const h = wrap?.getBoundingClientRect().height ?? window.innerHeight * 0.3;
      // (beside a sidebar, css/home.css, nothing covers it. Told by where it starts, not by the sidebar's height: on a screen scaled to 125% or
      // so that is a fraction of a pixel under the window's, and the race was squeezed into the top fifth)
      scene.insetBottom = el('#attract').getBoundingClientRect().left > 1 ? 0 : Math.min(window.innerHeight * 0.8, h + 6);
    };
    fit();
    if (!this.ro && wrap) { this.ro = new ResizeObserver(fit); this.ro.observe(wrap); }
    // (made a few milliseconds a frame by the loop: all at once it was a fifth of a second of a frozen menu)
    this.pend = this.nextSteps(scene);
    this.shown = false;
    let last = performance.now(), cost = 6, gap = 11.5; // (cost: what a picture takes to draw, ms)
    const coarse = matchMedia('(pointer: coarse)').matches;
    /** @param {number} now */
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      if (this.still) return;
      // Use a generous slice until the first frame is on screen; then drop back to 8 ms background building.
      const buildMs = this.shown ? 8 : 20;
      for (const t0 = performance.now(); this.pend && performance.now() - t0 < buildMs;) if (this.pend.next().done) this.pend = null;
      // At 30 pictures a second the land hopped 8 pixels or more at a time, and read as jitter: about 60 where a picture is quick
      // to draw, and 30 on a phone (to keep it cool behind the menu) or where it isn't. (Far apart, so it keeps to one of them:
      // now one and now the other was worse than either.)
      const slow = coarse || cost > (gap > 20 ? 8 : 11);
      gap = slow ? 1000 / 30 - 4 : 11.5;
      if (this.shown && now - last < gap) return;
      // a frame stamped before start() ran is not a step back
      const dt = clamp((now - last) / 1000, 0, 0.1); last = now;
      const t1 = performance.now();
      this.tick(scene, dt);
      if (this.shown) cost += (performance.now() - t1 - cost) * 0.02;
    };
    this.raf = requestAnimationFrame(loop);
    this.onResize = () => { fit(); scene.resize(); };
    window.addEventListener('resize', this.onResize);
  },
  /** @param {Scene} scene @param {number} dt */
  tick(scene, dt) {
    const race = this.race;
    if (!race || !scene.hasRace) return;
    // Before the first paint, warm multiple steps per frame (a call or two) so the live scene appears quickly.
    if (!this.shown) {
      let ok = false;
      for (const t0 = performance.now(); !(ok = scene.warmUp(8)) && performance.now() - t0 < 12;); // (short calls, as the last piece of one runs over)
      if (!ok) return;
    } else if (!scene.warmUp()) return;
    const simDt = dt * 1.5, n = Math.max(1, Math.ceil(simDt / 0.1));
    for (let i = 0; i < n && !race.done; i++) race.step(simDt / n);
    scene.timeScale = 1.5;
    scene.frame(dt);
    if (!this.shown) setTimeout(nextPage, 500);
    this.shown = true;
    this.fadeOut(scene.cv, dt);
    this.age += dt;
    if ((this.age > 24 || race.done) && !this.pend) this.pend = this.nextSteps(scene);
    const L = scene.follow;
    if (!L) return;
    const c = race.course, cap = `${c.name}, ${c.place}|${race.track.sectionAt(Math.max(0, L.s)).name}`;
    if (cap === this.cap) return;
    this.cap = cap;
    const [a, b] = cap.split('|');
    el('#attract-cap').innerHTML = `<span class="cap-c">${esc(a)}</span><span class="cap-s">${esc(b)}</span>`;
  },
  // a change of course is a cross-fade: the last picture of the old race is held over the
  // new one and fades out over about a second, instead of a hard cut to a new sky
  /** @param {HTMLCanvasElement} cv */
  hold(cv) {
    if (!this.race || !cv.width) return;
    const c = (this.snap ??= document.createElement('canvas'));
    c.width = cv.width; c.height = cv.height;
    c.getContext('2d')?.drawImage(cv, 0, 0);
    this.fade = 1;
  },
  /** @param {HTMLCanvasElement} cv @param {number} dt */
  fadeOut(cv, dt) {
    const x = cv.getContext('2d');
    if (!(this.fade > 0) || !this.snap || !x) return;
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = this.fade * this.fade * (3 - 2 * this.fade);
    x.drawImage(this.snap, 0, 0, cv.width, cv.height); x.restore();
    this.fade -= dt / 1.2;
  },
  /** the next race, a piece at a time (a generator: tick runs it a few milliseconds a frame), then on screen
   * @param {Scene} scene @returns {Generator<void, void>} */
  *nextSteps(scene) {
    if (!this.mods) return;
    const { Race, makeField, scoringFor, COURSES, raceDistance, wayAhead } = this.mods;
    const rng = new RNG(), course = COURSES[this.idx++ % COURSES.length];
    const divKey = rng.pick(DIV_KEYS), tier = TIER_OF[divKey];
    const first = !this.race;
    // fields.js infers its options from the defaults, so the optional ones need the cast
    const field = makeField(rng, /** @type {Parameters<typeof makeField>[1]} */ (/** @type {unknown} */ ({ divKey,
      nTeams: first ? 6 : (tier === 'pro' ? 10 : 12) })));
    const D = raceDistance(course, divKey);
    yield;
    yield* wayAhead(course, D, field.entrants.length); // (made with the race, they were a tenth of a second of a slow phone's page)
    const race = new Race({ course, divKey, distance: D, entrants: field.entrants, teams: field.teams,
      scoring: scoringFor(tier) });
    yield;
    // jump into the race at an interesting moment: the start of a named hill or a random point
    const tr = race.track;
    const hills = tr.sections.filter((s) => s.start > 300 && s.start < D - 600
      && tr.grade[Math.floor((s.start + s.end) / 2)] > 0.02);
    // the first race of a visit starts near the line, so the live title screen paints quickly
    let target = rng.range(60, 140);
    if (!first) target = hills.length && rng.chance(0.7) ? rng.pick(hills).start - 120 : rng.range(250, D * 0.8);
    while (race.order[0].s < target && !race.done) { race.step(0.5); yield; }
    this.hold(scene.cv);
    this.race = race; this.age = 0;
    scene.setRace(race);
    const pack = race.order.slice(0, 12);
    scene.follow = pack[Math.min(pack.length - 1, rng.int(0, 4))];
    scene.zoomTarget = scene.zoom = 1;
    scene.snapCamera();
  },
  stop() {
    cancelAnimationFrame(this.raf); this.raf = 0; this.pend = null;
    if (this.onResize) window.removeEventListener('resize', this.onResize);
    // let the scene go (its WebGL contexts and tens of MB of pictures stayed through every race and menu): made again
    // when the title comes back
    this.scene?.dispose(); this.scene = null;
  },
};

// hot-reload snapshot of saved games (the host may keep it across reloads)
const SAVES = ['shared', 'profiles', 'teams', 'career', 'dynasty', 'coach'];
/** @typedef {Record<string, unknown>} Saves */
/** @typedef {{ snapshot?: (fn: () => Saves) => void, ready?: (fn: (data?: Saves) => void) => void,
 *   data?: Saves }} Hot */
try {
  const hot = /** @type {{ claude?: { hot?: Hot } }} */ (/** @type {unknown} */ (window)).claude?.hot;
  // (with the careers and coaching saves waiting in their slots, as stored)
  const slotKeys = () => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && isSlotKey(k)) out.push(k); } } catch { /* none */ } return out; };
  hot?.snapshot?.(() => ({ ...Object.fromEntries(SAVES.map((k) => [k, store.get(`harrier.${k}`)])),
    slots: Object.fromEntries(slotKeys().map((k) => [k, store.raw(k)])) }));
  /** @param {Record<string, unknown>} [data] */
  const boot = (data = {}) => {
    for (const k of SAVES) if (data[k] && !store.get(`harrier.${k}`)) store.set(`harrier.${k}`, data[k]);
    const slots = /** @type {Record<string, unknown>} */ (data.slots ?? {});
    for (const [k, v] of Object.entries(slots)) if (isSlotKey(k) && typeof v === 'string' && store.raw(k) == null) store.setRaw(k, v);
    app.home();
    // a team career invitation: ?team=CODE
    const params = new URLSearchParams(location.search);
    const team = params.get('team');
    // from outside: a course's page (/courses/ID/: ?course=ID), or a shortcut (?go=career). Once: a reload is the menu again
    const course = params.get('course'), go = params.get('go') ?? '';
    if (course || go) { try { history.replaceState(history.state, '', location.pathname); } catch { /* sandboxed */ } }
    if (course) CODE.quick().then((m) => m.quickRace(app, { course })).catch(loadFailed); else if (Object.hasOwn(GO, go)) GO[go](app);
    if (team) import('./ui/teamCareer.js').then((m) => m.teamInvite(app, team)).catch((e) => console.error(e));
    let seat = false; try { seat = !!sessionStorage.getItem('harrier.seat'); } catch { /* no storage */ }
    if (seat && !team && !params.has('join')) import('./ui/lobby.js').then((m) => m.backToRace(app)).catch((e) => console.error(e));
    // the race someone shared (/api/r/ID: server/share.mjs). Once: a reload is the menu again
    const race = params.get('race');
    if (race) { try { history.replaceState(history.state, '', location.pathname); } catch { /* sandboxed */ } (params.has('report') ? import('./ui/report.js').then((m) => { m.openReport({ screen: 'shared race', link: race.slice(0, 20) }); }) : import('./ui/sharedRace.js').then((m) => m.sharedRace(app, race))).catch(loadFailed); }
    // a course somebody made (its whole self is after the #, which no server is sent: js/game/ownCode.js). Once, too; and a link opened in a page already here
    const own = () => { const h = location.hash, up = /^#course=([a-z0-9-]{3,24})$/.exec(h)?.[1]; if (!up && !h.startsWith('#own=')) return; try { history.replaceState(history.state, '', location.pathname); } catch { /* sandboxed */ } (up ? import('./ui/community.js').then((m) => m.coursePage(app, up)) : import('./ui/creator.js').then((m) => m.openShared(app, h))).catch(loadFailed); };
    // (or one that is up for everyone, by its id: ui/community.js)
    own(); window.addEventListener('hashchange', own);
    if (params.has('join')) import('./ui/lobby.js').then((m) => m.joinFromLink(app)).catch((e) => console.error(e));
  };
  if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
} catch (e) { console.error(e); app.home(); }
