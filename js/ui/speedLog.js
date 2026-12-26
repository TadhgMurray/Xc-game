// The last ten seconds of a race, frame by frame, for the speed report (speedReport.js): how long each frame took, how much
// of it was the page's own work, and what that work was. Kept all race long, so nothing here may cost anything to
// speak of: fixed arrays, nothing made per frame, nothing waited on.
import { GpuTimer } from './gpuTimer.js';

/** frames told of, and one more: the one still going */
export const LAST = 600;
const ROWS = LAST + 1;
/** a gap longer than this (ms) is a tab left and come back to, not a frame */
export const AWAY = 3000;
/** a frame this long (ms) has the heap looked at after it; else every sixteenth does (the browser makes an object a look) */
const LOOK = 24;
const LONG = 64;
/** a frame this long (ms), and FAR times the usual one, is a freeze: told of however long ago in the race it was, the first MOST of them */
export const FREEZE = 60;
export const FAR = 3;
const MOST = 40;

/** a freeze, its parts in ms; size and was: the picture's in it and in the frame before (the panel below it can grow)
 * @typedef {{ at: number, gap: number, sim: number, draw: number, hud: number, clock: number, dist: number, speed: number,
 *   made: number, madeMs: number, gc: boolean, drop: number, size: string, was: string, usual: number, what: string }} Freeze */
/** What a frame's numbers are read from: a Scene, as much of it as is used. @typedef {{
 *   pp: { n: number, bt: number, shown: number } | null,
 *   gq: { gl: unknown, lost: boolean } | null, oneWay?: string, W?: number, H?: number, insetBottom?: number,
 *   chase: { glv?: { gl: WebGL2RenderingContext, copies: number, flushes: number, softGL: boolean, lost: boolean } | null } | null }} Seen */

const f32 = () => new Float32Array(ROWS);

export class SpeedLog {
  constructor() {
    /** frames finished; the one going is row n */ this.n = 0;
    this.open = false; this.t = 0;
    /** when each began, on performance.now's clock */ this.at = new Float64Array(ROWS);
    this.gap = f32(); this.sim = f32(); this.draw = f32(); this.hud = f32();
    /** the race clock (s), how far the runner in view had gone (m), the race's speed */
    this.clock = f32(); this.dist = f32(); this.speed = f32();
    /** sprites made in the frame, and the ms that took; people drawn */
    this.made = f32(); this.madeMs = f32(); this.people = f32();
    /** copies of the 3D picture onto the 2D canvas, the whole one and each part after it, and flushes of its sprites */
    this.copies = f32(); this.flushes = f32();
    /** with ?onegl=1, how each was put together: 'one', or why not in the one context (Scene.oneGo); else ''
     * @type {string[]} */ this.way = Array(ROWS).fill('');
    /** GPU ms: the 3D picture, the palette pass (NaN: not timed) */ this.gpu3 = f32(); this.gpuP = f32();
    /** garbage collected in it, and the MB the heap fell */ this.gc = new Uint8Array(ROWS); this.drop = f32();
    this.copy0 = 0; this.flush0 = 0;
    // long tasks and long frames, as the browser reports them (few: only ones over 50 ms)
    this.longN = 0; this.longAt = new Float64Array(LONG); this.longMs = new Float32Array(LONG);
    this.loafN = 0; this.loafAt = new Float64Array(LONG); this.loafMs = new Float32Array(LONG);
    /** the ms of a long frame from its styles and layout on */ this.loafStyle = new Float32Array(LONG);
    /** @type {string[]} what ran longest in it */ this.loafWhat = Array(LONG).fill('');
    /** @type {Freeze[]} the whole race's */ this.freezes = []; this.freezeN = 0;
    /** the usual frame (ms), a running mean */ this.usual = 0;
    /** the picture's size, a frame */ this.wide = f32(); this.tall = f32();
    /** @type {PerformanceObserver[]} */ this.obs = [];
    /** @type {{ usedJSHeapSize: number } | null} */
    const m = /** @type {any} */ (globalThis.performance)?.memory ?? null;
    this.hasHeap = !!m; this.heap = m ? m.usedJSHeapSize : 0; this.heapMoves = 0;
    this.timer = new GpuTimer(this);
    /** @type {FinalizationRegistry<number> | null} */ this.reg = null;
    this.dead = false;
  }
  /** the browser's own reports listened for: long tasks, long frames, garbage collected */
  listen() {
    const seen = globalThis.PerformanceObserver?.supportedEntryTypes ?? [];
    /** @param {string} type @param {(e: any) => void} f */
    const on = (type, f) => {
      if (!seen.includes(type)) return;
      try {
        const o = new PerformanceObserver((l) => { for (const e of l.getEntries()) f(e); });
        o.observe({ type }); this.obs.push(o);
      } catch { /* not here after all */ }
    };
    on('longtask', (e) => this.long(e.startTime, e.duration));
    on('long-animation-frame', (e) => {
      const k = this.loafN++ % LONG, s = [...(e.scripts ?? [])].sort((a, b) => b.duration - a.duration)[0];
      this.loafAt[k] = e.startTime; this.loafMs[k] = e.duration;
      this.loafStyle[k] = e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0;
      this.loafWhat[k] = s ? `${s.invoker ?? s.invokerType} ${s.sourceFunctionName ?? ''}`.trim().slice(0, 60) + ` ${Math.round(s.duration)} ms` : '';
      const z = this.freezes[this.freezes.length - 1];
      if (z && !z.what) z.what = this.said(z.at, z.gap);
    });
    // a small thing let go of at once: the browser says when it has been collected, soon after, and then another one
    if (typeof FinalizationRegistry === 'function') {
      this.reg = new FinalizationRegistry(() => { if (this.dead) return; this.gc[this.n % ROWS] = 1; this.bait(); });
      this.bait();
    }
  }
  bait() { this.reg?.register({}, 0); }
  /** @param {number} at @param {number} ms */
  long(at, ms) { const k = this.longN++ % LONG; this.longAt[k] = at; this.longMs[k] = ms; }
  dispose() { this.dead = true; for (const o of this.obs) o.disconnect(); this.obs.length = 0; this.reg = null; this.timer.dispose(); }
  /** the race stopped (paused, over): the frame going is left out, its end unknown */
  stop() { this.open = false; }
  /** a frame begins, and so the one before ends @param {number} now the frame's own time (ms)
   * @param {readonly Seen[]} scenes */
  start(now, scenes) {
    const p = this.n % ROWS;
    if (!this.open) this.base(scenes);
    if (this.open) {
      const g = now - this.at[p];
      if (g > 0 && g < AWAY) {
        this.gap[p] = g;
        if (this.hasHeap && (g > LOOK || !(this.n & 15))) {
          const h = /** @type {any} */ (performance).memory.usedJSHeapSize, d = this.heap - h;
          if (d !== 0) this.heapMoves++;
          this.drop[p] = d > 0 ? d / 1048576 : 0; this.heap = h;
        }
        if (g > FREEZE && this.usual > 0 && g > FAR * this.usual) this.froze(p);
        this.usual = this.usual > 0 ? this.usual + (Math.min(g, FAR * this.usual) - this.usual) * 0.05 : g;
        this.n++;
      }
    }
    const k = this.n % ROWS;
    this.open = true; this.at[k] = now;
    this.gc[k] = 0; this.drop[k] = 0; this.gpu3[k] = NaN; this.gpuP[k] = NaN;
    this.t = performance.now();
  }
  /** row p was a freeze: kept @param {number} p */
  froze(p) {
    if (this.freezeN++ >= MOST) return;
    const size = (/** @type {number} */ k) => `${this.wide[k]}x${this.tall[k]}`;
    this.freezes.push({ at: this.at[p], gap: this.gap[p], sim: this.sim[p], draw: this.draw[p], hud: this.hud[p], clock: this.clock[p], dist: this.dist[p], speed: this.speed[p],
      made: this.made[p], madeMs: this.madeMs[p], gc: !!this.gc[p] || this.drop[p] > 1, drop: this.drop[p], size: size(p), was: this.n ? size((p + ROWS - 1) % ROWS) : size(p),
      usual: this.usual, what: this.said(this.at[p], this.gap[p]) });
  }
  /** what the browser says ran longest in a frame, if it has said (before the next one begins, or a little after)
   * @param {number} at @param {number} ms */
  said(at, ms) {
    for (let i = 0; i < Math.min(this.loafN, LONG); i++) if (this.loafAt[i] < at + ms && this.loafAt[i] + this.loafMs[i] > at && this.loafMs[i] > ms / 2) return this.loafWhat[i];
    return '';
  }
  /** the copies and flushes made while no frame was kept (the view warming, a pause) are no frame's
   * @param {readonly Seen[]} scenes */
  base(scenes) {
    this.copy0 = 0; this.flush0 = 0;
    for (let i = 0; i < scenes.length; i++) { const g = scenes[i].chase?.glv; if (g) { this.copy0 += g.copies; this.flush0 += g.flushes; } }
  }
  /** a part of the frame done @param {Float32Array} col */
  mark(col) { if (this.open) { const t = performance.now(); col[this.n % ROWS] = t - this.t; this.t = t; } }
  /** the frame drawn: where the race was, and what the views made and copied
   * @param {number} clock @param {number} dist @param {number} speed @param {readonly Seen[]} scenes */
  note(clock, dist, speed, scenes) {
    if (!this.open) return;
    const k = this.n % ROWS;
    let made = 0, ms = 0, people = 0, copies = 0, flushes = 0;
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i], pp = s.pp, g = s.chase?.glv;
      if (pp) { made += pp.n; ms += pp.bt; people += pp.shown; }
      if (g) { copies += g.copies; flushes += g.flushes; }
    }
    this.clock[k] = clock; this.dist[k] = dist; this.speed[k] = speed;
    const s0 = scenes[0]; this.wide[k] = s0.W ?? 0; this.tall[k] = (s0.H ?? 0) - (s0.insetBottom ?? 0);
    this.way[k] = s0.oneWay ?? '';
    this.made[k] = made; this.madeMs[k] = ms; this.people[k] = people;
    // (counted from the view's making: a view made again starts over)
    this.copies[k] = Math.max(0, copies - this.copy0); this.flushes[k] = Math.max(0, flushes - this.flush0);
    this.copy0 = copies; this.flush0 = flushes;
  }
  /** the rows of the frames finished, oldest first */
  rows() { const c = Math.min(this.n, LAST); return Array.from({ length: c }, (_, i) => (this.n - c + i) % ROWS); }
}
