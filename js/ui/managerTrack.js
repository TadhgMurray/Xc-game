// Team manager screens for the rest of the year: the track week's entries (events, relays,
// rest), meet day (each race watched or simulated), the end of the indoor and outdoor
// seasons, and the panels for honours, programme records, rival programmes and the lists.

import { $, esc, fmtTime, ordinal } from '../util.js';
import { eventName } from '../data/courses.js';
import { EVENTS } from '../data/events.js';
import * as D from '../game/manager.js';
import * as TM from '../game/managerTrack.js';
import * as T from '../game/track.js';
import * as CR from '../game/careerRelay.js';
import { factsRow } from './facts.js';
import { runRace } from './raceScreen.js';
import { showResults } from './results.js';

const { ovr, fullName, shortName } = D;
const evShort = (ev) => EVENTS[ev]?.short || eventName(ev);
const lineHtml = (l) => `<p class="${l.k || ''}">${esc(l.t)}</p>`;
const raceLabel = (r) => (r.relay ? CR.relayName(r.relay) : eventName(r.ev));
export const partWord = (d) => ({ indoor: 'Indoor season', outdoor: 'Outdoor track', xc: 'Cross country' })[TM.partOf(d)];

// what a meet holds, in a line
function holds(d, meet) {
  const evs = meet.offer || T.meetEvents(meet, d.sex) || TM.eventChoices(d);
  return `${evs.map(evShort).join(', ')}${meet.relays?.length ? `; relays: ${meet.relays.map(CR.relayShort).join(', ')}` : ''}`;
}
// the meet in the week card
export function trackWeekCard(d, e, raceWeek, skipped) {
  const meet = e.meet;
  if (!meet) return `<h3>Training week</h3><p class="muted" style="margin:4px 0 0">${nextMeetLine(d)}</p>`;
  const tags = `${meet.champ ? ' <span class="tag red">Championship</span>' : meet.big ? ' <span class="tag">Invitational</span>' : ''}${meet.needs ? ' <span class="tag">Qualifiers only</span>' : ''}${meet.invite ? ' <span class="tag">Invitation only</span>' : ''}`;
  return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(T.venueName(meet))}. ${esc(holds(d, meet))}.${tags}</p>
    ${skipped ? `<p class="muted" style="margin:4px 0 0">${meet.needs ? 'Nobody qualified.' : 'Nobody entered.'} A training week.</p>` : ''}`;
}
export function nextMeetLine(d) {
  const nx = d.sched.slice(d.wi + 1).find((x) => x.type === 'meet');
  return nx ? `Next meet: ${nx.meet.name}, week ${nx.week}.` : 'No more meets.';
}
// the meet the entries are for: this week's, or the next one
export function entryMeet(d) {
  const e = D.current(d);
  if (e?.type === 'meet') return e.meet;
  return d.sched.slice(d.wi + 1).find((x) => x.type === 'meet')?.meet || null;
}

// Events and entries: each runner's events, who's in what at the meet, the relay legs.
export function entriesPanel(d) {
  const meet = entryMeet(d);
  const en = meet ? TM.meetEntries(d, meet) : { races: [], why: {} };
  const inRace = (id) => en.races.filter((r) => !r.relay && r.ids.includes(id)).map((r) => evShort(r.ev));
  const choices = TM.eventChoices(d);
  const rows = [...d.roster].sort((x, y) => ovr(y.a) - ovr(x.a));
  const relays = (meet?.relays || []).map((key) => {
    const r = en.races.find((x) => x.relay === key);
    const legs = TM.relayLegs(key);
    const pool = d.roster.filter((a) => !(a.injury > 0) && !TM.isRedshirt(d, a) && !TM.resting(d, a));
    const cur = r?.ids || TM.relaySquad(d, key) || [];
    return `<div class="mt-relay"><span class="label">${esc(CR.relayName(key))}${r ? '' : meet.needs ? ', not qualified' : ''}</span>
      <div class="mt-legs">${legs.map((m, i) => `<label><span>Leg ${i + 1}, ${m} m</span><select data-rleg="${key}:${i}" aria-label="${esc(CR.relayShort(key))} leg ${i + 1}">${pool.map((a) => `<option value="${a.id}" ${cur[i] === a.id ? 'selected' : ''}>${esc(shortName(a))}</option>`).join('')}</select></label>`).join('')}</div></div>`;
  }).join('');
  return `<div class="panel mt-entries"><div class="fc-h"><h3>Events and entries</h3>${meet ? `<span class="muted" style="font-size:14px">${esc(meet.name)}</span>` : ''}</div>
    <p class="muted mt-rule">Up to two events each (one where the meet allows no double), ${meet ? TM.perEvent(d, meet) >= 99 ? 'every qualifier' : `${TM.perEvent(d, meet)} a team in an event, the best suited first` : 'three a team in an event'}. Tap an event to add or drop it.</p>
    <ul class="mt-runners">${rows.map((a) => {
      const mine = TM.eventsOf(d, a), ins = inRace(a.id), why = en.why[a.id], rest = TM.resting(d, a);
      const st = ins.length ? `<span class="tag green">${esc(ins.join(', '))}</span>` : why ? `<span class="tag">${esc(TM.WHY[why] || 'Out')}</span>` : '';
      return `<li><div class="mt-r-h"><button class="linkish" data-ath="${a.id}">${esc(fullName(a))}</button><small>${esc(TM.yrText(d, a, D.yrLabel))}, ${ovr(a.a)}</small>${st}${meet && !(a.injury > 0) && !TM.isRedshirt(d, a) ? `<button class="btn small ghost mt-rest" data-trest="${a.id}">${rest ? 'Race them' : 'Rest'}</button>` : ''}</div>
        <div class="chips small">${choices.map((ev) => { const i = mine.indexOf(ev); return `<button class="chip ${i >= 0 ? 'on' : ''}" data-tev="${a.id}:${ev}" aria-pressed="${i >= 0}">${esc(evShort(ev))}${i === 0 && mine.length > 1 ? ' ★' : ''}</button>`; }).join('')}</div></li>`;
    }).join('')}</ul>${relays}</div>`;
}
// clicks and changes for the entries panel; true when handled
export function onEntryClick(d, b) {
  if (b.dataset.tev) { const [id, ev] = b.dataset.tev.split(':'); const a = D.byId(d, id); if (a) TM.toggleEvent(d, a, +ev); return true; }
  if (b.dataset.trest) { TM.setResting(d, b.dataset.trest, !TM.resting(d, D.byId(d, b.dataset.trest))); return true; }
  return false;
}
export function onEntryChange(d, t) {
  if (!t.dataset.rleg) return false;
  const [key, leg] = t.dataset.rleg.split(':');
  TM.setRelayLeg(d, key, +leg, t.value);
  return true;
}

// ---------------------------------------------------------------- meet day
// `rep`: the week's training report lines; `done(lines, st)`: back to the programme.
export function meetDay(app, d, { lines0 = [], done }) {
  const e = D.current(d), meet = e.meet;
  const tm = TM.meetNow(d) || TM.beginMeet(d, meet);
  tm.log ||= [];
  const left = tm.races.filter((r) => !tm.done[r.k]);
  const pts = meet.champ && Object.keys(tm.pts).length ? Object.entries(tm.pts).sort((x, y) => y[1] - x[1]) : null;
  const myPts = pts ? pts.findIndex(([id]) => id === d.team.id) : -1;
  const card = (r) => {
    const dn = tm.done[r.k];
    const names = r.relay ? r.ids.map((id, i) => `${esc(shortName(D.byId(d, id) || { first: '?', last: '' }))} <small class="muted">${TM.relayLegs(r.relay)[i]}</small>`).join(', ') : r.ids.map((id) => esc(fullName(D.byId(d, id) || { first: '?', last: '' }))).join(', ');
    const res = !dn ? '' : r.relay ? (dn.place ? `${ordinal(dn.place)} of ${dn.of} in ${fmtTime(dn.time, 2)}` : 'Did not finish')
      : (dn.rows || []).map((x) => `${esc(shortName(D.byId(d, x.id) || { first: '?', last: '' }))} ${ordinal(x.place)}, ${fmtTime(x.time, 2)}${x.pr ? ' <b class="pr">PR</b>' : ''}`).join('<br>') || 'Nobody finished';
    return `<li class="${dn ? 'done' : ''}"><span class="t"><b>${esc(raceLabel(r))}</b><small>${names}</small></span><span class="rs">${dn ? res : `<button class="btn small go" data-watch="${esc(r.k)}">Watch</button> <button class="btn small" data-sim="${esc(r.k)}">Simulate</button>`}</span></li>`;
  };
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><span class="tag">Meet day</span><span>${esc(partWord(d))}, week ${e.week}</span></div>
      <h2>${esc(meet.name)}</h2>
      ${factsRow([['Venue', T.venueName(meet)], ['Races', `${tm.races.length - left.length} of ${tm.races.length} run`], pts && ['Distance points', myPts >= 0 ? `${ordinal(myPts + 1)}, ${pts[myPts][1]}` : 'None yet']])}
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:18px;max-width:900px">
      ${tm.races.length ? `<ul class="sched mt-races">${tm.races.map(card).join('')}</ul>` : '<p>Nobody is racing.</p>'}
      ${tm.log.length ? `<div class="panel"><h3>So far</h3><div class="log">${tm.log.map(lineHtml).join('')}</div></div>` : ''}
      <div class="btn-row">${left.length ? `<button class="btn" data-x="rest">Simulate the rest</button>` : `<button class="btn go" data-x="finish" style="font-size:20px">Finish the meet</button>`}</div>
    </div></div>`, 'mgr-meet');
  const page = $('#scr-page');
  page.oninput = page.onchange = null;
  const again = () => meetDay(app, d, { lines0, done });
  const after = (race) => { tm.log.push(...TM.recordRace(d, meet, race)); D.saveDynasty(d); again(); };
  page.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const k = b.dataset.watch || b.dataset.sim;
    if (k) {
      const race = TM.buildRace(d, meet, k);
      if (!race) { tm.done[k] = { rows: [] }; return again(); }
      if (b.dataset.watch) return runRace(app, { race, mode: 'manager', myTeam: d.team.id, onDone: () => after(race), continueLabel: 'Back to the meet', onQuit: () => { race.simulateToEnd(0.25); after(race); } });
      race.simulateToEnd(0.25);
      return showResults(app, race, { mode: 'manager', myTeam: d.team.id, onContinue: () => after(race), continueLabel: 'Back to the meet' });
    }
    if (b.dataset.x === 'rest') {
      for (const r of tm.races.filter((x) => !tm.done[x.k])) { const race = TM.buildRace(d, meet, r.k); if (!race) { tm.done[r.k] = { rows: [] }; continue; } race.simulateToEnd(0.4); tm.log.push(...TM.recordRace(d, meet, race)); }
      D.saveDynasty(d); return again();
    }
    if (b.dataset.x === 'finish') {
      const log = tm.log;
      const lines = [...TM.finishMeet(d, meet), ...log, ...lines0];
      const st = D.nextWeek(d); D.saveDynasty(d);
      return done(lines, st);
    }
  };
}

// ---------------------------------------------------------------- the end of a track season
export function partEnd(app, d, flash, { offseason, start }) {
  const part = TM.partOf(d);
  TM.closePart(d);
  D.saveDynasty(d);
  const rows = d.history.filter((h) => h.s === d.season && h.track && h.part === part);
  const hon = TM.honoursFor(d, d.season, part);
  const recs = TM.recordList(d).filter((r) => r.s === d.season && r.part === part);
  const prs = rows.reduce((s, h) => s + (h.prs || 0), 0);
  const canOut = part === 'indoor';
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" id="m-menu">← Menu</button><span class="tag">Season ${d.season}</span></div><h2>${part === 'indoor' ? 'Indoor season over' : 'Track season over'}</h2>
      <p class="lead">${rows.length} meet${rows.length === 1 ? '' : 's'}, ${prs} PR${prs === 1 ? '' : 's'}${recs.length ? `, ${recs.length} programme record${recs.length > 1 ? 's' : ''}` : ''}.</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px">
      ${flash ? `<div class="panel"><h3>${esc(flash.title)}</h3><div class="log">${flash.lines.map(lineHtml).join('')}</div></div>` : ''}
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Wk</th><th>Meet</th><th class="r">Points</th><th>Best result</th></tr></thead><tbody>
        ${rows.map((h) => `<tr><td>${h.week}</td><td>${esc(h.meet)}</td><td class="r">${h.teamPlace ? `${ordinal(h.teamPlace)} / ${h.of}` : '—'}</td><td>${h.top ? `${esc(h.top.name)}, ${esc(evShort(h.top.ev))} (${ordinal(h.top.place)})` : '—'}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="grid2" style="align-items:start">
        <div class="panel"><h3>Honours</h3>${hon.length ? `<ul class="mt-hon">${hon.map((h) => `<li>${esc(TM.honourText(h))}</li>`).join('')}</ul>` : '<p class="muted">None this time.</p>'}</div>
        <div class="panel"><h3>Programme records</h3>${recs.length ? `<ul class="mt-hon">${recs.map((r) => `<li>${esc(r.label)}: <b class="num">${fmtTime(r.time, 2)}</b>, ${esc(r.name)}</li>`).join('')}</ul>` : '<p class="muted">None broken.</p>'}</div>
      </div>
      <div class="btn-row">${canOut ? '<button class="btn go" data-x="outdoor" style="font-size:20px">Outdoor season</button>' : ''}<button class="btn ${canOut ? '' : 'go'}" data-x="off" ${canOut ? '' : 'style="font-size:20px"'}>Graduation and recruiting</button></div>
    </div></div>`, 'mgr-partend');
  $('#m-menu').onclick = (e) => { e.stopPropagation(); app.home(); };
  const page = $('#scr-page');
  page.oninput = page.onchange = null;
  page.onclick = (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
    if (x === 'outdoor') return start('outdoor');
    if (x === 'off') return offseason();
  };
}
// the choice at the end of cross country
export function xcEndButtons(d) {
  const ind = TM.canStart(d, 'indoor');
  return `${ind ? '<button class="btn go" data-x="indoor" style="font-size:20px">Indoor season</button>' : ''}<button class="btn ${ind ? '' : 'go'}" data-x="outdoor" ${ind ? '' : 'style="font-size:20px"'}>${ind ? 'Skip indoors' : 'Outdoor track season'}</button><button class="btn ghost" id="m-off">Skip track: graduation and recruiting</button>
    <p class="muted" style="flex-basis:100%;margin:4px 0 0;font-size:14px">${ind ? 'Indoors first, then outdoors.' : esc(TM.noIndoorWhy(d) || '')} Seniors graduate after the track season.</p>`;
}

// ---------------------------------------------------------------- panels
export function honoursPanel(d) {
  const list = [...d.honours].reverse().slice(0, 24);
  return `<div class="panel"><h3>Honours</h3>${list.length ? `<ul class="mt-hon">${list.map((h) => `<li><span class="muted">S${h.s}, ${esc(TM.PART_NAME[h.part] || '')}:</span> ${esc(TM.honourText(h))}</li>`).join('')}</ul>` : '<p class="muted">Nothing yet. All-league and all-state honours come from championship results.</p>'}</div>`;
}
export function recordsPanel(d) {
  const list = TM.recordList(d);
  return `<div class="panel"><h3>Programme records</h3>${list.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Event</th><th class="r">Mark</th><th>Who</th><th class="opt">When</th></tr></thead><tbody>${list.map((r) => `<tr><td>${esc(r.label)}</td><td class="r num">${fmtTime(r.time, r.part === 'xc' ? 1 : 2)}</td><td>${esc(r.name)}</td><td class="opt muted">S${r.s}, ${esc(r.meet)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Set as you race.</p>'}</div>`;
}
export function rivalsPanel(d) {
  const rv = d.rivals || [];
  if (!rv.length) return '';
  return `<div class="panel"><h3>Rival programmes</h3><ul class="sched">${rv.map((r) => { const h = d.h2h[r.id] || { w: 0, l: 0 }, t = D.teamName(d, r.id); return `<li><span class="wk"><span class="swatch" style="background:${t.colors?.[0] || '#888'};width:10px;height:18px"></span></span><span class="t">${esc(TM.rivalName(d, r.id))}<small>${esc(TM.RIVAL_KIND[r.kind] || '')}${h.last ? `, last: ${h.last.won ? 'ahead' : 'behind'} at the ${esc(h.last.meet)}` : ''}</small></span><span class="rs"><b>${h.w}–${h.l}</b></span></li>`; }).join('')}</ul>
    <p class="muted" style="font-size:13px;margin:6px 0 0">Ahead or behind on team score in cross country and on distance points at track championships.</p></div>`;
}
export function listPanel(d) {
  const rows = TM.listRows(d);
  if (!rows.length) return '';
  const ind = d.part === 'indoor';
  return `<div class="panel"><h3>${ind ? 'NCAA Indoor list' : 'First Round list'}</h3><p class="muted" style="font-size:14px;margin:0 0 6px">Top ${ind ? 16 : 48} go${ind ? '' : `, ${T.ncaaRegion(d.team.region || d.region)} region`}.</p><ul class="sched">${rows.slice(0, 10).map((r) => `<li><span class="wk">${r.on ? `~${r.rank}` : '—'}</span><span class="t">${esc(r.name)}<small>${esc(eventName(r.ev))}, standard ${fmtTime(r.std, 2)}</small></span><span class="rs num">${fmtTime(r.sb, 2)}</span></li>`).join('')}</ul></div>`;
}
// the athlete card's track lines
export function athleteTrack(d, a) {
  const prs = TM.prList(a), sbs = TM.inTrack(d) ? TM.seasonBests(d, a) : [];
  const hon = d.honours.filter((h) => h.id === a.id).slice(-6).reverse();
  const evs = TM.eventsOf(d, a);
  return `<p style="margin:8px 0 4px;font-size:14px"><b>Events</b>: ${evs.map((ev) => esc(eventName(ev))).join(', ')}${d.part === 'indoor' ? ' (indoors)' : ''}.</p>
    ${prs.length ? `<p style="margin:0 0 4px;font-size:14px"><b>PRs</b>: ${prs.map((p) => `${esc(evShort(p.ev))} <span class="num">${fmtTime(p.time, 2)}</span>`).join(', ')}</p>` : ''}
    ${sbs.length ? `<p style="margin:0 0 4px;font-size:14px"><b>Season bests</b>: ${sbs.map((p) => `${esc(evShort(p.ev))} <span class="num">${fmtTime(p.sb, 2)}</span>`).join(', ')}</p>` : ''}
    ${hon.length ? `<p class="muted" style="margin:0 0 4px;font-size:14px">${hon.map((h) => esc(TM.honourText(h).replace(`${h.name}: `, ''))).join('; ')}</p>` : ''}`;
}
