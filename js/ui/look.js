// The look of the screens around the race: the pixel runner drawn with the race's own sprite
// code (the career hub's player card, the profile), and a course's colors for the pixel strip
// at the foot of its page header and start sheet (css/style.css: .band, .st-head).
//
// A page asks for a runner with <canvas class="sprite" data-sprite="career|profile">. A watcher
// on the page paints any it finds, so the templates only carry the canvas.

import { computePose, drawRunnerFigure, kitFor } from '../render/runner.js';
import { bake, phaseOf, FRAMES } from '../render/pixel.js';
import { shade, mix } from '../util.js';
import { kitOf } from '../game/multi.js';
import { shownCareer } from '../game/records.js';

/** @typedef {import('./screenTypes.js').Look} Look */
/** @typedef {{ id: string, colors: string[], kitStyle?: import('../sim/types.js').KitStyle }} Kit */
/**
 * The fields of a course the strip uses.
 * @typedef {{ theme?: { grass?: string, back?: string, trees?: string }, indoor?: boolean, track?: boolean, surface?: string }} CourseLookOf
 */

// trees in the strip, by the course's tree type: the color the race draws them in, roughly
/** @type {Record<string, string>} */
const TREE = { autumn: '#9a5a2c', bare: '#6b5a4a', conifer: '#2f5a3a', eucalyptus: '#6f8466', palm: '#4f7a3a', poplar: '#4c7a34', summer: '#4f7a34' };

/**
 * CSS custom properties for a course's strip, as a style attribute value (escaped for HTML).
 * @param {CourseLookOf | null | undefined} c
 */
export function courseLook(c) {
  const t = c?.theme;
  if (!c || !t) return '';
  const grass = t.grass ?? '#5b9a35';
  const trees = c.indoor ? shade(grass, -0.35) : mix(TREE[t.trees ?? ''] ?? shade(grass, -0.3), '#1a2238', 0.2);
  const lane = c.track ? c.surface ?? '#a8452f' : 'transparent';
  return `--c-hills:${mix(t.back ?? '#8fa08a', '#1a2238', 0.3)};--c-trees:${trees};--c-grass:${grass};--c-lane:${lane}`;
}

// A runner look for someone the game has no look for (a profile): plain and middling.
/** @type {Look} */
const PLAIN = { skin: '#c68a5e', hair: '#2e211a', hairStyle: 'short', height: 1.74, shoe: '#ff5a36', sock: '#ffffff', gait: 1, arm: 1 };

/** @typedef {{ w: number, h: number, frames: (HTMLCanvasElement | OffscreenCanvas)[] }} Frames */
// The frames of a runner's stride as pixel sprites, k art pixels to the meter, drawn by the
// race's own sprite code. Every screen that shows a runner outside the race uses these (the
// career card and profile here, the animated previews in careerCreate.js).
/** @type {Map<string, Frames>} */
const cache = new Map();
/**
 * @param {Partial<Look> & Pick<Look, 'skin' | 'hair' | 'hairStyle'>} look
 * @param {import('../render/sceneryShared.js').TeamLook} team @param {number} k
 * @returns {Frames}
 */
export function runnerFrames(look, team, k) {
  const kit = kitFor(team);
  const key = JSON.stringify([look, kit, k]);
  const hit = cache.get(key);
  if (hit) return hit;
  const w = Math.ceil(k * 1.7) + 4, h = Math.ceil(k * 2.3) + 4;
  const frames = Array.from({ length: FRAMES }, (_, f) => {
    const phase = phaseOf(f);
    const pose = computePose(phase, { height: look.height ?? 1.74, gait: look.gait ?? 1, arm: look.arm ?? 1, intensity: 1, lean: 0.07 });
    return bake(w, h, (/** @type {CanvasRenderingContext2D} */ x) => {
      x.translate(w / 2, h - 2); x.scale(k, -k);
      drawRunnerFigure(x, pose, /** @type {Look} */ (look), kit, { phase, px: 1 / k, head: 1.14 });
    }, { ss: 3, cover: 3 });
  });
  const out = { w, h, frames };
  cache.set(key, out);
  if (cache.size > 12) cache.delete(cache.keys().next().value ?? '');
  return out;
}

/** who a data-sprite canvas shows @param {HTMLCanvasElement} cv @returns {{ look: Look, team: Kit }} */
function whoFor(cv) {
  if (cv.dataset.sprite === 'career') {
    // the career on screen (a shared or team career's own runner, not the one-player save's)
    /** @type {{ ath?: { look?: Look }, team: Kit } | null} */
    const c = shownCareer();
    if (c?.ath?.look) return { look: c.ath.look, team: c.team };
  }
  const kit = kitOf(cv.dataset.kit ?? 'red');
  return { look: PLAIN, team: { id: 'k-' + kit.k, colors: kit.colors, kitStyle: kit.kitStyle } };
}

/** @type {{ cv: HTMLCanvasElement, draw: (f: number) => void, f: number }[]} */
let running = [];
let timer = 0;
/** paint every runner canvas under root that hasn't been painted yet @param {HTMLElement} root */
function paintSprites(root) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const cv of root.querySelectorAll('canvas[data-sprite]:not([data-painted])')) {
    if (!(cv instanceof HTMLCanvasElement)) continue;
    let spr;
    try { const w = whoFor(cv); spr = runnerFrames(w.look, w.team, Number(cv.dataset.k) || 17); } catch (e) { console.warn('sprite', e); continue; }
    cv.dataset.painted = '1';
    cv.width = spr.w; cv.height = spr.h;
    const x = cv.getContext('2d');
    /** @param {number} f */
    const draw = (f) => { x?.clearRect(0, 0, spr.w, spr.h); x?.drawImage(spr.frames[f % spr.frames.length], 0, 0); };
    draw(2);
    if (!still) running.push({ cv, draw, f: 2 });
  }
  running = running.filter((r) => r.cv.isConnected);
  if (!running.length || timer) return;
  // a jog on the spot: eight frames of the stride, about a stride a second
  timer = window.setInterval(() => {
    running = running.filter((r) => r.cv.isConnected);
    if (!running.length) { clearInterval(timer); timer = 0; return; }
    if (document.hidden) return;
    for (const r of running) r.draw(++r.f);
  }, 120);
}

// watch the page and the modal: each new screen gets its runners painted
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  for (const id of ['scr-page', 'modal']) {
    const el = document.getElementById(id);
    if (el) new MutationObserver(() => paintSprites(el)).observe(el, { childList: true, subtree: true });
  }
}
