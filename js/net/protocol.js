// The multiplayer wire format. Pure: no DOM, no network.
// Normal races use 7-byte deterministic lockstep frames; late join / drift fallback uses
// stateless compact binary snapshots (self-contained, zero state, ~6x smaller than JSON).

import { cleanPick } from '../data/hours.js';
import { cleanWx } from '../sim/forecast.js';
import { cleanTime } from '../sim/timeOfYear.js';
import { clamp } from '../util.js';
import { wholeReserve } from '../sim/athlete.js';
import { cleanCuts } from './cutSync.js';
import { cleanSky } from './skySync.js';
import { DEF_SPEED, NET_SPEEDS, cleanSpeed } from './pace.js';

/** @typedef {Record<string, unknown>} Msg */
/** @typedef {import('../sim/types.js').DivKey} DivKey */
/** @typedef {{ course(id: string): boolean, track(id: string): boolean, div(k: unknown): k is DivKey,
 *   event(div: DivKey, place: string, D: number): boolean, own(code: unknown): string }} Checks own: the id of the course in a code (game/ownCode.js), or '' */
/** A team the host made: an id, a name, two colors and the singlet's pattern.
 * @typedef {{ id: string, name: string, c: [string, string], st: KitStyle }} Team */
/** @typedef {import('../sim/types.js').KitStyle} KitStyle */
/** The race's settings. teams: the host's teams (none: teams by uniform, as before). fill: false to leave
 * short teams short and score them on what they have (absent: fill them with computer runners).
 * own: the whole of a course somebody made, as a code: everyone in the room builds it from that
 * @typedef {{ kind: 'xc' | 'track', place: string, own?: string, div: DivKey, ev: number, field: string,
 *   weather: 'settled' | 'live', hour?: import('../data/hours.js').Hour | 'random', wx?: import('../data/climate.js').WxKind | 'random', time?: import('../sim/timeOfYear.js').Quarter | 'random', seed: number, dist?: number, teams?: Team[], fill?: false, cuts?: import('../sim/guillotine.js').CutRule,
 *   speed?: number, full?: true, far?: true }} Setup far: pro men run a long track race as they do now (RaceConfig). cuts: a guillotine race. speed: how fast it goes (absent: 2x). full: no slower for the finish */
/** tm: the player's team (one of setup.teams), tv: how many times it has been set, so the host's move
 * and the player's own pick don't undo each other (the higher wins)
 * @typedef {{ pid: string, name: string, kit: string, level: string, str: string, ready: boolean, host: boolean,
 *   prof?: string, ping?: number, tm?: string, tv?: number, gv?: number, pc?: number }} Player gv: what their game knows of
 * online races (pace.js NET_VER). pc: what a step of the race costs their device, microseconds */
/** @typedef {{ i: number, p: string, nm: string, t: string, si: number }} ChatLine */
/** @typedef {'lobby' | 'race' | 'done'} Phase */
/** @typedef {{ ph: Phase, pl: Player[], setup: Setup, rid: number, res: { rid: number, fin: number[], cut?: number[], sky?: import('./skySync.js').Sky } | null, ck: number,
 *   code: string, name: string, pub: boolean, out: string[], chat: ChatLine[], prev?: string, gv: number }} Lobby */
/** @typedef {{ auto?: boolean, follow?: boolean, surge?: boolean, touched?: boolean, effort?: number, steer?: number,
 *   base?: number, dialSet?: boolean, dip?: boolean, steerAssist?: boolean }} Ctrl */
/** @typedef {{ idx: number, s: number, l: number, lt?: number, v: number, w: number, ph: { dprime: number, kick?: number }, done: boolean,
 *   bonk: boolean, fall?: { side: number } | null, blocked: boolean, draft: boolean, lean?: number, ctrl: Ctrl | null,
 *   target?: number, contact?: number, bonks?: number, dipAt?: number | null }} NetRunner */
/** @typedef {{ idx: number, effort: number, target: number, auto: boolean, follow: boolean, surge: boolean,
 *   touched: boolean, contact: number, bonks: number }} HumanSnap */
/** @typedef {{ seq: number, t: number, type: string, who: string | null, text: string }} EventSnap */
/** @typedef {{ rid: number, q: number, t: number, cd: number, sp: number, r: Float64Array,
 *   h: HumanSnap[], f: number[] | null, ev: EventSnap[], c: number[] }} SnapData c: a guillotine race's cuts (cutSync.js) */
/** @typedef {{ tick: number, idx: number, effort: number, sw: number, steer: number }} LockChange */
/** @typedef {{ rid: number, tick: number, cd: number | null, sp: number | null, ck: number,
 *   changes: LockChange[], from?: number, ask?: AskSnap }} LockFrame from: the changes are all there were since this
 * tick (absent: an older host, which doesn't say) */
/** a speed asked for: by whom (their runner's idx), and how many have agreed of how many @typedef {{ v: number, idx: number, yes: number, need: number }} AskSnap */
/** @typedef {({ kind: 'lockstep' } & LockFrame) | ({ kind: 'snap' } & SnapData)} WireFrame */

export const PROTO = 2;
/** the place an open race on a made course is listed under: its name isn't, since nobody has looked at it */
export const MADE = 'made';
export const TOPICS = { lobby: 'lobby', hello: 'hello', input: 'input', snap: 'snap', bye: 'bye' };
export const LEVEL_KEYS = ['varsity', 'star', 'phenom'];
export const STRENGTH_KEYS = ['allround', 'kicker', 'grinder', 'climber', 'mudder', 'steepler'];
export const FIELD_KEYS = ['dual', 'inv', 'champ', 'people'];
export const CUT_KEYS = /** @type {const} */ (['gentle', 'standard', 'brutal']);
export const CHAT_LEN = 80;
export const CHAT_KEEP = 12;
export const MAX_ONLINE = 64;
export const PER = 5;
export const MAX_TEAMS = 8;
export const KIT_STYLES = /** @type {const} */ (['plain', 'sash', 'band', 'stripe', 'yoke', 'hoops']);
export const LOCKSTEP_DT = 0.1;
export const LOCKSTEP_MAGIC = 0x4d;

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const SNAP_MAGIC = 0x53, HELLO_MAGIC = 0x48, INPUT_MAGIC = 0x49, HPER = 6;
const F = { done: 1, bonk: 2, fall: 4, blocked: 8, draft: 16, right: 32 };
const F_VIS = F.done | F.bonk | F.fall | F.right | 0xff00;
const ENC = typeof TextEncoder === 'function' ? new TextEncoder() : null;
const DEC = typeof TextDecoder === 'function' ? new TextDecoder() : null;

/** @param {unknown} x @returns {x is Msg} */
export const isMsg = (x) => !!x && typeof x === 'object';
/** @param {unknown} s @returns {s is string} */
export const okPid = (s) => typeof s === 'string' && /^[a-z0-9_-]{2,40}$/i.test(s);
/** @param {unknown} s @returns {s is string} */
export const okProf = (s) => typeof s === 'string' && /^[a-z0-9_:-]{2,64}$/i.test(s);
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
/** @param {() => number} rand */
const rnd36 = (rand) => Math.floor(rand() * 2 ** 31).toString(36);
export const makePid = (rand = Math.random) => 'p' + rnd36(rand) + rnd36(rand);
/** @param {unknown} s */
export function cleanName(s, fallback = 'Runner') { // (O'Brien keeps an apostrophe, as one that older versions let through and no markup reads)
  // eslint-disable-next-line no-control-regex -- strips control chars
  return String(s ?? '').replace(/'/g, '\u2019').replace(/[\u0000-\u001f\u007f-\u009f<>&"`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || fallback;
}
/** @param {unknown} s */
export function cleanChat(s) {
  // eslint-disable-next-line no-control-regex -- strips control chars
  return String(s ?? '').replace(/<[^<>]{0,40}>/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029<>]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, CHAT_LEN);
}
/** @param {unknown} x @param {number} lo @param {number} hi */
const num = (x, lo, hi, d = 0) => (typeof x === 'number' && isFinite(x) ? clamp(x, lo, hi) : d);
/** @param {unknown} x @param {number} lo @param {number} hi */
const int = (x, lo, hi, d = 0) => Math.round(num(x, lo, hi, d));
/** @template {string} T @template D @param {unknown} x @param {readonly T[]} list @param {D} d @returns {T | D} */
const oneOf = (x, list, d) => (/** @type {readonly unknown[]} */ (list).includes(x) ? /** @type {T} */ (x) : d);

/** @param {unknown} p @param {string[]} kits @returns {Player | null} */
export function cleanPlayer(p, kits) {
  if (!isMsg(p) || !okPid(p.pid)) return null;
  return {
    pid: p.pid, name: cleanName(p.name), kit: oneOf(p.kit, kits, kits[0]), level: oneOf(p.level, LEVEL_KEYS, 'star'),
    str: oneOf(p.str, STRENGTH_KEYS, 'allround'), ready: !!p.ready, host: !!p.host,
    ...(okProf(p.prof) ? { prof: p.prof } : {}),
    ...(typeof p.ping === 'number' && isFinite(p.ping) ? { ping: int(p.ping, -1, 9999) } : {}),
    ...(typeof p.gv === 'number' ? { gv: int(p.gv, 0, 1e4) } : {}), ...(typeof p.pc === 'number' ? { pc: int(p.pc, 1, 1e6, 1) } : {}),
    ...(okTeamId(p.tm) ? { tm: p.tm } : {}), ...(Number.isInteger(p.tv) ? { tv: int(p.tv, 0, 1e6) } : {}),
  };
}
/** @param {unknown} s @returns {s is string} */
export const okTeamId = (s) => typeof s === 'string' && /^[a-z0-9]{1,8}$/.test(s);
/** @param {unknown} s @returns {s is string} */
const okColor = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
/** the team a newcomer goes on: the one with fewest players, the first of those on a tie
 * @param {{ tm?: string }[]} players the others @param {Team[]} teams */
export function teamFor(players, teams) {
  let best = teams[0].id, n = Infinity;
  for (const t of teams) {
    const k = players.filter((p) => p.tm === t.id).length;
    if (k < n) { n = k; best = t.id; }
  }
  return best;
}
/** the host's teams, checked: at most MAX_TEAMS, ids unique, names cleaned, colors #rrggbb
 * @param {unknown} a @returns {Team[]} */
export function cleanTeams(a) {
  /** @type {Team[]} */
  const out = [];
  for (const t of Array.isArray(a) ? a.slice(0, MAX_TEAMS) : []) {
    if (!isMsg(t) || !okTeamId(t.id) || out.some((x) => x.id === t.id)) continue;
    const c = Array.isArray(t.c) ? t.c : [];
    out.push({ id: t.id, name: cleanName(t.name, 'Team ' + (out.length + 1)), c: [okColor(c[0]) ? c[0].toLowerCase() : '#888888',
      okColor(c[1]) ? c[1].toLowerCase() : '#ffffff'], st: oneOf(t.st, KIT_STYLES, 'plain') });
  }
  return out;
}
/** @param {Player | null | undefined} a @param {Player | null | undefined} b */
export const samePlayer = (a, b) => !!a && !!b && /** @type {const} */ (['name', 'kit', 'level', 'str', 'ready', 'prof', 'tm'])
  .every((k) => a[k] === b[k]);

/** @param {unknown} a @returns {ChatLine[]} */
function cleanChatLog(a) {
  /** @type {ChatLine[]} */
  const out = [];
  for (const c of Array.isArray(a) ? a.slice(-CHAT_KEEP) : []) {
    if (!isMsg(c) || !Number.isInteger(c.i) || !okPid(c.p)) continue;
    const t = cleanChat(c.t);
    if (t) out.push({ i: int(c.i, 0, 1e9), p: c.p, nm: cleanName(c.nm), t, si: int(c.si, 0, 1e9) });
  }
  return out;
}

/** how fast it goes, where that isn't the usual @param {Msg} s @returns {{ speed?: number, full?: true }} */
const cleanPace = (s) => { const speed = cleanSpeed(s.speed); return { ...(speed !== DEF_SPEED ? { speed } : {}), ...(s.full === true ? { full: true } : {}) }; };
/** its weather: random by what comes there, or a kind picked (one from a game of before the choice says neither) @param {Msg} s @returns {{ wx?: import('../data/climate.js').WxKind | 'random' }} */
const wxIn = (s) => { const wx = s.wx === 'random' ? s.wx : cleanWx(s.wx); return wx ? { wx } : {}; };
/** its time of year, the same way @param {Msg} s @returns {{ time?: import('../sim/timeOfYear.js').Quarter | 'random' }} */
const timeIn = (s) => { const time = cleanTime(s.time); return time ? { time } : {}; };
/** its time of day: random, or one picked (one from a game of before the choice says neither: its meet's own) @param {Msg} s @returns {{ hour?: import('../data/hours.js').Hour | 'random' }} */
const hourIn = (s) => { const hour = cleanPick(s.hour); return hour ? { hour } : {}; };
/** @param {unknown} s @param {Checks} ok @returns {Setup | null} */
export function cleanSetup(s, ok) {
  if (!isMsg(s)) return null;
  const kind = s.kind === 'track' ? 'track' : 'xc', made = kind === 'xc' && typeof s.own === 'string' ? ok.own(s.own) : '', place = made || (typeof s.place === 'string' ? s.place : '');
  if (!(kind === 'track' ? ok.track(place) : made || ok.course(place)) || !ok.div(s.div)) return null;
  const div = s.div, ev = kind === 'track' ? int(s.ev, 0, 20000) : 0;
  if (kind === 'track' && !ok.event(div, place, ev)) return null;
  const dist = kind === 'xc' ? int(s.dist, 0, 20000) : 0; // (one the course isn't run over: the division's own, quickMulti.js)
  const teams = cleanTeams(s.teams), cuts = oneOf(s.cuts, CUT_KEYS, null);
  return {
    kind, place, ...(made ? { own: /** @type {string} */ (s.own) } : {}), div, ev, field: oneOf(s.field, FIELD_KEYS, 'inv'),
    weather: s.weather === 'settled' ? 'settled' : 'live', seed: int(s.seed, 0, 2 ** 31 - 1, 1),
    ...(dist ? { dist } : {}), ...(teams.length ? { teams } : {}), ...(s.fill === false ? { fill: false } : {}), ...(cuts ? { cuts } : {}),
    ...hourIn(s), ...wxIn(s), ...timeIn(s), ...(s.far === true ? { far: true } : {}), ...cleanPace(s),
  };
}

/** @param {unknown} a @param {number} n */
function cleanFin(a, n) {
  if (!Array.isArray(a) || a.length % 3 || a.length > n * 3) return null;
  /** @type {number[]} */
  const out = [];
  for (let i = 0; i < a.length; i += 3) {
    const idx = a[i], t = a[i + 1], pl = a[i + 2];
    if (Number.isInteger(idx) && idx >= 0 && idx < n && Number(t) > 0 && Number(t) < 1e8 && Number.isInteger(pl) && pl >= 1 && pl <= n) {
      out.push(idx, Number(t), pl);
    }
  }
  return out;
}

/** the last race's results @param {unknown} r @param {number} rid @returns {Lobby['res']} */
function cleanRes(r, rid) {
  const fin = isMsg(r) && int(r.rid, 0, 1e9) === rid ? cleanFin(r.fin, 1000) : null;
  if (!isMsg(r) || !fin) return null;
  const cut = cleanCuts(r.cut, 1000), sky = cleanSky(r.sky);
  return { rid, fin, ...(cut.length ? { cut } : {}), ...(sky ? { sky } : {}) };
}

/** @param {unknown} m @param {string[]} kits @param {Checks} ok @returns {Lobby | null} */
export function cleanLobby(m, kits, ok) {
  if (!isMsg(m) || m.v !== PROTO) return null;
  const ph = oneOf(m.ph, /** @type {const} */ (['lobby', 'race', 'done']), null);
  const setup = cleanSetup(m.setup, ok);
  if (!ph || !setup) return null;
  const pl = (Array.isArray(m.pl) ? m.pl.slice(0, MAX_ONLINE) : []).map((p) => cleanPlayer(p, kits)).filter((p) => !!p);
  const rid = int(m.rid, 0, 1e9);
  const out = Array.isArray(m.out) ? m.out.slice(0, 32).filter(okPid) : [];
  return {
    ph, pl, setup, rid, res: cleanRes(m.res, rid), ck: int(m.ck, 0, 1e9),
    code: typeof m.code === 'string' ? m.code.slice(0, 8) : '', name: cleanName(m.name, ''),
    pub: m.pub === true, gv: int(m.gv, 0, 1e4), out, chat: cleanChatLog(m.chat), ...(okPid(m.prev) ? { prev: m.prev } : {}),
  };
}

/** @param {{ finishers: { idx: number, place: number, time: number | null }[] }} race */
export const finOf = (race) => race.finishers.flatMap((r) => (r.place && r.time != null ? [r.idx, Math.round(r.time * 1000), r.place] : []));

// --- runner flags & snapshots -----------------------------------------------------------
/** @param {NetRunner} r */
export function runnerFlags(r) {
  const b = (r.done ? F.done : 0) | (r.bonk ? F.bonk : 0) | (r.fall ? F.fall : 0)
    | (r.blocked ? F.blocked : 0) | (r.draft ? F.draft : 0) | ((r.fall?.side ?? 0) > 0 ? F.right : 0);
  return b | (Math.round(clamp(r.lean ?? 0, 0, 1) * 100) << 8);
}
/** @param {number} f */
export function readFlags(f) {
  return {
    done: !!(f & F.done), bonk: !!(f & F.bonk), fall: !!(f & F.fall), blocked: !!(f & F.blocked),
    draft: !!(f & F.draft), side: f & F.right ? 1 : -1, lean: ((f >> 8) & 255) / 100,
  };
}
/** @param {Ctrl} c */
const switches = (c) => (c.auto ? 1 : 0) | (c.follow ? 2 : 0) | (c.surge ? 4 : 0) | (c.touched ? 8 : 0);
/** @param {NetRunner[]} humans */
const packHumans = (humans) => humans.flatMap((x) => {
  const c = x.ctrl ?? {};
  return [x.idx, Math.round((c.effort ?? 1) * 1000), Math.round((x.target ?? 0) * 100), switches(c),
    Math.round((x.contact ?? 0) * 100), x.bonks ?? 0];
});

/** @param {unknown} e @returns {EventSnap[]} */
function cleanEvent(e) {
  if (!Array.isArray(e) || e.length !== 5 || !Number.isInteger(e[0]) || typeof e[4] !== 'string') return [];
  const [seq, t, type, who, text] = /** @type {[number, unknown, unknown, unknown, string]} */ (e);
  return [{
    seq, t: num(t, 0, 1e8) / 1000, type: typeof type === 'string' ? type.replace(/[^a-z]/g, '').slice(0, 10) : 'info',
    // eslint-disable-next-line no-control-regex -- strips control chars
    who: typeof who === 'string' ? who.slice(0, 12) : null, text: text.replace(/[\u0000-\u001f]/g, ' ').slice(0, 240),
  }];
}

// --- compact binary reader / writer -----------------------------------------------------
/** @param {Uint8Array} bytes */
export function bytesToB64(bytes) {
  if (typeof globalThis.Buffer === 'function') return globalThis.Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
/** @param {string} s */
export function b64ToBytes(s) {
  if (typeof globalThis.Buffer === 'function') return new Uint8Array(globalThis.Buffer.from(s, 'base64'));
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
/** @param {unknown} m */
function unwrapBytes(m) {
  if (m instanceof Uint8Array) return m;
  if (!isMsg(m)) return null;
  if (m._bin instanceof Uint8Array) return m._bin;
  if (m.v === PROTO && typeof m.b === 'string') { try { return b64ToBytes(m.b); } catch { return null; } }
  return null;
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
  /** @param {number} v */
  uv(v) {
    let x = v >>> 0; this.grow(5);
    while (x >= 0x80) { this.b[this.o++] = (x & 0x7f) | 0x80; x >>>= 7; }
    this.b[this.o++] = x;
  }
  /** @param {number} v */
  sv(v) { const n = v | 0; this.uv(((n << 1) ^ (n >> 31)) >>> 0); }
  /** @param {string} s */
  str(s) {
    const bytes = ENC ? ENC.encode(s) : new Uint8Array([...s].map((c) => c.charCodeAt(0) & 0x7f));
    this.uv(bytes.length); this.grow(bytes.length); this.b.set(bytes, this.o); this.o += bytes.length;
  }
  finish() { return this.b.subarray(0, this.o); }
}

class BinReader {
  /** @param {Uint8Array} b */
  constructor(b) { this.b = b; this.o = 0; this._bad = false; }
  isBad() { return this._bad; }
  u8() { if (this.o >= this.b.length) { this._bad = true; return 0; } return this.b[this.o++]; }
  uv() {
    let x = 0, shift = 0;
    while (this.o < this.b.length && shift < 35) {
      const byte = this.b[this.o++];
      x |= (byte & 0x7f) << shift;
      if (!(byte & 0x80)) return x >>> 0;
      shift += 7;
    }
    this._bad = true; return 0;
  }
  sv() { const u = this.uv(); return (u >>> 1) ^ -(u & 1); }
  str(maxLen = 256) {
    const len = this.uv();
    if (len > maxLen || this.o + len > this.b.length) { this._bad = true; return ''; }
    const slice = this.b.subarray(this.o, this.o + len); this.o += len;
    return DEC ? DEC.decode(slice) : String.fromCharCode(...slice);
  }
}

// --- stateless compact binary snapshot (fallback for late join / drift) -----------------
/** @param {BinWriter} W @param {number[]} h @param {number[] | null} fin @param {unknown[] | null} ev @param {number[] | null} cut */
function writeExtras(W, h, fin, ev, cut) {
  if (h.length) {
    W.uv(h.length / HPER);
    for (let i = 0; i < h.length; i += HPER) {
      W.uv(h[i]); W.uv(h[i + 1]); W.uv(h[i + 2]); W.u8(h[i + 3]); W.uv(h[i + 4]); W.uv(h[i + 5]);
    }
  }
  if (fin) { W.uv(fin.length / 3); for (const v of fin) W.uv(v); }
  if (ev) {
    const evs = ev.slice(0, 12); W.uv(evs.length);
    for (const e of evs) {
      const a = /** @type {[number, number, string, string, string]} */ (e);
      W.uv(a[0]); W.uv(a[1]); W.str(String(a[2])); W.str(String(a[3])); W.str(String(a[4]));
    }
  }
  if (cut) { W.uv(cut.length); for (const v of cut) W.uv(v); }
}

/** Encode a self-contained compact binary snapshot (no persistent state needed).
 * @param {{ runners: NetRunner[], humans: NetRunner[], t: number }} race
 * @param {{ rid: number, q: number, cd?: number, sp?: number, fin?: number[] | null, ev?: unknown[], cut?: number[] | null }} o */
export function encodeSnapBin(race, o) {
  const h = packHumans(race.humans), fin = o.fin?.length ? o.fin : null, ev = o.ev?.length ? o.ev : null, cut = o.cut?.length ? o.cut : null;
  const W = new BinWriter(race.runners.length * 8 + 64);
  W.u8(SNAP_MAGIC); W.u8(Number(!!h.length) | (Number(!!fin) << 1) | (Number(!!ev) << 2) | (Number(!!cut) << 3));
  W.uv(o.rid); W.uv(o.q); W.uv(Math.round(race.t * 1000)); W.u8(o.cd ?? 0); W.uv(Math.round((o.sp ?? 0) * 100));
  let ps = 0, pl = 0, pv = 0;
  for (const x of race.runners) {
    const cs = Math.round(x.s * 100), cl = Math.round(x.l * 100), cv = Math.round((x.v || 0) * 100);
    W.sv(cs - ps); W.sv(cl - pl); W.sv(cv - pv);
    W.u8(Math.round(clamp(x.w / wholeReserve(x), 0, 1) * 255));
    W.uv(x.ctrl ? runnerFlags(x) : (runnerFlags(x) & F_VIS));
    ps = cs; pl = cl; pv = cv;
  }
  writeExtras(W, h, fin, ev, cut);
  return W.finish();
}

/** @param {BinReader} R @param {number} n @param {number} hdr */
function readExtras(R, n, hdr) {
  /** @type {HumanSnap[]} */
  const h = [];
  if (hdr & 1) {
    const hn = R.uv();
    if (R.isBad() || hn > n) return null;
    for (let i = 0; i < hn; i++) {
      const idx = R.uv(), eff = R.uv(), tgt = R.uv(), fl = R.u8(), con = R.uv(), bnk = R.uv();
      if (R.isBad()) return null;
      if (idx < n) h.push({ idx, effort: num(eff, 700, 1400, 1000) / 1000, target: num(tgt, 0, 2000) / 100,
        auto: !!(fl & 1), follow: !!(fl & 2), surge: !!(fl & 4), touched: !!(fl & 8),
        contact: num(con, 0, 1000) / 100, bonks: int(bnk, 0, 99) });
    }
  }
  const f = hdr & 2 ? readFinBin(R, n) : null;
  const ev = hdr & 4 ? readEventsBin(R) : [];
  const c = hdr & 8 ? readCutsBin(R, n) : [];
  return ev && c && (!(hdr & 2) || f) ? { h, f, ev, c } : null;
}
/** @param {BinReader} R @param {number} n */
function readCutsBin(R, n) {
  const m = R.uv(), a = [];
  if (R.isBad() || m > (n + 32) * 4) return null;
  for (let i = 0; i < m; i++) a.push(R.uv());
  return R.isBad() ? null : cleanCuts(a, n);
}
/** @param {BinReader} R @param {number} n */
function readFinBin(R, n) {
  const fn = R.uv();
  if (R.isBad() || fn > n) return null;
  /** @type {number[]} */
  const f = [];
  for (let i = 0; i < fn; i++) {
    const idx = R.uv(), tm = R.uv(), pl = R.uv();
    if (R.isBad()) return null;
    if (idx < n && tm > 0 && tm < 1e8 && pl >= 1 && pl <= n) f.push(idx, tm, pl);
  }
  return f;
}
/** @param {BinReader} R */
function readEventsBin(R) {
  const en = R.uv();
  if (R.isBad() || en > 12) return null;
  /** @type {EventSnap[]} */
  const ev = [];
  for (let i = 0; i < en; i++) {
    const seq = R.uv(), tm = R.uv(), type = R.str(16), who = R.str(16), text = R.str(260);
    if (R.isBad()) return null;
    ev.push(...cleanEvent([seq, tm, type, who, text]));
  }
  return ev;
}

/** @param {Uint8Array} bytes @param {number} n @returns {SnapData | null} */
function decodeSnapBytes(bytes, n) {
  if (bytes.length < 7 || bytes[0] !== SNAP_MAGIC) return null;
  const R = new BinReader(bytes); R.u8();
  const hdr = R.u8(), rid = int(R.uv(), 0, 1e9), q = R.uv(), tMs = num(R.uv(), 0, 1e8, -1);
  const cd = int(R.u8(), 0, 9), sp = num(R.uv() / 100, 0, 64);
  if (R.isBad() || tMs < 0) return null;
  const r = new Float64Array(n * PER);
  let ps = 0, pl = 0, pv = 0;
  for (let i = 0; i < n; i++) {
    ps += R.sv(); pl += R.sv(); pv += R.sv();
    const cw = R.u8(), cf = R.uv();
    if (R.isBad()) return null;
    const k = i * PER;
    r[k] = clamp(ps, -5000, 6e6) / 100; r[k + 1] = clamp(pl, 0, 20000) / 100;
    r[k + 2] = clamp(pv, 0, 2000) / 100; r[k + 3] = cw / 255; r[k + 4] = cf & 0xffff;
  }
  const x = readExtras(R, n, hdr);
  return x ? { rid, q, t: tMs / 1000, cd, sp, r, ...x } : null;
}

// --- deterministic lockstep frames ------------------------------------------------------
/** @param {{ runners: { s: number, l: number }[] }} race */
export function raceChecksum(race) {
  let h = 0x811c9dc5;
  for (const r of race.runners) {
    h = Math.imul(h ^ Math.round(r.s * 100), 0x01000193);
    h = Math.imul(h ^ Math.round(r.l * 100), 0x01000193);
  }
  return (h ^ (h >>> 16)) & 0xffff;
}

export const MAX_LOCK_CHANGES = 1024;
/** @param {{ rid: number, tick: number, cd?: number | null, sp?: number | null, ck?: number, changes?: LockChange[],
 *   from?: number | null, ask?: AskSnap | null }} o */
export function encodeLockstepFrame({ rid, tick, cd = null, sp = null, ck = 0, changes = [], from = null, ask = null }) {
  const list = changes.length > MAX_LOCK_CHANGES ? changes.slice(-MAX_LOCK_CHANGES) : changes;
  const W = new BinWriter(16 + list.length * 6);
  W.u8(LOCKSTEP_MAGIC);
  W.u8((cd != null ? 1 : 0) | (sp != null ? 2 : 0) | (list.length ? 4 : 0) | (from != null ? 8 : 0) | (ask ? 16 : 0));
  W.uv(rid); W.uv(tick); W.u8((ck >> 8) & 0xff); W.u8(ck & 0xff);
  if (cd != null) W.u8(cd & 0xff);
  if (sp != null) W.uv(Math.round(sp * 100));
  if (list.length) {
    W.uv(list.length);
    for (const ch of list) {
      W.uv(Math.max(0, tick - ch.tick)); W.uv(ch.idx); W.sv(ch.effort);
      // (bit 7: sw 32, manual steering; a client a version older reads the low bits only)
      W.u8((ch.sw & 0x1f) | (((Math.sign(ch.steer) + 1) & 3) << 5) | (ch.sw & 32 ? 128 : 0));
    }
  }
  writeTail(W, tick, from, ask);
  return W.finish();
}
/** @param {BinWriter} W @param {number} tick @param {number | null} from @param {AskSnap | null} ask */
function writeTail(W, tick, from, ask) {
  if (from != null) W.uv(Math.max(0, tick - from));
  if (ask) { W.u8(NET_SPEEDS.findIndex((s) => s === ask.v)); W.uv(ask.idx); W.uv(ask.yes); W.uv(ask.need); }
}

/** @param {BinReader} R @param {number} fl @param {number} tick @param {number} n @returns {{ from?: number, ask?: AskSnap }} */
function readTail(R, fl, tick, n) {
  const from = fl & 8 ? { from: Math.max(0, tick - R.uv()) } : {}, ask = fl & 16 ? readAsk(R, n) : null;
  return ask ? { ...from, ask } : from;
}
/** @param {BinReader} R @param {number} n @returns {AskSnap | null} */
function readAsk(R, n) {
  const v = /** @type {number | undefined} */ (NET_SPEEDS[R.u8()]), idx = R.uv(), yes = R.uv(), need = R.uv();
  return v && idx < n ? { v, idx, yes, need } : null;
}
/** a change's switches from its wire byte (bit 7: manual steering, sw 32) @param {number} b */
const swOf = (b) => (b & 0x1f) | (b & 128 ? 32 : 0);
/** @param {Uint8Array} bytes @param {number} n @returns {LockFrame | null} */
function decodeLockBytes(bytes, n) {
  if (bytes.length < 6 || bytes[0] !== LOCKSTEP_MAGIC) return null;
  const R = new BinReader(bytes); R.u8();
  const fl = R.u8(), rid = int(R.uv(), 0, 1e9), tick = R.uv(), ck = (R.u8() << 8) | R.u8();
  const cd = fl & 1 ? int(R.u8(), 0, 9) : null;
  const sp = fl & 2 ? num(R.uv() / 100, 0, 64) : null;
  const count = fl & 4 ? R.uv() : 0;
  if (R.isBad() || count > MAX_LOCK_CHANGES) return null;
  /** @type {LockChange[]} */
  const changes = [];
  for (let i = 0; i < count; i++) {
    const back = R.uv(), idx = R.uv(), eff = R.sv(), b = R.u8();
    if (R.isBad()) return null;
    const st = ((b >> 5) & 3) - 1;
    if (idx < n && back <= tick) {
      changes.push({ tick: tick - back, idx, effort: eff >= 0 ? int(eff, 700, 1400, 1000) : -1, sw: swOf(b), steer: st === 1 || st === -1 ? st : 0 });
    }
  }
  const tail = readTail(R, fl, tick, n);
  return R.isBad() ? null : { rid, tick, cd, sp, ck, changes, ...tail };
}

/** @param {unknown} m @param {number} n @returns {LockFrame | null} */
export function decodeLockstepFrame(m, n) {
  const bytes = unwrapBytes(m);
  return bytes ? decodeLockBytes(bytes, n) : null;
}

/** Decode any host race frame into a discriminated union (`lockstep` | `snap`), or null.
 * @param {unknown} m @param {number} n @returns {WireFrame | null} */
export function decodeWireFrame(m, n) {
  const bytes = unwrapBytes(m);
  if (!bytes) return null;
  if (bytes[0] === LOCKSTEP_MAGIC) {
    const lf = decodeLockBytes(bytes, n);
    return lf ? { kind: 'lockstep', ...lf } : null;
  }
  const sn = decodeSnapBytes(bytes, n);
  return sn ? { kind: 'snap', ...sn } : null;
}

// --- controls & compact relay packets ---------------------------------------------------
/** @param {number} rid @param {Partial<Ctrl> & { effortSet?: boolean, resync?: boolean, fill?: boolean, ask?: number }} c ask: a speed asked for (packAsk).
 * resync: it can't run the race, and is to be told where everyone is. fill: it can, but missed what was done for a while */
export function encodeInput(rid, c) {
  const b = (c.surge ? 1 : 0) | (c.follow ? 2 : 0) | (c.auto ? 4 : 0) | (c.touched ? 8 : 0) | (c.dip ? 16 : 0);
  const m = { v: PROTO, rid, e: c.effortSet ? Math.round((c.effort ?? 1) * 1000) : -1, b, st: Math.sign(c.steer ?? 0),
    ...(c.steerAssist === false ? { sm: 1 } : {}), ...(c.ask ? { ak: c.ask } : {}) }; // sm: manual steering (absent, from an older client: the assist)
  return c.resync || c.fill ? { ...m, rs: c.resync ? 1 : 2 } : m;
}
/** @param {{ to: string, e?: number, ed?: number }} h */
export function packHello({ to, e, ed }) {
  const W = new BinWriter(32); W.u8(HELLO_MAGIC); W.str(to);
  if (e != null && ed != null) {
    const ms = Math.max(0, Math.round(e));
    W.uv(Math.floor(ms / 4294967296)); W.uv(ms % 4294967296); W.uv(Math.max(0, Math.round(ed)));
  }
  return W.finish();
}
/** @param {Uint8Array} u @returns {{ to: string, e?: number, ed?: number } | null} */
export function unpackHello(u) {
  if (u.length < 2 || u[0] !== HELLO_MAGIC) return null;
  const R = new BinReader(u); R.u8();
  const to = R.str(64);
  if (R.isBad()) return null;
  if (R.o >= u.length) return { to };
  const hi = R.uv(), lo = R.uv(), ed = R.uv();
  return R.isBad() ? { to } : { to, e: hi * 4294967296 + lo, ed };
}
/** @param {ReturnType<typeof encodeInput>} m */
export function packInput(m) {
  const W = new BinWriter(12);
  W.u8(INPUT_MAGIC); W.uv(m.rid); W.sv(m.e); W.u8((m.b & 31) | ('rs' in m && m.rs ? (m.rs === 2 ? 128 : 32) : 0) | ('sm' in m && m.sm ? 64 : 0)); W.u8(m.st + 1);
  if ('ak' in m && m.ak) W.u8(m.ak); // (an older host reads no further than the steering)
  return W.finish();
}
/** @param {Uint8Array} u */
export function unpackInput(u) {
  if (u.length < 5 || u[0] !== INPUT_MAGIC) return null;
  const R = new BinReader(u); R.u8();
  const rid = R.uv(), e = R.sv(), b = R.u8(), st = R.u8() - 1, ak = R.o < u.length ? R.u8() : 0;
  return R.isBad() ? null : { v: PROTO, rid, e, b: b & 31, st, ...(ak ? { ak } : {}), ...(b & 160 ? { rs: b & 32 ? 1 : 2 } : {}), ...(b & 64 ? { sm: 1 } : {}) };
}
/** A speed asked for, in a byte: which, and a count of this player's asks, so that one sent twice counts once.
 * @param {number} v @param {number} nth */
export const packAsk = (v, nth) => (NET_SPEEDS.findIndex((s) => s === v) + 1) | ((nth & 31) << 3);
/** @param {number} b @returns {number | null} */
export const askOf = (b) => NET_SPEEDS[(b & 7) - 1] ?? null;
/** @typedef {NonNullable<ReturnType<typeof decodeInput>>} Input */
/** @param {unknown} m */
export function decodeInput(m) {
  if (!isMsg(m) || m.v !== PROTO || !Number.isInteger(m.rid)) return null;
  const b = int(m.b, 0, 31), effort = typeof m.e === 'number' && m.e >= 0 ? num(m.e, 700, 1400, 1000) / 1000 : null;
  return {
    rid: /** @type {number} */ (m.rid), effort, surge: !!(b & 1), follow: !!(b & 2), auto: !!(b & 4),
    touched: !!(b & 8), dip: !!(b & 16), steer: m.st === 1 || m.st === -1 ? m.st : 0, resync: m.rs === 1, ...(m.rs === 2 ? { fill: true } : {}),
    steerAssist: m.sm !== 1, ...(m.ak ? { ask: int(m.ak, 0, 255) } : {}),
  };
}
/** @param {Parameters<typeof applyInput>[0]} race @param {NetRunner} r @param {Ctrl} c @param {number} e */
function setEffort(race, r, c, e) {
  if (!c.touched && c.base == null && race.inStartSprint?.(r)) c.base = race.defaultEffort(r);
  c.effort = e; c.dialSet = true;
}
/** @param {{ D: number, inStartSprint?: (r: NetRunner) => boolean, defaultEffort(r: NetRunner): number }} race
 * @param {NetRunner} r @param {Input} inp */
export function applyInput(race, r, inp) {
  const c = r.ctrl; if (!c || r.done) return;
  if (inp.touched) c.touched = true;
  if (inp.effort != null) setEffort(race, r, c, inp.effort);
  c.surge = inp.surge; c.follow = inp.follow && !inp.auto; c.auto = inp.auto;
  if (inp.steer !== (c.steer ?? 0)) { c.steer = inp.steer; if (!inp.steer) r.lt = r.l; }
  if (inp.dip && race.D - r.s < 8 && r.dipAt == null) c.dip = true;
  c.steerAssist = inp.steerAssist !== false;
}
