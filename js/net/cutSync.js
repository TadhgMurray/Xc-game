// What a host tells of a guillotine race's cuts, for a device that can't run the race itself (it joined late, or lost its place:
// see multiNet.js). In lockstep nothing here is used: every device makes the same cuts from the same race.

/** @typedef {import('../sim/guillotine.js').CutRace} CutRace */
/** @typedef {import('../sim/guillotine.js').Cut} Cut */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {{ t: number, place: number, k: number }} Gone when (s), the place, and at which cut */
/** @typedef {{ outs: Map<number, Gone>, last: Map<number, { idx: number, t: number }> }} Told outs by runner, the last to go on by cut */

/** how long (s) after a cut each message still names those out at it; the full list goes now and then */
const RECENT = 4;

/** Who is out and who was the last to go on, four numbers each: the runner, when (ms), the place (0: the last to go on) and the cut.
 * @param {CutRace} race @param {boolean} [all] everyone out, not only those out just now @returns {number[]} */
export function cutsOf(race, all = true) {
  /** @type {number[]} */
  const a = [];
  for (const c of race.cuts) if (c.last) a.push(c.last.idx, Math.round(c.lastT * 1000), 0, c.k);
  for (const r of race.outs) if (r.out && (all || r.out.t > race.t - RECENT)) a.push(r.idx, Math.round(r.out.t * 1000), r.place, r.out.cut.k);
  return a;
}
/** the same, checked on arrival: only runners there are, sane times and places @param {unknown} a @param {number} n runners @returns {number[]} */
export function cleanCuts(a, n) {
  /** @type {number[]} */
  const out = [];
  if (!Array.isArray(a) || a.length % 4 || a.length > (n + 32) * 4 || !a.every((x) => Number.isInteger(x))) return out;
  for (let i = 0; i < a.length; i += 4) {
    const [idx, t, place, k] = /** @type {number[]} */ (a.slice(i, i + 4));
    if (idx >= 0 && idx < n && t > 0 && t < 1e8 && place >= 0 && place <= n && k >= 1 && k <= 32) out.push(idx, t, place, k);
  }
  return out;
}

/** @returns {Told} */
export const nothingTold = () => ({ outs: new Map(), last: new Map() });
/** @param {Told} told @param {number[]} a from cutsOf */
export function hear(told, a) {
  for (let i = 0; i < a.length; i += 4) {
    const [idx, ms, place, k] = a.slice(i, i + 4), t = ms / 1000;
    if (place) told.outs.set(idx, { t, place, k }); else told.last.set(k, { idx, t });
  }
}

/** A runner this device had out that the host has still in it (the two had drifted apart): back in. @param {CutRace} race @param {Told} told
 * @param {(r: Runner) => boolean} isDone what the host says of a runner, @param {number} t and when */
export function putBack(race, told, isDone, t) {
  const back = race.outs.filter((r) => r.out && r.out.t < t && !told.outs.has(r.idx) && !isDone(r));
  if (!back.length) return;
  for (const r of back) { r.done = false; r.out = undefined; r.place = 0; }
  race.outs = race.outs.filter((r) => r.out);
  recount(race);
}

/** the same time, as near as it's told (ms) @param {number} a @param {number} b */
const same = (a, b) => Math.abs(a - b) < 0.0021;
/** Everything told, as it stands at the race's own time. @param {CutRace} race @param {Told} told */
export function takeCuts(race, told) {
  const C = race.cuts;
  let fresh = false;
  for (const [k, L] of told.last) {
    const c = C[k - 1];
    if (!c || race.t < L.t || (c.last?.idx === L.idx && same(c.lastT, L.t))) continue;
    c.last = race.runners[L.idx]; c.lastT = L.t; fresh = true;
  }
  for (const r of race.runners) {
    const o = told.outs.get(r.idx), c = o && C[o.k - 1];
    if (o && c) {
      const gap = Math.max(0, o.t - c.lastT);
      if (race.t < o.t || (r.out?.cut === c && r.place === o.place && same(r.out.t, o.t) && same(r.out.gap, gap))) continue;
      if (!r.out) race.outs.push(r);
      r.done = true; r.time = null; r.place = o.place; r.out = { cut: c, t: o.t, gap };
      fresh = true;
    } else if (!r.out) {
      const at = race.at[r.idx];
      let i = r.done ? C.length : at;
      while (i < C.length && r.s >= C[i].s) i++;
      if (i !== at) { race.at[r.idx] = i; fresh = true; }
    }
  }
  if (fresh) recount(race);
}
/** how many are over each cut, from where everyone is @param {CutRace} race */
function recount(race) {
  for (const r of race.outs) if (r.out) race.at[r.idx] = r.out.cut.k - 1;
  race.outs.sort((a, b) => (a.out?.t ?? 0) - (b.out?.t ?? 0) || a.place - b.place);
  for (const c of race.cuts) {
    c.over = 0;
    for (const r of race.runners) if (race.at[r.idx] >= c.k || r.out?.cut === c) c.over++;
  }
}
