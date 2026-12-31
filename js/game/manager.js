// Coach mode (saved as the "dynasty"): coach a high-school or college program season after
// season. Roster, lineup, training, meets, rankings, graduation and recruiting, and between
// seasons job offers from other programs: a coach can move schools, or up to college.

import { ivyRace, ivyWeek } from './ivy.js';
import { RNG, hashStr, clamp, store, fmtTime, ordinal, stop, list } from '../util.js';
import { makeAthlete, ovr, dayFormRoll, fullName, shortName } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { Race, meetForecast } from '../sim/race.js';
import { courseById, courseFor, meetDistance } from '../data/courses.js';
import { HS_TEAMS } from '../data/names.js';
import { makeField, scoringFor, teamFromTuple, BASE_LEVEL } from './fields.js';
import { seasonSchedule, meetMonth, natsField } from './schedule.js';
import { programById, regionPrefer, isLocal, currentId, divOf as progDiv, DIVISIONS, adjusted,
  climateOf, COLLEGE_ROWS, isFirst, asIn, NATIONALS, throughTo, firstHome, confIn, confAt, hasRegional, isJuco, yearsAt, drawOn } from './programs.js';
import { schoolSeason, diaryLine, seasonSuccess, hsSchool, FAC_RISK, ALL_AMERICAN } from './schools.js';
import { clubSay } from '../data/clubWords.js';
import { clubById } from './clubs.js';
import { USA_TEAM } from './careerMeet.js';
import { hsRegion, migrateHsSchool } from './regions.js';
import { ensureTrainingState, freshness, offseasonGrowth, MILES, isObj } from './training.js';
import { divFor } from './career.js';
import { ratingOf } from './bests.js';
import { rate, usualDay } from '../sim/rating.js';
import * as CO from './coaching.js'; // training groups, team workouts, buy-in, talks
import { busHome, rideOf } from './busHome.js'; // after a race that hurt, a runner has a word
import * as CE from './coachEvents.js'; // now and then, something to decide between weeks
import { markNew as markTour } from './tutorial.js';
import * as CH from './chemistry.js'; // who gets along, the captain, promises
import * as UP from './upgrades.js'; // what a college coach builds and pays for
import { setEye } from './seen.js';
import { staffOf } from './staff.js';
import * as OF from './office.js'; // the staff, the year's budget, the director and the inbox
import { afterAway } from './budget.js';
import { devFor, worth } from './staff.js';
import * as MB from './meetBook.js'; // the fall's calendar: which meets, and one at home
import * as SC from './scout.js'; // trips to watch recruits run
import * as RC from './rivalCoach.js'; // the coaches of your rivals
import { leave } from './alumni.js';
import * as PC from './proClub.js'; // coaching a pro club: contracts, the sponsor, the clubs' season
import * as TM from './managerTrack.js'; // indoor and outdoor track, redshirts, transfers, rivals, honors
import * as HL from './hsLeague.js'; // the high-school league: states, conferences, sectionals
import { looks } from './seen.js'; // how good they look: stars, never the number
import { planOf as tacPlan } from './tactics.js'; // the team's plan for a race
import { worked } from './seasonStats.js'; // each runner's year
import { keepSnaps } from './progress.js';
import { packRow, packResults, unpackResults } from './savePack.js';
import { slotsFor } from './slots.js';
import { shape5k } from './workouts.js';
import { awardFor } from './ceremony.js';
import * as TC from './tfCoach.js';
import { easyFor } from './easyMeets.js';
import { isTempo, tempoTeams } from '../sim/easyRace.js';

// the assistant you hired helps you see how good they are; with none you're on your own
setEye((d) => { if (!d.lineup) return null; const h = staffOf(d).assistant; return h ? { lvl: h.lvl + 1.5, name: h.name } : { lvl: 1.5 }; });

/**
 * @typedef {import('./track.js').TrackMeet} TrackMeet
 * @typedef {import('./track.js').Team} Team
 * @typedef {import('./track.js').HistEntry} HistEntry
 * @typedef {import('../util.js').RNG} Rng
 * @typedef {'hs'|'college'|'pro'} DTier pro: a club (proClub.js)
 * @typedef {'xc'|'indoor'|'outdoor'} Part
 * @typedef {'easy'|'normal'|'push'} Load
 * @typedef {TrackMeet & { relays?: string[], relayLvl?: number, nTeams: number, champDist?: boolean, dists?: Partial<Record<string, number>>,
 *   qualify?: { teams?: number }, p?: number, stars?: number, home?: boolean }} DMeet a meet on the program's calendar (cross country or track); p, stars, home: how big it is, for one the coach picked, and whether it's their own (meetBook.js)
 * @typedef {{ week: number, type: 'train', summer?: boolean } | { week: number, type: 'meet', meet: DMeet }} Sched
 * @typedef {{ time: number, s: number, meet: string, venue?: string }} TrkPR
 * @typedef {{ events: number[], ievents: number[], prs: Partial<Record<number, TrkPR>>, season: string }} Trk
 * @typedef {{ pts: number, flat: number, ev: number, meet?: string, course?: string, s?: number }} BestRt
 * @typedef {import('./track.js').Ath & { id: string, first: string, last: string, sex: import('./career.js').Sex, yr: number,
 *   load?: Load, eased?: Load, scout: number, best?: Partial<Record<string, number>>, trk: Trk, tq: Partial<Record<string, boolean>>,
 *   th: HistEntry[], hrd: number, tactic: import('../sim/types.js').Tactic, rs?: number, rsUsed?: boolean,
 *   rsYrs?: number, buy: number, pers: import('./coaching.js').Pers, est: number, walk?: boolean,
 *   bestRt?: BestRt | null, sore: string | null, tr?: boolean, from?: string, interest?: number,
 *   offered?: boolean, scouted?: boolean, sct?: number, sctTop?: number, slow?: number, hid?: boolean, rv?: string, tal: number, resp?: number, mcap?: number, qr?: number, grit?: number, dur?: number, base?: number, peak?: number, qual?: number, fed?: number, qHist?: number[], fHist?: string[], wks?: number,
 *   plan?: import('./coaching.js').OwnPlan, est0?: { s: number, v: number, t?: number }, est1?: number,
 *   committed?: boolean, gone?: string, called?: number, calls?: number, visited?: boolean, nil?: number, deal?: PC.Deal, talks?: PC.Talks,
 *   nr?: number, tried?: number, snap?: import('./progress.js').Snap[], ys?: import('./seasonStats.js').YearRow[], wl?: import('./seasonStats.js').Work[] }} Member a runner on the roster (or a prospect); coaching.js
 *   fills in pers, buy, sore and est when a runner joins. sct: how often they've been watched, sctTop: what they could be, slow: seconds their listed time is off,
 *   hid: nobody else lists them (scout.js); rv: the rival coach after them (rivalCoach.js)
 * @typedef {{ t: string, k?: string }} Line
 * @typedef {{ s: number, label: string, place: number, indiv?: boolean }} Trophy
 * @typedef {{ time: number, name: string, s: number, meet: string }} Rec
 * @typedef {{ s: number, week: number, meet: string, key: string, course: string, teamPlace: number | null, of: number,
 *   score: number | null, top: { name: string, place: number, ev?: number } | null, part?: string, track?: boolean,
 *   n?: number, prs?: number, relay?: { key: string, place: number } }} Result
 * @typedef {{ w: number, l: number, last?: { s: number, meet: string, won: boolean } }} H2H
 * @typedef {{ s: number, part: Part, id: string | null, name: string, label: string, kind: string,
 *   meet?: string | null, place?: number | null, ev?: number | null, pts?: number, tier?: string }} Honor
 * @typedef {import('./managerTrack.js').MeetDay} MeetDay
 * @typedef {{ v: number, seed: number, tier: DTier, sex: 'M'|'F', region: string, team: Team & { prestige?: number },
 *   coach: string, build: string, season: number, wi: number, prestige: number, roster: Member[], lineup: string[],
 *   packLeader: string | null, plan: import('./coaching.js').Plan, sched: Sched[],
 *   results: Partial<Record<string, Result>>, qual: Partial<Record<string, boolean>>, history: Result[],
 *   qauto?: string, qi?: Partial<Record<string, string[]>>, adv?: Partial<Record<string, string[]>>,
 *   trophies: Trophy[], log: { s: number, w: number, text: string, kind: string }[],
 *   form: Partial<Record<string, number>>, strength: Record<string, number>, lbase?: Partial<Record<string, number>>,
 *   phase: 'season'|'recruit'|'jobs', part?: Part, tm: MeetDay | null, rest: { k: string, ids: string[] } | null, scr?: import('./scratches.js').Scratched | null,
 *   tq: Partial<Record<string, boolean>>, relays: Partial<Record<string, string[]>>,
 *   h2h: Partial<Record<string, H2H>>, recs: Partial<Record<string, Rec>>,
 *   closed: Partial<Record<string, { n: number } | true>>, honours: Honor[], rivals: { id: string, kind: string }[],
 *   allEv?: number, preRank?: number, natl?: { s: number, id: string }, goal: { key: string, place: number, text: string }, grads?: { name: string, ovr: number }[],
 *   left?: { name: string, ovr: number }[], prospects: Member[] | null, points: number,
 *   hist?: { s: number, trk?: boolean, rank: number, goal: string, met: boolean, team?: string,
 *     rows: { meet: string, place: number | null, of: number }[] }[],
 *   rep: number, career: Stint[], jobs?: Jobs | null,
 *   project: string | null, auto: boolean, turnout?: keyof typeof TURNOUT, visits?: number, tut?: import('./tutorial.js').Tut | null, jv: import('./coaching.js').Plan,
 *   tw: { s: number, w: number, groups: Partial<Record<import('./coaching.js').Group, import('./coaching.js').GroupSheet>> }
 *     | null, talk?: { key: string, k: import('./coaching.js').TalkKey } | null,
 *   ev?: import('./coachEvents.js').CoachEvent | null, evAt?: string, slot?: string, profile?: string | null,
 *   bus?: import('./busHome.js').Bus, summer?: { s: number, k: import('./coaching.js').SummerKey }, ran?: { name: string, seasons: number, races: number, wins: number, titles: number, peak: number, best: string[] },
 *   tac?: import('./tactics.js').Tac | null, rt?: import('./runnerTalk.js').Talks, tt?: import('./timeTrial.js').Trial | null, top?: import('./seasonStats.js').Top,
 *   within?: boolean, chem?: CH.Chem, funds?: UP.Funds, school?: SchoolAdj, schoolNews?: string[], schoolTold?: number,
 *   staff?: import('./staff.js').Staff, staffOff?: { s: number, names: string[] }, year?: import('./budget.js').Year, boss?: import('./director.js').Boss, inbox?: import('./inbox.js').Box,
 *   sc?: import('./scout.js').Scouting, rc?: Record<string, import('./rivalCoach.js').Book>, alum?: import('./alumni.js').Alum[], hofS?: number, book?: MB.Book }} Dynasty
 *   sc: this year's scouting trips; rc: the record against each rival coach in recruiting; alum, hofS: who ran for you, and when the last hall of fame place was given
 *   book: the meets of the fall, and what they are worth (meetBook.js)
 *   staff, year, boss, inbox: who works for the coach, the year's big choices, what the director wants, and the messages (office.js)
 *   within: the cross country season of a coach with other groups too (coachFall.js)
 *   summer: the one picked, and for which season (coaching.js); ran: the coach's own running career, if they had one (oldSchool.js)
 *   ev: this week's question (coachEvents.js); slot: the save slot it lives in (slots.js); school: how the
 *   school has changed under this coach (facilities, academics, campus life; prestige is d.prestige), reset
 *   on a move; schoolNews: the last off-season's changes, in words
 * @typedef {{ id: string, name: string, colors: string[], tier: DTier, sex: 'M'|'F', from: number, to?: number,
 *   why?: string }} Stint a spell in one job, seasons from..to (to unset: the job now)
 * @typedef {{ id: string, tier: DTier, region: string, idx: number, name: string, colors: string[], prestige: number,
 *   level: number, conf?: string, div?: import('./programs.js').Div, job?: 'head' }} Offer job: head coach of the whole track team (tfCoach.js); a job offer from another program (idx: in HS_TEAMS[region]; a college goes by its id)
 * @typedef {{ offers: Offer[], fired: boolean, delta: number, was: number }} Jobs the off-season's job market
 * @typedef {{ teamId: string, place: number, score: number }} TeamScore
 * @typedef {[string, string, string, string, number, number, string, string, import('./programs.js').Div?, string?]} College
 *   a college in names.js (Division I, or SMALL_COLLEGES with its division and division region)
 * @typedef {import('./programs.js').SchoolAdj} SchoolAdj
 * @typedef {[string, string, string, string]} School a high school in names.js
 */

const KEY = 'harrier.dynasty';
// every college: Division I first, so a saved offer's index into COLLEGES still finds the same school
const COLS = /** @type {College[]} */ (COLLEGE_ROWS);
const COL_AT = new Map(COLS.map((x, i) => [`c${x[1]}`, i]));
/** @param {string} id */
const colById = (id) => COLS[COL_AT.get(id) ?? -1];
/** A row from names.js as teamFromTuple reads it. @param {College | School} x @returns {(string | number)[]} */
const row = (x) => /** @type {(string | number)[]} */ (x.slice(0, 8));
/** A college's division. @param {College} x */
const colDiv = (x) => x[8] ?? 'D1';
/** The division the coach's team races in (high school: none, so Division I's). @param {Pick<Dynasty, 'tier' | 'team'>} d */
export const divNow = (d) => (d.tier === 'college' ? progDiv(progNow(d)) : 'D1');
/** Whose best its ranking is of, where it isn't the country's: California's or the Northwest's own. @param {Dynasty} d */
export const whereNow = (d) => (d.tier === 'college' ? DIVISIONS[divNow(d)].where : d.tier === 'pro' ? 'of the 18 clubs' : undefined);
/** How many years its runners have: two at a junior college. @param {Dynasty} d */
export const yearsOf = (d) => (d.tier === 'college' ? yearsAt(programById(d.team.id)) : d.tier === 'pro' ? 99 : 4); // (a club's go when their contracts do)
/** The coach's program as it is this season (asIn). @param {Pick<Dynasty, 'team'> & { strength?: Dynasty['strength'] }} d */
const progNow = (d) => asIn(programById(d.team.id), inLeague(d));
const SCHOOLS = /** @type {Record<string, School[]>} */ (/** @type {unknown} */ (HS_TEAMS));
/** The cross country calendar. @param {Parameters<typeof seasonSchedule>} args @returns {Sched[]} */
const xcSchedule = (...args) => /** @type {Sched[]} */ (/** @type {unknown} */ (seasonSchedule(...args)));

/** A line about a coaching save for the save picker. @param {Partial<Dynasty> | null} d
 * @returns {import('./slots.js').SlotSum | null} */
function slotSummary(d) {
  const team = d?.team;
  if (!isObj(team) || !Array.isArray(d?.roster)) return null;
  const hs = d.tier === 'hs', F = d.sex === 'F';
  const who = hs ? ['boys', 'girls'] : ['men', 'women'];
  return { name: String(team.name), line: `${hs ? 'High school' : d.tier === 'pro' ? 'Pro club,' : 'College'} ${who[F ? 1 : 0]}${TC.isJob(d) ? `, ${TC.jobName(d.job).toLowerCase()}` : ''}`,
    more: `${String(d.coach)}, season ${Number(d.season) || 1}`, color: team.colors[0], prof: d.profile ?? null };
}
/** A save of another coach's job goes the way of the distance coach's: the slots, the menu and the past coaches know it as one. @param {TC.TfTeam | null} d @returns {Dynasty | null} */
const asDynasty = (d) => /** @type {Dynasty | null} */ (/** @type {unknown} */ (d));
/** the player's coaching saves: up to five, one at a time under KEY (slots.js) */
export const dynastySlots = slotsFor(KEY, slotSummary);

/** the coaching save being played (it knows its slot, so it saves back there) @returns {Dynasty | null} */
export function loadDynasty() {
  const d = migrateDynasty(dynastySlots.mark(/** @type {unknown} */ (store.get(KEY))));
  if (TC.isJob(d)) {
    const h = /** @type {TC.TfTeam} */ (d);
    if (h.xc) { h.xc = ready(h.xc) ?? undefined; keepIn(h); }
    return d;
  }
  return ready(d);
}
/** Read back, what the coach's pages need filled in. @param {Dynasty | null} d @returns {Dynasty | null} */
function ready(d) {
  if (d) MB.lendAll(d);
  const m = d && /** @type {Dynasty | null} */ (CO.ensureCoaching(d));
  const out = m ? ensureCareer(TM.ensureTeam(ensureLeague(m), teamOffset(m))) : null;
  // saves from before season goals: one set now (the season's end and the hub both read it)
  if (out && !out.goal) { try { seasonGoal(out); } catch (e) { console.error('dynasty goal', e); } }
  return out;
}
/** the team a cross country season is part of, for a coach with other groups too: saving the one saves the other @type {WeakMap<Dynasty, TC.TfTeam>} */
const HOSTS = new WeakMap();
/** @param {Dynasty} d */
export const hostOf = (d) => HOSTS.get(d);
/** @param {TC.TfTeam} h */
export function keepIn(h) { if (h.xc) HOSTS.set(h.xc, h); }
/** @param {Dynasty} d */
export function saveDynasty(d) { const all = asDynasty(hostOf(d) ?? null) ?? d; return dynastySlots.save(all, () => packDynasty(all)); }
/**
 * The save as written: `results` point into `history`, and the runners' race times are to the
 * hundredth (savePack.js); migrateDynasty reads it back. The dynasty itself is left alone.
 * @param {Dynasty} d @returns {Dynasty}
 */
export function packDynasty(d) {
  if (TC.isJob(d)) { const h = TC.pack(d); return /** @type {Dynasty} */ (asDynasty(h.xc ? { ...h, xc: packDynasty(h.xc) } : h)); }
  if (!isObj(d.results) || !Array.isArray(d.history) || !Array.isArray(d.roster)) return d;
  const roster = d.roster.map((a) => (isObj(a) && Array.isArray(a.th) ? { ...a, th: a.th.map(packRow) } : a));
  return { ...d, roster, results: /** @type {Dynasty['results']} */ (packResults(d.results, d.history, (r) => r)) };
}
/** delete a coaching save (the one being played, unless another slot is named); the other slots stay
 * @param {string | null} [slot] */
export const deleteDynasty = (slot = dynastySlots.activeId()) => dynastySlots.remove(slot);

export const BUILDS = {
  rebuild: { label: 'Rebuild', sub: 'Thin roster', off: -4 },
  contender: { label: 'Contender', sub: 'Solid core', off: 0 },
  power: { label: 'Powerhouse', sub: 'Expected to win', off: 4.5 },
};
/** @param {string} k @returns {k is keyof typeof BUILDS} */
export const isBuild = (k) => Object.hasOwn(BUILDS, k);
export const LOADS = {
  easy: { label: 'Easy', k: 0.75 }, normal: { label: 'Normal', k: 1 }, push: { label: 'Push', k: 1.15 },
};
const ROSTER_MAX = { hs: 18, college: 15, pro: 12 };
/** High school turnout: everyone who comes out makes the team, a tryout keeps the best, or the coach picks. */
export const TURNOUT = {
  open: { label: 'No cuts', sub: 'Everyone who turns out runs' },
  tryout: { label: 'Tryout', sub: 'The fastest make it' },
  pick: { label: 'Coach picks', sub: 'You choose who stays' },
};
const OPEN_MAX = 30; // a no-cut team's limit
/** @param {Dynasty} d */
const rosterMax = (d) => (d.tier === 'hs' && d.turnout === 'open' ? OPEN_MAX : ROSTER_MAX[d.tier]);
/** @param {{ tier: DTier, sex: import('./career.js').Sex }} d */
export const divOf = (d) => divFor(d.tier, d.sex);
/** @param {number} p @param {DTier} tier */
export const potStars = (p, tier) => clamp(Math.round((p - (tier === 'hs' ? 30 : 50)) / 7), 1, 5);
/** @param {number} y */
export const yrLabel = (y) => ['Fr', 'So', 'Jr', 'Sr'][clamp(y, 1, 4) - 1];

/** @param {Dynasty} d @param {string} text */
export function note(d, text, kind = '') {
  d.log.unshift({ s: d.season, w: d.sched.at(d.wi)?.week ?? 0, text: d.tier === 'pro' ? clubSay(text) : text, kind });
  d.log = d.log.slice(0, 60);
}
/** @param {Dynasty} d */
export const current = (d) => d.sched[d.wi];
/** @param {Dynasty} d */
export const inSummer = (d) => !!(/** @type {{ summer?: boolean } | undefined} */ (d.sched.at(d.wi))?.summer);
/** @param {Dynasty} d @param {Sched} e */
export function meetSkipped(d, e) {
  if (e.type !== 'meet') return false;
  if (e.meet.track) return !TM.hasEntries(d, e.meet);
  return !!(e.meet.needs && !d.qual[e.meet.needs] && !indivOf(d, e.meet).length);
}
/**
 * The runners who race a round as individuals, the team having missed out.
 * @param {Dynasty} d @param {DMeet} meet @returns {string[]}
 */
export function indivOf(d, meet) {
  if (!meet.needs || d.qual[meet.needs]) return [];
  return (d.qi?.[meet.needs] ?? []).filter((id) => byId(d, id));
}

/** The strength offset of a team in makeField terms, from the top seven. @param {Dynasty} d */
export function teamOffset(d) {
  if (d.tier === 'pro') return PC.offset(d);
  const top = d.roster.filter((a) => !a.injury).map((a) => ovr(a.a)).sort((x, y) => y - x).slice(0, 7);
  while (top.length < 7) top.push(30);
  return top.reduce((s, x) => s + x, 0) / 7 - BASE_LEVEL[d.tier] + 7.5;
}

/**
 * A new runner, calibrated so a roster built at offset `off` races like a league team of strength
 * `off`. `avoid`: others whose names this one shouldn't share, beyond the roster (a recruiting class).
 * @param {Rng} rng @param {Dynasty} d @param {number} yr @param {number} off @param {Member[]} avoid
 * @returns {Member}
 */
export function freshAthlete(rng, d, yr, off, avoid = []) {
  const base = BASE_LEVEL[d.tier] + off - 8.5;
  const age = (d.tier === 'hs' ? 13 : 17) + yr;
  const [mi, q] = priorTraining(rng, d.tier, yr);
  // what they've done shows: a runner on miles and good workouts is that bit faster already
  const typ = MILES[d.tier].def * (d.tier === 'hs' ? 0.35 + yr * 0.15 : 0.7);
  const level = base + (yr - (yearsOf(d) + 1) / 2) * (d.tier === 'hs' ? 3.2 : 2.4) + rng.normal(0, 4.5) + (mi - typ) * 0.12 + (q - 0.55) * 8;
  const book = new NameBook([...d.roster, ...avoid]);
  /** @type {Parameters<typeof makeAthlete>[1]} */
  const opts = /** @type {never} */ ({ sex: d.sex, level, age, region: d.region, tier: d.tier, book });
  const a = /** @type {Member} */ (/** @type {unknown} */ (makeAthlete(rng, opts)));
  a.yr = yr; a.load = 'normal';
  a.scout = clamp(Math.round(a.pot + rng.normal(0, 5)), 40, 99);
  a.best = {};
  ensureTrainingState(a, d.tier);
  return /** @type {Member} */ (CO.background(a, d.tier, rng, mi, q));
}

/**
 * The miles a week a new runner has been doing, and how good their work has been (0.3: none to speak
 * of, 0.8: a good program). Most high school freshmen haven't run at all; a few have run a lot.
 * @param {Rng} rng @param {DTier} tier @param {number} yr @returns {[number, number]}
 */
function priorTraining(rng, tier, yr) {
  const M = MILES[tier];
  if (tier === 'hs' && yr === 1) {
    const u = rng.next();
    if (u < 0.55) return [rng.int(0, 6), rng.range(0.28, 0.42)]; // new to running
    if (u < 0.85) return [rng.int(10, 25), rng.range(0.38, 0.6)]; // some summer running, a club
    return [rng.int(25, 50), rng.range(0.5, 0.78)]; // already a runner
  }
  const mi = tier === 'hs' ? M.def * (0.35 + yr * 0.15) + rng.normal(0, M.def * 0.3) : rng.normal(M.def * 0.75, M.def * 0.2);
  return [clamp(Math.round(mi), 0, M.max), clamp(rng.normal(tier === 'hs' ? 0.52 : 0.6, 0.1), 0.28, 0.85)];
}

/**
 * A college team's tuple from COLLEGES as a team: prestige for the men's or the women's side.
 * @param {College} team @param {string} sex
 */
function collegeTeam(team, sex) {
  const prestige = team[sex === 'F' ? 5 : 4] || Math.max(team[4], team[5]);
  return { ...teamFromTuple(row(team), 'c'), prestige, region: team[6], conf: team[7], kitStyle: /** @type {const} */ ('stripe'),
    ...(team[8] && team[8] !== 'D1' ? { div: team[8] } : {}) };
}
/** @param {Rng} rng @param {Dynasty} d */
export function leaguePool(rng, d, div = divNow(d)) {
  if (d.tier === 'pro') return PC.others(rng);
  const side = d.sex === 'F' ? 5 : 4;
  if (d.tier !== 'hs') {
    const level = (/** @type {College} */ x) => (x[side] - 75) * 0.25;
    // the teams in the coach's division (Division I's draws as they always were)
    return COLS.filter((x) => x[side] > 0 && colDiv(x) === div).map((x) => ({ id: `c${x[1]}`, s: level(x) + rng.normal(0, 1.4) }));
  }
  // every school in every state: the named ones are a little stronger on average
  return HL.schools(d.team.id).map((x) => ({ id: x.id, s: rng.normal(x.named ? 0.5 : -1, 4.2) }));
}
/**
 * Saves from before the full high-school league (20 schools a region): the rest of the schools
 * join at their usual strength. Never throws.
 * @param {Dynasty} d
 */
function ensureLeague(d) {
  if (d.tier !== 'hs' || !isObj(/** @type {unknown} */ (d.strength))) return d;
  const rng = new RNG(d.seed + 4242);
  d.lbase ??= {};
  // schools that are no longer in the league (the old West's split into California and the Southwest)
  for (const id of Object.keys(d.strength)) {
    if (HL.schoolById(id)) continue;
    delete d.strength[id]; delete d.lbase[id]; delete d.form?.[id];
  }
  if (Array.isArray(d.rivals)) d.rivals = d.rivals.filter((r) => !isObj(r) || r.id === d.team.id || !!HL.schoolById(r.id));
  for (const x of HL.schools(d.team.id)) {
    if (x.id === d.team.id || x.id in d.strength) continue;
    d.strength[x.id] = +rng.normal(x.named ? 0.5 : -1, 4.2).toFixed(2);
    d.lbase[x.id] = 0;
  }
  return d;
}
/** A season begins with every college in the division: a save from before they were all here is joined by the rest, at their usual
 * strength, and never in the middle of one. @param {Dynasty} d */
function joinColleges(d) {
  if (d.tier !== 'college') return;
  const base = (d.lbase ??= {}), old = inLeague(d).old, pool = leaguePool(new RNG(d.seed + 4243), d, programById(d.team.id)?.div);
  if (!old && pool.every((p) => p.id === d.team.id || p.id in d.strength)) return;
  const here = new Set(pool.map((p) => p.id));
  for (const id of Object.keys(d.strength)) if (!here.has(id)) { delete d.strength[id]; delete base[id]; delete d.form[id]; }
  for (const p of pool) {
    if (p.id === d.team.id || p.id in d.strength) continue;
    d.strength[p.id] = +p.s.toFixed(2);
    base[p.id] = +(p.s * 0.7).toFixed(2);
  }
}
/** The colleges in the season: the team's own, and the league's (old: from before they were all here). @param {Pick<Dynasty, 'team'> & { strength?: Dynasty['strength'] }} d @returns {NonNullable<import('./programs.js').Has>} */
function inLeague(d) {
  const ids = Object.keys(d.strength ?? {}), old = !!ids.length && ids.every(isFirst);
  return Object.assign((/** @type {string} */ id) => id === d.team.id || id in (d.strength ?? {}), { old });
}
/** A team's strength now: the program plus this season's form. @param {Dynasty} d @param {string} id */
const nowStr = (d, id) => (id === d.team.id ? teamOffset(d) : d.strength[id] ?? -99) + (d.form[id] ?? 0);
/** The best `n` of these teams. @param {Dynasty} d @param {string[]} ids @param {number} n */
const bestOf = (d, ids, n) => [...ids].sort((a, b) => nowStr(d, b) - nowStr(d, a)).slice(0, n);
/** This season's national champions first, whatever their form says, once that meet is run. @template {{ id: string, r: number }} T
 * @param {Dynasty} d @param {T[]} rows best first @returns {T[]} */
function crowned(d, rows) {
  const i = d.natl?.s === d.season ? rows.findIndex((x) => x.id === d.natl?.id) : -1;
  if (i > 0) { const [w] = rows.splice(i, 1); w.r = rows[0].r + 0.1; rows.unshift(w); }
  return rows;
}
/** The state's teams, best first @param {Dynasty} d */
const stateOrder = (d) => crowned(d, [...HL.circles(d.team.id, d.region).state, d.team.id].map((id) => ({ id, r: nowStr(d, id) })).sort((a, b) => b.r - a.r));
/** Where the team stands in its state (high school). @param {Dynasty} d */
export const stateRank = (d) => 1 + stateOrder(d).findIndex((x) => x.id === d.team.id);
/** The state's top teams, the team among them. @param {Dynasty} d @param {number} n */
export function stateTable(d, n = 20) {
  return stateOrder(d).map(({ id, r }, i) => ({ id, r, me: id === d.team.id, rank: i + 1 }))
    .filter((x) => x.rank <= n || x.me);
}

/** The real conference and region sizes, for the season calendar. @param {Dynasty} d */
function collegeSchedOpts(d) {
  const prog = progNow(d);
  if (!prog) throw new Error(`no program ${d.team.id}`);
  const div = progDiv(prog), { prefer, near } = regionField(d, prog);
  return { teamMode: true, conf: confAt(prog, d.sex), after: hasRegional(prog, d.sex), confTeams: confIn(prog, d.sex, inLeague(d)).length,
    regionTeams: new Set([...prefer, ...near, d.team.id].filter(inLeague(d))).size, div, dreg: prog.dreg, own: prog.home, nats: natsField(prog, d.sex, inLeague(d)) };
}
/** The program's regional field: its NCAA region (Division II and III: the division's region), and the nearby ones.
 * @param {Dynasty} d @param {import('./programs.js').Program} prog */
function regionField(d, prog) {
  const div = progDiv(prog);
  return regionPrefer(div === 'D1' ? (inLeague(d).old ? d.region : prog.dreg) : prog.dreg || prog.region, d.sex, div, inLeague(d));
}

/**
 * A runner's best performance rating. Saves from before ratings kept only course bests:
 * rate those on each course's usual day.
 * @param {Dynasty} d @param {Member} a @returns {BestRt | null}
 */
export function bestRating(d, a) {
  if (a.bestRt) return a.bestRt;
  /** @type {BestRt | null} */
  let best = null;
  for (const [k, t] of Object.entries(a.best ?? {})) {
    const [cid, D] = k.split(':'), course = courseById(cid);
    if (!course || t === undefined) continue;
    /** @type {Parameters<typeof rate>[1]} */
    const how = /** @type {never} */ ({ course, D: +D, sex: d.sex === 'F' ? 'F' : 'M', day: usualDay(course) });
    try {
      const rt = rate(t, how);
      if (rt && (!best || rt.pts > best.pts)) best = { pts: rt.pts, flat: rt.flat, ev: rt.ev, course: cid };
    } catch (e) { console.warn('rating', e); }
  }
  return best;
}

/**
 * Saves from before the real programs: the fictional college becomes a real one (see
 * LEGACY_IDS), and the league is rebuilt around it. Never throws.
 * @param {unknown} raw @returns {Dynasty | null}
 */
export function migrateDynasty(raw) {
  if (TC.isJob(raw)) { // (another coach's job: tfCoach.js)
    const h = TC.mend(raw);
    if (h?.xc) h.xc = migrateDynasty(h.xc) ?? undefined;
    return asDynasty(h);
  }
  if (isObj(raw) && /** @type {Dynasty} */ (raw).allEv == null) /** @type {Dynasty} */ (raw).allEv = (Number(/** @type {Dynasty} */ (raw).season) || 1) + 1; // (a save from before the other events: its track teams are scored from all of them next season)
  if (!isObj(raw) || !raw.team || !Array.isArray(raw.roster)) return null;
  const d = /** @type {Dynasty} */ (raw);
  if (!Array.isArray(d.log)) d.log = []; // (lists a damaged save could lack, read on every page)
  if (!Array.isArray(d.hist)) d.hist = [];
  if (!Array.isArray(d.history)) d.history = [];
  if (isObj(d.results)) unpackResults(d.results, d.history); // results saved as places in the history
  try { if (d.tier === 'college') realCollege(d); else if (d.tier === 'hs') nikeRegion(d); } catch (e) { console.error('dynasty migration', e); }
  if (!isObj(d.school)) d.school = {}; // saves from before school attributes: the school as it was
  return d;
}
/**
 * Saves from before the Nike regions: a West school is in California or the Southwest now, and so is its
 * team (stints and job offers keep their names). Never throws.
 * @param {Dynasty} d
 */
function nikeRegion(d) {
  if (d.region !== 'West') return;
  d.region = hsRegion('West', d.team?.name) ?? 'California';
  if (isObj(d.team)) d.team.region = d.region;
  const jobs = /** @type {unknown} */ (d.jobs);
  if (isObj(jobs) && Array.isArray(jobs.offers)) {
    for (const o of /** @type {Offer[]} */ (jobs.offers)) {
      if (o?.tier !== 'hs') continue;
      const m = migrateHsSchool(o.region, o.idx);
      if (m) Object.assign(o, m);
    }
  }
}
/** @param {Dynasty} d */
function realCollege(d) {
  const id = currentId(d.team.id);
  const tuple = colById(id);
  if (!tuple) return;
  const raw = /** @type {unknown} */ (d.strength);
  const was = /** @type {Partial<Record<string, number>>} */ (isObj(raw) ? raw : {});
  const gone = Object.keys(was).some((k) => !COL_AT.has(k));
  // (a season begun before all the colleges came has them in the divisions they were in: joinColleges puts that right)
  const divs = (/** @type {string} */ k) => { const p = programById(currentId(k)); return p ? [p.div, p.was?.div ?? p.div] : []; }, div = divs(id);
  const other = Object.keys(was).some((k) => { const x = divs(k); return !!x.length && !x.some((v) => div.includes(v)); });
  const stale = id !== d.team.id || d.region !== tuple[6] || gone || other;
  if (!stale) return;
  d.team = collegeTeam(tuple, d.sex);
  d.region = tuple[6];
  const rng = new RNG(d.seed + 99);
  /** @type {Partial<Record<string, number>>} */
  const old = {};
  for (const [k, v] of Object.entries(was)) old[currentId(k)] = v;
  d.strength = {}; d.lbase = {};
  for (const p of leaguePool(rng, d)) {
    if (p.id === d.team.id) continue;
    d.strength[p.id] = +(old[p.id] ?? p.s).toFixed(2);
    d.lbase[p.id] = +(p.s * 0.7).toFixed(2);
  }
  d.form = {};
  const wi = d.wi;
  // the cross country calendar remade for the real program (a track part's calendar kept), the summer's weeks still first
  // so the week the save was on stays the same week
  if (Array.isArray(/** @type {unknown} */ (d.sched)) && (d.part ?? 'xc') === 'xc') {
    const summer = d.sched.filter((e) => /** @type {{ summer?: boolean } | null} */ (e)?.summer);
    d.sched = [...summer, ...xcSchedule('college', d.region, d.season, collegeSchedOpts(d))];
    d.wi = Math.min(wi, d.sched.length);
  }
  saveDynasty(d);
}

/** A high school from its row, by its own id in the league (a made-up school's isn't its short name). @param {(string | number)[]} t */
function hsTeamOf(t) {
  const team = teamFromTuple(t, 'h'), own = HL.schoolById(team.id) ?? HL.everySchool().find((s) => s.short === team.short && s.name === team.name);
  return own ? { ...team, id: own.id } : team;
}
/**
 * @param {{ tier: DTier, sex: 'M'|'F', region: string, team: College | School, build: keyof typeof BUILDS,
 *   coach?: string }} o
 */
export function newDynasty({ tier, sex, region, team, build, coach }) {
  const seed = (Math.random() * 1e9) | 0;
  const rng = new RNG(seed);
  const t = tier === 'hs' ? { ...hsTeamOf(row(team)), region, kitStyle: /** @type {const} */ ('sash') }
    : tier === 'pro' ? PC.clubTeam(`p${team[1]}`) : collegeTeam(/** @type {College} */ (team), sex);
  const prestige = t.prestige ?? 0;
  const off = tier === 'hs' ? BUILDS[build].off : (prestige - 75) * 0.25 + BUILDS[build].off * 0.5;
  const d = /** @type {Dynasty} */ (/** @type {unknown} */ ({
    v: 1, seed, tier, sex, region: tier === 'hs' ? region : t.region ?? region, team: t, coach: coach?.length ? coach : 'Coach',
    build,
    season: 1, wi: 0, prestige: tier !== 'hs' ? prestige : 60 + BUILDS[build].off * 4,
    roster: [], lineup: [], packLeader: null,
    plan: { focus: 'base', miles: MILES[tier].def },
    sched: null, results: {}, qual: {}, history: [], trophies: [], log: [], form: {}, strength: {}, phase: 'season', school: {}, allEv: 1,
  }));
  const n = tier === 'hs' ? 16 : ROSTER_MAX[tier] - 1;
  if (tier === 'pro') PC.firstRoster(rng, d); else for (let i = 0; i < n; i++) d.roster.push(freshAthlete(rng, d, (i % yearsOf(d)) + 1, off));
  // the league: every other program gets a persistent strength
  const pool = leaguePool(rng, d);
  d.lbase = {};
  for (const p of pool) {
    if (p.id === t.id) continue;
    d.strength[p.id] = +p.s.toFixed(2);
    d.lbase[p.id] = d.tier !== 'hs' ? +(p.s * (d.tier === 'pro' ? 1 : 0.7)).toFixed(2) : 0;
  }
  CO.ensureCoaching(d); d.auto = true;
  TM.ensureTeam(d, teamOffset(d));
  ensureCareer(d);
  startSeason(d);
  for (const a of d.roster) CO.buildUp(d, a);
  note(d, `${d.coach} takes over at ${stop(t.name)} ${BUILDS[build].sub}.`, 'good');
  markTour(d); // a brand new program gets the training tour
  saveDynasty(d);
  return d;
}

/** Ranking → the season's place to aim for at the big championship (rank 0: unranked, still aiming high). */
const GOALS = [[3, 1], [8, 4], [15, 10]];
export const SUMMER = 10; // weeks of summer training before cross country
/** @param {Dynasty} d */
export function startSeason(d) {
  joinColleges(d);
  Object.assign(d, { wi: 0, qual: {}, qi: {}, adv: {}, phase: 'season', form: {}, part: 'xc', tm: null, rest: null, tq: {} });
  for (const a of d.roster) { TM.ensureRunner(d, a); a.tq = {}; }
  const prog = d.tier === 'college' ? progNow(d) : null;
  // the summer first: ten weeks of training before the first meet, counted down to the season
  const off = d.tier === 'pro' ? 6 : SUMMER, summer = Array.from({ length: off }, (_, i) => ({ week: i - off, type: /** @type {const} */ ('train'), summer: true }));
  const xc = xcSchedule(d.tier, d.region, d.season, prog ? collegeSchedOpts(d) : { teamMode: true });
  d.sched = [...summer, ...(d.tier === 'pro' ? PC.xcYear(xc) : xc)];
  autoLineup(d);
  CO.ensureCoaching(d); CO.applyTeamAuto(d);
  if (d.tier === 'college' && !d.within) { // next year's class, recruited through the season
    d.prospects = makeProspects(d, new RNG(d.seed + d.season * 6143), false);
    d.points = RP_WEEK; d.visits = VISITS + UP.moreVisits(d);
  }
  const rk = d.tier === 'pro' ? (d.preRank = poll(d).findIndex((x) => x.id === d.team.id) + 1) : seasonGoal(d);
  OF.yearStart(d, officeOf(d));
  note(d, `Season ${d.season}, ${rk ? `ranked ${ordinal(rk)}` : 'unranked'}. Goal: ${d.goal.text}`);
}
/** What the office pages and the director go by: the rank in its conference and the country, and the places open next year. @param {Dynasty} d */
export function officeOf(d) {
  const prog = d.tier === 'college' ? progNow(d) : null, me = teamOffset(d);
  const ids = prog ? confIn(prog, d.sex, inLeague(d)) : d.tier === 'hs' ? HL.circles(d.team.id, d.region).conf : [];
  return { conf: 1 + ids.filter((id) => id !== d.team.id && (d.strength[id] ?? -99) > me).length, open: openNext(d), rank: poll(d).findIndex((x) => x.id === d.team.id) + 1 };
}
/** The season's goal, from where the team is ranked; that rank. @param {Dynasty} d */
function seasonGoal(d) {
  const rk = poll(d).findIndex((x) => x.id === d.team.id) + 1;
  d.preRank = rk;
  const champ = d.tier === 'hs' ? 'State championship' : DIVISIONS[divNow(d)].champ;
  const place = rk > 0 ? GOALS.find(([lim]) => rk <= lim)?.[1] : undefined;
  const text = place === 1 ? `Win the ${champ}.` : `Top ${place === 4 ? 'four' : 'ten'} at the ${champ}.`;
  d.goal = place ? { key: d.tier === 'hs' ? 'state' : 'nationals', place, text }
    : confGoal(d);
  if (d.tier === 'hs') d.goal = hsGoal(d, rk);
  return rk;
}

/** A college's goal at its conference meet: top three, or in a big conference one place better than it's ranked there. @param {Dynasty} d */
function confGoal(d) {
  const prog = progNow(d), me = teamOffset(d);
  const ahead = prog ? confIn(prog, d.sex, inLeague(d)).filter((id) => id !== d.team.id && (d.strength[id] ?? -99) > me).length : 0;
  const juco = isJuco(prog), place = Math.max(3, juco ? ahead + 1 : ahead); // (ahead + 1 is where it's ranked: with half its team new, that's enough of a junior college)
  const at = juco && prog && /^Region|California$/.test(confAt(prog, d.sex).short) ? 'regional' : 'conference championship';
  return { key: 'conf', place, text: `Finish top ${['three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][place - 3] ?? place} at the ${at}.` };
}
/**
 * A high school's goal, by where it stands nationally and in its state: most teams aim to get
 * to State, the best to win it, and the weakest to do well in their conference.
 * @param {Dynasty} d @param {number} rk national rank (0: unranked)
 */
function hsGoal(d, rk) {
  const sr = stateRank(d);
  if (rk > 0 && rk <= 6) return { key: 'nationals', place: 5, text: 'Top five at Nike Cross Nationals.' };
  if (sr <= 2) return { key: 'state', place: 1, text: 'Win the State championship.' };
  if (sr <= 6) return { key: 'state', place: 4, text: 'Top four at State, and on to the regional.' };
  if (sr <= 16) return { key: 'state', place: 99, text: 'Qualify for the State championship as a team.' };
  return { key: 'conf', place: 4, text: 'Top four at the conference championship.' };
}

/** The best first, as far as you and your assistant can tell (seen.js). @param {Dynasty} d @returns {(x: Member, y: Member) => number} */
const byLooks = (d) => (x, y) => looks(d, y) - looks(d, x);
/** The assistant's seven. @param {Dynasty} d */
export function autoLineup(d) {
  const ok = d.roster.filter((a) => !a.injury && !TM.isRedshirt(d, a)).sort(byLooks(d));
  d.lineup = ok.slice(0, 7).map((a) => a.id);
  if (!d.packLeader || !d.lineup.includes(d.packLeader)) d.packLeader = d.lineup.at(2) ?? null;
}
/** The seven topped up from the best of the rest (after someone leaves). @param {Dynasty} d */
function autoFill(d) {
  const spare = d.roster.filter((a) => !a.injury && !TM.isRedshirt(d, a) && !d.lineup.includes(a.id)).sort(byLooks(d));
  while (d.lineup.length < 7 && spare.length) d.lineup.push(/** @type {Member} */ (spare.shift()).id);
  if (!d.packLeader || !d.lineup.includes(d.packLeader)) d.packLeader = d.lineup.at(2) ?? null;
}
/** @param {Dynasty} d @param {string} id */
export const byId = (d, id) => d.roster.find((a) => a.id === id);
/** A runner the page knows is on the roster. @param {Dynasty} d @param {string} id @returns {Member} */
export function rosterAth(d, id) {
  const a = byId(d, id);
  if (!a) throw new Error(`${id} is not on the roster`);
  return a;
}
/** A week's meet, if it is a race week. @param {Sched} e */
export const meetOf = (e) => (e.type === 'meet' ? e.meet : null);

/** National poll: persistent strength plus this season's form; the national champions on top after nationals. @param {Dynasty} d */
export function poll(d) {
  const mine = teamOffset(d);
  /** @type {{ id: string, r: number, me?: boolean }[]} */
  const all = Object.entries(d.strength).map(([id, s]) => ({ id, r: s + (d.form[id] ?? 0) }));
  all.push({ id: d.team.id, r: mine + (d.form[d.team.id] ?? 0), me: true });
  return crowned(d, all.sort((a, b) => b.r - a.r)).slice(0, 25);
}
/** @param {Dynasty} d @param {string} id @returns {Team | { id: string, name: string, colors: string[], short?: undefined }} */
export function teamName(d, id) {
  if (id === d.team.id) return d.team;
  const h = HL.schoolById(id);
  if (h) return hsTeam(h);
  const c = colById(currentId(id)), club = id.startsWith('p') ? clubById(id) : null;
  if (club) return club;
  return c ? teamFromTuple(row(c), 'c') : { id, name: id, colors: ['#888', '#fff'] };
}

/** A league school as a team for a race. @param {HL.School} h @returns {Team} */
const hsTeam = (h) => ({ id: h.id, name: h.name, short: h.short, colors: [...h.colors], region: h.region,
  kitStyle: /** @type {const} */ ('sash') });

/** @param {Dynasty} d */
export function weekRisk(d) {
  const e = current(d), raceWeek = e?.type === 'meet' && !meetSkipped(d, e), fac = (FAC_RISK[schoolNow(d).facilities] ?? 1) * UP.weekMods(d, false).risk;
  const well = d.roster.filter((a) => !(a.injury > 0));
  let sum = 0;
  for (let i = 0; i < RISK_RUNS; i++) {
    const rng = new RNG(hashStr(`${d.seed}:${d.season}:${d.wi}:risk:${i}`));
    for (const a of well) sum += CO.weekOnce(d, a, { rng, raceWeek, fac });
  }
  return well.length ? sum / (well.length * RISK_RUNS) : 0;
}
/** how many times over (in the summer they do more or less of the plan, as luck has it) */
const RISK_RUNS = 4;

// --- the week ----------------------------------------------------------------
/** a rash from a flooded meet (ivy.js), in the week's lines and the notebook @param {Dynasty} d @param {number} wi @param {boolean} last @returns {Line[]} */
function itching(d, wi, last) {
  const L = ivyWeek(d, { wi, last, coach: true, tired: (id) => { const a = byId(d, id); if (a) a.fatigue = Math.min(1.6, a.fatigue + 0.05); } });
  if (L[0]) note(d, L[0], '');
  return L.map((t) => ({ t }));
}
/** the miles a week each is on now @param {Dynasty} d */
export const milesOf = (d) => (/** @type {Member} */ a) => CO.planFor(d, a).miles;
const SORE_SITES = ['calf', 'shin', 'Achilles', 'hamstring', 'foot', 'hip'];
/** @param {Dynasty} d */
export function advanceWeek(d) {
  const rng = new RNG(d.seed + d.season * 211 + d.wi * 13);
  const e = current(d);
  const raceWeek = e.type === 'meet' && !meetSkipped(d, e);
  /** @type {{ injuries: Member[], risers: Member[], returns: Member[], sore: Member[], settled: Member[],
   *   freelance: Member[], fedUp: Member[], quit: Member[], tw?: unknown, news: Line[] }} */
  const rep = { injuries: [], risers: [], returns: [], sore: [], settled: [], freelance: [], fedUp: [], quit: [], news: /** @type {Line[]} */ ([]) };
  /** @type {Partial<Record<string, unknown>>} */
  const weeks = {};
  CO.ensureCoaching(d);
  const lapsed = CE.answerEvent(d, false); // a question left unanswered is a no
  if (lapsed) note(d, lapsed.t, lapsed.k ?? '');
  const shape = shapeOf(d); // before the week (the workout re-reads it)
  // the school: better facilities, fewer injuries; a lively campus, happier runners
  const sch = schoolNow(d);
  const up = UP.weekMods(d, inSummer(d)), mods = { fac: (FAC_RISK[sch.facilities] ?? 1) * up.risk, life: (sch.life ? (sch.life - 70) * 0.0004 : 0) + up.mood, dev: up.dev, rest: up.rest };
  for (const a of d.roster) {
    const was = a.injury, before = ovr(a.a), sore = a.sore;
    // each runner trains on their group's week (varsity or JV), scaled by their load
    /** @type {{ r: { injured?: number }, wk: unknown, g: string }} */
    const { r, wk, g } = CO.runnerWeek(d, a, { rng, raceWeek, rep, ...mods, dev: devFor(d, a, mods.dev) });
    weeks[g] ??= wk;
    if (r.injured) {
      rep.injuries.push(a);
      note(d, `${fullName(a)} is hurt (${sore ?? rng.pick(SORE_SITES)}), out ${r.injured} ${r.injured === 1 ? 'week' : 'weeks'}.`, 'bad');
    }
    if (was && !a.injury) rep.returns.push(a);
    if (ovr(a.a) > before) rep.risers.push(a);
  }
  for (const a of d.roster) if (UP.leftOut(d, a, (x) => ovr(x.a))) a.morale = clamp(a.morale - 0.012, 0.1, 1);
  CH.chemWeek(d);
  for (const l of CH.promisesNow(d, milesOf(d), { races: !TM.inTrack(d) })) note(d, l.t, l.k);
  rep.tw = CO.teamWorkouts(d, rng, weeks);
  worked(d); keepSnaps(d);
  rep.news = d.tier === 'college' && d.phase === 'season' ? recruitWeek(d, new RNG(d.seed + weekKeyOf(d) * 31 + 5)) : []; // its own draws
  rep.news.push(...OF.week(d, rep), ...itching(d, d.wi, d.wi + 1 >= d.sched.length));
  const sh = shapeLine(d, shape);
  if (sh) rep.news.unshift(sh);
  for (const a of rep.sore) note(d, `${fullName(a)} has a sore ${a.sore}.`, 'bad');
  for (const a of rep.fedUp) note(d, `${fullName(a)} is fed up with the training. Ease off or they may quit.`, 'bad');
  for (const a of rep.quit) { // gone: off the roster and out of the seven
    note(d, `${fullName(a)} quit the team.`, 'bad');
    d.roster = d.roster.filter((x) => x !== a);
    d.lineup = d.lineup.filter((id) => id !== a.id);
    if (d.packLeader === a.id) d.packLeader = d.lineup.at(2) ?? null;
    if (d.project === a.id) d.project = null;
  }
  if (rep.quit.length) autoFill(d);
  // the rest of the league moves too (and trains through the summer as sensibly as you may)
  const lift = CO.summerOf(d) ? CO.RIVAL_SUMMER : 0;
  for (const id of Object.keys(d.strength)) d.strength[id] = +(d.strength[id] + rng.normal(0.08 + lift, 0.12)).toFixed(2);
  benchInjured(d);
  return rep;
}
/**
 * The seven's 5K shapes (each runner's workout-read estimate) before the week, and where each
 * stood when the season began (kept on the runner the first week they're in the seven), with what
 * each really was in at the time (t).
 * @param {Dynasty} d @returns {Map<Member, { v: number, t: number }>}
 */
function shapeOf(d) {
  /** @type {Map<Member, { v: number, t: number }>} */
  const m = new Map();
  for (const id of d.lineup) {
    const a = byId(d, id);
    if (!a) continue;
    const v = CO.est5k(a), t = a.est1 ?? shape5k(a);
    if (a.est0?.s !== d.season) a.est0 = { s: d.season, v, t: +t.toFixed(1) };
    m.set(a, { v, t });
  }
  return m;
}
/**
 * What the week's training did, in the number a coach watches: the seven's 5K shape, against last
 * week and the start of the season, runner by runner. Only after a week with a varsity workout
 * (the shape is read from workouts), in cross country season. The reading is off by several seconds
 * either way: slower is only said when they really are.
 * @param {Dynasty} d @param {Map<Member, { v: number, t: number }>} before @returns {Line | null}
 */
function shapeLine(d, before) {
  if (before.size < 5 || TM.inTrack(d) || inSummer(d) || !d.tw?.groups.v) return null;
  let now = 0, wk = 0, all = 0, wkT = 0, allT = 0;
  for (const [a, { v, t }] of before) {
    const e = CO.est5k(a), is = a.est1 ?? shape5k(a);
    now += e; wk += v - e; all += (a.est0?.v ?? v) - e;
    wkT += t - is; allT += (a.est0?.t ?? is) - is;
  }
  const n = before.size, real = (/** @type {number} */ x, /** @type {number} */ t) => Math.round(x < 0 && t / n > -0.5 ? 0 : x / n) || 0;
  const W = real(wk, wkT), A = real(all, allT);
  const dir = (/** @type {number} */ x) => (x === 0 ? 'no change' : `${Math.abs(x)} s ${x > 0 ? 'quicker' : 'slower'}`);
  let k = '';
  if (W !== 0) k = W > 0 ? 'good' : 'bad';
  return { t: `The seven's 5K shape: ${fmtTime(now / n, 0)} on average${W || A ? `, ${dir(W)} this week, ${dir(A)} since the season began` : ''}.`, k };
}
/** An injured runner falls out of the seven automatically. @param {Dynasty} d */
function benchInjured(d) {
  const hurt = (/** @type {string} */ id) => !!byId(d, id)?.injury;
  if (!d.lineup.some(hurt)) return;
  const spare = d.roster.filter((a) => !a.injury && !TM.isRedshirt(d, a) && !d.lineup.includes(a.id)).sort(byLooks(d));
  d.lineup = d.lineup.map((id) => (hurt(id) ? spare.shift()?.id ?? id : id));
  if (!d.packLeader || !d.lineup.includes(d.packLeader)) d.packLeader = d.lineup.at(2) ?? null;
}
/** @param {Dynasty} d */
export function nextWeek(d) {
  d.wi++;
  const h = hostOf(d);
  if (h) TC.alongside(h, d); // (the rest of the team has its fall too)
  if (d.wi >= d.sched.length) return 'season-end';
  CO.applyTeamAuto(d);
  const e = current(d), m = e.type === 'meet' && !meetSkipped(d, e) && !indivOf(d, e.meet).length ? e.meet : null;
  CE.rollEvent(d, { season: d.phase === 'season' && !TM.inTrack(d) && !inSummer(d) && !rideOf(d), meet: m, // (one to answer at a time)
    jv: d.roster.filter((a) => !d.lineup.includes(a.id) && !TM.isRedshirt(d, a)) });
  CH.rollScene(d, { on: d.phase === 'season' && !inSummer(d) && !rideOf(d) && !CE.eventOf(d), meet: TM.inTrack(d) ? null : m?.name ?? null, milesOf: milesOf(d) });
  for (const l of OF.newWeek(d, { summer: inSummer(d), busy: !!rideOf(d) || !!CE.eventOf(d) || !!CH.sceneOf(d), meet: m?.name ?? null })) note(d, l.t, l.k);
  return 'ok';
}

// --- meets ---------------------------------------------------------------------
/**
 * The forecast for a meet, the same in the week's preview and on race day.
 * @param {Dynasty} d @param {DMeet | null | undefined} meet
 */
export const meetForecastFor = (d, meet) =>
  (meet ? meetForecast(courseById(meet.course), d.seed + d.season * 7919, `${meet.key}:${meet.name}`,
    meetMonth(d.tier, d.sched, meet)) : null);

/** @param {Dynasty} d @param {DMeet} meet */
export function buildMeet(d, meet) {
  const race = new Race(meetSetup(d, meet));
  race.tallyTeam(d.team.id); // for the results page: each runner's race in a line (sim/moments.js)
  return race;
}
/** the race, all but built: who runs, where and how far @param {Dynasty} d @param {DMeet} meet */
export function meetSetup(d, meet) {
  const rng = new RNG(d.seed + d.season * 1013 + d.wi * 37 + 3);
  const divKey = divOf(d), course = courseFor(meet.course);
  const dist = meetDistance(meet, course, divKey, d.sex);
  const solo = indivOf(d, meet), ids = solo.length ? solo : d.lineup;
  const seven = ids.map((id) => byId(d, id)).filter((a) => a !== undefined).filter((a) => !a.injury);
  /** @type {Record<string, { freshness: number, dayForm: number, packLeader?: string }>} */
  const extra = {}, team = CH.chemFx(d);
  for (const a of seven) {
    extra[a.id] = { freshness: freshness(a), dayForm: dayFormRoll(rng, a) + (a.morale - 0.6) * 0.01 + CO.talkFx(d, a) + team };
    if (d.packLeader && a.id !== d.packLeader && a.tactic === 'pack') extra[a.id].packLeader = d.packLeader;
  }
  const local = d.tier === 'hs' && !meet.big && meet.key !== 'nationals';
  const best = !!meet.champ && ['nationals', 'state', 'regional'].includes(meet.key);
  const { opts, nTeams } = d.tier === 'hs' ? hsField(d, meet, rng, solo.length > 0)
    : fieldOpts(d, meet, (local ? Math.min(meet.nTeams, 12) : meet.nTeams) - 1, rng);
  // (a club's runner at Worlds runs for the country, with those the other clubs sent)
  const us = d.tier === 'pro' && !meet.clubs, side = us ? { ...USA_TEAM, id: d.team.id } : d.team;
  /** @type {Parameters<typeof makeField>[1]} */
  const cfg = /** @type {never} */ ({ divKey, nTeams: Math.max(1, nTeams), level: BASE_LEVEL[d.tier],
    region: local ? d.region : null, strength: d.strength, best, include: [{ team: side, athletes: seven, extra }], clubs: !!meet.clubs,
    exclude: [d.team.id], ...opts });
  const field = makeField(rng, cfg);
  if (us) { let n = 6 - seven.length; field.entrants = field.entrants.filter((e) => e.teamId !== 'nUSA' || n-- > 0); }
  return { course, divKey, distance: dist, entrants: field.entrants, teams: field.teams, playerIds: [], ...easyFor(meet, null, [d.seed, d.season, d.wi], d.team.id),
    scoring: scoringFor(d.tier), meetName: meet.name, award: awardFor('d', d, meet), forecast: meetForecastFor(d, meet) ?? undefined,
    ...(solo.length ? {} : planned(d, field.entrants, field.teams, dist)), ...(solo.length || us ? {} : { rivalPlans: RC.plansFor(d, field.teams) }) };
}
/** How the coach wants it raced (tactics.js). @param {Dynasty} d @param {import('./tactics.js').Field['entrants']} entrants @param {import('./tactics.js').Field['teams']} teams @param {number} distance */
const planned = (d, entrants, teams, distance) => { return { plan: tacPlan(d, { entrants, teams, distance }) ?? { teamId: d.team.id, k: /** @type {const} */ ('own'), live: true } }; };
/**
 * High school: who's at the meet. The early meets draw on the state and the region; the
 * post-season on the conference, the sectional, and the teams that came through each round
 * (yours and, from the rounds you didn't see, the best of the others).
 * @param {Dynasty} d @param {DMeet} meet @param {Rng} rng @param {boolean} solo the team isn't through, only runners
 */
function hsField(d, meet, rng, solo) {
  const C = HL.circles(d.team.id, d.region), me = C.me;
  const adv = (/** @type {string} */ k) => (d.adv?.[k] ?? []).filter((id) => id !== d.team.id);
  /** the best `n` of each group of others, beside the teams that came through from ours */
  const rounds = (/** @type {string} */ k, /** @type {(s: HL.School) => string} */ grp, /** @type {string[]} */ pool, /** @type {number} */ n) => {
    const mine = grp(/** @type {HL.School} */ (me));
    const others = pool.filter((id) => grp(/** @type {HL.School} */ (HL.schoolById(id))) !== mine);
    const groups = [...new Set(others.map((id) => grp(/** @type {HL.School} */ (HL.schoolById(id)))))];
    const ours = d.adv?.[k] ? adv(k) : bestOf(d, pool.filter((id) => !others.includes(id)), solo ? n : n - 1);
    return [...ours, ...groups.flatMap((g) => bestOf(d, others.filter((id) => grp(/** @type {HL.School} */ (HL.schoolById(id))) === g), n))];
  };
  /** @type {string[]} */
  let ids;
  switch (meet.key) {
    case 'dual': ids = rng.shuffle([...C.conf]).slice(0, meet.nTeams - 1); break;
    case 'invite': ids = rng.shuffle([...C.state]).slice(0, meet.nTeams - 1); break;
    case 'big': { // the region's best and a crowd of others
      const top = bestOf(d, C.region, 12);
      ids = [...top, ...rng.shuffle(C.region.filter((id) => !top.includes(id))).slice(0, meet.nTeams - 13)];
      break;
    }
    case 'away': { // (booked by the coach, budget.js: some of the best in the country, and the rest of those who came)
      const all = Object.keys(d.strength), top = bestOf(d, all, 30);
      ids = [...rng.shuffle(top).slice(0, 8), ...rng.shuffle(all.filter((id) => !top.includes(id))).slice(0, meet.nTeams - 9)];
      break;
    }
    case 'conf': ids = C.conf; break;
    case 'sectional': ids = C.sect; break;
    case 'state': ids = rounds('sectional', (s) => `${s.sect}`, C.state.filter((id) => HL.schoolById(id)?.state === me.state), HL.ADVANCE.sectional); break;
    case 'regional': ids = rounds('state', (s) => s.state, C.region, HL.stateAdvance(d.region)); break;
    case 'nationals': {
      const all = HL.schools(d.team.id).map((s) => s.id).filter((id) => id !== d.team.id);
      const auto = rounds('regional', (s) => s.region, all, HL.ADVANCE.regional);
      const rest = bestOf(d, all.filter((id) => !auto.includes(id)), HL.NATS_TEAMS);
      ids = [...auto, ...rest].slice(0, HL.NATS_TEAMS - (solo ? 0 : 1));
      break;
    }
    default: ids = meet.p == null ? rng.shuffle([...C.state]).slice(0, meet.nTeams - 1) : bookField(d, meet, rng, C.region, C.state, Object.keys(d.strength));
  }
  const teams = ids.map((id) => HL.schoolById(id)).filter((s) => !!s).map(hsTeam);
  return { opts: { teams }, nTeams: teams.length };
}
/**
 * Who comes to a meet from the coach's book: the more it's worth the more teams, and the more of them the best around. A very big one has some of the country's best.
 * @param {Dynasty} d @param {DMeet} meet @param {Rng} rng @param {string[]} region @param {string[]} near @param {string[]} all @returns {string[]}
 */
function bookField(d, meet, rng, region, near, all) {
  const n = meet.nTeams - 1, p = meet.p ?? 0, k = Math.round(n * MB.topPart(p)), not = (/** @type {string[]} */ ids) => ids.filter((id) => id !== d.team.id);
  const far = p >= 80 ? rng.shuffle(bestOf(d, not(all), 40)).slice(0, Math.round(k * 0.5)) : [], best = rng.shuffle(bestOf(d, not(region).filter((id) => !far.includes(id)), Math.max(24, k))).slice(0, k - far.length);
  const got = new Set([...far, ...best]), rest = rng.shuffle(not(near.length > n - k ? near : region).filter((id) => !got.has(id))).slice(0, n - got.size);
  return [...got, ...rest];
}
/** Where the team stands among those a big meet picks from: a high school's region, a college's division. @param {Dynasty} d */
export function bookRank(d) {
  if (d.tier === 'pro') return 1;
  const mine = teamOffset(d), ids = d.tier === 'hs' ? HL.circles(d.team.id, d.region).region : Object.keys(d.strength);
  return 1 + ids.filter((id) => id !== d.team.id && (d.strength[id] ?? -99) > mine).length;
}
/** What the coach's book goes by. @param {Dynasty} d */
export const bookCtx = (d) => { if (UP.hasFunds(d)) UP.funds(d); return { mine: teamOffset(d), rank: bookRank(d) }; };
/** This season's way to nationals, if it is the real one (a season begun before it was in the game has its own). @param {Dynasty} d */
const natsQ = (d) => d.sched.flatMap((x) => (x.type === 'meet' && x.meet.qualify?.field ? [x.meet] : [])).at(0) ?? null;
/** The teams through to nationals: from the round you were in as it went, the rest by the poll. @param {Dynasty} d @param {import('./programs.js').Program} prog @param {DMeet} round */
function natsTeams(d, prog, round) {
  const ids = [d.team.id, ...Object.keys(d.strength)], div = progDiv(prog), by = NATIONALS[div].by;
  const first = (d.adv?.[round.key] ?? []).filter((id) => programById(id)?.[by] === prog[by]);
  if (d.qual[round.key] === true && d.qauto === round.key) first.push(d.team.id);
  const out = throughTo(div, bestOf(d, ids, ids.length), { key: prog[by], ids: first });
  return d.qual[round.key] === false ? out.filter((id) => id !== d.team.id) : out;
}
/**
 * College: the conference meet is the real conference, and regionals draw on the NCAA region
 * first (the region and its neighbors, nobody from across the country).
 * @param {Dynasty} d @param {DMeet} meet @param {number} n @param {Rng} rng
 */
function fieldOpts(d, meet, n, rng) {
  const prog = d.tier === 'college' ? progNow(d) : null;
  /** @type {{ only?: string[], pool?: Team[], prefer?: string[], near?: string[], div?: import('./programs.js').Div, cols?: Team[], among?: number, solo?: { n: number, up: number, sd: number } }} */
  const opts = {};
  let nTeams = n;
  if (meet.p != null) {
    const all = Object.keys(d.strength), f = prog ? regionField(d, prog) : null, has = inLeague(d), region = f ? [...f.prefer, ...f.near].filter(has) : all, near = f ? f.prefer.filter(has) : all;
    const ids = bookField(d, meet, rng, region, near, all);
    if (!prog) return { opts: { pool: ids.map(clubById).filter((x) => !!x) }, nTeams: ids.length };
    return { opts: { ...drawOn(d.sex, progDiv(prog), has), only: ids }, nTeams: ids.length };
  }
  if (!prog) return { opts, nTeams };
  // the teams of the program's division; the good ones, at a meet with nobody in particular invited
  const has = inLeague(d);
  Object.assign(opts, drawOn(d.sex, progDiv(prog), has), meet.key === 'conf' || meet.champ ? {} : { among: 66 });
  if (meet.key === 'conf') {
    const only = confIn(prog, d.sex, has).filter((id) => id !== d.team.id);
    opts.only = only;
    nTeams = only.length;
  }
  const F = natsQ(d);
  if (meet.key === 'nationals' && F) { // the teams that are through, and the runners who are on their own
    const ids = natsTeams(d, prog, F), rest = ids.filter((id) => id !== d.team.id);
    const up = rest.reduce((s, id) => s + nowStr(d, id), 0) / Math.max(1, rest.length);
    return { opts: { ...opts, only: rest, solo: { n: NATIONALS[progDiv(prog)].indiv, up, sd: 1.6 } }, nTeams: rest.length };
  }
  if (meet.key !== 'regional' && meet.key !== 'dual') return { opts, nTeams };
  const field = regionField(d, prog), prefer = field.prefer.filter(has), near = field.near.filter(has);
  Object.assign(opts, { prefer, near });
  if (meet.key === 'regional') nTeams = Math.min(nTeams, prefer.filter((id) => id !== d.team.id).length + near.length);
  return { opts, nTeams };
}

/** @param {Dynasty} d @param {Race} race the finished race @param {DMeet} meet @returns {Line[]} */
export function recordMeet(d, race, meet) {
  const teams = race.teamScores();
  const mine = teams.find((t) => t.teamId === d.team.id);
  const ours = race.results().filter((x) => x.r.teamId === d.team.id);
  const easy = tempoTeams(race); // (a team that ran it as a tempo hasn't lost to anyone)
  const lines = [teamForm(d, meet, teams, mine, easy)], won = meet.key === 'nationals' && teams.find((t) => t.place === 1);
  if (won) d.natl = { s: d.season, id: won.teamId };
  for (const x of ours) {
    const a = byId(d, x.r.ath.id);
    if (a) lines.push(...xcRunner(d, race, meet, a, x));
  }
  const lead = ours.at(0);
  const led = lead && `${fullName(lead.r.ath)} led the team, ${ordinal(lead.place)} in ${fmtTime(lead.r.time)}.`;
  if (led) lines.push({ t: led });
  lines.push(...TM.recordXC(d, race, meet)); // each runner's result, program records, rivals
  if (meet.champ) lines.push(...xcTitles(d, meet, mine, ours));
  if (meet.qualify) lines.push(...xcQualify(d, race, meet, teams, mine));
  xcEntry(d, meet, teams.length, mine, lead);
  for (const l of CH.promisesAfter(d, meet.name, ours.map((x) => String(x.r.ath.id)))) { lines.push(l); note(d, l.t, l.k); }
  busHome(d, race, meet, ours);
  lines.push(...afterAway(d, meet.key, mine?.place ?? null), ...MB.afterMeet(d, meet, mine?.place ?? null));
  const itch = ivyRace(d, race, meet, d.team.id);
  if (itch) lines.push({ t: itch }, ...(d.wi + 1 >= d.sched.length ? itching(d, d.wi + 1, true) : []));
  saveDynasty(d);
  return lines;
}
/**
 * The meet in the program's history and the notebook.
 * @param {Dynasty} d @param {DMeet} meet @param {number} of @param {TeamScore | undefined} mine
 * @param {{ place: number, r: import('../sim/types.js').Runner } | undefined} lead
 */
function xcEntry(d, meet, of, mine, lead) {
  const top = lead ? { name: fullName(lead.r.ath), place: lead.place } : null;
  const entry = { s: d.season, week: current(d).week, meet: meet.name, key: meet.key, course: meet.course,
    teamPlace: mine?.place ?? null, of, score: mine?.score ?? null, top };
  d.history.push(entry);
  d.results[`${d.season}:${meet.key}`] = entry;
  let as = mine ? `${ordinal(mine.place)} as a team` : 'no team score';
  if (mine?.place === 1 && meet.champ) as = 'team champions';
  note(d, `${meet.name}: ${as}.`, mine && mine.place <= 3 ? 'good' : '');
}
/**
 * Form for the poll: beat the teams around you and you climb. The team's line.
 * @param {Dynasty} d @param {DMeet} meet @param {TeamScore[]} teams @param {TeamScore | undefined} mine @param {Set<string>} [easy] @returns {Line}
 */
function teamForm(d, meet, teams, mine, easy) {
  for (const t of teams) {
    if (easy?.has(t.teamId)) continue;
    const f = (d.form[t.teamId] ?? 0) * 0.7 + ((teams.length / 2 - t.place) / teams.length) * (meet.champ ? 3 : 1.6);
    d.form[t.teamId] = +f.toFixed(2);
  }
  if (!mine) return { t: 'No team score.', k: 'bad' };
  const t = `Team: ${ordinal(mine.place)} of ${teams.length} with ${mine.score} points.`;
  return { t, k: mine.place <= 3 ? 'good' : '' };
}
/**
 * One runner's race: best rating, course PR, and what a race does to a runner.
 * @param {Dynasty} d @param {Race} race @param {DMeet} meet @param {Member} a
 * @param {{ place: number, r: import('../sim/types.js').Runner }} x @returns {Line[]}
 */
function xcRunner(d, race, meet, a, x) {
  const k = `${meet.course}:${race.D}`;
  const rt = ratingOf(race, x.r); // best performance rating, across courses (js/sim/rating.js)
  if (rt && (!a.bestRt || rt.pts > a.bestRt.pts)) {
    a.bestRt = { pts: rt.pts, flat: rt.flat, ev: rt.ev, meet: meet.name, course: meet.course, s: d.season };
  }
  const best = (a.best ??= {}), prev = best[k];
  const pr = !!x.r.time && (!prev || x.r.time < prev);
  if (pr && x.r.time) best[k] = x.r.time;
  a.fatigue = clamp(a.fatigue + 0.12, 0, 1.6);
  a.a.iq = clamp(a.a.iq + 0.3 * clamp((a.pot + 4 - a.a.iq) / 25, 0, 1), 1, 99);
  const exp = 1 + race.runners.filter((r) => ovr(r.ath.a) > ovr(a.a) && !isTempo(race, r)).length;
  a.morale = clamp(a.morale + clamp((exp - x.place) / Math.max(5, exp), -0.5, 0.5) * 0.15, 0.1, 1);
  return pr && prev ? [{ t: `${fullName(a)}: course PR, ${fmtTime(x.r.time)}.`, k: 'good' }] : [];
}
/**
 * A championship: the team's trophy and an individual champion.
 * @param {Dynasty} d @param {DMeet} meet @param {TeamScore | undefined} mine
 * @param {{ place: number, r: import('../sim/types.js').Runner }[]} ours @returns {Line[]}
 */
function xcTitles(d, meet, mine, ours) {
  if (mine?.place === 1) {
    d.trophies.push({ s: d.season, label: `${meet.name}`, place: 1 });
  } else if (mine && mine.place <= 3) d.trophies.push({ s: d.season, label: `${meet.name}`, place: mine.place });
  const w = ours.find((x) => x.place === 1);
  if (!w) return [];
  const label = `${meet.name}: ${fullName(w.r.ath)}, individual champion`;
  d.trophies.push({ s: d.season, label, place: 1, indiv: true });
  return [{ t: `${fullName(w.r.ath)} is the individual champion.`, k: 'good' }];
}
/**
 * Qualifying for the next round: a team place, or an at-large bid from the national poll; and
 * failing that, the best runners not on a team that goes through, as individuals.
 * @param {Dynasty} d @param {Race} race @param {DMeet} meet @param {TeamScore[]} teams
 * @param {TeamScore | undefined} mine @returns {Line[]}
 */
function xcQualify(d, race, meet, teams, mine) {
  const q = /** @type {{ teams?: number, indiv?: number, atLarge?: number, field?: number }} */ (meet.qualify ?? {});
  const nT = q.teams ?? 0, rk = poll(d).findIndex((x) => x.me) + 1, prog = d.tier === 'college' && q.field ? programById(d.team.id) : null;
  // (a junior college's meet can have teams of other regions in it)
  const first = isJuco(prog) && prog ? firstHome(prog, teams, nT, (id) => programById(id)?.dreg) : teams.filter((t) => t.place <= nT).map((t) => t.teamId);
  const auto = !!mine && first.includes(d.team.id);
  (d.adv ??= {})[meet.key] = first.filter((id) => id !== d.team.id);
  if (prog) { delete d.qual[meet.key]; d.qauto = auto ? meet.key : undefined; if (auto) d.qual[meet.key] = true; }
  const all = prog ? natsTeams(d, prog, meet) : null;
  const atLarge = !auto && !!mine && (all ? all.includes(d.team.id) : !!q.atLarge && rk > 0 && rk <= q.atLarge);
  d.qual[meet.key] = auto || atLarge;
  const through = new Set(all ?? d.adv[meet.key]);
  if (d.qual[meet.key]) through.add(d.team.id);
  /** @type {string[]} */
  const solo = [];
  let n = 0;
  for (const x of race.results()) {
    if (through.has(x.r.teamId) || !x.r.time) continue;
    if (n++ >= (q.indiv ?? 0)) break;
    if (x.r.teamId === d.team.id) solo.push(x.r.ath.id);
  }
  (d.qi ??= {})[meet.key] = d.qual[meet.key] ? [] : solo;
  const nx = d.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key);
  if (nx?.type !== 'meet') return [];
  if (auto) return [{ t: `Qualified for the ${nx.meet.name}.`, k: 'good' }];
  if (atLarge) return [{ t: `At-large bid for the ${nx.meet.name}.`, k: 'good' }];
  const who = solo.map((id) => byId(d, id)).filter((a) => !!a).map(fullName);
  if (d.tier === 'pro') return [who.length ? { t: `${list(who)} made the US team for the ${nx.meet.name}.`, k: 'good' } : { t: 'Nobody made the US team.' }];
  const team = `The team didn't qualify for the ${nx.meet.name}`;
  if (who.length) return [{ t: `${team}, but ${list(who)} ${who.length > 1 ? 'go' : 'goes'} as ${who.length > 1 ? 'individuals' : 'an individual'}.`, k: 'good' }];
  return [{ t: `${team}. That's the end of the season.`, k: 'bad' }];
}

// --- season end and off-season ---------------------------------------------------
/** @param {Dynasty} d */
export function seasonReview(d) {
  const g = d.goal;
  const r = d.results[`${d.season}:${g.key}`];
  const met = d.tier === 'pro' ? PC.goalMet(d) : !!(r?.teamPlace && r.teamPlace <= g.place);
  const rk = poll(d).findIndex((x) => x.me) + 1;
  return { goal: g, met, rank: rk, srank: d.tier === 'hs' ? stateRank(d) : 0,
    rows: d.history.filter((h) => h.s === d.season && !h.track) };
}

/** @param {Dynasty} d */
export function beginOffseason(d) {
  const rng = new RNG(d.seed + d.season * 7717);
  const rev = seasonReview(d);
  const was = d.prestige;
  d.prestige = prestigeAfter(d, rev.met, rev.rank);
  for (const l of CH.promisesNow(d, milesOf(d), { last: true })) note(d, l.t, l.k);
  d.schoolNews = schoolAfter(d, was, rev.met);
  for (const t of d.schoolNews.map(diaryLine).filter(Boolean)) note(d, t, /slipped|fell/.test(t) ? 'bad' : 'good');
  TM.closePart(d); // the honors of the part just finished
  for (const l of OF.yearEnd(d, rev)) note(d, l.t, l.k);
  const ends = d.tier === 'pro' ? PC.endings(d, rng) : null;
  const years = yearsOf(d), grads = ends?.gone ?? d.roster.filter((a) => a.yr >= years);
  d.roster = d.roster.filter((a) => a.yr < years);
  if (ends) for (const l of [...ends.lines, ...PC.payAll(d)]) note(d, l.t, l.k);
  const left = TM.portalOut(d, rng); // college: a few unhappy runners transfer out
  for (const a of [...d.roster, ...ends?.up ?? []]) {
    CO.mileCeiling(a, d.tier);
    offseasonGrowth(a, rng);
    if (TM.isRedshirt(d, a)) a.rsYrs = 1; else a.yr++; // a redshirt keeps their year of eligibility
    Object.assign(a, { injury: 0, sore: null, sharp: 0, stale: 0, sharpRun: 0 });
  }
  if (d.project && !d.roster.some((a) => a.id === d.project)) d.project = null;
  // league churn: everyone regresses toward their program's level a little
  for (const id of Object.keys(d.strength)) {
    const b = d.lbase?.[id] ?? 0;
    d.strength[id] = +(b + (d.strength[id] - 0.9 - b) * 0.65 + rng.normal(0, 1.8)).toFixed(2);
  }
  d.phase = 'recruit';
  d.grads = grads.map((a) => ({ name: fullName(a), ovr: ovr(a.a) }));
  d.left = left.map((a) => ({ name: fullName(a), ovr: ovr(a.a) }));
  leave(d, ends ? grads.filter((a) => !a.deal?.to) : grads);
  const joined = d.tier === 'college' ? joinCommits(d) : [];
  const left0 = (d.prospects ?? []).filter((p) => !p.gone && !p.committed && !joined.includes(p));
  d.prospects = d.tier === 'college' ? [...left0, ...makeProspects(d, rng, true, true)] : SC.applySeen(d, ends ? PC.market(d, rng, ends.up) : makeProspects(d, rng), newFace(d));
  d.points = d.tier === 'college' ? 6 : 4;
  if (joined.length) note(d, `${joined.map(fullName).join(', ')} ${joined.length > 1 ? 'join' : 'joins'} the team.`, 'good');
  d.hist ??= [];
  d.hist.push({ s: d.season, ...(TM.inTrack(d) ? { trk: true } : {}), rank: rev.rank, goal: rev.goal.text, met: rev.met, team: d.team.name,
    rows: rev.rows.map((r) => ({ meet: r.meet, place: r.teamPlace, of: r.of })) });
  if (!ends) note(d, years === 2 ? `${grads.length} runner${grads.length === 1 ? ' is' : 's are'} done here after two years.` : `${grads.length} senior${grads.length === 1 ? '' : 's'} graduate.`);
  if (left.length) note(d, `${left.map(fullName).join(' and ')} entered the transfer portal and left.`, 'bad');
  d.jobs = jobMarket(d, rev, new RNG(d.seed + d.season * 5113));
  if (d.jobs.offers.length) d.phase = 'jobs'; else d.jobs = null;
  if (d.jobs?.fired) note(d, `${d.team.name} let ${d.coach} go after season ${d.season}.`, 'bad');
  saveDynasty(d);
  return { grads, rev, left };
}

/**
 * The school as it is under this coach: its prestige (d.prestige), academics, campus life, facilities and
 * climate. A high school has no academics or campus life to speak of here: only facilities.
 * @param {Dynasty} d
 */
export function schoolNow(d) {
  const adj = isObj(d.school) ? d.school : {};
  if (d.tier === 'hs') {
    const f = Math.min(4, hsSchool(d.team.short).facilities + (adj.f ?? 0));
    return { prestige: d.prestige, facilities: f, acad: 0, life: 0, climate: '', div: null };
  }
  const p = programById(d.team.id);
  if (!p) return { prestige: d.prestige, facilities: 2, acad: 70, life: 70, climate: '', div: null };
  const q = adjusted(p, { [p.id]: { ...adj, p: 0 } });
  return { prestige: d.prestige, facilities: q.facilities, acad: q.acad, life: q.life, climate: climateOf(q), div: q.div };
}
/**
 * The off-season's change to the school (facilities, and after a national title academics and campus
 * life), with a line on the prestige change: what changed, and why. College only.
 * @param {Dynasty} d @param {number} was prestige before the season's change @param {boolean} goalMet
 * @returns {string[]}
 */
function schoolAfter(d, was, goalMet) {
  if (d.tier === 'pro') return PC.moneyIn(d, was, goalMet);
  if (d.tier !== 'college') return [];
  d.school ??= {};
  if (UP.hasFunds(d)) UP.funds(d); // (a save from before this: what it had banked)
  const div = divNow(d), now = schoolNow(d);
  const rows = d.history.filter((h) => h.s === d.season && !h.track);
  const nat = rows.find((h) => h.key === 'nationals'), conf = rows.find((h) => h.key === 'conf');
  const best = nat?.top?.place ?? null;
  const season = { team: nat?.teamPlace ?? null, conf: conf?.teamPlace ?? null, best,
    aa: best && best <= ALL_AMERICAN[div] ? 1 : 0, rank: poll(d).findIndex((x) => x.me) + 1 || 0 };
  const { lines } = schoolSeason(d.school, { name: d.team.name, prestige: was, facilities: now.facilities, div, season,
    prestigeMoves: false, own: UP.hasFunds(d) });
  const dp = d.prestige - was;
  const { pts, why } = seasonSuccess(season, div);
  if (UP.hasFunds(d)) UP.yearMoney(d, { pts, goal: goalMet });
  const good = [goalMet ? 'the season goal met' : '', ...why].filter(Boolean).join(', ');
  if (dp > 0) lines.unshift(`${d.team.name}'s prestige rose from ${was} to ${d.prestige}${good ? `: ${good}` : ''}.`);
  if (dp < 0) lines.unshift(`${d.team.name}'s prestige slipped from ${was} to ${d.prestige}: the season fell short of its goal${why.length ? ` (despite ${why.join(', ')})` : ''}.`);
  if (!dp) lines.unshift(`${d.team.name}'s prestige holds at ${was}: ${goalMet ? 'the season goal met' : 'the season goal missed'}${why.length ? `, with ${why.join(', ')}` : ''}.`);
  return lines;
}
/** @param {Dynasty} d @param {boolean} met @param {number} rank */
export function prestigeAfter(d, met, rank) {
  // a program's standing follows its results over years: a point or two a good season (a title, a
  // top-five finish), so a contender takes the best part of a decade to become a powerhouse
  if (d.tier !== 'college') return clamp(Math.round(d.prestige + (met ? 2 : -2)), 30, 99);
  const title = d.trophies.some((t) => t.s === d.season && t.place === 1 && !t.indiv && /NCAA|NAIA|NJCAA|CCCAA|NWAC/.test(t.label ?? ''));
  return clamp(Math.round(d.prestige + (met ? 1 : -1) + (rank && rank <= 5 ? 1 : 0) + (title ? 1 : 0)), d.prestige < 50 || isJuco(progNow(d)) ? 30 : 50, 99); // (a small school climbs a point or two at a time as well)
}
/** A junior college's class: more of them, a little better for its prestige (they have a year to grow there, not three) and keener. */
const JUCO_CLASS = { n: 22, off: -1, pull: 0.15 };
/**
 * A recruiting class, and transfers in the portal (college, in the off-season). High school: the
 * freshmen who turn out, more at a bigger program.
 * @param {Dynasty} d @param {Rng} rng @param {boolean} [portalToo] @param {boolean} [portalOnly]
 */
function makeProspects(d, rng, portalToo = true, portalOnly = false) {
  let n = d.tier === 'college' ? (yearsOf(d) === 2 ? JUCO_CLASS.n : 16) : rng.int(7, 10) + Math.round((d.prestige - 50) / 6) + OF.turnout(d).n;
  if (portalOnly) n = 0;
  /** @type {Member[]} */
  const out = [];
  const base = d.tier === 'college' ? (d.prestige - 75) * 0.2 - (yearsOf(d) === 2 ? JUCO_CLASS.off : 4) : (d.prestige - 60) * 0.15 - 5.5 + OF.turnout(d).up;
  const off = () => base + rng.normal(0, 3);
  const portal = portalToo ? TM.portalIn(d, rng, (yr, r = rng) => freshAthlete(r, d, yr, base + r.normal(0, 3) - 1, out)) : [];
  for (let i = 0; i < n + portal.length; i++) {
    const p = i < n ? freshAthlete(rng, d, 1, off(), out) : portal[i - n];
    // a few real gems in every class
    if (rng.chance(0.15)) {
      const up = rng.int(4, 10);
      p.pot = clamp(p.pot + up, 40, 99); p.tal = clamp(p.tal + up, 35, 99);
      for (const k of /** @type {(keyof Member['a'])[]} */ (Object.keys(p.a))) p.a[k] = clamp(p.a[k] + 3, 1, 99);
    }
    p.scout = clamp(Math.round(p.pot + rng.normal(0, UP.scoutMiss(d))), 40, 99);
    p.scouted = false;
    if (!p.tr) p.from = d.tier === 'college' ? rng.pick(Object.keys(HS_TEAMS)) : d.region;
    p.interest = d.tier === 'hs' ? 1 : interest(d, p, rng);
    p.offered = false;
    out.push(p);
  }
  return out.sort((a, b) => ovr(b.a) - ovr(a.a));
}
/** One more prospect, for a scouting trip to turn up (scout.js). @param {Dynasty} d @returns {(rng: Rng, up: number) => Member} */
const newFace = (d) => (rng, up) => {
  const all = [...d.prospects ?? []];
  if (d.tier === 'pro') return PC.senior(rng, d, up, all);
  const p = freshAthlete(rng, d, 1, (d.tier === 'college' ? (d.prestige - 75) * 0.2 - (yearsOf(d) === 2 ? JUCO_CLASS.off : 4) : (d.prestige - 60) * 0.15 - 5.5) + up, all);
  p.from = d.region; p.interest = d.tier === 'hs' ? 1 : interest(d, p, rng);
  return p;
};
/** A trip to watch them run. @param {Dynasty} d @param {number} i which of this week's meets */
export function scoutTrip(d, i) {
  const r = SC.go(d, i, newFace(d));
  if (r) for (const l of r.lines.slice(0, 1)) note(d, l.t, l.k);
  return r;
}
/** How keen a prospect is on the program. @param {Dynasty} d @param {Member} p @param {Rng} rng */
function interest(d, p, rng) {
  // a big name draws everyone; the best prospects have the most choice
  const pull = (d.prestige - 70) / 60 + (yearsOf(d) === 2 ? JUCO_CLASS.pull : 0) - (ovr(p.a) - BASE_LEVEL[d.tier] + 13) * 0.05;
  const local = !p.tr && isLocal(p.from ?? '', d.region) ? 0.1 : 0;
  return clamp(0.5 + pull + local + acadPull(d, p) + UP.lockerPull(d) + rng.normal(0, 0.1), 0.05, 0.95);
}
/**
 * Academics: some prospects care a lot about the school's academics, some hardly at all. Each prospect
 * has a fixed weight on it (from their id); a strong school draws those who care, a weak one puts them off.
 * @param {Dynasty} d @param {Member} p
 */
export function acadPull(d, p) {
  if (d.tier !== 'college') return 0;
  let h = 7;
  for (const ch of p.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const care = ((h >>> 0) % 100) / 100; // 0: doesn't care; 1: chooses on academics
  return (schoolNow(d).acad - 72) * 0.006 * care;
}
/** @param {Dynasty} d */
export const slots = (d) => Math.max(0, rosterMax(d) - d.roster.length);
/** Roster spots open next season, as recruiting goes on in this one. @param {Dynasty} d */
export const openNext = (d) => Math.max(0, ROSTER_MAX[d.tier] - d.roster.filter((a) => a.yr < yearsOf(d) || TM.isRedshirt(d, a)).length
  - (d.prospects ?? []).filter((p) => p.committed).length);

// --- recruiting through the season (college) ----------------------------------------------
const RP_WEEK = 5, RP_CAP = 12, VISITS = 5; // points a week, the most saved up, official visits a year
/** @param {Dynasty} d */
export const weekKeyOf = (d) => d.season * 1000 + (['xc', 'indoor', 'outdoor'].indexOf(d.part ?? 'xc') * 100) + d.wi;
/** Can this prospect still be recruited? @param {Member} p */
export const live = (p) => !p.committed && !p.gone;
/** @param {Dynasty} d @param {string} id */
const prospect = (d, id) => d.prospects?.find((x) => x.id === id && live(x));
/**
 * A call: a little more interest, once a week, and less each time (the first calls matter, the
 * twentieth hardly does: calling everyone every week used to win over any recruit at all).
 * @param {Dynasty} d @param {string} id
 */
export function call(d, id) {
  const p = prospect(d, id);
  if (!p || d.points < 1 || p.called === weekKeyOf(d)) return false;
  d.points--; p.called = weekKeyOf(d);
  p.interest = clamp((p.interest ?? 0) + (SC.fits(d, p) ? 0.08 : 0.05) / (1 + 0.5 * (p.calls ?? 0)), 0, 0.97);
  p.calls = (p.calls ?? 0) + 1;
  return true;
}
/**
 * The week's recruiting: interest moves with the team's results, prospects with an offer and the
 * interest commit, and others commit elsewhere, the best first.
 * @param {Dynasty} d @param {Rng} rng @returns {Line[]}
 */
function recruitWeek(d, rng) {
  d.points = Math.min(RP_CAP, (d.points ?? 0) + RP_WEEK + worth(d, 'phone'));
  const mood = clamp(d.form[d.team.id] ?? 0, -1.5, 1.5);
  /** @type {Line[]} */
  const out = [];
  const div = divNow(d); // a prospect who goes elsewhere goes to a school in the same division
  const others = COLS.filter((x) => `c${x[1]}` !== d.team.id && x[d.sex === 'F' ? 5 : 4] > 0 && colDiv(x) === div);
  for (const p of d.prospects ?? []) {
    if (!live(p)) continue;
    p.interest = clamp((p.interest ?? 0) + (p.offered ? 0.012 : 0) + mood * 0.012 + rng.normal(0, 0.015), 0.02, 0.97);
    // a commit needs an offer, real interest, and a place still open next year
    if (p.offered && openNext(d) > 0 && (p.interest ?? 0) > 0.62 && rng.chance(((p.interest ?? 0) - 0.55) * 0.22)) {
      p.committed = true;
      const over = RC.beat(d, p);
      out.push({ t: `${fullName(p)} has committed to ${over ? `${d.team.name}${over}` : stop(d.team.name)}`, k: 'good' });
      note(d, `${fullName(p)} committed.`, 'good');
      continue;
    }
    // the best are recruited hardest, and go soonest
    const hot = clamp((ovr(p.a) - BASE_LEVEL.college + 14) / 14, 0, 1);
    if (rng.chance((0.01 + 0.04 * hot) * (1.15 - (p.interest ?? 0)) * (p.offered ? 0.7 : 1) * (p.hid ? 0.35 : 1))) {
      const t = rng.pick(others);
      p.gone = RC.taker(d, p) ?? (t ? t[0] : 'another program');
      if (p.offered || (p.interest ?? 0) > 0.45) out.push({ t: `${fullName(p)} committed to ${stop(p.gone)}`, k: 'bad' });
    }
  }
  const x = RC.week(d);
  if (x) out.push(x.line);
  UP.backFrom(d);
  return out;
}
/** Commits join at the end of the year, as many as there is room for. @param {Dynasty} d */
function joinCommits(d) {
  const c = (d.prospects ?? []).filter((p) => p.committed).sort((a, b) => ovr(b.a) - ovr(a.a)).slice(0, slots(d));
  for (const p of c) signOn(d, p);
  return c;
}
/** A prospect joins the roster. @param {Dynasty} d @param {Member} p */
function signOn(d, p) {
  for (const k of /** @type {const} */ (['offered', 'interest', 'from', 'committed', 'called', 'calls', 'visited', 'gone'])) delete p[k];
  SC.forget(p);
  p.scout = p.pot;
  d.roster.push(p);
}

/**
 * An official visit: a big lift in interest, once a prospect. In the season it costs 3 points and
 * there are five a year; in the off-season, a point.
 * @param {Dynasty} d @param {string} id
 */
export function visit(d, id) {
  const p = prospect(d, id), inSeason = d.phase === 'season', cost = inSeason ? 3 : 1;
  if (!p || p.visited || d.points < cost || d.tier === 'hs' || (inSeason && (d.visits ?? 0) <= 0)) return false;
  d.points -= cost; p.visited = true;
  if (inSeason) d.visits = (d.visits ?? 0) - 1;
  p.interest = clamp((p.interest ?? 0) + (SC.fits(d, p) ? 0.24 : 0.18), 0, 0.97);
  return true;
}
/** Make or withdraw an offer; at most three more than the spots open. @param {Dynasty} d @param {string} id */
export function offer(d, id) {
  const p = prospect(d, id);
  if (!p) return 'gone';
  const cap = (d.phase === 'season' ? openNext(d) : slots(d)) + (d.tier === 'college' ? 3 : 0);
  if (!p.offered && (d.prospects ?? []).filter((x) => x.offered && live(x)).length >= cap) return 'full';
  p.offered = !p.offered;
  return 'ok';
}

/** Signing day: offered prospects commit with probability = interest. @param {Dynasty} d */
export function signingDay(d) {
  const rng = new RNG(d.seed + d.season * 3331);
  /** @type {Member[]} */
  const signed = [], lost = [];
  const pros = (d.prospects ?? []).filter(live), room = slots(d), club = d.tier === 'pro' ? PC.signAll(d, rng) : null;
  if (club) { signed.push(...club.signed); lost.push(...club.lost); } else if (d.tier === 'hs') {
    // the turnout policy: everyone, the fastest, or the coach's picks
    const pol = d.turnout ?? 'pick';
    const fast = [...pros].sort((a, b) => ovr(b.a) - ovr(a.a));
    const keep = pol === 'pick' ? pros.filter((p) => p.offered) : fast;
    signed.push(...keep.slice(0, room));
    lost.push(...pros.filter((p) => !signed.includes(p)));
  } else {
    const offers = pros.filter((p) => p.offered).sort((a, b) => (b.interest ?? 0) - (a.interest ?? 0));
    for (const p of offers) {
      if (signed.length >= room) break;
      if (rng.chance(p.interest ?? 0)) signed.push(p); else lost.push(p);
    }
  }
  if (!club) for (const p of signed) signOn(d, p);
  // walk-ons fill the gaps
  const off = (d.tier === 'college' ? (d.prestige - 75) * 0.25 : 0) - 5;
  const walk = [...club?.walk ?? []];
  while (!club && d.roster.length < 9) {
    const a = /** @type {Member} */ (CO.walkOn(freshAthlete(rng, d, 1, off), rng));
    d.roster.push(a);
    walk.push(a);
  }
  for (const p of d.prospects ?? []) if (!signed.includes(p) && !p.committed) p.gone ??= 'elsewhere';
  UP.backFrom(d);
  for (const p of signed) delete p.nil;
  d.prospects = null; d.jobs = null;
  d.season++;
  startSeason(d);
  for (const a of [...signed, ...walk]) CO.buildUp(d, a);
  const walks = walk.length ? ` ${walk.length} ${club ? 'to train with' : 'walk-on'}${walk.length > 1 && !club ? 's' : ''}.` : '';
  note(d, `Signed ${signed.length ? signed.map(fullName).join(', ') : 'nobody'}.${walks}`, signed.length ? 'good' : '');
  saveDynasty(d);
  return { signed, lost, walk };
}

// --- the coach's career: reputation, job offers, moving programs ------------------------
/** About how many colleges have a job open in a year, and junior colleges. */
const JOBS_OPEN = 140, JUCO_JOBS = 30;
/** A job's level on the one scale reputation is measured on: colleges sit above most high schools. */
const JOB_LEVEL = { hs: -10, college: -8, pro: 0 };
/** The level of the coach's job now. @param {Dynasty} d */
const levelNow = (d) => d.prestige + JOB_LEVEL[d.tier];
/** A stint for the job the coach holds. @param {Dynasty} d @param {number} from @returns {Stint} */
const stintOf = (d, from) => ({ id: d.team.id, name: d.team.name, colors: [...d.team.colors], tier: d.tier, sex: d.sex, from });
/**
 * Saves from before job moves: the coach's reputation starts at their program's level, and the
 * career so far is one job. Never throws.
 * @param {Dynasty} d
 */
export function ensureCareer(d) {
  if (typeof d.rep !== 'number' || !Number.isFinite(d.rep)) d.rep = clamp(Math.round(levelNow(d)), 20, 95);
  if (!Array.isArray(d.career) || !d.career.length) d.career = [stintOf(d, 1)];
  const jobs = /** @type {unknown} */ (d.jobs);
  if (d.phase === 'jobs' && !(isObj(jobs) && Array.isArray(jobs.offers) && jobs.offers.length)) d.phase = 'recruit';
  if (d.phase !== 'jobs') d.jobs = null;
  return d;
}
/** A high school's standing (no prestige in names.js): fixed per save and school. @param {Dynasty} d @param {string} id */
function hsPrestige(d, id) {
  let h = d.seed | 0;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return 42 + new RNG(h).int(0, 38); // 42 to 80
}
/** Every other program with a team of the coach's sex, as an offer. @param {Dynasty} d @returns {Offer[]} */
function allJobs(d) {
  const side = d.sex === 'F' ? 5 : 4;
  /** @type {Offer[]} */
  const out = d.tier === 'pro' ? PC.clubJobs(d) : [];
  for (const [region, ts] of d.tier === 'pro' ? [] : Object.entries(SCHOOLS)) {
    ts.forEach((t, idx) => {
      const id = `h${t[1]}`, prestige = hsPrestige(d, id);
      out.push({ id, tier: 'hs', region, idx, name: t[0], colors: [t[2], t[3]], prestige, level: prestige + JOB_LEVEL.hs });
    });
  }
  const jucos = COLS.filter((t) => DIVISIONS[colDiv(t)].juco).length;
  COLS.forEach((t, idx) => {
    const prestige = t[side], juco = DIVISIONS[colDiv(t)].juco;
    // some of the colleges are looking for a coach in a year, about as many as the high schools, and some junior colleges
    if (!prestige || hashStr(`${d.seed}:${d.season}:${t[1]}`) % (juco ? jucos : COLS.length - jucos) >= (juco ? JUCO_JOBS : JOBS_OPEN)) return;
    // a smaller division's job sits a little lower on the coach's scale than its prestige says
    out.push({ id: `c${t[1]}`, tier: 'college', region: t[6], idx, name: t[0], colors: [t[2], t[3]], prestige,
      level: prestige + JOB_LEVEL.college - (colDiv(t) === 'D1' ? 0 : 4), conf: t[7], div: colDiv(t) });
  });
  return out.filter((o) => o.id !== d.team.id);
}
/**
 * The season's verdict on the coach: reputation moves with the goal, the final ranking and the
 * titles won, and two missed goals running (or a big flop) cost them the job.
 * @param {Dynasty} d @param {ReturnType<typeof seasonReview>} rev
 */
function judgeSeason(d, rev) {
  // a high school is judged on where it stands in its state
  const rk = (d.tier === 'hs' ? rev.srank : rev.rank) || 99; // unranked
  const titles = d.trophies.filter((t) => t.s === d.season && t.place === 1 && !t.indiv).length;
  // what the season showed: the job's level, the goal, the final ranking and the titles. Reputation
  // goes part of the way there each year, so winning at a small program makes a name slowly, and
  // a powerhouse coach's name takes years of winning at the top. (It used to add up to 8 a season
  // for any goal met, so a coach reached 94 to 99 within four seasons wherever they were.)
  const shown = levelNow(d) + (rev.met ? 4 : -4) + (RANK_REP.find(([lim]) => rk <= lim)?.[1] ?? -1) + Math.min(6, titles * 2);
  const delta = (shown - d.rep) * 0.3 + (rev.met ? 1 : -1);
  const prev = (d.hist ?? []).filter((h) => h.s < d.season).at(-1);
  const poor = !rev.met && (rk > 15 || d.tier === 'pro');
  const flop = poor && !!d.preRank && d.preRank <= 8 && d.tier !== 'pro';
  const again = !!prev && !prev.met && (prev.team ?? d.team.name) === d.team.name;
  return { delta: clamp(Math.round(delta), -6, 6), fired: OF.sacked(d, poor && (flop || again), rev.met) };
}
/** Final national ranking → reputation. */
const RANK_REP = [[1, 12], [3, 9], [8, 6], [15, 3]];
/**
 * The off-season's job offers: a few programs near the coach's reputation, more and better after
 * a good season; after a sacking, only a step down (and the coach must take one).
 * @param {Dynasty} d @param {ReturnType<typeof seasonReview>} rev @param {Rng} rng @returns {Jobs}
 */
export function jobMarket(d, rev, rng) {
  ensureCareer(d);
  const was = d.rep, { delta, fired } = judgeSeason(d, rev);
  d.rep = clamp(Math.round(d.rep + delta), 20, 99);
  const all = allJobs(d), rep = d.rep;
  let n = 0;
  if (fired || delta >= 6) n = 3; else if (delta > 0) n = 2; else if (delta > -4) n = 1;
  const lo = fired ? rep - 22 : rep - 12, hi = fired ? Math.min(rep, levelNow(d)) - 4 : rep + (delta >= 6 ? 6 : 3);
  // nobody moves sideways for less: offers are a step up, or as good as the job now
  const floor = fired ? -Infinity : levelNow(d) - 3;
  let pool = all.filter((o) => o.level >= Math.max(lo, floor) && o.level <= hi);
  if (fired && pool.length < n) pool = [...all].sort((a, b) => a.level - b.level).slice(0, 12);
  /** @type {Offer[]} */
  const offers = [];
  while (offers.length < n && pool.length) {
    // better programs come first, with some luck in who calls
    const ranked = pool.map((o) => ({ o, w: o.level + rng.normal(0, 6) })).sort((a, b) => b.w - a.w);
    const pick = ranked[Math.min(ranked.length - 1, rng.int(0, 2))].o;
    offers.push(pick);
    pool = pool.filter((o) => o.id !== pick.id);
  }
  const head = fired ? null : TC.headOffer(d, rng);
  const h = head && all.find((o) => o.id === head);
  if (h) offers.push({ ...h, job: 'head' });
  const club = fired ? null : PC.clubCall(d);
  if (club) offers.push(club);
  return { offers: offers.sort((a, b) => b.level - a.level), fired, delta, was };
}
/** Turn the offers down and stay on (not after a sacking). @param {Dynasty} d */
export function stayPut(d) {
  if (d.phase !== 'jobs' || d.jobs?.fired) return false;
  if (d.jobs?.offers.length) note(d, `${d.coach} turned down ${list(d.jobs.offers.map((o) => o.name))} to stay at ${stop(d.team.name)}`);
  d.jobs = null; d.phase = 'recruit'; d.schoolTold = d.season; // (the offers had it above them)
  saveDynasty(d);
  return true;
}
/**
 * An offer's team, the strength of the roster it has (makeField offset) and what kind of job it is.
 * @param {Dynasty} d @param {Offer} o
 */
function jobTeam(d, o) {
  const t = o.tier === 'hs'
    ? { ...teamFromTuple(SCHOOLS[o.region][o.idx], 'h'), region: o.region, kitStyle: /** @type {const} */ ('sash'), prestige: o.prestige }
    : o.tier === 'pro' ? PC.clubTeam(o.id) : collegeTeam(colById(o.id) ?? COLS[o.idx], d.sex);
  const off = o.tier === 'hs' ? (o.prestige - 60) / 4 : (o.prestige - 75) * 0.25;
  let build = 'contender';
  if (off > 2.5) build = 'power'; else if (off < -2) build = 'rebuild';
  return { t, off, build };
}
/** Take a head coach's job: the whole team from here on, in this same save (tfCoach.js). @param {Dynasty} d @param {number} i */
export function takeHead(d, i) {
  const o = d.phase === 'jobs' ? d.jobs?.offers[i] : undefined;
  if (o?.job !== 'head') return null;
  const t = TC.fromDistance(d, o.id);
  if (t) saveDynasty(/** @type {Dynasty} */ (asDynasty(t)));
  return t;
}
/**
 * Take a job: a new program, its roster and its league, at its level (a high school coach can go
 * up to college). The coach keeps their name, reputation, career, trophies, honors and records.
 * The off-season goes on with recruiting for the new program.
 * @param {Dynasty} d @param {number} i the offer's index in d.jobs.offers
 */
export function takeJob(d, i) {
  const o = d.phase === 'jobs' ? d.jobs?.offers[i] : undefined;
  if (!o) return false;
  const fired = !!d.jobs?.fired, oldName = d.team.name, oldTier = d.tier, from = d.season + 1;
  const last = d.career.at(-1);
  if (last) { last.to = d.season; if (fired) last.why = 'let go'; }
  const rng = new RNG(d.seed + d.season * 9241 + i);
  const { t, off, build } = jobTeam(d, o);
  Object.assign(d, {
    tier: o.tier, region: t.region ?? d.region, team: t, prestige: o.prestige, build,
    roster: [], lineup: [], packLeader: null, project: null, tw: null, talk: null,
    form: {}, qual: {}, strength: {}, lbase: {}, h2h: {}, rivals: [], relays: {}, tq: {}, closed: {}, tm: null, rest: null,
    part: 'xc', grads: [], left: [], jobs: null, school: {}, schoolNews: [], chem: undefined, funds: undefined, tac: undefined, rt: undefined, tt: undefined, top: {}, ...OF.LEFT,
  });
  const raw = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (d));
  MB.leaveBook(d);
  delete raw.plan; delete raw.jv; // ensureCoaching makes plans for the new level
  // the roster the new coach inherits: sophomores to seniors, room left for a recruiting class (a junior college's: its second-years)
  const two = yearsOf(d) === 2, n = ROSTER_MAX[d.tier] - (two ? 8 : 4);
  if (o.tier === 'pro') PC.firstRoster(rng, d); else for (let k = 0; k < n; k++) d.roster.push(freshAthlete(rng, d, two ? 2 : (k % 3) + 2, off));
  /** @type {Partial<Record<string, number>>} */
  const lbase = {};
  for (const p of leaguePool(rng, d)) {
    if (p.id === t.id) continue;
    d.strength[p.id] = +p.s.toFixed(2);
    lbase[p.id] = d.tier !== 'hs' ? +(p.s * (d.tier === 'pro' ? 1 : 0.7)).toFixed(2) : 0;
  }
  d.lbase = lbase;
  CO.ensureCoaching(d);
  TM.ensureTeam(d, teamOffset(d));
  autoLineup(d);
  for (const a of d.roster) CO.buildUp(d, a);
  d.career.push(stintOf(d, from));
  d.phase = 'recruit';
  d.prospects = d.tier === 'pro' ? PC.market(d, rng) : makeProspects(d, rng);
  if (d.tier === 'pro') UP.funds(d);
  d.points = d.tier === 'college' ? 6 : 4;
  const up = o.tier === 'college' && oldTier === 'hs' ? ', a step up to college' : o.tier === 'pro' && oldTier !== 'pro' ? ', a pro club' : '';
  note(d, `${d.coach} ${fired ? '' : `left ${oldName} and `}takes over at ${t.name}${up}.`, 'good'); // (let go: the notebook has it already)
  saveDynasty(d);
  return true;
}

export { ovr, fullName, shortName }; // the screens take these from here
