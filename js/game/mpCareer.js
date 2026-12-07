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

import { RNG, store, ordinal, fmtTime } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import * as K from './career.js';
import * as W from './workouts.js';
import { tagColor, KIT_KEYS } from './multi.js';

const KEY = 'harrier.shared';
export const MAX_SHARED = 4;
let cur = null;

export function loadShared() {
  if (cur) return cur;
  const g = store.get(KEY);
  cur = g ? migrateShared(g) : null;
  return cur;
}
export const loadMpCareers = () => { const g = loadShared(); return g ? [g] : []; };
export const hasShared = () => !!loadShared();
export function saveShared(g = cur) { if (!g) return false; cur = g; return store.set(KEY, g); }
export function deleteShared() { cur = null; store.del(KEY); }
export const forgetShared = () => { cur = null; }; // tests: read the save again
// when one of these careers saves itself, the whole shared save is written
K.setSharedSave((c) => (cur && cur.players.some((x) => x.c === c) ? saveShared(cur) : false));

// Bring a save up to date. Never throws on odd data; returns null if it is no save.
export function migrateShared(g) {
  if (!g || typeof g !== 'object' || !Array.isArray(g.players)) return null;
  try {
    g.players = g.players.filter((x) => x && x.c).map((x, i) => {
      const c = K.migrateCareer(x.c);
      if (!c) return null;
      c.ath.id = 'me'; // (in case the page closed in the middle of a race)
      c.mp = { id: g.id, slot: i, fseed: g.seed }; // fseed: everyone's forecasts go by the save's seed
      return { slot: i, prof: typeof x.prof === 'string' ? x.prof : null, kit: KIT_KEYS.includes(x.kit) ? x.kit : KIT_KEYS[i], c };
    }).filter(Boolean);
    if (g.players.length < 2) return null;
    g.players.forEach((x, i) => { x.slot = i; x.c.mp.slot = i; });
    g.mode = g.mode === 'rivals' ? 'rivals' : 'team';
    g.round = g.round || 1;
    g.turn = Number.isInteger(g.turn) && g.turn >= 0 && g.turn < g.players.length ? g.turn : 0;
    g.turnStart = g.turnStart || 0;
    if (!g.ready || typeof g.ready !== 'object') g.ready = {};
  } catch (e) { console.error('shared career migration', e); return null; }
  return g;
}

// o: { mode: 'team' | 'rivals', region, seed, players: [{ prof, kit, first, last, sex, talent,
//      archetype, tactic, look, school }] }. On one team, everyone goes to the first player's school.
export function newShared(o) {
  const seed = o.seed ?? (Math.random() * 1e9) | 0;
  const region = HS_TEAMS[o.region] ? o.region : 'Northeast';
  const g = { v: 1, id: 'g' + (seed >>> 0).toString(36), seed, mode: o.mode === 'rivals' ? 'rivals' : 'team', region, round: 1, turn: 0, turnStart: 0, ready: {}, players: [] };
  o.players.slice(0, MAX_SHARED).forEach((p, i) => {
    const school = g.mode === 'team' ? o.players[0].school : p.school;
    const c = K.newCareer({ ...p, region, school, seed: seed + i * 7919, mp: { id: g.id, slot: i, fseed: seed } });
    c.profile = p.prof || null;
    g.players.push({ slot: i, prof: p.prof || null, kit: KIT_KEYS.includes(p.kit) ? p.kit : KIT_KEYS[i], c });
  });
  cur = g;
  saveShared(g);
  return g;
}

// --- turns ---------------------------------------------------------------------------------------
export function stage(c) {
  if (c.over) return 'over';
  if (c.phase) return 'phase';
  if (c.wi >= c.sched.length) return 'season-end';
  return 'week';
}
export const turnPlayer = (g) => g.players[g.turn];
export const nameOf = (x) => fullName(x.c.ath);
export const allOver = (g) => g.players.every((x) => x.c.over);

// the race a player is entered in this week, if it is one that others could be in with them:
// same season, week, meet, course and division (track meets are raced one player at a time)
export function groupKey(c) {
  if (stage(c) !== 'week') return null;
  const e = K.current(c);
  if (!e || e.type !== 'meet' || e.meet.track || K.meetSkipped(c, e)) return null;
  return [c.season, e.week, e.meet.key, e.meet.course, K.divFor(c.tier, c.sex)].join('|');
}
// the other players in the same race this week
export function partners(g, x) {
  const k = groupKey(x.c);
  return k ? g.players.filter((y) => y !== x && !y.c.over && groupKey(y.c) === k) : [];
}
// A player has set up their week and is ready to race. Returns everyone in the race once they
// are all ready, or null while someone still has to take their turn.
export function setReady(g, x) {
  const k = groupKey(x.c);
  if (!k) return null;
  g.ready[x.slot] = k;
  const grp = [x, ...partners(g, x)].sort((a, b) => a.slot - b.slot);
  saveShared(g);
  return grp.every((y) => g.ready[y.slot] === k) ? grp : null;
}
export const isReady = (g, x) => !!g.ready[x.slot] && g.ready[x.slot] === groupKey(x.c);
// a turn is over once the player's week has been played (or their career has ended)
export const turnDone = (g, x = turnPlayer(g)) => !!x.c.over || (x.c.weeks || 0) > (g.turnStart || 0) || isReady(g, x);
// on to the next player who still has a career; a new round after the last one
export function endTurn(g) {
  const n = g.players.length;
  for (let k = 0; k < n; k++) {
    g.turn++;
    if (g.turn >= n) { g.turn = 0; g.round++; for (const s of Object.keys(g.ready)) { const p = g.players[+s]; if (!p || g.ready[s] !== groupKey(p.c)) delete g.ready[s]; } }
    if (!g.players[g.turn].c.over) break;
  }
  g.turnStart = turnPlayer(g).c.weeks || 0;
  saveShared(g);
  return turnPlayer(g);
}

// --- a race with several of the players in it -------------------------------------------------------
// While the race is built and run, player i's athlete is 'h' + slot; while one career records
// it, that career's athlete is 'me' (as the career code expects) and the rest stay 'h' + slot.
function asMe(grp, x, fn) {
  for (const y of grp) y.c.ath.id = y === x ? 'me' : 'h' + y.slot;
  return fn();
}
const restore = (grp) => { for (const y of grp) y.c.ath.id = 'me'; };

// The race for a group (after each has had K.advanceWeek). The players are runners 'h' + slot,
// with their name tags, profiles and kits.
export function buildShared(grp, meet) {
  const [lead, ...rest] = grp;
  let race;
  try {
    race = asMe(grp, lead, () => K.buildMeet(lead.c, meet, { more: rest.map((x) => ({ c: x.c, rng: new RNG(x.c.seed + x.c.season * 1009 + x.c.wi * 31 + 7) })) }));
    for (const x of rest) asMe(grp, x, () => W.applyWarmup(x.c, K.applyRaceHurt(x.c, race)));
  } finally { restore(grp); }
  for (const y of grp) y.c.ath.id = 'h' + y.slot;
  for (const r of race.runners) {
    const x = grp.find((y) => y.c.ath === r.ath);
    if (!x) continue;
    r.pid = 'slot' + x.slot; r.prof = x.prof; r.pname = nameOf(x); r.tag = tagColor(x.kit);
  }
  race.shared = true;
  return race;
}

// Record the race in each player's career and move each of them on a week. Returns each
// player's lines and whether their season is over.
export function recordShared(g, grp, race, meet) {
  const out = [];
  try {
    for (const x of grp) {
      const res = asMe(grp, x, () => K.recordMeet(x.c, race, meet));
      const P = race.runners.find((r) => r.ath === x.c.ath);
      const lines = [];
      if (P?.time) lines.push({ t: `${ordinal(P.place)} of ${race.runners.length} in ${fmtTime(P.time)}.`, k: P.place <= 3 ? 'good' : '' });
      for (const y of grp) {
        if (y === x) continue;
        const Q = race.runners.find((r) => r.ath === y.c.ath);
        if (P?.time && Q?.time) { const gap = Math.abs(Q.time - P.time), won = P.place < Q.place; lines.push({ t: gap < 0.05 ? (won ? `Beat ${nameOf(y)} on the line.` : `${nameOf(y)} got you on the line.`) : won ? `Beat ${nameOf(y)} by ${gap.toFixed(1)} s.` : `${nameOf(y)} was ${gap.toFixed(1)} s ahead.`, k: won ? 'good' : '' }); }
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
