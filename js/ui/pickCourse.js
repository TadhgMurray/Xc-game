// The page a course (or a stadium) is picked on: a search, the regions with their courses, and on a computer the map of
// the one pointed at beside them. The atlas has the same list (atlas.js).

import { esc } from '../util.js';
import { raceDistance } from '../data/courses.js';
import { ownCourses } from '../game/ownStore.js';
import { $, $opt, courseOf } from './screenTypes.js';
import { bandPage, onPage } from './pageKit.js';
import { courseFolds, foldsHtml, foldsOf } from './courseFold.js';
import { findBox } from './courseFind.js';
import { lend } from '../game/ownStore.js';
import { whereIs } from '../game/ownLooks.js';
import { courseInside, courseRow, paintCourseThumbs, rateLater, trackInside } from './quick.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Course} Course */
/** @typedef {import('./screenTypes.js').DivKey} DivKey */

/** a stadium on one line of the list @param {Course} c */
const trackRow = (c) => `<button class="c-row" data-track="${c.id}"><span><b>${esc(c.name)}</b><small>${esc(c.place)}</small></span><i>${c.indoor ? `${c.lap} m` : ''}</i></button>`;

/** the search and the regions, all shut @param {boolean} trk */
export const listHtml = (trk) => `${trk ? '' : `<div class="pl c-find">${findBox('c-find')}<span id="c-found" class="c-found" role="status"></span></div>`}${foldsHtml(foldsOf(trk, trk ? [] : ownCourses()), trk ? 'track' : 'course')}`;
/**
 * The list at work, the region of the one picked open.
 * @param {HTMLElement} root @param {{ trk?: boolean, sel: () => string, div: DivKey, all?: boolean }} o all: everyone's courses are looked through too
 */
export function courseList(root, { trk = false, sel, div, all = false }) {
  const rows = foldsOf(trk, trk ? [] : ownCourses()), at = rows.find((f) => f.list.some((c) => c.id === sel()));
  // (those in sight, and those coming up, are rated first: a region of forty all at once held the page up)
  const near = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es, o) => { for (const e of es) if (e.isIntersecting) { o.unobserve(e.target); rateLater(/** @type {HTMLElement} */ (e.target)); } }, { root: $('#scr-page'), rootMargin: '300px' }) : null;
  const shown = () => { for (const el of root.querySelectorAll('i[data-crate]:empty')) if (near) near.observe(el); else rateLater(/** @type {HTMLElement} */ (el)); };
  const list = courseFolds(root, { folds: rows, open: new Set(at ? [at.k] : []), sel, shown, card: (c) => (trk ? trackRow(c) : courseRow(c, div)) });
  let find = '', wait = 0;
  shown();
  /** those of everyone's courses with it in their name, under the game's own: a moment after the typing stops */
  const everyones = () => {
    clearTimeout(wait);
    const box = $opt('#q-shared', root), q = find.trim();
    if (!all || !box) return;
    if (q.length < 2) { box.hidden = true; return; }
    wait = window.setTimeout(async () => {
      const { courses } = await import('../net/courses.js'), { rows: L } = await courses({ sort: 'popular', len: '', q, page: 0 }), had = new Set(ownCourses().map((c) => c.id));
      if (find.trim() !== q || !box.isConnected) return;
      const some = L.slice(0, 6).map((x) => ({ c: lend(x.doc), by: x.by, where: whereIs(x.doc) })).filter((x) => !had.has(x.c.id));
      box.hidden = !some.length;
      box.innerHTML = some.length ? `<h3 class="c-by">Everyone’s courses</h3>${some.map((x) => courseRow(x.c, div, `${x.where}, by ${x.by}`)).join('')}` : '';
      $opt(`[data-course="${sel()}"]`, box)?.classList.add('on');
      const say = $opt('#c-found', root);
      if (some.length && say && /^No course/.test(say.textContent ?? '')) say.textContent = '';
      shown();
    }, 250);
  };
  return {
    mark: list.mark,
    /** a press on it: true if it was the list's own @param {HTMLElement} b */
    press(b) {
      if (b.dataset.fold) list.toggle(b.dataset.fold); else if (b.dataset.more) list.more(b.dataset.more); else return false;
      return true;
    },
    /** @param {HTMLInputElement} t */
    input(t) { if (t.id === 'c-find') { list.sift(find = t.value); everyones(); } },
    /** Enter in the search takes the first course found @param {KeyboardEvent} e @param {HTMLElement} t */
    key(e, t) {
      if (e.key !== 'Enter' || t.id !== 'c-find' || !find.trim()) return;
      e.preventDefault();
      /** @type {HTMLElement | null} */ (root.querySelector('#q-found .c-row') ?? root.querySelector('#q-shared:not([hidden]) .c-row'))?.click();
    },
  };
}

/**
 * @param {App} app
 * @param {{ trk: boolean, sel: string, div: DivKey, back: string, look?: import('./pageKit.js').Look, onPick: (id?: string) => void }} o onPick: with none, they went back
 */
export function pickCourse(app, { trk, sel, div, back, look, onPick }) {
  bandPage(app, {
    look: look ?? (trk ? { k: 'track', scene: 'track' } : { k: 'trail', scene: 'xc-1' }), screen: 'pick', pageCls: 'pick-page',
    crumbs: `<button class="btn ghost small" data-nav="back">← ${esc(back)}</button>`, title: trk ? 'Pick a stadium' : 'Pick a course',
    body: `<div class="c-list">${listHtml(trk)}${trk ? '' : '<div class="pl"><button class="pl-row" data-nav="everyone"><b>Everyone’s courses</b></button><button class="pl-row" data-nav="creator"><b>Make your own course</b></button></div>'}</div><div class="pl q-card pick-card"></div>`,
  });
  const root = $('#scr-page .c-list'), list = courseList(root, { trk, sel: () => sel, div, all: !trk }), card = $('#scr-page .pick-card');
  /** the map beside the list (a computer's: a phone has no room for it, and nothing to point with) @param {string} id */
  const show = (id) => {
    const c = courseOf(id);
    if (!c || card.dataset.id === id || !card.offsetParent) return;
    card.dataset.id = id; card.innerHTML = `${trk ? trackInside(c) : courseInside(c, raceDistance(c, div))}<p class="about">${esc(c.blurb)}</p></div>`;
    paintCourseThumbs();
  };
  show(sel);
  let wait = 0;
  const point = (/** @type {Event} */ e) => {
    const r = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('.c-row')), id = r?.dataset.course ?? r?.dataset.track;
    clearTimeout(wait);
    if (id) wait = window.setTimeout(() => { if (card.isConnected) show(id); }, 90); // (not for every one the pointer crosses)
  };
  root.addEventListener('pointerover', point); root.addEventListener('focusin', point);
  const pg = $('#scr-page'), on = /** @type {HTMLElement | null} */ (root.querySelector('.c-row.on'));
  if (on && on.getBoundingClientRect().bottom > pg.clientHeight - 60) on.scrollIntoView({ block: 'center' });
  onPage({
    click: (b) => {
      clearTimeout(wait);
      const { nav, course, track } = b.dataset;
      if (nav === 'back') return onPick();
      if (nav === 'everyone') { void import('./community.js').then((m) => m.everyones(app, { label: 'Pick a course', go: () => pickCourse(app, { trk, sel, div, back, look, onPick }) })).catch((e) => app.loadFailed(e)); return; }
      if (nav === 'creator') { void import('./creator.js').then((m) => m.creatorHome(app)).catch((e) => app.toast(`The creator couldn't be opened. ${e?.message ?? ''}`)); return; }
      if (!list.press(b) && (course || track)) onPick(course || track);
    },
    input: list.input, key: list.key,
  });
}
