// Multiplayer quick races: a race with several people in it, on one screen or online.
// buildMpRace() makes the same race from the same settings on every machine: the field, the
// names and the runners' ratings all come from the seed, so the host only has to send the
// settings and the player list, not the field.

import { pickedDistance } from '../sim/distances.js';
import { routeVersion } from '../sim/route.js';
import { esc, RNG, clamp, hashStr } from '../util.js';
import { DIVISIONS, TRACK_EVENTS, courseById } from '../data/courses.js';
import { decodeCourse } from '../game/ownCode.js';
import { canRace } from '../game/ownCheck.js';
import { lend } from '../game/ownStore.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { makeAthlete } from '../sim/athlete.js';
import { Race } from '../sim/race.js';
import { dayFor } from '../sim/forecast.js';
import { hourOfSetup } from '../data/hours.js';
import { CutRace, LEAST, roomFor } from '../sim/guillotine.js';
import { makeField, BASE_LEVEL, scoringFor } from '../game/fields.js';
import { meetFront } from '../game/meetFront.js';
import { KITS, kitTeam, tagColor, hostTeam, shortScoring } from '../game/multi.js';
import { gameChecks } from '../net/checks.js';
import { STRENGTHS, LEVELS, NATIONS, cutsOn, fieldsFor, trackN, trackField } from './quick.js';
import { gamepads, splitFits } from './screenFit.js';
import { loadProfiles, activeProfile, profileByName, publicId } from '../game/profiles.js';
import { kitButtons, segButtons, or } from './pageKit.js';

/** The race's settings, as the host sends them. @typedef {import('../net/protocol.js').Setup} Setup */
/** @typedef {import('../sim/types.js').Tier} Tier */
/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('../sim/types.js').Division} Division */
/** @typedef {import('../sim/types.js').Athlete} Athlete */
/** @typedef {{ pid: string, name: string, kit: string, level: string, str: string, prof?: string, tm?: string }} Human a person in the race */
/** @typedef {import('../net/protocol.js').Team} HostTeam */
/** @typedef {{ name: string, kit: string, level: string, str: string }} Local a player on this screen */
/** @typedef {import('./quick.js').QuickState} QuickState */
/** @typedef {import('./quick.js').Strength} Strength */
/** @typedef {import('./quick.js').Field} Field */

/** @returns {Record<string, Strength | undefined>} read when used: this file and quick.js import each other */
const STRS = () => STRENGTHS;
const LVLS = () => LEVELS;

/** @param {Tier} tier @param {Course | null | undefined} c the course @returns {number[]} */
export const eventsFor = (tier, c) => (c?.indoor ? INDOOR_QUICK[tier] : TRACK_EVENTS[tier]);
// the online race's extra field choice: the people in the lobby and nobody else
export const PEOPLE_FIELD = { k: /** @type {const} */ ('people'), label: 'Only people' };
/** @typedef {Field | typeof PEOPLE_FIELD} OnlineField */
/** @param {Tier} tier @param {boolean} trk @param {Course | null | undefined} c @returns {OnlineField[]} */
export const onlineFields = (tier, trk, c) => [...fieldsFor(tier, trk, c), PEOPLE_FIELD];
/** a made course from its code, known from then on by its id @param {string} code */
const ownIn = (code) => { const r = decodeCourse(code); return 'doc' in r && canRace(r.doc) ? lend(r.doc).id : ''; };
export const CHECKS = gameChecks({ courseById, DIVISIONS, eventsFor, own: ownIn });

/**
 * a fair runner for the level: ratings set, not rolled, then the chosen strength (as quick.js)
 * @param {RNG} rng @param {Human} h @param {{ div: Division, tier: Tier, L: number, trk: boolean }} o
 */
function humanAthlete(rng, h, { div, tier, L, trk }) {
  const [first, ...rest] = h.name.split(' ');
  const nation = tier === 'pro' ? 'USA' : null;
  const me = makeAthlete(rng, { sex: div.sex, level: L, tactic: 'pack', first, last: rest.join(' ') || first, nation });
  if (!rest.length) me.mono = true;
  /** @type {Record<string, number>} */
  const a = me.a;
  Object.assign(a, { end: L, spd: L - 3, hil: L - 3, mud: L - 4, kck: L - 3, iq: L - 2, con: L });
  const mine = STRS()[h.str];
  const S = mine && (trk || !mine.track) ? mine : /** @type {Strength} */ (STRS().allround);
  for (const [k, d] of Object.entries(S.mod)) a[k] += d;
  for (const k of Object.keys(a)) a[k] = Math.round(clamp(a[k], 20, 99));
  me.hrd = Math.round(clamp(L - 22 + (S.hrd ?? 0), 25, 95));
  return me;
}

/** the team a person races for: the host's team they are on, or with no teams set, their uniform's
 * @param {Human} h @param {HostTeam[]} teams */
const teamKey = (h, teams) => (teams.length ? (teams.find((t) => t.id === h.tm) ?? teams[0]).id : h.kit);
/**
 * The people, a team for each of the host's teams (or with none set, for each uniform). On the country
 * a team is made up to a full seven (six for the pros) with runners near the players' level, unless
 * the host left short teams short (fill: false) or the field is only people.
 * @param {RNG} rng @param {Human[]} humans
 * @param {{ div: Division, tier: Tier, trk: boolean, people: boolean, lvl: number, teams: HostTeam[], fill: boolean }} o
 */
function kitTeams(rng, humans, { div, tier, trk, people, lvl, teams, fill }) {
  /** @type {Map<string, Athlete[]>} */
  const byKey = new Map();
  humans.forEach((h, i) => {
    const L = lvl + (LVLS().find((l) => l.k === h.level) ?? LVLS()[1]).off;
    const ath = humanAthlete(rng, h, { div, tier, L, trk });
    ath.id = 'h' + i;
    const k = teamKey(h, teams);
    byKey.set(k, [...(byKey.get(k) ?? []), ath]);
  });
  const nation = tier === 'pro' ? 'USA' : null;
  return [...byKey].map(([k, aths]) => {
    const per = trk || people || !fill ? aths.length : Math.max(aths.length, tier === 'pro' ? 6 : 7), mates = [];
    for (let j = 0; j < per - aths.length; j++) mates.push(makeAthlete(rng, { sex: div.sex, level: lvl + 1 - j * 1.5, nation }));
    const T = teams.find((t) => t.id === k);
    return { team: T ? hostTeam(T) : kitTeam(k, tier), athletes: [...aths, ...mates], people: aths.length };
  });
}
/** the rules of a guillotine race, or null for an ordinary one: also where there's no room for the cuts @param {Setup} s */
export function cutsIn(s) {
  const c = courseById(s.place);
  return s.cuts && c && roomFor(c, s.kind === 'track' ? s.ev : 5000) > 0 ? s.cuts : null;
}
/** how many will race, without making the field @param {Setup} s @param {{ kit: string, tm?: string }[]} humans */
export function fieldSize(s, humans) {
  const { tier } = DIVISIONS[s.div], trk = s.kind === 'track', course = courseById(s.place), n = humans.length;
  if (s.field === 'people') return n;
  const fields = fieldsFor(tier, trk, course), f = fields.find((x) => x.k === s.field) ?? fields[1];
  if (trk) { const N = trackN(f, s.ev, course); return Math.max(n, tier === 'pro' ? Math.min(N, NATIONS + n) : N); }
  /** @type {Map<string, number>} */
  const teams = new Map(), per = tier === 'pro' ? 6 : 7;
  for (const h of humans) { const k = teamKey(/** @type {Human} */ (h), s.teams ?? []); teams.set(k, (teams.get(k) ?? 0) + 1); }
  let sum = Math.max(1, f.n - teams.size) * per;
  for (const k of teams.values()) sum += s.fill === false ? k : Math.max(k, per);
  return sum;
}
/**
 * The race from the settings and the people in it, the same on every machine. `humans` are in
 * the host's order: player i is runner 'h' + i; everyone else is 'n' + their entry number.
 * @param {Setup} setup @param {Human[]} humans
 */
export function buildMpRace(setup, humans) {
  const rng = new RNG(setup.seed);
  const div = DIVISIONS[setup.div], tier = div.tier, trk = setup.kind === 'track';
  const course = courseById(setup.place);
  if (!course) throw new Error(`quickMulti: no course ${setup.place}`); // the lobby checks it is one
  // "Only people": no computer runners at all, at the level of an invitational
  const people = setup.field === 'people';
  const fields = fieldsFor(tier, trk, course);
  const f = (people ? undefined : fields.find((x) => x.k === setup.field)) ?? fields[1];
  const D = trk ? setup.ev : pickedDistance(course, setup.div, setup.dist);
  const lvl = BASE_LEVEL[tier] + f.lvl;
  // the fields' options are typed by their defaults
  const hostTeams = setup.teams ?? [], fill = !people && setup.fill !== false;
  const teams = kitTeams(rng, humans, { div, tier, trk, people, lvl, teams: hostTeams, fill }), include = teams;
  // short teams left short score on what they have (game/multi.js); full teams as usual
  const scoring = trk || fill ? scoringFor(tier) : shortScoring(teams.map((t) => t.people), scoringFor(tier));
  const field = trk
    ? trackField(rng, D, tier, { divKey: setup.div, nTeams: people ? 0 : Math.max(0, trackN(f, D, course) - humans.length),
      perTeam: 1, level: lvl, include, front: meetFront(course.id, setup.div, D, f.k) })
    : makeField(rng, { divKey: setup.div, nTeams: people ? 0 : Math.max(1, f.n - teams.length),
      level: lvl, include });
  field.entrants.forEach((e, i) => { if (!/^h\d+$/.test(e.ath.id)) e.ath.id = 'n' + i; });
  const name = course.name;
  /** @type {import('../sim/race.js').RaceConfig} */
  const cfg = { course, divKey: setup.div, distance: D, entrants: field.entrants, teams: field.teams, playerIds: humans.map((_, i) => 'h' + i),
    scoring, meetName: people ? name : `${name} ${f.label}`, raceDay: true, seed: setup.seed,
    ...(setup.weather === 'settled' ? { weather: false } : setup.wx ? dayFor(course, setup.seed, setup.wx, hourOfSetup({ course, distance: D, divKey: setup.div, meetName: people ? name : `${name} ${f.label}`, hour: setup.hour, seed: setup.seed }), setup.time) : {}), ...(setup.hour ? { hour: setup.hour } : {}), ...(trk && setup.far ? { far: true } : {}) };
  const race = cutsIn(setup) && field.entrants.length >= LEAST ? new CutRace({ ...cfg, cuts: setup.cuts ?? 'standard' }) : new Race(cfg);
  for (const r of race.runners) {
    if (!r.isPlayer) continue;
    const h = humans[+r.ath.id.slice(1)];
    Object.assign(r, { tag: hostTeams.length ? (r.team?.colors[0] ?? '#e2231a') : tagColor(h.kit), pid: h.pid, pname: h.name }, h.prof ? { prof: h.prof } : {});
  }
  Object.assign(race, { multi: true, teamNote: teamNote(teams, scoring, scoringFor(tier), trk) });
  return race;
}
/**
 * what the results say about how short teams scored, or null when they scored as usual
 * @param {{ team: { name: string }, people: number }[]} teams @param {{ scorers: number }} sc @param {{ scorers: number }} base @param {boolean} trk
 */
function teamNote(teams, sc, base, trk) {
  if (trk || teams.length < 2 || sc.scorers >= base.scorers) return null;
  const out = teams.filter((t) => t.people < sc.scorers).map((t) => t.team.name);
  const few = out.length ? ` ${out.join(' and ')} had too few to score.` : '';
  const n = ['', 'one', 'two', 'three', 'four'][sc.scorers] ?? String(sc.scorers);
  return `Short teams weren't filled out, so each team scored its first ${n}, as the smallest team had ${n}.${few}`;
}
/** (and one with weather by the course's climate: a game from before it would have another day) @param {{ cfg?: { forecast?: import('../sim/types.js').Forecast | null } }} race */
const dayCheck = ({ cfg }) => { const fc = cfg?.forecast; return fc?.type ? `|${fc.type}${fc.temp},${fc.rain0},${fc.wind.speed}` : ''; };
/** (and a pro men's long track race of now: they run it faster than in a game from before) @param {{ D: number, cfg?: { far?: boolean, divKey?: string } }} race */
const farCheck = ({ D, cfg }) => (cfg?.far && cfg.divKey === 'proM' && D > 1500 ? '|far' : '');
/**
 * a fingerprint of a built race, so a guest can tell they built the same one as the host
 * (an ordinary race's as it always was; one with cuts differs, so an older game that doesn't know of them says so)
 * @param {{ runners: { ath: { first: string, last: string, a: { end: number } }, teamId: string, ph?: { kick: number } }[], D: number, course: import('../sim/types.js').Course, cuts?: { keep: number }[] | null, cfg?: { forecast?: import('../sim/types.js').Forecast | null, far?: boolean, divKey?: string } }} race
 */
export const raceCheck = (race) => { const way = routeVersion(race.course, race.D); return hashStr(race.runners.map((r) => `${r.ath.first}${r.ath.last}${r.teamId}${r.ath.a.end}${r.ph?.kick ? `k${r.ph.kick.toFixed(1)}` : ''}`).join('|') + (race.cuts ? `|${race.cuts.map((c) => c.keep).join()}` : '') + (way ? `|${way}` : '') + dayCheck(race) + farCheck(race)) % 1e9; }; // (a version without this course's real route runs another race)
/** Said a little differently since races have had speeds: a game from before them finds that the race isn't its own, and says so
 * (reload the page), rather than running one it would lose its place in. @param {number} ck */
const said = (ck) => (ck + 271828183) % 1e9 || 1;
/** the check a host sends with a race @param {Parameters<typeof raceCheck>[0]} race */
export const sentCheck = (race) => said(raceCheck(race));
/** is a race here the host's? @param {Parameters<typeof raceCheck>[0]} race @param {{ ck?: number, gv?: number }} L the lobby, as the host sent it (gv: it knows speeds) */
export const sameCheck = (race, L) => !L.ck || (L.gv ? sentCheck(race) : raceCheck(race)) === L.ck;

// --- the quick race screen: more than one player on this screen ----------------------------
export const DEFAULT_NAMES = ['Jordan Reyes', 'Casey Morgan', 'Riley Shaw', 'Jamie Park'];
const DEFAULT_KITS = ['red', 'blue', 'gold', 'green'];
export const touchDevice = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
// players 3 and 4 need a game controller each
export const maxLocal = () => 2 + Math.min(2, gamepads().length);
/** the four players, from what was saved @param {Partial<Local>[] | undefined} saved @returns {Local[]} */
export function localPlayers(saved) {
  return DEFAULT_NAMES.map((name, i) => {
    const p = saved?.[i] ?? {};
    return { name: or(p.name, name), kit: KITS.some((k) => k.k === p.kit) ? String(p.kit) : DEFAULT_KITS[i], level: or(p.level, 'star'), str: or(p.str, 'allround') };
  });
}
const HOW = ['Arrow keys, Space to surge', 'W A S D, left Shift to surge', 'Controller 1', 'Controller 2'];
const HOW_TOUCH = ['Left side of the screen', 'Right side of the screen', 'Controller 1', 'Controller 2'];
/**
 * Split screen (a view each, splitScreen.js) or the shared view (one picture). Until you pick,
 * split on a screen wide enough for it, shared on a phone.
 * @param {object} st the quick race screen's state (QuickState)
 */
export const splitOn = (st) => {
  const { screen } = /** @type {{ screen?: string }} */ (st);
  return screen === 'split' || screen === 'shared' ? screen === 'split' : splitFits(window.innerWidth, window.innerHeight);
};
/** quick.js's state, as far as the players go @param {object} st */
const QS = (st) => /** @type {QuickState} */ (st);
/** the line under the Players choice @param {number} n @param {number} max @param {boolean} split */
function playersNote(n, max, split) {
  const touch = touchDevice();
  if (n === 1) return '';
  if (split && touch) return 'Hold the phone sideways; the views are small.';
  if (n === 2 && max < 3 && !touch) return 'Players 3 and 4 need a controller. Press a button on it.';
  if (split) return '';
  return `The camera follows whoever is in front.${touch ? ' Hold the phone sideways.' : ''}`;
}
/** an extra player's row @param {QuickState} st @param {boolean} trk */
const playerRow = (st, trk) => (/** @type {Local} */ p, /** @type {number} */ i) => {
  const how = touchDevice() ? HOW_TOUCH : HOW;
  const strs = Object.entries(STRENGTHS).filter(([, t]) => trk || !(/** @type {Strength} */ (t)).track);
  const name = i ? `<input type="text" class="mp-name" data-pi="${i}" value="${esc(p.name)}" maxlength="24" autocomplete="off" aria-label="Player ${i + 1} name">`
    : `<span class="mp-name">${esc(st.name)}</span>`;
  return `<div class="mp-row" data-pi="${i}">
      <div class="mp-who"><b style="background:${tagColor(p.kit)}">P${i + 1}</b><small>${esc(how[i])}</small></div>
      ${name}
      <div class="kits" data-pk="kit" data-pi="${i}">${kitButtons(p.kit, 'data-v')}</div>
      ${i ? `<div class="seg small" data-pk="level" data-pi="${i}">${segButtons(LVLS().map((l) => [l.k, l.label]), p.level)}</div>
      <div class="chips small" data-pk="str" data-pi="${i}">${strs.map(([k, t]) => `<button class="chip ${p.str === k ? 'on' : ''}" data-v="${k}" \
title="${esc(t.sub)}">${t.label}</button>`).join('')}</div>` : ''}
    </div>`;
};
/**
 * the "Players" choice and a row for each extra player (player 1 uses the usual name and level)
 * @param {object} s the quick race screen's state @param {boolean} trk
 */
export function playersBlock(s, trk) {
  const st = QS(s);
  const n = st.players || 1, max = Math.max(n, maxLocal()), split = splitOn(st);
  return `<div><span class="label">Players</span><div class="seg" data-k="players">${[1, 2, 3, 4].map((k) => `<button data-v="${k}" \
class="${n === k ? 'on' : ''}" ${k > max ? 'disabled title="Plug in a controller and press a button on it"' : ''}>${k}</button>`).join('')}</div>
    ${n > 1 ? `<span class="label" style="margin-top:12px">Screen</span><div class="seg" data-k="screen">\
${segButtons([['shared', 'Shared view'], ['split', 'Split screen']], split ? 'split' : 'shared')}</div>` : ''}
    <div class="muted" style="font-size:14px;margin-top:6px">${playersNote(n, max, split)}</div></div>
    ${n > 1 ? `<div class="mp-rows">${st.mp.slice(0, n).map(playerRow(st, trk)).join('')}<div class="muted" style="font-size:14px">\
Same uniform, same team.</div></div>` : ''}`;
}
/** read the typed names back before a re-render @param {object} st @param {ParentNode} root */
export function readNames(st, root) {
  const { mp } = QS(st);
  for (const inp of /** @type {NodeListOf<HTMLInputElement>} */ (root.querySelectorAll('.mp-name[data-pi]'))) {
    mp[Number(inp.dataset.pi)].name = inp.value;
  }
}
/** a tap on a player's uniform, level or strength; true when handled @param {object} st @param {HTMLElement} b */
export function onPlayersClick(st, b) {
  const g = /** @type {HTMLElement | null} */ (b.closest('[data-pk]'));
  if (!g || !b.dataset.v) return false;
  QS(st).mp[Number(g.dataset.pi)][/** @type {keyof Local} */ (g.dataset.pk)] = b.dataset.v;
  return true;
}
/** the race for the quick race screen when two or more share it @param {object} s @param {number} [seed] (the same race again) */
export function localRace(s, seed = (Math.random() * 2 ** 31) | 0) {
  const st = QS(s);
  // player 1 is whoever is playing; anyone else whose name is a profile on this device races as it
  const pst = loadProfiles(), used = new Set();
  /** @type {Human[]} */
  const humans = st.mp.slice(0, st.players).map((p, i) => {
    const name = i ? cleanLocal(p.name, DEFAULT_NAMES[i]) : st.name;
    const pr = i ? profileByName(name, pst) : activeProfile(pst);
    let prof = null;
    if (pr && !used.has(pr.id)) { used.add(pr.id); prof = publicId(pr); }
    return { pid: 'local' + i, name, kit: p.kit, level: i ? p.level : st.level, str: i ? p.str : st.str, ...(prof ? { prof } : {}) };
  });
  const trk = st.kind === 'track', tier = DIVISIONS[st.div].tier;
  /** @type {Setup} */
  const setup = { kind: st.kind, place: trk ? st.track : st.course, div: st.div, ev: trk ? Number(st.ev[tier]) : 0, field: st.field, weather: 'live', ...(!trk && st.dist ? { dist: st.dist } : {}),
    seed, ...(st.hour ? { hour: st.hour } : {}), ...(st.wx ? { wx: st.wx } : {}), ...(st.time ? { time: st.time } : {}), ...(st.far ? { far: true } : {}), ...(cutsOn(st) ? { cuts: st.cuts } : {}) };
  return { race: buildMpRace(setup, humans), humans };
}
/** @param {string | undefined} s @param {string} d */
const cleanLocal = (s, d) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, 24) || d;
