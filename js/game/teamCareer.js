// Team careers: friends, each on their own device, share one team and race its meets together.
//
// Each friend plays an ordinary career (career.js) for their own runner, kept on their own
// device. What is shared, through the account backend (js/net/teamStore.js), is one row per
// member:
//   { joined, from, owner, ath, ents, set, sheets, team? }
//   ath     the runner as they are now (an entry: name, ratings, form, injury)
//   ents    the runner as they were when they set each recent week (entries by step)
//   set     when they set each recent week: { step: time }
//   sheets  meets this member ran (live or simulated): the race's inputs and its results
//   team    the team itself, only in the creator's row: name, region, school, seed, the deadline
//           rule, the college, and "go" times when the creator moved the week on
//
// The clock. Every week of the team's calendar is a step (0, 1, 2, ...), across seasons. A step
// is closed once every member has set it, or the creator says go, or the deadline passes (a set
// time each day, at least three hours after the week opened). Anyone who set a later step shows
// that the earlier ones are closed. Every device works the clock out from the same rows, so no
// one device has to be online for the team to move on. A member who wasn't there has their weeks
// set by the computer (the coach's plan, or the plan they left) when they come back.
//
// Meets. A meet's race is built from its inputs alone (the team, the step, the division, the
// members' entries and a seed), the same on every device. Whoever runs it (the host of a live
// race, or the first device to simulate it) publishes a sheet: the inputs and every runner's time
// and place. Every member's career records the meet from the sheet, after checking that the
// runner in it is theirs. Team-level outcomes (who qualified) come from the sheet.
//
// The team moves up together: four high school seasons at the creator's school, four college
// seasons at the college the creator picks (or a default), then the pros as a club.
//
// Track. A team made with track seasons (`def.tk`; an older team can turn them on from its next
// season) has an indoor season where the school or college has one and an outdoor season after
// each cross country season, on the team's own calendar, the same for everyone. Each member
// picks their own events. A track meet has a sheet per division and event (`g|div|ev`), raced
// live by whoever is in it or simulated, and one per relay, always simulated: the coach picks the
// four from the members and the computer's teammates. Who runs what, and who qualified for the
// next round, comes from the rows and the sheets, so every phone agrees.
//
// Rivals. Each member's rivals come with their entry for a meet week (`rv`), so every phone puts
// the same rivals in the race, and each member's career keeps the head to head with their own.
// Redshirts are each member's own (`rs`): open meets only, unattached, and the team still turns
// pro together after four college seasons. Transfers aren't offered: the team stays at one college.
//
// Versions. Rows carry `ver` (VER). XC sheets stay v1, so an older game still reads them;
// track sheets are v2, which an older game drops. Track is only turned on for an older team once
// every member's row says they have a game that knows it.
//
// No DOM here, so the tests can import it.


import { RNG, store, hashStr } from '../util.js';
import { rec, at, cleanText, hex, num, int, ATTR, tacticOf, cleanLook, okCode } from './netCheck.js';
import { makeAthlete, ovr } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { DIVISIONS } from '../data/courses.js';
import { HS_TEAMS } from '../data/names.js';
import { migrateHsSchool } from './regions.js';
import { BASE_LEVEL, UNATTACHED, teamFromTuple } from './fields.js';
import { seasonSchedule, collegeCareerSchedule } from './schedule.js';
import { freshness, ensureTrainingState } from './training.js';
import { PROGRAMS, programById, programTeam, programRoster, hasTeam, isFirst, isJuco, asIn, FIRST_ONLY } from './programs.js';
import * as K from './career.js';
import * as T from './track.js';
import * as I from './indoor.js';
import * as CR from './careerRelay.js';
import * as RV from './rivals.js';
import { INDOOR_EVENTS } from '../data/indoor.js';
export * from './teamRace.js';
export * from './teamSheets.js';
import { cleanPast, keepSheets } from './teamPast.js';
import { cleanSheet, sheetKey, allSheets } from './teamSheets.js';
import { wasBefore } from '../sim/forecast.js';

// --- the save and what is shared -------------------------------------------------------------------
// localStorage (harrier.teams) and the rows on the backend: field names are the save format.
/**
 * @typedef {import('./career.js').Career} Career
 * @typedef {import('./career.js').Athlete} Athlete
 * @typedef {import('./career.js').Tier} Tier
 * @typedef {import('./career.js').Sex} Sex
 * @typedef {import('./career.js').Attrs} Attrs
 * @typedef {import('./career.js').Team} Team
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').SchedEntry} SchedEntry
 * @typedef {import('./career.js').QualHow} QualHow
 * @typedef {import('./career.js').TeamLink} TeamLink
 * @typedef {{kind:'daily', at:number} | {kind:'manual'}} DeadlineRule `at`: minutes after midnight UTC
 * @typedef {{from:number, indoor:boolean}} TrackSeasons track seasons from season `from`
 * @typedef {'xc'|'indoor'|'outdoor'} TeamPart
 * @typedef {number|string} EvKey an event in meters, or a relay's key
 * @typedef {{v:1, code:string, name:string, region:string, school:number, seed:number, created:number,
 *   rule:DeadlineRule, college:string|null, go:Record<number, number>, tk?:TrackSeasons, w?:2}} TeamDef
 *   `go`: when the creator moved each step on; w: made since every college was in the game (without it, the first ones only)
 * @typedef {{region:string, college:string, tk?:TrackSeasons, w?:2}} Cal the calendar a member's career keeps
 * @typedef {TeamDef|Cal} CalDef what the calendar is worked out from
 * @typedef {{season:number, wi:number, tier:Tier, part:TeamPart}} StepPos
 */
/**
 * A member's rival, as an entry carries them.
 * @typedef {{id:string, first:string, last:string, age:number, nation?:string, a:Attrs, tactic:string,
 *   look:Record<string, unknown>, hrd?:number, team:Team, ev?:EvKey, usa?:1, ind?:1}} RivalEntry
 * A member's runner as the team sees it. Newer fields (older games drop them): te/ti the outdoor
 * and indoor events, rs redshirting, inv invited to an invitation-only race, sb this track season's
 * bests, hrd hurdling, rv the rivals at the meet, tr the races at a track meet (tu: unattached);
 * set with a meet's inputs: k the member's race of the meet, fr the events it stands for, un unattached.
 * @typedef {{v:1, first:string, last:string, sex:Sex, age:number, tier:Tier, a:Attrs, tactic:string,
 *   look:Record<string, unknown>, form:number, out:0|1, inj:number, ovr:number, g:number, s:number, cls:string,
 *   over:0|1, te:number[], ti:number[], rs?:1, inv?:1, sb?:Record<number, number>, hrd?:number,
 *   rv?:RivalEntry[], tr?:EvKey[], tu?:1, k?:number, fr?:number[], un?:1}} Entry
 */
/**
 * A race's inputs: cross country (v1, one per meet and division) or a track event or relay (v2).
 * @typedef {{g:number, div:import('../sim/types.js').DivKey, seed:number, ents:Record<string, Entry>, players:string[], live:boolean,
 *   at:number, by:string, ez?:1}} InputsBase ez: some races may not be run flat out (easyMeets.js); an older sheet's all are
 * @typedef {InputsBase & ({v:1, ev?:undefined, legs?:undefined} | {v:2, ev:EvKey, legs?:string[]})} Inputs
 * @typedef {{t:number[], p:number[], tp:number, ts:number, nt:number, of:number,
 *   m:Record<string, [number, number]>, q:Record<string, QualHow>, meet?:string}} Results
 *   t, p: every runner's time (1/100 s) and place; m: each member's [place, time]; q: who got through
 * @typedef {Inputs & Results} Sheet a race that has been run
 * @typedef {{v:1, ver:number, joined:number, from:number, owner:string|null, ath:Entry|null,
 *   ents:Record<number, Entry>, set:Record<number, number>, sheets:Record<string, Sheet>, rec:number,
 *   left?:boolean, team?:TeamDef}} Row one per member, shared
 * @typedef {{code:string, uid:string, owner:string, def:TeamDef, c:Career, row:Row, rows:Record<string, Row>,
 *   at:number, dirty:boolean, name?:string, past?:import('./teamPast.js').Season[], seen?:number}} TeamRec one of
 *   this device's teams (`name` once loaded; `past`: what each season came to; `seen`: the last one whose results you've left)
 * @typedef {{g:number, open:number, due:number, set:string[], waiting:string[]}} Clock
 */

export const KEY = 'harrier.teams';
export const MAX_TEAMS = 4, MAX_MEMBERS = 12;
// what this game knows: 2 is track seasons, rivals, redshirts and per-event sheets
const VER = 2;
const KEEP_SET = 60, KEEP_ENTS = 4, KEEP_SHEETS = 16, KEEP_GO = 20;
const SHEET_BYTES = 120000, MAX_SHEETS = 60; // a row's sheets: the newest, up to this size
const MIN_OPEN = 3 * 3600e3; // a deadline never closes a week that opened less than this before it
const DAY = 864e5;
/** @type {Record<string, (string|number)[][]>} */
const HS = HS_TEAMS;
export const DIVS = DIVISIONS;
/** @param {unknown} d @returns {d is import('../sim/types.js').DivKey} */
export const isDiv = (d) => typeof d === 'string' && Object.hasOwn(DIVS, d);

// --- small checks for anything read from the network (netCheck.js) -----------------------------
/** @param {unknown} u @returns {u is string} */
export const okUid = (u) => typeof u === 'string' && /^[A-Za-z0-9_:.~@+-]{2,120}$/.test(u);
/** @param {unknown} o */
export const numKeys = (o) => Object.keys(rec(o) ?? {}).map(Number).filter((k) => Number.isInteger(k) && k >= 0);
// keep the newest n entries of a map keyed by step
/** @template V @param {Record<number, V>} o @param {number} n @returns {Record<number, V>} */
export const newest = (o, n) => Object.fromEntries(numKeys(o).sort((a, b) => b - a).slice(0, n).map((k) => [k, o[k]]));

// --- codes ------------------------------------------------------------------------------------------
export { makeCode as makeTeamCode, cleanCode as cleanTeamCode } from './netCheck.js';
// the athlete id a member's runner has in every team race
/** @param {string} uid */
export const memberId = (uid) => 'tm' + hashStr(String(uid)).toString(36);

// --- the team ---------------------------------------------------------------------------------------
// `track`: indoor and outdoor seasons from the first season (indoor only where there is one)
/**
 * @param {{code:string, name:string, region:string, school?:number, rule:DeadlineRule, seed?:number, now?:number,
 *   track?:boolean, indoor?:boolean}} o
 */
export function newTeamDef({
  code, name, region, school = 0, rule, seed = (Math.random() * 1e9) | 0, now = Date.now(), track = false,
  indoor = true,
}) {
  const tk = track ? { tk: { from: 1, indoor } } : {};
  return cleanDef({ v: 1, code, name, region, school, seed, created: now, rule, college: null, go: {}, w: 2, ...tk }, code);
}
/** @param {unknown} x @param {string} code @returns {TeamDef|null} */
function cleanDef(x, code) {
  const d = rec(x);
  if (d?.code !== code || !okCode(code)) return null;
  // a team from before the Nike regions: an old West school is in California or the Southwest now
  const was = typeof d.region === 'string' ? migrateHsSchool(d.region, int(d.school, 0, 99, 0)) : null;
  const region = was && Object.hasOwn(HS, was.region) ? was.region : null;
  if (!was || !region) return null;
  const p = K.progById(typeof d.college === 'string' ? d.college : null);
  const tk = rec(d.tk);
  return {
    v: 1, code, name: cleanText(d.name, 'Team'), region, school: int(was.idx, 0, HS[region].length - 1, 0),
    seed: int(d.seed, 0, 2 ** 31 - 1, 1), created: num(d.created, 0, 1e14, 0), rule: cleanRule(d.rule),
    college: p && bothTeams(p) ? p.id : null, go: cleanGo(d.go),
    ...(tk ? { tk: { from: int(tk.from, 1, 99, 1), indoor: !!tk.indoor } } : {}), ...(d.w === 2 ? { w: /** @type {const} */ (2) } : {}),
  };
}
/** @param {unknown} x @returns {DeadlineRule} */
function cleanRule(x) {
  const r = rec(x);
  return r?.kind === 'manual' ? { kind: 'manual' } : { kind: 'daily', at: int(r?.at, 0, 1439, 20 * 60) };
}
/** @param {unknown} x @returns {Record<number, number>} */
function cleanGo(x) {
  /** @type {Record<number, number>} */
  const go = {};
  for (const k of numKeys(x)) { const t = num(rec(x)?.[k], 0, 1e14, NaN); if (isFinite(t)) go[k] = t; }
  return newest(go, KEEP_GO);
}
/** @param {import('./career.js').Program} p a program with a men's and a women's team */
const bothTeams = (p) => hasTeam(p, 'M') && hasTeam(p, 'F') && !p.shut;
/** @param {TeamDef} def */
export const schoolOf = (def) => HS[def.region][def.school];
/** @param {number} season @returns {Tier} */
export function tierOf(season) {
  if (season <= 4) return 'hs';
  return season <= 8 ? 'college' : 'pro';
}
// programs the team can go to: those with a men's and a women's team
/** @param {TeamDef} def */
export const collegeChoices = (def) => PROGRAMS.filter((p) => bothTeams(p) && !isJuco(p) && (def.w || isFirst(p.id)));
/** @type {Partial<Record<string, string[]>>} */
const NEAR_NCAA = {
  Northeast: ['Northeast', 'Mid-Atlantic'], California: ['West', 'Mountain'], Northwest: ['West', 'Mountain'],
  Southwest: ['Mountain', 'West'], Midwest: ['Midwest', 'Great Lakes'], Heartland: ['Midwest', 'Great Lakes'],
  South: ['South Central', 'South'], Southeast: ['Southeast', 'South'],
};
/** @param {TeamDef} def */
function defaultCollege(def) {
  const all = PROGRAMS.filter((p) => isFirst(p.id) && bothTeams(p)).filter((p) => p.div === 'D1'), near = all.filter((p) => (NEAR_NCAA[def.region] ?? []).includes(p.region));
  const list = near.length ? near : all;
  return list[hashStr(def.code + ':' + def.seed) % list.length].id;
}
// (a member's calendar always has its college)
/** @param {CalDef} def @returns {string} */
export const collegeOf = (def) => def.college ?? defaultCollege(/** @type {TeamDef} */ (def));
/** the team's college program (the default one if none was picked) @param {TeamDef} def */
export const collegeProg = (def) => {
  const p = asIn(programById(collegeOf(def)), def.w ? null : FIRST_ONLY);
  if (!p) throw new Error(`no program ${collegeOf(def)}`);
  return p;
};
// the creator can pick the college until the last week of senior year opens
/** @param {TeamDef} def @param {number} g */
export const canPickCollege = (def, g) => {
  const p = stepPos(def, g);
  return p.season < 4 || (p.season === 4 && p.wi < LEN.hs - 1);
};

// The team's calendar. Each season is its cross country part, then (with track) an indoor part
// where the school, college or the pros have one and an outdoor part. Parts have fixed lengths.
const LEN = {
  hs: seasonSchedule('hs', 'West', 1).length,
  college: collegeCareerSchedule(PROGRAMS[0], 1, 'F').length,
  pro: seasonSchedule('pro', 'West', 1).length,
};
/** @type {Partial<Record<string, number>>} */
const PLEN = {};
const FIRST = { hs: 1, college: 5, pro: 9 }; // each level's first season
/** @type {TeamDef} a team for the track calendars' lengths */
const ANY_TEAM = {
  v: 1, region: 'Northeast', school: 0, seed: 1, college: PROGRAMS[0].id, code: 'AAAAAA', name: 'x', created: 0,
  rule: { kind: 'manual' }, go: {},
};
/** @param {Tier} tier @param {TeamPart} part */
const partLen = (tier, part) => (part === 'xc' ? LEN[tier]
  : (PLEN[tier + part] ??= teamSchedule(ANY_TEAM, FIRST[tier], 'F', part).length));
// does the team's level have an indoor season (the rule in indoor.js)
/** @param {CalDef} def @param {Tier} tier */
function teamHasIndoor(def, tier) {
  if (tier === 'hs') return I.INDOOR_HS_REGIONS.includes(def.region);
  if (tier === 'college') return !I.NO_INDOOR_CONFS.includes(K.progById(collegeOf(def))?.conf ?? '');
  return true;
}
/** @param {CalDef|null} def @param {number} season @returns {TeamPart[]} */
export function partsOf(def, season) {
  if (!def?.tk || season < def.tk.from) return ['xc'];
  return def.tk.indoor && teamHasIndoor(def, tierOf(season)) ? ['xc', 'indoor', 'outdoor'] : ['xc', 'outdoor'];
}
/** @param {CalDef|null} def @param {number} s */
const seasonLen = (def, s) => partsOf(def, s).reduce((n, p) => n + partLen(tierOf(s), p), 0);
// a stand-in career for the track schedules, the same for every member (they use the school and the seed)
/** @param {TeamDef} def @param {number} season @param {Sex} sex */
function calCareer(def, season, sex) {
  const tier = tierOf(season);
  return {
    tier, sex, season, region: def.region, seed: def.seed, team: teamFor(def, tier, sex),
    prog: tier === 'college' ? collegeOf(def) : null, old: !def.w, ath: null, mates: [], rivals: [], history: [], qual: {},
  };
}
/** @param {TeamDef} def @param {number} season @param {Sex} sex @param {TeamPart} [part] @returns {SchedEntry[]} */
export function teamSchedule(def, season, sex, part = 'xc') {
  switch (part) {
    case 'indoor': return I.indoorSchedule(calCareer(def, season, sex));
    case 'outdoor': return T.trackSchedule(calCareer(def, season, sex));
    case 'xc': break;
  }
  const t = tierOf(season);
  if (t === 'college') return collegeCareerSchedule(collegeProg(def), season, sex, def.w ? null : FIRST_ONLY);
  return seasonSchedule(t, def.region, season);
}
// step -> { season, wi, tier, part }
/** @param {CalDef} def @param {number} g @returns {StepPos} */
export function stepPos(def, g) {
  let s = 1;
  g = Math.max(0, g | 0);
  while (g >= seasonLen(def, s) && s < 60) { g -= seasonLen(def, s); s++; }
  for (const part of partsOf(def, s)) {
    const n = partLen(tierOf(s), part);
    if (g < n) return { season: s, wi: g, tier: tierOf(s), part };
    g -= n;
  }
  return { season: s, wi: g, tier: tierOf(s), part: 'xc' };
}
// (season, week index, part) -> step. Without a team (`def`), the cross-country-only calendar.
/** @param {number} season @param {number} wi @param {TeamPart} [part] @param {CalDef|null} [def] */
export function stepOf(season, wi, part = 'xc', def = null) {
  let g = 0;
  for (let s = 1; s < season; s++) g += seasonLen(def, s);
  for (const p of partsOf(def, season)) { if (p === part) break; g += partLen(tierOf(season), p); }
  return g + wi;
}
/** @param {Career} c @returns {TeamPart} */
function partOfCareer(c) {
  if (c.part !== 'track') return 'xc';
  return c.track?.season === 'indoor' ? 'indoor' : 'outdoor';
}
// the calendar a member's career keeps (the bits of the team that shape it)
/** @param {TeamDef} def @returns {Cal} */
export const calOf = (def) => ({
  region: def.region, college: collegeOf(def), ...(def.tk ? { tk: { ...def.tk } } : {}), ...(def.w ? { w: def.w } : {}),
});
/** @param {Career} c @returns {TeamLink|null} the career's link to its team */
export const linkOf = (c) => (c.mp && 'team' in c.mp ? c.mp : null);
/** @param {Career} c @returns {TeamLink} */
export function mpOf(c) {
  const mp = linkOf(c);
  if (!mp) throw new Error('not a team career');
  return mp;
}
/** @param {Career} c @param {CalDef|null} [def] */
export const careerStep = (c, def = linkOf(c)?.cal) => stepOf(c.season, c.wi, partOfCareer(c), def ?? null);
/** @param {Tier} tier @param {Sex} sex */
export const divOf = (tier, sex) => K.divFor(tier, sex);
/** @param {TeamDef} def @param {number} g @param {Sex} sex @returns {Meet|null} */
export function meetAt(def, g, sex) {
  const p = stepPos(def, g);
  const e = teamSchedule(def, p.season, sex, p.part).at(p.wi);
  return e?.type === 'meet' ? e.meet : null;
}
/** @type {Record<TeamPart, string>} */
export { PART_NAME } from './awards.js';

// the team as it races: the school, the college, or the club (and the national team at pro meets
// that aren't for clubs, as the career has it)
/** @param {TeamDef} def @returns {Team} */
export function clubOf(def) {
  const s = schoolOf(def);
  const short = def.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CLB';
  return { id: 'k' + def.code, name: def.name, short, colors: [String(s[2]), String(s[3])], kitStyle: 'band' };
}
/** @param {TeamDef} def @param {Tier} tier @param {Sex} sex @param {Meet|null} [meet] @returns {Team} */
export function teamFor(def, tier, sex, meet = null) {
  if (tier === 'hs') return { ...teamFromTuple(schoolOf(def), 'h'), region: def.region, kitStyle: 'sash' };
  if (tier === 'college') return { ...programTeam(collegeProg(def), sex), kitStyle: 'stripe' };
  if (meet?.guest) return { ...UNATTACHED };
  if (meet && !meet.clubs) return { ...K.USA_TEAM };
  return clubOf(def);
}
// the computer's runners on the team, the same on every device
/** @param {TeamDef} def @param {Sex} sex @param {number} season @returns {Athlete[]} */
export function teamMates(def, sex, season) {
  const tier = tierOf(season);
  const out = tier === 'college'
    ? programRoster(def.seed, collegeProg(def), sex, season, 11)
    : schoolMates(def, sex, season, tier);
  out.forEach((m, i) => { m.id = `tx${sex}${season}n${i}`; });
  return out;
}
/** @param {TeamDef} def @param {Sex} sex @param {number} season @param {Tier} tier */
function schoolMates(def, sex, season, tier) {
  const rng = new RNG((def.seed ^ hashStr(`mates:${sex}:${season}`)) >>> 0), book = new NameBook();
  const base = tier === 'hs' ? BASE_LEVEL.hs - 2 : BASE_LEVEL.pro - 3;
  /** @type {Athlete[]} */
  const out = [];
  for (let i = 0; i < 9; i++) {
    const age = tier === 'hs' ? 14 + (i % 4) : 23 + (i % 8), nation = tier === 'pro' ? 'USA' : null;
    const level = base - i * 1.2 + rng.normal(0, 3);
    const made = makeAthlete(rng, { sex, level, age, nation, region: def.region, tier, book });
    const m = /** @type {Athlete} */ (/** @type {unknown} */ (made));
    m.yr = (i % 4) + 1;
    ensureTrainingState(m, tier);
    out.push(m);
  }
  return out;
}

// --- entries: a member's runner, as the team sees it -------------------------------------------------
// `out`: not racing this week (injured, or resting a niggle). After the week is set, that was
// decided at the start of the week (c.weekOut).
// `rivals`: the week's rivals at its meet go with it (a week just set, see noteSet).
/** @param {Career} c @param {number} g @param {{afterSet?:boolean, rivals?:boolean}} [o] @returns {Entry} */
export function entryOf(c, g, { afterSet = false, rivals = false } = {}) {
  const a = c.ath;
  const out = (afterSet ? c.weekOut : K.outThisWeek(c)) ? 1 : 0;
  return {
    v: 1, first: a.first, last: a.last, sex: c.sex, age: a.age, tier: c.tier, a: attrsOf(a.a), tactic: a.tactic,
    look: a.look, form: +freshness(a).toFixed(4), out, inj: Math.max(0, a.injury | 0),
    ovr: Math.round(ovr(a.a)), g, s: c.season, cls: K.classLabel(c), over: c.over ? 1 : 0,
    te: [...(c.track?.events ?? [])], ti: [...(c.track?.ievents ?? [])], ...entryExtras(c, afterSet, rivals),
  };
}
/** @param {Attrs} a @returns {Attrs} */
const attrsOf = (a) => /** @type {Attrs} */ (Object.fromEntries(ATTR.map((k) => [k, +(+a[k]).toFixed(2)])));
/** @param {Career} c @param {boolean} afterSet @param {boolean} rivals @returns {Partial<Entry>} */
function entryExtras(c, afterSet, rivals) {
  const a = c.ath, { sb, tr, rv } = meetBits(c, afterSet, rivals);
  /** @type {Partial<Entry>} */
  const out = {};
  if (c.redshirt) out.rs = 1;
  if (c.tier === 'hs' && I.invited(c)) out.inv = 1;
  if (Object.keys(sb).length) out.sb = sb;
  if (typeof a.hrd === 'number') out.hrd = +a.hrd.toFixed(1);
  if (rv.length) out.rv = rv;
  if (tr) { out.tr = tr.evs; if (tr.un) out.tu = 1; }
  return out;
}
/** @param {Career} c @param {boolean} afterSet @param {boolean} rivals */
function meetBits(c, afterSet, rivals) {
  const e = K.current(c), meet = e?.type === 'meet' ? e.meet : null;
  const sb = c.tier === 'college' && c.part === 'track' ? trackBests(c) : {};
  // at a track meet, once the week is set: the races the member's own career enters them in
  const tr = afterSet && meet?.track && !c.over ? trackRacesOf(c, meet) : null;
  const rv = rivals && meet ? meetRivals(c, meet) : [];
  return { sb, tr, rv };
}
// this track season's bests, for the NCAA lists
/** @param {Career} c */
function trackBests(c) {
  /** @type {Record<number, number>} */
  const sb = {};
  for (const ev of T.eventsFor(c)) { const b = T.seasonBest(c, ev)?.time; if (b) sb[ev] = +b.toFixed(2); }
  return sb;
}
/** @param {Career} c @param {Meet} tm @returns {{evs:EvKey[], un?:boolean}|null} */
function trackRacesOf(c, tm) {
  try {
    const en = T.trackEntry(c, tm);
    return en.runs ? { evs: [...en.events, ...(en.relay ? [en.relay.key] : [])], un: !!en.unattached } : { evs: [] };
  } catch (err) { console.warn('track entry', err); return null; }
}
/** @param {Career} c @param {Meet} meet @returns {RivalEntry[]} */
function meetRivals(c, meet) {
  try {
    return (meet.track ? T.rivalsAtMeet(c, meet) : RV.xcRivals(c, meet)).slice(0, 4).map(rivalOut);
  } catch (err) { console.warn('rivals', err); return []; }
}
const EVS_ALL = new Set([...Object.values(T.CAREER_EVENTS).flat(), ...Object.values(INDOOR_EVENTS).flat()]);
/** @param {unknown} x @returns {number[]} */
export const cleanEvs = (x) => (Array.isArray(x)
  ? [...new Set(x.map(Number).filter((ev) => EVS_ALL.has(ev)))].slice(0, 6) : []);
/** @param {unknown} x @returns {EvKey|null} */
export function cleanEvKey(x) {
  if (CR.isRelayKey(x)) return x;
  return EVS_ALL.has(Number(x)) ? Number(x) : null;
}
/** @param {unknown} s @returns {s is string} */
export const okId = (s) => typeof s === 'string' && /^[A-Za-z0-9_:-]{1,40}$/.test(s);
/** @param {unknown} x @returns {Attrs|null} */
function cleanAttrs(x) {
  /** @type {Partial<Attrs>} */
  const a = {};
  for (const k of ATTR) {
    const v = num(rec(x)?.[k], 15, 99, NaN);
    if (!isFinite(v)) return null;
    a[k] = +v.toFixed(2);
  }
  return /** @type {Attrs} */ (a);
}
/** @param {unknown} x */
const nation3 = (x) => (typeof x === 'string' && /^[A-Z]{3}$/.test(x) ? x : null);

/**
 * @typedef {{id:string, first:string, last:string, age:number, nation?:string|null, a:Attrs, tactic:string,
 *   look:Record<string, unknown>, hrd?:number}} RivalAth
 */
// a rival as an entry carries them: who they are, their team, and (track) their event
/** @param {{ath:RivalAth, team?:Team|null, ev?:EvKey, usa?:boolean, ind?:boolean}} x @returns {RivalEntry} */
function rivalOut(x) {
  const a = x.ath, tm = x.team ?? /** @type {Team} */ ({});
  return {
    id: a.id, first: a.first, last: a.last, age: a.age, ...(a.nation ? { nation: a.nation } : {}), a: attrsOf(a.a),
    tactic: a.tactic, look: a.look, ...(typeof a.hrd === 'number' ? { hrd: +a.hrd.toFixed(1) } : {}),
    team: {
      id: tm.id, name: tm.name, short: tm.short, colors: tm.colors, ...(tm.region ? { region: tm.region } : {}),
      ...(tm.nation ? { nation: tm.nation } : {}), ...(tm.kitStyle ? { kitStyle: tm.kitStyle } : {}),
    },
    ...(x.ev ? { ev: x.ev } : {}), ...(x.usa ? { usa: 1 } : {}), ...(x.ind ? { ind: 1 } : {}),
  };
}
/** @param {unknown} x @param {Sex} sex @returns {RivalEntry|null} */
function cleanRival(x, sex) {
  const r = rec(x), tm = rec(r?.team);
  if (!r || !okId(r.id) || !tm || !okId(tm.id)) return null;
  const a = cleanAttrs(r.a);
  if (!a) return null;
  const nation = nation3(r.nation), ev = Number(r.ev);
  return {
    id: r.id, first: cleanText(r.first, 'Runner', 16), last: cleanText(r.last, 'Runner', 18),
    age: int(r.age, 13, 45, 16),
    ...(nation ? { nation } : {}), a, tactic: tacticOf(r.tactic), look: cleanLook(r.look, sex),
    ...(r.hrd != null ? { hrd: num(r.hrd, 1, 99, 50) } : {}), team: cleanRivalTeam(tm.id, tm),
    ...(EVS_ALL.has(ev) ? { ev } : {}), ...(r.usa ? { usa: 1 } : {}), ...(r.ind ? { ind: 1 } : {}),
  };
}
const KITS = ['sash', 'stripe', 'band', 'plain'];
/** @param {string} id @param {Record<string, unknown>} tm @returns {Team} */
function cleanRivalTeam(id, tm) {
  const cols = Array.isArray(tm.colors) ? tm.colors : [], nation = nation3(tm.nation);
  const kit = typeof tm.kitStyle === 'string' && KITS.includes(tm.kitStyle)
    ? /** @type {Team['kitStyle']} */ (tm.kitStyle) : null;
  return {
    id, name: cleanText(tm.name, 'Team'), short: cleanText(tm.short, 'TM', 5),
    colors: [hex(cols[0], '#555555'), hex(cols[1], '#ffffff')],
    ...(typeof tm.region === 'string' ? { region: cleanText(tm.region, '', 20) } : {}), ...(nation ? { nation } : {}),
    ...(kit ? { kitStyle: kit } : {}),
  };
}
// a runner in a team race, made from what the team knows of them (the race reads these fields)
/** @param {object} x @returns {Athlete} */
export const raceAth = (x) => /** @type {Athlete} */ (/** @type {unknown} */ (x));
/** @param {RivalEntry} r @param {Sex} sex */
export const rivalAthlete = (r, sex) => raceAth({
  id: r.id, first: r.first, last: r.last, sex, age: r.age, nation: r.nation ?? null, a: { ...r.a }, pot: r.a.end,
  tactic: r.tactic, look: { ...r.look }, ...(r.hrd != null ? { hrd: r.hrd } : {}), fitness: 0.5, fatigue: 0.2,
  injury: 0,
  rival: true,
});
/** @param {unknown} x @returns {Entry|null} */
export function cleanEntry(x) {
  const e = rec(x);
  if (e?.v !== 1 || !rec(e.a)) return null;
  const sex = e.sex === 'F' || e.sex === 'M' ? e.sex : null;
  if (!sex) return null;
  const a = cleanAttrs(e.a);
  if (!a) return null;
  const tier = e.tier === 'college' || e.tier === 'pro' ? e.tier : 'hs';
  return {
    v: 1, first: cleanText(e.first, 'Runner', 16), last: cleanText(e.last, 'Runner', 18), sex,
    age: int(e.age, 13, 45, 15),
    tier, a, tactic: tacticOf(e.tactic), look: cleanLook(e.look, sex), form: num(e.form, -0.1, 0.1, 0),
    out: e.out ? 1 : 0,
    inj: int(e.inj, 0, 60, 0), ovr: int(e.ovr, 1, 99, 50), g: int(e.g, 0, 5000, 0), s: int(e.s, 1, 99, 1),
    cls: cleanText(e.cls, '', 30), over: e.over ? 1 : 0, te: cleanEvs(e.te), ti: cleanEvs(e.ti), ...cleanExtras(e, sex),
  };
}
/** @param {Record<string, unknown>} e @param {Sex} sex @returns {Partial<Entry>} */
function cleanExtras(e, sex) {
  const rv = (Array.isArray(e.rv) ? e.rv.slice(0, 6) : []).map((r) => cleanRival(r, sex)).filter((r) => r !== null);
  const sb = cleanBests(e.sb);
  /** @type {Partial<Entry>} */
  const out = {};
  if (e.rs) out.rs = 1;
  if (e.inv) out.inv = 1;
  if (Object.keys(sb).length) out.sb = sb;
  if (e.hrd != null) out.hrd = num(e.hrd, 1, 99, 50);
  if (rv.length) out.rv = rv;
  if (Array.isArray(e.tr)) out.tr = [...new Set(e.tr.map(cleanEvKey).filter((ev) => ev != null))].slice(0, 4);
  if (e.tu) out.tu = 1;
  // set when a meet's inputs are made: the member's race of the meet (0 first), the events they
  // picked that it stands for, unattached (a redshirt at an open meet)
  if (e.k != null) out.k = int(e.k, 0, 4, 0);
  if (Array.isArray(e.fr)) out.fr = cleanEvs(e.fr);
  if (e.un) out.un = 1;
  return out;
}
/** @param {unknown} x @returns {Record<number, number>} */
function cleanBests(x) {
  /** @type {Record<number, number>} */
  const sb = {};
  for (const [k, v] of Object.entries(rec(x) ?? {}).slice(0, 10)) {
    const t = num(v, 60, 4000, NaN);
    if (EVS_ALL.has(+k) && isFinite(t)) sb[+k] = t;
  }
  return sb;
}
/** @param {Entry} e @param {string} uid @param {Tier} tier */
export const memberAthlete = (e, uid, tier) => raceAth({
  id: memberId(uid), first: e.first, last: e.last, sex: e.sex, age: e.age, nation: tier === 'pro' ? 'USA' : null,
  a: { ...e.a },
  pot: e.a.end, tactic: e.tactic, look: { ...e.look }, ...(e.hrd != null ? { hrd: e.hrd } : {}), fitness: 0.5,
  fatigue: 0.2,
  injury: 0, tm: uid,
});
// the runner a row stood for at step g: the entry from that week, or the newest one before it
/** @param {Row|null|undefined} row @param {number} g @returns {Entry|null} */
export function entryFor(row, g) {
  if (!row) return null;
  const now = at(row.ents, g);
  if (now) return now;
  /** @type {Entry|null} */
  let best = null;
  for (const k of numKeys(row.ents)) if (k < g && (!best || k > best.g)) best = row.ents[k];
  if (row.ath && row.ath.g <= g && (!best || row.ath.g >= best.g)) best = row.ath;
  return best ?? row.ath;
}

// --- rows -----------------------------------------------------------------------------------------
/** @param {unknown} x @param {string} code @returns {Row|null} */
export function cleanRow(x, code) {
  const r = rec(x);
  if (!r) return null;
  // ver: the game the member last played on (1: before track seasons, which didn't say)
  /** @type {Row} */
  const out = {
    v: 1, ver: int(r.ver, 1, 99, 1), joined: num(r.joined, 0, 1e14, 0), from: int(r.from, 0, 5000, 0),
    owner: okUid(r.owner) ? r.owner : null, ath: cleanEntry(r.ath), ents: {}, set: {}, sheets: {},
    rec: int(r.rec, -1, 5000, -1),
    left: !!r.left,
  };
  const ents = rec(r.ents) ?? {}, set = rec(r.set) ?? {}, sheets = rec(r.sheets) ?? {};
  for (const k of numKeys(ents).sort((a, b) => b - a).slice(0, KEEP_ENTS)) {
    const e = cleanEntry(ents[k]);
    if (e) out.ents[k] = { ...e, g: k };
  }
  for (const k of numKeys(set).sort((a, b) => b - a).slice(0, KEEP_SET)) {
    const t = num(set[k], 0, 1e14, NaN);
    if (isFinite(t)) out.set[k] = t;
  }
  for (const k of Object.keys(sheets).slice(0, MAX_SHEETS + 20)) {
    const s = cleanSheet(sheets[k]);
    if (s && k === sheetKey(s.g, s.div, s.ev)) out.sheets[k] = s;
  }
  const d = r.team ? cleanDef(r.team, code) : null;
  if (d) out.team = d;
  return out;
}
// what a device publishes for itself: the newest sheets, as many as fit (a track meet has one per
// event, so a count alone could crowd out a meet a friend who was away still needs)
/** @param {Row} row @returns {Row} */
export function trimRow(row) {
  const all = Object.values(row.sheets).sort((a, b) => b.g - a.g || b.at - a.at);
  const keep = [];
  let bytes = 0;
  for (const s of all) {
    const n = JSON.stringify(s).length;
    if (keep.length >= MAX_SHEETS || (keep.length >= KEEP_SHEETS && bytes + n > SHEET_BYTES)) break;
    keep.push(s); bytes += n;
  }
  const sheets = Object.fromEntries(keep.map((s) => [sheetKey(s.g, s.div, s.ev), s]));
  return { ...row, ver: VER, ents: newest(row.ents, KEEP_ENTS), set: newest(row.set, KEEP_SET), sheets };
}

// --- the clock -----------------------------------------------------------------------------------------
// The deadline for a week that opened at `open`: the first daily cutoff at least MIN_OPEN later.
/** @param {TeamDef} def @param {number} open */
export function deadline(def, open) {
  if (def.rule.kind !== 'daily') return Infinity;
  const from = open + MIN_OPEN;
  let t = Math.floor(from / DAY) * DAY + def.rule.at * 60000;
  while (t < from) t += DAY;
  return t;
}
/** @param {TeamDef} def @param {number} before */
function lastCutoff(def, before) {
  if (def.rule.kind !== 'daily') return null;
  let t = Math.floor(before / DAY) * DAY + def.rule.at * 60000;
  while (t > before) t -= DAY;
  return t;
}
// Where the team is: the open step, when it opened, its deadline, who has set it and who it waits for.
// `rows`: { uid: row } (cleaned), `sheets`: the canonical sheets, for when a meet's race was run.
/**
 * @param {TeamDef} def @param {Record<string, Row|null>} rows @param {number} [now]
 * @param {Record<string, Sheet>|null} [sheets] @returns {Clock}
 */
export function clock(def, rows, now = Date.now(), sheets = null) {
  const live = /** @type {[string, Row][]} */ (Object.entries(rows).filter(([, r]) => r && !r.left));
  let maxSet = -1;
  for (const [, r] of live) for (const k of numKeys(r.set)) if (k > maxSet) maxSet = k;
  // the members a week waits for: everyone responsible for it (from the step they joined at) still running
  /** @param {number} g */
  const counted = (g) => live.filter(([, r]) => r.from <= g && !(r.ath?.over));
  /** @param {number} g */
  const allSetAt = (g) => {
    const m = counted(g);
    if (!m.length) return Infinity;
    let t = 0;
    for (const [, r] of m) { const s = at(r.set, g); if (s == null) return Infinity; t = Math.max(t, s); }
    return t;
  };
  /** @param {number} g */
  const raced = (g) => Math.max(0, ...Object.values(sheets ?? {}).filter((s) => s.g === g).map((s) => s.at));
  // when the newest step anyone has set opened: when the step before it closed
  let g = Math.max(0, maxSet), open = def.created;
  if (g > 0) {
    const prev = g - 1, firstSet = Math.min(...live.map(([, r]) => at(r.set, g) ?? Infinity));
    const all = allSetAt(prev);
    open = isFinite(all) ? all : at(def.go, prev) ?? lastCutoff(def, firstSet) ?? firstSet;
    if (!isFinite(open)) open = firstSet;
    open = Math.min(Math.max(open, raced(prev)), firstSet);
  }
  for (let n = 0; n < 2000; n++) {
    const due = deadline(def, open);
    const close = Math.min(allSetAt(g), at(def.go, g) ?? Infinity, due);
    if (close > now) {
      const m = counted(g);
      const set = m.filter(([, r]) => at(r.set, g) != null).map(([u]) => u);
      return { g, open, due, set, waiting: m.filter(([, r]) => at(r.set, g) == null).map(([u]) => u) };
    }
    open = Math.max(close, raced(g));
    g++;
  }
  return { g, open, due: Infinity, set: [], waiting: [] };
}

// --- this device's teams -----------------------------------------------------------------------------------
// { list: [{ code, uid, owner, def, c, row, rows, at }] }: `row` is this member's own row as
// published, `rows` the last copy of everyone's.
/** @type {{list:TeamRec[]}|null} */
let cur = null;
export function loadTeams() {
  if (cur) return cur;
  const s = rec(store.get(KEY));
  /** @type {TeamRec[]} */
  const list = [];
  for (const x of Array.isArray(s?.list) ? s.list : []) {
    const t = loadTeam(x);
    if (t) list.push(t);
  }
  cur = { list };
  return cur;
}
/** @param {unknown} x @returns {TeamRec|null} */
function loadTeam(x) {
  const t = rec(x);
  if (!t || !okCode(t.code) || !okUid(t.uid)) return null;
  const code = t.code, def = cleanDef(t.def, code);
  const c = K.migrateCareer(t.c);
  if (!def || !c) return null;
  const mp = rec(c.mp);
  c.mp = {
    id: 'T' + code, team: code, rec: int(mp?.rec, -1, 5000, -1), set: int(mp?.set, -1, 5000, -1), cal: calOf(def),
    fseed: def.seed, was: wasBefore(def.created),
  };
  c.ath.id = 'me';
  const owner = okUid(t.owner) ? t.owner : t.uid;
  const row = cleanRow(t.row, code)
    ?? { v: 1, ver: 1, joined: 0, from: 0, owner, ath: null, ents: {}, set: {}, sheets: {}, rec: -1 };
  /** @type {Record<string, Row>} */
  const rows = {};
  for (const [u, r] of Object.entries(rec(t.rows) ?? {})) {
    const y = okUid(u) ? cleanRow(r, code) : null;
    if (y) rows[u] = y;
  }
  return { code, uid: t.uid, owner, def, c, row, rows, at: num(t.at, 0, 1e14, 0), dirty: !!t.dirty, name: def.name, past: cleanPast(t.past),
    seen: int(t.seen, 0, 99, stepPos(def, Math.max(0, c.mp.rec)).season - 1) }; // (a save from before this: only the season it's in)
}
export function saveTeams(s = cur) {
  if (!s) return false;
  cur = s;
  return store.set(KEY, { list: s.list.map(({ name, ...t }) => (void name, { ...t, c: K.packCareer(t.c) })) }); // (careers packed: career.js)
}
/** @param {string} code */
export const teamByCode = (code) => loadTeams().list.find((t) => t.code === code) ?? null;
/** @param {Career} c */
export const teamOfCareer = (c) => loadTeams().list.find((t) => t.c === c) ?? null;
/** @param {TeamRec} tm */
export function addTeam(tm) {
  const s = loadTeams();
  s.list = s.list.filter((x) => x.code !== tm.code);
  s.list.push(tm);
  saveTeams(s);
  return tm;
}
/** @param {string} code */
export function dropTeam(code) { const s = loadTeams(); s.list = s.list.filter((x) => x.code !== code); saveTeams(s); }
// when one of these careers saves itself, the teams save is written
K.setSharedSave((c) => (linkOf(c) && cur?.list.some((t) => t.c === c) ? saveTeams(cur) : false));

// Everyone's rows as this device knows them: the last copy fetched, with its own row as it is now.
/** @param {TeamRec} tm @returns {Record<string, Row>} */
export const rowsOf = (tm) => ({ ...tm.rows, [tm.uid]: tm.row });
// The team def to go by: the creator's row, or the copy kept from before.
// (the same team: its seed and start can't change)
/** @param {TeamRec} tm @returns {TeamDef} */
export function defOf(tm) {
  const d = at(tm.rows, tm.owner)?.team;
  return d?.seed === tm.def.seed && d.created === tm.def.created ? d : tm.def;
}
// A new team or a new member: their own row.
/** @param {Pick<TeamRec, 'uid'|'owner'|'def'|'c'>} tm @param {{now?:number, from?:number}} [o] @returns {Row} */
export function newRow(tm, { now = Date.now(), from = 0 } = {}) {
  return {
    v: 1, ver: VER, joined: now, from, owner: tm.owner, ath: entryOf(tm.c, careerStep(tm.c)), ents: {}, set: {},
    sheets: {},
    rec: mpOf(tm.c).rec, ...(tm.uid === tm.owner ? { team: tm.def } : {}),
  };
}
// Bring this member's own row up to date with their career (after setting a week or a meet).
/** @param {TeamRec} tm */
export function refreshRow(tm) {
  const g = careerStep(tm.c);
  const mp = mpOf(tm.c);
  tm.row.ath = entryOf(tm.c, g, { afterSet: mp.set >= g });
  tm.row.rec = mp.rec;
  if (tm.uid === tm.owner) tm.row.team = tm.def;
  tm.row = trimRow(tm.row);
  tm.dirty = true;
  return tm.row;
}
// The creator moves the week on now.
/** @param {TeamRec} tm @param {number} g @param {number} [now] */
export function goNow(tm, g, now = Date.now()) {
  if (tm.uid !== tm.owner) return false;
  tm.def.go = newest({ ...tm.def.go, [g]: now }, KEEP_GO);
  refreshRow(tm);
  return true;
}
// Mark the week set, in the row.
/** @param {TeamRec} tm @param {number} g @param {number} [now] */
export function noteSet(tm, g, now = Date.now()) {
  tm.row.set = { ...tm.row.set, [g]: now };
  tm.row.ents = { ...tm.row.ents, [g]: entryOf(tm.c, g, { afterSet: true, rivals: true }) };
  refreshRow(tm);
}
// What the sheets say goes into the seasons kept with the save, before they're dropped.
/** @param {TeamRec} tm @param {ReturnType<typeof teamState>} st */
export function keepSeasons(tm, st) {
  const names = Object.fromEntries(Object.entries(st.rows).map(([u, r]) => [u, r.ath]));
  tm.past ??= [];
  if (keepSheets(tm.past, st.def, st.sheets, names) && loadTeams().list.includes(tm)) saveTeams();
}
/** @param {TeamRec} tm @param {number} s */
export function sawSeason(tm, s) { tm.seen = s; if (loadTeams().list.includes(tm)) saveTeams(); }
/** @param {TeamRec} tm @param {Sheet|null} sheet */
export function addSheet(tm, sheet) {
  if (!sheet) return;
  tm.row.sheets = { ...tm.row.sheets, [sheetKey(sheet.g, sheet.div, sheet.ev)]: sheet };
  refreshRow(tm);
}
// The creator picks the team's college (while they still can).
/** @param {TeamRec} tm @param {string} pid @param {number} g */
export function pickCollege(tm, pid, g) {
  const p = K.progById(pid);
  if (tm.uid !== tm.owner || !p || !bothTeams(p) || isJuco(p) || !canPickCollege(tm.def, g)) return false;
  tm.def.college = p.id;
  refreshRow(tm);
  return true;
}
// Track seasons. The creator turns them on (or off) from the next season, once every member's
// game knows them. `old`: members on an older game, who need to reload first.
/** @param {Record<string, Row|null>} rows */
export const oldMembers = (rows) => Object.entries(rows).filter(([, r]) => r && !r.left && r.ver < 2).map(([u]) => u);
/** @param {TeamRec} tm @param {boolean} on @param {number} g @param {{indoor?:boolean}} [o] */
export function setTrack(tm, on, g, { indoor = true } = {}) {
  if (tm.uid !== tm.owner) return false;
  if (on && oldMembers(rowsOf(tm)).length) return false;
  const now = stepPos(tm.def, g).season, tk = tm.def.tk;
  if (on) tm.def.tk = { from: tk && tk.from <= now ? tk.from : now + 1, indoor };
  else if (tk) { if (tk.from <= now) return false; delete tm.def.tk; }
  refreshRow(tm);
  return true;
}
// Where this member and the team are: the clock, the canonical sheets, the def.
/** @param {TeamRec} tm @param {number} [now] */
export function teamState(tm, now = Date.now()) {
  const def = defOf(tm), rows = rowsOf(tm), sheets = allSheets(rows);
  const mp = linkOf(tm.c);
  if (mp) mp.cal = calOf(def);
  const clk = clock(def, rows, now, sheets);
  return { def, rows, sheets, clk };
}
