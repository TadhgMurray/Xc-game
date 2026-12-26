// Lockstep: every machine runs the same race from the same seed, and the players' controls
// reach every machine's race at the same tick. A key pressed on one machine (the host's own
// screen, or a guest's message) doesn't move a runner until the tick the host takes it up,
// so the runner a player moves runs on the same controls everywhere.
import { applyInput, LOCKSTEP_DT } from './protocol.js';

/**
 * @typedef {import('./protocol.js').Ctrl} Ctrl
 * @typedef {import('./protocol.js').LockChange} LockChange
 * @typedef {{ idx: number, l: number, lt?: number, done: boolean, ctrl: Ctrl | null, dipAt?: number | null, cover?: unknown, hillAtk?: unknown }} LockRunner
 * @typedef {{ humans: LockRunner[], runners: LockRunner[], D: number, step(dt: number): void,
 *   inStartSprint?: (r: LockRunner) => boolean, defaultEffort(r: LockRunner): number }} LockRace
 * @typedef {{ r: LockRunner, want: Ctrl, ctrl: Ctrl, lt: number | undefined, cover: unknown, hill: unknown }} Held cover, hill: a move gone with, a climb attacked (the
 *   screen drops them on the spot when the pace is taken over; the race does at the tick that is told)
 */

/**
 * The controls each person's runner runs on (ctrl) apart from the ones the screen and the
 * messages set (want, the runner's own ctrl object, left where it is). Make it before the race starts.
 * @param {LockRace} race @returns {Held[]}
 */
export function holdCtrls(race) {
  return race.humans.flatMap((r) => (r.ctrl ? [{ r, want: r.ctrl, ctrl: { ...r.ctrl }, lt: r.lt, cover: r.cover, hill: r.hillAtk }] : []));
}

/** what the host sends for a runner's controls @param {Ctrl} c */
export function packCtrl(c) {
  const sw = (c.surge ? 1 : 0) | (c.follow ? 2 : 0) | (c.auto ? 4 : 0) | (c.touched ? 8 : 0) | (c.dip ? 16 : 0) | (c.steerAssist === false ? 32 : 0);
  const effort = c.dialSet ? Math.round((c.effort ?? 1) * 1000) : -1;
  const steer = Math.sign(c.steer ?? 0);
  return { effort, sw, steer, key: `${effort}|${sw}|${steer}` };
}

/**
 * Put control changes on the runners they move (while the held controls are in place).
 * @param {LockRace} race @param {number} rid @param {LockChange[]} chs
 */
export function applyLockChanges(race, rid, chs) {
  for (const ch of chs) {
    const r = race.runners[ch.idx];
    if (!r.ctrl) continue;
    if (ch.effort >= 0 && !(ch.sw & 6)) { r.cover = null; r.hillAtk = null; } // (the pace is theirs: race.js takeDial)
    applyInput(/** @type {any} */ (race), /** @type {any} */ (r), {
      rid, effort: ch.effort >= 0 ? ch.effort / 1000 : null,
      surge: !!(ch.sw & 1), follow: !!(ch.sw & 2), auto: !!(ch.sw & 4),
      touched: !!(ch.sw & 8), dip: !!(ch.sw & 16), steer: ch.steer, resync: false, fill: false, steerAssist: !(ch.sw & 32),
    });
  }
}

/**
 * One tick: the held controls go on, then this tick's changes, then the race steps; the
 * screen's controls go back on after.
 * @param {LockRace} race @param {Held[]} held @param {number} rid @param {LockChange[] | null | undefined} chs
 */
export function lockStep(race, held, rid, chs) {
  for (const h of held) { h.r.ctrl = h.ctrl; h.r.lt = h.lt; h.r.cover = h.cover; h.r.hillAtk = h.hill; }
  try {
    if (chs?.length) applyLockChanges(race, rid, chs);
    race.step(LOCKSTEP_DT);
  } finally {
    for (const h of held) {
      h.lt = h.r.lt; h.cover = h.r.cover; h.hill = h.r.hillAtk; h.r.ctrl = h.want;
      if (h.want.dip && !h.ctrl.dip && h.r.dipAt != null) h.want.dip = false; // the dip is done
    }
  }
}

/** @typedef {ReturnType<typeof packCtrl>} Packed */
/** @typedef {{ idx: number, wait: number, now: Packed | null, last: string, due: { at: number, c: Packed }[] }} Own */
/** @param {number} idx @returns {Own} */
export const ownCtrls = (idx) => ({ idx, wait: 0, now: null, last: '', due: [] });
/** The host's own controls, once they have waited (own.wait ticks) @param {Own} own @param {number} tick @param {Packed} cur */
function inTurn(own, tick, cur) {
  if (!own.now) { own.now = cur; own.last = cur.key; }
  if (cur.key !== own.last) { own.last = cur.key; own.due.push({ at: tick + own.wait, c: cur }); }
  // (a race slowed down meanwhile: they wait no longer than they would now)
  while (own.due.length && (own.due[0].at <= tick || own.due[0].at > tick + own.wait)) own.now = /** @type {{ c: Packed }} */ (own.due.shift()).c;
  return own.now;
}

/**
 * The host's tick (out.tick, already moved on): what each person has set since the last one,
 * as changes (into out.changes; out.lastCtrl keeps each runner's last), then the step.
 * @param {LockRace} race @param {Held[]} held @param {number} rid
 * @param {{ tick: number, lastCtrl: Map<number, string>, changes: LockChange[], own?: Own | null }} out own: the host's own
 *   runner, whose controls wait a few ticks as a guest's do
 */
export function hostLockStep(race, held, rid, out) {
  const { tick, lastCtrl: last, changes } = out;
  /** @type {LockChange[]} */
  const now = [];
  for (const h of held) {
    const cur = out.own?.idx === h.r.idx ? inTurn(out.own, tick, packCtrl(h.want)) : packCtrl(h.want);
    if (last.get(h.r.idx) === cur.key) continue;
    last.set(h.r.idx, cur.key);
    now.push({ tick, idx: h.r.idx, effort: cur.effort, sw: cur.sw, steer: cur.steer });
  }
  changes.push(...now);
  lockStep(race, held, rid, now);
}
