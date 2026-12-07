// "Race friends": the way in to multiplayer. One screen (the quick race with more players) or
// online: quick join, a list of open races, host a race (private with a code and a link, or
// public), or join one with a code. Then the lobby, for the host and for guests.

import { esc, store } from '../util.js';
import { COURSES, TRACKS, DIVISIONS, courseById, eventName } from '../data/courses.js';
import { evShort } from '../data/events.js';
import { KIT_KEYS } from '../game/multi.js';
import { makeCode, makePid, cleanCode, cleanName, MAX_ONLINE, PROTO, CHAT_LEN } from '../net/protocol.js';
import { HostSession, GuestSession, QUIET_MS } from '../net/session.js';
import { pickTransport, profileName, openRoom } from '../net/transport.js';
import { DIR_CODE, Publisher } from '../net/directory.js';
import { buildMpRace, raceCheck, CHECKS, eventsFor, onlineFields } from './quickMulti.js';
import { STRENGTHS, LEVELS, quickRace } from './quick.js';
import { runRace } from './raceScreen.js';
import { netHooks } from './multi.js';
import { factsRow } from './facts.js';
import { sharedEntry } from './mpCareer.js';
import { hasShared } from '../game/mpCareer.js';
import { leagueEntry } from './league.js';
import { loadProfiles, activeProfile } from '../game/profiles.js';
import { publicId } from './profile.js';
import { browseRaces, quickJoin } from './browse.js';
import { onPage, q, val, kitDot, kitButtons, segButtons, or } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {HostSession | GuestSession} Session */
/** a session as its successor chain has it: either side @typedef {NonNullable<HostSession['successor']>} AnySession */
/** @typedef {import('../net/session.js').Events} Events */
/** @typedef {{ name: string, kit: string, level: string, str: string, ready: boolean, prof?: string }} Me you, as the lobby sees you */
/** @typedef {import('./quickMulti.js').Setup} Setup */
/** @typedef {{ pid: string, name: string, kit: string, level: string, str: string, host?: boolean, ready?: boolean, ping?: number | null }} Player */
/** @typedef {{ i: number, p: string, nm: string, t: string }} Chat a line of the chat */
/** @typedef {{ ph: string, rid: number, ck?: number, name: string, setup: Setup, pl: Player[], chat: Chat[], pub?: boolean }} Lobby */
/** @typedef {{ label: string, sub: string, track?: boolean }} Strength */
/** you, as a session has you (set when it opens) @param {Session} S */
const meOf = (S) => /** @type {Me} */ (S.me);
/** the race's settings: a host's lobby always has them @param {{ setup: unknown }} L */
const setupOf = (L) => /** @type {Setup} */ (L.setup);

/** @returns {Record<string, Strength | undefined>} read when used: this file and quick.js import each other */
const STRS = () => STRENGTHS;
/** @returns {{ k: string, label: string }[]} */
const LVLS = () => LEVELS;
/** @param {string} id */
const course = (id) => /** @type {NonNullable<ReturnType<typeof courseById>>} */ (courseById(id));
const OFFLINE = 'Online races aren\'t set up on this copy of the game.', NO_CONNECT = 'Couldn\'t connect. Try again in a moment.';

/**
 * What this screen keeps on a session while it's up: the page's listeners, the listing in the open
 * races, the typing timers, and which race (and quick join) it came from.
 * @typedef {{ offs: (() => void)[], watched?: boolean, pubr?: Publisher | null, opening?: boolean, told?: boolean,
 *   nameT?: ReturnType<typeof setTimeout>, lnameT?: ReturnType<typeof setTimeout>, quick?: string[] | null, lastRid?: number }} SessUI
 */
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
    level: LVLS().some((l) => l.k === s.level) ? String(s.level) : 'star', str: s.str && STRS()[s.str] ? s.str : 'allround', ready: false, prof: publicId(pf) };
}
/** keeps the host's last setup too @param {Me} me */
const saveMe = (me) => store.set(MY, { ...mine(), name: me.name, kit: me.kit, level: me.level, str: me.str });

// Each way in (host, join, quick join, the list) is one flow at a time: starting another, or
// Cancel, makes an older one drop what it was waiting for.
let flow = 0;
const newFlow = () => ++flow;
/** @param {number} f */
const stale = (f) => f !== flow;

/** what the list of open races and quick join need from here @param {App} app @param {Me} me */
const deps = (app, me) => ({
  me,
  flow: newFlow, stale,
  back: (note = '') => multiEntry(app, note),
  /** @param {string} code @param {{ quick?: string[] | null }} [opts] */
  join: (code, opts) => joinRace(app, me, code, opts),
  /** @param {{ pub?: boolean }} [opts] */
  host: (opts) => hostRace(app, me, opts),
  /** @param {string} text @param {() => void} onCancel */
  connecting: (text, onCancel) => connecting(app, text, onCancel),
});

// --- the way in -------------------------------------------------------------------------
/** the online box, once there's a connection @param {Me} me */
const onlineHtml = (me) => `<div id="lb-me">${meEditor(me)}</div>
      <div class="btn-row mp-ways"><button class="btn go" data-go="quick">Quick join</button><button class="btn" data-go="browse">Find a race</button>\
<button class="btn" data-go="host">Host a race</button></div>
      <p class="muted mp-small">Quick join puts you in the fullest open race, or starts one others can find.</p>
      <div class="mp-join"><label class="label" for="lb-code">Or join with a code</label><div class="mp-join-row"><input type="text" id="lb-code" maxlength="6" \
autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD"><button class="btn" data-go="join">Join</button></div></div>`;
/** the entry page's buttons @param {App} app @param {Me} me @param {HTMLElement} b */
function onEntry(app, me, b) {
  const go = b.dataset.go;
  if (b.dataset.nav === 'home') { newFlow(); return app.home(); }
  if (go === 'shared') return sharedEntry(app);
  if (go === 'league') return leagueEntry(app);
  if (go === 'team') return import('./teamCareer.js').then((m) => m.teamEntry(app));
  if (go === 'local') {
    /** @type {{ players?: number, role?: string }} */
    const qk = store.get('harrier.quick') ?? {};
    qk.players = Math.max(2, qk.players ?? 1); qk.role = 'race';
    store.set('harrier.quick', qk);
    return quickRace(app);
  }
  if (meClick(me, b)) { saveMe(me); setMe(me); return; }
  if (!go) return;
  readName(me);
  if (go === 'quick') { saveMe(me); return quickJoin(app, deps(app, me)); }
  if (go === 'browse') { saveMe(me); return browseRaces(app, deps(app, me)); }
  if (go === 'host') return hostRace(app, me);
  if (go === 'join') {
    const code = cleanCode(val('#lb-code'));
    if (code) joinRace(app, me, code);
    else app.toast('A code is four letters or numbers.');
  }
}
/**
 * Race friends. `opts.join`: a code from an invite link, to join as soon as there's a connection.
 * @param {App} app @param {string} [note] @param {{ join?: string }} [opts]
 */
export function multiEntry(app, note = '', opts = {}) {
  newFlow();
  const me = myself();
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
      <h2>Race friends</h2>
      <p class="lead">On one screen, or online.</p>
    </div></div>
    <div class="page"><div class="page-in mp-entry">
      ${note ? `<p class="mp-note">${esc(note)}</p>` : ''}
      <div class="grid2">
        <div><h3>Online</h3><div id="lb-online"><p class="muted">Checking for a connection…</p></div></div>
        <div><h3>One screen</h3>
          <p>Two to four of you on one screen. Two can share a keyboard. Three or four need a controller each. On a phone or tablet, two can play with it held sideways, one at each side.</p>
          <div class="btn-row"><button class="btn go" data-go="local">Set up a race</button></div></div>
      </div>
      <div class="grid2 mp-careers">
        <div><h3>Shared career</h3>
          <p>A runner each, on this device. You take turns each week and race the meets together.</p>
          <div class="btn-row"><button class="btn go" data-go="shared">${hasShared() ? 'Continue' : 'Start one'}</button></div></div>
        <div><h3>League</h3>
          <p>Friends join with a code and each plays their own career. Your runners turn up in each other's races, and you can race a meet live when you're both on.</p>
          <div class="btn-row"><button class="btn" data-go="league">Leagues</button></div></div>
        <div><h3>Team career</h3>
          <p>One team, a runner each, on your own phones. Each of you sets your own week, and the team races its meets together.</p>
          <div class="btn-row"><button class="btn" data-go="team">Team careers</button></div></div>
      </div>
    </div></div>`, 'mp-entry');
  const page = onPage({
    click: (b) => onEntry(app, me, b),
    key: (e, t) => { if (e.key === 'Enter' && t.id === 'lb-code') q('[data-go=join]', page)?.click(); },
  });
  const f = flow;
  pickTransport().then(async (/** @type {unknown} */ tr) => {
    const box = q('#lb-online');
    if (!box || stale(f)) return;
    if (!tr) { box.innerHTML = `<p>${OFFLINE}</p>`; return; }
    if (!mine().name) { const n = await profileName(); if (n) me.name = cleanName(n); }
    if (stale(f) || !q('#lb-online')) return;
    box.innerHTML = onlineHtml(me);
    if (opts.join) joinRace(app, me, opts.join);
  });
}
/** an invite link (?join=CODE) opens straight into that lobby @param {App} app */
export function joinFromLink(app) {
  let code;
  try {
    const u = new URL(location.href);
    code = cleanCode(u.searchParams.get('join'));
    if (u.searchParams.has('join')) { u.searchParams.delete('join'); history.replaceState(null, '', u.href); }
  } catch { return false; }
  if (!code) return false;
  multiEntry(app, '', { join: code });
  return true;
}
/** @param {string} code */
export function inviteLink(code) {
  try { const u = new URL(location.href); u.hash = ''; u.searchParams.set('join', code); return u.href; } catch { return ''; }
}

/** your name, kit, level and strength, as a block that re-renders on its own @param {Me} me @param {boolean} [locked] */
function meEditor(me, locked = false) {
  const off = locked ? ' disabled' : '';
  return `<div class="mp-me${locked ? ' locked' : ''}">
    <div><label class="label" for="lb-name">Your name</label><input type="text" id="lb-name" value="${esc(me.name)}" maxlength="24" autocomplete="off"${off}></div>
    <div><span class="label">Kit</span><div class="kits">${kitButtons(me.kit, 'data-kit', off)}</div></div>
    <div><span class="label">Level</span><div class="seg">${LVLS().map((l) => `<button data-lvl="${l.k}" class="${me.level === l.k ? 'on' : ''}"${off}>${l.label}</button>`).join('')}</div></div>
    <div><span class="label">Strength</span><div class="chips">${Object.entries(STRENGTHS).map(([k, t]) => `<button class="chip ${me.str === k ? 'on' : ''}" \
data-str="${k}" title="${esc(t.sub)}"${off}>${t.label}</button>`).join('')}</div></div>
  </div>`;
}
/** @param {Me} me @param {boolean} [locked] */
const setMe = (me, locked) => { const el = q('#lb-me'); if (el) el.innerHTML = meEditor(me, locked); };
/** a tap on your kit, level or strength; true when handled @param {Me} me @param {HTMLElement} b */
function meClick(me, b) {
  const { kit, lvl, str } = b.dataset;
  if (kit) me.kit = kit;
  else if (lvl) me.level = lvl;
  else if (str) me.str = str;
  else return false;
  readName(me);
  return true;
}
/** @param {Me} me */
function readName(me) { const i = /** @type {HTMLInputElement | null} */ (q('#lb-name')); if (i) me.name = cleanName(i.value, me.name); }

// --- connecting ---------------------------------------------------------------------------
/** a page that says what it's waiting for, with a way out @param {App} app @param {string} text @param {() => void} onCancel */
function connecting(app, text, onCancel) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="cancel">← Cancel</button></div><h2>Race friends</h2></div></div>
    <div class="page"><div class="page-in mp-lobby"><p class="mp-wait-line"><span class="mp-spin"></span>${esc(text)}</p></div></div>`, 'mp-connecting');
  onPage({ sel: '[data-o=cancel]', click: () => { newFlow(); onCancel(); } });
}
/** @returns {Setup} */
const defaultSetup = () => ({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 1 });
/** a closed tab says goodbye, so the others know at once @param {Session} S */
function watchLeave(S) {
  const u = ui(S);
  if (u.watched) return;
  u.watched = true;
  const bye = () => closeSession(S);
  window.addEventListener('pagehide', bye);
  S.on('closed', () => window.removeEventListener('pagehide', bye));
}
/** @param {Session} S */
function closeSession(S) {
  const L = S.live();
  for (let s = /** @type {AnySession | null} */ (S); s; s = s.successor) stopListing(s);
  L.close(); S.emit('closed'); L.emit('closed');
}
/**
 * listeners for the page being shown; dropped when the page changes
 * @template {keyof Events} K @param {Session} S @param {K} ev @param {(...a: Events[K]) => void} fn
 */
function pageOn(S, ev, fn) { ui(S).offs.push(S.on(ev, fn)); }
/** @param {Session} S */
function clearPage(S) { const u = ui(S); for (const f of u.offs) f(); u.offs = []; }
/** the race is closed or private (read fresh: it can change while a room opens) @param {Session} S */
const unlisted = (S) => S.closed || !S.lobby?.pub;
/** a host listed in the open races, for as long as the race is public @param {Session} S */
async function syncListing(S) {
  const u = ui(S);
  if (!S.isHost || unlisted(S)) return stopListing(S);
  if (u.pubr || u.opening) return;
  u.opening = true;
  try {
    const tr = await pickTransport();
    const chan = tr && await openRoom(tr, DIR_CODE);
    if (!chan) return;
    if (unlisted(S)) { chan.leave(); return; }
    u.pubr = new Publisher(chan, () => (S.closed ? null : /** @type {HostSession} */ (S).listing()));
  } catch (e) { console.warn('listing', e); } finally { u.opening = false; }
}
/** @param {AnySession} S */
function stopListing(S) { const u = ui(S); u.pubr?.stop(); u.pubr = null; }
/**
 * the session to show now (it may have changed sides: taken the lobby over, or handed it on)
 * @param {App} app @param {Session} S @param {string} [note]
 */
function goLobby(app, S, note = '') {
  clearPage(S);
  const L = liveOf(S);
  if (L !== S) {
    clearPage(L);
    for (let s = /** @type {AnySession | null} */ (S); s && s !== L; s = s.successor) stopListing(s); // a listing belongs to the host it was made for
    // it changed sides while another screen was up (a race): say so once
    if (!note && !ui(L).told) note = L.isHost ? 'The host left. You\'re the host now: the race is yours to start.' : 'Another player has this lobby now, so you\'re in it as a guest.';
    ui(L).told = true;
  }
  watchLeave(L);
  if (L.closed) return multiEntry(app, note);
  return L instanceof HostSession ? hostLobby(app, L, note) : guestLobby(app, L, note);
}

/** the session that carries on from S: the host's side or a guest's @param {Session} S @returns {Session} */
function liveOf(S) {
  const L = S.live();
  if (L instanceof HostSession || L instanceof GuestSession) return L;
  throw new Error('lobby: a session on neither side');
}

// try a few codes: one already in use (someone is hosting it) is passed over
const PROBE_MS = 1500;
/** @param {unknown} d @returns {boolean} a lobby message from this version of the game */
const isLobby = (d) => typeof d === 'object' && d !== null && 'v' in d && d.v === PROTO;
/** @param {{ on(t: string, fn: (d: unknown) => void): void }} chan @returns {Promise<boolean>} */
function busy(chan) { return new Promise((res) => { chan.on('lobby', (d) => { if (isLobby(d)) res(true); }); setTimeout(() => res(false), PROBE_MS); }); }
/**
 * a room nobody is hosting: null when there's no connection, undefined when this flow is over
 * @param {NonNullable<Awaited<ReturnType<typeof pickTransport>>>} tr @param {number} f
 */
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
  connecting(app, 'Setting up your race…', () => multiEntry(app));
  const tr = await pickTransport();
  if (stale(f)) return;
  if (!tr) return multiEntry(app, OFFLINE);
  const room = await freeRoom(tr, f);
  if (room === undefined) return;
  if (!room) return multiEntry(app, NO_CONNECT);
  const saved = mine();
  const S = new HostSession(room.chan, { pid: makePid(), code: room.code, me, kits: KIT_KEYS, ok: CHECKS, setup: saved.setup ?? defaultSetup(), pub,
    lobby: { name: saved.lname ?? '' } });
  if (!S.lobby.setup) S.setSetup(defaultSetup());
  goLobby(app, S);
}
/** @param {App} app @param {Me} me @param {string} code @param {{ quick?: string[] | null }} [o] */
async function joinRace(app, me, code, { quick = null } = {}) {
  saveMe(me);
  const f = newFlow();
  connecting(app, `Joining race ${code}…`, () => multiEntry(app));
  const tr = await pickTransport();
  if (stale(f)) return;
  if (!tr) return multiEntry(app, OFFLINE);
  let chan;
  try { chan = await openRoom(tr, code); } catch (e) { console.warn(e); }
  if (stale(f)) { chan?.leave(); return; }
  if (!chan) return quick ? quickJoin(app, deps(app, me), quick) : multiEntry(app, NO_CONNECT);
  const S = new GuestSession(chan, { pid: makePid(), code, me, kits: KIT_KEYS, ok: CHECKS, handoff: true });
  ui(S).quick = quick;
  goLobby(app, S);
}

// --- the lobby ------------------------------------------------------------------------------
/** @param {string} k */
const lvlLabel = (k) => LVLS().find((l) => l.k === k)?.label ?? '';
/** @param {number} ms @param {number} step */
const near = (ms, step) => Math.round(ms / step) * step;
/** a dot for how each player's connection looks: a round trip in ms, or -1 for quiet @param {number | null | undefined} ms */
function pingDot(ms) {
  if (ms === null || ms === undefined) return '<i class="ping"></i>';
  let k = 'bad', t = `Poor connection (${near(ms, 100)} ms)`;
  if (ms < 0) t = 'Not heard from for a few seconds';
  else if (ms < 250) { k = 'good'; t = `Good connection (${near(ms, 10)} ms)`; }
  else if (ms < 600) { k = 'ok'; t = `Slow connection (${near(ms, 50)} ms)`; }
  return `<i class="ping ${k}" title="${t}" aria-label="${t}"></i>`;
}
/** @param {Player} p */
const stateOf = (p) => {
  if (p.host) return ['host', 'Host'];
  return p.ready ? ['ready', 'Ready'] : ['', 'Not ready'];
};
/** @param {Player[]} list @param {string} myPid @param {{ kick?: boolean, hostPing?: number | null, arm?: string | null }} [o] */
function playersList(list, myPid, { kick = false, hostPing = null, arm = null } = {}) {
  const ready = list.filter((p) => p.ready).length;
  const li = (/** @type {Player} */ p) => {
    const [cls, word] = stateOf(p), out = `Take ${esc(p.name)} out of the race`;
    return `<li class="${p.pid === myPid ? 'me' : ''}">${pingDot(p.host ? hostPing : p.ping)}${kitDot(p.kit)}<span class="mp-lrow"><b>${esc(p.name)}</b>\
<small>${esc(lvlLabel(p.level))}, ${esc(STRS()[p.str]?.label ?? '')}</small></span><span class="mp-state ${cls}">${word}</span>\
${kick && !p.host ? `<button class="mp-kick${arm === p.pid ? ' arm' : ''}" data-kick="${esc(p.pid)}" title="${out}" aria-label="${out}">\
${arm === p.pid ? 'Out?' : '✕'}</button>` : ''}</li>`;
  };
  return `<ul class="mp-list">${list.map(li).join('')}</ul>
    <p class="muted mp-small">${list.length} of ${MAX_ONLINE} places taken, ${ready} ready. Runners in the same kit race as one team.</p>`;
}
/** @param {Setup} s */
const fieldLabel = (s) => onlineFields(DIVISIONS[s.div].tier, s.kind === 'track', courseById(s.place)).find((x) => x.k === s.field)?.label ?? '';
/** @param {Setup} s @returns {import('./facts.js').Fact} */
const weatherFact = (s) => ['Weather', s.weather === 'settled' ? 'Settled' : 'Could change'];
/** @param {Setup} s */
function setupFacts(s) {
  const c = course(s.place), D = DIVISIONS[s.div], trk = s.kind === 'track';
  return factsRow([[trk ? 'Stadium' : 'Course', c.name], ['Race', `${D.label}${trk ? `, ${eventName(s.ev)}` : ''}`], ['Field', fieldLabel(s)],
    ...(trk ? [] : [weatherFact(s)])]);
}
/** @param {Session} S */
function codeBlock(S) {
  const link = inviteLink(S.code);
  return `<div class="mp-code"><span class="label">Room code</span><b class="lcd" id="lb-codeval">${esc(S.code)}</b>\
<small>Friends join with this code from Race friends, or with the link.</small>
    ${link ? `<div class="mp-link"><input type="text" id="lb-link" value="${esc(link)}" readonly aria-label="Invite link"><button class="btn small" \
data-o="copy">Copy link</button></div>` : ''}</div>`;
}
/** @param {App} app */
function copyLink(app) {
  const i = /** @type {HTMLInputElement | null} */ (q('#lb-link'));
  if (!i) return;
  const done = () => app.toast('Link copied.');
  const pick = () => { i.focus(); i.select(); try { if (document.execCommand('copy')) return done(); } catch { /* no copy here */ } app.toast('Copy the link from the box.'); };
  try { navigator.clipboard.writeText(i.value).then(done, pick); } catch { pick(); }
}
/** the chat: a line at a time, in the lobby and while the results are up @param {boolean} on */
function chatBlock(on) {
  return `<div class="mp-chat"><h3>Chat</h3><div class="mp-chat-log" id="lb-chat" aria-live="polite"></div>
    <div class="mp-chat-row"><input type="text" id="lb-say" maxlength="${CHAT_LEN}" autocomplete="off" placeholder="${on ? 'Say something' : 'Chat is off while a race is on'}"\
${on ? '' : ' disabled'} aria-label="Chat"><button class="btn" data-o="say"${on ? '' : ' disabled'}>Send</button></div></div>`;
}
/** @param {Chat[]} log @param {string} myPid */
function chatLines(log, myPid) {
  const el = q('#lb-chat');
  if (!el) return;
  const key = log.map((c) => c.i).join(',');
  if (el.dataset.k === key) return;
  el.dataset.k = key;
  el.innerHTML = log.length ? log.map((c) => `<p class="${c.p === myPid ? 'me' : ''}"><b>${esc(c.nm)}</b> ${esc(c.t)}</p>`).join('') : '<p class="muted">Nothing said yet.</p>';
  el.scrollTop = el.scrollHeight;
}
/** @param {App} app @param {Session} S */
function sendChat(app, S) {
  const i = /** @type {HTMLInputElement | null} */ (q('#lb-say'));
  if (!i?.value.trim()) return;
  if (S.say(i.value)) i.value = '';
  else app.toast('One line at a time.');
}
/** replace a block only when it has changed, so a button isn't swapped out under a tap @param {HTMLElement | null} el @param {string} html */
function setHtml(el, html) { if (el && el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } }
/** the page's keys and taps every lobby shares: chat, the link, leaving @param {App} app @param {Session} S @param {(b: HTMLElement) => unknown} click */
function lobbyPage(app, S, click) {
  return onPage({
    key: (e, t) => { if (e.key === 'Enter' && t.id === 'lb-say') sendChat(app, S); },
    click: (b) => {
      if (b.dataset.o === 'copy') return copyLink(app);
      if (b.dataset.o === 'say') return sendChat(app, S);
      return click(b);
    },
  });
}
/** your name, saved and sent a moment after you stop typing @param {Session} S @param {Me} me */
function typedName(S, me) {
  const u = ui(S);
  readName(me);
  clearTimeout(u.nameT);
  u.nameT = setTimeout(() => { saveMe(me); S.setMe(me); }, 400);
}

/** the race's settings, for the host to change @param {HostSession} S */
function setupHtml(S) {
  const s = setupOf(S.lobby), trk = s.kind === 'track', tier = DIVISIONS[s.div].tier, c = courseById(s.place);
  const evs = trk ? eventsFor(tier, c) : [];
  /** @param {string} k @param {ReadonlyArray<readonly [string | number, string]>} opts @param {string | number} on */
  const seg = (k, opts, on) => `<div class="seg" data-s="${k}">${segButtons(opts, on)}</div>`;
  return `<div class="mp-set">
              <div>${seg('kind', [['xc', 'Cross country'], ['track', 'Track']], s.kind === 'track' ? 'track' : 'xc')}</div>
              <div><label class="label" for="lb-place">${trk ? 'Stadium' : 'Course'}</label><select id="lb-place">${(trk ? TRACKS : COURSES)
    .map((x) => `<option value="${x.id}" ${x.id === s.place ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
              <div><span class="label">Division</span>${seg('div', Object.entries(DIVISIONS).map(([k, d]) => [k, esc(d.short)]), s.div)}</div>
              ${trk ? `<div><span class="label">Event</span>${seg('ev', evs.map((d) => [d, evShort(d)]), s.ev)}</div>` : ''}
              <div><span class="label">Field</span>${seg('field', onlineFields(tier, trk, c).map((f) => [f.k, esc(f.label)]), s.field)}
                ${s.field === 'people' ? `<p class="muted mp-small">No computer runners: just the people here.${trk ? '' : ' A kit needs five runners to score as a team.'}</p>` : ''}</div>
              ${trk ? '' : `<div><span class="label">Weather</span>${seg('weather', [['live', 'Could change'], ['settled', 'Settled']], s.weather === 'settled' ? 'settled' : 'live')}</div>`}
              <div><span class="label">Who can join</span>${seg('pub', [['0', 'With the code'], ['1', 'Anyone']], S.lobby.pub ? '1' : '0')}
                <p class="muted mp-small">${S.lobby.pub ? 'Your race is in the list of open races.' : 'Only people with the code or the link can join.'}</p></div>
              <div><label class="label" for="lb-lname">Race name</label><input type="text" id="lb-lname" maxlength="24" autocomplete="off" \
value="${esc(S.lobby.name)}" placeholder="${esc(`${meOf(S).name}'s race`)}"></div>
            </div>`;
}
/** a setting changed: the new setup, kept valid @param {Setup} cur @param {string} k @param {string} v */
function newSetup(cur, k, v) {
  const s = { ...cur };
  if (k === 'kind') { s.kind = v === 'track' ? 'track' : 'xc'; s.place = v === 'track' ? 'hayward' : 'vcp'; }
  else if (k === 'ev') s.ev = +v;
  else Object.assign(s, { [k]: v });
  if (s.kind !== 'track') s.ev = 0;
  else {
    const evs = eventsFor(DIVISIONS[s.div].tier, courseById(s.place));
    if (!evs.includes(s.ev)) s.ev = evs.includes(1609) ? 1609 : evs[Math.min(1, evs.length - 1)];
  }
  return s;
}
/** the host's lobby: the race's settings, the runners, the chat @param {App} app @param {HostSession} S @param {string} [note] */
function hostLobby(app, S, note = '') {
  clearPage(S);
  syncListing(S);
  const me = { ...meOf(S) };
  /** @type {string | null} */
  let arm = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let armT;
  const list = () => setHtml(q('#lb-players'), playersList(/** @type {Player[]} */ (S.list()), S.pid, { kick: S.lobby.ph !== 'race', arm }));
  const render = () => {
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-o="leave">← Leave</button></div>
        <h2>${esc(or(S.lobby.name, 'Your race'))}</h2>${codeBlock(S)}
      </div></div>
      <div class="page"><div class="page-in mp-lobby">
        <p class="mp-note" id="lb-note"${note ? '' : ' hidden'}>${esc(note)}</p>
        <div class="grid2">
          <div><h3>The race</h3>
            ${setupHtml(S)}</div>
          <div><h3>Runners</h3><div id="lb-players"></div>
            <div id="lb-me">${meEditor(me)}</div></div>
        </div>
        ${chatBlock(S.lobby.ph !== 'race')}
        <div class="q-go"><button class="btn go" id="lb-start">${S.lobby.rid ? 'Race again' : 'Start the race'}</button><span id="lb-wait" class="muted"></span></div>
      </div></div>`, 'mp-host');
    list(); waitLine(); chatLines(S.chat, S.pid);
  };
  const waitLine = () => {
    const ok = S.allReady(), w = q('#lb-wait'), go = /** @type {HTMLButtonElement | null} */ (q('#lb-start')), n = S.list().length;
    if (go) go.disabled = !ok;
    let t = 'Waiting for everyone to be ready.';
    if (ok) t = n > 1 ? 'Everyone is ready.' : 'Nobody else yet. You can start on your own, or wait.';
    if (w) w.textContent = t;
  };
  /** @param {string} k @param {string} v */
  const change = (k, v) => {
    if (k === 'pub') { S.setPublic(v === '1'); syncListing(S); return render(); }
    S.setSetup(newSetup(setupOf(S.lobby), k, v));
    store.set(MY, { ...mine(), setup: S.lobby.setup });
    render();
  };
  /** @param {string} pid */
  const kick = (pid) => {
    if (arm !== pid) { arm = pid; clearTimeout(armT); armT = setTimeout(() => { arm = null; list(); }, 3000); return list(); }
    const who = /** @type {Player[]} */ (S.list()).find((p) => p.pid === pid)?.name;
    arm = null; clearTimeout(armT);
    if (S.kick(pid)) app.toast(`${who ?? 'They'} ${who ? 'is' : 'are'} out of the race.`);
    list();
  };
  render();
  pageOn(S, 'players', () => { list(); waitLine(); });
  pageOn(S, 'tick', () => list()); // the connection dots
  pageOn(S, 'chat', (/** @type {Chat[]} */ log) => chatLines(log, S.pid));
  pageOn(S, 'yield', () => goLobby(app, S, 'Another player has this lobby now, so you\'re in it as a guest.'));
  const page = lobbyPage(app, S, (b) => {
    if (b.dataset.o === 'leave') { clearPage(S); closeSession(S); return multiEntry(app); }
    if (b.dataset.kick) return kick(b.dataset.kick);
    const g = /** @type {HTMLElement | null} */ (b.closest('[data-s]'));
    if (g && b.dataset.v) return change(String(g.dataset.s), b.dataset.v);
    if (meClick(me, b)) { saveMe(me); S.setMe(me); setMe(me); return; }
    if (b.id === 'lb-start' && S.allReady()) { readName(me); S.setMe(me); startHost(app, S); }
  });
  page.onchange = (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.id === 'lb-place') change('place', t.value); };
  page.oninput = (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target), u = ui(S);
    if (t.id === 'lb-name') typedName(S, me);
    if (t.id !== 'lb-lname') return;
    clearTimeout(u.lnameT);
    u.lnameT = setTimeout(() => {
      S.setName(t.value);
      store.set(MY, { ...mine(), lname: S.lobby.name });
      const h = q('.band h2');
      if (h) h.textContent = or(S.lobby.name, 'Your race');
    }, 400);
  };
}
/** @param {App} app @param {HostSession} S */
function startHost(app, S) {
  clearPage(S);
  // build the race before anyone is told, so the check goes out with the start
  const info = S.start((Math.random() * 2 ** 31) | 0, { later: true });
  const race = Object.assign(buildMpRace(setupOf(info), /** @type {Player[]} */ (info.players)), { online: true });
  Object.assign(S.lobby, { ck: raceCheck(race) }); S.broadcast();
  const leave = () => { closeSession(S); multiEntry(app); };
  runRace(app, { race, mode: 'player', multi: netHooks(race, S, { host: true, onLeave: leave }), onDone: () => { reopen(S); goLobby(app, S); },
    continueLabel: 'Back to the lobby', onQuit: leave });
}

/** the race is over: the lobby opens again, if this game still hosts it @param {HostSession} S */
const reopen = (S) => { const L = S.live(); if (L instanceof HostSession) L.reopen(); };
/** @param {Lobby} L @param {string} pid */
const inRace = (L, pid) => L.pl.some((p) => p.pid === pid);
/** @param {Lobby} L @param {string} pid */
const watchBtn = (L, pid) => (L.ph === 'race' && !inRace(L, pid) ? '<button class="btn" data-o="watch">Watch the race</button>' : '');
/** @param {Lobby} L @param {string} pid */
function phaseLine(L, pid) {
  if (L.ph === 'race' && !inRace(L, pid)) return 'A race is on. You\'re in the next one.';
  if (L.ph === 'done') return 'The host is looking at the results.';
  return inRace(L, pid) ? 'The host starts the race when everyone is ready.' : 'Joining…';
}
/** @param {Me} me @param {Lobby} L */
function readyLabel(me, L) {
  if (me.ready) return 'Ready. Tap to change something';
  return L.rid ? 'Ready for another' : 'I\'m ready';
}
/** @param {GuestSession} S @param {Me} me @param {string} note */
function guestHtml(S, me, note) {
  /** @type {Lobby | null} */
  const L = S.lobby;
  return `
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-o="leave">← Leave</button></div>
        <h2>${L ? esc(or(L.name, 'In the lobby')) : 'Joining'}</h2>${codeBlock(S)}
      </div></div>
      <div class="page"><div class="page-in mp-lobby">
        <p class="mp-note" id="lb-note"${note ? '' : ' hidden'}>${esc(note)}</p>
        ${L ? `<div class="grid2">
          <div><h3>The race</h3><div id="lb-setup">${setupFacts(L.setup)}</div><p class="muted" id="lb-phase">${phaseLine(L, S.pid)}</p>\
<div id="lb-watch">${watchBtn(L, S.pid)}</div></div>
          <div><h3>Runners</h3><div id="lb-players"></div><div id="lb-me">${meEditor(me, me.ready)}</div></div>
        </div>
        ${chatBlock(L.ph !== 'race')}
        <div class="q-go"><button class="btn go ${me.ready ? 'on' : ''}" id="lb-ready">${readyLabel(me, L)}</button></div>`
    : `<p class="mp-wait-line"><span class="mp-spin"></span>Looking for race <b>${esc(S.code)}</b>…</p>`}
      </div></div>`;
}
/** @param {string} why */
const goneLine = (why) => (why === 'offline' ? 'Lost the connection to that race.' : 'The host has left, so that race is off.');
/** a guest's lobby: the race as the host has set it, the runners, the chat @param {App} app @param {GuestSession} S @param {string} [note] */
function guestLobby(app, S, note = '') {
  clearPage(S);
  const me = { ...meOf(S), ready: false };
  S.setMe(me);
  const hostPing = () => (S.now() - S.hostSeen > QUIET_MS ? -1 : 0);
  /** @param {Lobby} L */
  const list = (L) => setHtml(q('#lb-players'), playersList(L.pl, S.pid, { hostPing: hostPing() }));
  const render = () => {
    app.page(guestHtml(S, me, note), 'mp-guest');
    if (S.lobby) { list(S.lobby); chatLines(S.lobby.chat, S.pid); }
  };
  /** @param {string} t */
  const setNote = (t) => { const n = q('#lb-note'); if (n) { n.textContent = t; n.hidden = !t; } note = t; };
  /** @param {string} msg @param {boolean} [retry] */
  const out = (msg, retry = false) => {
    clearPage(S); closeSession(S);
    const quick = ui(S).quick;
    if (retry && quick && quick.length < 3) quickJoin(app, deps(app, myself()), quick);
    else multiEntry(app, msg);
  };
  if (S.saidKicked) { out('The host took you out of that race.'); return; }
  if (S.saidGone) { out(goneLine(String(S.saidGone))); return; }
  render();
  let chatOn = S.lobby ? S.lobby.ph !== 'race' : null;
  pageOn(S, 'lobby', (/** @type {Lobby} */ L) => {
    if (L.ph === 'race' && L.rid !== ui(S).lastRid && inRace(L, S.pid)) { startGuest(app, S, L); return; }
    if (!q('#lb-players')) { render(); return; }
    list(L);
    setHtml(q('#lb-setup'), setupFacts(L.setup));
    /** @type {HTMLElement} */ (q('#lb-phase')).textContent = phaseLine(L, S.pid);
    setHtml(q('#lb-watch'), watchBtn(L, S.pid));
    const h = q('.band h2');
    if (h) h.textContent = or(L.name, 'In the lobby');
    if (chatOn !== (L.ph !== 'race')) { chatOn = L.ph !== 'race'; const c = q('.mp-chat'); if (c) c.outerHTML = chatBlock(chatOn); }
    chatLines(L.chat, S.pid);
  });
  pageOn(S, 'handoff', (/** @type {{ name: string }} */ { name }) => setNote(`${name} has left. The next player is taking the race over.`));
  pageOn(S, 'newHost', (/** @type {string} */ pid) => {
    const h = S.lobby?.pl.find((/** @type {Player} */ p) => p.pid === pid);
    setNote(`${h ? h.name : 'Someone else'} is the host now.`);
  });
  pageOn(S, 'host', () => goLobby(app, S, 'The host left. You\'re the host now: the race is yours to start.'));
  pageOn(S, 'hostGone', (/** @type {string} */ why) => out(goneLine(why)));
  pageOn(S, 'noHost', () => out(`Nobody is hosting a race with the code ${S.code}.`, true));
  pageOn(S, 'full', () => out('That race is full.', true));
  pageOn(S, 'kicked', () => out('The host took you out of that race.'));
  const page = lobbyPage(app, S, (b) => {
    if (b.dataset.o === 'leave') return out('');
    if (b.dataset.o === 'watch' && S.lobby) return watchRace(app, S, S.lobby);
    if (!me.ready && meClick(me, b)) { saveMe(me); S.setMe(me); setMe(me); return; }
    if (b.id === 'lb-ready') { readName(me); me.ready = !me.ready; saveMe(me); S.setMe(me); render(); }
  });
  page.oninput = (e) => { if (/** @type {HTMLElement} */ (e.target).id === 'lb-name') typedName(S, me); };
}
/** the host has started a race this guest is in @param {App} app @param {GuestSession} S @param {Lobby} L */
function startGuest(app, S, L) {
  clearPage(S);
  ui(S).lastRid = L.rid;
  S.setMe({ ready: false }); // after this race, everyone readies up again
  const race = Object.assign(buildMpRace(L.setup, L.pl), { online: true });
  const leave = () => { closeSession(S); multiEntry(app); };
  if (L.ck && raceCheck(race) !== L.ck) {
    closeSession(S);
    return multiEntry(app, 'That race came out differently here than on the host\'s screen. You may be on different versions of the game: reload the page and try again.');
  }
  runRace(app, { race, mode: 'player', multi: netHooks(race, S, { host: false, onLeave: leave, onLobby: () => goLobby(app, S) }), onDone: () => goLobby(app, S),
    continueLabel: 'Back to the lobby', onQuit: leave });
}
/** someone who came in while a race is on can watch it (they race in the next one) @param {App} app @param {GuestSession} S @param {Lobby} L */
function watchRace(app, S, L) {
  const race = buildMpRace(L.setup, L.pl);
  if (L.ck && raceCheck(race) !== L.ck) { app.toast('That race came out differently here, so it can\'t be shown.'); return; }
  clearPage(S);
  Object.assign(race, { online: true });
  const back = () => goLobby(app, S);
  runRace(app, { race, mode: 'watch', multi: netHooks(race, S, { host: false, onLeave: back, onLobby: back }), onDone: back, continueLabel: 'Back to the lobby', onQuit: back });
}
