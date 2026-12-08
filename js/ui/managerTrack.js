// Team manager screens for the rest of the year: the track week's entries (events, relays,
// rest), meet day (each race watched or simulated), the end of the indoor and outdoor
// seasons, and the panels for honours, programme records, rival programmes and the lists.

import { esc, fmtTime, ordinal } from '../util.js';
import { eventName, courseById } from '../data/courses.js';
import { EVENTS } from '../data/events.js';
import { ATTRS } from '../sim/athlete.js';
import * as D from '../game/manager.js';
import * as TM from '../game/managerTrack.js';
import * as T from '../game/track.js';
import * as CR from '../game/careerRelay.js';
import { factsRow } from './facts.js';
import { runRace } from './raceScreen.js';
import { onPage, q, flashHtml, logHtml, or, plural, BIG } from './pageKit.js';
import { results } from './results.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Dynasty} Dynasty */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {NonNullable<ReturnType<typeof D.byId>>} Ath a runner on the roster */
/** @typedef {import('../game/manager.js').DMeet} Meet */

const { ovr, fullName, shortName } = D;
/** @type {Record<string, { short: string } | undefined>} */
const EV = EVENTS;
/** @type {Record<string, string | undefined>} */
const WHY = TM.WHY;
/** @type {Record<string, string | undefined>} */
const PART_NAME = TM.PART_NAME;
/** @type {Record<string, string | undefined>} */
const RIVAL_KIND = TM.RIVAL_KIND;
/** @param {number | string | undefined} ev (a row with no event reads as it always has) */
const evShort = (ev) => EV[String(ev)]?.short ?? eventName(String(ev));
/** @param {Race} r */
const raceLabel = (r) => (r.relay !== undefined ? CR.relayName(r.relay) : eventName(r.ev));
/** @param {Dynasty} d @param {string} id */
const who = (d, id) => D.byId(d, id) ?? { first: '?', last: '' };
const SM = 'margin:0 0 4px;font-size:14px';
/** @type {Record<string, string>} */
const PART_WORD = { indoor: 'Indoor season', outdoor: 'Outdoor track', xc: 'Cross country' };
/** @param {Dynasty} d */
export const partWord = (d) => PART_WORD[TM.partOf(d)];

/** what a meet holds, in a line @param {Dynasty} d @param {Meet} meet */
function holds(d, meet) {
  /** @type {number[]} */
  const evs = meet.offer ?? T.meetEvents(meet, d.sex) ?? TM.eventChoices(d);
  /** @type {string[] | undefined} */
  const relays = meet.relays;
  return `${evs.map(evShort).join(', ')}${relays?.length ? `; relays: ${relays.map(CR.relayShort).join(', ')}` : ''}`;
}
/** @param {Meet} meet */
function meetTags(meet) {
  let kind = '';
  if (meet.champ) kind = ' <span class="tag red">Championship</span>';
  else if (meet.big) kind = ' <span class="tag">Invitational</span>';
  return `${kind}${meet.needs ? ' <span class="tag">Qualifiers only</span>' : ''}\
${meet.invite ? ' <span class="tag">Invitation only</span>' : ''}`;
}
/**
 * the meet in the week card
 * @param {Dynasty} d @param {Meet | null} meet this week's @param {boolean} _raceWeek @param {boolean} skipped
 */
export function trackWeekCard(d, meet, _raceWeek, skipped) {
  if (!meet) return `<h3>Training week</h3><p class="muted" style="margin:4px 0 0">${nextMeetLine(d)}</p>`;
  return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(T.venueName(meet))}. ${esc(holds(d, meet))}.${meetTags(meet)}</p>
    ${skipped ? `<p class="muted" style="margin:4px 0 0">${meet.needs ? 'Nobody qualified.' : 'Nobody entered.'} A training week.</p>` : ''}`;
}
/** @param {Dynasty} d */
const nextMeet = (d) => d.sched.slice(d.wi + 1).flatMap((x) => (x.type === 'meet' ? [x] : [])).at(0);
/** @param {Dynasty} d */
export function nextMeetLine(d) {
  const nx = nextMeet(d);
  return nx ? `Next meet: ${nx.meet.name}, week ${nx.week}.` : 'No more meets.';
}
/** the meet the entries are for: this week's, or the next one @param {Dynasty} d @returns {Meet | null} */
export function entryMeet(d) {
  const e = D.current(d);
  if (e?.type === 'meet') return e.meet;
  return nextMeet(d)?.meet ?? null;
}

/** @typedef {import('../game/managerTrack.js').Slot} Race a race of the meet */
/** @typedef {{ races: Race[], why: Record<string, string | undefined> }} Entries */

/** the relays' leg pickers @param {Dynasty} d @param {Meet} meet @param {Entries} en */
function relayPickers(d, meet, en) {
  /** @type {string[]} */
  const keys = meet.relays ?? [];
  const pool = d.roster.filter((/** @type {Ath} */ a) => !(a.injury > 0) && !TM.isRedshirt(d, a) && !TM.resting(d, a));
  return keys.map((key) => {
    const r = en.races.find((x) => x.relay === key);
    /** @type {number[]} */
    const legs = TM.relayLegs(key);
    /** @type {string[]} */
    const cur = r?.ids ?? TM.relaySquad(d, key) ?? [];
    let note = '';
    if (!r && meet.needs) note = ', not qualified';
    /** @param {number} m @param {number} i */
    const leg = (m, i) => `<label><span>Leg ${i + 1}, ${m} m</span><select data-rleg="${key}:${i}" \
aria-label="${esc(CR.relayShort(key))} leg ${i + 1}">${pool.map((/** @type {Ath} */ a) => `<option value="${a.id}" \
${cur[i] === a.id ? 'selected' : ''}>${esc(shortName(a))}</option>`).join('')}</select></label>`;
    return `<div class="mt-relay"><span class="label">${esc(CR.relayName(key))}${note}</span>
      <div class="mt-legs">${legs.map(leg).join('')}</div></div>`;
  }).join('');
}
/** one runner's row: their events and where they stand @param {Dynasty} d @param {Meet | null} meet @param {Entries} en */
const runnerRow = (d, meet, en) => (/** @type {Ath} */ a) => {
  /** @type {number[]} */
  const mine = TM.eventsOf(d, a);
  const ins = en.races.flatMap((r) => (r.relay === undefined && r.ids.includes(a.id) ? [evShort(r.ev)] : []));
  const why = en.why[a.id];
  let st = '';
  if (ins.length) st = `<span class="tag green">${esc(ins.join(', '))}</span>`;
  else if (why) st = `<span class="tag">${esc(WHY[why] ?? 'Out')}</span>`;
  const rest = meet && !(a.injury > 0) && !TM.isRedshirt(d, a)
    ? `<button class="btn small ghost mt-rest" data-trest="${a.id}">${TM.resting(d, a) ? 'Race them' : 'Rest'}</button>` : '';
  const chips = TM.eventChoices(d).map((/** @type {number} */ ev) => {
    const i = mine.indexOf(ev);
    return `<button class="chip ${i >= 0 ? 'on' : ''}" data-tev="${a.id}:${ev}" aria-pressed="${i >= 0}">\
${esc(evShort(ev))}${i === 0 && mine.length > 1 ? ' ★' : ''}</button>`;
  }).join('');
  return `<li><div class="mt-r-h"><button class="linkish" data-ath="${a.id}">${esc(fullName(a))}</button>\
<small>${esc(TM.yrText(d, a, D.yrLabel))}, ${ovr(a.a)}</small>${st}${rest}</div>
        <div class="chips small">${chips}</div></li>`;
};
/** @param {Dynasty} d @param {Meet | null} meet */
function ruleText(d, meet) {
  if (!meet) return 'three a team in an event';
  /** @type {number} */
  const n = TM.perEvent(d, meet);
  return n >= 99 ? 'every qualifier' : `${n} a team in an event, the best suited first`;
}
/** Events and entries: each runner's events, who's in what at the meet, the relay legs. @param {Dynasty} d */
export function entriesPanel(d) {
  const meet = entryMeet(d);
  // (its races carry `ev` or `relay`, not both)
  const en = /** @type {Entries} */ (meet ? TM.meetEntries(d, meet) : { races: [], why: {} });
  const rows = [...d.roster].sort((/** @type {Ath} */ x, /** @type {Ath} */ y) => ovr(y.a) - ovr(x.a));
  return `<div class="panel mt-entries"><div class="fc-h"><h3>Events and entries</h3>\
${meet ? `<span class="muted" style="font-size:14px">${esc(meet.name)}</span>` : ''}</div>
    <p class="muted mt-rule">Up to two events each (one where the meet allows no double), ${ruleText(d, meet)}. \
Tap an event to add or drop it.</p>
    <ul class="mt-runners">${rows.map(runnerRow(d, meet, en)).join('')}</ul>${meet ? relayPickers(d, meet, en) : ''}</div>`;
}
/** clicks for the entries panel; true when handled @param {Dynasty} d @param {HTMLElement} b */
export function onEntryClick(d, b) {
  const { tev, trest } = b.dataset;
  if (tev) {
    const [id, ev] = tev.split(':');
    const a = D.byId(d, id);
    if (a) TM.toggleEvent(d, a, +ev);
    return true;
  }
  if (trest) { TM.setResting(d, trest, !TM.resting(d, D.rosterAth(d, trest))); return true; }
  return false;
}
/** changes for the entries panel; true when handled @param {Dynasty} d @param {HTMLInputElement} t */
export function onEntryChange(d, t) {
  if (!t.dataset.rleg) return false;
  const [key, leg] = t.dataset.rleg.split(':');
  TM.setRelayLeg(d, key, +leg, t.value);
  return true;
}

// ---------------------------------------------------------------- meet day
/** @typedef {import('../game/managerTrack.js').MeetDay} MeetNow */

/** a race's names and result @param {Dynasty} d @param {MeetNow} tm */
const raceCard = (d, tm) => (/** @type {Race} */ r) => {
  const dn = tm.done[r.k];
  let names, res = '';
  if (r.relay) {
    /** @type {number[]} */
    const legs = TM.relayLegs(r.relay);
    names = r.ids.map((id, i) => `${esc(shortName(who(d, id)))} <small class="muted">${legs[i]}</small>`).join(', ');
  } else names = r.ids.map((id) => esc(fullName(who(d, id)))).join(', ');
  if (dn && r.relay) res = dn.place ? `${ordinal(dn.place)} of ${dn.of} in ${fmtTime(dn.time ?? 0, 2)}` : 'Did not finish';
  else if (dn) {
    res = (dn.rows ?? []).map((x) => `${esc(shortName(who(d, x.id)))} ${ordinal(x.place)}, ${fmtTime(x.time, 2)}\
${x.pr ? ' <b class="pr">PR</b>' : ''}`).join('<br>') || 'Nobody finished';
  }
  const btns = `<button class="btn small go" data-watch="${esc(r.k)}">Watch</button> \
<button class="btn small" data-sim="${esc(r.k)}">Simulate</button>`;
  return `<li class="${dn ? 'done' : ''}"><span class="t"><b>${esc(raceLabel(r))}</b><small>${names}</small></span>\
<span class="rs">${dn ? res : btns}</span></li>`;
};
/**
 * the distance points line at a championship
 * @param {Dynasty} d @param {Meet} meet @param {MeetNow} tm @returns {import('./facts.js').Fact | null}
 */
function pointsFact(d, meet, tm) {
  if (!meet.champ || !Object.keys(tm.pts).length) return null;
  const pts = Object.entries(tm.pts).flatMap(([id, n]) => (n === undefined ? [] : [/** @type {const} */ ([id, n])]))
    .sort((x, y) => y[1] - x[1]);
  const i = pts.findIndex(([id]) => id === d.team.id);
  return ['Distance points', i >= 0 ? `${ordinal(i + 1)}, ${pts[i][1]}` : 'None yet'];
}
/**
 * Meet day: each race watched or simulated; `done(lines, st)` goes back to the programme.
 * @param {App} app @param {Dynasty} d
 * @param {{ lines0?: Line[], done: (lines: Line[], st: string) => void }} o
 */
export function meetDay(app, d, { lines0 = [], done }) {
  const e = D.current(d), meet = D.meetOf(e);
  if (!meet) throw new Error('meet day on a training week');
  const tm = TM.meetNow(d) ?? TM.beginMeet(d, meet);
  const log = (tm.log ??= []);
  const left = tm.races.filter((r) => !tm.done[r.k]);
  /** @type {(import('./facts.js').Fact | null)[]} */
  const facts = [['Venue', T.venueName(meet)], ['Races', `${tm.races.length - left.length} of ${tm.races.length} run`],
    pointsFact(d, meet, tm)];
  const btn = left.length ? `<button class="btn" data-x="rest">Simulate the rest</button>`
    : `<button class="btn go" data-x="finish" ${BIG}>Finish the meet</button>`;
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><span class="tag">Meet day</span><span>${esc(partWord(d))}, week ${e.week}</span></div>
      <h2>${esc(meet.name)}</h2>
      ${factsRow(facts)}
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:18px;max-width:900px">
      ${tm.races.length ? `<ul class="sched mt-races">${tm.races.map(raceCard(d, tm)).join('')}</ul>` : '<p>Nobody is racing.</p>'}
      ${log.length ? `<div class="panel"><h3>So far</h3>${logHtml(log)}</div>` : ''}
      <div class="btn-row">${btn}</div>
    </div></div>`, 'mgr-meet');
  const again = () => meetDay(app, d, { lines0, done });
  /** @param {NonNullable<ReturnType<typeof TM.buildRace>>} race */
  const after = (race) => { log.push(...TM.recordRace(d, meet, race)); D.saveDynasty(d); again(); };
  /** the race for `k`, or null when nobody is in it (then it's done) @param {string} k */
  const build = (k) => { const race = TM.buildRace(d, meet, k); if (!race) tm.done[k] = { rows: [] }; return race; };
  const on = { mode: /** @type {const} */ ('manager'), myTeam: d.team.id, continueLabel: 'Back to the meet' };
  onPage({ click: (b) => {
    const k = b.dataset.watch ?? b.dataset.sim;
    if (k) {
      const race = build(k);
      if (!race) return again();
      if (b.dataset.watch) {
        return runRace(app, { race, ...on, onDone: () => after(race), onQuit: () => { race.simulateToEnd(0.25); after(race); } });
      }
      race.simulateToEnd(0.25);
      return results(app, race, { ...on, onContinue: () => after(race) });
    }
    if (b.dataset.x === 'rest') {
      for (const r of left) {
        const race = build(r.k);
        if (!race) continue;
        race.simulateToEnd(0.4);
        log.push(...TM.recordRace(d, meet, race));
      }
      D.saveDynasty(d);
      return again();
    }
    if (b.dataset.x === 'finish') {
      const lines = [...TM.finishMeet(d, meet), ...log, ...lines0];
      const st = D.nextWeek(d);
      D.saveDynasty(d);
      done(lines, st);
    }
  } });
}

// ---------------------------------------------------------------- the end of a track season
/** the season's honours, a panel @param {import('../game/manager.js').Honour[]} hon */
const honoursHtml = (hon) => (hon.length ? `<div class="panel"><h3>Honours</h3><ul class="mt-hon">\
${hon.map((h) => `<li>${esc(TM.honourText(h))}</li>`).join('')}</ul></div>` : '');
/** @typedef {ReturnType<typeof TM.recordList>[number]} Rec */
/** @param {Rec[]} recs */
const recsHtml = (recs) => (recs.length ? `<ul class="mt-hon">${recs.map((r) => `<li>${esc(r.label)}: \
<b class="num">${fmtTime(r.time, 2)}</b>, ${esc(r.name)}</li>`).join('')}</ul>` : '<p class="muted">None broken.</p>');
/** @typedef {import('../game/manager.js').Result} Hist */
/** @param {Hist} h */
const histRow = (h) => `<tr><td>${h.week}</td><td>${esc(h.meet)}</td>\
<td class="r">${h.teamPlace ? `${ordinal(h.teamPlace)} / ${h.of}` : '—'}</td>\
<td>${h.top ? `${esc(h.top.name)}, ${esc(evShort(h.top.ev))} (${ordinal(h.top.place)})` : '—'}</td></tr>`;
/**
 * The end of the indoor or outdoor season.
 * @param {App} app @param {Dynasty} d @param {Flash | null | undefined} flash
 * @param {{ offseason: () => void, start: (part: import('../game/manager.js').Part) => void }} o
 */
export function partEnd(app, d, flash, { offseason, start }) {
  const part = TM.partOf(d);
  TM.closePart(d);
  D.saveDynasty(d);
  const rows = d.history.filter((h) => h.s === d.season && h.track && h.part === part);
  const hon = TM.honoursFor(d, d.season, part);
  const recs = TM.recordList(d).filter((r) => r.s === d.season && r.part === part);
  const prs = rows.reduce((s, h) => s + (h.prs ?? 0), 0);
  const canOut = part === 'indoor';
  const recNote = recs.length ? `, ${recs.length} programme record${recs.length > 1 ? 's' : ''}` : '';
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" id="m-menu">← Menu</button>\
<span class="tag">Season ${d.season}</span></div><h2>${canOut ? 'Indoor season over' : 'Track season over'}</h2>
      <p class="lead">${plural(rows.length, 'meet')}, ${plural(prs, 'PR')}${recNote}.</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px">
      ${flash ? flashHtml(flash) : ''}
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Wk</th><th>Meet</th><th class="r">Points</th>\
<th>Best result</th></tr></thead><tbody>
        ${rows.map(histRow).join('')}
      </tbody></table></div>
      <div class="grid2" style="align-items:start">
        ${honoursHtml(hon)}
        <div class="panel"><h3>Programme records</h3>${recsHtml(recs)}</div>
      </div>
      <div class="btn-row">${canOut ? `<button class="btn go" data-x="outdoor" ${BIG}>Outdoor season</button>` : ''}\
<button class="btn ${canOut ? '' : 'go'}" data-x="off" ${canOut ? '' : BIG}>Graduation and recruiting</button></div>
    </div></div>`, 'mgr-partend');
  /** @type {HTMLElement} */ (q('#m-menu')).onclick = (e) => { e.stopPropagation(); app.home(); };
  onPage({ sel: '[data-x]', click: (b) => (b.dataset.x === 'outdoor' ? start('outdoor') : offseason()) });
}
/** the choice at the end of cross country @param {Dynasty} d */
export function xcEndButtons(d) {
  const ind = TM.canStart(d, 'indoor');
  return `${ind ? `<button class="btn go" data-x="indoor" ${BIG}>Indoor season</button>` : ''}\
<button class="btn ${ind ? '' : 'go'}" data-x="outdoor" ${ind ? '' : BIG}>${ind ? 'Skip indoors' : 'Outdoor track season'}</button>\
<button class="btn ghost" id="m-off">Skip track: graduation and recruiting</button>
    <p class="muted" style="flex-basis:100%;margin:4px 0 0;font-size:14px">\
${ind ? 'Indoors first, then outdoors.' : esc(or(TM.noIndoorWhy(d), ''))} Seniors graduate after the track season.</p>`;
}

/** @typedef {import('../game/manager.js').Result} RevRow */
/** @param {RevRow} h */
const revRow = (h) => `<tr><td>${h.week}</td><td>${esc(h.meet)}</td><td>${esc(courseById(h.course)?.name)}</td>\
<td class="r">${h.teamPlace ? `${ordinal(h.teamPlace)} / ${h.of}` : '—'}</td><td class="r">${h.score ?? '—'}</td>\
<td>${h.top ? `${esc(h.top.name)} (${ordinal(h.top.place)})` : '—'}</td></tr>`;
/**
 * The end of cross country: the season's review, then indoors, outdoors or the off-season.
 * @param {App} app @param {Dynasty} d @param {Flash | null | undefined} flash
 * @param {{ offseason: () => void, start: (part: import('../game/manager.js').Part) => void }} o
 */
export function xcEnd(app, d, flash, { offseason, start }) {
  const rev = D.seasonReview(d);
  TM.closePart(d);
  D.saveDynasty(d);
  const hon = TM.honoursFor(d, d.season, 'xc');
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" id="m-menu">← Menu</button>\
<span class="tag">Season ${d.season} review</span></div><h2>${rev.met ? 'Goal met' : 'Goal missed'}</h2>
      <p class="lead">${esc(d.team.name)} finish the year ranked ${rev.rank ? ordinal(rev.rank) : 'outside the top 25'}. \
Goal: ${esc(rev.goal.text)}</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px">
      ${flash ? flashHtml(flash) : ''}
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Wk</th><th>Meet</th><th>Course</th><th class="r">Team</th>\
<th class="r">Score</th><th>First runner</th></tr></thead><tbody>
        ${rev.rows.map(revRow).join('')}
      </tbody></table></div>
      ${honoursHtml(hon)}
      <div class="btn-row">${xcEndButtons(d)}</div>
    </div></div>`);
  // saved: Continue programme comes back here
  /** @type {HTMLElement} */ (q('#m-menu')).onclick = (e) => { e.stopPropagation(); app.home(); };
  /** @type {HTMLElement} */ (q('#m-off')).onclick = offseason;
  onPage({ sel: '[data-x]', click: (b) => {
    const x = b.dataset.x;
    if (x === 'indoor' || x === 'outdoor') start(x);
  } });
}

// ---------------------------------------------------------------- panels
/** @param {Dynasty} d */
export function honoursPanel(d) {
  const list = [...d.honours].reverse().slice(0, 24);
  return list.length ? `<div class="panel"><h3>Honours</h3><ul class="mt-hon">${list.map((h) => `<li><span class="muted">\
S${h.s}, ${esc(PART_NAME[h.part] ?? '')}:</span> ${esc(TM.honourText(h))}</li>`).join('')}</ul></div>` : '';
}
/** @param {Dynasty} d */
export function recordsPanel(d) {
  const list = TM.recordList(d);
  const rows = list.map((r) => `<tr><td>${esc(r.label)}</td><td class="r num">${fmtTime(r.time, r.part === 'xc' ? 1 : 2)}</td>\
<td>${esc(r.name)}</td><td class="opt muted">S${r.s}, ${esc(r.meet)}</td></tr>`).join('');
  return `<div class="panel"><h3>Programme records</h3>${list.length ? `<div class="tbl-wrap"><table class="res"><thead><tr>\
<th>Event</th><th class="r">Mark</th><th>Who</th><th class="opt">When</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : '<p class="muted">Set as you race.</p>'}</div>`;
}
/** @typedef {{ w: number, l: number, last?: { won: boolean, meet: string } }} H2H */
/** @param {Dynasty} d */
export function rivalsPanel(d) {
  /** @type {{ id: string, kind: string }[]} */
  const rv = d.rivals ?? [];
  if (!rv.length) return '';
  /** @type {Record<string, H2H | undefined>} */
  const h2h = d.h2h;
  const row = (/** @type {{ id: string, kind: string }} */ r) => {
    const h = h2h[r.id] ?? { w: 0, l: 0 };
    /** @type {{ colors?: string[] }} */
    const t = D.teamName(d, r.id);
    const last = h.last ? `, last: ${h.last.won ? 'ahead' : 'behind'} at the ${esc(h.last.meet)}` : '';
    return `<li><span class="wk"><span class="swatch" style="background:${t.colors?.[0] ?? '#888'};width:10px;height:18px">\
</span></span><span class="t">${esc(TM.rivalName(d, r.id))}<small>${esc(RIVAL_KIND[r.kind] ?? '')}${last}</small></span>\
<span class="rs"><b>${h.w}–${h.l}</b></span></li>`;
  };
  return `<div class="panel"><h3>Rival programmes</h3><ul class="sched">${rv.map(row).join('')}</ul>
    <p class="muted" style="font-size:13px;margin:6px 0 0">Ahead or behind on team score in cross country \
and on distance points at track championships.</p></div>`;
}
/** @param {Dynasty} d */
export function listPanel(d) {
  const rows = TM.listRows(d);
  if (!rows.length) return '';
  const ind = d.part === 'indoor';
  const list = rows.slice(0, 10).map((r) => `<li><span class="wk">${r.on ? `~${r.rank}` : '—'}</span><span class="t">\
${esc(r.name)}<small>${esc(eventName(r.ev))}, standard ${fmtTime(r.std, 2)}</small></span>\
<span class="rs num">${fmtTime(r.sb, 2)}</span></li>`).join('');
  return `<div class="panel"><h3>${ind ? 'NCAA Indoor list' : 'First Round list'}</h3><p class="muted" \
style="font-size:14px;margin:0 0 6px">Top ${ind ? 16 : 48} go${ind ? '' : `, ${T.ncaaRegion(d.team.region ?? d.region)} region`}.\
</p><ul class="sched">${list}</ul></div>`;
}
/** @param {{ ev: number, time?: number, sb?: number | null }[]} ps @param {'time' | 'sb'} k */
const marks = (ps, k) => ps.map((p) => `${esc(evShort(p.ev))} <span class="num">${fmtTime(p[k] ?? 0, 2)}</span>`).join(', ');
/** the athlete card's track lines @param {Dynasty} d @param {Ath} a */
export function athleteTrack(d, a) {
  const prs = TM.prList(a);
  const sbs = TM.inTrack(d) ? TM.seasonBests(d, a) : [];
  const hon = d.honours.filter((h) => h.id === a.id).slice(-6).reverse();
  /** @type {number[]} */
  const evs = TM.eventsOf(d, a);
  const hons = hon.map((h) => esc(TM.honourText(h).replace(`${h.name}: `, ''))).join('; ');
  return `<p style="margin:8px 0 4px;font-size:14px"><b>Events</b>: ${evs.map((ev) => esc(eventName(ev))).join(', ')}\
${d.part === 'indoor' ? ' (indoors)' : ''}.</p>
    ${prs.length ? `<p style="${SM}"><b>PRs</b>: ${marks(prs, 'time')}</p>` : ''}
    ${sbs.length ? `<p style="${SM}"><b>Season bests</b>: ${marks(sbs, 'sb')}</p>` : ''}
    ${hon.length ? `<p class="muted" style="${SM}">${hons}</p>` : ''}`;
}

// ---------------------------------------------------------------- recruiting
/** a ceiling in stars, the empty ones faint @param {number} n */
export const potStars = (n) => '★'.repeat(n) + '<span style="opacity:.25">' + '★'.repeat(5 - n) + '</span>';
const stars = potStars;
const ATTR = ATTRS;
let SORT = 'ovr'; // kept between visits
/** @typedef {Ath} Prospect */
/** @type {Record<string, (a: Prospect, b: Prospect) => number>} */
const RSORTS = { pot: (a, b) => b.scout - a.scout, int: (a, b) => (b.interest ?? 0) - (a.interest ?? 0) };
/** @param {number} i */
const interestColour = (i) => {
  if (i > 0.6) return 'var(--turf)';
  return i > 0.35 ? 'var(--gold)' : 'var(--flag)';
};
/** @param {Dynasty} d @param {boolean} isC */
const prospectRow = (d, isC) => (/** @type {Prospect} */ p) => {
  let offer = isC ? 'Offer' : 'Keep';
  if (p.offered) offer = isC ? 'Offered' : 'Keeping';
  return `<tr class="${p.offered ? 'mine' : ''}"><td><b>${esc(fullName(p))}</b>\
${p.tr ? ` <span class="tag" title="In the transfer portal">Transfer, ${D.yrLabel(p.yr)}</span>` : ''}</td>\
${isC ? `<td>${esc(p.from)}</td>` : ''}<td class="r"><b>${ovr(p.a)}</b></td><td class="stars" title="${p.scouted ? 'Scouted' : 'Estimate'}">\
${stars(D.potStars(p.scout, d.tier))}${p.scouted ? '' : ' <span class="muted" style="font-size:13px">?</span>'}</td>
          ${ATTR.slice(0, 5).map((x) => `<td class="r">${Math.round(p.a[x.k])}</td>`).join('')}
          ${isC ? `<td><span class="bar" style="display:inline-block;width:70px;height:8px;background:var(--chalk);overflow:hidden;\
vertical-align:middle"><i style="display:block;height:100%;width:${(p.interest ?? 0) * 100}%;background:${interestColour(p.interest ?? 0)}"></i>\
</span> ${Math.round((p.interest ?? 0) * 100)}%</td>` : ''}
          <td style="white-space:nowrap"><button class="btn small" data-scout="${p.id}" ${p.scouted || d.points <= 0 ? 'disabled' : ''}>Scout</button>\
${isC ? ` <button class="btn small" data-visit="${p.id}" ${d.points <= 0 ? 'disabled' : ''}>Visit</button>` : ''} \
<button class="btn small ${p.offered ? 'dark' : ''}" data-offer="${p.id}">${offer}</button></td></tr>`;
};
/** who left: graduates and transfers @param {Dynasty} d @param {Ath[] | undefined} grads */
function leavers(d, grads) {
  /** @type {(Ath | { name: string, ovr: number })[]} */
  const g = grads ?? d.grads ?? [];
  const left = d.left ?? [];
  return `${g.length ? `Graduating: ${g.map((x) => esc('name' in x ? x.name : fullName(x))).join(', ')}. ` : ''}\
${left.length ? `Transferred out: ${left.map((x) => esc(x.name)).join(', ')}. ` : ''}`;
}
/**
 * Recruiting (college) or tryouts (high school); `signed` shows the programme after signing day.
 * @param {App} app @param {Dynasty} d @param {Ath[] | undefined} grads @param {(flash: Flash) => void} signed
 */
export function recruiting(app, d, grads, signed) {
  const isC = d.tier === 'college';
  const pros = d.prospects ?? []; // there in the off-season
  const offers = pros.filter((p) => p.offered).length;
  /** @type {number} */
  const slots = D.slots(d);
  const list = [...pros].sort(RSORTS[SORT] ?? ((a, b) => ovr(b.a) - ovr(a.a)));
  /** @type {[string, string][]} */
  const sorts = [['ovr', 'Ready now'], ['pot', 'Ceiling'], ...(isC ? /** @type {[string, string][]} */ ([['int', 'Interest']]) : [])];
  const tag = 'class="tag" style="font-size:16px;padding:6px 10px"';
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button>\
<span class="tag">Off-season ${d.season}</span></div><h2>${isC ? 'Recruiting' : 'Tryouts'}</h2>
      <p class="lead">${leavers(d, grads)}${plural(slots, 'roster spot')} open. ${isC ? 'Scout, visit, offer.' : 'Scout, then keep who you want.'}</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:16px">
      <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
        <span ${tag}>${plural(d.points, isC ? 'scouting / visit point' : 'scouting point')}</span>
        <span ${tag}>${plural(offers, isC ? 'offer' : 'pick')}, ${plural(slots, 'spot')}</span>
        <span class="seg" data-sort>${sorts.map(([k, l]) => `<button data-sort="${k}" class="${SORT === k ? 'on' : ''}">${l}</button>`).join('')}</span>
      </div>
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Name</th>${isC ? '<th>From</th>' : ''}<th class="r">OVR</th><th>Ceiling</th>\
${ATTR.slice(0, 5).map((x) => `<th class="r">${x.short}</th>`).join('')}${isC ? '<th>Interest</th>' : ''}<th></th></tr></thead><tbody>
        ${list.map(prospectRow(d, isC)).join('')}
      </tbody></table></div>
      <div class="btn-row"><button class="btn go" id="sign" ${BIG}>${isC ? 'Signing day' : 'Finalise the roster'}</button></div>
    </div></div>`, 'mgr-recruit');
  const again = () => recruiting(app, d, grads, signed);
  onPage({ click: (b) => {
    const { nav, sort, scout, visit, offer } = b.dataset;
    if (nav === 'home') return app.home(); // saved: Continue programme comes back here
    if (sort) { SORT = sort; return again(); }
    if (scout) D.scout(d, scout);
    else if (visit) D.visit(d, visit);
    else if (offer) {
      const p = /** @type {Prospect} */ (pros.find((x) => x.id === offer));
      const cap = isC ? slots + 3 : slots;
      if (!p.offered && pros.filter((x) => x.offered).length >= cap) return app.toast(isC ? `You can have ${cap} offers out at once.` : 'No roster spots left.');
      p.offered = !p.offered;
    } else if (b.id === 'sign') return signingDay(d, isC, signed);
    else return;
    D.saveDynasty(d);
    again();
  } });
}
/** @param {Dynasty} d @param {boolean} isC @param {(flash: Flash) => void} signed */
function signingDay(d, isC, signed) {
  /** @type {{ signed: Ath[], lost: Ath[], walk: Ath[] }} */
  const r = D.signingDay(d);
  signed({ title: isC ? 'Signing day' : 'Roster set', lines: [
    ...r.signed.map((p) => ({ t: `${fullName(p)} signed. OVR ${ovr(p.a)}.`, k: 'good' })),
    ...r.lost.map((p) => ({ t: `${fullName(p)} chose another programme.`, k: 'bad' })),
    ...(r.walk.length ? [{ t: `${r.walk.length} walk-on${r.walk.length > 1 ? 's' : ''} joined.` }] : []),
    { t: `Season ${d.season}: ${d.goal.text}` },
  ] });
}
