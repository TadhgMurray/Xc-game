// The award ceremony after a meet that matters: who is called up, how many at a time and in what order. The places honored are
// awards.js's own, and a state's number of medals (data/stateMedals.js); the drawing is render/ceremony.js, the card ui/ceremony.js.

import { STATE_MEDALS } from '../data/stateMedals.js';
import { schoolById, stateName } from './hsLeague.js';
import { honorsAt } from './awards.js';

/** @typedef {import('./career.js').Tier} Tier */
/** What a meet gives, put on its race as it is made. school: whose state a high school meet is in, unless it is a real state's own (st). champ: what that state calls this round's winner. small: a big invitational, its first three only.
 * only: the teams it is for, where others ran as guests
 * keep: the season its picture is kept with, as its row of the seasons page has it (ui/seasons.js); keeps: each player's own, by runner, in a race of several careers
 * @typedef {{ tier: Tier, key: string, school?: string, st?: string, champ?: string, small?: true, only?: string[], keep?: string, keeps?: Record<string, string> }} Award */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {{ runners: Runner[], results(): { place: number, r: Runner }[], teamScores(live?: boolean): { teamId: string, score: number, runners: { place: number, r: Runner }[] }[],
 *   scoring: { scorers: number, max: number }, course: { track?: unknown, id?: string }, meetName: string, cfg: { award?: Award | null, relay?: string } }} HonoredRace */
/** One call: places `from` to `to` (from the last of them), or a team. word: what they are called
 * @typedef {{ k: 'group' | 'one', from: number, to: number, word: string } | { k: 'team', place: number, word: string } | { k: 'all' }} Call */
/** @typedef {{ place: number, id: string, name: string, score: number, runners: Runner[], places: number[] }} HonoredTeam */
/** Where they stand and what they are given. stage: 'steps' a podium's 1-2-3, else a low flat one with all of them in a line; wood: how many get the NCAA's wooden trophy; wing: Nike Cross Nationals' winged one
 * @typedef {{ stage: 'steps' | 'line' | 'ncaa' | 'nxn', wood: number, wing: number }} Setting */
/** @typedef {{ n: number, who: Runner[], teams: HonoredTeam[], calls: Call[], title: string, head: string, set: Setting }} Ceremony who: those called up, the winner first */

/** meets held for their own sake, whose first three stand up */
const DL = ['tpre', 'tbislett', 'tnyc', 'tmonaco'];
/** how many are called up alone before the podium; more than so many come up in groups of as many first */
const ALONE = 10;
/** how many teams are called up, by the meet; two at any other championship that is scored */
const TEAMS = /** @type {Record<string, number>} */ ({ 'college nationals': 4, 'college regional': 1, 'hs nationals': 3, 'hs brooks': 0, conf: 1, worlds: 3 });
/** what the first is called */
const CHAMP = /** @type {Record<string, string>} */ ({ conf: 'Conference', state: 'State', tstate: 'State', istate: 'State', regional: 'Regional', nationals: 'National', trials: 'National', worlds: 'World', tusa: 'US', iusa: 'US',
  tnats: 'National', inbni: 'National', tncaa: 'National', incaa: 'National', tzurich: 'Diamond League', brooks: 'National' });

/**
 * What a meet gives, for its race: nothing at most of them. @param {Tier} tier @param {{ key: string, big?: boolean, champ?: string | null, st?: string }} meet
 * @param {string} [school] yours, at high school @returns {Award | null}
 */
export function awardOf(tier, meet, school) {
  const { key, st, champ } = meet, of = tier === 'hs' ? { ...(school ? { school } : {}), ...(st ? { st, ...(champ ? { champ } : {}) } : {}) } : key === 'conf' && champ === 'Regional' ? { champ } : {}; // (a junior college's region's meet can stand for its conference's)
  if (honorsAt(tier, key).length && !(tier === 'pro' && DL.includes(key))) return { tier, key, ...of };
  if (key === 'regional') return { tier, key, ...of };
  return meet.big || DL.includes(key) ? { tier, key, small: true } : null;
}
/** The same for a career's own meet. @param {'c' | 'd'} kind a runner's, a coach's @param {{ tier: Tier, team: { id: string }, seed: number, season: number }} c @param {{ key: string, big?: boolean, champ?: string | null, st?: string }} meet @param {string[] | null} [only] the teams whose runners are called up: a small conference's own */
export const awardFor = (kind, c, meet, only = null) => { const a = awardOf(c.tier, meet, c.team.id); return a && { ...a, ...(only ? { only } : {}), keep: `${kind}${c.seed}:${c.season}` }; };
/** The call its picture is of: a coach's team if it's called up, or your own moment. -1: none @param {Ceremony} c @param {Yours} y @param {boolean} coach */
export const photoCall = (c, y, coach) => yourCall(c, coach && c.teams.some((t) => t.id === y.team) ? { team: y.team } : y);
const AT_STATE = /^[ti]?state$/;
/** the state whose championship it is @param {Award} a */
const stateFor = (a) => (AT_STATE.test(a.key) ? a.st ?? (a.school ? schoolById(a.school)?.state : undefined) : undefined);
/** the places a state gives medals to, or the game's own number @param {string | undefined} st @param {boolean} track @param {number} usual */
export const stateMedals = (st, track, usual) => STATE_MEDALS[st ?? '']?.[track ? 1 : 0] || usual;

/** "All-American" of "NCAA All-American, first team" @param {string} label */
const plain = (label) => label.replace(/^(NCAA|NAIA|NJCAA|California|NWAC)( Division I+)? /, '').replace(/, (first|second) team$/, '');
/** @param {string} word */
const many = (word) => (word === 'All-American' ? 'All-Americans' : word);

/**
 * The places called up at a race and what each is called: [from, to, word], the first places first.
 * @param {Award} a @param {boolean} track @param {string} meet @returns {[number, number, string][]}
 */
function honored(a, track, meet) {
  const rows = a.small ? [] : honorsAt(a.tier, a.key, meet);
  if (a.tier === 'college' && a.key === 'regional') return [[1, 1, '']]; // (the NCAA's host manual: a trophy for the winner and the winning team. All-Region is on the results)
  if (a.tier === 'college' && track && rows.length > 1) rows.length = 1; // (and its track finals call the first eight out onto the field)
  if (!rows.length) return [[1, 3, '']];
  if (a.tier === 'pro') return [[1, Math.max(3, ...rows.filter((x) => x.kind !== 'dl').map((x) => x.to)), a.key === 'trials' ? 'US team' : '']];
  if (AT_STATE.test(a.key)) {
    const all = rows[0].to, n = stateMedals(stateFor(a), track, all);
    return n > all ? [[1, all, 'All-State'], [all + 1, n, 'State medal']] : [[1, n, 'All-State']];
  }
  return rows.map((x) => [x.from, x.to, x.label.replace(/^(NCAA|NAIA|NJCAA|California|NWAC)( Division I+)? /, '')]);
}

/** What it looks like there. The NCAA's: the finals' participant and host manuals and photos of the 2025 awards; Nike Cross Nationals': photos of 2026
 * @param {Award} a @param {HonoredRace} race @returns {Setting} */
function settingOf(a, race) {
  const college = a.tier === 'college' && !race.course.track && !/^(NAIA|NJCAA|CCCAA|NWAC)/.test(race.meetName), nats = a.key === 'nationals';
  const wood = college ? { nationals: 15, regional: 1 }[a.key] ?? 0 : 0, nxn = a.tier === 'hs' && nats && race.course.id !== 'balboa';
  if (race.course.track || (a.tier === 'pro' && a.key === 'worlds')) return { stage: 'steps', wood: 0, wing: 0 };
  if (nxn) return { stage: 'nxn', wood, wing: 3 };
  return { stage: college && nats ? 'ncaa' : 'line', wood, wing: 0 };
}

/** The championship's teams, best first. @param {HonoredRace} race @param {number} n @returns {HonoredTeam[]} */
function teamsOf(race, n) {
  if (!n || race.course.track) return [];
  return race.teamScores().slice(0, n).map((t, i) => {
    const runners = race.results().filter((x) => x.r.teamId === t.teamId).slice(0, race.scoring.max).map((x) => x.r);
    return { place: i + 1, id: t.teamId, name: runners[0]?.team?.name ?? '', score: t.score, runners, places: t.runners.slice(0, race.scoring.scorers).map((x) => x.place) };
  });
}

/** The ceremony of a finished race, or null where there's none. @param {HonoredRace} race @returns {Ceremony | null} */
export function ceremonyOf(race) {
  const a = race.cfg.award;
  if (!a || race.cfg.relay) return null;
  const st = stateFor(a);
  const who0 = race.results().filter((x) => x.r.time != null && !x.r.out && (!a.only || a.only.includes(x.r.teamId))).map((x) => x.r), rows = honored(a, !!race.course.track, race.meetName);
  const n = Math.min(who0.length, rows[rows.length - 1][1]), who = who0.slice(0, n);
  if (n < Math.min(3, rows[rows.length - 1][1])) return null;
  const set = settingOf(a, race);
  const wordAt = (/** @type {number} */ p) => rows.find(([f, t]) => p >= f && p <= t)?.[2] ?? '';
  /** @type {Call[]} */ const calls = [];
  // (an honor's own come up together. The conference's: only the first three alone)
  const top = rows.length > 1 && rows[0][1] < ALONE ? rows[0][1] : ALONE, alone = a.key.endsWith('conf') ? 3 : top;
  for (let to = n; to > alone;) {
    let from = Math.max(alone + 1, rows.find(([f, t]) => to >= f && to <= t)?.[0] ?? 1);
    if (to > set.wood && from <= set.wood) from = set.wood + 1; // (those with a trophy come up after those with a medal alone)
    if (to - from >= ALONE) { // (in tens, or in even groups where that would leave one or two by themselves)
      const tens = Math.floor((to - 1) / ALONE) * ALONE + 1, all = to - from + 1;
      from = to - tens < 3 ? to - Math.ceil(all / Math.ceil(all / ALONE)) + 1 : tens;
    }
    calls.push({ k: from === to ? 'one' : 'group', from, to, word: wordAt(from) });
    to = from - 1;
  }
  const first = a.small ? 'Winner' : `${st ? stateName(st) + ' state' : a.champ ?? CHAMP[a.key.replace(/^[ti](?=conf$)/, '')] ?? ''} champion`.trim();
  for (let p = Math.min(n, alone); p > 0; p--) calls.push({ k: 'one', from: p, to: p, word: p === 1 ? first.replace(/^c/, 'C') : wordAt(p) });
  const teams = a.small ? [] : teamsOf(race, TEAMS[`${a.tier} ${a.key}`] ?? TEAMS[a.key] ?? 2);
  for (const t of [...teams].reverse()) calls.push({ k: 'team', place: t.place, word: t.place === 1 ? `${first}s`.replace(/^c/, 'C') : '' });
  if (n > 1) calls.push({ k: 'all' });
  const main = plain(rows[0][2]), medals = st && STATE_MEDALS[st]?.[race.course.track ? 1 : 0];
  let title = 'Awards', head = race.meetName;
  if (medals) { title = 'State medals'; head = `${n} medalists`; } else if (/^All-/.test(main)) { title = many(main); if (rows.length === 1 || main === 'All-American') head = `${n} ${title}`; }
  return { n, who, teams, calls, title, head, set };
}

/** Whose ceremony it is: you (or the runner you coach), and your team. @typedef {{ me?: string | null, team?: string | null }} Yours */
/** Whether anyone of yours is called up. @param {Ceremony} c @param {Yours} y */
export const isYours = (c, { me, team }) => c.who.some((r) => r.ath.id === me || (!!team && r.teamId === team)) || c.teams.some((t) => t.id === team);
/** The call that is your own moment: yours, or else your team's trophy, or else its best runner's. -1: none @param {Ceremony} c @param {Yours} y */
export function yourCall(c, { me, team }) {
  const at = (/** @type {number} */ p) => c.calls.findIndex((x) => (x.k === 'one' || x.k === 'group') && p >= x.from && p <= x.to);
  const i = c.who.findIndex((r) => r.ath.id === me);
  if (i >= 0) return at(i + 1);
  const t = c.teams.find((x) => x.id === team), j = team ? c.who.findIndex((r) => r.teamId === team) : -1;
  if (t) return c.calls.findIndex((x) => x.k === 'team' && x.place === t.place);
  return j >= 0 ? at(j + 1) : -1;
}
