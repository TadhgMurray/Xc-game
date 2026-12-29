// The throws: shot, discus, hammer and weight out of a ring, and the javelin from its runway; and where they come down.
import * as R from './rules.js';
import { along, AT, blend, running, WAY } from './figure.js';
import { Act, clamp, deg, mix, OFFICIAL2, smooth, until } from './act.js';
import { RING, SPEARS } from './dress.js';
import { sayMeters } from './base.js';
import { Runup, runX } from './runway.js';
import { DISC, HAMMER, SAD, SHOT, SPEAR, STAND } from './poses.js';

/** @typedef {import('./act.js').Stage} Stage */
/** @typedef {import('./act.js').Lane} Lane */
/** @typedef {import('./act.js').Result} Result */
/** @typedef {import('./figure.js').Pose} Pose */
/** @typedef {import('./figure.js').At} At */
/** @typedef {import('./figure.js').P3} P3 */
/** @typedef {import('./bake.js').View} View */
const { max, min, PI, sin, cos, abs, round, floor } = Math, RAD = PI / 180, HOT = '#ffe45c';
/** which picture a throw this long is seen to land in @param {number} M @returns {View} */
export function landsIn(M) { if (M < 48) return 'near'; return M < 76 ? 'far' : 'deep'; }

/** the end of a throw: how it flies, seen where it lands. path(u): where it is, u from 0 to 1
 * @param {Stage} S @param {Act} act @param {{ r: Result, u: number, path: (u: number) => P3, half: number, thing: (S: Stage, p: P3, u: number) => void }} o */
function landing(S, act, { r, u, path, half, thing }) {
  const M = act.me.M, g = S.ground(landsIn(M)), side = (/** @type {number} */ d, /** @type {number} */ dir) => RING.ac - d * sin(dir * RAD);
  S.begin(g, g.pt(RING.al + M, RING.ac + (side(r.full, r.dir ?? 0) - RING.ac) * 0.35, 0)?.x ?? 0); act.lights(S);
  for (const m of act.marks) if (m.v) S.flag(RING.al + m.v, side(m.v, m.dir ?? 0), m.col, 2.2, m.text); meters(S, half, M, 10);
  act.judge(S, RING.al + M + 5, RING.ac + M * 0.3 + 4, PI * 1.1); const L = path(1); if (u >= 1) S.flag(L[0], L[1], r.foul ? '#d6331f' : HOT, 2.2);
  if (u < 1) { thing(S, path(u), u); return; }
  const b = act.since; thing(S, act.ev === 'javelin' ? L : [L[0] + 1.6 * (1 - Math.exp(-b * 3)), L[1], abs(sin(b * 9)) * Math.exp(-b * 6) * 0.7], 1);
}
/** how far each arc is, down the right of the sector @param {Stage} S @param {number} half @param {number} M @param {number} step */
function meters(S, half, M, step) {
  const s = half * RAD, lo = max(step, floor(M / step) * step - step * 2); let was = NaN;
  for (let d = lo; d <= lo + step * 5; d += step) { let t = s, p = S.pt(RING.al + d * cos(t), RING.ac - d * sin(t), 0); while (p && p.x > S.W / 2 - 26 && t > 0) { t -= 0.02; p = S.pt(RING.al + d * cos(t), RING.ac - d * sin(t), 0); } if (p && p.d > 9 && !(abs(p.y - was) <= 15)) { was = p.y; S.late.push([p.x + 16, p.y + 5, String(d), '#ffffff']); } }
}
/** the shadow under something in the air @param {Stage} S @param {P3} p @param {number} r */
function under(S, [al, ac], r) { const g = S.pt(al, ac, 0); if (!g) return; S.fx.fillStyle = 'rgba(12,20,16,.45)'; S.fx.fillRect(round(g.x - r), round(g.y), round(r * 2), max(2, round(r * 0.5))); }

/** @typedef {{ poses: Record<'wind' | 'spinA' | 'spinB' | 'power' | 'let' | 'after', Pose>, size: number, flat: number, col: string, lit: string, low: number, T: number, up: number, view: 'ring' | 'put', wire: number }} Kind size: how big it is, m; low: the least it is drawn, px; T: how long it flies, s; up: how high, of how far; wire: how long its wire is, m */
/** @type {Record<R.RingKey, Kind>} */
const KINDS = {
  shot: { poses: SHOT, size: 0.09, flat: 1, col: '#5d6575', lit: '#aeb7c6', low: 3, T: 1.7, up: 0.2, view: 'put', wire: 0 },
  discus: { poses: DISC, size: 0.17, flat: 0.5, col: '#f2c200', lit: '#fff2ad', low: 3, T: 2.5, up: 0.15, view: 'ring', wire: 0 },
  hammer: { poses: HAMMER, size: 0.1, flat: 1, col: '#5d6575', lit: '#aeb7c6', low: 3, T: 2.6, up: 0.22, view: 'ring', wire: 1.05 },
  weight: { poses: HAMMER, size: 0.16, flat: 1, col: '#5d6575', lit: '#aeb7c6', low: 4, T: 1.6, up: 0.24, view: 'put', wire: 0.4 },
};
/** which picture a throw is made in @param {import('./base.js').FieldKey} ev @returns {View} */
export const madeIn = (ev) => (ev === 'javelin' ? 'side' : KINDS[/** @type {R.RingKey} */ (ev)].view);
/** what a beat is called when there are so many */
const NTH = [[], ['The beat'], ['The first beat', 'the second'], ['The first beat', 'the second', 'the last'], ['The first beat', 'the second', 'the third', 'the last']];

/** Out of a ring: tap the beats as the turns speed up, hold the last, let go down the middle. */
export class Ring extends Act {
  /** @param {import('./act.js').Try} o */
  constructor(o) {
    super(o); this.kind = /** @type {R.RingKey} */ (o.ev); this.K = KINDS[this.kind]; this.T = R.TURN[this.kind]; this.a = this.T.from; /** how well each beat was hit @type {number[]} */
    this.q = /** @type {number[]} */ ([]); /** the wind-up, s: longer when it's for you to tap in */ this.wait = this.again ? 0.35 : 1.5; /** where they let go */ this.at = 0; this.u = 0; /** @type {Result | null} */ this.r = null;
  }
  /** @param {number} dt */
  step(dt) {
    super.step(dt);
    if (this.phase === 'run') this.turn(dt); else if (this.phase === 'fly') { this.u = this.since / this.K.T; if (this.u >= 1 && this.r) { this.to('down'); this.settle(this.r); this.noise.thud(); } }
    else this.over = this.since > (this.phase === 'cage' ? 1.6 : 1.7);
  }
  /** @param {number} dt */
  turn(dt) {
    const { beats } = this.T, i = this.q.length; if (this.power(dt, i > 0 || this.a > beats[0])) return; if (this.wait > 0) { this.wait -= dt; return; } this.a += R.turnSpeed(this.kind, this.a, this.q) * this.k * dt;
    if (i < beats.length - 1 && this.a > beats[i] + 1.5) { this.q.push(0); this.said = 'Missed'; this.blip = 1; this.noise.miss(); }
    if (this.a > (this.held ? 1.2 : 1.1)) this.go();
  }
  press() {
    const { beats } = this.T, i = this.q.length; if (this.phase !== 'run' || this.held || i >= beats.length) return false; const e = (this.a - beats[i]) / R.turnSpeed(this.kind, beats[i], this.q); if (e < -0.22) return false;
    const q = R.beatOf(e); this.q.push(q); this.tell(q, e); this.noise.beat(i, q); this.held = i === beats.length - 1; return true;
  }
  release() { if (this.phase === 'run' && this.held) this.go(); }
  go() {
    this.at = this.a; this.spend(); this.r = this.fix(R.ringThrow(this.kind, this.me.M, { push: this.push, q: this.q, dir: -deg(this.a), form: this.form })); this.noise.whoosh();
    if (this.r.cage) { this.to('cage'); this.settle(this.r); this.noise.net(); } else this.to('fly');
  }
  /** where it is on its way: out of the ring to the ground @param {number} u @returns {P3} */
  path(u) { const r = /** @type {Result} */ (this.r), d = -(r.dir ?? 0) * RAD, D = r.full; return [RING.al + 1 + (D - 1) * u * cos(d), RING.ac + D * u * sin(d), 1.7 * (1 - u) + this.K.up * D * 4 * u * (1 - u)]; }
  /** @param {Stage} S @param {P3} p */
  thing(S, p) { const q = S.pt(...p); if (!q) return; const r = clamp(q.k * this.K.size, this.K.low, 12); under(S, p, r); S.round(q, r, this.K.flat, this.K.col, this.K.lit); }
  /** the shapes of the turns, from where they begin @returns {[number, Pose][]} */
  turns() {
    const P = this.K.poses, { from, beats } = this.T; if (this.kind === 'discus') return [[-9.6, P.wind], [-7.6, P.spinA], [-5.6, P.spinB], [-3.6, P.spinA], [-2.2, P.spinB], [-1, P.power], [-0.35, P.power], [0.12, P.let]];
    if (this.kind === 'shot') return [[from, P.wind], [-5.6, P.spinA], [-3.8, P.spinB], [-2.4, P.spinA], [-1.1, P.power], [-0.3, P.power], [0.12, P.let]];
    /** @type {[number, Pose][]} */ const L = [[from, P.wind], [beats[0], P.wind]]; for (const b of beats.slice(0, -1)) L.push([b + 1.6, P.spinA], [b + 3.4, P.spinB], [b + 5.2, P.spinA]); return [...L, [-1.6, P.spinA], [-0.6, P.power], [-0.2, P.power], [0.14, P.let]];
  }
  /** in the turns, or still winding up for them @param {number} a @returns {Pose} */
  winding(a) { const P = this.K.poses, t = 1.5 - this.wait; return this.wait > 0 && !this.ready && !this.K.wire ? blend(P.wind, P.power, 0.35 - 0.35 * cos(t * 8.4)) : along(this.turns(), a); }
  /** @param {Stage} S */
  body(S) {
    const run = this.phase === 'run', gone = this.since + (this.phase === 'down' ? this.K.T : 0), swing = run && this.wait > 0 && this.K.wire && !this.ready ? 2 * PI * (this.wait / 1.5) : 0, a = run ? this.a - swing : this.at + min(1.5, gone * 5), { from, beats } = this.T, q = clamp((a + swing - from) / -from, 0, 1), P = this.K.poses, wire = this.K.wire > 0, yaw = wire ? max(a, beats[0]) : a, side = wire ? 0 : 0.15;
    const at = { al: RING.al - 0.72 + (wire ? 1.15 : 1.35) * smooth(q * 1.05), ac: RING.ac + sin(q * PI) * side, z: 0, yaw, feet: true }, pose = run ? this.winding(this.wait > 0 ? from : a) : along([[0, P.let], [0.5, P.after], [0.8, P.after], [1.3, STAND]], gone);
    if (!run) { S.person(pose, at, this.me, { flat: 0.36 }); return; }
    if (!wire) { S.person(pose, at, this.me, { hold: { hand: 1, draw: (_, p) => S.round(p, max(4, p.k * (this.kind === 'shot' ? 0.085 : 0.13)), this.K.flat === 1 ? 1 : 0.6, this.K.col, this.K.lit) }, flat: 0.36 }); return; }
    // the ball on its wire: out along the way they face, low on one side of the ring and high on the other
    const reach = 0.95 + this.K.wire, ball = /** @type {P3} */ ([at.al + cos(a) * reach, at.ac + sin(a) * reach, 1.15 - 0.62 * cos(a + 0.5) * smooth((a - from) / 6)]), behind = cos(a) > 0.1; if (behind) this.wire(S, null, ball); const J = S.person(pose, at, this.me, { flat: 0.36 }); this.wire(S, J, ball);
  }
  /** @param {Stage} S @param {import('./figure.js').Body | null} J @param {P3} ball */
  wire(S, J, ball) { if (J) { const [l, r] = J.arms; S.bar([(l.W[0] + r.W[0]) / 2, (l.W[1] + r.W[1]) / 2, (l.W[2] + r.W[2]) / 2], ball, 0.02, '#d5dae3'); } if (!J || cos(this.a) <= 0.1) this.thing(S, ball); }
  /** the cage, its back half or its front @param {Stage} S @param {boolean} front */
  cage(S, front) {
    if (this.kind === 'shot') return; const x = S.fx, r = this.kind === 'weight' ? 3 : 3.6, H = this.kind === 'weight' ? 4.2 : 5.2, n = 12, pts = Array.from({ length: n + 1 }, (_, i) => { const t = PI * 0.24 + (i / n) * PI * 1.52; return [RING.al + cos(t) * r, RING.ac + sin(t) * r]; }), hit = this.phase === 'cage' ? this.since : 9, isFront = (/** @type {number} */ al) => al < RING.al - 0.8;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[i + 1]; if (isFront((p[0] + q[0]) / 2) !== front) continue; S.bar([p[0], p[1], H], [q[0], q[1], H], 0.05, '#4b5363'); const A = S.pt(p[0], p[1], 0), B = S.pt(q[0], q[1], 0), C = S.pt(q[0], q[1], H), D = S.pt(p[0], p[1], H); if (!A || !B || !C || !D) continue;
      x.fillStyle = front ? 'rgba(235,240,245,.13)' : 'rgba(225,232,238,.2)'; const sway = hit < 1 ? round(sin(hit * 30 + i) * 3 * (1 - hit)) : 0, w = B.x - A.x, m = abs(w);
      for (let k = 1; k < 5; k++) { const u = k / 5, y0 = mix(D.y, C.y, u); x.fillRect(round(mix(A.x, B.x, u)) + sway, round(y0), 1, round(mix(A.y, B.y, u) - y0)); }
      for (let k = 1; k < 9; k++) for (let X = 0; X < m; X += 2) { const v = X / m; x.fillRect(round(A.x + v * w), round(mix(mix(A.y, D.y, k / 9), mix(B.y, C.y, k / 9), v)), 2, 1); }
    }
    pts.forEach((p, i) => { if (isFront(p[0]) === front && i % 2) S.bar([p[0], p[1], 0], [p[0], p[1], H], 0.07, front ? '#4b5363' : '#3a4150'); });
  }
  /** @param {Stage} S */
  draw(S) {
    const { view } = this.K, r = this.r, thing = this.thing.bind(this), path = this.path.bind(this);
    if (r && view === 'ring' && ((this.phase === 'fly' && this.u > 0.46) || this.phase === 'down')) { landing(S, this, { r, u: this.phase === 'down' ? 1 : this.u, path, half: R.SECTOR, thing }); return; }
    const g = S.ground(view); S.begin(g, g.pt(RING.al, RING.ac, 0)?.x ?? 0); this.lights(S); if (view === 'put') this.near(S); else meters(S, R.SECTOR, this.me.M, 10); this.cage(S, false); if (this.phase === 'run' && !this.again) this.aim(S);
    if (r && this.phase === 'fly') this.thing(S, this.path(this.u)); this.body(S);
    if (r && this.phase === 'cage') { const u = this.since, d = -(r.dir ?? 0) * RAD, t = min(1, u * 7), z = t < 1 ? 1.5 + t * 0.5 : max(0.05, 2 - (u - 0.14) ** 2 * 6), k = 3.3 * t * (t < 1 ? 1 : max(0.8, 1 - (u - 0.14) * 0.3)); this.thing(S, [RING.al + k * cos(d), RING.ac + k * sin(d), z]); if (u < 0.05) S.shake = 0.8; } this.cage(S, true);
  }
  /** a short throw is seen to land from the ring: whose marks are out there, and yours @param {Stage} S */
  near(S) {
    meters(S, R.SECTOR, this.me.M, 2); for (const m of this.marks) if (m.v) S.flag(RING.al + m.v, RING.ac - m.v * sin((m.dir ?? 0) * RAD), m.col, 1.5, m.text); this.judge(S, RING.al + this.me.M + 1, RING.ac + 6.4, PI * 1.1);
    if (this.phase === 'down') { const L = this.path(1); S.flag(L[0], L[1], this.r?.foul ? '#d6331f' : HOT, 1.5); this.thing(S, [L[0] + 0.7 * (1 - Math.exp(-this.since * 3)), L[1], 0.05]); }
  }
  /** where it would go, let go now @param {Stage} S */
  aim(S) {
    const { beats } = this.T, end = beats[beats.length - 1], last = this.a > end - 0.4, a = this.a, ok = last && abs(deg(a)) < R.SECTOR, x = S.fx; let col = last ? '#ffffff' : 'rgba(255,255,255,.7)'; if (ok) col = '#5dff6a';
    for (let d = 1.7; d < (last ? 26 : 3.2); d *= last ? 1.09 : 1.12) { const q = S.pt(RING.al + d * cos(a), RING.ac + d * sin(a), 0.02); if (q && q.d > 1) { x.fillStyle = col; const u = max(2, round(q.k * 0.07)); x.fillRect(round(q.x), round(q.y), u * 2, u); } }
    const b = beats[this.q.length]; if (b === undefined || this.held) return; const q = S.pt(RING.al + 1.62 * cos(b), RING.ac + 1.62 * sin(b), 0.02); if (q) { x.fillStyle = HOT; x.fillRect(round(q.x) - 6, round(q.y) - 2, 12, 5); }
  }
  /** @returns {Lane | null} */
  lane() {
    if (this.phase !== 'run') return null; const { beats } = this.T, k = this.k, all = [...beats, 0], speed = (/** @type {number} */ a) => R.turnSpeed(this.kind, a, this.q) * k; let a = this.a, t = max(0, this.wait);
    const due = all.map((to, i) => {
      if (i < this.q.length) return null; const w = i < beats.length ? 0.035 / k : (10 * RAD) / speed(0); if (a >= to) return this.due(i, (to - a) / speed(to), w);
      t += until({ a }, (s, d) => { s.a += speed(s.a) * d; }, (s) => s.a >= to); a = to; return this.due(i, t, w);
    }).filter((d) => d !== null), from = due.find((d) => d.k === 'press'), go = due[due.length - 1]; return { held: this.held, due, bar: [from?.t ?? -0.05, go.t] };
  }
  /** @param {number} i @param {number} t @param {number} w @returns {import('./act.js').Due} */
  due(i, t, w) { const n = this.T.beats.length; if (i === n) return { t, w, k: 'go', text: 'Let go' }; return i === n - 1 ? { t, w, k: 'press', text: 'Hold' } : { t, w, k: 'tap', text: 'Press' }; }
  words() {
    const r = /** @type {Result} */ (this.result), dir = r.dir ?? 0, d = round(abs(dir)), side = dir > 0 ? 'right' : 'left', names = NTH[this.T.beats.length], b = this.q.map((q, i) => { let w = 'missed'; if (q > 0.35) w = 'a little off'; if (q > 0.8) w = 'good'; return `${names[i]} ${w}`; }).join(', ');
    if (r.foul) return `Let go ${dir > 0 ? 'too soon' : 'too late'}: ${d}° to the ${side}. ${r.cage ? '' : 'The sector ends at 17°. '}${b}.`; return `${d < 4 ? 'Straight down the middle.' : `${d}° to the ${side}.`} ${b}.`;
  }
}

/** Javelin: run up, press at the line, hold for the angle, let go. The best angle moves with the wind. */
export class Spear extends Runup {
  /** @param {import('./act.js').Try} o */
  constructor(o) { super(o, { from: 23, near: [6.5, 3.2], early: 3, late: 0.6, stride: [1.5, 0.55] }); this.good = R.spearAngle(this.wind); this.u = 0; /** @type {Result | null} */ this.r = null; this.T = 2.9; /** a little to one side or the other */ this.dir = 6 * (Math.random() - 0.5); }
  press() { return this.plant('hold'); }
  release() { if (this.phase !== 'hold') return; this.r = this.fix(R.javelin(this.me.M, { push: this.push, gap: this.at, angle: this.angle, wind: this.wind, form: this.form, dir: this.dir })); this.to('fly'); this.noise.whoosh(); }
  /** @param {number} dt */
  step(dt) {
    super.step(dt); const u = this.since;
    if (this.phase === 'run') { if (this.run(dt)) { this.at = this.gap; this.to('through'); this.settle({ foul: 'Ran through', mark: 0, full: 0, gap: this.gap }); } }
    else if (this.phase === 'hold') { this.angle = min(60, this.angle + R.climbRate('javelin', this.push) * dt); if (this.angle >= 60) this.release(); }
    else if (this.phase === 'fly') { this.u = u / this.T; if (this.u >= 1 && this.r) { this.to('down'); this.noise.thud(); this.settle(this.r); } }
    else if (this.phase === 'through') { this.gap -= max(0, 5 - u * 5) * dt; this.over = u > 1.3; } else this.over = u > 1.7;
  }
  /** its way from the line to the ground, seen from the far end @param {number} u @returns {P3} */
  path(u) { const r = /** @type {Result} */ (this.r), d = -this.dir * RAD, D = r.full; return [RING.al + D * u * cos(d), RING.ac + D * u * sin(d), 1.9 * (1 - u) + D * 4 * u * (1 - u) * 0.25 * Math.tan(this.angle * RAD) * 0.8]; }
  /** @param {Stage} S @param {P3} p @param {number} u */
  far(S, p, u) { const v = 2.6, slope = u < 1 ? (this.path(min(1, u + 0.01))[2] - this.path(u)[2]) / ((this.r?.full ?? 1) * 0.01) : -0.55, l = Math.hypot(1, slope), dx = (v / 2) / l, dz = dx * slope, z = u < 1 ? p[2] : 0.72; under(S, p, 5); S.bar([p[0] - dx, p[1], max(0, z - dz)], [p[0] + dx, p[1], max(0, z + dz)], 0.03, '#f4f2ea', { edge: true }); }
  /** @param {Stage} S */
  draw(S) {
    const r = this.r; if (r && ((this.phase === 'fly' && this.since > 0.75) || this.phase === 'down')) { landing(S, this, { r, u: this.phase === 'down' ? 1 : this.u, path: this.path.bind(this), half: SPEARS, thing: this.far.bind(this) }); if (this.result) this.inset = (/** @type {Stage} */ s) => this.foot(s, '#fbfaf4'); return; }
    const g = S.ground('side'), run = this.phase === 'run', want = run ? runX(S, g, this.gap) : g.pt(AT - 1.5, WAY, 0)?.x ?? 0; S.begin(g, this.look(want, run ? 1 : 0.09)); this.lights(S); this.judge(S, AT + 1.2, WAY - 3.4, PI * 0.75); S.person(STAND, { al: AT + 9, ac: WAY - 3.6, z: 0, yaw: PI * 0.45, feet: true }, OFFICIAL2);
    if (run || this.phase === 'hold') this.arrow(S, AT + 0.1, WAY + 2.2); const [pose, at] = this.shape(), J = S.person(pose, at, this.me, { flat: 0.16 }); if (this.phase === 'hold') this.arc(S, [at.al, 1.9], 11, this.good); this.stick(S, J); if (this.result) this.inset = (/** @type {Stage} */ s) => this.foot(s, '#fbfaf4');
  }
  /** the javelin, in the hand or just out of it @param {Stage} S @param {import('./figure.js').Body} J */
  stick(S, J) {
    const W = J.arms[1].W; let a = 0.12, [x, y, z] = W; if (this.phase === 'hold') a = mix(0.3, this.angle * RAD, smooth(this.since * 4)); if (this.phase === 'fly') { const t = this.since; a = this.angle * RAD - t * 0.25; x = AT + this.at + 0.2 - 24 * t * cos(this.angle * RAD); y = WAY; z = 1.95 + 24 * t * sin(this.angle * RAD) - 3 * t * t; } if (this.phase === 'through') a = -0.3; if (this.ready) a = 0.9;
    S.bar([x + 1.15 * cos(a), y, max(0.02, z - 1.15 * sin(a))], [x - 1.45 * cos(a), y, max(0.02, z + 1.45 * sin(a))], 0.032, '#f4f2ea', { edge: true });
  }
  /** @returns {[Pose, At]} */
  shape() {
    const u = this.since, at = { al: AT + this.gap + 0.36, ac: WAY, z: 0, yaw: PI, feet: true };
    if (this.phase === 'run') { const p = this.stride1(SPEAR.back, 2, 4.5), h = smooth((9 - this.gap) / 3); return [{ ...p, rs: mix(150, SPEAR.back.rs, h), rx: mix(14, SPEAR.back.rx, h), re: mix(72, SPEAR.back.re, h), twist: mix(p.twist, SPEAR.back.twist, h) }, at]; }
    if (this.phase === 'through') return [blend(running(this.gap * 1.5, max(0, 1 - u), 2), SAD, smooth(u * 1.4 - 0.5)), at];
    at.al = AT + this.at + 0.36; if (this.phase === 'hold') return [along([[0, SPEAR.back], [0.35, SPEAR.back], [0.6, SPEAR.bow]], (this.angle / this.good) * 0.6), at]; return [along([[0, SPEAR.bow], [0.1, SPEAR.let], [0.32, SPEAR.after], [0.7, STAND]], u), at];
  }
  /** @returns {Lane | null} */
  lane() {
    if (this.phase === 'hold') return this.angleLane(this.good, this.since); if (this.phase !== 'run') return null;
    const t = this.left(), w = 0.1 / this.arrive(), rate = R.climbRate('javelin', this.push), d = this.good / rate; return { held: false, bar: [t - w, t - w + d], due: [{ t: t - w, w, k: 'press', text: 'Press', line: true }, { t: t - w + d, w: 3.6 / rate, k: 'go', text: 'Let go' }] };
  }
  words() { const r = /** @type {Result} */ (this.result), gone = r.foul && this.phase !== 'through' ? ` It would have been ${sayMeters(r.full, this.tier)}.` : ''; return this.told(this.good, 'You never pressed at the line.') + gone; }
}
