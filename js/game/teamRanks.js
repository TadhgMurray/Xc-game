// How a college team ranks, and would with one more runner on it; and the teams it most wants to beat.

import { RIVALRIES } from '../data/rivalries.js';
import { programById, programRoster, programsFor, rosterStrength, seasonStrengths, divOf, hasTeam } from './programs.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./programs.js').Program} Program */

const PAIRS = RIVALRIES.split(';').map((x) => x.split(' '));
/** A school's own rivals, two at most: none for the many where it isn't well known. @param {Program} p @param {Career['sex']} sex @returns {Program[]} */
export function rivalsOf(p, sex) {
  const ids = PAIRS.flatMap(([a, b]) => (a === p.short ? [b] : b === p.short ? [a] : []));
  return [...new Set(ids)].flatMap((s) => { const q = programById(`c${s}`); return q && hasTeam(q, sex) ? [q] : []; }).slice(0, 2);
}

/** Where a team ranks in its division's preseason poll, 0 when it has no team. @param {Career} c @param {Program} p @param {number} season @param {number} [more] strength it would gain */
export function rankOf(c, p, season, more = 0) {
  const str = seasonStrengths(c.seed, season, c.sex, c.schools), mine = str[p.id];
  return mine === undefined ? 0 : 1 + programsFor(c.sex, divOf(p)).filter((x) => x.id !== p.id && str[x.id] > mine + more).length;
}
/** The same with you on the team next season. @param {Career} c @param {Program} p @param {number} season */
export function rankWith(c, p, season) {
  const team = programRoster(c.seed, p, c.sex, season);
  return rankOf(c, p, season, Math.max(0, rosterStrength([...team, c.ath]) - rosterStrength(team)));
}
