// A race's result is written to the save as soon as the race is over, not when the player leaves
// the results screen: reloaded on that screen, the meet was still to run (and could be run
// again for a better result) while the records and profile had already counted it.

/**
 * fn run the first time the result is called for, its value kept for every call after.
 * @template T @param {() => T} fn @returns {() => T}
 */
export function once(fn) {
  let done = false;
  /** @type {T | undefined} */
  let v;
  return () => {
    if (!done) { done = true; v = fn(); }
    return /** @type {T} */ (v);
  };
}
