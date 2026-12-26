// The sprite workers (js/spriteWorker.js) as the page sees them: started when a race first wants a sprite made ahead, each
// order to the one with the least to do. One that fails, or never answers, is let go and what it had is given back, to be
// asked for again or made on the page; the other carries on, and with none left the page makes every sprite itself.
//
// The runners and fans most likely wanted next are made there, off the page's thread, so a frame at speed (the crowd going
// by, each fan baked at size after size as the lens comes up on them) bakes less of its own. None where there are no workers
// or no canvas for one, nor with ?noworker, nor in a film (tools/film.cjs drives the page on its own clock; ?worker, or
// ?spriteworker for these alone, films with them all the same). What they make is taken only where the very sprite would
// have been baked here anyway, and what is drawn is the same: page and workers draw on the same kind of canvas (pixel.js
// rasterize; tests/spriteWorker.test.js).

import { openLot } from './spriteLot.js';

/** @typedef {{ px: Uint32Array, pp: Uint32Array, cut?: number[], canvas?: ImageBitmap, prof: Int16Array, cols: Uint32Array }} Made all of it but canvas only lent, in a buffer that goes
 * back to the worker once Done has had them (spriteLot.js); canvas: a side view's
 * runner, ready to be drawn, prof: its outline (PixelImage), and cols: its colors, 0xRRGGBB */
/** @typedef {(a: Made | null) => void} Done called once for each order: its pixels, or null if it couldn't be made there */
/** a worker, the orders not sent to it yet, those it has yet to send back, and since when (ms) and for how many frames it has had some and said nothing
 * back: buffers to go back to it with the next orders
 * @typedef {{ w: Worker, back: ArrayBuffer[], out: object[], jobs: (Done | null)[], free: number[], n: number, since: number, looks: number }} Hand */

const Q = typeof location !== 'undefined' ? location.search : '';
const CORES = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
// (nor on a machine of two or three cores: there the worker took its time from the page and the 3D picture)
const OFF = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || /[?&]noworker\b/.test(Q) || CORES < 4
  || (/[?&]film\b/.test(Q) && !/[?&](sprite)?worker\b/.test(Q));
/** how many: one; two only where the address asks for it (?twocrew=1) and there are 6 cores or more. A trial: with two
 * fewer sprites come late at 8x and up, but on a 4-core machine frame times were no better, and it holds some 90 MB more. To be on for
 * everyone it wants a speed report from a machine with the cores for it (the report says how many there are) */
const HANDS = CORES < 6 || !/[?&]twocrew=1\b/.test(Q) ? 1 : 2;
/** how many sprites each may have on order at once: as many as it makes in LEAD of the page's frames, so what is asked for is never
 * long out of date when it is made, but at least EACH and at most MOST. (It was always EACH: on a slow page, 20 frames a second, a worker
 * stood idle four fifths of the time while the page made what there had been no room to ask for) */
const EACH = 96, MOST = 400, LEAD = 2;
/** ms a sprite and ms a frame of late, smoothed */ let took = 0.36, frame = 17;
/** when the last frame was */ let lookedAt = 0;
/** @param {number} frame ms @param {number} took ms a sprite */
export const roomFor = (frame, took) => Math.max(EACH, Math.min(MOST, Math.round((LEAD * frame) / Math.max(took, 0.01))));
/** silent this long, and for this many of the page's frames, with orders waiting: it isn't going to answer. (Frames too: a
 * page left in the background draws none, and hears nothing.) */
const SILENT_MS = 8000, SILENT_FRAMES = 240;
/** @type {Hand[] | null} */ let crew = null;

/** the worker's script: as the page names it (the build gives it a version: scripts/build.mjs), else beside main.js */
function scriptUrl() {
  const el = typeof document !== 'undefined' ? document.getElementById('sprite-worker') : null;
  return new URL(el?.getAttribute('href') ?? 'js/spriteWorker.js', typeof document !== 'undefined' ? document.baseURI : location.href);
}
/** a worker let go, its orders given back @param {Hand} h @param {unknown} why */
function letGo(h, why) {
  if (!crew?.includes(h)) return;
  console.warn('sprite worker unavailable', why);
  crew = crew.filter((q) => q !== h);
  h.w.terminate();
  for (let id = 0; id < h.jobs.length; id++) taken(h, id)?.(null);
}
/** the one who asked for order id, no longer kept: the order's number goes to another. (In a Map, some twenty in and out a frame, what they
 * held stayed in memory long after: lately.js) @param {Hand} h @param {number} id */
function taken(h, id) {
  const done = h.jobs[id];
  if (done) { h.jobs[id] = null; h.free.push(id); h.n--; }
  return done;
}
/** @returns {Hand} */
function hire() {
  /** @type {Hand} */
  const h = { w: new Worker(scriptUrl(), { type: 'module' }), back: [], out: [], jobs: [], free: [], n: 0, since: 0, looks: 0 };
  h.w.onmessage = (e) => {
    h.since = Date.now(); h.looks = 0;
    const { buf, took: ms, pics } = e.data;
    let n = 0;
    openLot(buf, (i, id, a) => {
      const done = taken(h, id);
      n++;
      if (a && pics) /** @type {Made} */ (a).canvas = pics[i] ?? undefined;
      done?.(a);
    });
    if (ms >= 0 && n) took += (ms / n - took) * 0.1;
    h.back.push(buf);
  };
  h.w.onerror = (e) => letGo(h, e.message);
  return h;
}
/** how many are at work now, for the speed report */
export const crewSize = () => crew?.length ?? 0;
/** whether there are any, started the first time it's asked */
export function crewOn() {
  if (OFF) return false;
  if (!crew) {
    crew = [];
    try { while (crew.length < HANDS) crew.push(hire()); } catch (e) { console.warn('sprite worker unavailable', e); }
  }
  return crew.length > 0;
}
/** the most sprites to have on order at once */
export const crewRoom = () => roomFor(frame, took) * (crew?.length ?? 0);
/** once a frame: one that has stopped answering let go */
export function crewLook() {
  const now = Date.now(), d = now - lookedAt;
  lookedAt = now;
  if (d < 250) frame += (d - frame) * 0.1; // (longer: a pause, or a page that was in the background)
  for (const h of crew ?? []) {
    if (h.n && ++h.looks > SILENT_FRAMES && Date.now() - h.since > SILENT_MS) letGo(h, 'no answer');
  }
}
/** the orders since the last went, in one message: 600 a second of each went one by one at 8x, and the browser's handling of
 * a message is much the same however little is in it, a tenth of a slow laptop's time @param {Hand} h */
function post(h) {
  const Q = h.out, B = h.back;
  h.out = [];
  if (!crew?.includes(h)) return; // (let go since: given back already)
  if (B.length) { Q.unshift({ back: B }); h.back = []; }
  try { h.w.postMessage(Q, B); return; } catch { /* (something in one of them that can't be sent: each by itself, then) */ }
  for (const m of Q) {
    try { h.w.postMessage([m], 'back' in m ? B : []); }
    catch { taken(h, /** @type {{ id: number }} */ (m).id)?.(null); }
  }
}
/** a sprite asked of the one with the least to do, sent with whatever else is asked for now; false if it can't be @param {object} what
 * @param {Done} done */
export function crewMake(what, done) {
  if (!crewOn() || !crew) return false;
  const h = crew.reduce((a, b) => (b.n < a.n ? b : a)), id = h.free.pop() ?? h.jobs.length;
  if (h.out.push({ id, ...what }) === 1) queueMicrotask(() => post(h));
  if (!h.n) { h.since = Date.now(); h.looks = 0; }
  h.jobs[id] = done; h.n++;
  return true;
}
