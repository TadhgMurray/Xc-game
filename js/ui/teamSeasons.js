// A team career's finished seasons: the last one's results until they've been seen, and all of them to open again.
import { esc, fmtTime, ordinal } from '../util.js';
import { DIVISIONS, xcDist } from '../data/courses.js';
import { bestBy, mainRace, seasonLines, teamBest } from '../game/teamPast.js';
import { panel, plural, tableHtml, BIG } from './pageKit.js';
import { evName } from './teamNet.js';
import { seasonRows } from './seasons.js';

/** @typedef {import('./teamNet.js').Team} Team @typedef {import('../game/teamPast.js').Season} Season */
/** @type {Partial<Record<string, string>>} */
const WHO = { hsG: 'girls', hsB: 'boys' };
export const divName = (/** @type {string} */ div) => WHO[div] ?? (DIVISIONS[/** @type {import('./screenTypes.js').DivKey} */ (div)].sex === 'F' ? 'women' : 'men');
const raceName = (/** @type {number | string} */ ev) => (Number(ev) < 0 ? xcDist(-Number(ev)) : evName(/** @type {number} */ (ev)));

/** Who did what: best finish, PR, and against each other. @param {Season[]} past @param {string} uid you @param {Season} s */
function linesHtml(past, uid, s) {
  const best = teamBest(s), ev = mainRace(s);
  const rows = seasonLines(s).map((x) => { const pr = ev == null ? 0 : bestBy(past, s.s, x.uid, ev);
    return `<tr class="${x.uid === uid ? 'me' : ''}"><td>${esc(x.name)}</td><td>${x.best ? `${ordinal(x.best.place)} of ${x.best.of}<br><small class="muted">${esc(x.best.meet)}</small>` : '—'}</td><td class="r">${pr ? fmtTime(pr / 100) : '—'}</td><td class="r">${x.w + x.l ? `${x.w}–${x.l}` : '—'}</td></tr>`; }).join('');
  return `${best ? `<p style="margin:0 0 10px"><b>Team's best: ${divName(best.div)} ${ordinal(best.tp)} of ${best.nt},</b> ${esc(best.meet)}.</p>` : ''}
    ${tableHtml(['Runner', 'Best finish', [`${ev == null ? '' : `${raceName(ev).replace(/ m$/, '')} `}PR`, 'class="r"'], ['Teammates', 'class="r" title="Races ahead of a teammate on the team, and behind"']], rows, 'res')}`;
}
/** Every race of a season. @param {string} uid @param {Season} s */
function racesHtml(uid, s) {
  const rows = s.meets.map(([g, name]) => {
    const res = s.res.filter((r) => r[0] === g), as = res.filter((r) => r[3] > 0).map((r) => `${divName(r[1])} ${ordinal(r[3])} of ${r[4]}`).join(', ');
    const ran = res.flatMap(([, , ev, , , of, l]) => l.map(([i, place, cs]) => `<tr class="${s.who[i][0] === uid ? 'me' : ''}"><td>${esc(`${s.who[i][1]} ${s.who[i][2]}`)}${Number(ev) < 0 ? '' : `<br><small class="muted">${esc(raceName(ev))}</small>`}</td><td class="r">${place ? `${ordinal(place)} / ${of}` : '—'}</td><td class="r">${cs ? fmtTime(cs / 100) : '—'}</td></tr>`)).join('');
    return `<tr><th colspan="3" scope="colgroup">${esc(name)}${as ? `<br><small class="muted">Team: ${as}</small>` : ''}</th></tr>${ran}`;
  }).join('');
  return tableHtml(['Runner', ['Place', 'class="r"'], ['Time', 'class="r"']], rows, 'res tc-all');
}
/** @param {Season[]} past @param {string} uid @param {number} n */
export function seasonHtml(past, uid, n) { const s = past.find((x) => x.s === n); return s ? linesHtml(past, uid, s) + racesHtml(uid, s) : ''; }
/** @param {Team} T @param {number} n */
export const teamSeason = (T, n) => seasonHtml(T.past ?? [], T.uid, n);

/** The season just over, until you go on. @param {Team} T @param {number} now this season */
export function lastSeasonPanel(T, now) {
  const s = T.past?.find((x) => x.s === now - 1);
  return s && (T.seen ?? 0) < s.s ? panel(`Season ${s.s} results`, `${linesHtml(T.past ?? [], T.uid, s)}<div class="btn-row" style="margin-top:14px"><button class="btn go" data-o="seen" ${BIG}>On to season ${now}</button></div>`) : '';
}
/** @param {Team} T @param {number} now this season */
export function pastSeasons(T, now) {
  const l = (T.past ?? []).filter((s) => s.s < now && s.res.length);
  return l.length ? panel('Past seasons', seasonRows(`t${T.code}`, l.map((s) => { const b = teamBest(s); return { s: s.s, peek: b ? `Best: ${divName(b.div)} ${ordinal(b.tp)} of ${b.nt}` : plural(s.meets.length, 'meet') }; }), (n) => teamSeason(T, n))) : '';
}
