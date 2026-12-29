// Career mode: meets. Who runs, the field, the race, and recording the result. career.js
// re-exports all of it.

import { RNG, clamp, fmtTime, ordinal, signPct, stop } from '../util.js';
import { ovr, dayFormRoll } from '../sim/athlete.js';
import { courseById, courseFor, meetDistance } from '../data/courses.js';
import { Race } from '../sim/race.js';
import { wayKey } from '../sim/route.js';
import { makeField, BASE_LEVEL, scoringFor, UNATTACHED } from './fields.js';
import { freshness, formLabel } from './training.js';
import * as W from './workouts.js';
import { askLift, askRace } from './asks.js';
import { confIn, asIn, programById, NATIONALS, throughTo, firstHome, drawOn, drawRegion, divOf } from './programs.js';
import * as T from './track.js';
import { ratingOf, ratingLines } from './bests.js';
import * as RV from './rivals.js';
import { coachSaw } from './coachSaw.js';
import { jucoLetters } from './recruiting.js';
import { meetTeams, missedState } from './homeState.js';
import { stateField } from './stateField.js';
import { afterFall, isBrooks } from './hsFall.js';
import {
  hooks, note, saveCareer, current, program, inJuco, divFor, depthChart, noteRan, ensureCol, colStr, colHas, collegePoll, pollRank, formSeconds,
} from './career.js';
import { applyRaceHurt, injure, wks, B } from './careerWeek.js';
import { meetForecastFor } from './weekWeather.js';
import { awardFor } from './ceremony.js';
export { meetForecastFor };
import { raced } from './proLife.js';
import { noteFinish } from './followers.js';
import { ivyRace } from './ivy.js';
import { JV_FIELD, inJv, jvTeam, madeSeven, minuteLine, raceName } from './varsity.js';
import { easyFor } from './easyMeets.js';
import { isTempo, tempoTeams } from '../sim/easyRace.js';

/**
 * @typedef {import('./career.js').Career} Career
 * @typedef {import('./career.js').Athlete} Athlete
 * @typedef {import('./career.js').Body} Body
 * @typedef {import('./career.js').BodyEvent} BodyEvent
 * @typedef {import('./career.js').Injury} Injury
 * @typedef {import('./career.js').Mood} Mood
 * @typedef {import('./career.js').Tier} Tier
 * @typedef {import('./career.js').Part} Part
 * @typedef {import('./career.js').Out} Out
 * @typedef {import('./career.js').Plan} Plan
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').Schol} Schol
 * @typedef {import('./career.js').NiggleMode} NiggleMode
 * @typedef {import('./career.js').RehabPlan} RehabPlan
 * @typedef {import('./career.js').RaceLike} RaceLike
 */
/**
 * @typedef {import('./career.js').Team} Team
 * @typedef {import('./career.js').Sex} Sex
 * @typedef {import('./career.js').QualHow} QualHow
 * @typedef {import('./career.js').RaceWhy} RaceWhy
 * @typedef {import('./career.js').XcResult} XcResult
 * @typedef {import('./career.js').RaceRunner} RaceRunner
 * @typedef {import('./career.js').Include} Include
 */
// --- meets -------------------------------------------------------------------
/** @type {Team} the national team, at senior meets that aren't for clubs */
export const USA_TEAM = {
  id: 'tME', name: 'United States', short: 'USA', colors: ['#0a3161', '#ffffff'], kitStyle: 'band',
};
export { UNATTACHED };
/** @param {Career} c @param {Meet|null} [meet] */
export const myTeamForRace = (c, meet) => {
  if (meet?.guest) return UNATTACHED;
  return c.tier === 'pro' && !meet?.clubs ? USA_TEAM : c.team;
};

/** @typedef {{runs:boolean, athletes:Athlete[], why?:RaceWhy, indiv?:boolean, unattached?:boolean, jv?:boolean}} Squad */
// Who runs for you at this meet, and whether you do.
// `why`: 'injured', or 'resting' a niggle (see outThisWeek)
/** @param {Career} c @param {Meet} meet @param {{injured?:boolean, why?:RaceWhy}} [o] @returns {Squad} */
export function squadFor(c, meet, { injured = c.weekInjured ?? c.ath.injury > 0, why = c.weekOut ?? 'injured' } = {}) {
  /** @param {Athlete[]} athletes @returns {Squad} */
  const out = (athletes) => ({ runs: false, why, athletes });
  if (meet.guest) return injured ? out([]) : { runs: true, athletes: [c.ath] };
  if (!injured && inJv(c, meet)) return { runs: true, athletes: jvTeam(c), jv: true };
  if (c.tier === 'hs' && (isBrooks(meet) || (meet.key === 'nationals' && c.qual[(meet.needs ?? '') + 'How'] === 'indiv'))) {
    return injured ? out([]) : { runs: true, athletes: [c.ath], indiv: true };
  }
  if (c.tier !== 'college') {
    const mates = c.mates.filter((m) => !m.injury).sort((x, y) => ovr(y.a) - ovr(x.a))
      .slice(0, c.tier === 'pro' ? 5 : 6);
    return injured ? out(mates) : { runs: true, athletes: [c.ath, ...mates] };
  }
  return collegeSquad(c, meet, injured, out);
}
/**
 * @param {Career} c @param {Meet} meet @param {boolean} injured @param {(a:Athlete[]) => Squad} out
 * @returns {Squad}
 */
function collegeSquad(c, meet, injured, out) {
  const me = c.ath;
  // qualified for nationals on your own: you go, the team stays home
  if (meet.needs && c.qual[meet.needs + 'How'] === 'indiv') {
    return injured ? out([]) : { runs: true, athletes: [me], indiv: true };
  }
  const chart = depthChart(c).filter((x) => !(x.me && injured));
  const mates = chart.filter((x) => !x.me).map((x) => x.ath).slice(0, 7);
  const top7 = chart.slice(0, 7), top = top7.map((x) => x.ath);
  if (injured) return out(mates);
  if (c.redshirt) {
    return meet.open
      ? { runs: true, unattached: true, athletes: mates } : { runs: false, why: 'redshirt', athletes: mates };
  }
  if (top7.some((x) => x.me)) return { runs: true, athletes: top };
  return meet.open ? { runs: true, athletes: [...top, me] } : { runs: false, why: 'not-selected', athletes: top };
}

// Who runs for a career at a meet, and how they come into it: the squad, the teams to put in the
// field, and the athlete's form on the day (rolled from `rng`). Notes the form in the save.
/** @param {Career} c @param {Meet} meet @param {RNG} rng */
export function meetEntry(c, meet, rng) {
  const team = myTeamForRace(c, meet), me = c.ath, sq = squadFor(c, meet), out = !sq.runs;
  const extra = { [me.id]: { freshness: freshness(me), dayForm: dayFormRoll(rng, me) + (me.morale - 0.6) * 0.01 } };
  c.raceForm = out ? null : { f: extra[me.id].freshness, fit: me.fitness, fat: me.fatigue };
  c.raceWhy = whyOf(sq); c.raceJv = sq.jv || undefined;
  /** @type {Include[]} */
  const include = sq.unattached
    ? [{ team, athletes: sq.athletes }, { team: UNATTACHED, athletes: [me], extra }]
    : [{ team, athletes: sq.athletes, extra }];
  return { team, sq, out, include };
}

/** @param {Squad} sq @returns {RaceWhy|null} */
function whyOf(sq) {
  if (sq.why) return sq.why;
  if (sq.unattached) return 'unattached';
  return sq.indiv ? 'indiv' : null;
}

// Another person's athlete in the same race (a shared career): the same team, the same team in
// the race (their own squad stays at home); otherwise their own team.
/** @param {{c:Career, rng:RNG}} o @param {Meet} meet @param {Include[]} include @param {string[]} humans */
function joinMore(o, meet, include, humans) {
  const en = meetEntry(o.c, meet, o.rng);
  if (!en.out) humans.push(o.c.ath.id);
  for (const x of en.include) {
    const same = include.find((y) => y.team.id === x.team.id);
    if (!same) { include.push(x); continue; }
    for (const a of x.athletes) if (a === o.c.ath && !same.athletes.includes(a)) same.athletes.push(a);
    same.extra = { ...same.extra, ...x.extra };
  }
}
// who else the field is drawn from: the poll, the conference, the region
/** @param {Career} c @param {Meet} meet @returns {Partial<Omit<import('./fields.js').FieldOpts, 'strength'>> & { strength?: Record<string, number> }} */
function fieldOpts(c, meet) {
  const prog = program(c);
  if (!prog) return {};
  // the field comes from your own division (Division II, III and the NAIA race their own seasons)
  ensureCol(c);
  const strength = colStr(c), div = divOf(prog), has = colHas(c);
  const thru = meet.needs ? String(c.qual[`${meet.needs}In`] ?? '') : '';
  switch (meet.pool) {
    case 'conf': return { strength, ...drawOn(c.sex, div, has, null), only: confIn(prog, c.sex, has) };
    case 'region': return { strength, ...drawRegion(meet.region ?? prog.region, c.sex, div, has, meet.key === 'regional') };
    case 'best': return { strength: Object.fromEntries(collegePoll(c).map((r) => [r.id, r.pts])), best: true, ...drawOn(c.sex, div, has, null), ...(thru ? { only: thru.split(',') } : {}) };
    default: return { strength, ...drawOn(c.sex, div, has) };
  }
}

// `more`: other people's athletes in the same race (a shared career): [{ c, rng }]. Each one's
// athlete must have its own id. `players`: ids of runners the hooks put in the field who are
// raced by people, not the computer (a live league race).
/** @param {Career} c @param {Meet} meet @param {{more?:{c:Career, rng:RNG}[], players?:string[]}} [o] */
export function buildMeet(c, meet, { more = [], players = [] } = {}) {
  // your next event (see track.js)
  if (meet.track) return W.applyWarmup(c, applyRaceHurt(c, T.buildTrackRace(c, meet)));
  const race = new Race(meetSetup(c, meet, { more, players }));
  for (const x of [c, ...more.map((o) => o.c)]) askLift(x, race);
  return W.applyWarmup(c, applyRaceHurt(c, RV.tagRace(c, Object.assign(race, { cseed: c.seed }))));
}
/**
 * A cross country meet's race, all but built: who runs, where and how far.
 * @param {Career} c @param {Meet} meet @param {{more?:{c:Career, rng:RNG}[], players?:string[]}} [o]
 */
export function meetSetup(c, meet, { more = [], players = [] } = {}) {
  const rng = new RNG(c.seed + c.season * 1009 + c.wi * 31 + 7);
  const divKey = divFor(c.tier, c.sex), course = courseFor(meet.course);
  const dist = meetDistance(meet, course, divKey, c.sex);
  const { team, sq, out, include } = meetEntry(c, meet, rng), jv = sq.jv ? JV_FIELD[c.sex] : null; // (varsity.js)
  const real = meet.key === 'state' ? stateField(meet.st, { div: c.sex === 'F' ? 'hsG' : 'hsB', ev: null }) : null; // as fast as that state's own
  const level = BASE_LEVEL[c.tier] + (real?.lvl ?? meet.lvl) + (jv?.level ?? 0);
  const humans = [...(out ? [] : [c.ath.id]), ...players];
  for (const o of more) joinMore(o, meet, include, humans);
  const opts = fieldOpts(c, meet);
  addRivals(c, meet, include, rng, { divKey, level, strength: opts.strength ?? null, myTeam: team, more });
  hooks.field?.(c, meet, include, { divKey, team }); // friends in a league (league.js)
  const field = makeField(rng, { divKey, level, ...fieldShape(c, meet, include), ...(real ? { wide: real.wide } : {}), ...opts, ...(jv ? { wide: jv.wide, floor: jv.floor } : {}) });
  return {
    course, divKey, distance: dist, entrants: field.entrants, teams: field.teams, playerIds: humans,
    ...easyFor(meet, null, [c.seed, c.season, c.wi], team.id),
    scoring: scoringFor(c.tier), meetName: raceName(meet, !!jv), award: jv ? null : awardFor('c', c, meet), forecast: meetForecastFor(c, meet) ?? undefined,
  };
}

// how many more teams, from where, and who is already in
/** Runners on their own at a college nationals are as good as a middling team's best there. @param {Career} c @param {Meet} meet */
function soloUp(c, meet) {
  const ids = String(c.qual[`${meet.needs}In`] ?? '').split(','), rows = collegePoll(c), of = rows.filter((r) => ids.includes(r.id));
  const by = of.length ? of : rows.slice(0, meet.nTeams);
  return by.reduce((s, r) => s + r.pts, 0) / Math.max(1, by.length);
}
/** @param {Career} c @param {Meet} meet @param {Include[]} include */
function fieldShape(c, meet, include) {
  // a rival who qualified alone runs alone
  const realTeams = include.filter((x) => x.team.id !== 'open' && !x.indiv).length;
  const region = c.tier === 'hs' && !meet.big && meet.key !== 'nationals' ? c.region : null;
  const exclude = include.map((x) => x.team.id).concat(c.tier === 'pro' ? ['nUSA'] : []);
  const solo = meet.solo && { ...meet.solo, n: meet.solo.n - include.length + realTeams, ...(c.tier === 'college' ? { up: soloUp(c, meet) } : {}) };
  return { pool: meetTeams(meet, c.team.id), solo, nTeams: Math.max(meet.nTeams === 0 ? 0 : 1, (meet.nTeams ?? 0) - realTeams), region, include, clubs: meet.clubs, from: meet.from, wide: meet.wide, exclude };
}

// Rivals turn up where they would really race, with their teams (see rivals.js); in a shared
// career, the other players' rivals too (not those from a player's own school).
/**
 * @param {Career} c @param {Meet} meet @param {Include[]} include @param {RNG} rng
 * @param {{divKey:import('../sim/types.js').DivKey, level:number, strength:Record<string, number>|null, myTeam:Team,
 *   more:{c:Career, rng:RNG}[]}} ctx
 */
function addRivals(c, meet, include, rng, { more, ...o }) {
  RV.includeXC(c, meet, include, rng, o);
  if (!more.length) return;
  const skip = [o.myTeam.id, ...more.map((m) => myTeamForRace(m.c, meet).id)];
  const seen = new Set(include.flatMap((x) => x.athletes.map((a) => a.id)));
  for (const m of more) RV.includeXC(m.c, meet, include, rng, { ...o, skip, seen });
}

/** @type {Record<string, string>} */
const WHY_LINE = {
  injured: 'Injured.', resting: 'Rested a niggle.', redshirt: 'Redshirting.', 'not-selected': 'Not picked.',
};
/** @type {Record<QualHow, (meet:string) => string>} */
const QUAL_LINE = {
  team: (m) => `The team qualified for ${m}.`,
  atlarge: (m) => `At-large bid for ${m}.`,
  indiv: (m) => `You qualified for ${m} on your own.`,
};
// How a qualifying meet went (`how`, null: not through): in the save, and a line about the next round.
/** @param {Career} c @param {Meet} meet @param {QualHow|null} how @param {string[]} lines @param {string} [miss] why it wasn't enough, in a real state */
export function noteQual(c, meet, how, lines, miss = '') {
  c.qual[meet.key] = !!how;
  c.qual[meet.key + 'How'] = how;
  const nextM = c.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key);
  if (nextM?.type !== 'meet') return;
  if (!how && miss) { c.qual[`${meet.key}Miss`] = miss; lines.push(miss); return; }
  const nm = nextM.meet.name, the = nm === 'Nike Cross Nationals' ? nm : `the ${nm}`;
  lines.push(how ? QUAL_LINE[how](the) : `Not enough to qualify for ${the}.`);
}
/** @typedef {{lines:string[], pr?:boolean, form?:{f:number, label:string, sec:number}}} MeetOutcome */
/** @typedef {ReturnType<RaceLike['teamScores']>[number]} TeamScore */

/** @param {Career} c @param {RaceLike} race @param {Meet} meet @returns {MeetOutcome} */
export function recordMeet(c, race, meet) {
  if (meet.track) {
    const out = T.recordTrackRace(c, race, meet, race.ev ?? race.D);
    out.lines.push(...T.finishTrackMeet(c, meet).lines);
    return out;
  }
  const P = race.runners.find((r) => r.ath.id === 'me');
  const res = race.results(), teams = race.teamScores();
  const tRes = teams.find((t) => t.teamId === myTeamForRace(c, meet).id);
  const entry = xcEntry(c, race, meet, tRes, teams.length);
  /** @type {MeetOutcome} */
  const out = { lines: [] };
  const rvLines = RV.afterRace(c, race, meet); // rivals and the head-to-head
  if (P) {
    ranRace(c, race, meet, P, { entry, out });
    afterRace(c, race, P, tRes, out);
    out.lines.push(...rvLines, ...coachSaw(c, race, meet), ...raced(c, meet, race.D));
    if (meet.champ && !c.raceJv) champLines(c, meet, P.place);
  } else {
    entry.place = null; entry.why = c.raceWhy ?? 'injured';
    out.lines.push(WHY_LINE[entry.why] || WHY_LINE.injured);
  }
  out.lines.push(...askRace(c, race));
  if (meet.champ && !c.raceJv && tRes?.place === 1) {
    c.trophies.push({
      s: c.season, tier: c.tier, title: meet.name, place: 1, team: true, label: `Team title, ${meet.name}`,
    });
  }
  if (c.tier === 'college') {
    const easy = tempoTeams(race); // (a team that ran it as a tempo hasn't lost to anyone)
    updatePoll(c, teams.filter((t) => !easy.has(t.teamId)));
    noteRan(c, res.filter((x) => x.r.teamId === c.team.id).map((x) => x.r.ath.id));
  }
  /** @param {NonNullable<Meet['qualify']>} q */
  const how = (q) => qualifyHow(c, q, { P, res, teams, tRes }, meet.key);
  if (meet.qualify) noteQual(c, meet, how(meet.qualify), out.lines, meet.st && meet.key !== 'state' ? missLine(meet, meet.qualify, { P, res, teams, tRes }) : '');
  c.history.push(entry); noteFinish(c, race, entry.key);
  if (P) firsts(c, entry, tRes, out.lines);
  if (P && meet.key === 'nationals' && inJuco(c)) { const wrote = jucoLetters(c); if (wrote) out.lines.push(wrote); }
  hooks.recorded?.(c, race, meet, entry);
  c.results[c.season + ':' + meet.key] = entry;
  afterFall(c, meet, how, out.lines);
  noteMeet(c, meet, P, tRes, entry);
  const itch = ivyRace(c, race, meet, myTeamForRace(c, meet).id);
  if (itch) out.lines.push(itch);
  saveCareer(c);
  return out;
}
/**
 * @param {Career} c @param {RaceLike} race @param {Meet} meet @param {TeamScore|undefined} tRes
 * @param {number} nTeams
 */
function xcEntry(c, race, meet, tRes, nTeams) {
  const res = race.results();
  /** @type {XcResult} */
  const entry = {
    s: c.season, tier: c.tier, year: c.year, week: current(c)?.week ?? 0, meet: raceName(meet, c.raceJv), key: c.raceJv ? `${meet.key}-jv` : meet.key,
    course: meet.course, dist: race.D, of: res.length, teamPlace: tRes?.place ?? null,
    teamScore: tRes?.score ?? null, teams: nTeams, win: res[0]?.r.time ?? null, ...(c.raceJv ? { jv: true } : {}),
  };
  return entry;
}
/**
 * @param {Career} c @param {Meet} meet @param {RaceRunner|undefined} P
 * @param {TeamScore|undefined} tRes @param {XcResult} entry
 */
function noteMeet(c, meet, P, tRes, entry) {
  const of = entry.of;
  const team = tRes ? `; team ${ordinal(tRes.place)}` : '';
  if (P) {
    const t = `${entry.meet}: ${ordinal(P.place)} of ${of} in ${fmtTime(Number(P.time))}${team}.`;
    note(c, t, P.place <= 3 ? 'good' : '');
  }
  else if (tRes) note(c, `${meet.name}: the team placed ${ordinal(tRes.place)}. ${WHY_LINE[entry.why ?? ''] || ''}`);
}
/** The day you make the seven, and a whole minute broken for 5K (varsity.js): first of the lines, and in the diary.
 * @param {Career} c @param {XcResult} entry @param {TeamScore|undefined} tRes @param {string[]} lines */
function firsts(c, entry, tRes, lines) {
  const k = tRes ? tRes.runners.findIndex((x) => x.r.ath.id === 'me') : -1;
  for (const t of [minuteLine(c), c.raceJv ? null : madeSeven(c, k >= 0 ? k + 1 : null)]) if (t) { lines.unshift(t); note(c, t, 'good'); entry.firsts = entry.firsts ? `${t}\n${entry.firsts}` : t; }
}
// Your race: the entry, racing hurt, falls, the course PR and the rating.
/**
 * @param {Career} c @param {RaceLike} race @param {Meet} meet @param {RaceRunner} P
 * @param {{entry:XcResult, out:MeetOutcome}} o
 */
function ranRace(c, race, meet, P, { entry, out }) {
  const time = Number(P.time);
  entry.place = P.place; entry.time = time;
  entry.rating = ratingOf(race, P); // performance rating (js/sim/rating.js)
  if (P.falls) entry.fell = P.falls;
  const hurt = c.raceHurt;
  if (hurt?.s === c.season && hurt.wi === c.wi) {
    entry.hurt = +hurt.pen.toFixed(4);
    const s = formSeconds(hurt.pen, race.D, c.sex, c.tier);
    out.lines.push(`Racing on ${hurt.why.join(' and ')} cost you about ${s} s.`);
  }
  fallLines(c, P, out.lines);
  if (c.raceWhy === 'unattached') entry.unattached = true;
  const prKey = `${meet.course}:${race.D}${wayKey(race.course, race.D).replace('|', ':')}`, prev = Object.hasOwn(c.prs, prKey) ? c.prs[prKey] : null;
  if (!prev || time < prev.time) {
    c.prs[prKey] = { time, s: c.season, meet: meet.name };
    if (prev) { out.lines.push(`Course PR at ${courseById(meet.course)?.name}, ${fmtTime(time)}.`); out.pr = true; }
  }
  out.lines.push(...ratingLines(c, entry));
  if (!c.raceForm) return;
  // race-day form and what it was worth
  const f = c.raceForm.f, L = formLabel(f), sec = formSeconds(f, race.D, c.sex, c.tier);
  entry.form = +f.toFixed(4);
  out.form = { f, label: L.label, sec };
  out.lines.push(`Race-day form ${signPct(f)}, ${L.label.toLowerCase()}.`);
  c.lastRaceForm = { ...c.raceForm, s: c.season, w: entry.week, meet: meet.name };
}
// a fall: a sprained ankle, or only grazes
/** @param {Career} c @param {RaceRunner} P @param {string[]} lines */
function fallLines(c, P, lines) {
  if (P.hurt && !c.ath.injury) {
    const inj = injure(c, 'ankle', new RNG(c.seed + c.season * 131 + c.wi * 17), { cause: 'fall' });
    lines.push(`You fell and sprained your ${B.siteName(c.ath, 'ankle')}. Out ${wks(inj.total)}.`);
  } else if (P.falls) lines.push(`You fell ${P.falls > 1 ? `${P.falls} times` : 'once'}, but it's only grazes.`);
}
// Where you finished on your own team, and what the race did for morale, race sense and fatigue.
/**
 * @param {Career} c @param {RaceLike} race @param {RaceRunner} P @param {TeamScore|undefined} tRes
 * @param {MeetOutcome} out
 */
function afterRace(c, race, P, tRes, out) {
  const k = c.tier === 'college' && tRes ? tRes.runners.findIndex((x) => x.r.ath.id === 'me') : -1;
  if (k >= 0) out.lines.push(`${ordinal(k + 1)} for ${stop(c.team.name)}`);
  const a = c.ath, mine = ovr(a.a);
  const exp = 1 + race.runners.filter((r) => r.ath.id !== 'me' && ovr(r.ath.a) > mine && !isTempo(race, r)).length;
  const delta = clamp((exp - P.place) / Math.max(4, exp), -0.6, 0.6);
  a.morale = clamp(a.morale + delta * 0.18, 0.1, 1);
  a.a.iq = clamp(a.a.iq + 0.35 * clamp((a.pot + 4 - a.a.iq) / 25, 0, 1), 1, 99);
  a.fatigue = clamp(a.fatigue + 0.12, 0, 1.6);
}
/** @param {Career} c @param {Meet} meet @param {number} place */
function champLines(c, meet, place) {
  const label = `${meet.champ} champion`;
  if (place <= 3) {
    const what = place === 1 ? label : `${ordinal(place)} at ${meet.name}`;
    c.trophies.push({ s: c.season, tier: c.tier, title: meet.name, place, label: what });
  }
  const Name = meet.name.toUpperCase().slice(0, 1) + meet.name.slice(1);
  if (place === 1) note(c, `${Name}. You're the ${/^NCAA|^NAIA|^NJCAA|^CCCAA|^NWAC|^Brooks/.test(label) ? label : label.toLowerCase()}.`, 'good');
}
// Through to the next round: as a team, an at-large bid on the poll, or on your own (the top few
// who are not on a qualifying team).
/**
 * @param {Career} c @param {NonNullable<Meet['qualify']>} q
 * @param {{P:RaceRunner|undefined, res:{place:number, r:RaceRunner}[], teams:TeamScore[], tRes:TeamScore|undefined}} r
 * @param {string} key the meet's
 * @returns {QualHow|null}
 */
function qualifyHow(c, q, { P, res, teams, tRes }, key) {
  const prog = program(c);
  const has = colHas(c);
  if (q.field && prog) {
    // the real way (NATIONALS): the first teams here, the others' first as the poll has them, and the best of the rest
    const by = NATIONALS[divOf(prog)].by, first = firstHome(prog, teams, q.teams ?? 0, (id) => asIn(programById(id), has)?.[by]);
    const ids = throughTo(divOf(prog), collegePoll(c).map((r) => r.id), { key: prog[by], ids: first });
    c.qual[`${key}In`] = ids.join(',');
    if (tRes && first.includes(tRes.teamId)) return 'team';
    if (tRes && ids.includes(tRes.teamId)) return 'atlarge';
    if (!P) return null;
    const thru = new Set(ids);
    return res.filter((x) => x.place < P.place && !thru.has(x.r.teamId)).length < (q.indiv ?? 0) ? 'indiv' : null;
  }
  const nTeams = q.teams ?? 0, atLarge = q.atLarge ?? 0, indiv = q.indiv ?? 0;
  if (tRes && tRes.place <= nTeams) return 'team';
  if (atLarge && tRes && pollRank(c) <= atLarge) return 'atlarge';
  if (!P) return null;
  if (q.any && P.place <= indiv) return 'indiv'; // (the first runners in, whatever their team did)
  // the individual places go to the best runners not on a team that's through (as at every level)
  const poll = atLarge ? collegePoll(c) : [];
  const rank = (/** @type {string} */ id) => poll.find((r) => r.id === id)?.rank ?? 99;
  const inTeams = new Set(teams.filter((t) => t.place <= nTeams || (atLarge && rank(t.teamId) <= atLarge)).map((t) => t.teamId));
  return res.filter((x) => x.place < P.place && !inTeams.has(x.r.teamId)).length < indiv ? 'indiv' : null;
}

/** State missed at a real state's round, in words. @param {Meet} meet @param {NonNullable<Meet['qualify']>} q
 * @param {{P:RaceRunner|undefined, res:{place:number, r:RaceRunner}[], teams:TeamScore[], tRes:TeamScore|undefined}} r */
function missLine(meet, q, { P, res, teams, tRes }) {
  const inTeams = new Set(teams.filter((t) => t.place <= (q.teams ?? 0)).map((t) => t.teamId)), n = q.indiv ?? 0;
  const last = n ? res.filter((x) => q.any || !inTeams.has(x.r.teamId)).slice(0, n).at(-1) : null;
  return missedState(meet.name, q, { me: P ? { place: P.place, time: Number(P.time) } : null, team: tRes?.place ?? null, last: last ? { place: last.place, time: Number(last.r.time) } : null });
}

// teams that beat the teams ranked above them climb the poll
/** @param {Career} c @param {TeamScore[]} teams */
function updatePoll(c, teams) {
  const col = ensureCol(c);
  const rank = Object.fromEntries(collegePoll(c).map((r) => [r.id, r.rank]));
  const ranked = teams.filter((t) => rank[t.teamId]);
  const byPoll = [...ranked].sort((a, b) => rank[a.teamId] - rank[b.teamId]);
  ranked.forEach((t, i) => {
    const exp = byPoll.findIndex((x) => x.teamId === t.teamId);
    col.adj[t.teamId] = clamp((col.adj[t.teamId] || 0) + clamp(exp - i, -6, 6) * 0.06, -2, 2);
  });
}

