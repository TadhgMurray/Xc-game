// A shared career on one device (js/game/mpCareer.js): setting it up, handing the device over
// between turns, and race day when two or more of you are in the same race.

import { keepCareer } from '../game/pastRunners.js';
import { aheadSoon, coming, leaveMeet } from './aheadMeet.js';
import { once } from './settle.js';
import { $$, esc, ordinal, store } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import { REGIONS } from '../game/schedule.js';
import { KITS } from '../game/multi.js';
import * as K from '../game/career.js';
import * as S from '../game/mpCareer.js';
import * as P from '../game/profiles.js';
import { hub, careerScreen, setSharedRoute } from './career.js';
import { runRace } from './raceScreen.js';
import { localHooks } from './multi.js';
import { gamepads, onPad } from './screenFit.js';
import { splitOn } from './quickMulti.js';
import { setBookCareer } from '../game/records.js';
import { onPage, ask, q, kitDot, flashHtml, segButtons, or, BIG, bandPage, footBar, tableHtml } from './pageKit.js';
import { results } from './results.js';
import { runOut } from './runOut.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {NonNullable<ReturnType<typeof S.loadShared>>} Shared */
/** @typedef {S.Player} Player */
/** @typedef {import('../game/career.js').Meet} Meet */
/** @typedef {{ x: Player, title: string, lines: Line[] }} Report */
/** @typedef {{ prof: string, newName: string, first: string, last: string, sex: K.Sex, talent: K.Talent, archetype: K.Archetype, school: number }} Row */
/** @typedef {{ n: number, mode: string, region: string, rows: Row[] }} Setup */

const profiles = () => P.loadProfiles();
const HS = /** @type {Partial<Record<string, string[][]>>} */ (HS_TEAMS);
const schoolsOf = (/** @type {string} */ region) => HS[region] ?? [];
const LOOKS = [{ skin: '#d19a6e', hair: '#2e211a' }, { skin: '#f1c9a5', hair: '#a06a3a' }, { skin: '#8d5a3b', hair: '#151515' }, { skin: '#e5b48f', hair: '#d4a55a' }];
const LASTS = ['Reyes', 'Morgan', 'Shaw', 'Park'];

// --- setting up ------------------------------------------------------------------------------------
/** @param {Setup} st @param {Row[]} rows */
function setupError(st, rows) {
  const picked = rows.filter((r) => r.prof !== 'new').map((r) => r.prof);
  if (new Set(picked).size !== picked.length) return 'Each player needs their own profile.';
  if (rows.some((r) => r.prof === 'new' && !r.newName.trim())) return 'Give each new player a name.';
  if (st.mode === 'rivals' && new Set(rows.map((r) => r.school)).size !== rows.length) return 'Rival schools need a school each.';
  if (profiles().list.length + rows.filter((r) => r.prof === 'new').length > P.MAX_PROFILES) return 'That is too many profiles for one device.';
  return S.hasShared() ? 'There is already a shared career on this device.' : '';
}
/** @param {App} app @param {Setup} st */
function begin(app, st) {
  const rows = st.rows.slice(0, st.n), err = setupError(st, rows);
  if (err) { /** @type {HTMLElement} */ (q('#mpc-err')).textContent = err; return; }
  const used = new Set();
  const players = rows.map((r, i) => {
    let prof = r.prof === 'new' ? null : P.profileById(r.prof);
    prof ??= P.addProfile(r.newName, KITS.find((k) => !used.has(k.k))?.k ?? 'red');
    if (!prof) throw new Error('mpCareer: no room for another profile');
    used.add(prof.kit);
    const F = r.sex === 'F';
    return { prof: prof.id, kit: prof.kit, first: r.first.trim() || 'Runner', last: r.last.trim() || 'Runner', sex: r.sex, talent: r.talent, archetype: r.archetype, tactic: /** @type {const} */ ('pack'), school: schoolsOf(st.region)[st.mode === 'team' ? rows[0].school : r.school], look: { ...LOOKS[i], hairStyle: F ? 'pony' : 'short', height: F ? 1.66 : 1.78 } };
  });
  handover(app, S.newShared({ mode: st.mode, region: st.region, players }));
}
/** @param {App} app */
export function sharedNew(app) {
  const pst = profiles(), others = pst.list.filter((x) => x.id !== pst.active);
  /** @type {Setup} */
  const st = { n: 2, mode: 'team', region: 'Northeast', rows: Array.from({ length: S.MAX_SHARED }, (_, i) => {
    const p = i === 0 ? P.activeProfile(pst) : others.at(i - 1) ?? null, [first, ...rest] = (p?.name ?? `Player ${i + 1}`).split(' ');
    return { prof: p?.id ?? 'new', newName: '', first: first.slice(0, 16), last: or(rest.join(' '), LASTS[i]).slice(0, 18), sex: 'F', talent: 'prospect', archetype: 'balanced', school: i };
  }) };
  const read = () => {
    for (const inp of /** @type {HTMLInputElement[]} */ ($$('[data-f]'))) {
      const r = st.rows.at(Number(inp.dataset.i)), f = /** @type {keyof Row} */ (inp.dataset.f);
      if (r) Object.assign(r, { [f]: f === 'school' ? +inp.value : inp.value });
    }
  };
  const render = () => {
    const schools = schoolsOf(st.region), profs = profiles().list;
    const schoolSel = (/** @type {number} */ sel, /** @type {string} */ attrs) => `<select ${attrs}>${schools.map((s, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select>`;
    const row = (/** @type {Row} */ r, /** @type {number} */ i) => `<div class="mpc-row">
      <div class="mpc-who"><b>P${i + 1}</b><select data-f="prof" data-i="${i}" aria-label="Player ${i + 1} profile">${profs.map((p) => `<option value="${esc(p.id)}" ${r.prof === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="new" ${r.prof === 'new' ? 'selected' : ''}>New player…</option></select>${r.prof === 'new' ? `<input type="text" data-f="newName" data-i="${i}" value="${esc(r.newName)}" maxlength="24" placeholder="Player's name" aria-label="New player's name">` : ''}</div>
      <div class="mpc-name"><input type="text" data-f="first" data-i="${i}" value="${esc(r.first)}" maxlength="16" aria-label="Runner's first name"><input type="text" data-f="last" data-i="${i}" value="${esc(r.last)}" maxlength="18" aria-label="Runner's last name"></div>
      <div class="seg small" data-k="sex" data-i="${i}">${segButtons([['F', 'Girls'], ['M', 'Boys']], r.sex)}</div>
      <div class="seg small" data-k="talent" data-i="${i}">${segButtons(Object.entries(K.TALENT).map(([k, t]) => [k, t.label]), r.talent)}</div>
      <div class="chips small" data-k="archetype" data-i="${i}">${Object.entries(K.ARCHETYPES).map(([k, t]) => `<button class="chip ${r.archetype === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div>
      ${st.mode === 'rivals' ? schoolSel(r.school, `data-f="school" data-i="${i}" aria-label="Player ${i + 1} school"`) : ''}</div>`;
    bandPage(app, {
    look: { k: 'plain' },
      crumbs: '<button class="btn ghost small" data-o="back">← Back</button>', title: 'Shared career',
      head: '<p class="lead">A runner each, taking turns on this device.</p>',
      pageCls: 'mpc-new', screen: 'mpc-new',
      body: `<div class="g2"><div class="pl mpc-opts">
          <div><span class="label">Players</span><div class="seg" data-k="n">${segButtons([[2, '2'], [3, '3'], [4, '4']], st.n)}</div></div>
          <div><span class="label">Teams</span><div class="seg" data-k="mode">${segButtons([['team', 'Same team'], ['rivals', 'Rival schools']], st.mode)}</div></div>
          <div><span class="label">Region</span><div class="seg" data-k="region">${segButtons(Object.keys(REGIONS).map((r) => [r, r]), st.region)}</div></div>
          ${st.mode === 'team' ? `<div><label class="label" for="mpc-school">School</label>${schoolSel(st.rows[0].school, 'id="mpc-school" data-f="school" data-i="0"')}</div>` : ''}</div>
        <div class="pl mpc-rows">${st.rows.slice(0, st.n).map(row).join('')}</div>
        </div>`,
      foot: footBar(`<span id="mpc-err">${st.mode === 'team' ? 'Girls and boys race in their own races' : 'A school each, all in one region'}</span>`, 'Track meets are run one player at a time', '<button class="btn go" id="mpc-go">Start freshman year</button>'),
    });
  };
  render();
  onPage({
    change: (t) => { if (!t.dataset.f) return; read(); if (t.dataset.f === 'prof' || t.id === 'mpc-school') render(); },
    click: (b) => {
      if (b.dataset.o === 'back') return app.home();
      read();
      const g = /** @type {HTMLElement | null} */ (b.closest('[data-k]')), v = b.dataset.v;
      if (g && v) {
        const k = String(g.dataset.k);
        if (g.dataset.i !== undefined) Object.assign(st.rows[+g.dataset.i], { [k]: v });
        else if (k === 'n') st.n = +v;
        else { Object.assign(st, { [k]: v }); if (k === 'region') st.rows.forEach((r, i) => { r.school = i; }); }
        return render();
      }
      if (b.id === 'mpc-go') begin(app, st);
    },
  });
}

// --- the way in --------------------------------------------------------------------------------------
/** @param {App} app */
export function sharedEntry(app) { const g = S.loadShared(); if (!g) return sharedNew(app); handover(app, g); }
/** @param {Shared} g */
function standings(g) {
  const rows = g.players.map((/** @type {Player} */ x) => {
    const c = x.c, h = [...c.history].reverse().find((e) => e.place), pf = P.profileById(x.prof);
    return `<tr class="${x === S.turnPlayer(g) ? 'me' : ''}"><td>${kitDot(x.kit)} ${esc(pf?.name ?? `P${x.slot + 1}`)}</td><td>${esc(fullName(c.ath))}<small class="muted"> ${esc(c.over ? 'Retired' : K.classLabel(c))}</small></td><td class="opt">${esc(c.team.name)}</td><td class="r">${Math.round(ovr(c.ath.a))}</td><td class="r">${h?.place ? `${ordinal(h.place)}, ${esc(h.meet)}` : '—'}</td></tr>`;
  }).join('');
  return tableHtml(['Player', 'Runner', ['Team', 'class="opt"'], ['OVR', 'class="r"'], ['Last race', 'class="r"']], rows, 'res mpc-tbl');
}
const whoName = (/** @type {Player} */ x) => P.profileById(x.prof)?.name ?? fullName(x.c.ath);
const touch = () => matchMedia('(pointer: coarse)').matches;

/** @param {App} app @param {Shared} g @param {Report[] | null} [report] */
export function handover(app, g, report = null) {
  setSharedRoute(route);
  if (S.allOver(g)) return finished(app, g);
  const x = S.turnPlayer(g);
  bandPage(app, {
    look: { k: 'plain' },
    crumbs: `<button class="btn ghost small" data-o="menu">← Menu</button><span class="tag">Shared career, round ${g.round}</span>`,
    title: `${esc(whoName(x))}'s turn`, head: `<p class="lead">Pass the ${touch() ? 'phone' : 'keyboard'} to ${esc(whoName(x))}.</p>`,
    pageCls: 'mpc-hand', screen: 'mpc-hand',
    body: `${report ? report.map((r) => flashHtml(r).replace('<h3>', `<h3>${kitDot(r.x.kit)} `)).join('') : ''}<div class="btn-row"><button class="btn go" data-o="go" ${BIG}>Start ${esc(whoName(x))}'s turn</button></div><div class="pl"><h3 class="pl-h">Everyone</h3>${standings(g)}</div><div class="r-end"><button class="lk-a" data-o="del">Delete this shared career</button></div>`,
  });
  onPage({ sel: '[data-o]', click: (b) => {
    const o = b.dataset.o;
    if (o === 'menu') return app.home();
    if (o === 'go') { g.turnStart = x.c.weeks ?? 0; S.saveShared(g); return careerScreen(app, x.c); }
    if (o === 'del') askClear(app, 'Delete', () => app.home());
  } });
}
/** @param {App} app @param {string} yes the button @param {() => void} then */
function askClear(app, yes, then) {
  ask(app, '<h3>Delete the shared career?</h3><p>This deletes the save for good, with every runner in it. Their results stay under Past careers on the menu. Profiles and their stats stay.</p>', [yes, 'Keep it'], () => { const g = S.loadShared(); S.deleteShared(); g?.players.forEach((x) => keepCareer(x.c)); then(); });
}
/** @param {App} app @param {Shared} g */
function finished(app, g) {
  bandPage(app, { look: { k: 'plain' }, crumbs: '<button class="btn ghost small" data-o="menu">← Menu</button>', title: 'Every career is over', pageCls: 'mpc-hand', body: `<div class="pl">${standings(g)}</div><div class="btn-row"><button class="btn go" data-o="del">Clear it and start again</button></div>` });
  onPage({ sel: '[data-o]', click: (b) => { if (b.dataset.o === 'menu') app.home(); if (b.dataset.o === 'del') askClear(app, 'Clear it', () => sharedNew(app)); } });
}
/** @param {App} app @param {Career} c @param {Flash | null} [flash] */
function route(app, c, flash) {
  const g = S.loadShared(), x = g?.players.find((y) => y.c === c);
  if (!g || !x) return app.home();
  if (x !== S.turnPlayer(g)) return handover(app, g);
  // everyone in this week's race already set up for it (left on race day, the game reloaded): the
  // race is still to run; passing the turn on skipped it, round after round
  if (S.isReady(g, x)) {
    const grp = [x, ...S.partners(g, x)].sort((a, b) => a.slot - b.slot);
    if (grp.every((y) => S.isReady(g, y))) return raceDay(app, g, grp);
  }
  if (S.turnDone(g, x)) {
    S.endTurn(g);
    let rep = c.over ? [{ x, title: fullName(c.ath), lines: [{ t: 'Career over.' }] }] : null;
    if (flash) rep = [{ x, title: `${fullName(c.ath)}: ${flash.title}`, lines: flash.lines }];
    return handover(app, g, rep);
  }
  const others = S.partners(g, x), next = others.find((y) => !S.isReady(g, y));
  hub(app, c, flash, {
    head: `<div class="mpc-turn">${kitDot(x.kit)}<b>${esc(whoName(x))}'s turn</b><span>${others.length ? `Racing with ${others.map((y) => esc(fullName(y.c.ath))).join(', ')} this week.` : 'Set up your week.'}</span></div>`,
    together: others.length ? `<button class="btn go" data-act="mp-ready" ${BIG}>${next ? `Done. Pass to ${esc(whoName(next))}` : 'Done. On to the race'}</button>` : null,
    onAct(act) {
      if (act !== 'mp-ready') return false;
      const grp = S.setReady(g, x);
      if (grp) raceDay(app, g, grp); else { S.endTurn(g); handover(app, g); }
      return true;
    },
  });
}

// --- race day: two or more of you in the one race -------------------------------------------------------
const quickSaved = () => /** @type {{ screen?: string }} */ (store.get('harrier.quick') ?? {});
const screenLine = (/** @type {boolean} */ split) => (split ? 'A view each, following your own runner.' : 'One picture, following whoever of you is in front.');
const KEYS = ['arrow keys, Space to surge', 'W A S D, left Shift to surge', 'controller 1', 'controller 2'];
/** @param {Player[]} run @param {number} keys @param {boolean} tch */
function keysHtml(run, keys, tch) {
  const how = (/** @type {number} */ i) => {
    if (i >= keys) return 'auto-pace (needs a controller)';
    if (tch) return i ? 'right side of the screen' : 'left side of the screen';
    return KEYS[i];
  };
  const split = splitOn({ screen: quickSaved().screen });
  return `<ul class="mpc-keys">${run.map((y, i) => `<li>${kitDot(y.kit)} <b>${esc(fullName(y.c.ath))}</b> <span class="muted">${how(i)}</span></li>`).join('')}</ul>${tch ? '<p class="muted mpc-small">Hold the phone sideways: one of you on each side.</p>' : ''}<span class="label" style="margin-top:12px">Screen</span><div class="seg" data-k="screen">${segButtons([['shared', 'Shared view'], ['split', 'Split screen']], split ? 'split' : 'shared')}</div><p class="muted mpc-small" id="mpc-scr">${screenLine(split)}</p>`;
}
/** @param {Player[]} run */
function dayLead(run) {
  if (run.length > 1) return `${run.map((y) => esc(fullName(y.c.ath))).join(', ')} race together.`;
  return run.length ? `${esc(fullName(run[0].c.ath))} races. The rest watch.` : 'Nobody here can race this one.';
}
/** @param {App} app @param {Shared} g @param {Player[]} grp */
function raceDay(app, g, grp) {
  const meet = K.meetOf(K.current(grp[0].c));
  if (!meet) throw new Error('mpCareer: race day without a meet');
  setBookCareer(grp[0].c);
  const run = grp.filter((y) => K.squadFor(y.c, meet, { injured: !!K.outThisWeek(y.c), why: K.outThisWeek(y.c) ?? 'injured' }).runs);
  const tch = touch(), keys = tch ? Math.min(2, run.length) : 2 + Math.min(2, gamepads().length);
  bandPage(app, {
    look: { k: 'plain' },
    crumbs: '<span class="tag">Race day</span>', title: esc(meet.name), head: `<p class="lead">${dayLead(run)}</p>`, pageCls: 'mpc-hand', screen: 'mpc-day',
    body: `${run.length > 1 ? `<div class="pl pad">${keysHtml(run, keys, tch)}</div>` : ''}<div class="btn-row">${run.length ? `<button class="btn go" data-o="race" ${BIG}>Race it</button>` : ''}<button class="btn" data-o="sim">${run.length ? 'Simulate it' : 'Watch the team race'}</button></div>`,
  });
  onPage({ sel: '[data-k="screen"] [data-v], [data-o]', click: (b) => {
    const v = b.dataset.v;
    if (v) { store.set('harrier.quick', { ...quickSaved(), screen: v }); for (const x of $$('[data-k="screen"] [data-v]')) x.classList.toggle('on', x === b); const n = q('#mpc-scr'); if (n) n.textContent = screenLine(v === 'split'); return; }
    if (b.dataset.o) go(app, g, { grp, meet, keys, live: b.dataset.o === 'race' });
  } });
  if (!tch && run.length > keys) onPad('.mpc-keys', () => raceDay(app, g, grp));
  if (run.length) aheadSoon(() => coming(S.sharedSetup(grp, meet)));
}
/** @param {App} app @param {Shared} g @param {{ grp: Player[], meet: Meet, keys: number, live: boolean }} o */
function go(app, g, { grp, meet, keys, live }) {
  leaveMeet();
  const reps = new Map(grp.map((y) => [y, K.advanceWeek(y.c)])), race = S.buildShared(grp, meet);
  const humans = race.runners.filter((r) => r.isPlayer).sort((a, b) => +a.ath.id.slice(1) - +b.ath.id.slice(1));
  humans.forEach((r, i) => { if (i >= keys && r.ctrl) r.ctrl.auto = true; });
  const myTeam = K.myTeamForRace(grp[0].c, meet).id;
  const rec = once(() => {
    const report = S.recordShared(g, grp, race, meet).map((o) => ({ x: o.x, title: `${fullName(o.x.c.ath)}: ${meet.name}`, lines: [...o.lines, ...(reps.get(o.x)?.events ?? []).map((t) => ({ t }))] }));
    S.endTurn(g);
    return report;
  });
  const after = () => handover(app, g, rec());
  /** @type {import('./raceScreen.js').RaceOpts} */
  const opts = { race, mode: 'player', myTeam, onEnd: rec, onDone: after, continueLabel: 'Back to the team', onQuit: () => { void runOut(app, race).then(after); } };
  if (live && humans.length > 1) runRace(app, { ...opts, multi: localHooks(race, humans, { split: splitOn({ screen: quickSaved().screen }) }) });
  else if (live && humans.length === 1) { race.localId = humans[0].ath.id; runRace(app, opts); }
  else { for (const r of humans) if (r.ctrl) r.ctrl.auto = true; void runOut(app, race).then(() => { rec(); results(app, race, { mode: 'player', myTeam, onContinue: after, continueLabel: 'Back to the team' }); }); }
}
