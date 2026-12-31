// Team manager: the rest of the year. After cross country a program runs an indoor season
// (where there is one: see indoor.js) and an outdoor track season on the career's calendars and
// meet rules (track.js), with its whole roster: each runner picks their events, the meet's
// entry rules decide who runs what, qualifying goes runner by runner and event by event, and the
// program enters relays at the meets that hold them. Also here: redshirts, transfers, rival
// programs, personal and program records (honors and coach of the year: managerHonours.js).
//
// The career's code works on a career object (`c`, with `c.ath` the runner). A rostered runner
// gets a view in that shape (runnerView), so the career's entry rules, season bests, lists and
// honors work on it unchanged.
//
// Entry rules: as many events a runner as they can stand (four in high school), a big invitational's second and
// later ones only with the time for it; at most three a team in an event (four at a college invitational), the best suited first. Championship
// meets score the distance events 10-8-6-5-4-3-2-1 for the top eight (relays too).

import { staying } from './upgrades.js';
import { gapS, RNG, clamp, hashStr, ordinal, fmtTime } from '../util.js';
import { dayFormRoll, fullName, shortName } from '../sim/athlete.js';
import { Race } from '../sim/race.js';
import { RelayRace } from '../sim/relay.js';
import { eventFit, hurdling } from '../sim/trackEvents.js';
import { evMeters } from '../data/events.js';
import { eventName, courseById } from '../data/courses.js';
import * as PC from './proClub.js';
import { clubById } from './clubs.js';
import * as HL from './hsLeague.js';
import { scoringFor } from './fields.js';
import { programById, COLLEGE_ROWS, yearsAt } from './programs.js';
import { freshness, isObj } from './training.js';
import { lookup } from './f2types.js';
import { divFor } from './career.js';
import { ratingOf } from './bests.js';
import * as T from './track.js';
import * as I from './indoor.js';
import { trackForecastFor } from './weekWeather.js';
import { awardFor } from './ceremony.js';
import * as CR from './careerRelay.js';
import { closePart } from './managerHonours.js';
import * as CO from './coaching.js';
import { stateOf } from './tfMeets.js';
import { teamMeet, champEvents, evGroup, TEAM_MEETS } from './tfTeam.js';
import { teamsIn } from './tfCareer.js';
import { easyFor } from './easyMeets.js';
import { tempoTeams } from '../sim/easyRace.js';
import { isOut, setOut, movesUp } from './scratches.js';
import { timetable, startOf, runsFirst, tired } from './meetClock.js';
import { guess } from './seen.js';
import * as ST from './seasonStats.js';
import { met } from './rivalCoach.js';

export { partHonors, closePart, honorsFor, honorText } from './managerHonours.js';

/**
 * @typedef {import('./manager.js').Dynasty} Dynasty
 * @typedef {import('./manager.js').Member} Member
 * @typedef {import('./track.js').TrackMeet} TrackMeet
 * @typedef {import('./track.js').TCareer} TCareer
 * @typedef {import('./manager.js').Part} Part
 * @typedef {import('./manager.js').Line} Line
 * @typedef {import('./manager.js').Honor} Honor
 * @typedef {import('./manager.js').DMeet} DMeet
 * @typedef {{ k: string, ev: number, ids: string[], relay?: undefined }
 *   | { k: string, relay: string, ids: string[], ev?: undefined }} Slot a race of the meet: an event or a relay
 * @typedef {{ id: string, place: number, time: number, pr: boolean, first?: boolean }} DoneRow `first`: their first race at it
 * @typedef {{ rows?: DoneRow[], place?: number | null, time?: number | null, of?: number }} SlotDone
 * @typedef {{ s: number, wi: number, part: Part | undefined, key: string, races: Slot[],
 *   why: Partial<Record<string, string>>, form: Partial<Record<string, number>>,
 *   done: Partial<Record<string, SlotDone>>, pts: Partial<Record<string, number>>,
 *   names: Partial<Record<string, string>>, log?: Line[], talk?: import('./trackTalk.js').Talk | null, said?: string[], spoke?: string[] }} MeetDay `log`: the meet screen's lines so far; talk, said, spoke: trackTalk.js
 * @typedef {import('../sim/race.js').Race} MRace a manager's race (relays are a RelayRace)
 */

export { PART_NAME } from './awards.js';
/** @param {{ part?: string }} d @returns {Part} */
export const partOf = (d) => (d.part === 'indoor' || d.part === 'outdoor' ? d.part : 'xc');
/** @param {{ part?: string }} d */
export const inTrack = (d) => partOf(d) !== 'xc';
/** @param {Dynasty} d */
const divOf = (d) => divFor(d.tier, d.sex);
/** @param {Dynasty} d @param {string} id */
const byId = (d, id) => d.roster.find((a) => a.id === id);
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
/** @param {string} t @returns {Line} */
const good = (t) => ({ t, k: 'good' });
/** An individual (or relay) title on the trophy shelf. @param {Dynasty} d @param {string} label */
export const title = (d, label) => d.trophies.push({ s: d.season, label, place: 1, indiv: true });
const TH_MAX = 120; // a runner's results kept (honors, season bests, PRs)

// --- views in the career's shape -------------------------------------------------------------
/** The program as a career without a runner. @param {Dynasty} d */
function teamView(d) {
  const part = partOf(d);
  const track = { season: part === 'indoor' ? 'indoor' : 'outdoor', prs: {}, events: [], ievents: [] };
  return { coached: true, tier: d.tier, sex: d.sex, region: d.region, team: d.team, seed: d.seed, season: d.season,
    wi: d.wi, sched: d.sched, prog: d.tier === 'college' ? d.team.id : null, part: part === 'xc' ? 'xc' : 'track',
    track, qual: {}, history: [], mates: [], rivals: [], log: [], results: {}, skip: {} };
}
/** A runner on the roster as a career. @param {Dynasty} d @param {Member} a @returns {TCareer} */
export function runnerView(d, a) {
  ensureRunner(d, a);
  const v = teamView(d);
  a.trk.season = v.track.season;
  const c = { ...v, ath: a, track: a.trk, qual: a.tq, history: a.th, year: a.yr, redshirt: isRedshirt(d, a),
    seed: d.seed + (hashStr(String(a.id)) % 100000) };
  return /** @type {TCareer} */ (/** @type {unknown} */ (c));
}

/** Old saves may lack these (the same defaults as training.js). @type {[string, number][]} */
const TRAIN_DEFAULTS = [['fitness', 0.5], ['fatigue', 0.2], ['injury', 0], ['morale', 0.6]];
/**
 * A runner's track state: events (outdoors and in), PRs, this part's qualifying marks and results.
 * Saves from before track seasons get it on load.
 * @param {Dynasty} d @param {Member} a
 */
export function ensureRunner(d, a) {
  const raw = /** @type {Record<string, unknown>} */ (a);
  const t = /** @type {Member['trk']} */ (isObj(raw.trk) ? raw.trk : {});
  a.trk = t;
  if (!isObj(/** @type {unknown} */ (t.prs))) t.prs = {};
  const v = teamView(d);
  t.events = T.pickEvents(t.events, T.CAREER_EVENTS[d.tier]);
  if (!t.events.length) t.events = [T.rivalEvent(v, a, false)];
  t.ievents = T.pickEvents(t.ievents, I.indoorEvents(v));
  if (!t.ievents.length) t.ievents = [T.rivalEvent(v, a, true)];
  if (t.season !== 'indoor') t.season = 'outdoor';
  if (!isObj(raw.tq)) a.tq = {};
  if (!Array.isArray(raw.th)) a.th = [];
  if (typeof raw.hrd !== 'number') a.hrd = hurdling(a);
  for (const [k, v0] of TRAIN_DEFAULTS) if (typeof raw[k] !== 'number') raw[k] = v0;
  return t;
}
/** @param {Dynasty} d @param {Member} a */
export const eventsOf = (d, a) => (ensureRunner(d, a), d.part === 'indoor' ? a.trk.ievents : a.trk.events);
/** @param {Dynasty} d @returns {number[]} */
export const eventChoices = (d) => (d.part === 'indoor' ? I.indoorEvents(teamView(d)) : T.CAREER_EVENTS[d.tier]);
/**
 * A runner's events for this part, their main event first.
 * @param {Dynasty} d @param {Member} a @param {unknown[] | null} evs
 */
export function setEvents(d, a, evs) {
  const ok = T.pickEvents(evs, eventChoices(d)).slice(0, T.maxEvents(d.tier));
  if (!ok.length) return eventsOf(d, a);
  if (d.part === 'indoor') a.trk.ievents = ok; else a.trk.events = ok;
  return ok;
}
/**
 * Taps an event: adds it or drops it (never the last one).
 * @param {Dynasty} d @param {Member} a @param {number} ev
 */
export function toggleEvent(d, a, ev) {
  const cur = [...eventsOf(d, a)];
  if (cur.includes(ev)) return setEvents(d, a, cur.length > 1 ? cur.filter((x) => x !== ev) : cur);
  return setEvents(d, a, cur.length < T.maxEvents(d.tier) ? [...cur, ev] : [...cur.slice(0, -1), ev]);
}

// --- the program's state ---------------------------------------------------------------------
/** Old saves, damaged ones and brand new programs. `mine`: the team's rating (for rivals). @param {Dynasty} d */
export function ensureTeam(d, mine = 0) {
  const raw = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (d));
  if (!Array.isArray(raw.roster)) return d;
  if (!Array.isArray(raw.sched)) d.sched = [];
  if (d.part !== 'indoor' && d.part !== 'outdoor') d.part = 'xc';
  if (d.part !== 'xc' && !d.sched.some((e) => e.type === 'meet' && e.meet.track)) d.part = 'xc';
  for (const k of ['tq', 'relays', 'h2h', 'recs', 'closed']) if (!isObj(raw[k]) || Array.isArray(raw[k])) raw[k] = {};
  if (!Array.isArray(raw.honours)) d.honours = [];
  fixMeetDay(d, raw);
  for (const a of d.roster) ensureRunner(d, a);
  if (!Array.isArray(raw.rivals) || !d.rivals.length) d.rivals = pickRivals(d, mine);
  return d;
}
/**
 * A meet day or a rest list from another week (or damaged) is dropped.
 * @param {Dynasty} d @param {Record<string, unknown>} raw
 */
function fixMeetDay(d, raw) {
  const { tm, rest } = raw;
  const now = isObj(tm) && Array.isArray(tm.races) && tm.s === d.season && tm.wi === d.wi && tm.part === d.part;
  if (tm && !now) d.tm = null;
  if (rest && !(isObj(rest) && Array.isArray(rest.ids))) d.rest = null;
}

// --- the calendar --------------------------------------------------------------------------------
/** @type {Partial<Record<string, number>>} */
const HS_RELAY_LVL = { tconf: -1, tsect: -1, tstate: 1, tnats: 4 };
/**
 * The career's calendars, plus the relays a program runs outdoors: the 4×800 at the high school
 * league, sectional, state and nationals, and the DMR and 4×800 at the Penn Relays.
 * @param {Dynasty} d @param {Part} part
 */
function partSchedule(d, part) {
  const v = /** @type {TCareer} */ (/** @type {unknown} */ (teamView({ ...d, part })));
  const s = /** @type {Dynasty['sched']} */ (part === 'indoor' ? I.indoorSchedule(v) : T.trackSchedule(v));
  for (const e of part === 'outdoor' ? s : []) {
    if (e.type !== 'meet') continue;
    const hs = d.tier === 'hs' ? HS_RELAY_LVL[e.meet.key] : undefined;
    if (hs != null) Object.assign(e.meet, { relays: ['4x800'], relayLvl: hs });
    const penn = d.tier === 'college' && e.meet.key === 'tpenn';
    if (penn) Object.assign(e.meet, { relays: ['dmr', '4x800'], relayLvl: 3 });
  }
  if (d.tier === 'pro' && part === 'outdoor') PC.trackYear(d, s);
  return s;
}
/** @param {Dynasty} d @returns {string} */
export const noIndoorWhy = (d) => I.noIndoorWhy(teamView(d));
/** @param {Dynasty} d @param {Part} part */
export function canStart(d, part) {
  if (d.phase !== 'season' || d.wi < d.sched.length) return false;
  return part === 'indoor' ? partOf(d) === 'xc' && I.hasIndoor(teamView(d)) : partOf(d) !== 'outdoor';
}

/** @type {Record<string, [number, number, number]>} */
const BREAK = { indoor: [2, 0.35, 0.96], outdoor: [4, 0.3, 0.92], xc: [4, 0.3, 0.92], none: [0, 0.3, 1] };
/**
 * Into the indoor or the outdoor season, after cross country (or straight on from indoors).
 * @param {Dynasty} d @param {Part} part
 */
export function startPart(d, part) {
  if (!canStart(d, part)) return false;
  // a break after cross country (weeks healed, fatigue cap, fitness kept); none going on from indoors
  const [heal, fat, fit] = BREAK[part === 'outdoor' && partOf(d) === 'indoor' ? 'none' : part];
  closePart(d); // honors for the part that just ended
  Object.assign(d, { part, wi: 0, tm: null, rest: null, tq: {}, qual: {} });
  d.sched = partSchedule(d, part);
  for (const a of d.roster) {
    ensureRunner(d, a);
    Object.assign(a, { tq: {}, injury: Math.max(0, a.injury - heal) });
    a.fatigue = Math.min(a.fatigue, fat);
    a.fitness = clamp(a.fitness * fit, 0.3, 1.3);
  }
  CO.applyTeamAuto(d);
  return true;
}

// --- who races what ----------------------------------------------------------------------------
/** @param {Dynasty} d */
const restKey = (d) => `${d.season}:${d.part}:${d.wi}`;
/** @param {Dynasty} d @param {Member} a */
export const resting = (d, a) => d.rest?.k === restKey(d) && d.rest.ids.includes(a.id);
/** @param {Dynasty} d @param {string} id */
export function setResting(d, id, on = true) {
  const ids = (d.rest?.k === restKey(d) ? d.rest.ids : []).filter((x) => x !== id);
  d.rest = { k: restKey(d), ids: on ? [...ids, id] : ids };
}
/** @param {Dynasty} d @param {string} id @param {number} ev */
export const scratched = (d, id, ev) => isOut(d, restKey(d), `${id}:${ev}`);
/** Scratch a runner from one race this week, or put them back: the next best takes the place. @param {Dynasty} d @param {string} id @param {number} ev */
export function toggleScratch(d, id, ev) { setOut(d, restKey(d), `${id}:${ev}`, !scratched(d, id, ev)); }
/** How many a team may enter in an event. @param {Dynasty} d @param {TrackMeet} meet */
export const perEvent = (d, meet) => (meet.needs ? 99 : 3 + Number(d.tier === 'college' && !meet.champ));

/**
 * The meet's races and who is in each, and why the rest aren't.
 * @param {Dynasty} d @param {TrackMeet & { relays?: string[] }} meet
 */
export function meetEntries(d, meet) {
  const { cand, why } = candidates(d, meet), per = perEvent(d, meet);
  /** @type {Slot[]} */
  const races = [];
  for (const [ev, as] of [...cand].sort(([x], [y]) => runsFirst(meet, d.tier, x, y))) {
    as.sort((x, y) => guess(d, y, eventFit(y, ev), 'ovr') - guess(d, x, eventFit(x, ev), 'ovr'));
    const n = ev <= 1000 ? Math.min(per, 3) : per; // the short races have small fields
    for (const a of as.slice(n)) why[a.id] ??= 'full';
    races.push({ k: String(ev), ev, ids: as.slice(0, n).map((a) => a.id) });
  }
  for (const a of d.roster) if (races.some((r) => r.ids.includes(a.id))) delete why[a.id];
  for (const key of meet.relays ?? []) {
    const ids = meet.needs && !d.tq[`relay:${key}`] ? null : relaySquad(d, key);
    if (ids) races.push({ k: key, relay: key, ids });
  }
  races.sort((x, y) => runsFirst(meet, d.tier, x.relay ?? x.ev ?? 0, y.relay ?? y.ev ?? 0));
  return { races, why };
}
/** Who would run each event, and why the rest won't. @param {Dynasty} d @param {TrackMeet} meet */
function candidates(d, meet) {
  /** @type {Map<number, Member[]>} */
  const cand = new Map();
  /** @type {Partial<Record<string, string>>} */
  const why = {};
  for (const a of d.roster) {
    if (resting(d, a)) { why[a.id] = 'rest'; continue; }
    const en = T.trackEntry(runnerView(d, a), meet, { injured: a.injury > 0 });
    if (!en.runs) { why[a.id] = en.why; continue; }
    const evs = d.tier === 'pro' ? PC.asked(d, runnerView(d, a), meet, en.events.map(Number), en.from) : en.events.map(Number);
    if (!evs.length) { why[a.id] = 'notinvited'; continue; }
    for (const ev of evs) if (scratched(d, a.id, ev)) why[a.id] = 'scratched'; else cand.set(ev, [...cand.get(ev) ?? [], a]);
  }
  return { cand, why };
}
/** @param {Dynasty} d @param {TrackMeet} meet */
export const hasEntries = (d, meet) => meetEntries(d, meet).races.length > 0;
export const WHY = { rest: 'Resting', scratched: 'Scratched', injured: 'Injured', redshirt: 'Redshirting', dnq: 'Not qualified',
  notinvited: 'Not invited', none: 'Event not held', full: 'Event full', resting: 'Resting' };

/**
 * A relay's four in leg order: the coach's order if all four can run, else the best four.
 * @param {Dynasty} d @param {string} key
 */
export function relaySquad(d, key) {
  /** @param {Member | undefined} a @returns {a is Member} */
  const ok = (a) => !!a && !(a.injury > 0) && !isRedshirt(d, a) && !resting(d, a);
  const set = (d.relays[key] ?? []).map((id) => byId(d, id));
  if (set.length === 4 && set.every(ok) && new Set(set).size === 4) return set.map((a) => /** @type {Member} */ (a).id);
  /** @type {Member[] | null | undefined} */
  const best = CR.relayOrder(d.roster.filter(ok), key);
  return best?.map((a) => a.id) ?? null;
}
/** @param {Dynasty} d @param {string} key @param {number} leg @param {string} id */
export function setRelayLeg(d, key, leg, id) {
  const cur = relaySquad(d, key) ?? [];
  if (!cur.length || !byId(d, id)) return false;
  const j = cur.indexOf(id);
  if (j >= 0) [cur[j], cur[leg]] = [cur[leg], cur[j]]; else cur[leg] = id;
  d.relays[key] = cur;
  return true;
}
/** @type {Partial<Record<string, number[]>>} */
const RELAY_LEGS = { dmr: [1200, 400, 800, 1600], '4x400': [400, 400, 400, 400], '4x1600': [1600, 1600, 1600, 1600] };
/** @param {string} key */
export const relayLegs = (key) => (CR.isRelayKey(key) ? [...RELAY_LEGS[key] ?? [800, 800, 800, 800]] : []);

// --- meet day -----------------------------------------------------------------------------------
/** @param {Dynasty} d */
export const meetNow = (d) => (d.tm?.s === d.season && d.tm.wi === d.wi && d.tm.part === d.part ? d.tm : null);
/** @param {Dynasty} d @param {TrackMeet} meet @returns {MeetDay} */
export function beginMeet(d, meet) {
  const now = meetNow(d);
  if (now) return now;
  const { races, why } = meetEntries(d, meet);
  const rng = new RNG(d.seed + d.season * 1013 + d.wi * 37 + 11 + (d.part === 'indoor' ? 5 : 0));
  /** @type {MeetDay['form']} */
  const form = {};
  for (const a of d.roster) form[a.id] = +(dayFormRoll(rng, a) + (a.morale - 0.6) * 0.01 + CO.talkFx(d, a)).toFixed(4);
  d.tm = { s: d.season, wi: d.wi, part: d.part, key: meet.key, races, why, form, done: {}, pts: {}, names: {} };
  return d.tm;
}
/** @param {Dynasty} d */
export const nextRace = (d) => meetNow(d)?.races.find((r) => !d.tm?.done[r.k]) ?? null;
/** What a runner's races so far at the meet cost the next one. @param {Dynasty} d @param {TrackMeet} meet @param {MeetDay} tm @param {Member} a @param {string} k */
const legsOff = (d, meet, tm, a, k) => {
  const ran = tm.races.filter((r) => r.k !== k && tm.done[r.k] && r.ids.includes(a.id)).map((r) => ({ ev: r.relay ?? r.ev ?? 0, at: startOf(meet, d.tier, r.relay ?? r.ev ?? 0) })), me = tm.races.find((r) => r.k === k);
  return me ? tired(ran, startOf(meet, d.tier, me.relay ?? me.ev ?? 0), a.a.end) : 0;
};
/** A runner's races at a meet by the clock: when, the rest before each and about what the ones before it cost. @param {Dynasty} d @param {TrackMeet} meet @param {{ races: Slot[] }} en @param {string} id */
export function runnerDay(d, meet, en, id) {
  const L = timetable(meet, d.tier, en.races.filter((r) => r.ids.includes(id)).map((r) => r.relay ?? r.ev ?? 0)), end = byId(d, id)?.a.end;
  return L.map((x, i) => ({ ...x, gap: i ? x.at - L[i - 1].at : null, cost: tired(L.slice(0, i), x.at, end) }));
}

/** The conference's teams, at its meet: a small one has guests, who aren't placed. @param {Dynasty} d @param {TrackMeet} meet */
const ownConf = (d, meet) => (d.tier === 'college' ? T.placedAt(meet, d.sex, programById(d.team.id)) : null);
/** @param {Dynasty} d @param {TrackMeet} meet @param {string} k */
export function buildRace(d, meet, k) {
  const tm = meetNow(d) ?? beginMeet(d, meet);
  const slot = tm.races.find((r) => r.k === k);
  if (!slot) return null;
  if (slot.relay != null) return buildRelay(d, meet, slot.k, slot.relay, slot.ids);
  const { ev } = slot, rng = new RNG(d.seed + d.season * 1009 + d.wi * 31 + 7 + ev + (d.part === 'indoor' ? 3 : 0));
  const runners = slot.ids.map((id) => byId(d, id)).filter((a) => a !== undefined).filter((a) => !(a.injury > 0));
  const extra = Object.fromEntries(runners.map((a) => [a.id,
    { freshness: freshness(a) - legsOff(d, meet, tm, a, k), dayForm: tm.form[a.id] ?? 0 }]));
  const att = runners.filter((a) => !isRedshirt(d, a)), rs = runners.filter((a) => isRedshirt(d, a));
  const include = [{ team: d.team, athletes: att, extra }, { team: T.UNATTACHED, athletes: rs, extra }]
    .filter((x) => x.athletes.length);
  const { entrants, teams } = T.trackField(teamView(d), meet, ev, include, rng);
  const race = new Race({ course: T.venueCourse(meet), divKey: divOf(d), distance: ev, entrants, teams, playerIds: [],
    ...easyFor(meet, ev, [d.seed, d.season, d.wi, d.part ?? ''], d.team.id), scoring: scoringFor(d.tier), meetName: meet.name, award: awardFor('d', d, meet, ownConf(d, meet)), forecast: trackForecastFor(d, meet, T.venueCourse(meet)) });
  return Object.assign(race, { mgrKey: k });
}
/**
 * The career's relay, with the program's four and nobody steering.
 * @param {Dynasty} d @param {TrackMeet} meet @param {string} k @param {string} key @param {string[]} ids
 */
function buildRelay(d, meet, k, key, ids) {
  const legs = ids.map((id) => {
    const a = byId(d, id);
    if (!a) throw new Error(`relay leg ${id} is not on the roster`);
    return a;
  });
  const ath = legs.at(0), mates = legs.slice(1);
  if (!ath) throw new Error('a relay with no legs');
  const c = { tier: d.tier, sex: d.sex, team: d.team, ath, mates };
  const opts = { course: T.venueCourse(meet), forecast: trackForecastFor(d, meet, T.venueCourse(meet)), divKey: divOf(d), seed: d.seed + d.season * 1019 + d.wi * 29 + 13,
    pool: d.tier === 'college' ? T.relayPool(meet, d.sex, programById(d.team.id)) : null };
  const race = CR.buildCareerRelay(c, meet, { key, leg: 0, mates: ids }, opts);
  for (const r of race.runners) { r.isPlayer = false; r.ctrl = null; }
  race.playerIds.clear();
  return Object.assign(race, { mgrKey: k });
}

/**
 * After one race of the meet: results, PRs, season bests, program records, distance points.
 * @param {Dynasty} d @param {TrackMeet} meet @param {NonNullable<ReturnType<typeof buildRace>>} built
 */
export function recordRace(d, meet, built) {
  const race = built;
  const tm = meetNow(d);
  const slot = tm?.races.find((r) => r.k === race.mgrKey);
  if (!tm || !slot || tm.done[slot.k]) return [];
  const own = ownConf(d, meet), counts = race.results().filter((x) => !own || own.includes(x.r.teamId));
  for (const [i, { r: { teamId: id } }] of (meet.champ ? counts.slice(0, 8) : []).entries()) {
    tm.pts[id] = (tm.pts[id] ?? 0) + POINTS[i];
    tm.names[id] = lookup(race.teams, id)?.name ?? id;
  }
  const { lines, done } = slot.relay != null
    ? recordRelay(d, meet, race, slot.relay, slot.ids) : recordEvent(d, meet, race, slot.ev, slot.ids);
  tm.done[slot.k] = done;
  return lines;
}
/**
 * @param {Dynasty} d @param {TrackMeet} meet @param {MRace} race @param {string} key @param {string[]} ids
 * @returns {{ lines: Line[], done: SlotDone }}
 */
function recordRelay(d, meet, race, key, ids) {
  const res = race.results(), P = race.runners.find((r) => r.teamId === d.team.id);
  if (!P?.time) {
    const done = { place: null, time: P?.time ?? null, of: res.length };
    return { lines: [{ t: `${CR.relayShort(key)}: did not finish.`, k: 'bad' }], done };
  }
  const done = { place: P.place, time: P.time, of: res.length };
  const legs = relayLegText(d, race instanceof RelayRace ? race.legSplits(P) : [], key, ids);
  const t = `${CR.relayShort(key)}: ${ordinal(P.place)} of ${res.length} in ${fmtTime(P.time, 2)}. ${legs}.`;
  /** @type {Line[]} */
  const lines = [{ t, k: P.place <= 3 ? 'good' : '' }];
  for (const id of ids) { const a = byId(d, id); if (a) a.fatigue = clamp(a.fatigue + 0.04, 0, 1.6); }
  if (d.tier === 'college' && P.time <= relayStd(d, key)) d.tq[`relay:${key}`] = true;
  if (meet.champ && T.confPlace(race, ownConf(d, meet), P.place) === 1) title(d, `${meet.name}: ${CR.relayName(key)}`);
  if (relayRecord(d, meet, key, ids, P.time)) lines.push(good(`Program record in the ${CR.relayShort(key)}.`));
  return { lines, done };
}
/**
 * "Ames 50.21 (400 m), …": each leg's runner, split and distance.
 * @param {Dynasty} d @param {(number | null)[]} sp @param {string} key @param {string[]} ids
 */
function relayLegText(d, sp, key, ids) {
  const L = relayLegs(key);
  const split = (/** @type {number} */ t) => (t < 60 ? t.toFixed(2) : fmtTime(t, 2));
  const who = (/** @type {string} */ id) => shortName(byId(d, id) ?? { first: '?', last: '' });
  return ids.map((id, i) => `${who(id)} ${split(sp[i] ?? 0)} (${L[i]})`).join(', ');
}
/**
 * Keeps the program's relay record; true if one was broken (not just set).
 * @param {Dynasty} d @param {TrackMeet} meet @param {string} key @param {string[]} ids @param {number} time
 */
function relayRecord(d, meet, key, ids, time) {
  const name = ids.map((id) => shortName(byId(d, id) ?? { first: '?', last: '' })).join(', ');
  return programRecord(d, `${d.part === 'indoor' ? 'i' : 'o'}:${key}`, { time, name, s: d.season, meet: meet.name });
}
/**
 * Keeps a program record: true if one was broken (not just set).
 * @param {Dynasty} d @param {string} rk @param {import('./manager.js').Rec} mark @param {string} [id] whose
 */
function programRecord(d, rk, mark, id = mark.name) {
  ST.forList(d, rk, mark.time, { id, name: mark.name }); // (the best-ever lists)
  const rec = d.recs[rk];
  if (rec && mark.time >= rec.time) return false;
  d.recs[rk] = mark;
  return !!rec;
}
/**
 * @param {Dynasty} d @param {TrackMeet} meet @param {MRace} race @param {number} ev @param {string[]} ids
 * @returns {{ lines: Line[], done: SlotDone }}
 */
function recordEvent(d, meet, race, ev, ids) {
  const res = race.results(), lines = [];
  const ours = res.filter((x) => ids.includes(x.r.ath.id));
  /** @type {DoneRow[]} */
  const rows = [];
  for (const x of ours) {
    const a = byId(d, x.r.ath.id);
    if (!a || !x.r.time) continue;
    lines.push(recordRunner(d, meet, race, a, { ev, place: x.place, time: x.r.time, of: res.length, r: x.r, rows }));
  }
  for (const id of ids) {
    const a = byId(d, id);
    if (!a || ours.some((x) => x.r.ath.id === id && x.r.time)) continue;
    lines.push({ t: `${eventName(ev)}: ${fullName(a)} did not finish.`, k: 'bad' });
  }
  return { lines, done: { rows } };
}
/**
 * One runner's race: history, PR or season best, the career's race effects, program record.
 * @param {Dynasty} d @param {TrackMeet} meet @param {MRace} race @param {Member} a
 * @param {{ ev: number, place: number, time: number, of: number, r: import('../sim/types.js').Runner, rows: DoneRow[] }} o
 * @returns {Line}
 */
function recordRunner(d, meet, race, a, { ev, place, time, of, r, rows }) {
  const prev = a.trk.prs[ev], rt = ratingOf(race, r), nm = fullName(a);
  const h = histRow(d, meet, a, { ev, place, time, of, rt });
  markBest(d, meet, a, h, { ev, time });
  pushTh(a, h);
  if (rt && (!a.bestRt || rt.pts > a.bestRt.pts)) a.bestRt = bestRt(rt, meet, ev, d.season);
  T.applyTrackRaceEffects(a, race, ev, place);
  const rk = `${d.part === 'indoor' ? 'i' : 'o'}:${ev}`;
  const broke = programRecord(d, rk, { time, name: nm, s: d.season, meet: meet.name }, a.id), last = ST.lastOf(race, r);
  if (last.ll) /** @type {{ ll?: number }} */ (h).ll = +last.ll.toFixed(2);
  ST.raced(a, d.season, { place, ev, mark: time, ...last });
  rows.push({ id: a.id, place, time, pr: !!h.pr, ...(prev ? {} : { first: true }) });
  const at = isRedshirt(d, a) ? place : T.confPlace(race, ownConf(d, meet), place);
  if (at !== place) h.cp = at;
  if (meet.champ && at === 1) title(d, `${meet.name}: ${nm}, ${eventName(ev)}`);
  let mark = h.sb ? 'season best' : '';
  if (h.pr) mark = prev ? `PR by ${gapS(prev.time - time, 2)}` : 'first PR';
  const bits = [mark, broke ? 'program record' : ''].filter(Boolean).map((b) => `, ${b}`).join('');
  const t = `${eventName(ev)}: ${nm} ${ordinal(place)} of ${of} in ${fmtTime(time, 2)}${bits}.`;
  return { t, k: place <= 3 || broke ? 'good' : '' };
}
/**
 * A PR (kept), else a season best, marked on the history row.
 * @param {Dynasty} d @param {TrackMeet} meet @param {Member} a @param {import('./track.js').HistEntry} h
 * @param {{ ev: number, time: number }} o
 */
function markBest(d, meet, a, h, { ev, time }) {
  const prev = a.trk.prs[ev];
  if (!prev || time < prev.time) {
    a.trk.prs[ev] = { time, s: d.season, meet: meet.name, venue: T.venueName(meet) };
    h.pr = true;
    return;
  }
  const sb = T.seasonBest(runnerView(d, a), ev, d.season, { indoor: d.part === 'indoor' });
  if (!sb?.time || time < sb.time) h.sb = true;
}
/**
 * A track race in a runner's history.
 * @param {Dynasty} d @param {TrackMeet} meet @param {Member} a
 * @param {{ ev: number, place: number, time: number, of: number,
 *   rt: { pts: number, flat: number, ev: number } | null }} o
 * @returns {import('./track.js').HistEntry}
 */
function histRow(d, meet, a, { ev, place, time, of, rt }) {
  return { s: d.season, tier: d.tier, year: a.yr, week: d.sched.at(d.wi)?.week ?? 0, meet: meet.name, key: meet.key,
    course: meet.course, venue: T.venueName(meet), dist: Math.round(evMeters(ev)), event: ev, track: true,
    ...(d.part === 'indoor' ? { indoor: true } : {}), ...(meet.open ? { open: true } : {}),
    ...(isRedshirt(d, a) ? { unattached: true } : {}), place, time, of,
    ...(rt ? { rating: { pts: rt.pts, flat: rt.flat, ev: rt.ev } } : {}) };
}
/**
 * A runner's best performance rating.
 * @param {{ pts: number, flat: number, ev: number }} rt @param {TrackMeet} meet @param {number} ev @param {number} s
 */
const bestRt = (rt, meet, ev, s) =>
  ({ pts: rt.pts, flat: rt.flat, ev: rt.ev, meet: `${meet.name}, ${eventName(ev)}`, course: meet.course, s });
/**
 * Time standards for the NCAA DMR (about 12th on the national list).
 * @type {Partial<Record<string, Partial<Record<string, number>>>>}
 */
const RELAY_STD = { colM: { dmr: 577 }, colW: { dmr: 669 } };
/** @param {Dynasty} d @param {string} key */
const relayStd = (d, key) => RELAY_STD[divOf(d)]?.[key] ?? 0;
/** @param {Member} a @param {import('./track.js').HistEntry} h */
function pushTh(a, h) { a.th.push(h); if (a.th.length > TH_MAX) a.th.splice(0, a.th.length - TH_MAX); }

/**
 * After the last race: qualifying for the next round, the lists, distance points, the history.
 * @param {Dynasty} d @param {TrackMeet & { relays?: string[] }} meet
 */
export function finishMeet(d, meet) {
  const tm = meetNow(d) ?? beginMeet(d, meet);
  /** @type {Line[]} */
  const lines = [];
  if (meet.qualify) lines.push(...qualifyTeam(d, meet, meet.qualify, tm));
  if (d.tier === 'college' && !['tregional', 'tncaa', 'incaa'].includes(meet.key)) lines.push(...collegeList(d, meet));
  const pts = meet.champ && Object.keys(tm.pts).length ? distancePoints(d, meet, tm, lines) : null;
  if (whole(d, meet)) lines.unshift(teamTitle(d, meet, tm));
  const { entry, n } = meetResult(d, meet, tm, pts);
  d.history.push(entry);
  d.results[`${d.season}:${d.part}:${meet.key}`] = entry;
  if (!n && !tm.races.some((r) => r.relay != null)) lines.push({ t: 'Nobody raced.' });
  else if (entry.prs) lines.push({ t: `${entry.prs} PR${entry.prs > 1 ? 's' : ''} at the meet.`, k: 'good' });
  d.tm = null;
  return lines;
}
/**
 * The meet in the program's history: distance points, the best place, PRs.
 * @param {Dynasty} d @param {TrackMeet} meet @param {MeetDay} tm
 * @param {{ place: number | null, of: number, score: number } | null} pts
 */
function meetResult(d, meet, tm, pts) {
  const raced = tm.races.flatMap((r) =>
    (r.relay == null ? (tm.done[r.k]?.rows ?? []).map((x) => ({ ...x, ev: r.ev })) : []));
  const best = [...raced].sort((x, y) => x.place - y.place).at(0);
  const who = best ? byId(d, best.id) : undefined;
  const top = best ? { name: fullName(who ?? { first: '', last: '' }), place: best.place, ev: best.ev } : null;
  const relay = tm.races.flatMap((r) => { const place = r.relay != null ? tm.done[r.k]?.place : 0; return r.relay != null && place ? [{ key: r.relay, place }] : []; })
    .sort((x, y) => x.place - y.place).at(0);
  const entry = { s: d.season, part: d.part, track: true, week: d.sched.at(d.wi)?.week ?? 0, meet: meet.name,
    key: meet.key, course: meet.course, teamPlace: pts?.place ?? null, of: pts?.of ?? 0, score: pts?.score ?? null, top,
    n: raced.length, prs: raced.filter((x) => x.pr).length, ...(relay ? { relay } : {}) };
  return { entry, n: raced.length };
}
/**
 * Qualifying for the next round, runner by runner and event by event, and the relays.
 * @param {Dynasty} d @param {TrackMeet & { relays?: string[] }} meet @param {import('./track.js').Qualify} q
 * @param {MeetDay} tm
 * @returns {Line[]}
 */
function qualifyTeam(d, meet, q, tm) {
  /** @type {Partial<Record<string, Partial<Record<string, Partial<Record<number, number>>>>>>} */
  const all = d.part === 'indoor' ? I.INDOOR_STANDARDS : T.STANDARDS;
  const S = all[q.std ?? '']?.[divOf(d)] ?? {};
  /** @type {string[]} */
  const through = [];
  let anyQ = false;
  for (const a of d.roster) anyQ = qualifyRunner(d, meet, a, { q, tm, S, through }) || anyQ;
  const top = typeof q.top === 'number' ? q.top : 3;
  for (const key of meet.relays ?? []) {
    const place = tm.done[key]?.place;
    d.tq[`relay:${key}`] = !!(place && place <= top);
    if (d.tq[`relay:${key}`]) through.push(`the ${CR.relayShort(key)}`);
  }
  d.qual[meet.key] = anyQ || (meet.relays ?? []).some((k) => d.tq[`relay:${k}`]);
  return throughLine(d, meet, through);
}
/**
 * Who is through to the next round, if there is one.
 * @param {Dynasty} d @param {TrackMeet} meet @param {string[]} through
 */
function throughLine(d, meet, through) {
  const next = d.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key);
  if (next?.type !== 'meet') return [];
  if (!through.length) return [{ t: `Nobody made it through to the ${next.meet.name}.`, k: 'bad' }];
  return [{ t: `Through to the ${next.meet.name}: ${through.join(', ')}.`, k: 'good' }];
}
const HOW = /** @type {Partial<Record<string, string>>} */ ({ time: ', on time', scratch: ', after a scratch' });
/**
 * One runner's qualifying, event by event (and the events it qualifies them for); true if through in any.
 * @param {Dynasty} d @param {TrackMeet} meet @param {Member} a
 * @param {{ q: import('./track.js').Qualify, tm: MeetDay, S: Partial<Record<number, number>>, through: string[] }} o
 */
function qualifyRunner(d, meet, a, { q, tm, S, through }) {
  const en = T.trackEntry(runnerView(d, a), meet, { injured: false });
  let anyQ = false;
  for (const r of tm.races) {
    if (r.relay != null || !r.ids.includes(a.id)) continue;
    const row = tm.done[r.k]?.rows?.find((x) => x.id === a.id);
    const how = T.qualifiedBy(row, q, r.ev, S[r.ev]) ?? (movesUp(d, meet, q, r.ev, row) ? 'scratch' : null);
    for (const ch of new Set([r.ev, ...(en.runs ? en.from[r.ev] ?? [] : [])])) a.tq[`${meet.key}:${ch}`] = !!how;
    if (how) { anyQ = true; through.push(`${shortName(a)} (${eventName(r.ev)}${HOW[how] ?? ''})`); }
  }
  return anyQ;
}
/**
 * College: the national (indoors) or regional (outdoors) list, from season bests.
 * @param {Dynasty} d @param {TrackMeet} meet @returns {Line[]}
 */
function collegeList(d, meet) {
  const indoor = d.part === 'indoor', key = indoor ? 'ilist' : 'tlist', on = [], late = [], closing = meet.key === (indoor ? 'iconf' : 'tconf');
  for (const a of d.roster) {
    let any = false;
    for (const r of T.listStatus(runnerView(d, a))) {
      const tag = `${key}:${r.ev}`;
      if (r.on && !a.tq[tag]) on.push(`${shortName(a)} (${eventName(r.ev)}, about ${ordinal(r.rank ?? 0)})`);
      const up = !r.on && closing && r.rank != null && r.rank <= T.listEnds(runnerView(d, a), r.ev, d) && eventsOf(d, a).includes(r.ev);
      if (up) late.push(`${shortName(a)} (${eventName(r.ev)}, ${ordinal(r.rank ?? 0)})`);
      a.tq[tag] = r.on || up;
      any ||= a.tq[tag];
    }
    a.tq[key] = any;
  }
  d.qual[key] = d.roster.some((a) => a.tq[key]) || !!d.tq['relay:dmr'];
  return [...(on.length ? [good(`On the ${T.listName(runnerView(d, d.roster[0]), indoor)} list now: ${on.join(', ')}.`)] : []), ...(late.length ? [good(`In after scratches: ${late.join(', ')}.`)] : [])];
}
/** Is it a meet with a team title from every event? @param {Dynasty} d @param {TrackMeet} meet */
const whole = (d, meet) => TEAM_MEETS.includes(meet.key) && d.season >= (d.allEv ?? 1);
/** The team score: the races you ran as they went, everything else worked out from how good each school is. @param {Dynasty} d @param {TrackMeet} meet @param {MeetDay} tm @returns {Line} */
function teamTitle(d, meet, tm) {
  const evs = tm.races.filter((r) => tm.done[r.k]).map((r) => r.relay ?? r.ev), none = champEvents(d.tier, d.sex, !!meet.indoor, stateOf(d, meet)).filter((e) => evGroup(e) === 'dist' && !evs.includes(e));
  const c = /** @type {TCareer} */ (/** @type {unknown} */ ({ ...teamView(d), prog: d.team.id }));
  const { teams } = teamMeet({ tier: d.tier, sex: d.sex, indoor: !!meet.indoor, state: stateOf(d, meet), teams: teamsIn(c, meet), seed: hashStr(`${d.seed}:${d.season}:${meet.key}`), divKey: divOf(d), myTeam: d.team.id, mine: Object.fromEntries(none.map((e) => [String(e), []])), known: { evs, pts: tm.pts } });
  const mine = teams.find((t) => t.id === d.team.id);
  if (!mine) return { t: '' };
  if (mine.place === 1) d.trophies.push({ s: d.season, label: `${meet.name}, team title`, place: 1 });
  return { t: `Team: ${ordinal(mine.place)} of ${teams.length}, ${mine.pts} points.`, k: mine.place <= 3 ? 'good' : '' };
}
/**
 * Distance points at a championship, and the rival programs head to head.
 * @param {Dynasty} d @param {TrackMeet} meet @param {MeetDay} tm @param {Line[]} lines
 */
export function distancePoints(d, meet, tm, lines) {
  /** @type {[string, number][]} */
  const table = Object.entries(tm.pts).map(([id, p]) => [id, p ?? 0]);
  table.sort((x, y) => y[1] - x[1]);
  const i = table.findIndex(([id]) => id === d.team.id);
  const [winId, winPts] = table[0];
  const pts = { place: i >= 0 ? i + 1 : null, of: table.length, score: i >= 0 ? table[i][1] : 0,
    top: table.slice(0, 3).map(([id, p]) => ({ name: tm.names[id] ?? id, p })) };
  const tied = i > 0 && table[i][1] === winPts;
  let won = tied ? `${tm.names[winId]} had ${winPts} too, and won them.` : `${tm.names[winId]} won them with ${winPts}.`;
  if (winId === d.team.id) won = '';
  const t = `Distance points: ${ordinal(i + 1)} of ${table.length} with ${table.at(i)?.[1]}. ${won}`.trim();
  lines.unshift({ t: i >= 0 ? t : 'No distance points.', k: i === 0 ? 'good' : '' });
  // (the team title is every event's, from the season `allEv` on: teamTitle below)
  if (i === 0 && !whole(d, meet)) d.trophies.push({ s: d.season, label: `${meet.name}, distance points`, place: 1 });
  for (const rv of i >= 0 ? d.rivals : []) {
    if (tm.pts[rv.id] != null) h2hAdd(d, rv.id, table.findIndex(([id]) => id === rv.id) > i, meet.name, lines);
  }
  return pts;
}

/** Simulates every race of a meet (tests, and "simulate the meet"). @param {Dynasty} d @param {TrackMeet} meet */
export function simMeet(d, meet, dt = 0.5) {
  const tm = beginMeet(d, meet);
  const lines = [];
  for (let r = nextRace(d); r; r = nextRace(d)) {
    const race = buildRace(d, meet, r.k);
    if (!race) { tm.done[r.k] = { rows: [] }; continue; }
    race.simulateToEnd(dt);
    lines.push(...recordRace(d, meet, race));
  }
  return [...finishMeet(d, meet), ...lines];
}

// --- cross country results, kept per runner (honors, the athlete card) --------------------------
/**
 * @param {Dynasty} d @param {MRace} race @param {{ name: string, key: string, course: string }} meet @returns {Line[]}
 */
export function recordXC(d, race, meet) {
  const res = race.results(), wk = d.sched.at(d.wi)?.week ?? 0, lines = [];
  for (const x of res) {
    const a = x.r.teamId === d.team.id ? byId(d, x.r.ath.id) : undefined;
    if (!a || !x.r.time) continue;
    ensureRunner(d, a);
    const rt = ratingOf(race, x.r);
    pushTh(a, { s: d.season, tier: d.tier, year: a.yr, week: wk, meet: meet.name, key: meet.key, course: meet.course,
      dist: race.D, place: x.place, time: x.r.time, of: res.length,
      ...(rt ? { rating: { pts: rt.pts, flat: rt.flat, ev: rt.ev } } : {}) });
    const mark = { time: x.r.time, name: fullName(a), s: d.season, meet: meet.name };
    const broke = !race.course.own && programRecord(d, `xc:${meet.course}:${race.D}`, mark, a.id); // (a made course has no record of the program's)
    ST.raced(a, d.season, { place: x.place, ...ST.lastOf(race, x.r) });
    if (broke) lines.push(good(`${fullName(a)} set a program record for the course.`));
  }
  const teams = race.teamScores(), mine = teams.find((t) => t.teamId === d.team.id);
  const easy = tempoTeams(race);
  for (const rv of mine ? d.rivals : []) {
    const t = teams.find((x) => x.teamId === rv.id);
    if (t && mine && !easy.has(rv.id)) h2hAdd(d, rv.id, t.place > mine.place, meet.name, lines);
  }
  return lines;
}

// --- rival programs ----------------------------------------------------------------------------
/** @type {(id: string) => ReturnType<typeof programById> | undefined} */
const progOf = programById;
/**
 * Three programs you measure yourself against: the nearest in strength in your league or
 * conference, one more from your region, and one of the country's best near your level.
 * @param {Dynasty} d @param {number} mine
 */
function pickRivals(d, mine) {
  const all = Object.entries(d.strength).map(([id, s]) => ({ id, s, gap: Math.abs(s - mine) }));
  /** @type {Dynasty['rivals']} */
  const out = [];
  const used = new Set();
  /** @param {typeof all} xs @param {string} kind */
  const take = (xs, kind) => {
    const x = xs.filter((y) => !used.has(y.id)).sort((a, b) => a.gap - b.gap).at(0);
    if (x) { used.add(x.id); out.push({ id: x.id, kind }); }
  };
  const me = d.tier === 'college' ? progOf(d.team.id) : null;
  if (me) {
    take(all.filter((x) => progOf(x.id)?.conf === me.conf), 'conf');
    take(all.filter((x) => progOf(x.id)?.region === me.region), 'region');
  } else if (d.tier === 'pro') { take(all, 'club'); take(all, 'club'); } else {
    const c = HL.circles(d.team.id, d.region);
    take(all.filter((x) => c.conf.includes(x.id)), 'league');
    take(all.filter((x) => c.state.includes(x.id)), 'region');
  }
  take([...all].sort((a, b) => b.s - a.s).slice(0, 15), 'national');
  return out;
}
const RIVAL_KIND = { conf: 'Conference rival', league: 'League rival', region: 'State rival', national: 'National rival', club: 'Rival club' };
/** What a rival is: a college's second is from its region, not its state. @param {Dynasty} d @param {string} [k] @returns {string | undefined} */
export const rivalKind = (d, k = '') => (k === 'region' && d.tier === 'college' ? 'Regional rival' : /** @type {Partial<Record<string, string>>} */ (RIVAL_KIND)[k]);
/** @param {Dynasty} d @param {string} id @param {boolean} won @param {string} meet @param {Line[]} lines */
function h2hAdd(d, id, won, meet, lines) {
  const h = (d.h2h[id] ??= { w: 0, l: 0 });
  if (won) h.w++; else h.l++;
  h.last = { s: d.season, meet, won };
  const rv = d.rivals.find((x) => x.id === id);
  const kind = rivalKind(d, rv?.kind);
  if (!kind) return;
  const vs = `${rivalName(d, id)} (${kind.toLowerCase()})`;
  lines.push({ t: `${won ? 'Ahead of' : 'Behind'} ${vs}. ${h.w}–${h.l} against them now.`, k: won ? 'good' : '' });
  met(d, id, won, lines);
}
/** @param {Dynasty} _d @param {string} id @returns {string} */
export function rivalName(_d, id) {
  const hs = id.startsWith('h') ? HL.schoolById(id)?.name : undefined;
  if (hs) return hs;
  if (id.startsWith('p')) return clubById(id)?.name ?? id;
  return progOf(id)?.name ?? id;
}

// --- redshirts (college) --------------------------------------------------------------------
const NOT_RACED = ['dual', 'opener', 'topen', 'iopen']; // these don't use up a redshirt
/** A junior college's runners have two years there. @param {Dynasty} d */
const yearsOf = (d) => yearsAt(d.tier === 'college' ? programById(d.team.id) : null);
/** @param {Dynasty} d @param {Member} a */
export const isRedshirt = (d, a) => a.rs === d.season;
/**
 * Before they've raced this year (an opener or an open meet doesn't count), once in a career.
 * @param {Dynasty} d @param {Member | undefined} a
 */
export function canRedshirt(d, a) {
  if (d.within || d.tier !== 'college' || !a || a.rsUsed || a.yr >= yearsOf(d) || yearsOf(d) === 2 || d.phase !== 'season') return false;
  return !a.th.some((h) => h.s === d.season && h.place && !h.open && !NOT_RACED.includes(String(h.key)));
}
/** @param {Dynasty} d @param {string} id */
export function redshirt(d, id, on = true) {
  const a = byId(d, id);
  if (!a || (on ? !canRedshirt(d, a) : !isRedshirt(d, a))) return false;
  if (on) { a.rs = d.season; a.rsUsed = true; d.lineup = d.lineup.filter((x) => x !== id); }
  else { delete a.rs; a.rsUsed = false; }
  return true;
}
/** @param {Dynasty} d @param {Member} a @param {(yr: number) => string} yrLabel */
export const yrText = (d, a, yrLabel) => (d.tier === 'pro' ? `Age ${a.age}` : (a.rsYrs ? 'R-' : '') + yrLabel(a.yr) + (isRedshirt(d, a) ? ', RS' : ''));

// --- transfers (college) ---------------------------------------------------------------------
/**
 * At the end of the year a few unhappy runners enter the portal and leave: little buy-in, or a
 * racer who wasn't in the seven. Returns who left.
 * @param {Dynasty} d @param {RNG} rng
 */
export function portalOut(d, rng) {
  if (d.tier !== 'college') return [];
  const out = [];
  for (const a of [...d.roster]) {
    if (a.yr >= yearsOf(d) || out.length >= 2) continue;
    const racer = a.pers === 'racer' && !d.lineup.includes(a.id) ? 0.08 : 0;
    const p = clamp(0.32 - a.buy * 0.45 + racer + (d.project === a.id ? -0.2 : 0), 0, 0.25) * staying(d, a);
    if (!rng.chance(p)) continue;
    out.push(a);
    d.roster = d.roster.filter((x) => x !== a);
    d.lineup = d.lineup.filter((x) => x !== a.id);
  }
  return out;
}
const REDRAWS = 12;
/**
 * Transfers in the portal who would come, with a year already done. A runner who'd be slower than everybody on the team doesn't
 * ask: they are drawn again, up to REDRAWS times (with draws of their own, so that the rest of the off-season is as it would be).
 * @param {Dynasty} d @param {RNG} rng @param {(yr: number, rng?: RNG) => Member} make
 */
export function portalIn(d, rng, make) {
  if (d.tier !== 'college' || yearsOf(d) === 2) return []; // (nobody transfers to a junior college here)
  const pool = COLLEGE_ROWS.filter((x) => (x[8] ?? 'D1') === 'D1' && `c${x[1]}` !== d.team.id && Number(x[d.sex === 'F' ? 5 : 4]) > 0);
  // (this year's freshmen have only just come: the team is who was here before them)
  const slowest = Math.max(0, ...d.roster.filter((a) => a.yr > 1 || a.rsYrs).map(CO.est5k)), again = new RNG(d.seed + d.season * 8527);
  return Array.from({ length: 4 }, () => {
    const yr = rng.chance(0.5) ? 2 : 3;
    let a = make(yr);
    for (let i = 0; i < REDRAWS && slowest && CO.est5k(a) > slowest; i++) a = make(yr, again);
    return Object.assign(a, { tr: true, yr, from: rng.pick(pool)[0] });
  });
}

// --- records and lists for the screens -----------------------------------------------------------
/** @param {Dynasty} d @param {Member} a */
export function seasonBests(d, a, part = partOf(d)) {
  const v = runnerView(d, a), indoor = part === 'indoor';
  const ran = a.th.filter((h) => h.track && !!h.indoor === indoor && h.s === d.season && h.time);
  const evs = [...new Set(ran.map((h) => Number(h.event)))].sort((x, y) => x - y);
  return evs.map((ev) => ({ ev, sb: T.seasonBest(v, ev, d.season, { indoor })?.time ?? null }));
}
/** @param {{ trk?: Member['trk'] }} a */
export const prList = (a) => Object.entries(a.trk?.prs ?? {}).map(([ev, p]) => ({ ev: +ev, ...p }))
  .sort((x, y) => x.ev - y.ev);
/** "1.5 km", "800 m" @param {number} m */
const distLabel = (m) => (m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0)} km` : `${m} m`);
/** The program's records: { label, time, name, s, meet }. @param {Dynasty} d */
export function recordList(d) {
  /** @type {(import('./manager.js').Rec & { k: string, part: string, label: string, ev?: number })[]} */
  const out = [];
  for (const [k, r] of Object.entries(d.recs)) {
    if (!r) continue;
    const [w, ev, D] = k.split(':');
    const relay = CR.isRelayKey(ev);
    const c = w === 'xc' ? courseById(ev) : undefined;
    if (c) out.push({ k, part: 'xc', label: `${c.name}, ${distLabel(+D)}`, ...r });
    if (w === 'xc') continue;
    const label = relay ? CR.relayName(ev) : eventName(+ev);
    const part = w === 'i' ? 'indoor' : 'outdoor';
    out.push({ k, part, label: `${label}${w === 'i' ? ', indoors' : ''}`, ev: relay ? 99999 : +ev, ...r });
  }
  return out.sort((a, b) => (a.part === b.part ? (a.ev ?? 0) - (b.ev ?? 0) : a.part.localeCompare(b.part)));
}
/** The college lists: each runner's best position on this part's list. @param {Dynasty} d */
export function listRows(d) {
  if (d.tier !== 'college' || !inTrack(d)) return [];
  const out = [];
  for (const a of d.roster) {
    for (const r of T.listStatus(runnerView(d, a))) if (r.sb) out.push({ id: a.id, name: fullName(a), ...r });
  }
  return out.sort((x, y) => Number(y.on) - Number(x.on) || (x.rank ?? 0) - (y.rank ?? 0));
}
