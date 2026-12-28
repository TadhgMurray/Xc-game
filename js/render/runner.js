// People drawn in meters: the articulated runner side-on (facing +x, y up), the runner from
// behind for the chase camera (y down), and spectators side-on and facing the camera.
// The gait is a leg's bends as measured on runners (gait.js); arms counter-swing. Hip height comes from the leg that is down, and
// from an arc between landings, so the body rises and falls.

import { shade, clamp, mix } from '../util.js';
import { RACE, bendAt, downFor, gaitOf, through } from './gait.js';
import { TAU, fillPath, strokePath, ellipses, disc, limb, roundRect } from './sceneryShared.js';

export { roundRect };
export { drawSpectator, drawSpectatorFront } from './spectators.js';

/** @typedef {import('./sceneryShared.js').Look} Look */
/** @typedef {Omit<Look, 'gait' | 'arm'>} FigureLook what the figure is drawn from (the stride is in the pose) */
/** @typedef {import('./sceneryShared.js').Kit} Kit */
/** @typedef {import('./sceneryShared.js').KitStyle} KitStyle */
/** @typedef {import('./sceneryShared.js').TeamLook} TeamLook */
/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {import('./clothes.js').Wear} Wear */
/** @typedef {{ kx: number, ky: number, ax: number, ay: number, fx: number, fy: number, drop: number }} Leg */
/** @typedef {{ ex: number, ey: number, hx: number, hy: number, sa: number, ef: number }} Arm */
/**
 * A pose in meters relative to the ground point under the hip; legs[0] and arms[1] are the near ones.
 * @typedef {{ k: number, hipY: number, legs: Leg[], arms: Arm[], sx: number, sy: number,
 *   lean: number, headTilt: number, torso: number }} Pose
 */
/**
 * @typedef {{ height: number, gait: number, arm?: number, intensity: number, run?: number, lean: number,
 *   bonk?: boolean, walk?: boolean }} PoseOpts run: gait.js gaitOf, where it is known better than from the intensity
 */
/**
 * px (the pixel style): meters per pixel; head: head size; baton: its color.
 * @typedef {{ px?: number, wear?: Wear | null, phase?: number, noBib?: boolean, baton?: string | null,
 *   head?: number, headband?: boolean }} FigureOpts
 */
/**
 * turn (-1 to 1): a three-quarter view; hurdle: how far over a barrier.
 * @typedef {{ turn?: number, bonk?: boolean, hurdle?: number, wear?: Wear | null, bib?: boolean,
 *   head?: number, baton?: string | null, headband?: boolean, px?: number, run?: number }} BackOpts run: gait.js gaitOf (a race: not given)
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

/** a walker's leg @param {number} p its phase @param {number} k @param {number} gait @returns {Leg} */
function walkLeg(p, k, gait) {
  const thigh = 0.45 * k, shin = 0.46 * k, a1 = 0.18 * gait * Math.sin(p) + 0.06, swing = Math.max(0, Math.cos(p + 0.9)), a2 = a1 - 0.2 - 0.5 * swing * swing;
  const kx = Math.sin(a1) * thigh, ky = -Math.cos(a1) * thigh, ax = kx + Math.sin(a2) * shin, ay = ky - Math.cos(a2) * shin;
  const fa = a2 + Math.PI / 2 - 0.15 - 0.6 * swing;
  return { kx, ky, ax, ay, fx: ax + Math.sin(fa) * 0.24 * k, fy: ay - Math.cos(fa) * 0.24 * k, drop: -ay };
}
/** feet never go through the ground: a foot that would is laid along it, toe down @param {Leg[]} legs @param {number} hipY @param {number} k */
function grounded(legs, hipY, k) {
  const fl = 0.24 * k, floor = -hipY + 0.02;
  for (const L of legs) {
    if (L.fy >= floor) continue;
    const dy = clamp(floor - L.ay, -fl, fl);
    L.fx = L.ax + Math.sqrt(Math.max(0, fl * fl - dy * dy)); L.fy = L.ay + dy;
  }
  return { legs, hipY };
}
/** how high the hip is over the ground a leg stands on: on its whole foot, or on its toe @param {Leg} L @param {number} k */
const over = (L, k) => Math.max(0.07 * k - L.ay, 0.05 * k - L.fy);
/** @param {number} phase @param {number} k @param {number} gait */
function walkLegs(phase, k, gait) {
  const legs = [walkLeg(phase, k, gait), walkLeg(phase + Math.PI, k, gait)];
  return grounded(legs, Math.max(legs[0].drop, legs[1].drop) + 0.07, k);
}
/**
 * A runner's legs so far through a stride (gait.js), and how high the hip is: over the foot that is down, and between two landings on a
 * low arc from where the one pushed off to where the other comes down.
 * @param {number} phase @param {number} k @param {number} g gait.js gaitOf @param {number} [wide] how long this one's stride is (1: as measured) @returns {{ legs: Leg[], hipY: number }}
 */
export function runLegs(phase, k, g, wide = 1) {
  const own = 1 + (wide - 1) * clamp(2 - g, 0, 1); // (all alike in a sprint, or the longest would step out of their sprites)
  const leg = (/** @type {number} */ u) => {
    const b = bendAt(u, g), a1 = b.thigh * own, a2 = a1 - b.knee, f = a2 + b.ankle;
    const kx = Math.sin(a1) * 0.45 * k, ky = -Math.cos(a1) * 0.45 * k, ax = kx + Math.sin(a2) * 0.46 * k, ay = ky - Math.cos(a2) * 0.46 * k;
    return { kx, ky, ax, ay, fx: ax + Math.cos(f) * 0.24 * k, fy: ay + Math.sin(f) * 0.24 * k, drop: -ay };
  };
  const u = through(phase), legs = [leg(u), leg((u + 0.5) % 1)], half = u % 0.5, down = downFor(g);
  let hipY;
  if (half < down) hipY = over(legs[u < 0.5 ? 0 : 1], k);
  else {
    const t = (half - down) / (0.5 - down), a = over(leg(down), k), b = over(leg(0), k);
    hipY = a + (b - a) * t + 4 * t * (1 - t) * (0.015 + 0.02 * g) * k;
  }
  return grounded(legs, hipY, k);
}

/** @param {number} phase @param {PoseOpts} o @returns {Pose} */
export function computePose(phase, o) {
  const k = o.height / 1.75;
  const torso = 0.5 * k, upper = 0.29 * k, fore = 0.27 * k, walk = !!o.walk, g = o.run ?? gaitOf(o.intensity);
  const { legs, hipY } = walk ? walkLegs(phase, k, o.gait) : runLegs(phase, k, g, o.gait);
  const lean = o.lean;
  // arms (from the shoulder): sa the upper arm from straight down (+ forward), ef the forearm's bend past it, about square. Each
  // goes forward as the leg on its side goes back, wider the harder they run; the elbow opens at the back and closes in front.
  const amp = (walk ? 0.22 : 0.42 + 0.17 * g + 0.07 * g * g) * (o.arm ?? 1) * (o.bonk ? 1.3 : 1);
  const arms = [phase + Math.PI, phase].map((p) => {
    const s = Math.sin(p + (walk ? -Math.PI / 8 : -0.97));
    const sa = -0.22 - amp * s + lean * 0.5;
    const ef = 1.6 - (0.2 + 0.1 * g) * s + (o.bonk ? 0.25 : 0);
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
  const d = 0.05 * k, b = 0.012 * k, L = pose.lean;
  return { x: pose.sx - Math.sin(L) * d - Math.cos(L) * b, y: pose.hipY + pose.sy - Math.cos(L) * d + Math.sin(L) * b };
}

/**
 * What the side-on figure's parts share: k the drawing scale, u meters per pixel (0 off the
 * pixel style), S the shoulder.
 * @typedef {{ ctx: CanvasRenderingContext2D, pose: Pose, look: FigureLook, kit: Kit, opts: FigureOpts,
 *   k: number, u: number, S: { x: number, y: number } }} Fig
 */

/** @param {Fig} F @param {Leg} L @param {boolean} far */
function figureLeg({ ctx, pose: { hipY }, look, kit, opts, k, u }, L, far) {
  const W = opts.wear, skin = W?.tights ?? look.skin, sk = far ? shade(skin, -0.28) : skin, sock = W?.tights ?? look.sock;
  const Kx = L.kx, Ky = hipY + L.ky, Ax = L.ax, Ay = hipY + L.ay;
  /** @param {number} t */
  const down = (t) => [Kx + (Ax - Kx) * t, Ky + (Ay - Ky) * t];
  const [cx, cy] = down(0.35), [sx0, sy0] = down(0.84);
  limb(ctx, [L.kx * 0.15, hipY + L.ky * 0.15, Kx, Ky], [0.15 * k, 0.095 * k, 0.006 * k], sk); // thigh
  limb(ctx, [Kx, Ky, cx, cy], [0.095 * k, 0.1 * k, 0.006 * k], sk); // the calf swells behind the upper third
  limb(ctx, [cx, cy, Ax, Ay], [0.1 * k, 0.058 * k], sk);
  limb(ctx, [sx0, sy0, Ax, Ay], [0.066 * k, 0.062 * k], far ? shade(sock, -0.2) : sock);
  if (W?.oil && !far && !W.tights) shine(ctx, look.skin, u, [L.kx * 0.6 + 0.02 * k, hipY + L.ky * 0.6, Kx + 0.02 * k, Ky], [Kx + (cx - Kx) * 0.4 + 0.012 * k, Ky + (cy - Ky) * 0.4, cx + 0.012 * k, cy]);
  shoe(ctx, [Ax, Ay, L.fx, hipY + L.fy], k, far ? [shade(look.shoe, -0.25), '#c9c6bd'] : [look.shoe, '#f4f2ea']);
  // shorts leg: wide at the seat, a square hem across the thigh
  const hx = L.kx * 0.4, hy = hipY + L.ky * 0.4;
  quad(ctx, [-L.kx * 0.05, hipY + 0.02 - L.ky * 0.05, hx, hy], [0.215 * k, 0.165 * k],
      far ? shade(kit.shorts, -0.2) : kit.shorts);
  if (!u || far) return;
  // the pixel style: a trim in the second uniform color around the hem
  const dx = hx + L.kx * 0.05, dy = hy - hipY - 0.02 + L.ky * 0.05, dl = Math.hypot(dx, dy) || 1;
  const t = Math.max(0.022, u * 0.9);
  quad(ctx, [hx - (dx / dl) * t, hy - (dy / dl) * t, hx, hy], [0.17 * k, 0.17 * k], kit.secondary);
}

/**
 * An arm: upper arm, forearm and a loose fist, the far one a shade darker, with the singlet's
 * strap over the shoulder.
 * @param {Fig} F @param {Arm} A @param {boolean} far
 */
function figureArm({ ctx, look, kit, opts, k, u, S }, A, far) {
  const W = opts.wear, bare = far ? shade(look.skin, -0.28) : look.skin, dark = (/** @type {string} */ c) => (far ? shade(c, -0.25) : c), sk = W?.under ? dark(W.under) : bare;
  const Ex = S.x + A.ex, Ey = S.y + A.ey, Hx = S.x + A.hx, Hy = S.y + A.hy;
  limb(ctx, [S.x, S.y, Ex, Ey], [0.09 * k, 0.065 * k, 0.004 * k], sk);
  limb(ctx, [Ex, Ey, Hx, Hy], [0.065 * k, 0.05 * k], sk);
  if (W?.sleeves) { // (from the middle of the upper arm to the wrist)
    const col = dark(W.sleeves);
    limb(ctx, [S.x + A.ex * 0.55, S.y + A.ey * 0.55, Ex, Ey], [0.082 * k, 0.07 * k], col); limb(ctx, [Ex, Ey, Hx, Hy], [0.07 * k, 0.054 * k], col);
  } else if (W?.oil && !far && !W.under) shine(ctx, look.skin, u, [S.x + A.ex * 0.4, S.y + A.ey * 0.4, Ex, Ey], [Ex + (Hx - Ex) * 0.25, Ey + (Hy - Ey) * 0.25 + 0.01 * k, Ex + (Hx - Ex) * 0.7, Ey + (Hy - Ey) * 0.7 + 0.01 * k]);
  const glove = far ? '#2a2a2a' : '#3b3b3b';
  ellipses(ctx, W?.gloves ? glove : bare, [[Hx + (Hx - Ex) * 0.12, Hy + (Hy - Ey) * 0.12, 0.042 * k, 0.034 * k, Math.atan2(Hy - Ey, Hx - Ex)]]);
  strokePath(ctx, far ? shade(kit.primary, -0.25) : kit.primary, 0.1 * k, [S.x, S.y, S.x + A.ex * 0.18, S.y + A.ey * 0.18]);
}

/** The singlet with its uniform pattern, the shading and the bib; then the shorts' seat. @param {Fig} F */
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
    case 'plain': case 'hoops': break; // hoops are not drawn: a plain singlet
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
 * The side-on runner. ctx is pre-transformed so that 1 unit = 1 meter, origin at the ground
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
  if (opts.wear?.under) strokePath(ctx, opts.wear.under, 0.095 * k, [sx, hipY + sy - 0.02 * k, sx + (hx - sx) * 0.22, hipY + sy + (hy - hipY - sy) * 0.22]);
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
      cap(look.hair, [-0.06, 0.02, 1.02, Math.PI * 0.72, Math.PI * 1.16]); // the hair at the back, under it and out of its gap
      sideCap(ctx, [x, y, r], kit.secondary, look.hair, capTurned(look));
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
  if (opts.wear?.eyes) { sideGlasses(ctx, [x, y, r], opts.wear.eyes, opts.px ?? 0); if (opts.wear.eyes === 'sun') return; }
  if (opts.wear?.oil) ellipses(ctx, shade(look.skin, 0.4), [[x + r * 0.42, y - r * 0.42, Math.max(r * 0.16, (opts.px ?? 0) * 0.55), Math.max(r * 0.14, (opts.px ?? 0) * 0.5)]]);
  if (!opts.px) return;
  // the pixel style: an eye, at least a pixel
  const e = Math.max(r * 0.13, opts.px * 0.55);
  ctx.fillStyle = shade(look.skin, -0.7); ctx.fillRect(x + r * 0.52 - e, y + r * 0.02 - e, e * 2, e * 2);
}

/** oil on bare skin: a narrow light down each limb, a pixel wide at least @param {CanvasRenderingContext2D} ctx @param {string} skin @param {number} u meters a pixel @param {...Seg} L */
function shine(ctx, skin, u, ...L) { const w = Math.max(0.026, u * 0.8); for (const s of L) limb(ctx, s, [w, w * 0.8], shade(skin, 0.42)); }
/** Whether this runner has the cap on back to front, as about one in three do: always the same for the same runner. @param {{ height: number }} look */
export const capTurned = (look) => Math.floor(look.height * 9973) % 3 === 0;
/** A running cap from the side: a crown that stands up in front, one seam, the button, and a long flat peak a little down; turned, the peak is over the neck.
 * @param {CanvasRenderingContext2D} ctx @param {number[]} at [x, y, r], y up @param {string} col @param {string} hair @param {boolean} back */
function sideCap(ctx, [x, y, r], col, hair, back) {
  const f = back ? -1 : 1, X = (/** @type {number} */ a) => x + r * (a * f - (back ? 0.06 : 0)), Y = (/** @type {number} */ b) => y + r * b, dark = shade(col, -0.32);
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(X(1.02), Y(0.24)); // (the front panel: nearly upright)
  ctx.bezierCurveTo(X(1.04), Y(0.86), X(0.82), Y(1.16), X(0.12), Y(1.2)); ctx.bezierCurveTo(X(-0.62), Y(1.2), X(-1.06), Y(0.86), X(-1.08), Y(0.24)); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(col, -0.1); ctx.beginPath(); ctx.moveTo(X(-0.12), Y(1.2)); ctx.bezierCurveTo(X(-0.68), Y(1.16), X(-1.06), Y(0.86), X(-1.08), Y(0.24)); // (the back of it, away from the light)
  ctx.lineTo(X(-0.3), Y(0.24)); ctx.quadraticCurveTo(X(-0.36), Y(0.8), X(-0.12), Y(1.2)); ctx.fill();
  ellipses(ctx, dark, [[X(0.05), Y(1.2), r * 0.14, r * 0.08]]); // the button
  ellipses(ctx, back ? hair : shade(hair, -0.1), [[X(-0.9), Y(0.34), r * 0.15, r * 0.2]]); // the gap over the strap
  fillPath(ctx, dark, [X(-1.12), Y(0.14), X(1.02), Y(0.14), X(1.02), Y(0.28), X(-1.12), Y(0.28)]); // the band
  fillPath(ctx, shade(col, back ? -0.14 : 0.06), [X(0.72), Y(0.36), X(1.06), Y(0.36), X(1.98), Y(0.1), X(2.04), Y(0), X(0.72), Y(0.2)]); // the peak
  fillPath(ctx, shade(col, -0.5), [X(0.8), Y(0.2), X(2.04), Y(0), X(1.94), Y(-0.06), X(0.9), Y(0.08)]); // (its underside)
}
/** Glasses from the side: a lens and the arm back to the ear. @param {CanvasRenderingContext2D} ctx @param {number[]} at [x, y, r], y up @param {'clear' | 'sun'} kind @param {number} px meters a pixel */
function sideGlasses(ctx, [x, y, r], kind, px) {
  const t = Math.max(r * 0.12, px * 0.9), h = Math.max(r * 0.42, px * 1.6), top = y + r * 0.26;
  ctx.fillStyle = '#1d1f26'; ctx.fillRect(x - r * 0.2, top - t, r * 1.05, t);
  if (kind === 'sun') { ctx.fillRect(x + r * 0.36, top - h, r * 0.62, h); ctx.fillStyle = '#5b6c8c'; ctx.fillRect(x + r * 0.66, top - t * 1.6, Math.max(r * 0.18, px * 0.9), t * 0.9); return; }
  ctx.fillStyle = '#d3e2ea'; ctx.fillRect(x + r * 0.36, top - h - t * 0.4, r * 0.6, h - t * 0.6);
}
/**
 * What the runner from behind shares: px the size in pixels a meter, the bob and sway of the
 * stride, the hip and shoulder heights, and the three-quarter turn (at its size, tsd its side).
 * @typedef {{ ctx: CanvasRenderingContext2D, look: Look, kit: Kit, o: BackOpts, px: number,
 *   sn: number, sway: number, hipY: number, sh: number, at: number, tsd: number }} Back
 */
/** a leg from behind: hip, knee and ankle, how far the toe hangs under the ankle (tip: 1, the sole all to us), how far on the ankle is (z)
 * @typedef {{ hx: number, kneeY: number, kx: number, ax: number, ay: number, tip: number, z: number, side: number }} BackLeg */

/** which way a runner from behind is drawn turned (-1, 0, 1; 2 either way: right across the picture, from the side): ang how far they face to the left of the lens's line (radians: less than 0, to its right), k their
 * size (CSS pixels a meter); too small to tell, none @param {number} ang @param {number} k */
export const turnOf = (ang, k) => (k < 24 ? 0 : Math.abs(ang) < 0.8 ? Math.round(clamp(-ang / 0.45, -1, 1)) + 0 : -2 * Math.sign(ang));

/**
 * Runner seen from behind, for the chase camera. x, y = point on the ground between the feet;
 * s = pixels per meter. Drawn in meters with y pointing down.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} s
 * @param {number} phase @param {Look} look @param {Kit} kit @param {BackOpts} [o]
 */
// eslint-disable-next-line max-params -- the call shape chase.js uses
export function drawRunnerBack(ctx, x, y, s, phase, look, kit, o = {}) {
  const px = s * ((look.height || 1.75) / 1.75);
  if (px < 9) { backBlocks(ctx, [x, y, px, phase], o.wear?.tights ? { ...look, skin: o.wear.tights } : look, kit); return; }
  ctx.save();
  if (Math.abs(o.turn ?? 0) === 2) { // (across the picture: the figure of the side view, facing the way they run)
    ctx.translate(x, y); ctx.scale(s * Math.sign(o.turn ?? 1), -s);
    const run = o.run ?? (o.bonk ? 0.2 : RACE);
    drawRunnerFigure(ctx, computePose(phase, { height: look.height, gait: look.gait, arm: look.arm ?? 1, intensity: 1, run, lean: 0.14, bonk: o.bonk }), look, kit,
        { wear: o.wear, phase, noBib: s < 14, baton: o.baton, head: o.head ?? 1, px: o.px ?? 1 / s, headband: o.headband });
    ctx.restore(); return;
  }
  ctx.translate(x, y); ctx.scale(px, px);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // o.turn: the runner heading off to the right of the camera (positive) or the left. The body
  // narrows, the far arm tucks in behind it, the near flank shows and the head shows a cheek.
  const tn = o.turn ?? 0, at = Math.abs(tn);
  ctx.save(); ctx.scale(1 - 0.14 * at, 1);
  // (the same stride as from the side; the weight goes over to the foot that is down)
  const run = runLegs(phase, 1, o.run ?? (o.bonk ? 0.2 : RACE)), hipY = -run.hipY + (o.bonk ? 0.02 : 0), sn = Math.sin(phase - 0.97);
  /** @type {Back} */
  const B = { ctx, look, kit, o, px, sn, sway: Math.sin(phase - 2.57) * 0.022, hipY, sh: hipY - 0.49, at, tsd: Math.sign(tn) };
  const [on, off] = backLegs(B, run.legs), behind = off.z < -0.12;
  backThigh(B, on); backLower(B, on); backThigh(B, off);
  if (!behind) backLower(B, off);
  backArm(B, -1, Math.max(0, -sn)); backArm(B, 1, Math.max(0, sn));
  backShorts(B);
  if (behind) backLower(B, off); // the heel coming up is nearer the camera than the shorts
  const hx = B.sway * 0.6 - tn * 0.012, hy = B.sh - 0.195;
  limb(ctx, [hx, B.sh + 0.02, hx, hy + 0.06], [0.122, 0.108], shade(look.skin, -0.1)); // the neck, in the head's shadow
  if (o.wear?.under) limb(ctx, [hx, B.sh + 0.02, hx, B.sh - 0.05], [0.14, 0.128], shade(o.wear.under, -0.12));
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
  const bob = Math.abs(Math.sin(phase - 0.6)) * 0.03;
  ctx.fillStyle = kit.shorts; ctx.fillRect(x - 0.14 * px, y - (0.98 + bob) * px, 0.28 * px, 0.2 * px);
  ctx.fillStyle = kit.primary; ctx.fillRect(x - 0.17 * px, y - (1.45 + bob) * px, 0.34 * px, 0.5 * px);
  ctx.fillStyle = look.skin;
  ctx.fillRect(x - 0.12 * px, y - (0.8 + bob) * px, 0.08 * px, (0.8 - Math.max(0, Math.sin(phase - 2.57)) * 0.35) * px);
  ctx.fillRect(x + 0.04 * px, y - (0.8 + bob) * px, 0.08 * px, (0.8 - Math.max(0, -Math.sin(phase - 2.57)) * 0.35) * px);
  ctx.fillStyle = look.hairStyle === 'cap' ? kit.secondary : look.hair; ctx.fillRect(x - 0.1 * px, y - (1.72 + bob) * px, 0.2 * px, 0.22 * px);
}

/** how much higher a meter farther on is seen, from behind and a little above */
const FAR_UP = 0.08;
/**
 * The legs from behind, [the one farther on, the other]: the side view's own, seen end on, so a knee driven forward shows its thigh
 * short and a heel coming up behind shows its sole. Over a barrier the lead leg reaches away and the trail leg's knee comes around and
 * out to the side, the foot tucked up behind it.
 * @param {Back} B @param {Leg[]} legs runLegs @returns {BackLeg[]}
 */
function backLegs({ sway, hipY, o }, legs) {
  const b = o.hurdle ?? 0;
  const G = legs.map((l, i) => {
    const side = i ? -1 : 1;
    /** @type {BackLeg} */
    const g = { hx: side * 0.075 + sway, kneeY: hipY - l.ky - l.kx * FAR_UP, kx: side * 0.082 + sway * 0.6, ax: side * (0.072 - 0.02 * clamp(-l.ax * 2, 0, 1)) + sway * 0.3,
      ay: hipY - l.ay - l.ax * FAR_UP, tip: (l.ay - l.fy) / 0.24, z: l.ax, side };
    if (!b) return g;
    const to = i ? { kx: g.kx, kneeY: hipY + 0.31, ax: g.ax, ay: hipY + 0.18, tip: 0.85, z: 0.4 } : { kx: 0.3, kneeY: hipY + 0.17, ax: 0.38, ay: hipY + 0.18, tip: 0.4, z: -0.4 };
    for (const q of /** @type {(keyof typeof to)[]} */ (Object.keys(to))) g[q] += (to[q] - g[q]) * b;
    return g;
  });
  return G[0].z > G[1].z ? G : [G[1], G[0]];
}
/** @param {Back} B @param {BackLeg} g */
function backThigh({ ctx, look, o, px, hipY }, g) {
  limb(ctx, [g.hx, hipY + 0.06, g.kx, g.kneeY], [0.155, 0.1, 0.008], o.wear?.tights ?? look.skin);
  if (o.wear?.oil && !o.wear.tights && g.kneeY - hipY > 0.25) shine(ctx, look.skin, 1 / px, [g.kx - 0.022, hipY + (g.kneeY - hipY) * 0.62, g.kx - 0.018, g.kneeY - 0.03]);
}
/** the calf, sock and shoe @param {Back} B @param {BackLeg} g */
function backLower({ ctx, look, kit, o, px }, { kx, kneeY, ax: fx, ay, tip, side }) {
  const leg = o.wear?.tights ?? look.skin;
  const cy = kneeY + (ay - kneeY) * 0.35, cxx = kx + (fx - kx) * 0.35;
  limb(ctx, [kx, kneeY, cxx, cy], [0.1, 0.112, 0.006], leg);
  limb(ctx, [cxx, cy, fx, ay], [0.112, 0.062], leg);
  if (ay - kneeY > 0.25 && px > 36) {
    // calf definition: a shadow down the inner head, light on the outer one, the crease behind the knee
    const ix = -side * 0.026, ox = side * 0.03;
    limb(ctx, [kx + ix * 0.7, kneeY + 0.05, cxx + ix, cy + 0.1], [0.045, 0.02], shade(leg, -0.07));
    limb(ctx, [kx + ox * 0.7, kneeY + 0.06, cxx + ox, cy + 0.05], [0.03, 0.014], shade(leg, 0.05));
    ctx.strokeStyle = shade(leg, -0.16); ctx.lineWidth = 0.008;
    ctx.beginPath();
    ctx.moveTo(kx - 0.03, kneeY - 0.005);
    ctx.quadraticCurveTo(kx, kneeY + 0.012, kx + 0.03, kneeY - 0.005);
    ctx.stroke();
  }
  if (o.wear?.oil && !o.wear.tights && ay - kneeY > 0.2) shine(ctx, look.skin, 1 / px, [kx + (fx - kx) * 0.15 - 0.022, kneeY + (ay - kneeY) * 0.16, cxx - 0.024, cy + 0.06]);
  const dl = Math.hypot(fx - kx, ay - kneeY) || 1, sk = 0.045; // sock: a short band at the ankle, along the shin
  limb(ctx, [fx - ((fx - kx) / dl) * sk, ay - ((ay - kneeY) / dl) * sk, fx, ay], [0.07, 0.068], o.wear?.tights ?? (look.sock || '#ffffff'));
  const sole = kit.shorts === '#ffffff' ? '#dddddd' : '#f1f1ec', shoeC = look.shoe || '#ff5a36';
  if (tip < 0.5) {
    // heel counter of a planted (or just-lifting) shoe
    ellipses(ctx, shoeC, [[fx, ay + 0.03, 0.062, 0.046]]);
    if (tip > 0.3) ellipses(ctx, sole, [[fx, ay + 0.05, 0.052, 0.018]]);
    return;
  }
  // sole toward the camera: heel at the ankle, toes hanging below it
  const h = 0.04 + tip * 0.17, y0 = ay - 0.01;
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
function backArm({ ctx, look, o, px, sway, sh, at, tsd }, side, back) {
  const tuck = side === tsd ? 1 - 0.4 * at : 1 + 0.06 * at, skinD = shade(look.skin, -0.1);
  const ex = side * (0.222 + back * 0.025) * tuck + sway, ey = sh + 0.3 - back * 0.11;
  const hx = side * (0.135 - back * 0.025) * tuck + sway, hy = ey + 0.135 - back * 0.06;
  limb(ctx, [side * 0.185 + sway, sh + 0.07, ex, ey], [0.1, 0.07, 0.006], o.wear?.under ?? look.skin);
  limb(ctx, [ex, ey, hx, hy], [0.07, 0.054], o.wear?.under ? shade(o.wear.under, -0.1) : skinD);
  if (o.wear?.sleeves) {
    const x0 = side * 0.185 + sway;
    limb(ctx, [x0 + (ex - x0) * 0.6, sh + 0.07 + (ey - sh - 0.07) * 0.6, ex, ey], [0.09, 0.076], o.wear.sleeves); limb(ctx, [ex, ey, hx, hy], [0.076, 0.058], shade(o.wear.sleeves, -0.1));
  } else if (o.wear?.oil && !o.wear.under) shine(ctx, look.skin, 1 / px, [side * 0.195 + sway - 0.012, sh + 0.1, ex - 0.012, ey - 0.05]);
  disc(ctx, o.wear?.gloves ? '#222' : skinD, hx, hy, 0.043);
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
  const skin = o.wear?.under ?? look.skin;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(X(-0.06), sh - 0.045);
  ctx.quadraticCurveTo(X(-0.17), sh - 0.035, X(-0.207), sh + 0.04);
  ctx.quadraticCurveTo(X(-0.228), sh + 0.12, X(-0.19), sh + 0.21);
  ctx.lineTo(X(0.19), sh + 0.21);
  ctx.quadraticCurveTo(X(0.228), sh + 0.12, X(0.207), sh + 0.04);
  ctx.quadraticCurveTo(X(0.17), sh - 0.035, X(0.06), sh - 0.045);
  ctx.closePath(); ctx.fill();
  // the deltoids
  ellipses(ctx, shade(skin, o.wear?.oil && !o.wear.under ? 0.42 : 0.08),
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
    case 'hoops': break; // not drawn: the singlet without the plain one's waistband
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
  disc(ctx, look.skin, bx, by - 0.01, 0.04); // the fist around it
}
/** The same cap from behind: the crown with its button, the small gap and the strap across it with the hair under; turned back to front, the peak down over the neck.
 * @param {CanvasRenderingContext2D} ctx @param {number[]} head [x, y, rx, ry], y down @param {string} col @param {string} hair @param {number} turn @param {number} px @param {boolean} back */
// eslint-disable-next-line max-params
function backCap(ctx, [hx, hy, rx, ry], col, hair, turn, px, back) {
  const X = (/** @type {number} */ a) => hx + rx * a, Y = (/** @type {number} */ b) => hy + ry * b, dark = shade(col, -0.32), low = -0.12;
  if (turn && !back) { // (the peak, past the head as it turns)
    const d = Math.sign(turn), tip = 1.1 + Math.min(0.8, Math.abs(turn) * 1.2);
    fillPath(ctx, shade(col, -0.5), [X(d * 0.8), Y(-0.16), X(d * tip), Y(0.08), X(d * (tip - 0.08)), Y(0.17), X(d * 0.8), Y(0.02)]);
    fillPath(ctx, shade(col, 0.06), [X(d * 0.8), Y(-0.32), X(d * 1.12), Y(-0.26), X(d * (tip + 0.04)), Y(0), X(d * tip), Y(0.09), X(d * 0.8), Y(-0.12)]);
  }
  const crown = () => { ctx.beginPath(); ctx.moveTo(X(-1.07), Y(low)); ctx.bezierCurveTo(X(-1.1), Y(-0.86), X(-0.82), Y(-1.16), X(0), Y(-1.18));
    ctx.bezierCurveTo(X(0.82), Y(-1.16), X(1.1), Y(-0.86), X(1.07), Y(low)); ctx.closePath(); };
  ctx.fillStyle = col; crown(); ctx.fill();
  ctx.fillStyle = shade(col, -0.13); ctx.beginPath(); ctx.moveTo(X(0.3), Y(-1.16)); ctx.bezierCurveTo(X(0.86), Y(-1.08), X(1.1), Y(-0.8), X(1.07), Y(low)); ctx.lineTo(X(0.62), Y(low)); ctx.quadraticCurveTo(X(0.72), Y(-0.8), X(0.3), Y(-1.16)); ctx.fill(); // (its shaded side)
  ellipses(ctx, dark, [[X(0), Y(-1.18), rx * 0.15, ry * 0.07]]); // the button
  const band = Math.max(ry * 0.13, 1.1 / px);
  if (back) {
    ctx.fillStyle = dark; ctx.fillRect(X(-1.07), Y(low) - band, rx * 2.14, band);
    const m = clamp(-turn * 0.5, -0.4, 0.4); // (it goes to the other side as the head turns)
    const peak = (/** @type {string} */ c, /** @type {number} */ d) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(X(-0.84), Y(low)); ctx.bezierCurveTo(X(m - 0.98), Y(0.2 + d), X(m - 0.74), Y(0.34 + d), X(m - 0.42), Y(0.36 + d)); ctx.quadraticCurveTo(X(m), Y(0.46 + d), X(m + 0.42), Y(0.36 + d)); ctx.bezierCurveTo(X(m + 0.74), Y(0.34 + d), X(m + 0.98), Y(0.2 + d), X(0.84), Y(low)); ctx.fill(); };
    peak(shade(col, -0.55), 0.11); peak(shade(col, -0.06), 0);
    ctx.strokeStyle = shade(col, -0.2); ctx.lineWidth = Math.max(rx * 0.05, 0.6 / px); ctx.beginPath(); ctx.moveTo(X(-0.66), Y(0.02)); ctx.quadraticCurveTo(X(m), Y(0.26), X(0.66), Y(0.02)); ctx.stroke(); // (stitched)
    return;
  }
  ctx.strokeStyle = shade(col, -0.2); ctx.lineWidth = Math.max(rx * 0.06, 0.7 / px); ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(X(0), Y(-1.12)); ctx.lineTo(X(0), Y(-0.5)); ctx.stroke(); ctx.lineCap = 'round';
  ellipses(ctx, hair, [[X(0), Y(low), rx * 0.36, ry * 0.36, 0, Math.PI, TAU]]); // the gap
  ctx.fillStyle = dark; ctx.fillRect(X(-1.07), Y(low) - band, rx * 2.14, band); // the band, and the strap
  ctx.fillStyle = shade(col, 0.35); ctx.fillRect(X(0) - Math.max(rx * 0.09, 0.5 / px), Y(low) - band, Math.max(rx * 0.18, 1 / px), band); // (its buckle)
}
/**
 * The hair over the head from behind, a headband, a cheek when turned, a ponytail, braid or bun.
 * @param {Back} B @param {number[]} head [x, y, rx, ry] @param {number} swing
 */
function backHair({ ctx, look, kit, o, px, at, tsd }, [hx, hy, rx, ry], swing) {
  const hair = look.hair, st = look.hairStyle;
  ctx.fillStyle = hair;
  if (st === 'cap') {
    backCap(ctx, [hx, hy, rx, ry], kit.secondary, hair, tsd * at, px, capTurned(look));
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
  if (o.wear?.eyes && px > 26) for (const d of [-1, 1]) { // glasses: an arm over each ear, the lens at the side they are turned to
    const w = Math.max(rx * 0.24, 1 / px), h = Math.max(ry * 0.12, 0.9 / px);
    ctx.fillStyle = '#1d1f26'; ctx.fillRect(hx + d * rx * 1.02 - w / 2, hy - ry * 0.02 - h / 2, w, h);
  }
  if (at) {
    // turned: a cheek, and the tip of the nose when turned well round
    ellipses(ctx, look.skin, [[hx + tsd * rx * 0.9, hy + ry * 0.28, rx * 0.24 * at, ry * 0.5]]);
    if (at > 0.7) ellipses(ctx, look.skin, [[hx + tsd * rx * 1.12, hy + ry * 0.22, rx * 0.13, ry * 0.12]]);
    if (o.wear?.eyes) { ctx.fillStyle = o.wear.eyes === 'sun' ? '#1d1f26' : '#c3d6e0'; ctx.fillRect(hx + tsd * rx * 1.02 - rx * 0.16, hy - ry * 0.02, rx * 0.32, Math.max(ry * 0.26, 1 / px)); }
  }
  if (st === 'pony') {
    ellipses(ctx, hair, [[hx + swing, hy + ry * 1.25, rx * 0.32, ry * 0.8, swing * 3]]);
    ctx.fillStyle = kit.secondary; ctx.fillRect(hx - rx * 0.2 + swing * 0.3, hy + ry * 0.4, rx * 0.4, ry * 0.15);
  }
  if (st === 'braid') for (let i = 0; i < 5; i++) ellipses(ctx, hair,
      [[hx + swing * (i / 4), hy + ry * (0.8 + i * 0.37), rx * 0.22, ry * 0.23]]);
  if (st === 'bun') disc(ctx, hair, hx, hy - ry * 0.5, rx * 0.5);
}
