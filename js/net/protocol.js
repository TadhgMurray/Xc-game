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

export const PROTO = 2;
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

// --- compact binary dead-reckoning delta snapshots (100x less bandwidth) -----------------
// Keeps exact quantized state on host and guest; predicts s_pred = s_prev + round(v_prev * dt / 1000)
// and transmits only runners whose residual exceeds a small deadband (plus a rotating self-heal
// sweep so lost frames recover automatically).
const SNAP_MAGIC = 0x53; // 'S'
const ENC = typeof TextEncoder === 'function' ? new TextEncoder() : null;
const DEC = typeof TextDecoder === 'function' ? new TextDecoder() : null;

/** @typedef {{ t: number, s: Int32Array, l: Int32Array, v: Int32Array, w: Uint8Array, f: Uint16Array,
 *   sweep: number, hasInit: boolean, lastH: string }} SnapState */
/** @param {number} n @returns {SnapState} */
export function createSnapState(n) {
  return {
    t: 0, s: new Int32Array(n), l: new Int32Array(n), v: new Int32Array(n),
    w: new Uint8Array(n), f: new Uint16Array(n), sweep: 0, hasInit: false, lastH: '',
  };
}

/** @param {Uint8Array} bytes */
export function bytesToB64(bytes) {
  if (globalThis.Buffer) return globalThis.Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
/** @param {string} s */
export function b64ToBytes(s) {
  if (globalThis.Buffer) return new Uint8Array(globalThis.Buffer.from(s, 'base64'));
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

class BinWriter {
  constructor(cap = 256) { this.b = new Uint8Array(cap); this.o = 0; }
  /** @param {number} need */
  grow(need) {
    if (this.o + need <= this.b.length) return;
    let cap = this.b.length;
    while (cap < this.o + need) cap <<= 1;
    const nb = new Uint8Array(cap); nb.set(this.b); this.b = nb;
  }
  /** @param {number} v */
  u8(v) { this.grow(1); this.b[this.o++] = v & 0xff; }
  /** Unsigned LEB128 varint (up to 32-bit unsigned) @param {number} v */
  uv(v) {
    let x = v >>> 0;
    this.grow(5);
    while (x >= 0x80) { this.b[this.o++] = (x & 0x7f) | 0x80; x >>>= 7; }
    this.b[this.o++] = x;
  }
  /** Signed zigzag varint @param {number} v */
  sv(v) { const n = v | 0; this.uv(((n << 1) ^ (n >> 31)) >>> 0); }
  /** @param {string} s */
  str(s) {
    const bytes = ENC ? ENC.encode(s) : new Uint8Array([...s].map((c) => c.charCodeAt(0) & 0x7f));
    this.uv(bytes.length);
    this.grow(bytes.length);
    this.b.set(bytes, this.o); this.o += bytes.length;
  }
  finish() { return this.b.subarray(0, this.o); }
}

class BinReader {
  /** @param {Uint8Array} b */
  constructor(b) { this.b = b; this.o = 0; this.bad = false; }
  u8() { if (this.o >= this.b.length) { this.bad = true; return 0; } return this.b[this.o++]; }
  uv() {
    let x = 0, shift = 0;
    while (this.o < this.b.length && shift < 35) {
      const byte = this.b[this.o++];
      x |= (byte & 0x7f) << shift;
      if (!(byte & 0x80)) return x >>> 0;
      shift += 7;
    }
    this.bad = true; return 0;
  }
  sv() { const u = this.uv(); return (u >>> 1) ^ -(u & 1); }
  str(maxLen = 256) {
    const len = this.uv();
    if (len > maxLen || this.o + len > this.b.length) { this.bad = true; return ''; }
    const slice = this.b.subarray(this.o, this.o + len);
    this.o += len;
    return DEC ? DEC.decode(slice) : String.fromCharCode(...slice);
  }
}

/**
 * A keyframe: every runner, each relative to the one before. @param {BinWriter} W
 * @param {{ runners: NetRunner[] }} race @param {SnapState} st @param {number} F_VIS
 */
function writeKeyframe(W, race, st, F_VIS) {
  const n = race.runners.length;
  let ps = 0, pl = 0, pv = 0;
  for (let i = 0; i < n; i++) {
    const x = race.runners[i];
    const cs = Math.round(x.s * 100), cl = Math.round(x.l * 100), cv = Math.round((x.v || 0) * 100);
    const cw = Math.round(clamp(x.w / x.ph.dprime, 0, 1) * 255);
    const cf = x.ctrl ? runnerFlags(x) : (runnerFlags(x) & F_VIS);
    W.sv(cs - ps); W.sv(cl - pl); W.sv(cv - pv); W.u8(cw); W.uv(cf);
    ps = cs; pl = cl; pv = cv;
    st.s[i] = cs; st.l[i] = cl; st.v[i] = cv; st.w[i] = cw; st.f[i] = cf;
  }
  st.hasInit = true;
}

/**
 * A delta: only the runners whose position, line, speed, reserve or flags moved off what the
 * guest predicts (dead reckoning), past a threshold, plus one runner a frame swept in turn.
 * @param {BinWriter} W @param {{ runners: NetRunner[] }} race @param {SnapState} st
 * @param {{ q: number, tMs: number, F_VIS: number }} o
 */
function writeDelta(W, race, st, { q, tMs, F_VIS }) {
  const n = race.runners.length;
  const dtMs = tMs - st.t;
  const sweepIdx = n > 0 ? st.sweep % n : -1;
  st.sweep = (st.sweep + 1) % Math.max(1, n);
  // Reserve count byte/varint by collecting indices first
  const chIdx = [];
  const chMask = [];
  const chVals = [];
  const aiTick = (q & 1) === 0;
  for (let i = 0; i < n; i++) {
    const x = race.runners[i];
    const cs = Math.round(x.s * 100), cl = Math.round(x.l * 100), cv = Math.round((x.v || 0) * 100);
    const cw = Math.round(clamp(x.w / x.ph.dprime, 0, 1) * 255);
    const isHum = !!x.ctrl;
    const cf = isHum ? runnerFlags(x) : (runnerFlags(x) & F_VIS);
    const predS = st.s[i] + Math.round((st.v[i] * dtMs) / 1000);
    const ds = cs - predS, dl = cl - st.l[i], dv = cv - st.v[i], dw = cw - st.w[i], df = cf !== st.f[i];
    let mask = 0;
    if (isHum || aiTick || df) {
      const force = i === sweepIdx;
      const tS = isHum ? 4 : 25, tL = isHum ? 3 : 25, tV = isHum ? 4 : 25, tW = isHum ? 2 : 16;
      if (Math.abs(ds) > tS || (force && Math.abs(ds) > 5)) mask |= 1;
      if (Math.abs(dl) > tL || (force && Math.abs(dl) > 5)) mask |= 2;
      if (Math.abs(dv) > tV || (force && Math.abs(dv) > 5)) mask |= 4;
      if (Math.abs(dw) > tW || (force && Math.abs(dw) > 5)) mask |= 8;
      if (df) mask |= 16;
    }
    // Keep encoder state locked to exactly what decoder will reconstruct
    st.s[i] = mask & 1 ? cs : predS;
    if (mask & 2) st.l[i] = cl;
    if (mask & 4) st.v[i] = cv;
    if (mask & 8) st.w[i] = cw;
    if (mask & 16) st.f[i] = cf;
    if (mask) {
      chIdx.push(i); chMask.push(mask);
      chVals.push(ds, dl, dv, dw, cf);
    }
  }
  W.uv(chIdx.length);
  let prevI = 0;
  for (let k = 0; k < chIdx.length; k++) {
    const idx = chIdx[k], mask = chMask[k], base = k * 5;
    W.uv(idx - prevI); prevI = idx;
    W.u8(mask);
    if (mask & 1) W.sv(chVals[base]);
    if (mask & 2) W.sv(chVals[base + 1]);
    if (mask & 4) W.sv(chVals[base + 2]);
    if (mask & 8) W.sv(chVals[base + 3]);
    if (mask & 16) W.uv(chVals[base + 4]);
  }
}

/**
 * The humans' controls, finishers and race events, where there are any to send.
 * @param {BinWriter} W @param {number[] | null} h @param {number[] | null} fin @param {unknown[] | null} ev
 */
function writeExtras(W, h, fin, ev) {
  if (h) {
    W.uv(h.length / HPER);
    for (let i = 0; i < h.length; i += HPER) {
      W.uv(h[i]); W.uv(h[i + 1]); W.uv(h[i + 2]); W.u8(h[i + 3]); W.uv(h[i + 4]); W.uv(h[i + 5]);
    }
  }
  if (fin) {
    W.uv(fin.length / 3);
    for (let i = 0; i < fin.length; i += 3) { W.uv(fin[i]); W.uv(fin[i + 1]); W.uv(fin[i + 2]); }
  }
  if (ev) {
    const evs = ev.slice(0, 12);
    W.uv(evs.length);
    for (const e of evs) {
      const a = /** @type {[number, number, string, string, string]} */ (e);
      W.uv(a[0]); W.uv(a[1]); W.str(String(a[2] ?? '')); W.str(String(a[3] ?? '')); W.str(String(a[4] ?? ''));
    }
  }
}

/**
 * Encode a compact binary delta (or keyframe) snapshot using dead-reckoning against `st`.
 * @param {{ runners: NetRunner[], humans: NetRunner[], t: number }} race
 * @param {{ rid: number, q: number, cd?: number, sp?: number, fin?: number[] | null, ev?: unknown[], keyframe?: boolean }} o
 * @param {SnapState} st
 * @returns {Uint8Array}
 */
export function encodeSnapDelta(race, { rid, q, cd = 0, sp = 0, fin = null, ev = [], keyframe = false }, st) {
  const n = race.runners.length, tMs = Math.round(race.t * 1000);
  const full = keyframe || !st.hasInit || tMs < st.t;
  const h = race.humans.flatMap((x) => {
    const c = x.ctrl ?? {};
    return [x.idx, Math.round((c.effort ?? 1) * 1000), Math.round((x.target ?? 0) * 100), switches(c),
      Math.round((x.contact ?? 0) * 100), x.bonks ?? 0];
  });
  const hKey = h.join(',');
  const sendH = full || hKey !== st.lastH;
  if (sendH) st.lastH = hKey;
  const hasFin = !!fin?.length;
  const hasEv = !!ev?.length;
  const hdr = (full ? 1 : 0) | (sendH ? 2 : 0) | (hasFin ? 4 : 0) | (hasEv ? 8 : 0);

  const W = new BinWriter(full ? n * 8 + 64 : 128);
  W.u8(SNAP_MAGIC); W.u8(hdr);
  W.uv(rid); W.uv(q); W.uv(tMs); W.u8(cd); W.uv(Math.round(sp * 100));

  const F_VIS = F.done | F.bonk | F.fall | F.right | 0xff00; // flags that actually affect rendering of AI runners
  if (full) writeKeyframe(W, race, st, F_VIS);
  else writeDelta(W, race, st, { q, tMs, F_VIS });
  st.t = tMs;

  writeExtras(W, sendH ? h : null, hasFin ? fin : null, hasEv ? ev : null);
  return W.finish();
}

/** A keyframe into `st`; false if it is malformed. @param {BinReader} R @param {number} n @param {SnapState} st */
function readKeyframe(R, n, st) {
  let ps = 0, pl = 0, pv = 0;
  for (let i = 0; i < n; i++) {
    ps += R.sv(); pl += R.sv(); pv += R.sv();
    const cw = R.u8(), cf = R.uv();
    if (R.bad) return false;
    st.s[i] = clamp(ps, -5000, 6e6); st.l[i] = clamp(pl, 0, 20000);
    st.v[i] = clamp(pv, 0, 2000); st.w[i] = cw; st.f[i] = cf & 0xffff;
  }
  st.hasInit = true;
  return true;
}

/**
 * A delta into `st`, after moving every runner on by its speed; false if it is malformed.
 * @param {BinReader} R @param {number} n @param {SnapState} st @param {number} tMs
 */
function readDelta(R, n, st, tMs) {
  if (!st.hasInit) return false;
  const dtMs = Math.max(0, tMs - st.t);
  for (let i = 0; i < n; i++) st.s[i] = clamp(st.s[i] + Math.round((st.v[i] * dtMs) / 1000), -5000, 6e6);
  const count = R.uv();
  if (R.bad || count > n) return false;
  let idx = 0;
  for (let k = 0; k < count; k++) {
    idx += R.uv();
    const mask = R.u8();
    if (R.bad || idx < 0 || idx >= n) return false;
    if (mask & 1) st.s[idx] = clamp(st.s[idx] + R.sv(), -5000, 6e6);
    if (mask & 2) st.l[idx] = clamp(st.l[idx] + R.sv(), 0, 20000);
    if (mask & 4) st.v[idx] = clamp(st.v[idx] + R.sv(), 0, 2000);
    if (mask & 8) st.w[idx] = clamp(st.w[idx] + R.sv(), 0, 255);
    if (mask & 16) st.f[idx] = R.uv() & 0xffff;
    if (R.bad) return false;
  }
  return true;
}

/**
 * The humans' controls, finishers and events after the runners; null if malformed.
 * @param {BinReader} R @param {number} n @param {{ hasH: boolean, hasFin: boolean, hasEv: boolean }} has
 */
function readExtras(R, n, { hasH, hasFin, hasEv }) {
  const h = [];
  if (hasH) {
    const hn = R.uv();
    if (R.bad || hn > n) return null;
    for (let i = 0; i < hn; i++) {
      const idx = R.uv(), eff = R.uv(), tgt = R.uv(), fl = R.u8(), con = R.uv(), bnk = R.uv();
      if (R.bad) return null;
      if (idx < n) h.push({
        idx, effort: num(eff, 700, 1400, 1000) / 1000, target: num(tgt, 0, 2000) / 100,
        auto: !!(fl & 1), follow: !!(fl & 2), surge: !!(fl & 4), touched: !!(fl & 8),
        contact: num(con, 0, 1000) / 100, bonks: int(bnk, 0, 99),
      });
    }
  }
  /** @type {number[] | null} */
  let f = null;
  if (hasFin) {
    const fn = R.uv();
    if (R.bad || fn > n) return null;
    f = [];
    for (let i = 0; i < fn; i++) {
      const idx = R.uv(), tm = R.uv(), pl = R.uv();
      if (R.bad) return null;
      if (idx < n && tm > 0 && tm < 1e8 && pl >= 1 && pl <= n) f.push(idx, tm, pl);
    }
  }
  const ev = [];
  if (hasEv) {
    const en = R.uv();
    if (R.bad || en > 12) return null;
    for (let i = 0; i < en; i++) {
      const seq = R.uv(), tm = R.uv(), type = R.str(16), who = R.str(16), text = R.str(260);
      if (R.bad) return null;
      ev.push(...cleanEvent([seq, tm, type, who, text]));
    }
  }
  return { h, f, ev };
}

/**
 * Decode a binary delta (or keyframe) snapshot into the same structure as decodeSnap().
 * @param {unknown} m @param {number} n @param {SnapState} st
 */
export function decodeSnapDelta(m, n, st) {
  /** @type {Uint8Array | null} */
  let bytes;
  if (m instanceof Uint8Array) bytes = m;
  else if (isMsg(m) && m._bin instanceof Uint8Array) bytes = m._bin;
  else if (isMsg(m) && m.v === PROTO && typeof m.b === 'string') {
    try { bytes = b64ToBytes(m.b); } catch { return null; }
  } else {
    return decodeSnap(m, n);
  }
  if (!bytes || bytes.length < 7 || bytes[0] !== SNAP_MAGIC) return null;
  const R = new BinReader(bytes);
  R.u8(); // magic
  const hdr = R.u8();
  const full = !!(hdr & 1), hasH = !!(hdr & 2), hasFin = !!(hdr & 4), hasEv = !!(hdr & 8);
  const rid = int(R.uv(), 0, 1e9), q = R.uv(), tMs = num(R.uv(), 0, 1e8, -1);
  const cd = int(R.u8(), 0, 9), sp = num(R.uv() / 100, 0, 64);
  if (R.bad || tMs < 0) return null;

  if (!(full ? readKeyframe(R, n, st) : readDelta(R, n, st, tMs))) return null;
  st.t = tMs;

  const r = new Float64Array(n * PER);
  for (let i = 0; i < n; i++) {
    const k = i * PER;
    r[k] = st.s[i] / 100; r[k + 1] = st.l[i] / 100; r[k + 2] = st.v[i] / 100;
    r[k + 3] = st.w[i] / 255; r[k + 4] = st.f[i];
  }

  const x = readExtras(R, n, { hasH, hasFin, hasEv });
  if (!x) return null;
  return { rid, q, t: tMs / 1000, cd, sp, r, ...x };
}

// --- deterministic lockstep frames -------------------------------------------------------
// Host and guests run the exact same deterministic Race.step(LOCKSTEP_DT); the host sends
// five times a second only the tick it has reached, a 16-bit checksum of every runner's
// place on the course, and the players' control changes. A frame:
//   magic, flags (1 countdown, 2 speed, 4 changes), rid, tick, checksum (2 bytes),
//   [countdown], [speed x100], [count, then per change: ticks before this frame, runner,
//   effort x1000 (-1: left to the race), switches and steering in one byte]
// The countdown and the speed go only when they change (and every few seconds); each
// change goes in two frames. An idle frame is 7 bytes.
export const LOCKSTEP_DT = 0.1;
export const LOCKSTEP_MAGIC = 0x4d;

/**
 * A 16-bit checksum of every runner's distance and line, to the centimetre: two machines
 * whose races have parted disagree within a frame or two.
 * @param {{ runners: { s: number, l: number }[] }} race
 */
export function raceChecksum(race) {
  let h = 0x811c9dc5;
  for (const r of race.runners) {
    h = Math.imul(h ^ Math.round(r.s * 100), 0x01000193);
    h = Math.imul(h ^ Math.round(r.l * 100), 0x01000193);
  }
  return (h ^ (h >>> 16)) & 0xffff;
}

/** @typedef {{ tick: number, idx: number, effort: number, sw: number, steer: number }} LockChange */
/**
 * @param {{ rid: number, tick: number, cd?: number | null, sp?: number | null, ck?: number, changes?: LockChange[] }} o
 *   cd and sp left out (null) when they haven't changed
 * @returns {Uint8Array}
 */
export function encodeLockstepFrame({ rid, tick, cd = null, sp = null, ck = 0, changes = [] }) {
  const W = new BinWriter(16 + changes.length * 6);
  W.u8(LOCKSTEP_MAGIC);
  W.u8((cd != null ? 1 : 0) | (sp != null ? 2 : 0) | (changes.length ? 4 : 0));
  W.uv(rid); W.uv(tick); W.u8((ck >> 8) & 0xff); W.u8(ck & 0xff);
  if (cd != null) W.u8(cd & 0xff);
  if (sp != null) W.uv(Math.round(sp * 100));
  if (changes.length) {
    W.uv(changes.length);
    for (const ch of changes) {
      W.uv(Math.max(0, tick - ch.tick)); W.uv(ch.idx); W.sv(ch.effort);
      W.u8((ch.sw & 0x1f) | (((Math.sign(ch.steer) + 1) & 3) << 5));
    }
  }
  return W.finish();
}

/**
 * Decode a lockstep frame, or null if it isn't one (or is malformed). cd and sp are null
 * when the frame leaves them out.
 * @param {unknown} m @param {number} n
 */
export function decodeLockstepFrame(m, n) {
  /** @type {Uint8Array | null} */
  let bytes = null;
  if (m instanceof Uint8Array) bytes = m;
  else if (isMsg(m) && m._bin instanceof Uint8Array) bytes = m._bin;
  else if (isMsg(m) && m.v === PROTO && typeof m.b === 'string') {
    try { bytes = b64ToBytes(m.b); } catch { return null; }
  }
  if (!bytes || bytes.length < 6 || bytes[0] !== LOCKSTEP_MAGIC) return null;
  const R = new BinReader(bytes);
  R.u8(); // magic
  const fl = R.u8();
  const rid = int(R.uv(), 0, 1e9), tick = R.uv(), ck = (R.u8() << 8) | R.u8();
  const cd = fl & 1 ? int(R.u8(), 0, 9) : null;
  const sp = fl & 2 ? num(R.uv() / 100, 0, 64) : null;
  const count = fl & 4 ? R.uv() : 0;
  if (R.bad || count > 256) return null;
  /** @type {LockChange[]} */
  const changes = [];
  for (let i = 0; i < count; i++) {
    const back = R.uv(), idx = R.uv(), eff = R.sv(), b = R.u8();
    if (R.bad) return null;
    const st = ((b >> 5) & 3) - 1;
    if (idx < n && back <= tick) {
      changes.push({ tick: tick - back, idx, effort: eff >= 0 ? int(eff, 700, 1400, 1000) : -1, sw: b & 0x1f, steer: st === 1 || st === -1 ? st : 0 });
    }
  }
  return { rid, tick, cd, sp, ck, changes };
}

// --- controls: guest to host ------------------------------------------------------------
// e: the effort dial x1000, or -1 while the guest has left it where the race set it
// b: surge 1, follow 2, auto 4, touched 8, dip 16; st: steering -1, 0 or 1
/** @param {number} rid @param {Partial<Ctrl> & { effortSet?: boolean, resync?: boolean }} c */
export function encodeInput(rid, c) {
  const b = (c.surge ? 1 : 0) | (c.follow ? 2 : 0) | (c.auto ? 4 : 0) | (c.touched ? 8 : 0) | (c.dip ? 16 : 0);
  const m = { v: PROTO, rid, e: c.effortSet ? Math.round((c.effort ?? 1) * 1000) : -1, b, st: Math.sign(c.steer ?? 0) };
  // rs: this guest needs the host's snapshots (their own race has drifted, or they came in late)
  return c.resync ? { ...m, rs: 1 } : m;
}
// over the relay, a racing guest's hello (who it's for, and the host's clock echoed for the
// round trip) goes as bytes: magic, the host's id, then e (in two halves) and ed if there's an echo
const HELLO_MAGIC = 0x48;
/** @param {{ to: string, e?: number, ed?: number }} h @returns {Uint8Array} */
export function packHello({ to, e, ed }) {
  const W = new BinWriter(32);
  W.u8(HELLO_MAGIC); W.str(to);
  if (e != null && ed != null) { const ms = Math.max(0, Math.round(e)); W.uv(Math.floor(ms / 4294967296)); W.uv(ms % 4294967296); W.uv(Math.max(0, Math.round(ed))); }
  return W.finish();
}
/** @param {Uint8Array} u @returns {{ to: string, e?: number, ed?: number } | null} */
export function unpackHello(u) {
  if (u.length < 2 || u[0] !== HELLO_MAGIC) return null;
  const R = new BinReader(u); R.u8();
  const to = R.str(64);
  if (R.bad) return null;
  if (R.o >= u.length) return { to };
  const hi = R.uv(), lo = R.uv(), ed = R.uv();
  return R.bad ? { to } : { to, e: hi * 4294967296 + lo, ed };
}
// over the relay, controls go as 4 to 6 bytes: magic, rid, effort, switches (with rs as 32), steering
const INPUT_MAGIC = 0x49;
/** @param {ReturnType<typeof encodeInput>} m @returns {Uint8Array} */
export function packInput(m) {
  const W = new BinWriter(12);
  W.u8(INPUT_MAGIC); W.uv(m.rid); W.sv(m.e); W.u8((m.b & 31) | ('rs' in m && m.rs ? 32 : 0)); W.u8(m.st + 1);
  return W.finish();
}
/** the message encodeInput made, from packInput's bytes (null if they aren't that) @param {Uint8Array} u */
export function unpackInput(u) {
  if (u.length < 5 || u[0] !== INPUT_MAGIC) return null;
  const R = new BinReader(u); R.u8();
  const rid = R.uv(), e = R.sv(), b = R.u8(), st = R.u8() - 1;
  if (R.bad) return null;
  return { v: PROTO, rid, e, b: b & 31, st, ...(b & 32 ? { rs: 1 } : {}) };
}
/** @typedef {NonNullable<ReturnType<typeof decodeInput>>} Input */
/** @param {unknown} m */
export function decodeInput(m) {
  if (!isMsg(m) || m.v !== PROTO || !Number.isInteger(m.rid)) return null;
  const b = int(m.b, 0, 31), effort = typeof m.e === 'number' && m.e >= 0 ? num(m.e, 700, 1400, 1000) / 1000 : null;
  return {
    rid: /** @type {number} */ (m.rid), effort, surge: !!(b & 1), follow: !!(b & 2), auto: !!(b & 4), touched: !!(b & 8),
    dip: !!(b & 16), steer: m.st === 1 || m.st === -1 ? m.st : 0, resync: m.rs === 1,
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
