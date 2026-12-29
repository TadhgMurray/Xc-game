// What is inside each outdoor track, from satellite pictures of it: a football field with its ends painted, a soccer field, or grass; what the ends of the
// oval are laid with; and which way the jumps are run. A venue not here has grass and its jumps beside the straights.

/**
 * pitch: what is marked on the grass. half: half its length and width, m. turf: its color. ends: a football field's end zones; words: what is painted
 * in them, in ink; mid: the letter in its middle. round: what is laid around it, to the curb. jumps: along the sides, or across the ends.
 * @typedef {{ pitch: 'football' | 'soccer' | 'plain', half: [number, number], turf?: string, ends?: string, words?: [string, string], ink?: string, mid?: string, round?: string, jumps: 'sides' | 'ends' }} InField
 */
/** @type {Record<string, InField>} */
const FIELDS = {
  drake: { pitch: 'football', half: [54.9, 24.4], turf: '#2f6b38', ends: '#24458c', words: ['BULLDOGS', 'DRAKE'], ink: '#eef1f4', round: '#9aa1a5', jumps: 'sides' },
  franklinfield: { pitch: 'football', half: [54.9, 24.4], turf: '#41703a', ends: '#26315e', words: ['PENN', 'PENN'], ink: '#c9433c', mid: 'P', round: '#2f3a66', jumps: 'sides' },
  arcadia: { pitch: 'football', half: [54.9, 24.4], turf: '#3a6243', ink: '#eef1f4', mid: 'A', jumps: 'sides' },
  hilmer: { pitch: 'plain', half: [51, 28.4], jumps: 'sides' },
  myers: { pitch: 'soccer', half: [52, 32.5], turf: '#46693f', jumps: 'ends' },
  louis2: { pitch: 'soccer', half: [52, 32.5], turf: '#2f7d3c', round: '#979ea2', jumps: 'ends' },
  letzigrund: { pitch: 'soccer', half: [52, 32.5], turf: '#418c3a', jumps: 'ends' },
  bislett: { pitch: 'plain', half: [51, 32.5], jumps: 'ends' },
  icahn: { pitch: 'plain', half: [50, 32.5], round: '#a4abae', jumps: 'ends' },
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
      { turn: false, c: Rk - Math.min(4.6, j), a: [-28, 28], sand: [[28, 37], [-28, -37]], beds: [], boards: [26, 17, -26, -17] },
      { turn: false, c: -(Rk - Math.min(4.4, j)), a: [-27, 27], sand: [], beds: [[27, 1], [-27, -1]], boards: [] },
    ];
  }
  const e = F.half[0] + 2.6;
  return [
    { turn: true, c: -e, a: [-21, 21], sand: [[21, 30], [-21, -30]], beds: [], boards: [19, 10, -19, -10] }, // (across the end by turn one)
    { turn: true, c: -(e + 5.6), a: [-19, 19], sand: [], beds: [[19, 1], [-19, -1]], boards: [] },
  ];
}
