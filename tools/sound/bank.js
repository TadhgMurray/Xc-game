// The start's samples (labs.js start) made in one go, a piece at a time: on a worker (bankWorker.js) before the gun, so the page has
// only to copy them into its buffers. Half a second of a fast machine's time, which on the page would be a race that hangs as it opens.
import * as M from './make.js';

export const SEED = 77, STEP = 0x6d2b79f5; // (rngOf's: how far its state moves with each number drawn)
export const scale = (/** @type {Float32Array} */ x, /** @type {number} */ k) => { for (let i = 0; i < x.length; i++) x[i] *= k; return x; };
/** eight footfalls on a surface, some heavier @param {string} k @param {M.Rnd} rnd */
export const footfalls = (k, rnd) => Array.from({ length: 8 }, () => scale(M.footfall(k, rnd), 0.8 + rnd() * 0.4));
/** a runner's breath out, heard from close by @param {M.Rnd} rnd */
export function breathOut(rnd) {
  const n = Math.floor(M.RATE * 0.5), mk = (f, q, v) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / n; x[i] = (rnd() * 2 - 1) * v * Math.min(1, t / 0.12) * (1 - t) ** 1.8; } return M.filter(x, 'bp', f, q); };
  const a = mk(720 + rnd() * 160, 2.2, 1.6), b = mk(1350, 3, 1.1), c = mk(2700, 2.4, 0.6), o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = (a[i] + b[i] + c[i]) * 0.55;
  return o;
}
export const breaths = (/** @type {M.Rnd} */ rnd) => Array.from({ length: 6 }, () => scale(breathOut(rnd), 0.55));
export const herdOf = (/** @type {string} */ k, /** @type {M.Rnd} */ rnd) => M.herd(k, rnd, { secs: 5, perSec: 420 });

/** @typedef {{ feet: Record<string, Float32Array[]>, herd: Record<string, Float32Array>, shot: any, blast: Float32Array, roar: any, clap: any, bells: Float32Array[], breaths: Float32Array[], seed: number }} Bank */
/** everything the start plays on a course with these surfaces @param {string[]} kinds @returns {Generator<void, Bank>} seed: for the
 * numbers drawn from here on */
export function* startBank(kinds) {
  let n = 0; const next = M.rngOf(SEED), rnd = () => { n++; return next(); }, feet = {}, herd = {};
  for (const k of kinds) { feet[k] = footfalls(k, rnd); yield; }
  const shot = M.gunshot(rnd), blast = M.whistle(rnd), shouts = []; yield;
  for (const k of M.SHOUT_KINDS) { for (const h of [0, 1, 0, 1]) shouts.push(M.shout(k, rnd, !!h)); yield; }
  const roar = M.roar(rnd, shouts, { secs: 7, voices: 90 }); yield;
  const clap = M.applause(rnd, 60, 6); yield;
  const bells = Array.from({ length: 4 }, () => M.cowbell(rnd)); yield;
  const breath = breaths(rnd); yield;
  for (const k of kinds) { herd[k] = herdOf(k, rnd); yield; }
  return { feet, herd, shot, blast, roar, clap, bells, breaths: breath, seed: (SEED + Math.imul(n, STEP)) >>> 0 };
}
/** the same from the worker; with no worker, here, between frames @param {string[]} kinds @returns {Promise<Bank>} */
export function bankOf(kinds) {
  return new Promise((ok, no) => {
    const here = () => { const G = startBank(kinds), step = () => { try { const r = G.next(); if (r.done) ok(r.value); else setTimeout(step, 0); } catch (e) { no(e); } }; step(); };
    try {
      const w = new Worker(new URL('./bankWorker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { w.terminate(); ok(e.data); }; w.onerror = () => { w.terminate(); here(); }; w.postMessage(kinds);
    } catch { here(); }
  });
}
