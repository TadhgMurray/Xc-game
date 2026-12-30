// The whole minutes a high school runner has got under for 5K, on the team page (game/varsity.js).
import { esc, fmtTime } from '../util.js';
import { minutes, nextMinute } from '../game/varsity.js';
import { classOf, flat5k } from '../game/career.js';
import { row } from './logbook.js';

const min = (/** @type {number} */ m) => fmtTime(m * 60, 0);
/** The next minute to break, then those broken, the last one first. @param {import('../game/career.js').Career} c */
export function minutesRows(c) {
  const all = c.tier === 'hs' ? minutes(c) : [], next = nextMinute(c);
  if (!all.length || !next) return '';
  /** @type {{ ms: number[], time: number, year: number }[]} */
  const rows = [];
  for (const x of all) { const r = rows.at(-1); if (r?.time === x.time) r.ms.push(x.m); else rows.push({ ms: [x.m], time: x.time, year: x.year }); }
  const best = Math.min(...rows.map((r) => r.time));
  return row(`Break ${min(next.m)} in a 5K race`, `Your best is ${fmtTime(best, 0)}, about ${fmtTime(flat5k(c.ath), 0)} on a flat course`, `${Math.max(1, Math.ceil(next.away))} s to go`)
    + rows.reverse().map((r) => row(`Broke ${r.ms.length > 2 ? `${min(r.ms[0])} to ${min(r.ms[r.ms.length - 1])}` : r.ms.map(min).join(' and ')} in a race`, `${fmtTime(r.time, 0)} as a ${esc(classOf(r.year).toLowerCase())}`)).join('');
}
