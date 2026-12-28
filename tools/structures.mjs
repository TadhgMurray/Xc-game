// Every structure on every cross country course, listed and measured (structcheck.mjs says what for): the solids of
// js/render/structures.js, and the houses and road bridges around the course (chaseRoads.js, OpenStreetMap).
//   node tools/structures.mjs [course[@meters] ...] [--all] [--json FILE]   (--all: every one, not only those with a fault)
// Leaves 1 when any has a fault.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RNG, hashStr } from '../js/util.js';
import { COURSES, raceDistance } from '../js/data/courses.js';
import { Race } from '../js/sim/race.js';
import { makeField, scoringFor } from '../js/game/fields.js';
import { ChaseView } from '../js/render/chase.js';
import { ChaseScenery } from '../js/render/chaseScenery.js';
import { chasePlan } from '../js/render/chasePlan.js';
import { aerialWorld } from '../js/render/aerialWorld.js';
import { landOf } from '../js/render/chaseGL.js';
import { loadLidar, lidarPending, lidarOf, hasLidar } from '../js/render/lidar.js';
import { bldSolids, roadGeom } from '../js/render/chaseRoads.js';
import { check, faults, placeOf } from './structcheck.mjs';

/** the cross country courses */
export const OPEN = COURSES.filter((c) => !c.track && !c.indoor);

/** a course's behind view with all that stands on it, no page needed @param {any} course @param {{ div?: string, meters?: number, teams?: number }} [o]
 *   teams: 30, the biggest field there is: the more runners, the wider the start, and what it sweeps over */
export async function viewOf(course, { div = 'colM', meters, teams = 30 } = {}) {
  const warn = console.warn;
  if (hasLidar(course.id)) {
    console.warn = () => { /* the aerial photo, which there is no page for */ };
    loadLidar(course.id);
    for (let i = 0; i < 3000 && lidarPending(course.id); i++) await new Promise((r) => setTimeout(r, 5));
    console.warn = warn;
  }
  const f = makeField(new RNG(3), { divKey: div, nTeams: teams });
  const race = new Race({ course, divKey: div, distance: meters ?? raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 3 });
  const v = Object.create(ChaseView.prototype), aerial = aerialWorld(course, race.plan);
  v.sc = { race, track: race.track, course: race.course, theme: course.theme, treeKinds: [course.theme.trees], follow: race.runners[0], timeScale: 1 };
  Object.assign(v, chasePlan(race.plan), { geom: null, indoor: false, aTrees: new Map(), blocks: [], raised: [], terrain: null, structs: [] });
  v.scn = Object.assign(Object.create(ChaseScenery.prototype), { cv: v, sc: v.sc, seed: hashStr(course.id), th: course.theme, things: null, aerial: aerial ?? undefined });
  v.plant();
  return v;
}

/** every structure of a view's course, as check() takes them @param {any} v */
export function structuresOf(v) {
  const land = landOf(v), L = v.structs.map((s) => ({ ...s, wound: true })), osm = lidarOf(v.sc.course.id)?.osm;
  const near = (/** @type {number[]} */ xy, /** @type {number} */ m) => { for (let k = 0; k + 1 < xy.length; k += 2) for (let p = 0; p < v.lap; p += 8) if (Math.hypot(v.X[p] - xy[k], v.Y[p] - xy[k + 1]) < m) return true; return false; };
  // (the rooms a race runs through, seen from the course only by way of the doors of the building they are in: one with it)
  const rooms = L.findIndex((s) => s.name === 'inside the castle');
  if (rooms > 0) { const [r] = L.splice(rooms, 1), i = L.findIndex((s) => s.name === 'the castle'); L[i] = { ...L[i], faces: [...L[i].faces, ...r.faces, ...r.close ?? []] }; }
  if (osm) {
    (v.houses ?? []).forEach((b) => { const i = osm.blds.indexOf(b); if (near(b.slice(1, 1 + 2 * ((b.length - 1) >> 1)), 250)) L.push({ ...bldSolids([b], land, i)[0], name: `house ${i}`, wound: true }); });
    (v.roads ?? osm.roads).forEach((r, i) => { if ((r[2] & 2) && near(r.slice(3), 400)) for (const s of roadGeom({ roads: [r] }, land).bridges) L.push({ ...s, name: `road bridge ${i}`, wound: true }); });
  }
  return L;
}

/** a course's line, a point every 20 m of its lap @param {any} v @returns {number[][]} */
const lineOf = (v) => Array.from({ length: Math.floor(v.lap / 20) }, (_, k) => [v.X[k * 20], v.Y[k * 20]]);
/** all the ground its race runs over, a point every 3 m: x, y, how far to each side @param {any} v @returns {number[][]} */
const groundRun = (v) => { const { X, Y, hwL } = v.over(); return Array.from({ length: Math.floor(X.length / 3) }, (_, k) => [X[k * 3], Y[k * 3], hwL[k * 3]].map((q) => +q.toFixed(1))); };
/** the middle of what a structure stands on @param {{ foot: number[][][] }} s */
const middle = ({ foot }) => { const q = foot.flat(); return [0, 1].map((k) => q.reduce((a, p) => a + p[k], 0) / q.length); };

/** the ground a structure's foot spans: least x, y, greatest x, y @param {{ foot: number[][][] }} s */
const boxed = ({ foot }) => { const q = foot.flat(), of = (/** @type {number} */ k) => q.map((p) => p[k]); return [Math.min(...of(0)), Math.min(...of(1)), Math.max(...of(0)), Math.max(...of(1))]; };

/** the ground its start takes: a point every 10 m of its first 60 m, and how far the field spreads to each side there @param {any} v @returns {number[][]} */
const startOf = (v) => Array.from({ length: 7 }, (_, k) => { const a = v.at(k * 10); return [a.x, a.y, v.hw(k * 10)]; });

/** a course's structures, where each is and what is wrong with it, and the course's line @param {any} course @param {{ div?: string, meters?: number }} [o] */
export async function audit(course, o) {
  const v = await viewOf(course, o), P = placeOf(v, landOf(v));
  return { L: structuresOf(v).map((s) => { const r = check(s, { ...P, eyes: P.eyesOf(s) }); return { kind: s.kind, name: s.name, r, bad: faults(r), mid: s.foot.length ? middle(s) : null, box: s.foot.length ? boxed(s) : null }; }), line: lineOf(v), run: groundRun(v), start: startOf(v) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const A = process.argv.slice(2), all = A.includes('--all'), jf = A.includes('--json') ? A[A.indexOf('--json') + 1] : null;
  const ids = A.filter((a, i) => !a.startsWith('--') && A[i - 1] !== '--json'), out = {}, lines = {}, starts = {}, runs = {};
  let bad = 0, n = 0;
  for (const id of ids.length ? ids : OPEN.map((c) => c.id)) {
    const [name, m] = id.split('@'), c = OPEN.find((q) => q.id === name);
    if (!c) { console.log(`no course ${name}`); bad++; continue; }
    const { L, line, run, start } = await audit(c, m ? { meters: +m } : {}), K = /** @type {Record<string, number[]>} */ ({});
    for (const q of L) { const k = (K[q.kind] ??= [0, 0]); k[0]++; if (q.bad.length) k[1]++; }
    console.log(`${id}: ${Object.entries(K).map(([k, [a, b]]) => `${a} ${k}${b ? ` (${b} at fault)` : ''}`).join(', ') || 'nothing built'}`);
    for (const q of L) if (all || q.bad.length) console.log(`   ${q.name}: ${q.bad.join('; ') || 'whole'}${q.r.at && q.bad.length ? `  [${q.r.at.map((x) => x.toFixed(1)).join(', ')}]` : ''}`);
    n += L.length; bad += L.filter((q) => q.bad.length).length; out[id] = L; lines[id] = line; runs[id] = run; starts[id] = start;
  }
  console.log(`${n} structures, ${bad} at fault`);
  if (jf) writeFileSync(jf, JSON.stringify({ out, lines, starts, runs }));
  process.exitCode = bad ? 1 : 0;
}
