// Team careers on screen (js/game/teamCareer.js): making a team, joining one with a code or a
// link, the team page, setting your week, and race day: racing a meet live with whoever is on
// (the online race from Race friends, js/ui/multi.js netHooks), or simulating it.
//
// Rooms: 'T<code>' (presence only: who is on, where they are, who is hosting a race) and a race
// room per meet and division with the online race's topics plus 'field' (the race's inputs).

import { $, esc, ordinal, fmtTime } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import { courseById, DIVISIONS } from '../data/courses.js';
import { REGIONS } from '../game/schedule.js';
import { programById } from '../game/programs.js';
import * as K from '../game/career.js';
import * as TC from '../game/teamCareer.js';
import * as P from '../game/profiles.js';
import { KIT_KEYS, tagColor, kitOf } from '../game/multi.js';
import { recordRace, setBookCareer } from '../game/records.js';
import { eventName } from '../game/track.js';
import { relayShort, isRelayKey } from '../game/careerRelay.js';
import { backend, whoAmI, names } from '../net/account.js';
import * as TS from '../net/teamStore.js';
import { pickTransport } from '../net/transport.js';
import { HostSession, GuestSession } from '../net/session.js';
import { makePid } from '../net/protocol.js';
import { CHECKS, raceCheck } from './quickMulti.js';
import { netHooks } from './multi.js';
import { runRace, autoRest } from './raceScreen.js';
import { showResults } from './results.js';
import { hub, setTeamRoute } from './career.js';
import * as TR from './training.js';
import { profilePage } from './profile.js';

const LEVEL = { hs: 'High school', college: 'College', pro: 'Pro' };
const nameCache = {};
const shown = new Set(); // meets shown on this device (their records are already kept)
const busy = new WeakMap(); // a sync in progress, per team
let view = { kind: null, code: null }, poll = null, room = null, netKind = null;
// a team race's sessions: any place the team races (a track meet's venue too)
const OK = { ...CHECKS, course: (p) => CHECKS.course(p) || CHECKS.track(p) };
const evName = (ev) => (ev == null ? '' : isRelayKey(ev) ? relayShort(ev) : eventName(ev));
const needKey = (need) => TC.sheetKey(need.g, need.div, need.ev);
const needTitle = (need) => (need.ev != null ? `${need.meet.name}, ${evName(need.ev)}` : need.meet.name);
const roomOf = (T, need) => ('TR' + T.code + need.g + need.div + (need.ev ?? '')).replace(/[^A-Za-z0-9_-]/g, '');
// A meet recorded from the team's sheets: into this phone's records book and the runner's profile
// stats, whoever ran it (the same race on every member's phone, counted once).
function keepRace(T, key, race) {
  if (!race || shown.has(key)) return;
  race._uid = ('tc' + T.code + key).replace(/[^A-Za-z0-9]/g, '');
  try { recordRace(race, { mode: 'career', myTeam: race.teamMeet?.teamId, career: T.c }); } catch (e) { console.warn('records', e); }
  for (const r of race.runners) {
    if (r.ath.id === 'me') { r.isPlayer = true; r.prof = profOf(T.c); }
    else if (r.isPlayer) { const u = r.ath.tm; if (u && netKind) r.prof = friendProf(netKind, u); else r.isPlayer = false; }
  }
  try { if (P.noteRace(race, { mode: 'career' }).length) import('./profile.js').then((m) => m.autoSync()); } catch (e) { console.warn('profiles', e); }
}

// --- talking to the backend ---------------------------------------------------------------------------
async function sync(T) {
  if (busy.has(T)) return busy.get(T);
  const p = (async () => {
    try {
      const me = await whoAmI();
      if (!me || me.uid !== T.uid) return false;
      if (T.dirty) { await TS.putRow(T.code, TC.trimRow(T.row)); T.dirty = false; }
      const got = await TS.getTeam(T.code);
      const rows = {};
      for (const [u, r] of Object.entries(got.rows || {})) { if (u === T.uid) continue; const x = TC.okUid(u) && TC.cleanRow(r, T.code); if (x) rows[u] = x; }
      if (got.owner && TC.okUid(got.owner)) T.owner = got.owner;
      T.rows = rows; T.at = Date.now();
      T.def = TC.defOf(T);
      TC.saveTeams();
      return true;
    } catch (e) { console.warn('team sync', e); return false; } finally { busy.delete(T); }
  })();
  busy.set(T, p);
  return p;
}
async function namesFor(ids) {
  const want = ids.filter((id) => !(id in nameCache));
  if (want.length) Object.assign(nameCache, await names(want).catch(() => ({})));
  for (const id of want) if (!(id in nameCache)) nameCache[id] = '';
  return nameCache;
}
const sig = (T) => JSON.stringify([Object.entries(T.rows).map(([u, r]) => [u, Object.keys(r.set).length, Object.keys(r.sheets).length, r.ath?.g, r.left]), T.def.go, T.def.college]);

// --- presence in the team's room ----------------------------------------------------------------------
async function watchRoom(T, patch = {}) {
  if (room?.code === T.code) { setPresence(patch); return; }
  leaveRoom();
  const me = { pid: makePid(), uid: T.uid, n: fullName(T.c.ath), g: TC.careerStep(T.c), div: TC.divOf(T.c.tier, T.c.sex), host: null, ...patch };
  const r = room = { code: T.code, ch: null, peers: [], me, onChange: null };
  const tr = await pickTransport(); if (!tr || room !== r) return;
  try {
    const ch = await tr.open('T' + T.code);
    if (room !== r) { ch.leave(); return; }
    ch.onPeers((list) => {
      r.peers = list.filter((p) => p && p.pid !== me.pid && TC.okUid(p.uid) && p.uid !== T.uid && T.rows[p.uid]).map((p) => ({ uid: p.uid, n: String(p.n || '').slice(0, 40), g: p.g | 0, div: typeof p.div === 'string' ? p.div : '', ev: Number.isInteger(p.ev) && p.ev > 0 && p.ev < 50000 ? p.ev : null, host: typeof p.host === 'string' && /^[A-Za-z0-9]{4,40}$/.test(p.host) ? p.host : null }));
      r.onChange?.();
    });
    ch.presence(me);
    r.ch = ch;
  } catch (e) { console.warn('team room', e); }
}
function setPresence(patch) { if (!room) return; Object.assign(room.me, patch); try { room.ch?.presence(room.me); } catch { /* gone */ } }
function leaveRoom() { try { room?.ch?.leave(); } catch { /* gone */ } room = null; }
const online = () => room?.peers || [];

// Keep the team page fresh while it is on screen: read the team again every 15 seconds.
function keepFresh(app, T) {
  clearInterval(poll);
  poll = setInterval(async () => {
    const here = () => view.code === T.code && (view.kind === 'live' || document.querySelector(`#scr-page.on .tc[data-code="${T.code}"]`));
    if (!here()) { clearInterval(poll); poll = null; if (view.kind !== 'live') leaveRoom(); return; }
    if (view.kind === 'live') return;
    const before = sig(T);
    await sync(T);
    if (here() && view.kind !== 'live' && sig(T) !== before) step(app, T);
  }, 15000);
}

// --- the way in ----------------------------------------------------------------------------------------
function page(app, title, body, { back, code = '', tag = 'Team career' } = {}) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="back">← Back</button><span class="tag">${esc(tag)}</span></div><h2>${esc(title)}</h2></div></div>
    <div class="page"><div class="page-in lg tc" data-code="${esc(code)}">${body}</div></div>`, 'team-' + (code || title));
  const pg = $('#scr-page');
  pg.oninput = null; pg.onchange = null; pg.onkeydown = null;
  pg.onclick = (e) => { if (e.target.closest('[data-o=back]')) back(); };
  return pg;
}
const toRaceFriends = async (app) => { const { multiEntry } = await import('./lobby.js'); multiEntry(app); };

export async function teamEntry(app, note = '') {
  view = { kind: 'entry', code: null };
  page(app, 'Team careers', '<p class="muted">Checking for an account…</p>', { back: () => toRaceFriends(app) });
  const b = await backend(), me = await whoAmI();
  if (!b.kind) {
    const pg = page(app, 'Team careers', `<p>A team career is kept where everyone's phones can reach it: claude.ai, or a copy of the game with an account server. This copy has neither, so team careers are off here.</p>
      <p>A shared career works on one device: two to four of you take turns.</p><div class="btn-row"><button class="btn go" data-o="shared">Shared career</button></div>`, { back: () => toRaceFriends(app) });
    pg.onclick = async (e) => { if (e.target.closest('[data-o=back]')) return toRaceFriends(app); if (e.target.closest('[data-o=shared]')) { const { sharedEntry } = await import('./mpCareer.js'); sharedEntry(app); } };
    return;
  }
  if (!me) {
    const pg = page(app, 'Team careers', '<p>Sign in first, from your profile. Teams are kept with your account.</p><div class="btn-row"><button class="btn go" data-o="profile">Your profile</button></div>', { back: () => toRaceFriends(app) });
    pg.onclick = (e) => { if (e.target.closest('[data-o=back]')) return toRaceFriends(app); if (e.target.closest('[data-o=profile]')) profilePage(app, { back: () => teamEntry(app) }); };
    return;
  }
  const list = TC.loadTeams().list.filter((T) => T.uid === me.uid);
  const pg = page(app, 'Team careers', `
    ${note ? `<p class="mp-note">${esc(note)}</p>` : ''}
    <p>One team, a runner each, on your own phones. Everyone sets their own week; the meets are raced together, live when you're on.</p>
    ${list.length ? `<ul class="pf-list lg-list">${list.map((T) => { const pos = TC.stepPos(T.def, TC.careerStep(T.c)); return `<li><span><b>${esc(T.def.name)}</b><small>${esc(T.c.team.name)}. ${esc(fullName(T.c.ath))}, season ${pos.season}.</small></span><span class="r"><button class="btn small go" data-open="${esc(T.code)}">Open</button></span></li>`; }).join('')}</ul>` : '<p class="muted">You aren\'t on a team yet.</p>'}
    <div class="grid2">
      <div><h3>New team</h3><p class="muted mpc-small">You pick the school and when the week moves on.</p><div class="btn-row"><button class="btn go" data-o="new" ${TC.loadTeams().list.length >= TC.MAX_TEAMS ? 'disabled' : ''}>Make a team</button></div></div>
      <div><h3>Join a team</h3><div class="mp-join-row"><input type="text" id="tc-code" maxlength="8" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Team code"><button class="btn" data-o="join">Join</button></div></div>
    </div>`, { back: () => toRaceFriends(app) });
  pg.onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'tc-code') pg.querySelector('[data-o=join]')?.click(); };
  pg.onclick = (e) => {
    const b2 = e.target.closest('button'); if (!b2) return;
    if (b2.dataset.o === 'back') return toRaceFriends(app);
    if (b2.dataset.open) { const T = TC.teamByCode(b2.dataset.open); return T ? openTeam(app, T) : teamEntry(app); }
    if (b2.dataset.o === 'new') return newTeam(app);
    if (b2.dataset.o === 'join') { const code = TC.cleanTeamCode($('#tc-code')?.value); if (!code) return app.toast('A team code is six letters and numbers.'); return joinPage(app, code); }
  };
}
// a link with ?team=CODE
export async function teamInvite(app, raw) {
  const code = TC.cleanTeamCode(raw);
  if (!code) return;
  const T = TC.teamByCode(code);
  if (T) return openTeam(app, T);
  const b = await backend();
  if (!b.kind || !(await whoAmI())) return teamEntry(app, `You were sent an invitation to team ${code}.`);
  joinPage(app, code);
}

// --- your runner ---------------------------------------------------------------------------------------
const LOOKS = [{ skin: '#d19a6e', hair: '#2e211a' }, { skin: '#f1c9a5', hair: '#a06a3a' }, { skin: '#8d5a3b', hair: '#151515' }, { skin: '#e5b48f', hair: '#d4a55a' }];
function runnerState() {
  const pf = P.activeProfile(P.loadProfiles()), [first, ...rest] = (pf?.name || 'Jordan Reyes').split(' ');
  return { first: first.slice(0, 16), last: (rest.join(' ') || 'Reyes').slice(0, 18), sex: 'F', talent: 'prospect', archetype: 'balanced' };
}
const runnerForm = (r) => `
  <div class="mpc-name"><input type="text" data-f="first" value="${esc(r.first)}" maxlength="16" aria-label="Runner's first name"><input type="text" data-f="last" value="${esc(r.last)}" maxlength="18" aria-label="Runner's last name"></div>
  <div class="seg small" data-k="sex"><button data-v="F" class="${r.sex === 'F' ? 'on' : ''}">Girls</button><button data-v="M" class="${r.sex === 'M' ? 'on' : ''}">Boys</button></div>
  <div class="seg small" data-k="talent">${Object.entries(K.TALENT).map(([k, t]) => `<button data-v="${k}" class="${r.talent === k ? 'on' : ''}">${t.label}</button>`).join('')}</div>
  <div class="chips small" data-k="archetype">${Object.entries(K.ARCHETYPES).map(([k, t]) => `<button class="chip ${r.archetype === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div>`;
function readRunner(r) { for (const i of document.querySelectorAll('.tc [data-f]')) if (i.dataset.f in r) r[i.dataset.f] = i.value; }
const runnerOpts = (r, k) => {
  const pf = P.activeProfile(P.loadProfiles());
  return { prof: pf?.id || null, first: r.first.trim() || 'Runner', last: r.last.trim() || 'Runner', sex: r.sex, talent: r.talent, archetype: r.archetype, tactic: 'pack', look: { ...LOOKS[k % LOOKS.length], hairStyle: r.sex === 'F' ? 'pony' : 'short', height: r.sex === 'F' ? 1.66 : 1.78 } };
};
const localTime = (at) => new Date(Date.UTC(2000, 0, 1, 0, at)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function ruleText(def, creator = 'the creator') {
  return def.rule.kind === 'daily' ? `when everyone has set their week, or at ${localTime(def.rule.at)} each day` : `when everyone has set their week, or when ${creator} says go`;
}

function newTeam(app) {
  const st = { name: '', region: 'Northeast', school: 0, rule: 'daily', hour: 20, seasons: 'track', r: runnerState() };
  const render = () => {
    const pg = page(app, 'New team', `
      <div class="mpc-new">
        <div class="mpc-opts">
          <div><label class="label" for="tc-name">Team name</label><input type="text" id="tc-name" maxlength="40" value="${esc(st.name)}" placeholder="The team's name" autocomplete="off"></div>
          <div><span class="label">Region</span><div class="seg" data-k="region">${Object.keys(REGIONS).map((r) => `<button data-v="${r}" class="${st.region === r ? 'on' : ''}">${r}</button>`).join('')}</div></div>
          <div><label class="label" for="tc-school">School</label><select id="tc-school">${HS_TEAMS[st.region].map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select></div>
          <div><span class="label">The week moves on</span><div class="seg" data-k="rule"><button data-v="daily" class="${st.rule === 'daily' ? 'on' : ''}">At a set time</button><button data-v="manual" class="${st.rule === 'manual' ? 'on' : ''}">When I say go</button></div>
            ${st.rule === 'daily' ? `<label class="label" for="tc-hour" style="margin-top:8px">Each day at</label><select id="tc-hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === st.hour ? 'selected' : ''}>${esc(new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }))}</option>`).join('')}</select>` : ''}
            <p class="muted mpc-small">${st.rule === 'daily' ? 'Or sooner, when everyone has set their week. Anyone who hasn\'t gets the coach\'s plan.' : 'Or sooner, when everyone has set their week. You can move it on from the team page.'}</p></div>
          <div><span class="label">Seasons</span><div class="seg" data-k="seasons"><button data-v="track" class="${st.seasons === 'track' ? 'on' : ''}">Cross country and track</button><button data-v="xc" class="${st.seasons === 'xc' ? 'on' : ''}">Cross country only</button></div>
            <p class="muted mpc-small">${st.seasons === 'track' ? 'Each season has cross country, then indoor track where your school has it, then outdoor track. Everyone picks their own events.' : 'Cross country seasons only. You can add track later, from the next season.'}</p></div>
        </div>
        <div class="mpc-row"><div class="mpc-who"><b>You</b><span>Your runner</span></div>${runnerForm(st.r)}</div>
        <p class="muted mpc-small">High school first, then college and the pros together. Friends join with the team's code or a link.</p>
        <div class="q-go"><button class="btn go" id="tc-go">Make the team</button><span class="muted" id="tc-err"></span></div>
      </div>`, { back: () => teamEntry(app), tag: 'New team' });
    pg.onchange = (e) => { read(); if (e.target.id === 'tc-school' || e.target.id === 'tc-hour') render(); };
    pg.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.o === 'back') return teamEntry(app);
      read();
      const g = b.closest('[data-k]');
      if (g && b.dataset.v) {
        const k = g.dataset.k;
        if (k in st.r) st.r[k] = b.dataset.v; else { st[k] = b.dataset.v; if (k === 'region') st.school = 0; }
        return render();
      }
      if (b.id === 'tc-go') {
        b.disabled = true;
        try { await makeTeam(app, st); } catch (err) { b.disabled = false; $('#tc-err').textContent = err.message || 'That didn\'t work.'; }
      }
    };
  };
  const read = () => {
    st.name = $('#tc-name')?.value ?? st.name;
    if ($('#tc-school')) st.school = +$('#tc-school').value;
    if ($('#tc-hour')) st.hour = +$('#tc-hour').value;
    readRunner(st.r);
  };
  render();
}
async function makeTeam(app, st) {
  const me = await whoAmI(); if (!me) throw new Error('Sign in first.');
  if (TC.loadTeams().list.length >= TC.MAX_TEAMS) throw new Error('That is enough teams on this device.');
  const code = await TS.newTeamCode(TC.makeTeamCode);
  const d = new Date(); d.setHours(st.hour, 0, 0, 0);
  const def = TC.newTeamDef({ code, name: st.name.trim() || `${HS_TEAMS[st.region][st.school][0]} friends`, region: st.region, school: st.school, track: st.seasons === 'track', rule: st.rule === 'daily' ? { kind: 'daily', at: d.getUTCHours() * 60 + d.getUTCMinutes() } : { kind: 'manual' } });
  const c = TC.startCareer(def, runnerOpts(st.r, 0), { uid: me.uid, g: 0 });
  const T = { code, uid: me.uid, owner: me.uid, def, c, row: null, rows: {}, at: 0, dirty: true };
  T.row = TC.newRow(T);
  TC.addTeam(T);
  await sync(T);
  openTeam(app, T, [{ title: 'Team made', lines: [{ t: `Send your friends the code ${code}, or the link on this page.`, k: 'good' }] }]);
}

async function joinPage(app, code) {
  const T0 = TC.teamByCode(code);
  if (T0) return openTeam(app, T0);
  page(app, 'Join a team', '<p class="muted">Looking for the team…</p>', { back: () => teamEntry(app) });
  let me, got;
  try {
    me = await whoAmI(); if (!me) return teamEntry(app, 'Sign in first, from your profile.');
    await TS.joinTeam(code);
    got = await TS.getTeam(code);
  } catch (err) { return teamEntry(app, err.status === 404 ? 'No team with that code.' : err.message || 'That didn\'t work.'); }
  const rows = {};
  for (const [u, r] of Object.entries(got.rows || {})) { const x = TC.okUid(u) && TC.cleanRow(r, code); if (x) rows[u] = x; }
  // the team: in the creator's row (on the relay the server says who that is; otherwise the first made)
  const owners = Object.entries(rows).filter(([u, r]) => r.team && (!got.owner || u === got.owner)).sort((a, b) => a[1].team.created - b[1].team.created);
  if (!owners.length) return teamEntry(app, 'No team with that code.');
  const [owner, orow] = owners[0], def = orow.team;
  const others = Object.entries(rows).filter(([u, r]) => u !== me.uid && !r.left && r.ath);
  if (others.length >= TC.MAX_MEMBERS) return teamEntry(app, 'That team is full.');
  const nm = await namesFor([owner]);
  const clk = TC.clock(def, rows, Date.now(), TC.allSheets(rows)), pos = TC.stepPos(def, clk.g);
  const st = { r: runnerState() };
  const render = () => {
    const pg = page(app, def.name, `
      <div class="mpc-new">
        <p>${esc(TC.teamFor(def, pos.tier, 'F').name)}, ${esc(def.region)}. Season ${pos.season} (${esc(LEVEL[pos.tier].toLowerCase())}), week ${pos.wi + 1}.${nm[owner] ? ` Made by ${esc(nm[owner])}.` : ''}</p>
        ${others.length ? `<ul class="pf-list">${others.map(([, r]) => `<li><span>${esc(r.ath.first)} ${esc(r.ath.last)}<small>${esc(r.ath.cls || '')}</small></span><span class="r">${r.ath.sex === 'F' ? 'Girls' : 'Boys'}</span></li>`).join('')}</ul>` : ''}
        <p class="muted mpc-small">The week moves on ${esc(ruleText(def, nm[owner] || 'the creator'))}.${clk.g > 0 ? ' Your runner joins the team where it is now, having trained the weeks before.' : ''}</p>
        <div class="mpc-row"><div class="mpc-who"><b>You</b><span>Your runner</span></div>${runnerForm(st.r)}</div>
        <div class="q-go"><button class="btn go" id="tc-go">Join the team</button><span class="muted" id="tc-err"></span></div>
      </div>`, { back: () => teamEntry(app), tag: 'Join a team', code: '' });
    pg.onchange = () => readRunner(st.r);
    pg.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.o === 'back') return teamEntry(app);
      readRunner(st.r);
      const g = b.closest('[data-k]');
      if (g && b.dataset.v) { st.r[g.dataset.k] = b.dataset.v; return render(); }
      if (b.id === 'tc-go') {
        if (TC.loadTeams().list.length >= TC.MAX_TEAMS) { $('#tc-err').textContent = 'That is enough teams on this device.'; return; }
        b.disabled = true; $('#tc-err').textContent = clk.g > 20 ? 'Training the weeks so far…' : '';
        await new Promise((r) => setTimeout(r, 30));
        try {
          const c = TC.startCareer(def, runnerOpts(st.r, others.length + 1), { uid: me.uid, g: clk.g });
          const T = { code, uid: me.uid, owner, def, c, row: null, rows, at: Date.now(), dirty: true };
          T.row = TC.newRow(T, { from: clk.g });
          TC.addTeam(T);
          await sync(T);
          openTeam(app, T, [{ title: `Welcome to ${def.name}`, lines: [{ t: `${fullName(c.ath)}, ${K.classLabel(c).toLowerCase()} at ${c.team.name}.`, k: 'good' }] }]);
        } catch (err) { b.disabled = false; $('#tc-err').textContent = err.message || 'That didn\'t work.'; }
      }
    };
  };
  render();
}

// --- the team career: where you are, and what happens next ---------------------------------------------------
export async function openTeam(app, T, flash = null) {
  view = { kind: 'team', code: T.code };
  if (!netKind) backend().then((b) => { netKind = b.kind; }).catch(() => {});
  setBookCareer(T.c);
  teamPage(app, T, flash, { syncing: true });
  await sync(T);
  if (view.kind === 'team' && view.code === T.code) step(app, T, flash);
}
// Bring this member's career up to the team, then show what comes next: the week to set, race
// day, or the team page.
function step(app, T, flash = null) {
  const st = TC.teamState(T);
  setBookCareer(T.c);
  const out = TC.catchUp(T.c, st.def, { g: st.clk.g, sheets: st.sheets, rows: st.rows, uid: T.uid });
  if (out.lines.length || out.auto.length) TC.refreshRow(T);
  const panels = [...(flash || [])];
  if (out.auto.length) panels.push({ title: 'While you were away', lines: [{ t: out.auto.length === 1 ? 'The computer set one week for you, on your plan.' : `The computer set ${out.auto.length} weeks for you, on your plan.` }] });
  for (const l of out.lines) {
    if (l.races) for (const x of l.races) keepRace(T, TC.sheetKey(l.g, x.race.divKey, x.ev), x.race);
    else if (l.race) keepRace(T, TC.sheetKey(l.g, l.race.divKey), l.race);
    panels.push({ title: l.title, lines: l.lines.map((t) => ({ t, k: /^(1st|2nd|3rd) |qualified|PR|career-best/i.test(t) && !/^Not/.test(t) ? 'good' : '' })) });
  }
  if (T.dirty) sync(T);
  if (out.need) return raceDay(app, T, out.need, panels);
  teamPage(app, T, panels);
}

// the hub's extras on a week to set
function hubExtras(app, T, st) {
  const pos = TC.stepPos(st.def, st.clk.g), meet = TC.meetAt(st.def, st.clk.g, T.c.sex);
  const n = st.clk.set.length + st.clk.waiting.length;
  return {
    allWeeks: true,
    head: `<div class="mpc-turn tc-strip"><b>${esc(st.def.name)}</b><span>Week ${pos.wi + 1}: ${st.clk.set.length} of ${n} have set their week. It moves on ${esc(dueText(st))}.</span><button class="btn small" data-act="tc-team">Team page</button></div>`,
    together: `<button class="btn go" data-act="tc-set" style="font-size:20px">Set my week</button><span class="muted mpc-small">${meet ? 'Then the meet, once the week moves on: raced live by whoever is on, the rest run by the computer.' : 'The team moves on when everyone has set theirs.'}</span>`,
    onAct(act) {
      if (act === 'tc-team') { step(app, T); return true; }
      if (act !== 'tc-set') return false;
      const s2 = TC.teamState(T), g = s2.clk.g;
      const rep = TC.careerStep(T.c) === g ? TC.setWeek(T.c, g) : null;
      if (!rep) { step(app, T); return true; }
      TC.noteSet(T, g);
      const lines = [...TR.reportLines(T.c, rep), ...rep.events.map((t) => ({ t }))];
      const fl = [{ title: 'Week set', lines }];
      step(app, T, fl);
      sync(T).then(() => { if (view.kind === 'team' && view.code === T.code) step(app, T, fl); });
      return true;
    },
  };
}
setTeamRoute((app, c, flash) => {
  const T = TC.teamOfCareer(c);
  if (!T) return app.home();
  const st = TC.teamState(T);
  if (!c.over && TC.careerStep(c) === st.clk.g && c.mp.set < st.clk.g) { view = { kind: 'hub', code: T.code }; return hub(app, c, flash, hubExtras(app, T, st)); }
  step(app, T, flash ? [flash] : null);
});

function dueText(st) {
  const due = st.clk.due;
  if (!isFinite(due)) return st.def.rule.kind === 'manual' ? 'when everyone has set theirs, or when the creator says go' : 'when everyone has set theirs';
  const h = (due - Date.now()) / 3600e3;
  const at = new Date(due).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `when everyone has set theirs, or at ${at}${h > 20 ? ' tomorrow' : ''}${h > 0 ? ` (in ${h < 1 ? Math.max(1, Math.round(h * 60)) + ' min' : Math.round(h) + ' h'})` : ''}`;
}
const divShort = (div) => ({ hsG: 'Girls', hsB: 'Boys' }[div] || (DIVISIONS[div].sex === 'F' ? 'Women' : 'Men'));
const divName = (div) => (DIVISIONS[div].sex === 'F' ? (div === 'hsG' ? "Girls' race" : "Women's race") : div === 'hsB' ? "Boys' race" : "Men's race");
const panelsHtml = (panels) => (panels || []).map((p) => `<div class="panel"><h3>${esc(p.title)}</h3><div class="log">${p.lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>`).join('');
const nameOfUid = (T, u) => nameCache[u] || '';
const runnerOf = (T, u) => (u === T.uid ? T.c.ath : T.rows[u]?.ath);

function teamPage(app, T, flash = null, { syncing = false } = {}) {
  if (view.kind !== 'live') view = { kind: 'team', code: T.code };
  const st = TC.teamState(T), def = st.def, g = Math.min(st.clk.g, TC.careerStep(T.c));
  const pos = TC.stepPos(def, g), c = T.c;
  const meetF = TC.meetAt(def, g, 'F'), meetM = TC.meetAt(def, g, 'M'), meet = TC.meetAt(def, g, c.sex) || meetF || meetM;
  const sched = TC.teamSchedule(def, pos.season, c.sex, pos.part);
  const meetWhere = (m) => (m.venue ? [m.venue.name, m.venue.place] : [courseById(m.course)?.name, courseById(m.course)?.place]).filter(Boolean).join(', ');
  const old = TC.oldMembers(st.rows);
  const mine = TC.careerStep(c) === st.clk.g, needSet = mine && c.mp.set < st.clk.g && !c.over;
  const members = Object.entries(st.rows).filter(([, r]) => r && !r.left && r.ath);
  const on = new Set(online().map((p) => p.uid));
  const isOwner = T.uid === T.owner;
  const results = TC.seasonResults(def, st.sheets, pos.season);
  const table = TC.standings(def, st.sheets, st.rows, pos.season);
  const divs = [...new Set(members.map(([, r]) => TC.divOf(pos.tier, r.ath.sex)))].sort();
  const link = (() => { try { const u = new URL(location.href); u.search = '?team=' + T.code; u.hash = ''; return u.href; } catch { return ''; } })();
  const myDiv = TC.divOf(c.tier, c.sex);
  const pickCollege = isOwner && TC.canPickCollege(def, st.clk.g) && pos.season >= 3;
  const pg = page(app, def.name, `
    ${panelsHtml(flash)}
    <div class="week-card tc-week">
      <div class="when">Season ${pos.season}${pos.part !== 'xc' ? `, ${esc(TC.PART_NAME[pos.part].toLowerCase())}` : ''}, week ${pos.wi + 1} of ${sched.length}${meet ? ', race week' : ''}</div>
      <h3>${meet ? esc(meet.name) : 'Training week'}</h3>
      <p class="muted" style="margin:4px 0 0">${meet ? `${esc(meetWhere(meet))}.` : nextMeetText(def, g, c.sex)} ${esc(c.team.name)}, ${esc(LEVEL[pos.tier].toLowerCase())}.</p>
      ${c.over ? '<p class="selline">Your career is over. The team goes on.</p>' : ''}
      <ul class="pf-list tc-roster">${members.map(([u, r]) => { const e = runnerOf(T, u); const set = st.clk.set.includes(u), wait = st.clk.waiting.includes(u); return `<li class="${u === T.uid ? 'me' : ''}"><span>${esc(e.first)} ${esc(e.last)}${on.has(u) ? ' <i class="tc-on" title="On now"></i>' : ''}<small><span data-uname="${esc(u)}">${esc(nameOfUid(T, u))}</span>${esc(r.ath.cls || '')}${r.ath.out ? ', out this week' : ''}</small></span><span class="r">${r.ath.over ? '<span class="tag">Retired</span>' : set ? '<span class="tag green">Set</span>' : wait ? '<span class="tag">Waiting</span>' : ''}</span></li>`; }).join('')}</ul>
      <p class="muted mpc-small" style="margin-top:10px">The week moves on ${esc(dueText(st))}.${syncing ? ' Checking the team…' : ''}</p>
      <div class="btn-row" style="margin-top:12px">
        ${needSet ? `<button class="btn go" data-o="set" style="font-size:20px">Set your week</button>` : mine && !c.over ? '<span class="selline">Your week is set.</span>' : ''}
        ${isOwner && st.clk.waiting.length ? '<button class="btn" data-o="go">Move the week on now</button>' : ''}
        <button class="btn small ghost" data-o="refresh">Refresh</button>
      </div>
    </div>
    ${trackPanel(T, def, pos, old, isOwner)}
    ${pos.tier === 'college' ? '<p class="muted mpc-small">Transfers aren\'t open in a team career: the team stays at one college. To race for another college, leave the team and start a career of your own.</p>' : ''}
    ${pickCollege ? `<div class="panel"><h3>College</h3><p class="muted mpc-small">The team goes to college together after senior year. Pick where, before the last week of senior year.</p><div class="mp-join-row tc-college"><select id="tc-col" aria-label="College">${TC.collegeChoices().map((p) => `<option value="${esc(p.id)}" ${p.id === TC.collegeOf(def) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="btn" data-o="college">Save</button></div></div>` : pos.season === 4 ? `<p class="muted">After senior year the team goes to ${esc(programById(TC.collegeOf(def)).name)} together.</p>` : ''}
    <div class="panel"><h3>Meets this season</h3><div class="tbl-wrap"><table class="res tc-res"><thead><tr><th class="opt">Wk</th><th>Meet</th>${divs.map((d) => `<th class="r">${divShort(d)}</th>`).join('')}<th class="r">You</th></tr></thead><tbody>
      ${results.map((x) => { if (x.part !== 'xc') return trackRow(T, x, divs, myDiv, st.clk.g); const my = x.divs[myDiv]?.m?.[T.uid]; return `<tr class="${x.g === st.clk.g ? 'me' : ''}"><td class="opt">${x.week}</td><td>${esc(x.name)}${x.needs ? '<small class="muted tc-of"> qualifier needed</small>' : ''}</td>${divs.map((d) => { const r = x.divs[d]; return `<td class="r">${r ? `${ordinal(r.tp)}<small class="muted tc-of"> of ${r.nt}${r.live ? ', live' : ''}</small>` : x.g < st.clk.g ? '<span class="muted">Not yet</span>' : ''}</td>`; }).join('')}<td class="r">${my ? `${ordinal(my[0])}<small class="muted"> ${fmtTime(my[1] / 100)}</small>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div></div>
    <div class="panel"><h3>The team this season</h3>
      <div class="tbl-wrap"><table class="res tc-table"><thead><tr><th>Runner</th><th class="r opt">OVR</th><th class="r">Races</th><th class="r">Best</th><th class="r" title="Times ahead of a teammate on the team, and behind">Teammates</th></tr></thead><tbody>
        ${table.map((x) => { const e = runnerOf(T, x.uid) || x.e; return `<tr class="${x.uid === T.uid ? 'me' : ''} tc-row" data-who="${esc(x.uid)}"><td><button class="linkish" data-who="${esc(x.uid)}">${esc(e?.first || '')} ${esc(e?.last || '')}</button><small class="muted"> ${esc(x.e?.cls || '')}</small></td><td class="r opt">${x.e?.ovr ?? ''}</td><td class="r">${x.races}</td><td class="r">${x.best ? ordinal(x.best) : '—'}</td><td class="r">${x.w}–${x.l}</td></tr><tr class="tc-detail" data-for="${esc(x.uid)}" hidden><td colspan="5">${x.res.length ? `<ul class="pf-list">${x.res.map((q) => `<li><span>${esc(q.meet)}<small>${q.live ? 'Live' : 'Simulated'}</small></span><span class="r">${ordinal(q.place)} of ${q.of}<small>${fmtTime(q.time)}</small></span></li>`).join('')}</ul>` : '<span class="muted">No races yet this season.</span>'}</td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="muted pf-small">Tap a runner for their season. Teammates: how often they finished ahead of a teammate who plays, and behind.</p></div>
    <div class="panel"><h3>Invite friends</h3>
      <div class="mp-code lg-code"><span class="label">Team code</span><b class="lcd">${esc(T.code)}</b><small>Friends join from Race friends, Team career, or with the link.</small></div>
      ${link ? `<div class="mp-join-row tc-link"><input type="text" readonly value="${esc(link)}" aria-label="Invite link" id="tc-link"><button class="btn" data-o="copy">Copy</button></div>` : ''}
    </div>
    <div class="btn-row"><button class="btn small" data-o="runner">Your runner</button><button class="btn small ghost" data-o="leave">Leave the team</button></div>`, { back: () => { leaveRoom(); teamEntry(app); }, code: T.code });
  pg.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const o = b.dataset.o;
    if (o === 'back') { leaveRoom(); return teamEntry(app); }
    if (b.dataset.who) { const d = pg.querySelector(`.tc-detail[data-for="${CSS.escape(b.dataset.who)}"]`); if (d) d.hidden = !d.hidden; return; }
    if (o === 'set' || o === 'runner') { const s2 = TC.teamState(T); return needSet && o === 'set' ? (view = { kind: 'hub', code: T.code }, hub(app, c, null, hubExtras(app, T, s2))) : (view = { kind: 'hub', code: T.code }, hub(app, c, null, { head: hubExtras(app, T, s2).head, together: '<button class="btn go" data-act="tc-team" style="font-size:20px">Back to the team</button>', allWeeks: true, onAct: (a) => { if (a === 'tc-team' || /^(train|race|sim|t-)/.test(a)) { step(app, T); return true; } return false; } })); }
    if (o === 'refresh') { b.disabled = true; await sync(T); return step(app, T); }
    if (o === 'go') { TC.goNow(T, st.clk.g); await sync(T); return step(app, T, [{ title: 'Moved on', lines: [{ t: 'The week moved on. Anyone who hadn\'t set theirs gets their plan.' }] }]); }
    if (o === 'track-on' || o === 'track-off') { if (TC.setTrack(T, o === 'track-on', st.clk.g)) { await sync(T); app.toast(o === 'track-on' ? 'Track seasons from next season.' : 'Cross country only.'); } else app.toast('That can\'t change now.'); return step(app, T); }
    if (o === 'college') { const pid = $('#tc-col')?.value; if (TC.pickCollege(T, pid, st.clk.g)) { await sync(T); app.toast(`${programById(pid).name} it is.`); } return; }
    if (o === 'copy') { const i = $('#tc-link'); try { await navigator.clipboard.writeText(i.value); app.toast('Link copied.'); } catch { i.select(); app.toast('Copy the link from the box.'); } return; }
    if (o === 'leave') {
      const m = app.modal(`<h3>Leave ${esc(def.name)}?</h3><p>Your runner leaves the team and this device forgets the team career. The others carry on.${T.uid === T.owner ? ' The team stays where it is, so they can still invite friends.' : ''}</p><div class="btn-row"><button class="btn go" data-y="1">Leave</button><button class="btn" data-n="1">Stay</button></div>`);
      m.onclick = async (e2) => {
        if (e2.target.closest('[data-y]')) { app.closeModal(); try { await TS.putRow(T.code, TC.trimRow({ ...T.row, left: true })); if (T.uid !== T.owner) await TS.leaveTeam(T.code); } catch (err) { console.warn(err); } leaveRoom(); TC.dropTeam(T.code); teamEntry(app, `You left ${def.name}.`); }
        else if (e2.target.closest('[data-n]') || e2.target === m) app.closeModal();
      };
    }
  };
  watchRoom(T, { g: TC.careerStep(c), div: myDiv, host: null });
  if (room) room.onChange = () => { if (view.kind === 'team' && view.code === T.code && document.querySelector(`#scr-page.on .tc[data-code="${T.code}"]`)) markOnline(); };
  keepFresh(app, T);
  namesFor(members.map(([u]) => u)).then(() => { for (const el of document.querySelectorAll('.tc [data-uname]')) { const n = nameCache[el.dataset.uname]; if (n && !el.textContent) el.textContent = n; } });
}
function markOnline() {
  const on = new Set(online().map((p) => p.uid));
  for (const li of document.querySelectorAll('.tc-roster li')) {
    const u = li.querySelector('[data-uname]')?.dataset.uname, dot = li.querySelector('.tc-on');
    if (u && on.has(u) && !dot) li.querySelector('span').insertAdjacentHTML('beforeend', ' <i class="tc-on" title="On now"></i>');
    else if (u && !on.has(u) && dot) dot.remove();
  }
}
// a track meet on the team page: how many of the team raced, and your races
function trackRow(T, x, divs, myDiv, now) {
  const mine = (x.divs[myDiv]?.races || []).filter((q) => q.uid === T.uid);
  return `<tr class="${x.g === now ? 'me' : ''}"><td class="opt">${x.week}</td><td>${esc(x.name)}<small class="muted tc-of"> ${esc(TC.PART_NAME[x.part].toLowerCase())}</small></td>${divs.map((d) => { const r = x.divs[d]; const n = r ? new Set(r.races.map((q) => q.uid)).size : 0; return `<td class="r">${r ? `${n} raced<small class="muted tc-of"> ${r.races.length} race${r.races.length === 1 ? '' : 's'}</small>` : x.g < now ? '<span class="muted">None</span>' : ''}</td>`; }).join('')}<td class="r">${mine.map((q) => `${ordinal(q.place)}<small class="muted"> ${esc(evName(q.ev))}</small>`).join('<br>')}</td></tr>`;
}
// track seasons: on or off, and who needs a newer game first
function trackPanel(T, def, pos, old, isOwner) {
  const on = !!def.tk, from = def.tk?.from;
  const names = old.map((u) => { const e = runnerOf(T, u); return e ? `${e.first} ${e.last}` : 'a teammate'; });
  const oldLine = old.length ? `<p class="muted mpc-small">${esc(names.join(', '))} ${old.length === 1 ? 'is' : 'are'} on an older version of the game. Ask them to reload it${on ? '' : ' before track can start'}.</p>` : '';
  if (on && from <= pos.season) return oldLine ? `<div class="panel"><h3>Track</h3>${oldLine}</div>` : '';
  if (!isOwner) return on ? `<p class="muted mpc-small">Track seasons start in season ${from}.</p>${oldLine}` : oldLine;
  return `<div class="panel"><h3>Track</h3><p class="muted mpc-small">${on ? `Track seasons start in season ${from}: indoor where there is one, then outdoor, after cross country.` : 'Cross country only. Add indoor and outdoor track seasons from next season.'}</p>${oldLine}
    <div class="btn-row">${on ? '<button class="btn small" data-o="track-off">Cross country only</button>' : `<button class="btn small" data-o="track-on" ${old.length ? 'disabled' : ''}>Add track seasons</button>`}</div></div>`;
}
function nextMeetText(def, g, sex) {
  const pos = TC.stepPos(def, g), s = TC.teamSchedule(def, pos.season, sex, pos.part);
  const nx = s.slice(pos.wi + 1).find((e) => e.type === 'meet');
  return nx ? `Next: ${esc(nx.meet.name)}, week ${nx.week}.` : 'The last week of the season.';
}

// --- race day --------------------------------------------------------------------------------------------
function raceDay(app, T, need, panels) {
  const st = TC.teamState(T);
  // not racing (injured or resting), or a relay (the computer runs the legs): run it now
  if (T.c.weekOut || isRelayKey(need.ev)) return simulateNow(app, T, need, { show: false, panels });
  view = { kind: 'race', code: T.code };
  const inp = TC.newInputs(st.def, st.rows, need.g, need.div, { ev: need.ev, sheets: st.sheets }) || { ents: {} };
  const ents = Object.entries(inp.ents);
  let was = null;
  const render = () => {
    if (view.kind !== 'race' || view.code !== T.code) return;
    const here = online().filter((p) => p.g === need.g && p.div === need.div && (p.ev ?? null) === (need.ev ?? null));
    const host = here.find((p) => p.host);
    const on = new Set(here.map((p) => p.uid));
    const key = JSON.stringify([host?.host, [...on].sort()]);
    if (key === was) return;
    was = key;
    const course = courseById(need.meet.course) || {};
    const where = need.meet.venue ? [need.meet.venue.name, need.meet.venue.place] : [course.name, course.place];
    const pg = page(app, need.meet.name, `
      ${panelsHtml(panels)}
      <div class="week-card">
        <div class="when">Race day</div>
        <h3>${esc(divName(need.div))}${need.ev != null ? `, ${esc(evName(need.ev))}` : ''}</h3>
        <p class="muted" style="margin:4px 0 0">${esc(where.filter(Boolean).join(', '))}.</p>
        <ul class="pf-list tc-roster">${ents.map(([u, e]) => `<li class="${u === T.uid ? 'me' : ''}"><span>${esc(e.first)} ${esc(e.last)}${u === T.uid || on.has(u) ? ' <i class="tc-on" title="On now"></i>' : ''}<small>${u === T.uid ? 'You' : on.has(u) ? 'On now' : 'Run by the computer'}${e.out ? ', not racing' : ''}</small></span></li>`).join('')}</ul>
        <div class="btn-row" style="margin-top:14px">${host ? `<button class="btn go" data-o="join" style="font-size:20px">Join ${esc(host.n.split(' ')[0] || 'the')}'s race</button>` : '<button class="btn go" data-o="host" style="font-size:20px">Race it live</button>'}<button class="btn" data-o="sim">Simulate it</button></div>
        <p class="muted mpc-small" style="margin-top:10px">${host ? 'Their game runs the race.' : here.length ? 'Start the race and teammates who are on can join it.' : 'Nobody else is on right now. You can race it with the computer running your teammates.'} Teammates who aren't on are run by the computer on their ratings.</p>
      </div>`, { back: () => { setPresence({ host: null }); teamPage(app, T, panels); }, code: T.code, tag: 'Race day' });
    pg.onclick = (e) => {
      const o = e.target.closest('[data-o]')?.dataset.o;
      if (o === 'back') { setPresence({ host: null }); return teamPage(app, T, panels); }
      if (o === 'sim') simulateNow(app, T, need, { show: true });
      if (o === 'host') hostLive(app, T, need);
      if (o === 'join') { const h = online().find((p) => p.g === need.g && p.div === need.div && (p.ev ?? null) === (need.ev ?? null) && p.host); if (h) joinLive(app, T, need, h); else { was = null; render(); } }
    };
  };
  watchRoom(T, { g: need.g, div: need.div, ev: need.ev ?? null, host: null });
  if (room) room.onChange = render;
  render();
  // someone else may run it meanwhile: their sheet arrives with the next read
  clearInterval(poll);
  poll = setInterval(async () => {
    if (view.kind !== 'race' || view.code !== T.code) { clearInterval(poll); poll = null; return; }
    await sync(T);
    if (view.kind === 'race' && TC.teamState(T).sheets[needKey(need)]) { clearInterval(poll); poll = null; step(app, T); }
  }, 15000);
}
function simulateNow(app, T, need, { show = true, panels = null } = {}) {
  const st = TC.teamState(T);
  const have = st.sheets[needKey(need)];
  if (have) return step(app, T, panels);
  const inp = TC.newInputs(st.def, st.rows, need.g, need.div, { ev: need.ev, by: T.uid, sheets: st.sheets, players: show ? [T.uid] : [] });
  const race = inp && TC.simulate(st.def, inp);
  if (!race) { app.toast('That meet couldn\'t be run.'); return teamPage(app, T, panels); }
  TC.addSheet(T, TC.sheetFrom(st.def, inp, race));
  sync(T);
  if (!show) return step(app, T, panels);
  shown.add(needKey(need));
  race.localId = TC.memberId(T.uid);
  showResults(app, race, { mode: 'player', myTeam: race.teamMeet.teamId, onContinue: () => step(app, T), continueLabel: 'Back to the team' });
}

// --- racing it live: the online race, with this team's race in it --------------------------------------------
const myKit = () => P.activeProfile(P.loadProfiles())?.kit || KIT_KEYS[0];
const profOf = (c) => P.publicId(P.profileById(c.profile) || P.activeProfile(P.loadProfiles()));
const friendProf = (kind, uid) => `${kind === 'claude' ? 'c' : 'a'}:${uid}`.slice(0, 64);
const uidByMember = (T, prof) => [T.uid, ...Object.keys(T.rows)].find((u) => TC.memberId(u) === prof) || null;
async function openRoom(app, code) {
  const tr = await pickTransport();
  if (!tr) { app.toast('No connection here.'); return null; }
  try { return await tr.open(code); } catch { app.toast('Couldn\'t connect. Try again in a moment.'); return null; }
}
function livePage(app, T, title, body, onLeave) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="leave">← Back</button><span class="tag">Race day, live</span></div><h2>${esc(title)}</h2></div></div>
    <div class="page"><div class="page-in mpc-hand" id="tc-live">${body}</div></div>`, 'team-live');
  $('#scr-page').onclick = (e) => { if (e.target.closest('[data-o=leave]')) onLeave(); };
}
// after a live race: the host's sheet goes in the host's row, and the team goes by it. A guest
// waits a little for it; if it never comes, the guest's own copy of the race stands in.
function finishLive(app, T, inp, race, guest = false) {
  if (race._tcDone) return; race._tcDone = true;
  const st = TC.teamState(T);
  const sheet = TC.sheetFrom(st.def, { ...inp, live: true, at: Date.now() }, race);
  shown.add(TC.sheetKey(inp.g, inp.div, inp.ev));
  if (!guest) { view = { kind: 'team', code: T.code }; TC.addSheet(T, sheet); sync(T); return step(app, T); }
  hostResult(app, T, inp, () => { TC.addSheet(T, sheet); sync(T); step(app, T); });
}
async function hostResult(app, T, inp, fallback) {
  view = { kind: 'live', code: T.code };
  livePage(app, T, 'Race day', '<p>Getting the result from the host…</p>', () => {});
  const key = TC.sheetKey(inp.g, inp.div, inp.ev);
  for (let i = 0; i < 5; i++) {
    await sync(T);
    const s = TC.teamState(T).sheets[key];
    if (s?.live && s.by === inp.by) { view = { kind: 'team', code: T.code }; return step(app, T); }
    await new Promise((r) => setTimeout(r, 2500));
  }
  view = { kind: 'team', code: T.code };
  fallback();
}

async function hostLive(app, T, need) {
  const code = roomOf(T, need);
  view = { kind: 'live', code: T.code };
  const chan = await openRoom(app, code); if (!chan) return step(app, T);
  const kind = (await backend()).kind;
  const S = new HostSession(chan, { pid: makePid(), code, me: { name: fullName(T.c.ath), kit: myKit(), prof: TC.memberId(T.uid) }, kits: KIT_KEYS, ok: OK, setup: { kind: 'xc', place: need.meet.course, div: need.div, ev: 0, field: 'inv', weather: 'live', seed: 1 } });
  setPresence({ g: need.g, div: need.div, ev: need.ev ?? null, host: code });
  let started = false, race = null, inp = null, waitT = null, resend = null;
  const leave = () => { clearTimeout(waitT); clearInterval(resend); S.close(); setPresence({ host: null }); step(app, T); };
  // two of you asked at the same moment: one game joins the other
  S.onRivalHost(() => { if (started) return; clearTimeout(waitT); clearInterval(resend); S.close(); setPresence({ host: null }); joinLive(app, T, need, { host: code, n: 'your teammate' }); });
  const show = () => {
    if (started) return;
    const gs = S.list().filter((p) => !p.host);
    livePage(app, T, needTitle(need), `<p>${gs.length ? `With you: ${gs.map((p) => `<b>${esc(p.name)}</b>`).join(', ')}.` : 'Waiting for teammates who are on to join.'}</p>
      <div class="btn-row"><button class="btn go" id="tc-start" style="font-size:20px">Start the race</button></div>
      <p class="muted mpc-small">Your game runs the race. Anyone who isn't here is run by the computer, and so is anyone who drops out.</p>`, leave);
    $('#tc-start').onclick = start;
  };
  S.on('players', () => { if (!started) show(); else maybeGo(); });
  show();
  function start() {
    if (started) return;
    started = true;
    const st = TC.teamState(T);
    const joined = S.list().filter((p) => !p.host).map((p) => uidByMember(T, p.prof)).filter(Boolean);
    inp = TC.newInputs(st.def, st.rows, need.g, need.div, { ev: need.ev, by: T.uid, live: true, players: [T.uid, ...joined], sheets: st.sheets });
    race = inp && TC.buildTeamRace(st.def, inp);
    if (!race) { app.toast('That meet couldn\'t be built.'); return leave(); }
    TC.sendChunks(S, 'field', { v: 1, inp });
    S.lobby.ck = raceCheck(race); S.broadcast();
    $('#tc-live').innerHTML = '<p>Sending the race to your teammates…</p>';
    waitT = setTimeout(go, joined.length ? 15000 : 0);
    resend = setInterval(() => { if (!S.closed && S.lobby.ph === 'lobby') TC.sendChunks(S, 'field', { v: 1, inp }); }, 3000);
    maybeGo();
  }
  function maybeGo() { const gs = S.list().filter((p) => !p.host); if (race && gs.length && gs.every((p) => p.ready)) go(); }
  function go() {
    if (!race || S.lobby.ph !== 'lobby') return;
    clearTimeout(waitT); clearInterval(resend);
    const info = S.start((Math.random() * 2 ** 31) | 0);
    for (const p of info.players) {
      const u = p.host ? T.uid : uidByMember(T, p.prof), R = u && race.runners.find((r) => r.ath.id === TC.memberId(u) && r.isPlayer);
      if (!R) continue;
      Object.assign(R, { pid: p.pid, pname: p.name, tag: tagColor(p.kit), prof: p.host ? profOf(T.c) : friendProf(kind, u) });
      if (!p.host && !p.ready) R.ctrl.auto = true;
    }
    for (const R of race.humans) if (!R.pid) { Object.assign(R, { pid: 'gone' + R.idx, pname: fullName(R.ath), tag: tagColor('blue') }); R.ctrl.auto = true; }
    race.live = true;
    const after = () => { S.reopen(); S.close(); setPresence({ host: null }); finishLive(app, T, inp, race); };
    runRace(app, { race, mode: 'player', myTeam: race.teamMeet.teamId, multi: netHooks(race, S, { host: true, outLabel: 'Back to the team', onLeave: () => { autoRest(race); race.simulateToEnd(0.25); S.close(); setPresence({ host: null }); finishLive(app, T, inp, race); } }), onDone: after, continueLabel: 'Back to the team', onQuit: () => { race.simulateToEnd(0.25); after(); } });
  }
}

async function joinLive(app, T, need, host) {
  view = { kind: 'live', code: T.code };
  const chan = await openRoom(app, host.host); if (!chan) return step(app, T);
  const kind = (await backend()).kind;
  const S = new GuestSession(chan, { pid: makePid(), code: host.host, me: { name: fullName(T.c.ath), kit: myKit(), prof: TC.memberId(T.uid) }, kits: KIT_KEYS, ok: OK });
  let race = null, inp = null, started = false;
  const back = (t) => { S.close(); view = { kind: 'team', code: T.code }; step(app, T, t ? [{ title: 'Race day', lines: [{ t }] }] : null); };
  livePage(app, T, needTitle(need), `<p>Joining <b>${esc(host.n)}</b>'s race…</p>`, () => back());
  TC.hearChunks(S, 'field', (m) => {
    if (race || started) return;
    const x = TC.cleanInputs(m?.inp);
    const st = TC.teamState(T);
    const r = x && x.g === need.g && x.div === need.div && (x.ev ?? null) === (need.ev ?? null) ? TC.buildTeamRace(st.def, x) : null;
    if (!r) return back('Their race didn\'t match yours, so it can\'t be raced together. Race it or simulate it here.');
    race = r; inp = x;
    S.setMe({ ready: true });
    const el = $('#tc-live'); if (el) el.innerHTML = `<p>Ready. Waiting for <b>${esc(host.n)}</b> to start.</p>${x.players.includes(T.uid) ? '' : '<p class="muted">You joined after they started, so the computer runs your runner. You can watch.</p>'}`;
  });
  S.on('lobby', (L) => {
    if (started || L.ph !== 'race' || !race) return;
    if (L.ck && raceCheck(race) !== L.ck) return back('Their race came out differently here. You may be on different versions of the game.');
    started = true;
    for (const p of L.pl) {
      const u = p.host ? inp.by : uidByMember(T, p.prof), R = u && race.runners.find((r) => r.ath.id === TC.memberId(u) && r.isPlayer);
      if (R) Object.assign(R, { pid: p.pid, pname: p.name, tag: tagColor(p.kit), prof: u === T.uid ? profOf(T.c) : friendProf(kind, u) });
    }
    for (const R of race.humans) if (!R.pid) Object.assign(R, { pid: 'gone' + R.idx, pname: fullName(R.ath), tag: tagColor('blue') });
    race.live = true;
    const done = () => { S.close(); finishLive(app, T, inp, race, true); };
    // the host left, or this guest did: the host's game finishes the race if it can
    const cut = () => { S.close(); hostResult(app, T, inp, () => simulateNow(app, T, need, { show: false, panels: [{ title: need.meet.name, lines: [{ t: 'The live race was cut short, so the computer ran it.' }] }] })); };
    runRace(app, { race, mode: 'player', myTeam: race.teamMeet.teamId, multi: netHooks(race, S, { host: false, outLabel: 'Back to the team', onLeave: cut }), onDone: done, continueLabel: 'Back to the team', onQuit: cut });
  });
  S.on('hostGone', () => { if (!started) back(`${host.n} left before the start.`); });
  S.on('noHost', () => { if (!started) back('Their race had gone.'); });
}

export const teamKitDot = (k) => { const x = kitOf(k); return `<i class="kit-dot" style="--k1:${x.colors[0]};--k2:${x.colors[1]}"></i>`; };
