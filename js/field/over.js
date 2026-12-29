// Over a bar: the high jump and the pole vault. Press on the mark, hold on the way up, let go at the top.
import * as R from './rules.js';
import { along, blend } from './figure.js';
import { clamp, mix, smooth } from './act.js';
import { BAR, BOX, curve, HEAD, MAT, RAD, TK, UP, VBAR, VMAT, VUP } from './dress.js';
import { say, sayMeters, sayShort } from './base.js';
import { Runup } from './runway.js';
import { HIGH, JOY, LONG, SAD, VAULT } from './poses.js';

/** @typedef {import('./act.js').Stage} Stage */
/** @typedef {import('./act.js').Lane} Lane */
/** @typedef {import('./act.js').Result} Result */
/** @typedef {import('./figure.js').Pose} Pose */
/** @typedef {import('./figure.js').At} At */
/** @typedef {import('./figure.js').P3} P3 */
const { max, min, PI, sin, cos, abs, round, sqrt } = Math;

/** which way they face laid out over a high bar: their back to it, the body across it */
const LAID = PI * 0.92;

/** what the two have in common: the way up, the bar and whether it stays */
class Over extends Runup {
  /** @param {import('./act.js').Try} o @param {'high' | 'vault'} ev @param {ConstructorParameters<typeof Runup>[1]} r @param {{ want: number, down: number }} air want: when to let go; down: when they're on the mat; s from the takeoff */
  constructor(o, ev, r, { want, down }) {
    super(o, r); this.kind = ev; this.want = want; this.down = down; this.air = 0; /** when the button was let go @type {number | null} */ this.let = null; /** @type {Result | null} */ this.r = null; /** what it would be with the best timing from here */ this.best = 0; this.kick = 0;
    /** when the bar was knocked, how long it has been falling, whether it shook */ this.hit = NaN; this.fall = 0; this.rung = false;
  }
  press() { if (!this.plant('fly')) return false; this.noise.whoosh(); this.best = R.overBar(this.kind, this.me.M, { push: this.push, off: this.at, kick: 0, bar: this.bar, form: this.form }).over ?? 0; if (this.again) this.best = this.again.fix({ foul: null, mark: 0, full: 0 }).over ?? 0; return true; }
  release() { if (this.phase !== 'fly' || this.let !== null) return; this.let = this.air; this.kick = this.air - this.want; this.r = this.fix(R.overBar(this.kind, this.me.M, { push: this.push, off: this.at, kick: this.kick, bar: this.bar, form: this.form })); }
  /** missed only with the legs: up over it, and then it goes */
  legs() { return this.best >= -0.012; }
  /** @param {number} dt */
  step(dt) {
    super.step(dt); const u = this.since;
    if (this.phase === 'run') { if (this.run(dt)) { this.at = this.gap; this.to('through'); this.settle({ foul: null, clear: false, mark: 0, full: 0, over: -9, why: 'You never took off.' }); } }
    else if (this.phase === 'fly') this.up(dt); else if (this.phase === 'mat') this.over = u > 1.5; else if (this.phase === 'through') this.over = u > 1.2;
    if (!Number.isNaN(this.hit)) this.fall += dt;
  }
  /** @param {number} dt */
  up(dt) {
    const k = R.airRate(this.kind, this.k), rise = R.RISE[this.kind]; this.air += dt * (this.let === null ? k : max(k, 0.62)); if (this.let === null && this.air > this.want + 0.17) this.release();
    if (this.r && Number.isNaN(this.hit) && !this.r.clear && this.air > (this.legs() ? rise + 0.13 : rise - 0.02)) { this.hit = this.air; this.noise.clang(); }
    if (this.r?.clear && this.r.rattle && this.air > rise + 0.08 && !this.rung) { this.rung = true; this.noise.clang(0.35); }
    if (this.air > this.down && this.r) { this.to('mat'); this.settle(this.r); this.noise.thud(); }
  }
  /** how far over the bar they get, as it is seen */
  height() { const by = (this.r?.over ?? this.best) + (this.legs() && this.r && !this.r.clear ? this.r.lost?.kick ?? 0 : 0); return this.bar + 0.17 + clamp(by, -0.55, 0.5); }
  /** the bar, up or on its way down @param {Stage} S @param {number} al @param {number} half @param {number} soft the mat's height */
  crossbar(S, al, half, soft) {
    let z = this.bar, tilt = 0, a = al; const f = this.fall, rise = R.RISE[this.kind];
    if (!Number.isNaN(this.hit)) { z = max(soft + 0.05, z - 3.4 * f * f); tilt = min(0.5, f * 1.4) * (z > soft + 0.06 ? 1 : 0.25); a += min(0.9, f * 1.4); } else if (this.rung && this.phase === 'fly') z += sin(this.since * 60) * 0.012 * max(0, 1 - (this.air - rise) * 2);
    S.bar([a - tilt * 0.4, -half + 0.06, z + tilt * 0.3], [a + tilt * 0.3, half - 0.06, max(soft + 0.04, z - tilt * 0.3)], 0.042, '#fff', { col2: '#e23b22', every: 5, edge: true });
  }
  /** one of the two uprights @param {Stage} S @param {number} al @param {number} c @param {number} top */
  upright(S, al, c, top) { S.bar([al, c, 0], [al, c, top], 0.06, '#e9e7de', { edge: true }); S.bar([al - 0.35, c, 0.03], [al + 0.35, c, 0.03], 0.07, '#3b4150'); S.bar([al, c, this.bar - 0.05], [al, c * 0.955, this.bar - 0.05], 0.05, '#c4361f'); }
  /** the bar's height, over the near upright @param {Stage} S @param {P3} p */
  label(S, p) { const q = S.pt(...p); if (q) S.late.push([q.x, q.y - 7, say(this.ev === 'high' ? 15001 : 15002, round(this.bar * 1000), this.tier), '#ffe45c']); }
  /** getting up off the mat @param {number} al @param {number} ac @param {number} soft @param {number} side which way they face @returns {[Pose, At]} */
  rest(al, ac, soft, side) {
    const u = this.since, at = { al, ac, z: soft + 0.2 + abs(sin(u * 9)) * Math.exp(-u * 5) * 0.16, yaw: LAID, feet: false }; if (this.kind === 'vault') at.yaw = 0; const pose = blend(HIGH.back, HIGH.fall, smooth(u * 2)); if (u <= 0.85) return [pose, at]; const q = smooth((u - 0.85) * 3); if (q <= 0.45) return [pose, at];
    return [blend(LONG.sit, this.r?.clear ? JOY : SAD, q), { al, ac, z: soft, yaw: side, feet: true }];
  }
  /** @returns {Lane | null} */
  lane() {
    const k = R.airRate(this.kind, this.k), hold = this.want / k, go = /** @type {import('./act.js').Due} */ ({ t: 0, w: 0.05 / k, k: 'go', text: 'Let go' });
    if (this.phase === 'run') { const t = this.left(); return { held: false, bar: [t, t + hold], due: [{ t, w: 0.11 / this.arrive(), k: 'press', text: 'Press' }, { ...go, t: t + hold }] }; }
    if (this.phase !== 'fly' || this.let !== null) return null; const done = this.air / k; return { held: true, bar: [-done, hold - done], due: [{ ...go, t: hold - done }] };
  }
  /** @param {[string, string]} legs what is said of letting go too soon and too late @param {string} good */
  told2([soon, late], good) {
    const r = /** @type {Result} */ (this.result); if (r.why) return r.why; const o = this.at, by = r.over ?? 0; let side = 'Takeoff on the mark.', k = good;
    if (abs(o) >= 0.14) side = o > 0 ? `You took off ${sayShort(o, this.tier)} early.` : `You took off ${sayShort(-o, this.tier)} late, too close to the bar.`; if (abs(this.kick) >= 0.05) k = this.kick < 0 ? soon : late;
    let what = `${sayShort(-by, this.tier)} short.`; if (r.clear) what = by <= 0.015 ? 'It shook, and it stayed up.' : `Over it by ${sayShort(by, this.tier)}.`; return `${what} ${side} ${k}`;
  }
}

/** High jump: around the bend, off one foot, and over it on the back. */
export class High extends Over {
  /** @param {import('./act.js').Try} o */
  constructor(o) { super(o, 'high', { from: 13.2, ramp: 0.6, near: [5.5, 2.8], early: 2.6, late: 0.55, stride: [1.35, 0.62] }, { want: R.RISE.high + 0.07, down: 0.96 }); }
  /** @param {Stage} S */
  draw(S) {
    const g = S.ground('high'), b = (g.pt(BAR, 0, 0)?.x ?? 0) - min(230, S.W * 0.2), c = curve(this.gap), run = this.phase === 'run', r = run ? g.pt(c.al, c.ac, 0)?.x ?? b : b, want = max(S.W / 2, min(b, r + S.W * 0.12)); S.begin(g, this.look(want, run ? 1 : 0.12)); this.lights(S);
    if (run) this.cross(S, S.pt(TK.al, TK.ac, 0)); const top = max(this.bar + 0.25, 2.2); this.upright(S, BAR, UP, top); this.judge(S, BAR - 0.6, 3.6, -PI * 0.6);
    const [pose, at] = this.shape(), front = at.al < BAR - 0.05; if (front) this.crossbar(S, BAR, UP, MAT); S.person(pose, at, this.me, { floor: at.al > BAR + 0.3 ? MAT : 0, flat: 0.27 }); if (!front) this.crossbar(S, BAR, UP, MAT);
    this.upright(S, BAR, -UP, top); this.label(S, [BAR, -UP, top]);
  }
  /** the mark to take off from, lit @param {Stage} S @param {import('./figure.js').Pt | null} T */
  cross(S, T) { if (!T || this.again) return; const x = S.fx, p = round(1 + 2 * (0.5 + 0.5 * sin(S.t * 9))); x.fillStyle = '#ffe45c'; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) x.fillRect(round(T.x + a * (10 + p)) - (a ? 4 : 1), round(T.y + b * (4 + p * 0.5)) - (a ? 1 : 0), a ? 8 : 3, a ? 3 : 2); }
  /** @returns {[Pose, At]} */
  shape() {
    const u = this.since, from = curve(this.at), rise = R.RISE.high;
    if (this.phase === 'run' || this.phase === 'through') { const q = curve(max(this.gap, -0.55)), lean = clamp((RAD * HEAD - this.gap) / 3, 0, 1) * 13; let p = { ...this.stride1(HIGH.plant, 6, 1.8) }; p.roll += lean * (this.gap < 1 ? 0.4 : 1); if (this.phase === 'through') p = blend(p, SAD, smooth(u * 3)); return [p, { ...q, z: 0, feet: true }]; }
    const a = min(this.air, this.down), q = a / rise, top = this.height(), al = from.al + 0.08 + (BAR - 0.06 - from.al) * min(q, 1) + max(0, a - rise) * 3.1, ac = from.ac + a * 1.75; if (this.phase === 'mat') return this.rest(al, ac, MAT, -2.2);
    let z = 1.02 + (top - 1.02) * (1 - (1 - q) ** 2); if (a >= rise) z = top - 4.4 * (a - rise) ** 2 * (1 + (top - 1.4) * 0.35);
    let p = along([[0, HIGH.drive], [0.16, HIGH.drive], [0.32, HIGH.rise], [rise - 0.02, HIGH.arch], [0.7, HIGH.arch]], a); if (this.let !== null) p = blend(p, HIGH.snap, smooth((a - this.let) / 0.16)); if (a > 0.72) p = blend(p, HIGH.back, smooth((a - 0.72) / 0.2));
    return [p, { al, ac, z: max(z, a > 0.6 ? MAT + 0.2 : 0), yaw: mix(HEAD, LAID, smooth(a / 0.34)), feet: false }];
  }
  words() { return this.told2(['You let go too soon and your hips dropped.', 'You let go too late with your legs.'], 'Legs snapped up on time.'); }
}

/** Pole vault: plant it on the mark, hang on as it bends, and turn over the bar at the top. */
export class Vault extends Over {
  /** @param {import('./act.js').Try} o */
  constructor(o) {
    super(o, 'vault', { from: 24, near: [7.5, 3.6], early: 3 }, { want: R.RISE.vault, down: R.RISE.vault + sqrt(max(0.1, o.bar ?? 4) / 5) }); /** how long the pole is to the top hand: a higher grip for a harder push */ this.pole = clamp(0.74 * o.me.M + 0.45, 2.6, 5.05) * [0.95, 1, 1.03][o.push];
    /** where they take off, from the box */ this.spot = sqrt(max(1, this.pole ** 2 - 2.15 ** 2)) - 0.1;
  }
  /** @param {Stage} S */
  draw(S) {
    const g = S.ground('vault'), run = this.phase === 'run', al = run ? BOX - this.spot - this.gap + 3 : BOX + 0.2, end = g.pt(BOX - 1.2, 0, 0)?.x ?? 0, want = min(end + max(0, S.W / 2 - 330), g.pt(al, 0, 0)?.x ?? 0); S.begin(g, this.look(want, run ? 1 : 0.07)); this.lights(S);
    if (run) this.arrow(S, BOX - this.spot, -0.7); const top = max(this.bar + 0.3, 3); this.upright(S, VBAR, VUP, top); this.judge(S, BOX - 2.6, 3.4, -PI * 0.6);
    const [pose, at] = this.shape(), front = at.al < VBAR - 0.1; if (front) this.crossbar(S, VBAR, VUP, VMAT); const J = S.person(pose, at, this.me, { floor: at.al > BOX + 0.4 ? VMAT : 0, flat: 0.12 }); if (!front) this.crossbar(S, VBAR, VUP, VMAT);
    this.stick(S, J); this.upright(S, VBAR, -VUP, top); this.label(S, [VBAR, -VUP, top]);
  }
  /** when the pole is let go of */
  off() { return R.RISE.vault - 0.1; }
  /** the pole: carried, dropping toward the box, bending between it and the hands, and falling back once it is let go @param {Stage} S @param {import('./figure.js').Body} J */
  stick(S, J) {
    const W = J.arms[1].W, L = J.arms[0].W, len = this.pole + 0.25;
    if (this.phase === 'run' || this.phase === 'through') { const a = mix(1.02, -0.13, smooth((9 - this.gap) / 8.5)) + (this.phase === 'through' ? 0.4 * smooth(this.since * 2) : 0), m = [(W[0] + L[0]) / 2, W[1], (W[2] + L[2]) / 2]; this.rod(S, [m[0] - 0.7 * cos(a), m[1], m[2] - 0.7 * sin(a)], [m[0] + (len - 0.7) * cos(a), m[1] * 0.5, max(0.05, m[2] + (len - 0.7) * sin(a))], 0); return; }
    if (this.phase === 'fly' && this.air < this.off()) { const c = Math.hypot(W[0] - BOX, W[2]); this.rod(S, [BOX, 0, 0], W, c < len ? 0.61 * sqrt(max(0, len * len - c * c)) : 0); return; }
    const t = this.phase === 'fly' ? this.air - this.off() : this.down - this.off() + this.since, a = min(PI - 0.02, PI / 2 + 0.05 + 0.9 * t * t + 0.15 * t); this.rod(S, [BOX, 0, 0.02], [BOX + len * cos(a), -0.3 * t, len * sin(a) + 0.04], 0);
  }
  /** @param {Stage} S @param {number[]} p its foot @param {number[]} q its top @param {number} bow how far it bends, m */
  rod(S, p, q, bow) {
    const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1, n = bow ? 12 : 1; /** @type {number[]} */ let was = p;
    for (let i = 1; i <= n; i++) { const t = i / n, b = bow * 4 * t * (1 - t), at = [p[0] + dx * t + (b * dz) / l, p[1] + (q[1] - p[1]) * t, p[2] + dz * t - (b * dx) / l]; S.bar(was, at, 0.05, '#f2c200', { edge: true }); was = at; } S.bar([p[0], p[1], p[2]], [p[0] + dx * 0.01, p[1], p[2] + 0.05], 0.09, '#22252e');
  }
  /** @returns {[Pose, At]} */
  shape() {
    const u = this.since, rise = R.RISE.vault, from = BOX - this.spot - this.at;
    if (this.phase === 'run' || this.phase === 'through') { const s = this.stride1(VAULT.plant, 4, 2.4), h = this.gap < 2.4 ? smooth((2.4 - this.gap) / 2.4) : 0; let p = blend({ ...s, ls: VAULT.carry.ls, le: VAULT.carry.le, lx: VAULT.carry.lx, rs: VAULT.carry.rs, re: VAULT.carry.re, rx: VAULT.carry.rx, twist: 0 }, VAULT.plant, h); if (this.phase === 'through') p = blend(p, SAD, smooth(u * 3)); return [p, { al: BOX - this.spot - max(this.gap, -0.6) - 0.1, ac: 0, z: 0, yaw: 0, feet: true }]; }
    const a = min(this.air, this.down), q = min(1, a / rise), top = this.height() + 0.05, away = max(0, a - rise), al = mix(from, VBAR - 0.12, smooth(q * 0.62 + 0.0) / smooth(0.62)) + away * 1.9; if (this.phase === 'mat') return this.rest(al, 0, VMAT, -2.4);
    const z = away ? top - 5 * away * away : mix(1.02, top, 0.35 * q * q + 0.65 * smooth(q)), v = VAULT;
    let p = along([[0, v.plant], [0.14, v.hang], [0.34, v.hang], [0.56, v.swing], [0.8, v.invert], [0.94, v.invert]], a); if (a > rise - 0.12) p = blend(v.invert, this.let !== null || a < rise ? v.over : v.invert, smooth((a - rise + 0.12) / 0.14)); if (this.let !== null && a > rise + 0.05) p = blend(p, v.clear, smooth((a - rise - 0.05) / 0.18)); if (away > 0.3) p = blend(p, v.drop, smooth((away - 0.3) / 0.35));
    return [p, { al, ac: 0, z: max(z, away > 0.4 ? VMAT + 0.2 : 0), yaw: 0, feet: false }];
  }
  words() { const r = this.result; return this.told2(['You let go too soon, before the pole was straight.', 'You hung on too long.'], 'Turned over the bar at the top.') + (r?.clear === false && !r.why && this.r ? ` Good enough for ${sayMeters(max(0, floorTo(this.bar + (this.r.over ?? 0))), this.tier)}.` : ''); }
}
/** @param {number} v */
const floorTo = (v) => Math.floor(v * 100) / 100;
