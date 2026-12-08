// A shared career on one device (js/game/mpCareer.js): setting it up, handing the device over
// between turns, and race day when two or more of you are in the same race.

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
import { localHooks, gamepads } from './multi.js';
import { splitOn } from './quickMulti.js';
import { setBookCareer } from '../game/records.js';
import { onPage, ask, q, kitDot, flashHtml, segButtons, or, BIG } from './pageKit.js';
import { results } from './results.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {NonNullable<ReturnType<typeof S.loadShared>>} Shared the shared career */
/** @typedef {S.Player} Player a player and their runner */
/** @typedef {import('../game/career.js').Meet} Meet */
/** @typedef {{ x: Player, title: string, lines: Line[] }} Report a player's news from the week */
/**
 * a row of the setup: the player's profile and their runner
 * @typedef {{ prof: string, newName: string, first: string, last: string, sex: K.Sex, talent: K.Talent, archetype: K.Archetype,
 *   school: number }} Row
 */
/** @typedef {{ n: number, mode: string, region: string, rows: Row[] }} Setup */
const profiles = () => P.loadProfiles();

/** each region's schools: [name, short, primary, secondary] @type {Partial<Record<string, string[][]>>} */
const HS = HS_TEAMS;
/** @param {string} region */
const schoolsOf = (region) => HS[region] ?? [];
const LOOKS = [{ skin: '#d19a6e', hair: '#2e211a' }, { skin: '#f1c9a5', hair: '#a06a3a' }, { skin: '#8d5a3b', hair: '#151515' }, { skin: '#e5b48f', hair: '#d4a55a' }];
const LASTS = ['Reyes', 'Morgan', 'Shaw', 'Park'];
/** @param {boolean} on @param {string} t */
const pick = (on, t) => (on ? t : '');

// --- setting up ------------------------------------------------------------------------------------
/** @param {Setup} st */
function setupHtml(st) {
  const schools = schoolsOf(st.region), profs = profiles().list;
  /** @param {number} sel @param {string} attrs */
  const schoolSel = (sel, attrs) => `<select ${attrs}>${schools.map((s, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select>`;
  /** @type {[string, { label: string, sub?: string }][]} */
  const talents = Object.entries(K.TALENT), arch = Object.entries(K.ARCHETYPES);
  const row = (/** @type {Row} */ r, /** @type {number} */ i) => `<div class="mpc-row">
          <div class="mpc-who"><b>P${i + 1}</b>
            <select data-f="prof" data-i="${i}" aria-label="Player ${i + 1} profile">${profs.map((p) => `<option value="${esc(p.id)}" \
${pick(r.prof === p.id, 'selected')}>${esc(p.name)}</option>`).join('')}<option value="new" ${pick(r.prof === 'new', 'selected')}>New player…</option></select>
            ${r.prof === 'new' ? `<input type="text" data-f="newName" data-i="${i}" value="${esc(r.newName)}" maxlength="24" placeholder="Player's name" \
aria-label="New player's name">` : ''}</div>
          <div class="mpc-name"><input type="text" data-f="first" data-i="${i}" value="${esc(r.first)}" maxlength="16" aria-label="Runner's first name">\
<input type="text" data-f="last" data-i="${i}" value="${esc(r.last)}" maxlength="18" aria-label="Runner's last name"></div>
          <div class="seg small" data-k="sex" data-i="${i}">${segButtons([['F', 'Girls'], ['M', 'Boys']], r.sex)}</div>
          <div class="seg small" data-k="talent" data-i="${i}">${segButtons(talents.map(([k, t]) => [k, t.label]), r.talent)}</div>
          <div class="chips small" data-k="archetype" data-i="${i}">${arch.map(([k, t]) => `<button class="chip ${pick(r.archetype === k, 'on')}" data-v="${k}" \
title="${esc(t.sub)}">${t.label}</button>`).join('')}</div>
          ${st.mode === 'rivals' ? schoolSel(r.school, `data-f="school" data-i="${i}" aria-label="Player ${i + 1} school"`) : ''}
        </div>`;
  return `
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-o="back">← Back</button></div>
        <h2>Shared career</h2>
        <p class="lead">Two to four of you on this device, a runner each. You take turns each week and race the meets together.</p>
      </div></div>
      <div class="page"><div class="page-in mpc-new">
        <div class="mpc-opts">
          <div><span class="label">Players</span><div class="seg" data-k="n">${segButtons([[2, '2'], [3, '3'], [4, '4']], st.n)}</div></div>
          <div><span class="label">Teams</span><div class="seg" data-k="mode">${segButtons([['team', 'Same team'], ['rivals', 'Rival schools']], st.mode)}</div></div>
          <div><span class="label">Region</span><div class="seg" data-k="region">${segButtons(Object.keys(REGIONS).map((r) => [r, r]), st.region)}</div></div>
          ${st.mode === 'team' ? `<div><label class="label" for="mpc-school">School</label>${schoolSel(st.rows[0].school, 'id="mpc-school" data-f="school" data-i="0"')}</div>` : ''}
        </div>
        <div class="mpc-rows">${st.rows.slice(0, st.n).map(row).join('')}</div>
        <p class="muted mpc-small">${st.mode === 'team' ? 'Same school, same team. Girls and boys race in their own races.'
    : 'A school each, all in one region, so you meet at most meets.'} College and the pros are each runner's own choice. Track meets are run one player at a time.</p>
        <div class="q-go"><button class="btn go" id="mpc-go">Start freshman year</button><span class="muted" id="mpc-err"></span></div>
      </div></div>`;
}
/** what's wrong with the setup, or '' @param {Setup} st @param {Row[]} rows */
function setupError(st, rows) {
  const picked = rows.filter((r) => r.prof !== 'new').map((r) => r.prof);
  if (new Set(picked).size !== picked.length) return 'Each player needs their own profile.';
  if (rows.some((r) => r.prof === 'new' && !r.newName.trim())) return 'Give each new player a name.';
  if (st.mode === 'rivals' && new Set(rows.map((r) => r.school)).size !== rows.length) return 'Rival schools need a school each.';
  if (profiles().list.length + rows.filter((r) => r.prof === 'new').length > P.MAX_PROFILES) return 'That is too many profiles for one device.';
  return S.hasShared() ? 'There is already a shared career on this device.' : '';
}
/** start the shared career @param {App} app @param {Setup} st */
function begin(app, st) {
  const rows = st.rows.slice(0, st.n);
  const err = setupError(st, rows);
  if (err) { /** @type {HTMLElement} */ (q('#mpc-err')).textContent = err; return; }
  const used = new Set();
  const players = rows.map((r, i) => {
    let prof = r.prof === 'new' ? null : P.profileById(r.prof);
    prof ??= P.addProfile(r.newName, KITS.find((k) => !used.has(k.k))?.k ?? 'red');
    if (!prof) throw new Error('mpCareer: no room for another profile'); // setupError checks there is
    used.add(prof.kit);
    const F = r.sex === 'F';
    return { prof: prof.id, kit: prof.kit, first: r.first.trim() || 'Runner', last: r.last.trim() || 'Runner', sex: r.sex, talent: r.talent,
      archetype: r.archetype, tactic: /** @type {const} */ ('pack'), school: schoolsOf(st.region)[st.mode === 'team' ? rows[0].school : r.school],
      look: { ...LOOKS[i], hairStyle: F ? 'pony' : 'short', height: F ? 1.66 : 1.78 } };
  });
  handover(app, S.newShared({ mode: st.mode, region: st.region, players }));
}
/** @param {App} app */
export function sharedNew(app) {
  const pst = profiles();
  /** @type {Setup} */
  const st = { n: 2, mode: 'team', region: 'Northeast', rows: [] };
  const others = pst.list.filter((x) => x.id !== pst.active);
  for (let i = 0; i < S.MAX_SHARED; i++) {
    const p = i === 0 ? P.activeProfile(pst) : others.at(i - 1) ?? null;
    const [first, ...rest] = (p?.name ?? `Player ${i + 1}`).split(' ');
    st.rows.push({ prof: p?.id ?? 'new', newName: '', first: first.slice(0, 16), last: or(rest.join(' '), LASTS[i]).slice(0, 18), sex: 'F',
      talent: 'prospect', archetype: 'balanced', school: i });
  }
  const read = () => {
    for (const inp of /** @type {HTMLInputElement[]} */ ($$('[data-f]'))) {
      const r = st.rows.at(Number(inp.dataset.i)), f = /** @type {keyof Row} */ (inp.dataset.f);
      if (r) Object.assign(r, { [f]: f === 'school' ? +inp.value : inp.value });
    }
  };
  const render = () => app.page(setupHtml(st), 'mpc-new');
  render();
  onPage({
    change: (t) => {
      if (!t.dataset.f) return;
      read();
      if (t.dataset.f === 'prof' || t.id === 'mpc-school') render();
    },
    click: (b) => {
      if (b.dataset.o === 'back') return app.home();
      read();
      const g = /** @type {HTMLElement | null} */ (b.closest('[data-k]')), v = b.dataset.v;
      if (g && v) {
        const k = String(g.dataset.k);
        if (g.dataset.i !== undefined) Object.assign(st.rows[+g.dataset.i], { [k]: v });
        else if (k === 'n') st.n = +v;
        else {
          Object.assign(st, { [k]: v });
          if (k === 'region') st.rows.forEach((r, i) => { r.school = i; });
        }
        return render();
      }
      if (b.id === 'mpc-go') begin(app, st);
    },
  });
}

// --- the way in --------------------------------------------------------------------------------------
/** @param {App} app */
export function sharedEntry(app) {
  const g = S.loadShared();
  if (!g) return sharedNew(app);
  handover(app, g);
}

/** whose turn it is, before they take the device @param {Shared} g */
function standings(g) {
  const row = (/** @type {Player} */ x) => {
    const c = x.c, h = [...c.history].reverse().find((e) => e.place), pf = P.profileById(x.prof);
    return `<tr class="${x === S.turnPlayer(g) ? 'me' : ''}"><td>${kitDot(x.kit)} ${esc(pf?.name ?? `P${x.slot + 1}`)}</td><td>${esc(fullName(c.ath))}\
<small class="muted"> ${esc(c.over ? 'Retired' : K.classLabel(c))}</small></td><td class="opt">${esc(c.team.name)}</td>\
<td class="r">${Math.round(ovr(c.ath.a))}</td><td class="r">${h?.place ? `${ordinal(h.place)}, ${esc(h.meet)}` : '—'}</td></tr>`;
  };
  return `<div class="tbl-wrap"><table class="res mpc-tbl"><thead><tr><th>Player</th><th>Runner</th><th class="opt">Team</th><th class="r">OVR</th>\
<th class="r">Last race</th></tr></thead><tbody>${g.players.map(row).join('')}</tbody></table></div>`;
}
/** @param {Player} x */
const whoName = (x) => P.profileById(x.prof)?.name ?? fullName(x.c.ath);
const touch = () => matchMedia('(pointer: coarse)').matches;

/** pass the device to whoever's turn it is @param {App} app @param {Shared} g @param {Report[] | null} [report] the week just played */
export function handover(app, g, report = null) {
  setSharedRoute(route);
  if (S.allOver(g)) return finished(app, g);
  /** @type {Player} */
  const x = S.turnPlayer(g);
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-o="menu">← Menu</button><span class="tag">Shared career, round ${g.round}</span></div>
      <h2>${esc(whoName(x))}'s turn</h2>
      <p class="lead">Pass the ${touch() ? 'phone' : 'keyboard'} to ${esc(whoName(x))}.</p>
    </div></div>
    <div class="page"><div class="page-in mpc-hand">
      ${report ? report.map((r) => flashHtml(r).replace('<h3>', `<h3>${kitDot(r.x.kit)} `)).join('') : ''}
      <div class="btn-row"><button class="btn go" data-o="go" ${BIG}>Start ${esc(whoName(x))}'s turn</button></div>
      ${standings(g)}
      <div class="btn-row"><button class="btn small ghost" data-o="del">Delete this shared career</button></div>
    </div></div>`, 'mpc-hand');
  onPage({ sel: '[data-o]', click: (b) => {
    const o = b.dataset.o;
    if (o === 'menu') return app.home();
    if (o === 'go') { g.turnStart = x.c.weeks ?? 0; S.saveShared(g); return careerScreen(app, x.c); }
    if (o === 'del') {
      ask(app, '<h3>Delete the shared career?</h3><p>Every runner in it goes. Profiles and their stats stay.</p>', ['Delete', 'Keep it'],
        () => { S.deleteShared(); app.home(); });
    }
  } });
}

/** @param {App} app @param {Shared} g */
function finished(app, g) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="menu">← Menu</button></div><h2>Every career is over</h2></div></div>
    <div class="page"><div class="page-in mpc-hand">${standings(g)}<div class="btn-row"><button class="btn go" data-o="del">Clear it and start again</button></div></div></div>`);
  onPage({ sel: '[data-o]', click: (b) => {
    if (b.dataset.o === 'menu') app.home();
    if (b.dataset.o === 'del') { S.deleteShared(); sharedNew(app); }
  } });
}

/**
 * Where a career goes back to: the turn player's week, or (once their week is played) the next player.
 * @param {App} app @param {Career} c @param {Flash | null} [flash]
 */
function route(app, c, flash) {
  const g = S.loadShared();
  const x = g?.players.find((y) => y.c === c);
  if (!g || !x) return app.home();
  if (x !== S.turnPlayer(g)) return handover(app, g);
  if (S.turnDone(g, x)) {
    S.endTurn(g);
    let rep = c.over ? [{ x, title: fullName(c.ath), lines: [{ t: 'Career over.' }] }] : null;
    if (flash) rep = [{ x, title: `${fullName(c.ath)}: ${flash.title}`, lines: flash.lines }];
    return handover(app, g, rep);
  }
  hub(app, c, flash, turnOpts(app, g, x));
}

/** the hub's extras on a player's turn: whose turn, and racing a meet with the others @param {App} app @param {Shared} g @param {Player} x */
function turnOpts(app, g, x) {
  /** @type {Player[]} */
  const others = S.partners(g, x);
  const waiting = others.filter((y) => !S.isReady(g, y));
  const next = waiting.at(0);
  const head = `<div class="mpc-turn">${kitDot(x.kit)}<b>${esc(whoName(x))}'s turn</b><span>${others.length
    ? `Racing with ${others.map((y) => esc(fullName(y.c.ath))).join(', ')} this week.` : 'Set up your week.'}</span></div>`;
  const together = others.length ? `<button class="btn go" data-act="mp-ready" ${BIG}>${next ? `Done. Pass to ${esc(whoName(next))}` : 'Done. On to the race'}</button>\
<span class="muted mpc-small">${next ? 'The race is run once everyone in it has had their turn.' : 'Everyone in this race is ready.'}</span>` : null;
  return {
    head, together,
    /** @param {string | undefined} act */
    onAct(act) {
      if (act !== 'mp-ready') return false;
      /** @type {Player[] | null} */
      const grp = S.setReady(g, x);
      if (grp) raceDay(app, g, grp);
      else { S.endTurn(g); handover(app, g); }
      return true;
    },
  };
}

// --- race day: two or more of you in the one race -------------------------------------------------------
// the Screen pick (a view each, or one picture) is the quick race's, kept with it
/** @returns {{ screen?: string }} */
const quickSaved = () => store.get('harrier.quick') ?? {};
const screenPick = () => ({ screen: quickSaved().screen });
/** @param {string} v */
const setScreen = (v) => store.set('harrier.quick', { ...quickSaved(), screen: v });
/** @param {boolean} split */
const screenLine = (split) => (split ? 'A view each, following your own runner.' : 'One picture, following whoever of you is in front.');
const KEYS = ['arrow keys, Space to surge', 'W A S D, left Shift to surge', 'controller 1', 'controller 2'];
/** how each of them races: their keys, or auto-pace @param {Player[]} run @param {number} keys @param {boolean} tch */
function keysHtml(run, keys, tch) {
  /** @param {number} i */
  const how = (i) => {
    if (i >= keys) return 'auto-pace (needs a controller)';
    if (tch) return i ? 'right side of the screen' : 'left side of the screen';
    return KEYS[i];
  };
  const split = splitOn(screenPick());
  return `<ul class="mpc-keys">${run.map((y, i) => `<li>${kitDot(y.kit)} <b>${esc(fullName(y.c.ath))}</b> <span class="muted">${how(i)}</span></li>`).join('')}</ul>\
${tch ? '<p class="muted mpc-small">Hold the phone sideways: one of you on each side.</p>' : ''}
      <span class="label" style="margin-top:12px">Screen</span><div class="seg" data-k="screen">${segButtons([['shared', 'Shared view'], ['split', 'Split screen']], split ? 'split' : 'shared')}</div>
      <p class="muted mpc-small" id="mpc-scr">${screenLine(split)}</p>`;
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
  const tch = touch();
  const keys = tch ? Math.min(2, run.length) : 2 + Math.min(2, gamepads().length);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Race day</span></div><h2>${esc(meet.name)}</h2>
      <p class="lead">${dayLead(run)}</p></div></div>
    <div class="page"><div class="page-in mpc-hand">
      ${run.length > 1 ? keysHtml(run, keys, tch) : ''}
      <div class="btn-row">${run.length ? `<button class="btn go" data-o="race" ${BIG}>Race it</button>` : ''}\
<button class="btn" data-o="sim">${run.length ? 'Simulate it' : 'Watch the team race'}</button></div>
    </div></div>`, 'mpc-day');
  onPage({ sel: '[data-k="screen"] [data-v], [data-o]', click: (b) => {
    const v = b.dataset.v;
    if (v) {
      setScreen(v);
      for (const x of $$('[data-k="screen"] [data-v]')) x.classList.toggle('on', x === b);
      const n = q('#mpc-scr');
      if (n) n.textContent = screenLine(v === 'split');
      return;
    }
    if (b.dataset.o) go(app, g, { grp, meet, keys, live: b.dataset.o === 'race' });
  } });
}
/**
 * run the shared race: watched (one of you, or all), or simulated
 * @param {App} app @param {Shared} g @param {{ grp: Player[], meet: Meet, keys: number, live: boolean }} o
 */
function go(app, g, { grp, meet, keys, live }) {
  const reps = new Map(grp.map((y) => [y, K.advanceWeek(y.c)]));
  const race = S.buildShared(grp, meet);
  const humans = race.runners.filter((r) => r.isPlayer).sort((a, b) => +a.ath.id.slice(1) - +b.ath.id.slice(1));
  humans.forEach((r, i) => { if (i >= keys && r.ctrl) r.ctrl.auto = true; });
  const myTeam = K.myTeamForRace(grp[0].c, meet).id;
  const after = () => done(app, g, { grp, race, meet, reps });
  /** @type {import('./raceScreen.js').RaceOpts} */
  const opts = { race, mode: 'player', myTeam, onDone: after, continueLabel: 'Back to the team', onQuit: () => { race.simulateToEnd(0.25); after(); } };
  if (live && humans.length > 1) runRace(app, { ...opts, multi: localHooks(race, humans, { split: splitOn(screenPick()) }) });
  else if (live && humans.length === 1) { race.localId = humans[0].ath.id; runRace(app, opts); }
  else {
    for (const r of humans) if (r.ctrl) r.ctrl.auto = true;
    race.simulateToEnd(0.25);
    results(app, race, { mode: 'player', myTeam, onContinue: after, continueLabel: 'Back to the team' });
  }
}
/**
 * @param {App} app @param {Shared} g
 * @param {{ grp: Player[], race: S.SharedRace, meet: Meet, reps: Map<Player, { events?: string[] }> }} o
 */
function done(app, g, { grp, race, meet, reps }) {
  const out = S.recordShared(g, grp, race, meet);
  const report = out.map((o) => ({ x: o.x, title: `${fullName(o.x.c.ath)}: ${meet.name}`,
    lines: [...o.lines, ...(reps.get(o.x)?.events ?? []).map((t) => ({ t }))] }));
  S.endTurn(g);
  handover(app, g, report);
}
