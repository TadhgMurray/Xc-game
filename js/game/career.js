// Career mode: one athlete from freshman year through college to the senior ranks.

import { RNG, clamp, store, fmtTime, ordinal } from '../util.js';
import { makeAthlete, ovr, physiology, dayFormRoll, fullName, shortName } from '../sim/athlete.js';
import { COURSES, courseById, raceDistance, DIVISIONS } from '../data/courses.js';
import { HS_TEAMS, COLLEGES, PRO_CLUBS } from '../data/names.js';
import { Race } from '../sim/race.js';
import { makeField, BASE_LEVEL, scoringFor, teamFromTuple } from './fields.js';
import { seasonSchedule } from './schedule.js';
import { trainWeek, freshness, offseasonGrowth, MILES, ensureTrainingState, FOCUS } from './training.js';

const KEY = 'harrier.career';
export const loadCareer = () => store.get(KEY);
export const saveCareer = (c) => store.set(KEY, c);
export const deleteCareer = () => store.del(KEY);

export const ARCHETYPES = {
  balanced: { label: 'All-rounder', sub: 'No weaknesses, no tricks', mod: {} },
  grinder: { label: 'Grinder', sub: 'Big engine, sets the pace', mod: { end: 4, con: 3, kck: -5, spd: -3 } },
  climber: { label: 'Climber', sub: 'Lives for the hills', mod: { hil: 8, end: 1, kck: -4, spd: -2 } },
  kicker: { label: 'Kicker', sub: 'Waits, then flies', mod: { kck: 9, spd: 5, end: -3, con: -3 } },
  mudder: { label: 'Mudder', sub: 'Better when it is ugly', mod: { mud: 10, hil: 3, spd: -4, kck: -3 } },
};
export const TALENT = {
  walkon: { label: 'Walk-on', sub: 'Starts in the pack', lvl: 38, pot: [76, 84] },
  prospect: { label: 'Prospect', sub: 'Varsity from day one', lvl: 45, pot: [84, 91] },
  phenom: { label: 'Phenom', sub: 'Everyone knows your name', lvl: 52, pot: [91, 98] },
};

export const divFor = (tier, sex) => (tier === 'hs' ? (sex === 'F' ? 'hsG' : 'hsB') : tier === 'college' ? (sex === 'F' ? 'colW' : 'colM') : sex === 'F' ? 'proW' : 'proM');
export const classLabel = (c) => (c.tier === 'pro' ? `Pro, year ${c.year}` : ['Freshman', 'Sophomore', 'Junior', 'Senior'][c.year - 1] + (c.tier === 'college' ? ' (college)' : ''));

export function newCareer(o) {
  const seed = (Math.random() * 1e9) | 0;
  const rng = new RNG(seed);
  const T = TALENT[o.talent];
  const ath = makeAthlete(rng, { sex: o.sex, level: T.lvl, tactic: o.tactic, first: o.first, last: o.last, age: 14 });
  ath.id = 'me';
  for (const [k, d] of Object.entries(ARCHETYPES[o.archetype].mod)) ath.a[k] = clamp(ath.a[k] + d, 15, 99);
  ath.a.end = T.lvl + rng.range(-1, 1);
  ath.pot = Math.round(rng.range(T.pot[0], T.pot[1]));
  Object.assign(ath.look, o.look || {});
  ensureTrainingState(ath, 'hs');
  const school = { ...teamFromTuple(o.school, 'h'), region: o.region, kitStyle: 'sash' };
  const c = {
    v: 1, seed, ath, sex: o.sex, region: o.region, archetype: o.archetype, talent: o.talent,
    tier: 'hs', year: 1, season: 1, wi: 0,
    team: school, mates: [],
    plan: { focus: 'base', miles: MILES.hs.def },
    sched: seasonSchedule('hs', o.region, 1),
    results: {}, qual: {}, prs: {}, history: [], trophies: [], log: [], h2h: {},
    rivals: [],
  };
  c.mates = makeMates(rng, c, 9);
  // three rivals from elsewhere who grow up alongside you
  const otherRegions = Object.keys(HS_TEAMS);
  for (let i = 0; i < 3; i++) {
    const reg = i === 0 ? o.region : rng.pick(otherRegions);
    const sch = rng.pick(HS_TEAMS[reg].filter((t) => t[0] !== o.school[0]));
    const r = makeAthlete(rng, { sex: o.sex, level: T.lvl + rng.range(-2, 4), age: 14 });
    r.pot = Math.round(clamp(ath.pot + rng.range(-5, 4), 70, 98));
    r.rival = true;
    ensureTrainingState(r, 'hs');
    c.rivals.push({ ath: r, team: { ...teamFromTuple(sch, 'h'), region: reg } });
  }
  note(c, `Welcome to ${school.name}. Your coach wants to see what you can do.`, 'good');
  saveCareer(c);
  return c;
}

function makeMates(rng, c, n) {
  const base = c.tier === 'hs' ? BASE_LEVEL.hs - 2 : c.tier === 'college' ? BASE_LEVEL.college - 2 + ((c.team.prestige || 75) - 75) * 0.25 : BASE_LEVEL.pro - 3;
  const out = [];
  for (let i = 0; i < n; i++) {
    const m = makeAthlete(rng, { sex: c.sex, level: base - i * 1.2 + rng.normal(0, 3), age: c.tier === 'hs' ? 14 + (i % 4) : 18 + (i % 4), nation: c.tier === 'pro' ? 'USA' : null });
    m.yr = (i % 4) + 1;
    ensureTrainingState(m, c.tier);
    out.push(m);
  }
  return out;
}

export function note(c, text, kind = '') { c.log.unshift({ s: c.season, w: c.sched[c.wi]?.week ?? 0, text, kind }); c.log = c.log.slice(0, 60); }

export const current = (c) => c.sched[c.wi];
export function meetSkipped(c, e) { return e.type === 'meet' && e.meet.needs && !c.qual[e.meet.needs]; }

export function flat5k(ath) {
  const p = physiology(ath);
  return 5000 / (p.cs / (1 - p.dprime / 5000));
}

// --- the week ----------------------------------------------------------------
const EVENTS = [
  { p: 0.05, t: 'A great session on Tuesday. Coach says you looked strong.', f: (a) => { a.morale = clamp(a.morale + 0.1, 0, 1); }, k: 'good' },
  { p: 0.04, t: 'You picked up a cold and felt flat all week.', f: (a) => { a.fatigue += 0.25; a.fitness -= 0.03; }, k: 'bad' },
  { p: 0.035, t: 'Exams week. Less sleep, more stress.', f: (a) => { a.fatigue += 0.12; a.morale -= 0.05; }, k: 'bad', tiers: ['hs', 'college'] },
  { p: 0.04, t: 'Team pasta dinner. Everyone is buzzing for the next meet.', f: (a) => { a.morale = clamp(a.morale + 0.08, 0, 1); }, k: 'good', tiers: ['hs', 'college'] },
  { p: 0.03, t: 'New spikes arrived. They fit like they were made for you.', f: (a) => { a.morale = clamp(a.morale + 0.05, 0, 1); }, k: 'good' },
  { p: 0.03, t: 'A long run with the seniors turned into a race. You hung on.', f: (a) => { a.a.end += 0.3; a.fatigue += 0.08; }, k: 'good' },
  { p: 0.025, t: 'Altitude camp week. Thin air, big gains.', f: (a) => { a.a.end += 0.5; a.fatigue += 0.1; }, k: 'good', tiers: ['pro'] },
  { p: 0.03, t: 'The local paper ran a profile on you.', f: (a) => { a.morale = clamp(a.morale + 0.06, 0, 1); }, k: 'good', need: (a) => ovr(a.a) > 66 },
];

export function advanceWeek(c) {
  const rng = new RNG(c.seed + c.season * 101 + c.wi * 7);
  const e = current(c);
  const raceWeek = e.type === 'meet' && !meetSkipped(c, e);
  const a = c.ath;
  const tier = c.tier;
  // whether you can race this week is decided before the week's training (which counts injuries down or adds one)
  c.weekInjured = a.injury > 0;
  c.peak = Math.max(c.peak || 0, Math.round(ovr(a.a)));
  const r = trainWeek(a, { focus: c.plan.focus, miles: c.plan.miles, tier, rng, raceWeek });
  const report = { gains: r.gains, injured: r.injured, events: [] };
  if (r.injured) note(c, `Injured: ${rng.pick(['a strained calf', 'shin splints', 'a sore Achilles', 'a tight hamstring', 'a stress reaction in the foot'])}. Out ${r.injured} week${r.injured > 1 ? 's' : ''}.`, 'bad');
  for (const ev of EVENTS) {
    if (ev.tiers && !ev.tiers.includes(tier)) continue;
    if (ev.need && !ev.need(a)) continue;
    if (rng.chance(ev.p)) { ev.f(a); note(c, ev.t, ev.k); report.events.push(ev.t); break; }
  }
  a.fatigue = clamp(a.fatigue, 0, 1.6); a.fitness = clamp(a.fitness, 0, 1.3); a.morale = clamp(a.morale, 0, 1);
  // everyone else trains too
  const foci = ['base', 'threshold', 'intervals', 'hills', 'base', 'speed', 'terrain'];
  for (const m of c.mates) trainWeek(m, { focus: rng.pick(foci), miles: MILES[tier].def, tier, rng, devMul: 0.9 });
  for (const rv of c.rivals) trainWeek(rv.ath, { focus: rng.pick(foci), miles: MILES[tier].def * 1.05, tier, rng, devMul: 1.05 });
  return report;
}

export function nextWeek(c) {
  c.wi++;
  if (c.wi >= c.sched.length) return 'season-end';
  return 'ok';
}

// --- meets -------------------------------------------------------------------
export function myTeamForRace(c, meet) {
  if (c.tier === 'pro' && meet?.clubs) return c.team;
  if (c.tier === 'pro') return { id: 'tME', name: 'United States', short: 'USA', colors: ['#0a3161', '#ffffff'], kitStyle: 'band' };
  return c.team;
}

export function buildMeet(c, meet) {
  const rng = new RNG(c.seed + c.season * 1009 + c.wi * 31 + 7);
  const divKey = divFor(c.tier, c.sex);
  const course = courseById(meet.course);
  const dist = meet.champDist && c.sex === 'M' ? 10000 : raceDistance(course, divKey);
  const level = BASE_LEVEL[c.tier] + meet.lvl;
  const team = myTeamForRace(c, meet);
  const n = c.tier === 'pro' ? 5 : 6;
  const mates = c.mates.filter((m) => !m.injury).sort((x, y) => ovr(y.a) - ovr(x.a)).slice(0, n);
  const include = [];
  const me = c.ath;
  const out = c.weekInjured ?? me.injury > 0;
  const extra = { me: { freshness: freshness(me), dayForm: dayFormRoll(rng, me) + (me.morale - 0.6) * 0.01 } };
  include.push({ team, athletes: out ? mates : [me, ...mates], extra: { [me.id]: extra.me } });
  // rivals show up at the big ones
  if ((meet.big || meet.champ || meet.key === 'invite') && c.tier !== 'pro') {
    for (const rv of c.rivals) {
      if (meet.key === 'conf' && rv.team.region !== c.team.region) continue;
      if (rv.team.id === team.id) continue;
      if (include.some((x) => x.team.id === rv.team.id)) { include.find((x) => x.team.id === rv.team.id).athletes.push(rv.ath); continue; }
      const mm = [];
      for (let k = 0; k < 6; k++) mm.push(makeAthlete(rng, { sex: c.sex, level: level - 1 - k * 1.5, age: rv.ath.age }));
      include.push({ team: rv.team, athletes: [rv.ath, ...mm] });
    }
  }
  if (c.tier === 'pro') for (const rv of c.rivals) {
    if (meet.clubs) continue;
    const ex = include.find((x) => x.team.id === rv.team.id);
    if (ex) ex.athletes.push(rv.ath); else include.push({ team: rv.team, athletes: [rv.ath, ...[0, 1, 2, 3, 4].map((k) => makeAthlete(rng, { sex: c.sex, level: level - k * 1.5, nation: rv.team.nation || null }))] });
  }
  const nTeams = Math.max(1, meet.nTeams - include.length);
  const field = makeField(rng, { divKey, nTeams, level, region: c.tier === 'hs' && !meet.big && meet.key !== 'nationals' ? c.region : null, include, clubs: meet.clubs, exclude: include.map((x) => x.team.id).concat(c.tier === 'pro' ? ['nUSA'] : []) });
  const race = new Race({ course, divKey, distance: dist, entrants: field.entrants, teams: field.teams, playerIds: out ? [] : [me.id], scoring: scoringFor(c.tier), meetName: meet.name });
  return race;
}

export function recordMeet(c, race, meet) {
  const P = race.runners.find((r) => r.ath.id === 'me');
  const res = race.results();
  const teams = race.teamScores();
  const myT = myTeamForRace(c, meet).id;
  const tRes = teams.find((t) => t.teamId === myT);
  const entry = { s: c.season, tier: c.tier, year: c.year, week: current(c).week, meet: meet.name, key: meet.key, course: meet.course, dist: race.D, of: res.length, teamPlace: tRes?.place ?? null, teamScore: tRes?.score ?? null };
  const out = { lines: [] };
  if (P) {
    entry.place = P.place; entry.time = P.time;
    const prKey = `${meet.course}:${race.D}`;
    const prev = c.prs[prKey];
    if (!prev || P.time < prev.time) { c.prs[prKey] = { time: P.time, s: c.season, meet: meet.name }; if (prev) { out.lines.push(`Course PR at ${courseById(meet.course).name}: ${fmtTime(P.time)}, ${fmtTime(prev.time - P.time)} faster than before.`); out.pr = true; } }
    // morale
    const exp = expectedPlace(c, race);
    const delta = clamp((exp - P.place) / Math.max(4, exp), -0.6, 0.6);
    c.ath.morale = clamp(c.ath.morale + delta * 0.18, 0.1, 1);
    c.ath.a.iq = clamp(c.ath.a.iq + 0.35 * clamp((c.ath.pot + 4 - c.ath.a.iq) / 25, 0, 1), 1, 99);
    c.ath.fatigue = clamp(c.ath.fatigue + 0.12, 0, 1.6);
    // rivals
    for (const rv of c.rivals) {
      const R = race.runners.find((r) => r.ath.id === rv.ath.id);
      if (!R) continue;
      const h = (c.h2h[rv.ath.id] ||= { w: 0, l: 0 });
      if (P.place < R.place) { h.w++; out.lines.push(`You beat your rival ${fullName(rv.ath)} (${ordinal(R.place)}). Head to head: ${h.w}–${h.l}.`); }
      else { h.l++; out.lines.push(`${fullName(rv.ath)} beat you, finishing ${ordinal(R.place)}. Head to head: ${h.w}–${h.l}.`); }
    }
    // championships and qualifying
    if (meet.champ) {
      const label = `${meet.champ} ${meet.champ === 'NCAA' || meet.champ === 'World' ? 'champion' : 'champion'}`;
      if (P.place <= 3) c.trophies.push({ s: c.season, tier: c.tier, title: `${meet.name}`, place: P.place, label: P.place === 1 ? label : `${ordinal(P.place)} at ${meet.name}` });
      if (P.place === 1) note(c, `${meet.name.toUpperCase().slice(0, 1) + meet.name.slice(1)}: you are the ${label.toLowerCase()}.`, 'good');
    }
  } else {
    entry.place = null; out.lines.push('You watched from the side with an injury.');
  }
  if (meet.champ && tRes && tRes.place === 1) c.trophies.push({ s: c.season, tier: c.tier, title: meet.name, place: 1, team: true, label: `Team title, ${meet.name}` });
  if (meet.qualify) {
    const q = (P && P.place <= meet.qualify.indiv) || (meet.qualify.teams && tRes && tRes.place <= meet.qualify.teams);
    c.qual[meet.key] = !!q;
    const nextM = c.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key);
    if (nextM) out.lines.push(q ? `Qualified for the ${nextM.meet.name}.` : `Not enough to qualify for the ${nextM.meet.name}.`);
  }
  c.history.push(entry);
  c.results[c.season + ':' + meet.key] = entry;
  if (P) note(c, `${meet.name}: ${ordinal(P.place)} of ${res.length} in ${fmtTime(P.time)}${tRes ? `; team ${ordinal(tRes.place)}` : ''}.`, P.place <= 3 ? 'good' : '');
  saveCareer(c);
  return out;
}

function expectedPlace(c, race) {
  const mine = ovr(c.ath.a);
  return 1 + race.runners.filter((r) => r.ath.id !== 'me' && ovr(r.ath.a) > mine).length;
}

// --- seasons -----------------------------------------------------------------
export function seasonSummary(c) {
  const rows = c.history.filter((h) => h.s === c.season);
  return rows;
}

export function endSeason(c) {
  // a decision still pending from an earlier call (e.g. after a reload): don't grow everyone a second time
  if (c.phase) return c.phase;
  const rng = new RNG(c.seed + c.season * 7919);
  offseasonGrowth(c.ath, rng);
  for (const rv of c.rivals) offseasonGrowth(rv.ath, rng);
  if (c.tier === 'hs' && c.year === 4) return (c.phase = 'recruit');
  if (c.tier === 'college' && c.year === 4) return (c.phase = 'pro-decision');
  if (c.tier === 'pro' && c.ath.age >= 36) return (c.phase = 'retire');
  c.year++; c.season++;
  // roster turnover
  for (const m of c.mates) { offseasonGrowth(m, rng); m.yr = (m.yr || 1) + 1; }
  if (c.tier !== 'pro') {
    const leaving = c.mates.filter((m) => m.yr > 4).length;
    c.mates = c.mates.filter((m) => m.yr <= 4).concat(makeMates(rng, c, leaving).map((m) => ((m.yr = 1), m)));
  }
  startSeason(c);
  return 'next';
}

function startSeason(c) {
  c.wi = 0;
  c.phase = null;
  c.weekInjured = null;
  c.qual = {};
  c.sched = seasonSchedule(c.tier, c.tier === 'college' ? c.team.region : c.region, c.season);
  c.plan.miles = clamp(c.plan.miles, MILES[c.tier].min, MILES[c.tier].max);
  note(c, `Season ${c.season} begins. ${classLabel(c)} at ${c.team.name}.`, 'good');
  saveCareer(c);
}

export function recruitScore(c) {
  let s = ovr(c.ath.a);
  for (const t of c.trophies) if (t.tier === 'hs') s += t.place === 1 ? (/National/.test(t.title) ? 8 : /regional/i.test(t.title) ? 4 : 2) : 1;
  const nat = c.history.filter((h) => h.tier === 'hs' && h.key === 'nationals' && h.place);
  if (nat.length) s += 3;
  return s;
}

export function collegeOffers(c) {
  const s = recruitScore(c);
  const all = COLLEGES.map((t) => ({ ...teamFromTuple(t, 'c'), prestige: t[4], region: t[5] }));
  const ok = all.filter((t) => t.prestige <= s + 16).sort((a, b) => b.prestige - a.prestige);
  const top = ok.slice(0, 4);
  const low = all.sort((a, b) => a.prestige - b.prestige).slice(0, 2);
  const set = [...top, ...low.filter((l) => !top.some((t) => t.id === l.id))];
  return set.map((t) => ({ ...t, scholarship: t.prestige <= s + 4 ? 'Full scholarship' : t.prestige <= s + 10 ? 'Partial scholarship' : 'Preferred walk-on' }));
}

export function goToCollege(c, college) {
  const rng = new RNG(c.seed + 4242);
  c.tier = 'college'; c.year = 1; c.season++;
  c.team = { ...college, kitStyle: 'stripe' };
  c.mates = makeMates(rng, c, 11);
  c.plan.miles = MILES.college.def;
  for (const rv of c.rivals) {
    const col = rng.pick(COLLEGES.filter((x) => 'c' + x[1] !== college.id));
    rv.team = { ...teamFromTuple(col, 'c'), prestige: col[4], region: col[5] };
  }
  note(c, `You signed with ${college.name}. ${college.scholarship}.`, 'good');
  startSeason(c);
}

export function turnPro(c) {
  const rng = new RNG(c.seed + 9001);
  c.tier = 'pro'; c.year = 1; c.season++;
  const club = PRO_CLUBS[Math.floor(rng.next() * PRO_CLUBS.length)];
  c.team = teamFromTuple(club, 'p');
  c.mates = makeMates(rng, c, 7);
  c.plan.miles = MILES.pro.def;
  const nations = ['nKEN', 'nETH', 'nUGA', 'nGBR'];
  c.rivals.forEach((rv, i) => { if (i > 0) { rv.ath.nation = ['KEN', 'ETH', 'GBR'][i - 1]; } });
  for (const rv of c.rivals) rv.team = rv.ath.nation && rv.ath.nation !== 'USA' ? { id: 'n' + rv.ath.nation, name: { KEN: 'Kenya', ETH: 'Ethiopia', GBR: 'Great Britain' }[rv.ath.nation], short: rv.ath.nation, colors: { KEN: ['#c8102e', '#111111'], ETH: ['#078930', '#fcdd09'], GBR: ['#012169', '#ffffff'] }[rv.ath.nation], nation: rv.ath.nation } : myTeamForRace(c);
  note(c, `You signed a professional contract with ${c.team.name}.`, 'good');
  startSeason(c);
}

export function proOffer(c) {
  const o = ovr(c.ath.a);
  const ncaa = c.history.filter((h) => h.tier === 'college' && h.key === 'nationals' && h.place);
  const best = ncaa.length ? Math.min(...ncaa.map((h) => h.place)) : 99;
  return { sponsored: o >= 74 || best <= 15, best, o };
}
