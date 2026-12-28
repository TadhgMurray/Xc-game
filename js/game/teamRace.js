// Team careers' meets (teamCareer.js re-exports all of it): who races, the race built from its
// inputs, the sheet it makes, a member's career recording its meets from the sheets, and the
// team page.

import { RNG, hashStr, ordinal, fmtTime, stop, allAtOnce } from '../util.js';
import { makeAthlete, ovr, fullName } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { courseFor, meetDistance } from '../data/courses.js';
import { Race, meetForecast } from '../sim/race.js';
import { wasBefore } from '../sim/forecast.js';
import { makeField, BASE_LEVEL, scoringFor } from './fields.js';
import { meetMonth } from './schedule.js';
import { awardOf } from './ceremony.js';
import { programById, confIn, drawOn, drawRegion, asIn, FIRST_ONLY, seasonStrengths } from './programs.js';
import * as K from './career.js';
import { keepRunner } from './pastRunners.js';
import * as R from './recruiting.js';
import * as T from './track.js';
import * as CR from './careerRelay.js';
import {
  DIVS, stepPos, stepOf, meetAt, divOf, entryFor, sheetKey, allSheets, teamSchedule, teamMates, memberAthlete,
  memberId, rivalAthlete, raceAth, teamFor, collegeOf, collegeProg, cleanSheet, entryOf, careerStep, partsOf, tierOf, calOf, clubOf,
  schoolOf, mpOf, PART_NAME,
} from './teamCareer.js';
import { at, ATTR } from './netCheck.js';
import { easyFor } from './easyMeets.js';

/**
 * @typedef {import('./career.js').Career} Career
 * @typedef {import('../sim/types.js').Athlete} Athlete
 * @typedef {import('./career.js').Tier} Tier
 * @typedef {import('./career.js').Sex} Sex
 * @typedef {import('./career.js').Team} Team
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').SchedEntry} SchedEntry
 * @typedef {import('./career.js').QualHow} QualHow
 * @typedef {import('./career.js').RaceWhy} RaceWhy
 * @typedef {import('./career.js').Include} Include
 * @typedef {import('./fields.js').FieldOpts} FieldOpts
 * @typedef {import('./teamCareer.js').TeamDef} TeamDef
 * @typedef {import('./teamCareer.js').Entry} Entry
 * @typedef {import('./teamCareer.js').EvKey} EvKey
 * @typedef {import('../sim/types.js').DivKey} DivKey
 * @typedef {import('./teamCareer.js').Inputs} Inputs
 * @typedef {import('./teamCareer.js').Sheet} Sheet
 * @typedef {import('./teamCareer.js').Row} Row
 * @typedef {import('./teamCareer.js').StepPos} StepPos
 * @typedef {import('./teamCareer.js').TeamPart} TeamPart
 * @typedef {import('../sim/race.js').RaceConfig} RaceConfig
 * @typedef {import('../sim/race.js').TeamMeet} TeamMeet
 * @typedef {Race & {teamMeet:TeamMeet}} TeamRace a race built from a team's inputs
 * @typedef {import('./career.js').RaceRunner & {done?:boolean, s?:number, ath:{tm?:string}}} Runner
 * @typedef {Omit<import('./career.js').RaceLike, 'runners'> & {runners:Runner[], finishers:Runner[], done:boolean,
 *   t:number, teamMeet:TeamMeet}} RaceView a team race as this file reads and sets it (sim/race.js has the rest)
 * @typedef {Record<string, Row|null>} Rows
 */

/** @param {TeamRace} race */
const view = (race) => /** @type {RaceView} */ (/** @type {unknown} */ (race));
/** @param {unknown} ev @returns {ev is string} */
const isRelay = (ev) => CR.isRelayKey(ev);
// track events in order: the events, the long ones after the short, then the relays
/** @param {EvKey|undefined} a @param {EvKey|undefined} b */
export function relayLast(a, b) {
  const ra = isRelay(a), rb = isRelay(b);
  if (ra !== rb) return ra ? 1 : -1;
  if (ra) return String(a).localeCompare(String(b));
  return Number(Number(b) >= 10000) - Number(Number(a) >= 10000) || Number(a) - Number(b);
}

// --- who races --------------------------------------------------------------------------------------------
// Did this member get through the round a meet needs (from that round's sheet)?
/**
 * @param {TeamDef} def @param {Record<string, Sheet>} sheets @param {string} uid
 * @param {{season:number, key:string, div:DivKey, sex:Sex}} o
 */
function qualified(def, sheets, uid, { season, key, div, sex }) {
  const wi = teamSchedule(def, season, sex).findIndex((e) => e.type === 'meet' && e.meet.key === key);
  if (wi < 0) return false;
  return !!at(sheets, sheetKey(stepOf(season, wi, 'xc', def), div))?.q[uid];
}
/**
 * Known already that nobody on the team is in a division's championship at step g: the round before it was run and
 * no one got through, or nobody was in that one either. On the track that takes the rows too: who was in what.
 * @param {TeamDef} def @param {Record<string, Sheet>} sheets @param {number} g @param {DivKey} div @param {Rows} [rows] @returns {boolean}
 */
export function nobodyIn(def, sheets, g, div, rows) {
  const dm = divMeet(def, g, div), key = dm?.meet.needs;
  if (!dm || !key || (dm.meet.track && !rows)) return false;
  const { season, part } = dm.pos, wi = teamSchedule(def, season, dm.sex, part).findIndex((e) => e.type === 'meet' && e.meet.key === key);
  if (wi < 0) return false;
  const before = stepOf(season, wi, part, def);
  if (dm.meet.track) return nobodyIn(def, sheets, before, div, rows) || noneThrough(def, sheets, before, div, rows ?? {});
  const sh = at(sheets, sheetKey(before, div));
  return sh ? !Object.values(sh.q).some(Boolean) : nobodyIn(def, sheets, before, div);
}
/** A track meet everyone has set the week of and run, and no one got further. @param {TeamDef} def @param {Record<string, Sheet>} sheets @param {number} g @param {DivKey} div @param {Rows} rows */
function noneThrough(def, sheets, g, div, rows) {
  const meet = meetAt(def, g, DIVS[div].sex);
  if (!meet?.track || Object.values(rows).some((r) => isIn(r, g) && r.ath?.sex === DIVS[div].sex && !r.ath.over && !Object.keys(r.set).some((k) => Number(k) >= g))) return false;
  return trackRaces(def, rows, g, div).filter((ev) => !isRelay(ev)).every((ev) => {
    const sh = at(sheets, sheetKey(g, div, ev));
    return sh && !Object.values(sh.m).some(([place, cs]) => T.getsThrough(meet, div, Number(ev), { place, time: cs / 100 }));
  });
}
// The members in a division's cross country race at step g, as entries. A member who hasn't set
// the week races as they last were; an old injury counts down. A redshirt runs open meets only,
// unattached.
/**
 * @param {TeamDef} def @param {Rows} rows @param {number} g @param {DivKey} div
 * @param {Record<string, Sheet>} [sheets]
 */
export function raceEntries(def, rows, g, div, sheets = allSheets(rows)) {
  const dm = divMeet(def, g, div);
  if (!dm || dm.meet.track) return null;
  const { meet, pos, sex } = dm;
  /** @type {Record<string, Entry>} */
  const ents = {};
  for (const [uid, r] of Object.entries(rows)) {
    const e = isIn(r, g) ? entryFor(r, g) : null;
    if (e?.sex !== sex || e.over) continue;
    if (meet.needs && !qualified(def, sheets, uid, { season: pos.season, key: meet.needs, div, sex })) continue;
    const rs = pos.tier === 'college' && !!e.rs;
    if (!rs || meet.open) ents[uid] = { ...entryAt(e, g), ...(rs ? { un: 1 } : {}) };
  }
  return ents;
}
// a division's meet at step g (none at another level's)
/** @param {TeamDef} def @param {number} g @param {DivKey} div */
function divMeet(def, g, div) {
  const sex = DIVS[div].sex, pos = stepPos(def, g), meet = meetAt(def, g, sex);
  return meet && divOf(pos.tier, sex) === div ? { meet, pos, sex } : null;
}
/** @param {Row|null} r @param {number} g @returns {r is Row} a member at step g */
const isIn = (r, g) => r !== null && !r.left && r.from <= g;
// a member's entry from an earlier step: an old injury counts down
/** @param {Entry} e @param {number} g @returns {Entry} */
const entryAt = (e, g) => (e.g === g ? e : { ...e, g, out: e.inj - (g - e.g) > 0 ? 1 : 0 });
// At a track meet, each member runs the races they were entered in when they set the week (`tr`,
// worked out by their own career: their events, a round they got through, a relay). A member who
// didn't set the week isn't entered.
/** @param {Row|null} r @param {number} g @param {Sex} sex @returns {(Entry & {tr:EvKey[]})|null} */
function trackPlan(r, g, sex) {
  const e = isIn(r, g) ? at(r.ents, g) : null;
  if (!e?.tr?.length || e.sex !== sex || e.over || e.out) return null;
  return { ...e, tr: e.tr };
}
// the races a division has at a track meet: every event anyone runs, then the relays
/** @param {TeamDef} def @param {Rows} rows @param {number} g @param {DivKey} div @returns {EvKey[]} */
function trackRaces(def, rows, g, div) {
  const sex = DIVS[div].sex, meet = meetAt(def, g, sex);
  if (!meet?.track || divOf(stepPos(def, g).tier, sex) !== div) return [];
  /** @type {Set<EvKey>} */
  const evs = new Set();
  for (const r of Object.values(rows)) for (const ev of trackPlan(r, g, sex)?.tr ?? []) evs.add(ev);
  return [...evs].sort(relayLast);
}
// the races one member has at a track meet
/** @param {TeamDef} def @param {Rows} rows @param {number} g @param {DivKey} div @param {string} uid */
const memberRaces = (def, rows, g, div, uid) => trackRaces(def, rows, g, div)
  .filter((ev) => trackEntries(def, rows, g, div, ev)?.ents[uid]);
// The members in one event (or relay) at a track meet. A relay's four: the members picked for
// it (the best four), then the computer's teammates, in the order the coach would run them.
/**
 * @param {TeamDef} def @param {Rows} rows @param {number} g @param {DivKey} div @param {EvKey} ev
 * @returns {{ents:Record<string, Entry>, legs?:string[]}|null}
 */
function trackEntries(def, rows, g, div, ev) {
  const sex = DIVS[div].sex, pos = stepPos(def, g), meet = meetAt(def, g, sex);
  if (!meet?.track || divOf(pos.tier, sex) !== div) return null;
  /** @type {Record<string, Entry>} */
  const ents = {};
  for (const [uid, r] of Object.entries(rows)) {
    const e = trackPlan(r, g, sex);
    if (!e?.tr.includes(ev)) continue;
    const evs = e.tr.filter((x) => !isRelay(x));
    const un = e.tu && !isRelay(ev) ? { un: /** @type {const} */ (1) } : {};
    ents[uid] = { ...e, k: isRelay(ev) ? Math.min(4, evs.length) : evs.indexOf(ev), ...un };
  }
  if (!isRelay(ev)) return { ents };
  const uids = Object.keys(ents).sort((a, b) => ents[b].ovr - ents[a].ovr || (a < b ? -1 : 1)).slice(0, 4);
  for (const u of Object.keys(ents)) if (!uids.includes(u)) delete ents[u];
  const mine = uids.map((u) => memberAthlete(ents[u], u, pos.tier));
  const mates = teamMates(def, sex, pos.season)
    .sort((a, b) => T.trackRating(b.a) - T.trackRating(a.a) || (a.id < b.id ? -1 : 1)).slice(0, 4 - mine.length);
  const order = CR.relayOrder([...mine, ...mates], ev) ?? [...mine, ...mates];
  return { ents, legs: order.map((a) => a.id) };
}
/**
 * @param {TeamDef} def @param {Rows} rows @param {number} g @param {DivKey} div
 * @param {{ev?:EvKey|null, by?:string, live?:boolean, players?:string[], now?:number,
 *   sheets?:Record<string, Sheet>}} [o]
 * @returns {Inputs|null}
 */
export function newInputs(def, rows, g, div, {
  ev = null, by = '', live = false, players = [], now = Date.now(), sheets,
} = {}) {
  if (ev == null) {
    const ents = raceEntries(def, rows, g, div, sheets);
    if (!ents) return null;
    const seed = (def.seed ^ hashStr(`${def.code}:${g}:${div}`)) >>> 0;
    return { v: 1, g, div, seed, ez: 1, ents, players: players.filter((u) => at(ents, u)?.out === 0), live, at: now, by };
  }
  const tr = trackEntries(def, rows, g, div, ev);
  if (!tr) return null;
  const ents = tr.ents, relay = isRelay(ev), seed = (def.seed ^ hashStr(`${def.code}:${g}:${div}:${ev}`)) >>> 0;
  if (relay) {
    const legs = tr.legs ? { legs: tr.legs } : {};
    return { v: 2, g, div, ev, ...legs, seed, ents, players: [], live: false, at: now, by };
  }
  return { v: 2, g, div, ev, seed, ez: 1, ents, players: players.filter((u) => at(ents, u)?.out === 0), live, at: now, by };
}

// --- the race -------------------------------------------------------------------------------------------
/** @param {Inputs} inp the members who run (not out) */
const racing = (inp) => Object.keys(inp.ents).filter((u) => !inp.ents[u].out).sort();
/** @param {Inputs} inp @param {string[]} uids the runners people race */
const humanIds = (inp, uids) => inp.players.filter((u) => uids.includes(u)).map(memberId);
// Built from the inputs alone, so every device builds the same one. The team's members run
// (unless out), the computer's teammates make the team up to seven (six as pros), and each
// member's rivals come with them.
/** @param {TeamDef} def @param {Inputs} inp @returns {TeamRace|null} */
export function buildTeamRace(def, inp) {
  const x = teamSetup(def, inp);
  if (!x) return null;
  if (inp.ev != null) return buildTrackRace(def, inp, inp.ev, x.pos, x.meet);
  return Object.assign(new Race(/** @type {RaceConfig} */ (x.cfg)), { teamMeet: { code: def.code, g: inp.g, div: inp.div, teamId: x.teamId } });
}
/** @param {TeamDef} def @param {number} season @param {Tier} tier @param {Meet} meet @param {string} team */
const awardHere = (def, season, tier, meet, team) => { const a = awardOf(tier, meet, team); return a && { ...a, keep: `t${def.code}:${season}` }; };
/** a cross country meet's race, all but built (one on the track: only where and when)
 * @param {TeamDef} def @param {Inputs} inp @returns {{ pos: StepPos, meet: Meet, cfg?: RaceConfig, teamId?: string } | null} */
export function teamSetup(def, inp) {
  const pos = stepPos(def, inp.g), div = inp.div, sex = DIVS[div].sex, tier = pos.tier;
  if (divOf(tier, sex) !== div) return null;
  const meet = meetAt(def, inp.g, sex);
  if (!meet || !!meet.track !== (inp.ev != null)) return null;
  if (inp.ev != null) return { pos, meet };
  const course = courseFor(meet.course);
  const level = BASE_LEVEL[tier] + meet.lvl;
  const team = teamFor(def, tier, sex, meet);
  const uids = racing(inp), n = tier === 'pro' ? 6 : 7;
  const { include, fill } = xcSquad(def, inp, { pos, team, n, uids });
  const opts = xcFieldOpts(def, meet, pos, sex);
  const rng = new RNG((def.seed + pos.season * 1009 + pos.wi * 31 + (sex === 'F' ? 7 : 11)) >>> 0);
  const seen = new Set([...uids.map(memberId), ...fill.map((a) => a.id)]);
  addTeamRivals(inp, include, { uids, team, sex, tier, level, n, meet, div, strength: opts.strength ?? null, seen });
  const nInc = include.filter((x) => !x.indiv).length;
  const region = tier === 'hs' && !meet.big && meet.key !== 'nationals' ? def.region : null;
  const exclude = [...new Set([team.id, ...include.map((x) => x.team.id), ...(tier === 'pro' ? ['nUSA'] : [])])];
  const nTeams = Math.max(1, (meet.nTeams ?? 0) - nInc);
  const field = makeField(rng, { divKey: div, nTeams, level, region, include, clubs: meet.clubs, from: meet.from, wide: meet.wide, exclude, ...opts });
  return { pos, meet, teamId: team.id, cfg: {
    course, divKey: div, distance: meetDistance(meet, course, div, sex),
    entrants: field.entrants, teams: field.teams, playerIds: humanIds(inp, uids), scoring: scoringFor(tier),
    meetName: meet.name, award: awardHere(def, pos.season, tier, meet, team.id), forecast: meetForecast(course, def.seed + pos.season * 7919, `${meet.key}:${meet.name}`,
      meetMonth(tier, teamSchedule(def, pos.season, sex, pos.part), meet), wasBefore(def.created)),
    seed: inp.seed, ...(inp.ez ? easyFor(meet, null, [inp.seed], team.id) : {}),
  } };
}
// the team: its members (those unattached on their own), then the computer's teammates
/** @param {TeamDef} def @param {Inputs} inp @param {{pos:StepPos, team:Team, n:number, uids:string[]}} o */
function xcSquad(def, inp, { pos, team, n, uids }) {
  const tier = pos.tier, sex = DIVS[inp.div].sex;
  const onTeam = uids.filter((u) => !inp.ents[u].un), una = uids.filter((u) => inp.ents[u].un);
  const athletes = onTeam.map((u) => memberAthlete(inp.ents[u], u, tier));
  const extra = Object.fromEntries(uids.map((u) => [memberId(u), { freshness: inp.ents[u].form }]));
  const fill = teamMates(def, sex, pos.season).sort((a, b) => ovr(b.a) - ovr(a.a))
    .slice(0, Math.max(0, n - athletes.length));
  /** @type {Include[]} */
  const include = [{ team, athletes: [...athletes, ...fill], extra }];
  if (una.length) {
    const solo = una.map((u) => memberAthlete(inp.ents[u], u, tier));
    include.push({ team: K.UNATTACHED, athletes: solo, extra, indiv: true });
  }
  return { include, fill };
}
// who else is in the field: a college's poll, its conference, its region
/** @param {TeamDef} def @param {Meet} meet @param {StepPos} pos @param {Sex} sex @returns {Partial<FieldOpts>} */
function xcFieldOpts(def, meet, pos, sex) {
  const has = def.w ? null : FIRST_ONLY, p = pos.tier === 'college' ? asIn(programById(collegeOf(def)), has) : null;
  if (!p) return {};
  /** @type {Partial<FieldOpts>} */
  const opts = { strength: seasonStrengths(def.seed, pos.season, sex), ...drawOn(sex, p.div, has, meet.pool ? null : undefined) };
  if (meet.pool === 'conf') opts.only = confIn(p, sex, has);
  if (meet.pool === 'region') Object.assign(opts, drawRegion(meet.region ?? (p.div === 'D1' ? p.region : p.dreg), sex, p.div, has, meet.key === 'regional'));
  if (meet.pool === 'best') opts.best = true;
  return opts;
}
/**
 * @typedef {{uids:string[], team:Team, sex:Sex, tier:Tier, level:number, n:number, meet:Meet, div:DivKey,
 *   strength:Partial<Record<string, number>>|null, seen:Set<string>}} RivalCtx
 */
// the rivals (only when someone brought some, so an older sheet's race builds as it did)
/** @param {Inputs} inp @param {Include[]} include @param {RivalCtx} o */
function addTeamRivals(inp, include, o) {
  const rivals = [];
  for (const u of o.uids) {
    for (const r of inp.ents[u].rv ?? []) {
      if (r.ev != null || o.seen.has(r.id) || r.team.id === o.team.id || r.team.id === K.UNATTACHED.id) continue;
      o.seen.add(r.id); rivals.push(r);
    }
  }
  if (!rivals.length) return;
  const rr = new RNG((inp.seed ^ 0x2c1b3c6d) >>> 0);
  for (const r of rivals) {
    const ath = rivalAthlete(r, o.sex);
    const ex = r.usa ? include[0] : include.find((x) => x.team.id === r.team.id);
    if (ex) ex.athletes.push(ath);
    else if (r.ind) include.push({ team: r.team, athletes: [ath], indiv: true });
    else include.push({ team: r.team, athletes: [ath, ...rivalMates(rr, ath, r.team, include, o)] });
  }
}
// a rival's teammates: their team's runners, or made up to the number
/** @param {RNG} rr @param {Athlete} ath @param {Team} team @param {Include[]} include @param {RivalCtx} o */
function rivalMates(rr, ath, team, include, { n, div, level, meet, strength, sex, tier }) {
  const avoid = [ath, ...include.flatMap((x) => x.athletes)];
  const mates = fieldMates(() => makeField(rr, {
    divKey: div, nTeams: 1, perTeam: n - 1, level, ...(tier === 'college' ? { teams: [team] } : { only: [team.id] }), clubs: !!meet.clubs, strength, avoid,
  }));
  const book = new NameBook([...avoid, ...mates]);
  const nation = ath.nation && ath.nation !== 'USA' ? ath.nation : null;
  for (let k = mates.length; k < n - 1; k++) {
    const o = { sex, level: level - 1 - k * 1.5, age: ath.age, nation, region: team.region, tier, book };
    mates.push(raceAth(makeAthlete(rr, o)));
  }
  return mates;
}
/** @param {() => {entrants:{ath:Athlete}[]}} field @returns {Athlete[]} the runners of a field, if it can be made */
function fieldMates(field) {
  try { return field().entrants.map((e) => e.ath); } catch { return []; }
}
// One event at a track meet, or a relay (nobody at the controls: the computer runs the legs).
/**
 * @param {TeamDef} def @param {Inputs} inp @param {EvKey} ev @param {StepPos} pos @param {Meet} meet
 * @returns {TeamRace|null}
 */
function buildTrackRace(def, inp, ev, pos, meet) {
  const div = inp.div, sex = DIVS[div].sex, tier = pos.tier;
  const team = teamFor(def, tier, sex), uids = racing(inp), course = T.venueCourse(meet);
  const teamMeet = { code: def.code, g: inp.g, div, ev, teamId: team.id };
  if (isRelay(ev)) return inp.legs ? relayRace(def, inp, { ev, legs: inp.legs, pos, meet, team, course }) : null;
  const held = T.meetEvents(meet, sex);
  if (held && !held.includes(ev)) return null;
  /** @type {Include[]} */
  const include = [];
  /** @param {Team} tm @param {Athlete} ath @param {object} [extra] */
  const add = (tm, ath, extra) => {
    let x = include.find((i) => i.team.id === tm.id);
    if (!x) include.push((x = { team: tm, athletes: [], extra: {} }));
    x.athletes.push(ath);
    if (extra) (x.extra ??= {})[ath.id] = extra;
  };
  for (const u of uids) {
    const e = inp.ents[u];
    add(e.un ? K.UNATTACHED : team, memberAthlete(e, u, tier), { freshness: e.form - ((e.k ?? 0) > 0 ? 0.01 : 0) });
  }
  const seen = new Set(uids.map(memberId));
  for (const r of uids.flatMap((u) => inp.ents[u].rv ?? [])) {
    if (r.ev !== ev || seen.has(r.id) || r.team.id === team.id) continue;
    seen.add(r.id); add(r.team, rivalAthlete(r, sex));
  }
  const p = tier === 'college' ? asIn(programById(collegeOf(def)), def.w ? null : FIRST_ONLY) : null;
  const rng = new RNG((inp.seed ^ 0x5bd1e995) >>> 0);
  const strength = p ? seasonStrengths(def.seed, pos.season, sex) : null;
  const { entrants, teams } = T.trackEntrants(rng, {
    tier, sex, meet, ev, include, myTeam: team, region: def.region, prog: p, strength, has: def.w ? null : FIRST_ONLY,
  });
  const race = new Race({
    course, divKey: div, distance: ev, entrants, teams, playerIds: humanIds(inp, uids), scoring: scoringFor(tier),
    meetName: meet.name, award: awardHere(def, pos.season, tier, meet, team.id), seed: inp.seed,
    ...(inp.ez ? easyFor(meet, ev, [inp.seed], team.id) : {}),
  });
  return Object.assign(race, { teamMeet });
}
// A relay: the members picked for it, as they are, and the computer's teammates.
/**
 * @param {TeamDef} def @param {Inputs} inp
 * @param {{ev:string, legs:string[], pos:StepPos, meet:Meet, team:Team, course:ReturnType<typeof T.venueCourse>}} o
 * @returns {TeamRace}
 */
function relayRace(def, inp, { ev, legs, pos, meet, team, course }) {
  const tier = pos.tier, sex = DIVS[inp.div].sex;
  const mine = racing(inp).map((u) => memberAthlete(inp.ents[u], u, tier)), mates = teamMates(def, sex, pos.season);
  const pseudo = { tier, sex, team, ath: mine.length ? mine[0] : mates[0], mates: [...mine, ...mates] };
  const o = { course, divKey: inp.div, seed: inp.seed, asIs: mine.map((a) => a.id), players: [] };
  const teamMeet = { code: def.code, g: inp.g, div: inp.div, ev, teamId: team.id };
  return Object.assign(CR.buildCareerRelay(pseudo, meet, { key: ev, leg: -1, mates: legs }, o), { teamMeet });
}
// the computer runs everyone
/** @param {TeamDef} def @param {Inputs} inp */
export function simulate(def, inp) {
  return allAtOnce(simulateSteps(def, inp));
}
/** @param {TeamDef} def @param {Inputs} inp @returns {Generator<void, TeamRace | null>} */
function* simulateSteps(def, inp) {
  const race = computerRace(def, inp);
  if (race) yield* race.endSteps(0.25);
  return race;
}
/** the race with the computer running everyone, not yet run (run it 0.25 s a step, as simulate does)
 * @param {TeamDef} def @param {Inputs} inp @returns {TeamRace|null} */
export function computerRace(def, inp) {
  const race = buildTeamRace(def, inp);
  for (const r of race?.humans ?? []) if (r.ctrl) r.ctrl.auto = true;
  return race;
}
// who got through to the next round: the team, an at-large place, or on their own
/** @param {RaceView} race @param {Meet} meet @param {string} teamId @param {Record<string, Entry>} ents */
function qualifyOutcome(race, meet, teamId, ents) {
  const q = meet.qualify;
  /** @type {Record<string, QualHow>} */
  const out = {};
  if (!q || meet.track) return out;
  const teams = race.teamScores(), mine = teams.find((t) => t.teamId === teamId), nT = q.teams ?? 0;
  const atLarge = q.atLarge ? nT + 4 : nT; // college: the next few teams get at-large bids (the career uses its poll)
  const teamQ = teamHow(mine?.place ?? Infinity, nT, q.atLarge ? atLarge : 0);
  const inTeams = new Set(teams.filter((t) => t.place <= atLarge).map((t) => t.teamId));
  const res = race.results();
  // on their own: the runners ahead who aren't on a team that got through
  /** @param {Runner} P */
  const ahead = (P) => res.filter((x) => x.place < P.place && !inTeams.has(x.r.teamId)).length;
  for (const u of Object.keys(ents)) {
    if (teamQ && !ents[u].un) { out[u] = teamQ; continue; }
    const P = race.runners.find((r) => r.ath.id === memberId(u));
    if (P?.time && ahead(P) < (q.indiv ?? 0)) out[u] = 'indiv';
  }
  return out;
}
/** @param {number} place the team's @param {number} nT @param {number} atLarge @returns {QualHow|null} */
function teamHow(place, nT, atLarge) {
  if (place <= nT) return 'team';
  return place <= atLarge ? 'atlarge' : null;
}
// The sheet for a race that has been run (live or simulated).
/** @param {TeamDef} def @param {Inputs} inp @param {TeamRace} race @returns {Sheet|null} */
export function sheetFrom(def, inp, race) {
  const meet = meetAt(def, inp.g, DIVS[inp.div].sex);
  if (!meet) return null;
  const v = view(race), teamId = race.teamMeet.teamId, relay = isRelay(inp.ev);
  const teams = relay ? [] : v.teamScores(), tRes = teams.find((t) => t.teamId === teamId);
  /** @type {Record<string, [number, number]>} */
  const m = {};
  for (const u of Object.keys(inp.ents)) {
    const P = v.runners.find((r) => (relay ? r.teamId === teamId : r.ath.id === memberId(u) || r.ath.tm === u));
    if (P?.time) m[u] = [P.place, Math.round(P.time * 100)];
  }
  return cleanSheet({
    ...inp, t: v.runners.map((r) => (r.time ? Math.round(r.time * 100) : 0)),
    p: v.runners.map((r) => (r.place > 0 ? r.place : 0)),
    tp: tRes?.place ?? 0, ts: tRes?.score ?? 0, nt: teams.length, m, q: qualifyOutcome(v, meet, teamId, inp.ents),
    meet: meet.name,
  });
}
// A sheet back into a race with its results, for a career to record. Null if it doesn't fit.
// (A relay is run again: every device runs it the same way.)
/** @param {TeamDef} def @param {Sheet} sheet @returns {TeamRace|null} */
export const raceFromSheet = (def, sheet) => allAtOnce(fromSheetSteps(def, sheet));
/** @param {TeamDef} def @param {Sheet} sheet @returns {Generator<void, TeamRace | null>} */
function* fromSheetSteps(def, sheet) {
  if (isRelay(sheet.ev)) { const r = yield* simulateSteps(def, sheet); return r?.runners.length === sheet.t.length ? r : null; }
  const race = buildTeamRace(def, sheet);
  if (race?.runners.length !== sheet.t.length) return null;
  const v = view(race), fin = /** @type {Runner[]} */ ([]);
  v.runners.forEach((r, i) => {
    if (!(sheet.t[i] > 0 && sheet.p[i] > 0)) return;
    r.done = true; r.time = sheet.t[i] / 100; r.place = sheet.p[i]; r.s = v.D; fin.push(r);
  });
  v.finishers = fin.sort((a, b) => a.place - b.place);
  v.t = fin.at(-1)?.time ?? 0;
  v.done = true;
  return race;
}

// --- a member's career ---------------------------------------------------------------------------------------
// c.mp: { id, team: code, rec: last step recorded, set: last step whose week was set }
/**
 * @param {TeamDef} def @param {Omit<Parameters<typeof K.newCareer>[0], 'region'|'school'> & {prof?:string|null}} o
 * @param {{uid:string, g?:number, now?:number}} w
 */
export function startCareer(def, o, { uid, g = 0, now = Date.now() }) {
  const mp = { id: 'T' + def.code, team: def.code, rec: -1, set: -1, cal: calOf(def), fseed: def.seed, was: wasBefore(def.created) };
  const seed = o.seed ?? ((def.seed ^ hashStr(String(uid))) >>> 0);
  const c = K.newCareer({ ...o, region: def.region, school: schoolOf(def), seed, mp });
  c.profile = o.prof ?? null;
  c.mates = teamMates(def, c.sex, 1);
  // joining later: the runner trains the weeks the team has already had, on the coach's plan
  for (let n = 0; n < 1000 && careerStep(c) < g && !c.over; n++) {
    c.plan.auto = true; K.autoPlan(c);
    K.advanceWeek(c);
    const k = careerStep(c);
    if (K.nextWeek(c) === 'season-end') partBreak(c, def, k);
    mp.rec = mp.set = k;
  }
  c.log = c.log.filter((l) => l.s === c.season).slice(0, 8);
  if (g > 0) K.note(c, `Joined ${def.name} at ${stop(c.team.name)}`, 'good');
  c.joinedAt = now;
  return c;
}
// After the last week of a part of the season: the next part (indoor or outdoor track, on the
// team's calendar), or the summer.
/** @param {Career} c @param {TeamDef} def @param {number} k @returns {string[]} */
function partBreak(c, def, k) {
  mpOf(c).cal = calOf(def);
  const next = stepPos(def, k + 1);
  if (next.season !== c.season || next.part === 'xc') return seasonBreak(c, def);
  const ok = next.part === 'indoor' ? T.startIndoor(c) : T.startTrack(c);
  if (!ok) { // the career's own rule said no (it shouldn't): start the part anyway
    const t = T.ensureTrack(c);
    t.season = next.part; t.cur = null; c.part = 'track'; c.qual = {}; c.weekInjured = null;
  }
  c.sched = teamSchedule(def, c.season, c.sex, next.part);
  c.wi = 0;
  K.autoPlan(c);
  K.saveCareer(c);
  return [`${PART_NAME[next.part]} starts.`];
}
// After the last week of a season: the summer, and the team moves up together.
/** @param {Career} c @param {TeamDef} def @returns {string[]} */
export function seasonBreak(c, def) {
  const lines = [];
  // a redshirt's extra year doesn't hold the team back: it turns pro together after four seasons
  if (c.tier === 'college' && tierOf(c.season + 1) === 'pro') {
    c.redshirt = false;
    c.colSeasons = Math.max(c.colSeasons ?? 0, 3);
  }
  const st = K.endSeason(c);
  if (st === 'recruit') {
    const pid = collegeOf(def), offer = R.signingOptions(c).find((x) => x.pid === pid);
    K.goToCollege(c, { progId: pid, schol: offer?.schol ?? 'none', walkOn: !offer });
    lines.push(`The team goes to ${collegeProg(def).name} together.`);
  } else if (st === 'offseason' || st === 'portal') K.stayInSchool(c);
  else if (st === 'pro-decision') { K.turnPro(c, { team: clubOf(def) }); lines.push(`The team turns pro together, as ${stop(def.name)}`); }
  else if (st === 'retire') { keepRunner(c); c.over = true; lines.push('Time to retire. Your page is under Past careers on the menu.'); }
  if (!c.over) {
    if (c.tier === 'pro') c.team = clubOf(def);
    c.mates = teamMates(def, c.sex, c.season);
  }
  K.saveCareer(c);
  return lines;
}
// Check a sheet against this member's runner: the same runner, near the ratings they had.
/** @param {Career} c @param {Sheet} sheet @param {string} uid */
export function sheetFits(c, sheet, uid) {
  const e = at(sheet.ents, uid);
  if (!e) return false;
  if (e.first !== c.ath.first || e.last !== c.ath.last || e.sex !== c.sex || !!e.out !== !!c.weekOut) return false;
  return ATTR.every((k) => Math.abs(e.a[k] - c.ath.a[k]) <= 5);
}
// A sheet's race; or, if it doesn't fit this member's runner, the race run again on this device
// with the runner as they are (`mine`: their entry now).
/** @param {TeamDef} def @param {Sheet} sheet @param {string} uid @param {boolean} fits @param {() => Entry} mine */
function* sheetRace(def, sheet, uid, fits, mine) {
  const race = fits ? yield* fromSheetSteps(def, sheet) : null;
  if (race) return { race, used: /** @type {Sheet|null} */ (sheet), local: false };
  const inp = { ...sheet, ents: { ...sheet.ents, [uid]: mine() }, live: false };
  const again = yield* simulateSteps(def, inp);
  return { race: again, used: again && sheetFrom(def, inp, again), local: true };
}
/** @param {RaceView} race @param {string} uid this member's runner is the player's */
function markMe(race, uid) {
  for (const r of race.runners) if (r.ath.id === memberId(uid)) { r.ath.id = 'me'; r.isPlayer = true; }
}
/** @param {Career} c */
function currentMeet(c) {
  const e = K.current(c);
  if (e?.type !== 'meet') throw new Error('not a meet week');
  return e.meet;
}
/** @param {Career} c @param {Runner|undefined} P @param {Entry|undefined} e @returns {RaceWhy|null} */
function raceWhyOf(c, P, e) {
  if (P) return e?.un ? 'unattached' : null;
  if (c.weekOut) return c.weekOut;
  if (c.ath.injury > 0) return 'injured';
  return c.redshirt && c.tier === 'college' ? 'redshirt' : 'resting';
}
// Record a meet from its sheet in this member's career. `local` when the sheet didn't fit and
// the meet was run again on this device with this runner as they are.
/** @param {Career} c @param {TeamDef} def @param {Sheet|null} sheet @param {string} uid */
function* recordSheet(c, def, sheet, uid) {
  const meet = currentMeet(c);
  const fits = !!sheet && (sheetFits(c, sheet, uid) || (!at(sheet.ents, uid) && !!c.weekOut));
  const run = sheet ? yield* sheetRace(def, sheet, uid, fits, () => entryOf(c, careerStep(c), { afterSet: true })) : null;
  const race = run?.race;
  if (!run || !race) return { lines: ['The meet could not be run.'], local: true, sheet: null };
  const used = run.used, v = view(race);
  markMe(v, uid);
  const P = v.runners.find((r) => r.ath.id === 'me');
  const e = used ? at(used.ents, uid) : undefined;
  c.raceForm = P && e ? { f: e.form, fit: c.ath.fitness, fat: c.ath.fatigue } : null;
  c.raceWhy = raceWhyOf(c, P, e);
  const out = K.recordMeet(c, v, meet);
  // who got through comes from the team's sheet, not this device's own reckoning
  if (meet.qualify && used) {
    out.lines = out.lines.filter((t) => !/qualif|At-large/.test(t));
    K.noteQual(c, meet, at(used.q, uid) ?? null, out.lines);
  }
  const lines = placeLines(v, P);
  if (run.local) lines.push('The result sent for this meet didn\'t match your runner, so it was run on this device.');
  lines.push(...out.lines);
  return { lines, local: run.local, race, sheet: used };
}
// your place, the friends on the team you beat or who beat you, and the team's place
/** @param {RaceView} race @param {Runner|undefined} P */
function placeLines(race, P) {
  const lines = [];
  if (P?.time) lines.push(`${ordinal(P.place)} of ${race.runners.length} in ${fmtTime(P.time)}.`);
  for (const F of race.runners) {
    if (!F.ath.tm || F === P || !F.time || !P?.time) continue;
    const gap = (Math.abs(Math.round(F.time * 10) - Math.round(P.time * 10)) / 10).toFixed(1); // (as the times beside it are written)
    const who = fullName(F.ath);
    lines.push(P.place < F.place ? `Ahead of ${who} by ${gap} s.` : `${who} was ${gap} s ahead.`);
  }
  const scores = race.teamScores(), tRes = scores.find((t) => t.teamId === race.teamMeet.teamId);
  if (tRes) lines.push(`The team was ${ordinal(tRes.place)} of ${scores.length} with ${tRes.score} points.`);
  return lines;
}

// Record a track meet from its sheets (one per race this member had there) in this member's
// career: each event, the relay, then what the meet meant (rounds, the NCAA lists). A sheet that
// doesn't fit is run again here, as for cross country.
/** @param {Career} c @param {TeamDef} def @param {Sheet[]} sheets @param {string} uid @param {number} g */
function* recordTrackMeet(c, def, sheets, uid, g) {
  const meet = currentMeet(c), cur = beginTrackMeet(c, meet, sheets, uid);
  /** @type {{ev?:EvKey, race:TeamRace, sheet:Sheet|null}[]} */
  const races = [];
  /** @type {string[]} */
  const lines = [];
  let local = false;
  for (const sheet of sheets) {
    // (only before the first is recorded: recording saves, and a page closed halfway through a meet would record that one twice)
    const it = trackSheet(c, def, sheet, uid, g), run = races.length ? allAtOnce(it) : yield* it;
    if (run.local) local = true;
    if (!run.race) continue;
    const v = view(run.race), e = run.used ? at(run.used.ents, uid) : undefined, relay = isRelay(sheet.ev);
    markMe(v, uid);
    c.raceForm = e && !relay ? trackForm(c, e) : null;
    c.raceWhy = cur.unattached && !relay ? 'unattached' : null;
    lines.push(...T.recordTrackRace(c, run.race, meet, sheet.ev).lines);
    races.push({ ev: sheet.ev, race: run.race, sheet: run.used });
  }
  lines.push(...T.finishTrackMeet(c, meet).lines);
  if (local) lines.push('A result sent for this meet didn\'t match your runner, so that race was run on this device.');
  return { lines, local, races, race: races.at(0)?.race ?? null, sheet: races.at(0)?.sheet ?? null };
}

// race-day form in an event: a second event at the meet costs a little
/** @param {Career} c @param {Entry} e */
const trackForm = (c, e) => ({ f: e.form - ((e.k ?? 0) > 0 ? 0.01 : 0), fit: c.ath.fitness, fat: c.ath.fatigue });
// The member's races at the meet: the ones on the sheets (or none, if they didn't set the week).
/** @param {Career} c @param {Meet} meet @param {Sheet[]} sheets @param {string} uid */
function beginTrackMeet(c, meet, sheets, uid) {
  const cur = T.beginMeet(c, meet);
  if (sheets.length) {
    const relay = sheets.find((s) => isRelay(s.ev));
    const first = sheets.find((s) => !isRelay(s.ev));
    cur.events = sheets.flatMap((s) => s.ev ?? []); cur.why = null; // track sheets all have an event
    cur.unattached = !!(first && at(first.ents, uid)?.un);
    cur.relay = relay?.legs && isRelay(relay.ev)
      ? { key: relay.ev, leg: Math.max(0, relay.legs.indexOf(memberId(uid))), mates: relay.legs } : null;
    cur.from ??= {};
  } else if (!cur.why) { cur.events = []; cur.why = 'notset'; }
  return cur;
}
// one race at a track meet: its sheet, or run again here with the member's runner as they are
/** @param {Career} c @param {TeamDef} def @param {Sheet} sheet @param {string} uid @param {number} g */
function trackSheet(c, def, sheet, uid, g) {
  const was = at(sheet.ents, uid);
  /** @returns {Entry} */
  const mine = () => ({
    ...entryOf(c, g, { afterSet: true }), ...(was?.k != null ? { k: was.k } : {}),
    ...(was?.un != null ? { un: was.un } : {}),
  });
  return sheetRace(def, sheet, uid, sheetFits(c, sheet, uid), mine);
}
/**
 * A meet a member's career has recorded, or the race it is waiting for.
 * @typedef {{g:number, title:string, lines:string[], race?:TeamRace|null,
 *   races?:{ev?:EvKey, race:TeamRace, sheet:Sheet|null}[],
 *   local?:boolean, sheet?:Sheet|null}} Recorded
 * @typedef {{g:number, div:DivKey, ev?:EvKey, meet:Meet}} Need
 */
// The member's career, brought up to the team's open step. Weeks the member didn't set are set
// by the computer; meets are recorded from their sheets. Stops at a meet with no sheet yet
// (`need`: someone has to race it or simulate it).
// A track meet needs a sheet for each race this member has there (from `rows`; without them,
// the sheets that have this member in them).
/**
 * @param {Career} c @param {TeamDef} def
 * @param {{g:number, sheets:Record<string, Sheet>, uid:string, rows?:Rows|null, now?:number}} o
 */
export const catchUp = (c, def, o) => allAtOnce(catchUpSteps(c, def, o));
/**
 * The same a step at a time, for a page that has other things to do meanwhile (weeks away can hold races to be run again
 * here: ui/runOut.js). Left off anywhere and begun again, it goes on from the last week recorded.
 * @param {Career} c @param {TeamDef} def @param {Parameters<typeof catchUp>[2]} o
 */
export function* catchUpSteps(c, def, { g, sheets, uid, rows = null }) {
  const mp = mpOf(c);
  /** @type {Recorded[]} */
  const lines = [];
  /** @type {number[]} */
  const auto = [];
  /** @type {Need|null} */
  let need = null;
  for (let n = 0; n < 2000 && !c.over; n++) {
    const k = careerStep(c);
    if (k >= g) break;
    if (mp.set < k) {
      if (c.plan.auto) K.autoPlan(c);
      K.advanceWeek(c);
      mp.set = k;
      auto.push(k);
    }
    const e = K.current(c);
    if (e?.type === 'meet') need = yield* meetWeek(c, def, e, k, { sheets, uid, rows, lines });
    if (need) break;
    const st = K.nextWeek(c);
    mp.rec = k;
    if (st !== 'season-end') { yield; continue; }
    const nx = stepPos(def, k + 1), b = partBreak(c, def, k);
    const title = nx.season === c.season && nx.part !== 'xc' ? PART_NAME[nx.part] : 'The summer';
    if (b.length) lines.push({ g: k, title, lines: b });
    yield; // (not before the next season is begun: a save made at a yield is gone on from)
  }
  K.saveCareer(c);
  return { lines, auto, need };
}
// A meet week: record it from its sheets, or say which race it needs.
/**
 * @param {Career} c @param {TeamDef} def @param {Extract<SchedEntry, {type:'meet'}>} e @param {number} k
 * @param {{sheets:Record<string, Sheet>, uid:string, rows:Rows|null, lines:Recorded[]}} o @returns {Generator<void, Need|null>}
 */
function* meetWeek(c, def, e, k, { sheets, uid, rows, lines }) {
  const meet = e.meet, div = divOf(c.tier, c.sex), skipped = K.meetSkipped(c, e);
  if (!meet.track) {
    if (skipped) return null;
    const sheet = at(sheets, sheetKey(k, div));
    if (!sheet) return { g: k, div, meet };
    const r = yield* recordSheet(c, def, sheet, uid);
    lines.push({ g: k, title: meet.name, lines: r.lines, race: r.race, local: r.local, sheet: r.sheet });
    return null;
  }
  const evs = rows ? memberRaces(def, rows, k, div, uid)
    : Object.values(sheets)
      .flatMap((s) => (s.g === k && s.div === div && s.ev != null && at(s.ents, uid) ? [s.ev] : [])).sort(relayLast);
  const miss = evs.find((ev) => !at(sheets, sheetKey(k, div, ev)));
  if (miss != null) return { g: k, div, ev: miss, meet };
  if (evs.length || !skipped) {
    const r = yield* recordTrackMeet(c, def, evs.map((ev) => sheets[sheetKey(k, div, ev)]), uid, k);
    lines.push({
      g: k, title: meet.name, lines: r.lines, race: r.race, races: r.races, local: r.local, sheet: r.sheet,
    });
  }
  return null;
}
// The member sets their week: the week's training happens now, and the runner as they come out
// of it is what races on Saturday.
/** @param {Career} c @param {number} g */
export function setWeek(c, g) {
  const mp = mpOf(c);
  if (careerStep(c) !== g || mp.set >= g || c.over) return null;
  const rep = K.advanceWeek(c);
  mp.set = g;
  K.saveCareer(c);
  return rep;
}

// --- the team page ---------------------------------------------------------------------------------------
/**
 * @typedef {{uid:string, ev?:EvKey, place:number, time:number, of:number, live:boolean}} RaceLine
 * @typedef {{tp:number, nt:number, ts:number, of:number, live:boolean, m:Record<string, [number, number]>}} XcDiv
 * @typedef {{races:RaceLine[], live:boolean}} TrackDiv
 * @typedef {XcDiv | TrackDiv} DivResult
 * @typedef {{g:number, part:TeamPart, week:number, name:string, course:string, champ:boolean, needs:string|null,
 *   divs:Partial<Record<string, DivResult>>, out:string[]}} MeetRow (out: the divisions nobody here got through to)
 */
// The team's meets in a season, with each division's team result (cross country), or each
// member's races (track: `races`, [{ uid, ev, place, time, of }]).
/** @param {TeamDef} def @param {Record<string, Sheet>} sheets @param {number} season @param {Rows} [rows] who was in what: without them, nothing is said of a track championship nobody got to */
export function seasonResults(def, sheets, season, rows) {
  /** @type {MeetRow[]} */
  const out = [];
  /** @type {Record<string, Sheet[]>} */
  const byStep = {};
  for (const s of Object.values(sheets)) if (s.ev != null) (byStep[`${s.g}|${s.div}`] ??= []).push(s);
  for (const sex of /** @type {Sex[]} */ (['F', 'M'])) {
    const div = divOf(tierOf(season), sex);
    for (const part of partsOf(def, season)) {
      teamSchedule(def, season, sex, part).forEach((e, wi) => {
        if (e.type !== 'meet') return;
        const g = stepOf(season, wi, part, def);
        let row = out.find((x) => x.g === g);
        if (!row) {
          row = {
            g, part, week: e.week, name: e.meet.name, course: e.meet.course, champ: !!e.meet.champ,
            needs: e.meet.needs ?? null, divs: {}, out: [],
          };
          out.push(row);
        }
        const res = part === 'xc'
          ? xcResult(at(sheets, sheetKey(g, div))) : trackResult(at(byStep, `${g}|${div}`) ?? []);
        if (res) row.divs[div] = res; else if (nobodyIn(def, sheets, g, div, rows)) row.out.push(div);
      });
    }
  }
  return out.sort((a, b) => a.g - b.g);
}
/** @param {Sheet|undefined} s @returns {DivResult|null} */
const xcResult = (s) => (s ? { tp: s.tp, nt: s.nt, ts: s.ts, of: s.of, live: s.live, m: s.m } : null);
/** @param {Sheet[]} list @returns {DivResult|null} */
function trackResult(list) {
  if (!list.length) return null;
  list.sort((a, b) => relayLast(a.ev, b.ev));
  const races = list.flatMap((s) => Object.entries(s.m)
    .map(([uid, [place, cs]]) => ({ uid, ev: s.ev, place, time: cs / 100, of: s.of, live: s.live })));
  return { races, live: list.some((s) => s.live) };
}
// Each member's season: results, best place, and how often they beat a teammate who is a friend.
/** @param {TeamDef} def @param {Record<string, Sheet>} sheets @param {Rows} rows @param {number} season */
export function standings(def, sheets, rows, season) {
  const list = Object.entries(rows).flatMap(([uid, r]) => (r && !r.left ? [{
    uid, e: r.ath, races: 0, best: 0, sum: 0, w: 0, l: 0,
    res: /** @type {{g:number, meet:string, place:number, of:number, time:number, live:boolean}[]} */ ([]),
  }] : []));
  const by = new Map(list.map((x) => [x.uid, x]));
  for (const s of Object.values(sheets).sort((a, b) => a.g - b.g)) {
    if (s.ev != null || stepPos(def, s.g).season !== season) continue; // cross country
    const ids = Object.keys(s.m).filter((u) => by.has(u));
    for (const u of ids) {
      const x = by.get(u), [pl, cs] = s.m[u];
      if (!x) continue;
      x.races++; x.sum += pl; x.best = x.best ? Math.min(x.best, pl) : pl;
      x.res.push({ g: s.g, meet: s.meet ?? '', place: pl, of: s.of, time: cs / 100, live: s.live });
      const rest = ids.filter((v) => v !== u);
      x.w += rest.filter((v) => pl < s.m[v][0]).length;
      x.l += rest.filter((v) => !(pl < s.m[v][0])).length;
    }
  }
  /** @param {{races:number, sum:number}} x */
  const avg = (x) => (x.races ? x.sum / x.races : 999);
  return list.sort((a, b) => b.w - a.w || a.l - b.l || avg(a) - avg(b) || (b.e?.ovr ?? 0) - (a.e?.ovr ?? 0));
}
