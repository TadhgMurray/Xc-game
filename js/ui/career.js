// Career mode screens.

import { $, $$, esc, clamp, fmtTime, ordinal, RNG } from '../util.js';
import { ATTRS, TACTICS, ovr, fullName, shortName } from '../sim/athlete.js';
import { courseById, DIVISIONS, raceDistance, eventName, xcDist } from '../data/courses.js';
import { HS_TEAMS } from '../data/names.js';
import { FOCUS, MILES, freshness, formLabel, SITES, INJURIES, REHAB, CAUSES, NIGGLE_WORD, REST_FIT, CROSS_KEEP, niggleLevel, siteName, topCauses, worstNiggle, injuryFor, injuryName, injuryChances, totalChance } from '../game/training.js';
import { REGIONS } from '../game/schedule.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import * as T from '../game/track.js';
import * as I from '../game/indoor.js';
import { isRelayKey, relayLine } from '../game/careerRelay.js';
import { evShort } from '../data/events.js';
import { programById, conferenceOf, PHILOSOPHY, CULTURE, trainingMods, scholLabel } from '../game/programs.js';
import { recruitingBoard, offseasonScreen, inboxHtml } from './recruiting.js';
import { runRace } from './raceScreen.js';
import { forecastShort, forecastLines } from '../sim/weather.js';
import { showResults } from './results.js';
import { bestsPanel } from './bests.js';
import { computePose, drawRunnerFigure, kitFor } from '../render/runner.js';
import * as TR from './training.js';

export const hasCareer = () => !!K.loadCareer();
export function careerEntry(app) {
  const c = K.loadCareer(); if (!c) return create(app);
  if (c.phase === 'recruit') return signingDay(app, c);
  if (c.phase === 'offseason' || c.phase === 'portal') return offseason(app, c);
  if (c.phase === 'pro-decision') return proDecision(app, c);
  if (c.phase === 'retire') return summary(app, c);
  if (c.wi >= c.sched.length) return seasonEnd(app, c);
  hub(app, c);
}

const SKINS = ['#f6d7bd', '#f1c9a5', '#e5b48f', '#d19a6e', '#b57a50', '#8d5a3b', '#6b4029', '#4a2c1d'];
const HAIRS = ['#151515', '#2e211a', '#6b4428', '#a06a3a', '#d4a55a', '#e6c88a', '#7a2e1d'];
const STYLES = { M: ['short', 'buzz', 'curly', 'cap', 'long'], F: ['pony', 'bun', 'braid', 'short', 'cap'] };
const STYLE_LABEL = { short: 'Short', buzz: 'Buzz', curly: 'Curls', cap: 'Cap', long: 'Long', pony: 'Ponytail', bun: 'Bun', braid: 'Braid' };

// animated runner on a small canvas, stops itself when the canvas leaves the page
export function animateRunner(cv, getAth, getTeam, bg = '#0f3d2e') {
  let ph = 0, last = performance.now();
  const loop = (now) => {
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; ph += dt * 1.55 * Math.PI * 2;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // mown stripes sliding past
    const off = (now / 1000 * 140) % 60;
    for (let x = -off; x < W; x += 60) { ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(x, H * 0.72, 30, H); }
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, H * 0.72, W, 2);
    const ath = getAth(), team = getTeam();
    const k = H / 2.35;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.86, k * 0.42, k * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    const pose = computePose(ph, { height: ath.look.height, gait: 1, arm: 1, intensity: 1.05, lean: 0.14 });
    ctx.save(); ctx.translate(W / 2, H * 0.86); ctx.scale(k, -k);
    drawRunnerFigure(ctx, pose, ath.look, kitFor(team), { phase: ph });
    ctx.restore();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- creation
function create(app) {
  const st = { first: 'Jordan', last: 'Reyes', sex: 'M', region: 'Northeast', school: 0, archetype: 'balanced', talent: 'prospect', tactic: 'pack', look: { skin: '#d19a6e', hair: '#2e211a', hairStyle: 'short', height: 1.78, shoe: '#ff5a36', sock: '#ffffff', gait: 1, arm: 1 } };
  const teamOf = () => { const t = HS_TEAMS[st.region][st.school]; return { id: 'preview' + t[1], name: t[0], short: t[1], colors: [t[2], t[3]], kitStyle: 'sash' }; };
  const render = () => {
    const schools = HS_TEAMS[st.region];
    const T = K.TALENT[st.talent], A = K.ARCHETYPES[st.archetype];
    const est = { end: T.lvl, spd: T.lvl - 4, hil: T.lvl - 3, mud: T.lvl - 6, kck: T.lvl - 5, iq: T.lvl - 8, con: T.lvl - 6 };
    for (const [k, d] of Object.entries(A.mod)) est[k] += d;
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>New career</h2>
        <p class="lead">Four years of high school, four of college, then the senior circuit. Train every week, race the big meets, and find out how far you can go.</p>
      </div></div>
      <div class="page"><div class="page-in">
        <div class="grid2" style="align-items:start">
          <div style="display:grid;gap:20px">
            <div class="form-grid">
              <div><label class="label" for="c-first">First name</label><input type="text" id="c-first" value="${esc(st.first)}" maxlength="16"></div>
              <div><label class="label" for="c-last">Last name</label><input type="text" id="c-last" value="${esc(st.last)}" maxlength="18"></div>
              <div><span class="label">Division</span><div class="seg" data-k="sex"><button data-v="M" class="${st.sex === 'M' ? 'on' : ''}">Boys</button><button data-v="F" class="${st.sex === 'F' ? 'on' : ''}">Girls</button></div></div>
              <div><span class="label">Region</span><div class="seg" data-k="region">${Object.keys(REGIONS).map((r) => `<button data-v="${r}" class="${st.region === r ? 'on' : ''}">${r}</button>`).join('')}</div></div>
              <div class="full"><label class="label" for="c-school">High school</label><select id="c-school">${schools.map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select>
                <div class="muted" style="font-size:14px;margin-top:6px">Home courses: ${REGIONS[st.region].courses.map((id) => courseById(id).name).join(', ')}</div></div>
            </div>
            <div><span class="label">Talent</span><div class="plan-grid">${Object.entries(K.TALENT).map(([k, t]) => `<button class="plan ${st.talent === k ? 'on' : ''}" data-talent="${k}"><b>${t.label}</b><span>${t.sub}</span></button>`).join('')}</div></div>
            <div><span class="label">Type of runner</span><div class="plan-grid">${Object.entries(K.ARCHETYPES).map(([k, t]) => `<button class="plan ${st.archetype === k ? 'on' : ''}" data-arch="${k}"><b>${t.label}</b><span>${t.sub}</span></button>`).join('')}</div></div>
            <div><span class="label">Racing style when simulated</span><div class="chips" data-k="tactic">${Object.entries(TACTICS).map(([k, t]) => `<button class="chip ${st.tactic === k ? 'on' : ''}" data-v="${k}" title="${esc(t.tip)}">${t.label}</button>`).join('')}</div></div>
          </div>
          <div style="display:grid;gap:16px;position:sticky;top:16px">
            <div style="border-radius:10px;overflow:hidden;height:300px;position:relative"><canvas id="c-prev" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
              <div style="position:absolute;left:16px;bottom:12px;color:#fff"><div style="font:800 30px/1 var(--cond)" id="c-pname">${esc(st.first)} ${esc(st.last)}</div><div style="opacity:.8">${esc(schools[st.school][0])} · Class of ${new Date().getFullYear() + 4}</div></div></div>
            <div style="display:grid;gap:10px">
              <div><span class="label">Skin</span><div class="chips">${SKINS.map((c) => `<button class="chip ${st.look.skin === c ? 'on' : ''}" data-skin="${c}" aria-label="Skin tone" style="width:40px;padding:0;background:${c};border-color:${st.look.skin === c ? 'var(--ink)' : 'transparent'}"></button>`).join('')}</div></div>
              <div><span class="label">Hair</span><div class="chips">${HAIRS.map((c) => `<button class="chip" data-hair="${c}" aria-label="Hair colour" style="width:40px;padding:0;background:${c};border-color:${st.look.hair === c ? 'var(--flag)' : 'transparent'};border-width:3px"></button>`).join('')}</div></div>
              <div class="chips">${STYLES[st.sex].map((h) => `<button class="chip ${st.look.hairStyle === h ? 'on' : ''}" data-style="${h}">${STYLE_LABEL[h]}</button>`).join('')}</div>
            </div>
            <div class="panel"><h3 style="font-size:20px">Starting ratings, roughly</h3><div class="ratings">${ATTRS.map((x) => `<div class="rating"><span>${x.label}</span><span class="bar"><i style="width:${clamp(est[x.k], 0, 99)}%"></i></span><span class="v">${Math.round(est[x.k])}</span></div>`).join('')}</div>
              <p class="muted" style="font-size:14px;margin:10px 0 0">Ceiling: ${T.pot[0]}–${T.pot[1]} endurance. You will not know exactly until you get there.</p></div>
            <button class="btn go" id="c-go" style="font-size:22px;min-height:54px">Start freshman year</button>
          </div>
        </div>
      </div></div>`, 'career-create');
    animateRunner($('#c-prev'), () => ({ look: st.look }), teamOf);
  };
  render();
  const sync = () => { st.first = $('#c-first')?.value.trim() || st.first; st.last = $('#c-last')?.value.trim() || st.last; };
  const page = $('#scr-page');
  page.onchange = (e) => { if (e.target.id === 'c-school') { sync(); st.school = +e.target.value; render(); } };
  page.oninput = (e) => { if (e.target.id === 'c-first' || e.target.id === 'c-last') $('#c-pname').textContent = `${$('#c-first').value} ${$('#c-last').value}`; };
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    sync();
    const grp = b.closest('[data-k]');
    if (grp && b.dataset.v) {
      st[grp.dataset.k] = b.dataset.v;
      if (grp.dataset.k === 'region') st.school = 0;
      if (grp.dataset.k === 'sex') { st.look.hairStyle = STYLES[st.sex][0]; st.look.height = st.sex === 'F' ? 1.66 : 1.78; }
      return render();
    }
    if (b.dataset.talent) { st.talent = b.dataset.talent; return render(); }
    if (b.dataset.arch) { st.archetype = b.dataset.arch; return render(); }
    if (b.dataset.skin) { st.look.skin = b.dataset.skin; return render(); }
    if (b.dataset.hair) { st.look.hair = b.dataset.hair; return render(); }
    if (b.dataset.style) { st.look.hairStyle = b.dataset.style; return render(); }
    if (b.id === 'c-go') {
      const c = K.newCareer({ ...st, school: HS_TEAMS[st.region][st.school] });
      hub(app, c);
    }
  };
}

// ---------------------------------------------------------------- hub
function stars(n) { return '★'.repeat(n) + '☆'.repeat(5 - n); }
const potStars = (a) => clamp(Math.round((a.pot - 70) / 6), 1, 5);

function meter(label, v, max = 1, warn = false, txt) {
  return `<div class="meter"><span class="label">${label}</span><div class="bar ${warn ? 'warn' : ''}"><i style="width:${clamp(v / max, 0, 1) * 100}%"></i></div><div class="v">${txt ?? Math.round((v / max) * 100) + '%'}</div></div>`;
}

export function hub(app, c, flash) {
  K.autoPlan(c);
  const a = c.ath, e = K.current(c);
  const skipped = K.meetSkipped(c, e);
  const raceWeek = e.type === 'meet' && !skipped;
  const M = MILES[c.tier];
  const prog = K.program(c);
  const mods = prog ? trainingMods(prog, { redshirt: c.redshirt }) : {};
  const risk = K.weekRisk(c);
  const ready = freshness(a);
  const outWhy = K.outThisWeek(c);
  const body = a.body || {};
  const pending = a.injury > 0 ? (body.inj && !body.inj.chosen ? 'rehab' : null) : body.flare ? 'niggle' : null;
  const hs = healthMeter(c);
  const r = (k) => Math.round(a.a[k]);
  const divKey = K.divFor(c.tier, c.sex);
  const meet = e.meet;
  const course = meet ? courseById(meet.course) : null;
  const sq = raceWeek ? K.squadFor(c, meet, { injured: !!outWhy, why: outWhy || 'injured' }) : null;
  const cp = K.coachPlanFor(c);
  const onPlan = cp && cp.focus === c.plan.focus && Math.abs(cp.miles - c.plan.miles) <= 5;
  const prs = Object.entries(c.prs).map(([k, v]) => { const [cid, d] = k.split(':'); return { c: courseById(cid), d: +d, ...v }; }).sort((x, y) => x.d - y.d || x.time - y.time);
  const nextMeet = c.sched.slice(c.wi + 1).find((x) => x.type === 'meet' && !K.meetSkipped(c, x));
  const trk = T.inTrack(c);
  const ten = trk && raceWeek ? T.trackEntry(c, meet, { injured: !!outWhy }) : null;
  const going = T.meetInProgress(c, meet);
  const tRuns = going ? T.nextEvent(c, meet) != null : ten?.runs;
  const wk = K.thisWeek(c);
  const temp = raceWeek ? (trk ? T.venueCourse(meet) : course)?.temp ?? 12 : null;
  const iRace = raceWeek && !outWhy && (trk ? tRuns : sq?.runs);
  app.page(`
    <div class="band"><div class="band-in" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:end">
      <div>
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">${esc(K.classLabel(c))}</span><span style="opacity:.85">${esc(c.team.name)} · ${esc(DIVISIONS[divKey].label)}${prog ? ` · ${esc(conferenceOf(prog).name)}` : ''}</span></div>
        <h2>${esc(fullName(a))}</h2>
        <p class="lead">Season ${c.season}${trk ? ' · Track' : ''} · Week ${e.week} of ${c.sched[c.sched.length - 1].week} · Age ${a.age} · Flat 5K in about ${fmtTime(K.flat5k(a), 0)}</p>
      </div>
      <div class="ovr" style="background:#fff;color:var(--ink);width:84px;height:84px;font-size:46px">${ovr(roundA(a))}<small style="color:var(--mute)">OVR</small></div>
    </div></div>
    <div class="page"><div class="page-in hub">
      <div style="display:grid;gap:22px;align-content:start">
        ${flash ? `<div class="panel" id="flash" style="border-color:var(--ink);scroll-margin-top:12px"><h3>${esc(flash.title)}</h3><div class="log">${flash.lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>` : ''}
        <div class="week-card">
          <div class="when">Week ${e.week}${raceWeek ? ' · race week' : ''}</div>
          ${trk && raceWeek ? trackMeetHead(c, meet, ten, going)
      : raceWeek ? `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(course.name)}, ${esc(course.place)} · ${meet.nTeams} teams · ${fcText(K.meetForecastFor(c, meet), course)}${meet.champ ? ' · <span class="tag red">Championship</span>' : ''}${c.tier === 'college' ? ` · <span class="tag">${meet.open ? 'Open meet' : 'Varsity seven'}</span>` : ''}</p>${fcMore(K.meetForecastFor(c, meet), course)}`
      : skipped ? `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0" class="muted">${trk ? 'You did not qualify in your events. A quiet week of training while others race.' : c.tier === 'college' ? 'Neither you nor the team qualified. A quiet week of training while others race.' : 'You did not qualify. A quiet week of training while others race.'}</p>`
        : `<h3>${trk && c.wi < 2 ? 'Winter training' : 'Training week'}</h3><p style="margin:4px 0 0" class="muted">${nextMeetLine(c)}</p>`}
          ${sq && !trk ? selectionLine(c, sq, meet) : ''}
          ${raceWeek && (trk ? tRuns : sq?.runs) ? hurtLine(c, meet) : ''}
          <div class="meters">
            ${meter('Fitness', a.fitness, 1.1)}
            ${meter('Fatigue', a.fatigue, 1.4, a.fatigue > 0.9)}
            ${meter('Readiness now', ready + 0.045, 0.075, ready < 0, (ready >= 0 ? '+' : '') + (ready * 100).toFixed(1) + '%')}
            ${meter('Morale', a.morale, 1)}
            ${meter('Health', hs.v, 1, hs.warn, hs.txt)}
          </div>
          ${rehabCard(c)}${niggleCard(c)}
          <div id="formbox">${formGuide(c, e, raceWeek)}</div>
          ${cp ? `<div class="coachplan ${onPlan ? 'on' : ''}"><span>Coach ${esc(prog.coach.split(' ')[1])}'s plan: <b>${esc(FOCUS[cp.focus].label)} · ${cp.miles} mi</b>${onPlan ? ' <span class="tag green">Following</span>' : ''}<small class="muted">${onPlan ? 'Sticking to the plan keeps the coach on your side (morale).' : `${esc(PHILOSOPHY[prog.phil].label)}: ${esc(PHILOSOPHY[prog.phil].sub)}`}</small></span>${onPlan ? '' : '<button class="btn small" data-act="coach">Use this plan</button>'}</div>` : ''}
          ${TR.decisionCard(c, wk)}
          ${iRace ? TR.warmupCard(c, temp) : ''}
          ${TR.planCard(c, wk, { raceWeek, champ: !!meet?.champ, injured: a.injury > 0, collegeCoach: cp ? { why: `Coach ${prog.coach.split(' ')[1]}'s plan. ${PHILOSOPHY[prog.phil].label}: ${PHILOSOPHY[prog.phil].sub}` } : null })}
          <div class="muted" style="font-size:14px" id="risk">${riskLine(c, risk)}</div>
          ${pending ? `<p class="selline out" style="margin-top:14px">${pending === 'rehab' ? 'Pick a rehab plan above before the week starts.' : `Decide what to do about your ${esc(siteName(a, body.flare.site))} above before the week starts.`}</p>` : ''}
          <div class="btn-row ${pending ? 'pending' : ''}" style="margin-top:16px">
            ${trk && raceWeek ? (tRuns ? `<button class="btn go" data-act="t-race" style="font-size:20px">${going ? `Race the ${esc(eventName(T.nextEvent(c, meet)))}` : 'Race it'}</button><button class="btn" data-act="t-sim">${(going ? 1 : ten.events.length) > 1 ? 'Simulate both races' : 'Simulate the race'}</button>` : `<button class="btn dark" data-act="t-rest">${a.injury ? 'Rest up (injured)' : outWhy === 'resting' ? `Rest up (resting your ${esc(siteName(a, body.modeSite))})` : 'Train through the meet'}</button>`)
      : raceWeek && sq?.runs ? `<button class="btn go" data-act="race" style="font-size:20px">Race it</button><button class="btn" data-act="sim">Simulate the race</button>`
      : raceWeek ? `<button class="btn dark" data-act="sim">${a.injury ? 'Watch from the side (injured)' : outWhy === 'resting' ? 'Watch from the side (resting)' : 'Watch the team race'}</button>`
        : `<button class="btn dark" data-act="train" style="font-size:20px">${a.injury ? 'Rehab this week' : outWhy === 'resting' ? 'Rest this week' : body.mode === 'cross' ? 'Cross-train this week' : 'Train this week'}</button>${nextMeet && nextMeet.week > e.week + 1 ? `<button class="btn" data-act="train-to">Train to week ${nextMeet.week}</button>` : ''}`}
          </div>
        </div>
        <div><h3 style="font-size:24px;margin-bottom:8px">Diary</h3><div class="log">${c.log.slice(0, 9).map((l) => `<p class="${l.kind}">${esc(l.text)} <span class="muted" style="font-size:13px">S${l.s} W${l.w}</span></p>`).join('')}</div></div>
      </div>
      <div style="display:grid;gap:22px;align-content:start">
        ${bodyPanel(c)}
        ${formChart(c)}
        ${TR.workoutPanel(c)}
        ${TR.progressPanel(c)}
        ${trk ? eventsPanel(c) : ''}
        ${c.tier === 'hs' ? recruitPanel(c) : ''}
        ${prog ? programPanel(c, prog) : ''}
        <div class="panel"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><h3>Ratings</h3><span class="stars" title="Potential">${stars(potStars(a))}</span></div>
          <div class="ratings">${ATTRS.map((x) => `<div class="rating" title="${esc(x.tip)}"><span>${x.label}</span><span class="bar"><i style="width:${r(x.k)}%"></i></span><span class="v">${r(x.k)}</span></div>`).join('')}</div>
          <p class="muted" style="font-size:14px;margin:10px 0 0">Racing style: ${TACTICS[a.tactic].label} · <button class="btn small ghost" data-act="tactic" style="min-height:30px;padding:2px 10px">Change</button></p></div>
        ${trk ? trackSchedPanel(c, e) : `<div class="panel"><h3>Schedule</h3><ul class="sched">${c.sched.filter((x) => x.type === 'meet').map((x) => {
      const res = c.results[c.season + ':' + x.meet.key];
      const sk = K.meetSkipped(c, x) && x.week <= e.week;
      return `<li class="${x.week === e.week ? 'now' : x.week < e.week ? 'done' : ''}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(courseById(x.meet.course).name)}${x.meet.needs ? ' · qualifier needed' : ''}</small></span><span class="rs">${res ? (res.place ? ordinal(res.place) + ' · ' + fmtTime(res.time, 0) : WHY_SHORT[res.why] || 'DNS') : sk ? 'DNQ' : ''}</span></li>`;
    }).join('')}</ul></div>`}
        ${prog && !trk ? pollPanel(c) : ''}
        <div class="panel"><h3>Rivals</h3>${c.rivals.length ? '' : '<p class="muted">No rivals on file.</p>'}${c.rivals.map((rv) => { const h = c.h2h[rv.ath.id] || { w: 0, l: 0 }; const com = c.tier === 'hs' && rv.commit ? programById(rv.commit) : null; return `<div style="display:grid;grid-template-columns:10px minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)"><span class="swatch" style="height:28px;width:8px;background:${rv.team.colors[0]}"></span><span><b>${esc(fullName(rv.ath))}</b><br><span class="muted" style="font-size:14px">${esc(rv.team.name)}${com ? ` · committed to ${esc(com.name)}` : ''}</span></span><span class="tag">${ovr(roundA(rv.ath))} OVR</span><span class="num" style="font:700 18px var(--cond)">${h.w}–${h.l}</span></div>`; }).join('')}</div>
        ${bestsPanel(c)}
        ${trackRecordsPanel(c)}
        <div class="panel"><h3>Course records</h3>${prs.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Course</th><th class="r">Dist</th><th class="r">Best</th></tr></thead><tbody>${prs.map((p) => `<tr><td>${esc(p.c.name)}</td><td class="r">${(p.d / 1000).toFixed(p.d % 1000 ? 2 : 0)}K</td><td class="r"><b>${fmtTime(p.time)}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No races yet.</p>'}</div>
        <div class="panel"><h3>Trophy case</h3>${c.trophies.length ? `<div class="chips">${c.trophies.map((t) => `<span class="trophy ${t.place === 2 ? 's' : t.place >= 3 ? 'b' : ''}"><i></i>${esc(t.label)} · S${t.s}</span>`).join('')}</div>` : '<p class="muted">Empty, for now.</p>'}</div>
        <div class="btn-row"><button class="btn small ghost" data-act="retire">${c.tier === 'pro' ? 'Retire' : 'Abandon career'}</button></div>
      </div>
    </div></div>`, 'career-hub');
  if (flash) $('#flash')?.scrollIntoView({ block: 'nearest' });
  if (pending) $$('.btn-row.pending button[data-act]').forEach((b) => { b.disabled = true; b.title = 'Decide about the injury or niggle first'; });
  const page = $('#scr-page');
  const save = () => K.saveCareer(c);
  const rer = () => hub(app, c);
  const ctx = TR.careerCtx(c, { autoFn: () => K.autoPlan(c) });
  page.oninput = (ev) => {
    if (ev.target.id !== 'miles') return;
    c.plan.miles = +ev.target.value; c.plan.auto = false;
    $('#mi-v').textContent = c.plan.miles + ' mi';
    $('#risk').textContent = riskLine(c, K.weekRisk(c));
    $('#formbox').innerHTML = formGuide(c, e, raceWeek);
  };
  page.onchange = (ev) => { if (ev.target.id === 'miles') { K.saveCareer(c); hub(app, c); } else if (TR.onChange(ctx, ev.target, { save })) hub(app, c); };
  page.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (TR.onClick(app, ctx, b, rer, { save })) return;
    if (b.dataset.niggle) { K.setNiggleMode(c, b.dataset.niggle); return hub(app, c); }
    if (b.dataset.rehab) { K.setRehab(c, b.dataset.rehab); return hub(app, c); }
    const act = b.dataset.act;
    if (act === 'back-early') return backEarly(app, c);
    if (act === 'recruit') return recruitingBoard(app, c, { back: () => hub(app, c) });
    if (act === 't-race' || act === 't-sim') return trackMeet(app, c, meet, act === 't-race');
    if (act === 't-rest') {
      const rep = K.advanceWeek(c);
      T.beginMeet(c, meet);
      const out = T.finishTrackMeet(c, meet);
      const st = K.nextWeek(c); K.saveCareer(c);
      const lines = [...out.lines.map((t) => ({ t })), ...gainLines(rep), ...newsLines(c.news)];
      if (st === 'season-end') return seasonEnd(app, c, { title: meet.name, lines });
      return hub(app, c, { title: meet.name, lines });
    }
    if (act === 't-events') return eventPicker(app, c, { modal: true, onDone: () => hub(app, c) });
    if (act === 'coach') { c.plan.auto = true; K.autoPlan(c); K.saveCareer(c); return hub(app, c); }
    if (act === 'redshirt' || act === 'unredshirt') {
      if (act === 'unredshirt') { K.redshirt(c, false); return hub(app, c); }
      const m = app.modal(`<h3>Redshirt this season?</h3><p>You train with the team all season but only race the open meets, unattached. The year does not count against your four years of eligibility, and the extra development time helps (+12% training gains).</p><p class="muted">You can change your mind until you race a varsity meet. Only one redshirt per career.</p><div class="btn-row"><button class="btn go" data-y="1">Redshirt</button><button class="btn" data-n="1">Keep racing</button></div>`);
      m.onclick = (e2) => { const y = e2.target.closest('[data-y]'), n = e2.target.closest('[data-n]'); if (!y && !n && e2.target !== m) return; app.closeModal(); if (y) K.redshirt(c, true); hub(app, c); };
      return;
    }
    if (act === 'train' || act === 'train-to') {
      const f0 = { fit: a.fitness, fat: a.fatigue };
      const gains = {}, lines = [], news = [];
      let weeks = 0, st = 'ok', injured = 0, healed = false, wlines = [], lastSrc = null;
      do {
        const rep = K.advanceWeek(c); weeks++;
        wlines = TR.reportLines(c, rep); lastSrc = rep.src;
        for (const [k, v] of Object.entries(rep.gains)) gains[k] = (gains[k] || 0) + v;
        for (const t of rep.events) lines.push({ t });
        lines.push(...(rep.body || []));
        if (rep.injured) injured = rep.injured;
        healed ||= !!rep.healed;
        st = K.nextWeek(c);
        news.push(...(c.news || []));
      } while (act === 'train-to' && st === 'ok' && !injured && !healed && !c.ath.body?.flare && K.current(c).type !== 'meet');
      K.saveCareer(c);
      const out = [...wlines, ...gainLines({ gains, injured: 0, events: [], src: weeks === 1 ? lastSrc : null }), { t: `Fitness ${pct(f0.fit, 1.1)} → ${pct(a.fitness, 1.1)}, fatigue ${pct(f0.fat, 1.4)} → ${pct(a.fatigue, 1.4)}.`, k: a.fitness >= f0.fit ? 'good' : '' }, ...lines, ...newsLines(news)];
      if (st === 'season-end') return seasonEnd(app, c, { title: 'Season over', lines: out });
      return hub(app, c, { title: weeks > 1 ? `${weeks} weeks of training` : 'Week done', lines: out });
    }
    if (act === 'race' || act === 'sim') {
      const rep = K.advanceWeek(c);
      const race = K.buildMeet(c, meet);
      const after = () => {
        const out = K.recordMeet(c, race, meet);
        const P = race.runners.find((x) => x.ath.id === 'me');
        const tl = c.tier === 'college' && !P ? race.teamScores().find((t) => t.teamId === c.team.id) : null;
        const wl = P ? TR.warmLine(c, race.D, (f, d) => K.formSeconds(f, d, c.sex, c.tier)) : null;
        const lines = [...(P ? [{ t: `${ordinal(P.place)} of ${race.runners.length} in ${fmtTime(P.time)}.`, k: P.place <= 3 ? 'good' : '' }] : tl ? [{ t: `${c.team.name} placed ${ordinal(tl.place)} of ${race.teamScores().length} teams.` }] : []), ...out.lines.map((t) => ({ t, k: /^Race-day form/.test(t) ? (out.form?.sec >= 0 ? 'good' : 'bad') : /qualified|at-large/i.test(t) && !/^Not/.test(t) ? 'good' : '' })), ...(wl ? [wl] : []), ...[TR.peakLine(c, meet)].filter(Boolean), ...gainLines(rep), ...TR.reportLines(c, rep)];
        const st = K.nextWeek(c); K.saveCareer(c);
        lines.push(...newsLines(c.news));
        if (st === 'season-end') return seasonEnd(app, c, { title: meet.name, lines });
        hub(app, c, { title: meet.name, lines });
      };
      if (act === 'race' && race.player) {
        runRace(app, { race, mode: 'player', myTeam: K.myTeamForRace(c, meet).id, onDone: after, continueLabel: 'Back to the team', onQuit: () => { race.simulateToEnd(0.25); after(); } });
      } else {
        if (race.player) race.player.ctrl.auto = true;
        race.simulateToEnd(0.25);
        showResults(app, race, { mode: 'player', myTeam: K.myTeamForRace(c, meet).id, onContinue: after, continueLabel: 'Back to the team' });
      }
      return;
    }
    if (act === 'tactic') {
      const m = app.modal(`<h3>Racing style</h3><p>Used whenever your races are simulated, and by auto-pace.</p><div class="plan-grid">${Object.entries(TACTICS).map(([k, t]) => `<button class="plan ${a.tactic === k ? 'on' : ''}" data-t="${k}"><b>${t.label}</b><span>${t.tip}</span></button>`).join('')}</div>`);
      m.onclick = (e2) => { const t = e2.target.closest('[data-t]'); if (e2.target === m) app.closeModal(); if (!t) return; a.tactic = t.dataset.t; K.saveCareer(c); app.closeModal(); hub(app, c); };
      return;
    }
    if (act === 'retire') {
      const m = app.modal(`<h3>${c.tier === 'pro' ? 'Hang up the spikes?' : 'Abandon this career?'}</h3><p>${c.tier === 'pro' ? 'Your career ends here and you will see the final summary.' : 'This deletes the save. It cannot be undone.'}</p><div class="btn-row"><button class="btn go" data-x="yes">${c.tier === 'pro' ? 'Retire' : 'Delete career'}</button><button class="btn" data-x="no">Keep going</button></div>`);
      m.onclick = (e2) => { const x = e2.target.closest('[data-x]')?.dataset.x; if (!x) return; app.closeModal(); if (x === 'yes') { if (c.tier === 'pro') summary(app, c); else { K.deleteCareer(); app.home(); } } };
    }
  };
}

const WHY_SHORT = { injured: 'Injured', resting: 'Rested', 'not-selected': 'Not picked', redshirt: 'Redshirt' };
const pct = (v, max) => Math.round((v / max) * 100) + '%';
const sgn = (f) => (Math.abs(f) < 0.0005 ? '±' : f > 0 ? '+' : '−') + Math.abs(f * 100).toFixed(1) + '%';
const newsLines = (news) => (news || []).map((t) => ({ t, k: /offered|committed|qualif/i.test(t) ? 'good' : '' }));

function meetDist(c, meet) {
  if (meet.track) return T.nextEvent(c, meet) ?? T.seasonEvents(c)[0];
  const divKey = K.divFor(c.tier, c.sex);
  return meet.champDist && c.sex === 'M' ? 10000 : raceDistance(courseById(meet.course), divKey);
}

// What fitness and fatigue add up to on race day, with this week's plan.
function formGuide(c, e, raceWeek) {
  const pf = K.projectForm(c);
  if (!pf) return `<div class="formbox bad"><div class="fb-num"><span class="label">Race-day form</span><b>—</b><span class="tag red">Injured</span></div><div class="fb-txt"><p>Injured weeks cost fitness: about ${fitPct(REHAB.rest.fit)}% a week resting, ${fitPct(REHAB.cross.fit)}% cross-training. It comes back with steady training once you are healthy.</p></div></div>`;
  const d = raceWeek ? meetDist(c, e.meet) : null;
  const sec = raceWeek ? K.formSeconds(pf.f, d, c.sex, c.tier) : null;
  const last = c.lastRaceForm;
  const tip = pf.fat > 0.9 ? 'Heavy legs come from recent load. Lower mileage or a recovery week sheds fatigue fast.'
    : pf.fit < 0.45 ? 'Fitness builds slowly, from weeks of steady mileage. It is what makes you sharp on race day.'
      : pf.f >= 0.008 ? 'Fit and fresh: how you want to arrive at a championship.'
        : 'Fitness comes from weeks of mileage, fatigue from the last few. Race day rewards lots of the first and little of the second.';
  const tone = pf.tone === 'good' ? 'green' : pf.tone === 'bad' ? 'red' : '';
  return `<div class="formbox ${pf.tone}">
    <div class="fb-num"><span class="label">${raceWeek ? 'Race-day form' : 'Form right now'}</span><b class="num">${sgn(pf.f)}</b><span class="tag ${tone}">${pf.label}</span></div>
    <div class="fb-txt">
      <p>${raceWeek ? `Worth about <b>${Math.abs(sec)} s</b> ${sec >= 0 ? 'in your favour' : 'against you'} over ${e.meet.track ? `the ${esc(eventName(d))}` : xcDist(d)}. ` : ''}After this week's training: fitness <b>${pct(pf.fit, 1.1)}</b>, fatigue <b>${pct(pf.fat, 1.4)}</b>.</p>
      ${last ? `<p class="muted">At the ${esc(last.meet)} (S${last.s} W${last.w}) you raced at ${sgn(last.f)}: fitness ${pct(last.fit, 1.1)} → ${pct(pf.fit, 1.1)}, fatigue ${pct(last.fat, 1.4)} → ${pct(pf.fat, 1.4)}.</p>` : ''}
      <p class="muted">${tip}</p>
    </div>
  </div>`;
}

// fitness and fatigue over the last weeks, with race days marked
function formChart(c) {
  const h = c.formHist || [];
  if (h.length < 2) return `<div class="panel"><h3>Form</h3><p class="muted">Train a couple of weeks to see your fitness and fatigue trend here.</p></div>`;
  const W = 320, H = 96, n = h.length, x = (i) => 6 + (i * (W - 12)) / (n - 1), y = (v) => H - 8 - clamp(v, 0, 1) * (H - 16);
  const line = (k, max) => h.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k] / max).toFixed(1)}`).join('');
  const races = h.map((p, i) => ({ i, r: c.history.find((q) => q.s === p.s && q.week === p.w && !!q.track === !!p.t && q.place) })).filter((q) => q.r);
  const last = h[n - 1], first = h[0];
  return `<div class="panel"><div class="fc-h"><h3>Form</h3><span class="legend"><i class="lf"></i>Fitness <i class="lg"></i>Fatigue <i class="lr"></i>Race</span></div>
    <svg class="formchart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Fitness and fatigue over the last ${n} weeks">
      <line x1="0" x2="${W}" y1="${y(0.5)}" y2="${y(0.5)}" class="mid"/>
      <path d="${line('fat', 1.4)}" class="fat"/><path d="${line('fit', 1.1)}" class="fit"/>
      ${races.map((q) => `<circle cx="${x(q.i)}" cy="${y(h[q.i].fit / 1.1)}" r="4" class="race"><title>${esc(q.r.meet)}: ${ordinal(q.r.place)}${q.r.form != null ? `, form ${sgn(q.r.form)}` : ''}</title></circle>`).join('')}
    </svg>
    <p class="muted fc-note">Last ${n} weeks: fitness ${pct(first.fit, 1.1)} → <b>${pct(last.fit, 1.1)}</b>, fatigue ${pct(first.fat, 1.4)} → <b>${pct(last.fat, 1.4)}</b>.${races.length ? ` ${races.map((q) => `${esc(q.r.meet)} ${ordinal(q.r.place)}${q.r.form != null ? ` at ${sgn(q.r.form)}` : ''}`).slice(-2).join('; ')}.` : ''}</p></div>`;
}

function selectionLine(c, sq, meet) {
  if (c.tier !== 'college') return '';
  const spot = K.mySpot(c);
  const txt = sq.runs
    ? sq.unattached ? 'Redshirt: you race this open meet unattached.'
      : sq.indiv ? 'You qualified as an individual. The team stays home.'
        : meet.open && spot > 7 ? `Open meet: everyone races. You're #${spot} on the depth chart, outside the top seven.` : `You're #${spot} on the depth chart: in the travelling seven.`
    : sq.why === 'injured' ? 'Injured: you will watch this one.'
      : sq.why === 'resting' ? `Resting your ${siteName(c.ath, c.ath.body?.modeSite)}: you will watch this one.`
      : sq.why === 'redshirt' ? 'Redshirt year: you sit out the varsity meets.'
        : `Not selected: you're #${spot} on the depth chart. Coach picks the seven in the best shape, so a sharper week can move you up.`;
  return `<p class="selline ${sq.runs ? '' : 'out'}">${esc(txt)}</p>`;
}

function recruitPanel(c) {
  const r = R.ensureRecruit(c);
  if (c.year < 2 && !r.inbox.length) return `<div class="panel"><h3>Recruiting</h3><p class="muted">College coaches start watching results in your sophomore year. State, regionals and the big invitationals count most, and so do your times.</p></div>`;
  const s = R.recruitScore(c);
  const offers = Object.keys(r.offers).length, watching = Object.values(r.interest).filter((v) => v >= 20).length, un = R.unread(c);
  const com = r.committed ? programById(r.committed) : null;
  return `<div class="panel recruit-panel"><div class="fc-h"><h3>Recruiting</h3><span class="stars" title="Recruit rating">${stars(R.recruitStars(s))}</span></div>
    <div class="rstats"><div><b class="num">${watching}</b><span>watching</span></div><div><b class="num">${offers}</b><span>offer${offers === 1 ? '' : 's'}</span></div><div><b class="num">${r.visitsLeft}</b><span>visits left</span></div></div>
    ${com ? `<p class="selline">Committed to <b>${esc(com.name)}</b>.</p>` : ''}
    ${inboxHtml(c, 3)}
    <button class="btn dark" data-act="recruit" style="margin-top:12px;width:100%">Recruiting board${un ? ` <span class="badge">${un} new</span>` : ''}</button></div>`;
}

function programPanel(c, p) {
  const chart = K.depthChart(c);
  const ph = PHILOSOPHY[p.phil], cu = CULTURE[p.culture];
  const rows = [...chart];
  if (c.redshirt || c.ath.injury) rows.push({ ath: c.ath, me: true, out: c.redshirt ? 'RS' : 'Inj' });
  const show = rows.slice(0, 10);
  if (!show.some((x) => x.me)) show.push(rows.find((x) => x.me));
  return `<div class="panel"><div class="fc-h"><h3>${esc(p.name)}</h3><span class="tag">${ordinal(K.pollRank(c))} nationally</span></div>
    <p class="pmeta">Coach ${esc(p.coach)} · <b>${esc(ph.label)}</b> · ${esc(cu.label)} team · ${esc(scholLabel(c.schol))}${c.transfers ? ` · transfer` : ''}</p>
    <p class="muted" style="font-size:14px;margin:4px 0 10px">${esc(ph.detail)}</p>
    ${T.inTrack(c) ? '<p class="muted" style="font-size:14px;margin:0">Track season: everyone races their own events. The depth chart below is for cross country.</p>' : ''}
    <span class="label">Depth chart (ratings and current form)</span>
    <ol class="depth">${show.filter(Boolean).map((x) => { const i = rows.indexOf(x); return `<li class="${x.me ? 'me' : ''} ${i === 6 ? 'cut' : ''}"><span class="dn">${x.out || i + 1}</span><span class="nm">${esc(fullName(x.ath))}${x.me ? ' (you)' : ` <small class="muted">${['', 'Fr', 'So', 'Jr', 'Sr'][Math.min(4, x.ath.yr || 1)]}</small>`}</span><span class="fd ${formLabel(freshness(x.ath)).tone}" title="Form ${sgn(freshness(x.ath))}"></span><b>${ovr(x.ath.a)}</b></li>`; }).join('')}</ol>
    <p class="muted" style="font-size:13px;margin:6px 0 0">The line marks the travelling seven for varsity meets.</p>
    ${K.canRedshirt(c) ? `<div class="btn-row" style="margin-top:10px"><button class="btn small" data-act="redshirt">Redshirt this season</button>${(K.mySpot(c) ?? 0) > 9 ? '<span class="muted" style="font-size:14px">Coach suggests it: you are deep on the depth chart.</span>' : ''}</div>` : c.redshirt && !c.history.some((h) => h.s === c.season && h.place && !h.unattached) ? '<div class="btn-row" style="margin-top:10px"><button class="btn small ghost" data-act="unredshirt">Cancel redshirt</button></div>' : ''}
  </div>`;
}

function pollPanel(c) {
  const poll = K.collegePoll(c);
  const top = poll.slice(0, 10);
  const me = poll.find((x) => x.me);
  if (!top.includes(me)) top.push(me);
  return `<div class="panel"><h3>National poll</h3><ol class="depth poll">${top.map((x) => `<li class="${x.me ? 'me' : ''}"><span class="dn">${x.rank}</span><span class="nm"><span class="swatch" style="background:${x.colors[0]}"></span>${esc(x.name)}</span><span></span><b></b></li>`).join('')}</ol>
    <p class="muted" style="font-size:13px;margin:6px 0 0">Top two teams at regionals qualify for nationals, plus at-large bids for the top ten in the poll and four individuals.</p></div>`;
}

const roundA = (ath) => Object.fromEntries(Object.entries(ath.a).map(([k, v]) => [k, Math.round(v)]));
function riskLine(c, wr) {
  if (!wr) return 'Injured: the plan above starts when you are back running.';
  const r = wr.p, lvl = r < 0.02 ? 'Low' : r < 0.06 ? 'Moderate' : r < 0.12 ? 'High' : 'Very high';
  const up = wr.up && wr.up.to >= 1.5 ? ` This plan loads your ${wr.up.name}${wr.up.why ? ` (${wr.up.why})` : ''}: ${niggleLevel(wr.up.to)} of 5 after the week.` : ' Jumping your mileage, training tired, fast or hilly sessions and racing build up niggles.';
  return `Injury risk this week: ${lvl} (${(r * 100).toFixed(1)}%).${up}`;
}
function nextMeetLine(c) {
  const nx = c.sched.slice(c.wi + 1).find((x) => x.type === 'meet' && !K.meetSkipped(c, x));
  return nx ? `Next meet: ${nx.meet.name} at ${nx.meet.track ? T.venueName(nx.meet) : courseById(nx.meet.course).name}, week ${nx.week}.` : 'No more meets this season.';
}
function gainLines(rep) {
  const lines = [];
  const gt = TR.gainText(rep);
  if (gt) lines.push({ t: gt, k: 'good' });
  if (rep.injured && !rep.injury) lines.push({ t: `Injured for ${rep.injured} week${rep.injured > 1 ? 's' : ''}.`, k: 'bad' });
  for (const l of rep.body || []) lines.push(l);
  for (const t of rep.events) lines.push({ t });
  return lines;
}

// ---------------------------------------------------------------- the body: niggles and injuries
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
const fitPct = (f) => Math.round((Math.abs(f) / 1.1) * 100);
const wks = (n) => `${n} week${n === 1 ? '' : 's'}`;
const CHOICE = { rest: 'rested it', cross: 'cross-trained', train: 'trained through it' };
// distance of the next race you'd run, for "what it costs" in seconds
function nextDist(c) {
  const e = K.current(c);
  const nx = e?.type === 'meet' && !K.meetSkipped(c, e) ? e : c.sched.slice(c.wi + 1).find((x) => x.type === 'meet' && !K.meetSkipped(c, x));
  return nx ? meetDist(c, nx.meet) : DIVISIONS[K.divFor(c.tier, c.sex)].dist;
}
const distName = (d) => (d < 5000 || d % 1000 ? eventName(d) : `${d / 1000}K`);

function healthMeter(c) {
  const a = c.ath;
  if (a.injury > 0) return { v: 0.12, warn: true, txt: `Out · ${a.injury} wk` };
  const w = worstNiggle(a);
  if (w && w.level >= 2) return { v: clamp(1 - w.load / 6, 0.15, 1), warn: w.level >= 3, txt: `Sore · ${w.level}/5` };
  return { v: 1, warn: false, txt: w && w.level === 1 ? 'Tight' : 'Healthy' };
}

// race-week briefing: what racing hurt will cost
function hurtLine(c, meet) {
  const h = K.hurtPenalty(c);
  const cross = c.ath.body?.mode === 'cross' ? ` You are cross-training, but you can still race.` : '';
  if (!h) return cross ? `<p class="selline">${esc(cross.trim())}</p>` : '';
  const d = meetDist(c, meet), sec = K.formSeconds(h.pen, d, c.sex, c.tier);
  return `<p class="selline out">Racing on ${esc(h.why.join(' and '))}: about ${(h.pen * 100).toFixed(1)}% off your speed, roughly ${sec} s over the ${esc(distName(d))}. Racing adds load to it too.${esc(cross)}</p>`;
}

// a niggle has flared: rest, cross-train or train through it
function niggleCard(c) {
  const a = c.ath, b = a.body;
  if (!b?.flare || a.injury > 0) return '';
  const s = b.flare.site, load = b.load[s], L = niggleLevel(load), nm = siteName(a, s);
  const why = topCauses(a, s, 2).map((k) => CAUSES[k]);
  const I = INJURIES[injuryFor(s)];
  const ch = injuryChances(a, { start: b.load, mode: 'train' })[s] ?? 0;
  const d = nextDist(c), raceSec = K.formSeconds(0.003 * Math.max(1, L - 1), d, c.sex, c.tier);
  const rw = K.settleWeeks(c, 'rest', s), cw = K.settleWeeks(c, 'cross', s);
  return `<div class="formbox bad" id="niggle"><div class="fb-num"><span class="label">Niggle</span><b class="num">${L}/5</b><span class="tag red">${esc(cap(NIGGLE_WORD[L]))}</span></div><div class="fb-txt">
    <p><b>${esc(cap(nm))} is ${esc(NIGGLE_WORD[L])} — ${L} of 5.</b> ${why.length ? `From ${esc(why.join(' and '))}. ` : ''}Left alone it can turn into ${esc(injuryName(injuryFor(s)))} (usually ${I.min}–${I.max} weeks out)${['shin', 'foot', 'hip'].includes(s) ? ', or rarely a stress fracture (6–10 weeks)' : ''}.</p>
    <div class="plan-grid">
      <button class="plan" data-niggle="rest"><b>Rest it</b><span>No running until it settles (about ${wks(rw)}). Fitness drops about ${fitPct(REST_FIT)}% a week and you sit out any race. Clears it fastest.</span></button>
      <button class="plan" data-niggle="cross"><b>Cross-train</b><span>Pool running and the bike. Keeps about ${Math.round(CROSS_KEEP * 100)}% of the aerobic work, little speed or hill work. Heals slower (about ${wks(cw)}). You can still race.</span></button>
      <button class="plan" data-niggle="train"><b>Train through it</b><span>Full training and racing. About ${Math.round(ch * 100)}% a week that it becomes ${esc(injuryName(injuryFor(s)))}, more if it gets worse. Racing on it costs about ${raceSec} s over the ${esc(distName(d))}.</span></button>
    </div></div></div>`;
}

// injured: the rehab plan, and coming back early
function rehabCard(c) {
  const a = c.ath, inj = a.body?.inj;
  if (!inj || !(a.injury > 0)) return '';
  const I = INJURIES[inj.type] || INJURIES.knock;
  const back = (p) => Math.max(1, Math.ceil(inj.left / REHAB[p].heal - 1e-6));
  const cost = K.physioCost(c);
  const where = inj.site ? siteName(a, inj.site) : '';
  const opt = (p, txt) => `<button class="plan ${inj.chosen && inj.plan === p ? 'on' : ''}" data-rehab="${p}"><b>${esc(REHAB[p].label)}</b><span>${txt}</span></button>`;
  return `<div class="formbox bad" id="rehab"><div class="fb-num"><span class="label">Injured</span><b class="num">${a.injury} wk</b><span class="tag red">${esc(I.label)}</span></div><div class="fb-txt">
    <p><b>${esc(I.label)}${where ? ` (${esc(where)})` : ''}${inj.re ? ', again' : ''}.</b> ${esc(I.about)}${inj.cause ? ` It came from ${esc(CAUSES[inj.cause] || inj.cause)}.` : ''} Usually ${I.min}–${I.max} weeks out; this one about ${wks(inj.total)}, ${a.injury} to go.${inj.chosen ? '' : ' <b>Pick a rehab plan.</b>'}</p>
    <div class="plan-grid">
      ${opt('rest', `Back in about ${wks(back('rest'))}. Fitness drops about ${fitPct(REHAB.rest.fit)}% a week.`)}
      ${opt('cross', `Pool and bike. Back in about ${wks(back('cross'))} (heals slower), but fitness drops only about ${fitPct(REHAB.cross.fit)}% a week.`)}
      ${opt('physio', `Back in about ${wks(back('physio'))}. Fitness drops about ${fitPct(REHAB.physio.fit)}% a week. Costs ${esc(cost.text)}.`)}
    </div>
    <p class="muted" style="font-size:14px;margin:10px 0 0">Coming back before it has healed is a gamble: it can go again, and the first races back are slower. <button class="btn small ghost" data-act="back-early" style="min-height:30px;padding:2px 10px">Come back now</button></p>
  </div></div>`;
}

function backEarly(app, c) {
  const a = c.ath, inj = a.body?.inj;
  if (!inj) return hub(app, c);
  const n = a.injury, site = inj.site;
  const L = niggleLevel(Math.min(4.5, 2.5 + 0.6 * n));
  const p = Math.min(1, Math.max(0.08 + 0.12 * Math.max(0, L - 3), 0.06) * (1.3 + 0.8 * n));
  const pen = Math.min(0.015, 0.004 + 0.003 * Math.min(3, n) + 0.003 * Math.max(0, L - 1));
  const I = INJURIES[inj.type] || INJURIES.knock;
  const m = app.modal(`<h3>Come back ${wks(n)} early?</h3>
    <p>${esc(I.label)} is not healed.${site && SITES[site] ? ` Your ${esc(siteName(a, site))} starts at ${L} of 5,` : ' It stays fragile,'} and ${p >= 0.85 ? 'it will almost certainly go again within a week or two' : `for the next few weeks there's about a ${Math.round(p * 100)}% chance a week it goes again`} (a re-injury lasts longer).</p>
    <p>Your first races back are about ${(pen * 100).toFixed(1)}% slower.</p>
    <div class="btn-row"><button class="btn go" data-x="yes">Come back now</button><button class="btn" data-x="no">Keep rehabbing</button></div>`);
  m.onclick = (e) => { const x = e.target.closest('[data-x]')?.dataset.x; if (!x && e.target !== m) return; app.closeModal(); if (x === 'yes') { const w = K.returnEarly(c); return hub(app, c, { title: 'Back early', lines: [{ t: `You are back running ${wks(w)} before ${injuryName(inj.type)} has healed.`, k: 'bad' }] }); } hub(app, c); };
}

// the sites, how sore they are and why; what you're doing about it; the coach's effect
function bodyPanel(c) {
  const a = c.ath, b = a.body;
  if (!b) return '';
  const sites = Object.keys(SITES).filter((s) => b.load[s] >= 1).sort((x, y) => b.load[y] - b.load[x]);
  const m = K.bodyMods(c), prog = K.program(c);
  const inj = a.injury > 0 ? b.inj : null;
  const lvlTag = inj ? '<span class="tag red">Injured</span>' : sites.some((s) => b.load[s] >= 3) ? '<span class="tag red">Niggle</span>' : sites.some((s) => b.load[s] >= 2) ? '<span class="tag">Sore</span>' : '<span class="tag green">Healthy</span>';
  const rows = sites.map((s) => {
    const L = niggleLevel(b.load[s]), why = topCauses(a, s, 2).map((k) => CAUSES[k]);
    return `<div class="niggle-row" style="padding:7px 0;border-bottom:1px solid var(--line)"><div style="display:grid;grid-template-columns:minmax(0,8.5em) minmax(0,1fr) auto;gap:10px;align-items:center"><b style="font-size:15px">${esc(cap(siteName(a, s)))}</b><span class="meter"><span class="bar ${L >= 3 ? 'warn' : ''}" style="display:block"><i style="width:${clamp(b.load[s] / 5, 0, 1) * 100}%"></i></span></span><b class="num" style="font:700 17px var(--cond);white-space:nowrap">${L} of 5</b></div><small class="muted" style="display:block;font-size:13px;margin-top:2px">${esc(cap(NIGGLE_WORD[L]))}${why.length ? ` · from ${esc(why.join(' and '))}` : ''}${s === b.modeSite && b.mode !== 'train' ? ` · ${b.mode === 'rest' ? 'resting it' : 'cross-training'}` : s === b.modeSite ? ' · training through it' : ''}</small></div>`;
  }).join('');
  const mode = !inj && b.mode !== 'train' && b.modeSite ? `<p class="selline" style="margin:10px 0 0">${b.mode === 'rest' ? 'Resting' : 'Cross-training'} until your ${esc(siteName(a, b.modeSite))} settles (below 1 of 5). <button class="btn small ghost" data-niggle="train" style="min-height:30px;padding:2px 10px">Back to full training</button>${b.mode === 'rest' ? ' <button class="btn small ghost" data-niggle="cross" style="min-height:30px;padding:2px 10px">Cross-train instead</button>' : ' <button class="btn small ghost" data-niggle="rest" style="min-height:30px;padding:2px 10px">Rest instead</button>'}</p>` : '';
  const season = K.bodyHistory(c, { s: c.season, part: c.part || 'xc' }).filter((h) => h.kind === 'injury');
  return `<div class="panel body-panel"><div class="fc-h"><h3>Body</h3>${lvlTag}</div>
    ${inj ? `<p class="selline out" style="margin:0 0 8px"><b>${esc(INJURIES[inj.type].label)}</b>${inj.site ? ` (${esc(siteName(a, inj.site))})` : ''}: about ${wks(a.injury)} to go. Rehab: ${esc(inj.chosen ? REHAB[inj.plan].label.toLowerCase() : 'not chosen yet')}.</p>` : ''}
    ${rows || (inj ? '' : '<p class="muted" style="margin:0">Nothing sore. Steady mileage, easy weeks and soft ground keep it that way.</p>')}
    ${mode}
    ${prog ? `<p class="muted" style="font-size:13px;margin:8px 0 0">Coach ${esc(prog.coach.split(' ')[1])} (${esc(PHILOSOPHY[prog.phil].label.toLowerCase())}): ${esc(m.line || '')} Niggles build ${m.mul < 0.95 ? 'slower' : m.mul > 1.05 ? 'faster' : 'at the usual rate'} here.</p>` : ''}
    ${b.spent ? `<p class="muted" style="font-size:13px;margin:6px 0 0">Physio bills so far: $${b.spent.toLocaleString('en-US')}.</p>` : ''}
    ${season.length ? `<p class="muted" style="font-size:13px;margin:6px 0 0">This season: ${season.map((h) => `${esc(injuryName(h.type))} (W${h.w})`).join(', ')}.</p>` : ''}
    <details class="roster-peek" style="margin-top:8px"><summary>How niggles work</summary><p class="muted" style="font-size:13px;margin:6px 0 0">Each site runs from 0 to 5. Jumping your mileage, big weeks, training tired, fast sessions, hills, spikes, racing downhill or on hard ground, races in back-to-back weeks and falls add to it; every week takes some away, and easy weeks take more. At 2 it's sore; at 3 you choose what to do; a site that stays at 3 or more can turn into a real injury, and one still at 5 does. Racing on a sore site, or in your first weeks back, costs a little speed.</p></details>
  </div>`;
}

// injuries and flares, for the season summary and the career summary
function bodySeasonPanel(c, list, title, { career = false } = {}) {
  if (!list.length) return career ? '' : `<div class="panel"><h3>${esc(title)}</h3><p class="muted" style="margin:0">No injuries and no niggles worth a decision. Healthy all season.</p></div>`;
  const a = c.ath, lvl = { hs: 'HS', college: 'College', pro: 'Pro' };
  const plans = (p) => (p ? Object.entries(p).map(([k, n]) => `${REHAB[k]?.doing || k} ${n} wk`).join(', ') : '');
  const li = (h) => h.kind === 'injury'
    ? `<li><span class="wk">${career ? `S${h.s}` : `W${h.w}`}</span><span class="t"><b>${esc(INJURIES[h.type]?.label || 'Injury')}</b>${h.site ? ` (${esc(`${h.side || 'left'} ${SITES[h.site]?.name || h.site}`)})` : ''}${h.re ? ', again' : ''}<small>${h.cause ? `From ${esc(CAUSES[h.cause] || h.cause)}. ` : ''}${h.out != null ? `Out ${wks(h.out)}${h.early ? `, back ${wks(h.early)} early` : ''}${h.plans ? ` (${esc(plans(h.plans))})` : ''}.` : `Out about ${wks(h.weeks)}.`}${career ? ` ${lvl[h.tier] || ''}${h.part === 'track' ? ' track' : ''}, week ${h.w}.` : ''}</small></span><span class="rs"><span class="tag red">${h.out ?? h.weeks} wk</span></span></li>`
    : `<li><span class="wk">W${h.w}</span><span class="t">${esc(cap(`${h.side || 'left'} ${SITES[h.site]?.name || h.site}`))} ${esc(NIGGLE_WORD[h.level] || 'sore')} (${h.level} of 5)<small>${h.why?.length ? `From ${esc(h.why.join(' and '))}. ` : ''}${h.choice ? `You ${CHOICE[h.choice]}.` : 'No decision recorded.'}</small></span><span class="rs"><span class="tag">Niggle</span></span></li>`;
  const out = list.filter((h) => h.kind === 'injury').reduce((s, h) => s + (h.out ?? h.weeks ?? 0), 0);
  return `<div class="panel"><div class="fc-h"><h3>${esc(title)}</h3>${out ? `<span class="tag red">${wks(out)} out</span>` : ''}</div><ul class="sched">${list.map(li).join('')}</ul>${career && a.body?.spent ? `<p class="muted" style="font-size:13px;margin:6px 0 0">Physio bills: $${a.body.spent.toLocaleString('en-US')}.</p>` : ''}</div>`;
}

// ---------------------------------------------------------------- season transitions
function seasonEnd(app, c, flash) {
  const rows = K.seasonSummary(c);
  const trk = T.inTrack(c), toTrack = T.canStartTrack(c), toIndoor = T.canStartIndoor(c), indoor = T.isIndoorSeason(c);
  const nextLabel = c.tier === 'hs' && c.year === 4 ? 'Signing day' : c.tier === 'college' && (c.colSeasons ?? 0) + (c.redshirt ? 0 : 1) >= 4 ? 'What comes next' : 'Into the off-season';
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">${esc(K.classLabel(c))}</span></div><h2>${indoor ? 'Indoor season over' : trk ? `Track season ${c.season} in the books` : toTrack ? 'Cross country season over' : `Season ${c.season} in the books`}</h2><p class="lead">${esc(c.team.name)} · ${esc(fullName(c.ath))}${toIndoor ? ' · Next: the winter indoor season, or a winter break and then the spring track season.' : indoor ? ' · Next: the outdoor track season.' : toTrack ? ' · Next: a winter break, then the spring track season.' : ''}</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:24px">
      ${flash ? `<div class="panel"><h3>${esc(flash.title)}</h3><div class="log">${flash.lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>` : ''}
      ${trk ? trackTable(rows) : `<div class="tbl-wrap"><table class="res"><thead><tr><th class="opt">Wk</th><th>Meet</th><th>Course</th><th class="r">Place</th><th class="r">Time</th><th class="r opt">Form</th><th class="r">Team</th></tr></thead><tbody>
        ${rows.map((h) => `<tr><td class="opt">${h.week}</td><td>${esc(h.meet)}</td><td>${esc(courseById(h.course).name)}</td><td class="r">${h.place ? `${ordinal(h.place)} / ${h.of}` : WHY_SHORT[h.why] || 'DNS'}</td><td class="r">${h.time ? fmtTime(h.time) : '—'}</td><td class="r opt">${h.form != null ? sgn(h.form) : '—'}${h.hurt ? ` <small class="muted" title="Raced hurt: ${(h.hurt * 100).toFixed(1)}% off your speed">hurt</small>` : ''}</td><td class="r">${h.teamPlace ? ordinal(h.teamPlace) : '—'}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No races this season.</td></tr>'}
      </tbody></table></div>`}
      <p>${seasonLine(c)}</p>
      ${bestsPanel(c, { season: true })}
      ${bodySeasonPanel(c, K.bodyHistory(c, { s: c.season, part: c.part || 'xc' }), trk ? 'Injuries and niggles this track season' : 'Injuries and niggles this season')}
      ${trk ? trackRecordsPanel(c) : ''}
      <div class="btn-row">${toIndoor ? '<button class="btn go" id="s-indoor" style="font-size:20px">Indoor season</button>' : ''}${toTrack ? `<button class="btn ${toIndoor ? '' : 'go'}" id="s-track" style="font-size:20px">${toIndoor ? 'Skip indoors: outdoor track' : indoor ? 'On to the outdoor season' : 'On to the track season'}</button><button class="btn" id="s-next">Skip track: ${esc(nextLabel.toLowerCase())}</button>` : `<button class="btn go" id="s-next" style="font-size:20px">${nextLabel}</button>`}</div>
    </div></div>`);
  if (toTrack) $('#s-track').onclick = () => eventPicker(app, c, { indoor: false, onDone: () => hub(app, c, { title: 'The track season', lines: [{ t: `${indoor ? 'Back outdoors' : 'Winter break is over'}. ${T.seasonEvents(c).map(eventName).join(' and ')} it is.`, k: 'good' }, { t: 'Same weekly training as the autumn. Track sessions (race-pace reps, 200s, strides) build speed and kick.' }] }) });
  if (toIndoor) $('#s-indoor').onclick = () => eventPicker(app, c, { indoor: true, onDone: () => hub(app, c, { title: 'The indoor season', lines: [{ t: `Two weeks off, then indoors on 200 m tracks. ${T.seasonEvents(c).map(eventName).join(' and ')} it is.`, k: 'good' }, { t: 'Eight laps to the mile: tight turns, and passing is done on the straights.' }] }) });
  $('#s-next').onclick = () => {
    const before = roundA(c.ath);
    const st = K.endSeason(c);
    K.saveCareer(c);
    if (st === 'recruit') return signingDay(app, c);
    if (st === 'pro-decision') return proDecision(app, c);
    if (st === 'retire') return summary(app, c);
    if (st === 'offseason') return offseason(app, c);
    const after = roundA(c.ath);
    const ch = ATTRS.map((x) => [x.label, after[x.k] - before[x.k]]).filter(([, d]) => d !== 0);
    hub(app, c, { title: 'Off-season', lines: [{ t: `You are a year older and a year stronger. ${ch.map(([l, d]) => `${l} ${d > 0 ? '+' : ''}${d}`).join(', ') || 'Ratings held steady.'}`, k: 'good' }, ...newsLines(c.news)] });
  };
}
function seasonLine(c) {
  const t = c.trophies.filter((x) => x.s === c.season);
  if (t.length) return `Silverware this season: ${t.map((x) => x.label).join('; ')}.`;
  const best = K.seasonSummary(c).filter((h) => h.place).sort((x, y) => x.place / x.of - y.place / y.of)[0];
  return best ? `Best result: ${ordinal(best.place)}${best.track ? ` in the ${eventName(best.event)}` : ''} at the ${best.meet}.` : 'A season spent mostly on the sidelines.';
}

function signingDay(app, c) {
  R.signingDay(c); K.saveCareer(c); // late offers (once); older saves reach signing day without them
  recruitingBoard(app, c, { signing: true, onSign: () => { const p = K.program(c); hub(app, c, { title: `Signed with ${c.team.name}`, lines: [{ t: `Welcome to ${c.team.name}: ${scholLabel(c.schol).toLowerCase()}.`, k: 'good' }, { t: `Coach ${p.coach} trains ${PHILOSOPHY[p.phil].label.toLowerCase()}. ${PHILOSOPHY[p.phil].detail}` }, { t: `You start at #${K.mySpot(c) ?? '—'} on the depth chart. The top seven race the big meets.` }] }); } });
}
function offseason(app, c) { offseasonScreen(app, c, { onDone: (flash) => hub(app, c, flash) }); }

function proDecision(app, c) {
  const o = K.proOffer(c);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Graduation</span></div><h2>${o.sponsored ? 'A contract offer' : 'No contract, yet'}</h2><p class="lead">${o.sponsored ? 'A professional club wants you on the senior circuit: Cinque Mulini, Edinburgh, Parliament Hill, and a shot at the world championships.' : 'Nobody is offering money, but the senior circuit is open to anyone who can make the trials.'}</p></div></div>
    <div class="page"><div class="page-in"><div class="btn-row"><button class="btn go" data-x="pro" style="font-size:20px">${o.sponsored ? 'Sign and turn pro' : 'Keep running, unsponsored'}</button><button class="btn" data-x="retire">Retire and see your career</button></div></div></div>`);
  $('#scr-page').onclick = (e) => { const x = e.target.closest('[data-x]')?.dataset.x; if (x === 'pro') { K.turnPro(c); hub(app, c); } if (x === 'retire') summary(app, c); };
}

function summary(app, c) {
  K.deleteCareer(); // the career is over; the summary below is its last screen
  const peak = Math.max(c.peak || 0, ovr(roundA(c.ath)));
  const h = c.history.filter((x) => x.place);
  const wins = h.filter((x) => x.place === 1).length;
  const titles = c.trophies.filter((t) => t.place === 1);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Career complete</span></div><h2>${esc(fullName(c.ath))}</h2><p class="lead">${c.season} seasons · ${h.length} races · ${wins} wins · ${titles.length} titles · peak ${peak} OVR</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:24px">
      <div class="chips">${c.trophies.map((t) => `<span class="trophy ${t.place === 2 ? 's' : t.place >= 3 ? 'b' : ''}"><i></i>${esc(t.label)} · S${t.s}</span>`).join('') || '<span class="muted">No podiums at championships, but you ran every step.</span>'}</div>
      ${bestsPanel(c, { all: true })}
      ${trackRecordsPanel(c, { all: true })}
      ${bodySeasonPanel(c, K.bodyHistory(c).filter((h) => h.kind === 'injury'), 'Injury history', { career: true })}
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Season</th><th>Level</th><th>Meet</th><th>Race</th><th class="r">Place</th><th class="r">Time</th></tr></thead><tbody>
        ${c.history.map((x) => `<tr><td>${x.s}</td><td>${{ hs: 'High school', college: 'College', pro: 'Senior' }[x.tier]}</td><td>${esc(x.meet)}</td><td>${x.track ? `${esc(eventName(x.event))} (track)` : x.dist ? `${(x.dist / 1000).toFixed(x.dist % 1000 ? 1 : 0)}K XC` : ''}</td><td class="r">${x.place ? ordinal(x.place) + ' / ' + x.of : 'DNS'}</td><td class="r">${x.time ? fmtTime(x.time, x.track ? 2 : 1) : '—'}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="btn-row"><button class="btn go" data-x="new">Start a new career</button><button class="btn" data-x="menu">Menu</button></div>
    </div></div>`);
  $('#scr-page').onclick = (e) => { const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; K.deleteCareer(); if (x === 'new') create(app); else app.home(); };
}

// ---------------------------------------------------------------- the track season
const markT = (t) => fmtTime(t, 2);
const WHY_TRACK = { injured: 'Injured', resting: 'Rested', redshirt: 'Redshirt', dnq: 'DNQ', notinvited: 'Not invited', none: 'Not held' };

// the meet preview's forecast: one line, then the odds of a change
export const fcText = (fc, course) => (fc ? esc(forecastShort(fc)) : `${course.temp}°C, ${esc(course.weather)}`);
export const fcMore = (fc, course) => (fc ? `<div class="mp-fc muted">${forecastLines(fc, course).slice(1).map(esc).join(' ')}</div>` : '');

// the race-week heading on the hub: the meet, your events, where you are in a double
function trackMeetHead(c, meet, en, going) {
  const course = T.venueCourse(meet);
  const done = going ? going.events.filter((ev) => going.done[ev]) : [];
  const evs = (going ? going.events : en.events).filter((ev) => !isRelayKey(ev));
  const relay = going ? going.relay : en.relay;
  const rel = relay && !(going && going.done[relay.key]) ? ` Then the relays: you run ${relayLine(relay)}.` : '';
  const line = !evs.length ? (en.why === 'injured' || en.why === 'resting' ? (K.outThisWeek(c) === 'resting' ? `Resting your ${siteName(c.ath, c.ath.body?.modeSite)}: you will miss this one.` : 'Injured: you will miss this one.') : en.why === 'redshirt' ? 'Redshirt year: you sit out the championship meets.' : en.why === 'notinvited' ? 'Invitation only, and you are not on the list: a fast PR or a state medal gets you in.' : 'You did not qualify in your events for this meet.')
    : going && done.length ? `${done.map((ev) => { const d = going.done[ev]; return `${evShort(ev)} done: ${d.place ? `${ordinal(d.place)} in ${markT(d.time)}` : 'DNS'}`; }).join('; ')}. Next: ${isRelayKey(T.nextEvent(c, meet)) ? relayLine(relay) : `the ${eventName(T.nextEvent(c, meet))}`}.`
      : (evs.length > 1 ? `You're doubling: the ${evs.map(eventName).join(', then the ')}. The second race costs about 1%.` : `You race the ${eventName(evs[0])}${T.seasonEvents(c).length > 1 && !meet.double ? ' (no doubling at this meet)' : ''}.`) + rel;
  return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(course.name)}, ${esc(course.place)} · ${course.temp}°C, ${esc(course.weather)}${meet.champ ? ' · <span class="tag red">Championship</span>' : meet.big ? ' · <span class="tag">Invitational</span>' : ''}${meet.needs ? ' · <span class="tag">Qualifiers only</span>' : ''}</p>
    <p class="selline ${evs.length ? '' : 'out'}">${esc(line)}</p>`;
}

function eventsPanel(c) {
  const t = { events: T.seasonEvents(c) }, ind = T.isIndoorSeason(c);
  const st = T.listStatus(c);
  return `<div class="panel"><div class="fc-h"><h3>Your events</h3><button class="btn small" data-act="t-events">Change</button></div>
    <p style="margin:0">${t.events.map((ev, i) => `<b>${esc(eventName(ev))}</b>${i === 0 && t.events.length > 1 ? ' <span class="muted">(main event)</span>' : ''}`).join(' + ')}</p>
    <p class="muted" style="font-size:14px;margin:6px 0 0">${t.events.length > 1 ? 'You double where the meet allows it, and run your main event where it does not.' : 'One event. Add a second to double at the meets that allow it.'}</p>
    ${st.length ? `<span class="label" style="margin-top:10px">${ind ? 'NCAA Indoor list' : `NCAA First Round list (${esc(T.ncaaRegion(c.team.region))})`}</span><ul class="sched">${st.map((x) => `<li><span class="wk">${esc(eventName(x.ev).replace(' m', ''))}</span><span class="t">${x.sb ? `SB ${markT(x.sb)}` : 'No mark yet'}<small>Standard ${markT(x.std)}</small></span><span class="rs">${x.on ? `<span class="tag green">~${ordinal(x.rank)}</span>` : x.sb ? (x.rank <= 150 ? `~${ordinal(x.rank)}` : 'Not close') : ''}</span></li>`).join('')}</ul><p class="muted" style="font-size:13px;margin:6px 0 0">${ind ? 'The top 16 in the country (a season best under the standard) go to the NCAA Indoor Championships at Fayetteville.' : 'The top 48 on the list (a season best under the standard) go to the First Round; the top 12 there make the final at Hayward.'}</p>` : ''}
  </div>`;
}

function trackSchedPanel(c, e) {
  return `<div class="panel"><h3>Track schedule</h3><ul class="sched">${c.sched.filter((x) => x.type === 'meet').map((x) => {
    const res = c.results[c.season + ':' + x.meet.key];
    const sk = K.meetSkipped(c, x) && x.week <= e.week;
    const rs = res ? (res.events?.length ? res.events.map((r) => (r.place ? `${ordinal(r.place)} ${evShort(r.ev).replace(' m', '')}${r.pr ? ' PR' : ''}` : WHY_TRACK[res.why] || 'DNS')).join('<br>') : WHY_TRACK[res.why] || 'DNS') : sk ? 'DNQ' : '';
    const q = x.meet.qualify ? T.eventsFor(c).filter((ev) => c.qual[x.meet.key + ':' + ev]).map((ev) => eventName(ev).replace(' m', '')) : [];
    return `<li class="${x.week === e.week ? 'now' : x.week < e.week ? 'done' : ''}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(T.venueName(x.meet))}${x.meet.needs ? ' · qualifiers' : ''}${x.meet.double ? ' · doubles' : ''}${x.meet.relays?.length ? ` · ${esc(x.meet.relays.map(evShort).join(', '))}` : ''}${q.length ? ` · <b>Q ${esc(q.join(', '))}</b>` : ''}</small></span><span class="rs">${rs}</span></li>`;
  }).join('')}</ul></div>`;
}

// PRs and season bests by event, and the recent track races
function trackRecordsPanel(c, { all = false } = {}) {
  const rows = T.records(c);
  const hist = T.trackHistory(c).filter((h) => h.place);
  if (!rows.length && !hist.length) return '';
  const lvl = { hs: 'HS', college: 'College', pro: 'Pro' };
  return `<div class="panel"><h3>Track records</h3>
    ${rows.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Event</th><th class="r">PR</th>${all ? '<th class="r">Races</th>' : '<th class="r">Season best</th>'}<th>Set at</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(eventName(r.ev))}</td><td class="r"><b>${r.pr ? markT(r.pr.time) : '—'}</b></td><td class="r">${all ? r.n : r.sb ? markT(r.sb) : '—'}</td><td>${r.pr ? `<small>${esc(r.pr.meet)}, ${lvl[r.pr.tier] || ''} S${r.pr.s}</small>` : '<small class="muted">no race yet</small>'}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${hist.length ? `<details class="roster-peek" ${all ? 'open' : ''}><summary>Track results (${hist.length})</summary><ul class="sched">${hist.slice(all ? 0 : -8).reverse().map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${esc(eventName(h.event))} · ${esc(h.venue || '')}</small></span><span class="rs">${ordinal(h.place)} · ${markT(h.time)}${h.pr ? ' <span class="tag green">PR</span>' : ''}${h.relay && h.split ? `<br><small>leg ${markT(h.split)}</small>` : ''}</span></li>`).join('')}</ul></details>` : ''}
  </div>`;
}

function trackTable(rows) {
  return `<div class="tbl-wrap"><table class="res"><thead><tr><th class="opt">Wk</th><th>Meet</th><th>Event</th><th class="r">Place</th><th class="r">Time</th><th class="r opt">Form</th></tr></thead><tbody>
    ${rows.map((h) => `<tr><td class="opt">${h.week}</td><td>${esc(h.meet)}<br><small class="muted">${esc(h.venue || '')}</small></td><td class="nw">${esc(eventName(h.event))}</td><td class="r">${h.place ? `${ordinal(h.place)} / ${h.of}` : WHY_TRACK[h.why] || 'DNS'}</td><td class="r">${h.time ? `${markT(h.time)}${h.pr ? ' <span class="tag green">PR</span>' : h.sb ? ' <span class="tag">SB</span>' : ''}${h.relay && h.split ? `<br><small class="muted">your leg ${markT(h.split)}</small>` : ''}` : '—'}</td><td class="r opt">${h.form != null ? sgn(h.form) : '—'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No races this season.</td></tr>'}
  </tbody></table></div>`;
}

// what the indoor season holds, for the event picker
function indoorLead(c) {
  if (c.tier === 'hs') return `Winter track on 200 m indoor ovals: a fieldhouse opener, ${c.region === 'Northeast' ? 'the high school mile at the Millrose Games in the Armory' : 'an indoor invitational'}, league, the state indoor meet, then New Balance Nationals Indoor in Boston. Pick from the 800, 1000, mile and two mile: meets near home run the 1600 and 3200 instead, and nationals the 800, mile and two mile.`;
  if (c.tier === 'college') return 'Two weeks off, then 200 m indoor tracks: an opener, the Tyson Invitational at Arkansas, the Valentine Invitational on BU\'s fast banked track, conference, then the NCAA Indoor Championships at Fayetteville for the top 16 in each event. The 800, mile, 3000 and 5000.';
  return 'Optional indoor meets before the outdoor season: the New Balance Indoor Grand Prix and the Millrose Games, the Valentine Invitational at BU, then the US Indoor Championships, where the top two make the team for the World Indoors. The mile (a 1500 at the US championships) and the 3000.';
}

// Pick one event, or two to double. Before the season (a page) or during it (a modal).
function eventPicker(app, c, { modal = false, onDone, indoor = T.isIndoorSeason(c) }) {
  const t = T.ensureTrack(c);
  const outlook = T.eventOutlook(c, c.ath, indoor);
  const best = outlook[0].ev;
  let pick = modal ? [...T.seasonEvents(c)] : !indoor && t.chosen ? [...t.events] : [best];
  const stdName = (indoor ? { hs: 'state indoor standard', college: 'NCAA Indoor standard', pro: 'national-class mark' } : { hs: 'state standard', college: 'NCAA First Round standard', pro: 'national-class mark' })[c.tier];
  const body = () => `
    <p>Pick your main event, and a second one if you want to double. ${c.tier === 'hs' ? 'High schoolers can double at most meets, but the big invitational and nationals are one event.' : c.tier === 'college' ? 'Doubles are allowed at the opener, conference and the NCAA rounds; the relays meets are one event.' : 'Pros run one event per meet.'}</p>
    <div class="plan-grid">${outlook.map((o) => { const i = pick.indexOf(o.ev); return `<button class="plan ${i >= 0 ? 'on' : ''}" data-ev="${o.ev}"><b>${esc(eventName(o.ev))}${i === 0 ? ' · main' : i === 1 ? ' · double' : ''}</b><span>Time trial today: ${markT(o.t)}<br>${o.ratio <= 1 ? 'Under' : `${((o.ratio - 1) * 100).toFixed(1)}% off`} the ${stdName} (${markT(o.std)})${o.ev === best ? '<br><b style="font:inherit;color:var(--turf)">Coach\'s pick: your best event</b>' : ''}${T.eventNote(c, o.ev, indoor) ? `<br><small>${esc(T.eventNote(c, o.ev, indoor))}</small>` : ''}</span></button>`; }).join('')}</div>
    ${indoor && I.relaysLine(c) ? `<p class="muted" style="font-size:14px;margin:0">${esc(I.relaysLine(c))}</p>` : ''}
    <p class="muted" style="font-size:14px">Tap a chosen event to drop it; the first one you pick is your main event. Time trials are run alone on a calm day: races are faster, with a pack to sit in and race-day form.</p>`;
  const done = () => { if (!modal) (indoor ? T.startIndoor : T.startTrack)(c, pick); else { T.setEvents(c, pick); K.saveCareer(c); } onDone?.(); };
  if (modal) {
    const html = () => `<h3>Your events</h3>${body()}<div class="btn-row"><button class="btn go" data-ok="1">Save</button><button class="btn" data-no="1">Cancel</button></div>`;
    const m = app.modal(html());
    const render = () => { m.querySelector('.card').innerHTML = html(); };
    m.onclick = (e) => {
      const b = e.target.closest('button');
      if (e.target === m || b?.dataset.no) { app.closeModal(); return; }
      if (!b) return;
      if (b.dataset.ok) { app.closeModal(); return done(); }
      if (b.dataset.ev) { toggle(+b.dataset.ev); render(); }
    };
    return;
  }
  const page = () => {
    app.page(`
      <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">${esc(K.classLabel(c))}</span><span style="opacity:.85">${esc(fullName(c.ath))} · ${esc(c.team.name)}</span></div><h2>${indoor ? 'The indoor season' : 'The track season'}</h2>
        <p class="lead">${indoor ? indoorLead(c) : T.isIndoorSeason(c) ? 'Straight on from indoors to the spring outdoor season:' : 'A winter break, then the spring outdoor season:'}${indoor ? '' : ` invitationals, the big relays meet, then the championship path${c.tier === 'hs' ? ': league, sectional, state and outdoor nationals at Hayward' : c.tier === 'college' ? ': conference, the NCAA First Round and the NCAA championships at Hayward' : ': Mt. SAC, Drake, the Prefontaine Classic and the US championships'}.`}</p></div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:18px">
        ${body()}
        <div class="btn-row"><button class="btn go" data-ok="1" style="font-size:20px">${indoor ? 'Start the indoor season' : 'Start the track season'}</button></div>
      </div></div>`, 'career-track');
  };
  const toggle = (ev) => {
    const i = pick.indexOf(ev);
    if (i >= 0) { if (pick.length > 1) pick.splice(i, 1); }
    else if (pick.length < 2) pick.push(ev);
    else pick = [pick[0], ev];
  };
  page();
  $('#scr-page').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ok) return done();
    if (b.dataset.ev) { toggle(+b.dataset.ev); page(); }
  };
}

// Race (or simulate) your events at a track meet, one after the other, then close it out.
function trackMeet(app, c, meet, live) {
  const lines = [];
  if (!T.meetInProgress(c, meet)) { const rep = K.advanceWeek(c); T.beginMeet(c, meet); K.saveCareer(c); lines.push(...gainLines(rep)); }
  const myTeam = () => (T.meetInProgress(c, meet)?.unattached ? 'open' : c.team.id);
  const finish = () => {
    const out = T.finishTrackMeet(c, meet);
    lines.push(...out.lines.map((t) => ({ t, k: /through to|national team|First Round standard/.test(t) ? 'good' : /^No season best|Not enough/.test(t) ? 'bad' : '' })));
    const st = K.nextWeek(c); K.saveCareer(c);
    lines.push(...newsLines(c.news));
    if (st === 'season-end') return seasonEnd(app, c, { title: meet.name, lines });
    hub(app, c, { title: meet.name, lines });
  };
  const run = (live) => {
    const ev = T.nextEvent(c, meet);
    if (ev == null) return finish();
    const cur = T.meetInProgress(c, meet);
    const nx = cur.events[cur.events.indexOf(ev) + 1];
    const relay = isRelayKey(ev);
    const race = relay ? T.buildTrackRace(c, meet, ev) : K.applyRaceHurt(c, T.buildTrackRace(c, meet, ev));
    const hurt = c.raceHurt;
    const label = nx ? (isRelayKey(nx) ? `On to the ${evShort(nx)}` : `On to the ${eventName(nx)}`) : 'Back to training';
    const after = () => {
      const out = T.recordTrackRace(c, race, meet, ev);
      const P = race.runners.find((x) => x.ath.id === 'me');
      if (P?.time && !relay) lines.push({ t: `${eventName(ev)}: ${ordinal(P.place)} of ${race.runners.length} in ${markT(P.time)}.`, k: P.place <= 3 || out.pr ? 'good' : '' });
      if (relay && hurt) lines.push({ t: `Racing on ${hurt.why.join(' and ')} slowed your leg by about ${(hurt.pen * 100).toFixed(1)}%.`, k: 'bad' });
      if (P?.time && hurt && !relay) lines.push({ t: `Racing on ${hurt.why.join(' and ')} cost you about ${K.formSeconds(hurt.pen, race.D, c.sex, c.tier)} s.`, k: 'bad' });
      lines.push(...out.lines.map((t) => ({ t, k: /^PR|^Season best|^You beat|fastest split on that leg/.test(t) ? 'good' : /^Race-day form/.test(t) ? (out.form?.sec >= 0 ? 'good' : 'bad') : '' })));
      if (T.nextEvent(c, meet) != null) return between();
      finish();
    };
    if (live && race.player) runRace(app, { race, mode: 'player', myTeam: myTeam(), onDone: after, continueLabel: label, onQuit: () => { race.simulateToEnd(0.25); after(); } });
    else {
      if (race.player) race.player.ctrl.auto = true;
      race.simulateToEnd(0.25);
      showResults(app, race, { mode: 'player', myTeam: myTeam(), onContinue: after, continueLabel: label });
    }
  };
  // between the two races of a double
  const between = () => {
    const ev = T.nextEvent(c, meet), cur = T.meetInProgress(c, meet);
    const head = isRelayKey(ev) ? `Next: the ${evShort(ev)}` : `Next: the ${eventName(ev)}`;
    const lead = isRelayKey(ev) ? `The relays close the meet. You run ${relayLine(cur?.relay)} for ${c.team.name}; your teammates run the other legs. Your race earlier costs about 1%.` : 'The second race of your double. Tired legs cost about 1%, so plan to be patient.';
    app.page(`
      <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">${esc(meet.name)}</span></div><h2>${esc(head)}</h2><p class="lead">${esc(lead)}</p></div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:18px">
        <div class="panel"><h3>So far</h3><div class="log">${lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>
        <div class="btn-row"><button class="btn go" data-x="race" style="font-size:20px">Race it</button><button class="btn" data-x="sim">Simulate it</button></div>
      </div></div>`, 'career-double');
    $('#scr-page').onclick = (e) => { const x = e.target.closest('[data-x]')?.dataset.x; if (x) run(x === 'race'); };
  };
  run(live);
}
