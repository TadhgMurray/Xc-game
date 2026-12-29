// What a coach knows of how good an athlete is: stars, never the number. The stars come from an estimate, off by an amount that is each
// athlete's own (so it doesn't jump about from week to week) and gets smaller with every race, workout and week they're seen in. Two of
// them can look the same and not be. The races themselves go by the real numbers.

import { clamp, hashStr, RNG } from '../util.js';
import { ovr } from '../sim/athlete.js';
import { pickName } from '../sim/naming.js';

/**
 * @typedef {{ id: string, first: string, last: string, a: import('../sim/types.js').Ratings, pot: number, th?: unknown[], nr?: number, wks?: number, prs?: object, visited?: boolean, calls?: number, tried?: number }} Seen
 *   what of an athlete this reads: a distance coach's (manager.js Member) or another's (tfCoach.js Kid). nr: the races they have run here; tried: time trials
 * @typedef {{ tier: string, seed: number, team: { id: string }, staff?: Partial<Record<string, { name: string, lvl: number } | null>> }} Of
 * @typedef {{ eye?: number }} How eye: how good the assistant's eye is, 1 to 5
 * @typedef {{ now: number, pot: number, sure: 0 | 1 | 2 }} Stars now, pot: 0.5 to 5 by halves; sure: a guess, fair, sure
 */

/** An assistant with an ordinary eye. */
const EYE = 2;
/** @type {((d: any, a: any) => { lvl: number, name?: string } | null) | null} */
let staffEye = null;
/** Where an assistant's strength comes from, for a job that has staff of its own: the level (1 to 5) sharpens the stars. @param {(d: any, a: any) => { lvl: number, name?: string } | null} f */
export const setEye = (f) => { staffEye = f; };
/** @param {Of} d @param {any} a @returns {number} */
export function eyeOf(d, a) { return clamp(staffEye?.(d, a)?.lvl ?? d.staff?.[a?.g ?? 'dist']?.lvl ?? EYE, 1, 5); }
/** The assistant who watches with you: a last name. @param {Of} d @param {any} [a] */
export function assistant(d, a) {
  const own = staffEye?.(d, a)?.name ?? d.staff?.[a?.g ?? 'dist']?.name;
  if (own) return own.split(' ').at(-1) ?? own;
  if (/** @type {any} */ (d).lineup) return ''; // (a distance coach hires one, or has none: staff.js)
  return pickName(new RNG(hashStr(`${d.seed}:${d.team.id}:assistant`)), { sex: 'M', tier: 'college' }).last;
}

/** How often an athlete has been watched, in races: a week of training is worth a tenth of one. @param {Seen} a */
export function watched(a) {
  const races = a.nr ?? a.th?.length ?? (a.prs ? Object.keys(a.prs).length : 0);
  return races + (a.wks ?? 0) * 0.1 + (a.visited ? 2 : 0) + (a.calls ?? 0) * 0.5 + (a.tried ?? 0) * 1.5 + (/** @type {any} */ (a).sct ?? 0) * 4;
}
/** How far off a guess usually is, in rating points. @param {Seen} a @param {number} eye */
const off = (a, eye) => (6.6 / Math.sqrt(1 + watched(a) * 0.8) + 0.5) * (1.16 - 0.08 * eye);
/** An athlete's own error: about -2.4 to 2.4, mostly near 0. @param {string} key */
function err(key) {
  const u = (/** @type {number} */ k) => (hashStr(`${key}:seen:${k}`) % 10007) / 10007;
  return (u(0) + u(1) + u(2) - 1.5) * 1.75;
}
/** A number as the coach would put it. @param {Of} d @param {Seen} a @param {number} real @param {string} [what] each thing about them is misjudged on its own @param {How} [o] */
export const guess = (d, a, real, what = 'ovr', { eye = eyeOf(d, a) } = {}) => real + err(`${a.id}:${what}`) * off(a, eye);
/** How good they look, for putting them in order. @param {Of} d @param {Seen} a @param {How} [o] */
export const looks = (d, a, o) => guess(d, a, ovr(a.a), 'ovr', o);
/** Best looking first. @template {Seen} T @param {Of} d @param {T[]} L @returns {T[]} */
export function inOrder(d, L) { const v = new Map(L.map((a) => [a, looks(d, a)])); return [...L].sort((x, y) => Number(v.get(y)) - Number(v.get(x))); }

/** What half a star and five stars are, by level. @type {Record<string, [number, number]>} */
const SCALE = { hs: [26, 70], college: [44, 84], pro: [68, 95] };
/** @param {string} tier @param {number} v */
export function toStars(tier, v) { const [lo, hi] = SCALE[tier] ?? SCALE.college; return clamp(Math.round((0.5 + (4.5 * (v - lo)) / (hi - lo)) * 2) / 2, 0.5, 5); }
/** Two an average guess is this close to can't be told apart. @param {Seen} a @param {number} [eye] @returns {0 | 1 | 2} */
export function sureOf(a, eye = EYE) { const x = off(a, eye); return x > 4.2 ? 0 : x > 2.6 ? 1 : 2; }
/** A recruit nobody from the program has watched: what they could be isn't known (scout.js). @param {any} a */
const unseen = (a) => a.interest !== undefined && !a.sct && !a.tr && (!a.talks || !!a.talks.senior);
/** @param {Of} d @param {Seen} a @param {{ real?: number, what?: string } & How} [o] real: another number than how good a runner they are @returns {Stars} */
export function starsOf(d, a, { real, what = 'ovr', eye = eyeOf(d, a) } = {}) {
  const now = toStars(d.tier, guess(d, a, real ?? ovr(a.a), what, { eye }));
  if (unseen(a)) return { now, pot: now, sure: 0 };
  return { now, pot: Math.max(now, toStars(d.tier, guess(d, a, Math.max(/** @type {any} */ (a).sctTop ?? a.pot, real ?? 0), 'pot', { eye }))), sure: sureOf(a, eye) };
}
export const SURE = /** @type {const} */ (['a guess so far', 'a fair idea', 'sure of it']);
