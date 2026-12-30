// The coach's own pages, for every coaching job: picking the seven, how to race it, a word with somebody, one of yours on a page of their
// own (how they're coming along, their seasons), and the program's best ever. The rules are in js/game: seen.js, timeTrial.js, tactics.js,
// runnerTalk.js, progress.js and seasonStats.js.

import { esc, fmtTime, ordinal } from '../util.js';
import { fullName, shortName } from '../sim/athlete.js';
import { courseById, courseFor, eventName } from '../data/courses.js';
import { markText } from '../data/marks.js';
import { SESSIONS } from '../game/workouts.js';
import { PERS } from '../game/coaching.js';
import * as S from '../game/seen.js';
import * as TT from '../game/timeTrial.js';
import * as TC from '../game/tactics.js';
import * as RT from '../game/runnerTalk.js';
import { progress, read, PACE } from '../game/progress.js';
import { topOf, evOf } from '../game/seasonStats.js';
import { eventsOf, isRedshirt } from '../game/managerTrack.js';
import { seenHtml, starRow } from './seen.js';
import { footBar, onPage, panel, plural, q, tableHtml, BIG } from './pageKit.js';
import { board, cols } from './board.js';
import { facingHtml } from './hall.js';
import { foldRow, wireFolds } from './digest.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('../game/manager.js').Dynasty} Dynasty @typedef {import('../game/manager.js').Member} Member @typedef {import('../game/manager.js').DMeet} DMeet */
/** @typedef {import('../game/tfCoach.js').TfTeam} TfTeam @typedef {import('../game/tfCoach.js').Kid} Kid */
/** where a page goes back to, and how the save is written @typedef {{ back: () => void, save: () => void }} Way */

const YEAR = ['Freshman', 'Sophomore', 'Junior', 'Senior'];
/** their year at school, or how old a pro is @param {any} d @param {any} a */
const yearOf = (d, a) => (d.tier === 'pro' ? `Age ${a.age}` : YEAR[a.yr - 1] ?? '');
const RELAY = /** @type {Record<string, string>} */ ({ '4x100': '4×100', '4x200': '4×200', '4x400': '4×400', '4x800': '4×800', dmr: 'Distance medley', smr: 'Sprint medley' });
/** @param {string} t */
const Up = (t) => t.replace(/^./, (x) => x.toUpperCase());
/** @param {number | string} ev */
const evName = (ev) => (isNaN(Number(ev)) ? RELAY[String(ev)] ?? String(ev) : eventName(Number(ev)));
/** @param {{ team: { name: string } }} d */
const backBtn = (d) => `<button class="btn ghost small" data-cj="back">← ${esc(d.team.name)}</button>`;
/** The page again, where it was. @param {() => void} f */
function stay(f) { const y = q('#scr-page')?.scrollTop ?? 0; f(); const p = q('#scr-page'); if (p) p.scrollTop = y; }

// ---------------------------------------------------------------- on the week's page
/** A row that opens a page. @param {string} k @param {string} h @param {string} s @param {string} go what pressing it does, in a word */
const goRow = (k, h, s, go) => `<button class="cj-go" data-cj="${k}" data-do="${go}"><span><b>${h}</b>${s}</span></button>`;
/** The race this week: who runs, and how. @param {any} d */
export function raceRows(d) {
  const tac = TC.tacOf(d);
  return `<div class="cj-card">${goRow('seven', 'Pick your seven', TT.trialNow(d) ? 'The time trial is in' : `${plural(d.lineup.length, 'runner')} picked`, 'Pick')}${tac ? goRow('plan', 'How you race it', esc(TC.PLANS.find((x) => x.k === tac.k)?.label ?? ''), 'Change') : ''}</div>`;
}
/** Somebody to talk to, or how this week's talk went. @param {any} d */
export function talkRow(d) {
  const t = RT.thisWeek(d), a = t && d.roster.find((/** @type {any} */ x) => x.id === t.id), p = t && RT.talkPage(d), was = !t && d.rt?.was?.key === `${d.season}:${d.part ?? 'xc'}:${d.wi}` ? d.rt.was.t : '';
  if (a && p) return `<div class="cj-card" id="job">${goRow('talk', `Talk to ${esc(fullName(a))}`, esc(p.title), 'Talk')}</div>`;
  return was ? `<div class="cj-card" id="job"><p class="cj-was">${esc(was)}</p></div>` : '';
}
/** The assistant's pick or read, or your own first idea with nobody hired. @param {any} d @param {'seven' | 'plan' | 'read'} what @param {any} [a] */
function theirs(d, what, a) { const n = S.assistant(d, a); return n ? `Coach ${n}'s ${what}` : { seven: 'Best looking seven', plan: 'Pick one for me', read: 'Your read' }[what]; }
/** A tap on one of them, or on a runner's page. @param {App} app @param {any} d @param {HTMLElement} b @param {DMeet | null} meet @param {() => TC_Field} field @param {Way} way @returns {boolean} */
export function onJob(app, d, b, meet, field, way) {
  const k = b.dataset.cj;
  if (!k) return false;
  if (k === 'seven' && meet) sevenPage(app, d, meet, way); else if (k === 'plan' && meet) planPage(app, d, meet, field(), way); else if (k === 'talk') talkPage(app, d, way);
  return true;
}
/** @typedef {import('../game/tactics.js').Field} TC_Field */

// ---------------------------------------------------------------- the seven
/** What there is to say about one of them for this race, the first thing that's true. @param {Dynasty} d @param {Member} a @param {ReturnType<typeof TC.dayOf>} day */
function noteOn(d, a, day) {
  const F = a.sex === 'F', t = TT.trialNow(d), at = t?.ev === 'xc' ? t.rows.findIndex((r) => r.id === a.id) : -1, L = /** @type {any[]} */ (a.th ?? []).filter((h) => h.s === d.season), last = L.at(-1), W = (a.wl ?? []).slice(-2);
  if (a.injury) return `Hurt, ${plural(a.injury, 'week')}`;
  if (isRedshirt(d, a)) return 'Redshirting';
  if (a.sore) return `Sore ${a.sore}`;
  if (at >= 0) return `${Up(ordinal(at + 1))} in the time trial`;
  if (d.chem?.proms?.some((p) => p.id === a.id && (p.k === 'race' || p.k === 'lead'))) return 'You promised';
  // someone in or out of the seven they beat last time
  const beat = last && d.roster.filter((m) => m.id !== a.id && S.looks(d, m) > S.looks(d, a)).find((m) => { const h = /** @type {any[]} */ (m.th ?? []).filter((x) => x.s === d.season).at(-1); return h && h.meet === last.meet && h.week === last.week && h.place > last.place; });
  if (beat) return `Beat ${beat.last} last time`;
  if (a.fatigue > 0.8) return 'Worn out';
  if (S.watched(a) < 2.5) return L.length ? `Only ${plural(L.length, 'race')} so far` : `You haven't seen ${F ? 'her' : 'him'} race`;
  if (W.length > 1 && W.every((w) => w[4] > 0)) return 'Two good workouts';
  if (W.at(-1)?.[4] === -1) return 'Faded in the last workout';
  const st = (/** @type {'hil' | 'mud' | 'kck'} */ k) => S.guess(d, a, a.a[k], k) - S.looks(d, a);
  if (day.hilly && st('hil') > 5) return 'Good on hills'; if (day.hilly && st('hil') < -7) return 'Not much on hills';
  if (day.mud && st('mud') > 5) return 'Quick in mud'; if (day.mud && st('mud') < -7) return 'Hates mud';
  if (a.pers === 'worrier') return 'Gets nervous'; if (a.pers === 'steady') return 'Always about the same';
  if (last && L.length > 1) { const p = L.at(-2); if (p && last.place / last.of < p.place / p.of - 0.12) return 'Better than the time before'; if (p && last.place / last.of > p.place / p.of + 0.12) return 'Worse than the time before'; }
  return PERS[/** @type {keyof typeof PERS} */ (a.pers)]?.label ?? '';
}
/** @param {App} app @param {Dynasty} d @param {DMeet} meet @param {Way} way @param {string} [say] */
function sevenPage(app, d, meet, way, say = '') {
  const day = TC.dayOf(meet), byId = (/** @type {string} */ id) => d.roster.find((a) => a.id === id), seven = S.inOrder(d, d.lineup.map(byId).filter((a) => a !== undefined)), rest = S.inOrder(d, d.roster.filter((a) => !d.lineup.includes(a.id)));
  const t = TT.trialNow(d), bub = TT.bubble(d), near = rest.filter((a) => !a.injury && !isRedshirt(d, a)), show = near.slice(0, 5), more = rest.filter((a) => !show.includes(a)), open = 7 - seven.length;
  const row = (/** @type {Member} */ a, /** @type {string} */ n, /** @type {boolean} */ on) => `<li><span class="n">${n}</span><button class="linkish" data-cj="who" data-id="${a.id}">${esc(shortName(a))}</button><span class="st">${seenHtml(d, a)}</span><small>${esc(noteOn(d, a, day))}</small>${on || (!a.injury && !isRedshirt(d, a)) ? `<button class="btn small${on ? '' : ' dark'}" data-cj="${on ? 'out' : 'in'}" data-id="${a.id}" ${!on && open < 1 ? 'disabled' : ''}>${on ? 'Out' : 'In'}</button>` : '<span></span>'}</li>`;
  const trial = t?.ev === 'xc' ? panel('Wednesday, 3000 m', `${tableHtml(['', 'Name', ['Time', 'class="r"']], t.rows.map((r, i) => { const a = byId(r.id); return a ? `<tr class="${i < t.spots ? 'me' : ''}"><td class="pl">${i + 1}</td><td>${esc(fullName(a))}</td><td class="r num">${fmtTime(r.v, 1)}</td></tr>` : ''; }).join(''), 'res')}<div class="btn-row" style="margin-top:12px"><button class="btn small dark" data-cj="take">Put the first ${t.spots === 1 ? 'one' : 'two'} in</button></div>`) : '';
  const lead = open > 0 ? `${seven.length} are picked. ${open === 1 ? 'One is' : `${open} are`} up to you.` : 'Seven are picked. Take one out to change it.';
  board(app, {
    crumbs: `${backBtn(d)}<span class="tag">${esc(meet.name)}</span>`, title: 'Pick your seven', head: `<p class="lead">${lead}</p>`, screen: 'cj-seven',
    body: `${say ? `<p role="status" style="margin:0"><b>${esc(say)}</b></p>` : ''}<div class="cj-cols">${panel('Racing', `<ol class="cj-rows">${seven.map((a, i) => row(a, String(i + 1), true)).join('')}</ol>`)}
      <div class="cj-side">${trial}${panel(open > 0 ? `${open === 1 ? 'One spot' : `${open} spots`}, ${plural(show.length, 'runner')}` : 'Next in line', `<ol class="cj-rows">${show.map((a) => row(a, '', false)).join('')}</ol>`)}${more.length ? `<div class="frows">${foldRow('cj-rest', 'Everyone else', String(more.length), `<ol class="cj-rows">${more.map((a) => row(a, '', false)).join('')}</ol>`)}</div>` : ''}
      <div class="btn-row">${t || bub.in.length + bub.out.length < 3 ? '' : '<button class="btn" data-cj="trial">Race the bubble on Wednesday</button>'}<button class="btn" data-cj="auto">${esc(theirs(d, 'seven'))}</button></div>
      ${t ? '' : `<p class="muted" style="margin:0;font-size:15px">Wednesday: 3000 meters for ${esc([...bub.in, ...bub.out].map((a) => a.last).join(', '))}. They'll be a little tired on race day.</p>`}</div></div>`,
    foot: footBar(`${seven.length} of 7`, esc(meet.name), `<button class="btn go" data-cj="back" ${BIG}>Done</button>`),
  });
  wireFolds(document);
  const again = (/** @type {string} */ m = '') => { way.save(); stay(() => sevenPage(app, d, meet, way, m)); };
  onPage({ click: (b) => {
    const { cj: k, id = '' } = b.dataset;
    if (k === 'back') return way.back();
    if (k === 'who') { const a = byId(id); if (a) runnerPage(app, d, a, { ...way, back: () => sevenPage(app, d, meet, way) }); return; }
    if (k === 'out') { d.lineup = d.lineup.filter((x) => x !== id); if (d.packLeader === id) d.packLeader = d.lineup[2] ?? null; return again(); }
    if (k === 'in' && d.lineup.length < 7 && !d.lineup.includes(id)) { d.lineup.push(id); return again(); }
    if (k === 'auto') { d.lineup = S.inOrder(d, d.roster.filter((a) => !a.injury && !isRedshirt(d, a))).slice(0, 7).map((a) => a.id); return again(`${theirs(d, 'seven')}.`); }
    if (k === 'take') { TT.takeFirst(d); return again('They earned it.'); }
    if (k === 'trial') { const x = TT.runTrial(/** @type {any} */ (d), [...bub.in, ...bub.out].map((a) => a.id)), w = x && byId(x.rows[0].id); return again(w ? `${fullName(w)} won it.` : ''); }
  } });
}

// ---------------------------------------------------------------- how to race it
/** @param {App} app @param {Dynasty} d @param {DMeet} meet @param {TC_Field} f @param {Way} way */
function planPage(app, d, meet, f, way) {
  const fc = /** @type {{ forecast?: { temp?: number } }} */ (/** @type {unknown} */ (f)).forecast ?? null, t = TC.tacOf(d), day = TC.dayOf(meet, fc), R = TC.reads(d, meet, f, fc), O = TC.others(d, f), rv = TC.rivalOf(d, f), byId = (/** @type {string} */ id) => d.roster.find((a) => a.id === id);
  const seven = d.lineup.map(byId).filter((a) => a !== undefined), marks = t.k === 'mark' || Object.values(t.jobs).some((j) => j.k === 'mark'), D = f.distance;
  const lead = [day.hilly ? 'Hilly' : day.room > 0.6 ? 'Narrow' : 'Rolling, with room', day.mud ? 'muddy' : '', day.hot ? 'hot' : ''].filter(Boolean).join(', ');
  const plans = TC.PLANS.map((p) => { const r = R[p.k]; return `<button class="plan ${t.k === p.k ? 'on' : ''}" data-cj="p" data-k="${p.k}" aria-pressed="${t.k === p.k}"><b>${esc(p.label)}</b><span>${esc(p.sub)}</span><span class="cj-r ${r.k}">${esc(r.t)}</span></button>`; }).join('');
  const pickJob = (/** @type {Member} */ a) => {
    const j = t.jobs[a.id], on = j ? `${j.k}:${j.who ?? ''}` : 'plan:', opt = (/** @type {string} */ v, /** @type {string} */ l) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(l)}</option>`;
    return `<select data-job="${a.id}" aria-label="${esc(fullName(a))}'s job">${opt('plan:', 'As the team')}${opt('own:', 'Own race')}${opt('front:', 'With the front five')}${opt('late:', 'Hold back at first')}${opt('pull:', 'Pull the others')}<optgroup label="Run with">${seven.filter((o) => o !== a).map((o) => opt(`with:${o.id}`, `Run with ${o.last}`)).join('')}</optgroup>${rv ? `<optgroup label="${esc(rv.name)}">${[1, 2, 3, 4, 5].map((n) => opt(`mark:${n}`, `Mark their ${TC.NTH[n - 1]}`)).join('')}</optgroup>` : ''}</select>`;
  };
  const jobs = `<ol class="cj-rows jobs">${seven.map((a) => `<li><button class="linkish" data-cj="who" data-id="${a.id}">${esc(shortName(a))}</button><span class="st">${starRow(S.starsOf(d, a).now)}</span><small>${esc(PERS[/** @type {keyof typeof PERS} */ (a.pers)]?.label ?? '')}</small>${pickJob(a)}</li>`).join('')}</ol>`;
  const rival = marks && rv ? `<label class="cj-l">Who to go with <select data-rival="1">${O.slice(0, 12).map((x) => `<option value="${esc(x.id)}" ${x.id === rv.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : '';
  const sh = t.shout, shout = `<p style="margin:0 0 10px">One shout to all of them. They hear it if they're near your third runner, and it only goes out if you're behind where you should be. If you coach the race yourself, you can shout first.</p><div class="chips"><button class="chip ${sh ? '' : 'on'}" data-cj="sh" data-k="">Nothing</button>${TC.SHOUT_KINDS.map((x) => `<button class="chip ${sh?.k === x.k ? 'on' : ''}" data-cj="sh" data-k="${x.k}" aria-pressed="${sh?.k === x.k}">${esc(x.label)}</button>`).join('')}</div>${sh ? `<label class="cj-l" style="margin-top:12px">When <select data-at="1">${TC.SHOUT_AT.map((x) => `<option value="${x}" ${Math.abs(x - sh.at) < 0.05 ? 'selected' : ''}>${((x * D) / 1000).toFixed(1)} km</option>`).join('')}</select></label>` : ''}`;
  const facing = facingHtml(d, f.teams);
  board(app, {
    crumbs: `${backBtn(d)}<span class="tag">${esc(meet.name)}</span>`, title: 'How you race it', head: `<p class="lead">${esc(courseFor(meet.course).name)}. ${esc(lead)}.${O.length ? ` ${esc(O[0].name)} looks like the best team.` : ''}</p>`, screen: 'cj-plan',
    body: `<div class="cj-cols">${panel('The team', `<div class="dopts cj-plans">${plans}</div>${rival}`)}<div class="cj-side">${panel('Their own jobs', jobs)}${panel('If it goes wrong', shout)}${facing ? panel('Coaches you know', facing) : ''}</div></div>`,
    foot: footBar(esc(TC.PLANS.find((p) => p.k === t.k)?.label ?? ''), Object.keys(t.jobs).length ? `${plural(Object.keys(t.jobs).length, 'job')}` : '', `<button class="btn go" data-cj="back" ${BIG}>Done</button><button class="btn" data-cj="bell">${esc(theirs(d, 'plan'))}</button>`),
  });
  const again = () => { way.save(); stay(() => planPage(app, d, meet, f, way)); };
  onPage({ click: (b) => {
    const { cj: k, id = '' } = b.dataset;
    if (k === 'back') return way.back();
    if (k === 'who') { const a = byId(id); if (a) runnerPage(app, d, a, { ...way, back: () => planPage(app, d, meet, f, way) }); return; }
    if (k === 'p') TC.setPlanKey(d, /** @type {any} */ (b.dataset.k)); else if (k === 'sh') TC.setShout(d, b.dataset.k ? { k: /** @type {any} */ (b.dataset.k), at: t.shout?.at ?? 0.45 } : null);
    else if (k === 'bell') { TC.setPlanKey(d, TC.advised(d, meet, f, fc)); t.jobs = {}; } else return;
    again();
  }, change: (s) => {
    if (s.dataset.job) { const [k, who] = s.value.split(':'); TC.setJob(d, s.dataset.job, { k: /** @type {any} */ (k), ...(who ? { who: k === 'mark' ? Number(who) : who } : {}) }); return again(); }
    if (s.dataset.rival) { t.rival = s.value; return again(); }
    if (s.dataset.at && t.shout) { t.shout.at = Number(s.value); again(); }
  } });
}

// ---------------------------------------------------------------- a word
/** @param {App} app @param {any} d @param {Way} way @param {{ t: string, k: string } | null} [said] */
export function talkPage(app, d, way, said = null) {
  const x = RT.talkPage(d);
  if (!x) return way.back();
  const a = /** @type {any} */ (x.a), wk = d.sched.at(d.wi)?.week;
  board(app, {
    crumbs: `${backBtn(d)}<span class="tag">Talk</span>${wk > 0 ? `<span>Week ${wk}</span>` : ''}`, title: esc(fullName(a)), head: `<p class="lead">${esc(yearOf(d, a))}. ${esc(x.title)}.<br>${esc(x.lead)}</p>`, screen: 'cj-talk',
    body: `<div class="cj-cols talk">${panel('What you know', `<dl class="cj-know">${x.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p class="muted" style="margin:12px 0 0">${esc(PERS[/** @type {keyof typeof PERS} */ (RT.persOf(a))]?.label ?? '')}. ${seenHtml(d, a, a.g ? { real: S_real(a) } : {})}</p>`)}
      <div class="decide"><p class="bus-q" style="margin-top:0">"${esc(x.q)}"</p>${said || x.told ? `<p class="cj-told">You asked. ${esc(said?.t ?? x.told ?? '')}</p>` : ''}<div class="dopts cj-says">${x.says.map((s) => `<button class="plan" data-cj="say" data-i="${s.i}"><b>${esc(s.say)}</b><span>${esc(s.sub)}</span></button>`).join('')}</div></div></div>`,
    foot: footBar('One talk a week', '', `<button class="btn ghost" data-cj="back">Not now</button>`),
  });
  onPage({ click: (b) => {
    if (b.dataset.cj === 'back') return way.back();
    if (b.dataset.cj !== 'say') return;
    const r = RT.answer(d, Number(b.dataset.i));
    if (!r) return;
    if (!r.open && Array.isArray(d.log)) { d.log.unshift({ s: d.season, w: wk ?? 0, text: r.t, kind: r.k }); d.log.length = Math.min(d.log.length, 60); }
    way.save();
    if (r.open) return stay(() => talkPage(app, d, way, r));
    donePage(app, d, a, r, way);
  } });
}
/** the level a kid's stars are of @type {(a: any) => number} */
let S_real = () => 0;
/** (tfTeam.js gives it, as it loads: the two would go in a circle) @param {typeof S_real} f */
export const setReal = (f) => { S_real = f; };
/** What came of it. @param {App} app @param {any} d @param {any} a @param {{ t: string, k: string }} r @param {Way} way */
function donePage(app, d, a, r, way) {
  board(app, { crumbs: backBtn(d), title: esc(fullName(a)), screen: 'cj-talk', body: `<div class="decide"><p class="${r.k === 'good' ? 'cj-good' : r.k === 'bad' ? 'cj-bad' : ''}" style="font-size:20px;margin:0">${esc(r.t)}</p></div>`, foot: footBar(esc(shortName(a)), r.k === 'good' ? 'It helped' : r.k === 'bad' ? 'It didn\'t help' : '', `<button class="btn go" data-cj="back" ${BIG}>Back to the week</button>`) });
  onPage({ click: (b) => { if (b.dataset.cj === 'back') way.back(); } });
}

// ---------------------------------------------------------------- one of yours
/** A mark in an event. @param {any} d @param {number | string} ev @param {number | null | undefined} v */
const mark = (d, ev, v) => (v == null ? '' : isNaN(Number(ev)) ? fmtTime(v, 2) : markText(Number(ev), v, { tier: d.tier }));
/** Their years. @param {any} d @param {any} a */
function yearsPanel(d, a) {
  const L = /** @type {import('../game/seasonStats.js').YearRow[]} */ (a.ys ?? []);
  if (!L.length) return '';
  const rows = [...L].reverse().map((y) => {
    const best = Object.entries(y.b ?? {}).slice(0, 5).map(([ev, v]) => `${evName(ev)} ${mark(d, ev, v)}`).join(', '), laps = [y.l ? `Last lap ${y.l[0].toFixed(1)} in the ${eventName(y.l[1]).replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}` : '', y.k ? `Last km ${fmtTime(y.k, 0)}` : ''].filter(Boolean).join('. ');
    return `<tr><td class="pl">S${y.s}</td><td>${plural(y.r, 'race')}${y.w ? `, ${plural(y.w, 'win')}` : ''}${y.t && !y.w ? `, best ${ordinal(y.t)}` : ''}${y.n ? `<br><small class="muted">${plural(y.n, 'workout')}, ${y.g ?? 0} good</small>` : ''}</td><td><small>${esc([best, laps].filter(Boolean).join('. '))}</small></td></tr>`;
  }).join('');
  return panel('Year by year', tableHtml(['', 'Races', 'Best'], rows, 'res'));
}
/** This season's races, and how they sat with how good they are. @param {any} d @param {any} a */
function seasonPanel(d, a) {
  /** @type {{ meet: string, ev: string, place: number, of: number, t: string, pr: boolean, ll?: number }[]} */
  let L;
  if (a.th) L = a.th.filter((/** @type {any} */ h) => h.s === d.season).map((/** @type {any} */ h) => ({ meet: h.meet, ev: h.track ? eventName(h.event) : `${(h.dist / 1000).toFixed(h.dist % 1000 ? 1 : 0)} km`, place: h.place, of: h.of, t: fmtTime(h.time, h.track ? 2 : 1), pr: !!h.pr, ll: h.ll }));
  else L = d.history.filter((/** @type {any} */ h) => h.s === d.season).flatMap((/** @type {any} */ h) => (h.rows ?? []).filter((/** @type {any} */ r) => String(r.id).split('+').includes(a.id)).map((/** @type {any} */ r) => ({ meet: h.meet, ev: evName(r.ev), place: r.place, of: r.of, t: mark(d, r.ev, r.time ?? r.mark), pr: !!r.pr })));
  if (!L.length) return '';
  const rows = L.slice(-10).reverse().map((r) => `<tr><td>${esc(r.meet)}<br><small class="muted">${esc(r.ev)}${r.ll ? `, last lap ${r.ll.toFixed(1)}` : ''}</small></td><td class="r num">${esc(r.t)}${r.pr ? ' <span class="tag green">PR</span>' : ''}</td><td class="r">${r.place ? `${ordinal(r.place)} of ${r.of}` : ''}</td></tr>`).join('');
  const last = d.roster.map((/** @type {any} */ m) => ({ m, l: m.ys?.find((/** @type {any} */ y) => y.s === d.season)?.k ?? 0 })).filter((/** @type {any} */ x) => x.l).sort((/** @type {any} */ x, /** @type {any} */ y) => x.l - y.l), at = last.findIndex((/** @type {any} */ x) => x.m === a);
  return panel('This season', `${tableHtml(['Meet', [a.g ? 'Mark' : 'Time', 'class="r"'], ['Place', 'class="r"']], rows, 'res')}${at >= 0 && last.length > 2 ? `<p style="margin:10px 0 0">Last kilometer: ${at ? `${ordinal(at + 1)} fastest` : 'the fastest'} on the team.</p>` : ''}`);
}
/** @param {any} a */
function worksPanel(a) {
  const L = /** @type {import('../game/seasonStats.js').Work[]} */ (a.wl ?? []);
  if (!L.length) return '';
  const how = { 1: '<span class="tag green">Good</span>', 0: '', '-1': '<span class="tag red">Faded</span>' };
  return `<div class="frows">${foldRow('cj-works', 'Workouts', `${L.length}`, tableHtml(['Week', 'Session', ['Average', 'class="r"'], ''], [...L].reverse().map(([, w, k, v, g]) => `<tr><td class="pl">${w > 0 ? w : 'Su'}</td><td>${esc(SESSIONS[/** @type {keyof typeof SESSIONS} */ (k)]?.label ?? k)}</td><td class="r num">${fmtTime(v, v < 100 ? 1 : 0)}</td><td>${how[/** @type {0} */ (g)] ?? ''}</td></tr>`).join(''), 'res'))}</div>`;
}
/** One of yours. more: more of the page, its papers; up: once it's drawn; on, change: what's pressed or picked in it. @param {App} app @param {any} d @param {any} a @param {Way} way @param {{ more?: () => string, up?: () => void, on?: (b: HTMLElement, again: () => void) => boolean | void, change?: (t: HTMLInputElement, again: () => void) => void }} [o] */
export function runnerPage(app, d, a, way, o = {}, fresh = true) {
  const evs = /** @type {(number | 'xc')[]} */ (a.g ? [...new Set([a.ev, ...a.evs])].slice(0, 5) : ['xc', ...eventsOf(d, a).slice(0, 3)]), P = progress(d, a, evs), F = a.sex === 'F', can = RT.canTalk(d) && RT.rested(d, a) && !a.injury;
  const real = a.g ? { real: S_real(a) } : {}, st = S.starsOf(d, a, real);
  const bars = P.map((x) => `<div class="cj-ev"><div class="h"><b>${x.ev === 'xc' ? 'Cross country' : esc(evName(x.ev))}</b><span class="${x.pace}">${PACE[x.pace]}</span></div><div class="cj-bar" role="img" aria-label="${PACE[x.pace]}"><i style="width:${(x.could * 100).toFixed(0)}%"></i><b class="${x.pace}" style="width:${(x.bar * 100).toFixed(0)}%"></b></div><p>${esc(x.why)}</p></div>`).join('');
  const reads = `<table class="res cj-read"><tbody>${read(d, a).map((r) => `<tr><td>${esc(r.what)}</td><td>${starRow(r.now)}</td><td class="r"><span class="tag${r.trend === 'Up' ? ' green' : r.trend === 'Down' ? ' red' : ''}">${r.trend}</span></td></tr>`).join('')}</tbody></table>`;
  const asPin = (/** @type {string} */ h, /** @type {string} */ part, c = '') => h.replace(/class="(panel|frows)(?=[ "])/g, (_, k) => `data-part="${part}" class="pin${c}${k === 'frows' ? ' frows' : ''}`), year = seasonPanel(d, a) + yearsPanel(d, a) + worksPanel(a);
  board(app, {
    crumbs: `${backBtn(d)}<span class="tag">${a.g ? 'Athlete' : 'Runner'}</span>`, title: esc(fullName(a)), screen: 'cj-runner',
    head: `<p class="lead"><span class="big-sst on-dark">${starRow(st.now, st.pot, S.SURE[st.sure])}</span><br>${esc(yearOf(d, a))}, ${esc(PERS[/** @type {keyof typeof PERS} */ (RT.persOf(a))]?.label.toLowerCase() ?? '')}. ${[`You're still guessing.`, `You have a fair idea of ${F ? 'her' : 'him'}.`, `You know ${F ? 'her' : 'him'} well.`][st.sure]}</p>`,
    parts: [['now', 'Now'], ...(o.more ? [/** @type {const} */ (['know', 'What you know'])] : []), ...(year ? [/** @type {const} */ (['races', 'Races'])] : [])], start: fresh,
    body: cols('c-2', [`${asPin(panel(`How ${F ? 'she' : 'he'}'s coming along`, bars), 'now')}${asPin(panel(esc(theirs(d, 'read', a)), reads), 'now', ' b')}${asPin(year, 'races')}`, `${o.more?.() ?? ''}`]),
    foot: footBar(esc(shortName(a)), a.injury ? `Hurt, ${plural(a.injury, 'week')}` : a.sore ? `Sore ${esc(a.sore)}` : '', `<button class="btn go" data-cj="back" ${BIG}>Done</button>${can ? '<button class="btn" data-cj="talk">Talk</button>' : ''}`),
  });
  wireFolds(document); o.up?.();
  const again = () => stay(() => runnerPage(app, d, a, way, o, false));
  onPage({ click: (b) => {
    if (b.dataset.cj === 'back') return way.back();
    if (b.dataset.cj === 'talk') { if (RT.talkTo(d, a.id)) { way.save(); talkPage(app, d, { ...way, back: () => runnerPage(app, d, a, way, o) }); } else app.toast('You\'ve started this week\'s talk with somebody else.'); return; }
    o.on?.(b, again);
  }, change: (t) => o.change?.(t, again) });
}

// ---------------------------------------------------------------- the program's best ever
/** @param {any} d @param {number} [n] */
export function bestEver(d, n = 40) {
  const T = topOf(d), L = Object.entries(T).filter(([, x]) => x.length > 0);
  if (!L.length) return '';
  const part = (/** @type {string} */ k) => (k.startsWith('xc:') ? 3 : k.startsWith('i:') ? 2 : 1);
  const name = (/** @type {string} */ k) => { if (k.startsWith('xc:')) { const [, c, D] = k.split(':'); return `${courseById(c)?.name ?? 'A course'}, ${(Number(D) / 1000).toFixed(Number(D) % 1000 ? 1 : 0)} km`; } return `${evName(evOf(k))}${k.startsWith('i:') ? ', indoors' : ''}`; };
  const no = (/** @type {string} */ k) => { const e = Number(evOf(k)); return isNaN(e) ? 1e6 : e; };
  return L.sort(([a], [b]) => part(a) - part(b) || no(a) - no(b)).slice(0, n).map(([k, x]) => foldRow(`cj-top-${k.replace(/\W/g, '-')}`, esc(name(k)), `${esc(k.startsWith('xc:') ? fmtTime(x[0][0], 1) : mark(d, evOf(k), x[0][0]))}, ${esc(x[0][1])}`,
    tableHtml(['', 'Name', ['Mark', 'class="r"'], ['Season', 'class="r"']], x.map((r, i) => `<tr${d.roster.some((/** @type {any} */ m) => m.id === r[3]) ? ' class="me"' : ''}><td class="pl">${i + 1}</td><td>${esc(r[1])}</td><td class="r num">${esc(k.startsWith('xc:') ? fmtTime(r[0], 1) : mark(d, evOf(k), r[0]))}</td><td class="r">${r[2]}</td></tr>`).join(''), 'res'))).join('');
}
