// Races that aren't run flat out. At a meet that doesn't matter the best one or two may sit in and wait for a kick, one of
// them may run it as a tempo, or a whole team may run it together as one. Now and then a championship final on the track goes
// off slowly because nobody will lead it. Which race it is, and how, is settled before the race (game/easyMeets.js) and is
// in its settings (`easy`); a race without it is run as it always was, to the last bit. Everyone else races as they would.

import { RNG, clamp, fmtTime, list, ordinal } from '../util.js';
import { shortName } from './athlete.js';

/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./types.js').Runner} Runner */
/** sit: the best two or three wait for the kick; tempo: one runs evenly, well inside themselves; team: a team does, together;
 * final: a championship final nobody will lead. s: its own luck. no: a team that isn't asked (a coach's own).
 * @typedef {{ k: 'sit' | 'tempo' | 'team' | 'final', s: number, no?: string }} EasyPlan */
/** What one runner does. pace: the even pace they hold, m/s on the flat; go: how far out they start to race, m;
 * lim: how far they let someone get away first, m; up: they
 * have, and it's no longer slow; off: racing now.
 * @typedef {{ pace: number, go: number, lim: number, off: boolean, up?: boolean }} Easy */
/** @typedef {{ k: EasyPlan['k'], who: Runner[], by: Map<Runner, Easy>, slow: { m: number, t: number } | null, told: boolean, away: Runner | null, plan: Easy | null, wait: number }} EasyRace
 * slow: the time at the point they'd run easily to (for the results); away: who was let go, in front; plan: what a final's runner does;
 * wait: how far out they go with someone away in front, against how far they would have */

/** how fast the long drive for home is, between critical speed (0) and flat out (1) */
const DRIVE = 0.7, DRIVE_LONG = 0.66;
const KINDS = ['sit', 'tempo', 'team', 'final'];
/** @param {any} x @returns {x is EasyPlan} */
export const okEasy = (x) => x == null || (KINDS.includes(x.k) && Number.isInteger(x.s) && (x.no == null || (typeof x.no === 'string' && x.no.length <= 40)));

/** the even pace of a runner's own best race today, m/s on the flat @param {Race} race @param {Runner} r @param {boolean} [pen] with what the day took off since the race was made */
export function ownPace(race, r, pen = true) {
  const ph = r.ph, E = race.track.E[race.track.idx(race.D)];
  return ph.cs * (1 - (pen ? r.csPen ?? 0 : 0)) / Math.max(0.05, 1 - (ph.dprime + (ph.kick ?? 0)) / E);
}

/** Who, and at what pace: settled once, as the race is made. No dice but its own. @param {Race} race @returns {EasyRace | null} */
export function easyOf(race) {
  if (race.easy !== undefined) return race.easy;
  const plan = race.cfg?.easy;
  return (race.easy = plan && !race.relay && !race.cuts && race.D >= 1500 ? settle(race, plan) : null);
}
/** how far they let someone get away first, m @param {Race} race @param {RNG} rng */
function rope(race, rng) {
  if (race.D < 2500) return rng.range(18, 38);
  return race.course.track ? rng.range(75, 165) : rng.range(50, 120);
}
/** @param {Race} race @param {EasyPlan} plan @returns {EasyRace | null} */
function settle(race, plan) {
  const own = new Map(race.runners.map((r) => [r, ownPace(race, r, false)])), at = (/** @type {Runner} */ r) => own.get(r) ?? 0;
  const rng = new RNG(plan.s), X = /** @type {EasyRace} */ ({ k: plan.k, who: [], by: new Map(), slow: null, told: false, away: null, plan: null, wait: rng.range(0.95, 1.4) });
  const free = race.runners.filter((r) => !r.isPlayer && r.ath.id !== 'me' && r.teamId !== plan.no).sort((a, b) => at(b) - at(a));
  if (free.length < 2) return null;
  const lim = rope(race, rng), trk = !!race.course.track;
  if (plan.k === 'final') {
    // (easy for the eighth best, or for the third in a field that strings out)
    const top = race.runners.map(at).sort((a, b) => b - a), ref = Math.max(top[Math.min(7, top.length - 1)], (top[2] ?? 0) * 0.98);
    X.plan = { pace: ref * (race.D > 2500 ? rng.range(0.93, 0.965) : rng.range(0.87, 0.94)), go: Math.min(race.D * 0.4, rng.range(450, 900)), lim, off: false };
    X.who = race.runners.filter((r) => !r.isPlayer);
    return X;
  }
  const k = pickWho(X, free, at, rng), pace = Math.min(...X.who.map(at)) * k;
  for (const r of X.who) X.by.set(r, { pace, go: trk ? rng.range(350, 700) : rng.range(500, 1000), lim, off: false });
  return X;
}
/** Who it is, and how much of their own best pace they run. A team with nobody near each other, or a best runner with nobody near
 * them, is one runner on a tempo. @param {EasyRace} X @param {Runner[]} free the best first @param {(r: Runner) => number} at @param {RNG} rng */
function pickWho(X, free, at, rng) {
  if (X.k === 'team') {
    const team = together(free, at, rng);
    if (team) { X.who = team; return rng.range(0.955, 0.98); }
  } else if (X.k === 'sit') {
    X.who = free.slice(0, rng.chance(0.35) ? 3 : 2).filter((r) => at(r) > at(free[0]) * 0.965);
    if (X.who.length > 1) return rng.range(0.92, 0.965);
  }
  X.k = 'tempo'; X.who = [free[rng.chance(0.65) ? 0 : 1]];
  return rng.range(0.92, 0.955);
}
/** One of the best teams here, those of it who are near each other. @param {Runner[]} free the best first @param {(r: Runner) => number} at @param {RNG} rng */
function together(free, at, rng) {
  /** @type {Map<string, Runner[]>} */ const by = new Map();
  for (const r of free) { const l = by.get(r.teamId) ?? []; l.push(r); by.set(r.teamId, l); }
  const teams = [...by.values()].map((l) => l.filter((r) => at(r) > at(l[0]) * 0.945)).filter((l) => l.length >= 3)
    .sort((a, b) => at(b[2]) - at(a[2]));
  return teams.length ? teams[rng.int(0, Math.min(2, teams.length - 1))] : null;
}

/** Are they in it to run and not to race? (not those who sit and kick: they are there to win) @param {Race} race @param {Runner | null | undefined} r */
export const isTempo = (race, r) => { const X = r ? easyOf(race) : null; return !!X && !!r && (X.k === 'tempo' || X.k === 'team') && X.by.has(r); };
/** The teams running it as a tempo together: their score says nothing of them. @param {Race} race @returns {Set<string>} */
export const tempoTeams = (race) => { const X = easyOf(race); return new Set(X?.k === 'team' ? X.who.map((r) => r.teamId) : []); };

/** What this runner does here, if anything. A final's is anyone the computer runs, but one told to run evenly or from the front.
 * @param {Race} race @param {EasyRace} X @param {Runner} r */
function mine(race, X, r) {
  const had = X.by.get(r);
  if (had || !X.plan) return had ?? null;
  const own = r.isPlayer || r.ath.id === 'me' || r.teamId === /** @type {EasyPlan} */ (race.cfg.easy).no;
  if (own && (r.tactic === 'front' || r.tactic === 'even')) return null;
  const e = { ...X.plan, pace: Math.min(X.plan.pace, ownPace(race, r) * 0.985), go: X.plan.go * (1 + 0.12 * (r.laneBias - 0.5)) };
  X.by.set(r, e);
  return e;
}
/**
 * The pace of someone taking it easy, as the race's own decision gives it (critical speed's kind: before the ground's cost),
 * or what they'd do anyway when they are racing like anyone. @param {Race} race @param {Runner} r @param {number} dRem @param {number} tgt
 */
export function easyPace(race, r, dRem, tgt) {
  const X = easyOf(race);
  const e = X && mine(race, X, r);
  if (!X || !e || (r.order && race.t < r.order.until && r.order.type !== 'settle')) return tgt;
  // (a full tank and 600 m to go: flat out they'd run a last lap nobody has run. A long drive, and all of it in the last 100 m)
  if (e.off) return race.course.track && dRem > 100 ? Math.min(tgt, drive(race, r)) : tgt;
  if (r.s < 60) return Math.min(r.ph.vmax, e.pace * 1.04);
  if (X.k === 'tempo') return e.pace;
  if (X.k === 'team') return withTeam(X, r, e.pace);
  // (with someone away in front they may each wait for another to go first, or go sooner)
  if (dRem < (X.away ? e.go * X.wait : e.go)) { e.off = true; note(race, X, r); return tgt; }
  return sitIn(race, X, r, e);
}
/** @param {Race} race @param {Runner} r */
const drive = (race, r) => r.ph.cs + (r.ph.vmax - r.ph.cs) * (race.D > 3500 ? DRIVE_LONG : DRIVE);
/** A team together: whoever has dropped a few meters closes them, whoever has got ahead waits. @param {EasyRace} X @param {Runner} r @param {number} pace */
function withTeam(X, r, pace) {
  let front = r.s, n = 0, sum = 0;
  for (const q of X.who) if (!q.done && !q.fall) { front = Math.max(front, q.s); sum += q.s; n++; }
  const back = front - r.s, over = n ? r.s - sum / n : 0;
  if (back > 2.5) return pace * (1 + clamp((back - 2.5) * 0.008, 0, 0.05));
  return over > 1.5 ? pace * (1 - clamp((over - 1.5) * 0.01, 0, 0.03)) : pace;
}
/**
 * Waiting for the kick: easily, or on the shoulder of someone who'll lead at a pace that isn't hard. Someone who really goes is let
 * go, until they have the few meters that is thought to be safe. @param {Race} race @param {EasyRace} X @param {Runner} r @param {Easy} e
 */
function sitIn(race, X, r, e) {
  const a = race.order.find((q) => !q.done), gap = a ? a.s - r.s : 0;
  if (!a || a === r || gap < 0.8) return e.pace;
  const other = X.by.get(a);
  if (other) { // (one of their own: when they go, so does everyone, a moment late)
    if (other.off && gap > 5) { e.off = true; note(race, X, r); }
    return e.pace;
  }
  // (too far now: they pick it up, but nobody will spend what it takes to bring them all the way back until it's time to kick)
  if (gap > e.lim || e.up) { e.up = true; X.away ??= a; note(race, X, r); return Math.max(e.pace, ownPace(race, r) * 0.99); }
  const fair = X.k === 'final' ? e.pace * 1.012 : ownPace(race, r) * 0.95, need = (a.es >= 0 ? a.es : a.vEq) * (gap > 3 ? 1.02 : 1);
  return clamp(need, e.pace, Math.max(e.pace, fair));
}
/** how slow it had been when it broke up: once, for the results @param {Race} race @param {EasyRace} X @param {Runner} r */
function note(race, X, r) { X.slow ??= { m: Math.max(0, r.s), t: race.t }; }

// --- what is said of it --------------------------------------------------------------------
/** Before the gun, who isn't here to race: a tempo is no secret (a slow race is, until it's slow). @param {Race} race @param {Runner} r */
export const tempoWord = (race, r) => { if (!isTempo(race, r)) return ''; return easyOf(race)?.k === 'team' ? 'a tempo with the team' : 'only a tempo today'; };

/** One line in the race, once it can be seen. @param {Race} race */
export function easyCall(race) {
  const X = easyOf(race), L = race.leader;
  if (!X || X.told || L.s < (race.course.track ? 380 : 800)) return;
  const k = X.k, w = X.who[0], near = X.who.filter((r) => L.s - r.s < 40);
  if (k === 'sit' && !near.length && L.s < race.D * 0.6) return; // (not where anyone can see them yet)
  X.told = true;
  race.log(k === 'sit' || k === 'final' ? slowCall(X, L, near) : tempoCall(X, w), 'move', w);
}
/** @param {EasyRace} X @param {Runner} L in front @param {Runner[]} near those who wait, near enough to see */
function slowCall(X, L, near) {
  if (X.by.has(L)) return "It's slow up front: nobody wants the lead.";
  if (X.k === 'final') return "It's slow behind the leader: nobody wants to chase yet.";
  const who = near.length ? near : X.who;
  return `${list(who.map((r) => shortName(r.ath)))} ${who.length > 1 ? 'are sitting in and look' : 'is sitting in and looks'} easy.`;
}
/** @param {EasyRace} X @param {Runner} w */
const tempoCall = (X, w) => (X.k === 'team' ? `It's a tempo day for ${w.team?.name ?? 'one team'}. They're running it together.`
  : `${shortName(w.ath)} looks easy in ${ordinal(w.curPlace)}. It's only a tempo today.`);

/** After it, for the results: what kind of race it was. @param {Race} race @returns {string | null} */
export function easyLine(race) {
  const X = easyOf(race), W = race.results().at(0)?.r;
  if (!X || !W) return null;
  const w = X.who[0];
  if (X.k === 'tempo') return w.time == null ? null : `${shortName(w.ath)} ran it as a tempo and was ${ordinal(w.place)}.`;
  if (X.k === 'team') return `${w.team?.name ?? 'One team'} ran it together as a tempo.`;
  return X.slow ? slowLine(race, X, W) : null;
}
/** @param {Race} race @param {EasyRace} X @param {Runner} W who won */
function slowLine(race, X, W) {
  if (X.away === W) return W === race.player ? 'They let you go early and never got you back.' : `${shortName(W.ath)} went early in a slow race and was let go.`;
  const m = halfway(race), t = race.passT[Math.floor(m / 5)], at = race.course.track ? `${m} m` : `${m / 1000} km`;
  const how = t > 0 ? `${at} in ${fmtTime(t, 1)}, and then a kick` : 'a slow start and then a kick';
  return X.k === 'final' ? `Nobody would lead: ${how}.` : `${list(X.who.map((r) => shortName(r.ath)))} sat in and waited: ${how}.`;
}
/** where a slow race shows, about halfway: 800 m of a mile, 3000 m of a 5000 @param {Race} race */
function halfway({ D, course }) {
  if (!course.track) return Math.max(1, Math.round(D / 2000)) * 1000;
  return [[2000, 800], [4000, 1600], [8000, 3000]].find(([to]) => D < to)?.[1] ?? 5000;
}
