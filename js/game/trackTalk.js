// A track meet between its races: each of them in the order of the clock, and after one a word with somebody who ran it. One word
// a race, so who gets it is a choice. What it does depends on who they are, as on the bus home (busHome.js), and on what they
// have left to run today: with another race close, keep moving; with an hour or more, off your feet. The effects are small.

import { RNG, clamp } from '../util.js';
import { fullName, ovr } from '../sim/athlete.js';
import { OFF, BACK, TOLD } from '../data/trackWords.js';
import { EFFECT } from './busHome.js';
import { meetNow } from './managerTrack.js';
import { startOf, restText } from './meetClock.js';

/** @typedef {import('./manager.js').Dynasty} Dynasty @typedef {import('./manager.js').Member} Member @typedef {import('./manager.js').DMeet} DMeet */
/** @typedef {import('../data/trackWords.js').How} How */
/** @typedef {'lift' | 'push' | 'ask' | 'jog' | 'sit' | 'cool' | 'none'} Kind */
/** @typedef {{ id: string, how: How, q: string, place: number, time: number, says: { k: Kind, say: string }[], next: { ev: number | string, gap: number } | null }} One one who ran it; next: their next race today, and the minutes to it */
/** @typedef {{ k: string, i: number, list: One[] }} Talk k: the race; i: who is being talked to */

const GOOD = new Set(['won', 'pr', 'up', 'ok']);
/** what a word does after a good race, by who hears it @type {Record<'lift' | 'push' | 'ask', Record<string, { mo?: number, buy?: number, t: string }>>} */
const WELL = {
  lift: { worrier: { mo: 0.06, t: 'A worrier needs to hear it' }, racer: { mo: 0.02, t: 'They know' }, steady: { mo: 0.04, t: 'Morale up' } },
  push: { worrier: { mo: -0.03, t: 'A worrier will only hear that part' }, racer: { buy: 0.05, t: 'A racer wants more' }, grinder: { buy: 0.03, t: 'Something to work on' }, free: { mo: -0.02, t: 'Freelancers don\'t like being told' }, steady: { buy: 0.02, t: 'Buy-in up a little' } },
  ask: { worrier: { mo: 0.03, buy: 0.02, t: 'Worriers like being asked' }, steady: { buy: 0.02, t: 'You may learn something' } },
};
/** a race this close is run on legs kept moving (min) */
const SOON = 60;
/** what getting the time between races right, or wrong, is worth on the next one (a part of the time) */
const LEGS = 0.002;

/** @param {Member} a @param {One} o @param {Kind} k @returns {{ mo?: number, buy?: number, legs?: number, t: string }} */
function does(a, o, k) {
  if (k === 'jog' || k === 'sit') return { legs: (o.next?.gap ?? 0) < SOON === (k === 'jog') ? LEGS : -LEGS, t: k === 'jog' ? 'Right if the next race is soon' : 'Right if there\'s time' };
  if (k === 'cool') return { t: 'A little less tired this week' };
  if (k === 'none') return a.pers === 'racer' ? { mo: 0.02, t: 'A racer wants a minute' } : a.pers === 'worrier' ? { mo: -0.03, t: 'A worrier will wonder why' } : { t: 'Some need a minute' };
  const T = /** @type {Record<string, { mo?: number, buy?: number, t: string }>} */ (GOOD.has(o.how) ? WELL[k] : EFFECT[k]);
  return T[a.pers] ?? T.steady;
}
/** How it went for one of them. @param {{ place: number, r: import('../sim/types.js').Runner }} x @param {boolean} pr @param {import('../sim/race.js').Race} race @param {Member} a @returns {How} */
function howOf({ place, r }, pr, race, a) {
  const n = race.runners.length, first = r.kmPlace?.[0] ?? place, lost = place - first;
  if (place === 1) return 'won';
  if (r.falls) return 'fell';
  if (pr) return 'pr';
  if (r.bonks && lost > 0) return 'blew';
  if (lost >= Math.max(3, n * 0.2)) return 'faded';
  if (-lost >= Math.max(3, n * 0.2)) return 'up';
  return place - race.runners.filter((q) => ovr(q.ath.a) > ovr(a.a)).length > n * 0.3 ? 'flat' : 'ok';
}
/**
 * A race of the meet is over and recorded: who there is to talk to, the one with most to say first. Nobody twice a meet.
 * @param {Dynasty} d @param {DMeet} meet @param {import('../sim/race.js').Race & { mgrKey?: string }} race @returns {Talk | null}
 */
export function afterRace(d, meet, race) {
  const tm = meetNow(d), slot = tm?.races.find((r) => r.k === race.mgrKey);
  if (!tm || !slot) return null;
  tm.talk = null;
  if (slot.relay != null) return null;
  const rng = new RNG((d.seed + d.season * 1213 + d.wi * 83 + tm.races.indexOf(slot) * 7 + 3) >>> 0), used = new Set(tm.said), at = startOf(meet, d.tier, slot.ev);
  const pick = (/** @type {string[]} */ L) => { const free = L.filter((t) => !used.has(t)), t = rng.pick(free.length ? free : L); used.add(t); return t; };
  const list = race.results().flatMap((x) => {
    const a = d.roster.find((m) => m.id === x.r.ath.id);
    if (!a || !slot.ids.includes(a.id) || x.r.time == null || tm.spoke?.includes(a.id)) return [];
    const row = tm.done[slot.k]?.rows?.find((r) => r.id === a.id), how = howOf(x, !!row?.pr && !row.first, race, a), W = BACK[how === 'ok' ? 'ok' : GOOD.has(how) ? 'good' : 'bad'];
    const nx = tm.races.filter((r) => !tm.done[r.k] && r.ids.includes(a.id)).map((r) => ({ ev: r.relay ?? r.ev ?? 0, gap: startOf(meet, d.tier, r.relay ?? r.ev ?? 0) - at })).filter((r) => r.gap > 0 && r.gap < 600).sort((p, q) => p.gap - q.gap)[0] ?? null;
    /** @type {[Kind, string[]][]} */
    const L = [['lift', W.lift], ['push', W.push], ['ask', W.ask], ...(/** @type {[Kind, string[]][]} */ (nx ? [['jog', BACK.jog], ['sit', BACK.sit]] : [['cool', BACK.cool]])), ['none', BACK.none]];
    return [{ id: a.id, how, q: pick(OFF[how]), place: x.place, time: x.r.time, says: L.map(([k, t]) => ({ k, say: rng.pick(t) })), next: nx }];
  });
  if (!list.length) return null;
  const w = (/** @type {One} */ o) => ({ won: 6, fell: 5, blew: 4, pr: 4, faded: 3, flat: 2, up: 2, ok: 0 })[o.how] + (o.next ? 1 : 0);
  list.sort((p, q) => w(q) - w(p) || p.place - q.place);
  tm.said = [...(tm.said ?? []), ...list.map((o) => o.q)];
  return (tm.talk = { k: slot.k, i: 0, list: list.slice(0, 4) });
}
/** Who you're talking to, and what you can say. @param {Dynasty} d */
export function talkNow(d) {
  const T = meetNow(d)?.talk, o = T?.list[T.i], a = o && d.roster.find((m) => m.id === o.id);
  if (!T || !o || !a) return null;
  return { a, one: o, i: T.i, list: T.list.flatMap((x, i) => { const m = d.roster.find((y) => y.id === x.id); return m ? [{ i, a: m }] : []; }), says: o.says.map(({ k, say }) => ({ k, say, sub: does(a, o, k).t })), rest: o.next ? restText(o.next.gap) : null };
}
/** Somebody else who ran it, in place of the one there now. @param {Dynasty} d @param {number} i */
export function turnTo(d, i) { const T = meetNow(d)?.talk; if (T?.list[i]) T.i = i; }
/** What you said, and that's the one word of this race. @param {Dynasty} d @param {string} k @returns {{ t: string, k: string } | null} */
export function say(d, k) {
  const tm = meetNow(d), x = talkNow(d), s = x?.one.says.find((y) => y.k === k);
  if (!tm || !x || !s) return null;
  const { a, one } = x, fx = does(a, one, s.k);
  if (fx.mo) a.morale = clamp(a.morale + fx.mo, 0.1, 1);
  if (fx.buy) a.buy = +clamp(a.buy + fx.buy, 0.05, 1).toFixed(3);
  if (fx.legs) tm.form[a.id] = +((tm.form[a.id] ?? 0) + fx.legs).toFixed(4);
  if (s.k === 'cool') a.fatigue = clamp(a.fatigue - 0.04, 0, 1.6);
  tm.spoke = [...(tm.spoke ?? []), a.id]; tm.talk = null;
  if (s.k === 'none') return { t: `You left ${fullName(a)} alone for a minute.`, k: '' };
  if (s.k !== 'ask') return { t: `You told ${fullName(a)}: "${s.say}."`, k: '' };
  const L = TOLD[one.how];
  return { t: `${fullName(a)}: ${L[(d.seed + d.wi + one.place) % L.length]}`, k: '' };
}
/** The word not had: the meet has moved on. @param {Dynasty} d */
export function walkOn(d) { const tm = meetNow(d); if (tm) tm.talk = null; }
/** The meet's races in the order of the clock. @param {Dynasty} d @param {DMeet} meet @param {import('./managerTrack.js').MeetDay} tm */
export const inOrder = (d, meet, tm) => tm.races.map((r) => ({ r, at: startOf(meet, d.tier, r.relay ?? r.ev ?? 0) })).sort((x, y) => x.at - y.at);
