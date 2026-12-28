// Where a course runs along a real road, a drive or a lot, by the map (OpenStreetMap) and the aerial photograph both, on stretches whose footing is another:
// drawn as what is there, not as dirt or grass laid over it with the asphalt showing past its sides. The traced lap's meters [from, to, drawn as].
/** @type {Record<string, [number, number, 'paved' | 'gravel'][]>} */
export const ALONG_ROADS = {
  ashcreek: [[2492, 2539, 'gravel'], [5972, 6018, 'gravel'], [7779, 7825, 'gravel']],
  belmont: [[693, 718, 'paved'], [4179, 4205, 'paved'], [5296, 5312, 'paved']],
  bydgoszcz: [[1695, 1715, 'gravel']],
  capdecouverte: [[2264, 2460, 'paved']],
  franklin: [[602, 703, 'paved'], [1972, 2165, 'paved']],
  fredonia: [[1140, 1156, 'paved'], [3134, 3150, 'paved'], [5129, 5145, 'paved'], [7123, 7139, 'paved']],
  harkness: [[1599, 1634, 'gravel'], [3453, 3489, 'gravel'], [5956, 5991, 'gravel']],
  haywardhs: [[1829, 1856, 'paved'], [3038, 3053, 'paved'], [3066, 3093, 'paved']],
  italica: [[1143, 1177, 'paved']],
  laeken: [[1430, 1450, 'paved']],
  lockhaven: [[2624, 2638, 'paved'], [6597, 6611, 'paved'], [8526, 8540, 'paved']],
  mis: [[1228, 1289, 'paved'], [4383, 4458, 'paved']],
  obetz: [[585, 655, 'paved'], [3230, 3290, 'paved'], [3332, 3343, 'paved']],
  osage: [[2971, 2989, 'paved'], [5279, 5297, 'paved'], [7587, 7605, 'paved']],
  saxton: [[491, 510, 'paved']],
  slcrac: [[2010, 2044, 'paved'], [4533, 4567, 'paved'], [7056, 7090, 'paved'], [9579, 9613, 'paved'], [11673, 11686, 'paved']],
  sunkenmeadow: [[881, 1151, 'paved'], [5316, 5336, 'paved']],
};
