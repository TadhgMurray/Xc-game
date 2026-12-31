// "Race friends": the way in to multiplayer. One screen (the quick race with more players) or
// online: quick join, a list of open races, host a race (private with a code and a link, or
// public), or join one with a code. Then the lobby, for the host and for guests.

import { esc, store } from '../util.js';
import { COURSES, TRACKS, DIVISIONS, courseById, eventName, xcDist } from '../data/courses.js';
import { evMeters, evShort } from '../data/events.js';
import { encodeCourse } from '../game/ownCode.js';
import { lend, ownCourses } from '../game/ownStore.js';
import { raceIn } from '../game/boards.js';
import { distancesOf, pickedDistance } from '../sim/distances.js';
import { WEATHERS, wxAt, wxChoices } from '../sim/forecast.js';
import { TIMES, hasTimes, monthFor, wxThen } from '../sim/timeOfYear.js';
import { seasonDay } from '../render/seasons.js';
import { HOURS, PICKS, clockText, hourOfSetup, startTime } from '../data/hours.js';
import { KIT_KEYS, kitOf } from '../game/multi.js';
import { makeCode, makePid, cleanCode, cleanName, MAX_ONLINE, PROTO, CHAT_LEN } from '../net/protocol.js';
import { HostSession, GuestSession, QUIET_MS, noChat } from '../net/session.js';
import { pickTransport, profileName, openRoom } from '../net/transport.js';
import { TAKE_VER } from '../net/pace.js';
import { DIR_CODE, Publisher } from '../net/directory.js';
import { aheadSoon } from './aheadMeet.js';
import { buildMpRace, sameCheck, sentCheck, CHECKS, cutsIn, eventsFor, fieldSize, onlineFields } from './quickMulti.js';
import { LEAST, RULES as CUT_RULES, roomFor, rulesText } from '../sim/guillotine.js';
import { STRENGTHS, LEVELS, quickRace } from './quick.js';
import { runRace } from './raceScreen.js';
import { netHooks } from './multi.js';
import { factsRow } from './facts.js';
import { measureFor, pickSpeed, speedFact, speedRow } from './netSpeed.js';
import { stepCost } from './paceTrial.js';
import { sharedEntry } from './mpCareer.js';
import { leagueEntry } from './league.js';
import { loadProfiles, activeProfile } from '../game/profiles.js';
import { publicId } from './profile.js';
import { browseRaces, quickJoin } from './browse.js';
import { findBox, findCourses, foundLine } from './courseFind.js';
import { askHere, numberIn, sayHere } from '../net/here.js';
import { holdSeat, takeSeat } from '../net/seat.js';
import { noTag } from './playerNo.js';
import { onPage, q, val, kitDot, kitButtons, segButtons, or, bandPage, footBar, nameTyped, part, partTabs, pressRow, setRow } from './pageKit.js';
import { teamsBlock, editTeams, teamPicker, teamsFact, groupByTeam, moveBox, teamDot, teamsOf } from './lobbyTeams.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {HostSession | GuestSession} Session */
/** @typedef {NonNullable<HostSession['successor']>} AnySession */
/** @typedef {import('../net/session.js').Events} Events */
/** @typedef {{ name: string, kit: string, level: string, str: string, ready: boolean, prof?: string, pc?: number }} Me */
/** @typedef {import('./quickMulti.js').Setup} Setup */
/** @typedef {{ pid: string, name: string, kit: string, level: string, str: string, host?: boolean, ready?: boolean, ping?: number | null, tm?: string, gv?: number, pc?: number }} Player */
/** @typedef {import('../net/protocol.js').Team} Team */
/** @typedef {{ i: number, p: string, nm: string, t: string }} Chat */
/** @typedef {{ ph: string, rid: number, ck?: number, name: string, setup: Setup, pl: Player[], chat: Chat[], pub?: boolean, gv?: number }} Lobby */
/** @typedef {{ label: string, sub: string, track?: boolean }} Strength */

const meOf = (/** @type {Session} */ S) => /** @type {Me} */ (S.me);
const setupOf = (/** @type {{ setup: unknown }} */ L) => /** @type {Setup} */ (L.setup);
const STRS = () => /** @type {Record<string, Strength | undefined>} */ (STRENGTHS);
const LVLS = () => /** @type {{ k: string, label: string }[]} */ (LEVELS);
const course = (/** @type {string} */ id) => /** @type {NonNullable<ReturnType<typeof courseById>>} */ (courseById(id));
const OFFLINE = "Online races aren't set up on this copy of the game.", NO_CONNECT = "Couldn't connect. Try again in a moment.";

/** @typedef {{ offs: (() => void)[], begun?: string, watched?: boolean, pubr?: Publisher | null, opening?: boolean, told?: boolean, nameT?: ReturnType<typeof setTimeout>, lnameT?: ReturnType<typeof setTimeout>, armT?: ReturnType<typeof setTimeout>, quick?: string[] | null, lastRid?: number, seat?: () => void }} SessUI */
/** @type {WeakMap<AnySession, SessUI>} */
const UI = new WeakMap();
/** @param {AnySession} S @returns {SessUI} */
const ui = (S) => { let u = UI.get(S); if (!u) UI.set(S, (u = { offs: [] })); return u; };

const MY = 'harrier.mp';
/** @returns {{ name?: string, kit?: string, level?: string, str?: string, setup?: Setup, lname?: string }} */
const mine = () => store.get(MY) ?? {};
/** @returns {Me} */
function myself() {
  const s = mine(), qk = store.get('harrier.quick') ?? {}, pf = activeProfile(loadProfiles());
  return { name: cleanName(or(s.name, or(pf.name, or(qk.name, 'Jordan Reyes')))), kit: KIT_KEYS.includes(String(s.kit)) ? String(s.kit) : pf.kit,
    level: LVLS().some((l) => l.k === s.level) ? String(s.level) : 'star', str: s.str && STRS()[s.str] ? s.str : 'allround', ready: false, prof: publicId(pf), pc: stepCost() };
}
/** @param {Me} me */
const saveMe = (me) => store.set(MY, { ...mine(), name: me.name, kit: me.kit, level: me.level, str: me.str });

let flow = 0;
const newFlow = () => ++flow;
const stale = (/** @type {number} */ f) => f !== flow;
/** @param {App} app @param {Me} me */
const deps = (app, me) => ({
  me, flow: newFlow, stale, back: (note = '') => onlinePage(app, note),
  /** @param {string} code @param {{ quick?: string[] | null }} [opts] */
  join: (code, opts) => joinRace(app, me, code, opts),
  /** @param {{ pub?: boolean }} [opts] */
  host: (opts) => hostRace(app, me, opts),
  connecting: (/** @type {string} */ text, /** @type {() => void} */ onCancel) => connecting(app, text, onCancel),
});

// --- the way in -------------------------------------------------------------------------
/** @param {string} go @param {string} t @param {string} sub */
const wayRow = (go, t, sub) => `<button class="pl-row" data-go="${go}"><span><b>${t}</b><small>${sub}</small></span></button>`;
/** @param {Me} me */
const onlineHtml = (me) => `<div class="g2"><div class="pl"><button class="pl-row" data-go="quick"><span><b>Quick join</b><small>The fullest open race, or a new one of yours</small></span></button>${wayRow('browse', 'Find a race', 'Every open race')}${wayRow('host', 'Host a race', 'With a code and a link for friends')}
    <div class="pl-row in"><label for="lb-code"><b>Join with a code</b></label><input type="text" id="lb-code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD"><button class="btn go" data-go="join">Join</button></div></div>
  <div class="pl"><h3 class="pl-h">You</h3><div id="lb-me">${meEditor(me)}</div></div></div>`;

/** @param {App} app @param {Me} me @param {HTMLElement} b */
function onEntry(app, me, b) {
  if (b.dataset.nav === 'home') { newFlow(); return app.home(); }
  if (b.dataset.nav === 'friends') { newFlow(); return multiEntry(app); }
  if (rowClick(b)) return;
  if (meClick(me, b)) { saveMe(me); setMe(me); return; }
  const go = b.dataset.go;
  if (!go) return;
  if (go === 'online') return onlinePage(app);
  if (go === 'shared') return sharedEntry(app);
  if (go === 'league') return leagueEntry(app);
  if (go === 'team') return import('./teamCareer.js').then((m) => m.teamEntry(app));
  if (go === 'local') {
    const qk = /** @type {{ players?: number, role?: string }} */ (store.get('harrier.quick') ?? {});
    store.set('harrier.quick', { ...qk, players: Math.max(2, qk.players ?? 1), role: 'race' });
    return quickRace(app);
  }
  readName(me);
  if (go === 'quick') { saveMe(me); return quickJoin(app, deps(app, me)); }
  if (go === 'browse') { saveMe(me); return browseRaces(app, deps(app, me)); }
  if (go === 'host') return hostRace(app, me);
  if (go === 'join') {
    const code = cleanCode(val('#lb-code'));
    if (code) joinRace(app, me, code); else app.toast('A code is four to six letters or numbers.');
  }
}

/** Race friends: every way there is. @param {App} app */
export function multiEntry(app) {
  newFlow();
  const me = myself();
  bandPage(app, {
    look: { k: 'plain' }, crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: 'Race friends', pageCls: 'g2', screen: 'mp-entry',
    body: `<div class="pl"><h3 class="pl-h">Race</h3>${wayRow('online', 'Online', 'Friends on their own phones or computers')}${wayRow('local', 'One screen', 'Two to four players')}</div>
      <div class="pl"><h3 class="pl-h">Career</h3>${wayRow('shared', 'Shared career', 'A runner each, taking turns on this device')}${wayRow('league', 'League', 'A career each. Your runners meet in races')}${wayRow('team', 'Team career', 'One team, a runner each, on your own phones')}</div>`,
  });
  onPage({ click: (b) => onEntry(app, me, b) });
}
/** Racing online: who you are, and the ways in. @param {App} app @param {string} [note] @param {{ join?: string, pid?: string, key?: string }} [opts] pid, key: who they were in it */
function onlinePage(app, note = '', opts = {}) {
  newFlow(); meRow = setupRow = ''; lbTab = 'race';
  const me = myself();
  bandPage(app, {
    look: { k: 'plain' }, crumbs: '<button class="btn ghost small" data-nav="friends">← Race friends</button>', title: 'Online', screen: 'mp-online',
    body: `${note ? `<p class="mp-note">${esc(note)}</p>` : ''}<div id="lb-online"><div class="pl"><p class="pl-row">Checking for a connection…</p></div></div>`,
  });
  const page = onPage({ click: (b) => onEntry(app, me, b), input: (t) => { if (t.id === 'lb-name') nameTyped(t); }, key: (e, t) => { if (e.key === 'Enter' && t.id === 'lb-code') q('[data-go=join]', page)?.click(); } });
  const f = flow;
  pickTransport().then(async (/** @type {unknown} */ tr) => {
    const box = q('#lb-online');
    if (!box || stale(f)) return;
    if (!tr) { box.innerHTML = `<div class="pl"><p class="pl-row">${OFFLINE}</p></div>`; return; }
    if (!mine().name) { const n = await profileName(); if (n) me.name = cleanName(n); }
    if (stale(f) || !q('#lb-online')) return;
    box.innerHTML = onlineHtml(me);
    if (opts.join) joinRace(app, me, opts.join, { pid: opts.pid, key: opts.key });
  });
}
/** @param {App} app */
export function joinFromLink(app) {
  let code;
  try {
    const u = new URL(location.href);
    code = cleanCode(u.searchParams.get('join'));
    if (u.searchParams.has('join')) { u.searchParams.delete('join'); history.replaceState(null, '', u.href); }
  } catch { return false; }
  if (!code) return false;
  onlinePage(app, '', { join: code });
  return true;
}
/** a page loaded again in the middle of an online race goes back to it @param {App} app */
export function backToRace(app) {
  const s = takeSeat();
  if (s?.kind === 'team') void import('./teamLive.js').then((m) => m.backToTeamRace(app, s));
  else if (s?.kind === 'league') void import('./leagueLive.js').then((m) => m.backToLeagueRace(app, s));
  else if (s) onlinePage(app, '', { join: s.code, pid: s.pid, key: s.key });
}
/** @param {string} code */
export function inviteLink(code) {
  try { const u = new URL(location.href); u.hash = ''; u.searchParams.set('join', code); return u.href; } catch { return ''; }
}

/** the row of your own settings that is open, and of the race's */
let meRow = '', setupRow = '';
/** a row of either pressed @param {HTMLElement} b */
function rowClick(b) {
  if (!b.dataset.row) return false;
  const on = pressRow(b);
  if (b.closest('#lb-me')) meRow = on; else setupRow = on;
  return true;
}
/** @param {Me} me @param {boolean} [locked] @param {boolean} [teamsOn] the host has made teams: no uniform to pick */
function meEditor(me, locked = false, teamsOn = false) {
  const off = locked ? ' disabled' : '';
  return `<div class="mp-me${locked ? ' locked' : ''}">
    ${setRow('name', 'Your name', esc(me.name), `<input type="text" id="lb-name" value="${esc(me.name)}" maxlength="24" autocomplete="off" aria-label="Your name"${off}>`, meRow)}
    <div class="mp-kitrow"${teamsOn ? ' hidden' : ''}>${setRow('kit', 'Uniform', esc(kitOf(me.kit).label), `<div class="kits">${kitButtons(me.kit, 'data-kit', off)}</div>`, meRow)}</div>
    ${setRow('lvl', 'Level', LVLS().find((l) => l.k === me.level)?.label ?? '', `<div class="seg">${LVLS().map((l) => `<button data-lvl="${l.k}" class="${me.level === l.k ? 'on' : ''}"${off}>${l.label}</button>`).join('')}</div>`, meRow)}
    ${setRow('str', 'Strength', esc(STRS()[me.str]?.label ?? ''), `<div class="seg">${Object.entries(STRENGTHS).map(([k, t]) => `<button class="${me.str === k ? 'on' : ''}" data-str="${k}"${off}>${t.label}</button>`).join('')}</div><p class="q-note">${esc(STRS()[me.str]?.sub ?? '')}</p>`, meRow)}
  </div>`;
}
/** @param {Me} me @param {boolean} [locked] */
const setMe = (me, locked) => { const el = q('#lb-me'); if (el) el.innerHTML = meEditor(me, locked); };
/** @param {Me} me @param {HTMLElement} b */
function meClick(me, b) {
  const { kit, lvl, str } = b.dataset;
  if (kit) me.kit = kit; else if (lvl) me.level = lvl; else if (str) me.str = str; else return false;
  readName(me);
  return true;
}
/** @param {Me} me */
function readName(me) { const i = /** @type {HTMLInputElement | null} */ (q('#lb-name')); if (i) me.name = cleanName(i.value, me.name); }

// --- connecting ---------------------------------------------------------------------------
/** @param {App} app @param {string} text @param {() => void} onCancel */
function connecting(app, text, onCancel) {
  bandPage(app, { look: { k: 'plain' }, crumbs: '<button class="btn ghost small" data-o="cancel">← Cancel</button>', title: 'Race friends', pageCls: 'mp-lobby', screen: 'mp-connecting', body: `<div class="pl"><p class="pl-row"><span class="mp-spin"></span>${esc(text)}</p></div>` });
  onPage({ sel: '[data-o=cancel]', click: () => { newFlow(); onCancel(); } });
}
/** @returns {Setup} */
const defaultSetup = () => ({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', hour: 'random', wx: 'random', time: 'random', far: true, seed: 1 });
/** @param {Session} S */
function watchLeave(S) {
  const u = ui(S);
  if (u.watched) return;
  u.watched = true;
  measureFor(S);
  const bye = () => { u.seat?.(); closeSession(S); };
  window.addEventListener('pagehide', bye);
  S.on('closed', () => window.removeEventListener('pagehide', bye));
}
/** @param {Session} S */
function closeSession(S) {
  const L = S.live();
  for (let s = /** @type {AnySession | null} */ (S); s; s = s.successor) { clearPage(s); stopListing(s); }
  L.close(); S.emit('closed'); L.emit('closed');
}
/** @template {keyof Events} K @param {Session} S @param {K} ev @param {(...a: Events[K]) => void} fn */
const pageOn = (S, ev, fn) => { ui(S).offs.push(S.on(ev, fn)); };
/** @param {AnySession} S */
const clearPage = (S) => {
  const u = ui(S);
  clearTimeout(u.nameT); clearTimeout(u.lnameT); clearTimeout(u.armT);
  u.nameT = u.lnameT = u.armT = undefined;
  for (const f of u.offs) f();
  u.begun = undefined;
  u.offs = [];
};
/** @param {Session} S */
const unlisted = (S) => S.closed || !S.lobby?.pub;
/** @param {Session} S */
async function syncListing(S) {
  const u = ui(S);
  if (!S.isHost || unlisted(S)) return stopListing(S);
  if (u.pubr || u.opening) return;
  u.opening = true;
  try {
    const tr = await pickTransport(), chan = tr && await openRoom(tr, DIR_CODE);
    if (!chan) return;
    if (unlisted(S)) { chan.leave(); return; }
    u.pubr = new Publisher(chan, () => (S.closed ? null : /** @type {HostSession} */ (S).listing()));
  } catch (e) { console.warn('listing', e); } finally { u.opening = false; }
}
/** @param {AnySession} S */
const stopListing = (S) => { const u = ui(S); u.pubr?.stop(); u.pubr = null; };
/** @param {App} app @param {Session} S @param {string} [note] */
function goLobby(app, S, note = '') {
  clearPage(S);
  const L = liveOf(S);
  if (L !== S) {
    clearPage(L);
    for (let s = /** @type {AnySession | null} */ (S); s && s !== L; s = s.successor) stopListing(s);
    if (!note && !ui(L).told) note = L.isHost ? "The host left. You're the host now, so you start the race." : "Another player has this lobby now, so you're in it as a guest.";
    ui(L).told = true;
  }
  watchLeave(L);
  if (L.closed) return onlinePage(app, note);
  return L instanceof HostSession ? hostLobby(app, L, note) : guestLobby(app, L, note);
}
/** @param {Session} S @returns {Session} */
function liveOf(S) {
  const L = S.live();
  if (L instanceof HostSession || L instanceof GuestSession) return L;
  throw new Error('lobby: a session on neither side');
}

const PROBE_MS = 1500;
/** @param {unknown} d */
const isLobby = (d) => typeof d === 'object' && d !== null && 'v' in d && d.v === PROTO;
/** @param {{ on(t: string, fn: (d: unknown) => void): void }} chan @returns {Promise<boolean>} */
const busy = (chan) => new Promise((res) => { chan.on('lobby', (d) => { if (isLobby(d)) res(true); }); setTimeout(() => res(false), PROBE_MS); });
/** @param {NonNullable<Awaited<ReturnType<typeof pickTransport>>>} tr @param {number} f */
async function freeRoom(tr, f) {
  for (let k = 0; k < 3; k++) {
    const code = makeCode();
    let chan;
    try { chan = await openRoom(tr, code); } catch (e) { console.warn(e); return null; }
    if (stale(f)) { chan.leave(); return undefined; }
    const taken = await busy(chan);
    if (taken || stale(f)) chan.leave();
    if (stale(f)) return undefined;
    if (!taken) return { chan, code };
  }
  return null;
}
/** @param {App} app @param {Me} me @param {{ pub?: boolean }} [o] */
async function hostRace(app, me, { pub = false } = {}) {
  saveMe(me);
  const f = newFlow();
  connecting(app, 'Setting up your race…', () => onlinePage(app));
  const tr = await pickTransport();
  if (stale(f)) return;
  if (!tr) return onlinePage(app, OFFLINE);
  const room = await freeRoom(tr, f);
  if (room === undefined) return;
  if (!room) return onlinePage(app, NO_CONNECT);
  const saved = mine();
  const S = new HostSession(room.chan, { pid: makePid(), code: room.code, me, kits: KIT_KEYS, ok: CHECKS, setup: { hour: 'random', wx: 'random', time: 'random', far: true, .../** @type {Setup} */ (saved.setup ?? defaultSetup()) }, pub, lobby: { name: saved.lname ?? '' } });
  void sayHere(room.code, S.pid);
  if (!S.lobby.setup) S.setSetup(defaultSetup());
  goLobby(app, S);
}
/** A race of your own on this course, from its page (community.js). @param {App} app @param {string} id */
export function hostOn(app, id) {
  const s = newSetup(mine().setup ?? defaultSetup(), 'kind', 'xc');
  store.set(MY, { ...mine(), setup: newSetup(s, 'place', id) });
  void hostRace(app, myself());
}
/** @param {App} app @param {Me} me @param {string} code @param {{ quick?: string[] | null, pid?: string, key?: string }} [o] */
async function joinRace(app, me, code, { quick = null, pid, key } = {}) {
  saveMe(me);
  const f = newFlow();
  connecting(app, `Joining race ${code}…`, () => onlinePage(app));
  const tr = await pickTransport();
  if (stale(f)) return;
  if (!tr) return onlinePage(app, OFFLINE);
  let chan;
  try { chan = await openRoom(tr, code, undefined, key); } catch (e) { console.warn(e); }
  if (stale(f)) { chan?.leave(); return; }
  if (!chan) return quick ? quickJoin(app, deps(app, me), quick) : onlinePage(app, NO_CONNECT);
  const S = new GuestSession(chan, { pid: pid ?? makePid(), again: !!pid, code, me, kits: KIT_KEYS, ok: CHECKS, handoff: true });
  void sayHere(code, S.pid);
  ui(S).quick = quick;
  goLobby(app, S);
}

// --- the lobby ------------------------------------------------------------------------------
/** @param {string} k */
const lvlLabel = (k) => LVLS().find((l) => l.k === k)?.label ?? '';
/** @param {number | null | undefined} ms */
function pingDot(ms) {
  if (ms == null) return '<i class="ping"></i>';
  let k = 'bad', t = `Poor connection (${Math.round(ms / 100) * 100} ms)`;
  if (ms < 0) t = 'Not heard from for a few seconds';
  else if (ms < 250) { k = 'good'; t = `Good connection (${Math.round(ms / 10) * 10} ms)`; }
  else if (ms < 600) { k = 'ok'; t = `Slow connection (${Math.round(ms / 50) * 50} ms)`; }
  return `<i class="ping ${k}" title="${t}" aria-label="${t}"></i>`;
}
/** @param {Player} p */
function stateOf(p) { if (p.host) return ['host', 'Host']; if (!p.gv) return ['', 'Older version']; return p.ready ? ['ready', 'Ready'] : ['', 'Not ready']; }
/**
 * @param {Player[]} list @param {string} myPid
 * @param {{ kick?: boolean, hostPing?: number | null, arm?: string | null, teams?: Team[], move?: boolean, alone?: boolean }} [o] alone: a guillotine race, with no teams
 */
function playersList(list, myPid, { kick = false, hostPing = null, arm = null, teams = [], move = false, alone = false } = {}) {
  const ready = list.filter((p) => p.ready).length;
  const dot = (/** @type {Player} */ p) => { const t = teams.length ? teams.find((x) => x.id === p.tm) ?? teams[0] : null; return t ? teamDot(t) : kitDot(p.kit); };
  const li = (/** @type {Player} */ p) => {
    const [cls, word] = stateOf(p), out = `Take ${esc(p.name)} out of the race`;
    return `<li class="${p.pid === myPid ? 'me' : ''}">${pingDot(p.host ? hostPing : p.ping)}${dot(p)}<span class="mp-lrow"><b>${esc(p.name)}${noTag(numberIn(p.pid))}</b><small>${esc(lvlLabel(p.level))}, ${esc(STRS()[p.str]?.label ?? '')}</small></span>${move && teams.length > 1 ? moveBox(p, teams) : ''}<span class="mp-state ${cls}">${word}</span>${kick && !p.host ? `<button class="mp-kick${arm === p.pid ? ' arm' : ''}" data-kick="${esc(p.pid)}" title="${out}" aria-label="${out}">${arm === p.pid ? 'Out?' : '✕'}</button>` : ''}</li>`;
  };
  let how = teams.length ? 'Everyone races for their team.' : 'Runners in the same uniform race as one team.';
  if (alone) how = 'Everyone races alone: no team scores.';
  // (their game can't go on with a race whose host has gone, nor follow one that does: session.js canTake)
  const old = list.find((p) => (p.gv ?? 0) < TAKE_VER);
  if (old) how += ` ${esc(old.name)} has an older version: the race ends if the host leaves.`;
  return `<ul class="mp-list${teams.length ? ' teams' : ''}">${groupByTeam(list, teams, li)}</ul><p class="muted mp-small">${list.length} of ${MAX_ONLINE} places taken, ${ready} ready. ${how}</p>`;
}
/** the rules of a guillotine race in a line, for those here now @param {Setup} s @param {Player[]} pl */
function cutsLine(s, pl) {
  const rule = cutsIn(s), n = fieldSize(s, pl), c = courseById(s.place);
  if (!rule || !c) return '';
  if (n < LEAST) return `It takes ${LEAST} to race this way: ${LEAST - n} more.`;
  return `${rulesText(n, rule, roomFor(c, s.kind === 'track' ? s.ev : 5000))} Whoever is out can watch the rest and chat.`;
}
/** what its meet is called (quickMulti.js buildMpRace) @param {Setup} s */
function nameOf(s) {
  const c = courseById(s.place), f = s.field === 'people' ? null : onlineFields(DIVISIONS[s.div].tier, s.kind === 'track', c).find((x) => x.k === s.field);
  return `${c?.name} ${f?.label ?? ''}`.trim();
}
/** and when it is run @param {Setup} s */
function ownTime(s) {
  const c = courseById(s.place), t = c && startTime({ course: c, meetName: nameOf(s), D: s.kind === 'track' ? evMeters(s.ev) : pickedDistance(c, s.div, s.dist), div: DIVISIONS[s.div] });
  return t ? clockText(t.t) : 'Usual';
}
/** @param {Setup} s @param {Player[]} pl */
function setupFacts(s, pl) {
  const rule = cutsIn(s);
  const c = course(s.place), D = DIVISIONS[s.div], trk = s.kind === 'track';
  const fl = onlineFields(D.tier, trk, courseById(s.place)).find((x) => x.k === s.field)?.label ?? '';
  return factsRow([[trk ? 'Stadium' : 'Course', c.name], ['Race', `${D.label}${trk ? `, ${eventName(s.ev)}` : `, ${xcDist(pickedDistance(courseById(s.place) ?? COURSES[0], s.div, s.dist))}`}`], ['Field', fl], ['Speed', speedFact(s, /** @type {import('./netSpeed.js').Player[]} */ (pl), fieldSize(s, pl))], ...(c.indoor ? [] : [/** @type {import('./facts.js').Fact} */ (['Weather', wxShown(s) === 'settled' ? 'Settled' : wxShown(s) === 'random' ? 'Random' : WEATHERS[/** @type {'rain'} */ (wxShown(s))]])]), ...(hasTimes(c) && s.weather !== 'settled' && s.time ? [/** @type {import('./facts.js').Fact} */ (['Time of year', TIMES.find(([k]) => k === s.time)?.[1] ?? ''])] : []), ...(c.indoor ? [] : [/** @type {import('./facts.js').Fact} */ (['Start', s.hour === 'random' ? 'Random' : s.hour ? HOURS[s.hour] : ownTime(s)])]),
    rule ? ['Rules', `Guillotine, ${CUT_RULES[rule].label}`] : ['Teams', teamsFact(s)]]) + (rule ? `<p class="mp-rules">${cutsLine(s, pl)}</p>` : '');
}
/** @param {Session} S */
function codeBlock(S) {
  const link = inviteLink(S.code);
  return `<div class="mp-code"><span class="label">Room code</span><b class="lcd" id="lb-codeval">${esc(S.code)}</b><small>Friends join with this code from Race friends, or with the link.</small>${link ? `<div class="mp-link"><input type="text" id="lb-link" value="${esc(link)}" readonly aria-label="Invite link"><button class="btn small" data-o="copy">Copy link</button></div>` : ''}</div>`;
}
/** @param {App} app */
function copyLink(app) {
  const i = /** @type {HTMLInputElement | null} */ (q('#lb-link'));
  if (!i) return;
  const done = () => app.toast('Link copied.');
  const pick = () => { i.focus(); i.select(); try { if (document.execCommand('copy')) return done(); } catch { /* no copy */ } app.toast('Copy the link from the box.'); };
  try { navigator.clipboard.writeText(i.value).then(done, pick); } catch { pick(); }
}
/** the part of the lobby a phone shows */
let lbTab = 'race';
const lobbyTabs = () => partTabs([['race', 'Race'], ['who', 'Runners'], ['chat', 'Chat']], lbTab);
/** @param {boolean} on */
const chatBlock = (on) => `<div class="mp-chat pl"><h3 class="pl-h">Chat</h3><div class="mp-chat-log" id="lb-chat" aria-live="polite"></div><div class="mp-chat-row"><input type="text" id="lb-say" maxlength="${CHAT_LEN}" autocomplete="off" placeholder="${on ? 'Say something' : 'Chat is off while a race is on'}"${on ? '' : ' disabled'} aria-label="Chat"><button class="btn" data-o="say"${on ? '' : ' disabled'}>Send</button></div></div>`;
/** @param {Chat[]} log @param {string} myPid */
function chatLines(log, myPid) {
  const el = q('#lb-chat');
  if (!el) return;
  const key = log.map((c) => c.i).join(',');
  if (el.dataset.k === key) return;
  el.dataset.k = key;
  el.innerHTML = log.length ? log.map((c) => `<p class="${c.p === myPid ? 'me' : ''}"><b>${esc(c.nm)}</b> ${esc(c.t)}</p>`).join('') : '<p class="muted">Nothing said yet.</p>';
  el.scrollTop = el.scrollHeight;
  if (log.length) q('[data-pt=chat]:not(.on)')?.classList.add('new');
}
/** @param {App} app @param {Session} S */
function sendChat(app, S) {
  const i = /** @type {HTMLInputElement | null} */ (q('#lb-say'));
  if (!i?.value.trim()) return;
  if (S.say(i.value)) i.value = ''; else app.toast('One line at a time.');
}
/** @param {HTMLElement | null} el @param {string} html */
const setHtml = (el, html) => { if (el && el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } };
/** @param {App} app @param {Session} S @param {(b: HTMLElement) => unknown} click */
const lobbyPage = (app, S, click) => onPage({
  key: (e, t) => { if (e.key === 'Enter' && t.id === 'lb-say') sendChat(app, S); },
  click: (b) => {
    if (b.dataset.o === 'copy') return copyLink(app);
    if (b.dataset.o === 'say') return sendChat(app, S);
    if (b.dataset.pt) { lbTab = b.dataset.pt; return; }
    if (rowClick(b)) return;
    return click(b);
  },
});
/** @param {Session} S @param {Me} me */
function typedName(S, me) {
  const t = /** @type {HTMLInputElement | null} */ (q('#lb-name')); if (t) nameTyped(t);
  const u = ui(S); readName(me); clearTimeout(u.nameT);
  u.nameT = setTimeout(() => { if (S.closed) return; saveMe(me); S.setMe(me); }, 400);
}

/** ordinary or guillotine, and how hard the cuts are: where there's room for them @param {HostSession} S @param {Setup} s
 * @param {(k: string, label: string, opts: ReadonlyArray<readonly [string, string]>, on: string) => string} seg */
function rulesRows(S, s, seg) {
  if (!cutsIn({ ...s, cuts: 'standard' })) return '';
  const rows = seg('rules', 'Rules', [['race', 'Ordinary race'], ['cuts', 'Guillotine']], s.cuts ? 'cuts' : 'race');
  return s.cuts ? `${rows}${seg('cuts', 'Cuts', Object.entries(CUT_RULES).map(([k, r]) => [k, r.label]), s.cuts)}<p class="pl-note" id="lb-cuts">${cutsLine(s, /** @type {Player[]} */ (S.list()))}</p>` : rows;
}
/** everyone's courses, the most raced first: asked for once a visit, for the list of courses @type {import('../net/courses.js').Up[]} */ let shared = [];
/** @type {Promise<void> | null} */ let sharedP = null;
const getShared = () => (sharedP ??= import('../net/courses.js').then((m) => m.courses({ sort: 'popular', len: '', q: '', page: 0 })).then((r) => { shared = r.rows; if (!r.here) sharedP = null; }, () => { sharedP = null; }));
/** a place picked: one of everyone's is known by its id from now on @param {string} v */
const placeOf = (v) => { const x = v.startsWith('x:') ? shared.find((o) => o.id === v.slice(2)) : null; return x ? lend(x.doc).id : v; };
/** the courses that fit what's typed in the search, to tap @param {string} find */
function foundCourses(find) {
  const found = findCourses(find), all = found ? COURSES.filter((c) => found.has(c.id)) : [], some = all.slice(0, 8);
  const rest = all.length > some.length ? `<span class="muted mp-small">and ${all.length - some.length} more</span>` : '';
  const t = find.toLowerCase().trim(), theirs = t.length > 1 ? shared.filter((x) => x.name.toLowerCase().includes(t)).slice(0, 4) : [];
  if (theirs.length) return some.map((c) => `<button class="chip" data-v="${c.id}">${esc(c.name)}</button>`).join('') + rest + theirs.map((x) => `<button class="chip" data-v="x:${esc(x.id)}">${esc(x.name)}, by ${esc(x.by)}</button>`).join('');
  return found && !found.size ? `<span class="muted mp-small">${esc(foundLine(find, found))}</span>`
    : some.map((c) => `<button class="chip" data-v="${c.id}">${esc(c.name)}</button>`).join('') + rest;
}
/** @param {HostSession} S */
const speedOf = (S) => speedRow(setupOf(S.lobby), S.list(), fieldSize(setupOf(S.lobby), /** @type {Player[]} */ (S.list())));
/** the weather it is set to: settled, random, or one picked (random again on a course where that never comes) @param {Setup} s */
const wxShown = (s) => (s.weather === 'settled' ? 'settled' : wxAt({ id: s.place }, s.wx) ?? 'random');
/** @param {import('./screenTypes.js').Course[]} L @param {string} on */
const options = (L, on) => L.map((x) => `<option value="${x.id}" ${x.id === on ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
/** your own courses, and one of everyone's when the race is on it, above the rest @param {Setup} s */
function ownPart(s) {
  const own = ownCourses(), at = courseById(s.place), L = at?.own && !own.includes(at) ? [at, ...own] : own;
  const rest = shared.filter((x) => x.race !== (at?.own ? raceIn(at.id) : '')).map((x) => `<option value="x:${esc(x.id)}">${esc(x.name)}, by ${esc(x.by)}</option>`).join('');
  return `${L.length ? `<optgroup label="Players' courses">${options(L, s.place)}</optgroup>` : ''}${rest ? `<optgroup label="Everyone's courses">${rest}</optgroup>` : ''}`;
}
/** @param {HostSession} S */
function setupHtml(S) {
  const s = setupOf(S.lobby), trk = s.kind === 'track', tier = DIVISIONS[s.div].tier, c = courseById(s.place);
  const seg = (/** @type {string} */ k, /** @type {string} */ label, /** @type {ReadonlyArray<readonly [string | number, string]>} */ opts, /** @type {string | number} */ on) => setRow(k, label, opts.find((o) => o[0] === on)?.[1] ?? '', `<div class="seg" data-s="${k}">${segButtons(opts, on)}</div>`, setupRow);
  const place = `${trk ? '' : `<div class="cfind">${findBox('lb-find')}</div><div class="seg" data-s="place" id="lb-found"></div>`}<label class="pl-row sel"><b>${trk ? 'All stadiums' : 'All courses'}</b><select id="lb-place">${trk ? '' : ownPart(s)}${options(trk ? TRACKS : COURSES, s.place)}</select></label>`;
  const name = or(S.lobby.name, `${meOf(S).name}'s race`);
  return `<div class="mp-set">
    ${seg('kind', 'Sport', [['xc', 'Cross country'], ['track', 'Track']], trk ? 'track' : 'xc')}
    ${setRow('place', trk ? 'Stadium' : 'Course', esc(c?.name ?? ''), place, setupRow)}
    ${seg('div', 'Division', Object.entries(DIVISIONS).map(([k, d]) => [k, esc(d.short)]), s.div)}
    ${trk ? seg('ev', 'Event', eventsFor(tier, c).map((d) => [d, evShort(d)]), s.ev) : ''}
    ${!trk && c && distancesOf(c).length > 1 ? seg('dist', 'Distance', distancesOf(c).map((d) => [d, esc(xcDist(d))]), pickedDistance(c, s.div, s.dist)) : ''}
    ${seg('field', 'Field', onlineFields(tier, trk, c).map((f) => [f.k, esc(f.label)]), s.field)}
    ${rulesRows(S, s, seg)}
    ${cutsIn(s) ? '' : setRow('teams', 'Teams', esc(teamsFact(s)), teamsBlock(s, tier), setupRow)}
    ${hasTimes(c) && s.weather !== 'settled' ? seg('time', 'Time of year', TIMES, s.time ?? 'random') : ''}
    ${c?.indoor ? '' : seg('hour', 'Time of day', PICKS, s.hour ?? 'random')}
    ${c?.indoor ? '' : seg('wx', 'Weather', [['random', 'Random'], ...wxChoices(c).filter(([k]) => wxThen(c, s.time, k)), ['settled', 'Settled']], wxShown(s))}
    ${setRow('speed', 'Speed', esc(speedFact(s, /** @type {import('./netSpeed.js').Player[]} */ (S.list()), fieldSize(s, /** @type {Player[]} */ (S.list())))), `<div id="lb-speed">${speedOf(S)}</div>`, setupRow)}
    ${seg('pub', 'Who can join', [['0', 'With the code'], ['1', 'Anyone']], S.lobby.pub ? '1' : '0')}
    ${setRow('lname', 'Race name', esc(name), `<input type="text" id="lb-lname" maxlength="24" autocomplete="off" value="${esc(S.lobby.name)}" placeholder="${esc(`${meOf(S).name}'s race`)}" aria-label="Race name">`, setupRow)}
  </div>`;
}
/** @param {Setup} cur @param {string} k @param {string} v */
function newSetup(cur, k, v) {
  const s = { ...cur };
  if (k === 'kind') { s.kind = v === 'track' ? 'track' : 'xc'; s.place = v === 'track' ? 'hayward' : 'vcp'; }
  else if (k === 'ev') s.ev = +v;
  else if (k === 'dist') s.dist = +v;
  else if (k === 'div') { Object.assign(s, { div: v }); delete s.dist; }
  else if (k === 'wx') Object.assign(s, v === 'settled' ? { weather: 'settled', wx: 'random' } : { weather: 'live', wx: v });
  else if (k === 'time') Object.assign(s, { time: v }, wxThen(courseById(s.place), v, s.wx) ? {} : { wx: 'random' });
  else if (k === 'rules') { if (v === 'cuts') s.cuts = 'standard'; else delete s.cuts; }
  else Object.assign(s, { [k]: v });
  const made = s.kind === 'track' ? null : courseById(s.place)?.own;
  if (made) s.own = encodeCourse(made); else delete s.own;
  if (s.kind !== 'track') { const c = courseById(s.place); s.ev = 0; if (!c || !s.dist || !distancesOf(c).includes(s.dist)) delete s.dist; }
  else {
    delete s.dist;
    const evs = eventsFor(DIVISIONS[s.div].tier, courseById(s.place));
    if (!evs.includes(s.ev)) s.ev = evs.includes(1609) ? 1609 : evs[Math.min(1, evs.length - 1)];
  }
  return s;
}

/**
 * The host's handlers for the teams: making them, editing them, picking one's own, moving people.
 * @param {HostSession} S @param {() => void} render @param {() => void} list
 */
function hostTeams(S, render, list) {
  /** @param {Parameters<typeof editTeams>[2]} a */
  const edit = (a, redraw = true) => {
    S.setSetup(editTeams(setupOf(S.lobby), DIVISIONS[setupOf(S.lobby).div].tier, a));
    store.set(MY, { ...mine(), setup: S.lobby.setup });
    if (redraw) render(); else list();
  };
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let nameT;
  return {
    /** @param {string} k @param {string} v */
    seg(k, v) {
      if (k === 'teams') edit({ k: 'mode', on: v === 'set' });
      else if (k === 'fill') edit({ k: 'fill', on: v !== '0' });
      else return false;
      return true;
    },
    /** @param {HTMLElement} b */
    click(b) {
      const d = b.dataset;
      if (d.tadd) edit({ k: 'add', preset: d.tadd });
      else if (d.tdel) edit({ k: 'del', id: d.tdel });
      else if (d.team) { S.pickTeam(d.team); list(); } else return false;
      return true;
    },
    /** @param {HTMLInputElement} t */
    change(t) {
      const d = t.dataset;
      if (d.move) S.moveTo(d.move, t.value);
      else if (d.tc && d.tid) edit({ k: 'color', id: d.tid, i: +d.tc, c: t.value });
      else if (d.tst) edit({ k: 'style', id: d.tst, st: t.value });
    },
    /** a team's name, as it is typed @param {HTMLInputElement} t */
    input(t) {
      const id = t.dataset.tname;
      if (!id) return false;
      clearTimeout(nameT);
      nameT = setTimeout(() => { if (!S.closed && q('.mp-teams')) edit({ k: 'name', id, name: t.value }, false); }, 400);
      return true;
    },
  };
}

/** @param {App} app @param {HostSession} S @param {string} [note] */
function hostLobby(app, S, note = '') {
  clearPage(S); syncListing(S);
  const me = { ...meOf(S) };
  /** @type {string | null} */
  let arm = null;
  const list = () => {
    askHere(S.code, S.list().map((p) => p.pid), () => { if (q('#lb-players')) list(); }); const teams = teamsOf(S.lobby.setup), open = S.lobby.ph !== 'race';
    setHtml(q('#lb-players'), playersList(/** @type {Player[]} */ (S.list()), S.pid, { kick: open, arm, teams, move: open, alone: !!cutsIn(setupOf(S.lobby)) }));
    setHtml(q('#lb-cuts'), cutsLine(setupOf(S.lobby), /** @type {Player[]} */ (S.list()))); setHtml(q('#lb-myteam'), teamPicker(teams, S.me.tm, false)); setHtml(q('#lb-speed'), speedOf(S));
  };
  const waitLine = () => {
    const s = setupOf(S.lobby), short = !!cutsIn(s) && fieldSize(s, /** @type {Player[]} */ (S.list())) < LEAST;
    const ok = S.allReady() && !short, w = q('#lb-wait'), go = /** @type {HTMLButtonElement | null} */ (q('#lb-start')), n = S.list().length;
    if (go) go.disabled = !ok; let t = 'Waiting for everyone to be ready.';
    if (short) t = `A guillotine race takes ${LEAST} or more.`; else if (ok) t = n > 1 ? 'Everyone is ready.' : 'Nobody else yet. You can start on your own, or wait.';
    if (w) w.textContent = t;
  };
  const render = () => {
    bandPage(app, {
      look: { k: 'plain' }, crumbs: '<button class="btn ghost small" data-o="leave">← Leave</button>', title: esc(or(S.lobby.name, 'Your race')),
      head: codeBlock(S), pageCls: 'mp-lobby', screen: 'mp-host',
      body: `<p class="mp-note" id="lb-note"${note ? '' : ' hidden'}>${esc(note)}</p>
        ${lobbyTabs()}<div class="g2"><div ${part('race', lbTab)}><div class="pl"><h3 class="pl-h">The race</h3>${setupHtml(S)}</div></div><div><div ${part('who', lbTab)}><div class="pl"><h3 class="pl-h">Runners</h3><div id="lb-players"></div></div><div class="pl"><h3 class="pl-h">You</h3><div id="lb-myteam"></div><div id="lb-me">${meEditor(me, false, !!teamsOf(S.lobby.setup).length)}</div></div></div><div ${part('chat', lbTab)}>${chatBlock(!noChat(S.lobby))}</div></div></div>`,
      foot: footBar('<span id="lb-wait"></span>', '', `<button class="btn go" id="lb-start">${S.lobby.rid ? 'Race again' : 'Start the race'}</button>`),
    });
    list(); waitLine(); chatLines(S.chat, S.pid);
  };
  const early = () => begin(S, setupOf(S.lobby), /** @type {Player[]} */ (S.list()));
  const T = hostTeams(S, render, list);
  const change = (/** @type {string} */ k, /** @type {string} */ v) => {
    if (k === 'pub') { S.setPublic(v === '1'); syncListing(S); return render(); }
    if (T.seg(k, v)) return;
    S.setSetup(k === 'speed' || k === 'full' ? pickSpeed(setupOf(S.lobby), k, v) : newSetup(setupOf(S.lobby), k, k === 'place' ? placeOf(v) : v));
    store.set(MY, { ...mine(), setup: S.lobby.setup });
    render(); early();
  };
  void getShared().then(() => { const e = q('#lb-place'); if (e && !S.closed && document.activeElement !== e && !q('#lb-find:focus') && setupOf(S.lobby).kind !== 'track') render(); });
  const kick = (/** @type {string} */ pid) => {
    const u = ui(S);
    if (arm !== pid) { arm = pid; clearTimeout(u.armT); u.armT = setTimeout(() => { if (S.closed) return; arm = null; list(); }, 3000); return list(); }
    const who = /** @type {Player[]} */ (S.list()).find((p) => p.pid === pid)?.name;
    arm = null; clearTimeout(u.armT); u.armT = undefined;
    if (S.kick(pid)) app.toast(`${who ?? 'They'} ${who ? 'is' : 'are'} out of the race.`);
    list();
  };
  render(); early();
  pageOn(S, 'players', () => { list(); waitLine(); early(); });
  pageOn(S, 'tick', list);
  pageOn(S, 'chat', (/** @type {Chat[]} */ log) => chatLines(log, S.pid));
  pageOn(S, 'yield', () => goLobby(app, S, "Another player has this lobby now, so you're in it as a guest."));
  const page = lobbyPage(app, S, (b) => {
    if (b.dataset.o === 'leave') { clearPage(S); closeSession(S); return onlinePage(app); }
    if (b.dataset.kick) return kick(b.dataset.kick);
    if (T.click(b)) return;
    const g = /** @type {HTMLElement | null} */ (b.closest('[data-s]'));
    if (g && b.dataset.v) return change(String(g.dataset.s), b.dataset.v);
    if (meClick(me, b)) { saveMe(me); S.setMe(me); setMe(me); return; }
    if (b.id === 'lb-start' && !(/** @type {HTMLButtonElement} */ (b).disabled) && S.allReady()) { readName(me); S.setMe(me); startHost(app, S); }
  });
  page.onchange = (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (t.id === 'lb-place') change('place', t.value); else T.change(t);
  };
  page.onkeydown = (e) => {
    if (e.key !== 'Enter' || /** @type {HTMLElement} */ (e.target).id !== 'lb-find') return;
    e.preventDefault(); q('#lb-found [data-v]')?.click();
  };
  page.oninput = (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target), u = ui(S);
    if (t.id === 'lb-name') typedName(S, me);
    if (t.id === 'lb-find') return setHtml(q('#lb-found'), foundCourses(t.value));
    if (T.input(t)) return;
    if (t.id !== 'lb-lname') return;
    clearTimeout(u.lnameT);
    u.lnameT = setTimeout(() => {
      if (S.closed || !q('#lb-lname')) return;
      S.setName(t.value); store.set(MY, { ...mine(), lname: S.lobby.name });
      const h = q('.band h2'); if (h) h.textContent = or(S.lobby.name, 'Your race');
      nameTyped(t);
    }, 400);
  };
}
/** a page that goes in the middle of the race comes back to it @param {Session} S @param {{ done: boolean }} race */
const keepSeat = (S, race) => {
  const u = ui(S), h = holdSeat(() => (race.done ? null : { code: S.code, pid: S.pid, key: S.chan.key }));
  u.seat = h.put; u.offs.push(() => { u.seat = undefined; h.stop(); });
};
/** @param {App} app @param {HostSession} S */
function startHost(app, S) {
  clearPage(S);
  const info = S.start((Math.random() * 2 ** 31) | 0, { later: true });
  const race = Object.assign(buildMpRace(setupOf(info), /** @type {Player[]} */ (info.players)), { online: true });
  Object.assign(S.lobby, { ck: sentCheck(race) }); S.broadcast();
  const leave = () => { closeSession(S); onlinePage(app); };
  pageOn(S, 'yield', () => { stopListing(S); });
  keepSeat(S, race);
  runRace(app, { race, mode: 'player', multi: netHooks(race, S, { host: true, onLeave: leave }), onDone: () => raced(app, S), continueLabel: 'Back to the lobby', onQuit: leave });
}

/** back to the lobby, open again if this is the host's game (by now) @param {App} app @param {Session} S */
function raced(app, S) { const L = S.live(); if (L instanceof HostSession) L.reopen(); goLobby(app, S); }
/** the lobby's race begun on while everyone gets ready, once and again where it's changed
 * @param {AnySession} S @param {Setup} s @param {Player[]} pl */
function begin(S, s, pl) {
  const c = courseById(s.place);
  if (!c || s.kind === 'track') return;
  const u = ui(S), n = fieldSize(s, pl), hour = hourOfSetup({ course: c, distance: pickedDistance(c, s.div, s.dist), divKey: s.div, meetName: nameOf(s), hour: s.hour, seed: s.seed }), wx = s.weather === 'settled' ? null : seasonDay(c, { type: wxAt(c, s.wx), month: monthFor(c, s.seed, s.time, wxAt(c, s.wx)) }), key = [s.place, s.div, n, hour, wx].join();
  if (key === u.begun) return;
  u.begun = key;
  aheadSoon(() => ({ course: c, distance: pickedDistance(c, s.div, s.dist), n, hour, wx, solo: true }), () => u.begun === key && !!q('#lb-players')?.isConnected);
}
/** @param {Lobby} L @param {string} pid */
const inRace = (L, pid) => L.pl.some((p) => p.pid === pid);
/** (someone who came while a race is on isn't among its players: the host doesn't hear them until it's over)
 * @param {Lobby} L @param {string} pid */
const canChat = (L, pid) => L.ph !== 'race' || (!noChat(L) && inRace(L, pid));
/** @param {Lobby} L @param {string} pid */
const watchBtn = (L, pid) => (L.ph === 'race' && !inRace(L, pid) ? '<button class="btn" data-o="watch">Watch the race</button>' : '');
/** @param {Lobby} L @param {string} pid */
function phaseLine(L, pid) {
  if (L.ph === 'race' && !inRace(L, pid)) return "A race is on. You're in the next one.";
  if (L.ph === 'done') return 'The host is looking at the results.';
  return inRace(L, pid) ? 'The host starts the race when everyone is ready.' : 'Joining…';
}
/** @param {Me} me @param {Lobby} L */
function readyLabel(me, L) { if (me.ready) return 'Change something'; return L.rid ? 'Ready for another' : "I'm ready"; }
/** @param {string} why */
const goneLine = (why) => (why === 'offline' ? 'Lost the connection to that race.' : 'The host has left, so that race is off.');

/** @param {App} app @param {GuestSession} S @param {string} [note] */
function guestLobby(app, S, note = '') {
  clearPage(S);
  const me = { ...meOf(S), ready: false };
  S.setMe(me);
  const list = (/** @type {Lobby} */ L) => {
    askHere(S.code, L.pl.map((p) => p.pid), () => { if (S.lobby && q('#lb-players')) list(S.lobby); });
    const teams = teamsOf(L.setup);
    setHtml(q('#lb-players'), playersList(L.pl, S.pid, { teams, alone: !!cutsIn(L.setup), hostPing: S.now() - S.hostSeen > QUIET_MS ? -1 : (L.pl.find((p) => p.pid === S.pid)?.ping ?? null) }));
    setHtml(q('#lb-myteam'), teamPicker(teams, S.me.tm, me.ready || L.ph === 'race'));
    const kr = /** @type {HTMLElement | null} */ (q('#lb-me .mp-kitrow')); if (kr) kr.hidden = !!teams.length;
  };
  const render = () => {
    const L = /** @type {Lobby | null} */ (S.lobby);
    bandPage(app, {
      look: { k: 'plain' }, crumbs: '<button class="btn ghost small" data-o="leave">← Leave</button>', title: L ? esc(or(L.name, 'In the lobby')) : 'Joining',
      head: L ? codeBlock(S) : '', pageCls: 'mp-lobby', screen: 'mp-guest', // (a code to pass on once there is a race behind it)
      body: `<p class="mp-note" id="lb-note"${note ? '' : ' hidden'}>${esc(note)}</p>
        ${L ? `${lobbyTabs()}<div class="g2"><div><div ${part('race', lbTab)}><div class="pl"><h3 class="pl-h">The race</h3><div id="lb-setup">${setupFacts(L.setup, L.pl)}</div></div></div><div ${part('chat', lbTab)}>${chatBlock(canChat(L, S.pid))}</div></div>
          <div ${part('who', lbTab)}><div class="pl"><h3 class="pl-h">Runners</h3><div id="lb-players"></div></div><div class="pl"><h3 class="pl-h">You</h3><div id="lb-myteam"></div><div id="lb-me">${meEditor(me, me.ready, !!teamsOf(L.setup).length)}</div></div></div></div>`
        : `<div class="pl"><p class="pl-row"><span class="mp-spin"></span>Looking for race ${esc(S.code)}…</p></div>`}`,
      foot: L ? footBar(`<span id="lb-phase">${phaseLine(L, S.pid)}</span>`, '', `<span id="lb-watch">${watchBtn(L, S.pid)}</span><button class="btn go ${me.ready ? 'on' : ''}" id="lb-ready">${readyLabel(me, L)}</button>`) : '',
    });
    if (L) { list(L); chatLines(L.chat, S.pid); }
  };
  const setNote = (/** @type {string} */ t) => { const n = q('#lb-note'); if (n) { n.textContent = t; n.hidden = !t; } note = t; };
  const out = (/** @type {string} */ msg, retry = false) => {
    clearPage(S); closeSession(S);
    const quick = ui(S).quick;
    if (retry && quick && quick.length < 3) quickJoin(app, deps(app, myself()), quick); else onlinePage(app, msg);
  };
  if (S.saidKicked) { out('The host took you out of that race.'); return; }
  if (S.saidGone) { out(goneLine(String(S.saidGone))); return; }
  render(); if (S.lobby) begin(S, S.lobby.setup, S.lobby.pl);
  let chatOn = S.lobby ? canChat(S.lobby, S.pid) : null;
  pageOn(S, 'lobby', (/** @type {Lobby} */ L) => {
    if (L.ph === 'race' && L.rid !== ui(S).lastRid && inRace(L, S.pid)) { startGuest(app, S, L); return; }
    if (!q('#lb-players')) { render(); begin(S, L.setup, L.pl); return; }
    begin(S, L.setup, L.pl); list(L); setHtml(q('#lb-setup'), setupFacts(L.setup, L.pl));
    /** @type {HTMLElement} */ (q('#lb-phase')).textContent = phaseLine(L, S.pid);
    setHtml(q('#lb-watch'), watchBtn(L, S.pid));
    const h = q('.band h2'); if (h) h.textContent = or(L.name, 'In the lobby');
    if (chatOn !== canChat(L, S.pid)) { chatOn = canChat(L, S.pid); const c = q('.mp-chat'); if (c) c.outerHTML = chatBlock(chatOn); }
    chatLines(L.chat, S.pid);
  });
  pageOn(S, 'handoff', (/** @type {{ name: string }} */ { name }) => setNote(`${name} has left. The next player is taking the race over.`));
  pageOn(S, 'newHost', (/** @type {string} */ pid) => setNote(`${S.lobby?.pl.find((/** @type {Player} */ p) => p.pid === pid)?.name ?? 'Someone else'} is the host now.`));
  pageOn(S, 'host', () => goLobby(app, S, "The host left. You're the host now, so you start the race."));
  pageOn(S, 'hostGone', (/** @type {string} */ why) => out(goneLine(why)));
  pageOn(S, 'noHost', () => out(`Nobody is hosting a race with the code ${S.code}.`, true));
  pageOn(S, 'full', () => out('That race is full.', true));
  pageOn(S, 'kicked', () => out('The host took you out of that race.'));
  const page = lobbyPage(app, S, (b) => {
    if (b.dataset.o === 'leave') return out('');
    if (b.dataset.o === 'watch' && S.lobby) return watchRace(app, S, S.lobby);
    if (b.dataset.team && !me.ready) { if (S.pickTeam(b.dataset.team) && S.lobby) list(S.lobby); return; }
    if (!me.ready && meClick(me, b)) { saveMe(me); S.setMe(me); setMe(me); return; }
    if (b.id === 'lb-ready') { readName(me); me.ready = !me.ready; saveMe(me); S.setMe(me); render(); }
  });
  page.oninput = (e) => { if (/** @type {HTMLElement} */ (e.target).id === 'lb-name') typedName(S, me); };
}
/** @param {App} app @param {GuestSession} S @param {Lobby} L */
function startGuest(app, S, L) {
  clearPage(S); ui(S).lastRid = L.rid; S.setMe({ ready: false });
  const race = Object.assign(buildMpRace(L.setup, L.pl), { online: true });
  if (!sameCheck(race, L)) { closeSession(S); return onlinePage(app, "That race came out differently here than on the host's screen. You may be on different versions of the game: reload the page and try again."); }
  const leave = () => { closeSession(S); onlinePage(app); };
  pageOn(S, 'host', (H) => { void syncListing(H); });
  keepSeat(S, race);
  runRace(app, { race, mode: 'player', multi: netHooks(race, S, { host: false, onLeave: leave, onLobby: () => goLobby(app, S) }), onDone: () => raced(app, S), continueLabel: 'Back to the lobby', onQuit: leave });
}
/** @param {App} app @param {GuestSession} S @param {Lobby} L */
function watchRace(app, S, L) {
  const race = buildMpRace(L.setup, L.pl);
  if (!sameCheck(race, L)) { app.toast("That race came out differently here, so it can't be shown."); return; }
  clearPage(S); Object.assign(race, { online: true });
  const back = () => goLobby(app, S);
  runRace(app, { race, mode: 'watch', multi: netHooks(race, S, { host: false, onLeave: back, onLobby: back }), onDone: back, continueLabel: 'Back to the lobby', onQuit: back });
}
