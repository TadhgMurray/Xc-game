// Schools change with success. At the end of each year a college's cross country results (team places at
// its national and conference championships, the final ranking, its runners' national titles and
// All-American finishes) add up to a season's worth of success. Prestige moves first: a point for a
// good season, two or three for a great one, and less the higher it already is. Success is also
// banked, and every six points of it pays for better facilities (one level, up to elite). A national
// team title lifts academics and campus life a point (applications rise, the campus has a buzz), but
// no more than five points in all. Two seasons running without any of it and prestige slips a point
// a season. Each change comes with a line saying why. A career keeps these changes for its own
// school in c.schools (programs.js adjusted applies them); a coaching save keeps its own school's in
// d.school, alongside the prestige it always had.

import { clamp, hashStr } from '../util.js';
import { facilitiesLabel, DIVISIONS } from './programs.js';

/** @typedef {import('./programs.js').SchoolAdj} SchoolAdj */
/** @typedef {import('./programs.js').Div} Div */

/** A facilities level's effect on injury risk (1 basic to 4 elite). */
export const FAC_RISK = [1, 1, 0.93, 0.85, 0.8];
/** Success a facilities upgrade costs. */
export const UPGRADE = 6;
/** The places that make an All-American at each division's national championship. @type {Record<Div, number>} */
export const ALL_AMERICAN = { D1: 40, D2: 40, D3: 40, NAIA: 30, J1: 15, J2: 25, J3: 15, CA: 14, NW: 7 };

/**
 * @typedef {{ team?: number | null, conf?: number | null, best?: number | null, aa?: number, rank?: number,
 *   title?: boolean }} Season what a school did: its team place at nationals and at the conference meet, its
 *   best runner's place at nationals, how many All-Americans, the final ranking, a national title
 */
/**
 * What a season was worth, with the reasons in words.
 * @param {Season} s @param {Div} div
 * @returns {{ pts: number, why: string[] }}
 */
export function seasonSuccess(s, div = 'D1') {
  const champ = DIVISIONS[div].champ;
  /** @type {string[]} */
  const why = [];
  let pts = 0;
  const t = s.team ?? null;
  if (t === 1) { pts += 3; why.push(`the team title at the ${champ}`); }
  else if (t && t <= 4) { pts += 2; why.push(`${ord(t)} as a team at the ${champ}`); }
  else if (t && t <= 10) { pts += 1; why.push(`a top-ten team finish at the ${champ}`); }
  else if (t) { pts += 0.5; why.push(`a team place at the ${champ}`); }
  if (s.conf === 1) { pts += 0.5; why.push('a conference team title'); }
  if (s.best === 1) { pts += 1.5; why.push('an individual national champion'); }
  else if ((s.aa ?? 0) > 0) {
    pts += Math.min(1.5, 0.5 * (s.aa ?? 0));
    why.push((s.aa ?? 0) > 1 ? `${s.aa} All-Americans` : 'an All-American');
  }
  if (s.rank && s.rank <= 10 && !t) { pts += 0.5; why.push(`a top-ten final ranking`); }
  return { pts, why };
}
/** @param {number} n */
const ord = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/**
 * A season's change to a school: prestige, the facilities bank and level, and (after a national title)
 * academics and campus life. Changes `adj` in place and returns what changed, with lines that say why.
 * @param {SchoolAdj} adj the school's changes so far (p: prestige, f: facilities, a: academics, l: campus life)
 * @param {{ name: string, prestige: number, facilities: number, div?: Div, season: Season,
 *   prestigeMoves?: boolean, own?: boolean }} o own: the coach spends the money (upgrades.js), so nothing is banked; prestige and facilities as they stand now; prestigeMoves: false when the
 *   caller moves prestige itself (coach mode)
 * @returns {{ dp: number, df: number, da: number, dl: number, lines: string[] }}
 */
export function schoolSeason(adj, { name, prestige, facilities, div = 'D1', season, prestigeMoves = true, own = false }) {
  const { pts, why } = seasonSuccess(season, div);
  /** @type {string[]} */
  const lines = [];
  let dp = 0, df = 0, da = 0, dl = 0;
  const reasons = why.length ? `: ${why.join(', ')}` : '';
  if (pts > 0) {
    adj.bad = 0;
    // harder to climb from the top: a 95 needs a title to move
    const step = 1.5 + Math.max(0, prestige - 80) / 8;
    dp = clamp(Math.floor(pts / step), 0, 3);
    if (prestige + dp > 99) dp = Math.max(0, 99 - prestige);
  } else {
    adj.bad = (adj.bad ?? 0) + 1;
    if (adj.bad >= 2 && prestige > 35) dp = -1;
  }
  if (prestigeMoves && dp) {
    adj.p = (adj.p ?? 0) + dp;
    lines.push(dp > 0 ? `${name}'s prestige rose from ${prestige} to ${prestige + dp}${reasons}.`
      : `${name}'s prestige slipped from ${prestige} to ${prestige - 1}: ${adj.bad} seasons in a row without a team at nationals, a conference title or an All-American.`);
  } else if (prestigeMoves && pts > 0) lines.push(`${name}'s prestige holds at ${prestige}${reasons}; it takes more to move it from here.`);
  // success is banked toward facilities: boosters and the athletic department pay for what wins
  const bank = (adj.bank = own ? 0 : +((adj.bank ?? 0) + pts).toFixed(2));
  if (own) df = 0;
  else if (bank >= UPGRADE && facilities < 4) {
    adj.bank = +(bank - UPGRADE).toFixed(2);
    adj.f = (adj.f ?? 0) + 1; df = 1;
    lines.push(`Success paid for better facilities at ${name}: now ${facilitiesLabel(facilities + 1).toLowerCase()} (fewer injuries).`);
  } else if (pts > 0 && facilities < 4) {
    lines.push(`Facilities fund: ${Math.min(100, Math.round((bank / UPGRADE) * 100))}% of the way to an upgrade.`);
  }
  if (season.team === 1) {
    if ((adj.a ?? 0) < 5) { adj.a = (adj.a ?? 0) + 1; da = 1; }
    if ((adj.l ?? 0) < 5) { adj.l = (adj.l ?? 0) + 1; dl = 1; }
    if (da || dl) lines.push(`The national title put ${name} in the news: applications are up and the campus is buzzing (academics and campus life up a point).`);
  }
  return { dp: prestigeMoves ? dp : 0, df, da, dl, lines };
}

/**
 * A high school's standing in a career (fixed for each school): its program's prestige (42 to 80; a strong
 * program has a stronger team around you) and facilities (better ones, fewer injuries).
 * @param {string | null | undefined} short the school's short name
 * @returns {{ prestige: number, facilities: number }}
 */
export function hsSchool(short) {
  const h = hashStr(`hs-school:${short ?? ''}`);
  const prestige = 42 + (h % 39);
  return { prestige, facilities: clamp(1 + Math.floor((prestige - 42) / 13 + ((h >>> 8) % 3) / 3), 1, 3) };
}

/**
 * The off-season page tells all of a school's year, with why. The diary keeps what changed, in a word: '' for nothing.
 * @param {string} t a line from schoolSeason
 */
export const diaryLine = (t) => (/prestige holds at|^Facilities fund/.test(t) ? '' : t.replace(/( from \d+ to \d+): .*/, '$1.'));
