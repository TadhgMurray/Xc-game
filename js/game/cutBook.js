// Your guillotine races, kept apart from every other record: how many, how many won, the best place, and the most cuts
// lived through, for each set of rules. A race here touches no course record, best, rating or ghost.

import { store, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { nth, whereCut } from '../sim/guillotine.js';

/** @typedef {import('../sim/race.js').Race} Race */
/** @typedef {{ n: number, wins: number, best: number, of: number, cuts: number, all: number }} Tally races, wins, the best place and the field it was in, the most cuts lived through and how many there were */

const KEY = 'harrier.cuts';
/** @param {any} t @returns {t is Tally} */
const good = (t) => !!t && ['n', 'wins', 'best', 'of', 'cuts', 'all'].every((k) => Number.isFinite(t[k]));
/** @returns {Partial<Record<string, Tally>>} */
export function cutBook() {
  const s = /** @type {any} */ (store.get(KEY)), out = /** @type {Record<string, Tally>} */ ({});
  for (const k of ['gentle', 'standard', 'brutal']) if (good(s?.[k])) out[k] = s[k];
  return out;
}
/** how many cuts a runner came through @param {Race} race @param {import('../sim/types.js').Runner} r */
export const cutsLived = (race, r) => (r.out ? r.out.cut.k - 1 : race.cuts?.length ?? 0);

/** your runner: nobody in an online race you only watched (race.player is then the first of those who ran it) @param {Race} race */
export const yours = (race) => (race.online && !race.localId ? null : race.player);

/** @type {WeakMap<Race, { t: string, k: '' | 'good' }[]>} a race counts once, however often its results are shown */
const seen = new WeakMap();
/** Keep a race of yours, and say what it did for your list. @param {Race} race @returns {{ t: string, k: '' | 'good' }[]} */
export function keepCuts(race) {
  const was = seen.get(race), P = yours(race), rule = race.cfg.cuts;
  if (was) return was;
  if (!P || !rule || !race.cuts || !P.place) return [];
  const book = cutBook(), b = book[rule], lived = cutsLived(race, P), all = race.cuts.length, of = race.runners.length;
  /** @type {{ t: string, k: '' | 'good' }[]} */
  const out = [];
  if (P.place === 1) out.push({ t: b?.wins ? `Guillotine wins under these rules: ${b.wins + 1}.` : 'Your first guillotine win under these rules.', k: 'good' });
  else if (!b || P.place < b.best) out.push({ t: b ? `Your best guillotine place under these rules: ${ordinal(P.place)}. It was ${ordinal(b.best)}.` : `Your first guillotine race under these rules: ${ordinal(P.place)}.`, k: b ? 'good' : '' });
  if (b && lived > b.cuts) out.push({ t: `The most cuts you have come through: ${lived} of ${all}.`, k: 'good' });
  const best = !b || P.place < b.best;
  book[rule] = { n: (b?.n ?? 0) + 1, wins: (b?.wins ?? 0) + Number(P.place === 1), best: best ? P.place : b.best, of: best ? of : b.of,
    cuts: Math.max(b?.cuts ?? 0, lived), all: b && b.cuts >= lived ? b.all : all };
  // (several of you on one screen: the list is player 1's, so it says who it's talking to)
  if (race.humans.length > 1 && !race.online) for (const x of out) x.t = `${shortName(P.ath)}, ${x.t[0].toLowerCase()}${x.t.slice(1)}`;
  store.set(KEY, book); seen.set(race, out);
  return out;
}

/** The race in a few lines, for its report. @param {Race} race @returns {string[]} */
export function cutReport(race) {
  const all = race.runners.flatMap((r) => (r.out ? [{ r, ...r.out }] : [])), a = [...all].sort((x, y) => x.gap - y.gap)[0];
  if (!a?.cut.last) return [];
  const left = race.runners.length - all.length;
  return [`${all.length} went out over ${race.cuts?.length} cuts, and ${left} raced for the win.`,
    `The closest was the ${nth(a.cut.k)} cut, ${whereCut(a.cut)}: ${shortName(a.cut.last.ath)} went on and ${shortName(a.r.ath)} was out, ${a.gap < 0.01 ? 'less than a hundredth' : `${a.gap.toFixed(2)} s`} behind.`];
}
