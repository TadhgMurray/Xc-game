// Team careers: friends, each on their own device, share one team and race its meets together.
//
// Each friend plays an ordinary career (career.js) for their own runner, kept on their own
// device. What is shared, through the account backend (js/net/teamStore.js), is one row per
// member:
//   { joined, from, owner, ath, ents, set, sheets, team? }
//   ath     the runner as they are now (an entry: name, ratings, form, injury)
//   ents    the runner as they were when they set each recent week (entries by step)
//   set     when they set each recent week: { step: time }
//   sheets  meets this member ran (live or simulated): the race's inputs and its results
//   team    the team itself, only in the creator's row: name, region, school, seed, the deadline
//           rule, the college, and "go" times when the creator moved the week on
//
// The clock. Every week of the team's calendar is a step (0, 1, 2, ...), across seasons. A step
// is closed once every member has set it, or the creator says go, or the deadline passes (a set
// time each day, at least three hours after the week opened). Anyone who set a later step shows
// that the earlier ones are closed. Every device works the clock out from the same rows, so no
// one device has to be online for the team to move on. A member who wasn't there has their weeks
// set by the computer (the coach's plan, or the plan they left) when they come back.
//
// Meets. A meet's race is built from its inputs alone (the team, the step, the division, the
// members' entries and a seed), the same on every device. Whoever runs it (the host of a live
// race, or the first device to simulate it) publishes a sheet: the inputs and every runner's time
// and place. Every member's career records the meet from the sheet, after checking that the
// runner in it is theirs. Team-level outcomes (who qualified) come from the sheet.
//
// The team moves up together: four high school seasons at the creator's school, four college
// seasons at the college the creator picks (or a default), then the pros as a club.
//
// Track. A team made with track seasons (`def.tk`; an older team can turn them on from its next
// season) has an indoor season where the school or college has one and an outdoor season after
// each cross country season, on the team's own calendar, the same for everyone. Each member
// picks their own events. A track meet has a sheet per division and event (`g|div|ev`), raced
// live by whoever is in it or simulated, and one per relay, always simulated: the coach picks the
// four from the members and the computer's teammates. Who runs what, and who qualified for the
// next round, comes from the rows and the sheets, so every phone agrees.
//
// Rivals. Each member's rivals come with their entry for a meet week (`rv`), so every phone puts
// the same rivals in the race, and each member's career keeps the head to head with their own.
// Redshirts are each member's own (`rs`): open meets only, unattached, and the team still turns
// pro together after four college seasons. Transfers aren't offered: the team stays at one college.
//
// Versions. Rows carry `ver` (VER). XC sheets stay v1, so an older game still reads them;
// track sheets are v2, which an older game drops. Track is only turned on for an older team once
// every member's row says they have a game that knows it.
//
// No DOM here, so the tests can import it.

import { RNG, store, clamp, hashStr, ordinal, fmtTime } from '../util.js';
import { makeAthlete, ovr, fullName } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { courseById, raceDistance, DIVISIONS } from '../data/courses.js';
import { HS_TEAMS } from '../data/names.js';
import { Race, meetForecast } from '../sim/race.js';
import { makeField, BASE_LEVEL, scoringFor, teamFromTuple } from './fields.js';
import { seasonSchedule, collegeCareerSchedule } from './schedule.js';
import { freshness, ensureTrainingState } from './training.js';
import { PROGRAMS, programById, programTeam, confMembers, regionPrefer, seasonStrengths, programRoster, hasTeam } from './programs.js';
import * as K from './career.js';
import * as R from './recruiting.js';
import * as T from './track.js';
import * as I from './indoor.js';
import * as CR from './careerRelay.js';
import * as RV from './rivals.js';
import { INDOOR_EVENTS } from '../data/indoor.js';
import { runAs, MILE } from '../data/events.js';

export const KEY = 'harrier.teams';
export const MAX_TEAMS = 4, MAX_MEMBERS = 12;
// what this game knows: 2 is track seasons, rivals, redshirts and per-event sheets
export const VER = 2;
const KEEP_SET = 60, KEEP_ENTS = 4, KEEP_SHEETS = 16, KEEP_GO = 20;
const SHEET_BYTES = 120000, MAX_SHEETS = 60; // a row's sheets: the newest, up to this size
export const MIN_OPEN = 3 * 3600e3; // a deadline never closes a week that opened less than this before it
const DAY = 864e5;

// --- small checks for anything read from the network ----------------------------------------------
const cleanText = (s, d = '', n = 40) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f<>&\x22\x27\x60\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, n) || d;
const hex = (s, d) => (typeof s === 'string' && /^#[0-9a-f]{3,8}$/i.test(s) ? s : d);
const num = (x, lo, hi, d) => (typeof x === 'number' && isFinite(x) ? clamp(x, lo, hi) : d);
const int = (x, lo, hi, d) => { const v = num(x, lo, hi, NaN); return isFinite(v) ? Math.round(v) : d; };
export const okUid = (u) => typeof u === 'string' && /^[A-Za-z0-9_:.~@+-]{2,120}$/.test(u);
const ATTR = ['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con'];
const TACTIC = ['front', 'pack', 'even', 'kick'];
const STYLES = ['short', 'buzz', 'curly', 'cap', 'long', 'pony', 'bun', 'braid'];
const DIVS = ['hsG', 'hsB', 'colW', 'colM', 'proW', 'proM'];
const numKeys = (o) => Object.keys(o || {}).map(Number).filter((k) => Number.isInteger(k) && k >= 0);
// keep the newest n entries of a map keyed by step
const newest = (o, n) => Object.fromEntries(numKeys(o).sort((a, b) => b - a).slice(0, n).map((k) => [k, o[k]]));

// --- codes ------------------------------------------------------------------------------------------
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const makeTeamCode = (rand = Math.random) => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join('');
export const okCode = (s) => typeof s === 'string' && /^[A-Z0-9]{6}$/.test(s);
export function cleanTeamCode(s) { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return okCode(c) ? c : null; }
// the athlete id a member's runner has in every team race
export const memberId = (uid) => 'tm' + hashStr(String(uid)).toString(36);

// --- the team ---------------------------------------------------------------------------------------
// rule: { kind: 'daily', at: minutes after midnight UTC } or { kind: 'manual' }
// `track`: indoor and outdoor seasons from the first season (indoor only where there is one)
export function newTeamDef({ code, name, region, school = 0, rule, seed = (Math.random() * 1e9) | 0, now = Date.now(), track = false, indoor = true }) {
  return cleanDef({ v: 1, code, name, region, school, seed, created: now, rule, college: null, go: {}, ...(track ? { tk: { from: 1, indoor } } : {}) }, code);
}
export function cleanDef(d, code) {
  if (!d || typeof d !== 'object' || d.code !== code || !okCode(code)) return null;
  const region = HS_TEAMS[d.region] ? d.region : null;
  if (!region) return null;
  const rule = d.rule?.kind === 'manual' ? { kind: 'manual' } : { kind: 'daily', at: int(d.rule?.at, 0, 1439, 20 * 60) };
  const go = {};
  for (const k of numKeys(d.go)) { const t = num(d.go[k], 0, 1e14, NaN); if (isFinite(t)) go[k] = t; }
  const p = programById(d.college);
  return {
    v: 1, code, name: cleanText(d.name, 'Team'), region, school: int(d.school, 0, HS_TEAMS[region].length - 1, 0),
    seed: int(d.seed, 0, 2 ** 31 - 1, 1), created: num(d.created, 0, 1e14, 0), rule,
    college: p && hasTeam(p, 'M') && hasTeam(p, 'F') ? p.id : null, go: newest(go, KEEP_GO),
    ...(d.tk && typeof d.tk === 'object' ? { tk: { from: int(d.tk.from, 1, 99, 1), indoor: !!d.tk.indoor } } : {}),
  };
}
export const schoolOf = (def) => HS_TEAMS[def.region][def.school];
export const tierOf = (season) => (season <= 4 ? 'hs' : season <= 8 ? 'college' : 'pro');
// programmes the team can go to: those with a men's and a women's team
export const collegeChoices = () => PROGRAMS.filter((p) => hasTeam(p, 'M') && hasTeam(p, 'F'));
const NEAR_NCAA = { Northeast: ['Northeast', 'Mid-Atlantic'], West: ['West', 'Mountain'], Northwest: ['West', 'Mountain'], Midwest: ['Midwest', 'Great Lakes'] };
export function defaultCollege(def) {
  const all = collegeChoices(), near = all.filter((p) => (NEAR_NCAA[def.region] || []).includes(p.region));
  const list = near.length ? near : all;
  return list[hashStr(def.code + ':' + def.seed) % list.length].id;
}
export const collegeOf = (def) => def.college || defaultCollege(def);
// the creator can pick the college until the last week of senior year opens
export const canPickCollege = (def, g) => { const p = stepPos(def, g); return p.season < 4 || (p.season === 4 && p.wi < LEN.hs - 1); };

// The team's calendar. Each season is its cross country part, then (with track) an indoor part
// where the school, college or the pros have one and an outdoor part. Parts have fixed lengths.
const LEN = { hs: seasonSchedule('hs', 'West', 1).length, college: collegeCareerSchedule(PROGRAMS[0], 1, 'F').length, pro: seasonSchedule('pro', 'West', 1).length };
const PLEN = {};
const partLen = (tier, part) => (part === 'xc' ? LEN[tier] : (PLEN[tier + part] ??= teamSchedule({ region: 'Northeast', school: 0, seed: 1, college: PROGRAMS[0].id, code: 'AAAAAA', name: 'x' }, tier === 'hs' ? 1 : tier === 'college' ? 5 : 9, 'F', part).length));
// does the team's level have an indoor season (the rule in indoor.js)
export function teamHasIndoor(def, tier) {
  if (tier === 'hs') return I.INDOOR_HS_REGIONS.includes(def.region);
  if (tier === 'college') return !I.NO_INDOOR_CONFS.includes(programById(collegeOf(def))?.conf);
  return true;
}
export const trackOn = (def, season) => !!def?.tk && season >= def.tk.from;
export function partsOf(def, season) {
  if (!trackOn(def, season)) return ['xc'];
  return def.tk.indoor && teamHasIndoor(def, tierOf(season)) ? ['xc', 'indoor', 'outdoor'] : ['xc', 'outdoor'];
}
const seasonLen = (def, s) => partsOf(def, s).reduce((n, p) => n + partLen(tierOf(s), p), 0);
// a fake career for the track schedules, the same for every member (they use the school and the seed)
function calCareer(def, season, sex) {
  const tier = tierOf(season);
  return { tier, sex, season, region: def.region, seed: def.seed, team: teamFor(def, tier, sex), prog: tier === 'college' ? collegeOf(def) : null, ath: null, mates: [], rivals: [], history: [], qual: {} };
}
export function teamSchedule(def, season, sex, part = 'xc') {
  const t = tierOf(season);
  if (part === 'indoor') return I.indoorSchedule(calCareer(def, season, sex));
  if (part === 'outdoor') return T.trackSchedule(calCareer(def, season, sex));
  if (t === 'hs') return seasonSchedule('hs', def.region, season);
  if (t === 'college') return collegeCareerSchedule(programById(collegeOf(def)), season, sex);
  return seasonSchedule('pro', def.region, season);
}
// step -> { season, wi, tier, part }
export function stepPos(def, g) {
  let s = 1;
  g = Math.max(0, g | 0);
  while (g >= seasonLen(def, s) && s < 60) { g -= seasonLen(def, s); s++; }
  for (const part of partsOf(def, s)) { const n = partLen(tierOf(s), part); if (g < n) return { season: s, wi: g, tier: tierOf(s), part }; g -= n; }
  return { season: s, wi: g, tier: tierOf(s), part: 'xc' };
}
// (season, week index, part) -> step. Without a team (`def`), the cross-country-only calendar.
export function stepOf(season, wi, part = 'xc', def = null) {
  let g = 0;
  for (let s = 1; s < season; s++) g += seasonLen(def, s);
  for (const p of partsOf(def, season)) { if (p === part) break; g += partLen(tierOf(season), p); }
  return g + wi;
}
export const partOfCareer = (c) => (c.part === 'track' ? (c.track?.season === 'indoor' ? 'indoor' : 'outdoor') : 'xc');
// the calendar a member's career keeps (the bits of the team that shape it)
export const calOf = (def) => ({ region: def.region, college: collegeOf(def), ...(def.tk ? { tk: { ...def.tk } } : {}) });
export const careerStep = (c, def = c.mp?.cal) => stepOf(c.season, c.wi, partOfCareer(c), def || null);
export const divOf = (tier, sex) => K.divFor(tier, sex);
export const meetAt = (def, g, sex) => { const p = stepPos(def, g); const e = teamSchedule(def, p.season, sex, p.part)[p.wi]; return e?.type === 'meet' ? e.meet : null; };
export const PART_NAME = { xc: 'Cross country', indoor: 'Indoor track', outdoor: 'Outdoor track' };

// the team as it races: the school, the college, or the club (and the national team at pro meets
// that aren't for clubs, as the career has it)
export const clubOf = (def) => { const s = schoolOf(def); return { id: 'k' + def.code, name: def.name, short: def.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CLB', colors: [s[2], s[3]], kitStyle: 'band' }; };
export function teamFor(def, tier, sex, meet = null) {
  if (tier === 'hs') return { ...teamFromTuple(schoolOf(def), 'h'), region: def.region, kitStyle: 'sash' };
  if (tier === 'college') return { ...programTeam(programById(collegeOf(def)), sex), kitStyle: 'stripe' };
  if (meet && !meet.clubs) return { id: 'tME', name: 'United States', short: 'USA', colors: ['#0a3161', '#ffffff'], kitStyle: 'band' };
  return clubOf(def);
}
// the computer's runners on the team, the same on every device
export function teamMates(def, sex, season) {
  const tier = tierOf(season);
  let out;
  if (tier === 'college') out = programRoster(def.seed, programById(collegeOf(def)), sex, season, 11);
  else {
    const rng = new RNG((def.seed ^ hashStr(`mates:${sex}:${season}`)) >>> 0), book = new NameBook();
    const base = tier === 'hs' ? BASE_LEVEL.hs - 2 : BASE_LEVEL.pro - 3;
    out = [];
    for (let i = 0; i < 9; i++) {
      const m = makeAthlete(rng, { sex, level: base - i * 1.2 + rng.normal(0, 3), age: tier === 'hs' ? 14 + (i % 4) : 23 + (i % 8), nation: tier === 'pro' ? 'USA' : null, region: def.region, tier, book });
      m.yr = (i % 4) + 1;
      ensureTrainingState(m, tier);
      out.push(m);
    }
  }
  out.forEach((m, i) => { m.id = `tx${sex}${season}n${i}`; });
  return out;
}

// --- entries: a member's runner, as the team sees it -------------------------------------------------
// `out`: not racing this week (injured, or resting a niggle). After the week is set, that was
// decided at the start of the week (c.weekOut).
// `rivals`: the week's rivals at its meet go with it (a week just set, see noteSet).
// Newer fields (older games leave them out, and drop them when they clean an entry): te/ti the
// outdoor and indoor events picked, rs redshirting, inv invited to an invitation-only race,
// sb this track season's bests (for the NCAA lists), hrd hurdling, rv the rivals at the meet,
// tr the races entered at a track meet (tu: unattached).
export function entryOf(c, g, { afterSet = false, rivals = false } = {}) {
  const a = c.ath, t = c.track || {};
  const e = K.current(c), meet = rivals && e?.type === 'meet' ? e.meet : null;
  const sb = {};
  if (c.tier === 'college' && c.part === 'track') for (const ev of T.eventsFor(c)) { const b = T.seasonBest(c, ev)?.time; if (b) sb[ev] = +b.toFixed(2); }
  // at a track meet, once the week is set: the races the member's own career enters them in
  const tm = afterSet && e?.type === 'meet' && e.meet.track && !c.over ? e.meet : null;
  let tr = null;
  if (tm) { try { const en = T.trackEntry(c, tm); tr = en.runs ? { evs: [...en.events, ...(en.relay ? [en.relay.key] : [])], un: !!en.unattached } : { evs: [] }; } catch (err) { console.warn('track entry', err); } }
  let rv = [];
  try { rv = meet ? (meet.track ? T.rivalsAtMeet(c, meet) : RV.xcRivals(c, meet)).slice(0, 4).map(rivalOut) : []; } catch (err) { console.warn('rivals', err); }
  return {
    v: 1, first: a.first, last: a.last, sex: c.sex, age: a.age, tier: c.tier,
    a: Object.fromEntries(ATTR.map((k) => [k, +(+a.a[k]).toFixed(2)])), tactic: a.tactic, look: a.look,
    form: +freshness(a).toFixed(4), out: (afterSet ? c.weekOut : K.outThisWeek(c)) ? 1 : 0, inj: Math.max(0, a.injury | 0),
    ovr: Math.round(ovr(a.a)), g, s: c.season, cls: K.classLabel(c), over: c.over ? 1 : 0,
    te: [...(t.events || [])], ti: [...(t.ievents || [])], ...(c.redshirt ? { rs: 1 } : {}), ...(c.tier === 'hs' && I.invited(c) ? { inv: 1 } : {}),
    ...(Object.keys(sb).length ? { sb } : {}), ...(typeof a.hrd === 'number' ? { hrd: +a.hrd.toFixed(1) } : {}), ...(rv.length ? { rv } : {}),
    ...(tr ? { tr: tr.evs, ...(tr.un ? { tu: 1 } : {}) } : {}),
  };
}
const EVS_ALL = new Set([...Object.values(T.CAREER_EVENTS).flat(), ...Object.values(INDOOR_EVENTS).flat()]);
const cleanEvs = (x) => (Array.isArray(x) ? [...new Set(x.map(Number).filter((ev) => EVS_ALL.has(ev)))].slice(0, 2) : []);
const okId = (s) => typeof s === 'string' && /^[A-Za-z0-9_:-]{1,40}$/.test(s);
const cleanLook = (L, sex) => { L = L && typeof L === 'object' ? L : {}; return { skin: hex(L.skin, '#d19a6e'), hair: hex(L.hair, '#2e211a'), hairStyle: STYLES.includes(L.hairStyle) ? L.hairStyle : sex === 'F' ? 'pony' : 'short', height: num(L.height, 1.5, 2.0, 1.72), shoe: hex(L.shoe, '#f2f2f2'), sock: hex(L.sock, '#ffffff'), gait: num(L.gait, 0.9, 1.1, 1), arm: num(L.arm, 0.85, 1.15, 1) }; };
const cleanAttrs = (x) => { const a = {}; for (const k of ATTR) { const v = num(x?.[k], 15, 99, NaN); if (!isFinite(v)) return null; a[k] = +v.toFixed(2); } return a; };
// a rival as an entry carries them: who they are, their team, and (track) their event
function rivalOut(x) {
  const a = x.ath, tm = x.team || {};
  return {
    id: a.id, first: a.first, last: a.last, age: a.age, ...(a.nation ? { nation: a.nation } : {}), a: Object.fromEntries(ATTR.map((k) => [k, +(+a.a[k]).toFixed(2)])), tactic: a.tactic, look: a.look, ...(typeof a.hrd === 'number' ? { hrd: +a.hrd.toFixed(1) } : {}),
    team: { id: tm.id, name: tm.name, short: tm.short, colors: tm.colors, ...(tm.region ? { region: tm.region } : {}), ...(tm.nation ? { nation: tm.nation } : {}), ...(tm.kitStyle ? { kitStyle: tm.kitStyle } : {}) },
    ...(x.ev ? { ev: x.ev } : {}), ...(x.usa ? { usa: 1 } : {}), ...(x.ind ? { ind: 1 } : {}),
  };
}
function cleanRival(r, sex) {
  if (!r || typeof r !== 'object' || !okId(r.id) || !r.team || !okId(r.team.id)) return null;
  const a = cleanAttrs(r.a); if (!a) return null;
  const tm = r.team, cols = Array.isArray(tm.colors) ? tm.colors : [];
  return {
    id: r.id, first: cleanText(r.first, 'Runner', 16), last: cleanText(r.last, 'Runner', 18), age: int(r.age, 13, 45, 16), ...(typeof r.nation === 'string' && /^[A-Z]{3}$/.test(r.nation) ? { nation: r.nation } : {}),
    a, tactic: TACTIC.includes(r.tactic) ? r.tactic : 'pack', look: cleanLook(r.look, sex), ...(r.hrd != null ? { hrd: num(r.hrd, 1, 99, 50) } : {}),
    team: { id: tm.id, name: cleanText(tm.name, 'Team'), short: cleanText(tm.short, 'TM', 5), colors: [hex(cols[0], '#555555'), hex(cols[1], '#ffffff')], ...(typeof tm.region === 'string' ? { region: cleanText(tm.region, '', 20) } : {}), ...(typeof tm.nation === 'string' && /^[A-Z]{3}$/.test(tm.nation) ? { nation: tm.nation } : {}), ...(['sash', 'stripe', 'band', 'plain'].includes(tm.kitStyle) ? { kitStyle: tm.kitStyle } : {}) },
    ...(EVS_ALL.has(+r.ev) ? { ev: +r.ev } : {}), ...(r.usa ? { usa: 1 } : {}), ...(r.ind ? { ind: 1 } : {}),
  };
}
const rivalAthlete = (r, sex) => ({ id: r.id, first: r.first, last: r.last, sex, age: r.age, nation: r.nation || null, a: { ...r.a }, pot: r.a.end, tactic: r.tactic, look: { ...r.look }, ...(r.hrd != null ? { hrd: r.hrd } : {}), fitness: 0.5, fatigue: 0.2, injury: 0, rival: true });
export function cleanEntry(e) {
  if (!e || typeof e !== 'object' || e.v !== 1 || !e.a || typeof e.a !== 'object') return null;
  const sex = e.sex === 'F' ? 'F' : e.sex === 'M' ? 'M' : null;
  if (!sex) return null;
  const a = cleanAttrs(e.a);
  if (!a) return null;
  const rv = (Array.isArray(e.rv) ? e.rv.slice(0, 6) : []).map((r) => cleanRival(r, sex)).filter(Boolean);
  const sb = {};
  for (const [k, v] of Object.entries(e.sb && typeof e.sb === 'object' ? e.sb : {}).slice(0, 10)) { const t = num(v, 60, 4000, NaN); if (EVS_ALL.has(+k) && isFinite(t)) sb[+k] = t; }
  return {
    v: 1, first: cleanText(e.first, 'Runner', 16), last: cleanText(e.last, 'Runner', 18), sex, age: int(e.age, 13, 45, 15),
    tier: ['hs', 'college', 'pro'].includes(e.tier) ? e.tier : 'hs', a, tactic: TACTIC.includes(e.tactic) ? e.tactic : 'pack',
    look: cleanLook(e.look, sex),
    form: num(e.form, -0.1, 0.1, 0), out: e.out ? 1 : 0, inj: int(e.inj, 0, 60, 0), ovr: int(e.ovr, 1, 99, 50), g: int(e.g, 0, 5000, 0), s: int(e.s, 1, 99, 1),
    cls: cleanText(e.cls, '', 30), over: e.over ? 1 : 0,
    te: cleanEvs(e.te), ti: cleanEvs(e.ti), ...(e.rs ? { rs: 1 } : {}), ...(e.inv ? { inv: 1 } : {}), ...(Object.keys(sb).length ? { sb } : {}),
    ...(e.hrd != null ? { hrd: num(e.hrd, 1, 99, 50) } : {}), ...(rv.length ? { rv } : {}),
    ...(Array.isArray(e.tr) ? { tr: [...new Set(e.tr.map((x) => (CR.isRelayKey(x) ? x : EVS_ALL.has(+x) ? +x : null)).filter((x) => x != null))].slice(0, 4) } : {}), ...(e.tu ? { tu: 1 } : {}),
    // set when a meet's inputs are made: the member's race of the meet (0 first), the events they
    // picked that it stands for, unattached (a redshirt at an open meet)
    ...(e.k != null ? { k: int(e.k, 0, 4, 0) } : {}), ...(Array.isArray(e.fr) ? { fr: cleanEvs(e.fr) } : {}), ...(e.un ? { un: 1 } : {}),
  };
}
export function memberAthlete(e, uid, tier) {
  return { id: memberId(uid), first: e.first, last: e.last, sex: e.sex, age: e.age, nation: tier === 'pro' ? 'USA' : null, a: { ...e.a }, pot: e.a.end, tactic: e.tactic, look: { ...e.look }, ...(e.hrd != null ? { hrd: e.hrd } : {}), fitness: 0.5, fatigue: 0.2, injury: 0, tm: uid };
}
// the runner a row stood for at step g: the entry from that week, or the newest one before it
export function entryFor(row, g) {
  if (!row) return null;
  if (row.ents[g]) return row.ents[g];
  let best = null;
  for (const k of numKeys(row.ents)) if (k < g && (!best || k > best.g)) best = row.ents[k];
  if (row.ath && row.ath.g <= g && (!best || row.ath.g >= best.g)) best = row.ath;
  return best || row.ath || null;
}

// --- rows -----------------------------------------------------------------------------------------
export function cleanRow(r, code) {
  if (!r || typeof r !== 'object') return null;
  // ver: the game the member last played on (1: before track seasons, which didn't say)
  const out = { v: 1, ver: int(r.ver, 1, 99, 1), joined: num(r.joined, 0, 1e14, 0), from: int(r.from, 0, 5000, 0), owner: okUid(r.owner) ? r.owner : null, ath: cleanEntry(r.ath), ents: {}, set: {}, sheets: {}, rec: int(r.rec, -1, 5000, -1), left: !!r.left };
  for (const k of numKeys(r.ents).sort((a, b) => b - a).slice(0, KEEP_ENTS)) { const e = cleanEntry(r.ents[k]); if (e) out.ents[k] = { ...e, g: k }; }
  for (const k of numKeys(r.set).sort((a, b) => b - a).slice(0, KEEP_SET)) { const t = num(r.set[k], 0, 1e14, NaN); if (isFinite(t)) out.set[k] = t; }
  const sk = Object.keys(r.sheets && typeof r.sheets === 'object' ? r.sheets : {}).slice(0, MAX_SHEETS + 20);
  for (const k of sk) { const s = cleanSheet(r.sheets[k]); if (s && k === sheetKey(s.g, s.div, s.ev)) out.sheets[k] = s; }
  if (r.team) { const d = cleanDef(r.team, code); if (d) out.team = d; }
  return out;
}
// what a device publishes for itself: the newest sheets, as many as fit (a track meet has one per
// event, so a count alone could crowd out a meet a friend who was away still needs)
export function trimRow(row) {
  const all = Object.values(row.sheets || {}).sort((a, b) => b.g - a.g || b.at - a.at);
  const keep = [];
  let bytes = 0;
  for (const s of all) {
    const n = JSON.stringify(s).length;
    if (keep.length >= MAX_SHEETS || (keep.length >= KEEP_SHEETS && bytes + n > SHEET_BYTES)) break;
    keep.push(s); bytes += n;
  }
  return { ...row, ver: VER, ents: newest(row.ents, KEEP_ENTS), set: newest(row.set, KEEP_SET), sheets: Object.fromEntries(keep.map((s) => [sheetKey(s.g, s.div, s.ev), s])) };
}

// --- the clock -----------------------------------------------------------------------------------------
// The deadline for a week that opened at `open`: the first daily cutoff at least MIN_OPEN later.
export function deadline(def, open) {
  if (def.rule.kind !== 'daily') return Infinity;
  const at = def.rule.at * 60000, from = open + MIN_OPEN;
  let t = Math.floor(from / DAY) * DAY + at;
  while (t < from) t += DAY;
  return t;
}
const lastCutoff = (def, before) => { if (def.rule.kind !== 'daily') return null; let t = Math.floor(before / DAY) * DAY + def.rule.at * 60000; while (t > before) t -= DAY; return t; };
// Where the team is: { g: the open step, open, due (its deadline), set: [uids], waiting: [uids] }.
// `rows`: { uid: row } (cleaned), `sheets`: the canonical sheets, for when a meet's race was run.
export function clock(def, rows, now = Date.now(), sheets = null) {
  const live = Object.entries(rows).filter(([, r]) => r && !r.left);
  let maxSet = -1;
  for (const [, r] of live) for (const k of numKeys(r.set)) if (k > maxSet) maxSet = k;
  // the members a week waits for: everyone responsible for it (from the step they joined at) still running
  const counted = (g) => live.filter(([, r]) => r.from <= g && !(r.ath?.over));
  const allSetAt = (g) => { const m = counted(g); if (!m.length) return Infinity; let t = 0; for (const [, r] of m) { if (r.set[g] == null) return Infinity; t = Math.max(t, r.set[g]); } return t; };
  const raced = (g) => { let t = 0; if (sheets) for (const s of Object.values(sheets)) if (s.g === g) t = Math.max(t, s.at); return t; };
  // when the newest step anyone has set opened: when the step before it closed
  let g = Math.max(0, maxSet), open;
  if (g === 0) open = def.created;
  else {
    const prev = g - 1, firstSet = Math.min(...live.map(([, r]) => r.set[g] ?? Infinity));
    const all = allSetAt(prev);
    open = isFinite(all) ? all : def.go[prev] ?? lastCutoff(def, firstSet) ?? firstSet;
    if (!isFinite(open)) open = firstSet;
    open = Math.min(Math.max(open, raced(prev)), firstSet);
  }
  for (let n = 0; n < 2000; n++) {
    const due = deadline(def, open);
    const close = Math.min(allSetAt(g), def.go[g] ?? Infinity, due);
    if (close > now) {
      const m = counted(g);
      return { g, open, due, set: m.filter(([, r]) => r.set[g] != null).map(([u]) => u), waiting: m.filter(([, r]) => r.set[g] == null).map(([u]) => u) };
    }
    open = Math.max(close, raced(g));
    g++;
  }
  return { g, open, due: Infinity, set: [], waiting: [] };
}

// --- sheets: a meet's race and its results --------------------------------------------------------------
// Cross country: one per meet and division, `g|div` (v1, which an older game reads). Track: one
// per meet, division and event, `g|div|ev` (v2; an older game drops them), `ev` an event in
// metres or a relay's key. A relay's sheet also says who ran each leg (`legs`).
export const sheetKey = (g, div, ev) => (ev != null && ev !== '' ? `${g}|${div}|${ev}` : `${g}|${div}`);
const cleanEvKey = (x) => (CR.isRelayKey(x) ? x : EVS_ALL.has(+x) ? +x : null);
export function cleanSheet(s) {
  if (!s || typeof s !== 'object' || (s.v !== 1 && s.v !== 2) || !DIVS.includes(s.div)) return null;
  const ev = s.v === 2 ? cleanEvKey(s.ev) : null;
  if (s.v === 2 && ev == null) return null;
  const g = int(s.g, 0, 5000, -1); if (g < 0) return null;
  const ents = {};
  for (const [u, e] of Object.entries(s.ents && typeof s.ents === 'object' ? s.ents : {}).slice(0, MAX_MEMBERS * 2)) { const c = okUid(u) && cleanEntry(e); if (c && c.sex === DIVISIONS[s.div].sex) ents[u] = c; }
  const n = Array.isArray(s.t) ? s.t.length : 0;
  if (n < 2 || n > 400 || !Array.isArray(s.p) || s.p.length !== n) return null;
  const t = s.t.map((x) => int(x, 0, 2e6, 0)), p = s.p.map((x) => int(x, 0, 400, 0));
  const players = (Array.isArray(s.players) ? s.players : []).filter((u) => okUid(u) && ents[u]).slice(0, MAX_MEMBERS);
  const m = {};
  for (const u of Object.keys(ents)) { const x = s.m?.[u]; if (Array.isArray(x)) m[u] = [int(x[0], 0, 400, 0), int(x[1], 0, 2e6, 0)]; }
  const q = {};
  for (const u of Object.keys(ents)) { const x = s.q?.[u]; if (['team', 'atlarge', 'indiv'].includes(x)) q[u] = x; }
  const relay = CR.isRelayKey(ev);
  const legs = relay && Array.isArray(s.legs) && s.legs.length === 4 && s.legs.every(okId) ? [...s.legs] : null;
  if (relay && !legs) return null;
  return {
    v: s.v, g, div: s.div, ...(s.v === 2 ? { ev } : {}), ...(legs ? { legs } : {}), seed: int(s.seed, 0, 2 ** 32 - 1, 1), ents, players, live: !!s.live, at: num(s.at, 0, 1e14, 0), by: okUid(s.by) ? s.by : '',
    t, p, tp: int(s.tp, 0, 400, 0), ts: int(s.ts, 0, 5000, 0), nt: int(s.nt, 0, 400, 0), of: n, m, q, ...(s.meet ? { meet: cleanText(s.meet, '', 60) } : {}),
  };
}
// One sheet per meet, division and event: a live race first, then the earliest, then by who ran it.
export function allSheets(rows) {
  const out = {};
  const better = (a, b) => (a.live !== b.live ? a.live : a.at !== b.at ? a.at < b.at : a.by < b.by);
  for (const r of Object.values(rows)) for (const s of Object.values(r?.sheets || {})) { const k = sheetKey(s.g, s.div, s.ev); if (!out[k] || better(s, out[k])) out[k] = s; }
  return out;
}

// --- who races --------------------------------------------------------------------------------------------
// Did this member get through the round a meet needs (from that round's sheet)?
function qualified(def, sheets, uid, season, key, div, sex) {
  const sched = teamSchedule(def, season, sex);
  const wi = sched.findIndex((e) => e.type === 'meet' && e.meet.key === key);
  if (wi < 0) return false;
  return !!sheets[sheetKey(stepOf(season, wi, 'xc', def), div)]?.q?.[uid];
}
// The members in a division's cross country race at step g, as entries. A member who hasn't set
// the week races as they last were; an old injury counts down. A redshirt runs open meets only,
// unattached.
export function raceEntries(def, rows, g, div, sheets = allSheets(rows)) {
  const sex = DIVISIONS[div].sex, pos = stepPos(def, g), meet = meetAt(def, g, sex);
  if (!meet || meet.track || divOf(pos.tier, sex) !== div) return null;
  const ents = {};
  for (const [uid, r] of Object.entries(rows)) {
    if (!r || r.left || r.from > g) continue;
    const e = entryFor(r, g);
    if (!e || e.sex !== sex || e.over) continue;
    if (meet.needs && !qualified(def, sheets, uid, pos.season, meet.needs, div, sex)) continue;
    const rs = pos.tier === 'college' && e.rs;
    if (rs && !meet.open) continue;
    ents[uid] = { ...(e.g === g ? e : { ...e, g, out: e.inj - (g - e.g) > 0 ? 1 : 0 }), ...(rs ? { un: 1 } : {}) };
  }
  return ents;
}
// At a track meet, each member runs the races they were entered in when they set the week (`tr`,
// worked out by their own career: their events, a round they got through, a relay). A member who
// didn't set the week isn't entered.
const trackPlan = (r, g, sex) => { const e = r && !r.left && r.from <= g ? r.ents[g] : null; return e && e.sex === sex && !e.over && !e.out && e.tr?.length ? e : null; };
const isRelay = (ev) => CR.isRelayKey(ev);
const relayLast = (a, b) => (isRelay(a) - isRelay(b)) || (isRelay(a) ? String(a).localeCompare(String(b)) : (b >= 10000) - (a >= 10000) || a - b);
// the races a division has at a track meet: every event anyone runs, then the relays
export function trackRaces(def, rows, g, div) {
  const sex = DIVISIONS[div].sex, meet = meetAt(def, g, sex);
  if (!meet?.track || divOf(stepPos(def, g).tier, sex) !== div) return [];
  const evs = new Set();
  for (const r of Object.values(rows)) for (const ev of trackPlan(r, g, sex)?.tr || []) evs.add(ev);
  return [...evs].sort(relayLast);
}
// the races one member has at a track meet
export const memberRaces = (def, rows, g, div, uid) => trackRaces(def, rows, g, div).filter((ev) => trackEntries(def, rows, g, div, ev)?.ents[uid]);
// The members in one event (or relay) at a track meet. A relay's four: the members picked for
// it (the best four), then the computer's teammates, in the order the coach would run them.
export function trackEntries(def, rows, g, div, ev) {
  const sex = DIVISIONS[div].sex, pos = stepPos(def, g), meet = meetAt(def, g, sex);
  if (!meet?.track || divOf(pos.tier, sex) !== div) return null;
  const ents = {};
  for (const [uid, r] of Object.entries(rows)) {
    const e = trackPlan(r, g, sex);
    if (!e || !e.tr.includes(ev)) continue;
    const evs = e.tr.filter((x) => !isRelay(x));
    ents[uid] = { ...e, k: isRelay(ev) ? Math.min(4, evs.length) : evs.indexOf(ev), ...(e.tu && !isRelay(ev) ? { un: 1 } : {}) };
  }
  if (!isRelay(ev)) return { ents };
  const uids = Object.keys(ents).sort((a, b) => ents[b].ovr - ents[a].ovr || (a < b ? -1 : 1)).slice(0, 4);
  for (const u of Object.keys(ents)) if (!uids.includes(u)) delete ents[u];
  const mine = uids.map((u) => memberAthlete(ents[u], u, pos.tier));
  const mates = teamMates(def, sex, pos.season).sort((a, b) => T.trackRating(b.a) - T.trackRating(a.a) || (a.id < b.id ? -1 : 1)).slice(0, 4 - mine.length);
  const order = CR.relayOrder([...mine, ...mates], ev) || [...mine, ...mates];
  return { ents, legs: order.map((a) => a.id) };
}
export function newInputs(def, rows, g, div, { ev = null, by = '', live = false, players = [], now = Date.now(), sheets } = {}) {
  const tr = ev != null ? trackEntries(def, rows, g, div, ev) : null;
  const ents = ev != null ? tr?.ents : raceEntries(def, rows, g, div, sheets);
  if (!ents) return null;
  const relay = isRelay(ev);
  return {
    v: ev != null ? 2 : 1, g, div, ...(ev != null ? { ev } : {}), ...(relay ? { legs: tr.legs } : {}),
    seed: (def.seed ^ hashStr(`${def.code}:${g}:${div}${ev != null ? ':' + ev : ''}`)) >>> 0, ents,
    players: relay ? [] : players.filter((u) => ents[u] && !ents[u].out), live: relay ? false : live, at: now, by,
  };
}

// --- the race -------------------------------------------------------------------------------------------
const UNATTACHED = { id: 'open', name: 'Unattached', short: 'UNA', colors: ['#6b7280', '#e5e7eb'], kitStyle: 'band' };
// Built from the inputs alone, so every device builds the same one. The team's members run
// (unless out), the computer's teammates make the team up to seven (six as pros), and each
// member's rivals come with them.
export function buildTeamRace(def, inp) {
  const pos = stepPos(def, inp.g), div = inp.div, sex = DIVISIONS[div].sex, tier = pos.tier;
  if (divOf(tier, sex) !== div) return null;
  const meet = meetAt(def, inp.g, sex);
  if (!meet || !!meet.track !== (inp.ev != null)) return null;
  if (meet.track) return buildTrackRace(def, inp, pos, meet);
  const course = courseById(meet.course);
  const dist = meet.champDist && sex === 'M' ? 10000 : raceDistance(course, div);
  const level = BASE_LEVEL[tier] + meet.lvl;
  const team = teamFor(def, tier, sex, meet);
  const uids = Object.keys(inp.ents).filter((u) => !inp.ents[u].out).sort();
  const onTeam = uids.filter((u) => !inp.ents[u].un), una = uids.filter((u) => inp.ents[u].un);
  const athletes = onTeam.map((u) => memberAthlete(inp.ents[u], u, tier));
  const extra = Object.fromEntries(uids.map((u) => [memberId(u), { freshness: inp.ents[u].form }]));
  const n = tier === 'pro' ? 6 : 7;
  const fill = teamMates(def, sex, pos.season).sort((a, b) => ovr(b.a) - ovr(a.a)).slice(0, Math.max(0, n - athletes.length));
  const include = [{ team, athletes: [...athletes, ...fill], extra }];
  if (una.length) include.push({ team: UNATTACHED, athletes: una.map((u) => memberAthlete(inp.ents[u], u, tier)), extra, indiv: true });
  const opts = {};
  const p = tier === 'college' ? programById(collegeOf(def)) : null;
  if (p) {
    opts.strength = seasonStrengths(def.seed, pos.season, sex);
    if (meet.pool === 'conf') opts.only = confMembers(p, sex);
    if (meet.pool === 'region') Object.assign(opts, regionPrefer(meet.region || p.region, sex));
    if (meet.pool === 'best') opts.best = true;
  }
  const rng = new RNG((def.seed + pos.season * 1009 + pos.wi * 31 + (sex === 'F' ? 7 : 11)) >>> 0);
  // the rivals (only when someone brought some, so an older sheet's race builds as it did)
  const rivals = [];
  const seen = new Set([...uids.map(memberId), ...fill.map((a) => a.id)]);
  for (const u of uids) for (const r of inp.ents[u].rv || []) if (r.ev == null && !seen.has(r.id) && r.team.id !== team.id && r.team.id !== UNATTACHED.id) { seen.add(r.id); rivals.push(r); }
  if (rivals.length) {
    const rr = new RNG((inp.seed ^ 0x2c1b3c6d) >>> 0);
    for (const r of rivals) {
      const ath = rivalAthlete(r, sex);
      if (r.usa) { include[0].athletes.push(ath); continue; }
      const ex = include.find((x) => x.team.id === r.team.id);
      if (ex) { ex.athletes.push(ath); continue; }
      if (r.ind) { include.push({ team: r.team, athletes: [ath], indiv: true }); continue; }
      const avoid = [ath, ...include.flatMap((x) => x.athletes)];
      let mates = [];
      try { mates = makeField(rr, { divKey: div, nTeams: 1, perTeam: n - 1, level, only: [r.team.id], clubs: !!meet.clubs, strength: opts.strength || null, avoid }).entrants.map((e) => e.ath); } catch { mates = []; }
      const book = new NameBook([...avoid, ...mates]);
      for (let k = mates.length; k < n - 1; k++) mates.push(makeAthlete(rr, { sex, level: level - 1 - k * 1.5, age: ath.age, nation: ath.nation && ath.nation !== 'USA' ? ath.nation : null, region: r.team.region, tier, book }));
      include.push({ team: r.team, athletes: [ath, ...mates] });
    }
  }
  const nInc = include.filter((x) => !x.indiv).length;
  const field = makeField(rng, { divKey: div, nTeams: Math.max(1, meet.nTeams - nInc), level, region: tier === 'hs' && !meet.big && meet.key !== 'nationals' ? def.region : null, include, clubs: meet.clubs, exclude: [...new Set([team.id, ...include.map((x) => x.team.id), ...(tier === 'pro' ? ['nUSA'] : [])])], ...opts });
  const race = new Race({ course, divKey: div, distance: dist, entrants: field.entrants, teams: field.teams, playerIds: (inp.players || []).filter((u) => uids.includes(u)).map(memberId), scoring: scoringFor(tier), meetName: meet.name, forecast: meetForecast(course, def.seed + pos.season * 7919, `${meet.key}:${meet.name}`), seed: inp.seed });
  race.teamMeet = { code: def.code, g: inp.g, div, teamId: team.id };
  return race;
}
// One event at a track meet, or a relay (nobody at the controls: the computer runs the legs).
function buildTrackRace(def, inp, pos, meet) {
  const div = inp.div, sex = DIVISIONS[div].sex, tier = pos.tier, ev = inp.ev;
  const team = teamFor(def, tier, sex);
  const uids = Object.keys(inp.ents).filter((u) => !inp.ents[u].out).sort();
  const course = T.venueCourse(meet);
  if (isRelay(ev)) {
    if (!inp.legs) return null;
    const mine = uids.map((u) => memberAthlete(inp.ents[u], u, tier)), mates = teamMates(def, sex, pos.season);
    const pseudo = { tier, sex, team, ath: mine[0] || mates[0], mates: [...mine, ...mates] };
    const race = CR.buildCareerRelay(pseudo, meet, { key: ev, leg: -1, mates: inp.legs }, { course, divKey: div, seed: inp.seed, asIs: mine.map((a) => a.id), players: [] });
    race.teamMeet = { code: def.code, g: inp.g, div, ev, teamId: team.id };
    return race;
  }
  const held = T.meetEvents(meet, sex);
  if (held && !held.includes(ev)) return null;
  const include = [];
  const add = (tm, ath, extra) => { let x = include.find((i) => i.team.id === tm.id); if (!x) include.push((x = { team: tm, athletes: [], extra: {} })); x.athletes.push(ath); if (extra) x.extra[ath.id] = extra; };
  for (const u of uids) { const e = inp.ents[u]; add(e.un ? UNATTACHED : team, memberAthlete(e, u, tier), { freshness: e.form - (e.k > 0 ? 0.01 : 0) }); }
  const seen = new Set(uids.map(memberId));
  for (const u of uids) for (const r of inp.ents[u].rv || []) if (r.ev === ev && !seen.has(r.id) && r.team.id !== team.id) { seen.add(r.id); add(r.team, rivalAthlete(r, sex)); }
  const p = tier === 'college' ? programById(collegeOf(def)) : null;
  const rng = new RNG((inp.seed ^ 0x5bd1e995) >>> 0);
  const { entrants, teams } = T.trackEntrants(rng, { tier, sex, meet, ev, include, myTeam: team, region: def.region, prog: p, strength: p ? seasonStrengths(def.seed, pos.season, sex) : null });
  const race = new Race({ course, divKey: div, distance: ev, entrants, teams, playerIds: (inp.players || []).filter((u) => uids.includes(u)).map(memberId), scoring: scoringFor(tier), meetName: meet.name, seed: inp.seed });
  race.teamMeet = { code: def.code, g: inp.g, div, ev, teamId: team.id };
  return race;
}
// the computer runs everyone
export function simulate(def, inp) {
  const race = buildTeamRace(def, inp);
  if (!race) return null;
  for (const r of race.humans || []) r.ctrl.auto = true;
  race.simulateToEnd(0.25);
  return race;
}
// who got through to the next round: the team, an at-large place, or on their own
function qualifyOutcome(race, meet, teamId, ents) {
  const q = meet.qualify; if (!q || meet.track) return {};
  const teams = race.teamScores(), mine = teams.find((t) => t.teamId === teamId);
  const atLarge = q.atLarge ? q.teams + 4 : q.teams; // college: the next few teams get at-large bids (the career uses its poll)
  const teamQ = mine && mine.place <= q.teams ? 'team' : mine && q.atLarge && mine.place <= atLarge ? 'atlarge' : null;
  const inTeams = new Set(teams.filter((t) => t.place <= atLarge).map((t) => t.teamId));
  const res = race.results(), out = {};
  for (const u of Object.keys(ents)) {
    if (teamQ && !ents[u].un) { out[u] = teamQ; continue; }
    const R = race.runners.find((r) => r.ath.id === memberId(u));
    if (!R || !R.time) continue;
    const ahead = q.atLarge ? res.filter((x) => x.place < R.place && !inTeams.has(x.r.teamId)).length : R.place - 1;
    if (ahead < q.indiv) out[u] = 'indiv';
  }
  return out;
}
// The sheet for a race that has been run (live or simulated).
export function sheetFrom(def, inp, race) {
  const sex = DIVISIONS[inp.div].sex, meet = meetAt(def, inp.g, sex);
  const teamId = race.teamMeet?.teamId;
  const relay = isRelay(inp.ev);
  const teams = relay ? [] : race.teamScores(), tRes = teams.find((t) => t.teamId === teamId);
  const m = {};
  for (const u of Object.keys(inp.ents)) { const R = race.runners.find((r) => (relay ? r.teamId === teamId : r.ath.id === memberId(u) || r.ath.tm === u)); if (R?.time) m[u] = [R.place, Math.round(R.time * 100)]; }
  return cleanSheet({
    ...inp, t: race.runners.map((r) => (r.time ? Math.round(r.time * 100) : 0)), p: race.runners.map((r) => r.place || 0),
    tp: tRes?.place ?? 0, ts: tRes?.score ?? 0, nt: teams.length, m, q: qualifyOutcome(race, meet, teamId, inp.ents), meet: meet.name,
  });
}
// A sheet back into a race with its results, for a career to record. Null if it doesn't fit.
// (A relay is run again: every device runs it the same way.)
export function raceFromSheet(def, sheet) {
  if (isRelay(sheet.ev)) { const r = simulate(def, sheet); return r && r.runners.length === sheet.t.length ? r : null; }
  const race = buildTeamRace(def, sheet);
  if (!race || race.runners.length !== sheet.t.length) return null;
  race.finishers = [];
  race.runners.forEach((r, i) => { if (sheet.t[i] > 0 && sheet.p[i] > 0) { r.done = true; r.time = sheet.t[i] / 100; r.place = sheet.p[i]; r.s = race.D; race.finishers.push(r); } });
  race.finishers.sort((a, b) => a.place - b.place);
  race.t = race.finishers.length ? race.finishers[race.finishers.length - 1].time : 0;
  race.done = true;
  return race;
}

// --- a member's career ---------------------------------------------------------------------------------------
// c.mp: { id, team: code, rec: last step recorded, set: last step whose week was set }
export function startCareer(def, o, { uid, g = 0, now = Date.now() }) {
  const c = K.newCareer({ ...o, region: def.region, school: schoolOf(def), seed: o.seed ?? ((def.seed ^ hashStr(String(uid))) >>> 0), mp: { id: 'T' + def.code, team: def.code, rec: -1, set: -1, cal: calOf(def), fseed: def.seed } });
  c.profile = o.prof || null;
  c.mates = teamMates(def, c.sex, 1);
  // joining later: the runner trains the weeks the team has already had, on the coach's plan
  const lines = [];
  for (let n = 0; n < 1000 && careerStep(c) < g && !c.over; n++) {
    c.plan.auto = true; K.autoPlan(c);
    K.advanceWeek(c);
    const k = careerStep(c);
    if (K.nextWeek(c) === 'season-end') lines.push(...partBreak(c, def, k));
    c.mp.rec = c.mp.set = k;
  }
  c.log = c.log.filter((l) => l.s === c.season).slice(0, 8);
  if (g > 0) K.note(c, `Joined ${def.name} at ${c.team.name}.`, 'good');
  c.joinedAt = now;
  return c;
}
// After the last week of a part of the season: the next part (indoor or outdoor track, on the
// team's calendar), or the summer.
export function partBreak(c, def, k) {
  c.mp.cal = calOf(def);
  const next = stepPos(def, k + 1);
  if (next.season !== c.season || next.part === 'xc') return seasonBreak(c, def);
  const ok = next.part === 'indoor' ? T.startIndoor(c) : T.startTrack(c);
  if (!ok) { // the career's own rule said no (it shouldn't): start the part anyway
    const t = T.ensureTrack(c);
    t.season = next.part; t.cur = null; c.part = 'track'; c.qual = {}; c.weekInjured = null;
  }
  c.sched = teamSchedule(def, c.season, c.sex, next.part);
  c.wi = 0;
  K.autoPlan(c);
  K.saveCareer(c);
  return [`${PART_NAME[next.part]} starts.`];
}
// After the last week of a season: the summer, and the team moves up together.
export function seasonBreak(c, def) {
  const lines = [];
  // a redshirt's extra year doesn't hold the team back: it turns pro together after four seasons
  if (c.tier === 'college' && tierOf(c.season + 1) === 'pro') { c.redshirt = false; c.colSeasons = Math.max(c.colSeasons ?? 0, 3); }
  const st = K.endSeason(c);
  if (st === 'recruit') {
    const pid = collegeOf(def), offer = R.signingOptions(c).find((o) => o.pid === pid);
    K.goToCollege(c, { progId: pid, schol: offer?.schol || 'none', walkOn: !offer });
    lines.push(`The team goes to ${programById(pid).name} together.`);
  } else if (st === 'offseason' || st === 'portal') K.stayInSchool(c);
  else if (st === 'pro-decision') { K.turnPro(c); lines.push(`The team turns pro together, as ${def.name}.`); }
  else if (st === 'retire') { c.over = true; lines.push('Time to retire.'); }
  if (!c.over) {
    if (c.tier === 'pro') c.team = clubOf(def);
    c.mates = teamMates(def, c.sex, c.season);
  }
  K.saveCareer(c);
  return lines;
}
// Check a sheet against this member's runner: the same runner, near the ratings they had.
export function sheetFits(c, sheet, uid) {
  const e = sheet.ents[uid];
  if (!e) return false;
  if (e.first !== c.ath.first || e.last !== c.ath.last || e.sex !== c.sex || !!e.out !== !!c.weekOut) return false;
  return ATTR.every((k) => Math.abs(e.a[k] - c.ath.a[k]) <= 5);
}
// Record a meet from its sheet in this member's career. Returns { lines, local }: `local` when the
// sheet didn't fit and the meet was run again on this device with this runner as they are.
export function recordSheet(c, def, sheet, uid, { now = Date.now() } = {}) {
  const meet = K.current(c).meet;
  let race = null, local = false, used = sheet;
  const mustRun = !c.weekOut;
  if (sheet && (sheetFits(c, sheet, uid) || (!sheet.ents[uid] && !mustRun))) race = raceFromSheet(def, sheet);
  if (!race) {
    // run it here, with this runner as they are now
    const inp = sheet ? { ...sheet, ents: { ...sheet.ents, [uid]: entryOf(c, careerStep(c), { afterSet: true }) }, live: false } : null;
    if (inp) { race = simulate(def, inp); used = race && sheetFrom(def, inp, race); local = true; }
  }
  if (!race) return { lines: ['The meet could not be run.'], local: true, sheet: null };
  for (const r of race.runners) if (r.ath.id === memberId(uid)) { r.ath.id = 'me'; r.isPlayer = true; }
  const P = race.runners.find((r) => r.ath.id === 'me');
  const e = used?.ents?.[uid];
  c.raceForm = P && e ? { f: e.form, fit: c.ath.fitness, fat: c.ath.fatigue } : null;
  c.raceWhy = P ? (e?.un ? 'unattached' : null) : c.weekOut || (c.ath.injury > 0 ? 'injured' : c.redshirt && c.tier === 'college' ? 'redshirt' : 'resting');
  const out = K.recordMeet(c, race, meet);
  // who got through comes from the team's sheet, not this device's own reckoning
  if (meet.qualify && used) {
    const how = used.q?.[uid] || null;
    c.qual[meet.key] = !!how; c.qual[meet.key + 'How'] = how;
    const nextM = c.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key);
    out.lines = out.lines.filter((t) => !/qualif|At-large/.test(t));
    if (nextM) out.lines.push(how === 'team' ? `The team qualified for the ${nextM.meet.name}.` : how === 'atlarge' ? `At-large bid for the ${nextM.meet.name}.` : how === 'indiv' ? `You qualified for the ${nextM.meet.name} on your own.` : `Not enough to qualify for the ${nextM.meet.name}.`);
  }
  const lines = [];
  if (P?.time) lines.push(`${ordinal(P.place)} of ${race.runners.length} in ${fmtTime(P.time)}.`);
  // teammates who are friends
  for (const R of race.runners) {
    if (!R.ath.tm || R === P || !R.time || !P?.time) continue;
    const gap = Math.abs(R.time - P.time);
    lines.push(P.place < R.place ? `Ahead of ${fullName(R.ath)} by ${gap.toFixed(1)} s.` : `${fullName(R.ath)} was ${gap.toFixed(1)} s ahead.`);
  }
  const tRes = race.teamScores().find((t) => t.teamId === race.teamMeet.teamId);
  if (tRes) lines.push(`The team was ${ordinal(tRes.place)} of ${race.teamScores().length} with ${tRes.score} points.`);
  if (local) lines.push('The result sent for this meet didn\'t match your runner, so it was run on this device.');
  lines.push(...out.lines);
  void now;
  return { lines, local, race, sheet: used };
}

// Record a track meet from its sheets (one per race this member had there) in this member's
// career: each event, the relay, then what the meet meant (rounds, the NCAA lists). A sheet that
// doesn't fit is run again here, as for cross country.
export function recordTrackMeet(c, def, sheets, uid, { g = careerStep(c) } = {}) {
  const meet = K.current(c).meet;
  const cur = T.beginMeet(c, meet);
  const races = [], lines = [];
  let local = false;
  const evs = sheets.map((s) => s.ev);
  if (evs.length) {
    const relay = sheets.find((s) => CR.isRelayKey(s.ev));
    cur.events = evs; cur.why = null;
    cur.unattached = !!sheets.find((s) => !CR.isRelayKey(s.ev))?.ents[uid]?.un;
    cur.relay = relay ? { key: relay.ev, leg: Math.max(0, relay.legs.indexOf(memberId(uid))), mates: relay.legs } : null;
    cur.from = cur.from || {};
  } else if (!cur.why) { cur.events = []; cur.why = 'notset'; }
  for (const sheet of sheets) {
    let race = null, used = sheet;
    if (sheetFits(c, sheet, uid)) race = raceFromSheet(def, sheet);
    if (!race) {
      const inp = { ...sheet, ents: { ...sheet.ents, [uid]: { ...entryOf(c, g, { afterSet: true }), ...pick(sheet.ents[uid], ['k', 'un']) } }, live: false };
      race = simulate(def, inp); used = race && sheetFrom(def, inp, race); local = true;
    }
    if (!race) continue;
    for (const r of race.runners) if (r.ath.id === memberId(uid)) { r.ath.id = 'me'; r.isPlayer = true; }
    const e = used?.ents?.[uid];
    c.raceForm = e && !CR.isRelayKey(sheet.ev) ? { f: e.form - (e.k > 0 ? 0.01 : 0), fit: c.ath.fitness, fat: c.ath.fatigue } : null;
    c.raceWhy = cur.unattached && !CR.isRelayKey(sheet.ev) ? 'unattached' : null;
    const out = T.recordTrackRace(c, race, meet, sheet.ev);
    lines.push(...(out?.lines || []));
    races.push({ ev: sheet.ev, race, sheet: used });
  }
  const fin = T.finishTrackMeet(c, meet);
  lines.push(...(fin?.lines || []));
  if (local) lines.push('A result sent for this meet didn\'t match your runner, so that race was run on this device.');
  return { lines, local, races, race: races[0]?.race || null, sheet: races[0]?.sheet || null };
}
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] != null).map((k) => [k, o[k]]));

// The member's career, brought up to the team's open step. Weeks the member didn't set are set
// by the computer; meets are recorded from their sheets. Stops at a meet with no sheet yet
// (`need`: someone has to race it or simulate it).
// A track meet needs a sheet for each race this member has there (from `rows`; without them,
// the sheets that have this member in them).
export function catchUp(c, def, { g, sheets, uid, rows = null, now = Date.now() }) {
  const lines = [], auto = [];
  let need = null;
  for (let n = 0; n < 2000 && !c.over; n++) {
    const k = careerStep(c);
    if (k >= g) break;
    if (c.mp.set < k) {
      if (c.plan.auto) K.autoPlan(c);
      K.advanceWeek(c);
      c.mp.set = k;
      auto.push(k);
    }
    const e = K.current(c);
    if (e.type === 'meet' && e.meet.track) {
      const div = divOf(c.tier, c.sex);
      const evs = rows ? memberRaces(def, rows, k, div, uid) : Object.values(sheets).filter((s) => s.g === k && s.div === div && s.ev != null && s.ents[uid]).map((s) => s.ev).sort(relayLast);
      const miss = evs.find((ev) => !sheets[sheetKey(k, div, ev)]);
      if (miss != null) { need = { g: k, div, ev: miss, meet: e.meet }; break; }
      if (evs.length || !K.meetSkipped(c, e)) {
        const r = recordTrackMeet(c, def, evs.map((ev) => sheets[sheetKey(k, div, ev)]), uid, { g: k });
        lines.push({ g: k, title: e.meet.name, lines: r.lines, race: r.race, races: r.races, local: r.local, sheet: r.sheet });
      }
    } else if (e.type === 'meet' && !K.meetSkipped(c, e)) {
      const sheet = sheets[sheetKey(k, divOf(c.tier, c.sex))];
      if (!sheet) { need = { g: k, div: divOf(c.tier, c.sex), meet: e.meet }; break; }
      const r = recordSheet(c, def, sheet, uid, { now });
      lines.push({ g: k, title: e.meet.name, lines: r.lines, race: r.race, local: r.local, sheet: r.sheet });
    }
    const st = K.nextWeek(c);
    c.mp.rec = k;
    if (st === 'season-end') { const nx = stepPos(def, k + 1), b = partBreak(c, def, k); if (b.length) lines.push({ g: k, title: nx.season === c.season && nx.part !== 'xc' ? PART_NAME[nx.part] : 'The summer', lines: b }); }
  }
  K.saveCareer(c);
  return { lines, auto, need };
}
// The member sets their week: the week's training happens now, and the runner as they come out
// of it is what races on Saturday.
export function setWeek(c, g) {
  if (careerStep(c) !== g || c.mp.set >= g || c.over) return null;
  const rep = K.advanceWeek(c);
  c.mp.set = g;
  K.saveCareer(c);
  return rep;
}

// --- the team page ---------------------------------------------------------------------------------------
// The team's meets in a season, with each division's team result (cross country), or each
// member's races (track: `races`, [{ uid, ev, place, time, of }]).
export function seasonResults(def, sheets, season) {
  const out = [];
  const byStep = {};
  for (const s of Object.values(sheets)) if (s.ev != null) (byStep[`${s.g}|${s.div}`] ||= []).push(s);
  for (const sex of ['F', 'M']) {
    const div = divOf(tierOf(season), sex);
    for (const part of partsOf(def, season)) {
      teamSchedule(def, season, sex, part).forEach((e, wi) => {
        if (e.type !== 'meet') return;
        const g = stepOf(season, wi, part, def);
        let row = out.find((x) => x.g === g);
        if (!row) { row = { g, part, week: e.week, name: e.meet.name, course: e.meet.course, champ: !!e.meet.champ, needs: e.meet.needs || null, divs: {} }; out.push(row); }
        if (part === 'xc') { const s = sheets[sheetKey(g, div)]; if (s) row.divs[div] = { tp: s.tp, nt: s.nt, ts: s.ts, of: s.of, live: s.live, m: s.m }; return; }
        const list = (byStep[`${g}|${div}`] || []).sort((a, b) => relayLast(a.ev, b.ev));
        const races = [];
        for (const s of list) for (const [uid, [place, cs]] of Object.entries(s.m)) races.push({ uid, ev: s.ev, place, time: cs / 100, of: s.of, live: s.live });
        if (list.length) row.divs[div] = { races, live: list.some((s) => s.live) };
      });
    }
  }
  return out.sort((a, b) => a.g - b.g);
}
// Each member's season: results, best place, and how often they beat a teammate who is a friend.
export function standings(def, sheets, rows, season) {
  const list = Object.entries(rows).filter(([, r]) => r && !r.left).map(([uid, r]) => ({ uid, e: r.ath, races: 0, best: 0, sum: 0, w: 0, l: 0, res: [] }));
  const by = new Map(list.map((x) => [x.uid, x]));
  for (const s of Object.values(sheets).sort((a, b) => a.g - b.g)) {
    if (s.ev != null || stepPos(def, s.g).season !== season) continue; // cross country
    const ids = Object.keys(s.m).filter((u) => by.has(u));
    for (const u of ids) {
      const x = by.get(u), [pl, cs] = s.m[u];
      x.races++; x.sum += pl; x.best = x.best ? Math.min(x.best, pl) : pl;
      x.res.push({ g: s.g, meet: s.meet || '', place: pl, of: s.of, time: cs / 100, live: s.live });
      for (const v of ids) if (v !== u) { if (pl < s.m[v][0]) x.w++; else x.l++; }
    }
  }
  return list.sort((a, b) => b.w - a.w || a.l - b.l || (a.races ? a.sum / a.races : 999) - (b.races ? b.sum / b.races : 999) || (b.e?.ovr || 0) - (a.e?.ovr || 0));
}

// --- this device's teams -----------------------------------------------------------------------------------
// { list: [{ code, uid, owner, def, c, row, rows, at }] }: `row` is this member's own row as
// published, `rows` the last copy of everyone's.
let cur = null;
export function loadTeams() {
  if (cur) return cur;
  const s = store.get(KEY);
  const list = [];
  for (const T of Array.isArray(s?.list) ? s.list : []) {
    if (!T || !okCode(T.code) || !okUid(T.uid)) continue;
    const def = cleanDef(T.def, T.code);
    const c = K.migrateCareer(T.c);
    if (!def || !c) continue;
    c.mp = { id: 'T' + T.code, team: T.code, rec: int(c.mp?.rec, -1, 5000, -1), set: int(c.mp?.set, -1, 5000, -1), cal: calOf(def), fseed: def.seed };
    c.ath.id = 'me';
    const row = cleanRow(T.row, T.code) || { v: 1, joined: 0, from: 0, owner: T.owner, ath: null, ents: {}, set: {}, sheets: {}, rec: -1 };
    const rows = {};
    for (const [u, r] of Object.entries(T.rows || {})) { const x = okUid(u) && cleanRow(r, T.code); if (x) rows[u] = x; }
    list.push({ code: T.code, uid: T.uid, owner: okUid(T.owner) ? T.owner : T.uid, def, c, row, rows, at: num(T.at, 0, 1e14, 0), dirty: !!T.dirty, name: def.name });
  }
  cur = { list };
  return cur;
}
export function saveTeams(s = cur) { if (!s) return false; cur = s; return store.set(KEY, { list: s.list.map(({ name, ...T }) => T) }); }
export const forgetTeams = () => { cur = null; };
export const teamByCode = (code) => loadTeams().list.find((T) => T.code === code) || null;
export const teamOfCareer = (c) => loadTeams().list.find((T) => T.c === c) || null;
export function addTeam(T) { const s = loadTeams(); s.list = s.list.filter((x) => x.code !== T.code); s.list.push(T); saveTeams(s); return T; }
export function dropTeam(code) { const s = loadTeams(); s.list = s.list.filter((x) => x.code !== code); saveTeams(s); }
// when one of these careers saves itself, the teams save is written
K.setSharedSave((c) => (c?.mp?.team && cur && cur.list.some((T) => T.c === c) ? saveTeams(cur) : false));

// Everyone's rows as this device knows them: the last copy fetched, with its own row as it is now.
export function rowsOf(T) { return { ...T.rows, [T.uid]: T.row }; }
// The team def to go by: the creator's row, or the copy kept from before.
// (the same team: its seed and start can't change)
export function defOf(T) { const d = T.rows[T.owner]?.team; return d && d.seed === T.def.seed && d.created === T.def.created ? d : T.def; }
// A new team or a new member: their own row.
export function newRow(T, { now = Date.now(), from = 0 } = {}) {
  return { v: 1, ver: VER, joined: now, from, owner: T.owner, ath: entryOf(T.c, careerStep(T.c)), ents: {}, set: {}, sheets: {}, rec: T.c.mp.rec, ...(T.uid === T.owner ? { team: T.def } : {}) };
}
// Bring this member's own row up to date with their career (after setting a week or a meet).
export function refreshRow(T) {
  T.row.ath = entryOf(T.c, careerStep(T.c), { afterSet: T.c.mp.set >= careerStep(T.c) });
  T.row.rec = T.c.mp.rec;
  if (T.uid === T.owner) T.row.team = T.def;
  T.row = trimRow(T.row);
  T.dirty = true;
  return T.row;
}
// The creator moves the week on now.
export function goNow(T, g, now = Date.now()) {
  if (T.uid !== T.owner) return false;
  T.def.go = newest({ ...T.def.go, [g]: now }, KEEP_GO);
  refreshRow(T);
  return true;
}
// Mark the week set, in the row.
export function noteSet(T, g, now = Date.now()) {
  T.row.set = { ...T.row.set, [g]: now };
  T.row.ents = { ...T.row.ents, [g]: entryOf(T.c, g, { afterSet: true, rivals: true }) };
  refreshRow(T);
}
export function addSheet(T, sheet) {
  if (!sheet) return;
  T.row.sheets = { ...T.row.sheets, [sheetKey(sheet.g, sheet.div, sheet.ev)]: sheet };
  refreshRow(T);
}
// The creator picks the team's college (while they still can).
export function pickCollege(T, pid, g) {
  const p = programById(pid);
  if (T.uid !== T.owner || !p || !hasTeam(p, 'M') || !hasTeam(p, 'F') || !canPickCollege(T.def, g)) return false;
  T.def.college = p.id;
  refreshRow(T);
  return true;
}
// Track seasons. The creator turns them on (or off) from the next season, once every member's
// game knows them. `old`: members on an older game, who need to reload first.
export function oldMembers(rows) { return Object.entries(rows).filter(([, r]) => r && !r.left && (r.ver || 1) < 2).map(([u]) => u); }
export function setTrack(T, on, g, { indoor = true } = {}) {
  if (T.uid !== T.owner) return false;
  const rows = rowsOf(T);
  if (on && oldMembers(rows).length) return false;
  const from = stepPos(T.def, g).season + 1;
  if (on) T.def.tk = { from: T.def.tk && T.def.tk.from <= stepPos(T.def, g).season ? T.def.tk.from : from, indoor };
  else if (T.def.tk) { if (T.def.tk.from <= stepPos(T.def, g).season) return false; delete T.def.tk; }
  refreshRow(T);
  return true;
}
// Where this member and the team are: the clock, the canonical sheets, the def.
export function teamState(T, now = Date.now()) {
  const def = defOf(T), rows = rowsOf(T), sheets = allSheets(rows);
  if (T.c?.mp) T.c.mp.cal = calOf(def);
  const clk = clock(def, rows, now, sheets);
  return { def, rows, sheets, clk };
}

// --- a live race: the inputs go from the host's game to the others' ------------------------------------
// The host sends the race's inputs (not the field: each game builds that itself) in pieces on the
// race room's 'field' topic. Guests check them as they would a sheet.
export function cleanInputs(x) {
  if (!x || typeof x !== 'object' || (x.v !== 1 && x.v !== 2) || !DIVS.includes(x.div)) return null;
  const ev = x.v === 2 ? cleanEvKey(x.ev) : null;
  if (x.v === 2 && (ev == null || CR.isRelayKey(ev))) return null; // relays aren't raced live
  const g = int(x.g, 0, 5000, -1); if (g < 0) return null;
  const ents = {};
  for (const [u, e] of Object.entries(x.ents && typeof x.ents === 'object' ? x.ents : {}).slice(0, MAX_MEMBERS * 2)) { const c = okUid(u) && cleanEntry(e); if (c && c.sex === DIVISIONS[x.div].sex) ents[u] = c; }
  const players = (Array.isArray(x.players) ? x.players : []).filter((u) => okUid(u) && ents[u] && !ents[u].out).slice(0, MAX_MEMBERS);
  return { v: x.v, g, div: x.div, ...(ev != null ? { ev } : {}), seed: int(x.seed, 0, 2 ** 32 - 1, 1), ents, players, live: !!x.live, at: num(x.at, 0, 1e14, 0), by: okUid(x.by) ? x.by : '' };
}
const CHUNK = 12000;
export function sendChunks(S, topic, obj) {
  const s = JSON.stringify(obj), n = Math.ceil(s.length / CHUNK), id = (Math.random() * 1e9) | 0;
  for (let i = 0; i < n; i++) S.send(topic, { id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) });
}
// fn(object) once every piece of one message from the host has arrived
export function hearChunks(S, topic, fn) {
  const parts = new Map();
  S.hear(topic, (m) => {
    if (m.from !== S.hostPid || !Number.isInteger(m.id) || !Number.isInteger(m.i) || !Number.isInteger(m.n) || m.n > 64 || m.i < 0 || m.i >= m.n || typeof m.d !== 'string' || m.d.length > CHUNK) return;
    const p = parts.get(m.id) || { n: m.n, got: new Array(m.n) };
    if (p.n !== m.n) return;
    parts.set(m.id, p); p.got[m.i] = m.d;
    if (p.got.filter((x) => x != null).length === p.n) { parts.delete(m.id); try { fn(JSON.parse(p.got.join(''))); } catch { /* a bad message */ } }
  });
}
