// How the behind view is set up, by whoever is playing (the race's settings): both off by default, so the picture stays
// as it is. Read a frame at a time, so a change shows at once.

import { store } from '../util.js';

/** the device asks for less motion */ const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
/** see: the runners in front of yours turn see-through; high: the camera is higher up; still: no bounce in first person (the page's to say: a worker that draws has no such setting, viewPack.js) */
export const VIEW = { see: store.get('harrier.front') === 'see', high: store.get('harrier.camHeight') === 'high', still: !!calm?.matches };
calm?.addEventListener?.('change', () => { VIEW.still = calm.matches; });

/** @param {'front' | 'camHeight'} k @param {string} v */
export function setView(k, v) {
  store.set(`harrier.${k}`, v);
  if (k === 'front') VIEW.see = v === 'see'; else VIEW.high = v === 'high';
}

/** the three views, as they are picked: from behind, from the side, and through the runner's own eyes (the scene has that as the behind
 * view with its eyes on: Scene.eyes) @typedef {'chase' | 'side' | 'eyes'} ViewPick */
/** the next one a press of the view button brings @type {Record<ViewPick, ViewPick>} */ export const NEXT_VIEW = { chase: 'side', side: 'eyes', eyes: 'chase' };
/** what each is called on a button @type {Record<ViewPick, string>} */ export const VIEW_NAME = { chase: 'Behind', side: 'Side view', eyes: 'First person' };
/** one as it was saved: from behind where there was none @param {unknown} v @returns {ViewPick} */
export const cleanView = (v) => (v === 'side' || v === 'eyes' ? v : 'chase');
/** the one a scene shows (next: or is on its way to) @param {{ view: string, eyes?: boolean, viewNext?: string }} sc @param {boolean} [next] @returns {ViewPick} */
export function viewOf(sc, next = false) {
  if ((next ? sc.viewNext ?? sc.view : sc.view) === 'side') return 'side';
  return sc.eyes ? 'eyes' : 'chase';
}
/** a scene put to one, at once; or (soft) once it is ready (Scene.turnTo) @param {{ view: 'chase' | 'side', eyes: boolean, turning?: number | boolean, turnTo?(v: 'chase' | 'side'): void }} sc @param {ViewPick} v @param {boolean} [soft] */
export function showView(sc, v, soft = false) {
  const to = v === 'side' ? 'side' : 'chase';
  if (to === 'chase') sc.eyes = v === 'eyes'; // (left as it was in the side view, which may still wait for the other one's last frames)
  if (soft && sc.turnTo) sc.turnTo(to); else { sc.turning = 0; sc.view = to; }
}
