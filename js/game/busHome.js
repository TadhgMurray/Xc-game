// The bus home: after a race that hurt, one runner of a coach's team may sit down next to you and say something. Three
// answers, and what each does depends on who they are (coaching.js PERS): what a worrier needs to hear, a racer takes for
// pity. The effects are small and go into what the race and the training read (morale, buy-in, fatigue, fitness). Their
// next race says how it turned out. At most one a meet, and nobody says the same thing twice in many seasons.

import { RNG, clamp, ordinal } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { QUOTES, FROM_THEM, SAY } from '../data/busWords.js';

/**
 * @typedef {import('./manager.js').Dynasty} Team
 * @typedef {import('./manager.js').Member} TeamRunner
 * @typedef {'blew' | 'fell' | 'close' | 'faded' | 'flat'} Why
 * @typedef {'lift' | 'push' | 'rest' | 'ask'} Kind
 * @typedef {{ key: string, id: string, why: Why, q: string, meet: string, place: number, first: number | null, nth: number,
 *   team: number | null, off: number | null, says: Record<Kind, string>, order: Kind[] }} Ride
 *   key: the week it's shown (season:week); q: what they say; place, first: theirs at the line and the first split; nth: your
 *   which man; team, off: the team's place, and points off the next one up
 * @typedef {{ id: string, meet: string, place: number, said: string, k: Kind, s: number, then?: { key: string, meet: string, place: number, first: number | null } }} Told
 * @typedef {{ now?: Ride | null, told?: Told | null, used?: string[], who?: string[] }} Bus
 *   told: your last answer, and their next race once run; used: what has been said; who: the last to talk
 */

/** how often a race that hurt brings someone over */
const CHANCE = 0.6;
/** lines kept so none is heard again soon, and runners who have had their turn */
const USED = 100, TURN = 3;

/** @typedef {{ mo?: number, buy?: number, t: string }} Fx */
/** what an answer does, by who hears it (mo: morale); rest also takes fatigue and a little fitness off them @type {Record<Kind, Record<string, Fx>>} */
export const EFFECT = {
  lift: {
    worrier: { mo: 0.08, t: 'Good for a worrier' }, leader: { mo: 0.04, t: 'Morale up. They pass it on' },
    racer: { mo: 0.02, buy: -0.02, t: 'A racer may hear pity' }, grinder: { mo: 0.03, t: 'Morale up a little' },
    free: { mo: 0.04, t: 'Morale up' }, steady: { mo: 0.05, t: 'Morale up' },
  },
  push: {
    worrier: { mo: -0.06, t: 'A worrier will lie awake on it' }, leader: { buy: 0.03, t: 'Buy-in up. Leaders like it straight' },
    racer: { mo: 0.02, buy: 0.05, t: 'A racer wants it straight' }, grinder: { buy: 0.04, t: 'Buy-in up. Grinders like a job to do' },
    free: { mo: -0.02, buy: -0.02, t: 'Freelancers don\'t like being told' }, steady: { buy: 0.02, t: 'Buy-in up a little' },
  },
  ask: { worrier: { mo: 0.03, buy: 0.03, t: 'You may learn something. Worriers like being asked' }, racer: { buy: 0.01, t: 'You may learn something' }, steady: { buy: 0.02, t: 'You may learn something' } },
  rest: {
    worrier: { t: 'Fresher legs, a little fitness given up' }, leader: { t: 'Fresher legs, a little fitness given up' },
    racer: { t: 'Fresher legs, a little fitness given up' }, grinder: { buy: -0.03, t: 'Fresher legs. A grinder hates it' },
    free: { buy: 0.03, t: 'Fresher legs, and it suits a freelancer' }, steady: { t: 'Fresher legs, a little fitness given up' },
  },
};
const REST = { fatigue: 0.12, fitness: 0.012 };
/** @param {TeamRunner} a @param {Kind} k @returns {Fx} */
const fxOf = (a, k) => EFFECT[k][a.pers] ?? EFFECT[k].steady;

/** @param {Team} d @param {string | undefined} id */
const byId = (d, id) => d.roster.find((a) => a.id === id);
/** @param {Team} d @param {number} [wi] */
const keyOf = (d, wi = d.wi) => `${d.season}:${wi}`;

/** @typedef {{ place: number, r: import('../sim/types.js').Runner }} Row */
/**
 * What hurt about a runner's race, if anything did, and how much.
 * @param {Row} x @param {TeamRunner} a @param {import('../sim/race.js').Race} race @param {{ nth: number, off: number | null }} o
 * @returns {{ why: Why, w: number } | null}
 */
function hurt({ place, r }, a, race, { nth, off }) {
  const n = race.runners.length, lost = place - (r.kmPlace[0] ?? place), slid = lost >= Math.max(6, n * 0.08);
  if (r.falls && lost > 0) return { why: 'fell', w: 3 };
  if (r.bonks && lost > 0) return { why: 'blew', w: 3 };
  if (off != null && off <= 4 && nth <= race.scoring.scorers && lost > 0) return { why: 'close', w: nth === race.scoring.scorers ? 4 : 2 };
  if (slid) return { why: 'faded', w: 2 };
  const better = race.runners.filter((q) => ovr(q.ath.a) > ovr(a.a)).length + 1; // (where they'd come on ability)
  return place - better > n * 0.15 ? { why: 'flat', w: 1 } : null;
}

/** One of a list not used lately, and it's used now. @param {Bus} b @param {RNG} rng @param {string} tag @param {string[]} list */
function fresh(b, rng, tag, list) {
  const used = (b.used ??= []), all = list.map((t, i) => ({ t, key: `${tag}${i}` })), free = all.filter((x) => !used.includes(x.key));
  const x = free.length ? rng.pick(free) : all.reduce((a, y) => (used.indexOf(y.key) < used.indexOf(a.key) ? y : a));
  b.used = [...used.filter((k) => k !== x.key), x.key].slice(-USED);
  return x.t;
}

/**
 * After a cross country meet: how the last talk turned out, and maybe someone sits down next to you.
 * @param {Team} d @param {import('../sim/race.js').Race} race @param {{ name: string }} meet @param {Row[]} ours
 */
export function busHome(d, race, meet, ours) {
  const b = (d.bus ??= {}), next = keyOf(d, d.wi + 1);
  b.now = null;
  const old = b.told, x = old && !old.then ? ours.find((o) => o.r.ath.id === old.id) : null;
  if (old && x) old.then = { key: next, meet: meet.name, place: x.place, first: x.r.kmPlace[0] ?? null };
  else if (old && (old.then || old.s !== d.season)) b.told = null;
  if (d.wi + 1 >= d.sched.length) return null; // (the season's last: nobody is there next week)
  const T = race.teamScores(), i = T.findIndex((t) => t.teamId === d.team.id), off = i > 0 ? T[i].score - T[i - 1].score : null;
  const rng = new RNG((d.seed + d.season * 1543 + d.wi * 71 + 29) >>> 0);
  const can = ours.flatMap((o, j) => {
    const a = byId(d, o.r.ath.id), h = a && o.r.time != null ? hurt(o, a, race, { nth: j + 1, off }) : null;
    return a && h && !b.who?.includes(a.id) ? [{ o, a, h, nth: j + 1 }] : [];
  });
  if (!can.length || !rng.chance(CHANCE)) return null;
  let u = rng.next() * can.reduce((s, c) => s + c.h.w, 0);
  const c = can.find((y) => (u -= y.h.w) <= 0) ?? can[0], { why } = c.h;
  // their own way of putting it now and then, or what the race did to them
  const q = why !== 'close' && rng.chance(0.3) ? fresh(b, rng, `p.${c.a.pers}`, FROM_THEM[c.a.pers] ?? FROM_THEM.steady) : fresh(b, rng, `q.${why}`, QUOTES[why]);
  const says = { lift: fresh(b, rng, `l.${why}`, SAY.lift[why]), push: fresh(b, rng, `u.${why}`, SAY.push[why]), rest: fresh(b, rng, 'r', SAY.rest), ask: fresh(b, rng, 'k', SAY.ask) };
  b.who = [...(b.who ?? []), c.a.id].slice(-TURN);
  b.now = { key: next, id: c.a.id, why, q, meet: meet.name, place: c.o.place, first: c.o.r.kmPlace[0] ?? null, nth: c.nth, team: i < 0 ? null : i + 1, off,
    says, order: rng.shuffle(/** @type {Kind[]} */ (['lift', 'push', 'rest', 'ask'])) };
  return b.now;
}

/** Who is talking to you this week, if anyone. @param {Team} d @returns {{ ride: Ride, a: TeamRunner } | null} */
export function rideOf(d) {
  const ride = d.bus?.now, a = ride?.key === keyOf(d) ? byId(d, ride.id) : null;
  return ride && a ? { ride, a } : null;
}
/** The three answers: what you say, and what it does. @param {TeamRunner} a @param {Ride} ride */
export const answers = (a, ride) => ride.order.filter((k) => ride.says[k]).map((k) => ({ k, say: ride.says[k], sub: fxOf(a, k).t }));

/** What a runner says about their own training when asked: the thing about them furthest from most runners (coaching.js). @param {TeamRunner} a */
function opened(a) {
  /** @type {[number, string, string][]} */
  const T = [[a.resp ?? 1, 'I think I need more miles. Every time we go up, I feel better.', 'The miles don\'t do much for me. I just get tired.'],
    [a.qr ?? 1, 'The hard workouts are what works. I can feel it the week after.', 'I do the workouts and nothing happens. I don\'t know why.'],
    [a.grit ?? 1, 'You can push me harder than this. I mean it.', 'I need you to go a little easier on me.'],
    [a.dur ?? 1, 'I never get hurt. You could give me more.', 'My shins are always about a week from going. I should have said.']];
  const [v, more, less] = T.reduce((x, y) => (Math.abs(Math.log(y[0])) > Math.abs(Math.log(x[0])) ? y : x));
  return v > 1 ? more : less;
}

/** What you said. @param {Team} d @param {Kind} k @returns {{ t: string, k: string } | null} the notebook's line */
export function answerRide(d, k) {
  const x = rideOf(d);
  if (!x || !(k in EFFECT)) return null;
  const { a, ride } = x, fx = fxOf(a, k);
  if (fx.mo) a.morale = clamp(a.morale + fx.mo, 0.1, 1);
  if (fx.buy) a.buy = +clamp(a.buy + fx.buy, 0.05, 1).toFixed(3);
  if (k === 'rest') { a.fatigue = clamp(a.fatigue - REST.fatigue, 0, 1.6); a.fitness = clamp(a.fitness - REST.fitness, 0, 1.3); }
  const b = d.bus ?? {};
  b.now = null; b.told = { id: a.id, meet: ride.meet, place: ride.place, said: ride.says[k], k, s: d.season };
  if (k === 'ask') return { t: `On the bus home ${fullName(a)} told you: "${opened(a)}"`, k: '' };
  return { t: `On the bus home you told ${fullName(a)}: "${ride.says[k]}"`, k: '' };
}

/** How the last talk turned out, the week after their next race. @param {Team} d @returns {{ name: string, said: string, meet: string, t: string, good: boolean } | null} */
export function turnedOut(d) {
  const x = d.bus?.told, th = x?.then, a = x && byId(d, x.id);
  if (!x || !th || !a || th.key !== keyOf(d)) return null;
  const d1 = th.first == null ? 0 : th.first - th.place;
  let how = '';
  if (th.first != null && Math.abs(d1) < 3) how = ', and held it from the first split'; else if (d1 > 0) how = `, up from ${ordinal(th.first ?? 0)} at the first split`; else if (d1 < 0) how = `, down from ${ordinal(th.first ?? 0)} at the first split`;
  return { name: fullName(a), said: x.said, meet: th.meet, good: d1 > -3, t: `${ordinal(th.place)}${how}. It was ${ordinal(x.place)} at the ${x.meet}.` };
}
