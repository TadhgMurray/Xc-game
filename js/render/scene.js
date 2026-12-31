// Broadcast-style view of a race: the side view (sideView.js), or the behind view (chase.js).
// Oblique projection: distance along the course runs left→right, lateral position on the
// course runs into the screen. Far scenery is parallax tiles (backdrop.js); everything on the
// course (trees, fans, tape, features) is world-locked and seeded per meter.

import { clamp, rgba, hashStr, RNG, luminance, store } from '../util.js';
import { lightClouds, soften, lightLeak } from './realism.js';
import { kitFor, roundRect } from './runner.js';
import { same, waitOff, waitedSince } from './buildPool.js';
import { shortName } from '../sim/athlete.js';
import { GpuQuant, gpuQuantOk, sharpOk } from './gpuQuant.js';
import { ONE_GL, OneGL } from './oneGL.js';
import { standKind, trackProps, makeStandTile } from './stadium.js';
import { AERIALS } from '../data/aerials.js';
import { ovalOf, bankLift, acrossOn, trackWidth } from '../data/oval.js';
import { buildSide, sideSteps } from './sideScenery.js';
import { styleFrom, artScale, fineScale, peopleBlocks, thingBlocks, scenePalette, laidGrays, leafShades, Quantizer, snapEdges } from './pixel.js';
import { FarStill } from './farStill.js';
import { lightOf, themeIn } from './light.js';
import { wetShades } from './wetTrack.js';
import { dayCourse } from './dayLook.js';
import { seasonDay } from './seasons.js';
import { glows } from './lightOver.js';
import { skyCells } from './skyFill.js';
import { lookOf, lookOver } from './sunLight.js';
import { FAR_PACE } from './sceneryShared.js';
import { hourOf } from '../data/hours.js';
import { SteadyPeople } from './steadyPeople.js';
import { PixelPeople } from './pixelPeople.js';
// (pixelFine.js: people on a finer grid than the art, no longer used here)
import { cachedSteps, lookKey } from './bakeCache.js';
import { skyline } from './horizon.js';
import { leafStep, treePlan, pixelTree, treeBand, trunkRects } from './pixelArt.js';
import { flattenScene, flattenSceneSteps, flattenFar, flattenFarSteps, flattenSide, flattenSideSteps, PxBatch } from './pixelGround.js';
import { hopsOf } from './steeple.js';
import { AUTUMN, treeKindsOf, makeBackdrop, makeClouds, makeFarTrees, farTreeSteps, cartoonTree } from './backdrop.js';
import { drawSide, sideDrawn, H1, TAU } from './sideView.js';
import { dryBehind, hallIn, inBarn } from './barn.js';
import { dryHall } from './castle.js';
import { buildingsReady } from './sideBuilt.js';

/** @type {(typeof import('./chase.js').ChaseView) | null} */
let ChaseViewCtor = null;
/** @type {Promise<typeof import('./chase.js')> | null} */
let chaseModP = null;
const loadChaseMod = () => (chaseModP ??= import('./chase.js').then((m) => { ChaseViewCtor = m.ChaseView; return m; }));
/** Start downloading the 3D chase modules early (e.g. while picking a course). */
export const preloadChase = () => { void loadChaseMod().catch(() => {}); };

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./sceneTypes.js').SceneRace} SceneRace */
/** @typedef {import('./sceneTypes.js').SceneRunner} SceneRunner */
/** @typedef {import('./sceneTypes.js').WeatherState} WeatherState */
/** @typedef {import('./sceneTypes.js').TreeKind} TreeKind */
/**
 * Split screen (js/ui/splitScreen.js): res, a share of the device's resolution to draw at (not
 * the pixel style); artW(), the width whose art pixels the pixel style uses, so a view of a split
 * screen has pixels as big as the whole screen's; near, how much closer the side view is; reach,
 * how far ahead the behind view draws (chase.js); shared, what the views of one race share, so
 * what moves runners on screen moves them once a frame, and people are baked once for all. sideOnly: the view is
 * never the behind one (the title's race), so a venue's land, trees and photo from the air (lidar.js), which only the
 * behind view draws, are never fetched for it.
 * @typedef {{ res?: number, dpr?: number, artW?: () => number, near?: number, reach?: number, shared?: Shared, noPrewarm?: boolean,
 *   sideOnly?: boolean, hardClip?: boolean, clouds?: ImageData | null, away?: boolean }} SceneOpts hardClip: a clip's edge isn't soft here (a worker's
 *   canvas); clouds: the side view's, made on a page (sideScenery.js pageClouds); away: both views are drawn elsewhere (ui/viewHand.js), so there is
 *   nothing to make here
 * @typedef {{ tick: number, laneT?: number, skipLanes?: boolean, quant?: { theme: object, q: Quantizer } }} Shared
 */
/** a tree's plan (pixelArt.js): what the pixel style redraws it from @typedef {import('./pixelArt.js').TreePlan} TreePlan
 */
/** and the palette on the GPU, made by the first of the scenes sharing it @typedef {Shared & { gq?: { q: Quantizer, g: GpuQuant } | null }} SharedGq */
/** @typedef {HTMLCanvasElement & { plan?: TreePlan, bands?: Map<number, HTMLCanvasElement> }} TreeSprite */
/** @typedef {HTMLCanvasElement & { thin?: HTMLCanvasElement }} StandTile */
/** the side view's own layers, built by sideScenery.js @typedef {{ clouds: HTMLCanvasElement, far: HTMLCanvasElement }}
 * SideLayers */
/**
 * A spectator (runner.js draws them).
 * @typedef {{ h: number, coat: string, pants: string, skin: string, hat: string | null, close?: boolean, turn?: string, rail?: boolean, umbrella: string | null,
 *   cheer: number, seed: number, build: number, flag: string[] | null, sign?: boolean }} Fan
 */
/** @typedef {{ k: 'mud' | 'splash' | 'breath' | 'leaf', s: number, l: number, h: number, vs: number, vl: number,
 *   vh: number, life: number, c: string, r: number }} Particle */
/** @typedef {{ x: number, y: number, l: number, v: number }} Drop */
/** @typedef {{ x: number, y: number, r: number, v: number, p: number }} Flake */
/** @typedef {'player' | 'team' | 'lead' | 'ghost' | 'rival'} TagKind */

/** the behind view switched to in a race: at most so many frames of the side view first, and so many milliseconds of each making it ready */
const TURN_FRAMES = 12, TURN_MS = 6;
/** and first at most so many to make a view not yet made */
const BUILD_FRAMES = 300;
/** what drawing the side view changes of the scene */
const SIDE_STATE = ['zoom', 'ppm', 'dpm', 'camS', 'ex', 'exSnap', 'camElev', 'landY', 'landWas', 'sub', 'baseY', 'horizonY', 'sunE', 'dtLast', 'farTreeBase', 'topDepth'];
/** water lying in the hollows (setRace) @param {SceneRace} race */
function lyingOf(race) {
  const c = dayCourse(race.course, seasonDay(race.course, race.weather?.fc)), wet = c.weather === 'rain' || c.weather === 'drizzle';
  if (c.track) return 0;
  const rs = (/** @type {{ cfg?: { seed?: number } }} */ (race).cfg?.seed ?? hashStr(c.id)) >>> 0;
  const u = (/** @type {number} */ k) => (Math.imul(rs ^ k, 2654435761) >>> 0) / 4294967296;
  // a dry country gets it seldom and shallow (a sprinkler, a storm earlier in the week)
  const odds = c.theme.dry ? 0.15 : 0.5, deep = c.theme.dry ? 0.25 : 0.45;
  return wet || u(17) < odds ? 0.3 + u(29) * deep : 0;
}
/** what each team wears @param {SceneRace} race */
const kitsOf = (race) => Object.values(race.teams).map(kitFor);
/** a gray sky in it, fog, or none said, and 'wet' if a stretch of track in it is wet at any time (quantizer: nothing else has colors of its own
 * in the wet, and a view made ahead of its race would be thrown away for a shower only one of the two has) @param {SceneRace} race */
function grayOf({ weather: wx, course }) {
  if (!wx) return undefined;
  if (wx.fc.sky === 'fog') return 'fog';
  const shower = wx.events.some((e) => 'rain' in e && (e.rain ?? 0) > 0);
  return (shower || wx.fc.rain0 > 0) && course.s?.some((q) => q[3] === 'track') ? 'wet' : wx.fc.sky !== 'clear' || shower;
}
/** What a behind view was made for: a scene says it of its own, and the page of one on a worker (ui/viewHand.js)
 * @typedef {{ race: SceneRace, lying: number, wetAt0?: number, style: string }} MadeFor */
/** @param {SceneRace} race @returns {MadeFor} */
export const madeFor = (race) => ({ race, lying: lyingOf(race), wetAt0: race.track.wet, style: styleFrom(store.get('harrier.gfx')) });
/** whether another race is run over the same land, all but its teams, its sky and the water lying there the same @param {MadeFor} v @param {SceneRace} race */
export function sameLand({ race: was, style }, race) {
  const T = was.track, t = race.track;
  return dayCourse(race.course, seasonDay(race.course, race.weather?.fc)) === dayCourse(was.course, seasonDay(was.course, was.weather?.fc)) && race.course === was.course && hourOf(race) === hourOf(was) && race.plan === was.plan && T.D === t.D && T.lap === t.lap && T.offset === t.offset &&
    same(T.width, t.width) && same(T.elev, t.elev) && same(T.features, t.features) &&
    !race.weather === !was.weather && !Object.keys(race.teams).length === !Object.keys(was.teams).length && style === styleFrom(store.get('harrier.gfx'));
}
/** and those the same too @param {MadeFor} v @param {SceneRace} race */
export const looksLike = (v, race) => sameLand(v, race) && lyingOf(race) === v.lying && race.track.wet === v.wetAt0 &&
  grayOf(race) === grayOf(v.race) && same(kitsOf(v.race), kitsOf(race));
const BANK_SIDE = 0.7; // how much of a bank's true height the side view draws (see bankY)
const COATS = ['#1f3a5f', '#8b1e2d', '#2f5d3a', '#d4a017', '#3a3a3a', '#6b4c9a', '#c4512d', '#e8e4da', '#1b6b73',
  '#a33b5c',
  '#556b2f', '#203040'];
const TILE_W = 2200;
/** @typedef {Record<string, number | undefined>} Table */
const DROPS = /** @type {Table} */ ({ rain: 220, drizzle: 90 }), CALM_RAIN = /** @type {Table} */ ({ rain: 0.55,
  drizzle: 0.22 });
/** the tint of a hot course */
const HEAT = 'rgba(255,200,120,0.06)';
/** and of a dark sky @param {number} dark */
const gloom = (dark) => `rgba(36,44,54,${(dark * 0.42).toFixed(3)})`;
const RAIN_SHARE = /** @type {Table} */ ({ snow: 0, sleet: 0.5 }); // of the rain falling as rain

/** rows r0 to r0 + n of a picture on screen, w by h device pixels the whole canvas of those rows, (dx, dy) over, their edges
 * stretched over the sliver that uncovers @param {Ctx} out @param {HTMLCanvasElement} img @param {number[]} by [dx, dy]
 * @param {{ r0: number, n: number, w: number, h: number, whole?: boolean }} o whole: its foot is the picture's */
function over(out, img, [dx, dy], { r0, n, w, h, whole = true }) {
  const iw = img.width, k = h / img.height, y = r0 * k, hn = n * k, last = whole && r0 + n === img.height;
  if (dx > 0) out.drawImage(img, 0, r0, 1, n, 0, y + dy, dx, hn);
  if (dx < 0) out.drawImage(img, iw - 1, r0, 1, n, w + dx, y + dy, -dx, hn);
  if (dy > 0 && !r0) out.drawImage(img, 0, 0, iw, 1, dx, 0, w, dy);
  if (dy < 0 && last) out.drawImage(img, 0, img.height - 1, iw, 1, dx, h + dy, w, -dy);
  out.drawImage(img, 0, r0, iw, n, dx, y + dy, w, hn);
}
/** @param {HTMLCanvasElement} c @param {CanvasRenderingContext2DSettings} [o] */
const ctx2d = (c, o) => /** @type {Ctx} */ (c.getContext('2d', o));

// a phone held upright shows less of the course, closer: 42 m across was ants on a 390 px screen
// (and closer still in the pixel style, where a runner needs some 40 pixels to have a face); a
// small view of a split screen is a little closer, so less to draw and bigger runners
/** pixels a meter @param {boolean} track @param {boolean} pixel @param {number} W @param {number} H @param {number} a CSS pixels an art pixel */
export function basePpm(track, pixel, W, H, a) {
  const across = track ? [26, 15] : [33, pixel ? 16 : 19], [d, lo, hi, n] = track ? [13, 12, 52, 16.4] : [17, 10, 42, 13.6];
  const p = clamp(Math.min(W / across[Number(W < H)], H / d), lo, hi);
  // a runner is as many art pixels tall on every screen: on a big one, where the size stopped growing and the art's
  // pixels didn't, somebody 23 of them tall on a laptop was 12 on a 2560 px screen and 8 on a 4K one
  return pixel && W >= H ? Math.max(p, Math.min(n * a, H / (d * 0.88))) : p;
}
/** a tag's background and text: r.tag is each player's own color when several people race
 * (multiplayer) @param {SceneRunner} r @param {TagKind} kind */
function tagColors(r, kind) {
  const bg = { player: r.tag ?? '#e2231a', team: r.team?.colors[0] ?? '#222', lead: 'rgba(255,255,255,0.92)', ghost: 'rgba(205,222,240,0.85)', rival: '#f2c230' }[kind];
  return [bg, kind === 'lead' || kind === 'ghost' || kind === 'rival' || ((kind === 'team' || !!r.tag) && luminance(bg) > 0.6) ? '#111' : '#fff'];
}

export class Scene {
  /** @param {HTMLCanvasElement} canvas @param {SceneOpts} [opts] */
  constructor(canvas, opts = {}) {
    this.cv = canvas;
    this.ctx = ctx2d(canvas);
    this.out = this.ctx;
    this.opts = opts;
    this.landY = 0; this.landWas = 0;
    /** @type {Record<string, { key: string, at: CanvasPattern[] }>} */ this.landRamps = {};
    this.camS = 0; this.camElev = 0; this.ex = 1.5; this.zoom = 1; this.zoomTarget = 1; this.exSnap = false;
    this.time = -0; this.dtLast = -0; this.frameNo = 0; this.ppm = 0; this.dpm = 0;
    /** the head turned to a side (the behind view): -1 all the way left to 1 all the way right, -2 or 2 while a key turns it, -3 or 3 told to stay as far as it is */ this.gaze = 0;
    this.timeScale = 1; this.insetBottom = 0; this.hideBottom = 0;
    this.labels = 'auto';
    /** the behind view through the eyes of the runner followed (firstPerson.js) */ this.eyes = false;
    /** @type {'side' | 'chase'} */ this.view = 'side'; // or 'chase': behind the followed runner
    /** @type {Particle[]} */ this.parts = [];
    /** @type {Drop[]} */ this.rain = [];
    /** @type {Flake[]} */ this.flakes = [];
    /** @type {SceneRunner | null} */ this.follow = null;
    /** @type {string | null} */ this.highlightTeam = null;
    /** @type {SceneRunner | null} your own best run, drawn and nothing more (js/game/ghost.js) */ this.ghost = null;
    /** @type {SceneRunner | null} the one to beat, tagged (js/game/raceRival.js) */ this.rival = null;
    /** @type {number | null} */ this.fixedS = null;
    /** the behind view's lens up over the course, how far along it (race m), before a race: flyCam.js @type {number | null} */ this.fly = null;
    /** @type {import('./chase.js').ChaseView | null} */ this.chase = null;
    /** the award ceremony standing in it, with its own camera @type {import('./ceremony.js').Stage | null} */ this.staged = null;
    /** an interview at the finish, in the side view (interviewStage.js) @type {import('./interviewStage.js').InterviewStage | null} */ this.press = null;
    /** @type {import('./sideScenery.js').SideState | null} */ this.side = null;
    /** @type {Record<string, number>} */ this.kindW = {};
    /** @type {number | null} */ this.sunE = null;
    /** @type {number | null} */ this.standH = null;
    /** @type {ReturnType<typeof import('./landmarks.js').placeLandmarks> | null} */ this.lms = null;
    /** @type {WeakMap<SceneRunner, { v: number, seen: number }>} */ this.tagLo = new WeakMap();
    // set with the race (setRace) and the size (resize):
    this.hasRace = false;
    /** @type {SceneRace} */ this.race;
    /** @type {SceneRace['track']} */ this.track;
    /** @type {SceneRace['course']} */ this.course;
    /** @type {SceneRace['course']['theme']} */ this.theme;
    /** by the time of day it is run at (light.js) @type {import('./light.js').Light} */ this.light;
    /** @type {ReturnType<typeof ovalOf> | null} */ this.geom = null;
    /** what a roof keeps off this frame, if there is one near (barn.js) @type {import('./barn.js').Dry | null} */ this.dry = null;
    /** and the air's haze and gloom: a hall's part of the picture from the side, x, y, its size, and how far down its near wall's foot is at each eighth pixel along (sideHall.js) @type {[number, number, number, number, number[]?] | null} */ this.under = null;
    this.seed = 0; this.sunDir = 1; this.cold = false; this.wet = false; this.lying = 0;
    /** @type {import('./sceneTypes.js').SceneFeature[]} */ this.hays = [];
    /** @type {[number, number]} the art canvas's offset on screen, in device pixels (blit) */
    this.sub = [0, 0];
    /** the side view's far country held still behind the course */ this.far = new FarStill();
    /** the runners held still on the screen */ this.steady = new SteadyPeople();
    this.W = 0; this.H = 0; this.dpr = 1; this.devDpr = 1; this.artPx = 1; /** what it would be with no graphics card (pixel.js artScale) */ this.boldPx = 1; this.fine = 1; /** @type {number} */ this.blocks = 1; /** @type {number} */ this.dots = 1; this.basePpm = 0;
    this.baseY = 0; this.horizonY = 0; this.farTreeBase = 0; this.topDepth = 0; this.skyFor = -1;
    /** @type {HTMLCanvasElement | null} */ this.art = null;
    /** @type {PixelPeople | null} */ this.pp = null;
    /** @type {Quantizer | null} */ this.quant = null;
    /** @type {GpuQuant | null} */ this.gq = null;
    /** @type {unknown} */ this.quantFor = null;
    /** how this frame's palette pass was done, with ?onegl=1: 'one', or why not in the one context (oneGo) */ this.oneWay = '';
    /** the first art row the page covers (hideClip) */ this.clipRow = Infinity;
    /** @type {string | CanvasGradient} */ this.skyGrad = '';
    /** @type {HTMLCanvasElement | null} */ this._back = null;
    /** the behind view's skyline (backChaseSteps), once made @type {HTMLCanvasElement | null | undefined} */ this._backC = undefined;
    /** @type {HTMLCanvasElement} */ this.cloudTile;
    /** @type {HTMLCanvasElement} */ this.farTreeTile;
    /** @type {HTMLCanvasElement} */ this.vignette;
    /** @type {CanvasPattern | null} */ this.grain = null;
    /** @type {Record<string, StandTile>} */ this.standTiles = {};
    /** @type {{ k: string, p: number }[]} */ this.props = [];
    /** a low sun: where it is in the picture, how strong, how clear the sky, how long it has been looked at, and how much of it a building hides, 0 to 1 (sunLight.js) */ this.sun = { x: -1e4, y: 0, p: 1, clear: 0, long: 0, hid: 0 };
    /** what shines in the frame being drawn (lightOver.js) @type {import('./lightOver.js').Shining} */ this.shining = { heads: [], masts: [], board: null };
    /** @type {Record<string, TreeSprite[]>} */ this.sprites = {};
    /** @type {TreeKind[]} */ this.treeKinds = [];
    /** @type {unknown} */ this.gk = null; // the pixel style's ground set (pixelGround.js)
    this.farDone = false; this.sideDone = false;
    /** @type {(() => void | boolean)[] | undefined} */ this._sq = undefined; // the side view's pieces, being made (warmUp)
    /** @type {(() => void | boolean)[] | null} */ this.pwQ = null; this.pwDone = false; /** the behind view's first frame drawn */ this.pwOn = false;
    // the pixel style's tree redraws (pxTree)
    /** @type {Set<Map<number, HTMLCanvasElement>>} */ this.treeMaps = new Set();
    this.treePx = 0; this.treeAt = -1; this.treeMs = 0; this.treeBig = false;
    /** @type {ReturnType<typeof styleFrom>} */ this.style;
    /** @type {'real' | 'cartoon'} */ this.gfx;
    this.pixel = false;
    /** @type {((o: NonNullable<ReturnType<Scene['pxTreeOps']>>, alpha: number) => void) | null} where trees go instead of
     *  the canvas (the behind view's 3D trees) */
    this.treeSink = null;
    this.useStyle(store.get('harrier.gfx'));
  }

  // graphics style (this.style): always 'pixel' (pixel art: pixel.js). The pixel style draws the
  // detailed scene pass, so this.gfx is 'real'.
  /** @param {unknown} g */
  useStyle(g) {
    this.style = styleFrom(g);
    this.gfx = 'real';
    this.pixel = true;
    this.cv.style.filter = '';
  }
  /** @param {unknown} g */
  setGfx(g) {
    this.useStyle(g);
    store.set('harrier.gfx', this.style);
    if (this.hasRace) { this.resize(true); this.dropChase(); }
  }
  /** the chase view let go of, its WebGL context with it (made again when next wanted) */
  dropChase() { this.chase?.dispose(); this.chase = null; if (this.gq) this.gq.twin = null; }
  /** everything holding a WebGL context let go of: the race is over and this scene with it */
  dispose() {
    this.dropChase(); if (!this.opts.shared) this.gq?.dispose(); this.gq = null;
    // and its pictures: something on the page can still hold the scene until the next race (tens of MB of canvases)
    this.pp = null; this.side = null; this.art = null; this.far = new FarStill(); this.sprites = {}; this.treeMaps = new Set(); this.quant = null; this.quantFor = null;
  }

  /** made only as far as needs nothing of the GPU's memory (a phone, its race still being set up: ui/aheadView.js) */ landOnly = false;
  /** @param {SceneRace} race */
  setRace(race) {
    this.race = race; this.track = race.track; this.course = dayCourse(race.course, seasonDay(race.course, race.weather?.fc));
    const hour = hourOf(race);
    this.light = lightOf(this.course, race.weather, hour);
    this.theme = themeIn(this.course.theme, hour);
    this.hasRace = true;
    if (!this.opts.sideOnly) {
      import('./lidar.js').then((m) => m.loadLidar(race.course.id)).catch(() => {});
      void loadChaseMod().catch(() => {});
    }
    this.seed = hashStr(race.course.id);
    this.sunDir = this.theme.sun[0] < 0.5 ? -1 : 1; // which side the sun is on
    this.cold = this.course.temp <= 7;
    this.wet = this.course.weather === 'rain' || this.course.weather === 'drizzle';
    // water lying in the hollows from earlier in the week: on some race days, rain today or not
    // (never in a dry country); deeper on a wet day. Seeded by the race, so it holds all race.
    this.lying = lyingOf(race);
    /** how wet its course is at the gun, as its mesh is made */ this.wetAt0 = race.track.wet;
    this.hays = hopsOf(this.track.features);
    this.geom = this.course.track ? ovalOf(this.course) : null; // lanes, and the bank on an indoor oval
    this.camS = (race.player ?? race.runners[0]).s;
    this.camElev = this.track.elevAt(Math.max(0, this.camS));
    this.parts = [];
    this.dropChase();
    this.sunE = null; this.sun.long = 0;
    this.resize(true);
  }

  /** water lying in the hollows on a race's day (for the tests) */ static lyingOf = (/** @type {SceneRace} */ race) => lyingOf(race);
  /** Whether a race looks as this one's does, all but its runners: the same course, distance, sky, water lying on it and
   * teams' tents, in the style drawn in now (a view made for one will do for the other: ui/aheadView.js). @param {SceneRace} race */
  looksLike(race) {
    return looksLike(this, race);
  }
  /** whether it is run over the same land, all but its teams, its sky and the water lying there the same @param {SceneRace} race */
  sameLand(race) {
    return sameLand(this, race);
  }
  /** another race that looks the same (looksLike) in the place of this one @param {SceneRace} race */
  swapRace(race) {
    this.race = race; this.track = race.track;
    this.hays = hopsOf(this.track.features);
    this.camS = (race.player ?? race.runners[0]).s;
    this.camElev = this.track.elevAt(Math.max(0, this.camS));
    this.chase?.forRunners();
  }
  /** Whether what it is made of can do for another race, once this one is over: the behind view, if it was all made (the side view's own is made again). */
  canRest() {
    const v = this.chase;
    return !!v?.ready && !!v.glWarm && !!v.glv && !v.glv.lost && !this.opts.shared && !this.course.track;
  }
  /** Its race over: what a race looked at again needs none of let go of */
  rest() {
    this.follow = this.ghost = this.rival = null; this.highlightTeam = null;
    this.parts = []; this.rain = []; this.flakes = [];
    this.view = 'chase'; this.sideAfresh(); this.sprites = {}; this.treeMaps = new Set();
    this.out.clearRect(0, 0, this.cv.width, this.cv.height);
  }
  /** Another race on the same land (sameLand), after the one before it: all as it was before that, and what it has otherwise made again. @param {SceneRace} race */
  again(race) {
    const was = this.race, teams = !same(kitsOf(was), kitsOf(race)), lying = lyingOf(race), water = lying !== this.lying || race.track.wet !== this.wetAt0;
    this.swapRace(race);
    this.lying = lying; this.wetAt0 = race.track.wet;
    this.ex = 1.5; this.exSnap = false; this.zoom = this.zoomTarget = 1; this.time = this.dtLast = 0; this.frameNo = 0; this.landY = this.landWas = 0;
    this.gaze = 0; this.timeScale = 1; this.hideBottom = 0; this.labels = 'auto'; this.fixedS = this.fly = null; this.sunE = null;
    this.tagLo = new WeakMap(); this.steady = new SteadyPeople(); this.far = new FarStill(); this.sub = [0, 0];
    this.treeAt = -1; this.treeMs = 0; this.treeBig = false;
    // (the people's pictures made afresh, and the colors kept for them: left from the race before, more of the land's shades
    // were left as they are than in a race of its own)
    if (this.art) this.pp = new PixelPeople(this);
    if (grayOf(race) !== grayOf(was)) this.newPalette(); else { this.quant?.forget(); this.gq?.forget(); }
    this.fallSky();
    this.chase?.again(teams, water);
  }

  // put the side view's camera straight on the runner it follows, as if it had been there all
  // along (the title screen's race starts mid-race: without this the first second was the
  // camera swooping in from the last course, a screen of grass at the wrong height)
  snapCamera() {
    if (!this.hasRace) return;
    const f = this.follow ?? this.race.player ?? this.race.leader;
    this.zoom = this.zoomTarget;
    this.camS = this.fixedS ?? f.s + (this.W * 0.12) / (this.basePpm * this.zoom);
    this.camElev = this.track.elevAt(clamp(this.camS, 0, this.track.D));
    this.exSnap = true;
  }

  /** @param {boolean} [force] */
  resize(force) {
    const dpr = Math.min(this.opts.dpr ?? (window.devicePixelRatio || 1), this.pixel ? 2 : 1.5) * (this.pixel ? 1 : this.opts.res ?? 1);
    const W = this.cv.clientWidth || 800, H = this.cv.clientHeight || 450;
    if (!force && W === this.W && H === this.H && dpr === this.devDpr) return;
    this.W = W; this.H = H; this.dpr = this.devDpr = dpr;
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    // the pixel style draws into a small canvas of art pixels (this.dpr < 1 then: everything
    // cached is built at the art resolution too) and puts it on screen at the end of a frame
    this.out = ctx2d(this.cv);
    if (this.pixel) this.artCanvas(dpr);
    else { this.ctx = this.out; this.art = null; this.pp = null; }
    this.basePpm = basePpm(this.hasRace && !!this.course.track, this.pixel, W, H, this.boldPx / dpr) * (this.opts.near ?? 1);
    if (this.hasRace) this.buildLayers();
  }
  /** the pixel style's canvas of art pixels @param {number} dpr */
  artCanvas(dpr) {
    // (as sharp as the screen where there is a graphics card; in the dots it had, big ones, where the page has to paint them itself)
    const whole = this.opts.artW?.(), w = whole ?? this.W, h = whole ? whole * 0.56 : this.H, bold = (this.boldPx = whole ? artScale(whole, dpr) : artScale(w, dpr, h));
    const A = (this.artPx = sharpOk() ? Math.min(bold, fineScale(w, dpr, h)) : bold),
      art = (this.art ??= document.createElement('canvas'));
    this.dpr = dpr / A;
    art.width = Math.ceil(this.cv.width / A); art.height = Math.ceil(this.cv.height / A);
    this.ctx = this.artCtx(art);
    // people are drawn on the same art grid as the world: true pixel art in both views, and a
    // sprite costs a ninth of a finer grid's to bake and put down (fineFactor stays for tools)
    this.fine = 1; /** and made of squares this many of its pixels wide */ this.blocks = A < bold ? peopleBlocks(bold, A) : 1; /** its near trees in the side view, and its thinnest lines */ this.dots = A < bold ? thingBlocks(w, dpr, h, A) : 1;
    this.pp = new PixelPeople(this);
  }
  /** a canvas of art pixels' context @param {HTMLCanvasElement} c */
  artCtx(c) {
    // with the palette pass on the GPU nothing reads the frame back, so the art canvas stays on the GPU
    const ctx = ctx2d(c, { willReadFrequently: !gpuQuantOk() });
    ctx.imageSmoothingEnabled = false; // every sprite and tile is put down pixel for pixel
    // no line thinner than an art pixel: a hairline was blended away to dashes by the palette pass,
    // and the dashes crawled as the view moved (tapes, lane lines, outlines)
    const lw = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'lineWidth');
    const wide = () => this.dots;
    if (lw?.get && lw.set) {
      const { get, set } = lw;
      Object.defineProperty(ctx, 'lineWidth', {
        configurable: true,
        get() { return get.call(this); },
        // (a line 2 px or more wide is never under an art pixel at the scales drawn: no matrix made for it)
        set(v) { set.call(this, v >= 2 ? v : Math.max(v, wide() / (Math.abs(this.getTransform().a) || 1))); },
      });
    }
    return ctx;
  }

  // ---------------------------------------------------------------- layers
  buildLayers() {
    const { W, H, dpr, theme, course } = this;
    this.skyFor = -1;
    // the backdrop is kept for the next race on this course in this style at this size (bakeCache.js)
    // (made when the side view first wants it, or among its other pieces: the behind view mostly has its own)
    this._back = null; this._backS = undefined;
    // (the behind view's own as well, before its first frame: made here, it kept the start sheet waiting)
    this._backC = undefined; this._backG = undefined;
    // a track: one tile per kind of stand the venue has, and a fence where it has none
    this.standTiles = {};
    if (course.track) {
      /** @type {import('./stadium.js').StandKind[]} */
      const kinds = ['none', ...(course.stands ?? []).map(standKind)];
      [...new Set(kinds)].forEach((k, i) => {
        this.standTiles[k] = makeStandTile((/** @type {number} */ w, /** @type {number} */ h) => this.canvas(w, h),
          TILE_W,
          Math.round(H * 0.24), k, theme, this.seed + 101 + i, { course, pxm: this.basePpm * 0.3 });
      });
      this.props = trackProps(course, theme);
    }
    // the clouds, far tree line, tree sprites and the side view's layers are made when first
    // wanted (farLayers, sideLayers): the behind view on a cross country course needs none of them
    this.sideAfresh();
    this.treeKinds = treeKindsOf(theme);
    const sameQ = this.quant && this.quantFor === theme && !this.opts.shared;
    if (sameQ) this.gpuPalette(); else this.newPalette();
    this.treeMaps = new Set(); this.treePx = 0; this.gk = null;
    // vignette + grain
    const v = document.createElement('canvas'); v.width = Math.round(W * dpr / 2); v.height = Math.round(H * dpr / 2);
    const vc = ctx2d(v), vw = v.width, vh = v.height;
    const g = vc.createRadialGradient(vw / 2, vh * 0.55, Math.min(vw, vh) * 0.35, vw / 2, vh * 0.55, Math.max(vw,
      vh) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,14,12,0.38)');
    vc.fillStyle = g; vc.fillRect(0, 0, vw, vh);
    this.vignette = v;
    const gr = document.createElement('canvas'); gr.width = gr.height = 160;
    const gc = ctx2d(gr), id = gc.createImageData(160, 160), R = new RNG(this.seed);
    for (let i = 0; i < id.data.length; i += 4) { id.data[i] = id.data[i + 1] = id.data[i + 2] = R.next() * 255;
      id.data[i + 3] = 12; }
    gc.putImageData(id, 0, 0);
    this.grain = this.ctx.createPattern(gr, 'repeat');
    this.fallSky();
  }
  /** the race's palette, and the pass on the GPU that puts it on */
  newPalette() {
    this.quant = this.quantizer(); if (!this.opts.shared) this.gq?.dispose(); this.gq = null; this.quantFor = this.theme;
    this.gpuPalette();
  }
  gpuPalette() {
    if (!this.gq && this.quant && gpuQuantOk()) {
      const sh = /** @type {SharedGq | undefined} */ (this.opts.shared), q = this.quant;
      try { this.gq = sh ? (sh.gq?.q === q ? sh.gq.g : (sh.gq = { q, g: new GpuQuant(q) }).g) : new GpuQuant(q); }
      catch { this.gq = null; }
    }
  }
  /** the side view's layers, and how far making either view ready in the background has got, as before a race */
  sideAfresh() {
    this.farDone = this.sideDone = false; this._sq = undefined;
    /** frames left to make the behind view ready in, before it is shown all the same (turnTo) */ this.turning = 0;
    this.building = 0; /** the view on its way is ready: shown next frame */ this.turned = false; /** the side view has been on show in this race */ this.sideShown = false; /** drawing it unseen now */ this.unseen = false;
    /** @type {Ctx | undefined} */ this.unseenOn = undefined;
    /** @type {Generator<void, void> | undefined} */
    this._su = undefined;
    /** @type {SteadyPeople | undefined} */
    this.steadyOff = undefined;
    /** the side view's pieces made with nothing waited for (sideLayers) */ this.atOnce = false;
    this.pwQ = null; this.pwDone = this.pwOn = false; // the other view, made in the background (prewarm)
    this.side = null;
  }
  /** rain, and snow when the weather is live: each drop and flake somewhere in the picture */
  fallSky() {
    const { W, H, course } = this;
    const live = !!this.race.weather, nRain = live ? 320 : DROPS[course.weather] ?? 0;
    this.rain = Array.from({ length: nRain }, () => ({ x: Math.random() * W, y: Math.random() * H,
      l: 10 + Math.random() * 16,
      v: 700 + Math.random() * 400 }));
    this.flakes = Array.from({ length: live ? 260 : 0 }, () => ({ x: Math.random() * W, y: Math.random() * H,
      r: 1.4 + Math.random() * 2.4, v: 40 + Math.random() * 60, p: Math.random() * TAU }));
  }
  /**
   * The behind view's backdrop. It draws the real hills itself (horizon.js), so its tile keeps only the venue's buildings and
   * trees, not the made-up ridges: null where the hills aren't known. @returns {Generator<unknown, HTMLCanvasElement | null>}
   */
  *backChaseSteps() {
    const { course, theme, H, dpr } = this, sc = this;
    if (this.opts.sideOnly || !skyline(course.id ?? '')) return null;
    return /** @type {HTMLCanvasElement} */ (yield* cachedSteps(`backc|${lookKey(course, theme)}|${this.style}|${this.gfx}|${H}|${dpr}`, function* () {
      let c = makeBackdrop(sc, TILE_W, Math.round(H * 0.34), theme.backdrop === 'stadium' ? 'rolling' : theme.backdrop, true);
      yield;
      if (sc.gfx === 'real') { c = soften(c, sc.pixel ? 0 : 1.4 * dpr, theme.sky[1], 0.1); yield; }
      if (sc.pixel) flattenScene(c);
      return c;
    }));
  }
  /** it, made now if it isn't yet */
  get backTileChase() { while (this._backC === undefined) this.backChaseStep(); return this._backC; }
  /** being made @type {Generator<unknown, HTMLCanvasElement | null> | undefined} */ _backG = undefined;
  /** a piece of it */
  backChaseStep() {
    const r = (this._backG ??= this.backChaseSteps()).next();
    if (r.done) { this._backC = r.value; this._backG = undefined; }
  }
  /** the side view's backdrop @returns {HTMLCanvasElement} */
  get backTile() { while (!this._back) this.backSideStep(); return this._back; }
  /** when this frame's drawing began, how long the last one's took, and how long prewarm's buildings may take in this one (ms) */ drawnFrom = 0; took = 0; room = 4;
  /** being made @type {Generator<unknown, HTMLCanvasElement> | undefined} */ _backS = undefined;
  /** a piece of it @returns {boolean} whether it is all there */
  backSideStep() {
    if (this._back) return true;
    const r = (this._backS ??= this.backSideSteps()).next();
    if (r.done) { this._back = r.value; this._backS = undefined; }
    return !!r.done;
  }
  /** @returns {Generator<unknown, HTMLCanvasElement>} */
  *backSideSteps() {
    const { course, theme, H, dpr } = this, sc = this;
    return yield* cachedSteps(`back|${lookKey(course, theme)}|${this.style}|${this.gfx}|${H}|${dpr}`, function* () {
      let c = makeBackdrop(sc, TILE_W, Math.round(H * 0.34),
        theme.backdrop === 'stadium' ? 'rolling' : theme.backdrop);
      yield;
      if (sc.gfx === 'real') { c = soften(c, 0, theme.sky[1], 0.1); yield; }
      if (sc.pixel) yield* flattenSceneSteps(c); // flat color, hard edges (pixelGround.js)
      return c;
    });
  }
  // the pixel style's palette (the views of a split screen share one: the colors kept for
  // people baked in one view are kept in all of them, as they share those people: pixelPeople.js)
  quantizer() {
    if (!this.pixel) return null;
    const sh = this.opts.shared;
    // (gray today, or once it rains: a course's usual sky can be clear)
    const gray = grayOf(this.race);
    const newQ = () => {
      const q = new Quantizer(scenePalette(this.theme, this.course, gray, gray ? wetShades(this) : []), laidGrays(this.theme), leafShades(this.theme, this.course));
      if (!this.course.indoor) q.sky = skyCells(this.theme, !!gray || this.course.weather === 'fog');
      return q;
    };
    if (!sh) return newQ();
    if (sh.quant?.theme !== this.theme) sh.quant = { theme: this.theme, q: newQ() };
    return sh.quant.q;
  }

  // the clouds and the far tree line (the side view, and the behind view at a track)
  farLayers() {
    if (this.farDone) return;
    this.farDone = true;
    this.cloudTile = makeClouds(this, TILE_W, Math.round(this.H * 0.4));
    this.farTreeTile = makeFarTrees(this, TILE_W, Math.round(this.H * 0.12));
    if (this.gfx === 'real') lightClouds(this.cloudTile);
    if (this.pixel) flattenFar(this);
  }
  // the side view's: tree sprites, and on a cross country course its sky, tree lines, field,
  // crowd and furniture (sideScenery.js)
  sideLayers() {
    if (this.sideDone) return;
    if (this.pwQ?.length) {
      this.atOnce = true;
      while (this.pwQ.length && !this.sideDone) {
        const f = this.pwQ[0];
        if (f() !== false) this.pwQ.shift();
      }
      this.atOnce = false;
      if (this.sideDone) return;
    }
    this.farLayers();
    this.sideDone = true;
    this.sprites = {};
    const hPx = Math.round(this.basePpm * 13 * this.dpr);
    for (const k of this.treeKinds) this.sprites[k] = Array.from({ length: 6 }, (_, i) => this.makeTree(k,
      new RNG(this.seed + i * 17), hPx));
    buildSide(this);
    if (this.pixel) flattenSide(this.side);
  }

  /** ensure ChaseView instance exists if chase module is loaded */
  ensureChase() {
    if (this.chase) return this.chase;
    if (!ChaseViewCtor) { void loadChaseMod().catch(() => {}); return null; }
    return (this.chase = new ChaseViewCtor(this));
  }
  // The view not on show is made a piece a frame once the race is under way, so switching
  // views never stalls (the side view's layers alone are a third of a second on a laptop).
  prewarm() {
    this.drawnFrom = performance.now();
    // while the start sheet is up (nothing moves yet), or once the race has settled
    // (not for the title's race, which only ever shows the side view: it built a whole 3D view for each course it ran)
    if (this.opts.noPrewarm || this.opts.sideOnly || !this.hasRace || this.pwDone) return;
    if ((this.race?.t ?? 0) > 0 && this.frameNo < 20) return;
    if (this.view === 'chase' && !this.pwOn) { this.pwOn = true; return; } // (not in the behind view's first frame, the longest there is)
    if ((this.race?.t ?? 0) > 0 && this.dtLast > 0.1) return;
    if ((this.race?.t ?? 0) > 0 && this.dtLast > 0.04 && (this.frameNo % 8 !== 0)) return;
    // (with the race on: more of it behind a frame that is soon drawn, less behind a long one)
    const still = (this.race?.t ?? 0) === 0, t0 = performance.now(), ms = (this.room = still ? 4 : clamp(11 - this.took, 2.5, 6)), most = still ? 48 : ms / 2;
    if (this.view === 'chase') {
      // (before the gun the picture stands still, 3-2-1 aside, and a slow phone draws it a dozen times: all it has time for, so
      // few pieces are left to lengthen the race's own frames)
      const q = (this.pwQ ??= [...(this.chase?.labelSizes() ?? []), ...(this.chase?.crowdAhead() ?? []), ...this.sidePieces()]);
      do {
        const f = q[0];
        if (!f) this.pwDone = true; else if (f() !== false) q.shift(); // (false: more of that piece next frame)
      } while (!this.pwDone && performance.now() - t0 < most && !waitedSince(t0));
    } else do { if (this.ensureChase()?.warmUp() && buildingsReady(this, 5.5)) this.pwDone = true; } while (still && !this.pwDone && performance.now() - t0 < most && !waitedSince(t0));
    this.drawnFrom = performance.now();
  }
  /** sideLayers in pieces, a tree at a time (a piece that returns false has more to do: called again) @returns {(() => void | boolean)[]} */
  sidePieces() {
    if (this.sideDone) return [];
    const hPx = Math.round(this.basePpm * 13 * this.dpr);
    /** @type {HTMLCanvasElement | null} */ let clouds = null, /** @type {HTMLCanvasElement | null} */ far = null;
    /** @type {Generator<void, HTMLCanvasElement> | null} */ let farG = null;
    /** @type {Generator<void, void> | null} */ let flatG = null, /** @type {Generator<void, void> | null} */ flatF = null;
    const needCloud = !!(this.course.track || this.course.indoor);
    // farLayers in three pieces: the clouds (only track/indoor; XC side view uses S.clouds), the far tree line, then their finish
    const P = [() => this.backSideStep(), () => { if (!this.farDone && needCloud) clouds = makeClouds(this, TILE_W, Math.round(this.H * 0.4)); },
      () => { // (a few dozen of its crowns a piece)
        if (this.farDone) return true;
        const r = (farG ??= farTreeSteps(this, TILE_W, Math.round(this.H * 0.12))).next();
        if (r.done) far = r.value;
        return r.done;
      },
      () => {
        if (this.farDone || (needCloud && !clouds) || !far) return true;
        if (!flatF) {
          if (clouds) this.cloudTile = clouds;
          this.farTreeTile = far;
          if (this.gfx === 'real' && this.cloudTile) lightClouds(this.cloudTile);
          flatF = this.pixel ? flattenFarSteps(this) : (function* () {})();
        }
        return (this.farDone = !!flatF.next().done);
      },
      () => { this.farLayers(); this.sprites = {}; }, () => this.sideDone || !this.pixel || leafStep()];
    for (const k of this.treeKinds) for (let i = 0; i < 6; i++) P.push(() => {
      if (!this.sideDone) (this.sprites[k] ??= []).push(this.makeTree(k, new RNG(this.seed + i * 17), hPx));
    });
    // the side view's layers, a piece a frame (sideSteps), started once the trees are made
    /** @type {(() => void | boolean)[] | null} */ let steps = null;
    const step = () => { if (steps?.[0]?.() === false) return false; steps?.shift(); return true; };
    for (let i = 0; i < 16; i++) P.push(() => { if (this.sideDone) return true; steps ??= sideSteps(/** @type {any} */ (this)); return step(); });
    P.push(() => { if (!this.sideDone) while (steps?.length) step(); });
    // where the venue's map has lawns: in the first picture, not seconds into the race (sideAerial.js)
    /** @type {Generator<void, void> | null | undefined} */ let lawn; const t0 = performance.now();
    P.push(() => {
      if (this.sideDone || this.opts.sideOnly || this.opts.noPrewarm || !AERIALS[this.course.id]) return true;
      const cv = this.ensureChase();
      if (!cv) return this.atOnce || performance.now() - t0 > 3000; // (its program still on its way: not waited for longer than that)
      return (lawn ??= cv.lawnSteps()).next().done;
    });
    P.push(() => { // (a tile a piece)
      if (this.sideDone) return true;
      if (this.pixel && !(flatG ??= flattenSideSteps(this.side)).next().done) return false;
      this.sideDone = true;
      return true;
    });
    P.push(() => this.pwOn !== true || this.view !== 'chase' || buildingsReady(this, this.turning ? 4 : this.room)); // (what stands behind the course, once the behind view has it)
    return P;
  }

  /** a canvas at this view's resolution, drawn on in CSS pixels @param {number} w @param {number} h
   * @returns {[HTMLCanvasElement, Ctx]} */
  canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * this.dpr)); c.height = Math.max(1, Math.round(h * this.dpr));
    const x = ctx2d(c, { willReadFrequently: true }); x.scale(this.dpr, this.dpr);
    return [c, x];
  }

  // trees: the pixel style plans them (pixelArt.js), the cartoon style draws flat shapes
  /** @param {TreeKind} kind @param {RNG} R @param {number} hPx @returns {TreeSprite} */
  makeTree(kind, R, hPx) {
    if (this.pixel) {
      const P = treePlan(kind, R.int(0, 1e9), kind === 'autumn' || !!this.theme.leaves, this.theme.trees === 'bare' || this.theme.trees === 'poplar');
      return Object.assign(pixelTree(P, Math.min(hPx, 160), this.sunDir),
        { plan: P });
    }
    return cartoonTree(this.sunDir, kind, R, hPx);
  }

  // The pixel style redraws a tree for the size it is seen at, in bands (pixelArt.js), and puts
  // it down on whole art pixels: a pixel tree is never smoothly scaled. A tree taller than the
  // view is drawn at half that and put down in 2x2 blocks, and its trunk is drawn again over it
  // at full detail (trunkRects).
  /** @param {TreeSprite} spr @param {number} hArt */
  pxTree(spr, hArt, band = 0) {
    if (!spr.plan) return spr;
    const b = band || treeBand(hArt), m = (spr.bands ??= new Map()), have = m.get(b);
    if (have) { /** @type {any} */ (have).seen = this.frameNo; return have; }
    // the nearest band drawn so far, a bigger one rather than a much smaller one
    let best = spr, bs = 1e9;
    for (const [k, v] of m) {
      const d = Math.abs(Math.log(k / b)) * (k < b ? 2 : 1);
      [best, bs] = d < bs ? [v, d] : [best, bs];
    }
    // Redraws: one a frame, more while they've taken under 3 ms, and one more a frame for a tree
    // that has nothing near its size yet (a near tree is never left waiting behind the small far
    // ones, which come first).
    if (this.treeAt !== this.frameNo) { this.treeAt = this.frameNo; this.treeMs = -1; this.treeBig = false; }
    const cap = this.timeScale >= 8 ? 1.5 : 3;
    const close = this.timeScale >= 8 ? 0.85 : 0.6;
    if (this.treeMs >= cap && (bs <= close || this.treeBig)) return best;
    if (this.treeMs >= cap) this.treeBig = true;
    const t0 = performance.now();
    /** @type {PixelPeople} */ (this.pp).n += b > 120 ? 2 : 1;
    const c = this.bandTree(spr, b);
    this.treeMs = Math.max(0, this.treeMs) + performance.now() - t0;
    return c;
  }
  /** how many pixels of the picture wide each of a tree's own is, h pixels tall: one, and in the side view where people are made of squares, squares of its own (dots), or its
   * bark and leaves were a gray noise beside them; and two for one far taller than the picture @param {number} h */
  treeSize(h) { return Math.max(this.view === 'side' ? this.dots : 1, h > (this.art?.height ?? 0) * 1.4 ? 2 : 1); }
  /** a tree drawn for size band b, and kept @param {TreeSprite} spr @param {number} b */
  bandTree(spr, b) {
    // all the trees' redrawn sizes together are kept to about 16 million pixels: the ones not seen for longest go first (all of them at once, as it was, went
    // with those in the picture among them, and on a big screen that was every few frames: each tree went coarse and fine again)
    if (this.treePx > 16e6) {
      for (const over of [240, 30]) {
        if (this.treePx <= 12e6) break;
        for (const o of this.treeMaps) for (const [k, v] of o) if (this.frameNo - (/** @type {any} */ (v).seen ?? 0) > over) { o.delete(k); this.treePx -= v.width * v.height; }
      }
    }
    const m = (spr.bands ??= new Map()), c = pixelTree(/** @type {TreePlan} */ (spr.plan), b, this.sunDir);
    m.set(b, c); /** @type {any} */ (c).seen = this.frameNo; this.treeMaps.add(m); this.treePx += c.width * c.height;
    return c;
  }
  /**
   * How a tree is drawn in the pixel style, x, yb its foot and hCss its height (css pixels): its drawing (c, put at
   * x, y, w, h) and the rectangles of a big trunk drawn again at the art resolution (x, y, w, h, color), all in css
   * pixels; null for none. @param {TreeSprite} spr @param {number} x @param {number} yb @param {number} hCss
   * @param {object | null} [who] the tree, for it to keep its drawing
   * @returns {{ c: HTMLCanvasElement | null, x: number, y: number, w: number, h: number,
   *   rects: [number, number, number, number, string][] } | null}
   */
  pxTreeOps(spr, x, yb, hCss, who = null) {
    const a = this.dpr, hA = hCss * a, H = this.art?.height ?? 0, P = spr.plan;
    /** @type {[number, number, number, number, string][]} */ const rects = [];
    /** @param {number} cx the trunk's middle (art pixels) */
    const trunk = (cx) => {
      if (!P) return;
      for (const [rx, ry, rw, rh, col] of /** @type {[number, number, number, number, string][]} */ (trunkRects(P, cx,
          yb * a, hA, this.sunDir))) rects.push([rx / a, ry / a, rw / a, rh / a, col]);
    };
    // a tree the lens is all but inside: its crown is far above the picture, and only the trunk shows, drawn at the
    // art resolution (not drawn at all, it vanished as it passed; its drawing scaled on up was a wall of flickering
    // blocks: tools/inspect.cjs)
    if (hA > 3.2 * H) {
      if (!P) return null;
      trunk(P.kind === 'conifer' ? x * a : x * a + (P.cx - 0.5) * hA);
      return { c: null, x: 0, y: 0, w: 0, h: 0, rects };
    }
    const hD = hA;
    // which drawing of it (its size band, and drawn at half the art's resolution or not): a tree whose size sat on
    // the line between two swapped from one to the other and back frame by frame as the camera bobbed (a patch of
    // the picture flickering), so a tree `who` keeps the one it had until it's well past the line
    /** @type {{ s: number, b: number } | undefined} */ const was = who ? /** @type {any} */ (who).__px : undefined;
    let s = this.treeSize(hD);
    if (was && was.s !== s && hD > H * 1.3 && hD < H * 1.5) s = was.s;
    let b = treeBand(hD / s);
    if (was && was.s === s && Math.abs(Math.log((hD / s) / was.b)) < 0.14) b = was.b;
    if (who) /** @type {any} */ (who).__px = { s, b };
    const c = this.pxTree(spr, hD / s, b);
    // the exact size every frame: a tree that snapped to its drawn size grew in steps as it neared
    const k = hA / c.height, dw = Math.round(c.width * k), dh = Math.round(c.height * k);
    const left = Math.round(x * a - dw / 2);
    // a trunk that big is drawn again at the art resolution: bark, a lit edge, a shadow side
    if (s > 1 && P && hD > H * 1.3) trunk(left + (P.kind === 'conifer' ? c.width / 2 : (P.cx - 0.5) * c.height + c.width / 2) * k);
    return { c, x: left / a, y: (Math.round(yb * a) - dh) / a, w: dw / a, h: dh / a, rects };
  }
  /** @param {Ctx} ctx @param {TreeSprite} spr @param {number} x @param {number} yb @param {number} hCss
   * @param {object | null} [who] the tree, for it to keep its drawing @param {number} [top] nothing of it above this shows */
  drawPxTree(ctx, spr, x, yb, hCss, who = null, top = -Infinity) {
    const o = this.pxTreeOps(spr, x, yb, hCss, who);
    if (!o) return;
    if (this.treeSink) { this.treeSink(o, ctx.globalAlpha); return; } // (the behind view's 3D trees)
    const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    if (o.c && o.y < top) {
      const n = Math.floor((top - o.y) * this.dpr) / this.dpr, k = o.c.height / o.h;
      if (n < o.h) ctx.drawImage(o.c, 0, n * k, o.c.width, (o.h - n) * k, o.x, o.y + n, o.w, o.h - n);
    } else if (o.c) ctx.drawImage(o.c, o.x, o.y, o.w, o.h);
    for (const [rx, ry, rw, rh, col] of o.rects) {
      if (ctx.fillStyle !== col) ctx.fillStyle = col;
      ctx.fillRect(rx, ry, rw, rh);
    }
    ctx.imageSmoothingEnabled = sm;
  }

  // The rows at the bottom an opaque panel covers (hideBottom, CSS pixels: the race screen's
  // console) aren't drawn: a clip to the rest, ending on a whole art pixel so no pixel that shows
  // is cut. True if it clipped (restore after).
  /** @param {Ctx} ctx */
  hideClip(ctx) {
    const y = Math.ceil((this.H - this.hideBottom) * this.dpr + 1) / this.dpr;
    this.clipRow = this.hideBottom <= 0 || y >= this.H ? Infinity : Math.round(y * this.dpr);
    if (this.clipRow === Infinity) return false;
    // (to the last column's far side where a clip cuts hard: that column, partly on the page, was left as an old picture had it)
    const w = this.opts.hardClip ? Math.ceil(this.W * this.dpr) / this.dpr : this.W;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, y); ctx.clip();
    return true;
  }

  // While the start sheet hides the race: what the first frame needs is made a piece a call
  // (on a phone that's most of a second in all), so the sheet shows at once. True when done.
  warmUp(cap = 24) {
    if (!this.hasRace) return true;
    const tLut = performance.now();
    let lut = !this.gq || this.gq.built;
    while (!lut && this.gq) {
      lut = this.gq.buildStep();
      if (performance.now() - tLut >= Math.min(cap, this.view === 'chase' ? 8 : 12)) break;
    }
    // (the palette pass run once on the GPU as soon as its table is made, unseen: its first run, its shaders made ready
    // and the table sent up, was a good part of the first frame)
    if (lut && this.gq && !this.gq.pre && this.art && this.pp && this.quant) this.gq.warm(this.art);
    // (the 3D view's course alongside the palette's table: its meshes are mostly made on a worker meanwhile)
    if (this.view === 'chase') {
      const ch = this.ensureChase();
      if (this._backC === undefined) { this.backChaseStep(); return false; }
      if (this._backC === null && !this._back) { this.backSideStep(); return false; } // (then it shows the side view's)
      // (its code still on its way: it comes once the page is let go, so no spinning on it. A film spun for 20 s and 4 GB, and Chrome stopped it)
      if (!ch) { if (lut) waitOff(); return false; }
      if (!ch.warmUp(cap) || !lut) return false;
      if (this.landOnly) return true;
      if (ONE_GL && this.art) this.oneMade()?.show(this.art); // (run once unseen, as the usual pass is)
      return true;
    }
    if (!lut) return false;
    if (this.sideDone) return true;
    // the side view's layers a few milliseconds a call (all at once they were half a second of a frozen page)
    const q = (this._sq ??= this.sidePieces()), t0 = performance.now();
    while (performance.now() - t0 < Math.min(cap, 16)) {
      const f = q[0];
      if (!f) { this._sq = undefined; this.sideLayers(); return true; }
      if (f() !== false) q.shift();
    }
    return false;
  }

  // the palette pass done in the 3D ground's own WebGL context, a trial (oneGL.js)
  /** it, made if it can be @returns {OneGL | null} */
  oneMade() {
    const g = this.chase?.glv, q = this.gq;
    if (g?.lost !== false || g.softGL || !q?.gl2 || q.lost || !q.built || this.opts.shared || !this.pixel || this.pp?.layer) return null;
    if (g.one && g.one.from === q) return g.one;
    g.one = null;
    try { g.one = new OneGL(g, q); g.one.tables(this.lastCol(), this.flatWeather() ?? []); } catch (e) { console.warn('one WebGL context unavailable', e); }
    return g.one;
  }
  /** how much of the last column of art pixels is on the page: 0 if all of it */
  lastCol() { const w = (this.W * this.dpr) % 1; return w < 1e-6 || w > 1 - 1e-6 ? 0 : w; }
  /** whether this frame's palette pass is done there, its sprites and all it needs being ready but for them: the ground is
   * drawn (ChaseView.glItems). Why not, if not, is left in this.oneWay for the speed report. */
  oneGo() {
    if (!ONE_GL) return false;
    const one = this.oneMade(), tints = one ? this.flatWeather() : null;
    if (!one) this.oneWay = this.opts.shared ? 'split screen' : 'not to be had here';
    else if (!tints) this.oneWay = 'weather';
    // (with nothing of the page covered its last column and row are drawn another way: not worth its own table)
    else if (this.clipRow === Infinity && (this.lastCol() > 0 || (this.H * this.dpr) % 1 > 1e-6)) this.oneWay = 'page not whole art pixels';
    else {
      one.tables(this.lastCol(), tints);
      this.oneWay = 'one'; one.clip = Math.min(this.clipRow, one.g.cv.height);
      return true;
    }
    return false;
  }

  /**
   * The other view asked for by a press: shown once it is ready, a few frames on, the one on show going on meanwhile. (All its
   * pictures in its first frame were a tenth of a second of a still page, and a behind view not yet made at all a third of one.)
   * @param {'side' | 'chase'} v
   */
  turnTo(v) {
    // (a side view shown before in this race has little new to make)
    const wait = v !== this.view && this.hasRace && !this.opts.shared && !this.opts.sideOnly && !this.opts.away && (v === 'chase' || !this.sideShown);
    this.chase?.notComing?.(); this._su = undefined;
    this.turning = wait ? TURN_FRAMES : 0; this.building = wait ? BUILD_FRAMES : 0; this.turned = false;
    if (!wait) this.view = v;
  }
  /** the view on show, or on its way (turnTo) */
  get viewNext() { return ((/** @type {number} */ (this.turning)) > 0) === (this.view === 'side') ? 'chase' : 'side'; }
  /** a frame nearer the view that is on its way: made, if it isn't yet, then its pictures for where the race is now */
  turn() {
    const v = this.viewNext, t0 = performance.now(), ch = this.chase;
    if (--(/** @type {number} */ (this.building)) > 0 && !(v === 'side' ? this.sideDone : ch?.glWarm)) {
      if (v === 'side') this.sidePiece(); else this.ensureChase()?.warmUp();
      return;
    }
    this.building = 0;
    if (this.turned) { this.turned = false; this.turning = 0; this.view = v; return; }
    // (who stands on which art pixel, worked out apart: those on show stay where they are)
    const st = this.steady; let ok = true;
    this.steady = (this.steadyOff ??= new SteadyPeople());
    try { ok = v === 'side' ? this.sideUnseen(t0, TURN_MS) : ch?.coming(t0, TURN_MS) ?? true; } finally { this.steady = st; }
    // (shown the next frame: its first is the longest, with no more of this in it)
    if (ok || --(/** @type {number} */ (this.turning)) <= 1) { this.turned = true; ch?.notComing(); this._su = undefined; }
    this.pp?.fresher();
  }
  /** a piece more of the side view's layers, of those begun before if any were */
  sidePiece() {
    const q = this.pwQ?.length ? this.pwQ : (this._sq ??= this.sidePieces()), f = q[0];
    if (!f) { this._sq = undefined; this.sideLayers(); } else if (f() !== false) q.shift();
  }
  /**
   * The side view drawn on a canvas nobody sees, where the race is now, as much as fits a few milliseconds from t0: true once all of
   * it is. What it changes of the scene is put back. @param {number} t0 @param {number} ms
   */
  sideUnseen(t0, ms) {
    const o = /** @type {any} */ (this), was = SIDE_STATE.map((k) => o[k]);
    let done;
    this.unseen = true;
    try {
      const x = this.unseenOn ??= this.canvas(this.W, this.H)[1];
      this.dtLast = 0;
      const [s0, s1] = this.camera(1), Hv = this.H - this.insetBottom, f = this.follow ?? this.race.player ?? this.race.leader;
      this.sub = [0, 0]; this.baseY = Hv * (this.course.track ? 0.9 : 0.84); this.horizonY = Hv * 0.37;
      this.steady.hold(this.pixel ? { x: this.sx(f.s), y: this.ly(f.s, f.dep ?? 0) } : null, this.dpr);
      if (this.pixel) x.imageSmoothingEnabled = false;
      const g = (this._su ??= sideDrawn(this, [x, x], s0, s1, 0, true));
      do { this.pp?.fresher(); done = !!g.next().done; } while (!done && performance.now() - t0 < ms);
    } catch (e) { console.warn(e); done = true; }
    this.unseen = false;
    SIDE_STATE.forEach((k, i) => { o[k] = was[i]; });
    return done;
  }

  // ---------------------------------------------------------------- frame
  /** @param {number} dt */
  frame(dt) {
    dt = Math.max(0, dt); // never a step back in time
    this.dtLast = dt;
    this.far.rows = 0;
    if (!this.hasRace) return;
    if (ONE_GL) this.oneWay = this.view === 'chase' ? 'no 3D picture' : 'side view';
    this.time += dt;
    this.frameNo++;
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.pixel) ctx.imageSmoothingEnabled = false;
    this.pp?.tick();
    if ((/** @type {number} */ (this.turning)) > 0) this.turn(); else this.prewarm();
    this.easeLanes(dt);
    if (this.view === 'chase') {
      const ch = this.ensureChase();
      if (!ch) {
        ctx.fillStyle = this.theme.back ?? '#55684f'; ctx.fillRect(0, 0, this.W, this.H);
        this.finish(ctx, 0, 0, dt);
        return;
      }
      this.ppm ||= this.basePpm;
      const hid = this.hideClip(ctx);
      this.sub = [0, 0];
      ch.frame(ctx, dt);
      if (this.oneWay !== 'one') this.drawWeather(ctx, dt); // (there's none but flat tints, then, and they're put on there)
      this.staged?.draw(ctx, dt);
      if (hid) ctx.restore();
      ch.unsnap();
      this.finish(ctx, ch.s0 ?? 0, ch.s1 ?? 0, dt);
      return;
    }
    this.sideLayers();
    this.sideShown = true; this.unseenOn = undefined;
    const [s0, s1] = this.camera(dt);
    this.steady.hold(null, 1);
    // the pixel style scrolls in whole art pixels, like a pixel-art game: the camera is drawn
    // from a copy snapped to the art grid, and eases on from where it really is
    const camRaw = this.camS, elevRaw = this.camElev;
    this.sub = [0, 0];
    if (this.pixel) {
      const q = this.ppm * dpr, qe = this.ppm * this.ex * dpr;
      this.camS = Math.round(camRaw * q) / q; this.camElev = Math.round(elevRaw * qe) / qe;
      // (how far the land has gone down the picture, in whole art pixels: what is dotted on it goes with it)
      this.landY += Math.round((this.camElev - this.landWas) * qe); this.landWas = this.camElev;
      // ...and the finished picture is put on screen that fraction of an art pixel over, so the
      // whole scene glides at screen pixels instead of ticking along in steps of three
      this.sub = [(this.camS - camRaw) * this.ppm * this.devDpr, (elevRaw - this.camElev) * this.ppm * this.ex * this.devDpr];
    }
    const Hv = this.H - this.insetBottom;
    this.baseY = Hv * (this.course.track ? 0.9 : 0.84);
    this.horizonY = Hv * 0.37;
    if (this.skyFor !== Hv) {
      this.skyFor = Hv;
      const sky = ctx.createLinearGradient(0, 0, 0, this.horizonY + Hv * 0.1);
      sky.addColorStop(0, this.theme.sky[0]); sky.addColorStop(1, this.theme.sky[1]);
      this.skyGrad = sky;
    }
    if (this.pixel) {
      const f = this.follow ?? this.race.player ?? this.race.leader;
      this.steady.hold({ x: this.sx(f.s), y: this.ly(f.s, f.dep ?? 0) }, dpr);
    }
    const F = this.pixel && this.art && (this.sub[0] || this.sub[1] || this.steady.x || this.steady.y) ? this.far : null;
    const near = F && this.art ? F.begin(this.art, (c) => this.artCtx(c), dpr) : ctx;
    const hid = this.hideClip(ctx);
    if (F) this.hideClip(near);
    drawSide(this, [ctx, near], s0, s1, dt);
    this.updateParticles(near, dt);
    if (F) { // (put on whole: clipped as it was drawn already, and a column the clip cuts would be cut twice)
      if (hid) { near.restore(); ctx.restore(); }
      F.end(ctx, (this.farTreeBase + 4) * dpr + 1);
      if (hid) this.hideClip(ctx);
    }
    this.drawWeather(ctx, dt);
    if (hid) ctx.restore();
    this.camS = camRaw; this.camElev = elevRaw;
    this.finish(ctx, s0, s1, dt);
  }

  // A displayed lane that eases toward the simulated one (both cameras use it), so jostling in
  // the pack reads as drifting rather than shaking. It never snaps mid-race: a big gap closes
  // quickly but visibly. With a split screen, once a frame for all the views.
  /** @param {number} dt */
  easeLanes(dt) {
    const ease = Math.min(1, dt * 7), sh = this.opts.shared, tr = this.track;
    if (sh) { sh.skipLanes = sh.laneT === sh.tick; sh.laneT = sh.tick; }
    if (sh?.skipLanes) return;
    for (const r of this.race.runners) {
      if (r.vl == null || this.race.t < 0.05) { r.vl = r.l; continue; }
      const d = r.l - r.vl, ad = Math.abs(d);
      r.vl += ad > 1.5 ? Math.sign(d) * Math.max(ad * ease, Math.min(ad, 9 * dt)) : d * ease;
      // never draw anyone outside the tapes, however the easing lags a narrowing trail
      const wv = tr.widthAt(clamp(r.s, 0, tr.D));
      r.vl = clamp(r.vl, Math.min(0.2, wv / 2), Math.max(wv - 0.2, wv / 2));
    }
  }

  /** the side view's camera: zoom, scale, where it looks and how much it stretches the hills.
   * Returns the stretch of course in view. @param {number} dt @returns {[number, number]} */
  camera(dt) {
    const { W, H, track } = this, f = this.follow ?? this.race.player ?? this.race.leader;
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 2.5);
    const ppm = (this.ppm = this.basePpm * this.zoom);
    this.dpm = ppm * (this.course.track ? this.race.sprint ? 0.54 : 0.3 : 0.42); // a flatter look across a flat track
    const tgt = this.fixedS ?? f.s + (W * 0.12) / ppm;
    // the camera eases in race time, so at 16x it trails the runner by the same meters as at 1x
    const k = 1 - Math.exp(-dt * (Math.abs(tgt - this.camS) > 120 ? 30 : 5) * Math.max(1, this.timeScale));
    this.camS += (tgt - this.camS) * k;
    const s0 = this.camS - W / 2 / ppm - 4, s1 = this.camS + W / 2 / ppm + 4;
    let lo = Infinity, hi = -Infinity;
    for (let s = s0; s <= s1; s += 4) { const e = track.elevAt(clamp(s, 0, track.D)); lo = Math.min(lo, e);
      hi = Math.max(hi, e); }
    const exT = clamp((H * 0.42) / ((hi - lo) * ppm + 1), 1.0, 2.6); // hills are exaggerated, so they read as hills
    this.ex += (exT - this.ex) * (this.exSnap ? 1 : Math.min(1, dt * 2));
    this.exSnap = false;
    this.camElev += (track.elevAt(clamp(this.camS, 0, track.D)) - this.camElev) * (1 - Math.exp(-dt * 4 * Math.max(1,
      this.timeScale)));
    return [s0, s1];
  }

  /** a low sun's or a night's light over this frame, done with its palette pass (none: null) */
  look() {
    return lookOf(this, this.skyLine());
  }
  /** the horizon, down the picture */
  skyLine() {
    const v = this.view === 'chase' ? this.chase : null;
    return v ? v.cyS - v.F * Math.tan(v.pitch) : this.horizonY + (this.H - this.insetBottom) * 0.06;
  }
  // the end of a frame: a light leak, the labels, a vignette and grain; or, in the pixel
  // style, the art pixels snapped to the palette and put on screen, then the labels sharp
  /** @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} dt */
  finish(ctx, s0, s1, dt) {
    const { W, H, art, pp, quant } = this;
    // (none of it is sky from in a hall: its walls were of two colors, with a line across them at the horizon)
    if (quant) quant.skyTo = this.view === 'chase' && hallIn(this.track.features, this.chase?.cs ?? 0, 13) > 0.5 ? 0 : Math.round(this.skyLine() * this.dpr);
    if (this.gq?.lost) { this.gq = null; if (/** @type {SharedGq | undefined} */ (this.opts.shared)?.gq) /** @type {SharedGq} */ (this.opts.shared).gq = null; } // (its context lost: done below instead)
    if (art && pp && quant && this.gq) { // the palette pass + optional fine-pixel runners on GPU (gpuQuant.js)
      this.gq.look = this.look();
      const L = pp.layer, hasFine = !!(L && L.recs.length), g3 = this.chase?.glv, one = g3?.one;
      if (one?.owed && this.view === 'chase') { // (all but the art canvas is there already: oneGL.js)
        const out = this.out, A = this.artPx;
        one.gq.look = this.gq.look; one.show(art);
        out.setTransform(1, 0, 0, 1, 0, 0); out.imageSmoothingEnabled = false;
        this.blit(out, one.g.cv, art.width * A, art.height * A);
        glows(this, out);
        out.setTransform(this.devDpr, 0, 0, this.devDpr, 0, 0);
        this.drawLabels(out, s0, s1, dt);
        return;
      }
      if (!hasFine) {
        const out = this.out, A = this.artPx, g = this.gq.render(art);
        out.setTransform(1, 0, 0, 1, 0, 0); out.imageSmoothingEnabled = false;
        this.blit(out, g, art.width * A, art.height * A);
        glows(this, out);
        out.setTransform(this.devDpr, 0, 0, this.devDpr, 0, 0);
        this.drawLabels(out, s0, s1, dt);
        return;
      }
      if (this.gq.gl2 && L.recs.every((r) => r.alpha >= 1)) {
        const out = this.out, A = this.artPx, g = this.gq.renderWithFine(art, L);
        out.setTransform(1, 0, 0, 1, 0, 0); out.imageSmoothingEnabled = false;
        this.blit(out, g, art.width * A, art.height * A);
        glows(this, out);
        out.setTransform(this.devDpr, 0, 0, this.devDpr, 0, 0);
        this.drawLabels(out, s0, s1, dt);
        return;
      }
    }
    if (art && pp && quant) {
      // (the rows the page covers left as they are: a quarter of the picture under a laptop's console. Two more than show, for the
      // edges to be found in the last of those as they were; people on a finer grid want them all)
      const img = ctx.getImageData(0, 0, art.width, pp.layer ? art.height : Math.min(art.height, this.clipRow + 2));
      // the dither pattern moves with the ground in the side view, so it doesn't crawl
      const ox = this.view === 'chase' ? 0 : Math.round(this.camS * this.ppm * this.dpr);
      pp.look(img); // where people still show, before the palette pass
      snapEdges(img); // crisp edges, no fringe of in-between colors
      quant.apply(img, ox & 3, 0);
      const sun = this.look();
      if (sun) lookOver(img, sun);
      ctx.putImageData(img, 0, 0);
      const out = this.out, A = this.artPx;
      out.setTransform(1, 0, 0, 1, 0, 0); out.imageSmoothingEnabled = false;
      this.blit(out, art, art.width * A, art.height * A, img);
      pp.compose(out, img, A, Math.round(this.sub[0]), Math.round(this.sub[1])); // the people, on their finer grid
      glows(this, out);
      out.setTransform(this.devDpr, 0, 0, this.devDpr, 0, 0);
      this.drawLabels(out, s0, s1, dt);
      return;
    }
    if (this.gfx === 'real' && !this.course.indoor) lightLeak(ctx, W, H, this.theme.sun[0] * W);
    this.drawLabels(ctx, s0, s1, dt);
    ctx.drawImage(this.vignette, 0, 0, W, H);
    if (this.grain) { ctx.fillStyle = this.grain; ctx.fillRect(0, 0, W, H); }
  }

  /**
   * The art canvas on screen, moved by the camera's fraction of an art pixel (this.sub, whole device
   * pixels), with its edge rows stretched over the sliver that uncovers. The far country isn't moved (farStill.js): what shows
   * of it goes on where it is, and what is in front of it over that.
   * @param {Ctx} out @param {HTMLCanvasElement} img @param {number} w @param {number} h
   * @param {ImageData} [px] its pixels, if they are at hand */
  blit(out, img, w, h, px) {
    const dx = Math.round(this.sub[0]), dy = Math.round(this.sub[1]), F = this.far, A = this.artPx, R = F.rows;
    const o = { dx, dy, w, h, A, sub: this.sub, css: this.devDpr, end: this.clipRow, px };
    if (!R || img.width !== F.near?.width || (!dx && !dy && !this.steady.n)) {
      over(out, img, [dx, dy], { r0: 0, n: img.height, w, h });
      if (out === this.out) this.steady.blit(out, img, o);
      this.took = performance.now() - this.drawnFrom;
      return;
    }
    F.cut(img, px);
    const front = /** @type {HTMLCanvasElement} */ (F.front), back = /** @type {HTMLCanvasElement} */ (F.back);
    if (R < img.height) over(out, img, [dx, dy], { r0: R, n: img.height - R, w, h });
    out.drawImage(back, 0, 0, w, R * A);
    over(out, front, [dx, dy], { r0: 0, n: R, w, h: R * A, whole: false });
    this.steady.blit(out, img, o);
    this.took = performance.now() - this.drawnFrom;
  }

  // ---------------------------------------------------------------- projection
  /** @param {number} s */
  sx(s) { return this.W / 2 + (s - this.camS) * this.ppm; }
  /** @param {number} s */
  gy(s) { return this.baseY - (this.track.elevAt(clamp(s, 0, this.track.D)) - this.camElev) * this.ppm * this.ex; }
  // squeeze very wide fields so the far tape stays below the tree line
  /** @param {number} s @param {number} l */
  vd(s, l) {
    const w = this.track.widthAt(clamp(s, 0, this.track.D)), lim = this.topDepth - 3;
    if (w <= lim) return l;
    return l <= w ? (l * lim) / w : lim + (l - w) * 0.5;
  }
  /** @param {number} s @param {number} l */
  ly(s, l) { return this.gy(s) - this.vd(s, l) * this.dpm - (this.geom?.bank ? this.bankY(s, l) : 0); }
  /** Across the picture, of a place beyond the course: the farther back the slower it goes by, down to the field's far edge, which keeps
   * pace with what stands there (it all went by as fast as the course, and slid along under the trees behind it). @param {number} s @param {number} l */
  px(s, l) {
    if (this.course.track) return this.sx(s);
    const a = this.vd(s, this.track.widthAt(clamp(s, 0, this.track.D))) + 0.5, d = this.vd(s, l), room = this.topDepth - a;
    if (d <= a) return this.sx(s);
    return this.W / 2 + (s - this.camS) * this.ppm * (1 - (1 - FAR_PACE) * Math.min(1, room / 6) * Math.min(1.2, (d - a) / Math.max(1, room)));
  }
  /** and how much farther each way that shows of the course's length, m */
  get wide() { return this.course.track ? 0 : this.W / 2 / this.ppm * (1 / FAR_PACE - 1) + 2; }
  /** @param {number} l */
  depthScale(l) { return clamp(1 - l * 0.009, 0.6, 1.12); }
  /** where on the lap race position s is @param {number} s */
  lapAt(s) { const L = this.geom?.lap ?? 400; return (((this.track.offset + s) % L) + L) % L; }
  // On a banked bend the track rises to the outside. The camera is outside the near track, so
  // its outer edge (depth 0, nearest) lifts toward the camera and the curb stays on the floor
  // with the infield: the surface tilts away, and its outer face shows as a wall below it. The
  // far side of the oval, across the infield, tilts toward the camera: its outer edge (the
  // top of its band) rises, so a far bend reads as a raised band. This camera looks down at
  // a shallow angle (depth is drawn at 0.3 of height), from which a bank at its true height
  // would squash the near lanes to a sliver, so heights are drawn at BANK_SIDE of life.
  /** @param {number} s @param {number} l */
  bankY(s, l) {
    const g = this.geom, w = this.track.widthAt(clamp(s, 0, this.track.D));
    if (!g) return 0;
    if (l <= w) return bankLift(g, this.lapAt(s), w - l) * this.ppm * BANK_SIDE;
    const f0 = this.topDepth - 3.6, f1 = this.topDepth - 1.0; // the far side's band (trackScenery.js)
    if (!(f0 > w + 2) || l < f0) return 0;
    // smaller, across the infield
    return bankLift(g, acrossOn(g, this.lapAt(s)),
      ((l - f0) / (f1 - f0)) * trackWidth(g)) * this.ppm * BANK_SIDE * 0.75;
  }

  /** @param {number} s */
  inWoods(s) { const i = this.track.idx(s), W = this.side?.stand; return W ? W.at[i] === 1 : this.track.terr[i] === 'woods'; }
  /** on a bridge, or in a barn: no tape, fan or grass beside the way there @param {number} s @param {number} [pad] */
  onBridge(s, pad = 0) {
    return this.track.features.some((f) => (f.type === 'bridge' ? Math.abs(s - f.at) < (f.len ?? 0) / 2 + pad : f.type === 'barn' && s > f.at - pad && s < f.at + (f.len ?? 0) + pad));
  }

  /** whether meter s is on a roof the course runs over (nothing grows on the glass front below) @param {number} s */
  onRoof(s) {
    return this.track.features.some((f) => f.type === 'roof' && s >= f.at && s < f.at + (f.len ?? 0));
  }

  /** the spectator standing at meter m: the same one each time, kept while the weather and the race are (worked out again
   * every frame, a crowd of them was a good part of its garbage) @param {number} m @returns {Fan} */
  fan(m) {
    let K = this._fans;
    if (!K || K.cold !== this.cold || K.wet !== this.wet || K.race !== this.race) K = this._fans = { cold: this.cold, wet: this.wet, race: this.race, M: new Map() };
    let f = K.M.get(m);
    if (!f) { if (K.M.size > 6000) K.M.clear(); K.M.set(m, (f = this.fanNew(m))); }
    return f;
  }
  /** @type {{ cold: any, wet: any, race: any, M: Map<number, Fan> } | undefined} */ _fans;
  /** fan(), worked out @param {number} m @returns {Fan} */
  fanNew(m) {
    // one in a few hundred wears nothing but a sign
    if (H1(m, 41) < 0.004) return { h: 1.72 + H1(m, 24) * 0.15, coat: '#c9a46a', pants: '#c9a46a', skin:
      ['#f1c9a5', '#d19a6e', '#8d5a3b', '#e5b48f', '#5a3624'][Math.floor(H1(m, 27) * 5)], hat: null, umbrella: null,
      cheer: 0, seed: m, build: 1, flag: null, sign: true };
    return {
      h: 1.6 + H1(m, 24) * 0.25,
      coat: COATS[Math.floor(H1(m, 25) * COATS.length)],
      pants: H1(m, 26) < 0.6 ? '#2a2d33' : '#4a5160',
      skin: ['#f1c9a5', '#d19a6e', '#8d5a3b', '#e5b48f', '#5a3624'][Math.floor(H1(m, 27) * 5)],
      hat: this.cold && H1(m, 28) < 0.6 ? COATS[Math.floor(H1(m, 29) * COATS.length)] : null,
      umbrella: this.wet && H1(m, 30) < 0.35 ? ['#1d3557', '#e63946', '#2a9d8f', '#f1faee', '#111'][Math.floor(H1(m,
        33) * 5)] : null,
      cheer: H1(m, 34), seed: m,
      build: [0.86, 1, 1, 1.1, 1.22][Math.floor(H1(m, 35) * 5)], // slight to stocky
      flag: H1(m, 36) < 0.07 ? this.fanFlag(m) : null, // a small flag in club colors
    };
  }
  /** @param {number} m */
  fanFlag(m) {
    const teams = Object.values(this.race.teams).filter((t) => t.colors[0]);
    return teams[Math.floor(H1(m, 37) * teams.length)]?.colors ?? null;
  }

  // a runner's stride moves on by d, once a frame however many views draw them (opts.shared)
  /** @param {SceneRunner | import('../sim/relay.js').Figure} r @param {number} d */
  stride(r, d) {
    const sh = this.opts.shared;
    if (sh) { if (r._stT === sh.tick) return; r._stT = sh.tick; }
    if (!('tp' in r && r.tp)) r.phase += d; // (a sprinter's is their own: sim/sprintRace.js)
  }

  // ---------------------------------------------------------------- particles and weather
  /** @param {'mud' | 'splash' | 'breath'} kind @param {import('./sceneTypes.js').Drawn} r @param {number} n */
  emit(kind, r, n) {
    if (this.parts.length > 400) return;
    const l = r.dep ?? 0, rnd = Math.random;
    for (let i = 0; i < n; i++) {
      switch (kind) {
        case 'mud': this.parts.push({ k: kind, s: r.s - 0.2, l, h: 0.05, vs: -1 - rnd() * 2, vl: (rnd() - 0.5) * 0.6,
          vh: 1.2 + rnd() * 1.6, life: 0.6, c: rnd() < 0.5 ? '#3e2b1d' : '#5a4330', r: 0.04 + rnd() * 0.04 }); break;
        case 'splash': this.parts.push({ k: kind, s: r.s, l, h: 0.05, vs: (rnd() - 0.3) * 2, vl: rnd() - 0.5,
          vh: 1.5 + rnd() * 2, life: 0.5, c: 'rgba(200,210,215,0.8)', r: 0.035 }); break;
        case 'breath': this.parts.push({ k: kind, s: r.s + 0.25, l, h: r.ath.look.height - 0.12, vs: r.v * 0.6, vl: 0,
          vh: 0.15, life: 1.0, c: 'rgba(255,255,255,', r: 0.06 }); break;
      }
    }
  }

  /** mud, splashes, breath and falling leaves @param {Ctx} ctx @param {number} dt */
  updateParticles(ctx, dt) {
    const ppm = this.ppm, sdt = dt * Math.min(this.timeScale, 3);
    this.parts = this.parts.filter((p) => {
      p.life -= dt;
      if (p.life <= 0) return false;
      const fly = p.k !== 'breath';
      p.s += p.vs * sdt; p.l += p.vl * sdt; p.h += p.vh * sdt;
      if (fly) p.vh -= 9.8 * sdt;
      if (p.h < 0 && fly) return false;
      const x = this.sx(p.s), y = this.ly(p.s, p.l) - p.h * ppm * this.depthScale(p.l);
      if (this.press && p.k === 'leaf') { this.press.leaf(ctx, x, y, p); return true; }
      ctx.fillStyle = fly ? p.c : `${p.c}${p.life * 0.35})`;
      ctx.beginPath(); ctx.arc(x, y, fly ? Math.max(1, p.r * ppm) : (p.r + (1 - p.life) * 0.18) * ppm, 0, TAU);
      ctx.fill();
      return true;
    });
    if (this.theme.leaves && Math.random() < dt * 3 && this.parts.length < 400) {
      this.parts.push({ k: 'leaf', s: this.camS + (Math.random() - 0.3) * this.W / ppm, l: Math.random() * 8,
        h: 6 + Math.random() * 4,
        vs: -0.6, vl: 0, vh: -0.9, life: 8, c: AUTUMN[Math.floor(Math.random() * AUTUMN.length)], r: 0.07 });
    }
    for (const p of this.parts) {
      if (p.k !== 'leaf') continue;
      p.vh = -0.9; p.vs = -0.6 + Math.sin(this.time * 2 + p.l) * 0.8;
      if (p.h < 0.02) { p.h = 0.02; p.vs = 0; }
    }
  }

  // Rain, snow, fog and the light. With live weather (weather.js) everything follows the race's
  // weather now; without it (track races), the venue's usual sky.
  /** @param {Ctx} ctx @param {number} dt */
  drawWeather(ctx, dt) {
    const { st, dark, fog, rain, n } = this.sky();
    if (dark > 0.02) { ctx.fillStyle = gloom(dark); this.around(ctx); }
    this.fog(ctx, fog);
    if (this.view === 'chase' && (n > 0 || st?.snowing)) this.dry = this.dryChase();
    if (n > 0) this.rainfall(ctx, dt, n, rain, st);
    // snow and sleet: flakes drifting on the wind
    if (st?.snowing && this.flakes.length) this.snowfall(ctx, dt, st);
    if (this.theme.heat && (!st || st.rain < 0.1)) { ctx.fillStyle = HEAT; this.around(ctx); }
    this.dry = this.under = null;
  }
  /** what the barn keeps off, from behind */
  dryChase() {
    const v = this.chase, list = this.track.features, s = v?.cs ?? 0, f = list.find((q) => q.type === 'barn' && s > q.at - 40 && s < q.at + (q.len ?? 0) + 1);
    if (!v?.cam || !f) return null;
    /** @type {import('./barn.js').Stood[]} */ const on = [];
    for (const r of this.race.runners) if (r._sx != null && r._sy != null && inBarn(list, r.s)) on.push({ x: r._sx, y: r._sy, k: v.F / Math.max(1, r.s - s) });
    return (f.hall ? dryHall : dryBehind)(v, Math.max(v.z(f.at), v.z(f.at + (f.len ?? 0))), on);
  }
  /** the weather over the picture now */
  sky() {
    const wx = this.course.weather, st = this.race.weather?.state();
    // rain: as many streaks as it's raining, slanting with the wind; sleet is half rain
    const rain = st ? st.rain * (RAIN_SHARE[st.kind] ?? 1) : CALM_RAIN[wx] ?? 0;
    return { st, rain, n: Math.min(this.rain.length, Math.round(rain * 420)), fog: st ? st.fog : Number(wx === 'fog'),
      dark: st ? st.dark : Number(this.wet) * 0.2 }; // a darker sky under heavy cloud and rain
  }
  /** the colors drawWeather would lay flat over the whole picture, in order, if that is all it would do; else null */
  flatWeather() {
    const { st, dark, fog, n } = this.sky();
    if (fog > 0.02 || n > 0 || (st?.snowing && this.flakes.length)) return null;
    const T = [];
    if (dark > 0.02) T.push(gloom(dark));
    if (this.theme.heat && (!st || st.rain < 0.1)) T.push(HEAT);
    return T;
  }

  /** @param {Ctx} ctx @param {number} fog */
  fog(ctx, fog) {
    // (none in a hall: from behind it is left at the door, from the side it lies around what is seen of it)
    if (this.view === 'chase') fog *= 1 - hallIn(this.track.features, this.chase?.cs ?? 0);
    if (fog <= 0.02) return;
    const g = ctx.createLinearGradient(0, 0, 0, this.H);
    // behind the runners, fog belongs in the distance: thick at the horizon, none on the nearest runners
    const stops = this.view === 'chase' ? [[0, 0.3], [0.36, 0.38], [0.62, 0.04], [1, 0]] : [[0, 0.25], [0.42, 0.42],
      [1, 0.06]];
    for (const [o, a] of stops) g.addColorStop(o, `rgba(225,225,218,${(a * fog).toFixed(3)})`);
    ctx.fillStyle = g; this.around(ctx);
  }

  /** the whole picture filled, but a hall seen from the side: the air outside is not in it @param {Ctx} ctx */
  around(ctx) {
    const { W, H } = this;
    if (!this.under) { ctx.fillRect(0, 0, W, H); return; }
    const [x, y, w, h, foot] = this.under;
    for (const [a, b, c, d] of [[0, 0, W, y], [0, y + h, W, H], [0, Math.max(0, y), x, y + h], [x + w, Math.max(0, y), W, y + h]]) if (c > a && d > b) ctx.fillRect(a, b, c - a, d - b);
    // (and what ground there is before it)
    if (foot) for (let i = Math.max(0, Math.floor(-x / 8)); i < foot.length && x + i * 8 < W; i++) ctx.fillRect(x + i * 8, y + foot[i], Math.min(8, w - i * 8), h - foot[i]);
  }

  // Rain streaks; in the pixel style each drop a short streak of whole art pixels, slanting a
  // pixel across every few down with the wind, brighter at its head.
  /** @param {Ctx} ctx @param {number} dt @param {number} n @param {number} rain @param {WeatherState | undefined} st */
  rainfall(ctx, dt, n, rain, st) {
    const { W, H, pixel } = this, a = this.dpr, B = new PxBatch(), slant = 0.1 + clamp((st ? st.wind.speed : 3) / 8, 0,
      1) * 0.35;
    const head = rgba('#e6eef6', 0.75), tail = rgba('#b4c2d0', 0.5);
    ctx.strokeStyle = `rgba(210,220,230,${(0.2 + clamp(rain, 0, 1) * 0.3).toFixed(3)})`;
    ctx.lineWidth = rain > 0.55 ? 1.4 : 1;
    ctx.beginPath();
    let i = 0;
    for (const d of this.rain.slice(0, n)) {
      d.y += d.v * dt; d.x -= d.v * slant * dt;
      if (d.y > H) { d.y = -20; d.x = Math.random() * (W + 100); }
      if (d.x < -20) d.x = W + 10;
      if (this.dry?.(d.x, d.y, i++)) continue;
      if (!pixel) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * slant, d.y - d.l); continue; }
      const X = Math.round(d.x * a), Y = Math.round(d.y * a), L = 2 + Math.round(d.l * a * 0.35);
      for (let j = 0; j < L; j++) B.px(X + Math.round(j * slant), Y - j, j ? tail : head);
    }
    if (pixel) B.draw(ctx, a); else ctx.stroke();
    if (!st) { ctx.fillStyle = 'rgba(60,70,80,0.08)'; ctx.fillRect(0, 0, W, H); }
  }
  // Snow and sleet; in the pixel style flakes of one pixel, the bigger ones a little cross.
  /** @param {Ctx} ctx @param {number} dt @param {WeatherState} st */
  snowfall(ctx, dt, st) {
    const { W, H, pixel } = this, a = this.dpr, B = new PxBatch(), grey = '#c8d2de';
    const nf = Math.min(this.flakes.length, Math.round(st.rain * (st.kind === 'snow' ? 380 : 160)));
    ctx.fillStyle = 'rgba(250,252,255,0.85)';
    ctx.beginPath();
    let i = 0;
    for (const f of this.flakes.slice(0, nf)) {
      f.y += f.v * dt; f.x += (Math.sin(this.time * 1.3 + f.p) * 14 - st.wind.speed * 7) * dt;
      if (f.y > H) { f.y = -6; f.x = Math.random() * W; }
      if (f.x < -6) f.x = W + 4; else if (f.x > W + 6) f.x = -4;
      if (this.dry?.(f.x, f.y, i++)) continue;
      if (!pixel) { ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, TAU); continue; }
      const X = Math.round(f.x * a), Y = Math.round(f.y * a);
      B.px(X, Y, '#fafcff');
      if (f.r > 2.9) { B.px(X - 1, Y, grey); B.px(X + 1, Y, grey); B.px(X, Y - 1, grey); B.px(X, Y + 1, grey); }
      else if (f.r > 2.2) B.px(X + 1, Y + 1, grey);
    }
    if (pixel) B.draw(ctx, a); else ctx.fill();
  }

  // ---------------------------------------------------------------- labels
  // More than a handful of people racing (online): your own tag, and those of the few people
  // nearest you on screen and the one the camera follows; tags never pile up more than two high
  /** @param {number} s0 @param {number} s1 @returns {[SceneRunner, TagKind][]} */
  tagged(s0, s1) {
    const race = this.race, many = race.humans.length > 4, rank = this.ranks(s0, s1);
    const leader = race.order.some((r) => r.done) ? null : race.order[0];
    /** @type {[SceneRunner, TagKind][]} */
    const show = [];
    for (const r of race.runners) {
      if (r._sx == null || r.s < s0 || r.s > s1) continue;
      if (this.eyes && this.view === 'chase' && r === (this.follow ?? race.player ?? race.leader)) continue; // (it is through their eyes)
      if (r.isPlayer && (!many || rank.has(r))) show.push([r, 'player']);
      else if (r === this.rival) show.push([r, 'rival']);
      else if (this.highlightTeam && r.teamId === this.highlightTeam) show.push([r, 'team']);
      else if (r === leader || r === this.follow) show.push([r, 'lead']);
    }
    const g = this.ghost;
    if (g && !g.done && g._sx != null && g.s >= s0 && g.s <= s1) show.push([g, 'ghost']);
    /** @param {[SceneRunner, TagKind]} t */
    const order = ([r, k]) => (many ? rank.get(r) ?? 99 : Number(k !== 'player'));
    return show.sort((a, b) => order(a) - order(b) || a[0].idx - b[0].idx);
  }

  /** who gets a tag among many: you (0), the one followed (0.5) and those nearest you on screen
   * @param {number} s0 @param {number} s1 */
  ranks(s0, s1) {
    const race = this.race, me = race.player;
    /** @type {Map<SceneRunner, number>} */
    const rank = new Map();
    if (race.humans.length <= 4) return rank;
    const near = race.humans.filter((r) => r !== me && r._sx != null && r.s >= s0 && r.s <= s1);
    /** @param {SceneRunner} r */
    const dist = (r) => Math.hypot((r._sx ?? 0) - (me?._sx ?? 0), (r._sy ?? 0) - (me?._sy ?? 0));
    if (me?._sx != null) near.sort((a, b) => dist(a) - dist(b));
    near.slice(0, this.W < 600 ? 3 : 5).forEach((r, i) => rank.set(r, i + 1));
    if (me) rank.set(me, 0);
    if (this.follow?.isPlayer && !rank.has(this.follow)) rank.set(this.follow, 0.5);
    return rank;
  }

  /** the ghost's tag is up */ ghostTag = false;
  /** what lies over the picture (the sign, the buttons, the board): left, top, right, bottom, from raceScreen.js
   * @type {number[][]} */ covers = [];
  /**
   * Where a tag goes so what lies over the picture doesn't cover it: just under that, or null if that is well below
   * the runner's head (they are behind it themselves). @param {number} x @param {number} y its middle
   * @param {number} w @param {number} h @param {number} head the runner's head
   */
  clearOf(x, y, w, h, head) {
    for (let k = 0; k < 3; k++) {
      const c = this.covers.find((q) => x + w / 2 > q[0] && x - w / 2 < q[2] && y + h / 2 > q[1] && y - h / 2 < q[3]);
      if (!c) return y;
      y = c[3] + h / 2 + 2;
      if (y > head + h) return null;
    }
    return null;
  }
  /** @param {SceneRunner} r @param {number} off @param {number} ease */
  glide(r, off, ease) {
    const o = this.tagLo.get(r), v = o?.seen === this.frameNo - 1 ? o.v + (off - o.v) * ease : off;
    this.tagLo.set(r, { v, seen: this.frameNo });
    return v;
  }

  /** one name tag: its middle, its size and where it points @param {Ctx} ctx @param {string} name @param {number[]} at @param {string[]} colors */
  tagAt(ctx, name, [bx, y, tw, th, px], [bg, fg]) {
    ctx.fillStyle = bg; roundRect(ctx, bx - tw / 2, y - th / 2, tw, th, 3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(px - 4, y + th / 2); ctx.lineTo(px + 4, y + th / 2); ctx.lineTo(px, y + th / 2 + 5);
    ctx.fill();
    ctx.fillStyle = fg; ctx.fillText(name, bx, y + 1);
  }
  /** the name tags over the runners @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} [dt] */
  drawLabels(ctx, s0, s1, dt = 0.016) {
    if (this.fly != null) return; // (the course looked over: nobody is racing yet)
    if (this.staged) { this.staged.tag(ctx); return; }
    if (this.press) return;
    const race = this.race, many = race.humans.length > 4,
      leader = race.order.some((r) => r.done) ? null : race.order[0];
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    const fs = clamp(Math.round(this.ppm * 0.48), 11, 15), th = fs + 8, ease = Math.min(1, dt * 9);
    ctx.font = `700 ${fs}px "Barlow Condensed", sans-serif`;
    /** @type {[number, number, number][]} */
    const placed = [];
    // your own tag goes down first, over your runner; the others find room around it
    const tags = [...this.tagged(s0, s1)].sort((a, b) => Number(!!b[0].isPlayer) - Number(!!a[0].isPlayer));
    for (const [r, kind] of tags) {
      const pos = kind !== 'player' && r === leader ? '1st' : String(r.done ? r.place : r.curPlace);
      const name = kind === 'ghost' ? r.says ?? 'YOUR BEST' : `${pos} · ${shortName(r.ath).toUpperCase()}`, tw = ctx.measureText(name).width + 12;
      // (they are where the picture has them before its shift)
      const x = (r._sx ?? 0) + this.sub[0] / this.devDpr, sy = (r._sy ?? 0) + this.sub[1] / this.devDpr;
      // (kept on screen; the pointer still points at the runner)
      const bx = clamp(x, tw / 2 + 4, this.W - tw / 2 - 4), px = clamp(x, bx - tw / 2 + 6, bx + tw / 2 - 6);
      const over = (/** @type {number} */ at) => placed.find((p) => Math.abs(p[0] - bx) < (tw + p[2]) / 2 + 2 && Math.abs(p[1] - at) < th + 1);
      let y = sy - th / 2 - 4, up = 0;
      // (looked at again after each move: a tag lifted off one could land on another placed before it)
      for (let p = over(y); p && up < 6; p = over(y)) { y = p[1] - th - 3; up++; }
      if (many && up > 1) continue;
      // (your ghost right by you: its tag would only pile up on yours, and the status line has the gap; back once it's
      // well clear, so it doesn't blink)
      if (kind === 'ghost') {
        const room = this.ghostTag ? 2 : 14, near = placed.some((p) => Math.abs(p[0] - bx) < (tw + p[2]) / 2 + room && Math.abs(p[1] - (sy - th / 2 - 4)) < th * 2);
        this.ghostTag = !near;
        if (near) continue;
      }
      const free = this.clearOf(bx, Math.max(y, th / 2 + 4), tw, th, sy);
      if (kind !== 'player' && (free === null || over(free))) continue; // no room for it clear of the rest
      y = free ?? y;
      placed.push([bx, y, tw]);
      // stacked labels glide to their slot instead of hopping between slots (kept per view: with
      // a split screen another view has its own tags for the same runner)
      y = Math.max(sy + this.glide(r, y - sy, ease), th / 2 + 4);
      this.tagAt(ctx, name, [bx, y, tw, th, px], tagColors(r, kind));
    }
  }
}
