// The courses folded by region (quick race): the one picked on top, then a row for each region that opens to its cards.
// A card is made the first time it's wanted, and is the same card wherever it's shown: under its region or by the search.

import { COURSES, TRACKS } from '../data/courses.js';
import { esc } from '../util.js';
import { findCourses, foundLine } from './courseFind.js';
import { plural } from './pageKit.js';

/** @typedef {import('./screenTypes.js').Course} Course */
/** @typedef {{ k: string, label: string, list: Course[] }} Fold */

/** each row and the regions in it (js/data/courses.js), nearest first @type {[string, string[]][]} */
const ROWS = [['Northeast', ['Northeast']], ['South', ['South', 'Southeast', 'Southwest']], ['Midwest', ['Midwest']], ['West', ['West', 'Northwest', 'Mountain']], ['Canada', ['Canada']],
  ['Europe', ['Europe']], ['Africa, Asia, Pacific', ['Africa', 'Asia', 'Pacific']]];

/** @param {boolean} trk @param {Course[]} [own] those of the player's own @returns {Fold[]} */
export function foldsOf(trk, own = /** @type {Course[]} */ ([])) {
  if (trk) {
    const all = /** @type {Course[]} */ (TRACKS), out = all.filter((c) => !c.indoor), usa = out.filter((c) => c.country === 'USA');
    return [{ k: 'us', label: 'Outdoors, United States', list: usa }, { k: 'abroad', label: 'Outdoors, Europe', list: out.filter((c) => !usa.includes(c)) }, { k: 'in', label: 'Indoors', list: all.filter((c) => c.indoor) }].filter((f) => f.list.length);
  }
  const rows = ROWS.map(([label, rs]) => ({ k: rs[0].toLowerCase(), label, list: COURSES.filter((c) => rs.includes(c.region ?? '')) }));
  // (a region added since, which no row has: one of its own, so no course can go missing)
  const rest = COURSES.filter((c) => !ROWS.some(([, rs]) => rs.includes(c.region ?? '')));
  for (const r of new Set(rest.map((c) => c.region ?? 'Elsewhere'))) rows.push({ k: r.toLowerCase(), label: r, list: rest.filter((c) => (c.region ?? 'Elsewhere') === r) });
  return [{ k: 'own', label: 'Your courses', list: own }, ...rows].filter((f) => f.list.length);
}

/** a row's own line: the first of its courses @param {Fold} f */
const names = (f) => f.list.slice(0, 4).map((c) => c.name).join(', ') + (f.list.length > 4 ? ', ...' : '');
/** the rows, all of them shut, and the place the search's finds go @param {Fold[]} folds @param {string} word a course, or a track */
export const foldsHtml = (folds, word) => `<div class="courses" id="q-found" hidden></div><div class="folds">${folds.map((f) => `<section class="fold"><button class="fold-h" data-fold="${f.k}" aria-expanded="false"><b>${esc(f.label)}</b><span class="n">${plural(f.list.length, word)}</span><small>${esc(names(f))}</small></button><div class="courses" hidden></div></section>`).join('')}</div>`;

/**
 * The rows at work. `card` makes a course's card, `shown` is told when cards have come into sight (their maps want painting).
 * @param {HTMLElement} root @param {{ folds: Fold[], open: Set<string>, sel: () => string, card: (c: Course) => string, shown: () => void }} o
 */
export function courseFolds(root, { folds, open, sel, card, shown }) {
  /** @type {Map<string, HTMLElement>} */ const made = new Map();
  const found = /** @type {HTMLElement} */ (root.querySelector('#q-found')), rows = /** @type {HTMLElement} */ (root.querySelector('.folds'));
  const cardOf = (/** @type {Course} */ c) => {
    let el = made.get(c.id);
    if (!el) { const t = document.createElement('template'); t.innerHTML = card(c); el = /** @type {HTMLElement} */ (t.content.firstElementChild); made.set(c.id, el); }
    el.classList.toggle('on', c.id === sel());
    return el;
  };
  const set = (/** @type {Fold} */ f, /** @type {boolean} */ on) => {
    const b = /** @type {HTMLElement} */ (rows.querySelector(`[data-fold="${f.k}"]`)), box = /** @type {HTMLElement} */ (b.nextElementSibling);
    b.setAttribute('aria-expanded', String(on)); box.hidden = !on; b.parentElement?.classList.toggle('open', on);
    if (on) box.replaceChildren(...f.list.map(cardOf));
  };
  for (const f of folds) if (open.has(f.k)) set(f, true);
  return {
    /** a row opened, or shut again @param {string} k */
    toggle(k) {
      const f = folds.find((x) => x.k === k);
      if (!f) return;
      if (open.has(k)) open.delete(k); else open.add(k);
      set(f, open.has(k));
      if (open.has(k)) shown();
    },
    /** what's typed: its finds in place of the rows, and the rows shut again once it's cleared @param {string} find */
    sift(find) {
      const own = folds.find((f) => f.k === 'own')?.list.length ?? 0, hits = findCourses(find, own > 0), say = root.querySelector('#c-found');
      if (say) say.textContent = foundLine(find, hits, own);
      if (hits && open.size) { for (const f of folds) if (open.has(f.k)) set(f, false); open.clear(); }
      found.hidden = !hits; rows.hidden = !!hits;
      found.replaceChildren(...(hits ? folds.flatMap((f) => f.list).filter((c) => hits.has(c.id)).map(cardOf) : []));
      if (hits?.size) shown();
    },
    /** another course picked: its card marked */
    mark() { for (const [id, el] of made) el.classList.toggle('on', id === sel()); },
  };
}
