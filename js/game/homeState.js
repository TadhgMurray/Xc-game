// The state a high school career is run in: its schools, its courses, and the way to its State meet as that state really does it
// (js/data/stateWays.js, from the state associations' own handbooks). Where no official number was found, the plain rule every
// state had before stands in, and `plain` says so. A career from before states has no `state`, and none of this touches it.

import { STATE_WAYS } from '../data/stateWays.js';
import { COURSES } from '../data/courses.js';
import { clamp, fmtTime, hashStr, ordinal } from '../util.js';
import { LATE_STATES, REGION_STATES } from './regions.js';
import { stateField } from './stateField.js';
import * as HL from './hsLeague.js';

/** @typedef {import('./career.js').Team} Team */
/** @typedef {import('./career.js').Sex} Sex */
/** @typedef {import('./career.js').Qualify} Qualify */
/** @typedef {import('../data/stateWays.js').Many} Many */
/** A round on the way to State, or State itself's way in. @typedef {{ name: string, champ: string, qualify: Qualify }} Round */

/** Every state, by name: [postal code, name, region]. @type {[string, string, string][]} */
export const ALL_STATES = [...Object.entries(REGION_STATES), ...Object.entries(LATE_STATES)].flatMap(([r, list]) => list.map(([k, n]) => /** @type {[string, string, string]} */ ([k, n, r])))
  .sort((a, b) => a[1].localeCompare(b[1]));
/** @param {string} code */
export const stateName = (code) => ALL_STATES.find(([k]) => k === code)?.[1] ?? code;
/** @param {string | null | undefined} code */
export const regionOfState = (code) => ALL_STATES.find(([k]) => k === code)?.[2] ?? null;

// --- its schools ---------------------------------------------------------------------
/** A state's schools to pick from, by name (not a made-up one that says a word twice: Woodwood). @param {string} code */
export const schoolsIn = (code) => HL.everySchool().filter((s) => s.state === code && !/^(\w+)\1\b/i.test(s.name)).sort((a, b) => a.name.localeCompare(b.name));
/** @param {HL.School} s @returns {Team} */
const teamOf = (s) => ({ id: s.id, name: s.name, short: s.short, colors: s.colors, region: s.region });
/** The teams a state's meet draws on: the school's own conference, or the whole state. @param {string} code @param {string} [school] @returns {Team[]} */
export function stateTeams(code, school) {
  const conf = school ? HL.schoolById(school)?.conf : null;
  return HL.everySchool().filter((s) => s.state === code && (conf == null || s.conf === conf)).map(teamOf);
}
/** The teams for a meet of a state's (none: not one, or an older save's). @param {{ st?: string, key: string }} meet @param {string} school */
export const meetTeams = (meet, school) => (meet.st ? stateTeams(meet.st, ['conf', 'tconf', 'iconf'].includes(meet.key) ? school : undefined) : null);

// --- its courses ---------------------------------------------------------------------
/** @type {Record<string, string[]> | null} */
let byState = null;
/** The game's cross country courses in a state. @param {string} code */
function coursesIn(code) {
  if (!byState) {
    byState = {};
    for (const c of COURSES) {
      const name = c.country === 'USA' && !c.track && !c.indoor ? c.place?.split(', ').pop() : null;
      const k = name && ALL_STATES.find((s) => s[1] === name)?.[0];
      if (k) (byState[k] ??= []).push(c.id);
    }
  }
  return byState[code] ?? [];
}
/**
 * Where a school races: three courses for its season (its own state's, or the region's where the state has none), and State's.
 * @param {string} code @param {string} school @param {{ invite: string, conf: string, state: string, big: string }} R the region's (big: its big invitational is there already)
 */
export function homeCourses(code, school, R) {
  const state = STATE_WAYS[code]?.course ?? coursesIn(code)[0] ?? R.state;
  const all = coursesIn(code).filter((id) => id !== state), but = all.filter((id) => id !== R.big), own = but.length ? but : all, k = own.length ? hashStr(school) % own.length : 0;
  const list = own.length ? [...own.slice(k), ...own.slice(0, k)] : [R.invite, R.conf];
  return { state, home: list[0], conf: list[1] ?? list[0], round: list[2] ?? list[0] };
}

// --- the way to State ----------------------------------------------------------------
/** One number for this school's section where the state's sections differ. @param {Many} v @param {string} salt @param {number} plain */
function many(v, salt, plain) {
  if (v == null) return plain;
  return Array.isArray(v) ? v[0] + (hashStr(salt) % (v[1] - v[0] + 1)) : v;
}
// a first round among the schools of one league, whatever the state calls it: it is the league meet itself
const LEAGUE_ROUND = ['TX', 'FL', 'GA', 'LA', 'SC', 'MS'];
/** Is a state's first round the league's own meet? @param {string} code @param {string} name @param {number} rounds */
const isLeague = (code, name, rounds) => /^(Conference|League)\b/.test(name) || (rounds > 1 && LEAGUE_ROUND.includes(code));
/** a round as its winner is called: District champion @param {string} n */
const champOf = (n) => n.replace(/ (Finals|Championships?|championships?|Meet|meets?|Qualifier|qualifier)$/, '').replace(/^State$/, 'Qualifier');
/** A round as the schedule says it. @param {string} n */
const meetName = (n) => (/(Finals|Championships?|championships?|Meet|meets?|Qualifier|qualifier)$/.test(n) ? n : `${n} meet`);

/**
 * The cross country rounds before State, in order. league: the first of them is the league meet. plain: some number isn't the state's own.
 * @param {string} code @param {string} school @returns {{ rounds: Round[], league: boolean, plain: boolean }}
 */
export function xcPath(code, school) {
  const p = STATE_WAYS[code]?.xc;
  const list = p?.rounds ?? [{ name: 'Sectional', teams: null, indiv: null }];
  return { league: isLeague(code, list[0]?.name ?? '', list.length), plain: !p || list.some((r) => r.teams == null && r.indiv == null),
    rounds: list.map((r, i) => ({ name: meetName(r.name), champ: champOf(r.name), qualify: { teams: many(r.teams, `${school}:t${i}`, HL.ADVANCE.sectional),
      indiv: many(r.indiv, `${school}:i${i}`, 10), ...(r.any ? { any: 1 } : {}) } })) };
}

/** The times that got into State before states: about what the 16th best entry runs. @typedef {Partial<Record<number, number>>} Times */
/**
 * The nth best time in a state: on from its State meet's real winner and 8th (stateField.js), or by the plain time where it has no results.
 * @param {string} code @param {Sex} sex @param {Times} base @param {number} ev @param {number} n
 */
function nthTime(code, sex, base, ev, n) {
  const f = stateField(code, { div: sex === 'F' ? 'hsG' : 'hsB', ev }), t = f ? f.eighth + (f.eighth - f.win) * 0.1 * (n - 8) : (base[ev] ?? 0) * (1 + 0.0011 * (n - 16));
  return t ? Math.round(100 * t) / 100 : undefined;
}
/**
 * The track rounds before State. With none, the state goes by time alone, over the season (`alone`).
 * @param {string} code @param {string} school @param {Sex} sex @param {Times} base
 * @returns {{ rounds: Round[], league: boolean, plain: boolean, alone: Qualify | null }}
 */
export function trackPath(code, school, sex, base) {
  const p = STATE_WAYS[code]?.tf;
  // Arizona's rounds only make its list, so the last of them is enough
  let list = p?.rounds ?? [{ name: 'Sectional', top: null }];
  if (p?.list && list.every((r) => r.top == null)) list = list.slice(-1);
  const last = timesIn(code, p, sex, base), alone = !list.length;
  const rounds = list.map((r, i) => {
    const end = i === list.length - 1, byTime = !!p?.list || p?.std?.use === 'only';
    let unknown = 6;
    if (end) unknown = byTime ? 0 : 4;
    const top = r.top && typeof r.top === 'object' && !Array.isArray(r.top) ? r.top : many(/** @type {Many} */ (r.top), `${school}:p${i}`, unknown);
    return { name: meetName(r.name), champ: champOf(r.name), qualify: /** @type {Qualify} */ ({ top, ...(end ? last : {}) }) };
  });
  return { rounds, league: isLeague(code, list[0]?.name ?? '', list.length), alone: alone ? { top: 0, ...last } : null,
    plain: !p || (list.some((r) => r.top == null) && !p.list && p.std?.use !== 'only') };
}
/**
 * The times that count at the last round. times: this fast gets in, whatever the place (the state's own standard, or about the
 * last time that makes its list or its extra places by time). min: a place counts only with this. best: the season's best counts.
 * @param {string} code @param {import('../data/stateWays.js').StateWay['tf'] | undefined} p @param {Sex} sex @param {Times} base @returns {Qualify}
 */
function timesIn(code, p, sex, base) {
  if (!p) return { times: { ...base } };
  const std = p.std?.[sex === 'F' ? 'hsG' : 'hsB'] ?? {}, use = p.std?.use;
  /** @type {Record<number, number>} */
  const times = {};
  /** @type {Record<number, number>} */
  const min = {};
  for (const ev of [800, 1600, 3200]) {
    const own = std[ev], by = p.list ?? (p.wild ? clamp(8 + p.wild, 9, 24) : 0), cut = by ? nthTime(code, sex, base, ev, by) : undefined;
    if (use === 'both' && own) min[ev] = own;
    const t = use === 'also' ? Math.max(own ?? 0, cut ?? 0) : Math.min(own && (use === 'only' || cut) ? own : Infinity, cut ?? Infinity);
    if (t && t < Infinity) times[ev] = t;
  }
  // a round whose places nobody gives keeps the times every state had before, too
  if (!Object.keys(times).length && p.rounds.at(-1)?.top === null) Object.assign(times, base);
  return { times, ...(Object.keys(min).length ? { min } : {}), ...(p.list || !p.rounds.length ? { best: 1 } : {}), ...(p.std?.max ? { next: p.std.max } : {}) };
}

// --- in words ------------------------------------------------------------------------
const plural = (/** @type {number} */ n, /** @type {string} */ one, /** @type {string} */ more) => (n === 1 ? one : `${n} ${more}`);
/** a time to beat: whole seconds, or tenths where it has them @param {number} t */
const mark = (t) => fmtTime(t, Math.abs(t - Math.round(t)) < 0.005 ? 0 : 2);
/** Who goes on from a cross country meet, in a line. @param {{ st?: string, qualify?: Qualify, track?: boolean }} meet */
function xcWay({ qualify: q }) {
  if (!q) return '';
  const teams = q.teams ? `${plural(q.teams, 'the winning team', 'teams')}` : '', n = q.indiv ?? 0;
  const ind = n ? `the first ${plural(n, 'runner', 'runners')}${q.any ? '' : ' from other teams'}` : '';
  const who = [teams && (q.teams === 1 ? teams : `the top ${teams}`), ind].filter(Boolean).join(' and ');
  return `${who[0].toUpperCase()}${who.slice(1)} ${q.teams === 1 && !n ? 'goes' : 'go'} on.`;
}
/** Who goes on from a track meet, in an event. @param {{ qualify?: Qualify }} meet @param {number} ev */
function trackWay({ qualify: q }, ev) {
  if (!q) return '';
  const top = (typeof q.top === 'object' ? q.top[ev] : q.top) ?? 3, t = q.times?.[ev], min = q.min?.[ev];
  const time = t ? `${mark(t)}${q.best ? ' this season' : ''}` : '';
  if (!top) return time ? `${time.replace(' this', ' any time this')} gets you to State.` : '';
  const place = `${top === 1 ? 'The winner goes' : `The top ${top} go`} on${min ? ` with ${mark(min)} or faster` : ''}`;
  if (time && q.next) return `${place}. So does ${ordinal(top + 1)} place with ${time} or faster.`;
  return time ? `${place}. So does anyone who runs ${time}.` : `${place}.`;
}
/**
 * Who goes on from a state's meet ('' for any other: an older save's, or one nobody goes on from).
 * @param {import('./career.js').Meet} meet @param {number | null} [ev]
 */
export function wayLine(meet, ev = null) {
  if (!meet.st || !meet.qualify || meet.qualify.std) return '';
  if (!meet.track) return xcWay(meet);
  return ev ? trackWay(meet, ev) : '';
}
/**
 * State missed in cross country, and what it would have taken: the last place and time that got through on their own, the last team.
 * @param {string} meet @param {Qualify} q @param {{ me: { place: number, time: number } | null, team: number | null, last: { place: number, time: number } | null }} r
 */
export function missedState(meet, q, { me, team, last }) {
  const you = me ? `you were ${ordinal(me.place)} in ${fmtTime(me.time)}` : "you didn't run", were = team ? ` and the team was ${ordinal(team)}` : '';
  let top = q.teams ? `a top ${q.teams} team` : '';
  if (q.teams === 1) top = 'a team win';
  const need = [last ? `${ordinal(last.place)} place in ${fmtTime(last.time)}` : '', top].filter(Boolean).join(', or ');
  return `You didn't make State. At the ${meet} ${you}${were}.${need ? ` It took ${need}.` : ''}`;
}
/** Why this week's meet isn't yours, when it's State or a round before it ('': no real state's, or another reason).
 * @param {{ qual: Record<string, unknown>, sched: import('./career.js').SchedEntry[] }} c @param {import('./career.js').Meet} meet */
export function whyNotState(c, meet) {
  if (!meet.st) return '';
  for (let need = meet.needs, k = 0; need && k < 6; k++) {
    const miss = c.qual[`${need}Miss`];
    if (miss) return String(miss);
    const e = c.sched.find((x) => x.type === 'meet' && x.meet.key === need);
    need = e?.type === 'meet' ? e.meet.needs : undefined;
  }
  return '';
}
/** The class a career races in, by its state's own name for it: the largest, whose rules these are. @param {string} code @param {boolean} track */
export const stateClass = (code, track) => STATE_WAYS[code]?.[track ? 'tf' : 'xc']?.cls ?? null;
/** The way to State for the new career page: a line each for cross country and track. @param {string} code */
export function wayTo(code) {
  const x = xcPath(code, ''), t = trackPath(code, '', 'M', { 1600: 266 });
  const line = (/** @type {Round[]} */ rounds, /** @type {string} */ none) => (rounds.length ? rounds.map((r) => r.champ).join(', then ') : none);
  return { xc: line(x.rounds, 'open to every school'), track: line(t.rounds, 'by time alone'), plain: x.plain || t.plain };
}
