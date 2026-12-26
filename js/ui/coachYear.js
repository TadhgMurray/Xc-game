// Coach mode, the week's other screens: race day (the plan, then watch or simulate), a relay,
// the week's report, and the end of the year (signing day, the transfer portal, contracts).

import { factsRow } from './facts.js';
import { esc, ordinal, stop } from '../util.js';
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
import { onPage, lineHtml, logHtml, plural, BIG, or, bandPage, panel } from './pageKit.js';
import { sgn } from './careerPanels.js';
import { results } from './results.js';
import { runOut } from './runOut.js';

export { sgn };

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {NonNullable<ReturnType<typeof C.loadCoach>>} Coach */
/** @typedef {import('../game/coach.js').RaceLog} Race */
/** @typedef {import('../game/coach.js').Member} Ath */
/** @typedef {{ k: string, who: string | null }} Plan */
/** @typedef {{ route: () => void, office: (flash?: Flash | null) => void, prospects: (first: boolean) => void }} Nav */
/** @typedef {NonNullable<ReturnType<typeof C.fieldPreview>>['watch'][number]} Rival */
/** @typedef {import('../game/coach.js').CoachRace} CoachRace */
/** @typedef {import('../game/coach.js').Report} Report */
/** @typedef {import('../game/coach.js').Decision} Decision */
/** @typedef {{ schol: import('../game/career.js').Schol, prestige: number, walkOn?: boolean }} Offer */

const TACT = /** @type {Record<string, { label: string } | undefined>} */ (TACTICS);
const PLANS = /** @type {Record<string, { label: string, tip: string }>} */ (C.PLANS);
const PHIL = /** @type {Record<string, { label: string }>} */ (PHILOSOPHY);
const prog = (/** @type {string} */ id) => { const p = programById(id); if (!p) throw new Error(`no program ${id}`); return p; };
/** @param {Coach} g */
export const save = (g) => C.saveCoach(g);

/** @param {App} app @param {Coach} g @param {Nav} nav */
export function nextRace(app, g, nav) { const job = C.nextJob(g); return job ? raceDay(app, g, job, nav) : finishWeek(app, g, nav); }

// ---------------------------------------------------------------- race day
/** @param {Ath} e */
function firstPlan(e) {
  if (e.lastPlan && e.lastPlan !== 'follow') return e.lastPlan;
  return ['front', 'kick', 'even'].includes(e.c.ath.tactic) ? e.c.ath.tactic : 'pack';
}
/** @param {Plan} plan @param {Rival[]} watch */
function plansHtml(plan, watch) {
  const fol = plan.k === 'follow', none = fol && !plan.who ? 'disabled' : '';
  const who = fol && plan.who ? `Follow ${esc(watch.find((w) => w.id === plan.who)?.name ?? '')}` : 'Follow a runner';
  return `<div class="plan-grid kc-plans">${['even', 'pack', 'front', 'kick'].map((k) => `<button class="plan ${plan.k === k ? 'on' : ''}" data-plan="${k}"><b>${esc(PLANS[k].label)}</b><span>${esc(PLANS[k].tip)}</span></button>`).join('')}
    <button class="plan ${fol ? 'on' : ''}" data-plan="follow"><b>${who}</b><span>${esc(PLANS.follow.tip)}</span></button></div>
    <div class="btn-row"><button class="btn go" data-go="watch" ${BIG} ${none}>Watch the race</button><button class="btn" data-go="sim" ${none}>Simulate it</button></div>`;
}
/** @param {App} app @param {Coach} g @param {import("../game/coach.js").Job} job @param {Nav} nav */
function raceDay(app, g, job, nav) {
  const e = C.jobAthlete(g, job), c = e.c, race = C.buildJob(g, job);
  if (race.relay) return relayDay(app, g, { job, race }, nav);
  const pv = C.fieldPreview(race);
  if (!pv) throw new Error('race day without the athlete');
  const meet = K.meetNow(c), f = c.raceForm?.f ?? freshness(c.ath), left = g.pending?.jobs.filter((j) => !j.done).length ?? 0;
  /** @type {Plan} */
  let plan = { k: firstPlan(e), who: null };
  /** @type {(import('./facts.js').Fact | false)[]} */
  const facts = [['Runner', `${fullName(c.ath)}, ${c.team.name}`], ['Course', race.course.name], ['Race', race.course.track ? eventName(race.ev ?? race.D) : xcDist(race.D)], ['Starters', race.runners.length], left > 1 && ['Still to race', `${left - 1} more this week`]];
  const watchRow = (/** @type {Rival} */ w) => `<li><span class="wk">${w.rating}</span><span class="t">${esc(w.name)}<small>${esc(w.team)}, ${esc(TACT[w.tactic]?.label ?? '')}</small></span><span class="rs"><button class="btn small ${plan.k === 'follow' && plan.who === w.id ? 'dark' : 'ghost'}" data-follow="${esc(w.id)}">Follow</button></span></li>`;
  const render = () => bandPage(app, {
    crumbs: '<span class="tag">Race day</span>', title: esc(meet.name), head: factsRow(facts), style: 'display:grid;gap:20px', screen: 'coach-raceday',
    body: `<div class="grid2" style="align-items:start"><div style="display:grid;gap:16px">
      ${panel(`${esc(shortName(c.ath))} today`, `<p style="margin:0">On paper they're about <b>${ordinal(pv.exp)}</b> of ${pv.of}. Form <b>${sgn(f)}</b> (${esc(formLabel(f).label)}).</p><p class="muted" style="margin:6px 0 0;font-size:14px">${esc(C.trustWord(e.trust))}. They follow the plan ${Math.round(C.planChance(e) * 100)}% of the time and answer ${Math.round(C.callChance(e) * 100)}% of calls.</p>`)}
      ${panel('Watch for', `<ul class="sched">${pv.watch.map(watchRow).join('')}</ul>`)}</div>
      <div style="display:grid;gap:12px"><span class="label" style="margin:0">The race plan</span>${plansHtml(plan, pv.watch)}</div></div>`,
  });
  render();
  onPage({ click: (b) => {
    if (b.dataset.plan) { plan = { k: b.dataset.plan, who: b.dataset.plan === 'follow' ? plan.who ?? pv.watch.at(0)?.id ?? null : null }; return render(); }
    if (b.dataset.follow) { plan = { k: 'follow', who: b.dataset.follow }; return render(); }
    if (b.dataset.go) go(app, g, { race, e, plan, watch: b.dataset.go === 'watch' }, nav);
  } });
}
/** @param {App} app @param {Coach} g @param {{ race: CoachRace, e: Ath, plan: Plan, watch: boolean }} o @param {Nav} nav */
function go(app, g, { race, e, plan, watch }, nav) {
  e.lastPlan = plan.k;
  const rc = C.prepRace(g, race, plan), after = () => afterRace(app, g, race, nav);
  if (!watch) { void runOut(app, race).then(() => { settleRace(g, race); results(app, race, { mode: 'coach', focusId: 'me', onContinue: after, continueLabel: 'Continue' }); }); return; }
  if (!rc) throw new Error('nobody to coach in this race');
  const who = plan.k === 'follow' && rc.plan.whoName ? ` ${rc.plan.whoName}` : '';
  const coach = { id: 'me', left: () => rc.calls, call: (/** @type {'push' | 'settle'} */ type) => C.callOrder(g, race, type), intro: `${shortName(e.c.ath)}, ${PLANS[plan.k].label.toLowerCase()}${who}. ${C.CALLS} calls.` };
  runRace(app, { race, mode: 'coach', coach, onEnd: () => settleRace(g, race), onDone: after, continueLabel: 'Continue', onQuit: () => { void runOut(app, race).then(after); } });
}
/** @param {App} app @param {Coach} g @param {{ job: import('../game/coach.js').Job, race: CoachRace }} o @param {Nav} nav */
function relayDay(app, g, { job, race }, nav) {
  const c = C.jobAthlete(g, job).c, meet = K.meetNow(c), pick = T.meetInProgress(c, meet)?.relay, after = () => afterRace(app, g, race, nav);
  bandPage(app, {
    crumbs: '<span class="tag">Race day</span>', title: esc(meet.name),
    head: factsRow([['Runner', `${fullName(c.ath)}, ${c.team.name}`], ['Race', CR.relayName(String(job.ev))], ['Teams', race.runners.length]]),
    style: 'display:grid;gap:20px;max-width:900px', screen: 'coach-raceday',
    body: `${panel('The relay', `<p style="margin:0">${esc(shortName(c.ath))} runs ${esc(or(C.themify(c, CR.relayLine(pick)), 'a leg'))} for ${esc(stop(c.team.name))} The school's coach picked the four and the order, so there is no race plan to give.</p>`)}
      <div class="btn-row"><button class="btn go" data-go="watch" ${BIG}>Watch the relay</button><button class="btn" data-go="sim">Simulate it</button></div>`,
  });
  onPage({ sel: '[data-go]', click: (b) => {
    if (b.dataset.go === 'watch') runRace(app, { race, onEnd: () => settleRace(g, race), onDone: after, continueLabel: 'Continue', onQuit: () => { void runOut(app, race).then(after); } });
    else void runOut(app, race).then(() => { settleRace(g, race); results(app, race, { onContinue: after, continueLabel: 'Continue' }); });
  } });
}
/** @param {App} app @param {Coach} g @param {CoachRace} race @param {Nav} nav */
function afterRace(app, g, race, nav) {
  if (race.coachJob.done && !settled.has(race)) return nav.route();
  settleRace(g, race); nextRace(app, g, nav);
}
/** races whose job has been finished and saved here, as soon as they were over @type {WeakSet<object>} */
const settled = new WeakSet();
/** @param {Coach} g @param {CoachRace} race */
function settleRace(g, race) {
  if (race.coachJob.done || settled.has(race)) return;
  C.finishJob(g, race); save(g); settled.add(race);
}

// ---------------------------------------------------------------- the week's report
/** @param {App} app @param {Coach} g @param {Nav} nav */
function finishWeek(app, g, nav) {
  const reports = C.endWeek(g) ?? {}; save(g); C.refreshProspects(g);
  const cards = Object.entries(reports).map(([id, r]) => {
    const e = C.byId(g, id), th = (/** @type {string} */ t) => (e ? C.themify(e.c, t) : t);
    /** @type {Line[]} */
    const L = (r.workouts ?? []).map((w) => ({ t: `${w.day}, ${w.line} ${w.feel ?? ''}`, k: w.tone === 'bad' ? 'bad' : '' }));
    const gt = TR.gainText({ gains: r.gains, src: r.src });
    if (gt) L.push({ t: gt, k: 'good' });
    for (const t of r.events ?? []) L.push({ t: th(t) });
    for (const x of r.body ?? []) L.push({ t: th(x.t), k: x.k });
    L.push(...r.lines);
    for (const t of r.news ?? []) L.push({ t: th(t), k: /offered|committed|qualif/i.test(t) ? 'good' : '' });
    return panel('', `<div class="fc-h"><h3>${esc(r.name)}</h3><span class="muted">Week ${r.week}${e ? `, trust ${Math.round(e.trust)}` : ''}</span></div><div class="log">${L.map(lineHtml).join('') || '<p>A quiet week.</p>'}</div>`);
  });
  bandPage(app, {
    crumbs: `<span class="tag">Year ${g.year}</span><span style="opacity:.85">Reputation ${Math.round(g.rep)}</span>`, title: 'The week',
    style: 'display:grid;gap:18px;max-width:900px', screen: 'coach-report',
    body: `${cards.join('') || '<p>Nothing happened.</p>'}<div class="btn-row"><button class="btn go" data-x="on" ${BIG}>${C.yearOver(g) ? 'To the end of the year' : 'Back to the office'}</button></div>`,
  });
  onPage({ sel: '[data-x]', click: () => nav.office() });
}

// ---------------------------------------------------------------- the end of the year
const offerBtn = (/** @type {string} */ id, /** @type {string} */ attr, /** @type {string} */ pid, /** @type {string} */ name, /** @type {string} */ sub) => `<button class="plan" data-id="${esc(id)}" data-${attr}="${esc(pid)}"><b>${name}</b><span>${sub}</span></button>`;
const offerSub = (/** @type {Offer} */ o, /** @type {string} */ phil) => `${esc(o.walkOn ? 'Walk-on tryout' : scholLabel(o.schol))}, ${esc(PHIL[phil].label)}, strength ${Math.round(o.prestige)}`;
/** @type {Record<string, string>} */
const DONE_TITLE = { college: 'Signing day', portal: 'Transfer portal' };
/** @param {Coach} g @param {Decision} d */
function decisionCard(g, d) {
  const e = C.byId(g, d.id);
  if (d.done) return panel(DONE_TITLE[d.kind] ?? 'After college', logHtml(d.lines ?? []));
  if (!e) return '';
  const c = e.c;
  if (d.kind === 'college') {
    const opts = C.collegeOptions(g, d.id), own = C.ownPick(g, d.id), top = opts.slice(0, 8);
    if (!own) throw new Error('signing day with no college to choose');
    const list = top.some((o) => o.progId === own.progId) ? top : [...top, own];
    return panel(`Signing day: ${esc(fullName(c.ath))}`, `<p>Leaning to <b>${esc(prog(own.progId).name)}</b>.</p><div class="kc-offers">${list.map((o) => { const p = prog(o.progId); return offerBtn(d.id, 'college', o.progId, `${esc(p.name)}${o.progId === own.progId ? ', their pick' : ''}`, offerSub(o, p.phil)); }).join('')}</div>`);
  }
  if (d.kind === 'portal') {
    const opts = C.portalOptions(g, d.id), own = C.ownPortalPick(g, d.id), stay = own === 'stay';
    return panel(`Transfer portal: ${esc(fullName(c.ath))}`, `<p>${esc(shortName(c.ath))} is thinking of leaving ${esc(c.team.name)}.${opts.length ? '' : ' No other school has made an offer yet.'} Leaning to ${stay ? 'staying' : `<b>${esc(prog(own).name)}</b>`}.</p><div class="kc-offers">${offerBtn(d.id, 'portal', 'stay', `Stay at ${esc(c.team.name)}${stay ? ', their pick' : ''}`, esc(scholLabel(or(c.portal?.back, c.schol))))}${opts.map((o) => { const p = prog(o.pid); return offerBtn(d.id, 'portal', o.pid, `${esc(p.name)}${o.pid === own ? ', their pick' : ''}`, offerSub({ ...o, walkOn: false }, p.phil)); }).join('')}</div>`);
  }
  const o = K.proOffer(c);
  return panel(`After college: ${esc(fullName(c.ath))}`, `<p>${o.sponsored ? 'A pro contract offer.' : 'No contract offer.'}</p><div class="btn-row"><button class="btn go" data-id="${esc(d.id)}" data-pro="pro">${o.sponsored ? 'Sign' : 'Keep running'}</button>${o.sponsored ? '' : `<button class="btn" data-id="${esc(d.id)}" data-pro="retire">Retire</button>`}</div>`);
}
/** @type {Record<string, (g: Coach, id: string, v: string) => void>} */
const DECIDE = { college: C.decideCollege, pro: C.decidePro, portal: C.decidePortal };
/** @param {App} app @param {Coach} g @param {Nav} nav */
export function yearEnd(app, g, nav) {
  const ye = g.yearEnd ?? C.endYear(g);
  if (!ye) return nav.office();
  save(g);
  const year = ye.year;
  const rows = g.squad.map((/** @type {Ath} */ e) => {
    const rs = e.races.filter((r) => r.y === year), best = [...rs].sort((a, b) => a.place / a.of - b.place / b.of).at(0);
    const plans = rs.filter((r) => r.plan), kept = plans.filter((r) => r.followed).length;
    return `<li><span class="wk">${Math.round(e.trust)}</span><span class="t">${esc(fullName(e.c.ath))}<small>${plural(rs.length, 'race')}${best ? `, best ${ordinal(best.place)} at the ${esc(best.meet)}` : ''}${plans.length ? `, kept to ${kept} of ${plans.length} plans` : ''}</small></span><span class="rs">${ovr(e.c.ath.a)} OVR</span></li>`;
  }).join('');
  bandPage(app, {
    crumbs: `<span class="tag">End of year ${year}</span>`, title: 'The year', head: `<p class="lead">Reputation ${Math.round(g.rep)}.</p>`,
    style: 'display:grid;gap:18px;max-width:900px', screen: 'coach-year',
    body: `${panel('The year', `${logHtml(ye.lines)}${rows ? `<span class="label" style="margin-top:12px">Your runners</span><ul class="sched">${rows}</ul>` : ''}`)}${ye.decisions.map((d) => decisionCard(g, d)).join('')}<div class="btn-row"><button class="btn go" data-x="next" ${BIG} ${C.yearDecisionsDone(g) ? '' : 'disabled'}>Start year ${year + 1}</button></div>`,
  });
  onPage({ click: (b) => {
    const k = Object.keys(DECIDE).find((x) => b.dataset[x]);
    if (k) { DECIDE[k](g, b.dataset.id ?? '', b.dataset[k] ?? ''); save(g); return yearEnd(app, g, nav); }
    if (b.dataset.x !== 'next' || !C.startYear(g)) return;
    save(g);
    if (!g.squad.length || g.prospects.length) return nav.prospects(!g.squad.length);
    nav.office({ title: `Year ${g.year}`, lines: [{ t: "A new season starts. Set everyone's first week of training.", k: 'good' }] });
  } });
}
