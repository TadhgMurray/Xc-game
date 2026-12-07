// Quick race setup and the course atlas.

import { esc, RNG, store, clamp, fmtTime } from '../util.js';
import { COURSES, TRACKS, TRACK_EVENTS, eventName, xcDist, courseStats, raceDistance, TERRAIN } from '../data/courses.js';
import { NameBook } from '../sim/naming.js';
import { Race } from '../sim/race.js';
import { makeField, BASE_LEVEL, scoringFor } from '../game/fields.js';
import { drawMap, drawProfile } from '../render/overview.js';
import { runRace } from './raceScreen.js';
import { factsRow } from './facts.js';
import { RELAYS, RELAY_FIELDS, isRelay, relayShort, relayTeamCount, quickRelay, relayEventsFor } from '../sim/relay.js';
import { courseRating, courseParts, secText, REF5K } from '../sim/rating.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { isSteeple, evShort } from '../data/events.js';
import { ovalOf } from '../data/oval.js';
import { eventFit, specialize } from '../sim/trackEvents.js';
import { playersBlock, onPlayersClick, readNames, localPlayers, localRace, maxLocal, splitOn } from './quickMulti.js';
import { localHooks } from './multi.js';
import { courseLook } from './look.js';
import { $, $$, $opt, hit, courseOf, DIVS, newAthlete } from './screenTypes.js';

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
 * The quick race screen's choices, kept between visits ('harrier.quick'). `ev`: the event picked
 * at each level, a distance or a relay's key.
 * @typedef {{ kind: 'xc' | 'track', track: string, course: string, ev: Partial<Record<Tier, number | string>>, div: DivKey,
 *   field: FieldKey, role: 'race' | 'watch', level: Level, str: string, name: string, leg?: number | string, players: number,
 *   mp: ReturnType<typeof localPlayers>, screen?: string }} QuickState
 */

/** @typedef {{ team: Team, athletes: NewAthlete[] }} Entry */
/**
 * @typedef {{ divKey: DivKey, nTeams: number, level?: number, include?: Entry[], perTeam?: number,
 *   avoid?: NewAthlete[], event?: number }} FieldOpts
 */
// typed views of sim exports whose options are typed by their `null` defaults
const fieldOf = /** @type {(rng: RNG, o: FieldOpts) => { entrants: { ath: NewAthlete, teamId: string }[],
  teams: Record<string, Team> }} */ (/** @type {unknown} */ (makeField));
const relayRace = /** @type {(o: { course: Course, divKey: DivKey, relay: string, field: FieldKey, me: NewAthlete | null,
  team: Team, leg: number, goalBy: Level, meetName: string }) => ReturnType<typeof quickRelay>} */ (
  /** @type {unknown} */ (quickRelay));
const teamCount = /** @type {(k: string, field: FieldKey, c: Course) => number} */ (/** @type {unknown} */ (relayTeamCount));

// the course rating on a card: seconds per 5 km against a flat track, at the division's distance
/** @param {Course} c @param {DivKey} divKey */
const cardRating = (c, divKey) => {
  try { return courseRating(c, raceDistance(c, divKey)); } catch (e) { console.warn('course rating', e); return null; }
};
/** @param {string} sel @param {DivKey} [divKey] */
function courseCards(sel, divKey = 'hsB') {
  return `<div class="courses">${COURSES.map((c) => {
    const st = courseStats(c), cr = cardRating(c, divKey);
    return `<button class="ccard ${c.id === sel ? 'on' : ''}" data-course="${c.id}">
      <div class="thumb" style="background:${c.theme.grass}"><canvas data-map="${c.id}"></canvas></div>
      <div class="meta"><h4>${esc(c.name)}</h4><div class="where">${esc(c.place)}</div>
      <dl class="stats"><div><dt>Climb</dt><dd>${st.perKm} m/km</dd></div><div><dt>Mud</dt><dd>${Math.round(c.mud * 10)}/10</dd></div><div><dt>Race day</dt><dd>${c.temp}°C</dd></div></dl>
      ${cr ? `<div class="stats one"><span class="crate" title="Slower than a track, for a 15:00 5K runner"><b>${secText(cr.sec5k)}</b> per 5K</span></div>` : ''}</div>
    </button>`;
  }).join('')}</div>`;
}

/** @param {string} sel */
const trackCards = (sel) => `<div class="courses">${/** @type {Course[]} */ (TRACKS).map((c) => `<button class="ccard ${c.id === sel ? 'on' : ''}" data-track="${c.id}">
      <div class="thumb" style="background:${c.theme.grass}"><canvas data-map="${c.id}"></canvas></div>
      <div class="meta"><h4>${esc(c.name)}</h4><div class="where">${esc(c.place)}</div>
      <dl class="stats"><div><dt>Track</dt><dd><i style="display:inline-block;width:10px;height:10px;vertical-align:-1px;margin-right:5px;background:${c.surface}"></i>${c.indoor ? `${c.lap} m ${c.oval?.bank ? 'banked' : 'flat'}, indoors` : '400 m outdoors'}</dd></div><div><dt>Race day</dt><dd>${c.temp}°C</dd></div></dl></div>
    </button>`).join('')}</div>`;

const paintCourseThumbs = () => requestAnimationFrame(() => $$('canvas[data-map]').forEach((cv) => {
  drawMap(cv, courseOf(String(cv.dataset.map)), { casing: 'rgba(255,255,255,0.55)' });
}));

// Quick race is race day only: no training, no form, everyone fit and rested. Who you are
// is a level and a strength; the rest is tactics.
/** @type {Record<string, Strength>} */
export const STRENGTHS = {
  allround: { label: 'All-rounder', sub: 'No weak spot', mod: {} },
  kicker: { label: 'Kicker', sub: 'Fast finish', mod: { kck: 12, spd: 6, end: -2, hil: -3 } },
  grinder: { label: 'Grinder', sub: 'Goes long', mod: { end: 3, con: 4, kck: -8, spd: -5 } },
  climber: { label: 'Climber', sub: 'Loves hills', mod: { hil: 14, kck: -5, spd: -3 } },
  mudder: { label: 'Mudder', sub: 'Loves mud', mod: { mud: 15, hil: 3, kck: -5, spd: -4 } },
  steepler: { label: 'Steepler', sub: 'Clean over barriers', mod: { kck: -3, spd: -2 }, hrd: 18, track: true },
};
/** @type {Record<Level, number>} the share of the field to beat */
const GOAL = { varsity: 0.25, star: 0.08, phenom: 0 };

/** @type {{ k: Level, label: string, off: number, sub: string }[]} */
export const LEVELS = [
  { k: 'varsity', label: 'Varsity', off: 0, sub: '' },
  { k: 'star', label: 'Star', off: 9, sub: 'Top ten' },
  { k: 'phenom', label: 'Phenom', off: 18, sub: 'Favourite' },
];
/** @param {Level} k */
const levelOff = (k) => LEVELS.find((l) => l.k === k)?.off ?? 0;
// On the track it is one runner per school or club, and no team score.
/** @type {Record<Tier, Field[]>} */
const TRACK_FIELDS = {
  hs: [{ k: 'dual', label: 'Dual meet', n: 8, lvl: 2 }, { k: 'inv', label: 'Invitational', n: 12, lvl: 8 }, { k: 'champ', label: 'State final', n: 14, lvl: 17 }],
  college: [{ k: 'dual', label: 'Dual meet', n: 8, lvl: 2 }, { k: 'inv', label: 'Invitational', n: 14, lvl: 7 }, { k: 'champ', label: 'NCAA final', n: 16, lvl: 13 }],
  pro: [{ k: 'dual', label: 'Grand prix', n: 10, lvl: 0 }, { k: 'inv', label: 'Diamond League', n: 14, lvl: 2 }, { k: 'champ', label: 'World final', n: 16, lvl: 3 }],
};
/** lvl: how much stronger than an ordinary field; a championship draws the best @type {Record<Tier, Field[]>} */
const FIELDS = {
  hs: [{ k: 'dual', label: 'Dual meet', n: 2, lvl: 0 }, { k: 'inv', label: 'Invitational', n: 12, lvl: 4 }, { k: 'champ', label: 'Championship', n: 22, lvl: 13 }],
  college: [{ k: 'dual', label: 'Dual meet', n: 2, lvl: 0 }, { k: 'inv', label: 'Invitational', n: 14, lvl: 3 }, { k: 'champ', label: 'Nationals', n: 30, lvl: 10 }],
  pro: [{ k: 'dual', label: 'Grand prix', n: 4, lvl: 0 }, { k: 'inv', label: 'Area champs', n: 8, lvl: 1 }, { k: 'champ', label: 'World champs', n: 14, lvl: 4 }],
};
/**
 * An 800 is run in lanes, eight at most (six indoors); a 1000 is ten at most; a steeple field
 * stays small enough to see the barriers.
 * @param {{ n: number }} f @param {number} D @param {Course | null} [c]
 */
export const trackN = (f, D, c) => {
  if (D === 800) return Math.min(f.n, c?.oval ? ovalOf(c).lanes : 8);
  if (D === 1000) return Math.min(f.n, 10);
  if (isSteeple(D)) return Math.min(f.n, 14);
  return D >= 10000 ? Math.round(f.n * 1.5) : f.n;
};
// indoor championships have their own names
/** @type {Record<Tier, string>} */
const INDOOR_CHAMP = { hs: 'Indoor nationals', college: 'NCAA Indoors', pro: 'US Indoors' };
/** @type {Record<Tier, string>} */
const INDOOR_INV = { hs: 'Invitational', college: 'Invitational', pro: 'Indoor Tour' };
/** @param {Tier} tier @param {boolean} trk @param {Course | null} [course] @returns {Field[]} */
export const fieldsFor = (tier, trk, course) => {
  if (!trk) return FIELDS[tier];
  return TRACK_FIELDS[tier].map((f) => (!course?.indoor || f.k === 'dual' ? f : { ...f, label: (f.k === 'champ' ? INDOOR_CHAMP : INDOOR_INV)[tier] }));
};

/** the school or club you race for @param {Tier} tier @returns {Team} */
const yourTeam = (tier) => ({ id: 'tYOU', name: tier === 'pro' ? 'Harrier International' : 'Harrier Track Club', short: 'HTC', colors: ['#e2231a', '#ffffff'], kitStyle: 'sash' });
/**
 * You: a fair runner for the level, ratings set, not rolled, then the chosen strength.
 * @param {RNG} rng @param {QuickState} st @param {number} L @param {Tier} tier
 */
function makeMe(rng, st, L, tier) {
  const [first, ...rest] = st.name.split(' ');
  const me = newAthlete(rng, {
    sex: DIVS[st.div].sex, level: L, tactic: 'pack', first, last: rest.join(' ') || first, nation: tier === 'pro' ? 'USA' : null,
  });
  if (!rest.length) me.mono = true;
  const a = /** @type {Record<string, number>} */ (me.a);
  Object.assign(a, { end: L, spd: L - 3, hil: L - 3, mud: L - 4, kck: L - 3, iq: L - 2, con: L });
  for (const [k, d] of Object.entries(STRENGTHS[st.str].mod)) a[k] += d;
  for (const k of Object.keys(a)) a[k] = Math.round(clamp(a[k], 20, 99));
  return me;
}

/** @param {Partial<QuickState>} s @param {{ course?: string, track?: string }} preset @returns {QuickState['kind']} */
function kindOf(s, preset) {
  if (preset.course) return 'xc';
  return preset.track ? 'track' : s.kind ?? 'xc';
}
/** @param {Partial<QuickState>} s what was saved @param {{ course?: string, track?: string }} preset @returns {QuickState} */
function quickState(s, preset) {
  return {
    kind: kindOf(s, preset), track: preset.track ?? s.track ?? 'hayward', ev: s.ev ?? {}, course: preset.course ?? s.course ?? 'vcp', div: s.div ?? 'hsB',
    field: s.field ?? 'inv', role: s.role ?? 'race', level: s.level ?? 'star', str: s.str && s.str in STRENGTHS ? s.str : 'allround',
    name: s.name ?? 'Jordan Reyes', players: clamp(Number(s.players) || 1, 1, 4),
    mp: localPlayers(s.mp), screen: s.screen, // more than one player on this screen (quickMulti.js)
  };
}

/** the mile indoors, else the second event on the list @param {number[]} evs @param {boolean} indoor */
const firstEvent = (evs, indoor) => (indoor && evs.includes(1609) ? 1609 : evs[evs.length > 2 ? 1 : 0]);
/**
 * Bring the choices
 in line with each other (an event the level holds, a leg the relay has, a
 * field there is), and say what the screen shows.
 * @param {QuickState} st
 */
function settle(st) {
  const tier = DIVS[st.div].tier, trk = st.kind === 'track';
  const tc = courseOf(st.track), fields = fieldsFor(tier, trk, tc), indoor = !!tc?.indoor;
  /** @type {number[]} */
  const evs = indoor ? INDOOR_QUICK[tier] : TRACK_EVENTS[tier];
  /** @type {string[]} */
  const rels = relayEventsFor(tier, tc);
  const ev = st.ev[tier];
  if (!evs.includes(Number(ev)) && !rels.includes(String(ev))) st.ev[tier] = firstEvent(evs, indoor);
  // a relay: one team per school, you run one leg
  const tev = st.ev[tier], rel = trk && isRelay(tev) ? RELAYS[tev] : null;
  if (rel && !(Number(st.leg) < rel.legs.length)) st.leg = rel.legs.length - 1;
  if (!fields.some((f) => f.k === st.field)) st.field = 'inv';
  if (!trk && STRENGTHS[st.str].track) st.str = 'allround';
  st.players = Math.min(st.players, maxLocal());
  return { tier, trk, fields, evs, rels, rel, f: fields.find((x) => x.k === st.field) ?? fields[1] };
}
/** @typedef {ReturnType<typeof settle>} Settled */

/** the race in a line, by the Start button @param {QuickState} st @param {Settled} s @returns {import('./facts.js').Fact[]} */
function summary(st, { tier, trk, rel, f }) {
  const div = DIVS[st.div].label, c = courseOf(trk ? st.track : st.course);
  if (!c) return [];
  if (rel) return [['Stadium', c.name], ['Race', `${div} ${rel.name}`], ['Field', `${teamCount(rel.key, st.field, c)} teams`]];
  if (!trk) return [['Course', c.name], ['Race', `${div}, ${xcDist(raceDistance(c, st.div))}`], ['Field', `${f.n} teams`]];
  const D = Number(st.ev[tier]);
  return [['Stadium', c.name], ['Race', `${div} ${eventName(D)}`], ['Field', `${trackN(f, D, c)} runners`]];
}

/** @param {QuickState} st @param {Settled} s */
function quickHtml(st, { tier, trk, fields, evs, rels, rel }) {
  /** @param {string} k @param {string} label @param {[string | number, string, string?][]} opts */
  const seg = (k, label, opts) => `<div><span class="label">${label}</span><div class="seg" data-k="${k}">${opts.map(([v, txt, extra]) => `<button data-v="${v}" class="${String(v) === String(st[/** @type {keyof QuickState} */ (k)]) ? 'on' : ''}"${extra ?? ''}>${txt}</button>`).join('')}</div></div>`;
  const ev = String(st.ev[tier]);
  const evBtns = (/** @type {(string | number)[]} */ xs, /** @type {(x: any) => string} */ txt, /** @type {(x: any) => string} */ title) => xs.map((d) => `<button data-v="${d}" class="${ev === String(d) ? 'on' : ''}"${title(d)}>${txt(d)}</button>`).join('');
  const strs = Object.entries(STRENGTHS).filter(([, t]) => trk || !t.track);
  return `
      <div class="band" style="${courseLook(courseOf(trk ? st.track : st.course))}"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Quick race</h2>
        <p class="lead">A one-off race, with everyone starting fresh.</p>
      </div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:30px">
        <div><div class="seg" data-k="kind" style="margin-bottom:14px"><button data-v="xc" class="${trk ? '' : 'on'}">Cross country</button><button data-v="track" class="${trk ? 'on' : ''}">Track</button></div>
          <span class="label">${trk ? 'Stadium' : 'Course'}</span>${trk ? trackCards(st.track) : courseCards(st.course, st.div)}</div>
        <div class="grid2">
          <div style="display:grid;gap:18px;align-content:start">
            ${seg('div', 'Division', Object.entries(DIVS).map(([k, d]) => [k, esc(d.short)]))}
            ${trk ? `<div><span class="label">Event</span><div class="seg" data-k="event">${evBtns(evs, evShort, (d) => ` title="${eventName(d)}"`)}</div></div>` : ''}
            ${trk ? `<div><span class="label">Relays</span><div class="seg" data-k="event">${evBtns(rels, relayShort, () => '')}</div></div>` : ''}
            ${seg('field', 'Field', fields.map((f) => [f.k, esc(f.label)]))}
            ${seg('role', 'You', [['race', 'Race it'], ['watch', 'Watch it']])}
          </div>
          <div style="display:grid;gap:18px;align-content:start;${st.role === 'watch' ? 'opacity:.4;pointer-events:none' : ''}">
            ${rel ? seg('leg', 'Your leg', rel.legs.map((d, k) => [k, `Leg ${k + 1}, ${d} m`])) : ''}
            <div><label class="label" for="q-name">Runner name</label><input type="text" id="q-name" value="${esc(st.name)}" maxlength="28" autocomplete="off"></div>
            ${seg('level', 'Level', LEVELS.map((l) => [l.k, l.label]))}
            <div><span class="label">Your strength</span><div class="chips" data-k="str">${strs.map(([k, t]) => `<button class="chip ${st.str === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div><div class="muted" style="font-size:14px;margin-top:6px">${esc(STRENGTHS[st.str].sub)}</div></div>
            ${rel ? '' : playersBlock(st, trk)}
          </div>
        </div>
        <div class="q-go"><button class="btn go" id="q-go">To the start line</button><span id="q-sum"></span></div>
      </div></div>`;
}

/** @param {App} app @param {{ course?: string, track?: string }} [preset] */
export function quickRace(app, preset = {}) {
  const st = quickState(store.get('harrier.quick') ?? {}, preset);
  const render = () => {
    const s = settle(st);
    app.page(quickHtml(st, s), 'quick');
    paintCourseThumbs();
    $('#q-sum').innerHTML = factsRow(summary(st, s));
  };
  render();
  const page = $('#scr-page');
  const typed = () => /** @type {HTMLInputElement | null} */ ($opt('#q-name'))?.value ?? '';
  page.onclick = (e) => {
    const b = hit(e); if (!b) return;
    const { nav, course, track, v } = b.dataset, grp = b.closest('[data-k]');
    if (nav === 'home') { app.home(); return; }
    if (course) st.course = course;
    else if (track) st.track = track;
    else {
      readNames(st, page);
      if (b.id === 'q-go') { st.name = typed().trim() || 'Jordan Reyes'; store.set('harrier.quick', st); start(app, st); return; }
      const players = onPlayersClick(st, b);
      if (!players && !(grp instanceof HTMLElement && v)) return;
      st.name = typed() || st.name;
      if (!players && grp instanceof HTMLElement && v) choose(st, String(grp.dataset.k), v);
    }
    render();
  };
}
/** @param {QuickState} st @param {string} k @param {string} v */
function choose(st, k, v) {
  if (k === 'players') st.players = Number(v);
  else if (k === 'event') st.ev[DIVS[st.div].tier] = isRelay(v) ? v : Number(v);
  else Object.assign(st, { [k]: v });
}

/** @param {App} app @param {QuickState} st */
function start(app, st) {
  const rng = new RNG();
  const div = DIVS[st.div], tier = div.tier, trk = st.kind === 'track', ev = st.ev[tier];
  const back = () => quickRace(app, trk ? { track: st.track } : { course: st.course });
  /** @param {import('./screenTypes.js').Race} race @param {'player' | 'watch'} mode @param {import('./raceScreen.js').Hooks} [multi] */
  const go = (race, mode, multi) => runRace(app, { race, mode, multi, onDone: back, continueLabel: 'Back to setup', onQuit: back });
  if (trk && isRelay(ev)) {
    // a relay: one team per school or club; you run the leg you picked, AI teammates the rest
    const course = /** @type {Course} */ (courseOf(st.track));
    const L = BASE_LEVEL[tier] + (RELAY_FIELDS[st.field]?.lvl ?? 0) + levelOff(st.level);
    const me = st.role === 'race' ? makeMe(rng, st, L, tier) : null;
    const label = fieldsFor(tier, true, course).find((x) => x.k === st.field)?.label ?? '';
    const race = relayRace({
      course, divKey: st.div, relay: String(ev), field: st.field, me, team: yourTeam(tier), leg: Number(st.leg) || 0,
      goalBy: st.level, meetName: `${course.name} ${label}`.trim(),
    });
    go(race, me ? 'player' : 'watch');
  } else if (st.role === 'race' && st.players > 1) { // two to four on this screen
    const { race, humans } = localRace(st);
    go(race, 'player', localHooks(race, humans, { split: splitOn(st) }));
  } else go(soloRace(rng, st), st.role === 'race' ? 'player' : 'watch');
}

/** A race with you (or just a field to watch) in it. @param {RNG} rng @param {QuickState} st */
function soloRace(rng, st) {
  const div = DIVS[st.div], tier = div.tier, trk = st.kind === 'track';
  const course = /** @type {Course} */ (courseOf(trk ? st.track : st.course));
  const f = fieldsFor(tier, trk, course).find((x) => x.k === st.field) ?? FIELDS[tier][1];
  const D = trk ? Number(st.ev[tier]) : raceDistance(course, st.div);
  // the player's level is relative to the field they're in
  const level = BASE_LEVEL[tier] + f.lvl, nation = tier === 'pro' ? 'USA' : null;
  /** @type {Entry[]} */
  const include = [];
  /** @type {string[]} */
  const playerIds = [];
  if (st.role === 'race') {
    const L = level + levelOff(st.level), me = makeMe(rng, st, L, tier);
    me.hrd = Math.round(clamp(L - 22 + (STRENGTHS[st.str].hrd ?? 0), 25, 95)); // hurdling: a steepler has drilled it
    const book = new NameBook([me]);
    const mates = Array.from({ length: trk ? 0 : 6 - Number(tier === 'pro') },
      (_, k) => newAthlete(rng, { sex: div.sex, level: level + 1 - k * 1.5, nation, tier, book }));
    include.push({ team: yourTeam(tier), athletes: [me, ...mates] });
    playerIds.push(me.id);
  }
  const field = trk
    ? trackField(rng, D, tier, { divKey: st.div, nTeams: trackN(f, D, course) - include.length, perTeam: 1, level, include })
    : fieldOf(rng, { divKey: st.div, nTeams: f.n - include.length, level, include });
  const goal = st.role === 'race' ? Math.max(1, Math.ceil(field.entrants.length * GOAL[st.level])) : null;
  return new Race({ course, divKey: st.div, distance: D, entrants: field.entrants, teams: field.teams, playerIds, scoring: scoringFor(tier), meetName: `${course.name} ${f.label}`, raceDay: true, goal });
}

/**
 * A track field: draw half as many again and keep the event's specialists (an 800 runner's
 * speed, a steepler's hurdling), so the 800 is not won by a 10,000 m runner.
 * @param {RNG} rng @param {number} ev @param {Tier} tier @param {FieldOpts} opts
 */
export function trackField(rng, ev, tier, opts) {
  const need = opts.nTeams, include = opts.include ?? [];
  const f = fieldOf(rng, { ...opts, nTeams: Math.ceil(need * 1.5), include: [], avoid: include.flatMap((x) => x.athletes), event: ev });
  const picked = f.entrants.map((e) => ({ e, k: eventFit(e.ath, ev) + rng.normal(0, 1.5) })).sort((a, b) => b.k - a.k).slice(0, need).map((x) => x.e);
  for (const e of picked) specialize(e.ath, ev, rng, tier);
  /** @type {Record<string, Team>} */
  const teams = {};
  const entrants = [];
  for (const e of picked) { teams[e.teamId] = f.teams[e.teamId]; entrants.push(e); }
  for (const inc of include) { teams[inc.team.id] = inc.team; for (const ath of inc.athletes) entrants.push({ ath, teamId: inc.team.id }); }
  return { teams, entrants };
}

/** @type {Record<string, string>} */
const SURFACE = { grass: '#6f9a45', dirt: '#b38a5c', woods: '#556b3a', mud: '#5b4330', paved: '#8a8a8a', gravel: '#a39a8a', sand: '#d8c39a' };
/** @param {Course} c @param {string} sel */
function atlasHtml(c, sel) {
  const st = courseStats(c);
  // the course rating at each division's distance
  const rates = /** @type {[DivKey, string][]} */ ([['hsB', 'High school'], ['colW', 'College women'], ['colM', 'College men'], ['proM', 'Senior']])
    .map(([k, l]) => ({ l, ...courseRating(c, raceDistance(c, k)) })).filter((x, i, a) => a.findIndex((y) => y.D === x.D) === i);
  const cr = rates[0], parts = courseParts(cr);
  /** @type {Record<string, number>} */
  const surf = {};
  for (const s of c.s) surf[s[3]] = (surf[s[3]] || 0) + (s[1] - s[0]);
  const src = c.source ? `Map © ${esc(c.source.map)} contributors. Elevation ${esc(c.source.elev)} via OpenTopoData.${c.source.approx ? ' Approximate route.' : ''}` : 'Drawn from race descriptions.';
  return `
      <div class="band" style="${courseLook(c)}"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Course atlas</h2>
        <p class="lead">${COURSES.length} real courses, most traced from maps.</p>
      </div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:30px">
        <div class="grid2" style="align-items:start">
          <div style="background:${c.theme.grass};position:relative;aspect-ratio:1/0.86"><canvas id="a-map" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>
          <div>
            <h3 style="font-size:clamp(36px,4.6vw,52px);font-weight:800;margin:0 0 2px">${esc(c.name)}</h3>
            <div class="muted" style="font-size:18px">${esc(c.place)}, ${esc(c.region)}</div>
            <p style="font-size:17px">${esc(c.blurb)}</p>
            <p class="muted" style="font-size:15px">Known for: ${esc(c.meets)}</p>
            <p class="muted" style="font-size:13px">${src}</p>
            <div class="meters" style="grid-template-columns:repeat(4,minmax(0,1fr))">
              <div class="meter"><span class="label">Lap</span><div class="v">${(c.lap / 1000).toFixed(2)} km</div></div>
              <div class="meter"><span class="label">Climb</span><div class="v">${st.gain} m</div></div>
              <div class="meter" title="How much slower than a flat 400 m track, for a 15:00 5K runner"><span class="label">Rating</span><div class="v">${secText(cr.sec5k)}<small style="font-size:14px"> /5K</small></div></div>
              <div class="meter"><span class="label">Race day</span><div class="v">${c.temp}°C</div></div>
            </div>
            <p class="rate-parts">A ${fmtTime(REF5K, 0)} track runner runs <b>${fmtTime(REF5K + cr.sec5k, 0)}</b> here. ${parts.length ? `${esc(parts.join(', ').replace(/^./, (m) => m.toUpperCase()))}.` : ''}</p>
            <p class="rate-parts muted">${rates.map((x) => `${esc(x.l)} ${esc(xcDist(x.D))}: ${secText(x.sec5k)}`).join('; ')}</p>
            <span class="label">Surface</span>
            <div style="display:flex;height:14px;overflow:hidden;margin-bottom:6px">${Object.entries(surf).map(([k, v]) => `<i style="flex:${v};background:${SURFACE[k]}"></i>`).join('')}</div>
            <div class="muted" style="font-size:14px">${Object.entries(surf).map(([k, v]) => `${/** @type {Record<string, { label: string }>} */ (TERRAIN)[k].label} ${Math.round((v / c.lap) * 100)}%`).join(', ')}</div>
            <div class="btn-row" style="margin-top:18px"><button class="btn go" data-race="${c.id}">Race here</button></div>
          </div>
        </div>
        <div><span class="label">Elevation, one lap</span><div style="background:var(--board);height:190px;position:relative;padding:0"><canvas id="a-prof" style="position:absolute;inset:8px 12px;width:calc(100% - 24px);height:calc(100% - 16px)"></canvas></div></div>
        <div><span class="label">All courses</span>${courseCards(sel)}</div>
      </div></div>`;
}

/** @param {App} app @param {string} [sel] */
export function atlas(app, sel = 'vcp') {
  const render = () => {
    const c = courseOf(sel);

    if (!c) return;
    app.page(atlasHtml(c, sel), 'atlas');
    requestAnimationFrame(() => {
      drawMap($('#a-map'), c, { thick: true, labels: true, casing: 'rgba(255,255,255,0.6)', labelHalo: 'rgba(255,255,255,0.9)' });
      drawProfile($('#a-prof'), { course: c, labels: true, axis: true, surface: true, bg: '#0c0d0c' });
    });
    paintCourseThumbs();
  };
  render();
  $('#scr-page').onclick = (e) => {
    const b = hit(e); if (!b) return;
    if (b.dataset.nav === 'home') app.home();
    else if (b.dataset.race) quickRace(app, { course: b.dataset.race });
    else if (b.dataset.course) { sel = b.dataset.course; render(); window.scrollTo(0, 0); $('#scr-page').scrollTop = 0; }
  };
}
