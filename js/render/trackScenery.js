// Track and indoor venues seen from the side camera (scene.js): the surface (a fine rubber
// grain, lane one worn darker), its markings (the curb, lane lines, lane numbers, staggered
// starts, the 800 m break line and relay zones) and the infield (mown stripes, long-jump and
// pole-vault runways, the high-jump fan, the javelin arc, the discus cage and throwing sectors,
// the water jump; indoors a straightaway, runways and mats on the arena floor). The stands'
// painting is in trackPaint.js and the camera behind in trackChase.js; both are re-exported here.

import { RNG, mix, shade, rgba, clamp, hashStr } from '../util.js';
import { trackWet, wetColor, wetSky } from './wetTrack.js';
import { ovalOf, acrossOn } from '../data/oval.js';
import { detourDepth } from '../sim/trackEvents.js';
import { sideGround } from './steeple.js';
import { sideBankFace, sideBankShade, sideFarTrack, sideFarBoards } from './bank.js';
import { TAU, hash, boxes, strokePath, canvas } from './sceneryShared.js';
import { drawSpectator } from './spectators.js';
import { venueLook } from './venueLook.js';
import { inField } from './infields.js';
import { trackMarks, waterJump, paintAds, paintFront, poolSprite, SAND, MAT_BLUE, MAT_RED, SURFACE } from './trackPaint.js';

export { seatsFor, crowdAt, thinAt, paintStand, paintAds, paintFront, trackMarks, waterJump, lampGlow } from './trackPaint.js';
export {
  chaseTrackside, chaseStands, trackStep, chaseInfield, chaseLanes, chaseTrackGrain, chaseInfieldItems, drawInfieldItem, hallBanners,
} from './trackChase.js';

/** @typedef {import('./sceneryShared.js').SideScene} SideScene */
/** @typedef {import('./sceneryShared.js').SceneCourse} SceneCourse */
/** @typedef {import('./sceneryShared.js').WaterPlan} WaterPlan */
/** @typedef {import('./trackPaint.js').Mark} Mark */
/**
 * Something in the infield, by the lap position of the near track (p, or p0..p1) and how far
 * across the infield it lies (fr: 0 at the near curb, 1 at the far one).
 * @typedef {{ k: 'runway', p0: number, p1: number, fr: number, w: number, pit?: number, boards?: number[],
 *     mat?: number, arc?: boolean }
 *   | { k: 'fan', p: number, fr: number, r: number, rf: number }
 *   | { k: 'mat', p: number, fr: number, l: number, wf?: number, dm?: number, apron?: number, col: string,
 *     bar: boolean }
 *   | { k: 'sector', p: number, fr: number, len: number }
 *   | { k: 'circle', p: number, fr: number, cage?: boolean, board?: boolean }
 *   | { k: 'straight', p0: number, p1: number, fr0: number, fr1: number, lanes: number }} Item
 */
/** @typedef {[number, number, number, number]} Box along s0..s1, across depths d0..d1 */
/** @typedef {{ cv: HTMLCanvasElement, h: number, ppm: number }} AdStrip */
/** What a venue keeps between frames of the side view. */
/**
 * @typedef
 * {{ key: string, grain: CanvasPattern | null, marks: Mark[], items: Item[], water: WaterPlan | null,
 *   ads: AdStrip | null }}
 * Cache
 */

/**
 * The infield seen from the side camera. Each straight-side item also appears mirrored, as it is
 * seen from the far side.
 * @param {SceneCourse} course @returns {Item[]}
 */
function sideLayout(course) {
  const g = ovalOf(course), L = g.lap, b = g.bend, s = g.str;
  if (g.indoor) {
    const pad = course.theme.mat ?? MAT_BLUE;
    return [
      { k: 'straight', p0: L - s - 14, p1: L + 6, fr0: 0.36, fr1: 0.7, lanes: 6 }, // the sprint straightaway
      { k: 'runway', p0: b + 2, p1: b + s + 8, fr: 0.16, w: 1.22, mat: 5 }, // pole vault, its mat in the bend
      { k: 'runway', p0: L - s - 4, p1: L - 8, fr: 0.12, w: 1.22, pit: 7, boards: [9, 1] }, // long jump
      { k: 'mat', p: b / 2 - 2, fr: 0.5, l: 5, dm: 2, apron: 9, col: pad, bar: true }, // high jump, on track
      { k: 'circle', p: b + s + b / 2, fr: 0.55, board: true }, // shot put
      { k: 'sector', p: b + s + b / 2, fr: 0.55, len: 12 },
    ];
  }
  const H = L - s / 2, B = b + s / 2, T = b + s + b / 2; // (the middles of the straights and of turn two, laid out as the view from behind has them)
  const pad = course.theme.mat ?? MAT_BLUE, F = inField(course);
  if (F) { // (its own field: the ends are laid with what is around it, sideField)
    const runs = F.jumps === 'sides' ? [
      { k: 'runway', p0: H + 28, p1: H - 28, fr: 0.07, w: 1.22, mat: 6 }, { k: 'runway', p0: B + 28, p1: B - 28, fr: 0.07, w: 1.22, pit: 9, boards: [11, 2] },
    ] : [{ k: 'mat', p: b / 2 + 16, fr: 0.5, l: 5, wf: 0.1, col: pad, bar: true }];
    return /** @type {Item[]} */ ([...runs, { k: 'mat', p: b / 2, fr: 0.5, l: 4, wf: 0.1, col: pad, bar: true }, { k: 'circle', p: T - 20, fr: 0.54, cage: true }, { k: 'circle', p: T + 33, fr: 0.54, board: true }]);
  }
  return [
    { k: 'fan', p: b / 2, fr: 0.5, r: 30, rf: 0.4 }, { k: 'fan', p: T, fr: 0.5, r: 30, rf: 0.4 }, // the ends, in track surface
    ...[H, B].flatMap((m) => /** @type {Item[]} */ ([
      { k: 'runway', p0: m + 34, p1: m - 12, fr: 0.09, w: 1.22, pit: 9, boards: [11, 2] }, // long and triple jump
      { k: 'runway', p0: m - 20, p1: m + 24, fr: 0.24, w: 1.22, mat: 6 }, // pole vault
    ])),
    { k: 'mat', p: b / 2, fr: 0.5, l: 4, wf: 0.1, col: pad, bar: true }, // high jump
    { k: 'runway', p0: T + 14, p1: T - 12, fr: 0.5, w: 4, arc: true }, // javelin
    { k: 'sector', p: T - 20, fr: 0.54, len: 40 }, // discus and hammer sector
    { k: 'circle', p: T - 20, fr: 0.54, cage: true },
    { k: 'circle', p: T + 33, fr: 0.54, board: true }, // shot put
    { k: 'sector', p: T + 33, fr: 0.54, len: 18 },
  ];
}

// ------------------------------------------------------------------ side view
/** @type {WeakMap<SideScene, Cache>} */
const CACHE = new WeakMap();
/** The venue's rubber grain, marks and infield plan, made when the venue or style changes. @param {SideScene} sc */
function cacheOf(sc) {
  const key = `${sc.course.id}|${sc.gfx}|${sc.dpr}`, old = CACHE.get(sc);
  if (old?.key === key) return old;
  const [c, x] = canvas(128, 128), R = new RNG(hashStr(sc.course.id) + 5);
  const surf = sc.course.surface ?? SURFACE;
  if (sc.gfx === 'real') { // rubber crumb: fine light and dark grains
    for (let i = 0; i < 2600; i++) {
      const px = R.next() * 128, py = R.next() * 128, r = 0.35 + R.next() * 0.7;
      x.fillStyle = R.next() < 0.5 ? rgba(shade(surf, -0.35), 0.4) : rgba(mix(surf, '#fff4e4', 0.45), 0.32);
      x.fillRect(px, py, r * 1.6, r);
    }
  }
  /** @type {Cache} */
  const C = {
    key, grain: sc.ctx.createPattern(c, 'repeat'), marks: trackMarks(sc.course), items: sideLayout(sc.course),
    water: waterJump(sc.course), ads: null,
  };
  CACHE.set(sc, C);
  return C;
}

/**
 * The ground of a stadium from the side: the infield in mown stripes, and the strip between the
 * camera and the track. It takes the place of the open-country ground.
 * @param {SideScene} sc @param {CanvasRenderingContext2D} ctx @param {number} s0 @param {number} s1
 */
export function sideTrackGround(sc, ctx, s0, s1) {
  const { W, H, theme, ppm } = sc, indoor = !!sc.course.indoor, w = sc.track.widthAt(clamp(sc.camS, 0, sc.track.D));
  const yFar = sc.farTreeBase, yK = sc.ly(sc.camS, w), yF = sc.ly(sc.camS, sc.topDepth - 3.6), base = theme.grass;
  const g = ctx.createLinearGradient(0, yFar, 0, H); // the whole floor first
  if (indoor) {
    g.addColorStop(0, shade(base, -0.3));
    g.addColorStop(0.5, shade(base, -0.08));
    g.addColorStop(1, shade(base, -0.18));
  } else {
    if (sc.pixel) { g.addColorStop(0, base); g.addColorStop(1, base); } // flat: a gradient dithered into a checked band
    else { g.addColorStop(0, mix(base, theme.sky[1], 0.3)); g.addColorStop(0.45, base); g.addColorStop(1, shade(base, -0.12)); }
  }
  boxes(ctx, g, [0, yFar, W, H - yFar]);
  if (indoor) { // the arena floor: soft pools of light from the roof, seen flattened
    ctx.globalAlpha = 0.45;
    for (let s = Math.floor(s0 / 12) * 12; s < s1 + 12; s += 12) {
      const x = sc.sx(s + 6), r = 7 * ppm;
      ctx.drawImage(poolSprite(), x - r, yF, 2 * r, yK - yF);
    }
    ctx.globalAlpha = 1;
  } else if (sc.pixel) {
    // the pixel style: the infield in flat grass with tufts, no stripes or haze gradient, which
    // the palette pass turned into hard light and dark slabs
    const F = inField(sc.course);
    if (F) sideField(sc, ctx, F, [s0, s1], [yF, yK]); else pxInfield(sc, ctx, [s0, s1], [yF, yK]);
  } else {
    for (let s = Math.floor(s0 / 5) * 5; s < s1 + 5; s += 5) { // mown stripes, five meters wide, fixed to the ground
      const x0 = sc.sx(s), x1 = sc.sx(s + 5);
      boxes(ctx, Math.floor(s / 5) % 2 ? 'rgba(10,30,5,0.06)' : 'rgba(255,250,215,0.1)',
          [x0, yF, x1 - x0, yK - yF + 2]);
    }
    const hz = ctx.createLinearGradient(0, yF, 0, yK); // a little haze over the far half of the infield
    hz.addColorStop(0, rgba(theme.sky[1], 0.22)); hz.addColorStop(1, rgba(theme.sky[1], 0));
    boxes(ctx, hz, [0, yF, W, yK - yF]);
  }
  // between the camera and the track: an apron of track surface, then the edge of the stand
  ctx.fillStyle = shade(wetSurface(sc, 0.2), -0.1);
  ctx.beginPath();
  for (let s = s0; s <= s1 + 2; s += 2) ctx.lineTo(sc.sx(s), sc.ly(s, 0));
  for (let s = s1 + 2; s >= s0; s -= 2) ctx.lineTo(sc.sx(s), sc.ly(s, -1.6));
  ctx.fill();
  const yA = sc.gy(sc.camS) + 1.6 * sc.dpm;
  if (sc.geom?.bank) sideBankFace(sc, ctx, s0, s1, yA); // a near bend's outer face (bank.js)
  boxes(ctx, indoor ? '#26292f' : shade(theme.rough, -0.1), [0, yA, W, H - yA]);
  boxes(ctx, 'rgba(255,255,255,0.75)', [0, yA - 1, W, Math.max(1, ppm * 0.04)]);
}

/**
 * The track itself from the side: grain and wear, lane lines and the curb, the marks and lane
 * numbers, then the infield's field-event areas and the far side of the oval.
 * @param {SideScene} sc @param {CanvasRenderingContext2D} ctx @param {number} a @param {number} b
 * @param {number} s0 @param {number} s1
 */
// eslint-disable-next-line max-params -- the call shape scene.js uses
export function sideTrack(sc, ctx, a, b, s0, s1) {
  const C = cacheOf(sc), tr = sc.track, ppm = sc.ppm, g = /** @type {import('./sceneryShared.js').Oval} */ (sc.geom);
  const w = tr.widthAt(clamp(a, 0, tr.D)), nl = g.lanes, lw = w / nl, dark = shade(sc.course.surface ?? SURFACE, -0.4);
  /** @param {number} d0 @param {number} d1 @param {string | CanvasPattern} fill */
  const band = (d0, d1, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    for (let s = a; s <= b; s += 2) ctx.lineTo(sc.sx(s), sc.ly(s, d0));
    for (let s = b; s >= a; s -= 2) ctx.lineTo(sc.sx(s), sc.ly(s, d1));
    ctx.closePath(); ctx.fill();
  };
  // lane one is darker and more worn (it is at the top, along the curb), lane two a little
  band(w - lw, w, rgba(dark, 0.16));
  band(w - lw * 0.75, w - lw * 0.25, rgba(dark, 0.08));
  band(w - 2 * lw, w - lw, rgba(dark, 0.06));
  // the rubber's grain, fixed to the track (the cartoon style keeps the flat color)
  if (sc.gfx === 'real' && C.grain) {
    const k = clamp(ppm / 40, 0.5, 1.5), prevSmooth = ctx.imageSmoothingEnabled;
    C.grain.setTransform(new DOMMatrix().translate(-((sc.camS * ppm) % 128), sc.gy(sc.camS)).scale(k, k * 0.45));
    ctx.imageSmoothingEnabled = false; band(0, w, C.grain); ctx.imageSmoothingEnabled = prevSmooth;
  }
  if (g.bank) sideBankShade(sc, ctx, a, b, w);
  for (let k = 0; k < nl; k++) { // lane lines, crisp
    const pts = [];
    for (let s = a; s <= b; s += 2) pts.push(sc.sx(s), sc.ly(s, k * lw));
    strokePath(ctx, 'rgba(255,255,255,0.92)', Math.max(1, ppm * 0.035), pts);
  }
  // the inside line is the curb, raised and white with its shadow
  band(w, w + 0.18, 'rgba(0,0,0,0.25)');
  band(w - 0.02, w + 0.1, '#f4f4f0');
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let s = a; s <= b; s += 2) ctx.lineTo(sc.sx(s), sc.ly(s, w - 0.02));
  ctx.stroke();
  sideMarks(sc, ctx, C.marks, [a, b, w, lw]);
  sideInfield(sc, ctx, C, [a, b, w]);
  if (sc.race.steeple) sideGround(sc, ctx, s0, s1); // the water jump and the path to it
}
/** the surface as it is today @param {SideScene} sc @param {number} k as wetColor's */
const wetSurface = (sc, k) => { const S = /** @type {any} */ (sc); return wetColor(sc.course.surface ?? SURFACE, trackWet(S), wetSky(S), k); };
/**
 * The first race position at or after `from` with lap position p.
 * @param {SideScene} sc @param {number} p @param {number} from
 */
function nextAt(sc, p, from) {
  const L = /** @type {import('./sceneryShared.js').Oval} */ (sc.geom).lap, s = p - (sc.track.offset || 0);
  return s + Math.ceil((from - s) / L) * L;
}
/**
 * Starts, the break line and relay zones (short marks across each lane, lane 1 at the top), and
 * the lane numbers just past the finish line and at the 200 m start, read from the stands.
 * @param {SideScene} sc @param {CanvasRenderingContext2D} ctx @param {Mark[]} marks
 * @param {[number, number, number, number]} span a, b, the track's width and a lane's
 */
function sideMarks(sc, ctx, marks, [a, b, w, lw]) {
  const ppm = sc.ppm, g = /** @type {import('./sceneryShared.js').Oval} */ (sc.geom), L = g.lap;
  for (const m of marks) {
    for (let s = nextAt(sc, m.p, a - 1); s < b + 1; s += L) {
      const dTop = w - (m.k - 1) * lw, x = sc.sx(s), y = (/** @type {number} */ f) => sc.ly(s, dTop - lw * f);
      switch (m.kind) {
        case 'bar':
          ctx.fillStyle = m.col; ctx.beginPath();
          ctx.moveTo(x - ppm * 0.25, y(0.15)); ctx.lineTo(x + ppm * 0.25, y(0.15));
          ctx.lineTo(x + ppm * 0.25, y(0.3)); ctx.lineTo(x - ppm * 0.25, y(0.3));
          ctx.fill();
          break;
        case 'tri':
          ctx.fillStyle = m.col; ctx.beginPath();
          ctx.moveTo(x - ppm * 0.3, y(0.1)); ctx.lineTo(x + ppm * 0.3, y(0.1)); ctx.lineTo(x, y(0.4));
          ctx.fill();
          break;
        case 'line':
          strokePath(ctx, m.col, Math.max(1.5, ppm * 0.06), [x, sc.ly(s, dTop), x, sc.ly(s, w - m.k * lw)]);
          break;
      }
    }
  }
  for (const pN of sc.course.indoor ? [2.2] : [2.2, 202.2]) {
    for (let s = nextAt(sc, pN, a - 1); s < b + 2; s += L) {
      const x = sc.sx(s);
      if (x < -40 || x > sc.W + 40) continue;
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(lw * ppm * 0.95)}px "Barlow Condensed", sans-serif`;
      for (let k = 1; k <= g.lanes; k++) {
        const y = sc.ly(s, w - (k - 0.5) * lw);
        ctx.setTransform(sc.dpr, 0, 0, sc.dpr * (sc.dpm / ppm) * 1.25, x * sc.dpr, y * sc.dpr);
        ctx.fillText(String(k), 0, 0);
      }
      ctx.restore();
    }
  }
}

// ------------------------------------------------------------------ the infield, side view
/**
 * What the infield painters share: the camera, the visible stretch a..b, the track's width, the
 * infield's width inW between the curbs, how much indoors squeezes things laid on it (kz),
 * depth of a share of the infield (dOf) and the mirror for the far side (P, F).
 * @typedef {{ sc: SideScene, ctx: CanvasRenderingContext2D, a: number, b: number, w: number, L: number,
 *   inW: number, kz: number, surf: string, indoor: boolean, dOf: (fr: number) => number,
 *   sOf: (p: number) => number, vis: (s0: number, s1: number) => boolean }} Field
 */
/** @typedef {{ P: (p: number) => number, F: (fr: number) => number }} Mirror */

/**
 * The infield's field-event areas, the far straight and the boards in front of the far stand.
 * @param {SideScene} sc @param {CanvasRenderingContext2D} ctx @param {Cache} C @param {[number, number, number]} span
 */
function sideInfield(sc, ctx, C, [a, b, w]) {
  const g = /** @type {import('./sceneryShared.js').Oval} */ (sc.geom), td = sc.topDepth, indoor = !!sc.course.indoor;
  if (td - w <= 6) return;
  const f0 = td - 3.6, f1 = td - 1.0, inW = f0 - w - 0.6, L = g.lap;
  /** @type {Field} */
  const Fd = {
    sc, ctx, a, b, w, L, inW, indoor, surf: wetSurface(sc, 0.8),
    // the infield is squeezed into the band between the curbs, so a pit or mat scales with inW
    // and stays well clear of the running lanes on both indoor and outdoor tracks
    kz: clamp(inW / (indoor ? 2 * g.R : 22), 0.25, 1),
    dOf: (fr) => w + 0.3 + fr * inW,
    sOf: (p) => nextAt(sc, p, a - 60),
    vis: (s0, s1) => Math.max(s0, s1) > a - 2 && Math.min(s0, s1) < b + 2,
  };
  for (const it of C.items) for (const M of mirrors(it, g)) flatItem(Fd, it, M); // flat things first
  if (C.water && !C.water.out && !sc.race.steeple) sideWaterJump(Fd, C.water);
  for (const it of C.items) { // upright things: the discus cage's net on its poles
    if (it.k === 'circle' && it.cage) for (const M of mirrors(it, g)) sideCage(Fd, it, M);
  }
  sideFar(Fd, C, [f0, f1]);
  sideFolk(Fd);
}
/** what they keep warm in, and an official's coat */ const KIT = ['#c8102e', '#2f6fc4', '#e0a520', '#2e8b57', '#8b8f98', '#e86a1c', '#e9e6dc'];
/** @type {WeakMap<object, { p: number, fr: number, sp: import('./sceneryShared.js').Fan }[]>} */ const FOLK = new WeakMap();
/** Those on the infield, warming up and waiting their turn, farthest first. @param {Field} Fd */
function sideFolk(Fd) {
  const { sc, ctx, indoor, L } = Fd, own = /** @type {any} */ (sc);
  if (!own.fan) return;
  let all = FOLK.get(sc.course);
  if (!all) {
    const n = indoor ? sc.theme.floor ?? 22 : 26, seed = hashStr(sc.course.id);
    all = [];
    for (let i = 0; i < n; i++) {
      const p = hash(seed % 9973 + i, 3) * L, fr = indoor ? [0.23, 0.29, 0.8, 0.88][i % 4] + hash(i, 4) * 0.05 : [0.16, 0.34, 0.66, 0.84][i % 4] + hash(i, 4) * 0.04;
      all.push({ p, fr, sp: { ...own.fan(seed % 9973 + i * 131), sign: undefined, flag: null, cheer: 0, close: true, turn: [undefined, 'left', 'right', 'back'][Math.floor(hash(i, 9) * 4)], umbrella: null, coat: KIT[i % KIT.length], pants: i % KIT.length === 6 ? '#b9a988' : '#23262c' } });
    }
    all.sort((a, b) => b.fr - a.fr); FOLK.set(sc.course, all);
  }
  all.forEach(({ p, fr, sp }, i) => {
    for (let s = Fd.sOf(p); s < Fd.b + 3; s += L) {
      if (!Fd.vis(s - 1, s + 1)) continue;
      const d = Fd.dOf(fr), k = 0.74 * sc.ppm * sc.depthScale(sc.vd(s, d)), x = sc.sx(s), y = sc.ly(s, d);
      ctx.fillStyle = 'rgba(12,16,24,.25)'; ctx.beginPath(); ctx.ellipse(x, y, 0.34 * k, Math.max(1, 0.08 * k), 0, 0, TAU); ctx.fill();
      if (!own.pp?.crowd(ctx, [x, y, k], { sp, t: 0, key: 910000 + i })) drawSpectator(ctx, x, y, k, sp, 0);
    }
  });
}
/**
 * The item as seen from the near side, and mirrored as seen from the far side if it is off the
 * middle of the infield.
 * @param {Item} it @param {import('./sceneryShared.js').Oval} g @returns {Mirror[]}
 */
function mirrors(it, g) {
  const near = { P: (/** @type {number} */ p) => p, F: (/** @type {number} */ fr) => fr };
  const far = { P: (/** @type {number} */ p) => acrossOn(g, p), F: (/** @type {number} */ fr) => 1 - fr };
  const mirror = it.k === 'straight' || (it.k !== 'fan' && Math.abs(it.fr - 0.5) > 0.05);
  return mirror ? [near, far] : [near];
}
/** @param {Field} Fd @param {Box} bx @param {string} col */
function rect({ sc, ctx }, [s0, s1, d0, d1], col) {
  const x0 = sc.sx(s0), x1 = sc.sx(s1);
  boxes(ctx, col, [Math.min(x0, x1), sc.ly(s0, d1), Math.abs(x1 - x0), sc.ly(s0, d0) - sc.ly(s0, d1)]);
}
/**
 * Indoors the straightaway and runways are laid on the arena floor: a little of the floor's
 * dimness over them and a dark seam around them, so they sit in it rather than float on it.
 * @param {Field} Fd @param {Box} bx
 */
function laid({ sc, ctx, indoor }, [s0, s1, d0, d1]) {
  if (!indoor) return;
  const x0 = Math.min(sc.sx(s0), sc.sx(s1)), x1 = Math.max(sc.sx(s0), sc.sx(s1)), y0 = sc.ly(s0, d1);
  const y1 = sc.ly(s0, d0);
  // dimmed toward the floor, with no seam: an outline around them read as a raised slab
  boxes(ctx, 'rgba(40,44,52,0.34)', [x0, y0, x1 - x0, y1 - y0]);
}
/**
 * A landing mat: its top hpx above the floor, its front face down to the floor (a band of the
 * base color along the bottom if given), and its shadow on the floor.
 * @param {Field} Fd @param {Box} bx s0, s1, front and back depth @param {number} hpx
 * @param {[string, string, string?]} cols top, front, base
 */
function mat({ sc, ctx }, [s0, s1, dF, dB], hpx, [top, front, base]) {
  const x0 = sc.sx(s0), x1 = sc.sx(s1), yB = sc.ly(s0, dB), yF = sc.ly(s0, dF);
  boxes(ctx, 'rgba(0,0,0,0.3)', [x0 + 1, yF - 1, x1 - x0 + 2, 3]);
  boxes(ctx, top, [x0, yB - hpx, x1 - x0, Math.max(1, yF - yB)]);
  boxes(ctx, front, [x0, yF - hpx, x1 - x0, hpx]);
  if (base) boxes(ctx, base, [x0, yF - hpx * 0.45, x1 - x0, hpx * 0.45]);
  ctx.strokeStyle = 'rgba(10,12,16,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(x0 - 0.5, yB - hpx - 0.5, x1 - x0 + 1, yF - yB + hpx + 1);
}
/**
 * A line across the course at s. @param {Field} Fd @param {number} s @param {[number, number]} ds @param {string} col
 * @param {number} wid
 */
function across({ sc, ctx }, s, [d0, d1], col, wid) {
  strokePath(ctx, col, wid, [sc.sx(s), sc.ly(s, d0), sc.sx(s), sc.ly(s, d1)]);
}

/** @param {Field} Fd @param {Item} it @param {Mirror} M */
function flatItem(Fd, it, M) {
  switch (it.k) {
    case 'straight': return straightaway(Fd, it, M);
    case 'runway': return runway(Fd, it, M);
    case 'fan': case 'mat': case 'sector': case 'circle':
      for (let s = Fd.sOf(M.P(it.p)); s < Fd.b + 60; s += Fd.L) spot(Fd, it, [s, M.F(it.fr)]);
  }
}
/**
 * The sprint straightaway on an arena floor, its lanes and its start and finish lines.
 * @param {Field} Fd @param {Extract<Item, { k: 'straight' }>} it @param {Mirror} M
 */
function straightaway(Fd, it, { P, F }) {
  const { sc, ctx } = Fd;
  for (let s = Fd.sOf(Math.min(P(it.p0), P(it.p1))); s < Fd.b + 60; s += Fd.L) {
    const sA = s, sB = s + it.p1 - it.p0;
    if (!Fd.vis(sA, sB)) continue;
    const d0 = Fd.dOf(Math.min(F(it.fr0), F(it.fr1))), d1 = Fd.dOf(Math.max(F(it.fr0), F(it.fr1)));
    rect(Fd, [sA, sB, d0, d1], Fd.sc.theme.sprintCol ?? Fd.surf); laid(Fd, [sA, sB, d0, d1]);
    for (let k = 0; k <= it.lanes; k++) {
      const dd = d0 + ((d1 - d0) * k) / it.lanes;
      boxes(ctx, 'rgba(255,255,255,0.8)', [sc.sx(sA), sc.ly(sA, dd) - 0.5, sc.sx(sB) - sc.sx(sA), 1]);
    }
    across(Fd, sA + 4, [d0, d1], 'rgba(255,255,255,0.9)', 2);
    across(Fd, sB - 6, [d0, d1], 'rgba(255,255,255,0.9)', 2);
  }
}
/**
 * A runway along the straight, then a sand pit, a mat or a throwing arc at its end.
 * @param {Field} Fd @param {Extract<Item, { k: 'runway' }>} it @param {Mirror} M
 */
function runway(Fd, it, { P, F }) {
  const { sc, ctx, kz, surf } = Fd, pA = P(it.p0), pB = P(it.p1);
  const dir = Math.sign(it.p1 - it.p0) * (pB === it.p1 ? 1 : -1);
  for (let s = Fd.sOf(pA); s < Fd.b + 60; s += Fd.L) {
    const sB = s + dir * Math.abs(it.p1 - it.p0), d = Fd.dOf(F(it.fr)), half = it.w * 0.5 * kz;
    if (!Fd.vis(s, sB + dir * (it.pit ?? it.mat ?? (it.arc ? 1 : 0)))) continue;
    const rw = Fd.indoor ? sc.theme.sprintCol ?? surf : mix(surf, sc.theme.grass, 0.18); // outdoors weathered toward the grass beside it
    rect(Fd, [Math.min(s, sB), Math.max(s, sB), d - half, d + half], it.arc ? mix(rw, '#c9c2b4', 0.15) : rw);
    laid(Fd, [s, sB, d - half, d + half]);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const e of [-half, half]) ctx.fillRect(Math.min(sc.sx(s), sc.sx(sB)), sc.ly(s, d + e) - 0.5,
        Math.abs(sc.sx(sB) - sc.sx(s)), 1);
    if (it.pit) sandPit(Fd, [sB, dir, d, half], it.pit, it.boards ?? []);
    if (it.mat) {
      const s2 = sB + dir * it.mat, hpx = 0.8 * sc.ppm * sc.depthScale(sc.vd(sB, d));
      const dMax = Fd.w + 0.3 + Fd.inW;
      const m0 = Math.max(Fd.w + 0.35, d - 2.5 * kz), m1 = Math.min(dMax, Math.max(m0 + 0.4, d + 2.5 * kz));
      mat(Fd, [Math.min(sB, s2), Math.max(sB, s2), m0, m1], hpx,
          [sc.theme.mat ?? MAT_BLUE, shade(sc.theme.mat ?? MAT_BLUE, -0.25), sc.theme.mat ? mix(sc.theme.mat, '#ffffff', 0.4) : MAT_RED]);
      for (const e of [-1.6 * kz, 1.6 * kz]) { // the standards either side
        boxes(ctx, '#d8d8d2', [sc.sx(sB) - 1, sc.ly(sB, clamp(d + e, Fd.w + 0.35, dMax)) - 4.8 * sc.ppm * 0.5, 2, 4.8 * sc.ppm * 0.5]);
      }
    }
    if (it.arc) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1.5, sc.ppm * 0.06);
      const [a0, a1] = dir > 0 ? [-Math.PI / 2, Math.PI / 2] : [Math.PI / 2, Math.PI * 1.5];
      ctx.beginPath(); ctx.ellipse(sc.sx(sB), sc.ly(sB, d), 1.2 * sc.ppm, it.w * kz * sc.dpm * 0.6, 0, a0, a1); ctx.stroke();
    }
  }
}
/**
 * A sand pit `len` long past the runway's end sB, raked, and the take-off boards.
 * @param {Field} Fd @param {[number, number, number, number]} at sB, direction, depth, the runway's half width
 * @param {number} len @param {number[]} boards meters before the pit
 */
function sandPit(Fd, [sB, dir, d, half], len, boards) {
  const { sc, ctx, kz } = Fd, s2 = sB + dir * len, lo = Math.min(sB, s2), hi = Math.max(sB, s2);
  const dMax = Fd.w + 0.3 + Fd.inW;
  const p0 = Math.max(Fd.w + 0.35, d - 1.5 * kz), p1 = Math.min(dMax, Math.max(p0 + 0.4, d + 1.5 * kz));
  const inset = Math.min(0.15 * kz, (p1 - p0) * 0.15);
  rect(Fd, [lo, hi, p0, p1], shade(SAND, -0.15));
  rect(Fd, [lo + 0.15, hi - 0.15, p0 + inset, p1 - inset], SAND);
  laid(Fd, [lo, hi, p0, p1]);
  ctx.fillStyle = 'rgba(120,96,60,0.35)';
  for (let k = 0; k < 6; k++) {
    const ss = lo + 1 + hash(k, 41) * (len - 2);
    ctx.fillRect(sc.sx(ss), sc.ly(ss, p0 + inset + hash(k, 42) * (p1 - p0 - 2 * inset)), sc.ppm * 0.35, 1.5);
  }
  for (const bd of boards) across(Fd, sB - dir * bd, [Math.max(Fd.w + 0.35, d - half), Math.min(dMax, d + half)], '#ffffff', Math.max(2, sc.ppm * 0.12));
}
/**
 * Something at one spot: the high jump fan or mat, a throwing sector or circle.
 * @param {Field} Fd @param {Extract<Item, { k: 'fan' | 'mat' | 'sector' | 'circle' }>} it
 * @param {[number, number]} at race position, share of the infield
 */
function spot(Fd, it, [s, fr]) {
  const { sc, ctx, kz, inW } = Fd, ppm = sc.ppm, d = Fd.dOf(fr), x = sc.sx(s), y = sc.ly(s, d);
  switch (it.k) {
    case 'fan':
      if (!Fd.vis(s - it.r, s + it.r)) return;
      ctx.fillStyle = Fd.surf;
      ctx.beginPath();
      ctx.ellipse(x, y, it.r * ppm, it.rf * inW * sc.dpm, 0, 0, TAU);
      ctx.fill();
      if (Fd.indoor) { ctx.fillStyle = 'rgba(40,44,52,0.34)'; ctx.fill(); } // laid on the arena floor
      return;
    case 'mat': return Fd.vis(s - 4, s + 4) ? jumpMat(Fd, it, [s, d]) : undefined;
    case 'sector': {
      if (!Fd.vis(s - it.len, s + it.len)) return;
      // two white lines fanning out from the circle across the grass
      const toward = fr > 0.5 ? -1 : 1, spread = Math.min(inW * 0.4, it.len * 0.3);
      for (const e of [-1, 1]) {
        strokePath(ctx, 'rgba(255,255,255,0.3)', 1, [x, y, sc.sx(s + e * it.len * 0.3), sc.ly(s, d + toward * spread)]);
      }
      return;
    }
    case 'circle': {
      if (!Fd.vis(s - 4, s + 4)) return;
      const r = it.cage ? 1.25 : 1.07;
      ctx.fillStyle = '#9c9a94';
      ctx.beginPath(); ctx.ellipse(x, y, (r + 0.4) * ppm, (r + 0.4) * kz * sc.dpm, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.beginPath(); ctx.ellipse(x, y, r * ppm, r * kz * sc.dpm, 0, 0, TAU); ctx.stroke();
      if (it.board) boxes(ctx, '#f4f4f0',
          [x - r * ppm * 0.6, sc.ly(s, d + (fr > 0.5 ? -r : r) * kz) - 2, r * ppm * 1.2, 3]);
    }
  }
}
/**
 * The high jump mat, on an apron of track surface indoors, with its standards and bar.
 * @param {Field} Fd @param {Extract<Item, { k: 'mat' }>} it @param {[number, number]} at race position, depth
 */
function jumpMat(Fd, it, [s, d]) {
  const { sc, ctx, kz, indoor } = Fd, ppm = sc.ppm;
  const dd = it.dm ? it.dm * kz : (it.wf ?? 0) * Fd.inW, hpx = 0.7 * ppm * sc.depthScale(sc.vd(s, d));
  if (it.apron) {
    const a0 = s - it.apron * 0.6, a1 = s + it.apron, e = 2.5 * dd;
    rect(Fd, [a0, a1, d - e, d + e], Fd.surf); laid(Fd, [a0, a1, d - e, d + e]);
  }
  const top = indoor ? mix(it.col, '#ffffff', 0.22) : it.col; // indoors lit from above
  mat(Fd, [s - it.l / 2, s + it.l / 2, d - dd, d + dd], hpx, [top, shade(it.col, indoor ? -0.4 : -0.3)]);
  if (!it.bar) return;
  const hb = 2.0 * ppm * sc.depthScale(sc.vd(s, d)), xb = sc.sx(s - it.l / 2 - 0.3);
  const yN = sc.ly(s, d + dd + 0.3), yF = sc.ly(s, d - dd - 0.3);
  boxes(ctx, '#e8e8e2', [xb - 1, yN - hb, 2, hb], [xb - 1, yF - hb, 2, hb]);
  strokePath(ctx, '#f2c230', 2, [xb, yN - hb * 0.95, xb, yF - hb * 0.95]);
}
/**
 * The steeplechase water jump inside the second bend, when this race doesn't use it (the race's
 * own pit is drawn with its path in a steeplechase): the pit and its fixed barrier, a striped bar
 * on three legs, leaning a little toward the middle of the screen as a lens would show it.
 * @param {Field} Fd @param {WaterPlan} S
 */
function sideWaterJump(Fd, S) {
  const { sc, ctx, w } = Fd, ppm = sc.ppm;
  for (let s = Fd.sOf(S.pW); s < Fd.b + 10; s += Fd.L) {
    if (!Fd.vis(s - 2, s + 6)) continue;
    const d0 = w - detourDepth(S, S.pW) - 3.66, d1 = d0 + 3.66;
    rect(Fd, [s - 0.4, s + 4.06, d0 - 0.4, d1 + 0.4], Fd.surf);
    const x0 = sc.sx(s), x1 = sc.sx(s + 3.66), gr = ctx.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, '#1f4d63'); gr.addColorStop(0.6, '#3f7f96'); gr.addColorStop(1, '#78aebd');
    boxes(ctx, gr, [x0, sc.ly(s, d1), x1 - x0, sc.ly(s, d0) - sc.ly(s, d1)]);
    boxes(ctx, 'rgba(255,255,255,0.35)', [x0, sc.ly(s, d1), x1 - x0, 1]);
    const hb = 0.914 * ppm * sc.depthScale(sc.vd(s, d0)), dir = Math.sign(sc.W / 2 - x0) || 1;
    const X = (/** @type {number} */ dd) => x0 + (dd - (d0 + d1) / 2) * 0.14 * ppm * dir;
    for (const dd of [d0 + 0.1, (d0 + d1) / 2, d1 - 0.1]) boxes(ctx, '#d8d4cb', [X(dd) - 1, sc.ly(s, dd) - hb, 2, hb]);
    const th = Math.max(2, 0.127 * ppm * 1.3);
    for (let i = 0; i < 6; i++) {
      const da = d1 - (i * 3.66) / 6, db = d1 - ((i + 1) * 3.66) / 6, ya = sc.ly(s, da) - hb, yb = sc.ly(s, db) - hb;
      ctx.fillStyle = i % 2 ? '#1b1b1b' : '#f4f2ec';
      ctx.beginPath();
      ctx.moveTo(X(da) - 2, ya); ctx.lineTo(X(da) + 2, ya); ctx.lineTo(X(db) + 2, yb);
      ctx.lineTo(X(db) + 2, yb + th); ctx.lineTo(X(db) - 2, yb + th); ctx.lineTo(X(db) - 2, yb);
      ctx.closePath(); ctx.fill();
    }
  }
}
/**
 * The discus cage: a net on poles around the circle, open toward the middle of the infield.
 * @param {Field} Fd @param {Extract<Item, { k: 'circle' }>} it @param {Mirror} M
 */
function sideCage(Fd, it, { P, F }) {
  const { sc, ctx, kz } = Fd, dMax = Fd.w + 0.3 + Fd.inW;
  for (let s = Fd.sOf(P(it.p)); s < Fd.b + 10; s += Fd.L) {
    if (!Fd.vis(s - 5, s + 5)) continue;
    const d = Fd.dOf(F(it.fr)), sk = sc.ppm * sc.depthScale(sc.vd(s, d)), hgt = 3.6 * sk, R = 3.4;
    const open = F(it.fr) > 0.5 ? -1 : 1;
    /** @type {[number, number][]} */
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const ang = (open > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + (i / 8 - 0.5) * Math.PI * 1.55 + Math.PI;
      pts.push([sc.sx(s + Math.cos(ang) * R), sc.ly(s, clamp(d + Math.sin(ang) * R * kz, Fd.w + 0.35, dMax))]);
    }
    ctx.fillStyle = 'rgba(40,46,52,0.22)';
    for (let i = 0; i < 8; i++) {
      const [xa, ya] = pts[i], [xb, yb] = pts[i + 1];
      ctx.beginPath();
      ctx.moveTo(xa, ya);
      ctx.lineTo(xb, yb);
      ctx.lineTo(xb, yb - hgt);
      ctx.lineTo(xa, ya - hgt);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,46,52,0.75)'; ctx.lineWidth = Math.max(1, sk * 0.06);
    ctx.beginPath();
    for (const [xp, yp] of pts) { ctx.moveTo(xp, yp); ctx.lineTo(xp, yp - hgt); }
    ctx.stroke();
    strokePath(ctx, 'rgba(40,46,52,0.75)', 1, pts.flatMap(([xp, yp]) => [xp, yp - hgt]));
  }
}
/**
 * The far side of the oval (its lanes, its curb on the infield side) and the boards in front of
 * the far stand: 40 m of them, laid out at 8 px a meter and stretched to the width they are
 * drawn at, which keeps the words sharp.
 * @param {Field} Fd @param {Cache} C @param {[number, number]} far f0, f1: the far track's depths
 */
function sideFar(Fd, C, [f0, f1]) {
  const { sc, ctx, a, b, surf } = Fd, ppm = sc.ppm, x0s = sc.sx(a), x1s = sc.sx(b);
  const yA = (/** @type {number} */ d) => sc.ly(a, d);
  if (sc.geom?.bank) sideFarTrack(sc, ctx, a, b, f0, f1, surf); // rising on its bends (bank.js)
  else {
    boxes(ctx, shade(surf, -0.06), [x0s, yA(f1), x1s - x0s, yA(f0) - yA(f1)]);
    boxes(ctx, rgba(shade(surf, -0.4), 0.15), [x0s, yA(f0 + 0.45), x1s - x0s, yA(f0) - yA(f0 + 0.45)]);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let k = 1; k <= 4; k++) ctx.fillRect(x0s, yA(f0 + (k * (f1 - f0)) / 5) - 0.5, x1s - x0s, 1);
    boxes(ctx, '#f4f4f0', [x0s, yA(f0) - 1, x1s - x0s, 2]);
  }
  const bd = sc.topDepth - 0.6, hh = 0.9 * ppm * sc.depthScale(bd) * 0.4, yb = yA(bd);
  if (C.ads?.h !== Math.round(hh) || C.ads.ppm !== Math.round(ppm)) {
    const hpx = Math.max(8, Math.round(hh * sc.dpr)), [cv, x] = canvas(Math.min(8000, Math.round(40 * ppm * sc.dpr)), hpx);
    x.scale(cv.width / 320, sc.dpr);
    const front = venueLook(sc.course).front;
    if (front) paintFront(x, front, [320, hpx / sc.dpr], 8); else paintAds(x, [0, 0, 320, hpx / sc.dpr], { pxm: 8, seed: hashStr(sc.course.id) + 9 });
    C.ads = { cv, h: Math.round(hh), ppm: Math.round(ppm) };
  }
  const cv = C.ads.cv, tw = 40 * ppm, ax = -(((a * ppm) % tw) + tw) % tw;
  if (sc.geom?.bank) return sideFarBoards(sc, ctx, a, b, bd, cv, tw, ax, hh);
  for (let x = x0s + ax - tw; x < x1s + tw; x += tw) ctx.drawImage(cv, 0, 0, cv.width, cv.height, x, yb - hh, tw, hh);
  boxes(ctx, 'rgba(0,0,0,0.25)', [x0s, yb, x1s - x0s, Math.max(1, hh * 0.12)]);
}

/**
 * A track's own field (infields.js) from the side: what is laid around it, the turf, mown in stripes, and its lines.
 * @param {SideScene} sc @param {CanvasRenderingContext2D} ctx @param {import('./infields.js').InField} F @param {[number, number]} s01 @param {[number, number]} y01
 */
function sideField(sc, ctx, F, [s0, s1], [yF, yK]) {
  const g = /** @type {import('./sceneryShared.js').Oval} */ (sc.geom), L = g.lap, turf = F.turf ?? sc.theme.grass, [hl, hw] = F.half, Y = (/** @type {number} */ fr) => yK + (yF - yK) * fr;
  const mid = 0.5, wide = Math.min(0.46, hw / (2 * g.R)), top = Y(mid + wide), bot = Y(mid - wide), white = 'rgba(240,242,236,.85)', px = 1 / (sc.dpr || 1);
  boxes(ctx, F.round ?? shade(wetSurface(sc, 0.4), -0.04), [sc.sx(s0), yF, sc.sx(s1 + 2) - sc.sx(s0), yK - yF]);
  for (const m of [L - g.str / 2, g.bend + g.str / 2]) {
    for (let c = nextAt(sc, m - hl, s0 - 2 * hl - 4) + hl; c - hl < s1; c += L) {
      const box = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {string} */ col, y0 = top, y1 = bot) => { const x0 = sc.sx(c + a0), x1 = sc.sx(c + a1); boxes(ctx, col, [x0, y0, Math.max(px, x1 - x0), Math.max(px, y1 - y0)]); };
      const bar = (/** @type {number} */ a) => box(a - 0.06, a + 0.06, white);
      if (F.round) box(-hl - 2, hl + 2, shade(turf, -0.06), Y(mid + wide + 0.03), Y(mid - wide - 0.03));
      box(-hl, hl, turf);
      for (let a = -hl, i = 0; a < hl - 0.1; a += hl / 10, i++) if (i % 2) box(a, a + hl / 10, mix(turf, '#f6f1c4', 0.07));
      if (F.pitch === 'plain') continue;
      if (F.pitch === 'football') {
        const goal = hl - 9.14;
        if (F.ends) { box(-hl, -goal, F.ends); box(goal, hl, F.ends); } else { bar(-hl); bar(hl); }
        for (let i = 0; i <= 20; i++) bar(-goal + (goal / 10) * i);
      } else for (const a of [-hl, -hl + 16.5, 0, hl - 16.5, hl]) bar(a);
      box(-hl, hl, white, top, top + px); box(-hl, hl, white, bot - 2 * px, bot);
    }
  }
}
/**
 * The pixel style's infield: flat grass with a scatter of darker and lighter tufts fixed to the
 * ground, thinning into the distance, so it has texture without slabs.
 * @param {SideScene} sc @param {CanvasRenderingContext2D} ctx @param {[number, number]} s01 @param {[number, number]} y01
 */
function pxInfield(sc, ctx, [s0, s1], [yF, yK]) {
  const g = sc.theme.grass, dark = shade(g, -0.14), lite = mix(g, '#e8f0b0', 0.16), A = sc.dpr ? 1 / sc.dpr : 1;
  const rows = Math.max(4, Math.round((yK - yF) / (3 * A)));
  for (const [col, salt] of /** @type {[string, number][]} */ ([[dark, 7], [lite, 13]])) {
    ctx.fillStyle = col; ctx.beginPath();
    for (let m = Math.floor(s0); m < s1 + 1; m++) {
      for (let r = 0; r < rows; r++) {
        const k = m * 131 + r * 7 + salt, t = r / rows;
        if (hash(k, 91) > 0.18 + 0.25 * t) continue;
        const x = Math.round((sc.sx(m + hash(k, 92))) / A) * A, y = Math.round((yF + (yK - yF) * (r + hash(k, 93)) / rows) / A) * A;
        ctx.rect(x, y, A * (t > 0.5 ? 2 : 1), A);
      }
    }
    ctx.fill();
  }
}
