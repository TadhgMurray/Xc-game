// A shared career: two to four athletes, one per player, played on one device. Each athlete is
// an ordinary career (career.js) kept inside this save. Players take turns: each week every
// player sets up their own week; when two or more of them are entered in the same cross
// country race, it waits until they have all had their turn and is then raced together, one
// race with all of them in it, and recorded in each career.
//
// Teams: on the same team (one school) or on rival teams (a school each, in the same region,
// so they meet at most of the same meets). College and the pros are each player's own choice.
// Track meets are raced one player at a time.
//
// No DOM here, so the tests can import it.

import { RNG, store, ordinal, fmtTime, gapS } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { hsRegion } from './regions.js';
import * as K from './career.js';
import * as W from './workouts.js';
import { tagColor, KIT_KEYS } from './multi.js';
import { rec } from './netCheck.js';

/**
 * @typedef {import('./career.js').Career} Career
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').RaceLike} RaceLike
 * @typedef {{slot:number, prof:string|null, kit:string, c:Career}} Player one player and their career
 * @typedef {{v:1, id:string, seed:number, mode:'team'|'rivals', region:string, round:number, turn:number,
 *   turnStart:number, ready:Record<number, string>, players:Player[]}} Shared
 *   `ready`: by slot, the race (groupKey) each player has set their week up for
 * @typedef {RaceLike & {shared?:boolean}} SharedRace
 * @typedef {RaceLike['runners'][number] & {pid?:string, prof?:string|null, pname?:string, tag?:string}} SharedRunner
 */

const KEY = 'harrier.shared';
export const MAX_SHARED = 4;
/** @type {Shared|null} */
let cur = null;

export function loadShared() {
  if (cur) return cur;
  const g = store.get(KEY);
  cur = g ? migrateShared(g) : null;
  return cur;
}
export const loadMpCareers = () => { const g = loadShared(); return g ? [g] : []; };
export const hasShared = () => !!loadShared();
export function saveShared(g = cur) {
  if (!g) return false;
  cur = g;
  return store.set(KEY, { ...g, players: g.players.map((p) => ({ ...p, c: K.packCareer(p.c) })) }); // (careers packed: career.js)
}
export function deleteShared() { cur = null; store.del(KEY); }
export const forgetShared = () => { cur = null; }; // tests: read the save again
// when one of these careers saves itself, the whole shared save is written
K.setSharedSave((c) => (cur?.players.some((x) => x.c === c) ? saveShared(cur) : false));

/** @param {unknown} k @param {number} i */
const kitFor = (k, i) => (typeof k === 'string' && KIT_KEYS.includes(k) ? k : KIT_KEYS[i]);
// Bring a save up to date. Never throws on odd data; returns null if it is no save.
/** @param {unknown} x @returns {Shared|null} */
export function migrateShared(x) {
  const g = rec(x);
  if (!g || !Array.isArray(g.players)) return null;
  try {
    const id = /** @type {string} */ (g.id), seed = /** @type {number} */ (g.seed);
    const players = g.players.map(rec).filter((p) => !!p?.c).map((p, i) => {
      const c = K.migrateCareer(p?.c);
      if (!c) return null;
      c.ath.id = 'me'; // (in case the page closed in the middle of a race)
      c.mp = { id, slot: i, fseed: seed }; // fseed: everyone's forecasts go by the save's seed
      return { slot: i, prof: typeof p?.prof === 'string' ? p.prof : null, kit: kitFor(p?.kit, i), c };
    }).filter((p) => p !== null);
    g.players = players;
    if (players.length < 2) return null;
    players.forEach((p, i) => { p.slot = i; if (p.c.mp && 'slot' in p.c.mp) p.c.mp.slot = i; });
    g.mode = g.mode === 'rivals' ? 'rivals' : 'team';
    // (before the Nike regions: an old West is where the first player's school is now)
    if (hsRegion(g.region) !== g.region) g.region = hsRegion(players[0].c.region) ?? 'California';
    g.round = Number(g.round) || 1;
    g.turn = Number.isInteger(g.turn) && Number(g.turn) >= 0 && Number(g.turn) < players.length ? g.turn : 0;
    g.turnStart = Number(g.turnStart) || 0;
    if (!rec(g.ready)) g.ready = {};
  } catch (e) { console.error('shared career migration', e); return null; }
  return /** @type {Shared} */ (g);
}

/**
 * @typedef {Omit<Parameters<typeof K.newCareer>[0], 'region'|'school'|'seed'|'mp'>
 *   & {prof?:string|null, kit?:string, school:(string|number)[]}} NewPlayer
 */
// On one team, everyone goes to the first player's school.
/** @param {{mode?:string, region:string, seed?:number, players:NewPlayer[]}} o */
export function newShared(o) {
  const seed = o.seed ?? (Math.random() * 1e9) | 0;
  const region = hsRegion(o.region) ?? 'Northeast';
  /** @type {Shared} */
  const g = {
    v: 1, id: 'g' + (seed >>> 0).toString(36), seed, mode: o.mode === 'rivals' ? 'rivals' : 'team', region,
    round: 1, turn: 0, turnStart: 0, ready: {}, players: [],
  };
  o.players.slice(0, MAX_SHARED).forEach((p, i) => {
    const school = g.mode === 'team' ? o.players[0].school : p.school;
    const c = K.newCareer({ ...p, region, school, seed: seed + i * 7919, mp: { id: g.id, slot: i, fseed: seed } });
    c.profile = p.prof ?? null;
    g.players.push({ slot: i, prof: p.prof ?? null, kit: kitFor(p.kit, i), c });
  });
  cur = g;
  saveShared(g);
  return g;
}

// --- turns ---------------------------------------------------------------------------------------
/** @param {Career} c @returns {'over'|'phase'|'season-end'|'week'} */
function stage(c) {
  if (c.over) return 'over';
  if (c.phase) return 'phase';
  return c.wi >= c.sched.length ? 'season-end' : 'week';
}
/** @param {Shared} g */
export const turnPlayer = (g) => g.players[g.turn];
/** @param {Player} x */
const nameOf = (x) => fullName(x.c.ath);
/** @param {Shared} g */
export const allOver = (g) => g.players.every((x) => x.c.over);

// the race a player is entered in this week, if it is one that others could be in with them:
// same season, week, meet, course and division (track meets are raced one player at a time)
/** @param {Career} c */
function groupKey(c) {
  if (stage(c) !== 'week') return null;
  const e = K.current(c);
  if (e?.type !== 'meet' || e.meet.track || K.meetSkipped(c, e)) return null;
  return [c.season, e.week, e.meet.key, e.meet.course, K.divFor(c.tier, c.sex)].join('|');
}
// the other players in the same race this week
/** @param {Shared} g @param {Player} x */
export function partners(g, x) {
  const k = groupKey(x.c);
  return k ? g.players.filter((y) => y !== x && !y.c.over && groupKey(y.c) === k) : [];
}
// A player has set up their week and is ready to race. Returns everyone in the race once they
// are all ready, or null while someone still has to take their turn.
/** @param {Shared} g @param {Player} x */
export function setReady(g, x) {
  const k = groupKey(x.c);
  if (!k) return null;
  g.ready[x.slot] = k;
  const grp = [x, ...partners(g, x)].sort((a, b) => a.slot - b.slot);
  saveShared(g);
  return grp.every((y) => g.ready[y.slot] === k) ? grp : null;
}
/** @param {Shared} g @param {Player} x */
export const isReady = (g, x) => !!g.ready[x.slot] && g.ready[x.slot] === groupKey(x.c);
// a turn is over once the player's week has been played (or their career has ended)
/** @param {Shared} g @param {Player} [x] */
export const turnDone = (g, x = turnPlayer(g)) => !!x.c.over || (x.c.weeks ?? 0) > g.turnStart || isReady(g, x);
// on to the next player who still has a career; a new round after the last one
/** @param {Shared} g */
export function endTurn(g) {
  const n = g.players.length;
  for (let k = 0; k < n; k++) {
    g.turn++;
    if (g.turn >= n) { g.turn = 0; g.round++; forgetStale(g); }
    if (!g.players[g.turn].c.over) break;
  }
  g.turnStart = turnPlayer(g).c.weeks ?? 0;
  saveShared(g);
  return turnPlayer(g);
}
// a new round: players no longer ready for the race they were
/** @param {Shared} g */
function forgetStale(g) {
  for (const s of Object.keys(g.ready).map(Number)) {
    const p = g.players.at(s);
    if (!p || g.ready[s] !== groupKey(p.c)) delete g.ready[s];
  }
}

// --- a race with several of the players in it -------------------------------------------------------
// While the race is built and run, player i's athlete is 'h' + slot; while one career records
// it, that career's athlete is 'me' (as the career code expects) and the rest stay 'h' + slot.
/** @template T @param {Player[]} grp @param {Player} x @param {() => T} fn @returns {T} */
function asMe(grp, x, fn) {
  for (const y of grp) y.c.ath.id = y === x ? 'me' : 'h' + y.slot;
  return fn();
}
/** @param {Player[]} grp */
const restore = (grp) => { for (const y of grp) y.c.ath.id = 'me'; };

/** @param {Player[]} rest the group but for its first */
const moreOf = (rest) => rest.map((x) => ({ c: x.c, rng: new RNG(x.c.seed + x.c.season * 1009 + x.c.wi * 31 + 7) }));
/** the group's race, all but built, on copies of the careers @param {Player[]} grp @param {Meet} meet */
export function sharedSetup(grp, meet) {
  const own = grp.map((y) => ({ ...y, c: structuredClone(y.c) })), [lead, ...rest] = own;
  return asMe(own, lead, () => K.meetSetup(lead.c, meet, { more: moreOf(rest) }));
}
// The race for a group (after each has had K.advanceWeek). The players are runners 'h' + slot,
// with their name tags, profiles and uniforms.
/** @param {Player[]} grp @param {Meet} meet */
export function buildShared(grp, meet) {
  const [lead, ...rest] = grp;
  const more = moreOf(rest);
  /** @type {SharedRace} */
  let race;
  try {
    race = asMe(grp, lead, () => K.buildMeet(lead.c, meet, { more }));
    for (const x of rest) asMe(grp, x, () => W.applyWarmup(x.c, K.applyRaceHurt(x.c, race)));
  } finally { restore(grp); }
  for (const y of grp) y.c.ath.id = 'h' + y.slot;
  for (const r of /** @type {SharedRunner[]} */ (race.runners)) {
    const x = grp.find((y) => y.c.ath === r.ath);
    if (!x) continue;
    r.pid = 'slot' + x.slot; r.prof = x.prof; r.pname = nameOf(x); r.tag = tagColor(x.kit);
  }
  race.shared = true;
  const { award } = race.cfg;
  if (award) award.keeps = Object.fromEntries(grp.map((y) => [`h${y.slot}`, `c${y.c.seed}:${y.c.season}`]));
  return race;
}

/** @param {Player} y @param {number} gap @param {boolean} won @returns {string} you against another player */
function vsLine(y, gap, won) {
  if (gap < 0.05) return won ? `Beat ${nameOf(y)} on the line.` : `${nameOf(y)} got you on the line.`;
  return won ? `Beat ${nameOf(y)} by ${gapS(gap)}.` : `${nameOf(y)} was ${gapS(gap)} ahead.`;
}
// Record the race in each player's career and move each of them on a week. Returns each
// player's lines and whether their season is over.
/** @param {Shared} g @param {Player[]} grp @param {RaceLike} race @param {Meet} meet */
export function recordShared(g, grp, race, meet) {
  /** @type {{x:Player, lines:{t:string, k?:string}[], res:K.MeetOutcome, st?:ReturnType<typeof K.nextWeek>}[]} */
  const out = [];
  try {
    for (const x of grp) {
      const res = asMe(grp, x, () => K.recordMeet(x.c, race, meet));
      const P = race.runners.find((r) => r.ath === x.c.ath);
      const lines = [];
      if (P?.time) {
        const t = `${ordinal(P.place)} of ${race.runners.length} in ${fmtTime(P.time)}.`;
        lines.push({ t, k: P.place <= 3 ? 'good' : '' });
      }
      for (const y of grp) {
        const Q = y === x ? null : race.runners.find((r) => r.ath === y.c.ath);
        if (!P?.time || !Q?.time) continue;
        const won = P.place < Q.place;
        lines.push({ t: vsLine(y, Math.abs(Q.time - P.time), won), k: won ? 'good' : '' });
      }
      lines.push(...res.lines.map((t) => ({ t })));
      out.push({ x, lines, res });
    }
  } finally { restore(grp); }
  for (const o of out) {
    delete g.ready[o.x.slot];
    o.st = K.nextWeek(o.x.c);
  }
  saveShared(g);
  return out;
}
