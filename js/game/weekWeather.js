// The weather of a week in cross country: a meet's forecast, and how warm it is where you train.
import { courseById } from '../data/courses.js';
import { meetForecast } from '../sim/race.js';
import { seasonTemp } from '../sim/weather.js';
import { meetMonth, weekMonth } from './schedule.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Meet} Meet */

/**
 * The forecast for a cross country meet, the same in the preview and on race day (a shared or team career's runners all go
 * by the save's seed, `c.mp.fseed`, so everyone's preview is the race's).
 * @param {Career} c @param {Meet|null} [meet]
 */
export const meetForecastFor = (c, meet) => (meet && !meet.track
  ? meetForecast(courseById(meet.course), (c.mp?.fseed ?? c.seed) + c.season * 7919, `${meet.key}:${meet.name}`,
      meetMonth(c.tier, c.sched, meet), !!c.mp && 'was' in c.mp && !!c.mp.was)
  : null);

/**
 * The forecast for a track meet, one for the whole day; null indoors. (A team career's track meets have none: players on an older version
 * of the game would run another race.) @param {{ seed: number, season: number }} c @param {{ key: string, name: string }} meet @param {import('../sim/types.js').Course} course
 */
export const trackForecastFor = (c, meet, course) => meetForecast(course, c.seed + c.season * 7919, `${meet.key}:${meet.name}`) ?? undefined;

/**
 * How warm the week is, °C: the race's own forecast, or in a week without one the usual weather at home, on the course your
 * season opens on (a pro has no home course, so null).
 * @param {Career} c @returns {number | null}
 */
export function weekTemp(c) {
  const e = c.sched[c.wi];
  if (!e || c.part === 'track') return null;
  if (e.type === 'meet') return meetForecastFor(c, e.meet)?.temp ?? null;
  const first = c.tier === 'pro' ? null : c.sched.find((x) => x.type === 'meet'), home = first?.type === 'meet' ? courseById(first.meet.course) : null;
  return home ? seasonTemp(home, weekMonth(c.tier, c.sched, e.week)) : null;
}
