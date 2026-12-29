// One attempt as it is played, whatever the event: step(dt) in real seconds, press(), release(), draw(stage), and lane(): what is due, and in
// how many real seconds. Each event's own is in runway.js, over.js and ring.js.
import * as R from './rules.js';
import { FLAG, STAND } from './poses.js';

/** @typedef {import('./stage.js').Stage} Stage */
/** @typedef {import('./stage.js').Who} Who */
/** @typedef {import('./rules.js').Result} Result */
/** @typedef {import('./base.js').FieldKey} FieldKey */
/** @typedef {import('./bake.js').View} View */
/** @typedef {Who & { M: number, tired?: number }} Doer you, and a good mark for you */
/** @typedef {{ v: number, col: string, dir?: number, text: string }} Mark somebody's best so far, to be seen on the ground */
/** @typedef {{ ev: FieldKey, me: Doer, push: number, form: number, noise: import('./noise.js').Noise, marks?: Mark[], bar?: number, wind?: number, tier?: string, again?: Again, board?: number }} Try  bar: how high it is, m; again: one that has been taken; board: a triple jump's, from the sand */
/** an attempt seen again (again.js): what came of it, in place of what the timing gives @typedef {{ fix: (r: Result) => Result }} Again */
/** @typedef {{ t: number, w: number, k: 'tap' | 'press' | 'go', text: string, line?: boolean }} Due a moment on the strip: when, how wide it is, s. line: over it is a foul */
/** @typedef {{ due: Due[], bar: [number, number] | null, held: boolean }} Lane bar: held from, to */

const { max, min, PI } = Math;
export const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => max(a, min(b, v));
export const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;
export const smooth = (/** @type {number} */ t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const f2 = (/** @type {number} */ v) => v.toFixed(2);
export const deg = (/** @type {number} */ r) => (r * 180) / PI;
/** @type {Who} */
export const OFFICIAL = { look: { skin: '#d19a6e', hair: '#5b5148', shoe: '#22252e', hairStyle: 'short' }, kit: { primary: '#f1efe8', secondary: '#f1efe8', shorts: '#2b3350' }, h: 1.68 };
/** @type {Who} */
export const OFFICIAL2 = { ...OFFICIAL, look: { ...OFFICIAL.look, skin: '#8d5a3b', hair: '#1c1412' } };
/** a flag in an official's hand @param {string} col @returns {import('./figure.js').Hold} */
const flagHand = (col) => ({ hand: 1, draw: (x, q) => { const u = max(5, Math.round(q.k * 0.3)); x.fillStyle = '#e8e6dc'; x.fillRect(q.x - 1, q.y - u * 1.3, 2, u * 1.5); x.fillStyle = col; x.fillRect(q.x, q.y - u * 1.4, u * 1.4, u); } });
/** real seconds until something being done gets to a point: run on ahead, in small steps @template S @param {S} state @param {(s: S, dt: number) => void} step @param {(s: S) => boolean} there */
export function until(state, step, there) { const s = { ...state }; let t = 0; while (!there(s) && t < 14) { step(s, 1 / 90); t += 1 / 90; } return t; }

export class Act {
  /** @param {Try} o */
  constructor(o) {
    this.ev = o.ev; this.me = o.me; this.push = o.push; this.form = o.form; this.noise = o.noise; this.marks = o.marks ?? []; this.wind = o.wind ?? 0; this.tier = o.tier ?? 'pro'; this.bar = o.bar ?? 0; this.tired = o.me.tired ?? 0; /** @type {Again | null} */ this.again = o.again ?? null; /** how slowly time runs at the mark */ this.k = R.slowAt(o.push, this.tired);
    /** still standing there: the first tap starts them */ this.ready = !this.again; /** how fast it's being tapped, and the speed that has built, 0 to 1 */ this.eff = 0; this.build = this.again ? 0.93 : 0; this.side = -1; /** the two of them, down or not */ this.keys = [false, false]; /** how long one has been leaned on, s */ this.leaned = 0;
    this.t = 0; /** since this phase began, in real seconds */ this.since = 0; this.phase = 'run'; this.over = false; /** what was said of the last beat */ this.said = ''; this.blip = 0; this.held = false; /** where the picture's middle is @type {number | null} */ this.camx = null; /** cameras still to go off */ this.flashes = 0;
    /** what it came to, once it's known to everybody @type {Result | null} */ this.result = null;
    /** @type {{ al: number, ac: number, z: number, va: number, vc: number, vz: number, col: string, s: number }[]} */ this.dust = [];
    /** drawn over the picture, on the screen's own scale @type {((S: Stage) => void) | null} */ this.inset = null;
  }
  /** what came of it @param {Result} r */
  fix(r) { return this.again ? this.again.fix(r) : r; }
  /** one of the two tapped for speed: by turns, the same one again worth little @param {number} i 0 left, 1 right */
  tap(i) { this.keys[i] = true; if (this.phase !== 'run' || this.again) return; this.eff += (i === this.side ? 0.3 : 1) / (R.FULL * 0.35); this.side = i; this.ready = false; }
  /** @param {number} i */
  untap(i) { this.keys[i] = false; this.leaned = 0; }
  /** the speed the tapping has built, in real time. True while they still stand there @param {number} dt @param {boolean} live near enough to press: what they have is what they have */
  power(dt, live) {
    if (this.again) return false; if (this.ready) { this.ready = this.since < 8; return true; }
    this.leaned = this.keys[0] || this.keys[1] ? this.leaned + dt : 0; this.eff = min(1.08, this.eff * Math.exp(-dt / 0.35)); if (this.leaned > 0.3) this.eff = max(this.eff, 0.7);
    if (!live) this.build += (min(1, this.eff) - this.build) * (1 - Math.exp(-dt / 0.55)); return false;
  }
  /** no more of it: what it was worth */
  spend() { if (!this.again) this.form *= R.built(this.ev, this.build); }
  /** how fast it has them going, of their usual */
  pace() { return this.again ? 1 : 0.86 + 0.15 * this.build; }
  /** how it went, and whether they were quick enough */
  report() { return this.words() + (this.build < 0.72 ? ' Short of speed: tap faster.' : ''); }
  /** @param {string} phase */
  to(phase) { this.phase = phase; this.since = 0; }
  /** @param {number} dt */
  step(dt) { this.since += dt; this.blip = max(0, this.blip - dt * 3); }
  /** @returns {boolean} whether it counted */
  press() { return false; }
  release() { /* nothing to let go of */ }
  /** @param {Stage} _S */
  draw(_S) { /* each event's own */ }
  /** @returns {Lane | null} */
  lane() { return null; }
  /** a line on how it went */
  words() { return ''; }
  /** an official with a flag up once it's known: white, or red @param {Stage} S @param {number} al @param {number} ac @param {number} yaw */
  judge(S, al, ac, yaw) { const r = this.result, bad = !!r && (r.foul !== null || r.clear === false); S.person(r ? FLAG : STAND, { al, ac, z: 0, yaw, feet: true }, OFFICIAL, r ? { hold: flagHand(bad ? '#d6331f' : '#ffffff') } : {}); }
  /** the picture's middle, eased to @param {number} want @param {number} rate */
  look(want, rate) { this.camx = this.camx === null ? want : this.camx + (want - this.camx) * rate; return this.camx; }
  /** @param {number} dt @param {number} [g] */
  bits(dt, g = 7) { for (const d of this.dust) { d.vz -= g * dt; d.al += d.va * dt; d.ac += d.vc * dt; d.z += d.vz * dt; } this.dust = this.dust.filter((d) => d.z > 0); }
  /** @param {Stage} S */
  drawBits(S) { for (const d of this.dust) { const q = S.pt(d.al, d.ac, d.z); if (q) { S.fx.fillStyle = d.col; S.fx.fillRect(Math.round(q.x), Math.round(q.y), d.s, d.s); } } }
  /** what it came to, and the crowd's word for it @param {Result} r */
  settle(r) { this.result = r; const bad = r.foul !== null || r.clear === false; if (bad) this.noise.boo(); else this.noise.cheer(r.clear || r.mark >= this.me.M * 0.985 ? 1 : 0.5); this.flashes = bad ? 0 : 14; }
  /** those cameras, once @param {Stage} S */
  lights(S) { if (this.flashes) { S.flashes(this.flashes); this.flashes = 0; } }
  /** how a beat was hit, told @param {number} q @param {number} e */
  tell(q, e) { this.said = q > 0.8 ? 'Good' : 'Early'; if (q <= 0.8 && e > 0) this.said = 'Late'; this.blip = 1; }
}
