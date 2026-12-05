// Career mode: the winter indoor season, on 200 m ovals, between cross country and the
// outdoor track season. Only some places have one:
//   High school: the Northeast and the Midwest, where winter track is a school sport with
//     league and state indoor meets. The West and Northwest keep a winter break.
//   College: programmes whose conference holds an indoor championship (every conference in
//     the game except the Pac-12, whose schools have no conference indoor meet).
//   Pros: an optional run of meets (the New Balance Indoor Grand Prix, the Millrose Games,
//     the Valentine Invitational at BU, then the US Indoor Championships). Skip it and the
//     winter is a break.
// The season is a track season (c.part 'track') with c.track.season 'indoor'; its races
// are kept in the history with `indoor: true`, so indoor and outdoor season bests and
// qualifying lists stay apart (personal records are per event, wherever they were run).

import { clamp, hashStr } from '../util.js';
import { INDOOR_EVENTS, MILE, TWO_MILE } from '../data/indoor.js';
import { eventName } from '../data/courses.js';
import { teamPool } from './fields.js';
import { PROGRAMS, conferenceOf, confMembers } from './programs.js';
import * as K from './career.js';

// --- who has one ----------------------------------------------------------------------
export const INDOOR_HS_REGIONS = ['Northeast', 'Midwest'];
export const NO_INDOOR_CONFS = ['pac12'];
export function hasIndoor(c) {
  if (c.tier === 'hs') return INDOOR_HS_REGIONS.includes(c.region);
  if (c.tier === 'college') { const p = K.program(c); return !!p && !NO_INDOOR_CONFS.includes(p.conf); }
  return c.tier === 'pro';
}
export const isIndoor = (c) => c.part === 'track' && c.track?.season === 'indoor';
export const indoorEvents = (c) => INDOOR_EVENTS[c.tier] || INDOOR_EVENTS.hs;
// why there is no indoor season, in a line for the season-end page
export function noIndoorWhy(c) {
  if (c.tier === 'hs') return `High schools in the ${c.region} don't run a winter track season: it's a winter break, then outdoor track.`;
  if (c.tier === 'college') return `${conferenceOf(K.program(c) || PROGRAMS[0])?.short || 'Your conference'} has no indoor championship, so your team takes a winter break.`;
  return '';
}

// Qualifying marks, in seconds. Indoor tracks run about 1% slower than outdoors, and the
// NCAA takes only the top 16 in each event, so its list is harder to get onto than the
// outdoor First Round's top 48 per region.
export const INDOOR_STANDARDS = {
  state: { hsB: { [MILE]: 270, [TWO_MILE]: 587 }, hsG: { [MILE]: 317, [TWO_MILE]: 683 } }, // 4:30 / 9:47, 5:17 / 11:23
  nats: { hsB: { [MILE]: 260, [TWO_MILE]: 565 }, hsG: { [MILE]: 303, [TWO_MILE]: 655 } }, // 4:20 / 9:25, 5:03 / 10:55
  ncaa: { colM: { [MILE]: 243, 3000: 490, 5000: 845 }, colW: { [MILE]: 281, 3000: 561, 5000: 975 } }, // about 16th on the national list
  pro: { proM: { [MILE]: 236, 3000: 470, 5000: 818 }, proW: { [MILE]: 273, 3000: 535, 5000: 940 } }, // a national-class mark
};
export const INDOOR_STD_LABEL = { state: 'state indoor', nats: 'New Balance Nationals', ncaa: 'NCAA Indoor', pro: 'national-class' };
export const indoorStd = (c, ev) => INDOOR_STANDARDS[{ hs: 'state', college: 'ncaa', pro: 'pro' }[c.tier]]?.[K.divFor(c.tier, c.sex)]?.[ev];

// --- the calendar ----------------------------------------------------------------------
const T = (week) => ({ week, type: 'train' });
const M = (week, meet) => ({ week, type: 'meet', meet: { track: true, indoor: true, double: false, depth: 1, ...meet } });

export function indoorSchedule(c) {
  if (c.tier === 'hs') {
    const reg = c.region || 'Northeast';
    const others = teamPool('hs', reg).filter((t) => t.name !== c.team.name);
    const host = others[hashStr(c.seed + ':i:' + c.season) % Math.max(1, others.length)] || { name: 'County' };
    const local = (name) => ({ course: 'tracknb', venue: { name, place: reg }, local: true });
    const ne = reg === 'Northeast';
    return [
      T(1),
      M(2, { key: 'iopen', name: `${c.team.name} Winter Opener`, ...local(`${host.name} fieldhouse`), n: 10, teams: 4, lvl: -2, double: true }),
      T(3),
      // the Millrose Games put a high school mile on the Armory's card every year
      ne ? M(4, { key: 'imillrose', name: 'Millrose Games', course: 'armory', offer: [MILE], n: 12, teams: 30, lvl: 9, big: true, invite: true })
        : M(4, { key: 'iinvite', name: `${host.name} Indoor Invitational`, ...local(`${host.name} fieldhouse`), n: 14, teams: 11, lvl: 2, double: true }),
      T(5),
      M(6, { key: 'iconf', name: 'League indoor championship', ...local(`${host.name} fieldhouse`), n: 12, teams: 8, lvl: 1, double: true, champ: 'League' }),
      T(7),
      M(8, { key: 'istate', name: 'State indoor championship', ...local('State university fieldhouse'), banked: true, n: 14, teams: 11, lvl: 8, depth: 3, double: true, champ: 'State', qualify: { top: 3, std: 'nats' } }),
      T(9),
      M(10, { key: 'inbni', name: 'New Balance Nationals Indoor', course: 'tracknb', n: 16, teams: 40, lvl: 16, depth: 2, champ: 'National', needs: 'istate' }),
    ];
  }
  if (c.tier === 'college') {
    const prog = K.program(c) || PROGRAMS[0];
    const conf = conferenceOf(prog);
    const members = confMembers(prog, c.sex);
    const host = PROGRAMS.find((p) => p.id === members[(c.season + 1) % Math.max(1, members.length)]) || prog;
    return [
      T(1),
      M(2, { key: 'iopen', name: `${prog.name} Indoor Opener`, course: 'tyson', venue: { name: `${prog.name} fieldhouse`, place: prog.region }, local: true, n: 14, teams: 10, lvl: -1, open: true, double: true, pool: 'home' }),
      T(3),
      M(4, { key: 'ityson', name: 'Tyson Invitational', course: 'tyson', n: 16, teams: 20, lvl: 5, open: true, big: true }),
      T(5),
      // BU's fast banked track in mid-February: where the season's marks are run
      M(6, { key: 'ivalentine', name: 'David Hemery Valentine Invitational', course: 'bu', n: 16, teams: 24, lvl: 6, open: true, big: true }),
      T(7),
      M(8, { key: 'iconf', name: `${conf?.short || 'Conference'} Indoor Championships`, course: 'tyson', venue: { name: `${host.name} indoor track`, place: host.region }, local: true, banked: true, n: 14, teams: 12, lvl: 4, depth: 2, double: true, champ: 'Conference', pool: 'conf' }),
      T(9),
      // the top 16 on the national list in each event; the mile has a final of 10
      M(10, { key: 'incaa', name: 'NCAA Indoor Championships', course: 'tyson', n: { [MILE]: 10, 3000: 16, 5000: 16 }, teams: 24, lvl: 9, depth: 2, double: true, champ: 'NCAA', needs: 'ilist', pool: 'best' }),
    ];
  }
  return [
    T(1),
    M(2, { key: 'inbgp', name: 'New Balance Indoor Grand Prix', course: 'tracknb', offer: [MILE, 3000], n: 12, teams: 12, lvl: 1, depth: 2, big: true, intl: true }),
    T(3),
    // the Wanamaker Mile, the 3000 and the two mile
    M(4, { key: 'imillrose', name: 'Millrose Games', course: 'armory', offer: [MILE, 3000, TWO_MILE], n: 12, teams: 12, lvl: 1, depth: 2, big: true, intl: true }),
    T(5),
    M(6, { key: 'ivalentine', name: 'David Hemery Valentine Invitational', course: 'bu', offer: [MILE, 3000, 5000], n: 14, teams: 8, lvl: 0, clubs: true }),
    T(7),
    // the US championships run a 1500 and a 3000; the top two go to the World Indoors
    M(8, { key: 'iusa', name: 'US Indoor Championships', course: 'abq', offer: [1500, 3000], n: 12, teams: 3, lvl: 2, depth: 2, clubs: true, champ: 'National', qualify: { top: 2 } }),
  ];
}

// an invitation-only race (the Millrose high school mile): a mile or 1600 PR under the
// state standard, the 3200 or two mile under it, or a top-three state finish
export function invited(c) {
  if (c.tier !== 'hs') return true;
  const div = K.divFor(c.tier, c.sex), prs = c.track?.prs || {}, std = INDOOR_STANDARDS.state[div];
  const under = (ev, lim) => prs[ev]?.time && prs[ev].time <= lim;
  return under(MILE, std[MILE]) || under(1600, std[MILE] / 1.016) || under(TWO_MILE, std[TWO_MILE]) || under(3200, std[TWO_MILE] / 1.016)
    || c.history.some((h) => (h.key === 'tstate' || h.key === 'state') && h.place && h.place <= 3);
}

// a meet's version of your event: the nearest distance it holds
export const offered = (meet, ev) => (meet.offer ? meet.offer.reduce((a, b) => (Math.abs(b - ev) < Math.abs(a - ev) ? b : a)) : ev);

// --- in and out of the season -----------------------------------------------------------
export function canStartIndoor(c) { return c.part !== 'track' && !c.phase && c.wi >= (c.sched?.length ?? 0) && hasIndoor(c); }

// A short winter break after cross country, then the indoor season.
export function startIndoor(c, events, { ensureTrack, suggest }) {
  if (!canStartIndoor(c)) return false;
  const t = ensureTrack(c);
  const evs = indoorEvents(c);
  const pick = [...new Set((events || []).map(Number).filter((e) => evs.includes(e)))].slice(0, 2);
  t.ievents = pick.length ? pick : suggest(c);
  t.season = 'indoor';
  c.part = 'track'; c.wi = 0; c.qual = {}; c.weekInjured = null; t.cur = null;
  const a = c.ath;
  a.injury = Math.max(0, (a.injury || 0) - 2);
  a.fatigue = Math.min(a.fatigue ?? 0.2, 0.35);
  a.fitness = clamp((a.fitness ?? 0.5) * 0.96, 0.3, 1.3);
  for (const m of [...c.mates, ...c.rivals.map((rv) => rv.ath)]) { m.injury = Math.max(0, (m.injury || 0) - 2); m.fatigue = Math.min(m.fatigue ?? 0.2, 0.35); }
  c.sched = indoorSchedule(c);
  K.note(c, `Two weeks off, then the indoor season. Your event${t.ievents.length > 1 ? 's' : ''}: ${t.ievents.map(eventName).join(' and ')}.`, 'good');
  K.saveCareer(c);
  return true;
}
// the indoor season is over: the outdoor season can start (see track.js canStartTrack)
export const indoorDone = (c) => isIndoor(c) && !c.phase && c.wi >= (c.sched?.length ?? 0);

// a save from before the indoor season, or a damaged one
export function ensureIndoor(c, t) {
  if (t.season !== 'indoor' && t.season !== 'outdoor') t.season = 'outdoor';
  const evs = indoorEvents(c);
  t.ievents = [...new Set((Array.isArray(t.ievents) ? t.ievents : []).map(Number).filter((e) => evs.includes(e)))].slice(0, 2);
  if (!t.ievents.length) t.ievents = [evs[0]];
  if (t.season === 'indoor' && !(c.sched || []).some((e) => e.meet?.indoor)) t.season = 'outdoor';
  return t;
}
