// Team manager: the honors of each part of the year (indoor, outdoor, cross country) for every
// runner on the roster (awards.js, on the runner's career view), the performance of the season,
// and the coach of the year.

import { fullName } from '../sim/athlete.js';
import { eventName } from '../data/courses.js';
import * as AW from './awards.js';
import { partOf, runnerView, title } from './managerTrack.js';

/**
 * @typedef {import('./manager.js').Dynasty} Dynasty
 * @typedef {import('./manager.js').Member} Member
 * @typedef {import('./manager.js').Honor} Honor
 */

// --- honors ------------------------------------------------------------------------------------
// The part's honors for every runner (awards.js), the performance of the season, and the coach's:
// a conference (league) title in cross country makes you its coach of the year, and a state,
// region or national title the same at that level. Kept in d.honours, once a part.
/** The title won → the coach of the year award: [high school, college]. @type {Record<string, [string, string]>} */
const COACH_AWARD = { conf: ['League', 'Conference'], state: ['State', 'State'], regional: ['Regional', 'Region'],
  nationals: ['National', 'National'], clubs: ['Club', 'Club'] };
/** @param {Dynasty} d @returns {{ list: Honor[], perf: Honor | null }} */
export function partHonors(d, part = partOf(d), s = d.season) {
  /** @type {Honor[]} */
  const out = [];
  for (const a of d.roster) {
    const raw = /** @type {unknown} */ (AW.partHonors(runnerView(d, a), s, part));
    const hs = /** @type {Omit<Honor, 'id' | 'name'>[]} */ (raw);
    for (const x of hs) out.push({ ...x, id: a.id, name: fullName(a) });
  }
  /** @type {{ a: Member, p: { h: import('./track.js').HistEntry & { meet?: string }, pts: number } }[]} */
  const perfs = d.roster.flatMap((a) => {
    const p = AW.performanceOf(runnerView(d, a), s, part);
    return p ? [{ a, p }] : [];
  });
  const best = perfs.sort((x, y) => y.p.pts - x.p.pts).at(0);
  const h = best?.p.h;
  const ev = h?.track ? /** @type {number | undefined} */ (h.event) : null;
  const perf = best ? { s, part, id: best.a.id, name: fullName(best.a), label: 'Performance of the season',
    kind: 'perf', meet: best.p.h.meet, place: best.p.h.place, ev, pts: best.p.pts } : null;
  for (const [k, [hs, col]] of part === 'xc' ? Object.entries(COACH_AWARD) : []) {
    const r = /** @type {{ teamPlace?: number | null, meet: string } | undefined} */ (d.results[`${s}:${k}`]);
    if (r?.teamPlace !== 1) continue;
    const label = `${d.tier === 'hs' ? hs : col} coach of the year`;
    out.push({ s, part, id: null, name: d.coach, label, kind: 'coach', meet: r.meet, place: 1, ev: null });
  }
  return { list: out, perf };
}
/** Closes a part once: its honors go on the program's list and in the notebook. @param {Dynasty} d */
export function closePart(d, part = partOf(d)) {
  const key = `${d.season}:${part}`;
  const was = d.closed[key];
  if (was) return was === true ? null : was;
  const { list, perf } = partHonors(d, part);
  d.honours.push(...list, ...(perf ? [perf] : []));
  if (d.honours.length > 300) d.honours.splice(0, d.honours.length - 300);
  d.closed[key] = { n: list.length };
  for (const x of list) if (x.kind === 'coach') title(d, x.label);
  return d.closed[key];
}
/** @param {Dynasty} d @param {number} s @param {string} part */
export const honorsFor = (d, s, part) => d.honours.filter((h) => h.s === s && h.part === part);
/** @param {Honor} h @returns {string} */
export function honorText(h) {
  if (h.kind === 'coach') return `${h.label} (${h.meet})`;
  if (h.kind !== 'perf') return `${h.name}: ${AW.honorText(h)}`;
  const at = h.meet ? ` (${h.meet}${h.ev ? `, ${eventName(h.ev)}` : ''})` : '';
  return `Performance of the season: ${h.name}, ${h.pts} points${at}`;
}
