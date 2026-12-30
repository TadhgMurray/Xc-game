// The race of the day (game/daily.js): its page, the counted try, and the line to send.

import { monthOfDay } from '../sim/timeOfYear.js';
import { seasonDay } from '../render/seasons.js';
import { RNG, esc, store } from '../util.js';
import { raceDistance, xcDist } from '../data/courses.js';
import { hourOf, hourText } from '../data/hours.js';
import { forecastShort } from '../sim/weather.js';
import { drawMap } from '../render/overview.js';
import { aheadRace } from './aheadMeet.js';
import { countTry, dailyOn, dayName, dayOf, dayStart, streak, tries, tryOn, tryText } from '../game/daily.js';
import { sameRace } from '../game/ghost.js';
import { activeProfile } from '../game/profiles.js';
import { runRace } from './raceScreen.js';
import { soloRace } from './quick.js';
import { FROM_DAY } from '../sim/forecast.js';
import { localPlayers } from './quickMulti.js';
import { openShare } from './share.js';
import { board, mine as me } from '../net/marks.js';
import { boardTable } from './allRecords.js';
import { dayKey } from '../game/boards.js';
import { bandPage, onPage } from './pageKit.js';
import { $canvas, courseOf, DIVS } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./raceScreen.js').LastRun} LastRun */
/** @typedef {import('../game/daily.js').Daily} Daily */

/** what you're called: as in your quick races, or your profile's name */
export const yourName = () => String(/** @type {{ name?: string } | null} */ (store.get('harrier.quick'))?.name ?? '').trim() || activeProfile().name;

/**
 * A day's race, the same for everyone: the field is drawn before your name goes on your runner, so it can't change it,
 * and everyone's runner is the same one, a star with no weak spot. @param {Daily} d @param {string} [name] @returns {Race}
 */
export function dailyRace(d, name = yourName()) {
  const race = /** @type {Race} */ (soloRace(new RNG(d.seed), { kind: 'xc', course: d.course, track: '', ev: {}, div: d.div, field: d.field, role: 'race',
    level: 'star', str: 'allround', name: 'Race Day', players: 1, mp: localPlayers(undefined), ...(d.day >= FROM_DAY ? { wx: /** @type {const} */ ('random'), month: monthOfDay(d.day) } : {}) }));
  return dayRunner(race, name);
}
/** Your name on the runner everyone has. @param {Race} race @param {string} name */
export function dayRunner(race, name) {
  const P = race.player, [first, ...rest] = name.split(' ');
  if (P) Object.assign(P.ath, { first, last: rest.join(' ') || first, mono: !rest.length });
  return race;
}

/** your counted try, to share: the picture says which course once the day is over @param {Daily} d @returns {import('./share.js').ToShare | null} */
function share(d) {
  const t = tryOn(d.day), c = courseOf(d.course);
  return t?.[1] && c ? { s: { k: 'run', c: d.course, div: d.div, D: raceDistance(c, d.div), place: t[1], n: t[2], t: t[3] / 100, name: yourName(), day: d.day, run: streak(d.day) } } : null;
}

/** @param {number} day when the next one comes, on your clock */
const nextAt = (day) => new Date(dayStart(day + 1)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** today's race, made: a good part of the wait for its page, so the menu makes it first, and the page in a turn of its own */
export function dailyReady() { const today = dayOf(), d = dailyOn(today); return { today, d, race: courseOf(d.course) ? dailyRace(d) : null }; }
/** @param {App} app @param {ReturnType<typeof dailyReady>} [ready] */
export function dailyPage(app, { today, d, race } = dailyReady()) {
  const c = courseOf(d.course);
  if (!c || !race) { app.home(); return; }
  const mine = tryOn(today), run = streak(today), { days, best } = tries(), before = days.filter((x) => x[0] !== today).slice(0, 7);
  aheadRace({ course: c, distance: race.D, n: race.runners.length, hour: hourOf(race), wx: seasonDay(c, race.forecast), solo: true }); // (its ground begun while you read)
  // the weather, and on a line of its own what may fall
  const fc = race.forecast, said = fc ? forecastShort(fc) : '', may = /^(.*), (\d+%) chance of (\S+) ?(.*)$/.exec(said), sky = may ? may.slice(1) : said ? [said] : [], when = hourText(race), row = (/** @type {string} */ label, /** @type {string | number} */ v, cls = '') => `<div class="pl-row${cls}"><b>${label}</b><i>${v}</i></div>`;
  const go = mine ? `${mine[1] ? '<button class="btn go" data-o="share">Share</button>' : ''}<button class="${mine[1] ? 'lk-a' : 'btn go'}" data-o="race">Run it again</button>` : '<button class="btn go" data-o="race">To the start line</button>';
  bandPage(app, {
    look: { k: 'trail', scene: 'xc-2' }, crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: 'Race of the day', screen: 'daily', pageCls: 'daily',
    head: `<p class="lead">${dayName(today)}${mine ? `. The next one is up at ${nextAt(today)}.` : ''}</p>`, foot: `<div class="foot-bar at-foot">${go}</div>`,
    body: `<div class="pl daily-map" style="background:${c.theme.grass}"><canvas id="d-map"></canvas></div>
      <div><div class="pl q-card"><div class="meta"><h3>${esc(c.name)}</h3><div class="where">${esc(c.place)}</div></div>
        ${row('Race', `${esc(DIVS[d.div].label)}, ${esc(xcDist(race.D))}`)}${row('Starters', race.runners.length)}${when ? row('Start', esc(when)) : ''}${sky.length ? row('Weather', esc(sky[0])) + (sky[1] ? row(sky[2][0].toUpperCase() + sky[2].slice(1), esc(`${sky[1]} chance${sky[3] ? `, ${sky[3]}` : ''}`)) : '') : ''}${
        mine ? row('Your counted try', tryText(mine), ' me') : row('Your tries', 'First one counts')}${run || best > 1 ? row('In a row', `${run} ${run === 1 ? 'day' : 'days'}${best > run ? `, best ${best}` : ''}`) : ''}
        <div class="at-go">${go}</div></div>
      ${before.length ? `<div class="pl"><h3 class="pl-h">${before.length > 1 ? `Your last ${before.length} races` : 'Your last race'}</h3>${before.map((t) => { const x = dailyOn(t[0]); return `<div class="pl-row"><span><b>${esc(courseOf(x.course)?.name ?? '')}</b><small>${dayName(t[0], true)}, ${esc(DIVS[x.div].short)}</small></span><i>${tryText(t)}</i></div>`; }).join('')}</div>` : ''}</div>
      ${mine ? '<div class="pl daily-board" id="d-board" hidden></div>' : ''}`,
  });
  requestAnimationFrame(() => { const m = $canvas('#d-map'); if (m?.isConnected) drawMap(m, race.course, { thick: true, labels: true, casing: 'rgba(255,255,255,0.6)', labelHalo: 'rgba(255,255,255,0.9)' }); });
  if (mine) void allToday(today);
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') app.home();
    else if (b.dataset.o === 'share') { const x = share(d); if (x) void openShare(x); }
    else if (b.dataset.o === 'race') { if (dayOf() !== today) dailyPage(app); else start(app, d, race); } // (left open past the turn of the day: the new day's)
  } });
}

/** All players' first tries, once yours is run: same course, day and runner for everyone. @param {number} day */
async function allToday(day) {
  const b = await board(dayKey(day)), el = document.querySelector('#d-board');
  if (!b?.rows.length || !(el instanceof HTMLElement)) return;
  el.innerHTML = `<h3 class="pl-h">All players, same runner</h3>${boardTable(b.rows, { trk: false, same: true, me: me().id, at: b.me })}`;
  el.hidden = false;
}

/** @param {App} app @param {Daily} d @param {Race} race @param {{ last: LastRun | null }} [rerun] */
function start(app, d, race, rerun) {
  const back = () => dailyPage(app), counts = !tryOn(d.day);
  /** @param {{ place: number, time: number | null } | null} P */
  const count = (P) => { if (counts) countTry(d.day, { place: P?.place ?? 0, of: race.runners.length, time: P?.time ?? null }); };
  // (left while watching the rest come in: your race was run, and counts as it was)
  runRace(app, { race, mode: 'player', day: counts ? d.day : null, onDone: back, leave: back, continueLabel: 'Back', straight: !!rerun, last: rerun?.last,
    onEnd: () => count(race.player), onQuit: () => { count(race.player?.done ? race.player : null); back(); }, quitLabel: counts ? 'Leave (it counts as your try)' : undefined,
    again: { same: (last) => start(app, d, sameRace(race), { last }), share: () => share(d),
      note: () => { const t = tryOn(d.day); return `${counts ? 'That was your counted try' : `Your counted try today: ${t ? tryText(t) : ''}`}.`; } } });
}
