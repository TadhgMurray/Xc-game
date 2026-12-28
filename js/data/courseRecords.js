// The fastest anyone is known to have run on a course for real, to race as a ghost (game/ghost.js) and to read in the atlas. Only what a
// published source says, with where it says so in docs/course-records.md; a course with none has none, and only for the distance it was run over.

import { fmtTime } from '../util.js';

/** @typedef {import('../sim/types.js').DivKey} DivKey */
/** @typedef {{ sex: 'M' | 'F', hs: boolean, D: number, t: number, who: string, year: number }} CourseRecord t: seconds */

/** @param {'M' | 'F'} sex @param {boolean} hs a high school record @param {number} D @param {number} m @param {number} s @param {string} who @param {number} year @returns {CourseRecord} */
const R = (sex, hs, D, m, s, who, year) => ({ sex, hs, D, t: m * 60 + s, who, year });

/** @type {Record<string, CourseRecord[]>} */
export const COURSE_RECORDS = {
  vcp: [R('M', true, 4023, 11, 55.4, 'Edward Cheserek', 2011), R('F', true, 4023, 13, 21.8, 'Katelyn Tuohy', 2017)],
  mtsac: [R('M', true, 4828, 14, 23, 'Austin Tamagno', 2014), R('F', true, 4828, 16, 0, 'Sarah Baxter', 2012)],
  crystal: [R('M', true, 4748, 14, 27.1, 'Trey Caldwell', 2024)],
  woodward: [R('M', true, 5000, 14, 16.9, 'Jackson Spencer', 2025), R('F', true, 5000, 16, 20, 'Summer Wilson', 2025)],
  detweiller: [R('M', true, 4828, 13, 49.86, 'Josh Methner', 2019), R('F', true, 4828, 15, 53.8, 'Judy Pendergast', 2015)],
  glendoveer: [R('M', true, 5000, 14, 32.3, 'Marcelo Mantecon', 2026), R('F', true, 5000, 16, 37.8, 'Katelyn Tuohy', 2018)],
  holmdel: [R('M', true, 5000, 14, 53, 'Edward Cheserek', 2011), R('F', true, 5000, 16, 21, 'Katelyn Tuohy', 2018)],
  balboa: [R('M', true, 5000, 14, 36, 'Reuben Reina', 1985), R('F', true, 5000, 16, 39, 'Melody Fairchild', 1990)],
  lavern: [R('M', true, 5000, 14, 21.8, 'Hunter Jones', 2022), R('F', true, 5000, 16, 18.47, 'Natasza Dudek', 2025),
    R('F', false, 6000, 18, 57.6, 'Hannah Gapes', 2026), R('M', false, 8000, 22, 51.3, 'Sam Chelanga', 2008), R('M', false, 10000, 28, 41.2, 'Sam Chelanga', 2009)],
  ganscreek: [R('F', false, 5000, 16, 54.4, 'Lauren Gregory', 2021), R('F', false, 6000, 18, 25.4, 'Doris Lemngole', 2025), R('M', false, 8000, 22, 3.1, 'Kelvin Cheruiyot', 2026),
    R('M', false, 10000, 28, 33.9, 'Habtom Samuel', 2025)],
  zimmer: [R('F', false, 6000, 18, 59.1, 'Pamela Kosgei', 2024), R('M', false, 8000, 23, 4, 'Parker Wolfe', 2024)],
  panorama: [R('F', false, 6000, 18, 55.2, 'Parker Valby', 2023), R('M', false, 8000, 22, 44.4, 'Rocky Hansen', 2025)],
};

/** the record in a race of this division over this distance: a high school one in a high school race, a grown runner's in the others
 * @param {string} course @param {DivKey} div @param {number} D @returns {CourseRecord | null} */
export function recordFor(course, div, D) {
  const F = div === 'hsG' || div.endsWith('W');
  return COURSE_RECORDS[course]?.find((r) => (r.sex === 'F') === F && r.hs === div.startsWith('hs') && Math.abs(r.D - D) < 12) ?? null;
}
/** @param {CourseRecord} r */
export const recordText = (r) => `${fmtTime(r.t)}, ${r.who}, ${r.year}`;
