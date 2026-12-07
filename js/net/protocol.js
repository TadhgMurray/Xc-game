// The multiplayer wire format. Everything here is pure: no DOM, no network.
//
// The host runs the race and sends snapshots of every runner about ten times a second; guests
// send their controls about ten times a second. Messages can be lost and nothing is kept, so
// every message carries absolute state, never a change. Everything that arrives is treated as
// untrusted: decoders check shapes, clamp numbers to legal ranges and drop anything odd.

import { clamp } from '../util.js';

/** A message as it arrives: any fields, all unchecked. @typedef {Record<string, unknown>} Msg */
/** What the game's data says exists (session.js gameChecks).
 * @typedef {{ course(id: string): boolean, track(id: string): boolean, div(k: unknown): k is DivKey,
 *   event(div: DivKey, place: string, D: number): boolean }} Checks */
/** @typedef {import('../sim/types.js').DivKey} DivKey */
/** @typedef {{ kind: 'xc' | 'track', place: string, div: DivKey, ev: number, field: string,
 *   weather: 'settled' | 'live', seed: number }} Setup */
/** @typedef {{ pid: string, name: string, kit: string, level: string, str: string, ready: boolean, host: boolean,
 *   prof?: string, ping?: number }} Player */
/** @typedef {{ i: number, p: string, nm: string, t: string, si: number }} ChatLine */
/** @typedef {'lobby' | 'race' | 'done'} Phase */
/** @typedef {{ ph: Phase, pl: Player[], setup: Setup, rid: number, res: { rid: number, fin: number[] } | null, ck: number,
 *   code: string, name: string, pub: boolean, out: string[], chat: ChatLine[], prev?: string }} Lobby */

export const PROTO = 1;
// The message topics. In the claude.ai room these may need declaring as event topics.
export const TOPICS = { lobby: 'lobby', hello: 'hello', input: 'input', snap: 'snap', bye: 'bye' };

/** @param {unknown} x @returns {x is Msg} */
export const isMsg = (x) => !!x && typeof x === 'object';

// Room codes: four letters and digits, without the ones that are easy to misread.
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function makeCode(rand = Math.random) {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
  return s;
}
/** @param {unknown} s */
export function cleanCode(s) {
  const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[A-Z0-9]{4,6}$/.test(c) ? c : null;
}
const rnd36 = (/** @type {() => number} */ rand) => Math.floor(rand() * 2 ** 31).toString(36);
export const makePid = (rand = Math.random) => 'p' + rnd36(rand) + rnd36(rand);
/** @param {unknown} s @returns {s is string} */
export const okPid = (s) => typeof s === 'string' && /^[a-z0-9_-]{2,40}$/i.test(s);

/** A name someone typed: no control characters or markup, short. (Still escaped wherever it is shown.)
 * @param {unknown} s */
export function cleanName(s, fallback = 'Runner') {
  // eslint-disable-next-line no-control-regex -- control characters are what it strips
  const n = String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return n || fallback;
}
/** @param {unknown} x @param {number} lo @param {number} hi @returns {number} */
const num = (x, lo, hi, d = 0) => (typeof x === 'number' && isFinite(x) ? clamp(x, lo, hi) : d);
/** @param {unknown} x @param {number} lo @param {number} hi */
const int = (x, lo, hi, d = 0) => Math.round(num(x, lo, hi, d));
/** @template {string} T @template D @param {unknown} x @param {readonly T[]} list @param {D} d @returns {T | D} */
const oneOf = (x, list, d) => (/** @type {readonly unknown[]} */ (list).includes(x) ? /** @type {T} */ (x) : d);

// --- a player in the lobby ----------------------------------------------------------
export const LEVEL_KEYS = ['varsity', 'star', 'phenom'];
export const STRENGTH_KEYS = ['allround', 'kicker', 'grinder', 'climber', 'mudder', 'steepler'];
/** the profile a player races as (for head-to-head records): a local id, or an account's
 * @param {unknown} s @returns {s is string} */
export const okProf = (s) => typeof s === 'string' && /^[a-z0-9_:-]{2,64}$/i.test(s);
/** @param {unknown} p @param {string[]} kits @returns {Player | null} */
export function cleanPlayer(p, kits) {
  if (!isMsg(p) || !okPid(p.pid)) return null;
  return {
    pid: p.pid, name: cleanName(p.name), kit: oneOf(p.kit, kits, kits[0]), level: oneOf(p.level, LEVEL_KEYS, 'star'),
    str: oneOf(p.str, STRENGTH_KEYS, 'allround'), ready: !!p.ready, host: !!p.host, ...(okProf(p.prof) ? { prof: p.prof } : {}),
    ...(typeof p.ping === 'number' && isFinite(p.ping) ? { ping: int(p.ping, -1, 9999) } : {}),
  };
}
/** the fields that say who a player is and how they race (not how their connection is)
 * @param {Player | null | undefined} a @param {Player | null | undefined} b */
export const samePlayer = (a, b) => !!a && !!b && /** @type {const} */ (['name', 'kit', 'level', 'str', 'ready', 'prof'])
  .every((k) => a[k] === b[k]);

// --- lobby chat: one line, short, no markup (still escaped wherever it is shown) ---------
export const CHAT_LEN = 80;
export const CHAT_KEEP = 12;
/** @param {unknown} s */
export function cleanChat(s) {
  // eslint-disable-next-line no-control-regex -- control characters are what it strips
  const bad = /[\u0000-\u001f\u007f-\u009f\u2028\u2029<>]/g;
  return String(s ?? '').replace(/<[^<>]{0,40}>/g, '').replace(bad, '').replace(/\s+/g, ' ').trim().slice(0, CHAT_LEN);
}
/** @param {unknown} a @returns {ChatLine[]} */
function cleanChatLog(a) {
  const out = /** @type {ChatLine[]} */ ([]);
  for (const c of Array.isArray(a) ? a.slice(-CHAT_KEEP) : []) {
    if (!isMsg(c) || !Number.isInteger(c.i) || !okPid(c.p)) continue;
    const t = cleanChat(c.t);
    if (t) out.push({ i: int(c.i, 0, 1e9), p: c.p, nm: cleanName(c.nm), t, si: int(c.si, 0, 1e9) });
  }
  return out;
}

// --- the race the host sets up
// the fields: a dual meet, an invitational, a championship, or only the people in the lobby --------------------------------------------------------
// `ok` says which courses, divisions and events exist (from the game data), so this file
// stays free of it: { course(id), track(id), div(key), event(tier, course, D), field(key) }
export const FIELD_KEYS = ['dual', 'inv', 'champ', 'people'];
/** @param {unknown} s @param {Checks} ok @returns {Setup | null} */
export function cleanSetup(s, ok) {
  if (!isMsg(s)) return null;
  const kind = s.kind === 'track' ? 'track' : 'xc', place = typeof s.place === 'string' ? s.place : '';
  if (!(kind === 'track' ? ok.track(place) : ok.course(place)) || !ok.div(s.div)) return null;
  const div = s.div, ev = kind === 'track' ? int(s.ev, 0, 20000) : 0;
  if (kind === 'track' && !ok.event(div, place, ev)) return null;
  const weather = s.weather === 'settled' ? 'settled' : 'live';
  return { kind, place, div, ev, field: oneOf(s.field, FIELD_KEYS, 'inv'), weather, seed: int(s.seed, 0, 2 ** 31 - 1, 1) };
}

// --- the lobby, as the host broadcasts it ---------------------------------------------
export const MAX_ONLINE = 64;
/** @param {unknown} m @param {string[]} kits @param {Checks} ok @returns {Lobby | null} */
export function cleanLobby(m, kits, ok) {
  if (!isMsg(m) || m.v !== PROTO) return null;
  /** @type {Phase | null} */
  const ph = oneOf(m.ph, /** @type {const} */ (['lobby', 'race', 'done']), null), setup = cleanSetup(m.setup, ok);
  if (!ph || !setup) return null;
  const pl = (Array.isArray(m.pl) ? m.pl.slice(0, MAX_ONLINE) : []).map((p) => cleanPlayer(p, kits)).filter((p) => !!p);
  const rid = int(m.rid, 0, 1e9), fin = isMsg(m.res) && int(m.res.rid, 0, 1e9) === rid ? cleanFin(m.res.fin, 1000) : null;
  // the rest came later, and an older host leaves them out: the lobby's name, whether it is
  // listed, who the host has taken out, the chat, and the host it took over from
  const out = Array.isArray(m.out) ? m.out.slice(0, 32).filter(okPid) : [];
  return {
    ph, pl, setup, rid, res: fin ? { rid, fin } : null, ck: int(m.ck, 0, 1e9), code: typeof m.code === 'string' ? m.code.slice(0, 8) : '',
    name: cleanName(m.name, ''), pub: m.pub === true, out, chat: cleanChatLog(m.chat), ...(okPid(m.prev) ? { prev: m.prev } : {}),
  };
}

/** finishers: [idx, time in ms, place, ...] @param {unknown} a @param {number} n */
function cleanFin(a, n) {
  if (!Array.isArray(a) || a.length % 3 || a.length > n * 3) return null;
  const out = /** @type {number[]} */ ([]);
  for (let i = 0; i < a.length; i += 3) {
    const [idx, t, pl] = /** @type {unknown[]} */ (a.slice(i, i + 3));
    const okIdx = Number.isInteger(idx) && Number(idx) >= 0 && Number(idx) < n;
    if (okIdx && Number(t) > 0 && Number(t) < 1e8 && Number.isInteger(pl) && Number(pl) >= 1 && Number(pl) <= n) {
      out.push(Number(idx), Number(t), Number(pl));
    }
  }
  return out;
}
/** @param {{ finishers: { idx: number, place: number, time: number | null }[] }} race */
export const finOf = (race) => race.finishers.flatMap((r) => (r.place && r.time != null ? [r.idx, Math.round(r.time * 1000), r.place] : []));

// --- snapshots: host to guests -------------------------------------------------------
// Five numbers a runner, in race order (runner.idx): distance and lane in cm, speed in cm/s,
// the reserve 0-255, and a set of flags with the dip's lean in the high byte.
export const PER = 5;
const F = { done: 1, bonk: 2, fall: 4, blocked: 8, draft: 16, right: 32 };
/** @typedef {{ auto?: boolean, follow?: boolean, surge?: boolean, touched?: boolean, effort?: number, steer?: number,
 *   base?: number, dialSet?: boolean, dip?: boolean }} Ctrl */
/** @typedef {{ idx: number, s: number, l: number, lt?: number, v: number, w: number, ph: { dprime: number }, done: boolean,
 *   bonk: boolean, fall?: { side: number } | null, blocked: boolean, draft: boolean, lean?: number, ctrl: Ctrl | null,
 *   target?: number, contact?: number, bonks?: number, dipAt?: number | null }} NetRunner */
/** @param {NetRunner} r */
export function runnerFlags(r) {
  const bits = [r.done, r.bonk, !!r.fall, r.blocked, r.draft, (r.fall?.side ?? 0) > 0];
  return bits.reduce((f, b, i) => f | (b ? 1 << i : 0), 0) | (Math.round(clamp(r.lean ?? 0, 0, 1) * 100) << 8);
}
/** @param {number} f */
export function readFlags(f) {
  return {
    done: !!(f & F.done), bonk: !!(f & F.bonk), fall: !!(f & F.fall), blocked: !!(f & F.blocked), draft: !!(f & F.draft),
    side: f & F.right ? 1 : -1, lean: ((f >> 8) & 255) / 100,
  };
}
/** the four switches as bits, in the snapshot's order @param {Ctrl} c */
const switches = (c) => (c.auto ? 1 : 0) | (c.follow ? 2 : 0) | (c.surge ? 4 : 0) | (c.touched ? 8 : 0);
// what the host knows about each person's runner beyond the five numbers: the effort dial,
// the speed they're aiming for, the switches they have on, elbows, how often they've blown up
const HPER = 6;
/**
 * @param {{ runners: NetRunner[], humans: NetRunner[], t: number }} race
 * @param {{ rid: number, q: number, cd?: number, sp?: number, fin?: number[] | null, ev?: unknown[] }} o
 */
export function encodeSnap(race, { rid, q, cd = 0, sp = 0, fin = null, ev = [] }) {
  const r = /** @type {number[]} */ (new Array(race.runners.length * PER));
  for (const x of race.runners) {
    const k = x.idx * PER;
    r[k] = Math.round(x.s * 100); r[k + 1] = Math.round(x.l * 100); r[k + 2] = Math.round((x.v || 0) * 100);
    r[k + 3] = Math.round(clamp(x.w / x.ph.dprime, 0, 1) * 255); r[k + 4] = runnerFlags(x);
  }
  const h = race.humans.flatMap((x) => {
    const c = x.ctrl ?? {};
    return [x.idx, Math.round((c.effort ?? 1) * 1000), Math.round((x.target ?? 0) * 100), switches(c),
      Math.round((x.contact ?? 0) * 100), x.bonks ?? 0];
  });
  return { v: PROTO, rid, q, t: Math.round(race.t * 1000), cd, sp, r, h, ...(fin ? { f: fin } : {}), ev };
}
/** @param {unknown} e */
function cleanEvent(e) {
  if (!Array.isArray(e) || e.length !== 5 || !Number.isInteger(e[0]) || typeof e[4] !== 'string') return [];
  const [seq, t, type, who, text] = /** @type {[number, unknown, unknown, unknown, string]} */ (e);
  return [{
    seq, t: num(t, 0, 1e8) / 1000, type: typeof type === 'string' ? type.replace(/[^a-z]/g, '').slice(0, 10) : 'info',
    // eslint-disable-next-line no-control-regex -- control characters are what it strips
    who: typeof who === 'string' ? who.slice(0, 12) : null, text: text.replace(/[\u0000-\u001f]/g, ' ').slice(0, 240),
  }];
}
/** @param {unknown[]} a @param {number} n */
function cleanHumans(a, n) {
  if (a.length % HPER || a.length > n * HPER) return [];
  const out = [];
  for (let i = 0; i < a.length; i += HPER) {
    const idx = a[i];
    if (!Number.isInteger(idx) || Number(idx) < 0 || Number(idx) >= n) continue;
    const fl = int(a[i + 3], 0, 15);
    out.push({
      idx: Number(idx), effort: num(a[i + 1], 700, 1400, 1000) / 1000, target: num(a[i + 2], 0, 2000) / 100,
      auto: !!(fl & 1), follow: !!(fl & 2), surge: !!(fl & 4), touched: !!(fl & 8),
      contact: num(a[i + 4], 0, 1000) / 100, bonks: int(a[i + 5], 0, 99),
    });
  }
  return out;
}
/** @param {unknown} m @param {number} n */
export function decodeSnap(m, n) {
  if (!isMsg(m) || m.v !== PROTO || !Array.isArray(m.r) || m.r.length !== n * PER) return null;
  const t = num(m.t, 0, 1e8, -1), q = m.q, src = /** @type {unknown[]} */ (m.r);
  if (t < 0 || !Number.isInteger(q)) return null;
  const r = new Float64Array(n * PER), LIM = [[-5000, 6e6, 100], [0, 20000, 100], [0, 2000, 100], [0, 255, 255]];
  for (let k = 0; k < n * PER; k++) {
    const j = k % PER;
    r[k] = j < 4 ? num(src[k], LIM[j][0], LIM[j][1]) / LIM[j][2] : int(src[k], 0, 0xffff);
  }
  return {
    rid: int(m.rid, 0, 1e9), q: /** @type {number} */ (q), t: t / 1000, cd: int(m.cd, 0, 9), sp: num(m.sp, 0, 64), r,
    h: Array.isArray(m.h) ? cleanHumans(m.h, n) : [], f: m.f ? cleanFin(m.f, n) : null,
    ev: Array.isArray(m.ev) ? m.ev.slice(0, 12).flatMap(cleanEvent) : [],
  };
}

// --- controls: guest to host ------------------------------------------------------------
// e: the effort dial x1000, or -1 while the guest has left it where the race set it
// b: surge 1, follow 2, auto 4, touched 8, dip 16; st: steering -1, 0 or 1
/** @param {number} rid @param {Ctrl & { effortSet?: boolean }} c */
export function encodeInput(rid, c) {
  const b = (c.surge ? 1 : 0) | (c.follow ? 2 : 0) | (c.auto ? 4 : 0) | (c.touched ? 8 : 0) | (c.dip ? 16 : 0);
  return { v: PROTO, rid, e: c.effortSet ? Math.round((c.effort ?? 1) * 1000) : -1, b, st: Math.sign(c.steer ?? 0) };
}
/** @typedef {NonNullable<ReturnType<typeof decodeInput>>} Input */
/** @param {unknown} m */
export function decodeInput(m) {
  if (!isMsg(m) || m.v !== PROTO || !Number.isInteger(m.rid)) return null;
  const b = int(m.b, 0, 31), effort = typeof m.e === 'number' && m.e >= 0 ? num(m.e, 700, 1400, 1000) / 1000 : null;
  return {
    rid: /** @type {number} */ (m.rid), effort, surge: !!(b & 1), follow: !!(b & 2), auto: !!(b & 4), touched: !!(b & 8),
    dip: !!(b & 16), steer: m.st === 1 || m.st === -1 ? m.st : 0,
  };
}
/** @param {Parameters<typeof applyInput>[0]} race @param {NetRunner} r @param {Ctrl} c @param {number} e */
function setEffort(race, r, c, e) {
  if (!c.touched && c.base == null && race.inStartSprint?.(r)) c.base = race.defaultEffort(r);
  c.effort = e; c.dialSet = true;
}
/** The host puts a guest's controls on their runner. Only these switches: nothing else about
 * the runner is the guest's to set.
 * @param {{ D: number, inStartSprint?: (r: NetRunner) => boolean, defaultEffort(r: NetRunner): number }} race
 * @param {NetRunner} r @param {Input} inp */
export function applyInput(race, r, inp) {
  const c = r.ctrl; if (!c || r.done) return;
  if (inp.touched) c.touched = true;
  if (inp.effort != null) setEffort(race, r, c, inp.effort);
  c.surge = inp.surge; c.follow = inp.follow && !inp.auto; c.auto = inp.auto;
  if (inp.steer !== (c.steer ?? 0)) { c.steer = inp.steer; if (!inp.steer) r.lt = r.l; }
  if (inp.dip && race.D - r.s < 8 && r.dipAt == null) c.dip = true;
}
