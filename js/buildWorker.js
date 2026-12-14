// The behind view's heavy number work (render/buildJobs.js), off the page's thread: a job's name and its numbers in,
// its typed arrays back, moved rather than copied (render/buildPool.js sends them and waits).

import { JOBS, ASYNC } from './render/buildJobs.js';
import { drive } from './render/ground.js';
import { buffersOf } from './render/buildPool.js';

globalThis.onmessage = async (/** @type {MessageEvent} */ e) => {
  const { id, name, args } = e.data;
  try {
    const r = ASYNC[name] ? await ASYNC[name](...args) : drive(JOBS[name](...args));
    globalThis.postMessage({ id, r }, { transfer: [...buffersOf(r)] });
  } catch (err) {
    globalThis.postMessage({ id, err: String(/** @type {any} */ (err)?.stack ?? err) });
  }
};
