// Moments: the few times in a race when the race asks the player something. A rival ahead makes
// a move (go with him, or let him go), a teammate is on your shoulder (bring them with you), the
// line is close enough to kick for (go now). Each is one tap or one key, and ignoring it is an
// answer too: a move not covered is let go, a teammate not called runs their own race. The
// choices work through the race model (race.js): covering a move is the pace it takes to stay
// with him, a teammate brought along runs off you the way pack runners follow a pack leader,
// and the kick is top speed to the line on whatever is left in the tank.
//
// Also here: the tally a race keeps for the player (and a coach's runners) and what it says
// afterward, where the race was won and lost.

import { clamp, fmtTime, ordinal } from '../util.js';
import { shortName } from './athlete.js';
import { climbsOf } from './climbs.js';
import { jumpAhead, tapLine } from './jumpTiming.js';
import { callLine } from './packCall.js';
import { canLetGo, rollLine } from './downhill.js';

/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./race.js').Race} Race */
/**
 * @typedef {import('./climbs.js').Climb} Climb
 * @typedef {{ k: 'move' | 'pack' | 'kick' | 'hill' | 'one', who: Runner | null, t: number, until: number, hill?: Climb,
 *   est?: { saved: number, cost: number }, held?: boolean, one?: One }} Moment (hill: the climb ahead; est: what attacking it is worth,
 *   and costs; held: not asked yet, its time not begun, while your hands are full)
 * @typedef {{ n: number, gap: number, over: string, to: number }} One the runner who decides the team race: which of their
 *   team's runners (their fifth), how far ahead, the team yours would go by, and to what place
 * @typedef {{ name: string, s: number, crest: number, att: boolean, p0: number | null, p1: number | null, w0: number | null,
 *   w1: number | null, t0: number | null, t1: number | null }} HillRun a climb you were asked about: attacked or run even, the
 *   place, reserve and clock at its foot and over the top
 * @typedef {{ draft: number, box: number, fall: number, bonkT: number, kickAte: 'blew' | 'hard' | 'bare' | null, kickAt: number | null, dry: number | null, off: number,
 *   wEnd: number | null, moves: { id: string, went: boolean, s: number }[], pack: { id: string, s: number, place: number }[],
 *   go: number | null, asked: string[], mt: number, hills: HillRun[], ht: number,
 *   one?: { id: string, went: boolean, s: number, over: string } }} Tally (one: the one to beat, if you were asked; mt: when the last move was offered;
 *   ht: the last climb)
 */

/** race seconds to answer a move or a teammate before it's gone */
export const MOVE_WINDOW = 10, PACK_WINDOW = 12;
/** a question waits while a jump this near (m) is coming or you're letting go down a hill, this long at most (race seconds) */
const HOLD_M = 40, HOLD_MAX = 10;
/** the one to beat: asked between these parts of the race, about someone this far ahead (m), and how much quicker than them you go */
const ONE_FROM = 0.5, ONE_TO = 0.85, ONE_NEAR = 6, ONE_FAR = 60, ONE_K = 1.04;
/** asked only with this much of the tank left, and the chase is given up at this much, so there's a finish left in you */
const ONE_TANK = 0.3, ONE_LEFT = 0.15;
/** how long you stay with a move you've covered, race seconds */
const COVER_HOLD = 40;
/** moves: none in the first 600 m, a minute at least between two asks, eight a race at most */
const MOVE_FROM = 600, MOVE_GAP = 60, MOVE_MAX = 8;
/** the kick is offered once the reserve would last a sprint to the line, or this close in any case */
export const KICK_LATE = 200;
/** climbs: asked about this far before the foot, two minutes at least between two, four a race at most */
const HILL_SEE = 140, HILL_GAP = 120, HILL_MAX = 4;
/** attacking a climb: this much harder than the dial, from the foot to this far over the top */
export const HILL_K = 1.06, HILL_OVER = 40;
/** a climb run hard floods the legs: the effort over critical speed costs this much more while attacking */
export const HILL_BURN = 1.12;

/** @returns {Tally} */
export const newTally = () => ({ draft: 0, box: 0, fall: 0, bonkT: 0, kickAte: null, kickAt: null, dry: null, off: 0, wEnd: null,
  moves: [], pack: [], go: null, asked: [], mt: -1e9, hills: [], ht: -1e9 });

/**
 * Called on the player's every step (race.js playerTarget) when the race offers moments
 * (race.moments: a one-player race on this screen). Expires a moment nobody answered, then
 * looks for the next one.
 * @param {Race} race @param {Runner} r
 */
export function nextMoment(race, r) {
  const m = r.moment, c = r.ctrl;
  if (m?.held && holding(race, r, m)) return;
  if (m?.k === 'kick' && r.bonk) r.moment = null; // (blown up there's no kick in the legs: offered again if they come back)
  if (r.moment && m) {
    if (race.t <= m.until && !m.who?.done && !r.done && !c?.auto) return; // (auto pace answers nothing)
    expire(r, m);
  }
  if (r.done || r.fall || !c || c.auto) return;
  const dRem = race.legEnd(r) - r.s;
  const o = r.cover ? null : moveFor(race, r, dRem);
  if (o) {
    (r.tally ??= newTally()).mt = race.t;
    r.moment = { k: 'move', who: o, t: race.t, until: race.t + MOVE_WINDOW };
  } else if (kickDue(race, r, dRem)) {
    if (!r.bonk) r.moment = { k: 'kick', who: null, t: race.t, until: Infinity };
  }
  else if (!hillAsk(race, r, dRem)) packAsk(race, r, dRem);
  if (r.moment && r.moment.k !== 'kick') oneInstead(race, r, r.moment, dRem);
  if (r.moment && handsFull(race, r)) r.moment.held = true;
}
/** A jump to time coming up, or letting go down a hill. @param {Race} race @param {Runner} r */
const handsFull = (race, r) => (!!r.ctrl?.letgo && canLetGo(race, r)) || !!jumpAhead(race, r, HOLD_M);
/**
 * A question held back: whether it's still waiting. Asked, it has its whole time to be answered; gone before it was asked
 * (the runner finished, you on auto pace), it was never put to you and counts for nothing.
 * @param {Race} race @param {Runner} r @param {Moment} m
 */
function holding(race, r, m) {
  if (m.who?.done || r.done || r.ctrl?.auto) { r.moment = null; return false; }
  const late = race.t - m.t;
  if (late < HOLD_MAX && handsFull(race, r)) return true;
  m.held = false; m.t = race.t; m.until += late;
  return false;
}
/**
 * The kick, once: from where the reserve would last a sprint to the line (900 m at most), or
 * KICK_LATE out in any case.
 * @param {Race} race @param {Runner} r @param {number} dRem
 */
const kickDue = (race, r, dRem) => !r.ctrl?.kick && (r.kickNo == null || (r.kickNo >= KICK_LATE && dRem < KICK_LATE))
  && (dRem < KICK_LATE || (dRem < 900 && race.kickFeasible(r)));
/** @param {Race} race @param {Runner} r @param {number} dRem */
function packAsk(race, r, dRem) {
  const q = packMate(race, r, dRem);
  if (q) {
    (r.tally ??= newTally()).asked.push(q.ath.id);
    r.moment = { k: 'pack', who: q, t: race.t, until: race.t + PACK_WINDOW };
  }
}
// --- the one to beat: who decides a close team race ----------------------------------------------
/**
 * A question about to be asked gives way, once a race, to the one that settles the team race, when it is that close: the
 * nearest runner ahead whose place, taken from them, puts your team past the one in front of it, unless you're catching them
 * as it is. So it's never one more.
 * @param {Race} race @param {Runner} r @param {Moment} m @param {number} dRem
 */
function oneInstead(race, r, m, dRem) {
  const T = (r.tally ??= newTally()), f = race.legFrac(r);
  if (T.one || race.course.track || race.relay || f < ONE_FROM || f > ONE_TO || r.w < r.ph.dprime * ONE_TANK) return;
  const x = decider(race, r, dRem);
  if (!x) return;
  T.one = { id: x.who.ath.id, went: false, s: r.s, over: x.one.over };
  r.moment = { k: 'one', who: x.who, t: race.t, until: race.t + PACK_WINDOW, one: x.one };
  if (m.k === 'move') r.coverSeen = undefined; // (the move wasn't put to you)
}
/** Whether you'd be by them before the line at the rate you've closed since the last split. @param {Runner} r @param {Runner} o @param {number} gap @param {number} dRem */
function catching(r, o, gap, dRem) {
  const i = Math.min(r.splits.length, o.splits.length) - 1, was = i < 0 ? null : (r.splits[i] - o.splits[i]) * r.v, run = r.s - (i + 1) * 1000;
  return was != null && run > 100 && ((was - gap) / run) * dRem > gap;
}
/**
 * Where a team would stand were its runner at place `at` to have place j, for each j asked: scoring.js scoreTeams' own rules, by numbers
 * in arrays. (Every team's score worked out in full for each runner ahead was 10 to 20 ms on a slow computer, in one step of the race.)
 * No two teams are level: a team's fifth has a place no other's has.
 * @param {Runner[]} now @param {Partial<import('./scoring.js').Scoring>} scoring @param {number} at
 */
function placer(now, { scorers = 5, max = 7 }, at) {
  /** @type {Map<string, number>} */ const nums = new Map();
  const n = now.length, team = new Int32Array(n), count = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const id = now[i].teamId;
    let t = nums.get(id);
    if (t === undefined) nums.set(id, (t = nums.size));
    team[i] = t; count[t]++;
  }
  const T = nums.size, open = nums.get('open') ?? -1, me = team[at];
  for (let i = 0; i < n; i++) if (count[team[i]] < scorers || team[i] === open) team[i] = -1; // (too few to score)
  const seen = new Int32Array(T), score = new Int32Array(T), next = new Int32Array(T), last = new Int32Array(T);
  const ahead = (/** @type {number} */ a, /** @type {number} */ b) => (score[a] - score[b] || next[a] - next[b] || last[a] - last[b]) < 0;
  return {
    me, num: (/** @type {string} */ id) => nums.get(id) ?? -1, ahead,
    /** the team's place, from 0 (-1: it doesn't score) @param {number} j */
    with(j) {
      if (team[at] < 0) return -1;
      seen.fill(0); score.fill(0); next.fill(9999);
      for (let q = 0, place = 0; q < n; q++) {
        const moved = q >= j && q <= at, from = q === j ? at : q - 1, t = team[moved ? from : q];
        if (t < 0 || ++seen[t] > max) continue;
        place++;
        if (seen[t] <= scorers) { score[t] += place; last[t] = place; } else if (seen[t] === scorers + 1) next[t] = place;
      }
      let to = 0;
      for (let t = 0; t < T; t++) if (seen[t] && t !== me && ahead(t, me)) to++;
      return to;
    },
    /** the team in front of it, as last placed @returns {number} */
    front() {
      let up = -1;
      for (let t = 0; t < T; t++) if (seen[t] && t !== me && ahead(t, me) && (up < 0 || ahead(up, t))) up = t;
      return up;
    },
  };
}
/**
 * Who decides it, as the race stands. @param {Race} race @param {Runner} r @param {number} dRem
 * @returns {{ who: Runner, one: One } | null}
 */
export function decider(race, r, dRem) {
  const now = race.standings(), at = now.indexOf(r);
  if (at < 1) return null;
  const P = placer(now, race.scoring, at), i = P.with(at);
  if (i < 1) return null;
  const up = P.front();
  for (let j = at - 1; j >= 0; j--) {
    const o = now[j], gap = o.s - r.s;
    if (o.done || gap > ONE_FAR || gap > dRem / 28) return null; // (further than there's time to close)
    if (gap < ONE_NEAR || o.teamId === r.teamId || o.fall) continue;
    const to = P.with(j);
    if (to >= i || P.ahead(up, P.me) || catching(r, o, gap, dRem)) continue;
    const over = now.find((q) => P.num(q.teamId) === up)?.teamId ?? '';
    return { who: o, one: { n: now.slice(0, j + 1).filter((q) => q.teamId === o.teamId).length, gap, over, to: to + 1 } };
  }
  return null;
}

/** A moment that ran out unanswered. @param {Runner} r @param {Moment} m */
function expire(r, m) {
  r.moment = null;
  if (m.k === 'move' && m.who && !r.done) (r.tally ??= newTally()).moves.push({ id: m.who.ath.id, went: false, s: r.s });
  if (m.k === 'hill' && m.hill && !r.done) (r.tally ??= newTally()).hills.push(hillRun(m.hill, false));
}

// --- the climbs: attack it, or run it even ------------------------------------------------------
/** @param {Climb} h @param {boolean} att @returns {HillRun} */
const hillRun = (h, att) => ({ name: h.name, s: h.foot, crest: h.crest, att, p0: null, p1: null, w0: null, w1: null, t0: null, t1: null });
/**
 * A climb coming up (cross country, not in the first 400 m, cresting before the last 400), two
 * minutes at least since the last, and not right after another question. Asked once each, four
 * a race at most. @param {Race} race @param {Runner} r @param {number} dRem
 */
function hillAsk(race, r, dRem) {
  if (race.course.track || race.relay || r.s < 400 || dRem < 500) return false;
  const T = (r.tally ??= newTally());
  if (race.t - T.ht < HILL_GAP || race.t - T.mt < 20 || T.hills.length >= HILL_MAX) return false;
  const h = climbsOf(race.track).find((c) => c.foot - r.s > 25 && c.foot - r.s < HILL_SEE && c.crest < race.legEnd(r) - 400);
  if (!h) return false;
  T.ht = race.t;
  const until = race.t + clamp((h.foot + 10 - r.s) / Math.max(2, r.v), 6, 30);
  r.moment = { k: 'hill', who: null, t: race.t, until, hill: h, est: hillEstimate(race, r, h) };
  return true;
}
/**
 * What attacking a climb is worth, by the race's own cost model: at the effort you're running now,
 * the seconds up it (and over the top) saved by running it HILL_K harder, and what that costs in
 * reserve (a share of the tank). A climb run hard costs more than the same effort on the flat
 * (HILL_BURN), and easing back below critical speed refills only at 55%.
 * @param {Race} race @param {Runner} r @param {Climb} h @returns {{ saved: number, cost: number }}
 */
export function hillEstimate(race, r, h) {
  const tr = race.track, cs = race.csNow(r), vE = Math.max(1, r.vEq || r.target);
  let t = 0;
  for (let s = h.foot; s < Math.min(race.D, h.crest + HILL_OVER); s += 2) t += (2 * tr.cost(s, r.ph)) / vE;
  const ta = t / HILL_K, spend = (/** @type {number} */ x, /** @type {number} */ dt) => (x > 0 ? x * dt : x * 0.55 * dt);
  const extra = spend(vE * HILL_K - cs, ta) * (vE * HILL_K > cs ? HILL_BURN : 1) - spend(vE - cs, t);
  return { saved: t - ta, cost: clamp(extra / r.ph.dprime, 0, 1) };
}
/**
 * Attacking a climb: the dial's pace (or the group's you follow) HILL_K harder until HILL_OVER
 * past the top. Over once you're there, your tank is nearly dry, or you touch the dial.
 * @param {Race} race @param {Runner} r @param {number} own the pace you'd run otherwise
 */
export function hillPace(race, r, own) {
  const h = r.hillAtk;
  if (!h) return own;
  if (r.s > h.to || r.w < r.ph.dprime * 0.12) {
    r.hillAtk = null;
    if (r.s <= h.to) race.log('You ease off near the top with your reserve almost gone.', 'player', r);
    return own;
  }
  return Math.min(r.ph.vmax, own * h.k);
}

/** A move from just ahead (the same eye the field has: race.js moveAhead). @param {Race} race @param {Runner} r @param {number} dRem */
function moveFor(race, r, dRem) {
  const T = r.tally;
  if (r.s - race.legStart(r) < MOVE_FROM || dRem < 650) return null;
  if (T && (race.t - T.mt < MOVE_GAP || T.moves.length >= MOVE_MAX)) return null;
  const o = race.moveAhead(r);
  if (!o || o.teamId === r.teamId) return null;
  r.coverSeen = o.ath.id; r.coverT = race.t;
  return o;
}

/**
 * A teammate right behind you in the middle of a cross country race, not asked about before
 * (two asks a race at most).
 * @param {Race} race @param {Runner} r @param {number} dRem
 */
function packMate(race, r, dRem) {
  if (race.course.track || race.relay || dRem < 900) return null;
  const f = race.legFrac(r), asked = r.tally?.asked ?? [];
  if (f < 0.15 || f > 0.8 || asked.length >= 2) return null;
  const o = race.order, i = o.indexOf(r);
  for (let j = i + 1; j < o.length && j <= i + 8; j++) {
    const q = o[j], gap = r.s - q.s;
    if (gap > 6) break;
    if (q.teamId !== r.teamId || q.isPlayer || q.done || q.fall || gap < 0.3) continue;
    if (q.packLeader === r.ath.id || asked.includes(q.ath.id)) continue;
    return q;
  }
  return null;
}

/**
 * The player's answer: yes (go with him, bring them, kick) or no.
 * @param {Race} race @param {Runner} r @param {boolean} yes
 */
export function answerMoment(race, r, yes) {
  const m = r.moment, c = r.ctrl;
  if (!m || !c || m.held) return;
  r.moment = null;
  const T = (r.tally ??= newTally()), who = m.who;
  if (m.k === 'move' && who) {
    T.moves.push({ id: who.ath.id, went: yes, s: r.s });
    if (!yes) return;
    r.cover = { who, until: race.t + COVER_HOLD };
    c.follow = false; c.touched = true;
    race.log(`You go with ${shortName(who.ath)}.`, 'player', r);
  } else if (m.k === 'one' && who) {
    if (T.one) T.one.went = yes;
    if (!yes || who.done) return;
    r.cover = { who, until: Infinity, from: who.s - r.s };
    c.follow = false; c.touched = true;
    race.log(`You go after ${shortName(who.ath)}.`, 'player', r);
  } else if (m.k === 'pack' && who) {
    if (!yes || who.done) return;
    who.packLeader = r.ath.id;
    T.pack.push({ id: who.ath.id, s: r.s, place: who.curPlace });
    race.log(`${shortName(who.ath)} is coming with you.`, 'player', r);
  } else if (m.k === 'hill' && m.hill) {
    T.hills.push(hillRun(m.hill, yes));
    if (!yes) return;
    r.hillAtk = { to: m.hill.crest + HILL_OVER, k: HILL_K };
    c.touched = true;
    race.log(`You attack ${m.hill.name}.`, 'player', r);
  } else if (m.k === 'kick') {
    if (!yes) { r.kickNo = race.legEnd(r) - r.s; return; } // (asked again at KICK_LATE if refused further out)
    c.kick = true; c.follow = false; c.touched = true;
    race.log(`You kick for home, ${Math.round(race.legEnd(r) - r.s)} m out.`, 'player', r);
  }
}

/**
 * A covered move: the pace it takes to close on him and sit there. Over once the time's up, he's
 * finished or gone, you're past him, or your tank is nearly dry. Null when there's no cover.
 * @param {Race} race @param {Runner} r
 */
export function holdPlayerCover(race, r) {
  const cv = r.cover;
  if (!cv) return null;
  const o = cv.who, gap = o.s - r.s;
  const one = cv.from != null, spent = r.w < r.ph.dprime * (one ? ONE_LEFT : 0.1); // (the one to beat: from further back, and until you're by)
  if (race.t > cv.until || o.done || gap > Math.max(30, (cv.from ?? 0) + 15) || gap < -3 || spent) {
    r.cover = null;
    if (one && gap < -3) race.log(`You're past ${shortName(o.ath)}.`, 'player', r);
    if (spent && !o.done) race.log(`You can't ${one ? 'catch' : 'hold'} ${shortName(o.ath)}.`, 'player', r);
    return null;
  }
  let k = 1.0;
  if (one) k = ONE_K; else if (gap > 3) k = 1.035; else if (gap > 1.2) k = 1.01;
  return Math.min(r.ph.vmax, o.v * race.track.cost(r.s, r.ph) * k);
}

// --- the tally --------------------------------------------------------------------------------
/**
 * One step's worth. draft: in someone's shelter, v0: the speed wanted before being held up, v: the
 * speed run.
 * @param {Race} race @param {Runner} r @param {number} dt @param {{ draft: boolean, v0: number, v: number }} o
 */
export function tallyStep(race, r, dt, { draft, v0, v }) {
  const T = r.tally, dRem = race.legEnd(r) - r.s, c = r.ctrl, tr = race.track;
  if (!T) return;
  const dk = draft ? tr.draftK[tr.idx(Math.max(0, r.s))] : 1; // the draft's cost factor
  if (dk < 1 && !r.blocked) T.draft += (1 - dk) * dt; // the same effort runs that much faster
  if (r.blocked && v0 > 0.5) T.box += clamp(1 - v / v0, 0, 1) * dt;
  if (r.bonk) T.bonkT += dt;
  const h = T.hills.at(-1);
  if (h && h.p1 == null) {
    if (h.p0 == null && r.s >= h.s) { h.p0 = r.curPlace; h.w0 = tankOnly(r); h.t0 = race.t; }
    if (h.p0 != null && r.s >= h.crest + HILL_OVER) { h.p1 = r.curPlace; h.w1 = tankOnly(r); h.t1 = race.t; }
  }
  // the kick: the last all-out push for the line, from where it started (a surge that stops isn't one)
  tallyKick(r, T, dt, dRem, c && !c.auto ? c.surge || !!c.kick : r.target >= r.ph.vmax * 0.97);
}
/** the tank without the kick that has come into it (else a climb near the end gave reserve back) @param {Runner} r */
const tankOnly = (r) => (r.w - (r.kickOpen ? r.kickLeft : 0)) / r.ph.dprime;
/** @param {Runner} r @param {Tally} T @param {number} dt @param {number} dRem @param {boolean} hard */
function tallyKick(r, T, dt, dRem, hard) {
  if (dRem < 1500 && hard) { T.kickAt ??= dRem; T.off = 0; }
  else if (T.kickAt != null) {
    T.off += dt;
    if (T.off > 3 && dRem > 150) { T.kickAt = null; T.dry = null; }
  }
  if (T.kickAt != null && T.dry == null && r.w <= 0) T.dry = dRem;
}

// --- afterward -------------------------------------------------------------------------------
/** @param {Race} race @param {number} s */
const at = (race, s) => (race.course.track ? `${Math.round(s)} m` : `${(Math.max(0, s) / 1000).toFixed(1)} km`);
/** @param {number} n @param {string} w */
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Where the places came: the stretch between splits with the biggest swing. @param {Race} race @param {Runner} r */
function placesLine(race, r) {
  const kp = r.kmPlace, P = [...kp, r.place];
  if (kp.length < 2) return null;
  let best = 0, bi = -1;
  for (let i = 1; i < P.length; i++) if (Math.abs(P[i - 1] - P[i]) > Math.abs(best)) { best = P[i - 1] - P[i]; bi = i; }
  const net = kp[0] - r.place, tr = race.course.track;
  if (Math.abs(net) < 3 && (bi < 0 || Math.abs(best) < 3)) return { t: `You were ${ordinal(kp[0])} at the first split and ${net ? '' : 'still '}${ordinal(r.place)} at the line.`, k: '', h: 'Places', s: '' };
  if (bi < 0 || Math.abs(best) < 3) {
    return net > 0 ? { t: `You moved up steadily, from ${ordinal(kp[0])} at the first split to ${ordinal(r.place)}.`, k: 'good', h: 'Places', s: 'Moved up steadily' }
      : { t: `You slipped back steadily, from ${ordinal(kp[0])} at the first split to ${ordinal(r.place)}.`, k: 'bad', h: 'Places', s: 'Slipped back steadily' };
  }
  // (a split at the line itself: the stretch before it is the last lap or km)
  const atLine = (race.splitAt[kp.length - 1] ?? 0) >= race.D - 1;
  const last = bi === P.length - 1 || (atLine && bi === P.length - 2);
  let where = tr ? `on lap ${bi + 1}` : `between ${bi} and ${bi + 1} km`;
  if (last) where = tr ? 'on the last lap' : 'from the last marker to the line';
  return best > 0 ? { t: `You passed the most people ${where}: ${best} places.`, k: 'good', h: 'Places', s: `Won ${best} ${where}` }
    : { t: `You lost most ${where}: ${-best} places.`, k: 'bad', h: 'Places', s: `Lost ${-best} ${where}` };
}

/**
 * The kick: when it started, and whether it lasted. Reserve left at the line is time left on
 * the course: about how much further out the same reserve would have carried a sprint.
 * @param {Race} race @param {Runner} r @param {Tally} T
 */
function kickLine(race, r, T) {
  const left = T.wEnd ?? 0, pct = Math.round(left * 100), ph = r.ph;
  const cs = race.csNow(r), per = Math.max(0.05, ((ph.vmax - cs) / ph.vmax) * ph.kickEff);
  const more = Math.round((left * ph.dprime) / per / 10) * 10;
  if (T.kickAt == null || T.kickAt < 30) { // (a lunge in the last strides isn't a kick)
    return left > 0.15 ? { t: `You never kicked. You had ${pct}% of your reserve left, enough to sprint from about ${more} m out.`, k: 'bad', h: 'Kick', s: `Not used. ${pct}% left, enough to go from ${more} m out` } : null;
  }
  const from = Math.round(T.kickAt / 10) * 10;
  if (T.dry != null && T.dry > 25) return { t: `You kicked from ${from} m and ran dry ${Math.round(T.dry)} m out. A little later would have lasted.`, k: 'bad', h: 'Kick', s: `From ${from} m, dry ${Math.round(T.dry)} m out. A little later would have lasted` };
  if (left > 0.15) return { t: `You kicked from ${from} m and had ${pct}% of your reserve left. You could have gone from about ${from + more} m.`, k: '', h: 'Kick', s: `From ${from} m, with ${pct}% left. Enough to go from ${from + more} m` };
  return { t: `Good kick: from ${from} m, with nothing left at the line.`, k: 'good', h: 'Kick', s: `From ${from} m, with nothing left at the line` };
}

/**
 * How much of their kick a runner had for the last of it, and what ate the rest: said of anything but all of it, and of
 * all of it when they used it. @param {Runner} r @param {Tally} T
 */
function kickHad(r, T) {
  if (!r.ph.kick || !r.kickOpen) return null;
  const k = r.kickLeft / r.ph.kick;
  if (k > 0.9) return T.kickAt != null || !T.wEnd || T.wEnd < 0.15 ? { t: `You had all of your kick for the last ${r.ph.kickM} m.`, k: 'good', h: 'Kick', s: `All of it there for the last ${r.ph.kickM} m` } : null;
  const none = k < 0.1, took = `took ${none ? 'it' : 'the rest'}.`;
  const why = T.kickAte === 'bare' ? 'You got there low on reserve.' : T.kickAte === 'blew' ? `Blowing up ${took}` : `Running hard before that ${took}`;
  return { t: `You had ${none ? 'no kick' : `${Math.round(k * 10) * 10}% of your kick`} for the last ${r.ph.kickM} m. ${why}`, k: 'bad', h: 'Kick', s: `${none ? 'None' : `${Math.round(k * 10) * 10}%`} of it for the last ${r.ph.kickM} m. ${why}` };
}

/** @param {number} g seconds */
const gapText = (g) => (g < 60 ? `${g.toFixed(1)} s` : fmtTime(g));
/** @param {Race} race @param {string} id */
const byId = (race, id) => race.runners.find((x) => x.ath.id === id) ?? null;

/** The moves you saw: covered, let go, and what came of them. @param {Race} race @param {Runner} r @param {Tally} T */
function moveLines(race, r, T) {
  if (!T.moves.length) return [];
  const went = T.moves.filter((x) => x.went), let_ = T.moves.filter((x) => !x.went);
  /** @type {Found[]} */
  const out = [{ t: went.length ? `You went with ${many(went.length, 'move')} and let ${let_.length || 'none'} go.` : `You let ${many(let_.length, 'move')} go.`, k: '', h: 'Moves' }];
  const rt = r.time ?? 0;
  const lost = let_.map((x) => ({ x, o: byId(race, x.id) })).find(({ o }) => o?.time != null && o.time < rt);
  if (lost?.o) out.push({ t: `You let ${shortName(lost.o.ath)} go at ${at(race, lost.x.s)} and finished ${gapText(rt - (lost.o.time ?? 0))} behind.`, k: 'bad', h: 'Moves' });
  const won = went.map((x) => ({ x, o: byId(race, x.id) })).find(({ o }) => o?.time != null && o.time > rt);
  if (won?.o) out.push({ t: `You covered ${shortName(won.o.ath)} at ${at(race, won.x.s)} and beat ${won.o.ath.sex === 'F' ? 'her' : 'him'} by ${gapText((won.o.time ?? 0) - rt)}.`, k: 'good', h: 'Moves' });
  return out;
}

/** The one to beat: whether you went, and what became of the two of you and the two teams. @param {Race} race @param {Runner} r @param {Tally} T */
function oneLine(race, r, T) {
  const x = T.one, o = x && byId(race, x.id);
  if (!x || o?.time == null || r.time == null) return null;
  const S = race.teamScores(), mine = S.find((t) => t.teamId === r.teamId), them = S.find((t) => t.teamId === x.over);
  if (!mine || !them) return null;
  const won = r.time < o.time, ahead = mine.place < them.place, d = Math.abs(mine.score - them.score), nm = shortName(o.ath);
  let you = `You ran your own race, and ${nm} ${won ? 'came back to you' : 'stayed ahead'}`;
  if (x.went) you = won ? `You went after ${nm} and got ${o.ath.sex === 'F' ? 'her' : 'him'}` : `You went after ${nm}, who stayed ahead`;
  let k = won ? '' : 'bad';
  if (ahead) k = 'good';
  const side = ahead ? 'behind' : 'ahead of', by = d ? `${many(d, 'point')} ${side}` : `tied on points, but ${side}`;
  return { t: `${you}. ${race.teams?.[x.over]?.name ?? 'The other team'} finished ${by} you.`, k, h: 'One to beat' };
}

/** The climbs you were asked about: attacked or run even, places made up them and the reserve it took. @param {Race} race @param {Tally} T */
function hillLines(race, T) {
  return T.hills.filter((h) => h.p0 != null && h.p1 != null).slice(0, 3).map((h) => {
    const d = (h.p0 ?? 0) - (h.p1 ?? 0), used = Math.round(((h.w0 ?? 0) - (h.w1 ?? 0)) * 100);
    let pl = 'no change in place', res = '', k = '';
    if (d !== 0) pl = d > 0 ? `${many(d, 'place')} gained` : `${many(-d, 'place')} lost`;
    if (used !== 0) res = used > 0 ? `, ${used}% of your reserve used` : `, ${-used}% of your reserve back`;
    if (Math.abs(d) > 1) k = d > 0 ? 'good' : 'bad';
    return { t: `${h.att ? 'You attacked' : 'You ran'} ${h.name}${h.att ? '' : ' even'} at ${at(race, h.s)}: ${pl}${res}.`, k, h: 'Hills' };
  });
}

/** what is said of a race: h what it is about, s the same in few words under that @typedef {{ t: string, k: string, h?: string, s?: string }} Found */
/** @param {string} h @param {{ t: string, k: string } | null} x @returns {Found | null} */
const head = (h, x) => x && { ...x, h };
/** Was anyone within 3 s ahead at a split? (Alone at the back or the front, there was nobody to tuck in behind.) @param {Race} race @param {Runner} r */
const hadCompany = (race, r) => r.splits.some((t, i) => race.runners.some((q) => q !== r && t - q.splits[i] > 0 && t - q.splits[i] < 3));

/**
 * Where the player's race was won and lost, for the results page: the places, the draft, the
 * boxes and falls, blowing up, the kick, the moves and the teammates brought along.
 * @param {Race} race @param {Runner} r @returns {Found[]}
 */
export function breakdown(race, r) {
  const T = r.tally;
  if (!T || r.time == null) return [];
  /** @type {(Found | null)[]} */
  const out = [placesLine(race, r)];
  if (T.draft >= 1) out.push({ t: `Drafting saved you about ${Math.round(T.draft)} s.`, k: 'good', h: 'Drafting', s: `Saved you ${Math.round(T.draft)} s` });
  else if (!race.course.track && r.s > 3000 && hadCompany(race, r)) out.push({ t: 'You hardly drafted. Tucking in (F) saves time in a pack and into the wind.', k: '', h: 'Drafting', s: 'Hardly any. Tucking in (F) saves time in a pack and into the wind' });
  if (T.box >= 1) out.push({ t: `You lost about ${Math.round(T.box)} s boxed in. Steer out (◀ ▶) to find room.`, k: 'bad', h: 'Boxed in', s: `Cost you ${Math.round(T.box)} s. Steer out (◀ ▶) to find room` });
  if (T.fall >= 1) out.push({ t: `${(r.falls ?? 0) > 1 ? 'Your falls' : 'Your fall'} cost about ${Math.round(T.fall)} s.`, k: 'bad', h: (r.falls ?? 0) > 1 ? 'Falls' : 'Fall', s: `Cost you ${Math.round(T.fall)} s` });
  if (r.bonks) out.push({ t: `You blew up${r.bonks > 1 ? ` ${r.bonks} times` : ''} and ran ${Math.round(T.bonkT)} s on empty. ${r.bonks > 1 ? 'Each time' : 'It'} cost you 2% for the rest of the race.`, k: 'bad', h: 'Blew up', s: `${r.bonks > 1 ? `${r.bonks} times, ` : ''}${Math.round(T.bonkT)} s on empty. ${r.bonks > 1 ? 'Each time' : 'It'} cost you 2% for the rest of the race` });
  out.push(head('Team', callLine(r)), head('Jumps', tapLine(r)), head('Downhills', rollLine(r)), kickHad(r, T), kickLine(race, r, T), oneLine(race, r, T), ...moveLines(race, r, T), ...hillLines(race, T));
  for (const p of T.pack) {
    const q = byId(race, p.id);
    if (q?.time != null) out.push({ t: `${shortName(q.ath)} came with you at ${at(race, p.s)} in ${ordinal(p.place)} and finished ${ordinal(q.place)}.`, k: q.place < p.place ? 'good' : '', h: 'Team' });
  }
  return /** @type {Found[]} */ (out.filter(Boolean));
}

/**
 * One of a coach's runners, in a line: through the first split, where they finished, and what
 * happened (blew up, the kick, boxed in, down).
 * @param {Race} race @param {Runner} r
 */
export function debrief(race, r) {
  const kp = r.kmPlace;
  if (r.time == null) return `${shortName(r.ath)} did not finish.`;
  let s = `${shortName(r.ath)}, ${ordinal(r.place)}`;
  if (kp.length) {
    const d = kp[0] - r.place;
    s += `: ${ordinal(kp[0])} at ${race.course.track ? 'the first split' : '1K'}`;
    if (Math.abs(d) >= 2) s += `, ${d > 0 ? 'up' : 'down'} ${many(Math.abs(d), 'place')}`;
  }
  const bits = debriefBits(r);
  return s + (bits.length ? `; ${bits.join(', ')}` : '') + '.';
}
/** Where they kicked (or the coach sent them) from, and whether it lasted. @param {Tally} T */
function kickBits(T) {
  const m10 = (/** @type {number} */ x) => Math.round(x / 10) * 10, faded = T.dry != null && T.dry > 25 ? ' and faded' : '';
  if (T.go != null) return [`sent from ${m10(T.go)} m${T.kickAt != null ? faded : ''}`];
  return T.kickAt != null && T.kickAt >= 30 ? [`kicked from ${m10(T.kickAt)} m${faded}`] : [];
}
/** @param {Runner} r */
function debriefBits(r) {
  const T = r.tally;
  /** @type {string[]} */
  const bits = [];
  if (r.bonks) bits.push('blew up');
  if (T) bits.push(...kickBits(T));
  if ((T?.box ?? 0) >= 2) bits.push(`boxed in, ${Math.round(T?.box ?? 0)} s lost`);
  if (r.falls) bits.push('fell');
  if (T && !r.bonks && (T.wEnd ?? 0) > 0.25) bits.push(`${Math.round((T.wEnd ?? 0) * 100)}% left at the line`);
  return bits;
}
