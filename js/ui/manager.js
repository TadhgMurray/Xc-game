// Team manager screens: setup, the programme hub (week, roster, schedule, poll,
// history), meet days, season review and recruiting.

import { $, $$, esc, clamp, fmtTime, ordinal } from '../util.js';
import { ATTRS, TACTICS } from '../sim/athlete.js';
import { courseById, DIVISIONS, xcDist, eventName } from '../data/courses.js';
import { HS_TEAMS, COLLEGES } from '../data/names.js';
import { CONFERENCES } from '../game/programs.js';
import { FOCUS, MILES, freshness } from '../game/training.js';
import { REGIONS } from '../game/schedule.js';
import * as D from '../game/manager.js';
import { runRace } from './raceScreen.js';
import { showResults } from './results.js';
import { animateRunner, fcText, fcMore } from './career.js';
import * as TR from './training.js';
import * as CO from '../game/coaching.js';
import * as W from '../game/workouts.js';
import * as TUT from './tutorial.js';

const { ovr, fullName, shortName } = D;
export const hasDynasty = () => !!D.loadDynasty();
export function managerEntry(app) { const d = D.loadDynasty(); if (!d) return setup(app); if (d.phase === 'recruit') return recruiting(app, d); if (d.wi >= d.sched.length) return seasonEnd(app, d); hub(app, d); }

const stars = (n) => '★'.repeat(n) + '<span style="opacity:.25">' + '★'.repeat(5 - n) + '</span>';
const sw = (t, h = 22) => `<span class="swatch" style="width:8px;height:${h}px;background:${t.colors[0]};border-color:${t.colors[1]}"></span>`;

// ---------------------------------------------------------------- setup
function setup(app) {
  const st = { tier: 'hs', sex: 'M', region: 'Northeast', school: 0, college: Math.max(0, COLLEGES.findIndex((c) => c[0] === 'Michigan')), build: 'contender', coach: 'Coach Reyes' };
  // a college's prestige for the chosen side (0: no team, e.g. West Virginia men)
  const cPr = (c) => c[st.sex === 'F' ? 5 : 4];
  const render = () => {
    const isHS = st.tier === 'hs';
    if (!cPr(COLLEGES[st.college])) st.college = Math.max(0, COLLEGES.findIndex((c) => c[0] === 'Michigan'));
    const pickT = isHS ? HS_TEAMS[st.region][st.school] : COLLEGES[st.college];
    const team = { name: pickT[0], short: pickT[1], colors: [pickT[2], pickT[3]], kitStyle: isHS ? 'sash' : 'stripe' };
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Take over a programme</h2>
        <p class="lead">Set the lineup, write the training, call the race, and rebuild every year when your seniors leave. Seven run, five score.</p>
      </div></div>
      <div class="page"><div class="page-in"><div class="grid2" style="align-items:start">
        <div style="display:grid;gap:20px">
          <div class="form-grid">
            <div><span class="label">Level</span><div class="seg" data-k="tier"><button data-v="hs" class="${isHS ? 'on' : ''}">High school</button><button data-v="college" class="${!isHS ? 'on' : ''}">College</button></div></div>
            <div><span class="label">Team</span><div class="seg" data-k="sex"><button data-v="M" class="${st.sex === 'M' ? 'on' : ''}">${isHS ? 'Boys' : 'Men'}</button><button data-v="F" class="${st.sex === 'F' ? 'on' : ''}">${isHS ? 'Girls' : 'Women'}</button></div></div>
            <div class="full"><label class="label" for="m-coach">Your name</label><input type="text" id="m-coach" value="${esc(st.coach)}" maxlength="24"></div>
            ${isHS ? `<div class="full"><span class="label">Region</span><div class="seg" data-k="region">${Object.keys(REGIONS).map((r) => `<button data-v="${r}" class="${st.region === r ? 'on' : ''}">${r}</button>`).join('')}</div></div>
              <div class="full"><label class="label" for="m-school">School</label><select id="m-school">${HS_TEAMS[st.region].map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select></div>`
      : `<div class="full"><label class="label" for="m-col">University</label><select id="m-col">${COLLEGES.map((c, i) => [c, i]).filter(([c]) => cPr(c) > 0).sort((a, b) => cPr(b[0]) - cPr(a[0])).map(([c, i]) => `<option value="${i}" ${i === st.college ? 'selected' : ''}>${esc(c[0])} · ${esc(CONFERENCES[c[7]].short)} · ${esc(c[6])} · prestige ${cPr(c)}</option>`).join('')}</select></div>`}
          </div>
          <div><span class="label">State of the programme</span><div class="plan-grid">${Object.entries(D.BUILDS).map(([k, b]) => `<button class="plan ${st.build === k ? 'on' : ''}" data-build="${k}"><b>${b.label}</b><span>${b.sub}</span></button>`).join('')}</div></div>
          <button class="btn go" id="m-go" style="font-size:22px;min-height:54px;justify-self:start">Take the job</button>
        </div>
        <div style="border-radius:10px;overflow:hidden;height:340px;position:relative;background:${team.colors[0]}"><canvas id="m-prev" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
          <div style="position:absolute;left:18px;top:16px;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.4)"><div style="font:800 40px/1 var(--cond)">${esc(team.name)}</div><div style="opacity:.85">${isHS ? esc(st.region) + ' · ' : esc(CONFERENCES[pickT[7]].short) + ' · '}${esc(DIVISIONS[isHS ? (st.sex === 'F' ? 'hsG' : 'hsB') : st.sex === 'F' ? 'colW' : 'colM'].label)}</div></div></div>
      </div></div></div>`, 'mgr-setup');
    const look = { skin: '#b57a50', hair: '#2e211a', hairStyle: st.sex === 'F' ? 'pony' : 'short', height: st.sex === 'F' ? 1.66 : 1.78, shoe: '#ffffff', sock: '#ffffff' };
    animateRunner($('#m-prev'), () => ({ look }), () => team, team.colors[0]);
  };
  render();
  const page = $('#scr-page');
  const sync = () => { st.coach = $('#m-coach')?.value.trim() || st.coach; };
  page.oninput = null;
  page.onchange = (e) => { sync(); if (e.target.id === 'm-school') { st.school = +e.target.value; render(); } if (e.target.id === 'm-col') { st.college = +e.target.value; render(); } };
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    sync();
    const g = b.closest('[data-k]');
    if (g && b.dataset.v) { st[g.dataset.k] = b.dataset.v; if (g.dataset.k === 'region') st.school = 0; return render(); }
    if (b.dataset.build) { st.build = b.dataset.build; return render(); }
    if (b.id === 'm-go') {
      const d = D.newDynasty({ tier: st.tier, sex: st.sex, region: st.region, team: st.tier === 'hs' ? HS_TEAMS[st.region][st.school] : COLLEGES[st.college], build: st.build, coach: st.coach });
      hub(app, d);
    }
  };
}

// ---------------------------------------------------------------- hub
let TAB = 'week';
function hub(app, d, flash) {
  const e = D.current(d);
  const meet = e.meet;
  const skipped = D.meetSkipped(d, e);
  const raceWeek = e.type === 'meet' && !skipped;
  const rank = D.poll(d).findIndex((x) => x.me) + 1;
  const tabs = [['week', 'This week'], ['roster', 'Roster'], ['schedule', 'Schedule'], ['poll', 'Rankings'], ['history', 'History']];
  app.page(`
    <div class="band" style="background:linear-gradient(90deg, ${d.team.colors[0]} 0 10px, transparent 10px), var(--turf)"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">Season ${d.season} · Week ${e.week}</span><span style="opacity:.85">${esc(DIVISIONS[D.divOf(d)].label)} · ${esc(d.coach)}</span></div>
      <h2>${esc(d.team.name)}</h2>
      <p class="lead">${rank ? `Ranked ${ordinal(rank)} nationally` : 'Unranked'} · Prestige ${d.prestige} · Goal: ${esc(d.goal.text)}</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px">
      <div class="seg" id="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" class="${TAB === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${flash ? `<div class="panel" id="flash" style="border-color:var(--ink);scroll-margin-top:12px"><h3>${esc(flash.title)}</h3><div class="log">${flash.lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>` : ''}
      <div id="tab-body">${TAB === 'week' ? weekTab(d, e, raceWeek, skipped) : TAB === 'roster' ? rosterTab(d) : TAB === 'schedule' ? schedTab(d) : TAB === 'poll' ? pollTab(d) : historyTab(d)}</div>
    </div></div>`, 'mgr-hub');
  if (flash) $('#flash')?.scrollIntoView({ block: 'nearest' });
  const page = $('#scr-page');
  const save = () => D.saveDynasty(d);
  const ctx = mgCtx(d, GRP);
  page.oninput = (ev) => {
    if (ev.target.id === 'miles') { ctx.plan.miles = +ev.target.value; d.auto = false; $('#mi-v').textContent = ctx.plan.miles + ' mi'; $('#risk').textContent = riskLine(d); }
  };
  page.onchange = (ev) => {
    const t = ev.target;
    if (t.id === 'miles') { D.saveDynasty(d); return hub(app, d); }
    if (TR.onChange(ctx, t, { save })) return hub(app, d);
    if (t.dataset.tac) { D.byId(d, t.dataset.tac).tactic = t.value; D.saveDynasty(d); }
    if (t.dataset.load) { D.byId(d, t.dataset.load).load = t.value; D.saveDynasty(d); }
    if (t.dataset.in) {
      const id = t.dataset.in;
      if (t.checked) { if (d.lineup.length >= 7) { t.checked = false; return app.toast('Seven is the limit. Take someone out first.'); } if (D.byId(d, id).injury) { t.checked = false; return app.toast('Injured runners cannot race.'); } d.lineup.push(id); }
      else d.lineup = d.lineup.filter((x) => x !== id);
      if (!d.lineup.includes(d.packLeader)) d.packLeader = d.lineup[0] || null;
      D.saveDynasty(d); hub(app, d);
    }
    if (t.name === 'pl') { d.packLeader = t.value; D.saveDynasty(d); }
  };
  page.onclick = (ev) => {
    const b = ev.target.closest('button, [data-ath]'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.tab) { TAB = b.dataset.tab; return hub(app, d); }
    if (TR.onClick(app, ctx, b, () => hub(app, d), { save })) return;
    if (b.dataset.grp) { GRP = b.dataset.grp; return hub(app, d); }
    if (b.dataset.talk) { CO.setTalk(d, CO.talkFor(d) === b.dataset.talk ? null : b.dataset.talk); save(); return hub(app, d); }
    if (b.dataset.ease) { const a = D.byId(d, b.dataset.ease); a.load = a.load === 'easy' ? 'normal' : 'easy'; save(); return hub(app, d); }
    if (b.dataset.ath && !ev.target.closest('select, input')) return athleteCard(app, d, b.dataset.ath);
    const act = b.dataset.act;
    if (act === 'auto') { D.autoLineup(d); D.saveDynasty(d); return hub(app, d, { title: 'Lineup set', lines: [{ t: 'Your seven fittest, healthiest runners are in.' }] }); }
    if (act === 'train') {
      const rep = D.advanceWeek(d);
      const st = D.nextWeek(d); D.saveDynasty(d);
      if (st === 'season-end') return seasonEnd(app, d);
      return hub(app, d, { title: 'Week done', lines: weekLines(rep, d) });
    }
    if (act === 'watch' || act === 'sim') {
      if (d.lineup.filter((id) => !D.byId(d, id)?.injury).length < 5) {
        const fit = d.roster.filter((x) => !x.injury).length;
        if (fit >= 5) return app.toast('Fewer than five healthy runners in your seven. Swap healthy runners in on the Roster tab.');
        // not enough healthy runners on the whole roster: race who you have, or sit the meet out
        const m = app.modal(`<h3>Only ${fit} healthy runner${fit === 1 ? '' : 's'}</h3><p>A team needs five finishers to score. ${fit ? 'You can still send who you have and race for individual places, or' : 'You can'} skip this meet and train through the week.</p>
          <div class="btn-row">${fit ? '<button class="btn go" data-x="race">Race them anyway</button>' : ''}<button class="btn ${fit ? '' : 'go'}" data-x="skip">Skip the meet</button></div>`);
        m.onclick = (e2) => {
          const x = e2.target.closest('[data-x]')?.dataset.x; if (!x) return;
          app.closeModal();
          if (x === 'race') return runMeet(act);
          const rep = D.advanceWeek(d);
          D.note(d, `Skipped the ${meet.name}: not enough healthy runners.`, 'bad');
          const st = D.nextWeek(d); D.saveDynasty(d);
          if (st === 'season-end') return seasonEnd(app, d);
          hub(app, d, { title: `${meet.name} skipped`, lines: weekLines(rep, d) });
        };
        return;
      }
      return runMeet(act);
    }
    function runMeet(act) {
      const rep = D.advanceWeek(d);
      const race = D.buildMeet(d, meet);
      const after = () => {
        const lines = [...D.recordMeet(d, race, meet), ...talkLine(d, race), ...weekLines(rep, d)];
        const st = D.nextWeek(d); D.saveDynasty(d);
        if (st === 'season-end') return seasonEnd(app, d, { title: meet.name, lines });
        TAB = 'week';
        hub(app, d, { title: meet.name, lines });
      };
      if (act === 'watch') runRace(app, { race, mode: 'manager', myTeam: d.team.id, onDone: after, continueLabel: 'Back to the programme', onQuit: () => { race.simulateToEnd(0.25); after(); } });
      else { race.simulateToEnd(0.25); showResults(app, race, { mode: 'manager', myTeam: d.team.id, onContinue: after, continueLabel: 'Back to the programme' }); }
    }
    if (act === 'quit') {
      const m = app.modal(`<h3>Resign from ${esc(d.team.name)}?</h3><p>This deletes the programme save. It cannot be undone.</p><div class="btn-row"><button class="btn go" data-x="yes">Resign</button><button class="btn" data-x="no">Stay on</button></div>`);
      m.onclick = (e2) => { const x = e2.target.closest('[data-x]')?.dataset.x; if (!x) return; app.closeModal(); if (x === 'yes') { D.deleteDynasty(); app.home(); } };
    }
  };
  TUT.onHub(app, d, 'manager', save); // the training tour: starts on a brand new programme
}

function riskLine(d) { const r = D.weekRisk(d); return `Average injury risk per runner: ${r < 0.02 ? 'low' : r < 0.06 ? 'moderate' : r < 0.12 ? 'high' : 'very high'} (${(r * 100).toFixed(1)}%). Individual loads are set on the roster.`; }
let GRP = 'v';
// the plan editor's context for a training group
function mgCtx(d, g) {
  const ph = CO.teamPhase(d);
  return { owner: d, plan: CO.planOf(d, g), tier: d.tier, part: 'xc', ath: null, est: null, event: null, get auto() { return !!d.auto; }, setAuto: (v) => { d.auto = v; if (v) CO.applyTeamAuto(d); }, why: W.PHASES[ph].what };
}
function talkLine(d, race) {
  const k = CO.talkFor(d); if (!k) return [];
  const ours = race.runners.filter((r) => r.teamId === d.team.id);
  const up = ours.filter((r) => CO.TALKS[k].fx(r.ath) > 0.003).map((r) => shortName(r.ath)), dn = ours.filter((r) => CO.TALKS[k].fx(r.ath) < 0).map((r) => shortName(r.ath));
  return [{ t: `Team talk (${CO.TALKS[k].label.toLowerCase()}): ${up.length ? `${up.join(', ')} ran lifted` : 'nobody much lifted'}${dn.length ? `; ${dn.join(', ')} tightened up` : ''}.`, k: dn.length > up.length ? 'bad' : 'good' }];
}
function weekLines(rep, d) {
  const L = [];
  if (d) L.push(...CO.workoutNotes(d, (id) => fullName(D.byId(d, id))));
  for (const a of rep.sore || []) L.push({ t: `${fullName(a)} has a sore ${a.sore}. Ease off this week or risk an injury.`, k: 'bad' });
  for (const a of rep.settled || []) L.push({ t: `${fullName(a)} eased off and the soreness settled.`, k: 'good' });
  for (const a of rep.freelance || []) L.push({ t: `${fullName(a)} ran the easy days too fast again. Not bought in.`, k: 'bad' });
  if (rep.risers.length) L.push({ t: `Improving: ${rep.risers.slice(0, 6).map(shortName).join(', ')}${rep.risers.length > 6 ? ` and ${rep.risers.length - 6} more` : ''}.`, k: 'good' });
  for (const a of rep.injuries) L.push({ t: `${fullName(a)} picked up an injury, out ${a.injury} week${a.injury > 1 ? 's' : ''}.`, k: 'bad' });
  for (const a of rep.returns) L.push({ t: `${fullName(a)} is back in full training.`, k: 'good' });
  if (!L.length) L.push({ t: 'A quiet week: everyone got the work in and nobody picked anything up.' });
  return L;
}

function weekTab(d, e, raceWeek, skipped) {
  const meet = e.meet, course = meet && courseById(meet.course);
  const M = MILES[d.tier];
  const seven = d.lineup.map((id) => D.byId(d, id)).filter(Boolean);
  const avgFresh = seven.length ? seven.reduce((s, a) => s + freshness(a), 0) / seven.length : 0;
  return `<div class="hub">
    <div class="week-card">
      ${TUT.link('manager')}
      <div class="when">Week ${e.week}${raceWeek ? ' · meet' : ''}</div>
      ${raceWeek ? `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(course.name)}, ${esc(course.place)} · ${meet.nTeams} teams · ${fcText(D.meetForecastFor(d, meet), course)}${meet.champ ? ' · <span class="tag red">Championship</span>' : ''}${meet.qualify ? ` · top ${meet.qualify.teams} teams advance` : ''}</p>${fcMore(D.meetForecastFor(d, meet), course)}`
      : skipped ? `<h3>${esc(meet.name)}</h3><p class="muted" style="margin:4px 0 0">The team did not qualify. Train, and build for next year.</p>` : `<h3>Training week</h3><p class="muted" style="margin:4px 0 0">${nextLine(d)}</p>`}
      ${raceWeek && meet.champ ? talkCard(d) : ''}
      ${soreCard(d)}
      <div class="tplan" style="margin-top:14px">${TR.seasonStrip(d)}
        <div class="seg grp-tabs">${[['v', `Varsity · ${d.lineup.length}`], ['jv', `JV · ${d.roster.length - d.lineup.length}`]].map(([k, l]) => `<button data-grp="${k}" class="${GRP === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${TR.planEditor(mgCtx(d, GRP), W.buildWeek(CO.planOf(d, GRP), { raceWeek: raceWeek && GRP === 'v', through: CO.planOf(d, GRP).through }), { raceWeek: raceWeek && GRP === 'v', champ: !!meet?.champ, label: GRP === 'v' ? 'The racing seven\'s week' : 'Everyone else\'s week' })}
      </div>
      <div class="muted" style="font-size:14px" id="risk">${riskLine(d)}</div>
      <div class="btn-row" style="margin-top:16px">${raceWeek ? `<button class="btn go" data-act="watch" style="font-size:20px">Coach the race</button><button class="btn" data-act="sim">Simulate it</button>` : `<button class="btn dark" data-act="train" style="font-size:20px">Train this week</button>`}</div>
    </div>
    <div style="display:grid;gap:18px;align-content:start">
      <div class="panel"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><h3>Racing seven</h3><button class="btn small" data-act="auto">Best seven</button></div>
        <p class="muted" style="font-size:14px;margin:0 0 8px">Average readiness ${(avgFresh >= 0 ? '+' : '') + (avgFresh * 100).toFixed(1)}%. Pack runners follow the pack leader (★). The bar is buy-in.</p>
        ${seven.map((a, i) => `<div data-ath="${a.id}" style="display:grid;grid-template-columns:1.6em minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line);cursor:pointer"><b class="num" style="font:800 18px var(--cond)">${i + 1}</b><span>${a.id === d.packLeader ? '★ ' : ''}<b>${esc(fullName(a))}</b> <span class="muted" style="font-size:13px">${D.yrLabel(a.yr)} · ${TACTICS[a.tactic].label} · ${esc(CO.PERS[a.pers]?.label || '')}</span> ${buyBar(a)}</span>${a.injury ? '<span class="tag red">Hurt</span>' : a.sore ? `<span class="tag red">Sore ${esc(a.sore)}</span>` : a.fatigue > 0.9 ? '<span class="tag">Tired</span>' : (a.sharp || 0) > 0.6 && !(a.stale > 0) ? '<span class="tag green">Sharp</span>' : a.stale > 0 ? '<span class="tag">Stale</span>' : '<span></span>'}<span class="tag">${ovr(a.a)}</span></div>`).join('')}
        ${seven.length < 7 ? `<p class="muted">Only ${seven.length} in the lineup. Add runners on the roster tab.</p>` : ''}</div>
      ${teamWorkoutPanel(d)}
      <div><h3 style="font-size:22px;margin-bottom:8px">Notebook</h3><div class="log">${d.log.slice(0, 8).map((l) => `<p class="${l.kind}">${esc(l.text)}</p>`).join('')}</div></div>
    </div></div>`;
}
function nextLine(d) {
  const nx = d.sched.slice(d.wi + 1).find((x) => x.type === 'meet' && !D.meetSkipped(d, x));
  return nx ? `Next meet: ${nx.meet.name} at ${courseById(nx.meet.course).name}, week ${nx.week}.` : 'No more meets this season.';
}

const buyBar = (a) => `<span class="buy ${a.buy < 0.4 ? 'lo' : a.buy < 0.6 ? 'mid' : ''}" title="Buy-in ${Math.round((a.buy ?? 0.6) * 100)}%"><i style="width:${Math.round((a.buy ?? 0.6) * 100)}%"></i></span>`;
function talkCard(d) {
  const k = CO.talkFor(d);
  const seven = d.lineup.map((id) => D.byId(d, id)).filter(Boolean);
  const mix = Object.entries(seven.reduce((o, a) => ((o[a.pers] = (o[a.pers] || 0) + 1), o), {})).map(([p, n]) => `${n} ${n > 1 ? CO.PERS[p].many : CO.PERS[p].label.toLowerCase()}`).join(', ');
  return `<div class="decide"><span class="label">Team talk before the championship</span><p>Your seven: ${esc(mix)}.</p>
    <div class="dopts three">${Object.entries(CO.TALKS).map(([t, o]) => `<button class="plan ${k === t ? 'on' : ''}" data-talk="${t}"><b>${esc(o.label)}</b><span>${esc(o.sub)}</span></button>`).join('')}</div></div>`;
}
function soreCard(d) {
  const sore = d.roster.filter((a) => a.sore && !a.injury);
  if (!sore.length) return '';
  return `<div class="decide"><span class="label">Sore runners</span>${sore.map((a) => `<div class="sore-row"><span><b>${esc(fullName(a))}</b>: sore ${esc(a.sore)}. ${a.load === 'easy' ? 'Easing off this week: it should settle.' : 'Keep training and it is 2.5 times as likely to become an injury.'}</span><button class="btn small ${a.load === 'easy' ? 'dark' : ''}" data-ease="${a.id}">${a.load === 'easy' ? 'Easing off ✓' : 'Ease off'}</button></div>`).join('')}</div>`;
}
function teamWorkoutPanel(d) {
  const tw = d.tw;
  if (!tw || !Object.keys(tw.groups || {}).length) return `<div class="panel"><h3>Team workouts</h3><p class="muted">Each group's Tuesday session shows up here after the week: who hit their paces, who was flying and who was tired.</p></div>`;
  const grp = (g, G) => {
    const S = W.SESSIONS[G.key];
    return `<span class="label" style="margin-top:8px">${g === 'v' ? 'Varsity' : 'JV'} · ${esc(S.label)}: ${esc(G.line)}</span>
    <div class="tbl-wrap"><table class="tw"><thead><tr><th>Runner</th><th class="r">${['tempo', 'fartlek'].includes(G.key) ? 'Pace /mi' : 'Avg rep'}</th><th class="r">vs target</th><th>Felt</th><th class="r">5K shape</th></tr></thead><tbody>
    ${G.rows.map((r) => { const a = D.byId(d, r.id); if (!a) return ''; const dv = r.target ? r.avg - r.target : null; return `<tr class="${r.tone || ''}"><td><button class="linkish" data-ath="${a.id}">${esc(shortName(a))}</button></td><td class="r num">${fmtTime(r.avg, r.avg < 100 ? 1 : 0)}</td><td class="r">${dv == null ? '' : Math.abs(dv) < 0.05 ? 'on target' : `${dv > 0 ? '+' : '−'}${Math.abs(dv).toFixed(1)} s`}</td><td>${esc(r.fs || '')}</td><td class="r num">${r.shape ? fmtTime(r.shape, 0) : ''}${r.trend ? ` <small style="color:${r.trend > 0 ? 'var(--turf)' : 'var(--flag)'}">${r.trend > 0 ? '▲' : '▼'}${Math.abs(r.trend)}</small>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div>`;
  };
  return `<div class="panel"><div class="fc-h"><h3>Team workouts</h3><span class="muted" style="font-size:14px">Week ${tw.w}</span></div>${Object.entries(tw.groups).map(([g, G]) => grp(g, G)).join('')}
    <p class="muted" style="font-size:13px;margin:8px 0 0">Targets come from each runner's last workout. Faded: they couldn't hold the pace to the end, usually from fatigue.</p></div>`;
}

function rosterTab(d) {
  const rows = [...d.roster].sort((a, b) => (d.lineup.includes(b.id) - d.lineup.includes(a.id)) || ovr(b.a) - ovr(a.a));
  return `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><button class="btn small" data-act="auto">Pick the best seven</button><span class="muted">${d.lineup.length}/7 in the lineup · ${d.roster.length} on the roster · tap a name for details</span></div>
  <div class="tbl-wrap"><table class="res roster"><thead><tr><th>Run</th><th>PL</th><th>Name</th><th>Yr</th><th class="r">OVR</th><th>Pot</th>${ATTRS.map((x) => `<th class="r" title="${esc(x.label)}">${x.short}</th>`).join('')}<th>Type</th><th>Buy-in</th><th class="r">5K shape</th><th>Style</th><th>Load</th><th>Status</th></tr></thead><tbody>
  ${rows.map((a) => { const inL = d.lineup.includes(a.id); return `<tr class="${inL ? 'mine' : ''}">
    <td><input type="checkbox" data-in="${a.id}" ${inL ? 'checked' : ''} aria-label="In the racing seven"></td>
    <td><input type="radio" name="pl" value="${a.id}" ${d.packLeader === a.id ? 'checked' : ''} ${inL ? '' : 'disabled'} aria-label="Pack leader"></td>
    <td><button class="linkish" data-ath="${a.id}">${esc(fullName(a))}</button>${d.project === a.id ? ' <span class="tag green" title="Your development project">Project</span>' : ''}${a.walk ? ' <span class="tag" title="Walk-on">W/O</span>' : ''}</td><td>${D.yrLabel(a.yr)}</td><td class="r"><b>${ovr(a.a)}</b></td><td class="stars">${stars(D.potStars(a.scout ?? a.pot, d.tier))}</td>
    ${ATTRS.map((x) => `<td class="r">${Math.round(a.a[x.k])}</td>`).join('')}
    <td class="pers">${esc(CO.PERS[a.pers]?.label || '')}</td><td>${buyBar(a)}</td><td class="r num">${CO.shapeText(a)}</td>
    <td><select data-tac="${a.id}" aria-label="Racing style">${Object.entries(TACTICS).map(([k, t]) => `<option value="${k}" ${a.tactic === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select></td>
    <td><select data-load="${a.id}" aria-label="Training load">${Object.entries(D.LOADS).map(([k, t]) => `<option value="${k}" ${(a.load || 'normal') === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select></td>
    <td>${a.injury ? `<span class="tag red">Out ${a.injury} wk</span>` : a.sore ? `<span class="tag red">Sore ${esc(a.sore)}</span>` : a.fatigue > 0.9 ? '<span class="tag">Tired</span>' : '<span class="tag green">Fit</span>'}</td></tr>`; }).join('')}
  </tbody></table></div>
  <p class="muted" style="font-size:14px">Pot is the scouts' read on a runner's ceiling. PL marks the pack leader: teammates who run as a pack will try to stay with them. Buy-in is how much a runner believes in your training: bought-in runners get up to 15% more out of it. 5K shape is what their last workout said.</p>`;
}

function athleteCard(app, d, id) {
  const a = D.byId(d, id); if (!a) return;
  const best = Object.entries(a.best || {}).map(([k, t]) => { const [c, dist] = k.split(':'); return `${courseById(c).name} ${xcDist(+dist)}: <b>${fmtTime(t)}</b>`; });
  const brt = D.bestRating(d, a);
  if (brt) best.unshift(`Best rating <b>${brt.pts}</b>${brt.meet ? ` (${esc(brt.meet)}, S${brt.s})` : ''}, worth ${fmtTime(brt.flat, 0)} for ${eventName(brt.ev)} on a flat track`);
  const m = app.modal(`<div style="display:grid;grid-template-columns:150px minmax(0,1fr);gap:18px;align-items:start">
    <div style="height:190px;border-radius:8px;overflow:hidden;position:relative"><canvas id="ac" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>
    <div><h3 style="margin:0">${esc(fullName(a))}</h3><p class="muted" style="margin:2px 0 10px">${D.yrLabel(a.yr)} · age ${a.age} · OVR ${ovr(a.a)} · <span class="stars">${stars(D.potStars(a.scout ?? a.pot, d.tier))}</span></p>
      <div class="ratings">${ATTRS.map((x) => `<div class="rating" title="${esc(x.tip)}"><span>${x.label}</span><span class="bar"><i style="width:${a.a[x.k]}%"></i></span><span class="v">${Math.round(a.a[x.k])}</span></div>`).join('')}</div></div></div>
    <p style="margin:14px 0 4px">Fitness ${Math.round(a.fitness * 100)}% · fatigue ${Math.round(a.fatigue * 100)}% · morale ${Math.round((a.morale ?? 0.6) * 100)}%${a.injury ? ` · <b style="color:var(--flag)">injured, ${a.injury} wk</b>` : a.sore ? ` · <b style="color:var(--flag)">sore ${esc(a.sore)}</b>` : ''}</p>
    <p style="margin:0 0 4px"><b>${esc(CO.PERS[a.pers].label)}</b>: ${esc(CO.PERS[a.pers].sub)} Buy-in ${buyBar(a)} ${Math.round(a.buy * 100)}% · in ${CO.shapeText(a)} shape for 5K${a.walk ? ' · walk-on' : ''}.</p>
    ${best.length ? `<p class="muted" style="font-size:14px;margin:0">${best.join(' · ')}</p>` : ''}
    <div class="btn-row" style="margin-top:14px"><button class="btn ${d.project === a.id ? 'dark' : ''}" data-x="project">${d.project === a.id ? 'Your project ✓' : 'Make them your project'}</button><button class="btn" data-x="close">Close</button></div>
    <p class="muted" style="font-size:13px;margin:8px 0 0">One runner at a time gets your extra attention: 30% more out of training, and their buy-in rises every week. Good for a walk-on with room to grow.</p>`);
  animateRunner($('#ac'), () => a, () => d.team, d.team.colors[0]);
  m.onclick = (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'project') { d.project = d.project === a.id ? null : a.id; D.saveDynasty(d); app.closeModal(); return hub(app, d); }
    if (e.target === m || x) app.closeModal();
  };
}

function schedTab(d) {
  return `<ul class="sched" style="max-width:820px">${d.sched.filter((x) => x.type === 'meet').map((x) => {
    const r = d.results[d.season + ':' + x.meet.key];
    const sk = D.meetSkipped(d, x) && x.week <= D.current(d).week;
    return `<li class="${x.week === D.current(d).week ? 'now' : x.week < D.current(d).week ? 'done' : ''}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(courseById(x.meet.course).name)} · ${x.meet.nTeams} teams${x.meet.needs ? ' · must qualify' : ''}</small></span><span class="rs">${r ? (r.teamPlace ? `${ordinal(r.teamPlace)} / ${r.of} · ${r.score} pts` : 'No score') : sk ? 'DNQ' : ''}</span></li>`;
  }).join('')}</ul>`;
}

function pollTab(d) {
  const P = D.poll(d);
  return `<div class="tbl-wrap" style="max-width:640px"><table class="res"><thead><tr><th>#</th><th>Programme</th><th class="r">Rating</th></tr></thead><tbody>
    ${P.map((x, i) => { const t = D.teamName(d, x.id); return `<tr class="${x.me ? 'me' : ''}"><td class="pl">${i + 1}</td><td>${sw(t, 16)}${esc(t.name)}</td><td class="r">${(x.r + 70).toFixed(1)}</td></tr>`; }).join('')}
  </tbody></table></div>${P.some((x) => x.me) ? '' : '<p class="muted">You are outside the top 25.</p>'}`;
}

function historyTab(d) {
  return `<div class="grid2" style="align-items:start">
    <div class="panel"><h3>Trophy case</h3>${d.trophies.length ? `<div class="chips">${d.trophies.map((t) => `<span class="trophy ${t.place === 2 ? 's' : t.place === 3 ? 'b' : ''}"><i></i>${esc(t.place === 1 && !t.indiv ? 'Team champions, ' + t.label : t.place > 1 ? ordinal(t.place) + ', ' + t.label : t.label)} · S${t.s}</span>`).join('')}</div>` : '<p class="muted">Nothing yet.</p>'}</div>
    <div class="panel"><h3>Seasons</h3>${(d.hist || []).length ? d.hist.map((h) => `<p style="margin:0 0 8px"><b>Season ${h.s}</b> · final rank ${h.rank ? ordinal(h.rank) : 'unranked'} · ${h.met ? '<span class="tag green">Goal met</span>' : '<span class="tag">Goal missed</span>'}<br><span class="muted" style="font-size:14px">${h.rows.map((r) => `${esc(r.meet)} ${r.place ? ordinal(r.place) : '—'}`).join(' · ')}</span></p>`).join('') : '<p class="muted">Your first season is under way.</p>'}</div>
  </div><div class="btn-row" style="margin-top:20px"><button class="btn small ghost" data-act="quit">Resign</button></div>`;
}

// ---------------------------------------------------------------- season end and recruiting
function seasonEnd(app, d, flash) {
  const rev = D.seasonReview(d);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Season ${d.season} review</span></div><h2>${rev.met ? 'Goal met' : 'Goal missed'}</h2>
      <p class="lead">${esc(d.team.name)} finish the year ranked ${rev.rank ? ordinal(rev.rank) : 'outside the top 25'}. The goal was: ${esc(rev.goal.text)}</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px">
      ${flash ? `<div class="panel"><h3>${esc(flash.title)}</h3><div class="log">${flash.lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>` : ''}
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Wk</th><th>Meet</th><th>Course</th><th class="r">Team</th><th class="r">Score</th><th>First runner</th></tr></thead><tbody>
        ${rev.rows.map((h) => `<tr><td>${h.week}</td><td>${esc(h.meet)}</td><td>${esc(courseById(h.course).name)}</td><td class="r">${h.teamPlace ? `${ordinal(h.teamPlace)} / ${h.of}` : '—'}</td><td class="r">${h.score ?? '—'}</td><td>${h.top ? `${esc(h.top.name)} (${ordinal(h.top.place)})` : '—'}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="btn-row"><button class="btn go" id="m-off" style="font-size:20px">Graduation and recruiting</button></div>
    </div></div>`);
  $('#m-off').onclick = () => { const r = D.beginOffseason(d); recruiting(app, d, r.grads); };
}

let RSORT = 'ovr';
function recruiting(app, d, grads) {
  const isC = d.tier === 'college';
  const offers = d.prospects.filter((p) => p.offered).length;
  const slots = D.slots(d);
  const list = [...d.prospects].sort((a, b) => RSORT === 'pot' ? b.scout - a.scout : RSORT === 'int' ? b.interest - a.interest : ovr(b.a) - ovr(a.a));
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Off-season ${d.season}</span></div><h2>${isC ? 'Recruiting' : 'Tryouts'}</h2>
      <p class="lead">${(grads || d.grads || []).length ? `Graduating: ${(grads || d.grads).map((g) => esc(g.name ?? fullName(g))).join(', ')}. ` : ''}${slots} roster spot${slots === 1 ? '' : 's'} open. ${isC ? `Scout to see a recruit's real ceiling, visit to raise their interest, then offer. Not everyone you offer will sign.` : 'Incoming freshmen. Scout to see who has a real ceiling, then keep the ones you want.'}</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:16px">
      <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
        <span class="tag" style="font-size:16px;padding:6px 10px">${d.points} ${isC ? 'scouting / visit' : 'scouting'} point${d.points === 1 ? '' : 's'}</span>
        <span class="tag" style="font-size:16px;padding:6px 10px">${offers} ${isC ? 'offer' : 'pick'}${offers === 1 ? '' : 's'} · ${slots} spot${slots === 1 ? '' : 's'}</span>
        <span class="seg" data-sort>${[['ovr', 'Ready now'], ['pot', 'Ceiling'], ...(isC ? [['int', 'Interest']] : [])].map(([k, l]) => `<button data-sort="${k}" class="${RSORT === k ? 'on' : ''}">${l}</button>`).join('')}</span>
      </div>
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Name</th>${isC ? '<th>From</th>' : ''}<th class="r">OVR</th><th>Ceiling</th>${ATTRS.slice(0, 5).map((x) => `<th class="r">${x.short}</th>`).join('')}${isC ? '<th>Interest</th>' : ''}<th></th></tr></thead><tbody>
        ${list.map((p) => `<tr class="${p.offered ? 'mine' : ''}"><td><b>${esc(fullName(p))}</b></td>${isC ? `<td>${esc(p.from)}</td>` : ''}<td class="r"><b>${ovr(p.a)}</b></td><td class="stars" title="${p.scouted ? 'Scouted' : 'Estimate'}">${stars(D.potStars(p.scout, d.tier))}${p.scouted ? '' : ' <span class="muted" style="font-size:12px">?</span>'}</td>
          ${ATTRS.slice(0, 5).map((x) => `<td class="r">${Math.round(p.a[x.k])}</td>`).join('')}
          ${isC ? `<td><span class="bar" style="display:inline-block;width:70px;height:8px;background:var(--chalk);border-radius:4px;overflow:hidden;vertical-align:middle"><i style="display:block;height:100%;width:${p.interest * 100}%;background:${p.interest > 0.6 ? 'var(--turf)' : p.interest > 0.35 ? 'var(--gold)' : 'var(--flag)'}"></i></span> ${Math.round(p.interest * 100)}%</td>` : ''}
          <td style="white-space:nowrap"><button class="btn small" data-scout="${p.id}" ${p.scouted || d.points <= 0 ? 'disabled' : ''}>Scout</button>${isC ? ` <button class="btn small" data-visit="${p.id}" ${d.points <= 0 ? 'disabled' : ''}>Visit</button>` : ''} <button class="btn small ${p.offered ? 'dark' : ''}" data-offer="${p.id}">${p.offered ? (isC ? 'Offered' : 'Keeping') : isC ? 'Offer' : 'Keep'}</button></td></tr>`).join('')}
      </tbody></table></div>
      <div class="btn-row"><button class="btn go" id="sign" style="font-size:20px">${isC ? 'Signing day' : 'Finalise the roster'}</button></div>
    </div></div>`, 'mgr-recruit');
  const page = $('#scr-page');
  page.onchange = page.oninput = null;
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sort) { RSORT = b.dataset.sort; return recruiting(app, d, grads); }
    if (b.dataset.scout) { D.scout(d, b.dataset.scout); D.saveDynasty(d); return recruiting(app, d, grads); }
    if (b.dataset.visit) { D.visit(d, b.dataset.visit); D.saveDynasty(d); return recruiting(app, d, grads); }
    if (b.dataset.offer) {
      const p = d.prospects.find((x) => x.id === b.dataset.offer);
      const cap = isC ? slots + 3 : slots;
      if (!p.offered && d.prospects.filter((x) => x.offered).length >= cap) return app.toast(isC ? `You can have ${cap} offers out at once.` : 'No roster spots left.');
      p.offered = !p.offered; D.saveDynasty(d); return recruiting(app, d, grads);
    }
    if (b.id === 'sign') {
      const r = D.signingDay(d);
      TAB = 'week';
      hub(app, d, { title: isC ? 'Signing day' : 'Roster set', lines: [
        ...r.signed.map((p) => ({ t: `${fullName(p)} signed. OVR ${ovr(p.a)}.`, k: 'good' })),
        ...r.lost.map((p) => ({ t: `${fullName(p)} chose another programme.`, k: 'bad' })),
        ...(r.walk.length ? [{ t: `${r.walk.length} walk-on${r.walk.length > 1 ? 's' : ''} joined to fill the roster.` }] : []),
        { t: `Season ${d.season}: ${d.goal.text}` },
      ] });
    }
  };
}
