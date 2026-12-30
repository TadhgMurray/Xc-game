// The records book: course records, the all-time top 10 per course (or track venue), division and
// distance, the all-time list by rating, meet records and personal bests, from every race finished
// in any mode. Kept in localStorage; championship history is read from the career save.

import { store, fmtTime, ordinal, gapS } from '../util.js';
import { biggerWins, kindOf } from '../data/events.js';
import { compareMarks, markOf, markText } from '../data/marks.js';
import { DIVISIONS, COURSES, TRACKS, TRACK_EVENTS, courseById, eventIn, eventName, raceDistance,
  xcDist } from '../data/courses.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { fullName, shortName } from '../sim/athlete.js';
import { rateRace, rate, usualDay } from '../sim/rating.js';
import { wayKey } from '../sim/route.js';
import { IN_WX, wxOf } from '../sim/forecast.js';
import { recordOwn } from './ownTimes.js';

/** @typedef {import('./f2types.js').Race} Race */
/** @typedef {import('./f2types.js').Runner} Runner */
/** @typedef {import('./f2types.js').Career} Career */
/** @typedef {'quick' | 'career' | 'manager' | 'coach'} Mode */
/** @typedef {import('./f2types.js').Tier} Tier */
/** @template T @typedef {import('./f2types.js').Dict<T>} Dict */
/**
 * A mark in the book: time, name, team, date, mode, meet, season label, place, mine, rating.
 * @typedef {{ t: number, n: string, tm: string, d: string, m: Mode, mt: string, y: string, pl: number,
 *   me: 0 | 1, r?: number, w?: string }} Mark w: the weather at the gun (a cross country race, since there are kinds of it)
 * @typedef {Mark & { venue: string, vn: string, D: number, trk: boolean, f: number, ev: number, est?: 1 }} RatedMark
 * @typedef {Mark & { venue: string, div: string, D: number, meet: string }} MeetMark
 * @typedef {{ t: number, d: string, mt: string, y: string, venue: string, vn: string, pl: number, div: string,
 *   D: number, w?: string }} PB
 * @typedef {{ r: number, t: number, d: string, mt: string, venue: string, vn: string, D: number, trk: boolean,
 *   f: number, ev: number }} BestRating
 * @typedef {{ name: string, kind: 'career' | 'quick', sex: string, rows: Dict<PB>, wx?: Dict<PB>, best?: BestRating }} PBOwner
 * @typedef {{ v: 1, rv?: 1, marks: Dict<Mark[]>, wx?: Dict<Mark[]>, meets: Dict<MeetMark>, pbs: Dict<PBOwner>,
 *   venues: Dict<{ name: string, place: string, track: boolean }>, rated: Dict<RatedMark[]> }} Book
 * @typedef {{ t: string, k: '' | 'good', s?: string }} Line s: the same in few words, for the results ('': it has a place of its own there)
 * @typedef {{ lines: Line[], record?: boolean, meetRecord?: boolean, pb?: boolean, best?: number }} Recorded best: your PR, this race with it
 */

const KEY = 'harrier.records';
const TOP = 10;
const TOP_RATED = 25; // the all-time list by rating, across every course and track
/** @type {Dict<string>} */
const MODE_LABEL = { quick: 'Quick race', career: 'Career', manager: 'Coach', coach: 'Coach' };
/** @param {string} m */
export const modeLabel = (m) => MODE_LABEL[m] ?? '';
/** @type {Record<Tier, string>} */
const TIER_LABEL = { hs: 'High school', college: 'College', pro: 'Pro' };
const CHAMP_KEYS = new Set(['conf', 'state', 'regional', 'nationals', 'breg', 'brooks', 'trials', 'worlds', 'tconf', 'tsect', 'tstate',
  'tnats', 'tregional', 'tncaa', 'tusa', 'tzurich']);

const DIVS = /** @type {Dict<{ sex: 'M' | 'F', tier: Tier }>} */ (DIVISIONS);
/** @param {string} div */
const divOf = (div) => DIVS[div] ?? { sex: 'M', tier: 'hs' };
/** @param {string} id */
const courseOf = (id) => courseById(id);
/** @param {string} d @returns {d is import('../sim/types.js').DivKey} */
const isDiv = (d) => Object.hasOwn(DIVISIONS, d);

// Real-world marks for context. Only ones with a known source; anything uncertain is left out.
/** @typedef {[venue: string, div: string, D: number, t: number, who: string, what: string]} RealRow */
/** @type {RealRow[]} */
const REAL_ROWS = [
  ['lavern', 'colM', 10000, 1707.7, 'Elsingi Kipruto (Louisville)', 'Course record, 2026 NCAA Championships. The old record was Sam Chelanga (Liberty), 28:41.3 in 2009.'],
  ['lavern', 'colW', 6000, 1124.3, 'Hannah Gapes (NC State)', 'Course record, 2026 NCAA Championships'],
  ['mtsac', 'hsB', 4828, 850, 'Yohanes Van Meerten (Flagstaff)', '3-mile course record on the 2024 layout with the Hilmer Lodge Stadium finish, 2025.'],
  ['moesgaard', 'proM', 10240, 1900, 'Joshua Cheptegei (Uganda)', 'Winning time, 2019 World Cross Country Championships'],
  ['moesgaard', 'proW', 10240, 2174, 'Hellen Obiri (Kenya)', 'Winning time, 2019 World Cross Country Championships'],
  ['bathurst', 'proM', 10000, 1757, 'Jacob Kiplimo (Uganda)', 'Winning time, 2023 World Cross Country Championships'],
  ['bathurst', 'proW', 10000, 2028, 'Beatrice Chebet (Kenya)', 'Winning time, 2023 World Cross Country Championships'],
  ['belgrade', 'proM', 10000, 1689, 'Jacob Kiplimo (Uganda)', 'Winning time, 2024 World Cross Country Championships'],
  ['belgrade', 'proW', 10000, 1865, 'Beatrice Chebet (Kenya)', 'Winning time, 2024 World Cross Country Championships'],
  ['apalachee', 'colM', 10000, 1713.1, 'Conner Mantz (BYU)', 'Winning time, 2021 NCAA Championships'],
  ['apalachee', 'colW', 6000, 1165.4, 'Whittni Orton (BYU)', 'Winning time, 2021 NCAA Championships'],
  ['osu', 'colM', 10000, 1723.6, 'Charles Hicks (Stanford)', 'Course record, 2022 NCAA Championships'],
  ['osu', 'colW', 6000, 1167.7, 'Katelyn Tuohy (NC State)', 'Winning time, 2022 NCAA Championships'],
  ['hayward', 'proW', 1500, 228.68, 'Faith Kipyegon (Kenya)', 'World record, Prefontaine Classic 2025'],
  ['hayward', 'proW', 5000, 838.06, 'Beatrice Chebet (Kenya)', 'World record, Prefontaine Classic 2025'],
  ['hayward', 'proW', 10000, 1734.14, 'Beatrice Chebet (Kenya)', 'World record, Prefontaine Classic 2024'],
  ['stanford', 'proM', 10000, 1619.6, 'Chris Solinsky (USA)', 'American record in his 10,000 debut, Payton Jordan Invitational 2010; the first non-African under 27 minutes'],
  ['stanford', 'proW', 10000, 1819.38, 'Werknesh Kidane (Ethiopia)', 'Payton Jordan 2005, then a US all-comers record'],
  ['stanford', 'colW', 10000, 1878.07, 'Lisa Koll (Iowa State)', 'Collegiate record, Stanford Invitational 2010'],
  ['louis2', 'proM', 1500, 206.69, 'Asbel Kiprop (Kenya)', 'Herculis 2015. Jakob Ingebrigtsen came within 0.04 s of it here in 2024 (3:26.73).'],
  ['louis2', 'proW', 1500, 230.07, 'Genzebe Dibaba (Ethiopia)', 'World record, Herculis 2015'],
  ['louis2', 'proW', 3001, 524.32, 'Beatrice Chepkoech (Kenya)', 'World record, Herculis 2018 (July 20), more than eight seconds under the old record'],
  ['louis2', 'proM', 5000, 755.36, 'Joshua Cheptegei (Uganda)', 'World record, Herculis 2020'],
  ['bislett', 'proM', 1500, 207.95, 'Jakob Ingebrigtsen (Norway)', "European record, Bislett Games 2023. The Dream Mile record is Hicham El Guerrouj's 3:44.90 (1997)."],
  ['bislett', 'proW', 5000, 851.15, 'Tirunesh Dibaba (Ethiopia)', 'World record, Bislett Games 2008'],
  ['letzigrund', 'proM', 5000, 761.86, 'Haile Gebrselassie (Ethiopia)', 'World record, Weltklasse Zürich 1997, in the old Letzigrund (rebuilt in 2007)'],
  // indoors (1609 is the mile, 3219 the two mile)
  ['armory', 'proM', 1609, 226.63, 'Yared Nuguse (USA)', 'World indoor record, Wanamaker Mile, Millrose Games 2025'],
  ['armory', 'proM', 3000, 442.91, 'Grant Fisher (USA)', 'World indoor record, Millrose Games 2025'],
  ['armory', 'proM', 3219, 480.67, 'Josh Kerr (Great Britain)', 'World best, Millrose Games 2024'],
  ['armory', 'proW', 1609, 256.41, 'Elle St. Pierre (USA)', 'Wanamaker Mile record, Millrose Games 2024'],
  ['bu', 'proM', 5000, 764.09, 'Grant Fisher (USA)', 'World indoor record, David Hemery Valentine Invitational 2025'],
  ['bu', 'hsB', 1609, 236.66, 'Owen Powell', 'National high school indoor record, Terrier DMR Challenge'],
  ['tyson', 'colM', 1609, 238.94, 'Carter Cutting (BYU)', 'Winning time, 2026 NCAA Indoor Championships'],
  ['tyson', 'colW', 1609, 280.06, 'Wilma Nielsen (Oregon)', 'Winning time, 2026 NCAA Indoor Championships'],
  ['tyson', 'colM', 5000, 816.58, 'Habtom Samuel (New Mexico)', 'Winning time, 2026 NCAA Indoor Championships'],
  ['tyson', 'colW', 5000, 900.12, 'Jane Hedengren (BYU)', 'Winning time, 2026 NCAA Indoor Championships'],
  ['abq', 'proM', 3000, 475.76, 'Yared Nuguse (USA)', 'Winning time, 2024 US Indoor Championships'],
  ['abq', 'proW', 3000, 534.4, 'Elle St. Pierre (USA)', 'Winning time, 2024 US Indoor Championships'],
  ['ganscreek', 'colM', 10000, 1713.9, 'Habtom Samuel (New Mexico)', 'Winning time, 2025 NCAA Championships'],
  ['ganscreek', 'colW', 6000, 1105.4, 'Doris Lemngole (Alabama)', 'Winning time, 2025 NCAA Championships, reported as a course record'],
  ['lehigh', 'colM', 8000, 1382.4, 'Parker Wolfe (North Carolina)', 'Course record, Paul Short Run 2022'],
  ['lehigh', 'colW', 6000, 1163.8, 'Chloe Thomas (UConn)', 'Paul Short Run record, 2024'],
  ['abbotstown', 'proM', 10000, 1815, 'Jakob Ingebrigtsen (Norway)', 'Winning time, 2021 European Championships'],
  ['abbotstown', 'proW', 8000, 1594, 'Karoline Bjerkeli Grøvdal (Norway)', 'Winning time, 2021 European Championships'],
  ['italica', 'proM', 9550, 1656, 'Rodrigue Kwizera (Burundi)', 'Winning time, Cross de Itálica 2026, his third win there'],
  ['elgoibar', 'proM', 9707, 1773, 'Berihu Aregawi (Ethiopia)', 'Winning time, Cross de Elgoibar 2026'],
  ['elgoibar', 'proW', 7620, 1523, 'Winfred Yavi (Bahrain)', 'Winning time, Cross de Elgoibar 2026'],
  ['panorama', 'colM', 10000, 1717.7, 'Graham Blanks (Harvard)', 'Winning time, 2023 NCAA Championships'],
  ['panorama', 'colW', 6000, 1135.2, 'Parker Valby (Florida)', 'Winning time, 2023 NCAA Championships'],
  ['tomsawyer', 'colM', 10000, 1711.3, 'Kennedy Kithuka (Texas Tech)', 'Winning time, 2012 NCAA Championships'],
  ['tomsawyer', 'colW', 6000, 1167.9, 'Betsy Saina (Iowa State)', 'Winning time, 2012 NCAA Championships'],
  ['woodward', 'hsB', 5000, 864.0, 'German Fernandez (Riverbank)', 'CIF state meet record, 2007'],
  ['woodward', 'hsG', 5000, 980, 'Summer Wilson', 'Winning time, 2025 CIF State Championships'],
  ['detweiller', 'hsB', 4828, 829.86, 'Josh Methner (Edwardsville)', 'IHSA state meet record, 2019. Craig Virgin ran 13:50.6 here in 1972.'],
  ['kololo', 'proM', 9858, 1704, 'Geoffrey Kamworor (Kenya)', 'Winning time, 2017 World Cross Country Championships'],
  ['kololo', 'proW', 9858, 1917, 'Irene Cheptai (Kenya)', 'Winning time, 2017 World Cross Country Championships'],
  ['fukuoka', 'proM', 12000, 2140, 'Kenenisa Bekele (Ethiopia)', 'Winning time, 2006 World Cross Country Championships'],
  ['fukuoka', 'proW', 8000, 1521, 'Tirunesh Dibaba (Ethiopia)', 'Winning time, 2006 World Cross Country Championships'],
  ['bydgoszcz', 'proM', 11148, 1965, 'Japheth Korir (Kenya)', 'Winning time, 2013 World Cross Country Championships, in snow'],
  ['bydgoszcz', 'proW', 7488, 1464, 'Emily Chebet (Kenya)', 'Winning time, 2013 World Cross Country Championships, in snow'],
  ['agripark', 'colM', 10000, 1718.8, 'Patrick Kiprop (Arkansas)', 'Winning time, 2023 NCAA South Central Regional'],
  ['agripark', 'colW', 6000, 1173.6, 'Elizabeth Khatevi (Texas A&M-Corpus Christi)', 'Winning time, 2025 NCAA South Central Regional'],
  ['mis', 'hsB', 5000, 850.4, 'Dathan Ritzenhein (Rockford)', 'MHSAA Finals record, 2000'],
  ['mis', 'hsG', 5000, 969.5, 'Natasza Dudek (Ann Arbor Pioneer)', 'MHSAA Finals record, 2025'],
  ['griak', 'colM', 8000, 1416.4, 'Habtom Samuel (New Mexico)', 'Winning time, 2023 Roy Griak Invitational'],
  ['griak', 'colW', 6000, 1227.6, 'Greta Karinauskaite (California Baptist)', 'Winning time, 2023 Roy Griak Invitational'],
  ['chamberscreek', 'colM', 8000, 1350, 'Eduardo Herrera (Colorado)', 'Winning time, 2020 Pac-12 Championships (held in 2021)'],
  ['chamberscreek', 'colW', 6000, 1142.5, 'Haley Herberg (Washington)', 'Winning time, 2020 Pac-12 Championships (held in 2021)'],
  ['johnhunt', 'colM', 10000, 1749.1, 'Kelvin Cheruiyot (Florida)', 'Winning time, 2025 NCAA South Regional'],
  ['johnhunt', 'colW', 6000, 1123.8, 'Doris Lemngole (Alabama)', 'Course record, 2025 NCAA South Regional'],
  ['johnhunt', 'hsB', 5000, 843.29, 'Colin Sahlman (Newbury Park)', 'Winning time, 2021 RunningLane Championships'],
  ['johnhunt', 'hsG', 5000, 963.93, 'Natalie Cook (Flower Mound)', 'Winning time, 2021 RunningLane Championships'],
  ['angelmounds', 'colM', 10000, 1782.8, 'Nickson Kogei (Cincinnati)', 'Winning time, 2025 NCAA Great Lakes Regional'],
  ['angelmounds', 'colW', 6000, 1177.97, 'Amaya Aramini (Notre Dame)', 'Course record, 2025 NCAA Great Lakes Regional'],
  ['oatlands', 'hsB', 5000, 916, 'Louis Colson (Thomas Edison)', 'Meet record, 2013 Oatlands Invitational'],
  ['oatlands', 'hsG', 5000, 1077, 'Bethany Graham', 'Winning time, 2019 Oatlands Invitational'],
  ['iveyredmon', 'hsB', 5000, 905.45, 'Noah Valyo (Athens Drive)', 'Course record, 2023 NCHSAA 4A championships'],
  ['iveyredmon', 'hsG', 5000, 1014.06, 'Mary Bonner Dalton (Myers Park)', 'Course record, 2023 NCHSAA 4A championships'],
  ['laeken', 'proM', 9000, 1817, 'Yann Schrub (France)', 'European champion, 2023'],
  ['laeken', 'proW', 9000, 2020, 'Karoline Bjerkeli Grøvdal (Norway)', 'European champion, 2023'],
  ['sunkenmeadow', 'hsB', 5000, 932.3, 'John Gregorek (St. Anthony\'s)', 'Course record'],
  ['sunkenmeadow', 'hsG', 5000, 1012.97, 'Katelyn Tuohy (North Rockland)', 'Course record'],
  ['forestakers', 'colM', 8000, 1391.6, 'Abdel Laadjel (Oregon)', 'Winning time, 2025 Big Ten Championships'],
  ['forestakers', 'colW', 6000, 1171.3, 'Diana Cherotich (Oregon)', 'Winning time, 2025 Big Ten Championships'],
  ['hopkinton', 'colM', 8000, 1475.22, 'Jake Velazquez (Keene State)', 'Winning time, 2024 NCAA Division III East Regional'],
  ['hopkinton', 'colW', 6000, 1303.4, 'Rachel Brennan (Gordon)', 'Winning time, 2024 NCAA Division III East Regional'],
  ['stlawrence', 'colM', 8000, 1505.5, 'Nathan Tassey (Roger Williams)', 'Winning time, 2025 NCAA Division III Mideast Regional'],
  ['stlawrence', 'colW', 6000, 1281.6, 'Audrey Maclean (Middlebury)', 'Winning time, 2025 NCAA Division III Mideast Regional'],
  ['whitetail', 'colW', 6000, 1242.2, 'Fiona Smith (St. Benedict)', 'Winning time, 2023 NCAA Division III North Regional'],
  ['riverside', 'colM', 8000, 1463, 'James Settles (Colorado College)', 'Winning time, 2023 NCAA Division III West Regional'],
  ['riverside', 'colW', 6000, 1292.8, 'Natalie Bitetti (Claremont-Mudd-Scripps)', 'Winning time, 2023 NCAA Division III West Regional'],
  ['pomona', 'colM', 8000, 1490, 'Will Shuflit (Colorado College)', 'Winning time, 2025 NCAA Division III West Regional'],
  ['pomona', 'colW', 6000, 1288, 'Alison Mueller-Hickler (Colorado College)', 'Winning time, 2025 NCAA Division III West Regional'],
  ['wartburg', 'colM', 8000, 1449.7, 'Christopher Collet (Wartburg)', 'Winning time, 2023 NCAA Division III Midwest Regional'],
  ['wartburg', 'colW', 6000, 1251.6, 'Lexi Brown (Wartburg)', 'Winning time, 2023 NCAA Division III Midwest Regional'],
  ['lubbock', 'colM', 10000, 1770.1, 'Dawson Gunn (Colorado Mines)', 'Winning time, 2026 NCAA Division II South Central Regional'],
  ['slcrac', 'colM', 10000, 1785.3, 'Habtom Samuel (New Mexico)', 'Winning time, 2025 NCAA Division I Mountain Regional'],
  ['slcrac', 'colW', 6000, 1146.6, 'Jane Hedengren (BYU)', 'Winning time, 2025 NCAA Division I Mountain Regional'],
  ['rutledge', 'colM', 10000, 1744.3, 'William Amponsah (West Texas A&M)', 'Winning time, 2023 NCAA Division II Championships'],
  ['rutledge', 'colW', 6000, 1170.1, 'Lindsay Cunningham (Winona State)', 'Winning time, 2023 NCAA Division II Championships'],
  ['dreampark', 'colM', 8000, 1485.1, 'Peter LaRochelle (Haverford)', 'Winning time, 2023 NCAA Division III Metro Regional'],
  ['dreampark', 'colW', 6000, 1301.9, 'Dale Leonard (Ramapo)', 'Winning time, 2023 NCAA Division III Metro Regional'],
  ['kearney', 'hsB', 5000, 892.01, 'Juan Gonzalez (Fremont)', 'Nebraska Class A champion, 2024'],
  ['kearney', 'hsG', 5000, 1116.4, 'Abigail Burger (Kearney)', 'Nebraska Class A champion, 2024'],
  ['hartranch', 'hsB', 5000, 893.9, 'Cole Reilly (Washington)', 'South Dakota Class AA champion, 2026'],
  ['hartranch', 'hsG', 5000, 1026.5, 'Brianna Reilly (Harrisburg)', 'South Dakota Class AA champion, 2026'],
  ['ohiontr', 'hsB', 5000, 934.53, 'Michael Vitucci (Cincinnati St. Xavier)', 'Ohio Division I champion, 2014'],
  ['ohiontr', 'hsG', 5000, 1089.43, 'Lainey Studebaker (Centerville)', 'Ohio Division I champion, 2014'],
  ['colfax', 'colM', 10000, 1733.7, 'Evans Kurui (Washington State)', 'Winning time, 2024 NCAA Division I West Regional'],
  ['colfax', 'colW', 6000, 1157.1, 'Amy Bunnage (Stanford)', 'Winning time, 2024 NCAA Division I West Regional'],
  ['salem', 'colM', 8000, 1455.2, 'Alex Jordan (Lynchburg)', 'Winning time, 2025 NCAA Division III South Regional'],
  ['salem', 'colW', 6000, 1260.7, 'Olivia Warr (Washington and Lee)', 'Winning time, 2025 NCAA Division III South Regional'],
  ['lockhaven', 'colM', 8000, 1480.0, 'Matthew Porter (Carnegie Mellon)', 'Winning time, 2023 NCAA Division III Mid-Atlantic Regional'],
  ['lockhaven', 'colW', 6000, 1252.2, 'Sara Stephenson (Johns Hopkins)', 'Winning time, 2023 NCAA Division III Mid-Atlantic Regional'],
  ['fortdodge', 'hsB', 5000, 894.6, 'Jaden Merrick', 'Winning time, 2025 Iowa high school state meet, Class 4A'],
  ['fortdodge', 'hsG', 5000, 1061.0, 'Piper Messerly', 'Winning time, 2025 Iowa high school state meet, Class 4A'],
  ['wingate', 'colM', 10000, 1848.4, 'Lars Laros', 'Winning time, 2025 NCAA Division II Southeast Regional'],
  ['wingate', 'colW', 6000, 1277.1, 'Madison Clay', 'Winning time, 2025 NCAA Division II Southeast Regional'],
  ['bostick', 'colM', 10000, 1706.8, 'Hillary Cheruiyot', 'Winning time, 2023 NCAA Division I South Regional'],
  ['bostick', 'colW', 6000, 1079.6, 'Parker Valby (Florida)', 'Winning time, 2023 NCAA Division I South Regional'],
  ['hereford', 'hsB', 4828, 969.3, 'Frankie Kelly', 'Winning time, 2025 Maryland state meet, Class 4A'],
  ['hereford', 'hsG', 4828, 1131.1, 'Madeline Quirion', 'Fastest girls\' champion, 2025 Maryland state meet'],
  ['walkingstick', 'colM', 10000, 1784.9, 'Weldon Chebon (New Mexico Highlands)', 'Winning time, 2025 NCAA Division II South Central Regional'],
  ['walkingstick', 'colW', 6000, 1206.2, 'Tristian Spence (Adams State)', 'Winning time, 2025 NCAA Division II South Central Regional'],
  ['shelby', 'colM', 8000, 1409.4, 'Ahmed Ibrahim (Alabama Huntsville)', 'Winning time, 2025 Gulf South Conference Championships'],
  ['shelby', 'colW', 6000, 1223.2, 'Maria Mitchell (Lee)', 'Winning time, 2025 Gulf South Conference Championships'],
  ['ashcreek', 'colM', 10000, 1766.3, 'Damian Garcia (Chico State)', 'Winning time, 2025 NCAA Division II West Regional'],
  ['ashcreek', 'colW', 6000, 1229.3, 'Bethany Mapes (Biola)', 'Winning time, 2025 NCAA Division II West Regional'],
  ['arcade', 'colM', 10000, 1717.6, 'Solomon Kipchoge (Washington State)', 'Winning time, 2026 NCAA West Regional'],
  ['arcade', 'colW', 6000, 1135.6, 'Diana Cherotich (Oregon)', 'Winning time, 2026 NCAA West Regional'],
  ['milliken', 'colM', 8000, 1415, 'Emmanuel Leblond (Johns Hopkins)', 'Winning time, 2025 NCAA Division III Championships'],
  ['milliken', 'colW', 6000, 1216.8, 'Audrey Maclean (Middlebury)', 'Winning time, 2025 NCAA Division III Championships'],
  ['oahu', 'hsB', 5000, 960, 'James Millare (Moanalua)', 'Winning time, 2025 Hawaii state championships'],
  ['oahu', 'hsG', 5000, 1083, 'Sadie Krueger (Moanalua)', 'Winning time, 2025 Hawaii state championships'],
  ['carleton', 'colM', 8000, 1417, 'Logan Murphy (UW-Stevens Point)', 'Winning time, 2026 NCAA Division III Championships'],
  ['carleton', 'colW', 6000, 1204.8, 'Haley Schoenegge (Vassar)', 'Winning time, 2026 NCAA Division III Championships'],
  ['stolaf', 'colM', 8000, 1467.5, 'Mateo Alvarado Venegas (UW-Stevens Point)', 'Winning time, 2026 NCAA Division III North Regional'],
  ['stolaf', 'colW', 6000, 1296.4, 'Faith Wehrman (UW-Stevens Point)', 'Winning time, 2026 NCAA Division III North Regional'],
  ['saukie', 'colM', 8000, 1454.2, 'Isaiah Hammerand (Wartburg)', 'Winning time, 2024 NCAA Division III Midwest Regional'],
  ['saukie', 'colW', 6000, 1264.6, 'Lucinda Laughlin (Washington, St. Louis)', 'Winning time, 2026 NCAA Division III Midwest Regional'],
  ['bigspring', 'colM', 8000, 1516.8, 'Kenny Wanlass (Johns Hopkins)', 'Winning time, 2025 NCAA Division III Mid-Atlantic Regional'],
  ['bigspring', 'colW', 6000, 1284.5, 'Chloe Bonson (Carnegie Mellon)', 'Winning time, 2025 NCAA Division III Mid-Atlantic Regional'],
  ['ames', 'colM', 10000, 1727.1, 'Brian Musau (Oklahoma State)', 'Winning time, 2026 NCAA Midwest Regional'],
  ['ames', 'colW', 6000, 1158.9, 'Billah Jepkirui (Oklahoma State)', 'Winning time, 2026 NCAA Midwest Regional'],
  ['unm', 'colM', 10000, 1721.9, 'Titus Kimaru (Texas Tech)', 'Winning time, 2026 NCAA Mountain Regional'],
  ['unm', 'colW', 6000, 1148.3, 'Pamela Kosgei (New Mexico)', 'Winning time, 2026 NCAA Mountain Regional'],
  ['genesee', 'colM', 8000, 1451.7, 'Ryan Hagan (SUNY Geneseo)', 'Winning time, 2025 NCAA Division III Niagara Regional'],
  ['genesee', 'colW', 6000, 1298.2, 'Ann Brennan (SUNY Geneseo)', 'Winning time, 2025 NCAA Division III Niagara Regional'],
  ['fredonia', 'colM', 8000, 1473.8, 'Emerson Comer (SUNY Geneseo)', 'Winning time, 2026 NCAA Division III Niagara Regional'],
  ['fredonia', 'colW', 6000, 1262.8, 'Kathryn Arbegast (RIT)', 'Winning time, 2026 NCAA Division III Niagara Regional'],
  ['fortvan', 'colM', 8000, 1431.2, 'Mohamed Guled (Mid-America Christian)', 'Winning time, 2026 NAIA Championships'],
  ['fortvan', 'colW', 6000, 1258.1, 'Jaynie Halterman (Taylor)', 'Course record, 2026 NAIA Championships'],
  ['harkness', 'colM', 8000, 1423, 'Elias Lindgren (Williams)', 'Course record, 2022'],
  ['harkness', 'colW', 6000, 1191, 'Fiona Smith (Saint Benedict)', 'Course record, 2023'],
  ['sandersferry', 'hsB', 5000, 891.5, 'Colin Eckerman (Webb School of Knoxville)', 'State meet record, 2023'],
  ['sandersferry', 'hsG', 5000, 1004.1, 'Abby Cheeseman (The Webb School)', 'Fastest state meet time here, 2023'],
  ['ridges', 'hsB', 5000, 903.2, 'Grady Lenn (De Pere)', 'Winning time, 2025 state championships'],
  ['ridges', 'hsG', 5000, 1021.6, 'Aliya Hartman (Bloomer)', 'Division 1 state meet record, 2026'],
  ['oldsettlers', 'hsB', 5000, 876.3, 'Ruel Newberry (Denton Guyer)', 'Winning time, 2026 state championships'],
  ['oldsettlers', 'hsG', 5000, 1005.7, 'Macy Wingard (Denton Braswell)', 'Winning time, 2025 state championships'],
  ['penrose', 'hsB', 5000, 902.1, 'Aiden Le Roux (Cheyenne Mountain)', 'Winning time, 2024 state championships'],
  ['penrose', 'hsG', 5000, 1014.7, 'Addison Ritzenhein (Niwot)', 'State meet record, 2024'],
  ['sunwillows', 'hsB', 5000, 887.9, 'Cohen Butler (Camas)', 'Winning time, 2025 state championships'],
  ['sunwillows', 'hsG', 5000, 1086.4, 'Aubrey Wilems (Eastlake)', '4A winning time, 2025 state championships'],
  ['lane', 'hsB', 5000, 893.3, 'Yosuke Shibata (South Eugene)', 'Winning time, 2026 state championships'],
  ['lane', 'hsG', 5000, 1017.6, 'Ellery Lincoln (Lincoln)', 'Girls state meet record, 2026'],
  ['bartlett', 'hsB', 5000, 934, 'Katahdin Staples (East Anchorage)', 'Winning time, 2026 state championships'],
  ['bartlett', 'hsG', 5000, 1112.1, 'Kaia Mangaccat (Juneau-Douglas)', 'Division I winning time, 2026 state championships'],
  ['albufeira', 'proM', 9280, 1639, 'Rodrigue Kwizera (Burundi)', 'Winning time, Almond Blossom Cross Country 2026'],
  ['albufeira', 'proW', 9280, 1896, 'Mirriam Cherop (Kenya)', 'Winning time, Almond Blossom Cross Country 2026'],
  ['cave', 'hsB', 5000, 896.2, 'Yohanes van Meerten (Flagstaff)', 'Course record, 2025 state championships'],
  ['cave', 'hsG', 5000, 1085.8, 'Taylor Drewry (Basha)', 'Division I winning time, 2025 state championships'],
  ['nrc', 'hsB', 5000, 949.57, 'Ethan Jones (Cache)', '4A winning time, 2025 state championships'],
  ['hardwick', 'proM', 12400, 2227, 'Hugo Milner (Derby)', 'Winning time, 2026 English National'],
  ['challans', 'proM', 9840, 1727, 'Félix Bour (France)', 'French champion, 2025'],
  ['challans', 'proW', 8990, 1864, 'Léonie Périault (France)', 'French champion, 2025'],
  ['lemans', 'proM', 11645, 2278, 'Othmane El Goumri (Morocco)', 'Winning time, 2016 French championships'],
  ['lemans', 'proW', 7385, 1645, 'Clémence Calvin (France)', 'French champion, 2016'],
  ['hyeres', 'proM', 10117, 1760, 'Ali Kaya (Turkey)', 'European champion, 2015'],
  ['hyeres', 'proW', 8087, 1547, 'Sifan Hassan (Netherlands)', 'European champion, 2015'],
  ['fanshawe', 'proM', 10000, 1771, 'Moh Ahmed (Canada)', 'Winning time, 2025 Canadian championships'],
  ['fanshawe', 'proW', 10000, 1978, 'Ceili McCabe (Canada)', 'Winning time, 2025 Canadian championships'],
  ['almodovar', 'hsB', 4628, 931, 'Guillem Cuartero (Spain)', 'Under-18 winning time, 2026 Spanish championships'],
  ['almodovar', 'hsG', 4628, 1121, 'Paula Fernández (Spain)', 'Under-18 winning time, 2026 Spanish championships'],
  ['getafe', 'proM', 9860, 1842, 'Rodrigue Kwizera (Burundi)', 'Winning time, 2025 Spanish championships'],
  ['getafe', 'proW', 9860, 2170, 'Carolina Robles (Spain)', 'Spanish champion, 2025'],
  ['getafe', 'colM', 5916, 1167, 'Oscar Gaitán (Spain)', 'Under-20 winning time, 2025 Spanish championships'],
  ['getafe', 'colW', 5916, 1363, 'Nadia Soto (Spain)', 'Under-20 winning time, 2025 Spanish championships'],
  ['kenyon', 'colM', 8000, 1520.3, 'Nate Julien (John Carroll)', 'Winning time, 2025 North Coast Athletic Conference'],
  ['kenyon', 'colW', 6000, 1330.9, 'Zoe Ward (Ohio Wesleyan)', 'Winning time, 2025 North Coast Athletic Conference'],
  ['flagstaff', 'colM', 8000, 1430.9, 'Erik Le Roux (Northern Arizona)', 'Winning time, 2026 Big Sky Championships'],
  ['flagstaff', 'colW', 4735, 935.1, 'Ava Mitchell (Northern Arizona)', 'Winning time, 2026 Big Sky Championships (called a 5K, 4.7 km by its map)'],
  ['grahamcreek', 'colM', 8000, 1437.2, 'Teagan Flanagan (South Alabama)', 'Winning time, 2023 Sun Belt Championships'],
  ['grahamcreek', 'colW', 5000, 997.9, 'Molly Jones (Coastal Carolina)', 'Winning time, 2023 Sun Belt Championships'],
  ['osage', 'colM', 8000, 1445.4, 'Alex Nolan (Southern Indiana)', 'Winning time, 2026 Ohio Valley Conference Championships'],
  ['osage', 'colW', 6000, 1236.8, 'Shelby Lamb', 'Winning time, 2026 Ohio Valley Conference Championships'],
  ['bluesky', 'colM', 8000, 1495.3, 'Duncan Robinson (Iona)', 'Winning time, 2026 Metro Conference Championships'],
  ['bluesky', 'colW', 6000, 1285.2, 'Hannah Snayd (Fairfield)', 'Winning time, 2026 Metro Conference Championships'],
  ['youthtowne', 'colM', 8000, 1424.7, 'Izaiah Steury (IU Indy)', 'Winning time, 2026 Horizon League Championships'],
  ['youthtowne', 'colW', 6000, 1219.98, 'Julia Dill (Robert Morris)', 'Winning time, 2026 Horizon League Championships'],
  ['liu', 'colM', 8000, 1427.2, 'Aidan Budge (Central Connecticut)', 'Course record, 2026 NEC Championships'],
  ['liu', 'colW', 6000, 1277.8, 'Mya Morabito (Central Connecticut)', 'Winning time, 2026 NEC Championships'],
  ['bucknell', 'colM', 8000, 1428.3, 'Dane Eike (Navy)', 'Winning time, 2026 Patriot League Championships'],
  ['bucknell', 'colW', 6000, 1181.6, 'Adrienne Buettner-Cable (Boston University)', 'Winning time, 2026 Patriot League Championships'],
  ['falkirk', 'proM', 10000, 1841, 'Jamie Crowe (Central AC)', 'Winning time, 2026 Scottish National'],
  ['falkirk', 'proW', 10000, 2100, 'Laura Muir (Dundee Hawkhill Harriers)', 'Winning time, 2026 Scottish National'],
  ['stromlo', 'proM', 10000, 1766, 'Jack Rayner (Australia)', 'Course best, 2023'],
  ['stromlo', 'proW', 10000, 2016, 'Leanne Pompeani (Australia)', 'Winning time, 2025 World Cross Country trials'],
  ['toro', 'hsB', 4828, 921, 'Jorge Estrella (Andrew Hill)', 'Division II winning time, 2017 section championships'],
  ['toro', 'hsG', 4828, 1067.3, 'Mari Friedman (Santa Cruz)', 'Division IV winning time, 2017 section championships'],
  ['brookside', 'hsB', 4828, 866.7, 'Dylan Wilbur (Crescenta Valley)', 'Seeded race winning time, 2018 Cool Breeze Invitational'],
  ['brookside', 'hsG', 4828, 992.2, 'Sarah Shulze (Oak Park)', 'Seeded race winning time, 2018 Cool Breeze Invitational'],
  ['haywardhs', 'hsB', 4828, 914.7, 'Clark Gregory (Campolindo)', 'Fastest winning time, 2025 North Coast Section championships'],
  ['haywardhs', 'hsG', 4828, 1038.8, 'Ella Mogannam (Lick-Wilmerding)', 'Fastest winning time, 2025 North Coast Section championships'],
  ['newhall', 'hsB', 4828, 895.7, 'Elias Thronson (Davis)', 'Winning time, 2026 De La Salle Invitational'],
  ['newhall', 'hsG', 4828, 1033.7, 'Autumn Tanner (San Rafael)', 'Winning time, 2026 De La Salle Invitational'],
  ['galway', 'hsB', 4828, 861.5, 'Elijah Medina (Redlands East Valley)', 'Sundown Showdown winning time, 2026 Cool Breeze Invitational'],
  ['galway', 'hsG', 4828, 1026.6, 'Aislin McMahon (Somerset Academy)', 'Sundown Showdown winning time, 2026 Cool Breeze Invitational'],
  ['wood', 'hsB', 4828, 815.5, 'Abdinasir Hassan (Northfield, Denver)', 'Sweepstakes winning time, 2026 Woodbridge Classic'],
  ['wood', 'hsG', 4828, 947.6, 'Madeleine Lane (Hopkinton)', 'Sweepstakes winning time, 2026 Woodbridge Classic'],
  ['lisbon', 'proM', 10225, 1810, 'Aras Kaya (Turkey)', 'Winning time, 2019 European championships'],
  ['lisbon', 'proW', 8225, 1612, 'Yasemin Can (Turkey)', 'Winning time, 2019 European championships'],
  ['casper', 'hsB', 5000, 955.2, 'Ben Williams (Jackson)', 'Winning time, 2020 4A state championships'],
  ['casper', 'hsG', 5000, 1118.5, 'Delilah Baedke (Natrona County)', 'Winning time, 2020 4A state championships'],
  ['cedarville', 'colM', 8000, 1451.8, 'Chris Lemon (Dayton)', 'Course record as listed to 2015, set in 2010'],
  ['cedarville', 'colW', 6000, 1267.9, 'Ellen Isaac (Ohio)', 'Course record as listed to 2015'],
  ['cedarville', 'hsB', 5000, 943.2, 'Zach Birdsall (Fairfield)', 'Course record as listed to 2015'],
  ['cedarville', 'hsG', 5000, 1084, 'Amanda Burger (Lakota West)', 'Course record as listed to 2015, set in 2006'],
  ['calvin', 'colM', 8000, 1493.4, 'Tom Goforth (Saginaw Valley State)', 'Winning time, 2018 Knight Invite'],
  ['pennstate', 'colM', 8369, 1526.9, 'Evan Dorenkamp (Penn State)', 'Winning time, 2021 National Open'],
  ['pennstate', 'colW', 6000, 1151.2, 'Ceili McCabe (West Virginia)', 'Winning time, 2024 NCAA Mid-Atlantic Regional'],
  ['thetford', 'hsB', 5020, 953.1, 'Sean Gray (Portsmouth, RI)', 'New England champion, 2025'],
  ['thetford', 'hsG', 5020, 1109.3, 'Maddy Lane (Hopkinton, NH)', 'New England champion, 2025'],
  ['principia', 'colM', 8000, 1443.6, 'Darin Lau (Wisconsin-Eau Claire)', 'NCAA Division III champion, 2017'],
  ['principia', 'colW', 6000, 1239.2, 'Khia Kurtenbach (Chicago)', 'NCAA Division III champion, 2017'],
  ['devens', 'hsB', 5000, 933.3, 'Landon Sarney (Oliver Ames)', 'Massachusetts Division 1 champion, 2025'],
  ['devens', 'hsG', 5000, 1035.1, 'Abigail Hennessy (Westford Academy)', 'Massachusetts Division 1 champion, 2025'],
  ['stjames', 'colM', 8000, 1506, "David O'Gara (Washington, Mo.)", 'Winning time, 2017 Gil Dodds Invitational'],
  ['bethpage', 'colM', 10000, 1811, 'Fredrick Kipkosgei (Hofstra)', 'Winning time, 2026 NCAA Northeast Regional'],
  ['bethpage', 'colW', 6000, 1186.9, 'Keira Rogan (Syracuse)', 'Winning time, 2026 NCAA Northeast Regional'],
  ['pocatello', 'hsB', 5000, 910.8, "Wyatt Carr (Coeur d'Alene)", 'Course record, 2026 6A state championships'],
  ['pocatello', 'hsG', 5000, 1115.5, 'Raelee Richardson (Twin Falls)', 'Winning time, 2026 state championships'],
  ['mciver', 'colM', 8000, 1441.1, 'Quinn White (Pomona-Pitzer)', 'Winning time, 2024 NCAA Division III West Regional'],
  ['mciver', 'colW', 6000, 1254.1, 'Riley Capuano (Claremont-Mudd-Scripps)', 'Winning time, 2024 NCAA Division III West Regional'],
  ['eagle', 'hsB', 5000, 893.3, 'Tayvon Kitchen (Crater)', 'Winning time, 2024 Nike Cross Northwest'],
  ['eagle', 'hsG', 5000, 1020, 'Chloe Huyler (Lakeridge)', 'Winning time, 2024 Nike Cross Northwest'],
  ['stanfordgc', 'colM', 8000, 1426.4, 'Robert Brandt (unattached)', 'Winning time, 2018 Stanford Invitational'],
  ['stanfordgc', 'colW', 6000, 1232.5, 'Elise Cranny (Stanford)', 'Winning time, 2018 Stanford Invitational'],
  ['stanfordgc', 'hsB', 5000, 910.9, 'Jacob Stanford (La Costa Canyon)', 'Seeded race winning time, 2018 Stanford Invitational'],
  ['stanfordgc', 'hsG', 5000, 1028.5, 'Kristin Fahy (La Costa Canyon)', 'Seeded race winning time, 2018 Stanford Invitational'],
  ['killens', 'hsB', 5000, 937.9, 'Dylan McCarthy (Tatnall)', 'Delaware Division II champion, 2025'],
  ['killens', 'hsG', 5000, 1054.4, 'Anna Bockius (Padua Academy)', 'Delaware Division I champion, 2025'],
  ['ponaganset', 'hsB', 5000, 896.09, 'David Principe Jr (La Salle)', 'Rhode Island champion, 2016'],
  ['ponaganset', 'hsG', 5000, 1049.28, 'Eleanor Lawler (South Kingstown)', 'Rhode Island champion, 2015'],
  ['oakville', 'hsB', 5000, 874.29, 'Ethan Edgeworth (Cold Springs)', 'Course record, 2023 Alabama state meet'],
  ['oakville', 'hsG', 5000, 1023.04, 'Amaris Tyynismaa (Montgomery Catholic)', 'Alabama champion, 2014'],
  ['queensbury', 'hsB', 5000, 893.5, 'Ryan Sykes (Horace Greeley)', 'Course record, September 2026'],
  ['queensbury', 'hsG', 5000, 1026.2, 'Sloan Wasserman (John Jay-Cross River)', 'Course record, 2025 New York Class B champion'],
  ['oaklawn', 'hsB', 5000, 931.5, 'Brian Burns (Bentonville)', '6A winning time, 2025 state championships'],
  ['oaklawn', 'hsG', 5000, 1049.5, 'Lilly Beshears (Har-Ber)', '6A winning time, 2025 state championships'],
  ['reno', 'hsB', 5000, 942, 'Carter Prater (Sky Pointe)', 'Course record, 2025 5A state championships'],
  ['reno', 'hsG', 5000, 1074, 'Gioia Coudriet (Galena)', '5A winning time, 2025 state championships'],
  ['ashton', 'colM', 8000, 1415, 'Malachy Schrobilgen (Wisconsin)', 'Winning time, 2014 Big Ten championships'],
  ['ashton', 'colW', 6000, 1166.3, "Leah O'Connor (Michigan State)", 'Winning time, 2014 Big Ten championships'],
  ['toka', 'hsB', 5000, 864.4, 'Kaden Evans (American Fork)', 'Winning time, 2024 Nike Cross Regionals Southwest'],
  ['toka', 'hsG', 5000, 950, 'Jane Hedengren (Timpview)', 'Winning time, 2024 Nike Cross Regionals Southwest'],
  ['gardner', 'hsB', 5000, 938, 'Marcelo Rocha (Peabody)', 'Massachusetts Division I champion, 2016'],
  ['gardner', 'hsG', 5000, 1107, 'Grace Connolly (Natick)', 'Massachusetts Division I champion, 2016'],
  ['goddard', 'hsB', 5000, 897.7, 'Devan Kipyego (St. Raphael)', 'Ocean State Invitational, 2022'],
  ['goddard', 'hsG', 5000, 966.87, 'Katelyn Tuohy (North Rockland)', 'Ocean State Invitational, 2018'],
  ['masterson', 'colM', 8000, 1422.1, 'Jacob Thomson (Kentucky)', 'Bluegrass Invitational, 2017'],
  ['masterson', 'colW', 5000, 1002.1, 'Katy Kunc (Kentucky)', 'Bluegrass Invitational, 2017'],
  ['polegreen', 'colM', 8000, 1447.1, 'Kevin Sanchez (Notre Dame)', 'USATF under 20 champion, 2024'],
  ['polegreen', 'colW', 6000, 1231, 'Zariel Macchia (William Floyd)', 'USATF under 20 champion, 2024'],
  ['pierce', 'hsB', 4828, 936.5, 'Max Arroyo (San Pedro)', 'Division I winning time, 2019 City Section championships'],
  ['pierce', 'hsG', 4828, 1083.5, 'Sofia Abrego (Granada Hills)', 'Division I winning time, 2019 City Section championships'],
  ['monu', 'hsB', 5000, 896.7, 'Oliver Horton (Coronado)', 'Class 4A Region 5 winning time, 2026'],
  ['monu', 'hsG', 5000, 1067.1, 'Vivian Jack (The Classical Academy)', 'Class 4A Region 5 winning time, 2026'],
  ['ggp', 'proM', 10000, 1746, 'Garrett Heath (Brooks Beasts)', 'USATF Club Championships winning time, 2015'],
  ['ggp', 'proW', 6000, 1191, 'Amy Van Alstine (Northern Arizona Elite)', 'USATF Club Championships winning time, 2015'],
  ['highland', 'hsB', 5000, 957.1, 'Jack Casey (La Salle Academy)', 'Highland Park Invitational, 2021'],
  ['highland', 'hsG', 5000, 1070.9, 'Reese Fahys (East Greenwich)', 'Highland Park Invitational, 2021'],
  ['gcsu', 'colM', 8000, 1490.6, 'Finnian Russell (Flagler)', 'Peach Belt champion, 2025'],
  ['gcsu', 'colW', 5000, 1122.9, 'Chloe Smith (Flagler)', 'Peach Belt champion, 2025'],
  ['bourbon', 'hsB', 5000, 928.2, 'Will Sheets (Covington Catholic)', 'Kentucky Class 3A champion, 2022'],
  ['bourbon', 'hsG', 5000, 1027.6, 'Ciara O\'Shea (Madison Central)', 'Kentucky Class 3A champion, 2022'],
  ['belfast', 'hsB', 5000, 903.74, 'Colby Flynn (Bishop Hendricken)', 'New England champion, 2026'],
  ['belfast', 'hsG', 5000, 1002.1, 'Madeleine Lane (Hopkinton)', 'New England champion, 2026'],
  ['barge', 'hsB', 6000, 1148, 'Caleb Wagener', 'NZ Secondary Schools champion, 2025'],
  ['barge', 'hsG', 4000, 874, 'Siena Mackley', 'NZ Secondary Schools champion, 2025'],
  ['hagley', 'proM', 10000, 1877, 'Connor Melton', 'NZ champion, 2025'],
  ['hagley', 'proW', 10000, 2139, 'Hannah Gapes', 'NZ champion, 2025'],
  ['spa', 'proM', 9000, 1694.2, 'Ronan Lee', 'North Island champion, 2026'],
  ['massey', 'hsB', 6000, 1142, 'Daniel Prescott (St Thomas of Canterbury)', 'NZ Secondary Schools champion, 2023'],
  ['massey', 'hsG', 4000, 851, "Catherine Lund (Otago Girls' High School)", 'NZ Secondary Schools champion, 2023'],
  ['ungxc', 'colM', 8000, 1491.6, 'Avery Jaynes (Augusta)', 'Peach Belt champion, 2024'],
  ['ungxc', 'colW', 5000, 1042.5, 'Taylor Stone (Flagler)', 'Peach Belt champion, 2024'],
  ['deerfield', 'hsB', 5000, 960.21, 'Shepherd Butler (Bishop Hendricken)', 'RITCA Injury Fund Carnival, 2026'],
  ['deerfield', 'hsG', 5000, 1126.12, 'Carly Gill (Barrington)', 'RITCA Injury Fund Carnival, 2026'],
  ['rvxc', 'hsB', 5000, 985.99, 'Patrick Ditmars (Cherokee)', 'Burlington County Open, 2021'],
  ['rvxc', 'hsG', 5000, 1117.07, 'Nicole Clifford (Cherokee)', 'Burlington County Open, 2021'],
  ['silvercreek', 'colM', 10000, 1752.7, 'William Zegarski (Butler)', 'NCAA Great Lakes Regional champion, 2024'],
  ['silvercreek', 'colW', 6000, 1169.7, 'Mercy Kinyanjui (Toledo)', 'NCAA Great Lakes Regional champion, 2024'],
  ['halswell', 'hsB', 6000, 1089, 'Finn Wilson (Auckland Grammar)', 'NZ Secondary Schools champion, 2013'],
  ['halswell', 'hsG', 4000, 786, "Rosa Flanagan (Rangi Ruru Girls')", 'NZ Secondary Schools champion, 2013'],
  ['saxton', 'hsB', 6000, 1126, 'Christian De Vaal (Macleans)', 'NZ Secondary Schools champion, 2022'],
  ['saxton', 'hsG', 4000, 860, "Zara Geddes (St Hilda's)", 'NZ Secondary Schools champion, 2022'],
  ['agrodome', 'hsB', 6000, 1162, 'Daniel Hoy (Westlake Boys)', 'NZ Secondary Schools champion, 2016'],
  ['agrodome', 'hsG', 4000, 883, 'Tessa Webb (Feilding)', 'NZ Secondary Schools champion, 2016'],
  ['ascot', 'hsB', 6000, 1077, 'Caleb Wagener (Auckland Grammar)', 'NZ Secondary Schools champion, 2024'],
  ['timpanogos', 'colM', 10000, 1779.6, 'Conner Mantz (BYU)', 'Winning time, 2021 NCAA Mountain Regional'],
  ['timpanogos', 'colW', 6000, 1217.9, "Taryn O'Neill (Northern Arizona)", 'Winning time, 2021 NCAA Mountain Regional'],
  ['cottonwood', 'colM', 10000, 1810.4, 'Haftu Knight (Texas)', 'Winning time, 2021 NCAA South Central Regional'],
  ['cottonwood', 'colW', 6000, 1199.3, 'Grace Forbes (Rice)', 'Winning time, 2021 NCAA South Central Regional'],
  ['cottonwood', 'hsB', 5000, 966.3, 'Wells Peterson (San Antonio TMI)', '6A winning time, 2024 TAPPS state championships'],
  ['blueriver', 'hsB', 5000, 930, 'Banner Barnes (Noblesville)', 'Winning time, 2025 IHSAA Shelbyville Regional'],
  ['blueriver', 'hsG', 5000, 1035.1, 'Libby Dowty (Indian Creek)', 'Winning time, 2025 IHSAA Shelbyville Regional'],
  ['blueriver', 'colM', 8000, 1467.4, 'Alex Phillip (John Carroll)', 'Winning time, 2021 NCAA Division III Great Lakes Regional'],
  ['blueriver', 'colW', 6000, 1276.2, 'Evie Bultemeyer (Trine)', 'Winning time, 2021 NCAA Division III Great Lakes Regional'],
  ['abbey', 'colM', 10000, 1798.3, 'Isaac Harding (Grand Valley State)', 'Winning time, 2021 NCAA Division II Championships'],
  ['abbey', 'colW', 6000, 1222, 'Hannah Becker (Grand Valley State)', 'Winning time, 2021 NCAA Division II Championships'],
  ['choctaw', 'colM', 8000, 1469.6, 'Chasen Hunt (Lynchburg)', 'Winning time, 2024 NCAA Division III South Regional'],
  ['choctaw', 'colW', 6000, 1294.7, 'Olivia Warr (Washington and Lee)', 'Winning time, 2024 NCAA Division III South Regional'],
  ['choctaw', 'hsB', 5000, 920.2, 'Andrew Brown (Tupelo)', '7A winning time, 2026 MHSAA state championships'],
  ['choctaw', 'hsG', 5000, 1133.1, 'Grace Hoeniges (Northwest Rankin)', '7A winning time, 2026 MHSAA state championships'],
  ['spokane', 'colM', 8000, 1352.6, 'Solomon Kipchoge (Washington State)', 'Winning time, 2025 West Coast Conference Championships'],
  ['spokane', 'colW', 6000, 1175, 'Rosemary Longisa (Washington State)', 'Winning time, 2025 West Coast Conference Championships'],
  ['spokane', 'hsB', 5000, 862.7, 'Garrett Faught (Oregon Distance Project)', 'Winning time, 2026 NXR Northwest'],
  ['amend', 'colM', 10000, 1825.5, 'Mario Giannini (Chico State)', 'Winning time, 2024 NCAA Division II West Regional'],
  ['amend', 'colW', 6000, 1192.7, 'Rosie Fordham (Alaska Fairbanks)', 'Winning time, 2024 NCAA Division II West Regional'],
  ['parkhurst', 'hsB', 5000, 913.6, 'Luka Rout (Fargo Davies)', 'Class A winning time and state meet record, 2026 NDHSAA state championships'],
  ['parkhurst', 'hsG', 5000, 1010, 'Ruby Ihmels (Century)', 'Class A winning time, 2026 NDHSAA state championships'],
  ['yankton', 'colM', 10000, 1806.8, 'Dylan Sprecker (Pittsburg State)', 'Winning time, 2026 NCAA Division II Central Regional'],
  ['natchitoches', 'hsB', 4828, 892.3, 'Brennan Robin (Parkway)', 'Division I winning time, 2026 LHSAA state championships'],
  ['natchitoches', 'hsG', 4828, 1072.2, "Hannah Schneider (St. Joseph's Academy)", 'Division I winning time, 2026 LHSAA state championships'],
  ['cabell', 'hsB', 5000, 939.7, 'Micah Gainer (University)', 'AAAA winning time, 2026 WVSSAC state championships'],
  ['cabell', 'hsG', 5000, 1074, 'Sadie Yates (Musselman)', 'AAAA winning time, 2026 WVSSAC state championships'],
  ['hpa', 'hsB', 5000, 1043.1, 'Stephen Kozuma (Radford)', 'Division I winning time, 2026 HHSAA state championships'],
  ['hpa', 'hsG', 5000, 1188.9, 'Kaitlyn Bitterman (Mililani)', 'Division I winning time, 2026 HHSAA state championships'],
  ['trentham', 'hsB', 6000, 1187, 'Corban Holmes (Bethlehem College)', 'NZ Secondary Schools champion, 2026'],
  ['trentham', 'hsG', 4000, 898, 'Denika Clooney (Otamatea High School)', 'NZ Secondary Schools champion, 2026'],
  ['plouay', 'proM', 10010, 2018, 'Morhad Amdouni (France)', 'French champion, 2018'],
  ['capdecouverte', 'proM', 9920, 1953, 'Michaël Gras (France)', 'French champion, 2024'],
  ['capdecouverte', 'proW', 9190, 2060, 'Cécile Jarousseau (France)', 'French champion, 2024'],
  ['chamberscreek', 'proM', 10000, 1868.6, 'Kenneth Rooks', 'Winning time, 2024 USATF Club Championships'],
  ['wakemed', 'hsB', 5000, 863.26, 'Keegan Smith (Knoxville Catholic)', 'Winning time, Nike Cross Southeast 2024'],
  ['wakemed', 'hsG', 5000, 962.1, 'Irene Riggs (Morgantown)', 'Winning time, Nike Cross Southeast 2022'],
  ['wickham', 'hsB', 5000, 898, 'Alex Ostberg (Darien)', 'Course record, 2014 State Open'],
  ['wickham', 'hsG', 5000, 1059, 'Kate Wiser (Pomperaug)', 'Course record, 2019'],
  ['bowdoin', 'hsB', 5000, 909.6, 'Bocelli Howland-Vlahakis (Phillips Exeter)', 'Course record, Nike Cross Northeast 2026'],
  ['bowdoin', 'hsG', 5000, 1020.6, 'Blair Bartlett (Lawrenceville)', 'Winning time, Nike Cross Northeast 2025'],
  ['atapuerca', 'proM', 6821, 1205, 'Mathew Kipsang (Kenya)', 'Winning time, Cross de Atapuerca 2025'],
  ['atapuerca', 'proW', 6821, 1341, 'Nadia Battocletti (Italy)', 'Winning time, Cross de Atapuerca 2025'],
  ['mandria', 'proM', 9572, 1773, 'Jakob Ingebrigtsen (Norway)', 'Winning time, 2022 European Championships'],
  ['mandria', 'proW', 7662, 1585, 'Karoline Bjerkeli Grøvdal (Norway)', 'Winning time, 2022 European Championships'],
];
export const REAL_RECORDS = REAL_ROWS.map(([venue, div, D, t, who, what]) => ({ venue, div, D, t, who, what }));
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
  for (const k of SECTIONS) if (!raw[k] || typeof raw[k] !== 'object') b[k] = {};
  if (!raw.rv) { rateBook(b); saveBook(b); } // books from before performance ratings
  return b;
}
/** @param {Book} b */
export const saveBook = (b) => store.set(KEY, b);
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
/** (old: the times from before the race had its real route, sim/route.js) @param {string} venue @param {string} div @param {number} D */
const markKey = (venue, div, D, old = false) => `${venue}|${div}|${Math.round(D)}${old ? '' : wayKey(courseOf(venue), D)}`;
/** @param {string} venue @param {string} div @param {number} D @param {boolean} track */
const pbKeyOf = (venue, div, D, track, old = false) => (track ? `trk|${div}|${Math.round(D)}` : markKey(venue, div, D, old));
/** @param {number} t @param {boolean} [track] */
export const fmtMark = (t, track) => fmtTime(t, track ? 2 : 1);
/** The same for any event's: a jump, a throw or a multi is under its event's code, its mark kept in t (js/game/eventBook.js).
 * @param {number} t @param {boolean} track @param {number} D @param {string} div */
export const fmtRow = (t, track, D, div) => (track && kindOf(D) ? markText(D, t, { tier: divOf(div).tier }) : fmtMark(t, track));
/** A row of the book from what a finished event knows. @param {Omit<Mark, 'd'> & { now: Date }} x @returns {Mark} */
export const bookRow = ({ now, ...x }) => ({ ...x, d: isoDate(now) });
/** @param {number} D @param {boolean} [track] */
export const distText = (D, track) => (track ? eventName(D) : xcDist(Math.round(D)));
/** @param {number} n */
const pad = (n) => String(n).padStart(2, '0');
/** @param {Date} x */
const isoDate = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
/** @param {number} t */
const t2 = (t) => +t.toFixed(2);

// The career whose races are being recorded (the hub sets it): a shared or team career's runner
// keeps their own PRs, not the one-player save's.
/** @type {Career | null} */
let bookCareer = null;
/** @param {Career | null | undefined} c */
export const setBookCareer = (c) => { bookCareer = c?.ath ? c : null; };
// The career on screen: the one the hub set, else the one-player save (the hub's runner, the results' rating note).
/** @returns {Career | null} */
export const shownCareer = () => bookCareer ?? store.get('harrier.career');

/**
 * @typedef {{ mode?: string, myTeam?: string | null, now?: Date, career?: Career | null,
 *   dynasty?: { season?: number } | null }} RecordOpts
 * @typedef {{ m: Mode, season: string, career: Career | null }} RecordCtx
 * @typedef {{ time?: number, mark?: number, s?: number, meet?: string, tier?: Tier, venue?: string }} SavedPR
 * @typedef {Pick<Career, 'sex' | 'seed' | 'ath'> & { prs?: Partial<Record<string, SavedPR>>,
 *   track?: { prs?: Partial<Record<number, SavedPR>> } }} SavedCareer a career save, maybe from an older version
 */
/**
 * @param {{ cfg: { raceDay?: boolean } }} race
 * @param {RecordOpts} o
 * @returns {RecordCtx}
 */
export function contextOf(race, o) {
  if (o.mode === 'coach') return { m: 'coach', season: '', career: null };
  if (o.mode === 'manager') {
    const d = o.dynasty !== undefined ? o.dynasty : store.get('harrier.dynasty');
    return { m: 'manager', season: d?.season ? `Season ${d.season}` : '', career: null };
  }
  if (race.cfg.raceDay) return { m: 'quick', season: '', career: null };
  /** @type {Career | null} */
  const career = o.career !== undefined ? o.career : shownCareer();
  const season = career?.ath ? `${TIER_LABEL[career.tier]} year ${career.year || 1}`.trim() : '';
  return { m: 'career', season, career };
}

/**
 * Everything one race's records need, worked out once.
 * @typedef {{ race: Race, book: Book, out: Recorded, ctx: RecordCtx, res: { r: Runner, place: number }[],
 *   trk: boolean, D: number, div: string, venue: string, date: string, where: string, mt: string,
 *   W: Runner & { time: number }, rr: import('./f2types.js').RaceRatings | null,
 *   wx: import('../data/climate.js').WxKind | null, entry: (r: Runner, place: number) => Mark, fm: (t: number) => string, who: (r: Runner) => string }} Rec
 */

/** The runner this screen's person ran; nobody, for one who only watched an online race (its first player isn't them). @param {Race} race */
const yours = (race) => (race.online && !race.localId ? null : race.player);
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
  if (race.relay || race.cuts) return out; // (a guillotine race: its own list, game/cutBook.js)
  if (race.course.own) return Object.assign(out, recordOwn(race, opts.now)); // (a player's own course: its own list)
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
  const me = (/** @type {Runner} */ r) => r.isPlayer && (!race.online || r.ath.id === race.localId); // online: only this screen's runner
  const mine = (/** @type {Runner} */ r) => me(r) || (ctx.m === 'manager' && !!opts.myTeam && r.teamId === opts.myTeam)
    || (ctx.m === 'coach' && r.ath.id === 'me');
  /** @type {import('./f2types.js').RaceRatings | null} */
  let rr = null;
  try { rr = race._ratings ?? (race._ratings = rateRace(race)); } catch (e) { console.warn('ratings', e); }
  const wx = trk ? null : wxOf(race);
  /** @type {Rec} */
  const x = {
    race, book, out, ctx, res, trk, D, wx, div: race.divKey, venue, date, where: race.course.name, mt,
    W: /** @type {Runner & { time: number }} */ (res[0].r), rr,
    entry: (r, place) => {
      const rt = rr?.by.get(r.ath.id);
      return { t: t2(r.time ?? 0), n: fullName(r.ath), tm: r.team?.name ?? '', d: date, m: ctx.m, mt,
        y: ctx.season, pl: place,
        me: mine(r) ? 1 : 0, ...(rt ? { r: rt.pts } : {}), ...(wx ? { w: wx } : {}) };
    },
    fm: (t) => fmtMark(t, trk),
    who: (r) => (me(r) ? 'You' : fullName(r.ath)),
  };
  courseRecords(x);
  ratedRecords(x);
  meetRecord(x);
  const P = yours(race);
  if (P?.time != null) personalBest(x, /** @type {Runner & { time: number }} */ (P));
  saveBook(book);
  return out;
}

/**
 * Course (or stadium) records and the all-time top 10.
 * @param {Rec} x
 */
function courseRecords({ race, book, out, res, trk, D, div, venue, date, where, mt, W, wx, entry, fm, who }) {
  const ck = markKey(venue, div, D);
  if (wx) { const k = `${wx}|${ck}`, L = (book.wx ??= {}); L[k] = [...(L[k] ?? []), ...res.slice(0, TOP).map((y) => entry(y.r, y.place))].sort((a, b) => a.t - b.t).slice(0, TOP); }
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
    const by = gapS(prev.t - W.time);
    out.lines.push({ k: 'good', t: `${label}. ${who(W)}, ${fm(W.time)}, ${by} under ${whose(race, prev, W)} mark.`, s: `${brief(who, W)} set the ${label.toLowerCase()} by ${by}.` });
    out.record = true;
  }
  const P = yours(race);
  if (P?.time == null) return;
  // ranked among the player's own times in the book (the fastest is the personal best's line)
  const mine = merged.filter((e) => e.me);
  const k = mine.findIndex((e) => e.t === t2(P.time ?? 0) && e.d === date && e.mt === mt);
  if (k > 0) out.lines.push({ k: 'good', t: `Your ${ordinal(k + 1)} fastest time all-time at ${where}.`, s: `Your ${ordinal(k + 1)} fastest time ever here.` });
}

/**
 * The all-time list by rating, across courses and tracks.
 * @param {Rec} x
 */
function ratedRecords({ race, book, out, res, trk, D, div, venue, date, where, mt, W, rr, entry, who }) {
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
      t: `Best rating in the book. ${who(W)}, ${top.r}, beating ${whose(race, before, W)} ${before.r}.` });
  }
}

/** Whose mark was beaten: yours, by name, when you're in this race (it said 'under Jordan Reyes's mark' to Jordan Reyes); 'their own' when whoever beat it had set it. @param {Race} race @param {{ n: string, me?: 0 | 1 }} m @param {import('../sim/types.js').Runner} [by] */
const whose = (race, m, by) => { const P = yours(race); if (m.me && P && m.n === fullName(P.ath)) return 'your'; return by && m.n === fullName(by.ath) ? 'their own' : `${m.n}'s`; };
/** who set it, in few letters @param {(r: import('../sim/types.js').Runner) => string} who @param {import('../sim/types.js').Runner} r */
const brief = (who, r) => (who(r) === 'You' ? 'You' : shortName(r.ath));
/** @param {Rec} x */
function meetRecord({ race, book, out, D, div, venue, W, entry, fm, who }) {
  if (!race.meetName) return;
  const mk = `${race.meetName}|${venue}|${div}|${Math.round(D)}${wayKey(race.course, D)}`;
  const pm = book.meets[mk];
  if (pm && W.time >= pm.t - 0.005) return;
  book.meets[mk] = { ...entry(W, 1), venue, div, D: Math.round(D), meet: race.meetName };
  if (!pm) return;
  out.lines.push({ k: 'good', t: `Meet record. ${who(W)}, ${fm(W.time)}, beating ${whose(race, pm, W)} ${fm(pm.t)}.`, s: `${brief(who, W)} set the meet record.` });
  out.meetRecord = true;
}

/** A career's best here at any level: the book keeps each level apart, and a pro's mile was called their first. @param {PBOwner} o @param {string} pk */
function lifeBest(o, pk) {
  const any = (/** @type {string} */ k) => k.replace(/\|[^|]*/, '');
  return Object.entries(o.rows).reduce((/** @type {PBOwner['rows'][string]} */ best, [k, r]) => (r && any(k) === any(pk) && (!best || r.t < best.t) ? r : best), undefined);
}
/**
 * Personal bests: the quick-race runner by name, each career athlete by save; and outside a
 * career, the best rating (a career's season and career bests are in its save).
 * @param {Rec} x
 * @param {Runner & { time: number }} P
 */
function personalBest(x, P) {
  const { book, out, ctx, trk, D, div, venue, date, where, mt, rr, wx, fm } = x;
  const name = fullName(P.ath), sex = divOf(div).sex;
  const owner = ctx.m === 'career' ? `c:${ctx.career?.seed ?? 'career'}` : `q:${slug(name)}:${sex}`;
  const o = (book.pbs[owner] ??= /** @type {PBOwner} */ ({ name, kind: ctx.m === 'career' ? 'career' : 'quick',
    sex, rows: {} }));
  o.name = name;
  const pk = pbKeyOf(venue, div, D, trk);
  const pp = o.rows[pk], best = ctx.m === 'career' ? lifeBest(o, pk) : pp;
  const thing = trk ? `the ${eventIn(D)}` : `${where} (${distText(D, trk)})`;
  /** @type {PB} */
  const row = { t: t2(P.time), d: date, mt, y: ctx.season, venue, vn: where, pl: P.place, div, D: Math.round(D), ...(wx ? { w: wx } : {}) };
  if (!pp || P.time < pp.t - 0.005) o.rows[pk] = row;
  if (!best || P.time < best.t - 0.005) {
    out.pb = true;
    const by = best ? `by ${gapS(best.t - P.time)}` : 'your first';
    out.lines.push({ k: 'good', t: `PR. ${fm(P.time)} for ${thing}, ${by}.`, s: best ? `Your PR ${by}.` : `Your first ${trk ? eventIn(D) : 'race here'}, so it sets your PR.` });
    out.best = P.time;
  } else { out.lines.push({ k: '', t: `PR still ${fm(best.t)}.`, s: '' }); out.best = best.t; }
  if (wx) {
    const W = (o.wx ??= {}), k = `${wx}|${pk}`, had = W[k];
    if (!had || P.time < had.t - 0.005) W[k] = row;
    if (had && best && P.time >= best.t - 0.005 && P.time < had.t - 0.005) out.lines.push({ k: 'good', t: `Your best here ${IN_WX[wx]}, ${fm(P.time)}, by ${gapS(had.t - P.time)}.`, s: `Your best here ${IN_WX[wx]}, by ${gapS(had.t - P.time)}.` });
  }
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
/** @param {string} venue @param {string} div @param {number} D @param {Book} [book] @param {string} [wx] in this weather only */
export const topList = (venue, div, D, book = loadBook(), wx = '') => (wx ? book.wx?.[`${wx}|${markKey(venue, div, D)}`] : book.marks[markKey(venue, div, D)]) ?? [];
/** whether times here from before the race had its real route are kept apart @param {string} venue @param {number} D */
export const hasOld = (venue, D) => !!wayKey(courseOf(venue), D);
/** and those times @param {string} venue @param {string} div @param {number} D @param {Book} [book] */
export const oldList = (venue, div, D, book = loadBook()) => (hasOld(venue, D) ? book.marks[markKey(venue, div, D, true)] ?? [] : []);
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
  const way = hasOld(venue, D);
  return Object.entries(book.meets)
    .flatMap(([k, m]) => (m?.venue === venue && m.div === div && m.D === Math.round(D) ? [way && !k.endsWith('|r') ? { ...m, old: true } : m] : []))
    .sort((a, b) => compareMarks(D, a.t, b.t));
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
 * PRs for one venue, division and distance from everyone in the book, with the current career's
 * own PRs (kept in its save) merged in.
 * @param {string} venue
 * @param {string} div
 * @param {number} D
 * @param {{ track?: boolean, career?: Career | null, book?: Book, old?: boolean, wx?: string }} [o] wx: in this weather only; old: those from before its real route
 */
export function pbsFor(venue, div, D, { track = false, career = store.get('harrier.career'), book = loadBook(), old = false, wx = '' } = {}) {
  const pk = pbKeyOf(venue, div, D, track, old);
  /**
   * @type {{
   *   owner: string, name: string, kind: string, t: number, mt: string, y: string, vn: string, d: string }[]}
   */
  const rows = Object.entries(book.pbs).flatMap(([owner, o]) => {
    const r = wx ? o?.wx?.[`${wx}|${pk}`] : o?.rows[pk];
    return o && r ? [{ owner, name: o.name, kind: o.kind, ...r }] : [];
  });
  const row = career && !wx ? careerPB(career, venue, div, D, track, old) : null;
  const have = row && rows.find((r) => r.owner === row.owner);
  if (row && !have) rows.push(row);
  else if (row && have && (biggerWins(D) ? row.t > have.t : row.t < have.t - 0.005)) Object.assign(have, row);
  return rows.sort((a, b) => compareMarks(D, a.t, b.t));
}

/**
 * The career's own PR for a venue, division and distance, as a row of the PR list.
 * @param {SavedCareer} career
 * @param {string} venue
 * @param {string} div
 * @param {number} D
 * @param {boolean} track
 */
function careerPB(career, venue, div, D, track, old = false) {
  const { sex, tier } = divOf(div);
  if (career.sex !== sex) return null;
  const pr = savedPR(career, venue, D, track, old);
  const t = track ? markOf(D, pr) : pr?.time;
  if (!pr || !t || (pr.tier && pr.tier !== tier)) return null;
  return { owner: `c:${career.seed}`, name: fullName(career.ath), kind: 'career', t, d: '', mt: pr.meet ?? '',
    y: `Season ${pr.s ?? ''}`.trim(), vn: pr.venue ?? '' };
}
/**
 * A track PR (by event) or a course PR (by venue and distance), as the save holds it.
 * @param {SavedCareer} career @param {string} venue @param {number} D @param {boolean} track
 * @returns {SavedPR | undefined}
 */
function savedPR(career, venue, D, track, old = false) {
  if (track) return career.track?.prs?.[D];
  const pr = career.prs?.[`${venue}:${Math.round(D)}${!old && hasOld(venue, D) ? ':r' : ''}`];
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

const TIER_DIVS = /** @type {const} */ ({ hs: ['hsB', 'hsG'], college: ['colM', 'colW'], pro: ['proM', 'proW'] });
/** Whether this took a course's or stadium's real record, and not one you already held. @param {import('./career.js').Career} c @param {import('./career.js').Result} h */
export function tookRecord(c, h) {
  const D = Number(h.event ?? h.dist), div = TIER_DIVS[h.tier][c.sex === 'F' ? 1 : 0], real = realRecord(h.course, div, D), t = h.time;
  if (h.place !== 1 || !t || !real || t >= real.t) return false;
  return !c.history.some((x) => x !== h && x.course === h.course && Number(x.event ?? x.dist) === D && x.tier === h.tier && !!x.time && x.time <= t && !x.relay);
}
