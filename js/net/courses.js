// Everyone's courses, as the game asks for them (server/courses.mjs). The game's own (data/starterCourses.js) are here whether or not there is a
// server. Which courses are up is kept on this device, so that a race on one can count and its time can be sent; and the last few runs on
// made courses are, since a course goes up only with a run on it by whoever shares it.

import { store } from '../util.js';
import { api, backend, resetBackend } from './account.js';
import { keepMine, mine } from './marks.js';
import { STARTERS } from '../data/starterCourses.js';
import { decodeCourse, encodeCourse } from '../game/ownCode.js';
import { cleanDoc } from '../game/ownCourse.js';
import { canRace } from '../game/ownCheck.js';
import { factsOf, ofLength } from '../game/ownFacts.js';
import { keyOfRace, raceIn } from '../game/boards.js';
import { ENGINE } from '../sim/engine.js';
import { shownName } from '../game/okName.js';

/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** One that is up. plays, likes: null with no server to say; best: its fastest time, 0 for none yet; divs: the divisions with times on it
 * @typedef {{ id: string, doc: OwnDoc, race: string, name: string, by: string, D: number, laps: number, up: number, plays: number | null, likes: number | null, copy: boolean, best: number, ours: boolean,
 *   mine: boolean, liked: boolean, hidden: boolean, divs: string[] }} Up */
/** A run on a made course, kept. @typedef {{ id: string, key: string, div: string, t: number, o: import('../game/runLog.js').RaceNote, l: import('../game/runLog.js').RunLog }} Kept */

const SHARED = 'harrier.sharedCourses', RUNS = 'harrier.ownRuns', KEPT = 3, KNOWN = 300;
const server = async () => { const b = await backend(); if (b.kind === null) resetBackend(); return b.kind === 'relay' ? b : null; };
export const NONE = 'No connection. Try again later.';

/** what the server said of one, checked @param {any} r @returns {Up | null} */
function clean(r) {
  if (typeof r?.id !== 'string' || typeof r.code !== 'string') return null;
  const got = decodeCourse(r.code);
  if (!('doc' in got) || !canRace(got.doc)) return null;
  const n = (/** @type {unknown} */ v) => Math.max(0, Number(v) || 0);
  return { id: r.id, doc: got.doc, ...factsOf(got.doc), by: shownName(r.by), plays: n(r.plays), likes: n(r.likes), copy: r.copy === true, best: n(r.best), ours: r.ours === true, mine: r.mine === true, liked: r.liked === true,
    hidden: r.hidden === true, divs: Array.isArray(r.divs) ? r.divs.map(String) : [] };
}
/** @type {Up[] | null} */ let starters = null;
/** the game's own, by themselves */
function ours() {
  return (starters ??= STARTERS.flatMap((s) => {
    const doc = s.code ? /** @type {{ doc?: OwnDoc }} */ (decodeCourse(s.code)).doc : cleanDoc(s.doc);
    return doc && canRace(doc) ? [{ id: s.id, doc, ...factsOf(doc), by: s.maker, plays: null, likes: null, copy: true, best: 0, ours: true, mine: false, liked: false, hidden: false, divs: [] }] : [];
  }));
}
/** those seen are remembered as up, by what their times are kept under @param {({ id: string, race: string } | null)[]} L */
function know(L) {
  const had = /** @type {Record<string, string>} */ (store.get(SHARED) ?? {}), more = L.flatMap((x) => (x && had[x.race] !== x.id ? [[x.race, x.id]] : []));
  if (more.length) store.set(SHARED, Object.fromEntries([...Object.entries(had).filter(([k]) => !more.some((m) => m[0] === k)), ...more].slice(-KNOWN)));
}
/** the course that is up under this one's id, or '' @param {string} id a made course's (game/ownCourse.js) */
export const sharedId = (id) => { const race = raceIn(id), had = /** @type {Record<string, string>} */ (store.get(SHARED) ?? {}); return String(had[race] ?? ours().find((x) => x.race === race)?.id ?? ''); };

/** @typedef {{ sort: string, len: string, q: string, page: number }} Asked */
/** The list, and the course of the week. here: false with no server to ask, and then only the game's own. @param {Asked} a @returns {Promise<{ rows: Up[], of: number, week: Up | null, here: boolean }>} */
export async function courses({ sort, len, q, page }) {
  try {
    const b = await server();
    if (b) {
      const r = /** @type {any} */ (await api(b, 'GET', `courses?${new URLSearchParams({ sort, len, q, page: String(page) })}`)), rows = (Array.isArray(r.rows) ? r.rows : []).map(clean).filter((/** @type {Up | null} */ x) => !!x), week = clean(r.week);
      know([...rows, week]);
      return { rows, of: Number(r.of) || 0, week, here: true };
    }
  } catch { /* not to be had */ }
  const find = q.toLowerCase().trim(), rows = page ? [] : ours().filter((x) => ofLength(x.D, len) && (!find || `${x.name} ${x.by}`.toLowerCase().includes(find)));
  return { rows, of: rows.length, week: null, here: false };
}
/** One of them, or null: it isn't up. here: whether the server said so @param {string} id @returns {Promise<{ x: Up | null, here: boolean }>} */
export async function course(id) {
  const own = ours().find((x) => x.id === id) ?? null;
  try {
    const b = await server();
    if (b) { const x = clean(await api(b, 'POST', 'courses/see', { key: mine().key, id })); know([x]); return { x, here: true }; }
  } catch (e) { if (/** @type {{ status?: number }} */ (e).status === 404) { forget(id); return { x: null, here: true }; } }
  return { x: own, here: false };
}
/** @param {string} id */
function forget(id) { const had = store.get(SHARED); if (had && typeof had === 'object') store.set(SHARED, Object.fromEntries(Object.entries(had).filter(([, v]) => v !== id))); }

/** @param {string} what @param {Record<string, unknown>} o @returns {Promise<any>} */
async function call(what, o) {
  const b = await server();
  if (!b) throw new Error(NONE);
  return api(b, 'POST', `courses${what}`, { key: keepMine({}).key, ...o });
}
/** those you put up @returns {Promise<Up[]>} */
export async function yours() {
  if (!mine().key) return []; // (nothing was ever sent from here)
  try { const L = ((await call('/mine', {})).rows ?? []).map(clean).filter((/** @type {Up | null} */ x) => !!x).map((/** @type {Up} */ x) => ({ ...x, mine: true })); know(L.filter((/** @type {Up} */ x) => !x.hidden)); return L; } catch { return []; }
}
/** @param {string} id @param {boolean} on @returns {Promise<{ likes: number, liked: boolean }>} */
export const like = (id, on) => call('/like', { id, on });
/** @param {string} id @param {number} why which of WRONGS (game/ownFacts.js) */
export const report = (id, why) => call('/report', { id, why });
/** @param {string} id */
export async function takeDown(id) { await call('/down', { id }); forget(id); }

// ---------------------------------------------------------------- races on them
/** @returns {Kept[]} */
const runs = () => { const L = store.get(RUNS); return Array.isArray(L) ? L.filter((r) => typeof r?.id === 'string' && r.o && r.l?.e === ENGINE) : []; };
/** Your run on this line, or null. @param {OwnDoc} doc */
export const runOn = (doc) => { const { race, D } = factsOf(doc); return runs().find((r) => raceIn(r.id) === race && r.o.D === D) ?? null; };
/** A race of yours on a made course is over. @param {import('../sim/race.js').Race} race @param {import('../ui/markOffer.js').Ran | null} ran */
export function raced(race, ran) {
  const { id } = race.course;
  if (ran) {
    const kept = { id, key: keyOfRace(race), div: race.divKey, t: ran.l.t, o: ran.o, l: ran.l };
    store.set(RUNS, [kept, ...runs().filter((r) => raceIn(r.id) !== raceIn(id))].slice(0, KEPT));
  }
  const up = sharedId(id);
  if (up) void call('/play', { id: up }).catch(() => {});
}
/**
 * Put up for everyone, once your run on it has been run again there. Gives its id, or says what is wrong.
 * @param {OwnDoc} doc @param {{ by: string, copy: boolean, run: Kept }} o @returns {Promise<{ id: string } | { bad: string, id?: string }>}
 */
export async function putUp(doc, { by, copy, run }) {
  const b = await server();
  if (!b) return { bad: NONE };
  const m = mine();
  /** @type {any} */ let r;
  try { r = await call('', { name: m.name || by, by, copy, agree: true, list: m.on === true, code: encodeCourse(doc), o: run.o, l: run.l }); } catch (e) { return { bad: /** @type {Error} */ (e).message || NONE }; }
  const id = String(r.course), me = String(r.id);
  if (!m.id) keepMine({ id: me });
  for (let i = 0; r.s === 'wait' && i < 60; i++) {
    await new Promise((f) => setTimeout(f, 700 + i * 100));
    try { r = await api(b, 'GET', `marks/run?me=${me}&b=${encodeURIComponent(run.key)}`); } catch { /* asked again */ }
  }
  if (r.s === 'wait') return { bad: 'Your run is still being checked. The course goes up once it is.' };
  if (r.s !== 'ok') return { bad: 'Your run couldn\'t be checked. Race the course again, then share it.' };
  know([{ id, race: factsOf(doc).race }]);
  return { id };
}
