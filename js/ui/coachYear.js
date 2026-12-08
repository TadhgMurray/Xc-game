// Coach mode, the week's other screens: race day (the plan, then watch or simulate), a relay,
// the week's report, and the end of the year (signing day, the transfer portal, contracts).

import { factsRow } from './facts.js';
import { esc, ordinal } from '../util.js';
import { TACTICS, ovr, fullName, shortName } from '../sim/athlete.js';
import { eventName, xcDist } from '../data/courses.js';
import { freshness, formLabel } from '../game/training.js';
import * as K from '../game/career.js';
import * as T from '../game/track.js';
import * as C from '../game/coach.js';
import { programById, PHILOSOPHY, scholLabel } from '../game/programs.js';
import { runRace } from './raceScreen.js';
import * as TR from './training.js';
import * as CR from '../game/careerRelay.js';
import { onPage, lineHtml, logHtml, plural, BIG, or } from './pageKit.js';
import { results } from './results.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {NonNullable<ReturnType<typeof C.loadCoach>>} Coach the coach's save */
/** @typedef {import('../game/coach.js').RaceLog} Race */
/** @typedef {import('../game/coach.js').Member} Ath one of the coach's athletes */
/** @typedef {{ k: string, who: string | null }} Plan a race plan: its kind, and who to follow */
/**
 * Where these screens go back to, in coach.js.
 * @typedef {{ route: () => void, office: (flash?: Flash | null) => void, prospects: (first: boolean) => void }} Nav
 */

/** @type {Record<string, { label: string } | undefined>} */
const TACT = TACTICS;
/** @type {Record<string, { label: string, tip: string }>} */
const PLANS = C.PLANS;
/** @type {Record<string, { label: string }>} */
const PHIL = PHILOSOPHY;
/** @param {string} id */
const prog = (id) => { const p = programById(id); if (!p) throw new Error(`no programme ${id}`); return p; };
/** @param {Coach} g */
export const save = (g) => C.saveCoach(g);
/** a form or speed change, signed @param {number} f */
export const sgn = (f) => {
  let s = '−';
  if (Math.abs(f) < 0.0005) s = '±';
  else if (f > 0) s = '+';
  return s + Math.abs(f * 100).toFixed(1) + '%';
};

/** the week is running: the next race, or the report @param {App} app @param {Coach} g @param {Nav} nav */
export function nextRace(app, g, nav) {
  const job = C.nextJob(g);
  return job ? raceDay(app, g, job, nav) : finishWeek(app, g, nav);
}

// ---------------------------------------------------------------- race day
/** @typedef {NonNullable<ReturnType<typeof C.fieldPreview>>['watch'][number]} Rival */
/** @param {Ath} e */
function firstPlan(e) {
  if (e.lastPlan && e.lastPlan !== 'follow') return e.lastPlan;
  const t = e.c.ath.tactic;
  return ['front', 'kick', 'even'].includes(t) ? t : 'pack';
}
/** @param {Plan} plan @param {Rival[]} watch */
function plansHtml(plan, watch) {
  const fol = plan.k === 'follow', none = fol && !plan.who ? 'disabled' : '';
  const who = fol && plan.who ? `Follow ${esc(watch.find((w) => w.id === plan.who)?.name ?? '')}` : 'Follow a runner';
  return `<div class="plan-grid kc-plans">${['even', 'pack', 'front', 'kick'].map((k) => `<button class="plan ${plan.k === k ? 'on' : ''}" \
data-plan="${k}"><b>${esc(PLANS[k].label)}</b><span>${esc(PLANS[k].tip)}</span></button>`).join('')}
            <button class="plan ${fol ? 'on' : ''}" data-plan="follow"><b>${who}</b><span>${esc(PLANS.follow.tip)}</span></button></div>
          <div class="btn-row"><button class="btn go" data-go="watch" ${BIG} ${none}>Watch the race</button>\
<button class="btn" data-go="sim" ${none}>Simulate it</button></div>`;
}
/** @typedef {import('../game/coach.js').CoachRace} CoachRace */
/** @param {App} app @param {Coach} g @param {import("../game/coach.js").Job} job @param {Nav} nav */
function raceDay(app, g, job, nav) {
  const e = C.jobAthlete(g, job);
  const c = e.c;
  const race = C.buildJob(g, job);
  if (race.relay) return relayDay(app, g, { job, race }, nav);
  const pv = C.fieldPreview(race); // null only when they aren't in it
  if (!pv) throw new Error('race day without the athlete');
  const meet = K.meetNow(c);
  /** @type {Plan} */
  let plan = { k: firstPlan(e), who: null };
  const f = c.raceForm?.f ?? freshness(c.ath);
  const left = g.pending?.jobs.filter((j) => !j.done).length ?? 0;
  /** @type {(import('./facts.js').Fact | false)[]} */
  const facts = [['Runner', `${fullName(c.ath)}, ${c.team.name}`], ['Course', race.course.name],
    ['Race', race.course.track ? eventName(race.ev ?? race.D) : xcDist(race.D)], ['Starters', race.runners.length],
    left > 1 && ['Still to race', `${left - 1} more this week`]];
  const watchRow = (/** @type {Rival} */ w) => `<li><span class="wk">${w.rating}</span><span class="t">${esc(w.name)}<small>${esc(w.team)}, \
${esc(TACT[w.tactic]?.label ?? '')}</small></span><span class="rs"><button class="btn small ${plan.k === 'follow' && plan.who === w.id ? 'dark' : 'ghost'}" \
data-follow="${esc(w.id)}">Follow</button></span></li>`;
  const render = () => app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><span class="tag">Race day</span></div>
      <h2>${esc(meet.name)}</h2>
      ${factsRow(facts)}
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:20px">
      <div class="grid2" style="align-items:start">
        <div style="display:grid;gap:16px">
          <div class="panel"><h3>${esc(shortName(c.ath))} today</h3>
            <p style="margin:0">On paper they're about <b>${ordinal(pv.exp)}</b> of ${pv.of}. Form <b>${sgn(f)}</b> (${esc(formLabel(f).label)}).</p>
            <p class="muted" style="margin:6px 0 0;font-size:14px">${esc(C.trustWord(e.trust))}. They follow the plan \
${Math.round(C.planChance(e) * 100)}% of the time and answer ${Math.round(C.callChance(e) * 100)}% of calls.</p></div>
          <div class="panel"><h3>Watch for</h3><ul class="sched">${pv.watch.map(watchRow).join('')}</ul></div>
        </div>
        <div style="display:grid;gap:12px">
          <span class="label" style="margin:0">The race plan</span>
          ${plansHtml(plan, pv.watch)}
        </div>
      </div>
    </div></div>`, 'coach-raceday');
  render();
  onPage({ click: (b) => {
    if (b.dataset.plan) {
      plan = { k: b.dataset.plan, who: b.dataset.plan === 'follow' ? plan.who ?? pv.watch.at(0)?.id ?? null : null };
      return render();
    }
    if (b.dataset.follow) { plan = { k: 'follow', who: b.dataset.follow }; return render(); }
    if (b.dataset.go) go(app, g, { race, e, plan, watch: b.dataset.go === 'watch' }, nav);
  } });
}
/**
 * start the race: watched with two calls, or simulated
 * @param {App} app @param {Coach} g @param {{ race: CoachRace, e: Ath, plan: Plan, watch: boolean }} o @param {Nav} nav
 */
function go(app, g, { race, e, plan, watch }, nav) {
  e.lastPlan = plan.k;
  const rc = C.prepRace(g, race, plan);
  const after = () => afterRace(app, g, race, nav);
  const label = 'Continue';
  if (!watch) {
    race.simulateToEnd(0.25);
    return results(app, race, { mode: 'coach', focusId: 'me', onContinue: after, continueLabel: label });
  }
  if (!rc) throw new Error('nobody to coach in this race');
  const who = plan.k === 'follow' && rc.plan.whoName ? ` ${rc.plan.whoName}` : '';
  const coach = { id: 'me', left: () => rc.calls, call: (/** @type {'push' | 'settle'} */ type) => C.callOrder(g, race, type),
    intro: `${shortName(e.c.ath)}, ${PLANS[plan.k].label.toLowerCase()}${who}. ${C.CALLS} calls.` };
  runRace(app, { race, mode: 'coach', coach, onDone: after, continueLabel: label, onQuit: () => { race.simulateToEnd(0.25); after(); } });
}

/**
 * A relay: the school's coach picked the four and the order; the athlete runs their leg.
 * @param {App} app @param {Coach} g @param {{ job: import('../game/coach.js').Job, race: CoachRace }} o @param {Nav} nav
 */
function relayDay(app, g, { job, race }, nav) {
  const e = C.jobAthlete(g, job);
  const c = e.c, meet = K.meetNow(c);
  const pick = T.meetInProgress(c, meet)?.relay;
  const after = () => afterRace(app, g, race, nav);
  const ev = String(job.ev); // a relay's job is its key
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Race day</span></div><h2>${esc(meet.name)}</h2>
      ${factsRow([['Runner', `${fullName(c.ath)}, ${c.team.name}`], ['Race', CR.relayName(ev)], ['Teams', race.runners.length]])}</div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:20px;max-width:900px">
      <div class="panel"><h3>The relay</h3><p style="margin:0">${esc(shortName(c.ath))} runs ${esc(or(C.themify(c, CR.relayLine(pick)), 'a leg'))} \
for ${esc(c.team.name)}. The school's coach picked the four and the order, so there is no race plan to give.</p></div>
      <div class="btn-row"><button class="btn go" data-go="watch" ${BIG}>Watch the relay</button><button class="btn" data-go="sim">Simulate it</button></div>
    </div></div>`, 'coach-raceday');
  onPage({ sel: '[data-go]', click: (b) => {
    if (b.dataset.go === 'watch') {
      runRace(app, { race, onDone: after, continueLabel: 'Continue', onQuit: () => { race.simulateToEnd(0.25); after(); } });
    } else {
      race.simulateToEnd(0.25);
      results(app, race, { onContinue: after, continueLabel: 'Continue' });
    }
  } });
}

/** @param {App} app @param {Coach} g @param {CoachRace} race @param {Nav} nav */
function afterRace(app, g, race, nav) {
  if (race.coachJob.done) return nav.route();
  C.finishJob(g, race);
  save(g);
  nextRace(app, g, nav);
}

// ---------------------------------------------------------------- the week's report
/** @param {App} app @param {Coach} g @param {Nav} nav */
function finishWeek(app, g, nav) {
  const reports = C.endWeek(g);
  save(g);
  C.refreshProspects(g);
  report(app, g, reports ?? {}, nav);
}
/** @typedef {import('../game/coach.js').Report} Report */
/** @param {Coach} g @param {[string, Report]} entry */
function reportCard(g, [id, r]) {
  /** @type {Ath | null} */
  const e = C.byId(g, id);
  /** @param {string} t */
  const th = (t) => (e ? C.themify(e.c, t) : t);
  /** @type {Line[]} */
  const L = (r.workouts ?? []).map((w) => ({ t: `${w.day}, ${w.line} ${w.feel ?? ''}`, k: w.tone === 'bad' ? 'bad' : '' }));
  const gt = TR.gainText({ gains: r.gains, src: r.src });
  if (gt) L.push({ t: gt, k: 'good' });
  for (const t of r.events ?? []) L.push({ t: th(t) });
  for (const x of r.body ?? []) L.push({ t: th(x.t), k: x.k });
  L.push(...r.lines);
  for (const t of r.news ?? []) L.push({ t: th(t), k: /offered|committed|qualif/i.test(t) ? 'good' : '' });
  return `<div class="panel"><div class="fc-h"><h3>${esc(r.name)}</h3><span class="muted">Week ${r.week}${e ? `, trust ${Math.round(e.trust)}` : ''}</span>\
</div><div class="log">${L.map(lineHtml).join('') || '<p>A quiet week.</p>'}</div></div>`;
}
/** @param {App} app @param {Coach} g @param {Record<string, Report>} reports @param {Nav} nav */
function report(app, g, reports, nav) {
  const cards = Object.entries(reports).map((x) => reportCard(g, x));
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Year ${g.year}</span><span style="opacity:.85">\
Reputation ${Math.round(g.rep)}</span></div><h2>The week</h2></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:18px;max-width:900px">
      ${cards.join('') || '<p>Nothing happened.</p>'}
      <div class="btn-row"><button class="btn go" data-x="on" ${BIG}>${C.yearOver(g) ? 'To the end of the year' : 'Back to the office'}</button></div>
    </div></div>`, 'coach-report');
  onPage({ sel: '[data-x]', click: () => nav.office() });
}

// ---------------------------------------------------------------- the end of the year
/** @typedef {import('../game/coach.js').Decision} Decision */
/** @typedef {{ schol: import('../game/career.js').Schol, prestige: number, walkOn?: boolean }} Offer */
/** @param {string} id @param {string} attr @param {string} pid @param {string} name @param {string} sub */
const offerBtn = (id, attr, pid, name, sub) => `<button class="plan" data-id="${esc(id)}" data-${attr}="${esc(pid)}"><b>${name}</b>\
<span>${sub}</span></button>`;
/** @param {Offer} o @param {string} phil */
const offerSub = (o, phil) => `${esc(o.walkOn ? 'Walk-on tryout' : scholLabel(o.schol))}, ${esc(PHIL[phil].label)}, strength ${Math.round(o.prestige)}`;
/** @param {Coach} g @param {Decision} d @param {string} nm */
function collegeCard(g, d, nm) {
  const opts = C.collegeOptions(g, d.id);
  const own = C.ownPick(g, d.id), top = opts.slice(0, 8);
  if (!own) throw new Error('signing day with no college to choose');
  const list = top.some((o) => o.progId === own.progId) ? top : [...top, own];
  return `<div class="panel"><h3>Signing day: ${esc(nm)}</h3><p>Leaning to <b>${esc(prog(own.progId).name)}</b>.</p>
        <div class="kc-offers">${list.map((o) => {
    const p = prog(o.progId);
    return offerBtn(d.id, 'college', o.progId, `${esc(p.name)}${o.progId === own.progId ? ', their pick' : ''}`, offerSub(o, p.phil));
  }).join('')}</div>
        </div>`;
}
/** @param {Coach} g @param {Decision} d @param {Career} c */
function portalCard(g, d, c) {
  const opts = C.portalOptions(g, d.id);
  const own = C.ownPortalPick(g, d.id);
  const stay = own === 'stay';
  const lean = stay ? 'staying' : `<b>${esc(prog(own).name)}</b>`;
  return `<div class="panel"><h3>Transfer portal: ${esc(fullName(c.ath))}</h3><p>${esc(shortName(c.ath))} is thinking of leaving \
${esc(c.team.name)}.${opts.length ? '' : ' No other school has made an offer yet.'} Leaning to ${lean}.</p>
        <div class="kc-offers">${offerBtn(d.id, 'portal', 'stay', `Stay at ${esc(c.team.name)}${stay ? ', their pick' : ''}`,
    esc(scholLabel(or(c.portal?.back, c.schol))))}${opts.map((o) => {
    const p = prog(o.pid);
    return offerBtn(d.id, 'portal', o.pid, `${esc(p.name)}${o.pid === own ? ', their pick' : ''}`, offerSub({ ...o, walkOn: false }, p.phil));
  }).join('')}</div></div>`;
}
/** @param {Decision} d @param {Career} c */
function proCard(d, c) {
  const o = K.proOffer(c);
  return `<div class="panel"><h3>After college: ${esc(fullName(c.ath))}</h3><p>${o.sponsored ? 'A pro contract offer.' : 'No contract offer.'}</p>
      <div class="btn-row"><button class="btn go" data-id="${esc(d.id)}" data-pro="pro">${o.sponsored ? 'Sign' : 'Keep running'}</button>\
${o.sponsored ? '' : `<button class="btn" data-id="${esc(d.id)}" data-pro="retire">Retire</button>`}</div></div>`;
}
/** @type {Record<string, string>} */
const DONE_TITLE = { college: 'Signing day', portal: 'Transfer portal' };
/** a decision at the end of the year: college, the portal or the pros @param {Coach} g @param {Decision} d */
function decisionCard(g, d) {
  /** @type {Ath | null} */
  const e = C.byId(g, d.id);
  if (d.done) return `<div class="panel"><h3>${DONE_TITLE[d.kind] ?? 'After college'}</h3>${logHtml(d.lines ?? [])}</div>`;
  if (!e) return '';
  if (d.kind === 'college') return collegeCard(g, d, fullName(e.c.ath));
  return d.kind === 'portal' ? portalCard(g, d, e.c) : proCard(d, e.c);
}
/** @param {Ath} e @param {number} year */
function yearRow(e, year) {
  const rs = e.races.filter((r) => r.y === year);
  const best = [...rs].sort((a, b) => a.place / a.of - b.place / b.of).at(0);
  const plans = rs.filter((r) => r.plan), kept = plans.filter((r) => r.followed).length;
  return `<li><span class="wk">${Math.round(e.trust)}</span><span class="t">${esc(fullName(e.c.ath))}<small>${plural(rs.length, 'race')}\
${best ? `, best ${ordinal(best.place)} at the ${esc(best.meet)}` : ''}${plans.length ? `, kept to ${kept} of ${plans.length} plans` : ''}</small></span>\
<span class="rs">${ovr(e.c.ath.a)} OVR</span></li>`;
}
/** @type {Record<string, (g: Coach, id: string, v: string) => void>} */
const DECIDE = { college: C.decideCollege, pro: C.decidePro, portal: C.decidePortal };
/** the end of the year: how it went, and the decisions it needs @param {App} app @param {Coach} g @param {Nav} nav */
export function yearEnd(app, g, nav) {
  /** @type {{ year: number, lines: Line[], decisions: Decision[] } | null} */
  const ye = g.yearEnd ?? C.endYear(g);
  if (!ye) return nav.office();
  save(g);
  const year = ye.year;
  const rows = g.squad.map((/** @type {Ath} */ e) => yearRow(e, year)).join('');
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">End of year ${year}</span></div><h2>The year</h2>\
<p class="lead">Reputation ${Math.round(g.rep)}.</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:18px;max-width:900px">
      <div class="panel"><h3>The year</h3>${logHtml(ye.lines)}${rows ? `<span class="label" style="margin-top:12px">Your runners</span><ul class="sched">${rows}</ul>` : ''}</div>
      ${ye.decisions.map((d) => decisionCard(g, d)).join('')}
      <div class="btn-row"><button class="btn go" data-x="next" ${BIG} ${C.yearDecisionsDone(g) ? '' : 'disabled'}>Start year ${year + 1}</button></div>
    </div></div>`, 'coach-year');
  onPage({ click: (b) => {
    const k = Object.keys(DECIDE).find((x) => b.dataset[x]);
    if (k) {
      DECIDE[k](g, b.dataset.id ?? '', b.dataset[k] ?? '');
      save(g);
      return yearEnd(app, g, nav);
    }
    if (b.dataset.x !== 'next' || !C.startYear(g)) return;
    save(g);
    if (!g.squad.length || g.prospects.length) return nav.prospects(!g.squad.length);
    nav.office({ title: `Year ${g.year}`, lines: [{ t: 'A new season starts. Set everyone\'s first week of training.', k: 'good' }] });
  } });
}
