// The career's best performances by rating: season and career bests, and the top races
// across cross country and the track (js/game/bests.js, js/sim/rating.js).

import { esc, fmtTime, ordinal } from '../util.js';
import { bests, whereText, fmtFlat } from '../game/bests.js';

const LVL = { hs: 'HS', college: 'College', pro: 'Pro' };
const row = (h) => `<li><span class="wk bnum" title="Rating">${h.rating.pts}</span><span class="t">${esc(h.meet)}<small>${esc(whereText(h))} · ${ordinal(h.place)} in ${fmtTime(h.time, h.track ? 2 : 1)} · S${h.s} ${LVL[h.tier] || ''}</small></span><span class="rs" title="What it was worth on a flat track">${esc(fmtFlat(h.rating))}${h.rating.est ? ' <small class="muted" title="Rated before ratings kept the day\'s weather: on the course\'s usual day">≈</small>' : ''}</span></li>`;

// `all`: the career summary (more rows, no season line); `season`: the season's own list
export function bestsPanel(c, { all = false, season = false } = {}) {
  const b = bests(c, all ? 10 : 5);
  if (!b.count) return '';
  const list = season ? (c.history || []).filter((h) => h.s === c.season && h.place && h.rating).sort((x, y) => y.rating.pts - x.rating.pts).slice(0, 5) : b.top;
  return `<div class="panel bests"><h3>Best performances</h3>
    <p class="muted" style="font-size:14px;margin:0 0 8px">Rated with the course and the weather taken out, so a muddy hill course and a fast track count the same. On the right: what each run was worth on a flat track. ${b.season ? `Season best <b style="color:var(--ink)">${b.season.rating.pts}</b>` : 'No rated race this season yet'} · career best <b style="color:var(--ink)">${b.career.rating.pts}</b> (${esc(b.career.meet)}).</p>
    ${list.length ? `<ul class="sched">${list.map(row).join('')}</ul>` : ''}
  </div>`;
}
