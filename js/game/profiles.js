// Profiles: who is playing on this device, and their stats.
//
// A device can hold several profiles. Each has a name, a kit colour and stats: races, wins,
// podiums, PBs per course and event, best placings, recent results, head-to-heads against
// other profiles (from races with more than one person in them) and a summary of each save
// it owns (career, coach, team manager, a shared career).
//
// Stats are built to be merged: the same profile can be played on two devices and synced
// through an account (js/net/account.js). Counts are kept per device and merged by taking
// the larger count for each device, so a merge never counts a race twice; PBs and best
// placings merge by taking the better one; recent results by their race id; names, kits and
// save summaries by whichever changed last.
//
// No DOM here, so the tests can import it.

import { store, fmtTime, ordinal } from '../util.js';
import { courseById, eventName, xcDist } from '../data/courses.js';
import { fullName } from '../sim/athlete.js';
import { KIT_KEYS } from './multi.js';

const KEY = 'harrier.profiles';
const RECENT = 20, SEEN = 300;
export const MAX_PROFILES = 8;

const now = () => Date.now();
const rid36 = () => Math.floor(Math.random() * 2 ** 31).toString(36) + Math.floor(Math.random() * 2 ** 31).toString(36);
export const cleanProfileName = (s, d = 'Runner') => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || d;
const okId = (s) => typeof s === 'string' && /^[a-z0-9_:-]{2,64}$/i.test(s);
const num = (x, d = 0) => (typeof x === 'number' && isFinite(x) ? x : d);
const cnt = (x) => Math.max(0, Math.min(1e6, Math.round(num(x))));

// the id a profile goes by in races with other people: its account, once it has one
export const publicId = (p) => (p.account ? `${p.account.kind === 'claude' ? 'c' : 'a'}:${p.account.uid}`.slice(0, 64) : p.id);
export const profileByName = (name, st = loadProfiles()) => st.list.find((p) => p.name.toLowerCase() === String(name || '').trim().toLowerCase()) || null;

export const emptyStats = () => ({ c: {}, pb: {}, best: {}, h2h: {}, recent: [], seen: [], saves: {} });
export function newProfile(name, kit = 'red', { id = 'p' + rid36(), at = now() } = {}) {
  return { id, name: cleanProfileName(name), kit: KIT_KEYS.includes(kit) ? kit : 'red', created: at, nameAt: at, kitAt: at, stats: emptyStats() };
}

// --- the store ---------------------------------------------------------------------------
// { v, device, active, list: [profile] }
export function loadProfiles() {
  let st = store.get(KEY);
  if (!st || typeof st !== 'object' || !Array.isArray(st.list)) st = null;
  if (st) { st.list = st.list.map(cleanProfile).filter(Boolean); if (!st.list.length) st = null; }
  if (!st) {
    st = { v: 1, device: 'd' + rid36(), active: null, list: [] };
    const p = newProfile(defaultName()); p.nameAt = p.kitAt = 0; // not chosen yet: an account's name and kit win
    backfill(p, savesNow());
    st.list.push(p); st.active = p.id;
    st.fresh = true;
  }
  if (!okId(st.device)) st.device = 'd' + rid36();
  if (!st.list.some((p) => p.id === st.active)) st.active = st.list[0].id;
  // saves from before profiles belong to the first profile
  linkSaves(st.list[0].id);
  if (st.fresh) { delete st.fresh; saveProfiles(st); }
  return st;
}
export const saveProfiles = (st) => store.set(KEY, st);
export const activeProfile = (st = loadProfiles()) => st.list.find((p) => p.id === st.active) || st.list[0];
export const profileById = (id, st = loadProfiles()) => st.list.find((p) => p.id === id) || null;
export function setActive(id) { const st = loadProfiles(); if (st.list.some((p) => p.id === id)) { st.active = id; saveProfiles(st); } return st; }
export function addProfile(name, kit) {
  const st = loadProfiles();
  if (st.list.length >= MAX_PROFILES) return null;
  const p = newProfile(name, kit);
  st.list.push(p); st.active = p.id; saveProfiles(st);
  return p;
}
export function editProfile(id, { name, kit } = {}) {
  const st = loadProfiles(), p = st.list.find((x) => x.id === id); if (!p) return null;
  if (name != null && cleanProfileName(name, p.name) !== p.name) { p.name = cleanProfileName(name, p.name); p.nameAt = now(); }
  if (kit != null && KIT_KEYS.includes(kit) && kit !== p.kit) { p.kit = kit; p.kitAt = now(); }
  saveProfiles(st);
  return p;
}
// A profile can go when it isn't the last one. Its saves stay; they move to the first profile left.
export function removeProfile(id) {
  const st = loadProfiles();
  if (st.list.length < 2) return false;
  st.list = st.list.filter((p) => p.id !== id);
  if (st.active === id) st.active = st.list[0].id;
  saveProfiles(st);
  for (const k of SAVE_KEYS) { const s = store.get(k); if (s && s.profile === id) { s.profile = st.list[0].id; store.set(k, s); } }
  return true;
}
// write a changed profile (stats) back into the store
export function putProfile(p) {
  const st = loadProfiles(), i = st.list.findIndex((x) => x.id === p.id);
  if (i < 0) return false;
  st.list[i] = p; saveProfiles(st);
  return true;
}

function defaultName() {
  const q = store.get('harrier.quick'), mp = store.get('harrier.mp');
  return cleanProfileName(mp?.name || q?.name || 'Player 1');
}

// Bring a profile read from storage or the network into shape. Returns null if it is no profile.
export function cleanProfile(p) {
  if (!p || typeof p !== 'object' || !okId(p.id)) return null;
  const out = { id: p.id, name: cleanProfileName(p.name), kit: KIT_KEYS.includes(p.kit) ? p.kit : 'red', created: num(p.created, now()), nameAt: num(p.nameAt), kitAt: num(p.kitAt), stats: cleanStats(p.stats) };
  if (p.account && typeof p.account === 'object' && ['relay', 'claude'].includes(p.account.kind) && okId(String(p.account.uid || ''))) out.account = { kind: p.account.kind, uid: String(p.account.uid), user: cleanProfileName(p.account.user, '') };
  if (typeof p.syncedAt === 'number') out.syncedAt = p.syncedAt;
  return out;
}
const okKey = (k) => typeof k === 'string' && k.length <= 80 && /^[a-z0-9|:._-]+$/i.test(k);
export function cleanStats(s) {
  const o = emptyStats();
  if (!s || typeof s !== 'object') return o;
  for (const [d, v] of Object.entries(s.c || {})) if (okKey(d) && v && typeof v === 'object') o.c[d] = { races: cnt(v.races), wins: cnt(v.wins), pods: cnt(v.pods) };
  for (const [k, v] of Object.entries(s.pb || {})) if (okKey(k) && v && num(v.t) > 0) o.pb[k] = { t: +num(v.t).toFixed(3), where: cleanProfileName(v.where, ''), at: num(v.at) };
  for (const [k, v] of Object.entries(s.best || {})) if (okKey(k) && Number.isInteger(v) && v > 0) o.best[k] = v;
  for (const [id, v] of Object.entries(s.h2h || {})) {
    if (!okId(id) || !v || typeof v !== 'object') continue;
    const c = {};
    for (const [d, x] of Object.entries(v.c || {})) if (okKey(d) && x) c[d] = { w: cnt(x.w), l: cnt(x.l) };
    o.h2h[id] = { n: cleanProfileName(v.n, ''), c };
  }
  if (Array.isArray(s.recent)) o.recent = s.recent.filter((r) => r && okKey(r.id)).slice(0, RECENT).map(cleanRecent);
  if (Array.isArray(s.seen)) o.seen = s.seen.filter(okKey).slice(-SEEN);
  for (const [k, v] of Object.entries(s.saves || {})) if (okKey(k) && v && typeof v === 'object') o.saves[k] = cleanSave(v);
  return o;
}
const cleanRecent = (r) => ({ id: r.id, d: num(r.d), what: cleanProfileName(r.what, ''), where: cleanProfileName(r.where, ''), pl: cnt(r.pl), of: cnt(r.of), t: num(r.t), mode: ['quick', 'career', 'online', 'league'].includes(r.mode) ? r.mode : 'quick', ...(r.vs ? { vs: cleanProfileName(r.vs, '') } : {}) });
const cleanSave = (v) => ({ kind: ['career', 'coach', 'manager', 'shared'].includes(v.kind) ? v.kind : 'career', name: cleanProfileName(v.name, ''), line: String(v.line ?? '').replace(/[<>]/g, '').slice(0, 120), races: cnt(v.races), wins: cnt(v.wins), titles: cnt(v.titles), at: num(v.at), ...(v.over ? { over: true } : {}) });

// --- totals --------------------------------------------------------------------------------
export function totals(s) {
  const t = { races: 0, wins: 0, pods: 0 };
  for (const v of Object.values(s.c)) { t.races += v.races; t.wins += v.wins; t.pods += v.pods; }
  return t;
}
export function h2hTotals(s) {
  return Object.entries(s.h2h).map(([id, v]) => { let w = 0, l = 0; for (const x of Object.values(v.c)) { w += x.w; l += x.l; } return { id, name: v.n, w, l }; }).filter((x) => x.w + x.l).sort((a, b) => b.w + b.l - (a.w + a.l));
}

// --- recording a race ------------------------------------------------------------------------
// res: { id (unique for the race and runner), d (time stamp), key (pb key), what, where, t, pl,
//        of, mode, vs: [{ id, name, won }] }
// Returns false if this race was already counted.
export function recordResult(p, res, device) {
  const s = p.stats;
  if (!okKey(res.id) || s.seen.includes(res.id) || s.recent.some((r) => r.id === res.id)) return false;
  s.seen.push(res.id); if (s.seen.length > SEEN) s.seen.splice(0, s.seen.length - SEEN);
  const c = (s.c[device] ||= { races: 0, wins: 0, pods: 0 });
  c.races++;
  if (res.pl === 1) c.wins++;
  if (res.pl >= 1 && res.pl <= 3) c.pods++;
  if (res.key && res.t > 0) {
    const pb = s.pb[res.key];
    if (!pb || res.t < pb.t - 0.0005) s.pb[res.key] = { t: +res.t.toFixed(3), where: res.where || '', at: res.d };
    if (res.pl > 0 && !(s.best[res.key] <= res.pl)) s.best[res.key] = res.pl;
  }
  for (const v of res.vs || []) {
    if (!okId(v.id) || v.id === p.id) continue;
    const h = (s.h2h[v.id] ||= { n: '', c: {} });
    if (v.name) h.n = cleanProfileName(v.name, h.n);
    const x = (h.c[device] ||= { w: 0, l: 0 });
    v.won ? x.w++ : x.l++;
  }
  s.recent.unshift(cleanRecent({ ...res, vs: res.vs?.length ? res.vs.map((v) => v.name).filter(Boolean).join(', ') : '' }));
  s.recent.sort((a, b) => b.d - a.d);
  if (s.recent.length > RECENT) s.recent.length = RECENT;
  return true;
}

export const pbKey = (course, D, track) => (track ? `t|${Math.round(D)}` : `x|${course}|${Math.round(D)}`);
export function pbLabel(key) {
  const [k, a, b] = key.split('|');
  if (k === 't') return eventName(+a);
  const c = courseById(a);
  return `${c ? c.name : a}, ${xcDist(+b)}`;
}

// After a race with people in it: count it for each person whose profile is on this device.
// A runner's profile is r.prof; without one, a lone player is the active profile (or, in a
// career race, the profile that owns the career).
// The profile whose career is on screen (js/ui/career.js sets it): a shared career's runner
// belongs to their own player, not to whoever owns the single-player save.
let careerOwner = null;
export const setCareerOwner = (id) => { careerOwner = id || null; };
export function noteRace(race, { mode = 'quick', device = null, at = now() } = {}) {
  if (!race || race._prof) return [];
  race._prof = true;
  const humans = race.runners.filter((r) => r.isPlayer && r.time != null && r.place);
  if (!humans.length) return [];
  const st = loadProfiles();
  device ||= st.device;
  const lone = humans.length === 1 && race.runners.filter((r) => r.isPlayer).length === 1;
  const careerProf = !race.cfg?.raceDay ? careerOwner || store.get('harrier.career')?.profile : null;
  const owner = (r) => r.prof || (lone ? (careerProf && st.list.some((p) => p.id === careerProf) ? careerProf : st.active) : null);
  const trk = !!race.course.track, D = trk ? race.ev ?? race.D : race.D;
  const where = race.course.name, what = race.meetName || `${race.div?.short || ''} ${trk ? eventName(D) : xcDist(D)}`.trim();
  const m = mode === 'player' || mode === 'quick' ? (race.cfg?.raceDay ? 'quick' : 'career') : mode;
  const done = [];
  for (const r of humans) {
    const pid = owner(r), p = pid && st.list.find((x) => x.id === pid || publicId(x) === pid);
    if (!p) continue;
    const vs = race.runners.filter((o) => o !== r && o.isPlayer && o.time != null && o.prof).map((o) => ({ id: o.prof, name: o.pname || fullName(o.ath), won: r.place < o.place }));
    const id = `r${(race._uid ||= rid36())}-${r.idx}`; // one race, one count, however often its results are shown
    if (recordResult(p, { id, d: at, key: race.relay ? null : pbKey(race.course.id, D, trk), what, where, t: r.time, pl: r.place, of: race.runners.length, mode: race.online ? 'online' : race.league ? 'league' : m, vs }, device)) done.push(p.id);
  }
  if (done.length) saveProfiles(st);
  return done;
}

// --- merging two copies of a profile (this device and an account) -------------------------------
export function mergeStats(a, b) {
  a = cleanStats(a); b = cleanStats(b);
  const o = emptyStats();
  for (const d of new Set([...Object.keys(a.c), ...Object.keys(b.c)])) {
    const x = a.c[d] || {}, y = b.c[d] || {};
    o.c[d] = { races: Math.max(x.races || 0, y.races || 0), wins: Math.max(x.wins || 0, y.wins || 0), pods: Math.max(x.pods || 0, y.pods || 0) };
  }
  for (const k of new Set([...Object.keys(a.pb), ...Object.keys(b.pb)])) { const x = a.pb[k], y = b.pb[k]; o.pb[k] = !x ? y : !y ? x : y.t < x.t ? y : x; }
  for (const k of new Set([...Object.keys(a.best), ...Object.keys(b.best)])) o.best[k] = Math.min(a.best[k] || 1e9, b.best[k] || 1e9);
  for (const id of new Set([...Object.keys(a.h2h), ...Object.keys(b.h2h)])) {
    const x = a.h2h[id] || { n: '', c: {} }, y = b.h2h[id] || { n: '', c: {} }, c = {};
    for (const d of new Set([...Object.keys(x.c), ...Object.keys(y.c)])) c[d] = { w: Math.max(x.c[d]?.w || 0, y.c[d]?.w || 0), l: Math.max(x.c[d]?.l || 0, y.c[d]?.l || 0) };
    o.h2h[id] = { n: y.n || x.n, c };
  }
  const rec = new Map();
  for (const r of [...a.recent, ...b.recent]) if (!rec.has(r.id)) rec.set(r.id, r);
  o.recent = [...rec.values()].sort((p, q) => q.d - p.d).slice(0, RECENT);
  o.seen = [...new Set([...a.seen, ...b.seen])].slice(-SEEN);
  for (const k of new Set([...Object.keys(a.saves), ...Object.keys(b.saves)])) { const x = a.saves[k], y = b.saves[k]; o.saves[k] = !x ? y : !y ? x : y.at > x.at ? y : x; }
  return o;
}
export function mergeProfile(local, remote) {
  const r = cleanProfile({ ...remote, id: local.id });
  if (!r) return local;
  const out = { ...local, created: Math.min(local.created, r.created), stats: mergeStats(local.stats, r.stats) };
  if (r.nameAt >= local.nameAt) { out.name = r.name; out.nameAt = r.nameAt; }
  if (r.kitAt >= local.kitAt) { out.kit = r.kit; out.kitAt = r.kitAt; }
  return out;
}

// --- saves -----------------------------------------------------------------------------------
const SAVE_KEYS = ['harrier.career', 'harrier.coach', 'harrier.dynasty'];
export const savesNow = () => ({ career: store.get('harrier.career'), coach: store.get('harrier.coach'), dynasty: store.get('harrier.dynasty'), book: store.get('harrier.records') });
// Saves with no profile (from before profiles) are given one. Nothing else in them changes.
export function linkSaves(id) {
  for (const k of SAVE_KEYS) { const s = store.get(k); if (s && typeof s === 'object' && !s.profile) { s.profile = id; store.set(k, s); } }
}

// A line about a save, for the profile page (and synced with the profile).
export function saveSummary(kind, s) {
  if (!s || typeof s !== 'object') return null;
  if (kind === 'career' && s.ath) {
    const h = (s.history || []).filter((x) => x.place);
    const lvl = s.tier === 'pro' ? 'Pro' : s.tier === 'college' ? 'College' : 'High school';
    return { kind, name: fullName(s.ath), line: `${lvl}, season ${s.season || 1}, ${s.team?.name || ''}`.replace(/, $/, ''), races: h.length, wins: h.filter((x) => x.place === 1).length, titles: (s.trophies || []).filter((t) => t.place === 1).length, ...(s.over ? { over: true } : {}) };
  }
  if (kind === 'coach' && Array.isArray(s.squad)) return { kind, name: cleanProfileName(s.name, 'Coach'), line: `Year ${s.year || 1}, ${s.squad.length} athlete${s.squad.length === 1 ? '' : 's'}`, races: 0, wins: 0, titles: 0 };
  if (kind === 'manager' && s.team) return { kind, name: s.team.name || 'Programme', line: `Season ${s.season || 1}`, races: 0, wins: 0, titles: Array.isArray(s.trophies) ? s.trophies.length : 0 };
  return null;
}
// Keep the profile's save summaries up to date with the saves on this device.
export function refreshSaves(p, saves = savesNow(), shared = []) {
  const put = (k, sum) => {
    if (!sum) return;
    const old = p.stats.saves[k];
    const same = old && ['name', 'line', 'races', 'wins', 'titles', 'over'].every((f) => old[f] === sum[f]);
    if (!same) p.stats.saves[k] = cleanSave({ ...sum, at: now() });
  };
  if (saves.career?.profile === p.id) put(`career:${saves.career.seed}`, saveSummary('career', saves.career));
  if (saves.coach?.profile === p.id) put(`coach:${saves.coach.seed}`, saveSummary('coach', saves.coach));
  if (saves.dynasty?.profile === p.id) put(`manager:${saves.dynasty.seed ?? 0}`, saveSummary('manager', saves.dynasty));
  for (const { key, c } of shared) put(key, { ...saveSummary('career', c), kind: 'shared' });
  return p;
}

// --- backfill: stats from saves made before profiles ------------------------------------------
// Career races are counted from the career's race history (as one device, 'saved'); PBs come
// from the career and from the records book. Quick races before profiles weren't kept one by
// one, so they aren't counted.
export function backfill(p, { career = null, book = null } = {}) {
  const s = p.stats, out = { races: 0, pbs: 0 };
  if (career && career.ath && Array.isArray(career.history)) {
    const c = (s.c.saved ||= { races: 0, wins: 0, pods: 0 });
    const runs = career.history.filter((h) => h && h.place && h.time > 0);
    for (const h of runs) {
      c.races++; if (h.place === 1) c.wins++; if (h.place <= 3) c.pods++;
      const key = h.track ? pbKey(null, h.event, true) : pbKey(h.course, h.dist, false);
      if (!(s.best[key] <= h.place)) s.best[key] = h.place;
    }
    out.races = runs.length;
    for (const h of runs.slice(-RECENT).reverse()) s.recent.push(cleanRecent({ id: `bf${career.seed}-${h.s}-${h.key}-${h.event || h.dist}`, d: 0, what: h.meet, where: h.track ? h.venue || '' : courseById(h.course)?.name || '', pl: h.place, of: h.of, t: h.time, mode: 'career' }));
    for (const [k, v] of Object.entries(career.prs || {})) { const [cid, D] = k.split(':'); if (v?.time > 0) setPb(s, pbKey(cid, +D, false), v.time, courseById(cid)?.name || ''); }
    for (const [D, v] of Object.entries(career.track?.prs || {})) if (v?.time > 0) setPb(s, pbKey(null, +D, true), v.time, v.venue || '');
    const sum = saveSummary('career', career); if (sum) s.saves[`career:${career.seed}`] = cleanSave({ ...sum, at: 0 });
  }
  if (book && book.pbs && typeof book.pbs === 'object') {
    for (const o of Object.values(book.pbs)) for (const r of Object.values(o?.rows || {})) {
      if (!(r?.t > 0) || !r.D) continue;
      const trk = !!courseById(r.venue)?.track || String(r.venue).startsWith('v:'); // a local track has its own venue name
      if (setPb(s, trk ? pbKey(null, r.D, true) : pbKey(r.venue, r.D, false), r.t, r.vn || '')) out.pbs++;
    }
  }
  return out;
}
function setPb(s, key, t, where) {
  const pb = s.pb[key];
  if (pb && pb.t <= t + 0.0005) return false;
  s.pb[key] = { t: +(+t).toFixed(3), where, at: 0 };
  return true;
}

// a result in a line, for lists
export const recentLine = (r) => `${r.what}${r.where && r.where !== r.what ? `, ${r.where}` : ''}: ${ordinal(r.pl)} of ${r.of}, ${fmtTime(r.t)}`;
