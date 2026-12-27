// The seasons behind you, each one a row that opens to its results: a runner's here, a coach's in managerTrack.js, a
// team's in teamSeasons.js. The tables are made when a row is opened.
import { esc, fmtTime, ordinal } from '../util.js';
import { courseById } from '../data/courses.js';
import { partOf, PART_NAME } from '../game/awards.js';
import { panel, plural, tableHtml } from './pageKit.js';
import { sgn, WHY_SHORT } from './careerPanels.js';
import { trackTable } from './careerTrack.js';
import { partHonorsPanel } from './rivals.js';

/** @typedef {import('./screenTypes.js').Career} Career @typedef {import('./screenTypes.js').HistoryEntry} HistoryEntry */
/** @typedef {{ s: number, peek: string }} Row a season and a line of what's in it (HTML) */
/** @typedef {'xc' | 'indoor' | 'outdoor'} Part */

/** the ones left open, while you play @type {Set<string>} */
const open = new Set();
/** @param {string} id whose @param {Row[]} rows @param {(s: number) => string} body */
export const seasonRows = (id, rows, body) => `<div class="frows seas">${[...rows].reverse().map(({ s, peek }) => { const key = `${id}:${s}`, on = open.has(key);
  return `<details class="fold frow" data-season="${esc(key)}"${on ? ' open' : ''}><summary><b>Season ${s}</b><span>${peek}</span></summary><div class="fold-in" style="content-visibility:visible">${on ? body(s) : '<p class="muted">…</p>'}</div></details>`; }).join('')}</div>`;
/** After a page with them is up. @param {(s: number) => string} body */
export function wireSeasons(body) {
  for (const d of /** @type {NodeListOf<HTMLDetailsElement>} */ (document.querySelectorAll('#scr-page details[data-season]'))) {
    const key = d.dataset.season ?? '', box = d.querySelector('.fold-in');
    let made = d.open;
    // (and the pictures of its award ceremonies: awardPhoto.js)
    const photos = () => { if (box) void import('./awardPhoto.js').then((m) => m.photosIn(box, key)).catch(() => {}); };
    if (made) photos();
    d.addEventListener('toggle', () => {
      if (d.open) open.add(key); else open.delete(key);
      if (d.open && !made && box) { made = true; box.innerHTML = body(Number(key.split(':').pop())); photos(); }
    });
  }
}

const courseName = (/** @type {unknown} */ id) => courseById(String(id ?? ''))?.name ?? String(id ?? 'Course');
/** A cross country season, meet by meet. @param {HistoryEntry[]} rows */
export const xcTable = (rows) => tableHtml([['Wk', 'class="opt"'], 'Meet', ['Course', 'class="opt"'], ['Place', 'class="r"'], ['Time', 'class="r"'], ['Form', 'class="r opt"'], ['Team', 'class="r"']],
  rows.map((h) => `<tr><td class="opt">${h.week}</td><td>${esc(h.meet)}<small class="muted opt-in">${esc(courseName(h.course))}</small></td><td class="opt">${esc(courseName(h.course))}</td><td class="r">${h.place ? `${ordinal(h.place)} / ${h.of}` : (h.why ? WHY_SHORT[h.why] : undefined) ?? 'DNS'}</td><td class="r">${h.time ? fmtTime(h.time) : '—'}</td><td class="r opt">${h.form != null ? sgn(h.form) : '—'}${h.hurt ? ' <small class="muted" title="Raced hurt">hurt</small>' : ''}</td><td class="r">${h.teamPlace ? ordinal(h.teamPlace) : '—'}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No races this season.</td></tr>', 'res');

// --- a runner's
/** @type {Part[]} */
const PARTS = ['xc', 'indoor', 'outdoor'];
const YEAR = ['Freshman', 'Sophomore', 'Junior', 'Senior'];
/** @param {HistoryEntry} h */
function yearOf(h) {
  if (h.tier === 'hs') return YEAR[h.year - 1] ?? 'High school';
  return `${h.tier === 'college' ? 'College' : 'Pro'}, year ${h.year}`;
}
/** The races of the parts of a season that are over. @param {Career} c @param {number} s */
function doneIn(c, s) {
  let now = 3; // (this season: only the parts before the one being run)
  if (s === c.season && !c.over) now = c.part === 'track' ? PARTS.indexOf(c.track?.season === 'indoor' ? 'indoor' : 'outdoor') : 0;
  return c.history.filter((h) => h.s === s && PARTS.indexOf(partOf(h)) < now);
}
/** @param {Career} c @returns {Row[]} */
function careerRows(c) {
  /** @type {Row[]} */
  const out = [];
  for (let s = 1; s <= c.season; s++) {
    const rows = doneIn(c, s), ran = rows.filter((h) => h.place), best = Math.min(...ran.map((h) => Number(h.place)));
    if (rows.length) out.push({ s, peek: `${yearOf(rows[0])}, ${ran.length ? `${plural(ran.length, 'race')}, best ${ordinal(best)}` : 'no races'}` });
  }
  return out;
}
/** @param {Career} c @param {number} s */
export function careerSeason(c, s) {
  const all = doneIn(c, s);
  return PARTS.map((p) => {
    const rows = all.filter((h) => partOf(h) === p);
    return rows.length ? panel(PART_NAME[p], p === 'xc' ? xcTable(rows) : trackTable(rows)) + partHonorsPanel(c, s, p) : '';
  }).join('');
}
/** The row on the hub; nothing until a season, or cross country, is over. @param {Career} c @param {(key: string, label: string, peek: string, body: string) => string} row */
export function careerSeasons(c, row) {
  const rows = careerRows(c);
  return rows.length ? row('seasons', 'Seasons', 'Every result, season by season', seasonRows(`c${c.seed}`, rows, (s) => careerSeason(c, s))) : '';
}
