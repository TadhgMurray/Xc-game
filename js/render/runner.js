// Articulated runner drawn in metres, side view, facing +x.
// The gait is a two-segment leg with a sinusoidal hip and a knee that folds in
// early swing; arms counter-swing. Hip height comes from the stance leg so the
// body rises and falls naturally through each stride.

import { shade, clamp, mix, luminance } from '../util.js';

const TAU = Math.PI * 2;

// How far down a fallen runner is, 0 (on their feet) to 1 (flat out): a quick pitch
// forward, a moment on the ground, then up through a kneel.
export function fallAmount(r, t) {
  if (!r.fall) return 0;
  const f = (t - r.fall.t0) / r.fall.dur;
  if (f < 0 || f >= 1) return 0;
  if (f < 0.12) { const u = f / 0.12; return u * u; }
  if (f < 0.62) return 1;
  const u = (f - 0.62) / 0.38; return 1 - u * u * (3 - 2 * u);
}

export function kitFor(team) {
  if (!team) return { primary: '#3a3a3a', secondary: '#e8e8e8', style: 'plain', shorts: '#1b1b1b' };
  return team.kit || (team.kit = {
    primary: team.colors[0], secondary: team.colors[1] || '#ffffff',
    style: team.kitStyle || ['sash', 'stripe', 'band', 'yoke', 'plain', 'sash'][Math.abs(hashCode(team.id || team.name)) % 6],
    shorts: team.shorts || shade(team.colors[0], -0.45),
  });
}
// A limb segment that tapers from w0 to w1, with rounded ends so joints read as joints.
// `bulge` swells the middle (a calf, a thigh). Works in either y-up or y-down space.
export function limb(ctx, x0, y0, x1, y1, w0, w1, col, bulge = 0) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-6, nx = -dy / L, ny = dx / L;
  const h0 = w0 / 2, h1 = w1 / 2, hm = (h0 + h1) / 2 + bulge;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x0 + nx * h0, y0 + ny * h0);
  ctx.quadraticCurveTo(mx + nx * hm * 1.06, my + ny * hm * 1.06, x1 + nx * h1, y1 + ny * h1);
  ctx.arc(x1, y1, h1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), dx * ny - dy * nx > 0);
  ctx.quadraticCurveTo(mx - nx * hm * 1.06, my - ny * hm * 1.06, x0 - nx * h0, y0 - ny * h0);
  ctx.arc(x0, y0, h0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), dx * ny - dy * nx > 0);
  ctx.closePath(); ctx.fill();
}

// A running shoe seen from the side: ankle (ax, ay) to toe (fx, fy). Local space is y-up
// with the runner facing +x, so the top of the shoe is always on the (-uy, ux) side.
function shoe(ctx, ax, ay, fx, fy, k, col, soleCol) {
  const dx = fx - ax, dy = fy - ay, L = Math.hypot(dx, dy) || 1e-6, ux = dx / L, uy = dy / L;
  const nx = -uy, ny = ux;
  const P = (a, b) => [ax + ux * a + nx * b, ay + uy * a + ny * b];
  const t = 0.045 * k, toe = L * 0.98, heel = -0.045 * k;
  // the upper: a heel counter behind the ankle, a low toe box
  const up = [P(heel, -t * 0.7), P(toe * 0.8, -t * 0.75), P(toe, -t * 0.45), P(toe * 0.97, -t * 0.05), P(toe * 0.6, t * 0.45), P(0.01 * k, t * 1.0), P(heel * 1.05, t * 0.55)];
  ctx.fillStyle = col; ctx.beginPath(); up.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
  // midsole: thick under the heel, thinner under the toe, with a little toe spring
  const ms = [P(heel * 1.1, -t * 0.55), P(toe * 0.85, -t * 0.62), P(toe * 1.02, -t * 0.4), P(toe * 0.98, -t * 1.0), P(toe * 0.55, -t * 1.25), P(heel * 0.6, -t * 1.45), P(heel * 1.15, -t * 1.2)];
  ctx.fillStyle = soleCol; ctx.beginPath(); ms.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
}

// A quad with square ends (shorts legs: round caps made them read as balls).
function quad(ctx, x0, y0, x1, y1, w0, w1, col) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-6, nx = -dy / L, ny = dx / L;
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); ctx.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
  ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); ctx.lineTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2);
  ctx.closePath(); ctx.fill();
}

function hashCode(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

// pose in metres relative to the ground point under the hip
export function computePose(phase, o) {
  const k = o.height / 1.75;
  const thigh = 0.45 * k, shin = 0.46 * k, torso = 0.5 * k, upper = 0.29 * k, fore = 0.27 * k;
  const sprint = clamp(o.intensity - 1, 0, 0.45);
  const amp = (0.4 + sprint * 0.55) * o.gait * (o.walk ? 0.45 : 1);
  const legs = [phase, phase + Math.PI].map((p) => {
    const a1 = amp * Math.sin(p) + 0.06;
    const swing = Math.max(0, Math.cos(p + 0.9));
    const flex = (o.walk ? 0.2 : 0.25) + (o.walk ? 0.5 : 1.2 + sprint * 0.9) * swing * swing;
    const a2 = a1 - flex;
    const kx = Math.sin(a1) * thigh, ky = -Math.cos(a1) * thigh;
    const ax = kx + Math.sin(a2) * shin, ay = ky - Math.cos(a2) * shin;
    const fa = a2 + Math.PI / 2 - 0.15 - 0.6 * swing;
    return { kx, ky, ax, ay, fx: ax + Math.sin(fa) * 0.24 * k, fy: ay - Math.cos(fa) * 0.24 * k, drop: -ay };
  });
  const hipY = Math.max(legs[0].drop, legs[1].drop) + 0.07 + (o.walk ? 0 : 0.03 * Math.max(0, Math.sin(2 * phase)));
  // feet never go through the ground: a foot that would is laid along it, toe down
  const fl = 0.24 * k, floor = -hipY + 0.02;
  for (const L of legs) {
    if (L.fy >= floor) continue;
    const dy = clamp(floor - L.ay, -fl, fl), dir = Math.sign(L.fx - L.ax) || 1;
    L.fx = L.ax + dir * Math.sqrt(Math.max(0, fl * fl - dy * dy)); L.fy = L.ay + dy;
  }
  const lean = o.lean;
  const sx = Math.sin(lean) * torso, sy = Math.cos(lean) * torso;
  // arms (from the shoulder, shoulderOf): sa the upper arm from straight down (+ forward), ef
  // the forearm's bend past it (the elbow's inside angle is pi - ef). The swing sits behind the
  // body: about 39 degrees back and 24 forward, the hand going back past the hip and forward to
  // the chest. The arm lags the leg by 1/16 stride, and the elbow opens at the back (near 108
  // degrees) and closes in front (65 to 70), more on the way forward than on the way back, so
  // the hand traces a loop and no two frames of the 8 repeat.
  const armAmp = 0.48 * (o.arm || 1) * (1 + sprint * 0.9) * (o.bonk ? 1.3 : 1) * (o.walk ? 0.4 : 1);
  const arms = [phase + Math.PI, phase].map((p) => {
    const a = p - Math.PI / 8, s = Math.sin(a), c = Math.cos(a);
    const sa = -0.26 - armAmp * s + lean * 0.5;
    const ef = 1.62 - 0.32 * s - 0.22 * c + (o.bonk ? 0.25 : 0);
    const ex = Math.sin(sa) * upper, ey = -Math.cos(sa) * upper, fa = sa + ef;
    return { ex, ey, hx: ex + Math.sin(fa) * fore, hy: ey - Math.cos(fa) * fore, sa, ef };
  });
  const headTilt = o.bonk ? -0.25 : 0.05;
  return { k, hipY, legs, arms, sx, sy, lean, headTilt, torso };
}

// The side view's shoulder joint, where the arms hang from: down the torso from its top (the
// base of the neck) and a little behind its middle line. k: the figure's drawing scale.
export function shoulderOf(pose, k) {
  const d = 0.065 * k, b = 0.012 * k, L = pose.lean;
  return { x: pose.sx - Math.sin(L) * d - Math.cos(L) * b, y: pose.hipY + pose.sy - Math.cos(L) * d + Math.sin(L) * b };
}

// ctx is pre-transformed so that 1 unit = 1 metre, origin at ground below hip, y up.
export function drawRunnerFigure(ctx, pose, look, kit, opts = {}) {
  const { legs, arms, hipY, sx, sy, k: k0 } = pose;
  const skin = look.skin, skinFar = shade(skin, -0.28);
  // opts.px (the pixel style): metres per pixel; small figures get thicker limbs so a limb is
  // never a hairline, and features are kept at least a pixel
  const u = opts.px || 0, T = u ? clamp(1.5 - 0.01 / u, 1, 1.3) : 1, k = k0 * T;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const shoulder = shoulderOf(pose, k);
  const seg = (x0, y0, x1, y1, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  const leg = (L, far) => {
    const sk = far ? skinFar : skin;
    const shortsC = far ? shade(kit.shorts, -0.2) : kit.shorts;
    const Kx = L.kx, Ky = hipY + L.ky, Ax = L.ax, Ay = hipY + L.ay;
    // thigh, from inside the shorts to the knee: thick at the top, a little swell
    limb(ctx, L.kx * 0.15, hipY + L.ky * 0.15, Kx, Ky, 0.15 * k, 0.095 * k, sk, 0.006 * k);
    // shin: the calf swells behind the upper third, the ankle is slim
    const cx = Kx + (Ax - Kx) * 0.35, cy = Ky + (Ay - Ky) * 0.35;
    limb(ctx, Kx, Ky, cx, cy, 0.095 * k, 0.1 * k, sk, 0.006 * k);
    limb(ctx, cx, cy, Ax, Ay, 0.1 * k, 0.058 * k, sk);
    // sock
    const sx0 = Kx + (Ax - Kx) * 0.84, sy0 = Ky + (Ay - Ky) * 0.84;
    limb(ctx, sx0, sy0, Ax, Ay, 0.066 * k, 0.062 * k, far ? shade(look.sock, -0.2) : look.sock);
    shoe(ctx, Ax, Ay, L.fx, hipY + L.fy, k, far ? shade(look.shoe, -0.25) : look.shoe, far ? '#c9c6bd' : '#f4f2ea');
    // shorts leg: wide at the seat, a square hem across the thigh
    const hx = L.kx * 0.4, hy = hipY + L.ky * 0.4;
    quad(ctx, -L.kx * 0.05, hipY + 0.02 - L.ky * 0.05, hx, hy, 0.215 * k, 0.165 * k, shortsC);
    if (u && !far) {
      // the pixel style: a trim in the second kit colour round the hem
      const dx = hx + L.kx * 0.05, dy = hy - hipY - 0.02 + L.ky * 0.05, dl = Math.hypot(dx, dy) || 1, t = Math.max(0.022, u * 0.9);
      quad(ctx, hx - (dx / dl) * t, hy - (dy / dl) * t, hx, hy, 0.17 * k, 0.17 * k, kit.secondary);
    }
  };
  // the far arm is darker and plain (it is behind the body); the near arm has an edge so it
  // reads over the singlet, a rounded shoulder under the singlet's strap and a compact fist
  const arm = (A, far) => {
    const S = shoulder, sk = far ? shade(skin, -0.4) : skin;
    const Ex = S.x + A.ex, Ey = S.y + A.ey, Hx = S.x + A.hx, Hy = S.y + A.hy;
    const L = Math.hypot(Hx - Ex, Hy - Ey) || 1, ux = (Hx - Ex) / L, uy = (Hy - Ey) / L;
    const Fx = Hx + ux * 0.02 * k, Fy = Hy + uy * 0.02 * k; // the fist's middle
    const wU = 0.092 * k, wE = 0.066 * k, wH = 0.052 * k, fr = 0.036 * k;
    const glove = opts.gloves ? (far ? '#262626' : '#3b3b3b') : null;
    if (!far) {
      // the edge round the forearm, fist and lower upper arm: a step darker than the skin, or
      // lighter where both the skin and the singlet are dark (a dark edge would vanish there)
      const ed = luminance(kit.primary) < 0.3 && luminance(skin) < 0.45 ? shade(skin, 0.32) : shade(skin, -0.42), e = Math.max(u * 0.9, 0.007 * k);
      const mx = S.x + A.ex * 0.45, my = S.y + A.ey * 0.45;
      limb(ctx, mx, my, Ex, Ey, wU * 0.9 + 2 * e, wE + 2 * e, ed);
      limb(ctx, Ex, Ey, Hx, Hy, wE + 2 * e, wH + 2 * e, ed);
      ctx.fillStyle = ed; ctx.beginPath(); ctx.arc(Fx, Fy, fr + e, 0, TAU); ctx.fill();
    }
    limb(ctx, S.x, S.y, Ex, Ey, wU, wE, sk, 0.006 * k);
    limb(ctx, Ex, Ey, Hx, Hy, wE, wH, sk);
    ctx.fillStyle = glove || sk; ctx.beginPath(); ctx.arc(Fx, Fy, fr, 0, TAU); ctx.fill();
    if (!far) {
      // the deltoid: a round shoulder under the singlet strap
      ctx.fillStyle = sk; ctx.beginPath(); ctx.ellipse(S.x + A.ex * 0.12, S.y + A.ey * 0.12, 0.062 * k, 0.07 * k, Math.atan2(A.ey, A.ex), 0, TAU); ctx.fill();
      // the strap: the singlet over the top of the shoulder
      const L2 = pose.lean, tx = Math.sin(L2), ty = Math.cos(L2);
      seg(S.x - Math.cos(L2) * 0.035 * k + tx * 0.05 * k, S.y + Math.sin(L2) * 0.035 * k + ty * 0.05 * k, S.x + Math.cos(L2) * 0.03 * k + tx * 0.04 * k, S.y - Math.sin(L2) * 0.03 * k + ty * 0.04 * k, 0.05 * k, kit.primary);
    }
  };
  // far side
  arm(arms[0], true);
  leg(legs[1], true);
  // torso
  const nx = Math.cos(pose.lean), ny = -Math.sin(pose.lean); // perpendicular (front)
  const wHip = 0.115 * k, wChest = 0.14 * k;
  ctx.beginPath();
  ctx.moveTo(-nx * wHip, hipY - ny * wHip + 0.02);
  ctx.lineTo(nx * wHip, hipY + ny * wHip + 0.02);
  ctx.lineTo(sx + nx * wChest, hipY + sy + ny * wChest - 0.03);
  ctx.quadraticCurveTo(sx, hipY + sy + 0.04, sx - nx * wChest * 0.9, hipY + sy - ny * wChest * 0.9 - 0.03);
  ctx.closePath();
  ctx.fillStyle = kit.primary; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = kit.secondary;
  ctx.strokeStyle = kit.secondary;
  if (kit.style === 'sash') { ctx.lineWidth = 0.07 * k; ctx.beginPath(); ctx.moveTo(-nx * 0.2, hipY + 0.05); ctx.lineTo(sx + nx * 0.2, hipY + sy - 0.02); ctx.stroke(); }
  else if (kit.style === 'stripe') { ctx.lineWidth = 0.05 * k; ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(sx, hipY + sy); ctx.stroke(); }
  else if (kit.style === 'band') { ctx.lineWidth = 0.08 * k; ctx.beginPath(); ctx.moveTo(-0.3, hipY + sy * 0.55 - 0.02); ctx.lineTo(0.4, hipY + sy * 0.55 + 0.02); ctx.stroke(); }
  else if (kit.style === 'yoke') { ctx.fillRect(-0.4, hipY + sy * 0.72, 0.9, 0.4); }
  // shading on the back half
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.moveTo(-0.4, hipY - 0.1); ctx.lineTo(-nx * 0.02, hipY - 0.1); ctx.lineTo(sx - nx * 0.03, hipY + sy + 0.2); ctx.lineTo(-0.4, hipY + sy + 0.2); ctx.fill();
  // bib
  if (!opts.noBib) {
    ctx.fillStyle = '#f7f7f4';
    const bx = sx * 0.5 + nx * (wHip + wChest) * 0.42, by = hipY + sy * 0.5;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(-pose.lean); ctx.fillRect(-0.025, -0.08, 0.05, 0.16); ctx.restore();
  }
  ctx.restore();
  // shorts seat: a rounded block, not an egg
  ctx.fillStyle = kit.shorts;
  ctx.save(); ctx.translate(0, hipY - 0.01); ctx.rotate(-pose.lean);
  roundRect(ctx, -0.115 * k, -0.07 * k, 0.23 * k, 0.12 * k, 0.04 * k); ctx.fill();
  ctx.restore();
  // near leg
  leg(legs[0], false);
  // neck + head
  const hx = sx + Math.sin(pose.lean + pose.headTilt) * 0.17 * k, hy = hipY + sy + Math.cos(pose.lean) * 0.15 * k;
  seg(sx, hipY + sy, hx * 0.5 + sx * 0.5, (hy + hipY + sy) / 2, 0.075 * k, skin);
  drawHead(ctx, hx, hy, 0.105 * k * (opts.head || 1), look, kit, opts);
  // near arm
  arm(arms[1], false);
  // a relay baton in the near hand (opts.baton is its colour)
  if (opts.baton) {
    const A = arms[1], Ex = shoulder.x + A.ex, Ey = shoulder.y + A.ey, Hx = shoulder.x + A.hx, Hy = shoulder.y + A.hy;
    const L = Math.hypot(Hx - Ex, Hy - Ey) || 1, ux = (Hx - Ex) / L, uy = (Hy - Ey) / L, px = -uy, py = ux;
    const cx = Hx + ux * 0.03 * k, cy = Hy + uy * 0.03 * k;
    ctx.lineCap = 'butt';
    seg(cx - px * 0.1 * k, cy - py * 0.1 * k, cx + px * 0.19 * k, cy + py * 0.19 * k, 0.042 * k, opts.baton);
    ctx.lineCap = 'round';
  }
}

function drawHead(ctx, x, y, r, look, kit, opts) {
  const ph = opts.phase || 0;
  // ponytail behind the head
  if (look.hairStyle === 'pony' || look.hairStyle === 'braid') {
    const sw = Math.sin(ph * 2) * 0.05;
    ctx.strokeStyle = look.hair; ctx.lineWidth = look.hairStyle === 'braid' ? r * 0.55 : r * 0.75; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - r * 0.7, y + r * 0.3);
    ctx.quadraticCurveTo(x - r * 1.6, y + r * 0.2 + sw, x - r * 2.0, y - r * (look.hairStyle === 'braid' ? 1.3 : 0.7) + sw * 2);
    ctx.stroke();
  }
  if (look.hairStyle === 'long') { ctx.fillStyle = look.hair; ctx.beginPath(); ctx.ellipse(x - r * 0.55, y - r * 0.4, r * 0.7, r * 1.0, 0.3, 0, TAU); ctx.fill(); }
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  // nose + ear
  ctx.beginPath(); ctx.moveTo(x + r * 0.9, y + r * 0.1); ctx.lineTo(x + r * 1.18, y - r * 0.15); ctx.lineTo(x + r * 0.9, y - r * 0.25); ctx.fill();
  ctx.fillStyle = shade(look.skin, -0.18); ctx.beginPath(); ctx.arc(x - r * 0.1, y - r * 0.05, r * 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = look.hair;
  const hl = opts.px ? 0.13 * Math.PI : 0; // the pixel style: the hairline a little higher, clear of the eye
  switch (look.hairStyle) {
    case 'buzz': ctx.beginPath(); ctx.arc(x - r * 0.05, y + r * 0.05, r * 1.02, Math.PI * 0.12 + hl, Math.PI * 1.02); ctx.fill(); break;
    case 'curly':
      for (let i = 0; i < 6; i++) { const a = Math.PI * (0.1 + i * 0.18); ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, r * 0.42, 0, TAU); ctx.fill(); }
      break;
    case 'cap':
      ctx.fillStyle = kit.secondary;
      ctx.beginPath(); ctx.arc(x, y + r * 0.1, r * 1.05, Math.PI * 0.05, Math.PI * 0.98); ctx.fill();
      ctx.fillRect(x + r * 0.4, y + r * 0.08, r * 1.1, r * 0.28);
      break;
    case 'bun':
      ctx.beginPath(); ctx.arc(x - r * 0.05, y + r * 0.1, r * 1.04, Math.PI * 0.08 + hl, Math.PI * 1.05); ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.75, y + r * 0.85, r * 0.45, 0, TAU); ctx.fill();
      break;
    default:
      ctx.beginPath(); ctx.arc(x - r * 0.08, y + r * 0.12, r * 1.04, Math.PI * 0.05 + hl, Math.PI * 1.08); ctx.fill();
  }
  if (opts.headband) { ctx.strokeStyle = kit.secondary; ctx.lineWidth = r * 0.3; ctx.beginPath(); ctx.arc(x, y, r * 0.98, Math.PI * 0.2, Math.PI * 0.9); ctx.stroke(); }
  if (opts.px) {
    // the pixel style: an eye, at least a pixel, and the brow above it
    const e = Math.max(r * 0.13, opts.px * 0.55);
    ctx.fillStyle = shade(look.skin, -0.7); ctx.fillRect(x + r * 0.52 - e, y + r * 0.02 - e, e * 2, e * 2);
  }
}

export function drawSpectator(ctx, x, y, s, sp, t) {
  // simple standing fan, x,y = feet; s = px per metre
  const h = sp.h * s;
  const body = sp.coat;
  const cheer = sp.cheer > 0.5 ? Math.max(0, Math.sin(t * 6 + sp.seed)) : 0;
  ctx.lineCap = 'round';
  ctx.strokeStyle = sp.pants; ctx.lineWidth = 0.14 * s;
  ctx.beginPath(); ctx.moveTo(x - 0.07 * s, y); ctx.lineTo(x - 0.05 * s, y - h * 0.47); ctx.moveTo(x + 0.07 * s, y); ctx.lineTo(x + 0.05 * s, y - h * 0.47); ctx.stroke();
  ctx.fillStyle = body;
  roundRect(ctx, x - 0.2 * s, y - h * 0.82, 0.4 * s, h * 0.4, 0.1 * s); ctx.fill();
  ctx.strokeStyle = body; ctx.lineWidth = 0.11 * s;
  ctx.beginPath();
  if (cheer > 0.2) { ctx.moveTo(x - 0.17 * s, y - h * 0.78); ctx.lineTo(x - 0.3 * s, y - h * (0.95 + cheer * 0.15)); ctx.moveTo(x + 0.17 * s, y - h * 0.78); ctx.lineTo(x + 0.32 * s, y - h * (0.95 + cheer * 0.12)); }
  else { ctx.moveTo(x - 0.18 * s, y - h * 0.78); ctx.lineTo(x - 0.22 * s, y - h * 0.55); ctx.moveTo(x + 0.18 * s, y - h * 0.78); ctx.lineTo(x + 0.22 * s, y - h * 0.55); }
  ctx.stroke();
  ctx.fillStyle = sp.skin;
  ctx.beginPath(); ctx.arc(x, y - h * 0.9, 0.11 * s, 0, TAU); ctx.fill();
  if (sp.hat) { ctx.fillStyle = sp.hat; ctx.beginPath(); ctx.arc(x, y - h * 0.91, 0.115 * s, Math.PI, TAU); ctx.fill(); }
  if (sp.umbrella) {
    ctx.strokeStyle = '#333'; ctx.lineWidth = 0.03 * s; ctx.beginPath(); ctx.moveTo(x + 0.15 * s, y - h * 0.65); ctx.lineTo(x + 0.15 * s, y - h * 1.18); ctx.stroke();
    ctx.fillStyle = sp.umbrella; ctx.beginPath(); ctx.ellipse(x + 0.15 * s, y - h * 1.18, 0.55 * s, 0.3 * s, 0, Math.PI, TAU); ctx.fill();
  }
}

// A spectator facing the camera, for the chase view. x, y = feet, s = px per metre,
// sp = the fan from Scene.fan(). Hair or a hat, a hint of a face, arms that clap, cheer
// or hold an umbrella, and now and then a scarf in club colours.
const FAN_HAIR = ['#2b1d14', '#3b2a1e', '#5a3b22', '#8a5a2b', '#c9a15a', '#161616', '#9a9a96', '#6b4a33', '#a8552c', '#d9c08a'];
const FAN_SCARF = [['#c8102e', '#ffffff'], ['#13294b', '#f2a900'], ['#1d6b3c', '#ffffff'], ['#161616', '#f2c230'], ['#7a1f2b', '#e7c8a0'], ['#2f5c9e', '#e8e4da'], ['#e35d1a', '#1d1d1b']];
const fh = (n, salt) => {
  let x = (Math.imul(Math.round(n * 97) | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
export function drawSpectatorFront(ctx, x, y, s, sp, t, o = {}) {
  const h = sp.h, seed = sp.seed || 0, R = (k) => fh(seed, k);
  const cold = !!o.cold || !!sp.hat;
  const hair = FAN_HAIR[Math.floor(R(1) * FAN_HAIR.length)];
  const hc = -h * 0.925, rx = 0.092, ry = 0.112; // head centre and size, metres
  if (h * s < 18) {
    // far away: a few blocks
    ctx.fillStyle = sp.pants; ctx.fillRect(x - 0.14 * s, y - h * 0.5 * s, 0.28 * s, h * 0.5 * s);
    ctx.fillStyle = sp.coat; ctx.fillRect(x - 0.2 * s, y - h * 0.82 * s, 0.4 * s, h * 0.38 * s);
    if (sp.cheer > 0.62) { ctx.fillRect(x - 0.3 * s, y - h * 1.08 * s, 0.09 * s, h * 0.3 * s); ctx.fillRect(x + 0.21 * s, y - h * 1.08 * s, 0.09 * s, h * 0.3 * s); }
    ctx.fillStyle = sp.skin; ctx.fillRect(x - rx * s, y + (hc - ry) * s, rx * 2 * s, ry * 2 * s);
    ctx.fillStyle = sp.hat || hair; ctx.fillRect(x - rx * s, y + (hc - ry) * s, rx * 2 * s, ry * 0.8 * s);
    if (sp.umbrella) { ctx.fillStyle = sp.umbrella; ctx.fillRect(x - 0.45 * s, y - h * 1.24 * s, 0.9 * s, 0.22 * s); }
    return;
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const coat = sp.coat, coatD = shade(coat, -0.22), coatL = shade(coat, 0.12);
  // body type: the body is drawn wider or narrower, the head as it is
  const build = sp.build || 1;
  ctx.save(); ctx.scale(build, 1);
  const sh = -h * 0.8, hip = -h * 0.47;
  const mode = sp.umbrella ? 'brolly' : sp.cheer > 0.62 ? 'cheer' : sp.cheer > 0.4 ? 'clap' : 'idle';
  const style = sp.hat ? 'beanie' : (() => { const v = R(2); return v < 0.36 ? 'short' : v < 0.56 ? 'long' : v < 0.64 ? 'bald' : v < 0.8 ? 'cap' : v < 0.9 && cold ? 'beanie' : 'short'; })();
  // long hair falls behind the shoulders
  if (style === 'long') { ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(-rx * 1.15, hc - ry * 0.2); ctx.lineTo(rx * 1.15, hc - ry * 0.2); ctx.lineTo(rx * 1.35, sh + 0.12); ctx.lineTo(-rx * 1.35, sh + 0.12); ctx.closePath(); ctx.fill(); }
  // legs and shoes
  ctx.fillStyle = sp.pants;
  ctx.beginPath(); ctx.moveTo(-0.15, hip); ctx.lineTo(0.15, hip); ctx.lineTo(0.14, -0.06); ctx.lineTo(0.025, -0.06); ctx.lineTo(0, hip + 0.12); ctx.lineTo(-0.025, -0.06); ctx.lineTo(-0.14, -0.06); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(0.05, hip, 0.09, -hip - 0.06);
  ctx.fillStyle = '#1e1e20'; ctx.beginPath(); ctx.ellipse(-0.085, -0.03, 0.075, 0.04, 0, 0, Math.PI * 2); ctx.ellipse(0.085, -0.03, 0.075, 0.04, 0, 0, Math.PI * 2); ctx.fill();
  // coat: rounded shoulders, light from the left, a zip and pockets
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.moveTo(-0.19, hip + 0.06); ctx.lineTo(-0.205, sh + 0.06); ctx.quadraticCurveTo(-0.2, sh - 0.02, -0.12, sh - 0.03); ctx.lineTo(0.12, sh - 0.03); ctx.quadraticCurveTo(0.2, sh - 0.02, 0.205, sh + 0.06); ctx.lineTo(0.19, hip + 0.06); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(-0.2, sh - 0.02, 0.1, hip - sh + 0.08);
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(0.08, sh - 0.02, 0.13, hip - sh + 0.08);
  ctx.strokeStyle = coatD; ctx.lineWidth = 0.014;
  ctx.beginPath(); ctx.moveTo(0, sh - 0.02); ctx.lineTo(0, hip + 0.05); ctx.moveTo(-0.15, hip - 0.04); ctx.lineTo(-0.07, hip - 0.02); ctx.moveTo(0.15, hip - 0.04); ctx.lineTo(0.07, hip - 0.02); ctx.stroke();
  // neck, collar, and sometimes a scarf
  ctx.fillStyle = shade(sp.skin, -0.12); ctx.fillRect(-0.045, hc + ry * 0.6, 0.09, sh - hc - ry * 0.4);
  if (R(3) < (cold ? 0.5 : 0.16)) {
    const [c1, c2] = FAN_SCARF[Math.floor(R(4) * FAN_SCARF.length)];
    ctx.fillStyle = c1; roundRect(ctx, -0.11, sh - 0.065, 0.22, 0.08, 0.035); ctx.fill();
    const tx = R(5) < 0.5 ? -0.07 : 0.05;
    ctx.fillRect(tx, sh - 0.02, 0.065, 0.3);
    ctx.fillStyle = c2; for (let i = 0; i < 3; i++) ctx.fillRect(tx, sh + 0.04 + i * 0.08, 0.065, 0.03);
    ctx.fillRect(-0.06, sh - 0.065, 0.03, 0.08); ctx.fillRect(0.03, sh - 0.065, 0.03, 0.08);
  } else {
    ctx.fillStyle = coatD; ctx.beginPath(); ctx.moveTo(-0.08, sh - 0.035); ctx.lineTo(0, sh + 0.04); ctx.lineTo(0.08, sh - 0.035); ctx.lineTo(0.06, sh - 0.06); ctx.lineTo(-0.06, sh - 0.06); ctx.closePath(); ctx.fill();
  }
  // arms, in the darker shade of the coat with an edge so they read against it
  const hand = cold ? '#2b2b2e' : sp.skin, edge = shade(coat, -0.4);
  const arm = (side, ex, ey, hx, hy) => {
    const x0 = side * 0.19, y0 = sh + 0.05;
    if (s > 30) { limb(ctx, x0, y0, ex, ey, 0.12, 0.1, edge); limb(ctx, ex, ey, hx, hy, 0.1, 0.085, edge); }
    limb(ctx, x0, y0, ex, ey, 0.1, 0.082, side < 0 ? coatL : coatD); limb(ctx, ex, ey, hx, hy, 0.082, 0.07, side < 0 ? coatL : coatD);
    ctx.fillStyle = hand; ctx.beginPath(); ctx.arc(hx, hy, 0.047, 0, Math.PI * 2); ctx.fill();
  };
  const ph = t * 7 + seed;
  if (mode === 'cheer') {
    const one = R(6) < 0.35, w = Math.sin(ph) * 0.06, lift = Math.max(0, Math.sin(ph * 0.5)) * 0.05;
    arm(1, 0.3, sh - 0.16, 0.3 + w, sh - 0.4 - lift);
    if (one) arm(-1, -0.24, hip + 0.16, -0.2, hip + 0.02);
    else arm(-1, -0.3, sh - 0.16, -0.3 - w, sh - 0.4 - lift);
  } else if (mode === 'clap') {
    const open = Math.abs(Math.sin(ph * 1.3)) * 0.07;
    arm(-1, -0.25, sh + 0.24, -0.025 - open, sh + 0.13); arm(1, 0.25, sh + 0.24, 0.025 + open, sh + 0.13);
  } else if (mode === 'brolly') {
    arm(-1, -0.25, sh + 0.26, -0.21, hip + 0.03);
    arm(1, 0.26, sh + 0.22, 0.12, sh + 0.06);
  } else {
    const pockets = R(7) < 0.5;
    arm(-1, -0.245, sh + 0.26, pockets ? -0.17 : -0.22, pockets ? hip + 0.02 : hip - 0.02);
    arm(1, 0.245, sh + 0.26, pockets ? 0.17 : 0.22, pockets ? hip + 0.02 : hip - 0.02);
  }
  ctx.restore();
  // a small flag in club colours, waved in a raised hand
  if (sp.flag && mode === 'cheer') {
    const fx = 0.3 * build + Math.sin(ph) * 0.06, fy = sh - 0.42, c2 = sp.flag[1] || '#ffffff';
    ctx.strokeStyle = '#d8d6d0'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.moveTo(fx, fy + 0.06); ctx.lineTo(fx, fy - 0.5); ctx.stroke();
    const wv = Math.sin(ph * 1.7) * 0.04;
    ctx.fillStyle = sp.flag[0]; ctx.beginPath(); ctx.moveTo(fx, fy - 0.5); ctx.lineTo(fx + 0.42, fy - 0.48 + wv); ctx.lineTo(fx + 0.42, fy - 0.22 + wv); ctx.lineTo(fx, fy - 0.24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(fx, fy - 0.4); ctx.lineTo(fx + 0.42, fy - 0.38 + wv); ctx.lineTo(fx + 0.42, fy - 0.32 + wv); ctx.lineTo(fx, fy - 0.34); ctx.closePath(); ctx.fill();
  }
  // head: ears, face, hair or hat
  const sk = sp.skin;
  ctx.fillStyle = shade(sk, -0.08); ctx.beginPath(); ctx.ellipse(-rx, hc + ry * 0.08, rx * 0.2, ry * 0.26, 0, 0, Math.PI * 2); ctx.ellipse(rx, hc + ry * 0.08, rx * 0.2, ry * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = sk; ctx.beginPath(); ctx.ellipse(0, hc, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.1)'; ctx.beginPath(); ctx.ellipse(rx * 0.55, hc + ry * 0.1, rx * 0.45, ry * 0.85, 0, 0, Math.PI * 2); ctx.fill();
  const facePx = ry * s;
  if (facePx > 3.5) {
    const ink = shade(sk, -0.62);
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.ellipse(-rx * 0.38, hc + ry * 0.02, rx * 0.11, ry * 0.08, 0, 0, Math.PI * 2); ctx.ellipse(rx * 0.38, hc + ry * 0.02, rx * 0.11, ry * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    if (facePx > 7) {
      ctx.strokeStyle = style === 'bald' ? shade(sk, -0.3) : shade(hair, -0.1); ctx.lineWidth = ry * 0.07;
      ctx.beginPath(); ctx.moveTo(-rx * 0.58, hc - ry * 0.2); ctx.lineTo(-rx * 0.2, hc - ry * 0.24); ctx.moveTo(rx * 0.2, hc - ry * 0.24); ctx.lineTo(rx * 0.58, hc - ry * 0.2); ctx.stroke();
      ctx.fillStyle = shade(sk, -0.16); ctx.beginPath(); ctx.moveTo(0, hc + ry * 0.05); ctx.lineTo(rx * 0.16, hc + ry * 0.36); ctx.lineTo(-rx * 0.1, hc + ry * 0.38); ctx.closePath(); ctx.fill();
    }
    if (mode === 'cheer' || (mode === 'clap' && R(8) < 0.5)) { ctx.fillStyle = '#3a1612'; ctx.beginPath(); ctx.ellipse(0, hc + ry * 0.58, rx * 0.26, ry * (0.12 + 0.08 * Math.abs(Math.sin(ph))), 0, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.strokeStyle = ink; ctx.lineWidth = ry * 0.07; ctx.beginPath(); ctx.moveTo(-rx * 0.25, hc + ry * 0.56); ctx.quadraticCurveTo(0, hc + ry * 0.64, rx * 0.25, hc + ry * 0.56); ctx.stroke(); }
  }
  ctx.fillStyle = hair;
  switch (style) {
    case 'short': case 'long':
      ctx.beginPath(); ctx.moveTo(-rx * 1.08, hc + ry * 0.15); ctx.bezierCurveTo(-rx * 1.25, hc - ry * 1.35, rx * 1.25, hc - ry * 1.35, rx * 1.08, hc + ry * 0.15);
      ctx.lineTo(rx * 0.92, hc - ry * 0.2); ctx.quadraticCurveTo(rx * 0.2, hc - ry * (style === 'long' ? 0.42 : 0.55), -rx * 0.5, hc - ry * 0.4); ctx.lineTo(-rx * 0.92, hc - ry * 0.2); ctx.closePath(); ctx.fill();
      if (style === 'long') { ctx.fillRect(-rx * 1.15, hc - ry * 0.3, rx * 0.3, ry * 1.6); ctx.fillRect(rx * 0.85, hc - ry * 0.3, rx * 0.3, ry * 1.6); }
      break;
    case 'bald':
      ctx.fillRect(-rx * 1.02, hc - ry * 0.25, rx * 0.22, ry * 0.5); ctx.fillRect(rx * 0.8, hc - ry * 0.25, rx * 0.22, ry * 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(-rx * 0.3, hc - ry * 0.65, rx * 0.3, ry * 0.15, -0.3, 0, Math.PI * 2); ctx.fill();
      break;
    case 'cap': {
      const cc = FAN_SCARF[Math.floor(R(9) * FAN_SCARF.length)][0];
      ctx.beginPath(); ctx.moveTo(-rx * 1.1, hc - ry * 0.3); ctx.bezierCurveTo(-rx * 1.1, hc - ry * 1.45, rx * 1.1, hc - ry * 1.45, rx * 1.1, hc - ry * 0.3); ctx.closePath(); ctx.fillStyle = cc; ctx.fill();
      ctx.fillStyle = shade(cc, -0.3); ctx.beginPath(); ctx.ellipse(0, hc - ry * 0.3, rx * 1.2, ry * 0.2, 0, 0, Math.PI); ctx.fill();
      break;
    }
    case 'beanie': {
      const bc = sp.hat || FAN_SCARF[Math.floor(R(9) * FAN_SCARF.length)][0];
      ctx.fillStyle = bc; ctx.beginPath(); ctx.moveTo(-rx * 1.1, hc - ry * 0.25); ctx.bezierCurveTo(-rx * 1.15, hc - ry * 1.5, rx * 1.15, hc - ry * 1.5, rx * 1.1, hc - ry * 0.25); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(bc, -0.25); ctx.fillRect(-rx * 1.12, hc - ry * 0.48, rx * 2.24, ry * 0.26);
      ctx.fillStyle = shade(bc, 0.35); ctx.beginPath(); ctx.arc(0, hc - ry * 1.18, rx * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default:
  }
  if (sp.umbrella) {
    const ux = 0.12, top = hc - ry - 0.17;
    ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.moveTo(ux, sh + 0.06); ctx.lineTo(ux, top - 0.02); ctx.stroke();
    ctx.fillStyle = sp.umbrella; ctx.beginPath(); ctx.moveTo(ux - 0.6, top + 0.12);
    ctx.bezierCurveTo(ux - 0.55, top - 0.38, ux + 0.55, top - 0.38, ux + 0.6, top + 0.12);
    for (let i = 5; i >= 0; i--) ctx.quadraticCurveTo(ux - 0.6 + (i + 0.5) * 0.2, top + 0.04, ux - 0.6 + i * 0.2, top + 0.12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.012; ctx.beginPath();
    for (const d of [-0.4, 0, 0.4]) { ctx.moveTo(ux, top - 0.25); ctx.quadraticCurveTo(ux + d * 0.8, top - 0.2, ux + d, top + 0.08); }
    ctx.stroke();
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

// Runner seen from behind, for the chase camera. x, y = point on the ground between
// the feet; s = pixels per metre. Drawn in metres with y pointing down.
export function drawRunnerBack(ctx, x, y, s, phase, look, kit, o = {}) {
  const k = (look.height || 1.75) / 1.75;
  const px = s * k;
  if (px < 9) {
    // far away: a few strokes are enough
    const bob = Math.abs(Math.cos(phase)) * 0.03;
    ctx.fillStyle = kit.shorts; ctx.fillRect(x - 0.14 * px, y - (0.98 + bob) * px, 0.28 * px, 0.2 * px);
    ctx.fillStyle = kit.primary; ctx.fillRect(x - 0.17 * px, y - (1.45 + bob) * px, 0.34 * px, 0.5 * px);
    ctx.fillStyle = look.skin;
    ctx.fillRect(x - 0.12 * px, y - (0.8 + bob) * px, 0.08 * px, (0.8 - Math.max(0, Math.sin(phase)) * 0.35) * px);
    ctx.fillRect(x + 0.04 * px, y - (0.8 + bob) * px, 0.08 * px, (0.8 - Math.max(0, -Math.sin(phase)) * 0.35) * px);
    ctx.fillStyle = look.hair; ctx.fillRect(x - 0.1 * px, y - (1.72 + bob) * px, 0.2 * px, 0.22 * px);
    return;
  }
  ctx.save();
  ctx.translate(x, y); ctx.scale(px, px);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // o.turn (-1 to 1): a three-quarter view, the runner heading off to the right of the
  // camera (positive) or the left. The body narrows, the far arm tucks in behind it, the near
  // flank of the singlet shows and the head shows a cheek on the side they face.
  const tn = o.turn || 0, at = Math.abs(tn), tsd = Math.sign(tn);
  ctx.save(); ctx.scale(1 - 0.14 * at, 1);
  const sn = Math.sin(phase), cs = Math.cos(phase);
  const bob = -Math.abs(cs) * 0.035 + (o.bonk ? 0.02 : 0);
  const sway = sn * 0.022;
  const hipY = -0.9 + bob;
  const lift = (v) => Math.pow(Math.max(0, v), 1.25);
  const sole = shade(kit.shorts === '#ffffff' ? '#dddddd' : '#f1f1ec', 0);
  const line = (x1, y1, x2, y2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  // legs, seen from behind. The stance leg is long and nearly straight. The swing leg's
  // knee drives forward (away from us, so it reads higher) while the heel kicks up
  // behind, towards the camera: the shin points up from the knee and the sole faces us.
  const geo = (side, L) => {
    const hx = side * 0.075 + sway, kneeY = hipY + 0.43 * (1 - 0.32 * L), kx = side * 0.082 + sway * 0.6;
    const fy = kneeY + 0.45 * (1 - 1.5 * L), fx = side * (0.08 - L * 0.025) + sway * 0.3;
    return { hx, kneeY, kx, fx, fy, L, side };
  };
  const thigh = (g) => limb(ctx, g.hx, hipY + 0.06, g.kx, g.kneeY, 0.155, 0.1, look.skin, 0.008);
  const lower = (g) => {
    const { kx, kneeY, fx, fy, L } = g;
    const ay = fy - 0.085 * (1 - L); // ankle: above the shoe when planted, at the heel when kicked up
    const cy = kneeY + (ay - kneeY) * 0.35, cxx = kx + (fx - kx) * 0.35;
    limb(ctx, kx, kneeY, cxx, cy, 0.1, 0.112, look.skin, 0.006); // the calf, from behind
    limb(ctx, cxx, cy, fx, ay, 0.112, 0.062, look.skin);
    if (L < 0.55 && px > 36) {
      // calf definition: a shadow down the inner head of the calf, light on the outer one,
      // and the crease behind the knee
      const ix = -g.side * 0.026, ox = g.side * 0.03;
      limb(ctx, kx + ix * 0.7, kneeY + 0.05, cxx + ix, cy + 0.1, 0.045, 0.02, shade(look.skin, -0.07));
      limb(ctx, kx + ox * 0.7, kneeY + 0.06, cxx + ox, cy + 0.05, 0.03, 0.014, shade(look.skin, 0.05));
      ctx.strokeStyle = shade(look.skin, -0.16); ctx.lineWidth = 0.008;
      ctx.beginPath(); ctx.moveTo(kx - 0.03, kneeY - 0.005); ctx.quadraticCurveTo(kx, kneeY + 0.012, kx + 0.03, kneeY - 0.005); ctx.stroke();
    }
    const dx = fx - kx, dy = ay - kneeY, dl = Math.hypot(dx, dy) || 1;
    const sk = 0.045; // sock: a short band at the ankle, along the shin
    limb(ctx, fx - (dx / dl) * sk, ay - (dy / dl) * sk, fx, ay, 0.07, 0.068, look.sock || '#ffffff');
    if (L < 0.35) {
      // heel counter of a planted (or just-lifting) shoe
      ctx.fillStyle = look.shoe || '#ff5a36';
      ctx.beginPath(); ctx.ellipse(fx, fy - 0.025, 0.062, 0.046, 0, 0, Math.PI * 2); ctx.fill();
      if (L > 0.12) { ctx.fillStyle = sole; ctx.beginPath(); ctx.ellipse(fx, fy - 0.01, 0.052, 0.018, 0, 0, Math.PI * 2); ctx.fill(); }
    } else {
      // sole towards the camera: heel at the ankle, toes hanging below it
      const h = 0.11 + (L - 0.35) * 0.14, y0 = ay - 0.01;
      const solePath = (s) => {
        ctx.beginPath();
        ctx.moveTo(fx, y0 - 0.008 * s);
        ctx.bezierCurveTo(fx + 0.05 * s, y0, fx + 0.036 * s, y0 + h * 0.45, fx + 0.06 * s, y0 + h * 0.8);
        ctx.bezierCurveTo(fx + 0.07 * s, y0 + h * 1.08, fx - 0.07 * s, y0 + h * 1.08, fx - 0.056 * s, y0 + h * 0.8);
        ctx.bezierCurveTo(fx - 0.034 * s, y0 + h * 0.45, fx - 0.05 * s, y0, fx, y0 - 0.008 * s);
      };
      solePath(1.12); ctx.fillStyle = sole; ctx.fill(); // the midsole edge
      solePath(0.92); ctx.fillStyle = shade(look.shoe || '#ff5a36', -0.35); ctx.fill(); // outsole rubber
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; // tread
      for (let i = 0; i < 4; i++) ctx.fillRect(fx - 0.03, y0 + h * (0.5 + i * 0.12), 0.06, 0.008);
    }
  };
  const gL = geo(-1, lift(sn)), gR = geo(1, lift(-sn));
  if (o.hurdle) {
    // over a steeplechase barrier: the lead leg reaches away from us, the trail leg's knee
    // comes round and out to the side with the foot tucked up behind it
    const b = o.hurdle;
    Object.assign(gL, geo(-1, gL.L + (0.85 - gL.L) * b));
    gR.kx += 0.22 * b; gR.kneeY -= 0.26 * b; gR.fx += 0.3 * b; gR.fy = gR.fy + (gR.kneeY + 0.06 - gR.fy) * b; gR.L = Math.max(gR.L, 0.4 * b);
  }
  const up = gL.L > gR.L ? gL : gR, down = up === gL ? gR : gL;
  thigh(down); lower(down); thigh(up);
  if (up.L < 0.3) lower(up);
  // arms: elbows swing back and up, close in to the body, opposite to the legs
  const sh = -1.39 + bob;
  const X = (v) => v + sway;
  const skinD = shade(look.skin, -0.1);
  const arm = (side, back) => {
    const tuck = side === tsd ? 1 - 0.4 * at : 1 + 0.06 * at; // the far arm tucks in behind the body
    const ex = side * (0.222 + back * 0.025) * tuck + sway, ey = sh + 0.3 - back * 0.11;
    const hx = side * (0.135 - back * 0.025) * tuck + sway, hy = ey + 0.135 - back * 0.06;
    limb(ctx, side * 0.185 + sway, sh + 0.07, ex, ey, 0.1, 0.07, look.skin, 0.006);
    limb(ctx, ex, ey, hx, hy, 0.07, 0.054, skinD);
    ctx.fillStyle = o.gloves ? '#222' : skinD; ctx.beginPath(); ctx.arc(hx, hy, 0.043, 0, Math.PI * 2); ctx.fill();
  };
  arm(-1, Math.max(0, -sn)); arm(1, Math.max(0, sn));
  // shorts, with a waistband, the seam between the legs and a little shading
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.moveTo(X(-0.16), hipY - 0.05); ctx.lineTo(X(0.16), hipY - 0.05);
  ctx.lineTo(X(0.17), hipY + 0.17); ctx.lineTo(X(0.015), hipY + 0.15); ctx.lineTo(X(-0.015), hipY + 0.15); ctx.lineTo(X(-0.17), hipY + 0.17);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(X(-0.16), hipY - 0.05, 0.32, 0.028);
  ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(X(-0.006), hipY + 0.0, 0.012, 0.15);
  ctx.fillStyle = 'rgba(0,0,0,0.09)'; ctx.fillRect(X(0.07), hipY - 0.02, 0.1, 0.18);
  ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(X(-0.15), hipY - 0.02, 0.06, 0.16);
  if (up.L >= 0.3) lower(up); // the kicked-up heel is nearer the camera than the shorts
  // neck: short and solid, in the shadow of the head
  const hx = sway * 0.6 - tn * 0.012, hy = sh - 0.195, rx = 0.1 * (o.head || 1), ry = 0.117 * (o.head || 1);
  limb(ctx, hx, sh + 0.02, hx, hy + 0.06, 0.122, 0.108, shade(look.skin, -0.1));
  // shoulders and upper back: skin, under the singlet's straps
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.moveTo(X(-0.06), sh - 0.045);
  ctx.quadraticCurveTo(X(-0.17), sh - 0.035, X(-0.207), sh + 0.04);
  ctx.quadraticCurveTo(X(-0.228), sh + 0.12, X(-0.19), sh + 0.21);
  ctx.lineTo(X(0.19), sh + 0.21);
  ctx.quadraticCurveTo(X(0.228), sh + 0.12, X(0.207), sh + 0.04);
  ctx.quadraticCurveTo(X(0.17), sh - 0.035, X(0.06), sh - 0.045);
  ctx.closePath(); ctx.fill();
  // the deltoids catch the light
  ctx.fillStyle = shade(look.skin, 0.08);
  ctx.beginPath(); ctx.ellipse(X(-0.19), sh + 0.05, 0.022, 0.04, 0.3, 0, Math.PI * 2); ctx.ellipse(X(0.19), sh + 0.05, 0.022, 0.04, -0.3, 0, Math.PI * 2); ctx.fill();
  // singlet (the back of it): straps over the shoulders, a scooped back and armholes
  const torso = new Path2D();
  torso.moveTo(X(-0.14), sh - 0.012);
  torso.lineTo(X(-0.075), sh - 0.038);
  torso.quadraticCurveTo(X(0), sh + 0.035, X(0.075), sh - 0.038);
  torso.lineTo(X(0.14), sh - 0.012);
  torso.quadraticCurveTo(X(0.132), sh + 0.13, X(0.188), sh + 0.2);
  torso.lineTo(X(0.165), hipY - 0.02);
  torso.lineTo(X(-0.165), hipY - 0.02);
  torso.lineTo(X(-0.188), sh + 0.2);
  torso.quadraticCurveTo(X(-0.132), sh + 0.13, X(-0.14), sh - 0.012);
  torso.closePath();
  ctx.fillStyle = kit.primary; ctx.fill(torso);
  ctx.save(); ctx.clip(torso); ctx.fillStyle = kit.secondary;
  const top = sh - 0.04, h = hipY - top;
  switch (kit.style) {
    case 'sash': ctx.beginPath(); ctx.moveTo(X(-0.22), top); ctx.lineTo(X(-0.1), top); ctx.lineTo(X(0.24), top + h * 0.85); ctx.lineTo(X(0.24), top + h); ctx.lineTo(X(0.12), top + h); ctx.closePath(); ctx.fill(); break;
    case 'stripe': ctx.fillRect(X(-0.045), top, 0.09, h); break;
    case 'band': ctx.fillRect(X(-0.3), top + h * 0.3, 0.6, h * 0.18); break;
    case 'yoke': ctx.fillRect(X(-0.3), top, 0.6, h * 0.26); break;
    default: ctx.fillRect(X(-0.3), hipY - 0.07, 0.6, 0.04);
  }
  // shading: light from one side, the hollow of the spine, the lower back in shadow
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(X(-0.3), top, 0.2, h);
  ctx.fillStyle = 'rgba(0,0,0,0.1)'; ctx.fillRect(X(0.06), top, 0.24, h); ctx.fillRect(X(0.12), top, 0.18, h);
  ctx.fillRect(X(-0.3), top + h * 0.62, 0.6, h * 0.38);
  if (px > 30) {
    ctx.strokeStyle = 'rgba(0,0,0,0.09)'; ctx.lineWidth = 0.014;
    ctx.beginPath(); ctx.moveTo(X(0), sh + 0.06); ctx.lineTo(X(0.004), sh + 0.3);
    ctx.moveTo(X(-0.13), sh + 0.21); ctx.quadraticCurveTo(X(-0.07), sh + 0.25, X(-0.035), sh + 0.17);
    ctx.moveTo(X(0.13), sh + 0.21); ctx.quadraticCurveTo(X(0.07), sh + 0.25, X(0.035), sh + 0.17); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(X(-0.3), hipY - 0.04, 0.6, 0.02);
  if (at) { ctx.fillStyle = shade(kit.primary, -0.3); ctx.fillRect(X(-tsd * 0.2) - (tsd > 0 ? 0 : 0.07 * at), top, 0.07 * at, h); } // the near flank
  ctx.restore();
  if (o.bib) { ctx.fillStyle = '#f7f7f4'; ctx.fillRect(X(-0.09), sh + 0.13, 0.18, 0.12); ctx.fillStyle = '#222'; ctx.fillRect(X(-0.06), sh + 0.165, 0.12, 0.05); }
  ctx.restore(); // the head is not squeezed, but turns
  // head from behind: an egg, mostly hair, ears at the sides
  const hair = look.hair, st = look.hairStyle;
  const swing = Math.sin(phase * 2) * 0.03;
  ctx.fillStyle = hair;
  if (st === 'long') { ctx.beginPath(); ctx.moveTo(hx - rx * 0.95, hy); ctx.lineTo(hx + rx * 0.95, hy); ctx.lineTo(hx + rx * 0.88 + swing, hy + ry * 1.75); ctx.quadraticCurveTo(hx + swing, hy + ry * 1.95, hx - rx * 0.88 + swing, hy + ry * 1.75); ctx.fill(); }
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.ellipse(hx - rx * 0.97, hy + ry * 0.12, rx * 0.2, ry * 0.28, 0.15, 0, Math.PI * 2); ctx.ellipse(hx + rx * 0.97, hy + ry * 0.12, rx * 0.2, ry * 0.28, -0.15, 0, Math.PI * 2); ctx.fill();
  if (st === 'long') { ctx.beginPath(); ctx.ellipse(hx, hy + ry * 0.2, rx * 0.8, ry * 0.75, 0, 0, Math.PI * 2); ctx.fill(); }
  const head = () => { ctx.beginPath(); ctx.moveTo(hx, hy - ry); ctx.bezierCurveTo(hx + rx * 1.3, hy - ry, hx + rx * 1.1, hy + ry * 0.75, hx, hy + ry); ctx.bezierCurveTo(hx - rx * 1.1, hy + ry * 0.75, hx - rx * 1.3, hy - ry, hx, hy - ry); ctx.closePath(); };
  // the hairline sits low at the back of the head: hair covers all but the nape, which
  // is in the head's shadow
  ctx.fillStyle = st === 'buzz' ? mix(hair, look.skin, 0.22) : hair;
  head(); ctx.fill();
  if (st !== 'long') { ctx.fillStyle = shade(look.skin, -0.1); ctx.beginPath(); ctx.ellipse(hx, hy + ry * (st === 'buzz' ? 0.8 : 0.88), rx * 0.58, ry * (st === 'buzz' ? 0.26 : 0.18), 0, 0, Math.PI * 2); ctx.fill(); }
  if (px > 30) {
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.beginPath(); ctx.ellipse(hx - rx * 0.35, hy - ry * 0.45, rx * 0.35, ry * 0.25, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(hx + rx * 0.5, hy - ry * 0.05, rx * 0.36, ry * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = hair;
  if (st === 'cap') {
    ctx.fillStyle = kit.secondary; ctx.beginPath(); ctx.ellipse(hx, hy - ry * 0.12, rx * 1.08, ry * 0.95, 0, Math.PI, Math.PI * 2); ctx.lineTo(hx + rx * 1.08, hy + ry * 0.15); ctx.lineTo(hx - rx * 1.08, hy + ry * 0.15); ctx.fill();
    ctx.fillStyle = shade(kit.secondary, -0.3); ctx.fillRect(hx - rx * 0.3, hy + ry * 0.05, rx * 0.6, ry * 0.13);
  } else if (st === 'curly') {
    for (let i = 0; i < 8; i++) { const a = Math.PI * (0.9 + i * 0.172); ctx.beginPath(); ctx.arc(hx + Math.cos(a) * rx * 0.95, hy - ry * 0.1 + Math.sin(a) * ry * 0.9, rx * 0.36, 0, Math.PI * 2); ctx.fill(); }
  } else if (st !== 'buzz') {
    // a fuller silhouette than the skull, with a couple of strands for texture
    ctx.beginPath(); ctx.ellipse(hx, hy - ry * 0.12, rx * 1.06, ry * 0.95, 0, Math.PI * 0.98, Math.PI * 2.02); ctx.fill();
    ctx.strokeStyle = shade(hair, -0.3); ctx.lineWidth = 0.008;
    ctx.beginPath(); ctx.moveTo(hx - rx * 0.4, hy - ry * 0.9); ctx.quadraticCurveTo(hx - rx * 0.55, hy, hx - rx * 0.35, hy + ry * 0.45); ctx.moveTo(hx + rx * 0.3, hy - ry * 0.9); ctx.quadraticCurveTo(hx + rx * 0.5, hy, hx + rx * 0.4, hy + ry * 0.4); ctx.stroke();
  }
  if (o.headband && st !== 'cap') { ctx.strokeStyle = kit.secondary; ctx.lineWidth = ry * 0.24; ctx.beginPath(); ctx.ellipse(hx, hy - ry * 0.22, rx * 1.02, ry * 0.32, 0, 0, Math.PI); ctx.stroke(); }
  if (at) {
    // turned: a cheek, and the tip of the nose when turned well round
    ctx.fillStyle = look.skin;
    ctx.beginPath(); ctx.ellipse(hx + tsd * rx * 0.9, hy + ry * 0.28, rx * 0.24 * at, ry * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    if (at > 0.7) { ctx.beginPath(); ctx.ellipse(hx + tsd * rx * 1.12, hy + ry * 0.22, rx * 0.13, ry * 0.12, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = hair;
  }
  if (st === 'pony') { ctx.beginPath(); ctx.ellipse(hx + swing, hy + ry * 1.25, rx * 0.32, ry * 0.8, swing * 3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = kit.secondary; ctx.fillRect(hx - rx * 0.2 + swing * 0.3, hy + ry * 0.4, rx * 0.4, ry * 0.15); }
  if (st === 'braid') for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(hx + swing * (i / 4), hy + ry * (0.8 + i * 0.37), rx * 0.22, ry * 0.23, 0, 0, Math.PI * 2); ctx.fill(); }
  if (st === 'bun') { ctx.beginPath(); ctx.arc(hx, hy - ry * 0.5, rx * 0.5, 0, Math.PI * 2); ctx.fill(); }
  // a relay baton in the right hand, swinging by the hip (o.baton is its colour)
  if (o.baton) {
    const back = Math.max(0, sn), bx = 0.205 + sway + back * 0.02, by = sh + 0.43 - back * 0.16;
    ctx.lineCap = 'butt'; ctx.strokeStyle = o.baton; ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.moveTo(bx - 0.01, by - 0.08); ctx.lineTo(bx + 0.025, by + 0.1); ctx.stroke();
    ctx.fillStyle = look.skin; ctx.beginPath(); ctx.arc(bx, by - 0.01, 0.04, 0, Math.PI * 2); ctx.fill(); // the fist round it
  }
  ctx.restore();
}
