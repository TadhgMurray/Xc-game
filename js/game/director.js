// Who the coach answers to (coach mode): the athletic director, or a pro club's sponsor. Each year they set the season's goal
// (manager.js) and two smaller ones that suit the program, ask how it's going in the middle of the year (inbox.js), and
// settle up at the end: money for what was met, less faith for what wasn't. A coach they believe in survives a bad year; one
// they've stopped believing in doesn't get another.

import { RNG, clamp, hashStr } from '../util.js';
import { teamChem } from './chemistry.js';
import { money } from './upgrades.js';
import { tidy } from './staff.js';
import * as PC from './proClub.js';

/** @typedef {import('./manager.js').Dynasty} Team */
/** @typedef {'conf' | 'front' | 'well' | 'save' | 'sign' | 'keep' | 'close' | 'podium' | 'team' | 'track'} AimKey */
/** @typedef {{ k: AimKey, n: number, key?: string, text: string, met?: boolean | null }} Aim n: the number in it; key: the meet's; met: once the year is over (null: it never came up) */
/** @typedef {{ s: number, trust: number, aims: Aim[], hurt: number, gone: number, asked?: boolean, said?: string, stake?: number, over?: boolean, last?: { s: number, lines: string[] } }} Boss
 *   trust: 0 to 100; hurt, gone: injuries and runners lost this year; said: the answer in the middle of the year; stake: what the year counts for; last: how last year went */

export const FIRST = 60;
/** @param {Team} d */
export const bossName = (d) => (d.tier === 'pro' ? 'Your sponsor' : 'Athletic director');
const MOODS = ['Looking for your replacement', 'Not happy with you', 'Keeping an eye on you', 'Happy with you', 'Right behind you'];
/** @param {number} t */
export const trustWord = (t) => MOODS[clamp(Math.floor(t / 20), 0, 4)];
/** @param {Team} d @returns {Boss | null} */
export const bossOf = (d) => (d.boss && typeof d.boss === 'object' && Array.isArray(d.boss.aims) ? d.boss : null);
const TH = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** @param {number} n */
export const word = (n) => TH[n] ?? String(n);

/** What could be asked of this program, the likeliest first. @param {Team} d @param {RNG} rng @param {{ conf: number, open: number }} o conf: where it's ranked in its conference @returns {Aim[]} */
function could(d, rng, o) {
  if (d.tier === 'pro') return PC.aims(d, rng).rest;
  /** @type {Aim[]} */
  const out = [], meets = d.sched.flatMap((e) => (e.type === 'meet' ? [e.meet] : [])), conf = meets.find((m) => m.key === 'conf'), hs = d.tier === 'hs';
  if (conf && d.goal.key !== 'conf') { const n = o.conf <= 1 ? 1 : clamp(o.conf, 2, 8); out.push({ k: 'conf', n, key: 'conf', text: n === 1 ? 'Win the conference meet.' : `Top ${word(n)} at the conference meet.` }); }
  if (conf) { const n = o.conf <= 1 ? 3 : o.conf <= 3 ? 5 : 10; out.push({ k: 'front', n, key: 'conf', text: `A runner in the top ${word(n)} at the conference meet.` }); }
  const well = Math.max(3, Math.round(d.roster.length * (hs ? 0.4 : 0.22)));
  out.push({ k: 'well', n: well, text: `No more than ${word(well)} injuries by the end of the year.` });
  const save = hs ? 1 : Math.max(15, Math.round((d.funds?.cash ?? 0) / 10) * 5); // (half of what there is now)
  out.push({ k: 'save', n: save, text: `Finish the year with ${money(save)} left in the budget.` });
  if (d.tier === 'college') { const n = clamp(Math.ceil(o.open / 2), 1, 3); if (o.open) out.push({ k: 'sign', n, text: `${n === 1 ? 'One recruit' : `${word(n).replace(/^./, (x) => x.toUpperCase())} recruits`} committed before the year is over.` }); }
  out.push({ k: 'keep', n: 0, text: 'Nobody quits.' });
  out.push({ k: 'close', n: 55, text: 'A team that gets along.' });
  return rng.shuffle(out);
}
/** A new year: the season's goal and two more. @param {Team} d @param {{ conf: number, open: number }} o @param {Aim[]} [given] a club's own, from its contract */
export function newYear(d, o, given) {
  if (d.within) return;
  const was = bossOf(d), rng = new RNG(hashStr(`${d.seed}:${d.season}:${d.team.id}:boss`)), hard = new Set(['conf', 'front', 'sign']);
  const all = could(d, rng, o), a = all.find((x) => hard.has(x.k)), aims = given ?? (a ? [a, ...all.filter((x) => !hard.has(x.k)).slice(0, 1)] : all.slice(0, 2));
  d.boss = { s: d.season, trust: was?.trust ?? FIRST, aims, hurt: 0, gone: 0, ...(was?.last ? { last: was.last } : {}) };
}
/** One of the smaller goals, for another. @param {Team} d @param {{ conf: number, open: number }} o */
export function swapAim(d, o) {
  const b = bossOf(d);
  if (!b?.aims.length) return null;
  const x = could(d, new RNG(hashStr(`${d.seed}:${d.season}:swap`)), o).find((y) => !b.aims.some((z) => z.k === y.k));
  if (x) b.aims[b.aims.length - 1] = x;
  return x ?? null;
}
/** After a week: who was hurt and who left. @param {Team} d @param {{ injuries: unknown[], quit: unknown[] }} rep */
export function bossWeek(d, rep) {
  const b = bossOf(d);
  if (b) { b.hurt += rep.injuries.length; b.gone += rep.quit.length; }
}
/** Is it met, as things stand? null: not settled yet (or it never came up). @param {Team} d @param {Aim} a @returns {boolean | null} */
export function metNow(d, a) {
  const b = bossOf(d), r = a.key ? d.results[`${d.season}:${a.key}`] : undefined;
  switch (a.k) {
    case 'conf': case 'team': return r ? !!r.teamPlace && r.teamPlace <= a.n : null;
    case 'front': return r ? !!r.top && r.top.place <= a.n : null;
    case 'well': return (b?.hurt ?? 0) <= a.n;
    case 'save': return (d.funds?.cash ?? 0) >= a.n;
    case 'sign': return (d.prospects ?? []).filter((p) => p.committed).length >= a.n;
    case 'keep': return !b?.gone;
    case 'close': return teamChem(d) >= a.n;
    default: { // (a club's: the best place any of its runners has had at the meet)
      const at = d.roster.flatMap((x) => (x.th ?? []).filter((h) => h.s === d.season && h.place && (a.key ?? '').split(' ').includes(String(h.key))).map((h) => Number(h.place)));
      return at.length ? Math.min(...at) <= a.n : null;
    }
  }
}
/** How the goals stand, for the page and the talk in the middle of the year. @param {Team} d @returns {{ text: string, now: string, ok: boolean | null, open?: boolean }[]} open: it can still change
 */
export function standing(d) {
  const b = bossOf(d), main = d.results[`${d.season}:${d.goal.key}`], mok = main ? !!main.teamPlace && main.teamPlace <= d.goal.place : null;
  const say = (/** @type {Aim} */ a, /** @type {boolean | null} */ ok) => {
    if (a.k === 'well') return `${b?.hurt ?? 0} so far`;
    if (a.k === 'save') return `${money(d.funds?.cash ?? 0)} now`;
    if (a.k === 'sign') return `${(d.prospects ?? []).filter((p) => p.committed).length} so far`;
    if (a.k === 'close' || a.k === 'keep') return ok ? 'So far, yes' : 'Not now';
    return ok === null ? 'Still to come' : ok ? 'Done' : 'Missed';
  };
  const own = d.tier === 'pro' ? [] : [{ text: d.goal.text, now: mok === null ? 'Still to come' : mok ? 'Done' : 'Missed', ok: mok }];
  return [...own, ...(b?.aims ?? []).map((a) => { const ok = metNow(d, a); return { text: a.text, now: say(a, ok), ok, open: a.k === 'sign' || a.k === 'close' || a.k === 'save' }; })];
}
/** Is the year going to plan? More than half of what can be told so far. @param {Team} d @param {number} rank where it's ranked now (0: not) */
export function onTrack(d, rank) {
  const S = standing(d).filter((x) => x.ok !== null), n = S.filter((x) => x.ok).length;
  return n * 2 >= S.length && (!d.preRank || (rank > 0 && rank <= d.preRank + 5));
}
/** An easier season's goal, in the same words. @param {Team} d @returns {boolean} */
export function ease(d) {
  if (d.tier === 'pro') return PC.easeAim(d);
  const g = d.goal, to = /** @type {Record<number, number>} */ ({ 1: 3, 3: 5, 4: 6, 5: 8, 8: 10, 10: 15 })[g.place];
  if (!to) return false;
  const text = g.text.replace(/^Win the /, `Top ${word(to)} at the `).replace(/^(Finish t|T)op \w+/, `$1op ${word(to)}`);
  if (text === g.text) return false;
  d.goal = { ...g, place: to, text };
  return true;
}
/** @param {Team} d @param {number} n */
export function trust(d, n) { const b = bossOf(d); if (b) b.trust = Math.round(clamp(b.trust + n, 0, 100)); }
/** What each smaller goal met is worth, thousands */
const PAID = { hs: 0.5, college: 6, pro: 15 };
/**
 * The year is over: each goal settled, and what follows. The season's goal's own money is in upgrades.js.
 * @param {Team} d @param {boolean} met the season's goal @param {{ cash: number }} f @returns {{ t: string, k?: string }[]}
 */
export function settle(d, met, f) {
  const b = bossOf(d);
  if (!b || b.s !== d.season || b.over) return [];
  b.over = true;
  const stake = b.stake ?? 1, honest = b.said === 'behind' ? 0.6 : b.said === 'bluff' ? 1.4 : 1;
  let sum = 0, up = (met ? 10 : -10 * honest) - (b.trust - FIRST) * 0.15; // (what was years ago counts for less)
  for (const a of b.aims) { a.met = metNow(d, a); if (a.met) { sum += PAID[d.tier]; up += 5; } else if (a.met === false) up -= 6 * honest; }
  if (d.tier === 'pro') up += b.aims[0]?.met ? -5 : 6 * honest; // (a club's first goal is the main one, counted above)
  const good = b.aims.filter((a) => a.met).length, of = b.aims.filter((a) => a.met !== null).length;
  sum = tidy(sum * stake); f.cash = tidy(f.cash + sum);
  trust(d, up * stake);
  const who = bossName(d), verdict = b.trust >= 80 ? `${who}: right behind you.` : b.trust < 20 ? `${who}: running out of patience.` : `${who}: ${trustWord(b.trust).toLowerCase()}.`;
  const lines = [...b.aims.map((a) => `${a.met === null ? 'Never came up' : a.met ? 'Met' : 'Missed'}: ${a.text}`), ...(sum ? [`${money(sum)} for ${good === of && of > 1 ? 'both' : 'what you met'}.`] : []), verdict];
  b.last = { s: d.season, lines };
  return lines.map((t) => ({ t, k: t.startsWith('Missed') ? 'bad' : t.startsWith('Met') ? 'good' : '' }));
}
/** They'd keep you through a bad year. @param {Team} d */
export const shielded = (d) => (bossOf(d)?.trust ?? 0) >= 80;
/** They've had enough, whatever the ranking says. @param {Team} d @param {boolean} met */
export const fedUp = (d, met) => { const b = bossOf(d); return !!b && !met && b.trust <= 12; };
