// Career mode: the winter indoor season, on 200 m ovals, between cross country and the
// outdoor track season. Only some places have one:
//   High school: the Northeast and the Midwest, where winter track is a school sport with
//     league and state indoor meets. The West and Northwest keep a winter break.
//   College: programs whose conference holds an indoor championship (every conference in
//     the game except the Pac-12, whose schools have no conference indoor meet).
//   Pros: an optional run of meets (the New Balance Indoor Grand Prix, the Millrose Games,
//     the Valentine Invitational at BU, then the US Indoor Championships). Skip it and the
//     winter is a break.
// The season is a track season (c.part 'track') with c.track.season 'indoor'; its races
// are kept in the history with `indoor: true`, so indoor and outdoor season bests and
// qualifying lists stay apart (personal records are per event, wherever they were run).

import { markStart } from './howFar.js';
import { clamp, hashStr } from '../util.js';
import { INDOOR_EVENTS, MILE, TWO_MILE } from '../data/indoor.js';
import { eventIn } from '../data/courses.js';
import { teamPool } from './fields.js';
import { stateTeams } from './homeState.js';
import { stateName } from './hsLeague.js';
import { PROGRAMS, DIVISIONS, conferenceOf, confAt, confIn, seasonHas, divOf, divName } from './programs.js';
import * as K from './career.js';
import { at } from './netCheck.js';

/**
 * @typedef {import('./career.js').Career} Career
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').SchedEntry} SchedEntry
 * @typedef {import('./career.js').TrackState} TrackState
 * @typedef {Pick<Career, 'tier'|'sex'|'season'|'region'|'state'|'seed'|'team'> & {prog?:string|null}} CalOf
 *   what a calendar is drawn up from (a career, or a team career's or a manager's stand-in)
 * @typedef {'state'|'nats'|'ncaa'|'pro'} Std
 */

// --- who has one ----------------------------------------------------------------------
export const INDOOR_HS_REGIONS = ['Northeast', 'Midwest'];
export const NO_INDOOR_CONFS = ['pac12'];
/** @param {CalOf} c */
export function hasIndoor(c) {
  switch (c.tier) {
    case 'hs': return INDOOR_HS_REGIONS.includes(c.region);
    case 'college': { const p = K.program(c); return !!p && !NO_INDOOR_CONFS.includes(p.conf) && !DIVISIONS[p.div].noIndoor; }
    case 'pro': return true;
  }
}
/** @param {Career} c */
export const isIndoor = (c) => c.part === 'track' && c.track?.season === 'indoor';
/** @param {Pick<Career, 'tier'>} c @returns {number[]} */
export const indoorEvents = (c) => INDOOR_EVENTS[c.tier];
// why there is no indoor season, in a line for the season-end page
/** @param {CalOf} c */
export function noIndoorWhy(c) {
  if (c.tier === 'hs') return `No winter track in ${c.region === 'California' ? '' : 'the '}${c.region}.`;
  if (c.tier !== 'college') return '';
  const p = K.program(c), D = p && DIVISIONS[p.div];
  if (D?.noIndoor) return `${D.label} schools have no indoor season.`;
  return `${conferenceOf(K.program(c) ?? PROGRAMS[0]).short} has no indoor season.`;
}

// Qualifying marks, in seconds. Indoor tracks run about 1% slower than outdoors, and the
// NCAA takes only the top 16 in each event, so its list is harder to get onto than the
// outdoor First Round's top 48 per region. A 1600 is the mile less 0.6%, a 3200 the two
// mile less 0.6%, and a 1000 about 1.31 times an 800.
/** @type {Record<Std, Record<string, Record<number, number>>>} */
export const INDOOR_STANDARDS = {
  state: { // 4:30 / 9:47, 5:17 / 11:23
    hsB: { 800: 118, 1000: 156, 1600: 268, [MILE]: 270, 3200: 583, [TWO_MILE]: 587 },
    hsG: { 800: 138, 1000: 182, 1600: 315, [MILE]: 317, 3200: 679, [TWO_MILE]: 683 },
  },
  nats: { // 4:20 / 9:25, 5:03 / 10:55
    hsB: { 800: 115, 1000: 151, 1600: 258, [MILE]: 260, 3200: 561, [TWO_MILE]: 565 },
    hsG: { 800: 133, 1000: 175, 1600: 301, [MILE]: 303, 3200: 651, [TWO_MILE]: 655 },
  },
  // about 16th on the national list
  ncaa: {
    colM: { 800: 109.5, [MILE]: 243, 3000: 490, 5000: 845 }, colW: { 800: 127.5, [MILE]: 281, 3000: 561, 5000: 975 },
  },
  // a national-class mark
  pro: { proM: { 800: 107, [MILE]: 236, 3000: 458, 5000: 796 }, proW: { 800: 123, [MILE]: 273, 3000: 535, 5000: 940 } },
};
/** @type {Record<Std, string>} */
export const INDOOR_STD_LABEL = {
  state: 'state indoor', nats: 'New Balance Nationals', ncaa: 'NCAA Indoor', pro: 'national-class',
};
/** @type {Record<import('./career.js').Tier, Std>} */
const TIER_STD = { hs: 'state', college: 'ncaa', pro: 'pro' };
/** @param {Career} c @param {number} ev */
export function indoorStd(c, ev) {
  const div = at(INDOOR_STANDARDS[TIER_STD[c.tier]], K.divFor(c.tier, c.sex));
  return div && at(div, ev);
}

// --- the calendar ----------------------------------------------------------------------
/** @param {number} week @returns {SchedEntry} */
const T = (week) => ({ week, type: 'train' });
/** @param {number} week @param {Omit<Meet, 'track'|'indoor'>} meet @returns {SchedEntry} */
const M = (week, meet) => ({
  week, type: 'meet', meet: { track: true, indoor: true, double: false, depth: 1, ...meet },
});
// What each meet holds (`offer`; a meet without one holds every event you can pick). High
// school meets near home run the 800, 1000, 1600 and 3200; the Millrose Games put a high
// school mile on the card, and New Balance Nationals Indoor runs the 800, the mile and the
// two mile. `relays`: the relays a meet holds, which your school runs (see careerRelay.js).
const HS_LOCAL = [800, 1000, 1600, 3200], HS_NATS = [800, MILE, TWO_MILE];

/** @param {CalOf} c @returns {SchedEntry[]} */
export function indoorSchedule(c) {
  switch (c.tier) {
    case 'hs': return hsSchedule(c);
    case 'college': return collegeSchedule(c);
    case 'pro': return [
      T(1),
      M(2, {
        key: 'inbgp', name: 'New Balance Indoor Grand Prix', course: 'tracknb', offer: [MILE, 3000], n: 12, teams: 12,
        lvl: 1, depth: 2, big: true, intl: true,
      }),
      T(3),
      // the Wanamaker Mile, the 3000 and the two mile
      M(4, {
        key: 'imillrose', name: 'Millrose Games', course: 'armory', offer: [MILE, 3000, TWO_MILE], n: 12, teams: 12,
        lvl: 1, depth: 2, big: true, intl: true,
      }),
      T(5),
      M(6, {
        key: 'ivalentine', name: 'David Hemery Valentine Invitational', course: 'bu', offer: [MILE, 3000, 5000], n: 14,
        teams: 8, lvl: 0, clubs: true,
      }),
      T(7),
      // the US championships run a 1500 and a 3000; the top two go to the World Indoors
      M(8, {
        key: 'iusa', name: 'US Indoor Championships', course: 'abq', offer: [1500, 3000], n: 12, teams: 3, lvl: 2,
        depth: 2, clubs: true, champ: 'National', qualify: { top: 2 },
      }),
    ];
  }
}
/** @param {CalOf} c */
function hsSchedule(c) {
  const reg = c.region || 'Northeast';
  const st = c.state ?? '', others = (st ? stateTeams(st) : teamPool('hs', reg)).filter((t) => t.name !== c.team.name);
  const host = others.at(hashStr(c.seed + ':i:' + c.season) % Math.max(1, others.length)) ?? { name: 'County' };
  /** @param {string} name */
  const local = (name) => ({ course: 'tracknb', venue: { name, place: st ? stateName(st) : reg }, local: true, ...(st ? { st } : {}) });
  const home = local(`${host.name} fieldhouse`);
  return [
    T(1),
    M(2, {
      key: 'iopen', name: `${c.team.name} Winter Opener`, ...home, offer: HS_LOCAL, n: 10, teams: 4, lvl: -2,
      double: true,
    }),
    T(3),
    // the Millrose Games put a high school mile on the Armory's card every year
    reg === 'Northeast'
      ? M(4, {
        key: 'imillrose', name: 'Millrose Games', course: 'armory', offer: [MILE], n: 12, teams: 30, lvl: 9, big: true,
        invite: true,
      })
      : M(4, {
        key: 'iinvite', name: `${host.name} Indoor Invitational`, ...home, offer: HS_LOCAL, n: 14, teams: 11, lvl: 2,
        double: true,
      }),
    T(5),
    M(6, {
      key: 'iconf', name: 'League indoor championship', ...home, offer: HS_LOCAL, n: 12, teams: 8, lvl: 1,
      double: true, champ: 'League',
    }),
    T(7),
    M(8, {
      key: 'istate', name: 'State indoor championship', ...local('State university fieldhouse'), banked: true,
      offer: HS_LOCAL, n: 14, teams: 11, lvl: 8, depth: 3, double: true, champ: 'State',
      qualify: { top: 3, std: 'nats' }, relays: ['4x800'], relayLvl: 1,
    }),
    T(9),
    M(10, {
      key: 'inbni', name: 'New Balance Nationals Indoor', course: 'tracknb', offer: HS_NATS, n: 16, teams: 40, lvl: 16,
      depth: 2, champ: 'National', needs: 'istate', relays: ['dmr', '4x800'], relayLvl: 4,
    }),
  ];
}
/** @param {CalOf} c */
function collegeSchedule(c) {
  const prog = K.progById(c.prog) ?? PROGRAMS[0];
  const conf = confAt(prog, c.sex);
  const members = confIn(prog, c.sex, seasonHas(/** @type {Parameters<typeof seasonHas>[0]} */ (/** @type {unknown} */ (c))));
  const host = PROGRAMS.find((p) => p.id === members[(c.season + 1) % Math.max(1, members.length)]) ?? prog;
  return [
    T(1),
    M(2, {
      key: 'iopen', name: `${prog.name} Indoor Opener`, course: 'tyson', venue: { name: `${prog.name} fieldhouse`,
        place: prog.region }, local: true, n: 14, teams: 10, lvl: -1, open: true, double: true, pool: 'home',
    }),
    T(3),
    M(4, {
      key: 'ityson', name: 'Tyson Invitational', course: 'tyson', n: 16, teams: 20, lvl: 5, open: true, big: true,
    }),
    T(5),
    // BU's fast banked track in mid-February: where the season's marks are run
    M(6, {
      key: 'ivalentine', name: 'David Hemery Valentine Invitational', course: 'bu', n: 16, teams: 24, lvl: 6,
      open: true, big: true,
    }),
    T(7),
    M(8, {
      key: 'iconf', name: `${conf.short} Indoor Championships`, course: 'tyson',
      venue: { name: `${host.name} indoor track`, place: host.region }, local: true, banked: true, n: 14, teams: 12,
      lvl: 4, depth: 2, double: true, champ: 'Conference', pool: 'conf', relays: ['dmr', '4x800'], relayLvl: 2,
    }),
    T(9),
    // the top 16 on the national list in each event; the mile has a final of 10
    M(10, {
      key: 'incaa', name: divName('NCAA Indoor Championships', divOf(prog)), course: 'tyson', n: { 800: 8, [MILE]: 10, 3000: 16, 5000: 16 },
      teams: 24, lvl: 9, depth: 2, double: true, champ: 'NCAA', needs: 'ilist', pool: 'best', relays: ['dmr'],
      relayLvl: 5,
    }),
  ];
}

// an invitation-only race (the Millrose high school mile): a mile or 1600 PR under the
// state standard, the 3200 or two mile under it, or a top-three state finish
/** @param {Career} c */
export function invited(c) {
  if (c.tier !== 'hs') return true;
  const prs = c.track?.prs ?? {}, std = INDOOR_STANDARDS.state[K.divFor(c.tier, c.sex)];
  /** @param {number} ev @param {number} lim */
  const under = (ev, lim) => { const t = at(prs, ev)?.time; return !!t && t <= lim; };
  return under(MILE, std[MILE]) || under(1600, std[MILE] / 1.016) || under(TWO_MILE, std[TWO_MILE])
    || under(3200, std[TWO_MILE] / 1.016)
    || c.history.some((h) => (h.key === 'tstate' || h.key === 'state') && !!h.place && h.place <= 3);
}

// a meet's version of your event: the nearest distance it holds
/** @param {Meet} meet @param {number} ev */
export const offered = (meet, ev) => (meet.offer
  ? meet.offer.reduce((a, b) => (Math.abs(b - ev) < Math.abs(a - ev) ? b : a)) : ev);

// What you'd run at each meet of the season for an event, in a line for the event picker:
// "1600 m at the opener, the invitational, league and state; the mile at Millrose (invitation
// only) and nationals".
/** @type {Record<string, string>} */
const SHORT = {
  iopen: 'the opener', iinvite: 'the invitational', imillrose: 'Millrose', istate: 'state', inbni: 'nationals',
  ityson: 'Tyson', ivalentine: 'BU', incaa: 'the NCAA meet', inbgp: 'the Grand Prix', iusa: 'the US champs',
};
/** @param {string[]} xs */
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** @param {Career} c @param {Meet} m */
const shortName = (c, m) => {
  if (m.key === 'iconf') return c.tier === 'hs' ? 'league' : 'conference';
  return at(SHORT, m.key) ?? m.name;
};
/** @param {number} x */
const distName = (x) => {
  if (x === MILE) return 'the mile';
  return x === TWO_MILE ? 'the two mile' : `${x} m`;
};
/** @param {SchedEntry[]} sched */
const meetsOf = (sched) => sched.flatMap((e) => (e.type === 'meet' ? [e.meet] : []));
/** @param {Career} c @param {number} ev @param {SchedEntry[]} [sched] */
export function meetEventsLine(c, ev, sched = indoorSchedule(c)) {
  /** @type {Map<number, string[]>} */
  const by = new Map();
  for (const m of meetsOf(sched)) {
    const x = offered(m, ev), nm = shortName(c, m) + (m.invite ? ' (invitation only)' : '');
    by.set(x, [...(by.get(x) ?? []), nm]);
  }
  if (by.size === 1 && by.has(ev)) return 'Every meet has it.';
  const parts = [...by].map(([x, ms]) => `${distName(x)} at ${and(ms)}`);
  return parts.join('; ').replace(/^./, (ch) => ch.toUpperCase()) + '.';
}
// the relays your level runs indoors, and where, in a line
/** @type {Record<string, string>} */
const RELAY_NAME = { dmr: 'distance medley', '4x800': '4×800' };
/** @param {Career} c @param {SchedEntry[]} [sched] */
export function relaysLine(c, sched = indoorSchedule(c)) {
  const ms = meetsOf(sched).filter((m) => m.relays?.length);
  if (!ms.length) return '';
  /** @param {Meet} m */
  const where = (m) => `${and((m.relays ?? []).map((k) => at(RELAY_NAME, k) ?? k))} at ${shortName(c, m)}`;
  return `Relays: ${ms.map(where).join('; ')}.`;
}

// --- in and out of the season -----------------------------------------------------------
// (while a save is brought up to date, its calendar may not be there yet)
/** @param {Career} c @returns {Partial<SchedEntry & {meet:Meet}>[]} */
const schedOf = (c) => (Array.isArray(c.sched) ? c.sched : []);
/** @param {Career} c */
export const canStartIndoor = (c) => c.part !== 'track' && !c.phase && c.wi >= schedOf(c).length && hasIndoor(c);

// (old saves' athletes may lack a number)
/** @param {unknown} x @param {number} d */
const or = (x, d) => (typeof x === 'number' ? x : d);
// A short winter break after cross country, then the indoor season.
/**
 * @param {Career} c @param {unknown} events the events picked
 * @param {{ensureTrack:(c:Career) => TrackState, suggest:(c:Career) => number[]}} how
 */
export function startIndoor(c, events, { ensureTrack, suggest }) {
  if (!canStartIndoor(c)) return false;
  const t = ensureTrack(c);
  const evs = indoorEvents(c);
  const pick = [...new Set((Array.isArray(events) ? events : []).map(Number).filter((e) => evs.includes(e)))];
  t.ievents = pick.length ? pick.slice(0, 4) : suggest(c);
  t.season = 'indoor';
  c.part = 'track'; c.wi = 0; c.qual = {}; c.weekInjured = null; t.cur = null;
  const a = c.ath;
  a.injury = Math.max(0, (a.injury || 0) - 2);
  K.syncBody(c);
  if (a.body) K.calmBody(a, 0.4, 'track');
  a.fatigue = Math.min(or(a.fatigue, 0.2), 0.35);
  a.fitness = clamp(or(a.fitness, 0.5) * 0.96, 0.3, 1.3);
  for (const m of [...c.mates, ...c.rivals.map((rv) => rv.ath)]) {
    m.injury = Math.max(0, (m.injury || 0) - 2); m.fatigue = Math.min(or(m.fatigue, 0.2), 0.35);
  }
  c.sched = indoorSchedule(c);
  markStart(c);
  K.note(c, `Indoor season, the ${t.ievents.map(eventIn).join(' and ')}.`, 'good');
  K.saveCareer(c);
  return true;
}
// the indoor season is over: the outdoor season can start (see track.js canStartTrack)
/** @param {Career} c */
export const indoorDone = (c) => isIndoor(c) && !c.phase && c.wi >= schedOf(c).length;

// a save from before the indoor season, or a damaged one
/** @param {Career} c @param {{season?:unknown, ievents?:unknown}} t the career's track state */
export function ensureIndoor(c, t) {
  if (t.season !== 'indoor' && t.season !== 'outdoor') t.season = 'outdoor';
  const evs = indoorEvents(c);
  const ok = [...new Set((Array.isArray(t.ievents) ? t.ievents : []).map(Number).filter((e) => evs.includes(e)))];
  t.ievents = ok.length ? ok.slice(0, 4) : [evs.includes(MILE) ? MILE : evs[0]];
  if (t.season === 'indoor' && !schedOf(c).some((e) => e.meet?.indoor)) t.season = 'outdoor';
  return t;
}
