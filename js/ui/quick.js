// Quick race setup and the course atlas.

import { esc, RNG, store, clamp, fmtTime, hashStr } from '../util.js';
import { COURSES, TRACK_EVENTS, eventName, xcDist, courseStats, raceDistance, TERRAIN } from '../data/courses.js';
import { NameBook } from '../sim/naming.js';
import { Race } from '../sim/race.js';
import { cleanWx, dayFor, wxAt, wxChoices } from '../sim/forecast.js';
import { makeField, BASE_LEVEL, scoringFor } from '../game/fields.js';
import { drawMap, drawProfile, mapNear, preloadThumbs } from '../render/overview.js';
import { isSprint, sprintsFor } from '../data/sprints.js';
import { RELAYS, RELAY_FIELDS, isRelay, relayShort, relayTeamCount, quickRelay, relayEventsFor } from '../sim/relay.js';
import { courseParts, secText, REF5K } from '../sim/rating.js';
import { ratingShown, ratingShownSteps } from '../sim/courseRated.js';
import { recordFor } from '../data/courseRecords.js';
import { routed, routedSteps, isRouted, realRace } from '../sim/route.js';
import { distancesOf, pickedDistance } from '../sim/distances.js';
import { routeNote, untraced, hasRoutes } from './routeNote.js';
import { builtCredit, hasBuilt, hasLidar, LIDAR_CREDIT } from '../render/lidar.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { PICKS, cleanPick, hourOfSetup } from '../data/hours.js';
import { isSteeple, evShort, H100, H110 } from '../data/events.js';
import { ovalOf } from '../data/oval.js';
import { pickSpecialists, liftFront } from '../sim/trackEvents.js';
import { meetFront, setMeet } from '../game/meetFront.js';
import { onPad } from './screenFit.js';
import { playersBlock, onPlayersClick, readNames, localPlayers, localRace, maxLocal, splitOn, fieldSize } from './quickMulti.js';
import { sameRace } from '../game/ghost.js';
import { CutRace, RULES as CUT_RULES, cutRule, roomFor, rulesText } from '../sim/guillotine.js';
import { courseLook } from './look.js';
import { $, $$, $opt, courseOf, DIVS, newAthlete } from './screenTypes.js';
import { bandPage, footBar, onPage, segButtons } from './pageKit.js';
import { courseFolds, foldsHtml, foldsOf } from './courseFold.js';
import { findBox, findCourses, foundLine } from './courseFind.js';
import { ownCourses } from '../game/ownStore.js';
import '../render/ownPicture.js';

/** @typedef {typeof import('./raceCode.js')} RaceCode */
/** @type {RaceCode | null} the code only a race needs, once it is here */ let code = null;
/** @type {Promise<RaceCode> | null} */ let codeP = null;
/** It, asked for once and kept (and again, if it didn't come). */
export const raceCode = () => (codeP ??= import('./raceCode.js').then((m) => (code = m), (e) => { codeP = null; throw e; }));
/** Done with it: at once if it is here. If it won't come, a press on Race says so. @param {(m: RaceCode) => void} f */
const withCode = (f) => { if (code) f(code); else raceCode().then(f, () => {}); };

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Tier} Tier */
/** @typedef {import('./screenTypes.js').DivKey} DivKey */
/** @typedef {import('./screenTypes.js').Course} Course */
/** @typedef {import('./screenTypes.js').Team} Team */
/** @typedef {import('./screenTypes.js').NewAthlete} NewAthlete */
/** @typedef {'dual' | 'inv' | 'champ'} FieldKey */
/** @typedef {{ k: FieldKey, label: string, n: number, lvl: number }} Field */
/** @typedef {{ label: string, sub: string, mod: Record<string, number>, hrd?: number, track?: boolean }} Strength */
/** @typedef {'varsity' | 'star' | 'phenom'} Level */
/**
 * @typedef {{ kind: 'xc' | 'track', track: string, course: string, ev: Partial<Record<Tier, number | string>>, div: DivKey,
 *   field: FieldKey, role: 'race' | 'watch', level: Level, str: string, name: string, leg?: number | string, players: number,
 *   mp: ReturnType<typeof localPlayers>, screen?: string, rules?: 'race' | 'cuts', cuts?: import('../sim/guillotine.js').CutRule,
 *   hour?: import('../data/hours.js').Hour | 'random', wx?: import('../data/climate.js').WxKind | 'random', far?: boolean, dist?: number }} QuickState dist: the cross country race's meters, where they aren't the division's own (0). far: pro men's long track races as they are run now (RaceConfig; none in a race everyone has the same). hour: the time of day (none: its meet's own); wx: the
 *   weather (none: as it was before there was a choice), for the races everyone has the same: daily.js, sameRunner.js)
 */
/** @typedef {{ team: Team, athletes: NewAthlete[] }} Entry */
/** @typedef {{ divKey: DivKey, nTeams: number, level?: number, include?: Entry[], perTeam?: number, avoid?: NewAthlete[], event?: number }} FieldOpts */

const fieldOf = /** @type {(rng: RNG, o: FieldOpts) => { entrants: { ath: NewAthlete, teamId: string }[], teams: Record<string, Team> }} */ (/** @type {unknown} */ (makeField));
const relayRace = /** @type {(o: { course: Course, divKey: DivKey, relay: string, field: FieldKey, me: NewAthlete | null, team: Team, leg: number, goalBy: Level, meetName: string, hour?: QuickState['hour'] }) => ReturnType<typeof quickRelay>} */ (/** @type {unknown} */ (quickRelay));
const teamCount = /** @type {(k: string, field: FieldKey, c: Course) => number} */ (/** @type {unknown} */ (relayTeamCount));

/** each course's rating at a distance, worked out once a session @type {Map<string, ReturnType<typeof ratingShown> | null>} */
const rated = new Map();
/** @param {Course} c @param {number} D */
const cardRating = (c, D) => {
  const k = `${c.id}|${D}`;
  if (!rated.has(k)) { try { rated.set(k, ratingShown(c, D)); } catch (e) { console.warn('course rating', e); rated.set(k, null); } }
  return rated.get(k) ?? null;
};
/** the same, a piece at a time @param {Course} c @param {number} D */
function* cardRatingSteps(c, D) {
  if (!rated.has(`${c.id}|${D}`)) { try { yield* ratingShownSteps(c, D); } catch { /* cardRating says */ } }
  return cardRating(c, D);
}
/** @param {ReturnType<typeof ratingShown> | null} cr */
const crateHtml = (cr) => (cr ? `<span class="crate" title="Slower than a track, for a 15:00 5K runner"><b>${secText(cr.sec5k)}</b> per 5K</span>` : '');
/** a course's map and figures, for a race of D meters @param {Course} c @param {number} D */
const courseInside = (c, D) => {
  const st = courseStats(c), k = `${c.id}|${D}`;
  // a rating not yet worked out is filled in after the page is up (all of them at once held the page up a second)
  return `<div class="thumb" style="background:${c.theme.grass}"><canvas data-map="${c.id}" data-d="${D}"></canvas></div><div class="meta"><h4>${esc(c.name)}</h4><div class="where">${esc(c.place)}</div><dl class="stats"><div><dt>Climb</dt><dd>${st.perKm} m/km</dd></div><div><dt>Mud</dt><dd>${Math.round(c.mud * 10)}/10</dd></div><div><dt>Race day</dt><dd>${c.temp}°C</dd></div></dl><div class="stats one" data-crate="${c.id}" data-d="${D}">${rated.has(k) ? crateHtml(rated.get(k) ?? null) : ''}</div>`;
};
/** @param {Course} c @param {string} sel @param {DivKey} divKey */
const courseCard = (c, sel, divKey) => `<button class="ccard ${c.id === sel ? 'on' : ''}" data-course="${c.id}">${courseInside(c, raceDistance(c, divKey))}</div></button>`;
/** the search over the cards @param {string} find what's typed */
const finder = (find) => `<div class="cfind">${findBox('c-find', esc(find))}<span class="muted" id="c-found" role="status"></span></div>`;
/** only the cards that fit what's typed @param {string} find */
function sift(find) {
  const own = ownCourses().length, found = findCourses(find, own > 0), say = $opt('#c-found');
  for (const b of $$('.ccard[data-course]')) {
    const was = b.hidden, cv = b.querySelector('canvas');
    b.hidden = !!found && !found.has(String(b.dataset.course));
    // (its turn to be painted came while it was put away, which leaves it blank: painted now)
    if (was && !b.hidden && cv && !cv.width) { delete cv.dataset.painted; thumbObs?.observe(cv); }
  }
  if (say) say.textContent = foundLine(find, found, own);
}
/** Enter in the search takes the first course found @param {KeyboardEvent} e @param {HTMLElement} t @param {string} find */
function firstFound(e, t, find) {
  if (e.key !== 'Enter' || t.id !== 'c-find' || !find.trim()) return;
  e.preventDefault();
  /** @type {HTMLElement | null} */ ($opt('.ccard[data-course]:not([hidden])'))?.click();
}
/** one job a moment, so the page stays live while they're done @param {(() => void)[]} jobs */
let trickleGen = 0;
/** (a new page's jobs stop the last page's; and none are done once the page is hidden: a race had started over them)
 * @param {(() => void)[]} jobs */
const trickle = (jobs) => {
  const gen = ++trickleGen;
  const next = () => { if (gen !== trickleGen) return; const j = jobs.shift(); if (!j) return; j(); setTimeout(next, 0); };
  requestAnimationFrame(() => setTimeout(next, 0));
};
/** @type {IntersectionObserver | null} */
let thumbObs = null;
/** what the first scroll of the page does */
let scrolled = () => {};
/** the course maps on the cards (lazy-loaded as cards near the viewport) and ratings for visible cards */
export const paintCourseThumbs = () => {
  thumbObs?.disconnect(); window.removeEventListener('scroll', scrolled, true);
  const cvs = $$('canvas[data-map]');
  /** @type {HTMLElement[]} */ const rateQueue = [];
  let rateTimer = 0;
  /** the one being worked out @type {{ el: HTMLElement, g: ReturnType<typeof cardRatingSteps> } | null} */ let rating = null;
  // (none of it under a race: the first cards' ratings took a third of its first seconds, for a page nobody could see)
  const away = () => !$('#scr-page').classList.contains('on');
  const pumpRates = () => {
    rateTimer = 0;
    if (away() && cvs[0]?.isConnected) { rateTimer = window.setTimeout(pumpRates, 500); return; }
    const t0 = performance.now();
    while ((rating || rateQueue.length) && performance.now() - t0 < 8) {
      if (!rating) {
        const el = rateQueue.shift(), c = courseOf(el?.dataset.crate ?? '');
        if (!el?.isConnected || el.innerHTML || !c) continue;
        rating = { el, g: cardRatingSteps(c, Number(el.dataset.d)) };
      }
      if (!rating.el.isConnected) { rating = null; continue; }
      const r = rating.g.next();
      if (r.done) { rating.el.innerHTML = crateHtml(r.value); rating = null; }
    }
    if (rating || rateQueue.length) rateTimer = window.setTimeout(pumpRates, 16);
  };
  /** maps to paint, one a task, so the page is up first and stays live @type {(() => void)[]} */ const mapQueue = [];
  let mapTimer = 0;
  const pumpMaps = () => { mapTimer = 0; if (away() && cvs[0]?.isConnected) { mapTimer = window.setTimeout(pumpMaps, 500); return; } mapQueue.shift()?.(); if (mapQueue.length) mapTimer = window.setTimeout(pumpMaps, 0); };
  const mapLater = (/** @type {() => void} */ f) => { mapQueue.push(f); if (!mapTimer) mapTimer = window.setTimeout(pumpMaps, 0); };
  const paintOne = (/** @type {HTMLCanvasElement} */ cv) => {
    if (cv.dataset.painted) return true;
    if (!cv.isConnected || !cv.clientWidth || !cv.offsetParent) return false;
    cv.dataset.painted = '1';
    const base = courseOf(String(cv.dataset.map)), D = Number(cv.dataset.d || 0);
    // (a course's own route is a moment's work the first time: each in its turn, as a row of cards at once held up the scrolling)
    /** @type {Generator<void, Course> | undefined} */ let way;
    if (base && D && !isRouted(base, D)) mapLater(function piece() { const r = (way ??= routedSteps(base, D)).next(); if (!r.done) { mapQueue.unshift(piece); return; } const c = r.value; if (cv.offsetParent) paintMap(cv, c); else if (cv.isConnected) { delete cv.dataset.painted; thumbObs?.observe(cv); } else delete cv.dataset.painted; }); // (put away meanwhile: when it's next in sight)
    else paintMap(cv, base && D ? routed(base, D) : base);
    const card = cv.closest('.ccard'), el = card?.querySelector('[data-crate]');
    if (el instanceof HTMLElement && !el.innerHTML) {
      rateQueue.push(el);
      if (!rateTimer) rateTimer = window.setTimeout(pumpRates, 0);
    }
    return true;
  };
  const paintMap = (/** @type {HTMLCanvasElement} */ cv, /** @type {Course | undefined} */ course) => {
    const opts = { casing: 'rgba(255,255,255,0.55)' };
    let begun = false;
    const draw = () => {
      if (begun || !cv.isConnected) return;
      begun = true;
      // (its region was closed while it waited: nothing can be drawn on it now, so it's done when it's next in sight)
      if (!cv.offsetParent) { delete cv.dataset.painted; thumbObs?.observe(cv); return; }
      drawMap(cv, course, opts);
    };
    const near = mapNear(cv, course, opts, () => { if (!begun) mapLater(draw); });
    // (painted before: at once, so a page made again is never seen without them. A photograph on the way is given a moment:
    // the map drawn in its place was thrown away as it came, and nine of them held the page up over half a second)
    if (near === 2) draw(); else if (near) mapLater(draw); else setTimeout(() => { if (!begun) mapLater(draw); }, 250);
  };
  if (typeof IntersectionObserver === 'function') {
    thumbObs = new IntersectionObserver((entries, obs) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const cv = /** @type {HTMLCanvasElement} */ (e.target);
        if (paintOne(cv)) obs.unobserve(cv);
      }
    }, { root: $('#scr-page'), rootMargin: '600px' }); // (the page is what scrolls: a margin around the window alone counts for nothing inside it)
    for (const cv of cvs) thumbObs.observe(cv);
    // Paint any cards already visible once layout settles (handles screen-switch timing)
    requestAnimationFrame(() => {
      const vh = window.innerHeight || 900;
      for (const cv of cvs) {
        if (cv.dataset.painted || !cv.isConnected) continue;
        const r = cv.getBoundingClientRect();
        if (r.width > 0 && r.bottom >= -600 && r.top <= vh + 600 && paintOne(/** @type {HTMLCanvasElement} */ (cv))) thumbObs?.unobserve(cv);
      }
    });
    // The rest of the photographs once the page is scrolled, those from here on first, or after a while on it. (They
    // were all fetched as it opened, 1.5 MB: on a slow phone the race itself was ready 2 to 3 seconds later for them.)
    let begun = false;
    const grid = /** @type {HTMLElement | null | undefined} */ (cvs[0]?.closest('.courses, .q-picked')); // (the first card may be put away: sift)
    const rest = scrolled = () => {
      if (begun || scrolled !== rest) return;
      begun = true;
      const at = Math.max(0, cvs.findIndex((cv) => cv.getBoundingClientRect().bottom > 0));
      preloadThumbs([...cvs.slice(at), ...cvs.slice(0, at)].map((cv) => String(cv.dataset.map)), () => scrolled === rest && !!grid?.offsetParent);
    };
    window.addEventListener('scroll', rest, { once: true, capture: true, passive: true });
    setTimeout(() => { if (grid?.offsetParent) rest(); }, 6000);
  } else {
    trickle(cvs.map((cv) => () => { paintOne(/** @type {HTMLCanvasElement} */ (cv)); }));
  }
};
/** a track's @param {Course} c */
export const trackInside = (c) => `<div class="thumb" style="background:${c.theme.grass}"><canvas data-map="${c.id}"></canvas></div><div class="meta"><h4>${esc(c.name)}</h4><div class="where">${esc(c.place)}</div><dl class="stats"><div><dt>Track</dt><dd><i style="display:inline-block;width:10px;height:10px;vertical-align:-1px;margin-right:5px;background:${c.surface}"></i>${c.indoor ? `${c.lap} m ${c.oval?.bank ? 'banked' : 'flat'}, indoors` : '400 m outdoors'}</dd></div><div><dt>Race day</dt><dd>${c.temp}°C</dd></div></dl>`;
/** @param {Course} c @param {string} sel */
const trackCard = (c, sel) => `<button class="ccard ${c.id === sel ? 'on' : ''}" data-track="${c.id}">${trackInside(c)}</div></button>`;
/** @param {Course} c @param {number} D */
const routeLine = (c, D) => { const t = routeNote(c, D); return t && `<p class="about muted">${esc(t)}</p>`; };
/** how far this race goes @param {Course} c @param {Pick<QuickState, 'div' | 'dist'>} st */
const meters = (c, st) => pickedDistance(c, st.div, st.dist);
/** the one picked, on top of the rest @param {QuickState} st */
const pickedCard = (st) => {
  const trk = st.kind === 'track', c = courseOf(trk ? st.track : st.course);
  return c ? `<div class="ccard on">${trk ? trackInside(c) : courseInside(c, meters(c, st))}<p class="about">${esc(c.blurb)}</p></div></div>` : '';
};

/** @type {Record<string, Strength>} */
export const STRENGTHS = {
  allround: { label: 'All-rounder', sub: 'No weak spot', mod: {} },
  kicker: { label: 'Kicker', sub: 'Fast finish', mod: { kck: 12, spd: 6, end: -2, hil: -3 } },
  grinder: { label: 'Grinder', sub: 'Goes long', mod: { end: 3, con: 4, kck: -8, spd: -5 } },
  climber: { label: 'Climber', sub: 'Strong uphill', mod: { hil: 14, kck: -5, spd: -3 } },
  mudder: { label: 'Mudder', sub: 'Good in mud', mod: { mud: 15, hil: 3, kck: -5, spd: -4 } },
  steepler: { label: 'Steepler', sub: 'Clean over barriers', mod: { kck: -3, spd: -2 }, hrd: 18, track: true },
};
/** @type {Record<Level, number>} */
const GOAL = { varsity: 0.25, star: 0.08, phenom: 0 };
/** @type {{ k: Level, label: string, off: number, sub: string }[]} */
export const LEVELS = [{ k: 'varsity', label: 'Varsity', off: 0, sub: '' }, { k: 'star', label: 'Star', off: 9, sub: 'Top ten' }, { k: 'phenom', label: 'Phenom', off: 18, sub: 'Favorite' }];
const levelOff = (/** @type {Level} */ k) => LEVELS.find((l) => l.k === k)?.off ?? 0;

/** @type {Record<Tier, Field[]>} */
const TRACK_FIELDS = {
  hs: [{ k: 'dual', label: 'Dual meet', n: 8, lvl: 2 }, { k: 'inv', label: 'Invitational', n: 12, lvl: 8 }, { k: 'champ', label: 'State final', n: 14, lvl: 17 }],
  college: [{ k: 'dual', label: 'Dual meet', n: 8, lvl: 2 }, { k: 'inv', label: 'Invitational', n: 14, lvl: 7 }, { k: 'champ', label: 'NCAA final', n: 16, lvl: 13 }],
  pro: [{ k: 'dual', label: 'Grand prix', n: 10, lvl: 0 }, { k: 'inv', label: 'Diamond League', n: 14, lvl: 2 }, { k: 'champ', label: 'World final', n: 16, lvl: 3 }],
};
/** @type {Record<Tier, Field[]>} */
const FIELDS = {
  hs: [{ k: 'dual', label: 'Dual meet', n: 2, lvl: 0 }, { k: 'inv', label: 'Invitational', n: 12, lvl: 4 }, { k: 'champ', label: 'Championship', n: 22, lvl: 13 }],
  college: [{ k: 'dual', label: 'Dual meet', n: 2, lvl: 0 }, { k: 'inv', label: 'Invitational', n: 14, lvl: 3 }, { k: 'champ', label: 'Nationals', n: 30, lvl: 10 }],
  pro: [{ k: 'dual', label: 'Grand prix', n: 4, lvl: 0 }, { k: 'inv', label: 'Area champs', n: 8, lvl: 1 }, { k: 'champ', label: 'World champs', n: 14, lvl: 4 }],
};
/** @param {{ n: number }} f @param {number} D @param {Course | null} [c] */
export const trackN = (f, D, c) => {
  if (D === 800) return Math.min(f.n, c?.oval ? ovalOf(c).lanes : 8);
  if (D === 1000) return Math.min(f.n, 10);
  if (isSteeple(D)) return Math.min(f.n, 14);
  return D >= 10000 ? Math.round(f.n * 1.5) : f.n;
};
/** @type {Record<Tier, string>} */
const INDOOR_CHAMP = { hs: 'Indoor nationals', college: 'NCAA Indoors', pro: 'US Indoors' };
/** @type {Record<Tier, string>} */
const INDOOR_INV = { hs: 'Invitational', college: 'Invitational', pro: 'Indoor Tour' };
/** @param {Tier} tier @param {boolean} trk @param {Course | null} [course] @returns {Field[]} */
export const fieldsFor = (tier, trk, course) => (!trk ? FIELDS[tier] : TRACK_FIELDS[tier].map((f) => (!course?.indoor || f.k === 'dual' ? f : { ...f, label: (f.k === 'champ' ? INDOOR_CHAMP : INDOOR_INV)[tier] })));
/** @param {Tier} tier @returns {Team} */
const yourTeam = (tier) => ({ id: 'tYOU', name: tier === 'pro' ? 'Harrier International' : 'Harrier Track Club', short: 'HTC', colors: ['#e2231a', '#ffffff'], kitStyle: 'sash' });

/** @param {RNG} rng @param {QuickState} st @param {number} L @param {Tier} tier */
function makeMe(rng, st, L, tier) {
  const [first, ...rest] = st.name.split(' ');
  const me = newAthlete(rng, { sex: DIVS[st.div].sex, level: L, tactic: 'pack', first, last: rest.join(' ') || first, nation: tier === 'pro' ? 'USA' : null });
  if (!rest.length) me.mono = true;
  const a = /** @type {Record<string, number>} */ (me.a);
  Object.assign(a, { end: L, spd: L - 3, hil: L - 3, mud: L - 4, kck: L - 3, iq: L - 2, con: L });
  for (const [k, d] of Object.entries(STRENGTHS[st.str].mod)) a[k] += d;
  for (const k of Object.keys(a)) a[k] = Math.round(clamp(a[k], 20, 99));
  return me;
}

/** a course picked before, or another if the game no longer has it (the page never opened) @param {string | undefined} id @param {string} or */
const kept = (id, or) => (id && courseOf(id)?.id) || or;
/** @param {Partial<QuickState>} s @param {{ course?: string, track?: string }} preset @returns {QuickState} */
export function quickState(s, preset) {
  let kind = preset.track ? 'track' : (s.kind ?? 'xc');
  if (preset.course) kind = 'xc';
  return {
    kind, track: kept(preset.track ?? s.track, 'hayward'), ev: s.ev && typeof s.ev === 'object' ? s.ev : {}, course: kept(preset.course ?? s.course, 'vcp'), div: s.div && Object.hasOwn(DIVS, s.div) ? s.div : 'hsB', // (a damaged save kept the page from opening)
    field: s.field ?? 'inv', role: s.role ?? 'race', rules: s.rules === 'cuts' ? 'cuts' : 'race', cuts: cutRule(s.cuts) ?? 'standard', level: LEVELS.some((l) => l.k === s.level) ? /** @type {QuickState['level']} */ (s.level) : 'star', str: s.str && s.str in STRENGTHS ? s.str : 'allround',
    name: s.name ?? 'Jordan Reyes', leg: s.leg, hour: cleanPick(s.hour) ?? 'random', wx: cleanWx(s.wx) ?? 'random', far: true, players: clamp(Number(s.players) || 1, 1, 4), mp: localPlayers(s.mp), screen: s.screen, dist: Number(s.dist) || 0,
  };
}
/** the course picked, so the page opens on it next time, raced or not (the rest is kept once it's raced) @param {QuickState} st */
export const keepPick = ({ kind, course, track }) => store.set('harrier.quick', { ...(store.get('harrier.quick') ?? {}), kind, course, track });
/** @param {QuickState} st */
function settle(st) {
  const tier = DIVS[st.div].tier, trk = st.kind === 'track', tc = courseOf(st.track), fields = fieldsFor(tier, trk, tc), indoor = !!tc?.indoor;
  const evs = /** @type {number[]} */ (indoor ? INDOOR_QUICK[tier] : TRACK_EVENTS[tier]), rels = /** @type {string[]} */ (relayEventsFor(tier, tc)), spr = sprintsFor(st.div, indoor);
  // (the men's high hurdles are the women's 100: the same race when the division is changed)
  if (Number(st.ev[tier]) === H110 || Number(st.ev[tier]) === H100) st.ev[tier] = DIVS[st.div].sex === 'F' ? H100 : H110;
  if (!evs.includes(Number(st.ev[tier])) && !rels.includes(String(st.ev[tier])) && !spr.some((e) => String(e) === String(st.ev[tier]))) st.ev[tier] = indoor && evs.includes(1609) ? 1609 : evs[evs.length > 2 ? 1 : 0];
  const tev = st.ev[tier], rel = trk && isRelay(tev) ? RELAYS[tev] : null;
  const xc = courseOf(st.course), D = xc && meters(xc, st);
  if (xc) st.dist = D === raceDistance(xc, st.div) ? 0 : D; // (one this course isn't run over: the division's own)
  if (rel && !(Number(st.leg) < rel.legs.length)) st.leg = rel.legs.length - 1;
  if (!fields.some((f) => f.k === st.field)) st.field = 'inv';
  if (!trk && STRENGTHS[st.str].track) st.str = 'allround';
  /** a sprint, a hurdles race or the 4x100: run on a screen of its own (sprintScreen.js) */ const dash = trk && isSprint(tev) ? tev : null;
  st.players = Math.min(st.players, maxLocal());
  return { tier, trk, fields, evs, rels, rel, spr, dash, f: fields.find((x) => x.k === st.field) ?? fields[1] };
}
/** @typedef {ReturnType<typeof settle>} Settled */
/** how far: every distance the course is run over, whoever is running @param {QuickState} st @param {boolean} trk */
function distRow(st, trk) {
  const c = trk ? undefined : courseOf(st.course), Ds = c ? distancesOf(c) : [];
  return c && Ds.length > 1 ? `<div><span class="label">Distance</span><div class="seg" data-k="dist">${segButtons(Ds.map((d) => [d, esc(xcDist(d))]), meters(c, st))}</div></div>` : '';
}
/** the time of day: random, or one picked (none under a roof) @param {QuickState} st @param {Settled} s */
function hourRow(st, { trk }) {
  if (courseOf(trk ? st.track : st.course)?.indoor) return '';
  return `<div><span class="label">Time of day</span><div class="seg" data-k="hour">${PICKS.map(([v, t]) => `<button data-v="${v}" class="${v === (st.hour ?? 'random') ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
}
/** the weather: random, or one of what comes there on race day @param {QuickState} st @param {Settled} s */
function wxRow(st, { trk }) {
  const opts = wxChoices(courseOf(trk ? st.track : st.course)), on = st.wx && opts.some(([k]) => k === st.wx) ? st.wx : 'random';
  return opts.length ? `<div><span class="label">Weather</span><div class="seg" data-k="wx">${segButtons([['random', 'Random'], ...opts], on)}</div></div>` : '';
}
/** @param {QuickState} st @param {Settled} s @returns {import('./facts.js').Fact[]} */
function summary(st, { tier, trk, rel, dash, f }) {
  const div = DIVS[st.div].label, c = courseOf(trk ? st.track : st.course);
  if (!c) return [];
  if (rel) return [['Stadium', c.name], ['Race', `${div} ${rel.name}`], ['Field', `${teamCount(rel.key, st.field, c)} teams`]];
  if (!trk) return [['Course', c.name], ['Race', `${div}, ${xcDist(meters(c, st))}`], ['Field', `${f.n} teams`]];
  if (dash) return [['Stadium', c.name], ['Race', `${div} ${eventName(/** @type {number} */ (dash))}`], ['Field', st.field === 'dual' ? 'straight final' : 'heats and a final']];
  const D = Number(st.ev[tier]);
  return [['Stadium', c.name], ['Race', `${div} ${eventName(D)}`], ['Field', `${trackN(f, D, c)} runners`]];
}

/** on a computer the settings stay in sight beside a long list of courses: how far up they may go before they stop */
const besideCourses = typeof ResizeObserver === 'function' ? new ResizeObserver(([e]) => {
  const el = /** @type {HTMLElement} */ (e.target);
  el.style.setProperty('--stick', `${Math.min(24, Math.round(window.innerHeight - 100 - e.contentRect.height))}px`);
}) : { observe() {}, disconnect() {} };
// Enter with nothing picked out goes to the start line, as the button at the foot does (it's a long way there by Tab). One
// still held from the menu doesn't.
if (typeof document !== 'undefined') document.addEventListener?.('keydown', (e) => {
  if (e.key !== 'Enter' || e.repeat || e.defaultPrevented || e.target !== document.body) return;
  const go = $opt('#scr-page.on #q-go');
  if (!go?.offsetParent || $opt('#modal:not([hidden])')) return;
  e.preventDefault(); // (or the same press goes on to the start sheet's button)
  go.click();
});
/** @param {App} app @param {{ course?: string, track?: string, tf?: boolean }} [preset] */
export function quickRace(app, preset = {}) {
  const st = quickState(store.get('harrier.quick') ?? {}, preset);
  if (preset.course || preset.track) keepPick(st);
  if (preset.tf) for (const { tier } of Object.values(DIVS)) st.ev[tier] ??= '100'; // (from the title page's Track and field: a sprint, until something was picked)
  let early = 0, cardsOf = '', find = '';
  /** the regions opened @type {Set<string>} */ const open = new Set();
  /** @type {ReturnType<typeof courseFolds> | null} */ let folds = null;
  const render = () => {
    const s = settle(st), { tier, trk, fields, evs, rels, rel, spr, dash, f } = s, ev = String(st.ev[tier]);
    const seg = (/** @type {string} */ k, /** @type {string} */ label, /** @type {[string | number, string][]} */ opts) => `<div><span class="label">${label}</span><div class="seg" data-k="${k}">${opts.map(([v, txt]) => `<button data-v="${v}" class="${String(v) === String(st[/** @type {keyof QuickState} */ (k)]) ? 'on' : ''}">${txt}</button>`).join('')}</div></div>`;
    const evBtns = (/** @type {(string | number)[]} */ xs, /** @type {(x: any) => string} */ txt, /** @type {(x: any) => string} */ title) => xs.map((d) => `<button data-v="${d}" class="${ev === String(d) ? 'on' : ''}"${title(d)}>${txt(d)}</button>`).join('');
    // (another course picked, or a setting that says nothing on the cards: the same cards, their maps drawn already)
    const cards = trk ? 'track' : `xc ${st.div}`, same = cards === cardsOf && app.pageKey === 'quick' && !!$opt('#scr-page.on .q-courses'), rows = foldsOf(trk, trk ? [] : ownCourses());
    if (cards.slice(0, 2) !== cardsOf.slice(0, 2)) { open.clear(); find = ''; }
    cardsOf = cards;
    const strs = Object.entries(STRENGTHS).filter(([, t]) => trk || !t.track);
    const [[, place], ...facts] = summary(st, s), line = [...facts.map((x) => x[1]), ...(cutsOn(st) ? ['Guillotine'] : []), ...(!rel && !dash && st.role === 'race' && st.players > 1 ? [`${st.players}\u00a0players`] : [])].join(', ');
    bandPage(app, {
      crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: trk ? 'Track and field' : 'Quick race', keep: same ? '.q-courses' : '',
      pageCls: 'q-page', screen: 'quick',
      foot: footBar(esc(String(place)), esc(line), `<button class="btn go" id="q-go"${going ? ' aria-busy="true"' : ''}>${going ? WAIT : GO}</button>`),
      bandStyle: courseLook(courseOf(trk ? st.track : st.course)),
      body: `<div class="q-courses">${same ? '' : `<div class="seg" data-k="kind"><button data-v="xc" class="${trk ? '' : 'on'}">Cross country</button><button data-v="track" class="${trk ? 'on' : ''}">Track</button><button data-v="field">Field events</button></div><span class="label">${trk ? 'Your stadium' : 'Your course'}</span><div class="q-picked"></div><span class="label q-more">Pick another</span>${trk ? '' : `${finder(find)}<div class="btn-row q-own"><button class="btn small" data-nav="creator">Make your own course</button></div>`}${foldsHtml(rows, trk ? 'track' : 'course')}`}</div>
        <div class="q-set">
          <div style="display:grid;gap:18px;align-content:start">${seg('div', 'Division', Object.entries(DIVS).map(([k, d]) => [k, esc(d.short)]))}
            ${trk ? `<div><span class="label">Event</span><div class="seg" data-k="event">${evBtns(evs, evShort, (d) => ` title="${eventName(d)}"`)}</div></div><div><span class="label">Sprints and hurdles</span><div class="seg" data-k="event">${evBtns(spr, evShort, (d) => ` title="${eventName(d)}"`)}</div></div><div><span class="label">Relays</span><div class="seg" data-k="event">${evBtns(rels, relayShort, () => '')}</div></div>` : ''}
            ${distRow(st, trk)}${seg('field', 'Field', fields.map((f) => [f.k, esc(f.label)]))}${roomOn(st) ? `<div>${seg('rules', 'Rules', [['race', 'Ordinary race'], ['cuts', 'Guillotine']])}</div>` : ''}${cutsOn(st) ? `<div>${seg('cuts', 'Cuts', Object.entries(CUT_RULES).map(([k, r]) => [k, r.label]))}<p class="muted q-rules">${cutsHint(st, f)}</p></div>` : ''}${hourRow(st, s)}${wxRow(st, s)}${seg('role', 'You', [['race', 'Race it'], ['watch', 'Watch it']])}</div>
          <div style="display:grid;gap:18px;align-content:start;${st.role === 'watch' ? 'opacity:.4;pointer-events:none' : ''}">
            ${rel ? seg('leg', 'Your leg', rel.legs.map((d, k) => [k, `Leg ${k + 1}, ${d} m`])) : ''}
            <div><label class="label" for="q-name">Runner name</label><input type="text" id="q-name" value="${esc(st.name)}" maxlength="28" autocomplete="off"></div>
            ${seg('level', 'Level', LEVELS.map((l) => [l.k, l.label]))}
            ${dash ? '' : `<div><span class="label">Your strength</span><div class="chips" data-k="str">${strs.map(([k, t]) => `<button class="chip ${st.str === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div></div>`}
            ${rel || dash ? '' : playersBlock(st, trk)}</div></div>`,
    });
    const picked = $('.q-picked'), sel = trk ? st.track : st.course, at = trk ? sel : `${sel} ${st.div} ${st.dist}`;
    const other = picked.dataset.id !== at;
    if (other) { picked.dataset.id = at; picked.innerHTML = pickedCard(st); }
    if (same) folds?.mark();
    else {
      folds = courseFolds($('.q-courses'), { folds: rows, open, sel: () => (st.kind === 'track' ? st.track : st.course), shown: paintCourseThumbs,
        card: (c) => (st.kind === 'track' ? trackCard(c, st.track) : courseCard(c, st.course, st.div)) });
      if (!trk) folds.sift(find);
    }
    if (other) paintCourseThumbs();
    besideCourses.disconnect(); besideCourses.observe($('.q-set'));
    // (a hand on the way to the start line: the course picked is fetched now, if it wasn't when it was picked)
    const go = $('#q-go'), ahead = () => { if (st.kind !== 'track') ready(st); };
    go.addEventListener('pointerenter', ahead, { once: true }); go.addEventListener('focus', ahead, { once: true });
    // (the race's code once the page has been drawn, and with it the behind view's)
    requestAnimationFrame(() => setTimeout(() => withCode((m) => { if (st.kind !== 'track') m.preloadChase(); }), 0));
    // (and the course as it stands, just set up, begun once the page has been still a moment; the one last raced as soon as the page is drawn:
    // it is the one most often raced again, and waited for by whoever goes straight on)
    clearTimeout(early);
    if (st.kind !== 'track') early = window.setTimeout(() => { if (go.offsetParent) ready(st); }, first ? 30 : 500); // (another screen up: not)
    first = false;
  };
  let first = true;
  render();
  onPad('#q-go', () => { readNames(st, page); st.name = typed() || st.name; render(); });
  const page = $('#scr-page'), typed = () => /** @type {HTMLInputElement | null} */ ($opt('#q-name'))?.value ?? '';
  onPage({ click: (b) => {
    const { nav, course, track, v, fold } = b.dataset, grp = b.closest('[data-k]');
    if (nav === 'home') return app.home();
    if (nav === 'creator') { clearTimeout(early); void import('./creator.js').then((m) => m.creatorHome(app)).catch((e) => app.toast(`The creator couldn't be opened. ${e?.message ?? ''}`)); return; }
    if (fold) return folds?.toggle(fold);
    if (course || track) {
      readNames(st, page); st.name = typed().trim() || st.name;
      if (course) { st.course = course; ready(st); } else st.track = String(track);
      keepPick(st);
    } else {
      readNames(st, page);
      if (b.id === 'q-go') { st.name = typed().trim() || 'Jordan Reyes'; store.set('harrier.quick', st); clearTimeout(early); return toLine(app, st); }
      const players = onPlayersClick(st, b);
      if (!players && !(grp instanceof HTMLElement && v)) return;
      st.name = typed() || st.name;
      if (!players && grp instanceof HTMLElement && v) {
        const k = String(grp.dataset.k);
        if (k === 'kind' && v === 'field') { void import('./field.js').then((m) => m.fieldPage(app), (e) => app.loadFailed(e)); return; }
        if (k === 'players') st.players = Number(v);
        else if (k === 'dist') st.dist = Number(v);
        else if (k === 'div') Object.assign(st, { div: v, dist: 0 });
        else if (k === 'hour') st.hour = cleanPick(v) ?? 'random';
        else if (k === 'wx') st.wx = cleanWx(v) ?? 'random';
        else if (k === 'event') st.ev[DIVS[st.div].tier] = isRelay(v) || v === '4x100' ? v : Number(v);
        else Object.assign(st, { [k]: v });
      }
    }
    render();
  }, input: (t) => { if (t.id === 'c-find') folds?.sift(find = t.value); }, key: (e, t) => firstFound(e, t, find) });
}

/**
 * What a race at a cross country course will want before its first picture, on its way as soon as the course is picked
 * rather than once the start sheet is up: the venue's land, trees and photo from the air (lidar.js), the 3D chase
 * modules (scene.js), the workers the behind view is made on (buildPool.js), and the ground and trees made on them while
 * the rest of the page is being filled in (ahead.js). @param {QuickState} st
 */
function ready(st) {
  const id = st.course, course = courseOf(id), tier = DIVS[st.div].tier;
  if (!course) return;
  const f = fieldsFor(tier, false, course).find((x) => x.k === st.field) ?? FIELDS[tier][1];
  const hour = hourOfSetup({ course, distance: meters(course, st), divKey: st.div, meetName: `${course.name} ${f.label}`, hour: st.hour });
  clearTimeout(soon);
  if (st.role !== 'race' || st.players > 1) { coming = null; withCode((m) => m.aheadRace({ course, distance: meters(course, st), n: f.n * (tier === 'pro' ? 6 : 7), hour, wx: wxAt(course, st.wx) })); return; }
  // (your own race itself, once you have stayed on the course a moment, and its whole view for it: aheadView.js)
  withCode((m) => m.aheadLoad(course, true));
  soon = setTimeout(() => {
    if (!onSetup() || st.course !== id) return;
    withCode((m) => {
      const D = meters(course, st), n = f.n * (tier === 'pro' ? 6 : 7);
      if (m.viewEarly(course)) m.beginRace({ course, D, n }, () => soloSoon(st), () => onSetup() && st.course === id);
      else m.aheadRace({ course, distance: D, n, solo: true, hour, wx: wxAt(course, st.wx) }); // (seen from the side: what it stands on all the same)
    });
  }, flicked || (last && id !== last) ? 250 * 2 ** Math.min(3, flicked) : 0);
  flicked = id === last || !last ? flicked : flicked + 1; last = id;
  clearTimeout(calm); calm = setTimeout(() => { flicked = 0; }, 4000);
}
/** From the menu, a hand on the button or somebody who has raced here before: the course the page will open on, made as far as the worker can by itself */
export function headStart() {
  const st = quickState(store.get('harrier.quick') ?? {}, {}), course = courseOf(st.course), tier = DIVS[st.div].tier;
  if (st.kind === 'track' || !course || onSetup()) return;
  const f = fieldsFor(tier, false, course).find((x) => x.k === st.field) ?? FIELDS[tier][1];
  const hour = hourOfSetup({ course, distance: meters(course, st), divKey: st.div, meetName: `${course.name} ${f.label}`, hour: st.hour });
  withCode((m) => { if (!onSetup()) m.aheadRace({ course, distance: meters(course, st), n: f.n * (tier === 'pro' ? 6 : 7), solo: st.role === 'race' && st.players === 1, hour, wx: wxAt(course, st.wx) }); });
}
/** @type {ReturnType<typeof setTimeout> | undefined} */ let soon;
/** courses picked one after another (none for 4 s: begun again): each waits twice as long before anything is made for it, as the last was made for nothing */
let flicked = 0, last = '';
/** @type {ReturnType<typeof setTimeout> | undefined} */ let calm;
const onSetup = () => !!$opt('#q-go')?.offsetParent;
/** the race to come, made while it is set up: for which settings, and from which seed
 * @type {{ key: string, seed: number, race: ReturnType<typeof soloRace> } | null} */
let coming = null;
/** it; made again from the same seed where the settings are others (the same teams, where they can be) @param {QuickState} st */
function soloSoon(st) {
  const key = JSON.stringify(st);
  if (coming?.key !== key) { const seed = coming?.seed ?? (Math.random() * 1e9) | 0; coming = { key, seed, race: soloRace(new RNG(seed), st) }; }
  return coming.race;
}

/**
 * To the start line, as soon as the race's code is here: nearly always it is already.
 * @param {App} app @param {QuickState} st
 */
function toLine(app, st) {
  if (going) return;
  going = true; goSays();
  // (the button's word drawn before the race is made, which holds the page: a press that showed nothing was made again)
  Promise.all([raceCode(), new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 120); })]).then(() => { going = false; if ($opt('#q-go')?.offsetParent) start(app, st); goSays(); }, (e) => { going = false; goSays(); app.loadFailed(e); });
}
let going = false;
const GO = '<span class="wide">To the start line</span><span class="slim">Start line</span>', WAIT = 'Loading\u2026';
/** the button says so while the race's code is on its way: a press that showed nothing looked like one that did nothing */
function goSays() {
  const b = $opt('#q-go');
  if (b) { b.innerHTML = going ? WAIT : GO; if (going) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); }
}

/** @param {App} app @param {QuickState} st */
function start(app, st) {
  clearTimeout(soon);
  const rng = new RNG(), div = DIVS[st.div], tier = div.tier, trk = st.kind === 'track', ev = st.ev[tier];
  if (trk && isSprint(ev)) { dashTo(app, st, ev); return; }
  if (trk && isRelay(ev)) {
    const course = /** @type {Course} */ (courseOf(st.track)), L = BASE_LEVEL[tier] + (RELAY_FIELDS[st.field]?.lvl ?? 0) + levelOff(st.level);
    const me = st.role === 'race' ? makeMe(rng, st, L, tier) : null, label = fieldsFor(tier, true, course).find((x) => x.k === st.field)?.label ?? '';
    run(app, st, relayRace({ course, divKey: st.div, relay: String(ev), field: st.field, me, team: yourTeam(tier), leg: Number(st.leg) || 0, goalBy: st.level, meetName: `${course.name} ${label}`.trim(), hour: st.hour }), { same: sameRace });
    return;
  }
  if (st.role === 'race' && st.players > 1) {
    const { race, humans } = localRace(st), seed = race.cfg.seed;
    run(app, st, race, { same: () => localRace(st, seed).race, hooks: (r) => /** @type {RaceCode} */ (code).localHooks(r, humans, { split: splitOn(st) }) });
    return;
  }
  const race = trk || st.role !== 'race' ? soloRace(rng, st) : soloSoon(st);
  coming = null;
  run(app, st, race, { same: sameRace });
}
/** A sprint, a hurdles race or the 4x100: its meet and its own screen (sprintScreen.js), fetched the first time.
 * @param {App} app @param {QuickState} st @param {import('../data/sprints.js').SprintEvent} ev @param {number} [seed] the same field and luck again */
function dashTo(app, st, ev, seed = (Math.random() * 1e9) | 0) {
  const course = /** @type {Course} */ (courseOf(st.track)), { tier } = DIVS[st.div], label = fieldsFor(tier, true, course).find((x) => x.k === st.field)?.label ?? '';
  Promise.all([import('./sprintScreen.js'), import('../game/sprintMeet.js')]).then(([S, M]) => {
    const F = M.SPRINT_FIELDS[tier][st.field] ?? M.SPRINT_FIELDS[tier].inv, [first, ...rest] = st.name.split(' ');
    const hour = hourOfSetup(/** @type {any} */ ({ course, distance: 400, divKey: st.div, meetName: `${course.name} ${label}`, seed, raceDay: true, hour: st.hour }));
    const meet = new M.SprintMeet({ course, ev, divKey: st.div, way: 'mash', heats: F.heats, field: F.level, seed, hour, meetName: `${course.name} ${label}`.trim(),
      me: st.role === 'race' ? { first, last: rest.join(' '), up: SPRINT_UP[st.level], team: yourTeam(tier) } : null });
    S.runSprint(app, meet, { onDone: () => quickRace(app, { track: st.track }), ...(st.role === 'race' ? { same: () => dashTo(app, st, ev, seed), fresh: () => dashTo(app, st, ev) } : {}) });
  }).catch((e) => app.loadFailed(e));
}
/** how much better than the field you are in a sprint, by level, as its ratings go @type {Record<Level, number>} */
const SPRINT_UP = { varsity: 0, star: 4, phenom: 8 };
/**
 * The race on, and from its results the same one again (made by `same`: the same runners, weather and luck), a new field, or the setup page.
 * @param {App} app @param {QuickState} st @param {import('./screenTypes.js').Race} race
 * @param {{ same: (race: import('./screenTypes.js').Race) => import('./screenTypes.js').Race, hooks?: (race: Race) => import('./raceScreen.js').Hooks }} how hooks: players on one screen
 * @param {{ last: import('./raceScreen.js').LastRun | null }} [rerun] run again: to the line with no sheet, your last run for the ghost
 */
function run(app, st, race, how, rerun) {
  const back = () => quickRace(app, st.kind === 'track' ? { track: st.track } : { course: st.course }), mode = st.role === 'race' ? 'player' : 'watch';
  const again = mode === 'watch' ? undefined : { fresh: () => start(app, st),
    same: (/** @type {import('./raceScreen.js').LastRun | null} */ last) => run(app, st, how.same(race), how, { last }) };
  /** @type {RaceCode} */ (code).runRace(app, { race, mode, multi: how.hooks?.(race), onDone: back, continueLabel: 'Back to setup', onQuit: back, again, straight: !!rerun, last: rerun?.last });
}

/** how many cuts there's room for: none in a relay, a steeple or a short race on the track @param {QuickState} st */
const roomOn = (st) => {
  const trk = st.kind === 'track', c = courseOf(trk ? st.track : st.course), ev = st.ev[DIVS[st.div].tier];
  return !c || (trk && (isRelay(ev) || isSprint(ev))) ? 0 : roomFor(c, trk ? Number(ev) : 5000);
};
/** a guillotine race (sim/guillotine.js) @param {QuickState} st */
export const cutsOn = (st) => st.rules === 'cuts' && roomOn(st) > 0;
/** the nations a pro track field is picked from */
export const NATIONS = 14;
/** what the rules come to with this field @param {QuickState} st @param {Field} f */
const cutsHint = (st, f) => {
  const { tier } = DIVS[st.div], trk = st.kind === 'track', me = st.role === 'race' ? st.players : 0;
  if (me > 1) {
    const s = { kind: st.kind, place: trk ? st.track : st.course, div: st.div, ev: trk ? Number(st.ev[tier]) : 0, field: st.field, weather: /** @type {const} */ ('live'), seed: 0 };
    return rulesText(fieldSize(s, st.mp.slice(0, me)), st.cuts ?? 'standard', roomOn(st));
  }
  let n = trk ? trackN(f, Number(st.ev[tier]), courseOf(st.track)) : f.n * (tier === 'pro' ? 6 : 7);
  if (trk && tier === 'pro') n = Math.min(n, NATIONS + me); // (one from each nation there is, and you)
  return rulesText(n, st.cuts ?? 'standard', roomOn(st));
};

/** @param {RNG} rng @param {QuickState} st */
export function soloRace(rng, st) {
  const div = DIVS[st.div], tier = div.tier, trk = st.kind === 'track', course = /** @type {Course} */ (courseOf(trk ? st.track : st.course));
  const f = fieldsFor(tier, trk, course).find((x) => x.k === st.field) ?? FIELDS[tier][1], D = trk ? Number(st.ev[tier]) : meters(course, st);
  const level = BASE_LEVEL[tier] + f.lvl, nation = tier === 'pro' ? 'USA' : null;
  /** @type {Entry[]} */
  const include = [];
  /** @type {string[]} */
  const playerIds = [];
  if (st.role === 'race') {
    const L = level + levelOff(st.level), me = makeMe(rng, st, L, tier), book = new NameBook([me]);
    me.hrd = Math.round(clamp(L - 22 + (STRENGTHS[st.str].hrd ?? 0), 25, 95));
    const mates = Array.from({ length: trk ? 0 : 6 - Number(tier === 'pro') }, (_, k) => newAthlete(rng, { sex: div.sex, level: level + 1 - k * 1.5, nation, tier, book }));
    include.push({ team: yourTeam(tier), athletes: [me, ...mates] }); playerIds.push(me.id);
  }
  const field = trk
    ? trackField(rng, D, tier, { divKey: st.div, nTeams: trackN(f, D, course) - include.length, perTeam: 1, level, include, front: meetFront(course.id, st.div, D, f.k) })
    : fieldOf(rng, { divKey: st.div, nTeams: f.n - include.length, level, include });
  const goal = st.role === 'race' ? Math.max(1, Math.ceil(field.entrants.length * GOAL[st.level])) : null;
  /** @type {import('../sim/race.js').RaceConfig} */
  const cfg = { course, divKey: st.div, distance: D, entrants: field.entrants, teams: field.teams, playerIds, scoring: scoringFor(tier), meetName: `${course.name} ${f.label}`, raceDay: true, goal, seed: rng.int(0, 1e9), ...(st.hour ? { hour: st.hour } : {}), ...(trk && st.far ? { far: true } : {}) };
  if (st.wx) Object.assign(cfg, dayFor(course, Number(cfg.seed), st.wx, hourOfSetup(cfg)));
  return cutsOn(st) ? new CutRace({ ...cfg, goal: null, cuts: st.cuts ?? 'standard' }) : new Race(cfg);
}

/** @param {RNG} rng @param {number} ev @param {Tier} tier @param {FieldOpts & { front?: number | null }} opts front: the winner's level (meetFront) */
export function trackField(rng, ev, tier, opts) {
  const need = opts.nTeams, include = opts.include ?? [];
  const f = fieldOf(rng, { ...opts, nTeams: Math.ceil(need * 1.5), include: [], avoid: include.flatMap((x) => x.athletes), event: ev });
  const picked = pickSpecialists(f.entrants, ev, rng, need, tier);
  if (opts.front != null) setMeet(picked, ev, opts.front, tier, new RNG(hashStr(picked.map((e) => e.ath.last).join(','))));
  else liftFront(picked, tier, (opts.level ?? BASE_LEVEL[tier]) - BASE_LEVEL[tier]);
  /** @type {Record<string, Team>} */
  const teams = {};
  const entrants = [];
  for (const e of picked) { teams[e.teamId] = f.teams[e.teamId]; entrants.push(e); }
  for (const inc of include) { teams[inc.team.id] = inc.team; for (const ath of inc.athletes) entrants.push({ ath, teamId: inc.team.id }); }
  return { teams, entrants };
}

/** the course flown over from the atlas (coursePreview.js), with a few teams on its line @param {string} id @param {number} D */
async function lookOver(id, D) {
  const course = courseOf(id); if (!course) return;
  const { openPreview } = await import('./coursePreview.js'), page = $('#scr-page');
  if (!$opt('#a-map', page)) return; // (left by now)
  const f = fieldOf(new RNG(hashStr(id)), { divKey: 'hsB', nTeams: 6, level: BASE_LEVEL.hs });
  openPreview(page, new Race({ course, divKey: 'hsB', distance: D, entrants: f.entrants, teams: f.teams, playerIds: [], scoring: scoringFor('hs'), meetName: course.name, seed: 1 }), 'Course atlas');
}

/** @type {Record<string, string>} */
const SURFACE = { grass: '#6f9a45', dirt: '#b38a5c', woods: '#556b3a', mud: '#5b4330', paved: '#8a8a8a', gravel: '#a39a8a', sand: '#d8c39a', track: '#b5523b' };
/** @param {App} app @param {string} [sel] */
export function atlas(app, sel = 'vcp') {
  let find = '', /** the race shown, in meters (0: the longest with a real route) */ dist = 0;
  const render = () => {
    const lap = courseOf(sel);
    if (!lap) return;
    // (another course picked: the same cards, their maps drawn already)
    const same = app.pageKey === 'atlas' && !!$opt('#scr-page.on .a-all .ccard');
    const rates = /** @type {[DivKey, string][]} */ ([['hsB', 'High school'], ['colW', 'College women'], ['colM', 'College men'], ['proM', 'Senior']]).map(([k, l]) => ({ l, ...ratingShown(lap, raceDistance(lap, k)) })).filter((x, i, a) => a.findIndex((y) => y.D === x.D) === i);
    // the race picked, on its own route: its map, climb, ground and profile (a course with none shows its lap)
    const real = hasRoutes(lap), traced = rates.filter((x) => { const r = realRace(lap, x.D); return r && !r.ours; });
    const cr = (real && (rates.find((x) => x.D === dist) ?? traced.at(-1))) || rates[0], c = routed(lap, cr.D), st = courseStats(c), race = c !== lap;
    const noMap = real ? '' : untraced(lap, rates.map((x) => x.D));
    const parts = courseParts(cr);
    /** the real records at this distance */ const recs = /** @type {[DivKey, string][]} */ ([['hsB', 'boys'], ['hsG', 'girls'], ['colM', 'men'], ['colW', 'women']]).flatMap(([k, l]) => { const r = recordFor(c.id, k, cr.D); return r ? [/** @type {[string, typeof r]} */ ([l, r])] : []; });
    /** @type {Record<string, number>} */
    const surf = {};
    for (const s of c.s) surf[s[3]] = (surf[s[3]] || 0) + (s[1] - s[0]);
    const land = hasLidar(c.id) ? ` Land and trees: ${esc(LIDAR_CREDIT[c.id] ?? 'USGS 3DEP LiDAR and NAIP photo')}.${hasBuilt(c.id) ? ` Buildings: © OpenStreetMap contributors${builtCredit(c.id)}.` : ''}` : '';
    const src = (c.source ? `${c.source.map === 'OpenStreetMap' ? 'Map © OpenStreetMap contributors.' : `Route from the ${esc(c.source.map)}.`} Elevation: ${esc(c.source.elev)}.${c.source.approx ? ' Approximate route.' : ''}` : 'Drawn from race descriptions.') + land + (wxChoices(c).length ? ' Weather: Iowa Environmental Mesonet and NASA POWER.' : '');
    bandPage(app, {
      crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: 'Course atlas', keep: same ? '.a-all' : '',
      style: 'display:grid;gap:30px', screen: 'atlas', bandStyle: courseLook(c),
      body: `<div class="grid2" style="align-items:start">
        <div style="background:${c.theme.grass};position:relative;aspect-ratio:1/0.86"><canvas id="a-map" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>
        <div><h3 style="font-size:clamp(36px,4.6vw,52px);font-weight:800;margin:0 0 2px">${esc(c.name)}</h3><div class="muted" style="font-size:18px">${esc(c.place)}${c.own ? '' : `, ${esc(c.region)}`}</div>
          <p style="font-size:17px">${esc(c.blurb)}</p>${c.own ? '' : `<p class="muted" style="font-size:15px">Known for: ${esc(c.meets)}</p><p class="muted" style="font-size:13px">${src}</p>`}
          ${real ? `<span class="label">Race</span><div class="seg" data-k="dist" style="margin-bottom:8px">${rates.map((x) => `<button data-dist="${x.D}" class="${x === cr ? 'on' : ''}">${esc(xcDist(x.D))}</button>`).join('')}</div>` : ''}${real ? routeLine(lap, cr.D) : noMap && `<p class="about muted">${esc(noMap)}</p>`}
          <div class="meters" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div class="meter"><span class="label">Lap</span><div class="v">${(lap.lap / 1000).toFixed(2)} km</div></div><div class="meter"><span class="label">Climb</span><div class="v">${st.gain} m</div></div><div class="meter" title="How much slower than a flat 400 m track, for a 15:00 5K runner"><span class="label">Rating</span><div class="v">${secText(cr.sec5k)}<small style="font-size:14px"> /5K</small></div></div><div class="meter"><span class="label">Race day</span><div class="v">${c.temp}°C</div></div></div>
          <p class="rate-parts">A ${fmtTime(REF5K, 0)} track runner runs <b>${fmtTime(REF5K + cr.sec5k, 0)}</b> here. ${parts.length ? `${esc(parts.join(', ').replace(/^./, (m) => m.toUpperCase()))}.` : ''}</p>
          <p class="rate-parts muted">${rates.map((x) => `${esc(x.l)} ${esc(xcDist(x.D))}: ${secText(x.sec5k)}`).join('; ')}</p>
          ${recs.length ? `<p class="rate-parts">Course record, ${esc(xcDist(cr.D))}: ${recs.map(([l, r]) => `${l} <b>${fmtTime(r.t)}</b> ${esc(r.who)}, ${r.year}`).join('; ')}. Race it with Ghost, in the race's settings.</p>` : ''}
          <span class="label">Surface</span><div style="display:flex;height:14px;overflow:hidden;margin-bottom:6px">${Object.entries(surf).map(([k, v]) => `<i style="flex:${v};background:${SURFACE[k]}"></i>`).join('')}</div>
          <div class="muted" style="font-size:14px">${Object.entries(surf).map(([k, v]) => `${/** @type {Record<string, { label: string }>} */ (TERRAIN)[k].label} ${Math.round((v / c.lap) * 100)}%`).join(', ')}</div>
          <div class="btn-row" style="margin-top:18px"><button class="btn go" data-race="${c.id}">Race here</button><button class="btn" data-look="${cr.D}">See the course</button></div></div></div>
        <div><span class="label">Elevation, ${race ? `the ${esc(xcDist(cr.D))}` : 'one lap'}</span><div style="background:var(--board);height:190px;position:relative;padding:0"><canvas id="a-prof" style="position:absolute;inset:8px 12px;width:calc(100% - 24px);height:calc(100% - 16px)"></canvas></div></div>
        <div class="a-all">${same ? '' : `<span class="label">All courses</span>${finder(find)}<div class="courses"></div>`}</div>`,
    });
    requestAnimationFrame(() => {
      const map = /** @type {HTMLCanvasElement | null} */ ($opt('#a-map'));
      const prof = /** @type {HTMLCanvasElement | null} */ ($opt('#a-prof'));
      if (map) drawMap(map, c, { thick: true, labels: true, casing: 'rgba(255,255,255,0.6)', labelHalo: 'rgba(255,255,255,0.9)' });
      if (prof) drawProfile(prof, { course: c, labels: true, axis: true, surface: true, bg: '#0c0d0c' });
    });
    if (same) { for (const b of $$('.a-all .ccard')) b.classList.toggle('on', b.dataset.course === sel); return; }
    const el = $('.a-all .courses'), all = [...ownCourses(), ...COURSES];
    const cards = (/** @type {number} */ n) => {
      if (!el.isConnected) return;
      const at = el.childElementCount;
      el.insertAdjacentHTML('beforeend', all.slice(at, at + n).map((c) => courseCard(c, sel, 'hsB')).join(''));
      if (at + n < all.length) setTimeout(cards, 0, n); else { paintCourseThumbs(); sift(find); }
    };
    // (178 cards, further down than the page shows: once its first picture is up, a few rows at a time, as they were a third of the wait for it)
    if ($('.a-all').getBoundingClientRect().top < window.innerHeight) cards(all.length); else requestAnimationFrame(() => { setTimeout(cards, 0, 30); });
  };
  render();
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') app.home();
    else if (b.dataset.race) quickRace(app, { course: b.dataset.race });
    else if (b.dataset.look) lookOver(sel, Number(b.dataset.look));
    else if (b.dataset.dist) { dist = Number(b.dataset.dist); render(); }
    else if (b.dataset.course) { sel = b.dataset.course; dist = 0; render(); window.scrollTo(0, 0); $('#scr-page').scrollTop = 0; }
  }, input: (t) => { if (t.id === 'c-find') sift(find = t.value); }, key: (e, t) => firstFound(e, t, find) });
}
