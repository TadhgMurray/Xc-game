// The shapes an athlete goes through in each event.
import { pose } from './figure.js';

/** @typedef {import('./figure.js').Pose} Pose */
export const STAND = pose({});
export const LONG = {
  plant: pose({ bend: -6, lh: 30, lk: 6, la: 8, rh: -12, rk: 92, ls: -42, le: 60, rs: 40, re: 78 }),
  drive: pose({ bend: 0, lh: -24, lk: 4, la: -42, rh: 78, rk: 88, ls: 70, le: 82, rs: -44, re: 62 }),
  hang: pose({ bend: -14, lh: -22, lk: 62, la: -30, rh: -10, rk: 66, ra: -30, ls: 160, lx: 14, le: 18, rs: 172, rx: 14, re: 14, head: -10 }),
  reach: pose({ bend: 58, lh: 84, lk: 22, la: 6, rh: 88, rk: 18, ra: 6, ls: 84, le: 6, rs: 92, re: 6, head: -24, pitch: -16 }),
  land: pose({ bend: 60, lh: 96, lk: 78, rh: 92, rk: 72, ls: 70, le: 14, rs: 80, re: 12, pitch: -8, head: -20 }),
  sit: pose({ bend: 48, lh: 106, lk: 112, rh: 100, rk: 106, ls: 60, le: 20, rs: 40, re: 20, pitch: 6 }),
};
/** the triple jump's: off the left, onto the left, onto the right */
export const TRIPLE = {
  split: pose({ bend: 4, lh: 62, lk: 74, la: 4, rh: -34, rk: 58, ra: -30, ls: -40, le: 40, rs: 62, re: 60 }),
  hopLand: pose({ bend: 6, lh: 28, lk: 18, la: 10, rh: -26, rk: 80, ls: -52, le: 34, rs: -48, re: 34 }),
  bound: pose({ bend: 6, lh: -38, lk: 64, la: -30, rh: 78, rk: 70, ra: 4, ls: 64, le: 40, rs: 58, re: 40 }),
  stepLand: pose({ bend: 4, lh: -26, lk: 80, rh: 30, rk: 18, ra: 10, ls: -50, le: 34, rs: -52, re: 34 }),
  drive: pose({ bend: 0, lh: 80, lk: 86, rh: -24, rk: 4, ra: -42, ls: 84, le: 60, rs: 80, re: 60 }),
};
export const HIGH = {
  plant: pose({ bend: -10, pitch: -10, roll: 9, lh: 34, lk: 8, rh: -20, rk: 78, ls: -50, le: 40, rs: -46, re: 40 }),
  drive: pose({ bend: -4, lh: -10, lk: 3, la: -44, rh: 88, rk: 100, ls: 150, le: 34, rs: 158, re: 30, roll: 3 }),
  rise: pose({ pitch: -34, bend: -12, lh: -14, lk: 26, la: -30, rh: 44, rk: 92, ls: 120, le: 30, rs: 150, re: 20, head: -18 }),
  arch: pose({ pitch: -92, bend: -34, lh: -36, lk: 76, la: -24, rh: -32, rk: 80, ra: -24, lo: 12, ro: 12, ls: 24, lx: 30, le: 14, rs: 24, rx: 30, re: 14, head: -34 }),
  snap: pose({ pitch: -104, bend: 22, lh: 78, lk: 16, rh: 82, rk: 12, ls: 40, lx: 40, le: 10, rs: 40, rx: 40, re: 10, head: 26 }),
  back: pose({ pitch: -96, bend: 30, lh: 92, lk: 40, rh: 84, rk: 46, ls: 10, lx: 78, le: 6, rs: 10, rx: 78, re: 6, head: 30 }),
  fall: pose({ pitch: -84, bend: 12, lh: 40, lk: 70, rh: 20, rk: 60, ls: 100, lx: 50, le: 20, rs: 60, rx: 70, re: 30, head: 14 }),
};
/** the vault's: the pole over the head, hanging back, upside down, over the bar face down, and down on the back */
export const VAULT = {
  carry: pose({ ls: 48, lx: 4, le: 80, rs: -24, rx: 16, re: 78 }),
  plant: pose({ bend: -8, lh: -16, lk: 6, la: -30, rh: 70, rk: 88, ls: 128, lx: 4, le: 22, rs: 172, rx: 4, re: 4 }),
  hang: pose({ pitch: -24, bend: -14, lh: -34, lk: 16, la: -30, rh: 28, rk: 74, ls: 146, lx: 4, le: 12, rs: 176, rx: 4, re: 4, head: -8 }),
  swing: pose({ pitch: -74, bend: 18, lh: 62, lk: 8, rh: 70, rk: 30, ls: 104, lx: 4, le: 14, rs: 118, rx: 4, re: 6 }),
  invert: pose({ pitch: -168, bend: 10, lh: 14, lk: 6, la: -30, rh: 10, rk: 8, ra: -30, ls: 22, lx: 6, le: 40, rs: 30, rx: 6, re: 40, head: 10 }),
  over: pose({ pitch: 126, bend: 46, lh: 34, lk: 10, la: -40, rh: 30, rk: 14, ra: -40, ls: 60, lx: 14, le: 50, rs: 66, rx: 14, re: 40, head: -10 }),
  clear: pose({ pitch: 84, bend: 30, lh: 26, lk: 30, rh: 20, rk: 40, ls: 150, lx: 30, le: 30, rs: 140, rx: 36, re: 30, head: -20 }),
  drop: pose({ pitch: -40, bend: 26, lh: 60, lk: 50, rh: 52, rk: 60, ls: 110, lx: 40, le: 20, rs: 100, rx: 50, re: 20, head: 10 }),
};
export const DISC = {
  wind: pose({ bend: 12, lh: 34, lo: 18, lk: 46, rh: 26, ro: 18, rk: 40, twist: -62, ls: 70, lx: 30, le: 60, rs: -24, rx: 82, re: 2 }),
  spinA: pose({ bend: 12, lh: 28, lo: 14, lk: 40, rh: 46, ro: 28, rk: 66, twist: -46, ls: 40, lx: 70, le: 14, rs: -30, rx: 78, re: 2 }),
  spinB: pose({ bend: 14, lh: 40, lo: 10, lk: 74, rh: 22, ro: 12, rk: 34, twist: -50, ls: 50, lx: 40, le: 50, rs: -34, rx: 76, re: 2 }),
  power: pose({ bend: 4, lh: 22, lo: 20, lk: 16, rh: -8, ro: 22, rk: 44, twist: -58, ls: 50, lx: 80, le: 12, rs: -36, rx: 74, re: 2 }),
  let: pose({ bend: -10, lh: 8, lo: 12, lk: 4, rh: -16, ro: 14, rk: 14, ra: -34, twist: 34, ls: -20, lx: 50, le: 90, rs: 66, rx: 80, re: 2, head: -8 }),
  after: pose({ bend: 14, lh: -30, lo: 14, lk: 40, rh: 30, ro: 8, rk: 34, twist: 56, ls: -50, lx: 60, le: 40, rs: 110, rx: 40, re: 20 }),
};
/** the shot at the neck, and pushed up and out */
const NECK = { rs: 72, rx: 22, re: 160 };
export const SHOT = {
  wind: pose({ ...DISC.wind, ...NECK, bend: 30, twist: -50 }), spinA: pose({ ...DISC.spinA, ...NECK, bend: 20, twist: -34 }), spinB: pose({ ...DISC.spinB, ...NECK, bend: 24, twist: -40 }), power: pose({ ...DISC.power, ...NECK, bend: 6 }),
  let: pose({ ...DISC.let, twist: 30, rs: 132, rx: 14, re: 0, head: -22 }), after: DISC.after,
};
/** both hands on the wire, out in front */
const WIRE = { ls: 74, lx: -14, le: 4, rs: 74, rx: -14, re: 4 };
export const HAMMER = {
  wind: pose({ ...WIRE, bend: 6, lh: 34, lo: 14, lk: 50, rh: 34, ro: 14, rk: 50, twist: -30 }), spinA: pose({ ...WIRE, bend: -4, lh: 38, lo: 8, lk: 54, rh: 38, ro: 14, rk: 54 }), spinB: pose({ ...WIRE, bend: -8, lh: 40, lo: 6, lk: 56, rh: 52, ro: 10, rk: 86 }),
  power: pose({ ...WIRE, bend: 2, lh: 36, lo: 10, lk: 50, rh: 34, ro: 12, rk: 48, twist: -24 }), let: pose({ bend: -20, lh: 0, lo: 12, lk: 2, rh: -6, ro: 12, rk: 6, ra: -24, ls: 158, lx: 4, le: 4, rs: 158, rx: 4, re: 4, head: -26 }), after: pose({ bend: 6, lh: 16, lk: 20, rh: -14, rk: 30, ls: 70, lx: 20, le: 40, rs: 90, rx: 20, re: 40 }),
};
export const SPEAR = {
  back: pose({ bend: -12, lh: 34, lk: 8, la: 8, rh: 2, rk: 44, twist: -46, ls: 86, lx: 20, le: 24, rs: -58, rx: 52, re: 4 }),
  bow: pose({ bend: -18, lh: 40, lk: 4, la: 10, rh: -24, rk: 40, ra: -30, twist: -14, ls: 60, lx: 44, le: 70, rs: 150, rx: 40, re: 70, head: -10 }),
  let: pose({ bend: 16, lh: 34, lk: 6, la: 6, rh: -30, rk: 44, ra: -34, twist: 26, ls: 10, lx: 40, le: 100, rs: 128, rx: 10, re: 8 }),
  after: pose({ bend: 34, lh: -26, lk: 40, ra: 0, rh: 44, rk: 30, twist: 40, ls: -40, lx: 40, le: 50, rs: 36, rx: -10, re: 20 }),
};
export const JOY = pose({ bend: -8, ls: 158, lx: 26, le: 14, rs: 162, rx: 26, re: 14, lh: 6, rh: 4, head: -12 });
export const SAD = pose({ bend: 26, ls: 14, le: 96, lx: 24, rs: 14, re: 96, rx: 24, lh: 12, lk: 12, rh: 12, rk: 12, head: 20 });
export const FLAG = pose({ rs: 160, rx: 10, re: 4 });
