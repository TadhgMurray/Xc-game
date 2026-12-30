// The player's own courses kept in this browser: the list of them, each saved, renamed, copied and deleted, and found by its id wherever the
// game asks for a course (courses.js OWN). They are in none of the game's own lists: no career, race of the day or count has them.

import { store } from '../util.js';
import { OWN, timesId } from '../data/courses.js';
import { cleanDoc, cleanName, courseOf } from './ownCourse.js';
import { canRace } from './ownCheck.js';

/** @typedef {import('./ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('../sim/types.js').Course} Course */
/** key: this one's own, for good; at: last saved (ms) @typedef {{ key: string, at: number, doc: OwnDoc }} Kept */

const KEY = 'harrier.ownCourses';
/** the most kept */ export const MOST = 40;
/** as last read from the browser, and the text it was read from @type {{ raw: string | null, list: Kept[] }} */ let read = { raw: '', list: [] };
/** a course's docs as raced before a change to it, for a race still on or gone back to @type {Map<string, Course>} */ const seen = new Map();

/** the newest first @returns {Kept[]} */
export function ownList() {
  const raw = store.raw(KEY);
  if (raw === read.raw) return read.list;
  const was = store.get(KEY), had = new Map(read.list.map((k) => [JSON.stringify(k.doc), k.doc])), /** @type {Kept[]} */ list = [];
  for (const o of Array.isArray(was) ? was.slice(0, MOST) : []) {
    const doc = cleanDoc(o?.doc), key = String(o?.key ?? '').slice(0, 20);
    if (doc && /^\w+$/.test(key) && !list.some((k) => k.key === key)) list.push({ key, at: Number(o.at) || 0, doc: had.get(JSON.stringify(doc)) ?? doc }); // (the same doc stays the same object: its course is made once)
  }
  read = { raw, list };
  return list;
}
/** @param {Kept[]} list */
const keep = (list) => { const ok = store.set(KEY, list); if (ok) read = { raw: store.raw(KEY), list }; return ok; };
/** @param {string} key */
export const ownKept = (key) => ownList().find((k) => k.key === key) ?? null;
/** saved, over the one with its key or as a new one: its key, or null where there is no room @param {OwnDoc} doc @param {string | null} [key] @returns {string | null} */
export function saveOwn(doc, key = null) {
  const list = ownList(), clean = /** @type {OwnDoc} */ (cleanDoc(doc)), was = key ? list.find((k) => k.key === key) : null;
  if (!was && list.length >= MOST) return null;
  const k = was?.key ?? `c${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  return keep([{ key: k, at: Date.now(), doc: clean }, ...list.filter((x) => x.key !== k)]) ? k : null;
}
/** @param {string} key @param {string} name */
export const renameOwn = (key, name) => keep(ownList().map((k) => (k.key === key ? { ...k, doc: { ...k.doc, name: cleanName(name, k.doc.name) } } : k)));
/** @param {string} key */
export const copyOwn = (key) => { const k = ownKept(key); return k && saveOwn({ ...k.doc, name: freeName(k.doc.name) }); };
/** @param {string} key */
export const deleteOwn = (key) => keep(ownList().filter((k) => k.key !== key));
/** a name none of them has: Oak Hill 2 @param {string} name */
export function freeName(name) {
  const all = new Set(ownList().map((k) => k.doc.name)), stem = name.replace(/ \d+$/, '').slice(0, 21);
  if (!all.has(name)) return name;
  for (let i = 2; ; i++) if (!all.has(`${stem} ${i}`)) return `${stem} ${i}`;
}

/** @type {{ list: Kept[] | null, courses: Course[] }} */ let made = { list: null, courses: [] };
/** the courses that can be raced, as the game has courses @returns {Course[]} */
export function ownCourses() {
  const list = ownList();
  if (made.list !== list) {
    made = { list, courses: list.filter((k) => canRace(k.doc)).map((k) => courseOf(k.doc)) };
    for (const c of made.courses) seen.set(c.id, c);
  }
  return made.courses;
}
OWN.list = ownCourses;
// (by its whole id, or by what its times are kept under, which stays when only its looks change)
OWN.get = (id) => { const all = ownCourses(), t = timesId(id); return all.find((c) => c.id === id) ?? seen.get(id) ?? all.find((c) => timesId(c.id) === t); };
/** One not saved yet that is raced or looked at: known by its id until the page is left. @param {OwnDoc} doc */
export function lend(doc) { const c = courseOf(doc); seen.set(c.id, c); return c; }
/** and one of them drawn over again since: no longer known @param {string} id */
export const unlend = (id) => { seen.delete(id); };
