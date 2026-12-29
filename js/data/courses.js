// The courses. Each profile is a stylized approximation of the real venue:
// named sections, elevation keypoints (meters) and surface, laid out over one lap.
// Races longer than a lap run extra laps; shorter ones start part-way around so
// every race finishes in the same chute.

import { INDOOR_TRACKS } from './indoor.js';
import { EVENTS, RELAY_NAMES } from './events.js';
import { ovalMapPts } from './oval.js';
import { XC_COURSES } from './xcCourses.js';
import { XC_COURSES_2 } from './xcCourses2.js';

/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('../sim/types.js').Terrain} Terrain */
/** @typedef {import('../sim/types.js').Section} Section */
/** @typedef {import('../sim/types.js').Division} Division */
/** @typedef {import('../sim/types.js').DivKey} DivKey */

/** @type {Record<Terrain, { label: string, cost: number, mudBase: number, track?: boolean }>} */
export const TERRAIN = {
  grass: { label: 'Grass', cost: 1.0, mudBase: 0.35 },
  dirt: { label: 'Dirt trail', cost: 0.99, mudBase: 0.5 },
  woods: { label: 'Wooded trail', cost: 1.01, mudBase: 0.55 },
  mud: { label: 'Mud', cost: 1.0, mudBase: 1.0 },
  paved: { label: 'Paved', cost: 0.97, mudBase: 0.0 },
  gravel: { label: 'Gravel', cost: 1.0, mudBase: 0.1 },
  sand: { label: 'Sand', cost: 1.1, mudBase: 0.0 },
  track: { label: 'Track', cost: 1.05, mudBase: 0.0, track: true }, // calibrated to real winning times (see docs/times.md)
};

/** @type {Course[]} */
export const COURSES = [...XC_COURSES, ...XC_COURSES_2];

// ---- tracks ---------------------------------------------------------------
// A standard 400 m outdoor track: two 84.39 m straights and two bends of 36.5 m radius
// (lane 1 measured 0.3 m out), eight 1.22 m lanes. Runners go counterclockwise. Lap
// position 0 is the finish line, at the end of the home straight, so a 1600 or 10,000
// starts on the line, a 1500 starts 100 m round (the back straight) and a 5000 at the
// 200 m start, as on a real track.
const OVAL = ovalMapPts(84.39, 36.8);
/** @param {number} lane width @returns {Section[]} */
const trackSections = (lane) => [[0, 115.6, 'Turn one', 'track', lane], [115.6, 200, 'Back straight', 'track', lane],
    [200, 315.6, 'Turn two', 'track', lane], [315.6, 400, 'Home straight', 'track', lane]];

// Track events: which distances each division races, and the track field size.
// (Event codes are in events.js: 1609 is the mile, 3219 the two mile, 2001 and 3001 the
// 2000 m and 3000 m steeplechases.) High schoolers race the mile, two mile, 5000 and
// 2000 m steeple at nationals; the 800 and the steeple are run at every level above.
/** @type {Record<import('../sim/types.js').Tier, number[]>} */
export const TRACK_EVENTS = {
  hs: [800, 1600, 3200, 1609, 3219, 5000, 2001],
  college: [800, 1500, 3001, 5000, 10000],
  pro: [800, 1500, 1609, 3000, 3001, 5000, 10000],
};
// A cross country distance as people say it: 5K, 8K, 10K, 2.5 mi at Van Cortlandt, 10.24 km at Aarhus
/** @param {number} D */
export function xcDist(D) {
  if (D % 1000 === 0) return `${D / 1000}K`;
  // (a course laid out in miles: 2.5, 3 or Crystal Springs' 2.95. Any hundredth had Plouay's 10,010 m as 6.22 mi)
  const mi = D / 1609.344, r = Math.round(mi * 20) / 20;
  if (Math.abs(mi - r) < 0.001) return `${r} mi`;
  return `${(D / 1000).toFixed(2)} km`;
}
/** @param {number|string} d */
export const eventName = (d) => EVENTS[+d]?.name ?? RELAY_NAMES[d]?.[0] ?? `${d} m`;
/** The same inside a sentence: the mile, the distance medley relay. @param {number|string} d */
export const eventIn = (d) => eventName(d).replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase());

// The stadiums. stands: [p0, p1, depth, height, kind] in lap meters (0 is the finish, at the
// end of the home straight, 315.6–400; turn one 0–115.6, back straight 115.6–200, turn two
// 200–315.6), depth and height in meters; kind is 'grand' (a covered grandstand), 'open'
// (uncovered tiers), 'bleach' (low aluminum bleachers) or 'berm' (a grass bank). Gaps are
// open ends. theme.lights: floodlight masts; theme.board: the scoreboard's lap position.
/** @type {Course[]} */
export const TRACKS = [
  {
    id: 'hayward', name: 'Hayward Field', place: 'Eugene, Oregon', country: 'USA', region: 'Northwest', track: true,
    surface: '#a8452f',
    blurb: 'Eugene\'s track, where the crowd knows its distance running.',
    meets: 'NCAA outdoor championships · US trials · Prefontaine Classic',
    lap: 400, mud: 0, temp: 17, weather: 'clear',
    elev: [[0, 130], [400, 130]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 30, 22, 'grand'], [0, 115.6, 18, 13, 'grand'], [115.6, 200, 22, 16, 'grand'],
      [200, 315.6, 18, 13, 'grand']],
    theme: { sky: ['#8fb1cf', '#e3e6df'], sun: [0.35, 0.3, '#fff3d6'], backdrop: 'stadium', back: '#8e9a8a',
      trees: 'conifer', grass: '#4f8a3c', rough: '#4a7f37', dirt: '#6d5846', crowd: 2.2, board: 258 },
  },
  {
    id: 'drake', name: 'Drake Stadium', place: 'Des Moines, Iowa', country: 'USA', region: 'Midwest', track: true,
    surface: '#4568a6',
    blurb: 'The blue oval, and it\'s often windy.',
    meets: 'Drake Relays · NCAA and US championships',
    lap: 400, mud: 0, temp: 14, weather: 'overcast',
    elev: [[0, 250], [400, 250]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 26, 16, 'open'], [0, 115.6, 20, 12, 'open'], [115.6, 200, 26, 16, 'open']],
    theme: { sky: ['#9aa6b2', '#d9d8d0'], sun: [0.6, 0.3, '#ece6d6'], backdrop: 'stadium', back: '#9aa394',
      trees: 'summer', grass: '#5d8a3e', rough: '#557f38', dirt: '#6d5846', mat: '#28489a', crowd: 1.6, lights: true, board: 58 },
  },
  {
    id: 'hilmer', name: 'Hilmer Lodge Stadium', place: 'Walnut, California', country: 'USA', region: 'West',
    track: true, surface: '#a5373a',
    blurb: 'Under the brown hills, where warm evenings make for fast heats.',
    meets: 'Mt. SAC Relays · CIF Southern Section finals',
    lap: 400, mud: 0, temp: 22, weather: 'clear',
    elev: [[0, 205], [400, 205]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 20, 14, 'grand'], [115.6, 200, 15, 9, 'open'], [215, 300, 16, 5, 'berm']],
    theme: { sky: ['#8fb7d9', '#f0e6cf'], sun: [0.3, 0.35, '#fff0c8'], backdrop: 'rolling', back: '#b7a77a',
      trees: 'eucalyptus', grass: '#6b8a3e', rough: '#8f8550', dirt: '#8b6b44', crowd: 1.4, heat: true, lights: true,
      board: 258 },
  },
  {
    id: 'franklinfield', name: 'Franklin Field', place: 'Philadelphia, Pennsylvania', country: 'USA',
    region: 'Northeast', track: true, surface: '#a84a35',
    blurb: 'Penn\'s brick horseshoe, where the relays have been run since 1895.',
    meets: 'Penn Relays · Penn home meets',
    lap: 400, mud: 0, temp: 15, weather: 'overcast',
    elev: [[0, 12], [400, 12]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 40, 26, 'open'], [0, 115.6, 36, 24, 'open'], [115.6, 200, 40, 26, 'open']],
    theme: { sky: ['#8c9cb0', '#d8d6cc'], sun: [0.6, 0.28, '#efe8d8'], backdrop: 'city', back: '#9aa3ab',
      trees: 'summer', grass: '#5f8a3f', rough: '#567f38', dirt: '#6d5846', crowd: 2.2, board: 258 },
  },
  {
    id: 'myers', name: 'Mike A. Myers Stadium', place: 'Austin, Texas', country: 'USA', region: 'South', track: true,
    surface: '#b04a34',
    blurb: 'The Longhorns\' stadium, and it\'s usually warm.',
    meets: 'Texas Relays · UIL state championships',
    lap: 400, mud: 0, temp: 24, weather: 'clear',
    elev: [[0, 178], [400, 178]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 30, 18, 'open'], [115.6, 200, 22, 12, 'open']],
    theme: { sky: ['#6fa2d8', '#efe4cc'], sun: [0.4, 0.24, '#fff3d4'], backdrop: 'citysmall', back: '#a9a68c',
      trees: 'summer', grass: '#6a8c3c', rough: '#7c8546', dirt: '#8a6a44', crowd: 1.4, heat: true, lights: true,
      board: 58 },
  },
  {
    id: 'stanford', name: 'Cobb Track & Angell Field', place: 'Stanford, California', country: 'USA', region: 'West',
    track: true, surface: '#ad5a47',
    blurb: 'A small, fast track where Solinsky broke 27 minutes.',
    meets: 'Payton Jordan Invitational · Stanford Invitational',
    lap: 400, mud: 0, temp: 15, weather: 'clear',
    elev: [[0, 20], [400, 20]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[318, 356, 12, 6, 'open'], [360, 398, 12, 6, 'open']],
    theme: { sky: ['#7faad6', '#f0e2c6'], sun: [0.25, 0.4, '#ffe9c0'], backdrop: 'rolling', back: '#a7a27c',
      trees: 'eucalyptus', grass: '#5f8a3c', rough: '#7d8a4a', dirt: '#86684a', crowd: 0.8, board: 58 },
  },
  {
    id: 'arcadia', name: 'Arcadia High School', place: 'Arcadia, California', country: 'USA', region: 'West',
    track: true, surface: '#a63a42',
    blurb: 'Under the San Gabriels, where the fastest high school 3200 is run.',
    meets: 'Arcadia Invitational',
    lap: 400, mud: 0, temp: 17, weather: 'clear',
    elev: [[0, 125], [400, 125]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 14, 7, 'bleach'], [130, 186, 10, 5, 'bleach']],
    theme: { sky: ['#7aa8d8', '#f2e4c8'], sun: [0.3, 0.36, '#ffeec4'], backdrop: 'mountains', back: '#9a9478',
      trees: 'palm', grass: '#6b8c3e', rough: '#868048', dirt: '#8b6b44', crowd: 1.2, lights: true, board: 258 },
  },
  {
    id: 'icahn', name: 'Icahn Stadium', place: 'Randalls Island, New York', country: 'USA', region: 'Northeast',
    track: true, surface: '#4a7fb5',
    blurb: 'Randalls Island, Manhattan across the water.',
    meets: 'NYC Grand Prix · New York high school and college meets',
    lap: 400, mud: 0, temp: 24, weather: 'clear',
    elev: [[0, 3], [400, 3]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 20, 12, 'grand']],
    theme: { sky: ['#6f9fd3', '#ece2cc'], sun: [0.7, 0.26, '#fff2d2'], backdrop: 'city', back: '#9aa7b4',
      trees: 'summer', grass: '#5d8a3e', rough: '#557f38', dirt: '#6d5846', mat: '#27457f', crowd: 1.0, heat: true, lights: true,
      board: 58 },
  },
  {
    id: 'bislett', name: 'Bislett Stadium', place: 'Oslo, Norway', country: 'NOR', region: 'Europe', track: true,
    surface: '#bb4532',
    blurb: 'Oslo\'s steep bowl, home of the Dream Mile.',
    meets: 'Bislett Games · the Dream Mile',
    lap: 400, mud: 0, temp: 15, weather: 'overcast',
    elev: [[0, 47], [400, 47]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 26, 18, 'grand'], [0, 115.6, 16, 11, 'open'], [115.6, 200, 26, 18, 'grand'],
      [200, 315.6, 16, 11, 'open']],
    theme: { sky: ['#8c9cae', '#dcd9cf'], sun: [0.65, 0.22, '#f2ecdc'], backdrop: 'citysmall', back: '#9ea39c',
      trees: 'summer', grass: '#4f8a3c', rough: '#4a7f37', dirt: '#6d5846', crowd: 2.2, board: 258 },
  },
  {
    id: 'louis2', name: 'Stade Louis II', place: 'Fontvieille, Monaco', country: 'MON', region: 'Europe', track: true,
    surface: '#c2402f',
    blurb: 'Built on top of a parking lot. Warm nights here have brought world records.',
    meets: 'Herculis (Diamond League)',
    lap: 400, mud: 0, temp: 25, weather: 'clear',
    mild: { div: 'proM', k: 0.25 }, // the men's 5000 m on its warm nights is as fast as Oslo's (means of 12:48 and 12:47, docs/times.md): trackDay.js heatIn
    elev: [[0, 15], [400, 15]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 28, 20, 'grand'], [0, 115.6, 18, 12, 'open'], [115.6, 200, 24, 16, 'open'],
      [200, 315.6, 20, 16, 'open']],
    theme: { sky: ['#4f8fd6', '#f2e6cc'], sun: [0.3, 0.3, '#fff4d8'], backdrop: 'mountains', back: '#a49a82',
      trees: 'palm', grass: '#4f8a3c', rough: '#6f8040', dirt: '#8b6b44', crowd: 1.8, heat: true, board: 58 },
  },
  {
    id: 'letzigrund', name: 'Letzigrund', place: 'Zurich, Switzerland', country: 'SUI', region: 'Europe', track: true,
    surface: '#b85a46',
    blurb: 'Weltklasse Zürich, late summer.',
    meets: 'Weltklasse Zürich · Diamond League final',
    lap: 400, mud: 0, temp: 20, weather: 'clear',
    elev: [[0, 412], [400, 412]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 32, 22, 'grand'], [0, 115.6, 20, 14, 'grand'], [115.6, 200, 24, 17, 'grand'],
      [200, 315.6, 20, 14, 'grand']],
    theme: { sky: ['#7fa5cf', '#e6e0d0'], sun: [0.4, 0.28, '#fff1d0'], backdrop: 'citysmall', back: '#98a296',
      trees: 'summer', grass: '#4f8a3c', rough: '#4a7f37', dirt: '#6d5846', crowd: 2.2, lights: true, board: 258 },
  },
];

// the indoor 200 m venues (indoor.js) are tracks too
TRACKS.push(...INDOOR_TRACKS);

/** The player's own courses (js/game/ownStore.js puts them here): known by id wherever a course is asked for by its id, and in none of
 * the game's lists or counts. @type {{ get: (id: string) => Course | undefined, list: () => Course[], picture?: (id: string) => HTMLCanvasElement | null }} picture: its land from above (js/render/ownPicture.js) */
export const OWN = { get: () => undefined, list: () => [] };
/** the id times are kept under: a course of the player's own stays the same one when only its trees or its name change @param {string} id */
export const timesId = (id) => (id?.startsWith('own_') ? id.split('_').slice(0, 2).join('_') : id);
/** @param {string} id */
export const courseById = (id) => COURSES.find((c) => c.id === id) ?? TRACKS.find((c) => c.id === id) ?? (id?.startsWith?.('own_') ? OWN.get(id) : undefined);
/** A course the game itself names (a meet's, a program's home), so it is there. @param {string} id @returns {Course} */
export function courseFor(id) {
  const c = courseById(id);
  if (!c) throw new Error(`no course ${id}`);
  return c;
}

// `track`: the pro women's own track calibration, `far`: what the pro men keep of their speed in a long race (trackPhysiology in js/sim/athlete.js).
// Women's critical speed is 12% below men's, which fits college, high school and World
// Cross Country results (women 13-16% slower). At the top of the sport the gap on the track
// is narrower (Diamond League winners about 12%, the world records 10-11%), and with the
// one gap the pro women ran their flat track events 3-5% slower than the Diamond League.
// On the track a pro woman runs 5.2% above her rating's critical speed with 14% less tank,
// calibrated so Diamond League winners land near real times. The ratings use it too. Her
// steeple barriers cost what a man's do (`jump`, against 0.85 for other women): the real
// steeple is about 7% slower than the flat 3000 for elite women and men alike.
/** @type {Record<DivKey, Division>} */
export const DIVISIONS = {
  hsB: { label: 'High school boys', short: 'HS Boys', sex: 'M', dist: 5000, tier: 'hs', key: 'hs' },
  hsG: { label: 'High school girls', short: 'HS Girls', sex: 'F', dist: 5000, tier: 'hs', key: 'hs' },
  colM: { label: 'College men', short: 'NCAA Men', sex: 'M', dist: 8000, tier: 'college', key: 'colM' },
  colW: { label: 'College women', short: 'NCAA Women', sex: 'F', dist: 6000, tier: 'college', key: 'colW' },
  proM: { label: 'Senior men', short: 'Senior Men', sex: 'M', dist: 10000, tier: 'pro', key: 'proM',
    far: [[1610, 1], [3000, 1.028], [5000, 1.028], [10000, 1.014]] },
  proW: { label: 'Senior women', short: 'Senior Women', sex: 'F', dist: 10000, tier: 'pro', key: 'proW',
    track: { cs: 1.052, dprime: 0.86, jump: 1 } },
};

/** A race's division, on its own page: "College Women", as an NAIA or junior college race isn't an NCAA one. @param {{ short: string }} div */
export const raceDiv = (div) => div.short.replace('NCAA', 'College');

/** @param {Course} course @param {DivKey} divKey @param {number|null} [override] */
export function raceDistance(course, divKey, override) {
  if (override) return override;
  const d = DIVISIONS[divKey];
  return course.dist?.[divKey] ?? course.dist?.[/** @type {DivKey|'hs'} */ (d.key)] ?? d.dist;
}
/**
 * How far a meet's race is: the course's own race, unless the meet is run over something else (the men's championship 10K, a
 * college's season opener).
 * @param {{ champDist?: boolean, dists?: Partial<Record<string, number>> }} meet @param {Course} course @param {DivKey} divKey @param {string} sex
 */
export function meetDistance(meet, course, divKey, sex) {
  return meet.champDist && sex === 'M' ? 10000 : raceDistance(course, divKey, meet.dists?.[sex]);
}

/** @param {Course} course */
export function courseStats(course) {
  let gain = 0;
  for (let i = 1; i < course.elev.length; i++) gain += Math.max(0, course.elev[i][1] - course.elev[i - 1][1]);
  const perKm = gain / (course.lap / 1000);
  const heat = Math.max(0, course.temp - 18) / 12;
  const score = Math.min(10,
      1 + perKm / 6 + course.mud * 3 + heat * 1.5 + course.s.filter((x) => x[4] < 5).length * 0.25);
  return { gain: Math.round(gain), perKm: Math.round(perKm), difficulty: Math.round(score * 10) / 10 };
}

// typical race-day wind at each venue, m/s
/** @type {Record<string, number>} */
export const VENUE_WIND = {
  hyeres: 3.5, kenyon: 3.2, flagstaff: 3.2, grahamcreek: 3, osage: 3.2, bluesky: 3.2, youthtowne: 3.2, liu: 3.6, bucknell: 2.9, getafe: 3, almodovar: 2.8, fanshawe: 4,
  pontet: 4,
  galmier: 3,
  vittel: 3,
  montauban: 3.5,
  lemans: 3.5,
  challans: 4.5,
  vcp: 3, mtsac: 2, franklin: 3, holmdel: 2, balboa: 3, glendoveer: 2, lavern: 5, zimmer: 4, parliament: 5, holyrood: 6,
  moesgaard: 5, bathurst: 3, cinque: 0.8, apalachee: 2.5, osu: 6, khp: 3.5, belgrade: 2.5, crystal: 3, lehigh: 3,
  ganscreek: 4,
  abbotstown: 5, italica: 2, elgoibar: 1.5, panorama: 3, tomsawyer: 3.5, woodward: 1.5, detweiller: 4.5, kololo: 2.5,
  fukuoka: 4, belmont: 3, mcalpine: 2, dannehl: 4.5,
  hpa: 5, ascot: 4, agrodome: 3, saxton: 3, halswell: 3.5, ungxc: 2.5, deerfield: 2.5, rvxc: 3, silvercreek: 3.5, massey: 4.5, spa: 2.5, hagley: 3.5, barge: 3, highland: 3.5, gcsu: 2.5, bourbon: 3.5, belfast: 3.5, harlow: 3.5, ggp: 4, monu: 3.5, pierce: 2.5, gardner: 3.5, goddard: 3, masterson: 3.5, polegreen: 3.5, toka: 2.5, ashton: 4.5, reno: 4, oaklawn: 3, killens: 3.5, ponaganset: 3, oakville: 3, queensbury: 3, stanfordgc: 2.5, eagle: 3, mciver: 2.5, pocatello: 4.5, cedarville: 4, calvin: 3, thetford: 2, pennstate: 3.5, casper: 5, lisbon: 3.5, wood: 2, brookside: 1.8, haywardhs: 2, newhall: 2.5, galway: 2.5, toro: 2.5, hershey: 3, obetz: 4.5, rimrock: 5, westwindsor: 4, watts: 4.5, agripark: 3.5, mis: 4.5, griak: 3.5, bowdoin: 3, atapuerca: 4.5, wakemed: 2.5, wickham: 3, sunkenmeadow: 3.5, chamberscreek: 4, johnhunt: 3, angelmounds: 3.5, oatlands: 3, iveyredmon: 3, capdecouverte: 3.5, plouay: 4, laeken: 4, wollaton: 4, yankton: 5, forestakers: 3.5, hopkinton: 3, stlawrence: 3.5, whitetail: 3.5, riverside: 3, pomona: 1.5, wartburg: 4.5, lubbock: 6, houghton: 3, slcrac: 3.5, rutledge: 4.5, dreampark: 4, kearney: 5, hartranch: 4.5, ohiontr: 3.2, colfax: 2.8, salem: 2.2, lockhaven: 2.4, fortdodge: 5, wingate: 2.5, bostick: 2.5, hereford: 3, walkingstick: 4, shelby: 3.5, ashcreek: 3.5, arcade: 3, milliken: 3, cabell: 2, parkhurst: 5, natchitoches: 2.5, spokane: 3, choctaw: 2.5, amend: 4, abbey: 2.5, cottonwood: 4, timpanogos: 2.5, blueriver: 3.5, nrc: 4.5, cave: 2.5, albufeira: 3.5, bartlett: 2.5, lane: 3, sunwillows: 3.5, oldsettlers: 3.5, penrose: 4, oahu: 4, carleton: 4, stolaf: 4, saukie: 3.5, bigspring: 3, ames: 5, unm: 4, genesee: 3.5, fredonia: 4, fortvan: 3, harkness: 5.5, sandersferry: 3, ridges: 3.5, hardwick: 5.5, falkirk: 5, stromlo: 3.5, principia: 4, devens: 3, stjames: 4, bethpage: 3, trentham: 4,
  bydgoszcz: 4, mandria: 1.5, hayward: 2, drake: 5, hilmer: 2, franklinfield: 3, myers: 3.5, stanford: 2, arcadia: 1.5,
  icahn: 4,
  bislett: 2, louis2: 1.5, letzigrund: 1.5,
};
