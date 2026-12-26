// Leagues: friends who each play their own career, on their own devices, join one with a code.
// Each member publishes their current athlete (name, team, ratings, form, where they are in the
// season). When your career has a meet a friend would plausibly be at, their athlete is in the
// field, raced by the computer on their real ratings. Results against league friends are kept
// and published, and make up the league table and head-to-heads.
//
// This file is the game side, with no network and no DOM: what an entry is, checking entries
// that arrive, putting friends in fields, and the table. js/ui/league.js does the talking.


import { store, hashStr } from '../util.js';
import { HS_TEAMS } from '../data/names.js';
import { NCAA_REGIONS } from './programs.js';
import { freshness } from './training.js';
import * as K from './career.js';
import { rec, at, cleanText, hex, num, ATTR, tacticOf, cleanLook, okCode, makeCode, cleanCode } from './netCheck.js';

/**
 * @typedef {import('./career.js').Career} Career
 * @typedef {import('./career.js').Athlete} Athlete
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').Team} Team
 * @typedef {import('./career.js').Tier} Tier
 * @typedef {import('./career.js').Sex} Sex
 * @typedef {import('./career.js').Attrs} Attrs
 * @typedef {import('./career.js').Include} Include
 * @typedef {import('./career.js').RaceLike} RaceLike
 * @typedef {{w:number, k:string, c:string}} NextMeet a meet coming up: its week, key and course
 * @typedef {{v:1, first:string, last:string, sex:Sex, age:number, tier:Tier, region:string|null|undefined,
 *   team:Team, a:Attrs, tactic:import('../sim/types.js').Tactic, look:import('../sim/types.js').Look, form:number, s:number, w:number,
 *   part:string, nx:NextMeet[], at:number}} LeagueEntry a member's runner, as they publish it
 * @typedef {{s:number, w:number, k:string, m:string, vs:string, me:number, th:number, d:number, live:boolean,
 *   at:number}} LeagueResult a race against a friend: your place (`me`) and theirs (`th`), the gap `d`
 * @typedef {{code:string, name:string, members:string[], entries:Record<string, LeagueEntry>,
 *   results:Record<string, LeagueResult[]>}} League
 * @typedef {{code:string, name:string, uid:string, cache:League|null, at:number, results:LeagueResult[]}} MyLeague
 *   one this device is in (`uid`: my account id)
 */

const KEY = 'harrier.leagues';
export const MAX_LEAGUES = 6;
const MAX_RESULTS = 120;

// --- the leagues this device is in ----------------------------------------------------------------
/** @returns {{list:MyLeague[]}} */
export function loadLeagues() {
  const s = rec(store.get(KEY));
  const list = /** @type {MyLeague[]} */ (Array.isArray(s?.list) ? s.list.filter((x) => okCode(rec(x)?.code)) : []);
  for (const x of list) {
    if (!Array.isArray(x.results)) x.results = [];
    x.name = cleanText(x.name, 'League');
  }
  return { list };
}
/** @param {{list:MyLeague[]}} s */
export const saveLeagues = (s) => store.set(KEY, s);
export { cleanCode, makeCode as makeLeagueCode };
/** @param {string} code @param {string} name @param {string} uid */
export function addLeague(code, name, uid) {
  const s = loadLeagues();
  if (!s.list.some((x) => x.code === code)) {
    s.list.push({ code, name: cleanText(name, 'League'), uid, cache: null, at: 0, results: [] });
  }
  saveLeagues(s);
  return s;
}
/** @param {string} code */
export function dropLeague(code) {
  const s = loadLeagues();
  s.list = s.list.filter((x) => x.code !== code);
  saveLeagues(s);
}

// --- entries --------------------------------------------------------------------------------------
/** @param {Career} c */
const regionOf = (c) => (c.tier === 'college' ? c.team.region ?? c.region : c.region);
// What a career publishes to its leagues.
/** @param {Career|null|undefined} c @returns {LeagueEntry|null} */
export function entryFromCareer(c) {
  if (!c?.ath) return null;
  const e = c.sched.at(c.wi), team = c.team;
  const nx = c.sched.slice(c.wi)
    .flatMap((x) => (x.type === 'meet' && !x.meet.track ? [{ w: x.week, k: x.meet.key, c: x.meet.course }] : []))
    .slice(0, 4);
  return {
    v: 1, first: c.ath.first, last: c.ath.last, sex: c.sex, age: c.ath.age, tier: c.tier, region: regionOf(c),
    team: { id: team.id, name: team.name, short: team.short, colors: team.colors, kitStyle: team.kitStyle ?? 'plain' },
    a: /** @type {Attrs} */ (Object.fromEntries(ATTR.map((k) => [k, Math.round(c.ath.a[k])]))),
    tactic: c.ath.tactic, look: c.ath.look, form: +freshness(c.ath).toFixed(4), s: c.season, w: e?.week ?? 0,
    part: c.part, nx, at: Date.now(),
  };
}
const KITS = ['plain', 'sash', 'band', 'stripe', 'hoops'];
/** @param {unknown} x @returns {Attrs|null} */
function cleanAttrs(x) {
  /** @type {Partial<Attrs>} */
  const a = {};
  for (const k of ATTR) { a[k] = Math.round(num(rec(x)?.[k], 15, 99, NaN)); if (!isFinite(a[k])) return null; }
  return /** @type {Attrs} */ (a);
}
/** @param {string} id @param {Record<string, unknown>} t @returns {Team} */
function cleanTeam(id, t) {
  const cols = Array.isArray(t.colors) ? t.colors : [];
  const ok = typeof t.kitStyle === 'string' && KITS.includes(t.kitStyle);
  const kit = ok ? /** @type {Team['kitStyle']} */ (t.kitStyle) : 'plain';
  return {
    id, name: cleanText(t.name, 'Club'), short: cleanText(t.short, 'CLB', 4).toUpperCase(),
    colors: [hex(cols[0], '#555555'), hex(cols[1], '#ffffff')], kitStyle: kit,
  };
}
/** @param {unknown} x @returns {NextMeet[]} */
const cleanNext = (x) => (Array.isArray(x) ? x.slice(0, 4) : []).flatMap((y) => {
  const m = rec(y);
  if (typeof m?.k !== 'string') return [];
  return [{ w: Math.round(num(m.w, 0, 60, 0)), k: m.k.slice(0, 24), c: String(m.c ?? '').slice(0, 24) }];
});
// Check an entry that came from the network. Returns null if it isn't one.
/** @param {unknown} x @returns {LeagueEntry|null} */
export function cleanEntry(x) {
  const e = rec(x), t = rec(e?.team);
  if (e?.v !== 1 || !e.a || !t) return null;
  const sex = e.sex === 'F' || e.sex === 'M' ? e.sex : null;
  const tier = TIERS.find((k) => k === e.tier);
  const a = cleanAttrs(e.a), tid = okTeamId(t.id);
  if (!sex || !tier || !a || !tid) return null;
  const region = typeof e.region === 'string' && (Object.hasOwn(HS_TEAMS, e.region) || NCAA_REGIONS.includes(e.region)) ? e.region : null;
  return {
    v: 1, first: cleanText(e.first, 'Runner', 16), last: cleanText(e.last, 'Runner', 18), sex, tier,
    age: Math.round(num(e.age, 13, 45, 18)), region, team: cleanTeam(tid, t), a, tactic: tacticOf(e.tactic),
    look: cleanLook(e.look, sex),
    form: num(e.form, -0.1, 0.1, 0), s: Math.round(num(e.s, 1, 99, 1)), w: Math.round(num(e.w, 0, 60, 0)),
    part: e.part === 'track' ? 'track' : 'xc', nx: cleanNext(e.nx), at: num(e.at, 0, 1e14, 0),
  };
}
/** @type {Tier[]} */
const TIERS = ['hs', 'college', 'pro'];
/** @param {unknown} id */
const okTeamId = (id) => (typeof id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(id) ? id : null);
/** @param {unknown} u */
const okUid = (u) => typeof u === 'string' && /^[A-Za-z0-9_:.-]{2,80}$/.test(u);
// A league as read back: members' entries cleaned, results checked
/** @param {unknown} x @param {string} code @returns {League} */
export function cleanLeague(x, code) {
  const L = rec(x);
  /** @type {League} */
  const out = { code, name: cleanText(L?.name, 'League'), members: [], entries: {}, results: {} };
  if (!L) return out;
  const entries = rec(L.entries), results = rec(L.results);
  out.members = (Array.isArray(L.members) ? L.members : []).filter(okUid).slice(0, 24);
  for (const u of out.members) {
    const e = cleanEntry(entries?.[u]);
    if (e) out.entries[u] = e;
    const r = results?.[u];
    if (Array.isArray(r)) out.results[u] = r.slice(-MAX_RESULTS).map(cleanResult).filter((y) => y !== null);
  }
  return out;
}
/** My results as this device has them and as the league has them, in one: some may be from another device, or from before this
 * one left the league and came back. Oldest first. @param {LeagueResult[]} mine @param {LeagueResult[]} theirs */
export function mergeResults(mine, theirs) {
  const all = new Map([...theirs, ...mine].map((r) => [[r.vs, r.s, r.k, r.at].join('|'), r]));
  return [...all.values()].sort((a, b) => a.at - b.at).slice(-MAX_RESULTS);
}
/** @param {unknown} x @returns {LeagueResult|null} */
function cleanResult(x) {
  const r = rec(x);
  if (typeof r?.vs !== 'string' || typeof r.k !== 'string') return null;
  const me = Math.round(num(r.me, 1, 999, 0)), th = Math.round(num(r.th, 1, 999, 0));
  if (!me || !th || me === th) return null;
  return {
    s: Math.round(num(r.s, 1, 99, 1)), w: Math.round(num(r.w, 0, 60, 0)), k: r.k.slice(0, 24), m: cleanText(r.m, '', 60),
    vs: r.vs.slice(0, 80), me, th, d: +num(r.d, 0, 3600, 0).toFixed(2), live: !!r.live, at: num(r.at, 0, 1e14, 0),
  };
}

// --- friends in your fields -------------------------------------------------------------------------
// The athlete a league entry stands for. Their id is fixed for the account, so a friend is the
// same runner from one race to the next.
/** @param {string} uid */
export const leagueId = (uid) => 'lg' + hashStr(String(uid)).toString(36);
/** @param {LeagueEntry} e @param {string} uid @returns {Athlete} the race reads these fields */
const leagueAthlete = (e, uid) => /** @type {Athlete} */ (/** @type {unknown} */ ({
  id: leagueId(uid), first: e.first, last: e.last, sex: e.sex, age: e.age, nation: e.tier === 'pro' ? 'USA' : null,
  a: { ...e.a }, pot: e.a.end, tactic: e.tactic, look: { ...e.look }, fitness: 0.5, fatigue: 0.2, injury: 0,
  league: uid,
}));
// Would this friend plausibly be at this meet? Same level and sex; in high school the same
// region unless it's a championship or a big invitational; in college the same region or a
// big meet; the pros meet everywhere.
/** @param {Career} c @param {Meet} meet @param {LeagueEntry|null|undefined} e */
export function plausible(c, meet, e) {
  if (e?.tier !== c.tier || e.sex !== c.sex || e.part !== 'xc' || meet.track) return false;
  if (c.tier === 'pro') return true;
  return !!meet.champ || !!meet.big || meet.key === 'nationals' || meet.pool === 'best' || e.region === regionOf(c);
}
// friends from every league this device is in (one athlete per account)
/** @returns {Map<string, LeagueEntry>} */
export function leagueFriends(s = loadLeagues()) {
  const out = new Map();
  for (const L of s.list) {
    for (const [uid, e] of Object.entries(L.cache?.entries ?? {})) if (uid !== L.uid && !out.has(uid)) out.set(uid, e);
  }
  return out;
}
// A friend racing this meet live (js/ui/leagueLive.js): their entry as they sent it just now,
// and in the race whether or not the rules above would put them there.
/** @type {{uid:string, e:LeagueEntry}|null} */
let liveFriend = null;
/** @param {string|null} uid @param {LeagueEntry|null} [e] */
export const setLive = (uid, e = null) => { liveFriend = uid && e ? { uid, e } : null; };
// Put the friends who would be at this meet into the field (as individuals, with their team's
// colors; at your own school, as your teammate).
/**
 * @param {Career} c @param {Meet} meet @param {Include[]} include @param {{team?:Team}} [o]
 * @param {Map<string, LeagueEntry>} [friends]
 */
export function includeFriends(c, meet, include, { team } = {}, friends = leagueFriends()) {
  if (c.coached || c.mp) return [];
  const added = [];
  if (liveFriend) friends = new Map([...friends, [liveFriend.uid, liveFriend.e]]);
  for (const [uid, e] of friends) {
    if (!(liveFriend?.uid === uid || plausible(c, meet, e))) continue;
    const ath = leagueAthlete(e, uid);
    if (include.some((x) => x.athletes.some((a) => a.id === ath.id))) continue;
    addFriend(include, e, ath, team);
    added.push(uid);
  }
  return added;
}
// a friend with their team's runners, or (at your own school) yours; else on their own
/** @param {Include[]} include @param {LeagueEntry} e @param {Athlete} ath @param {Team} [team] */
function addFriend(include, e, ath, team) {
  const extra = { [ath.id]: { freshness: e.form } };
  const mine = team?.id === e.team.id ? include.find((x) => x.team.id === team.id) : undefined;
  const same = include.find((x) => x.team.id === e.team.id) ?? mine;
  if (same) { same.athletes.push(ath); same.extra = { ...same.extra, ...extra }; }
  else include.push({ team: { ...e.team, region: e.region ?? undefined }, athletes: [ath], indiv: true, extra });
}
// After a career meet: a result against each friend who was in it
/** @param {Career} c @param {RaceLike & {live?:boolean}} race @param {Meet} meet */
function noteLeagueRace(c, race, meet, s = loadLeagues()) {
  if (c.coached || c.mp || !s.list.length) return 0;
  const P = race.runners.find((r) => r.ath.id === 'me');
  if (!P?.time) return 0;
  const base = { s: c.season, w: K.current(c)?.week ?? 0, k: meet.key, m: meet.name };
  let k = 0;
  for (const R of race.runners) {
    const uid = /** @type {{league?:string}} */ (R.ath).league;
    if (!uid || !R.time) continue;
    const d = +Math.abs(R.time - P.time).toFixed(2);
    k += noteResult(s.list, { ...base, vs: uid, me: P.place, th: R.place, d, live: !!race.live, at: 0 });
  }
  if (k) saveLeagues(s);
  return k;
}
// the result in each league the friend is in
/** @param {MyLeague[]} list @param {LeagueResult} res */
function noteResult(list, res) {
  let k = 0;
  for (const L of list) {
    if (L.cache && !L.cache.members.includes(res.vs)) continue;
    L.results.push({ ...res, at: Date.now() });
    if (L.results.length > MAX_RESULTS) L.results.splice(0, L.results.length - MAX_RESULTS);
    k++;
  }
  return k;
}
K.hooks.field = (c, meet, include, o) => {
  try { includeFriends(c, meet, include, o); } catch (e) { console.warn('league', e); }
};
K.hooks.recorded = (c, race, meet) => {
  try { noteLeagueRace(c, race, meet); } catch (e) { console.warn('league', e); }
};

// --- the table ---------------------------------------------------------------------------------------
/** a meeting's name, the same from both sides @param {string} u whose result it is @param {{ vs: string, s: number, k: string }} r */
const meetingKey = (u, r) => [[u, r.vs].sort().join('|'), r.s, r.k].join('|');
// Each meeting between two members counts once. When both have it (one raced the other in their own career, the other did
// the same), a live race stands, or else the one that was run first: what is in the table stays in it.
/** @param {{ members: string[], results: Record<string, LeagueResult[]> }} L @returns {{ u: string, r: LeagueResult }[]} */
function counted(L) {
  /** @type {Map<string, { u: string, r: LeagueResult }>} */
  const by = new Map();
  for (const u of [...L.members].sort()) {
    for (const r of L.results[u] ?? []) {
      if (r.vs === u || !L.members.includes(r.vs)) continue;
      const key = meetingKey(u, r), had = by.get(key)?.r;
      if (!had || (r.live !== had.live ? r.live : r.at < had.at)) by.set(key, { u, r });
    }
  }
  return [...by.values()];
}
/** what counts between `uid` and the others, from their side, oldest first; `by`: whose race it was
 * @param {League} L @param {string} uid @returns {(LeagueResult & { by: string })[]} */
export function resultsOf(L, uid) {
  return counted(L).flatMap(({ u, r }) => (u === uid ? [{ ...r, by: u }] : r.vs === uid ? [{ ...r, by: u, vs: u, me: r.th, th: r.me }] : [])).sort((a, b) => a.at - b.at);
}
/** the league as this device has it, with my own newest results @param {MyLeague} L @returns {League} */
export function leagueNow(L) {
  const C = L.cache ?? { code: L.code, name: L.name, members: [], entries: {}, results: {} };
  return { ...C, results: { ...C.results, [L.uid]: L.results ?? [] } };
}
/** the friends against whom the result at this meet is in before a career gets to it (they have run it), one each
 * @param {Career} c @param {Meet} meet @returns {{ n: string, r: LeagueResult }[]} */
export function alreadyIn(c, meet, s = loadLeagues()) {
  if (c.coached || c.mp) return [];
  /** @type {Map<string, { n: string, r: LeagueResult }>} */
  const out = new Map();
  for (const L of s.list) {
    for (const r of resultsOf(leagueNow(L), L.uid)) {
      const e = L.cache?.entries[r.vs];
      if (r.s === c.season && r.k === meet.key && e && !out.has(r.vs)) out.set(r.vs, { n: `${e.first} ${e.last}`, r });
    }
  }
  return [...out.values()];
}
/** @param {League} L */
export function leagueTable(L) {
  const rows = new Map(L.members.map((u) => [u, { uid: u, w: 0, l: 0, races: 0, rank: 0 }]));
  /** @type {Record<string, Record<string, number>>} h2h[a][b]: wins of a over b */
  const h2h = {};
  for (const { u, r } of counted(L)) {
    const them = rows.get(r.vs), me = rows.get(u);
    if (!them || !me) continue;
    const [a, b] = r.me < r.th ? [me, them] : [them, me];
    a.w++; b.l++; a.races++; b.races++;
    const wins = (h2h[a.uid] ??= {});
    wins[b.uid] = (wins[b.uid] ?? 0) + 1;
  }
  /** @param {string} uid */
  const end = (uid) => at(L.entries, uid)?.a.end ?? 0;
  const list = [...rows.values()].sort((x, y) => y.w - x.w || x.l - y.l || end(y.uid) - end(x.uid));
  list.forEach((r, i) => (r.rank = i + 1));
  return { rows: list, h2h };
}
