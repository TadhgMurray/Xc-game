// The race told back to the coach (game/raceReport.js), on the results: two or three things it comes to with what to do about each, and a
// table of where each of theirs was at every mark, green where they had won places since the last and red where they had lost some.

import { esc, fmtTime } from '../util.js';
import { reportOf } from '../game/raceReport.js';

/** @param {import('../sim/race.js').Race} race @param {string | null | undefined} myTeam */
export function reportHtml(race, myTeam) {
  const R = reportOf(race, myTeam);
  if (!R) return '';
  const finds = R.finds.map((f) => `<li class="${f.k}"><p>${esc(f.t)}</p><small>${esc(f.to)}</small></li>`).join('');
  const cell = (/** @type {number} */ p, /** @type {number | undefined} */ was) => `<td class="r num${was === undefined || p === was ? '' : p < was ? ' up' : ' down'}">${p}</td>`;
  const rows = R.rows.map((r) => `<tr><td>${esc(r.name)}<small>${fmtTime(r.time, race.course.track ? 2 : 0)}</small></td>${r.at.map((p, i) => cell(p, r.at[i - 1])).join('')}</tr>`).join('');
  const lines = R.rows.map((r) => `<p><b>${esc(r.name)}.</b> ${r.lines.map((l) => esc(l.t)).join(' ')}</p>`).join('');
  return `<div class="rr" id="res-coach">${finds ? `<ol class="rr-f">${finds}</ol>` : ''}<table class="rr-t"><thead><tr><th>Place at</th>${R.marks.map((m) => `<th class="r">${m}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table><details class="known"><summary>Who went by whom</summary>${lines}</details></div>`;
}
