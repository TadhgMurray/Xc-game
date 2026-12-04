// Career mode screens.

import { $, $$, esc, clamp, fmtTime, ordinal, RNG } from '../util.js';
import { ATTRS, TACTICS, ovr, fullName, shortName } from '../sim/athlete.js';
import { courseById, DIVISIONS } from '../data/courses.js';
import { HS_TEAMS } from '../data/names.js';
import { FOCUS, MILES, injuryRisk, freshness } from '../game/training.js';
import { REGIONS } from '../game/schedule.js';
import * as K from '../game/career.js';
import { runRace } from './raceScreen.js';
import { showResults } from './results.js';
import { computePose, drawRunnerFigure, kitFor } from '../render/runner.js';

export const hasCareer = () => !!K.loadCareer();
export function careerEntry(app) {
  const c = K.loadCareer(); if (!c) return create(app);
  if (c.phase === 'recruit') return recruiting(app, c);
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
  const a = c.ath, e = K.current(c);
  const skipped = K.meetSkipped(c, e);
  const raceWeek = e.type === 'meet' && !skipped;
  const M = MILES[c.tier];
  const risk = injuryRisk(a, c.plan.miles, c.plan.focus, c.tier);
  const ready = freshness(a);
  const r = (k) => Math.round(a.a[k]);
  const divKey = K.divFor(c.tier, c.sex);
  const meet = e.meet;
  const course = meet ? courseById(meet.course) : null;
  const teamName = c.tier === 'pro' ? c.team.name : c.team.name;
  const prs = Object.entries(c.prs).map(([k, v]) => { const [cid, d] = k.split(':'); return { c: courseById(cid), d: +d, ...v }; }).sort((x, y) => x.d - y.d || x.time - y.time);
  app.page(`
    <div class="band"><div class="band-in" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:end">
      <div>
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">${esc(K.classLabel(c))}</span><span style="opacity:.85">${esc(teamName)} · ${esc(DIVISIONS[divKey].label)}</span></div>
        <h2>${esc(fullName(a))}</h2>
        <p class="lead">Season ${c.season} · Week ${e.week} of ${c.sched[c.sched.length - 1].week} · Age ${a.age} · Flat 5K in about ${fmtTime(K.flat5k(a), 0)}</p>
      </div>
      <div class="ovr" style="background:#fff;color:var(--ink);width:84px;height:84px;font-size:46px">${ovr(roundA(a))}<small style="color:var(--mute)">OVR</small></div>
    </div></div>
    <div class="page"><div class="page-in hub">
      <div style="display:grid;gap:22px;align-content:start">
        ${flash ? `<div class="panel" id="flash" style="border-color:var(--ink);scroll-margin-top:12px"><h3>${esc(flash.title)}</h3><div class="log">${flash.lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>` : ''}
        <div class="week-card">
          <div class="when">Week ${e.week}${raceWeek ? ' · race week' : ''}</div>
          ${raceWeek ? `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(course.name)}, ${esc(course.place)} · ${meet.nTeams} teams · ${course.temp}°C, ${course.weather}${meet.champ ? ' · <span class="tag red">Championship</span>' : ''}</p>`
      : skipped ? `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0" class="muted">You did not qualify. A quiet week of training while others race.</p>`
        : `<h3>Training week</h3><p style="margin:4px 0 0" class="muted">${nextMeetLine(c)}</p>`}
          <div class="meters">
            ${meter('Fitness', a.fitness, 1.1)}
            ${meter('Fatigue', a.fatigue, 1.4, a.fatigue > 0.9)}
            ${meter('Race readiness', ready + 0.045, 0.075, ready < 0, (ready >= 0 ? '+' : '') + (ready * 100).toFixed(1) + '%')}
            ${meter('Morale', a.morale, 1)}
            ${meter('Health', a.injury ? 0.15 : 1, 1, !!a.injury, a.injury ? `Injured · ${a.injury} wk` : 'Healthy')}
          </div>
          <span class="label">This week's focus</span>
          <div class="plan-grid">${Object.entries(FOCUS).map(([k, f]) => `<button class="plan ${c.plan.focus === k ? 'on' : ''}" data-focus="${k}"><b>${f.label}</b><span>${f.sub}</span></button>`).join('')}</div>
          <div style="margin-top:14px">
            <label class="label" for="miles">Weekly mileage: <b style="color:var(--ink);font:700 20px var(--cond)" id="mi-v">${c.plan.miles} mi</b>${raceWeek ? ' (cut by a fifth for race week)' : ''}</label>
            <input type="range" id="miles" min="${M.min}" max="${M.max}" step="5" value="${c.plan.miles}">
            <div class="muted" style="font-size:14px" id="risk">${riskLine(risk)}</div>
          </div>
          <div class="btn-row" style="margin-top:16px">
            ${raceWeek && !a.injury ? `<button class="btn go" data-act="race" style="font-size:20px">Race it</button><button class="btn" data-act="sim">Simulate the race</button>` : raceWeek ? `<button class="btn dark" data-act="sim">Watch from the side (injured)</button>` : `<button class="btn dark" data-act="train" style="font-size:20px">Train this week</button>`}
          </div>
        </div>
        <div><h3 style="font-size:24px;margin-bottom:8px">Diary</h3><div class="log">${c.log.slice(0, 9).map((l) => `<p class="${l.kind}">${esc(l.text)} <span class="muted" style="font-size:13px">S${l.s} W${l.w}</span></p>`).join('')}</div></div>
      </div>
      <div style="display:grid;gap:22px;align-content:start">
        <div class="panel"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><h3>Ratings</h3><span class="stars" title="Potential">${stars(potStars(a))}</span></div>
          <div class="ratings">${ATTRS.map((x) => `<div class="rating" title="${esc(x.tip)}"><span>${x.label}</span><span class="bar"><i style="width:${r(x.k)}%"></i></span><span class="v">${r(x.k)}</span></div>`).join('')}</div>
          <p class="muted" style="font-size:14px;margin:10px 0 0">Racing style: ${TACTICS[a.tactic].label} · <button class="btn small ghost" data-act="tactic" style="min-height:30px;padding:2px 10px">Change</button></p></div>
        <div class="panel"><h3>Schedule</h3><ul class="sched">${c.sched.filter((x) => x.type === 'meet').map((x) => {
      const res = c.results[c.season + ':' + x.meet.key];
      const sk = K.meetSkipped(c, x) && x.week <= e.week;
      return `<li class="${x.week === e.week ? 'now' : x.week < e.week ? 'done' : ''}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(courseById(x.meet.course).name)}${x.meet.needs ? ' · qualifier needed' : ''}</small></span><span class="rs">${res ? (res.place ? ordinal(res.place) + ' · ' + fmtTime(res.time, 0) : 'DNS') : sk ? 'DNQ' : ''}</span></li>`;
    }).join('')}</ul></div>
        <div class="panel"><h3>Rivals</h3>${c.rivals.map((rv) => { const h = c.h2h[rv.ath.id] || { w: 0, l: 0 }; return `<div style="display:grid;grid-template-columns:10px minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)"><span class="swatch" style="height:28px;width:8px;background:${rv.team.colors[0]}"></span><span><b>${esc(fullName(rv.ath))}</b><br><span class="muted" style="font-size:14px">${esc(rv.team.name)}</span></span><span class="tag">${ovr(roundA(rv.ath))} OVR</span><span class="num" style="font:700 18px var(--cond)">${h.w}–${h.l}</span></div>`; }).join('')}</div>
        <div class="panel"><h3>Course records</h3>${prs.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Course</th><th class="r">Dist</th><th class="r">Best</th></tr></thead><tbody>${prs.map((p) => `<tr><td>${esc(p.c.name)}</td><td class="r">${(p.d / 1000).toFixed(p.d % 1000 ? 2 : 0)}K</td><td class="r"><b>${fmtTime(p.time)}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No races yet.</p>'}</div>
        <div class="panel"><h3>Trophy case</h3>${c.trophies.length ? `<div class="chips">${c.trophies.map((t) => `<span class="trophy ${t.place === 2 ? 's' : t.place === 3 ? 'b' : ''}"><i></i>${esc(t.label)} · S${t.s}</span>`).join('')}</div>` : '<p class="muted">Empty, for now.</p>'}</div>
        <div class="btn-row"><button class="btn small ghost" data-act="retire">${c.tier === 'pro' ? 'Retire' : 'Abandon career'}</button></div>
      </div>
    </div></div>`, 'career-hub');
  if (flash) $('#flash')?.scrollIntoView({ block: 'nearest' });
  const page = $('#scr-page');
  page.oninput = (ev) => {
    if (ev.target.id !== 'miles') return;
    c.plan.miles = +ev.target.value;
    $('#mi-v').textContent = c.plan.miles + ' mi';
    $('#risk').textContent = riskLine(injuryRisk(a, c.plan.miles, c.plan.focus, c.tier));
  };
  page.onchange = (ev) => { if (ev.target.id === 'miles') K.saveCareer(c); };
  page.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.focus) { c.plan.focus = b.dataset.focus; K.saveCareer(c); return hub(app, c); }
    const act = b.dataset.act;
    if (act === 'train') {
      const rep = K.advanceWeek(c);
      const lines = gainLines(rep);
      const st = K.nextWeek(c);
      K.saveCareer(c);
      if (st === 'season-end') return seasonEnd(app, c);
      return hub(app, c, { title: 'Week done', lines });
    }
    if (act === 'race' || act === 'sim') {
      const rep = K.advanceWeek(c);
      const race = K.buildMeet(c, meet);
      const after = () => {
        const out = K.recordMeet(c, race, meet);
        const P = race.runners.find((x) => x.ath.id === 'me');
        const lines = [...(P ? [{ t: `${ordinal(P.place)} of ${race.runners.length} in ${fmtTime(P.time)}.`, k: P.place <= 3 ? 'good' : '' }] : []), ...out.lines.map((t) => ({ t })), ...gainLines(rep)];
        const st = K.nextWeek(c); K.saveCareer(c);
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

const roundA = (ath) => Object.fromEntries(Object.entries(ath.a).map(([k, v]) => [k, Math.round(v)]));
function riskLine(r) { const lvl = r < 0.02 ? 'Low' : r < 0.06 ? 'Moderate' : r < 0.12 ? 'High' : 'Very high'; return `Injury risk this week: ${lvl} (${(r * 100).toFixed(1)}%). Jumping mileage fast or training tired raises it.`; }
function nextMeetLine(c) {
  const nx = c.sched.slice(c.wi + 1).find((x) => x.type === 'meet' && !K.meetSkipped(c, x));
  return nx ? `Next meet: ${nx.meet.name} at ${courseById(nx.meet.course).name}, week ${nx.week}.` : 'No more meets this season.';
}
function gainLines(rep) {
  const lines = [];
  const g = Object.entries(rep.gains).filter(([, v]) => v >= 0.05).sort((x, y) => y[1] - x[1]);
  if (g.length) lines.push({ t: 'Training gains: ' + g.map(([k, v]) => `${ATTRS.find((x) => x.k === k).label} +${v.toFixed(1)}`).join(', ') + '.', k: 'good' });
  if (rep.injured) lines.push({ t: `Injured for ${rep.injured} week${rep.injured > 1 ? 's' : ''}.`, k: 'bad' });
  for (const t of rep.events) lines.push({ t });
  return lines;
}

// ---------------------------------------------------------------- season transitions
function seasonEnd(app, c, flash) {
  const rows = K.seasonSummary(c);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">${esc(K.classLabel(c))}</span></div><h2>Season ${c.season} in the books</h2><p class="lead">${esc(c.tier === 'pro' ? c.team.name : c.team.name)} · ${esc(fullName(c.ath))}</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:24px">
      ${flash ? `<div class="panel"><h3>${esc(flash.title)}</h3><div class="log">${flash.lines.map((l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`).join('')}</div></div>` : ''}
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Wk</th><th>Meet</th><th>Course</th><th class="r">Place</th><th class="r">Time</th><th class="r">Team</th></tr></thead><tbody>
        ${rows.map((h) => `<tr><td>${h.week}</td><td>${esc(h.meet)}</td><td>${esc(courseById(h.course).name)}</td><td class="r">${h.place ? `${ordinal(h.place)} / ${h.of}` : 'DNS'}</td><td class="r">${h.time ? fmtTime(h.time) : '—'}</td><td class="r">${h.teamPlace ? ordinal(h.teamPlace) : '—'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No races this season.</td></tr>'}
      </tbody></table></div>
      <p>${seasonLine(c)}</p>
      <div class="btn-row"><button class="btn go" id="s-next" style="font-size:20px">${c.tier === 'hs' && c.year === 4 ? 'Recruiting season' : c.tier === 'college' && c.year === 4 ? 'What comes next' : 'Into the off-season'}</button></div>
    </div></div>`);
  $('#s-next').onclick = () => {
    const before = roundA(c.ath);
    const st = K.endSeason(c);
    K.saveCareer(c);
    if (st === 'recruit') return recruiting(app, c);
    if (st === 'pro-decision') return proDecision(app, c);
    if (st === 'retire') return summary(app, c);
    const after = roundA(c.ath);
    const ch = ATTRS.map((x) => [x.label, after[x.k] - before[x.k]]).filter(([, d]) => d !== 0);
    hub(app, c, { title: 'Off-season', lines: [{ t: `You are a year older and a year stronger. ${ch.map(([l, d]) => `${l} ${d > 0 ? '+' : ''}${d}`).join(', ') || 'Ratings held steady.'}`, k: 'good' }] });
  };
}
function seasonLine(c) {
  const t = c.trophies.filter((x) => x.s === c.season);
  if (t.length) return `Silverware this season: ${t.map((x) => x.label).join('; ')}.`;
  const best = K.seasonSummary(c).filter((h) => h.place).sort((x, y) => x.place / x.of - y.place / y.of)[0];
  return best ? `Best result: ${ordinal(best.place)} at the ${best.meet}.` : 'A season spent mostly on the sidelines.';
}

function recruiting(app, c) {
  const offers = K.collegeOffers(c);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Signing day</span></div><h2>The offers are in</h2><p class="lead">Recruiting score ${K.recruitScore(c)}. Higher-prestige programmes race bigger meets and bring better teammates.</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:12px;max-width:760px">
      ${offers.map((o, i) => `<div class="offer"><span class="cl" style="background:${o.colors[0]}"></span><div><b style="font:700 22px var(--cond)">${esc(o.name)}</b><div class="muted">${esc(o.region)} · prestige ${o.prestige} · ${esc(o.scholarship)}</div></div><button class="btn ${i === 0 ? 'go' : ''}" data-i="${i}">Sign</button></div>`).join('')}
    </div></div>`);
  $('#scr-page').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; K.goToCollege(c, offers[+b.dataset.i]); hub(app, c, { title: 'Signed', lines: [{ t: `Welcome to ${c.team.name}.`, k: 'good' }] }); };
}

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
      <div class="chips">${c.trophies.map((t) => `<span class="trophy ${t.place === 2 ? 's' : t.place === 3 ? 'b' : ''}"><i></i>${esc(t.label)} · S${t.s}</span>`).join('') || '<span class="muted">No podiums at championships, but you ran every step.</span>'}</div>
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Season</th><th>Level</th><th>Meet</th><th class="r">Place</th><th class="r">Time</th></tr></thead><tbody>
        ${c.history.map((x) => `<tr><td>${x.s}</td><td>${{ hs: 'High school', college: 'College', pro: 'Senior' }[x.tier]}</td><td>${esc(x.meet)}</td><td class="r">${x.place ? ordinal(x.place) + ' / ' + x.of : 'DNS'}</td><td class="r">${x.time ? fmtTime(x.time) : '—'}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="btn-row"><button class="btn go" data-x="new">Start a new career</button><button class="btn" data-x="menu">Menu</button></div>
    </div></div>`);
  $('#scr-page').onclick = (e) => { const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; K.deleteCareer(); if (x === 'new') create(app); else app.home(); };
}
