// A jump, a throw or a multi to be played: which there are at a level, a field for one, and how things stand in it, in words. No page and no
// picture here (js/ui/field.js, js/ui/fieldPlay.js); the events themselves are worked out in js/sim/meetEvent.js.
import { ordinal, clamp, RNG } from '../util.js';
import { DEC, DT, HEP, HEPI, HJ, HT, JT, LJ, PEN, PENO, PV, SP, TJ, WT, biggerWins, kindOf } from '../data/events.js';
import { compareMarks, markOf } from '../data/marks.js';
import { nextHeight, multiRaise } from '../data/eventRules.js';
import { divOf, eventLevel, levelMark, makeEventAthlete } from '../sim/eventRatings.js';
import { points } from '../sim/eventPoints.js';
import { fullName } from '../sim/athlete.js';
import { teamPool } from './fields.js';
import { keyOf, PLAY, say } from '../field/base.js';

/** @typedef {import('../sim/types.js').DivKey} DivKey */
/** @typedef {import('../sim/meetEvent.js').Setup} Setup */
/** @typedef {import('../sim/meetEvent.js').FieldEvent} FieldEvent */
/** @typedef {import('../sim/meetEvent.js').Finished} Finished */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** @typedef {import('./career.js').Team} Team */
/** @typedef {import('../sim/types.js').Athlete & { tf: import('../sim/eventRatings.js').Tf }} EvAth */
/** @typedef {{ ath: EvAth, teamId: string, team: Team }} Who */
/** @typedef {'dual' | 'inv' | 'champ'} FieldKey */
/** a competition somebody plays: the setup, whose try is played, and what it's called @typedef {{ setup: Setup & { entrants: Who[] }, me: number, meetName: string }} Meet */

/** The jumps, the throws and the multis a level has, in or out of doors. @param {DivKey} divKey @param {boolean} indoor @returns {{ jumps: number[], throws: number[], multis: number[] }} */
export function eventsFor(divKey, indoor) {
  const { tier, sex } = divOf(divKey), f = sex === 'F', hs = tier === 'hs', jumps = [LJ, TJ, HJ, PV];
  if (indoor) return { jumps, throws: [SP, WT], multis: hs ? [] : [f ? PEN : HEPI] };
  return { jumps, throws: hs ? [SP, DT, JT] : [SP, DT, HT, JT], multis: [f ? HEP : DEC, ...(hs ? [PENO] : [])] };
}
/** who is there, by level: how good they are on H2's 0 to 99, how many, and how far above them each of your levels is @type {Record<string, Record<FieldKey, [number, number]> & { up: number[] }>} */
const FIELD = {
  hs: { dual: [52, 8], inv: [61, 10], champ: [70, 12], up: [0, 6, 13] },
  college: { dual: [70, 8], inv: [78, 10], champ: [87, 12], up: [0, 4, 8] },
  pro: { dual: [89, 8], inv: [92.5, 10], champ: [95, 12], up: [0, 1.7, 3.4] },
};
/** How many are in it. @param {string} tier @param {FieldKey} k */
export const fieldN = (tier, k) => FIELD[tier][k][1];
const YOU = { id: 'tYOU', name: 'Harrier Track Club', short: 'HTC', colors: ['#e2231a', '#ffffff'], kitStyle: 'sash' };
/**
 * A field for one event, you among them.
 * @param {{ ev: number, divKey: DivKey, indoor: boolean, field: FieldKey, level: number, name: string, seed: number, meetName: string }} o level: 0 to 2, how far above the rest you are
 * @returns {Meet}
 */
export function quickMeet({ ev, divKey, indoor, field, level, name, seed, meetName }) {
  const { tier, sex } = divOf(divKey), [at, n] = FIELD[tier][field], rng = new RNG(seed), pool = /** @type {Team[]} */ (/** @type {unknown} */ (teamPool(/** @type {'hs'} */ (tier), null, sex))), order = rng.shuffle(pool.map((_, i) => i));
  const people = Array.from({ length: n - 1 }, (_, i) => { const team = pool[order[i % order.length]]; return { ath: /** @type {EvAth} */ (makeEventAthlete(rng, { ev, sex, tier, level: at, spread: tier === 'pro' ? 1.8 : 3.4, nation: tier === 'pro' ? team.short : 'USA' })), teamId: team.id, team }; });
  const [first, ...rest] = name.split(' '), me = /** @type {EvAth} */ (makeEventAthlete(rng, { ev, sex, tier, level: Math.min(99, at + FIELD[tier].up[level]), spread: 0.01, nation: 'USA', first, last: rest.join(' ') || first })); if (!rest.length) me.mono = true;
  const entrants = [...people, { ath: me, teamId: YOU.id, team: /** @type {Team} */ (/** @type {unknown} */ ({ ...YOU, name: tier === 'pro' ? 'Harrier International' : YOU.name })) }];
  return { setup: { ev, divKey, indoor, entrants, seed: rng.int(1, 1e9), wind: indoor ? 0 : Math.round(rng.normal(0.4, 0.9) * 10) / 10 }, me: n - 1, meetName };
}

// ------------------------------------------------------------------ how it stands
/** @typedef {{ i: number, place: number | null, name: string, mark: string, you: boolean, log: string, cut: boolean }} Line a line of the table */
/** @param {Who} e */
const nameOf = (e) => fullName(e.ath);
/** The table as it stands. @param {Meet} M @param {Finished} f @param {{ cut?: number }} [o] cut: how many go on, while they haven't yet @returns {Line[]} */
export function tableOf(M, f, { cut = 0 } = {}) {
  const { tier } = divOf(M.setup.divKey), high = kindOf(f.ev) === 'height';
  return f.rows.map((r, k) => ({ i: r.i, place: r.place, name: r.i === M.me ? 'You' : nameOf(M.setup.entrants[r.i]), mark: say(f.ev, markOf(f.ev, r), tier) || '–', you: r.i === M.me, log: high ? lastWord(r) : '', cut: k + 1 === cut && f.rows.length > cut }));
}
/** @param {Row} r */
const lastWord = (r) => (r.heights?.at(-1)?.[1] ?? '').toUpperCase();
/** @param {number} n @param {string} w */
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** What you need now: a short line, and a longer one. @param {Meet} M @param {FieldEvent} F @returns {[string, string]} */
export function needOf(M, F) {
  const f = F.result(), { tier } = divOf(M.setup.divKey), t = (/** @type {number | null | undefined} */ v) => say(F.ev, v, tier), usual = `Your usual is about ${t(F.can[M.me].normal)}.`, first = f.rows[0], mine = /** @type {Row} */ (f.rows.find((r) => r.i === M.me));
  return F.vertical ? needHigh(M, F, { f, t, usual, first, mine }) : needLong(M, F, { f, t, usual, first, mine });
}
/** @typedef {{ f: Finished, t: (v: number | null | undefined) => string, usual: string, first: Row, mine: Row }} Standing */
/** @param {Meet} M @param {FieldEvent} F @param {Standing} s @returns {[string, string]} */
function needHigh(M, F, { f, t, usual, first, mine }) {
  const at = F.next(), used = at?.jumpoff ? 2 : F.word(M.me).length, tries = used ? `${many(3 - used, 'try').replace('trys', 'tries')} left.` : 'Three tries.', head = at?.jumpoff ? `A jump-off for first, at ${t(at.height)}. One try.` : `The bar is at ${t(at?.height)}. ${tries}`;
  if (!first.mark) return [head, usual]; const level = f.rows.filter((r) => r.place === 1).length; if (at?.jumpoff) return [head, 'Clear it and they miss, and you win.']; if (mine.place === 1 && level > 1) return [head, `You and ${level === 2 ? who(M, /** @type {Row} */ (f.rows.find((r) => r.place === 1 && r.i !== M.me))) : `${level - 1} others`} are level on ${t(first.mark)}.`]; if (mine.place === 1) { const next = f.rows.find((r) => r.i !== M.me); return [head, `You lead. ${next?.mark ? `${who(M, next)} has ${t(next.mark)}.` : usual}`]; }
  return [head, level > 1 ? `${level} are level on ${t(first.mark)}.` : `${who(M, first)} leads with ${t(first.mark)}.`];
}
/** @param {Meet} M @param {Row} r */
const who = (M, r) => nameOf(M.setup.entrants[r.i]);
/** @param {Meet} M @param {FieldEvent} F @param {Standing} s @returns {[string, string]} */
function needLong(M, F, { f, t, usual, first, mine }) {
  const { noun } = PLAY[/** @type {import('../field/base.js').FieldKey} */ (keyOf(F.ev))], cut = cutOf(M, F), done = F.tries[M.me].length, left = (cut ? 3 : 6) - done, short = M.setup.multi ? 3 - done : left, k = f.rows.indexOf(mine), up = f.rows[k - 1];
  let head = `${short === 1 ? 'Last' : short} ${noun}${short === 1 ? '' : 's'}`; if (cut) head += short === 1 ? ' before the cut' : ` to make the last ${cut}`; head += '.';
  if (first.mark == null) return [head, usual]; if (mine.mark == null) return [head, done ? 'Nothing measured yet: a safe one counts.' : `${who(M, first)} leads with ${t(first.mark)}. ${usual}`];
  if (k === 0) { const next = f.rows[1]; return [head, `You lead with ${t(mine.mark)}.${next?.mark == null ? '' : ` ${who(M, next)} has ${t(next.mark)}.`}`]; }
  let more = ''; if (cut && k >= cut) more = ` ${ordinal(cut)} goes through: ${t(f.rows[cut - 1]?.mark)}.`; else if (cut && k === cut - 1) more = ' You hold the last place in the final.'; return [head, `${ordinal(k + 1)} with ${t(mine.mark)}. ${ordinal(k)} is ${t(up.mark)}.${more}`];
}
/** How many go on to three more, while that's still to be settled; 0: nobody is cut. @param {Meet} M @param {FieldEvent} F */
export function cutOf(M, F) { const n = F.R.finalists ?? 8; return F.vertical || M.setup.multi || F.finalists || F.n <= n ? 0 : n; }
/** The bar now and the next few it would go to: what you may come in at. @param {Meet} M @param {FieldEvent} F @param {number} [n] */
export function heightsAhead(M, F, n = 4) {
  const { tier, sex } = divOf(M.setup.divKey), list = [F.height]; while (list.length < n) list.push(M.setup.multi ? list[list.length - 1] + multiRaise(F.ev) : nextHeight(F.ev, { tier, sex, indoor: !!M.setup.indoor, state: M.setup.state ?? null }, list[list.length - 1], F.left())); return list;
}
/** A sensible bar to come in at, of those ahead: the one a few under your usual. @param {FieldEvent} F @param {number} me @param {number[]} list */
export function comeIn(F, me, list) { const good = F.can[me].normal * (F.ev === HJ ? 0.925 : 0.9); return list.filter((h) => h <= good).at(-1) ?? list[0]; }
/** Where a try put you, in words: '' if nowhere new. @param {Meet} M @param {Finished} was @param {Finished} now */
export function moved(M, was, now) {
  const a = was.rows.find((r) => r.i === M.me), b = now.rows.find((r) => r.i === M.me); if (!b?.place || b.mark === a?.mark) return ''; return b.place === 1 ? 'You lead.' : `That puts you ${ordinal(b.place)}.`;
}

// ------------------------------------------------------------------ a multi
/** How tired somebody is at a part: more with every one, half of it slept off overnight, 0 to 1. @param {number[][]} days @param {number} p @param {number} spent how many tries were gone at all out */
export function tiredAt(days, p, spent) {
  const day1 = days[0].length, over = days.length > 1 && p >= day1, own = over ? 0.22 + (p - day1) * 0.11 : p * 0.12; return clamp(own + spent * (over ? 0.014 : 0.02), 0, 1);
}
/** @param {number} t */
export function tiredWord(t) { if (t < 0.12) return 'Your legs are fresh.'; if (t < 0.4) return 'Your legs are a little tired: the moment goes by a bit faster.'; return t < 0.7 ? 'Your legs are tired: the moment goes by faster.' : 'Your legs are heavy: the moment goes by much faster.'; }
/** What somebody usually does in a part. @param {Meet} M @param {number} i @param {number} ev */
export const usualOf = (M, i, ev) => levelMark(ev, M.setup.divKey, eventLevel(M.setup.entrants[i].ath, ev));
/** The multi so far, and what the next part is worth to you. @param {Meet} M @param {Finished} so @param {number} ev the next part @returns {[string, string]} */
export function multiNeed(M, so, ev) {
  const { tier, sex } = divOf(M.setup.divKey), usual = usualOf(M, M.me, ev), pts = points(ev, usual, sex), worth = `Your usual, ${say(ev, usual, tier)}, is ${pts} points.`, k = so.rows.findIndex((r) => r.i === M.me), mine = so.rows[k]; if (!mine?.parts?.length) return ['The first event.', worth];
  const other = k ? so.rows[k - 1] : so.rows[1], gap = Math.abs((other.mark ?? 0) - (mine.mark ?? 0)), d = Math.abs(markWorth(ev, sex, pts + gap, usual) - usual), by = biggerWins(ev) ? byText(d, tier) : `${d.toFixed(ev >= 800 ? 1 : 2)} s`;
  const name = who(M, other), head = k ? `${ordinal(k + 1)}, ${many(gap, 'point')} behind ${name}.` : `You lead ${name} by ${many(gap, 'point')}.`; if (!gap) return [`Level with ${name}.`, worth]; return [head, `${worth} ${many(gap, 'point')} here is about ${by}.`];
}
/** @param {number} mm @param {string} tier */
function byText(mm, tier) { if (tier !== 'hs') return mm < 1000 ? `${Math.max(1, Math.round(mm / 10))} cm` : `${(mm / 1000).toFixed(2)} m`; const i = Math.max(1, Math.round(mm / 25.4)); return i < 12 ? `${i} in` : `${Math.floor(i / 12)} ft${i % 12 ? ` ${i % 12} in` : ''}`; }
/** The mark that is worth so many points. @param {number} ev @param {string} sex @param {number} pts @param {number} near where to look from */
export function markWorth(ev, sex, pts, near) {
  let lo = near * 0.4, hi = near * 1.8; const up = biggerWins(ev); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (points(ev, m, sex) < pts === up) lo = m; else hi = m; } return up ? Math.ceil(hi - 1e-6) : Math.floor(lo * 100 + 1e-6) / 100;
}
/** Two marks of a part, the better first. @param {number} ev @param {Row} a @param {Row} b */
export const better = (ev, a, b) => compareMarks(ev, markOf(ev, a), markOf(ev, b));
