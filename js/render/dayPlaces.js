// @ts-check
// Where the day's tents, buses and fans go at a venue with ground of its own drawn (data/paved.js): a tent that would stand
// on a road, a lot or the track is put up on the nearest free grass by the course, and a fan who would be on a marked
// running track stands a little farther out or along the rope. Nobody is left out for it. Worked out once.
import { onRoad, ownTrack, standsOn } from './xcTracks.js';
import { PAVED } from '../data/paved.js';
import { lidarOf } from './lidar.js';
import { onMapped } from './mapped.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chaseScenery.js').Thing} Thing */

/** what a tent isn't pitched on, of the photograph's kinds of ground */
const NOT = new Set(['asphalt', 'concrete', 'roof', 'water', 'track', 'tree']);

/** the day's things, those on the venue's roads, lots and track moved to grass
 * @param {View} v @param {Thing[]} things @param {(x: number, y: number, m: number) => boolean} built whether one of the
 *   venue's buildings is within m @returns {Thing[]} */
export function onGrass(v, things, built) {
  const id = v.sc.course.id;
  if (!PAVED[id] && !lidarOf(id)?.osm?.mapped) return things;
  const wide = (/** @type {Thing} */ t) => (t.kind === 'bus' ? 6 : 3), off = things.map((t) => standsOn(v, t.x, t.y, wide(t)) || (t.kind === 'tent' && onMapped(id, t.x, t.y, 2.5)));
  if (!off.includes(true)) return things;
  const clear = v.clearOf(), aerial = v.scn?.aerial, down = things.filter((_, i) => !off[i]);
  const tree = (/** @type {number} */ x, /** @type {number} */ y) => {
    for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) for (const t of v.aTrees?.get(v.aKey(x + a, y + b)) ?? []) if (Math.hypot(t.x - x, t.y - y) < 2.5) return true;
    return false;
  };
  // (roughly level: a tent put at the foot of a bank was under the land)
  const level = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w) => {
    if (!v.gnd) return true;
    const z = [0, -w, w].flatMap((a) => [0, -w, w].map((b) => v.landZ(x + a, y + b)));
    return Math.max(...z) - Math.min(...z) < 1.5;
  };
  const free = (/** @type {Thing} */ t, /** @type {number} */ x, /** @type {number} */ y) => {
    const w = wide(t);
    return clear(x, y, w + 1) && !standsOn(v, x, y, w) && !onMapped(id, x, y, 3) && !v.wetAt(x, y, w + 1) && !NOT.has(aerial?.kind(x, y) ?? 'dry') && !down.some((o) => Math.hypot(o.x - x, o.y - y) < (wide(o) + w) * 0.7)
      && !tree(x, y) && !built(x, y, w) && !v.builtAt?.(x, y) && level(x, y, w);
  };
  return things.map((t, i) => {
    if (!off[i]) return t;
    const to = nearest(v, t, free) ?? t;
    down.push(to);
    return to;
  });
}

/** the best place by the course that's free for a thing: on either side, up to 60 m out and 90 along. A tent is put up about as
 * near the runners as it would have been, so its row still shows from the course; a bus, the shortest way from where it was.
 * @param {View} v @param {Thing} t @param {(t: Thing, x: number, y: number) => boolean} free @returns {Thing | null} */
function nearest(v, t, free) {
  const { X, Y, TX, TY, hwL, lap } = v, was = Math.hypot(t.x - X[t.p], t.y - Y[t.p]) - hwL[t.p];
  /** @type {[number, number, number, number][]} */ const at = []; // (how much worse, meters along, out, side)
  for (let a = -90; a <= 90; a += 3) for (let o = 5; o <= 60; o += 2) for (const side of [t.side, -t.side]) {
    const p = (((t.p + a) % lap) + lap) % lap, d = side * (hwL[p] + o);
    at.push([t.kind === 'bus' ? Math.hypot(X[p] + TY[p] * d - t.x, Y[p] - TX[p] * d - t.y) : Math.abs(a) * 0.5 + Math.abs(o - was) + (side === t.side ? 0 : 6), a, o, side]);
  }
  at.sort((p, q) => p[0] - q[0]);
  for (const [, a, o, side] of at) {
    const p = (((t.p + a) % lap) + lap) % lap, d = hwL[p] + o, x = X[p] + TY[p] * side * d, y = Y[p] - TX[p] * side * d;
    if (v.terrL?.[p] !== 'track' && free(t, x, y)) return { ...t, p, x, y, tx: TX[p], ty: TY[p], side };
  }
  return null;
}

/** where a fan stands who'd be at s, off m past the course's edge: there, or moved off a marked track, a road beside the course or a bush, or out behind a rope that swings out there (none in water: fanOK)
 * @param {View} v @param {number} s @param {number} side @param {number} off @returns {[number, number] | null} its s and
 *   how far out; null, no room for one */
export function fanPlace(v, s, side, off) {
  const bad = (/** @type {number} */ t, /** @type {number} */ o) => {
    const [x, y] = v.side(v.at(t), side * (v.hw(t) + o));
    return ownTrack(v, x, y) || onRoad(v, x, y) || !!v.ropes?.within(x, y) || (v.scrubAt?.(x, y) ?? 0) > 0.5; // (nor in a bush)
  };
  if (!v.fanOK(s, side, off)) return null;
  if (!bad(s, off)) return [s, off];
  for (const near of [[0, 1, -1, 2, -2, 4, -4, 7, -7], [12, -12, 18, -18, 26, -26]]) for (let o = 0; o <= 14; o += 0.5) for (const a of near) {
    if (s + a > 0 && !bad(s + a, off + o) && v.fanOK(s + a, side, off + o)) return [s + a, off + o];
  }
  const [x, y] = v.side(v.at(s), side * (v.hw(s) + off));
  return ownTrack(v, x, y) ? null : [s, off]; // (road or scrub all about: at its edge, as anyone would)
}
