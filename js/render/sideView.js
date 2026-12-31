// The side view's picture, back to front: the sky and what stands on the horizon, the field,
// the course and its features, the runners, and what passes in front of the lens. The scene
// (scene.js) owns the camera and the projection (sx, gy, ly); these draw with it.

import { drawRest, restNow, tallAt } from './afterLine.js';
import { sideSnow, ropeHex } from './snow.js';
import { underRoof } from './barn.js';
import { sprintArt } from './sprintArt.js';
import { trackColor } from './xcTracks.js';
import { trackWet, wetColor, wetSky } from './wetTrack.js';
import { sideCoach } from './coachFigure.js';
import { clamp, hexToRgb, mix, shade, rgba } from '../util.js';
import { wearOf } from './clothes.js';
import { computePose, drawRunnerFigure, drawSpectator, kitFor, fallAmount } from './runner.js';
import { GHOST_A } from './chaseRunner.js';
import { sideItems, runnerShift, jumpPose, jumpLegs, splashFx, hayHop } from './steeple.js';
import { placeLandmarks } from './landmarks.js';
import { misty, mistOn } from './mist.js';
import { drawSun, sunSky } from './sunLight.js';
import { ownFans } from './ownFans.js';
import { crowdHere } from '../sim/crowd.js';
import { standAt, standKind, across, drawMast, drawBoard, boardInfo, drawArenaRoof } from './stadium.js';
import {
  drawPuddle, drawSideMid, groundTop, topX, sideCanopy, sideField, sideCourse, sideShadows, landOval, sideTreeList, sideCrowd, sideFurniture,
  sideCourseItems, sideNear, isXc, treeTall, treesAhead, roofDepth, roofSolid,
} from './sideScenery.js';
import { sideTrackGround, sideTrack, thinAt } from './trackScenery.js';
import { figuresOf } from '../sim/relay.js';
import { pxFieldSide, pxCourseSide, pxLine } from './pixelGround.js';
import { cloudedOver, fillSky, skyStops } from './skyFill.js';
import { sideLamps } from './lightOver.js';
import { easeTo } from './skyEase.js';
import { AUTUMN, disc, poly, polyline } from './backdrop.js';
import { drawFeatures } from './sideFeatures.js';
import { inBarn } from './barn.js';
import { sideGates } from './cutGate.js';
import { mtsacEdge } from './mtsacProps.js';
import { sideMapGround } from './sideAerial.js';
import { laidAt } from './sideMapped.js';
import { besideFences, besideGround, farBuildings, inPlace, fieldBuildings } from './sideBuilt.js';
import { drawnAs } from '../sim/track.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./sceneTypes.js').SceneRunner} SceneRunner */
/** @typedef {import('./sceneTypes.js').Drawn} Drawn */
/** @typedef {(s: number) => number | null} DepthFn  a tape's depth at s, or null where it has none */
/**
 * What stands behind the course (sideScenery.js): a tree sprite, or anything that draws itself.
 * @typedef {{ s: number, d: number, spr: HTMLCanvasElement, h: number, woods: boolean }
 *   | { s: number, d: number, draw: (sc: Scene, ctx: Ctx, x: number, y: number, k: number, it: object) => void }
 * } BackItem
 */
/** @typedef {{ s: number, dep: number, k?: number, draw?: (ctx: Ctx) => void }} Bale  sorted in with the runners */

export const TAU = Math.PI * 2;
/** a hash of (i, salt) in [0, 1): what's where along the course @param {number} i @param {number} salt */
export const H1 = (i, salt) => {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

/** The side view's frame, from the sky down to the weather. @param {Scene} sc @param {Ctx[]} on where the far country
 * goes, and where all in front of it does (farStill.js) @param {number} s0 @param {number} s1 @param {number} dt */
export function drawSide(sc, on, s0, s1, dt) { for (const g = sideDrawn(sc, on, s0, s1, dt, false); !g.next().done;); }
/** the same a layer at a time, and in bits a runner at a time: drawn unseen before it is shown (Scene.sideUnseen)
 * @param {Scene} sc @param {Ctx[]} on @param {number} s0 @param {number} s1 @param {number} dt @param {boolean} bits @returns {Generator<void, void>} */
// eslint-disable-next-line max-params -- drawSide's own, and whether in bits
export function* sideDrawn(sc, [far, ctx], s0, s1, dt, bits) {
  sky(sc, far);
  if (bits) yield;
  ground(sc, ctx, s0, s1);
  if (isXc(sc)) sideShadows(sc, ctx, s0, s1, false);
  if (misty(sc)) mistOn(sc, ctx, sc.horizonY + (sc.H - sc.insetBottom) * 0.06);
  if (bits) yield;
  backObjects(sc, ctx, s0, s1);
  if (bits) yield;
  drawCourse(sc, ctx, s0, s1);
  if (bits) yield;
  if (isXc(sc)) sideShadows(sc, ctx, s0, s1, true);
  drawWet(sc, ctx, s0, s1);
  if (bits) yield;
  if (sc.light?.lamps && isXc(sc)) sideLamps(sc, ctx, s0, s1);
  drawFeatures(sc, ctx, s0, s1, 'back');
  sideGates(sc, ctx, s0, s1, 'back');
  if (bits) yield;
  if (bits) { yield* runnersOn(sc, ctx, s0, s1, dt); yield; } else for (const g = runnersOn(sc, ctx, s0, s1, dt); !g.next().done;);
  // the front shoulder: a soft bank of grass below the course edge, and the near tape
  if (!sc.course.track) {
    ctx.fillStyle = rgba(shade(sc.theme.rough, -0.35), 0.35);
    ctx.beginPath();
    for (let s = s0; s <= s1; s += 2) ctx.lineTo(sc.sx(s), sc.gy(s) + 0.15 * sc.ppm);
    for (let s = s1; s >= s0; s -= 2) ctx.lineTo(sc.sx(s), sc.gy(s) + 0.5 * sc.ppm);
    ctx.fill();
  }
  drawTape(sc, ctx, [s0, s1], (s) => (sc.onBridge(s, 2) ? null : -0.25), false);
  drawFeatures(sc, ctx, s0, s1, 'front');
  sideGates(sc, ctx, s0, s1, 'front');
  foreground(sc, ctx, s0, s1);
}

// ------------------------------------------------------------------ the sky and the horizon
/** @param {Scene} sc @param {Ctx} ctx */
function sky(sc, ctx) {
  const { W, H, theme } = sc, Hv = H - sc.insetBottom;
  if (sc.course.indoor) { arena(sc, ctx); return; }
  const [sxp, syp, col] = theme.sun, sunX = W * sxp, sunY = H * syp;
  // how far the sun has gone in (0 sun out, 1 overcast): rain arriving dims it over the
  // seconds the rain takes to build, rather than switching it off in one frame
  const lowSun = sc.light.hour === 'morning' || sc.light.hour === 'evening';
  const ov = (sc.sunE = easeTo(sc.sunE, cloudedOver(sc), sc.dtLast));
  if (sc.pixel) {
    // (the pixel style: its glow is in what the sky is filled with no harder than the sky itself, in no rings)
    const st = sc.race.weather?.state(), foot = sc.horizonY + Hv * 0.1;
    fillSky(sc, ctx, skyStops(theme, { dark: st?.dark ?? 0, fog: st?.fog ?? 0, cloud: ov }), foot, [foot, H - foot]);
    if (!lowSun && ov < 1) {
      const r = H * 0.42, g = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, r);
      g.addColorStop(0, rgba(col, 0.42 * (1 - ov))); g.addColorStop(0.3, rgba(col, 0.2 * (1 - ov))); g.addColorStop(0.65, rgba(col, 0.06 * (1 - ov))); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(Math.max(0, sunX - r), 0, r * 2, Math.min(foot, sunY + r));
    }
  } else {
    ctx.fillStyle = sc.skyGrad; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, H * (0.5 + 0.2 * ov));
    g.addColorStop(0, rgba(col, 0.9 - 0.45 * ov)); g.addColorStop(0.15, rgba(col, 0.35 - 0.15 * ov));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (lowSun) sunSky(sc, ctx, { x: sunX, hz: sc.horizonY + Hv * 0.06, f: Hv * 1.6, clear: 1 - ov });
  if (lowSun) drawSun(sc, ctx, { x: sunX, hz: sc.horizonY + Hv * 0.06, f: Hv * 1.6, ahead: false, clear: 1 - ov });
  else if (ov < 1) disc(ctx, sunX, sunY, H * 0.03, rgba('#fffdf4', 0.95 * (1 - ov)));
  const clouds = sc.side?.clouds ?? sc.cloudTile;
  tiles(sc, ctx, clouds, sc.camS * sc.ppm * 0.02 + sc.time * 4, [0]);
  if (sc.course.track) { stadium(sc, ctx); return; }
  // (the far country stands still: it rose a little on high ground, and it was seen to go up and down)
  const back = sc.side?.hills ?? sc.backTile, foot = sc.horizonY + Hv * 0.06;
  tiles(sc, ctx, back, sc.camS * sc.ppm * 0.05, [sc.horizonY - back.height / sc.dpr + Hv * 0.06]);
  landmarks(sc, ctx, foot - (sc.farTreeTile.height / sc.dpr) * 0.45, false);
  sc.farTreeBase = foot;
  sc.topDepth = Math.max(10, (sc.baseY - foot) / sc.dpm);
  const farT = sc.side?.far ?? sc.farTreeTile;
  tiles(sc, ctx, farT, sc.camS * sc.ppm * 0.3, [foot - farT.height / sc.dpr]);
  const real = farBuildings(sc, ctx, foot, false, () => landmarks(sc, ctx, foot, true)); // (the drawn ones behind what really stands there)
  if (isXc(sc)) drawSideMid(sc, ctx); // a nearer tree line, then tents and buses at the field's edge
  if (!real) landmarks(sc, ctx, foot, true);
  farBuildings(sc, ctx, foot, true);
}

/** a tile scrolled by `scroll` pixels, repeated across the view @param {Scene} sc @param {Ctx} ctx
 * @param {HTMLCanvasElement} img @param {number} scroll @param {[number, number?]} at  its top, and height
 */
function tiles(sc, ctx, img, scroll, [y, h = img.height / sc.dpr]) {
  const tw = img.width / sc.dpr;
  for (let x = -(scroll % tw) - tw; x < sc.W; x += tw) ctx.drawImage(img, x, y, tw, h);
}

/** The far side of the oval, across the infield: where it is, and the kinds of stand there
 * blended as it changes. @param {Scene} sc @param {number} minBase */
function farSide(sc, minBase) {
  const Hv = sc.H - sc.insetBottom, w = sc.track.widthAt(clamp(sc.camS, 0, sc.track.D));
  sc.farTreeBase = Math.max(Hv * minBase, sc.gy(sc.camS) - (w + 16) * sc.dpm);
  if (sc.press) sc.farTreeBase = sc.press.far;
  sc.topDepth = (sc.baseY - sc.farTreeBase) / sc.dpm;
  const opp = across(sc.lapAt(sc.camS), sc.course), st = standAt(sc.course, opp), kind = standKind(st);
  const ease = Math.min(1, (sc.dtLast || 0.016) * 2), kw = sc.kindW;
  for (const k of Object.keys(sc.standTiles)) {
    const on = k === kind ? 1 : 0;
    kw[k] = (kw[k] ?? on) + (on - (kw[k] ?? 0)) * ease;
  }
  return { opp, st, ease, Hv, tileH: sc.standTiles.none.height / sc.dpr };
}
/** the stands across, each kind at its weight, fuller near the finish: empty seats laid over
 * the crowd elsewhere @param {Scene} sc @param {Ctx} ctx @param {number} opp
 * @param {(k: string) => number | undefined} height  a kind's height, or undefined for the usual */
function stands(sc, ctx, opp, height) {
  const tileH = sc.standTiles.none.height / sc.dpr, y = sc.farTreeBase + 2;
  for (const [k, wgt] of Object.entries(sc.kindW)) {
    if (wgt < 0.01) continue;
    const tile = sc.standTiles[k], hk = height(k) ?? tileH * 0.8, scroll = sc.camS * sc.ppm * 0.3;
    ctx.globalAlpha = wgt;
    tiles(sc, ctx, tile, scroll, [y - hk, hk]);
    const thin = Math.min(0.95, thinAt(sc.course, opp) * 1.6);
    if (tile.thin && thin > 0.04) { ctx.globalAlpha = wgt * thin; tiles(sc, ctx, tile.thin, scroll, [y - hk, hk]); }
  }
  ctx.globalAlpha = 1;
}
/** @param {Record<string, number | undefined>} t @param {string} k */
const kindH = (t, k) => (Object.hasOwn(t, k) ? t[k] : undefined);
/** where a prop (mast, scoreboard) across the infield shows, or null off screen
 * @param {Scene} sc @param {number} opp @param {number} p */
function propX(sc, opp, p) {
  const LP = sc.geom?.lap ?? 400, dx = (((opp - p) % LP) + LP * 1.5) % LP - LP / 2, x = sc.W / 2 + dx * sc.ppm * 0.3;
  return x < -sc.W * 0.2 || x > sc.W * 1.2 ? null : x;
}

// the camera is in the stand on the outside, looking across the track and the infield to the
// far side of the oval: a stand there if the venue has one, open ground if not
/** @param {Scene} sc @param {Ctx} ctx */
function stadium(sc, ctx) {
  const { opp, st, ease, Hv, tileH } = farSide(sc, 0.3), base = sc.farTreeBase, haze = sc.theme.sky[1];
  const hT = st ? st[3] : 10;
  const was = sc.standH ?? hT, standH = (sc.standH = was + (hT - was) * ease);
  const bh = sc.backTile.height / sc.dpr, sh = Math.max(tileH * clamp(standH / 22, 0.55, 1) * 0.78, sc.press?.stand ?? 0);
  tiles(sc, ctx, sc.backTile, sc.camS * sc.ppm * 0.05, [base + 2 - bh]);
  // floodlight masts and the scoreboard stand behind the stands, across the infield
  for (const pr of sc.props) {
    const x = propX(sc, opp, pr.p);
    if (x == null || pr.k !== 'mast') continue;
    const up = Math.min(base - 12, Math.max(sh * 1.5, Hv * 0.2));
    drawMast(ctx, x, base, up, mix('#6b737c', haze, 0.3), mix('#f6f3df', haze, 0.15));
    if (sc.light?.lamps) sc.shining.masts.push({ x, y: base - up * 1.05, k: up * 0.12 });
  }
  stands(sc, ctx, opp, (k) => kindH({ grand: sh, open: sh, none: tileH * 0.7 }, k));
  // the scoreboard stands on the infield, in front of the far side
  for (const pr of sc.props) {
    const x = propX(sc, opp, pr.p);
    if (x == null || pr.k !== 'board') continue;
    const bw = Math.min(sc.W * 0.13, 150), bhgt = bw * 0.42, y1 = base - Math.min(sh * 0.45, bhgt * 0.8);
    drawBoard(ctx, x - bw / 2, y1 - bhgt, x + bw / 2, y1, base + 4, boardInfo(sc.race), { frame: mix('#3a4048', haze,
      0.2) });
    sc.shining.board = [x - bw / 2, y1 - bhgt, x + bw / 2, y1];
  }
}

// Indoors, seen from the side: across the infield the far stand climbs steeply to the roof,
// with its trusses and lights overhead and the scoreboard hung from them.
/** @param {Scene} sc @param {Ctx} ctx */
function arena(sc, ctx) {
  const { opp, Hv, tileH } = farSide(sc, 0.34), base = sc.farTreeBase, W = sc.W;
  const roofY = Math.max(Hv * 0.08, base - tileH * 1.25);
  drawArenaRoof(ctx, W, roofY + 4, sc.camS * sc.ppm * 0.12, sc.theme.roof, sc.theme.hall);
  // the hall's back wall where there is no stand, then the stands over it
  ctx.fillStyle = sc.theme.hall?.wall[0] ?? '#2a2d33'; ctx.fillRect(0, roofY, W, base - roofY + 2);
  if (sc.theme.hall) { // its panels, windows and banners
    const L = sc.theme.hall, hh = base - roofY, wide = Math.max(60, hh * 0.9), sh = sc.camS * sc.ppm * 0.3, i0 = Math.floor(sh / wide);
    for (let i = i0; i * wide - sh < W; i++) {
      const x = i * wide - sh;
      ctx.fillStyle = shade(L.wall[1], -0.12); ctx.fillRect(x, roofY, 2, hh);
      for (const [lo, hi, c] of L.windows ?? []) for (const h of [0, 1]) { ctx.fillStyle = shade(c, -0.12); ctx.fillRect(x + wide * (0.08 + h * 0.44), base - hh * hi, wide * 0.4, hh * (hi - lo)); ctx.fillStyle = c; ctx.fillRect(x + wide * (0.1 + h * 0.44), base - hh * hi + 2, wide * 0.36, hh * (hi - lo) - 4); }
      if (((i % 3) + 3) % 3 === 1 && L.banners.length) { const c = L.banners[((i % L.banners.length) + L.banners.length) % L.banners.length]; ctx.fillStyle = c; ctx.fillRect(x + wide * 0.86, base - hh * 0.95, wide * 0.24, hh * 0.3); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(x + wide * 0.9, base - hh * 0.86, wide * 0.16, hh * 0.05); }
    }
  }
  stands(sc, ctx, opp, (k) => kindH({ arena: base - roofY, none: tileH * 0.55 }, k));
  for (const pr of sc.props) {
    const x = propX(sc, opp, pr.p);
    if (x == null || pr.k !== 'board') continue;
    const bw = Math.min(W * 0.16, 170), bh = bw * 0.42, y0 = roofY + (base - roofY) * 0.12;
    ctx.strokeStyle = '#555a63'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(x - bw * 0.3, roofY * 0.6); ctx.lineTo(x - bw * 0.3, y0);
    ctx.moveTo(x + bw * 0.3, roofY * 0.6); ctx.lineTo(x + bw * 0.3, y0); ctx.stroke();
    drawBoard(ctx, x - bw / 2, y0, x + bw / 2, y0 + bh, y0 + bh, boardInfo(sc.race), { frame: '#30343a' });
  }
}

// landmarks slide past slowly, near the stretch of course closest to them: far ones behind the
// distant tree line, near ones (beside the course, or across open ground: `open` in the course
// data) in front of it
/** @param {Scene} sc @param {Ctx} ctx @param {number} baseY @param {boolean} near */
function landmarks(sc, ctx, baseY, near) {
  const plan = sc.race.plan;
  sc.lms ??= placeLandmarks(sc.course, plan);
  const { W } = sc, Hv = sc.H - sc.insetBottom, tr = sc.track, haze = sc.theme.sky[1],
    fog = sc.course.weather === 'fog';
  for (const lm of [...sc.lms].sort((a, b) => b.dist - a.dist)) {
    if (near !== (lm.dist < 400 || !!lm.open)) continue;
    if (lm.kind === 'greatballoon' && inPlace(sc, 'great park balloon')) continue; // (it stands where it really is, and nowhere else)
    // this landmark's nearest race position, on the lap the camera is on
    let s = lm.p - tr.offset; s += Math.round((sc.camS - s) / tr.lap) * tr.lap;
    // low buildings get a minimum height so they show over the tree line
    const k = Math.max(Hv * 0.0022 * clamp(500 / Math.max(1, lm.dist), 0.3, 1.2) * Math.sqrt(lm.zoom ?? 1),
      (Hv * 0.085) / lm.def.h);
    const x = W * 0.5 + (s - sc.camS) * sc.ppm * 0.06, half = (lm.def.w / 2) * k;
    if (x + half < 0 || x - half > W) continue;
    const t = fog ? 0.65 : clamp(0.15 + lm.dist / 14000, 0.15, 0.5);
    lm.def.draw(ctx, x, baseY, k, (/** @type {string} */ c) => mix(c, haze, t), lm);
  }
}

// ------------------------------------------------------------------ the field
/** @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
function ground(sc, ctx, s0, s1) {
  if (sc.course.track) { sideTrackGround(sc, ctx, s0, s1); return; } // the infield and the apron
  const { W, H, theme } = sc, step = 6 / sc.ppm * 4, top = sc.topDepth, base = sc.farTreeBase;
  /** @param {number} s */
  const topY = (s) => groundTop(sc, s);
  ctx.fillStyle = landRamp(sc, ctx, 'land', [[base, theme.rough, 1], [H, shade(theme.rough, -0.25), 1]]);
  ctx.beginPath(); ctx.moveTo(0, H);
  const a0 = s0 - sc.wide, a1 = s1 + step + sc.wide, topAt = (/** @type {number} */ s) => (isXc(sc) ? topX(sc, s) : sc.sx(s));
  for (let s = a0; s <= a1; s += step) ctx.lineTo(topAt(s), topY(s));
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  if (isXc(sc)) sideMapGround(sc, ctx, s0, s1); // a venue with a map: its lawns, parking lots, raised field
  if (isXc(sc)) sideField(sc, ctx, s0, s1); // patches, mown stripes, fallen leaves
  if (isXc(sc)) besideGround(sc, ctx, s0, s1); // the paths, lots and courts by the course
  if (sc.side && sc.pixel) pxFieldSide(sc, ctx, s0, s1); // tufts, clover, bare spots (pixelGround.js)
  if (isXc(sc)) xcTrackGround(sc, ctx, s0, s1);
  const snow = isXc(sc) ? sc.race.weather?.state().snow ?? 0 : 0;
  // snow lying on all of it, but what a barn's roof keeps it off
  if (snow > 0.03) sideSnow(ctx, snow, s0, s1 + step, { x: (s) => sc.sx(s), y0: () => H, y1: topY, foot: (s) => sc.gy(s), w: 0, dpm: sc.dpm });
  // distance haze that follows the land
  // (one smooth fade: in two flat layers it was two hard-edged bands across the far field)
  const hz = top * sc.dpm * 0.35, air = theme.sky[1];
  ctx.fillStyle = landRamp(sc, ctx, 'haze', [[base - 2, air, 0.5], [base - 2 + (hz + 2) * 0.45, air, 0.24], [base + hz, air, 0]]);
  ctx.beginPath();
  for (let s = a0; s <= a1; s += step) ctx.lineTo(topAt(s), topY(s));
  for (let s = a1; s >= a0; s -= step) ctx.lineTo(topAt(s), topY(s) + hz);
  ctx.fill();
  if (!sc.pixel) grass(sc, ctx, s0, s1); // (the pixel style has its own tufts)
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** A smooth change of color down the field. In the pixel style its in-between shades are dots of the two either side (the browser
 * dots its own gradients, but on a grid that stands still on the screen: over land going by it crawled, all over every far field),
 * on a grid that is part of the land. @param {Scene} sc @param {Ctx} ctx @param {string} name @param {[number, string, number][]} stops
 * down the picture: where, color and how solid @returns {CanvasGradient | CanvasPattern} */
function landRamp(sc, ctx, name, stops) {
  const y0 = stops[0][0], y1 = stops[stops.length - 1][0];
  if (!sc.pixel) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (const [y, col, a] of stops) g.addColorStop((y - y0) / (y1 - y0), rgba(col, a));
    return g;
  }
  const dpr = sc.dpr, h = Math.ceil(sc.H * dpr) + 2, py = ((sc.landY % 4) + 4) % 4, key = stops.join() + h;
  const R = sc.landRamps, S = R[name]?.key === key ? R[name] : (R[name] = { key, at: [] });
  const pat = (S.at[py] ??= rampTile(ctx, stops, [h, dpr, py]));
  const x = Math.round(sc.camS * sc.ppm * dpr) % 4;
  pat.setTransform(new DOMMatrix([1 / dpr, 0, 0, 1 / dpr, -x / dpr, 0]));
  return pat;
}
/** @param {Ctx} ctx @param {[number, string, number][]} stops @param {[number, number, number]} at its height, the pixels to one of the page's, and which
 * row of the dots it begins with @returns {CanvasPattern} */
function rampTile(ctx, stops, [h, dpr, py]) {
  const c = document.createElement('canvas'), x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  c.width = 4; c.height = h;
  const im = x.createImageData(4, h), rows = stops.map(([y, col, a]) => {
    const [r, g, b] = hexToRgb(col); // (never read back off a canvas: the page waits for the graphics card to be through)
    return [y * dpr, r, g, b, a * 255];
  });
  for (let r = 0; r < h; r++) {
    let i = 0;
    while (i < rows.length - 2 && r + 0.5 > rows[i + 1][0]) i++;
    const [p, q] = [rows[i], rows[i + 1]], k = clamp((r + 0.5 - p[0]) / (q[0] - p[0]), 0, 1);
    for (let j = 0; j < 4; j++) {
      const b = (BAYER[((r - py + 4) & 3) * 4 + j] + 0.5) / 16;
      for (let n = 0; n < 4; n++) im.data[(r * 4 + j) * 4 + n] = Math.floor(p[n + 1] + (q[n + 1] - p[n + 1]) * k + b);
    }
  }
  x.putImageData(im, 0, 0);
  return /** @type {CanvasPattern} */ (ctx.createPattern(c, 'repeat-x'));
}

/** Where a cross country course is on a track: the infield's mown turf beyond it and the far side of the oval across it (as in a
 * track race: trackScenery.js's sideFar), the gray apron before it.
 * @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
function xcTrackGround(sc, ctx, s0, s1) {
  const far = new Path2D(), marks = new Path2D(); // (its surface and lines across the infield, each one fill)
  let any = false;
  const tr = sc.track, D = tr.D, top = sc.topDepth;
  for (let m = Math.floor(s0) - 1; m < s1 + 1; m++) {
    if (tr.terr[tr.idx(clamp(m, 0, D))] !== 'track') continue;
    const w0 = tr.widthAt(clamp(m, 0, D)), w1 = tr.widthAt(clamp(m + 1, 0, D)), x0 = sc.sx(m) - 0.5, x1 = sc.sx(m + 1) + 0.5;
    const stripe = Math.floor(m / 6) % 2 ? '#4f8436' : '#4a7c34';
    poly(ctx, stripe, x0, sc.ly(m, w0 + 0.2), x1, sc.ly(m + 1, w1 + 0.2), x1, sc.ly(m + 1, top), x0, sc.ly(m, top));
    // the far side: a share of what turf the picture has room for (this camera sees only a few meters past the course)
    const k0 = sc.ly(m, w0), k1 = sc.ly(m + 1, w1), h0 = k0 - sc.gy(m) + top * sc.dpm, h1 = k1 - sc.gy(m + 1) + top * sc.dpm;
    const band = (/** @type {Path2D} */ P, /** @type {number} */ f0, /** @type {number} */ f1, px = 0) => {
      P.moveTo(x0, k0 - h0 * f0); P.lineTo(x1, k1 - h1 * f0); P.lineTo(x1, k1 - h1 * f1 - px); P.lineTo(x0, k0 - h0 * f1 - px); P.closePath();
    };
    band(far, 0.62, 0.92);
    for (const f of [0.62, 0.77, 0.92]) band(marks, f, f, f < 0.7 ? 1.5 : 1);
    any = true;
    poly(ctx, '#9a9b96', x0, sc.ly(m, -12), x1, sc.ly(m + 1, -12), x1, sc.ly(m + 1, -0.2), x0, sc.ly(m, -0.2));
  }
  if (!any) return;
  ctx.fillStyle = trackColor({ sc }) ?? '#b05a40'; ctx.fill(far);
  ctx.fillStyle = '#ddd6cc'; ctx.fill(marks);
}

/** rough-grass strokes beyond the tapes @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
function grass(sc, ctx, s0, s1) {
  const { H, theme } = sc, base = sc.farTreeBase;
  ctx.strokeStyle = rgba(shade(theme.rough, -0.25), 0.45); ctx.lineWidth = 1;
  ctx.beginPath();
  for (let m = Math.floor(s0); m < Math.ceil(s1); m++) {
    for (let j = 0; j < 3; j++) {
      const d = H1(m * 3 + j, 31) * 40 - 6, w = sc.track.widthAt(clamp(m, 0, sc.track.D));
      if (d > -0.5 && d < w + 0.5) continue;
      const x = sc.sx(m + H1(m, 32 + j)), y = sc.ly(m, d);
      if (y < base || y > H) continue;
      const hh = (3 + H1(m, 40 + j) * 4) * sc.depthScale(d) * sc.ppm / 24;
      ctx.moveTo(x, y); ctx.lineTo(x + 1.5, y - hh); ctx.moveTo(x + 2, y); ctx.lineTo(x + 1, y - hh * 0.8);
    }
  }
  ctx.stroke();
}

/** trees, the crowd and the furniture behind the course, then the far tape
 * @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
function backObjects(sc, ctx, s0, s1) {
  const tr = sc.track, D = tr.D;
  /** @type {BackItem[]} */
  const items = [];
  if (isXc(sc)) { items.push(...sideTreeList(sc, s0, s1)); sideCrowd(sc, s0, s1, items); sideFurniture(sc, s0, s1,
    items); items.push(...fieldBuildings(sc)); besideFences(sc, s0, s1, items); sideCoach(sc, s0, s1, items); treesAhead(sc, s1); }
  items.sort((a, b) => b.d - a.d);
  const roof = isXc(sc) ? roofSolid(sc, s0, s1) : null;
  const hung = sc.pixel ? items.filter((it) => 'type' in it && it.type === 'banner') : []; // (in front of the tape they hang from: it ran across their letters)
  // (the shade at the foot of the woods' trees, all of it one shape: each by itself took a third of the time the woods do)
  ctx.fillStyle = 'rgba(20,25,15,0.12)'; ctx.beginPath();
  for (const it of items) {
    if (!('spr' in it) || 'low' in it || !it.woods) continue;
    const hpx = treeTall(sc, it), wpx = hpx * it.spr.width / it.spr.height, x = sc.px(it.s, it.d);
    if (x + wpx < 0 || x - wpx > sc.W) continue;
    landOval(sc, ctx, [it.s - sc.sunDir * hpx * 0.02 / sc.ppm, it.d], [wpx * 0.3 / sc.ppm, Math.max(2, wpx * 0.04) / sc.dpm], [-20, Infinity], 10);
  }
  ctx.fill();
  for (const it of items) {
    if (hung.includes(it)) continue;
    const x = sc.px(it.s, it.d), y = sc.ly(it.s, it.d), dsc = sc.depthScale(sc.vd(it.s, it.d));
    if ('draw' in it) { if (x > -sc.W * 0.3 && x < sc.W * 1.3) it.draw(sc, ctx, x, y, dsc, it); continue; }
    const spr = it.spr, hpx = treeTall(sc, it), wpx = hpx * spr.width / spr.height;
    if (x + wpx < 0 || x - wpx > sc.W) continue;
    if (!('low' in it) && !it.woods) {
      ctx.fillStyle = 'rgba(20,25,15,0.12)';
      ctx.beginPath();
      landOval(sc, ctx, [it.s - sc.sunDir * hpx * 0.02 / sc.ppm, it.d], [wpx * 0.3 / sc.ppm, Math.max(2, wpx * 0.04) / sc.dpm], [-20, Infinity]);
      ctx.fill();
    }
    if (sc.pixel) {
      const r = wpx / 2 / sc.ppm + 0.5, under = roof && y - hpx < roof.y && roof.runs.some(([a, b]) => it.s - r > a && it.s + r < b);
      sc.drawPxTree(ctx, spr, x, y, hpx, null, under ? roof.y : -Infinity);
    }
    else ctx.drawImage(spr, x - wpx / 2, y - hpx, wpx, hpx);
  }
  drawTape(sc, ctx, [s0, s1], (s) => (sc.onBridge(s, 2) ? null : tr.widthAt(clamp(s, 0, D))), true);
  for (const it of hung) if ('draw' in it) it.draw(sc, ctx, 0, 0, 1, it);
  for (const f of tr.features) {
    const len = f.len ?? 0;
    if (f.type === 'bridge' && f.at + len / 2 > s0 && f.at - len / 2 < s1) {
      drawRailing(sc, ctx, f, (s) => tr.widthAt(clamp(s, 0, D)) + 0.15, [0, 1.1]);
    }
  }
}

/** a bridge railing: steel posts every 2.5 m, a top rail and a mid rail, standing on the deck
 * edge at depth d(s) (or on the parapet, lifted by `lift` meters) @param {Scene} sc @param {Ctx} ctx
 * @param {import('./sceneTypes.js').SceneFeature} f @param {(s: number) => number} depthFn
 * @param {[number, number]} lh  the lift and the railing's height */
export function drawRailing(sc, ctx, f, depthFn, [lift, ht]) {
  const ppm = sc.ppm, len = f.len ?? 0, a = f.at - len / 2, b = f.at + len / 2;
  /** @param {number} s @param {number} h @returns {[number, number, number]} */
  const at = (s, h) => {
    const d = depthFn(s), k = sc.depthScale(d) * ppm;
    return [sc.sx(s), sc.ly(s, d) - (lift + h) * k, k];
  };
  ctx.strokeStyle = '#34403b';
  for (let s = a; s <= b + 0.01; s += 2.5) {
    const [x, y0, k] = at(s, 0), [, y1] = at(s, ht);
    ctx.lineWidth = Math.max(1, 0.07 * k); polyline(ctx, x, y0, x, y1);
  }
  const rails = lift ? [[ht, 0.08], [ht * 0.5, 0.045]] : [[ht, 0.08], [ht * 0.55, 0.045], [0.12, 0.04]];
  for (const [h, w] of rails) {
    ctx.lineWidth = Math.max(1, w * sc.depthScale(depthFn(f.at)) * ppm);
    ctx.beginPath();
    for (let s = a; s <= b + 0.01; s += 1) { const [x, y] = at(Math.min(s, b), h); if (s === a) ctx.moveTo(x, y);
      else ctx.lineTo(x, y); }
    ctx.stroke();
  }
}

/** the course tape on its posts, with a flag on some @param {Scene} sc @param {Ctx} ctx
 * @param {[number, number]} range @param {DepthFn} depthFn0 @param {boolean} back */
function drawTape(sc, ctx, [s0, s1], depthFn0, back) {
  if (sc.course.track) return; // a track has curbs and lane lines, not tape
  // at Mt. SAC its own fences and walls stand where they are, and the tape only where there are none
  const mtsac = sc.course.id === 'mtsac', side = back ? -1 : 1;
  /** @type {DepthFn} */
  const depthFn = mtsac ? (s) => (mtsacEdge(sc.track, s, side) ? null : depthFn0(s)) : depthFn0;
  if (mtsac) sideFences(sc, ctx, [s0, s1], depthFn0, side);
  const ppm = sc.ppm, post = 7, first = Math.floor(s0 / post) * post;
  const lies = sc.race.weather?.state().snow ?? 0, pole = ropeHex('#efece2', lies);
  const col = lies > 0.08 ? pole : back ? 'rgba(245,242,232,0.8)' : 'rgba(250,248,240,0.95)', lw = Math.max(1, ppm * 0.035);
  // in the pixel style in whole pixels: a hairline is thinner than one there, and the palette pass
  // broke it into dashes that crawled as the view scrolled
  const runs = /** @type {number[][]} */ ([[]]), /** where it stops, on a post of its own @type {number[]} */ ends = [];
  let was = NaN, off = false; // (the last place it was at; and whether it has stopped since)
  for (let s = first; s <= s1 + post; s += post / 4) {
    const d = depthFn(s);
    if (d == null) { if (runs[runs.length - 1].length) { runs.push([]); ends.push(was); } off = true; continue; }
    if (off) ends.push(s);
    was = s; off = false;
    const u = (((s - first) / post) % 1 + 1) % 1, y = sc.ly(s,
      d) - (0.86 - 0.09 * Math.sin(Math.PI * u)) * ppm * sc.depthScale(sc.vd(s, d)); // (as wide a start is squeezed: at its own depth the tape hung low, across its banners)
    runs[runs.length - 1].push(sc.sx(s), y);
  }
  for (const r of runs) {
    if (r.length < 4) continue;
    if (sc.pixel) { pxLine(ctx, r, ropeHex(back ? '#f5f2e8' : '#faf8f0', lies), lw, sc.steady); continue; }
    ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
    ctx.stroke();
  }
  const posts = ends.filter((s) => s % post);
  for (let s = first; s <= s1 + post; s += post) posts.push(s);
  for (const s of posts) {
    const d = depthFn(s);
    if (d == null) continue;
    const k = sc.depthScale(sc.vd(s, d)) * ppm, x = sc.sx(s), y = sc.ly(s, d), fi = Math.round(s / post);
    ctx.fillStyle = pole;
    if (sc.pixel) pxLine(ctx, [x, y - 0.95 * k, x, y], pole, 0.06 * k, sc.steady); // whole pixels, as the tape
    else ctx.fillRect(x - 0.03 * k, y - 0.95 * k, 0.06 * k, 0.95 * k);
    if (s % post || H1(fi, back ? 51 : 52) >= 0.45) continue;
    const wave = Math.sin(sc.time * 5 + fi) * 0.04 * k;
    poly(ctx, H1(fi, 53) < 0.5 ? '#e2231a' : '#f5c400', x, y - 0.95 * k, x + 0.32 * k, y - 0.86 * k + wave, x,
      y - 0.74 * k);
  }
}

/** Mt. SAC's fences in the side view: split-rail wood, chain-link on its posts, the Gauntlet's white wall with
 * the iron fence on it; nothing on the track. @param {Scene} sc @param {Ctx} ctx @param {[number, number]} range
 * @param {DepthFn} depthFn @param {number} side */
function sideFences(sc, ctx, [s0, s1], depthFn, side) {
  const ppm = sc.ppm;
  /** a run of one kind as screen points at height h (meters) @param {string} kind @param {number} h */
  const runsOf = (kind, h) => {
    const runs = /** @type {number[][]} */ ([[]]);
    for (let s = Math.floor(s0) - 1; s <= s1 + 1; s += 0.5) {
      const d = depthFn(s);
      if (d == null || mtsacEdge(sc.track, s, side) !== kind) { if (runs[runs.length - 1].length) runs.push([]); continue; }
      runs[runs.length - 1].push(sc.sx(s), sc.ly(s, d) - h * ppm * sc.depthScale(d));
    }
    return runs.filter((r) => r.length >= 4);
  };
  /** @param {number[][]} runs @param {string} col @param {number} w */
  const stroke = (runs, col, w) => {
    for (const r of runs) {
      if (sc.pixel) { pxLine(ctx, r, col, w, sc.steady); continue; }
      ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(r[0], r[1]);
      for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
      ctx.stroke();
    }
  };
  /** posts every `every` m of one kind, h tall @param {string} kind @param {number} every @param {number} h
   * @param {string} col @param {number} w @param {number} [h0] */
  const posts = (kind, every, h, col, w, h0 = 0) => {
    for (let s = Math.ceil(s0 / every) * every; s <= s1 + every; s += every) {
      const d = depthFn(s);
      if (d == null || mtsacEdge(sc.track, s, side) !== kind) continue;
      const k = sc.depthScale(d) * ppm, x = sc.sx(s), y = sc.ly(s, d);
      ctx.fillStyle = col; ctx.fillRect(Math.round(x - (w * k) / 2), Math.round(y - h * k), Math.max(1, Math.round(w * k)),
          Math.round((h - h0) * k));
    }
  };
  const k0 = ppm * sc.depthScale(side < 0 ? 3 : -0.3);
  // wood: two rails and round posts
  for (const h of [0.5, 0.98]) stroke(runsOf('wood', h), '#a77a4a', Math.max(1, 0.1 * k0));
  posts('wood', 2.4, 1.18, '#8a6238', 0.15);
  // chain-link: the mesh as a pale wash, a top rail and posts
  ctx.globalAlpha = 0.35;
  for (const r of runsOf('chain', 0)) {
    const top = runsOf('chain', 2).find((t) => Math.abs(t[0] - r[0]) < 2) ?? null;
    if (!top) continue;
    ctx.fillStyle = '#a3abb0'; ctx.beginPath(); ctx.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
    for (let i = top.length - 2; i >= 0; i -= 2) ctx.lineTo(top[i], top[i + 1]);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  stroke(runsOf('chain', 2), '#b9c0c4', Math.max(1, 0.06 * k0));
  posts('chain', 3, 2.1, '#b9c0c4', 0.07);
  // the Gauntlet: a white wall, the iron fence on it
  for (const r of runsOf('wall', 0)) {
    const top = runsOf('wall', 1.15).find((t) => Math.abs(t[0] - r[0]) < 2) ?? null;
    if (!top) continue;
    ctx.fillStyle = '#dcd8ce'; ctx.beginPath(); ctx.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
    for (let i = top.length - 2; i >= 0; i -= 2) ctx.lineTo(top[i], top[i + 1]);
    ctx.fill();
  }
  for (const h of [1.85, 2.55]) stroke(runsOf('wall', h), '#22262b', Math.max(1, 0.05 * k0));
  posts('wall', 0.5, 2.6, '#22262b', 0.03, 1.15);
}

// ------------------------------------------------------------------ the course
/** the color of the ground at slice i, shaded by its grade unless `graded` is false @param {Scene} sc
 * @param {number} i @param {boolean} [graded] */
function surfaceColor(sc, i, graded = true) {
  const tr = sc.track, th = sc.theme, t = drawnAs(tr, i);
  /** @type {Record<string, string | undefined>} */
  const col = {
    grass: th.grass, dirt: th.dirt, woods: mix(th.dirt, '#3d3326', 0.25), mud: mix(th.dirt, '#4a3526', 0.45),
    paved: sc.course.id === 'cinque' ? '#9b9184' : '#7f7d78', gravel: '#a39a8a', sand: '#d8c39a',
    track: wetColor(sc.course.surface ?? trackColor({ sc }) ?? '#b5523b', trackWet(sc), wetSky(sc), 0.4),
  };
  let c = col[t] ?? th.grass;
  const mud = tr.goingAt(i)?.firm ?? tr.mudAt(i); // mud lines: the ground beside the churned line
  if (t === 'grass' && mud > 0.15) c = mix(c, '#5a4330', mud * 0.5);
  return graded ? shade(c, clamp(tr.grade[i] * 1.6 * -sc.sunDir, -0.16, 0.16)) : c;
}
/**
 * The course's surface in the pixel style: each stretch of one color laid whole (a slice a meter showed seams between them), and where the
 * kind of ground changes, worn unevenly across (it was a ruled line with stripes beside it).
 * @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b
 */
function surfaceRuns(sc, ctx, a, b) {
  const tr = sc.track, D = tr.D, barns = tr.features.filter((f) => f.type === 'barn'), W = (/** @type {number} */ s) => tr.widthAt(clamp(s, 0, D));
  const idx = (/** @type {number} */ s) => tr.idx(clamp(beyondBarn(barns, s), 0, D));
  const kind = (/** @type {number} */ s) => drawnAs(tr, idx(s));
  for (let s = a; s < b;) {
    const c = surfaceColor(sc, idx(s), false), worn = s > 0 && kind(s - 1) !== kind(s);
    let e = s + 1;
    while (e < b && surfaceColor(sc, idx(e), false) === c && kind(e) === kind(s)) e++;
    ctx.fillStyle = c; ctx.beginPath();
    // (on under the next stretch, whose own edge is laid over it)
    const to = Math.min(e + 1, b + 1);
    if (worn) for (let l = 0, w = W(s); l < w + 0.3; l += 0.3) { const q = Math.min(l, w); ctx.lineTo(sc.sx(s + (H1(Math.floor(l / 0.3) + s * 53, 231) - 0.5) * 0.5 + (H1(Math.floor(l / 1.2) + s * 31, 232) - 0.5) * 0.9), sc.ly(s, q)); }
    else { ctx.lineTo(sc.sx(s) - 0.5, sc.ly(s, 0)); ctx.lineTo(sc.sx(s) - 0.5, sc.ly(s, W(s))); }
    for (let m = s + 1; m <= to; m++) ctx.lineTo(sc.sx(m), sc.ly(m, W(m)));
    for (let m = to; m > s; m--) ctx.lineTo(sc.sx(m), sc.ly(m, 0));
    ctx.closePath(); ctx.fill();
    s = e;
  }
}
/** by a barn's doors the grass beyond: the ground worn there is the barn's own (sideBarn.js) @param {{ at: number, len?: number }[]} barns @param {number} s */
function beyondBarn(barns, s) {
  const f = barns.find((q) => s > q.at - 9 && s < q.at + (q.len ?? 0) + 9), n = (f?.len ?? 0) / 2;
  return f ? f.at + n + (s < f.at + n ? -n - 9 : n + 9) : s;
}
/** the course's surface, a slice a meter, feathered between surfaces
 * @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b */
function surface(sc, ctx, a, b) {
  if (sc.pixel && !sc.course.track) { surfaceRuns(sc, ctx, a, b); return; }
  const tr = sc.track, D = tr.D, bank = !!sc.geom?.bank, barns = tr.features.filter((f) => f.type === 'barn');
  const at = (/** @type {number} */ s) => tr.idx(clamp(beyondBarn(barns, s), 0, D));
  for (let s = a; s < b; s++) {
    const i = at(s), w = tr.widthAt(clamp(s, 0, D)), w2 = tr.widthAt(clamp(s + 1, 0, D));
    // (in the pixel style no five-meter mowing bands and no shading by grade: each meter's slightly
    // different color was snapped to the palette as a hard-edged block on the course)
    let c = surfaceColor(sc, i, !sc.pixel);
    if (!sc.pixel && tr.terr[i] === 'grass' && Math.floor(s / 5) % 2) c = shade(c, 0.045);
    // feather a change of surface over a few meters rather than a ruled edge
    for (let k = 1; k <= 3; k++) {
      const j = [at(s - k), at(s + k)].find((q) => tr.terr[q] !== tr.terr[i]);
      if (j !== undefined) { c = mix(c, surfaceColor(sc, j, !sc.pixel), 0.5 * (1 - (k - 0.5) / 3.5)); break; }
    }
    const x0 = sc.sx(s) - 0.5, x1 = sc.sx(s + 1) + 0.5;
    // a banked bend's near edge is raised
    poly(ctx, c, x0, bank ? sc.ly(s, 0) : sc.gy(s), x0, sc.ly(s, w), x1, sc.ly(s + 1, w2), x1, bank ? sc.ly(s + 1,
      0) : sc.gy(s + 1));
  }
}

/** @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
function drawCourse(sc, ctx, s0, s1) {
  const a = Math.floor(s0), b = Math.ceil(s1);
  surface(sc, ctx, a, b);
  if (isXc(sc)) sideCourse(sc, ctx, a, b); // the running line: trampled, worn, muddy
  if (sc.side && sc.pixel) pxCourseSide(sc, ctx, a, b);
  // the track: its grain and wear, lane lines and the curb, the painted marks, the infield
  // with its field-event areas, and the far side of the oval (trackScenery.js)
  if (sc.course.track) sideTrack(sc, ctx, a, b, s0, s1);
  else xcTrackLanes(sc, ctx, a, b); // a cross country finish on a track (Mt. SAC): its lane lines and curb
  for (let m = a; m < b; m++) courseDetail(sc, ctx, m);
  woodsShade(sc, ctx, s0, s1);
  lines(sc, ctx, s0, s1);
}

/** The lane lines of a track a cross country course finishes on, and the white curb inside lane one (the far edge).
 * @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b */
function xcTrackLanes(sc, ctx, a, b) {
  const tr = sc.track, D = tr.D, LANES = sc.course.oval400?.lanes ?? 8, on = (/** @type {number} */ m) => tr.terr[tr.idx(clamp(m, 0, D))] === 'track';
  const thin = 1.6 / sc.dpm; // (a whole pixel of the art at least: thinner, they were rows of dots)
  for (let m = a; m < b; m++) {
    if (!on(m)) continue;
    let e = m; while (e < b && on(e)) e++;
    for (let k = 0; k <= LANES; k++) {
      const t = Math.max(thin, k === LANES ? 0.12 : 0.05), l = (/** @type {number} */ q) => (tr.widthAt(clamp(q, 0, D)) * k) / LANES;
      ctx.fillStyle = k && k < LANES ? '#e3cfc0' : '#f1ede3'; ctx.beginPath();
      for (let q = m; q <= e; q++) ctx.lineTo(sc.sx(q), sc.ly(q, l(q) + t));
      for (let q = e; q >= m; q--) ctx.lineTo(sc.sx(q), sc.ly(q, l(q) - t));
      ctx.closePath(); ctx.fill();
    }
    m = e;
  }
}

/** a meter's detail: mud ruts and puddles, leaf litter, paving @param {Scene} sc @param {Ctx} ctx @param {number} m */
function courseDetail(sc, ctx, m) {
  const tr = sc.track, ppm = sc.ppm, th = sc.theme, i = tr.idx(clamp(m, 0, tr.D)), w = tr.widthAt(clamp(m, 0, tr.D));
  const mud = tr.goingAt(i)?.firm ?? tr.mudAt(i), t = tr.terr[i]; // the churned line itself is sideCourse's
  if (mud > 0.4) ruts(sc, ctx, m, w, mud);
  if ((t === 'woods' || th.leaves) && H1(m, 64) < (t === 'woods' ? 0.9 : 0.25)) {
    for (let j = 0; j < 4; j++) {
      const l = H1(m * 4 + j, 65) * w;
      ctx.fillStyle = th.leaves ? AUTUMN[Math.floor(H1(m * 4 + j, 66) * AUTUMN.length)] : '#5c4a36';
      ctx.fillRect(sc.sx(m + H1(m * 4 + j, 67)), sc.ly(m, l), ppm * 0.12, ppm * 0.06);
    }
  }
  if (t !== 'paved' || sc.course.id !== 'cinque') return;
  ctx.strokeStyle = 'rgba(60,50,40,0.25)'; ctx.lineWidth = 1;
  for (let l = 0.4; l < w; l += 0.5) {
    const x = sc.sx(m + (l * 3) % 1), y = sc.ly(m, l);
    polyline(ctx, x, y, x + ppm * 0.3, y);
  }
}

/** ruts: broken, wandering tracks spread over the width, not ruled parallel lines; and a puddle
 * @param {Scene} sc @param {Ctx} ctx @param {number} m @param {number} w @param {number} mud */
function ruts(sc, ctx, m, w, mud) {
  const ppm = sc.ppm, nR = Math.max(2, Math.round(w / 1.8));
  for (let r = 0; r < nR; r++) {
    if (H1(Math.floor(m / 3) * 7 + r, 58) < 0.35) continue;
    /** @param {number} k */
    const lr = (k) => ((r + 0.5) / nR) * w + Math.sin(k * 0.09 + r * 2.1) * 0.45 + Math.sin(k * 0.031 + r) * 0.3;
    const l0 = lr(m), l1 = lr(m + 1);
    if (l0 > w - 0.3 || l0 < 0.3) continue;
    ctx.strokeStyle = rgba('#2e2016', (0.12 + 0.18 * H1(Math.floor(m / 4) + r * 31, 59)) * mud);
    ctx.lineWidth = Math.max(1, ppm * (0.07 + 0.08 * H1(Math.floor(m / 5) + r, 60)));
    polyline(ctx, sc.sx(m), sc.ly(m, l0), sc.sx(m + 1), sc.ly(m + 1, l1));
  }
  if (H1(m, 61) >= 0.07 * mud + (sc.wet ? 0.05 : 0)) return;
  const l = H1(m, 62) * (w - 1) + 0.5, rw = (0.6 + H1(m, 63) * 1.2) * ppm;
  drawPuddle(sc, ctx, sc.sx(m), sc.ly(m, l), rw, Math.max(2, rw * 0.13) * 1.2, m + 7,
    sc.race.weather?.state().rain ?? (sc.wet ? 0.3 : 0));
}

/** the woods' shade over the course, with dappled light @param {Scene} sc @param {Ctx} ctx
 * @param {number} s0 @param {number} s1 */
function woodsShade(sc, ctx, s0, s1) {
  const tr = sc.track;
  for (const sec of tr.sections) {
    if (sec.terrain !== 'woods' || sec.end < s0 || sec.start > s1) continue;
    const lo = Math.max(s0, sec.start), hi = Math.min(s1, sec.end);
    ctx.fillStyle = 'rgba(10,25,10,0.22)';
    ctx.beginPath(); ctx.moveTo(sc.sx(lo), sc.gy(lo));
    for (let s = lo; s <= hi; s += 2) ctx.lineTo(sc.sx(s), sc.ly(s, tr.widthAt(s)));
    for (let s = hi; s >= lo; s -= 2) ctx.lineTo(sc.sx(s), sc.gy(s));
    ctx.fill();
    for (let m = Math.floor(lo); m < hi; m++) {
      if (H1(m, 71) > 0.3) continue;
      const l = H1(m, 72) * tr.widthAt(m), x = sc.sx(m), y = sc.ly(m, l), r = (0.3 + H1(m, 73) * 0.6) * sc.ppm;
      ctx.fillStyle = 'rgba(255,240,190,0.16)'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.3, 0, 0, TAU); ctx.fill();
    }
  }
}

/** the start line and boxes, the timing mat and the finish line, and on a track the line each
 * lap @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
function lines(sc, ctx, s0, s1) {
  const tr = sc.track, ppm = sc.ppm, D = tr.D, track = !!sc.course.track;
  /** @param {number} s */
  const across = (s) => polyline(ctx, sc.sx(s), sc.gy(s), sc.sx(s), sc.ly(s, tr.widthAt(s)));
  const finishLine = () => { ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, ppm * 0.1); };
  if (s0 < 8) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(2, ppm * 0.1);
    across(0);
    ctx.lineWidth = Math.max(1, ppm * 0.05); ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    for (let l = 4; !track && l < tr.widthAt(0); l += 4) polyline(ctx, sc.sx(0), sc.ly(0, l), sc.sx(-8), sc.ly(-8, l));
  }
  if (s1 > D - 30) {
    // timing mat just before the line, then the painted line itself. Seen from the side a line
    // across the course stands upright on screen, so both stay thin.
    const w = tr.widthAt(D);
    if (!track) {
      poly(ctx, 'rgba(30,30,30,0.35)', sc.sx(D - 0.2), sc.gy(D), sc.sx(D - 0.2), sc.ly(D, w), sc.sx(D - 0.7), sc.ly(D,
        w),
        sc.sx(D - 0.7), sc.gy(D));
    }
    finishLine(); across(D);
  }
  if (!track) return;
  // on a track the runners cross the same finish line every lap
  const off = tr.offset || 0, L = sc.geom?.lap ?? 400;
  finishLine();
  for (let s = Math.ceil((s0 - 2 + off) / L) * L - off; s <= s1 + 2; s += L) if (s >= 1 && s <= D - 1) across(s);
}

// ------------------------------------------------------------------ the runners
/** The runners, far to near, with hay bales, barriers and flags sorted in among them so whoever
  * is in front is in front. @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} dt
  * */
function* runnersOn(sc, ctx, s0, s1, dt) {
  if (sc.press) { sc.press.draw(ctx, dt); return; } // (an interview at the finish: its own people, interviewStage.js)
  const race = sc.race, tr = sc.track;
  // relays: + runners waiting in the exchange zone
  const vis = [...race.runners, ...figuresOf(race), ...(sc.ghost && !sc.ghost.done ? [sc.ghost] : [])].filter((r) => r.s > s0 - 2 && r.s < s1 + 2);
  // depth from the near tape. Runners run left to right across the screen, so their left-hand
  // side is the far side: lane 0 (the left tape) is drawn at the back.
  for (const r of vis) r.dep = Math.max(0, tr.widthAt(r.s) - (r.vl ?? r.l)) - (race.steeple ? runnerShift(race, r.s,
    true) : 0);
  vis.sort((a, b) => (b.dep ?? 0) - (a.dep ?? 0));
  const bales = balesIn(sc, s0, s1);
  let bi = 0;
  for (const r of vis) {
    while (bi < bales.length && bales[bi].dep > (r.dep ?? 0)) bale(sc, ctx, bales[bi++]);
    runner(sc, ctx, r, dt);
    yield;
  }
  while (bi < bales.length) bale(sc, ctx, bales[bi++]);
}

/** hay bales across the course, steeplechase barriers and the flags behind the start boxes, far
 * to near @param {Scene} sc @param {number} s0 @param {number} s1 */
function balesIn(sc, s0, s1) {
  const race = sc.race, tr = sc.track;
  /** @type {Bale[]} */
  const bales = [];
  for (const f of tr.features) {
    if (f.type !== 'hay' || f.at < s0 - 3 || f.at > s1 + 3) continue;
    if (f.log) { bales.push({ s: f.at, dep: tr.widthAt(f.at) / 2, draw: (/** @type {Ctx} */ ctx) => sideLog(sc, ctx, f.at) }); continue; }
    for (let l = tr.widthAt(f.at) - 1.1, i = 0; l > -0.5; l -= 1.22, i++) {
      bales.push({ s: f.at + (H1(i, 152 + f.at) - 0.5) * 0.25, dep: l, k: Math.round(l * 7 + f.at) });
    }
  }
  if (race.sprint) bales.push(...(sprintArt.beside?.(sc, s0, s1) ?? []));
  if (race.steeple) bales.push(...sideItems(sc, s0, s1)); // steeplechase barriers, sorted the same way
  if (isXc(sc)) bales.push(...sideCourseItems(sc, s0, s1)); // the team flags behind the start boxes
  return bales.sort((a, b) => b.dep - a.dep);
}

/** a log across it, end on @param {Scene} sc @param {Ctx} ctx @param {number} at */
function sideLog(sc, ctx, at) {
  const w = sc.track.widthAt(at), R = 0.27, E = [w + 0.4, -0.4].map((d) => { const k = sc.depthScale(sc.vd(at, d)) * sc.ppm; return { x: sc.sx(at), y: sc.ly(at, d) - R * k, r: R * k }; }), [f, n] = E;
  poly(ctx, 'rgba(30,25,10,0.28)', f.x - f.r, f.y + f.r, f.x + f.r - sc.sunDir * f.r, f.y + f.r, n.x + n.r - sc.sunDir * n.r, n.y + n.r, n.x - n.r, n.y + n.r);
  poly(ctx, '#5f4933', f.x - f.r, f.y, f.x + f.r, f.y, n.x + n.r, n.y, n.x - n.r, n.y); poly(ctx, '#7a6046', f.x - f.r * 0.6, f.y - f.r * 0.8, f.x + f.r * 0.6, f.y - f.r * 0.8, n.x + n.r * 0.8, n.y - n.r * 0.5, n.x - n.r * 0.8, n.y - n.r * 0.5);
  for (const [r, c] of /** @type {[number, string][]} */ ([[1, '#5f4933'], [0.86, '#c9a775'], [0.5, '#b8935f'], [0.2, '#a27d4d']])) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(n.x, n.y, n.r * r, 0, TAU); ctx.fill(); }
}
/** a hay bale across the course @param {Scene} sc @param {Ctx} ctx @param {Bale} b */
function bale(sc, ctx, b) {
  if (b.draw) { b.draw(ctx); return; }
  const k = sc.depthScale(sc.vd(b.s, b.dep)) * sc.ppm, x0 = sc.sx(b.s - 0.3), x1 = sc.sx(b.s + 0.3), y = sc.ly(b.s,
    b.dep);
  const hh = 0.45 * k, yB = sc.ly(b.s, b.dep + 0.95), sun = sc.sunDir, bw = x1 - x0; // yB: the far end of the bale
  // shadow on the ground, thrown away from the sun
  poly(ctx, 'rgba(30,25,10,0.28)', x0, y, x1, y, x1 - sun * hh * 0.9, yB + 1, x0 - sun * hh * 0.9, yB + 1);
  poly(ctx, '#d8b75a', x0, y - hh, x1, y - hh, x1, yB - hh, x0, yB - hh); // top
  ctx.fillStyle = '#b8923a'; ctx.fillRect(x0, y - hh, bw, hh); // the cut end facing the camera
  ctx.strokeStyle = 'rgba(120,85,30,0.55)'; ctx.lineWidth = Math.max(1, k * 0.02);
  for (let q = 1; q < 5; q++) {
    const xx = x0 + (bw * q) / 5 + (H1((b.k ?? 0) * 5 + q, 151) - 0.5) * 2;
    polyline(ctx, xx, y - hh, xx + 1, y);
  }
  ctx.strokeStyle = 'rgba(70,50,20,0.7)'; // baling twine
  for (const t of [0.3, 0.7]) polyline(ctx, x0, y - hh * t, x1, y - hh * t);
  ctx.fillStyle = 'rgba(255,240,190,0.35)'; ctx.fillRect(x0, y - hh, bw, Math.max(1, hh * 0.08));
  ctx.fillStyle = 'rgba(90,65,20,0.45)';
  ctx.fillRect(x0, yB - hh - 1, bw, Math.max(1, hh * 0.1)); // far edge of the top
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(sun < 0 ? x1 - bw * 0.3 : x0, yB - hh, bw * 0.3, y - yB); // the shade side
}

/** how a runner moves this frame: the stride on, how hard, leaning how far, and off the ground
 * how high (hay, a barrier, the water) @param {Scene} sc @param {Drawn} r @param {number} dt */
function motion(sc, r, dt) {
  const race = sc.race, tr = sc.track, intensity = r.vEq / r.ph.cs, walk = r.done && r.v < 2.6;
  const g = tr.grade[tr.idx(clamp(r.s, 0, tr.D))], cad = walk ? 0.9 : 0.55 + r.v * 0.18 + clamp(g, 0, 0.2) * 1.6;
  if (r.v > 0.05 || !race.t) sc.stride(r, dt * cad * TAU * Math.min(sc.timeScale, 2.5) * (r.v > 0.05 ? 1 : 0));
  const leanOn = (/** @type {number} */ gr) => (walk ? 0.03 : 0.12 + clamp(gr * 2.6, -0.12, 0.34) + (intensity > 1.2 ? 0.05 : 0) - (r.bonk ? 0.05 : 0));
  const lean = leanOn(g), go = r.v * sc.timeScale * dt; // (how they'll lean n frames on, by the slope there)
  const leanIn = (/** @type {number} */ n) => leanOn(tr.grade[tr.idx(clamp(r.s + go * n, 0, tr.D))]);
  const jp = race.steeple ? jumpPose(race, r) : null; // over a barrier, or into the water
  if (jp) splashFx(sc, r, jp);
  return { intensity, walk, lean, leanIn, hop: jp ? jp.h : hayHop(sc.hays, r.s), jp, bonk: r.bonk && !r.done };
}

/** @param {Scene} sc @param {Ctx} ctx @param {Drawn} r @param {number} dt */
function runner(sc, ctx, r, dt) {
  // (put down where the one followed lands on a whole art pixel: steadyPeople.js)
  const rest = r.done && r.v <= 0 ? restNow(sc, r, 3) : null;
  const st = sc.steady, dep = r.dep ?? 0, x0 = sc.sx(r.s + (rest?.u ?? 0)), y0 = sc.ly(r.s, dep), [x, y] = st.place(r, x0, y0);
  const race = sc.race, look = r.ath.look;
  const kpx = sc.ppm * sc.depthScale(sc.vd(r.s, dep)), { intensity, walk, lean, leanIn, hop, jp, bonk } = motion(sc, r, dt);
  if (rest) {
    if (rest.gone) return;
    ring(sc, ctx, r, [x, y], kpx);
    if (rest.wide > 0.4) { ctx.fillStyle = 'rgba(15,20,10,0.16)'; ctx.beginPath(); ctx.ellipse(x, y, rest.wide * kpx, 0.1 * kpx, 0, 0, TAU); ctx.fill(); }
    drawRest(sc, ctx, r, rest, [x, y, kpx], wearOf(race, r));
    st.add(x, y, kpx); r._sx = x0; r._sy = y0 - (look.height * tallAt(rest.what) + 0.25) * kpx;
    return;
  }
  if (r === sc.ghost) ctx.globalAlpha = GHOST_A; else ring(sc, ctx, r, [x, y], kpx);
  // (worked out only for a runner drawn plainly or in an unusual pose: nearly all are sprites already made)
  const pose = (/** @type {number | undefined} */ run = undefined) => jumpLegs(computePose(r.phase, { height: look.height, gait: look.gait, arm: look.arm, intensity, run, lean,
    bonk, walk }), jp);
  const down = fallAmount(r, race.t), dx = x + down * 0.35 * kpx, dy = y - hop * kpx, wear = wearOf(race, r);
  const dip = !down && r.lean ? r.lean * (r.done ? clamp(1 - (race.t - (r.time ?? 0)) / 0.6, 0, 1) : 1) : 0;
  // the pixel style: a baked sprite (pixelPeople.js)
  const o = { phase: r.phase, intensity, lean, leanIn, bonk, walk, wear, jp, down, dip };
  if (!(sc.pixel && sc.pp?.side(ctx, r, dx, dy, kpx, o, pose))) {
    ctx.save(); ctx.translate(dx, dy); ctx.scale(kpx, -kpx);
    if (down) { ctx.translate(0, -0.06 * down); ctx.rotate(-down * 1.45); } // face first, then up through a kneel
    else if (dip > 0) ctx.rotate(-dip * 0.95); // the dip: chest at the line
    drawRunnerFigure(ctx, pose(), look, kitFor(r.team), { wear, phase: r.phase, noBib: kpx < 14, baton: r.baton });
    ctx.restore();
  }
  if (r === sc.ghost) ctx.globalAlpha = 1;
  st.add(dx, dy, kpx);
  r._sx = x0; r._sy = y0 - ((look.height + 0.25) * (1 - down * 0.75) + hop) * kpx;
  if (!sc.unseen && !r.done && r !== sc.ghost && Math.abs(x - sc.W / 2) < sc.W * 0.6) kick(sc, r, dt);
}

/** a runner's shadow, and a ring round you or your team @param {Scene} sc @param {Ctx} ctx @param {Drawn} r
 * @param {[number, number]} at @param {number} kpx */
function ring(sc, ctx, r, [x, y], kpx) {
  ctx.fillStyle = `rgba(15,20,10,${sc.course.weather === 'clear' ? 0.26 : 0.12})`;
  ctx.beginPath(); ctx.ellipse(x - sc.sunDir * 0.35 * kpx, y, 0.42 * kpx, 0.09 * kpx, 0, 0, TAU); ctx.fill();
  sc.steady.shade(x - sc.sunDir * 0.35 * kpx, y, 0.42 * kpx, 0.09 * kpx);
  if (!r.isPlayer && !(sc.highlightTeam && r.teamId === sc.highlightTeam)) return;
  ctx.strokeStyle = r.isPlayer ? r.tag ?? '#e2231a' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.5, kpx * 0.05);
  ctx.beginPath(); ctx.ellipse(x, y, 0.5 * kpx, 0.13 * kpx, 0, 0, TAU); ctx.stroke();
  sc.steady.shade(x, y, 0.5 * kpx, 0.13 * kpx, ctx.lineWidth);
}

/** mud and splashes off the feet, breath in the cold @param {Scene} sc @param {Drawn} r @param {number} dt */
function kick(sc, r, dt) {
  const tr = sc.track, i = tr.idx(clamp(r.s, 0, tr.D)),
    foot = Math.abs(Math.cos(r.phase)) > 0.95; // (a foot lands each half turn: gait.js)
  if (foot && tr.mudAt(i) > 0.45 && Math.random() < 0.35 * sc.timeScale ** -0.3) sc.emit('mud', r, 2);
  if (tr.obst[i] > 1.1 && tr.obst[i] < 1.3 && foot && Math.random() < 0.5) sc.emit('splash', r, 3);
  if (sc.cold && Math.random() < dt * 1.2) sc.emit('breath', r, 1);
}

// ------------------------------------------------------------------ in front of the lens
/** grass tufts on the near edge, trunks in the woods and the odd fan in front of the action
 * @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
function foreground(sc, ctx, s0, s1) {
  const ppm = sc.ppm;
  if (isXc(sc)) sideNear(sc, ctx, s0, s1);
  ctx.strokeStyle = shade(sc.theme.rough, -0.2); ctx.lineWidth = Math.max(1, ppm * 0.05);
  ctx.beginPath();
  for (let m = Math.floor(s0); m < s1 && !sc.course.track; m++) { // no grass on track aprons
    if (sc.onBridge(m, 1) || sc.onRoof(m)) continue; // nothing grows on the parapet or the glass
    for (let j = 0; j < 2; j++) {
      const d = -0.8 - H1(m * 2 + j, 91) * 2.5;
      if (laidAt(sc, (m * 2 + j) * 4 + 2, m, d)) continue;
      const x = sc.sx(m + H1(m * 2 + j, 92)), y = sc.ly(m, d), hh = (0.15 + H1(m, 93 + j) * 0.25) * ppm;
      ctx.moveTo(x, y); ctx.lineTo(x - hh * 0.3, y - hh); ctx.moveTo(x + 2, y); ctx.lineTo(x + hh * 0.2, y - hh * 0.9);
    }
  }
  ctx.stroke();
  /** @type {number[]} */ const up = [], roof = isXc(sc) ? roofDepth(sc, s0, s1) : 0;
  for (const it of nearItems(sc, s0, s1)) {
    const x = sc.sx(it.s), y = sc.ly(it.s, it.d), k = sc.depthScale(it.d) * ppm;
    if (it.k === 'trunk') { trunk(sc, ctx, Math.round(it.s), [x, y], k, roof); up.push(x); continue; }
    nearFan(sc, ctx, [x, y, k], it);
  }
  if (isXc(sc)) sideCanopy(sc, ctx, s0, s1, up); // leaves (or bare branches) overhead in the woods
}

/**
 * A fan between the lens and the course, from behind, in shade; in the pixel style a pixel figure as those over the course are
 * (painted straight on, they were smooth among all the pixels).
 * @param {Scene} sc @param {Ctx} ctx @param {[number, number, number]} at their feet and px a meter @param {{ s: number, sp: import('./scene.js').Fan }} it
 */
function nearFan(sc, ctx, at, it) {
  const sp = { ...it.sp, coat: shade(it.sp.coat, -0.35), pants: '#15171b', skin: shade(it.sp.skin, -0.3) };
  if (!sc.pixel || !sc.pp) { drawSpectator(ctx, ...at, sp, sc.time); return; }
  const f = sp.cheer > 0.4 ? Math.floor((((sc.time * 7 + sp.seed) % TAU) + TAU) % TAU / TAU * 6) % 6 : 0;
  sc.pp.crowd(ctx, at, { sp: { ...sp, turn: 'back' }, t: ((TAU * f) / 6 - sp.seed) / 7, key: 2e6 + Math.floor(it.s) * 10 + f });
}

/** trunks in the woods and the odd fan where the racing is, in front of the action, far to near
 * @param {Scene} sc @param {number} s0 @param {number} s1 */
function nearItems(sc, s0, s1) {
  const tr = sc.track, D = tr.D;
  /** @type {({ s: number, d: number } & ({ k: 'trunk' } | { k: 'fan', sp: import('./scene.js').Fan }))[]} */
  const items = [];
  for (let m = Math.floor(s0 / 9) * 9 - 18; m < s1 + 18; m += 9) {
    if (sc.inWoods(clamp(m, 0, D)) && H1(m, 95) < 0.2) items.push({ k: 'trunk', s: m + H1(m, 96) * 9, d: -3 - H1(m,
      97) * 3 });
  }
  for (let m = Math.floor(s0 / 5) * 5; m < s1 + 5; m += 5) {
    const c = clamp(m, 0, D), hot = m < 120 || D - m < 260 || tr.grade[tr.idx(c)] > 0.05;
    if (sc.course.track || sc.inWoods(c) || sc.onBridge(m, 4) || sc.onRoof(m) || !hot ||
        H1(m, 98) >= 0.32 * sc.theme.crowd * crowdHere(sc.race, c, { busy: false, steep: false, woods: false })) continue;
    items.push({ k: 'fan', s: m + H1(m, 99) * 5, d: -1.6 - H1(m, 100) * 1.6, sp: sc.fan(m + 5000) });
  }
  const mine = sc.course.own && sc.chase ? ownFans(sc.chase) : null;
  if (mine) for (let m = Math.max(0, Math.floor(s0) - 3); m < s1 + 3; m++) for (const f of mine.get(m) ?? []) if (f.side < 0 && f.off < 6) items.push({ k: 'fan', s: f.s, d: -Math.max(1.2, f.off), sp: sc.fan(f.m) });
  return items.sort((a, b) => b.d - a.d);
}

/** a tree trunk beside the lens, running out of the top of the frame, or parting into limbs that go up into the leaves there
 * @param {Scene} sc @param {Ctx} ctx @param {number} n @param {[number, number]} at  its foot @param {number} k @param {number} roof how far
 * down those hang, 0 for none */
// eslint-disable-next-line max-params -- how the frame is drawn, and the leaves' depth
function trunk(sc, ctx, n, [x, y], k, roof) {
  const w = (0.5 + H1(n, 101) * 0.35) * k, wt = w * 0.62, lean = (H1(n, 102) - 0.5) * 0.25 * k;
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, '#1e1a14'); g.addColorStop(sc.sunDir < 0 ? 0.3 : 0.7, '#4a3f30'); g.addColorStop(1, '#16130f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.95, y); ctx.quadraticCurveTo(x - w * 0.5, y - 0.15 * k, x - w / 2, y - 0.6 * k); // root flare
  const yf = roof ? Math.min(y * 0.7, roof * 1.42) : 0, xf = x + lean * (1 - yf / y), wf = wt + (w - wt) * (yf / y);
  /** @type {Path2D | null} */ let limbs = null;
  if (roof) {
    ctx.lineTo(xf - wf / 2, yf); ctx.lineTo(xf + wf / 2, yf);
    limbs = new Path2D(); // (each a taper from the fork, side by side there)
    for (const [i, out, w0, w1] of [[0, -1.5 - H1(n, 110), 0.6, 0.3], [1, 0.25 - H1(n, 111) * 0.5, 0.5, 0.24], [2, 1.3 + H1(n, 112), 0.6, 0.3]]) {
      const lx = xf + (i - 1) * wf * 0.22, tx = xf + out * wf, ty = roof * (0.2 + H1(n, 113 + i) * 0.15), mx = (lx * 2 + tx) / 3, my = (yf + ty) / 2;
      limbs.moveTo(lx - (w0 * wf) / 2, yf + 1); limbs.quadraticCurveTo(mx - (w0 * wf) / 2, my, tx - (w1 * wf) / 2, ty);
      limbs.lineTo(tx + (w1 * wf) / 2, ty); limbs.quadraticCurveTo(mx + (w0 * wf) / 2, my, lx + (w0 * wf) / 2, yf + 1); limbs.closePath();
    }
  } else { ctx.lineTo(x - wt / 2 + lean, 0); ctx.lineTo(x + wt / 2 + lean, 0); }
  ctx.lineTo(x + w / 2, y - 0.6 * k); ctx.quadraticCurveTo(x + w * 0.5, y - 0.15 * k, x + w * 0.95, y);
  ctx.closePath(); ctx.fill();
  if (limbs) { ctx.fillStyle = '#382f25'; ctx.fill(limbs); }
  // bark: a few dark vertical fissures
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(1, w * 0.05);
  for (let q = 0; q < 4; q++) {
    const fx = (H1(n * 4 + q, 103) - 0.5) * 0.7, y0 = yf + (y - yf) * H1(n * 4 + q, 104), len = y * (0.15 + H1(n * 4 + q,
      105) * 0.25);
    polyline(ctx, x + fx * w + lean * (1 - y0 / y), y0, x + fx * w * 0.9 + lean * (1 - (y0 + len) / y), Math.min(y - 2,
      y0 + len));
  }
  // a branch forking off near the top of the frame
  if (!roof && H1(n, 106) < 0.6) {
    const by = y * (0.12 + H1(n, 107) * 0.2), dir = H1(n, 108) < 0.5 ? -1 : 1;
    ctx.strokeStyle = '#231d16'; ctx.lineWidth = wt * 0.35; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + lean * (1 - by / y), by);
    ctx.quadraticCurveTo(x + dir * w * 1.2, by - 0.6 * k, x + dir * w * 2.4, 0);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(10,15,8,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, w * 1.4, 0.12 * k, 0, 0, TAU); ctx.fill();
}

// The ground in the weather: puddles on the soft stretches as they fill, a wet shine on the
// course, and snow lying on the grass.
/** @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
function drawWet(sc, ctx, s0, s1) {
  const st = sc.race.weather?.state() ?? { wet: 0, rain: 0, snow: 0 };
  const tr = sc.track, D = tr.D, wet = Math.max(0, st.wet) + st.rain * 0.25, pool = Math.max(wet, sc.lying ?? 0);
  /** @param {number} s */
  const far = (s) => sc.ly(s, tr.widthAt(clamp(s, 0, D)));
  if (wet > 0.06) {
    ctx.fillStyle = `rgba(205,218,232,${(clamp(wet, 0, 1) * 0.07).toFixed(3)})`; // a sheen on the course
    ctx.beginPath();
    for (let s = s0; s <= s1; s += 4) ctx.lineTo(sc.sx(s), sc.gy(s));
    for (let s = s1; s >= s0; s -= 4) ctx.lineTo(sc.sx(s), far(s));
    ctx.closePath(); ctx.fill();
  }
  // puddles: fixed spots on the soft ground, filling as it gets wetter; some days water lies from before
  if (pool > 0.06) {
    for (let m = Math.floor(s0 / 3) * 3; m < s1; m += 3) {
      const soak = tr.soak[tr.idx(clamp(m, 0, D))];
      if (soak < 0.3 || H1(m, 201) > pool * soak * 0.45 || inBarn(tr.features, m + 1)) continue;
      const l = (0.1 + H1(m, 203) * 0.8) * tr.widthAt(clamp(m, 0, D));
      const rx = (0.7 + H1(m, 205) * 1.5) * sc.ppm, ry = Math.max(1, (0.3 + H1(m, 207) * 0.5) * sc.dpm);
      drawPuddle(sc, ctx, sc.sx(m + H1(m, 209) * 2), sc.ly(m, l), rx * 0.85, ry, m, st.rain ?? 0);
    }
  }
  if (st.snow <= 0.03) return;
  // snow lying on the course: from its edges in, and where it is run on trodden thin
  const W = Math.round(tr.widthAt(clamp((s0 + s1) / 2, 0, D)));
  sideSnow(ctx, st.snow, s0, s1, { x: (s) => sc.sx(s), y0: (s) => sc.gy(s), y1: far, foot: (s) => sc.gy(s), w: Math.min(W, 40), dpm: (sc.gy(sc.camS) - far(sc.camS)) / W, bare: (s) => underRoof(tr.features, s) > 0.5 });
}

