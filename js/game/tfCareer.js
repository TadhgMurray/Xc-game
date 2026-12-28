// A career in the sprints, jumps, throws or multis. It is the same save as a distance career (career.js) with `grp` and `tf`: the
// school, recruiting, college, the diary, the trophies and the past careers are the same. The year is its own: a fall of training
// (or another sport, in high school) in place of cross country, then indoors where there is a season, then outdoors.

import { RNG, clamp, ordinal, hashStr } from '../util.js';
import { eventIn, eventName } from '../data/courses.js';
import { isMulti, isField, evMeters } from '../data/events.js';
import { asMark, isBetter, isWindy, markOf, markText } from '../data/marks.js';
import { normalMark, tfOf } from '../sim/eventRatings.js';
import { NameBook } from '../sim/naming.js';
import { offseasonGrowth, freshness } from './training.js';
import { GROUPS, GROUP_MOD, TYPES, FALLS, BODY4, TECS, TF_LABEL as LABEL, isGrp, groupEvents, fallsFor, getTf, setTf, tecOf as tecOfEv, toEv, allRound } from './tfGroups.js';
import { trainTf, coachTf, growTf, topOf, presetOf } from './tfTrain.js';
import * as M from './tfMeets.js';
import { teamMeet, ranked, TEAM_MEETS, PTS } from './tfTeam.js';
import { programsFor, programsIn, confIn, asIn, seasonHas, divOf, divName } from './programs.js';
import * as R from './recruiting.js';
import * as K from './career.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./career.js').Meet} Meet */
/** @typedef {import('./career.js').Team} Team */
/** @typedef {import('./tfGroups.js').Grp} Grp */
/** @typedef {import('./tfGroups.js').Tf} Tf */
/** @typedef {import('./tfGroups.js').TfMod} TfMod */
/** @typedef {import('./tfTrain.js').TfPlan} TfPlan */
/** @typedef {import('./tfMeets.js').TfPart} TfPart */
/** @typedef {import('./tfMeets.js').Entrant} Entrant */
/** @typedef {import('./tfMeets.js').EvRow} EvRow */
/** @typedef {import('./tfTeam.js').TeamRow} TeamRow */
/** @typedef {{ place: number | null, time?: number | null, mark?: number | null, of: number, pr?: boolean, wind?: number | null }} Done */
/** @typedef {Entrant & { pot: number, age: number, w: number, l: number }} Foe a rival: how often each of you has won */
/** @typedef {{ s: number, wi: number, key: string, events: number[], done: Partial<Record<number, Done>>, form: number }} Cur the meet under way */
/** @typedef {{ time?: number, mark?: number, s: number, tier: import('./career.js').Tier, year: number, meet: string }} TfPr */
/**
 * @typedef {{ type: string, also?: Grp | null, part: TfPart, events: number[], plan: TfPlan, fall?: string | null, foes: Foe[], prs: Partial<Record<number, TfPr>>,
 *   vols?: number[], hurt?: { what: string, weeks: number } | null, cur?: Cur | null, team?: { s: number, key: string, meet: string, rows: TeamRow[] } | null,
 *   at?: string, pay?: number, cash?: number, tests?: Record<string, number>[], moved?: { s: number, from: string } | null }} TfState
 */
/** @typedef {{ t: string, k?: 'good' | 'bad' | '' }} Line */
/** @typedef {Career & { grp: Grp, tf: TfState }} TCareer */

/** @param {Career | null | undefined} c @returns {c is TCareer} */
export const isTf = (c) => !!c && isGrp(c.grp) && !!c.tf;
/** The career's own ratings, made the first time they're asked for. @param {Career} c @returns {Tf} */
export function myTf(c) { const a = /** @type {any} */ (c.ath); return (a.tf ??= structuredClone(tfOf(a))); }
/** @param {TCareer} c @returns {TfMod} */
export const typeMod = (c) => (c.tf.also ? blend(modOf(c.grp, c.tf.type), modOf(c.tf.also, '')) : modOf(c.grp, c.tf.type));
/** Someone in two groups is built between them, nearer the first. @param {TfMod} a @param {TfMod} b @returns {TfMod} */
const blend = (a, b) => Object.fromEntries([...BODY4, ...TECS].map((k) => [k, (a[k] ?? 0) * 0.65 + (b[k] ?? 0) * 0.35]));
/** @param {Grp} g @param {string} type @returns {TfMod} */
export function modOf(g, type) {
  const a = GROUP_MOD[g], b = (TYPES[g][type] ?? Object.values(TYPES[g])[0]).mod;
  return Object.fromEntries([...BODY4, ...TECS].map((k) => [k, (a[k] ?? 0) + (b[k] ?? 0)]));
}
/** @param {Career} c @returns {Entrant} */
export const meIn = (c) => ({ id: 'me', first: c.ath.first, last: c.ath.last, sex: c.sex, tf: myTf(c), a: c.ath.a, team: c.team });

// --- starting --------------------------------------------------------------------------------
/**
 * The ratings someone starts with: at the talent's level in the main event, whatever that's made of.
 * @param {{ grp: Grp, type: string, ev: number, sex: import('./career.js').Sex, lvl: number, rng?: RNG | null, tier?: 'hs' | 'college', also?: Grp | null }} o also: a second group; lvl: on a runner's scale; rng: none for the usual ones; tier: a college's athletes know the hammer too @returns {Tf}
 */
export function startsAs({ grp, type, ev, sex, lvl, rng = null, tier = 'hs', also = null }) {
  const q = grp === 'mul' ? allRound(toEv(lvl), sex) : toEv(lvl), tf = /** @type {Tf} */ (M.flatTf(q)), mod = also ? blend(modOf(grp, type), modOf(also, '')) : modOf(grp, type), two = new Set((also ? groupEvents(also, tier, sex) : []).flatMap((e) => tecOfEv(e))), own = new Set([ev, ...groupEvents(grp, tier, sex)].flatMap((e) => tecOfEv(e)));
  const n = (/** @type {number} */ sd) => rng?.normal(0, sd) ?? 0;
  for (const k of BODY4) setTf(tf, k, q + n(2.5) + (mod[k] ?? 0));
  for (const k of TECS) setTf(tf, k, own.has(k) ? q - 6 + n(3) + (mod[k] ?? 0) : q - (two.has(k) ? 14 : 36) + n(3));
  const a = { end: lvl - (type === 'mid' ? 3 : 16), spd: lvl, hil: 40, mud: 40, kck: 40, iq: 40, con: 40 }, off = toEv(lvl) - toEv(M.evLevel({ id: 'me', sex, a, tf }, ev));
  for (const k of [...BODY4, ...own]) setTf(tf, k, getTf(tf, k) + off);
  return tf;
}
/**
 * Make a new career (K.newCareer has run) one in another group.
 * @param {Career} c @param {{ grp: Grp, type: string, events: number[], also?: Grp | null }} o @returns {TCareer}
 */
export function begin(c, { grp, type, events, also = null }) {
  const ty = Object.hasOwn(TYPES[grp], type) ? type : Object.keys(TYPES[grp])[0], lvl = c.ath.a.end, rng = new RNG(c.seed + 77);
  const tf = startsAs({ grp, type: ty, ev: okEvents(grp, c, events, also)[0], sex: c.sex, lvl, rng, also });
  /** @type {any} */ (c.ath).tf = tf;
  c.log = [];
  // not a distance runner: the endurance is an ordinary athlete's
  c.ath.a.end = clamp(lvl - (ty === 'mid' ? 3 : 16), 15, 60); c.ath.a.hil = clamp(c.ath.a.hil - 12, 12, 60);
  return adopt(c, grp, ty, events, also);
}
/** @param {Career} c @param {Grp} grp @param {string} type @param {number[]} events @param {Grp | null} [also] @returns {TCareer} */
function adopt(c, grp, type, events, also = null) {
  const t = /** @type {TCareer} */ (c);
  t.grp = grp;
  t.tf = { type, ...(also ? { also } : {}), part: 'fall', events: okEvents(grp, c, events, also), plan: { preset: 'base', vol: 1, auto: true }, foes: [], prs: c.tf?.prs ?? {},
    ...(c.tf?.cash ? { cash: c.tf.cash } : {}), ...(c.tf?.pay != null ? { pay: c.tf.pay } : {}) };
  c.rivals = [];
  t.tf.foes = foesFor(t);
  startYear(t);
  return t;
}
/** The events someone may have, cut to what their level allows. @param {Grp} grp @param {Career} c @param {number[]} events @param {Grp | null} [also] */
function okEvents(grp, c, events, also = c.tf?.also ?? null) {
  const can = M.pickable(grp, c.tier, c.sex, c.state, also), own = groupEvents(grp, c.tier, c.sex, c.state);
  const list = [...new Set(events)].filter((e) => can.includes(e)).slice(0, M.MAX_EVENTS[c.tier]);
  if (list.includes(800) && !list.some((e) => own.includes(e))) return [400, ...list].slice(0, M.MAX_EVENTS[c.tier]);
  return list.some((e) => own.includes(e)) ? list : [own[0], ...list].slice(0, M.MAX_EVENTS[c.tier]);
}
/** @param {TCareer} c @param {number[]} events */
export function setEvents(c, events) { if (events.length) c.tf.events = okEvents(c.grp, c, events); return c.tf.events; }

/** The rivals: a few of about your level in your main event. @param {TCareer} c @param {Foe[]} [keep] @returns {Foe[]} */
function foesFor(c, keep = []) {
  const rng = new RNG(hashStr(`${c.seed}:foes:${c.tier}:${c.season}`)), ev = c.tf.events[0], mine = M.evLevel(meIn(c), ev);
  const base = Math.max(mine + 3, M.fieldLevel(c.tier, /** @type {any} */ ({ lvl: 0 })).mid), book = new NameBook([c.ath, .../** @type {any[]} */ (keep)]);
  const meet = /** @type {Meet} */ (/** @type {unknown} */ ({ key: 'tinvite', lvl: 0, pool: c.tier === 'college' ? 'region' : undefined })), teams = M.teamsAt(c, meet).filter((t) => t.id !== c.team.id);
  const out = [...keep];
  while (out.length < 4) {
    const e = M.entrant(rng, { sex: c.sex, level: clamp(base + rng.normal(0, 4), 15, 95), ev, tier: c.tier, book, team: rng.pick(teams), region: c.tier === 'hs' ? c.region : null });
    out.push({ ...e, id: `foe${c.season}-${out.length}`, pot: clamp(c.ath.pot + rng.range(-8, 4), 60, 97), age: c.ath.age, w: 0, l: 0 });
  }
  return out;
}

/** The start of a year: the fall. @param {TCareer} c */
export function startYear(c) {
  Object.assign(c, { part: 'track', wi: 0, phase: null, weekInjured: null, weekOut: null, qual: {}, portal: null });
  c.rivals = [];
  c.tf.at = `${c.tier}:${c.team.id}`;
  c.tf.part = 'fall'; c.tf.cur = null; c.tf.fall = null;
  c.tf.events = okEvents(c.grp, c, c.tf.events.map((e) => sameEvent(e, c)));
  c.track = /** @type {any} */ ({ ...(c.track ?? {}), prs: { ...(c.track?.prs ?? {}) }, events: c.track?.events ?? [], ievents: c.track?.ievents ?? [], season: 'outdoor' });
  c.sched = M.tfSchedule(c, 'fall');
  autoTf(c);
  K.note(c, `Season ${c.season} begins. ${K.classLabel(c)} at ${stop(c.team.name)}`, 'good');
  K.saveCareer(c);
}
/** The 300 hurdles of high school are the 400 hurdles of college. @param {number} ev @param {Career} c */
const sameEvent = (ev, c) => (ev === 301 && c.tier !== 'hs' ? 401 : ev);
/** @param {string} s */
const stop = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** A save read back: what's missing is filled in. @param {Career} c */
export function mend(c) {
  if (!isGrp(c.grp)) return false;
  const t = /** @type {any} */ (typeof c.tf === 'object' && c.tf ? c.tf : (c.tf = /** @type {any} */ ({})));
  const g = c.grp;
  if (!Object.hasOwn(TYPES[g], t.type)) t.type = Object.keys(TYPES[g])[0];
  if (t.also != null && (!isGrp(t.also) || t.also === g)) delete t.also;
  if (!['fall', 'indoor', 'outdoor'].includes(t.part)) t.part = 'fall';
  t.events = okEvents(g, c, Array.isArray(t.events) ? t.events.map(Number) : []);
  if (!t.plan || typeof t.plan !== 'object') t.plan = { preset: 'base', vol: 1, auto: true };
  t.plan.vol = clamp(Number(t.plan.vol) || 1, 0.3, 1.8);
  if (!t.prs || typeof t.prs !== 'object') t.prs = {};
  if (!Array.isArray(t.foes)) t.foes = [];
  myTf(c);
  c.part = 'track'; c.rivals = [];
  if (!t.foes.length) t.foes = foesFor(/** @type {TCareer} */ (c));
  if (!Array.isArray(c.sched) || !c.sched.length) { c.sched = M.tfSchedule(c, t.part); c.wi = 0; }
  c.wi = clamp(Math.floor(Number(c.wi) || 0), 0, c.sched.length);
  if (!K.current(c)) t.cur = null;
  return true;
}

// --- the week --------------------------------------------------------------------------------
/** The meet this week, if you can be in it: what you'd do there and, if nothing, why. @param {TCareer} c
 * @returns {{ meet: Meet, events: number[], why: 'injured' | 'dnq' | 'none' | null } | null} */
export function thisMeet(c) {
  const m = K.meetOf(K.current(c));
  if (!m) return null;
  let evs = M.meetEvents(c, m, c.tf.events, (e) => M.evLevel(meIn(c), e));
  if (!evs.length) return { meet: m, events: [], why: 'none' };
  if (m.needs) {
    const need = m.needs, list = need === 'tlist' || need === 'ilist';
    // (a multi has no First Round: the season's best gets it to the final meet)
    evs = evs.filter((e) => (list || (isMulti(e) && m.key === 'tncaa') ? onList(c, e, m) : !!c.qual[`${need}:${e}`]));
    if (!evs.length) return { meet: m, events: [], why: 'dnq' };
  }
  if (c.ath.injury > 0) return { meet: m, events: [], why: 'injured' };
  return { meet: m, events: evs, why: null };
}
/** What gets you onto a college list: the level of about the 48th in a half of the country, the 24th or the 16th in all of it. */
const LIST_LEVEL = /** @type {Record<string, number>} */ ({ tregional: 70, tncaa: 76, incaa: 77 });
/** The mark that gets you to a championship that goes by the season's best. @param {Career} c @param {number} ev @param {Meet} meet */
export const listMark = (c, ev, meet) => M.markAt(ev, c.sex, LIST_LEVEL[meet.key] ?? 70, c.tier);
/** @param {Career} c @param {number} ev @param {Meet} meet */
const onList = (c, ev, meet) => { const b = seasonBest(c, ev, { indoor: !!meet.indoor }); return b != null && !isBetter(ev, listMark(c, ev, meet), b); };

/** @param {Career} c @param {number} ev @param {{ s?: number, indoor?: boolean | null }} [o] @returns {number | null} */
export function seasonBest(c, ev, { s = c.season, indoor = null } = {}) {
  /** @type {number | null} */
  let best = null;
  for (const h of c.history) {
    if (h.s !== s || Number(h.event) !== ev || h.tier !== c.tier || (indoor != null && !!h.indoor !== indoor)) continue;
    const v = markOf(ev, /** @type {any} */ (h));
    if (v != null && !isWindy(/** @type {any} */ (h).wind) && isBetter(ev, v, best)) best = v;
  }
  return best;
}
/** Is there a championship this week or the next? @param {TCareer} c @param {number} [i] */
const champAt = (c, i = c.wi) => { const m = K.meetOf(c.sched[i]); return !!m?.champ && !(m.needs && !m.needs.endsWith('list') && !c.qual[m.needs]); };
/** The coach's plan for this week. @param {TCareer} c @returns {TfPlan} */
export function coachPlan(c) {
  const m = K.meetOf(K.current(c));
  const two = c.tf.also && !champAt(c) && c.wi % 3 === 2 ? c.tf.also : null; // (in two groups, every third week is the second one's)
  const p = coachTf({ g: two ?? c.grp, evs: c.tf.events, week: c.wi, weeks: c.tf.part === 'fall' ? 40 : c.sched.length, race: champAt(c) ? 'champ' : m && 'meet',
    soon: champAt(c, c.wi + 1) && !!K.meetOf(c.sched[c.wi + 1])?.needs, fatigue: c.ath.fatigue });
  return { ...p, tec: c.tf.plan.tec ?? null, ...(two ? { g: two } : {}) };
}
/** Follow the coach this week, if that's what you do. @param {TCareer} c */
export function autoTf(c) { if (c.tf.plan.auto) c.tf.plan = { ...coachPlan(c), auto: true }; }

/** @param {TCareer} c @returns {{ devMul: number, riskMul: number }} */
const mods = (c) => { const m = K.progMods(c); return { devMul: m.devMul ?? 1, riskMul: m.riskMul ?? 1 }; };
/** Whose week a plan is. @param {TCareer} c @param {TfPlan} [plan] */
export const weekOf = (c, plan = c.tf.plan) => (plan.g && plan.g === c.tf.also ? plan.g : c.grp);
/** @param {TCareer} c */
const asTrain = (c) => { myTf(c); const a = /** @type {import('./tfTrain.js').TfAthlete} */ (/** @type {unknown} */ (c.ath)); a.vols = c.tf.vols; return a; };
/** What the week's training would leave you with, for the page. @param {TCareer} c @param {TfPlan} [plan] */
export function projected(c, plan = c.tf.plan) {
  const a = structuredClone(asTrain(c)), r = trainTf(a, { g: weekOf(c, plan), of: c.grp, plan, evs: c.tf.events, rng: new RNG(1), mod: typeMod(c), riskMul: mods(c).riskMul, race: !!thisMeet(c)?.events.length });
  return { form: freshness(a), risk: r.risk };
}

/** One week of training. @param {TCareer} c @returns {{ lines: Line[], gains: TfMod, hurt: { what: string, weeks: number } | null }} */
export function trainWeekTf(c) {
  const rng = new RNG(c.seed + c.season * 131 + c.wi * 17 + ({ indoor: 5, fall: 3, outdoor: 0 }[c.tf.part])), a = asTrain(c), m = mods(c);
  const was = a.injury, r = trainTf(a, { g: weekOf(c), of: c.grp, plan: c.tf.plan, evs: c.tf.events, rng, mod: typeMod(c), ...m, race: !!thisMeet(c)?.events.length });
  if (!r.hurt && !was) endurance(c, 1);
  c.tf.vols = a.vols;
  c.peak = Math.max(c.peak ?? 0, Math.round(tfOvr(c)));
  /** @type {Line[]} */
  const lines = [];
  if (r.hurt) {
    c.tf.hurt = r.hurt;
    const t = `${HURT[r.hurt.what] ?? 'Sore'}. Out ${r.hurt.weeks} week${r.hurt.weeks > 1 ? 's' : ''}.`;
    lines.push({ t, k: 'bad' }); K.note(c, t, 'bad');
  } else if (was > 0 && a.injury === 0) { c.tf.hurt = null; lines.push({ t: 'Healthy again.', k: 'good' }); }
  for (const f of c.tf.foes) trainFoe(f, rng, c.grp);
  c.formHist.push({ s: c.season, w: K.current(c)?.week ?? 0, t: 1, ...(c.tf.part === 'indoor' ? { i: /** @type {const} */ (1) } : {}), fit: +a.fitness.toFixed(3), fat: +a.fatigue.toFixed(3), f: +freshness(a).toFixed(4) });
  c.formHist = c.formHist.slice(-16);
  return { lines, gains: r.gains, hurt: r.hurt };
}
/** An 800 runner's miles: the endurance goes up as far as talent lets it. @param {TCareer} c @param {number} weeks */
function endurance(c, weeks) {
  if (!c.tf.events.includes(800)) return;
  c.ath.a.end = clamp(c.ath.a.end + weeks * 0.35 * clamp((c.ath.pot - 4 - c.ath.a.end) / 25, 0, 1), 1, 99);
}
/** @type {Record<string, string>} */
export const HURT = { hamstring: 'Pulled a hamstring', groin: 'Strained your groin', shin: 'Shin splints', hip: 'Sore hip', ankle: 'Rolled an ankle', heel: 'Bruised heel',
  back: 'Back spasm', knee: 'Sore knee', elbow: 'Sore elbow' };
/** @param {Foe} f @param {RNG} rng @param {Grp} g */
function trainFoe(f, rng, g) {
  const top = topOf(f, 'vel', null, g) - 4;
  for (const k of [...BODY4, ...TECS]) { const v = getTf(f.tf, k); if (v < top) setTf(f.tf, k, v + 0.12 * clamp((top - v) / 20, 0, 1) * (0.6 + rng.next() * 0.8)); }
}

// --- a meet ----------------------------------------------------------------------------------
/** The meet begins: form for the day. @param {TCareer} c @returns {Cur} */
export function beginMeet(c) {
  const now = thisMeet(c);
  if (!now) throw new Error('no meet this week');
  const cur = c.tf.cur;
  if (cur?.s === c.season && cur.wi === c.wi && cur.key === now.meet.key) return cur;
  const rng = new RNG(c.seed + c.season * 977 + c.wi * 41 + hashStr(now.meet.key) % 1000);
  const con = c.ath.a.con ?? 50, day = rng.normal(0, 0.009 - con * 0.00005) + freshness(c.ath) * 0.5 + (c.ath.morale - 0.6) * 0.01;
  c.tf.cur = { s: c.season, wi: c.wi, key: now.meet.key, events: now.events, done: {}, form: clamp(day, -0.03, 0.025) };
  return c.tf.cur;
}
/** @param {TCareer} c */
export function nextEvent(c) { const cur = c.tf.cur; return cur?.events.find((e) => !cur.done[e]) ?? null; }
/** The rivals in an event at this meet. @param {TCareer} c @param {Meet} meet @param {number} ev */
function foesAt(c, meet, ev) {
  if (!sameAs(c.tf.events[0], ev)) return [];
  const n = meet.champ || meet.big ? 4 : 2, off = hashStr(meet.key) % 4;
  return c.tf.foes.map((f, i) => ({ f, i })).filter(({ i }) => (i + off) % 4 < n).map(({ f }) => f);
}
/** An event and what it is indoors. @param {number} a @param {number} b */
const sameAs = (a, b) => a === b || tecOfEv(a).join() === tecOfEv(b).join();

/** Everything a played event needs: who is in it, you with today's form. @param {TCareer} c @param {number} ev */
export function eventSetup(c, ev) {
  const meet = K.meetNow(c), cur = beginMeet(c), foes = foesAt(c, meet, ev);
  const me = meIn(c), day = cur.form - 0.004 * Object.keys(cur.done).length;
  // (played, it's you as you are today: the same day the worked-out one has)
  return { meet, ev, me: { ...me, tf: M.shifted(me, ev, day) }, ath: c.ath, team: c.team, career: c, state: M.stateOf(c, meet), seed: hashStr(`${c.seed}:${c.season}:${c.wi}:${meet.key}:${ev}:p`), day: cur.form, others: M.fieldFor(c, meet, ev, foes), indoor: !!meet.indoor, divKey: K.divFor(c.tier, c.sex) };
}
/** Do an event: worked out at once, or with the mark you made (`given`). @param {TCareer} c @param {number} ev @param {import('./tfMeets.js').Given | null} [given] */
export function doEvent(c, ev, given = null) {
  const s = eventSetup(c, ev), res = M.runEvent(c, s.meet, ev, { me: meIn(c), day: s.day - 0.004 * Object.keys(c.tf.cur?.done ?? {}).length, others: s.others, given });
  return { res, lines: record(c, s.meet, res) };
}
/** @param {TCareer} c @param {Meet} meet @param {import('./tfMeets.js').EvResult} res @returns {Line[]} */
function record(c, meet, res) {
  const { ev, rows, who } = res, mine = rows.find((r) => who[r.i]?.id === 'me'), cur = beginMeet(c);
  /** @type {Line[]} */
  const lines = [], v = markOf(ev, mine ?? null), win = markOf(ev, rows[0]);
  const row = /** @type {any} */ ({ s: c.season, tier: c.tier, year: c.year, week: K.current(c)?.week ?? 0, meet: meet.name, key: meet.key, course: meet.course,
    venue: meet.venue?.name ?? '', track: true, ...(meet.indoor ? { indoor: true } : {}), event: ev, dist: Math.round(evMeters(ev)), of: rows.length,
    place: mine?.place ?? null, win, teamPlace: null, teams: 0, ...(v != null ? asMark(ev, v) : {}), ...(mine?.wind != null ? { wind: mine.wind } : {}) });
  if (v == null) lines.push({ t: isField(ev) ? 'No mark.' : 'Did not finish.', k: 'bad' });
  else {
    const old = c.tf.prs[ev], b4 = markOf(ev, old ?? null), text = markText(ev, v, { tier: c.tier });
    lines.push({ t: `${ordinal(mine?.place ?? 0)} of ${rows.length} in the ${eventIn(ev)}, ${text}.`, k: (mine?.place ?? 9) <= 3 ? 'good' : '' });
    if (isWindy(mine?.wind)) lines.push({ t: 'Too much wind for a PR.' });
    else if (isBetter(ev, v, b4)) {
      setPr(c, ev, v, meet); row.pr = true;
      if (b4 != null) lines.push({ t: `PR. It was ${markText(ev, b4, { tier: c.tier })}.`, k: 'good' });
    }
  }
  lines.push(...rivalLines(c, res));
  c.history.push(row);
  cur.done[ev] = { place: row.place, of: rows.length, ...(v != null ? asMark(ev, v) : {}), pr: !!row.pr, ...(row.wind != null ? { wind: row.wind } : {}) };
  c.ath.fatigue = clamp(c.ath.fatigue + (isMulti(ev) ? 0.25 : 0.05), 0, 1.6);
  let mood = row.pr ? 0.05 : 0;
  if (row.place && row.place <= 3) mood += 0.04; else if (row.place && row.place > rows.length * 0.7) mood -= 0.03;
  if (row.place) c.ath.morale = clamp(c.ath.morale + mood, 0.1, 1);
  trophy(c, meet, ev, row.place);
  K.note(c, `${meet.name}, ${eventName(ev)}: ${row.place ? `${ordinal(row.place)} of ${row.of}, ${markText(ev, v, { tier: c.tier })}${row.pr ? ' (PR)' : ''}` : 'no mark'}.`, row.pr || (row.place ?? 9) <= 3 ? 'good' : '');
  return lines;
}
/** @param {TCareer} c @param {number} ev @param {number} v @param {Meet} meet */
function setPr(c, ev, v, meet) {
  const pr = /** @type {any} */ ({ ...asMark(ev, v), s: c.season, tier: c.tier, year: c.year, meet: meet.name, venue: meet.venue?.name ?? '' });
  c.tf.prs[ev] = pr;
  if (c.track) c.track.prs[ev] = pr; // (where the record book and the past careers look)
}
/** @param {TCareer} c @param {import('./tfMeets.js').EvResult} res @returns {Line[]} */
function rivalLines(c, { rows, who }) {
  const me = rows.find((r) => who[r.i]?.id === 'me')?.place;
  if (!me) return [];
  /** @type {Line[]} */
  const out = [];
  for (const f of c.tf.foes) {
    const p = rows.find((r) => who[r.i]?.id === f.id)?.place;
    if (!p) continue;
    if (me < p) f.w++; else f.l++;
    if (Math.abs(me - p) <= 2 && !out.length) out.push({ t: `${me < p ? 'You beat' : 'You lost to'} ${f.first} ${f.last}. ${f.w}–${f.l} against them.`, k: me < p ? 'good' : '' });
  }
  return out;
}
/** @param {Career} c @param {Meet} meet */
const champName = (c, meet) => { const p = meet.champ === 'NCAA' ? K.program(c) : null; return p ? divName('NCAA ', divOf(p)).trim() : meet.champ; };
/** @param {TCareer} c @param {Meet} meet @param {number} ev @param {number | null} place */
function trophy(c, meet, ev, place) {
  if (!place) return;
  const base = { s: c.season, tier: c.tier, track: true, title: meet.name }, ind = meet.indoor ? 'indoor ' : '';
  if (meet.champ && place <= 3) c.trophies.push({ ...base, place, label: place === 1 ? `${champName(c, meet)} champion, ${ind}${eventIn(ev)}` : `${ordinal(place)} in the ${eventIn(ev)}, ${meet.name}` });
  else if ((meet.key === 'tncaa' || meet.key === 'incaa') && place <= 8) c.trophies.push({ ...base, place: 4, label: `All-American, ${eventName(ev)}` });
}

/** how many go on from each meet, where the runners' calendar doesn't say it for these events */
const THROUGH = /** @type {Record<string, number>} */ ({ tregional: 12, tusa: 3, iusa: 2 });
/** The end of a meet: who goes on, the team's score, the money. @param {TCareer} c @returns {Line[]} */
export function finishMeet(c) {
  const meet = K.meetNow(c), now = thisMeet(c), cur = beginMeet(c);
  /** @type {Line[]} */
  const lines = [];
  if (!cur.events.length && now?.why) {
    const WHY = { injured: `You missed the ${meet.name}, injured.`, dnq: `You didn't qualify for the ${meet.name}.`, none: `The ${meet.name} had none of your events.` };
    lines.push({ t: WHY[now.why] });
  }
  const next = c.sched.map((e) => K.meetOf(e)).find((m) => m?.needs === meet.key);
  if (meet.qualify && cur.events.length) {
    let any = false;
    for (const ev of cur.events) {
      const d = cur.done[ev], q = meet.qualify.top, top = THROUGH[meet.key] ?? (typeof q === 'number' ? q : 4), v = markOf(ev, d ?? null);
      const ok = !!d?.place && (d.place <= top || (c.tier === 'hs' && meet.key.endsWith('state') && v != null && M.levelOf(ev, c.sex, v, c.tier) >= 64));
      c.qual[`${meet.key}:${ev}`] = ok; any ||= ok;
      if (!d?.place) continue;
      if (next) lines.push({ t: ok ? `Through to the ${next.name} in the ${eventIn(ev)}.` : `The first ${top} went through in the ${eventIn(ev)}.`, k: ok ? 'good' : '' });
      if (ok && meet.key === 'tusa') { c.trophies.push({ s: c.season, tier: c.tier, track: true, title: meet.name, place: 1, label: `US team, ${eventIn(ev)}` }); lines.push({ t: `You made the US team in the ${eventIn(ev)}.`, k: 'good' }); }
    }
    c.qual[meet.key] = any;
  }
  lines.push(...listLines(c, meet), ...money(c, meet, cur), ...teamScore(c, meet, cur));
  const best = Object.entries(cur.done).filter(([, d]) => d?.place).sort(([, a], [, b]) => Number(a?.place) - Number(b?.place))[0];
  const row = best ? c.history.filter((h) => h.s === c.season && h.key === meet.key && Number(h.event) === Number(best[0])).pop() : null;
  c.results[`${c.season}:${meet.key}`] = /** @type {any} */ (row ? { ...row, events: Object.entries(cur.done).map(([ev, d]) => ({ ev: Number(ev), ...d })) }
    : { s: c.season, tier: c.tier, year: c.year, week: K.current(c)?.week ?? 0, meet: meet.name, key: meet.key, track: true, place: null, why: now?.why ?? 'injured', events: [] });
  c.tf.cur = null;
  return lines;
}
/** Getting onto the list, said once. @param {TCareer} c @param {Meet} meet @returns {Line[]} */
function listLines(c, meet) {
  if (c.tier !== 'college' || !meet) return [];
  const to = c.sched.slice(c.wi + 1).map((e) => K.meetOf(e)).find((m) => m?.needs === 'tlist' || m?.needs === 'ilist');
  if (!to) return [];
  /** @type {Line[]} */
  const out = [];
  for (const ev of M.meetEvents(c, to, c.tf.events, () => 0)) {
    const k = `list:${to.key}:${ev}`;
    if (!c.qual[k] && onList(c, ev, to)) { c.qual[k] = true; out.push({ t: `Your ${eventName(ev)} is good enough for the ${to.name}.`, k: 'good' }); }
  }
  return out;
}

/** the Diamond League's prize money by place, and the final's */
const PURSE = [10000, 6000, 3500, 2000, 1250, 1000, 750, 500], PURSE_FINAL = [30000, 12000, 7000, 4000, 2500, 2000, 1500, 1000];
/** the world championships' @see worldathletics.org */
const PURSE_WORLD = [70000, 35000, 22000, 16000, 11000, 7000, 6000, 5000];
const DL = ['tpre', 'tbislett', 'tnyc', 'tmonaco'];
/** @param {TCareer} c @param {Meet} meet @param {Cur} cur @returns {Line[]} */
function money(c, meet, cur) {
  if (c.tier !== 'pro') return [];
  /** @type {number[]} */
  let P = [];
  if (meet.key === 'tzurich') P = PURSE_FINAL; else if (meet.key === 'tworld' && meet.champ !== 'Olympic') P = PURSE_WORLD; else if (DL.includes(meet.key)) P = PURSE;
  const won = Object.values(cur.done).reduce((s, d) => s + (d?.place ? P[d.place - 1] ?? 0 : 0), 0);
  if (!won) return [];
  c.tf.cash = (c.tf.cash ?? 0) + won;
  return [{ t: `Prize money, $${won.toLocaleString('en-US')}.`, k: 'good' }];
}

/** A championship scored from every event: the college conference and national meets, and State. @param {TCareer} c @param {Meet} meet @param {Cur} cur @returns {Line[]} */
function teamScore(c, meet, cur) {
  const r = teamAt(c, meet, Object.values(cur.done).map((d) => d?.place ?? 99), c.grp);
  if (!r) return [];
  c.tf.team = { s: c.season, key: meet.key, meet: meet.name, rows: r.rows.slice(0, 12) };
  return [r.line];
}
/**
 * How the team did, with your own places in it, and the title if they won. A distance runner's meets have it too (track.js), from the
 * season `c.allEv` on: a career saved before there were other events starts with its next one.
 * @param {Career} c @param {Meet} meet @param {number[]} places yours, event by event @param {import('./tfGroups.js').AnyGrp} g
 */
export function teamAt(c, meet, places, g) {
  if (c.tier === 'pro' || !TEAM_MEETS.includes(meet.key)) return null;
  const { teams } = teamMeet({ tier: c.tier, sex: c.sex, indoor: !!meet.indoor, state: M.stateOf(c, meet), teams: teamsIn(c, meet), seed: hashStr(`${c.seed}:${c.season}:${meet.key}`), divKey: K.divFor(c.tier, c.sex), myTeam: c.team.id });
  // (your own places are the ones you made: they are added to what the rest of the team did)
  const mine = teams.find((t) => t.id === c.team.id), pts = places.reduce((s, p) => s + (PTS.at(p - 1) ?? 0), 0);
  if (!mine) return null;
  mine.pts += pts; mine.by[g] = (mine.by[g] ?? 0) + pts;
  ranked(teams);
  if (mine.place === 1) {
    c.trophies.push({ s: c.season, tier: c.tier, track: true, team: true, title: meet.name, place: 1, label: `${champName(c, meet)} team champion${meet.indoor ? ', indoors' : ''}` });
    K.note(c, `${c.team.name} won the ${meet.name}.`, 'good');
  }
  /** @type {Line} */
  const line = { t: `${c.team.name}: ${ordinal(mine.place)} of ${teams.length}, ${mine.pts} points${pts ? `, ${pts} of them yours` : ''}.`, k: mine.place <= 3 ? 'good' : '' };
  return { rows: teams, line };
}
/** The teams at a championship and how good each is. @param {Career} c @param {Meet} meet @returns {import('./tfTeam.js').TeamIn[]} */
export function teamsIn(c, meet) {
  const G = /** @type {const} */ (['dist', 'spr', 'jmp', 'thr', 'mul']);
  /** @param {(g: import('./tfGroups.js').AnyGrp) => number} f */
  const levels = (f) => /** @type {Record<import('./tfGroups.js').AnyGrp, number>} */ (Object.fromEntries(G.map((g) => [g, f(g)])));
  if (c.tier === 'college') {
    const has = seasonHas(c), p = asIn(K.program(c), has), all = programsIn(c.sex, divOf(p), has), conf = p && meet.key.endsWith('conf') ? confIn(p, c.sex, has) : null; // (a season under way when more colleges came keeps its teams)
    return all.filter((x) => (conf ? conf.includes(x.id) : true)).map((x) => ({ team: { id: x.id, name: x.name, short: x.short, colors: x.colors }, level: levels((g) => M.strengthLevel(M.groupStrength(x, g, c.sex))) }));
  }
  const teams = M.teamsAt(c, meet).slice(0, 40), has = teams.some((t) => t.id === c.team.id) ? teams : [c.team, ...teams];
  return has.map((team) => ({ team, level: levels((g) => 47 + (hashStr(`${team.id}:${g}`) % 1000) / 1000 * 14) }));
}

// --- on to the next week, part and year ------------------------------------------------------
/** @param {TCareer} c @returns {'ok' | 'part-end'} */
export function nextWeek(c) {
  const e = K.current(c), meet = K.meetOf(e);
  c.news = c.tier === 'hs' && c.tf.part !== 'fall' ? R.recruitWeek(c, meet ? c.results[`${c.season}:${meet.key}`] ?? null : null) : [];
  c.wi++; c.weeks = (c.weeks ?? 0) + 1;
  if (c.wi >= c.sched.length) { K.saveCareer(c); return 'part-end'; }
  autoTf(c);
  K.saveCareer(c);
  return 'ok';
}
/** What comes after this part of the year. @param {TCareer} c @returns {TfPart | 'year-end'} */
export function nextPart(c) {
  if (c.tf.part === 'fall') return M.hasWinter(c) ? 'indoor' : 'outdoor';
  return c.tf.part === 'indoor' ? 'outdoor' : 'year-end';
}
/** @param {TCareer} c */
export function startPart(c) {
  const p = nextPart(c);
  if (p === 'year-end' || p === 'fall') return false;
  c.tf.part = p; c.wi = 0; c.qual = {}; c.tf.cur = null;
  if (c.track) c.track.season = p;
  c.sched = M.tfSchedule(c, p);
  c.ath.fatigue = Math.min(c.ath.fatigue, 0.3);
  autoTf(c);
  K.note(c, p === 'indoor' ? 'Indoor season.' : 'Outdoor season.', '');
  K.saveCareer(c);
  return true;
}

/** A high school fall: another sport, the weight room or cross country. @param {TCareer} c @param {string} k @returns {Line[]} */
export function playFall(c, k) {
  const id = fallsFor(c.grp, c.sex).includes(k) ? k : fallsFor(c.grp, c.sex)[0], F = FALLS[id], rng = new RNG(c.seed + c.season * 313 + 9), a = asTrain(c), mod = typeMod(c);
  /** @type {TfMod} */
  const got = {};
  for (const [key, d] of /** @type {[keyof TfMod, number][]} */ (Object.entries(F.gain))) {
    const now = getTf(a.tf, key), x = d * clamp((topOf(a, key, mod, c.grp) - now) / 22, 0.1, 1.2) * (0.8 + rng.next() * 0.4);
    setTf(a.tf, key, now + x); got[key] = x;
  }
  if (F.end) c.ath.a.end = clamp(c.ath.a.end + F.end * clamp((c.ath.pot - 10 - c.ath.a.end) / 30, 0, 1), 1, 99);
  c.tf.fall = id;
  a.fitness = F.fit; a.fatigue = 0.25; c.tf.vols = [0.8, 0.8, 0.8];
  /** @type {Line[]} */
  const lines = [{ t: `${F.label}: ${gainText(got)}.`, k: 'good' }];
  if (rng.chance(F.risk)) {
    const w = rng.int(3, 7);
    a.injury = Math.max(0, w - 4);
    lines.push({ t: `You hurt your ${rng.pick(['knee', 'ankle', 'shoulder'])} and missed ${w} weeks.`, k: 'bad' });
    a.fitness -= 0.12;
  }
  K.note(c, `Fall: ${F.label.toLowerCase()}.`, '');
  c.wi = c.sched.length;
  K.saveCareer(c);
  return lines;
}
/** A block of the fall, four weeks of one plan, with a test day at the end. @param {TCareer} c @returns {{ lines: Line[], tests: { label: string, v: string, was: string | null }[] }} */
export function fallBlock(c) {
  /** @type {TfMod} */
  const got = {};
  /** @type {Line[]} */
  const lines = [], rng = new RNG(c.seed + c.season * 557 + c.wi * 29), a = asTrain(c), m = mods(c);
  for (let w = 0; w < 4; w++) {
    const r = trainTf(a, { g: weekOf(c), of: c.grp, plan: w === 3 ? { ...c.tf.plan, vol: c.tf.plan.vol * 0.75 } : c.tf.plan, evs: c.tf.events, rng, mod: typeMod(c), ...m });
    for (const [k, v] of /** @type {[keyof TfMod, number][]} */ (Object.entries(r.gains))) got[k] = (got[k] ?? 0) + v;
    if (r.hurt) { c.tf.hurt = r.hurt; lines.push({ t: `${HURT[r.hurt.what] ?? 'Sore'}. Out ${r.hurt.weeks} week${r.hurt.weeks > 1 ? 's' : ''}.`, k: 'bad' }); } else endurance(c, 1);
  }
  c.tf.vols = a.vols;
  const now = testDay(c), was = c.tf.tests?.at(-1) ?? null;
  c.tf.tests = [...(c.tf.tests ?? []), now].slice(-4);
  lines.unshift({ t: `${presetOf(weekOf(c), c.tf.plan.preset).label}: ${gainText(got)}.`, k: 'good' });
  c.wi++;
  autoTf(c);
  K.saveCareer(c);
  return { lines, tests: TESTS[c.grp].map((k) => ({ label: TEST_LABEL[k], v: testText(k, now[k]), was: was ? testText(k, was[k]) : null })) };
}
/** @type {Record<Grp, string[]>} */
const TESTS = { spr: ['fly', 'clean', 'broad'], jmp: ['fly', 'broad', 'clean'], thr: ['back', 'clean', 'broad'], mul: ['fly', 'back', 'broad'] };
/** @type {Record<string, string>} */
const TEST_LABEL = { fly: '30 m fly', clean: 'Power clean', broad: 'Standing long jump', back: 'Overhead shot throw' };
/** @param {TCareer} c @returns {Record<string, number>} */
function testDay(c) {
  const tf = myTf(c), f = c.sex === 'F';
  return { fly: (3.62 - tf.vel * 0.0102) * (f ? 1.11 : 1), clean: (95 + tf.pow * 2.5) * (f ? 0.66 : 1), broad: (1.95 + (tf.spr * 0.6 + tf.pow * 0.4) * 0.0145) * (f ? 0.84 : 1), back: (8.5 + (tf.pow * 0.7 + tf.spr * 0.3) * 0.125) * (f ? 0.92 : 1) };
}
/** @param {string} k @param {number} v */
const testText = (k, v) => { if (k === 'fly') return v.toFixed(2); return k === 'clean' ? `${Math.round(v / 5) * 5} lb` : `${v.toFixed(2)} m`; };
/** @param {TfMod} got */
export function gainText(got) {
  const L = /** @type {[keyof TfMod, number][]} */ (Object.entries(got)).filter(([, v]) => v >= 0.05).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return L.length ? L.map(([k, v]) => `${LABEL[k].toLowerCase()} +${v.toFixed(1)}`).join(', ') : 'nothing gained';
}

/**
 * The end of the year: everyone a year older, and what comes next. The same decisions wait as in a distance career.
 * @param {TCareer} c @returns {import('./career.js').Phase | 'next'}
 */
export function endYear(c) {
  if (c.phase) return c.phase;
  const rng = new RNG(c.seed + c.season * 7919), a = asTrain(c);
  growTf(a, rng, typeMod(c), c.grp); // (before the runners' own growth, which makes them a year older)
  offseasonGrowth(c.ath, rng, true);
  c.ath.injury = 0; c.tf.hurt = null; c.tf.vols = [0.8, 0.8, 0.8];
  for (const f of c.tf.foes) { growTf(/** @type {any} */ ({ ...f, fitness: 0, fatigue: 0, injury: 0, morale: 0 }), rng, null, c.grp); f.age++; }
  c.news = [];
  if (c.tier === 'pro') c.news.push(...newDeal(c));
  if (c.tier === 'hs' && c.year === 3) c.news.push(...R.earlyOffers(c));
  if (c.tier === 'hs' && c.year >= 4) { c.news.push(...R.signingDay(c)); return (c.phase = 'recruit'); }
  if (c.tier === 'college') {
    c.colSeasons = (c.colSeasons ?? c.year - 1) + 1;
    if (c.colSeasons >= 4) return (c.phase = 'pro-decision');
  }
  if (c.tier === 'pro' && (c.ath.age >= 38 || c.last === c.season)) return (c.phase = 'retire');
  c.year++; c.season++;
  if (c.tier === 'college') {
    if (!K.mustMove(c)) return (c.phase = 'offseason');
    c.portal = { offers: R.moveOn(c), back: 'none', spot: 0 }; // (two years at a junior college, then a four-year school)
    return (c.phase = 'portal');
  }
  c.tf.foes = foesFor(c, c.tf.foes.slice(0, 3));
  startYear(c);
  return 'next';
}
/** career.js has just put you somewhere new (a college, another college, a club): your season there. @param {Career} c */
export function arrived(c) {
  if (!isTf(c)) return false;
  const stayed = c.tf.at === `${c.tier}:${c.team.id}`;
  c.mates = [];
  c.tf.foes = foesFor(c, stayed ? c.tf.foes.slice(0, 3) : []);
  if (c.tier === 'pro' && c.tf.pay == null) c.tf.pay = payFor(c);
  startYear(c);
  return true;
}

// --- another group ---------------------------------------------------------------------------
/** The groups you can move to, and what each would be like: how good you'd be at its best event today. @param {Career} c */
export function moves(c) {
  const from = c.grp ?? 'dist';
  /** @type {{ g: import('./tfGroups.js').AnyGrp, ev: number, level: number, mark: number | null }[]} */
  const out = [];
  for (const g of /** @type {Grp[]} */ (['spr', 'jmp', 'thr', 'mul'])) {
    if (g === from) continue;
    const best = groupEvents(g, c.tier, c.sex, c.state).map((ev) => ({ ev, level: M.evLevel(meIn(c), ev) })).sort((a, b) => b.level - a.level)[0];
    out.push({ g, ...best, mark: normalMark(/** @type {any} */ (meIn(c)), best.ev, { divKey: K.divFor(c.tier, c.sex), state: c.tier === 'hs' ? c.state : null }) });
  }
  if (from !== 'dist') out.push({ g: 'dist', ev: 800, level: Math.round(c.ath.a.end), mark: null });
  return out;
}
/** In college and after, a coach has to want you in the new events: about what a walk-on there does. @param {Career} c @param {{ g: string, level: number }} m */
export const wanted = (c, m) => c.tier === 'hs' || m.g === 'dist' || m.level >= (c.tier === 'pro' ? 72 : 50);
/** When a change can be made: before the fall's work, or in the summer. @param {Career} c */
export const canMove = (c) => !c.mp && !c.coached && (isTf(c) ? (c.tf.part === 'fall' && c.wi === 0) || c.phase === 'offseason' : c.part === 'xc' && c.wi === 0 && !c.phase);
/** @param {Career} c @param {import('./tfGroups.js').AnyGrp} g @param {number[]} [events] */
export function moveTo(c, g, events = []) {
  if (!canMove(c) || (c.grp ?? 'dist') === g) return false;
  const was = GROUPS[c.grp ?? 'dist'].label.toLowerCase();
  if (g === 'dist') {
    delete c.grp;
    delete c.tf;
    c.phase = null;
    K.restart(c);
  } else {
    myTf(c);
    adopt(c, g, bestType(c, g), events.length ? events : [moves(c).find((m) => m.g === g)?.ev ?? groupEvents(g, c.tier, c.sex, c.state)[0]]);
  }
  K.note(c, `You moved from the ${was} to the ${GROUPS[g].label.toLowerCase()}.`, '');
  K.saveCareer(c);
  return true;
}
/** Take up a second group beside your own, or drop it (null): in the fall, like a move. @param {TCareer} c @param {Grp | null} g */
export function setAlso(c, g) {
  if (!canMove(c) || g === c.grp || (c.tf.also ?? null) === g) return false;
  const was = c.tf.also;
  if (g) c.tf.also = g; else delete c.tf.also;
  if (was && !g) c.tf.events = okEvents(c.grp, c, c.tf.events.filter((e) => !groupEvents(was, c.tier, c.sex, c.state).includes(e)));
  if (g) { const ev = moves(c).find((m) => m.g === g)?.ev; if (ev != null) c.tf.events = okEvents(c.grp, c, [...c.tf.events.slice(0, M.MAX_EVENTS[c.tier] - 1), ev]); }
  autoTf(c);
  K.note(c, g ? `You do the ${GROUPS[g].label.toLowerCase()} too now.` : `Only the ${GROUPS[c.grp].label.toLowerCase()} now.`, '');
  K.saveCareer(c);
  return true;
}
/** What the coach says of an event for you: about what you'd do in it today, and whether it's one for you. @param {TCareer} c @param {number} ev */
export function coachWord(c, ev) {
  const me = levelNow(c), at = M.evLevel(meIn(c), ev), v = normalMark(/** @type {any} */ (meIn(c)), ev, { divKey: K.divFor(c.tier, c.sex), state: c.tier === 'hs' ? c.state : null });
  let t = "You'd be starting from nothing.";
  if (at >= me - 3) t = 'It suits you.'; else if (at >= me - 9) t = 'Give it a season.'; else if (at >= me - 18) t = 'It takes a year or two to learn.';
  return `About ${markText(ev, v, { tier: c.tier })} today. ${t}`;
}
/** An event the coach would have you try: the best of those you don't do, if you'd be good at it. @param {TCareer} c @returns {number | null} */
export function coachPick(c) {
  if (c.tf.events.length >= M.MAX_EVENTS[c.tier] || c.tf.events.some(isMulti)) return null;
  const me = levelNow(c), L = M.pickable(c.grp, c.tier, c.sex, c.state, c.tf.also).filter((e) => !c.tf.events.includes(e) && !isMulti(e)).map((e) => ({ e, v: M.evLevel(meIn(c), e) })).sort((a, b) => b.v - a.v)[0];
  return L && L.v >= me - 5 ? L.e : null;
}
/** The type of athlete you'd be in a group: the one your ratings are nearest. @param {Career} c @param {Grp} g */
export function bestType(c, g) {
  const tf = myTf(c), avg = BODY4.reduce((s, k) => s + tf[k], 0) / 4;
  const fit = (/** @type {TfMod} */ mod) => BODY4.reduce((s, k) => s + (mod[k] ?? 0) * (tf[k] - avg), 0);
  return Object.entries(TYPES[g]).sort((a, b) => fit(b[1].mod) - fit(a[1].mod))[0][0];
}

// --- what others see -------------------------------------------------------------------------
/** The number on the card: how good you are at your main event. @param {Career} c */
export const tfOvr = (c) => (isTf(c) ? toEv(levelNow(c)) : 0);
/** The same on a runner's scale, as teams and fields are. @param {TCareer} c */
const levelNow = (c) => M.evLevel(meIn(c), c.tf.events[0]);
/** What a coach or a club makes of you: your best mark at this level, places at the big meets, and a little for doing more than one thing well. @param {Career} c */
export function tfScore(c) {
  if (!isTf(c)) return 0;
  const L = Object.entries(c.tf.prs).filter(([, p]) => p && (p.tier === c.tier || c.tier === 'pro')).map(([ev, p]) => M.levelOf(Number(ev), c.sex, markOf(Number(ev), p ?? null), p?.tier)).sort((a, b) => b - a);
  const best = L[0] ?? levelNow(c) - 6, more = Math.min(3, L.slice(1).filter((x) => x > best - 7).length);
  let pts = 0;
  for (const h of c.history) {
    if (h.tier !== c.tier || !h.place || !h.track || h.s < c.season - 1) continue;
    const w = /** @type {Record<string, number>} */ ({ tnats: 5, inbni: 4, tstate: 3, istate: 2.5, tarcadia: 1.5, trelays: 1, tncaa: 6, incaa: 5, tregional: 1.5, tconf: 1.5, iconf: 1, tworld: 8, tusa: 5 })[h.key] ?? 0;
    pts += w * clamp((9 - h.place) / 8, 0, 1);
  }
  return Math.round(best + more + Math.min(10, pts) + (c.tier === 'hs' ? 4 : 0));
}
/** How many a college has in a group. @type {Record<Grp, number>} */
const SPOTS = { spr: 12, jmp: 6, thr: 7, mul: 3 };
/** Where you'd be among a college's own in your group, best first. @param {Career} c @param {import('./programs.js').Program} p */
export function groupSpot(c, p) {
  if (!isTf(c)) return { spot: 1, of: 1 };
  const n = SPOTS[c.grp], top = M.strengthLevel(M.groupStrength(p, c.grp, c.sex)), me = levelNow(c);
  return { spot: 1 + Array.from({ length: n }, (_, i) => top - i * 24 / n).filter((x) => x > me).length, of: n + 1 };
}
/** The best few keep their scholarship if they come back from the portal. @param {Career} c */
export const safeSpot = (c) => (isTf(c) ? Math.ceil(SPOTS[c.grp] / 3) : 5);
/** @param {Career} c */
export const groupWord = (c) => GROUPS[c.grp ?? 'dist'].label.toLowerCase();
/** The groups someone is in: "Jumps and sprints". @param {TCareer} c */
export const groupsText = (c) => `${GROUPS[c.grp].label}${c.tf.also ? ` and ${GROUPS[c.tf.also].label.toLowerCase()}` : ''}`;
/** What a college's card says of your group: how it ranks in its division. @param {Career} c @param {import('./programs.js').Program} p */
export function groupCard(c, p) {
  if (!isTf(c)) return null;
  const g = c.grp, all = programsFor(c.sex, divOf(p)), my = M.groupStrength(p, g, c.sex), rank = 1 + all.filter((x) => M.groupStrength(x, g, c.sex) > my).length;
  return { rank, of: all.length, line: `${GROUPS[g].label}, ${ordinal(rank)} of ${all.length}`, short: `${groupWord(c)} ${ordinal(rank)}` };
}

/** A contract by how good you are: below the score, dollars a year. @type {[number, number][]} */
const PAY = [[82, 12000], [88, 30000], [94, 65000]];
/** A shoe company's yearly pay for someone this good: most field eventers and hurdlers get less than sprinters and milers. @param {TCareer} c */
export function payFor(c) {
  const s = tfScore(c), k = { spr: 1, jmp: 0.75, mul: 0.75, thr: 0.65 }[c.grp];
  if (s < 76) return 0;
  return Math.round((PAY.find(([to]) => s < to)?.[1] ?? 120000) * k / 1000) * 1000;
}
/** @param {TCareer} c @returns {string[]} */
function newDeal(c) {
  const was = c.tf.pay ?? 0;
  c.tf.cash = (c.tf.cash ?? 0) + was;
  c.tf.pay = payFor(c);
  const usd = `$${c.tf.pay.toLocaleString('en-US')}`;
  if (c.tf.pay === was) return was ? [`Your contract stays at ${usd} a year.`] : ['Still no contract.'];
  if (!c.tf.pay) return ['Your sponsor didn\'t renew.'];
  return [was ? `Your new contract is ${usd} a year.` : `You signed a contract, ${usd} a year.`];
}
