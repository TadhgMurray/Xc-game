// The guided first week (the training tour): whether it is running and at which step.
//
// The state lives on the save, as `save.tut = { on, step, done }`. Only a brand new career or
// programme gets `on: true` (newCareer / newDynasty call markNew). Saves from before the tour have
// no `tut` and never start it by themselves; anyone can replay it from the hub.

const fresh = () => ({ on: true, step: 0, done: null });

// A brand new save: the tour starts on its first hub.
export function markNew(s) { if (s && typeof s === 'object') s.tut = fresh(); return s; }
// Whether the tour is running on this save (a missing or odd `tut` means no).
export function active(s) { const t = s?.tut; return !!(t && typeof t === 'object' && t.on === true); }
export function stepOf(s, n = Infinity) {
  if (!active(s)) return -1;
  const i = Math.floor(+s.tut.step);
  return Number.isFinite(i) ? Math.max(0, Math.min(i, n - 1)) : 0;
}
export function setStep(s, i) { if (active(s)) s.tut.step = Math.max(0, i | 0); }
// Skipped or finished: it never starts again by itself. `how`: 'done' or 'skipped'.
export function finish(s, how = 'done') { if (s && typeof s === 'object') s.tut = { on: false, step: 0, done: how }; }
// "How training works": from the start, on any save.
export function replay(s) { if (s && typeof s === 'object') s.tut = fresh(); }
