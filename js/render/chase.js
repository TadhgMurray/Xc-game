// Chase camera: the race seen from just behind a runner.
//
// The course becomes a 3D ribbon. Its plan comes from the course map, scaled so
// one loop is exactly the lap length. Narrow trails get gentle bends so woods
// sections wind the way trails do. Height comes from the real elevation profile,
// lightly exaggerated so the climbs read on screen. Ground is drawn far-to-near
// as strips. Anything beyond a crest is clipped at the crest line, the way old
// road-racing games did it.

import { clamp, mix, shade, RNG } from '../util.js';
import { coursePath, pointAt } from './overview.js';
import { drawRunnerBack, drawSpectator, kitFor } from './runner.js';

const TAU = Math.PI * 2;
const EX = 1.35; // vertical exaggeration
const BACK = 7.5, UP = 2.35, NEAR = 0.35;
const H1 = (i, salt) => {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const SURF = { paved: '#8e8e88', gravel: '#a39a8a', sand: '#d8c39a' };
const AMP = { woods: 3.6, dirt: 2.4, mud: 2.6, gravel: 2, sand: 1.5, grass: 0, paved: 0 };

export class ChaseView {
  constructor(scene) { this.sc = scene; this.ready = false; }

  // ---------------------------------------------------------------- geometry
  build() {
    const sc = this.sc, tr = sc.track, course = sc.course, lap = tr.lap;
    const n = Math.ceil(lap) + 1;
    const path = coursePath(course);
    const k = lap / path.len;
    const bx = new Float32Array(n), by = new Float32Array(n);
    for (let p = 0; p < n; p++) { const [mx, my] = pointAt(path, (p % lap) / lap); bx[p] = mx * k; by[p] = -my * k; }
    // widest the course gets at each lap position (the start funnel included)
    const hwL = new Float32Array(n), terrL = new Array(n), ampRaw = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      const sx = course.s.find((x) => p >= x[0] && p < x[1]) || course.s[course.s.length - 1];
      hwL[p] = sx[4] / 2; terrL[p] = sx[3];
      ampRaw[p] = sx[4] < 12 ? (AMP[sx[3]] ?? 1) || (sx[3] === 'grass' ? 1.3 : 0) : 0;
    }
    for (let i = 0; i <= tr.D; i++) { const p = (tr.offset + i) % lap | 0; hwL[p] = Math.max(hwL[p], tr.width[i] / 2); }
    for (const f of course.features || []) if (f.type === 'bridge') for (let p = Math.floor(f.at - f.len); p < f.at + f.len; p++) ampRaw[((p % lap) + lap) % lap | 0] = 0;
    // blur the bend amplitude so trails ease in and out of their wiggles
    const amp = new Float32Array(n), R = 30;
    for (let p = 0; p < n; p++) { let s = 0; for (let j = -R; j <= R; j++) s += ampRaw[(((p + j) % lap) + lap) % lap | 0]; amp[p] = s / (R * 2 + 1); }
    const rng = new RNG(sc.seed + 5);
    const ph1 = rng.range(0, TAU), ph2 = rng.range(0, TAU);
    const X = new Float32Array(n), Y = new Float32Array(n);
    const wrap = (p) => (((p % lap) + lap) % lap) | 0;
    for (let p = 0; p < n; p++) {
      const a = wrap(p - 4), b = wrap(p + 4);
      let tx = bx[b] - bx[a], ty = by[b] - by[a]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      const off = amp[p] * (0.62 * Math.sin(p / 26 + ph1) + 0.38 * Math.sin(p / 11.5 + ph2));
      X[p] = bx[p] + ty * off; Y[p] = by[p] - tx * off;
    }
    const TX = new Float32Array(n), TY = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      const a = wrap(p - 3), b = wrap(p + 3);
      let tx = X[b] - X[a], ty = Y[b] - Y[a]; const L = Math.hypot(tx, ty) || 1;
      TX[p] = tx / L; TY[p] = ty / L;
    }
    Object.assign(this, { lap, n, X, Y, TX, TY, hwL, terrL });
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
        const tries = woods ? [[0.82, 0.8, 5], [0.7, 7, 24]] : trail ? [[0.3, 3, 18]] : [[sparse, 8, 42]];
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
    this.ready = true;
  }

  lapPos(s) { return ((this.sc.track.offset + s) % this.lap + this.lap) % this.lap; }
  at(s) {
    const p = this.lapPos(s), i = Math.floor(p), j = (i + 1) % this.lap, f = p - i;
    const { X, Y, TX, TY } = this;
    let tx = TX[i] + (TX[j] - TX[i]) * f, ty = TY[i] + (TY[j] - TY[i]) * f; const L = Math.hypot(tx, ty) || 1;
    return { x: X[i] + (X[j] - X[i]) * f, y: Y[i] + (Y[j] - Y[i]) * f, tx: tx / L, ty: ty / L };
  }
  z(s) { const tr = this.sc.track; return tr.elevAt(clamp(s, 0, tr.D)) * EX; }
  hw(s) { const tr = this.sc.track; return s > tr.D + 2 ? 3.5 : tr.widthAt(clamp(s, 0, tr.D)) / 2; }

  // ---------------------------------------------------------------- camera
  setCamera(dt) {
    const sc = this.sc, race = sc.race;
    const f = sc.follow || race.player || race.leader;
    if (!f) return null;
    const cs = f.s - BACK;
    const hwF = this.hw(f.s);
    const latT = clamp((f.vl ?? f.l) - hwF, -hwF, hwF) * 0.9;
    const jump = this.lastF !== f || this.cs == null || Math.abs(cs - this.cs) > 40;
    this.lastF = f; this.cs = cs;
    if (jump) this.lat = latT; else this.lat += (latT - this.lat) * Math.min(1, dt * 3);
    const c = this.at(cs);
    const cx = c.x + c.ty * this.lat, cy = c.y - c.tx * this.lat;
    const look = this.at(f.s + 12);
    const lx = look.x + look.ty * this.lat * 0.6, ly = look.y - look.tx * this.lat * 0.6;
    const camZ = Math.max(this.z(cs), this.z(f.s) - 0.4) + UP;
    const lz = this.z(f.s + 12) + 0.85;
    const yawT = Math.atan2(ly - cy, lx - cx);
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
    const edge = (q, off, h = 0) => [q.a.x + q.a.ty * off, q.a.y - q.a.tx * off, q.z + h];
    const clip = new Float32Array(S.length);
    let m = H;
    for (let j = 0; j < S.length; j++) {
      clip[j] = m;
      const q = S[j];
      if (!q.c) continue;
      let y = q.c.y;
      for (const off of [-q.hw, q.hw]) { const p = this.proj(...edge(q, off)); y = p ? Math.max(y, p.y) : H; }
      m = Math.min(m, y);
    }
    const roofs = tr.features.filter((x) => x.type === 'roof'), bridges = tr.features.filter((x) => x.type === 'bridge'), waters = tr.features.filter((x) => x.type === 'water');
    // bridges are centred on `at`; roofs and water start there (as in the sim and the side view)
    const span = (x) => (x.type === 'bridge' ? [x.at - (x.len || 20) / 2, x.at + (x.len || 20) / 2] : [x.at, x.at + (x.len || 15)]);
    const inF = (list, s, pad = 0) => list.some((x) => { const [a, b] = span(x); return s >= a - pad && s <= b + pad; });

    // 1. verges, far to near
    for (let j = S.length - 2; j >= 0; j--) {
      const a = S[j], b = S[j + 1], d = (a.c || b.c || { d: 1 }).d;
      const woods = a.terr === 'woods', vw = woods ? 34 : 70;
      let col = woods ? mix(th.rough, '#2c3a22', 0.45) : th.rough;
      if (!woods && Math.floor(a.s / 12) % 2) col = shade(col, 0.035);
      if (inF(bridges, a.s)) col = '#4d5552';
      if (inF(roofs, a.s, -6)) col = '#3d4b52';
      col = shade(col, clamp(a.g * 1.6, -0.12, 0.12));
      this.poly(ctx, [edge(a, -a.hw - vw), edge(b, -b.hw - vw), edge(b, b.hw + vw), edge(a, a.hw + vw)], fog(col, d));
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
        let col = SURF[a.terr] || (a.terr === 'grass' ? mix(th.grass, '#d9cf9a', 0.12) : a.terr === 'mud' ? mix(th.dirt, '#3e2b1d', 0.5) : th.dirt);
        if (Math.floor(a.s / 4) % 2) col = shade(col, -0.035);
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
      if (H1(mm, 21) < dens && !inF(bridges, mm, 4)) items.push({ s: mm + H1(mm, 23), k: 'fan', m: mm, side: H1(mm, 31) < 0.5 ? -1 : 1, off: 0.9 + H1(mm, 22) * 2.4 });
      if (mm % 10 === 0 && mm < D) { items.push({ s: mm, k: 'stake', side: -1 }); items.push({ s: mm, k: 'stake', side: 1 }); }
      if (mm % 1000 === 0 && mm > 0 && mm < D) items.push({ s: mm, k: 'km', n: mm / 1000 });
    }
    for (const x of tr.features) if (x.at > cs && x.at < sMax) items.push({ s: x.at, k: x.type, f: x });
    if (D > cs && D < sMax) items.push({ s: D, k: 'finish' });
    for (const r of race.runners) { r._sx = null; if (r.s > cs + 0.8 && r.s < sMax) items.push({ s: r.s, k: 'runner', r }); }
    items.sort((a, b) => b.s - a.s);
    const sIdx = (s) => { let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (S[md].s <= s) lo = md; else hi = md; } return lo; };
    const rate = Math.min(sc.timeScale, 2.5);
    for (const it of items) {
      const j = sIdx(it.s);
      const cy = Math.min(clip[j], S[j].c ? S[j].c.y + 2 : H);
      const draw = () => this.item(ctx, it, dt, rate, fog);
      if (cy >= H) draw(); else { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, cy); ctx.clip(); draw(); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    this.s0 = cs; this.s1 = sMax;
  }

  item(ctx, it, dt, rate, fog) {
    const sc = this.sc, tr = sc.track;
    const q = { a: this.at(it.s), z: this.z(it.s) }, hw = this.hw(it.s);
    const pt = (off, h = 0) => this.proj(q.a.x + q.a.ty * off, q.a.y - q.a.tx * off, q.z + h);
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
      case 'fan': { const p = pt(it.side * (hw + it.off)); if (p && p.k > 1.2) drawSpectator(ctx, p.x, p.y, p.k, sc.fan(it.m), sc.time); return; }
      case 'stake': {
        const p = pt(it.side * hw); if (!p || p.k < 1.5) return;
        ctx.fillStyle = '#efeae0'; ctx.fillRect(p.x - 0.025 * p.k, p.y - 0.9 * p.k, Math.max(1, 0.05 * p.k), 0.9 * p.k);
        ctx.fillStyle = it.s % 20 ? '#d23a2c' : '#f2c230'; ctx.fillRect(p.x - 0.025 * p.k, p.y - 0.9 * p.k, Math.max(1, 0.05 * p.k), 0.16 * p.k);
        return;
      }
      case 'km': {
        const p = pt(-(hw + 0.6)); if (!p || p.k < 2) return;
        ctx.fillStyle = '#d8d4c8'; ctx.fillRect(p.x - 0.04 * p.k, p.y - 1.6 * p.k, 0.08 * p.k, 1.6 * p.k);
        ctx.fillStyle = '#111'; ctx.fillRect(p.x - 0.5 * p.k, p.y - 2.3 * p.k, 1.0 * p.k, 0.7 * p.k);
        ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(6, 0.5 * p.k)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`${it.n} KM`, p.x, p.y - 1.95 * p.k);
        return;
      }
      case 'hay': {
        const s1 = it.s + 0.6, q2 = { a: this.at(s1), z: this.z(s1) }, h2 = this.hw(s1);
        const e = (Q, off, h) => [Q.a.x + Q.a.ty * off, Q.a.y - Q.a.tx * off, Q.z + h];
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
        const e = (Q, o, h) => [Q.a.x + Q.a.ty * o, Q.a.y - Q.a.tx * o, Q.z + h];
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
        const base = pt(off, 0);
        if (base && p.k > 3) {
          ctx.fillStyle = 'rgba(15,20,10,0.22)'; ctx.beginPath(); ctx.ellipse(base.x, base.y, 0.32 * p.k, 0.07 * p.k, 0, 0, TAU); ctx.fill();
          if (r.isPlayer || (sc.highlightTeam && r.teamId === sc.highlightTeam)) {
            ctx.strokeStyle = r.isPlayer ? '#e2231a' : 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1.5, 0.05 * p.k);
            ctx.beginPath(); ctx.ellipse(base.x, base.y, 0.42 * p.k, 0.1 * p.k, 0, 0, TAU); ctx.stroke();
          }
        }
        if (p.x < -p.k || p.x > sc.W + p.k) return;
        // runners right in front of the lens would block the view: fade them out
        if (!r.isPlayer && p.d < 6.5 && r !== sc.follow) { if (p.d < 3.6) return; ctx.globalAlpha = ((p.d - 3.6) / 2.9) ** 2 * 0.9; }
        else ctx.globalAlpha = 1 - clamp(p.d / 600, 0, 1) * 0.5;
        drawRunnerBack(ctx, p.x, p.y, p.k, r.phase, r.ath.look, kitFor(r.team), { gloves: sc.cold, bonk: r.bonk && !r.done, bib: r.isPlayer });
        ctx.globalAlpha = 1;
        r._sx = p.x; r._sy = p.y - ((r.ath.look.height || 1.75) + 0.2) * p.k;
        return;
      }
      default:
    }
  }
}
