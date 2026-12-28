// The behind view's own pictures for a course (the ground's tiles, the trees, the sky, the far tree lines) made before
// its race is, after its ground (ahead.js), and kept where the race looks for them (bakeCache.js). The sky and the tree
// lines are made for a picture of one size: the last race's here, if the window is as it was. Those made for a race that
// never came are let go of when another course is begun (dropBaked).

import { hashStr, store } from '../util.js';
import { bakeAhead } from './bakeCache.js';
import { bakedKey, groundTiles } from './chaseScenery.js';
import { lineSteps, skyPanoSteps, treeSpriteSteps } from './chaseBaked.js';
import { themeIn } from './light.js';
import { dayCourse } from './dayLook.js';
import { artScale, fineScale, styleFrom } from './pixel.js';
import { sharpOk } from './gpuQuant.js';
import { treeKindsOf } from './backdrop.js';
import { Scene } from './scene.js';

const KEY = 'harrier.shape';
/** @typedef {{ win: number[], W: number, Hv: number }} Shape the window (width, height, pixel ratio), and the picture in it: its width, and its height in view */
/** the window as it is @returns {number[]} */
const windowNow = () => [window.innerWidth, window.innerHeight, window.devicePixelRatio || 1];

/** A race's own are all there: the size they are, for next time. @param {number} W @param {number} Hv */
export function noteShape(W, Hv) {
  if (typeof window === 'undefined') return;
  const s = { win: windowNow(), W, Hv };
  if (JSON.stringify(store.get(KEY)) !== JSON.stringify(s)) store.set(KEY, s);
}

/** @param {any} course @param {import('../data/hours.js').Hour} [hour] the light it is run in @param {import('../data/climate.js').WxKind | null} [wx] and the weather, where it is known @returns {Generator<unknown, void>} */
export function* picturesAhead(course, hour = 'day', wx = null) {
  if (course.track || course.indoor) return;
  course = dayCourse(course, wx);
  const win = windowNow(), had = /** @type {Shape | null} */ (store.get(KEY));
  const at = had && had.W > 0 && had.Hv > 0 && String(had.win) === String(win) ? had : null;
  // (as Scene.resize has it, for a race across the whole window)
  const W = at?.W ?? win[0], dpr = Math.min(win[2], 2), { id } = course, theme = themeIn(course.theme, hour);
  const sc = Object.assign(Object.create(Scene.prototype), { course, theme, style: styleFrom(store.get('harrier.gfx')), gfx: 'real', pixel: true,
    dpr: dpr / Math.min(artScale(W, dpr, win[1]), sharpOk() ? fineScale(W, dpr, win[1]) : Infinity), seed: hashStr(id), sunDir: theme.sun[0] < 0.5 ? -1 : 1, ctx: document.createElement('canvas').getContext('2d') });
  const bk = bakedKey(sc), scn = /** @type {any} */ ({ sc, th: theme, real: true, seed: sc.seed, bk });
  const kinds = treeKindsOf(theme);
  yield* bakeAhead(`tiles|${bk}`, id, groundTiles(sc));
  yield* bakeAhead(`trees|${bk}|${kinds.join(',')}`, id, treeSpriteSteps(scn, kinds));
  if (!at) return;
  const { Hv } = at, F = Math.max(W * 0.62, Hv * 0.95); // (ChaseView.lens)
  if (course.weather !== 'fog') yield* bakeAhead(`sky|${bk}|${Math.round(F)}:${Math.round(Hv)}`, id, skyPanoSteps(scn, F, Hv));
  for (const i of [0, 1]) yield* bakeAhead(`tl${i}|${bk}|${Math.round(Hv)}`, id, lineSteps(scn, Hv, i));
}
