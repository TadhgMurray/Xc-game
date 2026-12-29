// An interview at the finish, in the side view of the race just run (sideView.js): the same course, crowd, clock, light and weather,
// with the camera standing still past the line. You are there in what you raced in, a reporter holds a microphone out to you, someone
// films it, and those who finished around you stand about or are still coming in behind. Every person is the side view's own figure
// (pressPeople.js) in the same pixels as the land: the whole picture is drawn small and shown a whole number of times bigger.
//
// Two ways to look at it: 'wide', the finish with its arch and clock, and 'close', the same people at the same size in pixels, each
// of them bigger, up at the rope with the crowd behind.

import { hashStr, shade } from '../util.js';
import { headAt, headband } from './pixelPeople.js';
import { wearOf } from './clothes.js';
import { computePose, drawRunnerFigure, kitFor } from './runner.js';
import { drawStanding } from './pressPeople.js';
import { METAL } from './frontRunner.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./sceneTypes.js').SceneRunner} Runner */
/** @typedef {import('./pressPeople.js').Who} Who */
/** @typedef {import('./pressPeople.js').Stance} Stance */
/** @typedef {'wide' | 'close'} Look */
/** What the picture is drawn at: z: how many of the screen's pixels one of its own is across; w, h: its size; low: how much of its foot the panel covers; ppm: its pixels a meter;
 * at: what is in the middle, m past the line; foot: how high up the open part of the picture their feet are, 0 its foot
 * @typedef {{ z: number, w: number, h: number, low: number, ppm: number, at: number, foot: number }} Frame */
/** Someone there: s m past the line, dep m from the near rope, facing left (-1) or right
 * @typedef {{ id: string, s: number, dep: number, face: 1 | -1, who: Who, stance: Stance, slow?: number, low?: boolean }} Person */

/** a runner's height in the picture's own pixels, near enough what it is in the race's */
const TALL = 45;
/** where you stand past the line, m, and how far off the reporter is and the camera behind them */
const YOU = { wide: 6.1, close: 5.8 }, REPORTER = 1.13, CAMERA = 2.45;
const SKIN = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#e5b48f', '#5a3624'], HAIR = ['#2b1d14', '#3b2a1e', '#5a3b22', '#161616', '#8a5a2b', '#a8552c'];
const COATS = ['#d8c49a', '#c9ced6', '#e0d2b8', '#9db7cf', '#c79a3a'];
/** a stage's bits of chance, by the race @param {string} k */
const roll = (k) => (Math.imul(hashStr(k) ^ 0x5bd1e995, 0x2c1b3c6d) >>> 0) / 4294967296;
/** @template T @param {T[]} L @param {string} k @returns {T} */
const one = (L, k) => L[Math.floor(roll(k) * L.length)];

/**
 * The picture for a screen of W by H CSS pixels with a panel over the lowest `panel` of it.
 * @param {Look} look @param {{ W: number, H: number, dpr: number, panel: number }} o @returns {Frame}
 */
export function frameFor(look, { W, H, dpr, panel: over }) {
  const panel = Math.min(over, H * 0.7); // (a small screen on its side: some of it is under the panel)
  const wide = look === 'wide', open = H - panel, narrow = W < 640;
  // (as many of them as leave this many meters across, and them no more than so much of what is open)
  const across = [narrow ? 10.2 : 16.2, narrow ? 4.5 : 8.4][+!wide], most = wide ? 0.4 : 0.56, ppm = TALL / 1.75;
  const z = Math.max(1, Math.min(Math.round((W * dpr) / (across * ppm)), Math.floor((open * most * dpr) / TALL)));
  const w = Math.ceil((W * dpr) / z), h = Math.ceil((H * dpr) / z), y = YOU[look], m = w / ppm;
  // (wide: from just before the arch; close: the two of them, and the camera where there's room)
  const at = wide ? Math.max(m / 2 - (narrow ? 1.1 : 3.3), y + CAMERA + 0.75 - m / 2) : y + (m > 6 ? 0.9 : 0.62);
  return { z, w, h, low: Math.round((panel * dpr) / z), ppm, at, foot: wide ? 0.2 : 0.13 };
}

export class InterviewStage {
  /**
   * @param {Scene} scene in the side view, its race over @param {Runner} you
   * @param {{ look: Look, mood?: 'good' | 'bad' | 'plain', medal?: number | null, frame: Frame }} o medal: the place it is for
   */
  constructor(scene, you, { look, mood = 'plain', medal = null, frame }) {
    this.sc = scene; this.you = you; this.look = look; this.mood = mood; this.medal = medal; this.frame = frame;
    this.t = 0; /** who is talking @type {'ask' | 'answer' | 'wait'} */ this.talk = 'ask';
    /** more of a crowd by the rope (sideCrowd.js) */ this.crowd = look === 'close' ? 2.5 : 0.6;
    this.key = `${scene.race.cfg?.seed ?? 0}|${you.ath.last}`;
    /** the sprites made @type {Map<string, any>} */ this.made = new Map(); /** @type {unknown} */ this.pp = null;
    this.still = typeof window !== 'undefined' && 'matchMedia' in window && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.people = this.cast();
    this.runners = this.coming();
  }
  /** they stand on the course by the rope, or, on a track, on the grass inside it */
  get dep() { const { sc } = this, w = sc.track.widthAt(sc.track.D - 1); if (sc.course.track) return w + (this.look === 'close' ? 1.4 : 2.2); return this.look === 'close' ? w - 1.1 : Math.min(2.2, w * 0.4); }

  /** @param {Runner} r @returns {Who} */
  dress(r) { return { look: r.ath.look, kit: kitFor(r.team), wear: wearOf(this.sc.race, r), headband: headband(/** @type {any} */ (r)) }; }
  /** someone there to work: a jacket and long pants on the same figure @param {string} k @param {string} coat @param {string} hair @param {number} height @returns {Who} */
  worker(k, coat, hair, height) {
    const pants = one(['#2a2d33', '#343a48', '#4a4238'], k + 'p'), skin = one(SKIN, k + 's');
    return { coat: true, look: /** @type {any} */ ({ skin, hair: one(HAIR, k + 'h'), hairStyle: hair, height, shoe: '#24262c', sock: pants }),
      kit: { primary: coat, secondary: hair === 'cap' ? '#b5452f' : shade(coat, 0.3), shorts: shade(coat, -0.08), style: 'plain' },
      wear: { under: coat, tights: pants, sleeves: null, gloves: false, eyes: null, oil: false, code: 'press' } };
  }
  /** everyone who stands there @returns {Person[]} */
  cast() {
    const { sc, you, key, look, dep } = this, w = sc.track.widthAt(sc.track.D - 1), at = YOU[look], trk = !!sc.course.track, wet = !!sc.wet, m = METAL[this.medal ?? 0];
    const woman = roll(key + 'w') < 0.5, coat = wet ? '#d9a521' : one(COATS, key + 'c');
    /** @type {Person[]} */
    const L = [
      { id: 'you', s: at, dep, face: 1, stance: this.mood === 'good' ? 'tall' : 'hips', low: this.mood === 'bad', who: { ...this.dress(you), medal: m ? [m[0], m[1], '#1b4fa0'] : null } },
      { id: 'reporter', s: at + REPORTER, dep, face: -1, stance: 'hold', who: { ...this.worker(key + 'r', coat, one(woman ? ['long', 'pony', 'bun'] : ['short', 'buzz', 'short'], key + 'rh'), woman ? 1.67 : 1.78), paper: true } },
      { id: 'camera', s: at + CAMERA, dep: dep + 0.55, face: -1, stance: 'film', who: this.worker(key + 'v', '#7d8494', 'cap', 1.8) },
    ];
    // those who finished near you, a teammate first: behind you all, never in front, and nobody right behind the microphone
    const res = sc.race.results?.().map((/** @type {{ r: Runner }} */ x) => x.r).filter((/** @type {Runner} */ r) => r !== you && r.time != null) ?? [], i = Number(you.place) - 1;
    const near = [...res].sort((a, b) => Math.abs(Number(a.place) - 1 - i) - Math.abs(Number(b.place) - 1 - i)), mates = near.filter((r) => r.teamId === you.teamId), rest = near.filter((r) => r.teamId !== you.teamId);
    const order = [mates[0], rest[0], rest[1], mates[1], rest[2], rest[3], rest[4], rest[5]].filter(Boolean);
    const spots = look === 'close' ? [[-1.75, 0.15, 'knees'], [3.75, -0.1, 'hips'], [4.7, 0.2, 'knees'], [5.6, -0.2, 'tall'], [-3, 0.1, 'hips']]
      : [[-1.35, 0.7, 'knees'], [3.9, 1.6, 'hips'], [4.7, 2.6, 'knees'], [-0.75, 3, 'hips'], [5.5, 1.2, 'tall'], [2, 3.4, 'tall'], [6.3, 2.4, 'hips'], [3.2, 3.6, 'knees']];
    spots.forEach(([s, d, stance], j) => {
      const r = order[j]; if (!r) return;
      const deep = trk ? dep + Number(d) : Math.min(w - 0.6, dep + Number(d));
      L.push({ id: `r${j}`, s: at + Number(s), dep: deep, face: roll(`${key}f${j}`) < 0.35 ? -1 : 1, stance: /** @type {Stance} */ (stance), who: this.dress(r), slow: 0.8 + roll(`${key}b${j}`) * 0.5 });
    });
    return L;
  }
  /** and those still running in, one after another: who came home after you did. None in the close picture, where they'd be behind the lens, nor on a track, where they'd walk past in
   * front of you @returns {{ r: Runner, dep: number, from: number }[]} */
  coming() {
    const { sc, you } = this, w = sc.track.widthAt(sc.track.D - 1);
    if (this.look === 'close' || sc.course.track) return [];
    const after = (sc.race.results?.() ?? []).map((/** @type {{ r: Runner }} */ x) => x.r).filter((/** @type {Runner} */ r) => Number(r.place) > Number(you.place) + 6 && r.time != null).slice(0, 5);
    return after.map((/** @type {Runner} */ r, /** @type {number} */ i) => ({ r, dep: Math.min(w - 0.7, this.dep + 2.2 + ((i * 1.7) % 3)), from: 1.2 + i * 3.4 }));
  }
  /** whether the crowd leaves a gap here, m along the course: behind the microphone, or it was lost in their coats @param {number} s */
  gap(s) { const x = s - this.sc.track.D - YOU[this.look]; return x > 0.1 && x < REPORTER - 0.1; }

  // ---------------------------------------------------------------- the picture
  /** the scene looking at it: before its first frame, and after each change of size */
  aim() {
    const { sc, frame: f } = this;
    sc.view = 'side'; sc.follow = this.you; sc.zoom = sc.zoomTarget = 1;
    sc.fixedS = Math.round((sc.track.D + f.at) * f.ppm) / f.ppm;
    sc.snapCamera();
    // (how far up the picture they stand goes by how much of it is open, and the side view squeezes a wide course to fit: found in a few goes)
    const feet = (f.h - f.low) * (1 - f.foot), s = sc.track.D + YOU[this.look]; let open = f.h - f.low;
    const t = this.t; sc.exSnap = true;
    for (let i = 0; i < 8; i++) {
      sc.insetBottom = Math.round(f.h - open); sc.frame(0);
      const off = feet - sc.ly(s, this.dep); if (Math.abs(off) < 1) break;
      open += off;
    }
    this.t = t;
  }
  /** what `near` a scene is made with for these pixels a meter @param {number} base its own */
  static near(base, /** @type {Frame} */ f) { return f.ppm / base; }
  /** a figure's sprite, kept @param {string} key @param {number} k its pixels a meter @param {(g: Ctx, k: number) => void} draw */
  sprite(key, k, draw) {
    /** @type {any} */ const pp = this.sc.pp; if (!pp) return null;
    if (this.pp !== pp) { this.pp = pp; this.made.clear(); }
    const q = Math.round(k * 8) / 8, id = `${key}|${q}`; let s = this.made.get(id);
    if (!s) {
      const w = Math.ceil(q * 2.4) + 4, h = Math.ceil(q * 2.3) + 4;
      this.made.set(id, (s = pp.sprite([w, h, w >> 1, h - 3], (/** @type {Ctx} */ g, /** @type {number} */ X, /** @type {number} */ Y) => { g.translate(X, Y); g.scale(q, -q); draw(g, q); }, { ss: 3, cover: 3 }))); s.k = q;
    }
    return s;
  }
  /** what each of them is doing now @param {Person} p */
  now(p) {
    const slow = p.slow ?? 1, quick = p.id === 'you' ? 2.1 : 1.5, on = !this.still && (p.who.coat ? 0 : Math.sin(this.t * quick * slow * Math.PI + p.s * 3) > 0.1);
    /** @type {Stance} */ let stance = p.stance;
    if (p.id === 'reporter') stance = this.talk === 'ask' ? 'ask' : 'hold';
    if (p.id === 'you' && this.talk === 'answer') stance = 'talk';
    return { stance, now: { breath: on ? 1 : 0, hand: this.still ? 0 : Math.floor(this.t * 2.2) % 2, low: p.low && this.talk !== 'answer' } };
  }
  /** Everyone, far to near, in the side view's place for its runners. @param {Ctx} ctx @param {number} dt */
  draw(ctx, dt) {
    this.t += dt;
    const { sc } = this, { D } = sc.track;
    /** @type {{ dep: number, go: () => void }[]} */ const L = [];
    for (const p of this.people) L.push({ dep: p.dep, go: () => {
      const { stance, now } = this.now(p), k = sc.ppm * sc.depthScale(sc.vd(D, p.dep)), s = D + p.s;
      this.put(ctx, [sc.sx(s), sc.ly(s, p.dep), k], this.sprite(`${p.id}|${stance}|${now.breath}${stance === 'talk' ? now.hand : ''}${now.low ? 'l' : ''}`, k * sc.dpr, (g, q) => { g.scale(p.face, 1); drawStanding(g, { ...p.who, head: headAt(q) }, stance, now, 1 / q); }), p.stance === 'knees' ? 0.24 * p.face : 0.02);
    } });
    for (const c of this.still ? [] : this.runners) {
      const at = this.along(c.from); if (!at) continue;
      L.push({ dep: c.dep, go: () => {
        const k = sc.ppm * sc.depthScale(sc.vd(D, c.dep)), s = D + at.s, fr = Math.floor(at.phase * 8) % 8, { look } = c.r.ath, wear = wearOf(sc.race, c.r);
        this.put(ctx, [sc.sx(s), sc.ly(s, c.dep), k], this.sprite(`c${c.r.idx ?? c.from}|${at.walk}|${fr}`, k * sc.dpr, (g, q) => drawRunnerFigure(g, computePose(((fr + 0.5) / 8) * Math.PI * 2, { height: look.height, gait: look.gait, arm: look.arm, intensity: 1, lean: at.walk ? 0.05 : 0.14, bonk: false, walk: at.walk }), look, kitFor(c.r.team), { wear, phase: 0, head: headAt(q), px: 1 / q, headband: headband(/** @type {any} */ (c.r)) })), 0);
      } });
    }
    L.sort((a, b) => b.dep - a.dep);
    for (const x of L) x.go();
  }
  /** a sprite and its shadow, as the race's runners have @param {Ctx} ctx @param {number[]} at @param {any} spr @param {number} over how far to the front the middle of them is, m */
  put(ctx, [x, y, k], spr, over) {
    const { sc } = this;
    ctx.fillStyle = `rgba(15,20,10,${sc.course.weather === 'clear' && !sc.wet ? 0.26 : 0.14})`; ctx.beginPath();
    ctx.ellipse(x + (over - sc.sunDir * 0.22) * k, y, 0.46 * k, 0.09 * k, 0, 0, Math.PI * 2); ctx.fill();
    if (spr) sc.pp?.put(ctx, spr, x, y);
  }
  /** where someone who comes in `from` seconds in is by now, m past the line: over it at a run, then walking on out of the picture; again after a while @param {number} from */
  along(from) {
    const { w, ppm, at } = this.frame, left = at - w / ppm / 2 - 1, right = at + w / ppm / 2 + 1, run = 4.6, walk = 1.5, t = (this.t - from) % 26; if (t < 0) return null;
    const stop = 3.5, t1 = (stop - left) / run;
    if (t < t1) return { s: left + run * t, phase: (t * (0.55 + run * 0.18)) % 1, walk: false };
    const s = stop + walk * (t - t1); return s > right ? null : { s, phase: (t * 0.9) % 1, walk: true };
  }
}
