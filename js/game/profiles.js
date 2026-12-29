// Profiles: who plays on this device, and their stats (races, wins, podiums, PRs, best placings,
// recent results, head-to-heads against other profiles, a summary of each save they own).
//
// Stats are built to merge when a profile is synced through an account (js/net/account.js): counts
// are kept per device and merged by the larger count, so no race counts twice; PRs and placings by
// the better one; recent results by race id; names, uniforms and save summaries by the latest change.

import { store } from '../util.js';
import { courseById, eventName, xcDist } from '../data/courses.js';
import { biggerWins, kindOf } from '../data/events.js';
import { fullName } from '../sim/athlete.js';
import { wayKey } from '../sim/route.js';
import { KIT_KEYS } from './multi.js';
import { lookup } from './f2types.js';

/**
 * @typedef {{ races: number, wins: number, pods: number }} Counts
 * @typedef {{ t: number, where: string, at: number }} PB
 * @typedef {'quick' | 'career' | 'online' | 'league'} RecentMode
 * @typedef {{ id: string, d: number, what: string, where: string, pl: number, of: number, t: number, ev?: number, mode: RecentMode,
 *   vs?: string }} Recent
 * @typedef {'career' | 'coach' | 'manager' | 'shared'} SaveKind
 * @typedef {{ kind: SaveKind, name: string, line: string, races: number, wins: number, titles: number, at: number,
 *   over?: boolean }} SaveSum
 * @typedef {{ c: Record<string, Counts>, pb: Record<string, PB>, best: Record<string, number>,
 *   h2h: Record<string, { n: string, c: Record<string, { w: number, l: number }> }>, recent: Recent[], seen: string[],
 *   saves: Record<string, SaveSum> }} Stats
 * @typedef {{ id: string, name: string, kit: string, created: number, nameAt: number, kitAt: number, stats: Stats,
 *   account?: { kind: 'relay' | 'claude', uid: string, user: string }, syncedAt?: number }} Profile
 * @typedef {{ v: 1, device: string, active: string | null, list: Profile[], fresh?: boolean }} ProfileStore
 * @typedef {import('./f2types.js').Career} Career
 * @typedef {Record<string, unknown>} Obj a value from storage or the network, not checked yet
 * @typedef {{ ath?: import('./f2types.js').Athlete, history?: { place?: number | null }[], tier?: string, season?: number,
 *   team?: { name?: string }, trophies?: { place?: number }[], over?: boolean, squad?: unknown[], name?: string,
 *   year?: number, seed?: number, profile?: string | null }} SaveLike a career, coach or team save
 * @typedef {{ s: number, key: string, meet: string, of: number, course: string, dist: number, track?: boolean,
 *   event?: number | string | null, venue?: string | null, place?: number | null, time?: number | null }} OldRace
 * @typedef {Omit<SaveLike, 'history'> & { ath: import('./f2types.js').Athlete, seed: number, history: OldRace[],
 *   prs?: Partial<Record<string, { time: number } | null>>,
 *   track?: { prs?: Partial<Record<string, { time?: number, mark?: number, venue?: string } | null>> } }} OldCareer
 *   a career save as an older version may have left it
 */

const KEY = 'harrier.profiles';
const RECENT = 20, SEEN = 300;
export const MAX_PROFILES = 8;
const SAVE_KEYS = ['harrier.career', 'harrier.coach', 'harrier.dynasty'];

const now = () => Date.now();
const rid36 = () => Math.floor(Math.random() * 2 ** 31).toString(36) + Math.floor(Math.random() * 2 ** 31).toString(36);
/** @param {string} ch */
const plain = (ch) => {
  const c = ch.charCodeAt(0);
  return c > 31 && (c < 127 || c > 159) && !'<>&"\'`\\'.includes(ch);
};
/** A name with no control characters or markup. @param {unknown} s @param {string} [d] @param {number} [max] */
const cleanName = (s, d = 'Runner', max = 24) =>
  [...String(s ?? '').replace(/'/g, '\u2019')].filter(plain).join('').replace(/\s+/g, ' ').trim().slice(0, max) || d;
/** @param {unknown} o @returns {o is Obj} */
const isObj = (o) => !!o && typeof o === 'object';
/** @param {unknown} s @returns {s is string} */
const okId = (s) => typeof s === 'string' && /^[a-z0-9_:-]{2,64}$/i.test(s);
/** @param {unknown} k @returns {k is string} */
const okKey = (k) => typeof k === 'string' && k.length <= 80 && /^[a-z0-9|:._-]+$/i.test(k);
/** @param {unknown} x */
const num = (x, d = 0) => (typeof x === 'number' && isFinite(x) ? x : d);
/** @param {unknown} x */
const cnt = (x) => Math.max(0, Math.min(1e6, Math.round(num(x))));
/** @param {unknown} k */
const kitOr = (k) => (typeof k === 'string' && KIT_KEYS.includes(k) ? k : 'red');

/**
 * The id a profile goes by in races with other people: its account, once it has one.
 * @param {Profile} p
 */
export const publicId = (p) =>
  (p.account ? `${p.account.kind === 'claude' ? 'c' : 'a'}:${p.account.uid}`.slice(0, 64) : p.id);
/** @param {unknown} name @param {ProfileStore} [st] */
export const profileByName = (name, st = loadProfiles()) =>
  st.list.find((p) => p.name.toLowerCase() === String(name ?? '').trim().toLowerCase()) ?? null;

/** what a profile is called until someone names it */
const FIRST_NAME = 'Player 1';
/** A new account's username is the player's name too, when they never gave one. @param {string} id @param {string} user */
export function nameFromAccount(id, user) {
  const mp = store.get('harrier.mp');
  if (isObj(mp) && mp.name === FIRST_NAME) { delete mp.name; store.set('harrier.mp', mp); } // (the lobby keeps the name it was used with)
  return profileById(id)?.name === FIRST_NAME ? editProfile(id, { name: user }) : null;
}
/** The name a new runner is offered: the player's own, the last name when it's one word. @param {Profile | null} [p] @returns {{ first: string, last: string }} */
export function runnerName(p = activeProfile()) {
  const own = p?.name === FIRST_NAME ? p.account?.user ?? '' : p?.name ?? '', [first, ...rest] = own.split(' ').filter(Boolean);
  if (!first) return { first: 'Jordan', last: 'Reyes' };
  return rest.length ? { first: first.slice(0, 16), last: rest.join(' ').slice(0, 18) } : { first: 'Jordan', last: first.slice(0, 18) };
}

/** @returns {Stats} */
const emptyStats = () => ({ c: {}, pb: {}, best: {}, h2h: {}, recent: [], seen: [], saves: {} });
/** @param {unknown} name @param {string} [kit] @param {{ id?: string, at?: number }} [o] @returns {Profile} */
export function newProfile(name, kit = 'red', { id = 'p' + rid36(), at = now() } = {}) {
  return { id, name: cleanName(name), kit: kitOr(kit), created: at, nameAt: at, kitAt: at, stats: emptyStats() };
}

// --- the store ---------------------------------------------------------------------------
/** @returns {ProfileStore} */
export function loadProfiles() {
  /** @type {ProfileStore | null} */
  let st = store.get(KEY);
  if (!Array.isArray(st?.list)) st = null;
  else st.list = st.list.flatMap((p) => cleanProfile(p) ?? []);
  if (!st?.list.length) st = firstStore();
  if (!okId(st.device)) st.device = 'd' + rid36();
  const first = st.list[0].id;
  if (!st.list.some((p) => p.id === st.active)) st.active = first;
  // saves from before profiles belong to the first profile
  moveSaves((s) => !s.profile, first);
  if (st.fresh) { delete st.fresh; saveProfiles(st); }
  return st;
}
/** The store on a device with no profiles yet: one, named as in quick races, with stats from the saves. */
function firstStore() {
  /** @type {{ name?: string } | null} */
  const q = store.get('harrier.quick');
  /** @type {{ name?: string } | null} */
  const mp = store.get('harrier.mp');
  const p = newProfile(cleanName((mp?.name ?? '') || (q?.name ?? '') || FIRST_NAME));
  p.nameAt = p.kitAt = 0; // not chosen yet: an account's name and uniform win
  backfill(p, savesNow());
  return /** @type {ProfileStore} */ ({ v: 1, device: 'd' + rid36(), active: p.id, list: [p], fresh: true });
}
/** Give the saves `from` picks to profile `to`. @param {(s: Obj) => boolean} from @param {string} to */
function moveSaves(from, to) {
  for (const k of SAVE_KEYS) {
    const s = store.get(k);
    if (isObj(s) && from(s)) { s.profile = to; store.set(k, s); }
  }
}
/** @param {ProfileStore} st */
const saveProfiles = (st) => store.set(KEY, st);
/** @param {ProfileStore} [st] */
export const activeProfile = (st = loadProfiles()) => st.list.find((p) => p.id === st.active) ?? st.list[0];
/** @param {string | null | undefined} id @param {ProfileStore} [st] */
export const profileById = (id, st = loadProfiles()) => st.list.find((p) => p.id === id) ?? null;
/** @param {string} id */
export function setActive(id) {
  const st = loadProfiles();
  if (st.list.some((p) => p.id === id)) { st.active = id; saveProfiles(st); }
  return st;
}
/** @param {unknown} name @param {string} [kit] */
export function addProfile(name, kit) {
  const st = loadProfiles();
  if (st.list.length >= MAX_PROFILES) return null;
  const p = newProfile(name, kit);
  st.list.push(p); st.active = p.id; saveProfiles(st);
  return p;
}
/** @param {string} id @param {{ name?: string | null, kit?: string | null }} [o] */
export function editProfile(id, { name, kit } = {}) {
  const st = loadProfiles(), p = st.list.find((x) => x.id === id);
  if (!p) return null;
  if (name != null && cleanName(name, p.name) !== p.name) { p.name = cleanName(name, p.name); p.nameAt = now(); }
  if (kit != null && KIT_KEYS.includes(kit) && kit !== p.kit) { p.kit = kit; p.kitAt = now(); }
  saveProfiles(st);
  return p;
}
/**
 * A profile can go when it isn't the last one. Its saves stay; they move to the first profile left.
 * @param {string} id
 */
export function removeProfile(id) {
  const st = loadProfiles();
  if (st.list.length < 2) return false;
  st.list = st.list.filter((p) => p.id !== id);
  if (st.active === id) st.active = st.list[0].id;
  saveProfiles(st);
  moveSaves((s) => s.profile === id, st.list[0].id);
  return true;
}
/** Write a changed profile (stats) back into the store. @param {Profile} p */
export function putProfile(p) {
  const st = loadProfiles(), i = st.list.findIndex((x) => x.id === p.id);
  if (i < 0) return false;
  st.list[i] = p; saveProfiles(st);
  return true;
}

/**
 * Bring a profile read from storage or the network into shape. Returns null if it is no profile.
 * @param {unknown} p
 * @returns {Profile | null}
 */
export function cleanProfile(p) {
  if (!isObj(p) || !okId(p.id)) return null;
  /** @type {Profile} */
  const out = { id: p.id, name: cleanName(p.name), kit: kitOr(p.kit), created: num(p.created, now()),
    nameAt: num(p.nameAt), kitAt: num(p.kitAt), stats: cleanStats(p.stats) };
  const a = p.account;
  if (isObj(a) && (a.kind === 'relay' || a.kind === 'claude') && okId(String(a.uid ?? ''))) {
    out.account = { kind: a.kind, uid: String(a.uid), user: cleanName(a.user, '') };
  }
  if (typeof p.syncedAt === 'number') out.syncedAt = p.syncedAt;
  return out;
}
/**
 * The entries of a raw map whose keys pass `ok` and whose values are objects.
 * @param {unknown} o @param {(k: unknown) => boolean} [ok] @returns {[string, Obj][]}
 */
const rawEntries = (o, ok = okKey) =>
  (isObj(o) ? Object.entries(o).flatMap(([k, v]) => (ok(k) && isObj(v) ? [[k, v]] : [])) : []);
/**
 * Clean each entry of a raw map whose key passes `ok`; an entry `f` gives null for is dropped.
 * @template T @param {unknown} o @param {(k: unknown) => boolean} ok @param {(v: Obj) => T | null} f
 * @returns {Record<string, T>}
 */
const cleanMap = (o, ok, f) => Object.fromEntries(rawEntries(o, ok).flatMap(([k, v]) => {
  const x = f(v);
  return x ? [[k, x]] : [];
}));
/**
 * Counts kept per device: cleaned to whole numbers, merged by the larger count (so no race counts twice).
 * @template {string} K @param {readonly K[]} keys
 */
const tally = (keys) => ({
  /** @param {Obj} v */
  clean: (v) => /** @type {Record<K, number>} */ (Object.fromEntries(keys.map((k) => [k, cnt(v[k])]))),
  /** @param {Partial<Record<K, number>> | undefined} x @param {Partial<Record<K, number>> | undefined} y */
  merge: (x, y) => /** @type {Record<K, number>} */ (Object.fromEntries(keys.map((k) => [k,
    Math.max(x?.[k] ?? 0, y?.[k] ?? 0)]))),
});
const COUNTS = tally(/** @type {const} */ (['races', 'wins', 'pods'])), WL = tally(/** @type {const} */ (['w', 'l']));
/** @param {unknown} s @returns {Stats} */
function cleanStats(s) {
  if (!isObj(s)) return emptyStats();
  return {
    c: cleanMap(s.c, okKey, COUNTS.clean),
    pb: cleanMap(s.pb, okKey, (v) => (num(v.t) > 0 ? { t: +num(v.t).toFixed(3), where: cleanName(v.where, '', 60),
      at: num(v.at) } : null)),
    best: /** @type {Record<string, number>} */ (Object.fromEntries(Object.entries(isObj(s.best) ? s.best : {})
      .filter(([k, v]) => okKey(k) && typeof v === 'number' && Number.isInteger(v) && v > 0))),
    h2h: cleanMap(s.h2h, okId, (v) => ({ n: cleanName(v.n, ''), c: cleanMap(v.c, okKey, WL.clean) })),
    recent: Array.isArray(s.recent) ? s.recent.filter((r) => isObj(r) && okKey(r.id)).slice(0, RECENT)
    .map(cleanRecent) : [],
    seen: Array.isArray(s.seen) ? s.seen.filter(okKey).slice(-SEEN) : [],
    saves: cleanMap(s.saves, okKey, cleanSave),
  };
}
/** @template {string} T @param {unknown} x @param {readonly T[]} ok @param {T} d @returns {T} */
const oneOf = (x, ok, d) => /** @type {T} */ (ok.find((k) => k === x) ?? d);
const MODES = /** @type {const} */ (['quick', 'career', 'online', 'league']);
const KINDS = /** @type {const} */ (['career', 'coach', 'manager', 'shared']);
/** @param {Obj} r @returns {Recent} */
const cleanRecent = (r) => ({ id: String(r.id), d: num(r.d), what: cleanName(r.what, '', 60), where: cleanName(r.where, '', 60),
  pl: cnt(r.pl), of: cnt(r.of), t: num(r.t), ...(kindOf(num(r.ev)) ? { ev: num(r.ev) } : {}), mode: oneOf(r.mode, MODES, 'quick'),
  ...(r.vs ? { vs: cleanName(r.vs, '') } : {}) });
/** @param {Obj} v @returns {SaveSum} */
const cleanSave = (v) => ({ kind: oneOf(v.kind, KINDS, 'career'), name: cleanName(v.name, ''),
  line: String(v.line ?? '').replace(/[<>]/g, '').slice(0, 120), races: cnt(v.races), wins: cnt(v.wins),
  titles: cnt(v.titles), at: num(v.at), ...(v.over ? { over: true } : {}) });

// --- totals --------------------------------------------------------------------------------
/** @param {Stats} s */
export function totals(s) {
  const t = { races: 0, wins: 0, pods: 0 };
  for (const v of Object.values(s.c)) { t.races += v.races; t.wins += v.wins; t.pods += v.pods; }
  return t;
}
/** @param {Stats} s */
export function h2hTotals(s) {
  return Object.entries(s.h2h).map(([id, v]) => {
    const all = Object.values(v.c);
    return { id, name: v.n, w: all.reduce((n, x) => n + x.w, 0), l: all.reduce((n, x) => n + x.l, 0) };
  }).filter((x) => x.w + x.l).sort((a, b) => b.w + b.l - (a.w + a.l));
}

// --- recording a race ------------------------------------------------------------------------
/**
 * @typedef {{ id: string, d: number, key: string | null, what: string, where: string, t: number, pl: number,
 *   of: number, mode: string, ev?: number, best?: number | null, vs: { id: string, name: string, won: boolean }[] }} RaceResult
 * (id: unique for the race and runner; ev: a sprint's, jump's, throw's or multi's code, t its mark; best: what counts for a PR, where that isn't t: null, none)
 */
/**
 * Count a result for a profile. Returns false if this race was already counted.
 * @param {Profile} p
 * @param {RaceResult} res
 * @param {string} device
 */
export function recordResult(p, res, device) {
  const s = p.stats;
  if (!okKey(res.id) || s.seen.includes(res.id) || s.recent.some((r) => r.id === res.id)) return false;
  s.seen.push(res.id); if (s.seen.length > SEEN) s.seen.splice(0, s.seen.length - SEEN);
  count((s.c[device] ??= { races: 0, wins: 0, pods: 0 }), res.pl);
  if (res.key && res.t > 0) notePb(s, res.key, res.best === undefined ? res : { ...res, t: res.best ?? 0 });
  for (const v of res.vs) if (okId(v.id) && v.id !== p.id) meet(s, v, device);
  s.recent.unshift(cleanRecent({ ...res, vs: res.vs.map((v) => v.name).filter(Boolean).join(', ') }));
  s.recent.sort((a, b) => b.d - a.d);
  if (s.recent.length > RECENT) s.recent.length = RECENT;
  return true;
}
/** The event a PR's key is for (a jump's, a throw's or a multi's PR is kept in t too, whole millimeters or points), 0 for a course. @param {string} key */
export const pbEvent = (key) => (key.startsWith('t|') ? Number(key.slice(2)) || 0 : 0);
/** @param {string} key @param {number} t @param {{ t: number } | undefined} pb */
const isPb = (key, t, pb) => !pb || (biggerWins(pbEvent(key)) ? t > pb.t : t < pb.t - 0.0005);
/** @param {Stats} s @param {string} key @param {RaceResult} res */
function notePb(s, key, res) {
  const pb = lookup(s.pb, key);
  if (res.t > 0 && isPb(key, res.t, pb)) s.pb[key] = { t: +res.t.toFixed(3), where: res.where || '', at: res.d };
  if (res.pl > 0) bestPlace(s, key, res.pl);
}
/** @param {Counts} c @param {number} pl */
const count = (c, pl) => { c.races++; if (pl === 1) c.wins++; if (pl >= 1 && pl <= 3) c.pods++; };
/** @param {Stats} s @param {string} key @param {number} pl */
const bestPlace = (s, key, pl) => { if (!((lookup(s.best, key) ?? Infinity) <= pl)) s.best[key] = pl; };
/** @param {Stats} s @param {RaceResult['vs'][number]} v @param {string} device */
function meet(s, v, device) {
  const h = (s.h2h[v.id] ??= { n: '', c: {} });
  if (v.name) h.n = cleanName(v.name, h.n);
  const x = (h.c[device] ??= { w: 0, l: 0 });
  if (v.won) x.w++; else x.l++;
}

/** (way: '|r' for a race on its real route, sim/route.js: not set against times from before it had one)
 * @param {string | null} course @param {number} D @param {boolean} track */
const pbKey = (course, D, track, way = '') => (track ? `t|${Math.round(D)}` : `x|${course}|${Math.round(D)}${way}`);
/** @param {string | undefined} id */
const course = (id) => (id === undefined ? undefined : courseById(id));
/** @param {string} key */
export function pbLabel(key) {
  const [k, a, b, way] = key.split('|');
  return k === 't' ? eventName(+a) : `${course(a)?.name ?? a}, ${xcDist(+b)}${way ? ' (new route)' : ''}`;
}

// The profile whose career is on screen (js/ui/career.js sets it): a shared career's runner belongs
// to their own player, not to whoever owns the single-player save.
/** @type {string | null} */
let careerOwner = null;
/** @param {string | null | undefined} id */
export const setCareerOwner = (id) => { careerOwner = (id ?? '') || null; };
/**
 * After a race with people in it: count it for each person whose profile is on this device. A
 * runner's profile is r.prof; without one, a lone player is the active profile (or, in a career
 * race, the profile that owns the career). Returns the ids of the profiles counted.
 * @param {import('./f2types.js').Race | null} race
 * @param {{ mode?: string, device?: string | null, at?: number }} [o]
 */
export function noteRace(race, { mode = 'quick', device = null, at = now() } = {}) {
  if (!race || race._prof || race.cuts) return [];
  race._prof = true;
  const humans = race.runners.filter((r) => r.isPlayer && r.time != null && r.place);
  if (!humans.length) return [];
  const st = loadProfiles(), dev = (device ?? '') || st.device;
  const lone = humans.length === 1 && race.runners.filter((r) => r.isPlayer).length === 1;
  const owner = lone && !(race.online && !race.localId) ? careerProfile(race, st) : null; // (one who only watched it online ran nothing)
  const base = { ...raceInfo(race), d: at, of: race.runners.length, mode: raceMode(race, mode) };
  const uid = (race._uid ??= rid36()); // one race, one count, however often its results are shown
  const done = humans.flatMap((r) => {
    const pid = r.prof ?? owner, p = pid && st.list.find((x) => x.id === pid || publicId(x) === pid);
    const vs = race.runners.filter((o) => o !== r && o.isPlayer && o.time != null && o.prof)
      .map((o) => ({ id: o.prof ?? '', name: (o.pname ?? '') || fullName(o.ath), won: r.place < o.place }));
    const res = { ...base, id: `r${uid}-${r.idx}`, t: r.time ?? 0, pl: r.place, vs };
    return p && recordResult(p, res, dev) ? [p.id] : [];
  });
  if (done.length) saveProfiles(st);
  return done;
}
/**
 * Count a jump, a throw, a sprint or a multi (js/game/eventBook.js) for a profile here, the active one unless another is named.
 * @param {{ ev: number, id: string, t: number, best: number | null, pl: number, of: number, where: string, what: string, mode: string, at?: number, profile?: string | null }} o
 */
export function noteMark({ at = now(), profile, ...o }) {
  const st = loadProfiles(), p = st.list.find((x) => x.id === (profile ?? st.active));
  if (!p || !recordResult(p, { ...o, d: at, key: pbKey(null, o.ev, true), vs: [] }, st.device)) return false;
  saveProfiles(st);
  return true;
}
/**
 * A lone player's profile: in a career race the one that owns the career, else the active one.
 * @param {import('./f2types.js').Race} race @param {ProfileStore} st
 */
function careerProfile(race, st) {
  /** @type {string | null | undefined} */
  const id = race.cfg.raceDay ? null : careerOwner ?? store.get('harrier.career')?.profile;
  return id && st.list.some((p) => p.id === id) ? id : st.active;
}
/** The PR key, place and name of a race. @param {import('./f2types.js').Race} race */
function raceInfo(race) {
  const trk = !!race.course.track, D = trk ? race.ev ?? race.D : race.D;
  return { key: race.relay || race.course.own ? null : pbKey(race.course.id, D, trk, wayKey(race.course, D)), where: race.course.name,
    what: race.meetName || `${race.div.short} ${trk ? eventName(D) : xcDist(D)}`.trim() };
}
/** @param {import('./f2types.js').Race} race @param {string} mode */
function raceMode(race, mode) {
  if (race.online) return 'online';
  if (race.league) return 'league';
  if (mode === 'player' || mode === 'quick') return race.cfg.raceDay ? 'quick' : 'career';
  return mode;
}

// --- merging two copies of a profile (this device and an account) -------------------------------
/**
 * Merge two maps key by key (keys of `a` first).
 * @template T @param {Record<string, T>} a @param {Record<string, T>} b
 * @param {(x: T | undefined, y: T | undefined, k: string) => T} f
 * @returns {Record<string, T>}
 */
const mergeBy = (a, b, f) =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])]
    .map((k) => [k, f(lookup(a, k), lookup(b, k), k)]));
/**
 * The one `better` picks, or whichever exists.
 * @template T @param {T | undefined} x @param {T | undefined} y @param {(x: T, y: T) => boolean} yBetter @returns {T}
 */
const pick = (x, y, yBetter) => /** @type {T} */ (!x || (y && yBetter(x, y)) ? y : x);
/** @param {unknown} a0 @param {unknown} b0 @returns {Stats} */
export function mergeStats(a0, b0) {
  const a = cleanStats(a0), b = cleanStats(b0);
  /** @type {Map<string, Recent>} */
  const rec = new Map();
  for (const r of [...a.recent, ...b.recent]) if (!rec.has(r.id)) rec.set(r.id, r);
  return {
    c: mergeBy(a.c, b.c, COUNTS.merge),
    pb: mergeBy(a.pb, b.pb, (x, y, k) => pick(x, y, (p, q) => (biggerWins(pbEvent(k)) ? q.t > p.t : q.t < p.t))),
    best: mergeBy(a.best, b.best, (x, y) => Math.min(x ?? 1e9, y ?? 1e9)),
    h2h: mergeBy(a.h2h, b.h2h, (x, y) => ({ n: (y?.n ?? '') || (x?.n ?? ''),
      c: mergeBy(x?.c ?? {}, y?.c ?? {}, WL.merge) })),
    recent: [...rec.values()].sort((p, q) => q.d - p.d).slice(0, RECENT),
    seen: [...new Set([...a.seen, ...b.seen])].slice(-SEEN),
    saves: mergeBy(a.saves, b.saves, (x, y) => pick(x, y, (p, q) => q.at > p.at)),
  };
}
/** @param {Profile} local @param {unknown} remote */
export function mergeProfile(local, remote) {
  const r = cleanProfile({ ...(isObj(remote) ? remote : {}), id: local.id });
  if (!r) return local;
  const out = { ...local, created: Math.min(local.created, r.created), stats: mergeStats(local.stats, r.stats) };
  if (r.nameAt >= local.nameAt) { out.name = r.name; out.nameAt = r.nameAt; }
  if (r.kitAt >= local.kitAt) { out.kit = r.kit; out.kitAt = r.kitAt; }
  return out;
}

// --- saves -----------------------------------------------------------------------------------
export const savesNow = () => ({ career: store.get('harrier.career'), coach: store.get('harrier.coach'),
  dynasty: store.get('harrier.dynasty'), book: store.get('harrier.records') });

/** @type {Record<string, string | undefined>} */
const LEVEL = { pro: 'Pro', college: 'College' };
/** @param {{ place?: number | null }[] | undefined} xs */
const firsts = (xs) => (xs ?? []).filter((x) => x.place === 1).length;
/**
 * A line about a save, for the profile page (and synced with the profile).
 * @type {Record<Exclude<SaveKind, 'shared'>, (s: SaveLike) => Omit<SaveSum, 'at'> | null>}
 */
const SUMMARY = {
  career: (s) => {
    if (!s.ath) return null;
    const line = `${LEVEL[s.tier ?? ''] ?? 'High school'}, season ${(s.season ?? 0) || 1}, ${s.team?.name ?? ''}`;
    return { kind: 'career', name: fullName(s.ath), line: line.replace(/, $/, ''),
      races: (s.history ?? []).filter((x) => x.place).length, wins: firsts(s.history), titles: firsts(s.trophies),
      ...(s.over ? { over: true } : {}) };
  },
  coach: (s) => {
    if (!Array.isArray(s.squad)) return null;
    const n = s.squad.length;
    return { kind: 'coach', name: cleanName(s.name, 'Coach'),
      line: `Year ${(s.year ?? 0) || 1}, ${n} athlete${n === 1 ? '' : 's'}`, races: 0, wins: 0, titles: 0 };
  },
  manager: (s) => (s.team ? { kind: 'manager', name: (s.team.name ?? '') || 'Program',
    line: `Season ${(s.season ?? 0) || 1}`, races: 0, wins: 0,
    titles: Array.isArray(s.trophies) ? s.trophies.length : 0 } : null),
};
/** @param {Exclude<SaveKind, 'shared'>} kind @param {SaveLike | null | undefined} s */
const saveSummary = (kind, s) => (s && typeof s === 'object' ? SUMMARY[kind](s) : null);
const SUM_FIELDS = /** @type {const} */ (['name', 'line', 'races', 'wins', 'titles', 'over']);
/**
 * Keep the profile's save summaries up to date with the saves on this device.
 * @param {Profile} p
 * @param {{ career?: SaveLike | null, coach?: SaveLike | null, dynasty?: SaveLike | null }} [saves]
 * @param {{ key: string, c: SaveLike }[]} [shared]
 */
export function refreshSaves(p, saves = savesNow(), shared = []) {
  /** @param {string} k @param {Omit<SaveSum, 'at'> | null} sum */
  const put = (k, sum) => {
    const old = lookup(p.stats.saves, k);
    const same = old && SUM_FIELDS.every((f) => old[f] === sum?.[f]);
    if (sum && !same) p.stats.saves[k] = cleanSave({ ...sum, at: now() });
  };
  const { career, coach, dynasty } = saves;
  if (career?.profile === p.id) put(`career:${career.seed}`, saveSummary('career', career));
  if (coach?.profile === p.id) put(`coach:${coach.seed}`, saveSummary('coach', coach));
  if (dynasty?.profile === p.id) put(`manager:${dynasty.seed ?? 0}`, saveSummary('manager', dynasty));
  for (const { key, c } of shared) {
    const sum = saveSummary('career', c);
    put(key, sum && { ...sum, kind: 'shared' });
  }
  return p;
}

// --- backfill: stats from saves made before profiles ------------------------------------------
/**
 * Career races are counted from the career's history (as one device, 'saved'); PRs come from the
 * career and the records book. Quick races before profiles weren't kept one by one.
 * @param {Profile} p
 * @param {{ career?: OldCareer | null, book?: import('./records.js').Book | null }} saves
 */
function backfill(p, { career = null, book = null }) {
  if (career?.ath && Array.isArray(career.history)) backfillCareer(p.stats, career);
  const rows = Object.values(book?.pbs ?? {}).flatMap((o) => Object.values(o?.rows ?? {}));
  for (const r of rows.flatMap((x) => (x && x.t > 0 && x.D ? [x] : []))) {
    const trk = !!course(r.venue)?.track || r.venue.startsWith('v:'); // a local track has its own venue name
    setPb(p.stats, trk ? pbKey(null, r.D, true) : pbKey(r.venue, r.D, false), r.t, r.vn || '');
  }
}
/** What a past result was: its time, or a jump's, a throw's or a multi's mark. @param {{ event?: unknown, track?: unknown, time?: number | null, mark?: number | null }} h */
const markIn = (h) => (h.track && biggerWins(/** @type {number} */ (h.event)) ? h.mark : h.time) ?? 0;
/** @param {Stats} s @param {OldCareer} career */
function backfillCareer(s, career) {
  const c = lookup(s.c, 'saved') ?? (s.c.saved = { races: 0, wins: 0, pods: 0 });
  const runs = career.history.filter((h) => h.place && markIn(h) > 0);
  for (const h of runs) {
    count(c, h.place ?? 0);
    if (h.track) {
      if (typeof h.event === 'number') bestPlace(s, pbKey(null, h.event, true), h.place ?? 0);
    } else bestPlace(s, pbKey(h.course, h.dist, false), h.place ?? 0);
  }
  for (const h of runs.slice(-RECENT).reverse()) {
    const where = h.track ? h.venue ?? '' : course(h.course)?.name ?? '';
    const id = `bf${career.seed}-${h.s}-${h.key}-${(h.event ?? 0) || h.dist}`;
    s.recent.push(cleanRecent({ id, d: 0, what: h.meet, where, pl: h.place, of: h.of, t: markIn(h), ev: h.track && typeof h.event === 'number' ? h.event : 0, mode: 'career' }));
  }
  careerPbs(s, career);
  const sum = saveSummary('career', career);
  if (sum) s.saves[`career:${career.seed}`] = cleanSave({ ...sum, at: 0 });
}
/** @param {Stats} s @param {OldCareer} career */
function careerPbs(s, career) {
  for (const [k, v] of Object.entries(career.prs ?? {})) {
    const [cid, D, way] = k.split(':');
    if (v && v.time > 0) setPb(s, pbKey(cid, +D, false, way ? '|r' : ''), v.time, course(cid)?.name ?? '');
  }
  for (const [D, v] of Object.entries(career.track?.prs ?? {})) {
    const t = v && (biggerWins(D) ? v.mark : v.time);
    if (v && t && t > 0) setPb(s, pbKey(null, +D, true), t, v.venue ?? '');
  }
}
/** @param {Stats} s @param {string} key @param {number} t @param {string} where */
function setPb(s, key, t, where) {
  const pb = lookup(s.pb, key);
  if (isPb(key, t, pb)) s.pb[key] = { t: +(+t).toFixed(3), where, at: 0 };
}
