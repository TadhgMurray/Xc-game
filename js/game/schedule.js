import { courseById } from '../data/courses.js';
import { CONFERENCES, NATIONALS, MOST_TEAMS, ALL_HERE, asIn, programById, programsFor, confIn, confAt, confMeetName, hasRegional, autoFor, isJuco, HALF, DIVISIONS } from './programs.js';
import { CONF_SIZE, SECT_SIZE, ADVANCE, NATS_TEAMS, perState, stateAdvance, STATES } from './hsLeague.js';
import { hsRegion } from './regions.js';
import { homeCourses, xcPath } from './homeState.js';
import { lateFall, nikeRegional } from './hsFall.js';

// Season calendars for each level. Meets reference real venues; meet names are generic.

/**
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').SchedEntry} SchedEntry
 * @typedef {import('./career.js').Program} Program
 */
/** @param {number} week @returns {SchedEntry} */
const T = (week) => ({ week, type: 'train' });
/** @param {number} week @param {Meet} meet @returns {SchedEntry} */
const M = (week, meet) => ({ week, type: 'meet', meet });
/** @template X @param {X[]} list @param {number} season the entry for a season, in turn */
const turn = (list, season) => list[(((season | 0) % list.length) + list.length) % list.length];

/**
 * @typedef {{label:string, courses:string[], invite:string, big:string, conf:string, state:string,
 *   regional:string}} Region
 */
// The eight Nike Cross Regionals regions (regions.js), each on the game's courses nearest its own:
// California on its own courses, ending at Woodward Park (the CIF state meet); the Southwest on the
// Southern California courses its teams travel to (the game has no Arizona or Colorado course); the
// Heartland at Madison, the Twin Cities, Lawrence and the Dannehl course in Kenosha; the Midwest's opener at Michigan
// International Speedway, its state meet at Obetz and its regional at LaVern Gibson; the South on the Texas, Oklahoma and Arkansas courses; the
// Southeast's state meet at the Kentucky Horse Park, as Kentucky's is, and its regional at McAlpine;
// the Northeast's regional at Bowdoin Park, as Nike Cross Northeast's is.
/** @type {Record<string, Region>} */
export const REGIONS = {
  Northeast: {
    label: 'Northeast', courses: ['vcp', 'franklin', 'holmdel', 'belmont', 'hershey', 'bowdoin'],
    invite: 'belmont', big: 'vcp', conf: 'holmdel', state: 'hershey', regional: 'bowdoin',
  },
  California: {
    label: 'California', courses: ['mtsac', 'balboa', 'crystal', 'woodward'],
    invite: 'balboa', big: 'mtsac', conf: 'crystal', state: 'woodward', regional: 'mtsac',
  },
  Southwest: {
    label: 'Southwest', courses: ['balboa', 'mtsac'],
    invite: 'balboa', big: 'mtsac', conf: 'balboa', state: 'mtsac', regional: 'toka',
  },
  Northwest: {
    label: 'Northwest', courses: ['glendoveer'],
    invite: 'glendoveer', big: 'mtsac', conf: 'glendoveer', state: 'glendoveer', regional: 'spokane',
  },
  Heartland: {
    label: 'Heartland', courses: ['zimmer', 'rimrock', 'dannehl', 'griak'],
    invite: 'rimrock', big: 'griak', conf: 'rimrock', state: 'zimmer', regional: 'yankton',
  },
  Midwest: {
    label: 'Midwest', courses: ['lavern', 'ganscreek', 'detweiller', 'obetz', 'mis'],
    invite: 'mis', big: 'lavern', conf: 'detweiller', state: 'obetz', regional: 'lavern',
  },
  South: {
    label: 'South', courses: ['watts', 'osu', 'agripark'],
    invite: 'agripark', big: 'watts', conf: 'osu', state: 'watts', regional: 'watts',
  },
  Southeast: {
    label: 'Southeast', courses: ['mcalpine', 'tomsawyer', 'khp', 'panorama', 'apalachee'],
    invite: 'panorama', big: 'tomsawyer', conf: 'apalachee', state: 'khp', regional: 'wakemed',
  },
};
/** The region's courses, an old 'West' as California. @param {string} region @returns {Region} */
export const regionOf = (region) => REGIONS[hsRegion(region) ?? 'Northeast'] ?? REGIONS.Northeast;
/** A high school region for the weeks after State (hsFall.js). @param {string} region */
export const sites = (region) => { const r = hsRegion(region) ?? 'Northeast', R = regionOf(r); return { region: r, label: R.label, course: R.regional }; };
// where a college team's conference and regional meets are, by NCAA region (team manager; its opener is on its own course)
/** @type {Partial<Record<string, string>>} */
const COLLEGE_HOME = {
  Northeast: 'vcp', 'Mid-Atlantic': 'holmdel', Southeast: 'khp', South: 'apalachee', 'Great Lakes': 'lavern',
  Midwest: 'zimmer', 'South Central': 'osu', Mountain: 'mtsac', West: 'glendoveer',
};
// the NCAA championships move between the championship courses: mostly Terre Haute, with
// seasons at Tallahassee (2021), Stillwater (2020, 2022), Charlottesville (2023), Columbia (2025)
// and Louisville (2012); pre-nationals run on the same course
const NCAA_SITES = ['apalachee', 'lavern', 'lavern', 'osu', 'ganscreek', 'panorama', 'tomsawyer']; // by season, mod 7
/** @param {number} season */
export const ncaaCourse = (season) => turn(NCAA_SITES, season);
/** @type {Record<string, string>} */
const SITE_CITY = {
  lavern: 'Terre Haute', apalachee: 'Tallahassee', osu: 'Stillwater', ganscreek: 'Columbia',
  panorama: 'Charlottesville', tomsawyer: 'Louisville',
};
/** @type {Partial<Record<string, string>>} */
const BIG_NAME = {
  vcp: 'Van Cortlandt Invitational', mtsac: 'Mt. SAC Invitational', lavern: 'Terre Haute Invitational',
  franklin: 'Franklin Park Classic', tomsawyer: 'Louisville Classic', zimmer: 'Madison Invitational',
  watts: 'Brazos Valley Invitational',
  griak: 'Twin Cities Invitational',
};
const WORLDS = ['belgrade', 'bathurst', 'moesgaard', 'kololo', 'fukuoka', 'bydgoszcz'];

/**
 * @typedef {{teamMode?:boolean, conf?:{short:string, meet?:string}|null, confTeams?:number,
 *   regionTeams?:number, solo?:boolean, div?:import('./programs.js').Div, dreg?:string, after?:boolean, own?:string, state?:string, school?:string,
 *   nats?:ReturnType<typeof natsField>|null}} SchedOpts   nats: the real way to a college's nationals (natsField); after: a regional
 *   comes between the conference meet and nationals
 */
/**
 * A junior college's season in its own words: every race over its association's distances, the region's meet by its number (California's:
 * its half of the state), and where a region's meet stands for the conference's, the region's title.
 * @param {import('./programs.js').Div} div @param {SchedEntry[]} list @returns {SchedEntry[]}
 */
function jucoSeason(div, list) {
  const D = DIVISIONS[div];
  if (!D.juco) return list;
  return list.map((e) => {
    if (e.type !== 'meet') return e;
    const { champDist, ...m } = e.meet, by = / (North|South|Region \d+) Regional$/.exec(m.name)?.[1];
    void champDist;
    return { ...e, meet: { ...m, dists: { ...D.dists }, ...(by ? { name: HALF[by] ? `${HALF[by]} Regional` : `${by} Championship` } : {}),
      ...(m.key === 'conf' && /^Region \d|California Regional$/.test(m.name) ? { champ: 'Regional' } : {}), ...(m.key === 'prenats' ? { name: `${D.champ.replace(/ Championships$/, '')} Preview` } : {}) } };
  });
}
// Division II, Division III and the NAIA hold their own championships. In the game each moves
// between three (the NAIA two) of the courses the game has, one a season.
const NJCAA_SITES = ['panorama', 'johnhunt', 'ames'];
/** @type {Record<string, string[]>} */
const SMALL_SITES = { D2: ['rimrock', 'apalachee', 'watts'], D3: ['tomsawyer', 'dannehl', 'westwindsor'],
  NAIA: ['glendoveer', 'apalachee'],
  // the NJCAA's moves too (Huntsville in 2026), all three divisions together; California's is in Fresno, the Northwest's by Spokane
  J1: NJCAA_SITES, J2: NJCAA_SITES, J3: NJCAA_SITES, CA: ['woodward'], NW: ['colfax'] };
/** The course of a division's championship this season. @param {string} div @param {number} season */
export const divCourse = (div, season) => (div === 'D1' || !SMALL_SITES[div] ? ncaaCourse(season) : turn(SMALL_SITES[div], season));
/**
 * @param {import('./career.js').Tier} tier @param {string} region @param {number} [season] @param {SchedOpts} [o]
 * @returns {SchedEntry[]}
 */
export function seasonSchedule(tier, region, season = 1, o = {}) {
  switch (tier) {
    case 'hs': return o.state ? hsStateSchedule(region, o.state, o.school ?? '', o.solo) : hsSchedule(region, o.teamMode ?? false, o.solo);
    case 'college': return collegeSchedule(region, season, o);
    case 'pro': return proSchedule(season);
  }
}

/** @param {string} region @param {boolean} teamMode @param {boolean} [solo] a runner's own career @returns {SchedEntry[]} */
function hsSchedule(region, teamMode, solo) {
  const R = regionOf(region);
  if (teamMode) return hsTeamSchedule(R, hsRegion(region) ?? 'Northeast');
  return [
    T(1),
    M(2, { key: 'dual', name: 'Season opener', course: R.invite, nTeams: 3, lvl: 0 }),
    T(3),
    M(4, { key: 'invite', name: `${courseById(R.invite)?.name} Invitational`, course: R.invite, nTeams: 12, lvl: 1 }),
    T(5),
    M(6, { key: 'big', name: BIG_NAME[R.big] ?? 'Invitational', course: R.big, nTeams: 22, lvl: 5, big: true }),
    T(7),
    M(8, { key: 'conf', name: 'Conference championship', course: R.conf, nTeams: 8, lvl: 0, champ: 'Conference' }),
    M(9, {
      key: 'state', name: 'State championship', course: R.state, nTeams: 22, lvl: 5, champ: 'State',
      qualify: { indiv: 30, teams: 4 },
    }),
    ...lateFall({ ...sites(region), solo }),
  ];
}

/**
 * A high school season in a real state: its own courses, and the rounds before its State meet as that state has them
 * (homeState.js). A state with two rounds after the league meet drops the first invitational.
 * @param {string} region @param {string} state @param {string} school the school's id @param {boolean} [solo] a runner's own career @returns {SchedEntry[]}
 */
function hsStateSchedule(region, state, school, solo) {
  const R = regionOf(region), C = homeCourses(state, school, R), { rounds, league } = xcPath(state, school);
  const first = league ? rounds[0] : null, rest = league ? rounds.slice(1) : rounds, n = rest.length;
  const big = { key: 'big', name: BIG_NAME[R.big] ?? 'Invitational', course: R.big, nTeams: 22, lvl: 5, big: true };
  const opener = { key: 'dual', name: 'Season opener', course: C.home, nTeams: 3, lvl: 0, st: state };
  const invite = { key: 'invite', name: `${courseById(C.home)?.name} Invitational`, course: C.home, nTeams: 12, lvl: 1, st: state };
  /** @type {SchedEntry[]} */
  const out = [T(1), M(2, opener), T(3), ...(n > 1 ? [M(4, big), T(5)] : [M(4, invite), T(5), M(6, big)])];
  if (!n) out.push(T(7));
  out.push(M(out.length + 1, { key: 'conf', name: first?.name ?? 'Conference championship', course: C.conf, nTeams: 8, lvl: 0, st: state,
    champ: first?.champ ?? 'Conference', ...(first ? { qualify: first.qualify } : {}) }));
  let needs = first ? 'conf' : undefined;
  rest.forEach((r, i) => {
    const key = `xq${i + 1}`;
    out.push(M(out.length + 1, { key, name: r.name, course: C.round, nTeams: Math.max(10, Math.min(16, Math.round((r.qualify.teams ?? 5) * 1.8))),
      lvl: i === n - 1 ? 2 : 1, st: state, champ: r.champ, qualify: r.qualify, ...(needs ? { needs } : {}) }));
    needs = key;
  });
  out.push(M(9, { key: 'state', name: 'State championship', course: C.state, nTeams: 22, lvl: 5, st: state, champ: 'State',
    qualify: { indiv: 30, teams: 4 }, ...(needs ? { needs } : {}) }));
  return [...out, ...lateFall({ ...sites(region), state, solo })];
}

/**
 * Coach mode's high-school season: the real post-season ladder. Conference, then the sectional
 * (top five teams and the next ten runners go to State), State (the top teams, two to eight by how
 * many states the region has, and ten runners to the regional), the regional (top two teams and five
 * runners to nationals, as at the Nike Cross Regionals, plus at-large teams from the national poll).
 * @param {Region} R @param {string} region @returns {SchedEntry[]}
 */
function hsTeamSchedule(R, region) {
  const nStates = (STATES[region] ?? STATES.Northeast).length, per = perState(region), adv = stateAdvance(region);
  return [
    T(1),
    M(2, { key: 'dual', name: 'Season opener', course: R.invite, nTeams: 3, lvl: 0 }),
    T(3),
    M(4, { key: 'invite', name: `${courseById(R.invite)?.name} Invitational`, course: R.invite, nTeams: 12, lvl: 1 }),
    T(5),
    M(6, { key: 'big', name: BIG_NAME[R.big] ?? 'Invitational', course: R.big, nTeams: 24, lvl: 5, big: true }),
    M(7, { key: 'conf', name: 'Conference championship', course: R.conf, nTeams: CONF_SIZE, lvl: 0, champ: 'Conference' }),
    M(8, {
      key: 'sectional', name: 'Sectional', course: R.conf, nTeams: SECT_SIZE, lvl: 1, champ: 'Sectional',
      qualify: { teams: ADVANCE.sectional, indiv: 10 },
    }),
    M(9, {
      key: 'state', name: 'State championship', course: R.state, nTeams: ADVANCE.sectional * Math.ceil(per / SECT_SIZE),
      lvl: 5, champ: 'State', needs: 'sectional', qualify: { teams: adv, indiv: 10 },
    }),
    M(10, {
      key: 'regional', name: nikeRegional(R.label), course: R.regional, nTeams: adv * nStates, lvl: 9,
      champ: 'Regional', needs: 'state', qualify: { teams: ADVANCE.regional, indiv: 5, atLarge: 10 },
    }),
    T(11),
    M(12, {
      key: 'nationals', name: 'Nike Cross Nationals', course: 'glendoveer', nTeams: NATS_TEAMS, lvl: 15,
      champ: 'National', needs: 'regional',
    }),
  ];
}

/** A big invitational in another part of the country, for a high school runner who flies there alone. @param {string} region @param {number} season @returns {Meet} */
export function farMeet(region, season) {
  const own = regionOf(region).big, [r, R] = turn(Object.entries(REGIONS).filter(([, x]) => x.big !== own && !!BIG_NAME[x.big]), season);
  return { key: 'invite', name: BIG_NAME[R.big] ?? 'Invitational', course: R.big, region: r, nTeams: 22, lvl: 5, big: true, guest: true };
}

/** a college's season opens at 8K for men and 6K for women, whatever its home course's own race is (a longer one's last part) */
const OPENER = { M: 8000, F: 6000 };
/** @param {string} region @param {number} season @param {SchedOpts} o @returns {SchedEntry[]} */
function collegeSchedule(region, season, { conf = null, confTeams = 10, regionTeams = 24, teamMode = false, div = 'D1', dreg, own, after, nats = null }) {
  const home = COLLEGE_HOME[region] ?? 'franklin';
  if (div !== 'D1') return smallTeamSchedule(region, season, { conf, confTeams, regionTeams, div, dreg, own, after, nats });
  return [
    T(1),
    M(2, { key: 'dual', name: 'Season opener', course: own ?? home, dists: OPENER, nTeams: 4, lvl: 0 }),
    T(3),
    M(4, { key: 'invite', name: 'Zimmer Invitational', course: 'zimmer', nTeams: 22, lvl: 4, big: true }),
    T(5),
    M(6, { key: 'prenats', name: 'Pre-Nationals', course: ncaaCourse(season), nTeams: 24, lvl: 5, big: true }),
    T(7),
    M(8, {
      key: 'conf', name: conf ? confMeetName(conf) : 'Conference championship', course: home, nTeams: confTeams,
      lvl: 2, champ: 'Conference',
    }),
    T(9),
    M(10, {
      key: 'regional', name: `${(nats && dreg) || region} Regional`, course: home, nTeams: nats?.region ?? Math.min(24, regionTeams), lvl: 4,
      champ: 'Regional', qualify: nats ? nats.qualify : teamMode ? { indiv: 4, teams: 2, atLarge: 22 } : { indiv: 25, teams: 2 },
    }),
    T(11),
    // the deepest field of the year: about 28:40 and 19:30, as the real meet; 31 teams, as the
    // real one (18 automatic bids and 13 at-large)
    M(12, {
      key: 'nationals', name: 'NCAA Championships', course: ncaaCourse(season), nTeams: nats?.teams ?? (teamMode ? 31 : 24), lvl: 10, champ: 'NCAA',
      needs: 'regional', champDist: true,
    }),
  ];
}

/**
 * Coach mode's season at a Division II, III or NAIA school: an opener, two invitationals, the
 * conference meet, the division's regional (not in the NAIA, where the conference meet and the
 * national poll decide who goes) and its national championship.
 * @param {string} region @param {number} season @param {SchedOpts & { div: import('./programs.js').Div }} o
 * @returns {SchedEntry[]}
 */
function smallTeamSchedule(region, season, { conf = null, confTeams = 10, regionTeams = 16, div, dreg, own, after = DIVISIONS[div].regionals, nats = null }) {
  const D = DIVISIONS[div], home = COLLEGE_HOME[region] ?? 'franklin', site = divCourse(div, season);
  const early = Object.hasOwn(EARLY, region) ? EARLY[region] : EARLY.Northeast;
  return jucoSeason(div, [
    T(1),
    M(2, { key: 'dual', name: 'Season opener', course: own ?? home, dists: OPENER, nTeams: 4, lvl: -2 }),
    T(3),
    M(4, { key: 'invite', name: early.name, course: early.course, nTeams: 16, lvl: -1 }),
    T(5),
    M(6, { key: 'prenats', name: `${D.short} Pre-Nationals`, course: site, nTeams: 20, lvl: 0, big: true }),
    T(7),
    M(8, {
      key: 'conf', name: conf ? confMeetName(conf) : 'Conference championship', course: home, nTeams: confTeams,
      lvl: 0, champ: 'Conference', ...(after ? {} : { qualify: nats?.qualify ?? { teams: 1, indiv: 5, atLarge: 20 } }),
    }),
    T(9),
    ...(after ? [M(10, {
      key: 'regional', name: `${D.label} ${dreg || region} Regional`, course: home, nTeams: nats?.region ?? Math.min(20, regionTeams), lvl: 1,
      champ: 'Regional', qualify: nats?.qualify ?? { indiv: 7, teams: 3, atLarge: 18 },
    })] : [T(10)]),
    T(11),
    M(12, {
      key: 'nationals', name: D.champ, course: site, nTeams: nats?.teams ?? 24, lvl: 3, champ: D.label, needs: after ? 'regional' : 'conf',
      champDist: div === 'D2',
    }),
  ]);
}

/** The two tour weekends: the race of this season, and the one that is smaller this season. @param {number} season @returns {[[Meet, Meet], [Meet, Meet]]} */
function proTour(season) {
  const s = season | 0;
  /** @type {Meet} */
  const spain = s % 4 === 3 ? { key: 'atapuerca', name: 'Cross de Atapuerca', course: 'atapuerca', nTeams: 9, lvl: 0 }
    : { key: 'italica', name: 'Cross de Itálica', course: 'italica', nTeams: 9, lvl: 0 };
  /** @type {Meet} */
  const cinque = { key: 'cinque', name: 'Cinque Mulini', course: 'cinque', nTeams: 9, lvl: 0 };
  /** @type {Meet} */
  const elgoibar = { key: 'elgoibar', name: 'Cross de Elgoibar', course: 'elgoibar', nTeams: 9, lvl: 1 };
  /** @type {Meet} */
  const edinburgh = { key: 'edinburgh', name: 'Great Edinburgh XC', course: 'holyrood', nTeams: 9, lvl: 1 };
  return s % 2 !== 0 ? [[spain, cinque], [elgoibar, edinburgh]] : [[cinque, spain], [edinburgh, elgoibar]];
}
/** What a pro can do with weeks 2 and 4: the strong race, a smaller one, or stay home (proLife.js).
 * @param {number} season @returns {Record<string, { strong: SchedEntry, weak: SchedEntry, home: SchedEntry }>} */
export function proChoices(season) {
  const [a, b] = proTour(season), strong = (/** @type {number} */ w, /** @type {Meet} */ m) => M(w, { ...m, purse: 'strong' });
  const weak = (/** @type {number} */ w, /** @type {Meet} */ m, /** @type {Meet} */ big) => M(w, { ...m, lvl: WEAK, purse: 'weak', rather: big.key });
  return {
    2: { strong: strong(2, a[0]), weak: weak(2, a[1], a[0]),
      home: M(2, { key: 'clubs', name: 'Club nationals', course: 'apalachee', nTeams: 9, lvl: -4, clubs: true, purse: 'home', rather: a[0].key }) },
    4: { strong: strong(4, b[0]), weak: weak(4, b[1], b[0]), home: T(4) },
  };
}
const WEAK = -4;

// the tour meets alternate by season: Itálica (every other time Atapuerca) and Elgoibar (World
// Athletics tour) in odd seasons, Cinque Mulini and Edinburgh in even ones; the Europeans every third, at
// Abbotstown and La Mandria in turn
// The Europeans are for Europe's countries, so an American runs as a guest, on no team. The English National is for clubs:
// yours, and England's. (`lvl`: it was countries before, Kenya and Ethiopia among them; it and `wide`, how far apart
// the runners are, are set so a pro finishes about as high as then, strong or weak.)
/** @type {Record<'euro' | 'parliament', Pick<Meet, 'nTeams' | 'lvl' | 'from' | 'clubs' | 'guest' | 'wide'>>} */
const FROM = { euro: { nTeams: 10, lvl: 5.3, wide: 1.4, from: 'europe', guest: true }, parliament: { nTeams: 9, lvl: 3.2, wide: 1.8, from: 'england', clubs: true } };
/** A season under way in a save from before that. @param {SchedEntry[]} sched */
export function fixFields(sched) {
  for (const e of sched) if (e?.type === 'meet' && (e.meet?.key === 'euro' || e.meet?.key === 'parliament')) Object.assign(e.meet, FROM[e.meet.key]);
}
/** @param {number} season @returns {SchedEntry[]} */
function proSchedule(season) {
  const euroCourse = Math.floor((season | 0) / 3) % 2 ? 'mandria' : 'abbotstown';
  /** @type {Meet} */
  const euro = { key: 'euro', name: 'European Cross Country', course: euroCourse, ...FROM.euro };
  /** @type {Meet} */
  const parliament = { key: 'parliament', name: 'Parliament Hill National', course: 'parliament', ...FROM.parliament };
  const [first, second] = proTour(season);
  return [
    T(1),
    M(2, first[0]),
    T(3),
    M(4, second[0]),
    T(5),
    M(6, {
      key: 'trials', name: 'National trials', course: 'franklin', nTeams: 4, lvl: -2, clubs: true, champ: 'National',
      qualify: { indiv: 6 },
    }),
    T(7),
    M(8, (season | 0) % 3 === 2 ? euro : parliament),
    T(9),
    M(10, {
      key: 'worlds', name: 'World Championships', course: turn(WORLDS, season), nTeams: 14, lvl: 3, champ: 'World',
      needs: 'trials',
    }),
  ];
}

// --- career college seasons ----------------------------------------------------
// A college runner's calendar: a home opener, a regional invitational, the two big
// midseason meets (Madison and the pre-nationals on that year's NCAA course), then conference,
// regionals and the national championship. Meet names are invented.
// keyed by NCAA region
/** @type {Record<string, {course:string, name:string}>} */
const EARLY = {
  Northeast: { course: 'vcp', name: 'Bronx Collegiate Invitational' },
  'Mid-Atlantic': { course: 'lehigh', name: 'Paul Short Run' },
  Southeast: { course: 'mcalpine', name: 'Queen City Invitational' },
  South: { course: 'apalachee', name: 'Panhandle Invitational' },
  'Great Lakes': { course: 'lavern', name: 'Wabash Valley Opener' },
  Midwest: { course: 'zimmer', name: 'Prairie Collegiate Open' },
  'South Central': { course: 'osu', name: 'Red River Invitational' },
  Mountain: { course: 'mtsac', name: 'High Country Challenge' },
  West: { course: 'glendoveer', name: 'Rose City Invitational' },
};
export const DRIFT = 0.15; // field level gained per week of a college season
/** @type {Partial<Record<string, string>>} */
const REGIONAL_COURSE = {
  Northeast: 'franklin', 'Mid-Atlantic': 'westwindsor', Southeast: 'khp', South: 'apalachee', 'Great Lakes': 'lavern',
  Midwest: 'rimrock', 'South Central': 'watts', Mountain: 'mtsac', West: 'glendoveer',
};

/**
 * The real way to nationals from this program's regional (NAIA: its conference meet), and how big both are: null for a season
 * without all of the division's colleges in it.
 * @param {Program} prog @param {import('./career.js').Sex | null} sex @param {import('./programs.js').Has} [has]
 */
export function natsField(prog, sex, has = null) {
  if (has?.old || !ALL_HERE.has(prog.div)) return null;
  const N = NATIONALS[prog.div], all = programsFor(sex, prog.div), mine = all.filter((p) => p[N.by] === prog[N.by]).length;
  const teams = autoFor(prog, mine);
  return { teams: Math.min(N.teams, all.length), region: Math.min(MOST_TEAMS, mine), solo: { n: Math.min(N.indiv, all.length), up: 0, sd: 1.6 },
    qualify: { teams, indiv: N.per, atLarge: Math.max(0, N.teams - teams), field: N.teams } };
}

/**
 * @param {Program} prog @param {number} season @param {import('./career.js').Sex|null} [sex] @param {import('./programs.js').Has} [has]
 * @returns {SchedEntry[]}
 */
export function collegeCareerSchedule(prog, season, sex = null, has = null) {
  prog = asIn(prog, has);
  if ((prog.div ?? 'D1') !== 'D1') return smallCareerSchedule(prog, season, sex, has);
  const conf = CONFERENCES[prog.conf];
  // the conference's teams of your sex (West Virginia, Utah and Oregon State have no men's team)
  const members = confIn(prog, sex, has).map((id) => /** @type {Program} */ (programById(id)));
  const host = /** @type {Program} */ (members[season % members.length]);
  const early = Object.hasOwn(EARLY, prog.region) ? EARLY[prog.region] : EARLY.Northeast;
  const ncaa = ncaaCourse(season), region = prog.region, dreg = has?.old ? region : prog.dreg, F = natsField(prog, sex, has);
  // teams get fitter through the fall, as yours does: fields are a little stronger every week
  /** @param {number} week @param {number} x */
  const L = (week, x) => +(x + (week - 1) * DRIFT).toFixed(2);
  return [
    T(1),
    M(2, {
      key: 'opener', name: `${prog.name} Opener`, course: prog.home, dists: OPENER, nTeams: 5, lvl: L(2, -1), open: true,
      pool: 'region', region,
    }),
    T(3),
    M(4, {
      key: 'early', name: early.name, course: early.course, nTeams: 14, lvl: L(4, 0), open: true,
      pool: 'region', region,
    }),
    T(5),
    M(6, { key: 'invite', name: 'Four Lakes Invitational', course: 'zimmer', nTeams: 22, lvl: L(6, 2), big: true }),
    T(7),
    M(8, {
      key: 'prenats', name: `${SITE_CITY[ncaa]} Pre-Nationals`, course: ncaa, nTeams: 20, lvl: L(8, 2), big: true,
    }),
    T(9),
    M(10, {
      key: 'conf', name: confMeetName(conf), course: host.home, nTeams: members.length, lvl: L(10, 0.5),
      champ: 'Conference', pool: 'conf', host: host.name,
    }),
    T(11),
    M(12, {
      key: 'regional', name: `${dreg} Regional`, course: REGIONAL_COURSE[dreg] ?? 'franklin', nTeams: F?.region ?? 14,
      lvl: L(12, 1), champ: 'Regional', pool: 'region', region: dreg, champDist: true,
      qualify: F?.qualify ?? { indiv: 4, teams: 2, atLarge: 10 },
    }),
    T(13),
    M(14, {
      key: 'nationals', name: 'NCAA Championships', course: ncaa, nTeams: F?.teams ?? 16, lvl: L(14, 2), champ: 'NCAA',
      needs: 'regional', champDist: true, pool: 'best', ...(F ? { solo: F.solo } : {}),
    }),
  ];
}

// --- the calendar ------------------------------------------------------------------
// When a cross country season's weeks fall, as days of the year: its first week and its last
// meet (high school: late August to the first weekend of December; college: to the NCAA
// championships before Thanksgiving; pros: the winter, from Christmas to the World Championships
// in March). The weeks between are spread evenly.
/** @type {Record<string, [number, number]>} */
const XC_DAYS = { hs: [240, 340], college: [240, 326], pro: [-11, 81] };
/**
 * The month a cross country meet falls in (1 = January, fractions within the month), from its
 * week in the season's calendar; null when the meet isn't on it.
 * @param {string} tier @param {{ week: number, type: string, meet?: { key: string } }[]} sched
 * @param {{ key: string } | null | undefined} meet
 */
export function meetMonth(tier, sched, meet) {
  const e = meet ? sched.find((x) => x.meet === meet) ?? sched.find((x) => x.meet?.key === meet.key) : null;
  return e ? weekMonth(tier, sched, e.week) : null;
}
/** The month a week of the season falls in, the same way. @param {string} tier @param {{ week: number, type: string }[]} sched @param {number} week */
export function weekMonth(tier, sched, week) {
  const days = XC_DAYS[tier];
  if (!days) return null;
  const last = Math.max(...sched.flatMap((x) => (x.type === 'meet' && x.week > 0 && (tier !== 'hs' || x.week < 13) ? [x.week] : [])), 2); // (a high schooler's 13th week is past it)
  const doy = days[0] + ((days[1] - days[0]) * (Math.max(1, week) - 1)) / (last - 1);
  return 1 + ((((doy % 365) + 365) % 365) / 30.44);
}

/**
 * A Division II, III or NAIA runner's season: a home opener, the region's early invitational, a
 * conference preview at home, the division's pre-nationals, the conference meet, the division's
 * regional (the NAIA has none: its conference meet qualifies, with at-large teams from the national
 * poll) and its national championship. Fields come from the division (careerMeet.js fieldOpts).
 * @param {Program} prog @param {number} season @param {import('./career.js').Sex|null} [sex] @param {import('./programs.js').Has} [has]
 * @returns {SchedEntry[]}
 */
function smallCareerSchedule(prog, season, sex = null, has = null) {
  const conf = isJuco(prog) ? confAt(prog, sex) : CONFERENCES[prog.conf], D = DIVISIONS[prog.div], after = hasRegional(prog, sex);
  const members = confIn(prog, sex, has).map((id) => /** @type {Program} */ (programById(id)));
  const host = /** @type {Program} */ (members[season % members.length] ?? prog);
  const early = Object.hasOwn(EARLY, prog.region) ? EARLY[prog.region] : EARLY.Northeast;
  const site = divCourse(prog.div, season), region = prog.dreg || prog.region, F = natsField(prog, sex, has);
  /** @param {number} week @param {number} x */
  const L = (week, x) => +(x + (week - 1) * DRIFT).toFixed(2);
  return jucoSeason(prog.div, [
    T(1),
    M(2, { key: 'opener', name: `${prog.name} Opener`, course: prog.home, dists: OPENER, nTeams: 5, lvl: L(2, -1), open: true,
      pool: 'region', region }),
    T(3),
    M(4, { key: 'early', name: early.name, course: early.course, nTeams: 14, lvl: L(4, 0), open: true, pool: 'region',
      region }),
    T(5),
    M(6, { key: 'invite', name: `${conf.short} Preview`, course: host.home, nTeams: Math.max(6, members.length + 4),
      lvl: L(6, 0), open: true, pool: 'region', region }),
    T(7),
    M(8, { key: 'prenats', name: `${D.short} Pre-Nationals`, course: site, nTeams: 18, lvl: L(8, 0.5), big: true,
      pool: 'best' }),
    T(9),
    M(10, {
      key: 'conf', name: confMeetName(conf), course: host.home, nTeams: members.length, lvl: L(10, 0.5),
      champ: 'Conference', pool: 'conf', host: host.name,
      ...(after ? {} : { qualify: F?.qualify ?? { indiv: 5, teams: 1, atLarge: 20 } }),
    }),
    T(11),
    ...(after ? [M(12, {
      key: 'regional', name: `${D.label} ${region} Regional`, course: REGIONAL_COURSE[prog.region] ?? 'franklin',
      nTeams: F?.region ?? 12, lvl: L(12, 1), champ: 'Regional', pool: 'region', region, champDist: prog.div === 'D2',
      qualify: F?.qualify ?? { indiv: 7, teams: 3, atLarge: 18 },
    })] : [T(12)]),
    T(13),
    M(14, {
      key: 'nationals', name: D.champ, course: site, nTeams: F?.teams ?? 16, lvl: L(14, 2), champ: D.label,
      needs: after ? 'regional' : 'conf', champDist: prog.div === 'D2', pool: 'best', ...(F ? { solo: F.solo } : {}),
    }),
  ]);
}

/** @type {[RegExp, string][]} */
const SHORT = [[/^Season opener$/, 'the opener'], [/^(Conference|League) (indoor )?championship$/, 'the conference'], [/^State (indoor )?championship$/, 'State'], [/^National championship$|^Nike Cross Nationals$/, 'Nationals'],
  [/^Brooks XC \w+ Championships$/, 'the Brooks regional'], [/^Brooks XC Championships$/, 'the Brooks final'],
  [/^NCAA .*First Round$|^First Round$/, 'the First Round'], [/regional$/i, 'the regional'], [/^NCAA /, 'NCAAs'], [/^(NJCAA|NAIA) .*Championships$/, 'Nationals'], [/^CCCAA (State|Outdoor) Championships$/, 'the state meet'],
  [/^NWAC (Outdoor )?Championships$/, 'the NWAC final'], [/^Region \d+ Championship$/, 'the regional'], [/^National trials$/, 'the trials'], [/^US (Indoor )?Championships$/, 'the US champs'], [/^Sectional$/, 'the sectional'], [/^World Championships$/, 'Worlds'], [/ Championships?$/, 'the conference'], [/ (Indoor )?(Invitational|Classic|Challenge)$/i, '']];
/** a meet's short name: "Van Cortlandt", "State" @param {string} name @param {number} [max] the longest a button has room for */
export function shortMeet(name, max = 99) {
  const by = SHORT.find(([re]) => re.test(name)), t = by ? by[1] || name.replace(by[0], '') : name;
  return t.length > max ? 'the next race' : t;
}

/** The meet a result is from: its JV race is that meet too (varsity.js). @param {{ key: string }} h */
export const meetKey = (h) => h.key.replace(/-jv$/, '');
