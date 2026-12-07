// "Race friends": the way in to multiplayer. One screen (the quick race with more players) or
// online: host a race and share its code, or join one with a code.

import { $, $$, esc, store } from '../util.js';
import { COURSES, TRACKS, DIVISIONS, courseById, eventName } from '../data/courses.js';
import { evShort } from '../data/events.js';
import { KITS, KIT_KEYS, kitOf } from '../game/multi.js';
import { makeCode, makePid, cleanCode, cleanName, MAX_ONLINE } from '../net/protocol.js';
import { HostSession, GuestSession } from '../net/session.js';
import { pickTransport, profileName } from '../net/transport.js';
import { buildMpRace, raceCheck, CHECKS, eventsFor } from './quickMulti.js';
import { STRENGTHS, LEVELS, fieldsFor, quickRace } from './quick.js';
import { runRace } from './raceScreen.js';
import { netHooks } from './multi.js';
import { factsRow } from './facts.js';
import { sharedEntry } from './mpCareer.js';
import { hasShared } from '../game/mpCareer.js';
import { leagueEntry } from './league.js';
import { loadProfiles, activeProfile } from '../game/profiles.js';
import { publicId } from './profile.js';

const MY = 'harrier.mp';
function myself() {
  const s = store.get(MY, {}), q = store.get('harrier.quick', {}), pf = activeProfile(loadProfiles());
  return { name: cleanName(s.name || pf.name || q.name || 'Jordan Reyes'), kit: KIT_KEYS.includes(s.kit) ? s.kit : pf.kit, level: LEVELS.some((l) => l.k === s.level) ? s.level : 'star', str: STRENGTHS[s.str] ? s.str : 'allround', ready: false, prof: publicId(pf) };
}
const saveMe = (me) => store.set(MY, { ...store.get(MY, {}), name: me.name, kit: me.kit, level: me.level, str: me.str }); // keeps the host's last setup

// --- the way in -------------------------------------------------------------------------
export function multiEntry(app, note = '') {
  const me = myself();
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
      <h2>Race friends</h2>
      <p class="lead">On one screen, or online with a code.</p>
    </div></div>
    <div class="page"><div class="page-in mp-entry">
      ${note ? `<p class="mp-note">${esc(note)}</p>` : ''}
      <div class="grid2">
        <div><h3>One screen</h3>
          <p>Two to four of you on one screen. Two can share a keyboard. Three or four need a controller each. On a phone or tablet, two can play with it held sideways, one at each side.</p>
          <div class="btn-row"><button class="btn go" data-go="local">Set up a race</button></div></div>
        <div><h3>Online</h3><div id="lb-online"><p class="muted">Checking for a connection…</p></div></div>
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
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.go === 'shared') return sharedEntry(app);
    if (b.dataset.go === 'league') return leagueEntry(app);
    if (b.dataset.go === 'team') return import('./teamCareer.js').then((m) => m.teamEntry(app));
    if (b.dataset.go === 'local') { const q = store.get('harrier.quick', {}); q.players = Math.max(2, q.players || 1); q.role = 'race'; store.set('harrier.quick', q); return quickRace(app); }
    if (meClick(me, b)) { saveMe(me); $('#lb-me').innerHTML = meEditor(me); return; }
    if (b.dataset.go === 'host') { readName(me); hostRace(app, me); }
    if (b.dataset.go === 'join') { readName(me); const code = cleanCode($('#lb-code')?.value); if (!code) { app.toast('A code is four letters or numbers.'); return; } joinRace(app, me, code); }
  };
  page.onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'lb-code') $('[data-go=join]', page)?.click(); };
  pickTransport().then(async (tr) => {
    const box = $('#lb-online'); if (!box) return;
    if (!tr) { box.innerHTML = '<p>Online races aren\'t set up on this copy of the game.</p>'; return; }
    if (!store.get(MY)?.name) { const n = await profileName(); if (n) { me.name = cleanName(n); } }
    box.innerHTML = `<div id="lb-me">${meEditor(me)}</div>
      <div class="btn-row" style="margin-top:16px"><button class="btn go" data-go="host">Host a race</button></div>
      <div class="mp-join"><label class="label" for="lb-code">Or join with a code</label><div class="mp-join-row"><input type="text" id="lb-code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD"><button class="btn" data-go="join">Join</button></div></div>`;
  });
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
const defaultSetup = () => ({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 1 });
// a closed tab says goodbye, so the others know at once
function watchLeave(S) { const bye = () => S.close(); window.addEventListener('pagehide', bye); S.on('closed', () => window.removeEventListener('pagehide', bye)); }
function closeSession(S) { S.close(); S.emit('closed'); }
// listeners for the page being shown; dropped when the page changes
function pageOn(S, ev, fn) { (S.pageOffs ||= []).push(S.on(ev, fn)); }
function clearPage(S) { for (const f of S.pageOffs || []) f(); S.pageOffs = []; }

async function hostRace(app, me) {
  saveMe(me);
  const tr = await pickTransport(); if (!tr) return;
  const code = makeCode();
  let chan; try { chan = await tr.open(code); } catch (e) { console.warn(e); app.toast('Couldn\'t connect. Try again in a moment.'); return; }
  const saved = store.get(MY, {}).setup;
  const S = new HostSession(chan, { pid: makePid(), code, me, kits: KIT_KEYS, ok: CHECKS, setup: saved || defaultSetup() });
  if (!S.lobby.setup) S.setSetup(defaultSetup());
  watchLeave(S);
  hostLobby(app, S);
}
async function joinRace(app, me, code) {
  saveMe(me);
  const tr = await pickTransport(); if (!tr) return;
  let chan; try { chan = await tr.open(code); } catch (e) { console.warn(e); app.toast('Couldn\'t connect. Try again in a moment.'); return; }
  const S = new GuestSession(chan, { pid: makePid(), code, me, kits: KIT_KEYS, ok: CHECKS });
  watchLeave(S);
  guestLobby(app, S);
}

// --- the lobby ------------------------------------------------------------------------------
const lvlLabel = (k) => LEVELS.find((l) => l.k === k)?.label || '';
function playersList(list, myPid) {
  return `<ul class="mp-list">${list.map((p) => `<li class="${p.pid === myPid ? 'me' : ''}"><i class="kit-dot" style="--k1:${kitOf(p.kit).colors[0]};--k2:${kitOf(p.kit).colors[1]}"></i><b>${esc(p.name)}</b><small>${esc(lvlLabel(p.level))}, ${esc(STRENGTHS[p.str]?.label || '')}</small><span class="mp-state ${p.host ? 'host' : p.ready ? 'ready' : ''}">${p.host ? 'Host' : p.ready ? 'Ready' : 'Not ready'}</span></li>`).join('')}</ul>
    <p class="muted" style="font-size:14px">${list.length} of ${MAX_ONLINE}. Same kit, same team.</p>`;
}
function setupFacts(s) {
  const c = courseById(s.place), D = DIVISIONS[s.div], trk = s.kind === 'track';
  const f = fieldsFor(D.tier, trk, c).find((x) => x.k === s.field);
  return factsRow([[trk ? 'Stadium' : 'Course', c.name], ['Race', `${D.label}${trk ? `, ${eventName(s.ev)}` : ''}`], ['Field', f?.label || ''], ...(trk ? [] : [['Weather', s.weather === 'settled' ? 'Settled' : 'Could change']])]);
}
function codeBlock(S) {
  return `<div class="mp-code"><span class="label">Room code</span><b class="lcd" id="lb-codeval">${esc(S.code)}</b><small>Friends join with this code from Race friends.</small></div>`;
}

function hostLobby(app, S) {
  clearPage(S);
  const me = { ...S.me };
  const render = () => {
    const s = S.lobby.setup, trk = s.kind === 'track', tier = DIVISIONS[s.div].tier, c = courseById(s.place);
    const evs = trk ? eventsFor(tier, c) : [];
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-o="leave">← Leave</button></div>
        <h2>Your race</h2>${codeBlock(S)}
      </div></div>
      <div class="page"><div class="page-in mp-lobby">
        <div class="grid2">
          <div><h3>The race</h3>
            <div class="mp-set">
              <div><div class="seg" data-s="kind"><button data-v="xc" class="${trk ? '' : 'on'}">Cross country</button><button data-v="track" class="${trk ? 'on' : ''}">Track</button></div></div>
              <div><label class="label" for="lb-place">${trk ? 'Stadium' : 'Course'}</label><select id="lb-place">${(trk ? TRACKS : COURSES).map((x) => `<option value="${x.id}" ${x.id === s.place ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
              <div><span class="label">Division</span><div class="seg" data-s="div">${Object.entries(DIVISIONS).map(([k, d]) => `<button data-v="${k}" class="${s.div === k ? 'on' : ''}">${esc(d.short)}</button>`).join('')}</div></div>
              ${trk ? `<div><span class="label">Event</span><div class="seg" data-s="ev">${evs.map((d) => `<button data-v="${d}" class="${s.ev === d ? 'on' : ''}">${evShort(d)}</button>`).join('')}</div></div>` : ''}
              <div><span class="label">Field</span><div class="seg" data-s="field">${fieldsFor(tier, trk, c).map((f) => `<button data-v="${f.k}" class="${s.field === f.k ? 'on' : ''}">${esc(f.label)}</button>`).join('')}</div></div>
              ${trk ? '' : `<div><span class="label">Weather</span><div class="seg" data-s="weather"><button data-v="live" class="${s.weather !== 'settled' ? 'on' : ''}">Could change</button><button data-v="settled" class="${s.weather === 'settled' ? 'on' : ''}">Settled</button></div></div>`}
            </div></div>
          <div><h3>Runners</h3><div id="lb-players">${playersList(S.list(), S.pid)}</div>
            <div id="lb-me">${meEditor(me)}</div></div>
        </div>
        <div class="q-go"><button class="btn go" id="lb-start">Start the race</button><span id="lb-wait" class="muted"></span></div>
      </div></div>`, 'mp-host');
    waitLine();
  };
  const waitLine = () => {
    const ok = S.allReady(), w = $('#lb-wait'), go = $('#lb-start');
    if (go) go.disabled = !ok;
    if (w) w.textContent = ok ? (S.list().length > 1 ? 'Everyone is ready.' : 'Nobody else yet. You can start on your own, or wait.') : 'Waiting for everyone to be ready.';
  };
  const change = (k, v) => {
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
  pageOn(S, 'players', (list) => { const el = $('#lb-players'); if (el) el.innerHTML = playersList(list, S.pid); waitLine(); });
  const page = $('#scr-page');
  page.onchange = (e) => { if (e.target.id === 'lb-place') change('place', e.target.value); };
  page.onkeydown = null;
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.o === 'leave') { clearPage(S); closeSession(S); return multiEntry(app); }
    const g = b.closest('[data-s]');
    if (g && b.dataset.v) return change(g.dataset.s, b.dataset.v);
    if (meClick(me, b)) { saveMe(me); S.setMe(me); $('#lb-me').innerHTML = meEditor(me); return; }
    if (b.id === 'lb-start' && S.allReady()) { readName(me); S.setMe(me); startHost(app, S); }
  };
  page.oninput = (e) => { if (e.target.id === 'lb-name') { readName(me); clearTimeout(S.nameT); S.nameT = setTimeout(() => { saveMe(me); S.setMe(me); }, 400); } };
}
function startHost(app, S) {
  clearPage(S);
  const info = S.start((Math.random() * 2 ** 31) | 0);
  const race = buildMpRace(info.setup, info.players);
  race.online = true;
  S.lobby.ck = raceCheck(race); S.broadcast();
  const leave = () => { closeSession(S); multiEntry(app); };
  runRace(app, { race, mode: 'player', multi: netHooks(race, S, { host: true, onLeave: leave }), onDone: () => { S.reopen(); hostLobby(app, S); }, continueLabel: 'Back to the lobby', onQuit: leave });
}

function guestLobby(app, S) {
  clearPage(S);
  const me = { ...S.me, ready: false };
  S.setMe(me);
  const render = () => {
    const L = S.lobby;
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-o="leave">← Leave</button></div>
        <h2>${L ? 'In the lobby' : 'Joining'}</h2>${codeBlock(S)}
      </div></div>
      <div class="page"><div class="page-in mp-lobby">
        ${L ? `<div class="grid2">
          <div><h3>The race</h3><div id="lb-setup">${setupFacts(L.setup)}</div><p class="muted" id="lb-phase">${phaseLine(L)}</p></div>
          <div><h3>Runners</h3><div id="lb-players">${playersList(L.pl, S.pid)}</div><div id="lb-me">${meEditor(me, me.ready)}</div></div>
        </div>
        <div class="q-go"><button class="btn go ${me.ready ? 'on' : ''}" id="lb-ready">${me.ready ? 'Ready. Tap to change something' : 'I\'m ready'}</button></div>` : `<p>Looking for race <b>${esc(S.code)}</b>…</p>`}
      </div></div>`, 'mp-guest');
  };
  const phaseLine = (L) => (L.ph === 'race' && !L.pl.some((p) => p.pid === S.pid) ? 'A race is on. You\'re in the next one.' : L.ph === 'done' ? 'The host is looking at the results.' : L.pl.some((p) => p.pid === S.pid) ? 'The host starts the race when everyone is ready.' : 'Joining…');
  const out = (msg) => { clearPage(S); closeSession(S); multiEntry(app, msg); };
  if (S.saidGone) return out('The host has left, so that race is off.');
  render();
  pageOn(S, 'lobby', (L) => {
    if (L.ph === 'race' && L.rid !== S.lastRid && L.pl.some((p) => p.pid === S.pid)) return startGuest(app, S, L);
    if (!$('#lb-players')) return render();
    $('#lb-players').innerHTML = playersList(L.pl, S.pid);
    $('#lb-setup').innerHTML = setupFacts(L.setup);
    $('#lb-phase').textContent = phaseLine(L);
  });
  pageOn(S, 'hostGone', () => out('The host has left, so that race is off.'));
  pageOn(S, 'noHost', () => out(`Nobody is hosting a race with the code ${S.code}.`));
  pageOn(S, 'full', () => out('That race is full.'));
  const page = $('#scr-page');
  page.onchange = null; page.onkeydown = null;
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.o === 'leave') return out('');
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
  runRace(app, { race, mode: 'player', multi: netHooks(race, S, { host: false, onLeave: leave }), onDone: () => guestLobby(app, S), continueLabel: 'Back to the lobby', onQuit: leave });
}
