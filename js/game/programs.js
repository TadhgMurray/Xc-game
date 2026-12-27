// College programs for career mode: conferences, coaches and their training philosophies, team
// culture, facilities, rosters and the season's national poll. The schools, conferences and regions
// are real (2026 season); coaches, their philosophies and every athlete are invented. Division I
// programs and real Division II, Division III and NAIA ones (each division races its own season).
// A school's attributes (prestige, academics, campus life, facilities, climate) can move in a save:
// see schoolAdj and adjusted, and js/game/schools.js for how success changes them.

import { RNG, clamp, hashStr } from '../util.js';
import { COLLEGES, SMALL_COLLEGES, SCHOOL_TRAITS } from '../data/names.js';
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
 * @typedef {'D1' | 'D2' | 'D3' | 'NAIA'} Div
 * @typedef {{ id: string, name: string, short: string, colors: string[], prestige: number,
 *   pr: Record<Sex, number>, region: string, conf: string, coach: string, phil: PhilKey,
 *   culture: CultureKey, facilities: number, altitude: boolean, home: string, div: Div, dreg: string,
 *   acad: number, life: number }} Program
 *   div: the division; dreg: its region in the division (Division I: the NCAA region; NAIA: none);
 *   acad, life: academics and campus life, 1-100; facilities: 1 (basic) to 4 (elite)
 */

// The divisions: what they're called, their championship, and what aid they give. Division III gives
// no athletic scholarships (aid is academic and need-based), and the NAIA has no regionals: its
// conference meets send teams straight to its national championship.
/** @type {Record<Div, { label: string, short: string, champ: string, ncaa: boolean, regionals: boolean,
 *   aid: string }>} */
export const DIVISIONS = {
  D1: { label: 'NCAA Division I', short: 'D-I', champ: 'NCAA Championships', ncaa: true, regionals: true,
    aid: 'Athletic scholarships' },
  D2: { label: 'NCAA Division II', short: 'D-II', champ: 'NCAA Division II Championships', ncaa: true,
    regionals: true, aid: 'Partial athletic scholarships, mostly' },
  D3: { label: 'NCAA Division III', short: 'D-III', champ: 'NCAA Division III Championships', ncaa: true,
    regionals: true, aid: 'No athletic scholarships: academic and need-based aid' },
  NAIA: { label: 'NAIA', short: 'NAIA', champ: 'NAIA Championships', ncaa: false, regionals: false,
    aid: 'Athletic scholarships, mostly partial' },
};
/** @param {Program | null | undefined} p @returns {Div} */
export const divOf = (p) => p?.div ?? 'D1';
/** An NCAA meet's name for a division ("NCAA Outdoor Championships": "NAIA Outdoor Championships").
 * @param {string} name @param {Div} div */
export const divName = (name, div) => (div === 'D1' ? name
  : name.replace(/^NCAA /, `${DIVISIONS[div].label} `).replace('First Round', 'Qualifier'));

// How a coach trains you: `bias` multiplies weekly gains in each rating, `miles` shifts the
// prescribed mileage, `risk` scales injury risk.
/**
 * @type {Record<PhilKey, { label: string, sub: string, miles: number, focus: string, bias: Record<string, number>,
 *   risk: number, detail: string }>}
 */
export const PHILOSOPHY = {
  mileage: { label: 'High mileage', sub: 'Endurance first', miles: 12, focus: 'base',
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
  development: { label: 'Patient developer', sub: 'Nobody gets rushed', miles: -4, focus: 'threshold',
    bias: { end: 1.08, con: 1.1, iq: 1.08 }, risk: 0.8,
    detail: 'Fewer injuries than anywhere else.' },
};

/** @type {Record<CultureKey, { label: string, sub: string, morale: number, dev: number }>} */
export const CULTURE = {
  tight: { label: 'Tight-knit', sub: 'They do everything together', morale: 0.012, dev: 1 },
  competitive: { label: 'Cutthroat', sub: 'You fight for your spot', morale: -0.006, dev: 1.06 },
  relaxed: { label: 'Easygoing', sub: 'Low pressure', morale: 0.008, dev: 0.97 },
  driven: { label: 'Driven', sub: 'Nationals or bust', morale: 0.004, dev: 1.03 },
};

/**
 * @typedef {[string, string, string, string, number, number, string, string, Div?, string?]} CollegeRow
 *   name, short, colors, prestige M/F, region, conf, division (Division I if missing), division region
 */
const ROWS = /** @type {CollegeRow[]} */ ([...COLLEGES, ...SMALL_COLLEGES]);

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
  // Division II
  rmac: ['Rocky Mountain Athletic Conference', 'RMAC'], gliac: ['Great Lakes Intercollegiate Athletic Conference', 'GLIAC'],
  gmac: ['Great Midwest Athletic Conference', 'G-MAC'], nsic: ['Northern Sun Intercollegiate Conference', 'NSIC'],
  miaa: ['Mid-America Intercollegiate Athletics Association', 'MIAA'],
  ccaa: ['California Collegiate Athletic Association', 'CCAA'], gnac: ['Great Northwest Athletic Conference', 'GNAC'],
  psac: ['Pennsylvania State Athletic Conference', 'PSAC'], gsc: ['Gulf South Conference', 'Gulf South'],
  // Division III
  nescac: ['New England Small College Athletic Conference', 'NESCAC'], uaa: ['University Athletic Association', 'UAA'],
  centennial: ['Centennial Conference', 'Centennial'], miac: ['Minnesota Intercollegiate Athletic Conference', 'MIAC'],
  wiac: ['Wisconsin Intercollegiate Athletic Conference', 'WIAC'],
  sciac: ['Southern California Intercollegiate Athletic Conference', 'SCIAC'],
  miaam: ['Michigan Intercollegiate Athletic Association', 'MIAA (Mich.)'],
  cciw: ['College Conference of Illinois and Wisconsin', 'CCIW'], arc: ['American Rivers Conference', 'American Rivers'],
  // NAIA
  ccc: ['Cascade Collegiate Conference', 'Cascade'], crossroads: ['Crossroads League', 'Crossroads'],
  gpac: ['Great Plains Athletic Conference', 'GPAC'], midsouth: ['Mid-South Conference', 'Mid-South'],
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
  California: { close: ['West'], drive: ['Mountain'] },
  Southwest: { close: ['Mountain'], drive: ['West', 'South Central'] },
  Northwest: { close: ['West'], drive: ['Mountain'] },
  Heartland: { close: ['Midwest'], drive: ['Great Lakes', 'South Central', 'Mountain'] },
  Midwest: { close: ['Great Lakes', 'Midwest'], drive: ['South Central', 'Mid-Atlantic', 'South'] },
  South: { close: ['South Central'], drive: ['South', 'Midwest', 'Mountain'] },
  Southeast: { close: ['Southeast', 'South'], drive: ['Mid-Atlantic', 'Great Lakes', 'South Central'] },
  West: { close: ['West'], drive: ['Mountain'] }, // (saves from before the Nike regions)
};
/** @param {string} hsRegion @param {string} region */
export const isLocal = (hsRegion, region) => (HS_NEAR[hsRegion]?.close ?? [hsRegion]).includes(region);

// Home courses: the program's own course where the game has it (Wisconsin's Zimmer, Penn State's Blue & White, Oklahoma
// State's, Calvin's), else the nearest the game has, of those a college race can be run on: 8K or 10K for men and
// 6K for women. (The opener there is 8K for men all the same: schedule.js. A high school course with only a 5K isn't one, so
// Bartlett isn't Alaska Anchorage's.) A new course for a school goes here.
const HOME = Object.fromEntries(Object.entries({
  chamberscreek: 'UW WWU SPU UAA', zimmer: 'WIS LORA UWO', mis: 'MICH HILL TIFF ALB HUNT', forestakers: 'MSU SVSU', lavern: 'IND BUT',
  ashton: 'IOWA', griak: 'MINN', pennstate: 'PSU IUP', slcrac: 'BYU UTAH WEB USU', osu: 'OKST TLSA WICH', ames: 'ISU', panorama: 'WVU UVA',
  lubbock: 'TTU', agripark: 'ARK', johnhunt: 'LEE EMRY ALA', shelby: 'MISS', watts: 'TAMU RICE TEX UTSA', bostick: 'FLA', milliken: 'TENN',
  calvin: 'ND GVSU FER CALV HOPE', genesee: 'SYR COR', stanfordgc: 'STAN', wakemed: 'NCST UNC DUKE', iveyredmon: 'WAKE',
  tomsawyer: 'LOU LWC CVL', apalachee: 'FSU TULN UWF VAL', oatlands: 'GTWN JHU', belmont: 'NOVA PENN HAV', franklin: 'HARV TUFT PROV',
  wickham: 'UCON YALE AMH WMS', harkness: 'CONN', westwindsor: 'PRIN', vcp: 'CLMB', colfax: 'MONT GONZ WAST MTST BOIS CIDA', ashcreek: 'ORST ORE SOU OIT',
  unm: 'UNM UTEP', toka: 'NAU ASU', arcade: 'UCD CHIC', walkingstick: 'ADST CSUP COLO UNCO CLST AFA CSM WCU WYO',
  cedarville: 'CEDV INWU TAYL', yankton: 'AUGS DORD', stolaf: 'MNSU STO GUST', whitetail: 'UMD WINO UWEC MTU UWL', rutledge: 'MOSO PGST',
  ganscreek: 'UCM', principia: 'WASH', mtsac: 'CPP OXY', woodward: 'CSUS', bigspring: 'SHIP DSON', fredonia: 'SRU',
  stjames: 'UCHI NCC WHTN', carleton: 'CARL', pomona: 'PP CMS', detweiller: 'IWU', wartburg: 'WART LUTH', khp: 'UCUM', hopkinton: 'MIDD',
  obetz: 'CWRU', rimrock: 'DOAN CONC',
}).flatMap(([course, shorts]) => shorts.split(' ').map((s) => [s, course])));
// programs that live and train at altitude (roughly 4,300 ft and up)
const ALTITUDE = ['NAU', 'AFA', 'WYO', 'COLO', 'UNM', 'CLST', 'BYU', 'UTAH', 'MTST', 'UNCO', 'USU', 'WEB', 'ADST', 'CSM',
  'WCU', 'CSUP'];
// what the weather is like, from the region (and the altitude)
/** @type {Record<string, string>} */
const CLIMATE = { Northeast: 'Cold, snowy winters', 'Mid-Atlantic': 'Four seasons', Southeast: 'Warm, humid',
  South: 'Hot and humid', 'Great Lakes': 'Cold, snowy winters', Midwest: 'Cold winters, hot summers',
  'South Central': 'Hot summers, mild winters', Mountain: 'Dry and sunny', West: 'Mild' };
/** @param {Program} p */
export const climateOf = (p) => (p.altitude ? 'High altitude, cold winters' : CLIMATE[p.region] ?? 'Mild');

const COACHES = new NameBook(); // no two programs share a coach's name or surname
/**
 * @param {CollegeRow} t
 * @returns {Program}
 */
function build([name, short, c1, c2, prM, prF, region, conf, div = 'D1', dreg = region]) {
  const prestige = Math.max(prM, prF);
  const rng = new RNG(hashStr('programme:' + short)); // (the old spelling kept: it seeds the rosters old saves have seen)
  // the very best programs lean to volume or balance; small ones are more varied
  /** @type {PhilKey[]} */
  const phils = prestige >= 86 ? ['mileage', 'balanced', 'mileage', 'strength', 'speed']
    : ['mileage', 'speed', 'strength', 'balanced', 'development'];
  const phil = rng.pick(phils);
  const coach = coachName(rng, rng.chance(0.35) ? 'F' : 'M', { region, book: COACHES });
  const facilities = clamp(Math.round((prestige - 58) / 13 + rng.range(-0.6, 0.6)), 1, 3);
  /** @type {CultureKey} */
  const culture = rng.pick(['tight', 'competitive', 'relaxed', 'driven']);
  const [acad, life] = SCHOOL_TRAITS[short] ?? [60, 60];
  return { id: 'c' + short, name, short, colors: [c1, c2], prestige, pr: { M: prM, F: prF }, region, conf, coach, phil,
    culture, facilities, altitude: ALTITUDE.includes(short), home: HOME[short] ?? 'franklin', div, dreg,
    acad, life };
}

export const PROGRAMS = ROWS.map((t) => build(t));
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
/**
 * The programs with a team of this sex, in one division (Division I unless told; null: every division).
 * @param {Sex | null} [sex] @param {Div | null} [div]
 */
export const programsFor = (sex, div = 'D1') => PROGRAMS.filter((p) => hasTeam(p, sex) && (!div || p.div === div));
/** @param {Program} p @param {Sex | null} [sex] */
export const confMembers = (p, sex) => conferenceOf(p).members.flatMap((s) => {
  const q = BY_ID['c' + s];
  return q && hasTeam(q, sex) ? [q.id] : [];
});
/**
 * A regional field: the region's programs first, then its neighbors'. In Division II and III the
 * region is the division's own (`region` is then a division region: dreg), the neighbors those
 * nearby on the map; the NAIA has none, so its fields draw on the map.
 * @param {string} region
 * @param {Sex | null} [sex]
 * @param {Div} [div]
 */
export function regionPrefer(region, sex, div = 'D1') {
  const all = programsFor(sex, div);
  /** @param {string[]} rs */
  const ids = (rs) => all.filter((p) => rs.includes(p.region)).map((p) => p.id);
  if (div === 'D1') return { prefer: ids([region]), near: ids(NEAR[region] ?? []) };
  const mine = all.filter((p) => p.dreg === region || p.region === region);
  const geo = [...new Set(mine.map((p) => p.region))];
  const prefer = mine.map((p) => p.id);
  return { prefer, near: ids(geo.flatMap((r) => [r, ...(NEAR[r] ?? [])])).filter((id) => !prefer.includes(id)) };
}

/**
 * The object a race and the UI use for a team.
 * @param {Program} p
 * @param {Sex | null} [sex]
 */
export function programTeam(p, sex) {
  return { id: p.id, name: p.name, short: p.short, colors: [...p.colors], prestige: prestigeOf(p, sex) || p.prestige,
    region: p.region, conf: p.conf, ...(p.div !== 'D1' ? { div: p.div } : {}) };
}

// --- a school's attributes in a save ---------------------------------------------------------------
/**
 * How a school has changed in one save: deltas on its prestige (for the save's team), academics and
 * campus life, and its facilities level. `bank`: success not yet spent on facilities; `bad`: poor
 * seasons in a row (prestige drifts down after two). See schools.js.
 * @typedef {{ p?: number, a?: number, l?: number, f?: number, bank?: number, bad?: number }} SchoolAdj
 */
/**
 * The program as it is in a save: its prestige (for `sex`, or both teams), academics, campus life and
 * facilities moved by what has happened there. The program itself if nothing has.
 * @param {Program} p @param {Partial<Record<string, SchoolAdj>> | null | undefined} adj @param {Sex | null} [sex]
 * @returns {Program}
 */
export function adjusted(p, adj, sex = null) {
  const a = adj?.[p.id];
  if (!a) return p;
  const dp = a.p ?? 0;
  /** @param {number} v */
  const pr = (v) => (v > 0 ? clamp(Math.round(v + dp), 30, 99) : 0);
  const prM = !sex || sex === 'M' ? pr(p.pr.M) : p.pr.M, prF = !sex || sex === 'F' ? pr(p.pr.F) : p.pr.F;
  return { ...p, pr: { M: prM, F: prF }, prestige: Math.max(prM, prF), acad: clamp(Math.round(p.acad + (a.a ?? 0)), 1, 99),
    life: clamp(Math.round(p.life + (a.l ?? 0)), 1, 99), facilities: clamp(p.facilities + (a.f ?? 0), 1, 4) };
}
/** @param {number} f 1-4 */
export const facilitiesLabel = (f) => ['Basic', 'Basic', 'Good', 'Excellent', 'Elite'][clamp(Math.round(f), 0, 4)];
/** A 1-100 rating in words. @param {number} x */
export const gradeLabel = (x) => {
  if (x >= 93) return 'Elite';
  if (x >= 82) return 'Excellent';
  if (x >= 70) return 'Good';
  return x >= 58 ? 'Average' : 'Modest';
};
/** Campus life's weekly lift (or drag) on morale. @param {Program} p */
export const lifeMorale = (p) => (p.life - 70) * 0.00025;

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
  return { bias, riskMul: ph.risk * [1, 1, 0.93, 0.85, 0.8][p.facilities],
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
export const scholFor = (p, k) => (p?.conf === 'ivy' || p?.div === 'D3' ? 'need' : k);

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
 * @param {Partial<Record<string, SchoolAdj>> | null} [adj] the save's changes to schools
 * @returns {Record<string, number>}
 */
export function seasonStrengths(seed, season, sex, adj = null) {
  const rng = new RNG((seed + season * 313 + (sex === 'F' ? 7919 : 0)) >>> 0);
  // every division (Division I first, so its draws are as they always were); a school's prestige as it is in the save
  return Object.fromEntries(programsFor(sex, null).map((p) => [p.id,
    (prestigeOf(adjusted(p, adj, sex ?? null), sex) - 75) * 0.25 + rng.normal(0, 1)]));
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
