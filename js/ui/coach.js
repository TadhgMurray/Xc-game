// Coach mode screens: the coach's office (your athletes, their weeks), race day (the plan, then
// watch or simulate), the week's report, and the end of the year (signing day, contracts, new
// runners who want you). The rules are in js/game/coach.js; each athlete is a career.

import { $, esc, clamp, fmtTime, ordinal } from '../util.js';
import { ATTRS, TACTICS, ovr, fullName, shortName } from '../sim/athlete.js';
import { courseById, eventName, xcDist } from '../data/courses.js';
import { REGIONS } from '../game/schedule.js';
import { freshness, formLabel, REHAB, INJURIES, NIGGLE_WORD, siteName, niggleLevel, worstNiggle } from '../game/training.js';
import * as K from '../game/career.js';
import * as T from '../game/track.js';
import * as R from '../game/recruiting.js';
import * as C from '../game/coach.js';
import { programById, PHILOSOPHY, scholLabel } from '../game/programs.js';
import { runRace } from './raceScreen.js';
import { showResults } from './results.js';
import * as TR from './training.js';

export const hasCoach = () => !!C.loadCoach();
let sel = null; // the athlete open in the office

export function coachEntry(app) {
  const g = C.loadCoach();
  if (!g) return create(app);
  route(app, g);
}
function route(app, g, flash) {
  if (g.phase === 'yearend') return yearEnd(app, g);
  if (g.pending) { const job = C.nextJob(g); return job ? raceDay(app, g, job) : finishWeek(app, g); }
  if (!g.squad.length) return prospects(app, g, { first: true });
  office(app, g, flash);
}
const save = (g) => C.saveCoach(g);
const pct = (v, max) => Math.round(clamp(v / max, 0, 1) * 100) + '%';
const sgn = (f) => (Math.abs(f) < 0.0005 ? '±' : f > 0 ? '+' : '−') + Math.abs(f * 100).toFixed(1) + '%';
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const potStars = (pot) => clamp(Math.round((pot - 70) / 6), 1, 5);
const markOf = (h) => fmtTime(h.time, h.track ? 2 : 1);
const lineHtml = (l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`;
const ARCH = { balanced: 'All-rounder', grinder: 'Grinder', climber: 'Climber', kicker: 'Kicker', mudder: 'Mudder' };
const TALENT = { walkon: 'Raw', prospect: 'Promising', phenom: 'Phenom' };

function meter(label, v, max = 1, warn = false, txt) {
  return `<div class="meter"><span class="label">${label}</span><div class="bar ${warn ? 'warn' : ''}"><i style="width:${clamp(v / max, 0, 1) * 100}%"></i></div><div class="v">${txt ?? pct(v, max)}</div></div>`;
}
function repBar(g) {
  const cap = C.capacity(g), next = C.REP_STEPS[cap - 1];
  return `<div class="ch-rep"><div class="ch-rep-h"><span class="label">Reputation</span><b class="num">${Math.round(g.rep)}</b></div><div class="ch-repbar"><i style="width:${clamp(g.rep, 0, 100)}%"></i>${C.REP_STEPS.map((x) => `<b style="left:${x}%" title="${x}: room for one more athlete"></b>`).join('')}</div>
    <p class="muted">${g.squad.length} of ${cap} athlete${cap > 1 ? 's' : ''}${next ? ` · at ${next} you can take on ${cap === 1 ? 'a second' : cap === 2 ? 'a third' : 'a fourth'}` : ' · a full group'}.</p></div>`;
}

// ---------------------------------------------------------------- a new coach
function create(app) {
  const st = { name: 'Coach Morgan', region: 'Northeast' };
  const render = () => app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
      <h2>Coach</h2>
      <p class="lead">You coach a few runners of your own, from high school through college to the pros. You set their training, pick their races, and give them a plan for race day. Then you watch from the side. They choose their colleges and their careers, and they listen to you as far as they trust you.</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px;max-width:760px">
      <div class="form-grid">
        <div class="full"><label class="label" for="k-name">Your name</label><input type="text" id="k-name" value="${esc(st.name)}" maxlength="24"></div>
        <div class="full"><span class="label">Where you coach</span><div class="seg" data-k="region">${Object.keys(REGIONS).map((r) => `<button data-v="${r}" class="${st.region === r ? 'on' : ''}">${r}</button>`).join('')}</div>
          <p class="muted" style="font-size:14px;margin:6px 0 0">Your runners come from high schools here. ${st.region === 'Northeast' || st.region === 'Midwest' ? 'High schools here have a winter indoor season.' : 'No indoor season for high schools here: a winter break, then outdoor track.'}</p></div>
      </div>
      <div class="panel"><h3>How it works</h3><div class="log">
        <p>Start with one runner, a high school freshman. Good results build your reputation, and with it you can take on more, up to four.</p>
        <p>Each week, set each runner's training. Before a race, give them a plan: even pace, run with the pack, front-run, sit and kick, or follow a named rival.</p>
        <p>In the race you can't steer them. You can call out twice: push, or settle.</p>
        <p>Trust grows when your plans work and falls when you overtrain them or get it wrong. A runner who stops trusting you stops listening, and may leave.</p>
      </div></div>
      <div class="btn-row"><button class="btn go" id="k-go" style="font-size:22px;min-height:54px">Meet the runners</button></div>
    </div></div>`, 'coach-create');
  render();
  const page = $('#scr-page');
  page.oninput = (e) => { if (e.target.id === 'k-name') st.name = e.target.value; };
  page.onchange = null;
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    const grp = b.closest('[data-k]');
    if (grp && b.dataset.v) { st[grp.dataset.k] = b.dataset.v; return render(); }
    if (b.id === 'k-go') {
      const g = C.newCoach({ name: (st.name || '').trim() || 'Coach', region: st.region });
      save(g);
      prospects(app, g, { first: true });
    }
  };
}

// ---------------------------------------------------------------- prospects
function prospectCard(p) {
  const words = C.traitWords(p);
  const show = ['end', 'spd', 'hil', 'kck'];
  const label = Object.fromEntries(ATTRS.map((x) => [x.k, x.label]));
  return `<div class="kc-card">
    <div class="kc-h"><span class="swatch" style="background:${p.colors[0]}"></span><div><b>${esc(p.first)} ${esc(p.last)}</b><small>${esc(p.school)} · ${p.sex === 'F' ? 'Girls' : 'Boys'} · Freshman</small></div><span class="stars" title="How far they could go, roughly">${stars(potStars(p.pot))}</span></div>
    <div class="chips kc-tags"><span class="tag">${esc(TALENT[p.talent] || p.talent)}</span><span class="tag">${esc(ARCH[p.archetype] || p.archetype)}</span><span class="tag">${esc(TACTICS[p.tactic]?.label || '')}</span></div>
    <div class="ratings">${show.map((k) => `<div class="rating"><span>${label[k]}</span><span class="bar"><i style="width:${Math.round(p.a[k])}%"></i></span><span class="v">${Math.round(p.a[k])}</span></div>`).join('')}</div>
    <p class="muted kc-line">About ${fmtTime(C.prospectFlat5k(p), 0)} for 5K on a flat track today.</p>
    <ul class="kc-traits"><li>${esc(words.follow)}</li><li>${esc(words.body)}</li><li>${esc(words.ambition)}</li></ul>
    <button class="btn go" data-sign="${esc(p.id)}" style="width:100%">Coach ${esc(p.first)}</button>
  </div>`;
}
function prospects(app, g, { first = false } = {}) {
  C.refreshProspects(g); save(g);
  const room = g.squad.length < C.capacity(g);
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="${first ? 'home' : 'office'}">← ${first ? 'Menu' : 'Back'}</button><span class="tag">Year ${g.year}</span></div>
      <h2>${first ? 'Your first runner' : 'Runners who want you'}</h2>
      <p class="lead">${first ? 'Three freshmen from high schools near you want a coach. Pick one. The stars are a guess at how far they could go.' : room ? 'Your name is getting around. These freshmen would like to work with you.' : 'Your group is full for now. A bigger name makes room for more.'}</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:20px">
      ${room ? `<div class="kc-grid">${g.prospects.map(prospectCard).join('')}</div>` : ''}
      <p class="muted" style="font-size:14px;margin:0">How well they stick to a plan, how easily they get hurt and how ambitious they are shape the years ahead. Ambitious runners aim for the big colleges and take bad races hard.</p>
      ${first ? '' : '<div class="btn-row"><button class="btn" data-nav="office">Not now</button></div>'}
    </div></div>`, 'coach-prospects');
  const page = $('#scr-page');
  page.oninput = page.onchange = null;
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.nav === 'office') return office(app, g);
    if (b.dataset.sign) {
      const en = C.signProspect(g, b.dataset.sign);
      if (!en) return;
      sel = en.id; save(g);
      office(app, g, { title: `${fullName(en.c.ath)} joins you`, lines: [{ t: `${fullName(en.c.ath)}, ${en.c.team.name}. ${en.c.coachRest ? 'They start with the new season.' : 'Set their first week of training below.'}`, k: 'good' }] });
    }
  };
}

// ---------------------------------------------------------------- the office
const STAGE_LINE = { winter: 'Cross country over', spring: 'Indoors over', done: 'Done for the year' };
function athStatus(e) {
  const c = e.c, st = C.stage(c);
  if (c.coachRest === c.season && c.wi === 0) return 'Starts next season';
  if (st !== 'season') return STAGE_LINE[st];
  const ev = K.current(c);
  const part = c.part === 'track' ? (T.isIndoorSeason(c) ? 'Indoor' : 'Track') : 'XC';
  if (c.ath.injury > 0) return `${part} · injured, ${c.ath.injury} wk`;
  return ev.type === 'meet' && !K.meetSkipped(c, ev) ? `${part} · race week` : `${part} · week ${ev.week}`;
}
// decisions that have to be made before the week can run
function pendingFor(e) {
  const c = e.c, b = c.ath.body || {};
  if (C.stage(c) !== 'season') return null;
  if (c.ath.injury > 0 && b.inj && !b.inj.chosen) return 'rehab';
  if (!(c.ath.injury > 0) && b.flare) return 'niggle';
  return null;
}

function bodyCard(e) {
  const c = e.c, a = c.ath, b = a.body || {}, nm = shortName(a);
  if (a.injury > 0 && b.inj) {
    const inj = b.inj;
    return `<div class="decide"><span class="label">Injured · about ${a.injury} week${a.injury > 1 ? 's' : ''} to go</span><p><b>${esc(INJURIES[inj.type]?.label || 'Injury')}</b>${inj.site ? ` (${esc(siteName(a, inj.site))})` : ''}. Pick a rehab plan${inj.chosen ? '' : ' before the week starts'}.</p>
      <div class="dopts three">${Object.entries(REHAB).map(([k, r]) => `<button class="plan ${inj.chosen && inj.plan === k ? 'on' : ''}" data-rehab="${k}"><b>${esc(r.label)}</b><span>${k === 'rest' ? 'Heals at the normal rate; loses the most fitness.' : k === 'cross' ? 'Pool and bike: keeps fitness, heals slower.' : `Heals fastest. ${esc(K.physioCost(c).text)}.`}</span></button>`).join('')}</div></div>`;
  }
  if (b.flare) {
    const s = b.flare.site, L = niggleLevel(b.load[s]);
    return `<div class="decide"><span class="label">${esc(nm)}'s ${esc(siteName(a, s))} · ${L} of 5</span><p>It is ${esc(NIGGLE_WORD[L])}. Rest it, cross-train, or train through it? Training through it risks an injury, and they won't thank you for that.</p>
      <div class="dopts three"><button class="plan" data-niggle="rest"><b>Rest</b><span>No running until it settles. Clears fastest, misses races.</span></button><button class="plan" data-niggle="cross"><b>Cross-train</b><span>Keeps most of the fitness, heals slower.</span></button><button class="plan" data-niggle="train"><b>Train through it</b><span>Full training and races. A real injury is possible.</span></button></div></div>`;
  }
  const w = worstNiggle(a);
  if (b.mode && b.mode !== 'train' && b.modeSite) return `<p class="selline">${b.mode === 'rest' ? 'Resting' : 'Cross-training'} until the ${esc(siteName(a, b.modeSite))} settles. <button class="btn small ghost" data-niggle="train" style="min-height:30px;padding:2px 10px">Back to full training</button></p>`;
  if (w && w.level >= 2) return `<p class="selline out">${esc(nm)}'s ${esc(siteName(a, w.site))} is ${esc(NIGGLE_WORD[w.level])} (${w.level} of 5). An easier week would help it settle.</p>`;
  return '';
}

function winterCard(e) {
  const c = e.c, st = C.stage(c);
  if (st !== 'winter' && st !== 'spring') return '';
  const ind = st === 'winter' && T.canStartIndoor(c);
  return `<div class="decide"><span class="label">${st === 'winter' ? 'The winter' : 'Indoors over'}</span><p>${st === 'winter' ? (ind ? `Cross country is over. An indoor season on 200 m tracks, or a winter break and then the outdoor track season?` : `Cross country is over. A winter break, then the outdoor track season?`) : 'The indoor season is over. On to the outdoor track season?'} ${esc(shortName(c.ath))}'s best event looks like the <b>${esc(eventName(T.eventOutlook(c, c.ath, st === 'winter' && ind)[0].ev))}</b>.</p>
    <div class="dopts three">${ind ? '<button class="plan" data-season="indoor"><b>Indoor season</b><span>Mile and two mile in high school; mile, 3000 and 5000 after.</span></button>' : ''}<button class="plan" data-season="track"><b>${st === 'spring' ? 'Outdoor season' : ind ? 'Skip indoors' : 'Track season'}</b><span>${st === 'spring' ? 'Straight on outdoors.' : 'A winter break, then the spring outdoor season.'}</span></button><button class="plan" data-season="rest"><b>Done for the year</b><span>No more racing until next autumn.</span></button></div></div>`;
}

function eventsCard(e) {
  const c = e.c;
  if (c.part !== 'track' || C.stage(c) !== 'season') return '';
  const mine = T.seasonEvents(c), ind = T.isIndoorSeason(c);
  const all = T.eventOutlook(c, c.ath, ind);
  return `<div class="kc-events"><span class="label">Events · the first is the main event; two means doubling where a meet allows</span><div class="chips">${all.map((o) => { const i = mine.indexOf(o.ev); return `<button class="chip ${i >= 0 ? 'on' : ''}" data-ev="${o.ev}" title="Time trial today: ${fmtTime(o.t, 2)}">${esc(eventName(o.ev))}${i === 0 && mine.length > 1 ? ' · main' : ''}</button>`; }).join('')}</div></div>`;
}

function meetLine(c, ev) {
  const meet = ev.meet;
  if (meet.track) { const course = T.venueCourse(meet); return `${esc(course.name)} · ${meet.champ ? '<span class="tag red">Championship</span>' : meet.big ? '<span class="tag">Invitational</span>' : 'Dual meet'}${meet.needs ? ' · qualifiers only' : ''}`; }
  const course = courseById(meet.course);
  return `${esc(course.name)}, ${esc(course.place)} · ${meet.nTeams} teams${meet.champ ? ' · <span class="tag red">Championship</span>' : ''}`;
}

function athCard(g, e) {
  const c = e.c, a = c.ath, st = C.stage(c);
  const words = C.traitWords(e);
  const head = `<div class="kc-ath-h"><div><div class="when">${esc(K.classLabel(c))} · ${esc(c.team.name)}${c.tier === 'college' ? ` · ${esc(scholLabel(c.schol))}` : ''}</div><h3>${esc(fullName(a))}</h3></div><div class="ovr kc-ovr">${ovr(a.a)}<small>OVR</small></div></div>
    <div class="chips kc-tags"><span class="tag">${esc(words.follow)}</span><span class="tag">${esc(words.body)}</span><span class="tag">${esc(words.ambition)}</span><span class="tag">${esc(TACTICS[a.tactic]?.label || '')} by nature</span></div>
    <div class="meters">
      ${meter('Fitness', a.fitness, 1.1)}
      ${meter('Fatigue', a.fatigue, 1.4, a.fatigue > 0.9)}
      ${meter('Morale', a.morale, 1)}
      ${meter('Trust in you', e.trust, 100, e.trust < 35, `${Math.round(e.trust)}`)}
    </div>
    <p class="muted kc-trust">${esc(C.trustWord(e.trust))}. Sticks to a race plan about ${Math.round(C.planChance(e) * 100)}% of the time.</p>`;
  if (c.coachRest === c.season && c.wi === 0) return `<div class="week-card">${head}<p class="selline">Signed during the year: ${esc(shortName(a))} starts with the new season.</p></div>`;
  if (st !== 'season') return `<div class="week-card">${head}${winterCard(e)}${st === 'done' ? `<p class="selline">${esc(shortName(a))} is done for the year. ${C.yearOver(g) ? 'Everyone is: end the year below.' : 'Waiting for the rest of the group to finish.'}</p>` : ''}</div>`;
  const ev = K.current(c), wk = K.thisWeek(c);
  const raceWeek = ev.type === 'meet' && !K.meetSkipped(c, ev);
  const skipped = ev.type === 'meet' && C.isSkipped(c, ev);
  const prog = K.program(c), cp = prog ? K.coachPlanFor(c) : null;
  const pf = K.projectForm(c), risk = K.weekRisk(c);
  const injured = a.injury > 0;
  let meetHtml = '';
  if (ev.type === 'meet') {
    const meet = ev.meet;
    let who = '';
    if (raceWeek && meet.track) { const en = T.trackEntry(c, meet, { injured: !!K.outThisWeek(c) }); who = en.runs ? `Races the ${en.events.map(eventName).join(', then the ')}.` : 'Not racing at this meet.'; }
    else if (raceWeek) { const sq = K.squadFor(c, meet, { injured: !!K.outThisWeek(c), why: K.outThisWeek(c) || 'injured' }); who = sq.runs ? '' : sq.why === 'not-selected' ? 'Not in the travelling seven this time.' : 'Out of this one.'; }
    meetHtml = `<div class="kc-meet ${raceWeek ? '' : 'off'}"><span class="label">${raceWeek ? 'Race week' : skipped ? 'Skipping this meet' : 'Not entered'}</span><h4>${esc(meet.name)}</h4><p>${meetLine(c, ev)}</p>${who ? `<p class="muted">${esc(who)}</p>` : ''}
      ${!meet.needs || skipped ? `<button class="btn small" data-skip="${c.wi}">${skipped ? 'Enter after all' : 'Skip it: train through the week'}</button>` : ''}</div>`;
  }
  return `<div class="week-card">${head}
    <div class="when">Week ${ev.week} of ${c.sched[c.sched.length - 1].week} · ${c.part === 'track' ? (T.isIndoorSeason(c) ? 'indoor season' : 'track season') : 'cross country'}</div>
    ${meetHtml}
    ${eventsCard(e)}
    ${bodyCard(e)}
    ${pf ? `<p class="kc-form ${pf.tone}">Race-day form after this week: <b>${sgn(pf.f)}</b> (${esc(pf.label)}). Fitness ${pct(pf.fit, 1.1)}, fatigue ${pct(pf.fat, 1.4)}.${pf.fat > 1.05 ? ' Heavy: trust drops when legs stay this tired.' : ''}</p>` : ''}
    ${raceWeek && !injured ? TR.warmupCard(c, (meetIsTrack(ev) ? T.venueCourse(ev.meet) : courseById(ev.meet.course))?.temp ?? 12) : ''}
    ${TR.planCard(c, wk, { raceWeek, champ: !!ev.meet?.champ, injured, collegeCoach: cp ? { why: `Follows ${prog.coach}'s plan at ${prog.name}: ${PHILOSOPHY[prog.phil].label}.` } : null }).replace("Coach's plan</button>", 'Auto plan</button>')}
    <p class="muted" id="k-risk" style="font-size:14px;margin:8px 0 0">${riskText(c, risk)}</p>
  </div>`;
}
const meetIsTrack = (ev) => !!ev.meet?.track;
function riskText(c, risk) {
  if (!risk) return 'Injured: the week is rehab.';
  const p = Math.round(risk.p * 1000) / 10;
  return `Injury risk this week: ${p < 0.5 ? 'very low' : `about ${p}%`}.${risk.up && risk.up.to >= 2 ? ` The ${esc(risk.up.name)} takes the most load${risk.up.why ? ` (${esc(risk.up.why)})` : ''}.` : ''}`;
}

function groupPanel(g) {
  return `<div class="panel"><div class="fc-h"><h3>Your runners</h3></div>${repBar(g)}
    <ul class="kc-group">${g.squad.map((e) => `<li class="${e.id === sel ? 'on' : ''}"><button data-sel="${e.id}"><span class="swatch" style="background:${e.c.team.colors[0]}"></span><span class="t"><b>${esc(fullName(e.c.ath))}</b><small>${esc(K.classLabel(e.c))} · ${esc(athStatus(e))}${pendingFor(e) ? ' · <em>needs a decision</em>' : ''}</small></span><span class="kc-tr" title="Trust">${Math.round(e.trust)}</span></button></li>`).join('')}</ul>
    ${g.squad.length < C.capacity(g) ? `<button class="btn dark" data-act="prospects" style="width:100%;margin-top:12px">Room for one more: see who wants you</button>` : ''}
  </div>`;
}

function schedPanel(e) {
  const c = e.c;
  const rows = c.sched.map((x, i) => ({ x, i })).filter(({ x }) => x.type === 'meet');
  return `<div class="panel"><h3>${c.part === 'track' ? (T.isIndoorSeason(c) ? 'Indoor schedule' : 'Track schedule') : 'Schedule'}</h3><ul class="sched">${rows.map(({ x, i }) => {
    const res = c.results[c.season + ':' + x.meet.key];
    const done = i < c.wi, now = i === c.wi && C.stage(c) === 'season';
    const sk = C.isSkipped(c, x);
    const rs = res ? (res.events?.length ? res.events.filter((r) => r.place).map((r) => `${ordinal(r.place)} ${esc(eventName(r.ev).replace(' m', ''))}`).join('<br>') || 'DNS' : res.place ? `${ordinal(res.place)} · ${fmtTime(res.time, 0)}` : 'DNS') : sk ? 'Skipped' : done && K.meetSkipped(c, x) ? 'DNQ' : '';
    const can = !done && (!x.meet.needs || sk);
    return `<li class="${now ? 'now' : done ? 'done' : ''}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(x.meet.track ? T.venueName(x.meet) : courseById(x.meet.course).name)}${x.meet.needs ? ' · qualifiers' : ''}</small></span><span class="rs">${rs}${can && !now ? ` <button class="btn small ghost kc-skip" data-skip="${i}">${sk ? 'Enter' : 'Skip'}</button>` : ''}</span></li>`;
  }).join('')}</ul></div>`;
}

function recordsPanel(e) {
  const c = e.c;
  const xc = Object.entries(c.prs).map(([k, v]) => { const [cid, d] = k.split(':'); return { name: courseById(cid)?.name || cid, d: +d, ...v }; }).sort((x, y) => x.d - y.d || x.time - y.time).slice(0, 6);
  const trk = T.records(c).filter((r) => r.pr);
  const races = e.races.slice(-6).reverse();
  if (!xc.length && !trk.length && !races.length) return '';
  return `<div class="panel"><h3>Records</h3>
    ${trk.length ? `<p style="margin:0 0 6px">${trk.map((r) => `${esc(eventName(r.ev))} <b class="num">${fmtTime(r.pr.time, 2)}</b>`).join(' · ')}</p>` : ''}
    ${xc.length ? `<p style="margin:0 0 6px">${xc.map((p) => `${esc(p.name)} ${esc(xcDist(p.d))} <b class="num">${fmtTime(p.time)}</b>`).join(' · ')}</p>` : ''}
    ${races.length ? `<span class="label" style="margin-top:10px">Recent races with you</span><ul class="sched">${races.map((r) => `<li><span class="wk">Y${r.y}</span><span class="t">${esc(r.meet)}<small>${r.plan ? `${esc(C.PLANS[r.plan].label)}${r.followed ? '' : ', not followed'}` : 'No plan'} · expected about ${ordinal(r.exp)}</small></span><span class="rs">${ordinal(r.place)} / ${r.of}</span></li>`).join('')}</ul>` : ''}
    ${c.trophies.length ? `<div class="chips" style="margin-top:10px">${c.trophies.slice(-6).map((t) => `<span class="trophy ${t.place === 2 ? 's' : t.place >= 3 ? 'b' : ''}"><i></i>${esc(t.label)}</span>`).join('')}</div>` : ''}
  </div>`;
}

function recruitPanel(e) {
  const c = e.c;
  if (c.tier !== 'hs' || c.year < 2) return '';
  const r = R.ensureRecruit(c);
  const offers = Object.keys(r.offers).length, watching = Object.values(r.interest).filter((v) => v >= 20).length;
  const latest = r.inbox.slice(0, 2);
  return `<div class="panel"><div class="fc-h"><h3>College coaches</h3><span class="stars" title="Recruit rating">${stars(R.recruitStars(R.recruitScore(c)))}</span></div>
    <p style="margin:0">${watching} watching · ${offers} offer${offers === 1 ? '' : 's'}. ${c.year >= 4 ? 'Signing day comes at the end of the year: they choose, with your advice.' : 'Big-meet results and fast times count.'}</p>
    ${latest.length ? `<div class="log" style="margin-top:8px">${latest.map((m) => `<p>${esc(m.title || '')}: ${esc(C.themify(c, m.text || ''))}</p>`).join('')}</div>` : ''}</div>`;
}

export function office(app, g, flash) {
  if (!g.squad.some((e) => e.id === sel)) sel = g.squad[0]?.id;
  const e = C.byId(g, sel);
  if (e && C.stage(e.c) === 'season') K.autoPlan(e.c);
  const act = C.active(g);
  const blocked = act.filter(pendingFor);
  const over = C.yearOver(g);
  const waiting = g.squad.filter((x) => ['winter', 'spring'].includes(C.stage(x.c)));
  const races = act.filter((x) => { const ev = K.current(x.c); return ev.type === 'meet' && !K.meetSkipped(x.c, ev); }).length;
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">Year ${g.year}</span><span style="opacity:.85">${esc(g.region)} · ${g.squad.length} runner${g.squad.length === 1 ? '' : 's'}</span></div>
      <h2>${esc(g.name)}</h2>
      <p class="lead">Reputation ${Math.round(g.rep)}. ${over ? 'Everyone is done for the year.' : act.length ? `${act.length} in season${races ? `, ${races} racing this week` : ''}.` : 'Nobody is in season right now.'}</p>
    </div></div>
    <div class="page"><div class="page-in hub">
      <div style="display:grid;gap:20px;align-content:start">
        ${flash ? `<div class="panel" id="flash" style="border-color:var(--ink)"><h3>${esc(flash.title)}</h3><div class="log">${flash.lines.map(lineHtml).join('')}</div></div>` : ''}
        ${g.squad.length > 1 ? `<div class="kc-tabs" role="tablist">${g.squad.map((x) => `<button role="tab" aria-selected="${x.id === sel}" class="${x.id === sel ? 'on' : ''}" data-sel="${x.id}"><b>${esc(shortName(x.c.ath))}</b><small>${esc(athStatus(x))}</small></button>`).join('')}</div>` : ''}
        ${e ? athCard(g, e) : ''}
        <div class="kc-run">
          ${blocked.length ? `<p class="selline out">${blocked.map((x) => `${esc(shortName(x.c.ath))}: ${pendingFor(x) === 'rehab' ? 'pick a rehab plan' : 'decide about the niggle'}`).join('. ')}. Then run the week.</p>` : ''}
          ${!over && !act.length && waiting.length ? `<p class="selline">${waiting.map((x) => esc(shortName(x.c.ath))).join(' and ')}: choose what comes next above.</p>` : ''}
          <div class="btn-row">${over ? '<button class="btn go" data-act="year" style="font-size:20px">End the year</button>'
      : `<button class="btn go" data-act="week" style="font-size:20px" ${act.length && !blocked.length ? '' : 'disabled'}>${races ? 'Run the week: race day' : 'Run the week'}</button>`}</div>
        </div>
        <div><h3 style="font-size:24px;margin-bottom:8px">Diary</h3><div class="log">${g.log.slice(0, 8).map((l) => `<p class="${l.kind}">${esc(l.text)} <span class="muted" style="font-size:13px">Y${l.y}</span></p>`).join('')}</div></div>
      </div>
      <div style="display:grid;gap:20px;align-content:start">
        ${groupPanel(g)}
        ${e && e.c.coachRest !== e.c.season ? schedPanel(e) : ''}
        ${e ? recruitPanel(e) : ''}
        ${e && C.stage(e.c) === 'season' ? TR.workoutPanel(e.c) : ''}
        ${e ? recordsPanel(e) : ''}
        ${g.alumni.length ? `<div class="panel"><h3>Former runners</h3><ul class="sched">${g.alumni.slice(-6).reverse().map((x) => `<li><span class="wk">${x.years}y</span><span class="t">${esc(x.name)}<small>${esc(x.why)}${x.best ? ` · best: ${esc(x.best)}` : ''}</small></span><span class="rs"></span></li>`).join('')}</ul></div>` : ''}
        <div class="btn-row"><button class="btn small ghost" data-act="quit">Stop coaching</button></div>
      </div>
    </div></div>`, 'coach-office');
  if (flash) $('#flash')?.scrollIntoView({ block: 'nearest' });
  const page = $('#scr-page');
  const c = e?.c;
  const rer = () => { save(g); office(app, g); };
  const ctx = c ? TR.careerCtx(c, { autoFn: () => K.autoPlan(c) }) : null;
  page.oninput = (ev) => {
    if (ev.target.id !== 'miles' || !c) return;
    c.plan.miles = +ev.target.value; c.plan.auto = false;
    const v = $('#mi-v'); if (v) v.textContent = c.plan.miles + ' mi';
    const r = $('#k-risk'); if (r) r.innerHTML = riskText(c, K.weekRisk(c));
  };
  page.onchange = (ev) => { if (!c) return; if (ev.target.id === 'miles') rer(); else if (TR.onChange(ctx, ev.target, { save: () => save(g) })) office(app, g); };
  page.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.sel) { sel = b.dataset.sel; return office(app, g); }
    if (ctx && TR.onClick(app, ctx, b, () => office(app, g), { save: () => save(g) })) return;
    if (b.dataset.niggle && c) { K.setNiggleMode(c, b.dataset.niggle); if (b.dataset.niggle !== 'train') e.trust = clamp(e.trust + 1, 0, 100); return rer(); }
    if (b.dataset.rehab && c) { K.setRehab(c, b.dataset.rehab); return rer(); }
    if (b.dataset.skip != null && e) { const i = +b.dataset.skip; C.setSkip(g, e.id, i, !C.isSkipped(c, c.sched[i])); return rer(); }
    if (b.dataset.ev && c) {
      const ev0 = +b.dataset.ev, cur = [...T.seasonEvents(c)], i = cur.indexOf(ev0);
      const next = i >= 0 ? (cur.length > 1 ? cur.filter((x) => x !== ev0) : cur) : cur.length < 2 ? [...cur, ev0] : [cur[0], ev0];
      T.setEvents(c, next); return rer();
    }
    if (b.dataset.season && e) {
      const k = b.dataset.season;
      if (k === 'indoor') C.startIndoor(g, e.id);
      else if (k === 'track') C.startTrack(g, e.id);
      else C.restYear(g, e.id);
      save(g);
      return office(app, g, k === 'rest' ? null : { title: k === 'indoor' ? 'The indoor season' : 'The track season', lines: [{ t: `${fullName(e.c.ath)}: ${T.seasonEvents(e.c).map(eventName).join(' and ')}. Change the events in their card.`, k: 'good' }] });
    }
    const act2 = b.dataset.act;
    if (act2 === 'prospects') return prospects(app, g);
    if (act2 === 'week') { C.startWeek(g); save(g); return route(app, g); }
    if (act2 === 'year') { C.endYear(g); save(g); return yearEnd(app, g); }
    if (act2 === 'quit') {
      const m = app.modal(`<h3>Stop coaching?</h3><p>This deletes your coaching save, and your runners go on without you. It cannot be undone.</p><div class="btn-row"><button class="btn go" data-x="yes">Delete</button><button class="btn" data-x="no">Keep coaching</button></div>`);
      m.onclick = (e2) => { const x = e2.target.closest('[data-x]')?.dataset.x; if (!x) return; app.closeModal(); if (x === 'yes') { C.deleteCoach(); app.home(); } };
    }
  };
}

// ---------------------------------------------------------------- race day
function raceDay(app, g, job) {
  const e = C.jobAthlete(g, job), c = e.c;
  const race = C.buildJob(g, job);
  const pv = C.fieldPreview(race);
  const meet = K.current(c).meet;
  let plan = { k: e.lastPlan && e.lastPlan !== 'follow' ? e.lastPlan : c.ath.tactic === 'front' ? 'front' : c.ath.tactic === 'kick' ? 'kick' : c.ath.tactic === 'even' ? 'even' : 'pack', who: null };
  const f = c.raceForm?.f ?? freshness(c.ath);
  const L = formLabel(f);
  const left = g.pending.jobs.filter((j) => !j.done).length;
  const render = () => app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><span class="tag">Race day</span><span style="opacity:.85">${esc(fullName(c.ath))} · ${esc(c.team.name)}</span></div>
      <h2>${esc(meet.name)}</h2>
      <p class="lead">${esc(race.course.name)} · ${race.course.track ? esc(eventName(race.ev ?? race.D)) : esc(xcDist(race.D))} · ${race.runners.length} starters${left > 1 ? ` · ${left - 1} more race${left > 2 ? 's' : ''} this week` : ''}</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:20px">
      <div class="grid2" style="align-items:start">
        <div style="display:grid;gap:16px">
          <div class="panel"><h3>${esc(shortName(c.ath))} today</h3>
            <p style="margin:0">On paper: about <b>${ordinal(pv.exp)}</b> of ${pv.of}. Form <b>${sgn(f)}</b> (${esc(L.label)}).</p>
            <p class="muted" style="margin:6px 0 0;font-size:14px">${esc(C.trustWord(e.trust))}: sticks to the plan about ${Math.round(C.planChance(e) * 100)}% of the time, and answers a call about ${Math.round(C.callChance(e) * 100)}% of the time. Left alone they run ${esc((TACTICS[c.ath.tactic]?.label || '').toLowerCase())}.</p></div>
          <div class="panel"><h3>The ones to watch</h3><ul class="sched">${pv.watch.map((w) => `<li><span class="wk">${w.rating}</span><span class="t">${esc(w.name)}<small>${esc(w.team)} · ${esc(TACTICS[w.tactic]?.label || '')}</small></span><span class="rs"><button class="btn small ${plan.k === 'follow' && plan.who === w.id ? 'dark' : 'ghost'}" data-follow="${esc(w.id)}">Follow</button></span></li>`).join('')}</ul></div>
        </div>
        <div style="display:grid;gap:12px">
          <span class="label" style="margin:0">The race plan</span>
          <div class="plan-grid kc-plans">${['even', 'pack', 'front', 'kick'].map((k) => `<button class="plan ${plan.k === k ? 'on' : ''}" data-plan="${k}"><b>${esc(C.PLANS[k].label)}</b><span>${esc(C.PLANS[k].tip)}</span></button>`).join('')}
            <button class="plan ${plan.k === 'follow' ? 'on' : ''}" data-plan="follow"><b>${plan.k === 'follow' && plan.who ? `Follow ${esc(pv.watch.find((w) => w.id === plan.who)?.name || '')}` : 'Follow a runner'}</b><span>${esc(C.PLANS.follow.tip)} Pick one from the list.</span></button></div>
          <p class="muted" style="font-size:14px;margin:0">In the race you can't steer. You can call out ${C.CALLS} times: push, or settle.</p>
          <div class="btn-row"><button class="btn go" data-go="watch" style="font-size:20px" ${plan.k === 'follow' && !plan.who ? 'disabled' : ''}>Watch the race</button><button class="btn" data-go="sim" ${plan.k === 'follow' && !plan.who ? 'disabled' : ''}>Simulate it</button></div>
        </div>
      </div>
    </div></div>`, 'coach-raceday');
  render();
  const page = $('#scr-page');
  page.oninput = page.onchange = null;
  page.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.plan) { plan = { k: b.dataset.plan, who: b.dataset.plan === 'follow' ? plan.who || pv.watch[0]?.id || null : null }; return render(); }
    if (b.dataset.follow) { plan = { k: 'follow', who: b.dataset.follow }; return render(); }
    if (b.dataset.go) {
      e.lastPlan = plan.k;
      const rc = C.prepRace(g, race, plan);
      const after = () => afterRace(app, g, race);
      const label = 'Continue';
      if (b.dataset.go === 'watch') {
        runRace(app, { race, mode: 'coach', coach: { id: 'me', left: () => rc.calls, call: (type) => C.callOrder(g, race, type), intro: `Watch ${shortName(c.ath)}: ${C.PLANS[plan.k].label.toLowerCase()}${plan.k === 'follow' && rc.plan.whoName ? ` (${rc.plan.whoName})` : ''}. You can call out ${C.CALLS} times. Push asks for more for 75 seconds; settle asks them to ease off and save it. They answer if they trust you.` }, onDone: after, continueLabel: label, onQuit: () => { race.simulateToEnd(0.25); after(); } });
      } else {
        race.simulateToEnd(0.25);
        showResults(app, race, { mode: 'coach', focusId: 'me', onContinue: after, continueLabel: label });
      }
    }
  };
}

function afterRace(app, g, race) {
  if (race.coachJob.done) return route(app, g);
  C.finishJob(g, race);
  save(g);
  const job = C.nextJob(g);
  return job ? raceDay(app, g, job) : finishWeek(app, g);
}

// ---------------------------------------------------------------- the week's report
function finishWeek(app, g) {
  const reports = C.endWeek(g);
  save(g);
  C.refreshProspects(g);
  report(app, g, reports || {});
}
function report(app, g, reports) {
  const cards = Object.entries(reports).map(([id, r]) => {
    const e = C.byId(g, id);
    const L = [];
    for (const w of r.workouts || []) L.push({ t: `${w.day} · ${w.line} ${w.feel || ''}`, k: w.tone === 'bad' ? 'bad' : '' });
    const gt = TR.gainText({ gains: r.gains, src: r.src });
    if (gt) L.push({ t: gt, k: 'good' });
    for (const t of r.events || []) L.push({ t: e ? C.themify(e.c, t) : t });
    for (const x of r.body || []) L.push({ t: e ? C.themify(e.c, x.t) : x.t, k: x.k });
    L.push(...r.lines);
    for (const t of r.news || []) L.push({ t: e ? C.themify(e.c, t) : t, k: /offered|committed|qualif/i.test(t) ? 'good' : '' });
    return `<div class="panel"><div class="fc-h"><h3>${esc(r.name)}</h3><span class="muted">Week ${r.week}${e ? ` · trust ${Math.round(e.trust)}` : ''}</span></div><div class="log">${L.map(lineHtml).join('') || '<p>A quiet week.</p>'}</div></div>`;
  });
  const over = C.yearOver(g);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Year ${g.year}</span><span style="opacity:.85">Reputation ${Math.round(g.rep)}</span></div><h2>The week</h2></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:18px;max-width:900px">
      ${cards.join('') || '<p>Nothing happened.</p>'}
      <div class="btn-row"><button class="btn go" data-x="on" style="font-size:20px">${over ? 'To the end of the year' : 'Back to the office'}</button></div>
    </div></div>`, 'coach-report');
  const page = $('#scr-page');
  page.oninput = page.onchange = null;
  page.onclick = (ev) => { if (ev.target.closest('[data-x]')) office(app, g); };
}

// ---------------------------------------------------------------- the end of the year
function yearEnd(app, g) {
  const ye = g.yearEnd || C.endYear(g);
  if (!ye) return office(app, g);
  save(g);
  const card = (d) => {
    const e = C.byId(g, d.id);
    if (!e && !d.done) return '';
    if (d.done) return `<div class="panel"><h3>${d.kind === 'college' ? 'Signing day' : 'After college'}</h3><div class="log">${(d.lines || []).map(lineHtml).join('')}</div></div>`;
    const c = e.c, nm = fullName(c.ath);
    if (d.kind === 'college') {
      const opts = C.collegeOptions(g, d.id), own = C.ownPick(g, d.id);
      return `<div class="panel"><h3>Signing day: ${esc(nm)}</h3><p>${esc(shortName(c.ath))} chooses, but asks what you think. They lean towards <b>${esc(programById(own.progId).name)}</b>. ${esc(C.trustWord(e.trust))}.</p>
        <div class="kc-offers">${[...opts.slice(0, 8), ...(opts.slice(0, 8).some((o) => o.progId === own.progId) ? [] : [own])].map((o) => { const p = programById(o.progId); return `<button class="plan" data-id="${esc(d.id)}" data-college="${esc(o.progId)}"><b>${esc(p.name)}${o.progId === own.progId ? ' · their pick' : ''}</b><span>${esc(o.walkOn ? 'Walk-on tryout' : scholLabel(o.schol))} · ${esc(PHILOSOPHY[p.phil].label)} · strength ${Math.round(o.prestige)}</span></button>`; }).join('')}</div>
        <p class="muted" style="font-size:14px;margin:8px 0 0">Tap the one you'd advise.</p></div>`;
    }
    const o = K.proOffer(c);
    return `<div class="panel"><h3>After college: ${esc(nm)}</h3><p>${o.sponsored ? 'A professional club has offered a contract.' : 'Nobody is offering a contract. They could keep running unsponsored, or stop here.'}</p>
      <div class="btn-row"><button class="btn go" data-id="${esc(d.id)}" data-pro="pro">${o.sponsored ? 'Tell them to sign' : 'Tell them to keep running'}</button>${o.sponsored ? '' : `<button class="btn" data-id="${esc(d.id)}" data-pro="retire">Tell them it is time to stop</button>`}</div></div>`;
  };
  const done = C.yearDecisionsDone(g);
  const year = ye.year;
  const rows = g.squad.map((e) => {
    const rs = e.races.filter((r) => r.y === year);
    const best = [...rs].sort((a, b) => a.place / a.of - b.place / b.of)[0];
    const plans = rs.filter((r) => r.plan), kept = plans.filter((r) => r.followed).length;
    return `<li><span class="wk">${Math.round(e.trust)}</span><span class="t">${esc(fullName(e.c.ath))}<small>${rs.length} race${rs.length === 1 ? '' : 's'}${best ? ` · best ${ordinal(best.place)} at the ${esc(best.meet)}` : ''}${plans.length ? ` · kept to ${kept} of ${plans.length} plans` : ''}</small></span><span class="rs">${ovr(e.c.ath.a)} OVR</span></li>`;
  }).join('');
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">End of year ${year}</span></div><h2>The year in review</h2><p class="lead">Reputation ${Math.round(g.rep)} · room for ${C.capacity(g)} athlete${C.capacity(g) > 1 ? 's' : ''}.</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:18px;max-width:900px">
      <div class="panel"><h3>The year</h3><div class="log">${ye.lines.map(lineHtml).join('')}</div>${rows ? `<span class="label" style="margin-top:12px">Your runners (trust on the left)</span><ul class="sched">${rows}</ul>` : ''}</div>
      ${ye.decisions.map(card).join('')}
      <div class="btn-row"><button class="btn go" data-x="next" style="font-size:20px" ${done ? '' : 'disabled'}>Start year ${year + 1}</button></div>
    </div></div>`, 'coach-year');
  const page = $('#scr-page');
  page.oninput = page.onchange = null;
  page.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.college) { C.decideCollege(g, b.dataset.id, b.dataset.college); save(g); return yearEnd(app, g); }
    if (b.dataset.pro) { C.decidePro(g, b.dataset.id, b.dataset.pro); save(g); return yearEnd(app, g); }
    if (b.dataset.x === 'next' && C.startYear(g)) {
      save(g);
      if (!g.squad.length || g.prospects.length) return prospects(app, g, { first: !g.squad.length });
      office(app, g, { title: `Year ${g.year}`, lines: [{ t: 'A new season. Set everyone\'s first week.', k: 'good' }] });
    }
  };
}
