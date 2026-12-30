// What each track's stands are built of, from photographs of it: concrete, brick or steel, the roof over them and what holds it up. What isn't in a photograph
// here is left as any stand is (PLAIN).
import { clamp } from '../util.js';
import { lapOf } from '../data/oval.js';

/** @typedef {import('./sceneryShared.js').Stand} Stand */
/** @typedef {import('./sceneryShared.js').SceneCourse} SceneCourse */
/**
 * wall: the ends and what the seats stand on. post: columns. roof: over it, under: its underside, edge: along its front, rib: the beams under it, every 5 m.
 * back: behind the last row. foot: how high the first row is, m, on columns if over 2. walk: how much wider the floor between the track and what is around it is along the straights, m, where athletes warm up; the stand there is as much higher as
 * they need to be seen over; floor: that floor's color, with a belt between it and the track, and a tube rail right on the outside of the bends. front: what is along the track: 'rail', a metal rail with glass, or the color of the cloth or wall there; without it, boards.
 * @typedef {{ wall: string, post: string, roof: string, under: string, edge: string, rib: string, back: string, foot?: number, front?: string, walk?: number, floor?: string }} VenueLook
 */
/** @type {VenueLook} */
const PLAIN = { wall: '#a9a8a3', post: '#8b9096', roof: '#7d848b', under: '#5d646c', edge: '#e9ecef', rib: '#7a828b', back: '#4a515a' };
/** @type {Record<string, Partial<VenueLook>>} */
const LOOKS = {
  drake: { wall: '#b3b1aa', front: '#2a4f9a' },
  arcadia: { front: '#3b3e44' }, // dark screens on the fence
  hayward: { front: '#24483a', wall: '#a7a9a4', roof: '#d5dde0', under: '#c3ccd0', edge: '#eef1f2', rib: '#9a6233', back: '#b4c2c9', post: '#8a5a32' }, // timber ribs, a clear roof
  hilmer: { wall: '#b5b0a5', front: '#b9b4a8' },
  franklinfield: { wall: '#93513f', post: '#7d4336', back: '#93513f', front: '#8a4b3b' }, // brick arcades
  myers: { wall: '#bdb7aa', front: '#b8b2a5' },
  stanford: { wall: '#cbb48c', post: '#b49d77', front: '#3d5245' }, // sandstone
  icahn: { roof: '#e6e8e8', under: '#23523d', edge: '#3d9268', rib: '#2c6a4b', back: '#39424b', front: 'rail' }, // a canopy green underneath
  bislett: { roof: '#4a4d50', under: '#3b3d40', edge: '#777b7e', rib: '#56595d', back: '#4b3b38' },
  louis2: { wall: '#dcb795', post: '#cfa784', roof: '#c9795a', under: '#c99b78', edge: '#e3b48f', rib: '#b98662', back: '#dcb795' }, // terra cotta
  letzigrund: { wall: '#8a5a45', post: '#6b4030', roof: '#5b3527', under: '#7a452e', edge: '#94583c', rib: '#66392a', back: '#5b3a2e' }, // rusted steel and timber
  armory: { wall: '#d6cfbf', post: '#b8412c', back: '#2b57a0', foot: 3.6, front: '#1f4fae' }, // a balcony on red columns
  bu: { wall: '#dfe1e2', post: '#9aa0a5', front: 'rail', walk: 4.5, floor: '#3f7a56' },
  tyson: { wall: '#d3cdbf', post: '#b9b3a6', front: 'rail' },
  tracknb: { wall: '#b9bcbd', post: '#b3272d', front: 'rail' },
};
/** @param {{ id?: string, local?: boolean }} course @returns {VenueLook} */
export const venueLook = (course) => (course.local ? PLAIN : (DONE[course.id ?? ''] ??= { ...PLAIN, ...LOOKS[course.id ?? ''] }));
/** @type {Record<string, VenueLook>} */ const DONE = {};
/** how far before and after a join one stand goes over into the next, m */ const JOIN = 18;
/**
 * How deep and how high a stand is at lap position p: where two meet, each comes up or down to the other. @param {SceneCourse} course @param {Stand} st @param {number} p
 * @returns {[number, number]}
 */
export function standSize(course, st, p) {
  const all = course.stands ?? [], L = lapOf(course), gap = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs((((a - b) % L) + L * 1.5) % L - L / 2);
  let [dep, ht] = [st[2], st[3]];
  if (st[4] === 'berm') return [dep, ht];
  for (const o of all) {
    if (o === st || o[4] === 'berm') continue;
    for (const [mine, its] of [[st[0], o[1]], [st[1], o[0]]]) {
      if (gap(mine, its) > 0.5) continue;
      const t = clamp(gap(p, mine) / JOIN, 0, 1), k = 0.5 * (1 - t * t * (3 - 2 * t));
      dep += (o[2] - st[2]) * k; ht += (o[3] - st[3]) * k;
    }
  }
  return [dep, ht];
}
