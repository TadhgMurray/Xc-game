// The picture of a finish for a shared result, made from the race that was just run: on the worker its view was drawn on, which has the course
// still, so the results page never waits for it; where there is none, on the page, a few milliseconds at a time. Kept by nobody: it is
// the panel's (sharePanel.js) for as long as that is open.

import { Scene } from '../render/scene.js';
import { shootFinish } from '../render/finishShot.js';
import { finishOf } from '../game/finishMoment.js';
import { borrowRested, dropRested, restedOf, restView, sized } from './aheadView.js';
import { FarView, farShot } from './viewHand.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {{ im: ImageBitmap | HTMLCanvasElement, arch: number[] | null }} Pic */

/** longer than this (ms) and it goes without */
const PATIENCE = 20000;
const nap = (/** @type {number} */ ms) => new Promise((r) => { setTimeout(r, ms); });

export class FinishCamera {
  /** @param {Race} race over @param {Runner} r who it is of @param {import('../game/replay.js').Tape | null} [tape] */
  constructor(race, r, tape = null) {
    this.real = race; this.at = finishOf(race, r, tape); this.i = race.runners.indexOf(r); this.closed = false;
    /** the race's own view, borrowed @type {FarView | null} */ this.lent = null;
    /** one made for this @type {FarView | Scene | null} */ this.own = null;
  }
  /** @param {{ w: number, h: number, low: number }} size @returns {Promise<Pic | null>} null: it couldn't be drawn */
  async take(size) {
    const until = performance.now() + PATIENCE;
    for (const how of [() => this.far(size, until), () => this.near(size, until)]) {
      try { const p = this.closed ? null : await how(); if (p) return p; } catch (e) { console.warn('finish picture', e); }
    }
    return null;
  }
  /** on a worker @param {{ w: number, h: number, low: number }} size @param {number} until */
  async far({ w, h, low }, until) {
    const race = /** @type {any} */ (this.at.race);
    if (!farShot(race)) return null;
    if (!this.lent && !this.own && restedOf(this.real) instanceof FarView) this.lent = /** @type {FarView} */ (borrowRested(this.real));
    if (this.lent?.gone) this.lent = null;
    if (!this.lent && !(this.own instanceof FarView && !this.own.gone)) { dropRested(); this.own = new FarView(race, { W: w, H: h, bar: low }); }
    const v = /** @type {FarView} */ (this.lent ?? this.own);
    while (!v.warm && !v.gone && !this.closed && performance.now() < until) await nap(30);
    if (!v.warm || v.gone || this.closed) return null;
    return Promise.race([v.shoot(race, this.i, w, h, low), nap(Math.max(0, until - performance.now())).then(() => null)]);
  }
  /** here @param {{ w: number, h: number, low: number }} size @param {number} until */
  async near({ w, h, low }, until) {
    this.letGo(); dropRested();
    const cv = document.createElement('canvas');
    sized(cv, w, h);
    const s = (this.own = new Scene(cv, { noPrewarm: true, res: 1 }));
    s.view = 'chase'; s.insetBottom = low; s.follow = this.at.r;
    s.setRace(this.at.race);
    while (!this.closed && performance.now() < until) {
      if (s.warmUp(8)) { const arch = shootFinish(s, /** @type {any} */ (this.at.r), low), im = document.createElement('canvas'); im.width = w; im.height = h; im.getContext('2d')?.drawImage(cv, 0, 0, w, h); return { im, arch: arch?.map((x) => Math.round((x * w) / cv.width)) ?? null }; }
      await nap(4);
    }
    return null;
  }
  letGo() { this.own?.dispose(); this.own = null; }
  /** the race's view back where it was, for its ceremony or the next race over that land */
  close() {
    this.closed = true; this.letGo();
    if (this.lent && !this.lent.gone && !restView(this.lent)) this.lent.dispose();
    this.lent = null;
  }
}
