// The end of a running career: a last season said out loud before it's run, and the page that stays when the save has
// gone. A page is a few kilobytes (every result, the honors, the records), in the list all finished careers share (pastStore.js).
import { fmtTime, ordinal, hashStr, list } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { eventName } from '../data/courses.js';
import { markOf, markText } from '../data/marks.js';
import { careerHonors, honorText } from './awards.js';
import { programById } from './programs.js';
import { allPast, dropPast, keepPast } from './pastStore.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Result} Result */
/** @typedef {'hs' | 'college' | 'pro'} Tier */
/** @typedef {{ when: string, meet: string, t: string }} Moment a race worth remembering, in words */
/**
 * @typedef {[number, number, number, number | string, number, number | null, number, number | null]} Row
 *   season, level (0 high school, 1 college, 2 pro), meet (its place in `meets`), track event (0: cross country, a word: a relay), meters, place, of, time
 * @typedef {{ v: 1, id: string, at: number, first: string, last: string, sex: 'M' | 'F', team: string, color: string, path: string[], seasons: number,
 *   races: number, wins: number, titles: number, peak: number, end: Moment | null, said: boolean, came: string, moments: Moment[],
 *   trophies: [string, number, number][], honors: [string, number][], prs: [number, number, string, number][],
 *   met: [string, string, number, number][], meets: string[], res: Row[], cut?: boolean, tf?: 1 }} Past
 *   trophies: label, place, season. prs: event, time, meet, season. met: a runner you raced, their team, your wins, your losses. tf: sprints, jumps, throws or multis, where not everything is a race
 */

const TIERS = /** @type {const} */ (['hs', 'college', 'pro']);
export const LEVELS = ['High school', 'College', 'Pro'];
/** the last season anyone gets: you turn 36 after it */
const OLDEST = 35;

// --- the last season ------------------------------------------------------------
/** Is this the last season: said by you, or by your age? @param {Career} c */
export const isLast = (c) => c.tier === 'pro' && !c.over && (c.last === c.season || c.ath.age >= OLDEST);
/** Can you still take it back? @param {Career} c */
export const canUnsay = (c) => isLast(c) && c.ath.age < OLDEST && !c.phase;
/** @param {Career} c */
export const canSay = (c) => c.tier === 'pro' && !c.over && !c.phase && !isLast(c);
/** @param {Career} c */
export function sayLast(c) { if (!canSay(c)) return false; c.last = c.season; return true; }
/** @param {Career} c */
export function unsay(c) { if (!canUnsay(c)) return false; delete c.last; return true; }

/** The old teammates who come to watch: the ones the save still knows. @param {Career} c */
export function whoCame(c) {
  const hs = c.from?.mate ? [`${c.from.mate.first} ${c.from.mate.last}`] : [];
  const col = (c.byes?.list ?? []).slice(0, 3).map((b) => b.nm).filter(Boolean), school = programById(c.prog)?.name;
  const from = [hs.length ? `${hs[0]} from ${c.from?.name}` : '', col.length ? `${list(col)}${school ? ` from ${school}` : ''}` : ''].filter(Boolean);
  if (!from.length) return '';
  return hs.length + col.length > 1 ? `${from.join(', and ')} came to watch.` : `${from[0]} came to watch.`;
}
/** Is this meet the last one there will be, and of what? '' when it isn't. @param {Career} c @param {{ key: string } | null | undefined} meet @param {boolean} more a later meet this part of the season */
export function lastRace(c, meet, more) {
  if (!meet || more || !isLast(c)) return '';
  if (c.part !== 'track') return 'Your last cross country race';
  return c.track?.season === 'indoor' ? 'Your last indoor meet' : 'Your last track meet';
}
/** Who is there for the very last race of all, the last meet of the last spring: the one before it, or indoors, isn't it. @param {Career} c */
export const watching = (c) => (c.part === 'track' && c.track?.season !== 'indoor' ? whoCame(c) : '');

// --- the page that stays -----------------------------------------------------------
/** @param {Result} h */
const when = (h) => `${LEVELS[TIERS.indexOf(/** @type {Tier} */ (h.tier))] ?? ''}, year ${h.year ?? 1}`;
/** @param {Result} h */
const what = (h) => `${h.meet}${h.track && h.event ? `, ${eventName(h.event)}` : ''}`;
/** @param {Result} h @param {string} t @returns {Moment} */
const moment = (h, t) => ({ when: when(h), meet: what(h), t });
/** how big a win is, by the meet @type {Record<string, number>} */
const BIG = { worlds: 100, nationals: 90, tncaa: 90, incaa: 85, trials: 80, tusa: 80, iusa: 75, tnats: 80, inbni: 75, inbgp: 75, euro: 75, parliament: 70, regional: 60, tregional: 60, state: 60, tstate: 60, conf: 50, tconf: 50, iconf: 45 };
/** @param {Result} h */
const big = (h) => (BIG[h.key] ?? 10) + ({ hs: 0, college: 20, pro: 30 }[h.tier] ?? 0);
const MOST = 5;
/** Up to five races to remember, oldest first, all of them from the results. @param {Career} c @returns {Moment[]} */
export function moments(c) {
  const h = c.history.filter((x) => Number(x.place) > 0 && Number(rowMark(x)) > 0 && !x.relay), won = h.filter((x) => x.place === 1);
  const at = (/** @type {Result} */ x) => `${ordinal(Number(x.place))} of ${x.of}`;
  /** @type {[Result | undefined, (x: Result) => string][]} */
  const picks = [
    [[...won].sort((a, b) => big(b) - big(a) || b.of - a.of)[0], (x) => `Your biggest win, ahead of ${x.of - 1}.`],
    [h.filter((x) => x.key === 'worlds').sort((a, b) => Number(a.place) - Number(b.place))[0], (x) => `${at(x)}, your best at the World Championships.`],
    [h.filter((x) => x.rating).sort((a, b) => (b.rating?.pts ?? 0) - (a.rating?.pts ?? 0))[0], (x) => `${at(x)} in ${fmtTime(Number(x.time), x.track ? 2 : 1)}, your best race by the ratings (${x.rating?.pts}).`],
    [won[0], () => 'Your first win.'],
    [h.filter((x) => x.place === 2 && Number(x.time) > 0 && Number(x.win) > 0 && Number(x.time) - Number(x.win) < 2).sort((a, b) => (Number(a.time) - Number(a.win)) - (Number(b.time) - Number(b.win)))[0],
      (x) => `2nd, by ${Math.max(0.01, Number(x.time) - Number(x.win)).toFixed(x.track ? 2 : 1)} s.`],
    [h[0], (x) => `${at(x)} in your first ${c.grp ? 'meet' : 'race'}.`],
  ];
  /** @type {Map<Result, string>} */
  const got = new Map();
  for (const [x, say] of picks) if (x && !got.has(x) && got.size < MOST) got.set(x, say(x));
  return h.flatMap((x) => { const t = got.get(x); return t ? [moment(x, t)] : []; });
}

/** A result's mark: a time, or for a jump, a throw or a multi its millimeters or points. @param {Result} x */
const rowMark = (x) => (x.track ? markOf(x.event ?? 0, x) : x.time);

/** What's kept of a career. @param {Career} c @param {number} [now] @returns {Past} */
export function pastOf(c, now = Date.now()) {
  const raced = c.history.filter((x) => x.place), end = raced[raced.length - 1], lastOne = c.history[c.history.length - 1], meets = [...new Set(c.history.map((x) => x.meet))];
  const cut = (/** @type {number | null | undefined} */ t) => (t ? Math.round(t * 100) / 100 : null);
  const a = /** @type {import('./career.js').Attrs} */ (Object.fromEntries(Object.entries(c.ath.a).map(([k, v]) => [k, Math.round(v)])));
  return {
    v: 1, id: hashStr(`${c.seed}:${fullName(c.ath)}`).toString(36), at: now, first: c.ath.first, last: c.ath.last, sex: c.sex, team: c.team.name, color: c.team.colors[0],
    path: [...new Set([c.from?.name, c.prog ? programById(c.prog)?.name : null, c.tier === 'pro' || !c.from ? c.team.name : null].filter((x) => !!x).map(String))],
    seasons: c.season, races: raced.length, wins: raced.filter((x) => x.place === 1).length, titles: c.trophies.filter((t) => t.place === 1 && !/^US team/.test(t.label)).length, peak: Math.max(c.peak ?? 0, c.grp ? 0 : ovr(a)),
    end: end ? moment(end, `${ordinal(Number(end.place))} of ${end.of}${rowMark(end) && c.grp ? `, ${markText(end.event ?? 0, rowMark(end), { tier: end.tier })}` : ''}${end.time && !c.grp ? ` in ${fmtTime(end.time, end.track ? 2 : 1)}` : ''}.`) : null,
    said: isLast(c), came: isLast(c) && lastOne?.place && lastOne.track && !lastOne.indoor ? whoCame(c) : '', moments: moments(c),
    trophies: c.trophies.map((t) => [t.label, t.place, t.s]), honors: careerHonors(c).map((x) => [honorText(x), x.s]),
    prs: Object.entries(c.track?.prs ?? {}).flatMap(([ev, p]) => (p ? [/** @type {[number, number, string, number]} */ ([Number(ev), Number(cut(markOf(ev, p))), p.meet, p.s])] : [])),
    met: Object.values(c.h2h).flatMap((x) => (x?.nm && x.w + x.l > 2 ? [/** @type {[string, string, number, number]} */ ([x.nm, x.tm ?? '', x.w, x.l])] : [])).sort((x, y) => y[2] + y[3] - x[2] - x[3]).slice(0, 8),
    ...(c.grp ? { tf: /** @type {const} */ (1) } : {}), meets, res: c.history.map((x) => [x.s, Math.max(0, TIERS.indexOf(/** @type {Tier} */ (x.tier))), meets.indexOf(x.meet), x.track ? x.event ?? 0 : 0, Math.round(x.dist ?? 0), x.place ?? null, x.of ?? 0, cut(rowMark(x))]),
  };
}

/** @param {any} p */
const ok = (p) => !!p && typeof p === 'object' && typeof p.id === 'string' && typeof p.last === 'string' && ['path', 'moments', 'trophies', 'honors', 'prs', 'met', 'meets', 'res'].every((k) => Array.isArray(p[k]));
/** The runners kept, latest first. @returns {Past[]} */
export const pastRunners = () => /** @type {any[]} */ (allPast()).filter(ok);
/** @param {string} id */
export const pastRunner = (id) => pastRunners().find((p) => p.id === id) ?? null;
/** Keep a career's page (the same career again takes its own place). @param {Career} c @returns {{ past: Past, kept: boolean }} */
export function keepRunner(c) {
  const past = pastOf(c);
  return { past, kept: keepPast(past) };
}
/** has this career run anything? @param {{ history: { place?: number | null }[] }} c */
export const hasRaced = (c) => c.history.some((h) => h.place);
/** The page of a career whose save is deleted before its end. @param {Career} c */
export const keepCareer = (c) => hasRaced(c) && keepRunner(c).kept;
/** @param {string} id */
export const dropRunner = (id) => dropPast(id);
/** The line under a runner's name. @param {Past} p */
export const pastLine = (p) => [[p.seasons, 'season'], [p.races, p.tf ? 'event' : 'race'], [p.wins, 'win'], [p.titles, 'title']].map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(', ') + `. At their best: ${p.peak} OVR.`;
