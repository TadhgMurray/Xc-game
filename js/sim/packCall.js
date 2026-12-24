// Calling your teammates in a cross country race, twice at most: come up to me, or go now. The computer's runners on
// your team near enough to hear it answer if they have the reserve, and spend it: it isn't free speed, but for the small
// lift a voice they know gives (as the coach's does). On average it moves the team's score by a point or less. Nothing here
// uses the race's dice, and a race with no call made is the same to the last hundredth. Not on auto pace, on the
// track, in relays or online.

/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {'up' | 'go'} CallKind */
/** @typedef {{ kind: CallKind, t: number, until: number, n: number, from: number, to: number | null }} PackCall n: how many
 *   answered; from, to: the team's points when it was made and once it was over */

export const CALLS = 2;
/** how long a call lasts, seconds, and until another can be made */
export const LASTS = 75;
/** who hears it: this far behind you for "come up", this far either way for "go", m */
export const UP_FROM = 120, GO_FROM = 120;
/** the reserve it takes to answer, as a share of a full one (they're through most of it by halfway) */
export const NEEDS = 0.15;
/** how much harder they run, and what the call lifts them by, a share of their critical speed */
export const HARDER = 1.03, LIFT = 0.01;

/** @type {WeakMap<Race, Map<string, Runner[]>>} */
const mates = new WeakMap();
/** your team's computer runners @param {Race} race @param {Runner} r */
function matesOf(race, r) {
  let m = mates.get(race);
  if (!m) mates.set(race, (m = new Map()));
  let l = m.get(r.teamId);
  if (!l) m.set(r.teamId, (l = race.runners.filter((q) => q.teamId === r.teamId && !q.isPlayer)));
  return l;
}
/** the team's points as they run now @param {Race} race @param {string} id */
const points = (race, id) => race.teamScores(true).find((t) => t.teamId === id)?.score ?? 0;

/** Whether a race has calls in it at all. @param {Race} race @param {Runner} r */
export const hasCalls = (race, r) => !race.online && !race.relay && !race.course.track && r.teamId !== 'open'
  && matesOf(race, r).length >= race.scoring.scorers - 1;
/**
 * Who would answer now: none, and it can't be called. @param {Race} race @param {Runner} r @param {CallKind} kind
 * @returns {Runner[]}
 */
export function answers(race, r, kind) {
  const last = r.calls?.at(-1), left = race.D - r.s;
  if (!hasCalls(race, r) || r.done || r.fall || r.bonk || r.ctrl?.auto || r.s < 500 || left < 500) return [];
  if (last && (race.t < last.until || (r.calls?.length ?? 0) >= CALLS)) return [];
  return matesOf(race, r).filter((q) => {
    const d = r.s - q.s;
    return !q.done && !q.fall && !q.bonk && q.w > NEEDS * q.ph.dprime && !(q.order && race.t < q.order.until)
      && (kind === 'up' ? d > 3 && d < UP_FROM : Math.abs(d) < GO_FROM);
  });
}
/** Make the call. @param {Race} race @param {Runner} r @param {CallKind} kind @returns {boolean} whether it was heard */
export function callPack(race, r, kind) {
  const who = answers(race, r, kind);
  if (!who.length) return false;
  for (const q of who) {
    q.order = { type: 'push', until: race.t + LASTS, k: HARDER };
    q.lift = { k: LIFT, until: race.t + LASTS };
    if (kind === 'up') q.packLeader = r.ath.id; // (and with you once they're there)
  }
  (r.calls ??= []).push({ kind, t: race.t, until: race.t + LASTS, n: who.length, from: points(race, r.teamId), to: null });
  return true;
}
/** The team's points once a call is over, worked out the first time it's asked for. @param {Race} race @param {Runner} r @param {PackCall} c */
export function callTo(race, r, c) {
  if (c.to == null && race.t >= c.until) c.to = points(race, r.teamId);
  return c.to;
}
/** For the results. @param {Runner} r @returns {{ t: string, k: string } | null} */
export function callLine(r) {
  if (!r.calls?.length) return null;
  const each = r.calls.map((c) => `${c.kind === 'up' ? 'come up' : 'go'}, ${c.n} answered${c.to == null ? '' : `, ${c.from} points to ${c.to}`}`);
  return { t: `You called your team ${r.calls.length === 1 ? 'once' : 'twice'}: ${each.join('; ')}.`, k: '' };
}
