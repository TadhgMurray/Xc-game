// The steeplechase on screen, in both cameras: the barriers (white with black stripes on
// a heavy frame, across lanes one to three and a little over the kerb), the water jump
// (a fixed barrier, then a pit that is deepest under the barrier and slopes up to track
// level), the path off the oval to it, and the runners' hurdling and water-jump poses.
// The pit and its path are part of the track, there on every lap; the barriers are only
// out on the laps that are run over them (none on the part-lap from the start).

import { clamp, mix, smooth } from '../util.js';
import { detourDepth, detourAt, jumpPose } from '../sim/trackEvents.js';

const PATH_W = 3.66; // the water jump and its path, metres across (the pit is 3.66 m square)
const PIT_L = 3.66;
const BAR = [-0.3, 3.64]; // a barrier, from just over the kerb to past lane three
const RAIL = 0.127; // the top bar is 127 mm square
// The side camera looks across the track from the outside, so an outside water jump comes
// straight at it; it is drawn nearer the track than it is, to stay in shot.
const SIDE_OUT = 0.6;

const lapPos = (race, s) => race.track.lapPos(s);
// lateral offset of the water-jump path (by lap position: the path is always there)
function pathAt(race, s, side) {
  const S = race.steeple, d = detourDepth(S, lapPos(race, s));
  return side && S.out ? d * SIDE_OUT : d;
}
// where a runner is drawn, laterally: on the path only on the laps that use it
export function runnerShift(race, s, side) {
  const d = detourAt(race, s);
  return side && race.steeple?.out ? d * SIDE_OUT : d;
}
// lap n's water-jump stretch in race metres: [path start, barrier, path end]
function waters(race, s0, s1) {
  const S = race.steeple, tr = race.track, lap = tr.lap, out = [];
  for (let k = Math.floor((s0 + tr.offset - S.b) / lap) - 1; ; k++) {
    const base = k * lap - tr.offset;
    if (base + S.a > s1) break;
    if (base + S.b < s0) continue;
    out.push([base + S.a, base + S.pW, base + S.b]);
  }
  return out;
}

// --- poses ----------------------------------------------------------------------------
// Bend the side-view pose into a hurdle stride: lead leg reaching out straight in front,
// trail leg folded up behind. On the water barrier the runner steps up with one foot on the
// rail, then drives off it into the pit.
export function jumpLegs(pose, jp) {
  if (!jp) return pose;
  const k = pose.k, th = 0.45 * k, sh = 0.46 * k, fl = 0.24 * k;
  const set = (L, a1, a2, b) => {
    const kx = Math.sin(a1) * th, ky = -Math.cos(a1) * th, ax = kx + Math.sin(a2) * sh, ay = ky - Math.cos(a2) * sh;
    const fa = a2 + Math.PI / 2 - 0.1, fx = ax + Math.sin(fa) * fl, fy = ay - Math.cos(fa) * fl;
    L.kx += (kx - L.kx) * b; L.ky += (ky - L.ky) * b; L.ax += (ax - L.ax) * b; L.ay += (ay - L.ay) * b; L.fx += (fx - L.fx) * b; L.fy += (fy - L.fy) * b;
  };
  const [lead, trail] = pose.legs;
  if (jp.water && jp.on) {
    // one foot up on the rail, knee bent, the other leg swinging through
    const b = smooth(clamp(jp.u / 0.4, 0, 1));
    set(lead, 0.9, -0.5, b); set(trail, -0.35, -0.6, b);
  } else if (jp.wade != null) {
    const b = jp.wade * 0.6; // landing: knees bent, absorbing it
    set(lead, 0.55, -0.35, b); set(trail, -0.25, -0.9, b);
  } else {
    const b = Math.sin(clamp(jp.water ? (jp.u - 0.4) / 0.4 : jp.u, 0, 1) * Math.PI);
    set(lead, 1.25, 1.45, b); set(trail, 0.6, -1.6, b);
  }
  return pose;
}
// how far through a hurdle stride a runner is, for the camera behind (0: running)
export function hurdleAmount(jp) {
  if (!jp || jp.wade != null) return 0;
  if (jp.water) return jp.on ? 0.4 : Math.sin(clamp((jp.u - 0.4) / 0.4, 0, 1) * Math.PI);
  return Math.sin(clamp(jp.u, 0, 1) * Math.PI);
}
export { jumpPose };

// --- side view ------------------------------------------------------------------------
// The path to the water jump and the pit, on the ground, before anyone is drawn.
export function sideGround(sc, ctx, s0, s1) {
  const race = sc.race, tr = sc.track, ppm = sc.ppm, D = tr.D;
  const dep = (s, l) => sc.ly(s, tr.widthAt(clamp(s, 0, D)) - l);
  for (const [a, pw, b] of waters(race, s0 - 4, s1 + 4)) {
    const lo = Math.max(a, s0 - 2), hi = Math.min(b, s1 + 2);
    if (hi > lo) {
      ctx.fillStyle = race.course.surface || '#b5523b';
      ctx.beginPath();
      for (let s = lo; s <= hi; s += 1) ctx.lineTo(sc.sx(s), dep(s, pathAt(race, s, true) - 0.15));
      for (let s = hi; s >= lo; s -= 1) ctx.lineTo(sc.sx(s), dep(s, pathAt(race, s, true) + PATH_W + 0.15));
      ctx.closePath(); ctx.fill();
      // its white edges, where it has left the oval
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1, ppm * 0.05);
      for (const e of [0, PATH_W]) {
        ctx.beginPath(); let on = false;
        for (let s = lo; s <= hi; s += 1) {
          const d = pathAt(race, s, true), off = race.steeple.out ? d > 0.3 : d < -0.3;
          if (!off) { on = false; continue; }
          const x = sc.sx(s), y = dep(s, d + e);
          on ? ctx.lineTo(x, y) : ctx.moveTo(x, y); on = true;
        }
        ctx.stroke();
      }
    }
    // the pit: deep under the barrier, sloping up to the far end
    if (pw + PIT_L < s0 - 2 || pw > s1 + 2) continue;
    const d = pathAt(race, pw, true), y = (s, l) => dep(s, d + l);
    const x0 = sc.sx(pw + 0.1), x1 = sc.sx(pw + PIT_L);
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, '#1f4d63'); g.addColorStop(0.55, '#3f7f96'); g.addColorStop(1, mix('#7fb3c2', race.course.surface || '#b5523b', 0.35));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x0, y(pw, 0)); ctx.lineTo(x1, y(pw, 0)); ctx.lineTo(x1, y(pw, PATH_W)); ctx.lineTo(x0, y(pw, PATH_W)); ctx.closePath(); ctx.fill();
    // the pit's near wall below the rim, and ripples
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x0, y(pw, 0) - 1, x1 - x0, Math.max(1, ppm * 0.06));
    ctx.strokeStyle = 'rgba(235,245,250,0.5)'; ctx.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      const u = ((k * 0.37 + sc.time * 0.15) % 1), l = 0.4 + ((k * 0.61) % 1) * (PATH_W - 0.8), xx = x0 + (x1 - x0) * u * 0.85;
      ctx.beginPath(); ctx.moveTo(xx, y(pw, l)); ctx.lineTo(xx + ppm * 0.45, y(pw, l)); ctx.stroke();
    }
  }
}

// The barriers, in short lengths so runners in front of and behind them sort properly
// (the stripes come from alternating the lengths). Items for the scene's depth sort.
export function sideItems(sc, s0, s1) {
  const race = sc.race, S = race.steeple, tr = sc.track, out = [];
  if (!S) return out;
  for (const J of S.jumps) {
    if (J.at < s0 - 2 || J.at > s1 + 2) continue;
    const w = tr.widthAt(clamp(J.at, 0, tr.D));
    const [l0, l1] = J.water ? [pathAt(race, J.at, true), pathAt(race, J.at, true) + PATH_W] : BAR;
    const n = 8, posts = [0, Math.floor(n / 2), n - 1], mid = w - (l0 + l1) / 2;
    for (let i = 0; i < n; i++) {
      const a = l0 + ((l1 - l0) * i) / n, b = l0 + ((l1 - l0) * (i + 1)) / n;
      const post = posts.includes(i) ? (i === n - 1 ? w - b + 0.06 : w - a - 0.06) : null;
      out.push({ s: J.at, dep: w - (a + b) / 2, draw: (ctx) => sideBar(sc, ctx, J.at, w - a, w - b, mid, i % 2 ? '#1b1b1b' : '#f4f2ec', post, S.height) });
    }
  }
  return out;
}
// One length of a barrier's top bar, from depth dA (far) to dB (near). Seen from the side
// a barrier runs straight away from the camera; leaning its far end a little towards the
// middle of the screen, as a lens would, makes it read as a bar across the track.
const SKEW = 0.14;
function sideBar(sc, ctx, s, dA, dB, mid, col, post, h) {
  const ppm = sc.ppm, x0 = sc.sx(s), dir = Math.sign(sc.W / 2 - x0) || 1, sk = sc.depthScale(sc.vd(s, (dA + dB) / 2)) * ppm;
  const X = (d) => x0 + (d - mid) * SKEW * ppm * dir;
  const hw = Math.max(1.5, 0.07 * sk), t = Math.max(2, RAIL * sk * 1.3);
  if (post != null) {
    const yp = sc.ly(s, post), hp = h * sk, xp = X(post);
    ctx.fillStyle = '#e9e6df'; ctx.fillRect(xp - hw * 0.5, yp - hp, hw, hp); // the upright
    ctx.strokeStyle = '#8d8a83'; ctx.lineWidth = Math.max(1, 0.06 * sk); // a foot along the track
    ctx.beginPath(); ctx.moveTo(xp - 0.35 * ppm, yp); ctx.lineTo(xp + 0.35 * ppm, yp); ctx.stroke();
  }
  // the top face from the far end to the near one, then the bar's own depth below it
  const ya = sc.ly(s, dA) - h * sk, yb = sc.ly(s, dB) - h * sk, xa = X(dA), xb = X(dB);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(xa - hw, ya); ctx.lineTo(xa + hw, ya); ctx.lineTo(xb + hw, yb); ctx.lineTo(xb + hw, yb + t); ctx.lineTo(xb - hw, yb + t); ctx.lineTo(xb - hw, yb); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; // the bar's face towards the camera, in shade
  ctx.beginPath(); ctx.moveTo(xa - hw, ya); ctx.lineTo(xb - hw, yb); ctx.lineTo(xb - hw, yb + t); ctx.lineTo(xa - hw, ya + t); ctx.closePath(); ctx.fill();
}

// --- behind view ----------------------------------------------------------------------
// An outside water jump pushes the stands back on that bend.
export function standPush(view, s) {
  const race = view.sc.race, S = race.steeple;
  if (!S || !S.out) return 0;
  const hw = view.hw(s);
  return Math.max(0, -hw + pathAt(race, s, false) + PATH_W + 0.6 - (hw + 3.5));
}
// The path and the pit, as part of each strip of the course (drawn far to near).
export function chaseGround(view, ctx, a, b, dist, edge, fog) {
  const race = view.sc.race, S = race.steeple;
  if (!S) return;
  const dA = pathAt(race, a.s, false), dB = pathAt(race, b.s, false);
  if (Math.abs(dA) < 0.05 && Math.abs(dB) < 0.05) return;
  const surf = race.course.surface || '#b5523b';
  const L = (q, d, l, h = 0.025) => edge(q, -q.hw + d + l, h);
  view.poly(ctx, [L(a, dA, -0.15), L(b, dB, -0.15), L(b, dB, PATH_W + 0.15), L(a, dA, PATH_W + 0.15)], fog(surf, dist));
  for (const e of [0, PATH_W]) {
    if (S.out ? dA < 0.3 : dA > -0.3) continue;
    const p1 = view.proj(...L(a, dA, e, 0.03)), p2 = view.proj(...L(b, dB, e, 0.03));
    if (!p1 || !p2) continue;
    ctx.strokeStyle = fog('#f1eee8', dist); ctx.lineWidth = Math.max(0.7, 0.05 * p1.k);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
  }
  // the pit
  for (const [, pw] of waters(race, a.s - PIT_L, b.s + 1)) {
    const lo = Math.max(a.s, pw), hi = Math.min(b.s, pw + PIT_L);
    if (hi <= lo) continue;
    const q0 = { a: view.at(lo), z: view.z(lo), hw: view.hw(lo) }, q1 = { a: view.at(hi), z: view.z(hi), hw: view.hw(hi) };
    const d = pathAt(race, pw, false), u = (lo - pw) / PIT_L;
    const col = mix('#1f4d63', '#6fa6b6', u);
    view.poly(ctx, [L(q0, d, 0, 0.03), L(q1, d, 0, 0.03), L(q1, d, PATH_W, 0.03), L(q0, d, PATH_W, 0.03)], fog(col, dist));
  }
}
// barriers ahead, as items sorted with the runners
export function chaseItems(view, cs, sMax) {
  const S = view.sc.race.steeple, out = [];
  if (!S) return out;
  for (const J of S.jumps) if (J.at > cs + 0.8 && J.at < sMax) out.push({ s: J.at, k: 'steeple', J });
  return out;
}
export function chaseBarrier(view, ctx, it, fog) {
  const race = view.sc.race, S = race.steeple, J = it.J, s = J.at;
  const q = { a: view.at(s), z: view.z(s) }, hw = view.hw(s), h = S.height;
  const [l0, l1] = J.water ? [pathAt(race, s, false), pathAt(race, s, false) + PATH_W] : BAR;
  const pt = (l, z) => { const [x, y] = view.side(q.a, -hw + l); return view.proj(x, y, q.z + z); };
  const p0 = pt(l0, 0); if (!p0 || p0.k < 0.4) return;
  const dist = p0.d;
  // uprights and feet
  for (const l of [l0 + 0.08, (l0 + l1) / 2, l1 - 0.08]) {
    const g = pt(l, 0), t = pt(l, h - RAIL); if (!g || !t) continue;
    ctx.strokeStyle = fog('#dcd8cf', dist); ctx.lineWidth = Math.max(1, 0.07 * g.k);
    ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(t.x, t.y); ctx.stroke();
  }
  // the top bar, striped
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = l0 + ((l1 - l0) * i) / n, b = l0 + ((l1 - l0) * (i + 1)) / n;
    const A = pt(a, h), B = pt(b, h), A2 = pt(a, h - RAIL), B2 = pt(b, h - RAIL);
    if (!A || !B || !A2 || !B2) continue;
    ctx.fillStyle = fog(i % 2 ? '#1b1b1b' : '#f4f2ec', dist);
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(B2.x, B2.y); ctx.lineTo(A2.x, A2.y); ctx.closePath(); ctx.fill();
  }
}

// a splash as a runner lands in the pit (side view particles)
export function splashFx(sc, r, jp) {
  if (!jp || jp.wade == null || jp.wade < 0.5 || r._spl === r.nj) return;
  r._spl = r.nj;
  sc.emit('splash', r, 8);
}
