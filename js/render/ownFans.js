// The fans a maker put by their own course (ownProps.js fansOf), as each view has its crowd: by the race meter they stand across from and how far off it.

import { LAND } from '../game/ownCourse.js';
import { fansOf } from './ownProps.js';

/** @typedef {{ s: number, side: number, off: number, m: number, once: boolean }} Stander once: not the same place come by again with another stretch between; off: from the edge */
/** @type {WeakMap<object, { P: unknown, D: number, by: Map<number, Stander[]> }>} */ const KEPT = new WeakMap();
/** none further off than this (m) */ const FAR = 70;
/** by race meter @param {import('./chase.js').ChaseView} v @returns {Map<number, Stander[]> | null} */
export function ownFans(v) {
  const tr = v.sc.track, doc = v.sc.course.own, P = v.placed;
  if (!doc?.props.length || !P) return null;
  let K = KEPT.get(v);
  if (K && K.P === P && K.D === tr.D) return K.by;
  /** @type {Map<number, Stander[]>} */ const by = new Map(), D = Math.floor(tr.D), way = Array.from({ length: D + 1 }, (_, m) => v.at(m));
  for (const f of fansOf(doc)) {
    const x = ((f.x * 100) / LAND) * P.k + P.ox, y = P.oy - ((f.y * 100) / LAND) * P.k, off = way.map((a) => (a.x - x) ** 2 + (a.y - y) ** 2);
    const near = off.map((_, m) => m).filter((m) => off[m] < FAR * FAR && off[m] <= (off[m - 1] ?? Infinity) && off[m] < (off[m + 1] ?? Infinity)).sort((a, b) => off[a] - off[b]);
    near.forEach((m) => {
      const a = way[m], o = (x - a.x) * a.ty - (y - a.y) * a.tx, w = v.hw(m), L = by.get(m) ?? [];
      L.push({ s: m, side: o < 0 ? -1 : 1, off: Math.max(0.7, Math.abs(o) - w), m: f.m, once: m === near[0] || Math.abs(tr.ownPos(m) - tr.ownPos(near[0])) < 3 });
      by.set(m, L);
    });
  }
  KEPT.set(v, (K = { P, D: tr.D, by }));
  return by;
}
