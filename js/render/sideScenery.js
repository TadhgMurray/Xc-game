// The side view of a cross country race: the sky, the layered tree lines, the field (patchy,
// mown and trampled grass, fallen leaves), the running line worn to earth or churned to mud,
// long shadows, the crowd and the race-day furniture. scene.js calls in here from small hooks;
// track and indoor races never build any of this. Everything is seeded from the course and the
// position on it (or built once into canvases), so nothing shimmers from frame to frame.
// The textures are made in sideSky.js and sideCamp.js, the course surface is painted in
// sideCourse.js and the crowd and furniture are in sideCrowd.js.

import { clamp, mix, shade, rgba, RNG } from '../util.js';
import { cut } from './softClip.js';
import { TAU, canvas, hash, vn } from './sceneryShared.js';
import { ROOF_SOLID, hungBough, treeBand } from './pixelArt.js';
import { hazeCopy, makeClouds, midTreeSteps, makeCanopy, roofOf, makeBlobs, makeShadow, makeLitter,
    softBlob } from './sideSky.js';
import { makeClusters } from './sideCamp.js';
import { lidarPending } from './lidar.js';
import { sideWoods } from './sideWoods.js';
import { mown } from './sideCourse.js';
import { laidAt, onLaid } from './sideMapped.js';

export { sideCourse, drawPuddle, lineAt, lineC } from './sideCourse.js';
export { sideCrowd, sideFurniture, sideCourseItems } from './sideCrowd.js';

/** @typedef {import('./sceneryShared.js').SideScene} SideScene */
/** @typedef {import('./sceneryShared.js').TeamLook} TeamLook */
/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {'clear' | 'overcast' | 'rain' | 'fog'} SkyKind */
/** @typedef {{ type: 'tree', s: number, d: number, h: number, spr: HTMLCanvasElement, woods: boolean, low?: boolean }} TreeItem low: a plant under the trees */
/**
 * The side view's own state (Scene.side): its textures, made once per layout, and what it keeps
 * between frames. scene.js and pixelGround.js read clouds, far, mid, canopy, blobs, litter,
 * shadow and soil.
 * @typedef {{ real: boolean, pixel: boolean, sky: SkyKind, cool: string, us: boolean, teams: TeamLook[],
 *   clouds: HTMLCanvasElement, far: HTMLCanvasElement, mid: HTMLCanvasElement,
 *   blobs: Record<import('./sideSky.js').BlobKind, HTMLCanvasElement[]>, litter: HTMLCanvasElement[] | null,
 *   shadow: HTMLCanvasElement[] | null, clusters: import('./sideCamp.js').Cluster[], hills?: HTMLCanvasElement, canopy: HTMLCanvasElement | null,
 *   stand?: { at: Uint8Array, runs: [number, number][] },
 *   canopyPat?: CanvasPattern | null, boughs?: HTMLCanvasElement[] | null, soil: HTMLCanvasElement[], main: HTMLCanvasElement[],
 *   alt: HTMLCanvasElement[] | null, altP: number, low?: Record<'bush' | 'fern' | 'brush' | 'wall', HTMLCanvasElement[]> | null, grown?: Map<number, [TreeItem, number][] & { set?: boolean }>, stood?: { tr: object, main: HTMLCanvasElement[], ppm: number, W: number, H: number, at: Map<number, TreeItem[]> }, treeNext?: number, treeQ?: [HTMLCanvasElement, number][], treeIdle?: boolean, treeFrame?: number, treeList?: TreeItem[], protos?: Fan[],
 *   fanCache?: Map<number, import('./sideCrowd.js').FanSprite>, fanPpm: number }} SideState
 */
/** The scene, as the cross country side view uses it: with its side state built. @typedef {import('./scene.js').Scene & { side: SideState }} XcScene */

/** whether the side view's cross country state is built @param {import('./scene.js').Scene} sc @returns {sc is XcScene} */
export const isXc = (sc) => sc.side !== null;

/** @type {Partial<Record<string, number>>} how often the second tree kind comes up, by the main one */
const ALT_P = { conifer: 0.2, poplar: 0.3 };
const PAR_FIELD = 0.54; // parallax of the far edge of the field (tents, buses)

/**
 * What the sky is doing today.
 * @param {{ race?: { weather?: { fc?: { sky: string, rain0: number } } | null }, course: { weather?: string } }} sc
 * @returns {SkyKind}
 */
export function skyKind(sc) {
  const fc = sc.race?.weather?.fc, w = fc ? fc.sky : sc.course.weather;
  if (w === 'fog') return 'fog';
  if (fc ? fc.rain0 > 0.05 : w === 'rain' || w === 'drizzle') return 'rain';
  return w === 'clear' ? 'clear' : 'overcast';
}

// ------------------------------------------------------------------ build (once per layout)
/** the clouds' tile @param {number} H */
const cloudSize = (H) => /** @type {[number, number]} */ ([2200, Math.round(H * 0.42)]);
/** A clear sky's clouds as they are drawn on a page, for a worker to use: their flat bases are cut with a clip, soft there and hard on a worker,
 * and flattened into a few tones (flattenSide), one shade's difference made another cloud. Null for a sky with nothing cut.
 * @param {import('./scene.js').Scene} scene @returns {ImageData | null} */
export function pageClouds(scene) {
  const sc = /** @type {XcScene} */ (/** @type {unknown} */ (scene));
  if (sc.course.track || sc.course.indoor || skyKind(sc) !== 'clear') return null;
  const S = /** @type {SideState} */ ({ real: sc.gfx === 'real', pixel: !!sc.pixel, sky: 'clear' }), c = makeClouds(sc, S, cloudSize(sc.H));
  return c.getContext('2d')?.getImageData(0, 0, c.width, c.height) ?? null;
}
/** those, on a canvas @param {XcScene} sc @returns {HTMLCanvasElement | null} */
function givenClouds(sc) {
  const im = sc.opts?.clouds;
  if (!im) return null;
  const [c, x] = canvas(im.width, im.height);
  x.putImageData(im, 0, 0);
  return c;
}
/** @param {import('./scene.js').Scene} sc */
export function buildSide(sc) { for (const step of sideSteps(/** @type {XcScene} */ (sc))) while (step() === false); }
/** what grows under the trees, and how many looks of each @type {[string, number][]} */ const GROWS = [['bush', 5], ['fern', 2], ['brush', 7], ['wall', 7]];
/** A step that makes one thing each time it is called, and says false until the last is made @template T @param {() => (() => T)[]} makers
 * @param {(made: T[]) => void} then @returns {() => boolean} */
const few = (makers, then) => {
  /** @type {(() => T)[] | null} */ let M = null; const L = /** @type {T[]} */ ([]);
  return () => {
    M ??= makers();
    if (L.length < M.length) L.push(M[L.length]());
    if (L.length < M.length) return false;
    then(L); return true;
  };
};
/**
 * buildSide a piece at a time (Scene.prewarm makes the side view in the background, a piece a
 * frame, while the behind view is on show); one that returns false has more to do: called again.
 * @param {XcScene} sc @returns {(() => void | boolean)[]}
 */
export function sideSteps(sc) {
  const { H, theme: th, course } = sc;
  /** @type {SideState | null} */ (sc.side) = null;
  if (course.track || course.indoor) return [];
  // air: paler, bluer with distance
  const sky = skyKind(sc), real = sc.gfx === 'real', cool = mix(th.sky[1], '#a3b3c6', 0.45);
  /** @type {SideState} */
  const S = /** @type {SideState} */ ({
    real, pixel: !!sc.pixel, sky, cool, us: course.country === 'USA', fanPpm: 0,
    teams: Object.values(sc.race.teams).filter((t) => t.colors[0]),
  });
  const xc = Object.assign(sc, { side: S });
  const kinds = sc.treeKinds, hPx = Math.round(sc.basePpm * 13 * sc.dpr);
  /** @type {Generator<void, HTMLCanvasElement> | null} */ let mid = null;
  const alt = th.trees === 'conifer' || th.trees === 'poplar' ? 'bare' : null;
  const t0 = performance.now();
  return [
    () => { const z = sc.opts?.sideOnly ? clamp(1 - sc.insetBottom / H, 0.3, 1) : 1; S.clouds = givenClouds(xc) ?? makeClouds(xc, S, cloudSize(H * z), z); },
    () => { S.far = hazeCopy(sc.farTreeTile, cool, sky === 'fog' ? 0.35 : 0.2); },
    () => { // (a few of its trees a piece)
      const r = (mid ??= midTreeSteps(xc, S, 2200, Math.round(H * 0.17))).next();
      if (r.done) S.mid = r.value;
      return !!r.done;
    },
    () => { S.blobs = makeBlobs(xc, S); },
    () => { S.litter = th.leaves ? [0, 1, 2].map((i) => makeLitter(xc, i)) : null; },
    () => { S.shadow = sky === 'clear' ? [0, 1].map((i) => makeShadow(xc, S, i)) : null; },
    () => { S.clusters = makeClusters(xc, S); },
    () => { // (its measured trees on their way: waited for, not longer than that)
      if (lidarPending(course.id) && !sc.atOnce && performance.now() - t0 < 3000) return false;
      S.stand = sideWoods(sc);
      return true;
    },
    () => { S.canopy = S.stand?.runs.length ? makeCanopy(xc, S) : null; },
    few(() => (S.canopy && leafy(xc) ? [0, 1, 2].map((i) => () => hungBough(roofOf(xc), i, Math.round(H * 0.3 * sc.dpr))) : []), (L) => { S.boughs = L.length ? L : null; }),
    () => {
      S.soil = [mix(th.dirt, '#e2d6bc', 0.3), shade(th.dirt, -0.3), mix(th.dirt, '#3b3a2a', 0.35)]
        .map((col, i) => softBlob(S, col, real ? 0.2 : 0.26, sc.seed + 90 + i, real ? 3 : 2));
    },
    // more tree shapes than the six the chase view shares, and a second kind mixed in
    few(() => (leafKind(sc) ? ['maple', 'broad', 'birch'].flatMap((k, j) => Array.from({ length: k === 'birch' ? 2 : 4 }, (_, i) => () => sc.makeTree(/** @type {any} */ (k), new RNG(sc.seed + 1500 + j * 97 + i * 31), hPx)))
      : [0, 1, 2].map((i) => () => sc.makeTree(kinds[0], new RNG(sc.seed + 900 + i * 31), hPx))), (L) => {
      S.main = leafKind(sc) ? L : [...kinds.flatMap((k) => sc.sprites[k]), ...L];
      const lum = (/** @type {any} */ c) => parseInt((c.plan?.col ?? '#000000').slice(3, 5), 16); // (how much green)
      if (th.trees === 'conifer') S.main.sort((a, b) => lum(a) - lum(b)); // (one)
    }),
    few(() => (alt ? [0, 1, 2].map((i) => () => sc.makeTree(alt, new RNG(sc.seed + 950 + i * 37), hPx)) : []), (L) => {
      S.altP = ALT_P[th.trees] ?? 0;
      S.alt = alt ? L : null;
    }),
    // what grows under the trees (not in a palm's or a eucalyptus's shade)
    few(() => (sc.pixel && !th.dry && th.trees !== 'palm' && th.trees !== 'eucalyptus' && S.stand?.runs.length ? GROWS : [])
      .flatMap(([k, n]) => Array.from({ length: n }, (_, i) => () => sc.makeTree(/** @type {any} */ (k), new RNG(sc.seed + 1200 + i * 29), 60))), (L) => {
      let i = 0;
      S.low = L.length ? /** @type {any} */ (Object.fromEntries(GROWS.map(([k, n]) => [k, L.slice(i, i += n)]))) : null;
      S.grown = new Map();
    }),
    // snow that lay when the race began: on the trees, near and far, and the hills behind
    ...((sc.race.weather?.lain ?? 0) > 0 ? [() => {
      S.main = S.main.map((c, i) => snowOn(c, 0.05, 0.75, i)); S.alt = S.alt?.map((c, i) => snowOn(c, 0.04, 0.75, i + 9)) ?? null;
      if (S.low) for (const L of Object.values(S.low)) L.forEach((c, i) => { L[i] = snowOn(c, 0.05, 0.75, i + 40); });
      S.far = snowOn(S.far, 0.12, 0.8, 21, 0.3); S.mid = snowOn(S.mid, 0.06, 0.85, 22, 0.12);
      S.hills = snowOn(sc.backTile, 0, 0, 23, 0.6);
      for (const c of S.clusters) c.spr = snowOn(c.spr, 0.07, 0.8, 24);
    }] : []),
  ];
}

/** A picture with snow on it: on whatever of it has nothing over it for `up` of its height, k of that, and `all` over the whole.
 * @param {HTMLCanvasElement} c @param {number} up @param {number} k @param {number} salt @param {number} [all] */
function snowOn(c, up, k, salt, all = 0) {
  const [o, x] = canvas(c.width, c.height), w = c.width, h = c.height;
  x.drawImage(c, 0, 0);
  const im = x.getImageData(0, 0, w, h), a = im.data, src = a.slice(), n = Math.max(1, Math.round(up * h)), P = 4;
  let sum = 0, seen = 0;
  for (let p = 0; p < src.length; p += 64) if (src[p + 3] > 90) { sum += src[p] + src[p + 1] + src[p + 2]; seen++; }
  const mean = sum / Math.max(1, seen);
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
    const p = (j * w + i) * 4;
    if (src[p + 3] < 90) continue;
    const r = n * (0.35 + hash((i / P | 0) * 131 + (j / P | 0), 700 + salt)), over = j - Math.round(r), open = up > 0 && (over < 0 || src[(over * w + i) * 4 + 3] < 90);
    const lit = up < 0.055 && up > 0 && src[p] + src[p + 1] + src[p + 2] > mean * 1.22 && hash((i / 6 | 0) * 71 + (j / 6 | 0), 720 + salt) < 0.7; // (the clumps of leaves in the light)
    let q = lit ? 0.7 : all;
    if (open) q = k;
    for (let e = 0; e < 3; e++) a[p + e] += ([238, 241, 246][e] - a[p + e]) * q;
  }
  x.putImageData(im, 0, 0);
  return o;
}

// ------------------------------------------------------------------ per frame: sky and distance
/**
 * The nearer tree line and the far edge of the field (tents, buses, people); called from
 * Scene.drawSky between the far tree line and the near landmarks.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx
 */
export function drawSideMid(sc, ctx) {
  const S = sc.side, { W } = sc, mw = S.mid.width / sc.dpr, mh = S.mid.height / sc.dpr, base = sc.farTreeBase + 2;
  for (let x = -((sc.camS * sc.ppm * 0.42) % mw) - mw; x < W; x += mw) ctx.drawImage(S.mid, x, base - mh, mw, mh);
  const tr = sc.track, lap = tr.lap, off = tr.offset || 0, k = sc.ppm / sc.basePpm;
  for (const cl of S.clusters) {
    let s = cl.p - off;
    s += Math.round((sc.camS - s) / lap) * lap;
    const x = W / 2 + (s - sc.camS) * sc.ppm * PAR_FIELD, w = cl.w * k, h = cl.h * k;
    if (x + w / 2 < 0 || x - w / 2 > W) continue;
    ctx.drawImage(cl.spr, x - w / 2, base + 3 - h, w, h);
  }
}

/**
 * The canopy in the woods: called from Scene.drawForeground, over everything but the weather.
 * One fill under the full canopy; at each edge of the woods, 2 m strips that slide up out of the
 * frame.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} s0 @param {number} s1
 * @param {number[]} [up] where trunks by the lens go up into it, across the frame: it hangs lower there, over their tops
 */
export function sideCanopy(sc, ctx, s0, s1, up = []) {
  const S = sc.side;
  if (!S.canopy) return;
  if (leafy(sc)) { leafCanopy(sc, ctx, s0, s1, up); return; }
  const pat = (S.canopyPat ??= ctx.createPattern(S.canopy, 'repeat-x'));
  if (!pat) return;
  const ramp = 25, z = sc.ppm / sc.basePpm, k0 = z / sc.dpr, x0 = sc.sx(0);
  const hh = canopyDepth(sc, s0, s1), Hv = sc.H - sc.insetBottom;
  // squeezed to a sliver it reads as a smear along the top: not drawn (faded, the leaves were see-through)
  const fade = hh > Hv * 0.07 ? 1 : 0;
  if (fade <= 0) return;
  const ga = ctx.globalAlpha, ky = hh / ((S.canopy.height / sc.dpr) * z); // squashed, not cut: the edge stays an edge
  ctx.globalAlpha = ga * fade;
  ctx.fillStyle = pat;
  /** @param {number} a @param {number} b @param {number} y */
  const strip = (a, b, y) => {
    const xa = Math.max(-2, sc.sx(a)), xb = Math.min(sc.W + 2, sc.sx(b));
    if (xb <= xa || y + hh <= 0) return;
    pat.setTransform(new DOMMatrix([k0, 0, 0, k0 * ky, x0, y]));
    ctx.fillRect(xa, Math.max(0, y), xb - xa + 0.5, y + hh - Math.max(0, y));
  };
  for (const [start, end] of S.stand?.runs ?? []) {
    if (end + ramp < s0 - 10 || start - ramp > s1 + 10) continue;
    strip(Math.max(start, s0 - 2), Math.min(end, s1 + 2), 0);
    for (const [e, dir] of [[start, -1], [end, 1]]) {
      for (let m = 0; m < ramp; m += 2) {
        const a = dir > 0 ? e + m : e - m - 2;
        if (a + 2 < s0 - 2 || a > s1 + 2) continue;
        const k = 1 - (m + 1) / ramp, kk = k * k * (3 - 2 * k);
        strip(a, a + 2, -(1 - kk) * hh * 0.95);
      }
    }
  }
  ctx.globalAlpha = ga;
}
/**
 * The same for a roof of leaves: its tile put down as it is, art pixel on art pixel, slid up where the picture has less room for it (drawn to
 * each frame's height as a pattern, it cost more than the trees). @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} s0
 * @param {number} s1 @param {number[]} up
 */
function leafCanopy(sc, ctx, s0, s1, up) {
  const S = sc.side, C = /** @type {HTMLCanvasElement} */ (S.canopy), hh = roofDepth(sc, s0, s1), a = sc.dpr, k = sc.ppm / sc.basePpm;
  if (!hh) return;
  const w = C.width * k, h = Math.round(C.height * k), top = Math.round(hh * a) - h, x0 = sc.sx(0) * a + 0.01, sm = ctx.imageSmoothingEnabled;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  /** the tile's part between two places across the frame, its top at y @param {number} xa @param {number} xb @param {number} y */
  const put = (xa, xb, y) => {
    xa = Math.max(0, Math.round(xa)); xb = Math.min(Math.ceil(sc.W * a), Math.round(xb));
    if (y + h <= 0) return;
    const skip = Math.max(0, -y) / k; // (what is over the frame's top)
    for (let i = Math.floor((xa - x0) / w); xa < xb; i++) {
      const at = Math.round(x0 + i * w), end = Math.min(xb, Math.round(x0 + (i + 1) * w));
      if (end > xa) ctx.drawImage(C, (xa - at) / k, skip, (end - xa) / k, C.height - skip, xa, Math.max(0, y), end - xa, y + h - Math.max(0, y));
      xa = Math.max(xa, end);
    }
  };
  for (const [start, end] of S.stand?.runs ?? []) {
    if (end + RAMP < s0 - 10 || start - RAMP > s1 + 10) continue;
    put(sc.sx(Math.max(start, s0 - 2)) * a, sc.sx(Math.min(end, s1 + 2)) * a, top);
    for (const [e, dir] of [[start, -1], [end, 1]]) for (let m = 0; m < RAMP; m += 2) {
      const s = dir > 0 ? e + m : e - m - 2, q = 1 - (m + 1) / RAMP;
      if (s + 2 >= s0 - 2 && s <= s1 + 2) put(sc.sx(s) * a, sc.sx(s + 2) * a, top - Math.round((1 - q * q * (3 - 2 * q)) * hh * a * 0.95));
    }
  }
  if (S.boughs) for (const x of up) {
    const B = S.boughs[Math.abs(Math.floor((sc.camS + (x - sc.W / 2) / sc.ppm) / 9)) % S.boughs.length], bw = Math.round(B.width * k);
    ctx.drawImage(B, Math.round(x * a - bw / 2), top, bw, Math.round(B.height * k));
  }
  ctx.restore(); ctx.imageSmoothingEnabled = sm;
}
/** over how many meters the roof slides up out of the frame past the woods */ const RAMP = 25;
/** how deep a roof of leaves hangs in this frame (CSS pixels), 0 where there is none to draw: squeezed to a sliver it reads as a smear along the
 * top @param {XcScene} sc @param {number} s0 @param {number} s1 */
export function roofDepth(sc, s0, s1) {
  if (!leafy(sc) || !sc.side.canopy || !sc.side.stand?.runs.some(([a, b]) => b + RAMP > s0 && a - RAMP < s1)) return 0;
  const hh = canopyDepth(sc, s0, s1);
  return hh > (sc.H - sc.insetBottom) * 0.07 ? hh : 0;
}

/** woods of broad leaves @param {any} sc */
const leafKind = (sc) => sc.pixel && ['autumn', 'oak', 'summer'].includes(sc.theme.trees);
/** whether the roof is leaves, not bare limbs (makeCanopy) @param {XcScene} sc */
const leafy = (sc) => sc.pixel && sc.theme.trees !== 'bare' && sc.theme.trees !== 'poplar';

/**
 * How far down the frame the leaves overhead leave nothing to see behind them (CSS pixels), over all of the woods that begin and end at
 * the race meters given with it: a tree's top is not drawn there. @param {XcScene} sc @param {number} s0 @param {number} s1
 */
export function roofSolid(sc, s0, s1) {
  const runs = sc.side.stand?.runs, C = sc.side.canopy;
  if (!C || !runs?.some(([a, b]) => b > s0 && a < s1)) return null;
  const hh = roofDepth(sc, s0, s1), y = Math.floor(hh - (C.height / sc.dpr) * (sc.ppm / sc.basePpm) * (1 - ROOF_SOLID)) - 1 / sc.dpr;
  return hh && y > 0 ? { y, runs } : null;
}

/**
 * How far down the frame the canopy reaches: a band along the top edge, never down onto the
 * runners. Its tile is made 30% of the canvas tall, but the title screen shows the race in the
 * top part of a tall canvas only (insetBottom), where that hung down over the whole field, and a
 * short picture or a climb ahead puts the far runners' heads up near the top. So: at most 30% of
 * the picture that shows, and clear of a runner's head on the far tape anywhere in view.
 * @param {XcScene} sc @param {number} s0 @param {number} s1
 */
export function canopyDepth(sc, s0, s1) {
  const S = sc.side, tr = sc.track, Hv = sc.H - sc.insetBottom;
  let hh = Math.min(((S.canopy?.height ?? 0) / sc.dpr) * (sc.ppm / sc.basePpm), Hv * 0.3);
  // (at the frame's two ends and at whole meters between: at meters from its near end, the top of a rise was now hit, now missed, and the leaves shook)
  for (let s = s0; ; s = Math.min(s1, Math.floor(s) + 1)) {
    const w = tr.widthAt(clamp(s, 0, tr.D));
    hh = Math.min(hh, sc.ly(s, w) - 2.3 * sc.ppm * sc.depthScale(sc.vd(s, w)) - Hv * 0.02);
    if (s >= s1) break;
  }
  return Math.max(0, hh);
}

// ------------------------------------------------------------------ the field
/**
 * Trees beside the course: in copses with open ground between, two kinds mixed, sizes varied.
 * Worked out once per frame (sideField needs them for the leaves under them, sideShadows for
 * their shadows, drawBackObjects to draw them).
 * @param {XcScene} sc @param {number} s0 @param {number} s1 @returns {TreeItem[]}
 */
export function sideTreeList(sc, s0, s1) {
  const S = sc.side;
  if (S.treeFrame === sc.frameNo && S.treeList) return S.treeList;
  /** @type {TreeItem[]} */
  const list = [];
  const E = sc.wide, a = Math.floor((s0 - 34 - E) / 3) * 3;
  for (let m = a; m < s1 + 14 + E; m += 3) treesAt(sc, m, list);
  if (S.stood && S.stood.at.size > 400) for (const m of S.stood.at.keys()) if (m < a || m > s1 + 110 + E) S.stood.at.delete(m); // (gone by)
  for (let m = Math.floor((s0 - 4 - E) / 3) * 3; m < s1 + 4 + E; m += 3) underAt(sc, m, list);
  S.treeFrame = sc.frameNo; S.treeList = list;
  return list;
}
/** The trees of the three meters from m on. Where each stands is settled once, before it comes into the picture, and it is there until it has gone by: looked at again each
 * frame, one at the far edge of the field slid up the picture as the runners passed it. @param {XcScene} sc @param {number} m @param {TreeItem[]} list */
function treesAt(sc, m, list) {
  const S = sc.side, tr = sc.track;
  let K = S.stood;
  if (!K || K.tr !== tr || K.main !== S.main || K.ppm !== sc.basePpm || K.W !== sc.W || K.H !== sc.H - sc.insetBottom) K = S.stood = { tr, main: S.main, ppm: sc.basePpm, W: sc.W, H: sc.H - sc.insetBottom, at: new Map() };
  let L = K.at.get(m);
  if (!L) { L = []; plantAt(sc, m, L); K.at.set(m, L); }
  for (const t of L) list.push(t);
}
/** @param {XcScene} sc @param {number} m @param {TreeItem[]} list */
function plantAt(sc, m, list) {
  const S = sc.side, tr = sc.track, D = tr.D, n = tr.placeOf(m, 3), top = sc.topDepth, bare = sc.theme.trees === 'bare' || sc.theme.trees === 'poplar';
  const sc0 = clamp(m, 0, D), woods = sc.inWoods(sc0), clump = vn(n / 41, 501) * 0.7 + vn(n / 13, 502) * 0.3;
  if (hash(n, 11) > treeDensity(woods, bare, clump) || tr.terr[tr.idx(sc0)] === 'track') return; // (none on a track's infield)
  const w = tr.widthAt(sc0), depth = woods ? w + 1.2 + hash(n, 12) * 4 : w + 3 + hash(n, 12) * 10;
  if (sc.vd(sc0, depth) > top + 6) return;
  const pool = S.alt && !woods && hash(n, 15) < S.altP ? S.alt : S.main;
  const h = ((woods ? 13 : 6.5 + clump * 6) + hash(n, 14) * 6.5) * (woods && pines(sc) ? 0.74 : 1), spr = pool[one(sc, n, hash(n, 16), pool.length)];
  /** @type {TreeItem} */
  const t = { type: 'tree', s: m + hash(n, 13) * 3, d: depth, h, spr, woods };
  if (!onLaid(sc, t.s, t.d, 0.6) && onGround(sc, t, w)) list.push(t);
  if (woods) woodsRows(sc, [m, sc0, w], list);
}
/** a pine wood: lower than another, for its points to show under the roof @param {XcScene} sc */
const pines = (sc) => sc.pixel && sc.theme.trees === 'conifer';
/** which of k trees stands at a place: any, but a pine wood's by turns from its darker half and its lighter, or they ran together into one wall
 * @param {XcScene} sc @param {number} n @param {number} u any number from 0 to 1 @param {number} k */
const one = (sc, n, u, k) => leafKind(sc) ? Math.floor(clamp((vn(n / 23, 611) - 0.5) * 1.5 + 0.5 + (u - 0.5) * 0.4, 0, 0.999) * k) : (pines(sc) && k > 3 ? Math.floor((u + (n & 1)) * k / 2) : Math.floor(u * k));
/** how tall a tree is drawn (CSS pixels) @param {import('./scene.js').Scene} sc @param {{ s: number, d: number, h: number, woods: boolean }} t */
export function treeTall(sc, t) {
  const h = t.h * sc.ppm * sc.depthScale(sc.vd(t.s, t.d));
  // in the open a tree is never taller than the picture above its foot: cut off by the top of
  // the frame, tall palms and eucalyptus left only their trunks standing there like towers
  // (the title screen's picture is shorter still). The woods keep their canopy overhead.
  // (capped by the picture's height alone: capped by how far below the top its foot stood, a tree grew and shrank
  // as the land under it rose and fell past the lens)
  return t.woods ? h : Math.min(h, (sc.H - sc.insetBottom) * 0.62);
}
/**
 * The trees about to come into view, drawn at the size they will be in the page's spare time: made as they came in, a
 * frame waited 1 to 3 ms for them. A tree not ready by then is made there as ever, so the picture is the same.
 * @param {XcScene} sc @param {number} s1 the far end of the view
 */
export function treesAhead(sc, s1) {
  const S = sc.side, H = sc.art?.height ?? 0, from = Math.floor((s1 + 14 + sc.wide) / 3) * 3, Q = (S.treeQ ??= []);
  if (!sc.pixel || !H || !globalThis.requestIdleCallback) return;
  let m = S.treeNext ?? from;
  if (m < from || m > from + 90) m = from; // (the camera cut to somewhere else)
  /** @type {TreeItem[]} */ const list = [];
  for (const end = Math.min(from + 60, m + 24); m < end; m += 3) { treesAt(sc, m, list); underAt(sc, m, list); }
  S.treeNext = m;
  for (const t of list) {
    const h = treeTall(sc, t) * sc.dpr, b = treeBand(h / sc.treeSize(h)), spr = /** @type {any} */ (t.spr);
    if (spr.plan && h <= 3.2 * H && !spr.bands?.has(b)) Q.push([spr, b]);
  }
  if (!Q.length || S.treeIdle) return;
  S.treeIdle = true;
  globalThis.requestIdleCallback((d) => {
    S.treeIdle = false;
    while (Q.length && d.timeRemaining() > 3 && sc.side === S) {
      const [spr, b] = /** @type {[any, number]} */ (Q.shift());
      if (!spr.bands?.has(b)) sc.bandTree(spr, b);
    }
    if (Q.length > 40) Q.splice(0, Q.length - 40); // (no time to spare: the oldest are in view by now)
  });
}
/**
 * How likely a tree is: thick in the woods, in copses elsewhere. @param {boolean} woods @param {boolean} bare
 * @param {number} clump
 */
function treeDensity(woods, bare, clump) {
  return woods ? 0.95 : (bare ? 0.3 : 0.26) * clamp((clump - 0.22) * 2.8, 0, 2.3);
}
/**
 * The woods go back in rows behind the trees by the course.
 * @param {XcScene} sc @param {[number, number, number]} at meter, place on the course, course width
 * @param {TreeItem[]} list
 */
function woodsRows(sc, [m, sc0, w], list) {
  const main = sc.side.main;
  for (let row = 0; row < (sc.side.low ? 1 : 2); row++) { // (a thicket stands where the last row would be: underAt)
    const n = sc.track.placeOf(m, 3) * 3 + row, d2 = w + 6 + row * 7 + hash(n, 18) * 6;
    if (hash(n, 17) >= 0.75 || sc.vd(sc0, d2) > sc.topDepth + 6) continue;
    const spr = main[one(sc, n, hash(n, 21), main.length)];
    /** @type {TreeItem} */
    const t = { type: 'tree', s: m + 1 + hash(n, 19) * 2, d: d2, h: (14 + hash(n, 20) * 8) * (pines(sc) ? 0.74 : 1), spr, woods: true };
    if (onGround(sc, t, w)) list.push(t);
  }
}
/** rows of what grows under the woods, front to back: how far past the course's edge, how likely each three meters, how tall and how much more */
const UNDER = /** @type {['bush' | 'fern' | 'brush' | 'wall', number, number, number, number][]} */ ([['fern', 3.6, 0.5, 0.5, 0.35], ['bush', 4.2, 0.7, 0.8, 0.9], ['brush', 5.8, 0.85, 1.4, 0.7],
  ['brush', 7.8, 0.95, 1.6, 0.9], ['wall', 10, 0.9, 4.2, 1.6], ['wall', 12.5, 1, 5, 1.6]]);
/**
 * What grows under the woods in the three meters from m: bushes, ferns, young trees, and a dark thicket behind them all. Behind where the
 * people stand. Kept as it was made, place by place. @param {XcScene} sc @param {number} m @param {TreeItem[]} list
 */
function underAt(sc, m, list) {
  const S = sc.side, tr = sc.track, low = S.low, sc0 = clamp(m, 0, tr.D);
  if (!low || !S.grown || !sc.inWoods(sc0)) return;
  const w = tr.widthAt(sc0);
  let L = S.grown.get(m);
  if (!L) {
    L = [];
    if (S.grown.size > 600) S.grown.clear();
    const p = tr.placeOf(m, 3);
    for (let i = 0; i < UNDER.length; i++) {
      const [kind, out, often, tall, more] = UNDER[i], n = p * 31 + i;
      if (hash(n, 41) > often * (0.7 + 0.8 * vn(p / 5 + i * 7, 503))) continue;
      const d = w + out + hash(n, 42) * 2, pool = low[kind];
      L.push([{ type: 'tree', s: m + hash(n, 43) * 3, d, h: tall + hash(n, 44) * more, spr: pool[Math.floor(hash(n, 45) * pool.length)], woods: true, low: true }, d]);
    }
    S.grown.set(m, L);
  }
  if (!L.set) { L.set = true; L.splice(0, L.length, ...L.filter(([t, d]) => sc.vd(t.s, d) <= sc.topDepth + 3 && onGround(sc, t, w))); } // (once, as the trees are: treesAt)
  for (const [t] of L) list.push(t);
}

/**
 * The top edge of the field at s, as Scene.drawGround draws it: above it are the tree lines and the sky. It stays level: it went up and down with the
 * course's own hills, and all the country behind seemed to. Only where the course itself comes up near it does the ground just beyond the ropes stand over it.
 * @param {import('./scene.js').Scene} sc @param {number} s
 */
export const groundTop = (sc, s) => Math.min(sc.gy(s) - Math.min(sc.topDepth, sc.vd(s, sc.track.widthAt(clamp(s, 0, sc.track.D)) + 4)) * sc.dpm, sc.farTreeBase + 2);
/** where that is across the picture @param {import('./scene.js').Scene} sc @param {number} s */
export const topX = (sc, s) => sc.px(s, sc.vd(s, sc.track.widthAt(clamp(s, 0, sc.track.D)) + 4) < sc.topDepth ? sc.track.widthAt(clamp(s, 0, sc.track.D)) + 4 : sc.topDepth);

/**
 * A tree's foot must be on the field. Trees are planted up to a few meters past the far edge of
 * the picture's ground (topDepth), and where the land in view rises above the camera the field's
 * top edge comes nearer still: a tree out there stood in the air. Such a tree is brought forward
 * to where the field's edge is nearest all the while it is in the picture (the camera at its lowest). False if even that would put it in among the tapes, or it is there
 * already (planted by the width a few meters back, where a start field widens).
 * @param {XcScene} sc @param {{ s: number, d: number }} t @param {number} w
 */
export function onGround(sc, t, w) {
  w = Math.max(w, sc.track.widthAt(clamp(t.s, 0, sc.track.D)));
  if (t.d < w + 0.5) return false;
  const D = sc.track.D, R = sc.W / 2 / sc.ppm + 4 + sc.wide;
  let low = Infinity;
  for (let q = t.s - R; q <= t.s + R; q += 4) low = Math.min(low, sc.track.elevAt(clamp(q, 0, D)));
  const far = Math.min(sc.topDepth, sc.vd(t.s, sc.track.widthAt(clamp(t.s, 0, D)) + 4)); // (groundTop, seen from there)
  const up = (sc.track.elevAt(clamp(t.s, 0, D)) - low) * sc.ppm, most = Math.max(up, Math.min(up * 2.6, (sc.H * 0.42 * up) / (up + 1))); // (as high over the camera as Scene.camera stretches a hill at the most)
  const v = Math.max(far, (sc.baseY - most - sc.farTreeBase - 2) / sc.dpm) - 4 / sc.dpm; // the deepest foot the field shows
  if (sc.vd(t.s, t.d) <= v) return true;
  let a = w + 1, b = t.d; // vd grows with depth: find the depth it reaches v at
  if (sc.vd(t.s, a) > v) return false;
  for (let i = 0; i < 14; i++) {
    const c = (a + b) / 2;
    if (sc.vd(t.s, c) > v) b = c; else a = c;
  }
  t.d = a;
  return true;
}

/**
 * Patches of color, mown stripes and fallen leaves on the ground either side of the course.
 * Called from Scene.drawGround before the distance haze, so the far field fades.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} s0 @param {number} s1
 */
export function sideField(sc, ctx, s0, s1) {
  const S = sc.side, top = sc.topDepth, step = 6;
  const far = (/** @type {number} */ s) => groundTop(sc, s);
  const edge = (/** @type {CanvasRenderingContext2D} */ x) => {
    x.beginPath(); x.moveTo(0, sc.H);
    for (let s = s0 - sc.wide; s <= s1 + step + sc.wide; s += step) x.lineTo(topX(sc, s), far(s));
    x.lineTo(sc.W, sc.H); x.closePath();
  };
  const at = (/** @type {number} */ x) => sc.camS + (x - sc.W / 2) / sc.ppm; // (sx, the other way)
  /** a picture put down on it. Where a clip is hard (softClip.js), only one that crosses the far edge is cut there
   * @type {Lay} */
  const lay = (im, x, y, w, h) => {
    if (sc.opts?.hardClip) {
      let lo = Infinity, hi = -Infinity;
      const a = Math.max(0, Math.floor((at(x) - s0) / step)), b = Math.min(Math.ceil((s1 + step - s0) / step), Math.ceil((at(x + w) - s0) / step));
      for (let i = a; i <= b; i++) { const f = far(s0 + i * step); lo = Math.min(lo, f); hi = Math.max(hi, f); }
      if (y + h < lo - 2) return;
      if (y < hi + 2) { cut(ctx, edge, (c) => c.drawImage(im, x, y, w, h)); return; }
    }
    ctx.drawImage(im, x, y, w, h);
  };
  ctx.save();
  if (!sc.opts?.hardClip) { edge(ctx); ctx.clip(); }
  // mown stripes: broad diagonal bands, lighter where the grass leans toward the light
  const B = 4.5, T = 0.85, L0 = -9, L1 = top + 4, Ls = [L0, -4, 0, 3, 6, 9, 12, L1];
  ctx.fillStyle = rgba(mix(sc.theme.rough, '#eef3b8', 0.45), S.real ? 0.075 : 0.1);
  ctx.beginPath();
  // not in the pixel style: the palette pass turned the faint stripes into hard-edged boxes
  for (let k = Math.floor((s0 - L1 * T - B) / B); !sc.pixel && k * B < s1 + B - L0 * T; k++) {
    if (k & 1 || !mown(sc, k * B + B / 2 + top * 0.3 * T)) continue;
    Ls.forEach((l, i) => {
      const s = k * B + l * T, x = sc.sx(s), y = sc.ly(s, l);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    for (let j = Ls.length - 1; j >= 0; j--) {
      const l = Ls[j], s = (k + 1) * B + l * T;
      ctx.lineTo(sc.sx(s), sc.ly(s, l));
    }
    ctx.closePath();
  }
  ctx.fill();
  fieldPatches(sc, lay, s0, s1);
  if (S.litter) fieldLeaves(sc, lay, [s0, s1], S.litter);
  ctx.restore();
}
/** a picture put down on the field @typedef {(im: HTMLCanvasElement, x: number, y: number, w: number, h: number) => void} Lay */
/**
 * Patches across the field: drier and greener grass, clover, thin bare spots, damp hollows.
 * @param {XcScene} sc @param {Lay} lay @param {number} s0 @param {number} s1
 */
function fieldPatches(sc, lay, s0, s1) {
  const tr = sc.track, D = tr.D, CS = 5, CL = 2.4, top = sc.topDepth;
  for (let cs = Math.floor((s0 - 8 - sc.wide) / CS); cs * CS < s1 + 8 + sc.wide; cs++) {
    for (let cl = -4; cl * CL < top + 3; cl++) {
      const key = cs * 977 + cl * 13;
      if (hash(key, 301) > 0.45) continue;
      const s = cs * CS + hash(key, 302) * CS, l = cl * CL + hash(key, 303) * CL, w = tr.widthAt(clamp(s, 0, D));
      if ((l > -0.6 && l < w + 0.6) || sc.vd(s, l) > top + 1.5) continue;
      const kind = patchKind(hash(key, 304), sc.inWoods(clamp(s, 0, D)), sc.cold, !!sc.theme.dry);
      const spr = sc.side.blobs[kind][hash(key, 305) < 0.5 ? 0 : 1];
      const sw = (3 + hash(key, 306) * 6) * sc.ppm, sh = (1.1 + hash(key, 307) * 1.8) * sc.dpm;
      lay(spr, sc.px(s, l) - sw / 2, sc.ly(s, l) - sh / 2, sw, sh);
    }
  }
}
/**
 * @type {[number, import('./sideSky.js').BlobKind][]} what a patch is, by a draw u: the first whose bound u is under
 */
const OPEN_PATCHES = [[0.3, 'dry'], [0.55, 'lush'], [0.7, 'clover'], [0.84, 'bare'], [0.94, 'damp'], [1, 'bare']];
/** @type {[number, import('./sideSky.js').BlobKind][]} */
const WOOD_PATCHES = [[0.5, 'damp'], [0.8, 'bare'], [1, 'lush']];
/** @param {number} u @param {boolean} woods @param {boolean} cold @param {boolean} [dry] @returns {import('./sideSky.js').BlobKind} */
function patchKind(u, woods, cold, dry = false) {
  if (dry) return u < 0.6 ? 'dry' : 'bare'; // no green or damp ground in a dry country's fall
  const kind = ((woods ? WOOD_PATCHES : OPEN_PATCHES).find(([b]) => u < b) ?? [1, 'bare'])[1];
  return !woods && cold && u >= 0.7 && u < 0.84 ? 'damp' : kind; // cold ground lies damp rather than bare
}
/**
 * Fallen leaves under fall trees, and blown along the edges of the course.
 * @param {XcScene} sc @param {Lay} lay @param {[number, number]} span
 * @param {HTMLCanvasElement[]} litter
 */
function fieldLeaves(sc, lay, [s0, s1], litter) {
  const tr = sc.track, lw = 3 * sc.ppm, lh = 1.2 * sc.dpm;
  /** @param {number} s @param {number} l @param {number} v */
  const stamp = (s, l, v) => {
    const k = 0.6 + hash(v, 317) * 0.6;
    lay(litter[((v % 3) + 3) % 3], sc.px(s, l) - (lw * k) / 2, sc.ly(s, l) - (lh * k) / 2, lw * k, lh * k);
  };
  for (const t of sideTreeList(sc, s0, s1)) {
    if (t.low) continue;
    const n = Math.round(t.s * 10);
    for (let j = 0; j < (t.woods ? 1 : 3); j++) stamp(t.s + (hash(n * 4 + j, 311) - 0.5) * 6,
        t.d + (hash(n * 4 + j, 312) - 0.7) * 4, n + j);
  }
  for (let m = Math.floor(s0 / 2) * 2; m < s1 + 2; m += 2) {
    if (hash(m, 313) > 0.22) continue;
    const w = tr.widthAt(clamp(m, 0, tr.D));
    stamp(m + hash(m, 314) * 2, hash(m, 315) < 0.5 ? -0.6 - hash(m, 316) * 2.5 : w + 0.5 + hash(m, 316) * 2.5, m);
  }
}

/** An oval lying on the land, added to the path: every point of its edge is set down on the ground under it, so on a slope it leans
 * with the slope, reaches the field's far edge and never hangs over it, and none of it is nearer than lo or farther than hi (meters across).
 * @param {import('./scene.js').Scene} sc @param {CanvasRenderingContext2D} ctx @param {[number, number]} at along and across the course
 * @param {[number, number]} r its reach each way, meters @param {[number, number]} lim @param {number} [n] how many points its edge is of */
export function landOval(sc, ctx, [s, d], [rs, rd], [lo, hi], n = 24) {
  if (d + rd <= lo || d - rd >= hi) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, m = s + Math.cos(a) * rs, q = clamp(d + Math.sin(a) * rd, lo, hi), y = Math.max(groundTop(sc, m), sc.ly(m, q));
    if (i) ctx.lineTo(sc.px(m, q), y); else ctx.moveTo(sc.px(m, q), y);
  }
  ctx.closePath();
}
/**
 * The trees' shadows on a clear day: each a crisp patch of shade at the tree's foot, the crown's shadow round
 * the trunk, a little toward the camera and away from the sun, so every patch plainly belongs to the tree above it. (Thrown the
 * full length of a low sun, they landed as soft blobs on the course meters from any tree.) In two parts, each clipped where the
 * course begins: on the field, under the trunks and the people standing on it, and on the course, under the runners. (All of it
 * over the trunks and people, as it was, the shade looked hung in the air in front of them.)
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} s0 @param {number} s1 @param {boolean} course
 */
export function sideShadows(sc, ctx, s0, s1, course) {
  const S = sc.side;
  if (S.sky !== 'clear' || !S.shadow) return;
  const st = sc.race.weather?.state(), dark = st?.dark ?? 0, rain = st?.rain ?? 0; // the sun goes in when it rains
  const k = clamp(1 - (dark - 0.05) * 6, 0, 1) * (sc.course.weather === 'clear' ? 1 : 0.8) * clamp(1 - rain * 2.5, 0,
      1);
  if (k <= 0.05) return;
  const lean = sc.sunDir * 0.3;
  ctx.fillStyle = rgba(shade(sc.theme.rough, -0.45), 0.3 * k); // the ground's own color, darker: not a gray film
  ctx.beginPath();
  for (const t of sideTreeList(sc, s0, s1)) {
    if (t.woods) continue;
    // (as wide as its crown is drawn, and thin: seen from this low down, a round one stood out in front of the tree as a disc of its own)
    const cw = treeTall(sc, t) * (t.spr.width / t.spr.height) * 0.36 / sc.ppm, L = cw * lean * 0.4, x0 = sc.px(t.s, t.d);
    if (x0 + cw * 1.5 * sc.ppm < 0 || x0 - cw * 1.5 * sc.ppm > sc.W) continue;
    const w = sc.track.widthAt(clamp(t.s, 0, sc.track.D));
    landOval(sc, ctx, [t.s - L, t.d - 0.1], [cw, Math.min(0.9, cw * 0.4)], course ? [-1, w] : [w, Infinity]);
  }
  ctx.fill('nonzero');
}

/**
 * Detail on the ground nearest the camera, below the course: clumps of longer grass with pale
 * tips, clover flowers.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} s0 @param {number} s1
 */
export function sideNear(sc, ctx, s0, s1) {
  const th = sc.theme, ppm = sc.ppm;
  ctx.lineWidth = Math.max(1, ppm * 0.04);
  for (const [col, salt] of /** @type {[string, number][]} */ ([[rgba(shade(th.rough, -0.35), 0.5), 0],
      [rgba(mix(th.rough, '#eef0c0', 0.4), 0.55), 1]])) {
    ctx.strokeStyle = col; ctx.beginPath();
    for (let m = Math.floor(s0); m < s1; m++) {
      if (sc.onBridge(m, 1) || sc.onRoof(m)) continue;
      for (let j = 0; j < 3; j++) grassClump(sc, ctx, m * 3 + j, [m, salt]);
    }
    ctx.stroke();
  }
  if (sc.cold) return;
  ctx.fillStyle = 'rgba(250,250,240,0.8)'; ctx.beginPath();
  for (let m = Math.floor(s0); m < s1; m++) {
    if (hash(m, 711) > 0.3 || sc.onRoof(m) || !mown(sc, clamp(m, 0, sc.track.D))) continue;
    const x = sc.sx(m + hash(m, 712)), y = sc.ly(m, -1 - hash(m, 713) * 4), r = Math.max(1, ppm * 0.03);
    if (laidAt(sc, m * 4 + 1, m, -1 - hash(m, 713) * 4)) continue;
    ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
  }
  ctx.fill();
}
/**
 * Three blades of a clump of long grass, added to the path.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} k @param {[number, number]} at meter,
 *   offset (the pale tips sit a pixel over)
 */
function grassClump(sc, ctx, k, [m, salt]) {
  if (hash(k, 701) > 0.55) return;
  const ppm = sc.ppm, d = -1.2 - hash(k, 702) * 5.5, x = sc.sx(m + hash(k, 703)), y = sc.ly(m, d);
  if (y > sc.H + 4 || laidAt(sc, k * 4, m + hash(k, 703), d)) return;
  const hh = (0.12 + hash(k, 704) * 0.22) * ppm * (1 + (-d - 1) * 0.06);
  for (let b = 0; b < 3; b++) {
    const lean = (b - 1) * 0.22 + (hash(k * 4 + b, 705) - 0.5) * 0.2, bx = x + (b - 1) * ppm * 0.05 + salt;
    ctx.moveTo(bx, y); ctx.lineTo(bx + lean * hh, y - hh * (0.8 + 0.3 * hash(k * 4 + b, 706)) + salt);
  }
}
