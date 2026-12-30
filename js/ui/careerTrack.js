// The track season in a career (career.js): the meet heading on the hub, your events and the
// qualifying lists, the schedule and records, picking events, and racing a meet's events.

import { wordAfter } from './chute.js';
import { talkAfter } from './interview.js';
import { once } from './settle.js';
import { esc, fmtTime, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { eventIn, eventName } from '../data/courses.js';
import { meetTimeText } from '../data/hours.js';
import { siteName } from '../game/training.js';
import * as K from '../game/career.js';
import { divOf, divName } from '../game/programs.js';
import * as T from '../game/track.js';
import * as I from '../game/indoor.js';
import { trackForecastFor } from '../game/weekWeather.js';
import { wayLine } from '../game/homeState.js';
import * as CA from '../game/carryOn.js';
import { isRelayKey, relayLine } from '../game/careerRelay.js';
import { restText } from '../game/meetClock.js';
import { evMeters, evShort, biggerWins } from '../data/events.js';
import { markOf, markText } from '../data/marks.js';
import { runRace } from './raceScreen.js';
import { forecastShort, forecastLines } from '../sim/weather.js';
import { showResults } from './results.js';
import { $, hit } from './screenTypes.js';
import { sgn, gainLines, newsLines } from './careerPanels.js';
import { panel, tableHtml, logHtml, onPage,  } from './pageKit.js';
import { bookBand } from './logbook.js';
import { runOut } from './runOut.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Career} Career */
/** @typedef {import('./screenTypes.js').Meet} Meet */
/** @typedef {import('./screenTypes.js').SchedEntry} SchedEntry */
/** @typedef {import('./screenTypes.js').Line} Line */
/** @typedef {import('./screenTypes.js').Flash} Flash */
/** @typedef {import('./screenTypes.js').HistoryEntry} HistoryEntry */
/** @typedef {import('../game/track.js').Ev} Ev */
/** @typedef {import('../game/track.js').Entry} Entry */
/** @typedef {import('../game/track.js').Done} Done */
/** @typedef {import('../game/track.js').MeetState} Going */

/** @param {number | null | undefined} t */
export const markT = (t) => fmtTime(t, 2);
/** @type {Partial<Record<string, string>>} */
const WHY_TRACK = { injured: 'Injured', resting: 'Rested', redshirt: 'Redshirt', dnq: 'DNQ', notinvited: 'Not invited', none: 'Not held', notset: 'Not entered', scratched: 'Scratched' };
export const whyTrack = (/** @type {string | undefined} */ why) => (why ? WHY_TRACK[why] : undefined) ?? 'DNS';

/** @param {import('../sim/types.js').Forecast | null | undefined} fc @param {{ temp: number, weather: string }} course */
export const fcText = (fc, course) => (fc ? esc(forecastShort(fc)) : `${course.temp}°C, ${esc(course.weather)}`);
/** @param {import('../sim/types.js').Forecast | null | undefined} fc @param {unknown} course */
export const fcMore = (fc, course) => { const more = fc ? forecastLines(fc, course).slice(1) : []; return more.length ? `<div class="mp-fc muted">${more.map(esc).join(' ')}</div>` : ''; };

/** @param {Career} c @param {string | undefined} why */
function outLine(c, why) {
  if (why === 'injured' || why === 'resting') return K.outThisWeek(c) === 'resting' ? `You're resting your ${siteName(c.ath, c.ath.body.modeSite)} and will miss this one.` : "You're injured and will miss this one.";
  if (why === 'redshirt') return 'Redshirting.';
  return why === 'notinvited' ? "It's invitation only, and you weren't invited." : "You didn't qualify.";
}
/** @param {Career} c @param {Meet} meet @param {Entry | null} en @param {Going | null} going */
export function trackMeetHead(c, meet, en, going) {
  const course = T.venueCourse(meet), cur = going ?? en;
  if (!cur) throw new Error('no entry for this meet');
  const done = going ? going.events.filter((ev) => going.done[ev]) : [], evs = cur.events.filter((ev) => !isRelayKey(ev));
  const relay = 'relay' in cur ? cur.relay : null, rel = relay && !going?.done[relay.key] ? ` Then ${relayLine(relay)}.` : '';
  let line = '', set = '';
  if (!evs.length) line = outLine(c, en?.why);
  else if (going && done.length) {
    const next = T.nextEvent(c, meet);
    line = `${done.map((ev) => { const d = /** @type {Done} */ (going.done[ev]); return `${evShort(ev)} done: ${d.place ? `${ordinal(d.place)} in ${markT(d.time)}` : 'DNS'}`; }).join('; ')}. ${nextLine(next, going)}`;
  } else set = (evs.length > 1 ? `${evs.map(eventName).join(', then ')}.` : `${eventName(evs[0])}.`) + rel;
  const at = meetTimeText(meet.name, course, evMeters(evs[0] ?? 1609), K.divFor(c.tier, c.sex));
  let tag = meet.big ? ', <span class="tag">Invitational</span>' : '';
  if (meet.champ) tag = ' <span class="tag red">Championship</span>';
  return `<h3>${esc(meet.name)}</h3><p class="wk-where">${set ? `<b>${esc(set)}</b> ` : ''}${esc(course.name)}, ${esc(course.place)}, ${at && `${at}, `}${fcText(trackForecastFor(c, meet, course), course)}${tag}${meet.needs ? ' <span class="tag">Qualifiers only</span>' : ''}</p>${wayHtml(going ? '' : evs.map((ev) => [ev, wayLine(meet, Number(ev))]).filter((x) => x[1])
    .map(([ev, t], _, all) => (all.length > 1 ? `${eventName(ev)}: ${t}` : t)).join(' '))}${line ? `<p class="selline ${evs.length ? '' : 'out'}">${esc(line)}</p>` : ''}`;
}

/** @param {number} x */
export const slower = (x) => (x >= 0.0005 ? `${(x * 100).toFixed(1)}% slower` : 'fresh legs');
/** Your races at a meet by the clock, each to scratch from or go back to: '' in a shared career, and once a meet has begun. @param {Career} c @param {import('../game/track.js').TrackMeet} meet */
export function scratchRow(c, meet) {
  if (c.mp || T.meetInProgress(c, meet)) return { html: '', shown: false };
  const P = T.plan(c, meet), clock = T.clockOf(c, meet, P.map((x) => x.ev)), out = T.entered(c, meet).filter((x) => x.out), need = T.shortOf(c, meet), name = (/** @type {Ev} */ ev) => (isRelayKey(ev) ? evShort(ev) : eventIn(String(ev)));
  const row = (/** @type {Ev} */ ev, /** @type {string} */ when, /** @type {boolean} */ off) => `<li><span class="t"><b>${esc(isRelayKey(ev) ? evShort(ev) : eventName(String(ev)))}</b><small>${when}</small></span><button class="btn small ghost" data-scratch="${ev}" aria-pressed="${off}" aria-label="${off ? 'Run' : 'Scratch'} the ${esc(name(ev))}">${off ? 'Run it' : 'Scratch'}</button></li>`;
  const html = P.length + out.length ? `<ul class="sched wk-day">${P.map((x) => row(x.ev, `${clock(x.at)}${x.gap == null ? '' : `, ${restText(x.gap)} later. ${slower(x.cost).replace(/^./, (s) => s.toUpperCase())}`}`, false)).join('')}${out.map((x) => row(x.ev, 'Scratched', true)).join('')}</ul>${need.map((x) => `<p class="muted" style="margin:0">To run the ${esc(eventIn(x.ev))} here too you need ${markT(x.std)}.</p>`).join('')}` : '';
  return { shown: P.length > 1 || out.length > 0, html };
}
/** Who goes on from a real state's meet. @param {string} t */
export const wayHtml = (t) => (t ? `<p class="muted" style="margin:4px 0 0">${esc(t)}</p>` : '');

/** @param {Ev | null | undefined} next @param {Going} going */
function nextLine(next, going) {
  if (next == null) return 'All your races are run.';
  return `Next: ${isRelayKey(next) ? relayLine(going.relay) : `the ${eventIn(String(next))}`}.`;
}
/** @param {{ on: boolean, sb: number | null, rank: number | null }} x */
function listRank(x) {
  const rank = x.rank ?? 0;
  if (x.on) return `<span class="tag green">~${ordinal(rank)}</span>`;
  if (!x.sb) return '';
  return rank <= 150 ? `~${ordinal(rank)}` : 'Not close';
}
/** @param {Career} c */
export function eventsPanel(c) {
  const events = T.seasonEvents(c), ind = T.isIndoorSeason(c), st = T.listStatus(c);
  const list = st.length ? `<span class="label" style="margin-top:10px">${ind ? divName('NCAA Indoor list', divOf(K.program(c))) : `${divName('NCAA First Round', divOf(K.program(c)))} list (${esc(T.ncaaRegion(c.team.region))})`}</span><ul class="sched">${st.map((x) => `<li><span class="wk">${esc(eventName(x.ev).replace(/ m$/, ''))}</span><span class="t">${x.sb ? `SB ${markT(x.sb)}` : 'No mark yet'}<small>Standard ${markT(x.std)}</small></span><span class="rs">${listRank(x)}</span></li>`).join('')}</ul><p class="muted" style="font-size:13px;margin:6px 0 0">${ind ? 'Top 16 go.' : 'Top 48 go.'}</p>` : '';
  return panel('', `<div class="fc-h"><h3>Your events</h3><button class="btn small" data-act="t-events">Change</button></div><p style="margin:0">${events.map((ev, i) => `<b>${esc(eventName(ev))}</b>${i === 0 && events.length > 1 ? ' <span class="muted">(main event)</span>' : ''}`).join(' + ')}</p>${list}`);
}

/** @param {number} week @param {number} now */
export function weekCls(week, now) { if (week === now) return 'now'; return week < now ? 'done' : ''; }
/** @param {Career} c @param {K.MeetEntry} x @param {SchedEntry} e */
function schedResult(c, x, e) {
  const res = c.results[c.season + ':' + x.meet.key];
  if (!res) return K.meetSkipped(c, x) && x.week <= e.week ? 'DNQ' : '';
  if (!('events' in res) || !res.events.length) return whyTrack(res.why);
  return res.events.map((r) => (r.place ? `${ordinal(r.place)} ${evShort(r.ev).replace(/ m$/, '')}${r.pr ? ' PR' : ''}` : whyTrack(res.why))).join('<br>');
}
/** @param {Career} c @param {SchedEntry} e */
export function trackSchedPanel(c, e) {
  const evs = /** @type {Ev[]} */ (T.eventsFor(c));
  return panel('Track schedule', `<ul class="sched">${c.sched.filter((x) => x.type === 'meet').map((x) => {
    const q = x.meet.qualify ? evs.filter((ev) => c.qual[x.meet.key + ':' + ev]).map((ev) => eventName(ev).replace(/ m$/, '')) : [];
    return `<li class="${weekCls(x.week, e.week)}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(T.venueName(x.meet))}${x.meet.needs ? ', qualifiers' : ''}${x.meet.relays?.length ? `, ${esc(x.meet.relays.map(evShort).join(', '))}` : ''}${q.length ? `, <b>Q ${esc(q.join(', '))}</b>` : ''}</small></span><span class="rs">${schedResult(c, x, e)}</span></li>`;
  }).join('')}</ul>`);
}

/** @type {Partial<Record<string, string>>} */
const LVL = { hs: 'HS', college: 'College', pro: 'Pro' };
/** @param {Career} c @param {{ all?: boolean }} [o] */
export function trackRecordsPanel(c, { all = false } = {}) {
  const rows = T.records(c), hist = T.trackHistory(c).filter((h) => h.place);
  if (!rows.length && !hist.length) return '';
  const trs = rows.map((r) => {
    let col3 = r.sb ? markT(r.sb) : '—';
    if (all) col3 = String(r.n);
    return `<tr><td>${esc(eventName(r.ev))}</td><td class="r"><b>${r.pr ? markT(r.pr.time) : '—'}</b></td><td class="r">${col3}</td><td>${r.pr ? `<small>${esc(r.pr.meet)}, ${LVL[r.pr.tier] ?? ''} S${r.pr.s}</small>` : '<small class="muted">no race yet</small>'}</td></tr>`;
  }).join('');
  return panel('Track records', `${rows.length ? tableHtml(['Event', ['PR', 'class="r"'], [all ? 'Races' : 'Season best', 'class="r wr"'], 'Set at'], trs, 'res') : ''}
    ${hist.length ? `<details class="roster-peek" ${all ? 'open' : ''}><summary>Track results (${hist.length})</summary><ul class="sched">${hist.slice(all ? 0 : -8).reverse().map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${esc(eventName(h.event))}, ${esc(h.venue ?? '')}</small></span><span class="rs">${ordinal(h.place ?? 0)}, ${markT(h.time)}${h.pr ? ' <span class="tag green">PR</span>' : ''}${h.relay && h.split ? `<br><small>leg ${markT(h.split)}</small>` : ''}</span></li>`).join('')}</ul></details>` : ''}`);
}

/** @param {HistoryEntry} h */
export function markCell(h) {
  const v = markOf(String(h.event), /** @type {any} */ (h));
  if (v == null || (!h.time && !biggerWins(String(h.event)))) return '—';
  let tag = h.sb ? ' <span class="tag">SB</span>' : '';
  if (h.pr) tag = ' <span class="tag green">PR</span>';
  return `${biggerWins(String(h.event)) ? esc(markText(String(h.event), v, { tier: h.tier })) : markT(Number(h.time))}${tag}${h.relay && h.split ? `<br><small class="muted">your leg ${markT(h.split)}</small>` : ''}`;
}
/** @param {HistoryEntry[]} rows */
export const trackTable = (rows, form = rows.some((h) => h.form != null)) => tableHtml([['Wk', 'class="opt"'], 'Meet', ['Event', 'class="opt"'], ['Place', 'class="r"'], [rows.some((h) => biggerWins(String(h.event))) ? 'Mark' : 'Time', 'class="r"'], ...(form ? [/** @type {[string, string]} */ (['Form', 'class="r opt"'])] : [])],
  rows.map((h) => `<tr><td class="opt">${h.week}</td><td>${esc(h.meet)}<br><b class="opt-in">${esc(eventName(String(h.event)))}</b><small class="muted">${esc(h.venue ?? '')}</small></td><td class="nw opt">${esc(eventName(String(h.event)))}</td><td class="r">${h.place ? `${ordinal(h.place)} / ${h.of}` : whyTrack(h.why)}</td><td class="r">${markCell(h)}</td>${form ? `<td class="r opt">${h.form != null ? sgn(h.form) : '—'}</td>` : ''}</tr>`).join('') || '<tr><td colspan="6" class="muted">No races this season.</td></tr>', 'res');

const STD = { indoor: { hs: 'state indoor standard', college: 'NCAA Indoor standard', pro: 'national-class mark' }, outdoor: { hs: 'state standard', college: 'NCAA First Round standard', pro: 'national-class mark' } };

/** @param {Career} c @param {ReturnType<typeof T.eventOutlook>} outlook @param {number[]} pick @param {boolean} indoor */
function pickerBody(c, outlook, pick, indoor) {
  const best = outlook[0].ev, stdName = c.tier === 'college' ? divName(STD[indoor ? 'indoor' : 'outdoor'].college, divOf(K.program(c))) : STD[indoor ? 'indoor' : 'outdoor'][c.tier];
  const stdOf = (/** @type {number} */ ev) => {
    if (indoor) return stdName;
    if (T.natsOnly(c, ev)) return 'nationals standard';
    return c.tier === 'hs' && T.stateTime(c, ev) ? 'time for State' : stdName;
  };
  const plans = outlook.map((o) => {
    const i = pick.indexOf(o.ev), note = T.eventNote(c, o.ev, indoor);
    const role = i === 0 && pick.length > 1 ? ', main' : '';
    return `<button class="plan ${i >= 0 ? 'on' : ''}" data-ev="${o.ev}"><b>${esc(eventName(o.ev))}${role}</b><span>Trial ${markT(o.t)}<br>${o.ratio <= 1 ? 'Under' : `${((o.ratio - 1) * 100).toFixed(1)}% off`} the ${stdOf(o.ev)} (${markT(o.std)})${o.ev === best ? '<br><b class="cpick">Coach\'s pick</b>' : ''}${note ? `<br><small>${esc(note)}</small>` : ''}</span></button>`;
  }).join('');
  return `<p>${c.tier === 'hs' ? 'Pick up to four. The closer together two races are, the slower the second.' : 'Pick as many as you like. The closer together two races are, the slower the second.'}</p><div class="plan-grid">${plans}</div>${indoor && I.relaysLine(c) ? `<p class="muted" style="font-size:14px;margin:0">${esc(I.relaysLine(c))}</p>` : ''}`;
}
/** @param {number[]} pick @param {number} ev @param {number} max */
function togglePick(pick, ev, max) { if (pick.includes(ev)) return pick.length > 1 ? pick.filter((x) => x !== ev) : pick; return pick.length < max ? [...pick, ev] : [...pick.slice(0, -1), ev]; }

/** @param {App} app @param {Career} c @param {{ modal?: boolean, onDone?: () => void, indoor?: boolean }} o */
export function eventPicker(app, c, { modal = false, onDone, indoor = T.isIndoorSeason(c) }) {
  const t = T.ensureTrack(c), outlook = T.eventOutlook(c, c.ath, indoor);
  let pick = [outlook[0].ev];
  if (modal) pick = [...T.seasonEvents(c)]; else if (!indoor && t.chosen) pick = [...t.events];
  const done = () => { if (modal) { T.setEvents(c, pick); K.saveCareer(c); } else (indoor ? T.startIndoor : T.startTrack)(c, pick); onDone?.(); };
  if (modal) {
    const html = () => `<h3>Your events</h3>${pickerBody(c, outlook, pick, indoor)}<div class="btn-row"><button class="btn go" data-ok="1">Save</button><button class="btn" data-no="1">Cancel</button></div>`;
    const m = app.modal(html());
    m.onclick = (e) => {
      const b = hit(e);
      if (e.target === m || b?.dataset.no) { app.closeModal(); return; }
      if (b?.dataset.ok) { app.closeModal(); done(); return; }
      if (b?.dataset.ev) { pick = togglePick(pick, Number(b.dataset.ev), T.maxEvents(c.tier)); $('.card', m).innerHTML = html(); }
    };
    return;
  }
  const render = () => bookBand(app, {
    crumbs: `<span class="tag">${esc(K.classLabel(c))}</span>`, head: `<p class="lead">${esc(fullName(c.ath))}, ${esc(c.team.name)}</p>`,
    title: indoor ? 'The indoor season' : 'The track season',
    screen: 'career-track', body: pickerBody(c, outlook, pick, indoor), foot: '<button class="btn go" data-ok="1">Start</button>',
  });
  render();
  onPage({ click: (b) => { if (b.dataset.ok) return done(); if (b.dataset.ev) { pick = togglePick(pick, Number(b.dataset.ev), T.maxEvents(c.tier)); render(); } } });
}

/** @param {string} t */
function finishK(t) { if (/through to|made the US team|scratched, so you're|^That gets you into|^Under the .* standard/.test(t)) return 'good'; return /^No season best|Not enough/.test(t) ? 'bad' : ''; }
/** @param {string} t @param {{ form?: { sec: number } | null }} out */
function raceK(t, out) { if (/^PR|^Season best|^You beat|fastest split on that leg/.test(t)) return 'good'; if (!/^Race-day form/.test(t)) return ''; return (out.form?.sec ?? -1) >= 0 ? 'good' : 'bad'; }

/** @param {App} app @param {Career} c @param {Meet} meet @param {boolean} live @param {{ after: (flash: Flash, over: boolean) => void, on?: (flash: Flash) => void, leave?: () => void }} o leave: back from a race's start sheet; on: straight on to the next race, when nothing needs you */
export function trackMeet(app, c, meet, live, { after, on, leave }) {
  /** @type {Line[]} */
  const lines = [];
  let carry = false;
  /** @type {ReturnType<typeof K.advanceWeek> | null} */ let week = null;
  if (!T.meetInProgress(c, meet)) { const rep = week = K.advanceWeek(c); T.beginMeet(c, meet); K.saveCareer(c); lines.push(...gainLines(rep)); }
  const finish = () => {
    const out = /** @type {{ lines: string[] }} */ (T.finishTrackMeet(c, meet));
    lines.push(...out.lines.map((t) => ({ t, k: finishK(t) })));
    const st = K.nextWeek(c); K.saveCareer(c); lines.push(...newsLines(c.news));
    if (carry && on && week && !CA.stopAt(c, week, st)) { on({ title: meet.name, lines }); return; }
    after({ title: meet.name, lines }, st === 'season-end');
  };
  const run = (/** @type {boolean} */ go) => {
    const ev = T.nextEvent(c, meet);
    if (ev == null) return finish();
    // (the meet isn't wrapped up until its last race's results are left: a round you have to qualify for isn't offered yet)
    const up = () => {
      const nx = T.nextEvent(c, meet) == null && !meet.qualify && on && week ? CA.nextRace(c, c.wi + 1) : null;
      const o = nx?.gap ? CA.offer(nx, null, '') : null;
      return o && { ...o, line: `${(nx?.gap ?? 1) === 1 ? 'One training week' : `${nx?.gap} training weeks`} first.`, go: () => { carry = true; finish(); } };
    };
    raceEvent(app, c, meet, { ev, live: go, lines, up, leave, next: () => (T.nextEvent(c, meet) != null ? between(app, meet, c, lines, run) : finish()) });
  };
  run(live);
}

/** @param {App} app @param {Career} c @param {Meet} meet @param {{ ev: Ev, live: boolean, lines: Line[], up: () => import('./results.js').NextUp, next: () => void, leave?: () => void }} o */
function raceEvent(app, c, meet, { ev, live, lines, up, next, leave }) {
  if (live) K.saveCareer(c);
  const cur = T.meetInProgress(c, meet);
  if (!cur) throw new Error('the meet has not begun');
  const nx = cur.events.at(cur.events.indexOf(ev) + 1), relay = isRelayKey(ev);
  const race = relay ? T.buildTrackRace(c, meet, ev) : K.applyRaceHurt(c, T.buildTrackRace(c, meet, ev)), hurt = c.raceHurt;
  let label = 'Back to training';
  if (nx != null) label = isRelayKey(nx) ? `On to the ${evShort(nx)}` : `On to the ${eventIn(nx)}`;
  const wi = c.wi, myTeam = T.meetInProgress(c, meet)?.unattached ? 'open' : c.team.id;
  const rec = once(() => {
    const out = /** @type {{ lines: string[], pr?: boolean, form?: { sec: number } | null }} */ (T.recordTrackRace(c, race, meet, ev));
    const P = race.runners.find((/** @type {{ ath: { id: string } }} */ x) => x.ath.id === 'me');
    if (P?.time && !relay) lines.push({ t: `${eventName(ev)}: ${ordinal(P.place)} of ${race.runners.length} in ${markT(P.time)}.`, k: P.place <= 3 || out.pr ? 'good' : '' });
    if (relay && hurt) lines.push({ t: `Racing on ${hurt.why.join(' and ')} cost ${(hurt.pen * 100).toFixed(1)}%.`, k: 'bad' });
    if (P?.time && hurt && !relay) lines.push({ t: `Racing on ${hurt.why.join(' and ')} cost ${K.formSeconds(hurt.pen, race.D, c.sex, c.tier)} s.`, k: 'bad' });
    lines.push(...out.lines.map((t) => ({ t, k: raceK(t, out) })));
    K.saveCareer(c);
  });
  const done = () => { rec(); next(); };
  if (live && race.player) { runRace(app, { race, mode: 'player', myTeam, onEnd: rec, chute: () => wordAfter(c, race, meet, wi), press: () => talkAfter(c, race, meet), next: up, onDone: done, continueLabel: label, leave, onQuit: () => { void runOut(app, race).then(done); } }); return; }
  if (race.player?.ctrl) race.player.ctrl.auto = true;
  void runOut(app, race).then(() => { rec(); showResults(app, race, { mode: 'player', myTeam, next: up, onContinue: done, continueLabel: label }); });
}

/** @param {App} app @param {Meet} meet @param {Career} c @param {Line[]} lines @param {(live: boolean) => void} run */
function between(app, meet, c, lines, run) {
  const ev = T.nextEvent(c, meet), cur = T.meetInProgress(c, meet), P = T.plan(c, meet), me = P.find((x) => x.ev === ev), ago = me && [...P].reverse().find((x) => x.at < me.at && cur?.done[x.ev]?.time);
  const legs = me && ago ? `${T.clockOf(c, meet, P.map((x) => x.ev))(me.at)}, ${restText(me.at - ago.at)} after the ${isRelayKey(ago.ev) ? evShort(ago.ev) : eventIn(String(ago.ev))}. ${T.costNow(c, meet) >= 0.0005 ? `Your legs make you ${slower(T.costNow(c, meet))}.` : 'Your legs are fresh.'}` : '';
  bookBand(app, {
    crumbs: `<span class="tag">${esc(meet.name)}</span>`,
    title: esc(isRelayKey(ev) ? `Next: the ${evShort(ev)}` : `Next: the ${eventIn(String(ev))}`),
    head: `<p class="lead">${esc(`${isRelayKey(ev) ? `You run ${relayLine(cur?.relay)}. ` : ''}${legs}`)}</p>`,
    screen: 'career-double', body: panel('So far', logHtml(lines)),
    foot: `<button class="btn go" data-x="race">Race it</button><button class="btn" data-x="sim">Simulate it</button>${c.mp ? '' : '<button class="btn" data-x="out">Scratch it</button>'}`,
  });
  onPage({ sel: '[data-x]', click: (b) => {
    if (b.dataset.x === 'out') { if (ev != null) T.scratch(c, meet, ev, true); K.saveCareer(c); lines.push({ t: `You scratched the ${isRelayKey(ev) ? evShort(ev) : eventIn(String(ev))}.` }); }
    run(b.dataset.x === 'race');
  } });
}
