// What a runner has won in high school, in college or as a pro: races, titles with the team and honors, each once with the years it
// was won in, the biggest first.

import { eventName } from '../data/courses.js';
import { careerHonors } from './awards.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Tier} Tier @typedef {Career['history'][number]} Row */
/** @typedef {{ t: string, years: number[], size: number }} Won years: the seasons, oldest first; size: how big it is */
/** @typedef {{ races: Won[], team: Won[], honors: Won[] }} Case */

/** how many of each are shown at first */
export const MOST = { races: 5, team: 3, honors: 4 };
/** how big a meet is, by its key */
const SIZE = /** @type {Record<string, number>} */ ({ worlds: 12, tworlds: 12, tolympics: 12, iworlds: 11, tzurich: 10, trials: 10, tusa: 10, iusa: 9, nationals: 10, brooks: 10, tnats: 10, inbni: 10, tncaa: 10, incaa: 10,
  state: 9, tstate: 9, istate: 8.5, regional: 8, breg: 8, tregional: 8, tpre: 9, tbislett: 9, tnyc: 9, tmonaco: 9, big: 7, trelays: 7, tarcadia: 7, imillrose: 7,
  prenats: 6, sect: 6, dist: 6, tsect: 6, conf: 5, tconf: 5, iconf: 5, invite: 3, dual: 1 });
/** a conference's is bigger in college */
const sizeOf = (/** @type {Row} */ h) => (h.tier === 'college' && /conf$/.test(h.key) ? 7 : SIZE[h.key] ?? 4) - (h.track ? 0.2 : 0);
const HONOR = { aa: 4, team: 4, state: 3, dl: 2, league: 1 };

/** Repeats together. @param {{ t: string, s: number, size: number }[]} l @returns {Won[]} */
function together(l) {
  const by = /** @type {Map<string, Won>} */ (new Map());
  for (const x of l) {
    const w = by.get(x.t);
    if (!w) by.set(x.t, { t: x.t, years: [x.s], size: x.size });
    else { if (!w.years.includes(x.s)) w.years.push(x.s); w.size = Math.max(w.size, x.size); }
  }
  const out = [...by.values()];
  for (const w of out) w.years.sort((a, b) => a - b);
  return out.sort((a, b) => b.size - a.size || b.years.length - a.years.length || (b.years.at(-1) ?? 0) - (a.years.at(-1) ?? 0));
}
const named = (/** @type {Row} */ h) => `${h.meet}${h.track && h.event ? `, ${eventName(h.event)}` : ''}`;

/** Everything won at a level. @param {Career} c @param {Tier} tier @returns {Case} */
export function wonAt(c, tier) {
  const rows = c.history.filter((h) => h.tier === tier && h.place), solo = rows.filter((h) => !h.relay), meets = new Map(rows.map((h) => [`${h.s}:${h.meet}`, h]));
  const team = [...rows.filter((h) => !h.track && h.teamPlace === 1).map((h) => ({ t: h.meet, s: h.s, size: sizeOf(h) })),
    ...rows.filter((h) => h.relay && h.place === 1).map((h) => ({ t: named(h), s: h.s, size: sizeOf(h) })),
    ...c.trophies.filter((t) => t.tier === tier && t.team && t.track && t.place === 1).map((t) => ({ t: t.title, s: t.s, size: (meets.has(`${t.s}:${t.title}`) ? sizeOf(/** @type {Row} */ (meets.get(`${t.s}:${t.title}`))) : 4) }))];
  return {
    races: together(solo.filter((h) => h.place === 1 && !h.jv).map((h) => ({ t: named(h), s: h.s, size: sizeOf(h) }))),
    team: together(team),
    honors: together(careerHonors(c).filter((h) => h.tier === tier && h.place).map((h) => ({ t: `${h.label.replace(/, (first|second|third) team$/, '')}${h.ev ? `, ${eventName(h.ev)}` : ''}`, s: h.s, size: HONOR[h.kind] - (h.ev ? 0.2 : 0) }))),
  };
}
/** How many there are, and how many the short list shows. @param {Case} w */
export function counts(w) {
  const all = w.races.length + w.team.length + w.honors.length;
  return { all, shown: Math.min(MOST.races, w.races.length) + Math.min(MOST.team, w.team.length) + Math.min(MOST.honors, w.honors.length) };
}
/** For someone who has won nothing: the best finishes, by the size of the meet and how near the front. @param {Career} c @param {Tier} tier @param {number} [n] */
export function bestFinishes(c, tier, n = 5) {
  const best = /** @type {Map<string, Row>} */ (new Map());
  for (const h of c.history) {
    if (h.tier !== tier || !h.place || h.relay || h.jv) continue;
    const k = named(h), b = best.get(k);
    if (!b || h.place < Number(b.place)) best.set(k, h);
  }
  return [...best].map(([t, h]) => ({ t, h, v: sizeOf(h) * (1 - Number(h.place) / (h.of + 1)) })).sort((a, b) => b.v - a.v).slice(0, n);
}
