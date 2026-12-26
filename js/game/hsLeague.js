// The high-school league for coach mode: the real states in each region (the Nike Cross Regionals
// map, regions.js), each with its schools in the division (the named schools from names.js plus
// invented ones: 72 in California, 48 a state in regions of up to five states, 24 a state in the
// bigger regions), split into conferences of 8 and sectionals of 12. The post-season goes
// conference, sectional (top 5 teams to State), State (the top teams to the regional: enough that
// every regional has about two dozen teams), regional (top 2 to nationals, plus at-large bids).
// Everything here is fixed: the same schools, conferences and sectionals in every save.

import { RNG, hashStr } from '../util.js';
import { HS_TEAMS } from '../data/names.js';
import { LATE_STATES, REGION_STATES } from './regions.js';

/** @typedef {{ id: string, name: string, short: string, colors: string[], region: string, state: string,
 *   conf: number, sect: number, named: boolean }} School */

/** @type {Record<string, [string, string][]>} */
export const STATES = REGION_STATES;
export const PER_STATE = 48, CONF_SIZE = 8, SECT_SIZE = 12;
/** Teams through from each round (from State: stateAdvance, by region). */
export const ADVANCE = { sectional: 5, state: 4, regional: 2 };
/** Schools in each state of a region. @param {string} region */
export function perState(region) {
  const n = (STATES[region] ?? STATES.Northeast).length;
  if (n <= 1) return 72;
  return n <= 5 ? PER_STATE : 24;
}
/** Teams through from each State to the regional: about two dozen at every regional. @param {string} region */
export const stateAdvance = (region) => Math.max(2, Math.min(16, Math.round(24 / (STATES[region] ?? STATES.Northeast).length)));
export const NATS_TEAMS = 22;

const PRE = ['Ash', 'Birch', 'Cedar', 'Clear', 'Deer', 'Eagle', 'Fair', 'Glen', 'Green', 'Hart', 'High', 'Lake', 'Maple',
  'Mill', 'Oak', 'Pine', 'Red', 'River', 'Rock', 'Silver', 'Spring', 'Stone', 'Sun', 'White', 'Wood', 'Elk', 'Fox',
  'Bear', 'Brook', 'Hazel', 'Iron', 'Sandy', 'Clay', 'Grand', 'Willow', 'Crystal', 'Copper', 'Golden', 'Hill', 'Marsh',
  'Ridge', 'Bay', 'Cliff', 'Elm', 'Fern', 'Hawk', 'Lin', 'North', 'South', 'West', 'East', 'Pleasant', 'Round', 'Long'];
const SUF = ['field', 'wood', 'dale', 'ville', 'ton', 'brook', 'port', 'view', 'ridge', 'land', 'burg', 'mont', 'ford',
  'haven', 'crest', 'vale', 'creek', 'grove', 'side', 'wick', 'bury', 'ham', 'stead', 'water'];
const TAIL = ['', '', '', '', '', ' Central', ' North', ' South', ' East', ' West', ' Regional', ' Catholic', ' Valley', ' Prep'];
const KITS = [['#13294b', '#f2a900'], ['#7a1f2b', '#f2f2f2'], ['#1d6b44', '#ffffff'], ['#c4512d', '#1d1d1b'],
  ['#1f5fa8', '#ffffff'], ['#3b2a6b', '#fde047'], ['#0f766e', '#f5f5f4'], ['#9a3412', '#fef3c7'], ['#1e3a8a', '#fbbf24'],
  ['#14532d', '#facc15'], ['#374151', '#f97316'], ['#9f1239', '#ffffff'], ['#4d7c0f', '#f7fee7'], ['#0c4a6e', '#bae6fd'],
  ['#27272a', '#ef4444'], ['#6d28d9', '#ffffff'], ['#a16207', '#1c1917'], ['#b91c1c', '#e5e7eb']];

/** New York's schools by name, invented like the rest */
const LATE_TEAMS = /** @type {Record<string, [string, string, string, string][]>} */ ({ NY: [['Finger Lakes', 'FNGR', '#1e3a8a', '#fbbf24'], ['Mohawk Valley', 'MOHK', '#7f1d1d', '#fde68a'],
  ['Adirondack Central', 'ADKC', '#14532d', '#ffffff'], ['Catskill Ridge', 'CTSK', '#4c1d95', '#fde68a'], ['Seaway', 'SEWY', '#0c4a6e', '#ffffff'],
  ['Genesee River', 'GENR', '#166534', '#fef08a'], ['Great South Bay', 'GSBY', '#0369a1', '#ffffff'], ['Harlem Heights', 'HRLM', '#111827', '#f97316']] });

/** @type {{ all: School[], late: School[], byId: Map<string, School> } | null} */
let LEAGUE = null;
/** a state of it at a time @returns {Generator<void, { all: School[], late: School[], byId: Map<string, School> }>} */
function* buildSteps() {
  const all = /** @type {School[]} */ ([]), late = /** @type {School[]} */ ([]);
  const used = new Set(Object.values(HS_TEAMS).flat().map((t) => t[0]));
  const shorts = new Set(Object.values(HS_TEAMS).flat().map((t) => t[1]));
  // (the late states last, so that no other school's name changes)
  for (const [region, states, to] of /** @type {[string, [string, string][], School[]][]} */ ([...Object.entries(STATES).map(([r, s]) => [r, s, all]), ...Object.entries(LATE_STATES).map(([r, s]) => [r, s, late])])) {
    const named = to === late ? states.flatMap(([k]) => LATE_TEAMS[k] ?? []) : /** @type {Record<string, string[][] | undefined>} */ (/** @type {unknown} */ (HS_TEAMS))[region] ?? [];
    for (const [si, [code]] of states.entries()) {
      const rng = new RNG(hashStr(`hs-league:${code}`));
      /** @type {Omit<School, 'conf' | 'sect'>[]} */
      const list = named.filter((_, i) => i % states.length === si).map((t) => ({ id: `h${t[1]}`, name: t[0], short: t[1],
        colors: [t[2], t[3]], region, state: code, named: true }));
      for (let n = 0; list.length < (to === late ? PER_STATE : perState(region)); n++) {
        let name = rng.pick(PRE) + rng.pick(SUF) + rng.pick(TAIL);
        while (used.has(name)) name = rng.pick(PRE) + rng.pick(SUF) + rng.pick(TAIL);
        used.add(name);
        let short = name.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4);
        // (past 23 schools on one three-letter start, two letters of the alphabet after two of the name)
        const L = 'ABCDEFGHJKLMNPRSTUVWXYZ', stem = short;
        for (let k = 0; shorts.has(short); k++) short = k < 23 ? stem.slice(0, 3) + L[k] : stem.slice(0, 2) + L[Math.floor(k / 23) % 23] + L[k % 23];
        shorts.add(short);
        list.push({ id: `hg${code}${n}`, name, short, colors: [...rng.pick(KITS)], region, state: code, named: false });
      }
      // conferences and sectionals don't line up: each comes from its own order
      const cOrd = rng.shuffle([...list.keys()]), sOrd = rng.shuffle([...list.keys()]);
      const conf = new Map(cOrd.map((i, k) => [i, Math.floor(k / CONF_SIZE)]));
      const sect = new Map(sOrd.map((i, k) => [i, Math.floor(k / SECT_SIZE)]));
      list.forEach((s, i) => to.push({ ...s, conf: conf.get(i) ?? 0, sect: sect.get(i) ?? 0 }));
      yield;
    }
  }
  return { all, late, byId: new Map([...all, ...late].map((s) => [s.id, s])) };
}
function build() { const g = buildSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The league made before it's asked for, a state a call: call it till it says true. @returns {() => boolean} */
export function leagueAhead() {
  const g = buildSteps();
  return () => { if (LEAGUE) return true; const r = g.next(); if (r.done) LEAGUE = r.value; return !!r.done; };
}
/** Every school there is: in a league with this team in it, New York's too only when it's one of them. @param {string} [team] its id */
export const schools = (team = '') => { const L = (LEAGUE ??= build()), s = L.byId.get(team); return s && L.late.includes(s) ? everySchool() : L.all; };
/** New York's as well. */
export const everySchool = () => { const L = (LEAGUE ??= build()); return [...L.all, ...L.late]; };
/** @param {string} id */
export const schoolById = (id) => (LEAGUE ??= build()).byId.get(id);
/** @param {string} code */
export const stateName = (code) => [...Object.values(STATES), ...Object.values(LATE_STATES)].flat().find(([c]) => c === code)?.[1] ?? code;
/** The state a school is in (its region's first, if unknown). @param {string} id @param {string} region */
export const stateOf = (id, region) => schoolById(id)?.state ?? (STATES[region] ?? STATES.Northeast)[0][0];
/** @param {string} id @param {string} region */
export function groupOf(id, region) {
  const s = schoolById(id);
  return s ?? { id, state: stateOf(id, region), conf: 0, sect: 0, region };
}
/** @param {(s: School) => boolean} f @param {string} [team] whose league */
export const ids = (f, team = '') => schools(team).filter(f).map((s) => s.id);
/** The meets' rivals: the conference, the sectional, the state, the region. @param {string} id @param {string} region */
export function circles(id, region) {
  const me = groupOf(id, region);
  return {
    conf: ids((s) => s.state === me.state && s.conf === me.conf && s.id !== id, id),
    sect: ids((s) => s.state === me.state && s.sect === me.sect && s.id !== id, id),
    state: ids((s) => s.state === me.state && s.id !== id, id),
    region: ids((s) => s.region === me.region && s.id !== id, id),
    me,
  };
}
/** @param {string} region */
export const statesIn = (region) => (STATES[region] ?? STATES.Northeast).map(([c]) => c);
