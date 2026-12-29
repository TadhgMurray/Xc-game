// Finding a course by what's typed: its name, its place, or the meets held there. (Quick race, the atlas, online races.)

import { COURSES, OWN } from '../data/courses.js';

/** @typedef {{ names: string[], whole: string, all: string[] }} Entry a course's words: its name and place's, its name run
 * together, and those and its meets' */

/** what a course's country is also typed as @type {Record<string, string>} */
const COUNTRY = {
  USA: 'America', GBR: 'UK United Kingdom Great Britain', IRL: 'Ireland', ESP: 'Spain', ITA: 'Italy', FRA: 'France',
  BEL: 'Belgium', DEN: 'Denmark', SRB: 'Serbia', POL: 'Poland', AUS: 'Australia', NZL: 'New Zealand', JPN: 'Japan', UGA: 'Uganda', CAN: 'Canada',
};
/** the American states' two letters @type {Record<string, string>} */
const STATE = Object.fromEntries(('AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,FL Florida,GA Georgia,'
  + 'HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,'
  + 'MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,'
  + 'OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,'
  + 'WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming').split(',').map((s) => [s.slice(3), s.slice(0, 2)]));
/** words written more ways than one @type {Record<string, string>} */
const ALSO = { mt: 'mount', mount: 'mt', st: 'saint', saint: 'st' };

/** the words in s, small letters with no accents @param {string} s @returns {string[]} */
export const words = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/æ/g, 'ae').match(/[a-z0-9]+/g) ?? [];
/** @param {string[]} w @returns {string[]} */
export const more = (w) => w.flatMap((x) => (ALSO[x] ? [x, ALSO[x]] : [x]));

/** @type {Map<string, Entry> | null} */
let index = null;
function entries() {
  if (index) return index;
  index = new Map();
  for (const c of COURSES) {
    const state = c.country === 'USA' ? STATE[(c.place ?? '').split(', ').pop() ?? ''] ?? '' : '';
    const names = more(words(`${c.id} ${c.name} ${c.place ?? ''} ${c.region ?? ''} ${state} ${c.country ?? ''} ${COUNTRY[c.country ?? ''] ?? ''}`));
    const div = [...(c.meets ?? '').matchAll(/Division (I{1,3})\b/g)].map((m) => `D${m[1].length}`).join(' ');
    index.set(c.id, { names, whole: words(c.name).join(''), all: [...names, ...more(words(`${c.meets ?? ''} ${div}`))] });
  }
  return index;
}

/**
 * The courses that q finds, or null where nothing is typed (all of them). Every word typed has to begin one of a course's.
 * Names and places come first: a meet is looked for only where no name or place fits.
 * @param {string} q @param {boolean} [own] the player's own too @returns {Set<string> | null}
 */
export function findCourses(q, own = false) {
  const typed = words(q.replace(/united states( of america)?/i, 'usa')), run = typed.join('');
  if (!typed.length) return null;
  const has = (/** @type {string[]} */ ws) => typed.every((t) => ws.some((w) => w.startsWith(t) || (t.length > 3 && t.endsWith('s') && w === t.slice(0, -1))));
  const mine = (own ? OWN.list() : []).map((c) => { const names = more(words(`${c.name} ${c.place} my own your courses`)); return /** @type {[string, Entry]} */ ([c.id, { names, whole: words(c.name).join(''), all: names }]); });
  const all = [...mine, ...entries()], named = all.filter(([, e]) => has(e.names) || (run.length > 2 && e.whole.startsWith(run)));
  return new Set((named.length ? named : all.filter(([, e]) => has(e.all))).map(([id]) => id));
}
/** how the search came out, said beside it @param {string} q @param {Set<string> | null} found @param {number} [own] how many of the player's own were looked through too */
export function foundLine(q, found, own = 0) {
  if (!found) return `${COURSES.length} courses`;
  if (!found.size) return `No course fits “${q.trim()}”. Try a state, a country or a meet.`;
  return `${found.size} of ${COURSES.length + own} courses`;
}
/** the box itself @param {string} id @param {string} q what's in it, made safe */
export const findBox = (id, q = '') => `<input type="search" id="${id}" value="${q}" placeholder="Search by name, state or meet" aria-label="Search for a course" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">`;
