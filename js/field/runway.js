// The events with a run-up along the runway: long and triple jump, and what they share with the vault, the high jump and the javelin.
import * as R from './rules.js';
import { along, AT, blend, running, WAY } from './figure.js';
import { Act, clamp, mix, OFFICIAL2, smooth, until } from './act.js';
import { boardTo, PIT } from './dress.js';
import { sayMeters, sayShort } from './base.js';
import { JOY, LONG, SAD, STAND, TRIPLE } from './poses.js';

/** @typedef {import('./act.js').Stage} Stage */
/** @typedef {import('./act.js').Lane} Lane */
/** @typedef {import('./act.js').Result} Result */
/** @typedef {import('./figure.js').Pose} Pose */
/** @typedef {import('./figure.js').At} At */
const { max, min, PI, sin, cos, abs, floor, round, sqrt } = Math;
/** how fast they run up, by push, a share of their best */
const PACE = [0.965, 0.99, 1.01];

/** somebody running up to a mark */
/** the picture's middle while they run in: them near its left side, however narrow it is @param {Stage} S @param {import('./stage.js').Ground} g @param {number} gap */
export function runX(S, g, gap) { const me = g.pt(AT + gap, WAY, 0)?.x ?? 0, far = abs((g.pt(AT + gap - 3.6, WAY, 0)?.x ?? 0) - me); return me + min(far, S.W / 2 - 110); }
export class Runup extends Act {
  /** @param {import('./act.js').Try} o @param {{ from: number, ramp?: number, near?: [number, number], early?: number, late?: number, stride?: [number, number] }} r
   *  from: how far away they start, m; ramp: how long it takes to get going, s; near: where time slows, and over how far; early, late: how far before and after the mark a press is still one; stride: how long steps are, and how much longer they get */
  constructor(o, { from, ramp = 0.75, near = [7.5, 3.6], early = 3.4, late = 0.62, stride = [1.42, 0.72] }) {
    super(o); this.from = this.gap = from; this.ramp = ramp; this.near = near; this.early = early; this.late = late; this.stride = stride; this.v = R.runSpeed(o.ev, o.me.M) * PACE[o.push];
    /** where the press came: how far from the mark */ this.at = 0; this.angle = 0;
  }
  /** steps from the mark, longer as they go faster; the left foot lands on it @param {number} g */
  count(g) { return g / (this.stride[0] + this.stride[1] * smooth(1 - g / (this.from - 3))); }
  /** @param {number} t */
  speed(t) { return this.v * this.pace() * (0.3 + 0.7 * (1 - Math.exp(-t / this.ramp))); }
  /** @param {number} g */
  slow(g) { return mix(1, this.k, smooth((this.near[0] - g) / this.near[1])); }
  /** one step of the run; whether they have gone past it @param {number} dt */
  run(dt) {
    if (this.power(dt, this.gap < this.early)) return false;
    const g = dt * this.slow(this.gap), was = floor(this.count(this.gap)); this.t += g; this.gap -= this.speed(this.t) * g;
    const now = floor(this.count(max(0, this.gap))); if (now !== was && this.gap > 0) this.noise.step(1 - this.gap / this.from, now < 6);
    return this.gap < -this.late;
  }
  /** the press at the mark @param {string} phase */
  plant(phase) { if (this.phase !== 'run' || this.gap > this.early) return false; this.at = this.gap; this.spend(); this.to(phase); this.noise.plant(); return true; }
  /** how fast they get to the mark, in real seconds */
  arrive() { return this.speed(9) * this.k; }
  /** real seconds until the mark */
  left() {
    if (this.gap <= 0) return this.gap / this.arrive();
    return until({ gap: this.gap, t: this.t }, (s, d) => { const g = d * this.slow(s.gap); s.t += g; s.gap -= this.speed(s.t) * g; }, (s) => s.gap <= 0);
  }
  /** running, and how it blends into the press @param {Pose} plant @param {number} lean @param {number} [last] over how many meters */
  stride1(plant, lean, last = 2) {
    const c = this.gap > 0 ? this.count(this.gap) : this.gap / 2.1, hard = clamp(this.t / 1.1, 0, 1); if (this.ready) return STAND; const p = running(-c * PI, hard, lean + 18 * (1 - hard));
    return this.gap < last ? blend(p, plant, smooth((last - this.gap) / last) * 0.85) : p;
  }
  /** what comes of holding for an angle: the due moments from here @param {number} good @param {number} from how much of it has gone, s @returns {Lane} */
  angleLane(good, from) { const r = R.climbRate(this.ev, this.push); return { held: true, bar: [-from, good / r - from], due: [{ t: good / r - from, w: 3.6 / r, k: 'go', text: 'Let go' }] }; }
  /** a mark on the ground at the line, lit @param {Stage} S @param {number} al @param {number} ac */
  arrow(S, al, ac) {
    if (this.again) return;
    const b = S.pt(al, ac, 0), x = S.fx, p = 3 + round(2 + 2 * sin(S.t * 9)); if (!b) return; const X = round(b.x), Y = round(b.y) + p + 6;
    x.fillStyle = '#ffe45c'; for (let i = 0; i < 5; i++) x.fillRect(X - (4 - i), Y - i, (4 - i) * 2 + 1, 1); x.fillRect(X - 1, Y, 3, 5);
  }
  /** the way they, or what they throw, would go now @param {Stage} S @param {[number, number]} from along, and up @param {number} v how fast it is drawn @param {number} good the best angle */
  arc(S, [al, z], v, good) {
    if (this.again) return;
    const a = (this.angle * PI) / 180, ok = abs(this.angle - good) < 3.6, x = S.fx, floorY = S.pt(al, WAY, 0)?.y ?? 0; let col = this.angle < good ? '#ffffff' : '#ff7a4d'; if (ok) col = '#5dff6a'; x.fillStyle = col;
    for (let i = 1; i < 26; i++) { const t = i * 0.034, q = S.pt(al - v * cos(a) * t, WAY, z + v * sin(a) * t - 4.9 * t * t), u = ok ? 4 : 3; if (q && q.y < floorY) x.fillRect(round(q.x), round(q.y), u, u); }
  }
  /** the toe and the line, close up @param {Stage} S @param {string} [board] what it is painted with past the line */
  foot(S, board = '#3b7a3a') {
    const x = S.x, r = /** @type {Result} */ (this.result), w = 236, h = 104, X = S.tall ? (S.Wu - w) / 2 : S.Wu - w - 18, Y = S.tall ? 760 : 92, m = 150, line = X + 168, surf = S.g?.surf ?? '#a8452f', box = (/** @type {string} */ c, /** @type {[number, number, number, number]} */ [a, b, c1, d]) => { x.fillStyle = c; x.fillRect(a, b, c1, d); };
    box('#10152a', [X - 5, Y - 5, w + 10, h + 10]); box(surf, [X, Y, w, h]); box('rgba(0,0,0,.16)', [X, Y + 74, w, 30]); box('#fbfaf4', [line - 0.2 * m, Y + 62, 0.2 * m, 12]); box(board, [line, Y + 62, 22, 12]); box('#ffe45c', [line - 1, Y + 20, 3, 54]);
    const t = round(line - clamp(this.at, -0.35, 0.62) * m), { skin, shoe } = this.me.look; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    box('#10152a', [t - 47, Y + 35, 50, 29]); box('#10152a', [t - 45, Y + 10, 22, 30]); box(skin, [t - 42, Y, 16, 36]); box('#f1efe8', [t - 42, Y + 26, 16, 9]); box(shoe, [t - 44, Y + 38, 30, 18]); box(shoe, [t - 20, Y + 44, 20, 12]); box('#f4f2ea', [t - 44, Y + 56, 44, 5]); x.restore();
    let say = `${sayShort(this.at, this.tier)} behind`; if (r.foul) say = this.phase === 'through' ? 'Ran through' : `Over by ${sayShort(-this.at, this.tier)}`; x.textAlign = 'left'; S.text(say, X + 8, Y + 98, 24, r.foul ? '#ffb3a3' : '#fff');
  }
  /** what is said of the foot and the angle @param {number} good @param {string} [never] */
  told(good, never = 'You never pressed at the board.') {
    const r = /** @type {Result} */ (this.result); if (this.phase === 'through' || r.foul === 'Ran through') return never; if (r.foul) return `Your toe was ${sayShort(-this.at, this.tier)} over the line.`;
    const a = this.angle - good, near = this.at < 0.05; let say = 'A perfect angle.'; if (abs(a) >= 3.6) say = a < 0 ? 'A bit flat: hold longer.' : 'Too steep: let go sooner.'; return `${near ? 'Right on the line.' : `${sayShort(this.at, this.tier)} of it lost behind the line.`} ${say}`;
  }
}

/** Long jump: press at the board, hold for the angle, let go; and once more before the sand, to throw the legs out. */
export class Long extends Runup {
  /** @param {import('./act.js').Try} o @param {number} [board] from the board to the sand */
  constructor(o, board = PIT) {
    super(o, { from: 27 }); this.board = board; /** how long the last flight takes */ this.T = 1; /** @type {Result | null} */ this.r = null; /** where the sand was hit */ this.scar = NaN; this.scarred = false; /** where the last flight begins */ this.off = 0; this.shook = 0; /** how well the legs were thrown out, and how far that takes them, as it is seen @type {number | null} */ this.kicked = null; this.reach = 0;
  }
  /** @param {number} dt */
  step(dt) {
    super.step(dt); this.bits(dt * 0.7); const u = this.since;
    if (this.phase === 'run') { if (this.run(dt)) { this.at = this.gap; this.to('through'); this.settle({ foul: 'Ran through', mark: 0, full: 0, gap: this.gap }); } }
    else if (this.phase === 'hold') this.climb(dt);
    else if (this.phase === 'fly') { this.reach += ((this.r?.full ?? 0) - this.reach) * min(1, dt * 14); if (u >= this.T) this.land(); }
    else if (this.phase === 'through') { this.gap -= max(0, 6 - u * 6) * dt; this.over = u > 1.3; }
    else if (this.phase === 'sand') this.over = u > 1.7;
  }
  /** @param {number} dt */
  climb(dt) { this.angle = min(50, this.angle + R.climbRate(this.ev, this.push) * dt); if (this.angle >= 50) this.release(); }
  press() { return this.phase === 'fly' ? this.legs() : this.plant('hold'); }
  /** the legs thrown out in front, once, before the sand: what it saves of the mark */
  legs() {
    const e = this.since - this.T * R.LEGS; if (this.again || this.kicked !== null || !this.r || e < -0.3) return false;
    const q = R.beatOf(e); this.kicked = q; this.r = this.reached(this.r, (R.DRAG * q) / (1 - R.DRAG)); this.tell(q, e); this.noise.beat(1, q); return true;
  }
  /** a jump that came down a share further out, or shorter @param {Result} r @param {number} by @returns {Result} */
  reached(r, by) { const full = r.full * (1 + by); return { ...r, full, mark: r.foul ? 0 : Math.floor((full - max(0, this.at)) * 100 + 1e-6) / 100 }; }
  release() { if (this.phase === 'hold') this.leave(R.longJump(this.me.M, { push: this.push, gap: this.at, angle: this.angle, form: this.form, wind: this.wind }), AT + this.at); }
  /** into the air for the last time @param {Result} r @param {number} from */
  leave(r, from) { this.r = this.fix(this.reached(r, -R.DRAG)); this.reach = this.r.full; this.off = from; this.T = 0.98 + (this.angle - R.ANGLE) * 0.008; this.to('fly'); this.noise.whoosh(); }
  land() {
    const r = /** @type {Result} */ (this.r), X = AT + this.at - r.full; this.to('sand'); this.noise.sand(); this.settle(r); this.shook = 0.7; this.scar = X;
    for (let i = 0; i < 90; i++) { const a = Math.random() * 7, q = Math.random(); this.dust.push({ al: X + 0.1 - q * 0.3, ac: WAY + sin(a) * 0.3, z: 0.05, va: -1.8 * q - 0.6 + cos(a) * 1.3, vc: sin(a) * 1.4, vz: 1 + Math.random() * 3, col: ['#e2cc98', '#d9c08e', '#bfa468'][i % 3], s: i % 4 ? 2 : 3 }); }
  }
  /** where the picture looks, along */
  mid() {
    if (this.phase === 'run') return AT + this.gap - 3.6; if (this.phase === 'through') return AT - 2;
    const back = Number.isNaN(this.scar) ? AT - this.me.M + 2.4 : this.scar + 2.4; return this.phase === 'sand' ? min(AT - 2, back) : mix(AT - 1.4, min(AT - 2, back), smooth(this.since / this.T));
  }
  /** @param {Stage} S */
  draw(S) {
    const g = S.ground('side'), want = this.phase === 'run' ? runX(S, g, this.gap) : g.pt(this.mid(), WAY, 0)?.x ?? 0; S.begin(g, this.look(want, this.phase === 'run' ? 1 : 0.09)); this.lights(S); if (this.shook) { S.shake = this.shook; this.shook = 0; }
    if (!Number.isNaN(this.scar) && !this.scarred) this.dig(g);
    for (const m of this.marks) if (m.v > this.board) S.flag(AT - m.v, WAY - 1.7, m.col, 1.25, m.text);
    this.judge(S, AT + 1.5, WAY - 2.2, PI * 0.75); S.person(STAND, { al: AT - this.board - 3.2, ac: WAY - 2.7, z: 0, yaw: PI * 0.45, feet: true }, OFFICIAL2);
    if (this.phase === 'run' || this.phase === 'hold') this.arrow(S, AT + 0.1, WAY + 0.8);
    const [pose, at] = this.shape(); if (this.phase === 'hold') this.arc(S, [at.al, 1.05], 9.2, R.ANGLE);
    S.person(pose, at, this.me, { flat: 0.16 }); this.drawBits(S);
    if (this.phase === 'sand' && !this.r?.foul && this.since > 0.35) this.tape(S);
    if (this.result) this.inset = (/** @type {Stage} */ s) => this.foot(s);
  }
  /** the hole in the sand @param {import('./stage.js').Ground} g */
  dig(g) { this.scarred = true; for (let i = 0; i < 260; i++) { const a = Math.random() * 7, q = sqrt(Math.random()), p = g.pt(this.scar + 0.35 + cos(a) * q * 0.62, WAY + sin(a) * q * 0.42, 0); if (p) g.dot(p.x / 2, p.y / 2, q < 0.72 ? [170, 142, 92] : [238, 220, 176], 0.8); } }
  /** @param {Stage} S */
  tape(S) { const e = AT - (this.r?.mark ?? 0), q = smooth((this.since - 0.35) * 2.6), z = 0.03; S.bar([AT, WAY + 0.9, z], [mix(AT, e, q), WAY + 0.9, z], 0.05, '#ffe45c'); if (q > 0.98) S.bar([e, WAY + 0.5, z], [e, WAY + 1.3, z], 0.05, '#ffe45c'); }
  /** how they are, and where @returns {[Pose, At]} */
  shape() {
    const u = this.since, at = { al: AT + this.gap + 0.36, ac: WAY, z: 0, yaw: PI, feet: true };
    if (this.phase === 'run') return [this.stride1(LONG.plant, 6), at];
    if (this.phase === 'through') return [blend(running(this.gap * 1.5, max(0, 1 - u), 2), SAD, smooth(u * 1.4 - 0.5)), at];
    if (this.phase === 'hold') { at.al = AT + this.at + 0.36 - min(0.3, u * 0.5); return [blend(LONG.plant, LONG.drive, smooth(u * 2.4)), at]; }
    return this.last(LONG.drive);
  }
  /** the last flight, and down @param {Pose} drive @returns {[Pose, At]} */
  last(drive) {
    const u = this.since, r = /** @type {Result} */ (this.r), end = AT + this.at - (this.phase === 'fly' ? this.reach : r.full), at = { al: 0, ac: WAY, z: 0, yaw: PI, feet: false };
    if (this.phase === 'fly') { const q = u / this.T, h = 0.16 + 0.0145 * this.angle; at.al = mix(this.off + 0.06, end + 0.66, q); at.z = mix(0.98, 0.4, q * q) + 4 * h * q * (1 - q); const late = !this.again && this.kicked === null, p = late ? along([[0, drive], [0.32, LONG.hang], [0.72, LONG.hang], [1, LONG.land]], q) : along([[0, drive], [0.32, LONG.hang], [0.5, LONG.hang], [0.84, LONG.reach], [1, LONG.land]], q); return [p, at]; }
    const q = smooth(u * 4); at.al = end + mix(0.66, 0.12, q); at.z = mix(0.4, 0.24, q); if (u <= 0.95) return [blend(LONG.land, LONG.sit, q), at];
    const w = smooth((u - 0.95) * 3); at.feet = w > 0.5; at.z = w > 0.5 ? 0 : 0.4; at.al = end - 0.3; return [blend(LONG.sit, r.foul ? SAD : JOY, w), at];
  }
  /** @returns {Lane | null} */
  lane() {
    if (this.phase === 'hold') return this.angleLane(R.ANGLE, this.since); if (this.phase === 'fly') return this.legsLane(); if (this.phase !== 'run') return null;
    const t = this.left(), w = 0.1 / this.arrive(), d = R.ANGLE / R.climbRate(this.ev, this.push); return { held: false, bar: [t - w, t - w + d], due: [{ t: t - w, w, k: 'press', text: 'Press', line: true }, { t: t - w + d, w: 3.6 / R.climbRate(this.ev, this.push), k: 'go', text: 'Let go' }] };
  }
  /** the press in the air @returns {Lane | null} */
  legsLane() { if (this.kicked !== null || this.again) return null; const t = this.T * R.LEGS - this.since; return t < -0.12 ? null : { held: false, bar: null, due: [{ t, w: 0.03, k: 'tap', text: 'Legs' }] }; }
  words() {
    const r = /** @type {Result} */ (this.result), up = this.phase !== 'through' && !this.again, gone = r.foul && this.phase !== 'through' ? ` It would have been ${sayMeters(r.full, this.tier)}.` : '';
    let legs = ''; if (up && r.foul !== 'Ran through' && (this.kicked ?? 0) < 0.55) legs = this.kicked === null ? ' Your legs dropped early: press in the air to throw them out.' : ' Your legs went out at the wrong moment.'; return this.told(R.ANGLE) + gone + legs;
  }
}

/** how long the hop and the step are in the air, s @type {[number, number]} */
export const AIR = [0.5, 0.42];
/** Triple jump: press at the board, press as the hop lands, press and hold as the step lands, let go. */
export class Triple extends Long {
  /** @param {import('./act.js').Try} o */
  constructor(o) { super(o, o.board ?? boardTo(o.me.M)); /** which of the hop and the step this is */ this.leg = 0; /** how long it has been in the air */ this.air = 0; 
    /** how well each was landed @type {number[]} */ this.q = [];
    /** the press came before the foot did */ this.set = false; }
  /** how quickly the air goes by: at the mark's own pace near the ground @param {number} air */
  rate(air) { return mix(max(this.k, 0.7), this.k, smooth((air - AIR[this.leg] + 0.3) / 0.15)); }
  press() {
    if (this.phase === 'run') return this.plant('air'); if (this.phase === 'fly') return this.legs(); if (this.phase !== 'air' || this.q.length > this.leg) return false;
    const e = this.air - AIR[this.leg]; if (e < -0.2) return false; this.beat(e); if (this.leg === 1) { this.set = this.held = true; if (e >= 0) this.stand(); } return true;
  }
  /** @param {number} e how far off the landing it was, s */
  beat(e) { const q = R.beatOf(e); this.q.push(q); this.tell(q, e); this.noise.beat(this.leg, q); }
  /** down from the step, on one leg: the angle comes up while the button's held */
  stand() { this.to('hold'); this.noise.plant(); this.angle = 0; if (!this.held) this.angle = 8; if (!this.held) this.release(); }
  release() { this.held = false; if (this.phase !== 'hold') return; const { at: gap, q, angle } = this; this.leave(R.tripleJump(this.me.M, { push: this.push, gap, q, angle, form: this.form, wind: this.wind }), this.spot(2)); }
  /** where the foot goes down: 0 the board, 1 after the hop, 2 after the step @param {number} i */
  spot(i) { const M = this.me.M * R.WORTH.triple[this.push]; return AT + this.at - (i > 0 ? R.PHASES[0] * M : 0) - (i > 1 ? R.PHASES[1] * M * (0.94 + 0.06 * (this.q[0] ?? 1)) : 0); }
  /** @param {number} dt */
  step(dt) {
    super.step(dt); if (this.phase !== 'air') return; const end = AIR[this.leg], was = this.air; this.air += dt * this.rate(this.air);
    if (this.leg === 1 && this.set && this.air >= end) { this.stand(); return; }
    if (was < end && this.air >= end) this.noise.plant();
    if (this.air < end + 0.12) return; if (this.q.length <= this.leg) { this.beat(1); this.said = 'Missed'; }
    if (this.leg === 0) { this.leg = 1; this.air = 0; } else this.stand();
  }
  mid() { if (this.phase === 'air') return mix(this.spot(this.leg), this.spot(this.leg + 1), min(1, this.air / AIR[this.leg])) - 2.2; return this.phase === 'hold' ? this.spot(2) - 2.4 : super.mid(); }
  /** @returns {[Pose, At]} */
  shape() {
    const at = { al: 0, ac: WAY, z: 0, yaw: PI, feet: false }, u = this.since;
    if (this.phase === 'hold') { at.feet = true; at.al = this.spot(2) + 0.3 - min(0.3, u * 0.5); return [blend(TRIPLE.stepLand, TRIPLE.drive, smooth(u * 2.4)), at]; }
    if (this.phase === 'fly' || this.phase === 'sand') return this.last(TRIPLE.drive); if (this.phase !== 'air') return super.shape();
    const T = AIR[this.leg], q = min(1, this.air / T), low = this.air > T; at.al = mix(this.spot(this.leg) + 0.1, this.spot(this.leg + 1) + 0.4, q) - (low ? (this.air - T) * 2.5 : 0); at.z = 0.95 + 4 * (this.leg ? 0.17 : 0.24) * q * (1 - q);
    if (low) { at.feet = true; at.z = 0; }
    if (this.leg === 0) return [along([[0, LONG.drive], [0.3, TRIPLE.split], [0.62, TRIPLE.split], [1, TRIPLE.hopLand]], q), at]; return [along([[0, TRIPLE.hopLand], [0.28, TRIPLE.bound], [0.68, TRIPLE.bound], [1, TRIPLE.stepLand]], q), at];
  }
  /** @returns {Lane | null} */
  lane() {
    const w = 0.03 / this.k, hold = R.ANGLE / R.climbRate(this.ev, this.push), go = 3.6 / R.climbRate(this.ev, this.push), next = AIR[1] / this.k * 0.86;
    if (this.phase === 'hold') return this.angleLane(R.ANGLE, this.since); if (this.phase === 'fly') return this.legsLane();
    if (this.phase === 'run') { const t = this.left(), e = 0.1 / this.arrive(); return { held: false, bar: null, due: [{ t: t - e, w: e, k: 'press', text: 'Press', line: true }, { t: t + AIR[0] / this.k * 0.86, w, k: 'tap', text: 'Press' }] }; }
    if (this.phase !== 'air') return null; const T = AIR[this.leg], t = this.air < T ? until({ a: this.air }, (s, d) => { s.a += d * this.rate(s.a); }, (s) => s.a >= T) : (T - this.air) / this.k;
    if (this.leg === 0) return { held: false, bar: [t + next, t + next + hold], due: [...(this.q.length ? [] : [{ t, w, k: /** @type {'tap'} */ ('tap'), text: 'Press' }]), { t: t + next, w, k: 'press', text: 'Hold' }] };
    return { held: this.set, bar: [this.set ? -0.05 : t, t + hold], due: [...(this.set ? [] : [{ t, w, k: /** @type {'press'} */ ('press'), text: 'Hold' }]), { t: t + hold, w: go, k: 'go', text: 'Let go' }] };
  }
  words() { const bad = ['hop', 'step'].filter((_, i) => (this.q[i] ?? 0) < 0.55); return super.words() + (bad.length && this.phase !== 'through' ? ` You lost speed landing the ${bad.join(' and the ')}.` : ''); }
}
