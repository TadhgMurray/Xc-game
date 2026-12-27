// A controller in the race: the same buttons for one player, for players 3 and 4 on one screen (multi.js), and online.
// It makes the calls the keys make (raceScreen.js), beside them; with no pad seen it does nothing.

import { gamepads } from './screenFit.js';
import { padsLive, padUsed, racing } from './padMenu.js';

/** @typedef {{ effort(d: number): void, steer(dir: number): void, surge(on: boolean): void, follow(): void,
 *   auto(): void, jump(down?: boolean): void, call(kind: 'up' | 'go'): void, view?(): void, answer?(yes: boolean): boolean, look?(far: number): void }} Controls */
/** @typedef {ReturnType<typeof padState>} Pad */

export const RATE = 0.09; // effort per second while it's held

/** how far the right stick is pushed to a side, -1 left to 1 right (none in its middle, where a worn one never quite rests) @param {Gamepad[]} pads */
function turnOf(pads) {
  let far = 0;
  for (const p of pads) { const x = p.axes.at(2) ?? 0; if (Math.abs(x) > Math.abs(far)) far = x; }
  return Math.sign(far) * Math.min(1, Math.max(0, Math.abs(far) - 0.2) / 0.7) || 0;
}
/** what's down, over the pads given (one player: any of them) @param {Gamepad[]} pads */
export function padState(pads) {
  const btn = (/** @type {number} */ k) => pads.some((p) => p.buttons.at(k)?.pressed);
  const ax = (/** @type {number} */ k, /** @type {number} */ way) => pads.some((p) => (p.axes.at(k) ?? 0) * way > 0.5);
  return { up: btn(12) || ax(1, -1), down: btn(13) || ax(1, 1), left: btn(14) || ax(0, -1), right: btn(15) || ax(0, 1),
    surge: btn(0) || btn(7), follow: btn(2), auto: btn(3), jump: btn(1), callup: btn(4), callgo: btn(5), view: btn(8), look: turnOf(pads) };
}
const NONE = padState([]);

/** One player's pad, from frame to frame. */
export class Seat {
  old = NONE;
  dir = 0;
  /** a frame of it; `on`: the pad is the race's, not a card's @param {Controls} c @param {Pad} now @param {number} dt @param {boolean} on */
  step(c, now, dt, on) {
    const { old } = this;
    this.old = now;
    if (now.look || Object.values(now).includes(true)) padUsed();
    if (old.surge && !now.surge) c.surge(false);
    if (old.jump && !now.jump) c.jump(false);
    if (now.look !== old.look) c.look?.(now.look); // (the right stick: the head turned)
    // (a card is up: its buttons are what the pad is on, and one still held as it goes away isn't a move)
    if (!on) { this.turn(c, 0); return; }
    if (now.up) c.effort(old.up ? RATE * dt : 0.005);
    if (now.down) c.effort(-(old.down ? RATE * dt : 0.005));
    this.turn(c, Number(now.right) - Number(now.left));
    const hit = (/** @type {keyof Pad} */ k) => now[k] && !old[k];
    if (hit('surge')) c.surge(true);
    if (hit('jump')) c.jump(true);
    if (hit('follow') && !c.answer?.(false)) c.follow();
    if (hit('auto') && !c.answer?.(true)) c.auto();
    if (hit('callup')) c.call('up');
    if (hit('callgo')) c.call('go');
    if (hit('view')) c.view?.();
  }
  /** (only when the pad's own way changes: the keys may be steering) @param {Controls} c @param {number} dir */
  turn(c, dir) { if (dir !== this.dir) { this.dir = dir; c.steer(dir); } }
}

/** Every pad for the one player here, a frame at a time. @param {Controls} c @returns {(dt: number) => void} */
export function onePad(c) {
  const seat = new Seat();
  let was = false;
  return (dt) => {
    if (!padsLive()) return;
    const on = racing();
    seat.step(c, padState(/** @type {Gamepad[]} */ (gamepads())), dt, on && was);
    was = on; // (from the second frame with no card up: the press that sent it away is still down in the first)
  };
}
