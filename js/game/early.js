// Turning pro straight from high school, and going to college after all. The bar is what those who did it had run: Drew
// Hunter 3:57.8 and Hobbs Kessler 3:57.7 for the mile, Mary Cain 4:04.6 and Alexa Efraimson 4:07.1 for 1500 m. It's set a
// little under them, about where the best runner a high school career can make ends up. A cross country title counts too.
import { trackPRs } from './recruiting.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {{ s: number, back?: number }} Early turned pro from high school after season `s`, and went to college after season `back` */
/** @typedef {{ t: string, ev?: number, time?: number, meet: string, s: number }} Reason */
/** the times that do it, in seconds, by event @type {Record<'M' | 'F', Record<number, number>>} */
const BAR = {
  M: { 800: 107, 1500: 224, 1600: 240.6, 1609: 242, 3200: 520, 3219: 523, 5000: 830 },
  F: { 800: 122.5, 1500: 255, 1600: 274.6, 1609: 276, 3200: 588, 3219: 591, 5000: 950 },
};
/** the contract a high schooler is offered (its step in CONTRACTS, proLife.js) */
export const STEP = 2;
/** how many years of racing for money before no college asks any more */
export const LATEST = 3;

/** What got a high schooler a contract: the times under the bar, and a national title. Empty: nobody asks. @param {Career} c @returns {Reason[]} */
export function reasons(c) {
  if (c.tier !== 'hs' || c.mp) return [];
  const bar = BAR[c.sex === 'F' ? 'F' : 'M'];
  /** @type {Reason[]} */
  const out = trackPRs(c).filter((x) => x.time < (bar[x.ev] ?? 0)).map((x) => ({ t: '', ev: x.ev, time: x.time, meet: x.meet, s: x.s }));
  for (const h of c.history) if (h.tier === 'hs' && !h.track && (h.key === 'nationals' || h.key === 'brooks') && h.place === 1) out.push({ t: 'National champion', meet: h.meet, s: h.s });
  return out;
}
/** Can you turn pro without going to college? @param {Career} c */
export const canSkip = (c) => c.phase === 'recruit' && reasons(c).length > 0;
/** a pro who never went to college @param {Career} c */
const skipped = (c) => c.tier === 'pro' && !!c.early && !c.early.back;
/** Is a year of college still there to go back to, once this season is over? @param {Career} c */
export const canStudy = (c) => skipped(c) && !c.mp && !c.phase && c.year <= LATEST && c.last !== c.season;
