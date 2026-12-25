// Words on the console that hold still: being boxed in, or in someone's lee, comes and goes many times a second in a
// crowd, and said as it happens it blinks. True once it has lasted a moment, and until it has been over for a while.

/** @typedef {import('./screenTypes.js').Runner} Runner */

/** how long it has to last to be said, and to be over to stop, seconds on screen */
const IN = 0.5, OUT = 1.2;
/** @type {WeakMap<Runner, Record<string, { on: boolean, since: number }>>} */
const kept = new WeakMap();
/** @param {Runner} P @param {string} key @param {boolean} now @param {number} t the race's clock @param {number} [speed] the race's speed */
export function steady(P, key, now, t, speed = 1) {
  const all = kept.get(P) ?? /** @type {Record<string, { on: boolean, since: number }>} */ ({}), k = (all[key] ??= { on: false, since: t });
  kept.set(P, all);
  if (now === k.on || t < k.since) k.since = t; // (since: how long it has said otherwise)
  else if (t - k.since >= (now ? IN : OUT) * speed) { k.on = now; k.since = t; }
  return k.on;
}
