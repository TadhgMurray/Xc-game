// Team manager ("dynasty") mode: run a high-school or college programme season after
// season. Roster, lineup, training, meets, rankings, graduation and recruiting.

import { RNG, clamp, store, fmtTime, ordinal } from '../util.js';
import { makeAthlete, ovr, dayFormRoll, fullName, shortName } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { Race, meetForecast } from '../sim/race.js';
import { courseById, raceDistance } from '../data/courses.js';
import { HS_TEAMS, COLLEGES } from '../data/names.js';
import { makeField, scoringFor, teamFromTuple, BASE_LEVEL } from './fields.js';
import { seasonSchedule } from './schedule.js';
import { programById, conferenceOf, confMembers, regionPrefer, isLocal, currentId } from './programs.js';
import { trainWeek, ensureTrainingState, freshness, offseasonGrowth, MILES, injuryRisk } from './training.js';
import { ratingOf } from './bests.js';
import { rate, usualDay } from '../sim/rating.js';
import * as CO from './coaching.js'; // training groups, team workouts, buy-in, talks
import { markNew as markTour } from './tutorial.js';
import * as TM from './managerTrack.js'; // indoor and outdoor track, redshirts, transfers, rivals, honours

const KEY = 'harrier.dynasty';
export const loadDynasty = () => { const d = store.get(KEY); if (!d) return null; const m = CO.ensureCoaching(migrateDynasty(d)); return m ? TM.ensureTeam(m, teamOffset(m)) : null; };
export const saveDynasty = (d) => store.set(KEY, d);
export const deleteDynasty = () => store.del(KEY);

export const BUILDS = {
  rebuild: { label: 'Rebuild', sub: 'Thin roster', off: -4 },
  contender: { label: 'Contender', sub: 'Solid core', off: 0 },
  power: { label: 'Powerhouse', sub: 'Expected to win', off: 4.5 },
};
export const LOADS = { easy: { label: 'Easy', k: 0.75 }, normal: { label: 'Normal', k: 1 }, push: { label: 'Push', k: 1.15 } };
const ROSTER_MAX = { hs: 13, college: 15 };
const divFor = (tier, sex) => (tier === 'hs' ? (sex === 'F' ? 'hsG' : 'hsB') : sex === 'F' ? 'colW' : 'colM');
export const divOf = (d) => divFor(d.tier, d.sex);
export const potStars = (p, tier) => clamp(Math.round((p - (tier === 'hs' ? 30 : 50)) / 7), 1, 5);
export const yrLabel = (y) => ['Fr', 'So', 'Jr', 'Sr'][clamp(y, 1, 4) - 1];

export function note(d, text, kind = '') { d.log.unshift({ s: d.season, w: d.sched[d.wi]?.week ?? 0, text, kind }); d.log = d.log.slice(0, 60); }
export const current = (d) => d.sched[d.wi];
export const meetSkipped = (d, e) => e.type === 'meet' && (e.meet.track ? !TM.hasEntries(d, e.meet) : !!(e.meet.needs && !d.qual[e.meet.needs]));

function teamOffset(d) {
  // the strength offset of a team in makeField terms, from the top seven
  const top = d.roster.filter((a) => !a.injury).map((a) => ovr(a.a)).sort((x, y) => y - x).slice(0, 7);
  while (top.length < 7) top.push(30);
  return top.reduce((s, x) => s + x, 0) / 7 - BASE_LEVEL[d.tier] + 7.5;
}

// `avoid`: others whose names this one shouldn't share, beyond the roster (a recruiting class)
function freshAthlete(rng, d, yr, off, avoid = []) {
  // calibrated so a roster built at offset `off` races like a league team of strength `off`
  const base = BASE_LEVEL[d.tier] + off - 8.5;
  const age = (d.tier === 'hs' ? 13 : 17) + yr;
  const lvl = base + (yr - 2.5) * (d.tier === 'hs' ? 3.2 : 2.4) + rng.normal(0, 4.5);
  const a = makeAthlete(rng, { sex: d.sex, level: lvl, age, region: d.region, tier: d.tier, book: new NameBook([...(d.roster || []), ...avoid]) });
  a.yr = yr; a.load = 'normal';
  a.scout = clamp(Math.round(a.pot + rng.normal(0, 5)), 40, 99);
  a.best = {};
  ensureTrainingState(a, d.tier);
  return a;
}

// A college team's tuple from COLLEGES as a team: prestige for the men's or the women's side.
export const collegeTeam = (team, sex) => ({ ...teamFromTuple(team, 'c'), prestige: team[sex === 'F' ? 5 : 4] || Math.max(team[4], team[5]), region: team[6], conf: team[7], kitStyle: 'stripe' });
const leaguePool = (rng, d) => (d.tier === 'hs' ? Object.entries(HS_TEAMS).flatMap(([r, ts]) => ts.map((x) => ({ id: 'h' + x[1], s: rng.normal(r === d.region ? 0 : 0.5, 4.2) })))
  : COLLEGES.filter((x) => x[d.sex === 'F' ? 5 : 4] > 0).map((x) => ({ id: 'c' + x[1], s: (x[d.sex === 'F' ? 5 : 4] - 75) * 0.25 + rng.normal(0, 1.4) })));

// the real conference and region sizes, for the season calendar
function collegeSchedOpts(d) {
  const prog = programById(d.team.id);
  const { prefer, near } = regionPrefer(d.region, d.sex);
  return { teamMode: true, conf: conferenceOf(prog), confTeams: confMembers(prog, d.sex).length, regionTeams: new Set([...prefer, ...near, d.team.id]).size };
}

// Saves from before the real programmes: the fictional college becomes a real one
// (see LEGACY_IDS), and the league is rebuilt around it. Never throws.
// A runner's best performance rating. Saves from before ratings kept only course bests:
// rate those on each course's usual day.
export function bestRating(d, a) {
  if (a.bestRt) return a.bestRt;
  let best = null;
  for (const [k, t] of Object.entries(a.best || {})) {
    const [cid, D] = k.split(':'), course = courseById(cid);
    if (!course) continue;
    try { const rt = rate(t, { course, D: +D, sex: d.sex === 'F' ? 'F' : 'M', day: usualDay(course) }); if (rt && (!best || rt.pts > best.pts)) best = { pts: rt.pts, flat: rt.flat, ev: rt.ev, course: cid }; } catch (e) { console.warn('rating', e); }
  }
  return best;
}

export function migrateDynasty(d) {
  if (!d || typeof d !== 'object' || !d.team || !Array.isArray(d.roster)) return null;
  try {
    if (d.tier !== 'college') return d;
    const id = currentId(d.team.id);
    const tuple = COLLEGES.find((x) => 'c' + x[1] === id);
    if (!tuple) return d;
    const stale = id !== d.team.id || d.region !== tuple[6] || Object.keys(d.strength || {}).some((k) => !COLLEGES.some((x) => 'c' + x[1] === k));
    if (!stale) return d;
    d.team = collegeTeam(tuple, d.sex);
    d.region = tuple[6];
    const rng = new RNG(d.seed + 99);
    const old = {};
    for (const [k, v] of Object.entries(d.strength || {})) old[currentId(k)] = v;
    d.strength = {}; d.lbase = {};
    for (const p of leaguePool(rng, d)) if (p.id !== d.team.id) { d.strength[p.id] = +(old[p.id] ?? p.s).toFixed(2); d.lbase[p.id] = +(p.s * 0.7).toFixed(2); }
    d.form = {};
    const wi = d.wi;
    if (Array.isArray(d.sched)) { d.sched = seasonSchedule('college', d.region, d.season, collegeSchedOpts(d)); d.wi = Math.min(wi, d.sched.length); }
    saveDynasty(d);
  } catch (e) { console.error('dynasty migration', e); }
  return d;
}

export function newDynasty({ tier, sex, region, team, build, coach }) {
  const seed = (Math.random() * 1e9) | 0;
  const rng = new RNG(seed);
  const t = tier === 'hs' ? { ...teamFromTuple(team, 'h'), region, kitStyle: 'sash' } : collegeTeam(team, sex);
  const off = tier === 'hs' ? BUILDS[build].off : (t.prestige - 75) * 0.25 + BUILDS[build].off * 0.5;
  const d = {
    v: 1, seed, tier, sex, region: tier === 'hs' ? region : t.region, team: t, coach: coach || 'Coach', build,
    season: 1, wi: 0, prestige: tier === 'college' ? t.prestige : 60 + BUILDS[build].off * 4,
    roster: [], lineup: [], packLeader: null,
    plan: { focus: 'base', miles: MILES[tier].def },
    sched: null, results: {}, qual: {}, history: [], trophies: [], log: [], form: {}, strength: {}, phase: 'season',
  };
  const n = ROSTER_MAX[tier] - 1;
  for (let i = 0; i < n; i++) d.roster.push(freshAthlete(rng, d, (i % 4) + 1, off));
  // the league: every other programme gets a persistent strength
  const pool = leaguePool(rng, d);
  d.lbase = {};
  for (const p of pool) if (p.id !== t.id) { d.strength[p.id] = +p.s.toFixed(2); d.lbase[p.id] = d.tier === 'college' ? +(p.s * 0.7).toFixed(2) : 0; }
  CO.ensureCoaching(d); d.auto = true;
  TM.ensureTeam(d, teamOffset(d));
  startSeason(d, rng);
  note(d, `${d.coach} takes over at ${t.name}. ${BUILDS[build].sub}.`, 'good');
  markTour(d); // a brand new programme gets the training tour
  saveDynasty(d);
  return d;
}

function startSeason(d, rng) {
  d.wi = 0; d.qual = {}; d.phase = 'season'; d.form = {};
  d.part = 'xc'; d.tm = null; d.rest = null; d.tq = {};
  for (const a of d.roster) { TM.ensureRunner(d, a); a.tq = {}; }
  const prog = d.tier === 'college' ? programById(d.team.id) : null;
  d.sched = seasonSchedule(d.tier, d.region, d.season, prog ? collegeSchedOpts(d) : { teamMode: true });
  autoLineup(d);
  CO.ensureCoaching(d); CO.applyTeamAuto(d);
  const rk = poll(d).findIndex((x) => x.id === d.team.id) + 1;
  d.preRank = rk;
  const champ = d.tier === 'hs' ? 'State championship' : 'NCAA Championships';
  const goalPlace = rk <= 3 ? 1 : rk <= 8 ? 4 : rk <= 15 ? 10 : null;
  d.goal = goalPlace ? { key: d.tier === 'hs' ? 'state' : 'nationals', place: goalPlace, text: goalPlace === 1 ? `Win the ${champ}.` : `Top ${goalPlace} at the ${champ}.` }
    : { key: 'conf', place: 3, text: 'Finish top three at the conference championship.' };
  if (d.tier === 'hs' && rk > 8) d.goal = { key: 'state', place: 8, text: 'Top eight at the State championship.' };
  note(d, `Season ${d.season}, ${rk ? `ranked ${ordinal(rk)}` : 'unranked'}. Goal: ${d.goal.text}`);
}

export function autoLineup(d) {
  const ok = d.roster.filter((a) => !a.injury && !TM.isRedshirt(d, a)).sort((x, y) => ovr(y.a) - ovr(x.a));
  d.lineup = ok.slice(0, 7).map((a) => a.id);
  if (!d.packLeader || !d.lineup.includes(d.packLeader)) d.packLeader = d.lineup[2] || null;
}
export const byId = (d, id) => d.roster.find((a) => a.id === id);

// national poll: persistent strength plus this season's form
export function poll(d) {
  const mine = teamOffset(d);
  const all = Object.entries(d.strength).map(([id, s]) => ({ id, r: s + (d.form[id] || 0) }));
  all.push({ id: d.team.id, r: mine + (d.form[d.team.id] || 0), me: true });
  return all.sort((a, b) => b.r - a.r).slice(0, 25);
}
export function teamName(d, id) {
  if (id === d.team.id) return d.team;
  if (d.tier === 'hs') { for (const [r, ts] of Object.entries(HS_TEAMS)) { const t = ts.find((x) => 'h' + x[1] === id); if (t) return { ...teamFromTuple(t, 'h'), region: r }; } }
  const c = COLLEGES.find((x) => 'c' + x[1] === currentId(id));
  return c ? teamFromTuple(c, 'c') : { id, name: id, colors: ['#888', '#fff'] };
}

export function weekRisk(d) {
  return d.roster.map((a) => { const p = CO.planOf(d, CO.groupOf(d, a)) || d.plan; return injuryRisk(a, p.miles * LOADS[a.load || 'normal'].k, p.focus, d.tier) * (a.sore && a.load !== 'easy' ? 2.5 : 1); }).reduce((s, x) => s + x, 0) / d.roster.length;
}

// --- the week ----------------------------------------------------------------
export function advanceWeek(d) {
  const rng = new RNG(d.seed + d.season * 211 + d.wi * 13);
  const e = current(d);
  const raceWeek = e.type === 'meet' && !meetSkipped(d, e);
  const rep = { injuries: [], risers: [], returns: [], sore: [], settled: [], freelance: [] };
  const weeks = {};
  CO.ensureCoaching(d);
  for (const a of d.roster) {
    const was = a.injury;
    const before = ovr(a.a);
    const sore = a.sore;
    // each runner trains on their group's week (varsity or JV), scaled by their load
    const { r, wk, g } = CO.runnerWeek(d, a, { rng, raceWeek, rep });
    weeks[g] ||= wk;
    if (r.injured) { rep.injuries.push(a); note(d, `${fullName(a)} is injured (${sore || rng.pick(['calf', 'shin', 'Achilles', 'hamstring', 'foot', 'hip'])}), out ${r.injured} wk.`, 'bad'); }
    if (was && !a.injury) rep.returns.push(a);
    if (ovr(a.a) > before) rep.risers.push(a);
  }
  rep.tw = CO.teamWorkouts(d, rng, weeks);
  for (const a of rep.sore) note(d, `${fullName(a)} has a sore ${a.sore}.`, 'bad');
  // the rest of the league moves too
  for (const id of Object.keys(d.strength)) d.strength[id] = +(d.strength[id] + rng.normal(0.08, 0.12)).toFixed(2);
  // an injured runner falls out of the seven automatically
  const out = d.lineup.filter((id) => byId(d, id)?.injury);
  if (out.length) {
    const spare = d.roster.filter((a) => !a.injury && !TM.isRedshirt(d, a) && !d.lineup.includes(a.id)).sort((x, y) => ovr(y.a) - ovr(x.a));
    d.lineup = d.lineup.map((id) => (byId(d, id).injury ? spare.shift()?.id || id : id));
    if (!d.lineup.includes(d.packLeader)) d.packLeader = d.lineup[2];
  }
  return rep;
}
export function nextWeek(d) { d.wi++; if (d.wi >= d.sched.length) return 'season-end'; CO.applyTeamAuto(d); return 'ok'; }

// --- meets ---------------------------------------------------------------------
// the forecast for a meet, the same in the week's preview and on race day
export const meetForecastFor = (d, meet) => (meet ? meetForecast(courseById(meet.course), d.seed + d.season * 7919, `${meet.key}:${meet.name}`) : null);

export function buildMeet(d, meet) {
  const rng = new RNG(d.seed + d.season * 1013 + d.wi * 37 + 3);
  const divKey = divOf(d);
  const course = courseById(meet.course);
  const dist = meet.champDist && d.sex === 'M' ? 10000 : raceDistance(course, divKey);
  const level = BASE_LEVEL[d.tier];
  const seven = d.lineup.map((id) => byId(d, id)).filter((a) => a && !a.injury);
  const extra = {};
  for (const a of seven) {
    extra[a.id] = { freshness: freshness(a), dayForm: dayFormRoll(rng, a) + ((a.morale ?? 0.6) - 0.6) * 0.01 + CO.talkFx(d, a) };
    if (d.packLeader && a.id !== d.packLeader && a.tactic === 'pack') extra[a.id].packLeader = d.packLeader;
  }
  const local = d.tier === 'hs' && !meet.big && meet.key !== 'nationals';
  const best = !!meet.champ && (meet.key === 'nationals' || meet.key === 'state' || meet.key === 'regional');
  // college: the conference meet is the real conference, and regionals draw on the NCAA region first
  const prog = d.tier === 'college' ? programById(d.team.id) : null;
  const opts = {};
  let nTeams = (local ? Math.min(meet.nTeams, 12) : meet.nTeams) - 1;
  if (prog && meet.key === 'conf') { opts.only = confMembers(prog, d.sex).filter((id) => id !== d.team.id); nTeams = opts.only.length; }
  if (prog && (meet.key === 'regional' || meet.key === 'dual')) Object.assign(opts, regionPrefer(d.region, d.sex));
  // a regional is the region and its neighbours, nobody from across the country
  if (prog && meet.key === 'regional') nTeams = Math.min(nTeams, opts.prefer.filter((id) => id !== d.team.id).length + opts.near.length);
  const field = makeField(rng, {
    divKey, nTeams: Math.max(1, nTeams), level, region: local ? d.region : null, strength: d.strength, best,
    include: [{ team: d.team, athletes: seven, extra }], exclude: [d.team.id], ...opts,
  });
  return new Race({ course, divKey, distance: dist, entrants: field.entrants, teams: field.teams, playerIds: [], scoring: scoringFor(d.tier), meetName: meet.name, forecast: meetForecastFor(d, meet) || undefined });
}

export function recordMeet(d, race, meet) {
  const teams = race.teamScores();
  const mine = teams.find((t) => t.teamId === d.team.id);
  const res = race.results();
  const ours = res.filter((x) => x.r.teamId === d.team.id);
  const lines = [];
  // form for the poll: beat the teams around you and you climb
  for (const t of teams) d.form[t.teamId] = +((d.form[t.teamId] || 0) * 0.7 + (teams.length / 2 - t.place) / teams.length * (meet.champ ? 3 : 1.6)).toFixed(2);
  if (mine) lines.push({ t: `Team: ${ordinal(mine.place)} of ${teams.length} with ${mine.score} points.`, k: mine.place <= 3 ? 'good' : '' });
  else lines.push({ t: 'No team score.', k: 'bad' });
  for (const x of ours) {
    const a = byId(d, x.r.ath.id); if (!a) continue;
    const k = `${meet.course}:${race.D}`;
    const rt = ratingOf(race, x.r); // best performance rating, across courses (js/sim/rating.js)
    if (rt && (!a.bestRt || rt.pts > a.bestRt.pts)) a.bestRt = { pts: rt.pts, flat: rt.flat, ev: rt.ev, meet: meet.name, course: meet.course, s: d.season };
    const prev = a.best?.[k];
    (a.best ||= {});
    if (x.r.time && (!prev || x.r.time < prev)) { a.best[k] = x.r.time; if (prev) lines.push({ t: `${fullName(a)}: course PR, ${fmtTime(x.r.time)}.`, k: 'good' }); }
    a.fatigue = clamp(a.fatigue + 0.12, 0, 1.6);
    a.a.iq = clamp(a.a.iq + 0.3 * clamp((a.pot + 4 - a.a.iq) / 25, 0, 1), 1, 99);
    const exp = 1 + race.runners.filter((r) => ovr(r.ath.a) > ovr(a.a)).length;
    a.morale = clamp((a.morale ?? 0.6) + clamp((exp - x.place) / Math.max(5, exp), -0.5, 0.5) * 0.15, 0.1, 1);
  }
  if (ours[0]) lines.push({ t: `${fullName(ours[0].r.ath)} led the team, ${ordinal(ours[0].place)} in ${fmtTime(ours[0].r.time)}.` });
  lines.push(...TM.recordXC(d, race, meet)); // each runner's result, programme records, rival programmes
  if (meet.champ) {
    if (mine && mine.place === 1) { d.trophies.push({ s: d.season, label: `${meet.name}`, place: 1 }); note(d, `${meet.name}: team champions.`, 'good'); }
    else if (mine && mine.place <= 3) d.trophies.push({ s: d.season, label: `${meet.name}`, place: mine.place });
    const w = ours.find((x) => x.place === 1);
    if (w) { d.trophies.push({ s: d.season, label: `${meet.name}: ${fullName(w.r.ath)}, individual champion`, place: 1, indiv: true }); lines.push({ t: `${fullName(w.r.ath)} is the individual champion.`, k: 'good' }); }
  }
  if (meet.qualify) {
    const rk = poll(d).findIndex((x) => x.me) + 1;
    const auto = mine && mine.place <= meet.qualify.teams;
    const atLarge = !auto && d.tier === 'college' && rk && rk <= 16;
    d.qual[meet.key] = !!(auto || atLarge);
    const nx = d.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key);
    if (nx) lines.push(auto ? { t: `Qualified for the ${nx.meet.name}.`, k: 'good' } : atLarge ? { t: `At-large bid for the ${nx.meet.name}.`, k: 'good' } : { t: `That's the end of the season. You didn't qualify for the ${nx.meet.name}.`, k: 'bad' });
  }
  const entry = { s: d.season, week: current(d).week, meet: meet.name, key: meet.key, course: meet.course, teamPlace: mine?.place ?? null, of: teams.length, score: mine?.score ?? null, top: ours[0] ? { name: fullName(ours[0].r.ath), place: ours[0].place } : null };
  d.history.push(entry);
  d.results[d.season + ':' + meet.key] = entry;
  note(d, `${meet.name}: ${mine ? ordinal(mine.place) + ' as a team' : 'no team score'}.`, mine && mine.place <= 3 ? 'good' : '');
  saveDynasty(d);
  return lines;
}

// --- season end and off-season ---------------------------------------------------
export function seasonReview(d) {
  const g = d.goal;
  const r = d.results[d.season + ':' + g.key];
  const met = !!(r && r.teamPlace && r.teamPlace <= g.place);
  const rk = poll(d).findIndex((x) => x.me) + 1;
  return { goal: g, met, rank: rk, rows: d.history.filter((h) => h.s === d.season && !h.track) };
}

export function beginOffseason(d) {
  const rng = new RNG(d.seed + d.season * 7717);
  const rev = seasonReview(d);
  if (d.tier === 'college') d.prestige = clamp(Math.round(d.prestige + (rev.met ? 2 : -1) + (rev.rank && rev.rank <= 5 ? 2 : 0)), 50, 99);
  else d.prestige = clamp(Math.round(d.prestige + (rev.met ? 3 : -2)), 30, 99);
  TM.closePart(d); // the honours of the part just finished
  const grads = d.roster.filter((a) => a.yr >= 4);
  d.roster = d.roster.filter((a) => a.yr < 4);
  const left = TM.portalOut(d, rng); // college: a few unhappy runners transfer out
  // a redshirt keeps their year of eligibility
  for (const a of d.roster) { offseasonGrowth(a, rng); if (TM.isRedshirt(d, a)) a.rsYrs = 1; else a.yr++; a.injury = 0; a.sore = null; a.sharp = 0; a.stale = 0; a.sharpRun = 0; }
  if (d.project && !d.roster.some((a) => a.id === d.project)) d.project = null;
  // league churn: everyone regresses toward their programme's level a little
  for (const id of Object.keys(d.strength)) { const b = d.lbase?.[id] ?? 0; d.strength[id] = +(b + (d.strength[id] - 0.9 - b) * 0.65 + rng.normal(0, 1.8)).toFixed(2); }
  d.phase = 'recruit';
  d.grads = grads.map((a) => ({ name: fullName(a), ovr: ovr(a.a) }));
  d.left = left.map((a) => ({ name: fullName(a), ovr: ovr(a.a) }));
  d.prospects = makeProspects(d, rng);
  d.points = d.tier === 'college' ? 6 : 4;
  d.hist = d.hist || [];
  d.hist.push({ s: d.season, rank: rev.rank, goal: rev.goal.text, met: rev.met, rows: rev.rows.map((r) => ({ meet: r.meet, place: r.teamPlace, of: r.of })) });
  note(d, `${grads.length} senior${grads.length === 1 ? '' : 's'} graduate.`);
  if (left.length) note(d, `${left.map(fullName).join(' and ')} entered the transfer portal and left.`, 'bad');
  saveDynasty(d);
  return { grads, rev, left };
}

function makeProspects(d, rng) {
  const n = d.tier === 'college' ? 14 : 10;
  const out = [];
  const off = () => (d.tier === 'college' ? (d.prestige - 75) * 0.2 - 4 : (d.prestige - 60) * 0.15 - 5.5) + rng.normal(0, 3);
  const portal = TM.portalIn(d, rng, (yr) => freshAthlete(rng, d, yr, off() - 1, out));
  for (let i = 0; i < n + portal.length; i++) {
    const p = i < n ? freshAthlete(rng, d, 1, off(), out) : portal[i - n];
    // a few real gems in every class
    if (rng.chance(0.15)) { p.pot = clamp(p.pot + rng.int(4, 10), 40, 99); for (const k of Object.keys(p.a)) p.a[k] = clamp(p.a[k] + 3, 1, 99); }
    p.scout = clamp(Math.round(p.pot + rng.normal(0, 6)), 40, 99);
    p.scouted = false;
    if (!p.tr) p.from = d.tier === 'college' ? rng.pick(Object.keys(HS_TEAMS)) : d.region;
    const prestigeGap = (d.prestige - 60 - (ovr(p.a) - BASE_LEVEL[d.tier]) * 3) / 40;
    p.interest = d.tier === 'hs' ? 1 : clamp(0.45 + prestigeGap + (!p.tr && isLocal(p.from, d.region) ? 0.12 : 0) + rng.normal(0, 0.12), 0.05, 0.95);
    p.offered = false;
    out.push(p);
  }
  return out.sort((a, b) => ovr(b.a) - ovr(a.a));
}
export const slots = (d) => Math.max(0, ROSTER_MAX[d.tier] - d.roster.length);

export function scout(d, id) {
  const p = d.prospects.find((x) => x.id === id);
  if (!p || p.scouted || d.points <= 0) return false;
  d.points--; p.scouted = true; p.scout = p.pot; return true;
}
export function visit(d, id) {
  const p = d.prospects.find((x) => x.id === id);
  if (!p || d.points <= 0 || d.tier === 'hs') return false;
  d.points--; p.interest = clamp(p.interest + 0.18, 0, 0.97); return true;
}

// signing day: offered prospects commit with probability = interest
export function signingDay(d) {
  const rng = new RNG(d.seed + d.season * 3331);
  const signed = [], lost = [];
  const offers = d.prospects.filter((p) => p.offered).sort((a, b) => b.interest - a.interest);
  for (const p of offers) {
    if (signed.length >= slots(d)) break;
    if (rng.chance(p.interest)) signed.push(p); else lost.push(p);
  }
  for (const p of signed) { delete p.offered; delete p.interest; delete p.from; p.scout = p.pot; d.roster.push(p); }
  // walk-ons fill the gaps
  const off = (d.tier === 'college' ? (d.prestige - 75) * 0.25 : 0) - 5;
  const walk = [];
  while (d.roster.length < 9) { const a = CO.walkOn(freshAthlete(rng, d, 1, off), rng); d.roster.push(a); walk.push(a); }
  d.prospects = null;
  d.season++;
  startSeason(d, rng);
  note(d, `Signed ${signed.length ? signed.map(fullName).join(', ') : 'nobody'}.${walk.length ? ` ${walk.length} walk-on${walk.length > 1 ? 's' : ''}.` : ''}`, signed.length ? 'good' : '');
  saveDynasty(d);
  return { signed, lost, walk };
}

export { ovr, fullName, shortName };
