// A career's jump, throw, multi, sprint or hurdles race, played (tfHub.js): who is in it as the career has them, on the meet's own track, and
// everybody's results handed back, so the career's page has the ones that were just seen.
import { hashStr, RNG } from '../util.js';
import { courseById } from '../data/courses.js';
import { isSprint } from '../data/sprints.js';
import { makeAthlete } from '../sim/athlete.js';
import { venueCourse } from '../game/track.js';
import { recordEvent } from '../game/eventBook.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Course} Course */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** @typedef {import('../game/fieldMeet.js').Who} Who */
/** @typedef {ReturnType<typeof import('../game/tfCareer.js').eventSetup>} CareerEvent */
/** @typedef {import('../game/tfMeets.js').Given} Given */

/** the stadium: the meet's own, or one like it @param {CareerEvent} s @returns {Course} */
function trackOf({ meet, indoor }) { const c = venueCourse(meet); return /** @type {Course} */ (c.track && !!c.indoor === indoor ? c : courseById(indoor ? 'armory' : 'hayward')); }
const PLAIN = ['#2f6fb3', '#c8452e', '#3b8a4e', '#6b4fa0', '#d9a21b', '#23344f'];
/** a career's people with all the pictures and the races ask of them, you first @param {CareerEvent} s @returns {Who[]} */
export function peopleOf({ me, ath, team, others, divKey }) {
  return [{ ...me, ...(team ? { team } : {}) }, ...others].map((x, i) => {
    const plain = makeAthlete(new RNG(hashStr(`${x.id}:${x.last}:${i}`)), { sex: x.sex, level: 45 }), own = i ? {} : ath;
    const of = x.team ?? /** @type {import('../sim/types.js').Team} */ (/** @type {unknown} */ ({ id: `u${i}`, name: 'Unattached', short: 'UNA', colors: [PLAIN[i % PLAIN.length], '#ffffff'] }));
    return { ath: /** @type {Who['ath']} */ (/** @type {unknown} */ ({ ...plain, ...own, id: i ? x.id : 'me', first: x.first, last: x.last, sex: x.sex, a: x.a, tf: x.tf, divKey })), teamId: of.id, team: /** @type {Who['team']} */ (of) };
  });
}
/** @param {CareerEvent} s @returns {import('../game/fieldMeet.js').Meet} */
export function meetFor(s) {
  const seed = s.seed >>> 0, wind = s.indoor ? 0 : Math.round(new RNG(seed ^ 0x77).normal(0.4, 0.9) * 10) / 10;
  return { me: 0, meetName: s.meet.name, setup: { ev: s.ev, divKey: s.divKey, indoor: s.indoor, state: s.state, seed, wind, entrants: peopleOf(s) } };
}
/** a finished event's rows as the career takes them @param {Row[]} rows @returns {Given | null} */
export function givenOf(rows) {
  const mine = rows.find((r) => r.i === 0); if (!mine) return null;
  return { ...mine, rest: Object.fromEntries(rows.filter((r) => r.i).map((r) => [r.i, r])) };
}
/** Play it. Null: they left it, and it's worked out. @param {App} app @param {CareerEvent} s @returns {Promise<Given | null>} */
export async function playCareerEvent(app, s) {
  const meet = meetFor(s), course = trackOf(s);
  if (isSprint(s.ev)) {
    const { runPart } = await import('./fieldRuns.js'), rows = await runPart(app, { meet, ev: s.ev, seed: meet.setup.seed, slow: 0, course, name: meet.meetName });
    return rows && givenOf(Object.values(rows));
  }
  const { playField } = await import('./field.js'), f = await playField(app, meet, course);
  if (!f) return null;
  if (s.meet.course === course.id) { try { recordEvent(f, { course, entrants: meet.setup.entrants, me: 0, meetName: meet.meetName, career: s.career }); } catch (e) { console.warn('records', e); } }
  return givenOf(f.rows);
}
