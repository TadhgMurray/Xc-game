// The time of year a race is run at, as its course looks then: green early, the leaves turning, at their brightest in October, thin and brown in
// November, bare in winter, light green in spring; where the summers are dry, gold hills until the winter's rain. By the race's own date (the forecast's
// month); a race with none (a quick one, the race of the day), by the month its course's own big meet is run in.
import { regionOf } from '../data/regions.js';
import { SEASON } from '../sim/weather.js';
import { clamp, mix } from '../util.js';

/** @typedef {'green' | 'turn' | 'peak' | 'late' | 'bare' | 'spring' | 'gold' | 'dusk' | 'rains' | 'first'} Season first: the winter's rain has begun, the hills half green again and the leaves as at dusk; dusk: gold hills still, but what drops its leaves there has turned */
/** when each begins, in months (1: New Year), where the leaves turn neither early nor late @type {[number, Season][]} */
const YEAR = [[4.2, 'spring'], [5.7, 'green'], [9.55, 'turn'], [10.1, 'peak'], [10.98, 'late'], [11.75, 'bare']];
/** @param {any} course @param {number | null | undefined} month 1 to 13 @returns {Season | null} */
export function seasonOf(course, month) {
  if (month == null || !Number.isFinite(month) || course.track || course.indoor) return null;
  const r = regionOf(course); let m = ((month - 1 + (r.south ? 6 : 0)) % 12) + 1;
  if (r.sun) return m >= 1.6 && m < 5.4 ? 'rains' : m >= 12.3 || m < 1.6 ? 'first' : m >= 11.3 ? 'dusk' : 'gold';
  if (r.mix.every(([k]) => k === 'live' || k === 'palm' || k === 'gum')) return null; // (no seasons there to see)
  m -= m > 7 ? r.late : 0;
  let s = /** @type {Season} */ ('bare');
  for (const [from, k] of YEAR) if (m >= from) s = k;
  return s === 'late' && course.theme.trees === 'bare' && month >= (SEASON[course.id]?.[1] ?? 0) - 0.1 ? 'bare' : s; // (its own late meet's trees are known to be bare)
}
/** what is said of a race's day to those who make its course ahead: its kind of weather, and its season @param {any} course @param {{ type?: any, month?: number | null } | null | undefined} fc @returns {any} */
export function seasonDay(course, fc) { const s = seasonOf(course, fc?.month ?? SEASON[course.id]?.[1]); return s ? `${fc?.type ?? ''}@${s}` : fc?.type; }

/** a course's grass at a season its own: where the winters are mild and wet it is green all through them @param {any} course @param {Season} s */
export const mildGrass = (course, s) => (s === 'bare' || s === 'late') && !!regionOf(course).mild;
const TURNS = new Set(['autumn', 'bare', 'summer', 'poplar', 'oak']), GRASS = { gold: ['#a39a58', '#8a8150'], rains: ['#6d8d45', '#5d7b3d'] };
/** how far a color is from a green lawn's: 0, as green, to 1, straw @param {string} hex */
const straw = (hex) => clamp((parseInt(hex.slice(1, 3), 16) / Math.max(1, parseInt(hex.slice(3, 5), 16)) - 0.75) / 0.28, 0, 1);
/** a course's colors at a season @param {any} th as at its own meet, most often late in the fall @param {Season} s @param {boolean} [mild] mildGrass()
 * @param {boolean} [thin] dry country: its grass is never green all over @returns {any} */
export function seasonTheme(th, s, mild = false, thin = false) {
  if (mild) { const { grass, rough, back } = th; return { ...seasonTheme(th, s, false, thin), grass, rough, back }; }
  if (s === 'first') { const r = seasonTheme(th, 'rains'), k = 0.7; return { ...r, season: 'dusk', grass: mix(th.grass, r.grass, k), rough: mix(th.rough, r.rough, k), back: mix(th.back ?? th.rough, r.back, k) }; }
  if (s === 'gold' || s === 'dusk' || s === 'rains') { const g = GRASS[s === 'rains' ? s : 'gold'], k = s !== 'rains' && parseInt(th.grass.slice(3, 5), 16) < parseInt(th.grass.slice(1, 3), 16) ? 0.15 : 0.8; // (ground already as dry as its photograph keeps its own color)
    return { ...th, season: s, dry: s !== 'rains' && !!th.dry, grass: mix(th.grass, g[0], k), rough: mix(th.rough, g[1], k), back: mix(th.back ?? th.rough, g[1], s === 'rains' ? 0.4 : 0.2) }; }
  const own = TURNS.has(th.trees), of = (/** @type {string} */ t, /** @type {boolean} */ leaves, /** @type {string} */ tone, /** @type {number} */ k) => ({ ...th, season: s, ...(own ? { trees: t, leaves } : { leaves: leaves && !!th.leaves }), grass: mix(th.grass, tone, k), rough: mix(th.rough, tone, k) });
  // (grass that is straw at the meet's own time of year was green before it)
  const g = thin ? 0.15 : 0.62, up = (/** @type {string} */ tone, /** @type {number} */ k, /** @type {number} */ more) => ({ ...of('summer', false, tone, k), grass: mix(th.grass, tone, k + straw(th.grass) * g * more), rough: mix(th.rough, tone, k + straw(th.rough) * g * more) });
  if (s === 'green') return up('#5f8a3e', 0.18, 1);
  if (s === 'spring') return up('#6c9c44', 0.3, 1);
  if (s === 'turn') return up('#6d8a44', 0.1, 0.6);
  if (s === 'peak') return of('autumn', true, '#7a8a48', 0.06);
  if (s === 'late') return of('autumn', true, '#877f4e', 0.25);
  return of('bare', false, '#8f8659', 0.6 + 0.16 * (1 - straw(th.grass)));
}
