// An event at a coach's meet, watched: which screen it is on (game/tfWatch.js seenAs), and a multi's own page, its parts one after another.
import { esc } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { markText } from '../data/marks.js';
import { heatsOf, labelOf, longRaceOf, partsToSee, peopleIn, seenAs, standing, toSee } from '../game/tfWatch.js';
import { factsRow } from './facts.js';
import { bandPage, onPage } from './pageKit.js';
import { runRace } from './raceScreen.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../game/tfCoach.js').TfTeam} TfTeam */
/** @typedef {import('../game/career.js').Meet} Meet */
/** @typedef {import('../game/tfMeets.js').Kept} Kept */

/** @param {App} app @param {TfTeam} d @param {Meet} meet @param {Kept} k @param {() => void} done */
export function watchEvent(app, d, meet, k, done) {
  const how = seenAs(k.ev);
  if (how === 'field') void import('./fieldWatch.js').then((m) => m.watchField(app, d, meet, k, done));
  else if (how === 'lanes') void import('./sprintWatch.js').then((m) => m.watchSprint(app, d, meet, k, done));
  else if (how === 'multi') multiPage(app, d, meet, k, partsToSee(k), 0, done);
  else longRace(app, d, meet, k, done);
}
/** the sections yours are in, one after another @param {App} app @param {TfTeam} d @param {Meet} meet @param {Kept} k @param {() => void} done */
function longRace(app, d, meet, k, done, no = 0) {
  const who = peopleIn(d, k), H = heatsOf(k, who);
  if (no >= H.length) { done(); return; }
  runRace(app, { race: longRaceOf(d, meet, k, who, H[no]), mode: 'watch', myTeam: d.team.id, continueLabel: H[no + 1]?.name ?? 'Back to the meet', onDone: () => longRace(app, d, meet, k, done, no + 1), onQuit: done, quitLabel: 'Back to the meet', straight: true });
}
/** A decathlon or another multi: how it stands, and the next of its parts. @param {App} app @param {TfTeam} d @param {Meet} meet @param {Kept} k @param {Kept[]} parts @param {number} n how many are done @param {() => void} done */
function multiPage(app, d, meet, k, parts, n, done) {
  const who = peopleIn(d, k), on = (/** @type {number} */ m) => multiPage(app, d, meet, k, parts, m, done), over = n >= parts.length, rows = n ? standing(k, parts.slice(0, n)) : [], show = rows.filter((r, i) => i < 8 || who[r.i].own);
  const li = parts.map((p, i) => {
    const own = i < n ? p.f.rows.filter((r) => who[r.i].own).map((r) => { const v = r.time ?? r.mark; return `${esc(who[r.i].ath.last)} ${v == null ? 'no mark' : esc(markText(p.ev, v, { tier: d.tier }))}`; }).join('<br>') : '';
    return `<li class="${i < n ? 'done' : i === n ? 'up' : ''}"><span class="wk">${i + 1}</span><span class="t"><b>${esc(labelOf(p.ev))}</b></span><span class="rs">${own}</span></li>`;
  }).join('');
  const next = over ? '<button class="btn go" data-m="out">Back to the meet</button>' : `${toSee(d, parts[n]) ? `<button class="btn go" data-m="watch">Watch the ${esc(labelOf(parts[n].ev).toLowerCase())}</button>` : ''}<button class="btn" data-m="sim">Simulate it</button><button class="btn ghost" data-m="rest">Simulate the rest</button>`;
  bandPage(app, {
    crumbs: `<span class="tag">Meet day</span><span>${esc(meet.name)}</span>`, title: esc(labelOf(k.ev)), head: factsRow([['Events', `${n} of ${parts.length} done`]]), style: 'display:grid;gap:18px;max-width:900px', screen: 'tf-meet',
    body: `<div class="btn-row">${next}</div>${show.length ? `<table class="res"><thead><tr><th></th><th>${over ? 'Final' : 'Standings'}</th><th class="r">Points</th></tr></thead><tbody>${show.map((r) => `<tr class="${who[r.i].own ? 'me' : ''}"><td class="num">${r.place ?? ''}</td><td>${esc(shortName(who[r.i].ath))} <small class="muted">${esc(who[r.i].team.short)}</small></td><td class="r num">${r.mark ?? 0}</td></tr>`).join('')}</tbody></table>` : ''}
      <ul class="sched mt-races">${li}</ul>`,
  });
  onPage({ click: (b) => {
    const m = b.dataset.m;
    if (m === 'out') done(); else if (m === 'rest') on(parts.length); else if (m === 'sim') on(n + 1); else if (m === 'watch') watchEvent(app, d, meet, parts[n], () => on(n + 1));
  } });
}
