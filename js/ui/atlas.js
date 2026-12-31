// The course atlas: every course on a list, and for the one picked its map, what it is like to race, and its hills.
// A computer has them side by side; a phone has the list, and the course on a page of its own.

import { esc, fmtTime, hashStr, RNG } from '../util.js';
import { xcDist, courseStats, raceDistance, TERRAIN } from '../data/courses.js';
import { Race } from '../sim/race.js';
import { wxChoices } from '../sim/forecast.js';
import { BASE_LEVEL, scoringFor } from '../game/fields.js';
import { drawMap, drawProfile } from '../render/overview.js';
import { courseParts, slowText, REF5K } from '../sim/rating.js';
import { ratingShown } from '../sim/courseRated.js';
import { recordFor } from '../data/courseRecords.js';
import { routed, realRace } from '../sim/route.js';
import { routeNote, untraced, hasRoutes } from './routeNote.js';
import { builtCredit, hasBuilt, hasLidar, LIDAR_CREDIT } from '../render/lidar.js';
import { $, $opt, courseOf } from './screenTypes.js';
import { bandPage, onPage } from './pageKit.js';
import { courseList, listHtml } from './pickCourse.js';
import { fieldOf, quickRace } from './quick.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').DivKey} DivKey */
/** @typedef {import('./screenTypes.js').Course} Course */

/** the course flown over (coursePreview.js), with a few teams on its line @param {string} id @param {number} D */
async function lookOver(id, D) {
  const course = courseOf(id); if (!course) return;
  const { openPreview } = await import('./coursePreview.js'), page = $('#scr-page');
  if (!$opt('#a-map', page)) return; // (left by now)
  const f = fieldOf(new RNG(hashStr(id)), { divKey: 'hsB', nTeams: 6, level: BASE_LEVEL.hs });
  openPreview(page, new Race({ course, divKey: 'hsB', distance: D, entrants: f.entrants, teams: f.teams, playerIds: [], scoring: scoringFor('hs'), meetName: course.name, seed: 1 }), 'Course atlas');
}
/** where a course's map, hills and buildings are from @param {Course} c */
function sources(c) {
  const land = hasLidar(c.id) ? ` Land and trees: ${LIDAR_CREDIT[c.id] ?? 'USGS 3DEP LiDAR and NAIP photo'}.${hasBuilt(c.id) ? ` Buildings: © OpenStreetMap contributors${builtCredit(c.id)}.` : ''}` : '';
  return (c.source ? `${c.source.map === 'OpenStreetMap' ? 'Map © OpenStreetMap contributors.' : `Route from the ${c.source.map}.`} Elevation: ${c.source.elev}.${c.source.approx ? ' Approximate route.' : ''}` : 'Drawn from race descriptions.') + land + (wxChoices(c).length ? ' Weather: Iowa Environmental Mesonet and NASA POWER.' : '');
}
const upper = (/** @type {string} */ s) => s.replace(/^./, (m) => m.toUpperCase());
/** a fact on one line @param {string} label @param {string} value @param {string} [small] */
const fact = (label, value, small = '') => `<div class="pl-row"><span><b>${label}</b>${small ? `<small>${small}</small>` : ''}</span>${value ? `<i>${value}</i>` : ''}</div>`;

/** @param {App} app @param {string} [sel] */
export function atlas(app, sel = 'vcp') {
  let /** the race shown, in meters (0: the longest with a real route) */ dist = 0, /** on a phone: the course's own page, not the list */ one = false, from = 0;
  /** @type {ReturnType<typeof courseList> | null} */ let list = null;
  const render = () => {
    const lap = courseOf(sel);
    if (!lap) return;
    const same = app.pageKey === 'atlas' && !!$opt('#scr-page.on .c-list'); // (another course picked: the same list)
    const rates = /** @type {[DivKey, string][]} */ ([['hsB', 'High school'], ['colW', 'College women'], ['colM', 'College men'], ['proM', 'Senior']]).map(([k, l]) => ({ l, ...ratingShown(lap, raceDistance(lap, k)) })).filter((x, i, a) => a.findIndex((y) => y.D === x.D) === i);
    // the race picked, on its own route: its map, climb, ground and profile (a course with none shows its lap)
    const real = hasRoutes(lap), traced = rates.filter((x) => { const r = realRace(lap, x.D); return r && !r.ours; });
    const cr = (real && (rates.find((x) => x.D === dist) ?? traced.at(-1))) || rates[0], c = routed(lap, cr.D), st = courseStats(c), race = c !== lap;
    const note = real ? routeNote(lap, cr.D) : untraced(lap, rates.map((x) => x.D)), parts = courseParts(cr);
    /** the real records at this distance */ const recs = /** @type {[DivKey, string][]} */ ([['hsB', 'boys'], ['hsG', 'girls'], ['colM', 'men'], ['colW', 'women']]).flatMap(([k, l]) => { const r = recordFor(c.id, k, cr.D); return r ? [/** @type {[string, typeof r]} */ ([l, r])] : []; });
    /** @type {Record<string, number>} */
    const surf = {};
    for (const s of c.s) surf[s[3]] = (surf[s[3]] || 0) + (s[1] - s[0]);
    const ground = Object.entries(surf).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${/** @type {Record<string, { label: string }>} */ (TERRAIN)[k].label} ${Math.round((v / c.lap) * 100)}%`).join(', ').toLowerCase();
    const go = `<button class="btn go" data-race="${c.id}">Race here</button><button class="lk-a" data-look="${cr.D}">See the course</button>`;
    const figs = [['Lap', `${(lap.lap / 1000).toFixed(2)} km`], ['Climb', `${st.gain} m`], ['Race day', `${c.temp}°C`], ['Than a track', slowText(cr.sec5k, 'The same')]];
    bandPage(app, {
      look: { k: 'trail', scene: 'xc-1' }, screen: 'atlas', keep: same ? '.c-list' : '', pageCls: `at-page${one ? ' at-one' : ''}`, title: 'Course atlas',
      crumbs: `<button class="btn ghost small${one ? ' pc' : ''}" data-nav="home">← Menu</button>${one ? '<button class="btn ghost small ph" data-nav="list">← All courses</button>' : ''}`,
      body: `<div class="c-list">${same ? '' : listHtml(false)}</div>
        <div class="at-c"><div class="pl q-card"><div class="thumb at-map" style="background:${c.theme.grass}"><canvas id="a-map"></canvas></div>
          <div class="meta"><h3>${esc(c.name)}</h3><div class="where">${esc(c.place)}</div><p>${esc(c.blurb)}</p></div><div class="at-go">${go}</div></div></div>
        <div class="at-f"><div class="pl">${real ? `<div class="at-race"><b>Race</b><div class="seg" data-k="dist">${rates.map((x) => `<button data-dist="${x.D}" class="${x === cr ? 'on' : ''}">${esc(xcDist(x.D))}</button>`).join('')}</div></div>` : ''}
          <dl class="at-figs">${figs.map(([l, v]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>
          ${parts.length ? fact('What makes it slow', '', esc(upper(parts.join(', ')))) : ''}${fact(`A ${fmtTime(REF5K, 0)} track runner`, `${fmtTime(REF5K + cr.sec5k, 0)} here`)}${
          real || rates.length < 2 ? '' : fact('Than a track over 5K, by race', '', rates.map((x) => `${esc(x.l)} ${esc(xcDist(x.D))} ${slowText(x.sec5k, 'the same')}`).join(', '))}${fact('Ground', upper(ground))}${
          recs.length ? fact(`Course record, ${esc(xcDist(cr.D))}`, '', `${recs.map(([l, r]) => `${upper(l)} <b>${fmtTime(r.t)}</b> ${esc(r.who)}, ${r.year}`).join('<br>')}<br>Race it with Ghost, in the race's settings.`) : ''}${
          c.own ? (note ? `<p class="q-note at-note">${esc(note)}</p>` : '') : `${fact('Known for', '', esc(String(c.meets).replace(/ · /g, ', ')))}<details><summary class="pl-row"><b>Where the map comes from</b></summary><p class="q-note at-note">${note ? `${esc(note)}<br>` : ''}${esc(sources(c))}</p></details>`}</div>
          <div class="pl"><h3 class="pl-h">Hills<small>${race ? `the ${esc(xcDist(cr.D))}` : 'one lap'}</small></h3><div class="at-prof"><canvas id="a-prof"></canvas></div></div></div>`,
      foot: one ? `<div class="foot-bar at-foot">${go}</div>` : '',
    });
    requestAnimationFrame(() => draw(c));
    if (same) list?.mark(); else list = courseList($('#scr-page .c-list'), { sel: () => sel, div: 'hsB' });
  };
  const draw = (/** @type {Course} */ c) => {
    const map = /** @type {HTMLCanvasElement | null} */ ($opt('#a-map')), prof = /** @type {HTMLCanvasElement | null} */ ($opt('#a-prof'));
    if (map?.offsetParent) drawMap(map, c, { thick: true, labels: true, casing: 'rgba(255,255,255,0.6)', labelHalo: 'rgba(255,255,255,0.9)' });
    if (prof?.offsetParent) drawProfile(prof, { course: c, labels: true, axis: true, surface: true, bg: '#0c0d0c' });
  };
  const page = $('#scr-page');
  render();
  // (a phone's list has no maps: they are drawn where the window is made wide enough to show them)
  const wide = matchMedia('(min-width: 900px)'), widen = () => { if ($opt('#scr-page.on #a-map')) render(); else wide.removeEventListener('change', widen); };
  wide.addEventListener('change', widen);
  onPage({ click: (b) => {
    if (list?.press(b)) return;
    if (b.dataset.nav === 'home') app.home();
    else if (b.dataset.nav === 'list') { one = false; render(); page.scrollTop = from; }
    else if (b.dataset.race) quickRace(app, { course: b.dataset.race });
    else if (b.dataset.look) void lookOver(sel, Number(b.dataset.look));
    else if (b.dataset.dist) { dist = Number(b.dataset.dist); render(); }
    else if (b.dataset.course) { if (!one) from = page.scrollTop; sel = b.dataset.course; dist = 0; one = true; render(); if (!wide.matches) page.scrollTop = 0; }
  }, input: (t) => list?.input(t), key: (e, t) => list?.key(e, t) });
}
