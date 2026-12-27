// What a team career and a league leave behind when their save goes: every race, and what they came to. A runner's page is
// pastRunners.js, a coach's pastCoach.js; the list they are all kept in is pastStore.js.
import { allPast, keepPast } from './pastStore.js';
import { keepCareer } from './pastRunners.js';
import { teamBest } from './teamPast.js';

/** @typedef {import('./teamPast.js').Season} Season */
/** @typedef {{ v: 1, id: string, at: number, name: string, path: string[], color?: string, cut?: boolean }} Base */
/**
 * @typedef {[number, number, number, number | null, number, number | null, string, number, number | string]} MeetRow
 *   season, part (0 cross country, 1 indoor, 2 outdoor), meet (its place in `meets`), the team's place, of, score, the best result: who ('' a relay), place, event (0: cross country)
 * @typedef {Base & { kind: 'coach', seasons: number, wins: number, titles: number, hist: { s: number, team: string, goal: string, met: boolean, rank: number, trk?: boolean }[],
 *   honors: [number, number, string][], trophies: [string, number, number][], recs: [string, number | string, string, number, string, number][], people: [string, string, number, number, string][],
 *   meets: string[], res: MeetRow[] }} PastCoach honors: season, part, words. recs: event, time (or a mark as it reads), who, season, meet, decimals. people (a personal coach's): name, team, years, trophies, best
 * @typedef {Base & { kind: 'team', uid: string, seasons: number, races: number, sum: [number, string, number, number, string][], res: Season[] }} PastTeam sum: season, division, best place, of, meet
 * @typedef {Base & { kind: 'league', w: number, l: number, res: [number, string, string, number, number][] }} PastLeague res: season, meet, friend, your place, theirs
 * @typedef {PastCoach | PastTeam | PastLeague} PastOther
 */

// --- a team, a league
/** @param {import('./teamCareer.js').TeamRec} T @param {number} [now] @returns {PastTeam | null} */
export function pastTeam(T, now = Date.now()) {
  const id = `t${T.code}`, was = /** @type {PastTeam | undefined} */ (allPast().find((p) => p.id === id && p.kind === 'team'));
  // (back on a team left before: the seasons it has no more of)
  const res = [...(T.past ?? [])];
  for (const s of was?.res ?? []) { const i = res.findIndex((x) => x.s === s.s); if (i < 0) res.push(s); else if (res[i].res.length < s.res.length) res[i] = s; }
  res.sort((a, b) => a.s - b.s);
  if (!res.length) return null;
  return { v: 1, kind: 'team', id, at: now, name: T.def.name, path: [T.c.team.name], color: T.c.team.colors[0], uid: T.uid, seasons: res.length, races: res.reduce((n, s) => n + s.res.length, 0),
    sum: res.flatMap((s) => { const b = teamBest(s); return b ? [/** @type {PastTeam['sum'][number]} */ ([s.s, b.div, b.tp, b.nt, b.meet])] : []; }), res };
}
/** @param {import('./league.js').MyLeague} L @param {number} [now] @returns {PastLeague | null} */
export function pastLeague(L, now = Date.now()) {
  const id = `l${L.code}`, was = /** @type {PastLeague | undefined} */ (allPast().find((p) => p.id === id && p.kind === 'league'));
  const who = (/** @type {string} */ u) => { const e = L.cache?.entries[u]; return e ? `${e.first} ${e.last}` : 'A friend'; };
  /** @type {PastLeague['res']} */
  const mine = L.results.map((r) => [r.s, r.m, who(r.vs), r.me, r.th]), seen = new Set(mine.map((r) => JSON.stringify(r)));
  const res = [...(was?.res ?? []).filter((r) => !seen.has(JSON.stringify(r))), ...mine];
  return res.length ? { v: 1, kind: 'league', id, at: now, name: L.name, path: [], w: res.filter((r) => r[3] < r[4]).length, l: res.filter((r) => r[3] > r[4]).length, res } : null;
}

// --- kept as the save goes (after it has gone: that makes the room). False: there was nothing, or no room
export const keep = (/** @type {PastOther | null} */ p) => !!p && keepPast(/** @type {import('./pastStore.js').Kept} */ (p));
/** The team's seasons, and your runner's page. @param {import('./teamCareer.js').TeamRec} T */
export const keepTeam = (T) => [keep(pastTeam(T)), keepCareer(T.c)].some(Boolean);
/** @param {import('./league.js').MyLeague} L */
export const keepLeague = (L) => keep(pastLeague(L));

/** @param {any} p @returns {p is PastOther} */
const ok = (p) => typeof p.name === 'string' && Array.isArray(p.path) && ((p.kind === 'coach' && ['hist', 'honors', 'trophies', 'recs', 'people', 'meets'].every((k) => Array.isArray(p[k]))) || (p.kind === 'team' && Array.isArray(p.sum)) || p.kind === 'league');
/** The coaches, teams and leagues kept. @returns {PastOther[]} */
export const pastOthers = () => /** @type {unknown[]} */ (allPast()).filter(ok);
