// An interview at the finish, in the side view of the race just run (sideView.js): the same course, crowd, clock, light and weather,
// with the camera standing still past the line, up at the rope. You are there in what you raced in, a reporter holds a microphone out to
// you, someone films it, and those who finished around you stand about, the crowd or the far stand behind. Every person is the side view's own figure
// (pressPeople.js) in the same pixels as the land: the whole picture is drawn small and shown a whole number of times bigger.

import { hashStr, shade } from '../util.js';
import { headAt, headband } from './pixelPeople.js';
import { wearOf } from './clothes.js';
import { kitFor } from './runner.js';
import { TALL as LETTER, across, drawLetters, fitting } from './pixelLetters.js';
import { drawStanding } from './pressPeople.js';
import { METAL } from './frontRunner.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./sceneTypes.js').SceneRunner} Runner */
/** @typedef {import('./pressPeople.js').Who} Who */
/** @typedef {import('./pressPeople.js').Stance} Stance */
/** What the picture is drawn at: z: how many of the screen's pixels one of its own is across; w, h: its size; low: how much of its foot the panel covers; ppm: its pixels a meter;
 * at: what is in the middle, m past the line; foot: how high up the open part of the picture their feet are, 0 its foot
 * @typedef {{ z: number, w: number, h: number, low: number, ppm: number, at: number, foot: number }} Frame */
/** Someone there: s m past the line, dep m from the near rope, facing left (-1) or right
 * @typedef {{ id: string, s: number, dep: number, face: 1 | -1, who: Who, stance: Stance, slow?: number, low?: boolean }} Person */

/** a runner's height in the picture's own pixels, near enough what it is in the race's */
const TALL = 45;
/** where you stand past the line, m, and how far off the reporter is and the camera behind them */
const YOU = 5.8, REPORTER = 1.13, CAMERA = 2.45;
const SKIN = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#e5b48f', '#5a3624'], HAIR = ['#2b1d14', '#3b2a1e', '#5a3b22', '#161616', '#8a5a2b', '#a8552c'];
const COATS = ['#d8c49a', '#c9ced6', '#e0d2b8', '#9db7cf', '#c79a3a'];
/** a stage's bits of chance, by the race @param {string} k */
const roll = (k) => (Math.imul(hashStr(k) ^ 0x5bd1e995, 0x2c1b3c6d) >>> 0) / 4294967296;
/** @template T @param {T[]} L @param {string} k @returns {T} */
const one = (L, k) => L[Math.floor(roll(k) * L.length)];

/**
 * The picture for a screen of W by H CSS pixels with a panel over the lowest `panel` of it: you, the reporter, and the camera where there's room.
 * @param {{ W: number, H: number, dpr: number, panel: number }} o @returns {Frame}
 */
export function frameFor({ W, H, dpr, panel: over }) {
  const panel = Math.min(over, H * 0.7), open = H - panel; // (a small screen on its side: some of it is under the panel)
  // (as many of its pixels as leave this many meters across, and them no more than so much of what is open)
  const across = W < 640 ? 4.5 : 8.4, ppm = TALL / 1.75, z = Math.max(1, Math.min(Math.round((W * dpr) / (across * ppm)), Math.floor((open * 0.56 * dpr) / TALL)));
  const w = Math.ceil((W * dpr) / z), h = Math.ceil((H * dpr) / z);
  return { z, w, h, low: Math.round((panel * dpr) / z), ppm, at: YOU + (w / ppm > 6 ? 0.9 : 0.62), foot: 0.13 };
}

export class InterviewStage {
  /**
   * @param {Scene} scene in the side view, its race over @param {Runner} you
   * @param {{ mood?: 'good' | 'bad' | 'plain', medal?: number | null, frame: Frame }} o medal: the place it is for
   */
  constructor(scene, you, { mood = 'plain', medal = null, frame }) {
    this.sc = scene; this.you = you; this.mood = mood; this.medal = medal; this.frame = frame;
    this.t = 0; /** who is talking @type {'ask' | 'answer' | 'wait'} */ this.talk = 'ask';
    /** more of a crowd by the rope (sideCrowd.js) */ this.crowd = 2.5;
    this.key = `${scene.race.cfg?.seed ?? 0}|${you.ath.last}`;
    /** the sprites made @type {Map<string, any>} */ this.made = new Map(); /** @type {unknown} */ this.pp = null;
    this.still = typeof window !== 'undefined' && 'matchMedia' in window && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.people = this.cast();
  }
  /** they stand on the course by the rope, or, on a track, on the grass inside it */
  get dep() { const { sc } = this, w = sc.track.widthAt(sc.track.D - 1); return sc.course.track ? w + 1.4 : w - 1.1; }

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
    const { sc, you, key, dep } = this, w = sc.track.widthAt(sc.track.D - 1), at = YOU, trk = !!sc.course.track, wet = !!sc.wet, m = METAL[this.medal ?? 0];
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
    const order = [mates[0], rest[0], rest[1], mates[1], rest[2]].filter(Boolean);
    const spots = [[-1.75, 0.15, 'knees'], [3.75, -0.1, 'hips'], [4.7, 0.2, 'knees'], [5.6, -0.2, 'tall'], [-3, 0.1, 'hips']];
    spots.forEach(([s, d, stance], j) => {
      const r = order[j]; if (!r) return;
      const deep = trk ? dep + Number(d) : Math.min(w - 0.6, dep + Number(d));
      L.push({ id: `r${j}`, s: at + Number(s), dep: deep, face: roll(`${key}f${j}`) < 0.35 ? -1 : 1, stance: /** @type {Stance} */ (stance), who: this.dress(r), slow: 0.8 + roll(`${key}b${j}`) * 0.5 });
    });
    return L;
  }
  /** whether the crowd leaves a gap here, m along the course: behind you and the microphone, or it was lost in their coats @param {number} s */
  gap(s) { const x = s - this.sc.track.D - YOU; return x > -0.4 && x < REPORTER - 0.1; }

  // ---------------------------------------------------------------- the picture
  /** the scene looking at it: before its first frame, and after each change of size */
  aim() {
    const { sc, frame: f } = this;
    sc.view = 'side'; sc.follow = this.you; sc.zoom = sc.zoomTarget = 1;
    sc.fixedS = Math.round((sc.track.D + f.at) * f.ppm) / f.ppm;
    sc.snapCamera();
    // (how far up the picture they stand goes by how much of it is open, and the side view squeezes a wide course to fit: found in a few goes)
    const feet = (f.h - f.low) * (1 - f.foot), s = sc.track.D + YOU; let open = f.h - f.low;
    const t = this.t; sc.exSnap = true;
    for (let i = 0; i < 8; i++) {
      sc.insetBottom = Math.round(f.h - open); sc.frame(0);
      const off = feet - sc.ly(s, this.dep); if (Math.abs(off) < 1) break;
      open += off;
    }
    this.t = t;
  }
  /** at a track's night meet: the floodlights are on them and the grass */
  get lit() { return !!(this.sc.course.track && this.sc.light?.lamps); }
  /** where the far side of a track is, down the picture: its boards behind their heads and the stand over them (sideView.js) */
  get far() { const { frame: f } = this; return (f.h - f.low) * (1 - f.foot) - TALL * 0.9; }
  /** how high that stand is at least: over their heads */
  get stand() { return TALL * 0.95; }
  /** and from where on down it is as bright as the lights make it, of the whole page (lightOver.js) @returns {[number, number]} */
  get bright() { const { frame: f, far } = this; return [(far - TALL * 0.3) / f.h, (far - TALL * 0.17) / f.h]; }
  /** the stand and the sky past the lights, before anyone is drawn: they'd be as bright as who is in front of them @param {Ctx} ctx */
  dusk(ctx) {
    const { sc, far } = this, top = far - 6; sc.shining.masts.length = 0;
    ctx.fillStyle = 'rgba(16,20,44,0.5)'; ctx.fillRect(0, far - TALL * 0.3, sc.W, top - (far - TALL * 0.3));
  }
  /** the boards along the far side, lettered to be read this near @param {Ctx} ctx */
  boards(ctx) {
    const { sc } = this, y = Math.round(this.far) - 6, h = LETTER + 6, name = sc.course.name, says = [name, 'TRACK & FIELD', 'SPIKES', name, 'RADIO', 'PACE'], cols = ['#1f4e8c', '#b3202c', '#23262d'];
    for (let i = 0, x = -Math.floor(roll(this.key + 'x') * 30); x < sc.W; i++) {
      const col = cols[i % 3], text = fitting(says[i % says.length], 74), w = across(text) + 18;
      ctx.fillStyle = col; ctx.fillRect(x, y, w, h); ctx.fillStyle = shade(col, 0.25); ctx.fillRect(x, y, w, 1); ctx.fillStyle = shade(col, -0.35); ctx.fillRect(x + w - 1, y, 1, h);
      drawLetters(ctx, text, { x: x + 9, top: () => y + 3, col: '#f2f0e8', dpr: 1, k: 1 }); x += w;
    }
  }
  /** a leaf coming down: two of the picture's pixels, turning over @param {Ctx} ctx @param {number} x @param {number} y @param {{ c: string, l: number, h: number }} p */
  leaf(ctx, x, y, p) {
    const X = Math.round(x), Y = Math.round(y), way = p.h < 0.05 ? 0 : Math.floor(this.t * 3 + p.l * 5) % 4; ctx.fillStyle = p.c;
    if (way % 2 === 0) { ctx.fillRect(X, Y, 2, 1); return; }
    ctx.fillRect(X, Y, 1, 1); ctx.fillRect(X + 1, Y + (way === 1 ? 1 : -1), 1, 1);
  }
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
    if (this.lit) this.dusk(ctx);
    if (sc.course.track) this.boards(ctx);
    /** @type {{ dep: number, go: () => void }[]} */ const L = [];
    for (const p of this.people) L.push({ dep: p.dep, go: () => {
      const { stance, now } = this.now(p), k = sc.ppm * sc.depthScale(sc.vd(D, p.dep)), s = D + p.s;
      this.put(ctx, [sc.sx(s), sc.ly(s, p.dep), k], this.sprite(`${p.id}|${stance}|${now.breath}${stance === 'talk' ? now.hand : ''}${now.low ? 'l' : ''}`, k * sc.dpr, (g, q) => { g.scale(p.face, 1); drawStanding(g, { ...p.who, head: headAt(q) }, stance, now, 1 / q); }), p.stance === 'knees' ? 0.24 * p.face : 0.02);
    } });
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
}
