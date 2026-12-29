// The meets of a year in the sprints, jumps, throws or multis: the runners' own indoor and outdoor calendars
// (indoor.js, track.js), the events someone can enter at each, who else is in them, and how good a mark is.

import { RNG, clamp, hashStr } from '../util.js';
import { makeAthlete } from '../sim/athlete.js';
import { normalMark, eventLevel } from '../sim/eventRatings.js';
import { programOf } from '../data/eventRules.js';
import { quickEvent } from '../sim/meetEvent.js';
import { HJ, PV, LJ, TJ, SP, DT, HT, WT, JT, HEP, DEC, PEN, HEPI, H55, H60, H100, H110, H300, H400, isMulti, isField, biggerWins, groupOf } from '../data/events.js';
import { isBetter } from '../data/marks.js';
import { NameBook } from '../sim/naming.js';
import { indoorSchedule, hasIndoor } from './indoor.js';
import { trackSchedule, ncaaRegion } from './track.js';
import { BASE_LEVEL, teamPool } from './fields.js';
import { stateTeams } from './homeState.js';
import { PROGRAMS, programsFor, confMembers, divOf, prestigeOf } from './programs.js';
import { BODY4, TECS, groupEvents, toEv, fromEv, allRound } from './tfGroups.js';
import * as K from './career.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./career.js').Tier} Tier */
/** @typedef {import('./career.js').Sex} Sex */
/** @typedef {import('./career.js').Meet} Meet */
/** @typedef {import('./career.js').SchedEntry} SchedEntry */
/** @typedef {import('./career.js').Team} Team */
/** @typedef {import('./tfGroups.js').Grp} Grp */
/** @typedef {import('./tfGroups.js').AnyGrp} AnyGrp */
/** @typedef {import('./tfGroups.js').Tf} Tf */
/** @typedef {'fall' | 'indoor' | 'outdoor'} TfPart */
/** An athlete in a field: only what a result needs. @typedef {{ id: string, first: string, last: string, sex: Sex, tf: Tf, a: import('../sim/types.js').Ratings, team?: Team }} Entrant */
/** @typedef {{ i: number, place: number | null, time?: number | null, mark?: number | null, wind?: number | null, out?: string }} EvRow */
/** a mark you made yourself; rest: what the others did in the same one, by their place in `who` @typedef {Omit<EvRow, 'i' | 'place'> & { rest?: Record<number, import('../sim/meetEvent.js').Row> }} Given */
/** @typedef {{ ev: number, rows: EvRow[], who: Entrant[] }} EvResult who: by a row's i */

// --- how good a mark is ----------------------------------------------------------------------
/** Everything at one rating. @param {number} x @returns {Tf} */
export const flatTf = (x) => ({ vel: x, pow: x, spr: x, hold: x, tec: { start: x, hurdle: x, high: x, vault: x, horiz: x, shot: x, disc: x, hammer: x, jav: x } });
/** @type {Map<string, number[]>} */
const TABLE = new Map();
/** The mark of someone at a level (a runner's scale, js/game/tfGroups.js toEv). @param {number} ev @param {Sex} sex @param {number} level @param {Tier} [tier] high schools throw lighter things */
export function markAt(ev, sex, level, tier = 'college') {
  const T = table(ev, sex, tier), x = clamp(level, 0, 99), i = Math.min(98, Math.floor(x));
  return T[i] + (T[i + 1] - T[i]) * (x - i);
}
/** @param {number} ev @param {Sex} sex @param {Tier} tier */
function table(ev, sex, tier) {
  const divKey = K.divFor(tier, sex), key = `${divKey}${ev}`, had = TABLE.get(key);
  if (had) return had;
  const T = Array.from({ length: 100 }, (_, x) => {
    const q = isMulti(ev) ? allRound(toEv(x), sex) : toEv(x), r = 18 + 0.55 * q; // (nobody in these events runs as well as they do the rest)
    return Number(normalMark(/** @type {any} */ ({ id: 'flat', sex, a: { end: r, spd: r, hil: 40, mud: 40, kck: r, iq: 40, con: r }, tf: flatTf(q) }), ev, { divKey }));
  });
  TABLE.set(key, T);
  return T;
}
/** How good a mark is: the level of someone who does it on an ordinary day. @param {number} ev @param {Sex} sex @param {number | null | undefined} v @param {Tier} [tier] */
export function levelOf(ev, sex, v, tier = 'college') {
  if (v == null) return 0;
  let lo = 0, hi = 99;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (isBetter(ev, markAt(ev, sex, m, tier), v)) hi = m; else lo = m; }
  return Math.round(lo * 10) / 10;
}
/** The level someone's ratings put them at in an event. @param {{ id: string, sex: string, tf?: unknown, a: unknown }} ath @param {number} ev */
export function evLevel(ath, ev) {
  const a = /** @type {any} */ (ath), sex = ath.sex === 'F' ? 'F' : 'M';
  return isMulti(ev) ? levelOf(ev, sex, normalMark(a, ev, { divKey: K.divFor('college', sex) })) : fromEv(eventLevel(a, ev));
}

// --- events ----------------------------------------------------------------------------------
/** What an outdoor event is indoors, the likeliest first (undefined: nothing). @type {Record<number, number[] | undefined>} */
const INDOORS = { 800: [800], 100: [60, 55], 200: [200, 300], 300: [300, 400], 400: [400, 300], [H100]: [H60, H55], [H110]: [H60, H55], [H300]: [400, 300], [H400]: [400, 300], [LJ]: [LJ], [TJ]: [TJ], [HJ]: [HJ], [PV]: [PV],
  [SP]: [SP], [DT]: [WT, SP], [JT]: [SP], [HT]: [WT], [HEP]: [PEN], [DEC]: [HEPI] };
/** @param {number} ev @param {{ tier: Tier, sex: Sex, state?: string | null }} c @param {Meet} meet */
function indoorOf(ev, c, meet) {
  if (isMulti(ev)) return c.tier === 'hs' ? undefined : INDOORS[ev]?.[0];
  if (ev === 800) return 800;
  const held = allEvents(c.tier, c.sex, true, stateOf(c, meet));
  return INDOORS[ev]?.find((e) => held.includes(e));
}
/** The meets a high school goes to outside its state. */
const AWAY = ['tnats', 'inbni', 'tarcadia', 'trelays'];
/** Whose program a meet has. @param {{ tier: Tier, state?: string | null }} c @param {Meet} meet */
export const stateOf = (c, meet) => (c.tier === 'hs' && !AWAY.includes(meet.key) ? c.state ?? null : null);
/** Every single event at a level, in the order of a meet's program. @param {Tier} tier @param {Sex} sex @param {boolean} indoor @param {string | null} [state] a high school's @returns {number[]} */
export function allEvents(tier, sex, indoor, state = null) {
  const own = tier === 'hs' && state ? /** @type {number[]} */ (programOf({ tier, state, indoor, sex }).filter((e) => typeof e === 'number' && !isMulti(e))) : [];
  if (own.length) return own;
  if (indoor) return [60, H60, 200, 400, HJ, PV, LJ, TJ, SP, ...(tier === 'hs' ? [] : [WT])];
  return [100, sex === 'F' ? H100 : H110, 200, 400, tier === 'hs' ? H300 : H400, HJ, PV, LJ, TJ, SP, DT, ...(tier === 'hs' ? [] : [HT]), JT];
}
/** The most events someone may do at a meet. */
export const MAX_EVENTS = { hs: 4, college: 3, pro: 2 };
/** the meets that hold a multi, by key */
const MULTI_AT = ['tarcadia', 'tnats', 'trelays', 'tconf', 'tncaa', 'ityson', 'iconf', 'incaa', 'tpre', 'tgotzis', 'tusa', 'tdecastar', 'iusa', 'tworld'];

/** The best few of someone's events, one from each group first, in the order of the program. @param {number[]} evs @param {(ev: number) => number} good @param {number} n */
function spread(evs, good, n) {
  const best = [...evs].sort((a, b) => good(b) - good(a)), one = best.filter((e, i) => best.findIndex((x) => groupOf(x) === groupOf(e)) === i);
  const pick = [...new Set([...one, ...best])].slice(0, n);
  return evs.filter((e) => pick.includes(e));
}
/**
 * What someone would do at a meet, from the events they've picked for the season. A multi takes the place of everything else
 * where there is one; elsewhere a multi-eventer does the best of its events alone.
 * @param {{ tier: Tier, sex: Sex, state?: string | null }} c @param {Meet} meet @param {number[]} evs @param {(ev: number) => number} good how good they are at one
 * @returns {number[]}
 */
export function meetEvents(c, meet, evs, good) {
  const multi = evs.find(isMulti), singles = evs.filter((e) => !isMulti(e));
  if (multi) {
    const m = meet.indoor ? indoorOf(multi, c, meet) : multi;
    if (m && MULTI_AT.includes(meet.key) && (c.tier !== 'hs' || !meet.indoor)) return [m];
    if (meet.needs || c.tier === 'pro') return [];
    if (!singles.length) singles.push(...spread(allEvents(c.tier, c.sex, false, stateOf(c, meet)), good, c.tier === 'hs' ? 3 : 2));
  }
  const out = meet.indoor ? singles.map((e) => indoorOf(e, c, meet)) : singles;
  return [...new Set(out.filter((e) => e !== undefined))].slice(0, MAX_EVENTS[c.tier]);
}
/** The events someone can pick: their group's own, and in high school any other group's too. @param {Grp} g @param {Tier} tier @param {Sex} sex @param {string | null} [state] @param {Grp | null} [also] a second group */
export function pickable(g, tier, sex, state = null, also = null) {
  const own = [...new Set([g, ...(also ? [also] : [])].flatMap((x) => [...groupEvents(x, tier, sex, state), ...(x === 'spr' ? [800] : [])]))];
  return tier === 'pro' ? own : [...own, ...allEvents(tier, sex, false, state).filter((e) => !own.includes(e))];
}

// --- the calendar ----------------------------------------------------------------------------
/** @param {number} n @returns {SchedEntry[]} */
const weeks = (n) => Array.from({ length: n }, (_, i) => ({ week: i + 1, type: /** @type {const} */ ('train') }));
/** Meets only the distance runners go to. */
const DIST_ONLY = ['tpj'];
/** The meets a pro multi-eventer goes to instead of the Diamond League. @type {Partial<Record<string, Partial<Meet>>>} */
const PRO_MULTI = { tpre: { key: 'tgotzis', name: 'Hypo-Meeting, Götzis', big: true }, tzurich: { key: 'tdecastar', name: 'Décastar, Talence', champ: undefined, big: true } };

/** What a part of the year is made of. The fall is three blocks of training (one, a sport's season, in high school). @param {Career} c @param {TfPart} part @returns {SchedEntry[]} */
export function tfSchedule(c, part) {
  if (part === 'fall') return weeks(c.tier === 'hs' ? 1 : 3);
  const from = part === 'indoor' ? indoorSchedule(c) : trackSchedule(c), g = c.grp;
  /** @type {SchedEntry[]} */
  const out = [];
  for (const e of from) {
    /** @returns {SchedEntry} */
    const train = () => ({ week: e.week, type: 'train' });
    if (e.type !== 'meet') { out.push(e); continue; }
    const m = { ...e.meet };
    if (DIST_ONLY.includes(m.key)) {
      if (c.tier !== 'pro') { out.push(train()); continue; }
      Object.assign(m, { key: 'tmtsac', name: 'Mt. SAC Relays', course: 'hilmer', lvl: 0 });
    }
    if (m.invite) { out.push(train()); continue; } // (Millrose has only a mile for high schools)
    if (c.tier === 'pro' && g === 'mul') {
      const x = PRO_MULTI[m.key];
      if (x) Object.assign(m, x);
      else if (!['tusa', 'iusa', 'tmtsac'].includes(m.key)) { out.push(train()); continue; }
    }
    delete m.offer; delete m.events; delete m.relays; delete m.double;
    out.push({ ...e, meet: m });
  }
  if (c.tier === 'pro' && part === 'outdoor') {
    const olympics = c.season % 4 === 0;
    out.push({ week: out.length + 1, type: 'train' }, { week: out.length + 2, type: 'meet', meet: { key: 'tworld', name: olympics ? 'Olympic Games' : 'World Championships',
      course: 'letzigrund', venue: null, lvl: 5, n: 24, teams: 24, track: true, big: true, intl: true, champ: olympics ? 'Olympic' : 'World', needs: 'tusa' } });
  }
  return out;
}
/** Is there an indoor season where they are? @param {Career} c */
export const hasWinter = (c) => hasIndoor(c);

// --- who else is there -----------------------------------------------------------------------
/** The leagues the sprints, jumps and throws are strongest in: a school with a fine cross country team often has few of them. @type {Partial<Record<string, number>>} */
const LEAGUES = { sec: 60, b1g: 54, big12: 54, acc: 53 };
/** A strength a school may have for a group, from its results (js/game/programs.js); otherwise from its prestige, some groups better than others.
 * @param {import('./programs.js').Program} p @param {AnyGrp} g @param {Sex} sex */
export function groupStrength(p, g, sex) {
  const own = /** @type {{ grp?: Partial<Record<Sex, Partial<Record<AnyGrp, number>>>> }} */ (/** @type {unknown} */ (p)).grp?.[sex]?.[g];
  if (own != null) return own;
  const pr = prestigeOf(p, sex) || p.prestige;
  if (g === 'dist') return pr;
  const base = divOf(p) === 'D1' ? pr * 0.3 + (LEAGUES[p.conf] ?? 46) : pr;
  return clamp(Math.round(base + new RNG(hashStr(`${p.id}:${g}:${sex}`)).normal(0, 7)), 30, 99);
}
/** The level a school's best in a group is at. @param {number} strength */
export const strengthLevel = (strength) => BASE_LEVEL.college - 2 + (strength - 75) * 0.32;

/** The teams a meet draws on. @param {Career} c @param {Meet} meet @returns {Team[]} */
export function teamsAt(c, meet) {
  if (c.tier === 'hs') {
    const st = c.state && !AWAY.includes(meet.key) ? stateTeams(c.state, meet.key === 'tconf' || meet.key === 'iconf' ? c.team.id : undefined) : [];
    return st.length > 3 ? st : teamPool('hs', meet.big || meet.key.endsWith('nats') || meet.key === 'inbni' ? null : c.region);
  }
  if (c.tier === 'pro') return meet.clubs || (meet.champ === 'National') ? [] : teamPool('pro');
  const p = K.program(c) ?? PROGRAMS[0], all = programsFor(c.sex, divOf(p));
  let list = all;
  if (meet.pool === 'conf') { const m = confMembers(p, c.sex); list = all.filter((x) => m.includes(x.id)); }
  if (meet.pool === 'region') list = all.filter((x) => ncaaRegion(x.region) === ncaaRegion(p.region));
  if (meet.pool === 'home') list = all.filter((x) => x.region === p.region);
  if (list.length < 3) list = all;
  return list.map((x) => ({ id: x.id, name: x.name, short: x.short, colors: x.colors, prestige: groupStrength(x, c.grp ?? 'dist', c.sex) }));
}

/** Someone of a level, better at some things than others. @param {RNG} rng @param {{ sex: Sex, level: number, ev: number, tier: Tier, book: NameBook, team?: Team, region?: string | null }} o @returns {Entrant} */
export function entrant(rng, { sex, level, ev, tier, book, team, region = null }) {
  const x = makeAthlete(rng, { sex, level: 45, tier, book, region, nation: team?.nation ?? (tier === 'pro' ? 'USA' : null), age: { hs: 17, college: 20, pro: 26 }[tier] });
  const at = (/** @type {number} */ l) => (isMulti(ev) ? allRound(toEv(l), sex) : toEv(l));
  const n = (sd = 3) => clamp(at(level) + rng.normal(0, sd), 5, 99);
  const tf = /** @type {Tf} */ ({ vel: n(), pow: n(), spr: n(), hold: n(), tec: Object.fromEntries(TECS.map((k) => [k, n(4)])) });
  if (ev === 800) x.a = { ...x.a, end: n() };
  // (what they are best at is this event: put them where the level says)
  const off = at(level) - at(evLevel({ id: x.id, sex, tf, a: x.a }, ev));
  for (const k of BODY4) tf[k] = clamp(tf[k] + off, 1, 99);
  for (const k of TECS) tf.tec[k] = clamp(tf.tec[k] + off, 1, 99);
  return { id: x.id, first: x.first, last: x.last, sex, tf, a: x.a, ...(team ? { team } : {}) };
}

/** How many are in an event. @param {Meet} meet @param {number} ev */
export function fieldSize(meet, ev) {
  if (isMulti(ev)) return meet.champ ? 24 : 14;
  if (['tregional', 'tncaa'].includes(meet.key)) return 24;
  if (meet.key === 'incaa') return 16;
  const n = typeof meet.n === 'number' ? meet.n : 16;
  return clamp(n, 8, 24);
}
/** How good the others in an event are: the level in the middle, and how far apart. @param {Tier} tier @param {Meet} meet */
export const fieldLevel = (tier, meet) => ({ mid: BASE_LEVEL[tier] + meet.lvl, sd: meet.champ === 'NCAA' || meet.champ === 'National' ? 3.5 : 5.5 });

/**
 * The others in an event at a meet, the same ones every time it's asked. `foes`: rivals who are there.
 * @param {Career} c @param {Meet} meet @param {number} ev @param {Entrant[]} foes @returns {Entrant[]}
 */
export function fieldFor(c, meet, ev, foes = []) {
  const rng = new RNG(hashStr(`${c.seed}:${c.season}:${meet.key}:${ev}`)), book = new NameBook([c.ath, .../** @type {any[]} */ (foes)]);
  const teams = teamsAt(c, meet).filter((t) => t.id !== c.team.id), n = fieldSize(meet, ev) - 1 - foes.length;
  const { mid, sd } = fieldLevel(c.tier, meet), out = [...foes];
  for (let i = 0; i < n; i++) {
    const team = teams.length ? rng.pick(teams) : undefined;
    const up = team?.prestige ? (team.prestige - 75) * 0.12 : 0;
    out.push(entrant(rng, { sex: c.sex, level: mid + up + rng.normal(0, sd), ev, tier: c.tier, book, team, region: c.tier === 'hs' ? c.region : null }));
  }
  return out;
}

/** An event as it was worked out: enough to see it again just as it went (game/tfWatch.js). @typedef {{ ev: number | string, setup: import('../sim/meetEvent.js').Setup, f: import('../sim/meetEvent.js').Finished, who: Entrant[] }} Kept */
/** As the event's engine takes them. @param {Entrant} ath */
export const asEntrant = (ath) => ({ ath, teamId: ath.team?.id ?? null });
/**
 * An event at a meet, at once: you with `day` (form, as a share of your mark) or with a mark you made yourself, and the rest.
 * @param {Career} c @param {Meet} meet @param {number} ev
 * @param {{ me: Entrant | null, day?: number, others: Entrant[], given?: Given | null, keep?: Kept[] }} o keep: what to put it in, to be watched @returns {EvResult}
 */
export function runEvent(c, meet, ev, { me, day = 0, others, given = null, keep }) {
  const who = me ? [me, ...others] : others, seed = hashStr(`${c.seed}:${c.season}:${c.wi}:${meet.key}:${ev}:r`);
  const mine = me ? { ...me, tf: shifted(me, ev, day) } : null, { rest = {}, ...own } = given ?? {};
  /** @type {import('../sim/meetEvent.js').Setup} */
  const setup = { ev, divKey: K.divFor(c.tier, c.sex), indoor: !!meet.indoor, state: stateOf(c, meet), ...(ev === 800 ? { multi: true } : {}), entrants: (mine ? [mine, ...others] : others).map(asEntrant), seed,
    ...(given && me ? { given: { ...rest, 0: { ...own, i: 0, place: null, out: /** @type {import('../sim/meetEvent.js').Out | undefined} */ (given.out), wind: given.wind ?? undefined } } } : {}) }, r = quickEvent(setup);
  keep?.push({ ev, setup, f: r, who });
  return { ev, rows: /** @type {EvRow[]} */ (r.rows), who };
}
/** Your ratings on a good or a bad day: a day worth 1% is worth 1% of the mark. @param {Entrant} me @param {number} ev @param {number} day @returns {Tf} */
export function shifted(me, ev, day) {
  if (!day) return me.tf;
  const now = markAt(ev, me.sex, evLevel(me, ev)), k = isMulti(ev) || isField(ev) ? 1.6 : 1;
  const want = now * (1 + (biggerWins(ev) ? 1 : -1) * day * k), d = toEv(levelOf(ev, me.sex, want)) - toEv(levelOf(ev, me.sex, now));
  /** @type {Tf} */
  const tf = { ...me.tf, tec: { ...me.tf.tec } };
  for (const b of BODY4) tf[b] = clamp(tf[b] + d, 1, 99);
  for (const t of TECS) tf.tec[t] = clamp(tf.tec[t] + d, 1, 99);
  return tf;
}
