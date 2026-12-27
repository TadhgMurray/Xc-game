// The weeks after State in a high school fall, as they are: a Nike Cross regional sends its best to Nike Cross Nationals at Glendoveer
// (the top two teams, and the first five runners not on one), and a week later one of Brooks' four regionals sends its first ten to
// the Brooks XC Championships at Balboa Park. California has no Nike regional: its State meet sends them. Brooks' regional in the West
// is the same day as Nike Cross Nationals, so nobody does both. Places at Balboa are also given by hand ("golden tickets").

import { sites } from './schedule.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./career.js').Meet} Meet */
/** @typedef {import('./career.js').SchedEntry} SchedEntry */
/** which regionals you run @typedef {'both' | 'nike' | 'brooks' | 'none'} Enter */

/** through from a Nike regional, and from a Brooks one */
export const NIKE = { teams: 2, indiv: 5 }, BROOKS = { indiv: 10 };
/** this high at Nike Cross Nationals gets a golden ticket, if you're not in already (the game's own rule: Brooks picks them by hand) */
const TICKET = 25;
/** you're entered in both, until you say otherwise, if you were this high at State */
const GOOD = 10;

/** @typedef {'Northeast' | 'South' | 'Midwest' | 'West'} BrooksRegion */
/** @type {Record<BrooksRegion, { course: string, from: string[] }>} each Brooks regional: where, and the game's regions in it */
const BR = {
  Northeast: { course: 'holmdel', from: ['Northeast'] }, South: { course: 'mcalpine', from: ['South', 'Southeast'] },
  Midwest: { course: 'dannehl', from: ['Midwest', 'Heartland'] }, West: { course: 'mtsac', from: ['Northwest', 'California', 'Southwest'] },
};
/** states whose Brooks regional isn't their region's @type {Partial<Record<string, BrooksRegion>>} */
const ELSEWHERE = { CO: 'Midwest', MD: 'Northeast', DE: 'Northeast', DC: 'Northeast' };
/** @param {string} region @param {string} [state] @returns {BrooksRegion} */
export const brooksRegion = (region, state) => ELSEWHERE[state ?? ''] ?? /** @type {BrooksRegion[]} */ (Object.keys(BR)).find((k) => BR[k].from.includes(region)) ?? 'West';

/** A Nike Cross regional's name. (California has none: a team career's round there keeps a plain name.) @param {string} label */
export const nikeRegional = (label) => (label === 'California' ? 'California regional' : `Nike Cross ${label} Regional`);
/** A race for runners, not teams: you go alone. @param {{ key: string }} meet */
export const isBrooks = (meet) => meet.key === 'breg' || meet.key === 'brooks';

/** Who comes, in a few words. @param {{ nTeams?: number, solo?: { n: number } }} meet */
export const fieldLine = ({ nTeams = 0, solo }) => (!solo ? `${nTeams} teams` : nTeams ? `${nTeams} teams and ${solo.n} runners on their own` : `${solo.n + 1} runners, no teams`);

/** @param {number} week @returns {SchedEntry} */
const T = (week) => ({ week, type: 'train' });
/** @param {number} week @param {Meet} meet @returns {SchedEntry} */
const M = (week, meet) => ({ week, type: 'meet', meet });

/** @typedef {{ region: string, label: string, course: string, state?: string, solo?: boolean }} Place where you run, and (solo) whether it's a runner's own career: only that has Brooks */
/** @param {Place} R */
const goesByState = (R) => R.solo && R.region === 'California';
/**
 * Weeks 10 to 13. `ent`: the regionals you run. `nxn`: through to Nike Cross Nationals (null: not known yet).
 * @param {Place} R @param {Enter} [ent] @param {boolean | null} [nxn] @returns {SchedEntry[]}
 */
export function lateFall(R, ent = 'both', nxn = null) {
  const cal = goesByState(R), br = brooksRegion(R.region, R.state), west = br === 'West', nike = ent === 'both' || ent === 'nike';
  const bk = R.solo && (ent === 'both' || ent === 'brooks'), late = bk && west && (nxn === false || !(nike || cal));
  /** @param {number} w */
  const breg = (w) => M(w, { key: 'breg', name: `Brooks XC ${br} Championships`, course: BR[br].course, nTeams: 0, solo: { n: 120, up: -0.5, sd: 4.2, areas: BR[br].from },
    lvl: 9, champ: 'Brooks regional', needs: 'state', qualify: BROOKS });
  const nats = M(12, { key: 'nationals', name: 'Nike Cross Nationals', course: 'glendoveer', nTeams: 22, solo: { n: 45, up: 2, sd: 2.5 }, lvl: 15, champ: 'National', needs: cal ? 'cif' : 'regional' });
  return [
    nike && !cal ? M(10, { key: 'regional', name: nikeRegional(R.label), course: R.course, nTeams: 20, lvl: 9, champ: 'Regional', needs: 'state', qualify: NIKE }) : T(10),
    bk && !west ? breg(11) : T(11),
    late ? breg(12) : nats,
    ...(R.solo ? [M(13, { key: 'brooks', name: 'Brooks XC Championships', course: 'balboa', nTeams: 0, solo: { n: 49, up: 2, sd: 2.5 }, lvl: 15, champ: 'Brooks XC', needs: 'breg' })] : []),
  ];
}

// --- a runner's season ---------------------------------------------------------------
/** Is it a runner's own career (or one shared on a device)? A coached runner's, and an online team's, goes by the team's calendar. @param {{ coached?: boolean, mp?: object }} c */
export const ownFall = (c) => !c.coached && !(c.mp && !('slot' in c.mp));
/** Is this season's calendar one of these? (A season under way in an older save isn't, and ends as it began.) @param {{ tier?: string, part?: string, sched: SchedEntry[] }} c */
const real = (c) => c.tier === 'hs' && c.part !== 'track' && c.sched.some((e) => e.type === 'meet' && (e.meet.key === 'breg' || e.meet.name === 'Nike Cross Nationals'));
/** @param {Career} c @returns {Place} */
export const placeOf = (c) => ({ ...sites(c.region), state: c.state, solo: ownFall(c) });
/** The weeks still to come, by what's known now. @param {Career} c */
function settle(c) {
  const q = c.qual, R = placeOf(c), cal = goesByState(R), nxn = q[cal ? 'cif' : 'regional'];
  const list = lateFall(R, c.enter ?? 'both', nxn == null ? null : !!nxn), raced = c.sched[c.wi]?.week ?? 0;
  // (no week for a final you can't be in any more; in a shared career everyone's season is as long)
  const out = q.breg == null ? q.state === false || c.enter === 'nike' || c.enter === 'none' || (!!nxn && brooksRegion(R.region, R.state) === 'West' && c.results[`${c.season}:nationals`]) : !q.breg;
  if (out && !c.mp) list.pop();
  c.sched = [...c.sched.filter((e) => e.week < 10), ...list.map((e) => c.sched.find((x) => x.week === e.week && (e.week < raced || (e.week === raced && c.results[`${c.season}:${x.type === 'meet' ? x.meet.key : ''}`]))) ?? e)];
}
/** @typedef {(q: NonNullable<Meet['qualify']>) => import('./career.js').QualHow | null} How how you'd be through from the race just run, by these numbers */
/** After a race in the late fall: who goes where, and what's still to come. @param {Career} c @param {Meet} meet @param {How} how @param {string[]} lines */
export function afterFall(c, meet, how, lines) {
  if (!real(c) || !ownFall(c) || !['state', 'regional', 'breg', 'nationals'].includes(meet.key)) return;
  const place = c.results[`${c.season}:${meet.key}`]?.place ?? 999;
  if (meet.key === 'state') {
    c.enter = place <= GOOD ? 'both' : 'nike';
    if (goesByState(placeOf(c))) {
      const h = how(NIKE);
      c.enter = h || place <= GOOD ? 'both' : 'none'; c.qual.cif = !!h; c.qual.cifHow = h;
      if (!h) lines.push('Not enough to qualify for Nike Cross Nationals.');
      else lines.push(h === 'team' ? 'The team qualified for Nike Cross Nationals.' : 'You qualified for Nike Cross Nationals on your own.');
    }
  } else if (meet.key === 'nationals' && place <= TICKET && !c.qual.breg && c.enter !== 'nike' && c.enter !== 'none') {
    c.qual.breg = true; c.qual.bregHow = 'indiv';
    lines.push('Brooks gave you a golden ticket, a place in the Brooks XC Championships next week.');
  }
  settle(c);
}

/** What Coach asks the week after State: `all`, which regionals, `west`, Brooks' only (from California), or nothing. @param {Career} c */
export function askEnter(c) {
  if (!real(c) || !ownFall(c) || !c.enter || !c.qual.state || c.sched[c.wi]?.week !== 10) return null;
  if (!goesByState(placeOf(c))) return 'enter';
  return c.qual.cif ? null : 'enterWest';
}
/** @param {Career} c @param {string} k */
export function setEnter(c, k) { c.enter = /** @type {Enter} */ (k); settle(c); }
/** the question's words @param {Career} c */
export function enterText(c) {
  const R = placeOf(c), br = brooksRegion(R.region, R.state);
  if (goesByState(R)) return 'Coach can enter you in the Brooks regional at Mt. SAC in two weeks. The first ten go to San Diego.';
  return `You're through from State. Nike's regional is this Saturday, for Nike Cross Nationals in Portland. Brooks' is ${br === 'West' ? 'in two weeks, the day of Nationals,' : 'next Saturday,'} for the Brooks XC Championships in San Diego. Which ones?`;
}
