// The best times on the player's own courses, one list for each course, division and distance. Apart from the records book (records.js), which is
// for the real courses: a downhill kilometer of somebody's own making is nobody's best rating.

import { fmtTime, store } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { timesId } from '../data/courses.js';

/** t: seconds; n: whose; d: the day; me: the player's own @typedef {{ t: number, n: string, d: string, me: 0 | 1 }} Time */
const KEY = 'harrier.ownTimes', TOP = 10, MOST = 300;
/** @param {string} id @param {string} div @param {number} D */
const keyOf = (id, div, D) => `${timesId(id)}|${div}|${Math.round(D)}`;
/** @returns {Record<string, Time[]>} */
function load() {
  const all = store.get(KEY);
  if (!all || typeof all !== 'object' || Array.isArray(all)) return {};
  return Object.fromEntries(Object.entries(all).filter(([, l]) => Array.isArray(l)).map(([k, l]) => [k, l.filter((/** @type {any} */ t) => t?.t > 0 && typeof t.n === 'string')]));
}
/** fastest first @param {string} id @param {string} div @param {number} D */
export const ownTimes = (id, div, D) => load()[keyOf(id, div, D)] ?? [];
/** the player's best here in any division, or null @param {string} id @returns {Time | null} */
export function ownBest(id) {
  const at = `${timesId(id)}|`;
  return Object.entries(load()).filter(([k]) => k.startsWith(at)).flatMap(([, l]) => l).filter((t) => t.me).sort((a, b) => a.t - b.t)[0] ?? null;
}
/** those of courses that are gone let go of @param {string} id */
export function forgetTimes(id) { const at = `${timesId(id)}|`; store.set(KEY, Object.fromEntries(Object.entries(load()).filter(([k]) => !k.startsWith(at)))); }

/** A finished race put down: what the results say of it (as records.js recordRace). @param {import('../sim/race.js').Race} race @param {Date} [now] @returns {{ lines: { k?: string, t: string }[], record?: boolean, pb?: boolean }} */
export function recordOwn(race, now = new Date()) {
  /** @type {ReturnType<typeof recordOwn>} */ const out = { lines: [] };
  const res = race.results().filter((x) => x.r.time != null && Number.isFinite(x.r.time)), P = race.player;
  if (!res.length) return out;
  const all = load(), k = keyOf(race.course.id, race.divKey, race.D), was = all[k] ?? [], d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const row = (/** @type {import('../sim/types.js').Runner} */ r) => /** @type {Time} */ ({ t: Math.round(Number(r.time) * 100) / 100, n: fullName(r.ath), d, me: r.isPlayer ? 1 : 0 });
  const W = row(res[0].r), first = was[0], mine = was.find((t) => t.me), my = P?.time != null ? row(P) : null, who = W.me ? 'You' : W.n;
  if (!first || W.t < first.t) { out.record = true; out.lines.push(first ? { k: 'good', t: `Course record. ${who}, ${fmtTime(W.t)}, ${(first.t - W.t).toFixed(1)} s under the old one.` } : { t: `Course record. ${who}, ${fmtTime(W.t)}, the first one in the book.` }); }
  if (my) {
    if (!mine || my.t < mine.t) { out.pb = true; out.lines.push({ k: 'good', t: `PR. ${fmtTime(my.t)} for ${race.course.name}, ${mine ? `by ${(mine.t - my.t).toFixed(1)} s` : 'your first'}.` }); } else out.lines.push({ t: `PR still ${fmtTime(mine.t)}.` });
  }
  // (the player's own best stays on the list however many were faster)
  const next = [...was, ...res.slice(0, TOP).map((x) => row(x.r)), ...(my && !res.slice(0, TOP).some((x) => x.r === P) ? [my] : [])].sort((a, b) => a.t - b.t), best = next.find((t) => t.me), top = next.slice(0, TOP);
  if (best && !top.includes(best)) top[TOP - 1] = best;
  delete all[k];
  store.set(KEY, Object.fromEntries([...Object.entries(all).slice(-(MOST - 1)), [k, top]]));
  return out;
}
