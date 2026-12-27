// Team careers' sheets (teamCareer.js re-exports all of it): a meet's race and its results as
// the team shares them, and a live race's inputs, sent from the host's game to the others'.

import * as CR from './careerRelay.js';
import { rec, at, num, int, cleanText } from './netCheck.js';
import { okUid, okId, cleanEntry, cleanEvKey, DIVS, isDiv, MAX_MEMBERS } from './teamCareer.js';

/**
 * @typedef {import('./career.js').QualHow} QualHow
 * @typedef {import('./teamCareer.js').Entry} Entry
 * @typedef {import('./teamCareer.js').EvKey} EvKey
 * @typedef {import('./teamCareer.js').Inputs} Inputs
 * @typedef {import('./teamCareer.js').Sheet} Sheet
 * @typedef {import('./teamCareer.js').Row} Row
 */

// --- sheets: a meet's race and its results --------------------------------------------------------------
// Cross country: one per meet and division, `g|div` (v1, which an older game reads). Track: one
// per meet, division and event, `g|div|ev` (v2; an older game drops them), `ev` an event in
// meters or a relay's key. A relay's sheet also says who ran each leg (`legs`).
/** @param {number} g @param {import('../sim/types.js').DivKey} div @param {EvKey|null} [ev] */
export const sheetKey = (g, div, ev) => (ev != null && ev !== '' ? `${g}|${div}|${ev}` : `${g}|${div}`);
/** @param {unknown} x @param {import('../sim/types.js').DivKey} div @returns {Record<string, Entry>} the members' entries in a race */
function cleanEnts(x, div) {
  /** @type {Record<string, Entry>} */
  const ents = {};
  for (const [u, e] of Object.entries(rec(x) ?? {}).slice(0, MAX_MEMBERS * 2)) {
    const c = okUid(u) ? cleanEntry(e) : null;
    if (c?.sex === DIVS[div].sex) ents[u] = c;
  }
  return ents;
}
/**
 * What a sheet or a live race's inputs start from (null if they don't make sense).
 * @param {Record<string, unknown>} s @param {boolean} relays a relay may be in them
 */
function cleanBase(s, relays) {
  if ((s.v !== 1 && s.v !== 2) || !isDiv(s.div)) return null;
  const ev = s.v === 2 ? cleanEvKey(s.ev) : null;
  if (s.v === 2 && (ev == null || (!relays && CR.isRelayKey(ev)))) return null;
  const g = int(s.g, 0, 5000, -1);
  if (g < 0) return null;
  return { v: s.v, g, div: s.div, ev, seed: int(s.seed, 0, 2 ** 32 - 1, 1), ents: cleanEnts(s.ents, s.div) };
}
// the inputs' fields after the players
/** @param {Record<string, unknown>} s */
const inputsTail = (s) => ({ ...(s.ez === 1 ? { ez: /** @type {1} */ (1) } : {}), live: !!s.live, at: num(s.at, 0, 1e14, 0), by: okUid(s.by) ? s.by : '' });
/** @param {unknown} x @returns {Sheet|null} */
export function cleanSheet(x) {
  const s = rec(x), b = s ? cleanBase(s, true) : null;
  const times = s && b ? cleanTimes(s) : null;
  if (!s || !b || !times) return null;
  const ents = b.ents, relay = CR.isRelayKey(b.ev), legs = relay ? cleanLegs(s.legs) : null;
  if (relay && !legs) return null;
  const players = (Array.isArray(s.players) ? s.players : [])
    .filter((u) => okUid(u) && Object.hasOwn(ents, u)).slice(0, MAX_MEMBERS);
  return /** @type {Sheet} */ ({
    v: b.v, g: b.g, div: b.div, ...(b.ev != null ? { ev: b.ev } : {}), ...(legs ? { legs } : {}), seed: b.seed, ents,
    players, ...inputsTail(s), ...times, tp: int(s.tp, 0, 400, 0), ts: int(s.ts, 0, 5000, 0), nt: int(s.nt, 0, 400, 0),
    of: times.t.length, ...cleanOutcome(ents, s), ...(s.meet ? { meet: cleanText(s.meet, '', 60) } : {}),
  });
}
// every runner's time (1/100 s) and place
/** @param {Record<string, unknown>} s @returns {{t:number[], p:number[]}|null} */
function cleanTimes({ t, p }) {
  if (!Array.isArray(t) || t.length < 2 || t.length > 400 || !Array.isArray(p) || p.length !== t.length) return null;
  return { t: t.map((v) => int(v, 0, 2e6, 0)), p: p.map((v) => int(v, 0, 400, 0)) };
}
// each member's place and time, and who got through
/** @param {Record<string, Entry>} ents @param {Record<string, unknown>} s */
function cleanOutcome(ents, s) {
  const ms = rec(s.m), qs = rec(s.q);
  /** @type {Record<string, [number, number]>} */
  const m = {};
  /** @type {Record<string, QualHow>} */
  const q = {};
  for (const u of Object.keys(ents)) {
    const x = ms?.[u], h = qs?.[u];
    if (Array.isArray(x)) m[u] = [int(x[0], 0, 400, 0), int(x[1], 0, 2e6, 0)];
    if (h === 'team' || h === 'atlarge' || h === 'indiv') q[u] = h;
  }
  return { m, q };
}
// who ran each leg of a relay
/** @param {unknown} x */
const cleanLegs = (x) => (Array.isArray(x) && x.length === 4 && x.every(okId) ? [...x] : null);
// a sheet over another for the same race: a live race, then the earliest, then by who ran it
/** @param {Sheet} a @param {Sheet} b */
function better(a, b) {
  if (a.live !== b.live) return a.live;
  return a.at !== b.at ? a.at < b.at : a.by < b.by;
}
// One sheet per meet, division and event.
/** @param {Record<string, Row|null>} rows @returns {Record<string, Sheet>} */
export function allSheets(rows) {
  /** @type {Record<string, Sheet>} */
  const out = {};
  for (const r of Object.values(rows)) {
    for (const s of Object.values(r?.sheets ?? {})) {
      const k = sheetKey(s.g, s.div, s.ev), had = at(out, k);
      if (!had || better(s, had)) out[k] = s;
    }
  }
  return out;
}

// --- a live race: the inputs go from the host's game to the others' ------------------------------------
// The host sends the race's inputs (not the field: each game builds that itself) in pieces on the
// race room's 'field' topic. Guests check them as they would a sheet.
/** @param {unknown} x @returns {Inputs|null} */
export function cleanInputs(x) {
  const s = rec(x), b = s ? cleanBase(s, false) : null; // relays aren't raced live
  if (!s || !b) return null;
  const ents = b.ents;
  const players = (Array.isArray(s.players) ? s.players : []).filter((u) => okUid(u) && at(ents, u)?.out === 0);
  return /** @type {Inputs} */ ({
    v: b.v, g: b.g, div: b.div, ...(b.ev != null ? { ev: b.ev } : {}), seed: b.seed, ents,
    players: players.slice(0, MAX_MEMBERS), ...inputsTail(s),
  });
}
const CHUNK = 12000;
/** @param {{send(topic:string, m:object):void}} S @param {string} topic @param {unknown} obj */
export function sendChunks(S, topic, obj) {
  const s = JSON.stringify(obj), n = Math.ceil(s.length / CHUNK), id = (Math.random() * 1e9) | 0;
  for (let i = 0; i < n; i++) S.send(topic, { id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) });
}
/** @typedef {{from:unknown, id:number, i:number, n:number, d:string}} Chunk */
/** @param {Record<string, unknown>} m @param {unknown} host @returns {m is Chunk} */
function okChunk(m, host) {
  if (m.from !== host || !Number.isInteger(m.id) || !Number.isInteger(m.i) || !Number.isInteger(m.n)) return false;
  const n = Number(m.n), i = Number(m.i);
  return n <= 64 && i >= 0 && i < n && typeof m.d === 'string' && m.d.length <= CHUNK;
}
// fn(object) once every piece of one message from the host has arrived
/**
 * @param {{hear(topic:string, fn:(m:Record<string, unknown>) => void):void, hostPid:unknown}} S @param {string} topic
 * @param {(x:unknown) => void} fn
 */
export function hearChunks(S, topic, fn) {
  /** @type {Map<number, {n:number, got:(string|undefined)[]}>} */
  const parts = new Map();
  S.hear(topic, (m) => {
    if (!okChunk(m, S.hostPid)) return;
    const p = parts.get(m.id) ?? { n: m.n, got: new Array(m.n) };
    if (p.n !== m.n) return;
    parts.set(m.id, p); p.got[m.i] = m.d;
    if (p.got.filter((x) => x != null).length !== p.n) return;
    parts.delete(m.id);
    try { fn(JSON.parse(p.got.join(''))); } catch { /* a bad message */ }
  });
}
