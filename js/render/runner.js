// Articulated runner drawn in metres, side view, facing +x.
// The gait is a two-segment leg with a sinusoidal hip and a knee that folds in
// early swing; arms counter-swing. Hip height comes from the stance leg so the
// body rises and falls naturally through each stride.

import { shade, clamp } from '../util.js';

const TAU = Math.PI * 2;

export function kitFor(team) {
  if (!team) return { primary: '#3a3a3a', secondary: '#e8e8e8', style: 'plain', shorts: '#1b1b1b' };
  return team.kit || (team.kit = {
    primary: team.colors[0], secondary: team.colors[1] || '#ffffff',
    style: team.kitStyle || ['sash', 'stripe', 'band', 'yoke', 'plain', 'sash'][Math.abs(hashCode(team.id || team.name)) % 6],
    shorts: team.shorts || shade(team.colors[0], -0.45),
  });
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
  const armAmp = (0.55 + sprint * 0.7) * o.arm * (o.bonk ? 1.35 : 1) * (o.walk ? 0.4 : 1);
  const arms = [phase + Math.PI, phase].map((p) => {
    const sa = -armAmp * Math.sin(p) * 0.9 + 0.12 + lean * 0.5;
    const ef = 1.45 + 0.3 * Math.sin(p) + (o.bonk ? 0.25 : 0);
    const ex = Math.sin(sa) * upper, ey = -Math.cos(sa) * upper;
    const fa = sa + ef;
    return { ex, ey, hx: ex + Math.sin(fa) * fore, hy: ey - Math.cos(fa) * fore };
  });
  const headTilt = o.bonk ? -0.25 : 0.05;
  return { k, hipY, legs, arms, sx, sy, lean, headTilt, torso };
}

// ctx is pre-transformed so that 1 unit = 1 metre, origin at ground below hip, y up.
export function drawRunnerFigure(ctx, pose, look, kit, opts = {}) {
  const { legs, arms, hipY, sx, sy, k } = pose;
  const skin = look.skin, skinFar = shade(skin, -0.28);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const shoulder = { x: sx, y: hipY + sy };
  const seg = (x0, y0, x1, y1, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  const leg = (L, far) => {
    const sk = far ? skinFar : skin;
    const shortsC = far ? shade(kit.shorts, -0.2) : kit.shorts;
    seg(L.kx * 0.2, hipY + L.ky * 0.2, L.kx, hipY + L.ky, 0.135 * k, sk); // starts inside the shorts, so no bump above the waist
    ctx.lineCap = 'butt'; // a square hem: round caps made the shorts look like two balls
    seg(0, hipY + 0.01, L.kx * 0.4, hipY + L.ky * 0.4, 0.165 * k, shortsC);
    ctx.lineCap = 'round';
    seg(L.kx, hipY + L.ky, L.ax, hipY + L.ay, 0.095 * k, sk);
    const sxk = L.kx + (L.ax - L.kx) * 0.78, syk = L.ky + (L.ay - L.ky) * 0.78;
    seg(sxk, hipY + syk, L.ax, hipY + L.ay, 0.1 * k, far ? shade(look.sock, -0.2) : look.sock);
    seg(L.ax, hipY + L.ay, L.fx, hipY + L.fy, 0.085 * k, far ? shade(look.shoe, -0.25) : look.shoe);
  };
  const arm = (A, far) => {
    const sk = far ? skinFar : skin;
    seg(shoulder.x, shoulder.y, shoulder.x + A.ex, shoulder.y + A.ey, 0.085 * k, sk);
    seg(shoulder.x + A.ex, shoulder.y + A.ey, shoulder.x + A.hx, shoulder.y + A.hy, 0.072 * k, sk);
    if (opts.gloves) seg(shoulder.x + A.hx * 0.92, shoulder.y + A.hy * 0.92, shoulder.x + A.hx, shoulder.y + A.hy, 0.085 * k, far ? '#2a2a2a' : '#3b3b3b');
    // singlet strap / short sleeve at shoulder
    seg(shoulder.x, shoulder.y, shoulder.x + A.ex * 0.18, shoulder.y + A.ey * 0.18, 0.1 * k, far ? shade(kit.primary, -0.25) : kit.primary);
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
  // shorts waist
  ctx.fillStyle = kit.shorts;
  ctx.beginPath(); ctx.ellipse(0, hipY - 0.02, 0.12 * k, 0.07 * k, -pose.lean, 0, TAU); ctx.fill();
  // near leg
  leg(legs[0], false);
  // neck + head
  const hx = sx + Math.sin(pose.lean + pose.headTilt) * 0.17 * k, hy = hipY + sy + Math.cos(pose.lean) * 0.15 * k;
  seg(sx, hipY + sy, hx * 0.5 + sx * 0.5, (hy + hipY + sy) / 2, 0.075 * k, skin);
  drawHead(ctx, hx, hy, 0.105 * k, look, kit, opts);
  // near arm
  arm(arms[1], false);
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
  switch (look.hairStyle) {
    case 'buzz': ctx.beginPath(); ctx.arc(x - r * 0.05, y + r * 0.05, r * 1.02, Math.PI * 0.12, Math.PI * 1.02); ctx.fill(); break;
    case 'curly':
      for (let i = 0; i < 6; i++) { const a = Math.PI * (0.1 + i * 0.18); ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, r * 0.42, 0, TAU); ctx.fill(); }
      break;
    case 'cap':
      ctx.fillStyle = kit.secondary;
      ctx.beginPath(); ctx.arc(x, y + r * 0.1, r * 1.05, Math.PI * 0.05, Math.PI * 0.98); ctx.fill();
      ctx.fillRect(x + r * 0.4, y + r * 0.08, r * 1.1, r * 0.28);
      break;
    case 'bun':
      ctx.beginPath(); ctx.arc(x - r * 0.05, y + r * 0.1, r * 1.04, Math.PI * 0.08, Math.PI * 1.05); ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.75, y + r * 0.85, r * 0.45, 0, TAU); ctx.fill();
      break;
    default:
      ctx.beginPath(); ctx.arc(x - r * 0.08, y + r * 0.12, r * 1.04, Math.PI * 0.05, Math.PI * 1.08); ctx.fill();
  }
  if (opts.headband) { ctx.strokeStyle = kit.secondary; ctx.lineWidth = r * 0.3; ctx.beginPath(); ctx.arc(x, y, r * 0.98, Math.PI * 0.2, Math.PI * 0.9); ctx.stroke(); }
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
    return { hx, kneeY, kx, fx, fy, L };
  };
  const thigh = (g) => line(g.hx, hipY + 0.06, g.kx, g.kneeY, 0.135, look.skin);
  const lower = (g) => {
    const { kx, kneeY, fx, fy, L } = g;
    const ay = fy - 0.085 * (1 - L); // ankle: above the shoe when planted, at the heel when kicked up
    line(kx, kneeY, fx, ay, 0.105 - L * 0.01, look.skin);
    const dx = fx - kx, dy = ay - kneeY, dl = Math.hypot(dx, dy) || 1;
    const sk = 0.045; // sock: a short band at the ankle, along the shin
    line(fx - (dx / dl) * sk, ay - (dy / dl) * sk, fx, ay, 0.1, look.sock || '#ffffff');
    if (L < 0.35) {
      // heel counter of a planted (or just-lifting) shoe
      ctx.fillStyle = look.shoe || '#ff5a36';
      ctx.beginPath(); ctx.ellipse(fx, fy - 0.025, 0.062, 0.046, 0, 0, Math.PI * 2); ctx.fill();
      if (L > 0.12) { ctx.fillStyle = sole; ctx.beginPath(); ctx.ellipse(fx, fy - 0.01, 0.052, 0.018, 0, 0, Math.PI * 2); ctx.fill(); }
    } else {
      // sole towards the camera: heel at the ankle, toes hanging below it
      const h = 0.06 + (L - 0.35) * 0.09;
      ctx.fillStyle = look.shoe || '#ff5a36';
      ctx.beginPath(); ctx.ellipse(fx, ay + h * 0.55, 0.06, h, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sole;
      ctx.beginPath(); ctx.ellipse(fx, ay + h * 0.55, 0.046, h * 0.82, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(fx - 0.035, ay + h * 0.45, 0.07, 0.012);
    }
  };
  const gL = geo(-1, lift(sn)), gR = geo(1, lift(-sn));
  const up = gL.L > gR.L ? gL : gR, down = up === gL ? gR : gL;
  thigh(down); lower(down); thigh(up);
  if (up.L < 0.3) lower(up);
  // arms: elbows swing back and up out of the silhouette, opposite to the legs
  const sh = -1.38 + bob;
  const arm = (side, back) => {
    const ex = side * (0.27 + back * 0.02) + sway, ey = sh + 0.27 - back * 0.1;
    const hx = side * (0.17 - back * 0.03) + sway, hy = ey + 0.13 - back * 0.05;
    line(side * 0.19 + sway, sh + 0.03, ex, ey, 0.085, look.skin);
    line(ex, ey, hx, hy, 0.075, look.skin);
    if (o.gloves) { ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(hx, hy, 0.045, 0, Math.PI * 2); ctx.fill(); }
  };
  arm(-1, Math.max(0, -sn)); arm(1, Math.max(0, sn));
  // shorts
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.moveTo(-0.16 + sway, hipY - 0.05); ctx.lineTo(0.16 + sway, hipY - 0.05);
  ctx.lineTo(0.17 + sway, hipY + 0.17); ctx.lineTo(0.015 + sway, hipY + 0.15); ctx.lineTo(-0.015 + sway, hipY + 0.15); ctx.lineTo(-0.17 + sway, hipY + 0.17);
  ctx.closePath(); ctx.fill();
  if (up.L >= 0.3) lower(up); // the kicked-up heel is nearer the camera than the shorts
  // singlet (the back of it)
  const torso = new Path2D();
  torso.moveTo(-0.2 + sway, sh); torso.lineTo(0.2 + sway, sh);
  torso.lineTo(0.165 + sway, hipY - 0.02); torso.lineTo(-0.165 + sway, hipY - 0.02); torso.closePath();
  ctx.fillStyle = kit.primary; ctx.fill(torso);
  ctx.save(); ctx.clip(torso); ctx.fillStyle = kit.secondary;
  const top = sh, h = hipY - sh;
  switch (kit.style) {
    case 'sash': ctx.beginPath(); ctx.moveTo(-0.22 + sway, top); ctx.lineTo(-0.1 + sway, top); ctx.lineTo(0.24 + sway, top + h * 0.85); ctx.lineTo(0.24 + sway, top + h); ctx.lineTo(0.12 + sway, top + h); ctx.closePath(); ctx.fill(); break;
    case 'stripe': ctx.fillRect(-0.045 + sway, top, 0.09, h); break;
    case 'band': ctx.fillRect(-0.3 + sway, top + h * 0.3, 0.6, h * 0.18); break;
    case 'yoke': ctx.fillRect(-0.3 + sway, top, 0.6, h * 0.24); break;
    default: ctx.fillRect(-0.3 + sway, hipY - 0.07, 0.6, 0.04);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-0.3 + sway, top + h * 0.55, 0.6, h * 0.45);
  ctx.restore();
  // shoulders and neck
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.ellipse(-0.17 + sway, sh + 0.02, 0.06, 0.035, 0, 0, Math.PI * 2); ctx.ellipse(0.17 + sway, sh + 0.02, 0.06, 0.035, 0, 0, Math.PI * 2); ctx.fill();
  if (o.bib) { ctx.fillStyle = '#f7f7f4'; ctx.fillRect(-0.09 + sway, sh + 0.13, 0.18, 0.12); ctx.fillStyle = '#222'; ctx.fillRect(-0.06 + sway, sh + 0.165, 0.12, 0.05); }
  const hx = sway * 0.6, hy = -1.6 + bob, r = 0.105;
  line(hx, sh + 0.02, hx, hy + 0.06, 0.09, shade(look.skin, -0.08));
  // head from behind: mostly hair
  const hair = look.hair, st = look.hairStyle;
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.ellipse(hx - r * 0.98, hy + r * 0.1, r * 0.2, r * 0.3, 0, 0, Math.PI * 2); ctx.ellipse(hx + r * 0.98, hy + r * 0.1, r * 0.2, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hair;
  if (st === 'buzz') { ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(hx, hy - r * 0.03, r * 0.99, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  else if (st === 'cap') {
    ctx.beginPath(); ctx.arc(hx, hy + r * 0.25, r * 0.9, 0, Math.PI); ctx.fill();
    ctx.fillStyle = kit.secondary; ctx.beginPath(); ctx.arc(hx, hy + r * 0.05, r * 1.04, Math.PI, Math.PI * 2); ctx.lineTo(hx + r * 1.04, hy + r * 0.2); ctx.lineTo(hx - r * 1.04, hy + r * 0.2); ctx.fill();
    ctx.fillStyle = shade(kit.secondary, -0.3); ctx.fillRect(hx - r * 0.3, hy + r * 0.12, r * 0.6, r * 0.14);
  } else {
    ctx.beginPath(); ctx.arc(hx, hy - r * 0.04, r * (st === 'curly' ? 1.12 : 1.04), 0, Math.PI * 2); ctx.fill();
    if (st === 'curly') for (let i = 0; i < 7; i++) { const a = Math.PI * (0.95 + i * 0.18); ctx.beginPath(); ctx.arc(hx + Math.cos(a) * r, hy + Math.sin(a) * r, r * 0.35, 0, Math.PI * 2); ctx.fill(); }
  }
  const swing = Math.sin(phase * 2) * 0.03;
  if (st === 'pony') { ctx.beginPath(); ctx.ellipse(hx + swing, hy + r * 1.35, r * 0.32, r * 0.9, swing * 3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = kit.secondary; ctx.fillRect(hx - r * 0.2 + swing * 0.3, hy + r * 0.45, r * 0.4, r * 0.16); }
  if (st === 'braid') for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(hx + swing * (i / 4), hy + r * (0.9 + i * 0.42), r * 0.22, r * 0.26, 0, 0, Math.PI * 2); ctx.fill(); }
  if (st === 'bun') { ctx.beginPath(); ctx.arc(hx, hy - r * 0.55, r * 0.5, 0, Math.PI * 2); ctx.fill(); }
  if (st === 'long') { ctx.beginPath(); ctx.moveTo(hx - r * 0.95, hy); ctx.lineTo(hx + r * 0.95, hy); ctx.lineTo(hx + r * 0.85 + swing, hy + r * 2.0); ctx.lineTo(hx - r * 0.85 + swing, hy + r * 2.0); ctx.fill(); }
  ctx.restore();
}
