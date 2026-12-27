// Who the behind view will see some frames on, and are not in the picture now: a picture of each asked of the workers before they are.
// Around a hairpin the lens swings back over the field, a hundred runners and more come into view in a few frames, and at high speed
// none of them had one: the page hunted for something to stand in, made some itself and drew the rest stroke by stroke, 100 to 170 ms
// a frame on a slow computer. One picture of each, at about the size they come in at, is enough to stand in till their own are made.

import { angDiff } from '../sim/plan.js';
import { wearOf } from './clothes.js';
import { turnOf } from './runner.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Runner} Runner */

/** how many frames on is looked at, turn about */ const ON = [6, 14, 26];
/** so many of the field a frame: all of it at each in a few */ const PART = 3;
/** under this speed the frames' own planning is enough (pixelPeople.js planNext, chaseRunner.js coming) */ const FROM = 4;
/** asked for at a size within so many times one they have */ const NEAR_ENOUGH = 1.35;

/** where the lens will be: its place, its way and its height over the ground */
const LENS = { x: 0, y: 0, z: 0, cy: 0, sy: 0, cp: 1, sp: 0 };

/** the lens with the runner it follows at s (ChaseView.setCamera's own place and way, but for what it eases) @param {View} v @param {number} s @param {number} back how far behind them it is */
function lensAt(v, s, back) {
  const b = v.at(s - back), [cx, cy] = v.side(b, v.lat), f = v.at(s), [fx, fy] = v.side(f, v.lat), l = v.at(s + 12), [lx, ly] = v.side(l, v.lat);
  const to = Math.atan2(fy - cy, fx - cx), yaw = to + Math.max(-0.22, Math.min(0.22, angDiff(Math.atan2(ly - cy, lx - cx), to)));
  LENS.x = cx; LENS.y = cy; LENS.z = v.z(s - back) + (v.cam.z - v.z(v.cs ?? 0)); LENS.cy = Math.cos(yaw); LENS.sy = Math.sin(yaw); LENS.cp = v.cp_; LENS.sp = v.sp_;
}

export class LookAhead {
  /** the race's clock at the last frame, and what goes by of it a frame, smoothed */ t = NaN; h = -0; // (-0: kept as a fraction from the start)
  no = 0;
  /** once a frame, the camera set @param {View} v */
  look(v) {
    const sc = v.sc, pp = sc.pp, race = sc.race, f = v.lastF, R = race.runners;
    const d = race.t - this.t; this.t = race.t;
    if (!(d > 0 && d < 20)) return;
    this.h = this.h ? this.h * 0.8 + d * 0.2 : d;
    if (!pp || !f || sc.timeScale < FROM || sc.course.track || !pp.toWorker()) return;
    const n = this.no++, j = ON[Math.floor(n / PART) % ON.length], T = this.h * j, D = sc.track.D;
    const s0 = f.s + f.v * T;
    if (s0 > D - 2) return;
    lensAt(v, s0, f.s - (v.cs ?? f.s));
    const { x, y, z, cy, sy, cp, sp } = LENS, side = (v.cx + 20) / v.F;
    for (let i = n % PART; i < R.length; i += PART) {
      const r = R[i];
      if (r === f || r.done || r.fall || pp.shownLately(r)) continue;
      const s = r.s + r.v * T;
      if (!(s > 0 && s < D)) continue;
      const a = v.at(s), P = v.side(a, v.laneOf(r)), dx = P[0] - x, dy = P[1] - y, dz = v.z(s) - z, fwd = dx * cy + dy * sy, dd = fwd * cp - dz * sp;
      if (dd < 2.2 || dd > 260) continue;
      const across = (dx * sy - dy * cy) / dd;
      if (across < -side || across > side) continue;
      const k = v.F / dd;
      if (pp.hasLike(r, k, NEAR_ENOUGH)) continue;
      pp.firstOf(r, { wear: wearOf(sc.race, r), bonk: !!r.bonk && !r.done, bib: r.isPlayer, baton: r.baton }, k, turnOf(angDiff(Math.atan2(a.ty, a.tx), Math.atan2(dy, dx)), k));
    }
  }
}
