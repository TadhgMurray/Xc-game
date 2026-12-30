// College programs for career mode: conferences, coaches and their training philosophies, team
// culture, facilities, rosters and the season's national poll. The schools, conferences and regions
// are real (2026 season); coaches, their philosophies and every athlete are invented. Division I
// programs and real Division II, Division III and NAIA ones (each division races its own season), and
// the junior colleges: two years, then on to a four-year school.
// A school's attributes (prestige, academics, campus life, facilities, climate) can move in a save:
// see schoolAdj and adjusted, and js/game/schools.js for how success changes them.

import { RNG, clamp, hashStr } from '../util.js';
import { COLLEGES, SMALL_COLLEGES, SCHOOL_TRAITS } from '../data/names.js';
import { MORE, MORE_CONFS, FIRST_NOW } from '../data/moreColleges.js';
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
 * @typedef {'D1' | 'D2' | 'D3' | 'NAIA' | 'J1' | 'J2' | 'J3' | 'CA' | 'NW'} Div
 * @typedef {{ id: string, name: string, short: string, colors: string[], prestige: number,
 *   pr: Record<Sex, number>, region: string, conf: string, coach: string, phil: PhilKey,
 *   culture: CultureKey, facilities: number, altitude: boolean, home: string, div: Div, dreg: string,
 *   acad: number, life: number, state: string, was?: { div: Div, dreg: string, conf: string }, shut?: Sex }} Program
 *   div: the division; dreg: its region in the division (Division I: the NCAA region; NAIA: none);
 *   acad, life: academics and campus life, 1-100; facilities: 1 (basic) to 4 (elite); state: its postal code;
 *   was: its division, region and conference before all the colleges came, if they have changed (asIn); shut: the team it no longer has
 */

// The divisions: what they're called, their championship, and what aid they give. Division III gives
// no athletic scholarships (aid is academic and need-based), and the NAIA has no regionals: its
// conference meets send teams straight to its national championship.
// The junior colleges (`juco`) race in five: the NJCAA's three divisions, California's own association
// and the Northwest's, over `dists`; `aa`: the places that make an All-American there; `where`: whose best
// they are, outside the NJCAA (their last meet is the state's or the conference's); no `indoor` season there.
/** @typedef {{ label: string, short: string, champ: string, ncaa: boolean, regionals: boolean, aid: string, juco?: boolean,
 *   dists?: Record<Sex, number>, aa?: number, where?: string, noIndoor?: boolean }} DivInfo */
const NJCAA = { ncaa: false, regionals: true, juco: true, dists: { M: 8000, F: 5000 } };
/** @type {Record<Div, DivInfo>} */
export const DIVISIONS = {
  D1: { label: 'NCAA Division I', short: 'D-I', champ: 'NCAA Championships', ncaa: true, regionals: true,
    aid: 'Athletic scholarships' },
  D2: { label: 'NCAA Division II', short: 'D-II', champ: 'NCAA Division II Championships', ncaa: true,
    regionals: true, aid: 'Partial athletic scholarships, mostly' },
  D3: { label: 'NCAA Division III', short: 'D-III', champ: 'NCAA Division III Championships', ncaa: true,
    regionals: true, aid: 'No athletic scholarships: academic and need-based aid' },
  NAIA: { label: 'NAIA', short: 'NAIA', champ: 'NAIA Championships', ncaa: false, regionals: false,
    aid: 'Athletic scholarships, mostly partial' },
  J1: { ...NJCAA, label: 'NJCAA Division I', short: 'NJCAA D-I', champ: 'NJCAA Division I Championships', aa: 15,
    aid: 'Athletic scholarships, up to a full ride' },
  J2: { ...NJCAA, label: 'NJCAA Division II', short: 'NJCAA D-II', champ: 'NJCAA Division II Championships', aa: 25,
    aid: 'Athletic scholarships for tuition, fees and books' },
  J3: { ...NJCAA, label: 'NJCAA Division III', short: 'NJCAA D-III', champ: 'NJCAA Division III Championships', aa: 15,
    aid: 'No athletic scholarships' },
  CA: { label: 'CCCAA', short: 'CCCAA', champ: 'CCCAA State Championships', ncaa: false, regionals: true, juco: true,
    dists: { M: 6437, F: 5000 }, aa: 14, where: 'in California', noIndoor: true, aid: 'No athletic scholarships' },
  NW: { label: 'NWAC', short: 'NWAC', champ: 'NWAC Championships', ncaa: false, regionals: false, juco: true,
    dists: { M: 8000, F: 6000 }, aa: 7, where: 'in the Northwest', noIndoor: true, aid: 'Some athletic scholarships' },
};
export const DIVS = /** @type {Div[]} */ (Object.keys(DIVISIONS));
/** Is this a junior college? @param {{ div?: Div } | null | undefined} p */
export const isJuco = (p) => !!DIVISIONS[p?.div ?? 'D1'].juco;
/** The seasons a runner has there. @param {{ div?: Div } | null | undefined} p */
export const yearsAt = (p) => (isJuco(p) ? 2 : 4);
/** @param {Program | null | undefined} p @returns {Div} */
export const divOf = (p) => p?.div ?? 'D1';
/** An NCAA meet's name for a division ("NCAA Outdoor Championships": "NAIA Outdoor Championships").
 * @param {string} name @param {Div} div */
export const divName = (name, div) => (div === 'D1' ? name
  : name.replace(/^NCAA /, `${DIVISIONS[div].label} `).replace(DIVISIONS[div].juco ? /((East|West) )?First Round/ : 'First Round', 'Qualifier'));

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
 * @typedef {{ acad: number, life: number, state: string, home: string, alt: boolean }} More what a school in moreColleges.js has besides
 */
// The first schools the game had come first, in their order: old saves' indexes, coaches and draws go by it.
const FIRST = /** @type {CollegeRow[]} */ ([...COLLEGES, ...SMALL_COLLEGES]);
// The region of the map a state is in, as the nine NCAA Division I regions have them.
const REGION_OF = Object.fromEntries(Object.entries({ Northeast: 'CT MA ME NH NY RI VT', 'Mid-Atlantic': 'DE DC MD NJ PA WV',
  Southeast: 'KY NC SC VA', South: 'AL FL GA MS TN', 'Great Lakes': 'IN MI OH WI', Midwest: 'IA IL KS MN MO ND NE SD OK',
  'South Central': 'AR LA TX', Mountain: 'AZ CO ID MT NM NV UT WY', West: 'AK CA HI OR WA' })
  .flatMap(([r, st]) => st.split(' ').map((x) => [x, r])));
/** @type {Map<string, More>} */
const EXTRA = new Map();
/** The rest, packed a conference at a time (see moreColleges.js). @returns {CollegeRow[]} */
function unpack() {
  /** @type {CollegeRow[]} */
  const out = [];
  let conf = '', div = /** @type {Div} */ ('D1');
  for (const line of MORE.split('\n')) {
    if (!line) continue;
    if (line[0] === '@') { const [k, v] = line.slice(1).split('|'); conf = k; div = /** @type {Div} */ (v); continue; }
    const [name, short, c1, c2, m, f, state, dreg, acad, life, home, alt] = line.split('|');
    const region = REGION_OF[state] ?? 'Northeast';
    out.push([name, short, `#${c1}`, `#${c2}`, +m, +f, region, conf, div, dreg || (div === 'NAIA' ? '' : region)]);
    EXTRA.set(short, { acad: +acad, life: +life, state, home, alt: alt === '1' });
  }
  return out;
}
/** Every college, the first ones first. @type {CollegeRow[]} */
export const COLLEGE_ROWS = [...FIRST, ...unpack()];
const ROWS = COLLEGE_ROWS;
// (what has changed at the first schools: their rows here have it, their Program keeps what was besides)
FIRST.forEach((t, i) => {
  const [, dreg = '', conf = '', div = '', shut = ''] = FIRST_NOW[t[1]] ?? [];
  if (!dreg && !conf && !div && !shut) return;
  ROWS[i] = [t[0], t[1], t[2], t[3], shut === 'M' ? 0 : t[4], shut === 'F' ? 0 : t[5], t[6], conf || t[7], /** @type {Div} */ (div || (t[8] ?? 'D1')), dreg || (t[9] ?? t[6])];
});
const FIRST_IDS = new Set(FIRST.map((t) => `c${t[1]}`));
/** Is this one of the schools the game had before it had them all? @param {string} id */
export const isFirst = (id) => FIRST_IDS.has(id);
/** @type {Record<string, string[]>} program shorts by conference */
const IN_CONF = {};
for (const t of ROWS) (IN_CONF[t[7]] ??= []).push(t[1]);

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
  ...MORE_CONFS,
}).map(([k, [name, short, meet]]) => [k, { name, short, ...(meet ? { meet } : {}),
  members: IN_CONF[k] ?? [] }]));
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
  const more = EXTRA.get(short);
  const prestige = Math.max(prM, prF);
  const rng = new RNG(hashStr('programme:' + short)); // (the old spelling kept: it seeds the rosters old saves have seen)
  // the very best programs lean to volume or balance; small ones are more varied
  /** @type {PhilKey[]} */
  const phils = prestige >= 86 ? ['mileage', 'balanced', 'mileage', 'strength', 'speed']
    : ['mileage', 'speed', 'strength', 'balanced', 'development'];
  const phil = rng.pick(phils);
  const sex = rng.chance(0.35) ? 'F' : 'M';
  // (there are some 1,500 of the others: a coach is named when one is asked for)
  const coach = more ? '' : coachName(rng, sex, { region, book: COACHES });
  const facilities = clamp(Math.round((prestige - 58) / 13 + rng.range(-0.6, 0.6)), 1, 3);
  /** @type {CultureKey} */
  const culture = rng.pick(['tight', 'competitive', 'relaxed', 'driven']);
  const [acad, life] = more ? [more.acad, more.life] : SCHOOL_TRAITS[short] ?? [60, 60];
  /** @type {Program} */
  const p = { id: 'c' + short, name, short, colors: [c1, c2], prestige, pr: { M: prM, F: prF }, region, conf, coach, phil,
    culture, facilities, altitude: more?.alt ?? ALTITUDE.includes(short), home: (more?.home || HOME[short]) ?? 'franklin', div, dreg,
    acad, life, state: more?.state ?? FIRST_NOW[short]?.[0] ?? '' };
  if (more) {
    let named = '';
    Object.defineProperty(p, 'coach', { enumerable: true, configurable: true,
      get: () => (named ||= coachName(new RNG(hashStr('coach:' + short)), sex, { region })) });
  }
  return p;
}

export const PROGRAMS = ROWS.map((t, i) => {
  const old = FIRST[i];
  if (!old || old === t) return build(t);
  // (built as it was, so that its coach and rosters are the ones old saves have seen)
  const p = build(old), shut = /** @type {Sex | undefined} */ (FIRST_NOW[t[1]][4]);
  const now = { conf: t[7], div: /** @type {Div} */ (t[8]), dreg: t[9] ?? '' }, was = { conf: p.conf, div: p.div, dreg: p.dreg };
  return Object.assign(p, now, now.conf !== was.conf || now.div !== was.div || now.dreg !== was.dreg ? { was } : {}, shut ? { shut } : {});
});
/** @type {Record<string, Program | undefined>} */
const BY_ID = Object.fromEntries(PROGRAMS.map((p) => [p.id, p]));

// Coaches' names are kept in the save (c.coaches), so a coach keeps their name whatever later
// versions do to the name pools. coachOf is the name to show.
/** @param {{ coaches?: Record<string, string> } | null | undefined} c @param {Program | null | undefined} p */
export const coachOf = (c, p) => (p ? c?.coaches?.[p.id] ?? p.coach : '');
/** The first schools' coaches, for a new save (another's name is kept once you run for them). @returns {Record<string, string>} */
export const coachNames = () => Object.fromEntries(PROGRAMS.filter((p) => isFirst(p.id)).map((p) => [p.id, p.coach]));
// The names the old pools gave, for saves from before coaches were saved: the same seed and draws
// as build() made then (philosophy, sex, given name, surname).
export function legacyCoachNames() {
  return Object.fromEntries(PROGRAMS.filter((p) => isFirst(p.id)).map((p) => {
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
/** Where a save whose college can't be read goes. @type {Program} */
export const LAST_RESORT = PROGRAMS[FIRST.length - 1];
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
 * The programs with a team of this sex, in one division (Division I unless told; null: every four-year division; 'juco': every
 * junior college).
 * @param {Sex | null} [sex] @param {Div | 'juco' | null} [div]
 */
export const programsFor = (sex, div = 'D1') => [...listOf(sex, div)];
/** @type {Map<string, Program[]>} */
const LISTS = new Map();
/** @param {Sex | null | undefined} sex @param {Div | 'juco' | null} div */
function listOf(sex, div) {
  const k = `${sex}|${div}`;
  let l = LISTS.get(k);
  if (!l) LISTS.set(k, (l = PROGRAMS.filter((p) => hasTeam(p, sex) && (!sex || p.shut !== sex) && (div && div !== 'juco' ? p.div === div : isJuco(p) === !!div))));
  return l;
}
/** @type {Program[]} the first schools as they were before the rest came */
const OLD = PROGRAMS.slice(0, FIRST.length).map((p) => (p.was ? { ...p, ...p.was } : p));
/** The programs of a season: today's, or for one begun before the rest came those there were, in the divisions they were in.
 * @param {Sex | null | undefined} sex @param {Div | null} div @param {Has} has @returns {Program[]} */
export const programsIn = (sex, div, has) => (has?.old ? OLD.filter((p) => hasTeam(p, sex) && (!div || p.div === div) && has(p.id)) : listOf(sex, div));
/** A program as it is in a season: its conference, region and division were others in one begun before the rest came.
 * @template {Program | null} P @param {P} p @param {Has} has @returns {P} */
export const asIn = (p, has) => (has?.old && p?.was ? { ...p, ...p.was } : p);
/** The fewest teams that make a conference meet of a junior college conference: with fewer, its region's is the meet. */
const ENOUGH = 5;
/** @type {Map<string, { members: string[], own: boolean, region: boolean }>} */
const JUCO_MEETS = new Map();
/**
 * A junior college's way through the fall: its conference's meet and then its region's, or only one of them where the conference is
 * small or is nearly all of the region. members: the teams at the first, filled up from near by where there are only a few;
 * own: it's the conference's; region: the region's comes after it.
 * @param {Program} p @param {Sex | null} [sex]
 */
function jucoMeets(p, sex) {
  const k = `${p.div}|${p.conf}|${p.dreg}|${sex}`, had = JUCO_MEETS.get(k);
  if (had) return had;
  // (a conference can have teams in two or three divisions)
  const all = listOf(sex, p.div), own = all.filter((q) => q.conf === p.conf), more = all.filter((q) => q.dreg === p.dreg && q.conf !== p.conf);
  let got;
  if (own.length >= ENOUGH && (more.length > 2 || !more.length)) got = { members: own, own: true, region: DIVISIONS[p.div].regionals && !!more.length };
  else {
    const mine = all.filter((q) => q.dreg === p.dreg), next = NEAR[p.region] ?? [], far = next.flatMap((r) => NEAR[r] ?? []);
    const at = (/** @type {Program} */ q) => [[p.region], next, far].findIndex((l) => l.includes(q.region));
    const near = all.filter((q) => q.dreg !== p.dreg && at(q) >= 0).map((q, i) => ({ q, i, d: at(q) })).sort((x, y) => x.d - y.d || x.i - y.i).map((x) => x.q);
    got = { members: [...mine, ...near.slice(0, Math.max(0, 8 - mine.length))], own: false, region: false };
  }
  const out = { ...got, members: got.members.map((q) => q.id) };
  JUCO_MEETS.set(k, out);
  return out;
}
/** Does its region hold a meet between the conference's and nationals? @param {Program} p @param {Sex | null} [sex] */
export const hasRegional = (p, sex) => (isJuco(p) ? jucoMeets(p, sex).region : DIVISIONS[p.div].regionals);
/** The conference as its meets are named: a junior college's may be its region's. @param {Program} p @param {Sex | null} [sex] @returns {Pick<Conference, 'short' | 'meet'>} */
export const confAt = (p, sex) => {
  if (!isJuco(p) || jucoMeets(p, sex).own) return conferenceOf(p);
  const half = HALF[p.dreg];
  return half ? { short: half, meet: `${half} Regional` } : { short: p.dreg };
};
/** California's two halves, each with its regional. @type {Record<string, string | undefined>} */
export const HALF = { North: 'Northern California', South: 'Southern California' };
/** The teams of a program's conference. (A few schools are in none: theirs is the season's meet with others of their region.)
 * @param {Program} p @param {Sex | null} [sex] @returns {string[]} */
export const confMembers = (p, sex) => (isJuco(p) ? jucoMeets(p, sex).members : p.conf.startsWith('ind-') ? [...listOf(sex, p.div).filter((q) => q.conf === p.conf),
  ...listOf(sex, p.div).filter((q) => q.conf !== p.conf && q.dreg === p.dreg)].slice(0, 8).map((q) => q.id) : conferenceOf(p).members.flatMap((s) => {
  const q = BY_ID['c' + s];
  return q && hasTeam(q, sex) && (q.shut !== sex || !sex || q === p) ? [q.id] : [];
}));
/**
 * A regional field: the region's programs first, then its neighbors'. In Division II and III the
 * region is the division's own (`region` is then a division region: dreg), the neighbors those
 * nearby on the map; the NAIA has none, so its fields draw on the map.
 * @param {string} region
 * @param {Sex | null} [sex]
 * @param {Div} [div]
 * @param {Has} [has]
 */
export function regionPrefer(region, sex, div = 'D1', has = null) {
  const all = programsIn(sex, div, has);
  /** @param {string[]} rs */
  const ids = (rs) => all.filter((p) => rs.includes(p.region)).map((p) => p.id);
  if (div === 'D1') return { prefer: all.filter((p) => p.dreg === region).map((p) => p.id), near: all.filter((p) => p.dreg !== region && NEAR[region]?.includes(p.region)).map((p) => p.id) };
  const mine = all.filter((p) => p.dreg === region || p.region === region);
  const geo = [...new Set(mine.map((p) => p.region))];
  const prefer = mine.map((p) => p.id);
  return { prefer, near: ids(geo.flatMap((r) => [r, ...(NEAR[r] ?? [])])).filter((id) => !prefer.includes(id)) };
}

/** A meet with nobody in particular invited draws on this many of the division's strongest: a big invitational gets good teams. */
const INVITED = 66;
/** A region's smaller meets draw on its better half. */
const LOCAL = 18;
/** Only the first schools, as they were. @type {NonNullable<Has>} */
export const FIRST_ONLY = Object.assign((/** @type {string} */ id) => isFirst(id), { old: true });
/** @typedef {(((id: string) => boolean) & { old?: boolean }) | null} Has only these schools (null: all); old: a season under way when the rest of them came */
/**
 * The colleges in a career's season: all of them (null), or those the game had when it began. A team career begun with those
 * keeps to them, so that every member's phone makes the same race.
 * @param {{ season: number, col?: { season: number, str?: Record<string, number> } | null, mp?: object | null, old?: boolean }} c @returns {Has}
 */
export function seasonHas(c) {
  const cal = /** @type {{ cal?: { w?: number } } | null | undefined} */ (c.mp)?.cal, str = c.col?.season === c.season ? c.col.str : null;
  if (c.old || (cal && !cal.w)) return FIRST_ONLY;
  return str ? Object.assign((/** @type {string} */ id) => id in str, { old: true }) : null;
}
/**
 * How a division fills its cross country nationals, as in 2026: teams in the field; the first `auto` of each region (NAIA: each
 * conference with six teams, and a second from one with twelve), and the best of the rest at large; `per` runners a region
 * from teams that aren't through, and how many runners that makes in all. A field has at most some 290 runners in the game.
 * The junior colleges': any team may enter the NJCAA's, so nearly all of a division is there; California takes 16 teams from its south
 * and 8 from its north (`autos`); every team of the Northwest is at its final.
 * @type {Record<Div, { teams: number, auto: number, autos?: Partial<Record<string, number>>, by: 'dreg' | 'conf', per: number, indiv: number }>}
 */
export const NATIONALS = {
  D1: { teams: 32, auto: 2, by: 'dreg', per: 4, indiv: 38 },
  D2: { teams: 34, auto: 3, by: 'dreg', per: 2, indiv: 24 },
  D3: { teams: 32, auto: 1, by: 'dreg', per: 7, indiv: 70 },
  NAIA: { teams: 36, auto: 1, by: 'conf', per: 2, indiv: 40 },
  J1: { teams: 32, auto: 2, by: 'dreg', per: 7, indiv: 40 },
  J2: { teams: 38, auto: 2, by: 'dreg', per: 5, indiv: 24 },
  J3: { teams: 28, auto: 2, by: 'dreg', per: 7, indiv: 40 },
  CA: { teams: 24, auto: 8, autos: { South: 16, North: 8 }, by: 'dreg', per: 15, indiv: 30 },
  NW: { teams: 14, auto: 8, by: 'dreg', per: 7, indiv: 0 },
};
/** The first teams of a region (or conference) that go through by their place there. @param {Program} p @param {number} [size] how many teams there are (NAIA) */
export const autoFor = (p, size = 0) => { const N = NATIONALS[p.div]; return N.by === 'conf' ? Math.floor(Math.min(12, size) / 6) * N.auto : N.autos?.[p.dreg] ?? N.auto; };
/** The first teams home of a program's own region (or conference) at its last meet before nationals. @param {Program} p @param {{ place: number, teamId: string }[]} teams
 * in order @param {number} n how many go through @param {(id: string) => string | undefined} key a team's region */
export const firstHome = (p, teams, n, key) => (isJuco(p) ? teams.filter((t) => key(t.teamId) === p.dreg).slice(0, n)
  : teams.filter((t) => t.place <= n && key(t.teamId) === p[NATIONALS[p.div].by])).map((t) => t.teamId);
/** The divisions with every college in the game. @type {Set<Div>} */
export const ALL_HERE = new Set(PROGRAMS.slice(FIRST.length).map((p) => p.div));
/** The most teams at one meet in the game. */
export const MOST_TEAMS = 38;
/**
 * The teams through to a division's nationals.
 * @param {Div} div @param {string[]} order every team of the division, best first
 * @param {{ key: string, ids: string[] }} mine the region's (or conference's) race you saw: its own first teams
 * @returns {string[]}
 */
export function throughTo(div, order, mine) {
  const F = NATIONALS[div], out = new Set(mine.ids);
  const size = /** @type {Record<string, number>} */ ({}), got = /** @type {Record<string, number>} */ ({});
  const at = (/** @type {string} */ id) => BY_ID[id]?.[F.by] ?? '';
  for (const id of order) size[at(id)] = (size[at(id)] ?? 0) + 1;
  for (const id of order) {
    const k = at(id), n = F.by === 'conf' ? Math.floor(Math.min(12, size[k]) / 6) * F.auto : F.autos?.[k] ?? F.auto;
    if (k === mine.key || (got[k] ?? 0) >= n) continue;
    got[k] = (got[k] ?? 0) + 1; out.add(id);
  }
  for (const id of order) { if (out.size >= F.teams) break; out.add(id); }
  return [...out];
}
/** The conference's teams of this sex in a season. @param {Program} p @param {Sex | null} [sex] @param {Has} [has] */
export function confIn(p, sex, has = null) {
  if (!has?.old) return has ? confMembers(p, sex).filter(has) : confMembers(p, sex);
  const conf = asIn(p, has).conf;
  return OLD.filter((q) => q.conf === conf && hasTeam(q, sex) && has(q.id)).map((q) => q.id);
}
/**
 * What a college field draws on, for makeField: the division's teams, and how many of the strongest a meet of its kind gets.
 * @param {Sex | null} sex @param {Div} div @param {Has} [has] @param {number | null} [among]
 * @returns {{ div: Div, cols: import('./career.js').Team[], among?: number }}
 */
export const drawOn = (sex, div, has = null, among = INVITED) => ({ div, cols: fieldTeams(sex, div, has), ...(among && !has ? { among } : {}) });
/** The same for a region's meet: its own teams first (regionPrefer). @param {string} region @param {Sex} sex @param {Div} div @param {Has} [has] @param {boolean} [all] the regional itself: every team there is */
export function drawRegion(region, sex, div, has = null, all = false) {
  const { prefer, near } = regionPrefer(region, sex, div, has), of = has ? prefer.filter(has) : prefer;
  return { ...drawOn(sex, div, has, all || of.length < LOCAL ? null : LOCAL), prefer: of, near: has ? near.filter(has) : near };
}
/**
 * A division's teams of one sex as a field draws on them (fields.js FieldOpts.cols), the first schools first.
 * @param {Sex | null} sex @param {Div | null} [div] @param {Has} [has]
 * @returns {import('./career.js').Team[]}
 */
export const fieldTeams = (sex, div = 'D1', has = null) => programsIn(sex, div, has).filter((p) => !has || has(p.id)).map((p) => (
  { id: p.id, name: p.name, short: p.short, colors: [...p.colors], prestige: prestigeOf(p, sex), region: p.region, conf: p.conf }));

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
  const col = /** @type {{ str?: object, sch?: object } | null | undefined} */ (c.col); // an older save's may have no strengths
  if (col && (col.str ? Object.keys(col.str).some((id) => !BY_ID[id]) : !col.sch)) { c.col = null; changed = true; }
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
/** How a school pays a runner, in words: its division's way, but for the Ivy League's need-based aid. @param {Program} p */
export const aidOf = (p) => (p.conf === 'ivy' ? 'No athletic scholarships: need-based aid' : DIVISIONS[divOf(p)].aid);
/** @type {Record<string, string | undefined>} */
const SCHOL = { full: 'Full scholarship', partial: 'Partial scholarship', none: 'No scholarship',
  need: 'Need-based aid' };
/** @param {string | null | undefined} k */
export const scholLabel = (k) => SCHOL[k ?? 'none'] ?? 'No scholarship';
/**
 * What a program can actually offer: Ivy League schools give no athletic scholarships, nor do some junior colleges.
 * @param {Program | null} p
 * @param {Schol} k
 * @returns {Schol}
 */
export const scholFor = (p, k) => {
  if (p?.conf === 'ivy' || p?.div === 'D3') return 'need';
  if (p?.div === 'J3' || p?.div === 'CA') return 'none';
  return k === 'full' && (p?.div === 'J2' || p?.div === 'NW') ? 'partial' : k;
};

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
  const base = programLevel(p, sex), book = new NameBook(), years = yearsAt(p);
  // seniors are a few points better than freshmen: everyone grows about that much a year
  return Array.from({ length: n }, (_, i) => {
    const yr = (i % years) + 1;
    return collegian(rng, { p, sex, level: base - i * 0.6 + (yr - (years + 1) / 2) * 2.2 + rng.normal(0, 2.4), yr, book });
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
    { p, sex, level: programLevel(p, sex) - (isJuco(p) ? 1.6 : 3.6) + rng.normal(0, 2.6), yr: 1, book }));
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

/** @type {{ k: string, str: Record<string, number> }[]} the last few worked out: a page asks for the same ones again and again */
const STRS = [];
/**
 * Season strength for every program, fixed for the season so results line up with the poll.
 * The men's and women's polls are separate; with no sex, each program is ranked on its best team.
 * (Kept and handed out again: don't change it.)
 * @param {number} seed
 * @param {number} season
 * @param {Sex | null} [sex]
 * @param {Partial<Record<string, SchoolAdj>> | null} [adj] the save's changes to schools
 * @returns {Record<string, number>}
 */
export function seasonStrengths(seed, season, sex, adj = null) {
  const k = `${seed}:${season}:${sex}:${JSON.stringify(prestigeMoves(adj))}`, had = STRS.find((x) => x.k === k);
  if (had) return had.str;
  const rng = new RNG((seed + season * 313 + (sex === 'F' ? 7919 : 0)) >>> 0), at = `${seed}:${season}:${sex}:`;
  // every division; a school's prestige as it is in the save. The first schools draw one after another, as they always
  // did (Division I first); each of the rest has its own draw, so another school in the list never moves it.
  const str = Object.fromEntries(PROGRAMS.filter((p) => hasTeam(p, sex)).map((p) => [p.id, (prestigeOf(adjusted(p, adj, sex ?? null), sex) - 75) * 0.25
    + (isFirst(p.id) ? rng.normal(0, 1) : clamp(new RNG(hashStr(at + p.id)).normal(0, 1), -3, 3))]));
  STRS.unshift({ k, str }); STRS.length = Math.min(STRS.length, 4);
  return str;
}
/** Only the prestige of what has happened to schools in a save: all a season's strengths need. @param {Partial<Record<string, SchoolAdj>> | null | undefined} adj
 * @returns {Record<string, { p: number }>} */
export const prestigeMoves = (adj) => Object.fromEntries(Object.entries(adj ?? {}).flatMap(([id, a]) => (a?.p ? [[id, { p: a.p }]] : [])));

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
