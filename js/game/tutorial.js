// The guided first week (the training tour): whether it is running and at which step.
//
// The state lives on the save, as `save.tut`. Only a brand new career or programme gets `on: true`
// (newCareer / newDynasty call markNew). Saves from before the tour have no `tut` and never start
// it by themselves; anyone can replay it from the hub.

/** @typedef {{on:boolean, step:number, done:'done'|'skipped'|null}} Tut */
/** @typedef {{tut?:Tut|null}} WithTut a save the tour can run on */

// A brand new save (or "How training works", from the start, on any save): the tour starts on its first hub.
/** @template {WithTut} S @param {S} s @returns {S} */
export function markNew(s) { s.tut = { on: true, step: 0, done: null }; return s; }
export const replay = markNew;
// Whether the tour is running on this save (a missing or odd `tut` means no).
/** @param {WithTut|null|undefined} s */
export const active = (s) => s?.tut?.on === true;
/** @param {WithTut|null|undefined} s @param {number} [n] the number of steps */
export function stepOf(s, n = Infinity) {
  if (!s?.tut || !active(s)) return -1;
  const i = Math.floor(+s.tut.step);
  return Number.isFinite(i) ? Math.max(0, Math.min(i, n - 1)) : 0;
}
/** @param {WithTut} s @param {number} i */
export function setStep(s, i) { if (s.tut && active(s)) s.tut.step = Math.max(0, i | 0); }
// Skipped or finished: it never starts again by itself.
/** @param {WithTut} s @param {'done'|'skipped'} [how] */
export function finish(s, how = 'done') { s.tut = { on: false, step: 0, done: how }; }
