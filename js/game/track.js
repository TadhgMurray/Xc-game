// Career mode: the spring track season. After cross country (and a winter break, or the indoor
// season) comes outdoors: early invitationals, the big meets in real stadiums, conference, then
// the championship path (high school: sectional, state, outdoor nationals; college: conference,
// the NCAA First Round and the championships at Hayward; pros: the Diamond League, the US
// championships and the final in Zurich). You pick one event or more; PRs and season bests are
// kept per event. Each meet holds the events it really holds; where yours isn't on the program
// you run the nearest one (a 1600 runner runs the mile).

import { RNG, clamp, gapS, fmtTime, ordinal, hashStr, signPct } from '../util.js';
import { dayFormRoll } from '../sim/athlete.js';
import { courseById, courseFor, eventName, eventIn, DIVISIONS } from '../data/courses.js';
import { PRO_CLUBS } from '../data/names.js';
import { Race } from '../sim/race.js';
import { RelayRace } from '../sim/relay.js';
import { runAs, isSteeple, evMeters, MILE, TWO_MILE, SC2000, SC3000 } from '../data/events.js';
import { pickSpecialists, liftFront, setFront, hurdling } from '../sim/trackEvents.js';
import { realFront } from './stateField.js';
import { meetFront, setMeet } from './meetFront.js';
import { makeField, BASE_LEVEL, scoringFor, teamPool, teamFromTuple } from './fields.js';
import { PROGRAMS, programsFor, divOf, divName, drawOn, confIn, confAt, isJuco, seasonHas } from './programs.js';
import { freshness, formLabel, isObj } from './training.js';
import * as K from './career.js';
import { UNATTACHED } from './careerMeet.js';
import { ratingOf, ratingLines } from './bests.js';
import * as I from './indoor.js';
import { trackForecastFor } from './weekWeather.js';
import { awardFor } from './ceremony.js';
import { localIndoor } from '../data/indoor.js';
import * as CR from './careerRelay.js';
import * as RV from './rivals.js';
import { coachSaw } from './coachSaw.js';
import { teamAt } from './tfCareer.js';
import { noteFinish } from './followers.js';
import { setSummer, needTime, ENTRY } from './diamond.js';
import { timetable, startOf, runsFirst, tired, clockAt } from './meetClock.js';
import { startTime } from '../data/hours.js';
import { movesUp, alternate, outOf, notEntered, isOut, setOut } from './scratches.js';
import { estimate } from './trackEstimate.js';
import { meetTeams, stateTeams, trackPath, wayLine } from './homeState.js';
import { stateName } from './hsLeague.js';
import { easyFor } from './easyMeets.js';
import { isTempo } from '../sim/easyRace.js';
import { markStart } from './howFar.js';

export { estimate, hurdling };

/**
 * @typedef {import('./career.js').Tier} Tier
 * @typedef {number | string} Ev an event in meters, or a relay key
 * @typedef {{ name: string, place?: string }} Venue
 * @typedef {import('./career.js').Qualify} Qualify
 * @typedef {import('./career.js').Meet} TrackMeet
 * @typedef {import('./career.js').SchedEntry} SchedEntry
 * @typedef {{ time: number, s: number, tier: Tier, year: number, meet: string, venue: string }} PR
 * @typedef {{ place: number | null, time: number | null, of: number, pr?: boolean, relay?: boolean }} Done
 * @typedef {import('./careerRelay.js').RelayPick} RelayPick
 * @typedef {{ s: number, wi: number, key: string, events: Ev[], from: Partial<Record<Ev, number[]>> | null,
 *   why: K.TrackWhy | null, unattached: boolean, relay: RelayPick | null, done: Partial<Record<Ev, Done>>,
 *   dayForm: number }} MeetState
 * @typedef {{ prs: Partial<Record<number, PR>>, events: number[], ievents: number[], chosen?: boolean,
 *   season?: string, cur?: MeetState | null, dl?: number, scr?: import('./scratches.js').Scratched | null }} TrackState (dl: the season whose Diamond League meets ask for a time)
 * @typedef {import('./career.js').Team} Team
 * @typedef {import('./workouts.js').Ath & { id: string, hrd?: number }} Ath
 * @typedef {K.Result} HistEntry
 * @typedef {import('./career.js').Career} TCareer
 */

export { eventName };
/** @param {number | null | undefined} t */
export const fmtMark = (t) => fmtTime(t, 2);

// a 400 m oval near home: local meets run on the nearest stadium's layout, renamed
/** @type {Partial<Record<string, string>>} */
const HOME_TRACK = { West: 'hilmer', Mountain: 'hilmer', Northwest: 'hayward', Northeast: 'franklinfield',
  'Mid-Atlantic': 'franklinfield', South: 'myers', 'South Central': 'myers', Southeast: 'myers', California: 'hilmer',
  Southwest: 'hilmer', Heartland: 'drake' };
/** @param {string} region */
const homeTrack = (region) => HOME_TRACK[region] ?? 'drake';
/** @type {Partial<Record<string, [string, string]>>} */
const HS_BIG = { West: ['hilmer', 'Mt. SAC Relays'], Northwest: ['hayward', 'Hayward Field Invitational'],
  Midwest: ['drake', 'Drake Relays'], Northeast: ['franklinfield', 'Penn Relays'], California: ['hilmer', 'Mt. SAC Relays'],
  Southwest: ['hilmer', 'Mt. SAC Relays'], Heartland: ['drake', 'Drake Relays'], South: ['myers', 'Texas Relays'],
  Southeast: ['franklinfield', 'Penn Relays'] };
// College relays: early on the West goes to Mt. SAC and the rest to Austin; on the last weekend of
// April the East goes to the Penn Relays and the rest to Drake.
/** @param {string} r @returns {[string, string]} */
const colEarly = (r) => (['West', 'Mountain', 'Northwest'].includes(r) ? ['hilmer', 'Mt. SAC Relays'] : ['myers', 'Texas Relays']);
/** @param {string} r @returns {[string, string, string]} */
const colLate = (r) => (['Northeast', 'Mid-Atlantic', 'Southeast', 'South'].includes(r)
  ? ['franklinfield', 'Penn Relays', 'tpenn'] : ['drake', 'Drake Relays', 'tdrake']);
// Iowa's state meet is at Drake, Oregon's at Hayward, Southern California's at Mt. SAC, Texas's at
// Mike A. Myers Stadium; elsewhere the state university's track.
/** @type {Partial<Record<string, string>>} */
const HS_STATE = { West: 'hilmer', California: 'hilmer', Northwest: 'hayward', Midwest: 'drake', Heartland: 'drake',
  South: 'myers' };
/** The same for a career in a real state: only where the state's own meet has been. @type {Partial<Record<string, string>>} */
const STATE_TRACK = { IA: 'drake', OR: 'hayward', CA: 'hilmer', TX: 'myers' };
// The NCAA outdoor First Round is split East and West by the cross country regions: the West takes
// the Midwest, Mountain, South Central and West regions (so Iowa State and Oklahoma State go West),
// the East the Great Lakes, Mid-Atlantic, Northeast, South and Southeast. (A high school region
// passed in: the Northwest goes West.)
/** @param {string | undefined} r */
export const ncaaRegion = (r) => (['West', 'Mountain', 'South Central', 'Midwest', 'Northwest', 'California', 'Southwest',
  'Heartland'].includes(r ?? '') ? 'West' : 'East');

/** Qualifying standards, in seconds: a time this fast gets you through without the place. */
/** @type {Record<string, Record<string, Partial<Record<number, number>>>>} */
export const STANDARDS = {
  // 1:56 / 4:26 / 9:38, 2:16 / 5:12 / 11:12
  state: { hsB: { 800: 116, 1600: 266, 3200: 578, 5000: 920, [SC2000]: 365 },
    hsG: { 800: 136, 1600: 312, 3200: 672, 5000: 1070, [SC2000]: 430 } },
  // 1:53 / 4:16 / 9:16, 2:11 / 4:58 / 10:45
  nats: { hsB: { 800: 113, 1600: 256, 3200: 556, [MILE]: 257.5, [TWO_MILE]: 560, 5000: 890, [SC2000]: 355 },
    hsG: { 800: 131, 1600: 298, 3200: 645, [MILE]: 300, [TWO_MILE]: 650, 5000: 1035, [SC2000]: 410 } },
  // about 48th on a First Round list
  ncaa: { colM: { 800: 108.5, 1500: 225, [SC3000]: 530, 5000: 845, 10000: 1770 },
    colW: { 800: 126, 1500: 260, [SC3000]: 605, 5000: 975, 10000: 2030 } },
  // a national-class mark
  pro: { proM: { 800: 106, 1500: 216, [MILE]: 233, 3000: 453, [SC3000]: 510, 5000: 788, 10000: 1667 },
    proW: { 800: 122, 1500: 250, [MILE]: 270, 3000: 530, [SC3000]: 580, 5000: 930, 10000: 1950 } },
};
/** The events you pick from (the mile and two mile are run where a meet holds them instead). @type {Record<Tier, number[]>} */
export const CAREER_EVENTS = { hs: [800, 1600, 3200, 5000, SC2000], college: [800, 1500, SC3000, 5000, 10000],
  pro: [800, 1500, 3000, SC3000, 5000, 10000] };
/** The events a meet holds for your sex (null: an old save's meet, which holds them all). @param {TrackMeet | null | undefined} meet @param {string} sex */
export function meetEvents(meet, sex) {
  const evs = meet?.events;
  if (!evs) return null;
  return Array.isArray(evs) ? evs : evs[sex] ?? evs.M ?? null;
}
/** @type {Record<string, string>} */
const STD_LABEL = { state: 'state', nats: 'nationals', ncaa: 'NCAA First Round', pro: 'national-class' };
const REF_STD = { hs: 'state', college: 'ncaa', pro: 'pro' };

/** How many events you can race in a season: high school rules allow four a meet, relays and all; after that there's no limit but the clock. @param {string} tier */
export const maxEvents = (tier) => (tier === 'hs' ? 4 : 6);
export { UNATTACHED };

// --- state ------------------------------------------------------------------------
/** @param {unknown} evs @param {number[]} ok */
export const pickEvents = (evs, ok) => [...new Set((Array.isArray(evs) ? evs : []).map(Number).filter((e) => ok.includes(e)))].slice(0, 6);

/** The track state, filled in for older or mangled saves. @param {TCareer} c @returns {TrackState} */
export function ensureTrack(c) {
  const raw = /** @type {unknown} */ (c.track);
  const t = /** @type {TrackState} */ (isObj(raw) ? raw : {});
  c.track = t;
  if (!isObj(/** @type {unknown} */ (t.prs))) t.prs = {};
  if (typeof c.ath.hrd !== 'number') c.ath.hrd = hurdling(c.ath); // saves from before the steeple
  t.events = pickEvents(t.events, CAREER_EVENTS[c.tier]).slice(0, maxEvents(c.tier));
  if (!t.events.length) { t.events = suggestEvents(c, c.ath, false); t.chosen = false; }
  I.ensureIndoor(c, t); // the winter indoor season: its own events (see indoor.js)
  if (!isObj(/** @type {unknown} */ (t.cur))) t.cur = null;
  if (c.part !== 'track' || !c.sched.some((e) => e.type === 'meet' && e.meet.track)) c.part = 'xc';
  return t;
}
/** @param {{ part?: string }} c */
export const inTrack = (c) => c.part === 'track';
/** @param {TCareer} c @returns {number[]} */
export const eventsFor = (c, indoor = I.isIndoor(c)) => (indoor ? I.indoorEvents(c) : CAREER_EVENTS[c.tier]);
export const isIndoorSeason = I.isIndoor;
/** The events you race this season (indoors and outdoors are chosen separately). @param {TCareer} c */
export const seasonEvents = (c, t = ensureTrack(c)) => (I.isIndoor(c) ? t.ievents : t.events);

/** @param {TCareer} c @param {unknown[] | null | undefined} evs */
export function setEvents(c, evs) {
  const t = ensureTrack(c);
  const ok = pickEvents(evs, eventsFor(c)).slice(0, maxEvents(c.tier));
  if (ok.length && I.isIndoor(c)) t.ievents = ok;
  else if (ok.length) { t.events = ok; t.chosen = true; }
  if (c.part === 'track' && !I.isIndoor(c)) setSummer(c, c.wi + 1);
  return seasonEvents(c, t);
}

// --- what you're built for ------------------------------------------------------------
/** The junior colleges' nationals take slower marks than the NCAA's. @param {TCareer} c */
const easeOf = (c) => (isJuco(K.program(c)) ? 1.04 : 1);
/** How close each event is to the level's reference standard, the best first. @param {TCareer} c @param {Ath} [ath] */
export function eventOutlook(c, ath = c.ath, indoor = I.isIndoor(c)) {
  const divKey = K.divFor(c.tier, c.sex);
  /** @param {number} ev @returns {number | undefined} */
  const std = (ev) => {
    if (indoor) return I.indoorStd(c, ev);
    const own = c.tier === 'hs' && c.state ? stateTime(c, ev) : null; // (what gets you to your own State)
    if (own) return own;
    // a high schooler's 5000 and steeple are only run at nationals: measured against that
    const ref = natsOnly(c, ev) ? 'nats' : REF_STD[c.tier];
    return STANDARDS[ref][divKey][ev] ?? NaN;
  };
  return eventsFor(c, indoor).map((ev) => {
    const t = estimate(c, ev, ath) ?? NaN, own = std(ev), s = own && +(own * easeOf(c)).toFixed(2);
    return { ev, t, std: s, ratio: t / (s ?? NaN) };
  })
    .sort((a, b) => a.ratio - b.ratio);
}
/** The time that gets a runner to their own state's State meet, by the state's rule (null: no time does). @param {import('./indoor.js').CalOf} c @param {number} ev */
export function stateTime(c, ev) {
  if (!c.state) return null;
  const base = STANDARDS.state[K.divFor('hs', c.sex)], { rounds, alone } = trackPath(c.state, c.team.id, c.sex, base), q = alone ?? rounds.at(-1)?.qualify;
  return q?.times?.[ev] ?? null;
}
/** a high school event only held at nationals @param {{ tier: string }} c @param {number} ev */
export const natsOnly = (c, ev) => c.tier === 'hs' && (ev === 5000 || ev === SC2000);
/** What a pick means over the season, in a line (or ''). @param {TCareer} c @param {number} ev */
export function eventNote(c, ev, indoor = I.isIndoor(c)) {
  if (indoor) return I.meetEventsLine(c, ev);
  const nats = natsOnly(c, ev) ? 'Only run at nationals, so you race the 3200 until then.' : '';
  if (isSteeple(ev)) return `Hurdling ${Math.round(hurdling(c.ath))}/99.${nats ? ' ' + nats : ''}`;
  return nats || (EVENT_NOTE[`${c.tier}:${ev}`] ?? EVENT_NOTE[`${c.tier}:${ev}:${c.sex}`] ?? '');
}
/** @type {Partial<Record<string, string>>} */
const EVENT_NOTE = { 'hs:1600': 'The mile at nationals.', 'hs:3200': 'The two mile at nationals.',
  'pro:1500:M': 'Run as a mile at the Bowerman Mile and the Dream Mile.', 'pro:3000': 'Only held in New York and Monaco.' };
/** @param {TCareer} c @param {Ath} ath @param {boolean} indoor */
function suggestEvents(c, ath, indoor) {
  try { return [eventOutlook(c, ath, indoor)[0].ev]; } catch { return [eventsFor(c, indoor)[0]]; }
}

// --- the calendar ---------------------------------------------------------------------
/** Fills the weeks before and between meets with training. @param {SchedEntry[]} meets */
function calendar(meets) {
  /** @type {SchedEntry[]} */
  const weeks = [];
  for (const m of meets) {
    while (weeks.length + 1 < m.week) weeks.push({ week: weeks.length + 1, type: 'train' });
    weeks.push(m);
  }
  return weeks;
}
/** @param {number} week @param {Omit<TrackMeet, 'track'>} meet @returns {K.MeetEntry} */
const M = (week, meet) => ({ week, type: 'meet', meet: { track: true, double: false, depth: 1, ...meet } });
// High school meets run the 800, 1600 and 3200; outdoor nationals the 800, mile, two mile, 5000
// and 2000 m steeple. College meets the 800, 1500, steeple, 5000 and 10,000 (no 10,000 at a home
// opener). The Diamond League meets each hold their own program.
const HS_EV = [800, 1600, 3200], NATS_EV = [800, MILE, TWO_MILE, 5000, SC2000];
const COL_EV = [800, 1500, SC3000, 5000, 10000], OPEN_EV = [800, 1500, SC3000, 5000];
const DL_EV = { M: [800, MILE, SC3000, 5000], F: [800, 1500, SC3000, 5000] };

/** @param {import('./indoor.js').CalOf} c @returns {SchedEntry[]} */
export function trackSchedule(c) {
  if (c.tier === 'hs') return hsSchedule(c);
  if (c.tier === 'college') return collegeSchedule(c);
  return calendar([
    M(2, { key: 'tpj', name: 'Payton Jordan Invitational', course: 'stanford', n: 16, teams: 4, lvl: 0, clubs: true, events: COL_EV }),
    // the Pre's men run the Bowerman Mile and Bislett's the Dream Mile; the women a 1500
    M(4, { key: 'tpre', dl: true, name: 'Prefontaine Classic', course: 'hayward', n: 14, teams: 14, lvl: 1, depth: 2, big: true, intl: true, events: DL_EV }),
    M(5, { key: 'tbislett', dl: true, name: 'Bislett Games', course: 'bislett', n: 14, teams: 14, lvl: 1, depth: 2, big: true, intl: true, events: DL_EV }),
    M(7, { key: 'tnyc', dl: true, name: 'NYC Grand Prix', course: 'icahn', n: 14, teams: 12, lvl: 0, depth: 2, big: true, intl: true,
      events: [800, 1500, 3000, SC3000, 5000] }),
    M(9, { key: 'tusa', name: 'US Championships', course: 'drake', n: 14, teams: 3, lvl: 2, depth: 2, clubs: true, champ: 'National',
      qualify: { top: 3 }, events: COL_EV }),
    M(11, { key: 'tmonaco', dl: true, name: 'Herculis', course: 'louis2', n: 14, teams: 14, lvl: 2, depth: 2, big: true, intl: true,
      events: [800, 1500, 3000, SC3000, 5000] }),
    M(13, { key: 'tzurich', dl: true, name: 'Weltklasse Zürich', course: 'letzigrund', n: 12, teams: 12, lvl: 2, depth: 2, big: true,
      intl: true, champ: 'Diamond League', events: [800, 1500, SC3000, 5000] }),
  ]);
}
/** @param {import('./indoor.js').CalOf} c @returns {SchedEntry[]} */
function hsSchedule(c) {
  const reg = c.region, home = homeTrack(reg), team = c.team.name, st = c.state ?? '';
  const others = (st ? stateTeams(st) : teamPool('hs', reg)).filter((t) => t.name !== team);
  /** @param {string} salt */
  const pick = (salt) => others.at(hashStr(c.seed + salt + c.season) % Math.max(1, others.length));
  const host = pick(':') ?? { name: 'County' }, host2 = pick(':sect:') ?? host;
  const [bigId, bigName] = HS_BIG[reg] ?? ['drake', 'Drake Relays'];
  const state = st ? STATE_TRACK[st] : HS_STATE[reg], place = st ? stateName(st) : reg;
  /** @param {string} name */
  const at = (name) => ({ course: home, venue: { name: `${name} track`, place }, local: true, double: true, events: HS_EV, ...(st ? { st } : {}) });
  const big = { n: 16, teams: 40, lvl: 8, big: true, events: HS_EV }, rounds = st ? stateRounds(c, st, at(host2.name)) : null;
  return calendar([
    M(3, { key: 'topen', name: `${team} Spring Opener`, ...at(team), n: 10, teams: 3, lvl: -2 }),
    M(4, { key: 'tinvite', name: `${host.name} Invitational`, ...at(host.name), n: 14, teams: 11, lvl: 1 }),
    // the national distance meet: the best high school runners in the country fly in
    M(6, { key: 'tarcadia', name: 'Arcadia Invitational', course: 'arcadia', ...big }),
    M(8, { key: 'trelays', name: bigName, course: bigId, ...big }),
    ...(rounds ?? [
      M(10, { key: 'tconf', name: 'League championship', ...at(host2.name), n: 12, teams: 8, lvl: 1, champ: 'League' }),
      M(11, { key: 'tsect', name: `${reg} sectional`, ...at(host2.name), n: 14, teams: 11, lvl: 4, depth: 2, champ: 'Sectional',
        qualify: { top: 4, std: 'state' } })]),
    M(12, { key: 'tstate', name: 'State championship', ...at(''), course: state ?? home,
      venue: state ? null : { name: 'State university track', place }, n: 14, teams: 11, lvl: 9, depth: 3, champ: 'State',
      needs: rounds?.at(-1)?.meet.key ?? 'tsect', qualify: { top: 3, std: 'nats' } }),
    M(14, { key: 'tnats', name: 'Outdoor Nationals', course: 'hayward', n: 16, teams: 40, lvl: 16, depth: 2, champ: 'National',
      needs: 'tstate', events: NATS_EV }),
  ]);
}
/**
 * The league meet and the rounds after it in a real state (homeState.js), up to the week before State. The last of them is
 * 'tsect', unless there is only the league meet.
 * @param {import('./indoor.js').CalOf} c @param {string} st @param {Pick<TrackMeet, 'course' | 'venue' | 'local' | 'double' | 'events' | 'st'>} at
 */
function stateRounds(c, st, at) {
  const { rounds, league, alone } = trackPath(st, c.team.id, c.sex, STANDARDS.state[K.divFor('hs', c.sex)]);
  const first = league ? rounds[0] : null, rest = league ? rounds.slice(1) : rounds;
  const q = first?.qualify ?? alone;
  /** @type {K.MeetEntry[]} */
  const out = [M(rest.length || first ? 11 - rest.length : 10, { key: 'tconf', name: first?.name ?? 'League championship', ...at,
    n: 12, teams: 8, lvl: 1, champ: first?.champ ?? 'League', ...(q ? { qualify: q } : {}) })];
  let needs = first ? 'tconf' : '';
  rest.forEach((r, i) => {
    const end = i === rest.length - 1, key = end ? 'tsect' : `tq${i + 1}`;
    out.push(M(11 - rest.length + i + 1, { key, name: r.name, ...at, n: 14, teams: 11, lvl: end ? 4 : 2, depth: 2, champ: r.champ,
      qualify: r.qualify, ...(needs ? { needs } : {}) }));
    needs = key;
  });
  return out;
}
/** @param {import('./indoor.js').CalOf} c @returns {SchedEntry[]} */
function collegeSchedule(c) {
  const prog = K.program(c) ?? PROGRAMS[0];
  const atHayward = prog.short === 'ORE'; // Oregon's home track is Hayward Field itself
  const members = confIn(prog, c.sex, seasonHas(/** @type {Parameters<typeof seasonHas>[0]} */ (/** @type {unknown} */ (c))));
  const hostId = members[c.season % Math.max(1, members.length)];
  const host = PROGRAMS.find((p) => p.id === hostId) ?? prog;
  const R = ncaaRegion(prog.region);
  const final = { 800: 8, 1500: 12, [SC3000]: 12, 5000: 16, 10000: 24 };
  const [earlyId, earlyName] = colEarly(prog.region), [lateId, lateName, lateKey] = colLate(prog.region);
  const big = { n: 16, teams: 20, open: true, big: true, events: COL_EV };
  const div = divOf(prog);
  // Division II, III and the NAIA: the same spring, their own qualifier and championships
  const named = (/** @type {SchedEntry[]} */ list) => list.map((e) => (e.type === 'meet' && div !== 'D1'
    ? { ...e, meet: { ...e.meet, name: divName(e.meet.name, div) } } : e));
  return named(calendar([
    M(3, { key: 'topen', name: `${prog.name} Spring Opener`, course: atHayward ? 'hayward' : homeTrack(prog.region),
      venue: atHayward ? null : { name: `${prog.name} track`, place: prog.region }, n: 14, teams: 10, lvl: -1, open: true,
      double: true, pool: 'home', events: OPEN_EV }),
    M(5, { key: 'trelays', name: earlyName, course: earlyId, lvl: 4, ...big }),
    M(7, { key: lateKey, name: lateName, course: lateId, lvl: 5, ...big }),
    // the fast distance meet: seeded heats on a cool evening, where the season's marks are run
    M(8, { key: 'tpj', name: 'Payton Jordan Invitational', course: 'stanford', lvl: 6, ...big }),
    M(10, { key: 'tconf', name: `${confAt(prog, c.sex).short} Outdoor Championships`,
      course: host.short === 'ORE' ? 'hayward' : homeTrack(host.region),
      venue: host.short === 'ORE' ? null : { name: `${host.name} track`, place: host.region }, n: 14, teams: 12, lvl: 4,
      depth: 2, double: true, champ: 'Conference', pool: 'conf', events: COL_EV }),
    // the real First Round runs at southern campuses (West: College Station or Fayetteville; East:
    // Jacksonville or Lexington); the nearest stadiums the game has are Austin's and Philadelphia's
    M(12, { key: 'tregional', name: `NCAA ${R} First Round`, course: R === 'West' ? 'myers' : 'franklinfield', n: final, teams: 24,
      lvl: 6, depth: 2, double: true, champ: 'Regional', needs: 'tlist', pool: 'region',
      qualify: { top: { 800: 3, 1500: 3, [SC3000]: 4, 5000: 6, 10000: 12 } }, events: COL_EV }),
    M(14, { key: 'tncaa', name: 'NCAA Outdoor Championships', course: 'hayward', n: final, teams: 24, lvl: 9, depth: 2,
      double: true, champ: 'NCAA', needs: 'tregional', pool: 'best', events: COL_EV }),
  ]));
}

/** The stadium a meet is run in: the real one, or a local track on its layout. @param {TrackMeet} meet */
export function venueCourse(meet) {
  const base = courseById(meet.course) ?? courseFor('drake');
  const v = meet.venue;
  if (!v) return base;
  if (base.indoor) return localIndoor(base, { name: v.name, place: v.place, banked: !!meet.banked }); // a fieldhouse
  /** @type {import('../sim/types.js').Stand[]} */
  const bleachers = [[315.6, 400, 12, 5, 'bleach']];
  return { ...base, name: v.name, place: v.place ?? base.place, blurb: '', meets: '',
    stands: meet.local ? bleachers : (base.stands ?? []).slice(0, 1),
    theme: { ...base.theme, crowd: Math.min(0.7, base.theme.crowd) } };
}
/** @param {TrackMeet} meet */
export const venueName = (meet) => meet.venue?.name ?? courseById(meet.course)?.name ?? '';
/** Indoors an 800 is one to a lane on six lanes, and a 1000 ten at most. @type {Partial<Record<number, number>>} */
const INDOOR_CAP = { 800: 6, 1000: 10 };
/** How many run an event at a meet. @param {TrackMeet} meet @param {number} ev */
function fieldSize(meet, ev) {
  const cap = (meet.indoor ? INDOOR_CAP[ev] : undefined) ?? Infinity, n = meet.n ?? 14; // every track meet sets n
  if (typeof n === 'object') return Math.min(cap, n[ev] ?? 14);
  if (ev === 800) return Math.min(cap, 8, n);
  if (isSteeple(ev)) return Math.min(cap, 14, n);
  return Math.min(cap, ev >= 10000 ? Math.min(24, Math.round(n * 1.5)) : n);
}

/** @param {TCareer} c */
export function canStartTrack(c) { return (c.part !== 'track' || I.indoorDone(c)) && !c.phase && c.wi >= c.sched.length; }
// End of cross country, where there is one: the winter indoor season (see indoor.js)
export const canStartIndoor = I.canStartIndoor;
/** @param {TCareer} c @param {unknown[] | null} [events] */
export const startIndoor = (c, events) => I.startIndoor(c, events, { ensureTrack,
  suggest: (/** @type {TCareer} */ cc) => suggestEvents(cc, cc.ath, true) });

/** After cross country (or indoors): a winter break, then the track season. @param {TCareer} c @param {unknown[] | null} [events] */
export function startTrack(c, events) {
  if (!canStartTrack(c)) return false;
  const t = ensureTrack(c);
  const fromIndoor = I.isIndoor(c); // straight on from the indoor season: no break
  t.season = 'outdoor';
  setEvents(c, events ?? (t.chosen ? t.events : suggestEvents(c, c.ath, I.isIndoor(c))));
  Object.assign(c, { part: 'track', wi: 0, qual: {}, weekInjured: null });
  t.cur = null;
  const a = c.ath;
  a.fitness = clamp(a.fitness * (fromIndoor ? 1 : 0.92), 0.3, 1.3);
  a.morale = clamp(a.morale + 0.04, 0, 1);
  for (const m of [a, ...c.mates, ...c.rivals.map((rv) => rv.ath)]) {
    if (!fromIndoor) m.injury = Math.max(0, m.injury - 4);
    m.fatigue = Math.min(m.fatigue, 0.3);
  }
  K.syncBody(c);
  if (a.body) K.calmBody(a, fromIndoor ? 0.8 : 0.4, 'track');
  c.sched = trackSchedule(c);
  markStart(c);
  if (c.tier === 'pro') { t.dl = c.season; setSummer(c, 0); }
  K.note(c, `Track season, the ${t.events.map(eventIn).join(' and ')}.`, 'good');
  K.saveCareer(c);
  return true;
}

// --- who races what -----------------------------------------------------------------------
/**
 * @typedef {{ runs: false, why: K.TrackWhy, events: [] } | { runs: true, events: Ev[], from: Partial<Record<Ev, number[]>>,
 *   unattached: boolean, relay: RelayPick | null, why?: undefined }} Entry
 */
/** @param {K.TrackWhy} why @returns {Entry} */
const notRunning = (why) => ({ runs: false, why, events: [] });
/** Why you're not racing at all, if you're not. @param {TCareer} c @param {TrackMeet} meet @param {boolean | null} injured */
function whyNot(c, meet, injured) {
  if (injured) return c.weekOut === 'resting' ? 'resting' : 'injured';
  if (c.tier === 'college' && c.redshirt && !meet.open) return 'redshirt';
  return meet.invite && !I.invited(c) ? 'notinvited' : null;
}
/**
 * What a meet asks before it takes you in an event besides your first (null: nothing, or it goes by who has qualified). Big invitationals and
 * the pro meets ask; a meet with your league, conference or neighbors doesn't.
 * @param {TCareer} c @param {TrackMeet} meet @param {number} ev
 */
export function entryTime(c, meet, ev) {
  if (meet.double || meet.needs) return null;
  if (meet.dl) return ENTRY[c.sex]?.[ev] ?? null;
  const ref = REF_STD[c.tier], std = meet.indoor ? I.indoorStd(c, ev) : STANDARDS[ref][K.divFor(c.tier, c.sex)][ev];
  return std ? +(std * easeOf(c)).toFixed(2) : null;
}
/** Your best for an event, this season's or last's, a mile standing for a 1500 or 1600 and so on. @param {TCareer} c @param {number[]} evs */
function lately(c, evs) {
  let best = Infinity;
  for (const h of c.history) if (h.track && !h.relay && h.time && h.s >= c.season - 1 && evs.includes(Number(h.event))) best = Math.min(best, h.time);
  return best;
}
/** Has a runner the time a meet asks for, their first event too? `ease`: that much slower will do. @param {TCareer} c @param {TrackMeet} meet @param {number} x @param {number[]} from @param {number} [ease] */
export const hasTime = (c, meet, x, from, ease = 1) => [x, ...from].some((ev) => { const std = entryTime(c, meet, ev); return !!std && lately(c, [ev]) <= std * ease; });
/** Will a meet take you in an event? Your first one always; another if you have the time. @param {TCareer} c @param {TrackMeet} meet @param {number} x as the meet holds it @param {number[]} from which of yours it stands for */
function takes(c, meet, x, from) {
  if (meet.double || meet.needs) return true;
  return [x, ...from].some((ev) => { const std = entryTime(c, meet, ev); return !!std && lately(c, [ev]) <= std; });
}
/** The events you'd run at a meet if you had the time for them, and the time. @param {TCareer} c @param {TrackMeet} meet @returns {{ ev: number, std: number }[]} */
export function shortOf(c, meet) {
  if (meet.double || meet.needs || c.part !== 'track') return [];
  const { run, from } = runsAt(meet, seasonEvents(c), c.sex);
  return run.slice(1).filter((x) => !takes(c, meet, x, from[x] ?? [])).flatMap((x) => { const std = entryTime(c, meet, x) ?? entryTime(c, meet, from[x]?.[0] ?? x); return std ? [{ ev: x, std }] : []; });
}
/** The events you run at a meet, and which of yours each stands for. @param {TrackMeet} meet @param {number[]} evs @param {string} sex @param {TCareer} [c] whose times count, where a meet asks for one */
function runsAt(meet, evs, sex, c) {
  const offered = meetEvents(meet, sex);
  /** @type {Partial<Record<Ev, number[]>>} */
  const from = {};
  /** @type {number[]} */
  const run = [];
  for (const ev of evs) {
    /** @type {number | null | undefined} */
    const x = runAs(meet.offer ? I.offered(meet, ev) : ev, offered);
    if (x == null) continue;
    if (!from[x]) run.push(x);
    (from[x] ??= []).push(ev);
  }
  return { run: c ? run.filter((x, i) => !i || takes(c, meet, x, from[x] ?? [])) : run, from };
}

/**
 * Your events as this meet holds them (qualifying goes by the event you chose): the nearest one
 * outdoors, or an indoor meet's nearest (a 1500 or a 1600 for a mile). A relay closes the meet if
 * your school runs one and you're in its four.
 * @param {TCareer} c @param {TrackMeet} meet @returns {Entry}
 */
export function trackEntry(c, meet, { injured = c.weekInjured ?? c.ath.injury > 0 } = {}) {
  const t = ensureTrack(c);
  const why = whyNot(c, meet, injured);
  if (why) return notRunning(why);
  const needs = meet.needs;
  const evs = needs ? seasonEvents(c, t).filter((ev) => c.qual[`${needs}:${ev}`]) : [...seasonEvents(c, t)];
  const { run, from } = runsAt(meet, evs, c.sex, c);
  if (!run.length) return notRunning(evs.length ? 'none' : 'dnq');
  const left = run.filter((ev) => !isOut(t, weekKey(c), String(ev)));
  if (!left.length) return notRunning('scratched');
  const unattached = c.tier === 'college' && !!c.redshirt;
  const relay = unattached || left.length >= maxEvents(c.tier) ? null : CR.pickRelay(c, meet, seasonEvents(c, t)[0]);
  return { runs: true, events: left.sort((a, b) => runsFirst(meet, c.tier, a, b)), from, unattached, relay: relay && isOut(t, weekKey(c), relay.key) ? null : relay };
}

/** @param {TCareer} c */
const weekKey = (c) => `${c.season}:${I.isIndoor(c) ? 'i' : 'o'}:${c.wi}`;
/** The races you are down for at a meet, and which you've scratched from. @param {TCareer} c @param {TrackMeet} meet @returns {{ ev: Ev, out: boolean }[]} */
export function entered(c, meet) {
  if (whyNot(c, meet, !!(c.weekInjured ?? c.ath.injury > 0))) return [];
  const t = ensureTrack(c), k = weekKey(c), evs = meet.needs ? seasonEvents(c, t).filter((ev) => c.qual[`${meet.needs}:${ev}`]) : [...seasonEvents(c, t)];
  /** @type {{ ev: Ev, out: boolean }[]} */
  const L = runsAt(meet, evs, c.sex, c).run.sort((a, b) => runsFirst(meet, c.tier, a, b)).map((ev) => ({ ev, out: isOut(t, k, String(ev)) }));
  const relay = (c.tier === 'college' && c.redshirt) || L.filter((x) => !x.out).length >= maxEvents(c.tier) || !L.some((x) => !x.out) ? null : CR.pickRelay(c, meet, seasonEvents(c, t)[0]);
  return relay ? [...L, { ev: relay.key, out: isOut(t, k, relay.key) }] : L;
}
/** Your day (or days): each race, when it goes off, the rest before it and about what the ones before it cost. @param {TCareer} c @param {TrackMeet} meet @returns {{ ev: Ev, at: number, gap: number | null, cost: number }[]} */
export function plan(c, meet) {
  const cur = meetInProgress(c, meet), en = cur ? null : trackEntry(c, meet), evs = cur ? cur.events : [...(en?.events ?? []), ...(en?.runs && en.relay ? [en.relay.key] : [])];
  const L = timetable(meet, c.tier, evs);
  return L.map((x, i) => ({ ...x, gap: i ? x.at - L[i - 1].at : null, cost: tired(L.slice(0, i), x.at, c.ath.a.end) }));
}
/** The time of day of anything at a meet, going by what is known of its first race here. @param {{ tier: Tier, sex: K.Sex }} c @param {TrackMeet} meet @param {Ev[]} evs @returns {(at: number) => string} */
export function clockOf(c, meet, evs) {
  const ev = evs.find((e) => !CR.isRelayKey(e)), s = ev == null || meet.indoor ? null : startTime({ course: venueCourse(meet), meetName: meet.name, D: evMeters(ev), div: DIVISIONS[K.divFor(c.tier, c.sex)] });
  const known = s && ev != null ? { at: startOf(meet, c.tier, ev), t: s.t } : null;
  return (at) => clockAt(meet, c.tier, at, known);
}
/** What the races you've run at this meet cost the next one. @param {TCareer} c @param {TrackMeet} meet */
export function costNow(c, meet) { const cur = meetInProgress(c, meet), ev = nextEvent(c, meet); return cur && ev != null ? legsOff(c, meet, cur, ev) : 0; }
/** What your races at this meet so far cost the next one. @param {TCareer} c @param {TrackMeet} meet @param {MeetState} cur @param {Ev} ev */
function legsOff(c, meet, cur, ev) {
  const ran = cur.events.filter((e) => e !== ev && cur.done[e]?.time).map((e) => ({ ev: e, at: startOf(meet, c.tier, e) }));
  return tired(ran, startOf(meet, c.tier, ev), c.ath.a.end);
}
/** Scratch from a race this week, or go back in: before it is run. @param {TCareer} c @param {TrackMeet} meet @param {Ev} ev @param {boolean} on */
export function scratch(c, meet, ev, on) {
  const cur = meetInProgress(c, meet);
  if (cur ? !on || !!cur.done[ev] || !cur.events.includes(ev) : !entered(c, meet).some((x) => x.ev === ev)) return false;
  setOut(ensureTrack(c), weekKey(c), String(ev), on);
  if (cur) cur.events = cur.events.filter((x) => x !== ev);
  return true;
}

/** @param {TCareer} c @param {TrackMeet | null} [meet] @returns {MeetState | null} */
export function meetInProgress(c, meet = K.meetOf(K.current(c))) {
  const cur = c.track?.cur;
  const here = cur && meet && c.part === 'track' && cur.s === c.season && cur.wi === c.wi && cur.key === meet.key;
  return here ? cur : null;
}
/**
 * A good day gives the best high school runners less: one who runs 4:02 most springs isn't a 3:54 miler on the right
 * afternoon (ten have ever run 3:57.7). A bad day is as bad as anyone's. @param {TCareer} c @param {number} form
 */
const bestDay = (c, form) => (c.tier === 'hs' && form > 0 ? form * (1 - 0.7 * clamp((c.ath.a.end - 80) / 5, 0, 1)) : form);
/** @param {TCareer} c @param {TrackMeet} meet @returns {MeetState} */
export function beginMeet(c, meet) {
  const t = ensureTrack(c);
  const en = trackEntry(c, meet);
  const rng = new RNG(c.seed + c.season * 1013 + c.wi * 37 + 11);
  const relay = en.runs ? en.relay : null;
  t.cur = { s: c.season, wi: c.wi, key: meet.key, events: relay ? timetable(meet, c.tier, [...en.events, relay.key]).map((x) => x.ev) : en.events,
    from: en.runs ? en.from : null, why: en.why ?? null, unattached: en.runs && en.unattached, relay, done: {},
    dayForm: bestDay(c, dayFormRoll(rng, c.ath) + (c.ath.morale - 0.6) * 0.01) };
  return t.cur;
}
/** The next race you have at this meet, or null when you're done (or not racing). @param {TCareer} c @param {TrackMeet} meet */
export function nextEvent(c, meet) {
  const cur = meetInProgress(c, meet);
  if (!cur) return trackEntry(c, meet).events[0] ?? null;
  return cur.events.find((ev) => !cur.done[ev]) ?? null;
}

/** The team a rival races for (a pro from the US runs for a club). @param {TCareer} c @param {{ ath: Ath, team?: Team }} rv */
function rivalTeam(c, rv) {
  const team = rv.team;
  if (c.tier !== 'pro' || (team?.nation && team.nation !== 'USA')) return team;
  if (team?.id.startsWith('p') && team.id !== c.team.id) return team; // a US rival's club
  const clubs = PRO_CLUBS.map((x) => teamFromTuple(x, 'p')).filter((x) => x.id !== c.team.id);
  return clubs[hashStr(rv.ath.id) % clubs.length];
}
/**
 * A rival's best event from their ratings (no time trial): speed makes an 800 runner, a good
 * hurdler with an engine a steepler (indoors: the nearest indoor event).
 * @param {{ tier: Tier }} c @param {Ath} ath @returns {number}
 */
export function rivalEvent(c, ath, indoor = false) {
  if (indoor) {
    const m = evMeters(rivalEvent(c, ath));
    return /** @type {number[]} */ (I.indoorEvents(c)).reduce((a, b) => (Math.abs(evMeters(b) - m) < Math.abs(evMeters(a) - m) ? b : a));
  }
  const lean = (ath.a.spd + ath.a.kck) / 2 - ath.a.end;
  if (lean > 4) return 800;
  if (hurdling(ath) >= 64 && lean < -2) return c.tier === 'hs' ? SC2000 : SC3000;
  if (c.tier === 'hs') return lean > -5 ? 1600 : 3200;
  if (lean > -3) return 1500;
  return lean < -9 ? 10000 : 5000;
}
/**
 * The rivals at a meet, each with the event they run there (a team career sends these with the
 * runner, so every phone puts them in the same races).
 * @param {TCareer} c @param {TrackMeet} meet
 */
export function rivalsAtMeet(c, meet) {
  const evs = trackEntry(c, meet, { injured: false }).events.filter((ev) => !CR.isRelayKey(ev));
  return evs.flatMap((ev) => rivalsAt(c, meet, ev, evs).map((x) => ({ ...x, ev })));
}
/** Rivals turn up where they'd really race (see rivals.js), each in one of your events. @param {TCareer} c @param {TrackMeet} meet @param {Ev} ev @param {Ev[]} events */
function rivalsAt(c, meet, ev, events) {
  /** @type {{ ath: Ath, team: Team }[]} */
  const found = [];
  for (const rv of RV.attending(c, meet)) {
    const team = rivalTeam(c, rv);
    if (!team || team.id === c.team.id) continue;
    const best = runAs(rivalEvent(c, rv.ath, !!meet.indoor), meetEvents(meet, c.sex));
    if ((best !== null && events.includes(best) ? best : events[0]) === ev) found.push({ ath: rv.ath, team });
  }
  return found;
}

/** The race for one event at a meet. @param {TCareer} c @param {TrackMeet} meet @param {Ev | null} [ev0] */
export function buildTrackRace(c, meet, ev0) {
  const cur = meetInProgress(c, meet) ?? beginMeet(c, meet);
  const evs = cur.events.length ? cur.events : seasonEvents(c).slice(0, 1);
  const ev = ev0 ?? evs.find((e) => !cur.done[e]) ?? evs[0];
  const relay = cur.relay;
  if (CR.isRelayKey(ev) && relay?.key === ev) return buildRelay(c, meet, cur, relay);
  const runs = cur.events.includes(ev);
  const rng = new RNG(c.seed + c.season * 1009 + c.wi * 31 + 7 + Number(ev));
  const include = runs ? [mySide(c, meet, cur, ev)] : [];
  if (!runs) Object.assign(c, { raceForm: null, raceWhy: cur.why });
  for (const rv of rivalsAt(c, meet, ev, evs)) {
    const ex = include.find((x) => x.team.id === rv.team.id);
    if (ex) ex.athletes.push(rv.ath); else include.push({ team: rv.team, athletes: [rv.ath] });
  }
  const me = c.ath;
  const { entrants, teams } = trackField(c, meet, Number(ev), include, rng);
  return RV.tagRace(c, new Race({ course: venueCourse(meet), divKey: K.divFor(c.tier, c.sex), distance: Number(ev), entrants,
    teams, playerIds: runs ? [me.id] : [], ...easyFor(meet, Number(ev), [c.seed, c.season, c.wi], c.team.id), scoring: scoringFor(c.tier), meetName: meet.name, award: awardFor('c', c, meet, placedHere(c, meet)), forecast: trackForecastFor(c, meet, venueCourse(meet)), far: true }));
}
/** You, on your form (what you've raced already at the meet costs you, by the clock), for your team. @param {TCareer} c @param {TrackMeet} meet @param {MeetState} cur @param {Ev} ev @returns {Include} */
function mySide(c, meet, cur, ev) {
  const me = c.ath;
  const mine = { freshness: freshness(me) - legsOff(c, meet, cur, ev), dayForm: cur.dayForm };
  c.raceForm = { f: mine.freshness, fit: me.fitness, fat: me.fatigue };
  c.raceWhy = cur.unattached ? 'unattached' : null;
  return { team: cur.unattached ? UNATTACHED : c.team, athletes: [me], extra: { [me.id]: mine } };
}
/**
 * @typedef {K.Include} Include
 * @typedef {{ tier: Tier, sex: K.Sex, meet: TrackMeet, ev: number, include: Include[], myTeam: Team,
 *   region?: string, pool?: Team[] | null, prog?: ReturnType<typeof K.program>, strength?: Partial<Record<string, number>> | null, has?: import('./programs.js').Has }} FieldOpts
 */
/**
 * The same field from a career-like object (the team manager passes its program as one).
 * @param {{ tier: Tier, sex: K.Sex, team: Team, region?: string, prog?: string | null, col?: TCareer['col'] }} c
 * @param {TrackMeet} meet @param {number} ev @param {Include[]} include @param {RNG} rng
 */
export const trackField = (c, meet, ev, include, rng) => trackEntrants(rng, { tier: c.tier, sex: c.sex, meet, ev, include,
  myTeam: c.team, region: c.region, pool: meetTeams(meet, c.team.id), prog: c.tier === 'college' ? K.program(c) : null, ...(c.tier === 'college' && c.col ? { strength: K.colStr(/** @type {K.Career} */ (c)), has: K.colHas(/** @type {K.Career} */ (c)) } : {}) });
/**
 * The field for one event: `include` (the school's runners and the rivals) and the rest, picked
 * for the event. Team careers (teamCareer.js) build the same race on every phone from this.
 * @param {RNG} rng @param {FieldOpts} o
 */
export function trackEntrants(rng, { tier, sex, meet, ev, include, myTeam, region, pool = null, prog = null, strength = null, has = null }) {
  const have = include.reduce((s, x) => s + x.athletes.length, 0);
  const need = Math.max(2, fieldSize(meet, ev) - have);
  // a pool of runners, the best of it taken: a seeded section, or a final's qualifiers
  const nT = meet.teams ?? need, per = Math.max(1, Math.ceil((need * (meet.depth ?? 1)) / nT)), out = [myTeam.id, ...include.map((x) => x.team.id)];
  const col = tier === 'college' ? collegePool(meet, sex, prog, strength, has) : {};
  const f = makeField(rng, { divKey: K.divFor(tier, sex), nTeams: nT, perTeam: per, level: BASE_LEVEL[tier] + meet.lvl,
    clubs: !!meet.clubs, avoid: include.flatMap((x) => x.athletes), event: ev,
    // only a few clubs: a rival's club still fields others
    exclude: meet.clubs ? [myTeam.id] : out,
    ...(tier === 'hs' && meet.local ? { region, pool } : {}), ...col, ...(col.only && prog ? guests(col.only, { out, per, need, prog, sex }) : {}) });
  // the event's specialists: speed for an 800, hurdling for a steeple
  const picked = pickSpecialists(f.entrants, ev, rng, need, tier);
  const real = tier === 'hs' ? realFront(meet, sex === 'F' ? 'hsG' : 'hsB', evMeters(ev)) : null;
  const front = tier === 'pro' && meet.big ? meetFront(meet.course, K.divFor(tier, sex), ev) : null; // (the summer's meets abroad and New York's)
  if (real) setFront(picked, ev, real.win, real.eighth, new RNG(hashStr(picked.map((e) => e.ath.last).join(','))));
  else if (front != null) setMeet(picked, ev, front, tier, new RNG(hashStr(picked.map((e) => e.ath.last).join(','))));
  else liftFront(picked, tier, meet.lvl);
  /** @type {import('../sim/types.js').Entrant[]} */
  const entrants = [];
  /** @type {Record<string, Team>} */
  const teams = {};
  for (const inc of include) {
    teams[inc.team.id] = inc.team;
    for (const ath of inc.athletes) entrants.push({ ath, teamId: inc.team.id, ...inc.extra?.[ath.id] });
  }
  for (const e of picked) { teams[e.teamId] = f.teams[e.teamId]; entrants.push(e); }
  return { entrants, teams };
}
/** the most a school brings to an event at a conference meet too small to fill it by itself */
const AT_CONF = 4;
/**
 * A conference of a few schools: four a school in each event, and the rest of the field from its region. They run as guests, and only the
 * conference's own are placed (confPlace). @param {string[]} only the conference's @param {{ out: string[], per: number, need: number, prog: import('./programs.js').Program, sex: K.Sex }} o
 */
function guests(only, { out, per, need, prog, sex }) {
  const own = only.filter((id) => !out.includes(id)).length;
  if (own * per >= need) return {};
  const each = Math.max(per, AT_CONF);
  return { only: null, prefer: only, near: programsFor(sex, divOf(prog)).filter((p) => p.region === prog.region).map((p) => p.id), perTeam: each, nTeams: own + Math.max(0, Math.ceil((need - own * each) / each)) };
}
/** The schools whose runners are placed at a conference's meet, or null: everyone is. @param {{ pool?: string }} meet @param {K.Sex} sex @param {import('./programs.js').Program | null | undefined} prog @param {import('./programs.js').Has} [has] */
export const placedAt = (meet, sex, prog, has = null) => (prog && meet.pool === 'conf' ? confIn(prog, sex, has) : null);
/** Where someone came among those a conference places. @param {{ results(): { place: number, r: { teamId: string } }[] }} race @param {string[] | null} ids @param {number} place */
export function confPlace(race, ids, place) {
  return ids ? 1 + race.results().filter((x) => x.place < place && ids.includes(x.r.teamId)).length : place;
}
/**
 * College meets draw on the conference, the region or the best.
 * @param {TrackMeet} meet @param {K.Sex} sex @param {FieldOpts['prog']} prog @param {FieldOpts['strength']} strength
 * @param {import('./programs.js').Has} [has]
 */
function collegePool(meet, sex, prog, strength, has = null) {
  const div = divOf(prog);
  /** @type {Pick<import('./fields.js').FieldOpts, 'strength' | 'only' | 'prefer' | 'best' | 'div' | 'cols' | 'among'>} */
  const o = { ...drawOn(sex, div, has, meet.pool === 'conf' ? null : undefined), ...(strength ? { strength } : {}) };
  if (prog && meet.pool === 'conf') o.only = confIn(prog, sex, has);
  if (prog && meet.pool === 'region') o.prefer = programsFor(sex, div).filter((p) => ncaaRegion(p.region) === ncaaRegion(prog.region)).map((p) => p.id);
  if (prog && meet.pool === 'home') o.prefer = programsFor(sex, div).filter((p) => p.region === prog.region).map((p) => p.id);
  if (meet.pool === 'best') o.best = !!o.strength;
  return o;
}

/**
 * The schools in a college relay: your division's, your conference's first at its own meet (Ole Miss won a Division II
 * conference's, and Duke its championship). As many as before; a lower division's are slower.
 * @param {TrackMeet} meet @param {K.Sex} sex @param {import('./programs.js').Program | null} prog @param {import('./programs.js').Has} [has]
 * @returns {Partial<import('./fields.js').FieldOpts>}
 */
export const relayPool = (meet, sex, prog, has = null) => ({ ...drawOn(sex, divOf(prog), has), ...(prog && meet.pool === 'conf' ? { prefer: confIn(prog, sex, has) } : {}) });
/**
 * Your school's relay: you on your leg, with what your races before it at the meet took out of you, on your
 * form, hurt or not.
 * @param {TCareer} c @param {TrackMeet} meet @param {MeetState} cur @param {RelayPick} relay
 */
function buildRelay(c, meet, cur, relay) {
  const h = K.hurtPenalty(c);
  const f = freshness(c.ath) - legsOff(c, meet, cur, relay.key);
  c.raceForm = { f, fit: c.ath.fitness, fat: c.ath.fatigue };
  c.raceHurt = h ? { pen: h.pen, why: h.why, s: c.season, wi: c.wi } : null;
  c.raceWhy = null;
  return CR.buildCareerRelay(c, meet, relay, { course: venueCourse(meet), forecast: trackForecastFor(c, meet, venueCourse(meet)), divKey: K.divFor(c.tier, c.sex),
    pool: c.tier === 'college' ? relayPool(meet, c.sex, K.program(c)) : null,
    seed: c.seed + c.season * 1019 + c.wi * 29 + 13, form: f + cur.dayForm - (h?.pen ?? 0) });
}

// --- records -------------------------------------------------------------------------------
/** @param {TCareer} c @param {Ev} ev */
export function seasonBest(c, ev, s = c.season, { before = Infinity, indoor = I.isIndoor(c) } = {}) {
  /** @type {HistEntry | null} */
  let best = null;
  for (const [i, h] of c.history.entries()) {
    if (i >= before || !h.track || !!h.indoor !== indoor || h.event !== ev || h.s !== s || !h.time) continue;
    if (!best?.time || h.time < best.time) best = h;
  }
  return best;
}
/** @param {Record<'end'|'spd'|'kck'|'iq'|'con', number>} a */
export const trackRating = (a) => 0.55 * a.end + 0.2 * a.spd + 0.15 * a.kck + 0.06 * a.iq + 0.04 * a.con;

/** @type {Partial<Record<string, string>>} */
const WHY_LINE = { injured: 'Injured.', resting: 'Rested a niggle.', redshirt: 'Redshirting.', dnq: 'Not qualified.',
  notinvited: 'Not invited.', none: 'This meet doesn\'t hold your event.', scratched: 'You scratched.', notset: 'Not entered. The week was set without you.' };

/** The history row's common fields. @param {TCareer} c @param {TrackMeet} meet */
const rowBase = (c, meet) => ({ s: c.season, tier: c.tier, year: c.year, week: K.current(c)?.week ?? 0, meet: meet.name,
  key: meet.key, course: meet.course, venue: venueName(meet), track: /** @type {const} */ (true),
  ...(meet.indoor ? { indoor: /** @type {const} */ (true) } : {}) });
/** @typedef {{ lines: string[], ev: Ev, pr?: boolean, sb?: boolean, form?: { f: number, label: string, sec: number },
 *   relay?: boolean }} TrackOutcome */

/**
 * Records your race in one event: PR or season best, form, morale, rivals, trophies.
 * @param {TCareer} c @param {Race} race @param {TrackMeet} meet @param {Ev | null} [ev0] @returns {TrackOutcome}
 */
export function recordTrackRace(c, race, meet, ev0) {
  const t = ensureTrack(c);
  const cur = meetInProgress(c, meet) ?? beginMeet(c, meet);
  if (race instanceof RelayRace) return recordRelay(c, race, meet, cur);
  const ev = Number(ev0 ?? race.ev ?? race.D);
  const P = race.runners.find((r) => r.ath.id === 'me');
  const res = race.results();
  /** @type {K.TrackResult} */
  const entry = { ...rowBase(c, meet), dist: Math.round(evMeters(ev)), event: ev, of: res.length, win: res[0]?.r.time ?? null,
    teamPlace: null, teams: 0 };
  /** @type {TrackOutcome} */
  const result = { lines: [], ev };
  if (P?.time) raced(c, { race, meet, ev, P: { place: P.place, time: P.time, r: P }, entry, out: result, t, cur });
  else Object.assign(entry, { place: null, why: cur.why ?? 'injured' });
  c.history.push(entry); noteFinish(c, race, meet.key);
  cur.done[ev] = { place: entry.place ?? null, time: entry.time ?? null, of: res.length, pr: !!entry.pr };
  K.saveCareer(c);
  return result;
}
/**
 * @param {TCareer} c
 * @param {{ race: Race, meet: TrackMeet, ev: number, P: { place: number, time: number, r: import('../sim/types.js').Runner },
 *   entry: K.TrackResult, out: TrackOutcome, t: TrackState, cur: MeetState }} o
 */
function raced(c, { race, meet, ev, P, entry, out: o, t, cur }) {
  Object.assign(entry, { place: P.place, time: P.time, rating: ratingOf(race, P.r) }); // performance rating (sim/rating.js)
  if (cur.unattached) entry.unattached = true;
  const at = cur.unattached ? P.place : confPlace(race, placedHere(c, meet), P.place);
  if (at !== P.place) { entry.cp = at; o.lines.push(`${ordinal(at)} of the ${confName(c)} runners. The others were guests, and don't score.`); }
  const off = legsOff(c, meet, cur, ev);
  if (off) entry.double = true;
  if (off >= 0.002) o.lines.push(`Racing earlier in the meet cost you ${(off * 100).toFixed(1)}%.`);
  prOrSb(c, { ev, time: P.time, meet, entry, out: o, prev: t.prs[ev] });
  o.lines.push(...ratingLines(c, entry));
  if (c.raceForm) formLine(c, race.D, `${meet.name} ${eventName(ev)}`, entry, o);
  applyTrackRaceEffects(c.ath, race, ev, P.place);
  o.lines.push(...RV.afterRace(c, race, meet, ev), ...coachSaw(c, race, meet)); // rivals and the head-to-head; a college coach who came
  trackTrophy(c, meet, ev, at);
  const tone = P.place <= 3 || entry.pr ? 'good' : '';
  K.note(c, `${meet.name}, ${eventName(ev)}: ${ordinal(P.place)} of ${entry.of} in ${fmtMark(P.time)}${entry.pr ? ' (PR)' : ''}.`, tone);
}
/**
 * Post-race morale, race IQ, fatigue and steeplechase hurdling updates, shared by career and team manager.
 * @param {Ath & { morale: number, fatigue: number, pot: number }} a @param {Race} race @param {number} ev @param {number} place
 */
export function applyTrackRaceEffects(a, race, ev, place) {
  const mine = trackRating(a.a);
  const exp = 1 + race.runners.filter((r) => r.ath.id !== a.id && trackRating(r.ath.a) > mine && !isTempo(race, r)).length;
  a.morale = clamp(a.morale + clamp((exp - place) / Math.max(4, exp), -0.6, 0.6) * 0.15, 0.1, 1);
  a.a.iq = clamp(a.a.iq + 0.2 * clamp((a.pot + 4 - a.a.iq) / 25, 0, 1), 1, 99);
  a.fatigue = clamp(a.fatigue + 0.08, 0, 1.6);
  if (isSteeple(ev)) { const h = hurdling(a); a.hrd = Math.round(clamp(h + 2 * (1 - h / 100), 1, 95) * 10) / 10; }
}
/**
 * @param {TCareer} c
 * @param {{ ev: number, time: number, meet: TrackMeet, entry: K.TrackResult, prev: PR | undefined,
 *   out: TrackOutcome }} o
 */
function prOrSb(c, { ev, time, meet, entry, prev, out: o }) {
  const sb = seasonBest(c, ev);
  if (!prev || time < prev.time) {
    ensureTrack(c).prs[ev] = { time, s: c.season, tier: c.tier, year: c.year, meet: meet.name, venue: venueName(meet) };
    entry.pr = o.pr = true;
    o.lines.push(prev ? `PR in the ${eventIn(ev)}, ${fmtMark(time)}, by ${gapS(prev.time - time, 2)}.`
      : `PR in the ${eventIn(ev)}, ${fmtMark(time)}, your first.`);
    return;
  }
  if (sb?.time && time >= sb.time) return;
  entry.sb = o.sb = true;
  if (sb) o.lines.push(`Season best in the ${eventIn(ev)}, ${fmtMark(time)}.`);
}
/**
 * Race-day form and what it was worth.
 * @param {TCareer} c @param {number} D @param {string} what @param {K.TrackResult} entry @param {TrackOutcome} o
 */
function formLine(c, D, what, entry, o) {
  const rf = /** @type {NonNullable<TCareer['raceForm']>} */ (c.raceForm);
  const f = rf.f, L = formLabel(f), sec = K.formSeconds(f, D, c.sex, c.tier);
  entry.form = +f.toFixed(4);
  o.form = { f, label: L.label, sec };
  o.lines.push(`Race-day form: ${signPct(f)} (${L.label}), worth ${sec ? `about ${Math.abs(sec)} s ${sec > 0 ? 'in your favor' : 'against you'}` : 'less than a second'}.`);
  c.lastRaceForm = { ...rf, s: c.season, w: K.current(c)?.week ?? 0, meet: what, t: 1 };
}
/** @param {TCareer} c @param {TrackMeet} meet */
const placedHere = (c, meet) => (c.tier === 'college' ? placedAt(meet, c.sex, K.program(c), hasOf(c)) : null);
/** @param {TCareer} c */
const hasOf = (c) => seasonHas(/** @type {Parameters<typeof seasonHas>[0]} */ (/** @type {unknown} */ (c)));
/** @param {TCareer} c */
const confName = (c) => { const p = K.program(c); return p ? confAt(p, c.sex).short : ''; };
/** Whose champion you are: a Division III title is a Division III title. @param {TCareer} c @param {TrackMeet} meet */
export function champOf(c, meet) {
  const p = meet.champ === 'NCAA' ? K.program(c) : null;
  return p ? divName('NCAA ', divOf(p)).trim() : meet.champ;
}
/** @param {TCareer} c @param {TrackMeet} meet @param {number} ev @param {number} place */
function trackTrophy(c, meet, ev, place) {
  const base = { s: c.season, tier: c.tier, track: true, title: meet.name };
  if (meet.champ && place <= 3) {
    c.trophies.push({ ...base, place, label: place === 1 ? `${champOf(c, meet)} champion, ${I.isIndoor(c) ? 'indoor ' : ''}${eventIn(ev)}`
      : `${ordinal(place)} in the ${eventIn(ev)}, ${meet.name}` });
  } else if ((meet.key === 'tncaa' || meet.key === 'incaa') && place <= 8) {
    c.trophies.push({ ...base, place: 4, label: `All-American, ${eventName(ev)}` });
  }
  if (place === 1 && meet.champ) K.note(c, `${champOf(c, meet)} champion in the ${eventIn(ev)}.`, 'good');
}

/**
 * A relay: the team's place and time and your split go in the history (and the season summary),
 * not in your PRs, season bests or qualifying.
 * @param {TCareer} c @param {RelayRace} race @param {TrackMeet} meet @param {MeetState} cur @returns {TrackOutcome}
 */
function recordRelay(c, race, meet, cur) {
  const pick = cur.relay;
  if (!pick) throw new Error('a relay at a meet without one');
  const key = pick.key;
  const rr = CR.relayRecord(c, race, pick);
  /** @type {K.TrackResult} */
  const entry = { ...rowBase(c, meet), dist: rr.legDist ?? 0, event: key, relay: key, leg: pick.leg, of: rr.of ?? race.runners.length,
    win: rr.win ?? null, teamPlace: null, teams: 0, place: rr.place ?? null, time: rr.time ?? null, split: rr.split ?? null };
  if (!rr.place) Object.assign(entry, { why: 'injured' });
  else {
    c.ath.fatigue = clamp(c.ath.fatigue + 0.04, 0, 1.6);
    const at = confPlace(race, placedHere(c, meet), rr.place);
    if (at !== rr.place) { entry.cp = at; rr.lines.push(`${ordinal(at)} of the ${confName(c)} teams. The others were guests, and don't score.`); }
    if (meet.champ && at <= 3) {
      c.trophies.push({ s: c.season, tier: c.tier, track: true, title: meet.name, place: at,
        label: at === 1 ? `${champOf(c, meet)} champions, ${eventIn(key)}` : `${ordinal(at)} in the ${eventIn(key)}, ${meet.name}` });
    }
    K.note(c, `${meet.name}, ${CR.relayShort(key)}: ${c.team.name} ${ordinal(rr.place)} of ${rr.of} in ${fmtMark(rr.time)}. `
      + `Your leg: ${fmtMark(rr.split)}.`, rr.place <= 3 ? 'good' : '');
  }
  c.history.push(entry);
  cur.done[key] = { place: entry.place ?? null, time: entry.time ?? null, of: entry.of, relay: true };
  K.saveCareer(c);
  return { lines: rr.lines, ev: key, relay: true };
}

/**
 * NCAA: the First Round takes the top 48 on each region's list, which a season best under the
 * standard gets you onto. Roughly where a time sits on it (each 1.2% slower is ~2.7 times further down).
 * @param {number} time @param {number} std
 */
const listRank = (time, std, n = 48) => clamp(Math.round(n * Math.exp((time - std) / (std * 0.012))), 1, 999);
/** @param {TCareer} c */
const LIST = (c) => (I.isIndoor(c) ? { S: I.INDOOR_STANDARDS.ncaa, key: 'ilist', n: 16, name: listName(c, true) }
  : { S: STANDARDS.ncaa, key: 'tlist', n: 48, name: listName(c, false) });
/** The list a season best gets you onto, as your division calls it. @param {TCareer} c @param {boolean} indoor */
export function listName(c, indoor) {
  const div = divOf(K.program(c));
  return indoor ? divName('NCAA Indoor', div) : div === 'D1' ? 'First Round' : 'Qualifier';
}
/** Each event's season best against the list's standard. @param {TCareer} c @param {ReturnType<typeof LIST>} L */
function listRows(c, L) {
  const S = /** @type {Partial<Record<string, Partial<Record<number, number>>>>} */ (L.S)[K.divFor(c.tier, c.sex)], ease = easeOf(c);
  return eventsFor(c).map((ev) => {
    const sb = seasonBest(c, ev)?.time ?? null, std = S?.[ev] ? +(Number(S[ev]) * ease).toFixed(2) : undefined;
    return { ev, sb, std, on: !!(sb && std && sb <= std), rank: sb && std ? listRank(sb, std, L.n) : null };
  });
}
/** @param {TCareer} c */
function updateList(c) {
  const L = LIST(c), lines = [];
  let any = false;
  for (const { ev, on, rank } of listRows(c, L)) {
    if (on && !c.qual[`${L.key}:${ev}`]) {
      lines.push(`Under the ${L.name} standard in the ${eventIn(ev)}, about ${ordinal(rank ?? 0)} on the list. Top ${L.n} go.`);
    }
    c.qual[`${L.key}:${ev}`] = on;
    any ||= on;
  }
  c.qual[L.key] = any;
  return lines;
}
/** How far a list goes once those who don't enter are off it: the last place that got in. @param {TCareer} c @param {number} ev @param {import('./scratches.js').Save} [save] a team's runners go by the team's */
export const listEnds = (c, ev, save = /** @type {import('./scratches.js').Save} */ (c)) => { const L = LIST(c); return L.n + (c.mp ? 0 : notEntered(save, L.key, ev, L.n)); };
/** The list is closed: a few on it don't enter, and the next ones get in. @param {TCareer} c @returns {string[]} */
function listScratches(c) {
  const L = LIST(c), lines = [], mine = seasonEvents(c);
  for (const { ev, on, rank } of listRows(c, L)) {
    const end = listEnds(c, ev);
    if (on || !rank || end === L.n || !mine.includes(ev)) continue;
    if (rank <= end) {
      c.qual[`${L.key}:${ev}`] = c.qual[L.key] = true;
      lines.push(`You were ${ordinal(rank)} on the ${L.name} list in the ${eventIn(ev)}. ${end - L.n > 1 ? `${end - L.n} on it` : 'One on it'} scratched, so you're in.`);
    } else if (rank <= end + L.n / 2) lines.push(`The ${L.name} list in the ${eventIn(ev)} went to ${ordinal(end)} after scratches. You were ${ordinal(rank)}.`);
  }
  return lines;
}
/** @param {TCareer} c */
export const listStatus = (c) => (c.tier === 'college' ? listRows(c, LIST(c)) : []);

/**
 * The time that gets you to nationals and your best this season, in a line: a college runner's in each race week until they're on the list, a high
 * schooler's at State, where it counts; and once more in the week after the last chance, with how close it was. '' when there is nothing to say.
 * @param {TCareer} c @param {TrackMeet | null} meet this week's, if you race in it
 */
export function needLine(c, meet) {
  if (c.part === 'track' && c.tier === 'pro' && !I.isIndoor(c)) return needTime(c);
  if (c.part !== 'track' || c.tier === 'pro' || c.ath.injury > 0) return '';
  const L = c.tier === 'college' ? LIST(c) : null, ind = I.isIndoor(c), key = L ? (ind ? 'iconf' : 'tconf') : ind ? 'istate' : 'tstate';
  const at = c.sched.findIndex((x) => x.type === 'meet' && x.meet.key === key), end = c.sched[at], over = c.wi === at + 1;
  if (end?.type !== 'meet' || c.wi > at + 1 || (!meet && !over) || (!L && c.wi < at) || c.qual[L?.key ?? key]) return '';
  if (over && c.sched[c.wi].type === 'meet' && meet) return '';
  const to = c.sched.find((x) => x.type === 'meet' && x.meet.needs === key), name = L ? L.name : to?.type === 'meet' ? to.meet.name : '';
  const S = (ind ? I.INDOOR_STANDARDS : STANDARDS).nats[K.divFor(c.tier, c.sex)], list = L ? listRows(c, L) : [];
  const rows = (L ? seasonEvents(c) : runsAt(end.meet, seasonEvents(c), c.sex, c).run).flatMap((ev) => {
    const std = L ? list.find((x) => x.ev === ev)?.std : S?.[ev];
    return std ? [{ ev, std, sb: seasonBest(c, ev)?.time ?? null }] : [];
  });
  if (!rows.length || !name) return '';
  const what = (/** @type {number} */ ev) => (rows.length > 1 ? `${eventName(ev)} ` : ''), the = L && !ind ? 'the ' : '';
  if (over) return `${the ? 'The ' : ''}${name} took ${rows.map((x) => `${what(x.ev)}${fmtMark(x.std)}${x.sb ? `, and your best was ${fmtMark(x.sb)}` : ''}`).join('; ')}.`;
  const best = rows.map((x) => `${what(x.ev)}under ${fmtMark(x.std)}, ${x.sb ? `your best is ${fmtMark(x.sb)}` : 'no time yet'}`).join('; ');
  return `${c.wi === at && L ? 'Last chance for' : 'For'} ${the}${name}: ${L ? '' : `top ${end.meet.qualify?.top ?? 3}, or `}${best}.`;
}

/** After the last race of a meet: qualifying, the meet summary, the diary. @param {TCareer} c @param {TrackMeet} meet */
export function finishTrackMeet(c, meet) {
  const t = ensureTrack(c);
  const cur = meetInProgress(c, meet) ?? beginMeet(c, meet);
  /** @type {{ lines: string[] }} */
  const out = { lines: [] };
  if (!cur.events.length) {
    const mine = seasonEvents(c, t), ev0 = runsAt(meet, mine, c.sex, c).run[0] ?? mine[0]; // as this meet holds it (Zurich has no 10,000)
    c.history.push({ ...rowBase(c, meet), dist: ev0, event: ev0, place: null, why: cur.why ?? 'injured', of: 0 });
    out.lines.push(WHY_LINE[cur.why ?? 'injured'] ?? 'Injured.');
  }
  if (meet.qualify) out.lines.push(...qualify(c, meet, meet.qualify, cur));
  if (c.tier === 'college' && !['tregional', 'tncaa', 'incaa'].includes(meet.key)) {
    out.lines.push(...updateList(c));
    if (meet.key === (I.isIndoor(c) ? 'iconf' : 'tconf')) out.lines.push(...listScratches(c));
    if (meet.key === 'tconf' && !c.qual.tlist) out.lines.push(`You didn't get under the ${listName(c, false)} standard, so your season is over.`);
    if (meet.key === 'iconf' && !c.qual.ilist) out.lines.push(`You didn't get under the ${listName(c, true)} standard, so your season is over.`);
  }
  c.results[`${c.season}:${meet.key}`] = meetResult(c, meet, cur);
  const into = setSummer(c, c.wi + 1);
  if (into) { out.lines.push(into); K.note(c, into, 'good'); }
  t.cur = null;
  if (!c.mp && c.season >= (c.allEv ?? 1)) { const r = teamAt(c, meet, c.history.flatMap((h) => (h.s === c.season && h.key === meet.key && h.track && !h.relay && h.place ? [h.cp ?? h.place] : [])), 'dist'); if (r) out.lines.push(r.line.t); }
  K.saveCareer(c);
  return out;
}
/**
 * The meet's line on the schedule (and what college coaches read).
 * @param {TCareer} c @param {TrackMeet} meet @param {MeetState} cur @returns {K.MeetResult}
 */
function meetResult(c, meet, cur) {
  const raced = cur.events.filter((ev) => !CR.isRelayKey(ev)).map((ev) => ({ ev, ...cur.done[ev] }));
  const best = raced.filter((x) => x.place).sort((a, b) => (a.place ?? 0) - (b.place ?? 0)).at(0);
  const row = best ? c.history.filter((h) => h.track && h.s === c.season && h.key === meet.key && h.event === best.ev).pop() : null;
  if (row?.track) return { ...row, events: cur.events.map((ev) => ({ ev, ...cur.done[ev] })) };
  return { s: c.season, tier: c.tier, year: c.year, week: K.current(c)?.week ?? 0, meet: meet.name, key: meet.key, track: true,
    place: null, why: cur.why ?? 'injured', events: /** @type {[]} */ ([]) };
}
/**
 * Qualifying counts for the event you chose: a 5000 runner who ran the 3200 at state runs the
 * 5000 at nationals.
 * @param {TCareer} c @param {TrackMeet} meet @param {Qualify} q @param {MeetState} cur
 */
function qualify(c, meet, q, cur) {
  const lines = [];
  let any = false;
  const next = c.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key);
  /** @type {Partial<Record<string, Partial<Record<string, Partial<Record<number, number>>>>>>} */
  const all = meet.indoor ? I.INDOOR_STANDARDS : STANDARDS;
  const stds = all[q.std ?? '']?.[K.divFor(c.tier, c.sex)] ?? {};
  // (a state that goes by the season's best takes one from a meet you missed, too)
  const evs = q.best && !cur.events.length ? runsAt(meet, seasonEvents(c), c.sex, c).run : cur.events.filter((x) => !CR.isRelayKey(x)).map(Number);
  for (const ev of evs) {
    const ran = cur.done[ev], sb = q.best ? seasonBest(c, ev)?.time : null;
    const d = sb && sb < (ran?.time ?? Infinity) ? { ...ran, time: sb } : ran;
    const by = qualifiedBy(d, q, ev, stds[ev]), how = by ?? (!c.mp && movesUp(c, meet, q, ev, d) ? 'scratch' : null);
    for (const ch of new Set([ev, ...cur.from?.[ev] ?? []])) Object.assign(c.qual, { [`${meet.key}:${ch}`]: !!how, [`${meet.key}:${ch}How`]: how });
    any ||= !!how;
    if (!d?.place) {
      if (how && next?.type === 'meet') lines.push(`Your ${eventName(ev)} this season gets you to the ${next.meet.name}.`);
      continue;
    }
    const head = `${ordinal(d.place)} in the ${eventIn(ev)}`;
    if (how === 'scratch') lines.push(`${head}. ${scratchText(outOf(c, meet.key, ev))}, so you're ${next?.type === 'meet' ? `through to the ${next.meet.name}` : 'in'}.`);
    if (next?.type === 'meet' && how !== 'scratch') lines.push(meet.st && !q.std ? stateLine(meet, how, head, next.meet.name, ev) : throughLine(meet, q, how, head, next.meet.name));
    else if (how) lines.push(...nationalTeam(c, meet, ev));
    if (!how && !c.mp && alternate(q, ev, d.place)) lines.push('You were the first alternate, but nobody scratched.');
  }
  c.qual[meet.key] = any;
  if (meet.st && !any && !q.std && meet.key !== 'tstate') c.qual[`${meet.key}Miss`] = `You didn't make State. ${lines.length ? `At the ${meet.name}: ${lines.join(' ')}` : `You didn't run the ${meet.name}.`}`;
  return lines;
}
/** @param {number} n */
const scratchText = (n) => (n > 1 ? `${n} runners ahead of you scratched` : 'A runner ahead of you scratched');
/** Does a place and time at a meet get anyone to the next one? @param {TrackMeet} meet @param {import('../sim/types.js').DivKey} div @param {number} ev @param {{ place: number, time: number }} d */
export function getsThrough(meet, div, ev, d) {
  /** @type {Partial<Record<string, Partial<Record<string, Partial<Record<number, number>>>>>>} */
  const all = meet.indoor ? I.INDOOR_STANDARDS : STANDARDS, q = meet.qualify;
  return !!q && !!qualifiedBy(d, q, ev, all[q.std ?? '']?.[div]?.[ev]);
}
/** @param {{ place?: number | null, time?: number | null } | undefined} d @param {Qualify} q @param {number} ev @param {number | undefined} std @returns {'place' | 'time' | null} */
export function qualifiedBy(d, q, ev, std) {
  const top = (typeof q.top === 'object' ? q.top[ev] : q.top) ?? 3;
  const t = q.times ? q.times[ev] : std, min = q.min?.[ev];
  if (d?.place && d.place <= top && (!min || (d.time && d.time <= min))) return 'place';
  if (q.next && (d?.place ?? 99) > top + q.next) return null; // (the time lets in only the next to finish)
  return d?.time && t && d.time <= t ? 'time' : null;
}
/** How a real state's round went for you: through, on time, or not and what it took. @param {TrackMeet} meet @param {'place'|'time'|null} how @param {string} head @param {string} next @param {number} ev */
function stateLine(meet, how, head, next, ev) {
  if (how === 'place') return `${head}, through to the ${next}.`;
  return how ? `${head}. Your time gets you to the ${next}.` : `${head}. Not enough for the ${next}. ${wayLine(meet, ev)}`.trim();
}
/** @param {TrackMeet} meet @param {Qualify} q @param {'place'|'time'|null} how @param {string} head @param {string} next */
function throughLine(meet, q, how, head, next) {
  switch (how) {
    case 'place': return `${head}, through to the ${next}.`;
    case 'time': {
      /** @type {Partial<Record<string, string>>} */
      const labels = meet.indoor ? I.INDOOR_STD_LABEL : STD_LABEL;
      return `${head}, but under the ${labels[q.std ?? '']} standard. Through to the ${next}.`;
    }
    case null: return `${head}. Not enough for the ${next}.`;
  }
}
/** The US championships, outdoors or for the World Indoors. @param {TCareer} c @param {TrackMeet} meet @param {number} ev */
function nationalTeam(c, meet, ev) {
  /** @type {Partial<Record<string, string>>} */
  const TEAMS = { tusa: 'US team', iusa: 'US team for the World Indoors' };
  const what = TEAMS[meet.key];
  if (!what) return [];
  const e = eventIn(ev);
  c.trophies.push({ s: c.season, tier: c.tier, track: true, title: meet.name, place: 1, label: `${what}, ${e}` });
  K.note(c, `You made the ${what} in the ${e}.`, 'good');
  return [`You made the ${what} in the ${e}.`];
}

/** Races (simulates) every event you have at this meet and closes it out. @param {TCareer} c @param {TrackMeet} meet */
export function simMeet(c, meet, dt = 0.4) {
  if (!meetInProgress(c, meet)) beginMeet(c, meet);
  const lines = [];
  for (let ev = nextEvent(c, meet); ev != null; ev = nextEvent(c, meet)) {
    const r = buildTrackRace(c, meet, ev);
    if (r.player?.ctrl) r.player.ctrl.auto = true;
    r.simulateToEnd(dt);
    lines.push(...recordTrackRace(c, r, meet, ev).lines);
  }
  lines.push(...finishTrackMeet(c, meet).lines);
  return lines;
}

// --- summaries for the UI and recruiting ------------------------------------------------------
/** One row per event you've raced (or chosen): PR, this season's best and how many races. @param {TCareer} c */
export function records(c) {
  const t = ensureTrack(c);
  const evs = new Set([...Object.keys(t.prs).map(Number), ...(c.part === 'track' ? seasonEvents(c, t) : [])]);
  return [...evs].sort((a, b) => a - b).map((ev) => ({ ev, pr: t.prs[ev] ?? null, sb: seasonBest(c, ev)?.time ?? null,
    n: c.history.filter((h) => h.track && h.event === ev && h.time).length }));
}
/** @param {TCareer} c */
export const trackHistory = (c) => c.history.flatMap((h) => (h.track ? [h] : []));
