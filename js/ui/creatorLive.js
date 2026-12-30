// The course being made, seen from the ground: one picture of it, in the box beside the map or over the whole page (creatorGround.js). It is made
// again when the drawing rests, a few milliseconds at a time, the old picture up till then; what changed since is drawn plainly over it (creatorStand.js).

import { RNG } from '../util.js';
import { raceDistance } from '../data/courses.js';
import { canRace } from '../game/ownCheck.js';
import { LAND } from '../game/ownCourse.js';
import { BASE_LEVEL, makeField, scoringFor } from '../game/fields.js';
import { lend, ownList, unlend } from '../game/ownStore.js';
import { Race } from '../sim/race.js';
import { EX } from '../render/chaseProps.js';
import { forgetOwn } from '../render/lidar.js';
import { Scene } from '../render/scene.js';
import { WalkCam, nearestS, onWay, sight } from '../render/walkCam.js';
import { holdAhead } from './aheadMeet.js';
import { dropRested, small } from './aheadView.js';
import { drawStand, under } from './creatorStand.js';
import { rayToLand } from './creatorTools.js';

/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** one made: the doc it was made from, and where that is in it (x = X k + ox, y = oy - Y k); over: let go of, its last picture still up
 * @typedef {{ scene: Scene, cv: HTMLCanvasElement, doc: OwnDoc, race: Race, id: string, k: number, ox: number, oy: number, over: boolean }} Made */
/** where the lens is: s m along the race, or x, y on the land looking to tx, ty. turn, tip: the head's own; up: how high (m)
 * @typedef {{ s?: number, x?: number, y?: number, tx?: number, ty?: number, turn?: number, tip?: number, up?: number }} Place */

/** the drawing has rested this long (ms) before the land is made again */ const REST = 600, REST_SMALL = 1400;
/** and of a frame it takes this much while something moves, or while nothing does (ms) */ const BIT = 7, BITS = 12;

/** a race on it with a few teams, for their tents and people: nobody runs it @param {OwnDoc} doc */
export function raceOn(doc, seed = 1) {
  const course = lend(doc), D = raceDistance(course, 'hsB'), f = makeField(new RNG(doc.seed), { divKey: 'hsB', nTeams: 4, level: BASE_LEVEL.hs });
  return new Race({ course, divKey: 'hsB', distance: D, entrants: f.entrants, teams: f.teams, playerIds: [], scoring: scoringFor('hs'), meetName: course.name, seed, weather: false }); // (a clear day, the same after every change)
}
/** all of it that is seen: its name is not @param {OwnDoc} d */
const looks = (d) => JSON.stringify({ ...d, name: '', names: [] });

export class LiveLand {
  /** so many frames still to draw: a new one's colors settle in its first few */ more = 0;
  /** called before each frame while the page wants them @type {((dt: number) => void) | null} */ step = null;
  /** @param {{ doc: () => OwnDoc, marks: () => import('./creatorStand.js').Marks, ready?: () => void }} o */
  constructor(o) {
    this.o = o; this.cam = new WalkCam(); /** @type {Made | null} */ this.now = null; /** @type {Made | null} */ this.next = null;
    /** @type {HTMLElement | null} */ this.host = null; this.seen = true; this.dirty = false; this.timer = 0; this.raf = 0; this.last = 0; this.closed = false; this.one = small(); this.made = '';
    /** @type {Place} */ this.place = { s: 0 }; 
    /** how long the last making took (ms), for the tools */ this.took = 0; this.from = 0;
    /** the next race, begun on, waits for this one */ this.resume = holdAhead();
    const over = (this.over = document.createElement('canvas')); over.className = 'cr-stand';
    this.eyeSight = typeof IntersectionObserver === 'function' ? new IntersectionObserver((L) => { if (this.host && !this.host.isConnected) { this.gone(); return; } const was = this.seen; this.seen = !!L.at(-1)?.isIntersecting; if (this.seen && !was) { this.want(0); this.draw(); } }) : null;
    this.sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.sized()) : null;
  }
  /** shown in this box from now on, all that is made kept @param {HTMLElement} host */
  put(host) {
    if (this.host) { this.eyeSight?.unobserve(this.host); this.sizes?.unobserve(this.host); }
    this.host = host; if (this.now) host.append(this.now.cv); host.append(this.over); if (this.next) this.hide(this.next.cv);
    this.seen = true; this.eyeSight?.observe(host); this.sizes?.observe(host); this.sized();
  }
  /** @param {HTMLCanvasElement} cv being made: in the box, for its size, and not seen */
  hide(cv) { cv.style.visibility = 'hidden'; this.host?.prepend(cv); }
  sized() {
    if (!this.host?.clientWidth) return;
    for (const m of [this.now, this.next]) if (m && !m.over) m.scene.resize();
    this.draw();
  }
  /** what is drawn has changed: made again once it rests @param {number} [rest] */
  want(rest = this.one ? REST_SMALL : REST) {
    clearTimeout(this.timer); this.draw();
    if (this.closed || (!this.next && this.made === looks(this.o.doc()))) return;
    if (this.next && this.made !== looks(this.o.doc())) { this.free(this.next); this.next = null; this.made = this.now ? looks(this.now.doc) : ''; }
    this.timer = window.setTimeout(() => this.begin(), rest);
  }
  begin() {
    const doc = this.o.doc();
    if (this.closed || !this.seen || document.hidden || !this.host?.clientWidth || this.next || looks(doc) === this.made || !canRace(doc)) return;
    /** @type {HTMLCanvasElement | undefined} */ let cv;
    try {
      dropRested();
      const race = raceOn(doc), P = race.plan.placed ?? { k: 1, ox: 0, oy: 0 };
      if (this.one && this.now && !this.now.over) { this.now.scene.dispose(); this.now.over = true; } // (two at once is more than a phone has room for: its last picture stays up)
      cv = document.createElement('canvas'); this.hide(cv);
      const scene = new Scene(cv, { noPrewarm: true });
      scene.setRace(race); scene.view = 'chase'; scene.staged = /** @type {any} */ (this.cam); scene.resize();
      this.next = { scene, cv, doc, race, id: race.course.id, k: (P.k * 100) / LAND, ox: P.ox, oy: P.oy, over: false }; this.made = looks(doc); this.from = performance.now();
    } catch (e) { console.warn('the view from the ground', e); cv?.remove(); this.made = looks(doc); }
    this.run();
  }
  /** a frame is wanted */
  draw() { this.dirty = true; this.run(); }
  run() { if (!this.raf && !this.closed) this.raf = requestAnimationFrame(this.tick); }
  /** @param {number} t */
  tick = (t) => {
    this.raf = 0;
    if (this.closed || !this.host?.isConnected) return;
    const dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000)); this.last = t;
    if (this.step) { this.step(dt); this.dirty = true; }
    if (this.next && this.seen) this.warm(this.next, this.step ? BIT : BITS);
    if (this.dirty && this.now && this.host.clientWidth) { this.dirty = false; this.frame(this.now, this.step || this.more ? dt : 0); if (this.more) { this.more--; this.dirty = true; } }
    if (this.step || (this.next && this.seen) || (this.dirty && this.now)) this.run();
  };
  /** @param {Made} m @param {number} ms */
  warm(m, ms) {
    const t0 = performance.now(); let ok;
    try { this.aim(m); do ok = m.scene.warmUp(ms); while (!ok && performance.now() - t0 < ms); if (!ok) return; this.frame(m, 0); } catch (e) { console.warn('the view from the ground', e); this.free(m); this.next = null; return; }
    const was = this.now;
    this.next = null; this.now = m; m.cv.style.visibility = ''; this.took = performance.now() - this.from;
    if (was) this.free(was);
    this.more = 8; this.dirty = true; this.o.ready?.();
  }
  /** @param {Made} m */
  free(m) {
    if (!m.over) m.scene.dispose();
    m.cv.remove(); m.cv.width = m.cv.height = 0;
    if (m.id !== this.now?.id && m.id !== this.next?.id && !ownList().some((k) => canRace(k.doc) && lend(k.doc).id === m.id)) { forgetOwn(m.id); unlend(m.id); }
  }
  /** the lens where it is asked to be @param {Made} m */
  aim(m) {
    const E = this.cam.eye, p = this.place, D = m.race.track.D;
    E.turn = p.turn ?? 0; E.tip = p.tip ?? 0.07; E.up = p.up ?? 2.6;
    if (p.x != null && p.y != null) { E.s = null; E.x = p.x * m.k + m.ox; E.y = m.oy - p.y * m.k; E.a = Math.atan2(-((p.ty ?? 0) - p.y), (p.tx ?? 0) - p.x); } else E.s = Math.min(D, Math.max(0, p.s ?? 0));
  }
  /** @param {Made} m @param {number} dt */
  frame(m, dt) {
    if (!m.over) { this.aim(m); m.scene.frame(dt); }
    if (m === this.now) this.stand(m);
  }
  /** what is new put over it, and what is picked marked @param {Made} m */
  stand(m) {
    const cv = this.over, host = /** @type {HTMLElement} */ (this.host), dpr = Math.min(2, window.devicePixelRatio || 1), W = host.clientWidth, H = host.clientHeight, x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const P = this.pic(); if (P) drawStand(x, this.o.doc(), m.doc, P, this.o.marks());
  }
  /** places of the doc's in the picture @returns {import('./creatorStand.js').Pic | null} */
  pic() {
    const m = this.now, v = m?.scene.chase; if (!m || !v?.ready) return null;
    const land = v.landFn();
    return { W: m.scene.W, H: m.scene.H, ex: EX, at: (x, y, h = 0) => { const X = x * m.k + m.ox, Y = m.oy - y * m.k, p = v.proj(X, Y, land(X, Y) + h); return p && p.d > 0.6 ? p : null; } };
  }
  /** the place on the land under a point of the picture @param {number} px @param {number} py @returns {{ x: number, y: number, d: number } | null} */
  ray(px, py) {
    const m = this.now, v = m?.scene.chase; if (!m || !v?.ready) return null;
    const [o, d] = sight(v, px, py), p = rayToLand(o, d, v.landFn()); if (!p) return null;
    const x = (p[0] - m.ox) / m.k, y = (m.oy - p[1]) / m.k;
    return x < 0 || y < 0 || x > LAND || y > LAND ? null : { x, y, d: Math.hypot(p[0] - o[0], p[1] - o[1]) };
  }
  /** what stands under it @param {number} px @param {number} py */
  hit(px, py) { const P = this.pic(); return P && under(this.o.doc(), P, px, py); }
  /** how far along the race a place of the doc's is @param {number} x @param {number} y */
  sNear(x, y) { const m = this.now, v = m?.scene.chase; return m && v?.ready ? nearestS(v, x * m.k + m.ox, m.oy - y * m.k) : 0; }
  /** where the lens is on the land, and which way it looks (radians, y south) */
  where() { const m = this.now, v = m?.scene.chase; return m && v?.cam ? { x: (v.cam.x - m.ox) / m.k, y: (m.oy - v.cam.y) / m.k, a: -v.yaw } : null; }
  /** which way the line goes there, as where() has it @param {number} s */
  wayAt(s) { const v = this.now?.scene.chase; return v?.ready ? -onWay(v, s)[3] : 0; }
  get D() { return this.now?.race.track.D ?? 0; }
  gone() {
    if (this.closed) return;
    this.closed = true; clearTimeout(this.timer); cancelAnimationFrame(this.raf); this.eyeSight?.disconnect(); this.sizes?.disconnect();
    for (const m of [this.next, this.now]) if (m) { this.next = this.next === m ? null : this.next; if (this.now === m) this.now = null; this.free(m); }
    this.resume();
  }
}
