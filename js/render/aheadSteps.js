// What ahead.js does in the spare time, in a chunk of its own (it needs the whole behind view's code).

import { Track } from '../sim/track.js';
import { buildPlan } from '../sim/plan.js';
import { routed } from '../sim/route.js';
import { startOf } from '../sim/startWidth.js';
import { fieldMapSteps } from './aerialFields.js';
import { aerialWorld } from './aerialWorld.js';
import { ChaseView } from './chase.js';
import { GroundGL, landOf } from './chaseGL.js';
import { chasePlanSteps } from './chasePlan.js';
import { lidarOf } from './lidar.js';
import { themeIn } from './light.js';
import { dayCourse } from './dayLook.js';
import { keepPlanted, keepPlanting } from './planted.js';
import { meshOfSteps } from './solids.js';
import { treeKindsOf } from './backdrop.js';

/**
 * The course laid out and planted as ChaseView.buildSteps does it, and the jobs GroundGL.buildSteps then starts, started:
 * a view that is never drawn. @param {any} course @param {number} D @param {number} n runners @param {import('../data/hours.js').Hour} [hour] the light it is run in @param {import('../data/climate.js').WxKind | null} [wx] and the weather, where it is known
 * @returns {Generator<unknown, void>}
 */
export function* aheadSteps(course, D, n, hour = 'day', wx = null) {
  course = routed(course, D);
  const track = new Track(course, D, { startWidth: startOf(n) });
  yield;
  const plan = buildPlan(course, track);
  yield;
  const v = Object.create(ChaseView.prototype);
  Object.assign(v, { gnd: null, open: null, aTrees: new Map(), blocks: [], raised: [], fields: [], geom: null, indoor: false },
    yield* chasePlanSteps(plan, !!course.exact));
  const theme = themeIn(dayCourse(course, wx).theme, hour);
  v.sc = { course, track, race: { plan, track }, theme, treeKinds: treeKindsOf(theme) };
  v.scn = { aerial: aerialWorld(course, plan) };
  // (first of all where its lawns are: the side view's first picture waits for that)
  if (v.scn.aerial) yield* fieldMapSteps(Object.create(v), v.scn.aerial, course.id);
  let was = { ...v };
  const news = () => { const o = /** @type {Record<string, any>} */ ({}); for (const k in v) if (Object.hasOwn(v, k) && v[k] !== was[k]) o[k] = v[k]; was = { ...v }; return o; };
  const from = { plan, land: lidarOf(course.id), theme, kinds: v.sc.treeKinds, track }, run = v.plantSteps(), r = run.next();
  if (!r.done) {
    // (a race that starts meanwhile goes on with it: planted.js)
    keepPlanting(from, run, () => ({ aTrees: v.aTrees, ...news() }));
    yield r.value;
    yield* run;
  }
  // (handed over as soon as it is planted, and each further part once whole: the race may start at any moment)
  /** @type {Record<string, any>} */ const made = { aTrees: v.aTrees, ...news() };
  keepPlanted(from, made);
  const gl = Object.create(GroundGL.prototype);
  if (v.gnd) {
    gl.v = v; gl._pix = undefined; gl.land = landOf(v);
    gl.nearJob();
    gl.osmJob(); // (not the houses: how fine they are goes by the picture they are for)
    yield;
  }
  yield* v.builtSteps();
  Object.assign(made, news());
  if (!v.gnd) return;
  // (not where there is a photograph: the trees are colored from it, and drawn small for them it would be drawn by a shade
  // differently for the ground's own color after: GroundGL.photoTint)
  if (!lidarOf(course.id)?.photo) yield* gl.treeJob();
  // what is built there, as meshes (last: the workers' jobs are longer)
  const L = v.structs ?? [];
  if (L.length) made.structM = { n: L.length, M: [yield* meshOfSteps(L, false), yield* meshOfSteps(L, true)] };
}
