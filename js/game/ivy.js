// What a meet run through a flood can bring home. At the 2006 NESCAC Championships, at Harkness, it poured; about six in ten of the runners
// asked had an itchy rash by the next day, and nobody could say why. The best guess in the end: poison ivy, mown the day before, its oil
// carried over the course by the water. It says nothing of itself beforehand, and the race is never told of it.

import { hashStr } from '../util.js';
import { courseById } from '../data/courses.js';

/** @typedef {{ s: number, at: number, meet: string, share: number, ids: string[], me: boolean, teams: number }} Ivy the season and week of it, how many of a hundred have it, who of yours */
/** @typedef {{ seed?: number, season: number, wi: number, ivy?: Ivy, mp?: unknown }} Save */
/** @typedef {{ runners: { teamId: string, ath: { id: string } }[], weather?: { fc?: { type?: string, temp: number } | null } | null }} Wet */

/** how often a really wet meet has it, and at the place it happened */ const OFTEN = 0.25, THERE = 0.6;
/** where it grows: not on the Pacific coast, where its cousin does, nor over the sea @param {string} id */
function plant(id) {
  const c = courseById(id);
  if (!c) return '';
  if (c.country !== 'USA' && c.country !== 'CAN') return '';
  return /(California|Oregon|Washington)$/.test(c.place ?? '') ? 'poison oak' : /(Alaska|Hawaii|Nevada)$/.test(c.place ?? '') ? '' : 'poison ivy';
}
const ofSave = (/** @type {Save} */ s, /** @type {string} */ what) => hashStr(`ivy:${s.seed}:${s.season}:${what}`) % 1000 / 1000;

/**
 * After a cross country race: whether it was one, and who of yours has it. What is noticed that day.
 * @param {Save} s @param {Wet} race @param {{ key: string, name: string, course: string, track?: unknown }} meet @param {string} teamId @returns {string | null}
 */
export function ivyRace(s, race, meet, teamId) {
  if (meet.track || s.mp || race.weather?.fc?.type !== 'heavy' || !plant(meet.course) || ofSave(s, `${meet.key}:${meet.name}`) >= (meet.course === 'harkness' ? THERE : OFTEN)) return null;
  const share = 50 + Math.round(ofSave(s, 'share') * 20), has = (/** @type {string} */ id) => ofSave(s, `who:${id}`) * 100 < share; // (tights kept some of it off: it is never cold enough for many of them on such a day)
  const ids = race.runners.filter((r) => r.teamId === teamId || r.ath.id === 'me').map((r) => r.ath.id).filter(has);
  if (!ids.length) return null;
  s.ivy = { s: s.season, at: s.wi, meet: `${meet.name}|${meet.course}`, share, ids, me: ids.includes('me'), teams: new Set(race.runners.map((r) => r.teamId)).size };
  return 'A few people were scratching their legs on the way home.';
}

/**
 * The weeks after it, one part of the story each. The first of them is slept through badly by whoever has it.
 * @param {Save} s @param {{ wi: number, tired?: (id: string) => void, coach?: boolean, last?: boolean }} o wi: the week it is; last: the season's last, so all at once @returns {string[]}
 */
export function ivyWeek(s, { wi, tired, coach = false, last = false }) {
  const v = s.ivy;
  if (!v) return [];
  if (v.s !== s.season) { delete s.ivy; return []; }
  const k = wi - v.at, [name, course] = v.meet.split('|'), n = v.ids.length, others = n - +v.me, some = (/** @type {number} */ q, /** @type {string} */ who) => `${q} ${who}${q === 1 ? '' : 's'}`;
  if (k < 1) return [];
  if (k === 1) for (const id of v.ids) tired?.(id);
  const mine = coach ? `${some(n, 'runner')} woke up with an itchy red rash on their legs the morning after the ${name}.`
    : v.me ? `You woke up with an itchy red rash up both legs the morning after the ${name}.${others ? ` So did ${some(others, 'teammate')}.` : ''} It's hard to sleep.` : `${some(n, 'teammate')} woke up with an itchy red rash the morning after the ${name}. You didn't.`;
  const parts = [[mine, 'Other teams who raced there have it too.'],
    [`The rash: about ${Math.round(v.share / 10)} in 10 who ran the ${name} say they have it, on ${v.teams > 2 ? `${v.teams - 1} of ${v.teams}` : v.teams} teams. "Victims of the ${name} Rash" has ${200 + Math.round(ofSave(s, 'chat') * 500)} members online.`, 'Guesses so far: swimmer\'s itch, jellyfish, the seats on the bus.'],
    [`Health officials found nothing in the water. Their best guess about the ${name} rash is ${plant(course)}: it was mown the day before, and the flood washed its oil over the whole course. Nobody can prove it.`]];
  if (last) { delete s.ivy; return parts.slice(k - 1).flat(); }
  if (k >= parts.length) delete s.ivy;
  return parts[k - 1] ?? [];
}
