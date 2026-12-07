// The multiplayer wire format. Everything here is pure: no DOM, no network.
//
// The host runs the race and sends snapshots of every runner about ten times a second; guests
// send their controls about ten times a second. Messages can be lost and nothing is kept, so
// every message carries absolute state, never a change. Everything that arrives is treated as
// untrusted: decoders check shapes, clamp numbers to legal ranges and drop anything odd.

import { clamp } from '../util.js';

export const PROTO = 1;
// The message topics. In the claude.ai room these may need declaring as event topics.
export const TOPICS = { lobby: 'lobby', hello: 'hello', input: 'input', snap: 'snap', bye: 'bye' };

// Room codes: four letters and digits, without the ones that are easy to misread.
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function makeCode(rand = Math.random) { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]; return s; }
export function cleanCode(s) { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return /^[A-Z0-9]{4,6}$/.test(c) ? c : null; }
export const makePid = (rand = Math.random) => 'p' + Math.floor(rand() * 2 ** 31).toString(36) + Math.floor(rand() * 2 ** 31).toString(36);
export const okPid = (s) => typeof s === 'string' && /^[a-z0-9_-]{2,40}$/i.test(s);

// A name someone typed: no control characters or markup, short. (Still escaped wherever it is shown.)
export function cleanName(s, fallback = 'Runner') {
  const n = String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return n || fallback;
}
const num = (x, lo, hi, d = 0) => (typeof x === 'number' && isFinite(x) ? clamp(x, lo, hi) : d);
const int = (x, lo, hi, d = 0) => Math.round(num(x, lo, hi, d));
const oneOf = (x, list, d) => (list.includes(x) ? x : d);

// --- a player in the lobby ----------------------------------------------------------
export const LEVEL_KEYS = ['varsity', 'star', 'phenom'];
export const STRENGTH_KEYS = ['allround', 'kicker', 'grinder', 'climber', 'mudder', 'steepler'];
// the profile a player races as (for head-to-head records): a local id, or an account's
export const okProf = (s) => typeof s === 'string' && /^[a-z0-9_:-]{2,64}$/i.test(s);
export function cleanPlayer(p, kits) {
  if (!p || typeof p !== 'object' || !okPid(p.pid)) return null;
  return { pid: p.pid, name: cleanName(p.name), kit: oneOf(p.kit, kits, kits[0]), level: oneOf(p.level, LEVEL_KEYS, 'star'), str: oneOf(p.str, STRENGTH_KEYS, 'allround'), ready: !!p.ready, host: !!p.host, ...(okProf(p.prof) ? { prof: p.prof } : {}), ...(typeof p.ping === 'number' && isFinite(p.ping) ? { ping: int(p.ping, -1, 9999) } : {}) };
}
// the fields that say who a player is and how they race (not how their connection is)
export const samePlayer = (a, b) => !!a && !!b && ['name', 'kit', 'level', 'str', 'ready', 'prof'].every((k) => a[k] === b[k]);

// --- lobby chat: one line, short, no markup (still escaped wherever it is shown) ---------
export const CHAT_LEN = 80;
export function cleanChat(s) { return String(s ?? '').replace(/<[^<>]{0,40}>/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, CHAT_LEN); }
function cleanChatLog(a) {
  if (!Array.isArray(a)) return [];
  const out = [];
  for (const c of a.slice(-CHAT_KEEP)) {
    if (!c || typeof c !== 'object' || !Number.isInteger(c.i) || !okPid(c.p)) continue;
    const t = cleanChat(c.t); if (!t) continue;
    out.push({ i: int(c.i, 0, 1e9), p: c.p, nm: cleanName(c.nm), t, si: int(c.si, 0, 1e9) });
  }
  return out;
}
export const CHAT_KEEP = 12;

// --- the race the host sets up
// the fields: a dual meet, an invitational, a championship, or only the people in the lobby --------------------------------------------------------
// `ok` says which courses, divisions and events exist (from the game data), so this file
// stays free of it: { course(id), track(id), div(key), event(tier, course, D), field(key) }
export const FIELD_KEYS = ['dual', 'inv', 'champ', 'people'];
export function cleanSetup(s, ok) {
  if (!s || typeof s !== 'object') return null;
  const kind = s.kind === 'track' ? 'track' : 'xc';
  const place = typeof s.place === 'string' ? s.place : '';
  if (!(kind === 'track' ? ok.track(place) : ok.course(place))) return null;
  if (!ok.div(s.div)) return null;
  const ev = kind === 'track' ? int(s.ev, 0, 20000) : 0;
  if (kind === 'track' && !ok.event(s.div, place, ev)) return null;
  return { kind, place, div: s.div, ev, field: oneOf(s.field, FIELD_KEYS, 'inv'), weather: s.weather === 'settled' ? 'settled' : 'live', seed: int(s.seed, 0, 2 ** 31 - 1, 1) };
}

// --- the lobby, as the host broadcasts it ---------------------------------------------
export const MAX_ONLINE = 64;
export function cleanLobby(m, kits, ok) {
  if (!m || typeof m !== 'object' || m.v !== PROTO) return null;
  const ph = oneOf(m.ph, ['lobby', 'race', 'done'], null);
  if (!ph) return null;
  const pl = (Array.isArray(m.pl) ? m.pl.slice(0, MAX_ONLINE) : []).map((p) => cleanPlayer(p, kits)).filter(Boolean);
  const setup = cleanSetup(m.setup, ok);
  if (!setup) return null;
  const rid = int(m.rid, 0, 1e9);
  let res = null;
  if (m.res && typeof m.res === 'object' && int(m.res.rid, 0, 1e9) === rid) {
    const fin = cleanFin(m.res.fin, 1000);
    if (fin) res = { rid, fin };
  }
  // the rest came later, and an older host leaves them out: the lobby's name, whether it is
  // listed, who the host has taken out, the chat, and the host it took over from
  const out = Array.isArray(m.out) ? m.out.slice(0, 32).filter(okPid) : [];
  return { ph, pl, setup, rid, res, ck: int(m.ck, 0, 1e9), code: typeof m.code === 'string' ? m.code.slice(0, 8) : '', name: cleanName(m.name, ''), pub: m.pub === true, out, chat: cleanChatLog(m.chat), ...(okPid(m.prev) ? { prev: m.prev } : {}) };
}

// finishers: [idx, time in ms, place, ...]
function cleanFin(a, n) {
  if (!Array.isArray(a) || a.length % 3 || a.length > n * 3) return null;
  const out = [];
  for (let i = 0; i < a.length; i += 3) {
    const idx = a[i], t = a[i + 1], pl = a[i + 2];
    if (!Number.isInteger(idx) || idx < 0 || idx >= n || !(t > 0 && t < 1e8) || !Number.isInteger(pl) || pl < 1 || pl > n) continue;
    out.push(idx, t, pl);
  }
  return out;
}
export const finOf = (race) => { const a = []; for (const r of race.finishers) if (r.place && r.time != null) a.push(r.idx, Math.round(r.time * 1000), r.place); return a; };

// --- snapshots: host to guests -------------------------------------------------------
// Five numbers a runner, in race order (runner.idx): distance and lane in cm, speed in cm/s,
// the reserve 0-255, and a set of flags with the dip's lean in the high byte.
export const PER = 5;
const F = { done: 1, bonk: 2, fall: 4, blocked: 8, draft: 16, right: 32 };
export function runnerFlags(r) {
  return (r.done ? F.done : 0) | (r.bonk ? F.bonk : 0) | (r.fall ? F.fall : 0) | (r.blocked ? F.blocked : 0) | (r.draft ? F.draft : 0) | (r.fall?.side > 0 ? F.right : 0) | (Math.round(clamp(r.lean || 0, 0, 1) * 100) << 8);
}
export function readFlags(f) {
  return { done: !!(f & F.done), bonk: !!(f & F.bonk), fall: !!(f & F.fall), blocked: !!(f & F.blocked), draft: !!(f & F.draft), side: f & F.right ? 1 : -1, lean: ((f >> 8) & 255) / 100 };
}
// what the host knows about each person's runner beyond the five numbers: the effort dial,
// the speed they're aiming for, the switches they have on, elbows, how often they've blown up
const HPER = 6;
export function encodeSnap(race, { rid, q, cd = 0, sp = 0, fin = null, ev = [] }) {
  const r = new Array(race.runners.length * PER);
  for (const x of race.runners) {
    const k = x.idx * PER;
    r[k] = Math.round(x.s * 100); r[k + 1] = Math.round(x.l * 100); r[k + 2] = Math.round((x.v || 0) * 100);
    r[k + 3] = Math.round(clamp(x.w / x.ph.dprime, 0, 1) * 255); r[k + 4] = runnerFlags(x);
  }
  const h = [];
  for (const x of race.humans) {
    const c = x.ctrl || {};
    h.push(x.idx, Math.round((c.effort || 1) * 1000), Math.round((x.target || 0) * 100), (c.auto ? 1 : 0) | (c.follow ? 2 : 0) | (c.surge ? 4 : 0) | (c.touched ? 8 : 0), Math.round((x.contact || 0) * 100), x.bonks || 0);
  }
  return { v: PROTO, rid, q, t: Math.round(race.t * 1000), cd, sp, r, h, ...(fin ? { f: fin } : {}), ev };
}
export function decodeSnap(m, n) {
  if (!m || typeof m !== 'object' || m.v !== PROTO || !Array.isArray(m.r) || m.r.length !== n * PER) return null;
  const t = num(m.t, 0, 1e8, -1);
  if (t < 0 || !Number.isInteger(m.q)) return null;
  const r = new Float64Array(n * PER);
  for (let i = 0; i < n; i++) {
    const k = i * PER;
    r[k] = num(m.r[k], -5000, 6e6) / 100; r[k + 1] = num(m.r[k + 1], 0, 20000) / 100; r[k + 2] = num(m.r[k + 2], 0, 2000) / 100;
    r[k + 3] = num(m.r[k + 3], 0, 255) / 255; r[k + 4] = int(m.r[k + 4], 0, 0xffff);
  }
  const h = [];
  if (Array.isArray(m.h) && m.h.length % HPER === 0 && m.h.length <= n * HPER) {
    for (let i = 0; i < m.h.length; i += HPER) {
      const idx = m.h[i];
      if (!Number.isInteger(idx) || idx < 0 || idx >= n) continue;
      const fl = int(m.h[i + 3], 0, 15);
      h.push({ idx, effort: num(m.h[i + 1], 700, 1400, 1000) / 1000, target: num(m.h[i + 2], 0, 2000) / 100, auto: !!(fl & 1), follow: !!(fl & 2), surge: !!(fl & 4), touched: !!(fl & 8), contact: num(m.h[i + 4], 0, 1000) / 100, bonks: int(m.h[i + 5], 0, 99) });
    }
  }
  const ev = [];
  if (Array.isArray(m.ev)) for (const e of m.ev.slice(0, 12)) {
    if (!Array.isArray(e) || e.length !== 5 || !Number.isInteger(e[0]) || typeof e[4] !== 'string') continue;
    ev.push({ seq: e[0], t: num(e[1], 0, 1e8) / 1000, type: typeof e[2] === 'string' ? e[2].replace(/[^a-z]/g, '').slice(0, 10) : 'info', who: typeof e[3] === 'string' ? e[3].slice(0, 12) : null, text: e[4].replace(/[\u0000-\u001f]/g, ' ').slice(0, 240) });
  }
  return { rid: int(m.rid, 0, 1e9), q: m.q, t: t / 1000, cd: int(m.cd, 0, 9), sp: num(m.sp, 0, 64), r, h, f: m.f ? cleanFin(m.f, n) : null, ev };
}

// --- controls: guest to host ------------------------------------------------------------
// e: the effort dial x1000, or -1 while the guest has left it where the race set it
// b: surge 1, follow 2, auto 4, touched 8, dip 16; st: steering -1, 0 or 1
export function encodeInput(rid, c) {
  return { v: PROTO, rid, e: c.effortSet ? Math.round(c.effort * 1000) : -1, b: (c.surge ? 1 : 0) | (c.follow ? 2 : 0) | (c.auto ? 4 : 0) | (c.touched ? 8 : 0) | (c.dip ? 16 : 0), st: c.steer > 0 ? 1 : c.steer < 0 ? -1 : 0 };
}
export function decodeInput(m) {
  if (!m || typeof m !== 'object' || m.v !== PROTO || !Number.isInteger(m.rid)) return null;
  const b = int(m.b, 0, 31);
  return { rid: m.rid, effort: typeof m.e === 'number' && m.e >= 0 ? num(m.e, 700, 1400, 1000) / 1000 : null, surge: !!(b & 1), follow: !!(b & 2), auto: !!(b & 4), touched: !!(b & 8), dip: !!(b & 16), steer: m.st === 1 ? 1 : m.st === -1 ? -1 : 0 };
}
// The host puts a guest's controls on their runner. Only these switches: nothing else about
// the runner is the guest's to set.
export function applyInput(race, r, inp) {
  const c = r.ctrl; if (!c || r.done) return;
  if (inp.touched) c.touched = true;
  if (inp.effort != null) { if (!c.touched && c.base == null && race.inStartSprint?.(r)) c.base = race.defaultEffort(r); c.effort = inp.effort; c.dialSet = true; }
  c.surge = inp.surge; c.follow = inp.follow && !inp.auto; c.auto = inp.auto;
  if (inp.steer !== (c.steer || 0)) { c.steer = inp.steer; if (!inp.steer) r.lt = r.l; }
  if (inp.dip && race.D - r.s < 8 && r.dipAt == null) c.dip = true;
}
