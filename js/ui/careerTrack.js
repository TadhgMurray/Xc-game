// The track season in a career (career.js): the meet heading on the hub, your events and the
// qualifying lists, the schedule and records, picking events, and racing a meet's events.

import { esc, fmtTime, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { eventName } from '../data/courses.js';
import { siteName } from '../game/training.js';
import * as K from '../game/career.js';
import * as T from '../game/track.js';
import * as I from '../game/indoor.js';
import { isRelayKey, relayLine } from '../game/careerRelay.js';
import { evShort } from '../data/events.js';
import { runRace } from './raceScreen.js';
import { forecastShort, forecastLines } from '../sim/weather.js';
import { showResults } from './results.js';
import { $, hit } from './screenTypes.js';
import { sgn, gainLines, newsLines } from './careerPanels.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Career} Career */
/** @typedef {import('./screenTypes.js').Meet} Meet */
/** @typedef {import('./screenTypes.js').SchedEntry} SchedEntry */
/** @typedef {import('./screenTypes.js').Line} Line */
/** @typedef {import('./screenTypes.js').Flash} Flash */
/** @typedef {import('./screenTypes.js').HistoryEntry} HistoryEntry */
/** @typedef {import('../game/track.js').Ev} Ev an event: a distance, or a relay's key */
/** @typedef {import('../game/careerRelay.js').RelayPick} RelayPick */
/** @typedef {import('../game/track.js').Entry} Entry */
/** @typedef {import('../game/track.js').Done} Done */
/** @typedef {import('../game/track.js').MeetState} Going */

/** @param {number | null | undefined} t */
export const markT = (t) => fmtTime(t, 2);
/** @type {Partial<Record<string, string>>} */
const WHY_TRACK = { injured: 'Injured', resting: 'Rested', redshirt: 'Redshirt', dnq: 'DNQ', notinvited: 'Not invited', none: 'Not held', notset: 'Not entered' };
/** @param {string | undefined} why */
const whyTrack = (why) => (why ? WHY_TRACK[why] : undefined) ?? 'DNS';

// the meet preview's forecast: one line, then the odds of a change
/** @param {import('../sim/types.js').Forecast | null | undefined} fc @param {{ temp: number, weather: string }} course */
export const fcText = (fc, course) => (fc ? esc(forecastShort(fc)) : `${course.temp}°C, ${esc(course.weather)}`);
/** @param {import('../sim/types.js').Forecast | null | undefined} fc @param {unknown} course */
export const fcMore = (fc, course) => (fc ? `<div class="mp-fc muted">${forecastLines(fc, course).slice(1).map(esc).join(' ')}</div>` : '');

/** why you're not running @param {Career} c @param {string | undefined} why */
function outLine(c, why) {
  if (why === 'injured' || why === 'resting') {
    return K.outThisWeek(c) === 'resting' ? `You're resting your ${siteName(c.ath, c.ath.body?.modeSite)} and will miss this one.` : 'You\'re injured and will miss this one.';
  }
  if (why === 'redshirt') return 'Redshirting.';
  return why === 'notinvited' ? 'It\'s invitation only, and you weren\'t invited.' : 'You didn\'t qualify.';
}
/** a double half done: how the first went, and what's next @param {Career} c @param {Meet} meet @param {Going} going @param {Ev[]} done */
function doneLine(c, meet, going, done) {
  const next = T.nextEvent(c, meet);
  return `${done.map((ev) => { const d = /** @type {Done} */ (going.done[ev]); return `${evShort(ev)} done: ${d.place ? `${ordinal(d.place)} in ${markT(d.time)}` : 'DNS'}`; }).join('; ')}. Next: ${isRelayKey(next) ? relayLine(going.relay) : `the ${eventName(String(next))}`}.`;
}
// the race-week heading on the hub: the meet, your events, where you are in a double
/** @param {Career} c @param {Meet} meet @param {Entry | null} en @param {Going | null} going */
export function trackMeetHead(c, meet, en, going) {
  const course = T.venueCourse(meet), cur = going ?? en;
  if (!cur) throw new Error('no entry for this meet');
  const done = going ? going.events.filter((ev) => going.done[ev]) : [];
  const evs = cur.events.filter((ev) => !isRelayKey(ev));
  const relay = 'relay' in cur ? cur.relay : null;
  const rel = relay && !going?.done[relay.key] ? ` Then ${relayLine(relay)}.` : '';
  /** @type {string} */
  let line;
  if (!evs.length) line = outLine(c, en?.why);
  else if (going && done.length) line = doneLine(c, meet, going, done);
  else line = (evs.length > 1 ? `${evs.map(eventName).join(', then ')}.` : `${eventName(evs[0])}.`) + rel;
  let tag = meet.big ? ', <span class="tag">Invitational</span>' : '';
  if (meet.champ) tag = ', <span class="tag red">Championship</span>';
  return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(course.name)}, ${esc(course.place)}, ${course.temp}°C, ${esc(course.weather)}${tag}${meet.needs ? ', <span class="tag">Qualifiers only</span>' : ''}</p>
    <p class="selline ${evs.length ? '' : 'out'}">${esc(line)}</p>`;
}

/** @param {{ on: boolean, sb: number | null, rank: number | null }} x */
function listRank(x) {
  const rank = x.rank ?? 0; // set whenever there's a mark and a standard
  if (x.on) return `<span class="tag green">~${ordinal(rank)}</span>`;
  if (!x.sb) return '';
  return rank <= 150 ? `~${ordinal(rank)}` : 'Not close';
}
/** @param {Career} c */
export function eventsPanel(c) {
  const events = T.seasonEvents(c);
  const ind = T.isIndoorSeason(c);
  const st = T.listStatus(c);
  return `<div class="panel"><div class="fc-h"><h3>Your events</h3><button class="btn small" data-act="t-events">Change</button></div>
    <p style="margin:0">${events.map((ev, i) => `<b>${esc(eventName(ev))}</b>${i === 0 && events.length > 1 ? ' <span class="muted">(main event)</span>' : ''}`).join(' + ')}</p>

    ${st.length ? `<span class="label" style="margin-top:10px">${ind ? 'NCAA Indoor list' : `NCAA First Round list (${esc(T.ncaaRegion(c.team.region))})`}</span><ul class="sched">${st.map((x) => `<li><span class="wk">${esc(eventName(x.ev).replace(' m', ''))}</span><span class="t">${x.sb ? `SB ${markT(x.sb)}` : 'No mark yet'}<small>Standard ${markT(x.std)}</small></span><span class="rs">${listRank(x)}</span></li>`).join('')}</ul><p class="muted" style="font-size:13px;margin:6px 0 0">${ind ? 'Top 16 go.' : 'Top 48 go.'}</p>` : ''}
  </div>`;
}

/** a schedule line's class @param {number} week @param {number} now */
export const weekCls = (week, now) => {
  if (week === now) return 'now';
  return week < now ? 'done' : '';
};
/** a meet's result on the schedule @param {Career} c @param {K.MeetEntry} x @param {SchedEntry} e */
function schedResult(c, x, e) {
  const res = c.results[c.season + ':' + x.meet.key];
  if (!res) return K.meetSkipped(c, x) && x.week <= e.week ? 'DNQ' : '';
  if (!('events' in res) || !res.events.length) return whyTrack(res.why);
  return res.events.map((r) => (r.place ? `${ordinal(r.place)} ${evShort(r.ev).replace(' m', '')}${r.pr ? ' PR' : ''}` : whyTrack(res.why))).join('<br>');
}
/** @param {Career} c @param {SchedEntry} e */
export function trackSchedPanel(c, e) {
  return `<div class="panel"><h3>Track schedule</h3><ul class="sched">${c.sched.filter((x) => x.type === 'meet').map((x) => {
    /** @type {Ev[]} */
    const evs = T.eventsFor(c);
    const q = x.meet.qualify ? evs.filter((ev) => c.qual[x.meet.key + ':' + ev]).map((ev) => eventName(ev).replace(' m', '')) : [];
    return `<li class="${weekCls(x.week, e.week)}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(T.venueName(x.meet))}${x.meet.needs ? ', qualifiers' : ''}${x.meet.double ? ', doubles' : ''}${x.meet.relays?.length ? `, ${esc(x.meet.relays.map(evShort).join(', '))}` : ''}${q.length ? `, <b>Q ${esc(q.join(', '))}</b>` : ''}</small></span><span class="rs">${schedResult(c, x, e)}</span></li>`;
  }).join('')}</ul></div>`;
}

/** @type {Partial<Record<string, string>>} */
const LVL = { hs: 'HS', college: 'College', pro: 'Pro' };
/** @typedef {ReturnType<typeof T.records>[number]} RecordRow */
/** @param {RecordRow} r @param {boolean} all */
function recordRow(r, all) {
  let third = r.sb ? markT(r.sb) : '—';
  if (all) third = String(r.n);
  return `<tr><td>${esc(eventName(r.ev))}</td><td class="r"><b>${r.pr ? markT(r.pr.time) : '—'}</b></td><td class="r">${third}</td><td>${r.pr ? `<small>${esc(r.pr.meet)}, ${LVL[r.pr.tier] ?? ''} S${r.pr.s}</small>` : '<small class="muted">no race yet</small>'}</td></tr>`;
}
// PRs and season bests by event, and the recent track races
/** @param {Career} c @param {{ all?: boolean }} [o] */
export function trackRecordsPanel(c, { all = false } = {}) {
  const rows = T.records(c);
  const hist = T.trackHistory(c).filter((h) => h.place);
  if (!rows.length && !hist.length) return '';
  return `<div class="panel"><h3>Track records</h3>
    ${rows.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Event</th><th class="r">PR</th>${all ? '<th class="r">Races</th>' : '<th class="r">Season best</th>'}<th>Set at</th></tr></thead><tbody>${rows.map((r) => recordRow(r, all)).join('')}</tbody></table></div>` : ''}
    ${hist.length ? `<details class="roster-peek" ${all ? 'open' : ''}><summary>Track results (${hist.length})</summary><ul class="sched">${hist.slice(all ? 0 : -8).reverse().map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${esc(eventName(h.event))}, ${esc(h.venue ?? '')}</small></span><span class="rs">${ordinal(h.place ?? 0)}, ${markT(h.time)}${h.pr ? ' <span class="tag green">PR</span>' : ''}${h.relay && h.split ? `<br><small>leg ${markT(h.split)}</small>` : ''}</span></li>`).join('')}</ul></details>` : ''}
  </div>`;
}

/** a mark, with PR or SB, and a relay leg's split @param {HistoryEntry} h */
function markCell(h) {
  if (!h.time) return '—';
  let tag = h.sb ? ' <span class="tag">SB</span>' : '';
  if (h.pr) tag = ' <span class="tag green">PR</span>';
  return `${markT(h.time)}${tag}${h.relay && h.split ? `<br><small class="muted">your leg ${markT(h.split)}</small>` : ''}`;
}
/** the season's track races @param {HistoryEntry[]} rows */
export function trackTable(rows) {
  return `<div class="tbl-wrap"><table class="res"><thead><tr><th class="opt">Wk</th><th>Meet</th><th>Event</th><th class="r">Place</th><th class="r">Time</th><th class="r opt">Form</th></tr></thead><tbody>
    ${rows.map((h) => `<tr><td class="opt">${h.week}</td><td>${esc(h.meet)}<br><small class="muted">${esc(h.venue ?? '')}</small></td><td class="nw">${esc(eventName(String(h.event)))}</td><td class="r">${h.place ? `${ordinal(h.place)} / ${h.of}` : whyTrack(h.why)}</td><td class="r">${markCell(h)}</td><td class="r opt">${h.form != null ? sgn(h.form) : '—'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No races this season.</td></tr>'}
  </tbody></table></div>`;
}

// what the indoor season holds, for the event picker
/** @param {Career} c */
function indoorLead(c) {
  if (c.tier === 'hs') return `An opener, ${c.region === 'Northeast' ? 'Millrose' : 'an invitational'}, league, state, then New Balance Nationals in Boston.`;
  if (c.tier === 'college') return 'Tyson, Valentine, conference, then NCAA Indoors at Fayetteville.';
  return 'Grand Prix, Millrose, Valentine, then US Indoors.';
}
/** @type {Record<import('./screenTypes.js').Tier, string>} */
const OUTDOOR = { hs: 'league, sectional, state and nationals at Hayward', college: 'conference, the First Round and NCAAs at Hayward', pro: 'Mt. SAC, Drake, Pre and US champs' };
const STD = {
  indoor: { hs: 'state indoor standard', college: 'NCAA Indoor standard', pro: 'national-class mark' },
  outdoor: { hs: 'state standard', college: 'NCAA First Round standard', pro: 'national-class mark' },
};

/** @typedef {ReturnType<typeof T.eventOutlook>[number]} Outlook */
/** @param {Career} c @param {Outlook[]} outlook @param {number[]} pick @param {boolean} indoor */
function pickerBody(c, outlook, pick, indoor) {
  const best = outlook[0].ev, stdName = STD[indoor ? 'indoor' : 'outdoor'][c.tier];
  /** @param {Outlook} o */
  const plan = (o) => {
    const i = pick.indexOf(o.ev), note = T.eventNote(c, o.ev, indoor);
    let role = i === 1 ? ', double' : '';
    if (i === 0) role = ', main';
    return `<button class="plan ${i >= 0 ? 'on' : ''}" data-ev="${o.ev}"><b>${esc(eventName(o.ev))}${role}</b><span>Trial ${markT(o.t)}<br>${o.ratio <= 1 ? 'Under' : `${((o.ratio - 1) * 100).toFixed(1)}% off`} the ${stdName} (${markT(o.std)})${o.ev === best ? '<br><b style="font:inherit;color:var(--turf)">Coach\'s pick</b>' : ''}${note ? `<br><small>${esc(note)}</small>` : ''}</span></button>`;
  };
  return `
    <p>${c.tier === 'pro' ? 'Pick an event.' : 'Pick one event, or two to double.'}</p>
    <div class="plan-grid">${outlook.map(plan).join('')}</div>
    ${indoor && I.relaysLine(c) ? `<p class="muted" style="font-size:14px;margin:0">${esc(I.relaysLine(c))}</p>` : ''}
    `;
}
/** one event, or two to double: the second tap on a third swaps out the second @param {number[]} pick @param {number} ev */
function togglePick(pick, ev) {
  const i = pick.indexOf(ev);
  if (i >= 0) return pick.length > 1 ? pick.filter((x) => x !== ev) : pick;
  return pick.length < 2 ? [...pick, ev] : [pick[0], ev];
}

/**
 * Pick one event, or two to double. Before the season (a page) or during it (a modal).
 * @param {App} app @param {Career} c @param {{ modal?: boolean, onDone?: () => void, indoor?: boolean }} o
 */
export function eventPicker(app, c, { modal = false, onDone, indoor = T.isIndoorSeason(c) }) {
  const t = T.ensureTrack(c);
  const outlook = T.eventOutlook(c, c.ath, indoor);
  /** @type {number[]} */
  let pick = [outlook[0].ev];
  if (modal) pick = [...T.seasonEvents(c)];
  else if (!indoor && t.chosen) pick = [...t.events];
  const done = () => {
    if (modal) { T.setEvents(c, pick); K.saveCareer(c); } else (indoor ? T.startIndoor : T.startTrack)(c, pick);
    onDone?.();
  };
  if (modal) {
    const html = () => `<h3>Your events</h3>${pickerBody(c, outlook, pick, indoor)}<div class="btn-row"><button class="btn go" data-ok="1">Save</button><button class="btn" data-no="1">Cancel</button></div>`;
    const m = app.modal(html());
    m.onclick = (e) => {
      const b = hit(e);
      if (e.target === m || b?.dataset.no) { app.closeModal(); return; }
      if (!b) return;
      if (b.dataset.ok) { app.closeModal(); done(); return; }
      if (b.dataset.ev) { pick = togglePick(pick, Number(b.dataset.ev)); $('.card', m).innerHTML = html(); }
    };
    return;
  }
  const page = () => {
    app.page(`
      <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">${esc(K.classLabel(c))}</span><span style="opacity:.85">${esc(fullName(c.ath))}, ${esc(c.team.name)}</span></div><h2>${indoor ? 'The indoor season' : 'The track season'}</h2>
        <p class="lead">${indoor ? indoorLead(c) : `Invitationals, relays, then ${OUTDOOR[c.tier]}.`}</p></div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:18px">
        ${pickerBody(c, outlook, pick, indoor)}
        <div class="btn-row"><button class="btn go" data-ok="1" style="font-size:20px">Start</button></div>
      </div></div>`, 'career-track');
  };
  page();
  $('#scr-page').onclick = (e) => {
    const b = hit(e); if (!b) return;
    if (b.dataset.ok) { done(); return; }
    if (b.dataset.ev) { pick = togglePick(pick, Number(b.dataset.ev)); page(); }
  };
}

/** @param {string} t */
const finishK = (t) => {
  if (/through to|national team|First Round standard/.test(t)) return 'good';
  return /^No season best|Not enough/.test(t) ? 'bad' : '';
};
/** @param {string} t @param {{ form?: { sec: number } | null }} out */
const raceK = (t, out) => {
  if (/^PR|^Season best|^You beat|fastest split on that leg/.test(t)) return 'good';
  if (!/^Race-day form/.test(t)) return '';
  return (out.form?.sec ?? -1) >= 0 ? 'good' : 'bad';
};

/**
 * Race (or simulate) your events at a track meet, one after the other, then close it out.
 * `after`: back to the career with the meet's report, `over` when the season has ended.
 * @param {App} app @param {Career} c @param {Meet} meet @param {boolean} live
 * @param {(flash: Flash, over: boolean) => void} after
 */
export function trackMeet(app, c, meet, live, after) {
  /** @type {Line[]} */
  const lines = [];
  if (!T.meetInProgress(c, meet)) { const rep = K.advanceWeek(c); T.beginMeet(c, meet); K.saveCareer(c); lines.push(...gainLines(rep)); }
  const finish = () => {
    /** @type {{ lines: string[] }} */
    const out = T.finishTrackMeet(c, meet);
    lines.push(...out.lines.map((t) => ({ t, k: finishK(t) })));
    const st = K.nextWeek(c); K.saveCareer(c);
    lines.push(...newsLines(c.news));
    after({ title: meet.name, lines }, st === 'season-end');
  };
  /** @param {boolean} go */
  const run = (go) => {
    const ev = T.nextEvent(c, meet);
    if (ev == null) { finish(); return; }
    raceEvent(app, c, meet, { ev, live: go, lines, next: () => (T.nextEvent(c, meet) != null ? between(app, meet, c, lines, run) : finish()) });
  };
  run(live);
}

/**
 * One event of a meet: race or simulate it, add its lines, then `next`.
 * @param {App} app @param {Career} c @param {Meet} meet
 * @param {{ ev: Ev, live: boolean, lines: Line[], next: () => void }} o
 */
function raceEvent(app, c, meet, { ev, live, lines, next }) {
  const cur = T.meetInProgress(c, meet);
  if (!cur) throw new Error('the meet has not begun');
  const nx = cur.events.at(cur.events.indexOf(ev) + 1);
  const relay = isRelayKey(ev);
  const race = relay ? T.buildTrackRace(c, meet, ev) : K.applyRaceHurt(c, T.buildTrackRace(c, meet, ev));
  const hurt = c.raceHurt;
  let label = 'Back to training';
  if (nx != null) label = isRelayKey(nx) ? `On to the ${evShort(nx)}` : `On to the ${eventName(nx)}`;
  const myTeam = T.meetInProgress(c, meet)?.unattached ? 'open' : c.team.id;
  const done = () => {
    /** @type {{ lines: string[], pr?: boolean, form?: { sec: number } | null }} */
    const out = T.recordTrackRace(c, race, meet, ev);
    const P = race.runners.find((/** @type {{ ath: { id: string } }} */ x) => x.ath.id === 'me');
    if (P?.time && !relay) lines.push({ t: `${eventName(ev)}: ${ordinal(P.place)} of ${race.runners.length} in ${markT(P.time)}.`, k: P.place <= 3 || out.pr ? 'good' : '' });
    if (relay && hurt) lines.push({ t: `Racing on ${hurt.why.join(' and ')} cost ${(hurt.pen * 100).toFixed(1)}%.`, k: 'bad' });
    if (P?.time && hurt && !relay) lines.push({ t: `Racing on ${hurt.why.join(' and ')} cost ${K.formSeconds(hurt.pen, race.D, c.sex, c.tier)} s.`, k: 'bad' });
    lines.push(...out.lines.map((t) => ({ t, k: raceK(t, out) })));
    next();
  };
  if (live && race.player) { runRace(app, { race, mode: 'player', myTeam, onDone: done, continueLabel: label, onQuit: () => { race.simulateToEnd(0.25); done(); } }); return; }
  if (race.player?.ctrl) race.player.ctrl.auto = true;
  race.simulateToEnd(0.25);
  showResults(app, race, { mode: 'player', myTeam, onContinue: done, continueLabel: label });
}

/**
 * Between the two races of a double.
 * @param {App} app @param {Meet} meet @param {Career} c @param {Line[]} lines @param {(live: boolean) => void} run
 */
function between(app, meet, c, lines, run) {
  const ev = T.nextEvent(c, meet);
  const cur = T.meetInProgress(c, meet);
  const head = isRelayKey(ev) ? `Next: the ${evShort(ev)}` : `Next: the ${eventName(String(ev))}`;
  const lead = isRelayKey(ev) ? `You run ${relayLine(cur?.relay)}.` : 'Your second race of the meet, so your legs won\'t be quite fresh.';
  app.page(`
      <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">${esc(meet.name)}</span></div><h2>${esc(head)}</h2><p class="lead">${esc(lead)}</p></div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:18px">
        <div class="panel"><h3>So far</h3><div class="log">${lines.map((l) => `<p class="${l.k ?? ''}">${esc(l.t)}</p>`).join('')}</div></div>
        <div class="btn-row"><button class="btn go" data-x="race" style="font-size:20px">Race it</button><button class="btn" data-x="sim">Simulate it</button></div>
      </div></div>`, 'career-double');
  $('#scr-page').onclick = (e) => { const x = hit(e, '[data-x]')?.dataset.x; if (x) run(x === 'race'); };
}
