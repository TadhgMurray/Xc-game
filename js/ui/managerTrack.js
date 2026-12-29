// Team manager screens for the rest of the year: the track week's entries (events, relays,
// rest), meet day (each race watched or simulated), the end of the indoor and outdoor
// seasons, and the panels for honors, program records, rival programs and the lists.

import { cashLine, nilButton, onProgram, programBody } from './program.js';
import { scoutPanel, notesHtml } from './scouting.js';
import { ballotHtml, coachLine } from './hall.js';
import { listed } from '../game/scout.js';
import { hasBudget } from '../game/upgrades.js';
import { esc, fmtTime, ordinal } from '../util.js';
import { eventName, courseById } from '../data/courses.js';
import { EVENTS } from '../data/events.js';
import { ATTRS } from '../sim/athlete.js';
import * as D from '../game/manager.js';
import * as PCU from './proClub.js';
import * as TM from '../game/managerTrack.js';
import * as T from '../game/track.js';
import { restText } from '../game/meetClock.js';
import * as TK from '../game/trackTalk.js';
import { slower } from './careerTrack.js';
import { looks } from '../game/seen.js';
import { runTrial, trialNow } from '../game/timeTrial.js';
import { partHtml, seenHtml } from './seen.js';
import * as CR from '../game/careerRelay.js';
import * as CO from '../game/coaching.js';
import { DIVISIONS as SCHOOL_DIVS, CONFERENCES, facilitiesLabel, gradeLabel } from '../game/programs.js';
import { factsRow } from './facts.js';
import { runRace } from './raceScreen.js';
import { onPage, q, logHtml, or, plural, BIG, bandPage, panel, tableHtml } from './pageKit.js';
import { digestHtml, foldRow } from './digest.js';
import { results } from './results.js';
import { runOut, runOutAll } from './runOut.js';
import { seasonRows } from './seasons.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Dynasty} Dynasty */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {NonNullable<ReturnType<typeof D.byId>>} Ath */
/** @typedef {import('../game/manager.js').DMeet} Meet */
/** @typedef {import('../game/managerTrack.js').Slot} Race */
/** @typedef {{ races: Race[], why: Record<string, string | undefined> }} Entries */
/** @typedef {import('../game/managerTrack.js').MeetDay} MeetNow */
/** @typedef {import('../game/manager.js').Result} Hist */

const { fullName, shortName } = D;
const EV = /** @type {Record<string, { short: string } | undefined>} */ (EVENTS);
const WHY = /** @type {Record<string, string | undefined>} */ (TM.WHY);
const PART_NAME = /** @type {Record<string, string | undefined>} */ (TM.PART_NAME);
/** in the order they're run */
const PARTS = ['xc', 'indoor', 'outdoor'];
const evShort = (/** @type {number | string | undefined} */ ev) => EV[String(ev)]?.short ?? eventName(String(ev));
const raceLabel = (/** @type {Race} */ r) => (r.relay !== undefined ? CR.relayName(r.relay) : eventName(r.ev));
const who = (/** @type {Dynasty} */ d, /** @type {string} */ id) => D.byId(d, id) ?? { first: '?', last: '' };
const SM = 'margin:0 0 4px;font-size:14px';
/** @type {Record<string, string>} */
const PART_WORD = { indoor: 'Indoor season', outdoor: 'Outdoor track', xc: 'Cross country' };
/** @param {Dynasty} d */
export const partWord = (d) => PART_WORD[TM.partOf(d)];

/** @param {Dynasty} d @param {Meet} meet */
function holds(d, meet) {
  const evs = /** @type {number[]} */ (meet.offer ?? T.meetEvents(meet, d.sex) ?? TM.eventChoices(d));
  const relays = /** @type {string[] | undefined} */ (meet.relays);
  return `${evs.map(evShort).join(', ')}${relays?.length ? `; relays: ${relays.map(CR.relayShort).join(', ')}` : ''}`;
}
/** @param {Meet} meet */
function meetTags(meet) {
  let kind = '';
  if (meet.champ) kind = ' <span class="tag red">Championship</span>'; else if (meet.big && !meet.invite) kind = ' <span class="tag">Invitational</span>';
  return `${kind}${meet.needs ? ' <span class="tag">Qualifiers only</span>' : ''}${meet.invite ? ' <span class="tag">Invitation only</span>' : ''}`;
}
/** @param {Dynasty} d @param {Meet | null} meet @param {boolean} _raceWeek @param {boolean} skipped */
export function trackWeekCard(d, meet, _raceWeek, skipped) {
  if (!meet) return `<h3>Training week</h3><p class="muted" style="margin:4px 0 0">${nextMeetLine(d)}</p>`;
  return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(T.venueName(meet))}. ${esc(holds(d, meet))}.${meetTags(meet)}</p>${skipped ? `<p class="muted" style="margin:4px 0 0">${meet.needs ? 'Nobody qualified.' : 'Nobody entered.'} A training week.</p>` : ''}`;
}
/** @param {Dynasty} d */
const nextMeet = (d) => d.sched.slice(d.wi + 1).flatMap((x) => (x.type === 'meet' ? [x] : [])).at(0);
/** @param {Dynasty} d */
export function nextMeetLine(d) { const nx = nextMeet(d); return nx ? `Next meet: ${nx.meet.name}, week ${nx.week}.` : 'No more meets.'; }
/** @param {Dynasty} d @returns {Meet | null} */
export function entryMeet(d) { const e = D.current(d); return e?.type === 'meet' ? e.meet : nextMeet(d)?.meet ?? null; }

/** @param {Dynasty} d @param {Meet} meet @param {Entries} en */
function relayPickers(d, meet, en) {
  const pool = d.roster.filter((/** @type {Ath} */ a) => !(a.injury > 0) && !TM.isRedshirt(d, a) && !TM.resting(d, a));
  return (meet.relays ?? []).map((/** @type {string} */ key) => {
    const r = en.races.find((x) => x.relay === key), legs = TM.relayLegs(key), cur = r?.ids ?? TM.relaySquad(d, key) ?? [];
    const leg = (/** @type {number} */ m, /** @type {number} */ i) => `<label><span>Leg ${i + 1}, ${m} m</span><select data-rleg="${key}:${i}" aria-label="${esc(CR.relayShort(key))} leg ${i + 1}">${pool.map((/** @type {Ath} */ a) => `<option value="${a.id}" ${cur[i] === a.id ? 'selected' : ''}>${esc(shortName(a))}</option>`).join('')}</select></label>`;
    return { out: !r && !!meet.needs, html: `<div class="mt-relay"><span class="label">${esc(CR.relayName(key))}${!r && meet.needs ? ', not qualified' : ''}</span><div class="mt-legs">${legs.map(leg).join('')}</div></div>` };
  });
}
/** @param {Dynasty} d @param {Meet | null} meet @param {Entries} en */
const runnerRow = (d, meet, en) => (/** @type {Ath} */ a) => {
  const mine = TM.eventsOf(d, a), ins = en.races.flatMap((r) => (r.relay === undefined && r.ids.includes(a.id) ? [Number(r.ev)] : [])), why = en.why[a.id];
  let st = '';
  const outs = meet ? mine.filter((/** @type {number} */ ev) => TM.scratched(d, a.id, ev)) : [];
  const mark = (/** @type {number} */ ev, /** @type {boolean} */ out) => `<button class="tag mt-in${out ? '' : ' green'}" data-tscr="${a.id}:${ev}" title="${out ? 'Put them back in' : 'Scratch them from'} the ${esc(evShort(ev))}">${esc(evShort(ev))}${out ? ' scratched' : ' ×'}</button>`;
  if (ins.length || outs.length) st = [...ins.map((ev) => mark(ev, false)), ...outs.map((/** @type {number} */ ev) => mark(ev, true))].join(' '); else if (why) st = `<span class="tag">${esc(WHY[why] ?? 'Out')}</span>`;
  const P = meet ? TM.runnerDay(d, meet, en, a.id) : [], clock = meet ? T.clockOf(d, meet, en.races.map((r) => r.relay ?? r.ev ?? 0)) : String, day = meet && P.length > 1 ? `<small class="muted mt-day">${P.map((x) => `${esc(evShort(x.ev))} ${clock(x.at)}${x.gap == null ? '' : `, ${restText(x.gap)} later, ${slower(x.cost)}`}`).join('. ')}.</small>` : '';
  const rest = meet && !(a.injury > 0) && !TM.isRedshirt(d, a) ? `<button class="btn small ghost mt-rest" data-trest="${a.id}">${TM.resting(d, a) ? 'Race them' : 'Rest'}</button>` : '';
  const chips = TM.eventChoices(d).map((/** @type {number} */ ev) => { const i = mine.indexOf(ev); return `<button class="chip ${i >= 0 ? 'on' : ''}" data-tev="${a.id}:${ev}" aria-pressed="${i >= 0}">${esc(evShort(ev))}${i === 0 && mine.length > 1 ? ' ★' : ''}</button>`; }).join('');
  return `<li><div class="mt-r-h"><button class="linkish" data-ath="${a.id}">${esc(fullName(a))}</button><small>${esc(TM.yrText(d, a, D.yrLabel))} ${seenHtml(d, a)}</small>${st}${rest}</div><div class="chips small">${chips}</div>${day}</li>`;
};
/** @param {Dynasty} d */
export function entriesPanel(d) {
  const meet = entryMeet(d), en = /** @type {Entries} */ (meet ? TM.meetEntries(d, meet) : { races: [], why: {} });
  let rule = 'three per team in an event';
  if (meet) { const n = TM.perEvent(d, meet); rule = n >= 99 ? 'everyone who qualified can run' : `${n === 3 ? 'three' : 'four'} per team in an event, best suited first`; }
  const all = [...d.roster].sort((/** @type {Ath} */ x, /** @type {Ath} */ y) => looks(d, y) - looks(d, x)), row = runnerRow(d, meet, en);
  // (at a meet you have to qualify for, those who did come first and the rest are behind a row)
  const not = meet?.needs ? all.filter((/** @type {Ath} */ a) => en.why[a.id] === 'dnq') : [], rows = all.filter((/** @type {Ath} */ a) => !not.includes(a));
  const rel = meet ? relayPickers(d, meet, en) : [], relOut = rel.filter((r) => r.out), dnq = [...(not.length ? [plural(not.length, 'runner')] : []), ...(relOut.length ? [plural(relOut.length, 'relay')] : [])].join(', ');
  return `<div class="panel mt-entries"><div class="fc-h"><h3>Events and entries</h3>${meet ? `<span class="muted" style="font-size:14px">${esc(meet.name)}</span>` : ''}</div><p class="muted mt-rule">${d.tier === 'hs' ? 'Up to four events each. ' : ''}${meet && !meet.double && !meet.needs ? 'A second event here takes the time for it. ' : ''}The closer together two races are, the slower the second. ${rule.replace(/^./, (x) => x.toUpperCase())}.${meet ? ' Tap a green tag to scratch them from that race.' : ''}</p>${rows.length ? `<ul class="mt-runners">${rows.map(row).join('')}</ul>` : ''}${meet && !meet.needs ? trialHtml(d) : ''}${rel.filter((r) => !r.out).map((r) => r.html).join('')}${dnq ? foldRow('mt-dnq', 'Not qualified', dnq, `<ul class="mt-runners">${not.map(row).join('')}</ul>${relOut.map((r) => r.html).join('')}`) : ''}</div>`;
}
/** A time trial on Wednesday, for the events more of them run than can go: the first five. @param {Dynasty} d */
function trialHtml(d) {
  const t = trialNow(d), name = (/** @type {string} */ id) => D.byId(d, id)?.last ?? '';
  if (t) return t.ev === 'xc' ? '' : `<p class="muted" style="margin:12px 0 0">Wednesday's ${esc(eventName(t.ev))}: ${t.rows.map((r) => `${esc(name(r.id))} ${fmtTime(r.v, 2)}`).join(', ')}.</p>`;
  const evs = trialEvents(d);
  return evs.length ? `<div class="mt-trial"><span class="label">Time trial on Wednesday</span><div class="chips">${evs.map((e) => `<button class="chip" data-ttr="${e.ev}">${esc(eventName(e.ev))}</button>`).join('')}</div></div>` : '';
}
/** @param {Dynasty} d */
function trialEvents(d) {
  const on = d.roster.filter((a) => !a.injury && !TM.isRedshirt(d, a)), evs = [...new Set(on.flatMap((a) => TM.eventsOf(d, a)))].sort((x, y) => x - y);
  return evs.map((ev) => ({ ev, ids: on.filter((a) => TM.eventsOf(d, a).includes(ev)).sort((x, y) => looks(d, y) - looks(d, x)).slice(0, 5).map((a) => a.id) })).filter((e) => e.ids.length > 3).slice(0, 5);
}
/** @param {Dynasty} d @param {HTMLElement} b */
export function onEntryClick(d, b) {
  if (b.dataset.ttr) { const e = trialEvents(d).find((x) => String(x.ev) === b.dataset.ttr); if (e) runTrial(/** @type {any} */ (d), e.ids, e.ev, 3); return true; }
  const { tev, trest, tscr } = b.dataset;
  if (tscr) { const [id, ev] = tscr.split(':'); TM.toggleScratch(d, id, +ev); return true; }
  if (tev) { const [id, ev] = tev.split(':'), a = D.byId(d, id); if (a) TM.toggleEvent(d, a, +ev); return true; }
  if (trest) { TM.setResting(d, trest, !TM.resting(d, D.rosterAth(d, trest))); return true; }
  return false;
}
/** @param {Dynasty} d @param {HTMLInputElement} t */
export function onEntryChange(d, t) {
  if (!t.dataset.rleg) return false;
  const [key, leg] = t.dataset.rleg.split(':');
  TM.setRelayLeg(d, key, +leg, t.value);
  return true;
}

// ---------------------------------------------------------------- meet day
/** A race of the meet, the next one (up) with its buttons. @param {Dynasty} d @param {MeetNow} tm @param {(at: number) => string} clock @param {Race | undefined} up */
const raceCard = (d, tm, clock, up) => (/** @type {{ r: Race, at: number }} */ { r, at }) => {
  const dn = tm.done[r.k];
  const names = r.relay
    ? r.ids.map((id, i) => `${esc(shortName(who(d, id)))} <small class="muted">${TM.relayLegs(r.relay)[i]}</small>`).join(', ')
    : r.ids.map((id) => esc(fullName(who(d, id)))).join(', ');
  let res = '';
  if (dn && r.relay) res = dn.place ? `${ordinal(dn.place)} of ${dn.of} in ${fmtTime(dn.time ?? 0, 2)}` : 'Did not finish';
  else if (dn) res = (dn.rows ?? []).map((x) => `${esc(shortName(who(d, x.id)))} ${ordinal(x.place)}, ${fmtTime(x.time, 2)}${x.pr ? ' <b class="pr">PR</b>' : ''}`).join('<br>') || 'Nobody finished';
  const btns = r === up ? `<button class="btn go" data-watch="${esc(r.k)}">Watch</button> <button class="btn" data-sim="${esc(r.k)}">Simulate</button>` : '';
  return `<li class="${dn ? 'done' : r === up ? 'up' : ''}"><span class="wk">${esc(clock(at))}</span><span class="t"><b>${esc(raceLabel(r))}</b><small>${names}</small></span><span class="rs">${dn ? res : btns}</span></li>`;
};
/** A word with one of those who ran the last race. @param {Dynasty} d */
export function talkCard(d) {
  const x = TK.talkNow(d);
  if (!x) return '';
  const { a, one: o } = x, pers = CO.PERS[/** @type {keyof typeof CO.PERS} */ (a.pers)]?.label.toLowerCase();
  const others = x.list.length > 1 ? `<div class="chips small tk-who">${x.list.map((y) => `<button class="chip ${y.i === x.i ? 'on' : ''}" data-tkwho="${y.i}" aria-pressed="${y.i === x.i}">${esc(shortName(y.a))}</button>`).join('')}</div>` : '';
  return `<div class="decide tk" id="talk"><span class="label">A word with</span>${others}<p><b>${esc(fullName(a))}</b> <span class="muted">${esc([pers, `${ordinal(o.place)} in ${fmtTime(o.time, 2)}`, x.rest && `runs again in ${x.rest}`].filter(Boolean).join(', '))}</span></p><p class="bus-q">"${esc(o.q)}"</p><div class="dopts three">${x.says.map((s) => `<button class="plan" data-tk="${s.k}"><b>${esc(s.say)}</b><span>${esc(s.sub)}</span></button>`).join('')}</div></div>`;
}
/** @param {Dynasty} d @param {Meet} meet @param {MeetNow} tm @returns {import('./facts.js').Fact | null} */
function pointsFact(d, meet, tm) {
  if (!meet.champ || !Object.keys(tm.pts).length) return null;
  const pts = Object.entries(tm.pts).flatMap(([id, n]) => (n === undefined ? [] : [/** @type {const} */ ([id, n])])).sort((x, y) => y[1] - x[1]);
  const i = pts.findIndex(([id]) => id === d.team.id);
  return ['Distance points', i >= 0 ? `${ordinal(i + 1)}, ${pts[i][1]}` : 'None yet'];
}
/** a race of the meet, or null (nobody to run it) and it is done @param {Dynasty} d @param {Meet} meet @param {MeetNow} tm @param {string} k */
const buildOne = (d, meet, tm, k) => { const race = TM.buildRace(d, meet, k); if (!race) tm.done[k] = { rows: [] }; return race; };
/** the races left, run by the computer behind the card and recorded, what they say put in the log
 * @param {App} app @param {Dynasty} d @param {Meet} meet @param {MeetNow} tm @param {Line[]} log */
const runRest = (app, d, meet, tm, log) => runOutAll(app, tm.races.filter((r) => !tm.done[r.k]).map((r) => () => buildOne(d, meet, tm, r.k)), 0.4,
  (race) => { log.push(...TM.recordRace(d, meet, race)); });
/** the whole meet run by the computer, as TM.simMeet runs it, with the page its turns @param {App} app @param {Dynasty} d @param {Meet} meet @returns {Promise<Line[]>} */
export async function simMeet(app, d, meet) {
  /** @type {Line[]} */
  const log = [];
  await runRest(app, d, meet, TM.beginMeet(d, meet), log);
  return [...TM.finishMeet(d, meet), ...log];
}
/** @param {App} app @param {Dynasty} d @param {{ lines0?: Line[], done: (lines: Line[], st: string) => void }} o */
export function meetDay(app, d, { lines0 = [], done }) {
  const e = D.current(d), meet = D.meetOf(e);
  if (!meet) throw new Error('meet day on a training week');
  const tm = TM.meetNow(d) ?? TM.beginMeet(d, meet), log = (tm.log ??= []), L = TK.inOrder(d, meet, tm), left = L.filter((x) => !tm.done[x.r.k]);
  const clock = T.clockOf(d, meet, tm.races.map((r) => r.relay ?? r.ev ?? 0));
  const btn = left.length ? '<button class="btn" data-x="rest">Simulate the rest</button>' : `<button class="btn go" data-x="finish" ${BIG}>Finish the meet</button>`;
  bandPage(app, {
    crumbs: `<span class="tag">Meet day</span><span>${esc(partWord(d))}, week ${e.week}</span>`, title: esc(meet.name),
    head: factsRow([['Venue', T.venueName(meet)], ['Races', `${tm.races.length - left.length} of ${tm.races.length} run`], pointsFact(d, meet, tm)]),
    style: 'display:grid;gap:18px;max-width:900px', screen: 'mgr-meet',
    body: `${talkCard(d)}${tm.races.length ? `<ul class="sched mt-races">${L.map(raceCard(d, tm, clock, left[0]?.r)).join('')}</ul>` : '<p>Nobody is racing.</p>'}${log.length ? panel('So far', logHtml(log)) : ''}<div class="btn-row">${btn}</div>`,
  });
  const again = () => meetDay(app, d, { lines0, done });
  /** @type {WeakSet<object>} */
  const saved = new WeakSet();
  const rec = (/** @type {NonNullable<ReturnType<typeof TM.buildRace>>} */ race) => {
    if (saved.has(race)) return;
    saved.add(race); log.push(...TM.recordRace(d, meet, race)); TK.afterRace(d, meet, race); D.saveDynasty(d);
  };
  const after = (/** @type {NonNullable<ReturnType<typeof TM.buildRace>>} */ race) => { rec(race); again(); };
  const build = (/** @type {string} */ k) => buildOne(d, meet, tm, k);
  const on = { mode: /** @type {const} */ ('manager'), myTeam: d.team.id, continueLabel: 'Back to the meet' };
  onPage({ click: (b) => {
    if (b.dataset.tkwho) { TK.turnTo(d, +b.dataset.tkwho); return again(); }
    if (b.dataset.tk) { const l = TK.say(d, b.dataset.tk); if (l) log.push(l); D.saveDynasty(d); return again(); }
    const k = b.dataset.watch ?? b.dataset.sim;
    if (k || b.dataset.x) TK.walkOn(d);
    if (k) {
      const race = build(k);
      if (!race) return again();
      if (b.dataset.watch) return runRace(app, { race, ...on, onEnd: () => rec(race), onDone: () => after(race), onQuit: () => { void runOut(app, race).then(() => after(race)); } });
      void runOut(app, race).then(() => { rec(race); results(app, race, { ...on, onContinue: () => after(race) }); });
      return;
    }
    if (b.dataset.x === 'rest') {
      void runRest(app, d, meet, tm, log).then(() => { D.saveDynasty(d); again(); });
      return;
    }
    if (b.dataset.x === 'finish') { const lines = [...TM.finishMeet(d, meet), ...log, ...lines0], st = D.nextWeek(d); D.saveDynasty(d); done(lines, st); }
  } });
}

// ---------------------------------------------------------------- the end of a track season
/** @param {import('../game/manager.js').Honor[]} hon */
const honorsHtml = (hon) => (hon.length ? panel('Honors', `<ul class="mt-hon">${hon.map((h) => `<li>${esc(TM.honorText(h))}</li>`).join('')}</ul>`) : '');
/** @typedef {ReturnType<typeof TM.recordList>[number]} Rec */
/** @param {Rec[]} recs */
const recsHtml = (recs) => (recs.length ? `<ul class="mt-hon">${recs.map((r) => `<li>${esc(r.label)}: <b class="num">${fmtTime(r.time, 2)}</b>, ${esc(r.name)}</li>`).join('')}</ul>` : '<p class="muted">None broken.</p>');
/** A track meet's best result: the best placed runner, or a relay that placed higher. @param {Hist} h */
export function bestResult({ top, relay }) {
  if (relay && (!top || relay.place < top.place)) return `${esc(CR.relayShort(relay.key))} (${ordinal(relay.place)})`;
  return top ? `${esc(top.name)}, ${esc(evShort(top.ev))} (${ordinal(top.place)})` : '—';
}
/** @param {Hist[]} rows */
export const trackMeets = (rows) => tableHtml([['Wk', 'class="nar"'], 'Meet', ['Points', 'class="r"'], 'Best result'], rows.map((h) => `<tr><td class="nar">${h.week}</td><td>${esc(h.meet)}</td><td class="r">${h.teamPlace ? `${ordinal(h.teamPlace)} / ${h.of}` : '—'}</td><td>${bestResult(h)}</td></tr>`).join(''), 'res');
/** @param {Hist[]} rows */
export const xcMeets = (rows) => tableHtml([['Wk', 'class="nar"'], 'Meet', ['Course', 'class="opt"'], ['Team', 'class="r"'], ['Score', 'class="r nar"'], 'First runner'], rows.map((h) => `<tr><td class="nar">${h.week}</td><td>${esc(h.meet)}</td><td class="opt">${esc(courseById(h.course)?.name)}</td><td class="r">${h.teamPlace ? `${ordinal(h.teamPlace)} / ${h.of}` : '—'}${h.score == null ? '' : `<small class="muted nar-in">${h.score} points</small>`}</td><td class="r nar">${h.score ?? '—'}</td><td>${h.top ? `${esc(h.top.name)} (${ordinal(h.top.place)})` : '—'}</td></tr>`).join(''), 'res');
/** The parts of a season that are over (this season's: the ones before the one being run). @param {Dynasty} d @param {number} s */
function doneIn(d, s) {
  const over = d.hist?.some((h) => h.s === s), now = PARTS.indexOf(TM.partOf(d));
  return PARTS.map((part, i) => ({ part, rows: over || i < now ? d.history.filter((h) => h.s === s && (h.track ? h.part ?? 'outdoor' : 'xc') === part) : [] })).filter((x) => x.rows.length);
}
/** Every season's results, to open again. @param {Dynasty} d @param {(h: NonNullable<Dynasty['hist']>[number]) => string} line what a finished one came to */
export function seasonsPanel(d, line) {
  const rows = (d.hist ?? []).map((h) => ({ s: h.s, peek: line(h) }));
  if (!rows.some((r) => r.s === d.season) && doneIn(d, d.season).length) rows.push({ s: d.season, peek: 'So far' });
  return panel('Seasons', rows.length ? seasonRows(`d${d.seed}`, rows, (s) => seasonHtml(d, s)) : '<p class="muted">First season.</p>');
}
/** @param {Dynasty} d @param {number} s */
export function seasonHtml(d, s) {
  const h = d.hist?.find((x) => x.s === s);
  return `${h ? `<p style="margin:0"><span class="tag${h.met ? ' green' : ''}">Goal ${h.met ? 'met' : 'missed'}</span> ${esc(h.goal)}</p>` : ''}
    ${doneIn(d, s).map(({ part, rows }) => panel(PART_NAME[part] ?? part, part === 'xc' ? xcMeets(rows) : trackMeets(rows)) + honorsHtml(TM.honorsFor(d, s, part))).join('')}`;
}
/** @param {App} app @param {Dynasty} d @param {Flash | null | undefined} flash @param {{ offseason: () => void, start: (part: import('../game/manager.js').Part) => void }} o */
export function partEnd(app, d, flash, { offseason, start }) {
  const part = TM.partOf(d); TM.closePart(d); D.saveDynasty(d);
  const rows = d.history.filter((h) => h.s === d.season && h.track && h.part === part);
  const hon = TM.honorsFor(d, d.season, part), recs = TM.recordList(d).filter((r) => r.s === d.season && r.part === part);
  const prs = rows.reduce((s, h) => s + (h.prs ?? 0), 0), canOut = part === 'indoor';
  const tbl = trackMeets(rows);
  bandPage(app, {
    crumbs: `<button class="btn ghost small" id="m-menu">← Menu</button><span class="tag">Season ${d.season}</span>`,
    title: canOut ? 'Indoor season over' : 'Track season over',
    head: `<p class="lead">${plural(rows.length, 'meet')}, ${plural(prs, 'PR')}${recs.length ? `, ${plural(recs.length, 'program record')}` : ''}.</p>`,
    style: 'display:grid;gap:22px', screen: 'mgr-partend',
    body: `${tbl}${flash ? digestHtml(flash, 'Everything from this meet') : ''}<div class="grid2" style="align-items:start">${honorsHtml(hon)}${panel('Program records', recsHtml(recs))}</div><div class="btn-row">${canOut ? `<button class="btn go" data-x="outdoor" ${BIG}>Outdoor season</button>` : ''}<button class="btn ${canOut ? '' : 'go'}" data-x="off" ${canOut ? '' : BIG}>${d.tier === 'pro' ? 'Contracts and signings' : 'Graduation and recruiting'}</button></div>`,
  });
  /** @type {HTMLElement} */ (q('#m-menu')).onclick = (e) => { e.stopPropagation(); app.home(); };
  onPage({ sel: '[data-x]', click: (b) => (b.dataset.x === 'outdoor' ? start('outdoor') : offseason()) });
}
/** @param {Dynasty} d */
export function xcEndButtons(d) {
  if (d.within) return `<button class="btn go" data-x="outdoor" ${BIG}>On to the track season</button>`;
  const ind = TM.canStart(d, 'indoor');
  return `${ind ? `<button class="btn go" data-x="indoor" ${BIG}>Indoor season</button>` : ''}<button class="btn ${ind ? '' : 'go'}" data-x="outdoor" ${ind ? '' : BIG}>${ind ? 'Skip indoors' : 'Outdoor track season'}</button>${d.tier === 'pro' ? '' : '<button class="btn ghost" id="m-off">Skip track: graduation and recruiting</button>'}<p class="muted" style="flex-basis:100%;margin:4px 0 0;font-size:14px">${ind ? 'Indoors first, then outdoors.' : esc(or(TM.noIndoorWhy(d), ''))} ${d.tier === 'pro' ? 'The contracts are settled after the track season.' : 'Seniors graduate after the track season.'}</p>`;
}
/** Where the team came at the meet the season's goal was about. @param {ReturnType<typeof D.seasonReview>} rev */
export function goalPlace({ goal, rows }) {
  const place = rows.find((h) => h.key === goal.key)?.teamPlace;
  return place ? `The team came ${ordinal(place)}.` : `The team didn't ${goal.key === 'conf' ? 'score there' : 'get there'}.`;
}
/** The final ranking, as the hub has it. @param {ReturnType<typeof D.seasonReview>} rev @param {string} tier @param {string} [where] */
const rankLine = ({ rank, srank }, tier, where = 'nationally') => {
  const nat = rank ? `${ordinal(rank)} ${where}` : 'unranked nationally';
  return `Final ranking: ${tier === 'hs' ? `${ordinal(srank)} in the state, ` : ''}${nat}.`;
};
/** @param {App} app @param {Dynasty} d @param {Flash | null | undefined} flash @param {{ offseason: () => void, start: (part: import('../game/manager.js').Part) => void }} o */
export function xcEnd(app, d, flash, { offseason, start }) {
  const rev = D.seasonReview(d); TM.closePart(d); D.saveDynasty(d);
  const tbl = xcMeets(rev.rows);
  bandPage(app, {
    crumbs: `<button class="btn ghost small" id="m-menu">← Menu</button><span class="tag">Season ${d.season} review</span>`,
    title: d.tier === 'pro' ? 'Cross country is over' : rev.met ? 'Goal met' : 'Goal missed',
    head: `<p class="lead">Goal: ${esc(rev.goal.text)} ${d.tier === 'pro' ? '' : goalPlace(rev)} ${rankLine(rev, d.tier, D.whereNow(d))}</p>`,
    style: 'display:grid;gap:22px',
    body: `${tbl}${flash ? digestHtml(flash, 'Everything from this meet') : ''}${honorsHtml(TM.honorsFor(d, d.season, 'xc'))}<div class="btn-row">${xcEndButtons(d)}</div>`,
  });
  /** @type {HTMLElement} */ (q('#m-menu')).onclick = (e) => { e.stopPropagation(); app.home(); };
  const off = q('#m-off');
  if (off) off.onclick = offseason;
  onPage({ sel: '[data-x]', click: (b) => { const x = b.dataset.x; if (x === 'indoor' || x === 'outdoor') start(x); } });
}

// ---------------------------------------------------------------- panels
/** @param {Dynasty} d */
export function honorsPanel(d) {
  const list = [...d.honours].reverse().slice(0, 24);
  return list.length ? panel('Honors', `<ul class="mt-hon">${list.map((h) => `<li><span class="muted">S${h.s}, ${esc(PART_NAME[h.part] ?? '')}.</span> ${esc(TM.honorText(h))}</li>`).join('')}</ul>`) : '';
}
/** @param {Dynasty} d */
export function recordsPanel(d) {
  const list = TM.recordList(d);
  const rows = list.map((r) => `<tr><td>${esc(r.label)}</td><td class="r num">${fmtTime(r.time, r.part === 'xc' ? 1 : 2)}</td><td>${esc(r.name)}</td><td class="opt muted">${r.s ? `S${r.s}` : 'As a runner'}, ${esc(r.meet)}</td></tr>`).join('');
  return panel('Program records', list.length ? tableHtml(['Event', ['Mark', 'class="r"'], 'Who', ['When', 'class="opt"']], rows, 'res') : '<p class="muted">Set as you race.</p>');
}
/** @typedef {{ w: number, l: number, last?: { won: boolean, meet: string } }} H2H */
/** @param {Dynasty} d */
export function rivalsPanel(d) {
  const rv = /** @type {{ id: string, kind: string }[]} */ (d.rivals ?? []);
  if (!rv.length) return '';
  const h2h = /** @type {Record<string, H2H | undefined>} */ (d.h2h);
  const row = (/** @type {{ id: string, kind: string }} */ r) => {
    const h = h2h[r.id] ?? { w: 0, l: 0 }, t = /** @type {{ colors?: string[] }} */ (D.teamName(d, r.id));
    const last = h.last ? `, last: ${h.last.won ? 'ahead' : 'behind'} at the ${esc(h.last.meet)}` : '';
    return `<li><span class="wk"><span class="swatch" style="background:${t.colors?.[0] ?? '#888'};width:10px;height:18px"></span></span><span class="t">${esc(TM.rivalName(d, r.id))}<small>${esc(TM.rivalKind(d, r.kind) ?? '')}${last}</small>${coachLine(d, r.id)}</span><span class="rs"><b>${h.w}–${h.l}</b></span></li>`;
  };
  return panel(d.tier === 'pro' ? 'Rival clubs' : 'Rival programs', `<ul class="sched">${rv.map(row).join('')}</ul>`);
}
/** @param {Dynasty} d */
export function listPanel(d) {
  const rows = d.tier === 'pro' ? [] : TM.listRows(d);
  if (!rows.length) return '';
  const ind = d.part === 'indoor';
  const list = rows.slice(0, 10).map((r) => `<li><span class="wk">${r.on ? `~${r.rank}` : '—'}</span><span class="t">${esc(r.name)}<small>${esc(eventName(r.ev))}, standard ${fmtTime(r.std, 2)}</small></span><span class="rs num">${fmtTime(r.sb, 2)}</span></li>`).join('');
  return panel(`${T.listName(TM.runnerView(d, d.roster[0]), ind)} list`, // (NAIA's is the Qualifier list)
    `<p class="muted" style="font-size:14px;margin:0 0 6px">Top ${ind ? 16 : 48} go${ind ? '' : `, ${T.ncaaRegion(d.team.region ?? d.region)} region`}.</p><ul class="sched">${list}</ul>`);
}
/** @param {{ ev: number, time?: number, sb?: number | null }[]} ps @param {'time' | 'sb'} k */
const marks = (ps, k) => ps.map((p) => `${esc(evShort(p.ev))} <span class="num">${fmtTime(p[k] ?? 0, 2)}</span>`).join(', ');
/** @param {Dynasty} d @param {Ath} a */
export function athleteTrack(d, a) {
  const prs = TM.prList(a), sbs = TM.inTrack(d) ? TM.seasonBests(d, a) : [];
  const hon = d.honours.filter((h) => h.id === a.id).slice(-6).reverse(), evs = TM.eventsOf(d, a);
  return `<p style="margin:8px 0 4px;font-size:14px"><b>Events</b>: ${evs.map((ev) => esc(eventName(ev))).join(', ')}${d.part === 'indoor' ? ' (indoors)' : ''}.</p>
    ${prs.length ? `<p style="${SM}"><b>PRs</b>: ${marks(prs, 'time')}</p>` : ''}${sbs.length ? `<p style="${SM}"><b>Season bests</b>: ${marks(sbs, 'sb')}</p>` : ''}
    ${hon.length ? `<p class="muted" style="${SM}">${hon.map((h) => esc(TM.honorText(h).replace(`${h.name}: `, ''))).join('; ')}</p>` : ''}`;
}

// ---------------------------------------------------------------- recruiting
/** @param {number} n */
export const potStars = (n) => '★'.repeat(n) + '<span style="opacity:.25">' + '★'.repeat(5 - n) + '</span>';
let SORT = 'ovr';
/** @type {Record<string, (a: Ath, b: Ath) => number>} */
const RSORTS = { mpw: (a, b) => CO.mpw(b) - CO.mpw(a), fast: (a, b) => CO.est5k(a) + (a.slow ?? 0) - CO.est5k(b) - (b.slow ?? 0), int: (a, b) => (b.interest ?? 0) - (a.interest ?? 0) };
/** @param {number} n */
const fresh = (n) => `${n} ${n === 1 ? 'freshman' : 'freshmen'}`;
/** @param {number} i */
function interestColor(i) { if (i > 0.6) return 'var(--turf)'; return i > 0.35 ? 'var(--gold)' : 'var(--flag)'; }
/** @param {Ath} p @param {boolean} [small] on a phone */
const interestBar = (p, small = false) => `<span class="bar" style="display:inline-block;width:${small ? 36 : 70}px;height:8px;background:var(--chalk);overflow:hidden;vertical-align:middle"><i style="display:block;height:100%;width:${(p.interest ?? 0) * 100}%;background:${interestColor(p.interest ?? 0)}"></i></span>${small ? '<br>' : ' '}${Math.round((p.interest ?? 0) * 100)}%`;
/** @param {Dynasty} d @param {Ath} p */
function prospectStatus(d, p) {
  if (p.committed) return '<span class="tag green">Committed</span>';
  if (p.gone) return `<span class="tag" title="Committed to ${esc(p.gone)}">To ${esc(p.gone)}</span>`;
  const inSeason = d.phase === 'season';
  const call = inSeason ? `<button class="btn small" data-call="${p.id}" ${d.points < 1 || p.called === D.weekKeyOf(d) ? 'disabled' : ''} title="1 point, once a week">${p.called === D.weekKeyOf(d) ? 'Called' : 'Call'}</button> ` : '';
  const vcost = inSeason ? 3 : 1;
  const visit = `<button class="btn small" data-visit="${p.id}" ${p.visited || d.points < vcost || (inSeason && (d.visits ?? 0) <= 0) ? 'disabled' : ''} title="${vcost} point${vcost > 1 ? 's' : ''}">${p.visited ? 'Visited' : 'Visit'}</button> `;
  return `${call}${visit}<button class="btn small ${p.offered ? 'dark' : ''}" data-offer="${p.id}">${p.offered ? 'Offered' : 'Offer'}</button>${p.offered ? nilButton(d, p) : ''}`;
}
/**
 * The prospects' table: what they run now (5K), the miles they've been running, and for college
 * how keen they are. High school: who keeps a place.
 * @param {Dynasty} d @param {Ath[]} list
 */
export function prospectTable(d, list) {
  const isC = d.tier === 'college', pick = d.turnout === 'pick' || !d.turnout;
  // (what can be done about them is the last column, or under the name on a phone, where that column would be off the edge)
  const under = !!globalThis.matchMedia?.('(max-width: 900px)').matches;
  /** @param {Ath} p */
  const act = (p) => {
    if (isC) return prospectStatus(d, p);
    return pick ? `<button class="btn small ${p.offered ? 'dark' : ''}" data-offer="${p.id}">${p.offered ? 'Keeping' : 'Keep'}</button>` : '';
  };
  const row = (/** @type {Ath} */ p) => `<tr class="${p.offered || p.committed ? 'mine' : ''}${p.gone ? ' muted' : ''}"><td><b>${esc(fullName(p))}</b>${p.tr ? ` <span class="tag" title="In the transfer portal">Transfer, ${D.yrLabel(p.yr)}</span>` : ''}${under ? `${isC && p.from ? ` <small class="muted">${esc(p.from)}</small>` : ''}<div>${seenHtml(d, p)}</div>` : ''}${notesHtml(d, p)}${under && act(p) ? `<div class="act-in">${act(p)}</div>` : ''}</td>${isC ? `<td>${interestBar(p, under)}</td>` : ''}<td class="r num">${listed(p)}</td>${under ? '' : `<td>${seenHtml(d, p)}</td>`}${isC && !under ? `<td>${esc(p.from ?? '')}</td>` : ''}<td class="r num"><b>${CO.mpw(p)}</b></td>${ATTRS.slice(0, 4).map((x) => `<td>${partHtml(d, p, p.a[x.k], x.k)}</td>`).join('')}${under ? '' : `<td style="white-space:nowrap">${act(p)}</td>`}</tr>`;
  /** @type {(string | [string, string])[]} */
  const cols = ['Name', ...(isC ? ['Interest'] : []), ['5K now', 'class="r"'], ...(under ? [] : [/** @type {[string, string]} */ (['Looks', 'title="Dark stars now, gray ones what they could be. The gray ones come when you have seen them race"'])]), ...(isC && !under ? ['From'] : []), ['MPW', 'class="r" title="Miles a week this summer"'], ...ATTRS.slice(0, 4).map((x) => /** @type {[string, string]} */ ([x.short, `title="${esc(x.label)}"`])), ...(under ? [] : [''])];
  const sorts = [['ovr', 'Ready now'], ['fast', '5K'], ['mpw', 'Miles'], ...(isC ? [['int', 'Interest']] : [])];
  const sorted = [...list].sort(RSORTS[SORT] ?? ((a, b) => looks(d, b) - looks(d, a)));
  return `<span class="seg" data-sort>${sorts.map(([k, l]) => `<button data-sort="${k}" class="${SORT === k ? 'on' : ''}">${l}</button>`).join('')}</span>${tableHtml(cols, sorted.map(row).join(''), 'res')}`;
}
/**
 * A click on the prospects' table. @param {App} app @param {Dynasty} d @param {HTMLElement} b
 * @param {() => void} [again] draw the page once more @returns {boolean} whether it was one
 */
export function onProspectClick(app, d, b, again) {
  const { sort, call, visit, offer } = b.dataset;
  if (sort) { SORT = sort; return true; }
  if (call) return D.call(d, call) || true;
  if (visit) return D.visit(d, visit) || true;
  if (onProgram(app, d, b, again)) return true;
  if (offer) {
    const r = D.offer(d, offer);
    if (r === 'full') app.toast(d.tier === 'college' ? 'You can have three more offers out than spots open. Take one back first.' : 'No roster spots left.');
    return true;
  }
  return false;
}
/** The college recruiting tab in the season. @param {Dynasty} d */
export function recruitTab(d) {
  const pros = d.prospects ?? [], live = pros.filter(D.live), com = pros.filter((p) => p.committed);
  const tag = 'class="tag" style="font-size:16px;padding:6px 10px"';
  return `<div style="display:grid;gap:14px"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span ${tag}>${plural(d.points, 'point')}</span><span ${tag}>${plural(d.visits ?? 0, 'visit')} left</span><span ${tag}>${com.length} committed, ${plural(D.openNext(d), 'spot')} still open next year</span></div>${scoutPanel(d)}
    <p class="muted" style="margin:0;font-size:14px">5 points a week, 12 at most. A call is 1, once a week. A visit is 3, five a year.</p>
    ${prospectTable(d, [...live, ...com, ...pros.filter((p) => p.gone)])}</div>`;
}
/**
 * The school as it stands under the coach: its division and conference, prestige, academics, campus life,
 * facilities (and, in college, the fund toward the next upgrade) and climate, with the last off-season's changes and why.
 * @param {Dynasty} d @param {boolean} [news] show the off-season's changes
 */
export function schoolPanel(d, news = false) {
  if (d.tier === 'pro') return PCU.clubPanel(d, news);
  const s = D.schoolNow(d);
  const conf = d.team.conf ? /** @type {Record<string, { short: string } | undefined>} */ (CONFERENCES)[d.team.conf]?.short : '';
  /** @type {[string, string][]} */
  const rows = [
    ...(/** @type {[string, string][]} */ (s.div ? [['Division', `${SCHOOL_DIVS[s.div].label}${conf ? `, ${conf}` : ''}`]] : [])),
    ['Prestige', `${s.prestige}`],
    ...(/** @type {[string, string][]} */ (s.acad ? [['Academics', `${gradeLabel(s.acad)} (${s.acad})`],
      ['Campus life', `${gradeLabel(s.life)} (${s.life}): ${s.life >= 70 ? 'lifts' : 'weighs on'} morale`]] : [])),
    ['Facilities', `${facilitiesLabel(s.facilities)}${s.facilities >= 3 ? ' (fewer injuries)' : ''}`],
    ...(/** @type {[string, string][]} */ (s.climate ? [['Climate', s.climate]] : [])),
  ];
  const said = (d.schoolNews ?? []).filter((t) => !t.startsWith('Facilities fund'));
  const lines = news && said.length ? `<div style="margin-top:10px">${said.map((t) => `<p style="margin:4px 0">${esc(t)}</p>`).join('')}</div>` : '';
  return panel('The school', `<div style="display:grid;gap:4px">${rows.map(([k, v]) => `<div><b>${esc(k)}</b> ${esc(v)}</div>`).join('')}</div>${lines}`,
    ' data-school');
}
/** The off-season's news of the school in a few words: its prestige. @param {string[]} news */
const schoolPeek = (news) => { const m = /prestige ((?:rose|slipped) from \d+ to \d+|holds at \d+)/.exec(news[0]); return m ? `Prestige ${m[1]}` : ''; };
/** @param {App} app @param {Dynasty} d @param {Ath[] | undefined} grads @param {(flash: Flash) => void} signed */
export function recruiting(app, d, grads, signed) {
  if (d.tier === 'pro') return PCU.market(app, d, signed);
  const isC = d.tier === 'college', pros = (d.prospects ?? []).filter(D.live), slots = D.slots(d);
  const offers = pros.filter((p) => p.offered).length;
  const g = /** @type {(Ath | { name: string, ovr: number })[]} */ (grads ?? d.grads ?? []), left = d.left ?? [];
  const leavers = `${g.length ? `Graduating: ${g.map((x) => esc('name' in x ? x.name : fullName(x))).join(', ')}. ` : ''}${left.length ? `Transferred out: ${left.map((x) => esc(x.name)).join(', ')}. ` : ''}`;
  const tag = 'class="tag" style="font-size:16px;padding:6px 10px"';
  const pol = d.turnout ?? 'pick';
  const policy = isC ? '' : `<div class="seg" data-pol>${Object.entries(D.TURNOUT).map(([k, o]) => `<button data-pol="${k}" class="${pol === k ? 'on' : ''}" title="${esc(o.sub)}">${esc(o.label)}</button>`).join('')}</div><p class="muted" style="margin:0;font-size:14px">${esc(D.TURNOUT[pol].sub)}. ${pol === 'open' ? 'Up to 30 on the team; the rest train with the JV.' : 'Up to 18 on the team.'} Walk-ons fill in if there are fewer than nine.</p>`;
  const head = isC ? `${leavers}${plural(slots, 'roster spot')} open. Late signing: offer the prospects still uncommitted and the transfers in the portal.` : `${leavers}${fresh(pros.length)} turned out. ${plural(slots, 'roster spot')} open.`;
  bandPage(app, {
    crumbs: `<button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">Off-season ${d.season}</span>`,
    title: isC ? 'Late signing' : 'Turnout', head: `<p class="lead">${head}</p>`,
    style: 'display:grid;gap:16px', screen: 'mgr-recruit',
    body: `${d.schoolNews?.length && d.schoolTold !== d.season ? foldRow('mgr-school', 'The school', esc(schoolPeek(d.schoolNews)), schoolPanel(d, true)) : ''}${hasBudget(d) ? foldRow('mgr-program', 'The program', cashLine(d), programBody(d)) : ''}${ballotHtml(d) ? foldRow('mgr-hof', 'Hall of fame', 'One place this year', ballotHtml(d)) : ''}${policy}<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${isC ? `<span ${tag}>${plural(d.points, 'visit point')}</span>` : ''}${isC || pol === 'pick' ? `<span ${tag}>${plural(offers, isC ? 'offer' : 'pick')}, ${plural(slots, 'spot')}</span>` : ''}</div>${prospectTable(d, pros)}<div class="btn-row"><button class="btn go" id="sign" ${BIG}>${isC ? 'Signing day' : 'Set the roster'}</button></div>`,
  });
  const again = () => recruiting(app, d, grads, signed);
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.pol) { d.turnout = /** @type {keyof typeof D.TURNOUT} */ (b.dataset.pol); D.saveDynasty(d); return again(); }
    if (onProspectClick(app, d, b, again)) { D.saveDynasty(d); return again(); }
    if (b.id !== 'sign') return;
    const r = /** @type {{ signed: Ath[], lost: Ath[], walk: Ath[] }} */ (D.signingDay(d));
    const cut = r.lost.length ? [{ t: `${fresh(r.lost.length)} didn't make the team.` }] : [];
    const lost = isC ? r.lost.map((p) => ({ t: `${fullName(p)} chose another program.`, k: 'bad' })) : cut;
    signed({ title: isC ? 'Signing day' : 'Roster set', lines: [...r.signed.map((p) => ({ t: `${fullName(p)} ${isC ? 'signed' : 'made the team'}. 5K ${CO.shapeText(p)}, ${plural(CO.mpw(p), 'mile')} a week.`, k: 'good' })), ...lost, ...(r.walk.length ? [{ t: `${plural(r.walk.length, 'walk-on')} joined.` }] : []), { t: `Season ${d.season}: ${d.goal.text}` }] });
  } });
}
