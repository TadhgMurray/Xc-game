// What a coach keeps on each of theirs: races, workouts and last laps, year by year, and the program's best ever in each event. Small on
// purpose: this year's workouts one by one, older years in a row each, and in a list one mark an athlete.

import { isBetter, markOf } from '../data/marks.js';
import { fullName } from '../sim/athlete.js';

/** A year of theirs. r: races, w: wins, t: best place, n: workouts, g: good ones, l: best last lap (s) and the event it was in, k: the best last km in cross country, b: season bests, by event
 * @typedef {{ s: number, yr: number, r: number, w: number, t?: number, n?: number, g?: number, l?: [number, number], k?: number, b?: Record<string, number> }} YearRow */
/** A workout: season, week, session, what it averaged (s), and how it went, 1 good, 0 as it should, -1 bad. @typedef {[number, number, string, number, number]} Work */
/** Best ever, the best first, by event (managerTrack.js programRecord's keys, or tfCoach.js recs'): the mark, whose, the season, and who (one mark each). @typedef {Record<string, [number, string, number, string][]>} Top */
/** @typedef {{ id: string, first: string, last: string, yr: number, nr?: number, ys?: YearRow[], wl?: Work[], th?: import('./track.js').HistEntry[], sb?: Partial<Record<string, { time?: number, mark?: number }>>, prs?: Partial<Record<string, { time?: number, mark?: number, s: number }>>, trk?: { prs: Partial<Record<string, { time: number, s: number }>> } }} One */
/** @typedef {{ season: number, roster: any[], recs: Partial<Record<string, { time?: number, mark?: number, name: string, s: number }>>, top?: Top }} Team */

/** how many a list has, and how many workouts are kept one by one */
export const LIST = 8, WORKS = 18;

/** This year's row. @param {One} a @param {number} s @returns {YearRow} */
export function yearOf(a, s) {
  const L = (a.ys ??= []), x = L.find((y) => y.s === s);
  if (x) return x;
  /** @type {YearRow} */
  const y = { s, yr: a.yr, r: 0, w: 0 };
  L.push(y); if (L.length > 6) L.shift();
  return y;
}
const r1 = (/** @type {number} */ x) => Math.round(x * 100) / 100;
/** A race run. ll: the last lap; lk: the last km. @param {One} a @param {number} s @param {{ place: number, ev?: number | string, mark?: number | null, ll?: number | null, lk?: number | null }} o */
export function raced(a, s, { place, ev, mark, ll, lk }) {
  const y = yearOf(a, s);
  a.nr = (a.nr ?? 0) + 1;
  y.r++; if (place === 1) y.w++;
  if (place && (!y.t || place < y.t)) y.t = place;
  if (ll && ev != null && (!y.l || ll < y.l[0])) y.l = [r1(ll), Number(ev)];
  if (lk && (!y.k || lk < y.k)) y.k = r1(lk);
  if (ev != null && mark != null) { const b = (y.b ??= {}), k = String(ev); if (b[k] == null || isBetter(isNaN(+k) ? k : +k, mark, b[k])) b[k] = r1(mark); }
}
/** The last lap of a race on the track, and the last km of one that isn't. @param {{ D: number, track: { lap?: number }, course: { track?: boolean, lap: number }, splitAt: number[] }} race @param {{ time: number | null, splits: number[] }} r @returns {{ ll?: number, lk?: number }} */
export function lastOf(race, r) {
  if (!r.time) return {};
  const lap = race.course.track ? race.course.lap : 1000, from = race.D - lap;
  // the split nearest a lap from home, and the bit between made up for
  let i = -1;
  for (let j = 0; j < race.splitAt.length; j++) if (race.splitAt[j] < race.D - 1 && r.splits[j] != null && Math.abs(race.splitAt[j] - from) < lap * 0.5) i = j;
  if (i < 0) return {};
  const t = ((r.time - r.splits[i]) / (race.D - race.splitAt[i])) * lap;
  return race.course.track ? (race.D > lap * 1.5 ? { ll: t } : {}) : { lk: t };
}
/** The week's team workout, on everyone who ran it. @param {{ season: number, wi: number, roster: any[], tw?: { s: number, w: number, groups: Partial<Record<string, { key: string, rows: { id: string, avg: number, tone: string, faded: number }[] }>> } | null }} d */
export function worked(d) {
  for (const G of Object.values(d.tw?.groups ?? {})) for (const x of G?.rows ?? []) {
    const a = d.roster.find((m) => m.id === x.id);
    if (!a || !G) continue;
    const how = x.faded ? -1 : x.tone === 'good' ? 1 : 0, y = yearOf(a, d.season);
    y.n = (y.n ?? 0) + 1; if (how > 0) y.g = (y.g ?? 0) + 1;
    a.wl = [...(a.wl ?? []).filter((/** @type {Work} */ w) => w[0] === d.season), [d.season, d.tw?.w ?? 0, G.key, Math.round(x.avg * 10) / 10, how]].slice(-WORKS);
  }
}

/** The lists: from the start of the job, or, in an older save, from the records and who's here now. @param {Team} d @returns {Top} */
export function topOf(d) {
  if (d.top && typeof d.top === 'object') return d.top;
  d.top = {};
  for (const [k, r] of Object.entries(d.recs ?? {})) { const v = r && markOf(evOf(k), /** @type {any} */ (r)); if (r && v != null) add(d.top, k, [v, r.name, r.s, `n:${r.name}`]); }
  for (const a of d.roster) for (const [ev, p] of Object.entries(a.trk?.prs ?? a.prs ?? {})) {
    const v = p && markOf(Number(ev), p);
    // (what they ran before they came isn't the program's)
    if (p && v != null && p.s > 0 && p.meet && !/high school/i.test(p.meet)) add(d.top, a.trk ? `o:${ev}` : ev, [v, fullName(a), p.s, a.id]);
  }
  return d.top;
}
/** @param {string} k a list's key @returns {number | string} its event, as marks go: a course is a time */
export function evOf(k) { const e = k.includes(':') ? k.split(':')[1] : k; if (k.startsWith('xc:')) return 5000; return isNaN(Number(e)) ? e : Number(e); }
/** @param {Top} T @param {string} k @param {[number, string, number, string]} x @returns {number} the place it got, or 0 */
function add(T, k, x) {
  const ev = evOf(k), L = (T[k] ??= []), same = (/** @type {[number, string, number, string]} */ y) => y[3] === x[3] || (y[1] === x[1] && (y[3].startsWith('n:') || x[3].startsWith('n:'))), had = L.find(same);
  if (had && !isBetter(/** @type {any} */ (ev), x[0], had[0])) return 0;
  /** @type {Top[string]} */
  const all = [...L.filter((y) => !same(y)), [r1(x[0]), x[1], x[2], x[3]]];
  T[k] = all.sort((p, q) => (p[0] === q[0] ? p[2] - q[2] : isBetter(/** @type {any} */ (ev), p[0], q[0]) ? -1 : 1)).slice(0, LIST);
  return 1 + T[k].findIndex((y) => y[3] === x[3]);
}
/** A mark for the lists. @param {Team} d @param {string} k @param {number} v @param {{ id: string, name: string }} who @returns {number} */
export const forList = (d, k, v, who) => add(topOf(d), k, [v, who.name, d.season, who.id]);
