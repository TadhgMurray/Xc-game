// People drawn in metres: the articulated runner side-on (facing +x, y up), the runner from
// behind for the chase camera (y down), and spectators side-on and facing the camera.
// The gait is a two-segment leg with a sinusoidal hip and a knee that folds in early swing;
// arms counter-swing. Hip height comes from the stance leg so the body rises and falls.

import { shade, clamp, mix, luminance } from '../util.js';
import { TAU, fillPath, strokePath, ellipses, disc, limb, roundRect } from './sceneryShared.js';

export { roundRect };
export { drawSpectator, drawSpectatorFront } from './spectators.js';

/** @typedef {import('./sceneryShared.js').Look} Look */
/** @typedef {Omit<Look, 'gait' | 'arm'>} FigureLook what the figure is drawn from (the stride is in the pose) */
/** @typedef {import('./sceneryShared.js').Kit} Kit */
/** @typedef {import('./sceneryShared.js').KitStyle} KitStyle */
/** @typedef {import('./sceneryShared.js').TeamLook} TeamLook */
/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {{ kx: number, ky: number, ax: number, ay: number, fx: number, fy: number, drop: number }} Leg */
/** @typedef {{ ex: number, ey: number, hx: number, hy: number, sa: number, ef: number }} Arm */
/**
 * A pose in metres relative to the ground point under the hip; legs[0] and arms[1] are the near ones.
 * @typedef {{ k: number, hipY: number, legs: Leg[], arms: Arm[], sx: number, sy: number,
 *   lean: number, headTilt: number, torso: number }} Pose
 */
/**
 * @typedef {{ height: number, gait: number, arm?: number, intensity: number, lean: number,
 *   bonk?: boolean, walk?: boolean }} PoseOpts
 */
/**
 * px (the pixel style): metres per pixel; head: head size; baton: its colour.
 * @typedef {{ px?: number, gloves?: boolean, phase?: number, noBib?: boolean, baton?: string | null,
 *   head?: number, headband?: boolean }} FigureOpts
 */
/**
 * turn (-1 to 1): a three-quarter view; hurdle: how far over a barrier.
 * @typedef {{ turn?: number, bonk?: boolean, hurdle?: number, gloves?: boolean, bib?: boolean,
 *   head?: number, baton?: string | null, headband?: boolean, px?: number }} BackOpts
 */
/** @typedef {import('./sceneryShared.js').Seg} Seg */

/**
 * How far down a fallen runner is, 0 (on their feet) to 1 (flat out): a quick pitch forward, a
 * moment on the ground, then up through a kneel.
 * @param {{ fall?: { t0: number, dur: number } | null }} r @param {number} t
 */
export function fallAmount(r, t) {
  if (!r.fall) return 0;
  const f = (t - r.fall.t0) / r.fall.dur;
  if (f < 0 || f >= 1) return 0;
  if (f < 0.12) return (f / 0.12) ** 2;
  if (f < 0.62) return 1;
  const u = (f - 0.62) / 0.38;
  return 1 - u * u * (3 - 2 * u);
}

/** @type {KitStyle[]} */
const KIT_STYLES = ['sash', 'stripe', 'band', 'yoke', 'plain', 'sash'];
/** @param {string} s */
const hashCode = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
/** @param {TeamLook | null | undefined} team @returns {Kit} */
export function kitFor(team) {
  if (!team) return { primary: '#3a3a3a', secondary: '#e8e8e8', style: 'plain', shorts: '#1b1b1b' };
  return (team.kit ??= {
    primary: team.colors[0], secondary: team.colors[1] ?? '#ffffff',
    style: team.kitStyle ?? KIT_STYLES[Math.abs(hashCode(String(team.id ?? team.name))) % 6],
    shorts: team.shorts ?? shade(team.colors[0], -0.45),
  });
}

/**
 * A quad with square ends (shorts legs: round caps made them read as balls).
 * @param {CanvasRenderingContext2D} ctx @param {Seg} s @param {number[]} w @param {string} col
 */
function quad(ctx, [x0, y0, x1, y1], [w0, w1], col) {
  const L = Math.hypot(x1 - x0, y1 - y0) || 1e-6, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  fillPath(ctx, col, [x0 + nx * w0 / 2, y0 + ny * w0 / 2, x1 + nx * w1 / 2, y1 + ny * w1 / 2,
    x1 - nx * w1 / 2, y1 - ny * w1 / 2, x0 - nx * w0 / 2, y0 - ny * w0 / 2]);
}
/**
 * A running shoe seen from the side, ankle to toe. Local space is y-up with the runner facing +x,
 * so the top of the shoe is always on the (-uy, ux) side.
 * @param {CanvasRenderingContext2D} ctx @param {Seg} s @param {number} k @param {string[]} cols [upper, sole]
 */
function shoe(ctx, [ax, ay, fx, fy], k, [col, soleCol]) {
  const L = Math.hypot(fx - ax, fy - ay) || 1e-6, ux = (fx - ax) / L, uy = (fy - ay) / L;
  const t = 0.045 * k, toe = L * 0.98, heel = -0.045 * k;
  /** @param {number[][]} ab @returns {number[]} */
  const at = (ab) => ab.flatMap(([a, b]) => [ax + ux * a - uy * b, ay + uy * a + ux * b]);
  // the upper: a heel counter behind the ankle, a low toe box
  fillPath(ctx, col, at([[heel, -t * 0.7], [toe * 0.8, -t * 0.75], [toe, -t * 0.45], [toe * 0.97, -t * 0.05],
    [toe * 0.6, t * 0.45], [0.01 * k, t * 1.0], [heel * 1.05, t * 0.55]]));
  // midsole: thick under the heel, thinner under the toe, with a little toe spring
  fillPath(ctx, soleCol, at([[heel * 1.1, -t * 0.55], [toe * 0.85, -t * 0.62], [toe * 1.02, -t * 0.4],
    [toe * 0.98, -t * 1.0], [toe * 0.55, -t * 1.25], [heel * 0.6, -t * 1.45], [heel * 1.15, -t * 1.2]]));
}

/** @param {number} phase @param {PoseOpts} o @returns {Pose} */
export function computePose(phase, o) {
  const k = o.height / 1.75;
  const thigh = 0.45 * k, shin = 0.46 * k, torso = 0.5 * k, upper = 0.29 * k, fore = 0.27 * k;
  const sprint = clamp(o.intensity - 1, 0, 0.45), walk = o.walk ? 1 : 0;
  const amp = (0.4 + sprint * 0.55) * o.gait * (walk ? 0.45 : 1);
  const legs = [phase, phase + Math.PI].map((p) => {
    const a1 = amp * Math.sin(p) + 0.06;
    const swing = Math.max(0, Math.cos(p + 0.9));
    const a2 = a1 - (walk ? 0.2 + 0.5 * swing * swing : 0.25 + (1.2 + sprint * 0.9) * swing * swing);
    const kx = Math.sin(a1) * thigh, ky = -Math.cos(a1) * thigh;
    const ax = kx + Math.sin(a2) * shin, ay = ky - Math.cos(a2) * shin;
    const fa = a2 + Math.PI / 2 - 0.15 - 0.6 * swing;
    return { kx, ky, ax, ay, fx: ax + Math.sin(fa) * 0.24 * k, fy: ay - Math.cos(fa) * 0.24 * k, drop: -ay };
  });
  const hipY = Math.max(legs[0].drop, legs[1].drop) + 0.07 + (walk ? 0 : 0.03 * Math.max(0, Math.sin(2 * phase)));
  // feet never go through the ground: a foot that would is laid along it, toe down
  const fl = 0.24 * k, floor = -hipY + 0.02;
  for (const L of legs.filter((l) => l.fy < floor)) {
    const dy = clamp(floor - L.ay, -fl, fl), dir = Math.sign(L.fx - L.ax) || 1;
    L.fx = L.ax + dir * Math.sqrt(Math.max(0, fl * fl - dy * dy)); L.fy = L.ay + dy;
  }
  const lean = o.lean;
  // arms (from the shoulder): sa the upper arm from straight down (+ forward), ef the forearm's
  // bend past it. The swing sits behind the body, about 39 degrees back and 24 forward; the arm
  // lags the leg by 1/16 stride and the elbow opens at the back and closes in front, more on the
  // way forward than back, so the hand traces a loop and no two frames of the 8 repeat.
  const armAmp = 0.48 * (o.arm ?? 1) * (1 + sprint * 0.9) * (o.bonk ? 1.3 : 1) * (walk ? 0.4 : 1);
  const arms = [phase + Math.PI, phase].map((p) => {
    const a = p - Math.PI / 8, s = Math.sin(a), c = Math.cos(a);
    const sa = -0.26 - armAmp * s + lean * 0.5;
    const ef = 1.62 - 0.32 * s - 0.22 * c + (o.bonk ? 0.25 : 0);
    const ex = Math.sin(sa) * upper, ey = -Math.cos(sa) * upper, fa = sa + ef;
    return { ex, ey, hx: ex + Math.sin(fa) * fore, hy: ey - Math.cos(fa) * fore, sa, ef };
  });
  return { k, hipY, legs, arms, sx: Math.sin(lean) * torso, sy: Math.cos(lean) * torso, lean,
      headTilt: o.bonk ? -0.25 : 0.05, torso };
}

/**
 * The side view's shoulder joint, where the arms hang from: down the torso from its top and a
 * little behind its middle line. k: the figure's drawing scale.
 * @param {Pose} pose @param {number} k
 */
export function shoulderOf(pose, k) {
  const d = 0.065 * k, b = 0.012 * k, L = pose.lean;
  return { x: pose.sx - Math.sin(L) * d - Math.cos(L) * b, y: pose.hipY + pose.sy - Math.cos(L) * d + Math.sin(L) * b };
}

/**
 * What the side-on figure's parts share: k the drawing scale, u metres per pixel (0 off the
 * pixel style), S the shoulder.
 * @typedef {{ ctx: CanvasRenderingContext2D, pose: Pose, look: FigureLook, kit: Kit, opts: FigureOpts,
 *   k: number, u: number, S: { x: number, y: number } }} Fig
 */

/** @param {Fig} F @param {Leg} L @param {boolean} far */
function figureLeg({ ctx, pose: { hipY }, look, kit, k, u }, L, far) {
  const sk = far ? shade(look.skin, -0.28) : look.skin;
  const Kx = L.kx, Ky = hipY + L.ky, Ax = L.ax, Ay = hipY + L.ay;
  /** @param {number} t */
  const down = (t) => [Kx + (Ax - Kx) * t, Ky + (Ay - Ky) * t];
  const [cx, cy] = down(0.35), [sx0, sy0] = down(0.84);
  limb(ctx, [L.kx * 0.15, hipY + L.ky * 0.15, Kx, Ky], [0.15 * k, 0.095 * k, 0.006 * k], sk); // thigh
  limb(ctx, [Kx, Ky, cx, cy], [0.095 * k, 0.1 * k, 0.006 * k], sk); // the calf swells behind the upper third
  limb(ctx, [cx, cy, Ax, Ay], [0.1 * k, 0.058 * k], sk);
  limb(ctx, [sx0, sy0, Ax, Ay], [0.066 * k, 0.062 * k], far ? shade(look.sock, -0.2) : look.sock);
  shoe(ctx, [Ax, Ay, L.fx, hipY + L.fy], k, far ? [shade(look.shoe, -0.25), '#c9c6bd'] : [look.shoe, '#f4f2ea']);
  // shorts leg: wide at the seat, a square hem across the thigh
  const hx = L.kx * 0.4, hy = hipY + L.ky * 0.4;
  quad(ctx, [-L.kx * 0.05, hipY + 0.02 - L.ky * 0.05, hx, hy], [0.215 * k, 0.165 * k],
      far ? shade(kit.shorts, -0.2) : kit.shorts);
  if (!u || far) return;
  // the pixel style: a trim in the second kit colour round the hem
  const dx = hx + L.kx * 0.05, dy = hy - hipY - 0.02 + L.ky * 0.05, dl = Math.hypot(dx, dy) || 1;
  const t = Math.max(0.022, u * 0.9);
  quad(ctx, [hx - (dx / dl) * t, hy - (dy / dl) * t, hx, hy], [0.17 * k, 0.17 * k], kit.secondary);
}

/**
 * An arm: the far one darker and plain (it is behind the body); the near one has an edge so it
 * reads over the singlet, a rounded shoulder under the singlet's strap and a compact fist.
 * @param {Fig} F @param {Arm} A @param {boolean} far
 */
function figureArm({ ctx, pose, look, kit, opts, k, u, S }, A, far) {
  const sk = far ? shade(look.skin, -0.4) : look.skin;
  const Ex = S.x + A.ex, Ey = S.y + A.ey, Hx = S.x + A.hx, Hy = S.y + A.hy;
  const L = Math.hypot(Hx - Ex, Hy - Ey) || 1;
  const Fx = Hx + ((Hx - Ex) / L) * 0.02 * k, Fy = Hy + ((Hy - Ey) / L) * 0.02 * k; // the fist's middle
  const wU = 0.092 * k, wE = 0.066 * k, wH = 0.052 * k, fr = 0.036 * k;
  if (!far) {
    // the edge round the forearm, fist and lower upper arm: a step darker than the skin, or
    // lighter where both the skin and the singlet are dark (a dark edge would vanish there)
    const dark = luminance(kit.primary) < 0.3 && luminance(look.skin) < 0.45;
    const ed = shade(look.skin, dark ? 0.32 : -0.42), e = Math.max(u * 0.9, 0.007 * k);
    limb(ctx, [S.x + A.ex * 0.45, S.y + A.ey * 0.45, Ex, Ey], [wU * 0.9 + 2 * e, wE + 2 * e], ed);
    limb(ctx, [Ex, Ey, Hx, Hy], [wE + 2 * e, wH + 2 * e], ed);
    disc(ctx, ed, Fx, Fy, fr + e);
  }
  limb(ctx, [S.x, S.y, Ex, Ey], [wU, wE, 0.006 * k], sk);
  limb(ctx, [Ex, Ey, Hx, Hy], [wE, wH], sk);
  const glove = far ? '#262626' : '#3b3b3b';
  disc(ctx, opts.gloves ? glove : sk, Fx, Fy, fr);
  if (far) return;
  // the deltoid under the singlet strap, and the strap over the top of the shoulder
  ellipses(ctx, sk, [[S.x + A.ex * 0.12, S.y + A.ey * 0.12, 0.062 * k, 0.07 * k, Math.atan2(A.ey, A.ex)]]);
  const c = Math.cos(pose.lean), s = Math.sin(pose.lean);
  strokePath(ctx, kit.primary, 0.05 * k, [S.x - c * 0.035 * k + s * 0.05 * k, S.y + s * 0.035 * k + c * 0.05 * k,
    S.x + c * 0.03 * k + s * 0.04 * k, S.y - s * 0.03 * k + c * 0.04 * k]);
}

/** The singlet with its kit pattern, the shading and the bib; then the shorts' seat. @param {Fig} F */
function figureTorso({ ctx, pose, kit, opts, k }) {
  const { hipY, sx, sy } = pose;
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
  const c2 = kit.secondary;
  switch (kit.style) {
    case 'sash': strokePath(ctx, c2, 0.07 * k, [-nx * 0.2, hipY + 0.05, sx + nx * 0.2, hipY + sy - 0.02]); break;
    case 'stripe': strokePath(ctx, c2, 0.05 * k, [0, hipY, sx, hipY + sy]); break;
    case 'band': strokePath(ctx, c2, 0.08 * k, [-0.3, hipY + sy * 0.55 - 0.02, 0.4, hipY + sy * 0.55 + 0.02]); break;
    case 'yoke': ctx.fillStyle = c2; ctx.fillRect(-0.4, hipY + sy * 0.72, 0.9, 0.4); break;
    case 'plain': case 'hoops': break; // hoops are not drawn: a plain vest
  }
  // shading on the back half
  fillPath(ctx, 'rgba(0,0,0,0.16)',
      [-0.4, hipY - 0.1, -nx * 0.02, hipY - 0.1, sx - nx * 0.03, hipY + sy + 0.2, -0.4, hipY + sy + 0.2]);
  if (!opts.noBib) {
    ctx.fillStyle = '#f7f7f4';
    ctx.save(); ctx.translate(sx * 0.5 + nx * (wHip + wChest) * 0.42, hipY + sy * 0.5); ctx.rotate(-pose.lean);
    ctx.fillRect(-0.025, -0.08, 0.05, 0.16); ctx.restore();
  }
  ctx.restore();
  // shorts seat: a rounded block, not an egg
  ctx.fillStyle = kit.shorts;
  ctx.save(); ctx.translate(0, hipY - 0.01); ctx.rotate(-pose.lean);
  roundRect(ctx, -0.115 * k, -0.07 * k, 0.23 * k, 0.12 * k, 0.04 * k); ctx.fill();
  ctx.restore();
}

/**
 * The side-on runner. ctx is pre-transformed so that 1 unit = 1 metre, origin at the ground
 * below the hip, y up.
 * @param {CanvasRenderingContext2D} ctx @param {Pose} pose @param {FigureLook} look @param {Kit} kit
 * @param {FigureOpts} [opts]
 */
export function drawRunnerFigure(ctx, pose, look, kit, opts = {}) {
  const { legs, arms, hipY, sx, sy } = pose;
  // the pixel style: small figures get thicker limbs so a limb is never a hairline
  const u = opts.px ?? 0, k = pose.k * (u ? clamp(1.5 - 0.01 / u, 1, 1.3) : 1);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  /** @type {Fig} */
  const F = { ctx, pose, look, kit, opts, k, u, S: shoulderOf(pose, k) };
  figureArm(F, arms[0], true);
  figureLeg(F, legs[1], true);
  figureTorso(F);
  figureLeg(F, legs[0], false);
  // neck and head
  const hx = sx + Math.sin(pose.lean + pose.headTilt) * 0.17 * k, hy = hipY + sy + Math.cos(pose.lean) * 0.15 * k;
  strokePath(ctx, look.skin, 0.075 * k, [sx, hipY + sy, hx * 0.5 + sx * 0.5, (hy + hipY + sy) / 2]);
  drawHead(ctx, [hx, hy, 0.105 * k * (opts.head ?? 1)], look, kit, opts);
  figureArm(F, arms[1], false);
  if (!opts.baton) return;
  // a relay baton in the near hand
  const A = arms[1], Ex = F.S.x + A.ex, Ey = F.S.y + A.ey, Hx = F.S.x + A.hx, Hy = F.S.y + A.hy;
  const L = Math.hypot(Hx - Ex, Hy - Ey) || 1, ux = (Hx - Ex) / L, uy = (Hy - Ey) / L;
  const cx = Hx + ux * 0.03 * k, cy = Hy + uy * 0.03 * k;
  ctx.lineCap = 'butt';
  strokePath(ctx, opts.baton, 0.042 * k,
      [cx + uy * 0.1 * k, cy - ux * 0.1 * k, cx - uy * 0.19 * k, cy + ux * 0.19 * k]);
  ctx.lineCap = 'round';
}

/**
 * The side-on head: hair behind it, the face with a nose and ear, the hair over it.
 * @param {CanvasRenderingContext2D} ctx @param {number[]} at [x, y, r] @param {FigureLook} look @param {Kit} kit
 * @param {FigureOpts} opts
 */
function drawHead(ctx, [x, y, r], look, kit, opts) {
  const st = look.hairStyle;
  if (st === 'pony' || st === 'braid') {
    const sw = Math.sin((opts.phase ?? 0) * 2) * 0.05, braid = st === 'braid';
    ctx.strokeStyle = look.hair; ctx.lineWidth = r * (braid ? 0.55 : 0.75); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - r * 0.7, y + r * 0.3);
    ctx.quadraticCurveTo(x - r * 1.6, y + r * 0.2 + sw, x - r * 2.0, y - r * (braid ? 1.3 : 0.7) + sw * 2);
    ctx.stroke();
  }
  if (st === 'long') ellipses(ctx, look.hair, [[x - r * 0.55, y - r * 0.4, r * 0.7, r * 1.0, 0.3]]);
  disc(ctx, look.skin, x, y, r);
  ctx.beginPath();
  ctx.moveTo(x + r * 0.9, y + r * 0.1);
  ctx.lineTo(x + r * 1.18, y - r * 0.15);
  ctx.lineTo(x + r * 0.9, y - r * 0.25);
  ctx.fill();
  disc(ctx, shade(look.skin, -0.18), x - r * 0.1, y - r * 0.05, r * 0.2);
  const hl = opts.px ? 0.13 * Math.PI : 0; // the pixel style: the hairline higher, clear of the eye
  /** @param {string} col @param {number[]} c [dx, dy, r, from, to] in head units */
  const cap = (col, [dx, dy, rr, a0, a1]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + r * dx, y + r * dy,
      r * rr, a0, a1); ctx.fill(); };
  switch (st) {
    case 'buzz': cap(look.hair, [-0.05, 0.05, 1.02, Math.PI * 0.12 + hl, Math.PI * 1.02]); break;
    case 'curly':
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (0.1 + i * 0.18);
        cap(look.hair, [Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0.42, 0, TAU]);
      }
      break;
    case 'cap':
      cap(kit.secondary, [0, 0.1, 1.05, Math.PI * 0.05, Math.PI * 0.98]);
      ctx.fillRect(x + r * 0.4, y + r * 0.08, r * 1.1, r * 0.28);
      break;
    case 'bun':
      cap(look.hair, [-0.05, 0.1, 1.04, Math.PI * 0.08 + hl, Math.PI * 1.05]);
      cap(look.hair, [-0.75, 0.85, 0.45, 0, TAU]);
      break;
    default: cap(look.hair, [-0.08, 0.12, 1.04, Math.PI * 0.05 + hl, Math.PI * 1.08]);
  }
  if (opts.headband) {
    ctx.strokeStyle = kit.secondary; ctx.lineWidth = r * 0.3;
    ctx.beginPath(); ctx.arc(x, y, r * 0.98, Math.PI * 0.2, Math.PI * 0.9); ctx.stroke();
  }
  if (!opts.px) return;
  // the pixel style: an eye, at least a pixel
  const e = Math.max(r * 0.13, opts.px * 0.55);
  ctx.fillStyle = shade(look.skin, -0.7); ctx.fillRect(x + r * 0.52 - e, y + r * 0.02 - e, e * 2, e * 2);
}

/**
 * What the runner from behind shares: px the size in pixels a metre, the bob and sway of the
 * stride, the hip and shoulder heights, and the three-quarter turn (at its size, tsd its side).
 * @typedef {{ ctx: CanvasRenderingContext2D, look: Look, kit: Kit, o: BackOpts, px: number,
 *   sn: number, sway: number, hipY: number, sh: number, at: number, tsd: number }} Back
 */
/** @typedef {{ hx: number, kneeY: number, kx: number, fx: number, fy: number, L: number, side: number }} BackLeg */

/**
 * Runner seen from behind, for the chase camera. x, y = point on the ground between the feet;
 * s = pixels per metre. Drawn in metres with y pointing down.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} s
 * @param {number} phase @param {Look} look @param {Kit} kit @param {BackOpts} [o]
 */
// eslint-disable-next-line max-params -- the call shape chase.js uses
export function drawRunnerBack(ctx, x, y, s, phase, look, kit, o = {}) {
  const px = s * ((look.height || 1.75) / 1.75);
  if (px < 9) { backBlocks(ctx, [x, y, px, phase], look, kit); return; }
  ctx.save();
  ctx.translate(x, y); ctx.scale(px, px);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // o.turn: the runner heading off to the right of the camera (positive) or the left. The body
  // narrows, the far arm tucks in behind it, the near flank shows and the head shows a cheek.
  const tn = o.turn ?? 0, at = Math.abs(tn);
  ctx.save(); ctx.scale(1 - 0.14 * at, 1);
  const sn = Math.sin(phase), bob = -Math.abs(Math.cos(phase)) * 0.035 + (o.bonk ? 0.02 : 0);
  /** @type {Back} */
  const B = { ctx, look, kit, o, px, sn, sway: sn * 0.022, hipY: -0.9 + bob, sh: -1.39 + bob, at, tsd: Math.sign(tn) };
  const [up, down] = backLegs(B);
  backThigh(B, down); backLower(B, down); backThigh(B, up);
  if (up.L < 0.3) backLower(B, up);
  backArm(B, -1, Math.max(0, -sn)); backArm(B, 1, Math.max(0, sn));
  backShorts(B);
  if (up.L >= 0.3) backLower(B, up); // the kicked-up heel is nearer the camera than the shorts
  const hx = B.sway * 0.6 - tn * 0.012, hy = B.sh - 0.195;
  limb(ctx, [hx, B.sh + 0.02, hx, hy + 0.06], [0.122, 0.108], shade(look.skin, -0.1)); // the neck, in the head's shadow
  backSinglet(B);
  ctx.restore(); // the head is not squeezed, but turns
  backHead(B, [hx, hy, 0.1 * (o.head ?? 1), 0.117 * (o.head ?? 1)], phase);
  ctx.restore();
}

/**
 * far away: a few strokes are enough @param {CanvasRenderingContext2D} ctx @param {number[]} at [x, y, px, phase]
 * @param {Look} look @param {Kit} kit
 */
function backBlocks(ctx, [x, y, px, phase], look, kit) {
  const bob = Math.abs(Math.cos(phase)) * 0.03;
  ctx.fillStyle = kit.shorts; ctx.fillRect(x - 0.14 * px, y - (0.98 + bob) * px, 0.28 * px, 0.2 * px);
  ctx.fillStyle = kit.primary; ctx.fillRect(x - 0.17 * px, y - (1.45 + bob) * px, 0.34 * px, 0.5 * px);
  ctx.fillStyle = look.skin;
  ctx.fillRect(x - 0.12 * px, y - (0.8 + bob) * px, 0.08 * px, (0.8 - Math.max(0, Math.sin(phase)) * 0.35) * px);
  ctx.fillRect(x + 0.04 * px, y - (0.8 + bob) * px, 0.08 * px, (0.8 - Math.max(0, -Math.sin(phase)) * 0.35) * px);
  ctx.fillStyle = look.hair; ctx.fillRect(x - 0.1 * px, y - (1.72 + bob) * px, 0.2 * px, 0.22 * px);
}

/**
 * The legs from behind, [the one lifted more, the other]. The stance leg is long and nearly
 * straight; the swing leg's knee drives away from us (so it reads higher) while the heel kicks
 * up towards the camera. Over a barrier the lead leg reaches away and the trail leg's knee comes
 * round and out to the side, the foot tucked up behind it.
 * @param {Back} B @returns {BackLeg[]}
 */
function backLegs({ sn, sway, hipY, o }) {
  /** @param {number} side @param {number} L @returns {BackLeg} */
  const geo = (side, L) => {
    const kneeY = hipY + 0.43 * (1 - 0.32 * L);
    return { hx: side * 0.075 + sway, kneeY, kx: side * 0.082 + sway * 0.6, fx: side * (0.08 - L * 0.025) + sway * 0.3,
        fy: kneeY + 0.45 * (1 - 1.5 * L), L, side };
  };
  const lift = (/** @type {number} */ v) => Math.pow(Math.max(0, v), 1.25);
  let gL = geo(-1, lift(sn));
  const gR = geo(1, lift(-sn)), b = o.hurdle;
  if (b) {
    gL = geo(-1, gL.L + (0.85 - gL.L) * b);
    gR.kx += 0.22 * b;
    gR.kneeY -= 0.26 * b;
    gR.fx += 0.3 * b;
    gR.fy += (gR.kneeY + 0.06 - gR.fy) * b;
    gR.L = Math.max(gR.L, 0.4 * b);
  }
  return gL.L > gR.L ? [gL, gR] : [gR, gL];
}
/** @param {Back} B @param {BackLeg} g */
function backThigh({ ctx, look, hipY }, g) {
  limb(ctx, [g.hx, hipY + 0.06, g.kx, g.kneeY], [0.155, 0.1, 0.008], look.skin);
}
/** the calf, sock and shoe @param {Back} B @param {BackLeg} g */
function backLower({ ctx, look, kit, px }, { kx, kneeY, fx, fy, L, side }) {
  const ay = fy - 0.085 * (1 - L); // ankle: above the shoe when planted, at the heel when kicked up
  const cy = kneeY + (ay - kneeY) * 0.35, cxx = kx + (fx - kx) * 0.35;
  limb(ctx, [kx, kneeY, cxx, cy], [0.1, 0.112, 0.006], look.skin);
  limb(ctx, [cxx, cy, fx, ay], [0.112, 0.062], look.skin);
  if (L < 0.55 && px > 36) {
    // calf definition: a shadow down the inner head, light on the outer one, the crease behind the knee
    const ix = -side * 0.026, ox = side * 0.03;
    limb(ctx, [kx + ix * 0.7, kneeY + 0.05, cxx + ix, cy + 0.1], [0.045, 0.02], shade(look.skin, -0.07));
    limb(ctx, [kx + ox * 0.7, kneeY + 0.06, cxx + ox, cy + 0.05], [0.03, 0.014], shade(look.skin, 0.05));
    ctx.strokeStyle = shade(look.skin, -0.16); ctx.lineWidth = 0.008;
    ctx.beginPath();
    ctx.moveTo(kx - 0.03, kneeY - 0.005);
    ctx.quadraticCurveTo(kx, kneeY + 0.012, kx + 0.03, kneeY - 0.005);
    ctx.stroke();
  }
  const dl = Math.hypot(fx - kx, ay - kneeY) || 1, sk = 0.045; // sock: a short band at the ankle, along the shin
  limb(ctx, [fx - ((fx - kx) / dl) * sk, ay - ((ay - kneeY) / dl) * sk, fx, ay], [0.07, 0.068], look.sock || '#ffffff');
  const sole = kit.shorts === '#ffffff' ? '#dddddd' : '#f1f1ec', shoeC = look.shoe || '#ff5a36';
  if (L < 0.35) {
    // heel counter of a planted (or just-lifting) shoe
    ellipses(ctx, shoeC, [[fx, fy - 0.025, 0.062, 0.046]]);
    if (L > 0.12) ellipses(ctx, sole, [[fx, fy - 0.01, 0.052, 0.018]]);
    return;
  }
  // sole towards the camera: heel at the ankle, toes hanging below it
  const h = 0.11 + (L - 0.35) * 0.14, y0 = ay - 0.01;
  /** @param {number} s @param {string} col */
  const solePath = (s, col) => {
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(fx, y0 - 0.008 * s);
    ctx.bezierCurveTo(fx + 0.05 * s, y0, fx + 0.036 * s, y0 + h * 0.45, fx + 0.06 * s, y0 + h * 0.8);
    ctx.bezierCurveTo(fx + 0.07 * s, y0 + h * 1.08, fx - 0.07 * s, y0 + h * 1.08, fx - 0.056 * s, y0 + h * 0.8);
    ctx.bezierCurveTo(fx - 0.034 * s, y0 + h * 0.45, fx - 0.05 * s, y0, fx, y0 - 0.008 * s);
    ctx.fill();
  };
  solePath(1.12, sole); // the midsole edge
  solePath(0.92, shade(shoeC, -0.35)); // outsole rubber
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; // tread
  for (let i = 0; i < 4; i++) ctx.fillRect(fx - 0.03, y0 + h * (0.5 + i * 0.12), 0.06, 0.008);
}
/**
 * An arm: the elbow swings back and up, close in to the body; the far arm tucks in behind it.
 * @param {Back} B @param {number} side @param {number} back
 */
function backArm({ ctx, look, o, sway, sh, at, tsd }, side, back) {
  const tuck = side === tsd ? 1 - 0.4 * at : 1 + 0.06 * at, skinD = shade(look.skin, -0.1);
  const ex = side * (0.222 + back * 0.025) * tuck + sway, ey = sh + 0.3 - back * 0.11;
  const hx = side * (0.135 - back * 0.025) * tuck + sway, hy = ey + 0.135 - back * 0.06;
  limb(ctx, [side * 0.185 + sway, sh + 0.07, ex, ey], [0.1, 0.07, 0.006], look.skin);
  limb(ctx, [ex, ey, hx, hy], [0.07, 0.054], skinD);
  disc(ctx, o.gloves ? '#222' : skinD, hx, hy, 0.043);
}
/** shorts, with a waistband, the seam between the legs and a little shading @param {Back} B */
function backShorts({ ctx, kit, sway, hipY }) {
  const X = (/** @type {number} */ v) => v + sway;
  fillPath(ctx, kit.shorts, [X(-0.16), hipY - 0.05, X(0.16), hipY - 0.05, X(0.17), hipY + 0.17, X(0.015), hipY + 0.15,
    X(-0.015), hipY + 0.15, X(-0.17), hipY + 0.17]);
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(X(-0.16), hipY - 0.05, 0.32, 0.028);
  ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(X(-0.006), hipY + 0.0, 0.012, 0.15);
  ctx.fillStyle = 'rgba(0,0,0,0.09)'; ctx.fillRect(X(0.07), hipY - 0.02, 0.1, 0.18);
  ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(X(-0.15), hipY - 0.02, 0.06, 0.16);
}
/** shoulders and upper back, then the singlet over them, its pattern, shading and the bib @param {Back} B */
function backSinglet({ ctx, look, kit, o, px, sway, hipY, sh, at, tsd }) {
  const X = (/** @type {number} */ v) => v + sway;
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.moveTo(X(-0.06), sh - 0.045);
  ctx.quadraticCurveTo(X(-0.17), sh - 0.035, X(-0.207), sh + 0.04);
  ctx.quadraticCurveTo(X(-0.228), sh + 0.12, X(-0.19), sh + 0.21);
  ctx.lineTo(X(0.19), sh + 0.21);
  ctx.quadraticCurveTo(X(0.228), sh + 0.12, X(0.207), sh + 0.04);
  ctx.quadraticCurveTo(X(0.17), sh - 0.035, X(0.06), sh - 0.045);
  ctx.closePath(); ctx.fill();
  // the deltoids
  ellipses(ctx, shade(look.skin, 0.08),
      [[X(-0.19), sh + 0.05, 0.022, 0.04, 0.3], [X(0.19), sh + 0.05, 0.022, 0.04, -0.3]]);
  // the singlet: straps over the shoulders, a scooped back and armholes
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
    case 'sash':
      fillPath(ctx, kit.secondary,
          [X(-0.22), top, X(-0.1), top, X(0.24), top + h * 0.85, X(0.24), top + h, X(0.12), top + h]);
      break;
    case 'stripe': ctx.fillRect(X(-0.045), top, 0.09, h); break;
    case 'band': ctx.fillRect(X(-0.3), top + h * 0.3, 0.6, h * 0.18); break;
    case 'yoke': ctx.fillRect(X(-0.3), top, 0.6, h * 0.26); break;
    case 'plain': ctx.fillRect(X(-0.3), hipY - 0.07, 0.6, 0.04); break;
    case 'hoops': break; // not drawn: the vest without the plain one's waistband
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
  // the near flank
  if (at) {
    ctx.fillStyle = shade(kit.primary, -0.3);
    ctx.fillRect(X(-tsd * 0.2) - (tsd > 0 ? 0 : 0.07 * at), top, 0.07 * at, h);
  }
  ctx.restore();
  if (o.bib) {
    ctx.fillStyle = '#f7f7f4';
    ctx.fillRect(X(-0.09), sh + 0.13, 0.18, 0.12);
    ctx.fillStyle = '#222';
    ctx.fillRect(X(-0.06), sh + 0.165, 0.12, 0.05);
  }
}
/**
 * The head from behind: an egg, mostly hair, ears at the sides; then a baton in the right hand.
 * @param {Back} B @param {number[]} head [x, y, rx, ry] @param {number} phase
 */
function backHead(B, [hx, hy, rx, ry], phase) {
  const { ctx, look, o, px, sn, sway, sh } = B;
  const hair = look.hair, st = look.hairStyle, swing = Math.sin(phase * 2) * 0.03;
  if (st === 'long') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(hx - rx * 0.95, hy);
    ctx.lineTo(hx + rx * 0.95, hy);
    ctx.lineTo(hx + rx * 0.88 + swing, hy + ry * 1.75);
    ctx.quadraticCurveTo(hx + swing, hy + ry * 1.95, hx - rx * 0.88 + swing, hy + ry * 1.75); ctx.fill();
  }
  ellipses(ctx, look.skin,
      [[hx - rx * 0.97, hy + ry * 0.12, rx * 0.2, ry * 0.28, 0.15],
          [hx + rx * 0.97, hy + ry * 0.12, rx * 0.2, ry * 0.28, -0.15]]);
  if (st === 'long') ellipses(ctx, look.skin, [[hx, hy + ry * 0.2, rx * 0.8, ry * 0.75]]);
  // the hairline sits low at the back of the head: hair covers all but the nape, in shadow
  ctx.fillStyle = st === 'buzz' ? mix(hair, look.skin, 0.22) : hair;
  ctx.beginPath();
  ctx.moveTo(hx, hy - ry);
  ctx.bezierCurveTo(hx + rx * 1.3, hy - ry, hx + rx * 1.1, hy + ry * 0.75, hx, hy + ry);
  ctx.bezierCurveTo(hx - rx * 1.1, hy + ry * 0.75, hx - rx * 1.3, hy - ry, hx, hy - ry); ctx.closePath(); ctx.fill();
  if (st !== 'long') ellipses(ctx, shade(look.skin, -0.1),
      [[hx, hy + ry * (st === 'buzz' ? 0.8 : 0.88), rx * 0.58, ry * (st === 'buzz' ? 0.26 : 0.18)]]);
  if (px > 30) {
    ellipses(ctx, 'rgba(255,255,255,0.1)', [[hx - rx * 0.35, hy - ry * 0.45, rx * 0.35, ry * 0.25, -0.4]]);
    ellipses(ctx, 'rgba(0,0,0,0.12)', [[hx + rx * 0.5, hy - ry * 0.05, rx * 0.36, ry * 0.7]]);
  }
  backHair(B, [hx, hy, rx, ry], swing);
  if (!o.baton) return;
  // a relay baton in the right hand, swinging by the hip
  const back = Math.max(0, sn), bx = 0.205 + sway + back * 0.02, by = sh + 0.43 - back * 0.16;
  ctx.lineCap = 'butt';
  strokePath(ctx, o.baton, 0.05, [bx - 0.01, by - 0.08, bx + 0.025, by + 0.1]);
  disc(ctx, look.skin, bx, by - 0.01, 0.04); // the fist round it
}
/**
 * The hair over the head from behind, a headband, a cheek when turned, a ponytail, braid or bun.
 * @param {Back} B @param {number[]} head [x, y, rx, ry] @param {number} swing
 */
function backHair({ ctx, look, kit, o, at, tsd }, [hx, hy, rx, ry], swing) {
  const hair = look.hair, st = look.hairStyle;
  ctx.fillStyle = hair;
  if (st === 'cap') {
    ctx.fillStyle = kit.secondary;
    ctx.beginPath();
    ctx.ellipse(hx, hy - ry * 0.12, rx * 1.08, ry * 0.95, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(hx + rx * 1.08, hy + ry * 0.15); ctx.lineTo(hx - rx * 1.08, hy + ry * 0.15); ctx.fill();
    ctx.fillStyle = shade(kit.secondary, -0.3); ctx.fillRect(hx - rx * 0.3, hy + ry * 0.05, rx * 0.6, ry * 0.13);
  } else if (st === 'curly') {
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (0.9 + i * 0.172);
      disc(ctx, hair, hx + Math.cos(a) * rx * 0.95, hy - ry * 0.1 + Math.sin(a) * ry * 0.9, rx * 0.36);
    }
  } else if (st !== 'buzz') {
    // a fuller silhouette than the skull, with a couple of strands for texture
    ellipses(ctx, hair, [[hx, hy - ry * 0.12, rx * 1.06, ry * 0.95, 0, Math.PI * 0.98, Math.PI * 2.02]]);
    ctx.strokeStyle = shade(hair, -0.3); ctx.lineWidth = 0.008;
    ctx.beginPath();
    ctx.moveTo(hx - rx * 0.4, hy - ry * 0.9);
    ctx.quadraticCurveTo(hx - rx * 0.55, hy, hx - rx * 0.35, hy + ry * 0.45);
    ctx.moveTo(hx + rx * 0.3, hy - ry * 0.9);
    ctx.quadraticCurveTo(hx + rx * 0.5, hy, hx + rx * 0.4, hy + ry * 0.4);
    ctx.stroke();
  }
  if (o.headband && st !== 'cap') {
    ctx.strokeStyle = kit.secondary; ctx.lineWidth = ry * 0.24;
    ctx.beginPath(); ctx.ellipse(hx, hy - ry * 0.22, rx * 1.02, ry * 0.32, 0, 0, Math.PI); ctx.stroke();
  }
  if (at) {
    // turned: a cheek, and the tip of the nose when turned well round
    ellipses(ctx, look.skin, [[hx + tsd * rx * 0.9, hy + ry * 0.28, rx * 0.24 * at, ry * 0.5]]);
    if (at > 0.7) ellipses(ctx, look.skin, [[hx + tsd * rx * 1.12, hy + ry * 0.22, rx * 0.13, ry * 0.12]]);
  }
  if (st === 'pony') {
    ellipses(ctx, hair, [[hx + swing, hy + ry * 1.25, rx * 0.32, ry * 0.8, swing * 3]]);
    ctx.fillStyle = kit.secondary; ctx.fillRect(hx - rx * 0.2 + swing * 0.3, hy + ry * 0.4, rx * 0.4, ry * 0.15);
  }
  if (st === 'braid') for (let i = 0; i < 5; i++) ellipses(ctx, hair,
      [[hx + swing * (i / 4), hy + ry * (0.8 + i * 0.37), rx * 0.22, ry * 0.23]]);
  if (st === 'bun') disc(ctx, hair, hx, hy - ry * 0.5, rx * 0.5);
}
