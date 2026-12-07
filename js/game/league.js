// Leagues: friends who each play their own career, on their own devices, join one with a code.
// Each member publishes their current athlete (name, team, ratings, form, where they are in the
// season). When your career has a meet a friend would plausibly be at, their athlete is in the
// field, raced by the computer on their real ratings. Results against league friends are kept
// and published, and make up the league table and head-to-heads.
//
// This file is the game side, with no network and no DOM: what an entry is, checking entries
// that arrive, putting friends in fields, and the table. js/ui/league.js does the talking.

import { store, clamp, hashStr } from '../util.js';
import { HS_TEAMS } from '../data/names.js';
import { freshness } from './training.js';
import * as K from './career.js';

const KEY = 'harrier.leagues';
export const MAX_LEAGUES = 6;
const MAX_RESULTS = 120;

// --- the leagues this device is in ----------------------------------------------------------------
// { list: [{ code, name, uid (my account id), cache: league or null, at, results: [mine] }] }
export function loadLeagues() {
  const s = store.get(KEY);
  const list = Array.isArray(s?.list) ? s.list.filter((x) => x && okCode(x.code)) : [];
  for (const x of list) { if (!Array.isArray(x.results)) x.results = []; x.name = cleanText(x.name, 'League'); }
  return { list };
}
export const saveLeagues = (s) => store.set(KEY, s);
export const okCode = (s) => typeof s === 'string' && /^[A-Z0-9]{6}$/.test(s);
export function cleanCode(s) { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return okCode(c) ? c : null; }
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const makeLeagueCode = (rand = Math.random) => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join('');
export function addLeague(code, name, uid) {
  const s = loadLeagues();
  if (!s.list.some((x) => x.code === code)) s.list.push({ code, name: cleanText(name, 'League'), uid, cache: null, at: 0, results: [] });
  saveLeagues(s);
  return s;
}
export function dropLeague(code) { const s = loadLeagues(); s.list = s.list.filter((x) => x.code !== code); saveLeagues(s); }

// --- entries --------------------------------------------------------------------------------------
const cleanText = (s, d = '') => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || d;
const hex = (s, d) => (typeof s === 'string' && /^#[0-9a-f]{3,8}$/i.test(s) ? s : d);
const n = (x, lo, hi, d) => (typeof x === 'number' && isFinite(x) ? clamp(x, lo, hi) : d);
const ATTR = ['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con'];
const TACTIC = ['front', 'pack', 'even', 'kick'];
const STYLES = ['short', 'buzz', 'curly', 'cap', 'long', 'pony', 'bun', 'braid'];

// What a career publishes to its leagues.
export function entryFromCareer(c) {
  if (!c || !c.ath) return null;
  const e = c.sched?.[c.wi];
  const nx = (c.sched || []).slice(c.wi).filter((x) => x.type === 'meet' && !x.meet.track).slice(0, 4).map((x) => ({ w: x.week, k: x.meet.key, c: x.meet.course }));
  return {
    v: 1, first: c.ath.first, last: c.ath.last, sex: c.sex, age: c.ath.age, tier: c.tier,
    region: c.tier === 'college' ? c.team?.region || c.region : c.region,
    team: { id: c.team.id, name: c.team.name, short: c.team.short, colors: c.team.colors, kitStyle: c.team.kitStyle || 'plain' },
    a: Object.fromEntries(ATTR.map((k) => [k, Math.round(c.ath.a[k])])), tactic: c.ath.tactic, look: c.ath.look,
    form: +freshness(c.ath).toFixed(4), s: c.season, w: e?.week ?? 0, part: c.part || 'xc', nx, at: Date.now(),
  };
}
// Check an entry that came from the network. Returns null if it isn't one.
export function cleanEntry(e) {
  if (!e || typeof e !== 'object' || e.v !== 1 || !e.a || !e.team) return null;
  const sex = e.sex === 'F' ? 'F' : e.sex === 'M' ? 'M' : null, tier = ['hs', 'college', 'pro'].includes(e.tier) ? e.tier : null;
  if (!sex || !tier) return null;
  const a = {};
  for (const k of ATTR) { a[k] = Math.round(n(e.a[k], 15, 99, NaN)); if (!isFinite(a[k])) return null; }
  const t = e.team, L = e.look && typeof e.look === 'object' ? e.look : {};
  const tid = typeof t.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(t.id) ? t.id : null;
  if (!tid) return null;
  return {
    v: 1, first: cleanText(e.first, 'Runner').slice(0, 16), last: cleanText(e.last, 'Runner').slice(0, 18), sex, tier, age: Math.round(n(e.age, 13, 45, 18)),
    region: HS_TEAMS[e.region] ? e.region : null,
    team: { id: tid, name: cleanText(t.name, 'Club'), short: cleanText(t.short, 'CLB').slice(0, 4).toUpperCase(), colors: [hex(t.colors?.[0], '#555555'), hex(t.colors?.[1], '#ffffff')], kitStyle: ['plain', 'sash', 'band', 'stripe', 'hoops'].includes(t.kitStyle) ? t.kitStyle : 'plain' },
    a, tactic: TACTIC.includes(e.tactic) ? e.tactic : 'pack',
    look: { skin: hex(L.skin, '#d19a6e'), hair: hex(L.hair, '#2e211a'), hairStyle: STYLES.includes(L.hairStyle) ? L.hairStyle : sex === 'F' ? 'pony' : 'short', height: n(L.height, 1.5, 2.0, 1.72), shoe: hex(L.shoe, '#f2f2f2'), sock: hex(L.sock, '#ffffff'), gait: n(L.gait, 0.9, 1.1, 1), arm: n(L.arm, 0.85, 1.15, 1) },
    form: n(e.form, -0.1, 0.1, 0), s: Math.round(n(e.s, 1, 99, 1)), w: Math.round(n(e.w, 0, 60, 0)), part: e.part === 'track' ? 'track' : 'xc',
    nx: Array.isArray(e.nx) ? e.nx.slice(0, 4).filter((x) => x && typeof x.k === 'string').map((x) => ({ w: Math.round(n(x.w, 0, 60, 0)), k: x.k.slice(0, 24), c: String(x.c ?? '').slice(0, 24) })) : [],
    at: n(e.at, 0, 1e14, 0),
  };
}
// A league as read back: members' entries cleaned, results checked
export function cleanLeague(L, code) {
  const out = { code, name: cleanText(L?.name, 'League'), members: [], entries: {}, results: {} };
  if (!L || typeof L !== 'object') return out;
  const okUid = (u) => typeof u === 'string' && /^[A-Za-z0-9_:.-]{2,80}$/.test(u);
  out.members = (Array.isArray(L.members) ? L.members : []).filter(okUid).slice(0, 24);
  for (const u of out.members) {
    const e = cleanEntry(L.entries?.[u]); if (e) out.entries[u] = e;
    const r = L.results?.[u]; if (Array.isArray(r)) out.results[u] = r.slice(-MAX_RESULTS).map(cleanResult).filter(Boolean);
  }
  return out;
}
function cleanResult(r) {
  if (!r || typeof r !== 'object' || typeof r.vs !== 'string' || typeof r.k !== 'string') return null;
  const me = Math.round(n(r.me, 1, 999, 0)), th = Math.round(n(r.th, 1, 999, 0));
  if (!me || !th || me === th) return null;
  return { s: Math.round(n(r.s, 1, 99, 1)), w: Math.round(n(r.w, 0, 60, 0)), k: r.k.slice(0, 24), m: cleanText(r.m, ''), vs: r.vs.slice(0, 80), me, th, d: +n(r.d, 0, 3600, 0).toFixed(2), live: !!r.live, at: n(r.at, 0, 1e14, 0) };
}

// --- friends in your fields -------------------------------------------------------------------------
// The athlete a league entry stands for. Their id is fixed for the account, so a friend is the
// same runner from one race to the next.
export const leagueId = (uid) => 'lg' + hashStr(String(uid)).toString(36);
export function leagueAthlete(e, uid) {
  return { id: leagueId(uid), first: e.first, last: e.last, sex: e.sex, age: e.age, nation: e.tier === 'pro' ? 'USA' : null, a: { ...e.a }, pot: e.a.end, tactic: e.tactic, look: { ...e.look }, fitness: 0.5, fatigue: 0.2, injury: 0, league: uid };
}
// Would this friend plausibly be at this meet? Same level and sex; in high school the same
// region unless it's a championship or a big invitational; in college the same region or a
// big meet; the pros meet everywhere.
export function plausible(c, meet, e) {
  if (!e || e.tier !== c.tier || e.sex !== c.sex || e.part !== 'xc' || meet.track) return false;
  const big = !!(meet.champ || meet.big || meet.key === 'nationals' || meet.pool === 'best');
  if (c.tier === 'pro') return true;
  const mine = c.tier === 'college' ? c.team?.region || c.region : c.region;
  return big || e.region === mine;
}
// friends from every league this device is in (one athlete per account)
export function leagueFriends(s = loadLeagues()) {
  const out = new Map();
  for (const L of s.list) {
    if (!L.cache) continue;
    for (const [uid, e] of Object.entries(L.cache.entries || {})) if (uid !== L.uid && !out.has(uid)) out.set(uid, e);
  }
  return out;
}
// A friend racing this meet live (js/ui/leagueLive.js): their entry as they sent it just now,
// and in the race whether or not the rules above would put them there.
let liveFriend = null;
export const setLive = (uid, e = null) => { liveFriend = uid && e ? { uid, e } : null; };
// Put the friends who would be at this meet into the field (as individuals, with their team's
// colours; at your own school, as your teammate).
export function includeFriends(c, meet, include, { team } = {}, friends = leagueFriends()) {
  if (c.coached || c.mp) return [];
  const added = [];
  if (liveFriend) friends = new Map([...friends, [liveFriend.uid, liveFriend.e]]);
  for (const [uid, e] of friends) {
    if (!(liveFriend?.uid === uid || plausible(c, meet, e))) continue;
    const ath = leagueAthlete(e, uid);
    if (include.some((x) => x.athletes.some((a) => a.id === ath.id))) continue;
    const extra = { [ath.id]: { freshness: e.form } };
    const same = include.find((x) => x.team.id === e.team.id) || (team && e.team.id === team.id ? include.find((x) => x.team.id === team.id) : null);
    if (same) { same.athletes.push(ath); same.extra = { ...(same.extra || {}), ...extra }; }
    else include.push({ team: { ...e.team, region: e.region }, athletes: [ath], indiv: true, extra });
    added.push(uid);
  }
  return added;
}
// After a career meet: a result against each friend who was in it
export function noteLeagueRace(c, race, meet, s = loadLeagues()) {
  if (c.coached || c.mp || !s.list.length) return 0;
  const P = race.runners.find((r) => r.ath.id === 'me');
  if (!P || !P.time) return 0;
  let k = 0;
  for (const R of race.runners) {
    const uid = R.ath.league;
    if (!uid || !R.time) continue;
    for (const L of s.list) {
      if (L.cache && !L.cache.members.includes(uid)) continue;
      L.results.push({ s: c.season, w: K.current(c)?.week ?? 0, k: meet.key, m: meet.name, vs: uid, me: P.place, th: R.place, d: +Math.abs(R.time - P.time).toFixed(2), live: !!race.live, at: Date.now() });
      if (L.results.length > MAX_RESULTS) L.results.splice(0, L.results.length - MAX_RESULTS);
      k++;
    }
  }
  if (k) saveLeagues(s);
  return k;
}
K.hooks.field = (c, meet, include, o) => { try { includeFriends(c, meet, include, o); } catch (e) { console.warn('league', e); } };
K.hooks.recorded = (c, race, meet) => { try { noteLeagueRace(c, race, meet); } catch (e) { console.warn('league', e); } };

// --- the table ---------------------------------------------------------------------------------------
// Each meeting between two members counts once: when both have it (one raced the other in their
// own career, the other did the same), the first one listed by account id stands.
export function leagueTable(L) {
  const rows = new Map(L.members.map((u) => [u, { uid: u, w: 0, l: 0, races: 0 }]));
  const h2h = {}; // h2h[a][b] = wins of a over b
  const seen = new Set();
  for (const u of [...L.members].sort()) {
    for (const r of L.results[u] || []) {
      if (!rows.has(r.vs) || r.vs === u) continue;
      const key = [[u, r.vs].sort().join('|'), r.s, r.k].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const win = r.me < r.th, a = win ? u : r.vs, b = win ? r.vs : u;
      rows.get(a).w++; rows.get(b).l++; rows.get(a).races++; rows.get(b).races++;
      (h2h[a] ||= {})[b] = (h2h[a][b] || 0) + 1;
    }
  }
  const list = [...rows.values()].sort((x, y) => y.w - x.w || x.l - y.l || (L.entries[y.uid]?.a?.end || 0) - (L.entries[x.uid]?.a?.end || 0));
  list.forEach((r, i) => (r.rank = i + 1));
  return { rows: list, h2h };
}
