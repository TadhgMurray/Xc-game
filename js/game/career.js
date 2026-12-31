// Career mode: one athlete from freshman year through college to the senior ranks.

import { RNG, clamp, store, stop, ordinal } from '../util.js';
import { makeAthlete, ovr, physiology, fullName } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { HS_TEAMS } from '../data/names.js';
import { clubFor, realClubs } from './clubs.js';
import { BASE_LEVEL, teamFromTuple } from './fields.js';
import { seasonSchedule, collegeCareerSchedule, fixFields, DRIFT } from './schedule.js';
import {
  trainWeek, freshness, offseasonGrowth, MILES, ensureTrainingState, FOCUS, formLabel, ensureBody,
} from './training.js';
import * as W from './workouts.js'; // weeks of real sessions, workouts and the season plan
import {
  PROGRAMS, programsFor, programById, programTeam, upgradeCareerIds, trainingMods, coachPlan, programRoster,
  programFreshmen, seasonStrengths, rosterStrength, scholLabel, coachNames, legacyCoachNames, isFirst, prestigeMoves, seasonHas, asIn, programsIn, LAST_RESORT, adjusted, divOf,
  DIVISIONS, isJuco, yearsAt,
} from './programs.js';
import { regionOfState } from './homeState.js';
import { hsRegion } from './regions.js';
import { ownFall } from './hsFall.js';
import { schoolSeason, ALL_AMERICAN, hsSchool, FAC_RISK, diaryLine } from './schools.js';
import * as R from './recruiting.js';
import * as T from './track.js';
import { rateHistory } from './bests.js';
import * as RV from './rivals.js';
import { goodbyes } from './goal.js';
import { workEnd } from './yearWork.js';
import { settle, settleTrack } from './proLife.js';
import { fameDays, mendFame } from './followers.js';
import * as OF from './offers.js';
import { partHonors, honorText } from './awards.js';
import { markNew as markTour } from './tutorial.js';
import { endInjury, calmBody, trainMode } from './careerWeek.js';
import { squadFor } from './careerMeet.js';
import { packRow, packResults, unpackResults } from './savePack.js';
import * as TF from './tfCareer.js';
import { slotsFor } from './slots.js';
import { markStart } from './howFar.js';

export { recruitScore } from './recruiting.js';
export * from './careerWeek.js';
export * from './careerMeet.js';

// --- the save ----------------------------------------------------------------------------------
// Everything below is persisted in localStorage (harrier.career, or inside a shared, team or coach
// save): field names are the save format.
/**
 * @typedef {import('../sim/types.js').Tier} Tier
 * @typedef {'M'|'F'} Sex
 * @typedef {import('../sim/types.js').DivKey} DivKey
 * @typedef {import('../sim/types.js').Tactic} Tactic
 * @typedef {'xc'|'track'} Part
 * @typedef {'recruit'|'pro-decision'|'retire'|'offseason'|'portal'} Phase what the end of a season waits on
 * @typedef {'good'|'bad'|''} Mood a diary line's color
 * @typedef {'injured'|'resting'} Out not racing this week: hurt, or resting a niggle
 * @typedef {Out|'redshirt'|'not-selected'|'unattached'|'indiv'} RaceWhy
 * @typedef {'train'|'cross'|'rest'} NiggleMode
 * @typedef {'rest'|'cross'|'physio'} RehabPlan
 * @typedef {'full'|'partial'|'none'|'need'} Schol
 * @typedef {'team'|'atlarge'|'indiv'} QualHow
 * @typedef {'balanced'|'grinder'|'climber'|'kicker'|'mudder'} Archetype
 * @typedef {'walkon'|'prospect'|'phenom'} Talent
 * @typedef {import('../sim/types.js').KitStyle} KitStyle
 * @typedef {{end:number, spd:number, hil:number, mud:number, kck:number, iq:number, con:number}} Attrs
 * @typedef {{id:string, name:string, short:string, colors:string[], kitStyle?:KitStyle, region?:string,
 *   nation?:string, prestige?:number, conf?:string, scholarship?:string}} Team
 * @typedef {NonNullable<ReturnType<typeof programById>>} Program
 */
/**
 * An injury or a niggle, for the season summary.
 * @typedef {{kind:'injury', id:string, s:number, part?:Part, tier:Tier, w:number, type:string, site:string|null,
 *   side:string|null, weeks:number, cause:string|null, re:boolean, out:number|null,
 *   plans:Record<string, number>|null, early:number}
 * | {kind:'niggle', s:number, part?:Part, tier:Tier, w:number, site:string, side:string, level:number,
 *   why:string[], choice:NiggleMode|null}} BodyEvent
 * @typedef {{id?:string, type:string, site:string|null, side:string|null, left:number, total:number, done:number,
 *   plan:RehabPlan, chosen?:boolean, cause?:string|null, re?:boolean, s:number|null,
 *   plans?:Record<string, number>}} Injury
 * @typedef {object} Body niggles (`load` per site, 0-5) and injuries; the model is in training.js
 * @property {Record<string, number>} load
 * @property {Record<string, string>} side
 * @property {Record<string, Record<string, number>>} cause
 * @property {Record<string, number>} asked the niggle level already asked about, per site
 * @property {NiggleMode} mode
 * @property {string|null} modeSite
 * @property {{site:string, level:number, s:number, wi:number}|null} flare a site waiting on a decision
 * @property {BodyEvent[]} hist
 * @property {Injury|null} inj
 * @property {{site:string|null, type:string, early:number, said?:number, s:number, part:Part, wi:number, at?:number}|null} [back] (at: the career's week it was)
 * @property {Part|null} [part]
 * @property {string} [ankleSide]
 * @property {number} [spent]
 * @property {{s:number, w:number}} [lastRace]
 */
/**
 * A runner in a career (you, teammates, rivals): the sim's athlete with the training state
 * (training.js; only your own runner has a `body`) and their school year.
 * @typedef {import('../sim/types.js').Athlete & import('./training.js').TrainAthlete & {yr?:number, rival?:boolean}} Athlete
 * @typedef {Athlete & {body:Body}} Me the career's own runner: ensureBody has run (migrateCareer)
 */
/**
 * How a meet qualifies runners for the next: top places (per event, on the track), teams, at-large bids, a standard.
 * In a real state's rounds (homeState.js) also: any (the individual places count on a qualifying team or not), times that get
 * you in whatever the place, min (a place counts only with it), best (the season's best time counts), next (a time
 * lets in only this many more, the next to finish).
 * @typedef {{indiv?:number, teams?:number, atLarge?:number, field?:number, top?:number|Partial<Record<number, number>>,
 *   std?:string, any?:number, times?:Partial<Record<number, number>>, min?:Partial<Record<number, number>>, best?:number, next?:number}} Qualify
 */
/**
 * A meet on a calendar (cross country here and in schedule.js; indoor and outdoor track meets
 * in indoor.js and track.js have `track`).
 * @typedef {object} Meet
 * @property {string | null} [cls] and the class, as in js/data/stateMarks.js (none: the largest)
 * @property {string} key
 * @property {string} name
 * @property {string} course
 * @property {number} lvl
 * @property {number} [nTeams]
 * @property {boolean} [big]
 * @property {{n:number, up:number, sd:number, areas?:string[]}} [solo] runners who come alone, each from a school that isn't there: how many, how much better than the meet's level, how far apart, and from which regions
 * @property {string} [champ]
 * @property {string} [needs] the meet whose qualifying this one needs
 * @property {Qualify} [qualify]
 * @property {string} [st] a real state's own meet: its postal code (homeState.js)
 * @property {boolean} [open]
 * @property {boolean} [dl] a Diamond League meet: it asks for a time (diamond.js)
 * @property {number} [stars] how strong and big its field is, 1 to 5 (meetBook.js)
 * @property {'strong'|'weak'|'home'|'open'} [purse] a race a pro chose: its prize money, and what it does for them (proLife.js)
 * @property {string} [rather] the bigger meet the same weekend
 * @property {'region'|'conf'|'best'|'home'} [pool]
 * @property {string} [region]
 * @property {string} [host]
 * @property {boolean} [champDist]
 * @property {Partial<Record<string, number>>} [dists] how far, by sex, where it isn't the course's own race
 * @property {boolean} [clubs]
 * @property {'europe' | 'england'} [from] whose teams race it, when it's one place's (fields.js)
 * @property {number} [wide] how much further apart its runners are than usual (fields.js)
 * @property {boolean} [guest] a race you run as a guest, on no team
 * @property {boolean} [track]
 * @property {boolean} [indoor]
 * @property {boolean} [double]
 * @property {number} [depth]
 * @property {number[]} [offer]
 * @property {number|Partial<Record<number, number>>} [n] how many run each event (track)
 * @property {number} [teams]
 * @property {{name:string, place?:string}|null} [venue] a local track's name, on a stadium's layout
 * @property {number[]|Partial<Record<string, number[]>>} [events] the events it holds (track), by sex or for all
 * @property {boolean} [local]
 * @property {boolean} [banked]
 * @property {boolean} [invite]
 * @property {boolean} [intl]
 * @property {string[]} [relays]
 * @property {number} [relayLvl]
 * @property {number} [relayN]
 * @typedef {{week:number, type:'train', summer?:boolean} | {week:number, type:'meet', meet:Meet}} SchedEntry
 * @typedef {Extract<SchedEntry, {type:'meet'}>} MeetEntry a race week
 */
/**
 * A race in the history: cross country (recorded in careerMeet.js) or track (track.js).
 * @typedef {Pick<import('../sim/rating.js').Rating, 'pts'|'flat'|'ev'>
 *   & Partial<Pick<import('../sim/rating.js').Rating, 't5'|'k'|'day'>> & {est?:1}} Rating
 *   est: rated on the course's usual day; a manager's runners keep only pts, flat and ev
 * @typedef {{s:number, tier:Tier, year:number, week:number, meet:string, key:string, course:string, dist:number,
 *   of:number, place?:number|null, cp?:number, rating?:Rating|null, fell?:number, hurt?:number, unattached?:boolean,
 *   form?:number, open?:boolean, jv?:boolean, firsts?:string}} ResultBase
 *   jv: run in the JV race; firsts: what it was the first of, a line each, said on the results (varsity.js)
 * @typedef {'injured'|'resting'|'redshirt'|'notinvited'|'none'|'dnq'|'notset'|'scratched'} TrackWhy why you didn't race a track meet
 * @typedef {ResultBase & {time?:number, teamPlace?:number|null, teamScore?:number|null, teams?:number,
 *   win?:number|null, why?:RaceWhy, track?:undefined, indoor?:undefined,
 *   event?:undefined, venue?:undefined, relay?:undefined, pr?:undefined, sb?:undefined, split?:undefined}} XcResult
 * @typedef {ResultBase & {track:true, venue:string, indoor?:true, event:number|string, time?:number|null,
 *   teamPlace?:null, teams?:number, win?:number|null,
 *   why?:TrackWhy, pr?:boolean, sb?:boolean, double?:boolean, relay?:string, leg?:number, split?:number|null}} TrackResult
 * @typedef {XcResult|TrackResult} Result (a manager's runners keep no team fields on cross country rows)
 * @typedef {{ev:number|string, place?:number|null, time?:number|null, of?:number, pr?:boolean, relay?:boolean}} EventDone
 * @typedef {{s:number, tier:Tier, year:number, week:number, meet:string, key:string, track:true, place:null,
 *   why:TrackWhy, events:[]}} TrackMiss a track meet you didn't race
 * @typedef {XcResult|(TrackResult & {events:EventDone[]})|TrackMiss} MeetResult a meet's result in `results`
 */
/**
 * @typedef {{focus:string, miles:number, auto?:boolean, through?:boolean, doubles?:boolean,
 *   swaps?:Partial<Record<string, string>>, strides?: boolean, reps?: Partial<Record<string, number>>}} Plan
 * @typedef {{s:number, w:number, text:string, kind:Mood}} LogLine
 * @typedef {{t:string, k?:Mood, w?:number}} Line a line of a week's or a race's report
 * @typedef {{s:number, tier:Tier, title:string, place:number, label:string, team?:boolean, track?:boolean}} Trophy
 * @typedef {import('./rivals.js').Rival} Rival
 * @typedef {import('./track.js').TrackState} TrackState
 * @typedef {{id:string, slot:number, fseed:number}} SharedLink a shared career (mpCareer.js)
 * @typedef {{id:string, team:string, rec:number, set:number, cal:import('./teamCareer.js').Cal,
 *   fseed:number, was?:boolean}} TeamLink a team career (teamCareer.js); was: begun under the weather of before (sim/forecast.js)
 * @typedef {{f:number, fit:number, fat:number}} Form
 */
/**
 * @typedef {object} Career
 * @property {number} v
 * @property {number} seed
 * @property {Me} ath
 * @property {Sex} sex
 * @property {string} region the high school region
 * @property {string} [state] the state you go to high school in, by postal code (none: a career from before states)
 * @property {import('./hsFall.js').Enter} [enter] the regionals after State this fall (hsFall.js)
 * @property {Archetype} archetype
 * @property {Talent} talent
 * @property {Tier} tier
 * @property {number} year
 * @property {number} season
 * @property {number} wi this week's index in `sched`
 * @property {Part} part
 * @property {import('./tfGroups.js').Grp} [grp] the event group, for a career that isn't in distance (tfCareer.js)
 * @property {number} [allEv] the season from which a track team's score is every event's (new careers: the first)
 * @property {import('./tfCareer.js').TfState} [tf] and its season, plan and rivals
 * @property {Team} team
 * @property {Athlete[]} mates
 * @property {import('./trial.js').Trial} [trial] the season's race for the last places on the team
 * @property {import('./followers.js').Fame} [fame] followers, deals and the money from them: only your own career
 * @property {import('./myMeets.js').Asked} [ask] the meet you suggested to Coach this season (myMeets.js)
 * @property {import('./proLife.js').Winter} [pro] a pro's winter: races, contract and money
 * @property {Partial<import('./offers.js').Deal> & { job?: import('./offers.js').Job }} [signed] what you signed as you turned pro, until the first winter starts
 * @property {{ s: number, by: Record<string, number[]> }} [ran] the college season's last three cross country races, as places on the team
 * @property {import('./goal.js').SeasonGoal} [goal] your own goal for the season
 * @property {{ s: number, list: import('./goal.js').Bye[] }} [byes] the seniors who left before season s
 * @property {Record<string, string>} coaches college coaches' names, by program
 * @property {Plan} plan
 * @property {SchedEntry[]} sched
 * @property {Partial<Record<string, MeetResult>>} results by `season:meet key`
 * @property {Record<string, boolean|string|null>} qual meet key: qualified; meet key + 'How': how (a QualHow); + 'Miss': why not, for a real state's round; + 'In': the teams through to a college's nationals, by id
 * @property {Record<string, {time:number, s:number, meet:string}>} prs course PRs, by `course:distance`
 * @property {Result[]} history
 * @property {Trophy[]} trophies
 * @property {LogLine[]} log
 * @property {Record<string, import('./rivals.js').H2H | undefined>} h2h
 * @property {Rival[]} rivals
 * @property {import('./chute.js').Spoken} [chute] what you've said in the finish chute this season
 * @property {import('./interview.js').Press} [press] this season's interviews
 * @property {Rival[]} exRivals
 * @property {{name:string, short:string, mate?:{first:string, last:string}}} [from] the high school you left (oldSchool.js)
 * @property {{s:number, w:number, t?:1, i?:1, fit:number, fat:number, f:number}[]} formHist
 * @property {string[]} news
 * @property {Phase|null} [phase]
 * @property {boolean} [coached] an athlete in a coach's save (coach.js), which saves it
 * @property {SharedLink|TeamLink} [mp]
 * @property {string} [oil] the week it was used (oil.js)
 * @property {import('./ivy.js').Ivy} [ivy] a rash from a flooded meet (ivy.js)
 * @property {string|null} [prog] the college program
 * @property {Schol} [schol]
 * @property {{season:number, sch?:Record<string, {p:number}>, str?:Record<string, number>, adj:Record<string, number>, base?:number,
 *   baseFor?:string}|null} [col] the season's poll adjustments, and what its programs' strengths are worked out from (colStr): schools'
 *   prestige moved as the season began (sch); a season begun before every college was in the game has them written out (str)
 * @property {number} [colSeasons]
 * @property {number} [colStart]
 * @property {boolean} [redshirt]
 * @property {boolean} [rsUsed]
 * @property {number} [juco] the last season at a junior college, for a runner who has moved on from one
 * @property {number} [transfers]
 * @property {{offers:{pid:string, schol:Schol, walkOn?:boolean}[], back:Schol|undefined, spot:number}|null} [portal]
 * @property {Out|null} [weekOut]
 * @property {boolean|null} [weekInjured]
 * @property {{ pen: number, why: string[] } | null} [weekHurt] what this week's race is run on (a sore site, an injury come back from early)
 * @property {number} [peak]
 * @property {number} [weeks] weeks played, all told
 * @property {Form|null} [raceForm]
 * @property {Form & {s:number, w:number, meet:string, t?:1}} [lastRaceForm] t: on the track
 * @property {RaceWhy|null} [raceWhy]
 * @property {boolean} [raceJv] the race just made is the meet's JV race (varsity.js)
 * @property {import('./early.js').Early|null} [early] turned pro straight from high school
 * @property {number} [study] go to college when this season ends (a pro who skipped it)
 * @property {number} [seven] the season you made the seven, having raced JV
 * @property {{pen:number, why:string[], s:number, wi:number}|null} [raceHurt]
 * @property {Record<string, boolean>} [skip] meets a coach skips
 * @property {number} [fragile]
 * @property {TrackState} [track]
 * @property {'hs' | 'college'} [ended] the page at the end of it has been read (ui/careerEnds.js)
 * @property {Record<string, Attrs>} [began] the ratings each part of a season began with, by `season:part` (howFar.js)
 * @property {boolean} [over]
 * @property {{ s: number, k: import('./yearWork.js').Work }} [work] what a pro works on this year (yearWork.js)
 * @property {import('./stillToDo.js').Chase} [chase] what a pro is chasing (stillToDo.js)
 * @property {{t:string, s:number}[]} [chased] what they chased and did
 * @property {number} [last] the season you've said is your last (pastRunners.js)
 * @property {string|null} [profile]
 * @property {number} [joinedAt]
 * @property {string} [slot] the save slot it lives in (slots.js)
 * @property {import('./tutorial.js').Tut} [tut]
 * @property {import('./recruiting.js').Recruit} recruit high school recruiting (recruiting.js)
 * @property {number|null} [coachRest] a coach's athlete sitting out this season (coach.js)
 * @property {Partial<Record<string, import('./programs.js').SchoolAdj>>} [schools] how colleges have changed in
 *   this save (prestige, facilities, academics, campus life), by program id: schools.js
 * @property {{k:string, eff:number, temp:number}|null} [raceWarm] the warm-up before this week's race (workouts.js)
 */
/**
 * A save as read back: any field may be missing or odd.
 * @template T
 * @typedef {{[K in keyof T]?: T[K] | null}} Saved
 */
/**
 * A race (sim/race.js), and its runners.
 * @typedef {import('../sim/types.js').Runner} RaceRunner
 * @typedef {import('../sim/race.js').Race} RaceLike
 * @typedef {{team:Team, athletes:import('../sim/types.js').Athlete[], extra?:Partial<Record<string, import('./fields.js').Extra>>,
 *   indiv?:boolean}} Include
 */

const KEY = 'harrier.career';
/** A line about a career for the save picker. @param {Saved<Career> | null} c
 * @returns {import('./slots.js').SlotSum | null} */
function slotSummary(c) {
  const ath = c?.ath, team = c?.team;
  if (!isObj(ath) || !isObj(team)) return null;
  const level = c?.over || c?.phase === 'retire' ? 'Retired' : classLabel(/** @type {Career} */ (c));
  return { name: fullName(ath), line: String(team.name), more: `${level}, season ${Number(c?.season) || 1}`,
    color: team.colors?.[0] ?? '#222', prof: c?.profile ?? null };
}
/** the player's careers: up to five, one at a time under KEY (slots.js) */
export const careerSlots = slotsFor(KEY, slotSummary);
/** the career being played (each loaded career knows its slot, so it saves back there) @returns {Career|null} */
export const loadCareer = () => migrateCareer(careerSlots.mark(store.get(KEY)));
// Other modules join in on meets: `field` adds runners to a cross country field before it is filled
// (league.js); `recorded` hears a result.
/** @type {{field: ((c:Career, meet:Meet, include:Include[], o:{divKey:string, team:Team}) => void) | null,
 *   recorded: ((c:Career, race:RaceLike, meet:Meet, entry:XcResult) => void) | null}} */
export const hooks = { field: null, recorded: null };
// a shared or a team career is saved with the rest of its save, by the hook that save sets
/** @type {((c:Career) => unknown)[]} */
const sharedSaves = [];
/** @param {(c:Career) => unknown} fn */
export const setSharedSave = (fn) => { sharedSaves.push(fn); };
/** @param {Career} c */
export const saveCareer = (c) => {
  if (c.coached) return false;
  return c.mp ? sharedSaves.some((fn) => !!fn(c)) : careerSlots.save(c, () => packCareer(c));
};
/**
 * The career as written to a save (its own, or a shared, team or coach save): `results` point into
 * `history`, times to the hundredth, and high school recruiting cut down once it is over
 * (savePack.js). migrateCareer reads it back. The career itself is left alone.
 * @param {Career} c @returns {Career}
 */
export function packCareer(c) {
  if (!isObj(c) || !Array.isArray(c.history) || !isObj(c.results)) return c;
  /** @type {Career} */
  const out = { ...c, history: c.history.map(packRow),
    results: /** @type {Career['results']} */ (packResults(c.results, c.history)) };
  if (c.tier !== 'hs' && isObj(c.recruit)) out.recruit = R.packRecruit(c.recruit);
  return out;
}
/** delete a career (the one being played, unless another slot is named); the other slots stay
 * @param {string | null} [slot] */
export const deleteCareer = (slot = careerSlots.activeId()) => careerSlots.remove(slot);

/** @type {Record<Archetype, {label:string, sub:string, mod:Partial<Attrs>}>} */
export const ARCHETYPES = {
  balanced: { label: 'All-rounder', sub: 'No weak spot', mod: {} },
  grinder: { label: 'Grinder', sub: 'Pushes the pace', mod: { end: 4, con: 3, kck: -5, spd: -3 } },
  climber: { label: 'Climber', sub: 'Strong uphill', mod: { hil: 8, end: 1, kck: -4, spd: -2 } },
  kicker: { label: 'Kicker', sub: 'Fast finish', mod: { kck: 9, spd: 5, end: -3, con: -3 } },
  mudder: { label: 'Mudder', sub: 'Good in mud', mod: { mud: 10, hil: 3, spd: -4, kck: -3 } },
};
/** @type {Record<Talent, {label:string, sub:string, lvl:number, pot:[number, number]}>} */
export const TALENT = {
  walkon: { label: 'Walk-on', sub: 'Starts in the pack', lvl: 38, pot: [76, 84] },
  prospect: { label: 'Prospect', sub: 'Varsity from day one', lvl: 45, pot: [84, 91] },
  phenom: { label: 'Phenom', sub: 'The one to beat', lvl: 52, pot: [89, 96] },
};
// (a phenom's ceiling at the top end, 96, is a world-record holder's: the real ones in
// js/data/stars.js sit at about 94 to 97, and a 96 at their best runs close to the records)

const CLASS = ['Freshman', 'Sophomore', 'Junior', 'Senior'];
/** @param {number} year */
export const classOf = (year) => CLASS[Math.min(4, Math.max(1, year)) - 1];
/** @type {Record<Tier, [DivKey, DivKey]>} */
const DIV = { hs: ['hsB', 'hsG'], college: ['colM', 'colW'], pro: ['proM', 'proW'] };
/** @param {Tier} tier @param {Sex} sex @returns {DivKey} */
export const divFor = (tier, sex) => DIV[tier][sex === 'F' ? 1 : 0];
/** Is the runner at a junior college? @param {Career} c */
export const inJuco = (c) => c.tier === 'college' && isJuco(programById(c.prog));
/** Your team's place in the coaches' poll: "3rd nationally", and in California or the Northwest its place there. @param {Career} c */
export const standing = (c) => `${ordinal(pollRank(c))} ${DIVISIONS[program(c)?.div ?? 'D1'].where ?? 'nationally'}`;
/** Is a result from the runner's junior college days? Its championships aren't the NCAA's. @param {Career} c @param {{ s: number }} h */
export const atJuco = (c, h) => inJuco(c) || h.s <= (c.juco ?? 0);
/** A junior college runner whose two seasons there are run: on to a four-year school, or nowhere. @param {Career} c */
export const mustMove = (c) => inJuco(c) && (c.colSeasons ?? 0) >= 2;
/** @param {Career} c */
export function classLabel(c) {
  if (c.tier === 'pro') return `Pro, year ${c.year}`;
  if (c.tier === 'hs') return CLASS[clamp(c.year - 1, 0, 3)];
  const cls = CLASS[clamp(c.colSeasons ?? c.year - 1, 0, 3)];
  if (inJuco(c)) return `${CLASS[clamp(c.colSeasons ?? 0, 0, 1)]} (junior college)`;
  if (c.redshirt) return `${cls} (redshirt year)`;
  return `${c.rsUsed ? 'Redshirt ' + cls.toLowerCase() : cls} (college)`;
}

/**
 * @param {{sex:Sex, talent:Talent, archetype:Archetype, tactic?:Tactic, first?:string, last?:string, region:string,
 *   state?:string, look?:object, school:(string|number)[], schoolId?:string, seed?:number, coached?:boolean, mp?:SharedLink|TeamLink}} o
 * @returns {Career}
 */
export function newCareer(o) {
  const seed = o.seed ?? (Math.random() * 1e9) | 0;
  const rng = new RNG(seed);
  const tal = TALENT[o.talent];
  // (an old 'West' is California or the Southwest, by the school)
  const region = regionOfState(o.state) ?? hsRegion(o.region, String(o.school[0])) ?? 'Northeast';
  const ath = newAthlete(rng, {
    sex: o.sex, level: tal.lvl, tactic: o.tactic, first: o.first, last: o.last, age: 14, region,
  }, 'hs');
  ath.id = 'me';
  for (const [k, d] of Object.entries(ARCHETYPES[o.archetype].mod)) {
    const key = /** @type {keyof Attrs} */ (k);
    ath.a[key] = clamp(ath.a[key] + Number(d), 15, 99);
  }
  ath.a.end = tal.lvl + rng.range(-1, 1);
  // the top of the range is rare: most phenoms become very good pros, a few world-beaters
  ath.pot = Math.round(tal.pot[0] + (tal.pot[1] - tal.pot[0]) * rng.next() ** 1.4);
  Object.assign(ath.look, o.look ?? {});
  const me = Object.assign(ath, { body: ensureBody(ath) });
  me.body.part = 'xc';
  const school = { ...teamFromTuple(o.school, 'h'), ...(o.state && o.schoolId ? { id: o.schoolId } : {}), region, kitStyle: /** @type {KitStyle} */ ('sash') };
  /** @type {Career} */
  const c = {
    v: 2, seed, ath: me, sex: o.sex, region, archetype: o.archetype, talent: o.talent,
    tier: 'hs', year: 1, season: 1, wi: 0, part: 'xc',
    team: school, mates: [], coaches: coachNames(),
    plan: { focus: 'base', miles: MILES.hs.def },
    ...(o.state ? { state: o.state } : {}),
    sched: seasonSchedule('hs', region, 1, { state: o.state, school: school.id, solo: ownFall(o) }),
    results: {}, qual: {}, prs: {}, history: [], trophies: [], log: [], h2h: {},
    rivals: [], exRivals: [], formHist: [], news: [],
    ...(o.coached ? { coached: true } : {}),
    ...(o.mp ? { mp: o.mp } : {}),
    recruit: R.newRecruit(), schools: {}, allEv: 1,
  };
  c.mates = makeMates(rng, c, 9);
  W.ensurePlan(c, { auto: true }); W.ensureWk(c); W.applyAuto(c);
  RV.fillCast(c, rng); // rivals who grow up alongside you
  markStart(c);
  note(c, `First practice at ${school.name}.`, 'good');
  if (!c.coached && !c.mp) markTour(c); // only a brand new career of your own gets the training tour
  saveCareer(c);
  return c;
}

/** @param {unknown} x @returns {x is object} */
const isObj = (x) => !!x && typeof x === 'object';
/** @param {string|null|undefined} id @returns {Program|null} */
export const progById = (id) => programById(id);
const OBJ_KEYS = /** @type {const} */ (['results', 'qual', 'prs', 'h2h']);
const LIST_KEYS = /** @type {const} */ (['history', 'trophies', 'log', 'rivals', 'mates', 'formHist', 'news']);

// Bring a save from an older version up to date. Never throws on odd data.
/** @param {unknown} raw @returns {Career|null} */
export function migrateCareer(raw) {
  if (!isObj(raw)) return null;
  const s = /** @type {Saved<Career>} */ (raw);
  if (!isObj(s.ath) || !isObj(s.ath.a)) return null;
  const c = /** @type {Career} */ (s);
  try {
    migrateFields(c, s);
    migrateBodies(c, s);
    if (c.tier === 'pro') realClubs(c, c.pro?.lvl ?? proOffer(c).step); // saves from before the clubs were real ones
    R.ensureRecruit(c);
    c.allEv ??= (Number(c.season) || 1) + 1; // (a career from before the other events: its track teams are scored from all of them next season)
    if (TF.mend(c)) { if (c.tier === 'college') migrateCollege(c, s); c.v = 2; return c; }
    if (!Array.isArray(s.sched) || !c.sched.length) { c.part = 'xc'; c.sched = freshSchedule(c); } else if (c.tier === 'pro') fixFields(c.sched); // (before the track's state, which reads it)
    T.ensureTrack(c); // saves from before the track season have none
    rateHistory(c.history, c.sex); // saves from before performance ratings
    // ids of the fictional schools of earlier versions become real programs
    const pools = () => Array.isArray(s.sched) && c.sched.some((e) => e.type === 'meet' && e.meet.pool);
    const upgraded = upgradeCareerIds(c) && c.tier === 'college' ? progById(c.prog) : null;
    // (the cross country calendar only: a track season's calendar is the track's, kept as it is)
    if (upgraded && c.part !== 'track' && pools()) c.sched = collegeCareerSchedule(upgraded, c.season, c.sex, colHas(c));
    if (c.tier === 'college') migrateCollege(c, s);
    if (!Array.isArray(s.sched) || !c.sched.length) { c.part = 'xc'; c.sched = freshSchedule(c); }
    c.wi = Math.max(0, Math.min(Math.floor(c.wi), c.sched.length));
    RV.ensureRivals(c); // saves from before the cast of rivals: rivals are made on load
    c.v = 2;
  } catch (e) { console.error('career migration', e); }
  return c;
}
/** @param {unknown} x @param {number} d */
const numOr = (x, d) => Number(x) || d;
/** Phases valid for each tier; any other truthy c.phase would trap endSeason() from advancing. */
const TIER_PHASES = { hs: ['recruit'], college: ['offseason', 'portal', 'pro-decision'], pro: ['retire', 'recruit'] };
/** @param {Career} c @param {Saved<Career>} s the same save, as read */
function migrateFields(c, s) {
  if (!['hs', 'college', 'pro'].includes(c.tier)) c.tier = 'hs';
  c.year = numOr(s.year, 1); c.season = numOr(s.season, 1); c.wi = Math.max(0, Math.floor(numOr(s.wi, 0)));
  if (c.part !== 'xc' && c.part !== 'track') c.part = 'xc';
  if (c.phase != null && !TIER_PHASES[c.tier].includes(c.phase)) c.phase = null;
  if (c.phase === 'recruit' && c.tier === 'hs' && c.year < 4) c.phase = null;
  c.seed = s.seed ?? 12345;
  // college coaches' names: a save from before they were saved gets the names it showed then
  if (!isObj(s.coaches)) c.coaches = legacyCoachNames();
  for (const p of PROGRAMS) if (isFirst(p.id)) c.coaches[p.id] ||= p.coach;
  for (const k of OBJ_KEYS) if (!isObj(s[k])) c[k] = {};
  for (const k of LIST_KEYS) if (!Array.isArray(s[k])) c[k] = [];
  mendFame(c);
  unpackResults(c.results, c.history); // results saved as places in the history
  if (!isObj(s.plan)) c.plan = { focus: 'base', miles: MILES[c.tier].def };
  if (!Object.hasOwn(FOCUS, c.plan.focus)) c.plan.focus = 'base';
  W.ensurePlan(c); W.ensureWk(c); // saves from before workouts: the plan stays as it was
  // the high school region; an old 'West' becomes California or the Southwest by the school
  const school = c.tier === 'hs' ? s.team?.name ?? null : null;
  const home = [s.region, c.tier === 'hs' ? s.team?.region : null].map((r) => hsRegion(r, school)).find((r) => !!r)
    ?? [s.team?.region].find((r) => r && Object.hasOwn(HS_TEAMS, r));
  c.region = home ?? 'Northeast';
  if (c.tier === 'hs' && c.team && c.team.region !== c.region) c.team.region = c.region;
  if (!isObj(s.schools)) c.schools = {}; // saves from before schools changed
}
/** @param {Career} c @param {Saved<Career>} s */
function migrateBodies(c, s) {
  const a = c.ath;
  ensureTrainingState(a, c.tier);
  a.injury = Math.max(0, Math.round(Number(a.injury) || 0));
  ensureBody(a); // saves from before niggles: an injury was only a number of weeks
  a.body.part ??= s.part ?? 'xc';
  for (const m of c.mates) ensureTrainingState(m, c.tier);
  const rivals = /** @type {Saved<Rival>[]} */ (c.rivals);
  for (const rv of rivals) if (isObj(rv) && isObj(rv.ath)) ensureTrainingState(rv.ath, c.tier);
  c.rivals = /** @type {Rival[]} */ (rivals.filter((rv) => isObj(rv) && isObj(rv.ath) && isObj(rv.team)));
}
/** @param {Career} c @param {Saved<Career>} s */
function migrateCollege(c, s) {
  if (!progById(c.prog)) {
    const old = /** @type {Saved<Team>} */ (s.team ?? {});
    const p = progById(old.id) ?? PROGRAMS.find((x) => x.name === old.name) ?? LAST_RESORT;
    c.prog = p.id;
    c.team = { ...programTeam(p, c.sex), kitStyle: 'stripe' };
    c.schol ??= scholOf(old.scholarship ?? '');
  }
  c.schol ??= 'partial';
  c.colSeasons ??= Math.max(0, Math.min(3, c.year - 1));
  c.colStart ??= c.season;
  for (const rv of c.rivals) {
    const p = rv.team.conf == null ? progById(rv.team.id) : null;
    if (p) rv.team = programTeam(p, c.sex);
  }
  if (c.col?.season !== c.season) newCol(c);
}
/** @param {string} label a scholarship as older versions wrote it @returns {Schol} */
const scholOf = (label) => {
  if (label.startsWith('Full')) return 'full';
  return label.startsWith('Partial') ? 'partial' : 'none';
};
/** @param {Career} c */
const newCol = (c) => { c.col = { season: c.season, sch: prestigeMoves(c.schools), adj: {} }; };
/** This season's program strengths, by id. @param {Career} c @returns {Record<string, number>} */
export const colStr = (c) => c.col?.str ?? seasonStrengths(c.seed, c.season, c.sex, c.col?.sch ?? c.schools);
/** The colleges in this season (seasonHas). @param {Career} c */
export const colHas = (c) => seasonHas(c);
/** @param {Career} c @returns {SchedEntry[]} */
function freshSchedule(c) {
  const p = program(c);
  if (p) return collegeCareerSchedule(p, c.season, c.sex, colHas(c));
  return seasonSchedule(c.tier, c.tier === 'college' ? c.team.region ?? c.region : c.region, c.season, { state: c.state, school: c.team.id, solo: ownFall(c) });
}

// A new runner, with the training state every athlete in a career has (yr: their school year).
/**
 * @param {RNG} rng @param {Tier} tier
 * @param {{sex:Sex, level:number, age:number, nation?:string|null, region?:string|null, tier?:Tier, book?:NameBook,
 *   tactic?:Tactic, first?:string, last?:string}} o
 * @returns {Athlete}
 */
export function newAthlete(rng, o, tier) {
  const a = makeAthlete(rng, o);
  ensureTrainingState(a, tier);
  return a;
}

// runners made in programs.js (makeAthlete, then their training state)
/** @param {unknown[]} list */
const asAthletes = (list) => /** @type {Athlete[]} */ (list);

/** @param {RNG} rng @param {Career} c @param {number} n */
function makeMates(rng, c, n) {
  const prestige = c.team.prestige ?? 75;
  const base = {
    // a high school's program: a strong one has a stronger team around you
    hs: BASE_LEVEL.hs - 2 + (hsSchool(c.team.short).prestige - 60) * 0.06, college: BASE_LEVEL.college - 2 + (prestige - 75) * 0.25, pro: BASE_LEVEL.pro - 3,
  }[c.tier];
  const book = new NameBook([c.ath, ...c.mates, ...RV.active(c).map((/** @type {Rival} */ rv) => rv.ath)]);
  return Array.from({ length: n }, (_, i) => {
    const m = newAthlete(rng, {
      sex: c.sex, level: base - i * 1.2 + rng.normal(0, 3), age: (c.tier === 'hs' ? 14 : 18) + (i % 4),
      nation: c.tier === 'pro' ? 'USA' : null, region: c.tier === 'hs' ? c.region : c.team.region, tier: c.tier, book,
    }, c.tier);
    m.yr = (i % 4) + 1;
    return m;
  });
}

/** @param {Career} c @param {string} text @param {Mood} [kind] */
export function note(c, text, kind = '') {
  c.log.unshift({ s: c.season, w: current(c)?.week ?? 0, text, kind });
  c.log = c.log.slice(0, 60);
}

/** @param {Career} c @returns {SchedEntry|undefined} */
export const current = (c) => c.sched[c.wi];
/** A week's meet, if it is a race week. @param {SchedEntry|undefined} e */
export const meetOf = (e) => (e?.type === 'meet' ? e.meet : null);
/** This week, while the season runs (the pages and steps that use it only run then). @param {Career} c */
export function weekNow(c) {
  const e = current(c);
  if (!e) throw new Error(`no week ${c.wi} in the schedule`);
  return e;
}
/** This week's meet, on a race week (the race pages only open then). @param {Career} c */
export function meetNow(c) {
  const m = meetOf(current(c));
  if (!m) throw new Error('not a race week');
  return m;
}
/** @param {Career} c @param {SchedEntry} e */
export function meetSkipped(c, e) {
  return e.type === 'meet' && ((!!e.meet.needs && !c.qual[e.meet.needs]) || !!c.skip?.[skipKey(c, e)]);
}
// a meet a coach has chosen to skip (coach mode): its week is an ordinary training week
/** @param {Career} c @param {{meet:Meet}} e */
export const skipKey = (c, e) => {
  const part = c.part === 'track' ? c.track?.season ?? 'outdoor' : 'xc';
  return `${c.season}:${part}:${e.meet.key}`;
};
/** @param {{tier:Tier, prog?:string|null, schools?:Career['schools'], sex?:Sex}} c */
export const program = (c) => {
  const p = c.tier === 'college' ? progById(c.prog) : null;
  return p ? adjusted(asIn(p, seasonHas(/** @type {Career} */ (c))), c.schools, c.sex ?? null) : null; // as it is in this save
};
/** @param {Career} c @returns {{bias?:Record<string, number>, riskMul?:number, devMul?:number}} */
export const progMods = (c) => {
  const p = program(c);
  if (p) return trainingMods(p, { redshirt: !!c.redshirt });
  // a high school's facilities: better ones, fewer injuries
  return c.tier === 'hs' ? { riskMul: FAC_RISK[hsSchool(c.team.short).facilities] } : {};
};

/** @param {Pick<Athlete, 'a' | 'sex'>} ath */
export function flat5k(ath) {
  const p = physiology(ath);
  return 5000 / (p.cs / (1 - p.dprime / 5000));
}

// --- form: what fitness and fatigue mean for race day ---------------------------
/** @param {Athlete} a */
const formNow = (a) => { const f = freshness(a); return { f, ...formLabel(f), fit: a.fitness, fat: a.fatigue }; };
/** @param {Athlete} a */
export const copyAth = (a) => /** @type {Athlete} */ (JSON.parse(JSON.stringify(a)));

// What race-day form will be after this week's training with the current plan.
/** @param {Career} c */
export function projectForm(c) {
  const a = copyAth(c.ath);
  if (a.injury > 0) return null;
  const wk = thisWeek(c), mode = trainMode(c);
  trainWeek(a, {
    focus: c.plan.focus, miles: wk.miles, tier: c.tier, rng: new RNG(1), week: wk, bias: progMods(c).bias, riskMul: 0,
    mode,
  });
  W.sharpenWeek(a, mode === 'run' ? wk : null);
  return formNow(a);
}

// This week's sessions from a plan: the preset, your swaps, race day and this week's decision.
/** @param {Career} c @param {Plan} [plan] */
export function thisWeek(c, plan = c.plan) {
  const e = current(c);
  const meet = e?.type === 'meet' ? e : null;
  const wk = W.buildWeek(plan, {
    raceWeek: !!meet && !meetSkipped(c, meet), through: !!plan.through && !meet?.meet.champ,
  });
  if (plan !== c.plan) return wk;
  W.weekDecision(c, wk, () => racingNext(c));
  return OF.jobDays(c, fameDays(c, W.decidedWeek(c, wk)));
}
/** Who races with you this week or next, whichever comes first. @param {Career} c @returns {string[]} */
function racingNext(c) {
  const e = [c.sched[c.wi], c.sched[c.wi + 1]].find((x) => x?.type === 'meet' && !meetSkipped(c, x));
  return e?.type === 'meet' ? squadFor(c, e.meet, { injured: false }).athletes.map((a) => a.id) : [];
}
// Follow the coach's plan this week, if you've chosen to (`plan.auto`).
/** @param {Career} c */
export function autoPlan(c) { const on = W.applyAuto(c, program(c) ? coachPlanFor(c) : null); c.plan.miles = Math.min(c.plan.miles, OF.mostMiles(c)); return on; }

// seconds a form number is worth over a race of this length, roughly
const MIN_PER_KM = { hs: 3.2, college: 3.15, pro: 3.0 };
/** @param {number} f @param {number} dist @param {Sex} sex @param {Tier} tier */
export function formSeconds(f, dist, sex, tier) {
  return Math.round(f * (dist / 1000) * MIN_PER_KM[tier] * (sex === 'F' ? 1.12 : 1) * 60);
}

// --- college: the depth chart, redshirts, the coach's plan, the poll -----------------
/** How fast they'd race today, not their overall rating: that counts a kick and tactics that move few places in a race, and put
 * a runner well below where they finished. The faster, the higher. @param {Athlete} a */
const selScore = (a) => -flat5k(a) * (1 - freshness(a));

// Healthy runners in the order the coach would pick them. Includes you unless you're out.
// Speed and form on the day first (`rank`), then what each has run: the last three races, as places on the team, count for
// half once there are two of them. A runner 1st and 2nd on the team isn't left at home for a faster one on paper who's been 8th.
/** @typedef {{ath:Athlete, me:boolean, sc:number, rank:number, ran:number[]}} Depth */
export const RACES = 3;
const RAN_COUNTS = 0.5;
/** Your team's places at a cross country meet, kept for the coach's pick. @param {Career} c @param {string[]} ids in order */
export function noteRan(c, ids) {
  if (c.ran?.s !== c.season || !isObj(c.ran.by)) c.ran = { s: c.season, by: {} };
  const by = c.ran.by;
  ids.forEach((id, i) => { by[id] = [...(Array.isArray(by[id]) ? by[id] : []), i + 1].slice(-RACES); });
}
/** @param {Career} c @returns {Depth[]} */
export function depthChart(c) {
  const by = c.ran?.s === c.season && isObj(c.ran.by) ? c.ran.by : {};
  const of = (/** @type {Athlete} */ a, me = false) => ({ ath: a, me, sc: selScore(a), rank: 0, ran: Array.isArray(by[a.id]) ? by[a.id] : [] });
  const list = c.mates.filter((m) => !m.injury).map((m) => of(m));
  if (!c.ath.injury && !c.redshirt) list.push(of(c.ath, true));
  list.sort((x, y) => y.sc - x.sc);
  const paper = list.map((x) => x.sc), last = paper.length - 1;
  list.forEach((x, i) => { x.rank = i + 1; });
  for (const x of list) {
    if (x.ran.length < 2) continue;
    // (worth what the runner of that place is worth on paper, between two of them if it falls there)
    const at = Math.min(last, x.ran.reduce((s, p) => s + p, 0) / x.ran.length - 1), lo = Math.floor(at), hi = Math.min(last, lo + 1);
    x.sc += (paper[lo] + (paper[hi] - paper[lo]) * (at - lo) - x.sc) * RAN_COUNTS;
  }
  list.sort((x, y) => y.sc - x.sc);
  const T = c.trial, seven = T?.s === c.season && c.part !== 'track' ? T.seven : null; // (a time trial settled it: trial.js)
  if (seven) list.sort((x, y) => Number(seven.includes(y.ath.id)) - Number(seven.includes(x.ath.id)));
  return list;
}
/** @param {Career} c */
export function mySpot(c) { const i = depthChart(c).findIndex((x) => x.me); return i < 0 ? null : i + 1; }

/** @param {Career} c */
export function canRedshirt(c) {
  if (c.tier !== 'college' || c.rsUsed || c.redshirt || (c.colSeasons ?? 0) >= 3 || c.part === 'track' || inJuco(c)) return false;
  return !c.history.some((h) => h.s === c.season && h.place && h.key !== 'opener' && h.key !== 'early');
}
/** @param {Career} c @param {boolean} [on] */
export function redshirt(c, on = true) {
  if (on ? !canRedshirt(c) : !c.redshirt) return false;
  c.redshirt = on; c.rsUsed = on;
  note(c, on ? 'Redshirting this season.' : 'Redshirt canceled.', 'good');
  saveCareer(c);
  return true;
}

/** @param {Career} c */
export function coachPlanFor(c) {
  const p = program(c), e = current(c);
  if (!p || !e) return null;
  const nx = /** @type {SchedEntry|undefined} */ (c.sched[c.wi + 1]);
  const plan = coachPlan(p, c.sex, e, nx?.type === 'meet' && nx.meet.champ);
  plan.miles = (plan.focus === 'recovery' ? W.easeTo : W.rampTo)(c.ath, plan.miles, MILES.college);
  // on the track, hill and trail days become track sessions
  if (c.part === 'track' && ['hills', 'terrain'].includes(plan.focus)) plan.focus = 'track';
  return plan;
}

// The season's program strengths, plus `base`: what a typical roster at your
// program is worth, so your team is ranked by how much better (or worse) it is.
/** @param {Career} c */
export function ensureCol(c) {
  if (c.col?.season !== c.season) newCol(c);
  const col = /** @type {NonNullable<Career['col']>} */ (c.col), p = program(c);
  if (p && (col.base == null || col.baseFor !== p.id)) {
    col.base = rosterStrength(programRoster(c.seed, p, c.sex, c.season));
    col.baseFor = p.id;
  }
  return col;
}
/** @param {Career} c */
export function collegePoll(c) {
  const col = ensureCol(c), me = String(c.prog);
  const wk = c.phase ? 1 : c.sched[Math.min(c.wi, c.sched.length - 1)]?.week ?? 1;
  const squad = [...(c.ath.injury || c.redshirt ? [] : [c.ath]), ...c.mates];
  const str = colStr(c), has = colHas(c);
  const mine = str[me] + rosterStrength(squad) - (col.base ?? 0) - (wk - 1) * DRIFT;
  const rows = programsIn(c.sex, divOf(program(c)), has).map((p) => ({
    id: p.id, name: p.name, colors: p.colors, me: p.id === me, rank: 0,
    pts: (p.id === me ? mine : str[p.id]) + (col.adj[p.id] || 0),
  }));
  rows.sort((a, b) => b.pts - a.pts);
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}
/** @param {Career} c @param {string|null} [id] */
export const pollRank = (c, id = c.prog) => collegePoll(c).find((r) => r.id === id)?.rank ?? 99;

// --- seasons -----------------------------------------------------------------
// The end of a season part (cross country, indoors, outdoors): the honors, in the diary,
// and the rivals' marks from the races you didn't see.
/** @param {Career} c */
export function endPart(c) {
  settle(c);
  if (c.part === 'track' && !T.isIndoorSeason(c)) settleTrack(c);
  RV.endPart(c);
  const hon = partHonors(c, c.season, c.part === 'track' ? trackPart(c) : 'xc');
  if (hon.length) note(c, `Honors: ${hon.map((h) => honorText(h)).join('; ')}.`, 'good');
}
/** @param {Career} c */
const trackPart = (c) => (T.isIndoorSeason(c) ? 'indoor' : 'outdoor');
// the cross country season, or (once it has started) the track season
/** @param {Career} c */
export function seasonSummary(c) {
  const trk = c.part === 'track';
  return c.history.filter((h) => h.s === c.season && !!h.track === trk
    && (!h.track || !!h.indoor === T.isIndoorSeason(c)));
}

/** @param {Career} c @returns {Phase|'next'} */
export function endSeason(c) {
  // a decision still pending from an earlier call (e.g. after a reload): don't grow everyone a second time
  if (c.phase && TIER_PHASES[c.tier]?.includes(c.phase) && (c.phase !== 'recruit' || c.tier === 'pro' || c.year >= 4)) return c.phase;
  c.phase = null;
  const rng = new RNG(c.seed + c.season * 7919);
  const end = c.ath.a.end;
  offseasonGrowth(c.ath, rng, true); // (a lifetime ceiling, reached by age)
  workEnd(c, end);
  c.ath.injury = 0; // the summer heals (nearly) everything
  ensureBody(c.ath);
  endInjury(c, { quiet: true });
  calmBody(c.ath, 0.2, 'xc');
  for (const rv of c.rivals) offseasonGrowth(rv.ath, rng, true);
  c.news = [...RV.yearEnd(c, rng)]; // rivals stay near your level; some stop
  if (c.tier === 'college') c.news.push(...schoolYear(c));
  if (c.tier === 'hs' && c.year === 3) c.news.push(...R.earlyOffers(c));
  const phase = decision(c);
  if (phase) return (c.phase = phase);
  c.year++; c.season++;
  c.news.push(...RV.fillNews(c, RV.fillCast(c, rng)));
  turnover(c, rng);
  if (c.tier !== 'college') { startSeason(c); return 'next'; }
  c.redshirt = false;
  newCol(c);
  recenterRoster(c);
  if (!mustMove(c)) return (c.phase = 'offseason');
  c.portal = { offers: R.moveOn(c), back: 'none', spot: 0 };
  return (c.phase = 'portal');
}
/**
 * Your college's season, as the school sees it: success moves its prestige, pays for facilities and
 * (after a title) lifts academics and campus life; years without it let prestige slip (schools.js).
 * @param {Career} c @returns {string[]} what changed, in words
 */
export function schoolYear(c) {
  const p = program(c);
  if (!p) return [];
  c.schools ??= {};
  const adj = (c.schools[p.id] ??= {});
  const res = (/** @type {string} */ k) => /** @type {XcResult | undefined} */ (c.results[`${c.season}:${k}`]);
  const nats = res('nationals'), conf = res('conf'), div = divOf(p);
  const mine = nats?.place ?? null;
  const out = schoolSeason(adj, { name: p.name, prestige: p.pr[c.sex] || p.prestige, facilities: p.facilities, div,
    season: { team: nats?.teamPlace ?? null, conf: conf?.teamPlace ?? null, best: mine,
      aa: mine && mine <= ALL_AMERICAN[div] ? 1 : 0, rank: pollRank(c) } });
  if (out.dp || out.df) c.team = { ...programTeam(/** @type {Program} */ (program(c)), c.sex), kitStyle: c.team.kitStyle ?? 'stripe' };
  for (const t of out.lines.map(diaryLine).filter(Boolean)) note(c, t, out.dp < 0 ? 'bad' : 'good');
  return out.lines;
}
/** The division's championship, by name. @param {Career} c */
export const champName = (c) => DIVISIONS[divOf(program(c))].champ;

// the end of high school, of college eligibility, or of a pro career
/** @param {Career} c @returns {Phase|null} */
function decision(c) {
  if (c.tier === 'hs' && c.year >= 4) { c.news.push(...R.signingDay(c)); return 'recruit'; }
  if (c.tier === 'college' && !c.redshirt) c.colSeasons = (c.colSeasons ?? c.year - 1) + 1;
  if (c.tier === 'college' && (c.colSeasons ?? 0) >= 4) return 'pro-decision';
  if (c.tier === 'pro' && c.study === c.season) { c.news.push(...R.signingDay(c, true)); return 'recruit'; }
  return c.tier === 'pro' && (c.ath.age >= 36 || c.last === c.season) ? 'retire' : null; // (or you said it was your last: pastRunners.js)
}
// teammates grow a year; seniors graduate and freshmen arrive
/** @param {Career} c @param {RNG} rng */
function turnover(c, rng) {
  for (const m of c.mates) { offseasonGrowth(m, rng); m.yr = (m.yr ?? 1) + 1; }
  if (c.tier === 'pro') return;
  const p = program(c), years = yearsAt(p), leaving = c.mates.filter((m) => (m.yr ?? 0) > years);
  c.byes = { s: c.season, list: goodbyes(c, leaving, [...c.mates].sort((x, y) => ovr(y.a) - ovr(x.a)).at(0)) };
  const fresh = p
    ? asAthletes(programFreshmen(rng, p, c.sex, leaving.length, [c.ath, ...c.mates]))
    : makeMates(rng, c, leaving.length).map((m) => Object.assign(m, { yr: 1, age: 14 })); // (freshmen, all of them)
  c.mates = c.mates.filter((m) => (m.yr ?? 0) <= years).concat(fresh);
  if (leaving.length) {
    const who = leaving.slice(0, 4).map(fullName).join(', ');
    c.news.push(`${leaving.length} teammate${leaving.length > 1 ? 's' : ''} ${years === 2 ? 'moved on after two years' : 'graduated'}: ${who}.`);
  }
}

/** A season from its beginning: a career that has changed its event group back to distance (tfCareer.js). @param {Career} c */
export function restart(c) { RV.fillCast(c, new RNG(c.seed + c.season * 31)); if (!c.mates.length) c.mates = makeMates(new RNG(c.seed + c.season), c, 9); startSeason(c); }

/** @param {Career} c */
function startSeason(c) {
  if (c.grp && TF.arrived(c)) return; // (sprints, jumps, throws and multis have a year of their own)
  Object.assign(c, { part: 'xc', wi: 0, phase: null, weekInjured: null, qual: {}, portal: null, enter: undefined });
  c.sched = freshSchedule(c);
  if (c.tier === 'college') ensureCol(c);
  if (c.plan.auto) { c.ath.miHist = [1, 2, 3].map(() => W.baseMiles(c)); autoPlan(c); }
  c.plan.miles = clamp(c.plan.miles, MILES[c.tier].min, MILES[c.tier].max);
  // the summer builds you up to the season's starting mileage (so it doesn't count as a jump)
  c.ath.miHist = [c.plan.miles, c.plan.miles, c.plan.miles];
  c.weekOut = null;
  markStart(c);
  note(c, `Season ${c.season} begins. ${classLabel(c)} at ${stop(c.team.name)}`, 'good');
  saveCareer(c);
}

// Programs stay roughly where their reputation puts them: teammates still grow,
// but most of a roster's drift away from a typical one for the program is undone
// each year (graduations, recruiting classes, coaching changes).
/** @param {Career} c */
function recenterRoster(c) {
  const p = program(c);
  if (!p || !c.mates.length) return;
  const k = (rosterStrength(c.mates) - rosterStrength(programRoster(c.seed, p, c.sex, c.season))) * 0.75;
  for (const m of c.mates) {
    for (const key of /** @type {(keyof Attrs)[]} */ (Object.keys(m.a))) m.a[key] = clamp(m.a[key] - k, 15, 99);
  }
}

// --- recruiting, signing and the jump to college ------------------------------
/** @typedef {{progId?:string, pid?:string, id?:string, schol?:Schol, walkOn?:boolean, scholarship?:string}} Offer */
// Offers you can sign (kept for older callers): program teams with a scholarship label.
/** @param {Career} c */
export function collegeOffers(c) {
  if (c.tier === 'hs' && c.year >= 4) R.signingDay(c);
  return R.signingOptions(c).flatMap((o) => {
    const p = programById(o.pid);
    return p ? [{ ...programTeam(p, c.sex), progId: o.pid, schol: o.schol, walkOn: o.walkOn,
      scholarship: o.walkOn ? 'Walk-on tryout' : scholLabel(o.schol) }] : [];
  });
}

/** @param {Career} c @param {Program} p0 @param {Schol} schol */
function joinProgram(c, p0, schol) {
  const p = adjusted(p0, c.schools, c.sex);
  Object.assign(c, { prog: p.id, team: { ...programTeam(p, c.sex), kitStyle: 'stripe' }, schol });
  (c.coaches ??= {})[p.id] ??= p.coach; // their name is theirs from here on
  c.mates = asAthletes(programRoster(c.seed, p, c.sex, c.season));
  c.colStart = c.season;
  newCol(c);
}

/** the high school, kept: it asks for you when you stop running (oldSchool.js) @param {Career} c */
function keepSchool(c) {
  const mate = [...c.mates].sort((a, b) => ovr(b.a) - ovr(a.a))[0];
  c.from = { name: c.team.name, short: c.team.short, ...(mate ? { mate: { first: mate.first, last: mate.last } } : {}) };
}

/** @param {Career} c @param {Offer|null} [offer] */
export function goToCollege(c, offer) {
  const p = progById(offer?.progId ?? offer?.pid ?? offer?.id) ?? LAST_RESORT;
  const sch = offer?.schol ?? scholOf(offer?.scholarship ?? '');
  const pro = c.tier === 'pro'; // (one who turned pro from high school: early.js)
  if (!pro) keepSchool(c);
  else { c.early = { s: c.early?.s ?? c.season, back: c.season }; delete c.pro; delete c.study; delete c.last; }
  c.tier = 'college'; c.year = 1; c.season++;
  c.colSeasons = 0; c.redshirt = false; c.rsUsed = false; c.transfers = 0;
  joinProgram(c, p, sch);
  c.plan.miles = W.rampTo(c.ath, MILES.college.def, MILES.college);
  const rec = R.ensureRecruit(c);
  rec.signed = p.id; rec.committed = p.id;
  const rvNews = RV.toCollege(c, p, pro); // where your high school rivals went, and new ones
  note(c, `You signed with ${stop(p.name)} ${offer?.walkOn ? 'Walk-on.' : scholLabel(sch) + '.'}`, 'good');
  startSeason(c);
  for (const t of rvNews) note(c, t);
}

// --- between college seasons: stay, or enter the transfer portal -----------------
/** @param {Career} c */
export function stayInSchool(c) {
  if ((c.phase !== 'offseason' && c.phase !== 'portal') || mustMove(c)) return false;
  startSeason(c);
  return true;
}

/** @type {Record<Schol, Schol>} a scholarship your coach cuts if you weren't a key runner */
const DEMOTE = { full: 'partial', partial: 'none', none: 'none', need: 'need' };
/** @param {Career} c */
export function enterPortal(c) {
  if (c.phase !== 'offseason') return null;
  const at = c.grp ? program(c) : undefined, spot = at ? TF.groupSpot(c, at).spot : 1 + c.mates.filter((m) => ovr(m.a) > ovr(c.ath.a)).length;
  const back = spot <= TF.safeSpot(c) ? c.schol : DEMOTE[c.schol ?? 'none'];
  c.portal = { offers: R.portalOffers(c), back, spot };
  c.phase = 'portal';
  note(c, 'You entered the transfer portal.', '');
  saveCareer(c);
  return c.portal;
}

/** @param {Career} c @param {string} pid */
export function transferTo(c, pid) {
  const o = c.phase === 'portal' ? c.portal?.offers.find((x) => x.pid === pid) : null;
  const p = progById(pid);
  if (!o || !p) return false;
  const from = c.team.name, up = inJuco(c);
  joinProgram(c, p, o.schol);
  c.transfers = (c.transfers ?? 0) + 1;
  const others = programsFor(c.sex).filter((x) => x.id !== p.id);
  for (const rv of c.rivals.filter((x) => x.team.id === p.id)) {
    const alt = others.find((x) => x.region === rv.team.region) ?? others[0];
    rv.team = programTeam(alt, c.sex); rv.commit = alt.id;
  }
  note(c, `Transferred from ${from} to ${stop(p.name)} ${o.walkOn ? 'Walk-on' : scholLabel(o.schol)}.`, 'good');
  if (up) c.juco = c.season - 1;
  const news = up ? RV.moveUp(c, p) : [];
  startSeason(c);
  for (const t of news) note(c, t);
  return true;
}

/** @param {Career} c */
export function returnFromPortal(c) {
  if (c.phase !== 'portal' || !c.portal || mustMove(c)) return false;
  const was = c.schol;
  c.schol = c.portal.back;
  const same = c.schol === was;
  if (same) note(c, `${c.team.name} welcomed you back.`, 'good');
  else note(c, `${c.team.name} took you back, minus the scholarship.`, 'bad');
  startSeason(c);
  return true;
}

// --- the senior ranks ---------------------------------------------------------
/** @param {Career} c @param {{ team?: Team, deal?: import('./offers.js').Deal, job?: import('./offers.js').Job }} [o] `team`: the club (a team career's own; otherwise one is drawn).
 * `deal`: the offer you took (offers.js; the best paid otherwise), `job`: how you live without one */
export function turnPro(c, { team, deal, job } = {}) {
  const rng = new RNG(c.seed + 9001);
  const { sponsored, club: drawn } = proOffer(c), hs = c.tier === 'hs', took = OF.own(c) ? deal ?? OF.offers(c)[0] : undefined;
  const signed = took ?? (OF.own(c) ? { job: job ?? (OF.canSemi(c) ? 'part' : 'full') } : null);
  if (hs) { keepSchool(c); c.early = { s: c.season }; }
  c.tier = 'pro'; c.year = 1; c.season++;
  c.redshirt = false;
  rng.next(); // (the club was drawn here once: the runners after it are as they were)
  c.team = team ?? (took ? OF.clubOf(took) : drawn);
  if (signed) c.signed = signed;
  c.mates = makeMates(rng, c, 7);
  c.plan.miles = hs ? W.rampTo(c.ath, MILES.pro.def, MILES.pro) : MILES.pro.def;
  const rvNews = RV.toPro(c, hs); // some college rivals stop; runners from abroad join the cast
  // without an offer you still race, for a club, but nobody is paying you to
  if (hs) note(c, `You turned pro straight from high school, with ${stop(c.team.name)}`, 'good');
  else note(c, sponsored ? `You signed a professional contract with ${stop(c.team.name)}` : `You keep running after college, unsponsored, with ${stop(c.team.name)}`, 'good');
  startSeason(c);
  for (const t of rvNews) note(c, t);
}

/** Another club, and its runners. @param {Career} c @param {Team} team */
export function joinClub(c, team) {
  c.team = team;
  c.mates = makeMates(new RNG(c.seed + 9001 + c.season * 31), c, 7);
  note(c, `You joined ${stop(team.name)}`, 'good');
}

/** What waits after college: a club, and its contract. @param {Career} c */
export function proOffer(c) {
  if (TF.isTf(c)) { const pay = TF.payFor(c), step = pay ? 1 : 0; return { sponsored: !!pay, best: 99, trackBest: 99, o: Math.round(TF.tfOvr(c)), step, club: clubFor(c, step) }; }
  if (c.tier !== 'pro' && OF.own(c)) { const l = OF.offers(c), step = l[0]?.lvl ?? 0; return { sponsored: !!l.length, best: 99, trackBest: 99, o: ovr(c.ath.a), step, club: l[0] ? OF.clubOf(l[0]) : clubFor(c, 0) }; }
  const o = ovr(c.ath.a);
  /** @param {string} key the best college place at a national final */
  const bestAt = (key) => {
    const ps = c.history.filter((h) => h.tier === 'college' && h.key === key && h.place && !atJuco(c, h)).map((h) => Number(h.place));
    return ps.length ? Math.min(...ps) : 99;
  };
  const best = bestAt('nationals'), trackBest = bestAt('tncaa');
  // an NCAA track final counts too: a top-eight finish is an All-American
  const early = c.tier === 'hs' || (!!c.early && !c.early.back); // (nobody asks a high schooler who isn't good enough)
  const sponsored = early || o >= 74 || best <= 15 || trackBest <= 8;
  // (the step of its contract: see CONTRACTS in proLife.js)
  let step = 0;
  if (sponsored) step = early || o >= 74 ? 2 : 1;
  return { sponsored, best, trackBest, o, step, club: clubFor(c, step) };
}
