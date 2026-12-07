// What the team career screens (teamCareer.js, teamLive.js) share: the team's shapes, talking to
// the backend, presence in the team's room, and the page frame.
//
// Rooms: 'T<code>' (presence only: who is on, where they are, who is hosting a race) and a race
// room per meet and division with the online race's topics plus 'field' (the race's inputs).

import { esc } from '../util.js';
import { fullName } from '../sim/athlete.js';
import * as TC from '../game/teamCareer.js';
import * as P from '../game/profiles.js';
import { KIT_KEYS } from '../game/multi.js';
import { recordRace } from '../game/records.js';
import { eventName } from '../game/track.js';
import { relayShort, isRelayKey } from '../game/careerRelay.js';
import { whoAmI, names } from '../net/account.js';
import * as TS from '../net/teamStore.js';
import { pickTransport } from '../net/transport.js';
import { makePid } from '../net/protocol.js';
import { CHECKS } from './quickMulti.js';
import { $, hit } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Career} Career */
/** @typedef {import('./screenTypes.js').Meet} Meet */
/** @typedef {import('./screenTypes.js').Flash} Flash */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Tier} Tier */
/** @typedef {import('../game/teamCareer.js').EvKey} Ev an event: a distance, or a relay's key */
/** @typedef {import('../game/teamCareer.js').DeadlineRule} Rule */
/** @typedef {import('../game/teamCareer.js').TeamDef} TeamDef a team's calendar and settings, kept in the creator's row */
/** @typedef {import('../game/teamCareer.js').Entry} RowAth a member's runner as the others see it */
/** @typedef {import('../game/teamCareer.js').Row} Row a member's row on the backend */
/** @typedef {import('../game/teamCareer.js').TeamRec} Team a team career on this device */
/** @typedef {import('../game/teamCareer.js').Clock} Clock */
/** @typedef {import('../game/teamCareer.js').Sheet} Sheet a meet's result, run by one member's game */
/** @typedef {ReturnType<typeof TC.teamState>} TeamState */
/** @typedef {import('../game/teamRace.js').Need} Need a meet this member's career is waiting on */
/** A teammate in the room. @typedef {{ uid: string, n: string, g: number, div: string, ev: number | null, host: string | null }} Peer */
/** @typedef {{ pid: string, uid: string, n: string, g: number, div: string, ev?: Ev | null, host: string | null }} Me */
/** @typedef {{ pid?: string, uid?: string, n?: unknown, g?: number, div?: unknown, ev?: unknown, host?: unknown } | null} RawPeer */
/** @typedef {{ leave(): void, presence(me: Me): void, onPeers(fn: (list: RawPeer[]) => void): void }} Chan */
/** @typedef {{ code: string, ch: Chan | null, peers: Peer[], me: Me, onChange: (() => void) | null }} Room */
/** Where this member is: the screens check it before going on after a wait. @typedef {{ kind: 'entry' | 'team' | 'hub' | 'race' | 'live' | null, code: string | null }} View */
/** @typedef {(app: App, T: Team, flash?: Flash[] | null) => void} Screen */
/** @typedef {import('../game/teamCareer.js').StepPos} Pos */
/** @typedef {import('../game/teamCareer.js').Entry} InputEntry a runner's entry in a race's inputs */
/** @typedef {import('../game/teamCareer.js').Inputs} Inputs a team race's inputs */
/** @typedef {import('../game/teamRace.js').TeamRace & { _tcDone?: boolean }} TeamRace */
export const tc = TC;
/** @type {(race: Race, o: { mode: string, myTeam?: string, career: Career }) => void} */
const keepRecord = /** @type {never} */ (recordRace);

/** @type {Record<Tier, string>} */
export const LEVEL = { hs: 'High school', college: 'College', pro: 'Pro' };
/** @type {Record<string, string>} */
export const nameCache = {};
export const shown = new Set(); // meets shown on this device (their records are already kept)
/** @type {WeakMap<Team, Promise<boolean>>} */
const busy = new WeakMap(); // a sync in progress, per team
/**
 * The screens' shared state: where this member is, the 15-second timer, the team's room, and the
 * backend's kind (for friends' profile ids).
 * @type {{ view: View, poll: number | null, room: Room | null, netKind: string | null }}
 */
export const net = { view: { kind: null, code: null }, poll: null, room: null, netKind: null };
/** @param {View['kind']} kind @param {Team} T */
export const setView = (kind, T) => { net.view = { kind, code: T.code }; };
/** @param {View['kind']} kind @param {Team} T */
export const isView = (kind, T) => net.view.kind === kind && net.view.code === T.code;
export const stopPoll = () => { if (net.poll != null) clearInterval(net.poll); net.poll = null; };
/**
 * The team screens the race-day ones go back to: set by teamCareer.js.
 * @type {{ step: Screen, teamPage: Screen }}
 */
export const screens = { step: () => {}, teamPage: () => {} };

/** @param {Team} T @returns {TeamState} */
export const stateOf = (T) => tc.teamState(T);
// a team race's sessions: any place the team races (a track meet's venue too)
export const OK = { ...CHECKS, course: (/** @type {string} */ p) => CHECKS.course(p) || CHECKS.track(p) };
/** @param {Ev | null | undefined} ev */
export function evName(ev) {
  if (ev == null) return '';
  return isRelayKey(ev) ? relayShort(ev) : eventName(ev);
}
/** @param {Need} need @returns {string} */
export const needKey = (need) => TC.sheetKey(need.g, need.div, need.ev);
/** @param {Need} need */
export const needTitle = (need) => (need.ev != null ? `${need.meet.name}, ${evName(need.ev)}` : need.meet.name);
/** @param {Team} T @param {Need} need */
export const roomOf = (T, need) => ('TR' + T.code + need.g + need.div + (need.ev ?? '')).replace(/[^A-Za-z0-9_-]/g, '');

export const myKit = () => P.activeProfile(P.loadProfiles())?.kit ?? KIT_KEYS[0];
/** @param {Career} c @returns {string} */
export const profOf = (c) => P.publicId(P.profileById(c.profile) ?? P.activeProfile(P.loadProfiles()));
/** @param {string | null} kind @param {string} uid */
export const friendProf = (kind, uid) => `${kind === 'claude' ? 'c' : 'a'}:${uid}`.slice(0, 64);
/** @param {Team} T @param {string | undefined} prof a member's profile id, if they have one @returns {string | null} */
export const uidByMember = (T, prof) => [T.uid, ...Object.keys(T.rows)].find((u) => TC.memberId(u) === prof) ?? null;

// A meet recorded from the team's sheets: into this phone's records book and the runner's profile
// stats, whoever ran it (the same race on every member's phone, counted once).
/** @param {Team} T @param {string} key @param {Race | null | undefined} race */
export function keepRace(T, key, race) {
  if (!race || shown.has(key)) return;
  race._uid = ('tc' + T.code + key).replace(/[^A-Za-z0-9]/g, '');
  try { keepRecord(race, { mode: 'career', myTeam: race.teamMeet?.teamId, career: T.c }); } catch (e) { console.warn('records', e); }
  for (const r of race.runners) {
    if (r.ath.id === 'me') { r.isPlayer = true; r.prof = profOf(T.c); continue; }
    if (!r.isPlayer) continue;
    const u = r.ath.tm;
    if (u && net.netKind) r.prof = friendProf(net.netKind, u); else r.isPlayer = false;
  }
  try { if (P.noteRace(race, { mode: 'career' }).length) void import('./profile.js').then((m) => m.autoSync()); } catch (e) { console.warn('profiles', e); }
}

// --- talking to the backend ---------------------------------------------------------------------------
/** the other members' rows, checked @param {Record<string, unknown> | undefined} raw @param {string} code @param {string | null} skip */
export function cleanRows(raw, code, skip = null) {
  /** @type {Record<string, Row>} */
  const rows = {};
  for (const [u, r] of Object.entries(raw ?? {})) {
    if (u === skip) continue;
    const x = TC.okUid(u) && tc.cleanRow(r, code);
    if (x) rows[u] = x;
  }
  return rows;
}
/** @param {Team} T */
async function syncNow(T) {
  try {
    const me = await whoAmI();
    if (me?.uid !== T.uid) return false;
    if (T.dirty) { await TS.putRow(T.code, TC.trimRow(T.row)); T.dirty = false; }
    const got = await TS.getTeam(T.code);
    const rows = cleanRows(got.rows, T.code, T.uid);
    if (got.owner && TC.okUid(got.owner)) T.owner = got.owner;
    T.rows = rows; T.at = Date.now();
    T.def = TC.defOf(T);
    TC.saveTeams();
    return true;
  } catch (e) { console.warn('team sync', e); return false; } finally { busy.delete(T); }
}
/** send this member's row, and read everyone's @param {Team} T */
export function sync(T) {
  const was = busy.get(T);
  if (was) return was;
  const p = syncNow(T);
  busy.set(T, p);
  return p;
}
/** @param {string[]} ids */
export async function namesFor(ids) {
  const want = ids.filter((id) => !(id in nameCache));
  if (want.length) Object.assign(nameCache, await names(want).catch(() => ({})));
  for (const id of want) if (!(id in nameCache)) nameCache[id] = '';
  return nameCache;
}
/** what the team page shows, to see if it changed @param {Team} T */
export const sig = (T) => JSON.stringify([Object.entries(T.rows).map(([u, r]) => [u, Object.keys(r.set).length, Object.keys(r.sheets).length, r.ath?.g, r.left]), T.def.go, T.def.college]);

// --- presence in the team's room ----------------------------------------------------------------------
/** @param {RawPeer} p @param {Me} me @param {Team} T @returns {p is NonNullable<RawPeer> & { uid: string }} */
const isMate = (p, me, T) => !!p && p.pid !== me.pid && TC.okUid(p.uid) && p.uid !== T.uid && !!T.rows[/** @type {string} */ (p.uid)];
/** @param {NonNullable<RawPeer> & { uid: string }} p @returns {Peer} */
function peerOf(p) {
  const ev = Number.isInteger(p.ev) && /** @type {number} */ (p.ev) > 0 && /** @type {number} */ (p.ev) < 50000 ? /** @type {number} */ (p.ev) : null;
  const host = typeof p.host === 'string' && /^[A-Za-z0-9]{4,40}$/.test(p.host) ? p.host : null;
  return { uid: p.uid, n: String(p.n ?? '').slice(0, 40), g: (p.g ?? 0) | 0, div: typeof p.div === 'string' ? p.div : '', ev, host };
}
/** @param {Team} T @param {Partial<Me>} [patch] */
export async function watchRoom(T, patch = {}) {
  if (net.room?.code === T.code) { setPresence(patch); return; }
  leaveRoom();
  /** @type {Me} */
  const me = { pid: makePid(), uid: T.uid, n: fullName(T.c.ath), g: TC.careerStep(T.c), div: TC.divOf(T.c.tier, T.c.sex), host: null, ...patch };
  /** @type {Room} */
  const r = { code: T.code, ch: null, peers: [], me, onChange: null };
  net.room = r;
  const tr = await pickTransport(); if (!tr || net.room !== r) return;
  try {
    /** @type {Chan} */
    const ch = await tr.open('T' + T.code);
    if (net.room !== r) { ch.leave(); return; }
    ch.onPeers((list) => {
      r.peers = list.filter((p) => isMate(p, me, T)).map((p) => peerOf(/** @type {NonNullable<RawPeer> & { uid: string }} */ (p)));
      r.onChange?.();
    });
    ch.presence(me);
    r.ch = ch;
  } catch (e) { console.warn('team room', e); }
}
/** @param {Partial<Me>} patch */
export function setPresence(patch) {
  const r = net.room; if (!r) return;
  Object.assign(r.me, patch);
  try { r.ch?.presence(r.me); } catch { /* gone */ }
}
export function leaveRoom() { try { net.room?.ch?.leave(); } catch { /* gone */ } net.room = null; }
/** @returns {Peer[]} */
export const online = () => net.room?.peers ?? [];

// --- the page ------------------------------------------------------------------------------------------
/** @param {App} app @param {string} title @param {string} body @param {{ back: () => void, code?: string, tag?: string }} o */
export function page(app, title, body, { back, code = '', tag = 'Team career' }) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="back">← Back</button><span class="tag">${esc(tag)}</span></div><h2>${esc(title)}</h2></div></div>
    <div class="page"><div class="page-in lg tc" data-code="${esc(code)}">${body}</div></div>`, 'team-' + (code || title));
  const pg = $('#scr-page');
  pg.oninput = null; pg.onchange = null; pg.onkeydown = null;
  pg.onclick = (e) => { if (hit(e, '[data-o=back]')) back(); };
  return pg;
}
/** @param {Flash[] | null | undefined} panels */
export const panelsHtml = (panels) => (panels ?? []).map((p) => `<div class="panel"><h3>${esc(p.title)}</h3><div class="log">${p.lines.map((l) => `<p class="${l.k ?? ''}">${esc(l.t)}</p>`).join('')}</div></div>`).join('');
