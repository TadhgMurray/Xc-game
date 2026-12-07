// Team manager: the rest of the year. After cross country a programme runs an indoor season
// (where there is one: see indoor.js) and an outdoor track season, on the career's calendars
// and meet rules (track.js, indoor.js), with its whole roster: each runner picks one or two
// events, the meet's entry rules decide who runs what, qualifying for the next round goes
// runner by runner and event by event, and the programme enters relays at the meets that
// hold them. Also here: redshirts, transfers, rival programmes, honours (awards.js), coach of
// the year, personal and programme records.
//
// The career's code works on a career object (`c`, with `c.ath` the runner). A runner on the
// roster gets a view in that shape (runnerView): their own events, PRs, qualifying marks and
// track history, the programme's team and calendar. The career's entry rules, season bests,
// lists and honours then work on it unchanged.
//
// Entry rules (the game's, modelled on the usual ones): two individual events a runner at a
// meet that allows a double, one where it doesn't; at most three a team in an event (four at
// a college invitational), the best suited first; qualifiers only at a meet that needs it.
// Championship meets score the distance events 10-8-6-5-4-3-2-1 for the top eight (relays
// too); only the distance events are run, so that is the distance points, not the meet title.

import { RNG, clamp, hashStr, ordinal, fmtTime } from '../util.js';
import { dayFormRoll, fullName, shortName, ovr } from '../sim/athlete.js';
import { Race } from '../sim/race.js';
import { eventFit } from '../sim/trackEvents.js';
import { isSteeple, evMetres } from '../data/events.js';
import { eventName, courseById } from '../data/courses.js';
import { HS_TEAMS, COLLEGES } from '../data/names.js';
import { scoringFor } from './fields.js';
import { programById } from './programs.js';
import { freshness } from './training.js';
import { ratingOf } from './bests.js';
import { hurdling } from '../sim/trackEvents.js';
import * as T from './track.js';
import * as I from './indoor.js';
import * as CR from './careerRelay.js';
import * as AW from './awards.js';
import * as CO from './coaching.js';

export const PART_NAME = { xc: 'Cross country', indoor: 'Indoor track', outdoor: 'Outdoor track' };
export const partOf = (d) => (d.part === 'indoor' || d.part === 'outdoor' ? d.part : 'xc');
export const inTrack = (d) => partOf(d) !== 'xc';
const divOf = (d) => (d.tier === 'hs' ? (d.sex === 'F' ? 'hsG' : 'hsB') : d.sex === 'F' ? 'colW' : 'colM');
const byId = (d, id) => d.roster.find((a) => a.id === id);
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const TH_MAX = 120; // a runner's results kept (honours, season bests, PRs)

// --- views in the career's shape -------------------------------------------------------------
export function teamView(d) {
  const part = partOf(d);
  return {
    coached: true, tier: d.tier, sex: d.sex, region: d.region, team: d.team, prog: d.tier === 'college' ? d.team.id : null,
    seed: d.seed, season: d.season, wi: d.wi, sched: d.sched || [], part: part === 'xc' ? 'xc' : 'track',
    track: { season: part === 'indoor' ? 'indoor' : 'outdoor', prs: {}, events: [], ievents: [] }, qual: {}, history: [], mates: [], rivals: [], log: [], results: {}, skip: {},
  };
}
export function runnerView(d, a) {
  ensureRunner(d, a);
  const v = teamView(d);
  a.trk.season = v.track.season;
  Object.assign(v, { ath: a, track: a.trk, qual: a.tq, history: a.th, year: a.yr, redshirt: isRedshirt(d, a), seed: d.seed + (hashStr(String(a.id)) % 100000) });
  return v;
}

// A runner's track state: their events (outdoors and in), PRs, this part's qualifying marks
// and their results. Saves from before track seasons get it on load.
export function ensureRunner(d, a) {
  const t = a.trk && typeof a.trk === 'object' ? a.trk : (a.trk = {});
  if (!t.prs || typeof t.prs !== 'object') t.prs = {};
  const v = teamView(d);
  const outEvs = T.CAREER_EVENTS[d.tier] || T.CAREER_EVENTS.hs, inEvs = I.indoorEvents(v);
  t.events = [...new Set((Array.isArray(t.events) ? t.events : []).map(Number).filter((e) => outEvs.includes(e)))].slice(0, 2);
  if (!t.events.length) t.events = [T.rivalEvent(v, a, false)];
  t.ievents = [...new Set((Array.isArray(t.ievents) ? t.ievents : []).map(Number).filter((e) => inEvs.includes(e)))].slice(0, 2);
  if (!t.ievents.length) t.ievents = [T.rivalEvent(v, a, true)];
  if (t.season !== 'indoor') t.season = 'outdoor';
  if (!a.tq || typeof a.tq !== 'object') a.tq = {};
  if (!Array.isArray(a.th)) a.th = [];
  if (typeof a.hrd !== 'number') a.hrd = hurdling(a);
  return t;
}
export const eventsOf = (d, a) => (ensureRunner(d, a), d.part === 'indoor' ? a.trk.ievents : a.trk.events);
export const eventChoices = (d) => (d.part === 'indoor' ? I.indoorEvents(teamView(d)) : T.CAREER_EVENTS[d.tier] || T.CAREER_EVENTS.hs);
// Pick a runner's events for this part: one or two (the first is their main event).
export function setEvents(d, a, evs) {
  const ok = [...new Set((evs || []).map(Number).filter((e) => eventChoices(d).includes(e)))].slice(0, 2);
  if (!ok.length) return eventsOf(d, a);
  if (d.part === 'indoor') a.trk.ievents = ok; else a.trk.events = ok;
  return ok;
}
// tap an event: add it (as the second), or drop it (never the last one)
export function toggleEvent(d, a, ev) {
  const cur = [...eventsOf(d, a)], i = cur.indexOf(ev);
  return setEvents(d, a, i >= 0 ? (cur.length > 1 ? cur.filter((x) => x !== ev) : cur) : cur.length < 2 ? [...cur, ev] : [cur[0], ev]);
}

// --- the programme's state ---------------------------------------------------------------------
// Old saves, damaged ones and brand new programmes. `mine`: the team's rating (for rivals).
export function ensureTeam(d, mine = 0) {
  if (!d || !Array.isArray(d.roster)) return d;
  if (d.part !== 'indoor' && d.part !== 'outdoor') d.part = 'xc';
  if (d.part !== 'xc' && !(d.sched || []).some((e) => e.meet?.track)) d.part = 'xc';
  for (const k of ['tq', 'relays', 'h2h', 'recs', 'closed']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {};
  if (!Array.isArray(d.honours)) d.honours = [];
  if (d.tm && (typeof d.tm !== 'object' || !Array.isArray(d.tm.races) || d.tm.s !== d.season || d.tm.wi !== d.wi || d.tm.part !== d.part)) d.tm = null;
  if (d.rest && (typeof d.rest !== 'object' || !Array.isArray(d.rest.ids))) d.rest = null;
  for (const a of d.roster) ensureRunner(d, a);
  if (!Array.isArray(d.rivals) || !d.rivals.length) d.rivals = pickRivals(d, mine);
  return d;
}

// --- the calendar --------------------------------------------------------------------------------
// The career's calendars, plus the relays a programme runs outdoors: the 4×800 at the high
// school league, sectional, state and nationals, and the DMR and 4×800 at the Penn Relays.
export function partSchedule(d, part) {
  const v = teamView({ ...d, part });
  const s = part === 'indoor' ? I.indoorSchedule(v) : T.trackSchedule(v);
  if (part === 'outdoor') for (const e of s) {
    if (e.type !== 'meet') continue;
    if (d.tier === 'hs' && ['tconf', 'tsect', 'tstate', 'tnats'].includes(e.meet.key)) Object.assign(e.meet, { relays: ['4x800'], relayLvl: e.meet.key === 'tnats' ? 4 : e.meet.key === 'tstate' ? 1 : -1 });
    if (d.tier === 'college' && e.meet.key === 'tpenn') Object.assign(e.meet, { relays: ['dmr', '4x800'], relayLvl: 3 });
  }
  return s;
}
export const hasIndoor = (d) => I.hasIndoor(teamView(d));
export const noIndoorWhy = (d) => I.noIndoorWhy(teamView(d));
export const canStart = (d, part) => d.phase === 'season' && d.wi >= (d.sched?.length ?? 0) && (part === 'indoor' ? partOf(d) === 'xc' && hasIndoor(d) : partOf(d) !== 'outdoor');

// Into the indoor or the outdoor season, after cross country (or straight on from indoors).
export function startPart(d, part) {
  if (!canStart(d, part)) return false;
  const from = partOf(d);
  closePart(d); // honours for the part that just ended
  d.part = part; d.wi = 0; d.tm = null; d.rest = null; d.tq = {}; d.qual = {};
  d.sched = partSchedule(d, part);
  for (const a of d.roster) {
    ensureRunner(d, a);
    a.tq = {};
    a.injury = Math.max(0, (a.injury || 0) - (part === 'indoor' ? 2 : from === 'indoor' ? 0 : 4));
    a.fatigue = Math.min(a.fatigue ?? 0.2, part === 'indoor' ? 0.35 : 0.3);
    a.fitness = clamp((a.fitness ?? 0.5) * (part === 'indoor' ? 0.96 : from === 'indoor' ? 1 : 0.92), 0.3, 1.3);
  }
  CO.applyTeamAuto(d);
  return true;
}

// --- who races what ----------------------------------------------------------------------------
const restKey = (d) => `${d.season}:${d.part}:${d.wi}`;
export const resting = (d, a) => !!(d.rest && d.rest.k === restKey(d) && d.rest.ids.includes(a.id));
export function setResting(d, id, on = true) {
  if (!d.rest || d.rest.k !== restKey(d)) d.rest = { k: restKey(d), ids: [] };
  d.rest.ids = d.rest.ids.filter((x) => x !== id);
  if (on) d.rest.ids.push(id);
}
export const perEvent = (d, meet) => (meet.needs ? 99 : d.tier === 'college' && !meet.champ ? 4 : 3);
const evOrder = (a, b) => (b >= 10000) - (a >= 10000) || a - b; // the 10,000 is run on the first day

// The meet's races and who is in each: [{ k, ev | relay, ids }], and why the rest aren't.
export function meetEntries(d, meet) {
  const cand = new Map(), why = {};
  for (const a of d.roster) {
    if (resting(d, a)) { why[a.id] = 'rest'; continue; }
    const en = T.trackEntry(runnerView(d, a), meet, { injured: a.injury > 0 });
    if (!en.runs) { why[a.id] = en.why; continue; }
    for (const ev of en.events) (cand.get(ev) || cand.set(ev, []).get(ev)).push(a);
  }
  const per = perEvent(d, meet), races = [];
  for (const ev of [...cand.keys()].sort(evOrder)) {
    const as = cand.get(ev).sort((x, y) => eventFit(y, ev) - eventFit(x, ev));
    const n = ev <= 1000 ? Math.min(per, 3) : per; // the short races have small fields
    for (const a of as.slice(n)) why[a.id] ||= 'full';
    races.push({ k: String(ev), ev, ids: as.slice(0, n).map((a) => a.id) });
  }
  for (const a of d.roster) if (races.some((r) => r.ids.includes(a.id))) delete why[a.id];
  for (const key of meet.relays || []) {
    if (meet.needs && !d.tq['relay:' + key]) continue;
    const ids = relaySquad(d, key);
    if (ids) races.push({ k: key, relay: key, ids });
  }
  return { races, why };
}
export const hasEntries = (d, meet) => meetEntries(d, meet).races.length > 0;
export const WHY = { rest: 'Resting', injured: 'Injured', redshirt: 'Redshirting', dnq: 'Not qualified', notinvited: 'Not invited', none: 'Event not held', full: 'Event full', resting: 'Resting' };

// A relay's four in leg order: the coach's order if all four can run, otherwise the best four.
export function relaySquad(d, key) {
  const ok = (a) => a && !(a.injury > 0) && !isRedshirt(d, a) && !resting(d, a);
  const set = (d.relays[key] || []).map((id) => byId(d, id));
  if (set.length === 4 && set.every(ok) && new Set(set).size === 4) return set.map((a) => a.id);
  return CR.relayOrder(d.roster.filter(ok), key)?.map((a) => a.id) || null;
}
export function setRelayLeg(d, key, leg, id) {
  const cur = relaySquad(d, key) || [];
  if (!cur.length || !byId(d, id)) return false;
  const j = cur.indexOf(id);
  if (j >= 0) [cur[j], cur[leg]] = [cur[leg], cur[j]]; else cur[leg] = id;
  d.relays[key] = cur;
  return true;
}
export const relayLegs = (key) => CR.isRelayKey(key) ? (key === 'dmr' ? [1200, 400, 800, 1600] : key === '4x400' ? [400, 400, 400, 400] : key === '4x1600' ? [1600, 1600, 1600, 1600] : [800, 800, 800, 800]) : [];

// --- meet day -----------------------------------------------------------------------------------
export const meetNow = (d) => (d.tm && d.tm.s === d.season && d.tm.wi === d.wi && d.tm.part === d.part ? d.tm : null);
export function beginMeet(d, meet) {
  if (meetNow(d)) return d.tm;
  const { races, why } = meetEntries(d, meet);
  const rng = new RNG(d.seed + d.season * 1013 + d.wi * 37 + 11 + (d.part === 'indoor' ? 5 : 0));
  const form = {};
  for (const a of d.roster) form[a.id] = +(dayFormRoll(rng, a) + ((a.morale ?? 0.6) - 0.6) * 0.01 + CO.talkFx(d, a)).toFixed(4);
  d.tm = { s: d.season, wi: d.wi, part: d.part, key: meet.key, races, why, form, done: {}, pts: {}, names: {} };
  return d.tm;
}
export const nextRace = (d) => meetNow(d)?.races.find((r) => !d.tm.done[r.k]) || null;
const ranBefore = (tm, id, k) => tm.races.some((r) => r.k !== k && tm.done[r.k] && r.ids.includes(id));

export function buildRace(d, meet, k) {
  const tm = meetNow(d) || beginMeet(d, meet);
  const slot = tm.races.find((r) => r.k === k);
  if (!slot) return null;
  if (slot.relay) return buildRelay(d, meet, slot);
  const ev = slot.ev;
  const rng = new RNG(d.seed + d.season * 1009 + d.wi * 31 + 7 + ev + (d.part === 'indoor' ? 3 : 0));
  const runners = slot.ids.map((id) => byId(d, id)).filter((a) => a && !(a.injury > 0));
  const extra = {};
  for (const a of runners) extra[a.id] = { freshness: freshness(a) - (ranBefore(tm, a.id, k) ? T.DOUBLE_COST : 0), dayForm: tm.form[a.id] || 0 };
  const att = runners.filter((a) => !isRedshirt(d, a)), rs = runners.filter((a) => isRedshirt(d, a));
  const include = [];
  if (att.length) include.push({ team: d.team, athletes: att, extra });
  if (rs.length) include.push({ team: T.UNATTACHED, athletes: rs, extra });
  const { entrants, teams } = T.trackField(teamView(d), meet, ev, include, rng);
  const race = new Race({ course: T.venueCourse(meet), divKey: divOf(d), distance: ev, entrants, teams, playerIds: [], scoring: scoringFor(d.tier), meetName: meet.name });
  race.mgrKey = k;
  return race;
}

function buildRelay(d, meet, slot) {
  const legs = slot.ids.map((id) => byId(d, id));
  // the career's relay, with the programme's four and nobody steering
  const c = { tier: d.tier, sex: d.sex, team: d.team, ath: legs[0], mates: legs.slice(1) };
  const race = CR.buildCareerRelay(c, meet, { key: slot.relay, leg: 0, mates: slot.ids }, { course: T.venueCourse(meet), divKey: divOf(d), seed: d.seed + d.season * 1019 + d.wi * 29 + 13 });
  for (const r of race.runners) { r.isPlayer = false; r.ctrl = null; }
  race.playerIds?.clear?.();
  race.mgrKey = slot.k;
  return race;
}

// After one race of the meet: results, PRs, season bests, programme records, distance points.
export function recordRace(d, meet, race) {
  const tm = meetNow(d); if (!tm) return [];
  const slot = tm.races.find((r) => r.k === race.mgrKey);
  if (!slot || tm.done[slot.k]) return [];
  const lines = [], res = race.results();
  const part = partOf(d), indoor = part === 'indoor';
  const wk = d.sched[d.wi]?.week ?? 0;
  if (meet.champ) for (const x of res.slice(0, 8)) { tm.pts[x.r.teamId] = (tm.pts[x.r.teamId] || 0) + POINTS[x.place - 1]; tm.names[x.r.teamId] = race.teams[x.r.teamId]?.name || x.r.teamId; }
  if (slot.relay) {
    const P = race.runners.find((r) => r.teamId === d.team.id);
    const done = { place: P?.time ? P.place : null, time: P?.time ?? null, of: res.length };
    if (P?.time) {
      const sp = race.legSplits(P), L = relayLegs(slot.relay);
      const fmt = (t) => (t < 60 ? t.toFixed(2) : fmtTime(t, 2));
      lines.push({ t: `${CR.relayShort(slot.relay)}: ${ordinal(P.place)} of ${res.length} in ${fmtTime(P.time, 2)}. ${slot.ids.map((id, i) => `${shortName(byId(d, id) || { first: '?', last: '' })} ${fmt(sp[i] ?? 0)} (${L[i]})`).join(', ')}.`, k: P.place <= 3 ? 'good' : '' });
      for (const id of slot.ids) { const a = byId(d, id); if (a) a.fatigue = clamp(a.fatigue + 0.04, 0, 1.6); }
      if (d.tier === 'college' && P.time <= (RELAY_STD[divOf(d)]?.[slot.relay] ?? 0)) d.tq['relay:' + slot.relay] = true;
      if (meet.champ && P.place === 1) d.trophies.push({ s: d.season, label: `${meet.name}: ${CR.relayName(slot.relay)}`, place: 1, indiv: true });
      const rk = `${indoor ? 'i' : 'o'}:${slot.relay}`, rec = d.recs[rk];
      if (!rec || P.time < rec.time) { d.recs[rk] = { time: P.time, name: slot.ids.map((id) => shortName(byId(d, id) || {})).join(', '), s: d.season, meet: meet.name }; if (rec) lines.push({ t: `Programme record in the ${CR.relayShort(slot.relay)}.`, k: 'good' }); }
    } else lines.push({ t: `${CR.relayShort(slot.relay)}: did not finish.`, k: 'bad' });
    tm.done[slot.k] = done;
    return lines;
  }
  const ev = slot.ev;
  const ours = res.filter((x) => slot.ids.includes(x.r.ath.id));
  const done = { rows: [] };
  for (const x of ours) {
    const a = byId(d, x.r.ath.id); if (!a || !x.r.time) continue;
    const v = runnerView(d, a);
    const sb = T.seasonBest(v, ev, d.season, { indoor });
    const prev = a.trk.prs[ev];
    const rt = ratingOf(race, x.r);
    const h = { s: d.season, tier: d.tier, year: a.yr, week: wk, meet: meet.name, key: meet.key, course: meet.course, venue: T.venueName(meet), dist: Math.round(evMetres(ev)), event: ev, track: true, ...(indoor ? { indoor: true } : {}), ...(meet.open ? { open: true } : {}), ...(isRedshirt(d, a) ? { unattached: true } : {}), place: x.place, time: x.r.time, of: res.length, ...(rt ? { rating: { pts: rt.pts, flat: rt.flat, ev: rt.ev } } : {}) };
    const nm = fullName(a);
    if (!prev || x.r.time < prev.time) { a.trk.prs[ev] = { time: x.r.time, s: d.season, meet: meet.name, venue: h.venue }; h.pr = true; }
    else if (!sb || x.r.time < sb.time) h.sb = true;
    pushTh(a, h);
    if (rt && (!a.bestRt || rt.pts > a.bestRt.pts)) a.bestRt = { pts: rt.pts, flat: rt.flat, ev: rt.ev, meet: `${meet.name}, ${eventName(ev)}`, course: meet.course, s: d.season };
    // what a race does to a runner (as in the career)
    a.fatigue = clamp(a.fatigue + 0.08, 0, 1.6);
    a.a.iq = clamp(a.a.iq + 0.2 * clamp((a.pot + 4 - a.a.iq) / 25, 0, 1), 1, 99);
    const exp = 1 + race.runners.filter((r) => r.ath.id !== a.id && T.trackRating(r.ath.a) > T.trackRating(a.a)).length;
    a.morale = clamp((a.morale ?? 0.6) + clamp((exp - x.place) / Math.max(4, exp), -0.6, 0.6) * 0.15, 0.1, 1);
    if (isSteeple(ev)) { const hr = hurdling(a); a.hrd = Math.round(clamp(hr + 2 * (1 - hr / 100), 1, 95) * 10) / 10; }
    const rk = `${indoor ? 'i' : 'o'}:${ev}`, rec = d.recs[rk];
    const schoolRec = !rec || x.r.time < rec.time;
    if (schoolRec) d.recs[rk] = { time: x.r.time, name: nm, s: d.season, meet: meet.name };
    done.rows.push({ id: a.id, place: x.place, time: x.r.time, pr: !!h.pr });
    const bits = [h.pr ? (prev ? `PR by ${(prev.time - x.r.time).toFixed(2)} s` : 'first PR') : h.sb ? 'season best' : '', schoolRec && rec ? 'programme record' : ''].filter(Boolean);
    lines.push({ t: `${eventName(ev)}: ${nm} ${ordinal(x.place)} of ${res.length} in ${fmtTime(x.r.time, 2)}${bits.length ? `, ${bits.join(', ')}` : ''}.`, k: x.place <= 3 || (schoolRec && rec) ? 'good' : '' });
    if (meet.champ && x.place === 1) { d.trophies.push({ s: d.season, label: `${meet.name}: ${nm}, ${eventName(ev)}`, place: 1, indiv: true }); }
  }
  for (const id of slot.ids) if (!ours.some((x) => x.r.ath.id === id && x.r.time)) { const a = byId(d, id); if (a) lines.push({ t: `${eventName(ev)}: ${fullName(a)} did not finish.`, k: 'bad' }); }
  tm.done[slot.k] = done;
  return lines;
}
// time standards for the NCAA DMR (about 12th on the national list)
const RELAY_STD = { colM: { dmr: 577 }, colW: { dmr: 669 } };
function pushTh(a, h) { a.th.push(h); if (a.th.length > TH_MAX) a.th.splice(0, a.th.length - TH_MAX); }

// After the last race: qualifying for the next round, the lists, distance points, the history.
export function finishMeet(d, meet) {
  const tm = meetNow(d) || beginMeet(d, meet);
  const lines = [], div = divOf(d), indoor = d.part === 'indoor';
  const nextM = d.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key)?.meet;
  let anyQ = false;
  if (meet.qualify) {
    const top0 = meet.qualify.top;
    const S = meet.qualify.std ? (indoor ? I.INDOOR_STANDARDS : T.STANDARDS)[meet.qualify.std]?.[div] : null;
    const through = [];
    for (const a of d.roster) {
      const en = T.trackEntry(runnerView(d, a), meet, { injured: false });
      for (const r of tm.races.filter((x) => !x.relay && x.ids.includes(a.id))) {
        const row = tm.done[r.k]?.rows?.find((x) => x.id === a.id);
        const top = (typeof top0 === 'object' ? top0[r.ev] : top0) ?? 3;
        const how = row?.place && row.place <= top ? 'place' : row?.time && S?.[r.ev] && row.time <= S[r.ev] ? 'time' : null;
        for (const ch of new Set([r.ev, ...(en.from?.[r.ev] || [])])) a.tq[`${meet.key}:${ch}`] = !!how;
        if (how) { anyQ = true; through.push(`${shortName(a)} (${eventName(r.ev)}${how === 'time' ? ', on time' : ''})`); }
      }
    }
    for (const key of meet.relays || []) {
      const done = tm.done[key], top = typeof top0 === 'number' ? top0 : 3;
      d.tq['relay:' + key] = !!(done?.place && done.place <= top);
      if (d.tq['relay:' + key]) through.push(`the ${CR.relayShort(key)}`);
    }
    if (nextM) lines.push(through.length ? { t: `Through to the ${nextM.name}: ${through.join(', ')}.`, k: 'good' } : { t: `Nobody made it through to the ${nextM.name}.`, k: 'bad' });
    d.qual[meet.key] = anyQ || (meet.relays || []).some((k) => d.tq['relay:' + k]);
  }
  // college: the national (indoors) or regional (outdoors) list, from season bests
  if (d.tier === 'college' && !['tregional', 'tncaa', 'incaa'].includes(meet.key)) {
    const key = indoor ? 'ilist' : 'tlist', on = [];
    for (const a of d.roster) {
      const rows = T.listStatus(runnerView(d, a));
      let any = false;
      for (const r of rows) { const was = a.tq[`${key}:${r.ev}`]; a.tq[`${key}:${r.ev}`] = r.on; any ||= r.on; if (r.on && !was) on.push(`${shortName(a)} (${eventName(r.ev)}, about ${ordinal(r.rank)})`); }
      a.tq[key] = any;
    }
    d.qual[key] = d.roster.some((a) => a.tq[key]) || !!d.tq['relay:dmr'];
    if (on.length) lines.push({ t: `On the ${indoor ? 'NCAA Indoor' : 'First Round'} list now: ${on.join(', ')}.`, k: 'good' });
  }
  // distance points at a championship
  let pts = null;
  if (meet.champ && Object.keys(tm.pts).length) {
    const table = Object.entries(tm.pts).sort((x, y) => y[1] - x[1]);
    const i = table.findIndex(([id]) => id === d.team.id);
    pts = { place: i >= 0 ? i + 1 : null, of: table.length, score: i >= 0 ? table[i][1] : 0, top: table.slice(0, 3).map(([id, p]) => ({ name: tm.names[id] || id, p })) };
    lines.unshift({ t: i >= 0 ? `Distance points: ${ordinal(i + 1)} of ${table.length} with ${table[i][1]}. ${table[0][0] === d.team.id ? '' : `${tm.names[table[0][0]]} won them with ${table[0][1]}.`}`.trim() : 'No distance points.', k: i === 0 ? 'good' : '' });
    if (i === 0) { d.trophies.push({ s: d.season, label: `${meet.name}, distance points`, place: 1 }); }
    // rival programmes, head to head
    for (const rv of d.rivals || []) if (tm.pts[rv.id] != null && i >= 0) h2hAdd(d, rv.id, table.findIndex(([id]) => id === rv.id) > i, meet.name, lines);
  }
  const raced = tm.races.filter((r) => !r.relay).flatMap((r) => (tm.done[r.k]?.rows || []).map((x) => ({ ...x, ev: r.ev })));
  const best = [...raced].sort((x, y) => x.place - y.place)[0];
  const entry = { s: d.season, part: d.part, track: true, week: d.sched[d.wi]?.week ?? 0, meet: meet.name, key: meet.key, course: meet.course, teamPlace: pts?.place ?? null, of: pts?.of ?? 0, score: pts?.score ?? null, top: best ? { name: fullName(byId(d, best.id) || { first: '', last: '' }), place: best.place, ev: best.ev } : null, n: raced.length, prs: raced.filter((x) => x.pr).length };
  d.history.push(entry);
  d.results[`${d.season}:${d.part}:${meet.key}`] = entry;
  if (!raced.length && !tm.races.some((r) => r.relay)) lines.push({ t: 'Nobody raced.' });
  else if (entry.prs) lines.push({ t: `${entry.prs} PR${entry.prs > 1 ? 's' : ''} at the meet.`, k: 'good' });
  d.tm = null;
  return lines;
}

// Simulate every race of a meet (tests, and "simulate the meet").
export function simMeet(d, meet, dt = 0.5) {
  beginMeet(d, meet);
  const lines = [];
  let r;
  while ((r = nextRace(d))) {
    const race = buildRace(d, meet, r.k);
    if (!race) { d.tm.done[r.k] = { rows: [] }; continue; }
    race.simulateToEnd(dt);
    lines.push(...recordRace(d, meet, race));
  }
  return [...finishMeet(d, meet), ...lines];
}

// --- cross country results, kept per runner (honours, the athlete card) --------------------------
export function recordXC(d, race, meet) {
  const res = race.results(), wk = d.sched[d.wi]?.week ?? 0, lines = [];
  for (const x of res) {
    if (x.r.teamId !== d.team.id) continue;
    const a = byId(d, x.r.ath.id); if (!a || !x.r.time) continue;
    ensureRunner(d, a);
    const rt = ratingOf(race, x.r);
    pushTh(a, { s: d.season, tier: d.tier, year: a.yr, week: wk, meet: meet.name, key: meet.key, course: meet.course, dist: race.D, place: x.place, time: x.r.time, of: res.length, ...(rt ? { rating: { pts: rt.pts, flat: rt.flat, ev: rt.ev } } : {}) });
    const rk = `xc:${meet.course}:${race.D}`, rec = d.recs[rk];
    if (!rec || x.r.time < rec.time) { d.recs[rk] = { time: x.r.time, name: fullName(a), s: d.season, meet: meet.name }; if (rec) lines.push({ t: `${fullName(a)} set a programme record for the course.`, k: 'good' }); }
  }
  const teams = race.teamScores(), mine = teams.find((t) => t.teamId === d.team.id);
  if (mine) for (const rv of d.rivals || []) { const t = teams.find((x) => x.teamId === rv.id); if (t) h2hAdd(d, rv.id, t.place > mine.place, meet.name, lines); }
  return lines;
}

// --- rival programmes ----------------------------------------------------------------------------
const HS_REGION = new Map(Object.entries(HS_TEAMS).flatMap(([r, ts]) => ts.map((x) => ['h' + x[1], r])));
const progOf = (id) => programById(id);
// Three programmes you measure yourself against: the nearest in strength in your league or
// conference, one more from your region, and one of the country's best near your level.
export function pickRivals(d, mine = 0) {
  const all = Object.entries(d.strength || {}).map(([id, s]) => ({ id, s, gap: Math.abs(s - mine) }));
  if (!all.length) return [];
  const me = d.tier === 'college' ? progOf(d.team.id) : null;
  const near = (xs) => [...xs].sort((a, b) => a.gap - b.gap)[0];
  const out = [], used = new Set();
  const take = (x, kind) => { if (x && !used.has(x.id)) { used.add(x.id); out.push({ id: x.id, kind }); } };
  if (me) {
    take(near(all.filter((x) => progOf(x.id)?.conf === me.conf)), 'conf');
    take(near(all.filter((x) => !used.has(x.id) && progOf(x.id)?.region === me.region)), 'region');
  } else {
    const local = all.filter((x) => HS_REGION.get(x.id) === d.region);
    take(near(local), 'league');
    take(near(local.filter((x) => !used.has(x.id))), 'region');
  }
  const top = [...all].sort((a, b) => b.s - a.s).slice(0, 15).filter((x) => !used.has(x.id));
  take(near(top), 'national');
  return out;
}
export const RIVAL_KIND = { conf: 'Conference rival', league: 'League rival', region: 'Region rival', national: 'National rival' };
function h2hAdd(d, id, won, meet, lines) {
  const h = d.h2h[id] || (d.h2h[id] = { w: 0, l: 0 });
  if (won) h.w++; else h.l++;
  h.last = { s: d.season, meet, won };
  const rv = d.rivals.find((x) => x.id === id);
  if (rv && lines) lines.push({ t: `${won ? 'Ahead of' : 'Behind'} ${rivalName(d, id)} (${RIVAL_KIND[rv.kind].toLowerCase()}). ${h.w}–${h.l} against them now.`, k: won ? 'good' : '' });
}
export function rivalName(d, id) {
  if (id.startsWith('h')) { for (const ts of Object.values(HS_TEAMS)) { const t = ts.find((x) => 'h' + x[1] === id); if (t) return t[0]; } }
  return COLLEGES.find((x) => 'c' + x[1] === id)?.[0] || progOf(id)?.name || id;
}

// --- redshirts (college) --------------------------------------------------------------------
export const isRedshirt = (d, a) => a.rs === d.season;
// Before they've raced this year (an opener or an open meet doesn't count), once in a career.
export function canRedshirt(d, a) {
  if (d.tier !== 'college' || !a || a.rsUsed || a.yr >= 4 || d.phase !== 'season') return false;
  return !(a.th || []).some((h) => h.s === d.season && h.place && !h.open && !['dual', 'opener', 'topen', 'iopen'].includes(h.key));
}
export function redshirt(d, id, on = true) {
  const a = byId(d, id);
  if (!a) return false;
  if (on && !canRedshirt(d, a)) return false;
  if (!on && !isRedshirt(d, a)) return false;
  if (on) { a.rs = d.season; a.rsUsed = true; d.lineup = d.lineup.filter((x) => x !== id); }
  else { delete a.rs; a.rsUsed = false; }
  return true;
}
export const yrText = (d, a, yrLabel) => (a.rsYrs ? 'R-' : '') + yrLabel(a.yr) + (isRedshirt(d, a) ? ', RS' : '');

// --- transfers (college) ---------------------------------------------------------------------
// At the end of the year a few unhappy runners enter the portal and leave: little buy-in, or a
// racer who wasn't in the seven. Returns who left.
export function portalOut(d, rng) {
  if (d.tier !== 'college') return [];
  const out = [];
  for (const a of [...d.roster]) {
    if (a.yr >= 4 || out.length >= 2) continue;
    const p = clamp(0.32 - (a.buy ?? 0.6) * 0.45 + (a.pers === 'racer' && !d.lineup.includes(a.id) ? 0.08 : 0) + (d.project === a.id ? -0.2 : 0), 0, 0.25);
    if (rng.chance(p)) { out.push(a); d.roster = d.roster.filter((x) => x !== a); d.lineup = d.lineup.filter((x) => x !== a.id); }
  }
  return out;
}
// transfers in the portal who would come: added to the prospects, with a year already done
export function portalIn(d, rng, make) {
  if (d.tier !== 'college') return [];
  const pool = COLLEGES.filter((x) => 'c' + x[1] !== d.team.id && x[d.sex === 'F' ? 5 : 4] > 0);
  const out = [];
  for (let i = 0; i < 4; i++) {
    const yr = rng.chance(0.5) ? 2 : 3;
    const p = make(yr);
    p.tr = true; p.yr = yr;
    p.from = rng.pick(pool)[0];
    out.push(p);
  }
  return out;
}

// --- honours ------------------------------------------------------------------------------------
// The part's honours for every runner (awards.js), the performance of the season, and the
// coach's: a conference (league) title in cross country makes you its coach of the year, and
// a state, region or national title the same at that level. Kept in d.honours, once a part.
const COACH_AWARD = { conf: (d) => (d.tier === 'hs' ? 'League coach of the year' : 'Conference coach of the year'), state: () => 'State coach of the year', regional: (d) => (d.tier === 'hs' ? 'Regional coach of the year' : 'Region coach of the year'), nationals: () => 'National coach of the year' };
export function partHonours(d, part = partOf(d), s = d.season) {
  const out = [];
  for (const a of d.roster) for (const x of AW.partHonours(runnerView(d, a), s, part)) out.push({ ...x, id: a.id, name: fullName(a) });
  const best = d.roster.map((a) => ({ a, p: AW.performanceOf(runnerView(d, a), s, part) })).filter((x) => x.p).sort((x, y) => y.p.pts - x.p.pts)[0];
  const perf = best ? { s, part, id: best.a.id, name: fullName(best.a), label: 'Performance of the season', kind: 'perf', meet: best.p.h.meet, place: best.p.h.place, ev: best.p.h.track ? best.p.h.event : null, pts: best.p.pts } : null;
  if (part === 'xc') for (const [k, fn] of Object.entries(COACH_AWARD)) {
    const r = d.results[`${s}:${k}`];
    if (r && r.teamPlace === 1) out.push({ s, part, id: null, name: d.coach, label: fn(d), kind: 'coach', meet: r.meet, place: 1, ev: null });
  }
  return { list: out, perf };
}
// Close a part once: its honours go on the programme's list and in the notebook.
export function closePart(d, part = partOf(d)) {
  const key = `${d.season}:${part}`;
  if (d.closed[key]) return d.closed[key] === true ? null : d.closed[key];
  const { list, perf } = partHonours(d, part);
  d.honours.push(...list, ...(perf ? [perf] : []));
  if (d.honours.length > 300) d.honours.splice(0, d.honours.length - 300);
  d.closed[key] = { n: list.length };
  for (const x of list.filter((h) => h.kind === 'coach')) d.trophies.push({ s: d.season, label: x.label, place: 1, indiv: true });
  return d.closed[key];
}
export const honoursFor = (d, s, part) => d.honours.filter((h) => h.s === s && h.part === part);
export function honourText(h) {
  if (h.kind === 'perf') return `Performance of the season: ${h.name}, ${h.pts} points${h.meet ? ` (${h.meet}${h.ev ? `, ${eventName(h.ev)}` : ''})` : ''}`;
  if (h.kind === 'coach') return `${h.label} (${h.meet})`;
  return `${h.name}: ${AW.honourText(h)}`;
}

// --- records and lists for the screens -----------------------------------------------------------
export function seasonBests(d, a, part = partOf(d)) {
  const v = runnerView(d, a), indoor = part === 'indoor';
  const evs = new Set((a.th || []).filter((h) => h.track && !!h.indoor === indoor && h.s === d.season && h.time).map((h) => h.event));
  return [...evs].sort((x, y) => x - y).map((ev) => ({ ev, sb: T.seasonBest(v, ev, d.season, { indoor })?.time ?? null }));
}
export function prList(a) { return Object.entries(a.trk?.prs || {}).map(([ev, p]) => ({ ev: +ev, ...p })).sort((x, y) => x.ev - y.ev); }
// the programme's records: { label, time, name, s, meet }
export function recordList(d) {
  const out = [];
  for (const [k, r] of Object.entries(d.recs || {})) {
    const [w, ...rest] = k.split(':');
    if (w === 'xc') { const c = courseById(rest[0]); if (c) out.push({ k, part: 'xc', label: `${c.name}, ${rest[1] >= 1000 ? (rest[1] / 1000).toFixed(rest[1] % 1000 ? 1 : 0) + ' km' : rest[1] + ' m'}`, ...r }); continue; }
    const ev = rest[0], label = CR.isRelayKey(ev) ? CR.relayName(ev) : eventName(+ev);
    out.push({ k, part: w === 'i' ? 'indoor' : 'outdoor', label: `${label}${w === 'i' ? ', indoors' : ''}`, ev: CR.isRelayKey(ev) ? 99999 : +ev, ...r });
  }
  return out.sort((a, b) => (a.part === b.part ? (a.ev ?? 0) - (b.ev ?? 0) : a.part.localeCompare(b.part)));
}
// the college lists: each runner's best position on this part's list
export function listRows(d) {
  if (d.tier !== 'college' || !inTrack(d)) return [];
  const out = [];
  for (const a of d.roster) for (const r of T.listStatus(runnerView(d, a))) if (r.sb) out.push({ id: a.id, name: fullName(a), ...r });
  return out.sort((x, y) => (y.on - x.on) || x.rank - y.rank);
}
export { ovr };
