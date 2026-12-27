// The three events as they are played: what the athlete does from the button's press to the mark, how slowly time runs, and what is drawn.
// A scene has step(dt) in real seconds, press(), release(), draw(stage) and lane(): what is due, and in how many real seconds.
import * as R from './rules.js';
import { along, blend, LINE, running, WAY } from './figure.js';
import * as P from './poses.js';

const { max, min, PI, sin, cos, hypot } = Math, clamp = (v, a, b) => max(a, min(b, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const f2 = (v) => v.toFixed(2);
const OFFICIAL = { look: { skin: '#d19a6e', hair: '#5b5148', shoe: '#22252e', hairStyle: 'short' }, kit: { primary: '#f1efe8', secondary: '#f1efe8', shorts: '#2b3350' }, h: 1.68 };
const flagHand = (col) => ({ hand: 1, draw: (x, q) => { const u = max(5, Math.round(q.k * 0.3)); x.fillStyle = '#e8e6dc'; x.fillRect(q.x - 1, q.y - u * 1.3, 2, u * 1.5); x.fillStyle = col; x.fillRect(q.x, q.y - u * 1.4, u * 1.4, u); } });
/** real seconds until what a scene is doing gets to a point: run on ahead, in small steps */
const until = (state, step, there) => { const s = { ...state }; let t = 0; while (!there(s) && t < 5) { step(s, 1 / 90); t += 1 / 90; } return t; };

class Base {
  constructor(me, push, form, audio, marks) { Object.assign(this, { me, push, form, audio, marks }); this.t = 0; this.since = 0; this.phase = 'run'; this.result = null; this.over = false; this.dust = []; this.said = null; }
  to(phase) { this.phase = phase; this.since = 0; }
  /** the attempt is over, bar the looking at it */
  settle(r) { this.result = r; }
  bits(dt, g = 7) { for (const d of this.dust) { d.vz -= g * dt; d.al += d.va * dt; d.ac += d.vc * dt; d.z += d.vz * dt; } this.dust = this.dust.filter((d) => d.z > 0); }
  drawBits(S) { for (const d of this.dust) { const q = S.pt(d.al, d.ac, d.z); if (q) { S.fx.fillStyle = d.col; const u = d.s ?? 2; S.fx.fillRect(Math.round(q.x), Math.round(q.y), u, u); } } }
}

// ------------------------------------------------------------------ long jump
/** the pit */
const PIT = [-12, -21];
export class Long extends Base {
  static ground = 'long';
  static how = 'Press at the board and hold. Let go when the arc is green.';
  /** the pit, the runway and the board, as they are up close @param {import('./stage.js').Ground} g */
  static dress(g) {
    const n = (X, Y) => ((X * 7919 + Y * 104729) ^ (X * Y * 31)) & 7;
    { const { base, dpm, way } = g.C, y0 = Math.floor((base - (way - 0.7) * dpm) / 2), y1 = Math.ceil((base - (way - 1.78) * dpm) / 2), n4 = g.w * 4, d = g.I.data; for (let y = y0 - 9; y < y1; y++) d.copyWithin(y * n4, (y - 60) * n4, (y - 59) * n4); } // (the game's own runway, a line at this distance)
    g.rect([PIT[1] - 0.25, PIT[0] + 0.25, WAY - 1.75, WAY + 1.75], '#d9d6cb'); g.rect([PIT[1] - 0.05, PIT[0] + 0.05, WAY - 1.55, WAY + 1.55], '#b3995f');
    g.rect([PIT[1], PIT[0], WAY - 1.42, WAY + 1.42], (X, Y) => [[222, 198, 144], [217, 192, 142], [226, 204, 152], [208, 182, 130]][n(X, Y) & 3]);
    g.rect([PIT[0] + 0.2, 37, WAY - 0.72, WAY + 0.72], '#efece2'); g.rect([PIT[0] + 0.2, 37, WAY - 0.61, WAY + 0.61], '#a8452f'); g.rect([PIT[0] + 0.2, 37, WAY - 0.61, WAY - 0.1], '#b04b34');
    g.rect([LINE, LINE + 0.2, WAY - 0.61, WAY + 0.61], '#fbfaf4'); g.rect([LINE - 0.12, LINE, WAY - 0.61, WAY + 0.61], '#3b7a3a');
    for (let m = 3; m <= 10; m++) { g.rect([LINE - m - 0.03, LINE - m + 0.03, WAY + 1.55, WAY + 1.95], '#fbfaf4'); }
    g.keep();
  }
  constructor(...a) { super(...a); const v = R.boardSpeed(this.me.M); this.v1 = v * [0.965, 0.985, 1, 1.01][this.push]; this.gap = 27; this.ph = 0; this.steps = this.count(this.gap); this.angle = R.ANGLE0; this.cam = this.gap; }
  /** steps from the board, longer as they go faster; the left foot lands on it */
  count(g) { return g / (1.42 + 0.72 * smooth(1 - g / 24)); }
  speed(t) { return this.v1 * (0.3 + 0.7 * (1 - Math.exp(-t / 0.75))); }
  slow(gap) { return mix(1, R.SLOW[this.push], smooth((7.5 - gap) / 3.6)); }
  step(dt) {
    this.since += dt; this.bits(dt * (this.phase === 'run' ? 1 : 0.7));
    if (this.phase === 'run') {
      const g = dt * this.slow(this.gap), was = Math.floor(this.count(this.gap)); this.t += g; this.gap -= this.speed(this.t) * g;
      const now = Math.floor(this.count(max(0, this.gap))); if (now !== was && this.gap > 0) this.audio.step(1 - this.gap / 27, now < 6);
      if (this.gap < -0.62) this.settle({ foul: 'Ran through', mark: 0, full: 0, gap: this.gap, angle: 0 }), this.audio.boo(), this.to('through');
    } else if (this.phase === 'hold') { this.angle = min(50, this.angle + R.climbRate(this.push) * dt); if (this.angle >= 50) this.release(); }
    else if (this.phase === 'fly') { if (this.since >= this.T) this.land(); }
    else if (this.phase === 'through') { this.gap -= max(0, 6 - this.since * 6) * dt; if (this.since > 1.3) this.over = true; }
    else if (this.phase === 'sand' && this.since > 1.7) this.over = true;
  }
  press() { if (this.phase !== 'run' || this.gap > 3.4) return false; this.at = this.gap; this.to('hold'); this.audio.plant(); return true; }
  release() {
    if (this.phase !== 'hold') return; const r = R.longJump(this.me.M, { push: this.push, gap: this.at, angle: this.angle, form: this.form }); this.r = { ...r, angle: this.angle }; this.T = 0.98 + (this.angle - 21) * 0.008; this.to('fly'); this.audio.whoosh();
  }
  land() {
    const X = LINE + this.at - this.r.full; this.to('sand'); this.settle(this.r); this.audio.sand(); if (this.r.foul) this.audio.boo(); else this.audio.cheer(this.r.mark >= this.me.M ? 1 : 0.5); this.shook = 0.7; this.fl = this.r.foul ? 0 : 14;
    for (let i = 0; i < 90; i++) { const a = Math.random() * 7, q = Math.random(); this.dust.push({ al: X + 0.1 - q * 0.3, ac: WAY + sin(a) * 0.3, z: 0.05, va: -1.8 * q - 0.6 + cos(a) * 1.3, vc: sin(a) * 1.4, vz: 1 + Math.random() * 3, col: ['#e2cc98', '#d9c08e', '#bfa468'][i % 3], s: i % 4 ? 2 : 3 }); }
    this.scar = X;
  }
  toe() { return LINE + this.gap; }
  draw(S) {
    const g = S.gs[this.constructor.ground], u = this.since;
    const near = this.phase === 'run' ? this.toe() - S.W / g.C.ppm * 0.18 : this.phase === 'through' ? LINE - 2 : LINE - 1.4 - (this.r ? smooth(u / (this.T ?? 1)) * 2.4 + (this.phase === 'sand' ? 0 : 0) : 0) - (this.phase === 'sand' ? 2.4 * 0 : 0);
    const want = g.pt(this.phase === 'sand' ? LINE - 3.8 : near, WAY, 0).x; this.camx = this.camx === undefined ? want : this.camx + (want - this.camx) * (this.phase === 'run' ? 1 : 0.09);
    S.begin(g, this.camx); if (this.shook) { S.shake = this.shook; this.shook = 0; } if (this.fl) { S.flashes(this.fl); this.fl = 0; }
    if (this.scar !== undefined && !this.scarred) { this.scarred = true; const X = this.scar; for (let i = 0; i < 260; i++) { const a = Math.random() * 7, q = Math.sqrt(Math.random()), p = g.pt(X + 0.35 + cos(a) * q * 0.62, WAY + sin(a) * q * 0.42, 0); if (p) g.dot(p.x / 2, p.y / 2, q < 0.72 ? [170, 142, 92] : [238, 220, 176], 0.8); } }
    // who is ahead, and your best
    for (const m of this.marks ?? []) if (m.v) S.flag(LINE - m.v, WAY - 1.7, m.col, 1.25, f2(m.v));
    const verdict = this.result ? (this.result.foul ? '#d6331f' : '#ffffff') : null;
    S.person(verdict ? P.FLAG : P.STAND, { al: LINE + 1.5, ac: WAY - 2.2, z: 0, yaw: PI * 0.75, feet: true }, OFFICIAL, { hold: verdict ? flagHand(verdict) : undefined });
    S.person(P.STAND, { al: LINE - 5.2, ac: WAY - 2.7, z: 0, yaw: PI * 0.45, feet: true }, { ...OFFICIAL, look: { ...OFFICIAL.look, skin: '#8d5a3b', hair: '#1c1412' } });
    if (this.phase === 'run' || this.phase === 'hold') { // the board, lit
      const b = S.pt(LINE + 0.1, WAY + 0.8, 0); if (b) { const x = S.fx, p = 3 + Math.round(2 + 2 * sin(S.t * 9)); x.fillStyle = '#ffe45c'; for (let i = 0; i < 5; i++) x.fillRect(Math.round(b.x) - (4 - i), Math.round(b.y) + p + 6 - i, (4 - i) * 2 + 1, 1); x.fillRect(Math.round(b.x) - 1, Math.round(b.y) + p + 6, 3, 5); }
    }
    let pose, at = { al: 0, ac: WAY, z: 0, yaw: PI, feet: true };
    if (this.phase === 'run' || this.phase === 'through') {
      const c = this.gap > 0 ? this.count(this.gap) : this.gap / 2.1, ph = -c * PI, hard = clamp(this.t / 1.1, 0, 1); at.al = this.toe() + 0.36; pose = running(ph, hard, 24 - 18 * hard);
      if (this.phase === 'run' && this.gap < 2) pose = blend(pose, P.LONG.plant, smooth((2 - this.gap) / 2) * 0.85); if (this.phase === 'through') pose = blend(running(ph, max(0, 1 - u), 2), P.SAD, smooth(u * 1.4 - 0.5));
    } else if (this.phase === 'hold') { at.al = LINE + this.at + 0.36 - min(0.3, u * 0.5); pose = blend(P.LONG.plant, P.LONG.drive, smooth(u * 2.4)); this.arc(S, at.al); }
    else if (this.phase === 'fly') {
      const q = u / this.T, end = LINE + this.at - this.r.full, a0 = LINE + this.at + 0.06, h = 0.16 + 0.0145 * this.r.angle; at.feet = false; at.al = mix(a0, end + 0.66, q); at.z = mix(0.98, 0.4, q * q) + 4 * h * q * (1 - q);
      pose = along([[0, P.LONG.drive], [0.32, P.LONG.hang], [0.5, P.LONG.hang], [0.84, P.LONG.reach], [1, P.LONG.land]], q);
    } else { const end = LINE + this.at - this.r.full, q = smooth(u * 4); at.feet = false; at.al = end + mix(0.66, 0.12, q); at.z = mix(0.4, 0.24, q); pose = blend(P.LONG.land, P.LONG.sit, q); if (u > 0.95) { const w = smooth((u - 0.95) * 3); at.feet = w > 0.5; at.z = w > 0.5 ? 0 : 0.4; at.al = end - 0.3; pose = blend(P.LONG.sit, this.r.foul ? P.SAD : P.JOY, w); } }
    this.J = S.person(pose, at, this.me, { floor: 0, flat: 0.16 });
    this.drawBits(S);
    if (this.phase === 'sand' && !this.r.foul && u > 0.35) { // the tape
      const e = LINE - this.r.mark, q = smooth((u - 0.35) * 2.6), z = 0.03; S.bar([LINE, WAY + 0.9, z], [mix(LINE, e, q), WAY + 0.9, z], 0.05, '#ffe45c'); if (q > 0.98) { S.bar([e, WAY + 0.5, z], [e, WAY + 1.3, z], 0.05, '#ffe45c'); }
    }
    if (this.result) this.foot(S);
  }
  /** the way they would go now */
  arc(S, al) {
    const a = (this.angle * PI) / 180, good = Math.abs(this.angle - R.ANGLE) < 3.6, x = S.fx, v = 9.2; x.fillStyle = good ? '#5dff6a' : this.angle < R.ANGLE ? '#ffffff' : '#ff7a4d';
    for (let i = 1; i < 26; i++) { const t = i * 0.034, q = S.pt(al - v * cos(a) * t, WAY, 1.05 + v * sin(a) * t - 4.9 * t * t); if (q && q.y < S.pt(al, WAY, 0).y) { const u = good ? 4 : 3; x.fillRect(Math.round(q.x), Math.round(q.y), u, u); } }
  }
  /** the toe and the board, close up */
  foot(S) {
    const x = S.x, r = this.result; this.inset = () => {
      const w = 236, h = 104, X = S.Wu - w - 18, Y = S.tall ? 268 : 92, m = 150, line = X + 168; x.fillStyle = '#10152a'; x.fillRect(X - 5, Y - 5, w + 10, h + 10); x.fillStyle = '#a8452f'; x.fillRect(X, Y, w, h); x.fillStyle = '#8f3826'; x.fillRect(X, Y + 74, w, 30); x.fillStyle = '#fbfaf4'; x.fillRect(line - 0.2 * m, Y + 62, 0.2 * m, 12); x.fillStyle = '#3b7a3a'; x.fillRect(line, Y + 62, 22, 12); x.fillStyle = '#ffe45c'; x.fillRect(line - 1, Y + 20, 3, 54);
      const g = clamp(this.at ?? r.gap, -0.35, 0.62), t = Math.round(line - g * m), c = this.me.look.shoe; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = '#10152a'; x.fillRect(t - 47, Y + 35, 50, 29); x.fillRect(t - 45, Y + 10, 22, 30); x.fillStyle = this.me.look.skin; x.fillRect(t - 42, Y + 0, 16, 36); x.fillStyle = '#f1efe8'; x.fillRect(t - 42, Y + 26, 16, 9); x.fillStyle = c; x.fillRect(t - 44, Y + 38, 30, 18); x.fillRect(t - 20, Y + 44, 20, 12); x.fillStyle = '#f4f2ea'; x.fillRect(t - 44, Y + 56, 44, 5); x.restore();
      x.textAlign = 'left'; S.text(r.foul === 'Ran through' ? 'Ran through' : r.foul ? `Over by ${max(1, Math.round(-this.at * 100))} cm` : `${Math.round(this.at * 100)} cm behind`, X + 8, Y + 98, 24, r.foul ? '#ffb3a3' : '#fff');
    };
  }
  lane() {
    if (this.phase === 'run') { const t = this.gap < 0 ? this.gap / (this.speed(9) * R.SLOW[this.push]) : until({ gap: this.gap, t: this.t }, (s, d) => { const g = d * this.slow(s.gap); s.t += g; s.gap -= this.speed(s.t) * g; }, (s) => s.gap <= 0), v = this.speed(9) * R.SLOW[this.push]; return { hold: [t - 0.1 / v, (R.ANGLE - R.ANGLE0) / R.climbRate(this.push)], early: 0.2 / v, press: 'Press' , live: this.gap < 3.4, red: true, win: 3.6 / R.climbRate(this.push) }; }
    if (this.phase === 'hold') return { held: true, hold: [-this.since, (R.ANGLE - R.ANGLE0) / R.climbRate(this.push)], win: 3.6 / R.climbRate(this.push), early: 0 };
    return null;
  }
  words() {
    const r = this.result; if (r.foul) return r.foul === 'Ran through' ? 'You never pressed at the board.' : `Your toe was ${max(1, Math.round(-this.at * 100))} cm over the line. It would have been ${f2(R.longJump(this.me.M, { push: this.push, gap: 0, angle: this.angle, form: this.form }).mark)}.`;
    const g = Math.round(this.at * 100), a = this.angle - R.ANGLE; return `${g < 5 ? `Right on the line, ${g} cm to spare` : `${g} cm of it lost behind the line`}. ${Math.abs(a) < 3.6 ? 'A perfect angle.' : a < 0 ? 'A bit flat: hold longer.' : 'Too steep: let go sooner.'}`;
  }
}

// ------------------------------------------------------------------ high jump
const BAR = 49.2, MAT = 0.7, UP = 2.02, TK = { al: BAR - R.TAKE, ac: -0.75 }, HEAD = (50 * PI) / 180, RAD = 8;
/** the way to the takeoff: a straight, then a bend to the left. s: how far still to go */
function curve(s) {
  const c = { al: TK.al - RAD * sin(HEAD), ac: TK.ac + RAD * cos(HEAD) }; // (the middle of the bend)
  if (s < 0) return { al: TK.al - s * cos(HEAD), ac: TK.ac - s * sin(HEAD), yaw: HEAD };
  const arc = RAD * HEAD; if (s < arc) { const h = HEAD - s / RAD; return { al: c.al + RAD * sin(h), ac: c.ac - RAD * cos(h), yaw: h }; }
  return { al: c.al - (s - arc), ac: c.ac - RAD, yaw: 0 };
}
export class High extends Base {
  static ground = 'high';
  static how = 'Press on the mark and hold. Let go over the bar, to snap your legs clear.';
  static dress(g) {
    const S = [168, 69, 47], n = (X, Y) => ((X * 7919 + Y * 104729) ^ (X * Y * 13)) & 15, tex = (X, Y) => { const k = n(X, Y) === 0 ? 0.93 : 1; return S.map((v) => v * k); };
    g.poly([[33, -12], [43.4, -12], [43.4, 9], [33, 9]], tex); // (the apron out to where the run starts)
    g.line([43.2, -12], [43.2, 9], '#c0604a', 0.5);
    for (let s = 0; s < 14; s += 1) { const a = curve(s), b = curve(s + 0.45); g.line([a.al, a.ac], [b.al, b.ac], '#f3e9d8', 0.8); }
    // the mat
    const [a0, a1, c0, c1] = [BAR + 0.35, BAR + 3.5, -2.9, 2.9];
    g.poly([[a0 - 0.1, c0 - 0.5, 0], [a1 + 0.4, c0 - 0.5, 0], [a1 + 0.4, c1, 0], [a0 - 0.1, c1, 0]], '#4a1d14', 0.4);
    g.rect([a0, a1, c0, c1], (X, Y) => (n(X, Y) === 3 ? [60, 118, 190] : [52, 108, 180]), MAT); g.poly([[a0, c0, 0], [a0, c1, 0], [a0, c1, MAT], [a0, c0, MAT]], '#1f4f8f'); g.poly([[a0, c0, 0], [a1, c0, 0], [a1, c0, MAT], [a0, c0, MAT]], '#275c9f');
    g.line([a0, c0, MAT], [a0, c1, MAT], '#8fc0ee'); g.line([a0, c0, MAT], [a1, c0, MAT], '#8fc0ee'); g.line([a0, c0, 0.36], [a0, c1, 0.36], '#e9edf2', 0.8, 2); g.line([a0, c0, 0.36], [a1, c0, 0.36], '#e9edf2', 0.8, 2);
    g.keep();
  }
  constructor(me, push, form, audio, marks, bar) { super(me, push, form, audio, marks); this.bar = bar; this.v1 = R.curveSpeed(me.M) * [0.93, 0.97, 1, 1.03][push]; this.s = 13.2; this.fall = 0; this.want = R.RISE + 0.07; }
  count(s) { return s / (1.35 + 0.62 * smooth(1 - s / 12)); }
  speed(t) { return this.v1 * (0.35 + 0.65 * (1 - Math.exp(-t / 0.6))); }
  slow(s) { return mix(1, R.SLOW[this.push], smooth((5.5 - s) / 2.8)); }
  step(dt) {
    this.since += dt; const k = R.SLOW[this.push];
    if (this.phase === 'run') {
      const g = dt * this.slow(this.s), was = Math.floor(this.count(this.s)); this.t += g; this.s -= this.speed(this.t) * g; const now = Math.floor(this.count(max(0, this.s))); if (now !== was && this.s > 0) this.audio.step(1 - this.s / 13, now < 5);
      if (this.s < -0.55) { this.to('through'); this.settle({ clear: false, over: -9, why: 'You never took off.' }); this.audio.boo(); }
    } else if (this.phase === 'fly') {
      const g = dt * (this.let === null ? k : max(k, 0.62)); this.air += g; if (this.let === null && this.air > this.want + 0.17) this.release(true);
      if (this.r && !this.knocked && !this.r.clear && this.air > (this.late ? R.RISE + 0.13 : R.RISE - 0.02)) { this.knocked = this.air; this.audio.clang(); }
      if (this.r?.clear && this.r.rattle && this.air > R.RISE + 0.08 && !this.rung) { this.rung = true; this.audio.clang(0.35); }
      if (this.air > 0.96) { this.to('mat'); this.settle(this.r); this.audio.thud(); if (this.r.clear) { this.audio.cheer(1); this.fl = 14; } else this.audio.boo(); }
    } else if (this.phase === 'mat' && this.since > 1.5) this.over = true; else if (this.phase === 'through' && this.since > 1.2) this.over = true;
    if (this.knocked) this.fall += dt;
  }
  press() { if (this.phase !== 'run' || this.s > 2.6) return false; this.off = this.s; this.at = curve(this.s); this.air = 0; this.let = null; this.r = null; this.to('fly'); this.audio.plant(); this.audio.whoosh(); this.pre = R.highJump(this.me.M, { push: this.push, off: this.off, kick: 0, bar: this.bar, form: this.form }); return true; }
  release() { if (this.phase !== 'fly' || this.let !== null) return; this.let = this.air; this.r = R.highJump(this.me.M, { push: this.push, off: this.off, kick: this.air - this.want, bar: this.bar, form: this.form }); this.late = this.pre.over >= -0.012; this.r.kick = this.air - this.want; }
  draw(S) {
    const g = S.gs[this.constructor.ground], u = this.since; { const b = g.pt(BAR, 0, 0).x - min(230, S.W * 0.2), r = this.phase === 'run' ? g.pt(...((c) => [c.al, c.ac])(curve(this.s)), 0).x : b, want = max(b - max(0, 860 - S.W / 2) , min(b, r + S.W * 0.12)); this.camx = this.camx === undefined ? want : this.camx + (want - this.camx) * 0.12; S.begin(g, this.phase === 'run' ? want : this.camx); } if (this.fl) { S.flashes(this.fl); this.fl = 0; }
    const T = S.pt(TK.al, TK.ac, 0); if (T && this.phase === 'run') { const x = S.fx, p = Math.round(1 + 2 * (0.5 + 0.5 * sin(S.t * 9))); x.fillStyle = '#ffe45c'; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) x.fillRect(Math.round(T.x + a * (10 + p)) - (a ? 4 : 1), Math.round(T.y + b * (4 + p * 0.5)) - (a ? 1 : 0), a ? 8 : 3, a ? 3 : 2); }
    const post = (s) => { S.bar([BAR, s * UP, 0], [BAR, s * UP, max(this.bar + 0.25, 2.2)], 0.06, '#e9e7de', undefined, 6, true); S.bar([BAR - 0.35, s * UP, 0.03], [BAR + 0.35, s * UP, 0.03], 0.07, '#3b4150'); S.bar([BAR, s * UP, this.bar - 0.05], [BAR, s * (UP - 0.09), this.bar - 0.05], 0.05, '#c4361f'); };
    const bar = () => { let z = this.bar, tilt = 0, al = BAR; const f = this.fall; if (this.knocked) { z = max(MAT + 0.05, z - 4.9 * f * f * 0.7); tilt = min(0.5, f * 1.4) * (z > MAT + 0.06 ? 1 : 0.25); al = BAR + min(0.9, f * 1.4); } else if (this.rung) z += sin(this.since * 60) * 0.012 * max(0, 1 - (this.air - R.RISE) * 2) * (this.phase === 'fly' ? 1 : 0); S.bar([al - tilt * 0.4, -UP + 0.06, z + tilt * 0.3], [al + tilt * 0.3, UP - 0.06, z - tilt * 0.3 < MAT ? MAT + 0.04 : z - tilt * 0.3], 0.042, '#fff', '#e23b22', 5, true); };
    post(1);
    S.person(this.result ? P.FLAG : P.STAND, { al: BAR - 0.6, ac: 3.6, z: 0, yaw: -PI * 0.6, feet: true }, OFFICIAL, { hold: this.result ? flagHand(this.result.clear ? '#ffffff' : '#d6331f') : undefined });
    let pose, at, o = { floor: 0, flat: 0.24 }, front = true;
    if (this.phase === 'run' || this.phase === 'through') { const q = curve(max(this.s, -0.55)), hard = clamp(this.t, 0, 1), lean = clamp((RAD * HEAD - this.s) / 3, 0, 1) * 13; at = { ...q, z: 0, feet: true }; pose = { ...running(-this.count(max(0, this.s)) * PI, hard * 0.8, 20 - 14 * hard), roll: lean }; if (this.phase === 'run' && this.s < 1.8) pose = blend(pose, P.HIGH.plant, smooth((1.8 - this.s) / 1.8) * 0.9); if (this.phase === 'through') pose = blend(pose, P.SAD, smooth(u * 3)); }
    else {
      const a = min(this.air, 0.96), kick = this.let === null ? 0 : smooth((a - this.let) / 0.16), q = a / R.RISE, over = (this.r ?? this.pre).over + (this.late && this.r && !this.r.clear ? this.r.lost.kick : 0), top = this.bar + 0.17 + clamp(over, -0.55, 0.5), z0 = 1.02;
      let z = a < R.RISE ? z0 + (top - z0) * (1 - (1 - q) ** 2) : top - 4.4 * (a - R.RISE) ** 2 * (1 + (top - 1.4) * 0.35); const w = R.RISE - 0.02; at = { al: this.at.al + 0.08 + (BAR + 0.02 - this.at.al - 0.08) * min(q, 1) + max(0, a - R.RISE) * 3.1, ac: this.at.ac + a * 1.75, z, yaw: HEAD + PI * smooth(a / 0.34) * 0.97 };
      pose = along([[0, P.HIGH.drive], [0.16, P.HIGH.drive], [0.32, P.HIGH.rise], [w, P.HIGH.arch], [0.7, P.HIGH.arch]], a); if (kick) pose = blend(pose, P.HIGH.snap, kick); if (a > 0.72) pose = blend(pose, P.HIGH.back, smooth((a - 0.72) / 0.2));
      at.z = max(at.z, a > 0.6 ? MAT + 0.2 : 0); front = at.al < BAR - 0.05; o = { floor: at.al > BAR + 0.3 ? MAT : 0, flat: 0.3 };
      if (this.phase === 'mat') { const b = Math.abs(sin(u * 9)) * Math.exp(-u * 5) * 0.16; at.z = MAT + 0.2 + b; pose = blend(P.HIGH.back, P.HIGH.fall, smooth(u * 2)); if (u > 0.85) { const q2 = smooth((u - 0.85) * 3); if (q2 > 0.45) { at.z = MAT; at.feet = true; at.yaw = -2.2; pose = blend(P.LONG.sit, this.r.clear ? P.JOY : P.SAD, q2); } } }
    }
    if (front) { bar(); this.J = S.person(pose, at, this.me, o); } else { this.J = S.person(pose, at, this.me, o); bar(); }
    post(-1);
    S.late.push([S.pt(BAR, -UP, max(this.bar + 0.25, 2.2)).x, S.pt(BAR, -UP, max(this.bar + 0.25, 2.2)).y - 7, f2(this.bar), '#ffe45c']);
  }
  lane() {
    const k = R.SLOW[this.push], v = this.speed(9) * k, hold = this.want / k;
    if (this.phase === 'run') return { hold: [this.s < 0 ? this.s / v : until({ s: this.s, t: this.t }, (q, d) => { const g = d * this.slow(q.s); q.t += g; q.s -= this.speed(q.t) * g; }, (q) => q.s <= 0), hold], early: 0.24 / v, press: 'Press', live: this.s < 2.6, win: 0.05 / k, both: true };
    if (this.phase === 'fly' && this.let === null) return { held: true, hold: [-this.air / k, hold], win: 0.05 / k, early: 0 };
    return null;
  }
  words() {
    const r = this.result; if (r.why) return r.why; const o = Math.round(this.off * 100), side = Math.abs(o) < 14 ? 'Takeoff on the mark.' : o > 0 ? `You took off ${o} cm early.` : `You took off ${-o} cm late, too close to the bar.`, k = Math.abs(r.kick) < 0.05 ? 'Legs snapped up on time.' : r.kick < 0 ? 'You let go too soon and your hips dropped.' : 'You let go too late with your legs.', c = Math.round(r.over * 100);
    return `${r.clear ? (c <= 1 ? 'It shook, and it stayed up.' : `Over it by ${c} cm.`) : `${Math.max(1, -c)} cm short.`} ${side} ${k}`;
  }
}

// ------------------------------------------------------------------ discus
const RING = { al: -51.2, ac: -8 }, HOT = '#ffe45c';
const deg = (r) => (r * 180) / PI;
export class Discus extends Base {
  static ground = 'ring';
  static how = 'Tap the first beat. Press the second and hold. Let go down the middle.';
  static dress(g, M) {
    const P2 = (d, a) => [RING.al + d * cos(a), RING.ac + d * sin(a)], S = (R.SECTOR * PI) / 180, near = g.name === 'ring';
    const lo = M < 45 ? 20 : 40; for (let d = lo; d <= 80; d += near ? 10 : 5) for (let i = -10; i < 10; i++) g.line(P2(d, (i / 10) * S), P2(d, ((i + 1) / 10) * S), '#ffffff', d % 10 ? 0.28 : 0.75);
    for (const s of [-1, 1]) g.line(P2(near ? 1.3 : g.C.cam[0] - RING.al + 5, s * S), P2(84, s * S), '#ffffff', 0.95, near ? 1 : 2);
    if (near) { const c = (r, n = 40) => Array.from({ length: n }, (_, i) => [RING.al + r * cos((i / n) * 2 * PI), RING.ac + r * sin((i / n) * 2 * PI)]); g.poly(c(1.95), '#7d7b75'); g.poly(c(1.32), '#f4f2ea'); g.poly(c(1.2), (X, Y) => ((X * 7919 + Y * 104729) & 7 ? [168, 166, 158] : [158, 156, 148])); }
    g.keep();
  }
  constructor(...a) { super(...a); this.a = R.TURN.from; this.q = []; this.held = false; this.blip = 0; this.wait = 0.35; this.grounds = null; }
  slow() { return R.SLOW[this.push]; }
  step(dt) {
    this.since += dt; this.blip = max(0, this.blip - dt * 3);
    if (this.phase === 'run') {
      if (this.wait > 0) { this.wait -= dt; return; }
      const w = R.turnSpeed(this.a, this.q); this.a += w * this.slow() * dt; const b = R.TURN.beat;
      if (this.q.length === 0 && this.a > b[0] + 1.5) { this.q.push(0); this.audio.miss(); }
      if (!this.held && this.a > 1.1) { this.q[1] ??= 0; this.go(); }
      if (this.held && this.a > 1.2) this.go();
    } else if (this.phase === 'fly') { this.u = this.since / this.T; if (this.u >= 1) this.land(); }
    else if (this.phase === 'cage' && this.since > 1.6) this.over = true; else if (this.phase === 'down' && this.since > 1.7) this.over = true;
  }
  press() {
    if (this.phase !== 'run' || this.held) return false; const i = this.q.length, b = R.TURN.beat[i] ?? R.TURN.beat[1], e = (this.a - b) / R.turnSpeed(b, this.q); if (i < 2 && e < -0.22) return false;
    if (i < 2) this.q.push(R.beatOf(e)); this.said = this.q[i] > 0.8 ? 'Good' : e < 0 ? 'Early' : 'Late'; this.blip = 1; this.audio.beat(i, this.q[i] ?? 0); if (i >= 1) this.held = true; return true;
  }
  release() { if (this.phase === 'run' && this.held) this.go(); }
  go() {
    this.at = this.a; this.r = R.discus(this.me.M, { push: this.push, q: [this.q[0] ?? 0, this.q[1] ?? 0], dir: -deg(this.a), form: this.form }); this.audio.whoosh(); this.kick = 0;
    if (this.r.cage) { this.to('cage'); this.settle(this.r); this.audio.net(); this.audio.boo(); } else { this.T = 2.5; this.u = 0; this.to('fly'); }
  }
  land() { this.to('down'); this.settle(this.r); this.audio.thud(); if (this.r.foul) this.audio.boo(); else { this.audio.cheer(this.r.mark >= this.me.M ? 1 : 0.5); } }
  /** where the disc is: from the ring to the ground, and then along it */
  disc(u) { const d = -(this.r.dir * PI) / 180, D = this.r.full, s = min(1, u); return [RING.al + 1 + (D - 1) * s * cos(d), RING.ac + (D - 0.0) * s * sin(d), 1.5 * (1 - s) + 0.15 * D * 4 * s * (1 - s)]; }
  body(S) {
    const a = this.phase === 'run' ? this.a : this.at + min(1.5, this.since * 5), q = clamp((a - R.TURN.from) / -R.TURN.from, 0, 1), x = RING.al - 0.72 + 1.35 * smooth(q * 1.05), at = { al: x, ac: RING.ac + sin(q * PI) * 0.15, z: 0, yaw: a, feet: true };
    const wind = this.wait > 0 ? P.DISC.wind : along([[-9.6, P.DISC.wind], [-7.6, P.DISC.spinA], [-5.6, P.DISC.spinB], [-3.6, P.DISC.spinA], [-2.2, P.DISC.spinB], [-1.0, P.DISC.power], [-0.35, P.DISC.power], [0.12, P.DISC.let]], a);
    const pose = this.phase === 'run' ? wind : along([[0, P.DISC.let], [0.5, P.DISC.after], [0.8, P.DISC.after], [1.3, P.STAND]], this.since), hold = this.phase === 'run' ? { hand: 1, draw: (c, p) => { const r = max(4, p.k * 0.13); c.fillStyle = '#10152a'; c.beginPath(); c.ellipse(p.x, p.y, r + 1.5, r * 0.62 + 1.5, 0, 0, 7); c.fill(); c.fillStyle = '#f2c200'; c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.6, 0, 0, 7); c.fill(); } } : undefined;
    return S.person(pose, at, this.me, { hold, floor: 0, flat: 0.36 });
  }
  cage(S, front) {
    const x = S.fx, R0 = 3.6, Hc = 5.2, n = 12, pts = Array.from({ length: n + 1 }, (_, i) => { const t = PI * 0.24 + (i / n) * PI * 1.52; return [RING.al + cos(t) * R0, RING.ac + sin(t) * R0, t]; });
    const hit = this.phase === 'cage' ? this.since : 9;
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[i + 1], isFront = (p[0] + q[0]) / 2 < RING.al - 0.8; if (isFront !== front) continue; const A = S.pt(p[0], p[1], 0), B = S.pt(q[0], q[1], 0), C = S.pt(q[0], q[1], Hc), D = S.pt(p[0], p[1], Hc); if (!A || !B || !C || !D) continue;
      x.fillStyle = front ? 'rgba(235,240,245,.13)' : 'rgba(225,232,238,.2)'; const N = 9, M = 5; for (let k = 1; k < M; k++) { const u = k / M, X = mix(A.x, B.x, u), y0 = mix(D.y, C.y, u), y1 = mix(A.y, B.y, u), w = hit < 1 ? Math.round(sin(hit * 30 + i) * 3 * (1 - hit)) : 0; x.fillRect(Math.round(X) + w, Math.round(y0), 1, Math.round(y1 - y0)); } for (let k = 1; k < N; k++) { const u = k / N, m = Math.abs(B.x - A.x), l = min(A.x, B.x), left = A.x < B.x; for (let X = 0; X < m; X += 2) { const v = left ? X / m : 1 - X / m; x.fillRect(Math.round(l + X), Math.round(mix(mix(A.y, D.y, u), mix(B.y, C.y, u), v)), 2, 1); } } }
    pts.forEach((p, i) => { const isFront = p[0] < RING.al - 0.8; if (isFront !== front || !(i % 2)) return; S.bar([p[0], p[1], 0], [p[0], p[1], Hc], 0.07, front ? '#4b5363' : '#3a4150'); });
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[i + 1]; if ((p[0] + q[0]) / 2 < RING.al - 0.8 === front) S.bar([p[0], p[1], Hc], [q[0], q[1], Hc], 0.05, '#4b5363'); }
  }
  draw(S) {
    const far = this.grounds?.far, cut = (this.phase === 'fly' && this.u > 0.46) || this.phase === 'down';
    if (cut && far) {
      S.begin(far, far.pt(RING.al + this.me.M, RING.ac - this.r.full * sin((this.r.dir * PI) / 180) * 0.35, 0).x); for (const m of this.marks ?? []) if (m.v) S.flag(RING.al + m.v, RING.ac + m.v * sin((m.dir ?? 0) * -PI / 180), m.col, 2.2, f2(m.v)); this.meters(S, far);
      S.person(this.result ? P.FLAG : P.STAND, { al: RING.al + this.me.M + 5, ac: RING.ac + this.me.M * 0.3 + 4, z: 0, yaw: PI * 1.1, feet: true }, OFFICIAL, { hold: this.result ? flagHand(this.r.foul ? '#d6331f' : '#ffffff') : undefined });
      const D = this.disc(this.u ?? 1); if (this.phase === 'down') { const b = this.since; D[0] += 1.6 * (1 - Math.exp(-b * 3)); D[2] = Math.abs(sin(b * 9)) * Math.exp(-b * 6) * 0.7; const L = this.disc(1); S.flag(L[0], L[1], this.r.foul ? '#d6331f' : HOT, 2.2); }
      this.saucer(S, D); return;
    }
    S.begin(S.gs.ring, S.gs.ring.pt(RING.al, RING.ac, 0).x); this.cage(S, false);
    if (this.phase === 'run') this.aim(S); this.meters(S, S.gs.ring);
    if (this.phase === 'fly' && !cut) this.saucer(S, this.disc(this.u));
    this.J = this.body(S);
    if (this.phase === 'cage') { const d = -(this.r.dir * PI) / 180, t = min(1, this.since * 7), z = t < 1 ? 1.5 + t * 0.5 : max(0.05, 2 - (this.since - 0.14) ** 2 * 6), k = 3.4 * t * (t < 1 ? 1 : max(0.8, 1 - (this.since - 0.14) * 0.3)); this.saucer(S, [RING.al + k * cos(d), RING.ac + k * sin(d), z]); if (this.since < 0.05) S.shake = 0.8; }
    this.cage(S, true);
  }
  meters(S, g) { const s = (R.SECTOR * PI) / 180; let y; for (let d = this.me.M < 45 ? 20 : 40; d <= 80; d += 10) { let t = s, p; do { p = S.pt(RING.al + d * cos(t), RING.ac - d * sin(t), 0); t -= 0.02; } while (p && p.x > S.W / 2 - 26 && t > 0); if (p && p.d > 9 && (y === undefined || Math.abs(p.y - y) > 15) && (y = p.y)) S.late.push([p.x + 16, p.y + 5, String(d), '#ffffff']); } }
  saucer(S, D) { const q = S.pt(...D), g = S.pt(D[0], D[1], 0); if (!q) return; const x = S.fx, r = min(9, max(3, q.k * 0.17)); if (g) { x.fillStyle = 'rgba(12,20,16,.45)'; x.fillRect(Math.round(g.x - r), Math.round(g.y), Math.round(r * 2), max(2, Math.round(r * 0.5))); } const el = (R1, c, dy = 0, k = 0.5) => { const n = Math.round(R1 * k); x.fillStyle = c; for (let y = -n; y <= n; y++) { const w = Math.round(R1 * Math.sqrt(max(0, 1 - (y / (n + 0.6)) ** 2))); x.fillRect(Math.round(q.x) - w, Math.round(q.y) + y + dy, w * 2, 1); } }; el(r + 1.5, '#10152a'); el(r, '#f2c200'); el(r * 0.6, '#fff2ad', -1, 0.3); }
  /** where it would go, let go now */
  aim(S) {
    const last = this.a > R.TURN.beat[1] - 0.4, a = this.a, ok = last && Math.abs(deg(a)) < R.SECTOR, x = S.fx; for (let d = 1.7; d < (last ? 26 : 3.2); d *= last ? 1.09 : 1.12) { const q = S.pt(RING.al + d * cos(a), RING.ac + d * sin(a), 0.02); if (q && q.d > 1) { x.fillStyle = ok ? '#5dff6a' : last ? '#ffffff' : 'rgba(255,255,255,.7)'; const u = max(2, Math.round(q.k * 0.07)); x.fillRect(Math.round(q.x), Math.round(q.y), u * 2, u); } }
    const b = R.TURN.beat[this.q.length]; if (b !== undefined && !this.held) { const q = S.pt(RING.al + 1.62 * cos(b), RING.ac + 1.62 * sin(b), 0.02); if (q) { x.fillStyle = HOT; x.fillRect(Math.round(q.x) - 6, Math.round(q.y) - 2, 12, 5); } }
  }
  lane() {
    if (this.phase !== 'run') return null; const k = this.slow(), tt = (to) => this.wait + until({ a: this.a }, (s, d) => { s.a += R.turnSpeed(s.a, this.q) * k * d; }, (s) => s.a >= to), win = (10 * PI) / 180 / R.turnSpeed(0, this.q) / k, B = R.TURN.beat, b2 = this.held ? 0 : this.q.length > 1 ? null : this.a > B[1] ? -(this.a - B[1]) / R.turnSpeed(B[1], this.q) / k : tt(B[1]), end = this.a >= 0 ? -this.a / R.turnSpeed(0, this.q) / k : tt(0);
    return { tap: this.q.length === 0 ? (this.a > B[0] ? -(this.a - B[0]) / R.turnSpeed(B[0], this.q) / k : tt(B[0])) : null, hold: this.held ? [-9, end + 9] : [b2 ?? 0, end - (b2 ?? 0)], held: this.held, early: 0.035 / k, both: true, press: 'Press and hold', win, live: true };
  }
  words() {
    const r = this.result, d = Math.round(Math.abs(r.dir)), side = r.dir > 0 ? 'right' : 'left', when = r.dir > 0 ? 'too soon' : 'too late'; const b = this.q.map((q, i) => [`first`, `second`][i] + (q > 0.8 ? ' beat good' : q > 0.35 ? ' beat a little off' : ' beat missed')).join(', '); const B = b[0].toUpperCase() + b.slice(1);
    return r.foul ? `Let go ${when}: ${d}° to the ${side}. ${r.cage ? '' : 'The sector ends at 17°. '}${B}.` : `${d < 4 ? 'Straight down the middle.' : `${d}° to the ${side}.`} ${B}.`;
  }
}
