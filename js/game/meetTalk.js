// A word after an event at the meets of a sprints, jumps, throws or head coach (ui/tfTeam.js): one an event, with whoever you pick of those
// who were in it. What it does goes by who they are and how it went, as after a distance race (trackTalk.js): morale and buy-in, one thing
// to fix makes them a little better at it if they listen, and a cooldown leaves them fresher.

import { RNG, clamp, hashStr, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { isBetter, markOf } from '../data/marks.js';
import { isField, isMulti, kindOf } from '../data/events.js';
import { OFF, BACK, FIX, COOL, NONE, TOLD } from '../data/meetWords.js';
import { EFFECT } from './busHome.js';
import { persOf } from './runnerTalk.js';
import { getTf, setTf, tecOf } from './tfGroups.js';
import { isRelay, byId, levelIn } from './tfCoach.js';
import { evGroup } from './tfTeam.js';
import { markAt } from './tfMeets.js';

/** @typedef {import('./tfCoach.js').TfTeam} TfTeam @typedef {import('./tfCoach.js').Kid} Kid @typedef {import('./tfWatch.js').Item} Item */
/** @typedef {import('../data/meetWords.js').Kind} Kind @typedef {import('../data/meetWords.js').How} How */
/** @typedef {'lift' | 'push' | 'ask' | 'fix' | 'cool' | 'none'} Say */
/** @typedef {{ id: string, ev: number | string, kind: Kind, how: How, q: string, did: string, says: { k: Say, say: string }[] }} One */
/** @typedef {{ i: number, list: One[] }} After */
/** The words of a meet: who's had theirs, and what's been said. @typedef {{ spoke: string[], said: string[], now: After | null }} Words */

/** @returns {Words} */
export const newWords = () => ({ spoke: [], said: [], now: null });
/** @param {number | string} ev @returns {Kind} */
export function kindIn(ev) {
  if (isRelay(ev)) return 'relay';
  const e = Number(ev);
  if (isMulti(e)) return 'multi';
  if (isField(e)) return evGroup(e) === 'thr' ? 'throw' : tecOf(e).some((t) => t === 'high' || t === 'vault') ? 'bar' : 'jump';
  const k = kindOf(e);
  return k === 'hurdles' ? 'hurdles' : evGroup(e) === 'dist' ? 'dist' : 'sprint';
}
/** How it went, against what they usually do. @param {TfTeam} d @param {Kid} k @param {{ ev: number | string, place: number, of: number, time?: number, mark?: number, pr?: boolean }} r @returns {How} */
function howOf(d, k, r) {
  if (r.place === 1) return 'won';
  if (r.pr) return 'pr';
  const v = markOf(r.ev, r), ev = Number(r.ev);
  // (the mark two levels under their own)
  if (v != null && !isRelay(r.ev) && !isMulti(ev) && isBetter(ev, markAt(ev, d.sex, levelIn(k, ev) - 5, d.tier), v)) return 'flat';
  if (r.place <= 3) return 'close';
  return r.place > r.of * 0.8 ? 'flat' : 'ok';
}
/** @type {Record<string, Record<string, { mo?: number, buy?: number, t: string }>>} */
const WELL = {
  lift: { worrier: { mo: 0.06, t: 'A worrier needs to hear it' }, racer: { mo: 0.02, t: 'They know' }, steady: { mo: 0.04, t: 'Morale up' } },
  push: { worrier: { mo: -0.03, t: 'A worrier will only hear that part' }, racer: { buy: 0.05, t: 'A racer wants more' }, grinder: { buy: 0.03, t: 'Something to work on' }, free: { mo: -0.02, t: 'Freelancers don\'t like being told' }, steady: { buy: 0.02, t: 'Buy-in up a little' } },
  ask: { worrier: { mo: 0.03, buy: 0.02, t: 'Worriers like being asked' }, steady: { buy: 0.02, t: 'You may learn something' } },
};
/** @param {Kid} k @param {How} how @param {Say} s @returns {{ mo?: number, buy?: number, t: string }} */
function does(k, how, s) {
  const p = persOf(k), bad = how === 'flat' || how === 'none';
  if (s === 'cool') return { t: 'Fresher this week' };
  if (s === 'none') return p === 'racer' ? { mo: 0.02, t: 'A racer wants a minute' } : p === 'worrier' ? { mo: -0.03, t: 'A worrier will wonder why' } : { t: 'Some need a minute' };
  if (s === 'fix') return bad && p === 'worrier' ? { mo: -0.02, t: 'A little better at it. Too soon for a worrier' } : p === 'free' ? { buy: -0.01, t: 'A little better at it, if they listen' } : { buy: p === 'grinder' ? 0.03 : 0, t: 'A little better at it, if they listen' };
  const T = bad ? /** @type {typeof WELL} */ (EFFECT)[s] : WELL[s];
  return T[p] ?? T.steady;
}
/** An event is over: who there is to talk to, the one with most to say first. @param {TfTeam} d @param {Words} w @param {Item} x @param {string} key the meet @returns {After | null} */
export function afterEvent(d, w, x, key) {
  const kind = kindIn(x.ev), rng = new RNG(hashStr(`${d.seed}:${d.season}:${key}:${x.ev}:word`)), used = new Set(w.said);
  const pick = (/** @type {string[]} */ L) => { const f = L.filter((t) => !used.has(t)), t = rng.pick(f.length ? f : L); used.add(t); return t; };
  const relay = kind === 'relay', rows = relay ? x.rows.map((r) => ({ r, ids: r.id.split('+') })) : x.rows.map((r) => ({ r, ids: [r.id] }));
  /** @type {{ id: string, how: How, did: string, w: number }[]} */
  const L = [];
  for (const { r, ids } of rows) for (const id of ids) { const k = byId(d, id); if (k) { const how = howOf(d, k, r); L.push({ id, how, did: `${ordinal(r.place)} of ${r.of}`, w: { won: 6, none: 6, pr: 5, flat: 3, close: 3, ok: 1 }[how] + rng.next() }); } }
  for (const id of x.out) if (byId(d, id)) L.push({ id, how: 'none', did: 'no mark', w: 6 + rng.next() });
  const list = L.filter((o) => !w.spoke.includes(o.id)).sort((a, b) => b.w - a.w).slice(0, 4).map(({ id, how, did }) => {
    const B = BACK[how === 'won' || how === 'pr' ? 'good' : how === 'flat' || how === 'none' ? 'bad' : 'ok'];
    return /** @type {One} */ ({ id, ev: x.ev, kind, how, did, q: pick(OFF[kind][how]), says: [{ k: 'lift', say: rng.pick(B.lift) }, { k: 'push', say: rng.pick(B.push) }, { k: 'ask', say: rng.pick(B.ask) }, { k: 'fix', say: rng.pick(FIX[kind]) }, { k: 'cool', say: rng.pick(COOL) }, { k: 'none', say: rng.pick(NONE) }] });
  });
  w.said.push(...list.map((o) => o.q));
  return w.now = list.length ? { i: 0, list } : null;
}
/** @param {TfTeam} d @param {Words} w */
export function wordNow(d, w) {
  const one = w.now?.list[w.now.i], k = one && byId(d, one.id);
  if (!w.now || !one || !k) return null;
  return { k, one, i: w.now.i, list: w.now.list.flatMap((o, i) => { const m = byId(d, o.id); return m ? [{ i, k: m }] : []; }), says: one.says.map((s) => ({ k: s.k, say: s.say[0] === '*' ? s.say.slice(1) : `"${s.say}"`, sub: does(k, one.how, s.k).t })) };
}
/** @param {TfTeam} d @param {Words} w @param {string} s @returns {string | null} what came of it */
export function sayIt(d, w, s) {
  const x = wordNow(d, w), o = x?.one.says.find((y) => y.k === s);
  if (!x || !o) return null;
  const { k, one } = x, fx = does(k, one.how, o.k), who = shortName(/** @type {any} */ (k));
  k.morale = +clamp(k.morale + (fx.mo ?? 0), 0.1, 1).toFixed(3); k.buy = +clamp((k.buy ?? 0.6) + (fx.buy ?? 0), 0.05, 1).toFixed(3);
  w.spoke.push(k.id); w.now = null;
  if (o.k === 'cool') k.fatigue = clamp(k.fatigue - 0.05, 0, 1.6);
  if (o.k === 'none') return `You left ${who} alone for a minute.`;
  if (o.k === 'ask') { const L = TOLD[one.how]; return `${who}: ${L[hashStr(`${k.id}:${one.ev}:${d.season}:${d.wi}`) % L.length]}`; }
  if (o.k === 'fix') {
    const heard = (k.buy ?? 0.6) + (hashStr(`${k.id}:${d.season}:${d.wi}`) % 100) / 200 > 0.6;
    if (heard && k.g !== 'dist') { const t = tecOf(isRelay(one.ev) ? 100 : isMulti(Number(one.ev)) ? k.ev : Number(one.ev))[0], v = getTf(k.tf, t); if (t && v < k.pot) setTf(k.tf, t, Math.min(99, v + 0.25)); }
    return `You told ${who}: "${o.say}." ${heard ? 'It went in.' : 'Not sure it went in.'}`;
  }
  return `You told ${who}: "${o.say}."`;
}
