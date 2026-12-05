// Chase camera: the race seen from just behind a runner.
//
// The course becomes a 3D ribbon. Its plan comes from the course map, scaled so
// one loop is exactly the lap length. Narrow trails get gentle bends so woods
// sections wind the way trails do. Height comes from the real elevation profile,
// lightly exaggerated so the climbs read on screen. Ground is drawn far-to-near
// as strips. Anything beyond a crest is clipped at the crest line, the way old
// road-racing games did it.

import { clamp, mix, shade, rgba, RNG } from '../util.js';
import { buildPlan, angDiff } from '../sim/plan.js';
import { placeLandmarks } from './landmarks.js';
import { drawRunnerBack, drawSpectator, kitFor } from './runner.js';

const TAU = Math.PI * 2;
const EX = 1.35; // vertical exaggeration
const BACK = 7.5, UP = 2.35, NEAR = 0.35;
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
    const sc = this.sc, tr = sc.track, course = sc.course, lap = tr.lap;
    Object.assign(this, sc.race.plan || buildPlan(course, tr));
    const { X, Y, TX, TY, hwL, terrL } = this;
    this.lms = placeLandmarks(course, this);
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
    // trees, bucketed by lap position
    const th = sc.theme;
    const kinds = sc.treeKinds;
    this.spr = {};
    for (const kd of kinds) { this.spr[kd] = []; for (let i = 0; i < 6; i++) this.spr[kd].push(sc.makeTree(kd, new RNG(sc.seed + i * 17), 360)); }
    this.buckets = Array.from({ length: Math.ceil(lap / 8) + 1 }, () => []);
    const elevLap = (p) => tr.elev[clamp(Math.round(((p - tr.offset) % lap + lap) % lap), 0, tr.D)];
    const sparse = th.trees === 'bare' || th.trees === 'poplar' || th.trees === 'palm' ? 0.08 : 0.13;
    for (let p = 0; p < lap; p += 3) {
      const t = terrL[p], woods = t === 'woods', trail = !woods && hwL[p] < 6;
      for (const side of [-1, 1]) {
        if (sc.course.track && side < 0) continue; // the infield
        const tries = sc.course.track ? [[0.12, 40, 40]] : woods ? [[0.82, 0.8, 5], [0.7, 7, 24]] : trail ? [[0.3, 3, 18]] : [[sparse, 8, 42]];
        tries.forEach(([pr, d0, dr], ti) => {
          const salt = 40 + ti * 7 + (side > 0 ? 3 : 0);
          if (H1(p, salt) > pr) return;
          const dist = hwL[p] + d0 + H1(p, salt + 1) * dr;
          const along = (H1(p, salt + 2) - 0.5) * 3;
          const x = X[p] + TY[p] * side * dist + TX[p] * along, y = Y[p] - TX[p] * side * dist + TY[p] * along;
          if (!clear(x, y, 1.2)) return;
          this.buckets[Math.floor(p / 8)].push({ p, x, y, z: elevLap(p) * EX, h: (woods ? 13 : 8.5) + H1(p, salt + 3) * 7, kind: kinds[Math.floor(H1(p, salt + 4) * kinds.length)], v: Math.floor(H1(p, salt + 5) * 6) });
        });
      }
    }
    if (sc.course.track) {
      const c = document.createElement('canvas'); c.width = 96; c.height = 48; const x = c.getContext('2d');
      x.fillStyle = '#4a525c'; x.fillRect(0, 0, 96, 48);
      const shirts = ['#e8e4da', '#2f5c9e', '#c8102e', '#f2c230', '#1d6b3c', '#ffffff', '#3b3b3b', '#d97a2b', '#7b4fa0'];
      const R = new RNG(sc.seed + 77);
      for (let y = 3; y < 48; y += 4) for (let xx = R.range(0, 3); xx < 96; xx += R.range(2.4, 3.6)) {
        if (R.next() < 0.1) continue;
        x.fillStyle = shirts[Math.floor(R.next() * shirts.length)]; x.fillRect(xx, y, 2, 2);
        x.fillStyle = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#5a3624'][Math.floor(R.next() * 4)]; x.fillRect(xx + 0.3, y - 1.2, 1.4, 1.2);
      }
      this.crowdPat = c;
    }
    this.ready = true;
  }

  lapPos(s) { return ((this.sc.track.offset + s) % this.lap + this.lap) % this.lap; }
  at(s) {
    // behind the start line the course continues straight back along the start direction:
    // the lap wraps onto the finish straight there, which can meet the start at a right
    // angle and put the camera off to the side before the gun
    if (s < 0) { const a = this.at(0); return { ...a, x: a.x + a.tx * s, y: a.y + a.ty * s, k: 0 }; }
    const p = this.lapPos(s), i = Math.floor(p), j = (i + 1) % this.lap, f = p - i;
    const { X, Y, TX, TY } = this;
    let tx = TX[i] + (TX[j] - TX[i]) * f, ty = TY[i] + (TY[j] - TY[i]) * f; const L = Math.hypot(tx, ty) || 1;
    return { x: X[i] + (X[j] - X[i]) * f, y: Y[i] + (Y[j] - Y[i]) * f, tx: tx / L, ty: ty / L, k: this.K[i] + (this.K[j] - this.K[i]) * f };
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
  hw(s) { const tr = this.sc.track; return s > tr.D + 2 ? (tr.chute || 10) / 2 : tr.widthAt(clamp(s, 0, tr.D)) / 2; }

  // ---------------------------------------------------------------- camera
  setCamera(dt) {
    const sc = this.sc, race = sc.race;
    const f = sc.follow || race.player || race.leader;
    if (!f) return null;
    const cs = f.s - BACK;
    const hwF = this.hw(f.s);
    const latT = clamp((f.vl ?? f.l) - hwF, -hwF, hwF);
    const jump = this.lastF !== f || this.cs == null || Math.abs(cs - this.cs) > 40;
    this.lastF = f; this.cs = cs;
    if (jump) this.lat = latT; else this.lat += (latT - this.lat) * Math.min(1, dt * 3 * Math.min(sc.timeScale || 1, 4));
    const c = this.at(cs);
    const [cx, cy] = this.side(c, this.lat);
    const look = this.at(f.s + 12);
    const [lx, ly] = this.side(look, this.lat);
    const camZ = Math.max(this.z(cs), this.z(f.s) - 0.4) + UP;
    const lz = this.z(f.s + 12) + 0.85;
    const fa = this.at(f.s), [fx, fy] = this.side(fa, this.lat);
    const toF = Math.atan2(fy - cy, fx - cx), toLook = Math.atan2(ly - cy, lx - cx);
    const yawT = toF + clamp(angDiff(toLook, toF), -0.22, 0.22);
    const pitchT = Math.atan2(camZ - lz, Math.hypot(lx - cx, ly - cy));
    if (jump || this.yaw == null) { this.yaw = yawT; this.pitch = pitchT; }
    else { this.yaw += angDiff(yawT, this.yaw) * Math.min(1, dt * 5); this.pitch += (pitchT - this.pitch) * Math.min(1, dt * 4); }
    this.cam = { x: cx, y: cy, z: camZ };
    return f;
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
  poly(ctx, pts, col) {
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
    this.F = Math.max(W * 0.62, Hv * 0.95);
    this.cx = W / 2; this.cyS = Hv * 0.44;
    this.cy_ = Math.cos(this.yaw); this.sy_ = Math.sin(this.yaw); this.cp_ = Math.cos(this.pitch); this.sp_ = Math.sin(this.pitch);
    const horizon = this.cyS - this.F * Math.tan(this.pitch);
    const haze = th.sky[1];
    const fogD = this.sc.course.weather === 'fog' ? 140 : this.sc.course.weather === 'rain' ? 320 : 560;
    const fog = (col, d) => mix(col, haze, clamp(d / fogD, 0, 1) * 0.82);

    // sky, sun, clouds, distant land
    const sky = ctx.createLinearGradient(0, horizon - Hv * 0.6, 0, horizon);
    sky.addColorStop(0, th.sky[0]); sky.addColorStop(1, th.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));
    const hfov = Math.atan(W / 2 / this.F);
    const sunAz = th.sun[0] * TAU, dA = angDiff(sunAz, this.yaw);
    if (Math.abs(dA) < hfov * 1.4 && sc.course.weather !== 'fog') {
      const sx = this.cx - Math.tan(clamp(dA, -1.2, 1.2)) * this.F, sy = horizon - (0.75 - th.sun[1]) * Hv * 0.5;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, Hv * 0.45);
      g.addColorStop(0, 'rgba(255,250,230,0.75)'); g.addColorStop(0.15, 'rgba(255,246,220,0.25)'); g.addColorStop(1, 'rgba(255,246,220,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, horizon + 4);
    }
    const tile = (img, par, bottom, drift = 0) => {
      if (!img) return;
      const tw = img.width / sc.dpr, thh = img.height / sc.dpr;
      let x0 = -((this.yaw * this.F * par + drift) % tw); if (x0 > 0) x0 -= tw;
      for (let x = x0; x < W; x += tw) ctx.drawImage(img, x, bottom - thh, tw, thh);
    };
    tile(sc.cloudTile, 0.5, horizon - Hv * 0.05, sc.time * 5);
    tile(sc.backTile, 0.85, horizon + 4);
    tile(sc.farTreeTile, 0.95, horizon + 3);
    const gnd = ctx.createLinearGradient(0, horizon, 0, H);
    gnd.addColorStop(0, fog(th.rough, fogD)); gnd.addColorStop(0.25, fog(th.rough, fogD * 0.35)); gnd.addColorStop(1, shade(th.rough, -0.08));
    ctx.fillStyle = gnd; ctx.fillRect(0, Math.max(0, horizon), W, H);
    // landmarks: far silhouettes that stay where they are on the map as you turn
    const lmFog = sc.course.weather === 'fog';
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
      // far landmarks are drawn a little larger than life (a long lens), so they read on screen
      lm.def.draw(ctx, p.x, p.y, p.k * (lm.zoom || 1), (c) => mix(c, haze, t), lm);
    }

    // samples along the course ahead
    const cs = this.cs, D = tr.D;
    const sMax = Math.min(cs + 340, D + 70);
    const S = [];
    for (let s = cs + 0.6; s <= sMax;) {
      const a = this.at(s), z = this.z(s), hw = this.hw(s);
      const i = tr.idx(clamp(s, 0, D));
      const c = this.proj(a.x, a.y, z);
      S.push({ s, a, z, hw, terr: s > D ? 'grass' : tr.terr[i], mud: tr.mudness[i], g: tr.grade[i], c });
      const ds = s - cs;
      s += ds < 18 ? 1.5 : ds < 60 ? 3 : ds < 160 ? 6 : 10;
    }
    // crest clipping: ground beyond a crest is hidden below the line the nearer ground reaches.
    // Each sample's line is the lowest of its centre and edges on screen, so a wide course seen
    // off-centre on a bend doesn't clip the near ground on the camera's side.
    const edge = (q, off, h = 0) => [...this.side(q.a, off), q.z + h];
    const clip = new Float32Array(S.length), low = new Float32Array(S.length);
    let m = H;
    for (let j = 0; j < S.length; j++) {
      clip[j] = m;
      const q = S[j];
      if (!q.c) { low[j] = H; continue; }
      let y = q.c.y;
      for (const off of [-q.hw - 2, q.hw + 2]) { const p = this.proj(...edge(q, off)); y = p ? Math.max(y, p.y) : H; }
      low[j] = y;
      m = Math.min(m, y);
    }
    const roofs = tr.features.filter((x) => x.type === 'roof'), bridges = tr.features.filter((x) => x.type === 'bridge'), waters = tr.features.filter((x) => x.type === 'water');
    // bridges are centred on `at`; roofs and water start there (as in the sim and the side view)
    const span = (x) => (x.type === 'bridge' ? [x.at - (x.len || 20) / 2, x.at + (x.len || 20) / 2] : [x.at, x.at + (x.len || 15)]);
    const inF = (list, s, pad = 0) => list.some((x) => { const [a, b] = span(x); return s >= a - pad && s <= b + pad; });

    // 1. verges, far to near
    const trk = !!sc.course.track;
    for (let j = S.length - 2; j >= 0; j--) {
      const a = S[j], b = S[j + 1], d = (a.c || b.c || { d: 1 }).d;
      const woods = a.terr === 'woods', vw = woods ? 34 : 70;
      let col = woods ? mix(th.rough, '#2c3a22', 0.45) : th.rough;
      if (!woods && Math.floor(a.s / 12) % 2) col = shade(col, 0.035);
      if (inF(bridges, a.s)) col = '#4d5552';
      if (inF(roofs, a.s, -6)) col = '#3d4b52';
      col = shade(col, clamp(a.g * 1.6, -0.12, 0.12));
      if (trk) col = th.grass;
      this.poly(ctx, [edge(a, -a.hw - vw), edge(b, -b.hw - vw), edge(b, b.hw + vw), edge(a, a.hw + vw)], fog(col, d));
      if (trk) {
        // the outer apron, then grandstands along the outside where the venue has them
        this.poly(ctx, [edge(a, a.hw, 0.01), edge(b, b.hw, 0.01), edge(b, b.hw + 3, 0.01), edge(a, a.hw + 3, 0.01)], fog(shade(sc.course.surface, -0.08), d));
        const lp = this.lapPos(a.s), st = (sc.course.stands || []).find(([p0, p1]) => lp >= p0 && lp < p1);
        if (st) {
          const [, , dep, ht] = st, o0 = a.hw + 3.5;
          this.poly(ctx, [edge(a, o0, 0), edge(b, o0, 0), edge(b, o0, 1.2), edge(a, o0, 1.2)], fog('#d9dcdf', d));
          if (!this.crowdFill) this.crowdFill = ctx.createPattern(this.crowdPat, 'repeat');
          this.poly(ctx, [edge(a, o0, 1.2), edge(b, o0, 1.2), edge(b, o0 + dep, ht), edge(a, o0 + dep, ht)], this.crowdFill);
          if (d > 60) this.poly(ctx, [edge(a, o0, 1.2), edge(b, o0, 1.2), edge(b, o0 + dep, ht), edge(a, o0 + dep, ht)], rgba(th.sky[1], clamp((d - 60) / 400, 0, 0.6)));
          this.poly(ctx, [edge(a, o0 + dep - 4, ht + 5), edge(b, o0 + dep - 4, ht + 5), edge(b, o0 + dep + 1, ht + 5.6), edge(a, o0 + dep + 1, ht + 5.6)], fog('#e4e7ea', d));
        }
      }
    }
    // 2. the course itself, far to near, clipped at crests
    const withClip = (j, fn) => {
      const cy = clip[j];
      if (cy >= H) return fn();
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, cy); ctx.clip(); fn(); ctx.restore();
    };
    for (let j = S.length - 2; j >= 0; j--) {
      const a = S[j], b = S[j + 1];
      if (!a.c && !b.c && a.s > cs + 2) continue;
      const d = (a.c || b.c || { d: 1 }).d;
      withClip(j, () => {
        let col = a.terr === 'track' ? sc.course.surface : SURF[a.terr] || (a.terr === 'grass' ? mix(th.grass, '#d9cf9a', 0.12) : a.terr === 'mud' ? mix(th.dirt, '#3e2b1d', 0.5) : th.dirt);
        if (a.terr !== 'track' && Math.floor(a.s / 4) % 2) col = shade(col, -0.035);
        col = shade(col, clamp(a.g * 1.6, -0.12, 0.12));
        this.poly(ctx, [edge(a, -a.hw, 0.02), edge(b, -b.hw, 0.02), edge(b, b.hw, 0.02), edge(a, a.hw, 0.02)], fog(col, d));
        // trampled line through the grass, wetter where the course is muddy
        if (a.terr === 'grass' && a.hw < 9 && a.mud > 0.15) {
          const wv = Math.min(a.hw * 0.55, 2.2);
          this.poly(ctx, [edge(a, -wv, 0.03), edge(b, -wv, 0.03), edge(b, wv, 0.03), edge(a, wv, 0.03)], fog(mix(col, th.dirt, clamp(a.mud, 0, 0.8)), d));
        }
        if (inF(waters, a.s + 0.01)) this.poly(ctx, [edge(a, -a.hw, 0.04), edge(b, -b.hw, 0.04), edge(b, b.hw, 0.04), edge(a, a.hw, 0.04)], fog(Math.floor(a.s) % 3 ? '#6c7f86' : '#8ea3a8', d));
        if ((a.s <= 0 && b.s > 0) || (a.s <= D && b.s > D)) {
          const s0 = a.s <= 0 && b.s > 0 ? 0 : D, q = { a: this.at(s0), z: this.z(s0) }, q2 = { a: this.at(s0 + 0.25), z: this.z(s0) };
          const hw = this.hw(s0 - 0.5);
          this.poly(ctx, [edge(q, -hw, 0.05), edge(q2, -hw, 0.05), edge(q2, hw, 0.05), edge(q, hw, 0.05)], '#f4f1e8');
        }
        if (trk) {
          // lane lines; lane 1's inside line is the kerb
          for (let k = 0; k <= 8; k++) {
            const off = -a.hw + (k * 2 * a.hw) / 8, offB = -b.hw + (k * 2 * b.hw) / 8;
            const p1 = this.proj(...edge(a, off, 0.03)), p2 = this.proj(...edge(b, offB, 0.03));
            if (!p1 || !p2) continue;
            ctx.strokeStyle = fog(k === 0 ? '#ffffff' : '#f1eee8', d); ctx.lineWidth = Math.max(0.7, (k === 0 ? 0.1 : 0.05) * p1.k);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          }
          return;
        }
        // tape along both edges, or railings on a bridge
        const bridge = inF(bridges, a.s);
        for (const side of [-1, 1]) {
          const p1 = this.proj(...edge(a, side * a.hw, bridge ? 1.05 : 0.8)), p2 = this.proj(...edge(b, side * b.hw, bridge ? 1.05 : 0.8));
          if (!p1 || !p2) continue;
          ctx.strokeStyle = bridge ? fog('#2f3a36', d) : Math.floor(a.s / 3) % 2 ? fog('#e8e2d6', d) : fog('#d23a2c', d);
          ctx.lineWidth = Math.max(1, (bridge ? 0.09 : 0.045) * p1.k);
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          if (bridge) this.poly(ctx, [edge(a, side * a.hw, 0), edge(b, side * b.hw, 0), edge(b, side * b.hw, 1.05), edge(a, side * a.hw, 1.05)], 'rgba(40,50,48,0.35)');
        }
      });
    }

    // 2b. realistic style: grass blades and clods fixed to the ground near the camera
    if (sc.gfx === 'real' && !trk) {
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
    const nb = this.buckets.length;
    for (let bi = Math.floor(pc / 8), c = 0; c < Math.ceil((sMax - cs) / 8) + 2; c++, bi = (bi + 1) % nb) {
      for (const t of this.buckets[bi]) {
        let ds = t.p - pc; if (ds < -this.lap / 2) ds += this.lap;
        const s = cs + ds;
        if (s < cs + 1 || s > sMax) continue;
        items.push({ s, t, k: 'tree' });
      }
    }
    for (let mm = Math.ceil(cs + 2); mm < Math.min(sMax, cs + 160); mm++) {
      if (mm > D + 40) break;
      const sC = clamp(mm, 0, D), i = tr.idx(sC);
      const dens = th.crowd * 0.24 * (mm < 150 || D - mm < 350 ? 3 : 1) * (tr.grade[i] > 0.04 ? 2.2 : 1) * (tr.terr[i] === 'woods' ? 0.35 : 1);
      if (trk) continue;
      if (H1(mm, 21) < dens && !inF(bridges, mm, 4)) items.push({ s: mm + H1(mm, 23), k: 'fan', m: mm, side: H1(mm, 31) < 0.5 ? -1 : 1, off: 0.9 + H1(mm, 22) * 2.4 });
      if (mm % 10 === 0 && mm < D) { items.push({ s: mm, k: 'stake', side: -1 }); items.push({ s: mm, k: 'stake', side: 1 }); }
      if (mm % 1000 === 0 && mm > 0 && mm < D) items.push({ s: mm, k: 'km', n: mm / 1000 });
    }
    for (const x of tr.features) if (x.at > cs && x.at < sMax) items.push({ s: x.at, k: x.type, f: x });
    if (D > cs && D < sMax) items.push({ s: D, k: 'finish' });
    for (const r of race.runners) { r._sx = null; if (r.s > cs + 0.8 && r.s < sMax) items.push({ s: r.s, k: 'runner', r }); }
    items.sort((a, b) => b.s - a.s);
    // where the runner we follow sits on screen: anyone between them and the lens who
    // covers them fades out
    {
      const fa = this.at(f.s), hwF = this.hw(f.s), [fx, fy] = this.side(fa, clamp((f.vl ?? f.l) - hwF, -hwF, hwF));
      const fp = this.proj(fx, fy, this.z(f.s));
      this.focusP = fp ? { x: fp.x, y: fp.y, k: fp.k, d: fp.d } : null;
    }
    const sIdx = (s) => { let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (S[md].s <= s) lo = md; else hi = md; } return lo; };
    const rate = Math.min(sc.timeScale, 2.5);
    for (const it of items) {
      const j = sIdx(it.s);
      const cy = Math.min(clip[j], low[j] + 2);
      const draw = () => this.item(ctx, it, dt, rate, fog);
      if (cy >= H) draw(); else { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, cy); ctx.clip(); draw(); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    this.s0 = cs; this.s1 = sMax;
  }

  item(ctx, it, dt, rate, fog) {
    const sc = this.sc, tr = sc.track;
    const q = { a: this.at(it.s), z: this.z(it.s) }, hw = this.hw(it.s);
    const pt = (off, h = 0) => { const [x, y] = this.side(q.a, off); return this.proj(x, y, q.z + h); };
    switch (it.k) {
      case 'tree': {
        const t = it.t, p = this.proj(t.x, t.y, t.z); if (!p) return;
        const spr = this.spr[t.kind][t.v], h = t.h * p.k, w = (h * spr.width) / spr.height;
        if (p.x + w < 0 || p.x - w > sc.W || h < 2) return;
        ctx.globalAlpha = 1 - clamp(p.d / 600, 0, 1) * 0.6;
        ctx.drawImage(spr, p.x - w / 2, p.y - h, w, h);
        ctx.globalAlpha = 1;
        return;
      }
      case 'fan': { const p = pt(it.side * (hw + it.off)); if (p && p.k > 1.2 && p.d > 3) drawSpectator(ctx, p.x, p.y, p.k, sc.fan(it.m), sc.time); return; }
      case 'stake': {
        const p = pt(it.side * hw); if (!p || p.k < 1.5) return;
        ctx.fillStyle = '#efeae0'; ctx.fillRect(p.x - 0.025 * p.k, p.y - 0.9 * p.k, Math.max(1, 0.05 * p.k), 0.9 * p.k);
        ctx.fillStyle = it.s % 20 ? '#d23a2c' : '#f2c230'; ctx.fillRect(p.x - 0.025 * p.k, p.y - 0.9 * p.k, Math.max(1, 0.05 * p.k), 0.16 * p.k);
        return;
      }
      case 'km': {
        const p = pt(-(hw + 0.6)); if (!p || p.k < 2 || p.d < 3) return;
        ctx.fillStyle = '#d8d4c8'; ctx.fillRect(p.x - 0.04 * p.k, p.y - 1.6 * p.k, 0.08 * p.k, 1.6 * p.k);
        ctx.fillStyle = '#111'; ctx.fillRect(p.x - 0.5 * p.k, p.y - 2.3 * p.k, 1.0 * p.k, 0.7 * p.k);
        ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(6, 0.5 * p.k)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`${it.n} KM`, p.x, p.y - 1.95 * p.k);
        return;
      }
      case 'hay': {
        const s1 = it.s + 0.6, q2 = { a: this.at(s1), z: this.z(s1) }, h2 = this.hw(s1);
        const e = (Q, off, h) => [...this.side(Q.a, off), Q.z + h];
        this.poly(ctx, [e(q2, -h2, 0.5), e(q2, h2, 0.5), e(q, hw, 0.5), e(q, -hw, 0.5)], '#e0c06a');
        this.poly(ctx, [e(q, -hw, 0), e(q, hw, 0), e(q, hw, 0.5), e(q, -hw, 0.5)], '#c49a3f');
        const a = pt(-hw, 0.25), b = pt(hw, 0.25);
        if (a && b) { ctx.strokeStyle = 'rgba(120,85,30,0.5)'; ctx.lineWidth = Math.max(1, 0.03 * a.k); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        return;
      }
      case 'mill': {
        // an old stone mill beside the course
        const side = H1(Math.round(it.s), 9) < 0.5 ? -1 : 1, off = side * (hw + 5);
        const A = { a: this.at(it.s - 8), z: this.z(it.s - 8) }, B = { a: this.at(it.s + 8), z: this.z(it.s + 8) };
        const e = (Q, o, h) => [...this.side(Q.a, o), Q.z + h];
        const far = off + side * 9;
        this.poly(ctx, [e(A, off, -0.3), e(B, off, -0.3), e(B, off, 7), e(A, off, 7)], fog('#b9a58a', this.proj(...e(A, off, 0))?.d || 50));
        this.poly(ctx, [e(A, off, 7), e(B, off, 7), e(B, (off + far) / 2, 10.5), e(A, (off + far) / 2, 10.5)], fog('#9a4b31', 60));
        for (let w = -6; w <= 6; w += 4) {
          const Q = { a: this.at(it.s + w), z: this.z(it.s + w) }, Q2 = { a: this.at(it.s + w + 1.4), z: this.z(it.s + w + 1.4) };
          this.poly(ctx, [e(Q, off - side * 0.05, 3.5), e(Q2, off - side * 0.05, 3.5), e(Q2, off - side * 0.05, 5.2), e(Q, off - side * 0.05, 5.2)], '#3a3530');
        }
        return;
      }
      case 'finish': {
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
        const off = clamp((r.vl ?? r.l) - rhw, -rhw, rhw);
        let hop = 0;
        for (const hb of sc.hays) { const d = r.s - (hb.at - 1.2); if (d > 0 && d < 2.4) hop = Math.sin((d / 2.4) * Math.PI) * 0.5; }
        const p = pt(off, hop); if (!p) return;
        const walk = r.done && r.v < 2.6;
        const cad = walk ? 0.9 : 0.55 + r.v * 0.18;
        if (r.v > 0.05) r.phase += dt * cad * TAU * rate;
        if (p.x < -p.k || p.x > sc.W + p.k) return;
        // runners right in front of the lens would block the view: fade them out
        const F = this.focusP, focus = r === this.lastF || r.isPlayer;
        const covers = F && !focus && p.d < F.d - 0.3 && Math.abs(p.x - F.x) < (p.k + F.k) * 0.32;
        if (!focus && p.d < 2.6) return; // right against the lens
        const fade = covers ? clamp((p.d - 3.5) / (F.d - 3.5), 0, 1) : 1;
        if (fade < 0.08) return;
        // shadow and ring only for a runner who is drawn (they were left on the ground alone)
        const base = pt(off, 0);
        if (base && p.k > 3) {
          ctx.globalAlpha = fade;
          ctx.fillStyle = 'rgba(15,20,10,0.22)'; ctx.beginPath(); ctx.ellipse(base.x, base.y, 0.32 * p.k, 0.07 * p.k, 0, 0, TAU); ctx.fill();
          if (r.isPlayer || (sc.highlightTeam && r.teamId === sc.highlightTeam)) {
            ctx.strokeStyle = r.isPlayer ? '#e2231a' : 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1.5, 0.05 * p.k);
            ctx.beginPath(); ctx.ellipse(base.x, base.y, 0.42 * p.k, 0.1 * p.k, 0, 0, TAU); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        const opts = { gloves: sc.cold, bonk: r.bonk && !r.done, bib: r.isPlayer };
        if (covers) {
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
          ctx.globalAlpha = a * a * 0.85;
          ctx.drawImage(g, 0, 0, gw, gh, p.x - bw / 2, p.y - (bh - foot), bw, bh);
        } else {
          ctx.globalAlpha = 1 - clamp(p.d / 600, 0, 1) * 0.5;
          drawRunnerBack(ctx, p.x, p.y, p.k, r.phase, r.ath.look, kitFor(r.team), opts);
        }
        ctx.globalAlpha = 1;
        r._sx = p.x; r._sy = p.y - ((r.ath.look.height || 1.75) + 0.2) * p.k;
        return;
      }
      default:
    }
  }
}
