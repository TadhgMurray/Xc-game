// What a course has in store, in words, each with where it starts: its climbs, its long downhills and its sharp turns. For looking it over
// before a race (ui/coursePreview.js).

import { climbsOf } from './climbs.js';

/** @typedef {import('./track.js').Track} Track */
/** @typedef {{ s: number, to: number, t: string, k: 'up' | 'down' | 'turn' }} Note from s to to (race m) */

/** a downhill from this grade, as long and as deep as this */ const DOWN = -0.025, LONG = 100, DEEP = 5, JOIN = 25;
/** a turn worth a word: this far around (radians) within NEAR m, and a hairpin within twice that */ const NEAR = 30, SHARP = 1.05, HAIRPIN = 2.35;

/** @param {number} x */
const tens = (x) => Math.max(10, Math.round(x / 10) * 10);
/** @param {Track} tr @returns {Note[]} in the order they come */
export function courseNotes(tr) {
  /** @type {Note[]} */
  const out = climbsOf(tr).map((c) => ({ s: c.foot, to: c.crest, k: 'up', t: `Climb: ${Math.round(c.rise)} m up over ${tens(c.len)} m, ${Math.round(c.grade * 100)}%` }));
  let a = -1, last = -1;
  for (let i = 0; i <= tr.D; i++) {
    const on = i < tr.D && tr.grade[i] < DOWN;
    if (on) { if (a < 0) a = i; last = i; } else if (a >= 0 && (i - last > JOIN || i >= tr.D)) {
      const drop = tr.elevAt(a) - tr.elevAt(last), len = last - a;
      if (len >= LONG && drop >= DEEP) out.push({ s: a, to: last, k: 'down', t: `Downhill: ${Math.round(drop)} m down over ${tens(len)} m, ${Math.round((drop / len) * 100)}%` });
      a = -1;
    }
  }
  // how far around it goes in the NEAR m from i, and the sharpest place of each stretch where that is a sharp turn
  const N = Math.floor(tr.D), W = new Float64Array(N + 1);
  let sum = 0;
  for (let i = N; i >= 0; i--) { sum += tr.curv[i] ?? 0; if (i + NEAR <= N) sum -= tr.curv[i + NEAR]; W[i] = sum; }
  for (let i = 0; i <= N; i++) {
    if (Math.abs(W[i]) < SHARP) continue;
    let best = i, j = i;
    for (; j <= N && Math.abs(W[j]) >= SHARP && Math.sign(W[j]) === Math.sign(W[i]); j++) if (Math.abs(W[j]) > Math.abs(W[best])) best = j;
    let all = 0;
    for (let k = Math.max(0, best - NEAR / 2); k < Math.min(N, best + NEAR * 1.5); k++) all += tr.curv[k];
    out.push({ s: best, to: Math.min(N, best + NEAR), k: 'turn', t: `${Math.abs(all) >= HAIRPIN ? 'Hairpin' : 'Sharp turn'} ${W[i] > 0 ? 'left' : 'right'}` });
    i = j;
  }
  return out.sort((p, q) => p.s - q.s);
}
