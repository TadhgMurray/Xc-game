// When a race is run: a time of day for every meet, the real one where it is known (startTimes.js), else one usual for its
// kind, always the same for the same meet. From what every device has of a race (its course, its meet's name, how far and who
// runs), so nothing of it is saved or sent: only a quick race's own choice is (cfg.hour). It changes the light and nothing else.
import { hashStr } from '../util.js';
import { DIVISIONS } from './courses.js';
import { START_TIMES, USUAL_TIMES } from './startTimes.js';

/** @typedef {'morning' | 'day' | 'evening' | 'night'} Hour */
/** @typedef {{ t: string, hour: Hour }} Start t: on the clock there, 24 hours */
/** @type {Record<Hour, string>} */
export const HOURS = { morning: 'Early morning', day: 'Day', evening: 'Evening', night: 'Night' };
/** @param {unknown} h @returns {Hour | null} */
export const cleanHour = (h) => (typeof h === 'string' && Object.hasOwn(HOURS, h) ? /** @type {Hour} */ (h) : null);

/** courses lit all along the way for their own meets */
const LIT = new Set(['toka', 'wood', 'yankton', 'brookside']);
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
const AT = { toka: 'Desert Twilight', wood: 'Woodbridge Cross Country Classic', yankton: 'Augustana Twilight', brookside: 'Cool Breeze Invitational', stanford: 'Payton Jordan Invitational',
  arcadia: 'Arcadia Invitational', franklinfield: 'Penn Relays', myers: 'Texas Relays', hilmer: 'Mt. SAC Relays', bislett: 'Bislett Games', louis2: 'Herculis' };

/** @param {string} name @param {boolean} own a meet with the place's own name @param {any} course @param {number} D @param {string} sex @returns {Start} */
function trackStart(name, own, course, D, sex) {
  const u = USUAL_TIMES, by = `${name}|${course.id}`;
  if (/^NCAA \w+ First Round/.test(name)) return /** @type {Start} */ (real('NCAA First Round', D, sex));
  if (/Opener$|Dual meet|trial$/i.test(name)) return between(u.smallTrack, by);
  if (own && course.id === 'hayward' && /NCAA final/.test(name)) return /** @type {Start} */ (real('NCAA Outdoor Championships', D, sex));
  if (own && !/State final/.test(name) && AT[course.id]) return /** @type {Start} */ (real(AT[course.id], D, sex));
  if (/^League|sectional$/i.test(name)) return between(u.eveningTrack, by);
  if (/Grand prix/i.test(name) || /champ|final|relays|invit|diamond|classic/i.test(name)) return between(u.nightTrack, by);
  return between(u.smallTrack, by);
}
/** @param {string} name @param {boolean} own @param {any} course @param {number} D @param {{ sex: string, tier: string }} div @returns {Start} */
function xcStart(name, own, course, D, { sex, tier }) {
  const u = USUAL_TIMES, by = `${name}|${course.id}`;
  if (own && litCourse(course)) return /** @type {Start} */ (real(AT[course.id], D, sex));
  if (tier === 'hs' && name === 'National championship') return /** @type {Start} */ (real(course.id === 'balboa' ? 'Brooks XC Championships' : 'Nike Cross Nationals', D, sex));
  if (name === 'NCAA Championships') return /** @type {Start} */ (real('NCAA Division I Cross Country Championships', D, sex));
  if (course.id === 'bathurst' && /world/i.test(name)) return /** @type {Start} */ (real('World Cross Country Championships 2023', D, sex));
  if (tier === 'pro') return between(u.champXc, by); // (the ones known are at midday or after)
  if (tier === 'hs' && /^(State|Conference|League|Section)/.test(name)) return between(u.hsChamp, by);
  if (tier === 'college' && /Regional$/.test(name)) return between(u.regionalXc, by);
  if (/champ|national|regional$|sectional|trials/i.test(name)) return between(u.champXc, by);
  return between(tier === 'hs' ? u.hsXc : u.collegeXc, by);
}

/**
 * When a race starts, and the light it is run in; null under a roof, where neither shows.
 * @param {{ course: any, meetName?: string, D: number, div: { sex: string, tier: string } }} o @returns {Start | null}
 */
export function startTime({ course, meetName = '', D, div }) {
  if (course.indoor) return null;
  const name = meetName.replace(/, JV race$/, ''), own = !name || name.startsWith(course.name);
  return real(name, D, div.sex) ?? (course.track ? trackStart(name, own, course, D, div.sex) : xcStart(name, own, course, D, div));
}
/** the light a race is run in: as picked for it, else its meet's @param {any} race @returns {Hour} */
export function hourOf(race) {
  if (race.course.indoor) return 'day';
  if (race.hour) return race.hour; // (sent so to the view's own worker: render/viewPack.js)
  return race.cfg?.hour ?? (race.meetName ? startTime(race)?.hour : null) ?? 'day';
}
/** the same for a race still to be made, from what it will be made of @param {{ course: any, distance: number, divKey?: string, meetName?: string, hour?: Hour }} o */
export const hourOfSetup = ({ course, distance, divKey = 'hsB', meetName, hour }) =>
  hourOf({ course, D: distance, div: DIVISIONS[/** @type {import('../sim/types.js').DivKey} */ (divKey)], meetName, cfg: { hour } });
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
  const h = race.cfg?.hour, s = race.meetName ? startTime(race) : null;
  if (h && h !== s?.hour) return HOURS[/** @type {Hour} */ (h)].toLowerCase();
  return s ? clockText(s.t) : '';
}
