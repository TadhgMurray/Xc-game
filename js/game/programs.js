// College programmes for career mode: conferences, coaches and their training
// philosophies, team culture, facilities, rosters, and the season's national poll.
// The schools, conferences and regions are real (2026 season); coaches, their
// philosophies and every athlete are invented.

import { RNG, clamp, hashStr } from '../util.js';
import { COLLEGES } from '../data/names.js';
import { OLD_POOLS } from '../data/legacyNames.js';
import { makeAthlete, ovr } from '../sim/athlete.js';
import { NameBook, coachName } from '../sim/naming.js';
import { BASE_LEVEL } from './fields.js';
import { ensureTrainingState, MILES } from './training.js';

// How a coach trains you. `bias` multiplies your weekly gains in each rating,
// `miles` shifts the coach's prescribed mileage, `risk` scales injury risk.
export const PHILOSOPHY = {
  mileage: { label: 'High mileage', sub: 'Volume first. Strength that lasts.', miles: 12, focus: 'base', bias: { end: 1.22, con: 1.15, spd: 0.85, kck: 0.85 }, risk: 1.12,
    detail: 'Big weeks, a long run every Sunday and doubles most days. Endurance and consistency grow fast; speed and kick come along slowly. Injury risk is a little higher.' },
  speed: { label: 'Speed first', sub: 'Lower volume, sharp sessions, a real kick.', miles: -10, focus: 'intervals', bias: { spd: 1.25, kck: 1.3, end: 0.9 }, risk: 0.92,
    detail: 'Track-style sessions all autumn, 1000s, 400s and hard strides. Speed and kick come fastest, endurance a little slower.' },
  strength: { label: 'Strength & hills', sub: 'Hill circuits and rough ground.', miles: 2, focus: 'hills', bias: { hil: 1.3, mud: 1.25, end: 1.02, spd: 0.95 }, risk: 1.0,
    detail: 'Hill repeats, trail long runs and circuits in the weight room. You\'ll climb and handle mud better than almost anyone.' },
  balanced: { label: 'Balanced', sub: 'A bit of everything, done well.', miles: 0, focus: 'threshold', bias: { end: 1.06, spd: 1.06, hil: 1.06, kck: 1.06, iq: 1.1, mud: 1.06, con: 1.06 }, risk: 0.96,
    detail: 'Threshold work, a hill day and a speed day every week. Steady gains across the board and sharp racecraft.' },
  development: { label: 'Patient developer', sub: 'Brings runners along slowly. Few injuries.', miles: -4, focus: 'threshold', bias: { end: 1.08, con: 1.1, iq: 1.08 }, risk: 0.8,
    detail: 'Careful progressions and plenty of recovery. Fewer injuries than anywhere else, and steady gains for runners with room to grow.' },
};

export const CULTURE = {
  tight: { label: 'Tight-knit', sub: 'Everyone runs for each other.', morale: 0.012, dev: 1 },
  competitive: { label: 'Cutthroat', sub: 'Every workout is a fight for a spot.', morale: -0.006, dev: 1.06 },
  relaxed: { label: 'Easygoing', sub: 'Low pressure, relaxed.', morale: 0.008, dev: 0.97 },
  driven: { label: 'Driven', sub: 'Quietly obsessed with nationals.', morale: 0.004, dev: 1.03 },
};

// Real conferences for the 2026 season, after realignment. `members` are the
// programme shorts from COLLEGES; `meet` names the championship where it isn't
// just "<short> Championship".
export const CONFERENCES = {
  b1g: { name: 'Big Ten Conference', short: 'Big Ten' },
  big12: { name: 'Big 12 Conference', short: 'Big 12' },
  sec: { name: 'Southeastern Conference', short: 'SEC' },
  acc: { name: 'Atlantic Coast Conference', short: 'ACC' },
  bigeast: { name: 'Big East Conference', short: 'Big East' },
  ivy: { name: 'Ivy League', short: 'Ivy League', meet: 'Ivy League Heptagonals' },
  bigsky: { name: 'Big Sky Conference', short: 'Big Sky' },
  pac12: { name: 'Pac-12 Conference', short: 'Pac-12' },
  mw: { name: 'Mountain West Conference', short: 'Mountain West' },
  american: { name: 'American Conference', short: 'American' },
};
for (const c of Object.values(CONFERENCES)) c.members = COLLEGES.filter((t) => CONFERENCES[t[7]] === c).map((t) => t[1]);
export const confMeetName = (conf) => conf.meet || `${conf.short} Championship`;

// The nine NCAA Division I cross country regions, and the ones next door (used to
// fill out a regional field).
export const NCAA_REGIONS = ['Northeast', 'Mid-Atlantic', 'Southeast', 'South', 'Great Lakes', 'Midwest', 'South Central', 'Mountain', 'West'];
const NEAR = {
  Northeast: ['Mid-Atlantic', 'Great Lakes'], 'Mid-Atlantic': ['Northeast', 'Southeast'], Southeast: ['Mid-Atlantic', 'South'], South: ['Southeast', 'South Central'],
  'Great Lakes': ['Midwest', 'Mid-Atlantic'], Midwest: ['Great Lakes', 'South Central'], 'South Central': ['Midwest', 'South'], Mountain: ['West', 'South Central'], West: ['Mountain'],
};
// The game's high school regions, seen from the college map: close to home, a day's drive.
const HS_NEAR = {
  Northeast: { close: ['Northeast', 'Mid-Atlantic'], drive: ['Southeast', 'Great Lakes'] },
  West: { close: ['West'], drive: ['Mountain'] },
  Northwest: { close: ['West'], drive: ['Mountain'] },
  Midwest: { close: ['Midwest', 'Great Lakes'], drive: ['South Central', 'Mid-Atlantic', 'South'] },
};
export const isLocal = (hsRegion, region) => (HS_NEAR[hsRegion]?.close || [hsRegion]).includes(region);

// Home courses stay mapped to the game's courses by region.
const HOME_COURSES = {
  Northeast: ['vcp', 'franklin'], 'Mid-Atlantic': ['holmdel', 'vcp'], Southeast: ['franklin', 'holmdel'], South: ['holmdel', 'franklin'],
  'Great Lakes': ['lavern', 'zimmer'], Midwest: ['zimmer', 'lavern'], 'South Central': ['lavern', 'mtsac'], Mountain: ['mtsac', 'balboa'], West: ['glendoveer', 'balboa', 'mtsac'],
};
// programmes that live and train at altitude (roughly 4,300 ft and up)
const ALTITUDE = ['NAU', 'AFA', 'WYO', 'COLO', 'UNM', 'CLST', 'BYU', 'UTAH', 'MTST', 'UNCO', 'USU', 'WEB'];

const COACHES = new NameBook(); // no two programmes share a coach's name or surname
function build(t, i) {
  const [name, short, c1, c2, prM, prF, region, conf] = t;
  const prestige = Math.max(prM, prF);
  const rng = new RNG(hashStr('programme:' + short));
  const philKeys = Object.keys(PHILOSOPHY);
  // the very best programmes lean to volume or balance; small ones are more varied
  const phil = prestige >= 86 ? rng.pick(['mileage', 'balanced', 'mileage', 'strength', 'speed']) : rng.pick(philKeys);
  const coachSex = rng.chance(0.35) ? 'F' : 'M';
  const coach = coachName(rng, coachSex, { region, book: COACHES });
  const homes = HOME_COURSES[region] || ['franklin'];
  const facilities = clamp(Math.round((prestige - 58) / 13 + rng.range(-0.6, 0.6)), 1, 3);
  return {
    id: 'c' + short, name, short, colors: [c1, c2], prestige, pr: { M: prM, F: prF }, region,
    conf, coach, phil,
    culture: rng.pick(Object.keys(CULTURE)), facilities, altitude: ALTITUDE.includes(short),
    home: homes[i % homes.length],
  };
}

export const PROGRAMS = COLLEGES.map(build);
const BY_ID = Object.fromEntries(PROGRAMS.map((p) => [p.id, p]));

// Coaches' names are kept in the save (c.coaches, by programme id), so a coach keeps their name
// whatever later versions do to the name pools. coachOf is the name to show.
export const coachOf = (c, p) => (p && c?.coaches?.[p.id]) || p?.coach || '';
export const coachNames = () => Object.fromEntries(PROGRAMS.map((p) => [p.id, p.coach]));
// The names the old pools gave, for saves from before coaches were saved: the same seed and
// the same draws as build() made then (philosophy, sex, given name, surname).
export function legacyCoachNames() {
  return Object.fromEntries(PROGRAMS.map((p) => {
    const rng = new RNG(hashStr('programme:' + p.short));
    rng.next();
    const sex = rng.chance(0.35) ? 'F' : 'M';
    return [p.id, `${rng.pick(sex === 'F' ? OLD_POOLS.FIRST_F : OLD_POOLS.FIRST_M)} ${rng.pick(OLD_POOLS.LAST)}`];
  }));
}

// The fictional schools of earlier versions, mapped to a real programme like them,
// so old saves still load.
export const LEGACY_IDS = {
  cCSU: 'cORE', cBRU: 'cWIS', cPTU: 'cSTAN', cMAU: 'cNAU', cBGA: 'cLOU', cAVU: 'cUNC', cGLU: 'cMICH', cOCU: 'cHARV',
  cSCU: 'cPROV', cRGU: 'cUTEP', cTWU: 'cDUKE', cHPU: 'cWICH', cWSU: 'cBYU', cOZK: 'cARK', cICU: 'cYALE', cSND: 'cGONZ',
  cCBU: 'cASU', cLST: 'cMINN', cSHN: 'cUVA', cBSU: 'cUCON', cFRU: 'cCOLO', cCMB: 'cTENN', cDRF: 'cIOWA', cPAL: 'cWAST',
};
export const programById = (id) => BY_ID[id] || BY_ID[LEGACY_IDS[id]] || null;
export const currentId = (id) => (BY_ID[id] ? id : LEGACY_IDS[id] || id);
export const conferenceOf = (p) => CONFERENCES[p.conf];

// Prestige for the men's or the women's team (0: the school has no team of that sex).
export const prestigeOf = (p, sex) => (sex ? p.pr[sex] : p.prestige) || 0;
export const hasTeam = (p, sex) => !sex || prestigeOf(p, sex) > 0;
export const programsFor = (sex) => PROGRAMS.filter((p) => hasTeam(p, sex));
export const confMembers = (p, sex) => conferenceOf(p).members.map((s) => BY_ID['c' + s]).filter((q) => q && hasTeam(q, sex)).map((q) => q.id);
// A regional field: the region's programmes first, then its neighbours'.
export function regionPrefer(region, sex) {
  const ids = (rs) => programsFor(sex).filter((p) => rs.includes(p.region)).map((p) => p.id);
  return { prefer: ids([region]), near: ids(NEAR[region] || []) };
}

// the object a race and the UI use for a team
export function programTeam(p, sex) {
  return { id: p.id, name: p.name, short: p.short, colors: [...p.colors], prestige: prestigeOf(p, sex) || p.prestige, region: p.region, conf: p.conf };
}

export function distanceFromHome(homeRegion, p) {
  const h = HS_NEAR[homeRegion];
  if (isLocal(homeRegion, p.region)) return { k: 'close', label: 'Close to home', morale: 0.004 };
  if (h && h.drive.includes(p.region)) return { k: 'drive', label: "A day's drive", morale: 0 };
  return { k: 'far', label: 'Across the country', morale: -0.004 };
}

// Bring a career save's programme ids up to date (the fictional schools of earlier
// versions become the real programmes in LEGACY_IDS). Returns true if anything changed.
export function upgradeCareerIds(c) {
  let changed = false;
  const m = (id) => { const n = currentId(id); if (n !== id) changed = true; return n; };
  const r = c.recruit;
  if (r && typeof r === 'object') {
    for (const k of ['interest', 'offers', 'visits', 'letters']) {
      if (!r[k] || typeof r[k] !== 'object') continue;
      const out = {};
      for (const [id, v] of Object.entries(r[k])) { const n = m(id); if (!(n in out) || (k === 'interest' && v > out[n])) out[n] = v; }
      r[k] = out;
    }
    if (r.committed) r.committed = m(r.committed);
    if (r.signed) r.signed = m(r.signed);
    if (Array.isArray(r.inbox)) for (const e of r.inbox) if (e && e.pid) e.pid = m(e.pid);
  }
  for (const rv of Array.isArray(c.rivals) ? c.rivals : []) {
    if (rv?.commit) rv.commit = m(rv.commit);
    if (rv?.team && LEGACY_IDS[rv.team.id]) { rv.team = programTeam(BY_ID[LEGACY_IDS[rv.team.id]], c.sex); changed = true; }
  }
  if (c.prog && LEGACY_IDS[c.prog]) {
    const p = BY_ID[LEGACY_IDS[c.prog]];
    c.prog = p.id;
    c.team = { ...programTeam(p, c.sex), kitStyle: c.team?.kitStyle || 'stripe' };
    changed = true;
  }
  if (c.col && (!c.col.str || Object.keys(c.col.str).some((id) => !BY_ID[id]))) { c.col = null; changed = true; }
  return changed;
}

// risk and gain modifiers for training under this programme
export function trainingMods(p, { redshirt = false } = {}) {
  const ph = PHILOSOPHY[p.phil], cu = CULTURE[p.culture];
  const bias = { ...ph.bias };
  if (p.altitude) bias.end = (bias.end || 1) * 1.08;
  const riskMul = ph.risk * (p.facilities === 3 ? 0.85 : p.facilities === 2 ? 0.93 : 1);
  return { bias, riskMul, devMul: cu.dev * (redshirt ? 1.12 : 1) };
}

// What the coach wants from you this week.
export function coachPlan(p, sex, e, nextChamp) {
  const ph = PHILOSOPHY[p.phil];
  const M = MILES.college;
  let miles = clamp(Math.round((M.def + ph.miles - (sex === 'F' ? 5 : 0)) / 5) * 5, M.min, M.max);
  let focus = e.week <= 3 ? 'base' : ph.focus;
  if (e.type === 'meet' && e.meet.champ) { focus = 'recovery'; miles = Math.round(miles * 0.75 / 5) * 5; }
  else if (nextChamp) { focus = ph.focus === 'base' ? 'threshold' : ph.focus; miles = Math.round(miles * 0.9 / 5) * 5; }
  return { focus, miles };
}

const SCHOL = { full: 'Full scholarship', partial: 'Partial scholarship', none: 'No scholarship', need: 'Need-based aid (Ivy League: no athletic scholarships)' };
export const scholLabel = (k) => SCHOL[k] || SCHOL.none;
// What a programme can actually offer: Ivy League schools give no athletic scholarships
export const scholFor = (p, k) => (p && p.conf === 'ivy' ? 'need' : k);

// A programme's roster as it would be in a given season. Deterministic, so the
// roster you saw on your visit is the one you join.
export function programRoster(seed, p, sex, season, n = 13) {
  const rng = new RNG((seed ^ hashStr(p.id + ':' + season)) >>> 0);
  const base = programLevel(p, sex);
  const out = [];
  const book = new NameBook();
  for (let i = 0; i < n; i++) {
    const yr = (i % 4) + 1;
    // seniors are a few points better than freshmen: everyone grows about that much a year
    const m = makeAthlete(rng, { sex, level: base - i * 0.6 + (yr - 2.5) * 2.2 + rng.normal(0, 2.4), age: 17 + yr, region: p.region, tier: 'college', book });
    m.yr = yr;
    ensureTrainingState(m, 'college');
    out.push(m);
  }
  return out;
}

export const programLevel = (p, sex) => BASE_LEVEL.college - 1 + (prestigeOf(p, sex) - 75) * 0.25;

// incoming freshmen for a programme, after its seniors graduate (`roster`: who they join)
export function programFreshmen(rng, p, sex, n, roster = []) {
  const out = [];
  const book = new NameBook(roster);
  for (let i = 0; i < n; i++) {
    const m = makeAthlete(rng, { sex, level: programLevel(p, sex) - 3.6 + rng.normal(0, 2.6), age: 18, region: p.region, tier: 'college', book });
    m.yr = 1;
    ensureTrainingState(m, 'college');
    out.push(m);
  }
  return out;
}

// where you'd sit on a depth chart today
export function projectedSpot(ath, roster) {
  const me = ovr(ath.a);
  return 1 + roster.filter((m) => ovr(m.a) > me).length;
}

// Season strength for every programme (fixed for the season, so results line up
// with the poll) and the national poll built from it.
// (The men's and the women's poll are separate; with no sex, every programme is ranked on its best team.)
export function seasonStrengths(seed, season, sex) {
  const rng = new RNG((seed + season * 313 + (sex === 'F' ? 7919 : 0)) >>> 0);
  const out = {};
  for (const p of programsFor(sex)) out[p.id] = (prestigeOf(p, sex) - 75) * 0.25 + rng.normal(0, 1);
  return out;
}

// strength of a real roster on the same scale (mean of the top five, adjusted for depth)
export function rosterStrength(athletes) {
  const top = athletes.map((a) => a.a.end).sort((x, y) => y - x).slice(0, 5);
  if (top.length < 5) return -8;
  return top.reduce((s, x) => s + x, 0) / 5 - BASE_LEVEL.college + 3.2;
}

export function nationalRank(strengths, id) {
  const ids = Object.keys(strengths).sort((a, b) => strengths[b] - strengths[a]);
  return ids.indexOf(id) + 1;
}
