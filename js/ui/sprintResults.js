// The page after a sprint, a hurdles race or a 4x100: your place on the board, how it went, records, and every round as it was run. The
// event goes in the same books the other races go in (game/eventBook.js), once.

import { esc, ordinal } from '../util.js';
import { raceDiv } from '../data/courses.js';
import { windText } from '../data/marks.js';
import { recordEvent, noteEvent } from '../game/eventBook.js';
import { shortName } from '../sim/athlete.js';
import { sprintName } from '../sim/sprintSpec.js';
import { bandPage, onPage } from './pageKit.js';
import { eventScene, goHtml, heroHtml, newsHtml, pickNews, resBar, sceneRoom, secHead } from './resultBox.js';
import { OUT, rowsHtml, secs, windLine } from './sprintSheet.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../game/sprintMeet.js').SprintMeet} SprintMeet */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** told: how your race went; heat: your heat's rows, when that was as far as you got @typedef {{ onDone: () => void, same?: () => void, fresh?: () => void, told: string[], heat: { rows: Row[] } | null }} PageOpts */

/** the records' lines, your PR, and your profile's count of it @param {SprintMeet} meet @returns {import('../game/records.js').Recorded} */
function keep(meet) {
  const f = meet.runOut(), { me } = meet;
  try {
    const R = recordEvent(f, { course: meet.course, entrants: meet.who, me, meetName: meet.meetName });
    if (me !== null) noteEvent(f, { i: me, id: `sprint:${meet.o.seed}:${meet.ev}:${meet.divKey}`, course: meet.course, meetName: meet.meetName });
    return R;
  } catch (e) { console.warn('sprint records', e); return { lines: [] }; }
}
/** @param {App} app @param {SprintMeet} meet @param {PageOpts} o */
export function sprintResults(app, meet, o) {
  const f = meet.runOut(), { lines, pb, best } = keep(meet), { me } = meet, final = f.rounds[f.rounds.length - 1], fRows = final.groups[0].rows, W = fRows[0], again = o.same ? { same: () => {}, fresh: () => {}, ghost: false } : undefined;
  const mine = me === null ? undefined : (o.heat?.rows ?? fRows).find((r) => r.i === me) ?? f.rows.find((r) => r.i === me), out = mine?.out, i = (mine ?? W).i;
  const who = meet.who[i], name = meet.relay ? who.team.name : shortName(who.ath), at = o.heat ? 'Heat' : 'Final', first = (o.heat?.rows ?? fRows)[0];
  /** @type {import('./resultBox.js').Fig[]} */ const figs = [['Round', at]];
  const firstName = meet.relay ? meet.who[first.i].team.name : shortName(meet.who[first.i].ath), behind = mine && !out && first.time != null && mine.time != null && first !== mine ? `${(mine.time - first.time).toFixed(2)} s behind ${firstName}` : name;
  if (best != null) figs.push(['PR', secs(best)]);
  if (mine?.react != null && !out) figs.push(['Start', `${mine.react.toFixed(3)} s`]);
  if ((mine ?? W).wind != null) figs.push(['Wind', `${windText(/** @type {number} */ ((mine ?? W).wind))} m/s`]);
  const row = mine ?? W, hero = row.out ? heroHtml('–', '', OUT[row.out] ?? 'Out', esc(name), { figs })
    : heroHtml(row.place ?? '–', ordinal(row.place ?? 1).replace(/^\d+/, ''), secs(row.time), esc(behind), { figs, pr: !!pb && !o.heat });
  const told = [...(o.heat ? ['That was as far as you got: the final went on without you.'] : []), ...o.told], news = pickNews([...told.map((t) => ({ t, w: 2.4 })), ...lines]), scene = eventScene(meet.ev);
  const rounds = [...f.rounds].reverse().map((R) => R.groups.map((g, k) => ({ n: R.name === 'Final' ? 'Final' : `Heat ${k + 1}`, g, R }))).flat();
  bandPage(app, { look: { k: 'track', scene }, title: esc(meet.meetName || meet.course.name), bandStyle: sceneRoom(scene), foot: resBar('', goHtml('res-go', 'Back to setup', again)), head: `<p class="lead">${meet.meetName && !meet.meetName.includes(meet.course.name) ? `${esc(meet.course.name)}<br>` : ''}${esc(`${raceDiv(meet.division)} ${sprintName(meet.ev)}, ${meet.who.length} ${meet.relay ? 'teams' : 'runners'}`)}</p>`,
    body: `<div class="res-2"><div>${hero}
      ${newsHtml([...news.top, ...news.rest])}</div>
      <div>${rounds.map(({ n, g, R }) => secHead(`${n}${g.wind == null ? '' : ` <small>${windLine(g.wind)}</small>`}`, `<div class="tbl-wrap">${rowsHtml(meet, g.rows, { through: R.through })}</div>`)).join('')}</div></div>` });
  onPage({ click: (b) => { if (b.id === 'res-go') o.onDone(); else if (b.dataset.again === 'same') o.same?.(); else if (b.dataset.again === 'fresh') o.fresh?.(); } });
}
