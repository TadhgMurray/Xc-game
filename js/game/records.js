// The records book: course records, the all-time top 10 per course (or track venue), division and
// distance, the all-time list by rating, meet records and personal bests, from every race finished
// in any mode. Kept in localStorage; championship history is read from the career save.

import { store, fmtTime } from '../util.js';
import { DIVISIONS, COURSES, TRACKS, TRACK_EVENTS, courseById, eventName, raceDistance,
  xcDist } from '../data/courses.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { fullName } from '../sim/athlete.js';
import { rateRace, rate, usualDay } from '../sim/rating.js';

/** @typedef {import('./f2types.js').Race} Race */
/** @typedef {import('./f2types.js').Runner} Runner */
/** @typedef {import('./f2types.js').Career} Career */
/** @typedef {'quick' | 'career' | 'manager' | 'coach'} Mode */
/** @typedef {import('./f2types.js').Tier} Tier */
/** @template T @typedef {import('./f2types.js').Dict<T>} Dict */
/**
 * A mark in the book: time, name, team, date, mode, meet, season label, place, mine, rating.
 * @typedef {{ t: number, n: string, tm: string, d: string, m: Mode, mt: string, y: string, pl: number,
 *   me: 0 | 1, r?: number }} Mark
 * @typedef {Mark & { venue: string, vn: string, D: number, trk: boolean, f: number, ev: number, est?: 1 }} RatedMark
 * @typedef {Mark & { venue: string, div: string, D: number, meet: string }} MeetMark
 * @typedef {{ t: number, d: string, mt: string, y: string, venue: string, vn: string, pl: number, div: string,
 *   D: number }} PB
 * @typedef {{ r: number, t: number, d: string, mt: string, venue: string, vn: string, D: number, trk: boolean,
 *   f: number, ev: number }} BestRating
 * @typedef {{ name: string, kind: 'career' | 'quick', sex: string, rows: Dict<PB>, best?: BestRating }} PBOwner
 * @typedef {{ v: 1, rv?: 1, marks: Dict<Mark[]>, meets: Dict<MeetMark>, pbs: Dict<PBOwner>,
 *   venues: Dict<{ name: string, place: string, track: boolean }>, rated: Dict<RatedMark[]> }} Book
 * @typedef {{ t: string, k: '' | 'good' }} Line
 * @typedef {{ lines: Line[], record?: boolean, meetRecord?: boolean, pb?: boolean }} Recorded
 */

const KEY = 'harrier.records';
const TOP = 10;
const TOP_RATED = 25; // the all-time list by rating, across every course and track
/** @type {Dict<string>} */
const MODE_LABEL = { quick: 'Quick race', career: 'Career', manager: 'Team manager', coach: 'Coach' };
/** @param {string} m */
export const modeLabel = (m) => MODE_LABEL[m] ?? '';
/** @type {Record<Tier, string>} */
const TIER_LABEL = { hs: 'High school', college: 'College', pro: 'Pro' };
const CHAMP_KEYS = new Set(['conf', 'state', 'regional', 'nationals', 'trials', 'worlds', 'tconf', 'tsect', 'tstate',
  'tnats', 'tregional', 'tncaa', 'tusa', 'tzurich']);

const DIVS = /** @type {Dict<{ sex: 'M' | 'F', tier: Tier }>} */ (DIVISIONS);
/** @param {string} div */
const divOf = (div) => DIVS[div] ?? { sex: 'M', tier: 'hs' };
/** @param {string} id */
const courseOf = (id) => courseById(id);
/** @param {string} d @returns {d is import('../sim/types.js').DivKey} */
const isDiv = (d) => Object.hasOwn(DIVISIONS, d);

// Real-world marks for context. Only ones with a known source; anything uncertain is left out.
/** @type {{ venue: string, div: string, D: number, t: number, who: string, what: string }[]} */
export const REAL_RECORDS = [
  { venue: 'lavern', div: 'colM', D: 10000, t: 28 * 60 + 27.7, who: 'Elsingi Kipruto (Louisville)',
    what: 'Course record, 2026 NCAA Championships. The old record was Sam Chelanga (Liberty), 28:41.3 in 2009.' },
  { venue: 'lavern', div: 'colW', D: 6000, t: 18 * 60 + 44.3, who: 'Hannah Gapes (NC State)',
    what: 'Course record, 2026 NCAA Championships' },
  { venue: 'mtsac', div: 'hsB', D: 4715, t: 14 * 60 + 23, who: 'Austin Tamagno (Brea Olinda)',
    what: 'Course record on the traditional layout, 2014. The course changed in 2024.' },
  { venue: 'moesgaard', div: 'proM', D: 10240, t: 31 * 60 + 40, who: 'Joshua Cheptegei (Uganda)',
    what: 'Winning time, 2019 World Cross Country Championships' },
  { venue: 'moesgaard', div: 'proW', D: 10240, t: 36 * 60 + 14, who: 'Hellen Obiri (Kenya)',
    what: 'Winning time, 2019 World Cross Country Championships' },
  { venue: 'bathurst', div: 'proM', D: 10000, t: 29 * 60 + 17, who: 'Jacob Kiplimo (Uganda)',
    what: 'Winning time, 2023 World Cross Country Championships' },
  { venue: 'bathurst', div: 'proW', D: 10000, t: 33 * 60 + 48, who: 'Beatrice Chebet (Kenya)',
    what: 'Winning time, 2023 World Cross Country Championships' },
  { venue: 'belgrade', div: 'proM', D: 10000, t: 28 * 60 + 9, who: 'Jacob Kiplimo (Uganda)',
    what: 'Winning time, 2024 World Cross Country Championships' },
  { venue: 'belgrade', div: 'proW', D: 10000, t: 31 * 60 + 5, who: 'Beatrice Chebet (Kenya)',
    what: 'Winning time, 2024 World Cross Country Championships' },
  { venue: 'apalachee', div: 'colM', D: 10000, t: 28 * 60 + 33.1, who: 'Conner Mantz (BYU)',
    what: 'Winning time, 2021 NCAA Championships' },
  { venue: 'apalachee', div: 'colW', D: 6000, t: 19 * 60 + 25.4, who: 'Whittni Orton (BYU)',
    what: 'Winning time, 2021 NCAA Championships' },
  { venue: 'osu', div: 'colM', D: 10000, t: 28 * 60 + 43.6, who: 'Charles Hicks (Stanford)',
    what: 'Course record, 2022 NCAA Championships' },
  { venue: 'osu', div: 'colW', D: 6000, t: 19 * 60 + 27.7, who: 'Katelyn Tuohy (NC State)',
    what: 'Winning time, 2022 NCAA Championships' },
  { venue: 'hayward', div: 'proW', D: 1500, t: 3 * 60 + 48.68, who: 'Faith Kipyegon (Kenya)',
    what: 'World record, Prefontaine Classic 2025' },
  { venue: 'hayward', div: 'proW', D: 5000, t: 13 * 60 + 58.06, who: 'Beatrice Chebet (Kenya)',
    what: 'World record, Prefontaine Classic 2025' },
  { venue: 'hayward', div: 'proW', D: 10000, t: 28 * 60 + 54.14, who: 'Beatrice Chebet (Kenya)',
    what: 'World record, Prefontaine Classic 2024' },
  { venue: 'stanford', div: 'proM', D: 10000, t: 26 * 60 + 59.6, who: 'Chris Solinsky (USA)',
    what: 'American record in his 10,000 debut, Payton Jordan Invitational 2010; '
      + 'the first non-African under 27 minutes' },
  { venue: 'stanford', div: 'proW', D: 10000, t: 30 * 60 + 19.38, who: 'Werknesh Kidane (Ethiopia)',
    what: 'Payton Jordan 2005, then a US all-comers record' },
  { venue: 'stanford', div: 'colW', D: 10000, t: 31 * 60 + 18.07, who: 'Lisa Koll (Iowa State)',
    what: 'Collegiate record, Stanford Invitational 2010' },
  { venue: 'louis2', div: 'proM', D: 1500, t: 3 * 60 + 26.69, who: 'Asbel Kiprop (Kenya)',
    what: 'Herculis 2015. Jakob Ingebrigtsen came within 0.04 s of it here in 2024 (3:26.73).' },
  { venue: 'louis2', div: 'proW', D: 1500, t: 3 * 60 + 50.07, who: 'Genzebe Dibaba (Ethiopia)',
    what: 'World record, Herculis 2015' },
  { venue: 'louis2', div: 'proW', D: 3001, t: 8 * 60 + 44.32, who: 'Beatrice Chepkoech (Kenya)',
    what: 'World record, Herculis 2018 (20 July), more than eight seconds under the old record' },
  { venue: 'louis2', div: 'proM', D: 5000, t: 12 * 60 + 35.36, who: 'Joshua Cheptegei (Uganda)',
    what: 'World record, Herculis 2020' },
  { venue: 'bislett', div: 'proM', D: 1500, t: 3 * 60 + 27.95, who: 'Jakob Ingebrigtsen (Norway)',
    what: 'European record, Bislett Games 2023. The Dream Mile record is Hicham El Guerrouj\'s 3:44.90 (1997).' },
  { venue: 'bislett', div: 'proW', D: 5000, t: 14 * 60 + 11.15, who: 'Tirunesh Dibaba (Ethiopia)',
    what: 'World record, Bislett Games 2008' },
  { venue: 'letzigrund', div: 'proM', D: 5000, t: 12 * 60 + 41.86, who: 'Haile Gebrselassie (Ethiopia)',
    what: 'World record, Weltklasse Zürich 1997, in the old Letzigrund (rebuilt in 2007)' },
  // indoors (1609 is the mile, 3219 the two mile)
  { venue: 'armory', div: 'proM', D: 1609, t: 3 * 60 + 46.63, who: 'Yared Nuguse (USA)',
    what: 'World indoor record, Wanamaker Mile, Millrose Games 2025' },
  { venue: 'armory', div: 'proM', D: 3000, t: 7 * 60 + 22.91, who: 'Grant Fisher (USA)',
    what: 'World indoor record, Millrose Games 2025' },
  { venue: 'armory', div: 'proM', D: 3219, t: 8 * 60 + 0.67, who: 'Josh Kerr (Great Britain)',
    what: 'World best, Millrose Games 2024' },
  { venue: 'armory', div: 'proW', D: 1609, t: 4 * 60 + 16.41, who: 'Elle St. Pierre (USA)',
    what: 'Wanamaker Mile record, Millrose Games 2024' },
  { venue: 'bu', div: 'proM', D: 5000, t: 12 * 60 + 44.09, who: 'Grant Fisher (USA)',
    what: 'World indoor record, David Hemery Valentine Invitational 2025' },
  { venue: 'bu', div: 'hsB', D: 1609, t: 3 * 60 + 56.66, who: 'Owen Powell',
    what: 'National high school indoor record, Terrier DMR Challenge' },
  { venue: 'tyson', div: 'colM', D: 1609, t: 3 * 60 + 58.94, who: 'Carter Cutting (BYU)',
    what: 'Winning time, 2026 NCAA Indoor Championships' },
  { venue: 'tyson', div: 'colW', D: 1609, t: 4 * 60 + 40.06, who: 'Wilma Nielsen (Oregon)',
    what: 'Winning time, 2026 NCAA Indoor Championships' },
  { venue: 'tyson', div: 'colM', D: 5000, t: 13 * 60 + 36.58, who: 'Habtom Samuel (New Mexico)',
    what: 'Winning time, 2026 NCAA Indoor Championships' },
  { venue: 'tyson', div: 'colW', D: 5000, t: 15 * 60 + 0.12, who: 'Jane Hedengren (BYU)',
    what: 'Winning time, 2026 NCAA Indoor Championships' },
  { venue: 'abq', div: 'proM', D: 3000, t: 7 * 60 + 55.76, who: 'Yared Nuguse (USA)',
    what: 'Winning time, 2024 US Indoor Championships' },
  { venue: 'abq', div: 'proW', D: 3000, t: 8 * 60 + 54.4, who: 'Elle St. Pierre (USA)',
    what: 'Winning time, 2024 US Indoor Championships' },
  { venue: 'ganscreek', div: 'colM', D: 10000, t: 28 * 60 + 33.9, who: 'Habtom Samuel (New Mexico)',
    what: 'Winning time, 2025 NCAA Championships' },
  { venue: 'ganscreek', div: 'colW', D: 6000, t: 18 * 60 + 25.4, who: 'Doris Lemngole (Alabama)',
    what: 'Winning time, 2025 NCAA Championships, reported as a course record' },
  { venue: 'lehigh', div: 'colM', D: 8000, t: 23 * 60 + 2.4, who: 'Parker Wolfe (North Carolina)',
    what: 'Course record, Paul Short Run 2022' },
  { venue: 'lehigh', div: 'colW', D: 6000, t: 19 * 60 + 23.8, who: 'Chloe Thomas (UConn)',
    what: 'Paul Short Run record, 2024' },
  { venue: 'abbotstown', div: 'proM', D: 10000, t: 30 * 60 + 15, who: 'Jakob Ingebrigtsen (Norway)',
    what: 'Winning time, 2021 European Championships' },
  { venue: 'abbotstown', div: 'proW', D: 8000, t: 26 * 60 + 34, who: 'Karoline Bjerkeli Grøvdal (Norway)',
    what: 'Winning time, 2021 European Championships' },
  { venue: 'italica', div: 'proM', D: 9550, t: 27 * 60 + 36, who: 'Rodrigue Kwizera (Burundi)',
    what: 'Winning time, Cross de Itálica 2026, his third win there' },
  { venue: 'elgoibar', div: 'proM', D: 9707, t: 29 * 60 + 33, who: 'Berihu Aregawi (Ethiopia)',
    what: 'Winning time, Cross de Elgoibar 2026' },
  { venue: 'elgoibar', div: 'proW', D: 7620, t: 25 * 60 + 23, who: 'Winfred Yavi (Bahrain)',
    what: 'Winning time, Cross de Elgoibar 2026' },
  { venue: 'panorama', div: 'colM', D: 10000, t: 28 * 60 + 37.7, who: 'Graham Blanks (Harvard)',
    what: 'Winning time, 2023 NCAA Championships' },
  { venue: 'panorama', div: 'colW', D: 6000, t: 18 * 60 + 55.2, who: 'Parker Valby (Florida)',
    what: 'Winning time, 2023 NCAA Championships' },
  { venue: 'tomsawyer', div: 'colM', D: 10000, t: 28 * 60 + 31.3, who: 'Kennedy Kithuka (Texas Tech)',
    what: 'Winning time, 2012 NCAA Championships' },
  { venue: 'tomsawyer', div: 'colW', D: 6000, t: 19 * 60 + 27.9, who: 'Betsy Saina (Iowa State)',
    what: 'Winning time, 2012 NCAA Championships' },
  { venue: 'woodward', div: 'hsB', D: 5000, t: 14 * 60 + 24.0, who: 'German Fernandez (Riverbank)',
    what: 'CIF state meet record, 2007' },
  { venue: 'woodward', div: 'hsG', D: 5000, t: 16 * 60 + 20, who: 'Summer Wilson',
    what: 'Winning time, 2025 CIF State Championships' },
  { venue: 'detweiller', div: 'hsB', D: 4828, t: 13 * 60 + 49.86, who: 'Josh Methner (Edwardsville)',
    what: 'IHSA state meet record, 2019. Craig Virgin ran 13:50.6 here in 1972.' },
  { venue: 'kololo', div: 'proM', D: 9858, t: 28 * 60 + 24, who: 'Geoffrey Kamworor (Kenya)',
    what: 'Winning time, 2017 World Cross Country Championships' },
  { venue: 'kololo', div: 'proW', D: 9858, t: 31 * 60 + 57, who: 'Irene Cheptai (Kenya)',
    what: 'Winning time, 2017 World Cross Country Championships' },
  { venue: 'fukuoka', div: 'proM', D: 12000, t: 35 * 60 + 40, who: 'Kenenisa Bekele (Ethiopia)',
    what: 'Winning time, 2006 World Cross Country Championships' },
  { venue: 'fukuoka', div: 'proW', D: 8000, t: 25 * 60 + 21, who: 'Tirunesh Dibaba (Ethiopia)',
    what: 'Winning time, 2006 World Cross Country Championships' },
  { venue: 'bydgoszcz', div: 'proM', D: 11148, t: 32 * 60 + 45, who: 'Japheth Korir (Kenya)',
    what: 'Winning time, 2013 World Cross Country Championships, in snow' },
  { venue: 'bydgoszcz', div: 'proW', D: 7488, t: 24 * 60 + 24, who: 'Emily Chebet (Kenya)',
    what: 'Winning time, 2013 World Cross Country Championships, in snow' },
  { venue: 'mandria', div: 'proM', D: 9672, t: 29 * 60 + 33, who: 'Jakob Ingebrigtsen (Norway)',
    what: 'Winning time, 2022 European Championships' },
  { venue: 'mandria', div: 'proW', D: 7662, t: 26 * 60 + 25, who: 'Karoline Bjerkeli Grøvdal (Norway)',
    what: 'Winning time, 2022 European Championships' },
];
/** @param {string} venue @param {string} div @param {number} D */
export const realRecord = (venue, div, D) =>
  REAL_RECORDS.find((r) => r.venue === venue && r.div === div && r.D === D) ?? null;

// --- the book -------------------------------------------------------------------------
/** @returns {Book} */
const empty = () => ({ v: 1, rv: 1, marks: {}, meets: {}, pbs: {}, venues: {}, rated: {} });
const SECTIONS = /** @type {const} */ (['marks', 'meets', 'pbs', 'venues', 'rated']);
/** @returns {Book} */
export function loadBook() {
  const b = /** @type {Book | null} */ (store.get(KEY, null));
  if (b?.v !== 1) return empty();
  const raw = /** @type {Partial<Book>} */ (b); // a saved book: any section may be missing
  for (const k of SECTIONS) if (typeof raw[k] !== 'object') b[k] = {};
  if (!raw.rv) { rateBook(b); saveBook(b); } // books from before performance ratings
  return b;
}
/** @param {Book} b */
const saveBook = (b) => store.set(KEY, b);
export function clearBook() { store.del(KEY); }

/** @param {string} venue @param {Book} b */
const venueName = (venue, b) => courseOf(venue)?.name ?? b.venues[venue]?.name ?? venue;
/**
 * Rate the marks of a book from before ratings on each course's usual day (the weather wasn't kept).
 * @param {Book} b
 */
function rateBook(b) {
  b.rv = 1;
  for (const [k, list] of Object.entries(b.marks)) {
    const [venue, div, D] = k.split('|');
    // a career's local track runs on a standard oval
    const course = courseOf(venue) ?? (b.venues[venue]?.track ? courseOf('drake') : null);
    const dv = DIVS[div];
    if (!course || !dv || !isDiv(div) || !list) continue;
    for (const e of list) {
      if (e.r != null || !(e.t > 0)) continue;
      try {
        const rt = rate(e.t, { course, D: +D, sex: dv.sex, day: usualDay(course), div });
        if (!rt) continue;
        e.r = rt.pts;
        addRated(b, div, { ...e, venue, vn: venueName(venue, b), D: +D, trk: !!course.track, f: rt.flat,
          ev: rt.ev, est: 1 });
      } catch (err) { console.warn('rating book', err); }
    }
  }
}
/**
 * Keep the best TOP_RATED by rating for a division (one row per race and runner).
 * @param {Book} b
 * @param {string} div
 * @param {RatedMark} row
 */
function addRated(b, div, row) {
  const list = b.rated[div] ?? [];
  if (list.some((x) => x.t === row.t && x.n === row.n && x.d === row.d && x.venue === row.venue)) return;
  list.push(row);
  list.sort((a, c) => (c.r ?? 0) - (a.r ?? 0) || a.t - c.t);
  b.rated[div] = list.slice(0, TOP_RATED);
}

/** @param {string} s */
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/**
 * A venue is the course id, or for a career's local track (a renamed stadium) its own name.
 * @param {{ id: string, name: string }} course
 */
export function venueOf(course) {
  return courseOf(course.id)?.name === course.name ? course.id : 'v:' + slug(course.name);
}
/** @param {string} venue @param {string} div @param {number} D */
const markKey = (venue, div, D) => `${venue}|${div}|${Math.round(D)}`;
/** @param {string} venue @param {string} div @param {number} D @param {boolean} track */
const pbKeyOf = (venue, div, D, track) => (track ? `trk|${div}|${Math.round(D)}` : markKey(venue, div, D));
/** @param {number} t @param {boolean} [track] */
export const fmtMark = (t, track) => fmtTime(t, track ? 2 : 1);
/** @param {number} D @param {boolean} [track] */
export const distText = (D, track) => (track ? eventName(D) : xcDist(Math.round(D)));
/** @param {number} n */
const pad = (n) => String(n).padStart(2, '0');
/** @param {Date} x */
const isoDate = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
/** @param {number} t */
const t2 = (t) => +t.toFixed(2);

// The career whose races are being recorded (the hub sets it): a shared or team career's runner
// keeps their own PBs, not the one-player save's.
/** @type {Career | null} */
let bookCareer = null;
/** @param {Career | null | undefined} c */
export const setBookCareer = (c) => { bookCareer = c?.ath ? c : null; };

/**
 * @typedef {{ mode?: string, myTeam?: string | null, now?: Date, career?: Career | null,
 *   dynasty?: { season?: number } | null }} RecordOpts
 * @typedef {{ m: Mode, season: string, career: Career | null }} RecordCtx
 * @typedef {{ time: number, s?: number, meet?: string, tier?: Tier, venue?: string }} SavedPR
 * @typedef {Pick<Career, 'sex' | 'seed' | 'ath'> & { prs?: Partial<Record<string, SavedPR>>,
 *   track?: { prs?: Partial<Record<number, SavedPR>> } }} SavedCareer a career save, maybe from an older version
 */
/**
 * @param {Race} race
 * @param {RecordOpts} o
 * @returns {RecordCtx}
 */
function contextOf(race, o) {
  if (o.mode === 'coach') return { m: 'coach', season: '', career: null };
  if (o.mode === 'manager') {
    const d = o.dynasty !== undefined ? o.dynasty : store.get('harrier.dynasty');
    return { m: 'manager', season: d?.season ? `Season ${d.season}` : '', career: null };
  }
  if (race.cfg.raceDay) return { m: 'quick', season: '', career: null };
  /** @type {Career | null} */
  const career = o.career !== undefined ? o.career : bookCareer ?? store.get('harrier.career');
  const season = career?.ath ? `${TIER_LABEL[career.tier]} year ${career.year || 1}`.trim() : '';
  return { m: 'career', season, career };
}

/**
 * Everything one race's records need, worked out once.
 * @typedef {{ race: Race, book: Book, out: Recorded, ctx: RecordCtx, res: { r: Runner, place: number }[],
 *   trk: boolean, D: number, div: string, venue: string, date: string, where: string, mt: string,
 *   W: Runner & { time: number }, rr: import('./f2types.js').RaceRatings | null,
 *   entry: (r: Runner, place: number) => Mark, fm: (t: number) => string, who: (r: Runner) => string }} Rec
 */

/**
 * Record a finished race. Returns lines for the results screen. Safe to call more than once.
 * @param {Race} race
 * @param {RecordOpts} [opts]
 * @returns {Recorded}
 */
export function recordRace(race, opts = {}) {
  if (race._records) return /** @type {Recorded} */ (race._records);
  /** @type {Recorded} */
  const out = { lines: [] };
  race._records = out;
  const res = race.results().filter((x) => x.r.time != null && isFinite(x.r.time));
  if (!res.length) return out;
  const book = loadBook();
  const trk = !!race.course.track, D = trk ? race.ev ?? race.D : race.D;
  const venue = venueOf(race.course);
  if (venue.startsWith('v:')) book.venues[venue] = { name: race.course.name,
    place: race.course.place ?? '', track: trk };
  const ctx = contextOf(race, opts);
  const date = isoDate(opts.now ?? new Date()), mt = race.meetName;
  /** @param {Runner} r */
  const mine = (r) => r.isPlayer || (ctx.m === 'manager' && !!opts.myTeam && r.teamId === opts.myTeam)
    || (ctx.m === 'coach' && r.ath.id === 'me');
  /** @type {import('./f2types.js').RaceRatings | null} */
  let rr = null;
  try { rr = race._ratings ?? (race._ratings = rateRace(race)); } catch (e) { console.warn('ratings', e); }
  /** @type {Rec} */
  const x = {
    race, book, out, ctx, res, trk, D, div: race.divKey, venue, date, where: race.course.name, mt,
    W: /** @type {Runner & { time: number }} */ (res[0].r), rr,
    entry: (r, place) => {
      const rt = rr?.by.get(r.ath.id);
      return { t: t2(r.time ?? 0), n: fullName(r.ath), tm: r.team?.name ?? '', d: date, m: ctx.m, mt,
        y: ctx.season, pl: place,
        me: mine(r) ? 1 : 0, ...(rt ? { r: rt.pts } : {}) };
    },
    fm: (t) => fmtMark(t, trk),
    who: (r) => (r.isPlayer ? 'You' : fullName(r.ath)),
  };
  courseRecords(x);
  ratedRecords(x);
  meetRecord(x);
  if (race.player?.time != null) personalBest(x, /** @type {Runner & { time: number }} */ (race.player));
  saveBook(book);
  return out;
}

/**
 * Course (or stadium) records and the all-time top 10.
 * @param {Rec} x
 */
function courseRecords({ race, book, out, res, trk, D, div, venue, date, where, mt, W, entry, fm, who }) {
  const ck = markKey(venue, div, D);
  const list = book.marks[ck] ?? [];
  const prev = list.at(0);
  const merged = [...list, ...res.slice(0, TOP).map((y) => entry(y.r, y.place))]
    .sort((a, b) => a.t - b.t).slice(0, TOP);
  book.marks[ck] = merged;
  const label = trk ? 'Stadium record' : 'Course record';
  if (!prev) {
    out.lines.push({ k: '', t: `${label}. ${who(W)}, ${fm(W.time)}, the first one in the book.` });
    out.record = true;
    return;
  }
  if (W.time < prev.t - 0.005) {
    const by = (prev.t - W.time).toFixed(1);
    out.lines.push({ k: 'good', t: `${label}. ${who(W)}, ${fm(W.time)}, ${by} s under ${prev.n}'s mark.` });
    out.record = true;
  }
  const P = race.player;
  if (P?.time == null) return;
  const k = merged.findIndex((e) => e.me && e.t === t2(P.time ?? 0) && e.d === date && e.mt === mt);
  if (k > 0) out.lines.push({ k: 'good', t: `No. ${k + 1} all-time at ${where}.` });
}

/**
 * The all-time list by rating, across courses and tracks.
 * @param {Rec} x
 */
function ratedRecords({ book, out, res, trk, D, div, venue, date, where, mt, W, rr, entry, who }) {
  if (!rr) return;
  const before = book.rated[div]?.at(0);
  for (const y of res.slice(0, TOP_RATED)) {
    const rt = rr.by.get(y.r.ath.id);
    if (rt) addRated(book, div, { ...entry(y.r, y.place), venue, vn: where, D: Math.round(D), trk,
      f: rt.flat, ev: rt.ev });
  }
  const top = book.rated[div]?.at(0);
  if (before && top && (top.r ?? 0) > (before.r ?? 0) && top.d === date && top.mt === mt && top.t === t2(W.time)) {
    out.lines.push({ k: 'good',
      t: `Best rating in the book. ${who(W)}, ${top.r}, beating ${before.n}'s ${before.r}.` });
  }
}

/** @param {Rec} x */
function meetRecord({ race, book, out, D, div, venue, W, entry, fm, who }) {
  if (!race.meetName) return;
  const mk = `${race.meetName}|${venue}|${div}|${Math.round(D)}`;
  const pm = book.meets[mk];
  if (pm && W.time >= pm.t - 0.005) return;
  book.meets[mk] = { ...entry(W, 1), venue, div, D: Math.round(D), meet: race.meetName };
  if (!pm) return;
  out.lines.push({ k: 'good', t: `Meet record. ${who(W)}, ${fm(W.time)}, beating ${pm.n}'s ${fm(pm.t)}.` });
  out.meetRecord = true;
}

/**
 * Personal bests: the quick-race runner by name, each career athlete by save; and outside a
 * career, the best rating (a career's season and career bests are in its save).
 * @param {Rec} x
 * @param {Runner & { time: number }} P
 */
function personalBest(x, P) {
  const { book, out, ctx, trk, D, div, venue, date, where, mt, rr, fm } = x;
  const name = fullName(P.ath), sex = divOf(div).sex;
  const owner = ctx.m === 'career' ? `c:${ctx.career?.seed ?? 'career'}` : `q:${slug(name)}:${sex}`;
  const o = (book.pbs[owner] ??= /** @type {PBOwner} */ ({ name, kind: ctx.m === 'career' ? 'career' : 'quick',
    sex, rows: {} }));
  o.name = name;
  const pk = pbKeyOf(venue, div, D, trk);
  const pp = o.rows[pk];
  const thing = trk ? `the ${eventName(D)}` : `${where} (${distText(D, trk)})`;
  if (!pp || P.time < pp.t - 0.005) {
    o.rows[pk] = { t: t2(P.time), d: date, mt, y: ctx.season, venue, vn: where, pl: P.place, div, D: Math.round(D) };
    out.pb = true;
    const by = pp ? `by ${(pp.t - P.time).toFixed(1)} s` : 'your first';
    out.lines.push({ k: 'good', t: `PB. ${fm(P.time)} for ${thing}, ${by}.` });
  } else out.lines.push({ k: '', t: `PB still ${fm(pp.t)}.` });
  const rt = rr?.by.get(P.ath.id);
  if (rt && ctx.m !== 'career') bestRating(x, o, rt, P);
}

/**
 * Outside a career, the best rating across every course and track.
 * @param {Rec} x
 * @param {PBOwner} o
 * @param {import('./f2types.js').Rating} rt
 * @param {Runner & { time: number }} P
 */
function bestRating({ out, trk, D, venue, date, where, mt }, o, rt, P) {
  const pb = o.best;
  if (pb && rt.pts <= pb.r) { out.lines.push({ k: '', t: `Best rating still ${pb.r}.` }); return; }
  o.best = { r: rt.pts, t: t2(P.time), d: date, mt, venue, vn: where, D: Math.round(D), trk, f: rt.flat, ev: rt.ev };
  out.lines.push(pb ? { k: 'good', t: `Best rating yet, ${rt.pts}.` } : { k: '', t: `Rating ${rt.pts}.` });
}

// --- reading the book for the records page ----------------------------------------------
/** @param {string} venue @param {string} div @param {number} D @param {Book} [book] */
export const topList = (venue, div, D, book = loadBook()) => book.marks[markKey(venue, div, D)] ?? [];
/** @param {string} div @param {Book} [book] */
export const ratedList = (div, book = loadBook()) => book.rated[div] ?? [];

/**
 * The distances run at a venue for a division: the usual ones, then any others in the book.
 * @param {string} venue
 * @param {import('../sim/types.js').DivKey} div
 * @param {Book} [book]
 * @returns {number[]}
 */
export function distancesFor(venue, div, book = loadBook()) {
  const c = courseOf(venue);
  /** @type {Set<number>} */
  const set = new Set();
  if (c && !c.track) set.add(raceDistance(c, div));
  if (c?.track) for (const d of (c.indoor ? INDOOR_QUICK : TRACK_EVENTS)[divOf(div).tier]) set.add(d);
  for (const k of Object.keys(book.marks)) {
    const [v, d, D] = k.split('|');
    if (v === venue && d === div) set.add(+D);
  }
  return [...set].sort((a, b) => a - b);
}

/** @param {string} venue @param {string} div @param {number} D @param {Book} [book] */
export function meetRecords(venue, div, D, book = loadBook()) {
  return Object.values(book.meets)
    .flatMap((m) => (m?.venue === venue && m.div === div && m.D === Math.round(D) ? [m] : []))
    .sort((a, b) => a.t - b.t);
}

/**
 * Venues for the picker: every course and stadium, plus local tracks a career has raced on.
 * @param {Book} [book]
 */
export function venueList(book = loadBook()) {
  /** @param {{ id: string, name: string }} c */
  const idName = (c) => ({ id: c.id, name: c.name });
  const local = Object.entries(book.venues).flatMap(([id, v]) => (v?.track ? [{ id, name: v.name }] : []));
  return { xc: COURSES.map(idName), track: [...TRACKS.map(idName), ...local] };
}

/**
 * PBs for one venue, division and distance from everyone in the book, with the current career's
 * own PRs (kept in its save) merged in.
 * @param {string} venue
 * @param {string} div
 * @param {number} D
 * @param {{ track?: boolean, career?: Career | null, book?: Book }} [o]
 */
export function pbsFor(venue, div, D, { track = false, career = store.get('harrier.career'), book = loadBook() } = {}) {
  const pk = pbKeyOf(venue, div, D, track);
  /**
   * @type {{
   *   owner: string, name: string, kind: string, t: number, mt: string, y: string, vn: string, d: string }[]}
   */
  const rows = Object.entries(book.pbs).flatMap(([owner, o]) => {
    const r = o?.rows[pk];
    return r ? [{ owner, name: o.name, kind: o.kind, ...r }] : [];
  });
  const row = career ? careerPB(career, venue, div, D, track) : null;
  const have = row && rows.find((r) => r.owner === row.owner);
  if (row && !have) rows.push(row);
  else if (row && have && row.t < have.t - 0.005) Object.assign(have, row);
  return rows.sort((a, b) => a.t - b.t);
}

/**
 * The career's own PR for a venue, division and distance, as a row of the PB list.
 * @param {SavedCareer} career
 * @param {string} venue
 * @param {string} div
 * @param {number} D
 * @param {boolean} track
 */
function careerPB(career, venue, div, D, track) {
  const { sex, tier } = divOf(div);
  if (career.sex !== sex) return null;
  const pr = savedPR(career, venue, D, track);
  if (!pr?.time || (pr.tier && pr.tier !== tier)) return null;
  return { owner: `c:${career.seed}`, name: fullName(career.ath), kind: 'career', t: pr.time, d: '', mt: pr.meet ?? '',
    y: `Season ${pr.s ?? ''}`.trim(), vn: pr.venue ?? '' };
}
/**
 * A track PR (by event) or a course PR (by venue and distance), as the save holds it.
 * @param {SavedCareer} career @param {string} venue @param {number} D @param {boolean} track
 * @returns {SavedPR | undefined}
 */
function savedPR(career, venue, D, track) {
  if (track) return career.track?.prs?.[D];
  const pr = career.prs?.[`${venue}:${Math.round(D)}`];
  return pr && { time: pr.time, s: pr.s, meet: pr.meet };
}

/**
 * Championship results from the current career's history (cross country and track).
 * @param {Career | null} [career]
 */
export function championshipHistory(career = store.get('harrier.career')) {
  if (!Array.isArray(career?.history)) return [];
  return career.history.flatMap((h) => (CHAMP_KEYS.has(h.key) && h.place
    ? [{ season: h.s, tier: h.tier, year: h.year, label: `${TIER_LABEL[h.tier]} year ${h.year || 1}`.trim(),
      meet: h.meet, place: h.place, of: h.of, time: h.time, track: !!h.track, event: h.event,
      course: h.venue ?? courseOf(h.course)?.name ?? '', teamPlace: h.teamPlace }]
    : []))
    .sort((a, b) => b.season - a.season || (a.track ? 1 : 0) - (b.track ? 1 : 0));
}
/** @param {Career | null} [career] */
export const careerName = (career = store.get('harrier.career')) => (career?.ath ? fullName(career.ath) : null);
