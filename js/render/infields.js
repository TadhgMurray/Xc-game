// What is inside each outdoor track, from satellite pictures of it: a football field with its ends painted, a soccer field, or grass; what the ends of the
// oval are laid with; and which way the jumps are run. A venue not here has grass and its jumps beside the straights.

import { clamp } from '../util.js';

/**
 * pitch: what is marked on the grass. half: half its length and width, m. turf: its color. ends: a football field's end zones; words: what is painted
 * in them, in ink; mid: the letter in its middle. round: what is laid around it, to the curb. jumps: along the sides, or across the ends.
 * @typedef {{ pitch: 'football' | 'soccer' | 'plain', half: [number, number], turf?: string, ends?: string, words?: [string, string], ink?: string, mid?: string, round?: string, jumps: 'sides' | 'ends' }} InField
 */
// (A soccer field is a little smaller than the real one, or its corners would lie under the lanes.)
/** @type {Record<string, InField>} */
const FIELDS = {
  drake: { pitch: 'football', half: [54.9, 24.4], turf: '#2f6b38', ends: '#24458c', words: ['BULLDOGS', 'DRAKE'], ink: '#eef1f4', round: '#9aa1a5', jumps: 'sides' },
  franklinfield: { pitch: 'football', half: [54.9, 24.4], turf: '#41703a', ends: '#26315e', words: ['PENN', 'PENN'], ink: '#c9433c', mid: 'P', round: '#2f3a66', jumps: 'sides' },
  arcadia: { pitch: 'football', half: [54.9, 24.4], turf: '#3a6243', ink: '#eef1f4', mid: 'A', jumps: 'sides' },
  hilmer: { pitch: 'plain', half: [51, 28.4], jumps: 'sides' },
  myers: { pitch: 'soccer', half: [47.5, 29], turf: '#46693f', jumps: 'ends' },
  louis2: { pitch: 'soccer', half: [47.5, 29], turf: '#2f7d3c', round: '#979ea2', jumps: 'ends' },
  letzigrund: { pitch: 'soccer', half: [47.5, 29], turf: '#418c3a', jumps: 'ends' },
  bislett: { pitch: 'plain', half: [47.5, 29], jumps: 'ends' },
  icahn: { pitch: 'plain', half: [47.5, 29], round: '#a4abae', jumps: 'ends' },
};
/** @param {{ id?: string, local?: boolean }} course @returns {InField | null} */
export const inField = (course) => (!course.local && FIELDS[course.id ?? '']) || null;

/**
 * A run-up: turn: across the oval, not along it. c: how far to the side its middle is. a: from and to. sand: its pits. beds: where a pad begins and which way they jump.
 * @typedef {{ turn: boolean, c: number, a: [number, number], sand: [number, number][], beds: [number, number][], boards: number[] }} Run
 */
/** The jumps of a track with its own layout. @param {InField} F  @param {number} Rk the curb's radius @returns {Run[]} */
export function runsOf(F, Rk) {
  if (F.jumps === 'sides') {
    const j = (Rk - F.half[1]) / 2;
    return [
      { turn: false, c: Rk - clamp(j, 3.6, 4.6), a: [-28, 28], sand: [[28, 37], [-28, -37]], beds: [], boards: [26, 17, -26, -17] },
      { turn: false, c: -(Rk - 5.1), a: [-23, 23], sand: [], beds: [[23, 1], [-23, -1]], boards: [] },
    ];
  }
  const e = F.half[0] + 2.6; // (the bends begin well before the straights' ends: a meter and more is left to the curb all around)
  return [
    { turn: true, c: -e, a: [-18, 18], sand: [[18, 26.4], [-18, -26.4]], beds: [], boards: [16, 7, -16, -7] }, // (across the end by turn one)
    { turn: true, c: -(e + 5.6), a: [-16, 16], sand: [], beds: [[16, 1], [-16, -1]], boards: [] },
  ];
}
