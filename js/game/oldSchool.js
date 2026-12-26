// Retiring into coaching: the high school a runner came from, and what they bring to it as its coach.

import { HS_TEAMS } from '../data/names.js';
import { RNG, clamp, hashStr } from '../util.js';
import { fullName, shortName, ovr } from '../sim/athlete.js';
import { hsRegion } from './regions.js';
import { everySchool } from './hsLeague.js';
import { newDynasty, saveDynasty, note } from './manager.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./manager.js').Dynasty} Dynasty */
/** @typedef {{ name: string, short: string, mate?: { first: string, last: string } }} From kept as you sign for a college */
/** @typedef {{ team: import('./manager.js').School, region: string, yours: boolean, mate: { first: string, last: string } | null, years: number }} OldSchool
 *   yours: the one you ran for (a save from before it was kept: a school near home) */

const SCHOOLS = /** @type {Record<string, import('./manager.js').School[]>} */ (/** @type {unknown} */ (HS_TEAMS));
/** how much sooner the runners buy in, from having heard of you (it wears off over the first season: coaching.js buyWeek) */
export const NAME_BUY = 0.08;

/** The school whose coach is stepping down, or null if there's none to go to. @param {Career} c @returns {OldSchool | null} */
export function oldSchool(c) {
  if (c.mp || c.coached) return null;
  const from = c.tier === 'hs' ? { name: c.team.name, short: c.team.short } : c.from, rng = new RNG(hashStr(`${c.seed}:oldschool`));
  const years = rng.int(14, 27), region = hsRegion(c.region, from?.name) ?? 'Northeast', near = SCHOOLS[region];
  for (const [r, ts] of from ? [[region, near], ...Object.entries(SCHOOLS)] : []) {
    const team = /** @type {typeof near} */ (ts).find((t) => t[0] === from?.name || t[1] === from?.short);
    if (team) return { team, region: /** @type {string} */ (r), yours: true, mate: c.from?.mate ?? null, years };
  }
  // (one of a state's other schools)
  const own = from && everySchool().find((s) => s.name === from.name && s.short === from.short);
  if (own) return { team: [own.name, own.short, own.colors[0], own.colors[1]], region: own.region, yours: true, mate: c.from?.mate ?? null, years };
  return near?.length ? { team: near[rng.int(0, near.length - 1)], region, yours: false, mate: null, years } : null;
}

/** The high school marks you leave on the board: your best on each course and in each event. @param {Career} c */
export function yourMarks(c) {
  /** @type {Dynasty['recs']} */
  const recs = {};
  for (const h of c.history) {
    if (h.tier !== 'hs' || !h.time || !h.place || (h.track && typeof h.event !== 'number')) continue;
    const k = h.track ? `${h.indoor ? 'i' : 'o'}:${h.event}` : `xc:${h.course}:${h.dist}`, was = recs[k];
    if (!was || h.time < was.time) recs[k] = { time: h.time, name: fullName(c.ath), s: 0, meet: h.meet };
  }
  return recs;
}
/** Your running, in a few numbers, for the coach's history page. @param {Career} c @returns {NonNullable<Dynasty['ran']>} */
export function yourRunning(c) {
  const ran = c.history.filter((h) => h.place), titles = c.trophies.filter((t) => t.place === 1);
  return { name: fullName(c.ath), seasons: c.season, races: ran.length, wins: ran.filter((h) => h.place === 1).length,
    titles: titles.length, peak: Math.max(c.peak ?? 0, Math.round(ovr(c.ath.a))), best: [...new Set(titles.map((t) => t.label))].slice(-6) };
}

/**
 * Take the school over: a coaching save of its own (the ones there are stay as they are), written before this returns.
 * Null if the browser wouldn't save it. @param {Career} c @param {OldSchool} o @returns {{ d: Dynasty, kin: string } | null}
 */
export function coachOldSchool(c, o) {
  const d = newDynasty({ tier: 'hs', sex: c.sex, region: o.region, team: o.team, build: 'contender', coach: `Coach ${c.ath.last}` });
  const kid = o.mate && d.roster.find((a) => a.yr === 1 && !d.roster.some((x) => x.first === a.first && x.last === o.mate?.last));
  for (const a of d.roster) a.buy = clamp(a.buy + NAME_BUY, 0.05, 1);
  d.ran = yourRunning(c);
  if (o.yours) d.recs = { ...yourMarks(c) };
  if (kid && o.mate) {
    kid.last = o.mate.last;
    note(d, `${fullName(kid)}, a freshman, is from the same family as your old teammate ${shortName(o.mate)}.`);
  }
  return saveDynasty(d) ? { d, kin: kid ? fullName(kid) : '' } : null;
}
