// Team careers on screen (js/game/teamCareer.js): making a team, joining one with a code or a
// link, the team page, and setting your week. Race day is in teamLive.js; what the two share
// (the backend, the team's room) in teamNet.js.

import { keepTeam } from '../game/pastCareers.js';
import { esc, ordinal, fmtTime, stop } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import { REGIONS } from '../game/schedule.js';
import * as K from '../game/career.js';
import * as TC from '../game/teamCareer.js';
import * as P from '../game/profiles.js';
import { setBookCareer } from '../game/records.js';
import { backend, numberOf, whoAmI } from '../net/account.js';
import * as TS from '../net/teamStore.js';
import { hub, setTeamRoute } from './career.js';
import * as TR from './training.js';
import { profilePage } from './profile.js';
import { $, $opt, hit, courseOf, DIVS } from './screenTypes.js';
import { schoolPick } from './schoolPick.js';
import { ask, panel, tableHtml, segButtons, plural, BIG, part, partTabs, pickPart } from './pageKit.js';
import { noTag } from './playerNo.js';
import {
  LEVEL, nameCache, net, setView, isView, stopPoll, screens, stateOf, evName, keepRace, cleanRows, sync, namesFor, sig,
  watchRoom, leaveRoom, online, page, panelsHtml, tc,
} from './teamNet.js';
import { raceDay } from './teamLive.js';
import { runSteps } from './runOut.js';
import { lastSeasonPanel, pastSeasons, teamSeason } from './teamSeasons.js';
import { wireSeasons } from './seasons.js';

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
/** @typedef {{ first: string, last: string, sex: K.Sex, talent: K.Talent, archetype: K.Archetype }} RunnerChoice */
/** @typedef {{ name: string, region: string, school: number, rule: 'daily' | 'manual', hour: number, seasons: 'track' | 'xc', r: RunnerChoice }} NewTeam */
/** @typedef {import('../game/teamRace.js').DivResult} DivResult */
/** @typedef {import('../game/teamRace.js').MeetRow} MeetRow */
/** @typedef {{ uid: string, e?: { first: string, last: string, cls?: string, ovr?: number } | null, races: number, best: number, w: number, l: number, res: { meet: string, live?: boolean, place: number, of: number, time: number }[] }} Standing */
/** @typedef {{ lines: { g: number, title: string, lines: string[], race?: Race, races?: { race: Race, ev: number | string }[] }[], auto: number[], need: Need | null }} CatchUp */
/** @typedef {import('./screenTypes.js').Race & { divKey: string }} Race */

const SCHOOLS = /** @type {Record<string, [string, string, string, string][]>} */ (/** @type {unknown} */ (HS_TEAMS));
const PART_NAME = /** @type {Record<string, string>} */ (TC.PART_NAME);
const posAt = (/** @type {Team} */ T, /** @type {number} */ g) => /** @type {Pos} */ (tc.stepPos(T.def, g));
const toRaceFriends = async (/** @type {App} */ app) => { const { multiEntry } = await import('./lobby.js'); multiEntry(app); };
const errText = (/** @type {unknown} */ err) => /** @type {{ message?: string }} */ (err).message ?? "That didn't work.";

// --- the way in ----------------------------------------------------------------------------------------
/** @param {Team} T */
const teamLi = (T) => `<button class="pl-row" data-open="${esc(T.code)}"><span><b>${esc(T.def.name)}</b><small>${esc(T.c.team.name)}. ${esc(fullName(T.c.ath))}, season ${posAt(T, TC.careerStep(T.c)).season}</small></span></button>`;

/** @param {App} app @param {string} [note] */
export async function teamEntry(app, note = '') {
  net.view = { kind: 'entry', code: null }; tab = 'week';
  const back = () => { void toRaceFriends(app); };
  page(app, 'Team careers', '<div class="pl"><p class="pl-row">Checking for an account…</p></div>', { back });
  const b = await backend(), me = await whoAmI();
  if (!b.kind) {
    const pg = page(app, 'Team careers', `<div class="pl"><p class="pl-row">A team career needs everyone signed in, and you can't sign in from this copy of the game.</p><button class="pl-row" data-o="shared"><span><b>Shared career</b><small>Two to four of you take turns on this device</small></span></button></div>`, { back });
    pg.onclick = async (e) => { if (hit(e, '[data-o=back]')) { back(); return; } if (hit(e, '[data-o=shared]')) { const { sharedEntry } = await import('./mpCareer.js'); sharedEntry(app); } };
    return;
  }
  if (!me) {
    const pg = page(app, 'Team careers', '<div class="pl"><p class="pl-row">Sign in first, from your profile. Teams are kept with your account.</p><button class="pl-row" data-o="profile"><b>Your profile</b></button></div>', { back });
    pg.onclick = (e) => { if (hit(e, '[data-o=back]')) { back(); return; } if (hit(e, '[data-o=profile]')) profilePage(app, { back: () => teamEntry(app) }); };
    return;
  }
  const list = /** @type {Team[]} */ (TC.loadTeams().list.filter((/** @type {Team} */ T) => T.uid === me.uid));
  const pg = page(app, 'Team careers', `${note ? `<p class="mp-note">${esc(note)}</p>` : ''}
    <div class="g2"><div class="pl"><h3 class="pl-h">Your teams</h3>${list.map(teamLi).join('') || '<p class="pl-row">You aren\'t on a team yet.</p>'}</div>
      <div class="pl"><button class="pl-row" data-o="new" ${TC.loadTeams().list.length >= TC.MAX_TEAMS ? 'disabled' : ''}><span><b>Make a team</b><small>You pick the school and when the week moves on</small></span></button>
      <div class="pl-row in"><label for="tc-code"><b>Join a team</b></label><input type="text" id="tc-code" maxlength="8" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn go" data-o="join">Join</button></div></div>
    </div>`, { back });
  pg.onkeydown = (e) => { if (e.key === 'Enter' && /** @type {HTMLElement} */ (e.target).id === 'tc-code') $opt('[data-o=join]', pg)?.click(); };
  pg.onclick = (e) => {
    const b2 = hit(e); if (!b2) return;
    if (b2.dataset.o === 'back') return back();
    if (b2.dataset.open) { const T = TC.teamByCode(b2.dataset.open); void (T ? openTeam(app, T) : teamEntry(app)); return; }
    if (b2.dataset.o === 'new') return newTeam(app);
    if (b2.dataset.o !== 'join') return;
    const code = TC.cleanTeamCode(/** @type {HTMLInputElement | null} */ ($opt('#tc-code'))?.value);
    if (!code) app.toast('A team code is six letters and numbers.'); else void joinPage(app, code);
  };
}
/** @param {App} app @param {string} raw */
export async function teamInvite(app, raw) {
  const code = TC.cleanTeamCode(raw);
  if (!code) return;
  const T = TC.teamByCode(code);
  if (T) return openTeam(app, T);
  const b = await backend();
  if (!b.kind || !(await whoAmI())) return teamEntry(app, `You were sent an invitation to team ${code}.`);
  await joinPage(app, code);
}

// --- your runner ---------------------------------------------------------------------------------------
const LOOKS = [{ skin: '#d19a6e', hair: '#2e211a' }, { skin: '#f1c9a5', hair: '#a06a3a' }, { skin: '#8d5a3b', hair: '#151515' }, { skin: '#e5b48f', hair: '#d4a55a' }];
/** @returns {RunnerChoice} */
function runnerState() {
  return { ...P.runnerName(), sex: 'F', talent: 'prospect', archetype: 'balanced' };
}
/** @param {RunnerChoice} r */
const runnerForm = (r) => `<div class="mpc-name"><input type="text" data-f="first" value="${esc(r.first)}" maxlength="16" aria-label="Runner's first name"><input type="text" data-f="last" value="${esc(r.last)}" maxlength="18" aria-label="Runner's last name"></div>
  <div class="seg small" data-k="sex">${segButtons([['F', 'Girls'], ['M', 'Boys']], r.sex)}</div>
  <div class="seg small" data-k="talent">${segButtons(Object.entries(K.TALENT).map(([k, t]) => [k, t.label]), r.talent)}</div>
  <div class="chips small" data-k="archetype">${Object.entries(K.ARCHETYPES).map(([k, t]) => `<button class="chip ${r.archetype === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div>`;
/** @param {RunnerChoice} r */
function readRunner(r) {
  for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('.tc [data-f]'))) {
    const k = i.dataset.f; if (k === 'first' || k === 'last') r[k] = i.value;
  }
}
/** @param {RunnerChoice} r @param {string | undefined} k @param {string} v */
function chooseRunner(r, k, v) {
  if (k === 'sex' && (v === 'F' || v === 'M')) r.sex = v;
  else if (k === 'talent' && Object.hasOwn(K.TALENT, v)) r.talent = /** @type {K.Talent} */ (v);
  else if (k === 'archetype' && Object.hasOwn(K.ARCHETYPES, v)) r.archetype = /** @type {K.Archetype} */ (v);
}
/** @param {RunnerChoice} r @param {number} k */
const runnerOpts = (r, k) => ({
  prof: P.activeProfile(P.loadProfiles())?.id ?? null, first: r.first.trim() || 'Runner', last: r.last.trim() || 'Runner',
  sex: r.sex, talent: r.talent, archetype: r.archetype, tactic: /** @type {const} */ ('pack'),
  look: { ...LOOKS[k % LOOKS.length], hairStyle: r.sex === 'F' ? 'pony' : 'short', height: r.sex === 'F' ? 1.66 : 1.78 },
});
const localTime = (/** @type {number} */ at) => new Date(Date.UTC(2000, 0, 1, 0, at)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** @param {TeamDef} def @param {string} [creator] */
const ruleText = (def, creator = 'the creator') => (def.rule.kind === 'daily' ? `when everyone has set their week, or at ${localTime(def.rule.at)} each day` : `when everyone has set their week, or when ${creator} says go`);

/** @param {NewTeam} st */
const newTeamHtml = (st) => `<div class="mpc-new"><div class="g2"><div class="pl mpc-opts">
    <div><label class="label" for="tc-name">Team name</label><input type="text" id="tc-name" maxlength="40" value="${esc(st.name)}" placeholder="The team's name" autocomplete="off"></div>
    <div><span class="label">Region</span><div class="seg" data-k="region">${segButtons(Object.keys(REGIONS).map((r) => [r, r]), st.region)}</div></div>
    <div><label class="label" for="tc-school">School</label><select id="tc-school">${SCHOOLS[st.region].map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select></div>
    <div><span class="label">The week moves on</span><div class="seg" data-k="rule">${segButtons([['daily', 'At a set time'], ['manual', 'When I say go']], st.rule)}</div>
      ${st.rule === 'daily' ? `<label class="label" for="tc-hour" style="margin-top:8px">Each day at</label><select id="tc-hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === st.hour ? 'selected' : ''}>${esc(new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }))}</option>`).join('')}</select>` : ''}
      <p class="muted mpc-small">${st.rule === 'daily' ? "Or sooner, when everyone has set their week. Anyone who hasn't gets the coach's plan." : 'Or sooner, when everyone has set their week.'}</p></div>
    <div><span class="label">Seasons</span><div class="seg" data-k="seasons">${segButtons([['track', 'Cross country and track'], ['xc', 'Cross country only']], st.seasons)}</div></div>
  </div>
  <div class="pl mpc-rows"><h3 class="pl-h">Your runner</h3><div class="mpc-row">${runnerForm(st.r)}</div></div></div>
  <div class="q-go"><button class="btn go" id="tc-go">Make the team</button><span class="muted" id="tc-err"></span></div></div>`;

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
      if (b.dataset.o === 'back') return void teamEntry(app);
      read();
      const g = b.closest('[data-k]');
      if (g instanceof HTMLElement && b.dataset.v) {
        const k = g.dataset.k, v = b.dataset.v;
        if (k === 'region') { st.region = v; st.school = 0; }
        if (k === 'rule') st.rule = v === 'manual' ? 'manual' : 'daily';
        if (k === 'seasons') st.seasons = v === 'xc' ? 'xc' : 'track';
        chooseRunner(st.r, k, v); return render();
      }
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
  const code = await TS.newTeamCode(TC.makeTeamCode), d = new Date(); d.setHours(st.hour, 0, 0, 0);
  /** @type {Rule} */
  const rule = st.rule === 'daily' ? { kind: 'daily', at: d.getUTCHours() * 60 + d.getUTCMinutes() } : { kind: 'manual' };
  const def = tc.newTeamDef({ code, name: st.name.trim() || `${SCHOOLS[st.region][st.school][0]} friends`, region: st.region, school: st.school, track: st.seasons === 'track', rule });
  if (!def) throw new Error('That team could not be made. Try again.');
  const who = { uid: me.uid, owner: me.uid, def, c: tc.startCareer(def, runnerOpts(st.r, 0), { uid: me.uid, g: 0 }) };
  /** @type {Team} */
  const T = { code, ...who, row: tc.newRow(who), rows: {}, at: 0, dirty: true };
  TC.addTeam(T); await sync(T);
  await openTeam(app, T, [{ title: 'Team made', lines: [{ t: `Send your friends the code ${code}, or the link on this page.`, k: 'good' }] }]);
}

/** @param {string} code @param {string} uid */
async function findTeam(code, uid) {
  let got;
  // a look only: joining waits for "Join the team" (a look used to make you a member, filling the team with visitors)
  try { got = await TS.getTeam(code).catch(async (/** @type {{ status?: number }} */ err) => { if (err.status !== 403) throw err; await TS.joinTeam(code); return TS.getTeam(code); }); } // (403: an older server, members only)
  catch (err) { return /** @type {{ status?: number }} */ (err).status === 404 ? 'No team with that code.' : errText(err); }
  const rows = cleanRows(got.rows, code);
  const owners = /** @type {[string, Row & { team: TeamDef & { created: number } }][]} */ (Object.entries(rows).filter(([u, r]) => r.team && (!got.owner || u === got.owner))).sort((a, b) => a[1].team.created - b[1].team.created);
  if (!owners.length) return 'No team with that code.';
  const [owner, orow] = owners[0], others = Object.entries(rows).filter(([u, r]) => u !== uid && !r.left && r.ath);
  return others.length >= TC.MAX_MEMBERS ? 'That team is full.' : { rows, owner, def: orow.team, others };
}
/** @param {App} app @param {string} code */
async function joinPage(app, code) {
  const T0 = TC.teamByCode(code);
  if (T0) return openTeam(app, T0);
  page(app, 'Join a team', '<div class="pl"><p class="pl-row">Looking for the team…</p></div>', { back: () => teamEntry(app) });
  const me = await whoAmI().catch((/** @type {unknown} */ err) => errText(err));
  if (typeof me === 'string') return teamEntry(app, me);
  if (!me) return teamEntry(app, 'Sign in first, from your profile.');
  const found = await findTeam(code, me.uid);
  if (typeof found === 'string') return teamEntry(app, found);
  const { rows, owner, def, others } = found, had = rows[me.uid]?.ath && !rows[me.uid].left ? rows[me.uid].ath : null, nm = await namesFor([owner]), made = nm[owner];
  const clk = tc.clock(def, rows, Date.now(), TC.allSheets(rows)), pos = tc.stepPos(def, clk.g), r = runnerState();
  const render = () => {
    const pg = page(app, def.name, `<div class="mpc-new"><div class="g2"><div class="pl"><p class="pl-row">${esc(TC.teamFor(def, pos.tier, 'F').name)}, ${esc(def.region)}. Season ${pos.season} (${esc(LEVEL[pos.tier].toLowerCase())}), week ${pos.wi + 1}.${made ? ` Made by ${esc(made)}${noTag(numberOf(owner))}.` : ''}</p>
      ${others.length ? `<ul class="pf-list">${others.map(([, x]) => `<li><span>${esc(x.ath?.first)} ${esc(x.ath?.last)}<small>${esc(x.ath?.cls ?? '')}</small></span><span class="r">${x.ath?.sex === 'F' ? 'Girls' : 'Boys'}</span></li>`).join('')}</ul>` : ''}
      <p class="pl-note">The week moves on ${esc(ruleText(def, made || 'the creator'))}.${clk.g > 0 ? ' Your runner joins the team where it is now, having trained the weeks before.' : ''}${had ? ` <b>Your runner here is ${esc(had.first)} ${esc(had.last)}, on another device. Joining here starts a new one in their place.</b>` : ''}</p></div>
      <div class="pl mpc-rows"><h3 class="pl-h">Your runner</h3><div class="mpc-row">${runnerForm(r)}</div></div></div>
      <div class="q-go"><button class="btn go" id="tc-go">Join the team</button><span class="muted" id="tc-err"></span></div></div>`, { back: () => teamEntry(app), tag: 'Join a team', code: '' });
    pg.onchange = () => readRunner(r);
    pg.onclick = async (e) => {
      const b = hit(e); if (!b) return;
      if (b.dataset.o === 'back') return void teamEntry(app);
      readRunner(r);
      const g = b.closest('[data-k]');
      if (g instanceof HTMLElement && b.dataset.v) { chooseRunner(r, g.dataset.k, b.dataset.v); return render(); }
      if (b.id !== 'tc-go') return;
      if (TC.loadTeams().list.length >= TC.MAX_TEAMS) { $('#tc-err').textContent = 'That is enough teams on this device.'; return; }
      /** @type {HTMLButtonElement} */ (b).disabled = true; $('#tc-err').textContent = clk.g > 20 ? 'Training the weeks so far…' : '';
      await new Promise((ok) => setTimeout(ok, 30));
      let joined = false;
      try {
        await TS.joinTeam(code); joined = true;
        const c = tc.startCareer(def, runnerOpts(r, others.length + 1), { uid: me.uid, g: clk.g }), who = { uid: me.uid, owner, def, c };
        /** @type {Team} */
        const T = { code, ...who, row: tc.newRow(who, { from: clk.g }), rows, at: Date.now(), dirty: true, seen: pos.season - 1 };
        TC.addTeam(T); await sync(T);
        await openTeam(app, T, [{ title: `Welcome to ${def.name}`, lines: [{ t: `${fullName(c.ath)}, ${K.classLabel(c).toLowerCase()} at ${stop(c.team.name)}`, k: 'good' }] }]);
      } catch (err) {
        if (joined && !TC.teamByCode(code)) TS.leaveTeam(code).catch(() => {}); // (no runner made: don't keep a place)
        /** @type {HTMLButtonElement} */ (b).disabled = false; $('#tc-err').textContent = errText(err);
      }
    };
  };
  render();
}

// --- the team career: where you are, and what happens next ---------------------------------------------------
/** @param {App} app @param {Team} T @param {Flash[] | null} [flash] */
async function openTeam(app, T, flash = null) {
  setView('team', T);
  if (!net.netKind) backend().then((/** @type {{ kind: string | null }} */ b) => { net.netKind = b.kind; }).catch(() => {});
  setBookCareer(T.c); teamPage(app, T, flash, { syncing: true });
  await sync(T);
  if (isView('team', T)) step(app, T, flash);
}
const stepK = (/** @type {string} */ t) => (/^(1st|2nd|3rd) |qualified|PR|career-best/i.test(t) && !/^Not/.test(t) ? 'good' : '');
/** @param {App} app @param {Team} T @param {Flash[] | null} [flash] */
function step(app, T, flash = null) {
  const st = stateOf(T), from = TC.careerStep(T.c), was = net.view, before = sig(T); setBookCareer(T.c);
  const it = /** @type {Generator<unknown, CatchUp>} */ (tc.catchUpSteps(T.c, st.def, { g: st.clk.g, sheets: st.sheets, rows: st.rows, uid: T.uid }));
  setView('live', T); // (nothing else changes the page behind the card, nor starts this again: as simulateNow, teamLive.js)
  runSteps(app, 'Catching up with the team', it, () => (TC.careerStep(T.c) - from) / Math.max(1, st.clk.g - from), (out, waited) => {
    net.view = was;
    // (the team's news came in behind the card, and what asked for it was turned away)
    if (waited && !out.need && sig(T) !== before) { caughtUp(app, T, out, flash, true); return; }
    caughtUp(app, T, out, flash);
  });
}
/** What the weeks caught up on say, and the page they lead to. @param {App} app @param {Team} T @param {CatchUp} out @param {Flash[] | null} flash @param {boolean} [more] the team has moved on meanwhile: on with it */
function caughtUp(app, T, out, flash, more = false) {
  if (out.lines.length || out.auto.length) TC.refreshRow(T);
  const panels = [...(flash ?? [])];
  if (out.auto.length) panels.push({ title: 'While you were away', lines: [{ t: out.auto.length === 1 ? 'The computer set one week for you, on your plan.' : `The computer set ${out.auto.length} weeks for you, on your plan.` }] });
  for (const l of out.lines) {
    if (l.races) for (const x of l.races) keepRace(T, TC.sheetKey(l.g, x.race.divKey, x.ev), x.race);
    else if (l.race) keepRace(T, TC.sheetKey(l.g, l.race.divKey), l.race);
    panels.push({ title: l.title, lines: l.lines.map((t) => ({ t, k: stepK(t) })) });
  }
  if (more) { step(app, T, panels); return; }
  if (T.dirty) void sync(T);
  if (out.need) { raceDay(app, T, out.need, panels); return; }
  teamPage(app, T, panels);
}

/** @param {App} app @param {Team} T @param {TeamState} st @returns {import('./career.js').Turn} */
function hubExtras(app, T, st) {
  const pos = posAt(T, st.clk.g), n = st.clk.set.length + st.clk.waiting.length;
  return {
    allWeeks: true,
    head: `<div class="mpc-turn tc-strip"><b>${esc(st.def.name)}</b><span>Week ${pos.wi + 1}: ${st.clk.set.length} of ${n} have set their week. It moves on ${esc(dueText(st))}.</span><button class="btn small" data-act="tc-team">Team page</button></div>`,
    together: `<button class="btn go" data-act="tc-set" ${BIG}>Set my week</button>`,
    onAct(act) {
      if (act === 'tc-team') { step(app, T); return true; }
      if (act !== 'tc-set') return false;
      const g = stateOf(T).clk.g, rep = TC.careerStep(T.c) === g ? TC.setWeek(T.c, g) : null;
      if (!rep) { step(app, T); return true; }
      TC.noteSet(T, g);
      const fl = [{ title: 'Week set', lines: [...TR.reportLines(T.c, rep), ...rep.events.map((t) => ({ t }))] }];
      step(app, T, fl);
      void sync(T).then(() => { if (isView('team', T)) step(app, T, fl); });
      return true;
    },
  };
}
setTeamRoute((app, c, flash) => {
  const T = /** @type {Team | null} */ (TC.teamOfCareer(c));
  if (!T) { app.home(); return; }
  const st = stateOf(T);
  if (!c.over && TC.careerStep(c) === st.clk.g && (TC.linkOf(c)?.set ?? 0) < st.clk.g) { setView('hub', T); hub(app, c, flash, hubExtras(app, T, st)); return; }
  step(app, T, flash ? [flash] : null);
});
screens.step = step;
screens.teamPage = (app, T, flash) => teamPage(app, T, flash);

const inText = (/** @type {number} */ h) => (h < 1 ? Math.max(1, Math.round(h * 60)) + ' min' : Math.round(h) + ' h');
/** @param {TeamState} st */
function dueText(st) {
  const due = st.clk.due;
  if (!isFinite(due)) return st.def.rule.kind === 'manual' ? 'when everyone has set theirs, or when the creator says go' : 'when everyone has set theirs';
  const h = (due - Date.now()) / 3600e3, at = new Date(due).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `when everyone has set theirs, or at ${at}${h > 20 ? ' tomorrow' : ''}${h > 0 ? ` (in ${inText(h)})` : ''}`;
}
/** @type {Partial<Record<string, string>>} */
const DIV_SHORT = { hsG: 'Girls', hsB: 'Boys' };
const divShort = (/** @type {string} */ div) => DIV_SHORT[div] ?? (DIVS[/** @type {DivKey} */ (div)].sex === 'F' ? 'Women' : 'Men');
const runnerOf = (/** @type {Team} */ T, /** @type {string} */ u) => (u === T.uid ? T.c.ath : /** @type {Partial<Record<string, Row>>} */ (T.rows)[u]?.ath);
/** @param {Row} r @param {boolean} set @param {boolean} wait */
function rosterTag(r, set, wait) { if (r.ath?.over) return '<span class="tag">Retired</span>'; if (set) return '<span class="tag green">Set</span>'; return wait ? '<span class="tag">Waiting</span>' : ''; }
/** @param {Meet} m */
const meetWhere = (m) => { const c = courseOf(m.course); return (m.venue ? [m.venue.name, m.venue.place] : [c?.name, c?.place]).filter(Boolean).join(', '); };
/** @param {boolean} needSet @param {boolean} mine @param {Career} c */
function setButton(needSet, mine, c) { if (needSet) return `<button class="btn go" data-o="set" ${BIG}>Set your week</button>`; return mine && !c.over ? '<span class="selline">Your week is set.</span>' : ''; }
/** @param {TeamDef} def @param {Pos} pos @param {boolean} pick */
function collegeHtml(def, pos, pick) {
  if (pick) return panel('College', `<p class="muted mpc-small">Pick before the last week of senior year.</p><div class="pk-own"><b>${esc(TC.collegeProg(def).name)}</b><button class="btn" data-o="college">Change college</button></div>`);
  return pos.season === 4 ? `<p class="muted">After senior year the team goes to ${esc(TC.collegeProg(def).name)} together.</p>` : '';
}

const xcDiv = (/** @type {DivResult | undefined} */ r) => (r && 'tp' in r ? r : undefined);
const trackDiv = (/** @type {DivResult | undefined} */ r) => (r && 'races' in r ? r : undefined);
/** @template R @param {R | undefined} r @param {MeetRow} x @param {number} now @param {(r: R) => string} cell @param {string} none */
function divCell(r, x, now, cell, none) { if (r) return cell(r); return x.g < now ? `<span class="muted">${none}</span>` : ''; }
/** @param {Team} T @param {MeetRow} x @param {string[]} divs @param {string} myDiv @param {number} now */
function xcRow(T, x, divs, myDiv, now) {
  const my = xcDiv(x.divs[myDiv])?.m[T.uid];
  return `<tr class="${x.g === now ? 'me' : ''}"><td class="opt">${x.week}</td><td>${esc(x.name)}${x.needs ? '<small class="muted tc-of"> qualifier needed</small>' : ''}</td>${divs.map((d) => `<td class="r">${x.out.includes(d) ? '<span class="muted">DNQ</span>' : divCell(xcDiv(x.divs[d]), x, now, (r) => `${ordinal(r.tp)}<small class="muted tc-of"> of ${r.nt}${r.live ? ', live' : ''}</small>`, 'Not yet')}</td>`).join('')}<td class="r">${my ? `${ordinal(my[0])}<small class="muted"> ${fmtTime(my[1] / 100)}</small>` : ''}</td></tr>`;
}
/** @param {Team} T @param {MeetRow} x @param {string[]} divs @param {string} myDiv @param {number} now */
function trackRow(T, x, divs, myDiv, now) {
  const mine = (trackDiv(x.divs[myDiv])?.races ?? []).filter((q) => q.uid === T.uid);
  const raced = (/** @type {import('../game/teamRace.js').TrackDiv} */ r) => { const k = new Set(r.races.map((q) => q.uid)).size; return `${k} raced${r.races.length > k ? `<small class="muted tc-of">, ${plural(r.races.length, 'race')}</small>` : ''}`; };
  return `<tr class="${x.g === now ? 'me' : ''}"><td class="opt">${x.week}</td><td>${esc(x.name)}${/indoor/i.test(x.name) ? '' : `<small class="muted tc-of"> ${esc(PART_NAME[x.part].toLowerCase())}</small>`}</td>${divs.map((d) => `<td class="r">${x.out.includes(d) ? '<span class="muted">DNQ</span>' : divCell(trackDiv(x.divs[d]), x, now, raced, 'None')}</td>`).join('')}<td class="r">${mine.map((q) => `${ordinal(q.place)}<small class="muted"> ${esc(evName(q.ev))}</small>`).join('<br>')}</td></tr>`;
}
/** @param {Team} T @param {Standing} x */
function standingRows(T, x) {
  const e = runnerOf(T, x.uid) ?? x.e;
  return `<tr class="${x.uid === T.uid ? 'me' : ''} tc-row" data-who="${esc(x.uid)}"><td><button class="linkish" data-who="${esc(x.uid)}">${esc(e?.first ?? '')} ${esc(e?.last ?? '')}</button><small class="muted"> ${esc(x.e?.cls ?? '')}</small></td><td class="r opt">${x.e?.ovr ?? ''}</td><td class="r">${x.races}</td><td class="r">${x.best ? ordinal(x.best) : '—'}</td><td class="r">${x.w}–${x.l}</td></tr><tr class="tc-detail" data-for="${esc(x.uid)}" hidden><td colspan="5">${x.res.length ? `<ul class="pf-list">${x.res.map((q) => `<li><span>${esc(q.meet)}<small>${q.live ? 'Live' : 'Simulated'}</small></span><span class="r">${ordinal(q.place)} of ${q.of}<small>${fmtTime(q.time)}</small></span></li>`).join('')}</ul>` : '<span class="muted">No races yet this season.</span>'}</td></tr>`;
}
const inviteLink = (/** @type {Team} */ T) => { try { const u = new URL(location.href); u.search = '?team=' + T.code; u.hash = ''; return u.href; } catch { return ''; } };

/** the part of the page a phone shows */
let tab = 'week';
/** @param {App} app @param {Team} T @param {Flash[] | null} [flash] @param {{ syncing?: boolean }} [o] */
function teamPage(app, T, flash = null, { syncing = false } = {}) {
  if (net.view.kind !== 'live') setView('team', T);
  const st = stateOf(T); TC.keepSeasons(T, st);
  const def = st.def, now = st.clk.g, c = T.c, g = Math.min(now, TC.careerStep(c)), mine = TC.careerStep(c) === now;
  const pos = tc.stepPos(def, g), isOwner = T.uid === T.owner, needSet = mine && (TC.linkOf(c)?.set ?? 0) < now && !c.over;
  const members = Object.entries(st.rows).filter(([, r]) => !r.left && r.ath);
  const results = /** @type {MeetRow[]} */ (TC.seasonResults(def, st.sheets, pos.season, st.rows));
  const table = /** @type {Standing[]} */ (TC.standings(def, st.sheets, st.rows, pos.season));
  const divs = [...new Set(members.map(([, r]) => /** @type {string} */ (TC.divOf(pos.tier, r.ath?.sex ?? 'M'))))].sort();
  const none = (/** @type {number} */ k) => divs.length > 0 && divs.every((d) => TC.nobodyIn(def, st.sheets, k, /** @type {DivKey} */ (d), st.rows)); // (a championship nobody here got to)
  const meet = none(g) ? null : TC.meetAt(def, g, c.sex) ?? TC.meetAt(def, g, 'F') ?? TC.meetAt(def, g, 'M');
  const link = inviteLink(T), myDiv = /** @type {string} */ (TC.divOf(c.tier, c.sex)), on = new Set(online().map((p) => p.uid));
  const roster = members.map(([u, r]) => { const e = runnerOf(T, u); return `<li class="${u === T.uid ? 'me' : ''}"><span>${esc(e?.first)} ${esc(e?.last)}${on.has(u) ? ' <i class="tc-on" title="On now"></i>' : ''}<small><span data-uname="${esc(u)}">${esc(nameCache[u] || '')}${noTag(numberOf(u))}</span>${esc(r.ath?.cls ?? '')}${r.ath?.out ? ', out this week' : ''}</small></span><span class="r">${rosterTag(r, st.clk.set.includes(u), st.clk.waiting.includes(u))}</span></li>`; }).join('');
  const s = tc.teamSchedule(def, pos.season, c.sex, pos.part), nx = s.find((e, i) => i > pos.wi && e.type === 'meet' && !none(g + i - pos.wi));
  const last = pos.wi + 1 >= s.length ? 'The last week of the season.' : 'No more meets this season.', nextTxt = nx?.type === 'meet' ? `Next: ${esc(nx.meet.name)}, week ${nx.week}.` : last;
  const wkCard = `<div class="week-card tc-week"><h3>${meet ? esc(meet.name) : 'Training week'}</h3>
    <div class="when">Season ${pos.season}${pos.part !== 'xc' ? `, ${esc(PART_NAME[pos.part].toLowerCase())}` : ''}, week ${pos.wi + 1} of ${s.length}${meet ? ', race week' : ''}</div>
    <p class="muted" style="margin:4px 0 0">${meet ? `${esc(meetWhere(meet))}.` : nextTxt} ${esc(c.team.name)}, ${esc(LEVEL[pos.tier].toLowerCase())}.</p>
    ${c.over ? '<p class="selline">Your career is over. The team goes on.</p>' : ''}<ul class="pf-list tc-roster">${roster}</ul>
    <p class="muted mpc-small" style="margin-top:10px">The week moves on ${esc(dueText(st))}.${syncing ? ' Checking the team…' : ''}</p>
    <div class="btn-row" style="margin-top:12px">${setButton(needSet, mine, c)}${isOwner && st.clk.waiting.length ? '<button class="btn" data-o="go">Move the week on now</button>' : ''}<button class="btn small ghost" data-o="refresh">Refresh</button></div></div>`;
  /** @type {(string | [string, string])[]} */
  const mCols = [['Wk', 'class="opt"'], 'Meet', ...divs.map((d) => /** @type {[string, string]} */ ([divShort(d), 'class="r"'])), ['You', 'class="r"']];
  const sCols = /** @type {(string | [string, string])[]} */ (['Runner', ['OVR', 'class="r opt"'], ['Races', 'class="r"'], ['Best', 'class="r"'], ['Teammates', 'class="r" title="Times ahead of a teammate on the team, and behind"']]);
  const invite = panel('Invite friends', `<div class="mp-code lg-code"><span class="label">Team code</span><b class="lcd">${esc(T.code)}</b><small>Friends join from Race friends, Team career, or with the link.</small></div>${link ? `<div class="mp-join-row tc-link"><input type="text" readonly value="${esc(link)}" aria-label="Invite link" id="tc-link"><button class="btn" data-o="copy">Copy</button></div>` : ''}`);
  const pg = page(app, def.name, `${panelsHtml(flash)}${lastSeasonPanel(T, pos.season)}${partTabs([['week', 'Week'], ['meets', 'Meets'], ['team', 'Season'], ['more', 'Team']], tab)}<div class="g2"><div><div ${part('week', tab)}>${wkCard}</div><div ${part('more', tab)}>${trackPanel(T, def, pos, TC.oldMembers(st.rows), isOwner)}
    ${pos.tier === 'college' ? "<p class=\"muted mpc-small\">Transfers aren't open in a team career: the team stays at one college. To race for another college, leave the team and start a career of your own.</p>" : ''}
    ${collegeHtml(def, pos, isOwner && TC.canPickCollege(def, now) && pos.season >= 3)}
    ${invite}</div></div><div><div ${part('meets', tab)}>${panel('Meets this season', tableHtml(mCols, results.map((x) => (x.part !== 'xc' ? trackRow : xcRow)(T, x, divs, myDiv, now)).join(''), 'res tc-res'))}</div>
    <div ${part('team', tab)}>${panel('The team this season', `${tableHtml(sCols, table.map((x) => standingRows(T, x)).join(''), 'res tc-table')}<p class="muted pf-small">Teammates: times ahead of and behind a teammate who plays.</p>`)}
    ${pastSeasons(T, pos.season)}</div></div></div>
    <div class="r-end"><button class="lk-a" data-o="runner">Your runner</button><button class="lk-a" data-o="leave">Leave the team</button></div>`, { back: () => { leaveRoom(); void teamEntry(app); }, code: T.code });
  pg.onclick = (e) => { const b = hit(e); if (b?.dataset.pt) { tab = b.dataset.pt; pickPart(b); return; } if (b) void teamClick(app, T, b, needSet && b.dataset.o === 'set'); };
  wireSeasons((n) => teamSeason(T, n));
  void watchRoom(T, { g: TC.careerStep(c), div: myDiv, host: null });
  if (net.room) net.room.onChange = () => { if (isView('team', T) && $opt(`#scr-page.on .tc[data-code="${T.code}"]`)) markOnline(); };
  keepFresh(app, T);
  void namesFor(members.map(([u]) => u)).then(() => { for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.tc [data-uname]'))) { const n = nameCache[el.dataset.uname ?? '']; if (n && !el.textContent) el.innerHTML = esc(n) + noTag(numberOf(el.dataset.uname ?? '')); } });
}

/** @param {App} app @param {Team} T @param {boolean} toSet */
function openHub(app, T, toSet) {
  const x = hubExtras(app, T, stateOf(T)); setView('hub', T);
  if (toSet) return hub(app, T.c, null, x);
  hub(app, T.c, null, { head: x.head, together: `<button class="btn go" data-act="tc-team" ${BIG}>Back to the team</button>`, allWeeks: true, onAct: (a) => { if (a === 'tc-team' || /^(train|race|sim|t-)/.test(a ?? '')) { step(app, T); return true; } return false; } });
}
/** @param {App} app @param {Team} T @param {HTMLElement} b @param {boolean} toSet */
async function teamClick(app, T, b, toSet) {
  const o = b.dataset.o, g = stateOf(T).clk.g;
  if (o === 'back') { leaveRoom(); return teamEntry(app); }
  if (b.dataset.who) { const d = $opt(`.tc-detail[data-for="${CSS.escape(b.dataset.who)}"]`, $('#scr-page')); if (d) d.hidden = !d.hidden; return; }
  if (o === 'set' || o === 'runner') return openHub(app, T, toSet);
  if (o === 'seen') { TC.sawSeason(T, tc.stepPos(stateOf(T).def, Math.min(g, TC.careerStep(T.c))).season - 1); return step(app, T); }
  if (o === 'refresh') { /** @type {HTMLButtonElement} */ (b).disabled = true; await sync(T); return step(app, T); }
  if (o === 'go') { TC.goNow(T, g); await sync(T); return step(app, T, [{ title: 'Moved on', lines: [{ t: "The week moved on. Anyone who hadn't set theirs gets their plan." }] }]); }
  if (o === 'track-on' || o === 'track-off') { const on = o === 'track-on'; if (TC.setTrack(T, on, g)) { await sync(T); app.toast(on ? 'Track seasons from next season.' : 'Cross country only.'); } else app.toast("That can't change now."); return step(app, T); }
  if (o === 'college') {
    const can = new Set(TC.collegeChoices(stateOf(T).def).map((p) => p.id)), again = () => step(app, T);
    leaveRoom();
    return schoolPick(app, { kind: 'team', title: 'Pick a college', lead: 'For the whole team, men and women.', back: 'The team', sex: T.c.sex, bothSexes: true, divs: 'four', ok: (p) => can.has(p.id), onBack: again,
      onPick: async (p) => { const ok = TC.pickCollege(T, p.id, stateOf(T).clk.g); if (ok) await sync(T); again(); app.toast(ok ? `${TC.collegeProg(T.def).name} it is.` : "That can't change now."); } });
  }
  if (o === 'copy') { const i = /** @type {HTMLInputElement} */ ($('#tc-link')); try { await navigator.clipboard.writeText(i.value); app.toast('Link copied.'); } catch { i.select(); app.toast('Copy the link from the box.'); } return; }
  if (o === 'leave') {
    const def = stateOf(T).def;
    ask(app, `<h3>Leave ${esc(def.name)}?</h3><p>Your runner leaves the team and this device forgets the team career. Your results stay under Past careers on the menu. The others carry on.${T.uid === T.owner ? ' The team stays where it is, so they can still invite friends.' : ''}</p>`, ['Leave', 'Stay'], async () => {
      try { await TS.putRow(T.code, TC.trimRow({ ...T.row, left: true })); if (T.uid !== T.owner) await TS.leaveTeam(T.code); } catch (err) { console.warn(err); }
      leaveRoom(); TC.dropTeam(T.code); keepTeam(T); await teamEntry(app, `You left ${stop(def.name)}`);
    });
  }
}
function markOnline() {
  const on = new Set(online().map((p) => p.uid));
  for (const li of document.querySelectorAll('.tc-roster li')) {
    const u = /** @type {HTMLElement | null} */ (li.querySelector('[data-uname]'))?.dataset.uname, dot = li.querySelector('.tc-on');
    if (u && on.has(u) && !dot) li.querySelector('span')?.insertAdjacentHTML('beforeend', ' <i class="tc-on" title="On now"></i>');
    else if (u && !on.has(u) && dot) dot.remove();
  }
}
/** @param {App} app @param {Team} T */
function keepFresh(app, T) {
  stopPoll();
  net.poll = window.setInterval(async () => {
    const live = () => net.view.kind === 'live';
    const here = () => net.view.code === T.code && (live() || !!$opt(`#scr-page.on .tc[data-code="${T.code}"]`));
    if (!here()) { stopPoll(); if (!live()) leaveRoom(); return; }
    if (live()) return;
    const before = sig(T); await sync(T);
    if (here() && !live() && sig(T) !== before) step(app, T);
  }, 15000);
}
/** @param {Team} T @param {TeamDef} def @param {Pos} pos @param {string[]} old @param {boolean} isOwner */
function trackPanel(T, def, pos, old, isOwner) {
  const from = def.tk?.from ?? 0, on = !!def.tk;
  const who = old.map((u) => { const e = runnerOf(T, u); return e ? `${e.first} ${e.last}` : 'a teammate'; });
  const oldLine = old.length ? `<p class="muted mpc-small">${esc(who.join(', '))} ${old.length === 1 ? 'is' : 'are'} on an older version of the game. Ask them to reload it${on ? '' : ' before track can start'}.</p>` : '';
  if (on && from <= pos.season) return oldLine ? panel('Track', oldLine) : '';
  if (!isOwner) return on ? `<p class="muted mpc-small">Track seasons start in season ${from}.</p>${oldLine}` : oldLine;
  return panel('Track', `<p class="muted mpc-small">${on ? `Track seasons start in season ${from}.` : 'Track would start next season.'}</p>${oldLine}<div class="btn-row">${on ? '<button class="btn small" data-o="track-off">Cross country only</button>' : `<button class="btn small" data-o="track-on" ${old.length ? 'disabled' : ''}>Add track seasons</button>`}</div>`);
}
