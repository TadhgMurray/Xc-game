// Career mode: the spring track season. After each cross country season and a winter
// break comes an outdoor track season: early invitationals, the big meets in real stadiums
// (Arcadia, the Penn, Texas, Mt. SAC and Drake Relays, Payton Jordan), conference, then the
// championship path (high school: sectional, state, outdoor nationals; college: conference,
// the NCAA First Round, the NCAA championships at Hayward; pros: Payton Jordan, the Diamond
// League and the NYC Grand Prix, the US championships, and the final in Zurich).
// You pick one event or a double; personal records and season bests are kept per event.
// Each meet holds the events it really holds (the 2000 m steeple and the 5000 only at high
// school nationals, the Bowerman Mile at the Pre and the Dream Mile at Bislett); where your
// event isn't on the programme you run the nearest one (a 1600 runner runs the mile).

import { RNG, clamp, fmtTime, ordinal, hashStr } from '../util.js';
import { dayFormRoll, fullName } from '../sim/athlete.js';
import { courseById, TRACK_EVENTS, eventName } from '../data/courses.js';
import { PRO_CLUBS } from '../data/names.js';
import { Race } from '../sim/race.js';
import { runAs, isSteeple, evMetres, MILE, TWO_MILE, SC2000, SC3000 } from '../data/events.js';
import { eventFit, specialize, hurdling } from '../sim/trackEvents.js';
import { makeField, BASE_LEVEL, scoringFor, teamPool, teamFromTuple } from './fields.js';
import { PROGRAMS, programsFor, confMembers, conferenceOf } from './programs.js';
import { freshness, formLabel } from './training.js';
import * as K from './career.js';
import { ratingOf, ratingLines } from './bests.js';
import * as I from './indoor.js';
import { localIndoor } from '../data/indoor.js';
import * as CR from './careerRelay.js';
import * as RV from './rivals.js';

export { eventName };
export const fmtMark = (t) => fmtTime(t, 2);

// a 400 m oval near home: local meets run on the nearest stadium's layout, renamed
// (high school regions and NCAA regions both appear here)
const HOME_TRACK = { West: 'hilmer', Mountain: 'hilmer', Northwest: 'hayward', Northeast: 'franklinfield', 'Mid-Atlantic': 'franklinfield', South: 'myers', 'South Central': 'myers', Southeast: 'myers' };
const homeTrack = (region) => HOME_TRACK[region] || 'drake';
const HS_BIG = { West: ['hilmer', 'Mt. SAC Relays'], Northwest: ['hayward', 'Hayward Field Invitational'], Midwest: ['drake', 'Drake Relays'], Northeast: ['franklinfield', 'Penn Relays'] };
// College relays: early in the season the western schools go to Mt. SAC and the rest to
// Austin; on the last weekend of April the East goes to the Penn Relays and the rest to
// Drake (the two are run on the same weekend).
const COL_EARLY = (r) => (['West', 'Mountain', 'Northwest'].includes(r) ? ['hilmer', 'Mt. SAC Relays'] : ['myers', 'Texas Relays']);
const COL_LATE = (r) => (['Northeast', 'Mid-Atlantic', 'Southeast', 'South'].includes(r) ? ['franklinfield', 'Penn Relays', 'tpenn'] : ['drake', 'Drake Relays', 'tdrake']);
// Iowa's state meet is at Drake, Oregon's at Hayward, and the Southern California finals at
// Mt. SAC. The Northeast's has no one stadium, so it is the state university's track.
const HS_STATE = { West: 'hilmer', Northwest: 'hayward', Midwest: 'drake' };
// The NCAA outdoor First Round is split East and West (the Big 12, Mountain and Pacific
// schools go West; the Big Ten, SEC, ACC, Big East and the Ivies go East).
const WEST = ['West', 'Mountain', 'South Central', 'Northwest'];
export const ncaaRegion = (r) => (WEST.includes(r) ? 'West' : 'East');

// Qualifying standards, in seconds. A time this fast gets you through without the place.
export const STANDARDS = {
  state: { hsB: { 800: 116, 1600: 266, 3200: 578, 5000: 920, [SC2000]: 365 }, hsG: { 800: 136, 1600: 312, 3200: 672, 5000: 1070, [SC2000]: 430 } }, // 1:56 / 4:26 / 9:38, 2:16 / 5:12 / 11:12
  nats: { hsB: { 800: 113, 1600: 256, 3200: 556, [MILE]: 257.5, [TWO_MILE]: 560, 5000: 890, [SC2000]: 355 }, hsG: { 800: 131, 1600: 298, 3200: 645, [MILE]: 300, [TWO_MILE]: 650, 5000: 1035, [SC2000]: 410 } }, // 1:53 / 4:16 / 9:16, 2:11 / 4:58 / 10:45
  ncaa: { colM: { 800: 108.5, 1500: 225, [SC3000]: 530, 5000: 845, 10000: 1770 }, colW: { 800: 126, 1500: 260, [SC3000]: 605, 5000: 975, 10000: 2030 } }, // about 48th on a First Round list: 1:48.5 / 3:45 / 8:50 / 14:05 / 29:30, 2:06 / 4:20 / 10:05 / 16:15 / 33:50
  pro: { proM: { 800: 106, 1500: 216, [MILE]: 233, 3000: 465, [SC3000]: 510, 5000: 810, 10000: 1690 }, proW: { 800: 122, 1500: 250, [MILE]: 270, 3000: 530, [SC3000]: 580, 5000: 930, 10000: 1950 } }, // a national-class mark
};
// The events you can pick in the career (the mile, two mile and the pros' mile come from
// these: you run them where a meet holds them instead).
export const CAREER_EVENTS = { hs: [800, 1600, 3200, 5000, SC2000], college: [800, 1500, SC3000, 5000, 10000], pro: [800, 1500, 3000, SC3000, 5000, 10000] };
// the events a meet holds, for your sex (null: an old save's meet, which holds them all)
export const meetEvents = (meet, sex) => (!meet?.events ? null : Array.isArray(meet.events) ? meet.events : meet.events[sex] || meet.events.M || null);
const STD_LABEL = { state: 'state', nats: 'nationals', ncaa: 'NCAA First Round', pro: 'national-class' };
const REF_STD = { hs: 'state', college: 'ncaa', pro: 'pro' };

export const DOUBLE_COST = 0.01; // the second race of a double, on the same day or the same weekend
export const UNATTACHED = { id: 'open', name: 'Unattached', short: 'UNA', colors: ['#6b7280', '#e5e7eb'], kitStyle: 'band' };

// --- state ------------------------------------------------------------------------
export function ensureTrack(c) {
  const t = c.track && typeof c.track === 'object' ? c.track : (c.track = {});
  if (!t.prs || typeof t.prs !== 'object') t.prs = {};
  const evs = CAREER_EVENTS[c.tier] || CAREER_EVENTS.hs;
  // hurdling, for the steeplechase: saves from before it get the rating their ratings imply
  if (c.ath && typeof c.ath.hrd !== 'number') c.ath.hrd = hurdling(c.ath);
  t.events = [...new Set((Array.isArray(t.events) ? t.events : []).map(Number).filter((e) => evs.includes(e)))].slice(0, 2);
  if (!t.events.length) { t.events = suggestEvents(c, c.ath, false); t.chosen = false; }
  I.ensureIndoor(c, t); // the winter indoor season: its own events (see indoor.js)
  if (t.cur && typeof t.cur !== 'object') t.cur = null;
  if (c.part === 'track' && !(c.sched || []).some((e) => e.type === 'meet' && e.meet?.track)) c.part = 'xc';
  if (c.part !== 'track') c.part = 'xc';
  return t;
}
export const inTrack = (c) => c.part === 'track';
export const eventsFor = (c, indoor = I.isIndoor(c)) => (indoor ? I.indoorEvents(c) : CAREER_EVENTS[c.tier] || CAREER_EVENTS.hs);
export const isIndoorSeason = I.isIndoor;
// the events you race this season (indoors and outdoors are chosen separately)
export const seasonEvents = (c, t = ensureTrack(c)) => (I.isIndoor(c) ? t.ievents : t.events);

export function setEvents(c, evs) {
  const t = ensureTrack(c);
  const ok = [...new Set((evs || []).map(Number).filter((e) => eventsFor(c).includes(e)))].slice(0, 2);
  if (ok.length && I.isIndoor(c)) t.ievents = ok;
  else if (ok.length) { t.events = ok; t.chosen = true; }
  return seasonEvents(c, t);
}

// --- what you're built for ------------------------------------------------------------
// A solo time trial on a calm day, paced to empty the tank at the line. Cached per ratings.
const EST = new Map();
export function estimate(c, ev, ath = c.ath) {
  const key = `${c.sex}:${c.tier}:${ev}:${Object.values(ath.a).map((v) => v.toFixed(1)).join(',')}`;
  if (EST.has(key)) return EST.get(key);
  const divKey = K.divFor(c.tier, c.sex);
  const me = { ...ath, id: 'tt', a: { ...ath.a }, tactic: 'even' };
  const r = new Race({ course: { ...courseById('drake'), temp: 14 }, divKey, distance: ev, entrants: [{ ath: me, teamId: 'x' }], teams: { x: { id: 'x', name: 'x', short: 'x', colors: ['#000', '#fff'] } }, seed: 7, raceDay: true, wind: { speed: 0, to: 0 } });
  r.simulateToEnd(0.5);
  const t = r.results()[0]?.r.time ?? null;
  if (EST.size > 200) EST.clear();
  EST.set(key, t);
  return t;
}

// How close each event is to the level's reference standard; the best one first.
export function eventOutlook(c, ath = c.ath, indoor = I.isIndoor(c)) {
  const divKey = K.divFor(c.tier, c.sex);
  const std = indoor ? (ev) => I.indoorStd(c, ev) : (ev) => STANDARDS[REF_STD[c.tier]][divKey][ev];
  return eventsFor(c, indoor).map((ev) => { const t = estimate(c, ev, ath); return { ev, t, std: std(ev), ratio: t / std(ev) }; }).sort((a, b) => a.ratio - b.ratio);
}
// What a pick means over the season, in a line (or '')
export function eventNote(c, ev, indoor = I.isIndoor(c)) {
  if (indoor) return I.meetEventsLine(c, ev);
  const nats = c.tier === 'hs' && (ev === 5000 || ev === SC2000) ? ' Only run at nationals, so you race the 3200 until then.' : '';
  if (isSteeple(ev)) return `Hurdling ${Math.round(hurdling(c.ath))}/99.${nats}`;
  if (nats) return nats.trim();
  if (c.tier === 'hs' && ev === 1600) return 'The mile at nationals.';
  if (c.tier === 'hs' && ev === 3200) return 'The two mile at nationals.';
  if (c.tier === 'pro' && ev === 1500 && c.sex === 'M') return 'Run as a mile at the Bowerman Mile and the Dream Mile.';
  if (c.tier === 'pro' && ev === 3000) return 'Only held in New York and Monaco.';
  return '';
}
export function suggestEvents(c, ath = c.ath, indoor = I.isIndoor(c)) {
  try { return [eventOutlook(c, ath, indoor)[0].ev]; } catch { return [eventsFor(c, indoor)[0]]; }
}

// --- the calendar ---------------------------------------------------------------------
const T = (week) => ({ week, type: 'train' });
// What each meet holds. High school meets run the 800, 1600 and 3200; outdoor nationals
// (Nike Outdoor Nationals at Hayward) the 800, mile, two mile, 5000 and 2000 m steeple.
// College meets run the 800, 1500, steeple, 5000 and 10,000 (not the 10,000 at a home
// opener). The pros' Diamond League meets each hold their own programme.
const HS_EV = [800, 1600, 3200], NATS_EV = [800, MILE, TWO_MILE, 5000, SC2000];
const COL_EV = [800, 1500, SC3000, 5000, 10000], OPEN_EV = [800, 1500, SC3000, 5000];
const M = (week, meet) => ({ week, type: 'meet', meet: { track: true, double: false, depth: 1, ...meet } });

export function trackSchedule(c) {
  if (c.tier === 'hs') {
    const reg = c.region || 'Northeast';
    const home = homeTrack(reg);
    const others = teamPool('hs', reg).filter((t) => t.name !== c.team.name);
    const host = others[(hashStr(c.seed + ':' + c.season) % Math.max(1, others.length))] || { name: 'County' };
    const host2 = others[((hashStr(c.seed + ':sect:' + c.season) % Math.max(1, others.length)))] || host;
    const [bigId, bigName] = HS_BIG[reg] || HS_BIG.Midwest;
    const state = HS_STATE[reg];
    return [
      T(1), T(2),
      M(3, { key: 'topen', name: `${c.team.name} Spring Opener`, course: home, venue: { name: `${c.team.name} track`, place: reg }, n: 10, teams: 3, lvl: -2, local: true, double: true, events: HS_EV }),
      M(4, { key: 'tinvite', name: `${host.name} Invitational`, course: home, venue: { name: `${host.name} track`, place: reg }, n: 14, teams: 11, lvl: 1, local: true, double: true, events: HS_EV }),
      T(5),
      // the national distance meet: the best high school runners in the country fly in
      M(6, { key: 'tarcadia', name: 'Arcadia Invitational', course: 'arcadia', n: 16, teams: 40, lvl: 8, big: true, events: HS_EV }),
      T(7),
      M(8, { key: 'trelays', name: bigName, course: bigId, n: 16, teams: 40, lvl: 8, big: true, events: HS_EV }),
      T(9),
      M(10, { key: 'tconf', name: 'League championship', course: home, venue: { name: `${host2.name} track`, place: reg }, n: 12, teams: 8, lvl: 1, local: true, double: true, champ: 'League', events: HS_EV }),
      M(11, { key: 'tsect', name: `${reg} sectional`, course: home, venue: { name: `${host2.name} track`, place: reg }, n: 14, teams: 11, lvl: 4, depth: 2, local: true, double: true, champ: 'Sectional', qualify: { top: 4, std: 'state' }, events: HS_EV }),
      M(12, { key: 'tstate', name: 'State championship', course: state || home, venue: state ? null : { name: 'State university track', place: reg }, n: 14, teams: 11, lvl: 9, depth: 3, local: true, double: true, champ: 'State', needs: 'tsect', qualify: { top: 3, std: 'nats' }, events: HS_EV }),
      T(13),
      M(14, { key: 'tnats', name: 'Outdoor Nationals', course: 'hayward', n: 16, teams: 40, lvl: 16, depth: 2, champ: 'National', needs: 'tstate', events: NATS_EV }),
    ];
  }
  if (c.tier === 'college') {
    const prog = K.program(c) || PROGRAMS[0];
    // Oregon's home track is Hayward Field itself
    const atHayward = prog.short === 'ORE';
    const home = atHayward ? 'hayward' : homeTrack(prog.region);
    const conf = conferenceOf(prog);
    const members = confMembers(prog, c.sex);
    const hostId = members[c.season % Math.max(1, members.length)];
    const host = PROGRAMS.find((p) => p.id === hostId) || prog;
    const hostVenue = host.short === 'ORE' ? null : { name: `${host.name} track`, place: host.region };
    const R = ncaaRegion(prog.region);
    const final = { 800: 8, 1500: 12, [SC3000]: 12, 5000: 16, 10000: 24 };
    const [earlyId, earlyName] = COL_EARLY(prog.region);
    const [lateId, lateName, lateKey] = COL_LATE(prog.region);
    return [
      T(1), T(2),
      M(3, { key: 'topen', name: `${prog.name} Spring Opener`, course: home, venue: atHayward ? null : { name: `${prog.name} track`, place: prog.region }, n: 14, teams: 10, lvl: -1, open: true, double: true, pool: 'home', events: OPEN_EV }),
      T(4),
      M(5, { key: 'trelays', name: earlyName, course: earlyId, n: 16, teams: 20, lvl: 4, open: true, big: true, events: COL_EV }),
      T(6),
      M(7, { key: lateKey, name: lateName, course: lateId, n: 16, teams: 20, lvl: 5, open: true, big: true, events: COL_EV }),
      // the fast distance meet: seeded heats on a cool evening, where the season's marks are run
      M(8, { key: 'tpj', name: 'Payton Jordan Invitational', course: 'stanford', n: 16, teams: 20, lvl: 6, open: true, big: true, events: COL_EV }),
      T(9),
      M(10, { key: 'tconf', name: `${conf?.short || 'Conference'} Outdoor Championships`, course: host.short === 'ORE' ? 'hayward' : homeTrack(host.region), venue: hostVenue, n: 14, teams: 12, lvl: 4, depth: 2, double: true, champ: 'Conference', pool: 'conf', events: COL_EV }),
      T(11),
      M(12, { key: 'tregional', name: `NCAA ${R} First Round`, course: R === 'West' ? 'hilmer' : 'drake', n: final, teams: 24, lvl: 6, depth: 2, double: true, champ: 'Regional', needs: 'tlist', pool: 'region', qualify: { top: { 800: 3, 1500: 3, [SC3000]: 4, 5000: 6, 10000: 12 } }, events: COL_EV }),
      T(13),
      M(14, { key: 'tncaa', name: 'NCAA Outdoor Championships', course: 'hayward', n: final, teams: 24, lvl: 9, depth: 2, double: true, champ: 'NCAA', needs: 'tregional', pool: 'best', events: COL_EV }),
    ];
  }
  return [
    T(1),
    M(2, { key: 'tpj', name: 'Payton Jordan Invitational', course: 'stanford', n: 16, teams: 4, lvl: 0, clubs: true, events: COL_EV }),
    T(3),
    // the Pre's men run the Bowerman Mile and Bislett's the Dream Mile; the women a 1500
    M(4, { key: 'tpre', name: 'Prefontaine Classic', course: 'hayward', n: 14, teams: 14, lvl: 1, depth: 2, big: true, intl: true, events: { M: [800, MILE, SC3000, 5000], F: [800, 1500, SC3000, 5000] } }),
    M(5, { key: 'tbislett', name: 'Bislett Games', course: 'bislett', n: 14, teams: 14, lvl: 1, depth: 2, big: true, intl: true, events: { M: [800, MILE, SC3000, 5000], F: [800, 1500, SC3000, 5000] } }),
    T(6),
    M(7, { key: 'tnyc', name: 'NYC Grand Prix', course: 'icahn', n: 14, teams: 12, lvl: 0, depth: 2, big: true, intl: true, events: [800, 1500, 3000, SC3000, 5000] }),
    T(8),
    M(9, { key: 'tusa', name: 'US Championships', course: 'drake', n: 14, teams: 3, lvl: 2, depth: 2, clubs: true, champ: 'National', qualify: { top: 3 }, events: COL_EV }),
    T(10),
    M(11, { key: 'tmonaco', name: 'Herculis', course: 'louis2', n: 14, teams: 14, lvl: 2, depth: 2, big: true, intl: true, events: [800, 1500, 3000, SC3000, 5000] }),
    T(12),
    M(13, { key: 'tzurich', name: 'Weltklasse Zürich', course: 'letzigrund', n: 12, teams: 12, lvl: 2, depth: 2, big: true, intl: true, champ: 'Diamond League', events: [800, 1500, SC3000, 5000] }),
  ];
}

// the stadium a meet is run in: the real one, or a local track on its layout
export function venueCourse(meet) {
  const base = courseById(meet.course) || courseById('drake');
  if (!meet.venue) return base;
  if (base.indoor) return localIndoor(base, { name: meet.venue.name, place: meet.venue.place, banked: !!meet.banked }); // a fieldhouse
  return { ...base, name: meet.venue.name, place: meet.venue.place || base.place, blurb: '', meets: '', stands: meet.local ? [[315.6, 400, 12, 5, 'bleach']] : (base.stands || []).slice(0, 1), theme: { ...base.theme, crowd: Math.min(0.7, base.theme?.crowd ?? 0.7) } };
}
export const venueName = (meet) => meet.venue?.name || courseById(meet.course)?.name || '';
const fieldSize0 = (meet, ev) => (typeof meet.n === 'object' ? meet.n[ev] ?? 14 : ev === 800 ? Math.min(8, meet.n) : isSteeple(ev) ? Math.min(14, meet.n) : ev >= 10000 ? Math.min(24, Math.round(meet.n * 1.5)) : meet.n);
// indoors an 800 is one to a lane on six lanes, and a 1000 ten at most
export const fieldSize = (meet, ev) => (meet.indoor && ev === 800 ? Math.min(6, fieldSize0(meet, ev)) : meet.indoor && ev === 1000 ? Math.min(10, fieldSize0(meet, ev)) : fieldSize0(meet, ev));

export function canStartTrack(c) { return (c.part !== 'track' || I.indoorDone(c)) && !c.phase && c.wi >= (c.sched?.length ?? 0); }
// End of cross country, where there is one: the winter indoor season (see indoor.js)
export const canStartIndoor = I.canStartIndoor;
export const startIndoor = (c, events) => I.startIndoor(c, events, { ensureTrack, suggest: (cc) => suggestEvents(cc, cc.ath, true) });

// End of the cross country season: a winter break, then the track season.
export function startTrack(c, events) {
  if (!canStartTrack(c)) return false;
  const t = ensureTrack(c);
  const fromIndoor = I.isIndoor(c); // straight on from the indoor season: no break
  t.season = 'outdoor'; t.cur = null;
  setEvents(c, events || (t.chosen ? t.events : suggestEvents(c)));
  c.part = 'track'; c.wi = 0; c.qual = {}; c.weekInjured = null; t.cur = null;
  const a = c.ath;
  a.injury = Math.max(0, (a.injury || 0) - 4);
  a.fatigue = Math.min(a.fatigue ?? 0.2, 0.3);
  a.fitness = clamp((a.fitness ?? 0.5) * (fromIndoor ? 1 : 0.92), 0.3, 1.3);
  a.morale = clamp((a.morale ?? 0.6) + 0.04, 0, 1);
  for (const m of [...c.mates, ...c.rivals.map((rv) => rv.ath)]) { m.injury = Math.max(0, (m.injury || 0) - 4); m.fatigue = Math.min(m.fatigue ?? 0.2, 0.3); }
  c.sched = trackSchedule(c);
  K.note(c, `Track season, the ${t.events.map(eventName).join(' and ')}.`, 'good');
  K.saveCareer(c);
  return true;
}

// --- who races what -----------------------------------------------------------------------
const evOrder = (a, b) => (b >= 10000) - (a >= 10000) || a - b; // the 10,000 is run on the first day

export function trackEntry(c, meet, { injured = c.weekInjured ?? c.ath.injury > 0 } = {}) {
  const t = ensureTrack(c);
  if (injured) return { runs: false, why: c.weekOut === 'resting' ? 'resting' : 'injured', events: [] };
  if (c.tier === 'college' && c.redshirt && !meet.open) return { runs: false, why: 'redshirt', events: [] };
  if (meet.invite && !I.invited(c)) return { runs: false, why: 'notinvited', events: [] };
  // your events as this meet holds them (qualifying goes by the event you chose): an indoor
  // meet's nearest event (a 1500 for a mile, a 1600 for a mile), or the nearest outdoors
  let evs = [...seasonEvents(c, t)];
  if (meet.needs) evs = evs.filter((ev) => c.qual[meet.needs + ':' + ev]);
  const offered = meetEvents(meet, c.sex), from = {};
  let run = [];
  for (const ev of evs) { const x = runAs(meet.offer ? I.offered(meet, ev) : ev, offered); if (x == null) continue; if (!from[x]) run.push(x); (from[x] ||= []).push(ev); }
  if (!meet.double) run = run.slice(0, 1);
  if (!run.length) return { runs: false, why: evs.length ? 'none' : 'dnq', events: [] };
  const unattached = c.tier === 'college' && !!c.redshirt;
  // a relay to close the meet, if your school runs one and you're in its four (indoors)
  const relay = unattached ? null : CR.pickRelay(c, meet, seasonEvents(c, t)[0]);
  return { runs: true, events: run.sort(evOrder), from, unattached, relay };
}

export function meetInProgress(c, meet = K.current(c)?.meet) {
  const cur = c.track?.cur;
  return cur && meet && c.part === 'track' && cur.s === c.season && cur.wi === c.wi && cur.key === meet.key ? cur : null;
}
export function beginMeet(c, meet) {
  const t = ensureTrack(c);
  const en = trackEntry(c, meet);
  const rng = new RNG(c.seed + c.season * 1013 + c.wi * 37 + 11);
  t.cur = { s: c.season, wi: c.wi, key: meet.key, events: en.relay ? [...en.events, en.relay.key] : en.events, from: en.from || null, why: en.why || null, unattached: !!en.unattached, relay: en.relay || null, done: {}, dayForm: dayFormRoll(rng, c.ath) + ((c.ath.morale ?? 0.6) - 0.6) * 0.01 };
  return t.cur;
}
// the next race you have at this meet, or null when you're done (or not racing)
export function nextEvent(c, meet) {
  const cur = meetInProgress(c, meet);
  if (!cur) return trackEntry(c, meet).events[0] ?? null;
  return cur.events.find((ev) => !cur.done[ev]) ?? null;
}

function rivalTeam(c, rv) {
  if (c.tier !== 'pro') return rv.team;
  if (rv.team?.nation && rv.team.nation !== 'USA') return rv.team;
  if (rv.team?.id?.startsWith('p') && rv.team.id !== c.team.id) return rv.team; // a US rival's club
  const clubs = PRO_CLUBS.map((t) => teamFromTuple(t, 'p')).filter((t) => t.id !== c.team.id);
  return clubs[hashStr(rv.ath.id) % clubs.length];
}
// a rival's best event, from their ratings (cheap: no time trial): speed makes an 800
// runner, a good hurdler with an engine a steepler (indoors: the nearest indoor event)
export function rivalEvent(c, ath, indoor = false) {
  if (indoor) { const ev = rivalEvent(c, ath), m = evMetres(ev); return I.indoorEvents(c).reduce((a, b) => (Math.abs(evMetres(b) - m) < Math.abs(evMetres(a) - m) ? b : a)); }
  const lean = (ath.a.spd + ath.a.kck) / 2 - ath.a.end;
  if (lean > 4) return 800;
  if (hurdling(ath) >= 64 && lean < -2) return c.tier === 'hs' ? SC2000 : SC3000;
  if (c.tier === 'hs') return lean > -5 ? 1600 : 3200;
  return lean > -3 ? 1500 : lean < -9 ? 10000 : 5000;
}
// rivals turn up where they would really race (see rivals.js), each in one of your events
// The rivals at a meet, each with the event they run there (a team career sends these with
// the runner, so every phone puts them in the same races)
export function rivalsAtMeet(c, meet) {
  const evs = trackEntry(c, meet, { injured: false }).events.filter((ev) => !CR.isRelayKey(ev));
  return evs.flatMap((ev) => rivalsAt(c, meet, ev, evs).map((x) => ({ ...x, ev })));
}
function rivalsAt(c, meet, ev, events) {
  const out = [];
  for (const rv of RV.attending(c, meet)) {
    const team = rivalTeam(c, rv);
    if (!team || team.id === c.team.id) continue;
    const best = runAs(rivalEvent(c, rv.ath, !!meet.indoor), meetEvents(meet, c.sex));
    const pick = events.includes(best) ? best : events[0];
    if (pick === ev) out.push({ ath: rv.ath, team });
  }
  return out;
}

// The race for one event at a meet.
export function buildTrackRace(c, meet, ev) {
  const cur = meetInProgress(c, meet) || beginMeet(c, meet);
  const evs = cur.events.length ? cur.events : seasonEvents(c).slice(0, 1);
  ev = ev ?? evs.find((e) => !cur.done[e]) ?? evs[0];
  if (CR.isRelayKey(ev) && cur.relay?.key === ev) return buildRelay(c, meet, cur);
  const runs = cur.events.includes(ev);
  const k = cur.events.indexOf(ev);
  const rng = new RNG(c.seed + c.season * 1009 + c.wi * 31 + 7 + ev);
  const tier = c.tier, divKey = K.divFor(tier, c.sex);
  const me = c.ath;
  const team = cur.unattached ? UNATTACHED : c.team;
  const mine = { freshness: freshness(me) - (k > 0 ? DOUBLE_COST : 0), dayForm: cur.dayForm };
  c.raceForm = runs ? { f: mine.freshness, fit: me.fitness, fat: me.fatigue } : null;
  c.raceWhy = runs ? (cur.unattached ? 'unattached' : null) : cur.why;
  const include = runs ? [{ team, athletes: [me], extra: { [me.id]: mine } }] : [];
  for (const rv of rivalsAt(c, meet, ev, evs)) {
    const ex = include.find((x) => x.team.id === rv.team.id);
    if (ex) ex.athletes.push(rv.ath); else include.push({ team: rv.team, athletes: [rv.ath] });
  }
  const { entrants, teams } = trackEntrants(rng, { tier, sex: c.sex, meet, ev, include, myTeam: c.team, region: c.region, prog: K.program(c), strength: c.col?.str || null });
  return RV.tagRace(c, new Race({ course: venueCourse(meet), divKey, distance: ev, entrants, teams, playerIds: runs ? [me.id] : [], scoring: scoringFor(tier), meetName: meet.name }));
}
// The same field from a career-like object: the team manager passes its programme as one.
export const trackField = (c, meet, ev, include, rng) => trackEntrants(rng, { tier: c.tier, sex: c.sex, meet, ev, include, myTeam: c.team, region: c.region, prog: c.tier === 'college' ? K.program(c) : null, strength: c.col?.str || null });
// The field for one event: `include` (the school's runners and the rivals, as
// [{ team, athletes, extra }]) and the rest of the field, picked for the event. Used by the
// career and by team careers (teamCareer.js), which build the same race on every phone.
export function trackEntrants(rng, { tier, sex, meet, ev, include, myTeam, region, prog = null, strength = null }) {
  const divKey = K.divFor(tier, sex);
  const have = include.reduce((s, x) => s + x.athletes.length, 0);
  const need = Math.max(2, fieldSize(meet, ev) - have);
  // generate a pool of runners and take the best of it: a seeded section, or a final's qualifiers
  const nT = meet.teams || need;
  const opts = { divKey, nTeams: nT, perTeam: Math.max(1, Math.ceil((need * (meet.depth || 1)) / nT)), level: BASE_LEVEL[tier] + meet.lvl, clubs: !!meet.clubs, exclude: meet.clubs ? [myTeam.id] : [myTeam.id, ...include.map((x) => x.team.id)], avoid: include.flatMap((x) => x.athletes), event: ev }; // only a few clubs: a rival's club still fields others
  if (tier === 'hs' && meet.local) opts.region = region;
  if (tier === 'college') {
    if (strength) opts.strength = strength;
    if (prog && meet.pool === 'conf') opts.only = confMembers(prog, sex);
    if (prog && meet.pool === 'region') opts.prefer = programsFor(sex).filter((p) => ncaaRegion(p.region) === ncaaRegion(prog.region)).map((p) => p.id);
    if (prog && meet.pool === 'home') opts.prefer = programsFor(sex).filter((p) => p.region === prog.region).map((p) => p.id);
    if (meet.pool === 'best') opts.best = !!opts.strength;
  }
  const f = makeField(rng, opts);
  // the event's specialists: speed for an 800, hurdling for a steeple
  const picked = f.entrants.map((e) => ({ e, k: eventFit(e.ath, ev) + rng.normal(0, 1.5) })).sort((a, b) => b.k - a.k).slice(0, need).map((x) => x.e);
  for (const e of picked) specialize(e.ath, ev, rng, tier);
  const entrants = [], teams = {};
  for (const inc of include) { teams[inc.team.id] = inc.team; for (const ath of inc.athletes) entrants.push({ ath, teamId: inc.team.id, ...(inc.extra?.[ath.id] || {}) }); }
  for (const e of picked) { teams[e.teamId] = f.teams[e.teamId]; entrants.push(e); }
  return { entrants, teams };
}

// Your school's relay at the end of the meet: you on your leg, after your own races (which
// cost about 1%, as the second race of a double does), on your form, hurt or not.
function buildRelay(c, meet, cur) {
  const k = cur.events.indexOf(cur.relay.key), h = K.hurtPenalty(c);
  const f = freshness(c.ath) - (k > 0 ? DOUBLE_COST : 0);
  const form = f + cur.dayForm - (h?.pen || 0);
  c.raceForm = { f, fit: c.ath.fitness, fat: c.ath.fatigue };
  c.raceHurt = h ? { pen: h.pen, why: h.why, s: c.season, wi: c.wi } : null;
  c.raceWhy = null;
  return CR.buildCareerRelay(c, meet, cur.relay, { course: venueCourse(meet), divKey: K.divFor(c.tier, c.sex), seed: c.seed + c.season * 1019 + c.wi * 29 + 13, form });
}

// --- records -------------------------------------------------------------------------------
export function seasonBest(c, ev, s = c.season, { before = Infinity, indoor = I.isIndoor(c) } = {}) {
  let best = null;
  c.history.forEach((h, i) => { if (i < before && h.track && !!h.indoor === indoor && h.event === ev && h.s === s && h.time && (!best || h.time < best.time)) best = h; });
  return best;
}
export const trackRating = (a) => 0.55 * a.end + 0.2 * a.spd + 0.15 * a.kck + 0.06 * a.iq + 0.04 * a.con;

const WHY_LINE = {
  injured: 'Injured.',
  resting: 'Rested a niggle.',
  redshirt: 'Redshirting.',
  dnq: 'Not qualified.',
  notinvited: 'Not invited.',
  none: 'This meet doesn\'t hold your event.',
  notset: 'Not entered. The week was set without you.',
};

export function recordTrackRace(c, race, meet, ev) {
  const t = ensureTrack(c);
  const cur = meetInProgress(c, meet) || beginMeet(c, meet);
  if (race.relay) return recordRelay(c, race, meet, cur);
  ev = ev ?? race.ev ?? race.D;
  const P = race.runners.find((r) => r.ath.id === 'me');
  const res = race.results();
  const wk = K.current(c)?.week ?? 0;
  const entry = { s: c.season, tier: c.tier, year: c.year, week: wk, meet: meet.name, key: meet.key, course: meet.course, venue: venueName(meet), dist: Math.round(evMetres(ev)), event: ev, track: true, ...(meet.indoor ? { indoor: true } : {}), of: res.length, win: res[0]?.r.time ?? null, teamPlace: null, teams: 0 };
  const out = { lines: [], ev };
  if (P && P.time) {
    entry.place = P.place; entry.time = P.time;
    entry.rating = ratingOf(race, P); // performance rating (js/sim/rating.js)
    if (cur.unattached) entry.unattached = true;
    const k = cur.events.indexOf(ev);
    if (k > 0) { entry.double = true; out.lines.push('Second race of the double.'); }
    // personal record and season best
    const prev = t.prs[ev];
    const sb = seasonBest(c, ev);
    if (!prev || P.time < prev.time) {
      t.prs[ev] = { time: P.time, s: c.season, tier: c.tier, year: c.year, meet: meet.name, venue: venueName(meet) };
      entry.pr = true; out.pr = true;
      out.lines.push(prev ? `PR in the ${eventName(ev)}, ${fmtMark(P.time)}, by ${(prev.time - P.time).toFixed(2)} s.` : `PR in the ${eventName(ev)}, ${fmtMark(P.time)}, your first.`);
    } else if (sb && P.time < sb.time) { entry.sb = true; out.sb = true; out.lines.push(`Season best in the ${eventName(ev)}, ${fmtMark(P.time)}.`); }
    else if (!sb) { entry.sb = true; out.sb = true; }
    out.lines.push(...ratingLines(c, entry));
    // race-day form and what it was worth
    if (c.raceForm) {
      const f = c.raceForm.f, L = formLabel(f), sec = K.formSeconds(f, race.D, c.sex, c.tier);
      entry.form = +f.toFixed(4);
      out.form = { f, label: L.label, sec };
      out.lines.push(`Race-day form: ${f >= 0 ? '+' : ''}${(f * 100).toFixed(1)}% (${L.label}), worth about ${Math.abs(sec)} s ${sec >= 0 ? 'in your favour' : 'against you'}.`);
      c.lastRaceForm = { ...c.raceForm, s: c.season, w: wk, meet: `${meet.name} ${eventName(ev)}`, t: 1 };
    }
    // morale against what the start list said
    const mine = trackRating(c.ath.a);
    const exp = 1 + race.runners.filter((r) => r.ath.id !== 'me' && trackRating(r.ath.a) > mine).length;
    c.ath.morale = clamp(c.ath.morale + clamp((exp - P.place) / Math.max(4, exp), -0.6, 0.6) * 0.15, 0.1, 1);
    c.ath.a.iq = clamp(c.ath.a.iq + 0.2 * clamp((c.ath.pot + 4 - c.ath.a.iq) / 25, 0, 1), 1, 99);
    c.ath.fatigue = clamp(c.ath.fatigue + 0.08, 0, 1.6);
    // every steeple teaches you something about barriers and the water
    if (isSteeple(ev)) { const h = hurdling(c.ath); c.ath.hrd = Math.round(clamp(h + 2 * (1 - h / 100), 1, 95) * 10) / 10; }
    out.lines.push(...RV.afterRace(c, race, meet, ev)); // rivals and the head-to-head
    if (meet.champ && P.place <= 3) c.trophies.push({ s: c.season, tier: c.tier, track: true, title: meet.name, place: P.place, label: P.place === 1 ? `${meet.champ} champion, ${eventName(ev)}` : `${ordinal(P.place)} in the ${eventName(ev)}, ${meet.name}` });
    else if ((meet.key === 'tncaa' || meet.key === 'incaa') && P.place <= 8) c.trophies.push({ s: c.season, tier: c.tier, track: true, title: meet.name, place: 4, label: `All-American, ${eventName(ev)}` });
    if (P.place === 1 && meet.champ) K.note(c, `${meet.name}: ${meet.champ.toLowerCase()} champion in the ${eventName(ev)}.`, 'good');
    K.note(c, `${meet.name}, ${eventName(ev)}: ${ordinal(P.place)} of ${res.length} in ${fmtMark(P.time)}${entry.pr ? ' (PR)' : ''}.`, P.place <= 3 || entry.pr ? 'good' : '');
  } else {
    entry.place = null; entry.why = cur.why || 'injured';
  }
  c.history.push(entry);
  cur.done[ev] = { place: entry.place ?? null, time: entry.time ?? null, of: entry.of, pr: !!entry.pr };
  K.saveCareer(c);
  return out;
}

// A relay: the team's place and time and your split go in the history (and the season
// summary), not in your PRs, season bests or qualifying.
function recordRelay(c, race, meet, cur) {
  const pick = cur.relay, key = pick.key;
  const rr = CR.relayRecord(c, race, pick);
  const wk = K.current(c)?.week ?? 0;
  const entry = { s: c.season, tier: c.tier, year: c.year, week: wk, meet: meet.name, key: meet.key, course: meet.course, venue: venueName(meet), dist: rr.legDist || 0, event: key, relay: key, leg: pick.leg, track: true, ...(meet.indoor ? { indoor: true } : {}), of: rr.of || race.runners.length, win: rr.win ?? null, teamPlace: null, teams: 0, place: rr.place ?? null, time: rr.time ?? null, split: rr.split ?? null };
  if (!rr.place) entry.why = 'injured';
  else {
    c.ath.fatigue = clamp(c.ath.fatigue + 0.04, 0, 1.6);
    if (meet.champ && rr.place <= 3) c.trophies.push({ s: c.season, tier: c.tier, track: true, title: meet.name, place: rr.place, label: rr.place === 1 ? `${meet.champ} champions, ${CR.relayName(key)}` : `${ordinal(rr.place)} in the ${CR.relayName(key)}, ${meet.name}` });
    K.note(c, `${meet.name}, ${CR.relayShort(key)}: ${c.team.name} ${ordinal(rr.place)} of ${rr.of} in ${fmtMark(rr.time)}. Your leg: ${fmtMark(rr.split)}.`, rr.place <= 3 ? 'good' : '');
  }
  c.history.push(entry);
  cur.done[key] = { place: entry.place, time: entry.time, of: entry.of, relay: true };
  K.saveCareer(c);
  return { lines: rr.lines, ev: key, relay: true };
}

// NCAA: the First Round takes the top 48 on each region's list, which a season best
// under the standard gets you onto. Roughly where a time sits on that list (each 1.2%
// slower is about 2.7 times further down):
export function listRank(time, std, n = 48) { return clamp(Math.round(n * Math.exp((time - std) / (std * 0.012))), 1, 999); }
const LIST = (c) => (I.isIndoor(c) ? { S: I.INDOOR_STANDARDS.ncaa, key: 'ilist', n: 16, name: 'NCAA Indoor', where: 'national' } : { S: STANDARDS.ncaa, key: 'tlist', n: 48, name: 'First Round', where: ncaaRegion(c.team.region) });
function updateList(c) {
  const divKey = K.divFor(c.tier, c.sex), lines = [], L = LIST(c);
  let any = false;
  for (const ev of eventsFor(c)) {
    const sb = seasonBest(c, ev), std = L.S[divKey]?.[ev];
    const on = !!(sb && std && sb.time <= std);
    if (on && !c.qual[L.key + ':' + ev]) lines.push(`Under the ${L.name} standard in the ${eventName(ev)}, about ${ordinal(listRank(sb.time, std, L.n))} on the list. Top ${L.n} go.`);
    c.qual[L.key + ':' + ev] = on; any ||= on;
  }
  c.qual[L.key] = any;
  return lines;
}
export function listStatus(c) {
  if (c.tier !== 'college') return [];
  const divKey = K.divFor(c.tier, c.sex), L = LIST(c);
  return eventsFor(c).map((ev) => { const sb = seasonBest(c, ev), std = L.S[divKey][ev]; return { ev, sb: sb?.time ?? null, std, on: !!(sb && sb.time <= std), rank: sb ? listRank(sb.time, std, L.n) : null }; });
}

// After the last race of a meet: qualifying, the meet summary, the diary.
export function finishTrackMeet(c, meet) {
  const t = ensureTrack(c);
  const cur = meetInProgress(c, meet) || beginMeet(c, meet);
  const divKey = K.divFor(c.tier, c.sex);
  const out = { lines: [] };
  const wk = K.current(c)?.week ?? 0;
  if (!cur.events.length) {
    const ev0 = meet.offer ? I.offered(meet, seasonEvents(c, t)[0]) : seasonEvents(c, t)[0]; // as this meet holds it
    c.history.push({ s: c.season, tier: c.tier, year: c.year, week: wk, meet: meet.name, key: meet.key, course: meet.course, venue: venueName(meet), dist: ev0, event: ev0, track: true, ...(meet.indoor ? { indoor: true } : {}), place: null, why: cur.why || 'injured', of: 0 });
    out.lines.push(WHY_LINE[cur.why] || WHY_LINE.injured);
  }
  if (meet.qualify) {
    let any = false;
    const nextM = c.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key)?.meet;
    for (const ev of cur.events.filter((x) => !CR.isRelayKey(x))) {
      const d = cur.done[ev];
      const top = (typeof meet.qualify.top === 'object' ? meet.qualify.top[ev] : meet.qualify.top) ?? 3;
      const std = meet.qualify.std ? (meet.indoor ? I.INDOOR_STANDARDS : STANDARDS)[meet.qualify.std]?.[divKey]?.[ev] : null;
      const how = d?.place && d.place <= top ? 'place' : d?.time && std && d.time <= std ? 'time' : null;
      // qualifying counts for the event you chose: a 5000 runner who ran the 3200 at state
      // runs the 5000 at nationals
      for (const ch of new Set([ev, ...(cur.from?.[ev] || [])])) { c.qual[`${meet.key}:${ch}`] = !!how; c.qual[`${meet.key}:${ch}How`] = how; }
      any ||= !!how;
      if (!d?.place) continue;
      if (nextM) out.lines.push(how === 'place' ? `${ordinal(d.place)} in the ${eventName(ev)}, through to the ${nextM.name}.` : how === 'time' ? `${ordinal(d.place)} in the ${eventName(ev)}, but under the ${(meet.indoor ? I.INDOOR_STD_LABEL : STD_LABEL)[meet.qualify.std]} standard. Through to the ${nextM.name}.` : `${ordinal(d.place)} in the ${eventName(ev)}. Not enough for the ${nextM.name}.`);
      else if (meet.key === 'tusa' && how) {
        out.lines.push(`You made the national team in the ${eventName(ev)}.`);
        c.trophies.push({ s: c.season, tier: c.tier, track: true, title: meet.name, place: 1, label: `US team, ${eventName(ev)}` });
        K.note(c, `You made the US team in the ${eventName(ev)}.`, 'good');
      } else if (meet.key === 'iusa' && how) {
        out.lines.push(`You made the national team for World Indoors in the ${eventName(ev)}.`);
        c.trophies.push({ s: c.season, tier: c.tier, track: true, title: meet.name, place: 1, label: `US team for the World Indoors, ${eventName(ev)}` });
        K.note(c, `You made the US team for the World Indoors in the ${eventName(ev)}.`, 'good');
      }
    }
    c.qual[meet.key] = any;
  }
  if (c.tier === 'college' && !['tregional', 'tncaa', 'incaa'].includes(meet.key)) {
    out.lines.push(...updateList(c));
    if (meet.key === 'tconf' && !c.qual.tlist) out.lines.push('You didn\'t get under the First Round standard, so your season is over.');
    if (meet.key === 'iconf' && !c.qual.ilist) out.lines.push('You didn\'t get under the NCAA Indoor standard, so your season is over.');
  }
  // the meet's line on the schedule (and what college coaches read)
  const raced = cur.events.filter((ev) => !CR.isRelayKey(ev)).map((ev) => ({ ev, ...cur.done[ev] })).filter((x) => x.place);
  const best = [...raced].sort((a, b) => a.place - b.place)[0];
  const row = best ? c.history.filter((h) => h.track && h.s === c.season && h.key === meet.key && h.event === best.ev).pop() : null;
  c.results[c.season + ':' + meet.key] = row ? { ...row, events: cur.events.map((ev) => ({ ev, ...cur.done[ev] })) } : { s: c.season, tier: c.tier, year: c.year, week: wk, meet: meet.name, key: meet.key, track: true, place: null, why: cur.why || 'injured', events: [] };
  t.cur = null;
  K.saveCareer(c);
  return out;
}

// Convenience: race (simulate) every event you have at this meet and close it out.
export function simMeet(c, meet, dt = 0.4) {
  if (!meetInProgress(c, meet)) beginMeet(c, meet);
  const lines = [];
  let ev;
  while ((ev = nextEvent(c, meet)) != null) {
    const r = buildTrackRace(c, meet, ev);
    if (r.player) r.player.ctrl.auto = true;
    r.simulateToEnd(dt);
    lines.push(...recordTrackRace(c, r, meet, ev).lines);
  }
  lines.push(...finishTrackMeet(c, meet).lines);
  return lines;
}

// --- summaries for the UI and recruiting ------------------------------------------------------
// One row per event you've raced (or chosen): PR, this season's best and how many races.
export function records(c) {
  const t = ensureTrack(c);
  const evs = new Set([...Object.keys(t.prs).map(Number), ...(c.part === 'track' ? seasonEvents(c, t) : [])]);
  return [...evs].sort((a, b) => a - b).map((ev) => ({ ev, pr: t.prs[ev] || null, sb: seasonBest(c, ev)?.time ?? null, n: c.history.filter((h) => h.track && h.event === ev && h.time).length }));
}
export const trackHistory = (c) => c.history.filter((h) => h.track);
