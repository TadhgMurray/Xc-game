// Moments: the few times in a race when the race asks the player something. A rival ahead makes
// a move (go with him, or let him go), a team-mate is on your shoulder (bring them with you), the
// line is close enough to kick for (go now). Each is one tap or one key, and ignoring it is an
// answer too: a move not covered is let go, a team-mate not called runs their own race. The
// choices work through the race model (race.js): covering a move is the pace it takes to stay
// with him, a team-mate brought along runs off you the way pack runners follow a pack leader,
// and the kick is top speed to the line on whatever is left in the tank.
//
// Also here: the tally a race keeps for the player (and a coach's runners) and what it says
// afterwards, where the race was won and lost.

import { clamp, fmtTime, ordinal } from '../util.js';
import { shortName } from './athlete.js';

/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./race.js').Race} Race */
/**
 * @typedef {{ k: 'move' | 'pack' | 'kick', who: Runner | null, t: number, until: number }} Moment
 * @typedef {{ draft: number, box: number, fall: number, bonkT: number, kickAt: number | null, dry: number | null, off: number,
 *   wEnd: number | null, moves: { id: string, went: boolean, s: number }[], pack: { id: string, s: number, place: number }[],
 *   go: number | null, asked: string[], mt: number }} Tally (mt: when the last move was offered)
 */

/** race seconds to answer a move or a team-mate before it's gone */
export const MOVE_WINDOW = 10, PACK_WINDOW = 12;
/** how long you stay with a move you've covered, race seconds */
const COVER_HOLD = 40;
/** moves: none in the first 600 m, a minute at least between two asks, eight a race at most */
const MOVE_FROM = 600, MOVE_GAP = 60, MOVE_MAX = 8;
/** the kick is offered once the reserve would last a sprint to the line, or this close in any case */
export const KICK_LATE = 200;

/** @returns {Tally} */
export const newTally = () => ({ draft: 0, box: 0, fall: 0, bonkT: 0, kickAt: null, dry: null, off: 0, wEnd: null,
  moves: [], pack: [], go: null, asked: [], mt: -1e9 });

/**
 * Called on the player's every step (race.js playerTarget) when the race offers moments
 * (race.moments: a one-player race on this screen). Expires a moment nobody answered, then
 * looks for the next one.
 * @param {Race} race @param {Runner} r
 */
export function nextMoment(race, r) {
  const m = r.moment, c = r.ctrl;
  if (m) {
    if (race.t <= m.until && !m.who?.done && !r.done && !c?.auto) return; // (auto pace answers nothing)
    expire(r, m);
  }
  if (r.done || r.fall || !c || c.auto) return;
  const dRem = race.legEnd(r) - r.s;
  const o = r.cover ? null : moveFor(race, r, dRem);
  if (o) {
    (r.tally ??= newTally()).mt = race.t;
    r.moment = { k: 'move', who: o, t: race.t, until: race.t + MOVE_WINDOW };
  } else if (kickDue(race, r, dRem)) r.moment = { k: 'kick', who: null, t: race.t, until: Infinity };
  else packAsk(race, r, dRem);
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
/** A moment that ran out unanswered. @param {Runner} r @param {Moment} m */
function expire(r, m) {
  r.moment = null;
  if (m.k === 'move' && m.who && !r.done) (r.tally ??= newTally()).moves.push({ id: m.who.ath.id, went: false, s: r.s });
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
 * A team-mate right behind you in the middle of a cross country race, not asked about before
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
  if (!m || !c) return;
  r.moment = null;
  const T = (r.tally ??= newTally()), who = m.who;
  if (m.k === 'move' && who) {
    T.moves.push({ id: who.ath.id, went: yes, s: r.s });
    if (!yes) return;
    r.cover = { who, until: race.t + COVER_HOLD };
    c.follow = false; c.touched = true;
    race.log(`You go with ${shortName(who.ath)}.`, 'player', r);
  } else if (m.k === 'pack' && who) {
    if (!yes || who.done) return;
    who.packLeader = r.ath.id;
    T.pack.push({ id: who.ath.id, s: r.s, place: who.curPlace });
    race.log(`${shortName(who.ath)} is coming with you.`, 'player', r);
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
  const spent = r.w < r.ph.dprime * 0.1;
  if (race.t > cv.until || o.done || gap > 30 || gap < -3 || spent) {
    r.cover = null;
    if (spent && !o.done) race.log(`You can't hold ${shortName(o.ath)}.`, 'player', r);
    return null;
  }
  let k = 1.0;
  if (gap > 3) k = 1.035; else if (gap > 1.2) k = 1.01;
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
  // the kick: the last all-out push for the line, from where it started (a surge that stops isn't one)
  tallyKick(r, T, dt, dRem, c && !c.auto ? c.surge || !!c.kick : r.target >= r.ph.vmax * 0.97);
}
/** @param {Runner} r @param {Tally} T @param {number} dt @param {number} dRem @param {boolean} hard */
function tallyKick(r, T, dt, dRem, hard) {
  if (dRem < 1500 && hard) { T.kickAt ??= dRem; T.off = 0; }
  else if (T.kickAt != null) {
    T.off += dt;
    if (T.off > 3 && dRem > 150) { T.kickAt = null; T.dry = null; }
  }
  if (T.kickAt != null && T.dry == null && r.w <= 0) T.dry = dRem;
}

// --- afterwards -------------------------------------------------------------------------------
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
  if (Math.abs(net) < 3 && (bi < 0 || Math.abs(best) < 3)) return { t: `You held your place: ${ordinal(kp[0])} at the first split, ${ordinal(r.place)} at the line.`, k: '' };
  if (bi < 0 || Math.abs(best) < 3) {
    return net > 0 ? { t: `You moved up steadily: ${ordinal(kp[0])} at the first split, ${ordinal(r.place)} at the line.`, k: 'good' }
      : { t: `You slipped back steadily: ${ordinal(kp[0])} at the first split, ${ordinal(r.place)} at the line.`, k: 'bad' };
  }
  // (a split at the line itself: the stretch before it is the last lap or km)
  const atLine = (race.splitAt[kp.length - 1] ?? 0) >= race.D - 1;
  const last = bi === P.length - 1 || (atLine && bi === P.length - 2);
  let where = tr ? `on lap ${bi + 1}` : `between ${bi} and ${bi + 1} km`;
  if (last) where = tr ? 'on the last lap' : 'from the last marker to the line';
  return best > 0 ? { t: `Most of your ground came ${where}: ${best} places.`, k: 'good' }
    : { t: `You lost most ${where}: ${-best} places.`, k: 'bad' };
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
    return left > 0.15 ? { t: `You never kicked, and finished with ${pct}% of your reserve: a sprint from about ${more} m out was there.`, k: 'bad' } : null;
  }
  const from = Math.round(T.kickAt / 10) * 10;
  if (T.dry != null && T.dry > 25) return { t: `You kicked from ${from} m and ran dry ${Math.round(T.dry)} m out: a little later would have lasted.`, k: 'bad' };
  if (left > 0.15) return { t: `You kicked from ${from} m with ${pct}% of your reserve left: you could have gone from about ${from + more} m.`, k: '' };
  return { t: `Good kick: from ${from} m, with nothing left at the line.`, k: 'good' };
}

/** @param {number} g seconds */
const gapText = (g) => (g < 60 ? `${g.toFixed(1)} s` : fmtTime(g));
/** @param {Race} race @param {string} id */
const byId = (race, id) => race.runners.find((x) => x.ath.id === id) ?? null;

/** The moves you saw: covered, let go, and what came of them. @param {Race} race @param {Runner} r @param {Tally} T */
function moveLines(race, r, T) {
  if (!T.moves.length) return [];
  const went = T.moves.filter((x) => x.went), let_ = T.moves.filter((x) => !x.went);
  /** @type {{ t: string, k: string }[]} */
  const out = [{ t: `Moves: you went with ${went.length} and let ${let_.length} go.`, k: '' }];
  const rt = r.time ?? 0;
  const lost = let_.map((x) => ({ x, o: byId(race, x.id) })).find(({ o }) => o?.time != null && o.time < rt);
  if (lost?.o) out.push({ t: `${shortName(lost.o.ath)}, let go at ${at(race, lost.x.s)}, finished ${gapText(rt - (lost.o.time ?? 0))} ahead of you.`, k: 'bad' });
  const won = went.map((x) => ({ x, o: byId(race, x.id) })).find(({ o }) => o?.time != null && o.time > rt);
  if (won?.o) out.push({ t: `You covered ${shortName(won.o.ath)} at ${at(race, won.x.s)} and beat them by ${gapText((won.o.time ?? 0) - rt)}.`, k: 'good' });
  return out;
}

/**
 * Where the player's race was won and lost, for the results page: the places, the draft, the
 * boxes and falls, blowing up, the kick, the moves and the team-mates brought along.
 * @param {Race} race @param {Runner} r @returns {{ t: string, k: string }[]}
 */
export function breakdown(race, r) {
  const T = r.tally;
  if (!T || r.time == null) return [];
  /** @type {({ t: string, k: string } | null)[]} */
  const out = [placesLine(race, r)];
  if (T.draft >= 1) out.push({ t: `Running in someone's shelter saved you about ${Math.round(T.draft)} s.`, k: 'good' });
  else if (!race.course.track && r.s > 3000) out.push({ t: 'You hardly drafted: tucking in behind (F) saves time in a pack and into the wind.', k: '' });
  if (T.box >= 1) out.push({ t: `Boxed in, you lost about ${Math.round(T.box)} s: steer out (◀ ▶) to find room.`, k: 'bad' });
  if (T.fall >= 1) out.push({ t: `${(r.falls ?? 0) > 1 ? 'Your falls' : 'Your fall'} cost about ${Math.round(T.fall)} s.`, k: 'bad' });
  if (r.bonks) out.push({ t: `You blew up${r.bonks > 1 ? ` ${r.bonks} times` : ''} and ran ${Math.round(T.bonkT)} s on empty, and each time cost you 2% for the rest of the race.`, k: 'bad' });
  out.push(kickLine(race, r, T), ...moveLines(race, r, T));
  for (const p of T.pack) {
    const q = byId(race, p.id);
    if (q?.time != null) out.push({ t: `${shortName(q.ath)} came with you at ${at(race, p.s)} in ${ordinal(p.place)} and finished ${ordinal(q.place)}.`, k: q.place < p.place ? 'good' : '' });
  }
  return /** @type {{ t: string, k: string }[]} */ (out.filter(Boolean));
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
