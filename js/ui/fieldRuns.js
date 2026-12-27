// The runs of a multi, run: the sprints and hurdles on their own screen (sprintScreen.js), the 800, 1000 and 1500 as any race on the track is.
// Everybody in it is as good at each as their ratings have them (eventRatings.js), so a run played and one decided come from the same numbers.
import { clamp, RNG } from '../util.js';
import { isSprint } from '../data/sprints.js';
import { divOf, normalMark } from '../sim/eventRatings.js';
import { sprintAbility } from '../sim/meetEvent.js';
import { Race } from '../sim/race.js';
import { runSprintOut } from '../sim/sprintRace.js';
import { lanesOf, SprintMeet } from '../game/sprintMeet.js';
import { estimate } from '../game/trackEstimate.js';
import { scoringFor } from '../game/fields.js';
import { runSprint, sprintWay } from './sprintScreen.js';
import { raceCode } from './quick.js';

/** @typedef {import('../game/fieldMeet.js').Meet} Meet */
/** @typedef {import('../game/fieldMeet.js').Who} Who */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** what to run, and what it's called; slow: how much the legs of this multi so far add to your time, a part of it
 * @typedef {{ meet: Meet, ev: number, seed: number, slow: number, course: import('./screenTypes.js').Course, hour?: string, name: string }} Run */
/** @typedef {Record<number, Row>} Rows the rows of those who ran it, by who they are in the multi */

/** Run it. Null: they left it, and it's decided for them. @param {import('./screenTypes.js').App} app @param {Run} o @returns {Promise<Rows | null>} */
export const runPart = (app, o) => (isSprint(o.ev) ? sprintPart(app, o) : distancePart(app, o));

/** who runs with you: you first, then those nearest you in it, as far as there are lanes @param {Run} o @param {number} n @returns {number[]} */
function heat(o, n) { const { me, setup } = o.meet, mine = worthOf(o, me); return [me, ...setup.entrants.map((_, i) => ({ i, d: Math.abs(worthOf(o, i) - mine) })).filter(({ i }) => i !== me).sort((a, b) => a.d - b.d).map(({ i }) => i)].slice(0, n); }
/** what somebody is good for in it, s @param {Run} o @param {number} i */
const worthOf = ({ meet, ev, slow }, i) => (normalMark(meet.setup.entrants[i].ath, ev, { divKey: meet.setup.divKey }) ?? 0) * (i === meet.me ? 1 + slow : 1);

/** a sprint's meet with the multi's own people in it, one race of it */
export class PartMeet extends SprintMeet {
  /** @param {import('../game/sprintMeet.js').MeetSetup & { people: import('../game/sprintMeet.js').Entered[] }} o */
  constructor(o) { super(o); this.people = o.people; }
  /** (called while the meet is being made, before `people` is set) */
  enter() { const { people } = /** @type {{ people: import('../game/sprintMeet.js').Entered[] }} */ (/** @type {unknown} */ (this.o)); for (const e of people) this.teams[e.teamId] = e.team; return people; }
}
/** @param {Run} o @returns {{ race: PartMeet, who: number[] }} */
export function sprintOf(o) {
  const { meet, ev, course } = o, luck = new RNG(o.seed ^ 0x5d), who = heat(o, lanesOf(course, /** @type {any} */ (ev))), people = who.map((i) => { const e = meet.setup.entrants[i], w = worthOf(o, i), A = sprintAbility(e.ath, ev, meet.setup.divKey);
    // (the day they have, as sprintMeet.js has it; yours is as you are)
    const day = i === meet.me ? 1 : 1 + clamp(luck.normal(0, 1), -2, 2) * (A.sd / A.time) * 0.6; return { ath: e.ath, teamId: e.teamId, team: e.team, worth: w * day, mark: w }; });
  const me = { first: people[0].ath.first, last: people[0].ath.last, up: 0, team: people[0].team };
  return { who, race: new PartMeet({ course, ev: /** @type {any} */ (ev), divKey: meet.setup.divKey, way: sprintWay(), heats: 0, field: 0, seed: o.seed, hour: /** @type {any} */ (o.hour), meetName: o.name, me, people }) };
}
/** a finished sprint's rows for the multi @param {PartMeet} race @param {number[]} who @returns {Rows} */
export const sprintRows = (race, who) => Object.fromEntries((race.finished?.rows ?? []).map((r) => [who[r.i], { ...r, i: who[r.i], place: null }]));
/** @param {import('./screenTypes.js').App} app @param {Run} o @returns {Promise<Rows | null>} */
function sprintPart(app, o) {
  const { race, who } = sprintOf(o);
  return new Promise((ok) => { runSprint(app, race, { onDone: () => ok(null), over: () => ok(sprintRows(race, who)) }); });
}
/** a sprint of a multi with nobody at the button, for the tests @param {Run} o @returns {Rows} */
export function sprintAlone(o) { const { race, who } = sprintOf(o), r = race.race(); r.auto(); runSprintOut(r); race.close(r); return sprintRows(race, who); }

/**
 * Somebody as the distance races know them: as strong as it takes to run what they are good for, alone and evenly.
 * @param {Run} o @param {number} i
 */
export function runnerOf(o, i) {
  const e = o.meet.setup.entrants[i], { tier, sex } = divOf(o.meet.setup.divKey), want = worthOf(o, i); let lo = 1, hi = 99, ath = e.ath;
  for (let k = 0; k < 9; k++) {
    const l = (lo + hi) / 2, a = { ...e.ath.a, end: l, spd: clamp(l - 3, 1, 99), kck: clamp(l - 3, 1, 99), iq: clamp(l, 30, 90), con: clamp(l, 30, 90) }; ath = { ...e.ath, a };
    const t = estimate({ sex: /** @type {any} */ (sex), tier: /** @type {any} */ (tier), ath: /** @type {any} */ (ath) }, o.ev, /** @type {any} */ (ath)); if (t === null || t > want) lo = l; else hi = l;
  }
  return ath;
}
/** @param {Run} o @returns {{ race: Race, who: number[] }} */
export function distanceOf(o) {
  const { meet, ev, course } = o, who = heat(o, ev === 800 ? 8 : 12), aths = who.map((i) => runnerOf(o, i)), teams = Object.fromEntries(who.map((i) => { const { team } = meet.setup.entrants[i]; return [team.id, team]; }));
  return { who, race: new Race({ course, divKey: meet.setup.divKey, distance: ev, entrants: who.map((i, k) => ({ ath: aths[k], teamId: meet.setup.entrants[i].teamId })), teams, playerIds: [aths[0].id], scoring: scoringFor(/** @type {any} */ (divOf(meet.setup.divKey).tier)), meetName: o.name, raceDay: true, goal: null, seed: o.seed, ...(o.hour ? { hour: /** @type {any} */ (o.hour) } : {}) }) };
}
/** as they were entered @param {Race} race */
const idsOf = (race) => race.cfg.entrants.map((e) => e.ath.id);
/** @param {Race} race @param {number[]} who @returns {Rows} */
export const distanceRows = (race, who) => Object.fromEntries(race.runners.map((r) => { const i = who[idsOf(race).indexOf(r.ath.id)], time = r.time == null ? null : Math.ceil(r.time * 100 - 1e-6) / 100; return [i, { i, place: null, time, ...(time === null ? { out: /** @type {const} */ ('dnf') } : {}) }]; }));
/** @param {import('./screenTypes.js').App} app @param {Run} o @returns {Promise<Rows | null>} */
async function distancePart(app, o) {
  const { race, who } = distanceOf(o), { runRace } = await raceCode();
  return new Promise((ok) => { runRace(app, { race, mode: 'player', continueLabel: 'Continue', quitLabel: 'Decide it for me', onDone: () => ok(distanceRows(race, who)), onQuit: () => ok(null) }); });
}
