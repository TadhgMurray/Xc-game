// Carry on to the next race: the training weeks between trained one after another, stopping as soon as
// something needs you (a sore leg, an injury, a letter, a question). The same weeks as pressed one at a time.
import * as K from './career.js';
import * as D from './manager.js';
import * as CE from './coachEvents.js';
import { weekDecision } from './workouts.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {NonNullable<ReturnType<typeof D.loadDynasty>>} Dynasty */
/** @typedef {ReturnType<typeof K.advanceWeek>} Report */
/** Why it stopped: the race is here, the season is over, or something needs you.
 * @typedef {'race' | 'over' | 'injury' | 'sore' | 'healed' | 'letter' | 'question' | 'team'} Why */

/** What needs you, in words. @type {Partial<Record<Why, string>>} */
const NEEDS = { injury: 'you\'re hurt', sore: 'something is sore', healed: 'you\'re healthy again', letter: 'there\'s news from a coach', question: 'there\'s a question for you', team: 'one of your runners needs you' };
/** What the week's report says when it stopped before the race ('' when it didn't). @param {Why} why */
export const stoppedLine = (why) => (NEEDS[why] ? `Stopped early: ${NEEDS[why]}.` : '');

/** After a week (its report, and what nextWeek said): is there a reason to stop here? @param {Career} c @param {Report} rep @param {string} st @returns {Why | null} */
export function stopAt(c, rep, st) {
  if (st === 'season-end') return 'over';
  if (rep.injured || (c.ath.injury > 0 && c.ath.body.inj && !c.ath.body.inj.chosen)) return 'injury';
  if (c.ath.body.flare || rep.body.some((l) => l.k === 'bad')) return 'sore';
  if (rep.healed) return 'healed';
  if (bigNews(c)) return 'letter';
  if (raceNow(c)) return 'race';
  const ev = c.ath.injury > 0 ? null : weekDecision(c, K.thisWeek(c));
  return ev?.id && !ev.choice ? 'question' : null;
}
/** The same for a coach. @param {Dynasty} d @param {ReturnType<typeof D.advanceWeek>} rep @param {string} st @returns {Why | null} */
export function stopCoach(d, rep, st) {
  if (st === 'season-end') return 'over';
  // (one of the racing seven sore or hurt; on a big team somebody always is, and the report has them all)
  if (rep.fedUp.length || rep.quit.length || [...rep.injuries, ...rep.sore].some((a) => d.lineup.includes(a.id))) return 'team';
  if (CE.eventOf(d)) return 'question';
  const e = D.current(d);
  return e.type === 'meet' && !D.meetSkipped(d, e) ? 'race' : null;
}
/**
 * An offer, or the first letter anyone has sent. (By junior year a letter comes most weeks: those are in the report
 * and on the bar, and don't stop you.)
 * @param {Career} c
 */
function bigNews(c) {
  const news = c.news ?? [];
  if (news.some((t) => /\boffer(s|ed)?\b/i.test(t) && !/^No offers/.test(t))) return true;
  return news.some((t) => /recruiting letter/.test(t)) && Object.keys(c.recruit?.letters ?? {}).length <= news.length;
}
/** @param {Career} c */
const raceNow = (c) => { const e = K.weekNow(c); return e.type === 'meet' && !K.meetSkipped(c, e); };

/** Train on to the next race. `each`: told of every week trained. @param {Career} c @param {(rep: Report) => void} each @returns {{ st: string, why: Why }} */
export function carryOn(c, each) {
  for (;;) {
    const rep = K.advanceWeek(c), st = K.nextWeek(c), why = stopAt(c, rep, st);
    each(rep);
    if (why) return { st, why };
  }
}
/** @param {Dynasty} d @param {(rep: ReturnType<typeof D.advanceWeek>) => void} each @returns {{ st: string, why: Why }} */
export function carryTeam(d, each) {
  for (;;) {
    const rep = D.advanceWeek(d), st = D.nextWeek(d), why = stopCoach(d, rep, st);
    each(rep);
    if (why) return { st, why };
  }
}

/**
 * The next race from this week on (this week's own too), and the weeks of training before it.
 * @param {Career | Dynasty} s @param {number} [from] the week to look from @returns {{ name: string, week: number, gap: number } | null}
 */
export function nextRace(s, from = s.wi) {
  const skipped = 'ath' in s ? (/** @type {any} */ e) => K.meetSkipped(s, e) : (/** @type {any} */ e) => D.meetSkipped(s, e);
  const i = s.sched.findIndex((e, k) => k >= from && e.type === 'meet' && !skipped(e)), e = s.sched[i];
  return e?.type === 'meet' ? { name: e.meet.name, week: e.week, gap: i - from } : null;
}
/** @type {[RegExp, string][]} */
const SHORT = [[/^Season opener$/, 'the opener'], [/^(Conference|League) (indoor )?championship$/, 'the conference'], [/^State (indoor )?championship$/, 'State'], [/^National championship$/, 'Nationals'],
  [/^NCAA .*First Round$|^First Round$/, 'the First Round'], [/^NCAA /, 'NCAAs'], [/regional$/i, 'the regional'], [/^Sectional$/, 'the sectional'], [/^World Championships$/, 'Worlds'], [/ (Indoor )?(Invitational|Classic|Championships?|Challenge)$/i, '']];
/** a meet's name for a button: "Van Cortlandt", "State" @param {string} name */
export function shortMeet(name) {
  const by = SHORT.find(([re]) => re.test(name)), t = by ? by[1] || name.replace(by[0], '') : name;
  return t.length > 22 ? 'the next race' : t;
}
/**
 * What the results of a race offer: the next one, and a button that trains the weeks before it. The race must be saved and
 * the week moved on.
 * @param {ReturnType<typeof nextRace>} nx @param {Why | null} why a reason to go back to the team first @param {string} plan the week's plan, "Threshold, 35 miles."
 * @returns {{ title: string, line: string, more?: string, label?: string } | null}
 */
export function offer(nx, why, plan) {
  if (!nx || why === 'over') return null;
  const title = `Next: ${nx.name}`;
  if (why && why !== 'race') return { title, line: `First, ${NEEDS[why]}.` };
  if (!nx.gap) return { title, line: 'Next week.' };
  const between = nx.gap === 1 ? 'One training week first' : `${nx.gap} training weeks first`;
  return { title, line: `${between}: ${plan.charAt(0).toLowerCase()}${plan.slice(1)}`, more: 'It stops early if something needs you.', label: `Train, and on to ${shortMeet(nx.name)}` };
}
/** The button for the week's bar when more than one week of training is ahead, or no more races. @param {Career | Dynasty} s */
export function carryLabel(s) {
  const nx = nextRace(s);
  if (nx) return nx.gap > 1 ? `On to ${shortMeet(nx.name)}` : '';
  return s.sched.length - s.wi > 1 ? 'Finish the season' : '';
}
