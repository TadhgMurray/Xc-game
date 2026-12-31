// Chase camera: the race seen from just behind a runner. The course becomes a 3D ribbon: its plan
// from the course map (chasePlan.js), its height the real elevation, exaggerated so climbs read.
// Ground is drawn far to near as strips; anything beyond a crest is clipped at the crest line,
// the way old road-racing games did it. Cross country scenery is in chaseScenery.js, things that
// stand by the course in chaseProps.js, the track's scenery in trackScenery.js.

import { woodsOf } from './look.js';
import { bakeFar, farSteps, standItems, standSteps, standsNow } from './standers.js';
import { sprintArt } from './sprintArt.js';
import { LookAhead } from './lookAhead.js';
import { COPY_TEST } from './copyTest.js';
import { drawKept, keep, placed } from './kept.js';
import { smooth, clamp, hexInt, mix, shade, RNG } from '../util.js';
import { angDiff } from '../sim/plan.js';
import { figuresOf } from '../sim/relay.js';
import { drawnAs, elevAtLap } from '../sim/track.js';
import { placeLandmarks } from './landmarks.js';
import { trackProps } from './stadium.js';
import { ovalOf, bankLift, bankAmount } from '../data/oval.js';
import { chaseGround, chaseItems, jumpPose, runnerShift } from './steeple.js';
import { ChaseScenery, groundTiles } from './chaseScenery.js';
import { chasePlanSteps } from './chasePlan.js';
import { backdrop } from './chaseBaked.js';
import { rnd as H1, pxLine } from './pixelGround.js';
import { gateItems } from './cutGate.js';
import { ropeHex } from './snow.js';
import { spectator, standing, drawHall, hay, log, mill, trackFinish, clockAt, raceClock, prop, fan, stake, rope, kmPost, kmBox, lamp, arch, ROPE, EX, inF, dropAt, underBridge,
  railings, labelSizes, edgeQuick } from './chaseProps.js';
import { drawRunner, dropSun, sunClear } from './chaseRunner.js';
import { aimFly } from './flyCam.js';
import { closeIn, hallIn, hallNear, underRoof, inBarn, sunInto } from './barn.js';
import { castleSite } from './castle.js';
import { drawPanes } from './panes.js';
import { aimEyes, ownArms } from './firstPerson.js';
import { armModel } from './ownArms.js';
import { VIEW } from './viewOpts.js';
import { PROJ, SIDE, courseClearGrid, crowdBy } from './sceneryShared.js';
import { crowdHere } from '../sim/crowd.js';
import { coachFan, coachAt } from './coachFigure.js';
import { chaseTrackside, chaseStands, trackStep, chaseInfield, chaseLanes, chaseTrackGrain, chaseInfieldItems } from './trackScenery.js';
import { venueLook } from './venueLook.js';
import { infieldPeople, beltsOf, padBefore, infieldLines, fieldFromAbove, infieldOf, crowdAhead } from './trackChase.js';
import { drawGround, groundOn } from './trackGround.js';
import { groundKey, keptGround } from './groundStore.js';
import { mtsacBed, mtsacTreeTries, mtsacFenced, xcSpecialVerge, xcSpecialSurface, mtsacItems, readyBeyond, worldFences } from './mtsacProps.js';
import { GROUND_COL, aerialWorld } from './aerialWorld.js';
import { puddles, standsBelow, trackWet, wetColor, wetSky } from './wetTrack.js';
import { ownTrack, railOut, trackAt, trackColor } from './xcTracks.js';
import { fanPlace } from './dayPlaces.js';
import { PTS, gateUp, ropeSteps } from './ropes.js';
import { signReady } from './spectators.js';
import { wetNear } from './chaseRoads.js';
import { START_WATER } from '../data/startWater.js';
import { lakeBeds } from './lakes.js';
import { placeBlockSteps } from './aerialBuildings.js';
import { structureSteps, dayStructureSteps, newTents, builtOn, buildsInScrub, clearHouses, housesTall, clearRoads, structItems } from './structures.js';
import { buildFieldSteps, fieldItems, fieldMapSteps } from './aerialFields.js';
import { cleanVenueOfSteps } from './venueModel.js';
import { buildTerrainSteps, demOf, drawTerrain, terrainItems, terrainZ } from './aerialTerrain.js';
import { drive, fitGroundSteps, groundBase, groundZ, meshZ, GROUND_BEND, GROUND_STRETCH } from './ground.js';
import { ahead, goOn, job, restWorkers, wait, WAIT, waitedSince, waitOff, workerOn } from './buildPool.js';
import { lampsOf } from './light.js';
import { mist, misty, mistOn, MIST_AT, MIST_COL, MIST_D } from './mist.js';
import { takePlanted, takePlanting } from './planted.js';
import { noteShape } from './picturesAhead.js';
import { GroundGL, RecCtx, glWanted, landHi, landOf, occluder, osmJobOf } from './chaseGL.js';
import { AERIALS } from '../data/aerials.js';
import { lidarOf, lidarPending, standingTrees } from './lidar.js';
import { cutsOf, sinkRoads } from './roadCuts.js';
import { RAISED, levelCampus, raiseTrack } from './mtsacField.js';

// the shoulder in bands out from the course edge (m), each colored as the venue's map has it
const A_CELL = 40; // meters: the cells the map's trees are kept in
const VERGE_BANDS = [[0, 4], [4, 10], [10, 20], [20, 35], [35, 70], [70, 110], [110, 160]];

// ---------------------------------------------------------------- types
/** @typedef {import('./chasePlan.js').Arr} Arr */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {((col: string, d: number) => string) & { D?: number, K?: number }} Fog */
/** @typedef {{ x: number, y: number, tx: number, ty: number, k: number }} At a point on the course and its heading */
/** @typedef {{ x: number, y: number, d: number, k: number }} Proj on screen: d its depth, k pixels a meter there */
/** @typedef {{ a: At, z: number, s?: number }} Spot a point on the course, and the ground height there */
/** @typedef {(q: Spot, off: number, h?: number) => Vec3} Edge a world point `off` across from q, h above it */
/**
 * @typedef {{ s: number, a: At, z: number, hw: number, terr: string, mud: number, rut: number, lo: number | null,
 *   ck: number, g: number, c: Proj | null, at?: Proj }} Sample a sample along the course ahead
 */
/** @typedef {import('../sim/types.js').Theme} Theme */
/** @typedef {import('./sceneTypes.js').SceneFeature} Feature */
/** @typedef {import('../sim/track.js').Track} Track */
/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {Runner | import('../sim/relay.js').Figure} Drawn a runner, or a relay runner in the exchange zone */
/** @typedef {import('../sim/race.js').Race} Race */
/** @typedef {import('./scene.js').Scene} Scene the scene the view draws for */
/** @typedef {ReturnType<import('../sim/weather.js').LiveWeather['state']>} Weather the live weather */
/** @typedef {{ p: number, x: number, y: number, z: number, h: number, kind: string, v: number,
 *   L?: { base: number, r: number[], near: boolean, open?: boolean, stem?: boolean, back?: number, shrub?: boolean, b0?: number, grown?: boolean, way?: number[] | null } }} Tree L: measured (lidar.js), drawn in 3D */
/**
 * kept: the 3D view's, the same one every frame (its d is worked out again each time)
 * on: where it stands (x, y, z), if that is known beforehand (standers.js)
 * @typedef {{ kept?: boolean, on?: ArrayLike<number>, ax?: number, ay?: number, az?: number, s: number, at?: number, clipS?: number, noClip?: boolean, land?: boolean, flat?: boolean, d?: number, z?: number, wx?: number, wy?: number }} Place
 */
/**
 * Something drawn among the runners, far to near.
 * @typedef {Place & ({ k: 'tree', t: Tree } | { k: 'runner', r: Drawn } | { k: 'mast' | 'board', p: number }
 *   | { k: 'fan', at3?: Vec3, atG?: any, atT?: any, m: number, side: number, off: number, who?: import('./sceneryShared.js').Fan, tag?: string } | { k: 'stake', side: number }
 *   | { k: 'rope', side: number, P: Float32Array, o: number, st: number }
 *   | { k: 'km', n: number } | { k: 'lamp', side: number } | { k: 'hay' | 'mill', f: Feature }
 *   | { k: 'scn', draw: (ctx: CanvasRenderingContext2D, fog: Fog, it?: any, w?: any) => void }
 *   | { k: 'steeple', J: import('./steeple.js').Jump } | { k: 'cage' | 'wbar' } | { k: 'sprint', it: any } | { k: 'finish' })} Item
 */
/**
 * One frame's drawing state.
 * @typedef {{ ctx: CanvasRenderingContext2D, W: number, H: number, Hv: number, horizon: number, fog: Fog,
 *   wxs: Weather | undefined, S: Sample[], clip: Float32Array, cs: number, sMax: number, edge: Edge,
 *   dt: number, landClips?: Map<number, Path2D | null>, landEdges?: (Proj | null)[][] }} Frame
 */

export { EX }; // vertical exaggeration
const PITCH_FOLLOW = 0.35; // how much the camera tilts with the slope ahead (1 = fully, which flattens hills)
const BACK = 7.5, UP = 2.35, NEAR = 0.35;
/** how far (m) past the line of a course that ends away from its start the ground is kept clear: as far as those who have finished run on */ const RUN_ON = 45;
/** BACK along the course is not that far around a bend: from its inside the camera came to 3 or 4 m from the runner, their legs
 * under the panel. Cross country it is never nearer than CLOSEST m: moved straight back from them, so it turns no faster, and
 * eased into it over KNEE m either side (0.15 m further back at most), or it stopped closing in with a jolt. */
const CLOSEST = 6.8, KNEE = 0.6;
/** how far off the runner the camera stands, m, if the course has it `gap` m off @param {number} gap */
const standOff = (gap) => (gap >= CLOSEST + KNEE ? gap : CLOSEST + Math.max(0, gap - CLOSEST + KNEE) ** 2 / (4 * KNEE));
const HIGH = 3.8, HIGH_DIP = 1.25; // the camera set to high (viewOpts.js): how far up, and how much lower it looks, so your runner stays in the picture
const LOW = 0.65; // the least height of the lens: this much under its usual, over the land by it and over the runner's own
// the head turned to a side (Scene.gaze): how far at the most (90 degrees), how long a key is held to turn it that far (s), and how quick it swings
// back (most of the way in a quarter of a second)
const LOOK = Math.PI / 2, LOOK_ALL = 2.4, LOOK_QUICK = 22;
/** how far off the runner the camera may be aimed (it is turned less: setCamera) */ const OFF = 0.6;
const TURN = 1.1; // the most the camera turns a second (radians, race time)
const ROLL_FOLLOW = 0.35; // the share of a banked bend's bank (as drawn) the camera rolls with
const BEHIND_EASE = 30; // meters behind the start line over which the bend the start is on eases out
const ROPE_NEAR = 220, ROPE_FINE = 45; // nearer than this the rope is drawn with the runners; and in short lengths
/** @type {Record<string, string>} */
const SURF = { paved: '#8e8e88', gravel: '#a39a8a', sand: '#d8c39a', track: '#b5523b' };
const F0 = new Float32Array(0);

/** @param {Track} tr @param {string} type */
const featuresOf = (tr, type) => tr.features.filter((x) => x.type === type);
/** the going at the sample being worked out (ChaseView.samples) */ const GO = { o: /** @type {number | null} */ (null), k: 0.5, rut: 0.5, firm: 0.5 };
/** @param {Sample} a @param {Sample} b */
const depthOf = (a, b) => (a.c ?? b.c)?.d ?? 1;

/** a shape's corners as the lens has them (right, up, depth), and what the near plane leaves of it (ChaseView.path)
 * @type {number[]} */
const CPS = [], /** @type {number[]} */ CLIP = [];

/** what glItems sorts, one a thing drawn, kept from frame to frame
 * @type {{ d: number, run: boolean, ord: number, it: Item | null }[]} */
const ORDER = [];
/** the same ones, in order @type {typeof ORDER} */ const SORTED = [];
/** how far off each of glItems' items is */ let FAR_AT = new Float64Array(4096);
/** atNow's answer @type {At} */ const AT_NOW = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, k: 0.5 };
/** where a tree's crown goes (glItems) */ const CROWN = [0.5, 0.5, 0.5, 0.5];

/**
 * A measured tree's crown, brought down to where a tree standing in the open has it, each its own (the scan sees a
 * wood's tops and little under them: drawn as measured, a wood was rows of bare poles; all at one height, a flat wall).
 * Not for one over the course: the runners go under that. @param {string | undefined} kind the course's trees
 * @param {number} h @param {number} base the crown's foot, m up @param {number[]} r its radii, foot to top @param {number} i
 */
export function fullCrown(kind, h, base, r, i) {
  const u = H1(i, 977), fir = kind === 'conifer';
  base = Math.min(base, h * (fir ? 0.2 + 0.26 * u : 0.12 + 0.12 * u));
  if (kind === 'palm') r = r.map((v, j) => v * [1, 1.3, 1.35, 1.15][j]);
  else if (fir) { // wide at the foot, to a point
    const w = Math.min(Math.max(...r), h * 0.2) * (0.85 + 0.3 * H1(i, 978));
    r = [w * 1.05, w * 0.85, w * 0.58, w * 0.28];
  }
  return { base, r };
}

/** how high over the course nothing hangs, and how far past its rope @type {[number, number]} */ export const HEADROOM = [2.7, 0.5];
/**
 * How a tree stands to the width the course is run over, whichever parts of it are by it: the way to it (x, y), how far that way it is to the nearest of
 * it, how far it is any way. null: farther than it could reach.
 * @param {{ X: Arr, Y: Arr, hwL: Arr, n: number }} plan @param {{ x: number, y: number }} t @param {{ x: number, y: number, c: number[] }[]} near
 * the squares about it, G meters, and the lap meters in each @param {{ reach: number, widest: number, G: number }} o
 */
function roomOf({ X, Y, hwL, n }, t, near, { reach, widest, G }) {
  const M = HEADROOM[1] + 0.05, most = reach + widest + M; let free = Infinity, at = -1;
  /** @type {number[]} */ const by = [];
  for (const { x, y, c } of near) {
    if (Math.hypot(gapTo(t.x, x, G), gapTo(t.y, y, G)) > most) continue;
    for (const c0 of c) for (let p = c0; p < Math.min(n, c0 + 2); p++) {
      const d = Math.hypot(X[p] - t.x, Y[p] - t.y) - hwL[p] - M;
      if (d < reach) { by.push(p); if (d < free) { free = d; at = p; } }
    }
  }
  if (at < 0) return null;
  const dx = X[at] - t.x, dy = Y[at] - t.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; let to = Infinity;
  for (const p of by) to = Math.min(to, (X[p] - t.x) * ux + (Y[p] - t.y) * uy - hwL[p] - M);
  return { ux, uy, free, to, by };
}

/** a tree this far from the course at its nearest is one round crown: its clumps can't be made out, m */
const SHAPED = 100;

/** how far v is outside the stretch from a, len long (0 in it) @param {number} v @param {number} a @param {number} len */
const gapTo = (v, a, len) => (v < a ? a - v : v > a + len ? v - a - len : 0);

/**
 * How far a tree is from the course's edge, by whichever part of the course that is nearest to: where two laps run side by
 * side, one can be far wider than the other (the start), and a stem clear of the one stood in the other.
 * @param {{ X: Arr, Y: Arr, hwL: Arr }} plan @param {{ x: number, y: number }} t @param {{ x: number, y: number, c: number[] }[]} near
 * the squares about it, G meters, and the lap meters in each @param {number} edge by the nearest meter
 * @param {{ widest: number, G: number }} o widest: half the course at its widest
 */
function edgeOf({ X, Y, hwL }, t, near, edge, { widest, G }) {
  for (const { x, y, c } of near) {
    if (Math.hypot(gapTo(t.x, x, G), gapTo(t.y, y, G)) > widest + edge) continue;
    for (const p of c) edge = Math.min(edge, Math.hypot(X[p] - t.x, Y[p] - t.y) - hwL[p]);
  }
  return edge;
}

/** a tree whose stem is on the course as drawn, stood beside it, on the side it is on @param {{ X: Arr, Y: Arr, hwL: Arr }} plan
 * @param {import('./lidar.js').LTree} t @param {number} p the lap meter it is nearest @param {number} u 0 to 1: how far out */
function besideOf({ X, Y, hwL }, t, p, u) {
  const dx = t.x - X[p], dy = t.y - Y[p], d = Math.hypot(dx, dy);
  if (d < 0.05) return null;
  const k = (hwL[p] + 3.5 + u * 1.2) / d, more = Math.min(3, (k - 1) * d * 0.5); // (behind the fans; its crown still out over the path)
  return { ...t, x: X[p] + dx * k, y: Y[p] + dy * k, r: /** @type {[number, number, number, number]} */ (t.r.map((v) => v + more)) };
}

export class ChaseView {
  /** @type {Arr} */ X = F0; /** @type {Arr} */ Y = F0; /** @type {Arr} */ TX = F0; /** @type {Arr} */ TY = F0;
  /** @type {Arr} */ K = F0; /** @type {Arr} */ hwL = F0;
  /** @type {ArrayLike<string>} */ terrL = [];
  /** the way from one lap to the next, in a race that has one @type {import('../sim/plan.js').Link | undefined} */ link;
  /** @type {{ X: Arr, Y: Arr, hwL: Arr, n: number, of: (i: number) => number } | undefined} ways' answer */ _ways;
  /** @type {{ D: number, w: ReturnType<ChaseView['ways']> } | undefined} over's */ _over;
  /** the rope, as it stands on the ground all race (ropes.js) @type {import('./ropes.js').Ropes | null} */ ropes = null;
  /** where each lamp stands, by its race meter (lampPlace) @type {Map<number, [number, number] | null> | undefined} */ _lampX;
  /** where each distance board stands: side, meters past the edge @type {Map<number, [number, number]> | undefined} */ _kmX;
  /** the camera's own yaw and pitch while a frame is drawn from art-grid copies of them */
  yawS = 0; lift = 0; /** how high the ground is under the eyes, eased (firstPerson.js; NaN: not yet) */ eyeZ = NaN; /** which lens the last frame was through */ wasEyes = false; /** the head turned to a side: how far (radians, left more), how fast it turns, how far a held key has it going (0 to 1) */ turned = 0; turnV = 0; lookT = 0; pitchS = 0; snapped = false;
  /** @type {boolean | null} openEnd's answer */ open = null;
  /** @type {[number, number] | null} the stretch of course in view this frame, from behind the camera to sMax */ span = null;
  lap = 1;
  /** @type {import('./ground.js').Ground | null} cross country: the one ground everything stands on */ gnd = null;
  /** how high its waters lie (lakes.js) @type {(number | import('./lakes.js').Flow | null)[]} */ lakes = [];
  /** @type {Float32Array} the ground's height under the center of each lap meter */ zc = F0;
  /** @type {GroundGL | null | undefined} cross country: the ground drawn in 3D (null: not available here) */ glv;
  /** the same, begun early (glSoon) @type {GroundGL | null | undefined} */ _gl0;
  yaw = 0; pitch = 0; roll = 0; lat = 0; F = 1; cx = 0; cyS = 0; cy_ = 1; sy_ = 0; cp_ = 1; sp_ = 0;
  /** @type {number | null} */ cs = null;
  /** @type {Runner | null} */ lastF = null;
  cam = { x: 0, y: 0, z: 0 };
  /** @type {ReturnType<typeof ovalOf> | null} */ geom = null;
  indoor = false;
  /** whether a stadium's ground was put down at once this frame (layGround) */ laid = false; /** whether a hall's floor was */ floor = false;
  /** @type {ChaseScenery | null} */ scn = null;
  /** @type {Tree[][]} */ buckets = [];
  /** @type {Map<number, Tree[]>} a venue with a map: its trees, in cells of A_CELL meters (aKey) */ aTrees = new Map();
  /** @type {import('./aerialBuildings.js').Block[]} */ blocks = [];
  /** @type {import('./aerialTerrain.js').Terrain | null} */ terrain = null;
  /** @type {{ x0: number, y0: number, nx: number, ny: number, H: Uint8Array } | null} where the scrub stands (plantLidar) */ scrub = null;
  /** @type {Float32Array | null} what grows under the trees (undergrowth.js plantUnder) */ under = null;
  /** @type {import('./aerialFields.js').Tile[]} */ fields = [];
  /** @type {Float32Array | null} each map cell's lift (a raised field), by aerialFields.js */ fieldLift = null;
  /** @type {import('./aerialWorld.js').AerialWorld | null} the venue's map, once the side view has its lawns (lawnSteps) */ lawn = null;
  /** @type {Uint8Array | null} each map cell's field kind (0 none; 99 a raised field's dirt track) */ fieldKind = null;
  /** @type {import('./aerialFields.js').Raised[]} a venue's raised fields, by aerialFields.js */ raised = [];
  /** @type {{ k: number, ox: number, oy: number } | undefined} */ placed;
  mk = 1;
  /** by the lap meter each is at @type {Map<number, number>} */ millSide = new Map();
  /** @type {Proj | null} */ focusP = null;
  /** how solid each runner in front is just now, with see-through on (chaseRunner.js seeFade) @type {WeakMap<Drawn, number>} */ seen = new WeakMap();
  /** @type {Record<string, HTMLCanvasElement[]> | null} */ spr = null;
  /** @type {number | undefined} */ glowE; // the sun's glow, eased
  /** @type {ReturnType<ChaseView['makeBehind']> | undefined} */ _behind;
  /** @type {Float64Array[] | undefined} */ _strips; // each strip's corners on the map, and their bounds (reground)
  /** @type {Sample[] | undefined} */ _S;
  /** samples()'s, kept @type {any[] | undefined} */ _samples;
  /** @type {HTMLCanvasElement | undefined} */ _ghost;
  /** @type {Generator<unknown, void> | undefined} */ _bs;
  /** @type {((x: number, y: number, m: number) => boolean) | undefined} */ _fanClr; // the build, begun a piece at a time (warmUp)
  /** @type {boolean | undefined} */ glWarm;
  /** @type {number | undefined} */ _idle;
  /** @type {number | undefined} when the first picture was drawn unseen (warmUp) */ glPre;
  /** what stands in it is made ready (rehearse) */ rehearsed = false;
  /** @type {Generator<unknown, void> | undefined} the same, switched to in the race (coming) */ _cm;
  /** @type {Generator<unknown, void> | undefined} */ _rh;

  /** @param {Scene} scene */
  constructor(scene) {
    /** (made with the view: made at the gun, the browser threw the drawing's fast code away) */ this.lookOn = new LookAhead();
    this.sc = scene; this.ready = false;
    /** which way the camera would look, but for the limit on how far off its runner it may (setCamera) */ this.aim = -0;
    /** @type {Float64Array | undefined} at()'s table: the meters asked */ this._atK = undefined;
    /** @type {At[] | undefined} and its answers */ this._atV = undefined;
    /** the 3D view's items, kept from frame to frame (made afresh, a thousand a frame, they were much of its garbage):
     * the trees', the first of them in use @type {any[]} */ this._treeI = [];
    /** the runners' @type {WeakMap<object, any>} */ this._runI = new WeakMap();
    /** what stands by the course, by where (standers.js) @type {import('./standers.js').Standers | undefined} */ this.stand = undefined;
    /** each meter's fan (null: none there), for this theme @type {(Item | null | undefined)[]} */ this._fanI = [];
    /** how much snow lies @type {number} */ this.lies = 0;
    /** the rope's lengths and stakes, five a span @type {(Item | undefined)[]} */ this._ropeI = [];
    /** how much wider each meter's way is, to meet the leg beside it (oneTrail.js) @type {Float32Array | undefined} */ this.one = undefined;
    /** which branches are closed (ropeItems) @type {boolean[] | undefined} */ this._gates = undefined;
    /** whether those over the start's ground are up (ropesUp) @type {boolean | undefined} */ this._laid = undefined;
    /** the meters of the distance boards put up with them @type {number[] | undefined} */ this._kmLate = undefined;
    /** the ground they were set on @type {unknown} */ this._ropeG = undefined; /** @type {unknown} */ this._ropeT = undefined;
    /** @type {any} */ this._fanTh = null;
    /** @type {{ gl: boolean, sig: number, L: any[], I: any[] } | undefined} treeItems' list of trees, and each one's item */ this._flatT = undefined;
    /** @type {Map<number, boolean> | undefined} fanOK()'s answers */ this._fanM = undefined;
    /** its windows drawn as one piece each (panes.js), null for none, undefined before they are known @type {import('./panes.js').Panes[] | null | undefined} */ this.panes = undefined;
    /** all that is built on the course (structures.js) @type {import('./solids.js').Structure[]} */ this.structs = [];
    /** the houses around it (OpenStreetMap), those clear of it @type {number[][] | undefined} */ this.houses = undefined;
    /** and the roads (clearRoads) @type {any[][] | undefined} */ this.roads = undefined;
    /** the footbridges it runs over (clearRoads) @type {{ type: 'bridge', at: number, len: number }[] | undefined} */ this.decks = undefined;
    /** whether a map point is in one of them @type {(x: number, y: number) => boolean} */ this.builtAt = () => false;
    /** the solid ones close by the course (structures.js behindTall) @type {import('./structures.js').Tall[] | undefined} */ this.tall = undefined;
    /** whether what is built there is made (builtSteps) */ this.stood = false;
    /** the meshes of what is built there, made before the race (aheadSteps.js), of the first so many of structs
     * @type {{ n: number, M: import('./solids.js').Mesh[] } | null} */ this.structM = null;
    /** the sun that comes into the barn now (barn.js sunInto) @type {import('./solids.js').SunIn | null | undefined} */ this.sunIn = undefined;
  }

  // ---------------------------------------------------------------- geometry
  /** the geometry and all that stands on it, at once (or the rest of it, if it was begun a piece at a time) */
  build() { drive(this._bs ??= this.buildSteps()); this._bs = undefined; }
  /** What the side view shows of a venue's map but its buildings (sideAerial.js), before the rest is built: the line, and where its lawns are.
   * All of it is kept, and used again by buildSteps. @returns {Generator<void, void>} */
  *lawnSteps() {
    const { course, race: { plan } } = this.sc;
    if (this.ready || this.lawn || course.track || !AERIALS[course.id]) return;
    Object.assign(this, yield* chasePlanSteps(plan, !!course.exact));
    yield;
    const aw = aerialWorld(course, plan);
    if (!aw) return;
    yield;
    const M = yield* fieldMapSteps(this, aw, course.id);
    this.fieldLift = M.lift; this.fieldKind = M.kind; this.lawn = aw;
  }
  /** the same, a piece at a time: a generator, yielding between pieces (warmUp drives it a few milliseconds a frame) */
  *buildSteps() {
    const sc = this.sc, course = sc.course, plan = sc.race.plan;
    Object.assign(this, course.track ? plan : yield* chasePlanSteps(plan, !!course.exact)); // cross country: tight bends eased out
    this.geom = course.track ? ovalOf(course) : null;
    this.indoor = !!course.indoor;
    if (this.indoor) this.hall = this.buildHall();
    this.lms = placeLandmarks(course, this);
    yield;
    if (!course.track) yield* groundTiles(sc);
    this.scn = course.track ? null : new ChaseScenery(this); // cross country: ground, sky and race-day scenery
    // the track's trees (cross country trees are the scenery's own)
    if (this.scn) yield* this.scn.loadTreeSteps(sc.treeKinds);
    else this.spr = Object.fromEntries(
        sc.treeKinds.map((kd) =>
        [kd, Array.from({ length: 6 }, (_, i) => sc.makeTree(kd, new RNG(sc.seed + i * 17), 360))]));
    yield;
    yield* this.plantSteps();
    yield* this.builtSteps();
    yield* this.daySteps();
    if (!course.track && !this.indoor) this.ropes = yield* ropeSteps(this, this.scn?.barrierFrom() ?? sc.track.D);
    if (course.track) this.props = trackProps(course, sc.theme); // masts and the scoreboard
    this.ready = true;
  }

  /** a test of whether a map point is clear of the course by `margin` (a coarse grid of the course) @param {number} [r] how many of its 25 m squares about the point it looks in: margins to so far */
  clearOf(r = 2) { const w = this.over(); return courseClearGrid(w.X, w.Y, w.hwL, w.n, r, !!this.sc.course.route); }
  /**
   * All the ground the race goes over: the lap, a point a meter, then the link from each lap to the next, if there is one.
   * of(i): point i's lap meter.
   */
  ways() {
    if (this._ways) return this._ways;
    const { X, Y, hwL, lap, link: l } = this;
    if (!l) return (this._ways = { X, Y, hwL, n: lap, of: (i) => i });
    const n = lap + l.m, W = { X: new Float32Array(n), Y: new Float32Array(n), hwL: new Float32Array(n) };
    for (let p = 0; p < lap; p++) { W.X[p] = X[p]; W.Y[p] = Y[p]; W.hwL[p] = hwL[p]; }
    W.X.set(l.X, lap); W.Y.set(l.Y, lap); W.hwL.set(l.hw, lap);
    return (this._ways = { ...W, n, of: (i) => (i < lap ? i : (l.a + i - lap) % lap) });
  }
  /** ways, and where a course that doesn't end at its start is run on past the line (RUN_ON): the ground nothing may stand on. Left out, it
   * was open grass, with tents, trees and buses in the way of everyone who had finished @returns {ReturnType<ChaseView['ways']>} */
  over() {
    const w = this.ways(), D = this.sc.track.D;
    if (this.geom || !this.openEnd()) return w;
    if (this._over?.D === D) return this._over.w;
    const n = w.n + RUN_ON, last = Math.floor(this.lapPos(D - 1)), X = new Float32Array(n), Y = new Float32Array(n), hwL = new Float32Array(n);
    X.set(w.X.subarray(0, w.n)); Y.set(w.Y.subarray(0, w.n)); hwL.set(w.hwL.subarray(0, w.n));
    for (let i = 0; i < RUN_ON; i++) { const s = D + i, a = this.at(s); X[w.n + i] = a.x; Y[w.n + i] = a.y; hwL[w.n + i] = this.hw(s); }
    this._over = { D, w: { X, Y, hwL, n, of: (i) => (i < w.n ? w.of(i) : last) } };
    return this._over.w;
  }
  /** Where the mills stand (this.millSide) and the trees (this.buckets, by lap position, 8 m a bucket). */
  plant() { for (const g of [this.plantSteps(), this.builtSteps(), this.daySteps()]) drive(g); }
  /** plant, a piece at a time @returns {Generator<unknown, void>} */
  *plantSteps() {
    const sc = this.sc, tr = sc.track, course = sc.course, lap = tr.lap, { X, Y, TX, TY, hwL } = this;
    // (planted while the race was being set up: the same, already made)
    const from = { plan: sc.race.plan, land: lidarOf(course.id), theme: sc.theme, kinds: sc.treeKinds, track: tr };
    const had = course.track ? null : takePlanted(from);
    if (had) { Object.assign(this, had); return; }
    const begun = course.track ? null : takePlanting(from); // (or part of the way there: the rest of it)
    if (begun) { yield* begun.run; Object.assign(this, begun.made()); return; }
    // (its photograph's pixels, needed last: decoded while the ground is fitted)
    const bytes = !course.track && workerOn() && !this.scn?.aerial ? lidarOf(course.id)?.bytes : null;
    if (bytes) ahead(() => job('photoBytes', [bytes]));
    const clear = this.clearOf();
    /** a point d out to `side` of the course at p @param {number} p @param {number} side @param {number} d */
    const out = (p, side, d) => [X[p] + TY[p] * side * d, Y[p] - TX[p] * side * d];
    // mills stand on the right of the course where there's room, else on the left
    this.millSide = new Map();
    /** @type {number[][]} */
    const millAt = [];
    for (const f of featuresOf(tr, 'mill')) {
      const p = Math.round((((tr.offset + f.at) % lap) + lap) % lap), q = (p + 2) % lap;
      /** @param {number} sd */
      const ok = (sd) => [0, 6, 12].every((o) =>
          { const r = (p + o) % lap, [x, y] = out(r, sd, hwL[r] + 10); return clear(x, y, 4); });
      const side = ok(1) || !ok(-1) ? 1 : -1;
      this.millSide.set(p, side);
      millAt.push(out(q, side, hwL[q] + 10));
    }
    this.buckets = Array.from({ length: Math.ceil(lap / 8) + 1 }, () => []);
    const elevRaw = (/** @type {number} */ p) => this.elevRaw(p);
    if (!course.track) yield* this.buildGroundSteps(elevRaw);
    const wet = this.gnd && this.water();
    if (this.gnd && wet) {
      const { G, levels } = lakeBeds(this.gnd, wet, { X: this.X, Y: this.Y, hw: this.hwL });
      this.dry = this.gnd; this.gnd = G; this.lakes = levels;
      for (let p = 0; p < lap; p++) this.zc[p] = groundZ(G, this.X[p], this.Y[p]);
    }
    yield;
    // (its roads on the ground are the longest of the workers' jobs, and wait on none of the trees: begun now)
    const osm = !course.track && !course.indoor ? lidarOf(course.id)?.osm : null, soon = osm && this.gnd && !this.scn?.aerial && workerOn();
    const roads = soon ? yield* clearRoads(this, osm.roads, landOf(this)) : null, decks = this.decks;
    if (soon && roads) { this.roads = roads; ahead(() => osmJobOf(this)); this.roads = this.decks = undefined; yield; }
    /** the height of lap point p as drawn (the ground's under it), over EX @param {number} p */
    const elevLap = (p) => (this.gnd ? this.zc[((Math.round(p) % lap) + lap) % lap] / EX : elevRaw(p));
    /** the ground at a map point (cross country), else the course's height at the lap meter nearest @param {number} x
     * @param {number} y @param {number} p */
    const zAt = (x, y, p) => (this.gnd ? this.landZ(x, y) : elevLap(p) * EX);
    for (let p = 0; p < lap; p += 3) for (const side of [-1, 1]) {
      // the track: no trees in the infield, by the stands, or under a roof
      if (course.track && (side < 0 || this.inBowl(p) || course.indoor)) continue;
      this.triesAt(p).forEach(([pr, d0, dr], ti) => {
        const salt = 40 + ti * 7 + (side > 0 ? 3 : 0), R = (/** @type {number} */ k) => H1(p, salt + k);
        if (R(0) > pr) return;
        const [ox, oy] = out(p, side, hwL[p] + d0 + R(1) * dr), along = (R(2) - 0.5) * 3, x = ox + TX[p] * along;
        const y = oy + TY[p] * along;
        if (!clear(x, y, 1.2) || millAt.some(([mx, my]) => Math.hypot(x - mx, y - my) < 13)) return;
        const woods = this.terrL[p] === 'woods', tall = course.track ? (woods ? 13 : 8.5) + R(3) * 7 :
            (woods ? 10.5 : 7.5) + R(3) * 6;
        const kind = sc.treeKinds[Math.floor(R(4) * sc.treeKinds.length)];
        this.buckets[Math.floor(p / 8)].push({ p, x, y, z: zAt(x, y, p), h: tall, kind, v: Math.floor(R(5) * 6) });
      });
    }
    const Lid = !course.track ? lidarOf(course.id) : null;
    if (Lid && !this.scn?.aerial) yield* this.plantLidar(Lid); // measured from the air: its trees as they stand
    if (this.scn?.aerial) {
      yield;
      this.terrain = yield* buildTerrainSteps(this, this.scn.aerial, (p) => elevLap(p) * EX, sc.theme.rough, this.gnd);
      yield* this.plantAerial(clear, elevLap);
      this.blocks = yield* placeBlockSteps(this, this.placed ?? { k: this.mk, ox: 0, oy: 0 }, AERIALS[course.id]?.buildings ?? [],
          (p) => elevLap(p) * EX, AERIALS[course.id]?.own);
      const T = this.terrain;
      const land = landOf(this); // (the ground as drawn: the one ground, the venue's land past it)
      for (const b of this.blocks) b.z = Math.min(...b.pts.map(([x, y]) => land(x, y))); // on the land, its low corner
      yield;
      this.fields = yield* buildFieldSteps(this, this.scn.aerial, T, course.id);
      yield;
      for (const b of this.blocks) for (const r of this.raised) { // a building on a raised field stands on its top
        const [a, c] = r.local(b.pts.reduce((m, p) => m + p[0], 0) / b.pts.length, b.pts.reduce((m, p) => m + p[1], 0) / b.pts.length);
        if (r.at(a, c)) b.z = Math.max(b.z, r.zTop);
      }
      for (const [key, ts] of this.aTrees) { // none growing up through a raised field
        const keep = ts.filter((t) => !this.raised.some((r) => { const [a, b] = r.local(t.x, t.y); return r.at(a, b); }));
        if (keep.length < ts.length) this.aTrees.set(key, keep);
      }
      // as the venue's model has it (venueModel.js): no building inside another or half on the field, none half buried
      // in a slope by the course, no tree on the course or in a building
      yield* cleanVenueOfSteps(this);
    }
    if (osm) {
      this.houses = clearHouses(this, osm.blds); yield; housesTall(this, this.houses, landOf(this)); yield;
      if (roads) { this.roads = roads; this.decks = decks; } else this.roads = yield* clearRoads(this, osm.roads, landOf(this));
    }
  }
  /** all that is built there (structures.js), once it is planted, if that wasn't done ahead of the race @returns {Generator<unknown, void>} */
  *builtSteps() {
    const { course } = this.sc;
    if (course.track || course.indoor || this.stood) return;
    yield* this.standSteps(yield* structureSteps(this, landOf(this)));
    this.stood = true;
  }
  /** what the race itself puts by the course (its teams' tents, the buses and cars), once it is planted @returns {Generator<unknown, void>} */
  *daySteps() {
    const { course } = this.sc;
    if (!course.track && !course.indoor) yield* this.standSteps(yield* dayStructureSteps(this, landOf(this)));
  }
  /** more structures stood on the course: no tree, tuft or fan in them @param {import('./solids.js').Structure[]} list @returns {Generator<unknown, void>} */
  *standSteps(list) {
    const on = builtOn(list), was = this.builtAt;
    this.structs = [...this.structs ?? [], ...list]; this.panes = undefined;
    this.builtAt = (x, y) => on(x, y) || !!was?.(x, y);
    yield;
    buildsInScrub(this, list);
    yield;
    for (const [key, ts] of this.aTrees ?? []) { const keep = ts.filter((t) => !on(t.x, t.y)); if (keep.length < ts.length) this.aTrees.set(key, keep); }
    this.buckets = this.buckets.map((b) => (b.some((t) => on(t.x, t.y)) ? b.filter((t) => !on(t.x, t.y)) : b));
  }
  /**
   * A venue with a map of its ground: a tree wherever the map has trees, out to 90 m from the
   * course, each in the bucket of the nearest meter of course.
   * @param {(x: number, y: number, m: number) => boolean} clear @param {(p: number) => number} elevLap
   * @returns {Generator<void, void>} (it yields every few rows of the map)
   */
  *plantAerial(clear, elevLap) {
    const L = lidarOf(this.sc.course.id);
    if (L) { yield* this.plantLidar(L); return; }
    const aw = /** @type {import('./aerialWorld.js').AerialWorld} */ (this.scn?.aerial), sc = this.sc;
    const { X, Y, hwL, n: lap, of } = this.over(), G = 30, grid = new Map(), REACH = 700, NG = Math.ceil(REACH / G);
    const KEY = (/** @type {number} */ gx, /** @type {number} */ gy) => (gx + 4096) * 8192 + gy + 4096;
    for (let p = 0; p < lap; p += 3) {
      const k = KEY(Math.floor(X[p] / G), Math.floor(Y[p] / G));
      let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(p);
    }
    const TREE = 2, step = Math.max(1, Math.round(5 / aw.size));
    for (let j = 0; j < aw.h; j += step) for (let i = 0; i < aw.w; i += step) {
      if (!i && !(j % (step * 6))) yield;
      if (aw.cells[j * aw.w + i] !== TREE) continue;
      const R = (/** @type {number} */ k) => H1(j * 7919 + i, 300 + k);
      let [cx, cy] = aw.world(i + (R(0) - 0.5) * step, j + (R(1) - 0.5) * step);
      const gx = Math.floor(cx / G), gy = Math.floor(cy / G);
      let best = -1, bd = REACH;
      // the nearest meter of course: the grid's rings outward, done once a ring is further off than the nearest yet
      for (let r = 0; r <= NG && (best < 0 || bd > (r - 1) * G); r++) {
        for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v += (u === -r || u === r || r === 0) ? 1 : 2 * r) {
          const c = grid.get(KEY(gx + u, gy + v)); if (!c) continue;
          for (const p of c) { const dd = Math.hypot(X[p] - cx, Y[p] - cy); if (dd < bd) { bd = dd; best = p; } }
        }
      }
      if (best < 0 || bd < hwL[best] + 2 || !clear(cx, cy, 1.5)) continue;
      if (bd > 90 && R(5) > (bd > 350 ? 0.18 : bd > 170 ? 0.3 : 0.45)) continue; // the far groves thinner: past 90 m they read as a mass anyway
      // dry hills (Mt. SAC): what the map shows dark is mostly chaparral, a few oaks standing in it; a tree on
      // every dark patch was a forest where the real hillsides are open grass and scrub
      if (sc.theme.oaks && R(6) > (bd > 12 ? 0.3 : 0.6)) continue;
      const kind = sc.treeKinds[Math.floor(R(2) * sc.treeKinds.length)];
      const h = sc.theme.oaks ? 5 + R(3) * 6 : 7 + R(3) * 7;
      // its crown clear of the course: one hanging over it, the lens ran through its leaves, a picture filling the view
      const need = hwL[best] + h * 0.35 + 1.5;
      if (bd < need) {
        const k = need / Math.max(0.01, bd);
        cx = X[best] + (cx - X[best]) * k; cy = Y[best] + (cy - Y[best]) * k;
        if (!clear(cx, cy, 1.5)) continue;
      }
      const z = this.gnd ? this.landZ(cx, cy) : this.terrain ? terrainZ(this.terrain, cx, cy) : elevLap(of(best)) * EX; // on the land where it stands
      const t = { p: of(best), x: cx, y: cy, z, h, kind, v: Math.floor(R(4) * 6) }, key = this.aKey(cx, cy);
      let cell = this.aTrees.get(key); if (!cell) this.aTrees.set(key, (cell = [])); cell.push(t);
    }
  }
  /**
   * A venue measured from the air (lidar.js): every tree where it stands, as tall and wide as it is. Drawn in 3D with
   * the ground (chaseGL.js treeMesh), not as pictures; none standing on the course (the course as drawn here can
   * be a meter or two off the real one).
   * @param {import('./lidar.js').Lidar} L @returns {Generator<void, void>}
   */
  *plantLidar(L) {
    const { X, Y, hwL, n: lap, of } = this.over(), G = 30, grid = new Map();
    const KEY = (/** @type {number} */ gx, /** @type {number} */ gy) => (gx + 4096) * 8192 + gy + 4096;
    for (let p = 0; p < lap; p += 2) {
      const k = KEY(Math.floor(X[p] / G), Math.floor(Y[p] / G));
      let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(p);
    }
    let widest = 0;
    for (const w of hwL) widest = Math.max(widest, w);
    yield;
    const all = this.sc.course.id === 'mtsac' ? mtsacBed(standingTrees(L), X, Y) : standingTrees(L), bare = this.sc.theme.trees === 'bare';
    const wood = woodsOf(this.sc.course);
    /** @type {number[]} the scrub by the course: x, y, radius, height */ const scrub = [];
    // how many trees stand in each 12 m square: one in the open or at a wood's edge (a square beside it with none) is
    // seen whole, one inside a wood is a piece of its roof
    /** @type {Map<number, number>} */ const stand = new Map(), sq = (/** @type {number} */ v) => Math.floor(v / 12);
    for (const t of all) if (t.base !== 0) { const k = KEY(sq(t.x), sq(t.y)); stand.set(k, (stand.get(k) ?? 0) + 1); }
    const open = (/** @type {{ x: number, y: number }} */ t) => { // (on how many of its four sides)
      const a = sq(t.x), b = sq(t.y);
      return Number(!stand.has(KEY(a - 1, b))) + Number(!stand.has(KEY(a + 1, b))) + Number(!stand.has(KEY(a, b - 1))) + Number(!stand.has(KEY(a, b + 1)));
    };
    /** @type {Map<number, { x: number, y: number, c: number[] }[]>} */ const round = new Map();
    for (let i = 0; i < all.length; i++) {
      if (!(i % 50)) yield;
      let t = all[i]; if (this.wetAt(t.x, t.y, 0) && !this.ashore(t)) continue;
      const gx = Math.floor(t.x / G), gy = Math.floor(t.y / G);
      let best = -1, bd = 1e9;
      // the nearest meter of it within four squares: the squares near a tree's own with any of the course in them are found
      // once for all the trees in it. First how near any of it is, squared; then only the meters about that near are
      // measured: the first of them in the squares' order, as when every one was.
      const kt = KEY(gx, gy);
      let near = round.get(kt);
      if (!near) {
        round.set(kt, (near = []));
        for (let u = -4; u <= 4; u++) for (let w = -4; w <= 4; w++) { const c = grid.get(KEY(gx + u, gy + w)); if (c) near.push({ x: (gx + u) * G, y: (gy + w) * G, c }); }
      }
      let lim = Infinity;
      for (const { x, y, c } of near) {
        const ex = gapTo(t.x, x, G), ey = gapTo(t.y, y, G);
        if (ex * ex + ey * ey > lim) continue;
        for (const p of c) { const a = X[p] - t.x, b = Y[p] - t.y, d = a * a + b * b; if (d < lim) lim = d; }
      }
      lim = lim * (1 + 1e-9) + 1e-9; // (room for the rounding of the two ways of measuring)
      for (const { x, y, c } of near) {
        const ex = gapTo(t.x, x, G), ey = gapTo(t.y, y, G);
        if (ex * ex + ey * ey > lim) continue;
        for (const p of c) {
          const a = X[p] - t.x, b = Y[p] - t.y;
          if (a * a + b * b > lim) continue;
          const d = Math.hypot(a, b); if (d < bd) { bd = d; best = p; }
        }
      }
      let edge = best < 0 ? 1e9 : bd - hwL[best];
      if (bd < widest + Math.max(12, ...t.r)) edge = edgeOf({ X, Y, hwL }, t, near, edge, { widest, G });
      if (edge < 1) { // its stem on the course: beside it, if it is one of a wood's (left out, the woods had no roof over the path)
        const by = t.h > 7 && edge > -7 && t.base !== 0 && open(t) < 3 ? besideOf({ X, Y, hwL }, t, best, H1(i, 913)) : null;
        if (!by || this.wetAt(by.x, by.y, 0)) continue;
        edge = edgeOf({ X, Y, hwL }, by, near, 1e9, { widest, G });
        if (edge < 1) continue;
        t = by;
      }
      if (trackAt(this, t.x, t.y, 1.5)) continue; // or on the running track it goes onto, or the field inside
      // more than 120 m into a wood, fewer (each a little wider): seen that far off and that low, the wood is one roof of leaves
      // either way, and every crown in a forest was millions of triangles
      // (scrub too, all the way out: thinned past 90 m, each clump a little bigger, so a hillside of it reads as one
      // far off and never ends at a line)
      const shrub = t.base === 0, far = best < 0 ? 0.4 : shrub && bd > 90 ? 0.5 : 1; // (past the search's 120 m)
      if (far < 1 && H1(i, 911) > far) continue;
      let r = far < 1 ? t.r.map((v) => v * (shrub ? 1.25 : 1.15)) : t.r, base = t.base;
      // (no crown is wider than one and a half times its tree's height: several low trees measured as one were a slab in the air)
      if (!shrub && Math.max(...r) > t.h * 0.75) r = r.map((v) => Math.min(v, t.h * 0.75));
      // a crown out over the course: the runners go under it, so it starts above their heads (low, the lens was in
      // it and the runners behind it); a bush stops at the course's edge
      const room = edge - 0.3, over = !shrub && room < Math.max(...r);
      if (room < Math.max(...r)) {
        if (shrub) r = r.map((v) => Math.min(v, Math.max(0.6, room)));
        else if (base < 5) base = Math.min(Math.max(base, 5), t.h * 0.6);
      } else if (!shrub) {
        ({ base, r } = fullCrown(this.sc.theme.trees, t.h, base, r, i));
        if (Math.max(...r) > room) r = r.map((v) => Math.min(v, room)); // (made fuller, still not over the course: that low, it was in their faces)
      }
      // (over where the fans stand, a low crown starts above their heads: they were legs under a bush. One too small for that is a bush to them)
      const low = !shrub && edge - Math.max(...r) < 3.8 && base < 2.7;
      if (low) base = Math.min(2.7, t.h * 0.6);
      let room2 = edge < 26 ? roomOf({ X, Y, hwL, n: lap }, t, near, { reach: Math.min(26, 2 + 1.7 * Math.max(...t.r, t.h * 0.36)), widest, G }) : null;
      if (room2) { // as near the rope as the laser puts it, its roots (or a bush) were over it: a step back from it
        const need = shrub ? Math.max(...r) * 1.3 : Math.min(1.3, (0.1 + 0.014 * t.h) * 1.9), step = Math.min(1.3, need - room2.free);
        if (step > 0.02) {
          const by = { ...t, x: t.x - room2.ux * step, y: t.y - room2.uy * step }, q = roomOf({ X, Y, hwL, n: lap }, by, near, { reach: 26, widest, G });
          if (q && q.free > room2.free && !this.wetAt(by.x, by.y, 0) && !trackAt(this, by.x, by.y, 1.5)) { t = by; room2 = q; }
        }
      }
      const p = best >= 0 ? of(best) : 0, z = this.gnd ? this.landZ(t.x, t.y) : 0, sides = shrub ? 0 : open(t);
      /** @type {number[] | null} */ let way = null;
      if (best >= 0 && (room2 || (!shrub && bd < 28))) {
        const dx = X[best] - t.x, dy = Y[best] - t.y, d = Math.hypot(dx, dy) || 1, m = (/** @type {number} */ q) => parseInt(wood.air?.[q] ?? '0', 36) / 5, q = Math.floor(best / 10), air = [m(q), m(q - 1), m(q + 1)].filter((v) => v > 0);
        // (never lower than the lens; and over the path's own ground: many a tree stands well below it, or above)
        const up = this.gnd ? Math.max(...[-4, 0, 4].map((k) => { const i = Math.max(0, Math.min(X.length - 1, best + k)); return this.landZ(X[i], Y[i]); })) - this.landZ(t.x, t.y) : 0;
        const here = this.gnd ? this.landZ(t.x, t.y) : 0; let hi = 0; // (the course's ground over the tree's own)
        if (room2) { hi = -Infinity; for (const p of room2.by) hi = Math.max(hi, this.gnd ? this.landZ(X[p], Y[p]) : 0); hi -= here; }
        way = [...(room2 ? [room2.ux, room2.uy, room2.to + hwL[best]] : [dx / d, dy / d, d]), hwL[best], Math.max(2.9, air.length ? Math.min(...air) : Math.min(t.base, 6)) + up, room2 ? Math.max(0.1, room2.free) : 99, HEADROOM[0] + 0.12 + hi];
        if (!shrub) r = over ? t.r : t.r.map((v) => Math.min(v, Math.max(0.8, room)));
      }
      const tree = { p, x: t.x, y: t.y, z, h: t.h, kind: this.sc.treeKinds[i % this.sc.treeKinds.length], v: i % 6,
        L: { base, r, near: bd < (shrub ? 35 : bare ? 120 : 70), open: sides > 0 && best >= 0 && bd < SHAPED, stem: sides > 1, shrub, over: over || low, b0: t.base, way, grown: bd < 28, back: Math.min(1, Math.max(0, (bd - 9) / 24)) } }; // (stem: with woods on three sides, its crown is the wood's edge)
      const key = this.aKey(t.x, t.y);
      let cell = this.aTrees.get(key); if (!cell) this.aTrees.set(key, (cell = [])); cell.push(tree);
      if ((shrub && bd < 90) || (low && base < 2)) scrub.push(t.x, t.y, Math.max(...r) * 0.85, t.h);
    }
    // where the scrub by the course stands, a meter at a time (its height, decimeters): no grass tuft is drawn in it or
    // behind it (the tufts are drawn over the 3D picture: one in a bush showed through it)
    if (scrub.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < scrub.length; k += 4) { x0 = Math.min(x0, scrub[k]); y0 = Math.min(y0, scrub[k + 1]); x1 = Math.max(x1, scrub[k]); y1 = Math.max(y1, scrub[k + 1]); }
      x0 = Math.floor(x0 - 4); y0 = Math.floor(y0 - 4);
      const nx = Math.ceil(x1 + 4 - x0), ny = Math.ceil(y1 + 4 - y0), H = new Uint8Array(nx * ny);
      for (let k = 0; k < scrub.length; k += 4) {
        if (!(k % 4000)) yield;
        const cx = scrub[k] - x0, cy = scrub[k + 1] - y0, rr = scrub[k + 2], h = Math.min(255, Math.round(scrub[k + 3] * 10));
        for (let j = Math.max(0, Math.floor(cy - rr)); j <= Math.min(ny - 1, Math.ceil(cy + rr)); j++)
          for (let i = Math.max(0, Math.floor(cx - rr)); i <= Math.min(nx - 1, Math.ceil(cx + rr)); i++)
            if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) <= rr && H[j * nx + i] < h) H[j * nx + i] = h;
      }
      this.scrub = { x0, y0, nx, ny, H };
    }
  }
  /** A tree measured over open water stands on the nearest bank, its crown out over it; none within 6 m, or a bush (a bridge or
   * a pier the scan took for one), and it isn't there. @param {{ x: number, y: number, base: number }} t moved @returns {boolean} */
  ashore(t) {
    if (t.base === 0) return false;
    for (let d = 1.5; d <= 6; d += 1.5) for (let k = 0; k < 8; k++) {
      const x = t.x + d * Math.cos(k * Math.PI / 4), y = t.y + d * Math.sin(k * Math.PI / 4);
      if (!this.wetAt(x, y, 0.4)) { t.x = x; t.y = y; return true; }
    }
    return false;
  }
  /** how tall the scrub is at a world point (m; 0 where there's none) @param {number} x @param {number} y */
  scrubAt(x, y) {
    const S = this.scrub;
    if (!S) return 0;
    const i = Math.floor(x - S.x0), j = Math.floor(y - S.y0);
    return i < 0 || j < 0 || i >= S.nx || j >= S.ny ? 0 : S.H[j * S.nx + i] / 10;
  }
  /** [chance, distance out, spread] for each try at a tree at p @param {number} p @returns {number[][]} */
  triesAt(p) {
    if (!this.sc.course.track && lidarOf(this.sc.course.id)) return []; // (its trees are the ones measured: plantLidar)
    const th = this.sc.theme, woods = this.terrL[p] === 'woods';
    if (this.sc.course.track) return [[0.12, 40, 40]];
    if (this.scn?.aerial) return []; // its map says where the trees are (plantAerial)
    if (this.sc.course.id === 'mtsac') return mtsacTreeTries(p);
    if (woods) return [[0.82, 0.8, 5], [0.7, 7, 24]];
    if (this.hwL[p] < 6) return [[0.3, 3, 18]]; // a trail
    return [[['bare', 'poplar', 'palm'].includes(th.trees) ? 0.08 : 0.13, 8, 42]];
  }
  /** a stadium bowl: where the track has stands, and a little way either side, nothing else @param {number} p */
  inBowl(p) {
    const lap = this.lap;
    return (this.sc.course.stands ?? []).some(([p0, p1]) =>
        [p, p + lap, p - lap].some((q) => q >= p0 - 30 && q < p1 + 30));
  }

  /**
   * Whether race meter s is ground a real route (sim/route.js) already ran, lying just as it did then: its surface and its
   * ropes are drawn once. (By a join, where the line eases across from one stretch to the next, it isn't: both are.)
   * @param {number} s
   */
  drawnBefore(s) {
    const R = this.sc.course.route, D = this.sc.track.D;
    if (!R || s < 0 || s > D) return false;
    const i = Math.round(s), g = R.same[i];
    if (g === i) return false;
    const { X, Y, TX, TY, hwL, terrL } = this;
    return Math.abs((X[i] - X[g]) * TY[g] - (Y[i] - Y[g]) * TX[g]) < 0.15 && Math.abs(hwL[i] - hwL[g]) < 0.1 && terrL[i] === terrL[g];
  }
  /** @param {number} s */
  lapPos(s) { return (((this.sc.track.offset + s) % this.lap) + this.lap) % this.lap; }
  /**
   * the course at s (behind the start line, as it runs on back along the start direction) @param {number} s @returns
   * {At}
   */
  at(s) {
    let K = this._atK, V = this._atV;
    if (!K || !V) {
      K = this._atK = new Float64Array(3072).fill(NaN);
      V = this._atV = new Array(3072);
    }
    // whole and half meters, asked for again frame after frame, have the first 2048 places (a kilometer: with half that, the far end of
    // what's in view took the near end's, and both were worked out every frame); the rest (a runner's place,
    // the camera's: another every frame) the other 1024, each soon taken by the next. (With 8192 for all, thousands of
    // answers never asked for again were kept a few seconds each: long enough for the collector to move them in with
    // what stays, and clearing that out is its long pause.)
    const s2 = s * 2, h = Number.isInteger(s2) ? s2 & 2047 : 2048 | ((s * 1024) & 1023);
    let a = K[h] === s ? V[h] : null;
    if (!a) { a = this.atRaw(s); K[h] = s; V[h] = a; }
    return a;
  }
  /** at(), for a place asked about once and done with (a runner's): the one object, written over by the next asked for here.
   * (Made anew, they were the most garbage of anything in a frame.) @param {number} s @returns {At} */
  atNow(s) { return Number.isInteger(s * 2) ? this.at(s) : this.atTo(s, AT_NOW); }
  /** at(), worked out @param {number} s @returns {At} */
  atRaw(s) { return this.atTo(s, { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, k: 0.5 }); }
  /** at(), worked out into o @param {number} s @param {At} o @returns {At} */
  atTo(s, o) {
    if (s < 0) { const b = this.behind(s); o.x = b.x; o.y = b.y; o.tx = b.tx; o.ty = b.ty; o.k = b.k; return o; }
    const D = this.sc.track.D;
    if (s > D - 1 && this.openEnd()) { // past the line of a course that doesn't come back to its start: straight on
      // (from a meter before it: the line itself is lap meter 0 again, the start)
      const a = this.at(D - 1), d = s - (D - 1);
      o.x = a.x + a.tx * d; o.y = a.y + a.ty * d; o.tx = a.tx; o.ty = a.ty; o.k = 0;
      return o;
    }
    const l = this.link, q = l ? this.sc.track.linkAt(s) : -1, onLink = !!l && q >= 0;
    const p = onLink ? q : this.lapPos(s), i = Math.floor(p), j = onLink ? Math.min(i + 1, l.m - 1) : (i + 1) % this.lap, f = p - i;
    const { X, Y, TX, TY, K } = onLink ? l : this;
    const tx = TX[i] + (TX[j] - TX[i]) * f, ty = TY[i] + (TY[j] - TY[i]) * f, L = Math.hypot(tx, ty) || 1;
    o.x = X[i] + (X[j] - X[i]) * f; o.y = Y[i] + (Y[j] - Y[i]) * f; o.tx = tx / L; o.ty = ty / L; o.k = K[i] + (K[j] - K[i]) * f;
    return o;
  }
  /**
   * Whether the course ends somewhere other than where it starts (Mt. SAC: off the airstrip, home in the
   * stadium). Past the line its lap ran on around to the start, so after the finish the view was
   * suddenly back on the airstrip.
   */
  openEnd() {
    if (this.open == null) {
      const tr = this.sc.track, p = this.lapPos(tr.D - 1), q = this.lapPos(0), i = Math.floor(p), j = Math.floor(q);
      this.open = !!this.sc.course.route || (!this.geom && Math.hypot(this.X[i] - this.X[j], this.Y[i] - this.Y[j]) > 25);
    }
    return this.open;
  }
  /**
   * Behind the start line the bend the course starts on eases out over BEHIND_EASE meters, then
   * runs straight (the lap would wrap onto the finish straight, which can meet the start at a
   * right angle). Cut off straight at the line, anyone off the center of a start on a bend changed
   * speed and direction there at a stroke. Worked out a meter at a time back to 200 m.
   * @param {number} s
   */
  behind(s) {
    const B = (this._behind ??= this.makeBehind()), u = -s;
    if (u >= B.n) {
      const c = Math.cos(B.h[B.n]), sn = Math.sin(B.h[B.n]), e = u - B.n;
      return { x: B.x[B.n] - c * e, y: B.y[B.n] - sn * e, tx: c, ty: sn, k: 0 };
    }
    const m = Math.floor(u), f = u - m, hd = B.h[m] + (B.h[m + 1] - B.h[m]) * f;
    /** @param {Float64Array} A */
    const at = (A) => A[m] + (A[m + 1] - A[m]) * f;
    return { x: at(B.x), y: at(B.y), tx: Math.cos(hd), ty: Math.sin(hd), k: at(B.k) };
  }
  makeBehind() {
    const a = this.at(0), a1 = this.at(1), a2 = this.at(2), n = 200, L = BEHIND_EASE;
    const [x, y, h, k] = [0, 0, 0, 0].map(() => new Float64Array(n + 1));
    x[0] = a.x; y[0] = a.y; h[0] = Math.atan2(a.ty, a.tx);
    // the bend's curvature and how fast the heading turns each go on from the line as they arrive
    // at it, value and slope, and ease to nothing: a step in either moved anyone off the center
    /** @param {number} v0 @param {number} d0 */
    const ease = (v0, d0) => (/** @type {number} */ m) => {
      if (m >= L) return 0;
      const t = m / L;
      return (2 * t ** 3 - 3 * t * t + 1) * v0 - (t ** 3 - 2 * t * t + t) * L * d0;
    };
    const t0 = angDiff(Math.atan2(a1.ty, a1.tx), h[0]);
    const t1 = angDiff(Math.atan2(a2.ty, a2.tx), Math.atan2(a1.ty, a1.tx));
    const kAt = ease(a.k, a1.k - a.k), turn = ease(t0, t1 - t0);
    k[0] = a.k;
    for (let m = 1; m <= n; m++) {
      k[m] = kAt(m);
      h[m] = h[m - 1] - (turn(m - 1) + turn(m)) / 2; // (left bends positive: going back, the heading unwinds)
      const hh = (h[m - 1] + h[m]) / 2;
      x[m] = x[m - 1] - Math.cos(hh); y[m] = y[m - 1] - Math.sin(hh);
    }
    return { x, y, h, k, n };
  }
  /**
   * The world point `off` meters right of the center line. On the inside of a bend tighter than
   * the course is wide, offsets are squeezed smoothly short of its center, so the inside tape never
   * folds back and runners keep their order.
   * @param {At} a @param {number} off @returns {[number, number]}
   */
  side(a, off) {
    this.sideTo(a, off);
    return [SIDE[0], SIDE[1]];
  }
  /** side(), its x and y put in SIDE instead of a new pair: read them before anything else is asked (asked for hundreds
   * of times a frame, the pairs were a good part of its garbage, and clearing that away its slowest frames)
   * @param {At} a @param {number} off */
  sideTo(a, off) {
    if (off * a.k < 0) {
      const lim = 0.75 / Math.abs(a.k), u = Math.abs(off), knee = lim * 0.5;
      if (u > knee) off = Math.sign(off) * (knee + (lim - knee) * Math.tanh((u - knee) / (lim - knee)));
    }
    SIDE[0] = a.x + a.ty * off; SIDE[1] = a.y - a.tx * off;
  }
  /** @param {number} s */
  z(s) {
    const tr = this.sc.track, G = this.gnd;
    if (!G) return tr.elevAt(clamp(s, 0, tr.D)) * EX;
    if (s < 0 || (s > tr.D - 1 && this.openEnd()) || (this.link && tr.linkAt(s) >= 0)) { const a = this.at(s); return groundZ(G, a.x, a.y); }
    const p = this.lapPos(s), i = Math.floor(p), t = p - i, Z = this.zc, L = this.lap;
    return Z[i % L] * (1 - t) + Z[(i + 1) % L] * t;
  }
  /**
   * How much higher the ground is `off` across the course from its center (cross country): the course lies on the
   * ground across its width as well as along it, so where two stretches overlap their surfaces are one. The ground
   * there as it is drawn (landZ: the mesh's triangles, straight between its corners), so what stands on it stands on
   * what is seen: on the smooth ground's curve a stake, a fan or a runner's feet were up to a few tenths of a meter off
   * the drawn ground where it bent most.
   * @param {At} a @param {number} off
   */
  xslope(a, off) {
    const G = this.gnd;
    if (!G) return 0;
    if (!off) return this.landZ(a.x, a.y) - groundZ(G, a.x, a.y);
    this.sideTo(a, off);
    return this.landZ(SIDE[0], SIDE[1]) - groundZ(G, a.x, a.y);
  }
  /**
   * The pairs of lap meters on different stretches that run over each other (a crossing, a start on the finish
   * straight), with how much (1 at the same spot): p, q, weight in threes; some hundred meters at a time.
   * @returns {Generator<void, number[]>}
   */
  *sharedGround() {
    const { X, Y, hwL, lap } = this, open = !!this.openEnd(), CELL = 12, grid = new Map(), out = [];
    const key = (/** @type {number} */ a, /** @type {number} */ b) => a * 100003 + b;
    for (let p = 0; p < lap; p++) {
      const k = key(Math.floor(X[p] / CELL), Math.floor(Y[p] / CELL));
      let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(p);
    }
    /** the cells around the last meter's, those with any of the course in them (a dozen meters in a row share them) @type {number[][]} */
    let near = [], was = NaN;
    for (let p = 0; p < lap; p++) {
      if (p && !(p % 256)) yield;
      const cx = Math.floor(X[p] / CELL), cy = Math.floor(Y[p] / CELL), cand = [], at = key(cx, cy);
      if (at !== was) {
        was = at; near = [];
        for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const c = grid.get(key(cx + a, cy + b)); if (c) near.push(c); }
      }
      for (const c of near) for (let i = 0; i < c.length; i++) {
        const q = c[i], gap = Math.abs(p - q);
        if (q <= p || (open ? gap : Math.min(gap, lap - gap)) < 60) continue;
        const dx = X[p] - X[q], dy = Y[p] - Y[q], m = Math.max(hwL[p], hwL[q]);
        if (dx * dx + dy * dy > m * m * 1.000001) continue; // (well apart: no need of the exact distance)
        // one's center on the other's surface: a crossing, or two stretches run as one. (Legs side by side, their
        // edges touching, may stand at different heights, a bank between them: the ground tilts their edges to meet.)
        const r = Math.max(hwL[p], hwL[q]), d = Math.hypot(X[p] - X[q], Y[p] - Y[q]);
        if (d < r) cand.push([q, d, r]);
      }
      // on each other stretch only the meter straight across: paired with every meter of it within reach, a path
      // run twice up a slope was made level
      cand.sort((u, v) => u[0] - v[0]);
      for (let i = 0; i < cand.length;) {
        let j = i, best = i;
        while (j + 1 < cand.length && cand[j + 1][0] - cand[j][0] <= 2) { j++; if (cand[j][1] < cand[best][1]) best = j; }
        const [q, d, r] = cand[best];
        out.push(p, q, 1 - d / r);
        i = j + 1;
      }
    }
    return out;
  }
  /**
   * The one ground (ground.js), fitted to the course's profile along its center and across its width, and the
   * stretches behind the start and past an open finish.
   * @param {(p: number) => number} elevRaw the profile's height at lap meter p (unexaggerated)
   */
  buildGround(elevRaw) { drive(this.buildGroundSteps(elevRaw)); }
  /** the course's own height at lap meter p (a race shorter than an open route runs only its end: the rest of the route
   * keeps the course's own heights) @param {number} p */
  elevRaw(p) {
    const tr = this.sc.track, lap = tr.lap, i = Math.round((((p - tr.offset) % lap) + lap) % lap);
    // (nor is a meter first come to on the link from lap to lap the lap's own ground: its height was given the finish straight, and at Mt. SAC
    // the track sank 5 m along the last lap and rose in a hill past the line)
    return i <= tr.D && !(this.link && tr.linkAt(i) >= 0) ? tr.elev[i] : elevAtLap(this.sc.course, p);
  }
  /** buildGround, a piece at a time @param {(p: number) => number} elevRaw @returns {Generator<unknown, void>} */
  *buildGroundSteps(elevRaw) {
    const { X, Y, TX, TY, K, hwL, lap } = this, tr = this.sc.track, open = this.openEnd();
    /** @type {number[]} */ const pts = [];
    /** @type {number[]} each point's lap meter (-1 off the lap) */ const of = [];
    /** @param {At} a @param {number} z @param {number} hw @param {number} wc @param {number} p */
    const across = (a, z, hw, wc, p) => {
      pts.push(a.x, a.y, z, wc); of.push(p);
      for (let o = 1.5; o <= hw + 0.01; o += 1.5) for (const sg of [-1, 1]) {
        const [x, y] = this.side(a, sg * o); pts.push(x, y, z, wc * 0.35); of.push(p);
      }
    };
    const T = new Float64Array(lap);
    for (let p = 0; p < lap; p++) {
      if (p && !(p % 512)) yield;
      const L = Math.hypot(TX[p], TY[p]) || 1;
      T[p] = elevRaw(p) * EX;
      across({ x: X[p], y: Y[p], tx: TX[p] / L, ty: TY[p] / L, k: K[p] }, T[p], hwL[p], 1, p);
    }
    // (the castle a race runs through stands on ground of one height: the climb to it is drawn steeper than the land around, and its far end stood 9 m over that)
    const hall = this.sc.course.features.find((f) => f.hall);
    if (hall) for (const [x, y] of castleSite()) { pts.push(x, y, T[Math.round(hall.at + (hall.len ?? 0) / 2)], 0.3); of.push(-1); }
    // behind the start and past the finish of a course that doesn't end where it starts: off the lap, weakly (a lap
    // course's run-in behind its start is its own last stretch, already there)
    if (open) {
      const z0 = tr.elevAt(0) * EX, z1 = tr.elevAt(tr.D) * EX;
      // (a race shorter than the route starts part way along it: behind its start is the route itself, already there)
      if (!(tr.offset > 0)) for (let s = -200; s < 0; s += 2) across(this.at(s), z0, this.hw(0) * 0.5, 0.15, -1);
      for (let s = tr.D; s < tr.D + 200; s += 2) across(this.at(s), z1, this.hw(tr.D) * 0.5, 0.15, -1);
    }
    const dem = demOf(this.sc.course.id, this.placed), base = dem ? (/** @type {number} */ x, /** @type {number} */ y) => dem(x, y) : null;
    const P = Float64Array.from(pts);
    /** @returns {Generator<unknown, import('./ground.js').Ground>} */
    const solve = function* (/** @type {ChaseView} */ v) {
      // where stretches lie on the same ground (a crossing, legs side by side) their profiles disagree, by as much as
      // 15 m; fitted as they are, the ground went between them with a sharp bend in each (a crease across the
      // course). So first their heights are made to agree, by the least smooth change along each (ground.js agree):
      // the rest of the course keeps its own heights.
      yield;
      const pairs = yield* v.sharedGround();
      yield;
      if (pairs.length) {
        // the more they disagree, the longer the change is spread: a 15 m step eased in over 40 m was a crease
        let most = 0;
        for (let k = 0; k < pairs.length; k += 3) most = Math.max(most, Math.abs(T[pairs[k]] - T[pairs[k + 1]]) * pairs[k + 2]);
        const c = /** @type {Float64Array} */ (yield* wait(job('agree', [T, pairs, open, clamp(20 + most * 8, 40, 160)]))); // (on the worker)
        for (let k = 0; k < of.length; k++) if (of[k] >= 0) P[4 * k + 2] += c[of[k]];
      }
      yield;
      // with the land measured from the air, the ground reaches its edge (up to 600 m past the course): the hills, roads
      // and houses around the course stand on the land as it is, not on the course's ground carried on flat
      const Lm = lidarOf(v.sc.course.id);
      let pad = 120;
      if (Lm && base) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let k = 0; k < P.length; k += 4) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); y0 = Math.min(y0, P[k + 1]); y1 = Math.max(y1, P[k + 1]); }
        const lx0 = Lm.x0 + 8, lx1 = Lm.x0 + Lm.nx * Lm.step - 8, ly0 = Lm.y0 + 8, ly1 = Lm.y0 + Lm.ny * Lm.step - 8;
        pad = clamp(Math.max(x0 - lx0, lx1 - x1, y0 - ly0, ly1 - y1), 120, 600);
      }
      // (solved on the worker, the base's heights it needs worked out here first: buildPool.js)
      return yield* fitGroundSteps(P, { base, pad, *solve(pts, o) {
        const at = yield* groundBase(pts, o);
        return yield* wait(job('solveGround', [pts, { C: o.C, pad: o.pad, bend: o.bend ?? GROUND_BEND, stretch: o.stretch ?? GROUND_STRETCH, at }]));
      } });
    };
    yield;
    // (solved once: kept in the browser for the next race over it)
    const { id } = this.sc.course, roads = lidarOf(id)?.osm?.roads;
    const G = yield* keptGround(groundKey(id, this.placed, open, [P, hwL, X, Y, cutsOf(id, roads), RAISED], [this.buildGroundSteps, this.sharedGround, sinkRoads, raiseTrack, levelCampus]), (function* (/** @type {ChaseView} */ v) {
      // (dug and raised for what stands on it, once: kept so, and on a ground of its own, as the solved one is kept too)
      const g = yield* solve(v), G = { ...g, Z: g.Z.slice() };
      sinkRoads(v, G, roads);
      if (id === 'mtsac') { raiseTrack(v, G); if (base) levelCampus(v, G, base); }
      return G;
    }).bind(null, this));
    this.gnd = G;
    this.zc = new Float32Array(lap);
    for (let p = 0; p < lap; p++) this.zc[p] = groundZ(G, X[p], Y[p]);
  }
  /**
   * a banked bend's height above the curb (on the left), `off` right of the center line @param {number} s @param
   * {number} off
   */
  bank(s, off) {
    if (this.gnd) return this.xslope(this.at(s), off);
    const g = this.geom; return g?.bank ? bankLift(g, this.lapPos(s), off + this.hw(s)) * EX : 0;
  }
  /**
   * How far (radians, on screen) a figure standing at `off` leans in on a banked bend, standing
   * square to the surface as drawn; 0 elsewhere.
   * @param {number} s @param {Spot} q @param {number} off @param {number} h @param {Proj} p
   */
  bankLean(s, q, off, h, p) {
    const g = this.geom, k = g?.bank ? bankAmount(g, this.lapPos(s)) : 0;
    if (!g || k < 0.01) return 0;
    const ph = Math.atan(EX * Math.tan((g.bank * Math.PI) / 180) * k), z0 = q.z + h + this.bank(s, off);
    const [x0, y0] = this.side(q.a, off), [x1, y1] = this.side(q.a, off - Math.sin(ph));
    const up = this.proj(x0, y0, z0 + 1), sq = this.proj(x1, y1, z0 + Math.cos(ph));
    if (!up || !sq) return 0;
    return Math.atan2(sq.x - p.x, p.y - sq.y) - Math.atan2(up.x - p.x, p.y - up.y);
  }
  /** An indoor hall: a box around the oval just outside the stands, with its roof above. */
  buildHall() {
    const { X, Y } = this, g = this.geom, stands = this.sc.course.stands ?? [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let p = 0; p < this.lap; p++) { x0 = Math.min(x0, X[p]); x1 = Math.max(x1, X[p]); y0 =
        Math.min(y0, Y[p]); y1 = Math.max(y1, Y[p]); }
    const m = ((g?.lanes ?? 0) * (g?.laneW ?? 0)) / 2 + 3.5 + Math.max(6, ...stands.map((st) => st[2])) + 1.5 + (venueLook(this.sc.course).walk ?? 0);
    const h = Math.max(14, ...stands.map((st) => st[3] + 6)) * EX * 0.75;
    return { x0: x0 - m, x1: x1 + m, y0: y0 - m, y1: y1 + m, h, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, long: x1 - x0 >
        y1 - y0 };
  }
  /** @param {number} s */
  // (a track goes on past the line as wide as it is: opened out as grass is, it lay over the infield and the people on it)
  hw(s) { const tr = this.sc.track; return s > tr.D && this.sc.course?.track ? tr.widthAt(s - tr.lap > 0 && s - tr.lap <= tr.D ? s - tr.lap : tr.D) / 2 : s > tr.D + 2 ? (tr.chute / 2) * (1 + 0.9 * smooth(clamp((s - tr.D - 2) / 8, 0, 1))) : tr.widthAt(clamp(s, 0, tr.D)) / 2; }
  /** where a runner is drawn across the course @param {Drawn} r */
  laneOf(r) {
    const hw = this.hw(r.s), race = this.sc.race;
    return clamp((r.vl ?? r.l) - hw, -hw, hw) + (race.steeple ? runnerShift(race, r.s, false) : 0);
  }

  // ---------------------------------------------------------------- camera
  /** @param {number} dt */
  setCamera(dt) {
    this.yaw -= this.turned || 0; // (the head's turn is on top of the camera's own way)
    const sc = this.sc, f = sc.follow ?? sc.race.player ?? sc.race.leader;
    if (sc.staged) return sc.staged.aim(this); // (the award ceremony: its own camera)
    if (sc.fly != null) return aimFly(this, sc.fly); // (the course looked over: ui/coursePreview.js)
    if (this.wasEyes !== sc.eyes) { this.wasEyes = sc.eyes; this.lastF = null; } // (from one lens to the other at once, not through the runner)
    if (sc.eyes) { aimEyes(this, f, dt); this.turnHead(dt, sc.gaze ?? 0); this.yaw += this.turned; return f; }
    const near = closeIn(sc.track.features, f.s), cs = f.s - BACK * (1 - 0.45 * near), latT = this.laneOf(f), g = this.geom;
    const jump = this.lastF !== f || this.cs == null || Math.abs(cs - this.cs) > 40;
    this.lastF = f; this.cs = cs;
    // smoothing runs in race time, so the camera keeps up at 8x or 32x just as it does at 1x
    /** @param {number} rate */
    const ease = (rate) => 1 - Math.exp(-dt * rate * Math.max(1, sc.timeScale || 1));
    if (jump) this.lat = latT; else this.lat += (latT - this.lat) * ease(3);
    let [cx, cy] = this.side(this.at(cs), this.lat);
    const [lx, ly] = this.side(this.at(f.s + 12), this.lat), [fx, fy] = this.side(this.at(f.s), this.lat), gap = Math.hypot(cx - fx, cy - fy);
    if (gap > 0 && !sc.course.track) { const k = 1 + (standOff(gap) / gap - 1) * (1 - near); if (k > 1) { cx = fx + (cx - fx) * k; cy = fy + (cy - fy) * k; } }
    // (set to high it comes down before a barn's door, and up again past the far one: over the lintel it was in the wall)
    sunInto(this, sc.track.features, cs, () => ((sc.light?.hour ?? 'day') === 'day' ? sunClear(sc) : 0));
    const hi = VIEW.high ? 1 - Math.min(1, 2 * underRoof(sc.track.features, cs, 9)) : 0, up = UP + (HIGH - UP) * hi, camZ = Math.max(this.z(cs), this.z(f.s) - 0.4) + up + this.bank(cs, this.lat) * 0.8;
    const lzFlat = camZ - up + 0.85 - HIGH_DIP * hi, lz = lzFlat + (this.z(f.s + 12) + 0.85 - HIGH_DIP * hi - lzFlat) * PITCH_FOLLOW;
    const toF = Math.atan2(fy - cy, fx - cx), toLook = Math.atan2(ly - cy, lx - cx);
    const yawT = toF + clamp(angDiff(toLook, toF), -0.22, 0.22);
    this.lift = this.gnd && !sc.course.track ? this.liftOf(f, cx, cy, toF, camZ, up - LOW, jump ? 1 : ease(4)) : 0; // (no measured land: as it was)
    const pitchT = Math.atan2(camZ + this.lift - lz, Math.hypot(lx - cx, ly - cy));
    if (jump || isNaN(this.yaw)) { this.aim = yawT; this.pitch = pitchT; } else {
      // eased, and no faster than TURN a second: around a hairpin the course behind the runner swings half about in a
      // second or two, and the land whipping past at that rate reads as the background glitching
      const most = TURN * dt * Math.max(1, sc.timeScale || 1);
      if (most > 0) this.aim += most * Math.tanh(angDiff(yawT, this.aim) * ease(5) / most); // eased into the limit
      this.pitch += (pitchT - this.pitch) * ease(4);
    }
    // never let the runner we follow swing out of shot on a bend (eased into that limit: a hard stop at it turned the camera at a jolt half way
    // around a hairpin). Worked out from where it is aimed, never from the last picture's own: pulled in again every picture, it crept while all
    // stood waiting for the gun, and jerked with every frame that took longer than the last
    const off = angDiff(this.aim, toF), ao = Math.abs(off), room = 0.36 * Math.tanh((Math.min(ao, OFF) - 0.1) / 0.36);
    if (ao > OFF) this.aim = toF + Math.sign(off) * OFF;
    this.yaw = ao > 0.1 ? toF + Math.sign(off) * (0.1 + room) : this.aim;
    // roll with the bank: smoothly into and out of each bend
    const bankAt = (/** @type {number} */ s) => (g ? bankAmount(g, this.lapPos(s)) : 0);
    const rollT = g?.bank ?
        (ROLL_FOLLOW * Math.atan(EX * Math.tan((g.bank * Math.PI) / 180)) * (bankAt(cs) + bankAt(f.s))) / 2 : 0;
    if (jump || isNaN(this.roll)) this.roll = rollT || -0; /* (as dt in frame's F) */ else this.roll += (rollT - this.roll) * ease(2.2);
    this.cam = { x: cx, y: cy, z: camZ + this.lift };
    this.turnHead(dt, sc.gaze ?? 0);
    this.yaw += this.turned;
    return f;
  }
  /** the head on its way to where it is asked to look, its start and its end soft @param {number} dt @param {number} gaze Scene.gaze */
  turnHead(dt, gaze) {
    // a key held turns it bit by bit, from wherever it is on that side, until it is told to stay (3)
    const key = Math.abs(gaze) > 1, side = Math.sign(gaze), been = side && -side * (this.turned || 0) / LOOK;
    if (!key) this.lookT = 0; else if (!this.lookT || side !== Math.sign(this.lookT)) this.lookT = side * clamp(been, 1e-6, 1);
    if (Math.abs(gaze) === 2) this.lookT = side * Math.min(1, Math.abs(this.lookT) + dt / LOOK_ALL);
    const far = key ? Math.abs(this.lookT) : Math.abs(gaze);
    // (a spring that doesn't swing past, worked out exactly: the same however long the frames are)
    const to = -side * far * LOOK, a = (this.turned || 0) - to, v = this.turnV || 0, b = v + LOOK_QUICK * a, e = Math.exp(-LOOK_QUICK * dt), left = (a + b * dt) * e;
    this.turnV = (v - LOOK_QUICK * b * dt) * e;
    if (Math.abs(left) < 1e-4 && Math.abs(this.turnV) < 0.01) { this.turned = to || 0; this.turnV = 0; } else this.turned = to + left;
  }
  /**
   * How far the lens is raised: its height is over the middle of the course, and out at the end of a start line across a
   * slope the land there stood higher (the lens a hand over the grass, the runner far above it). None where it is high enough.
   * @param {Drawn} f @param {number} x @param {number} y the lens @param {number} a the way to the runner @param {number} z
   * its height @param {number} least @param {number} k eased by @returns {number}
   */
  liftOf(f, x, y, a, z, least, k) { // eslint-disable-line max-params -- the camera's numbers
    const L = this.landFn(), c = Math.cos(a) * 3, s = Math.sin(a) * 3, [rx, ry] = this.side(this.at(f.s), this.laneOf(f));
    const g = Math.max(L(x, y), L(x + c, y + s), L(x + c - s / 2, y + s + c / 2), L(x + c + s / 2, y + s - c / 2), L(rx, ry));
    const to = Math.max(0, g + least - z), l = this.lift + (to - this.lift) * k;
    return to || l > 0.002 ? l : 0;
  }
  /** done with: its WebGL context let go of, and what outside it still held it */
  dispose() { this.glv?.dispose(); this._gl0?.dispose(); dropSun(); }
  /** the labels' sizes of type made ready, a piece each (Scene.prewarm) */
  labelSizes() { return labelSizes(); }
  /** the crowd in a track's stands the same way */
  crowdAhead() { return this.sc.course.track ? crowdAhead(this) : []; }
  /** Scene.warmUp: one piece of what the first frame needs a call; true once done */
  warmUp(cap = 24) {
    const sc = this.sc;
    if (!this.ready && lidarPending(sc.course.id)) { waitOff(); return false; } // (its land and trees still loading)
    if (!this.ready) { // build in slices so warm-up completes fast without starving input or rendering
      // (none more this call once it waits on the worker: buildPool.js)
      const g = (this._bs ??= this.buildSteps()), t0 = performance.now();
      while (performance.now() - t0 < Math.min(cap, 16)) {
        const r = g.next();
        if (r.done) { this._bs = undefined; break; }
        // (waiting on the worker: the sky and the tree lines meanwhile, which don't need what it makes)
        if (r.value === WAIT) { if (this.glSoon()) { goOn(); break; } if (this.scn && !this.warmScn(t0, Math.min(cap, 16))) goOn(); break; } // (and on with them till they are made)
      }
      return false;
    }
    if (sc.landOnly) return !this.scn || this.warmScn(performance.now(), cap); // (no more than this yet: nothing on the GPU: aheadView.js)
    if (!this.glWarm) { // the 3D ground's meshes, before the first frame
      if (!this.glv && this.glOn(true)) return false; // (its shaders and the like, a piece of their own)
      const t0 = performance.now(), idle = this._idle ?? t0;
      this.glWarm = this.glOn(true)?.more(Math.min(cap, 20)) ?? true;
      /** since when it has only waited on them */ this._idle = waitedSince(t0) && performance.now() - t0 < 1 ? idle : undefined;
      if (this.glWarm) { if (this.stand && !this.stand.far) bakeFar(this.stand); restWorkers(); }
      // (waiting on the worker: the sky and the tree lines meanwhile. Made first, they kept the worker's longest jobs from being begun)
      // (and then who stands along the way, in the long waits: most are over in a millisecond or two)
      else if (waitedSince(t0) && ((this.scn && !this.warmScn(t0, Math.min(cap, 16))) || (t0 - idle > 8 && !this.glv?.softGL && !this.standSoon(performance.now(), Math.min(cap, 3))))) goOn();
      return false;
    }
    if (this.scn && !this.warmScn(performance.now(), cap)) return false;
    // then its first picture drawn unseen, and waited for while the GPU makes it (preDraw): the first frame waited as
    // long on the GPU, the page frozen; this way the 3, 2, 1 goes on meanwhile. (Not waited for where there's no worker,
    // a film: nothing is waited for there)
    if (this.glPre === undefined) { this.glPre = performance.now(); this.preDraw(); return false; }
    // (and meanwhile all that stands in it made ready, a few milliseconds a call)
    if (this.sc.eyes && !armModel(Math.min(cap, 4))) return false;
    if (!this.rehearsed) { this.rehearsed = this.rehearse(performance.now(), Math.min(cap, 16)); return false; }
    // (and, with no graphics card, where that is the longest wait and nothing was rehearsed, who stands along the way)
    const stood = !this.glv?.softGL || !workerOn() || this.standSoon(performance.now(), Math.min(cap, 4));
    if (!this.glv || !workerOn() || this.glv.preDone() || performance.now() - this.glPre > 2000) return stood;
    if (stood) waitOff();
    return false;
  }
  /** what stands along the way worked out (standers.js), some meters at a time till ms from t0 have gone: true once it is @param {number} t0 @param {number} ms */
  standSoon(t0, ms) {
    if (this.sc.course.track || !this.glv || (!this._sg && standsNow(this))) return true;
    const g = (this._sg ??= this.standing());
    do {
      const r = g.next();
      if (r.done) { this.stand = r.value; this._sg = undefined; return true; }
    } while (performance.now() - t0 < ms);
    return false;
  }
  *standing() { const W = yield* standSteps(this); if (this.sc.course.id === 'mtsac') yield* readyBeyond(this); return W; }
  /** @type {ReturnType<ChaseView['standing']> | undefined} */ _sg;
  /** other runners in the race, or the picture another height: the first picture's things to be made ready again (most of them kept) */
  forRunners() { this.rehearsed = false; this._rh = undefined; }
  /** another race over the same land, from its start (Scene.again): the camera, and what the last race moved
   * @param {boolean} teams its teams others @param {boolean} water more or less water lying on it, or none */
  again(teams, water) {
    this.cs = null; this.lastF = null; this.lat = this.yaw = this.aim = this.pitch = this.roll = this.yawS = this.pitchS = 0; this.lift = 0; this.turned = this.turnV = this.lookT = 0; this.snapped = false;
    this.cam = { x: 0, y: 0, z: 0 }; this.span = null; this.focusP = null; this.glowE = undefined;
    this.seen = new WeakMap(); this._runI = new WeakMap();
    this._laid = undefined; this._gates = undefined; this._kmLate = undefined; this._sg = undefined;
    if (teams) { this.scn?.newTeams(); newTents(this, landOf(this)); }
    this.glv?.again(water, teams);
    if (teams || water) { this.glWarm = undefined; this.glPre = undefined; }
    this.forRunners();
  }
  /** the 3D ground drawn once as the first frame will see it, not shown (GroundGL.preDraw): the camera's state as it was
   * after, so the first frame is just as it would have been */
  preDraw() {
    const gl = this.glv, sc = this.sc;
    if (!gl || gl.lost) return;
    this.asFirst(() => gl.preDraw(sc.ctx, { fogD: 1000, fogK: 0.3, snow: 0, ropeNear: ROPE_NEAR }));
  }
  /** f run with the camera where the first frame will have it, and the camera's state put back after @param {() => void} f */
  asFirst(f) {
    const sc = this.sc, keys = /** @type {const} */ (['lastF', 'cs', 'lat', 'yaw', 'pitch', 'roll', 'cam', 'F', 'cx', 'cyS', 'cy_', 'sy_', 'cp_', 'sp_',
      'yawS', 'pitchS', 'snapped', 'lift', 'turned', 'turnV', 'lookT']);
    const o = /** @type {any} */ (this), was = keys.map((k) => o[k]);
    try {
      this.setCamera(0);
      this.lens(sc.W, sc.H - sc.insetBottom);
      if (this.cs != null) f();
    } catch (e) { console.warn(e); }
    keys.forEach((k, i) => { o[k] = was[i]; });
  }
  /**
   * What stands in the first picture made ready before the gun, as much as fits a few milliseconds from t0: true once
   * all of it is. The rows of tufts worked out, and each thing drawn once into the 3D picture's list and taken off it
   * again, so its sprite is made and on the GPU: nothing moves until the gun, so they are the very ones the first
   * picture asks for. (Made in the first picture, on a phone that was most of half a second of a still page, and for the
   * second after it the field stood there in plain drawings, a sprite or two made a frame.)
   * @param {number} t0
   */
  rehearse(t0, ms = 16) {
    const gl = this.glv, sc = this.sc;
    // (only a race yet to start, in this view: one under way has moved on before it is seen)
    if (!gl || gl.lost || gl.softGL || !sc.pp || sc.view !== 'chase' || sc.race.t !== 0) return true;
    let done = false;
    this.asFirst(() => {
      if (sc.pixel) this.snap(sc.H - sc.insetBottom);
      const g = (this._rh ??= this.rehearseSteps(gl));
      for (;;) { const r = g.next(); done = !!r.done; if (done || r.value === WAIT || performance.now() - t0 >= ms) break; }
    });
    if (done) this._rh = undefined;
    return done || !this._rh;
  }
  /**
   * Switched to with the race under way: its pictures made ready unseen, the nearest first, a few milliseconds a frame while the other
   * view stays up (Scene.turnTo). (Made in its first frame, with the pack in it, that was a tenth of a second of a still page.)
   * @param {number} t0 @param {number} ms @returns {boolean} whether it can be shown: all there is to make is made
   */
  coming(t0, ms) {
    const gl = this.glv, sc = this.sc;
    if (!this.ready || !gl || gl.lost || gl.softGL || !sc.pp) return true;
    let done = false;
    this.asFirst(() => {
      if (sc.pixel) this.snap(sc.H - sc.insetBottom);
      const g = (this._cm ??= this.rehearseSteps(gl, true));
      for (;;) { const r = g.next(); done = !!r.done; if (done || r.value === WAIT || performance.now() - t0 >= ms) break; }
    });
    if (done) this._cm = undefined;
    return done || !this._cm;
  }
  /** the other view chosen again before it was shown, or it is shown: the next time from the start */
  notComing() { this._cm = undefined; }
  /** rehearse a thing a step, the camera set as for the first frame @param {GroundGL} gl @param {boolean} [near] the nearest first
   * @returns {Generator<unknown, void>} */
  *rehearseSteps(gl, near = false) {
    const sc = this.sc, { W, H } = sc, Hv = H - sc.insetBottom, cs = /** @type {number} */ (this.cs), pp = /** @type {import('./pixelPeople.js').PixelPeople} */ (sc.pp);
    const sMax = Math.min(cs + (sc.opts.reach ?? 650), sc.track.D + 70);
    signReady();
    yield;
    this.span = [cs - 25, sMax];
    const S = this.samples(cs, sMax), { clip } = this.crests(S, H), { wxs, fogD, fog } = this.haze();
    this._S = S;
    if (this.scn) this.scn.wxs = wxs;
    const rec = new RecCtx(gl, sc.ctx);
    /** @type {Frame} */
    const F = { ctx: /** @type {any} */ (rec), W, H, Hv, horizon: this.cyS - this.F * Math.tan(this.pitch), fog, wxs, S, clip, cs, sMax,
      edge: (q, off, h = 0) => this.edge(q, off, h), dt: 0 };
    yield;
    // (what stands along the way worked out some meters at a time: at once, most of a tenth of a second on a phone)
    if (!sc.course.track) {
      while (!this.standSoon(performance.now(), 2)) yield;
    }
    if (sc.course.id === 'mtsac') { worldFences(this); yield; yield* readyBeyond(this); }
    const items = [...this.itemsFrom(cs, sMax)];
    yield;
    if (!sc.course.track) this.othersOn(items, S, cs, sMax, fogD);
    if (near) items.sort((p, q) => Math.abs(p.s - cs - BACK) - Math.abs(q.s - cs - BACK));
    for (const it of items) {
      if (it.k === 'finish') continue;
      pp.fresher();
      rec.begin(1);
      sc.treeSink = (o) => { if (o.c) gl.spriteEntry(o.c); };
      try { this.item(it, F); } finally { sc.treeSink = null; rec.ok = false; rec.end(); }
      yield;
    }
    if (this.stand && !this.stand.far) { yield* farSteps(this.stand); restWorkers(); }
  }
  /** the scenery's pictures the first frame needs (the sky a cloud at a time, the tree lines), as many as fit a few
   * milliseconds from t0: true once they're all made. (For a picture this size: the bar below it grows while they are
   * being made, with a team's runners in it, and what was made for the old size the first frame made again, at once.)
   * @param {number} t0 @param {number} [ms] how many */
  warmScn(t0, ms = 16) {
    const sc = this.sc, scn = this.scn, Hv = sc.H - sc.insetBottom, size = `${sc.W}:${Hv}`;
    if (!scn) return true;
    const last = /** @type {string | undefined} */ (this.warmFor);
    if (last !== size) { this.warmFor = size; this.warmed = false; scn.warmG = undefined; if (last) this.forRunners(); }
    if (this.warmed) return true;
    this.lens(sc.W, Hv);
    while (!(this.warmed = scn.warm(Hv)) && performance.now() - t0 < ms);
    if (this.warmed) noteShape(sc.W, Hv);
    return this.warmed;
  }
  /** the drawn pixels a meter is, a meter from the lens, for the picture as it is (lens), rounded up to the next 25 */
  pixels() { const { W, H, dpr } = this.sc; return W && dpr ? Math.ceil((Math.max(W * 0.62, H * 0.95) * dpr) / 25) * 25 : Infinity; }
  /** the lens for a picture W wide with Hv of it in view, aimed by setCamera @param {number} W @param {number} Hv */
  lens(W, Hv) {
    this.F = Math.max(W * 0.62, Hv * 0.95);
    this.cx = W / 2; this.cyS = Hv * 0.44;
    this.cy_ = Math.cos(this.yaw); this.sy_ = Math.sin(this.yaw); this.cp_ = Math.cos(this.pitch);
    this.sp_ = Math.sin(this.pitch);
  }
  /**
   * The pixel style turns the camera in whole art pixels, like a pixel-art game, and the finished
   * picture is put on screen the rest of the way over (Scene.blit): the far land glides at screen
   * pixels instead of standing still and then jumping three. @param {number} Hv
   */
  snap(Hv) {
    const sc = this.sc, q = 1 / (this.F * sc.dpr), D = 1e4;
    this.yawS = this.yaw; this.pitchS = this.pitch; this.snapped = true;
    // the point at the center of the true view...
    const P = [this.cam.x + D * this.cp_ * this.cy_, this.cam.y + D * this.cp_ * this.sy_, this.cam.z - D * this.sp_];
    this.yaw = Math.round(this.yaw / q) * q; this.pitch = Math.round(this.pitch / q) * q;
    this.lens(sc.W, Hv);
    // ...is where the snapped view puts it; the picture moves by the difference, turned with the roll
    const p = this.proj(P[0], P[1], P[2]);
    if (!p) return;
    const dx = this.cx - p.x, dy = this.cyS - p.y, c = Math.cos(this.roll), s = Math.sin(this.roll);
    sc.sub = [(dx * c - dy * s) * sc.devDpr, (dx * s + dy * c) * sc.devDpr];
  }
  /** back to the camera's own yaw and pitch once the frame is drawn (the labels and the next frame's easing use them) */
  unsnap() {
    if (!this.snapped) return;
    this.yaw = this.yawS; this.pitch = this.pitchS; this.snapped = false;
    this.lens(this.sc.W, this.sc.H - this.sc.insetBottom);
  }
  /** @param {number} s @returns {Spot} */
  spot(s) { return { a: this.at(s), z: this.zOn(s) }; }
  /**
   * The drawn height of the course at s: off the stretch in view (span), on the land, eased over 80 m
   * from where it leaves that stretch. The land is the course's heights smoothed, so on Reservoir
   * Hill's switchbacks a far stretch at its own height lay meters above it, a trail in the sky.
   * @param {number} s
   */
  zOn(s) {
    const z = this.z(s), T = this.terrain, r = this.span;
    if (!T || !r || this.gnd) return z; // (on the one ground the course and the land agree already)
    const gap = s < r[0] ? r[0] - s : s - r[1];
    if (gap <= 0) return z;
    const a = this.at(s);
    return z + (terrainZ(T, a.x, a.y) - z) * clamp(gap / 80, 0, 1);
  }
  /**
   * Samples along the course from the camera (cs) to sMax: closer together near the camera. @param {number} cs @param
   * {number} sMax @returns {Sample[]} the same ones every frame, written over: read before the next are asked for
   */
  samples(cs, sMax) {
    /** @type {Sample[]} */ const S = [], pool = /** @type {any[]} */ (this._samples ??= []);
    const tr = this.sc.track, D = tr.D, g = this.geom;
    for (let s = cs + 0.6; s <= sMax;) {
      const z = this.z(s), i = tr.idx(clamp(s, 0, D - 1));
      const go = tr.goingAt(i, GO), mud = go ? go.firm : tr.mudAt(i); // mud lines: firmer beside the churned line
      const q = (pool[S.length] ??= { s: 0.5, a: { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, k: 0.5 }, z: 0.5, hw: 0.5, terr: '', mud: 0.5, rut: 0.5, lo: null, ck: 0.5, g: 0.5, c: null, at: { x: 0.5, y: 0.5, d: 0.5, k: 0.5 } });
      const a = this.atTo(s, q.a);
      q.s = s; q.z = z; q.hw = this.hw(s);
      q.terr = s > D - 1 ? (tr.terr[tr.idx(D - 1)] === 'track' ? 'track' : 'grass') : drawnAs(tr, i);
      q.mud = mud; q.rut = go ? go.rut : mud; q.lo = go?.o ?? null; q.ck = go?.k ?? 0; q.g = tr.grade[i];
      q.c = this.projTo(a.x, a.y, z) ? q.at : null;
      q.at.x = PROJ[0]; q.at.y = PROJ[1]; q.at.d = PROJ[2]; q.at.k = PROJ[3];
      S.push(q);
      const ds = s - cs, k = g?.bank && ds < 110 ? bankAmount(g, this.lapPos(s)) : 0;
      // where a bank rises or falls, closely enough that the surface curves smoothly
      const far = Math.min(ds >= 340 ? 18 : ds >= 160 ? 10 : ds >= 60 ? 6 : ds >= 18 ? 3 : 1.5, k > 0 && k < 1 ? Math.max(2, ds / 20) : Infinity);
      s += this.sc.course.track ? trackStep(this, s, far) : far;
    }
    return S;
  }
  /**
   * Crest clipping: ground beyond a crest is hidden below the line the nearer ground reaches (clip).
   * Each sample's line (low) is the lowest of its center and edges on screen, so a wide course seen
   * off-center on a bend doesn't clip the near ground on the camera's side.
   * @param {Sample[]} S @param {number} H
   */
  crests(S, H) {
    const clip = new Float32Array(S.length), low = new Float32Array(S.length), by = new Int32Array(S.length);
    // (an award ceremony looks across a track, not along it: flat, and no part of it hides another)
    if (this.sc.staged && this.sc.course.track) { by.fill(-1); return { clip: clip.fill(H), low: low.fill(H), by }; }
    let m = H, mi = -1;
    for (let j = 0; j < S.length; j++) {
      const q = S[j];
      clip[j] = m; by[j] = mi;
      let y = H;
      if (q.c) {
        y = q.c.y;
        for (let e = -1; e <= 1; e += 2) {
          const off = e * (q.hw + 2), z = q.z + (this.gnd ? this.xslope(q.a, off) : this.bank(q.s, off));
          this.sideTo(q.a, off);
          y = this.projTo(SIDE[0], SIDE[1], z) ? Math.max(y, PROJ[1]) : H;
        }
      }
      low[j] = y;
      if (q.c && low[j] < m) { m = low[j]; mi = j; }
    }
    return { clip, low, by };
  }
  /**
   * The line an item at s is cut off below: the ground in front of its stretch (a crest), or the
   * near edge of its own stretch, whichever is higher. For a thing off the course d is how far away
   * it stands: a line drawn by ground farther away than that doesn't hide it.
   * @param {{ S: Sample[], clip: Float32Array, low: Float32Array, by?: Int32Array | null }} G the frame's ground
   *   (crests)
   * @param {number} s @param {number} [d]
   */
  cutY({ S, clip, low, by = null }, s, d = Infinity) {
    const lo = sIndex(S, s);
    /** @param {number} k */
    const far = (k) => k >= 0 && (S[k].c?.d ?? 0) > (d + 1) / 0.93;
    if (!by || d === Infinity || !(far(by[lo]) || far(lo))) return Math.min(clip[lo], low[lo] + 2);
    let y = far(lo) ? Infinity : low[lo] + 2;
    for (let k = 0; k < lo; k++) if (S[k].c && !far(k)) y = Math.min(y, low[k]);
    return y;
  }
  /** how far the field beside the course reaches either side of it, as drawn (meters) @param {{ terr: string }} q */
  // (on a venue with its land drawn, past 30 m the land itself is the field: the shoulder lay flat over its slopes)
  vergeW(q) { if (q.terr === 'woods') return this.terrain ? 26 : 34; return this.indoor ? 8 : this.terrain ? 30 : 70; }
  /**
   * the trees from just past the camera to sMax, as items @param {number} cs @param {number} sMax @param {Item[]}
   * [items]
   */
  /** the cell of aTrees a map point is in @param {number} x @param {number} y */
  aKey(x, y) { return Math.floor(x / A_CELL) * 65536 + Math.floor(y / A_CELL); }
  /**
   * Whether a map point is in front of the lens and within the sides of the view (a margin either side),
   * and if so how far ahead: what decides whether the map's trees and buildings are drawn, not the meter
   * of course nearest them (where the course comes back by itself, around the start, that was the other
   * pass, so they showed only on one of them). @param {number} x @param {number} y @param {number} [m]
   */
  ahead(x, y, m = 15) {
    const dx = x - this.cam.x, dy = y - this.cam.y, fwd = dx * this.cy_ + dy * this.sy_;
    if (fwd < 2) return 0;
    const lat = Math.abs(dx * this.sy_ - dy * this.cy_);
    return lat > fwd * (this.sc.W / 2 / this.F) * 1.05 + m ? 0 : fwd;
  }
  /** the trees by the course up to sMax, onto items @param {number} cs @param {number} sMax @param {Item[]} [items] */
  treeItems(cs, sMax, items = []) {
    if (this.aTrees?.size) { // a venue with a map: its trees by where the camera looks
      const S = this._S ?? [];
      if (!S.length) return items;
      // all of them, nothing pops in, but for those drawn in 3D with the ground (listed once, not looked over each frame)
      const gl = !!this.glv;
      let sig = this.aTrees.size; for (const cell of this.aTrees.values()) sig += cell.length * 4099; // (made over several frames)
      if (!this._flatT || this._flatT.gl !== gl || this._flatT.sig !== sig) {
        /** @type {any[]} */ const L = [];
        for (const cell of this.aTrees.values()) for (const t of cell) if (t.h && !(t.L && gl)) L.push(t);
        this._flatT = { gl, sig, L, I: [] };
      }
      const { L, I } = this._flatT;
      for (let i = 0; i < L.length; i++) {
        const t = L[i], f = this.ahead(t.x, t.y, t.h);
        if (!f) continue;
        const it = (I[i] ??= { s: 0.5, d: 0.5, land: true, t, k: 'tree', wx: t.x, wy: t.y }); // (one a tree, frame after frame)
        it.s = this.sAtDepth(S, f); it.d = f; items.push(it);
      }
      return items;
    }
    const pc = this.lapPos(cs), nb = this.buckets.length, pool = this.glv ? this._treeI : null; // (in 3D: glItems gives each its d)
    let np = 0;
    for (let bi = Math.floor(pc / 8), c = 0; c < Math.ceil((sMax - cs) / 8) + 2; c++, bi = (bi + 1) % nb) {
      for (const t of this.buckets[bi]) {
        const ds = t.p - pc, s = cs + (ds < -this.lap / 2 ? ds + this.lap : ds);
        if (!(s >= cs + 1 && s <= sMax)) continue;
        if (!pool) { items.push({ s, t, k: 'tree', wx: t.x, wy: t.y }); continue; }
        const it = pool[np] ??= { s: 0.5, d: 0.5, t, k: 'tree', wx: 0.5, wy: 0.5 };
        np++; it.s = s; it.t = t; it.wx = t.x; it.wy = t.y;
        items.push(it);
      }
    }
    return items;
  }
  /**
   * The strip of the drawn ground under a map point: the index of the strip k, and how far along it.
   * @param {number} x @param {number} y @param {number} k
   */
  inStrip(x, y, k) {
    const q = this._strips?.[k], S = this._S;
    if (!q || !S || x < q[8] || x > q[9] || y < q[10] || y > q[11]) return -1;
    // inside the strip's outline (crossing count, so a strip folded on a tight bend still works)
    let inside = false;
    for (let i = 0, j = 3; i < 4; j = i++) {
      const xi = q[2 * i], yi = q[2 * i + 1], xj = q[2 * j], yj = q[2 * j + 1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (!inside) return -1;
    const a = S[k], b = S[k + 1], dx = b.a.x - a.a.x, dy = b.a.y - a.a.y;
    return clamp(((x - a.a.x) * dx + (y - a.a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  }
  /**
   * The height of the drawn ground under a map point (the strip whose height is nearest `near`,
   * where two stretches of the course overlap), or near when no strip covers it.
   * @param {number} x @param {number} y @param {number} near
   */
  groundZ(x, y, near) {
    if (this.gnd) return this.landZ(x, y); // (on the one ground: the land as drawn, not the course's height beside it)
    const S = this._S ?? [];
    let best = near, bd = Infinity;
    for (let k = 0; k < S.length - 1 && this._strips?.[k]; k++) {
      const f = this.inStrip(x, y, k), z = S[k].z + (S[k + 1].z - S[k].z) * f;
      if (f >= 0 && Math.abs(z - near) < bd) { bd = Math.abs(z - near); best = z; }
    }
    return best;
  }
  /**
   * Things that stand off the course (with a map position wx, wy) are listed by their own stretch.
   * Where the course doubles back they can stand in the field beside a nearer stretch: strips are
   * drawn far to near, so the nearest strip under a thing is the ground drawn there. The thing is
   * moved to that stretch (s), to be sorted and clipped with it, and stands at its height (z).
   * @param {Item[]} items @param {Sample[]} S @param {number} [gap]
   */
  reground(items, S, gap = 20) {
    this._S = S;
    const n = S.length - 1, Q = (this._strips ??= []);
    if (n < 1) return;
    for (let k = 0; k < n; k++) { // each strip's corners on the map, and their bounds
      const a = S[k], b = S[k + 1], va = a.hw + this.vergeW(a), vb = b.hw + this.vergeW(a);
      const P = [...this.side(a.a, -va), ...this.side(b.a, -vb), ...this.side(b.a, vb), ...this.side(a.a, va)];
      const X = [P[0], P[2], P[4], P[6]], Y = [P[1], P[3], P[5], P[7]];
      (Q[k] ??= new Float64Array(12)).set([...P, Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]);
    }
    // the strips by the squares of map (32 m) their bounds take in, each square's in order
    /** @type {Map<number, number[]>} */ const grid = new Map(), C = 32;
    for (let k = 0; k < n; k++) {
      const q = Q[k], i0 = Math.floor(q[8] / C), i1 = Math.floor(q[9] / C), j0 = Math.floor(q[10] / C), j1 = Math.floor(q[11] / C);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) { (grid.get(NaN) ?? grid.set(NaN, []).get(NaN))?.push(k); continue; }
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const key = j * 65536 + i, L = grid.get(key);
        if (L) L.push(k); else grid.set(key, [k]);
      }
    }
    const huge = grid.get(NaN) ?? [];
    for (const it of items) {
      if (it.wx == null || it.wy == null) continue;
      const cell = grid.get(Math.floor(it.wy / C) * 65536 + Math.floor(it.wx / C)) ?? [];
      const ks = huge.length ? [...cell, ...huge].sort((a, b) => a - b) : cell;
      for (const k of ks) {
        if (S[k + 1].s >= it.s - gap) break;
        const f = this.inStrip(it.wx, it.wy, k);
        if (f < 0) continue;
        it.s = S[k].s + (S[k + 1].s - S[k].s) * f;
        // on a venue with its land drawn a thing stands on the land: set on the strip's height, a tree in the field
        // between two stretches jumped up or down as one or the other came nearer
        // (on the one ground everything stands on its own spot already)
        if (!this.terrain && !this.gnd) it.z = S[k].z + (S[k + 1].z - S[k].z) * f;
        break;
      }
      const z = it.z ?? ('t' in it ? it.t.z : this.gnd ? groundZ(this.gnd, it.wx, it.wy) : this.z(it.s));
      it.d = this.cs3(it.wx, it.wy, z)[2]; // how far away, for cutY
    }
  }

  /** world → camera space [right, up, depth] @param {number} x @param {number} y @param {number} z @returns {Vec3} */
  cs3(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z, fwd = dx * this.cy_ + dy * this.sy_;
    return [dx * this.sy_ - dy * this.cy_, fwd * this.sp_ + dz * this.cp_, fwd * this.cp_ - dz * this.sp_];
  }
  /** cs3()'s depth alone, with no array made @param {number} x @param {number} y @param {number} z */
  csz(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    return (dx * this.cy_ + dy * this.sy_) * this.cp_ - dz * this.sp_;
  }
  /** @param {Vec3} c @returns {[number, number]} */
  scr(c) { return [this.cx + (c[0] * this.F) / c[2], this.cyS - (c[1] * this.F) / c[2]]; }
  /** proj(), its answer put in PROJ (x, y, d, k) instead of a new object: read it before anything else is asked. False
   * where proj() gives null @param {number} x @param {number} y @param {number} z */
  projTo(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z, fwd = dx * this.cy_ + dy * this.sy_, d = fwd * this.cp_ - dz * this.sp_;
    if (d < NEAR) return false;
    PROJ[0] = this.cx + ((dx * this.sy_ - dy * this.cy_) * this.F) / d;
    PROJ[1] = this.cyS - ((fwd * this.sp_ + dz * this.cp_) * this.F) / d;
    PROJ[2] = d; PROJ[3] = this.F / d;
    return true;
  }
  /** @param {number} x @param {number} y @param {number} z @returns {Proj | null} */
  proj(x, y, z) {
    // (cs3(), worked in place)
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z, fwd = dx * this.cy_ + dy * this.sy_, d = fwd * this.cp_ - dz * this.sp_;
    return d < NEAR ? null : { x: this.cx + ((dx * this.sy_ - dy * this.cy_) * this.F) / d,
      y: this.cyS - ((fwd * this.sp_ + dz * this.cp_) * this.F) / d, d, k: this.F / d };
  }
  /**
   * a world point on the course: `off` across q, h above the ground @param {Spot} q @param {number} off @param
   * {number} [h] @returns {Vec3}
   */
  edge(q, off, h = 0) {
    // (made whole: a pair grown by a third number is given room for twenty)
    this.sideTo(q.a, off);
    const x = SIDE[0], y = SIDE[1];
    return [x, y, q.z + h + (this.gnd ? this.xslope(q.a, off) : this.bank(q.s ?? 0, off))];
  }
  /**
   * The field's height at (x, y), `off` from the center of a course at height z, hw wide: the course's own height
   * near it, then from 20 m out bending down (or up) to the land over 50 m. Flat at the course's height all
   * the way out, the field across a hillside stood off it, its far edge a strip in the sky.
   * @param {number} x @param {number} y @param {number} z @param {number} off @param {number} hw
   */
  vz(x, y, z, off, hw) {
    if (this.gnd) return z; // (edge() has it on the one ground already)
    const T = this.terrain, k = T ? clamp((Math.abs(off) - hw - 20) / 50, 0, 1) : 0;
    return k > 0 && T ? z + (terrainZ(T, x, y) - z) * k : z;
  }
  /**
   * The ground's height at (x, y) as it is drawn, for what lies or stands on it there (grass tufts, leaves, puddles):
   * on the one ground (cross country), the land as the 3D picture draws it, whatever the course's height beside it;
   * else the field as vz() lays it. (Off the course's center line its own height is not the ground's: across a
   * hillside, tufts laid at it hung in the air over the downhill side.)
   * @param {number} x @param {number} y @param {number} z the course's height there @param {number} off @param {number} hw
   */
  fieldZ(x, y, z, off, hw) {
    return this.gnd ? this.landZ(x, y) : this.vz(x, y, z, off, hw);
  }
  /** the land's height at a world point as drawn (chaseGL.js landOf) @param {number} x @param {number} y */
  landZ(x, y) { return this.landFn()(x, y); }
  /** The land before the lakes' beds were let down in it (lakes.js); none: it is as it was @type {import('./ground.js').Ground | undefined} */ dry;
  /** how far it was let down at (x, y), at the very edge of the course beside a lake (m): the rope runs on level there @param {number} x @param {number} y */
  dugAt(x, y) { return this.dry && this.gnd ? Math.max(0, meshZ(this.dry, x, y) - meshZ(this.gnd, x, y)) : 0; }
  /** landZ() as a function, kept while the ground and the land are the same @returns {(x: number, y: number) => number} */
  landFn() {
    const L = this._landAt;
    if (L?.G === this.gnd && L.T === this.terrain) return L.f;
    const f = landOf(this);
    this._landAt = { G: this.gnd, T: this.terrain, f };
    return f;
  }
  /** @type {{ G: any, T: any, f: (x: number, y: number) => number } | undefined} */ _landAt;
  /** edge(), on the field as vz() lays it @param {Spot} q @param {number} off @param {number} [h] @returns {Vec3} */
  vedge(q, off, h = 0) {
    const e = this.edge(q, off, h);
    e[2] = this.vz(e[0], e[1], e[2], off, /** @type {{ hw?: number }} */ (q).hw ?? this.hw(q.s ?? 0));
    return e;
  }
  /** the screen point of edge(q, off, h) @param {Spot} q @param {number} off @param {number} [h] */
  pt(q, off, h = 0) {
    this.sideTo(q.a, off);
    const x = SIDE[0], y = SIDE[1];
    return this.proj(x, y, q.z + h + (this.gnd ? this.xslope(q.a, off) : this.bank(q.s ?? 0, off)));
  }
  /** pt(), put in out instead of a new object (null where pt() is) @param {Spot} q @param {number} off @param {number} h @param {Proj} out */
  ptTo(q, off, h, out) {
    this.sideTo(q.a, off);
    const x = SIDE[0], y = SIDE[1];
    if (!this.projTo(x, y, q.z + h + (this.gnd ? this.xslope(q.a, off) : this.bank(q.s ?? 0, off)))) return null;
    out.x = PROJ[0]; out.y = PROJ[1]; out.d = PROJ[2]; out.k = PROJ[3];
    return out;
  }
  /**
   * Append a world polygon to the current path, clipped against the near plane; false if none of it shows.
   * @param {CanvasRenderingContext2D | Path2D} ctx @param {Vec3[]} pts
   */
  path(ctx, pts) {
    const m = this.nearCut(pts), B = CLIP;
    if (!m) return false;
    const rec = /** @type {any} */ (ctx).isRec; // (the 3D picture: each corner at its own distance)
    for (let i = 0; i < m; i += 3) {
      const d = B[i + 2], x = this.cx + (B[i] * this.F) / d, y = this.cyS - (B[i + 1] * this.F) / d;
      if (rec) /** @type {any} */ (ctx).nextD = d;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
    return true;
  }
  /** a world polygon's corners as the lens has them, cut at the near plane, three numbers each in CLIP: how many
   * numbers, or 0 if none of it shows @param {Vec3[]} pts */
  nearCut(pts) {
    // (cs3() and scr() worked in place, in arrays kept from shape to shape: a mesh fence is hundreds of these a frame)
    const cam = this.cam, cy = this.cy_, sy = this.sy_, cp = this.cp_, sp = this.sp_, A = CPS, B = CLIP, n = pts.length;
    for (let i = 0, o = 0; i < n; i++) {
      const p = pts[i], dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z, fwd = dx * cy + dy * sy;
      A[o++] = dx * sy - dy * cy; A[o++] = fwd * sp + dz * cp; A[o++] = fwd * cp - dz * sp;
    }
    let m = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = ((i + 1) % n) * 3, za = A[a + 2], zb = A[b + 2], ain = za >= NEAR;
      if (ain) { B[m++] = A[a]; B[m++] = A[a + 1]; B[m++] = za; }
      if (ain !== zb >= NEAR) {
        const t = (NEAR - za) / (zb - za);
        B[m++] = A[a] + (A[b] - A[a]) * t; B[m++] = A[a + 1] + (A[b + 1] - A[a + 1]) * t; B[m++] = NEAR;
      }
    }
    return m < 9 ? 0 : m;
  }
  /**
   * Fill a world polygon, clipped against the near plane. seam: also outline it in its own color
   * by a pixel, so the ground strips meet without a hairline of what's under them at the join.
   * @param {CanvasRenderingContext2D} ctx @param {Vec3[]} pts @param {string} col @param {boolean} [seam]
   */
  poly(ctx, pts, col, seam = false) {
    if (!seam && /** @type {any} */ (ctx).isRec) { // (into the 3D picture: straight to its triangles)
      const m = this.nearCut(pts);
      if (!m) { ctx.beginPath(); return false; }
      /** @type {any} */ (ctx).world(CLIP, m, this.cx, this.cyS, this.F, col);
      return true;
    }
    ctx.beginPath();
    if (!this.path(ctx, pts)) return false;
    ctx.fillStyle = col; ctx.fill();
    if (seam) { ctx.strokeStyle = col; ctx.lineWidth = 1 / (ctx.getTransform().a || 1); ctx.lineJoin =
        'miter'; ctx.stroke(); }
    return true;
  }
  /**
   * The ground from a to b across the course and w beyond either edge, h up.
   * @param {Sample} a @param {Sample} b @param {number} w @param {number} h @returns {Vec3[]}
   */
  band(a, b, w, h) {
    return [this.edge(a, -(a.hw + w), h), this.edge(b, -(b.hw + w), h), this.edge(b, b.hw + w, h),
        this.edge(a, a.hw + w, h)];
  }
  /**
   * A stroke from p1 to p2 if both show, w meters wide (at least a pixel).
   * @param {CanvasRenderingContext2D} ctx @param {Proj | null} p1 @param {Proj | null} p2 @param {number} [w]
   */
  line(ctx, p1, p2, w = 0) {
    if (!p1 || !p2) return;
    ctx.lineWidth = Math.max(1, w * p1.k);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
  }

  // ---------------------------------------------------------------- frame
  /** the weather now, and how far and how much the air pales things */
  haze() {
    const sc = this.sc, th = sc.theme, wxs = sc.race.weather?.state(), fogD = fogDistance(wxs, sc.course.weather);
    // how far the air pales the land at the far edge of the ground: a little on a clear day (the
    // real hills show beyond it, horizon.js), all but the whole of it in fog
    const thick = wxs ? clamp(Math.max(wxs.fog, wxs.rain / 0.6), 0, 1) : (/** @type {Partial<Record<string, number>>} */ ({ fog: 1, rain: 0.6 }))[sc.course.weather] ?? 0;
    const clear = 1 - hallIn(sc.track.features, this.cs ?? 0, 13), fogK = (0.26 + 0.56 * thick) * clear; // (no air to pale what is in a hall)
    /** @type {Fog} */
    const fog = (col, d) => mix(col, th.sky[1], clamp(d / fogD, 0, 1) * fogK);
    fog.D = fogD; fog.K = fogK; // (for what is paled as numbers: kept.js)
    if (this.glv?.kept) this.glv.kept.sky = hexInt(th.sky[1]);
    return { wxs, fogD, fogK, fog };
  }
  /** @param {CanvasRenderingContext2D} ctx @param {number} dt */
  frame(ctx, dt) {
    const sc = this.sc;
    // (switched to before the course's land and trees have arrived: wait for them, rather than build without them for good)
    if (!this.ready && lidarPending(sc.course.id)) {
      ctx.fillStyle = sc.theme.back ?? '#55684f'; ctx.fillRect(0, 0, sc.W, sc.H);
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '600 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Loading the course…', sc.W / 2, (sc.H - sc.insetBottom) / 2); ctx.textAlign = 'left';
      return;
    }
    if (!this.ready) this.build();
    if (this.glv?.lost) this.glv = null; // (its WebGL context lost: the ground, trees and runners drawn without it)
    const { W, H, track: tr } = sc, Hv = H - sc.insetBottom, f = this.setCamera(dt), cs = this.cs;
    if (cs == null) return;
    this.lens(W, Hv);
    if (dt > 0) this.lookOn.look(this); // (who comes into view soon: their pictures asked for)
    if (sc.pixel) this.snap(Hv);
    const horizon = this.cyS - this.F * Math.tan(this.pitch), rolled = Math.abs(this.roll) > 1e-4;
    const at = this.spot(f.s); at.s = f.s; // (s: up on a bank, as they are drawn)
    sc.steady.hold(sc.pixel ? this.pt(at, this.laneOf(f)) : null, sc.dpr, this);
    // a roll of the camera turns the whole picture about the center of view
    if (rolled) { ctx.save(); ctx.translate(this.cx, this.cyS); ctx.rotate(this.roll); ctx.translate(-this.cx,
        -this.cyS); }
    const { wxs, fogD, fogK, fog } = this.haze();
    if (this.scn) this.scn.wxs = wxs;
    // the ground goes on until the haze has it all, so it never ends in plain view (a small view of
    // a split screen: less far)
    const gl = this.glOn();
    const sMax = Math.min(cs + (sc.opts.reach ?? (gl ? 650 : 1500)), tr.D + 70);
    this.span = [cs - 25, sMax];
    const S = this.samples(cs, sMax), { clip, low, by } = this.crests(S, H);
    this._S = S; // for sAtDepth, as things are listed
    /** @type {Frame} */
    const F = { ctx, W, H, Hv, horizon, fog, wxs, S, clip, cs, sMax, edge: (q, off, h = 0) => this.edge(q, off, h),
        dt: dt || -0 }; // (never a whole number: from 0 before the gun to a fraction after it, all that reads F lost its fast code)
    if (gl) { // the ground in 3D: the land and the whole course at once, each pixel the nearest
      backdrop(this, F, fogD);
      // (the grass near the lens by the graphics card, with the ground, or on the canvas where it can't: __canvasTufts: there always, to compare)
      const scn = COPY_TEST ? null : this.scn, card = !!scn && gl.grass.ok && !(/** @type {any} */ (globalThis).__canvasTufts);
      this.lies = wxs?.snow ?? 0; // (how much snow lies, for the rope: snow.js)
      gl.draw(ctx, { fogD, fogK, snow: this.lies, ropeNear: ROPE_NEAR, tufts: card });
      if (scn && !(card && gl.grass.ok)) scn.tufts(ctx, (s) => clip[sIndex(S, s)]);
    } else this.ground(F, fogD);
    const G = { S, clip, low, by };
    // the rest of the course where it comes back near: the far side of a loop, an out-and-back
    if (!sc.course.track && !gl) this.elsewhere(F, G, fogD);
    const items = this.itemsFrom(cs, sMax);
    if (!gl) this.reground(items, S);
    else {
      for (const it of items) {
        if (it.wx == null || it.wy == null) continue;
        const z = it.z ?? ('t' in it ? it.t.z : this.gnd ? groundZ(this.gnd, it.wx, it.wy) : this.z(it.s));
        it.d = this.csz(it.wx, it.wy, z);
      }
    }
    if (!sc.course.track) this.othersOn(items, S, cs, sMax, fogD);
    if (gl) {
      if (VIEW.see) this.focusOn(f);
      this.glItems(F, items, Math.min(sc.opts.reach ?? 1500, 3000));
      if (rolled) this.unroll(ctx);
      this.s0 = cs; this.s1 = sMax; return;
    }
    // far to near; things at the same place along the course (all the land past the far end of the stretch in view
    // sorts there) far to near by their own depth, else a near hillside could be painted over by the land behind it
    items.sort((a, b) => (b.at ?? b.s) - (a.at ?? a.s) || (b.d ?? 0) - (a.d ?? 0));
    // where the runner we follow sits on screen: anyone between them and the lens who covers them fades out
    this.focusOn(f);
    if (this.scn) { // the trees' shadows lie on the ground, under everything that stands on it
      const sh = [];
      for (const it of items) if (it.k === 'tree') {
        const z = it.z ?? it.t.z, d = Math.hypot(it.t.x - this.cam.x, it.t.y - this.cam.y);
        if (d < 300) sh.push({ t: it.t, z, d, cy: this.cutY(G, it.s, it.d) });
      }
      this.scn.shadows(ctx, sh);
    }
    let mst = misty(sc);
    const lay = () => { mst = false; mistOn(sc, ctx, this.mistRow(horizon, Hv)); };
    for (const it of items) {
      if (mst && it.s - cs < MIST_D) lay();
      if (it.land && it.d != null) this.landClipped(F, it, it.d);
      else this.clipped(F, it, this.cutY(G, it.clipS ?? it.s, it.d));
    }
    if (mst) lay();
    ctx.globalAlpha = 1;
    if (rolled) this.unroll(ctx);
    if (sc.eyes) ownArms(this, ctx, f, Hv, dt);
    this.s0 = cs; this.s1 = sMax;
  }
  /** the 3D ground, made the first time it's wanted (null where WebGL 2 isn't to be had); lazy: its meshes are made
   * later, a piece at a time (warmUp), else any still to make are made now @param {boolean} [lazy] */
  /** the 3D view begun while the ground is still being worked out: its programs (chaseGL.js soon) @returns {boolean} whether there is more to do now */
  glSoon() {
    if (this._gl0 === undefined) {
      this._gl0 = null;
      if (this.sc.landOnly || this.glv !== undefined || this.sc.course.track || this.indoor || !glWanted()) return false;
      try { this._gl0 = new GroundGL(this, true); } catch { /* (glOn says so) */ }
      return true;
    }
    return !!this._gl0 && !this._gl0.lost && this._gl0.soon();
  }
  glOn(lazy = false) {
    if (this.glv === undefined) {
      this.glv = null;
      if (this.gnd && !this.sc.course.track && !this.indoor && typeof document !== 'undefined' && glWanted()) {
        try { this.glv = this._gl0 ?? new GroundGL(this, lazy); this._gl0 = null; } catch (e) { console.warn('3D ground unavailable', e); }
      }
    }
    if (!lazy) this.glv?.finish();
    if (this.glv?.lost) this.glv = null;
    return this.glv;
  }
  /** how far off each of them is, in a list kept from frame to frame. (On its own: within glItems, long as it is, the lens's sums were
   * asked for as calls, and each number given to a call is an object.) @param {Item[]} items */
  glPlace(items) {
    // (how far off each is, side by side with the list: read off the items themselves, a dozen shapes of them, a number
    // is an object made each time)
    const n = items.length;
    if (FAR_AT.length < n) FAR_AT = new Float64Array(n * 2);
    const DD = FAR_AT;
    for (let i = 0; i < n; i++) {
      const it = items[i], on = it.on;
      // (where it stands, not the middle of the course at its meter: beside a wide start or in a bend that was up to 17 m
      // farther off, and the ground in front of there hid people to the neck)
      if (on) { DD[i] = this.csz(on[0], on[1], on[2]); continue; }
      if (it.k === 'fan') { const at = standing(this, it.s, it.side * (this.hw(it.s) + it.off)); DD[i] = this.csz(at[0], at[1], at[2]); continue; }
      if (it.d != null && !it.kept && it.k !== 'runner') { DD[i] = it.d; continue; }
      if (it.kept) { const A = placed(this, it); DD[i] = this.csz(A[0], A[1], A[2]); continue; } // (it stands where it stood)
      const r = it.k === 'runner' ? it.r : null, s = r ? r.s : it.s, a = this.atNow(s);
      let x = a.x, y = a.y;
      if (r) { this.sideTo(a, this.laneOf(r)); x = SIDE[0]; y = SIDE[1]; }
      DD[i] = this.csz(x, y, this.z(s));
    }
    return DD;
  }
  /** how far down the picture mist lies: where the land ahead is, some way off (at the horizon it hung in the treetops over a
   * valley). @param {number} hz the horizon's row @param {number} Hv */
  mistRow(hz, Hv) {
    const land = this.landFn(), { x, y } = this.cam, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    let sum = 0, n = 0;
    for (const d of MIST_AT) { const p = this.proj(x + d * c, y + d * s, land(x + d * c, y + d * s)); if (p) { sum += p.y; n++; } }
    return n ? clamp(sum / n - 0.02 * Hv, hz - 0.12 * Hv, hz + 0.2 * Hv) : hz;
  }
  /**
   * With the ground in 3D: everything that stands on it, far to near by its own distance from the lens, each hidden
   * where the ground in front of it rises over it. @param {Frame} F @param {Item[]} items @param {number} reach
   */
  glItems(F, items, reach) {
    const { ctx, W, Hv } = F;
    /** @type {ReturnType<typeof occluder> | null} */ let occ0 = null; // (worked out only if something needs it: a march over the land)
    // (marched only as far out as the first thing asking: things come far to near, so none later needs it further)
    let occR = 0;
    const occ = { clipFor: (/** @type {number} */ d) => {
      if (!occ0 || (d * 1.05 + 5 > occR && occR < reach)) {
        // (out to the farthest thing there is at once: it was marched again, further, each time a farther thing asked,
        // up to three times a frame, and the march's steps grow with distance, so the far part costs little)
        occR = Math.min(reach, Math.max(occR, d, far) * 1.3 + 10);
        occ0 = occluder(this, W, Hv, this.landFn(), occR, landHi(this));
      }
      return occ0.clipFor(d);
    } };
    const n = items.length, DD = this.glPlace(items);
    // runners side by side keep last frame's order until one is clearly the nearer: at all but the same depth they
    // swapped which was in front every few frames as they swayed across the course
    // (sorted as plain numbers of one shape, kept from frame to frame: the items are of a dozen shapes, and reading
    // their distances some thousands of times a frame was most of the sort)
    const O = ORDER;
    while (O.length < items.length) O.push({ d: 0, run: false, ord: -1, it: null });
    const Q = SORTED; Q.length = items.length;
    for (let i = 0; i < Q.length; i++) Q[i] = O[i];
    for (let i = 0; i < Q.length; i++) {
      const it = items[i], q = Q[i], run = it.k === 'runner';
      q.d = DD[i]; q.run = run; q.ord = run ? /** @type {any} */ (it.r)._ord ?? -1 : -1; q.it = it;
    }
    Q.sort((a, b) => {
      const dd = b.d - a.d;
      if (a.run && b.run && Math.abs(dd) < 0.35 && a.ord >= 0 && b.ord >= 0 && a.ord !== b.ord) return a.ord - b.ord;
      return dd > 0 ? 1 : dd < 0 ? -1 : 0; // (which way is all a sort asks: a fraction given back was an object each time)
    });
    for (let k = 0; k < Q.length; k++) {
      const q = Q[k], it = /** @type {Item} */ (q.it);
      items[k] = it; q.it = null; DD[k] = q.d;
      if (it.k === 'runner') /** @type {any} */ (it.r)._ord = k;
    }
    const far = n ? DD[0] : 0;
    if (this.scn && !COPY_TEST) { // the trees' shadows lie on the ground, under everything that stands on it
      if ((this.scn.wxs?.fog ?? 0) <= 0.5) for (let i = 0; i < n; i++) {
        const it = items[i];
        if (it.k !== 'tree' || !(DD[i] < 120)) continue;
        const { path } = occ.clipFor(DD[i]);
        if (path) { ctx.save(); ctx.clip(path); }
        this.scn.shadows(ctx, [{ t: it.t, z: it.z ?? it.t.z, d: DD[i], cy: F.H }]);
        if (path) ctx.restore();
      }
    }
    // the trees go into the 3D picture, at their own distance, hidden pixel by pixel by any ground in front; the rest is
    // drawn on the canvas, between batches of trees, far to near
    const gl = /** @type {GroundGL} */ (this.glv), sc = this.sc, dpr = ctx.getTransform().a || 1;
    /** @type {RecCtx} */ const rec = /** @type {any} */ (this)._rec?.g === gl ? /** @type {any} */ (this)._rec : (/** @type {any} */ (this)._rec = new RecCtx(gl, ctx)), F3 = { ...F, ctx: /** @type {any} */ (rec) };
    rec.real = ctx;
    { const t = ctx.getTransform(); rec.base = [t.a, t.b, t.c, t.d, t.e, t.f]; } // (the same for every item: read once)
    // the runner followed: a tree between the lens and them, in the middle of the picture, isn't drawn (it stood
    // in front of the camera for seconds at a time in the woods, the picture all trunk and leaves)
    const f = this.lastF, fp = f ? this.side(this.at(f.s), this.laneOf(f)) : null;
    const dF = fp ? this.cs3(fp[0], fp[1], this.z(/** @type {Runner} */ (f).s))[2] : -1;
    // the tree being drawn: how far off, how much of it shows, and that for its size (null: not worked out yet)
    let d = 0, fade = 1, /** @type {number | null} */ big = null;
    /** @type {NonNullable<Scene['treeSink']>} */
    const sink = (o, alpha) => {
      // (only once it is far bigger than the picture: at under half its width it went in plain sight)
      if (o.c && big === null) big = clamp((W * 2.5 - o.w) / W, 0, 1);
      const a = alpha * fade * (big ?? 1);
      if (a < 0.03) return;
      if (o.c) { CROWN[0] = o.x; CROWN[1] = o.y; CROWN[2] = o.w; CROWN[3] = o.h; gl.quad(o.c, CROWN, d - 0.6, a, dpr); }
      if (o.rects.length) gl.rects(o.rects, d - 0.6, a, dpr);
    };
    const thin = misty(sc) ? 1 - hallNear(sc.track.features, this.cs ?? 0) : 0; // (none on a hall's walls)
    let mst = thin > 0;
    const lay = () => { mst = false; gl.veil(() => mist(sc, this.mistRow(F.horizon, Hv), (y, h, k) => gl.quad(null, [0, y, W, h], MIST_D, k * thin, dpr, MIST_COL))); };
    for (let i = 0; i < n; i++) {
      const it = items[i];
      if (mst && DD[i] < MIST_D) lay();
      if (it.k === 'tree') {
        d = DD[i];
        // (faded out over a few meters and toward the middle, not cut: one switched off and on as it crossed a line)
        fade = 1;
        if (d < dF + 10) {
          // in the way: its base near the middle of the picture, or its crown within a few meters of the lens's line
          // (near the lens the base runs off to the side of the picture while the crown still fills it)
          const c = this.cs3(it.t.x, it.t.y, it.z ?? it.t.z), cw = it.t.h * 0.35 + 2.5;
          const onScr = c[2] > NEAR ? clamp((W * 0.4 - Math.abs((c[0] * this.F) / c[2])) / (W * 0.14), 0, 1) : 0;
          const mid = Math.max(onScr, clamp((cw - Math.abs(c[0])) / 2, 0, 1));
          fade = 1 - mid * clamp((dF + 10 - d) / 4, 0, 1);
          if (fade < 0.04) continue;
        }
        // and one growing to fill the picture as the lens comes up on it fades out before it does, wherever it stands:
        // close up its crown, a picture facing the lens, covered the view half see-through
        big = null; sc.treeSink = sink;
        this.item(it, F);
        sc.treeSink = null;
        continue;
      }
      // the rest goes in too where all it draws can (sprites, rectangles, shapes), hidden by the ground the same way
      const K = /** @type {any} */ (it);
      if (K.faces && gl.kept) { // (what stands still, its faces worked out once: kept.js)
        if (K.faces === true) K.faces = keep(this, (w, c, fg) => K.draw(c, fg, it, w));
        if (K.faces && drawKept(gl, this, K.faces, F.fog, rec.base)) continue;
      }
      if ((it.k === 'stake' || it.k === 'rope') && gl.kept && edgeQuick(gl, this, it, DD[i] - 0.6, F.fog, rec.base)) continue;
      if (it.k !== 'finish' || !this.sc.course.track) {
        rec.begin(DD[i] - 0.6); rec.flat = /** @type {any} */ (it).flat === true;
        this.item(it, F3);
        if (rec.end()) continue;
      }
      // what can't is drawn on the canvas, after the 3D picture so far goes over it, if it would be drawn over any of
      // that: each is a copy of part of the 3D picture onto the canvas
      if (gl.covers(this.boxOf(it), dpr)) gl.flush(ctx);
      const { path, min } = occ.clipFor(DD[i]);
      if (!path || it.noClip === true || this.lowest(it) < min) { this.item(it, F); continue; }
      ctx.save(); ctx.clip(path); this.item(it, F); ctx.restore();
    }
    if (mst) lay();
    if (this.panes === undefined) { const L = this.structs.flatMap((s) => s.panes ?? []); this.panes = L.length ? L : null; }
    if (this.panes) drawPanes(this, rec, this.panes, F.fog);
    if (sc.eyes && f) ownArms(this, rec, f, Hv, F.dt);
    gl.flush(ctx, true, sc.oneGo());
    ctx.globalAlpha = 1;
  }
  /**
   * About where on the picture a runner, a fan, a stake, a length of rope or a distance board is drawn (css pixels, with
   * room to spare), or null: anything else, or too near to say. @param {Item} it @returns {number[] | null}
   */
  boxOf(it) {
    const k = it.k;
    if (k === 'runner' || k === 'fan') {
      const a = this.at(it.s), off = k === 'runner' ? this.laneOf(it.r) : it.side * (this.hw(it.s) + it.off);
      const [x, y] = this.side(a, off), p = this.proj(x, y, this.z(it.s) + this.bank(it.s, off));
      if (!p || p.d < 2) return null;
      const w = k === 'fan' ? 1.4 : 1.1, up = k === 'fan' ? 2.8 : 2.5;
      return [p.x - w * p.k - 3, p.y - up * p.k - 3, p.x + w * p.k + 3, p.y + 0.5 * p.k + 3];
    }
    if (k === 'stake') {
      const A = placed(this, it), p = this.proj(A[3], A[4], A[5]);
      return !p || p.d < 2 ? null : [p.x - 0.3 * p.k - 3, p.y - 1.4 * p.k - 3, p.x + 0.3 * p.k + 3, p.y + 0.5 * p.k + 3];
    }
    // (a distance board: what it draws, worked out as it draws it; not with the picture turned, as the rest isn't)
    if (k === 'km') return Math.abs(this.roll) > 1e-4 ? null : kmBox(this, it.s);
    if (k === 'rope') {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const q of [0, 4]) for (const h of [0.1, -0.9]) {
        const o = it.o + q * it.st, p = this.proj(it.P[o], it.P[o + 1], it.P[o + 2] + h);
        if (!p || p.d < 2) return null;
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      }
      return [x0 - 4, y0 - 4, x1 + 4, y1 + 4];
    }
    return null;
  }
  /**
   * The ground: a hall or the sky and land, the strips, then the detail near the camera. @param {Frame} F @param
   * {number} fogD
   */
  ground(F, fogD) {
    const { ctx, W, H, horizon } = F;
    if (this.indoor) {
      const gnd = ctx.createLinearGradient(0, horizon, 0, H);
      gnd.addColorStop(0, '#30333a'); gnd.addColorStop(1, shade(this.sc.theme.rough, -0.08));
      ctx.fillStyle = gnd; ctx.fillRect(-W * 0.3, Math.max(-H * 0.3, horizon), W * 1.6, H * 1.6);
      if (this.hall) drawHall(this, ctx, W, horizon, this.hall);
    } else backdrop(this, F, fogD);
    if (this.terrain) drawTerrain(this, ctx, this.terrain, F.fog); // the venue's land, under the course
    this.strips(F);
    // grass blades and clods fixed to the ground near the camera
    if (this.scn) this.scn.tufts(ctx, (s) => F.clip[sIndex(F.S, s)]);
    else chaseTrackGrain(this, ctx, F.cs); // the rubber grain close to the camera
  }
  /**
   * Where the ground and what stands on it are cut off for the nearer ground at y. On a track, all of it drawn on the canvas, at
   * the foot of that row of art pixels: a cut inside one is soft on a page and hard on a worker (softClip.js), which drew the far
   * straight's line half as high, with bits missing. @param {CanvasRenderingContext2D} ctx @param {number} y
   */
  cutAt(ctx, y) {
    if (!this.sc.course.track) return y;
    const k = ctx.getTransform().d;
    return Math.ceil(y * k - 0.02) / k;
  }
  /**
   * An item, clipped at the line cy; no clip where nothing it draws reaches the line (most things:
   * a clip costs as much as a tree).
   * @param {Frame} F @param {Item} it @param {number} cy
   */
  clipped(F, it, cy) {
    const { ctx, W, H } = F, free = (cy = this.cutAt(F.ctx, cy)) >= H || it.noClip === true || this.lowest(it) < cy;
    if (!free) { ctx.save(); ctx.beginPath(); ctx.rect(-W, -H, 3 * W, cy + H); ctx.clip(); }
    this.item(it, F);
    if (!free) ctx.restore();
  }
  /**
   * A piece of the land, d from the lens, hidden only where the course's own ground nearer than it lies on the picture:
   * cut at one level across the whole view (the course's crest), a hillside off to the side of the course lost its
   * foot, or the whole of it, and came and went as the course rose and fell ahead. @param {Frame} F @param {Item} it
   * @param {number} d
   */
  landClipped(F, it, d) {
    const { ctx } = F, path = this.landClip(F, d);
    if (path) { ctx.save(); ctx.clip(path); }
    this.item(it, F);
    if (path) ctx.restore();
  }
  /**
   * The picture above the course's ground nearer than d (its shoulders too), column by column, kept for the frame in
   * bands of depth. @param {Frame} F @param {number} d @returns {Path2D | null}
   */
  landClip(F, d) {
    const { W, H, S } = F, band = Math.floor(Math.log(Math.max(1, d)) * 14);
    const cache = /** @type {Map<number, Path2D | null>} */ (F.landClips ??= new Map());
    if (cache.has(band)) return cache.get(band) ?? null;
    const dB = Math.exp(band / 14), STEP = 4, n = Math.ceil(W / STEP) + 1, top = new Float32Array(n).fill(Infinity);
    /** @type {(Proj | null)[][]} */ const E = F.landEdges ??= S.map((q) => {
      // the course itself and a step past its edges: not its shoulders, which lie flat at the course's height, and a
      // hillside rising beside the course stands over them (cut by them it showed as flat bands of grass)
      const w = q.hw + 1.5;
      return [-w, w].map((off) => { const [x, y, z] = this.edge(q, off); return this.proj(x, y, z); });
    });
    let any = false;
    for (let k = 0; k + 1 < S.length; k++) {
      const a = S[k].c, b = S[k + 1].c;
      if (!a || !b) continue;
      if (Math.max(a.d, b.d) >= dB) break; // (the course goes on further: past here it is no nearer than the land)
      const [l0, r0] = E[k], [l1, r1] = E[k + 1];
      if (!l0 || !r0 || !l1 || !r1) continue;
      const quad = [l0, r0, r1, l1];
      for (let e = 0; e < 4; e++) { // the quad's top at each column: the highest of its edges there
        const p = quad[e], q = quad[(e + 1) & 3], x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x);
        const c0 = Math.max(0, Math.ceil(x0 / STEP)), c1 = Math.min(n - 1, Math.floor(x1 / STEP));
        for (let c = c0; c <= c1; c++) {
          const t = x1 > x0 ? (c * STEP - p.x) / (q.x - p.x) : 0, y = p.y + (q.y - p.y) * t;
          if (y < top[c]) { top[c] = y; any = true; }
        }
      }
    }
    let path = null;
    if (any) {
      path = new Path2D();
      path.moveTo(-W, -H); path.lineTo(2 * W, -H);
      const at = (/** @type {number} */ c) => Math.min(top[c], 2 * H);
      path.lineTo(2 * W, at(n - 1));
      for (let c = n - 1; c >= 0; c--) path.lineTo(c * STEP, at(c));
      path.lineTo(-W, at(0)); path.closePath();
    }
    cache.set(band, path);
    return path;
  }
  /** the name labels are drawn upright, over the rolled picture @param {CanvasRenderingContext2D} ctx */
  unroll(ctx) {
    ctx.restore();
    const c = Math.cos(this.roll), s = Math.sin(this.roll), race = this.sc.race;
    for (const r of [...race.runners, ...figuresOf(race)]) {
      if (r._sx == null || r._sy == null) continue;
      const x = r._sx - this.cx, y = r._sy - this.cyS;
      r._sx = this.cx + x * c - y * s; r._sy = this.cyS + x * s + y * c;
    }
  }

  /** The ground, far to near: first the shoulders, then the course itself, clipped at crests. @param {Frame} F */
  strips(F) {
    const { ctx, W, H, S, clip } = F, trk = !!this.sc.course.track;
    this.scn?.beginLayer(W, F.Hv, this.sc.dpr || 1);
    // (a track's grass goes down first: each piece's edge lay as a green streak across the apron behind it)
    // (and what is around a track is drawn once around: the strips go on to the end of the race, lap over lap in the same place)
    const once = trk ? S.findIndex((q) => q.s >= S[0].s + this.lap) : -1, far = once < 0 ? S.length - 2 : once - 1;
    if (trk) for (let j = far; j >= 0; j--) this.poly(ctx, this.band(S[j], S[j + 1], this.vergeW(S[j]), 0), F.fog(this.sc.theme.grass, depthOf(S[j], S[j + 1])), true);
    if (trk) chaseStands(this, ctx, S.slice(0, far + 2), S.map((a, j) => depthOf(a, S[j + 1] ?? a)), F.edge);
    for (let j = far; j >= 0; j--) {
      if (trk) {
        const a = S[j], b = S[j + 1], d = depthOf(a, b);
        chaseTrackside(this, ctx, a, b, d, F.edge, F.fog); // the apron, the stands or a fence, the ad boards
      } else this.verge(F, S[j], S[j + 1]);
    }
    this.scn?.flushFar(ctx, 'field');
    const down = trk && this.layGround(F); this.laid = down && !this.indoor; this.floor = down && this.indoor;
    // mown stripes and the field-event areas; indoors the arena floor
    if (trk) chaseInfield(this, ctx, F.fog, F.horizon);
    for (let j = S.length - 2; j >= 0; j--) {
      const a = S[j], b = S[j + 1];
      if (!a.c && !b.c && a.s > F.cs + 2) continue;
      const cy = this.cutAt(ctx, clip[j]);
      if (cy < H) { ctx.save(); ctx.beginPath(); ctx.rect(-W, -H, 3 * W, cy + H); ctx.clip(); }
      if (trk) this.trackStrip(F, a, b); else this.courseStrip(F, a, b);
      if (cy < H) ctx.restore();
    }
    if (trk) { standsBelow(this, F); puddles(this, F); }
    this.scn?.flushFar(ctx, 'course');
    this.scn?.endLayer(ctx);
  }
  /**
   * How much a slope darkens or lightens the ground. In the pixel style in a few steps: every strip
   * a shade apart was snapped to the palette on its own, a patchwork of light and dark slabs.
   * @param {number} g
   */
  gradeShade(g) {
    const k = clamp(g * 1.6, -0.12, 0.12);
    return this.sc.pp ? Math.round(k / 0.06) * 0.06 : k;
  }
  /** One strip of the field beside a cross country course. @param {Frame} F @param {Sample} a @param {Sample} b */
  verge(F, a, b) {
    const th = this.sc.theme, tr = this.sc.track, d = depthOf(a, b), woods = a.terr === 'woods', vw = this.vergeW(a);
    if (xcSpecialVerge(this, F, a, b, { d, vw })) return;
    const bridges = featuresOf(tr, 'bridge'), dA = dropAt(bridges, a.s), dB = dropAt(bridges, b.s);
    const roof = inF(featuresOf(tr, 'roof'), a.s, -6);
    const near = (/** @type {number} */ s) => bridges.some((x) => Math.abs(s - x.at) < 12);
    let col = woods ? mix(th.rough, '#2c3a22', 0.45) : th.rough;
    if (dA || dB) col = near(a.s) && near(b.s) ? '#5a5e60' : shade(mix(th.rough, '#3c4a2c', 0.3), -0.1);
    if (roof) col = mix(th.rough, '#7a9a52', 0.25); // the museum roof is turf, mown short
    col = shade(col, this.gradeShade(a.g));
    // flat out to 20 m, then a band each side bent onto the land (vz)
    const m = Math.min(20, vw), fc = F.fog(col, d);
    this.poly(F.ctx, [this.edge(a, -(a.hw + m), -dA), this.edge(b, -(b.hw + m), -dB), this.edge(b, b.hw + m, -dB),
        this.edge(a, a.hw + m, -dA)], fc, true);
    if (vw > m) for (const sd of [-1, 1]) this.poly(F.ctx, [this.vedge(a, sd * (a.hw + m), -dA), this.vedge(b, sd * (b.hw + m), -dB),
        this.vedge(b, sd * (b.hw + vw), -dB), this.vedge(a, sd * (a.hw + vw), -dA)], fc, true);
    if (!dA && !dB && !roof) this.groundBands(F, a, b, { d, col, vw });
    this.scn?.verge(F.ctx, a, b, { d, col, fog: F.fog, woods, vw, dA, dB, special: !!(dA || dB) || roof,
      cy: F.clip[F.S.indexOf(a)] ?? F.H });
    if (roof) { // its concrete rim, where the roof drops away to the glass front
      const o = a.hw + vw, p = b.hw + vw;
      for (const sg of [-1, 1]) this.poly(F.ctx, [this.edge(a, sg * (o - 0.5), 0), this.edge(b, sg * (p - 0.5), 0),
          this.edge(b, sg * p, 0), this.edge(a, sg * o, 0)], F.fog('#c3bfb5', d));
    }
    if (dA || dB) underBridge(this, F, a, b, { d, vw, bridges });
  }
  /**
   * Where the venue has a map of its ground (Mt. SAC), the shoulder in bands either side, each the
   * color of the ground the map has there: a parking lot, a lawn, the shade under trees, a roof's edge.
   * @param {Frame} F @param {Sample} a @param {Sample} b @param {{ d: number, col: string, vw: number }} o
   */
  groundBands(F, a, b, { d, vw }) {
    const aw = this.scn?.aerial;
    if (!aw) return;
    for (const sd of [-1, 1]) for (const [o0, o1] of VERGE_BANDS) {
      if (o0 >= vw) break;
      const u1 = Math.min(o1, vw), [x, y] = this.side(a.a, sd * (a.hw + (o0 + u1) / 2)), g = aw.kind(x, y);
      const gc = g ? GROUND_COL[g] : null;
      if (!gc || g === 'tree') continue; // under trees the ground is the shoulder's own; the trees stand on it (plantAerial)
      const c = gc;
      this.poly(F.ctx, [this.vedge(a, sd * (a.hw + o0), 0), this.vedge(b, sd * (b.hw + o0), 0), this.vedge(b, sd * (b.hw + u1), 0),
          this.vedge(a, sd * (a.hw + u1), 0)], F.fog(shade(c, this.gradeShade(a.g)), d), true);
    }
  }
  /** A stadium's whole ground at once, on the graphics card (trackGround.js). @param {Frame} F @returns {boolean} false: in strips, as indoors */
  layGround(F) {
    const { sc } = this, g = this.geom;
    if (!g || g.bank && !this.indoor || !groundOn()) return false;
    const { field, half, far } = fieldFromAbove(this), th = sc.theme, { fogD, fogK } = this.haze();
    return drawGround(F.ctx, { I: infieldOf(this), cam: this.cam, rot: [this.cy_, this.sy_, this.cp_, this.sp_], F: this.F, c: [this.cx, this.cyS], lanes: g.lanes, laneW: g.laneW, horizon: F.horizon, bottom: F.H,
      surf: sc.course.surface ?? SURF.track, grass: th.grass, sky: th.sky[1], wetSky: wetSky(sc), wet: trackWet(sc), fogD, fogK, field, half, far, lines: infieldLines(this), inside: this.indoor });
  }
  /** One strip of a track. @param {Frame} F @param {Sample} a @param {Sample} b */
  trackStrip(F, a, b) {
    const ctx = F.ctx, d = depthOf(a, b), D = this.sc.track.D, race = this.sc.race;
    const wet = trackWet(this.sc), col = wet ? wetColor(this.sc.course.surface ?? SURF.track, wet, wetSky(this.sc), d / 70) : this.sc.course.surface ?? '';
    if (!this.laid) this.poly(ctx, this.band(a, b, 0, 0.02), F.fog(shade(col, this.gradeShade(a.g)), d),
        true);
    for (const s0 of [0, D]) if (a.s <= s0 && b.s > s0) this.whiteLine(F, s0, this.hw(s0 - 0.5), '#f4f1e8');
    // the finish line comes around every lap
    const pa = this.lapPos(a.s), sx = a.s + (pa < 1e-6 ? 0 : this.lap - pa);
    if (sx >= a.s && sx < b.s && sx > 1 && sx < D - 1) this.whiteLine(F, sx, this.hw(sx), F.fog('#f4f1e8', d));
    chaseLanes(this, ctx, a, b, d, F.edge, F.fog);
    // lane one's wear, the marks and numbers, the lane lines and the curb
    if (race.steeple) chaseGround(this, ctx, a, b, d, F.edge, F.fog); // the water jump and its path
  }
  /** @param {Frame} F @param {number} s0 @param {number} hw @param {string} col */
  whiteLine(F, s0, hw, col) {
    const q = { a: this.at(s0), z: this.z(s0) }, q2 = { a: this.at(s0 + 0.25), z: this.z(s0) };
    this.poly(F.ctx, [this.edge(q, -hw, 0.05), this.edge(q2, -hw, 0.05), this.edge(q2, hw, 0.05),
        this.edge(q, hw, 0.05)], col);
  }
  /** Snow lying on a strip of course, or water over it. @param {Frame} F @param {Sample} a @param {Sample} b */
  lying(F, a, b) {
    const { ctx, wxs } = F, d = depthOf(a, b), snow = wxs?.snow ?? 0;
    if (snow > 0.03) {
      ctx.globalAlpha = clamp(snow * 0.75, 0, 0.75);
      this.poly(ctx, this.band(a, b, 0, 0.03), F.fog('#f4f6fa', d));
      ctx.globalAlpha = 1;
    }
    if (inF(featuresOf(this.sc.track, 'water'), a.s + 0.01)) this.poly(ctx, this.band(a, b, 0, 0.04),
        F.fog(Math.floor(a.s) % 3 ? '#6c7f86' : '#8ea3a8', d));
  }
  /** One strip of a cross country course. @param {Frame} F @param {Sample} a @param {Sample} b */
  courseStrip(F, a, b) {
    const { ctx } = F, th = this.sc.theme, tr = this.sc.track, D = tr.D, d = depthOf(a, b);
    let col = (a.terr === 'track' ? trackColor(this) : null) ?? SURF[a.terr] ?? th.dirt;
    if (a.terr === 'grass') col = th.dry && this.scn?.aerial ? GROUND_COL.lawn ?? th.grass : mix(th.grass, '#d9cf9a', 0.12); // a watered lawn in a dry venue
    if (a.terr === 'mud') col = mix(th.dirt, '#3e2b1d', 0.5);
    col = shade(this.scn?.courseColor(a, col) ?? col, this.gradeShade(a.g));
    this.poly(ctx, this.band(a, b, 0, 0.02), F.fog(col, d), true);
    this.scn?.course(ctx, a, b, { d, col, fog: F.fog, cy: F.clip[F.S.indexOf(a)] ?? F.H });
    xcSpecialSurface(this, F, a, b, d);
    this.lying(F, a, b);
    for (const s0 of [0, D]) if (a.s <= s0 && b.s > s0) this.whiteLine(F, s0, this.hw(s0 - 0.5), '#f4f1e8');
    const fenced = a.terr === 'track' || (this.sc.course.id === 'mtsac' && mtsacFenced(tr, a.s));
    if (inF(featuresOf(tr, 'bridge'), a.s)) railings(this, F, a, b);
    // far off, the rope along the edges is a hairline; nearer it is drawn with the runners
    else if (!fenced && a.s > F.cs + ROPE_NEAR) {
      ctx.strokeStyle = F.fog(ropeHex(ROPE, this.lies), d);
      for (const side of [-1, 1]) {
        this.sideTo(a.a, side * a.hw);
        if (this.ropes?.inWay(SIDE[0], SIDE[1], a.s)) continue; // (another stretch crosses here)
        const p1 = this.pt(a, side * a.hw, 0.8), p2 = this.pt(b, side * b.hw, 0.8);
        if (this.sc.pp && p1 && p2) pxLine(ctx, [p1.x, p1.y, p2.x, p2.y], F.fog(ropeHex(ROPE, this.lies), d), 0);
        else this.line(ctx, p1, p2);
      }
    }
  }

  /**
   * Everything that stands on or by the course between the camera and sMax. @param {number} cs @param {number} sMax
   * @returns {Item[]}
   */
  itemsFrom(cs, sMax) {
    const sc = this.sc, tr = sc.track, race = sc.race, D = tr.D, items = this.treeItems(cs, sMax);
    if (sc.course.track) {
      const pc = this.lapPos(cs);
      for (const pr of this.props ?? []) {
        const ds = (((pr.p - pc) % this.lap) + this.lap) % this.lap;
        for (const s of [cs + ds, cs + ds - this.lap]) if (s > cs + 3 && s < sMax) items.push(
            { s, k: /** @type {'mast' | 'board'} */ (pr.k), p: pr.p });
      }
      items.push(...chaseInfieldItems(this, cs, sMax)); // the discus cage
      if (this._S?.length && this.indoor) for (const q of beltsOf(this)) {
        const f = this.ahead(q.x, q.y, 2);
        if (f && f < 120) items.push({ s: this.sAtDepth(this._S, f), d: f, k: 'scn', noClip: true, draw: q.draw });
      }
      // (the race clock, there every lap)
      if (this._S?.length) for (let s = D - Math.floor((D - cs + 3) / this.lap) * this.lap; s <= D && s < sMax; s += this.lap) {
        const [x, y] = clockAt(this, s), f = this.ahead(x, y, 2);
        if (f) items.push({ s: this.sAtDepth(this._S, f), d: f, k: 'scn', noClip: true, draw: (ctx, fog) => raceClock(this, ctx, s, fog) });
      }
      if (this._S?.length && !this.sc.staged) for (const q of infieldPeople(this)) { // the officials and those waiting their turn
        const f = this.ahead(q.x, q.y, 1);
        if (f && f < 260) items.push({ s: this.sAtDepth(this._S, f), d: f, k: 'scn', noClip: true, draw: (ctx) => { const p = this.proj(q.x, q.y, q.z); if (!p || p.k <= 1.2 || p.d <= 2.5) return; const low = padBefore(this, q.x, q.y); if (low < p.y) { ctx.save(); ctx.beginPath(); ctx.rect(-1e4, -1e4, 3e4, 1e4 + this.cutAt(ctx, low)); ctx.clip(); } if (!q.who.rail) { ctx.fillStyle = 'rgba(12,16,24,.3)'; ctx.beginPath(); ctx.ellipse(p.x + 0.1 * p.k, p.y, 0.36 * p.k, Math.max(1, 0.085 * p.k), 0, 0, 7); ctx.fill(); } spectator(this, ctx, p, q.who); if (low < p.y) ctx.restore(); } });
      }
    } else this.courseItems(items, cs, sMax);
    if (race.sprint) items.push(...(sprintArt.ahead?.(this, cs, sMax) ?? []));
    if (race.steeple) items.push(...chaseItems(this, cs, sMax));
    gateItems(this, items, cs, sMax); // a guillotine race's cuts
    if (D > cs && D < sMax) items.push({ s: D, k: 'finish' });
    for (const r of race.runners) r._sx = null;
    if (sc.ghost) sc.ghost._sx = null;
    this.runnersFrom(items, race.runners, cs, sMax);
    this.runnersFrom(items, figuresOf(race), cs, sMax); // (relay runners in the exchange zone)
    if (sc.ghost && !sc.ghost.done) this.runnersFrom(items, [sc.ghost], cs, sMax);
    return items;
  }
  /** those of R on the stretch in view @param {Item[]} items @param {readonly Drawn[]} R @param {number} cs @param {number} sMax */
  runnersFrom(items, R, cs, sMax) {
    if (this.sc.staged) return; // (nobody running at a ceremony)
    // (a track hides no one's feet, but in the water: cut there, a shadow toward the lens was legs alone)
    const { race } = this.sc, flat = !!this.sc.course.track;
    for (let i = 0; i < R.length; i++) {
      const r = R[i];
      // from just behind the lens: one alongside is still in the picture at its side (each is left out by where it lands)
      if (!(r.s > cs - 3 && r.s < sMax)) continue;
      if (this.glv) this.runnerItem(items, r); else items.push({ s: r.s, k: 'runner', r, noClip: flat && !(race.steeple && (jumpPose(race, r)?.h ?? 0) < 0) });
    }
  }
  /** where the runner followed is on screen, for those who cover them @param {Drawn} f */
  focusOn(f) {
    const fp = this.pt({ a: this.at(f.s), z: this.z(f.s), s: f.s }, this.laneOf(f));
    this.focusP = fp && { x: fp.x, y: fp.y, k: fp.k, d: fp.d };
  }
  /** three of the page's pixels are one of the picture's on most screens: how many of those a pixel of the page is on this one (grassGL.js) */
  artUnit() { return (this.sc.ctx.getTransform().a || 1) * 3; }
  /** a runner among the 3D view's items (glItems gives it its d) @param {Item[]} items @param {Drawn} r */
  runnerItem(items, r) {
    let it = this._runI.get(r);
    if (!it) this._runI.set(r, (it = { s: 0.5, d: 0.5, k: 'runner', r }));
    it.s = r.s; items.push(it);
  }
  /** the bridges it runs over: the course's own, and the footbridges */
  bridgesOf() { const L = featuresOf(this.sc.track, 'bridge'); return /** @type {Feature[]} */ (this.decks?.length ? [...L, ...this.decks] : L); }
  /**
   * Fans, the rope and its stakes, km boards, mills and bales on a cross country course. @param {Item[]} items @param
   * {number} cs @param {number} sMax
   */
  courseItems(items, cs, sMax) {
    const tr = this.sc.track, D = tr.D, bridges = this.bridgesOf();
    if (this.glv) standItems(this, items, cs);
    else for (let mm = Math.ceil(cs - 3); mm < sMax && mm <= D + 40; mm++) if (mm >= 0) this.alongAt(items, mm, bridges);
    if (!this.glv && this.sc.light?.lamps) for (const { s, side } of lampsOf(tr)) if (s > cs + 1 && s < sMax) items.push({ s, k: 'lamp', side });
    this.ropeItems(items);
    this.featureItems(items, cs, sMax);
    const coach = coachFan(this.sc.race), cc = this.sc.race.onCourse; // the coach, if you're one, by the tape
    if (coach && cc?.at != null) {
      const tag = this.sc.race.teams[cc.teamId]?.colors[0] ?? '#fff', side = cc.spots[cc.at].side;
      for (const s of coachAt(this.sc.race, cs + 2, sMax)) items.push({ s, k: 'fan', m: 0, side, off: 1.4, who: coach, tag });
    }
    if (!this.glv) structItems(this, this.structs, items); // what is built there (in the 3D picture, meshes of its own: chaseGL.js structMesh)
    if (this.fields?.length) fieldItems(this, this.fields, items); // its lawns, tracks and sand
    if (this.terrain && !this.glv) terrainItems(this, this.terrain, items); // its hillsides, in front of what they hide
  }
  /** what stands along the course at meter mm: a fan, a distance board (each worked out once, then kept) @param {Item[]} items @param {number} mm
   * @param {Feature[]} bridges */
  alongAt(items, mm, bridges) {
    this.fanAt(items, mm, bridges);
    if (mm % 1000 === 0 && mm > 0 && mm < this.sc.track.D) items.push({ s: mm, k: 'km', n: mm / 1000 });
  }
  /**
   * The rope near the lens, of every stretch of the course: from stake to stake far off, in 2 m lengths nearer, sorted with the
   * runners so it passes behind and in front of them properly. @param {Item[]} items
   */
  ropeItems(items) {
    const R = this.ropes, gl = this.glv, { x: cx, y: cy } = this.cam;
    if (!R) return;
    const n = this.ropesUp(R) ? R.n : R.n0;
    if (this._ropeG !== this.gnd || this._ropeT !== this.terrain) { this._ropeG = this.gnd; this._ropeT = this.terrain; this._ropeI = []; }
    this.ropeSpans(items, R, 0, n, gl);
    if (!R.gates.length) return;
    // (each branch the race isn't taking now, closed)
    let lead = 0, tail = Infinity;
    for (const r of this.sc.race.runners) { if (r.s > lead) lead = r.s; if (!r.done && !r.out && r.s < tail) tail = r.s; }
    const up = (this._gates ??= []);
    for (let g = 0; g < R.gates.length; g++) {
      const { from, to, use } = R.gates[g], o = ((from + to) >> 1) * 3, x = R.M[o], y = R.M[o + 1], r = (to - from) * 3 + 4;
      if (Math.hypot(x - cx, y - cy) > ROPE_NEAR + r) { up[g] = gateUp(use, undefined, lead, tail, false); continue; }
      up[g] = gateUp(use, up[g], lead, tail, gl ? !gl.out(x, y, R.M[o + 2], r) : (x - cx) * this.cy_ + (y - cy) * this.sy_ > -r);
      if (up[g]) this.ropeSpans(items, R, from, to, gl);
    }
  }
  /** spans i0 to i1 of it, those in the picture @param {Item[]} items @param {import('./ropes.js').Ropes} R @param {number} i0 @param {number} i1 @param {ChaseView['glv']} gl */
  // eslint-disable-next-line max-params -- which of them, called for every frame
  ropeSpans(items, R, i0, i1, gl) {
    const { x: cx, y: cy } = this.cam, S = this._S, { M, last } = R, L = /** @type {Item[]} */ (this._ropeI);
    for (let i = i0, o = i0 * 3; i < i1; i++, o += 3) {
      const dx = M[o] - cx, dy = M[o + 1] - cy, d2 = dx * dx + dy * dy;
      if (d2 > ROPE_NEAR * ROPE_NEAR) continue;
      if (gl ? gl.out(M[o], M[o + 1], M[o + 2], 5) : dx * this.cy_ + dy * this.sy_ < -4) continue;
      const near = d2 < ROPE_FINE * ROPE_FINE, k = i * 6;
      for (let q = near ? 0 : 3; q < (near ? 3 : 4); q++) this.ropeItem(items, L[k + q] ??= this.ropeNew(R, i, q), S);
      this.ropeItem(items, L[k + 4] ??= this.ropeNew(R, i, 4), S);
      if (last[i]) this.ropeItem(items, L[k + 5] ??= this.ropeNew(R, i, 5), S);
    }
  }
  /** whether the ropes over the start's ground are up: once the whole field is off it, and put up while none of them is in the picture
   * (or, always in it, before the race is back there) @param {import('./ropes.js').Ropes} R */
  ropesUp(R) {
    const cs = this.cs ?? 0, first = this._laid === undefined;
    if (this._laid && cs > R.after) return true;
    this._laid = false;
    if (cs <= R.after || this.sc.race.runners.some((r) => !r.done && !r.out && r.s < R.after + 3)) return false;
    if (!first) {
      const { M, S, n0, n } = R, gl = this.glv;
      const km = (this._kmLate ??= Array.from({ length: Math.floor(this.sc.track.D / 1000) }, (_, k) => (k + 1) * 1000).filter((k) => this.kmPlace(k)[2])); // (the distance boards on that ground too)
      let next = km.find((k) => k > cs) ?? Infinity, seen = false;
      for (let i = n0; i < n; i++) {
        const o = i * 3, dx = M[o] - this.cam.x, dy = M[o + 1] - this.cam.y;
        if (S[i * 2] > cs && S[i * 2] < next) next = S[i * 2];
        seen ||= gl ? !gl.out(M[o], M[o + 1], M[o + 2], 5) : dx * this.cy_ + dy * this.sy_ > -4;
      }
      for (const { late, at, m } of R.bars) if (late) {
        if (m > cs && m < next) next = m;
        const x = (at[0] + at[2]) / 2 - this.cam.x, y = (at[1] + at[3]) / 2 - this.cam.y;
        seen ||= gl ? !gl.out(x + this.cam.x, y + this.cam.y, this.landZ(x + this.cam.x, y + this.cam.y), 3) : x * this.cy_ + y * this.sy_ > -4;
      }
      if (seen && next - cs > 260) return false;
    }
    return (this._laid = true);
  }
  /** one of them listed; without the 3D picture, where it sorts among the strips @param {Item[]} items @param {Item} it @param {Sample[] | undefined} S */
  ropeItem(items, it, S) {
    if (!this.glv && S?.length) { const A = placed(this, it), d = this.csz(A[0], A[1], A[2]); it.d = d; it.at = it.clipS = this.sAtDepth(S, d); }
    items.push(it);
  }
  /** a length of span i of the rope (q 0 to 2: its thirds; 3: all of it) or the stake at its start (4) or its end (5)
   * @param {import('./ropes.js').Ropes} R @param {number} i @param {number} q @returns {Item} */
  ropeNew({ P, S, side }, i, q) {
    const o = i * (PTS + 1) * 3, st = q === 3 ? 9 : 3, a = q > 3 ? o + (q - 4) * PTS * 3 : q < 3 ? o + q * 12 : o, m = q > 3 ? a : a + 2 * st;
    const A = Float64Array.of(P[m], P[m + 1], P[m + 2] - 0.86, P[a], P[a + 1], P[a + 2] - 0.86, NaN, this.dugAt(P[a], P[a + 1])), pl = { G: this.gnd, T: this.terrain, A };
    // (s: which stake it is, for its flag; the last number: how much longer it is, down to the ground)
    const it = { s: Math.round(S[i * 2 + (q === 5 ? 1 : 0)]), d: 0.5, kept: true, side: side[i], pl };
    return q > 3 ? { ...it, k: 'stake' } : { ...it, k: 'rope', P, o: a, st };
  }
  /** where the distance board at race meter s stands: by the way, on its left if there's room, clear of every stretch: failing that
   * put up once the field has gone from the start's ground, or right by the edge, where nobody runs
   * @param {number} s @returns {[number, number, boolean?]} its side, how far past the edge, whether it's put up later (ropesUp) */
  kmPlace(s) {
    const C = (this._kmX ??= new Map()), had = C.get(s), R = this.ropes, a = this.at(s), hw = this.hw(s);
    if (had || !R) return had ?? [-1, 0.6];
    /** @type {[number, number, boolean?]} */ let to = [-1, 0.6];
    let most = -Infinity;
    find: for (const late of [false, true]) for (let o = late ? 0.1 : 0.6; o < 12; o += 0.5) for (const sd of [-1, 1]) {
      const [x, y] = this.side(a, sd * (hw + o));
      if (this.builtAt(x, y) || this.wetAt(x, y, 0.5)) continue;
      const room = R.clear(x, y, late);
      if (room > 0.5) { to = [sd, o, late]; break find; }
      if (late && room > most) { most = room; to = [sd, o, late]; }
    }
    C.set(s, to);
    return to;
  }
  /** where the lamp at race meter s stands: past the edge on its own side, or the other where there's no room; null: nowhere near
   * @param {number} s @param {number} side @returns {[number, number] | null} */
  lampPlace(s, side) {
    const C = (this._lampX ??= new Map()), had = C.get(s), a = this.at(s), hw = this.hw(s);
    if (had !== undefined || !this.ropes) return had ?? null;
    /** @type {[number, number] | null} */ let to = null;
    find: for (let o = 2.6; o < 50; o += o < 9 ? 0.8 : 2) for (const sd of [side, -side]) {
      const [x, y] = this.side(a, sd * (hw + o));
      if (this.builtAt(x, y) || this.wetAt(x, y, 0.5) || this.ropes.clear(x, y, false) < 0.8) continue;
      to = [sd, o]; break find;
    }
    C.set(s, to);
    return to;
  }
  /**
   * A fan by the course at meter mm, more of them near the start and finish and on hills. @param {Item[]} items @param
   * {number} mm @param {Feature[]} bridges
   */
  fanAt(items, mm, bridges) {
    if (this.glv) { // (the same fan at a meter every frame: worked out once)
      if (this._fanTh !== this.sc.theme) { this._fanTh = this.sc.theme; this._fanI = []; }
      let it = this._fanI[mm];
      if (it === undefined) {
        /** @type {Item[]} */ const one = [];
        this.fanNew(one, mm, bridges);
        it = this._fanI[mm] = one[0] ?? null;
        if (it) it.kept = true;
      }
      if (it) items.push(it);
    } else this.fanNew(items, mm, bridges);
  }
  /** fanAt, worked out @param {Item[]} items @param {number} mm @param {Feature[]} bridges */
  fanNew(items, mm, bridges) {
    const sc = this.sc, tr = sc.track, D = tr.D, i = tr.idx(clamp(mm, 0, D - 1));
    if (tr.terr[i] === 'track') return;
    if (inBarn(tr.features, mm)) return;
    // (ground a real route runs again has the same people at it, where they stood)
    const R = sc.course.route, g = tr.placeOf(mm), turned = R && R.back[mm] !== R.back[g];
    let busy = mm < 150 || D - mm < 350;
    if (R) for (let q = g; q >= 0 && !busy; q = R.again[q]) busy = q < 150 || D - q < 350;
    const dens = sc.theme.crowd * 0.24 * crowdHere(sc.race, g, { busy, steep: (turned ? -tr.grade[i] : tr.grade[i]) > 0.04, woods: tr.terr[i] === 'woods' }) * crowdBy(sc.theme, tr.ownPos(mm));
    if (H1(g, 21) >= dens || inF(bridges, mm, 4)) return;
    const side = (H1(g, 31) < 0.5 ? -1 : 1) * (turned ? -1 : 1), at = fanPlace(this, mm + H1(g, 23) * (turned ? -1 : 1), side, 1.1 + H1(g, 22) * 2.2); // (a little back from the rope, not on it)
    if (at) items.push({ s: at[0], k: 'fan', m: g, side, off: at[1] });
  }
  /** the planks of the footbridges the course runs over, from above: x, y, ... around each @returns {number[][]} */
  planks() {
    return (this.decks ?? []).map(({ at, len }) => {
      const n = Math.max(1, Math.ceil(len / 2)), a = [], b = [];
      for (let i = 0; i <= n; i++) { const s = at - len / 2 + (len * i) / n, p = this.at(s); a.push(...this.side(p, -railOut(this, s, -1) - 0.3)); b.unshift(...this.side(p, railOut(this, s, 1) + 0.3)); }
      return [...a, ...b];
    });
  }
  /** the open water around the course: this race's own where its wide start is by it @returns {number[][] | undefined} */
  water() { const sc = this.sc; return START_WATER[sc.course.id]?.[Math.round(sc.track.D)] ?? lidarOf(sc.course.id)?.osm?.water; }
  /** whether open water is at (x, y), or within m of it @param {number} x @param {number} y @param {number} m */
  wetAt(x, y, m) { const W = this.water(); return !!W && wetNear(W, x, y, m); }
  /**
   * Whether a fan off to `side` of the course at s, `off` past its edge, stands clear of the course: where two
   * stretches run side by side, one beside the one stretch stood on the other.
   * @param {number} s @param {number} side @param {number} off
   */
  fanOK(s, side, off) {
    // the same answer every frame for a fan (its place is hashed from its meter): kept, keyed by all three
    const M = (this._fanM ??= new Map()), key = s * 4 + side + off * 1e6, got = M.get(key);
    if (got != null) return got;
    if (M.size > 50000) M.clear();
    const c = (this._fanClr ??= this.clearOf());
    const [x, y] = this.side(this.at(s), side * (this.hw(s) + off));
    const on = this.builtAt, ok = c(x, y, 0.8) && (trackAt(this, x, y) !== 'track' || ownTrack(this, x, y)) && !this.wetAt(x, y, 0.8) && !on(x, y) && !on(x - 0.5, y) && !on(x + 0.5, y) && !on(x, y - 0.5) && !on(x, y + 0.5); // (nor on a running track, off the stretch raced, nor in a wall or a pier, or a shoulder in it)
    M.set(key, ok);
    return ok;
  }
  /**
   * Where on the stretch in view something d meters from the lens sorts: the course distance of
   * the first sample at least that far away. @param {Sample[]} S @param {number} d
   */
  sAtDepth(S, d) {
    // searched on the deepest the course has reached by each sample: where it bends back toward the lens its depth
    // falls, and a search on the depths themselves could land anywhere
    const A = /** @type {Sample[] & { env?: Float64Array }} */ (S);
    if (!A.env) {
      A.env = new Float64Array(S.length);
      let m = -Infinity;
      for (let k = 0; k < S.length; k++) { m = Math.max(m, S[k].c?.d ?? m); A.env[k] = m; }
    }
    const env = A.env;
    let lo = 0, hi = S.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (env[m] < d) lo = m + 1; else hi = m; }
    return S[lo].s - 0.01;
  }
  /**
   * The course outside the stretch in view (behind the camera, or past its far end) where it comes
   * within the haze: drawn on the ground as a trail, hidden behind crests of the stretch in view.
   * @param {Frame} F @param {{ S: Sample[], clip: Float32Array, low: Float32Array, by: Int32Array }} G @param {number}
   *   fogD
   */
  elsewhere(F, G, fogD) {
    const sc = this.sc, tr = sc.track, D = tr.D, th = sc.theme, cs = F.cs, R = Math.min(fogD, 520), cam = this.cam, H = F.H;
    /** @type {{ s: number, a: ReturnType<ChaseView['at']>, z: number, hw: number, d: number, terr: string, mud: number,
     *   rut: number, cy: number, by: number }[]} */
    let run = [];
    // each stretch of one ground is one shape, in one shade: drawn 4 m at a time, it came out as
    // slabs with seams and steps of haze between them
    /** @param {typeof run} g */
    const paint = (g) => {
      if (g.length < 2) return;
      const terr = drawnAs(tr, tr.idx(g[0].s)), dm = g.reduce((t, e) => t + e.d, 0) / g.length;
      let col = (terr === 'track' ? trackColor(this) : null) ?? SURF[terr] ?? th.dirt;
      if (terr === 'grass') col = mix(th.grass, '#d9cf9a', 0.12);
      // the hillside it lies on, down to the near ground's line at its depth, and its shoulder: without them a stretch
      // up a hill floated in the sky on nothing
      const hill = F.fog(th.rough, dm), ctx = F.ctx, onLand = !!this.terrain; // with the land drawn, it lies on that
      // shaded as a slope in the sun: darker where it rises to the stretch on top, paler at its foot
      const top = Math.min(...g.map((e) => this.proj(e.a.x, e.a.y, e.z)?.y ?? F.H)), foot = Math.max(...g.map((e) => e.by));
      if (!onLand) {
        if (foot > top + 2) {
          const gr = ctx.createLinearGradient(0, top, 0, foot);
          gr.addColorStop(0, F.fog(shade(th.rough, -0.1), dm)); gr.addColorStop(1, F.fog(shade(th.rough, 0.03), dm * 0.8));
          ctx.fillStyle = gr;
        } else ctx.fillStyle = hill;
        ctx.beginPath();
        for (let i = 0; i + 1 < g.length; i++) {
          const e0 = /** @type {Sample} */ (/** @type {unknown} */ (g[i])), e1 = /** @type {Sample} */ (/** @type {unknown} */ (g[i + 1]));
          for (const sd of [-1, 1]) {
            const p0 = this.pt(e0, sd * (e0.hw + 14), 0), p1 = this.pt(e1, sd * (e1.hw + 14), 0);
            if (!p0 || !p1) continue;
            const y0 = Math.max(p0.y, g[i].by), y1 = Math.max(p1.y, g[i + 1].by);
            ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p1.x, y1); ctx.lineTo(p0.x, y0); ctx.closePath();
          }
          const c0 = this.pt(e0, 0, 0), c1 = this.pt(e1, 0, 0);
          if (c0 && c1) {
            ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y); ctx.lineTo(c1.x, Math.max(c1.y, g[i + 1].by));
            ctx.lineTo(c0.x, Math.max(c0.y, g[i].by)); ctx.closePath();
          }
        }
        ctx.fill('nonzero');
        const VL = g.map((e) => this.edge(/** @type {Sample} */ (/** @type {unknown} */ (e)), -(e.hw + 14), 0.01));
        const VR = g.map((e) => this.edge(/** @type {Sample} */ (/** @type {unknown} */ (e)), e.hw + 14, 0.01)).reverse();
        this.poly(ctx, [...VL, ...VR], hill, true);
      }
      const L = g.map((e) => this.edge(/** @type {Sample} */ (/** @type {unknown} */ (e)), -e.hw, 0.02));
      const Rr = g.map((e) => this.edge(/** @type {Sample} */ (/** @type {unknown} */ (e)), e.hw, 0.02)).reverse();
      this.poly(F.ctx, [...L, ...Rr], F.fog(col, dm), true);
      // its marks, as on the stretch ahead (flat, it read as a block of green)
      if (this.scn && sc.pixel) for (let i = 0; i + 1 < g.length; i++) this.scn.otherCourse(g[i], g[i + 1], g[i].cy);
    };
    // where the other pass runs over the ground ahead (an out-and-back, laps on one path) that is
    // drawn already, with its marks: painting it again hid them under a flat block
    const ahead = G.S.filter((_, j) => j % 2 === 0);
    /** @param {{ a: { x: number, y: number }, hw: number }} e */
    const onAhead = (e) => ahead.some((q) => Math.hypot(q.a.x - e.a.x, q.a.y - e.a.y) < Math.max(q.hw, e.hw) - 0.5);
    const flush = () => {
      /** @type {typeof run} */
      let g = [];
      for (const e of run) {
        const sd = this.sAtDepth(G.S, e.d), p = this.proj(e.a.x, e.a.y, e.z), cy = this.cutY(G, sd, e.d);
        const hid = !p || p.y > cy + 1 || onAhead(e);
        // the hill under it reaches down to the ground drawn at its depth, or the crest that hides the rest
        const q = this.spot(sd), pn = this.pt({ ...q, s: sd }, 0, 0);
        e.cy = cy; e.by = Math.min(cy, pn ? pn.y : cy);
        const terr = tr.terr[tr.idx(e.s)];
        if (hid || (g.length && tr.terr[tr.idx(g[0].s)] !== terr)) { if (!hid) g.push(e); paint(g); g = hid ? [] : [e]; continue; }
        g.push(e);
      }
      paint(g);
      run = [];
    };
    for (let s = 0; s <= D; s += 4) {
      if (s > cs - 25 && s < F.sMax) { flush(); continue; }
      const a = this.at(s), dx = a.x - cam.x, dy = a.y - cam.y, dist = Math.hypot(dx, dy);
      if (dist > R || dx * this.cy_ + dy * this.sy_ < 4) { flush(); continue; }
      const i = tr.idx(s), mud = tr.mudAt(i);
      run.push({ s, a, z: this.zOn(s), hw: this.hw(s), d: dist, terr: tr.terr[i], mud, rut: tr.goingAt(i)?.rut ?? mud, cy: H, by: H });
    }
    flush();
    this.scn?.flushFar(F.ctx, 'course');
  }
  /**
   * Runners on the course outside the stretch in view, where it comes near (the pack across a
   * loop): sorted in with the rest by how far away they are. @param {Item[]} items @param {Sample[]} S @param
   * {number} cs @param {number} sMax @param {number} fogD
   */
  othersOn(items, S, cs, sMax, fogD) {
    const R = this.glv ? this.sc.opts.reach ?? 650 : Math.min(fogD, 520), cam = this.cam;
    for (const r of this.sc.race.runners) {
      if ((r.s > cs + 0.8 && r.s < sMax) || r.s < 0) continue;
      const a = this.atNow(r.s), dx = a.x - cam.x, dy = a.y - cam.y, dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > R || dx * this.cy_ + dy * this.sy_ < 4) continue;
      if (this.glv) { this.runnerItem(items, r); continue; }
      const at = this.sAtDepth(S, dist);
      items.push({ s: r.s, at, clipS: at, d: dist, k: 'runner', r });
    }
  }
  /** Mills and bales, and race day. @param {Item[]} items @param {number} cs @param {number} sMax */
  featureItems(items, cs, sMax) {
    const tr = this.sc.track, gl = !!this.glv; // (in 3D: standers.js)
    // a mill stays while the camera passes it, sorted by its far end; a row of bales by its far
    // face, so a runner going over it is drawn on top of it
    for (const f of gl ? [] : featuresOf(tr, 'mill')) if (f.at + 14 > cs + 1 && f.at - 10 < sMax) items.push(
        { s: Math.max(cs + 1, f.at + 9.5), clipS: f.at - 6, k: 'mill', f });
    for (const f of gl ? [] : featuresOf(tr, 'hay')) if (f.at + 0.3 > cs + 0.8 && f.at < sMax) items.push(
        { s: f.at + 0.3, clipS: f.at - 0.3, k: 'hay', f });
    if (this.sc.course.id === 'mtsac') mtsacItems(this, items, cs, sMax);
    this.scn?.items(items, cs, sMax); // tents, buses, deeper crowds, barriers
  }

  /**
   * The lowest any part of a tree, runner or fan can reach on screen (with room to spare), or
   * Infinity: for anything else, or when it's too near to say.
   * @param {Item} it
   */
  lowest(it) {
    if (it.k === 'tree') { // its foot, a little nearer the lens (its shadow goes down with the ground)
      const t = it.t, R = 1.5, p = this.proj(t.x - this.cy_ * R, t.y - this.sy_ * R, (it.z ?? t.z) + 0.03);
      return p ? p.y + 2 : Infinity;
    }
    if (it.k !== 'runner' && it.k !== 'fan') return Infinity;
    // the ground across the course and its edges (where fans stand), 2.5 m nearer the lens
    const s = it.s - 2.5, q = this.spot(s), hw = this.hw(s) + (it.k === 'fan' ? it.off + 2 : 1);
    q.s = s;
    const ys = [-hw, hw].map((off) => this.pt(q, off)?.y);
    return ys.some((y) => y == null) ? Infinity : Math.max(...ys.map(Number)) + 2;
  }
  /** @param {Item} it @param {Frame} F */
  item(it, F) {
    const ctx = F.ctx;
    if (it.k === 'tree') this.tree(ctx, it.t, it.z ?? it.t.z);
    else if (it.k === 'runner') drawRunner(this, F, it.r, it);
    else if (it.k === 'scn') it.draw(ctx, F.fog, it);
    else if (it.k !== 'finish') this.prop(it, F);
    else if (this.sc.course.track) trackFinish(this, ctx, it.s, F.fog);
    else arch(this, ctx, it.s, ['FINISH', '#c8102e'], F.fog);
  }
  /**
   * What stands by the course: fans, the rope, km boards, bales and mills; at a track its fixtures.
   * @param {Item & { k: 'fan' | 'stake' | 'rope' | 'km' | 'lamp' | 'hay' | 'mill' | 'mast' | 'board' | 'cage' | 'wbar' |
   *   'steeple' | 'sprint' }} it
   * @param {Frame} F
   */
  prop(it, F) {
    const ctx = F.ctx;
    switch (it.k) {
      case 'fan': return fan(this, ctx, it);
      case 'stake': return stake(this, ctx, it, F.fog);
      case 'rope': return rope(this, ctx, it, F.fog);
      case 'km': return kmPost(this, ctx, it.s, it.n);
      case 'lamp': return lamp(this, ctx, it.s, it.side);
      case 'hay': return it.f.log ? log(this, ctx, it.f.at, F.fog) : hay(this, ctx, it.f.at, F.fog);
      case 'mill': return mill(this, ctx, it.f, F.fog);
      case 'sprint': sprintArt.thing?.(this, ctx, it, F.fog); return;
      case 'mast': case 'board': case 'cage': case 'wbar': case 'steeple': return prop(this, ctx, it, F.fog);
    }
  }
  /** @param {CanvasRenderingContext2D} ctx @param {Tree} t @param {number} z */
  tree(ctx, t, z) {
    const p = this.proj(t.x, t.y, z), spr = this.spr?.[t.kind][t.v];
    if (p && this.scn) { this.scn.drawTree(ctx, t, p); return; }
    if (!p || !spr) return;
    const sc = this.sc, h = t.h * p.k, w = (h * spr.width) / spr.height;
    if (p.x + w < 0 || p.x - w > sc.W || h < 2) return;
    ctx.globalAlpha = 1 - clamp(p.d / 900, 0, 1) * 0.6;
    if (sc.pixel) sc.drawPxTree(ctx, spr, p.x, p.y, h); else ctx.drawImage(spr, p.x - w / 2, p.y - h, w, h);
    ctx.globalAlpha = 1;
  }
}

/** the index of the last sample at or before s @param {Sample[]} S @param {number} s */
function sIndex(S, s) {
  let lo = 0, hi = S.length - 1;
  while (hi - lo > 1) { const md = (lo + hi) >> 1; if (S[md].s <= s) lo = md; else hi = md; }
  return lo;
}
/** how far off the haze is complete @param {Weather | undefined} wxs @param {string} weather */
function fogDistance(wxs, weather) {
  if (wxs) return Math.max(160, 850 - 650 * wxs.fog - 320 * clamp(wxs.rain / 0.6, 0, 1));
  return ({ fog: 160, rain: 440 })[weather] ?? 850;
}
