// Team careers on screen (js/game/teamCareer.js): making a team, joining one with a code or a
// link, the team page, and setting your week. Race day is in teamLive.js; what the two share
// (the backend, the team's room) in teamNet.js.

import { esc, ordinal, fmtTime } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import { REGIONS } from '../game/schedule.js';
import * as K from '../game/career.js';
import * as TC from '../game/teamCareer.js';
import * as P from '../game/profiles.js';
import { setBookCareer } from '../game/records.js';
import { backend, whoAmI } from '../net/account.js';
import * as TS from '../net/teamStore.js';
import { hub, setTeamRoute } from './career.js';
import * as TR from './training.js';
import { profilePage } from './profile.js';
import { $, $opt, hit, courseOf, DIVS } from './screenTypes.js';
import {
  LEVEL, nameCache, net, setView, isView, stopPoll, screens, stateOf, evName, keepRace, cleanRows, sync, namesFor, sig,
  watchRoom, leaveRoom, online, page, panelsHtml, tc,
} from './teamNet.js';
import { raceDay } from './teamLive.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Career} Career */
/** @typedef {import('./screenTypes.js').Meet} Meet */
/** @typedef {import('./screenTypes.js').Flash} Flash */
/** @typedef {import('./screenTypes.js').DivKey} DivKey */
/** @typedef {import('./teamNet.js').Team} Team */
/** @typedef {import('./teamNet.js').TeamDef} TeamDef */
/** @typedef {import('./teamNet.js').TeamState} TeamState */
/** @typedef {import('./teamNet.js').Row} Row */
/** @typedef {import('./teamNet.js').Need} Need */
/** @typedef {import('./teamNet.js').Rule} Rule */
/** @typedef {import('./teamNet.js').Pos} Pos */

const SCHOOLS = /** @type {Record<string, [string, string, string, string][]>} */ (/** @type {unknown} */ (HS_TEAMS));
const TALENT = K.TALENT;
const ARCHETYPES = K.ARCHETYPES;
/** @type {Record<string, string>} */
const PART_NAME = TC.PART_NAME;
/** @param {Team} T @param {number} g @returns {Pos} */
const posAt = (T, g) => tc.stepPos(T.def, g);

/** @param {App} app */
const toRaceFriends = async (app) => { const { multiEntry } = await import('./lobby.js'); multiEntry(app); };

// --- the way in ----------------------------------------------------------------------------------------
/** @param {Team} T */
function teamLi(T) {
  const pos = posAt(T, TC.careerStep(T.c));
  return `<li><span><b>${esc(T.def.name)}</b><small>${esc(T.c.team.name)}. ${esc(fullName(T.c.ath))}, season ${pos.season}.</small></span><span class="r"><button class="btn small go" data-open="${esc(T.code)}">Open</button></span></li>`;
}
/** @param {string} note @param {Team[]} list */
const entryHtml = (note, list) => `
    ${note ? `<p class="mp-note">${esc(note)}</p>` : ''}
    <p>One team, a runner each, on your own phones. Everyone sets their own week; the meets are raced together, live when you're on.</p>
    ${list.length ? `<ul class="pf-list lg-list">${list.map(teamLi).join('')}</ul>` : '<p class="muted">You aren\'t on a team yet.</p>'}
    <div class="grid2">
      <div><h3>New team</h3><p class="muted mpc-small">You pick the school and when the week moves on.</p><div class="btn-row"><button class="btn go" data-o="new" ${TC.loadTeams().list.length >= TC.MAX_TEAMS ? 'disabled' : ''}>Make a team</button></div></div>
      <div><h3>Join a team</h3><div class="mp-join-row"><input type="text" id="tc-code" maxlength="8" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Team code"><button class="btn" data-o="join">Join</button></div></div>
    </div>`;

/** @param {App} app @param {string} [note] */
export async function teamEntry(app, note = '') {
  net.view = { kind: 'entry', code: null };
  const back = () => { void toRaceFriends(app); };
  page(app, 'Team careers', '<p class="muted">Checking for an account…</p>', { back });
  const b = await backend(), me = await whoAmI();
  if (!b.kind) {
    const pg = page(app, 'Team careers', `<p>A team career needs everyone signed in, and you can't sign in from this copy of the game.</p>
      <p>A shared career works on one device: two to four of you take turns.</p><div class="btn-row"><button class="btn go" data-o="shared">Shared career</button></div>`, { back });
    pg.onclick = async (e) => { if (hit(e, '[data-o=back]')) { back(); return; } if (hit(e, '[data-o=shared]')) { const { sharedEntry } = await import('./mpCareer.js'); sharedEntry(app); } };
    return;
  }
  if (!me) {
    const pg = page(app, 'Team careers', '<p>Sign in first, from your profile. Teams are kept with your account.</p><div class="btn-row"><button class="btn go" data-o="profile">Your profile</button></div>', { back });
    pg.onclick = (e) => { if (hit(e, '[data-o=back]')) { back(); return; } if (hit(e, '[data-o=profile]')) profilePage(app, { back: () => teamEntry(app) }); };
    return;
  }
  /** @type {Team[]} */
  const list = TC.loadTeams().list.filter((/** @type {Team} */ T) => T.uid === me.uid);
  const pg = page(app, 'Team careers', entryHtml(note, list), { back });
  pg.onkeydown = (e) => { if (e.key === 'Enter' && /** @type {HTMLElement} */ (e.target).id === 'tc-code') $opt('[data-o=join]', pg)?.click(); };
  pg.onclick = (e) => {
    const b2 = hit(e); if (!b2) return;
    if (b2.dataset.o === 'back') { back(); return; }
    if (b2.dataset.open) { const T = TC.teamByCode(b2.dataset.open); if (T) void openTeam(app, T); else void teamEntry(app); return; }
    if (b2.dataset.o === 'new') { newTeam(app); return; }
    if (b2.dataset.o !== 'join') return;
    const code = TC.cleanTeamCode(/** @type {HTMLInputElement | null} */ ($opt('#tc-code'))?.value);
    if (!code) { app.toast('A team code is six letters and numbers.'); return; }
    void joinPage(app, code);
  };
}
/** a link with ?team=CODE @param {App} app @param {string} raw */
export async function teamInvite(app, raw) {
  const code = TC.cleanTeamCode(raw);
  if (!code) return;
  const T = TC.teamByCode(code);
  if (T) { await openTeam(app, T); return; }
  const b = await backend();
  if (!b.kind || !(await whoAmI())) { await teamEntry(app, `You were sent an invitation to team ${code}.`); return; }
  await joinPage(app, code);
}

// --- your runner ---------------------------------------------------------------------------------------
/** @typedef {{ first: string, last: string, sex: K.Sex, talent: K.Talent, archetype: K.Archetype }} RunnerChoice */
const LOOKS = [{ skin: '#d19a6e', hair: '#2e211a' }, { skin: '#f1c9a5', hair: '#a06a3a' }, { skin: '#8d5a3b', hair: '#151515' }, { skin: '#e5b48f', hair: '#d4a55a' }];
/** @returns {RunnerChoice} */
function runnerState() {
  const pf = P.activeProfile(P.loadProfiles()), name = /** @type {string} */ (pf?.name ?? ''), [first, ...rest] = (name || 'Jordan Reyes').split(' ');
  return { first: first.slice(0, 16), last: (rest.join(' ') || 'Reyes').slice(0, 18), sex: 'F', talent: 'prospect', archetype: 'balanced' };
}
/** @param {RunnerChoice} r */
const runnerForm = (r) => `
  <div class="mpc-name"><input type="text" data-f="first" value="${esc(r.first)}" maxlength="16" aria-label="Runner's first name"><input type="text" data-f="last" value="${esc(r.last)}" maxlength="18" aria-label="Runner's last name"></div>
  <div class="seg small" data-k="sex"><button data-v="F" class="${r.sex === 'F' ? 'on' : ''}">Girls</button><button data-v="M" class="${r.sex === 'M' ? 'on' : ''}">Boys</button></div>
  <div class="seg small" data-k="talent">${Object.entries(TALENT).map(([k, t]) => `<button data-v="${k}" class="${r.talent === k ? 'on' : ''}">${t.label}</button>`).join('')}</div>
  <div class="chips small" data-k="archetype">${Object.entries(ARCHETYPES).map(([k, t]) => `<button class="chip ${r.archetype === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div>`;
/** the names typed in @param {RunnerChoice} r */
function readRunner(r) {
  for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('.tc [data-f]'))) {
    const k = i.dataset.f;
    if (k === 'first' || k === 'last') r[k] = i.value;
  }
}
/** a runner choice from the form's buttons @param {RunnerChoice} r @param {string | undefined} k @param {string} v */
function chooseRunner(r, k, v) {
  if (k === 'sex' && (v === 'F' || v === 'M')) r.sex = v;
  else if (k === 'talent' && Object.hasOwn(K.TALENT, v)) r.talent = /** @type {K.Talent} */ (v);
  else if (k === 'archetype' && Object.hasOwn(K.ARCHETYPES, v)) r.archetype = /** @type {K.Archetype} */ (v);
}
/** @param {RunnerChoice} r @param {number} k */
const runnerOpts = (r, k) => {
  const pf = P.activeProfile(P.loadProfiles());
  return { prof: pf?.id ?? null, first: r.first.trim() || 'Runner', last: r.last.trim() || 'Runner', sex: r.sex, talent: r.talent, archetype: r.archetype, tactic: /** @type {const} */ ('pack'), look: { ...LOOKS[k % LOOKS.length], hairStyle: r.sex === 'F' ? 'pony' : 'short', height: r.sex === 'F' ? 1.66 : 1.78 } };
};
/** @param {number} at minutes into the UTC day */
const localTime = (at) => new Date(Date.UTC(2000, 0, 1, 0, at)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** @param {TeamDef} def @param {string} [creator] */
function ruleText(def, creator = 'the creator') {
  return def.rule.kind === 'daily' ? `when everyone has set their week, or at ${localTime(def.rule.at)} each day` : `when everyone has set their week, or when ${creator} says go`;
}
/** @param {unknown} err */
const errText = (err) => /** @type {{ message?: string }} */ (err).message ?? 'That didn\'t work.';

/** @typedef {{ name: string, region: string, school: number, rule: 'daily' | 'manual', hour: number, seasons: 'track' | 'xc', r: RunnerChoice }} NewTeam */
/** @param {NewTeam} st */
const newTeamHtml = (st) => `
      <div class="mpc-new">
        <div class="mpc-opts">
          <div><label class="label" for="tc-name">Team name</label><input type="text" id="tc-name" maxlength="40" value="${esc(st.name)}" placeholder="The team's name" autocomplete="off"></div>
          <div><span class="label">Region</span><div class="seg" data-k="region">${Object.keys(REGIONS).map((r) => `<button data-v="${r}" class="${st.region === r ? 'on' : ''}">${r}</button>`).join('')}</div></div>
          <div><label class="label" for="tc-school">School</label><select id="tc-school">${SCHOOLS[st.region].map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select></div>
          <div><span class="label">The week moves on</span><div class="seg" data-k="rule"><button data-v="daily" class="${st.rule === 'daily' ? 'on' : ''}">At a set time</button><button data-v="manual" class="${st.rule === 'manual' ? 'on' : ''}">When I say go</button></div>
            ${st.rule === 'daily' ? `<label class="label" for="tc-hour" style="margin-top:8px">Each day at</label><select id="tc-hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === st.hour ? 'selected' : ''}>${esc(new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }))}</option>`).join('')}</select>` : ''}
            <p class="muted mpc-small">${st.rule === 'daily' ? 'Or sooner, when everyone has set their week. Anyone who hasn\'t gets the coach\'s plan.' : 'Or sooner, when everyone has set their week. You can move it on from the team page.'}</p></div>
          <div><span class="label">Seasons</span><div class="seg" data-k="seasons"><button data-v="track" class="${st.seasons === 'track' ? 'on' : ''}">Cross country and track</button><button data-v="xc" class="${st.seasons === 'xc' ? 'on' : ''}">Cross country only</button></div>
            <p class="muted mpc-small">${st.seasons === 'track' ? 'Each season has cross country, then indoor track where your school has it, then outdoor track. Everyone picks their own events.' : 'Cross country seasons only. You can add track later, from the next season.'}</p></div>
        </div>
        <div class="mpc-row"><div class="mpc-who"><b>You</b><span>Your runner</span></div>${runnerForm(st.r)}</div>
        <p class="muted mpc-small">High school first, then college and the pros together. Friends join with the team's code or a link.</p>
        <div class="q-go"><button class="btn go" id="tc-go">Make the team</button><span class="muted" id="tc-err"></span></div>
      </div>`;
/** @param {NewTeam} st @param {string | undefined} k @param {string} v */
function chooseTeam(st, k, v) {
  if (k === 'region') { st.region = v; st.school = 0; }
  if (k === 'rule') st.rule = v === 'manual' ? 'manual' : 'daily';
  if (k === 'seasons') st.seasons = v === 'xc' ? 'xc' : 'track';
  chooseRunner(st.r, k, v);
}
/** @param {App} app */
function newTeam(app) {
  /** @type {NewTeam} */
  const st = { name: '', region: 'Northeast', school: 0, rule: 'daily', hour: 20, seasons: 'track', r: runnerState() };
  const read = () => {
    st.name = /** @type {HTMLInputElement | null} */ ($opt('#tc-name'))?.value ?? st.name;
    const school = /** @type {HTMLSelectElement | null} */ ($opt('#tc-school')), hour = /** @type {HTMLSelectElement | null} */ ($opt('#tc-hour'));
    if (school) st.school = Number(school.value);
    if (hour) st.hour = Number(hour.value);
    readRunner(st.r);
  };
  const render = () => {
    const pg = page(app, 'New team', newTeamHtml(st), { back: () => teamEntry(app) });
    pg.onchange = (e) => { read(); const id = /** @type {HTMLElement} */ (e.target).id; if (id === 'tc-school' || id === 'tc-hour') render(); };
    pg.onclick = async (e) => {
      const b = hit(e); if (!b) return;
      if (b.dataset.o === 'back') { void teamEntry(app); return; }
      read();
      const g = b.closest('[data-k]');
      if (g instanceof HTMLElement && b.dataset.v) { chooseTeam(st, g.dataset.k, b.dataset.v); render(); return; }
      if (b.id !== 'tc-go') return;
      /** @type {HTMLButtonElement} */ (b).disabled = true;
      try { await makeTeam(app, st); } catch (err) { /** @type {HTMLButtonElement} */ (b).disabled = false; $('#tc-err').textContent = errText(err); }
    };
  };
  render();
}
/** @param {App} app @param {NewTeam} st */
async function makeTeam(app, st) {
  const me = await whoAmI(); if (!me) throw new Error('Sign in first.');
  if (TC.loadTeams().list.length >= TC.MAX_TEAMS) throw new Error('That is enough teams on this device.');
  const code = await TS.newTeamCode(TC.makeTeamCode);
  const d = new Date(); d.setHours(st.hour, 0, 0, 0);
  /** @type {Rule} */
  const rule = st.rule === 'daily' ? { kind: 'daily', at: d.getUTCHours() * 60 + d.getUTCMinutes() } : { kind: 'manual' };
  const def = tc.newTeamDef({ code, name: st.name.trim() || `${SCHOOLS[st.region][st.school][0]} friends`, region: st.region, school: st.school, track: st.seasons === 'track', rule });
  if (!def) throw new Error('That team could not be made. Try again.');
  const c = tc.startCareer(def, runnerOpts(st.r, 0), { uid: me.uid, g: 0 });
  const who = { uid: me.uid, owner: me.uid, def, c };
  /** @type {Team} */
  const T = { code, ...who, row: tc.newRow(who), rows: {}, at: 0, dirty: true };
  TC.addTeam(T);
  await sync(T);
  await openTeam(app, T, [{ title: 'Team made', lines: [{ t: `Send your friends the code ${code}, or the link on this page.`, k: 'good' }] }]);
}

/** the team behind a code, and whether there's room: an error's text otherwise @param {string} code @param {string} uid */
async function findTeam(code, uid) {
  /** @type {{ rows: Record<string, unknown>, owner: string | null }} */
  let got;
  try {
    await TS.joinTeam(code);
    got = await TS.getTeam(code);
  } catch (err) { return /** @type {{ status?: number }} */ (err).status === 404 ? 'No team with that code.' : errText(err); }
  const rows = cleanRows(got.rows, code);
  // the team: in the creator's row (on the relay the server says who that is; otherwise the first made)
  const owners = /** @type {[string, Row & { team: TeamDef & { created: number } }][]} */ (Object.entries(rows).filter(([u, r]) => r.team && (!got.owner || u === got.owner))).sort((a, b) => a[1].team.created - b[1].team.created);
  if (!owners.length) return 'No team with that code.';
  const [owner, orow] = owners[0], def = orow.team;
  const others = Object.entries(rows).filter(([u, r]) => u !== uid && !r.left && r.ath);
  if (others.length >= TC.MAX_MEMBERS) return 'That team is full.';
  return { rows, owner, def, others };
}
/** @param {TeamDef} def @param {Pos} pos @param {[string, Row][]} others @param {string} made @param {{ g: number, r: RunnerChoice }} o */
const joinHtml = (def, pos, others, made, { g, r }) => `
      <div class="mpc-new">
        <p>${esc(TC.teamFor(def, pos.tier, 'F').name)}, ${esc(def.region)}. Season ${pos.season} (${esc(LEVEL[pos.tier].toLowerCase())}), week ${pos.wi + 1}.${made ? ` Made by ${esc(made)}.` : ''}</p>
        ${others.length ? `<ul class="pf-list">${others.map(([, x]) => `<li><span>${esc(x.ath?.first)} ${esc(x.ath?.last)}<small>${esc(x.ath?.cls ?? '')}</small></span><span class="r">${x.ath?.sex === 'F' ? 'Girls' : 'Boys'}</span></li>`).join('')}</ul>` : ''}
        <p class="muted mpc-small">The week moves on ${esc(ruleText(def, made || 'the creator'))}.${g > 0 ? ' Your runner joins the team where it is now, having trained the weeks before.' : ''}</p>
        <div class="mpc-row"><div class="mpc-who"><b>You</b><span>Your runner</span></div>${runnerForm(r)}</div>
        <div class="q-go"><button class="btn go" id="tc-go">Join the team</button><span class="muted" id="tc-err"></span></div>
      </div>`;
/** @param {App} app @param {string} code */
async function joinPage(app, code) {
  const T0 = TC.teamByCode(code);
  if (T0) { await openTeam(app, T0); return; }
  page(app, 'Join a team', '<p class="muted">Looking for the team…</p>', { back: () => teamEntry(app) });
  const me = await whoAmI().catch((/** @type {unknown} */ err) => errText(err));
  if (typeof me === 'string') { await teamEntry(app, me); return; }
  if (!me) { await teamEntry(app, 'Sign in first, from your profile.'); return; }
  const found = await findTeam(code, me.uid);
  if (typeof found === 'string') { await teamEntry(app, found); return; }
  const { rows, owner, def, others } = found;
  const nm = await namesFor([owner]);
  /** @type {import('./teamNet.js').Clock} */
  const clk = tc.clock(def, rows, Date.now(), TC.allSheets(rows));
  const pos = tc.stepPos(def, clk.g), r = runnerState();
  const render = () => {
    const pg = page(app, def.name, joinHtml(def, pos, others, nm[owner], { g: clk.g, r }), { back: () => teamEntry(app), tag: 'Join a team', code: '' });
    pg.onchange = () => readRunner(r);
    pg.onclick = async (e) => {
      const b = hit(e); if (!b) return;
      if (b.dataset.o === 'back') { void teamEntry(app); return; }
      readRunner(r);
      const g = b.closest('[data-k]');
      if (g instanceof HTMLElement && b.dataset.v) { chooseRunner(r, g.dataset.k, b.dataset.v); render(); return; }
      if (b.id !== 'tc-go') return;
      if (TC.loadTeams().list.length >= TC.MAX_TEAMS) { $('#tc-err').textContent = 'That is enough teams on this device.'; return; }
      /** @type {HTMLButtonElement} */ (b).disabled = true; $('#tc-err').textContent = clk.g > 20 ? 'Training the weeks so far…' : '';
      await new Promise((ok) => setTimeout(ok, 30));
      try {
        const c = tc.startCareer(def, runnerOpts(r, others.length + 1), { uid: me.uid, g: clk.g });
        const who = { uid: me.uid, owner, def, c };
        /** @type {Team} */
        const T = { code, ...who, row: tc.newRow(who, { from: clk.g }), rows, at: Date.now(), dirty: true };
        TC.addTeam(T);
        await sync(T);
        await openTeam(app, T, [{ title: `Welcome to ${def.name}`, lines: [{ t: `${fullName(c.ath)}, ${K.classLabel(c).toLowerCase()} at ${c.team.name}.`, k: 'good' }] }]);
      } catch (err) { /** @type {HTMLButtonElement} */ (b).disabled = false; $('#tc-err').textContent = errText(err); }
    };
  };
  render();
}

// --- the team career: where you are, and what happens next ---------------------------------------------------
/** @param {App} app @param {Team} T @param {Flash[] | null} [flash] */
async function openTeam(app, T, flash = null) {
  setView('team', T);
  if (!net.netKind) backend().then((/** @type {{ kind: string | null }} */ b) => { net.netKind = b.kind; }).catch(() => {});
  setBookCareer(T.c);
  teamPage(app, T, flash, { syncing: true });
  await sync(T);
  if (isView('team', T)) step(app, T, flash);
}
/** @param {string} t */
const stepK = (t) => (/^(1st|2nd|3rd) |qualified|PR|career-best/i.test(t) && !/^Not/.test(t) ? 'good' : '');
/**
 * What catching up turned up: weeks set for you, and meets run.
 * @typedef {{ lines: { g: number, title: string, lines: string[], race?: Race, races?: { race: Race, ev: number | string }[] }[], auto: number[], need: Need | null }} CatchUp
 * @typedef {import('./screenTypes.js').Race & { divKey: string }} Race
 */
// Bring this member's career up to the team, then show what comes next: the week to set, race
// day, or the team page.
/** @param {App} app @param {Team} T @param {Flash[] | null} [flash] */
function step(app, T, flash = null) {
  const st = stateOf(T);
  setBookCareer(T.c);
  const out = /** @type {CatchUp} */ (tc.catchUp(T.c, st.def, { g: st.clk.g, sheets: st.sheets, rows: st.rows, uid: T.uid }));
  if (out.lines.length || out.auto.length) TC.refreshRow(T);
  const panels = [...(flash ?? [])];
  if (out.auto.length) panels.push({ title: 'While you were away', lines: [{ t: out.auto.length === 1 ? 'The computer set one week for you, on your plan.' : `The computer set ${out.auto.length} weeks for you, on your plan.` }] });
  for (const l of out.lines) {
    if (l.races) for (const x of l.races) keepRace(T, TC.sheetKey(l.g, x.race.divKey, x.ev), x.race);
    else if (l.race) keepRace(T, TC.sheetKey(l.g, l.race.divKey), l.race);
    panels.push({ title: l.title, lines: l.lines.map((t) => ({ t, k: stepK(t) })) });
  }
  if (T.dirty) void sync(T);
  if (out.need) { raceDay(app, T, out.need, panels); return; }
  teamPage(app, T, panels);
}

// the hub's extras on a week to set
/** @param {App} app @param {Team} T @param {TeamState} st @returns {import('./career.js').Turn} */
function hubExtras(app, T, st) {
  const pos = posAt(T, st.clk.g), meet = TC.meetAt(st.def, st.clk.g, T.c.sex);
  const n = st.clk.set.length + st.clk.waiting.length;
  return {
    allWeeks: true,
    head: `<div class="mpc-turn tc-strip"><b>${esc(st.def.name)}</b><span>Week ${pos.wi + 1}: ${st.clk.set.length} of ${n} have set their week. It moves on ${esc(dueText(st))}.</span><button class="btn small" data-act="tc-team">Team page</button></div>`,
    together: `<button class="btn go" data-act="tc-set" style="font-size:20px">Set my week</button><span class="muted mpc-small">${meet ? 'Then the meet, once the week moves on: raced live by whoever is on, the rest run by the computer.' : 'The team moves on when everyone has set theirs.'}</span>`,
    onAct(act) {
      if (act === 'tc-team') { step(app, T); return true; }
      if (act !== 'tc-set') return false;
      const g = stateOf(T).clk.g;
      const rep = TC.careerStep(T.c) === g ? TC.setWeek(T.c, g) : null;
      if (!rep) { step(app, T); return true; }
      TC.noteSet(T, g);
      const lines = [...TR.reportLines(T.c, rep), ...rep.events.map((t) => ({ t }))];
      const fl = [{ title: 'Week set', lines }];
      step(app, T, fl);
      void sync(T).then(() => { if (isView('team', T)) step(app, T, fl); });
      return true;
    },
  };
}
// Back to the team career from its hub: the week to set, or what comes next.
setTeamRoute((app, c, flash) => {
  /** @type {Team | null} */
  const T = TC.teamOfCareer(c);
  if (!T) { app.home(); return; }
  const st = stateOf(T);
  if (!c.over && TC.careerStep(c) === st.clk.g && (TC.linkOf(c)?.set ?? 0) < st.clk.g) { setView('hub', T); hub(app, c, flash, hubExtras(app, T, st)); return; }
  step(app, T, flash ? [flash] : null);
});
screens.step = step;
screens.teamPage = (app, T, flash) => teamPage(app, T, flash);

/** @param {number} h hours to go */
const inText = (h) => (h < 1 ? Math.max(1, Math.round(h * 60)) + ' min' : Math.round(h) + ' h');
/** when the week moves on @param {TeamState} st */
function dueText(st) {
  const due = st.clk.due;
  if (!isFinite(due)) return st.def.rule.kind === 'manual' ? 'when everyone has set theirs, or when the creator says go' : 'when everyone has set theirs';
  const h = (due - Date.now()) / 3600e3;
  const at = new Date(due).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `when everyone has set theirs, or at ${at}${h > 20 ? ' tomorrow' : ''}${h > 0 ? ` (in ${inText(h)})` : ''}`;
}
/** @type {Partial<Record<string, string>>} */
const DIV_SHORT = { hsG: 'Girls', hsB: 'Boys' };
/** @param {string} div */
const divShort = (div) => DIV_SHORT[div] ?? (DIVS[/** @type {DivKey} */ (div)].sex === 'F' ? 'Women' : 'Men');
/** @param {Team} T @param {string} u */
const runnerOf = (T, u) => (u === T.uid ? T.c.ath : /** @type {Partial<Record<string, Row>>} */ (T.rows)[u]?.ath);

/** @param {Row} r @param {boolean} set @param {boolean} wait */
function rosterTag(r, set, wait) {
  if (r.ath?.over) return '<span class="tag">Retired</span>';
  if (set) return '<span class="tag green">Set</span>';
  return wait ? '<span class="tag">Waiting</span>' : '';
}
/** @param {Team} T @param {TeamState} st @param {[string, Row][]} members */
function rosterHtml(T, st, members) {
  const on = new Set(online().map((p) => p.uid));
  return members.map(([u, r]) => {
    const e = runnerOf(T, u);
    return `<li class="${u === T.uid ? 'me' : ''}"><span>${esc(e?.first)} ${esc(e?.last)}${on.has(u) ? ' <i class="tc-on" title="On now"></i>' : ''}<small><span data-uname="${esc(u)}">${esc(nameCache[u] || '')}</span>${esc(r.ath?.cls ?? '')}${r.ath?.out ? ', out this week' : ''}</small></span><span class="r">${rosterTag(r, st.clk.set.includes(u), st.clk.waiting.includes(u))}</span></li>`;
  }).join('');
}
/** @param {Meet} m */
const meetWhere = (m) => {
  const c = courseOf(m.course);
  return (m.venue ? [m.venue.name, m.venue.place] : [c?.name, c?.place]).filter(Boolean).join(', ');
};
/** @param {boolean} needSet @param {boolean} mine @param {Career} c */
function setButton(needSet, mine, c) {
  if (needSet) return '<button class="btn go" data-o="set" style="font-size:20px">Set your week</button>';
  return mine && !c.over ? '<span class="selline">Your week is set.</span>' : '';
}
/** @param {TeamDef} def @param {Pos} pos @param {boolean} pick */
function collegeHtml(def, pos, pick) {
  if (pick) return `<div class="panel"><h3>College</h3><p class="muted mpc-small">The team goes to college together after senior year. Pick where, before the last week of senior year.</p><div class="mp-join-row tc-college"><select id="tc-col" aria-label="College">${TC.collegeChoices().map((/** @type {{ id: string, name: string }} */ p) => `<option value="${esc(p.id)}" ${p.id === TC.collegeOf(def) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="btn" data-o="college">Save</button></div></div>`;
  return pos.season === 4 ? `<p class="muted">After senior year the team goes to ${esc(TC.collegeProg(def).name)} together.</p>` : '';
}

/** @typedef {import('../game/teamRace.js').DivResult} DivResult a division's result at a meet */
/** @typedef {import('../game/teamRace.js').MeetRow} MeetRow a meet on the team page */
/** @param {DivResult | undefined} r */
const xcDiv = (r) => (r && 'tp' in r ? r : undefined);
/** @param {DivResult | undefined} r */
const trackDiv = (r) => (r && 'races' in r ? r : undefined);
/** @template R @param {R | undefined} r @param {MeetRow} x @param {number} now @param {(r: R) => string} cell @param {string} none */
const divCell = (r, x, now, cell, none) => {
  if (r) return cell(r);
  return x.g < now ? `<span class="muted">${none}</span>` : '';
};
/** a cross country meet: each division's team place, and yours @param {Team} T @param {MeetRow} x @param {string[]} divs @param {string} myDiv @param {number} now */
function xcRow(T, x, divs, myDiv, now) {
  const my = xcDiv(x.divs[myDiv])?.m[T.uid];
  return `<tr class="${x.g === now ? 'me' : ''}"><td class="opt">${x.week}</td><td>${esc(x.name)}${x.needs ? '<small class="muted tc-of"> qualifier needed</small>' : ''}</td>${divs.map((d) => `<td class="r">${divCell(xcDiv(x.divs[d]), x, now, (r) => `${ordinal(r.tp)}<small class="muted tc-of"> of ${r.nt}${r.live ? ', live' : ''}</small>`, 'Not yet')}</td>`).join('')}<td class="r">${my ? `${ordinal(my[0])}<small class="muted"> ${fmtTime(my[1] / 100)}</small>` : ''}</td></tr>`;
}
// a track meet on the team page: how many of the team raced, and your races
/** @param {Team} T @param {MeetRow} x @param {string[]} divs @param {string} myDiv @param {number} now */
function trackRow(T, x, divs, myDiv, now) {
  const mine = (trackDiv(x.divs[myDiv])?.races ?? []).filter((q) => q.uid === T.uid);
  /** @param {import('../game/teamRace.js').TrackDiv} r */
  const raced = (r) => `${new Set(r.races.map((q) => q.uid)).size} raced<small class="muted tc-of"> ${r.races.length} race${r.races.length === 1 ? '' : 's'}</small>`;
  return `<tr class="${x.g === now ? 'me' : ''}"><td class="opt">${x.week}</td><td>${esc(x.name)}<small class="muted tc-of"> ${esc(PART_NAME[x.part].toLowerCase())}</small></td>${divs.map((d) => `<td class="r">${divCell(trackDiv(x.divs[d]), x, now, raced, 'None')}</td>`).join('')}<td class="r">${mine.map((q) => `${ordinal(q.place)}<small class="muted"> ${esc(evName(q.ev))}</small>`).join('<br>')}</td></tr>`;
}
/**
 * A member's season on the team page.
 * @typedef {{ uid: string, e?: { first: string, last: string, cls?: string, ovr?: number } | null, races: number, best: number, w: number, l: number,
 *   res: { meet: string, live?: boolean, place: number, of: number, time: number }[] }} Standing
 */
/** @param {Team} T @param {Standing} x */
function standingRows(T, x) {
  const e = runnerOf(T, x.uid) ?? x.e;
  return `<tr class="${x.uid === T.uid ? 'me' : ''} tc-row" data-who="${esc(x.uid)}"><td><button class="linkish" data-who="${esc(x.uid)}">${esc(e?.first ?? '')} ${esc(e?.last ?? '')}</button><small class="muted"> ${esc(x.e?.cls ?? '')}</small></td><td class="r opt">${x.e?.ovr ?? ''}</td><td class="r">${x.races}</td><td class="r">${x.best ? ordinal(x.best) : '—'}</td><td class="r">${x.w}–${x.l}</td></tr><tr class="tc-detail" data-for="${esc(x.uid)}" hidden><td colspan="5">${x.res.length ? `<ul class="pf-list">${x.res.map((q) => `<li><span>${esc(q.meet)}<small>${q.live ? 'Live' : 'Simulated'}</small></span><span class="r">${ordinal(q.place)} of ${q.of}<small>${fmtTime(q.time)}</small></span></li>`).join('')}</ul>` : '<span class="muted">No races yet this season.</span>'}</td></tr>`;
}
/** @param {Team} T */
function inviteLink(T) {
  try { const u = new URL(location.href); u.search = '?team=' + T.code; u.hash = ''; return u.href; } catch { return ''; }
}

/**
 * Where the team is, as this member sees it.
 * @typedef {{ st: TeamState, def: TeamDef, g: number, now: number, pos: Pos, meet: Meet | null, mine: boolean, needSet: boolean,
 *   members: [string, Row][], isOwner: boolean }} TeamView
 */
/** @param {Team} T @returns {TeamView} */
function teamView(T) {
  const st = stateOf(T), def = st.def, now = st.clk.g, c = T.c, g = Math.min(now, TC.careerStep(c));
  const mine = TC.careerStep(c) === now;
  return {
    st, def, g, now, pos: tc.stepPos(def, g), mine, isOwner: T.uid === T.owner,
    meet: TC.meetAt(def, g, c.sex) ?? TC.meetAt(def, g, 'F') ?? TC.meetAt(def, g, 'M'),
    needSet: mine && (TC.linkOf(c)?.set ?? 0) < now && !c.over,
    members: Object.entries(st.rows).filter(([, r]) => !r.left && r.ath),
  };
}
/** the week card @param {Team} T @param {TeamView} V @param {boolean} syncing */
function weekHtml(T, { st, def, g, pos, meet, mine, needSet, members, isOwner }, syncing) {
  const c = T.c;
  return `<div class="week-card tc-week">
      <h3>${meet ? esc(meet.name) : 'Training week'}</h3>
      <div class="when">Season ${pos.season}${pos.part !== 'xc' ? `, ${esc(PART_NAME[pos.part].toLowerCase())}` : ''}, week ${pos.wi + 1} of ${tc.teamSchedule(def, pos.season, c.sex, pos.part).length}${meet ? ', race week' : ''}</div>
      <p class="muted" style="margin:4px 0 0">${meet ? `${esc(meetWhere(meet))}.` : nextMeetText(def, g, c.sex)} ${esc(c.team.name)}, ${esc(LEVEL[pos.tier].toLowerCase())}.</p>
      ${c.over ? '<p class="selline">Your career is over. The team goes on.</p>' : ''}
      <ul class="pf-list tc-roster">${rosterHtml(T, st, members)}</ul>
      <p class="muted mpc-small" style="margin-top:10px">The week moves on ${esc(dueText(st))}.${syncing ? ' Checking the team…' : ''}</p>
      <div class="btn-row" style="margin-top:12px">
        ${setButton(needSet, mine, c)}
        ${isOwner && st.clk.waiting.length ? '<button class="btn" data-o="go">Move the week on now</button>' : ''}
        <button class="btn small ghost" data-o="refresh">Refresh</button>
      </div>
    </div>`;
}

/** @param {App} app @param {Team} T @param {Flash[] | null} [flash] @param {{ syncing?: boolean }} [o] */
function teamPage(app, T, flash = null, { syncing = false } = {}) {
  if (net.view.kind !== 'live') setView('team', T);
  const V = teamView(T), { st, def, now, pos, members, isOwner } = V, c = T.c;
  /** @type {MeetRow[]} */
  const results = TC.seasonResults(def, st.sheets, pos.season);
  /** @type {Standing[]} */
  const table = TC.standings(def, st.sheets, st.rows, pos.season);
  const divs = [...new Set(members.map(([, r]) => /** @type {string} */ (TC.divOf(pos.tier, r.ath?.sex ?? 'M'))))].sort();
  const link = inviteLink(T), myDiv = /** @type {string} */ (TC.divOf(c.tier, c.sex));
  const pg = page(app, def.name, `
    ${panelsHtml(flash)}
    ${weekHtml(T, V, syncing)}
    ${trackPanel(T, def, pos, TC.oldMembers(st.rows), isOwner)}
    ${pos.tier === 'college' ? '<p class="muted mpc-small">Transfers aren\'t open in a team career: the team stays at one college. To race for another college, leave the team and start a career of your own.</p>' : ''}
    ${collegeHtml(def, pos, isOwner && TC.canPickCollege(def, now) && pos.season >= 3)}
    <div class="panel"><h3>Meets this season</h3><div class="tbl-wrap"><table class="res tc-res"><thead><tr><th class="opt">Wk</th><th>Meet</th>${divs.map((d) => `<th class="r">${divShort(d)}</th>`).join('')}<th class="r">You</th></tr></thead><tbody>
      ${results.map((x) => (x.part !== 'xc' ? trackRow : xcRow)(T, x, divs, myDiv, now)).join('')}
    </tbody></table></div></div>
    <div class="panel"><h3>The team this season</h3>
      <div class="tbl-wrap"><table class="res tc-table"><thead><tr><th>Runner</th><th class="r opt">OVR</th><th class="r">Races</th><th class="r">Best</th><th class="r" title="Times ahead of a teammate on the team, and behind">Teammates</th></tr></thead><tbody>
        ${table.map((x) => standingRows(T, x)).join('')}
      </tbody></table></div>
      <p class="muted pf-small">Tap a runner for their season. Teammates: how often they finished ahead of a teammate who plays, and behind.</p></div>
    <div class="panel"><h3>Invite friends</h3>
      <div class="mp-code lg-code"><span class="label">Team code</span><b class="lcd">${esc(T.code)}</b><small>Friends join from Race friends, Team career, or with the link.</small></div>
      ${link ? `<div class="mp-join-row tc-link"><input type="text" readonly value="${esc(link)}" aria-label="Invite link" id="tc-link"><button class="btn" data-o="copy">Copy</button></div>` : ''}
    </div>
    <div class="btn-row"><button class="btn small" data-o="runner">Your runner</button><button class="btn small ghost" data-o="leave">Leave the team</button></div>`, { back: () => { leaveRoom(); void teamEntry(app); }, code: T.code });
  pg.onclick = (e) => { const b = hit(e); if (b) void teamClick(app, T, b, V.needSet && b.dataset.o === 'set'); };
  void watchRoom(T, { g: TC.careerStep(c), div: myDiv, host: null });
  if (net.room) net.room.onChange = () => { if (isView('team', T) && $opt(`#scr-page.on .tc[data-code="${T.code}"]`)) markOnline(); };
  keepFresh(app, T);
  void namesFor(members.map(([u]) => u)).then(() => { for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.tc [data-uname]'))) { const n = nameCache[el.dataset.uname ?? '']; if (n && !el.textContent) el.textContent = n; } });
}

/** to the career's hub: to set the week, or to look at the runner @param {App} app @param {Team} T @param {boolean} toSet */
function openHub(app, T, toSet) {
  const s2 = stateOf(T), x = hubExtras(app, T, s2);
  setView('hub', T);
  if (toSet) { hub(app, T.c, null, x); return; }
  hub(app, T.c, null, { head: x.head, together: '<button class="btn go" data-act="tc-team" style="font-size:20px">Back to the team</button>', allWeeks: true, onAct: (a) => { if (a === 'tc-team' || /^(train|race|sim|t-)/.test(a ?? '')) { step(app, T); return true; } return false; } });
}
/** @param {App} app @param {Team} T @param {boolean} on @param {number} g */
async function setTrack(app, T, on, g) {
  if (TC.setTrack(T, on, g)) { await sync(T); app.toast(on ? 'Track seasons from next season.' : 'Cross country only.'); } else app.toast('That can\'t change now.');
  step(app, T);
}
/** @param {App} app */
async function copyLink(app) {
  const i = /** @type {HTMLInputElement} */ ($('#tc-link'));
  try { await navigator.clipboard.writeText(i.value); app.toast('Link copied.'); } catch { i.select(); app.toast('Copy the link from the box.'); }
}
/** the team page's buttons @param {App} app @param {Team} T @param {HTMLElement} b @param {boolean} toSet */
async function teamClick(app, T, b, toSet) {
  const o = b.dataset.o, g = stateOf(T).clk.g;
  if (o === 'back') { leaveRoom(); await teamEntry(app); return; }
  if (b.dataset.who) { const d = $opt(`.tc-detail[data-for="${CSS.escape(b.dataset.who)}"]`, $('#scr-page')); if (d) d.hidden = !d.hidden; return; }
  if (o === 'set' || o === 'runner') { openHub(app, T, toSet); return; }
  if (o === 'refresh') { /** @type {HTMLButtonElement} */ (b).disabled = true; await sync(T); step(app, T); return; }
  if (o === 'go') { TC.goNow(T, g); await sync(T); step(app, T, [{ title: 'Moved on', lines: [{ t: 'The week moved on. Anyone who hadn\'t set theirs gets their plan.' }] }]); return; }
  if (o === 'track-on' || o === 'track-off') { await setTrack(app, T, o === 'track-on', g); return; }
  if (o === 'college') { const pid = /** @type {HTMLSelectElement | null} */ ($opt('#tc-col'))?.value ?? ''; if (TC.pickCollege(T, pid, g)) { await sync(T); app.toast(`${TC.collegeProg(T.def).name} it is.`); } return; }
  if (o === 'copy') { await copyLink(app); return; }
  if (o === 'leave') leaveModal(app, T);
}
/** @param {App} app @param {Team} T */
function leaveModal(app, T) {
  const def = stateOf(T).def;
  const m = app.modal(`<h3>Leave ${esc(def.name)}?</h3><p>Your runner leaves the team and this device forgets the team career. The others carry on.${T.uid === T.owner ? ' The team stays where it is, so they can still invite friends.' : ''}</p><div class="btn-row"><button class="btn go" data-y="1">Leave</button><button class="btn" data-n="1">Stay</button></div>`);
  m.onclick = async (e2) => {
    if (hit(e2, '[data-y]')) {
      app.closeModal();
      try { await TS.putRow(T.code, TC.trimRow({ ...T.row, left: true })); if (T.uid !== T.owner) await TS.leaveTeam(T.code); } catch (err) { console.warn(err); }
      leaveRoom(); TC.dropTeam(T.code); await teamEntry(app, `You left ${def.name}.`);
    } else if (hit(e2, '[data-n]') || e2.target === m) app.closeModal();
  };
}
function markOnline() {
  const on = new Set(online().map((p) => p.uid));
  for (const li of document.querySelectorAll('.tc-roster li')) {
    const u = /** @type {HTMLElement | null} */ (li.querySelector('[data-uname]'))?.dataset.uname, dot = li.querySelector('.tc-on');
    if (u && on.has(u) && !dot) li.querySelector('span')?.insertAdjacentHTML('beforeend', ' <i class="tc-on" title="On now"></i>');
    else if (u && !on.has(u) && dot) dot.remove();
  }
}
// Keep the team page fresh while it is on screen: read the team again every 15 seconds.
/** @param {App} app @param {Team} T */
function keepFresh(app, T) {
  stopPoll();
  net.poll = window.setInterval(async () => {
    const here = () => net.view.code === T.code && (net.view.kind === 'live' || !!$opt(`#scr-page.on .tc[data-code="${T.code}"]`));
    const live = () => net.view.kind === 'live';
    if (!here()) { stopPoll(); if (!live()) leaveRoom(); return; }
    if (live()) return;
    const before = sig(T);
    await sync(T);
    if (here() && !live() && sig(T) !== before) step(app, T);
  }, 15000);
}
// track seasons: on or off, and who needs a newer game first
/** @param {Team} T @param {TeamDef} def @param {Pos} pos @param {string[]} old @param {boolean} isOwner */
function trackPanel(T, def, pos, old, isOwner) {
  const from = def.tk?.from ?? 0, on = !!def.tk;
  const who = old.map((u) => { const e = runnerOf(T, u); return e ? `${e.first} ${e.last}` : 'a teammate'; });
  const oldLine = old.length ? `<p class="muted mpc-small">${esc(who.join(', '))} ${old.length === 1 ? 'is' : 'are'} on an older version of the game. Ask them to reload it${on ? '' : ' before track can start'}.</p>` : '';
  if (on && from <= pos.season) return oldLine ? `<div class="panel"><h3>Track</h3>${oldLine}</div>` : '';
  if (!isOwner) return on ? `<p class="muted mpc-small">Track seasons start in season ${from}.</p>${oldLine}` : oldLine;
  return `<div class="panel"><h3>Track</h3><p class="muted mpc-small">${on ? `Track seasons start in season ${from}: indoor where there is one, then outdoor, after cross country.` : 'Cross country only. Add indoor and outdoor track seasons from next season.'}</p>${oldLine}
    <div class="btn-row">${on ? '<button class="btn small" data-o="track-off">Cross country only</button>' : `<button class="btn small" data-o="track-on" ${old.length ? 'disabled' : ''}>Add track seasons</button>`}</div></div>`;
}
/** @param {TeamDef} def @param {number} g @param {K.Sex} sex */
function nextMeetText(def, g, sex) {
  /** @type {Pos} */
  const pos = tc.stepPos(def, g);
  /** @type {import('./screenTypes.js').SchedEntry[]} */
  const s = tc.teamSchedule(def, pos.season, sex, pos.part);
  const nx = s.slice(pos.wi + 1).find((e) => e.type === 'meet');
  return nx ? `Next: ${esc(nx.meet.name)}, week ${nx.week}.` : 'The last week of the season.';
}
