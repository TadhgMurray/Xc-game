// The race of the day (game/daily.js): its page, the counted try, and the line to send.

import { RNG, esc, store } from '../util.js';
import { raceDistance, xcDist } from '../data/courses.js';
import { hourOf, hourText } from '../data/hours.js';
import { forecastShort } from '../sim/weather.js';
import { drawMap } from '../render/overview.js';
import { aheadRace } from './aheadMeet.js';
import { countTry, dailyOn, dayName, dayOf, dayStart, shareText, streak, tries, tryOn, tryText } from '../game/daily.js';
import { sameRace } from '../game/ghost.js';
import { activeProfile } from '../game/profiles.js';
import { runRace } from './raceScreen.js';
import { soloRace } from './quick.js';
import { FROM_DAY } from '../sim/forecast.js';
import { localPlayers } from './quickMulti.js';
import { factsRow } from './facts.js';
import { courseLook } from './look.js';
import { copyLine } from './copyLine.js';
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
    level: 'star', str: 'allround', name: 'Race Day', players: 1, mp: localPlayers(undefined), ...(d.day >= FROM_DAY ? { wx: /** @type {const} */ ('random') } : {}) }));
  return dayRunner(race, name);
}
/** Your name on the runner everyone has. @param {Race} race @param {string} name */
export function dayRunner(race, name) {
  const P = race.player, [first, ...rest] = name.split(' ');
  if (P) Object.assign(P.ath, { first, last: rest.join(' ') || first, mono: !rest.length });
  return race;
}
/** @param {Daily} d */
const raceName = (d) => { const c = courseOf(d.course); return c ? `${c.name}, ${DIVS[d.div].short} ${xcDist(raceDistance(c, d.div))}` : ''; };

/** the page's address, for the line to send: only when it is one a friend could open */
const link = () => { try { return location.protocol === 'https:' && window.top === window ? location.origin + location.pathname : ''; } catch { return ''; } };
/** @param {Daily} d */
const share = (d) => { const t = tryOn(d.day); return t ? shareText(t, raceName(d), streak(d.day), link()) : ''; };

/** @param {number} day when the next one comes, on your clock */
const nextAt = (day) => new Date(dayStart(day + 1)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** today's race, made: a good part of the wait for its page, so the menu makes it first, and the page in a turn of its own */
export function dailyReady() { const today = dayOf(), d = dailyOn(today); return { today, d, race: courseOf(d.course) ? dailyRace(d) : null }; }
/** @param {App} app @param {ReturnType<typeof dailyReady>} [ready] */
export function dailyPage(app, { today, d, race } = dailyReady()) {
  const c = courseOf(d.course);
  if (!c || !race) { app.home(); return; }
  const mine = tryOn(today), run = streak(today), { days, best } = tries(), before = days.filter((x) => x[0] !== today).slice(0, 7);
  aheadRace({ course: c, distance: race.D, n: race.runners.length, hour: hourOf(race), wx: race.forecast?.type, solo: true }); // (its ground begun while you read)
  const fc = race.forecast;
  bandPage(app, {
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: 'Race of the day', screen: 'daily', style: 'display:grid;gap:30px', bandStyle: courseLook(c),
    head: `<p class="lead">${dayName(today)}${mine ? `. The next one is up at ${nextAt(today)}.` : ''}</p>`,
    body: `<div class="daily">
        <div class="daily-map" style="background:${c.theme.grass}"><canvas id="d-map"></canvas></div>
        <div class="daily-race"><h3>${esc(c.name)}</h3><div class="muted">${esc(c.place)}</div>
          ${factsRow([['Race', `${DIVS[d.div].label}, ${xcDist(race.D)}`], ['Starters', race.runners.length], ['Weather', fc ? [hourText(race), forecastShort(fc)].filter(Boolean).join(', ') : null]])}
          ${mine ? `<p class="daily-mine"><span>Your counted try</span><b>${tryText(mine)}</b></p>` : `<p>Your first try counts.</p>`}
          <div class="btn-row">${mine ? '<button class="btn go" data-o="share">Copy result</button><button class="btn" data-o="race">Run it again</button>' : '<button class="btn go" data-o="race">To the start line</button>'}</div></div>
        ${run || best > 1 ? `<div class="daily-run"><b>${run}</b><span>${run === 1 ? 'day' : 'days'} in a row</span>${best > run ? `<small>Your best is ${best}</small>` : ''}</div>` : ''}
      </div>
      ${mine ? '<div id="d-board" hidden></div>' : ''}
      ${before.length ? `<div><h3 class="daily-h">${before.length > 1 ? `Your last ${before.length} races` : 'Your last race'}</h3><ul class="daily-log">${before.map((t) => { const x = dailyOn(t[0]); return `<li><span>${dayName(t[0], true)}</span><span>${esc(courseOf(x.course)?.name ?? '')} <small>${esc(DIVS[x.div].short)}</small></span><b>${tryText(t)}</b></li>`; }).join('')}</ul></div>` : ''}`,
  });
  requestAnimationFrame(() => { const m = $canvas('#d-map'); if (m?.isConnected) drawMap(m, race.course, { thick: true, labels: true, casing: 'rgba(255,255,255,0.6)', labelHalo: 'rgba(255,255,255,0.9)' }); });
  if (mine) void allToday(today);
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') app.home();
    else if (b.dataset.o === 'share') void copyLine(b, share(d));
    else if (b.dataset.o === 'race') { if (dayOf() !== today) dailyPage(app); else start(app, d, race); } // (left open past midnight: the new day's)
  } });
}

/** All players' first tries, once yours is run: same course, day and runner for everyone. @param {number} day */
async function allToday(day) {
  const b = await board(dayKey(day)), el = document.querySelector('#d-board');
  if (!b?.rows.length || !(el instanceof HTMLElement)) return;
  el.innerHTML = `<h3 class="daily-h">All players, same runner</h3>${boardTable(b.rows, { trk: false, same: true, me: me().id, at: b.me })}`;
  el.hidden = false;
}

/** @param {App} app @param {Daily} d @param {Race} race @param {{ last: LastRun | null }} [rerun] */
function start(app, d, race, rerun) {
  const back = () => dailyPage(app), counts = !tryOn(d.day);
  /** @param {{ place: number, time: number | null } | null} P */
  const count = (P) => { if (counts) countTry(d.day, { place: P?.place ?? 0, of: race.runners.length, time: P?.time ?? null }); };
  // (left while watching the rest come in: your race was run, and counts as it was)
  runRace(app, { race, mode: 'player', day: counts ? d.day : null, onDone: back, continueLabel: 'Back', straight: !!rerun, last: rerun?.last,
    onEnd: () => count(race.player), onQuit: () => { count(race.player?.done ? race.player : null); back(); }, quitLabel: counts ? 'Leave (it counts as your try)' : undefined,
    again: { same: (last) => start(app, d, sameRace(race), { last }), share: () => share(d),
      note: () => { const t = tryOn(d.day); return `${counts ? 'That was your counted try' : `Your counted try today: ${t ? tryText(t) : ''}`}.`; } } });
}
