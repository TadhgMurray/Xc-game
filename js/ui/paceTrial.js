// How fast a race this device can run (net/pace.js holds): a short track race run in the lobby, a little at a time, and
// every online race since. What is kept is a step of the trial's race, in microseconds.

import { store } from '../util.js';
import { stepOf } from '../net/pace.js';
import { buildMpRace } from './quickMulti.js';

const KEY = 'harrier.pace', WARM = 300, STEPS = 900, SLICE_MS = 6;
const TRIAL = /** @type {import('../net/protocol.js').Setup} */ ({ kind: 'track', place: 'hayward', div: 'hsB', ev: 1609, field: 'inv', weather: 'settled', seed: 9 });
const WHO = [{ pid: 'pa', name: 'A', kit: 'red', level: 'star', str: 'allround', ready: true, host: true }];

/** @returns {number | undefined} */
export function stepCost() { const v = store.get(KEY); return typeof v === 'number' && v > 0 && isFinite(v) ? v : undefined; }
/** a race's own steps, once it's over @param {number} ms @param {number} n steps @param {number} field runners */
export function noteSteps(ms, n, field) {
  if (n < 1000 || !(ms > 0)) return;
  const v = (ms * 1000) / n / stepOf(field), was = stepCost();
  store.set(KEY, Math.max(1, Math.round(was ? was * 0.5 + v * 0.5 : v)));
}
/** @type {Promise<number> | null} */
let going = null;
/** Measured once on a device, in slices short enough not to be felt. @returns {Promise<number>} */
export function measured() {
  const had = stepCost();
  if (had) return Promise.resolve(had);
  going ??= new Promise((done) => {
    /** @type {{ done: boolean, step(dt: number): void } | null} */ let race = null;
    let n = 0, ms = 0;
    const slice = () => {
      race ??= buildMpRace(TRIAL, WHO);
      const t0 = performance.now(), n0 = n;
      do { race.step(0.1); n++; } while (performance.now() - t0 < SLICE_MS && n < WARM + STEPS && !race.done);
      if (n0 >= WARM) ms += performance.now() - t0; else if (n >= WARM) n = WARM; // (the first of it is the code itself being got ready)
      if (n < WARM + STEPS && !race.done) { setTimeout(slice, 30); return; }
      const v = Math.max(1, Math.round((ms * 1000) / (n - WARM)));
      store.set(KEY, v); going = null; done(v);
    };
    setTimeout(slice, 400);
  });
  return going;
}
