// When a race is run: a time of day for every meet, the real one where it is known (startTimes.js), else one usual for its
// kind, always the same for the same meet. From what every device has of a race (its course, its meet's name, how far and who
// runs), so nothing of it is saved or sent: only a quick or an online race's own choice is (cfg.hour:
// one light, or 'random', drawn from its seed out of the times such races have there). It changes the light and nothing else.
import { hashStr } from '../util.js';
import { DIVISIONS } from './courses.js';
import { START_TIMES, USUAL_TIMES } from './startTimes.js';

/** @typedef {'morning' | 'day' | 'evening' | 'night'} Hour */
/** @typedef {{ t: string, hour: Hour }} Start t: on the clock there, 24 hours */
/** @type {Record<Hour, string>} */
export const HOURS = { morning: 'Early morning', day: 'Daytime', evening: 'Evening', night: 'Night' };
/** @param {unknown} h @returns {Hour | null} */
export const cleanHour = (h) => (typeof h === 'string' && Object.hasOwn(HOURS, h) ? /** @type {Hour} */ (h) : null);

/** what a race is set to: one of them, or random @param {unknown} h @returns {Hour | 'random' | null} */
export const cleanPick = (h) => (h === 'random' ? h : cleanHour(h));
/** the choices, as they are shown @type {[Hour | 'random', string][]} */
export const PICKS = [['random', 'Random'], .../** @type {[Hour, string][]} */ (Object.entries(HOURS))];

/** courses lit all along the way for their own meets */
const LIT = new Set(['toka', 'wood', 'yankton', 'brookside', 'galway']);
/** the lights of a course out of town: is it run at night there @param {{ id?: string }} c */
export const litCourse = (c) => LIT.has(c.id ?? '');

const mins = (/** @type {string} */ t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const clock = (/** @type {number} */ m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** the light at a time with no place or date to go by @param {number} m */
const lightAt = (m) => (m <= 570 ? 'morning' : m < 1050 ? 'day' : m < 1200 ? 'evening' : 'night');
/** and with the sun's height known there @param {number} sun degrees @param {number} m */
const lightOfSun = (sun, m) => (sun < 0 ? 'night' : m < 720 ? (sun < 18 ? 'morning' : 'day') : sun < 22 && m >= 960 ? 'evening' : 'day');
/** a time between two, by ten minutes, the same one for the same name @param {{ from: string, to: string }} u @param {string} name @returns {Start} */
const between = ({ from, to }, name) => {
  const a = mins(from), n = Math.floor((mins(to) - a) / 10) + 1, m = a + (hashStr(name) % n) * 10;
  return { t: clock(m), hour: lightAt(m) };
};
/** its time in the list of real ones @param {string} name @param {number} D @param {string} sex @returns {Start | null} */
function real(name, D, sex) {
  const m = START_TIMES.find((x) => x.name === name);
  if (!m) return null;
  // (the race itself; else one as long, or as near to it as there is, of the same runners first)
  const far = (/** @type {{ dist: number, sex: string }} */ r) => (r.dist ? Math.abs(Math.log(r.dist / D)) : 0) + (r.sex && r.sex !== sex ? 0.01 : 0);
  const r = m.races.reduce((a, b) => (far(b) < far(a) ? b : a));
  return { t: r.t, hour: lightOfSun(r.sun, mins(r.t)) };
}
/** what a meet at a course or a track goes by @type {Record<string, string>} */
const AT = { toka: 'Desert Twilight', wood: 'Woodbridge Cross Country Classic', yankton: 'Augustana Twilight', brookside: 'Cool Breeze Invitational', galway: 'Cool Breeze Invitational 2026', newhall: 'De La Salle Invitational', haywardhs: 'North Coast Section Championships', stanford: 'Payton Jordan Invitational',
  arcadia: 'Arcadia Invitational', franklinfield: 'Penn Relays', myers: 'Texas Relays', hilmer: 'Mt. SAC Relays', bislett: 'Bislett Games', louis2: 'Herculis' };

/** the first and the last start usual for a meet of that name @param {string} name @param {boolean} track @param {string} tier */
function usual(name, track, tier) {
  const u = USUAL_TIMES;
  if (track) {
    if (/Opener$|Dual meet|trial$/i.test(name)) return u.smallTrack;
    if (/^League|sectional$/i.test(name)) return u.eveningTrack;
    return /Grand prix|champ|final|relays|invit|diamond|classic/i.test(name) ? u.nightTrack : u.smallTrack;
  }
  if (tier === 'pro') return u.champXc; // (the ones known are at midday or after)
  if (tier === 'hs' && /^(State|Conference|League|Section)/.test(name)) return u.hsChamp;
  if (tier === 'college' && /Regional$/.test(name)) return u.regionalXc;
  if (/champ|national|regional$|sectional|trials/i.test(name)) return u.champXc;
  return tier === 'hs' ? u.hsXc : u.collegeXc;
}
/** a meet's real time, by another name than its own @param {string} name @param {boolean} own a meet with the place's own name @param {any} course
 * @param {number} D @param {{ sex: string, tier: string }} div @returns {Start | null} */
function known(name, own, course, D, { sex, tier }) {
  if (course.track) {
    if (/^NCAA \w+ First Round/.test(name)) return real('NCAA First Round', D, sex);
    if (/Opener$|Dual meet|trial$/i.test(name)) return null;
    if (own && course.id === 'hayward' && /NCAA final/.test(name)) return real('NCAA Outdoor Championships', D, sex);
    return own && !/State final/.test(name) && AT[course.id] ? real(AT[course.id], D, sex) : null;
  }
  if (own && AT[course.id]) return real(AT[course.id], D, sex);
  if (tier === 'hs' && name === 'National championship') return real(course.id === 'balboa' ? 'Brooks XC Championships' : 'Nike Cross Nationals', D, sex);
  if (name === 'NCAA Championships') return real('NCAA Division I Cross Country Championships', D, sex);
  return course.id === 'bathurst' && /world/i.test(name) ? real('World Cross Country Championships 2023', D, sex) : null;
}

/**
 * When a race starts, and the light it is run in; null under a roof, where neither shows.
 * @param {{ course: any, meetName?: string, D: number, div: { sex: string, tier: string } }} o @returns {Start | null}
 */
export function startTime({ course, meetName = '', D, div }) {
  if (course.indoor) return null;
  const name = meetName.replace(/, JV race$/, ''), own = !name || name.startsWith(course.name);
  return real(name, D, div.sex) ?? known(name, own, course, D, div) ?? between(usual(name, !!course.track, div.tier), `${name}|${course.id}`);
}
/**
 * One of the times a race of its kind has at that place, by its seed: every other one the real time of a meet known there, where one
 * is, else a time usual for its kind. @param {{ course: any, meetName?: string, D: number, div: { sex: string, tier: string } }} o @param {number} seed @returns {Start | null}
 */
export function randomStart({ course, meetName = '', D, div }, seed) {
  if (course.indoor) return null;
  const h = hashStr(`hour ${seed}`), there = START_TIMES.filter((m) => m.course === course.id);
  if (there.length && (litCourse(course) || h % 2)) return real(there[(h >>> 1) % there.length].name, D, div.sex);
  return between(usual(meetName, !!course.track, div.tier), `${meetName}|${course.id}|${seed}`);
}
/** when a race starts: as it was set to @param {any} race */
const startOf = (race) => (race.cfg?.hour === 'random' && race.cfg.seed != null ? randomStart(race, race.cfg.seed) : race.meetName ? startTime(race) : null);
/** the light a race is run in: as picked for it, else its meet's @param {any} race @returns {Hour} */
export function hourOf(race) {
  if (race.course.indoor) return 'day';
  if (race.hour) return race.hour; // (sent so to the view's own worker: render/viewPack.js)
  return cleanHour(race.cfg?.hour) ?? startOf(race)?.hour ?? 'day';
}
/** the same for a race still to be made, from what it will be made of (random, and no seed yet: its meet's own)
 * @param {{ course: any, distance: number, divKey?: string, meetName?: string, hour?: Hour | 'random', seed?: number }} o */
export const hourOfSetup = ({ course, distance, divKey = 'hsB', meetName, hour, seed }) =>
  hourOf({ course, D: distance, div: DIVISIONS[/** @type {import('../sim/types.js').DivKey} */ (divKey)], meetName, cfg: { hour, seed } });
/** the time in words: "8:40 am" @param {string} t */
export const clockText = (t) => { const h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'am' : 'pm'}`; };
/** a meet's time, for its page: what it will be raced over and by whom @param {string} meetName @param {any} course @param {number} D @param {string} divKey */
export function meetTimeText(meetName, course, D, divKey) {
  const s = course && startTime({ course, meetName, D, div: DIVISIONS[/** @type {import('../sim/types.js').DivKey} */ (divKey)] });
  return s ? clockText(s.t) : '';
}
/** in few words, for where a race's weather is: its time, or the light picked for it ('' under a roof) @param {any} race */
export function hourText(race) {
  if (race.course.indoor) return '';
  const h = cleanHour(race.cfg?.hour), s = startOf(race);
  if (h && h !== s?.hour) return HOURS[h].toLowerCase();
  return s ? clockText(s.t) : '';
}
