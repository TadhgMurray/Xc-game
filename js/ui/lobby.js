// "Race friends": the way in to multiplayer. One screen (the quick race with more players) or
// online: quick join, a list of open races, host a race (private with a code and a link, or
// public), or join one with a code. Then the lobby, for the host and for guests.

import { $, $$, esc, store } from '../util.js';
import { COURSES, TRACKS, DIVISIONS, courseById, eventName } from '../data/courses.js';
import { evShort } from '../data/events.js';
import { KITS, KIT_KEYS, kitOf } from '../game/multi.js';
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

const MY = 'harrier.mp';
function myself() {
  const s = store.get(MY, {}), q = store.get('harrier.quick', {}), pf = activeProfile(loadProfiles());
  return { name: cleanName(s.name || pf.name || q.name || 'Jordan Reyes'), kit: KIT_KEYS.includes(s.kit) ? s.kit : pf.kit, level: LEVELS.some((l) => l.k === s.level) ? s.level : 'star', str: STRENGTHS[s.str] ? s.str : 'allround', ready: false, prof: publicId(pf) };
}
const saveMe = (me) => store.set(MY, { ...store.get(MY, {}), name: me.name, kit: me.kit, level: me.level, str: me.str }); // keeps the host's last setup

// Each way in (host, join, quick join, the list) is one flow at a time: starting another, or
// Cancel, makes an older one drop what it was waiting for.
let flow = 0;
const newFlow = () => ++flow;
const stale = (f) => f !== flow;

// what the list of open races and quick join need from here
const deps = (app, me) => ({
  me,
  flow: newFlow, stale,
  back: (note = '') => multiEntry(app, note),
  join: (code, opts) => joinRace(app, me, code, opts),
  host: (opts) => hostRace(app, me, opts),
  connecting: (text, onCancel) => connecting(app, text, onCancel),
});

// --- the way in -------------------------------------------------------------------------
// opts.join: a code from an invite link, to join as soon as there's a connection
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
  const page = $('#scr-page');
  page.onchange = page.oninput = null;
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') { newFlow(); return app.home(); }
    if (b.dataset.go === 'shared') return sharedEntry(app);
    if (b.dataset.go === 'league') return leagueEntry(app);
    if (b.dataset.go === 'team') return import('./teamCareer.js').then((m) => m.teamEntry(app));
    if (b.dataset.go === 'local') { const q = store.get('harrier.quick', {}); q.players = Math.max(2, q.players || 1); q.role = 'race'; store.set('harrier.quick', q); return quickRace(app); }
    if (meClick(me, b)) { saveMe(me); $('#lb-me').innerHTML = meEditor(me); return; }
    if (b.dataset.go === 'quick') { readName(me); saveMe(me); return quickJoin(app, deps(app, me)); }
    if (b.dataset.go === 'browse') { readName(me); saveMe(me); return browseRaces(app, deps(app, me)); }
    if (b.dataset.go === 'host') { readName(me); hostRace(app, me); }
    if (b.dataset.go === 'join') { readName(me); const code = cleanCode($('#lb-code')?.value); if (!code) { app.toast('A code is four letters or numbers.'); return; } joinRace(app, me, code); }
  };
  page.onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'lb-code') $('[data-go=join]', page)?.click(); };
  const f = flow;
  pickTransport().then(async (tr) => {
    const box = $('#lb-online'); if (!box || stale(f)) return;
    if (!tr) { box.innerHTML = '<p>Online races aren\'t set up on this copy of the game.</p>'; return; }
    if (!store.get(MY)?.name) { const n = await profileName(); if (n) { me.name = cleanName(n); } }
    if (stale(f) || !$('#lb-online')) return;
    box.innerHTML = `<div id="lb-me">${meEditor(me)}</div>
      <div class="btn-row mp-ways"><button class="btn go" data-go="quick">Quick join</button><button class="btn" data-go="browse">Find a race</button><button class="btn" data-go="host">Host a race</button></div>
      <p class="muted mp-small">Quick join puts you in the fullest open race, or starts one others can find.</p>
      <div class="mp-join"><label class="label" for="lb-code">Or join with a code</label><div class="mp-join-row"><input type="text" id="lb-code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD"><button class="btn" data-go="join">Join</button></div></div>`;
    if (opts.join) joinRace(app, me, opts.join);
  });
}
// an invite link (?join=CODE) opens straight into that lobby
export function joinFromLink(app) {
  let code = null;
  try {
    const u = new URL(location.href);
    code = cleanCode(u.searchParams.get('join'));
    if (u.searchParams.has('join')) { u.searchParams.delete('join'); history.replaceState(null, '', u.href); }
  } catch { return false; }
  if (!code) return false;
  multiEntry(app, '', { join: code });
  return true;
}
export function inviteLink(code) {
  try { const u = new URL(location.href); u.hash = ''; u.searchParams.set('join', code); return u.href; } catch { return ''; }
}

// your name, kit, level and strength, as a block that re-renders on its own
function meEditor(me, locked = false) {
  return `<div class="mp-me${locked ? ' locked' : ''}">
    <div><label class="label" for="lb-name">Your name</label><input type="text" id="lb-name" value="${esc(me.name)}" maxlength="24" autocomplete="off"${locked ? ' disabled' : ''}></div>
    <div><span class="label">Kit</span><div class="kits">${KITS.map((k) => `<button class="kit ${me.kit === k.k ? 'on' : ''}" data-kit="${k.k}" title="${k.label}" aria-label="${k.label} kit" style="--k1:${k.colors[0]};--k2:${k.colors[1]}"${locked ? ' disabled' : ''}></button>`).join('')}</div></div>
    <div><span class="label">Level</span><div class="seg">${LEVELS.map((l) => `<button data-lvl="${l.k}" class="${me.level === l.k ? 'on' : ''}"${locked ? ' disabled' : ''}>${l.label}</button>`).join('')}</div></div>
    <div><span class="label">Strength</span><div class="chips">${Object.entries(STRENGTHS).map(([k, t]) => `<button class="chip ${me.str === k ? 'on' : ''}" data-str="${k}" title="${esc(t.sub)}"${locked ? ' disabled' : ''}>${t.label}</button>`).join('')}</div></div>
  </div>`;
}
function meClick(me, b) {
  if (b.dataset.kit) me.kit = b.dataset.kit;
  else if (b.dataset.lvl) me.level = b.dataset.lvl;
  else if (b.dataset.str) me.str = b.dataset.str;
  else return false;
  readName(me);
  return true;
}
function readName(me) { const i = $('#lb-name'); if (i) me.name = cleanName(i.value, me.name); }

// --- connecting ---------------------------------------------------------------------------
// a page that says what it's waiting for, with a way out
function connecting(app, text, onCancel) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="cancel">← Cancel</button></div><h2>Race friends</h2></div></div>
    <div class="page"><div class="page-in mp-lobby"><p class="mp-wait-line"><span class="mp-spin"></span>${esc(text)}</p></div></div>`, 'mp-connecting');
  const page = $('#scr-page');
  page.onchange = page.oninput = page.onkeydown = null;
  page.onclick = (e) => { if (e.target.closest('[data-o=cancel]')) { newFlow(); onCancel(); } };
}
const defaultSetup = () => ({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 1 });
// a closed tab says goodbye, so the others know at once
function watchLeave(S) {
  if (S.watched) return;
  S.watched = true;
  const bye = () => closeSession(S);
  window.addEventListener('pagehide', bye);
  S.on('closed', () => window.removeEventListener('pagehide', bye));
}
function closeSession(S) { const L = S.live(); for (let s = S; s; s = s.successor) stopListing(s); L.close(); S.emit('closed'); L.emit('closed'); }
// listeners for the page being shown; dropped when the page changes
function pageOn(S, ev, fn) { (S.pageOffs ||= []).push(S.on(ev, fn)); }
function clearPage(S) { for (const f of S.pageOffs || []) f(); S.pageOffs = []; }
// a host listed in the open races, for as long as the race is public
async function syncListing(S) {
  if (!S.isHost || S.closed || !S.lobby.pub) return stopListing(S);
  if (S.pubr || S.pubOpening) return;
  S.pubOpening = true;
  try {
    const tr = await pickTransport();
    const chan = tr && await openRoom(tr, DIR_CODE);
    if (!chan) return;
    if (S.closed || !S.lobby.pub) { chan.leave(); return; }
    S.pubr = new Publisher(chan, () => (S.closed ? null : S.listing()));
  } catch (e) { console.warn('listing', e); } finally { S.pubOpening = false; }
}
function stopListing(S) { S.pubr?.stop(); S.pubr = null; }
// the session to show now (it may have changed sides: taken the lobby over, or handed it on)
function goLobby(app, S, note = '') {
  clearPage(S);
  const L = S.live();
  if (L !== S) {
    clearPage(L); for (let s = S; s && s !== L; s = s.successor) stopListing(s); // a listing belongs to the host it was made for
    // it changed sides while another screen was up (a race): say so once
    if (!note && !L.told) note = L.isHost ? 'The host left. You\'re the host now: the race is yours to start.' : 'Another player has this lobby now, so you\'re in it as a guest.';
    L.told = true;
  }
  watchLeave(L);
  if (L.closed) return multiEntry(app, note);
  return L.isHost ? hostLobby(app, L, note) : guestLobby(app, L, note);
}

// try a few codes: one already in use (someone is hosting it) is passed over
const PROBE_MS = 1500;
function busy(chan) { return new Promise((res) => { chan.on('lobby', (d) => { if (d && d.v === PROTO) res(true); }); setTimeout(() => res(false), PROBE_MS); }); }
async function hostRace(app, me, { pub = false } = {}) {
  saveMe(me);
  const f = newFlow();
  connecting(app, 'Setting up your race…', () => multiEntry(app));
  const tr = await pickTransport();
  if (stale(f)) return;
  if (!tr) return multiEntry(app, 'Online races aren\'t set up on this copy of the game.');
  let chan = null, code = null;
  for (let k = 0; k < 3 && !chan; k++) {
    code = makeCode();
    try { chan = await openRoom(tr, code); } catch (e) { console.warn(e); break; }
    if (stale(f)) { chan.leave(); return; }
    if (await busy(chan)) { chan.leave(); chan = null; }
    if (stale(f)) { chan?.leave(); return; }
  }
  if (!chan) return multiEntry(app, 'Couldn\'t connect. Try again in a moment.');
  const saved = store.get(MY, {});
  const S = new HostSession(chan, { pid: makePid(), code, me, kits: KIT_KEYS, ok: CHECKS, setup: saved.setup || defaultSetup(), pub, lobby: { name: saved.lname || '' } });
  if (!S.lobby.setup) S.setSetup(defaultSetup());
  goLobby(app, S);
}
async function joinRace(app, me, code, { quick = null } = {}) {
  saveMe(me);
  const f = newFlow();
  connecting(app, `Joining race ${code}…`, () => multiEntry(app));
  const tr = await pickTransport();
  if (stale(f)) return;
  if (!tr) return multiEntry(app, 'Online races aren\'t set up on this copy of the game.');
  let chan; try { chan = await openRoom(tr, code); } catch (e) { console.warn(e); }
  if (stale(f)) { chan?.leave(); return; }
  if (!chan) return quick ? quickJoin(app, deps(app, me), quick) : multiEntry(app, 'Couldn\'t connect. Try again in a moment.');
  const S = new GuestSession(chan, { pid: makePid(), code, me, kits: KIT_KEYS, ok: CHECKS, handoff: true });
  S.quick = quick;
  goLobby(app, S);
}

// --- the lobby ------------------------------------------------------------------------------
const lvlLabel = (k) => LEVELS.find((l) => l.k === k)?.label || '';
// a dot for how each player's connection looks: a round trip in ms, or -1 for quiet
function pingDot(ms) {
  const [k, t] = ms == null ? ['', ''] : ms < 0 ? ['bad', 'Not heard from for a few seconds'] : ms < 250 ? ['good', `Good connection (${Math.round(ms / 10) * 10} ms)`] : ms < 600 ? ['ok', `Slow connection (${Math.round(ms / 50) * 50} ms)`] : ['bad', `Poor connection (${Math.round(ms / 100) * 100} ms)`];
  return k ? `<i class="ping ${k}" title="${t}" aria-label="${t}"></i>` : '<i class="ping"></i>';
}
function playersList(list, myPid, { kick = false, hostPing = null, arm = null } = {}) {
  const ready = list.filter((p) => p.ready).length;
  return `<ul class="mp-list">${list.map((p) => `<li class="${p.pid === myPid ? 'me' : ''}">${pingDot(p.host ? hostPing : p.ping)}<i class="kit-dot" style="--k1:${kitOf(p.kit).colors[0]};--k2:${kitOf(p.kit).colors[1]}"></i><span class="mp-lrow"><b>${esc(p.name)}</b><small>${esc(lvlLabel(p.level))}, ${esc(STRENGTHS[p.str]?.label || '')}</small></span><span class="mp-state ${p.host ? 'host' : p.ready ? 'ready' : ''}">${p.host ? 'Host' : p.ready ? 'Ready' : 'Not ready'}</span>${kick && !p.host ? `<button class="mp-kick${arm === p.pid ? ' arm' : ''}" data-kick="${esc(p.pid)}" title="Take ${esc(p.name)} out of the race" aria-label="Take ${esc(p.name)} out of the race">${arm === p.pid ? 'Out?' : '✕'}</button>` : ''}</li>`).join('')}</ul>
    <p class="muted mp-small">${list.length} of ${MAX_ONLINE} places taken, ${ready} ready. Runners in the same kit race as one team.</p>`;
}
const fieldLabel = (s) => onlineFields(DIVISIONS[s.div].tier, s.kind === 'track', courseById(s.place)).find((x) => x.k === s.field)?.label || '';
function setupFacts(s) {
  const c = courseById(s.place), D = DIVISIONS[s.div], trk = s.kind === 'track';
  return factsRow([[trk ? 'Stadium' : 'Course', c.name], ['Race', `${D.label}${trk ? `, ${eventName(s.ev)}` : ''}`], ['Field', fieldLabel(s)], ...(trk ? [] : [['Weather', s.weather === 'settled' ? 'Settled' : 'Could change']])]);
}
function codeBlock(S) {
  const link = inviteLink(S.code);
  return `<div class="mp-code"><span class="label">Room code</span><b class="lcd" id="lb-codeval">${esc(S.code)}</b><small>Friends join with this code from Race friends, or with the link.</small>
    ${link ? `<div class="mp-link"><input type="text" id="lb-link" value="${esc(link)}" readonly aria-label="Invite link"><button class="btn small" data-o="copy">Copy link</button></div>` : ''}</div>`;
}
function copyLink(app) {
  const i = $('#lb-link'); if (!i) return;
  const done = () => app.toast('Link copied.');
  const pick = () => { i.focus(); i.select(); try { if (document.execCommand('copy')) return done(); } catch { /* no copy here */ } app.toast('Copy the link from the box.'); };
  try { navigator.clipboard.writeText(i.value).then(done, pick); } catch { pick(); }
}
// the chat: a line at a time, in the lobby and while the results are up
function chatBlock(on) {
  return `<div class="mp-chat"><h3>Chat</h3><div class="mp-chat-log" id="lb-chat" aria-live="polite"></div>
    <div class="mp-chat-row"><input type="text" id="lb-say" maxlength="${CHAT_LEN}" autocomplete="off" placeholder="${on ? 'Say something' : 'Chat is off while a race is on'}"${on ? '' : ' disabled'} aria-label="Chat"><button class="btn" data-o="say"${on ? '' : ' disabled'}>Send</button></div></div>`;
}
function chatLines(log, myPid) {
  const el = $('#lb-chat'); if (!el) return;
  const key = log.map((c) => c.i).join(',');
  if (el.dataset.k === key) return;
  el.dataset.k = key;
  el.innerHTML = log.length ? log.map((c) => `<p class="${c.p === myPid ? 'me' : ''}"><b>${esc(c.nm)}</b> ${esc(c.t)}</p>`).join('') : '<p class="muted">Nothing said yet.</p>';
  el.scrollTop = el.scrollHeight;
}
function sendChat(app, S) {
  const i = $('#lb-say'); if (!i || !i.value.trim()) return;
  if (S.say(i.value)) i.value = '';
  else app.toast('One line at a time.');
}
// replace a block only when it has changed, so a button isn't swapped out under a tap
function setHtml(el, html) { if (el && el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } }

function hostLobby(app, S, note = '') {
  clearPage(S);
  syncListing(S);
  const me = { ...S.me };
  let arm = null, armT = null;
  const list = () => setHtml($('#lb-players'), playersList(S.list(), S.pid, { kick: S.lobby.ph !== 'race', arm }));
  const render = () => {
    const s = S.lobby.setup, trk = s.kind === 'track', tier = DIVISIONS[s.div].tier, c = courseById(s.place);
    const evs = trk ? eventsFor(tier, c) : [];
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-o="leave">← Leave</button></div>
        <h2>${esc(S.lobby.name || 'Your race')}</h2>${codeBlock(S)}
      </div></div>
      <div class="page"><div class="page-in mp-lobby">
        <p class="mp-note" id="lb-note"${note ? '' : ' hidden'}>${esc(note)}</p>
        <div class="grid2">
          <div><h3>The race</h3>
            <div class="mp-set">
              <div><div class="seg" data-s="kind"><button data-v="xc" class="${trk ? '' : 'on'}">Cross country</button><button data-v="track" class="${trk ? 'on' : ''}">Track</button></div></div>
              <div><label class="label" for="lb-place">${trk ? 'Stadium' : 'Course'}</label><select id="lb-place">${(trk ? TRACKS : COURSES).map((x) => `<option value="${x.id}" ${x.id === s.place ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
              <div><span class="label">Division</span><div class="seg" data-s="div">${Object.entries(DIVISIONS).map(([k, d]) => `<button data-v="${k}" class="${s.div === k ? 'on' : ''}">${esc(d.short)}</button>`).join('')}</div></div>
              ${trk ? `<div><span class="label">Event</span><div class="seg" data-s="ev">${evs.map((d) => `<button data-v="${d}" class="${s.ev === d ? 'on' : ''}">${evShort(d)}</button>`).join('')}</div></div>` : ''}
              <div><span class="label">Field</span><div class="seg" data-s="field">${onlineFields(tier, trk, c).map((f) => `<button data-v="${f.k}" class="${s.field === f.k ? 'on' : ''}">${esc(f.label)}</button>`).join('')}</div>
                ${s.field === 'people' ? `<p class="muted mp-small">No computer runners: just the people here.${trk ? '' : ' A kit needs five runners to score as a team.'}</p>` : ''}</div>
              ${trk ? '' : `<div><span class="label">Weather</span><div class="seg" data-s="weather"><button data-v="live" class="${s.weather !== 'settled' ? 'on' : ''}">Could change</button><button data-v="settled" class="${s.weather === 'settled' ? 'on' : ''}">Settled</button></div></div>`}
              <div><span class="label">Who can join</span><div class="seg" data-s="pub"><button data-v="0" class="${S.lobby.pub ? '' : 'on'}">With the code</button><button data-v="1" class="${S.lobby.pub ? 'on' : ''}">Anyone</button></div>
                <p class="muted mp-small">${S.lobby.pub ? 'Your race is in the list of open races.' : 'Only people with the code or the link can join.'}</p></div>
              <div><label class="label" for="lb-lname">Race name</label><input type="text" id="lb-lname" maxlength="24" autocomplete="off" value="${esc(S.lobby.name)}" placeholder="${esc(`${S.me.name}'s race`)}"></div>
            </div></div>
          <div><h3>Runners</h3><div id="lb-players"></div>
            <div id="lb-me">${meEditor(me)}</div></div>
        </div>
        ${chatBlock(S.lobby.ph !== 'race')}
        <div class="q-go"><button class="btn go" id="lb-start">${S.lobby.rid ? 'Race again' : 'Start the race'}</button><span id="lb-wait" class="muted"></span></div>
      </div></div>`, 'mp-host');
    list(); waitLine(); chatLines(S.chat, S.pid);
  };
  const waitLine = () => {
    const ok = S.allReady(), w = $('#lb-wait'), go = $('#lb-start'), n = S.list().length;
    if (go) go.disabled = !ok;
    if (w) w.textContent = ok ? (n > 1 ? 'Everyone is ready.' : 'Nobody else yet. You can start on your own, or wait.') : 'Waiting for everyone to be ready.';
  };
  const change = (k, v) => {
    if (k === 'pub') { S.setPublic(v === '1'); syncListing(S); return render(); }
    const s = { ...S.lobby.setup };
    if (k === 'kind') { s.kind = v; s.place = v === 'track' ? 'hayward' : 'vcp'; }
    else if (k === 'ev') s.ev = +v;
    else s[k] = v;
    if (s.kind === 'track') { const evs = eventsFor(DIVISIONS[s.div].tier, courseById(s.place)); if (!evs.includes(s.ev)) s.ev = evs.includes(1609) ? 1609 : evs[Math.min(1, evs.length - 1)]; } else s.ev = 0;
    S.setSetup(s);
    store.set(MY, { ...store.get(MY, {}), setup: S.lobby.setup });
    render();
  };
  render();
  pageOn(S, 'players', () => { list(); waitLine(); });
  pageOn(S, 'tick', () => list()); // the connection dots
  pageOn(S, 'chat', (log) => chatLines(log, S.pid));
  pageOn(S, 'yield', () => goLobby(app, S, 'Another player has this lobby now, so you\'re in it as a guest.'));
  const page = $('#scr-page');
  page.onchange = (e) => { if (e.target.id === 'lb-place') change('place', e.target.value); };
  page.onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'lb-say') sendChat(app, S); };
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.o === 'leave') { clearPage(S); closeSession(S); return multiEntry(app); }
    if (b.dataset.o === 'copy') return copyLink(app);
    if (b.dataset.o === 'say') return sendChat(app, S);
    if (b.dataset.kick) {
      const pid = b.dataset.kick;
      if (arm !== pid) { arm = pid; clearTimeout(armT); armT = setTimeout(() => { arm = null; list(); }, 3000); return list(); }
      const who = S.list().find((p) => p.pid === pid)?.name;
      arm = null; clearTimeout(armT);
      if (S.kick(pid)) app.toast(`${who || 'They'} ${who ? 'is' : 'are'} out of the race.`);
      return list();
    }
    const g = b.closest('[data-s]');
    if (g && b.dataset.v) return change(g.dataset.s, b.dataset.v);
    if (meClick(me, b)) { saveMe(me); S.setMe(me); $('#lb-me').innerHTML = meEditor(me); return; }
    if (b.id === 'lb-start' && S.allReady()) { readName(me); S.setMe(me); startHost(app, S); }
  };
  page.oninput = (e) => {
    if (e.target.id === 'lb-name') { readName(me); clearTimeout(S.nameT); S.nameT = setTimeout(() => { saveMe(me); S.setMe(me); }, 400); }
    if (e.target.id === 'lb-lname') { clearTimeout(S.lnameT); S.lnameT = setTimeout(() => { S.setName(e.target.value); store.set(MY, { ...store.get(MY, {}), lname: S.lobby.name }); const h = $('.band h2'); if (h) h.textContent = S.lobby.name || 'Your race'; }, 400); }
  };
}
function startHost(app, S) {
  clearPage(S);
  // build the race before anyone is told, so the check goes out with the start
  const info = S.start((Math.random() * 2 ** 31) | 0, { later: true });
  const race = buildMpRace(info.setup, info.players);
  race.online = true;
  S.lobby.ck = raceCheck(race); S.broadcast();
  const leave = () => { closeSession(S); multiEntry(app); };
  runRace(app, { race, mode: 'player', multi: netHooks(race, S, { host: true, onLeave: leave }), onDone: () => { S.live().reopen?.(); goLobby(app, S); }, continueLabel: 'Back to the lobby', onQuit: leave });
}

function guestLobby(app, S, note = '') {
  clearPage(S);
  const me = { ...S.me, ready: false };
  S.setMe(me);
  const inRace = (L) => L.pl.some((p) => p.pid === S.pid);
  const hostPing = () => (S.now() - S.hostSeen > QUIET_MS ? -1 : 0);
  const render = () => {
    const L = S.lobby;
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-o="leave">← Leave</button></div>
        <h2>${L ? esc(L.name || 'In the lobby') : 'Joining'}</h2>${codeBlock(S)}
      </div></div>
      <div class="page"><div class="page-in mp-lobby">
        <p class="mp-note" id="lb-note"${note ? '' : ' hidden'}>${esc(note)}</p>
        ${L ? `<div class="grid2">
          <div><h3>The race</h3><div id="lb-setup">${setupFacts(L.setup)}</div><p class="muted" id="lb-phase">${phaseLine(L)}</p><div id="lb-watch">${watchBtn(L)}</div></div>
          <div><h3>Runners</h3><div id="lb-players"></div><div id="lb-me">${meEditor(me, me.ready)}</div></div>
        </div>
        ${chatBlock(L.ph !== 'race')}
        <div class="q-go"><button class="btn go ${me.ready ? 'on' : ''}" id="lb-ready">${me.ready ? 'Ready. Tap to change something' : L.rid ? 'Ready for another' : 'I\'m ready'}</button></div>` : `<p class="mp-wait-line"><span class="mp-spin"></span>Looking for race <b>${esc(S.code)}</b>…</p>`}
      </div></div>`, 'mp-guest');
    if (L) { list(L); chatLines(L.chat, S.pid); }
  };
  const list = (L) => setHtml($('#lb-players'), playersList(L.pl, S.pid, { hostPing: hostPing() }));
  const watchBtn = (L) => (L.ph === 'race' && !inRace(L) ? '<button class="btn" data-o="watch">Watch the race</button>' : '');
  const phaseLine = (L) => (L.ph === 'race' && !inRace(L) ? 'A race is on. You\'re in the next one.' : L.ph === 'done' ? 'The host is looking at the results.' : inRace(L) ? 'The host starts the race when everyone is ready.' : 'Joining…');
  const setNote = (t) => { const n = $('#lb-note'); if (n) { n.textContent = t; n.hidden = !t; } note = t; };
  const out = (msg, retry = false) => {
    clearPage(S); closeSession(S);
    if (retry && S.quick && S.quick.length < 3) return quickJoin(app, deps(app, myself()), S.quick);
    multiEntry(app, msg);
  };
  const goneLine = (why) => (why === 'offline' ? 'Lost the connection to that race.' : 'The host has left, so that race is off.');
  if (S.saidKicked) return out('The host took you out of that race.');
  if (S.saidGone) return out(goneLine(S.saidGone));
  render();
  let chatOn = S.lobby ? S.lobby.ph !== 'race' : null;
  pageOn(S, 'lobby', (L) => {
    if (L.ph === 'race' && L.rid !== S.lastRid && inRace(L)) return startGuest(app, S, L);
    if (!$('#lb-players')) return render();
    list(L);
    setHtml($('#lb-setup'), setupFacts(L.setup));
    $('#lb-phase').textContent = phaseLine(L);
    setHtml($('#lb-watch'), watchBtn(L));
    const h = $('.band h2'); if (h) h.textContent = L.name || 'In the lobby';
    if (chatOn !== (L.ph !== 'race')) { chatOn = L.ph !== 'race'; const c = $('.mp-chat'); if (c) c.outerHTML = chatBlock(chatOn); }
    chatLines(L.chat, S.pid);
  });
  pageOn(S, 'handoff', ({ name }) => setNote(`${name} has left. The next player is taking the race over.`));
  pageOn(S, 'newHost', (pid) => { const h = S.lobby?.pl.find((p) => p.pid === pid); setNote(`${h ? h.name : 'Someone else'} is the host now.`); });
  pageOn(S, 'host', () => goLobby(app, S, 'The host left. You\'re the host now: the race is yours to start.'));
  pageOn(S, 'hostGone', (why) => out(goneLine(why)));
  pageOn(S, 'noHost', () => out(`Nobody is hosting a race with the code ${S.code}.`, true));
  pageOn(S, 'full', () => out('That race is full.', true));
  pageOn(S, 'kicked', () => out('The host took you out of that race.'));
  const page = $('#scr-page');
  page.onchange = null;
  page.onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'lb-say') sendChat(app, S); };
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.o === 'leave') return out('');
    if (b.dataset.o === 'copy') return copyLink(app);
    if (b.dataset.o === 'say') return sendChat(app, S);
    if (b.dataset.o === 'watch' && S.lobby) return watchRace(app, S, S.lobby);
    if (!me.ready && meClick(me, b)) { saveMe(me); S.setMe(me); $('#lb-me').innerHTML = meEditor(me); return; }
    if (b.id === 'lb-ready') { readName(me); me.ready = !me.ready; saveMe(me); S.setMe(me); render(); }
  };
  page.oninput = (e) => { if (e.target.id === 'lb-name') { readName(me); clearTimeout(S.nameT); S.nameT = setTimeout(() => { saveMe(me); S.setMe(me); }, 400); } };
}
function startGuest(app, S, L) {
  clearPage(S);
  S.lastRid = L.rid;
  S.setMe({ ready: false }); // after this race, everyone readies up again
  const race = buildMpRace(L.setup, L.pl);
  race.online = true;
  const leave = () => { closeSession(S); multiEntry(app); };
  if (L.ck && raceCheck(race) !== L.ck) { closeSession(S); return multiEntry(app, 'That race came out differently here than on the host\'s screen. You may be on different versions of the game: reload the page and try again.'); }
  runRace(app, { race, mode: 'player', multi: netHooks(race, S, { host: false, onLeave: leave, onLobby: () => goLobby(app, S) }), onDone: () => goLobby(app, S), continueLabel: 'Back to the lobby', onQuit: leave });
}
// someone who came in while a race is on can watch it (they race in the next one)
function watchRace(app, S, L) {
  const race = buildMpRace(L.setup, L.pl);
  if (L.ck && raceCheck(race) !== L.ck) { app.toast('That race came out differently here, so it can\'t be shown.'); return; }
  clearPage(S);
  race.online = true;
  const back = () => goLobby(app, S);
  runRace(app, { race, mode: 'watch', multi: netHooks(race, S, { host: false, onLeave: back, onLobby: back }), onDone: back, continueLabel: 'Back to the lobby', onQuit: back });
}
