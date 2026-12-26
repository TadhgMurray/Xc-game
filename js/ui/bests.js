// The career's best performances by rating: season and career bests, and the top races
// across cross country and the track (js/game/bests.js, js/sim/rating.js).

import { esc, fmtTime, ordinal } from '../util.js';
import { bests, whereText, fmtFlat } from '../game/bests.js';
import { partOf } from '../game/awards.js';
import { TIER_SHORT } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Career} Career */
/** @typedef {import('./screenTypes.js').HistoryEntry} HistoryEntry */

/** @param {HistoryEntry} h */
const row = (h) => `<li><span class="wk bnum" title="Rating">${h.rating?.pts}</span><span class="t">${esc(h.meet)}<small>${
  esc(whereText(h))}, ${ordinal(h.place ?? 0)} in ${fmtTime(h.time, h.track ? 2 : 1)}, S${h.s} ${TIER_SHORT[h.tier]}</small></span>`
  + `<span class="rs" title="What it was worth on a flat track">${esc(fmtFlat(h.rating).replace(/ m$/, '\u00a0m'))}${h.rating?.est
    ? ' <small class="muted" title="Rated before ratings kept the day\'s weather: on the course\'s usual day">≈</small>'
    : ''}</span></li>`;

/**
 * @param {Career} c
 * @param {{ all?: boolean, season?: boolean, part?: string | null }} [o] all: the career summary (more rows); season:
 *   the season's own list (part: that part of it only)
 */
export function bestsPanel(c, { all = false, season = false, part = /** @type {string | null} */ (null) } = {}) {
  const b = bests(c, all ? 10 : 5);
  if (!b.count) return '';
  const list = season
    // (one part of the season: the outdoor summary listed the indoor 4×800)
    ? c.history.filter((h) => h.s === c.season && h.place && h.rating && (!part || partOf(h) === part)).sort((x, y) => (y.rating?.pts ?? 0) - (x.rating?.pts ?? 0)).slice(0, 5)
    : b.top;
  return `<div class="panel bests"><h3>Best performances</h3>
    <p class="muted" style="font-size:14px;margin:0 0 8px">${season || all ? 'Career best' // (the season's best race is in the panel above, and first in this list; a finished career has no season)
    : `${b.season ? `Season best <b style="color:var(--ink)">${b.season.rating.pts}</b>` : 'No rated race this season yet'}, career best`} <b style="color:var(--ink)">${b.career.rating.pts}</b> (${esc(b.career.meet)}).</p>
    ${list.length ? `<ul class="sched">${list.map(row).join('')}</ul>` : ''}
  </div>`;
}
