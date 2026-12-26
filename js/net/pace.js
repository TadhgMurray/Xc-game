// How fast an online race goes, and how a guest keeps up with it. Nothing here moves a runner: the race goes a tenth of a
// second at a time on every machine whatever the speed, so it is the same race at 1x and at 32x. Pure: no page, no network.

export const NET_SPEEDS = /** @type {const} */ ([1, 2, 4, 8, 16, 32]);
export const DEF_SPEED = 2;
/** the last meters, and the most they are run at */
export const LAST_M = 320, LAST_SPEED = 2;
/** how long a speed asked for stands, ms */
export const ASK_MS = 15000;
/** what this game knows of online races, said with the lobby and each hello (absent: a game from before speeds) */
export const NET_VER = 3;
/** from this on a game can go on with a race whose host has left */
export const TAKE_VER = 3;

/** @param {unknown} v @returns {number} one of NET_SPEEDS */
export const cleanSpeed = (v) => (/** @type {readonly unknown[]} */ (NET_SPEEDS).includes(v) ? Number(v) : DEF_SPEED);
/** how often the host tells the others of the race, ms @param {number} sp */
export const frameMs = (sp) => (sp > 2 ? 100 : 200);

// --- what a device can run ----------------------------------------------------------------
/** a step of a race of n against one of the trial's (paceTrial.js: 12 on a track), measured */
export const stepOf = (/** @type {number} */ n) => 0.65 + 0.0205 * n;
/** the share of a second the race itself may take: the rest is for drawing it */
const SHARE = 0.3;
/** The highest speed a device holds. @param {number | undefined} us its step in the trial, microseconds @param {number} n runners */
export function holds(us, n) {
  if (!us) return NET_SPEEDS[NET_SPEEDS.length - 1];
  let best = DEF_SPEED;
  for (const s of NET_SPEEDS) if (s > best && s * 10 * us * stepOf(n) <= SHARE * 1e6) best = s;
  return best;
}
/** The highest speed everyone holds, and who it is that holds no more (null: nobody short of the top).
 * @template {{ pc?: number }} P @param {P[]} players @param {number} n runners @returns {{ top: number, by: P | null }} */
export function topSpeed(players, n) {
  let top = holds(undefined, n), by = /** @type {P | null} */ (null);
  for (const p of players) { const h = holds(p.pc, n); if (h < top) { top = h; by = p; } }
  return { top, by };
}

// --- the host: which speed ------------------------------------------------------------------
/** @typedef {{ v: number, by: string, yes: Set<string>, at: number }} Ask */
/** @typedef {{ s: number, done: boolean, out?: unknown }} Far */

export class SpeedPick {
  /** @param {{ speed?: number, top?: number, full?: boolean, open?: boolean }} o full: no slowing for the finish. open: strangers, who agree on it */
  constructor({ speed = DEF_SPEED, top = 32, full = false, open = false } = {}) {
    this.top = top; this.full = full; this.open = open;
    this.speed = Math.min(speed, top);
    /** @type {Ask | null} */ this.ask = null;
  }
  /** someone wants a speed. The host's word is enough among friends; otherwise all still running agree
   * @param {string} pid @param {number} v @param {{ host: boolean, running: string[], now: number }} o */
  want(pid, v, { host, running, now }) {
    if (v > this.top || !(/** @type {readonly number[]} */ (NET_SPEEDS).includes(v))) return;
    if (host && !this.open) { this.speed = v; this.ask = null; return; }
    if (!running.includes(pid)) return;
    if (v === this.speed) { this.ask = null; return; } // (as it is, please)
    if (this.ask?.v === v) this.ask.yes.add(pid); else this.ask = { v, by: pid, yes: new Set([pid]), at: now };
    this.settle(running, now);
  }
  /** agreed, or let go: also as people finish and drop out @param {string[]} running @param {number} now */
  settle(running, now) {
    const a = this.ask;
    if (!a) return;
    if (now - a.at > ASK_MS || !running.length) { this.ask = null; return; }
    if (running.every((p) => a.yes.has(p))) { this.speed = Math.min(a.v, this.top); this.ask = null; }
  }
  /** this device can't run it so fast after all: the next speed down */
  lower() {
    const k = NET_SPEEDS.findIndex((s) => s >= this.speed);
    if (k < 2) return false;
    this.top = NET_SPEEDS[k - 1]; this.speed = Math.min(this.speed, this.top);
    return true;
  }
  /** The speed now: slower while anyone playing is on the last of it (from a little before, as the others see it a moment
   * later). @param {Far[]} humans @param {number} D */
  now(humans, D) {
    if (this.full || this.speed <= LAST_SPEED) return this.speed;
    const from = D - LAST_M - this.speed * 2.5;
    return humans.some((r) => !r.done && !r.out && r.s > from) ? LAST_SPEED : this.speed;
  }
}

// --- a guest: when to run what the host has run ---------------------------------------------
/** how far behind the host's race it is shown, s: a message's gap and a little. More where messages come unevenly. @param {number} sp */
const leadOf = (sp) => (sp > 2 ? 0.15 : 0.25);
const LEAD_MAX = 0.9;

/** The host's race comes in lumps, a tenth of a second or more apart and never evenly; this one goes at an even pace a
 * moment behind it. Positions are in ticks. */
export class Follow {
  constructor() {
    this.sp = 0;
    /** the speeds this race has still to come to, each from the tick it was changed at @type {{ from: number, sp: number }[]} */ this.next = [];
    /** the one it is shown at now */ this.shown = 0;
    /** where the host's race is by now, as near as can be told */ this.host = -1;
    /** where this one is, with the part of a tick */ this.pos = 0;
    this.lead = 0;
  }
  /** a message came: the host was at this tick @param {number} tick @param {number} sp */
  heard(tick, sp) {
    const e = tick - this.host;
    // (one that comes early shows the clock slow; one that comes late was mostly held up on the way)
    if (this.host < 0 || sp !== this.sp || e > 0 || e < -this.rate(sp) * 2) this.host = tick; else this.host += e * 0.1;
    if (sp !== this.sp) this.next.push({ from: tick, sp });
    this.sp = sp;
  }
  /** ticks a second @param {number} [sp] */
  rate(sp = this.sp) { return sp * 10; }
  /** seconds behind where it ought to be */
  late() { return this.sp ? (this.host - this.pos) / this.rate() - Math.max(this.lead, leadOf(this.sp)) : 0; }
  /** the time goes on: where this race should be now, never past what is known of the host's
   * @param {number} dt @param {number} known @returns {number} */
  on(dt, known) {
    while (this.next.length && this.pos >= this.next[0].from) this.shown = /** @type {{ sp: number }} */ (this.next.shift()).sp;
    if (this.next.length && this.shown) { // (the host has gone over to another speed: this race does so at the same place)
      this.host += dt * this.rate();
      this.pos = Math.min(known, this.next[0].from, this.pos + dt * this.rate(this.shown));
      return this.pos;
    }
    if (!this.sp) { // (standing still: what is left of it is run)
      this.pos = Math.min(known, this.pos + dt * 20);
      return this.pos;
    }
    const r = this.rate();
    this.host += dt * r;
    const late = this.late(), k = late > 1 ? Math.min(10, 1 + late * 1.5) : 1 + Math.max(-0.5, Math.min(0.5, late * 1.5));
    this.pos += dt * r * k;
    if (this.pos > known) {
      this.pos = known;
      this.lead = Math.min(LEAD_MAX, Math.max(this.lead, leadOf(this.sp)) + dt); // (run dry: a little further behind from here)
    } else this.lead = Math.max(leadOf(this.sp), this.lead - dt * 0.01);
    return this.pos;
  }
}

/** How late the host's own controls are taken up, s, so that a press counts no sooner than a guest's: a guest sees the race a
 * moment late and their press takes the way back. As long as the slowest link in the room makes it, up to WAIT_MAX, and only
 * above 2x, where that moment is long. @param {number} sp @param {number[]} pings ms, there and back, as measured */
export function ownWait(sp, pings) {
  if (sp <= 2 || !pings.length) return 0;
  return Math.min(WAIT_MAX, leadOf(sp) + 0.03 + Math.max(0, ...pings) / 1000);
}
/** past this a link is too bad for everyone's hands to be held back to it, s */
const WAIT_MAX = 0.6;
