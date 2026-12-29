// A college coach who came to your race tells you what they saw: how you ran it, from the race itself, and whether it helped you.
// Who is coming is decided the week before (recruiting.js, watchCall).

import { clamp, fmtTime, hashStr, ordinal } from '../util.js';
import { fullName, ovr } from '../sim/athlete.js';
import { programById } from './programs.js';
import { coachSays, ensureRecruit, moved, post, wantScore } from './recruiting.js';
import { isTempo } from '../sim/easyRace.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {{ k: string, d: number, t: string[] }} Seen what they saw: its kind, what it's worth to them, and ways to say it */
/** @typedef {{ runners: Runner[], splitAt: number[], D: number, course: { track?: boolean } }} RaceLike */

/** the most one race does for you, up and down */
const UP = 9, DOWN = -7;
/** things that say the same, or that nobody would say in one breath @type {string[][]} */
const SAME = [['out', 'up', 'even', 'front', 'back'], ['kick', 'kicked', 'left'], ['beat', 'lost'], ['win', 'far']];

/** @param {RaceLike} race @param {number} i */
const at = (race, i) => (race.course.track ? 'the first lap' : `${Math.round(race.splitAt[i] / 1000)}K`);

/** Someone else of yours in the race: a rival, or a runner near your place good enough for them. @param {Career} c @param {RaceLike} race @param {Runner} P @param {number} want @param {string} pid */
function alsoAfter(c, race, P, want, pid) {
  const riv = new Set((c.rivals ?? []).filter((x) => !x.commit || x.commit === pid).map((x) => x.ath.id));
  return race.runners.filter((r) => r !== P && r.time != null && r.teamId !== P.teamId && !isTempo(/** @type {any} */ (race), r) && Math.abs(r.place - P.place) <= Math.max(5, race.runners.length * 0.06) && ovr(r.ath.a) + 9 >= want && ovr(r.ath.a) - 9 <= want)
    .sort((a, b) => +riv.has(b.ath.id) - +riv.has(a.ath.id) || Math.abs(a.place - P.place) - Math.abs(b.place - P.place)).at(0) ?? null;
}

/**
 * What there was to see in your race, all of it true, the most telling first.
 * @param {Career} c @param {RaceLike} race @param {Runner} P @param {string} pid whose coach @returns {Seen[]}
 */
export function seen(c, race, P, pid) {
  /** @type {Seen[]} */ const out = [];
  const say = (/** @type {string} */ k, /** @type {number} */ d, /** @type {string[]} */ ...t) => { out.push({ k, d, t }); };
  const n = race.runners.length, kp = P.kmPlace, T = P.tally, p = P.place, th = ordinal(p), first = kp[0], last = kp.findLast((_, i) => race.splitAt[i] < race.D - 150);
  const big = Math.max(4, Math.round(n * 0.08)), few = Math.max(2, Math.round(n * 0.02)), at0 = first ? at(race, 0) : '', p0 = ordinal(first ?? 0);
  const p1 = programById(pid), want = p1 ? wantScore(c, p1) : 0;
  const exp = 1 + race.runners.filter((r) => r !== P && r.ph.cs > P.ph.cs && !isTempo(/** @type {any} */ (race), r)).length;
  if (p === 1) say('win', 4, 'You won it. That\'s what I came to see.', 'You won, and you knew how to.', 'First. There isn\'t much for me to add.');
  if (first) {
    if (P.bonks || first - p <= -big) {
      say('out', P.bonks ? -4 : -3, `You were ${p0} after ${at0} and ${th} at the end. You went out too fast.`, `${p0} after ${at0} was too much, and you paid for it with ${th}.`, `You started as if it were the finish. You were ${p0} after ${at0}, then ${th}.`);
    } else if (first - p >= big) say('up', 4, `You were ${p0} after ${at0} and ${th} at the end. I like how you move up.`, `You passed ${first - p} people after ${at0}. You were patient.`, `${p0} after ${at0}, ${th} at the line. You raced the whole way.`);
    else if (kp.length >= 3 && kp.every((x) => x <= 3) && p <= 3) say('front', 3, 'You ran at the front all day and stayed there.', `You were never out of the top three. That takes nerve.`);
    else if (kp.length >= 3 && Math.max(...kp) - Math.min(...kp) <= Math.max(3, few * 2) && p <= n * 0.4) say('even', 1.5, `You ran it evenly, around ${th} the whole way.`, `You found your place by ${at0} and held it.`);
    else if (first > n * 0.6 && p > n * 0.5 && exp < n * 0.4) say('back', -2, `You were ${p0} after ${at0}. You can't give people that much of a start.`, `You started at the back, and it was too late by the time you moved.`);
  }
  if (last && T?.kickAt != null && last - p >= few) say('kick', 3, `You passed ${last - p} in the finish. You can kick.`, `You were ${ordinal(last)} with the finish to come, and ${th} at the line. Good kick.`);
  else if (last && p - last >= few && !P.bonks) say('kicked', -2, `${p - last} people passed you in the finish. We'd work on that.`, `You were ${ordinal(last)} coming into the finish and lost ${p - last} places.`);
  else if ((T?.wEnd ?? 0) > 0.3 && p > 1) say('left', -1.5, 'You had plenty left at the line. Use it next time.', 'You finished too fresh. I\'d like to see you hurt a bit more.');
  const o = alsoAfter(c, race, P, want, pid);
  if (o) {
    const won = p < o.place, gap = Math.abs(Number(o.time) - Number(P.time)), nm = `${fullName(o.ath)} of ${o.team?.name ?? 'another school'}`, by = gap < 60 ? `${gap.toFixed(1)} s` : fmtTime(gap), him = c.sex === 'F' ? 'her' : 'him';
    if (won) say('beat', 3, `You beat ${nm} by ${by}. We're recruiting ${him} too.`, `I also came for ${nm}, and you beat ${him} by ${by}.`);
    else say('lost', -1, `${nm} beat you by ${by}. We're recruiting ${him} too.`, `I also came for ${nm}, who had ${by} on you.`);
  }
  if ((T?.pack.length ?? 0) > 0 && !race.course.track) say('pack', 2, 'You brought your teammates along. Coaches notice that.', 'You ran for your team out there, and I saw it.');
  if (P.falls) say('fell', p <= exp ? 2.5 : 0, 'You went down, got up and kept racing.', 'You fell and still got to the line. That says something.');
  if ((T?.box ?? 0) >= 3) say('box', -1, `You got boxed in and lost about ${Math.round(T?.box ?? 0)} seconds. That can be learned.`);
  if (p - exp > Math.max(5, n * 0.15)) say('far', -2.5, 'I\'ve seen you run better than that.', 'That wasn\'t your day. I\'ll look at the next one.');
  else if (exp - p > Math.max(3, n * 0.08)) say('far', 2.5, 'You beat people who are faster than you on paper.', 'You ran better than I expected.');
  return out.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
}

/**
 * After a race: if a coach came to see you, what they say. At most two things, and the letter goes in your inbox.
 * @param {Career} c @param {RaceLike} race @param {{ key: string, name: string }} meet @returns {string[]}
 */
export function coachSaw(c, race, meet) {
  if (c.tier !== 'hs' || c.mp || c.coached || c.grp) return [];
  const r = ensureRecruit(c), e = r.eyes, P = race.runners.find((x) => x.ath.id === 'me'), p = e && programById(e.pid);
  if (!e || !p || e.key !== meet.key || e.s !== c.season || r.signed) return [];
  if (!P?.time) return [];
  delete r.eyes;
  const all = seen(c, race, P, p.id), a = all.at(0);
  if (!a) return [];
  const b = all.find((x) => x !== a && !SAME.some((s) => s.includes(a.k) && s.includes(x.k))), two = b ? [a, b] : [a];
  const pick = (/** @type {Seen} */ x) => x.t[hashStr(`${c.seed}:${c.season}:${meet.key}:${x.k}`) % x.t.length];
  const d = clamp(two.reduce((t, x) => t + x.d, 0), DOWN, UP), text = `${coachSays(c, p)}: "${two.map(pick).join(' ')}"`;
  moved(c, p.id, d);
  let how = ''; if (d >= 2) how = `${p.name} is more interested in you.`; else if (d <= -2) how = `${p.name} is less interested in you.`;
  post(c, { kind: 'call', pid: p.id, title: `${p.name} watched you`, text: `${text}${how ? ` ${how}` : ''}` });
  return [`${coachSays(c, p)} of ${p.name}: "${two.map(pick).join(' ')}"${how ? ` ${how}` : ''}`];
}
