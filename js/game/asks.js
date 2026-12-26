// People who ask something of you, and what comes of it later. Each answer costs something you can see, and comes
// back: at the next race, or a week or two on. (The questions about the week's work are in workouts.js, DECISIONS.)

import { RNG, fmtTime, ordinal } from '../util.js';
import { fullName, ovr } from '../sim/athlete.js';
import { liftEnd } from './training.js';

/** @typedef {import('./career.js').Athlete} Ath */
/** @typedef {import('./workouts.js').WCareer} WCareer */
/** @typedef {import('./workouts.js').Say} Say */
/** Something still to come: what about, whose, your answer, and the season and week (all told) it was given. `spot`: where
 * they stood on the team.
 * @typedef {{ k: 'lift' | 'rival' | 'easy' | 'owed' | 'fine', who: string, ch: string, s: number, at: number, spot?: number }} Later */
/** @typedef {{ order: { ath: { id: string } }[], runners: { ath: { id: string }, teamId?: string, csPen?: number }[],
 *   results: () => { r: { ath: { id: string }, teamId?: string, time?: number | null } }[] }} RaceLike */

/** what your company on a Thursday is worth to a teammate on the day; what it brings you when they do the same */
const LIFT = 0.012, PACED = 0.12;
/** a favor comes back this often a week, from the second week on */
const RETURN = 0.3;
/** a freshman you told the coach about thanks you for it this often */
const CAME_ROUND = 0.65;

/** @param {{ sex?: string }} c */
export const words = (c) => (c.sex === 'F' ? { he: 'she', He: 'She', him: 'her', his: 'her' } : { he: 'he', He: 'He', him: 'him', his: 'his' });

/** What's still to come. @param {WCareer} c @returns {Later[]} */
export function later(c) {
  const w = /** @type {{ later?: Later[] }} */ (c.wk ??= {});
  return (w.later = Array.isArray(w.later) ? w.later.filter((x) => x && x.s === c.season) : []);
}
/** @param {WCareer} c @param {Later['k']} k @param {string | undefined} who @param {string} ch @param {number} [spot] */
export function remember(c, k, who, ch, spot) {
  if (who) later(c).push({ k, who, ch, s: c.season, at: c.weeks ?? 0, ...(spot ? { spot } : {}) });
}
/** @param {WCareer} c @param {string | undefined} id */
export const mateOf = (c, id) => (c.mates ?? []).find((m) => m.id === id);
/** Where a runner stands on the team, by rating. @param {WCareer} c @param {Ath} m */
export const spotOf = (c, m) => 1 + [c.ath, ...(c.mates ?? [])].filter((x) => x !== m && !(x.injury > 0) && ovr(x.a) > ovr(m.a)).length;

/** A teammate at the back of the scoring who races with you this week or next. @param {WCareer} c @param {string[]} [racing] who's in that race */
export function dropped(c, racing) {
  if (c.part === 'track' || ![0, 1].some((i) => c.sched[c.wi + i]?.type === 'meet')) return undefined;
  const list = (c.mates ?? []).filter((m) => { const s = spotOf(c, m); return !(m.injury > 0) && s >= 4 && s <= 7 && (!racing || racing.includes(m.id)); });
  return list[(c.seed + c.season * 7 + c.wi) % (list.length || 1)]?.id;
}
/** A freshman who isn't you. @param {WCareer} c */
export const freshman = (c) => (c.mates ?? []).find((m) => m.yr === 1 && !(m.injury > 0) && !later(c).some((x) => x.who === m.id))?.id;
/** @param {WCareer} c */
export const nearRival = (c) => (c.tier === 'hs' ? c.rivals?.[(c.seed + c.season + c.wi) % c.rivals.length]?.ath.id : undefined);

/** A week has gone by: what comes back. @param {WCareer} c @param {Say} say */
export function askWeek(c, say) {
  const list = later(c), now = c.weeks ?? 0, W = words(c);
  if (!list.length) return;
  const rng = new RNG((c.seed || 1) + c.season * 613 + c.wi * 97 + 11);
  // (put in the record as it is: the week being trained holds on to it, and a new one lost what it wrote after this)
  const left = list.filter((x) => {
    const m = mateOf(c, x.who), n = now - x.at;
    if (x.k === 'fine') {
      if (n < 1) return true;
      if (c.ath.body?.flare || c.ath.injury > 0) say('Coach remembers you said your legs were fine.', 'bad');
      else if (c.ath.fatigue > 0.8) say('Your legs are still heavy from last week, and Coach can tell.');
      else { c.ath.morale += 0.01; say('Your legs got over last week\'s two sessions, and Coach is happy.', 'good'); }
      return false;
    }
    if (x.k === 'lift' || x.k === 'rival') return n < 4; // (for the race: see askRace)
    if (!m || m.injury > 0) return false;
    if (x.k === 'owed') {
      if (n < 2 || !rng.chance(RETURN) || c.ath.injury > 0) return true;
      liftEnd(c.ath, PACED); c.ath.morale += 0.02;
      say(`${fullName(m)} took you through Tuesday's session, the way you did for ${W.him}. Endurance +${PACED.toFixed(1)}.`, 'good');
      return false;
    }
    if (n < 2) return true;
    if (x.ch === 'tell') {
      m.a.end = Math.min(99, m.a.end + 0.8);
      if (rng.chance(CAME_ROUND)) {
        say(`${fullName(m)} has settled down and is running well. ${W.He} thanked you, and you run the easy days together now, properly easy.`, 'good');
        c.ath.morale += 0.08; c.ath.fatigue = Math.max(0, c.ath.fatigue - 0.05);
      } else say(`${fullName(m)} has settled down and is running well, but still isn't talking to you.`);
    } else if (rng.chance(0.55)) {
      m.injury = 3;
      say(`${fullName(m)} is hurt, three weeks out. ${W.He} never slowed down on the easy days, and you never said anything.`, 'bad');
      c.ath.morale -= 0.05;
    } else {
      m.a.end = Math.min(99, m.a.end + 1.8);
      say(`${fullName(m)} is flying. All those quick easy days did ${W.him} good.`, 'good');
      c.ath.morale += 0.02;
    }
    return false;
  });
  /** @type {{ later?: Later[] }} */ (c.wk).later = left;
}

/** Before a race: a teammate you ran with goes better. @template {RaceLike} R @param {WCareer} c @param {R} race @returns {R} */
export function askLift(c, race) {
  for (const x of c.wk ? later(c) : []) {
    const r = x.k === 'lift' && x.ch === 'with' ? race.runners.find((y) => y.ath.id === x.who) : null;
    if (r) r.csPen = (r.csPen ?? 0) - LIFT;
  }
  return race;
}
/** After a race: how they went, in lines for the report. @param {WCareer} c @param {RaceLike} race @returns {string[]} */
export function askRace(c, race) {
  const list = later(c), W = words(c);
  /** @type {string[]} */ const out = [];
  if (!list.length) return out;
  const res = race.results(), at = (/** @type {string} */ id) => res.findIndex((x) => x.r.ath.id === id);
  /** @type {Later[]} */ const keep = [];
  for (const x of list) {
    const i = x.k === 'lift' || x.k === 'rival' ? at(x.who) : -1, r = res[i]?.r;
    if (!r?.time) { keep.push(x); continue; }
    if (x.k === 'lift') {
      const m = mateOf(c, x.who);
      if (!m) continue;
      const p = 1 + res.slice(0, i).filter((y) => y.r.teamId === r.teamId).length, d = (x.spot ?? p) - p;
      const how = d > 0 ? `, up from ${ordinal(x.spot ?? p)}` : d < 0 ? `, down from ${ordinal(x.spot ?? p)}` : ', about where you\'d expect';
      out.push(`${fullName(m)} ran ${fmtTime(r.time, 0)} and was ${ordinal(p)} on the team${how}.${x.ch === 'with' ? ` ${W.He} says ${W.he} owes you one.` : ''}`);
      if (x.ch === 'with') keep.push({ k: 'owed', who: x.who, ch: '', s: c.season, at: c.weeks ?? 0 });
    } else {
      const rv = c.rivals?.find((y) => y.ath.id === x.who), me = at('me');
      if (!rv || me < 0) continue;
      const g = Math.abs((res[me].r.time ?? 0) - r.time).toFixed(1);
      out.push(`${fullName(rv.ath)} finished ${g} s ${i < me ? 'ahead of' : 'behind'} you, after that Sunday run together.`);
    }
  }
  /** @type {{ later?: Later[] }} */ (c.wk).later = keep;
  return out;
}
