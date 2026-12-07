// Chase camera: the race seen from just behind a runner.
//
// The course becomes a 3D ribbon. Its plan comes from the course map, scaled so
// one loop is exactly the lap length. Narrow trails get gentle bends so woods
// sections wind the way trails do. Height comes from the real elevation profile,
// lightly exaggerated so the climbs read on screen. Ground is drawn far-to-near
// as strips. Anything beyond a crest is clipped at the crest line, the way old
// road-racing games did it.

import { clamp, mix, shade, rgba, RNG, fmtTime } from '../util.js';
import { buildPlan, angDiff } from '../sim/plan.js';
import { placeLandmarks } from './landmarks.js';
import { standAt, standKind, trackProps, drawMast, drawBoard, boardInfo } from './stadium.js';
import { drawRunnerBack, drawSpectatorFront, kitFor, fallAmount } from './runner.js';
import { ovalOf, bankLift, bankAmount } from '../data/oval.js';
import { chaseGround, chaseItems, chaseBarrier, standPush, runnerShift, jumpPose, hurdleAmount } from './steeple.js';
import { ChaseScenery } from './chaseScenery.js';
import { chasePlan } from './chasePlan.js';
import { sunGlow, easeTo } from './skyEase.js';
import { chaseTrackside, chaseInfield, chaseLanes, chaseTrackGrain, chaseInfieldItems, drawInfieldItem, hallBanners, lampGlow } from './trackScenery.js';

const TAU = Math.PI * 2;
const EX = 1.8; // vertical exaggeration
const PITCH_FOLLOW = 0.35; // how much the camera tilts with the slope ahead (1 = fully, which flattens hills)
const BACK = 7.5, UP = 2.35, NEAR = 0.35;
// On a banked bend the camera rolls with the track, by this share of the bank as drawn (the
// bank is exaggerated like the hills), so the bend still looks banked and the hall tilts.
const ROLL_FOLLOW = 0.35;
const BEHIND_EASE = 30; // metres behind the start line over which the bend the start is on eases out
// course marking: rope on thin stakes every STAKE metres, sagging between them
const ROPE = '#f1eee6', STAKE = 6, ROPE_NEAR = 158;
const H1 = (i, salt) => {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
const SURF = { paved: '#8e8e88', gravel: '#a39a8a', sand: '#d8c39a' };

export class ChaseView {
  constructor(scene) { this.sc = scene; this.ready = false; }

  // ---------------------------------------------------------------- geometry
  build() {
    const sc = this.sc, tr = sc.track, course = sc.course;
    // (cross country: with bends tighter than the course is wide eased out, chasePlan.js)
    const plan = sc.race.plan || buildPlan(course, tr);
    Object.assign(this, course.track ? plan : chasePlan(plan));
    this.geom = course.track ? ovalOf(course) : null;
    this.indoor = !!course.indoor;
    if (this.indoor) this.hall = this.buildHall();
    this.lms = placeLandmarks(course, this);
    this.scn = course.track ? null : new ChaseScenery(this); // cross country: ground, sky and race-day scenery
    // trees' sprites, then the trees themselves (plant)
    const kinds = sc.treeKinds;
    this.spr = {};
    if (this.scn) this.spr = this.scn.treeSprites(kinds);
    else for (const kd of kinds) { this.spr[kd] = []; for (let i = 0; i < 6; i++) this.spr[kd].push(sc.makeTree(kd, new RNG(sc.seed + i * 17), 360)); }
    this.plant();
    // a track's stands are textured from trackScenery.js; masts and the scoreboard stand round it
    if (sc.course.track) this.props = trackProps(course);
    this.ready = true;
  }

  // Where the mills and trees stand (no canvas needed): this.millSide, and the trees in
  // this.buckets by lap position, 8 m to a bucket.
  plant() {
    const sc = this.sc, tr = sc.track, course = sc.course, lap = tr.lap;
    const { X, Y, TX, TY, hwL, terrL } = this;
    // a coarse grid of the course so scenery never lands on it
    const cell = 25, grid = new Map();
    const key = (cx, cy) => cx * 100003 + cy;
    for (let p = 0; p < lap; p += 4) { const kk = key(Math.floor(X[p] / cell), Math.floor(Y[p] / cell)); (grid.get(kk) || grid.set(kk, []).get(kk)).push(p); }
    const clear = (x, y, margin) => {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const list = grid.get(key(cx + i, cy + j)); if (!list) continue;
        for (const p of list) if (Math.hypot(X[p] - x, Y[p] - y) < hwL[p] + margin) return false;
      }
      return true;
    };
    // mills stand on the right of the course where there's room, else on the left
    this.millSide = new Map();
    const millAt = [];
    for (const f of tr.features) if (f.type === 'mill') {
      const p = Math.round(((tr.offset + f.at) % lap + lap) % lap);
      const ok = (side) => [0, 6, 12].every((o) => { const q = (p + o) % lap, d = hwL[q] + 10; return clear(X[q] + TY[q] * side * d, Y[q] - TX[q] * side * d, 4); });
      const side = ok(1) || !ok(-1) ? 1 : -1, q = (p + 2) % lap, d = hwL[q] + 10;
      this.millSide.set(f, side);
      millAt.push([X[q] + TY[q] * side * d, Y[q] - TX[q] * side * d]);
    }
    // trees, bucketed by lap position
    const th = sc.theme, kinds = sc.treeKinds, xc = !course.track; // cross country: the scenery's own trees (ChaseScenery)
    this.buckets = Array.from({ length: Math.ceil(lap / 8) + 1 }, () => []);
    const elevLap = (p) => tr.elev[clamp(Math.round(((p - tr.offset) % lap + lap) % lap), 0, tr.D)];
    const sparse = th.trees === 'bare' || th.trees === 'poplar' || th.trees === 'palm' ? 0.08 : 0.13;
    // a stadium bowl: no trees inside it. Where the outside of the track has stands (and
    // for a little way either side of them) there is nothing but the stands.
    const stands = course.stands || [];
    const inBowl = (p) => stands.some(([p0, p1]) => { for (const q of [p, p + lap, p - lap]) if (q >= p0 - 30 && q < p1 + 30) return true; return false; });
    for (let p = 0; p < lap; p += 3) {
      const t = terrL[p], woods = t === 'woods', trail = !woods && hwL[p] < 6;
      for (const side of [-1, 1]) {
        if (course.track && (side < 0 || inBowl(p) || course.indoor)) continue; // the infield, the stands, a roof
        const tries = course.track ? [[0.12, 40, 40]] : woods ? [[0.82, 0.8, 5], [0.7, 7, 24]] : trail ? [[0.3, 3, 18]] : [[sparse, 8, 42]];
        tries.forEach(([pr, d0, dr], ti) => {
          const salt = 40 + ti * 7 + (side > 0 ? 3 : 0);
          if (H1(p, salt) > pr) return;
          const dist = hwL[p] + d0 + H1(p, salt + 1) * dr;
          const along = (H1(p, salt + 2) - 0.5) * 3;
          const x = X[p] + TY[p] * side * dist + TX[p] * along, y = Y[p] - TX[p] * side * dist + TY[p] * along;
          if (!clear(x, y, 1.2) || millAt.some(([mx, my]) => Math.hypot(x - mx, y - my) < 13)) return;
          this.buckets[Math.floor(p / 8)].push({ p, x, y, z: elevLap(p) * EX, h: (xc ? (woods ? 10.5 : 7.5) + H1(p, salt + 3) * 6 : (woods ? 13 : 8.5) + H1(p, salt + 3) * 7), kind: kinds[Math.floor(H1(p, salt + 4) * kinds.length)], v: Math.floor(H1(p, salt + 5) * 6) });
        });
      }
    }
  }

  lapPos(s) { return ((this.sc.track.offset + s) % this.lap + this.lap) % this.lap; }
  at(s) {
    // behind the start line the course runs on back along the start direction: the lap wraps
    // onto the finish straight there, which can meet the start at a right angle and put the
    // camera off to the side before the gun
    if (s < 0) return this.behind(s);
    const p = this.lapPos(s), i = Math.floor(p), j = (i + 1) % this.lap, f = p - i;
    const { X, Y, TX, TY } = this;
    let tx = TX[i] + (TX[j] - TX[i]) * f, ty = TY[i] + (TY[j] - TY[i]) * f; const L = Math.hypot(tx, ty) || 1;
    return { x: X[i] + (X[j] - X[i]) * f, y: Y[i] + (Y[j] - Y[i]) * f, tx: tx / L, ty: ty / L, k: this.K[i] + (this.K[j] - this.K[i]) * f };
  }
  // Behind the start line: the bend the course starts on eases out over BEHIND_EASE metres
  // back from the line, then runs straight. Cut off straight at the line, anyone off the centre
  // of a start on a bend (the camera too) changed speed there at a stroke, and those squeezed
  // in on its inside (side) changed direction. Worked out a metre at a time back to 200 m.
  behind(s) {
    const B = (this._behind ||= (() => {
      const a = this.at(0), a1 = this.at(1), n = 200, x = new Float64Array(n + 1), y = new Float64Array(n + 1), h = new Float64Array(n + 1), k = new Float64Array(n + 1);
      x[0] = a.x; y[0] = a.y; h[0] = Math.atan2(a.ty, a.tx);
      // the bend's curvature (k, which squeezes the inside: side) and how fast the heading turns
      // (the plan's direction, smoothed a little differently) each go on from the line as they
      // arrive at it, value and slope, and ease to nothing: a step in either, or in how fast
      // either changes, moved anyone off the centre sideways at the line
      const L = BEHIND_EASE, ease = (v0, d0) => (m) => { if (m >= L) return 0; const t = m / L; return (2 * t ** 3 - 3 * t * t + 1) * v0 - (t ** 3 - 2 * t * t + t) * L * d0; };
      const t0 = angDiff(Math.atan2(a1.ty, a1.tx), h[0]), a2 = this.at(2), t1 = angDiff(Math.atan2(a2.ty, a2.tx), Math.atan2(a1.ty, a1.tx));
      const kAt = ease(a.k, a1.k - a.k), turn = ease(t0, t1 - t0);
      k[0] = a.k;
      for (let m = 1; m <= n; m++) {
        k[m] = kAt(m);
        const hm = h[m - 1] - (turn(m - 1) + turn(m)) / 2; // (left bends positive: going back, the heading unwinds)
        h[m] = hm;
        const hh = (h[m - 1] + hm) / 2;
        x[m] = x[m - 1] - Math.cos(hh); y[m] = y[m - 1] - Math.sin(hh);
      }
      return { x, y, h, k, n };
    })());
    const u = -s;
    if (u >= B.n) { const c = Math.cos(B.h[B.n]), sn = Math.sin(B.h[B.n]), e = u - B.n; return { x: B.x[B.n] - c * e, y: B.y[B.n] - sn * e, tx: c, ty: sn, k: 0 }; }
    const m = Math.floor(u), f = u - m, hd = B.h[m] + (B.h[m + 1] - B.h[m]) * f;
    return { x: B.x[m] + (B.x[m + 1] - B.x[m]) * f, y: B.y[m] + (B.y[m + 1] - B.y[m]) * f, tx: Math.cos(hd), ty: Math.sin(hd), k: B.k[m] + (B.k[m + 1] - B.k[m]) * f };
  }
  // world point at a lateral offset (metres right of the centre line). On the inside of a
  // bend tighter than the course is wide, offsets are squeezed smoothly short of the
  // bend's centre, so the inside tape never folds back and runners keep their order.
  side(a, off) {
    if (off * a.k < 0) {
      const lim = 0.75 / Math.abs(a.k), u = Math.abs(off), knee = lim * 0.5;
      if (u > knee) off = Math.sign(off) * (knee + (lim - knee) * Math.tanh((u - knee) / (lim - knee)));
    }
    return [a.x + a.ty * off, a.y - a.tx * off];
  }
  z(s) { const tr = this.sc.track; return tr.elevAt(clamp(s, 0, tr.D)) * EX; }
  // the height of a banked bend above the kerb, `off` metres right of the centre line
  // (the kerb is on the left), exaggerated like the hills
  bank(s, off) { const g = this.geom; return g?.bank ? bankLift(g, this.lapPos(s), off + this.hw(s)) * EX : 0; }
  // how far (radians, on screen) a figure standing at `off` on sample q leans in on a banked
  // bend, standing square to the surface as drawn rather than upright; 0 elsewhere
  bankLean(s, q, off, h, p) {
    const g = this.geom;
    if (!g?.bank || !p) return 0;
    const k = bankAmount(g, this.lapPos(s));
    if (k < 0.01) return 0;
    const ph = Math.atan(EX * Math.tan((g.bank * Math.PI) / 180) * k), z0 = q.z + h + this.bank(s, off);
    const [x0, y0] = this.side(q.a, off), [x1, y1] = this.side(q.a, off - Math.sin(ph));
    const up = this.proj(x0, y0, z0 + 1), sq = this.proj(x1, y1, z0 + Math.cos(ph));
    if (!up || !sq) return 0;
    return Math.atan2(sq.x - p.x, p.y - sq.y) - Math.atan2(up.x - p.x, p.y - up.y);
  }

  // An indoor hall: a box round the oval just outside the stands, with its roof above.
  buildHall() {
    const { X, Y } = this, g = this.geom, lap = this.lap;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let p = 0; p < lap; p++) { x0 = Math.min(x0, X[p]); x1 = Math.max(x1, X[p]); y0 = Math.min(y0, Y[p]); y1 = Math.max(y1, Y[p]); }
    const dep = Math.max(6, ...(this.sc.course.stands || []).map((st) => st[2]));
    const m = g.lanes * g.laneW / 2 + 3.5 + dep + 1.5;
    const ht = Math.max(14, ...(this.sc.course.stands || []).map((st) => st[3] + 6)) * EX * 0.75;
    return { x0: x0 - m, x1: x1 + m, y0: y0 - m, y1: y1 + m, h: ht, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, long: x1 - x0 > y1 - y0 };
  }
  // the hall seen from the camera: walls, the underside of the roof, the trusses across it
  // and the banks of lights hung from them, in place of the sky
  drawHall(ctx, W, horizon, fog) {
    const hl = this.hall, z0 = this.cam.z - 2.35, H = hl.h;
    // ceiling above the horizon, the floor below
    const g = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizon));
    g.addColorStop(0, '#121418'); g.addColorStop(1, '#2b2e35');
    ctx.fillStyle = g; ctx.fillRect(-W * 0.3, -W * 0.3, W * 1.6, Math.max(0, horizon + 2 + W * 0.3)); // past the edges, for a rolled camera
    const seg = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
    const corners = [[hl.x0, hl.y0], [hl.x1, hl.y0], [hl.x1, hl.y1], [hl.x0, hl.y1]];
    // the walls, in strips so the near plane clips them cleanly
    for (let w = 0; w < 4; w++) {
      const pts = seg(corners[w], corners[(w + 1) % 4], 12);
      for (let i = 0; i < 12; i++) {
        const [a, b] = [pts[i], pts[i + 1]];
        this.poly(ctx, [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z0 + H], [a[0], a[1], z0 + H]], i % 2 ? '#2f3239' : '#2c2f36');
      }
    }
    hallBanners(this, ctx, z0); // banners hung along the walls (trackScenery.js)
    // trusses across the short way of the hall every 9 m, and lights hanging under them
    const along = hl.long ? [hl.x0, hl.x1] : [hl.y0, hl.y1];
    ctx.lineCap = 'butt';
    for (let u = along[0] + 6; u < along[1] - 3; u += 9) {
      const A = hl.long ? [u, hl.y0] : [hl.x0, u], B = hl.long ? [u, hl.y1] : [hl.x1, u];
      const P = seg(A, B, 10);
      for (const [zz, lw] of [[H - 0.3, 0.25], [H - 2.0, 0.18]]) {
        for (let i = 0; i < 10; i++) {
          const p1 = this.proj(P[i][0], P[i][1], z0 + zz), p2 = this.proj(P[i + 1][0], P[i + 1][1], z0 + zz);
          if (!p1 || !p2) continue;
          ctx.strokeStyle = fog('#5b606a', p1.d * 0.3); ctx.lineWidth = Math.max(1, lw * p1.k);
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
      }
      for (let i = 1; i < 10; i++) {
        const p = this.proj(P[i][0], P[i][1], z0 + H - 2.6);
        if (!p || p.k < 0.4) continue;
        const lw = 1.6 * p.k, lh = Math.max(1.5, 0.4 * p.k);
        ctx.drawImage(lampGlow(), p.x - lw * 1.6, p.y + lh - lw * 0.8, lw * 3.2, lw * 2.4);
        ctx.fillStyle = '#4a4e56'; ctx.fillRect(p.x - lw / 2, p.y, lw, lh);
        ctx.fillStyle = '#fff8e0'; ctx.fillRect(p.x - lw / 2, p.y + lh * 0.6, lw, lh * 0.4);
      }
    }
  }
  hw(s) { const tr = this.sc.track; return s > tr.D + 2 ? (tr.chute || 10) / 2 : tr.widthAt(clamp(s, 0, tr.D)) / 2; }

  // ---------------------------------------------------------------- camera
  setCamera(dt) {
    const sc = this.sc, race = sc.race;
    const f = sc.follow || race.player || race.leader;
    if (!f) return null;
    const cs = f.s - BACK;
    const hwF = this.hw(f.s);
    const latT = clamp((f.vl ?? f.l) - hwF, -hwF, hwF) + (race.steeple ? runnerShift(race, f.s, false) : 0);
    const jump = this.lastF !== f || this.cs == null || Math.abs(cs - this.cs) > 40;
    this.lastF = f; this.cs = cs;
    // smoothing runs in race time, so the camera keeps up at 8x or 32x just as it does at 1x
    const ease = (rate) => 1 - Math.exp(-dt * rate * Math.max(1, sc.timeScale || 1));
    if (jump) this.lat = latT; else this.lat += (latT - this.lat) * ease(3);
    const c = this.at(cs);
    const [cx, cy] = this.side(c, this.lat);
    const look = this.at(f.s + 12);
    const [lx, ly] = this.side(look, this.lat);
    const camZ = Math.max(this.z(cs), this.z(f.s) - 0.4) + UP + this.bank(cs, this.lat) * 0.8;
    const lzFlat = camZ - UP + 0.85, lz = lzFlat + (this.z(f.s + 12) + 0.85 - lzFlat) * PITCH_FOLLOW;
    const fa = this.at(f.s), [fx, fy] = this.side(fa, this.lat);
    const toF = Math.atan2(fy - cy, fx - cx), toLook = Math.atan2(ly - cy, lx - cx);
    const yawT = toF + clamp(angDiff(toLook, toF), -0.22, 0.22);
    const pitchT = Math.atan2(camZ - lz, Math.hypot(lx - cx, ly - cy));
    if (jump || this.yaw == null) { this.yaw = yawT; this.pitch = pitchT; }
    else {
      this.yaw += angDiff(yawT, this.yaw) * ease(5); this.pitch += (pitchT - this.pitch) * ease(4);
      // never let the runner we follow swing out of shot on a bend
      const off = angDiff(this.yaw, toF), lim = 0.24;
      if (Math.abs(off) > lim) this.yaw = toF + Math.sign(off) * lim;
    }
    // roll with the bank: smoothly into and out of each bend
    const g = this.geom;
    const rollT = g?.bank ? ROLL_FOLLOW * Math.atan(EX * Math.tan((g.bank * Math.PI) / 180)) * (bankAmount(g, this.lapPos(cs)) + bankAmount(g, this.lapPos(f.s))) / 2 : 0;
    if (jump || this.roll == null) this.roll = rollT; else this.roll += (rollT - this.roll) * ease(2.2);
    this.cam = { x: cx, y: cy, z: camZ };
    return f;
  }

  // Scene.warmUp: one piece of what the first frame makes a call, then the first frame itself;
  // true once done
  warmUp() {
    const sc = this.sc;
    if (!this.ready) { this.build(); return false; }
    if (this.scn && !this.warmed) {
      this.lens(sc.W, sc.H - sc.insetBottom);
      if (!this.scn.warm(sc.W, sc.H - sc.insetBottom)) return false;
      this.warmed = true;
    }
    return true;
  }
  // the lens for a picture W wide with Hv of it in view, aimed by setCamera
  lens(W, Hv) {
    this.F = Math.max(W * 0.62, Hv * 0.95);
    this.cx = W / 2; this.cyS = Hv * 0.44;
    this.cy_ = Math.cos(this.yaw); this.sy_ = Math.sin(this.yaw); this.cp_ = Math.cos(this.pitch); this.sp_ = Math.sin(this.pitch);
  }
  // Samples along the course from the camera (cs) to sMax: closer together near the camera.
  samples(cs, sMax) {
    const tr = this.sc.track, D = tr.D, S = [];
    for (let s = cs + 0.6; s <= sMax;) {
      const a = this.at(s), z = this.z(s), hw = this.hw(s);
      const i = tr.idx(clamp(s, 0, D));
      const c = this.proj(a.x, a.y, z);
      const go = tr.goingAt?.(i), mud = go ? go.firm : tr.mudAt(i); // mud lines: firmer beside the churned line
      S.push({ s, a, z, hw, terr: s > D ? 'grass' : tr.terr[i], mud, rut: go ? go.rut : mud, lo: go?.o ?? null, ck: go?.k || 0, g: tr.grade[i], c });
      const ds = s - cs;
      let step = ds < 18 ? 1.5 : ds < 60 ? 3 : ds < 160 ? 6 : 10;
      // where a bank rises or falls, sample closely enough that the surface curves smoothly
      if (this.geom?.bank && ds < 110) { const k = bankAmount(this.geom, this.lapPos(s)); if (k > 0 && k < 1) step = Math.min(step, Math.max(2, ds / 20)); }
      s += step;
    }
    return S;
  }
  // Crest clipping: ground beyond a crest is hidden below the line the nearer ground reaches
  // (clip). Each sample's line (low) is the lowest of its centre and edges on screen, so a wide
  // course seen off-centre on a bend doesn't clip the near ground on the camera's side.
  crests(S, H) {
    const clip = new Float32Array(S.length), low = new Float32Array(S.length), by = new Int32Array(S.length);
    let m = H, mi = -1;
    for (let j = 0; j < S.length; j++) {
      clip[j] = m; by[j] = mi;
      const q = S[j];
      if (!q.c) { low[j] = H; continue; }
      let y = q.c.y;
      for (const off of [-q.hw - 2, q.hw + 2]) { const [x0, y0] = this.side(q.a, off), p = this.proj(x0, y0, q.z + this.bank(q.s, off)); y = p ? Math.max(y, p.y) : H; }
      low[j] = y;
      if (y < m) { m = y; mi = j; }
    }
    return { clip, low, by };
  }
  // The line an item at s is cut off below: the ground in front of its stretch (a crest), or
  // the near edge of its own stretch, whichever is higher on screen. For a thing off the course
  // d is how far away it stands: a line drawn by ground farther away than that doesn't hide it
  // (where the course bends round it or comes back past it).
  cutY(S, clip, low, s, d = Infinity, by = null) {
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const md = (lo + hi) >> 1; if (S[md].s <= s) lo = md; else hi = md; }
    const far = (k) => k >= 0 && S[k].c && S[k].c.d > (d + 1) / 0.93;
    if (!by || d === Infinity || !(far(by[lo]) || far(lo))) return Math.min(clip[lo], low[lo] + 2);
    let y = far(lo) ? Infinity : low[lo] + 2;
    for (let k = 0; k < lo; k++) if (S[k].c && !far(k)) y = Math.min(y, low[k]);
    return y;
  }
  // how far the field beside the course reaches either side of it, as drawn (metres)
  vergeW(q) { return q.terr === 'woods' ? 34 : this.indoor ? 8 : 70; }
  // the trees along the course from just past the camera to sMax, as items to draw
  treeItems(cs, sMax, items = []) {
    const pc = this.lapPos(cs), nb = this.buckets.length;
    for (let bi = Math.floor(pc / 8), c = 0; c < Math.ceil((sMax - cs) / 8) + 2; c++, bi = (bi + 1) % nb) {
      for (const t of this.buckets[bi]) {
        let ds = t.p - pc; if (ds < -this.lap / 2) ds += this.lap;
        const s = cs + ds;
        if (s < cs + 1 || s > sMax) continue;
        items.push({ s, t, k: 'tree', wx: t.x, wy: t.y });
      }
    }
    return items;
  }
  // Things that stand off the course (trees, tents, buses: items with a map position wx, wy)
  // are listed by their own stretch of course. Where the course doubles back they can stand
  // in the strip of field beside a nearer stretch. Strips are drawn far to near, so the
  // nearest strip under a thing is the ground drawn there: the thing is moved to that stretch
  // (s), to be sorted and clipped with it, and stands at its height (z). Left on its own
  // stretch it was cut off along that far stretch's ground line, or a crest before it, and
  // hung in the air over the nearer ground, getting smaller as the camera went away from it.
  // The height of the drawn ground under a point on the map (the strip whose height is nearest
  // near, where two stretches of the course overlap), or near when no strip covers it.
  groundZ(x, y, near) {
    const S = this._S, Q = this._strips;
    if (!S || !Q) return near;
    let best = near, bd = Infinity;
    for (let k = 0; k < S.length - 1 && Q[k]; k++) {
      const q = Q[k];
      if (x < q[8] || x > q[9] || y < q[10] || y > q[11]) continue;
      let inside = false;
      for (let i = 0, j = 3; i < 4; j = i++) {
        const xi = q[2 * i], yi = q[2 * i + 1], xj = q[2 * j], yj = q[2 * j + 1];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (!inside) continue;
      const a = S[k], b = S[k + 1], ax = a.a.x, ay = a.a.y, dx = b.a.x - ax, dy = b.a.y - ay;
      const f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), z = a.z + (b.z - a.z) * f;
      if (Math.abs(z - near) < bd) { bd = Math.abs(z - near); best = z; }
    }
    return best;
  }
  reground(items, S, gap = 20) {
    this._S = S;
    const n = S.length - 1;
    if (n < 1) return;
    // each strip's corners on the map and their bounds
    const Q = (this._strips ||= []);
    for (let k = 0; k < n; k++) {
      const a = S[k], b = S[k + 1], va = a.hw + this.vergeW(a), vb = b.hw + this.vergeW(a);
      const [x0, y0] = this.side(a.a, -va), [x1, y1] = this.side(b.a, -vb), [x2, y2] = this.side(b.a, vb), [x3, y3] = this.side(a.a, va);
      const q = (Q[k] ||= new Float64Array(12));
      q[0] = x0; q[1] = y0; q[2] = x1; q[3] = y1; q[4] = x2; q[5] = y2; q[6] = x3; q[7] = y3;
      q[8] = Math.min(x0, x1, x2, x3); q[9] = Math.max(x0, x1, x2, x3); q[10] = Math.min(y0, y1, y2, y3); q[11] = Math.max(y0, y1, y2, y3);
    }
    for (const it of items) {
      if (it.wx == null) continue;
      const x = it.wx, y = it.wy;
      for (let k = 0; k < n && S[k + 1].s < it.s - gap; k++) {
        const q = Q[k];
        if (x < q[8] || x > q[9] || y < q[10] || y > q[11]) continue;
        // inside the strip's outline (crossing count, so a strip folded on a tight bend still works)
        let inside = false;
        for (let i = 0, j = 3; i < 4; j = i++) {
          const xi = q[2 * i], yi = q[2 * i + 1], xj = q[2 * j], yj = q[2 * j + 1];
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (!inside) continue;
        // where along the strip it stands
        const a = S[k], b = S[k + 1], ax = a.a.x, ay = a.a.y, dx = b.a.x - ax, dy = b.a.y - ay;
        const f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        it.s = a.s + (b.s - a.s) * f; it.z = a.z + (b.z - a.z) * f;
        break;
      }
      // how far away it stands, for cutY
      it.d = this.cs3(x, y, it.z ?? it.t?.z ?? this.z(it.s))[2];
    }
  }

  // world → camera space [right, up, depth]
  cs3(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const fwd = dx * this.cy_ + dy * this.sy_;
    const rt = dx * this.sy_ - dy * this.cy_;
    return [rt, fwd * this.sp_ + dz * this.cp_, fwd * this.cp_ - dz * this.sp_];
  }
  scr(c) { return [this.cx + (c[0] * this.F) / c[2], this.cyS - (c[1] * this.F) / c[2]]; }
  proj(x, y, z) { const c = this.cs3(x, y, z); return c[2] < NEAR ? null : { x: this.cx + (c[0] * this.F) / c[2], y: this.cyS - (c[1] * this.F) / c[2], d: c[2], k: this.F / c[2] }; }
  // fill a world-space polygon, clipped against the near plane
  // seam: also outline it in its own colour by a pixel, so the ground strips meet without a
  // hairline of what's under them showing at the join
  poly(ctx, pts, col, seam = false) {
    const cps = pts.map((p) => this.cs3(p[0], p[1], p[2]));
    const out = [];
    for (let i = 0; i < cps.length; i++) {
      const a = cps[i], b = cps[(i + 1) % cps.length];
      const ain = a[2] >= NEAR, bin = b[2] >= NEAR;
      if (ain) out.push(a);
      if (ain !== bin) { const t = (NEAR - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]); }
    }
    if (out.length < 3) return false;
    ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < out.length; i++) { const [x, y] = this.scr(out[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath(); ctx.fill();
    if (seam) { ctx.strokeStyle = col; ctx.lineWidth = 1 / (ctx.getTransform().a || 1); ctx.lineJoin = 'miter'; ctx.stroke(); }
    return true;
  }

  // ---------------------------------------------------------------- frame
  frame(ctx, dt) {
    const sc = this.sc;
    if (!this.ready) this.build();
    const { W, H, theme: th, track: tr, race } = sc;
    const Hv = H - sc.insetBottom;
    const f = this.setCamera(dt);
    if (!f) return;
    this.lens(W, Hv);
    const horizon = this.cyS - this.F * Math.tan(this.pitch);
    // a roll of the camera turns the whole picture about the centre of view
    const rolled = Math.abs(this.roll || 0) > 1e-4;
    if (rolled) { ctx.save(); ctx.translate(this.cx, this.cyS); ctx.rotate(this.roll); ctx.translate(-this.cx, -this.cyS); }
    const haze = th.sky[1];
    const wxs = sc.race.weather?.state(); // live weather (weather.js), if this race has it
    const fogD = wxs ? Math.max(140, 560 - 420 * wxs.fog - 240 * clamp(wxs.rain / 0.6, 0, 1)) : this.sc.course.weather === 'fog' ? 140 : this.sc.course.weather === 'rain' ? 320 : 560;
    const fog = (col, d) => mix(col, haze, clamp(d / fogD, 0, 1) * 0.82);
    if (this.scn) this.scn.wxs = wxs;

    // sky, sun, clouds, distant land (indoors: the hall)
    if (this.indoor) {
      const gnd = ctx.createLinearGradient(0, horizon, 0, H);
      gnd.addColorStop(0, '#30333a'); gnd.addColorStop(1, shade(th.rough, -0.08));
      ctx.fillStyle = gnd; ctx.fillRect(-W * 0.3, Math.max(-H * 0.3, horizon), W * 1.6, H * 1.6);
      this.drawHall(ctx, W, horizon, (c) => c);
    } else {
    if (this.scn) this.scn.sky(ctx, W, Hv, horizon, wxs);
    else {
      const sky = ctx.createLinearGradient(0, horizon - Hv * 0.6, 0, horizon);
      sky.addColorStop(0, th.sky[0]); sky.addColorStop(1, th.sky[1]);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));
    }
    // the sun's glow: it fades as the sky darkens (eased on screen, so it never blinks out),
    // and is drawn whenever any of it reaches the picture, so it slides in from the edge as
    // the camera turns rather than appearing whole
    const sunAz = th.sun[0] * TAU, dA = angDiff(sunAz, this.yaw);
    const glow = (this.glowE = easeTo(this.glowE, sunGlow(wxs, sc.course.weather), dt));
    const sx = this.cx - Math.tan(clamp(dA, -1.2, 1.2)) * this.F, sR = Hv * 0.45;
    if (glow > 0.01 && Math.abs(dA) < 1.2 && sx > -sR && sx < W + sR) {
      const sy = horizon - (0.75 - th.sun[1]) * Hv * 0.5;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sR);
      g.addColorStop(0, rgba('#fffae6', 0.75 * glow)); g.addColorStop(0.15, rgba('#fff6dc', 0.25 * glow)); g.addColorStop(1, 'rgba(255,246,220,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, horizon + 4);
    }
    const tile = (img, par, bottom, drift = 0) => {
      if (!img) return;
      const tw = img.width / sc.dpr, thh = img.height / sc.dpr;
      let x0 = -((this.yaw * this.F * par + drift) % tw); if (x0 > 0) x0 -= tw;
      for (let x = x0; x < W; x += tw) ctx.drawImage(img, x, bottom - thh, tw, thh);
    };
    if (!this.scn) { sc.farLayers(); tile(sc.cloudTile, 0.5, horizon - Hv * 0.05, sc.time * 5); }
    tile(sc.backTile, 0.85, horizon + 4);
    if (this.scn) this.scn.treeLines(ctx, W, Hv, horizon); else tile(sc.farTreeTile, 0.95, horizon + 3);
    const gnd = ctx.createLinearGradient(0, horizon, 0, H);
    gnd.addColorStop(0, fog(th.rough, fogD)); gnd.addColorStop(0.25, fog(th.rough, fogD * 0.35)); gnd.addColorStop(1, shade(th.rough, -0.08));
    ctx.fillStyle = gnd; ctx.fillRect(0, Math.max(0, horizon), W, H);
    // landmarks: far silhouettes that stay where they are on the map as you turn
    const lmFog = wxs ? wxs.fog > 0.4 : sc.course.weather === 'fog';
    const lmp = [];
    for (const lm of this.lms) {
      const p = this.proj(lm.x, lm.y, (lm.base ?? tr.minE) * EX);
      if (!p || p.d < 40) continue;
      const half = (lm.def.w / 2) * p.k * (lm.zoom || 1);
      if (p.x + half < 0 || p.x - half > W) continue;
      lmp.push([p, lm]);
    }
    lmp.sort((a, b) => b[0].d - a[0].d);
    for (const [p, lm] of lmp) {
      const t = lmFog ? clamp(0.5 + p.d / 1200, 0, 0.85) : clamp(0.12 + p.d / 14000, 0, 0.5);
      // far landmarks are drawn a little larger than life (a long lens), so they read on screen.
      // A low one is stretched as the ground is (heights here are stretched by EX): unstretched,
      // it would sink behind the stretched slopes in front of it, where in life it shows over
      // them. A tall one already stands clear of them, so it keeps nearer its own shape.
      const v = 1 + (EX - 1) * Math.min(1, 40 / lm.def.h);
      // a building is drawn as a flat silhouette, which only works while it is small in the
      // view: close by (the amphitheatre beside the Italica course) it would fill the sky as a
      // flat wedge, so it fades out as it grows past most of the screen's width. Hills and
      // skylines (tall, and meant to fill the view) don't.
      const span = (lm.def.w * p.k * (lm.zoom || 1)) / W, show = lm.def.h >= 150 ? 1 : clamp((1.2 - span) / 0.5, 0, 1);
      if (!show) continue;
      ctx.save(); ctx.globalAlpha = show; ctx.translate(p.x, p.y); ctx.scale(1, v); ctx.translate(-p.x, -p.y);
      lm.def.draw(ctx, p.x, p.y, p.k * (lm.zoom || 1), (c) => mix(c, haze, t), lm);
      ctx.restore();
    }
    }

    // samples along the course ahead, and the lines the ground in front of each hides below
    const cs = this.cs, D = tr.D;
    const sMax = Math.min(cs + (sc.opts.reach || 340), D + 70); // (a small view of a split screen: less far)
    const S = this.samples(cs, sMax);
    const edge = (q, off, h = 0) => [...this.side(q.a, off), q.z + h + this.bank(q.s ?? 0, off)];
    const { clip, low, by } = this.crests(S, H);
    const roofs = tr.features.filter((x) => x.type === 'roof'), bridges = tr.features.filter((x) => x.type === 'bridge'), waters = tr.features.filter((x) => x.type === 'water');
    // bridges are centred on `at`; roofs and water start there (as in the sim and the side view)
    const span = (x) => (x.type === 'bridge' ? [x.at - (x.len || 20) / 2, x.at + (x.len || 20) / 2] : [x.at, x.at + (x.len || 15)]);
    const inF = (list, s, pad = 0) => list.some((x) => { const [a, b] = span(x); return s >= a - pad && s <= b + pad; });
    // under a bridge the ground falls away to the road it crosses: how far below the deck
    // the ground is at s, and where that road runs
    const drop = (s) => { for (const x of bridges) { const [a, b] = span(x); if (s > a && s < b) { const u = clamp(Math.min(s - a, b - s) / 11, 0, 1); return 6.5 * u * u * (3 - 2 * u); } } return 0; };
    const roadAt = (s) => bridges.some((x) => Math.abs(s - x.at) < 12);

    // 1. verges, far to near
    const trk = !!sc.course.track;
    if (this.scn) this.scn.beginLayer(W, Hv, sc.dpr || 1);
    for (let j = S.length - 2; j >= 0; j--) {
      const a = S[j], b = S[j + 1], d = (a.c || b.c || { d: 1 }).d;
      const woods = a.terr === 'woods', vw = this.vergeW(a);
      let col = woods ? mix(th.rough, '#2c3a22', 0.45) : th.rough;
      if (!woods && !this.scn && Math.floor(a.s / 12) % 2) col = shade(col, 0.035);
      const dA = drop(a.s), dB = drop(b.s);
      if (dA || dB) col = roadAt(a.s) && roadAt(b.s) ? '#5a5e60' : shade(mix(th.rough, '#3c4a2c', 0.3), -0.1);
      if (inF(roofs, a.s, -6)) col = '#3d4b52';
      col = shade(col, clamp(a.g * 1.6, -0.12, 0.12));
      if (trk) col = th.grass;
      this.poly(ctx, [edge(a, -a.hw - vw, -dA), edge(b, -b.hw - vw, -dB), edge(b, b.hw + vw, -dB), edge(a, a.hw + vw, -dA)], fog(col, d), true);
      if (this.scn) this.scn.verge(ctx, a, b, d, col, fog, edge, { woods, vw, dA, dB, special: !!(dA || dB) || inF(roofs, a.s, -6) });
      if (dA || dB) {
        // the road below: lane lines running out to either side, then the bridge deck's
        // concrete edge
        for (const x of bridges) for (const [o, c, dash] of [[-8, '#e8e6dc', 1], [-4, '#e8e6dc', 1], [-0.25, '#e2b331', 0], [0.25, '#e2b331', 0], [4, '#e8e6dc', 1], [8, '#e8e6dc', 1]]) {
          const sm = x.at + o; if (!(sm >= a.s && sm < b.s)) continue;
          const q = { a: this.at(sm), z: this.z(sm) - drop(sm) }, hwm = this.hw(sm);
          ctx.strokeStyle = fog(c, d); ctx.lineWidth = Math.max(0.6, 0.14 * this.F / Math.max(1, d));
          ctx.beginPath();
          for (const side of [-1, 1]) for (let u = hwm + 1; u < hwm + vw; u += dash ? 9 : 40) {
            const p1 = this.proj(...edge(q, side * u)), p2 = this.proj(...edge(q, side * Math.min(u + (dash ? 3 : 40), hwm + vw)));
            if (p1 && p2) { ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); }
          }
          ctx.stroke();
        }
        for (const side of [-1, 1]) this.poly(ctx, [edge(a, side * a.hw, 0), edge(b, side * b.hw, 0), edge(b, side * b.hw, -1.1), edge(a, side * a.hw, -1.1)], fog('#a7a69e', d));
      }
      // the outer apron, then the stands (or a fence) and the ad boards (trackScenery.js)
      if (trk) chaseTrackside(this, ctx, a, b, d, edge, fog);
    }
    // the infield: mown stripes and the field-event areas; indoors the arena floor
    if (trk) chaseInfield(this, ctx, fog, horizon);
    // 2. the course itself, far to near, clipped at crests
    const withClip = (j, fn) => {
      const cy = clip[j];
      if (cy >= H) return fn();
      ctx.save(); ctx.beginPath(); ctx.rect(-W, -H, 3 * W, cy + H); ctx.clip(); fn(); ctx.restore();
    };
    for (let j = S.length - 2; j >= 0; j--) {
      const a = S[j], b = S[j + 1];
      if (!a.c && !b.c && a.s > cs + 2) continue;
      const d = (a.c || b.c || { d: 1 }).d;
      withClip(j, () => {
        let col = a.terr === 'track' ? sc.course.surface : SURF[a.terr] || (a.terr === 'grass' ? mix(th.grass, '#d9cf9a', 0.12) : a.terr === 'mud' ? mix(th.dirt, '#3e2b1d', 0.5) : th.dirt);
        if (this.scn) col = this.scn.courseColor(a, col);
        else if (a.terr !== 'track' && Math.floor(a.s / 4) % 2) col = shade(col, -0.035);
        col = shade(col, clamp(a.g * 1.6, -0.12, 0.12));
        this.poly(ctx, [edge(a, -a.hw, 0.02), edge(b, -b.hw, 0.02), edge(b, b.hw, 0.02), edge(a, a.hw, 0.02)], fog(col, d), true);
        if (this.scn) this.scn.course(ctx, a, b, d, col, fog, edge);
        // trampled line through the grass, wetter where the course is muddy
        else if (a.terr === 'grass' && a.hw < 9 && a.mud > 0.15) {
          const wv = Math.min(a.hw * 0.55, 2.2);
          this.poly(ctx, [edge(a, -wv, 0.03), edge(b, -wv, 0.03), edge(b, wv, 0.03), edge(a, wv, 0.03)], fog(mix(col, th.dirt, clamp(a.mud, 0, 0.8)), d));
        }
        if (wxs && a.terr !== 'track') {
          // puddles on the soft ground as it fills, and snow lying
          const wet = Math.max(0, wxs.wet) + wxs.rain * 0.25, k = Math.floor(a.s / 2), soak = tr.soak[tr.idx(clamp(a.s, 0, D))];
          if (!this.scn && wet > 0.06 && soak >= 0.3 && H1(k, 211) < wet * soak * 0.45 && b.s - a.s < 4) {
            const off = (H1(k, 213) * 2 - 1) * a.hw * 0.7, r = 0.4 + H1(k, 215) * 0.6;
            this.poly(ctx, [edge(a, off - r, 0.035), edge(b, off - r * 0.8, 0.035), edge(b, off + r * 0.8, 0.035), edge(a, off + r, 0.035)], fog(mix('#56626c', th.sky[1], 0.45), d));
          }
          if (wxs.snow > 0.03) {
            ctx.globalAlpha = clamp(wxs.snow * 0.75, 0, 0.75);
            this.poly(ctx, [edge(a, -a.hw, 0.03), edge(b, -b.hw, 0.03), edge(b, b.hw, 0.03), edge(a, a.hw, 0.03)], fog('#f4f6fa', d));
            ctx.globalAlpha = 1;
          }
        }
        if (inF(waters, a.s + 0.01)) this.poly(ctx, [edge(a, -a.hw, 0.04), edge(b, -b.hw, 0.04), edge(b, b.hw, 0.04), edge(a, a.hw, 0.04)], fog(Math.floor(a.s) % 3 ? '#6c7f86' : '#8ea3a8', d));
        if ((a.s <= 0 && b.s > 0) || (a.s <= D && b.s > D)) {
          const s0 = a.s <= 0 && b.s > 0 ? 0 : D, q = { a: this.at(s0), z: this.z(s0) }, q2 = { a: this.at(s0 + 0.25), z: this.z(s0) };
          const hw = this.hw(s0 - 0.5);
          this.poly(ctx, [edge(q, -hw, 0.05), edge(q2, -hw, 0.05), edge(q2, hw, 0.05), edge(q, hw, 0.05)], '#f4f1e8');
        }
        if (trk) {
          // the finish line comes round every lap
          const pa = this.lapPos(a.s), sx = a.s + (pa < 1e-6 ? 0 : this.lap - pa);
          if (sx >= a.s && sx < b.s && sx > 1 && sx < D - 1) {
            const q = { a: this.at(sx), z: this.z(sx) }, q2 = { a: this.at(sx + 0.25), z: this.z(sx) }, hw = this.hw(sx);
            this.poly(ctx, [edge(q, -hw, 0.05), edge(q2, -hw, 0.05), edge(q2, hw, 0.05), edge(q, hw, 0.05)], fog('#f4f1e8', d));
          }
        }
        if (trk) {
          // lane one's wear, the painted marks and lane numbers, the lane lines and the kerb (trackScenery.js)
          chaseLanes(this, ctx, a, b, d, edge, fog);
          if (race.steeple) chaseGround(this, ctx, a, b, d, edge, fog); // the water jump and its path
          return;
        }
        // tape along both edges, or railings on a bridge
        const bridge = inF(bridges, a.s);
        if (bridge) {
          // a concrete kerb, posts every 2.5 m, a top rail and a mid rail
          for (const side of [-1, 1]) {
            this.poly(ctx, [edge(a, side * a.hw, 0), edge(b, side * b.hw, 0), edge(b, side * b.hw, 0.22), edge(a, side * a.hw, 0.22)], fog('#b5b3aa', d));
            const rail = fog('#33403b', d);
            for (let ps = Math.ceil(a.s / 2.5) * 2.5; ps < b.s; ps += 2.5) {
              const q = { a: this.at(ps), z: this.z(ps) }, hwp = this.hw(ps);
              const p1 = this.proj(...edge(q, side * hwp, 0.2)), p2 = this.proj(...edge(q, side * hwp, 1.12));
              if (!p1 || !p2) continue;
              ctx.strokeStyle = rail; ctx.lineWidth = Math.max(1, 0.06 * p1.k);
              ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
            }
            for (const [hh, w] of [[1.1, 0.07], [0.62, 0.035]]) {
              const p1 = this.proj(...edge(a, side * a.hw, hh)), p2 = this.proj(...edge(b, side * b.hw, hh));
              if (!p1 || !p2) continue;
              ctx.strokeStyle = rail; ctx.lineWidth = Math.max(1, w * p1.k);
              ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
            }
          }
          return;
        }
        // far off, the rope along the edges is a hairline; nearer it is drawn with the runners
        if (a.s > cs + ROPE_NEAR) for (const side of [-1, 1]) {
          const p1 = this.proj(...edge(a, side * a.hw, 0.8)), p2 = this.proj(...edge(b, side * b.hw, 0.8));
          if (!p1 || !p2) continue;
          ctx.strokeStyle = fog(ROPE, d); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
      });
    }

    if (this.scn) this.scn.endLayer(ctx, edge);
    if (trk) chaseTrackGrain(this, ctx, cs); // the rubber grain close to the camera (trackScenery.js)
    // 2b. grass blades and clods fixed to the ground near the camera
    const sIdx = (s) => { let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (S[md].s <= s) lo = md; else hi = md; } return lo; };
    if (this.scn) this.scn.tufts(ctx, (s) => clip[sIdx(s)]);
    else if (sc.gfx === 'real' && !trk) {
      ctx.lineCap = 'round';
      for (let m = Math.ceil(cs + 1.5); m < cs + 32; m++) {
        const a = this.at(m), z = this.z(m), hw = this.hw(m), i = tr.idx(clamp(m, 0, D));
        const onT = m > D ? 'grass' : tr.terr[i];
        for (let j = 0; j < 9; j++) {
          const u = H1(m * 9 + j, 71), off = (u * 2 - 1) * (hw + 5), on = Math.abs(off) < hw;
          const t = on ? onT : 'grass';
          const [x, y] = this.side(a, off), p = this.proj(x, y, z);
          if (!p || p.k < 6) continue;
          const h2 = H1(m * 9 + j, 72);
          if (t === 'grass' || t === 'woods') {
            const base = on ? th.grass : th.rough, L = (0.05 + h2 * 0.07) * p.k, lean = (H1(m * 9 + j, 73) - 0.5) * L * 0.8;
            ctx.strokeStyle = h2 < 0.5 ? shade(base, -0.3) : mix(base, '#f1edc0', 0.25); ctx.lineWidth = Math.max(1, 0.012 * p.k);
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + lean, p.y - L); ctx.moveTo(p.x + 0.02 * p.k, p.y); ctx.lineTo(p.x + lean * 0.4 + 0.03 * p.k, p.y - L * 0.8); ctx.stroke();
          } else {
            const base = t === 'mud' ? mix(th.dirt, '#2e2016', 0.4) : th.dirt, r = (0.02 + h2 * 0.04) * p.k;
            ctx.fillStyle = h2 < 0.5 ? shade(base, -0.3) : mix(base, '#fff2d6', 0.25);
            ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }
    // 3. scenery and runners, far to near, each clipped by the ground in front of it
    const items = [];
    const pc = this.lapPos(cs);
    this.treeItems(cs, sMax, items);
    if (trk) for (const pr of this.props) {
      let ds = pr.p - pc; ds = ((ds % this.lap) + this.lap) % this.lap;
      for (const s of [cs + ds, cs + ds - this.lap]) if (s > cs + 3 && s < sMax) items.push({ s, k: pr.k, p: pr.p });
    }
    if (trk) items.push(...chaseInfieldItems(this, cs, sMax)); // the discus cage
    for (let mm = Math.ceil(cs + 2); mm < Math.min(sMax, cs + 160); mm++) {
      if (mm > D + 40) break;
      const sC = clamp(mm, 0, D), i = tr.idx(sC);
      const dens = th.crowd * 0.24 * (mm < 150 || D - mm < 350 ? 3 : 1) * (tr.grade[i] > 0.04 ? 2.2 : 1) * (tr.terr[i] === 'woods' ? 0.35 : 1);
      if (trk) continue;
      if (H1(mm, 21) < dens && !inF(bridges, mm, 4)) items.push({ s: mm + H1(mm, 23), k: 'fan', m: mm, side: H1(mm, 31) < 0.5 ? -1 : 1, off: 0.9 + H1(mm, 22) * 2.4 });
      const ropeTo = this.scn ? this.scn.barrierFrom() : D; // barriers along the run-in instead
      if (mm % STAKE === 0 && mm < ropeTo && !inF(bridges, mm, 1)) { items.push({ s: mm, k: 'stake', side: -1 }); items.push({ s: mm, k: 'stake', side: 1 }); }
      // the rope in 2 m lengths, sorted with the runners so it passes behind and in front of them properly
      if (mm % 2 === 0 && mm < Math.min(D, ropeTo) - 2 && mm < cs + ROPE_NEAR && !inF(bridges, mm, 1) && !inF(bridges, mm + 2, 1)) { items.push({ s: mm, k: 'rope', side: -1 }); items.push({ s: mm, k: 'rope', side: 1 }); }
      if (mm % 1000 === 0 && mm > 0 && mm < D) items.push({ s: mm, k: 'km', n: mm / 1000 });
    }
    for (const x of tr.features) {
      // a mill stays while the camera passes it, and is sorted by its far end; a row of
      // bales by its far face, so a runner going over it is drawn on top of it
      if (x.type === 'mill') { if (x.at + 14 > cs + 1 && x.at - 10 < sMax) items.push({ s: Math.max(cs + 1, x.at + 9.5), clipS: x.at - 6, k: 'mill', f: x }); continue; }
      if (x.type === 'hay') { if (x.at + 0.3 > cs + 0.8 && x.at < sMax) items.push({ s: x.at + 0.3, clipS: x.at - 0.3, k: 'hay', f: x }); continue; }
      if (x.at > cs && x.at < sMax) items.push({ s: x.at, k: x.type, f: x });
    }
    if (race.steeple) items.push(...chaseItems(this, cs, sMax));
    if (this.scn) this.scn.items(items, cs, sMax); // tents, buses, deeper crowds, barriers
    if (D > cs && D < sMax) items.push({ s: D, k: 'finish' });
    for (const r of race.runners) { r._sx = null; if (r.s > cs + 0.8 && r.s < sMax) items.push({ s: r.s, k: 'runner', r }); }
    for (const r of race.figures || []) if (r.s > cs + 0.8 && r.s < sMax) items.push({ s: r.s, k: 'runner', r }); // relays: runners in the exchange zone
    this.reground(items, S);
    items.sort((a, b) => b.s - a.s);
    // where the runner we follow sits on screen: anyone between them and the lens who
    // covers them fades out
    {
      const fa = this.at(f.s), hwF = this.hw(f.s), [fx, fy] = this.side(fa, clamp((f.vl ?? f.l) - hwF, -hwF, hwF) + (race.steeple ? runnerShift(race, f.s, false) : 0));
      const fp = this.proj(fx, fy, this.z(f.s));
      this.focusP = fp ? { x: fp.x, y: fp.y, k: fp.k, d: fp.d } : null;
    }
    const rate = Math.min(sc.timeScale, 2.5);
    for (const it of items) {
      const cy = this.cutY(S, clip, low, it.clipS ?? it.s, it.d, by);
      const draw = () => this.item(ctx, it, dt, rate, fog);
      // no clip where nothing it draws reaches the line (most things: a clip costs as much as a tree)
      if (cy >= H || it.noClip || this.lowest(it) < cy) draw(); else { ctx.save(); ctx.beginPath(); ctx.rect(-W, -H, 3 * W, cy + H); ctx.clip(); draw(); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    if (rolled) {
      ctx.restore();
      // the name labels are drawn upright, over the rolled picture
      const c = Math.cos(this.roll), s = Math.sin(this.roll);
      for (const r of [...race.runners, ...(race.figures || [])]) if (r._sx != null) { const x = r._sx - this.cx, y = r._sy - this.cyS; r._sx = this.cx + x * c - y * s; r._sy = this.cyS + x * s + y * c; }
    }
    this.s0 = cs; this.s1 = sMax;
  }

  // A row of small square straw bales across the course: 0.5 m high, 0.56 m deep, about
  // a metre long, with straw texture, twine and shading.
  hay(ctx, at, fog) {
    const d0 = at - 0.28, d1 = at + 0.28, H = 0.5;
    const A = { a: this.at(d0), z: this.z(d0) }, B = { a: this.at(d1), z: this.z(d1) }, hw = this.hw(at);
    const e = (Q, off, h) => [...this.side(Q.a, off), Q.z + h];
    const pc = this.proj(...e(A, this.lat, 0)); if (!pc) return;
    const dist = pc.d;
    const n = Math.max(1, Math.round((2 * hw) / 1.05)), bl = (2 * hw) / n;
    const cTop = fog('#e4c672', dist), cFront = fog('#c9a24c', dist), cSide = fog('#a8843c', dist);
    const light = rgba('#f6e3a0', 0.75), dark = rgba('#7d5e22', 0.55);
    const mid = (i) => -hw + (i + 0.5) * bl;
    const order = [...Array(n).keys()].sort((i, j) => Math.abs(mid(j) - this.lat) - Math.abs(mid(i) - this.lat));
    for (const i of order) {
      const u0 = -hw + i * bl + 0.05, u1 = u0 + bl - 0.1;
      if (this.lat < u0) this.poly(ctx, [e(A, u0, 0), e(B, u0, 0), e(B, u0, H), e(A, u0, H)], cSide);
      if (this.lat > u1) this.poly(ctx, [e(A, u1, 0), e(B, u1, 0), e(B, u1, H), e(A, u1, H)], cSide);
      this.poly(ctx, [e(A, u0, H), e(A, u1, H), e(B, u1, H), e(B, u0, H)], cTop);
      if (!this.poly(ctx, [e(A, u0, 0), e(A, u1, 0), e(A, u1, H), e(A, u0, H)], cFront)) continue;
      const P = [e(A, u0, 0), e(A, u1, 0), e(A, u0, H), e(A, u1, H), e(B, u0, H), e(B, u1, H)].map((w) => this.proj(...w));
      if (P.some((q) => !q)) continue;
      const [f00, f10, f01, f11, b01, b11] = P;
      const wpx = Math.abs(f10.x - f00.x);
      if (wpx < 10) continue;
      // bilinear points on the front face (u along the bale, v up) and the top (v back)
      const fr = (u, v) => [f00.x + (f10.x - f00.x) * u + (f01.x - f00.x) * v + (f00.x - f10.x - f01.x + f11.x) * u * v, f00.y + (f10.y - f00.y) * u + (f01.y - f00.y) * v + (f00.y - f10.y - f01.y + f11.y) * u * v];
      const tp = (u, v) => [f01.x + (f11.x - f01.x) * u + (b01.x - f01.x) * v + (f01.x - f11.x - b01.x + b11.x) * u * v, f01.y + (f11.y - f01.y) * u + (b01.y - f01.y) * v + (f01.y - f11.y - b01.y + b11.y) * u * v];
      // the bottom in shadow, a soft light along the top edge
      ctx.fillStyle = 'rgba(40,28,8,0.22)'; ctx.beginPath(); for (const [u, v] of [[0, 0], [1, 0], [1, 0.22], [0, 0.22]]) ctx.lineTo(...fr(u, v)); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,190,0.22)'; ctx.beginPath(); for (const [u, v] of [[0, 0.9], [1, 0.9], [1, 1], [0, 1]]) ctx.lineTo(...fr(u, v)); ctx.fill();
      // straw: short strands lying along the bale
      const N = clamp(Math.round(wpx / 5), 6, 30), lw = Math.max(0.6, wpx * 0.006);
      for (const [col, salt] of [[dark, 0], [light, 1]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
        for (let k = 0; k < N; k++) {
          const u = H1(i * 61 + k, 90 + salt) * 0.92, v = 0.06 + H1(i * 61 + k, 92 + salt) * 0.88, du = 0.05 + H1(i * 61 + k, 94 + salt) * 0.1, dv = (H1(i * 61 + k, 96 + salt) - 0.5) * 0.12;
          ctx.moveTo(...fr(u, v)); ctx.lineTo(...fr(Math.min(1, u + du), clamp(v + dv, 0, 1)));
          if (k % 2 === 0) { const tu = H1(k + i * 7, 98 + salt) * 0.9, tv = H1(k + i * 7, 99 + salt); ctx.moveTo(...tp(tu, tv)); ctx.lineTo(...tp(Math.min(1, tu + du), clamp(tv + dv, 0, 1))); }
        }
        ctx.stroke();
      }
      // two strands of twine round the bale
      ctx.strokeStyle = 'rgba(95,66,24,0.75)'; ctx.lineWidth = Math.max(0.8, wpx * 0.012); ctx.beginPath();
      for (const u of [0.26, 0.74]) { ctx.moveTo(...fr(u, 0)); ctx.lineTo(...fr(u, 1)); ctx.lineTo(...tp(u, 1)); }
      ctx.stroke();
    }
  }

  // An old mill beside the course: plastered walls on a stone base, a tiled roof, and a
  // water wheel turning in its race. It always stands on the same side, square to the
  // course, close enough to pass under its eaves.
  mill(ctx, f, fog) {
    const side = this.millSide?.get(f) ?? 1;
    const s0 = f.at + 2, c = this.at(s0), z0 = this.z(s0) - 0.3, o0 = this.hw(s0) + 5.5;
    const L = 15, Wd = 9, Hw = 6.5, Hr = 9.6;
    const P = (u, v, h) => [c.x + c.tx * u + c.ty * side * (o0 + v), c.y + c.ty * u - c.tx * side * (o0 + v), z0 + h];
    const dx = this.cam.x - c.x, dy = this.cam.y - c.y;
    const cu = dx * c.tx + dy * c.ty, cv = (dx * c.ty - dy * c.tx) * side - o0, ch = this.cam.z - z0;
    const pd = this.proj(...P(0, 0, 3)), d = pd ? pd.d : 12;
    const wall = fog('#d3c09f', d), wallS = fog('#b7a383', d), stone = fog('#9c8a70', d), roof = fog('#9a4b31', d), roofD = fog('#7c3a26', d), win = fog('#3a3530', d), frame = fog('#ece4d2', d);
    const quad = (pts, col) => this.poly(ctx, pts.map((q) => P(...q)), col);
    const endFace = (u) => {
      quad([[u, 0, 0], [u, Wd, 0], [u, Wd, Hw], [u, 0, Hw]], wallS);
      quad([[u, 0, 0], [u, Wd, 0], [u, Wd, 1.1], [u, 0, 1.1]], fog('#8a7a62', d));
      quad([[u, 0, Hw], [u, Wd, Hw], [u, Wd / 2, Hr]], wallS);
      quad([[u, 3.3, 0], [u, 5.1, 0], [u, 5.1, 2.5], [u, 3.3, 2.5]], win);
      quad([[u, 3.7, 3.8], [u, 5.0, 3.8], [u, 5.0, 5.2], [u, 3.7, 5.2]], win);
    };
    if (cu < -L / 2) endFace(-L / 2);
    if (cu > L / 2) endFace(L / 2);
    if (cv < 0) {
      // the long wall facing the course
      quad([[-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, 0, Hw], [-L / 2, 0, Hw]], wall);
      quad([[-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, 0, 1.2], [-L / 2, 0, 1.2]], stone);
      for (const u of [-6, -3, 0]) {
        quad([[u - 0.1, -0.02, 3.5], [u + 1.3, -0.02, 3.5], [u + 1.3, -0.02, 5.3], [u - 0.1, -0.02, 5.3]], frame);
        quad([[u, -0.03, 3.6], [u + 1.2, -0.03, 3.6], [u + 1.2, -0.03, 5.2], [u, -0.03, 5.2]], win);
      }
      quad([[-4.6, -0.03, 0], [-3.2, -0.03, 0], [-3.2, -0.03, 2.4], [-4.6, -0.03, 2.4]], fog('#5b4632', d));
      quad([[-1.5, -0.03, 1.5], [-0.3, -0.03, 1.5], [-0.3, -0.03, 2.7], [-1.5, -0.03, 2.7]], win);
      // the mill race and the wheel
      quad([[2, -1.6, 0.03], [7.5, -1.6, 0.03], [7.5, 0, 0.03], [2, 0, 0.03]], fog('#3f504e', d));
      const hub = [4.7, -0.7, 2.0], R0 = 2.15, rot = this.sc.time * 0.7;
      const rim = [];
      for (let k = 0; k <= 24; k++) { const a = (k / 24) * TAU; rim.push(this.proj(...P(hub[0] + Math.cos(a) * R0, hub[1], hub[2] + Math.sin(a) * R0))); }
      const ph = this.proj(...P(...hub));
      if (ph && rim.every(Boolean)) {
        const kk = ph.k, wc = fog('#4b3b2b', d);
        ctx.strokeStyle = wc; ctx.lineWidth = Math.max(1, 0.16 * kk);
        ctx.beginPath(); rim.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
        ctx.lineWidth = Math.max(1, 0.08 * kk); ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = rot + (k / 8) * TAU, q = this.proj(...P(hub[0] + Math.cos(a) * R0, hub[1], hub[2] + Math.sin(a) * R0)), q2 = this.proj(...P(hub[0] + Math.cos(a) * (R0 + 0.35), hub[1], hub[2] + Math.sin(a) * (R0 + 0.35)));
          if (q) { ctx.moveTo(ph.x, ph.y); ctx.lineTo(q.x, q.y); }
          if (q && q2) { ctx.moveTo(q.x, q.y); ctx.lineTo(q2.x, q2.y); }
        }
        ctx.stroke();
        ctx.fillStyle = wc; ctx.beginPath(); ctx.arc(ph.x, ph.y, Math.max(1, 0.18 * kk), 0, TAU); ctx.fill();
      }
    }
    // the roof slope towards the course, with rows of tiles and the eave's shadow
    if (ch > Hw + (cv * (Hr - Hw)) / (Wd / 2)) {
      quad([[-L / 2 - 0.4, -0.5, Hw - 0.35], [L / 2 + 0.4, -0.5, Hw - 0.35], [L / 2 + 0.4, Wd / 2, Hr], [-L / 2 - 0.4, Wd / 2, Hr]], roof);
      for (const t of [0.25, 0.5, 0.75]) quad([[-L / 2 - 0.4, -0.5 + t * (Wd / 2 + 0.5), Hw - 0.35 + t * (Hr - Hw + 0.35)], [L / 2 + 0.4, -0.5 + t * (Wd / 2 + 0.5), Hw - 0.35 + t * (Hr - Hw + 0.35)], [L / 2 + 0.4, -0.5 + t * (Wd / 2 + 0.5) + 0.12, Hw - 0.35 + t * (Hr - Hw + 0.35) + 0.09], [-L / 2 - 0.4, -0.5 + t * (Wd / 2 + 0.5) + 0.12, Hw - 0.35 + t * (Hr - Hw + 0.35) + 0.09]], roofD);
    } else if (cv < 0) {
      quad([[-L / 2 - 0.4, -0.5, Hw - 0.35], [L / 2 + 0.4, -0.5, Hw - 0.35], [L / 2 + 0.4, 0, Hw], [-L / 2 - 0.4, 0, Hw]], roofD);
    }
  }

  // The finish on a track: the line across every lane, the race clock on the infield
  // just past it and the photo-finish camera on its mast outside.
  trackFinish(ctx, s, fog) {
    const sc = this.sc, q = { a: this.at(s), z: this.z(s) }, hw = this.hw(s - 0.5);
    const pt = (Q, off, h) => { const [x, y] = this.side(Q.a, off); return this.proj(x, y, Q.z + h + this.bank(s, off)); };
    // posts at both ends of the line
    for (const off of [-(hw + 0.25), hw + 0.25]) {
      const b = pt(q, off, 0), t = pt(q, off, 1.2); if (!b || !t) continue;
      ctx.strokeStyle = '#f4f2ea'; ctx.lineWidth = Math.max(1.5, 0.08 * b.k); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
      ctx.strokeStyle = '#1b1b1b'; ctx.beginPath(); ctx.moveTo(b.x + (t.x - b.x) * 0.66, b.y + (t.y - b.y) * 0.66); ctx.lineTo(t.x, t.y); ctx.stroke();
    }
    // the photo-finish mast on the outside, its camera looking along the line
    {
      const b = pt(q, hw + 2.6, 0), t = pt(q, hw + 2.6, 5.2);
      if (b && t) {
        const d = b.d;
        ctx.strokeStyle = fog('#6a6f74', d); ctx.lineWidth = Math.max(1.5, 0.12 * b.k); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
        ctx.fillStyle = fog('#2a2d31', d); ctx.fillRect(t.x - 0.32 * t.k, t.y - 0.25 * t.k, 0.64 * t.k, 0.42 * t.k);
        ctx.fillStyle = fog('#111', d); ctx.beginPath(); ctx.arc(t.x - 0.36 * t.k, t.y - 0.04 * t.k, Math.max(1, 0.1 * t.k), 0, TAU); ctx.fill();
      }
    }
    // the race clock on the infield, a couple of metres past the line, facing the runners
    {
      const Q = { a: this.at(s + 2), z: this.z(s + 2) }, off = -(this.hw(s + 2) + 1.6);
      const b0 = pt(Q, off - 0.5, 0), b1 = pt(Q, off + 0.5, 0), tl = pt(Q, off - 0.85, 2.75), br = pt(Q, off + 0.85, 1.9);
      if (!b0 || !b1 || !tl || !br) return;
      const d = b0.d, k = b0.k;
      ctx.strokeStyle = fog('#3b3f44', d); ctx.lineWidth = Math.max(1, 0.09 * k);
      ctx.beginPath(); ctx.moveTo(b0.x, b0.y); ctx.lineTo(b0.x, br.y); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b1.x, br.y); ctx.stroke();
      const w = br.x - tl.x, h = br.y - tl.y;
      ctx.fillStyle = fog('#16181b', d); ctx.fillRect(tl.x, tl.y, w, h);
      ctx.strokeStyle = fog('#565b61', d); ctx.lineWidth = Math.max(1, 0.05 * k); ctx.strokeRect(tl.x, tl.y, w, h);
      if (h > 5) {
        const t = sc.race.t; // the clock runs on after the winner, as real ones do
        ctx.fillStyle = '#ffcf3a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `700 ${Math.max(5, h * 0.62)}px "Barlow Condensed", monospace`;
        ctx.fillText(fmtTime(Math.max(0, t), 1), tl.x + w / 2, tl.y + h * 0.54, w * 0.9);
      }
    }
  }

  // The lowest any part of a tree, runner or fan can reach on screen (with room to spare), or
  // Infinity: for anything else, or when it's too near to say.
  lowest(it) {
    if (it.k === 'tree') {
      // its foot, or the near edge of its shadow: the ground a crown's height and a bit nearer the lens
      const t = it.t, z = it.z ?? t.z, R = t.h * 1.2 + 1;
      const p = this.proj(t.x - this.cy_ * R, t.y - this.sy_ * R, z + 0.03);
      return p ? p.y + 2 : Infinity;
    }
    if (it.k === 'runner' || it.k === 'fan') {
      // the ground across the course and its edges (where fans stand), 2.5 m nearer the lens
      const s = it.s - 2.5, a = this.at(s), z = this.z(s), hw = this.hw(s) + (it.k === 'fan' ? it.off + 2 : 1);
      let y = -Infinity;
      for (const off of [-hw, hw]) { const [x0, y0] = this.side(a, off), p = this.proj(x0, y0, z + this.bank(s, off)); if (!p) return Infinity; y = Math.max(y, p.y); }
      return y + 2;
    }
    return Infinity;
  }
  item(ctx, it, dt, rate, fog) {
    const sc = this.sc, tr = sc.track;
    if (it.k === 'tree') {
      const t = it.t, z = it.z ?? t.z, p = this.proj(t.x, t.y, z); if (!p) return;
      if (this.scn) return this.scn.drawTree(ctx, t, p, this.spr[t.kind][t.v], z);
      const spr = this.spr[t.kind][t.v], h = t.h * p.k, w = (h * spr.width) / spr.height;
      if (p.x + w < 0 || p.x - w > sc.W || h < 2) return;
      ctx.globalAlpha = 1 - clamp(p.d / 600, 0, 1) * 0.6;
      if (sc.pixel) sc.drawPxTree(ctx, spr, p.x, p.y, h); else ctx.drawImage(spr, p.x - w / 2, p.y - h, w, h);
      ctx.globalAlpha = 1;
      return;
    }
    const q = { a: this.at(it.s), z: this.z(it.s) }, hw = this.hw(it.s);
    const pt = (off, h = 0) => { const [x, y] = this.side(q.a, off); return this.proj(x, y, q.z + h + this.bank(it.s, off)); };
    switch (it.k) {
      case 'mast': case 'board': {
        // floodlight masts and the scoreboard stand behind the stands (or the fence)
        const st = standAt(sc.course, it.p), back = hw + 3.5 + (st ? st[2] + 3 : 6) + (sc.race.steeple ? standPush(this, it.s) : 0), top = st ? st[3] + (standKind(st) === 'grand' ? 6 : 2) : 2.5;
        const p = pt(back); if (!p || p.k < 0.05) return;
        const haze = sc.theme.sky[1], fd = clamp(p.d / 500, 0, 0.55);
        if (it.k === 'mast') { drawMast(ctx, p.x, p.y, Math.max(top + 14, 32) * p.k, mix('#6b737c', haze, fd), mix('#f6f3df', haze, fd * 0.5)); return; }
        // the scoreboard stands on the infield, facing the home straight
        if (this.indoor) {
          // indoors it hangs from the roof over the middle of the infield
          const q3 = pt(-(hw + this.geom.R), this.hall.h * 0.62); if (!q3) return;
          const w = 7 * q3.k, h = 3 * q3.k;
          drawBoard(ctx, q3.x - w / 2, q3.y - h, q3.x + w / 2, q3.y, q3.y, boardInfo(sc.race), { frame: '#30343a' });
          return;
        }
        const q2 = pt(-(hw + 18)); if (!q2) return;
        const w = 11 * q2.k, h = 4.6 * q2.k, y1 = q2.y - 3.2 * q2.k;
        drawBoard(ctx, q2.x - w / 2, y1 - h, q2.x + w / 2, y1, q2.y, boardInfo(sc.race), { frame: mix('#3a4048', haze, fd) });
        return;
      }
      case 'fan': {
        // the nearest fans are skipped: right beside the lens they'd fill half the screen
        const p = pt(it.side * (hw + it.off)); if (!p || p.k < 1.2 || p.d < 5.5 || p.x < -p.k || p.x > sc.W + p.k) return;
        if (!sc.pp?.fan(ctx, p.x, p.y, p.k, sc.fan(it.m), sc.time, { cold: sc.cold })) drawSpectatorFront(ctx, p.x, p.y, p.k, sc.fan(it.m), sc.time, { cold: sc.cold });
        return;
      }
      case 'stake': {
        // a thin fibreglass stake, a little taller than the rope, with a flag on some
        const p = pt(it.side * hw); if (!p || p.k < 1.5) return;
        const w = clamp(0.028 * p.k, 1, 5), d = p.d;
        ctx.fillStyle = fog('#ece8de', d); ctx.fillRect(p.x - w / 2, p.y - 0.95 * p.k, w, 0.95 * p.k);
        if (H1(it.s, 61) < 0.35) {
          const t = p.y - 0.95 * p.k, fw = 0.26 * p.k * -it.side, wave = Math.sin(sc.time * 5 + it.s) * 0.03 * p.k;
          ctx.fillStyle = fog(this.scn ? ['#e2231a', '#f5c400', '#1f5fbf', '#f4f4f0', '#e2231a'][Math.floor(H1(it.s, 62) * 5)] : H1(it.s, 62) < 0.5 ? '#e2231a' : '#f5c400', d);
          ctx.beginPath(); ctx.moveTo(p.x, t); ctx.lineTo(p.x + fw, t + 0.08 * p.k + wave); ctx.lineTo(p.x, t + 0.18 * p.k); ctx.fill();
        }
        return;
      }
      case 'rope': {
        ctx.beginPath();
        let n = 0, k0 = 0, d0 = 0;
        for (let t = 0; t <= 2.001; t += 0.5) {
          const s = it.s + t, Q = { a: this.at(s), z: this.z(s) }, u = (((s % STAKE) + STAKE) % STAKE) / STAKE;
          const [x, y] = this.side(Q.a, it.side * this.hw(s));
          const p = this.proj(x, y, Q.z + 0.86 - 0.09 * Math.sin(Math.PI * u));
          if (!p) { n = 0; continue; }
          if (n++) ctx.lineTo(p.x, p.y); else { ctx.moveTo(p.x, p.y); k0 = p.k; d0 = p.d; }
        }
        if (n < 2) return;
        ctx.strokeStyle = fog(ROPE, d0); ctx.lineWidth = clamp(0.016 * k0, 1, 2.4);
        ctx.stroke();
        return;
      }
      case 'km': {
        const p = pt(-(hw + 0.6)); if (!p || p.k < 2 || p.d < 3) return;
        if (this.scn) return this.scn.kmBoard(ctx, p, it.n, 'KM');
        ctx.fillStyle = '#d8d4c8'; ctx.fillRect(p.x - 0.04 * p.k, p.y - 1.6 * p.k, 0.08 * p.k, 1.6 * p.k);
        ctx.fillStyle = '#111'; ctx.fillRect(p.x - 0.5 * p.k, p.y - 2.3 * p.k, 1.0 * p.k, 0.7 * p.k);
        ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(6, 0.5 * p.k)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`${it.n} KM`, p.x, p.y - 1.95 * p.k);
        return;
      }
      case 'hay': return this.hay(ctx, it.f.at, fog);
      case 'scn': return it.draw(ctx, fog, it);
      case 'steeple': return chaseBarrier(this, ctx, it, fog);
      case 'cage': case 'wbar': return drawInfieldItem(this, ctx, fog, it);
      case 'mill': return this.mill(ctx, it.f, fog);
      case 'finish': {
        if (sc.course.track) return this.trackFinish(ctx, it.s, fog);
        if (this.scn) return this.scn.arch(ctx, it.s, 'FINISH', '#c8102e', fog);
        const L = pt(-(hw + 0.4)), R = pt(hw + 0.4), Lt = pt(-(hw + 0.4), 4.3), Rt = pt(hw + 0.4, 4.3), Lb = pt(-(hw + 0.4), 3.3), Rb = pt(hw + 0.4, 3.3);
        if (!L || !R || !Lt || !Rt) return;
        ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = Math.max(2, 0.25 * L.k);
        ctx.beginPath(); ctx.moveTo(L.x, L.y); ctx.lineTo(Lt.x, Lt.y); ctx.moveTo(R.x, R.y); ctx.lineTo(Rt.x, Rt.y); ctx.stroke();
        ctx.fillStyle = '#e2231a'; ctx.beginPath(); ctx.moveTo(Lt.x, Lt.y); ctx.lineTo(Rt.x, Rt.y); ctx.lineTo(Rb.x, Rb.y); ctx.lineTo(Lb.x, Lb.y); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.max(8, 0.75 * L.k)}px "Barlow Condensed", sans-serif`;
        ctx.fillText('FINISH', (Lt.x + Rt.x + Lb.x + Rb.x) / 4, (Lt.y + Rt.y + Lb.y + Rb.y) / 4);
        return;
      }
      case 'runner': {
        const r = it.r, rhw = this.hw(r.s);
        const off = clamp((r.vl ?? r.l) - rhw, -rhw, rhw) + (sc.race.steeple ? runnerShift(sc.race, r.s, false) : 0);
        let hop = 0;
        for (const hb of sc.hays) { const d = r.s - (hb.at - 1.2); if (d > 0 && d < 2.4) hop = Math.sin((d / 2.4) * Math.PI) * 0.5; }
        const jp = sc.race.steeple ? jumpPose(sc.race, r) : null; // a barrier, or the water jump
        if (jp) hop = Math.max(-0.15, jp.h);
        const p = pt(off, hop); if (!p) return;
        const walk = r.done && r.v < 2.6;
        const cad = walk ? 0.9 : 0.55 + r.v * 0.18;
        if (r.v > 0.05) sc.stride(r, dt * cad * TAU * rate);
        if (p.x < -p.k || p.x > sc.W + p.k) return;
        // a nearer runner who hides the one we follow on screen fades, but stays solid
        // enough to read (never below 0.55); nobody else fades
        const F = this.focusP, focus = r === this.lastF || r.isPlayer;
        if (!focus && p.d < 2.6) return; // right against the lens
        let fade = 1;
        if (F && !focus && p.d < F.d - 0.3) {
          const ox = Math.min(p.x + 0.24 * p.k, F.x + 0.24 * F.k) - Math.max(p.x - 0.24 * p.k, F.x - 0.24 * F.k);
          const oy = Math.min(p.y, F.y) - Math.max(p.y - 1.8 * p.k, F.y - 1.8 * F.k);
          const cover = ox > 0 && oy > 0 ? (ox * oy) / (0.48 * 1.8 * F.k * F.k) : 0;
          fade = 1 - 0.45 * clamp((cover - 0.12) / 0.45, 0, 1);
        }
        const covers = fade < 0.995;
        // shadow and ring only for a runner who is drawn (they were left on the ground alone)
        const onBale = sc.hays.some((hb) => Math.abs(r.s - hb.at) < 0.3);
        const base = pt(off, onBale ? 0.5 : 0);
        if (base && p.k > 3) {
          ctx.globalAlpha = fade;
          ctx.fillStyle = 'rgba(15,20,10,0.22)'; ctx.beginPath(); ctx.ellipse(base.x, base.y, 0.32 * p.k, 0.07 * p.k, 0, 0, TAU); ctx.fill();
          if (r.isPlayer || (sc.highlightTeam && r.teamId === sc.highlightTeam)) {
            ctx.strokeStyle = r.isPlayer ? r.tag || '#e2231a' : 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1.5, 0.05 * p.k);
            ctx.beginPath(); ctx.ellipse(base.x, base.y, 0.42 * p.k, 0.1 * p.k, 0, 0, TAU); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        const opts = { gloves: sc.cold, bonk: r.bonk && !r.done, bib: r.isPlayer, baton: r.baton, hurdle: hurdleAmount(jp) };
        const down = fallAmount(r, sc.race.t);
        ctx.save();
        // on a banked bend a runner stands square to the slope, leaning in towards the kerb
        const lean = this.bankLean(it.s, q, off, hop, p);
        if (lean) { ctx.translate(p.x, p.y); ctx.rotate(lean); ctx.translate(-p.x, -p.y); }
        if (down) { ctx.translate(p.x, p.y); ctx.rotate(r.fall.side * down * 0.35); ctx.scale(1 + down * 0.15, 1 - down * 0.7); ctx.translate(-p.x, -p.y); }
        if (sc.pixel) {
          // the pixel style: a baked sprite, faded as one piece (pixelPeople.js)
          ctx.globalAlpha = covers ? fade : 1 - clamp((p.d - 20) / 600, 0, 1) * 0.5;
          // seen from off to one side, or running round a bend: a three-quarter view
          const [wx, wy] = this.side(q.a, off);
          const turn = p.k < 14 ? 0 : Math.round(clamp(angDiff(Math.atan2(q.a.ty, q.a.tx), Math.atan2(wy - this.cam.y, wx - this.cam.x)) / 0.45, -1, 1) * 2) / 2; // too small to show it: square on
          if (!sc.pp.back(ctx, r, p.x, p.y, p.k, { ...opts, turn })) drawRunnerBack(ctx, p.x, p.y, p.k, r.phase, r.ath.look, kitFor(r.team), opts);
        } else if (covers) {
          // fade the whole figure as one layer: faded shape by shape, every limb showed
          // through the body behind it as a grey box
          const a = fade;
          const dpr = sc.dpr || 1, bw = p.k * 1.1, bh = p.k * 2.25, foot = p.k * 0.12;
          const g = (this.ghost ||= document.createElement('canvas'));
          const gw = Math.ceil(bw * dpr), gh = Math.ceil(bh * dpr);
          if (g.width < gw || g.height < gh) { g.width = Math.max(g.width, gw); g.height = Math.max(g.height, gh); }
          const gx = g.getContext('2d');
          gx.setTransform(1, 0, 0, 1, 0, 0); gx.clearRect(0, 0, gw, gh); gx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawRunnerBack(gx, bw / 2, bh - foot, p.k, r.phase, r.ath.look, kitFor(r.team), opts);
          ctx.globalAlpha = a;
          ctx.drawImage(g, 0, 0, gw, gh, p.x - bw / 2, p.y - (bh - foot), bw, bh);
        } else {
          ctx.globalAlpha = 1 - clamp((p.d - 20) / 600, 0, 1) * 0.5; // no haze on the near pack
          drawRunnerBack(ctx, p.x, p.y, p.k, r.phase, r.ath.look, kitFor(r.team), opts);
        }
        ctx.restore();
        ctx.globalAlpha = 1;
        r._sx = p.x; r._sy = p.y - ((r.ath.look.height || 1.75) + 0.2) * (1 - down * 0.7) * p.k;
        return;
      }
      default:
    }
  }
}
