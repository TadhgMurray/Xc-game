// Pixel sprites of the runners (and anyone else drawn as a figure) for the pixel style.
// People are drawn on a finer pixel grid than the ground: f fine pixels to an art pixel, about
// one CSS pixel each (pixelFine.js), so a runner on a phone is some 40 pixels tall rather than
// 18. Each runner's look and uniform is baked once per frame of the run cycle and size band, using
// the same figures as the other styles (runner.js), so falls, dips, hills and barriers still
// read. Unusual poses (a fall, a dip, a barrier) are baked fresh each frame.

import { BLOCKS } from './spectators.js';
import { sprintArt } from './sprintArt.js';
import { Lately } from './lately.js';
import { gaitFor, gaitNow, newPace } from './pace.js';
import { drawRunnerFigure, drawRunnerBack, drawSpectator, drawSpectatorFront, kitFor, turnOf } from './runner.js';
import { bake, frameOf, phaseOf } from './pixel.js';
import { FineLayer } from './pixelFine.js';
import { PixelImage } from './pixelImage.js';
import { letGo } from './corners.js';
import { drawOf, spritePixels } from './spriteBake.js';
import { NO_PX, PixelStore, giveBack } from './pixelStore.js';
import { crewLook, crewMake, crewOn, crewRoom } from './spriteCrew.js';

/** @typedef {import('./runner.js').Pose} Pose */
/** @typedef {import('./runner.js').BackOpts} BackOpts */
/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {import('./sceneryShared.js').DrawnRunner} DrawnRunner */
/** @typedef {import('./pace.js').Pace} Pace */
/**
 * A baked sprite: fine pixels, the proxy as the 3D picture draws it (cv) and its canvas once one is wanted, the origin
 * (art pixels) and the size it was baked for (k, fine pixels a meter).
 * @typedef {import('./pixelFine.js').FineSprite & { cv: PixelImage, canvas?: HTMLCanvasElement | ImageBitmap, ox: number, oy: number,
 *   size: number, on: number, out: boolean, k?: number, seen?: number }} Sprite seen: the frame a fan's was last drawn
 */
/** @typedef {{ cache: Lately<string, Sprite>, px: number, store: PixelStore, bt?: number, btTick?: number }} Shared */
/**
 * What of the scene the people need; opts.shared is a split screen's shared store.
 * @typedef {{ timeScale: number, press?: unknown, race?: { t: number } | null, fine?: number, blocks?: number, dpr: number, steady?: import('./steadyPeople.js').SteadyPeople, sunDir?: number, cold?: boolean, follow?: unknown,
 *   art: { width: number, height: number } | null, eyes?: boolean, quant?: { keep(c: number): void, has(c: number): boolean } | null,
 *   opts?: { shared?: { tick?: number, people?: Record<number, Shared> }, sideOnly?: boolean } }} PeopleScene
 */
/**
 * The side view's pose: phase, how hard they run, lean (leanIn: n frames on); jp over a barrier, down fallen, dip at the line.
 * @typedef {{ phase: number, intensity: number, lean: number, leanIn?: (n: number) => number, bonk?: boolean, walk?: boolean,
 *   wear?: Wear | null, jp?: unknown, down?: number, dip?: number }} SideOpts
 */
/** @typedef {(x: CanvasRenderingContext2D, X: number, Y: number, f: number) => void} DrawFine */
/** @typedef {import('./spriteBake.js').Spec} Spec */
/** @typedef {import('./clothes.js').Wear} Wear */

/** runner -> an id for sprite keys, and the sprites they last had by frame of the stride */
const ids = new WeakMap(), lasts = new WeakMap();
/** @type {WeakMap<DrawnRunner, { t: number, v: number, code: number, p: number, w: number, a: number, da: number }>} the size each runner was last drawn at from behind,
 * how much 1 / size grows a frame (even, as someone comes nearer at an even pace), the sizes, stride frame and turn last planned from, its stride then and how far that goes a frame, and the same of the angle it faces */
const sizes = new WeakMap();
/** @type {WeakMap<DrawnRunner, { key: string, a: number, b: number, c: number }>} the side view's sprite, and the leans to come, each
 * runner's next ones were last planned from */
const sides = new WeakMap();
/** sprites made ahead are kept this many frames for whoever wanted them, and no more than this many pixels of them */
const AHEAD_FRAMES = 180, AHEAD_PX = 6e6;
/** a canvas's transform as the 3D picture's list has it @type {number[]} */ const T6 = [1, 0, 0, 1, 0, 0];
/** @param {DOMMatrix} m */
const turnOf6 = (m) => { T6[0] = m.a; T6[1] = m.b; T6[2] = m.c; T6[3] = m.d; T6[4] = m.e; T6[5] = m.f; return T6; };
/** an outline given back */ const NO_PROF = new Int16Array(0);
/** a fan's last sprite is let go once it hasn't been drawn for this many frames */
const FAN_FRAMES = 300;
/**
 * A sprite to make ahead: its cache key and size (fine pixels a meter), box, what it is and supersampling.
 * @typedef {{ key: string, k: number, box?: number[], spec?: Spec, o?: { ss: number, cover: number }, back?: { at: number, tn: number, specAt: (at: number, kk: number, tn: number) => Spec }, guess?: number, near?: boolean, none?: boolean, held?: boolean, due?: number, from?: { code: number } }} Plan guess: 1 if it is less sure to be wanted, near: a fan's, near enough to be drawn in full,
 * held: a runner's, with one as good to stand in if it's late (covered), back: a runner's from behind, its box, spec and o worked out only once there is room for it (whole), from: what was planned from, forgotten if there was no room to ask (so it is planned again)
 */
/** @typedef {{ px: Uint32Array, pp: Uint32Array, cut?: number[], at: number, canvas?: HTMLCanvasElement | ImageBitmap, prof?: Int16Array, cols?: Uint32Array, known?: object }} Ahead pixels made ahead (and their canvas, the side view's; known: the palette that has all their colors), and the frame they were made */
let nextId = 1;
/** @param {DrawnRunner} r @returns {number} */
const idOf = (r) => ids.get(r) ?? (ids.set(r, nextId), nextId++);
/** a runner's next size is planned for this many frames on */
const SOON = 6;
/** the stride a frame (radians: 8 poses are a whole one) over which poses are planned frame by frame, and so many frames on */
const FAST = Math.PI / 8, AHEAD_BY = 4;
/** some runners wear a headband in their second uniform color (not with a cap) @param {DrawnRunner} r */
/**
 * Runner sprite sizes come in 12% steps (half as many bakes as the scenery's 6%); each is put
 * down scaled to the runner's true size, so a runner never jumps a step as they come nearer.
 * @param {number} k
 */
const pband = (k) => (k < 12 ? Math.max(1, Math.round(k)) : Math.round(12 * 1.12 ** Math.round(Math.log(k / 12) / Math.log(1.12))));
export const headband = (/** @type {DrawnRunner} */ r) => r.ath.look.hairStyle !== 'cap' && hash(r.ath.id ?? r.ath.name ?? '') % 6 === 0;
/** @param {string} s */
function hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
/**
 * A sprite's box for a figure tall x wide meters at k fine pixels a meter: [w, h, ox, oy] art pixels.
 * @param {number} k @param {number} f @param {number} wide @param {number} tall @returns {number[]}
 */
const boxFor = (k, f, wide, tall) => {
  const wc = Math.ceil((k * wide) / f) + 4, hc = Math.ceil((k * tall) / f) + 4;
  return [wc, hc, Math.ceil(wc / 2), hc - 2];
};

/** the names of a runner's last sprites (lasts), by view and frame of the stride: made once, not a runner a frame @type {Record<string, string[]>} */
const SLOTS = { b: [], s: [] };
/** a stand-in may be this many times the size wanted (shrunk it stays sharp; blown up more than 1.6 times it's a block of squares),
 * and a teammate's is looked for at this size, then the next ones up, then the one down (teamBand's steps, 1.4 times each) */
const SHRINK = 3, TEAM_BANDS = [0, 1, 2, 3, -1];
for (const v of ['b', 's']) for (let i = 0; i < 8; i++) SLOTS[v].push(v + i);
/** the numbers a team's last sprites go under (teamAt), by team, then by size, frame and view @type {Map<string, number[]>} */
const teamNos = new Map();
let teamNo = 0;
/** the number for a team's sprite at a size (kb) in a view, at a frame of the stride or (-1) at any @param {string} view @param {number} kb
 * @param {string} teamKey @param {number} fr */
function teamName(view, kb, teamKey, fr) {
  let L = teamNos.get(teamKey);
  if (!L) { if (teamNos.size > 512) teamNos.clear(); teamNos.set(teamKey, (L = [])); }
  const i = (kb * 9 + fr + 1) * 2 + (view === 's' ? 1 : 0);
  return (L[i] ??= teamNo++);
}
/**
 * A runner as drawn from the side, kept from frame to frame: how they're drawn, and their sprites' names, each made once (made again
 * every frame, with all that goes to make a sprite there already was, they were half of what a runner cost here).
 * @typedef {{ id: number, k: number, run: number, pace: Pace, flags: number, bonk: SideOpts['bonk'], walk: SideOpts['walk'], wear: Wear | null,
 *   baton: DrawnRunner['baton'], names: Map<number, string>, primary: string, secondary: string, teamKey: string }} Beside
 */
/** @type {WeakMap<DrawnRunner, Beside>} */
const besides = new WeakMap();
/** a lean, as sprites have them: in steps @param {number} l */
const leanStep = (l) => Math.round(l / 0.07) * 0.07;
/** how big heads are at a size: a little bigger far off @param {number} k */
export const headAt = (k) => 1.12 + Math.max(0, Math.min(0.13, (40 - k) / 150));
/** @param {DrawnRunner} r @param {SideOpts} o @param {number} k @param {number} t race time @returns {Beside} */
// eslint-disable-next-line max-params -- side's own
function besideOf(r, o, k, t) {
  const kit = kitFor(r.team), flags = (o.bonk ? 4 : 0) + (o.walk ? 2 : 0), wear = o.wear ?? null;
  let w = besides.get(r);
  if (!w) besides.set(r, (w = { id: idOf(r), k, run: -1, pace: newPace(), flags, bonk: o.bonk, walk: o.walk, wear, baton: r.baton, names: new Map(), primary: '', secondary: '', teamKey: '' }));
  const run = gaitNow(w.pace, r, t);
  if (w.k !== k || w.run !== run || w.flags !== flags || w.wear !== wear || w.baton !== r.baton) {
    w.k = k; w.run = run; w.flags = flags; w.bonk = o.bonk; w.walk = o.walk; w.wear = wear; w.baton = r.baton; w.names.clear();
  }
  if (w.primary !== kit.primary || w.secondary !== kit.secondary) { w.primary = kit.primary; w.secondary = kit.secondary; w.teamKey = `${kit.primary}|${kit.secondary}`; }
  return w;
}
/** the name of a runner's sprite at a frame of the stride and a lean @param {Beside} w @param {number} at @param {number} lean */
function nameAt(w, at, lean) {
  const i = Math.round(lean / 0.07) * 8 + at;
  let n = w.names.get(i);
  if (n === undefined) {
    n = `s${w.id}|${w.k}|${at}|${lean.toFixed(2)}|${w.run}|${w.flags & 4 ? 1 : 0}${w.flags & 2 ? 1 : 0}|${w.baton ?? ''}|${w.wear?.code ?? ''}`;
    w.names.set(i, n);
  }
  return n;
}
/** what makes it @param {DrawnRunner} r @param {Beside} w @param {number} at @param {number} lean @returns {Spec} */
function sideSpec(r, w, at, lean) {
  const look = r.ath.look, k = w.k;
  return { kind: 's', k, at, look, kit: kitFor(r.team),
    pose: { height: look.height, gait: look.gait, arm: look.arm ?? 1, intensity: 1, run: w.run, lean, bonk: w.bonk, walk: w.walk },
    o: { wear: w.wear, phase: phaseOf(at), noBib: k < 14, baton: r.baton, head: headAt(k), px: 1 / k, headband: headband(r) } };
}
/**
 * A runner as drawn from behind, kept from frame to frame: how they're drawn (o, as of this frame), and their sprites' names, each made
 * once (made again every frame, with all that goes to make a sprite there already was, they were a sixth of a race's garbage).
 * @typedef {{ o: BackOpts, seen: number, look: DrawnRunner['ath']['look'], kit: ReturnType<typeof kitFor>, flags: number, run: number, baton: string, wear: Wear | null, names: Map<number, string>,
 *   teamKey: string, primary: string, secondary: string, keyAt: (at: number, kk: number, tn: number) => string,
 *   specAt: (at: number, kk: number, tn: number) => Spec, now: Now }} Behind
 */
/** the very sprite a runner was last drawn with, whose people it is of, its size, frame of the stride and turn, the frame it was looked up in,
 * and where it is kept for their team (a, b: teamAt, as emptied gen times). Over half of a pack are drawn with the one they had the frame before
 * @typedef {{ spr: Sprite | null, pp: PixelPeople | null, k: number, fr: number, turn: number, no: number, a: TeamAt | null, b: TeamAt | null, gen: number }} Now */
/** a team's last sprite of a size, in a box of its own (so it is written over without being looked up) @typedef {{ s: Sprite | null }} TeamAt */
/** looked up again after this many frames all the same, so it stays among those used last (get) */
const LOOK_AGAIN = 8;
/** @type {WeakMap<DrawnRunner, Behind>} */
const behinds = new WeakMap();
/** @param {DrawnRunner} r @param {BackOpts} o @returns {Behind} */
function behindOf(r, o) {
  const kit = kitFor(r.team), flags = (o.bonk ? 4 : 0) + (o.bib ? 1 : 0), baton = o.baton ?? '', wear = o.wear ?? null;
  let w = behinds.get(r);
  if (!w) behinds.set(r, (w = newBehind(r, o, kit)));
  const run = gaitFor(r, o.bonk);
  if (w.flags !== flags || w.wear !== wear || w.baton !== baton || w.run !== run) { w.flags = flags; w.run = run; w.baton = baton; w.wear = wear; w.names.clear(); w.now.pp?.forget(w.now); }
  if (w.primary !== kit.primary || w.secondary !== kit.secondary) {
    w.primary = kit.primary; w.secondary = kit.secondary; w.teamKey = `${kit.primary}|${kit.secondary}`;
  }
  w.o = o; w.kit = kit; w.look = r.ath.look;
  return w;
}
/** @param {DrawnRunner} r @param {BackOpts} o @param {ReturnType<typeof kitFor>} kit @returns {Behind} */
function newBehind(r, o, kit) {
  const id = idOf(r), names = new Map();
  /** @type {Behind} */
  const w = { o, seen: -99, look: r.ath.look, kit, flags: 0, run: -1, baton: '', wear: null, names, teamKey: '', primary: '', secondary: '',
    // at: the stride frame, kk: the size, tn: how they're turned
    keyAt: (at, kk, tn) => {
      const c = (kk * 8 + at) * 5 + tn + 2;
      let key = names.get(c);
      if (key === undefined) {
        if (names.size >= 64) names.clear();
        const q = w.flags;
        names.set(c, (key = `b${id}|${kk}|${at}|${tn}|${q >> 2}${q & 1}|${w.run}|${w.baton}|${w.wear?.code ?? ''}`));
      }
      return key;
    },
    specAt: (at, kk, tn) => ({ kind: 'b', k: kk, at, look: w.look, kit: w.kit,
      o: { ...w.o, turn: tn, run: w.run, head: 1.1, px: 1 / kk, headband: headband(r) } }), now: { spr: null, pp: null, k: 0, fr: 0, turn: 0, no: 0, a: null, b: null, gen: 0 } };
  return w;
}
/**
 * A fan as last drawn: their size, the moment of their cheer and if it was cold, and the name their picture goes under, made
 * again only when one of those changes; then what planFan() goes by: 1 / their size in frame no, their size before and which
 * way it was going, and the size and moment last planned from; touched: the frame their picture was last put with the fans'.
 * @typedef {{ k: number, at: number, cold: boolean, key: string, z: number, no: number, last: number, dir: number, code: number, touched: number }} FanSeen
 */
/** whether a fan seen k fine pixels a meter moves as they cheer: not one drawn as a few blocks (spectators.js), nor under an
 * umbrella. (Each had a picture made for every moment of it, six the same.) @param {Fan} sp @param {number} k */
export const fanMoves = (sp, k) => sp.cheer > 0.4 && !sp.umbrella && k * sp.h >= 10;
/** the name a fan's picture goes under @param {Fan} sp @param {number} k @param {number} at @param {boolean} cold */
const fanKey = (sp, k, at, cold) => `f${sp.seed}|${k}|${at}|${cold ? 1 : 0}|${sp.umbrella}|${sp.hat}|${sp.coat}${sp.close ? `|${sp.turn ?? ''}${sp.rail ? 'r' : ''}` : ''}`;
/** what a fan's picture is made from @param {Fan} sp @param {number} k @param {number} at @param {boolean} cold @returns {Spec} */
const fanSpec = (sp, k, at, cold) => ({ kind: 'f', k, sp, tf: (((at + 0.5) / 6) * Math.PI * 2 - sp.seed) / 7, o: { cold } });
/** for a sprite known to be there: never called @returns {never} */
const NONE = () => { throw new Error('PixelPeople: the sprite was there'); };
/** noteFor's: whose, size, pose and turn, as read from a sprite's name */ const NOTE = [0, 0, 0, 0];
/** the first four numbers of a name (keyAt: b, then numbers with | between), into NOTE: a sprite's arrival, some twenty a frame, with no text cut
 * up for it @param {string} key */
export function numbersOf(key) {
  let n = 0, v = 0, neg = false, dec = 0;
  for (let i = 1; n < 4; i++) {
    const c = key.charCodeAt(i);
    if (c >= 48 && c <= 57) { if (dec) { v += (c - 48) * dec; dec /= 10; } else v = v * 10 + c - 48; } else if (c === 45) neg = true; else if (c === 46) dec = 0.1; else {
      NOTE[n++] = neg ? -v : v; v = 0; neg = false; dec = 0;
      if (c !== 124) break; // (the end)
    }
  }
  return NOTE;
}
/** planNext's numbers, written over for each runner */
const NOW = [0, 0, 0, 0, 0, 0];

/** which go to the workers (spriteCrew.js) first: runners' surest, then the fans near enough to need one of their own (fan: made there and
 * then if it isn't ready), runners' other ones, the rest of the fans; of a runner's, those that would be made on the page if late before
 * those with another to stand in, and from behind the soonest wanted first (due, in frames; 10 on is as a near fan's). By size alone
 * the far half of a big pack never had a turn @param {Plan} p */
const rank = (p) => {
  if (p.none) return -1; // (someone about to come into view with no picture at all, lookAhead.js: one, and it stands in for all the rest)
  if (p.due !== undefined) return (p.held ? 1.5 : 0) + Math.min(1.4, p.due * 0.1);
  if (p.spec?.kind !== 'f') return p.guess ? 2 + (p.held ? 0.5 : 0) : Number(!!p.held) * 1.5;
  return p.near ? 1 : 3;
};
/** a size j frames on, 1 / it growing by v a frame @param {number} k @param {number} v @param {number} j */
const sizeOn = (k, v, j) => 1 / Math.max(1e-4, 1 / k + v * j);
/** whether the runner had this frame of the stride at a size as good as this one, to stand in (held) @param {DrawnRunner} r @param {number} at @param {number} k */
const covered = (r, at, k) => { const o = lasts.get(r)?.['b' + at]; return !!o?.k && Math.abs(o.k / k - 1) <= 0.12; };
/** the side view's picture of a sprite that nobody took, from a worker, given back @param {{ canvas?: HTMLCanvasElement | ImageBitmap }} a */
const shut = (a) => { if (a.canvas && 'close' in a.canvas) a.canvas.close(); };
/** a sprite: its pixels fine (px, w by h) and proxy (pp, pw by ph), where its feet are (ox, oy), and cv, its proxy as the 3D picture's
 * list takes it, made when first asked for. A class, so that its getter is one function for them all: hundreds a second are made */
class Pic {
  /** @param {Uint32Array} px @param {Uint32Array} pp @param {number[]} size w, h, pw, ph @param {number[]} [cut] */
  constructor(px, pp, [w, h, pw, ph], cut) {
    this.px = px; this.w = w; this.h = h; this.pp = pp; this.pw = pw; this.ph = ph; this.cut = cut;
    /** @type {HTMLCanvasElement | ImageBitmap | undefined} */ this.canvas = undefined;
    this.ox = 0; this.oy = 0; this.size = w * h + pw * ph; /** made of squares this many pixels wide */ this.b = 1;
    /** @type {number | undefined} */ this.k = undefined;
    /** @type {number | undefined} */ this.seen = undefined;
    /** @type {PixelImage | null} */ this.im = null;
    /** how many keep it to stand in (instead), and whether the store has let it go */ this.on = 0; this.out = false;
  }
  get cv() {
    if (!this.im) this.cv = new PixelImage(this.pw, this.ph, this.pp, this.cut, undefined, this.b);
    return /** @type {PixelImage} */ (this.im);
  }
  set cv(im) { this.im = im; im.solid = true; }
}
/** so many more of near fans than the workers' room (crewRoom): with them full of runners (at 32x it nearly always is) none were asked for */
const NEAR_MORE = 24;
/**
 * a sprite's proxy on a canvas, made the first time it is drawn on a canvas (the 3D picture's texture goes up from the
 * pixels, so in the chase view most never are) @param {Pick<Sprite, 'canvas' | 'cv' | 'pw' | 'ph'>} spr @returns {HTMLCanvasElement | ImageBitmap}
 */
function canvasOf(spr) {
  if (spr.canvas) return spr.canvas;
  const cv = document.createElement('canvas'), im = spr.cv, px = im.px;
  cv.width = spr.pw; cv.height = spr.ph;
  if (px.length) cv.getContext('2d', { willReadFrequently: true })?.putImageData(
      new ImageData(new Uint8ClampedArray(/** @type {ArrayBuffer} */ (px.buffer), px.byteOffset, px.length * 4), im.stride), im.cx, im.cy);
  return (spr.canvas = cv);
}

export class PixelPeople {
  /** @param {PeopleScene} sc */
  constructor(sc) {
    /** the last picture of each who has stopped past the line @type {WeakMap<object, { what: string, spr: Sprite }>} */ this.rests = new WeakMap();
    this.sc = sc;
    // the scene makes its people only once it has a canvas of art pixels (and drops them with it)
    if (!sc.art) throw new Error('PixelPeople: the scene has no art canvas');
    this.art = sc.art;
    this.n = 0; // sprites baked this frame
    this.shown = 0; // people put down this frame (js/ui/speedLog.js)
    this.bt = 0; // ms spent baking this frame
    this.most = 1.2; // and the most to spend
    this.wait = 0; this.waited = 0; this.big = 0;
    this.f = sc.fine ?? 1; /** whether a fan small enough for blocks is drawn with the ground (farFans.js) */ this.blocksFar = false;
    // the views of a split screen share what they bake: a runner at a size and a frame of the
    // stride is baked once for all of them (at the same fine grid)
    /** @type {Shared} */
    const mem = { cache: new Lately(), px: 0, store: new PixelStore() }, sh = sc.opts?.shared;
    this.mem = sh ? ((sh.people ??= {})[this.f] ??= mem) : mem;
    this.cache = this.mem.cache;
    this.layer = this.f > 1 ? new FineLayer(this.art.width, this.art.height, this.f) : null;
    /** @type {Lately<number, Sprite>} the last sprite of each fan */
    this.fans = new Lately();
    /** @type {Sprite[]} let go by the store and by all who had them to stand in: their pixels are given back in tick() */
    this.done = [];
    /** @type {Map<number, Sprite>} the side view's crowd's, the same */ this.crowds = new Map();
    /** @type {Map<number, Sprite>} the last fan baked at each size: stands in for a fan with none yet, once this frame's
     * fans are made */
    this.fanAt = new Map();
    /** @type {TeamAt[]} same-team cached pixel sprites per view/uniform/frame: stand in for unseen runners while worker bakes their exact sprite (no cartoon flash, no 200-runner freeze) */
    this.teamAt = [];
    /** which of them have a sprite. (By name in a Map emptied every 512, which at speed was several times a second, each time with a
     * new one filled: the most of anything that was still in memory at a short collection) @type {number[]} */ this.teamHas = [];
    /** how often teamAt has been emptied, and where shows() last put a sprite in it */ this.teamGen = 0;
    /** @type {TeamAt | null} */ this.teamA = null; /** @type {TeamAt | null} */ this.teamB = null;
    this.ff = 0; // fans made this frame with nothing to stand in
    /** @type {(HTMLCanvasElement | undefined)[]} */
    this.ovs = [];
    this.ovk = 0;
    /** @type {Lately<string, Ahead>} sprites' pixels made ahead, in the page's spare time, before anything asked for them */
    this.ahead = new Lately();
    this.aheadPx = 0;
    /** @type {Plan[]} the sprites this frame's runners will most likely want next (made ahead if there is time) */
    this.plans = [];
    this.idle = 0; this.idleAt = 0; // a spare-time callback asked for, and the frame it was asked in
    this.hits = 0; // sprites taken from those made ahead (for tools)
    /** @type {Set<string>} sprites asked of the worker and not yet back */
    this.going = new Set();
    /** @type {Plan[]} the fans this frame will most likely want next, to the worker once it is drawn */
    this.sends = [];
    this.sendQ = false; // (sent once it is drawn)
    /** each fan as last drawn @type {WeakMap<Fan, FanSeen>} */ this.fanQ = new WeakMap();
    this.frameNo = 0;
    /** each runner's pictures made (noteFor), by their number @type {Map<number, { key: string, k: number, at: number, tn: number }[]>} */ this.theirs = new Map();
  }
  // Called once a frame: sprites are baked within a budget of baking time, so a crowd of new
  // runners coming into view never stalls a frame (a split screen's views share 2.4 ms a frame
  // between them, and each still gets one).
  tick() {
    this.frameNo++;
    // (not in the frame they were let go in: it may have drawn them, and the fine pixels go down at its end;
    // and by their length, as one can be here twice)
    for (const o of this.done) if (!o.on && o.px.length) this.empty(o);
    this.done.length = 0;
    crewLook();
    // (the fans gone by, the longest ago first: kept for the whole race, their pictures came to 9 to 21 MB by its end. One
    // come upon again is far off, where a picture of them near by is no stand-in)
    for (let p = this.fans.first; p; p = this.fans.first) { const spr = /** @type {Sprite} */ (p.value); if (this.frameNo - (spr.seen ?? 0) < FAN_FRAMES) break; this.fans.delete(p.key); this.less(spr); }
    if (!this.idle) this.plans.length = 0; // (kept while the spare time asked for hasn't come)
    this.n = 0; this.shown = 0; this.ff = 0; this.bt = 0; this.waited = this.wait; this.wait = 0; this.big = 0; this.most = 1.2; this.layer?.reset();
    const t = this.sc.opts?.shared?.tick;
    if (t === undefined || this.mem.btTick !== t) { this.mem.btTick = t; this.mem.bt = 0; }
  }
  /** a frame's room for making sprites again: before the race, when each is made in a step of its own (ChaseView.rehearse) */
  fresher() { this.n = 0; this.bt = 0; this.mem.bt = 0; this.big = 0; this.wait = 0; this.layer?.reset(); }
  room() { return this.n < 1 || (this.bt < this.most && !((this.mem.bt ?? 0) > 2.4)); }
  /** a figure taller than the view (right by the lens) is left to the plain drawing @param {number} kArt */
  tooBig(kArt) { return kArt > this.art.height * this.tallest(); }
  /** that size, as a share of the view's height: through a runner's own eyes another goes by an arm's length off, and is drawn as fine as the rest */
  tallest() { return this.sc.eyes ? 1.7 : 0.8; }
  /** the size a runner from behind is baked at: your own (or whoever is followed) at the very size they are, where the race goes slowly enough for
   * it to be another only now and then, so none of their pixels is drawn double; the rest in steps @param {DrawnRunner} r @param {number} kArt */
  sizeFor(r, kArt) { return kArt >= 12 && this.sc.timeScale <= 4 && (r.isPlayer || r === this.sc.follow) ? Math.round(kArt / this.square(kArt)) * this.square(kArt) : pband(kArt); }
  /** how many pixels wide the squares are that someone k pixels a meter is made of: the scene's (blocks), smaller far off, where they would be too few to be anyone @param {number} k */
  square(k) { return Math.max(1, Math.min(this.sc.blocks ?? 1, Math.floor(k / 9))); }
  /** supersampling for a bake: 1x for mid/large sprites (which have pixels to spare) so more fit the frame budget @param {number} k */
  ss(k) {
    const b = this.square(k), ss = k / b > 24 ? 1 : 2;
    return { ss, cover: ss, b };
  }
  /** @param {Iterable<number>} cols */
  keep(cols) { const q = this.sc.quant; if (q) for (const c of cols) q.keep(c); }
  /**
   * each opaque color of a sprite's pixels kept, first seen first (as keep(spriteColors(px)), with no set of them made
   * a sprite: the palette's keep already passes over a color it has), looked for only where anything is drawn
   * @param {PixelImage} im
   */
  keepPx(im) {
    const q = this.sc.quant, px = im.px;
    if (!q) return;
    let last = 0;
    const { b } = im;
    for (let y = im.by0; y < im.by1; y += b) for (let i = im.at(im.bx0, y), e = i + im.bx1 - im.bx0; i < e; i += b) {
      const v = px[i];
      if (v === last || !(v >>> 24)) continue;
      last = v;
      q.keep(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255));
    }
  }

  /**
   * A sprite in box [w, h, ox, oy] (art pixels, origin at ox, oy). draw(ctx, X, Y, f) draws it in
   * fine pixels with the origin at (X, Y).
   * @param {number[]} box @param {DrawFine} draw @param {{ ss: number, cover: number, b?: number }} o @returns {Sprite}
   */
  sprite([wc, hc, ox, oy], draw, o, key = '') {
    this.n++;
    const t0 = performance.now(), f = this.f, w = wc * f, h = hc * f;
    // (made ahead in spare time: the same pixels, not drawn again now)
    const got = key ? this.ahead.get(key) : undefined;
    if (got) { this.ahead.delete(key); this.aheadPx -= got.px.length; this.hits++; }
    const { px, pp, cut } = got ?? this.pixels([wc, hc, ox, oy], draw, o);
    // (no canvas until one is wanted (put): the 3D picture's texture goes up from the pixels, so in the chase view most
    // never are, and a canvas with a drawing context each, made and let go many a frame at high speed, was hundreds of
    // megabytes waiting on a collection)
    // (and one from a worker comes with its outline and its colors: looked for here, they were up to 1.7 ms of the slowest frames)
    const spr = new Pic(px, pp, [w, h, wc, hc], cut);
    if (f === 1 && o.b) spr.b = o.b;
    if (got?.prof) spr.cv = new PixelImage(wc, hc, pp, cut, got.prof, spr.b);
    if (!got && key) this.noteFor(key);
    spr.canvas = got?.canvas; spr.ox = ox; spr.oy = oy;
    if (got?.cols) this.keep(got.cols); else if (!got?.known || got.known !== this.sc.quant) this.keepPx(spr.cv);
    const dt = performance.now() - t0;
    this.bt += dt; this.mem.bt = (this.mem.bt ?? 0) + dt;
    return spr;
  }
  /**
   * A sprite's pixels (fine) and its proxy's (art pixels): drawn, shaded and outlined, the first two in scratch arrays
   * kept bake to bake, only the outlined pixels kept.
   * @param {number[]} box @param {DrawFine} draw @param {{ ss: number, cover: number }} o @returns {{ px: Uint32Array, pp: Uint32Array, cut?: number[] }}
   */
  pixels(box, draw, o) { return spritePixels(box, this.f, draw, o, this.sc.sunDir ?? 1, this.mem.store); }
  /**
   * A sprite to make ahead, if the page has time to spare before the next frame: one a runner is about to want (the
   * next frame of their stride, or the next size as they come nearer or drop back). Made the same as when asked for
   * (sprite), and taken from those made ahead only when it would have been made then: what is drawn is the same, only
   * sooner ready. @param {Plan} plan
   */
  plan(plan) {
    const toW = this.toWorker();
    if (!this.planning(plan.near ?? plan.none) || !this.wanting(plan.key)) return;
    // (a fan's to the worker once the frame is drawn, the nearest first; else made here in the page's spare time)
    if (toW) { this.sends.push(plan); if (!this.sendQ) { this.sendQ = true; queueMicrotask(() => this.send()); } return; }
    this.plans.push(this.whole(plan)); // (now: by the time there is time to spare they may be drawn otherwise)
    if (!this.idle) { this.idle = globalThis.requestIdleCallback((d) => this.makeAhead(d)); this.idleAt = this.frameNo; }
  }
  /** a plan with all it takes to make it. (Those there was no room for were planned whole again every frame, a tenth of a frame's
   * garbage where a pack was bunched) @param {Plan} p @returns {Plan & { box: number[], spec: Spec, o: { ss: number, cover: number } }} */
  whole(p) {
    if (p.back) { p.box = boxFor(p.k, this.f, 0.95, 2.05); p.spec = p.back.specAt(p.back.at, p.k, p.back.tn); p.o = this.ss(p.k); p.back = undefined; }
    return /** @type {any} */ (p);
  }
  /** whether a sprite is neither made nor being made @param {string} key */
  wanting(key) { return !this.cache.has(key) && !this.ahead.has(key) && !this.going.has(key); }
  /** whether sprites are made on the workers (none started for the menu's race) */
  toWorker() { return !this.sc.opts?.sideOnly && crewOn(); }
  /**
   * whether sprites are planned this frame: on the worker, while it has room for more; else not while the
   * spare time asked for a frame or more ago hasn't come (a page with none to spare does no more work for it), nor
   * where there is no asking for it @param {boolean} [near] a near fan's
   */
  planning(near = false) {
    if (this.toWorker()) return this.going.size < crewRoom() + (near ? NEAR_MORE : 0);
    return !!globalThis.requestIdleCallback && (!this.idle || this.idleAt === this.frameNo);
  }
  /** this frame's runners and fans to the worker, runners first then nearest first, as many as it has room for */
  send() {
    this.sendQ = false;
    const P = this.sends;
    P.sort((a, b) => rank(a) - rank(b) || b.k - a.k);
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (this.cache.has(p.key) || this.ahead.has(p.key) || this.going.has(p.key)) continue;
      // (no room: planned again next frame. Taken as asked for, it was never asked for again, and was made here when wanted)
      if (this.going.size >= crewRoom() + ((p.near ?? p.none) ? NEAR_MORE : 0)) { if (p.from) p.from.code = -1; continue; }
      // (one that can't be sent is made here when it's wanted)
      const q = this.whole(p), { key } = p;
      if (crewMake({ box: q.box, f: this.f, o: q.o, sun: this.sc.sunDir ?? 1, spec: q.spec },
        (a) => this.got(key, /** @type {Ahead | null} */ (a)))) this.going.add(key);
    }
    P.length = 0;
  }
  /** pixels nobody has any more, to the store for the next sprite of about their size (left to a collection, a pack's, some twenty a frame,
   * brought on a long one every few seconds); one still drawn by mistake would have none, not another's
   * @param {{ px: Uint32Array, pp: Uint32Array, im?: PixelImage | null, prof?: Int16Array }} a */
  empty(a) {
    const { px, pp } = a, prof = a.im ? a.im.prof : a.prof;
    if (prof && giveBack(prof)) { if (a.im) a.im.prof = NO_PROF; else a.prof = NO_PROF; }
    a.px = a.pp = NO_PX; if (a.im) a.im.px = NO_PX;
    for (const q of pp === px ? [px] : [px, pp]) if (q.length && !giveBack(q)) letGo(q);
  }
  /** a sprite back from the worker (null: it couldn't be made there), its pixels copied into the store's room
   * and kept until it is wanted @param {string} key
   * @param {Ahead | null} a */
  got(key, a) {
    this.going.delete(key);
    if (!a) return;
    if (this.cache.has(key) || this.ahead.has(key)) { shut(a); return; }
    this.trimAhead();
    const S = this.mem.store, px = S.copy(a.px), q = this.sc.quant;
    // (its colors, only where the palette hasn't one of them yet: once a race is on it nearly always has)
    const C = a.cols; let n = 0;
    if (q && C) while (n < C.length && q.has(C[n])) n++;
    const known = q && C && n === C.length ? q : undefined;
    this.ahead.set(key, { px, pp: a.pp === a.px ? px : S.copy(a.pp), cut: a.cut, at: this.frameNo, canvas: a.canvas, prof: a.prof && S.copy16(a.prof), cols: known ? undefined : C?.slice(), known }); this.aheadPx += px.length;
    this.noteFor(key);
  }
  /** those made ahead and not taken within a second or so let go, and never more than a few million pixels kept */
  trimAhead() {
    for (let p = this.ahead.first; p; p = this.ahead.first) {
      const a = /** @type {Ahead} */ (p.value);
      if (this.frameNo - a.at < AHEAD_FRAMES && this.aheadPx <= AHEAD_PX) break;
      this.ahead.delete(p.key); this.aheadPx -= a.px.length; this.empty(a); shut(a);
    }
  }
  /** the planned sprites made, the nearest runners' first, while the page has time to spare @param {IdleDeadline} d */
  makeAhead(d) {
    this.idle = 0;
    this.trimAhead();
    const P = this.plans;
    P.sort((a, b) => b.k - a.k);
    let i = 0;
    for (; i < P.length && d.timeRemaining() > 2; i++) {
      const p = this.whole(P[i]);
      if (this.cache.has(p.key) || this.ahead.has(p.key)) continue;
      const a = /** @type {Ahead} */ (this.pixels(p.box, drawOf(p.spec), p.o));
      a.at = this.frameNo;
      // (the side view puts its sprites on a canvas: made ahead too)
      if (p.spec.kind === 's') a.canvas = canvasOf({ pw: p.box[0], ph: p.box[1], cv: new PixelImage(p.box[0], p.box[1], a.pp, a.cut) });
      this.ahead.set(p.key, a); this.aheadPx += a.px.length; this.noteFor(p.key);
    }
    P.length = 0;
  }
  /**
   * A sprite sized in CSS pixels whose drawing code works in CSS pixels.
   * @param {number} w @param {number} h @param {(x: CanvasRenderingContext2D) => void} draw
   * @returns {HTMLCanvasElement}
   */
  bakeCss(w, h, draw) {
    const a = this.sc.dpr, t0 = performance.now();
    this.n++;
    const c = bake(w * a, h * a, (/** @type {CanvasRenderingContext2D} */ x) => { x.scale(a, a); draw(x); },
        { onColors: (c) => this.keep(c) });
    this.bt += performance.now() - t0;
    return c;
  }
  /** s kept to stand in where o was: whatever keeps a sprite past the frame it is drawn in must say so here, for one that the store has let go
   * has its pixels given back as soon as none does (left to a collection they were some 150 MB a race at 32x, and brought the long ones on)
   * @param {Sprite | null | undefined} o @param {Sprite} s @returns {Sprite} */
  instead(o, s) { if (o !== s) { s.on++; if (o) this.less(o); } return s; }
  /** one fewer keeps it @param {Sprite} o */
  less(o) { if (--o.on === 0 && o.out) this.done.push(o); }
  /** what a runner was last drawn with, no longer kept as that @param {Now} N */
  forget(N) { if (N.spr) { this.less(N.spr); N.spr = null; } }
  /**
   * The sprite under key, made if there is room this frame (or it must be).
   * @param {string} key @param {() => Sprite} make @param {boolean} [must] @returns {Sprite | null}
   */
  get(key, make, must = false) {
    let s = this.cache.use(key);
    if (s) return s;
    if (!must && !this.room()) { this.wait++; return null; }
    s = make(); this.cache.set(key, s); this.mem.px += s.size;
    // kept to about 24 million pixels: the least recently used go first
    for (let p = this.cache.first; p && this.mem.px > 24e6; p = this.cache.first) { const v = /** @type {Sprite} */ (p.value); this.cache.delete(p.key); this.mem.px -= v.size; v.out = true; if (!v.on) this.done.push(v); }
    return s;
  }
  /**
   * get(), but while a runner's sprite at a new size waits its turn to be baked, the one they had
   * at the exact same frame of the stride stands in if it's close in size. Never substitutes a
   * different stride frame (which froze runners' arms and legs); visible mid/near runners with no
   * cached stand-in bake immediately (up to 6/frame) so they don't flash to unoutlined live drawing.
   * @param {DrawnRunner} r @param {{ view: string, fr: number, k: number, key: string, teamKey?: string, queue?: () => void, own?: () => Sprite | null }} at
   * @param {() => Sprite} make @returns {Sprite | null}
   */
  held(r, { view, fr, k, key, teamKey, queue, own }, make) {
    // (there already, as most are: nothing to stand in for it)
    if (this.cache.has(key)) return this.shows(r, view, fr, k, teamKey, /** @type {Sprite} */ (this.get(key, make, true)));
    const last = lasts.get(r) ?? {}, slot = SLOTS[view][fr];
    lasts.set(r, last);
    const f = this.f || 1;
    const sizeOk = (/** @type {Sprite | null | undefined} */ o) => !!o && (o.k ?? 0) > 0 && k / (o.k ?? 1) <= 1.6 && (o.k ?? 1) / k <= SHRINK;
    const stand = () => {
      const o = last[slot];
      return o && Math.abs((o.k ?? 0) - k) < k * 0.12 ? o : null;
    };
    const sb = stand() ?? (sizeOk(last[slot]) ? last[slot] : null) ?? null;
    const anyCached = sb ?? (sizeOk(last[view + '*']) ? last[view + '*'] : null) ?? null;
    const coarse = !!sb && Math.abs((sb.k ?? 0) / k - 1) > 0.12;
    const hero = r === this.sc.follow || !!r.isPlayer;
    const mine = anyCached ? null : own?.() ?? null; // (none they've been drawn with: one of theirs made and not yet used)
    // Same-team outlined pixel stand-in keyed by size band (<=1.4x step) avoids BOTH the
    // 200-runner main-thread freeze, plain-cartoon flash, AND tiny far sprites blowing up 10-20x
    // into giant dark/black boxy silhouettes.
    const kb = this.teamBand(k);
    let teamStand = null;
    if (!anyCached && !mine && teamKey) for (const d of TEAM_BANDS) {
      const o = this.teamAt[teamName(view, kb + d, teamKey, fr)]?.s ?? this.teamAt[teamName(view, kb + d, teamKey, -1)]?.s ?? null;
      if (sizeOk(o)) { teamStand = o; break; }
    }
    const hasStand = anyCached ?? mine ?? teamStand;
    const near = k / f >= 18;
    const budget = hero ? Infinity : hasStand ? 4.0 : (near ? 12.0 : 8.0);
    // (one made already by a worker is taken whatever this frame has spent)
    const wantBake = hero || ((!sb || coarse) && (this.bt < budget || (!hasStand && this.ahead.has(key))));
    const s = this.get(key, make, wantBake);
    if (!s) {
      if (queue && !anyCached) queue();
      return hasStand;
    }
    return this.shows(r, view, fr, k, teamKey, s);
  }
  /** a picture made (ahead, or here and never drawn: the rest of a stride) put down in its runner's list, by its name (keyAt: whose, size, pose, turn) @param {string} key */
  noteFor(key) {
    if (key.charCodeAt(0) !== 98) return; // (b: from behind)
    numbersOf(key);
    const id = NOTE[0], k = NOTE[1], at = NOTE[2], tn = NOTE[3], L = this.theirs.get(id);
    if (!L) { this.theirs.set(id, [{ key, k, at, tn }]); return; }
    for (let i = 0; i < L.length; i++) { const o = L[i]; if (o.k === k && o.at === at && o.tn === tn && o.key === key) return; }
    // (the oldest one's place taken again: no more of them made than are kept)
    const e = L.length >= 12 ? /** @type {typeof L[number]} */ (L.shift()) : { key, k, at, tn };
    e.key = key; e.k = k; e.at = at; e.tn = tn; L.push(e);
  }
  /** the likest of a runner's pictures made ahead to the one wanted, or null: the nearest in size, then in the stride and the turn
   * @param {DrawnRunner} r @param {number} k @param {number} fr @param {number} turn */
  likest(r, k, fr, turn) {
    const L = this.theirs.get(idOf(r));
    let best = null, least = Infinity;
    if (L) for (let i = L.length - 1; i >= 0; i--) {
      const e = L[i];
      if (k / e.k > 1.6 || e.k / k > SHRINK * 2) continue; // (shrunk further than a stand-in of theirs is: there is nothing else but the plain drawing)
      if (!this.ahead.has(e.key) && !this.cache.has(e.key)) { L.splice(i, 1); continue; }
      const p = Math.abs(((e.at - fr + 12) & 7) - 4), d = Math.abs(Math.log(e.k / k)) * 4 + p * 0.5 + Math.abs(e.tn - turn);
      if (d < least) { least = d; best = e; }
    }
    return best;
  }
  /** whether a runner has a picture to stand in within `by` times size k (pixels a meter) @param {DrawnRunner} r @param {number} k @param {number} by */
  hasLike(r, k, by) {
    const kk = k * this.sc.dpr * this.f, o = lasts.get(r)?.['b*'];
    if (o?.k && o.k / kk < by && kk / o.k < by) return true;
    const L = this.theirs.get(idOf(r));
    if (L) for (const e of L) if (e.k / kk < by && kk / e.k < by && (this.ahead.has(e.key) || this.cache.has(e.key))) return true;
    return false;
  }
  /** the one picture asked for of a runner with none, coming into view: k pixels a meter, any pose @param {DrawnRunner} r @param {BackOpts} o
   * @param {number} k @param {number} turn */
  firstOf(r, o, k, turn) {
    const kArt = k * this.sc.dpr;
    if (this.tooBig(kArt) || !this.planning(true)) return;
    const w = behindOf(r, o), kk = pband(kArt) * this.f, at = frameOf(r.phase) & ~1, key = w.keyAt(at, kk, turn);
    if (this.wanting(key)) this.plan({ key, k: kk, back: { at, tn: turn, specAt: w.specAt }, none: true });
  }
  /** whether a runner was drawn within the last few frames @param {DrawnRunner} r */
  shownLately(r) { return this.frameNo - (behinds.get(r)?.seen ?? -99) < 3; }
  /** the size band a team's stand-ins are kept by @param {number} k */
  teamBand(k) { return Math.round(Math.log2(Math.max(2, k / (this.f || 1))) * 2); }
  /** a runner's very sprite, to be drawn: kept to stand in for them, and for their team, later @param {DrawnRunner} r @param {string} view
   * @param {number} fr @param {number} k @param {string | undefined} teamKey @param {Sprite} s @returns {Sprite} */
  // eslint-disable-next-line max-params -- a runner a frame: no object made to carry them
  shows(r, view, fr, k, teamKey, s) {
    let last = lasts.get(r);
    if (!last) lasts.set(r, (last = {}));
    if (s.k == null) s.k = k;
    const slot = SLOTS[view][fr], any = view === 's' ? 's*' : 'b*';
    last[slot] = this.instead(last[slot], s); last[any] = this.instead(last[any], s);
    if (teamKey) {
      const kb = this.teamBand(k);
      if (this.teamHas.length > 512) {
        for (const i of this.teamHas) { const t = this.teamAt[i]; if (t.s) this.less(t.s); t.s = null; }
        this.teamHas.length = 0; this.teamGen++;
      }
      this.teamA = this.teamIs(teamName(view, kb, teamKey, fr), s); this.teamB = this.teamIs(teamName(view, kb, teamKey, -1), s);
    }
    return s;
  }
  /** a team's last sprite under a number, now s @param {number} no @param {Sprite} s @returns {TeamAt} */
  teamIs(no, s) {
    const t = (this.teamAt[no] ??= { s: null });
    if (!t.s) this.teamHas.push(no);
    t.s = this.instead(t.s, s);
    return t;
  }
  /** a runner's sprite from behind if it is there already, not looked up where it is the one of the frame before; else null
   * @param {DrawnRunner} r @param {Behind} w @param {number} fr @param {number} k @param {number} turn
   * @returns {Sprite | null} */
  // eslint-disable-next-line max-params -- a runner a frame: no object made to carry them
  same(r, w, fr, k, turn) {
    const N = w.now;
    if (N.spr && N.fr === fr && N.k === k && N.turn === turn && N.pp === this && this.frameNo - N.no < LOOK_AGAIN && N.gen === this.teamGen && this.teamHas.length <= 512) {
      if (N.a && N.b) { N.a.s = this.instead(N.a.s, N.spr); N.b.s = this.instead(N.b.s, N.spr); } // (their team's last, as if looked up)
      return N.spr;
    }
    const key = w.keyAt(fr, k, turn);
    if (!this.cache.has(key)) { this.forget(N); return null; }
    const s = this.shows(r, 'b', fr, k, w.teamKey, /** @type {Sprite} */ (this.get(key, NONE, true)));
    N.spr = this.instead(N.spr, s); N.pp = this; N.k = k; N.fr = fr; N.turn = turn; N.no = this.frameNo; N.a = this.teamA; N.b = this.teamB; N.gen = this.teamGen;
    return s;
  }
  /**
   * Put a sprite on the frame with its origin at CSS point (x, y), snapped to whole art pixels;
   * its fine pixels go down when the frame is finished (compose). When a stand-in sprite from a
   * distant size band is used, scales it smoothly to kWant so runners never pulse in size.
   * @param {CanvasRenderingContext2D} ctx @param {Sprite} spr @param {number} x @param {number} y @param {number} [kWant]
   */
  // eslint-disable-next-line max-params -- optional kWant for stand-in size matching
  put(ctx, spr, x, y, kWant = spr.k) {
    this.shown++;
    const a = this.sc.dpr;
    const ratio = kWant && spr.k ? kWant / spr.k : 1;
    // Never blow up a tiny far sprite across the screen (only intentional tooBig sprites scale past 2.5x).
    if (ratio > 3 && spr.k && spr.k < this.art.height * 0.5) return;
    // within 3% of target size, keep 1:1 so the sprite stays on the crisp FineLayer instead of dropping to coarse proxy
    const sc = Math.abs(ratio - 1) > 0.03 ? ratio : 1; // never shown at a size not its own
    const X = Math.round(x * a) - spr.ox * sc, Y = Math.round(y * a) - spr.oy * sc;
    // (onto a canvas: its pixels needed on one now)
    const img = /** @type {CanvasImageSource} */ (/** @type {any} */ (ctx).isRec ? spr.cv : canvasOf(spr));
    const st = this.sc.steady;
    if (st && (st.x || st.y)) {
      const G = /** @type {any} */ (ctx), T = G.isRec ? G.m : turnOf6(ctx.getTransform());
      if (T[1] || T[2] || Math.abs(T[0] - a) > 1e-6 || Math.abs(T[3] - a) > 1e-6) st.figure(spr.cv, X, Y, sc, T); else st.figure(spr.cv, X + T[4], Y + T[5], sc);
    }
    const L = this.layer, w = (spr.pw * sc) / a, h = (spr.ph * sc) / a;
    if (!L) {
      // (upright, as all but a runner falling or on a bank are: straight into the 3D picture's list)
      const g = /** @type {any} */ (ctx), m = g.isRec ? g.m : null, x0 = X / a, y0 = Y / a;
      if (m && !m[1] && !m[2]) g.g.figure(img, m[0] * x0 + m[4], m[3] * y0 + m[5], m[0] * (x0 + w) + m[4], m[3] * (y0 + h) + m[5], g.globalAlpha, g.d);
      else ctx.drawImage(img, x0, y0, w, h);
      return;
    }
    const ga = ctx.globalAlpha, m = ctx.getTransform();
    // the fine grid needs the sprite square to the art grid at its own size
    const square = sc === 1 && !m.b && !m.c && Math.abs(m.a - a) < 1e-6 && Math.abs(m.d - a) < 1e-6
      && Number.isInteger(m.e) && Number.isInteger(m.f);
    if (!square) { ctx.drawImage(img, X / a, Y / a, w, h); return; }
    const f = this.f;
    const rec = { spr, cx: X + m.e, cy: Y + m.f, fx: Math.round((x * a + m.e) * f) - spr.ox * f,
        fy: Math.round((y * a + m.f) * f) - spr.oy * f };
    if (ga >= 0.78) {
      ctx.globalAlpha = 1; // a hint of haze is dropped rather than lose the detail
      ctx.drawImage(img, X / a, Y / a, w, h);
      ctx.globalAlpha = ga;
      L.add(rec);
      return;
    }
    const under = new Uint32Array(ctx.getImageData(rec.cx, rec.cy, spr.pw, spr.ph).data.buffer);
    ctx.drawImage(img, X / a, Y / a, w, h);
    L.add({ ...rec, alpha: ga }, under);
  }
  /** the art frame as drawn, before the palette pass: where people still show @param {ImageData} img */
  look(img) { this.layer?.look(new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height)); }
  /**
   * The finished art frame (after the palette pass) is on `out` at A device pixels per art pixel:
   * draw the people's fine pixels over it.
   * @param {CanvasRenderingContext2D} out @param {ImageData} img @param {number} A @param {number} [dx] @param {number} [dy] its offset on screen
   */
  compose(out, img, A, dx = 0, dy = 0) {
    const L = this.layer;
    if (!L?.compose(new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height))) return;
    const f = this.f, FW = L.w * f, FH = L.h * f;
    // two canvases in turn: the one drawn from last frame may still be held by the screen, and
    // writing into it would copy all of it first
    const k = (this.ovk ^= 1);
    let ov = this.ovs[k];
    if (ov?.width !== FW || ov.height !== FH) {
      ov = this.ovs[k] = document.createElement('canvas'); ov.width = FW; ov.height = FH;
    }
    const ox = /** @type {CanvasRenderingContext2D} */ (ov.getContext('2d', { willReadFrequently: true })), s = A / f;
    // box by box (people far apart are in boxes of their own): only what they cover is copied
    for (const [x0, y0, x1, y1] of L.boxes) {
      const w = x1 - x0, h = y1 - y0, part = new ImageData(w, h), d = new Uint32Array(part.data.buffer);
      for (let y = 0; y < h; y++) d.set(L.buf.subarray((y0 + y) * FW + x0, (y0 + y) * FW + x1), y * w);
      ox.putImageData(part, x0, y0); // the whole box, empty cells too
    }
    out.save(); out.setTransform(1, 0, 0, 1, 0, 0); out.imageSmoothingEnabled = false;
    for (const [x0, y0, x1, y1] of L.boxes) out.drawImage(ov, x0, y0, x1 - x0, y1 - y0, x0 * s + dx, y0 * s + dy, (x1 - x0) * s,
        (y1 - y0) * s);
    out.restore();
    L.clear();
  }

  /**
   * The side view: (x, y) the ground below the hip, kpx CSS pixels per meter. False if it is left
   * to the plain drawing.
   * @param {CanvasRenderingContext2D} ctx @param {DrawnRunner} r @param {number} x @param {number} y
   * @param {number} kpx @param {SideOpts} o @param {(run?: number) => Pose} poseFn the unusual pose
   */
  // eslint-disable-next-line max-params -- the call shape scene.js uses
  side(ctx, r, x, y, kpx, o, poseFn) {
    if (r.tp && sprintArt.side) { sprintArt.side(this, ctx, r, x, y, kpx); return true; }
    const f = this.f, fast = this.sc.timeScale >= 8, crew = this.toWorker();
    if (fast && crew) this.most = 0; // (the workers make them: here one a frame at most)
    const kTrue = kpx * this.sc.dpr * f; // fine pixels per meter
    const k = (this.tooBig(kTrue / f) ? pband(this.art.height * (this.tallest() - 0.02)) : pband(kTrue / f)) * f; // huge: baked smaller, scaled up
    const odd = !!(o.down || o.dip || o.jp), rawFr = frameOf(o.phase), fr = this.sc.timeScale >= 16 ? (rawFr & ~1) : rawFr;
    const w = besideOf(r, o, k, this.sc.race?.t ?? 0), lean = leanStep(o.lean), key = nameAt(w, fr, lean);
    // (there already, as most are: nothing to be made ready for making one)
    const spr = !odd && this.cache.has(key) ? this.shows(r, 's', fr, k, w.teamKey, /** @type {Sprite} */ (this.get(key, NONE, true)))
      : this.sideMade(r, w, { fr, lean, key, odd }, o, poseFn);
    if (!spr) return false;
    this.put(ctx, spr, x, y, kTrue);
    // (at speed half of them one frame, half the next: each frame of the stride is shown for two or so)
    const turn = !crew || !fast || !((w.id + this.frameNo) & 1);
    if (!odd && turn && this.planning()) this.planSide(r, w, fr, lean, o);
    return true;
  }
  /**
   * side() where the sprite isn't there yet: made, or another to stand in for it (null: neither).
   * @param {DrawnRunner} r @param {Beside} w @param {{ fr: number, lean: number, key: string, odd: boolean }} at @param {SideOpts} o
   * @param {(run?: number) => Pose} poseFn @returns {Sprite | null}
   */
  // eslint-disable-next-line max-params -- side()'s own, in two
  sideMade(r, w, { fr, lean, key, odd }, o, poseFn) {
    const f = this.f, k = w.k, down = o.down ?? 0, dip = o.dip ?? 0;
    const make = () => {
      if (!odd) return this.sprite(boxFor(k, f, 1.8, 2.4), drawOf(sideSpec(r, w, fr, lean)), this.ss(k), key);
      const pose = poseFn(w.run);
      return this.sprite(boxFor(k, f, down ? 4.2 : 1.8, 2.4), (x, X, Y) => {
        x.translate(X, Y); x.scale(k, -k);
        if (down) { x.translate(0, -0.06 * down); x.rotate(-down * 1.45); } else if (dip) x.rotate(-dip * 0.95);
        drawRunnerFigure(x, pose, r.ath.look, kitFor(r.team),
            { wear: o.wear, phase: o.phase, noBib: k < 14, baton: r.baton, head: headAt(k), px: 1 / k,
                headband: headband(r) });
      }, this.ss(k));
    };
    if (odd) return this.fresh(make) ?? make();
    // (made ahead: taken whatever room this frame has left, there is nothing left to make)
    const got = this.ahead.has(key) ? this.get(key, make, true) : null;
    if (got) got.k = k;
    return this.held(r, { view: 's', fr, k, key, teamKey: w.teamKey }, make);
  }
  /**
   * What a runner seen from the side will want next, planned: the next two frames of their stride, each shown for two
   * frames or so, leaning as they will on the slope they'll be on by then. The next one first: there are at times more
   * wanted than can be made, and this frame's, where another stood in for it, would mostly come back too late (last, so,
   * for whoever stands still). Asked for again until all are made or being made, since only so many are taken at once.
   * With no workers, in the page's spare time: this one and the next two, asked for once.
   * @param {DrawnRunner} r @param {Beside} w @param {number} fr their frame now @param {number} lean @param {SideOpts} o
   */
  planSide(r, w, fr, lean, o) {
    // (their lean 1, 3 and 5 frames on)
    const k = w.k, key = nameAt(w, fr, lean), q = this.toWorker() ? o.leanIn : undefined;
    const L = q ? [leanStep(q(1)), leanStep(q(3)), leanStep(q(5))] : [lean, lean, lean];
    const keyAt = (/** @type {number} */ at, /** @type {number} */ l) => nameAt(w, at, l), specAt = (/** @type {number} */ at, /** @type {number} */ l) => sideSpec(r, w, at, l);
    const had = this.cache.has(key), by = this.sc.timeScale >= 16 ? 2 : 1, was = sides.get(r);
    if (had && was?.key === key && was.a === L[0] && was.b === L[1] && was.c === L[2]) return;
    let missing = false;
    const want = (/** @type {string} */ next, /** @type {() => Spec} */ spec, /** @type {number} */ late) => {
      if (!this.wanting(next)) return;
      missing = true;
      this.plan({ key: next, k: k / late, box: boxFor(k, this.f, 1.8, 2.4), spec: spec(), o: this.ss(k), guess: late > 1 ? 1 : 0 });
    };
    if (!this.toWorker()) {
      for (let j = 0; j < 3; j++) { const at = (fr + j * by) % 8; want(keyAt(at, L[0]), () => specAt(at, L[0]), j + 1); }
      sides.set(r, { key, a: L[0], b: L[1], c: L[2] });
      return;
    }
    // (no room for more: only the surest asked for, and the rest next frame)
    const full = () => this.going.size + this.sends.length >= crewRoom();
    for (const [j, late] of [[1, 1], [2, 2], [0, 3]]) {
      if (late > 1 && full()) { missing = true; break; }
      const at = (fr + j * by) % 8;
      if (j || had) want(keyAt(at, L[j]), () => specAt(at, L[j]), late);
    }
    if (!had && !full()) want(key, () => specAt(fr, lean), 4);
    if (!missing) sides.set(r, { key, a: L[0], b: L[1], c: L[2] });
  }
  /**
   * What a runner seen from behind will want next, planned: the next two frames of the stride at this size, and, if
   * they are about to be another size (by how fast they have been growing or shrinking), at that one too. The worker's
   * sprites come back a frame or two after they are asked for, so one planned a single frame ahead came too late.
   * And turned the way they're about to be, coming around a bend.
   * @param {DrawnRunner} r @param {number[]} at [k, fr, kTrue, turn, ang, bonk] their size and frame now, their size to the pixel, how they're
   * turned, the angle that comes from, and 1 if they're spent
   * @param {(at: number, kk: number, tn: number) => string} keyAt @param {(at: number, kk: number, tn: number) => Spec} specAt
   */
  planNext(r, [k, fr, kTrue, turn, ang, bonk], keyAt, specAt) {
    const f = this.f;
    let was = sizes.get(r);
    // (how much 1 / size grows a frame, smoothed; a jump is a cut of the camera, not growth)
    if (was) { const d = 1 / kTrue - 1 / was.t; was.v = was.v * 0.7 + (Math.abs(kTrue - was.t) < was.t * 0.1 ? d : 0) * 0.3; was.t = kTrue; }
    else sizes.set(r, (was = { t: kTrue, v: 0, code: -1, p: r.phase, w: 0, a: ang, da: 0 }));
    { const d = ang - was.a; was.a = ang; was.da = was.da * 0.7 + (Math.abs(d) < 0.2 ? d : 0) * 0.3; }
    // (how far on the stride goes a frame, smoothed; less than nothing or most of a stride is a jump)
    { const d = r.phase - was.p; was.p = r.phase; if (d > 0 && d < 5) was.w = was.w ? was.w * 0.7 + d * 0.3 : d; }
    if (!this.planning()) return;
    const { a, da, v } = was, cssK = this.sc.dpr * f;
    // (how they'll be turned some frames on)
    if (was.w > FAST) { this.planFast(r, was, k, keyAt, specAt); return; }
    // (at 16x and over the stride goes two frames at a time (back): the frame after this one is never asked for)
    const by = (this.sc.timeScale ?? 1) >= 16 ? 2 : 1, n1 = (fr + by) % 8, n2 = (fr + 2 * by) % 8;
    const soon = sizeOn(kTrue, v, SOON) / f, k2 = soon < 1 || this.tooBig(soon) ? k : this.sizeFor(r, soon) * f, t2 = turnOf(a + da * SOON, sizeOn(kTrue, v, SOON) / cssK);
    // (planned already from this frame of the stride at these sizes: five names made and looked up a runner, every
    // frame, were most of a millisecond in a slow one)
    const code = (((k * 8192 + k2) * 16 + fr + (by - 1) * 8) * 25 + (turn + 2) * 5 + t2 + 2) * 2 + bonk;
    if (was.code === code) return;
    was.code = code;
    this.planThese(r, [n1, n2, fr], [k, k2], [turn, t2], was, keyAt, specAt);
  }
  /** planNext's, once there is something new to ask for: the next two frames of the stride (n1, n2), at the size and turn they are
   * now and those they're about to be @param {DrawnRunner} r @param {number[]} at @param {number[]} size @param {number[]} turns
   * @param {{ code: number, w: number }} from @param {(at: number, kk: number, tn: number) => string} keyAt
   * @param {(at: number, kk: number, tn: number) => Spec} specAt */
  // eslint-disable-next-line max-params -- planNext's own, and what it found
  planThese(r, [n1, n2, fr], [k, k2], [turn, t2], from, keyAt, specAt) {
    // (frames until the next pose, and the one after)
    const w = Math.max(from.w, 1e-3), P = Math.PI / 4, d1 = Math.min(30, (P - (((r.phase % P) + P) % P)) / w), d2 = d1 + P / w;
    const next = (/** @type {number} */ at, /** @type {number} */ kk, /** @type {number} */ due, tn = turn) => {
      const key = keyAt(at, kk, tn);
      if (this.wanting(key)) this.plan({ key, k: kk, back: { at, tn, specAt }, due, from, held: covered(r, at, kk) });
    };
    next(n1, k, d1); next(n2, k, d2);
    // (another size or turn is some frames off yet: SOON at most)
    const o1 = Math.max(d1, SOON - 2), o2 = Math.max(d2, SOON - 2), o0 = SOON - 2;
    if (k2 !== k) { next(n1, k2, o1); next(n2, k2, o2); next(fr, k2, o0); }
    if (t2 !== turn) { next(n1, k, o1, t2); next(fr, k, o0, t2); next(n2, k, o2, t2); }
  }
  /**
   * planNext at speed, when a runner is at another pose nearly every frame and passes some by: the pose and the size
   * they'll be at in each of the next few frames, and no others @param {DrawnRunner} r
   * @param {{ t: number, v: number, w: number, a: number, da: number }} was planNext's: their true size and how much 1 / it grows a frame, how far
   * the stride goes a frame, the angle they face and how much it turns a frame @param {number} k the size drawn at
   * @param {(at: number, kk: number, tn: number) => string} keyAt @param {(at: number, kk: number, tn: number) => Spec} specAt
   */
  planFast(r, was, k, keyAt, specAt) {
    // (numbers read here from the one object, and each picture asked for by a method: lists of them and a function made for every runner, four
    // times over, were the most garbage of anything in a picture at speed)
    const f = this.f, two = this.sc.timeScale >= 16, crew = this.toWorker(), cssK = this.sc.dpr * f, { t: kTrue, v, w, a, da } = was, phase = r.phase;
    for (let j = 1; j <= AHEAD_BY; j++) {
      const raw = frameOf(phase + w * j), at = two ? raw & ~1 : raw, big = sizeOn(kTrue, v, j), s = big / f;
      const css = big / cssK, turned = a + da * j, kk = s < 1 || this.tooBig(s) ? k : pband(s) * f, tn = turnOf(turned, css);
      this.wantFast(r, at, kk, tn, j, keyAt, specAt);
      // (so near the next pose, size or turn that a little more or less makes it that one: that too, once there is room. Two in three
      // of those still made on the page were next to the one asked for)
      if (!crew) continue; // (made here, they'd only be more to make)
      const e = 0.02 + 0.03 * j;
      for (let by = -e, n = 0; n < 2; n++, by = e) {
        const r1 = frameOf(phase + w * j + (by * Math.PI) / 4), a1 = two ? r1 & ~1 : r1, s1 = s * (1 + by / 5), k1 = s < 1 || this.tooBig(s1) ? kk : pband(s1) * f, t1 = turnOf(turned + by / 5, css);
        if (a1 !== at) this.wantFast(r, a1, kk, tn, j + 3, keyAt, specAt);
        if (k1 !== kk) this.wantFast(r, at, k1, tn, j + 3, keyAt, specAt);
        if (t1 !== tn) this.wantFast(r, at, kk, t1, j + 3, keyAt, specAt);
      }
    }
  }
  /** one of planFast's, asked for if it's neither made nor being made @param {DrawnRunner} r @param {number} at @param {number} kk @param {number} tn
   * @param {number} due @param {(at: number, kk: number, tn: number) => string} keyAt @param {(at: number, kk: number, tn: number) => Spec} specAt */
  // eslint-disable-next-line max-params -- in one object they'd be garbage again
  wantFast(r, at, kk, tn, due, keyAt, specAt) {
    const key = keyAt(at, kk, tn);
    if (this.wanting(key)) this.plan({ key, k: kk, back: { at, tn, specAt }, due, held: covered(r, at, kk) });
  }
  /**
   * The pictures a runner not in the picture yet will come into it with, planned (chaseRunner.js coming).
   * @param {DrawnRunner} r @param {BackOpts} o @param {number} step how far their stride goes a frame
   * @param {{ j: number, k: number, turn: number }[]} L how many frames on, their size (pixels a meter) and turn then @param {number} n how many of L
   */
  soon(r, o, step, L, n) {
    if (!(step >= 0 && step < 5) || !this.toWorker() || !this.planning()) return; // (with no worker they'd be made here: no more of them than are drawn)
    const f = this.f, w = behindOf(r, o), two = this.sc.timeScale >= 16;
    for (let i = 0; i < n; i++) {
      const { j, k: s, turn } = L[i], kArt = s * this.sc.dpr;
      if (this.tooBig(kArt)) continue;
      const k = pband(kArt) * f, raw = frameOf(r.phase + step * j), at = two ? raw & ~1 : raw, key = w.keyAt(at, k, turn);
      if (this.wanting(key)) this.plan({ key, k, back: { at, tn: turn, specAt: w.specAt }, due: j, held: covered(r, at, k) });
    }
  }
  /** the size band (art pixels a meter) next after kb going up (dir 1) or down (-1) @param {number} kb @param {number} dir */
  nextBand(kb, dir) {
    for (let t = kb, i = 0; i < 40; i++) { t *= dir > 0 ? 1.02 : 1 / 1.02; const b = pband(t); if (b !== kb) return b; }
    return 0;
  }
  /** an unusual pose, baked fresh if there is room @param {() => Sprite} make */
  fresh(make) { return this.room() ? make() : null; }

  /**
   * A spectator facing the camera (the camera behind): (x, y) the feet, s CSS pixels per meter.
   * Six frames of clapping, cheering or waving.
   * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} s
   * @param {Fan} sp @param {number} t @param {{ cold?: boolean }} o
   */
  // eslint-disable-next-line max-params -- the call shape chase.js and chaseScenery.js use
  fan(ctx, x, y, s, sp, t, o) {
    // baked in 12% size steps and put down at the fan's true size, so nobody grows or shrinks in
    // jumps as the camera comes up on them; never left to the plain drawing, which looks different
    const f = this.f, kTrue = s * this.sc.dpr * f, kArt = kTrue / f;
    if (kArt * sp.h < 2) return false; // under two pixels tall: a dot either way
    const big = this.tooBig(kArt), k = (big ? pband(this.art.height * (this.tallest() - 0.02)) : pband(kArt)) * f, cold = !!o.cold;
    const fr = this.cheerAt(sp, t);
    let q = this.fanQ.get(sp);
    if (!q) this.fanQ.set(sp, (q = { k: 0, at: 0, cold, key: '', z: 0, no: -2, last: 0, dir: 0, code: -1, touched: -1 }));
    const at = fanMoves(sp, k) ? fr : 0;
    if (q.k !== k || q.at !== at || q.cold !== cold) { q.k = k; q.at = at; q.cold = cold; q.key = fanKey(sp, k, at, cold); q.touched = -1; }
    let spr = this.cache.use(q.key);
    if (spr) {
      // (most frames: the picture they had last frame, only marked as used)
      spr.k = k; spr.seen = this.frameNo; this.fanFor(k, spr);
      if (q.touched < 0 || this.frameNo - q.touched >= 32) this.fanHas(sp, q, spr);
    } else {
      spr = this.fanMade(sp, q, kArt, fr) ?? undefined;
      if (!spr) return false;
    }
    this.put(ctx, spr, x, y, kTrue);
    if (!sp.sign && !big) this.planFan(sp, q, sp.cheer > 0.4 ? fr : 0, kTrue);
    return true;
  }
  /** the moment of a fan's cheer, of six: held at 8x and over @param {Fan} sp @param {number} t */
  cheerAt(sp, t) { return this.sc.timeScale >= 8 ? 0 : ((Math.floor(((t * 7 + sp.seed) / (Math.PI * 2)) * 6) % 6) + 6) % 6; }
  /** a fan still drawn with the ground (farFans.js) but near being drawn here: their next sizes planned, as fan() plans them @param {Fan} sp @param {number} s
   * @param {number} t @param {boolean} cold */
  fanSoon(sp, s, t, cold) {
    if (sp.sign) return;
    const kTrue = s * this.sc.dpr * this.f, k = pband(kTrue / this.f) * this.f;
    let q = this.fanQ.get(sp);
    if (!q) this.fanQ.set(sp, (q = { k: 0, at: 0, cold, key: '', z: 0, no: -2, last: 0, dir: 0, code: -1, touched: -1 }));
    if (q.k !== k || q.at !== 0 || q.cold !== cold) { q.k = k; q.at = 0; q.cold = cold; q.key = fanKey(sp, k, 0, cold); q.touched = -1; }
    this.planFan(sp, q, sp.cheer > 0.4 ? this.cheerAt(sp, t) : 0, kTrue);
  }
  /** the picture a fan has now, the newest of those kept to stand in for one not made yet @param {Fan} sp @param {FanSeen} q @param {Sprite} spr */
  fanHas(sp, q, spr) {
    q.touched = this.frameNo;
    this.instead(this.fans.use(sp.seed), spr); this.fans.set(sp.seed, spr);
    // the fans seen longest ago are let go (all at once, every fan was made again)
    if (this.fans.size > 3000) for (let p = this.fans.first; p && this.fans.size > 2400; p = this.fans.first) { const o = /** @type {Sprite} */ (p.value); this.fans.delete(p.key); this.less(o); }
  }
  /** the last fan of a size, now this one @param {number} k @param {Sprite} spr */
  fanFor(k, spr) { const o = this.fanAt.get(k); if (o !== spr) this.fanAt.set(k, this.instead(o, spr)); }
  /** a fan's picture where it isn't there yet: made, or another to stand in (null: neither) @param {Fan} sp @param {FanSeen} q
   * @param {number} kArt how big they are, in art pixels a meter @param {number} fr the moment they are in @returns {Sprite | null} */
  fanMade(sp, q, kArt, fr) {
    const f = this.f, k = q.k;
    let last = this.fans.get(sp.seed);
    // a far-off bake blown up reads as blocks; at high speed (the crowd going by in a blur) a bigger step is let go
    const lim = (this.sc.timeScale ?? 1) > 2 ? 0.6 : 0.3;
    if (last && Math.abs((last.k ?? 0) / k - 1) > lim) last = undefined;
    // nor a far-off one baked as a few blocks (spectators.js fanBlocks) blown up for one now drawn in full: a gray
    // box with a hand
    if (last && ((last.k ?? 0) * sp.h < 10) !== (k * sp.h < 10)) last = undefined;
    const nearFan = kArt * sp.h >= 6;
    // (one near enough to make out, with no picture to stand in, is made whatever the frame has spent: left to the plain
    // drawing they flashed without outlines, and what is drawn plain can't go into the 3D picture, so it was copied to
    // the canvas once more, up to three times a frame where a pack was bunched)
    if ((nearFan && !last) || this.bt < 2.5) {
      const spr = this.get(q.key, () => this.sprite(boxFor(k, f, 1.5, sp.h + 0.6), drawOf(fanSpec(sp, k, fr, q.cold)), this.ss(k), q.key), true);
      if (spr) { spr.k = k; spr.seen = this.frameNo; this.ff++; this.fanFor(k, spr); this.fanHas(sp, q, spr); }
      return spr;
    }
    const spr = last ?? (nearFan ? null : this.fanAt.get(k)) ?? null;
    if (spr && spr === last) spr.seen = this.frameNo;
    return spr;
  }
  /**
   * What a fan will want next, planned (as planNext a runner's): the next size the way they're going (the lens coming
   * up on them), and the next moment of their cheer. Not the man with the sign: his board's lettering is the page's.
   * @param {Fan} sp @param {FanSeen} m @param {number} fr the moment of their cheer @param {number} kTrue their size to the pixel
   */
  planFan(sp, m, fr, kTrue) {
    const f = this.f, { k, cold } = m, code = k * 8 + fr;
    // (how much nearer they came since last frame: 1 / size goes evenly, as they stand still)
    const z = 1 / kTrue, v = m.no === this.frameNo - 1 ? z - m.z : 0;
    m.z = z; m.no = this.frameNo;
    // (coming or going, as is seen the frame after they first are: their next size is asked for then, not made here when it comes)
    if (!m.dir && v) { m.dir = v < 0 ? 1 : -1; m.code = -1; }
    if (m.code === code) return; // (planned already at this size and moment)
    if (m.last && m.last !== k) m.dir = Math.sign(k - m.last);
    m.last = k;
    if (!this.planning((k / f) * sp.h >= 6)) return;
    m.code = code;
    const dir = m.dir, cheer = sp.cheer > 0.4;
    // (each asked for only if it is neither there nor on its way: most are)
    const want = (/** @type {number} */ kk, /** @type {number} */ at, /** @type {boolean | undefined} */ near) => {
      if (this.blocksFar && (kk / f) * sp.h < BLOCKS) return;
      const key = fanKey(sp, kk, at, cold);
      if (this.wanting(key)) this.plan({ key, k: kk, box: boxFor(kk, f, 1.5, sp.h + 0.6), spec: fanSpec(sp, kk, at, cold), o: this.ss(kk), near });
    };
    // (two sizes on: at speed the lens comes up on a fan a size a frame or two, sooner than one size on is made and back)
    for (let kk = k, i = 0; dir && i < 2; i++) {
      kk = this.nextBand(kk / f, dir) * f;
      if (!(kk > 0) || this.tooBig(kk / f)) break;
      want(kk, fanMoves(sp, kk) ? fr : 0, (kk / f) * sp.h >= 6);
    }
    // (at 32x they come up more than two sizes in a frame or two: the sizes they'll be at then, too)
    const two = dir > 0 ? this.nextBand(this.nextBand(k / f, 1), 1) * f : 0;
    for (let n = 2, was = two; two && v < 0 && n <= 4; n++) {
      const t = z + v * n, kk = t > 0 && !this.tooBig(1 / t / f) ? pband(1 / t / f) * f : 0;
      if (!kk) break;
      if (kk <= was) continue;
      was = kk;
      want(kk, fanMoves(sp, kk) ? fr : 0, (kk / f) * sp.h >= 6);
    }
    // (at 8x and over they hold one moment of it: fan)
    if (cheer && !(this.sc.timeScale >= 8) && fanMoves(sp, k)) want(k, (fr + 1) % 6, undefined);
  }

  /**
   * A fan in a side-view crowd: at [x, y, s] the feet and CSS pixels per meter; the fan, the
   * moment of their cheer and a key naming the pair (sideScenery.js). Near the course they face
   * the camera; far back they are small side-on figures.
   * @param {CanvasRenderingContext2D} ctx @param {number[]} at @param {{ sp: Fan, t: number, key: number }} P
   */
  crowd(ctx, [x, y, s], { sp, t, key }) {
    const f = this.f, kTrue = s * this.sc.dpr * f, kArt = kTrue / f;
    if (kArt * sp.h < 3) return false;
    const k = (this.tooBig(kArt) ? pband(this.art.height * (this.tallest() - 0.02)) : pband(kArt)) * f;
    const front = sp.h * s >= 20, cold = !!this.sc.cold, close = !!this.sc.press, ck = `c${key}|${k}|${front ? 1 : 0}|${cold ? 1 : 0}${close ? 'p' : ''}`;
    let last = this.crowds.get(key);
    if (last && Math.abs((last.k ?? 0) / k - 1) > 0.3) last = undefined;
    const had = this.cache.has(ck), canBake = this.bt < 2.5;
    let spr = had || canBake ? this.get(ck, () => this.sprite(boxFor(k, f, 1.5, sp.h + 0.75), (x, X, Y) => {
      if (front) drawSpectatorFront(x, X, Y, k, sp, t, { cold, close });
      else drawSpectator(x, X, Y, k, sp, t);
    }, this.ss(k)), canBake) : null;
    if (spr) { spr.k = k; this.crowds.set(key, this.instead(this.crowds.get(key), spr)); this.fanFor(k, spr); } else spr = last ?? this.fanAt.get(k) ?? null;
    if (!spr) return false;
    this.put(ctx, spr, x, y, kTrue);
    return true;
  }

  /**
   * A runner who has stopped past the line (afterLine.js), in a pose of its own: at [x, y, s]; key: which, wide: how wide it is, m; draw(g, k) in meters, y up.
   * The last picture they had of the same pose stands in for one there is no time to make this frame.
   * @param {CanvasRenderingContext2D} ctx @param {DrawnRunner} r @param {number[]} at @param {{ key: string, wide: number }} P @param {(g: CanvasRenderingContext2D, k: number) => void} draw
   */
  // eslint-disable-next-line max-params -- as side() and back() are
  pose(ctx, r, [x, y, s], { key, wide }, draw) {
    const f = this.f, kTrue = s * this.sc.dpr * f, k = (this.tooBig(kTrue / f) ? pband(this.art.height * (this.tallest() - 0.02)) : pband(kTrue / f)) * f, ck = `z${/** @type {any} */ (r).idx}|${r.ath.id ?? r.ath.name ?? ''}|${key}|${k}`;
    const what = key.replace(/[^a-z].*/, ''), had = this.rests.get(r), last = had?.what === what ? had.spr : undefined, near = !!last && Math.abs((last.k ?? 0) / k - 1) < 0.3;
    const spr = this.get(ck, () => this.sprite(boxFor(k, f, wide, 2.5), (g, X, Y) => { g.translate(X, Y); g.scale(k, -k); g.lineJoin = 'round'; g.lineCap = 'round'; draw(g, k); }, this.ss(k)), !near || this.bt < 2.5) ?? last;
    if (!spr) return false;
    if (spr !== had?.spr) { spr.k = k; this.rests.set(r, { what, spr: this.instead(had?.spr, spr) }); }
    this.put(ctx, spr, x, y, kTrue);
    return true;
  }

  /**
   * The camera behind: (x, y) the ground between the feet, s CSS pixels per meter.
   * @param {CanvasRenderingContext2D} ctx @param {DrawnRunner} r @param {number} x @param {number} y
   * @param {number} s @param {BackOpts} o @param {number} [ang] how far they face from the lens's line (turnOf), for how they'll be turned next
   */
  // eslint-disable-next-line max-params -- the call shape chase.js uses
  back(ctx, r, x, y, s, o, ang = 0) {
    if (r.tp && sprintArt.back) { sprintArt.back(this, ctx, r, x, y, s); return true; }
    const f = this.f, w = behindOf(r, o), kTrue = s * this.sc.dpr * f, big = this.tooBig(kTrue / f);
    // right by the lens: baked at the biggest size that fits and scaled up, so still pixel art
    const k = (big ? pband(this.art.height * (this.tallest() - 0.02)) : this.sizeFor(r, kTrue / f)) * f;
    const rawFr = frameOf(r.phase), fr = this.sc.timeScale >= 16 ? (rawFr & ~1) : rawFr, odd = !!o.hurdle, turn = o.turn ?? 0;
    if (odd) this.forget(w.now);
    w.seen = this.frameNo;
    // (there already, as most are: nothing made to make it with)
    const spr = (odd ? null : this.same(r, w, fr, k, turn)) ?? this.backNew(r, w, [fr, k, turn], odd ? '' : w.keyAt(fr, k, turn), big);
    if (spr) this.put(ctx, spr, x, y, kTrue);
    if (odd) return !!spr;
    if (!big) {
      NOW[0] = k; NOW[1] = fr; NOW[2] = kTrue; NOW[3] = turn; NOW[4] = ang; NOW[5] = o.bonk ? 1 : 0;
      // (one with no picture yet too: at speed this frame's pose is gone by when it comes back, and with no more than that
      // asked for they were without one frame after frame)
      this.planNext(r, NOW, w.keyAt, w.specAt);
    }
    if (!spr) return false;
    // before the gun (the start sheet up), the rest of the stride is made, so the start has
    // nothing new to make all at once
    if (this.sc.race?.t === 0 && this.bt < 4) this.backRest(w, [fr, k, turn]);
    return true;
  }
  /** back()'s sprite where it isn't made yet, or is an unusual pose (no key): made, or another to stand in for it, or none
   * @param {DrawnRunner} r @param {Behind} w @param {number[]} at [fr, k, turn] @param {string} key @param {boolean} big @returns {Sprite | null} */
  // eslint-disable-next-line max-params -- back's own
  backNew(r, w, [fr, k, turn], key, big) {
    const f = this.f, { o, look, kit } = w;
    if (!key) {
      const make = () => this.sprite(boxFor(k, f, 1.5, 2.05), (x, X, Y) => drawRunnerBack(x, X, Y, k, r.phase, look, kit, { ...o, run: w.run, head: 1.1, px: 1 / k,
        headband: headband(r) }), this.ss(k), '');
      return this.fresh(make) ?? make();
    }
    const box = () => boxFor(k, f, 0.95, 2.05);
    const queue = () => { if (!big) this.plan({ key, k, box: box(), spec: w.specAt(fr, k, turn), o: this.ss(k) }); };
    return this.held(r, { view: 'b', fr, k, key, teamKey: w.teamKey, queue, own: () => this.readyOf(r, w, [fr, k, turn]) }, () => this.sprite(box(), drawOf(w.specAt(fr, k, turn)), this.ss(k), key));
  }
  /** a picture of this very runner made ahead and not used yet, the likest there is to the one wanted
   * @param {DrawnRunner} r @param {Behind} w @param {number[]} at [fr, k, turn] @returns {Sprite | null} */
  readyOf(r, w, [fr, k, turn]) {
    const e = this.likest(r, k, fr, turn);
    if (e) {
      const s = this.get(e.key, () => this.sprite(boxFor(e.k, this.f, 0.95, 2.05), drawOf(w.specAt(e.at, e.k, e.tn)), this.ss(e.k), e.key), true);
      if (s) { s.k ??= e.k; return s; }
    }
    return null;
  }
  /** the next of a runner's stride not made yet, made @param {Behind} w @param {number[]} at [fr, k, turn] */
  backRest(w, [fr, k, turn]) {
    for (let j = 1; j < 8; j++) {
      const at = (fr + j) % 8, kk = w.keyAt(at, k, turn);
      if (this.cache.has(kk)) continue;
      const sp = this.get(kk, () => this.sprite(boxFor(k, this.f, 0.95, 2.05), drawOf(w.specAt(at, k, turn)), this.ss(k), kk), true); /** @type {Sprite} */ (sp).k = k;
      break;
    }
  }
}
