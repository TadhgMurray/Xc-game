// Team manager screens: setup, the programme hub (week, roster, schedule, poll,
// history), meet days, season review and recruiting.

import { factsRow } from './facts.js';
import { esc, fmtTime, ordinal } from '../util.js';
import { ATTRS, TACTICS } from '../sim/athlete.js';
import { courseById, courseFor, DIVISIONS, xcDist, eventName } from '../data/courses.js';
import { HS_TEAMS, COLLEGES } from '../data/names.js';
import { CONFERENCES } from '../game/programs.js';
import { freshness } from '../game/training.js';
import { REGIONS } from '../game/schedule.js';
import * as D from '../game/manager.js';
import { runRace } from './raceScreen.js';
import { animateRunner, fcText, fcMore } from './career.js';
import * as TR from './training.js';
import * as CO from '../game/coaching.js';
import * as W from '../game/workouts.js';
import * as TUT from './tutorial.js';
import * as TM from '../game/managerTrack.js';
import * as MT from './managerTrack.js'; // the track seasons' screens and panels
import { onPage, ask, q, val, flashHtml, logHtml, segButtons, or, plural, BIG } from './pageKit.js';
import { results } from './results.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Dynasty} Dynasty */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {import('./managerTrack.js').Ath} Ath */
/** @typedef {import('./managerTrack.js').Meet} Meet */
/** @typedef {Meet} XMeet */
/** @typedef {import('../game/manager.js').Sched} Wk a week of the schedule */
/** @typedef {Extract<Wk, { type: 'meet' }>} MeetWk */
/** @typedef {{ label: string, sub: string, many: string }} Pers */
/** @typedef {{ label: string, sub: string, fx: (a: Ath) => number }} Talk */
/** @typedef {[string, string, string, string, number, number, string, string]} School name, short, colours, prestige (men, women), place, conference */

const { ovr, fullName, shortName } = D;
/** @type {Record<string, Pers | undefined>} */
const PERS = CO.PERS;
/** @type {Record<string, Talk>} */
const TALKS = CO.TALKS;
/** @type {Record<string, { label: string }>} */
const TACT = TACTICS;
/** @type {Record<string, { label: string }>} */
const DIVS = DIVISIONS;
// (the data rows are tuples)
const HS = /** @type {Record<string, School[]>} */ (/** @type {unknown} */ (HS_TEAMS));
const COLS = /** @type {School[]} */ (/** @type {unknown} */ (COLLEGES));
/** @param {string} id */
const course = (id) => courseFor(id);
/** @type {Record<string, { short: string }>} */
const CONFS = CONFERENCES;
/** @type {Record<string, { label: string }>} */
const SESSIONS = W.SESSIONS;
/** @type {Record<string, { what: string }>} */
const PHASES = W.PHASES;
const ATTR = ATTRS;

// the screen's choices, kept between visits
/** @type {{ tab: string, grp: import('../game/coaching.js').Group }} */
const UI = { tab: 'week', grp: 'v' };

export const hasDynasty = () => !!D.loadDynasty();
/** @param {App} app */
export function managerEntry(app) {
  /** @type {Dynasty | null} */
  const d = D.loadDynasty();
  if (!d) return setup(app);
  if (d.phase === 'recruit') return recruiting(app, d);
  if (d.wi >= d.sched.length) return partEnd(app, d);
  if (TM.meetNow(d)) return meetDay(app, d); // a save taken between the races of a meet
  hub(app, d);
}
/** the end of cross country, or of the indoor or outdoor season @param {App} app @param {Dynasty} d @param {Flash} [flash] */
function partEnd(app, d, flash) {
  const o = { offseason: () => offseason(app, d), start: (/** @type {import('../game/manager.js').Part} */ part) => startPart(app, d, part) };
  (TM.inTrack(d) ? MT.partEnd : MT.xcEnd)(app, d, flash, o);
}
/** @param {App} app @param {Dynasty} d @param {import('../game/manager.js').Part} part */
function startPart(app, d, part) {
  TM.startPart(d, part);
  D.saveDynasty(d);
  UI.tab = 'week';
  const n = d.sched.filter((/** @type {Wk} */ x) => x.type === 'meet').length;
  hub(app, d, { title: part === 'indoor' ? 'The indoor season' : 'The outdoor season',
    lines: [{ t: `${n} meets. Each runner has an event or two picked for them; change them in Events and entries.`, k: 'good' }] });
}
/** @param {App} app @param {Dynasty} d @param {import('./managerTrack.js').Ath[]} [grads] */
function recruiting(app, d, grads) {
  MT.recruiting(app, d, grads, (flash) => { UI.tab = 'week'; hub(app, d, flash); });
}
/** @param {App} app @param {Dynasty} d */
function offseason(app, d) { const r = D.beginOffseason(d); recruiting(app, d, r.grads); }
/** @param {App} app @param {Dynasty} d @param {Line[]} [lines0] */
function meetDay(app, d, lines0 = []) {
  MT.meetDay(app, d, { lines0, done: (lines, st) => {
    const title = or(d.history[d.history.length - 1]?.meet, 'Meet');
    if (st === 'season-end') return partEnd(app, d, { title, lines });
    UI.tab = 'week';
    hub(app, d, { title, lines });
  } });
}
/**
 * After a week: the season over, or back to the hub.
 * @param {App} app @param {Dynasty} d @param {Flash} flash
 * @param {{ raced?: boolean, watched?: boolean }} [o] a meet was run: its lines go to the season's end too;
 *   one coached opens the hub on the week
 */
function next(app, d, flash, { raced = false, watched = false } = {}) {
  const st = D.nextWeek(d);
  D.saveDynasty(d);
  if (st === 'season-end') return partEnd(app, d, raced ? flash : undefined);
  if (watched) UI.tab = 'week';
  hub(app, d, flash);
}

const stars = MT.potStars;
/** @param {{ colors: string[] }} t @param {number} h */
const sw = (t, h) => `<span class="swatch" style="width:8px;height:${h}px;background:${t.colors[0]};border-color:${t.colors[1]}"></span>`;

// ---------------------------------------------------------------- setup
/** @typedef {{ tier: 'hs' | 'college', sex: 'M' | 'F', region: string, school: number, college: number,
 *   build: keyof typeof D.BUILDS, coach: string }} Setup */
const michigan = () => Math.max(0, COLS.findIndex((c) => c[0] === 'Michigan'));
/** the school or university picker @param {Setup} st @param {(c: School) => number} cPr */
function schoolPicker(st, cPr) {
  if (st.tier === 'hs') {
    return `<div class="full"><span class="label">Region</span><div class="seg" data-k="region">\
${segButtons(Object.keys(REGIONS).map((r) => [r, r]), st.region)}</div></div>
              <div class="full"><label class="label" for="m-school">School</label><select id="m-school">\
${HS[st.region].map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select></div>`;
  }
  const opts = COLS.map((c, i) => /** @type {const} */ ([c, i])).filter(([c]) => cPr(c) > 0).sort((a, b) => cPr(b[0]) - cPr(a[0]))
    .map(([c, i]) => `<option value="${i}" ${i === st.college ? 'selected' : ''}>${esc(c[0])}, ${esc(CONFS[c[7]].short)}, \
${esc(c[6])}, prestige ${cPr(c)}</option>`).join('');
  return `<div class="full"><label class="label" for="m-col">University</label><select id="m-col">${opts}</select></div>`;
}
/** @param {App} app @param {Setup} st */
function setupPage(app, st) {
  const isHS = st.tier === 'hs', F = st.sex === 'F';
  /** a college's prestige for the chosen side (0: no team, e.g. West Virginia men) @param {School} c */
  const cPr = (c) => c[F ? 5 : 4];
  if (!cPr(COLS[st.college])) st.college = michigan();
  const pickT = isHS ? HS[st.region][st.school] : COLS[st.college];
  const team = { name: pickT[0], short: pickT[1], colors: [pickT[2], pickT[3]], kitStyle: isHS ? /** @type {const} */ ('sash') : /** @type {const} */ ('stripe') };
  let div = F ? 'colW' : 'colM';
  if (isHS) div = F ? 'hsG' : 'hsB';
  const builds = Object.entries(D.BUILDS).map(([k, b]) => `<button class="plan ${st.build === k ? 'on' : ''}" data-build="${k}">\
<b>${b.label}</b><span>${b.sub}</span></button>`).join('');
  app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Take over a programme</h2>
        <p class="lead">Seven run at each meet and the first five score.</p>
      </div></div>
      <div class="page"><div class="page-in"><div class="grid2" style="align-items:start">
        <div style="display:grid;gap:20px">
          <div class="form-grid">
            <div><span class="label">Level</span><div class="seg" data-k="tier">${segButtons([['hs', 'High school'], ['college', 'College']], st.tier)}</div></div>
            <div><span class="label">Team</span><div class="seg" data-k="sex">\
${segButtons([['M', isHS ? 'Boys' : 'Men'], ['F', isHS ? 'Girls' : 'Women']], st.sex)}</div></div>
            <div class="full"><label class="label" for="m-coach">Your name</label><input type="text" id="m-coach" value="${esc(st.coach)}" maxlength="24"></div>
            ${schoolPicker(st, cPr)}
          </div>
          <div><span class="label">Programme</span><div class="plan-grid">${builds}</div></div>
          <button class="btn go" id="m-go" style="font-size:22px;min-height:54px;justify-self:start">Take the job</button>
        </div>
        <div style="overflow:hidden;height:340px;position:relative;background:${team.colors[0]}">\
<canvas id="m-prev" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
          <div style="position:absolute;left:18px;top:16px;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.4)">\
<div style="font:800 40px/1 var(--cond)">${esc(team.name)}</div><div style="opacity:.85">\
${isHS ? esc(st.region) + ', ' : esc(CONFS[pickT[7]].short) + ', '}${esc(DIVS[div].label)}</div></div></div>
      </div></div></div>`, 'mgr-setup');
  const look = { skin: '#b57a50', hair: '#2e211a', hairStyle: F ? 'pony' : 'short', height: F ? 1.66 : 1.78, shoe: '#ffffff', sock: '#ffffff' };
  animateRunner(/** @type {HTMLCanvasElement} */ (q('#m-prev')), () => ({ look }), () => team, team.colors[0]);
}
/** @param {App} app */
function setup(app) {
  /** @type {Setup} */
  const st = { tier: 'hs', sex: 'M', region: 'Northeast', school: 0, college: michigan(), build: 'contender', coach: 'Coach Reyes' };
  const render = () => setupPage(app, st);
  render();
  const sync = () => { st.coach = val('#m-coach').trim() || st.coach; };
  onPage({
    change: (t) => {
      sync();
      if (t.id === 'm-school') { st.school = +t.value; render(); }
      if (t.id === 'm-col') { st.college = +t.value; render(); }
    },
    click: (b) => {
      if (b.dataset.nav === 'home') return app.home();
      sync();
      const k = /** @type {'tier' | 'sex' | 'region' | undefined} */ (b.closest('[data-k]')?.getAttribute('data-k') ?? undefined);
      const v = b.dataset.v;
      if (k && v) {
        if (k === 'tier' && (v === 'hs' || v === 'college')) st.tier = v;
        if (k === 'sex' && (v === 'M' || v === 'F')) st.sex = v;
        if (k === 'region') st.region = v;
        if (k === 'region') st.school = 0;
        return render();
      }
      const build = b.dataset.build;
      if (build) { if (D.isBuild(build)) st.build = build; return render(); }
      if (b.id === 'm-go') {
        const team = st.tier === 'hs' ? HS[st.region][st.school] : COLS[st.college];
        hub(app, D.newDynasty({ tier: st.tier, sex: st.sex, region: st.region, team, build: st.build, coach: st.coach }));
      }
    },
  });
}

// ---------------------------------------------------------------- hub
/** @type {Record<string, (d: Dynasty, e: Wk, raceWeek: boolean, skipped: boolean) => string>} */
const TABS = { week: weekTab, roster: rosterTab, schedule: schedTab, poll: pollTab, history: historyTab };
const TAB_NAMES = [['week', 'This week'], ['roster', 'Roster'], ['schedule', 'Schedule'], ['poll', 'Rankings'], ['history', 'History']];
/** @param {App} app @param {Dynasty} d @param {Flash} [flash] */
function hub(app, d, flash) {
  /** @type {Wk} */
  const e = D.current(d);
  const skipped = D.meetSkipped(d, e);
  const raceWeek = e.type === 'meet' && !skipped;
  const rank = D.poll(d).findIndex((x) => 'me' in x) + 1;
  const track = TM.inTrack(d);
  /** @type {import('./facts.js').Fact[]} */
  const facts = [['Division', DIVS[D.divOf(d)].label], ['Coach', d.coach], ['National rank', rank ? ordinal(rank) : 'Unranked'],
    ['Prestige', d.prestige], track ? ['Season', MT.partWord(d)] : ['Goal', d.goal.text]];
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">Season ${d.season}, week ${e.week}</span>\
${track ? `<span>${MT.partWord(d)}</span>` : ''}</div>
      <h2><span class="swatch" style="background:${d.team.colors[0]};width:.62em;height:.62em;vertical-align:.02em;margin-right:.25em;\
border:2px solid #fff"></span>${esc(d.team.name)}</h2>
      ${factsRow(facts)}
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px">
      <div class="seg" id="tabs" role="tablist">${TAB_NAMES.map(([k, l]) => `<button role="tab" data-tab="${k}" \
class="${UI.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${flash ? flashHtml(flash, ' id="flash" style="border-color:var(--ink);scroll-margin-top:12px"') : ''}
      <div id="tab-body">${(TABS[UI.tab] ?? historyTab)(d, e, raceWeek, skipped)}</div>
    </div></div>`, 'mgr-hub');
  if (flash) q('#flash')?.scrollIntoView({ block: 'nearest' });
  const save = () => D.saveDynasty(d);
  const ctx = mgCtx(d, UI.grp);
  const again = () => hub(app, d);
  onPage({
    sel: 'button, [data-ath]',
    input: (t) => {
      if (t.id !== 'miles') return;
      ctx.plan.miles = +t.value;
      d.auto = false;
      /** @type {HTMLElement} */ (q('#mi-v')).textContent = ctx.plan.miles + ' mi';
      /** @type {HTMLElement} */ (q('#risk')).textContent = riskLine(d);
    },
    change: (t) => {
      if (t.id === 'miles') { save(); return again(); }
      if (TR.onChange(ctx, t, { save })) return again();
      if (MT.onEntryChange(d, t)) { save(); return again(); }
      onRosterChange(app, d, t);
    },
    click: (b, ev) => {
      if (b.dataset.nav === 'home') return app.home();
      if (b.dataset.tab) { UI.tab = b.dataset.tab; return again(); }
      if (TR.onClick(app, ctx, b, again, { save })) return;
      if (MT.onEntryClick(d, b)) { save(); return again(); }
      if (onHubClick(d, b)) { save(); return again(); }
      if (b.dataset.ath && !/** @type {Element} */ (ev.target).closest('select, input')) return athleteCard(app, d, b.dataset.ath);
      if (b.dataset.act) onAct(app, d, b.dataset.act, D.meetOf(e)); // a meet's buttons are in its week
    },
  });
  TUT.onHub(app, d, 'manager', save); // the training tour: starts on a brand new programme
}
/** the hub's small toggles; true when one changed @param {Dynasty} d @param {HTMLElement} b */
function onHubClick(d, b) {
  const { grp, talk, ease } = b.dataset;
  if (grp) UI.grp = grp === 'jv' ? 'jv' : 'v';
  else if (talk) CO.setTalk(d, CO.talkFor(d) === talk ? null : talk);
  else if (ease) { const a = D.rosterAth(d, ease); a.load = a.load === 'easy' ? 'normal' : 'easy'; }
  return !!(grp ?? talk ?? ease);
}
/** the roster's style, load, lineup and pack leader @param {App} app @param {Dynasty} d @param {HTMLInputElement} t */
function onRosterChange(app, d, t) {
  const { tac, load, in: id } = t.dataset;
  if (tac) { D.rosterAth(d, tac).tactic = /** @type {import('../sim/types.js').Tactic} */ (t.value); D.saveDynasty(d); }
  if (load) { D.rosterAth(d, load).load = /** @type {import('../game/manager.js').Load} */ (t.value); D.saveDynasty(d); }
  if (id) {
    if (t.checked) {
      const a = D.rosterAth(d, id);
      let no = '';
      if (d.lineup.length >= 7) no = 'Only seven can race.';
      else if (a.injury) no = 'Injured runners can\'t race.';
      else if (TM.isRedshirt(d, a)) no = 'Redshirts don\'t race for the team this year.';
      if (no) { t.checked = false; return app.toast(no); }
      d.lineup.push(id);
    } else d.lineup = d.lineup.filter((/** @type {string} */ x) => x !== id);
    if (d.packLeader === null || !d.lineup.includes(d.packLeader)) d.packLeader = d.lineup[0] ?? null;
    D.saveDynasty(d);
    hub(app, d);
  }
  if (t.name === 'pl') { d.packLeader = t.value; D.saveDynasty(d); }
}
/** the week's buttons @param {App} app @param {Dynasty} d @param {string} act @param {XMeet | null} meet */
function onAct(app, d, act, meet) {
  if (act === 'auto') { D.autoLineup(d); D.saveDynasty(d); return hub(app, d, { title: 'Lineup set', lines: [] }); }
  if (act === 'train') { const rep = D.advanceWeek(d); return next(app, d, { title: 'Week done', lines: weekLines(rep, d) }); }
  if (act === 'quit') {
    ask(app, `<h3>Resign from ${esc(d.team.name)}?</h3><p>This deletes the save.</p>`, ['Resign', 'Stay on'],
      () => { D.deleteDynasty(); app.home(); });
  }
  if (!meet) return; // the race buttons are only on a meet week
  if (act === 'meet') {
    const rep = D.advanceWeek(d);
    TM.beginMeet(d, meet);
    D.saveDynasty(d);
    return meetDay(app, d, weekLines(rep, d));
  }
  if (act === 'simmeet') {
    const rep = D.advanceWeek(d);
    return next(app, d, { title: meet.name, lines: [...TM.simMeet(d, meet, 0.4), ...weekLines(rep, d)] }, { raced: true });
  }
  if (act === 'watch' || act === 'sim') return checkSeven(app, d, act, meet);
}
/** five healthy runners in the seven, or the choice to race short or skip @param {App} app @param {Dynasty} d @param {string} act @param {XMeet} meet */
function checkSeven(app, d, act, meet) {
  if (d.lineup.filter((/** @type {string} */ id) => !D.byId(d, id)?.injury).length >= 5) return runMeet(app, d, act, meet);
  const fit = d.roster.filter((/** @type {Ath} */ x) => !x.injury).length;
  if (fit >= 5) return app.toast('You need five healthy runners in your seven.');
  // not enough healthy runners on the whole roster: race who you have, or sit the meet out
  const m = app.modal(`<h3>Only ${fit} healthy runner${fit === 1 ? '' : 's'}</h3><p>A team needs five finishers to score.</p>
          <div class="btn-row">${fit ? '<button class="btn go" data-x="race">Race them anyway</button>' : ''}\
<button class="btn ${fit ? '' : 'go'}" data-x="skip">Skip the meet</button></div>`);
  m.onclick = (e2) => {
    const x = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e2.target).closest('[data-x]'))?.dataset.x;
    if (!x) return;
    app.closeModal();
    if (x === 'race') return runMeet(app, d, act, meet);
    const rep = D.advanceWeek(d);
    D.note(d, `Skipped the ${meet.name}, not enough runners.`, 'bad');
    next(app, d, { title: `${meet.name} skipped`, lines: weekLines(rep, d) });
  };
}
/** @param {App} app @param {Dynasty} d @param {string} act @param {XMeet} meet */
function runMeet(app, d, act, meet) {
  const rep = D.advanceWeek(d);
  const race = D.buildMeet(d, meet);
  const after = () => {
    const lines = [...D.recordMeet(d, race, meet), ...talkLine(d, race), ...weekLines(rep, d)];
    next(app, d, { title: meet.name, lines }, { raced: true, watched: true });
  };
  const on = { mode: /** @type {const} */ ('manager'), myTeam: d.team.id, continueLabel: 'Back to the programme' };
  if (act === 'watch') runRace(app, { race, ...on, onDone: after, onQuit: () => { race.simulateToEnd(0.25); after(); } });
  else { race.simulateToEnd(0.25); results(app, race, { ...on, onContinue: after }); }
}

const RISK = /** @type {const} */ ([[0.02, 'low'], [0.06, 'moderate'], [0.12, 'high'], [Infinity, 'very high']]);
/** @param {Dynasty} d */
function riskLine(d) {
  /** @type {number} */
  const r = D.weekRisk(d);
  return `Injury risk ${RISK.find(([lim]) => r < lim)?.[1] ?? 'very high'}, ${(r * 100).toFixed(1)}% a runner.`;
}
/** the plan editor's context for a training group @param {Dynasty} d @param {import('../game/coaching.js').Group} g @returns {import('./training.js').PlanCtx} */
function mgCtx(d, g) {
  return { owner: d, career: null, plan: CO.planOf(d, g), tier: d.tier, part: TM.inTrack(d) ? 'track' : 'xc', ath: null, est: null, event: null,
    get auto() { return !!d.auto; }, setAuto: (v) => { d.auto = v; if (v) CO.applyTeamAuto(d); }, why: PHASES[CO.teamPhase(d)].what };
}
/** @param {Dynasty} d @param {import('../sim/race.js').Race} race @returns {Line[]} */
function talkLine(d, race) {
  const k = CO.talkFor(d);
  if (!k) return [];
  const ours = race.runners.filter((r) => r.teamId === d.team.id)
    .map((r) => ({ ath: D.rosterAth(d, r.ath.id) })); // the team's runners are the roster's
  /** @param {(fx: number) => boolean} f */
  const who = (f) => ours.filter((r) => f(TALKS[k].fx(r.ath))).map((r) => shortName(r.ath));
  const up = who((fx) => fx > 0.003), dn = who((fx) => fx < 0);
  return [{ t: `${up.length ? `${up.join(', ')} ran lifted by the talk` : 'The talk did little'}\
${dn.length ? `. ${dn.join(', ')} tightened up` : ''}.`, k: dn.length > up.length ? 'bad' : 'good' }];
}
/** @typedef {Record<'sore' | 'settled' | 'freelance' | 'risers' | 'injuries' | 'returns', Ath[] | undefined>} Rep */
/** @type {[keyof Rep, (a: Ath) => string, string][]} */
const REP_LINES = [
  ['sore', (a) => `${fullName(a)} has a sore ${a.sore}.`, 'bad'],
  ['settled', (a) => `${fullName(a)} is fine again.`, 'good'],
  ['freelance', (a) => `${fullName(a)} ran the easy days too fast again.`, 'bad'],
];
/** @param {Rep} rep @param {Dynasty} d @returns {Line[]} */
function weekLines(rep, d) {
  /** @type {Line[]} */
  const L = [...CO.workoutNotes(d, (/** @type {string} */ id) => fullName(D.rosterAth(d, id)))];
  for (const [k, t, tone] of REP_LINES) for (const a of rep[k] ?? []) L.push({ t: t(a), k: tone });
  const risers = rep.risers ?? [];
  if (risers.length) {
    const more = risers.length > 6 ? ` and ${risers.length - 6} more` : '';
    L.push({ t: `Improving: ${risers.slice(0, 6).map(shortName).join(', ')}${more}.`, k: 'good' });
  }
  for (const a of rep.injuries ?? []) L.push({ t: `${fullName(a)} is hurt, out ${a.injury} week${a.injury > 1 ? 's' : ''}.`, k: 'bad' });
  for (const a of rep.returns ?? []) L.push({ t: `${fullName(a)} is back.`, k: 'good' });
  if (!L.length) L.push({ t: 'Nothing much happened this week.' });
  return L;
}

/** @param {Dynasty} d @returns {Ath[]} */
const sevenOf = (d) => d.lineup.map((/** @type {string} */ id) => D.byId(d, id)).filter((a) => a !== undefined);
/** a runner's state, in a tag @param {Ath} a @param {boolean} [fit] the roster's: Fit when nothing else */
function stateTag(a, fit) {
  if (a.injury && fit) return `<span class="tag red">Out ${a.injury} wk</span>`;
  if (a.injury) return '<span class="tag red">Hurt</span>';
  if (a.sore) return `<span class="tag red">Sore ${esc(a.sore)}</span>`;
  if (a.fatigue > 0.9) return '<span class="tag">Tired</span>';
  if (fit) return '<span class="tag green">Fit</span>';
  if ((a.sharp ?? 0) > 0.6 && !((a.stale ?? 0) > 0)) return '<span class="tag green">Sharp</span>';
  return (a.stale ?? 0) > 0 ? '<span class="tag">Stale</span>' : '<span></span>';
}
/** the week card's heading: the meet, or a training week @param {Dynasty} d @param {Wk} e @param {boolean} raceWeek @param {boolean} skipped */
function weekHead(d, e, raceWeek, skipped) {
  const meet = D.meetOf(e); // there in a race week, and a skipped one
  if (TM.inTrack(d)) return MT.trackWeekCard(d, meet, raceWeek, skipped);
  if (raceWeek && meet) {
    const c = course(meet.course), fc = D.meetForecastFor(d, meet);
    return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(c.name)}, ${esc(c.place)}, ${meet.nTeams} teams, \
${fcText(fc, c)}${meet.champ ? ', <span class="tag red">Championship</span>' : ''}\
${meet.qualify ? `, top ${meet.qualify.teams} teams advance` : ''}</p>${fcMore(fc, c)}`;
  }
  if (skipped && meet) return `<h3>${esc(meet.name)}</h3><p class="muted" style="margin:4px 0 0">The team didn't qualify. A training week.</p>`;
  return `<h3>Training week</h3><p class="muted" style="margin:4px 0 0">${nextLine(d)}</p>`;
}
/** @param {Dynasty} d @param {boolean} raceWeek */
function weekButtons(d, raceWeek) {
  if (raceWeek && TM.inTrack(d)) return `<button class="btn go" data-act="meet" ${BIG}>Go to the meet</button><button class="btn" data-act="simmeet">Simulate it</button>`;
  if (raceWeek) return `<button class="btn go" data-act="watch" ${BIG}>Coach the race</button><button class="btn" data-act="sim">Simulate it</button>`;
  return `<button class="btn dark" data-act="train" ${BIG}>Train this week</button>`;
}
/** the racing seven, with readiness @param {Dynasty} d */
function sevenPanel(d) {
  const seven = sevenOf(d);
  const avgFresh = seven.length ? seven.reduce((s, a) => s + freshness(a), 0) / seven.length : 0;
  const row = (/** @type {Ath} */ a, /** @type {number} */ i) => `<div data-ath="${a.id}" style="display:grid;\
grid-template-columns:1.6em minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line);\
cursor:pointer"><b class="num" style="font:800 18px var(--cond)">${i + 1}</b><span>${a.id === d.packLeader ? '★ ' : ''}\
<b>${esc(fullName(a))}</b> <span class="muted" style="font-size:13px">${esc(TM.yrText(d, a, D.yrLabel))}, ${TACT[a.tactic].label}, \
${esc(PERS[a.pers]?.label ?? '')}</span> ${buyBar(a)}</span>${stateTag(a)}<span class="tag">${ovr(a.a)}</span></div>`;
  return `<div class="panel" ${TM.inTrack(d) ? 'hidden' : ''}><div style="display:flex;justify-content:space-between;\
align-items:baseline;gap:8px;flex-wrap:wrap"><h3>Racing seven</h3><button class="btn small" data-act="auto">Best seven</button></div>
        <p class="muted" style="font-size:14px;margin:0 0 8px">Readiness ${(avgFresh >= 0 ? '+' : '') + (avgFresh * 100).toFixed(1)}%. \
★ pack leader.</p>
        ${seven.map(row).join('')}
        ${seven.length < 7 ? `<p class="muted">Only ${seven.length} in the lineup.</p>` : ''}</div>`;
}
/** @param {Dynasty} d @param {Wk} e @param {boolean} raceWeek @param {boolean} skipped */
function weekTab(d, e, raceWeek, skipped) {
  const meet = D.meetOf(e), g = UI.grp, v = g === 'v';
  const grps = [['v', `Varsity, ${d.lineup.length}`], ['jv', `JV, ${d.roster.length - d.lineup.length}`]];
  const plan = CO.planOf(d, g), rw = raceWeek && v;
  const wk = W.buildWeek(plan, { raceWeek: rw, through: plan.through });
  /** @type {{ kind: string, text: string }[]} */
  const notes = d.log.slice(0, 8);
  return `<div class="hub">
    <div class="week-card">
      ${TUT.link('manager')}
      ${weekHead(d, e, raceWeek, skipped)}
      ${raceWeek && meet?.champ ? talkCard(d) : ''}
      ${soreCard(d)}
      <div class="tplan" style="margin-top:14px">${TR.seasonStrip(d)}
        <div class="seg grp-tabs">${grps.map(([k, l]) => `<button data-grp="${k}" class="${g === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${TR.planEditor(mgCtx(d, g), wk, { raceWeek: rw, champ: !!meet?.champ, label: v ? 'The racing seven\'s week' : 'Everyone else\'s week' })}
      </div>
      <div class="muted" style="font-size:14px" id="risk">${riskLine(d)}</div>
      <div class="btn-row" style="margin-top:16px">${weekButtons(d, raceWeek)}</div>
    </div>
    <div style="display:grid;gap:18px;align-content:start">
      ${TM.inTrack(d) ? MT.entriesPanel(d) + MT.listPanel(d) : ''}
      ${sevenPanel(d)}
      ${teamWorkoutPanel(d)}
      <div><h3 style="font-size:22px;margin-bottom:8px">Notebook</h3>${logHtml(notes.map((l) => ({ t: l.text, k: l.kind })))}</div>
    </div></div>`;
}
/** @param {Dynasty} d */
function nextLine(d) {
  const nx = d.sched.slice(d.wi + 1).flatMap((x) => (x.type === 'meet' ? [x] : []))
    .find((x) => !x.meet.track && !D.meetSkipped(d, x));
  return nx ? `Next meet: ${nx.meet.name} at ${course(nx.meet.course).name}, week ${nx.week}.` : 'No more meets.';
}

/** @param {Ath} a */
const buyBar = (a) => {
  /** @type {number | undefined} */
  const buy = a.buy;
  let lvl = '';
  if (buy !== undefined && buy < 0.4) lvl = 'lo';
  else if (buy !== undefined && buy < 0.6) lvl = 'mid';
  const pc = Math.round((buy ?? 0.6) * 100);
  return `<span class="buy ${lvl}" title="Buy-in ${pc}%"><i style="width:${pc}%"></i></span>`;
};
/** @param {Dynasty} d */
function talkCard(d) {
  const k = CO.talkFor(d);
  /** @type {Map<string, number>} */
  const n = new Map();
  for (const a of sevenOf(d)) n.set(a.pers, (n.get(a.pers) ?? 0) + 1);
  const mix = [...n].map(([p, c]) => {
    const P = /** @type {Pers} */ (PERS[p]);
    return `${c} ${c > 1 ? P.many : P.label.toLowerCase()}`;
  }).join(', ');
  return `<div class="decide"><span class="label">Team talk</span><p>${esc(mix)}</p>
    <div class="dopts three">${Object.entries(TALKS).map(([t, o]) => `<button class="plan ${k === t ? 'on' : ''}" data-talk="${t}">\
<b>${esc(o.label)}</b><span>${esc(o.sub)}</span></button>`).join('')}</div></div>`;
}
/** @param {Dynasty} d */
function soreCard(d) {
  /** @type {Ath[]} */
  const sore = d.roster.filter((/** @type {Ath} */ a) => a.sore && !a.injury);
  if (!sore.length) return '';
  return `<div class="decide"><span class="label">Sore runners</span>${sore.map((a) => `<div class="sore-row"><span>\
<b>${esc(fullName(a))}</b>, sore ${esc(a.sore)}</span><button class="btn small ${a.load === 'easy' ? 'dark' : ''}" data-ease="${a.id}">\
${a.load === 'easy' ? 'Easing off ✓' : 'Ease off'}</button></div>`).join('')}</div>`;
}
/** @typedef {import('../game/coaching.js').WorkoutRow} TwRow */
/** @typedef {import('../game/coaching.js').GroupSheet} TwGroup */
/** @param {number | null} dv */
function vsTarget(dv) {
  if (dv === null) return '';
  return Math.abs(dv) < 0.05 ? 'on target' : `${dv > 0 ? '+' : '−'}${Math.abs(dv).toFixed(1)} s`;
}
/** @param {Dynasty} d */
const twRow = (d) => (/** @type {TwRow} */ r) => {
  const a = D.byId(d, r.id);
  if (!a) return '';
  const trend = r.trend ? ` <small style="color:${r.trend > 0 ? 'var(--turf)' : 'var(--flag)'}">\
${r.trend > 0 ? '▲' : '▼'}${Math.abs(r.trend)}</small>` : '';
  return `<tr class="${r.tone ?? ''}"><td><button class="linkish" data-ath="${a.id}">${esc(shortName(a))}</button></td>\
<td class="r num">${fmtTime(r.avg, r.avg < 100 ? 1 : 0)}</td><td class="r">${vsTarget(r.target ? r.avg - r.target : null)}</td>\
<td>${esc(r.fs ?? '')}</td><td class="r num">${r.shape ? fmtTime(r.shape, 0) : ''}${trend}</td></tr>`;
};
/** @param {Dynasty} d */
function teamWorkoutPanel(d) {
  const tw = d.tw;
  const groups = Object.entries(tw?.groups ?? {}).flatMap(([g, G]) => (G ? [/** @type {const} */ ([g, G])] : []));
  if (!tw || !groups.length) return '';
  const grp = (/** @type {readonly [string, TwGroup]} */ [g, G]) => `<span class="label" style="margin-top:8px">${g === 'v' ? 'Varsity' : 'JV'}, \
${esc(SESSIONS[G.key].label)}: ${esc(G.line)}</span>
    <div class="tbl-wrap"><table class="tw"><thead><tr><th>Runner</th><th class="r">\
${['tempo', 'fartlek'].includes(G.key) ? 'Pace /mi' : 'Avg rep'}</th><th class="r">vs target</th><th>Felt</th><th class="r">5K shape</th>\
</tr></thead><tbody>
    ${G.rows.map(twRow(d)).join('')}
    </tbody></table></div>`;
  return `<div class="panel"><div class="fc-h"><h3>Team workouts</h3><span class="muted" style="font-size:14px">Week ${tw.w}</span></div>\
${groups.map(grp).join('')}
    </div>`;
}

/** @param {Dynasty} d @param {Ath} a */
function rosterRow(d, a) {
  const inL = d.lineup.includes(a.id);
  /** @param {string} attr @param {string} label @param {Record<string, { label: string }>} opts @param {string} on */
  const pick = (attr, label, opts, on) => `<select data-${attr}="${a.id}" aria-label="${label}">${Object.entries(opts)
    .map(([k, t]) => `<option value="${k}" ${on === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`;
  return `<tr class="${inL ? 'mine' : ''}">
    <td><input type="checkbox" data-in="${a.id}" ${inL ? 'checked' : ''} aria-label="In the racing seven"></td>
    <td><input type="radio" name="pl" value="${a.id}" ${d.packLeader === a.id ? 'checked' : ''} ${inL ? '' : 'disabled'} aria-label="Pack leader"></td>
    <td><button class="linkish" data-ath="${a.id}">${esc(fullName(a))}</button>\
${d.project === a.id ? ' <span class="tag green" title="Your development project">Project</span>' : ''}\
${a.walk ? ' <span class="tag" title="Walk-on">W/O</span>' : ''}</td><td>${esc(TM.yrText(d, a, D.yrLabel))}</td>\
<td class="r"><b>${ovr(a.a)}</b></td><td class="stars">${stars(D.potStars(a.scout ?? a.pot, d.tier))}</td>
    ${ATTR.map((x) => `<td class="r">${Math.round(a.a[x.k])}</td>`).join('')}
    <td class="pers">${esc(PERS[a.pers]?.label ?? '')}</td><td>${buyBar(a)}</td><td class="r num">${CO.shapeText(a)}</td>
    <td>${pick('tac', 'Racing style', TACT, a.tactic)}</td>
    <td>${pick('load', 'Training load', D.LOADS, or(a.load, 'normal'))}</td>
    <td>${stateTag(a, true)}</td></tr>`;
}
/** @param {Dynasty} d */
function rosterTab(d) {
  /** @param {Ath} a */
  const inL = (a) => +d.lineup.includes(a.id);
  const rows = [...d.roster].sort((/** @type {Ath} */ a, /** @type {Ath} */ b) => (inL(b) - inL(a)) || ovr(b.a) - ovr(a.a));
  return `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><button class="btn small" \
data-act="auto">Pick the best seven</button><span class="muted">${d.lineup.length}/7 picked</span></div>
  <div class="tbl-wrap"><table class="res roster"><thead><tr><th>Run</th><th>PL</th><th>Name</th><th>Yr</th><th class="r">OVR</th>\
<th>Pot</th>${ATTR.map((x) => `<th class="r" title="${esc(x.label)}">${x.short}</th>`).join('')}<th>Type</th><th>Buy-in</th>\
<th class="r">5K shape</th><th>Style</th><th>Load</th><th>Status</th></tr></thead><tbody>
  ${rows.map((a) => rosterRow(d, a)).join('')}
  </tbody></table></div>
  <p class="muted" style="font-size:14px">Pot is how good they could get, and PL is the pack leader.</p>`;
}

/** the athlete card's lines: bests, condition, personality @param {Dynasty} d @param {Ath} a */
function athleteLines(d, a) {
  const bests = a.best ?? {};
  const best = Object.entries(bests).map(([k, t]) => {
    const [c, dist] = k.split(':');
    return `${course(c).name} ${xcDist(+dist)}: <b>${fmtTime(t)}</b>`;
  });
  const brt = D.bestRating(d, a);
  if (brt) {
    best.unshift(`Best rating <b>${brt.pts}</b>${brt.meet ? ` (${esc(brt.meet)}, S${brt.s})` : ''}, \
worth ${fmtTime(brt.flat, 0)} for ${eventName(brt.ev)} on a flat track`);
  }
  let hurt = '';
  if (a.injury) hurt = `, <b style="color:var(--flag)">injured, ${a.injury} wk</b>`;
  else if (a.sore) hurt = `, <b style="color:var(--flag)">sore ${esc(a.sore)}</b>`;
  const P = /** @type {Pers} */ (PERS[a.pers]);
  return `<p style="margin:14px 0 4px">Fitness ${Math.round(a.fitness * 100)}%, fatigue ${Math.round(a.fatigue * 100)}%, \
morale ${Math.round((a.morale ?? 0.6) * 100)}%${hurt}</p>
    <p style="margin:0 0 4px"><b>${esc(P.label)}</b>: ${esc(P.sub)} Buy-in ${buyBar(a)} ${Math.round(a.buy * 100)}%, \
in ${CO.shapeText(a)} shape for 5K${a.walk ? ', walk-on' : ''}.</p>
    ${best.length ? `<p class="muted" style="font-size:14px;margin:0">${best.join(', ')}</p>` : ''}`;
}
/** @param {Dynasty} d @param {Ath} a */
function redshirtButton(d, a) {
  if (TM.isRedshirt(d, a)) return '<button class="btn dark" data-x="rs">Redshirting ✓</button>';
  return TM.canRedshirt(d, a) ? '<button class="btn" data-x="rs">Redshirt this year</button>' : '';
}
/** @param {App} app @param {Dynasty} d @param {string} id */
function athleteCard(app, d, id) {
  const a = D.byId(d, id);
  if (!a) return;
  const proj = d.project === a.id;
  const m = app.modal(`<div class="mt-card" style="display:grid;grid-template-columns:150px minmax(0,1fr);gap:18px;align-items:start">
    <div style="height:190px;overflow:hidden;position:relative"><canvas id="ac" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>
    <div><h3 style="margin:0">${esc(fullName(a))}</h3><p class="muted" style="margin:2px 0 10px">${D.yrLabel(a.yr)}, age ${a.age}, \
OVR ${ovr(a.a)}, <span class="stars">${stars(D.potStars(a.scout ?? a.pot, d.tier))}</span></p>
      <div class="ratings">${ATTR.map((x) => `<div class="rating" title="${esc(x.tip)}"><span>${x.label}</span><span class="bar">\
<i style="width:${a.a[x.k]}%"></i></span><span class="v">${Math.round(a.a[x.k])}</span></div>`).join('')}</div></div></div>
    ${athleteLines(d, a)}
    ${MT.athleteTrack(d, a)}
    <div class="btn-row" style="margin-top:14px"><button class="btn ${proj ? 'dark' : ''}" data-x="project">\
${proj ? 'Your project ✓' : 'Make them your project'}</button>${redshirtButton(d, a)}<button class="btn" data-x="close">Close</button></div>
    ${d.tier === 'college' ? '<p class="muted" style="font-size:13px;margin:8px 0 0">A redshirt trains all year but races only open \
meets, unattached, and keeps the year of eligibility. Once a career.</p>' : ''}
    <p class="muted" style="font-size:13px;margin:8px 0 0">You can have one project at a time, and they get 30% more from training.</p>`);
  animateRunner(/** @type {HTMLCanvasElement} */ (q('#ac')), () => a, () => d.team, d.team.colors[0]);
  m.onclick = (e) => {
    const x = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-x]'))?.dataset.x;
    if (x === 'project') d.project = proj ? null : a.id;
    if (x === 'rs') {
      TM.redshirt(d, a.id, !TM.isRedshirt(d, a));
      if (d.lineup.length < 7) D.autoLineup(d);
    }
    if (e.target === m || x) app.closeModal();
    if (x === 'project' || x === 'rs') { D.saveDynasty(d); hub(app, d); }
  };
}

/** @param {number} w @param {number} now */
const when = (w, now) => {
  if (w === now) return 'now';
  return w < now ? 'done' : '';
};
/** @param {Dynasty} d @returns {MeetWk[]} */
const meetsOf = (d) => d.sched.flatMap((x) => (x.type === 'meet' ? [x] : []));
/** @typedef {import('../game/manager.js').Result} Res */
/** @param {Dynasty} d */
function schedTab(d) {
  if (TM.inTrack(d)) return trackSchedTab(d);
  const wk = D.current(d).week;
  return `<ul class="sched" style="max-width:820px">${meetsOf(d).map((x) => {
    /** @type {Res | undefined} */
    const r = d.results[d.season + ':' + x.meet.key];
    const sk = D.meetSkipped(d, x) && x.week <= wk;
    let rs = sk ? 'DNQ' : '';
    if (r) rs = r.teamPlace ? `${ordinal(r.teamPlace)} / ${r.of}, ${r.score} pts` : 'No score';
    return `<li class="${when(x.week, wk)}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}\
<small>${esc(course(x.meet.course).name)}, ${x.meet.nTeams} teams${x.meet.needs ? ', must qualify' : ''}</small></span>\
<span class="rs">${rs}</span></li>`;
  }).join('')}</ul>`;
}
/** @param {Dynasty} d */
function trackSchedTab(d) {
  const wk = D.current(d).week;
  return `<ul class="sched" style="max-width:820px">${meetsOf(d).map((x) => {
    /** @type {Res | undefined} */
    const r = d.results[`${d.season}:${d.part}:${x.meet.key}`];
    const sk = x.week <= wk && !r && D.meetSkipped(d, x);
    let rs = sk ? 'Not entered' : '';
    if (r) rs = `${r.teamPlace ? `${ordinal(r.teamPlace)} / ${r.of} pts` : plural(r.n ?? 0, 'race')}${r.prs ? `, ${r.prs} PR${r.prs > 1 ? 's' : ''}` : ''}`;
    return `<li class="${when(x.week, wk)}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}\
<small>${esc(or(x.meet.venue?.name, or(courseById(x.meet.course)?.name, '')))}${x.meet.champ ? ', championship' : ''}\
${x.meet.needs ? ', qualifiers only' : ''}${x.meet.relays ? `, relays` : ''}</small></span><span class="rs">${rs}</span></li>`;
  }).join('')}</ul>`;
}
/** @param {Dynasty} d */
function pollTab(d) {
  const rows = D.poll(d).map((/** @type {{ id: string, me?: boolean, r: number }} */ x, /** @type {number} */ i) => {
    const t = D.teamName(d, x.id);
    return `<tr class="${x.me ? 'me' : ''}"><td class="pl">${i + 1}</td><td>${sw(t, 16)}${esc(t.name)}</td>\
<td class="r">${(x.r + 70).toFixed(1)}</td></tr>`;
  }).join('');
  return `<div class="tbl-wrap" style="max-width:640px"><table class="res"><thead><tr><th>#</th><th>Programme</th><th class="r">Rating</th>\
</tr></thead><tbody>
    ${rows}
  </tbody></table></div><div class="grid2" style="align-items:start;margin-top:20px">${MT.rivalsPanel(d)}${MT.listPanel(d)}</div>`;
}
/** @param {{ place: number, indiv?: boolean, label: string, s: number }} t */
function trophy(t) {
  let cls = '', text = t.label;
  if (t.place === 2) cls = 's';
  if (t.place === 3) cls = 'b';
  if (t.place === 1 && !t.indiv) text = 'Team champions, ' + t.label;
  else if (t.place > 1) text = ordinal(t.place) + ', ' + t.label;
  return `<span class="trophy ${cls}"><i></i>${esc(text)}, S${t.s}</span>`;
}
/** @param {NonNullable<Dynasty['hist']>[number]} h */
const seasonLine = (h) => `<p style="margin:0 0 8px"><b>Season ${h.s}</b>, final rank ${h.rank ? ordinal(h.rank) : 'unranked'}, \
${h.met ? '<span class="tag green">Goal met</span>' : '<span class="tag">Goal missed</span>'}<br><span class="muted" style="font-size:14px">\
${h.rows.map((r) => `${esc(r.meet)} ${r.place ? ordinal(r.place) : '—'}`).join(', ')}</span></p>`;
/** @param {Dynasty} d */
function historyTab(d) {
  const hist = d.hist ?? [];
  return `<div class="grid2" style="align-items:start">
    ${d.trophies.length ? `<div class="panel"><h3>Trophy case</h3><div class="chips">${d.trophies.map(trophy).join('')}</div></div>` : ''}
    ${MT.honoursPanel(d)}${MT.recordsPanel(d)}
    <div class="panel"><h3>Seasons</h3>${hist.length ? hist.map(seasonLine).join('') : '<p class="muted">First season.</p>'}</div>
  </div><div class="btn-row" style="margin-top:20px"><button class="btn small ghost" data-act="quit">Resign</button></div>`;
}
