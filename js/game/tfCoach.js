// The other coaching jobs: sprints, jumps (with the multis), throws, and head coach. The distance coach is coach mode as it was
// (manager.js), and these are saved beside it, with `job` saying which one it is. A coach has their own group's athletes, weeks and
// meets; the head coach has the whole team, hires the others and says who does what at a championship.
//
// A job is one group or any of them together ('spr', 'jmp+mul', 'dist+thr'), the main one first. The distance group on its own is coach mode.

import * as K from './career.js'; // (first: the modules under it lead back to one another)
import { RNG, clamp, hashStr, ordinal } from '../util.js';
import { isMulti, SC3000, JT } from '../data/events.js';
import { asMark, isBetter, isWindy, markOf } from '../data/marks.js';
import { makeAthlete, fullName, ovr } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { offseasonGrowth } from './training.js';
import { packResults, packRow, unpackResults } from './savePack.js';
import { programsFor, confMembers, divOf, programById, programTeam, yearsAt } from './programs.js';
import { BODY4, TECS, TYPES, GROUPS, TF_LABEL, groupEvents, getTf, hurdlesOf, tecOf as tecsOf } from './tfGroups.js';
import { trainTf, trainRun, growTf, coachTf } from './tfTrain.js';
import { startsAs, modOf, listMark, HURT } from './tfCareer.js';
import * as M from './tfMeets.js';
import { keepRace } from './tfShown.js';
import { teamMeet, champEvents, evGroup, timeAt, TEAM_MEETS } from './tfTeam.js';
import { outOf } from './scratches.js';
import { guess } from './seen.js';
import * as ST from './seasonStats.js';
import { keepSnaps } from './progress.js';
import * as SC from './tfScout.js';
import { leave } from './alumni.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./career.js').Meet} Meet */
/** @typedef {import('./career.js').Team} Team */
/** @typedef {import('./career.js').SchedEntry} SchedEntry */
/** @typedef {import('./tfGroups.js').Grp} Grp */
/** @typedef {import('./tfGroups.js').AnyGrp} AnyGrp */
/** @typedef {import('./tfGroups.js').Tf} Tf */
/** @typedef {import('./tfTrain.js').TfPlan} TfPlan */
/** @typedef {import('./tfMeets.js').TfPart} TfPart */
/** @typedef {import('./tfMeets.js').Entrant} Entrant */
/** @typedef {import('./tfTeam.js').TeamRow} TeamRow */
/** @typedef {import('./tfTeam.js').EvSummary} EvSummary */
/** @typedef {string} Job 'head', or groups joined with + */
/** @typedef {{ time?: number, mark?: number, s: number, meet: string }} Best */
/**
 * @typedef {{ id: string, first: string, last: string, sex: 'M' | 'F', g: AnyGrp, type: string, yr: number, age: number, pot: number, a: import('../sim/types.js').Ratings, tf: Tf,
 *   ev: number, evs: number[], fitness: number, fatigue: number, injury: number, morale: number, vols?: number[], hurt?: string | null,
 *   prs: Partial<Record<string, Best>>, sb: Partial<Record<string, Best>>, buy?: number, wks?: number, nr?: number, tried?: number, snap?: import('./progress.js').Snap[], ys?: import('./seasonStats.js').YearRow[] }} Kid ev: the main event; evs: what else they do
 * @typedef {{ name: string, lvl: number, from: string }} Helper an assistant: 1 to 5 stars
 * @typedef {{ ev: number | string, id: string, place: number, of: number, time?: number, mark?: number, pr?: boolean, pts?: number, names?: string }} Row
 * @typedef {{ s: number, week: number, meet: string, key: string, course: string, track: true, part: string, teamPlace: number | null, of: number, score: number | null, own: number | null,
 *   top: { name: string, place: number, ev: number } | null, rows: Row[] }} Result own: your group's points
 * @typedef {{ id: string, first: string, last: string, g: AnyGrp, type: string, ev: number, mark: number, level: number, stars: number, want: number, pot: number, state: 'open' | 'signed' | 'gone', seen?: boolean, hid?: boolean }} Prospect seen: you've been to watch them; hid: nobody else lists them
 * @typedef {{ job: Job, tier: 'hs' | 'college', id: string, name: string, colors: string[], strength: number, region: string, st?: string }} JobOffer
 */
/**
 * @typedef {{ v: number, job: Job, seed: number, tier: 'hs' | 'college', sex: 'M' | 'F', region: string, state?: string, team: Team, coach: string, season: number, wi: number, part: TfPart,
 *   roster: Kid[], plans: Partial<Record<string, TfPlan>>, focus?: AnyGrp | null, staff: Partial<Record<AnyGrp, Helper | null>>, market?: Partial<Record<AnyGrp, Helper[]>>, spots: Partial<Record<AnyGrp, number>>,
 *   entries: Record<string, string[]>, sched: SchedEntry[], qual: Record<string, boolean>, phase: 'season' | 'review' | 'jobs' | 'recruit', rep: number, goal: number, level?: Partial<Record<AnyGrp, number>>,
 *   pts: { indoor: number | null, outdoor: number | null }, results: Record<string, Result>, history: Result[], hist: { s: number, team: string, goal: string, met: boolean, rank: number, trk?: true }[],
 *   trophies: { s: number, label: string, place: number, title: string, track?: true, indiv?: boolean }[], log: { s: number, w: number, text: string, kind: string }[], recs: Partial<Record<string, Best & { name: string }>>,
 *   prospects?: Prospect[], offers?: JobOffer[], career: { id: string, name: string, colors: string[], tier: string, sex: string, from: number, job: Job | 'dist' }[], xc?: import('./manager.js').Dynasty, honours?: import('./manager.js').Honor[], fallNews?: Line[], board?: { meet: string, teams: TeamRow[], events: EvSummary[] } | null, slot?: string, profile?: string | null,
 *   rt?: import('./runnerTalk.js').Talks, tt?: import('./timeTrial.js').Trial | null, top?: import('./seasonStats.js').Top, looked?: { s: number, n: number }, alum?: import('./alumni.js').Alum[], hofS?: number }} TfTeam
 *   xc: the cross country season of a job with the distance runners in it (coachFall.js); fallNews: what the others did meanwhile
 */
/** @typedef {{ t: string, k?: 'good' | 'bad' | '' }} Line */

/** The groups, in the order a job names them. @type {AnyGrp[]} */
export const GROUP_KEYS = ['dist', 'spr', 'jmp', 'mul', 'thr'];
/** What each is called to a coach, in words that can be joined. @type {Record<AnyGrp, { words: string[], sub: string }>} */
const COACHED = { dist: { words: ['distance'], sub: '800 and up, cross country' }, spr: { words: ['sprints', 'hurdles'], sub: 'Relays too' }, jmp: { words: ['jumps'], sub: 'Long, triple, high, vault' },
  mul: { words: ['multis'], sub: 'Decathlon, heptathlon' }, thr: { words: ['throws'], sub: 'Shot, discus, hammer, javelin' } };
/** A job of these groups, the first the main one: 'head', or their names joined with + ('dist' alone is the distance coach's own mode). @param {AnyGrp[]} G @param {AnyGrp} [first] @returns {Job} */
export const jobOf = (G, first = G[0]) => [first, ...GROUP_KEYS.filter((g) => g !== first && G.includes(g))].join('+');
/** What a job is of. @param {Job} job @returns {AnyGrp[]} */
export const groupsOf = (job) => (job === 'head' ? [...GROUP_KEYS] : /** @type {AnyGrp[]} */ (job.split('+').filter((g) => GROUP_KEYS.includes(/** @type {AnyGrp} */ (g)))));
/** The parts a job is put together from. A high school has one coach for the jumps and the multis. @param {'hs' | 'college'} tier @returns {AnyGrp[][]} */
export const partsAt = (tier) => (tier === 'hs' ? [['dist'], ['spr'], ['jmp', 'mul'], ['thr']] : GROUP_KEYS.map((g) => [g]));
/** "Sprints, hurdles and jumps". @param {AnyGrp[]} G */
export function groupName(G) {
  const w = GROUP_KEYS.filter((g) => G.includes(g)).flatMap((g) => COACHED[g].words), t = w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1)}` : w[0];
  return t[0].toUpperCase() + t.slice(1);
}
/** @param {AnyGrp[]} G @param {'hs' | 'college'} tier */
export function groupSub(G, tier) { if (tier === 'hs' && G[0] === 'thr') return 'Shot, discus, javelin'; return COACHED[G[0]].sub; }
/** Is it cross country in the fall? For any job with the distance runners in it. @param {TfTeam} d */
export const inXc = (d) => d.part === 'fall' && groupsOf(d.job).includes('dist');
/** @param {Job | 'dist'} job */
export const jobName = (job) => (job === 'head' ? 'Head coach' : groupName(groupsOf(job)));
/** The same in a sentence: "head coach", "throws coach". @param {Job | 'dist'} job */
export const jobWord = (job) => (job === 'head' ? 'head coach' : `${jobName(job).toLowerCase()} coach`);
/** @param {unknown} d @returns {d is TfTeam} */
export function isJob(d) {
  const job = d && typeof d === 'object' ? /** @type {{ job?: unknown }} */ (d).job : null;
  return typeof job === 'string' && job !== 'dist' && (job === 'head' || (!!job && job.split('+').every((g) => GROUP_KEYS.includes(/** @type {AnyGrp} */ (g)))));
}
/** How many are in each group, usually. @type {Record<'hs' | 'college', Record<AnyGrp, number>>} */
const SIZE = { hs: { dist: 12, spr: 10, jmp: 6, mul: 2, thr: 6 }, college: { dist: 14, spr: 14, jmp: 7, mul: 3, thr: 7 } };
/** The roster limit of a Division I team that shares revenue with its athletes. */
export const ROSTER = 45;
/** The most one athlete may do at a meet, relays too. */
export const PER_MEET = 4;

// --- as a career sees it ---------------------------------------------------------------------
/** What the calendars and the fields (tfMeets.js) need of a career, for a team. @param {TfTeam} d @returns {Career} */
export function asCareer(d) {
  return /** @type {Career} */ (/** @type {unknown} */ ({ tier: d.tier, sex: d.sex, seed: d.seed, season: d.season, region: d.region, state: d.state, team: d.team, prog: d.tier === 'college' ? d.team.id : undefined,
    year: 2, part: 'track', grp: d.job === 'head' ? 'spr' : groupsOf(d.job).find((g) => g !== 'dist'), ath: { first: d.coach, last: '' }, wi: d.wi, qual: {}, history: [], schools: {} }));
}
/** @param {Kid} k @returns {Entrant} */
export const inField = (k) => ({ id: k.id, first: k.first, last: k.last, sex: k.sex, tf: moodTf(k), a: k.a });
/** Up or down with their morale: a level or so either way (at the usual 0.7, as they are). @param {Kid} k */
export const mood = (k) => (k.morale === 0.7 || !(k.morale >= 0) ? 0 : clamp((k.morale - 0.7) * 3, -1.5, 0.9));
/** @param {Kid} k @returns {Tf} */
function moodTf(k) {
  const by = mood(k);
  if (!by || !k.tf) return k.tf;
  const up = (/** @type {any} */ o) => Object.fromEntries(Object.entries(o).map(([x, v]) => [x, typeof v === 'number' ? clamp(v + by, 1, 99) : v]));
  return /** @type {Tf} */ ({ ...up(k.tf), tec: up(k.tf.tec) });
}
/** @param {Kid} k @param {number} ev */
export const levelIn = (k, ev) => (k.g === 'dist' ? ovr(k.a) + mood(k) + (ev === k.ev ? 0 : -3) : M.evLevel(inField(k), ev));
/** How good they are at their own event. @param {Kid} k */
export const kidOvr = (k) => Math.round(levelIn(k, k.ev));
/** How good they look in an event, to you and the assistant (seen.js). @param {TfTeam} d @param {Kid} k @param {number} ev */
export const seenLevel = (d, k, ev) => guess(d, k, levelIn(k, ev), 'ovr');
/** @param {TfTeam} d @param {string} id */
export const byId = (d, id) => d.roster.find((k) => k.id === id);
/** @param {TfTeam} d */
export const current = (d) => d.sched.at(d.wi);
/** @param {TfTeam} d */
export const meetNow = (d) => { const e = current(d); return e?.type === 'meet' ? e.meet : null; };
/** @param {TfTeam} d @param {string} text @param {string} [kind] */
export function note(d, text, kind = '') { d.log.unshift({ s: d.season, w: current(d)?.week ?? 0, text, kind }); d.log = d.log.slice(0, 40); }

// --- the athletes ----------------------------------------------------------------------------
/** The distance events, best suited first. */
const DIST = { hs: [1600, 800, 3200], college: [1500, 800, 5000, SC3000, 10000] };
/** @param {RNG} rng @param {TfTeam} d @param {{ g: AnyGrp, yr: number, level: number, book: NameBook, n: number, id?: string }} o @returns {Kid} */
function newKid(rng, d, { g, yr, level, book, n, id }) {
  const x = makeAthlete(rng, { sex: d.sex, level: clamp(level, 15, 92), tier: d.tier, book, region: d.region, nation: null, age: (d.tier === 'hs' ? 13 : 17) + yr });
  const types = g === 'dist' ? [''] : Object.keys(TYPES[g]), type = rng.pick(types.filter((t) => t !== 'mid'));
  const evs = eventsFor(d, g, type, n), ev = evs[0];
  const tf = g === 'dist' ? M.flatTf(clamp(level - 14, 10, 70)) : startsAs({ grp: g, type, ev, sex: d.sex, lvl: level, rng, tier: d.tier });
  const pot = clamp(Math.round(level + (d.tier === 'hs' ? rng.range(10, 34) : rng.range(4, 18)) * (1.15 - yr * 0.15)), 40, 97);
  return { id: id ?? `k${d.season}-${n}-${rng.int(100, 999)}`, first: x.first, last: x.last, sex: d.sex, g, type, yr, age: (d.tier === 'hs' ? 13 : 17) + yr, pot, a: x.a, tf, ev, evs,
    fitness: 0.55, fatigue: 0.2, injury: 0, morale: 0.7, prs: {}, sb: {} };
}
/** A runner more, for a distance group too small to race. @param {TfTeam} d */
export function walkOn(d) {
  const n = d.roster.length, rng = new RNG(d.seed + d.season * 509 + n), k = newKid(rng, d, { g: 'dist', yr: 1, level: groupLevel(d, 'dist') - 12, book: new NameBook(d.roster), n });
  firstBests(d, k); d.roster.push(k);
}
/** What someone does, by their type and their place in the group, so that every event has somebody. @param {TfTeam} d @param {AnyGrp} g @param {string} type @param {number} n @returns {number[]} */
function eventsFor(d, g, type, n) {
  if (g === 'dist') { const L = DIST[d.tier]; return [L[n % L.length], L[(n + 1) % L.length]]; }
  const E = groupEvents(g, d.tier, d.sex, d.state), H = hurdlesOf(d.tier, d.sex, d.state);
  if (g === 'mul') return d.tier === 'hs' ? [H[0], E[0]] : [E[0]];
  if (g === 'spr') { if (type === 'hurdler') return [H[n % 2], H[(n + 1) % 2]]; if (type === 'long') return [400, 200]; return type === 'starter' ? [100, 200] : [200, 100]; }
  const i = n % E.length;
  return [E[i], E[(i + 1) % E.length]];
}
/** The level a group is at. @param {TfTeam} d @param {AnyGrp} g */
export const groupLevel = (d, g) => (d.level?.[g] ?? (d.tier === 'college' ? M.strengthLevel(strengthOf(d, g)) : 52));
/** @param {TfTeam} d @param {AnyGrp} g */
function strengthOf(d, g) { const p = programById(d.team.id); return p ? M.groupStrength(p, g, d.sex) : 60; }

// --- starting --------------------------------------------------------------------------------
/**
 * @param {{ job: Job, tier: 'hs' | 'college', sex: 'M' | 'F', region: string, state?: string, team: Team, coach: string, seed?: number, rep?: number }} o @returns {TfTeam}
 */
export function newJob({ job, tier, sex, region, state, team, coach, seed = (Math.random() * 1e9) | 0, rep = 40 }) {
  /** @type {TfTeam} */
  const d = { v: 2, job, seed, tier, sex, region, ...(state ? { state } : {}), team, coach: coach || 'Coach', season: 1, wi: 0, part: 'fall', roster: [], plans: {}, focus: null, staff: {}, spots: {}, entries: {},
    sched: [], qual: {}, phase: 'season', rep, goal: 0, pts: { indoor: null, outdoor: null }, results: {}, history: [], hist: [], trophies: [], log: [], recs: {}, career: [] };
  takeOver(d);
  note(d, `${d.coach} takes over at ${team.name}.`, 'good');
  startYear(d);
  return d;
}
/** The years an athlete has there: two at a junior college. @param {TfTeam} d */
const yearsOf = (d) => (d.tier === 'college' ? yearsAt(programById(d.team.id)) : 4);
/** With half a team new every year, a newcomer is nearer to the others than at a four-year school. @param {TfTeam} d */
const newer = (d) => (yearsOf(d) === 2 ? 5 : 0);
/** A team that's new to you: its athletes, and the head coach's assistants. @param {TfTeam} d */
function takeOver(d) {
  const rng = new RNG(d.seed + d.season * 97), book = new NameBook(), years = yearsOf(d);
  delete d.xc; delete d.fallNews;
  d.roster = []; d.level = {}; d.staff = {}; d.market = {}; d.plans = {}; d.entries = {}; d.results = {}; d.recs = {}; d.top = {}; d.rt = {}; d.tt = null;
  for (const g of groupsOf(d.job)) {
    d.level[g] = d.tier === 'college' ? M.strengthLevel(strengthOf(d, g)) : (g === 'dist' ? 46 : 52) + (hashStr(`${d.team.id}:${g}`) % 1000) / 1000 * 7;
    const n = SIZE[d.tier][g], L = Number(d.level[g]);
    for (let i = 0; i < n; i++) d.roster.push(newKid(rng, d, { g, yr: (i % years) + 1, level: L - i * 1.3 + ((i % years) - (years - 1) / 2) * 2 + rng.normal(0, 2.5), book, n: i }));
    d.spots[g] = n;
    if (d.job === 'head') d.staff[g] = g === 'dist' && d.tier === 'hs' ? null : helper(rng, clamp(Math.round((d.tier === 'college' ? strengthOf(d, g) - 45 : 30) / 12 + rng.normal(0, 0.8)), 1, 5), book);
  }
  if (d.job === 'head') { d.focus = null; hireList(d); }
  d.career.push({ id: d.team.id, name: d.team.name, colors: d.team.colors, tier: d.tier, sex: d.sex, from: d.season, job: d.job });
  for (const k of d.roster) firstBests(d, k);
}
/** What someone has done before they came: a mark in each of their events. @param {TfTeam} d @param {Kid} k */
function firstBests(d, k) {
  for (const ev of k.evs) { const v = levelIn(k, ev) - 1; k.prs[ev] = { ...asBest(ev, k.g === 'dist' ? timeAt(ev, k.sex, v, d.tier) : M.markAt(ev, k.sex, v, d.tier)), s: 0, meet: '' }; }
}
/** @param {number} ev @param {number} v */
const asBest = (ev, v) => /** @type {{ time?: number, mark?: number }} */ (asMark(ev, Number(ev) < 15000 ? Math.round(v * 100) / 100 : Math.round(v)));
/** @param {RNG} rng @param {number} lvl @param {NameBook} book @returns {Helper} */
function helper(rng, lvl, book) {
  const x = makeAthlete(rng, { sex: rng.chance(0.5) ? 'F' : 'M', level: 50, tier: 'college', book, region: null, nation: 'USA', age: 30 });
  return { name: `${x.first} ${x.last}`, lvl, from: rng.pick(programsFor('M', 'D1')).name };
}
/** Three to pick from for each group. @param {TfTeam} d */
function hireList(d) {
  const rng = new RNG(d.seed + d.season * 211), book = new NameBook();
  d.market = Object.fromEntries(groupsOf('head').map((g) => [g, [1, 0, -1].map((x) => helper(rng, clamp(Math.round(1.8 + d.rep / 30 + x + rng.normal(0, 0.5)), 1, 5), book)).sort((a, b) => b.lvl - a.lvl)]));
}
/** @param {TfTeam} d @param {AnyGrp} g @param {number} i */
export function hire(d, g, i) {
  const h = d.market?.[g]?.[i];
  if (!h || !d.market) return;
  const old = d.staff[g];
  d.staff[g] = h; d.market[g] = (d.market[g] ?? []).filter((_, k) => k !== i);
  if (d.focus === g) d.focus = null;
  note(d, `${h.name} coaches the ${GROUPS[g].label.toLowerCase()} now${old ? `, in place of ${old.name}` : ''}.`);
}
/** Coach a group yourself. @param {TfTeam} d @param {AnyGrp | null} g */
export function coachSelf(d, g) { d.focus = d.focus === g ? null : g; }
/** How well a group is coached: 1 is ordinary. @param {TfTeam} d @param {AnyGrp} g */
export function coachMul(d, g) {
  if (d.job !== 'head') return 1.13 - 0.03 * groupsOf(d.job).length; // (one group gets more of a coach than four do)
  if (d.focus === g) return 1.08;
  const h = d.staff[g];
  return h ? 0.82 + h.lvl * 0.08 : 0.72;
}

/** @param {TfTeam} d */
export function startYear(d) {
  Object.assign(d, { wi: 0, part: 'fall', phase: 'season', qual: {}, pts: { indoor: null, outdoor: null }, board: null, offers: undefined, prospects: undefined });
  for (const k of d.roster) k.sb = {};
  d.sched = M.tfSchedule(asCareer(d), 'fall');
  d.goal = goalFor(d);
  autoPlans(d);
  note(d, `Season ${d.season}.`);
}
/** The title meet of the year: the conference for a college, State for a high school. @param {TfTeam} d */
export const mainMeet = (d) => (d.tier === 'college' ? 'tconf' : 'tstate');
/** What the head coach (or the school) asks for: what the group should score at the main meet, and a bit. @param {TfTeam} d */
function goalFor(d) {
  const c = asCareer(d), meet = M.tfSchedule(c, 'outdoor').map((e) => (e.type === 'meet' ? e.meet : null)).find((m) => m?.key === mainMeet(d));
  if (!meet) return 0;
  let sum = 0;
  for (let i = 0; i < 3; i++) sum += ownPoints(d, simulate(d, meet, autoEntries(d, meet, true), 1000 + i).teams);
  return Math.max(3, Math.round(sum / 3 * 1.05));
}
/** @param {TfTeam} d @param {TeamRow[]} teams */
function ownPoints(d, teams) {
  const t = teams.find((x) => x.id === d.team.id);
  if (!t) return 0;
  return groupsOf(d.job).reduce((s, g) => s + (t.by[g] ?? 0), 0);
}

/** @param {string | null | undefined} what */
export const hurtText = (what) => (what && HURT[/** @type {keyof typeof HURT} */ (what)])?.replace('your groin', 'a groin') ?? 'Injured';

// --- the weeks -------------------------------------------------------------------------------
/** The parts of the team that train apart. @param {TfTeam} d @returns {{ k: string, label: string, g: AnyGrp, kids: Kid[] }[]} */
export function units(d) {
  /** @type {{ k: string, label: string, g: AnyGrp, kids: Kid[] }[]} */
  const out = [];
  const add = (/** @type {string} */ k, /** @type {string} */ label, /** @type {AnyGrp} */ g, /** @type {(x: Kid) => boolean} */ is) => { const kids = d.roster.filter((x) => x.g === g && is(x)); if (kids.length) out.push({ k, label, g, kids }); };
  for (const g of groupsOf(d.job)) {
    if (g === 'dist' && inXc(d)) continue; // (they have their own season: coachFall.js)
    if (g === 'spr') { add('spr', 'Short sprints', g, (x) => x.type !== 'long' && x.type !== 'hurdler'); add('long', '400', g, (x) => x.type === 'long'); add('hur', 'Hurdles', g, (x) => x.type === 'hurdler'); }
    else add(g, GROUPS[g].label, g, () => true);
  }
  return out;
}
/** The units you train yourself. @param {TfTeam} d */
export const myUnits = (d) => units(d).filter((u) => (d.job !== 'head' ? true : u.g !== 'dist' && d.focus === u.g));
/** The coach's plan for a unit this week. @param {TfTeam} d @param {{ g: AnyGrp, kids: Kid[] }} u @returns {TfPlan} */
export function usual(d, u) {
  const m = meetNow(d), g = u.g, nx = d.sched.at(d.wi + 1), soon = nx?.type === 'meet' && !!nx.meet.champ;
  /** @type {'champ' | 'meet' | null} */
  let race = null;
  if (m) race = m.champ ? 'champ' : 'meet';
  return coachTf({ g, evs: [u.kids[0]?.ev ?? (g === 'dist' ? 1500 : groupEvents(g, d.tier, d.sex, d.state)[0])], week: d.wi, weeks: d.part === 'fall' ? 40 : d.sched.length, race, soon,
    fatigue: u.kids.reduce((s, x) => s + x.fatigue, 0) / Math.max(1, u.kids.length) });
}
/** @param {TfTeam} d */
export function autoPlans(d) { for (const u of units(d)) if ((u.g !== 'dist' || d.job !== 'head') && (!d.plans[u.k] || d.plans[u.k]?.auto || !myUnits(d).some((x) => x.k === u.k))) d.plans[u.k] = { ...usual(d, u), auto: true }; }

/** A week (or, in the fall, a block of four). @param {TfTeam} d @returns {Line[]} */
export function train(d) {
  const rng = new RNG(d.seed + d.season * 131 + d.wi * 17 + hashStr(d.part) % 97), long = d.tier === 'hs' ? 10 : 4, n = d.part === 'fall' ? long : 1, meet = !!meetNow(d);
  const facil = programById(d.team.id)?.facilities ?? 2;
  /** @type {Line[]} */
  const lines = [];
  for (const u of units(d)) {
    const mul = coachMul(d, u.g) * (0.94 + facil * 0.03);
    for (const k of u.kids) for (let w = 0; w < n; w++) {
      if (u.g === 'dist') { lines.push(...ownDist(d, u, k, { mul, rng, block: n > 1 })); continue; }
      const mul1 = mul * keen(k), tired = n > 1 && k.fatigue > 0.5, plan = tired ? { ...usual(d, u), preset: 'rest', vol: 0.7 } : d.plans[u.k] ?? usual(d, u), r = trainTf(/** @type {import('./tfTrain.js').TfAthlete} */ (k), { g: /** @type {Grp} */ (u.g), plan, evs: [k.ev, ...k.evs.filter((e) => e !== k.ev)], rng, mod: modOf(/** @type {Grp} */ (u.g), k.type), devMul: mul1, race: meet });
      if (r.hurt) { k.hurt = r.hurt.what; lines.push({ t: `${fullName(k)} is out ${r.hurt.weeks} week${r.hurt.weeks > 1 ? 's' : ''}. ${hurtText(r.hurt.what)}.`, k: 'bad' }); }
      else if (!k.injury) k.hurt = null;
    }
  }
  // how they feel wears off, and shows in the work meanwhile (above)
  for (const k of d.roster) { k.wks = Math.min(200, (k.wks ?? 0) + n); if (k.morale !== 0.7) k.morale = Math.abs(k.morale - 0.7) < 0.01 ? 0.7 : +(k.morale + (0.7 - k.morale) * (1 - 0.88 ** n)).toFixed(3); }
  keepSnaps(d);
  // (a block ends with some easy days)
  if (n > 1) for (const k of d.roster) k.fatigue = Math.min(k.fatigue, 0.35);
  return lines;
}
/** What their mood and how much they believe in you do to the work: 1 for the usual. @param {Kid} k */
const keen = (k) => clamp(1 + (k.morale - 0.7) * 0.3 + ((k.buy ?? 0.6) - 0.6) * 0.3, 0.8, 1.15) || 1;
/** The distance runners, whose coach has their own mode: a week that makes them a little better. @param {Kid} k @param {number} mul @param {RNG} rng */
function trainDist(k, mul, rng) {
  if (k.injury) { k.injury--; return; }
  if (rng.chance(0.006)) { k.injury = rng.int(1, 4); k.hurt = 'shin'; return; }
  for (const x of /** @type {const} */ (['end', 'spd', 'hil', 'kck', 'iq', 'con'])) if (k.a[x] < k.pot - 6) k.a[x] = clamp(k.a[x] + 0.09 * mul * (0.5 + rng.next()), 1, 99);
}

/** A distance runner's week: a head coach's go by themselves, others by the plan you set. @param {TfTeam} d @param {{ k: string, g: AnyGrp, kids: Kid[] }} u @param {Kid} k @param {{ mul: number, rng: RNG, block: boolean }} o @returns {Line[]} */
function ownDist(d, u, k, { mul, rng, block }) {
  mul *= keen(k);
  if (d.job === 'head') { trainDist(k, mul, rng); return []; }
  const plan = block && k.fatigue > 0.5 ? { ...usual(d, u), preset: 'rest', vol: 0.7 } : d.plans[u.k] ?? usual(d, u);
  const hurt = trainRun(k, { plan, rng, devMul: mul, race: !!meetNow(d) });
  if (!hurt) { if (!k.injury) k.hurt = null; return []; }
  k.hurt = hurt.what;
  return [{ t: `${fullName(k)} is out ${hurt.weeks} week${hurt.weeks > 1 ? 's' : ''}. ${hurtText(hurt.what)}.`, k: 'bad' }];
}

/** The others' fall goes on while the distance runners race: each part of it when that much of the season is over. @param {TfTeam} d @param {import('./manager.js').Dynasty} x */
export function alongside(d, x) {
  while (inXc(d) && d.wi < d.sched.length && x.wi / x.sched.length >= (d.wi + 1) / d.sched.length) {
    d.fallNews = [...(d.fallNews ?? []), ...train(d)];
    if (nextWeek(d) === 'part-end') return;
  }
}

// --- entries ---------------------------------------------------------------------------------
/** The events at a meet that are yours to enter. @param {TfTeam} d @param {Meet} meet @returns {(number | string)[]} */
export function myEvents(d, meet) {
  const G = groupsOf(d.job), multi = ['tconf', 'tncaa', 'iconf', 'incaa'].includes(meet.key);
  return champEvents(d.tier, d.sex, !!meet.indoor, M.stateOf(d, meet)).filter((ev) => G.includes(evGroup(ev)) && (multi || typeof ev === 'string' || !isMulti(ev)));
}
/** @param {string | number} ev */
export const isRelay = (ev) => typeof ev === 'string';
/** Those who may do an event at a meet: healthy, and through if it's one you have to get to. @param {TfTeam} d @param {Meet} meet @param {number | string} ev */
export function eligible(d, meet, ev) {
  return d.roster.filter((k) => !k.injury && (isRelay(ev) ? k.g === 'spr' || (ev !== '4x100' && k.g === 'dist') : canDo(k, Number(ev))) && (isRelay(ev) || !meet.needs || through(d, meet, k, Number(ev))));
}
/** @param {Kid} k @param {number} ev */
function canDo(k, ev) {
  const g = evGroup(ev);
  if (g === k.g || k.evs.includes(ev)) return true;
  if (k.g === 'mul') return g === 'spr' || g === 'jmp' || ev === JT;
  return (k.g === 'spr' && g === 'jmp') || (k.g === 'jmp' && g === 'spr');
}
/** @param {TfTeam} d @param {Meet} meet @param {Kid} k @param {number} ev */
function through(d, meet, k, ev) {
  const need = String(meet.needs);
  if (k.g === 'dist') return levelIn(k, ev) >= (d.tier === 'college' ? 76 : 58);
  if (!need.endsWith('list') && !(isMulti(ev) && meet.key === 'tncaa')) return !!d.qual[`${need}:${ev}:${k.id}`];
  const b = markOf(ev, k.sb[ev] ?? null);
  return b != null && !isBetter(ev, listMark(asCareer(d), ev, meet), b);
}
/** The usual entries: the best three in each event, nobody in more than they can do well. @param {TfTeam} d @param {Meet} meet @param {boolean} [paper] as if everyone were healthy and through @returns {Record<string, string[]>} */
export function autoEntries(d, meet, paper = false) {
  const evs = myEvents(d, meet), many = meet.champ ? 4 : 3;
  /** @type {{ ev: number, k: Kid, v: number }[]} */
  const all = [];
  for (const ev of evs) if (!isRelay(ev)) for (const k of paper ? d.roster.filter((x) => canDo(x, Number(ev))) : eligible(d, meet, ev)) all.push({ ev: Number(ev), k, v: paper ? levelIn(k, Number(ev)) : seenLevel(d, k, Number(ev)) });
  all.sort((a, b) => b.v - a.v);
  /** @type {Record<string, string[]>} */
  const out = Object.fromEntries(evs.map((ev) => [String(ev), []]));
  /** @type {Map<string, number>} */
  const n = new Map();
  for (const { ev, k, v } of all) {
    const has = n.get(k.id) ?? 0, L = out[String(ev)];
    if (L.length >= many || has >= (isMulti(ev) ? 1 : 2) || (isMulti(ev) && k.g !== 'mul') || v < Math.max((paper ? kidOvr(k) : seenLevel(d, k, k.ev)) - 9, 38)) continue;
    if (k.g === 'mul' && has && Object.entries(out).some(([e, l]) => isMulti(e) && l.includes(k.id))) continue;
    L.push(k.id); n.set(k.id, has + (isMulti(ev) ? 9 : 1));
  }
  for (const ev of evs) if (isRelay(ev)) out[String(ev)] = relayFour(d, String(ev), paper);
  return out;
}
/** Four for a relay: the best starter first, the fastest last. @param {TfTeam} d @param {string} key @param {boolean} [paper] */
export function relayFour(d, key, paper = false) {
  const leg = /** @type {Partial<Record<string, number>>} */ ({ '4x100': 100, '4x200': 400, '4x400': 400 })[key];
  if (!leg) return d.roster.filter((k) => k.g === 'dist' && (paper || !k.injury)).sort((a, b) => (paper ? ovr(b.a) - ovr(a.a) : seenLevel(d, b, 800) - seenLevel(d, a, 800))).slice(0, 4).map((k) => k.id);
  const four = d.roster.filter((k) => k.g !== 'dist' && k.g !== 'thr' && (paper || !k.injury)).map((k) => ({ k, v: paper ? levelIn(k, leg) : seenLevel(d, k, leg) })).sort((a, b) => b.v - a.v).slice(0, 4);
  if (four.length < 4) return [];
  const lead = leg === 100 ? [...four].sort((a, b) => b.k.tf.tec.start - a.k.tf.tec.start)[0] : four[2], rest = four.filter((x) => x !== lead);
  return [lead, rest[1], rest[2], rest[0]].filter((x) => !!x).map((x) => x.k.id);
}
/** What you'll enter: your own choice where you've made one. @param {TfTeam} d @param {Meet} meet */
export function entriesNow(d, meet) {
  const auto = autoEntries(d, meet), mine = d.entries;
  return Object.fromEntries(Object.entries(auto).map(([ev, ids]) => { const m = mine[`${meet.key}:${ev}`]; return [ev, m ? m.filter((id) => { const k = byId(d, id); return !!k && !k.injury; }) : ids]; }));
}
/** Put someone into an event, or take them out. @param {TfTeam} d @param {Meet} meet @param {string} ev @param {string} id @returns {string | null} why not */
export function toggle(d, meet, ev, id) {
  const now = entriesNow(d, meet), L = now[ev], key = `${meet.key}:${ev}`;
  if (L.includes(id)) { d.entries[key] = L.filter((x) => x !== id); return null; }
  if (Object.values(now).filter((l) => l.includes(id)).length >= PER_MEET) return `${PER_MEET} events is the most at one meet.`;
  if (isNaN(Number(ev)) && L.length >= 4) return 'A relay has four.';
  d.entries[key] = [...L, id];
  return null;
}
/** What someone should run 100 or 400 meters in, from their ratings. @param {TfTeam} d @param {Kid} k @param {number} leg */
export const legTime = (d, k, leg) => M.markAt(leg, k.sex, levelIn(k, leg), d.tier);
/** The time a relay runs: four flat times with the running starts taken off, and what the handoffs cost. @param {TfTeam} d @param {string} key @param {string[]} ids @param {number} [luck] */
export function relayTime(d, key, ids, luck = 0) {
  const leg = key === '4x100' ? 100 : 400, ks = ids.flatMap((id) => byId(d, id) ?? []);
  if (ks.length < 4) return null;
  if (key === '4x800' || key === 'dmr') return timeAt(key, d.sex, ks.reduce((s, k) => s + levelIn(k, key === 'dmr' ? 1500 : 800), 0) / 4 + luck, d.tier);
  const flat = ks.reduce((s, k) => s + legTime(d, k, leg), 0);
  return Math.round((flat - (leg === 100 ? 2.35 : 2.6) + handoffs(d, ids) + luck) * 100) / 100;
}
/** What the handoffs lose, in seconds: less for four who have run together. @param {TfTeam} d @param {string[]} ids */
export function handoffs(d, ids) {
  const same = d.history.filter((h) => h.s === d.season && h.rows.some((r) => r.ev === '4x100' && r.id === ids.join('+'))).length;
  return Math.max(0, 0.45 - same * 0.12);
}

// --- a meet ----------------------------------------------------------------------------------
/** @param {TfTeam} d @param {Meet} meet @param {Record<string, string[]>} entries @param {number} salt @param {M.Kept[]} [keep] */
function simulate(d, meet, entries, salt, keep) {
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${meet.key}:${salt}`));
  /** @type {Parameters<typeof teamMeet>[0]['mine']} */
  const mine = {};
  for (const [ev, ids] of Object.entries(entries)) {
    const ks = ids.flatMap((id) => byId(d, id) ?? []);
    if (isNaN(Number(ev))) {
      if (ks.length < 4) { mine[ev] = []; continue; }
      const leg = ev === '4x100' ? 100 : 400, dist = ev === '4x800' || ev === 'dmr';
      mine[ev] = [{ ath: { ...inField(ks[0]), id: ids.join('+') }, level: ks.reduce((s, k) => s + (dist ? ovr(k.a) : levelIn(k, leg)), 0) / 4 + (ev === '4x100' ? 1 - handoffs(d, ids) * 4 : 0) }];
    } else mine[ev] = ks.map((k) => ({ ath: inField(k), level: k.g === 'dist' ? levelIn(k, Number(ev)) + rng.normal(0, 1) : undefined }));
  }
  const teams = teamsFor(d, meet);
  return teamMeet({ tier: d.tier, sex: d.sex, indoor: !!meet.indoor, state: M.stateOf(d, meet), teams, seed: hashStr(`${d.seed}:${d.season}:${meet.key}:${salt}`), divKey: divKey(d), myTeam: d.team.id, mine, keep });
}
/** The team as good as they look: what paper can go by. @param {TfTeam} d @returns {TfTeam} */
export function asSeen(d) {
  const roster = d.roster.map((k) => {
    const by = guess(d, k, 0, 'ovr'), up = (/** @type {any} */ o) => Object.fromEntries(Object.entries(o).map(([x, v]) => [x, typeof v === 'number' ? clamp(v + by, 1, 99) : v]));
    return /** @type {Kid} */ ({ ...k, a: up(k.a), tf: k.tf ? { ...up(k.tf), tec: up(k.tf.tec) } : k.tf });
  });
  return { ...d, roster };
}
/** What your entries should score, on paper. @param {TfTeam} d @param {Meet} meet @returns {{ pts: number, place: number, of: number }} pts: your own group's; place: the team's */
export function onPaper(d, meet) {
  const e = entriesNow(d, meet), N = 4, as = asSeen(d);
  let pts = 0, place = 0, of = 0;
  for (let i = 0; i < N; i++) { const { teams } = simulate(as, meet, e, 2000 + i); pts += ownPoints(d, teams); place += teams.find((t) => t.id === d.team.id)?.place ?? teams.length; of = teams.length; }
  return { pts: Math.round(pts / N), place: Math.round(place / N), of };
}
/** @param {TfTeam} d */
export const divKey = (d) => K.divFor(d.tier, d.sex);
/** @param {TfTeam} d @param {Meet} meet @returns {import('./tfTeam.js').TeamIn[]} */
function teamsFor(d, meet) {
  const G = /** @type {const} */ (['dist', 'spr', 'jmp', 'thr', 'mul']), lv = (/** @type {(g: AnyGrp) => number} */ f) => /** @type {Record<AnyGrp, number>} */ (Object.fromEntries(G.map((g) => [g, f(g)])));
  if (d.tier === 'college') {
    const p = programById(d.team.id), all = programsFor(d.sex, divOf(p)), conf = p && meet.key.endsWith('conf') ? confMembers(p, d.sex) : null;
    return all.filter((x) => (conf ? conf.includes(x.id) : true)).map((x) => ({ team: { id: x.id, name: x.name, short: x.short, colors: x.colors }, level: lv((g) => M.strengthLevel(M.groupStrength(x, g, d.sex)) - 1) }));
  }
  const teams = M.teamsAt(asCareer(d), meet).filter((t) => t.id !== d.team.id).slice(0, 30);
  return [d.team, ...teams].map((team) => ({ team, level: lv((g) => 46 + ((hashStr(`${team.id}:${g}`) % 1000) / 1000) ** 1.4 * 19) }));
}
/** Is it a meet scored as a team? @param {Meet} meet */
export const scored = (meet) => TEAM_MEETS.includes(meet.key);

/** The whole meet at once, with your entries. kept: each event as it went, to be watched (tfWatch.js). @param {TfTeam} d @returns {{ result: Result, lines: Line[], entries: Record<string, string[]>, kept: M.Kept[] }} */
export function runMeet(d) {
  const meet = meetNow(d);
  if (!meet) throw new Error('no meet this week');
  const entries = entriesNow(d, meet), c = asCareer(d);
  /** @type {Row[]} */
  const rows = [];
  /** @type {M.Kept[]} */
  const kept = [];
  /** @type {ReturnType<typeof teamMeet> | null} */
  let team = null;
  if (scored(meet)) {
    team = simulate(d, meet, entries, 0, kept);
    for (const { ev, own } of team.events) for (const r of own) rows.push({ ev, id: String(r.id), place: r.place, of: r.of, pts: r.pts, ...(r.time != null ? { time: r.time } : {}), ...(r.mark != null ? { mark: r.mark } : {}) });
  } else {
    for (const [key, ids] of Object.entries(entries)) {
      const ks = ids.flatMap((id) => byId(d, id) ?? []);
      if (!ks.length) continue;
      if (isNaN(Number(key))) { const r = relayAt(d, meet, key, ids, kept); if (r) rows.push(r); continue; }
      const ev = Number(key);
      if (ks[0].g === 'dist' && evGroup(ev) === 'dist') { rows.push(...distAt(d, meet, ev, ks, kept)); continue; }
      const field = [...ks.map(inField), ...M.fieldFor({ ...c, grp: /** @type {Grp} */ (evGroup(ev) === 'dist' ? 'spr' : evGroup(ev)) }, meet, ev).slice(0, Math.max(6, M.fieldSize(meet, ev) - ks.length))];
      const res = M.runEvent({ ...c, wi: d.wi }, meet, ev, { me: null, others: field, keep: kept });
      for (const r of res.rows) { const k = ks[r.i]; if (r.i < ks.length && r.place) rows.push({ ev, id: k.id, place: r.place, of: res.rows.length, ...(r.time != null ? { time: r.time } : {}), ...(r.mark != null ? { mark: r.mark } : {}), .../** @type {any} */ (r.wind != null ? { w: r.wind } : {}) }); }
    }
  }
  const mine = team?.teams.find((t) => t.id === d.team.id) ?? null, own = team ? ownPoints(d, team.teams) : null, top = [...rows].filter((r) => !isRelay(r.ev)).sort((a, b) => a.place - b.place || b.of - a.of)[0];
  /** @type {Result} */
  const result = { s: d.season, week: current(d)?.week ?? 0, meet: meet.name, key: meet.key, course: meet.course, track: true, part: d.part, teamPlace: mine?.place ?? null, of: team?.teams.length ?? 0, score: mine?.pts ?? null, own,
    top: top ? { name: nameOf(d, top.id), place: top.place, ev: Number(top.ev) } : null, rows };
  const lines = keepMarks(d, meet, rows);
  lines.push(...moveOn(d, meet, rows));
  if (team && mine) {
    lines.unshift({ t: d.job === 'head' ? `${ordinal(mine.place)} of ${team.teams.length}, ${mine.pts} points.` : `Your athletes scored ${own} of the team's ${mine.pts} points. ${ordinal(mine.place)} of ${team.teams.length}.`, k: mine.place <= 3 ? 'good' : '' });
    d.board = { meet: meet.name, teams: team.teams.slice(0, 16), events: team.events.map((e) => ({ ...e, own: [] })) };
    if (meet.key === mainMeet(d)) d.pts.outdoor = own; else if (meet.key === 'iconf' || meet.key === 'istate') d.pts.indoor = own;
    if (mine.place === 1) { const label = `${meet.champ === 'NCAA' ? 'NCAA' : meet.champ ?? meet.name} team champion${meet.indoor ? ', indoors' : ''}`; d.trophies.push({ s: d.season, label, place: 1, title: meet.name, track: true }); note(d, `${d.team.name} won the ${meet.name}.`, 'good'); }
    for (const r of rows) if (r.place === 1 && (meet.champ || meet.key.endsWith('state'))) d.trophies.push({ s: d.season, label: `${nameOf(d, r.id)}, ${meet.name}`, place: 1, title: meet.name, track: true, indiv: true });
  }
  d.history.push(result); d.results[`${d.season}:${meet.key}`] = result;
  return { result, lines, entries, kept };
}
/** @param {TfTeam} d @param {string} id */
export const nameOf = (d, id) => { if (id.includes('+')) return d.team.name; const k = byId(d, id); return k ? fullName(k) : 'Graduated'; };
/** A relay at an invitational. @param {TfTeam} d @param {Meet} meet @param {string} key @param {string[]} ids @param {M.Kept[]} [keep] @returns {Row | null} */
function relayAt(d, meet, key, ids, keep) {
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${meet.key}:${key}`)), t = relayTime(d, key, ids, rng.normal(0, 0.15));
  if (!t) return null;
  const { mid, sd } = M.fieldLevel(d.tier, meet), others = Array.from({ length: 11 }, () => timeAt(key, d.sex, mid + rng.normal(0, sd * 0.8), d.tier));
  const lead = byId(d, ids[0]);
  if (lead) shown(d, meet, key, [{ time: t, ath: { ...inField(lead), id: ids.join('+') } }], others.map((time) => ({ time })), keep);
  return { ev: key, id: ids.join('+'), place: 1 + others.filter((x) => x < t).length, of: 12, time: t };
}
/** A race at an invitational kept to be watched: yours, and the others from the teams there. @param {TfTeam} d @param {Meet} meet @param {number | string} ev @param {import('./tfShown.js').Ran[]} own @param {import('./tfShown.js').Ran[]} others @param {M.Kept[]} [keep] */
function shown(d, meet, ev, own, others, keep) {
  if (!keep) return;
  const seed = hashStr(`${d.seed}:${d.season}:${meet.key}:${ev}:s`), rng = new RNG(seed), teams = rng.shuffle(M.teamsAt(asCareer(d), meet).filter((t) => t.id !== d.team.id));
  keepRace(keep, { ev, seed, indoor: !!meet.indoor, sex: d.sex, tier: d.tier, divKey: divKey(d), ran: [...own, ...others.map((o, i) => ({ ...o, team: teams.length ? teams[i % teams.length] : undefined }))] });
}
/** The distance runners at an invitational: by how good they are. @param {TfTeam} d @param {Meet} meet @param {number} ev @param {Kid[]} ks @param {M.Kept[]} [keep] @returns {Row[]} */
function distAt(d, meet, ev, ks, keep) {
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${meet.key}:${ev}`)), { mid, sd } = M.fieldLevel(d.tier, meet), n = 14;
  const others = Array.from({ length: n }, () => mid + rng.normal(0, sd));
  const own = ks.map((k) => ({ k, v: levelIn(k, ev) + rng.normal(0, 2) }));
  shown(d, meet, ev, own.map(({ k, v }) => ({ time: timeAt(ev, d.sex, v, d.tier), by: v, ath: inField(k) })), others.map((by) => ({ time: timeAt(ev, d.sex, by, d.tier), by })), keep);
  return own.map(({ k, v }) => ({ ev, id: k.id, place: 1 + others.filter((x) => x > v).length + own.filter((x) => x.v > v).length, of: n + ks.length, time: timeAt(ev, d.sex, v, d.tier) }));
}
/** @param {TfTeam} d @param {Meet} meet @param {Row[]} rows @returns {Line[]} */
function keepMarks(d, meet, rows) {
  /** @type {Line[]} */
  const out = [];
  let prs = 0;
  for (const r of rows) {
    const v = markOf(r.ev, r), wind = /** @type {{ w?: number }} */ (r).w;
    if (v == null) continue;
    const row = /** @type {Best} */ ({ ...asMark(r.ev, v), s: d.season, meet: meet.name }), key = String(r.ev);
    if (!isWindy(wind)) ST.forList(d, key, v, { id: isRelay(r.ev) ? `${d.season}:${key}` : r.id, name: isRelay(r.ev) ? `Season ${d.season}` : nameOf(d, r.id) });
    const rec = d.recs[key];
    if (!isWindy(wind) && isBetter(r.ev, v, markOf(r.ev, rec ?? null))) { if (rec && meet.big) out.push({ t: `${nameOf(d, r.id)} has the team record now.`, k: 'good' }); d.recs[key] = { ...row, name: nameOf(d, r.id) }; }
    const k = byId(d, r.id);
    if (r.id && !isRelay(r.ev) && k) ST.raced(k, d.season, { place: r.place, ev: r.ev, mark: isWindy(wind) ? null : v });
    if (!k || isWindy(wind)) continue;
    if (isBetter(r.ev, v, markOf(r.ev, k.sb[key] ?? null))) k.sb[key] = row;
    if (isBetter(r.ev, v, markOf(r.ev, k.prs[key] ?? null))) { if (k.prs[key]) { r.pr = true; prs++; } k.prs[key] = row; }
    k.fatigue = clamp(k.fatigue + (isMulti(r.ev) ? 0.2 : 0.04), 0, 1.6);
  }
  if (prs) out.push({ t: prs === 1 ? 'One PR.' : `${prs} PRs.`, k: 'good' });
  return out;
}
const TOP = /** @type {Record<string, number>} */ ({ tregional: 12 });
/** Who goes on to the next round. @param {TfTeam} d @param {Meet} meet @param {Row[]} rows @returns {Line[]} */
function moveOn(d, meet, rows) {
  if (!meet.qualify) return [];
  const q = meet.qualify.top, top = TOP[meet.key] ?? (typeof q === 'number' ? q : 4), next = d.sched.map((e) => (e.type === 'meet' ? e.meet : null)).find((m) => m?.needs === meet.key);
  let n = 0;
  for (const r of rows) if (!isRelay(r.ev) && r.place <= top + outOf(d, meet.key, r.ev)) { d.qual[`${meet.key}:${r.ev}:${r.id}`] = true; n++; }
  if (n) d.qual[meet.key] = true;
  return next ? [{ t: n ? `${n} through to the ${next.name}.` : `Nobody through to the ${next.name}.`, k: n ? 'good' : '' }] : [];
}

/** After the week: the next one, or the end of the part. @param {TfTeam} d @returns {'ok' | 'part-end'} */
export function nextWeek(d) {
  d.wi++;
  if (d.wi >= d.sched.length) return 'part-end';
  autoPlans(d);
  return 'ok';
}
/** @param {TfTeam} d @returns {TfPart | 'year-end'} */
export function nextPart(d) { if (d.part === 'fall') return M.hasWinter(asCareer(d)) ? 'indoor' : 'outdoor'; return d.part === 'indoor' ? 'outdoor' : 'year-end'; }
/** @param {TfTeam} d */
export function startPart(d) {
  const p = nextPart(d);
  if (p === 'year-end' || p === 'fall') return false;
  d.part = p; d.wi = 0; d.qual = {}; d.sched = M.tfSchedule(asCareer(d), p); d.entries = {};
  autoPlans(d);
  return true;
}

// --- the end of a year -----------------------------------------------------------------------
/** How the year went. @param {TfTeam} d @returns {{ pts: number, goal: number, met: boolean, best: string }} */
export function review(d) {
  const pts = d.pts.outdoor ?? 0;
  return { pts, goal: d.goal, met: pts >= d.goal, best: d.history.filter((h) => h.s === d.season && h.top?.place === 1).length ? `${d.history.filter((h) => h.s === d.season).flatMap((h) => h.rows).filter((r) => r.place === 1).length}` : '0' };
}
/** The year ends: what it did for your name, who leaves, and what jobs there are. @param {TfTeam} d @returns {Line[]} */
export function endYear(d) {
  if (d.phase !== 'season') return [];
  const rev = review(d), rng = new RNG(d.seed + d.season * 7919), over = rev.goal ? (rev.pts - rev.goal) / Math.max(6, rev.goal) : 0;
  d.rep = clamp(Math.round(d.rep + (rev.met ? 5 : -3) + clamp(over * 8, -4, 8) + d.trophies.filter((t) => t.s === d.season && !t.indiv).length * 5), 5, 100);
  d.hist.push({ s: d.season, team: d.team.name, goal: `${d.goal} points`, met: rev.met, rank: 0, trk: true });
  const last = yearsOf(d), gone = d.roster.filter((k) => k.yr >= last);
  d.roster = d.roster.filter((k) => k.yr < last);
  leave(d, gone);
  for (const k of d.roster) {
    if (k.g === 'dist') { offseasonGrowth(/** @type {any} */ (k), rng, true); } else { growTf(/** @type {any} */ (k), rng, modOf(k.g, k.type), k.g); k.age++; }
    k.yr++; k.injury = 0; k.hurt = null; k.fatigue = 0.2; k.fitness = 0.5; k.vols = [];
  }
  d.offers = jobOffers(d, rng);
  d.prospects = d.tier === 'college' ? prospects(d, rng) : [];
  d.season++;
  d.phase = d.offers.length ? 'jobs' : 'recruit';
  return gone.length ? [{ t: `${gone.length} graduated: ${gone.slice(0, 3).map(fullName).join(', ')}${gone.length > 3 ? ` and ${gone.length - 3} more` : ''}.` }] : [];
}
/** Jobs elsewhere: the same one at a stronger school, and after a few good years the head coach's. @param {TfTeam} d @param {RNG} rng @returns {JobOffer[]} */
function jobOffers(d, rng) {
  /** @type {JobOffer[]} */
  const out = [], years = d.season - (d.career[0]?.from ?? 1) + 1;
  const now = d.tier === 'hs' ? 40 : groupsOf(d.job).reduce((s, g) => s + strengthOf(d, g), 0) / groupsOf(d.job).length;
  const list = programsFor(d.sex).filter((p) => p.id !== d.team.id);
  const want = (/** @type {Job} */ job, /** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ n) => {
    const G = groupsOf(job), at = list.map((p) => ({ p, s: Math.round(G.reduce((x, g) => x + M.groupStrength(p, g, d.sex), 0) / G.length) })).filter(({ s }) => s > from && s <= to);
    for (const { p, s } of rng.shuffle(at).slice(0, n)) if (!out.some((o) => o.id === p.id)) out.push({ job, tier: 'college', id: p.id, name: p.name, colors: p.colors, strength: s, region: p.region });
  };
  const mine = groupsOf(d.job), own = mine.filter((g) => g !== 'dist'), others = GROUP_KEYS.filter((g) => !mine.includes(g));
  if (d.rep >= 46) want(d.job, now + 1, 32 + d.rep * 0.7, d.rep >= 60 ? 2 : 1);
  if (d.job !== 'head' && d.rep >= 60 && years >= 3) want('head', 40, 18 + d.rep * 0.72, 1);
  // a bigger college wants a coach for one thing, a smaller one a coach for one thing more
  if (d.job !== 'head' && mine.length > 1 && own.length && d.rep >= 50) want(rng.pick(own), now + 3, 30 + d.rep * 0.75, 1);
  if (d.job !== 'head' && others.length > 1 && d.rep >= 50) want(jobOf([...mine, rng.pick(others)], mine[0]), 40, 30 + d.rep * 0.55, 1);
  return out;
}
/** @param {TfTeam} d @param {number} i the offer, or below 0 to stay */
export function answerJob(d, i) {
  const o = d.offers?.[i];
  d.offers = [];
  if (!o) { d.phase = 'recruit'; return; }
  const p = programById(o.id);
  if (!p) { d.phase = 'recruit'; return; }
  Object.assign(d, { job: o.job, tier: o.tier, region: p.region, team: programTeam(p, d.sex), state: undefined });
  delete d.state;
  takeOver(d);
  d.roster = d.roster.filter((k) => k.yr > 1);
  d.prospects = prospects(d, new RNG(d.seed + d.season * 41));
  d.phase = 'recruit';
  note(d, `${d.coach} takes over at ${p.name}: ${jobWord(o.job)}.`, 'good');
}

/** A head coach's job for a distance coach with a name, or none this year. @param {import('./manager.js').Dynasty} d @param {{ next: () => number, shuffle: <T>(a: T[]) => T[] }} rng @returns {string | null} the school's id */
export function headOffer(d, rng) {
  if (d.rep < 60 || d.season < 4 || rng.next() > 0.45) return null;
  const G = groupsOf('head'), at = programsFor(d.sex).filter((p) => { const s = G.reduce((x, g) => x + M.groupStrength(p, g, d.sex), 0) / G.length; return p.id !== d.team.id && s > 40 && s <= 18 + d.rep * 0.72; });
  return at.length ? rng.shuffle(at)[0].id : null;
}
/** A distance coach who takes the whole team: their name, seasons, titles and meets go with them. @param {import('./manager.js').Dynasty} d @param {string} id @returns {TfTeam | null} */
export function fromDistance(d, id) {
  const p = programById(id);
  if (!p) return null;
  const t = newJob({ job: 'head', tier: 'college', sex: d.sex, region: p.region, team: programTeam(p, d.sex), coach: d.coach, seed: d.seed, rep: d.rep });
  const old = /** @type {any} */ (structuredClone({ slot: d.slot ?? null, profile: d.profile ?? null, honours: d.honours, trophies: d.trophies, log: d.log, hist: d.hist ?? [], career: d.career, history: d.history }));
  Object.assign(t, { slot: old.slot ?? undefined, profile: old.profile, honours: old.honours, trophies: old.trophies, log: old.log, season: d.season + 1,
    hist: old.hist.map((/** @type {any} */ h) => ({ ...h, team: h.team ?? d.team.name })), history: old.history.map((/** @type {any} */ h) => ({ ...h, rows: [] })),
    career: [...old.career.map((/** @type {any} */ s) => ({ ...s, job: 'dist' })), { ...t.career[0], from: d.season + 1 }] });
  t.prospects = prospects(t, new RNG(t.seed + t.season * 41));
  t.roster = t.roster.filter((k) => k.yr > 1);
  t.phase = 'recruit';
  note(t, `${t.coach} takes over at ${p.name}: head coach.`, 'good');
  return t;
}

// --- recruiting ------------------------------------------------------------------------------
/** The places left in each group. @param {TfTeam} d @param {AnyGrp} g */
export const openIn = (d, g) => Math.max(0, (d.spots[g] ?? SIZE[d.tier][g]) - d.roster.filter((k) => k.g === g).length);
/** @param {TfTeam} d */
export const spotsUsed = (d) => groupsOf(d.job).reduce((s, g) => s + (d.spots[g] ?? 0), 0);
/** The most places the head coach can hand out. @param {TfTeam} d */
export const spotLimit = (d) => (d.tier === 'college' ? ROSTER : 60);
/** @param {TfTeam} d @param {AnyGrp} g @param {number} by */
export function setSpots(d, g, by) {
  const now = d.spots[g] ?? SIZE[d.tier][g], x = clamp(now + by, g === 'dist' ? 7 : 1, 24);
  if (by > 0 && spotsUsed(d) >= spotLimit(d)) return false;
  d.spots[g] = x;
  return x !== now;
}
/** High school seniors who'd come, or might. @param {TfTeam} d @param {RNG} rng @returns {Prospect[]} */
function prospects(d, rng) {
  const book = new NameBook();
  return groupsOf(d.job).flatMap((g) => Array.from({ length: Math.max(5, openIn(d, g) * 3) }, (_, i) => prospect(d, rng, g, book, i, `p${d.season}-${g}-${i}`)).sort((a, b) => b.level - a.level));
}
/** @param {TfTeam} d @param {RNG} rng @param {AnyGrp} g @param {NameBook} book @param {number} i @param {string} id @returns {Prospect} */
function prospect(d, rng, g, book, i, id) {
  const hs = /** @type {TfTeam} */ ({ ...d, tier: 'hs' }), L = groupLevel(d, g) - 6 + newer(d), pull = coachMul(d, g);
  const level = clamp(L + rng.normal(0, 5), 25, 90), k = newKid(rng, hs, { g, yr: 4, level, book, n: i, id }), ev = k.ev, pot = clamp(Math.round(level + rng.range(4, 20)), 40, 97);
  return /** @type {Prospect} */ ({ id: k.id, first: k.first, last: k.last, g, type: k.type, ev, mark: g === 'dist' ? timeAt(ev, d.sex, level, 'hs') : M.markAt(ev, d.sex, level, 'hs'), level, stars: SC.starsFrom(level, pot), pot,
    want: clamp(Math.round(55 + (L - level) * 5 + (pull - 1) * 60 + d.rep * 0.25 + rng.normal(0, 10)), 3, 97), state: 'open' });
}
/** A look goes on a small meet (tfScout.js), for the group with the most room. @param {TfTeam} d */
export function smallMeet(d) {
  const G = groupsOf(d.job), g = d.job === 'head' && d.focus ? d.focus : [...G].sort((a, b) => openIn(d, b) - openIn(d, a))[0];
  return SC.smallMeet(d, (rng, id) => prospect(d, rng, g, new NameBook(), 0, id));
}
/** How many offers there are to make: a few more than there are places. @param {TfTeam} d */
export const offersLeft = (d) => groupsOf(d.job).reduce((s, g) => s + openIn(d, g), 0) + 4 - (d.prospects ?? []).filter((p) => p.state !== 'open').length;
/** An offer, answered at once. @param {TfTeam} d @param {string} id @returns {Line | null} */
export function offer(d, id) {
  const p = d.prospects?.find((x) => x.id === id);
  if (p?.state !== 'open' || !openIn(d, p.g) || offersLeft(d) <= 0) return null;
  const yes = new RNG(hashStr(`${d.seed}:${d.season}:${id}`)).next() * 100 < p.want;
  p.state = yes ? 'signed' : 'gone';
  if (yes) d.roster.push(join(d, p));
  return { t: yes ? `${p.first} ${p.last} signed.` : `${p.first} ${p.last} signed somewhere else.`, k: yes ? 'good' : '' };
}
/** @param {TfTeam} d @param {Prospect} p @returns {Kid} */
function join(d, p) {
  const rng = new RNG(hashStr(`${d.seed}:${p.id}`)), k = newKid(rng, d, { g: p.g, yr: 1, level: p.level, book: new NameBook(), n: 0, id: `k${p.id}` });
  Object.assign(k, { first: p.first, last: p.last, type: p.type, pot: p.pot });
  if (p.g !== 'dist') { const same = groupEvents(p.g, d.tier, d.sex, d.state), ev = p.ev === 301 ? 401 : p.ev; k.ev = same.includes(ev) ? ev : same[0]; k.evs = [k.ev, ...k.evs.filter((e) => e !== k.ev)].slice(0, 2); k.tf = startsAs({ grp: p.g, type: p.type, ev: k.ev, sex: d.sex, lvl: p.level, rng, tier: d.tier }); k.prs = {}; }
  firstBests(d, k);
  return k;
}
/** Everyone in: the places nobody signed for go to walk-ons, and a high school's to those who turn up. Then the new year. @param {TfTeam} d @returns {Line[]} */
export function closeClass(d) {
  const rng = new RNG(d.seed + d.season * 401), book = new NameBook(d.roster), was = d.roster.length;
  for (const g of groupsOf(d.job)) {
    if (d.job === 'head' && d.focus !== g) for (const p of (d.prospects ?? []).filter((x) => x.g === g).slice(0, openIn(d, g) + 2)) offer(d, p.id); // (an assistant recruits for their own group)
    const n = openIn(d, g);
    for (let i = 0; i < n; i++) d.roster.push(newKid(rng, d, { g, yr: 1, level: groupLevel(d, g) - (d.tier === 'hs' ? 10 : 13) + newer(d) + rng.normal(0, 4), book, n: i + rng.int(0, 5) }));
    // the group as it is now: what it draws next year goes with it
    if (d.level) d.level[g] = clamp(groupLevel(d, g) * 0.8 + (topMean(d, g) - (d.tier === 'hs' ? 5 : 2)) * 0.2, 30, 90);
  }
  if (d.job === 'head') hireList(d);
  const n = d.roster.length - was;
  startYear(d);
  return [{ t: `${n} new athletes.` }];
}
/** @param {TfTeam} d @param {AnyGrp} g */
const topMean = (d, g) => { const L = d.roster.filter((k) => k.g === g).map(kidOvr).sort((a, b) => b - a).slice(0, 4); return L.length ? L.reduce((s, x) => s + x, 0) / L.length : 45; };

// --- the save --------------------------------------------------------------------------------
/** As written: a meet's result points into `history` (savePack.js). @param {TfTeam} d @returns {TfTeam} */
export function pack(d) {
  const history = d.history.map((h) => (h.s < d.season - 1 && h.rows.length ? { ...h, rows: h.rows.filter((r) => r.place <= 3) } : packRow(h)));
  return { ...d, history, results: /** @type {TfTeam['results']} */ (Object.fromEntries(Object.entries(packResults(d.results, d.history, (r) => r)).filter(([k]) => Number(k.split(':')[0]) >= d.season - 1))) };
}
/** Saves from when a high school's sprints job had the jumps and the multis in it, and a college's jumps job the multis. @param {TfTeam} d */
function renamed(d) {
  const now = (/** @type {string} */ job, /** @type {string} */ tier) => { if (job === 'spr' && tier === 'hs') return 'spr+jmp+mul'; return job === 'jmp' ? 'jmp+mul' : job; };
  d.job = now(d.job, d.tier);
  for (const j of Array.isArray(d.career) ? d.career : []) j.job = now(j.job, j.tier);
  for (const o of d.offers ?? []) o.job = now(o.job, o.tier);
  d.v = 2;
}
/** Read back, what's missing filled in. @param {unknown} raw @returns {TfTeam | null} */
export function mend(raw) {
  if (!isJob(raw)) return null;
  const d = raw;
  if (d.v === 1) renamed(d);
  if (!d.team || !Array.isArray(d.roster) || !d.roster.length) return null;
  for (const k of /** @type {const} */ (['history', 'hist', 'trophies', 'log', 'career'])) if (!Array.isArray(d[k])) /** @type {any} */ (d)[k] = [];
  for (const k of /** @type {const} */ (['results', 'plans', 'entries', 'qual', 'staff', 'spots', 'recs'])) if (!d[k] || typeof d[k] !== 'object') /** @type {any} */ (d)[k] = {};
  if (d.xc && (typeof d.xc !== 'object' || !groupsOf(d.job).includes('dist'))) delete d.xc;
  if (!d.pts) d.pts = { indoor: null, outdoor: null };
  unpackResults(d.results, d.history);
  d.wi = Math.max(0, Math.floor(Number(d.wi)) || 0);
  if (!Array.isArray(d.sched) || !d.sched.length) { d.part = 'fall'; d.wi = 0; d.sched = M.tfSchedule(asCareer(d), 'fall'); }
  if (d.wi < d.sched.length) autoPlans(d);
  return d;
}
/** The kid's ratings worth showing. @param {Kid} k @returns {[string, number][]} */
export function ratingsOf(k) {
  if (k.g === 'dist') return [['Overall', ovr(k.a)]];
  return [...BODY4, ...TECS.filter((t) => getTf(k.tf, t) > 30 && [k.ev, ...k.evs].some((e) => tecsOf(e).includes(t)))].map((x) => [TF_LABEL[x], Math.round(getTf(k.tf, x))]);
}
