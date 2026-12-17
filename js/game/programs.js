// College programs for career mode: conferences, coaches and their training philosophies, team
// culture, facilities, rosters and the season's national poll. The schools, conferences and regions
// are real (2026 season); coaches, their philosophies and every athlete are invented.

import { RNG, clamp, hashStr } from '../util.js';
import { COLLEGES } from '../data/names.js';
import { OLD_POOLS } from '../data/legacyNames.js';
import { makeAthlete, ovr } from '../sim/athlete.js';
import { NameBook, coachName } from '../sim/naming.js';
import { BASE_LEVEL } from './fields.js';
import { ensureTrainingState, MILES } from './training.js';

/** @typedef {import('./f2types.js').Athlete} Athlete */
/** @typedef {import('./f2types.js').Career} Career */
/** @typedef {'M' | 'F'} Sex */
/** @typedef {'mileage' | 'speed' | 'strength' | 'balanced' | 'development'} PhilKey */
/** @typedef {'tight' | 'competitive' | 'relaxed' | 'driven'} CultureKey */
/**
 * @typedef {{ id: string, name: string, short: string, colors: string[], prestige: number,
 *   pr: Record<Sex, number>, region: string, conf: string, coach: string, phil: PhilKey,
 *   culture: CultureKey, facilities: number, altitude: boolean, home: string }} Program
 */

// How a coach trains you: `bias` multiplies weekly gains in each rating, `miles` shifts the
// prescribed mileage, `risk` scales injury risk.
/**
 * @type {Record<PhilKey, { label: string, sub: string, miles: number, focus: string, bias: Record<string, number>,
 *   risk: number, detail: string }>}
 */
export const PHILOSOPHY = {
  mileage: { label: 'High mileage', sub: 'Big miles', miles: 12, focus: 'base',
    bias: { end: 1.22, con: 1.15, spd: 0.85, kck: 0.85 }, risk: 1.12,
    detail: 'Endurance comes fast and speed slowly, and there are a few more injuries.' },
  speed: { label: 'Speed first', sub: 'Less volume, more kick', miles: -10, focus: 'intervals',
    bias: { spd: 1.25, kck: 1.3, end: 0.9 }, risk: 0.92,
    detail: 'Speed and kick come fastest.' },
  strength: { label: 'Strength & hills', sub: 'Hills and trails', miles: 2, focus: 'hills',
    bias: { hil: 1.3, mud: 1.25, end: 1.02, spd: 0.95 }, risk: 1.0,
    detail: 'Hills and mud come fastest.' },
  balanced: { label: 'Balanced', sub: 'A bit of everything', miles: 0, focus: 'threshold',
    bias: { end: 1.06, spd: 1.06, hil: 1.06, kck: 1.06, iq: 1.1, mud: 1.06, con: 1.06 }, risk: 0.96,
    detail: 'Steady gains in everything.' },
  development: { label: 'Patient developer', sub: 'Slow and safe', miles: -4, focus: 'threshold',
    bias: { end: 1.08, con: 1.1, iq: 1.08 }, risk: 0.8,
    detail: 'Fewer injuries than anywhere else.' },
};

/** @type {Record<CultureKey, { label: string, sub: string, morale: number, dev: number }>} */
export const CULTURE = {
  tight: { label: 'Tight-knit', sub: 'Close team', morale: 0.012, dev: 1 },
  competitive: { label: 'Cutthroat', sub: 'Every spot is a fight', morale: -0.006, dev: 1.06 },
  relaxed: { label: 'Easygoing', sub: 'Low pressure', morale: 0.008, dev: 0.97 },
  driven: { label: 'Driven', sub: 'Nationals or bust', morale: 0.004, dev: 1.03 },
};

/**
 * @typedef {[string, string, string, string, number, number, string, string]} CollegeRow
 *   name, short, colors, prestige M/F, region, conf
 */
const ROWS = /** @type {CollegeRow[]} */ (COLLEGES);

// Real conferences for the 2026 season, after realignment. `meet` names the championship where it
// isn't "<short> Championship"; `members` are program shorts.
/** @typedef {{ name: string, short: string, meet?: string, members: string[] }} Conference */
/** @type {Record<string, Conference>} */
export const CONFERENCES = Object.fromEntries(Object.entries({
  b1g: ['Big Ten Conference', 'Big Ten'], big12: ['Big 12 Conference', 'Big 12'],
    sec: ['Southeastern Conference', 'SEC'],
  acc: ['Atlantic Coast Conference', 'ACC'], bigeast: ['Big East Conference', 'Big East'],
  ivy: ['Ivy League', 'Ivy League', 'Ivy League Heptagonals'], bigsky: ['Big Sky Conference', 'Big Sky'],
  pac12: ['Pac-12 Conference', 'Pac-12'], mw: ['Mountain West Conference', 'Mountain West'],
  american: ['American Conference', 'American'],
}).map(([k, [name, short, meet]]) => [k, { name, short, ...(meet ? { meet } : {}),
  members: ROWS.filter((t) => t[7] === k).map((t) => t[1]) }]));
/** @param {Pick<Conference, 'short' | 'meet'>} conf */
export const confMeetName = (conf) => conf.meet ?? `${conf.short} Championship`;

// The nine NCAA Division I cross country regions, and the ones next door (to fill a regional field).
export const NCAA_REGIONS = ['Northeast', 'Mid-Atlantic', 'Southeast', 'South', 'Great Lakes', 'Midwest',
  'South Central', 'Mountain', 'West'];
/** @type {Record<string, string[] | undefined>} */
const NEAR = {
  Northeast: ['Mid-Atlantic', 'Great Lakes'], 'Mid-Atlantic': ['Northeast', 'Southeast'],
    Southeast: ['Mid-Atlantic', 'South'], South: ['Southeast', 'South Central'],
  'Great Lakes': ['Midwest', 'Mid-Atlantic'], Midwest: ['Great Lakes', 'South Central'],
    'South Central': ['Midwest', 'South'], Mountain: ['West', 'South Central'], West: ['Mountain'],
};
// The game's high school regions, seen from the college map: close to home, a day's drive.
/** @type {Record<string, { close: string[], drive: string[] } | undefined>} */
const HS_NEAR = {
  Northeast: { close: ['Northeast', 'Mid-Atlantic'], drive: ['Southeast', 'Great Lakes'] },
  West: { close: ['West'], drive: ['Mountain'] },
  Northwest: { close: ['West'], drive: ['Mountain'] },
  Midwest: { close: ['Midwest', 'Great Lakes'], drive: ['South Central', 'Mid-Atlantic', 'South'] },
};
/** @param {string} hsRegion @param {string} region */
export const isLocal = (hsRegion, region) => (HS_NEAR[hsRegion]?.close ?? [hsRegion]).includes(region);

// Home courses: the program's own course where the game has it (Wisconsin's Zimmer, Oklahoma
// State's Greenwood, Virginia's Panorama Farms, Louisville's Tom Sawyer Park, Florida State's
// Apalachee, Lehigh's for Penn State, Belmont Plateau for Philadelphia), else the nearest the game
// has. A program not listed takes its region's, in turn.
/** @type {Partial<Record<string, string>>} */
const HOME = {
  ORE: 'glendoveer', UW: 'glendoveer', WIS: 'zimmer', MICH: 'lavern', MSU: 'lavern', IND: 'lavern', IOWA: 'detweiller',
  MINN: 'zimmer', PSU: 'lehigh', BYU: 'mtsac', OKST: 'osu', ISU: 'detweiller', COLO: 'osu', UTAH: 'mtsac',
  WVU: 'panorama', TTU: 'osu', ASU: 'mtsac', ARK: 'osu', ALA: 'apalachee', MISS: 'apalachee', TEX: 'osu',
  TAMU: 'osu', FLA: 'apalachee', TENN: 'khp', ND: 'lavern', SYR: 'vcp', STAN: 'crystal', NCST: 'mcalpine',
  WAKE: 'mcalpine', UVA: 'panorama', LOU: 'tomsawyer', UNC: 'mcalpine', DUKE: 'mcalpine', FSU: 'apalachee',
  GTWN: 'panorama', NOVA: 'belmont', PROV: 'franklin', BUT: 'lavern', UCON: 'franklin', HARV: 'franklin',
  PRIN: 'holmdel', COR: 'vcp', YALE: 'vcp', CLMB: 'vcp', PENN: 'belmont', NAU: 'mtsac', MTST: 'glendoveer',
  WEB: 'mtsac', UNCO: 'osu', MONT: 'glendoveer', CLST: 'osu', GONZ: 'glendoveer', USU: 'mtsac', BOIS: 'glendoveer',
  WAST: 'glendoveer', ORST: 'glendoveer', UNM: 'mtsac', AFA: 'osu', WYO: 'osu', UTEP: 'mtsac', UCD: 'crystal',
  TLSA: 'osu', TULN: 'osu', RICE: 'osu', WICH: 'osu', UTSA: 'osu',
};
/** @type {Record<string, string[] | undefined>} */
const HOME_COURSES = {
  Northeast: ['vcp', 'franklin'], 'Mid-Atlantic': ['holmdel', 'belmont'], Southeast: ['panorama', 'mcalpine'],
    South: ['apalachee'],
  'Great Lakes': ['lavern', 'zimmer'], Midwest: ['zimmer', 'lavern'], 'South Central': ['osu'],
    Mountain: ['mtsac', 'balboa'], West: ['glendoveer', 'balboa', 'mtsac'],
};
// programs that live and train at altitude (roughly 4,300 ft and up)
const ALTITUDE = ['NAU', 'AFA', 'WYO', 'COLO', 'UNM', 'CLST', 'BYU', 'UTAH', 'MTST', 'UNCO', 'USU', 'WEB'];

const COACHES = new NameBook(); // no two programs share a coach's name or surname
/**
 * @param {CollegeRow} t
 * @param {number} i
 * @returns {Program}
 */
function build([name, short, c1, c2, prM, prF, region, conf], i) {
  const prestige = Math.max(prM, prF);
  const rng = new RNG(hashStr('programme:' + short)); // (the old spelling kept: it seeds the rosters old saves have seen)
  // the very best programs lean to volume or balance; small ones are more varied
  /** @type {PhilKey[]} */
  const phils = prestige >= 86 ? ['mileage', 'balanced', 'mileage', 'strength', 'speed']
    : ['mileage', 'speed', 'strength', 'balanced', 'development'];
  const phil = rng.pick(phils);
  const coach = coachName(rng, rng.chance(0.35) ? 'F' : 'M', { region, book: COACHES });
  const homes = HOME_COURSES[region] ?? ['franklin'];
  const facilities = clamp(Math.round((prestige - 58) / 13 + rng.range(-0.6, 0.6)), 1, 3);
  /** @type {CultureKey} */
  const culture = rng.pick(['tight', 'competitive', 'relaxed', 'driven']);
  return { id: 'c' + short, name, short, colors: [c1, c2], prestige, pr: { M: prM, F: prF }, region, conf, coach, phil,
    culture, facilities, altitude: ALTITUDE.includes(short), home: HOME[short] ?? homes[i % homes.length] };
}

export const PROGRAMS = ROWS.map(build);
/** @type {Record<string, Program | undefined>} */
const BY_ID = Object.fromEntries(PROGRAMS.map((p) => [p.id, p]));

// Coaches' names are kept in the save (c.coaches), so a coach keeps their name whatever later
// versions do to the name pools. coachOf is the name to show.
/** @param {{ coaches?: Record<string, string> } | null | undefined} c @param {Program | null | undefined} p */
export const coachOf = (c, p) => (p ? c?.coaches?.[p.id] ?? p.coach : '');
export const coachNames = () => Object.fromEntries(PROGRAMS.map((p) => [p.id, p.coach]));
// The names the old pools gave, for saves from before coaches were saved: the same seed and draws
// as build() made then (philosophy, sex, given name, surname).
export function legacyCoachNames() {
  return Object.fromEntries(PROGRAMS.map((p) => {
    const rng = new RNG(hashStr('programme:' + p.short));
    rng.next();
    const sex = rng.chance(0.35) ? 'F' : 'M';
    return [p.id, `${rng.pick(sex === 'F' ? OLD_POOLS.FIRST_F : OLD_POOLS.FIRST_M)} ${rng.pick(OLD_POOLS.LAST)}`];
  }));
}

// The fictional schools of earlier versions, mapped to a real program like them, so old saves load.
/** @type {Record<string, string | undefined>} */
export const LEGACY_IDS = {
  cCSU: 'cORE', cBRU: 'cWIS', cPTU: 'cSTAN', cMAU: 'cNAU', cBGA: 'cLOU', cAVU: 'cUNC', cGLU: 'cMICH', cOCU: 'cHARV',
  cSCU: 'cPROV', cRGU: 'cUTEP', cTWU: 'cDUKE', cHPU: 'cWICH', cWSU: 'cBYU', cOZK: 'cARK', cICU: 'cYALE', cSND: 'cGONZ',
  cCBU: 'cASU', cLST: 'cMINN', cSHN: 'cUVA', cBSU: 'cUCON', cFRU: 'cCOLO', cCMB: 'cTENN', cDRF: 'cIOWA', cPAL: 'cWAST',
};
/** @param {string | null | undefined} id @returns {Program | null} */
export const programById = (id) => (id ? BY_ID[id] ?? BY_ID[LEGACY_IDS[id] ?? ''] ?? null : null);
/** @param {string} id */
export const currentId = (id) => (BY_ID[id] ? id : LEGACY_IDS[id] ?? id);
/** @param {Program} p */
export const conferenceOf = (p) => CONFERENCES[p.conf];

/**
 * Prestige for the men's or the women's team (0: the school has no team of that sex).
 * @param {Program} p
 * @param {Sex | null} [sex]
 */
export const prestigeOf = (p, sex) => (sex ? p.pr[sex] : p.prestige);
/** @param {Program} p @param {Sex | null} [sex] */
export const hasTeam = (p, sex) => !sex || prestigeOf(p, sex) > 0;
/** @param {Sex | null} [sex] */
export const programsFor = (sex) => PROGRAMS.filter((p) => hasTeam(p, sex));
/** @param {Program} p @param {Sex | null} [sex] */
export const confMembers = (p, sex) => conferenceOf(p).members.flatMap((s) => {
  const q = BY_ID['c' + s];
  return q && hasTeam(q, sex) ? [q.id] : [];
});
/**
 * A regional field: the region's programs first, then its neighbors'.
 * @param {string} region
 * @param {Sex | null} [sex]
 */
export function regionPrefer(region, sex) {
  /** @param {string[]} rs */
  const ids = (rs) => programsFor(sex).filter((p) => rs.includes(p.region)).map((p) => p.id);
  return { prefer: ids([region]), near: ids(NEAR[region] ?? []) };
}

/**
 * The object a race and the UI use for a team.
 * @param {Program} p
 * @param {Sex | null} [sex]
 */
export function programTeam(p, sex) {
  return { id: p.id, name: p.name, short: p.short, colors: [...p.colors], prestige: prestigeOf(p, sex) || p.prestige,
    region: p.region, conf: p.conf };
}

/** @param {string} homeRegion @param {Program} p */
export function distanceFromHome(homeRegion, p) {
  if (isLocal(homeRegion, p.region)) return { k: 'close', label: 'Close to home', morale: 0.004 };
  if (HS_NEAR[homeRegion]?.drive.includes(p.region)) return { k: 'drive', label: "A day's drive", morale: 0 };
  return { k: 'far', label: 'Across the country', morale: -0.004 };
}

/**
 * Bring a career save's program ids up to date (the fictional schools of earlier versions become
 * real programs). Returns true if anything changed.
 * @param {Career} c
 */
export function upgradeCareerIds(c) {
  let changed = false;
  /** @param {string} id */
  const m = (id) => { const n = currentId(id); changed ||= n !== id; return n; };
  /** @param {string} id @returns {Program} */
  const legacy = (id) => /** @type {Program} */ (BY_ID[LEGACY_IDS[id] ?? '']);
  /**
   * @template T
   * @param {Record<string, T>} o
   * @param {(a: T, b: T) => boolean} [better] which to keep when two ids become one
   */
  const remap = (o, better = () => false) => {
    /** @type {Record<string, T>} */
    const out = {};
    for (const [id, v] of Object.entries(o)) { const n = m(id); if (!(n in out) || better(v, out[n])) out[n] = v; }
    return out;
  };
  const r = c.recruit; // ensureRecruit has run
  r.interest = remap(r.interest, (a, b) => a > b);
  r.offers = remap(r.offers);
  r.visits = remap(r.visits);
  r.letters = remap(r.letters);
  if (r.committed) r.committed = m(r.committed);
  if (r.signed) r.signed = m(r.signed);
  for (const e of r.inbox) if (e.pid) e.pid = m(e.pid);
  for (const rv of c.rivals) {
    if (rv.commit) rv.commit = m(rv.commit);
    if (LEGACY_IDS[rv.team.id]) { rv.team = programTeam(legacy(rv.team.id), c.sex); changed = true; }
  }
  if (c.prog && LEGACY_IDS[c.prog]) {
    const p = legacy(c.prog);
    c.prog = p.id;
    c.team = { ...programTeam(p, c.sex), kitStyle: c.team.kitStyle ?? 'stripe' };
    changed = true;
  }
  const col = /** @type {{ str?: object } | null | undefined} */ (c.col); // an older save's may have no strengths
  if (col && (!col.str || Object.keys(col.str).some((id) => !BY_ID[id]))) { c.col = null; changed = true; }
  return changed;
}

/**
 * Risk and gain modifiers for training under this program.
 * @param {Program} p
 * @param {{ redshirt?: boolean }} [o]
 */
export function trainingMods(p, { redshirt = false } = {}) {
  const ph = PHILOSOPHY[p.phil];
  const bias = { ...ph.bias };
  if (p.altitude) bias.end *= 1.08;
  return { bias, riskMul: ph.risk * [1, 1, 0.93, 0.85][p.facilities],
    devMul: CULTURE[p.culture].dev * (redshirt ? 1.12 : 1) };
}

/** @param {number} x */
const round5 = (x) => Math.round(x / 5) * 5;
/**
 * What the coach wants from you this week.
 * @param {Program} p
 * @param {Sex} sex
 * @param {import('./f2types.js').SchedEvent} e
 * @param {unknown} nextChamp
 */
export function coachPlan(p, sex, e, nextChamp) {
  const ph = PHILOSOPHY[p.phil], M = MILES.college;
  const miles = clamp(round5(M.def + ph.miles - (sex === 'F' ? 5 : 0)), M.min, M.max);
  if (e.type === 'meet' && e.meet.champ) return { focus: 'recovery', miles: round5(miles * 0.75) };
  if (nextChamp) return { focus: ph.focus === 'base' ? 'threshold' : ph.focus, miles: round5(miles * 0.9) };
  return { focus: e.week <= 3 ? 'base' : ph.focus, miles };
}

/** @typedef {import('./career.js').Schol} Schol */
/** @type {Record<string, string | undefined>} */
const SCHOL = { full: 'Full scholarship', partial: 'Partial scholarship', none: 'No scholarship',
  need: 'Need-based aid' };
/** @param {string | null | undefined} k */
export const scholLabel = (k) => SCHOL[k ?? 'none'] ?? 'No scholarship';
/**
 * What a program can actually offer: Ivy League schools give no athletic scholarships.
 * @param {Program | null} p
 * @param {Schol} k
 * @returns {Schol}
 */
export const scholFor = (p, k) => (p?.conf === 'ivy' ? 'need' : k);

/** @param {Program} p @param {Sex} sex */
const programLevel = (p, sex) => BASE_LEVEL.college - 1 + (prestigeOf(p, sex) - 75) * 0.25;
/**
 * @param {RNG} rng
 * @param {{ p: Program, sex: Sex, level: number, yr: number, book: NameBook }} o
 * @returns {Athlete}
 */
function collegian(rng, { p, sex, level, yr, book }) {
  const m = Object.assign(makeAthlete(rng, { sex, level, age: 17 + yr, region: p.region, tier: 'college', book }), { yr });
  ensureTrainingState(m, 'college');
  return m;
}

/**
 * A program's roster in a given season. Deterministic: the roster you saw on a visit is the one you join.
 * @param {number} seed
 * @param {Program} p
 * @param {Sex} sex
 * @param {number} season
 * @param {number} [n]
 */
export function programRoster(seed, p, sex, season, n = 13) {
  const rng = new RNG((seed ^ hashStr(p.id + ':' + season)) >>> 0);
  const base = programLevel(p, sex), book = new NameBook();
  // seniors are a few points better than freshmen: everyone grows about that much a year
  return Array.from({ length: n }, (_, i) => {
    const yr = (i % 4) + 1;
    return collegian(rng, { p, sex, level: base - i * 0.6 + (yr - 2.5) * 2.2 + rng.normal(0, 2.4), yr, book });
  });
}

/**
 * Incoming freshmen for a program, after its seniors graduate (`roster`: who they join).
 * @param {RNG} rng
 * @param {Program} p
 * @param {Sex} sex
 * @param {number} n
 * @param {Athlete[]} [roster]
 */
export function programFreshmen(rng, p, sex, n, roster = []) {
  const book = new NameBook(roster);
  return Array.from({ length: n }, () => collegian(rng,
    { p, sex, level: programLevel(p, sex) - 3.6 + rng.normal(0, 2.6), yr: 1, book }));
}

/**
 * Where you'd sit on a depth chart today.
 * @param {Athlete} ath
 * @param {Athlete[]} roster
 */
export function projectedSpot(ath, roster) {
  const me = ovr(ath.a);
  return 1 + roster.filter((m) => ovr(m.a) > me).length;
}

/**
 * Season strength for every program, fixed for the season so results line up with the poll.
 * The men's and women's polls are separate; with no sex, each program is ranked on its best team.
 * @param {number} seed
 * @param {number} season
 * @param {Sex | null} [sex]
 * @returns {Record<string, number>}
 */
export function seasonStrengths(seed, season, sex) {
  const rng = new RNG((seed + season * 313 + (sex === 'F' ? 7919 : 0)) >>> 0);
  return Object.fromEntries(programsFor(sex).map((p) => [p.id, (prestigeOf(p, sex) - 75) * 0.25 + rng.normal(0, 1)]));
}

/**
 * Strength of a real roster on the same scale (mean of the top five, adjusted for depth).
 * @param {Athlete[]} athletes
 */
export function rosterStrength(athletes) {
  const top = athletes.map((a) => a.a.end).sort((x, y) => y - x).slice(0, 5);
  if (top.length < 5) return -8;
  return top.reduce((s, x) => s + x, 0) / 5 - BASE_LEVEL.college + 3.2;
}

/** @param {Record<string, number>} strengths @param {string} id */
export function nationalRank(strengths, id) {
  return Object.keys(strengths).sort((a, b) => strengths[b] - strengths[a]).indexOf(id) + 1;
}
