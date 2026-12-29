// Career mode: rivals and head-to-head records.
//
// A cast of five named runners grows up alongside you, each with a style and a level near yours:
// they train as you do, and each summer are pulled part of the way back toward you. They turn up
// where they would really race (see RULES), and at a qualifiers-only meet only if they made it
// through the round before. When you move on they do too; a rival who stops is kept, with the record.
// Head-to-heads (c.h2h, by athlete id) are kept for the rivals and your own teammates.

import { RNG, clamp, hashStr, ordinal, fmtTime, stop } from '../util.js';
import { makeAthlete, ovr, fullName } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { HS_TEAMS, PRO_CLUBS, NATIONS, EUROPE } from '../data/names.js';
import { teamFromTuple, makeField, BASE_LEVEL } from './fields.js';
import { prestigeOf, seasonHas, asIn, programsFor, programById, programTeam, confMembers, divOf, isJuco } from './programs.js';
import { hsRegion } from './regions.js';
import { stateTeams } from './homeState.js';
import { ensureTrainingState } from './training.js';
import { ratingOf } from './bests.js';
import { eventName } from '../data/courses.js';
import { saidText } from './chute.js';
import { inJv } from './varsity.js';
import * as K from './career.js';
import * as T from './track.js';
import { isTempo } from '../sim/easyRace.js';

/** @typedef {import('./f2types.js').Career} Career */
/** @typedef {import('./f2types.js').Athlete} Athlete */
/** @typedef {import('./f2types.js').Team} Team */
/** @typedef {import('./f2types.js').Meet} Meet */
/** @typedef {import('./f2types.js').Race} Race */
/** @typedef {'kicker' | 'grinder' | 'climber' | 'mudder' | 'balanced'} Style */
/** @typedef {'league' | 'region' | 'national' | 'conf' | 'usa' | 'intl'} Scope */
/** @template T @typedef {import('./f2types.js').Dict<T>} Dict */
/**
 * @typedef {{ ath: Athlete, team: Team, style: Style, league: boolean, off: number, since: number,
 *   prs: Dict<{ time: number, s: number, meet: string }>, res: Dict<{ place: number, ev: number | null,
 *   tp: number | null }>,
 *   commit?: string, gone?: { s: number, why: string }, best?: { pts: number, s: number, meet: string } }} Rival
 * @typedef {{ s: number, m: string, won: boolean, d: number, me: number, th: number, ev?: number, t?: 1 }} LastMeeting
 * @typedef {{ w: number, l: number, nm?: string, tm?: string, k?: 'rival' | 'former' | 'mate', last?: LastMeeting,
 *   best?: { d: number, s: number, m: string, t?: 1 }, said?: import('./chute.js').Said, run?: number }} H2H said: in the finish chute, last time.
 *   run: how many times running you've beaten them, up to now
 */

export const CAST = 5;

// a rival's style: the ratings of one of the career's runner types, and the tactic that goes with it
/** @type {Record<Style, { label: string, tactic: string }>} */
/** @type {Record<Style, { label: string, tactic: import('../sim/types.js').Tactic }>} */
export const STYLES = {
  kicker: { label: 'Kicker', tactic: 'kick' },
  grinder: { label: 'Grinder', tactic: 'front' },
  climber: { label: 'Climber', tactic: 'pack' },
  mudder: { label: 'Mudder', tactic: 'pack' },
  balanced: { label: 'All-rounder', tactic: 'even' },
};
/** @type {Record<string, string | undefined>} */
const HOW = { front: 'likes to lead', pack: 'runs in the pack', even: 'runs even splits', kick: 'waits and kicks' };
/** @param {Rival} rv */
export const styleText = (rv) => `${STYLES[rv.style].label}, ${HOW[rv.ath.tactic] ?? 'runs their own race'}`;
/** @param {{ sex: string }} c */
export const pronoun = (c) => (c.sex === 'F' ? 'her' : 'him');

// the cast you want at each level, by where the rival races (see scopeOf)
/** @type {Record<import('./f2types.js').Tier, Scope[]>} */
const WANT = { hs: ['league', 'region', 'region', 'national', 'national'],
  college: ['conf', 'conf', 'region', 'national', 'national'], pro: ['usa', 'usa', 'usa', 'intl', 'intl'] };
/** @type {Record<string, string[][]>} */
const HS = HS_TEAMS;
/** @type {Record<string, { name: string, colors: string[] }>} */
const NATION = NATIONS;
const INTL = ['KEN', 'ETH', 'UGA', 'ERI', 'ESP', 'FRA', 'NOR', 'JPN', 'GBR', 'AUS', 'CAN', 'IRL'];

/**
 * Where a rival races, relative to you: your league (high school) or conference (college), your region, or elsewhere in
 *  the country; as a pro, an American club or abroad. @param {Career} c @param {Rival} rv @returns {Scope}
 */
export function scopeOf(c, rv) {
  switch (c.tier) {
    case 'pro': return rv.ath.nation && rv.ath.nation !== 'USA' ? 'intl' : 'usa';
    case 'college':
      if (rv.team.conf && rv.team.conf === c.team.conf) return 'conf';
      return rv.team.region === c.team.region ? 'region' : 'national';
    case 'hs':
      if (rv.team.region !== c.region) return 'national';
      return rv.league ? 'league' : 'region';
  }
}
/** @type {Record<Scope, string>} */
export const SCOPE_LABEL = { league: 'your league', region: 'your region', national: 'out of region',
  conf: 'your conference', usa: 'US club', intl: 'abroad' };

/** @param {...(string | number)} k */
const hash01 = (...k) => (hashStr(k.join(':')) % 10000) / 10000;
/** @param {Career} c @returns {Rival[]} */
export const active = (c) => (Array.isArray(c.rivals) ? c.rivals : []);
/** @param {Career} c @param {Rival} rv */
const meetings = (c, rv) => { const h = c.h2h[rv.ath.id]; return h ? h.w + h.l : 0; };

/** how much a meeting counts for who your closest rival is, in percent of speed, and how many count */
const KNOWN = 0.3, KNOWN_MOST = 8;
/**
 * Your closest rival, of these or of all of them: near your own speed, and someone you've raced before.
 * @param {Career} c @param {Rival[]} [list] @returns {Rival | null}
 */
export function closest(c, list = active(c)) {
  if (list.length < 2) return list[0] ?? null;
  const me = K.flat5k(c.ath), off = (/** @type {Rival} */ rv) => Math.abs(K.flat5k(rv.ath) / me - 1) * 100 - KNOWN * Math.min(KNOWN_MOST, meetings(c, rv));
  return list.reduce((/** @type {Rival | null} */ a, rv) => (!a || off(rv) < off(a) ? rv : a), null);
}

// --- making rivals -------------------------------------------------------------------
/** @param {import('./f2types.js').Ratings} a @returns {Style} */
function inferStyle(a) {
  /** @type {[Style, number][]} */
  const d = [['kicker', a.kck - a.end + 5], ['climber', a.hil - a.end + 3], ['mudder', a.mud - a.end + 6],
    ['grinder', a.end - a.kck - 10]];
  const [k, v] = d.sort((x, y) => y[1] - x[1])[0];
  return v > 3 ? k : 'balanced';
}

/** From a junior college to a four-year one: the rivals you had there move on too, one of them into your conference if there's a place.
 * @param {Career} c @param {import('./programs.js').Program} p @returns {string[]} */
export function moveUp(c, p) {
  const rng = new RNG(hashStr(`${c.seed}:rvup:${c.season}`)), all = programsFor(c.sex, divOf(p)).filter((x) => x.id !== p.id), conf = confMembers(p, c.sex);
  return active(c).filter((rv) => isJuco(programById(rv.team.id))).map((rv, i) => {
    const near = i ? [] : all.filter((x) => conf.includes(x.id)), q = rng.pick(near.length ? near : peers(all, p, c.sex));
    Object.assign(rv, { commit: q.id, team: programTeam(q, c.sex), league: false });
    return `Your rival ${fullName(rv.ath)} goes on to ${stop(q.name)}`;
  });
}

/** The programs a rival might run for: about as good as yours, or better. Some hundreds of others are never in your races.
 * @param {import('./programs.js').Program[]} list @param {import('./programs.js').Program | null} me @param {import('./programs.js').Sex} sex */
const peers = (list, me, sex) => { const at = me ? prestigeOf(me, sex) + 3 : 80; return [...list].sort((a, b) => Math.abs(prestigeOf(a, sex) - at) - Math.abs(prestigeOf(b, sex) - at)).slice(0, 40); };
/** @param {Career} c @param {Scope} scope @param {RNG} rng @returns {Team} */
function teamFor(c, scope, rng) {
  const taken = new Set([c.team.id, ...active(c).map((rv) => rv.team.id)]);
  /** @param {Team[]} list */
  const free = (list) => { const l = list.filter((t) => !taken.has(t.id)); return l.length ? l : list; };
  if (c.tier === 'hs') {
    if (c.state && scope !== 'national') {
      const league = stateTeams(c.state, c.team.id), l = new Set(league.map((t) => t.id));
      return rng.pick(free((scope === 'league' ? league : stateTeams(c.state).filter((t) => !l.has(t.id))).filter((t) => t.id !== c.team.id)));
    }
    /** @type {string} */
    const reg = scope === 'national' ? rng.pick(Object.keys(HS).filter((r) => r !== c.region)) : c.region;
    return { ...rng.pick(free(HS[reg].map((t) => ({ ...teamFromTuple(t, 'h'), region: reg }))
      .filter((t) => t.name !== c.team.name))) };
  }
  if (c.tier === 'college') {
    const me = programById(c.prog) ?? programById(c.team.id);
    const all = programsFor(c.sex, divOf(me)).filter((p) => p.id !== c.team.id); // rivals in your division
    const conf = me ? confMembers(me, c.sex) : [];
    const pool = all.filter((p) => {
      if (scope === 'conf') return conf.includes(p.id);
      return !conf.includes(p.id) && (p.region === c.team.region) === (scope === 'region');
    });
    return rng.pick(free((scope === 'conf' && pool.length ? pool : peers(pool.length ? pool : all, me, c.sex)).map((p) => programTeam(p, c.sex))));
  }
  if (scope === 'intl') {
    /** @type {string} */
    const k = rng.pick(INTL), n = NATION[k];
    return { id: 'n' + k, name: n.name, short: k, colors: [n.colors[0], n.colors[1]], nation: k };
  }
  return rng.pick(free(PRO_CLUBS.map((t) => ({ ...teamFromTuple(t, 'p'), nation: 'USA' }))
    .filter((t) => t.id !== c.team.id)));
}

/**
 * A new rival at your level, in the place `scope` says.
 * @param {Career} c @param {RNG} rng @param {Scope} scope @returns {Rival}
 */
function makeRival(c, rng, scope) {
  const style = rng.pick(/** @type {Style[]} */ (Object.keys(STYLES)));
  const team = teamFor(c, scope, rng);
  const nation = c.tier === 'pro' ? team.nation ?? 'USA' : null;
  const off = +rng.range(-3, 4).toFixed(1);
  const book = new NameBook([c.ath, ...c.mates, ...active(c).map((rv) => rv.ath)]); // a name of their own
  const ath = makeAthlete(rng, { sex: c.sex, level: c.ath.a.end + off, age: c.ath.age,
    nation: nation === 'USA' ? null : nation,
    tactic: STYLES[style].tactic, region: team.region, tier: c.tier, book });
  for (const [k, d] of Object.entries(K.ARCHETYPES[style].mod)) {
    const key = /** @type {keyof K.Attrs} */ (k);
    ath.a[key] = clamp(ath.a[key] + d, 15, 99);
  }
  ath.a.end = clamp(c.ath.a.end + off, 20, 99);
  ath.pot = Math.round(clamp((c.ath.pot || 85) + rng.range(-5, 4), 70, 98));
  Object.assign(ath, { rival: true });
  if (nation) ath.nation = nation;
  ensureTrainingState(ath, c.tier);
  return { ath, team, style, league: scope === 'league', off, since: c.season, prs: {}, res: {} };
}

/** Keep the cast full: add rivals for the places nobody fills. @param {Career} c @param {RNG} rng */
export function fillCast(c, rng) {
  const want = [...WANT[c.tier]];
  for (const rv of active(c)) { const i = want.indexOf(scopeOf(c, rv)); if (i >= 0) want.splice(i, 1); }
  /** @type {Rival[]} */
  const out = [];
  for (let scope = want.shift(); scope && active(c).length < CAST; scope = want.shift()) {
    const rv = makeRival(c, rng, scope);
    c.rivals.push(rv);
    out.push(rv);
  }
  return out;
}

/** beaten this many times running, a rival makes way for a new one */
export const BEATEN = 5;
/** where the next one comes from: a step wider than the last @type {Record<Scope, Scope>} */
const WIDER = { league: 'region', region: 'national', national: 'national', conf: 'region', usa: 'usa', intl: 'intl' };
/** how much more endurance than yours a new one has, from and to */
const STEP_UP = /** @type {const} */ ([1.5, 3]);
/**
 * The week is over: a rival you've now beaten five times running is a former one, and someone a little faster than you takes
 * their place. Your own career only. @param {Career} c @returns {string[]} news
 */
export function stepUp(c) {
  if (c.mp || c.coached) return [];
  return active(c).filter((rv) => (c.h2h[rv.ath.id]?.run ?? 0) >= BEATEN).flatMap((old) => {
    const rng = new RNG(hashStr(`${c.seed}:next:${old.ath.id}`)), rv = makeRival(c, rng, WIDER[scopeOf(c, old)]), off = +rng.range(...STEP_UP).toFixed(1);
    // (as fast as the one before at least, and as good a runner as you can become)
    rv.off = off; rv.ath.a.end = clamp(Math.max(c.ath.a.end + off, old.ath.a.end + 0.5), 20, 99);
    rv.ath.pot = Math.round(clamp(Math.max(rv.ath.pot, c.ath.pot, rv.ath.a.end), 70, 98));
    for (let i = 0; i < 12 && K.flat5k(rv.ath) > K.flat5k(c.ath) * 0.997; i++) for (const k of /** @type {const} */ (['end', 'con', 'spd'])) rv.ath.a[k] = clamp(rv.ath.a[k] + 0.5, 15, 99);
    retire(c, old, `beaten ${BEATEN} times in a row`);
    c.rivals.push(rv);
    const by = Math.round(K.flat5k(c.ath) - K.flat5k(rv.ath));
    return [`You've beaten ${fullName(old.ath)} five times in a row. Your new rival is ${fullName(rv.ath)} of ${rv.team.name}${by > 0 ? `, about ${by} s faster than you over 5K` : ''}.`];
  });
}

/**
 * A rival stops racing: kept as a former rival, with the record.
 * @param {Career} c @param {Rival} rv @param {string} why
 */
function retire(c, rv, why) {
  c.rivals = c.rivals.filter((x) => x !== rv);
  rv.gone = { s: c.season, why };
  c.exRivals.push(rv);
  const h = c.h2h[rv.ath.id];
  if (h) h.k = 'former';
}

/** Saves from before the cast: fill in what's missing. Never throws. @param {Career} c */
export function ensureRivals(c) {
  try {
    const old = /** @type {Partial<Career>} */ (c);
    if (!Array.isArray(old.rivals)) c.rivals = [];
    if (!Array.isArray(old.exRivals)) c.exRivals = [];
    if (!old.h2h || typeof old.h2h !== 'object') c.h2h = {};
    c.rivals = c.rivals.filter((/** @type {Partial<Rival> | null} */ rv) => !!rv?.ath?.a && typeof rv.ath.a === 'object'
      && !!rv.team && typeof rv.team === 'object');
    for (const rv of c.rivals) fixRival(c, rv);
    // (not while a season-end choice is waiting: the cast is filled when the next season starts, the same with or
    // without a reload in between)
    if (c.phase) return c;
    // saves from before rivals had a league: the first one from your own region is in yours
    if (c.tier === 'hs' && c.rivals.every((/** @type {Partial<Rival>} */ rv) => rv.league == null)) {
      const l = c.rivals.find((rv) => rv.team.region === c.region);
      if (l) l.league = true;
    }
    for (const [id, h] of Object.entries(c.h2h)) fixH2H(c, id, h);
    trimRecords(c); // saves from before the caps
    if (c.rivals.length < CAST) fillCast(c, new RNG(hashStr(c.seed + ':cast:' + c.season)));
  } catch (e) { console.error('rivals migration', e); }
  return c;
}
/** One head-to-head from an older save. @param {Career} c @param {string} id @param {H2H | null | undefined} h */
function fixH2H(c, id, h) {
  if (!h || typeof h !== 'object') { delete c.h2h[id]; return; }
  h.w = +h.w || 0; h.l = +h.l || 0;
  const rv = [...c.rivals, ...c.exRivals].find((x) => x.ath.id === id);
  if (rv && !h.nm) { h.nm = fullName(rv.ath); h.tm = rv.team.name; }
  if (!rv) h.k ??= 'mate';
  else h.k ??= c.exRivals.includes(rv) ? 'former' : 'rival';
}
/** One rival from an older save, brought up to date. @param {Career} c @param {Rival} rv */
function fixRival(c, rv) {
  const old = /** @type {Partial<Rival>} */ (rv);
  if (!(rv.style in STYLES)) rv.style = inferStyle(rv.ath.a);
  if (typeof old.off !== 'number') rv.off = +clamp(rv.ath.a.end - c.ath.a.end, -4, 5).toFixed(1);
  if (!old.prs || typeof old.prs !== 'object') rv.prs = {};
  if (!old.res || typeof old.res !== 'object') rv.res = {};
  old.since ??= 1;
  rv.ath.id ||= 'rv' + hashStr(fullName(rv.ath) + c.seed).toString(36);
  /** @type {Partial<Rival['team']>} */ (rv.team).colors ??= ['#555555', '#dddddd'];
  // a high school rival from before the Nike regions: the old West is California or the Southwest
  if (rv.team.region === 'West' && rv.team.id.startsWith('h')) rv.team.region = hsRegion('West', rv.team.name) ?? 'California';
  // pros from before the cast: an American rival ran for the US team (yours); now for a club
  const club = rv.team.id.startsWith('p') && rv.team.id !== c.team.id;
  if (c.tier === 'pro' && scopeOf(c, rv) === 'usa' && !club) rv.team = teamFor(c, 'usa', new RNG(hashStr(rv.ath.id)));
}

// --- the summer, and moving on ----------------------------------------------------------
/**
 * Each year rivals are pulled part of the way back to their level against yours, and a few stop racing (older pros
 *  retire). Returns news lines. @param {Career} c @param {RNG} rng
 */
export function yearEnd(c, rng) {
  /** @type {string[]} */
  const news = [];
  for (const rv of [...active(c)]) {
    const d = (c.ath.a.end + rv.off - rv.ath.a.end) * 0.35;
    for (const k of /** @type {(keyof K.Attrs)[]} */ (Object.keys(rv.ath.a))) rv.ath.a[k] = clamp(rv.ath.a[k] + d, 15, 99);
    const pro = c.tier === 'pro', quit = c.tier === 'college' ? 0.05 : 0.03;
    if (!rng.chance(pro ? Math.max(0, (rv.ath.age - 30) * 0.12) : quit)) continue;
    retire(c, rv, pro ? 'retired' : 'stopped running');
    news.push(`Your rival ${fullName(rv.ath)} has ${pro ? 'retired from racing' : 'stopped running'}.`);
  }
  trimRecords(c);
  return news;
}

// What is kept of the past (the save has room for a long career): the latest former rivals, and the
// head-to-heads with them, your rivals and teammates, plus the most-raced of everyone else.
export const EX_MAX = 12;
export const H2H_MAX = 60;
/** @param {Career} c */
export function trimRecords(c) {
  if (c.exRivals.length > EX_MAX) c.exRivals = c.exRivals.slice(-EX_MAX);
  const ids = Object.keys(c.h2h);
  if (ids.length <= H2H_MAX) return;
  const keep = new Set([...c.rivals, ...c.exRivals].flatMap((/** @type {Rival | null} */ rv) => (rv?.ath ? [rv.ath.id] : []))
    .concat(c.mates.map((m) => m.id)));
  /** @param {string} id */
  const n = (id) => { const h = c.h2h[id]; return h ? h.w + h.l : 0; };
  /** @param {string} id */
  const last = (id) => c.h2h[id]?.last?.s ?? 0;
  const rest = ids.filter((id) => !keep.has(id)).sort((a, b) => n(b) - n(a) || last(b) - last(a));
  for (const id of rest.slice(Math.max(0, H2H_MAX - (ids.length - rest.length)))) delete c.h2h[id];
}
/** @param {Career} c @param {Rival[]} added */
export function fillNews(c, added) {
  return added.map((rv) => `A new rival: ${fullName(rv.ath)} of ${rv.team.name} `
    + `(${STYLES[rv.style].label.toLowerCase()}, ${SCOPE_LABEL[scopeOf(c, rv)]}).`);
}
/** @param {Career} c @param {RNG} rng @param {Rival[]} added @param {string[]} news */
function refill(c, rng, added, news) {
  added.push(...fillCast(c, rng));
  news.push(...fillNews(c, added));
  return news;
}

/**
 * Off to college. Some high school rivals stop; the rest go where they signed, and one may sign with a school in your
 * conference. New rivals fill the cast, one at least in your conference.
 * @param {Career} c @param {import('./programs.js').Program} p @param {boolean} [pro] from racing for money: your rivals there stay
 */
export function toCollege(c, p, pro = false) {
  const rng = new RNG(hashStr(c.seed + ':rvcol:' + c.season));
  /** @type {string[]} */
  const news = [];
  if (pro) for (const rv of [...active(c)]) retire(c, rv, 'still a pro');
  for (const rv of [...active(c)]) if (rng.chance(0.15)) { retire(c, rv, 'stopped running');
    news.push(`${fullName(rv.ath)} won't run in college.`); }
  const conf = confMembers(p, c.sex).filter((id) => id !== p.id);
  for (const rv of active(c)) {
    const rp = programById(rv.commit);
    const q = rp && rp.id !== p.id ? rp : rng.pick(peers(programsFor(c.sex, divOf(p)).filter((x) => x.id !== p.id), p, c.sex));
    rv.commit = q.id;
    rv.team = programTeam(q, c.sex);
    rv.league = false;
  }
  // a rival who signs with a school in your conference: the one closest to you, more often than not
  if (conf.length && !active(c).some((rv) => conf.includes(rv.team.id))) {
    /** @param {Rival} rv */
    const gap = (rv) => Math.abs(rv.ath.a.end - c.ath.a.end);
    const near = [...active(c)].sort((x, y) => gap(x) - gap(y)).at(0);
    if (near && rng.chance(0.65)) {
      const q = /** @type {import('./programs.js').Program} */ (programById(rng.pick(conf)));
      const was = programById(near.commit);
      const not = was && was.id !== q.id ? ` (not ${was.name} after all)` : '';
      news.push(`Your rival ${fullName(near.ath)} signed with ${q.name}, in your conference${not}.`);
      near.commit = q.id; near.team = programTeam(q, c.sex);
    }
  }
  /** @type {Rival[]} */
  const added = [];
  if (!active(c).some((rv) => scopeOf(c, rv) === 'conf')) { const rv = makeRival(c, rng, 'conf'); c.rivals.push(rv);
    added.push(rv); }
  return refill(c, rng, added, news);
}

/**
 * Turning pro. Many college rivals stop; the rest race for US clubs, and runners from abroad join. @param {Career} c
 * @param {boolean} [hs] straight from high school: your rivals there go to college
 */
export function toPro(c, hs = false) {
  const rng = new RNG(hashStr(c.seed + ':rvpro:' + c.season));
  /** @type {string[]} */
  const news = [];
  if (hs) for (const rv of [...active(c)]) retire(c, rv, 'went to college');
  [...active(c)].sort((x, y) => meetings(c, y) - meetings(c, x)).forEach((rv, i) => {
    if (i >= 3 || rng.chance(0.3)) { retire(c, rv, 'stopped running');
      news.push(`${fullName(rv.ath)} has retired.`); return; }
    rv.ath.nation = 'USA';
    rv.team = teamFor(c, 'usa', rng);
  });
  const added = [0, 1].map(() => { const rv = makeRival(c, rng, 'intl'); c.rivals.push(rv); return rv; });
  return refill(c, rng, added, news);
}

// --- who races where -------------------------------------------------------------------
// By meet key: the chance each kind of rival races it (1: always). `need`: qualifiers only.
// `same`: only rivals from your region (or, for the NCAA First Round, your half of the country).
/** @typedef {Partial<Record<Scope, number>> & { need?: 1, same?: 'region' | 'half' }} Rule */
/** @param {number} p @returns {Rule} */
const A = (p) => ({ league: p, region: p, national: p, conf: p, usa: p, intl: p });
/** @type {Record<import('./f2types.js').Tier, Record<string, Rule | undefined>>} */
const RULES = {
  hs: {
    invite: { league: 1, region: 0.6 }, big: { league: 0.8, region: 0.8, national: 0.5 }, conf: { league: 1 },
    xq1: { league: 1, region: 0.5 }, xq2: { league: 1, region: 0.5 },
    state: { league: 1, region: 1 }, regional: { league: 1, region: 1, need: 1 }, nationals: { ...A(1), need: 1 },
    breg: { league: 0.8, region: 0.8, need: 1 }, brooks: { ...A(0.8), need: 1 },
    tinvite: { league: 1, region: 0.5 }, tarcadia: A(0.6), trelays: { league: 0.8, region: 0.8, national: 0.3 },
    tconf: { league: 1 },
    tq1: { league: 1, region: 0.5 }, tq2: { league: 1, region: 0.5 },
    tsect: { league: 1, region: 1 }, tstate: { league: 1, region: 1, need: 1 }, tnats: { ...A(1), need: 1 },
    iinvite: { league: 1, region: 0.5 }, imillrose: { ...A(0.7), need: 1 }, iconf: { league: 1 },
    istate: { league: 1, region: 1 }, inbni: { ...A(1), need: 1 },
  },
  college: {
    early: { conf: 0.5, region: 0.6 }, invite: A(0.6), prenats: A(0.6), conf: { conf: 1 },
    regional: { ...A(1), same: 'region' }, nationals: { ...A(1), need: 1 },
    trelays: A(0.4), tpenn: A(0.4), tdrake: A(0.4), tpj: A(0.6), tconf: { conf: 1 },
    tregional: { ...A(1), same: 'half', need: 1 }, tncaa: { ...A(1), need: 1 },
    ityson: A(0.5), ivalentine: A(0.6), iconf: { conf: 1 }, incaa: { ...A(1), need: 1 },
  },
  pro: {
    clubs: { usa: 0.6 }, cinque: { intl: 0.7, usa: 0.5 }, italica: { intl: 0.7, usa: 0.5 }, atapuerca: { intl: 0.7, usa: 0.5 }, elgoibar: { intl: 0.7, usa: 0.5 },
    edinburgh: { intl: 0.7, usa: 0.5 }, parliament: { usa: 0.4 }, euro: { intl: 0.6 },
    trials: { usa: 1 }, worlds: { ...A(1), need: 1 },
    tpj: { usa: 0.6 }, tfest: { usa: 0.4 }, tportland: { usa: 0.4 }, tsunset: { usa: 0.4 }, tmiler: { usa: 0.4 }, tpre: { usa: 0.5, intl: 0.7 }, tbislett: { usa: 0.5, intl: 0.7 }, tnyc: { usa: 0.6, intl: 0.5 },
    tmonaco: { usa: 0.5, intl: 0.7 }, tusa: { usa: 1 }, tzurich: { ...A(1), need: 1 },
    inbgp: { usa: 0.5, intl: 0.6 }, imillrose: { usa: 0.6, intl: 0.5 }, ivalentine: { usa: 0.6 }, iusa: { usa: 1 },
  },
};

/** @param {Career} c @param {string | undefined} key */
const schedMeet = (c, key) => c.sched.flatMap((x) => (x.type === 'meet' && x.meet.key === key ? [x.meet] : [])).at(0);

/**
 * Did a rival make it to a qualifiers-only meet? By their result in the round before when you were there to see it,
 *  otherwise by their level against the meet's. @param {Career} c @param {Rival} rv @param {Meet} meet
 */
export function qualified(c, rv, meet) {
  const prev = meet.needs ? schedMeet(c, meet.needs) : undefined;
  const r = prev && rv.res[`${c.season}:${prev.key}`];
  if (prev?.qualify && r && prev.qualify.top !== 0) return madeIt(c, rv, prev, prev.qualify, r);
  const luck = (hash01(rv.ath.id, c.season, meet.key, 'q') - 0.5) * 8;
  return rv.ath.a.end + luck >= BASE_LEVEL[c.tier] + meet.lvl - 2;
}
/**
 * Whether a result in the round before qualified: by place in an event on the track; in cross country
 * with the team, as an at-large team, or as an individual.
 * @param {Career} c @param {Rival} rv @param {Meet} prev @param {import('./f2types.js').Qualify} q
 * @param {{ place: number, ev: number | null, tp: number | null }} r
 */
function madeIt(c, rv, prev, q, r) {
  let cap = typeof q.top === 'object' ? undefined : q.top;
  if (typeof q.top === 'object' && r.ev !== null) cap = q.top[r.ev]; // per event on the track
  if (prev.track) return r.place <= (cap ?? 3);
  if (inNats(c, prev.key, rv)) return true;
  if (q.teams && r.tp && r.tp <= q.teams) return true;
  if (!q.field && q.atLarge && r.tp && K.pollRank(c, rv.team.id) <= q.atLarge) return true;
  return r.place <= (q.indiv ?? 0) * (q.atLarge ? 3 : 1);
}
/** Is a rival's college among the teams through to nationals? @param {Career} c @param {string} key the round before @param {Rival} rv */
const inNats = (c, key, rv) => String(c.qual[`${key}In`] ?? '').split(',').includes(rv.team.id);
/**
 * Whether a rival's whole team is at a qualifiers-only meet (otherwise they run as an individual).
 * @param {Career} c @param {Rival} rv @param {Meet} meet
 */
function teamIn(c, rv, meet) {
  if (meet.from === 'england') return false; // (England's clubs, and a few guests from here)
  if (!meet.needs || c.tier === 'pro') return true; // national teams come whole
  if (inNats(c, meet.needs, rv)) return true;
  const teams = schedMeet(c, meet.needs)?.qualify?.teams;
  const tp = rv.res[`${c.season}:${meet.needs}`]?.tp;
  return !!(teams && tp && tp <= teams);
}

/**
 * The rivals who race this meet (deterministic: the hub's preview and race day agree).
 * @param {Career} c @param {Meet} meet
 */
export function attending(c, meet) {
  const rule = RULES[c.tier][meet.key];
  if (!rule || inJv(c, meet)) return []; // (they're in the varsity race)
  // a college rival in another division meets you only at open meets, never at a championship
  const has = c.tier === 'college' ? seasonHas(c) : null, divIn = (/** @type {string | null | undefined} */ id) => divOf(asIn(programById(id), has));
  const mine = c.tier === 'college' ? divIn(programById(c.prog) ? c.prog : c.team.id) : null;
  const closed = !!meet.champ || !!rule.need || !!rule.same || ['conf', 'tconf', 'iconf', 'regional', 'nationals', 'prenats'].includes(meet.key);
  return active(c).filter((rv) => {
    const p = rule[scopeOf(c, rv)] ?? 0;
    if (rv.team.id === c.team.id || p <= 0) return false;
    if (mine && closed && divIn(rv.team.id) !== mine) return false;
    if (meet.from === 'europe' && !EUROPE.includes(rv.ath.nation ?? '')) return false;
    if (rule.same === 'region' && rv.team.region !== c.team.region) return false;
    if (rule.same === 'half' && T.ncaaRegion(rv.team.region) !== T.ncaaRegion(c.team.region)) return false;
    if (p < 1 && hash01(rv.ath.id, c.season, meet.key) >= p) return false;
    // (a smaller race the same weekend as a big one: nobody is at both)
    if (meet.rather && hash01(rv.ath.id, c.season, meet.rather) < (RULES[c.tier][meet.rather]?.[scopeOf(c, rv)] ?? 0)) return false;
    const byRound = meet.st ? !!meet.needs : !!rule.need; // (a real state's rounds are always run through)
    return !byRound || qualified(c, rv, meet);
  });
}

/**
 * @typedef {K.Include} Entry @typedef {{ divKey: import('../sim/types.js').DivKey, level: number,
 *  strength?: Partial<Record<string, number>> | null, myTeam: Team, skip?: string[] | null, seen?: Set<string> | null }} XCOpts
 */
/**
 * Cross country: each rival comes with their team (teammates made for the day, as strong as the program), or alone
 * if only they qualified. US rivals at an international meet run for the US team, as you do. Adds to `include` (see
 * career.js buildMeet). `skip`: team ids whose rivals stay away (in a shared career, another player's school).
 * @param {Career} c @param {Meet} meet @param {Entry[]} include @param {RNG} rng @param {XCOpts} o
 */
export function includeXC(c, meet, include, rng, o) {
  for (const rv of attending(c, meet)) {
    if (o.skip?.includes(rv.team.id) || o.seen?.has(rv.ath.id)) continue;
    o.seen?.add(rv.ath.id);
    const usa = c.tier === 'pro' && scopeOf(c, rv) === 'usa', withYou = usa && !meet.clubs;
    const ex = include.find((x) => x.team.id === (withYou ? o.myTeam.id : rv.team.id));
    if (ex) ex.athletes.push(rv.ath);
    else if (withYou) continue; // the US team isn't in this field
    else if (!teamIn(c, rv, meet)) include.push({ team: rv.team, athletes: [rv.ath], indiv: true });
    else include.push({ team: rv.team, athletes: [rv.ath,
      ...teamMates(c, rv, include, rng, { ...o, clubs: !!meet.clubs || usa })] });
  }
  return include;
}
/**
 * A rival's teammates for the day: from the program's field, topped up with made-up runners.
 * @param {Career} c @param {Rival} rv @param {Entry[]} include @param {RNG} rng @param {XCOpts & { clubs: boolean }} o
 */
function teamMates(c, rv, include, rng, { divKey, level, strength = null, clubs }) {
  const n = (c.tier === 'pro' ? 6 : 7) - 1;
  const avoid = [rv.ath, ...include.flatMap((x) => x.athletes)];
  /** @type {import('../sim/types.js').Athlete[]} */
  let mates;
  try {
    const f = makeField(rng, { divKey, nTeams: 1, perTeam: n, level, ...(/^(hg|c)/.test(rv.team.id) ? { teams: [rv.team] } : { only: [rv.team.id] }), clubs, strength, avoid });
    mates = f.entrants.map((e) => e.ath);
  } catch { mates = []; }
  const book = new NameBook([...avoid, ...mates]);
  const nation = rv.ath.nation && rv.ath.nation !== 'USA' ? rv.ath.nation : null;
  for (let k = mates.length; k < n; k++) {
    mates.push(makeAthlete(rng, { sex: c.sex, level: level - 1 - k * 1.5, age: rv.ath.age, nation,
      region: rv.team.region, tier: c.tier, book }));
  }
  return mates;
}

/**
 * The rivals at a cross country meet as a team career sends them with the runner: whether they run for the US team
 *  (`usa`, as you do at a pro meet that isn't for clubs) or alone (`ind`). @param {Career} c @param {Meet} meet
 */
export function xcRivals(c, meet) {
  return attending(c, meet).map((rv) => ({ ath: rv.ath, team: rv.team,
    usa: c.tier === 'pro' && !meet.clubs && scopeOf(c, rv) === 'usa', ind: !teamIn(c, rv, meet) }));
}

/**
 * The race-preview list: the rivals in this race with your record against each.
 * @template {Race} R @param {Career} c @param {R} race @returns {R & { watch: Watch[] }}
 */
export function tagRace(c, race) {
  const ids = new Map(active(c).map((rv) => [rv.ath.id, rv]));
  const near = closest(c, race.runners.flatMap((r) => ids.get(r.ath.id) ?? []));
  const watch = race.runners.flatMap((r) => {
    const rv = ids.get(r.ath.id), h = c.h2h[r.ath.id];
    if (!rv) return [];
    return [{ id: r.ath.id, near: rv === near, nm: fullName(r.ath), sex: c.sex, style: styleText(rv), w: h?.w ?? 0, l: h?.l ?? 0,
      last: h?.last ? lastText(c, h, true) : null, said: saidText(c, r.ath.id, h?.said) }];
  });
  return Object.assign(race, { watch });
}
/**
 * @typedef {{ id: string, near?: boolean, nm: string, sex: string, style: string, w: number, l: number, last: string | null, said?: string }} Watch
 * near: the closest of them, the one the results talk about
 */

/**
 * A head-to-head result in a line: "You beat J. Reyes for the first time, by 2.1 s. 1–3 against her now."
 * @param {{ nm: string, sex: string, won: boolean, d: number, place: number, w: number, l: number, track: boolean }} x
 *   `w`/`l`: the record after this race
 */
function h2hLine({ nm, sex, won, d, place, w, l, track }) {
  const pr = sex === 'F' ? 'her' : 'him', by = gap(d, track), rec = `${w}–${l} against ${pr} now.`;
  const was = `${pr === 'her' ? 'she' : 'he'} was ${ordinal(place)}`;
  if (w + l === 1 && won) return `You beat your rival ${nm} by ${by} the first time you met (${was}).`;
  if (w + l === 1) return `Your rival ${nm} beat you by ${by} the first time you met, finishing ${ordinal(place)}.`;
  if (won && w === 1) return `You beat ${nm} for the first time, by ${by}. ${rec}`;
  if (won) return `You beat your rival ${nm} (${ordinal(place)}) by ${by}. ${rec}`;
  return `${nm} beat you by ${by}, finishing ${ordinal(place)}. ${rec}`;
}
/** A rival who only ran it as a tempo: nobody has beaten anybody. @param {string} nm */
const tempoLine = (nm) => `Your rival ${nm} ran it as a tempo, so it doesn't count between you.`;
/**
 * The same lines for a race just run, before it's recorded (the results screen).
 * @param {Race & { watch?: Watch[] }} race
 */
export function watchLines(race) {
  const P = race.runners.find((r) => r.ath.id === 'me');
  if (!P?.time || !race.watch?.length) return [];
  const track = !!race.course.track, me = P.time;
  return race.watch.filter((x) => x.near !== false).flatMap((x) => {
    const R = race.runners.find((r) => r.ath.id === x.id);
    if (!R?.time) return [];
    if (isTempo(race, R)) return [{ won: false, t: tempoLine(x.nm) }];
    const won = P.place < R.place;
    return [{ won, t: h2hLine({ nm: x.nm, sex: x.sex, won, d: Math.abs(R.time - me), place: R.place, w: x.w + +won,
      l: x.l + +!won, track }) }];
  });
}

// --- after the race -----------------------------------------------------------------------
/** @param {number} d @param {unknown} track */
const gap = (d, track) => (d >= 60 ? fmtTime(d, 0) : `${d.toFixed(track && d < 10 ? 2 : 1)} s`);
/** The last meeting in words. @param {{ sex: string }} c @param {H2H} h @param {boolean} [short] */
export function lastText(c, h, short = false) {
  const L = h.last;
  if (!L) return '';
  const lost = `Lost by ${gap(L.d, L.t)}`;
  const who = short ? `You won by ${gap(L.d, L.t)}` : `You beat ${pronoun(c)} by ${gap(L.d, L.t)}`;
  return `${L.won ? who : lost}, ${L.m}${L.ev ? ` ${eventName(L.ev)}` : ''} (S${L.s})`;
}
/** @param {H2H} h */
export const bestText = (h) => (h.best ? `${gap(h.best.d, h.best.t)} at the ${h.best.m} (S${h.best.s})` : '');

/**
 * After any race in your career: rivals' places (for qualifying), their PRs and best ratings, and the head-to-head with
 * every rival and teammate in it. Returns the line about your closest rival there.
 * @param {Career} c @param {Race} race @param {Meet} meet @param {number | null} [ev] the track event, if it was one
 */
export function afterRace(c, race, meet, ev = null) {
  const byId = new Map(active(c).map((rv) => [rv.ath.id, rv]));
  const teams = ev == null ? race.teamScores() : null;
  for (const R of race.runners) {
    const rv = byId.get(R.ath.id);
    if (rv && R.time) noteRival(c, rv, race, meet, { R, time: R.time, ev,
      tp: teams?.find((t) => t.teamId === R.teamId)?.place ?? null });
  }
  const P = race.runners.find((r) => r.ath.id === 'me');
  return P?.time ? h2hAfter(c, race, meet, ev, { P, time: P.time, byId }) : [];
}
/**
 * A rival's result: their place (for qualifying), PR and best rating.
 * @param {Career} c @param {Rival} rv @param {Race} race @param {Meet} meet
 * @param {{ R: import('./f2types.js').Runner, time: number, ev: number | null, tp: number | null }} x
 */
function noteRival(c, rv, race, meet, { R, time, ev, tp }) {
  // this season's rounds only
  rv.res = Object.fromEntries(Object.entries(rv.res).filter(([k]) => k.startsWith(c.season + ':')));
  rv.res[`${c.season}:${meet.key}`] = { place: R.place, ev, tp };
  if (ev != null && time < (rv.prs[ev]?.time ?? Infinity)) rv.prs[ev] = { time: +time.toFixed(2), s: c.season,
    meet: meet.name };
  const rt = ratingOf(race, R);
  if (rt && rt.pts > (rv.best?.pts ?? -Infinity)) rv.best = { pts: rt.pts, s: c.season, meet: meet.name };
}
/**
 * @param {Career} c @param {Race} race @param {Meet} meet @param {number | null} ev
 * @param {{ P: import('./f2types.js').Runner, time: number, byId: Map<string, Rival> }} me
 */
function h2hAfter(c, race, meet, ev, { P, time, byId }) {
  const mates = new Set(c.mates.map((m) => m.id)), track = ev != null;
  /** @type {string[]} */
  const lines = [], near = closest(c, race.runners.flatMap((R) => (R.time ? byId.get(R.ath.id) ?? [] : [])));
  for (const R of race.runners) {
    const rv = byId.get(R.ath.id);
    if (R === P || !R.time || (!rv && !mates.has(R.ath.id))) continue;
    if (isTempo(race, R)) { if (rv && rv === near) lines.push(tempoLine(fullName(R.ath))); continue; }
    const won = P.place < R.place, d = Math.abs(R.time - time);
    const h = countMeeting(c, R.ath, rv, { won, d, me: P.place, th: R.place, ev, m: meet.name });
    if (rv && rv === near) lines.push(h2hLine({ nm: fullName(R.ath), sex: c.sex, won, d, place: R.place, w: h.w, l: h.l, track }));
  }
  return lines;
}

/**
 * Count one meeting in the head-to-head record with a rival or teammate.
 * @param {Career} c @param {import('../sim/types.js').Athlete} ath @param {Rival | undefined} rv
 * @param {{ won: boolean, d: number, me: number, th: number, ev: number | null, m: string }} x
 */
function countMeeting(c, ath, rv, { won, d, me, th, ev, m }) {
  const h = (c.h2h[ath.id] ??= { w: 0, l: 0 });
  const t = ev == null ? {} : { t: /** @type {1} */ (1) };
  h.nm = fullName(ath); h.tm = (rv ? rv.team : c.team).name;
  if (h.k !== 'former') h.k = rv ? 'rival' : 'mate';
  if (won) h.w++; else h.l++;
  h.run = won ? (h.run ?? 0) + 1 : 0;
  delete h.said; // (you've met again: what was said has been answered)
  h.last = { s: c.season, m, won, d: +d.toFixed(2), me, th, ...(ev == null ? {} : { ev, ...t }) };
  if (won && d > (h.best?.d ?? -Infinity)) h.best = { d: +d.toFixed(2), s: c.season, m, ...t };
  return h;
}

/**
 * End of a season part: what rivals ran in races you weren't in (an outing in their best event, from their ratings), so
 *  their PRs are on the rivals panel. @param {Career} c
 */
export function endPart(c) {
  if (c.part !== 'track') return;
  for (const rv of active(c)) {
    try {
      const ev = T.rivalEvent(c, rv.ath, T.isIndoorSeason(c));
      const t = T.estimate(c, ev, rv.ath);
      if (!t) continue;
      const mark = +(t * (1 + 0.004 + hash01(rv.ath.id, c.season, ev) * 0.012)).toFixed(2);
      if (mark < (rv.prs[ev]?.time ?? Infinity)) rv.prs[ev] = { time: mark, s: c.season, meet: 'season best' };
    } catch (e) { console.warn('rival PR', e); }
  }
}

// --- for the screens ---------------------------------------------------------------------------
/** @type {Record<string, number | undefined>} */
const ORDER = { rival: 0, former: 1, mate: 2 };
/** Every runner you've raced more than once, rivals first, then by meetings. @param {Career} c @param {number} [min] */
export function h2hRows(c, min = 2) {
  return Object.entries(c.h2h).flatMap(([id, h]) => (h ? [{ id, ...h, n: h.w + h.l }] : []))
    .filter((h) => h.n >= min && h.nm)
    .sort((a, b) => (ORDER[a.k ?? ''] ?? 3) - (ORDER[b.k ?? ''] ?? 3) || b.n - a.n || b.w - a.w);
}
/** A rival's track PRs, by distance. @param {Rival} rv */
export const prList = (rv) => Object.entries(rv.prs).flatMap(([ev, p]) => (p ? [{ ev: +ev, time: p.time }] : []))
  .sort((a, b) => a.ev - b.ev);
/** @param {Rival} rv */
export const rivalOvr = (rv) =>
  ovr(/** @type {K.Attrs} */ (Object.fromEntries(Object.entries(rv.ath.a).map(([k, v]) => [k, Math.round(v)]))));
