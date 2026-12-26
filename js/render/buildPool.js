// The behind view's making, the heavy number work of it (buildJobs.js), sent to a worker (js/buildWorker.js) so the page
// goes on drawing meanwhile: a job is started, and whoever wants its answer waits on it a frame at a time (wait). With
// no worker to be had (none in this browser, it failed to load or to run, a test in Node, a film: tools/film.cjs drives
// the page on its own clock), or when the answer is wanted at once (sync), the job runs here instead, as it always did:
// the same numbers either way.

import { JOBS, PACK } from './buildJobs.js';
import { driving } from './ground.js';

/** yielded by a making that is waiting on the worker: nothing more to do this frame (GroundGL.more, ChaseView.warmUp) */
export const WAIT = Symbol('wait');

/** @typedef {{ name: string, args: any[], done: boolean, value?: any, sent: boolean, t0: number, want?: boolean }} Job want: waited on now */

const Q = typeof location !== 'undefined' ? location.search : '';
// (a film: the page is driven a step at a time on its own clock and spins until each piece is made; ?worker films it
// with one all the same, ?noworker plays without)
let off = typeof Worker === 'undefined' || /[?&]noworker\b/.test(Q) || (/[?&]film\b/.test(Q) && !/[?&]worker\b/.test(Q));
/** how many workers at most: two, so the trees and the land are made side by side, where there are cores for them */
const MAX = Math.max(1, Math.min(2, ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2) - 1));
/** how long (ms) a job is waited for before it is made here after all (a worker that never answers) */
const PATIENCE = 30000;
/** @typedef {{ w: Worker, n: number }} Hand a worker, and how many jobs it has: one at a time, or none */
/** @type {Hand[]} the workers */ const ws = [];
/** the jobs neither has room for yet: the next goes to whichever is done first (sendNext). Sent as they came, a job of a tenth of a second that
 * all waited on stood behind the roads and houses, a second and a half of them, which nobody wanted yet @type {Job[]} */ const held = [];
/** @type {Map<number, Job & { at: Hand }>} */ const pend = new Map();
/** the view made: each worker let go once it has nothing on hand (restWorkers) */ let resting = false;
let seq = 0;

/** the worker's script: as the page names it (the build gives it a version: scripts/build.mjs), else beside main.js */
function workerUrl() {
  const el = typeof document !== 'undefined' ? document.getElementById('build-worker') : null;
  return new URL(el?.getAttribute('href') ?? 'js/buildWorker.js', typeof document !== 'undefined' ? document.baseURI : location.href);
}

/** no worker from now on: the jobs sent and not yet answered are made here when waited on */
function fail(/** @type {unknown} */ e) {
  if (!off) console.warn('build worker unavailable, building in the page', e);
  off = true;
  for (const j of [...pend.values(), ...held.splice(0)]) j.sent = false;
  pend.clear();
  for (const o of ws.splice(0)) o.w.terminate();
}

/** a worker for the next job: one with nothing to do, or a new one; null if they're all busy, or there can be none @returns {Hand | null} */
function worker() {
  if (off) return null;
  resting = false;
  return ws.find((o) => !o.n) ?? (ws.length < MAX ? spawn() : null);
}
/** the held jobs sent, to each worker with nothing to do: what is waited on first, then as they came */
function sendNext() {
  while (held.length) {
    const o = ws.find((q) => !q.n);
    if (!o) return;
    const k = held.findIndex((j) => j.want);
    post(o, held.splice(Math.max(0, k), 1)[0]);
  }
}
/** a job given to a worker @param {Hand} o @param {Job} j */
function post(o, j) {
  const { name, args } = j, id = ++seq;
  try {
    // (what is packed is made for the sending, and moved; the rest is the page's, and copied)
    const p = PACK[name]?.(args);
    if (p) o.w.postMessage({ id, name, args: p.args, packed: true }, { transfer: p.move });
    else o.w.postMessage({ id, name, args });
    j.sent = true; o.n++; pend.set(id, Object.assign(j, { at: o }));
  } catch (e) { j.sent = false; console.warn('build job not sent', e); }
}
/** a new worker, or null if there can be none @returns {Hand | null} */
function spawn() {
  try {
    const o = { w: new Worker(workerUrl(), { type: 'module' }), n: 0 };
    o.w.onmessage = (e) => {
      const { id, r, err } = e.data, j = pend.get(id);
      if (!j) return;
      pend.delete(id); j.at.n--;
      sendNext();
      if (resting) letIdleGo();
      if (err) { j.sent = false; console.warn('build job failed on the worker, made in the page', err); return; }
      j.value = r; j.done = true;
      heard?.();
    };
    o.w.onerror = (e) => { e.preventDefault?.(); fail(e.message || 'error'); };
    o.w.onmessageerror = (e) => fail(e);
    ws.push(o);
    return o;
  } catch (e) { fail(e); }
  return null;
}

/**
 * The workers started ahead of their first job (a course picked, a race about to be): each loads its script while
 * nothing waits on it, not after the first job is sent.
 */
export function warmWorkers() {
  resting = false;
  while (!off && ws.length < MAX) if (!spawn()) break;
}

/**
 * A race's behind view made: the workers let go, each once it has answered what it was asked. Kept, they held on to what
 * they had made it with all race long (a worker with nothing to do collects no garbage): up to 280 MB at Van Cortlandt.
 * The next course picked starts them again (warmWorkers), or the next job does.
 */
export function restWorkers() { resting = true; letIdleGo(); }
function letIdleGo() {
  for (let i = ws.length - 1; i >= 0; i--) if (!ws[i].n) ws.splice(i, 1)[0].w.terminate();
}

/** What is being made is wanted by nobody any more: the workers in the middle of it stopped at once, and new ones started for the next. */
export function cutWork() {
  for (let i = ws.length - 1; i >= 0; i--) if (ws[i].n) {
    const [o] = ws.splice(i, 1);
    o.w.terminate();
    for (const [id, j] of pend) if (j.at === o) { j.sent = false; pend.delete(id); }
  }
  for (const j of held.splice(0)) j.sent = false;
}

/**
 * Start a job (buildJobs.js JOBS[name] with args): on a worker if there is one (its arguments copied to it, so they
 * stay here, unchanged, for the page to make it with should the worker fail). @param {string} name @param {any[]} args
 * @returns {Job}
 */
export function job(name, args) {
  const k = early.findIndex((j) => j.name === name && same(j.args, args));
  if (k >= 0) { const [j] = early.splice(k, 1); j.t0 = performance.now(); return j; }
  /** @type {Job} */ const j = { name, args, done: false, sent: false, t0: performance.now() };
  const o = driving() ? null : worker(); // (wanted at once: made here when waited on)
  if (o) post(o, j);
  else if (!off && !driving()) { held.push(j); j.sent = true; } // (theirs, once one is done)
  if (EARLY) { early.push(j); if (early.length > 8) early.shift(); }
  return j;
}
/** jobs started before the race that may want them (groundAhead.js), kept till one asks for the very same @type {Job[]} */
const early = [];
let EARLY = false;
/** f run, the jobs it starts kept for whoever asks for the same job next @template T @param {() => T} f @returns {T} */
export function ahead(f) { EARLY = true; try { return f(); } finally { EARLY = false; } }
/** the jobs kept (for the tests) */
export const jobs = () => early;
/** the jobs kept let go */
export const dropEarly = () => { early.length = 0; };
/** whether two jobs' arguments are the same, number for number @param {any} a @param {any} b @returns {boolean} */
export function same(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || a.constructor !== b.constructor) return false;
  if (typeof a.length === 'number') { // (an array, plain or typed)
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if ((a[i] !== b[i] || a[i] === 0) && !same(a[i], b[i])) return false; // (0 is not -0)
    return true;
  }
  const ks = Object.keys(a);
  return ks.length === Object.keys(b).length && ks.every((k) => k in b && same(a[k], b[k]));
}

/**
 * A job's answer: waited for a frame at a time (yielding WAIT) while the worker makes it; made here, a piece at a time,
 * if it can't be, or at once if it's wanted at once (the making is being driven to its end: ground.js drive).
 * @param {Job} j @returns {Generator<unknown, any>}
 */
export function* wait(j) {
  j.want = true;
  while (!j.done && j.sent && !driving() && performance.now() - j.t0 < PATIENCE) { WAITED = performance.now(); yield WAIT; }
  if (j.done) return j.value;
  j.sent = false;
  if (held.includes(j)) held.splice(held.indexOf(j), 1);
  return yield* JOBS[j.name](...j.args);
}
/** told of each answer (warmPump.js) @type {(() => void) | null} */ let heard = null;
/** f called at each answer from a worker, or nothing any more @param {(() => void) | null} f */
export const onAnswer = (f) => { heard = f; };
/** an answer from elsewhere waited for the same way (groundStore.js) */
export const answered = () => { heard?.(); };
let WAITED = -Infinity;
/** whether a making waited on the worker since t (performance.now()): no use spinning on it (raceScreen.js) @param {number} t */
export const waitedSince = (t) => WAITED >= t;
/** a making waiting on something off the page (the GPU: chase.js warmUp), as on the worker: not spun on either */
export const waitOff = () => { WAITED = performance.now(); };
/** there is other work to go on with meanwhile: not waiting after all (warmPump.js) */
export const goOn = () => { WAITED = -Infinity; };

/** a job started and waited on @param {string} name @param {any[]} args */
export function* run(name, args) { return yield* wait(job(name, args)); }

/** whether jobs go to a worker (not in a film, nor where there is none) */
export const workerOn = () => !off;

/** the typed arrays' buffers in a job's answer (to move to the page, not copy) @param {any} v @param {Set<ArrayBuffer>} [out] */
export function buffersOf(v, out = new Set(), depth = 0) {
  if (!v || typeof v !== 'object' || depth > 6) return out;
  if (ArrayBuffer.isView(v)) { if (v.buffer instanceof ArrayBuffer) out.add(v.buffer); return out; }
  if (Array.isArray(v)) { for (const x of v) if (x && typeof x === 'object') buffersOf(x, out, depth + 1); return out; }
  for (const k in v) buffersOf(v[k], out, depth + 1);
  return out;
}
