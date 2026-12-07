// A shared career on one device (js/game/mpCareer.js): setting it up, handing the device over
// between turns, and race day when two or more of you are in the same race.

import { $, $$, esc, ordinal, fmtTime, store } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import { REGIONS } from '../game/schedule.js';
import { KITS, kitOf } from '../game/multi.js';
import * as K from '../game/career.js';
import * as S from '../game/mpCareer.js';
import * as P from '../game/profiles.js';
import { hub, careerScreen, setSharedRoute } from './career.js';
import { runRace } from './raceScreen.js';
import { showResults } from './results.js';
import { localHooks, gamepads } from './multi.js';
import { splitOn } from './quickMulti.js';
import { setBookCareer } from '../game/records.js';

const kitSwatch = (k) => { const K2 = kitOf(k); return `<i class="kit-dot" style="--k1:${K2.colors[0]};--k2:${K2.colors[1]}"></i>`; };
const LOOKS = [{ skin: '#d19a6e', hair: '#2e211a' }, { skin: '#f1c9a5', hair: '#a06a3a' }, { skin: '#8d5a3b', hair: '#151515' }, { skin: '#e5b48f', hair: '#d4a55a' }];

// --- setting up ------------------------------------------------------------------------------------
export function sharedNew(app) {
  const pst = P.loadProfiles();
  const st = { n: 2, mode: 'team', region: 'Northeast', rows: [] };
  for (let i = 0; i < S.MAX_SHARED; i++) {
    const p = pst.list.filter((x) => x.id !== pst.active)[i - 1] || (i === 0 ? P.activeProfile(pst) : null);
    const [first, ...rest] = (p?.name || `Player ${i + 1}`).split(' ');
    st.rows.push({ prof: p?.id || 'new', newName: '', first: first.slice(0, 16), last: (rest.join(' ') || ['Reyes', 'Morgan', 'Shaw', 'Park'][i]).slice(0, 18), sex: 'F', talent: 'prospect', archetype: 'balanced', school: i });
  }
  const read = () => {
    for (const inp of $$('[data-f]')) { const r = st.rows[+inp.dataset.i]; if (r) r[inp.dataset.f] = inp.dataset.f === 'school' ? +inp.value : inp.value; }
  };
  const render = () => {
    const schools = HS_TEAMS[st.region], profs = P.loadProfiles().list;
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-o="back">← Back</button></div>
        <h2>Shared career</h2>
        <p class="lead">Two to four of you on this device, a runner each. You take turns each week and race the meets together.</p>
      </div></div>
      <div class="page"><div class="page-in mpc-new">
        <div class="mpc-opts">
          <div><span class="label">Players</span><div class="seg" data-k="n">${[2, 3, 4].map((k) => `<button data-v="${k}" class="${st.n === k ? 'on' : ''}">${k}</button>`).join('')}</div></div>
          <div><span class="label">Teams</span><div class="seg" data-k="mode"><button data-v="team" class="${st.mode === 'team' ? 'on' : ''}">Same team</button><button data-v="rivals" class="${st.mode === 'rivals' ? 'on' : ''}">Rival schools</button></div></div>
          <div><span class="label">Region</span><div class="seg" data-k="region">${Object.keys(REGIONS).map((r) => `<button data-v="${r}" class="${st.region === r ? 'on' : ''}">${r}</button>`).join('')}</div></div>
          ${st.mode === 'team' ? `<div><label class="label" for="mpc-school">School</label><select id="mpc-school" data-f="school" data-i="0">${schools.map((s, i) => `<option value="${i}" ${i === st.rows[0].school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select></div>` : ''}
        </div>
        <div class="mpc-rows">${st.rows.slice(0, st.n).map((r, i) => `<div class="mpc-row">
          <div class="mpc-who"><b>P${i + 1}</b>
            <select data-f="prof" data-i="${i}" aria-label="Player ${i + 1} profile">${profs.map((p) => `<option value="${esc(p.id)}" ${r.prof === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="new" ${r.prof === 'new' ? 'selected' : ''}>New player…</option></select>
            ${r.prof === 'new' ? `<input type="text" data-f="newName" data-i="${i}" value="${esc(r.newName)}" maxlength="24" placeholder="Player's name" aria-label="New player's name">` : ''}</div>
          <div class="mpc-name"><input type="text" data-f="first" data-i="${i}" value="${esc(r.first)}" maxlength="16" aria-label="Runner's first name"><input type="text" data-f="last" data-i="${i}" value="${esc(r.last)}" maxlength="18" aria-label="Runner's last name"></div>
          <div class="seg small" data-k="sex" data-i="${i}"><button data-v="F" class="${r.sex === 'F' ? 'on' : ''}">Girls</button><button data-v="M" class="${r.sex === 'M' ? 'on' : ''}">Boys</button></div>
          <div class="seg small" data-k="talent" data-i="${i}">${Object.entries(K.TALENT).map(([k, t]) => `<button data-v="${k}" class="${r.talent === k ? 'on' : ''}">${t.label}</button>`).join('')}</div>
          <div class="chips small" data-k="archetype" data-i="${i}">${Object.entries(K.ARCHETYPES).map(([k, t]) => `<button class="chip ${r.archetype === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div>
          ${st.mode === 'rivals' ? `<select data-f="school" data-i="${i}" aria-label="Player ${i + 1} school">${schools.map((s, k) => `<option value="${k}" ${k === r.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select>` : ''}
        </div>`).join('')}</div>
        <p class="muted mpc-small">${st.mode === 'team' ? 'Same school, same team. Girls and boys race in their own races.' : 'A school each, all in one region, so you meet at most meets.'} College and the pros are each runner's own choice. Track meets are run one player at a time.</p>
        <div class="q-go"><button class="btn go" id="mpc-go">Start freshman year</button><span class="muted" id="mpc-err"></span></div>
      </div></div>`, 'mpc-new');
  };
  render();
  const page = $('#scr-page');
  page.oninput = null; page.onkeydown = null;
  page.onchange = (e) => { if (e.target.dataset.f) { read(); if (e.target.dataset.f === 'prof' || e.target.id === 'mpc-school') render(); } };
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.o === 'back') return app.home();
    read();
    const g = b.closest('[data-k]');
    if (g && b.dataset.v) {
      const k = g.dataset.k;
      if (g.dataset.i != null) st.rows[+g.dataset.i][k] = b.dataset.v;
      else if (k === 'n') st.n = +b.dataset.v;
      else { st[k] = b.dataset.v; if (k === 'region') st.rows.forEach((r, i) => (r.school = i)); }
      return render();
    }
    if (b.id === 'mpc-go') {
      const rows = st.rows.slice(0, st.n), err = (t) => { $('#mpc-err').textContent = t; };
      const picked = rows.filter((r) => r.prof !== 'new').map((r) => r.prof);
      if (new Set(picked).size !== picked.length) return err('Each player needs their own profile.');
      if (rows.some((r) => r.prof === 'new' && !r.newName.trim())) return err('Give each new player a name.');
      if (st.mode === 'rivals' && new Set(rows.map((r) => r.school)).size !== rows.length) return err('Rival schools need a school each.');
      if (P.loadProfiles().list.length + rows.filter((r) => r.prof === 'new').length > P.MAX_PROFILES) return err('That is too many profiles for one device.');
      if (S.hasShared()) return err('There is already a shared career on this device.');
      const used = new Set();
      const players = rows.map((r, i) => {
        let prof = r.prof === 'new' ? null : P.profileById(r.prof);
        if (!prof) { const kit = KITS.find((k) => !used.has(k.k))?.k || 'red'; prof = P.addProfile(r.newName, kit); }
        used.add(prof.kit);
        return { prof: prof.id, kit: prof.kit, first: r.first.trim() || 'Runner', last: r.last.trim() || 'Runner', sex: r.sex, talent: r.talent, archetype: r.archetype, tactic: 'pack', school: HS_TEAMS[st.region][st.mode === 'team' ? rows[0].school : r.school], look: { ...LOOKS[i], hairStyle: r.sex === 'F' ? 'pony' : 'short', height: r.sex === 'F' ? 1.66 : 1.78 } };
      });
      const g2 = S.newShared({ mode: st.mode, region: st.region, players });
      handover(app, g2);
    }
  };
}

// --- the way in --------------------------------------------------------------------------------------
export function sharedEntry(app) {
  const g = S.loadShared();
  if (!g) return sharedNew(app);
  handover(app, g);
}

// whose turn it is, before they take the device
function standings(g) {
  return `<div class="tbl-wrap"><table class="res mpc-tbl"><thead><tr><th>Player</th><th>Runner</th><th class="opt">Team</th><th class="r">OVR</th><th class="r">Last race</th></tr></thead><tbody>${g.players.map((x) => {
    const c = x.c, h = [...c.history].reverse().find((e) => e.place), pf = P.profileById(x.prof);
    return `<tr class="${x === S.turnPlayer(g) ? 'me' : ''}"><td>${kitSwatch(x.kit)} ${esc(pf?.name || `P${x.slot + 1}`)}</td><td>${esc(fullName(c.ath))}<small class="muted"> ${esc(c.over ? 'Retired' : K.classLabel(c))}</small></td><td class="opt">${esc(c.team.name)}</td><td class="r">${Math.round(ovr(c.ath.a))}</td><td class="r">${h ? `${ordinal(h.place)}, ${esc(h.meet)}` : '—'}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}
const whoName = (x) => P.profileById(x.prof)?.name || fullName(x.c.ath);

// `report`: [{ x, title, lines }] from the week just played
export function handover(app, g, report = null) {
  setSharedRoute(route);
  if (S.allOver(g)) return finished(app, g);
  const x = S.turnPlayer(g);
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-o="menu">← Menu</button><span class="tag">Shared career, round ${g.round}</span></div>
      <h2>${esc(whoName(x))}'s turn</h2>
      <p class="lead">Pass the ${matchMedia('(pointer: coarse)').matches ? 'phone' : 'keyboard'} to ${esc(whoName(x))}.</p>
    </div></div>
    <div class="page"><div class="page-in mpc-hand">
      ${report ? report.map((r) => `<div class="panel"><h3>${kitSwatch(r.x.kit)} ${esc(r.title)}</h3><div class="log">${r.lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>`).join('') : ''}
      <div class="btn-row"><button class="btn go" data-o="go" style="font-size:20px">Start ${esc(whoName(x))}'s turn</button></div>
      ${standings(g)}
      <div class="btn-row"><button class="btn small ghost" data-o="del">Delete this shared career</button></div>
    </div></div>`, 'mpc-hand');
  $('#scr-page').onclick = (e) => {
    const o = e.target.closest('[data-o]')?.dataset.o;
    if (o === 'menu') return app.home();
    if (o === 'go') { g.turnStart = x.c.weeks || 0; S.saveShared(g); return careerScreen(app, x.c); }
    if (o === 'del') {
      const m = app.modal('<h3>Delete the shared career?</h3><p>Every runner in it goes. Profiles and their stats stay.</p><div class="btn-row"><button class="btn go" data-y="1">Delete</button><button class="btn" data-n="1">Keep it</button></div>');
      m.onclick = (e2) => { if (e2.target.closest('[data-y]')) { S.deleteShared(); app.closeModal(); app.home(); } else if (e2.target.closest('[data-n]') || e2.target === m) app.closeModal(); };
    }
  };
}

function finished(app, g) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="menu">← Menu</button></div><h2>Every career is over</h2></div></div>
    <div class="page"><div class="page-in mpc-hand">${standings(g)}<div class="btn-row"><button class="btn go" data-o="del">Clear it and start again</button></div></div></div>`);
  $('#scr-page').onclick = (e) => { const o = e.target.closest('[data-o]')?.dataset.o; if (o === 'menu') app.home(); if (o === 'del') { S.deleteShared(); sharedNew(app); } };
}

// Where a career goes back to: the turn player's week, or (once their week is played) the next player.
function route(app, c, flash) {
  const g = S.loadShared();
  const x = g?.players.find((y) => y.c === c);
  if (!g || !x) return app.home();
  if (x !== S.turnPlayer(g)) return handover(app, g);
  if (S.turnDone(g, x)) {
    S.endTurn(g);
    return handover(app, g, flash ? [{ x, title: `${fullName(c.ath)}: ${flash.title}`, lines: flash.lines }] : c.over ? [{ x, title: fullName(c.ath), lines: [{ t: 'Career over.' }] }] : null);
  }
  hub(app, c, flash, turnOpts(app, g, x));
}

// the hub's extras on a player's turn: whose turn, and racing a meet with the others
function turnOpts(app, g, x) {
  const others = S.partners(g, x);
  const waiting = others.filter((y) => !S.isReady(g, y));
  const head = `<div class="mpc-turn">${kitSwatch(x.kit)}<b>${esc(whoName(x))}'s turn</b><span>${others.length ? `Racing with ${others.map((y) => esc(fullName(y.c.ath))).join(', ')} this week.` : 'Set up your week.'}</span></div>`;
  const together = others.length ? `<button class="btn go" data-act="mp-ready" style="font-size:20px">${waiting.length ? `Done. Pass to ${esc(whoName(waiting[0]))}` : 'Done. On to the race'}</button><span class="muted mpc-small">${waiting.length ? 'The race is run once everyone in it has had their turn.' : 'Everyone in this race is ready.'}</span>` : null;
  return {
    head, together,
    onAct(act) {
      if (act !== 'mp-ready') return false;
      const grp = S.setReady(g, x);
      if (grp) raceDay(app, g, grp);
      else { S.endTurn(g); handover(app, g); }
      return true;
    },
  };
}

// --- race day: two or more of you in the one race -------------------------------------------------------
// the Screen pick (a view each, or one picture) is the quick race's, kept with it
const screenPick = () => ({ screen: store.get('harrier.quick', {})?.screen });
const setScreen = (v) => store.set('harrier.quick', { ...(store.get('harrier.quick', {}) || {}), screen: v });
function raceDay(app, g, grp) {
  const meet = K.current(grp[0].c).meet;
  setBookCareer(grp[0].c);
  const run = grp.filter((y) => K.squadFor(y.c, meet, { injured: !!K.outThisWeek(y.c), why: K.outThisWeek(y.c) || 'injured' }).runs);
  const pads = gamepads().length, touch = matchMedia('(pointer: coarse)').matches;
  const keys = touch ? Math.min(2, run.length) : 2 + Math.min(2, pads);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Race day</span></div><h2>${esc(meet.name)}</h2>
      <p class="lead">${run.length > 1 ? `${run.map((y) => esc(fullName(y.c.ath))).join(', ')} race together.` : run.length ? `${esc(fullName(run[0].c.ath))} races. The rest watch.` : 'Nobody here can race this one.'}</p></div></div>
    <div class="page"><div class="page-in mpc-hand">
      ${run.length > 1 ? `<ul class="mpc-keys">${run.map((y, i) => `<li>${kitSwatch(y.kit)} <b>${esc(fullName(y.c.ath))}</b> <span class="muted">${i >= keys ? 'auto-pace (needs a controller)' : touch ? (i ? 'right side of the screen' : 'left side of the screen') : ['arrow keys, Space to surge', 'W A S D, left Shift to surge', 'controller 1', 'controller 2'][i]}</span></li>`).join('')}</ul>${touch ? '<p class="muted mpc-small">Hold the phone sideways: one of you on each side.</p>' : ''}` : ''}
      ${run.length > 1 ? `<span class="label" style="margin-top:12px">Screen</span><div class="seg" data-k="screen"><button data-v="shared" class="${splitOn(screenPick()) ? '' : 'on'}">Shared view</button><button data-v="split" class="${splitOn(screenPick()) ? 'on' : ''}">Split screen</button></div>
      <p class="muted mpc-small" id="mpc-scr">${splitOn(screenPick()) ? 'A view each, following your own runner.' : 'One picture, following whoever of you is in front.'}</p>` : ''}
      <div class="btn-row">${run.length ? '<button class="btn go" data-o="race" style="font-size:20px">Race it</button>' : ''}<button class="btn" data-o="sim">${run.length ? 'Simulate it' : 'Watch the team race'}</button></div>
    </div></div>`, 'mpc-day');
  $('#scr-page').onclick = (e) => {
    const sv = e.target.closest('[data-k="screen"] [data-v]');
    if (sv) { setScreen(sv.dataset.v); for (const b of $$('[data-k="screen"] [data-v]')) b.classList.toggle('on', b === sv); const n = $('#mpc-scr'); if (n) n.textContent = sv.dataset.v === 'split' ? 'A view each, following your own runner.' : 'One picture, following whoever of you is in front.'; return; }
    const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
    const reps = new Map(grp.map((y) => [y, K.advanceWeek(y.c)]));
    const race = S.buildShared(grp, meet);
    const humans = race.runners.filter((r) => r.isPlayer).sort((a, b) => +a.ath.id.slice(1) - +b.ath.id.slice(1));
    humans.forEach((r, i) => { if (i >= keys) r.ctrl.auto = true; });
    const lead = grp[0];
    const myTeam = K.myTeamForRace(lead.c, meet).id;
    const after = () => done(app, g, grp, race, meet, reps);
    if (o === 'race' && humans.length > 1) runRace(app, { race, mode: 'player', myTeam, multi: localHooks(race, humans, { split: splitOn(screenPick()) }), onDone: after, continueLabel: 'Back to the team', onQuit: () => { race.simulateToEnd(0.25); after(); } });
    else if (o === 'race' && humans.length === 1) { race.localId = humans[0].ath.id; runRace(app, { race, mode: 'player', myTeam, onDone: after, continueLabel: 'Back to the team', onQuit: () => { race.simulateToEnd(0.25); after(); } }); }
    else {
      for (const r of humans) r.ctrl.auto = true;
      race.simulateToEnd(0.25);
      showResults(app, race, { mode: 'player', myTeam, onContinue: after, continueLabel: 'Back to the team' });
    }
  };
}
function done(app, g, grp, race, meet, reps) {
  const out = S.recordShared(g, grp, race, meet);
  const report = out.map((o) => ({ x: o.x, title: `${fullName(o.x.c.ath)}: ${meet.name}`, lines: [...o.lines, ...(reps.get(o.x)?.events || []).map((t) => ({ t }))] }));
  S.endTurn(g);
  handover(app, g, report);
}
