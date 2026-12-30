// Race-day weather: a forecast before the gun, and weather that can change while the race
// is on. Rain soaks the soft ground (and the field churns it up faster), wind can freshen
// or swing around, the temperature drops when the rain comes, and at the cold venues it can
// fall as sleet or snow.
//
// The forecast is honest: its percentages are the chances the race actually uses. A forecast
// is plain data (it is shown in the career's meet preview before the race exists); the race
// rolls what really happens from it with its own seeded stream, so a seed always gives the
// same weather and the rest of the race's randomness is untouched.

import { clamp, minus } from '../util.js';
import { wayAt } from './plan.js';
import { heatCost, heatIn, zeroOf } from './trackDay.js';
import { onStretch, saysWhere } from './commentary.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Forecast} Forecast */
/** @typedef {import('./types.js').WeatherEvent} WeatherEvent */
/** @typedef {import('./types.js').Precip} Precip */
/** @typedef {import('./types.js').Wind} Wind */
/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('../util.js').RNG} RNG */

// Each venue's weather in its racing season: the chance it rains at some point in a race,
// and the chance that rain falls as sleet or snow when it's cold enough. Courses not listed
// fall back on their usual sky.
/** @type {Record<string, { rain: number, snow?: number }>} */
export const CLIMATE = {
  vcp: { rain: 0.22 }, mtsac: { rain: 0.04 }, franklin: { rain: 0.25, snow: 0.03 }, holmdel: { rain: 0.22 },
  balboa: { rain: 0.08 }, glendoveer: { rain: 0.6, snow: 0.04 }, lavern: { rain: 0.3, snow: 0.12 },
  zimmer: { rain: 0.2, snow: 0.05 }, parliament: { rain: 0.45, snow: 0.08 }, holyrood: { rain: 0.35, snow: 0.18 },
  moesgaard: { rain: 0.45, snow: 0.06 }, bathurst: { rain: 0.08 }, cinque: { rain: 0.25, snow: 0.08 },
  apalachee: { rain: 0.12 }, osu: { rain: 0.15, snow: 0.08 }, khp: { rain: 0.3, snow: 0.04 }, belgrade: { rain: 0.15 },
  crystal: { rain: 0.1 }, lehigh: { rain: 0.25 }, ganscreek: { rain: 0.2, snow: 0.06 },
  abbotstown: { rain: 0.5, snow: 0.06 }, italica: { rain: 0.18 }, elgoibar: { rain: 0.5, snow: 0.12 },
  panorama: { rain: 0.18, snow: 0.03 }, tomsawyer: { rain: 0.25, snow: 0.04 }, woodward: { rain: 0.06 },
  detweiller: { rain: 0.25, snow: 0.08 },
  kololo: { rain: 0.3 }, fukuoka: { rain: 0.2 }, bydgoszcz: { rain: 0.3, snow: 0.3 },
  mandria: { rain: 0.15, snow: 0.1 },
  belmont: { rain: 0.22 }, mcalpine: { rain: 0.15 }, dannehl: { rain: 0.25, snow: 0.1 },
  hershey: { rain: 0.25 }, obetz: { rain: 0.25, snow: 0.05 }, rimrock: { rain: 0.2, snow: 0.05 },
  westwindsor: { rain: 0.3, snow: 0.05 }, watts: { rain: 0.15 },
  agripark: { rain: 0.22 },
  mis: { rain: 0.28, snow: 0.08 },
  griak: { rain: 0.2 },
  bowdoin: { rain: 0.25, snow: 0.05 },
  atapuerca: { rain: 0.25, snow: 0.04 },
  wakemed: { rain: 0.18 },
  wickham: { rain: 0.2, snow: 0.02 },
  sunkenmeadow: { rain: 0.22 },
  chamberscreek: { rain: 0.5, snow: 0.02 },
  johnhunt: { rain: 0.3 },
  angelmounds: { rain: 0.32, snow: 0.04 },
  oatlands: { rain: 0.25 },
  iveyredmon: { rain: 0.18 },
  capdecouverte: { rain: 0.32, snow: 0.02 },
  plouay: { rain: 0.45 },
  laeken: { rain: 0.45, snow: 0.05 },
  wollaton: { rain: 0.4, snow: 0.05 },
  forestakers: { rain: 0.35, snow: 0.06 },
  hopkinton: { rain: 0.3, snow: 0.05 },
  stlawrence: { rain: 0.35, snow: 0.1 },
  whitetail: { rain: 0.28, snow: 0.1 },
  riverside: { rain: 0.06 },
  pomona: { rain: 0.1 },
  wartburg: { rain: 0.25, snow: 0.08 },
  lubbock: { rain: 0.08, snow: 0.03 },
  houghton: { rain: 0.35, snow: 0.08 },
  slcrac: { rain: 0.18, snow: 0.08 },
  rutledge: { rain: 0.25 },
  dreampark: { rain: 0.3 },
  kearney: { rain: 0.16, snow: 0.04 },
  hartranch: { rain: 0.12, snow: 0.12 },
  ohiontr: { rain: 0.28, snow: 0.05 },
  colfax: { rain: 0.3, snow: 0.06 },
  salem: { rain: 0.22, snow: 0.02 },
  lockhaven: { rain: 0.28, snow: 0.05 },
  fortdodge: { rain: 0.2, snow: 0.08 },
  wingate: { rain: 0.2 },
  bostick: { rain: 0.12 },
  hereford: { rain: 0.25, snow: 0.04 },
  walkingstick: { rain: 0.08, snow: 0.1 },
  shelby: { rain: 0.25 },
  ashcreek: { rain: 0.5, snow: 0.01 },
  arcade: { rain: 0.15 },
  milliken: { rain: 0.25, snow: 0.01 },
  oahu: { rain: 0.2 },
  carleton: { rain: 0.18, snow: 0.18 },
  stolaf: { rain: 0.2, snow: 0.12 },
  saukie: { rain: 0.26, snow: 0.05 },
  bigspring: { rain: 0.28, snow: 0.04 },
  ames: { rain: 0.25 },
  unm: { rain: 0.12 },
  genesee: { rain: 0.35, snow: 0.05 },
  fredonia: { rain: 0.4, snow: 0.06 },
  fortvan: { rain: 0.6, snow: 0.01 },
  harkness: { rain: 0.28, snow: 0.02 },
  sandersferry: { rain: 0.25 },
  ridges: { rain: 0.28, snow: 0.08 },
  oldsettlers: { rain: 0.12 },
  penrose: { rain: 0.08, snow: 0.08 },
  sunwillows: { rain: 0.2, snow: 0.03 },
  lane: { rain: 0.45, snow: 0.01 },
  bartlett: { rain: 0.4, snow: 0.08 },
  albufeira: { rain: 0.2 },
  cave: { rain: 0.09 },
  nrc: { rain: 0.22 },
  hardwick: { rain: 0.35, snow: 0.12 },
  challans: { rain: 0.35 },
  lemans: { rain: 0.33, snow: 0.01 },
  montauban: { rain: 0.32 },
  vittel: { rain: 0.4, snow: 0.08 },
  galmier: { rain: .27, snow: .05 },
  pontet: { rain: .2, snow: .01 },
  hyeres: { rain: .27, snow: 0 },
  kenyon: { rain: .28, snow: .05 },
  flagstaff: { rain: .12, snow: .04 },
  grahamcreek: { rain: .2 },
  osage: { rain: .22, snow: .03 },
  bluesky: { rain: .24, snow: .02 },
  youthtowne: { rain: .25, snow: .03 },
  liu: { rain: .22, snow: .01 },
  bucknell: { rain: .25, snow: .03 },
  getafe: { rain: .2, snow: .02 },
  almodovar: { rain: .28 },
  fanshawe: { rain: .3, snow: .12 },
  falkirk: { rain: 0.4, snow: 0.15 },
  stromlo: { rain: 0.22 },
  toro: { rain: 0.2 },
  wood: { rain: 0.02 },
  brookside: { rain: 0.01 },
  haywardhs: { rain: 0.25 },
  newhall: { rain: 0.01 },
  galway: { rain: 0.02 },
  lisbon: { rain: 0.3 },
  casper: { rain: 0.19, snow: 0.1 },
  cedarville: { rain: 0.27, snow: 0 },
  calvin: { rain: 0.33, snow: 0 },
  thetford: { rain: 0.36, snow: 0.03 },
  pennstate: { rain: 0.33, snow: 0.01 },
  principia: { rain: 0.3, snow: 0 },
  devens: { rain: 0.32, snow: 0.02 },
  stjames: { rain: 0.32, snow: 0 },
  bethpage: { rain: 0.33, snow: 0 },
  pocatello: { rain: 0.24, snow: 0.05 },
  mciver: { rain: 0.66 },
  eagle: { rain: 0.33, snow: 0.05 },
  stanfordgc: { rain: 0.05 },
  killens: { rain: 0.32, snow: 0 },
  ponaganset: { rain: 0.33, snow: 0.01 },
  oakville: { rain: 0.33, snow: 0 },
  queensbury: { rain: 0.3, snow: 0.05 },
  oaklawn: { rain: 0.3 },
  reno: { rain: 0.16, snow: 0.05 },
  ashton: { rain: 0.27 },
  toka: { rain: 0.07 },
  gardner: { rain: 0.33, snow: 0.05 },
  goddard: { rain: 0.3, snow: 0 },
  masterson: { rain: 0.28, snow: 0 },
  polegreen: { rain: 0.3, snow: 0.01 },
  pierce: { rain: 0.1 },
  monu: { rain: 0.13, snow: 0.04 },
  ggp: { rain: 0.35 },
  harlow: { rain: 0.2, snow: 0.05 },
  bourbon: { rain: 0.3, snow: 0.01 },
  belfast: { rain: 0.33, snow: 0.04 },
  gcsu: { rain: 0.25, snow: 0 },
  highland: { rain: 0.32, snow: 0.01 },
  barge: { rain: 0.47 },
  hagley: { rain: 0.24 },
  spa: { rain: 0.36 },
  massey: { rain: 0.34 },
  ungxc: { rain: 0.27, snow: 0 },
  deerfield: { rain: 0.28, snow: 0 },
  silvercreek: { rain: 0.35, snow: 0.05 },
  rvxc: { rain: 0.28, snow: 0 },
  halswell: { rain: 0.27 },
  saxton: { rain: 0.27 },
  agrodome: { rain: 0.37 },
  ascot: { rain: 0.27 },
  timpanogos: { rain: 0.22, snow: 0.05 },
  cottonwood: { rain: 0.2 },
  blueriver: { rain: 0.3 },
  abbey: { rain: 0.18 },
  choctaw: { rain: 0.18 },
  spokane: { rain: 0.25, snow: 0.05 },
  amend: { rain: 0.1, snow: 0.12 },
  parkhurst: { rain: 0.12, snow: 0.08 },
  yankton: { rain: 0.2, snow: 0.12 },
  natchitoches: { rain: 0.19 },
  cabell: { rain: 0.21, snow: 0.02 },
  hpa: { rain: 0.22 },
  trentham: { rain: 0.4 },
};
// The year at each venue: [swing, month]. A course's `temp` is its race-day temperature in `month`
// (1 is January, 10.5 mid-October: the month of the meet it is best known for); `swing` is half the
// gap between its warmest and coldest months, °C (negative south of the equator), from the local
// climate normals. A meet's forecast starts from the venue's temperature in the meet's own month,
// so an early September meet in Philadelphia is warm and the same course in November is cold.
// A course not listed keeps its `temp` all year.
/** @type {Record<string, [number, number]>} */
export const SEASON = {
  vcp: [12.3, 10.5], mtsac: [5.5, 10.5], franklin: [12.5, 10.8], holmdel: [12, 11], balboa: [4, 12],
  glendoveer: [8.5, 12], lavern: [13, 11.6], zimmer: [14, 10.1], parliament: [6.5, 2.7], holyrood: [5.5, 1.3],
  moesgaard: [8, 3.9], bathurst: [-8, 2.6], cinque: [11, 1.6], apalachee: [7.5, 11.6], osu: [12.5, 11.5],
  khp: [11.5, 11], belgrade: [11, 3.8], crystal: [4.5, 10], lehigh: [12, 9.9], ganscreek: [13, 11.6],
  abbotstown: [5, 12.3], italica: [8, 1.6], elgoibar: [7, 1.7], panorama: [11.5, 11.6], tomsawyer: [12, 11],
  woodward: [9.5, 11.8], detweiller: [13.5, 11.1], kololo: [0.8, 3.9], fukuoka: [9.5, 4.1], bydgoszcz: [10, 3.4],
  mandria: [11, 12.4], belmont: [12.3, 11], mcalpine: [10.5, 11], dannehl: [13, 11.6],
  hershey: [12.5, 11], obetz: [13, 11], rimrock: [14, 11.4], westwindsor: [12.3, 10.9], watts: [9.5, 11.4],
  agripark: [12, 11.4],
  mis: [13, 11.1],
  griak: [15.5, 9.8],
  bowdoin: [13, 10.9],
  atapuerca: [8.5, 10.9],
  wakemed: [10.5, 10.1],
  wickham: [12.5, 11.1],
  sunkenmeadow: [12, 10.9],
  chamberscreek: [7.5, 11.2],
  johnhunt: [10.8, 11.5],
  angelmounds: [12.8, 11.5],
  oatlands: [12, 9.7],
  iveyredmon: [11.5, 11],
  capdecouverte: [8.5, 3.3],
  plouay: [6, 3.3],
  laeken: [7.5, 12.3],
  wollaton: [6.5, 3.2],
  forestakers: [13, 11.0],
  hopkinton: [13, 11.5],
  stlawrence: [14, 11.5],
  whitetail: [14.5, 11.4],
  riverside: [6.7, 11.5],
  pomona: [6.5, 11.5],
  wartburg: [15.6, 11.5],
  lubbock: [10.8, 11.5],
  houghton: [13, 11.5],
  slcrac: [14, 11.5],
  rutledge: [12, 11.5],
  dreampark: [11, 11.5],
  kearney: [14, 10.5],
  hartranch: [14, 10.5],
  ohiontr: [12.4, 11.1],
  colfax: [10.2, 11.5],
  salem: [14, 11],
  lockhaven: [12.9, 11.5],
  fortdodge: [15.6, 11],
  wingate: [11.5, 11],
  bostick: [7.5, 11.6],
  hereford: [12.5, 10.5],
  walkingstick: [12.5, 11],
  shelby: [11, 10],
  ashcreek: [8, 11],
  arcade: [13, 11],
  milliken: [11, 11],
  oahu: [5, 10],
  carleton: [16, 11.7],
  stolaf: [16, 11.5],
  saukie: [14, 11.5],
  bigspring: [12.5, 11.5],
  ames: [14.8, 11.5],
  unm: [11.7, 11.5],
  genesee: [12.8, 11.5],
  fredonia: [12.3, 11.5],
  fortvan: [8.5, 11.7],
  harkness: [12, 11.5],
  sandersferry: [11.5, 11.2],
  ridges: [14.5, 11],
  oldsettlers: [10, 11],
  penrose: [11.3, 11],
  sunwillows: [11.3, 11.2],
  lane: [7.5, 11.2],
  bartlett: [12.1, 10.1],
  albufeira: [6.3, 2.3],
  cave: [10.9, 11.5],
  nrc: [11.9, 10.8],
  hardwick: [6, 2.7],
  challans: [7, 3.05],
  lemans: [7.7, 3.2],
  montauban: [8.4, 11.5],
  vittel: [8.8, 3.3],
  galmier: [8.9, 2.9],
  pontet: [9.5, 3.1],
  hyeres: [7.7, 12.4],
  kenyon: [12.4, 11.1],
  flagstaff: [10, 10.97],
  grahamcreek: [6, 10.95],
  osage: [11, 10.95],
  bluesky: [12.5, 10.95],
  youthtowne: [12, 10.95],
  liu: [14, 9.5],
  bucknell: [12.4, 11],
  getafe: [10, 1.8],
  almodovar: [9.5, 1.8],
  fanshawe: [13, 12],
  falkirk: [6, 2.7],
  stromlo: [-7.5, 8.9],
  toro: [3.6, 11.5],
  wood: [5.4, 9.6],
  brookside: [6, 9.2],
  haywardhs: [4.45, 11.7],
  newhall: [6.7, 9.6],
  galway: [5.25, 9.15],
  lisbon: [6.4, 12.3],
  casper: [12.5, 10.8],
  cedarville: [12.2, 10.1],
  calvin: [13.2, 10.1],
  thetford: [14.3, 10.8],
  pennstate: [12.5, 10.5],
  principia: [13.3, 11.6],
  devens: [13.2, 11.5],
  stjames: [13.9, 10.9],
  bethpage: [12.1, 11.4],
  pocatello: [12.7, 10.9],
  mciver: [7.4, 11.5],
  eagle: [12.2, 11.5],
  stanfordgc: [5.4, 10.0],
  killens: [11.6, 11.2],
  ponaganset: [12.3, 11.1],
  oakville: [10.6, 11.4],
  queensbury: [14.3, 11.5],
  oaklawn: [11.3, 11.25],
  reno: [11.4, 11.4],
  ashton: [14.7, 11.1],
  toka: [11.0, 11.7],
  gardner: [13.2, 11.5],
  goddard: [12.3, 9.7],
  masterson: [11.9, 9.3],
  polegreen: [11.6, 11],
  pierce: [6.6, 11.7],
  monu: [11.3, 10.8],
  ggp: [2.1, 12.4],
  harlow: [10.8, 11.1],
  bourbon: [12.2, 10.9],
  belfast: [13.1, 10.9],
  gcsu: [10.1, 10.8],
  highland: [12.4, 10],
  barge: [-4.4, 6.5],
  hagley: [-5.5, 8.1],
  spa: [-5.3, 7.1],
  massey: [-4.8, 6.6],
  ungxc: [10.1, 10.8],
  deerfield: [12.6, 9.1],
  silvercreek: [12.7, 11.5],
  rvxc: [12.45, 10.5],
  halswell: [-5.5, 6.5],
  saxton: [-5.3, 6.6],
  agrodome: [-5.1, 6.6],
  ascot: [-5.5, 6.5],
  timpanogos: [12.9, 11.4],
  cottonwood: [10.6, 11.4],
  blueriver: [12.8, 10.8],
  abbey: [6, 11.65],
  choctaw: [9.8, 11.2],
  spokane: [11.6, 11.2],
  amend: [12.9, 11.3],
  parkhurst: [16.6, 10.8],
  yankton: [12.5, 11.7],
  natchitoches: [10, 11.5],
  cabell: [11.8, 11],
  hpa: [1.9, 10.9],
  trentham: [-4.7, 6.7],
};
const WARMEST = 7.65; // late July, in months: where the year's swing peaks (north of the equator)
/** How far into the year's swing a month is: 1 at the warmest, -1 at the coldest. @param {number} m */
const yearCos = (m) => Math.cos((2 * Math.PI * (m - WARMEST)) / 12);
/**
 * The usual race-day temperature at a venue in a month (1 = January; fractions are fine).
 * @param {Pick<Course, 'id' | 'temp'>} course @param {number | null | undefined} month
 */
export function seasonTemp(course, month) {
  const s = SEASON[course.id];
  if (!s || month == null || !Number.isFinite(month)) return course.temp;
  return course.temp + s[0] * (yearCos(month) - yearCos(s[1]));
}

// how hard it usually rains on race day at a venue whose usual sky is wet: the calibrated
// times were run in it, so only rain above (or below) this changes the ground
/** @type {Partial<Record<string, number>>} */
export const TYPICAL = { rain: 0.3, drizzle: 0.15 };
/** @type {Partial<Record<string, number>>} */
const SKY_RAIN = { rain: 0.55, drizzle: 0.45, overcast: 0.3, fog: 0.25 };
/** @param {Course} c */
const climate = (c) => CLIMATE[c.id] ?? { rain: SKY_RAIN[c.weather] ?? 0.15 };

// How fast the ground responds: an hour of heavy rain turns a firm course soft.
const SOAK = 6e-4; // ground wetness per second at full intensity above the venue's usual
const RAIN_COST = 0.004; // wet uniform, cold hands, water in the eyes: per unit of intensity
const SNOW_COST = 0.06; // a full cover of snow on the grass

/** @param {number} r */
export const intensityWord = (r) =>
    ['dry', 'light', 'steady', 'heavy'][[0.04, 0.25, 0.55, Infinity].findIndex((x) => r < x)];
/** @param {Precip|null} k @param {number} r */
const kindWord = (k, r) => (k === 'snow' || k === 'sleet' ? k : ['drizzle', 'rain'][+(r >= 0.25)]);
/** @param {string} s */
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** @param {number} p */
const pct = (p) => `${Math.round(p * 100)}%`;
/** @param {number} x @param {number} d */
const round = (x, d = 2) => +x.toFixed(d);

/**
 * The compass point the wind comes from. Course maps are north-up with y down; `to` is the
 * direction it blows toward in map coordinates.
 * @param {number} to
 */
export function windFrom(to) {
  const a = (Math.atan2(Math.sin(to), -Math.cos(to)) * 180) / Math.PI; // 0 east, 90 north
  const pts = ['east', 'northeast', 'north', 'northwest', 'west', 'southwest', 'south', 'southeast'];
  return pts[(((Math.round(a / 45) % 8) + 8) % 8)];
}

/** @param {boolean} frozen @param {number} t °C @returns {Precip} */
function precip(frozen, t) {
  if (!frozen) return 'rain';
  return t <= 0 ? 'snow' : 'sleet';
}
/** The chance rain falls as sleet or snow. @param {number} snow the venue's @param {number} t °C */
function frozenChance(snow, t) {
  if (snow <= 0 || t > 5) return 0;
  let k = snow * 3;
  if (t <= 2) k += 0.45;
  else if (t <= 4) k += 0.15;
  return clamp(k, 0, 0.85);
}

// --- the forecast ----------------------------------------------------------------
/** @param {Course} course @param {boolean} raining @param {RNG} rng @param {number} pr @returns {Forecast['sky']} */
function skyAtStart(course, raining, rng, pr) {
  if (course.weather === 'fog' && !raining) return 'fog';
  if (raining || course.weather !== 'clear') return 'overcast';
  return rng.chance(pr * 0.8) ? 'overcast' : 'clear'; // cloud building
}
/**
 * The start of the day: rain, sky, temperature, the ground, and the day's chance of rain.
 * `month`: the meet's (see seasonTemp); without one, the course's usual day.
 * @param {Course} course @param {RNG} rng @param {number | null} month
 */
function morning(course, rng, month) {
  const cl = climate(course), B = TYPICAL[course.weather] ?? 0, pr = cl.rain;
  // already raining at the start? Likelier where it usually rains on race day.
  const wetVenue = course.weather === 'rain' || course.weather === 'drizzle';
  const raining = rng.chance(wetVenue ? 0.55 : pr * 0.35);
  const rain0 = raining ? clamp(rng.normal(wetVenue ? B + 0.05 : 0.25, 0.12), 0.1, 0.75) : 0;
  const temp = Math.round(seasonTemp(course, month) + rng.normal(0, 2.6) - (raining ? 1.5 : 0));
  const pFrozen = frozenChance(cl.snow ?? 0, temp);
  const kind0 = raining ? precip(pFrozen > 0.4 && rng.chance(pFrozen), temp) : null;
  const sky = skyAtStart(course, raining, rng, pr);
  // the days before: a wet week leaves the ground soft, a dry spell firm
  const ground = clamp(rng.normal(0, 0.12) + (rain0 - B) * 0.3, -0.3, 0.45);
  // the day's own chance of rain: venues vary around their usual, and a cloudy start makes it likelier
  const q = clamp(pr + rng.normal(0, 0.18) + ({ overcast: 0.1, clear: -0.05, fog: 0 })[sky], 0.02, 0.9);
  return { B, raining, rain0, temp, pFrozen, kind0, sky, ground, q };
}

/**
 * @param {Course} course @param {RNG} rng
 * @param {{ wind?: Wind|null, typicalWind?: number, month?: number|null }} o wind: the race's wind if
 *   it's already known; month: the meet's month (1 = January), for the time of year's temperature
 * @returns {Forecast}
 */
export function makeForecast(course, rng, { wind = null, typicalWind = 2, month = null } = {}) {
  const { B, raining, rain0, temp, pFrozen, kind0, sky, ground, q } = morning(course, rng, month);
  const chances = raining
    ? { pHeavier: round(clamp(0.2 + q * 0.4 + rng.normal(0, 0.08), 0.05, 0.6)),
        pEase: round(clamp(0.35 - q * 0.3 + rng.normal(0, 0.08), 0.05, 0.5)) }
    : { pRain: round(Math.round(q * 20) / 20) };
  const early = rng.chance(0.4);
  const peak = round(clamp(rng.normal(0.3 + q * 0.4, 0.12), 0.15, 0.9)), tempDrop = Math.round(rng.range(1, 4));
  // wind: today's strength, and whether it might freshen or swing around
  const w = wind ?? { speed: typicalWind * rng.range(0.4, 1.35), to: rng.range(0, Math.PI * 2) };
  const pWind = round(clamp(0.12 + typicalWind * 0.03 + (q > 0.4 ? 0.12 : 0) + rng.normal(0, 0.05), 0.05, 0.5));
  return {
    v: 1, course: course.id, temp, sky, rain0: round(rain0), kind0, ground: round(ground), pFrozen: round(pFrozen),
    base: B,
    ...chances, window: early ? [0.1, 0.55] : [0.35, 0.9], peak, tempDrop,
    wind: { speed: round(w.speed), to: round(w.to, 3) }, pWind, windKind: rng.chance(0.55) ? 'up' : 'swing',
  };
}

/** the kinds of day (forecast.js) not said by how hard it rains or by the sky @type {Partial<Record<string, string>>} */
const DAYS = { partly: 'partly cloudy', mist: 'misty', wind: 'windy', heat: 'hot', drizzle: 'drizzle', rain: 'rain', heavy: 'heavy rain', sleet: 'sleet', snow: 'snow' };
/** @param {Forecast} fc */
const skyWords = (fc) => (fc.rain0 > 0 ? (fc.type ? DAYS[fc.type] : null) ?? `${intensityWord(fc.rain0)} ${kindWord(fc.kind0, fc.rain0)}` : (fc.type && DAYS[fc.type]) ?? fc.sky);

/** the chance of rain is on the short line (forecastShort) @param {Forecast} fc */
const rainOnShort = (fc) => fc.rain0 <= 0 && (fc.pRain ?? 0) >= 0.25;
/** @param {Forecast} fc */
const rainWhen = (fc) => `${fc.peak > 0.3 ? '' : 'light '}rain ${fc.window[0] < 0.3 ? 'early' : 'late'}`;

/**
 * What the forecast says beyond its short line (forecastShort), a few plain lines: nothing for what is as usual or
 * already said there. The first line is the day in full. The course is not needed (callers still pass it).
 * @param {Forecast} fc @param {unknown} [_course]
 */
export function forecastLines(fc, _course) {
  const w = fc.wind.speed < 1.5 ?
      'barely any wind' : `wind ${Math.round(fc.wind.speed)} m/s from the ${windFrom(fc.wind.to)}`;
  const fz = fc.pFrozen >= 0.3 ? ' It could fall as snow.' : '';
  const pRain = fc.pRain ?? 0;
  let rain = '';
  if (fc.rain0 > 0) rain = `${pct(fc.pHeavier ?? 0)} chance it gets heavier, ${pct(fc.pEase ?? 0)} it clears.${fz}`;
  else if (rainOnShort(fc)) rain = `${fc.peak > 0.55 ? 'The rain could be heavy.' : ''}${fz}`.trim();
  else if (pRain >= 0.05) rain = `${pct(pRain)} chance of ${rainWhen(fc)}${fc.peak > 0.55 ? ', maybe heavy' : ''}.${fz}`;
  return [
    `${minus(fc.temp)}°C, ${skyWords(fc)}, ${w}.`,
    mireOf(fc) > 0.4 ? 'Days of rain have left the course a bog. Most people will go down, so ease off on the hills.' : groundLine(fc.ground),
    rain,
    fc.pWind >= 0.2
      ? `${pct(fc.pWind)} chance the wind ${fc.windKind === 'up' ? 'picks up' : 'swings around'}.`
      : '',
  ].filter(Boolean);
}
/** how far gone the course is, 0 to 1: heavy rain again on ground it has soaked for days and other races have cut up. The day most of a field goes down
 * (race.js slipRisk) @param {Forecast} fc */
export function mireOf(fc) {
  const s = (/** @type {number} */ x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  return fc.kind0 === 'snow' ? 0 : s((fc.ground - 0.24) / 0.15) * s((fc.rain0 - 0.4) / 0.25);
}
/** @param {number} g */
function groundLine(g) {
  if (g > 0.18) return 'The footing is soft and heavy.';
  if (g > 0.06) return 'The footing is a little soft.';
  return g < -0.12 ? 'The footing is firm and fast.' : '';
}
/** @param {Forecast} fc */
export function forecastShort(fc) {
  const rain = rainOnShort(fc) ? `, ${pct(fc.pRain ?? 0)} chance of ${rainWhen(fc)}` : '';
  return `${minus(fc.temp)}°C, ${skyWords(fc)}${rain}`;
}

// --- what really happens -----------------------------------------------------------
/**
 * What the weather does, at fractions of the race (by the leader's distance).
 * @param {Forecast} fc @param {RNG} rng @returns {WeatherEvent[]}
 */
export function realise(fc, rng) {
  /** @type {WeatherEvent[]} */
  const ev = [];
  const inW = () => rng.range(fc.window[0], fc.window[1]);
  const frozen = fc.pFrozen > 0 && rng.chance(fc.pFrozen);
  const x = rng.next(), pH = fc.pHeavier ?? 0;
  if (fc.rain0 > 0) {
    if (x < pH) {
      const f = inW(), r = clamp(fc.rain0 + rng.range(0.25, 0.45), 0.3, 1);
      ev.push({ f, rain: r, kind: fc.kind0 === 'rain' && frozen ? precip(frozen, fc.temp - 2) : fc.kind0,
          temp: fc.temp - rng.range(0.5, 2), say: 'heavier' });
    } else if (x < pH + (fc.pEase ?? 0)) ev.push({ f: inW(), rain: 0, say: 'stops' });
  } else if (x < (fc.pRain ?? 0)) {
    const f = inW(), peak = clamp(rng.normal(fc.peak, 0.15), 0.12, 1), t = fc.temp - rng.range(1, fc.tempDrop);
    const k = precip(frozen, t);
    if (peak > 0.45 && rng.chance(0.65)) {
      ev.push({ f, rain: peak * 0.5, kind: k, temp: t, say: 'starts' });
      ev.push({ f: Math.min(0.97, f + rng.range(0.08, 0.22)), rain: peak, kind: k, say: 'heavier' });
    } else ev.push({ f, rain: peak, kind: k, temp: t, say: 'starts' });
    if (rng.chance(0.25)) ev.push({ f: Math.min(0.98, ev[ev.length - 1].f + rng.range(0.15, 0.35)), rain: peak * 0.25,
        say: 'easing' });
  }
  if (rng.chance(fc.pWind)) ev.push(windEvent(fc, rng));
  return ev.sort((a, b) => a.f - b.f);
}

/** The wind picks up or swings around. @param {Forecast} fc @param {RNG} rng @returns {WeatherEvent} */
function windEvent(fc, rng) {
  const f = rng.range(0.2, 0.8), w = fc.wind;
  if (fc.windKind === 'up') return { f, wind: { speed: Math.max(w.speed + 2, w.speed * rng.range(1.5, 2.1)),
      to: w.to + rng.normal(0, 0.3) }, say: 'windup' };
  return { f, wind: { speed: w.speed * rng.range(0.9, 1.3) + 0.5,
      to: w.to + (rng.chance(0.5) ? 1 : -1) * rng.range(1.2, 2.4) }, say: 'swing' };
}

/** @typedef {{ f: number, t: number, rain: number, kind: Precip, temp: number, wind: number, to: number }} WxPoint */

// --- the weather on the course, second by second -----------------------------------------
export class LiveWeather {
  /** @param {Race} race @param {Forecast} fc @param {RNG} rng */
  constructor(race, fc, rng) {
    this.race = race; this.fc = fc;
    this.events = realise(fc, rng);
    this.ei = 0;
    this.rain = fc.rain0;
    /** @type {Precip} */
    this.kind = fc.kind0 ?? 'rain';
    this.tgt = { rain: fc.rain0, temp: fc.temp, wind: { ...fc.wind } };
    this.temp = fc.temp;
    this.wind = { ...fc.wind };
    // ground wetness against an ordinary day here. Rain only ever adds to it (nothing dries in
    // half an hour), so where it usually rains on race day the ground starts a little firmer
    // and a typical day's rain brings it back to the calibrated going by halfway.
    this.off = fc.base * SOAK * (race.D / 5.2) * 0.5; // the start-line allowance for a venue that is usually wet
    this.wet = fc.ground - this.off;
    this.snow = 0; // snow lying on the grass, 0-1
    this.lain = fc.type === 'snow' ? clamp(0.35 + fc.rain0 * 0.5, 0, 0.7) : 0; // and what lay when it began: only seen, the race goes by the snow since
    this.fog = fc.sky === 'fog' ? 1 : 0;
    /** @type {WxPoint[]} */
    this.hist = [];
    /** @type {{ t: number, f: number, text: string }[]} */
    this.said = [];
    /** @type {number|undefined} */
    this.rainFrom = undefined;
    /** @type {number|undefined} the fraction run, as an online host told it with its results (js/net/skySync.js) */
    this.led = undefined;
    /** how much of the heat's cost there is, and what makes an average day on a track cost nothing (trackDay.js) */
    const relay = /** @type {{ relay?: { legs: number[] } }} */ (/** @type {unknown} */ (race)).relay, runs = relay ? race.D / relay.legs.length : race.D; // (what one runner runs of it)
    this.hot = heatIn(race, runs); this.zero = zeroOf(race.course, runs, RAIN_COST, this.hot);
    this.windT = 0; this.eT = 0; this.wetE = this.wet; this.windE = { ...this.wind };
    // the race's average weather, for rating the results (rating.js raceDay)
    this.acc = { t: 0, wet: 0, wx: 0, heat: 0 };
    this.apply(true, 0);
  }
  /** fraction of the race the leader has run */
  lead() { if (this.led != null) return this.led; let m = 0; for (const r of this.race.runners) if (r.s > m) m = r.s; return clamp(m / this.race.D, 0, 1); }
  /** whether snow may lie at any time in this race */
  get canSnow() { return this.lain > 0 || this.frozen || this.events.some((e) => 'kind' in e && (e.kind === 'snow' || e.kind === 'sleet')); }
  /** the rain since the start, as `wet` counts it: what a track is wet with (last week's has long run off it) */
  get fell() { return this.wet - this.fc.ground + this.off; }
  get frozen() { return this.kind === 'snow' || this.kind === 'sleet'; }
  /** @param {number} dt */
  step(dt) {
    const race = this.race, f = this.lead();
    while (this.ei < this.events.length && this.events[this.ei].f <= f) this.fire(this.events[this.ei++]);
    /** @param {number} tau */
    const k = (tau) => 1 - Math.exp(-dt / tau);
    this.rain += (this.tgt.rain - this.rain) * k(25);
    this.temp += (this.tgt.temp - this.temp) * k(60);
    const tw = this.tgt.wind;
    this.wind.speed += (tw.speed - this.wind.speed) * k(30);
    this.wind.to += (tw.to - this.wind.to) * k(30);
    if (this.rain > 0.2) this.fog = Math.max(0, this.fog - dt / 240); // rain clears the mist
    this.wet = Math.min(1.2, this.wet + dt * SOAK * (this.frozen ? 0.5 : 1) * this.rain);
    if (this.frozen && this.temp <= 1.5) this.snow =
        clamp(this.snow + dt * this.rain * (this.kind === 'snow' ? 1 : 0.15) / 500, 0, 1);
    else this.snow = Math.max(0, this.snow - dt / 1500);
    this.apply(false, dt);
    const tr = race.track, A = this.acc;
    A.t += dt; A.wet += tr.wet * dt; A.wx += tr.wxK * dt; A.heat += tr.heat * dt;
    if (!this.hist.length || f - this.hist[this.hist.length - 1].f >= 0.05) this.hist.push(this.point(f));
  }
  /** @param {number} f @returns {WxPoint} */
  point(f) { return { f, t: this.race.t, rain: this.rain, kind: this.kind, temp: this.temp, wind: this.wind.speed,
      to: this.wind.to }; }
  /**
   * Push the weather into the course: soft ground, the wind on each stretch, the heat.
   * @param {boolean} force @param {number} dt
   */
  apply(force, dt) {
    const race = this.race, tr = race.track;
    tr.wet = this.wet + this.snow * 0.3;
    tr.wxK = (1 + RAIN_COST * this.rain + SNOW_COST * this.snow) * this.zero;
    tr.heat = heatCost(this.temp, this.hot);
    this.windT += dt; this.eT += dt;
    const dw = Math.abs(this.wind.speed - this.windE.speed) + Math.abs(this.wind.to - this.windE.to) * 2;
    if (force || (this.windT > 2 && dw > 0.15)) {
      this.windT = 0; this.windE = { ...this.wind }; this.eT = 0; this.wetE = this.wet;
      race.wind = { speed: this.wind.speed, to: this.wind.to };
      tr.setWind(race.plan, race.wind); // recomputes the pacing integral too
    } else if (this.eT > 2 && Math.abs(this.wet - this.wetE) > 0.02) {
      this.eT = 0; this.wetE = this.wet;
      tr.refreshE();
    }
  }
  /** @param {WeatherEvent} e */
  fire(e) {
    if ('rain' in e) this.tgt.rain = e.rain;
    if ('kind' in e && e.kind) this.kind = e.kind;
    if ('temp' in e && e.temp != null) this.tgt.temp = Math.round(e.temp);
    if ('wind' in e) this.tgt.wind = { ...e.wind };
    const text = this.line(e);
    this.race.log(text, 'weather'); this.said.push({ t: this.race.t, f: e.f, text });
    if (e.say === 'starts' || e.say === 'heavier') this.rainFrom ??= e.f;
  }
  /** What the commentary says when the weather turns. @param {WeatherEvent} e */
  line(e) {
    switch (e.say) {
      case 'starts': {
        const K = kindWord(e.kind, e.rain);
        if (K === 'snow') return `It's starting to snow${this.temp <= 1 ? ', and it\'s settling' : ''}.`;
        return K === 'sleet' ? 'It\'s sleeting now.' : `It's started to ${K}.`;
      }
      case 'heavier': {
        const K = kindWord(e.kind ?? this.kind, e.rain), where = this.softSpot();
        if (K === 'snow') return 'The snow\'s heavier now and lying on the grass.';
        if (K === 'sleet') return 'The sleet\'s getting heavier.';
        return `The rain's getting heavier.${where ? ` ${where}` : ''}`;
      }
      case 'easing': return `The ${kindWord(this.kind, this.rain)} is easing off.`;
      case 'stops': return `The ${kindWord(this.kind, this.rain)} has stopped.`;
      case 'windup': return `The wind's up to ${Math.round(e.wind.speed)} m/s.${this.exposed(e.wind)}`;
      case 'swing': return `The wind's swung around to the ${windFrom(e.wind.to)}.${this.exposed(e.wind)}`;
    }
  }
  /** What's said of the soft stretch the field will feel the rain on: the most cut-up so far, else the lowest. */
  softSpot() {
    const tr = this.race.track;
    /** @param {{ start: number, end: number }} x */
    const mid = (x) => Math.min(tr.D, (x.start + x.end) >> 1);
    let spot = null, best = -1;
    for (const x of tr.sections) {
      if (x.end - x.start <= 80 || tr.soak[Math.min(tr.D, x.start + 10)] <= 0.3) continue;
      const i = mid(x);
      const v = (tr.mudness[i] - (tr.mud0?.[i] ?? tr.mudness[i])) * 3
        - (tr.elev[i] - tr.minE) / Math.max(1, tr.maxE - tr.minE) + tr.soak[i];
      if (v > best) { best = v; spot = x; }
    }
    if (!spot) return null;
    const low = tr.elev[mid(spot)] < tr.minE + (tr.maxE - tr.minE) * 0.35 && tr.maxE - tr.minE > 8;
    if (saysWhere(spot.name)) return `It's churning up ${onStretch(spot.name)}.`;
    return `${low ? `The bottom of ${spot.name.replace(/^The /, 'the ')}` : spot.name} is churning up.`;
  }
  /** The most exposed stretch running into a given wind. @param {Wind} w */
  exposed(w) {
    const tr = this.race.track, P = this.race.plan;
    const wx = Math.cos(w.to), wy = Math.sin(w.to);
    let best = null, bh = 0.9;
    const s0 = this.lead() * tr.D;
    for (const x of tr.sections) {
      if (x.end - x.start < 150 || x.terrain === 'woods' || x.end < s0 + 50) continue;
      let h = 0, n = 0;
      for (let i = x.start; i < x.end; i += 10) {
        const [tx, ty] = wayAt(P, tr, i), L = Math.hypot(tx, ty) || 1;
        h += -(wx * tx + wy * ty) / L; n++;
      }
      h /= Math.max(1, n);
      if (h > bh * 0.75 && (!best || h > bh)) { best = x; bh = h; }
    }
    return best ? ` A headwind ${onStretch(best.name)}.` : '';
  }
  /** What the renderers and the HUD need, now. */
  state() {
    return { rain: this.rain, kind: this.kind, snowing: this.frozen && this.rain > 0.05, temp: this.temp,
        wind: this.wind, wet: this.wet,
      snow: this.lain + (1 - this.lain) * this.snow, fog: this.fog, dark: clamp((this.fc.sky === 'clear' ? 0 : 0.15) + this.rain * 0.55, 0, 0.6) };
  }
  chip() {
    const r = this.rain, w = this.wind.speed;
    let sky = this.fc.sky === 'clear' && !this.rainFrom ? 'Dry' : 'Dry, cloudy';
    if (this.fog > 0.4) sky = 'Fog'; else if (this.fc.type === 'mist' && !this.rainFrom) sky = 'Mist';
    if (r > 0.05) sky = `${cap(intensityWord(r))} ${kindWord(this.kind, r)}`;
    const firm = this.wet + this.off < -0.12;
    const ground = this.ground(['ground firm', 'ground soft', 'ground heavy', 'snow lying'], firm);
    return { text: `${sky} · ${minus(Math.round(this.temp))}°C · wind ${Math.round(w)} m/s${ground}`,
      wet: r > 0.05 || this.wet > 0.2, cold: this.temp <= 3 };
  }
  /**
   * The ground now, after ' · ', or nothing to say.
   * @param {[string, string, string, string]} w firm, soft, heavy, snow @param {boolean} firm
   */
  ground(w, firm) {
    if (this.race.course.track) return this.fell > 0.04 || this.rain > 0.12 ? ' · track wet' : ''; // (nothing soaks in)
    let g = firm ? w[0] : '';
    if (Math.max(this.snow, this.lain) > 0.25) g = w[3];
    else if (this.wet > 0.35) g = w[2];
    else if (this.wet > 0.12) g = w[1];
    return g ? ' · ' + g : '';
  }
  /**
   * The rain over the race, for the results page.
   * @param {WxPoint} first @param {WxPoint} last @param {WxPoint} peak @param {(f: number) => string} km
   */
  rainStory(first, last, peak, km) {
    /** @param {WeatherEvent['say']} say */
    const find = (say) => this.events.find((e) => e.say === say);
    const K = kindWord(peak.kind, peak.rain);
    if (peak.rain < 0.06) return ({ partly: 'Dry, partly cloudy', mist: 'Mist, dry', wind: 'Dry and windy', heat: 'Dry and hot' })[/** @type {'mist'} */ (this.fc.type)] ?? ({ fog: 'Fog, dry', clear: 'Dry and clear', overcast: 'Dry, overcast' })[this.fc.sky];
    if (first.rain >= 0.06 && last.rain >= 0.06) {
      if (peak.rain - first.rain <= 0.2) return `${cap(intensityWord(peak.rain))} ${K} throughout`;
      const by = km(find('heavier')?.f ?? peak.f);
      return `${cap(kindWord(first.kind, first.rain))} from the start, ${intensityWord(peak.rain)} by ${by}`;
    }
    const until = this.events.find((e) => e.say === 'stops' || e.say === 'easing')?.f ?? 0.5;
    if (first.rain >= 0.06) return `${cap(K)} until ${km(until)}`;
    const off = this.events.find((e) => e.say === 'easing' && e.f < this.lead());
    let end = peak.rain > 0.55 ? ', heavy by the finish' : '';
    if (off) end = `, easing by ${km(off.f)}`;
    return `${cap(K)} from ${km(find('starts')?.f ?? peak.f)}${end}`;
  }
  /** The conditions for the results page. */
  summary() {
    const h = this.hist.length ? this.hist : [this.point(0)];
    const D = this.race.D;
    /** @param {number} f */
    const km = (f) => (this.race.course.country === 'USA' && D < 7000 ?
        `${((f * D) / 1609.344).toFixed(1)} mi` : `${Math.max(1, Math.round((f * D) / 1000))} km`);
    const first = h[0], last = h[h.length - 1];
    const peak = h.reduce((a, b) => (b.rain > a.rain ? b : a), first);
    const rain = this.rainStory(first, last, peak, km);
    const t0 = Math.round(first.temp), t1 = Math.round(last.temp);
    const w0 = first.wind, w1 = last.wind;
    let wind = w1 - w0 > 1.5 ?
        `wind rising from ${Math.round(w0)} to ${Math.round(w1)} m/s` : `wind ${Math.round(w0)} m/s`;
    if (Math.abs(last.to - first.to) > 1) wind = `wind swung around to the ${windFrom(last.to)}, ${Math.round(w1)} m/s`;
    const ground = this.ground(['firm ground', 'soft ground', 'heavy ground', 'snow on the ground'],
        this.fc.ground < -0.12);
    return [rain, Math.abs(t1 - t0) >= 2 ? `${minus(t0)}°C falling to ${minus(t1)}°C` : `${minus(t0)}°C`, wind].join(' · ') + ground;
  }
}
