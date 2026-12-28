// The finish drawn for a shared result (ui/finishPic.js): the race's own scene, seen from behind the runner, with the camera turned square to the
// arch so that its banner is level, and nobody's name on it. On the worker that drew the race, or on the page (viewWorker.js shot).

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./sceneTypes.js').SceneRunner} SceneRunner */

/** the arch: its top (m), and how far outside the tapes it stands */
const TOP = 4.6, OUT = 0.7;

/** how far the camera may be turned to it, radians, and in what steps: a row of its pixels is a step */
const TURN = 0.3, STEP = 0.0002;

/**
 * One picture, on the scene's own canvas. @param {Scene} scene made ready, its race where it is to be drawn @param {SceneRunner} r who it is of @param {number} bar how much of its foot is covered: the runner is seen whole over that
 * @returns {number[] | null} where the arch is on it, in its own pixels: left, top, right
 */
export function shootFinish(scene, r, bar) {
  const { race, cv } = scene, track = !!scene.course.track, was = { follow: scene.follow, rival: scene.rival, ghost: scene.ghost, team: scene.highlightTeam, tagged: scene.tagged, player: r.isPlayer, inset: scene.insetBottom };
  scene.view = 'chase'; scene.eyes = false; scene.follow = r; scene.rival = null; scene.ghost = null; scene.highlightTeam = null; scene.tagged = () => []; scene.insetBottom = bar; scene.hideBottom = 0; scene.timeScale = 1;
  r.isPlayer = false;
  for (const x of race.runners) x.vl = x.l;
  const ch = scene.chase, { snap, unsnap } = ch ?? {};
  /** @type {number[] | null} */ let arch = null;
  try {
    if (ch) { ch.lastF = null; ch.cs = null; }
    if (ch && !track) {
      const hw = ch.hw(race.D - 0.5) + OUT, ends = () => { const q = ch.spot(race.D), a = ch.pt(q, -hw, TOP), b = ch.pt(q, hw, TOP); return a && b ? [a.x, Math.min(a.y, b.y), b.x, b.y - a.y] : null; };
      let yaw = 0;
      ch.snap = function (/** @type {number} */ Hv) {
        yaw = ch.yaw; ch.roll = 0;
        let best = 0, off = Infinity;
        for (let d = -TURN; d <= TURN; d += STEP) { ch.yaw = yaw + d; ch.lens(scene.W, Hv); const e = ends(); if (e && Math.abs(e[3]) < off) { off = Math.abs(e[3]); best = d; } }
        ch.yaw = yaw + best; ch.lens(scene.W, Hv);
        snap?.call(ch, Hv);
        const e = ends(); arch = e && [Math.min(e[0], e[2]), e[1], Math.max(e[0], e[2])];
      };
      ch.unsnap = function () { unsnap?.call(ch); ch.yaw = yaw; ch.lens(scene.W, scene.H - scene.insetBottom); };
    }
    // (twice: what is made as it is first drawn is all there the second time)
    for (let i = 0; i < 3; i++) scene.frame(0);
  } finally {
    if (ch) { delete (/** @type {any} */ (ch)).snap; delete (/** @type {any} */ (ch)).unsnap; ch.lastF = null; ch.cs = null; }
    delete (/** @type {any} */ (scene)).tagged;
    scene.follow = was.follow; scene.rival = was.rival; scene.ghost = was.ghost; scene.highlightTeam = was.team; scene.insetBottom = was.inset; r.isPlayer = was.player;
  }
  const k = cv.width / scene.W;
  return /** @type {number[] | null} */ (arch)?.map((x) => Math.round(x * k)) ?? null;
}
