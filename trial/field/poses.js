// The shapes an athlete goes through in each event.
import { pose } from './figure.js';

export const STAND = pose({});
export const LONG = {
  ready: pose({ bend: 22, lh: 28, lk: 22, rh: -14, rk: 16, ls: -30, le: 40, rs: 26, re: 60 }),
  plant: pose({ bend: -6, lh: 30, lk: 6, la: 8, rh: -12, rk: 92, ls: -42, le: 60, rs: 40, re: 78 }),
  drive: pose({ bend: 0, lh: -24, lk: 4, la: -42, rh: 78, rk: 88, ls: 70, le: 82, rs: -44, re: 62 }),
  hang: pose({ bend: -14, lh: -22, lk: 62, la: -30, rh: -10, rk: 66, ra: -30, ls: 160, lx: 14, le: 18, rs: 172, rx: 14, re: 14, head: -10 }),
  reach: pose({ bend: 58, lh: 84, lk: 22, la: 6, rh: 88, rk: 18, ra: 6, ls: 84, le: 6, rs: 92, re: 6, head: -24, pitch: -16 }),
  land: pose({ bend: 60, lh: 96, lk: 78, rh: 92, rk: 72, ls: 70, le: 14, rs: 80, re: 12, pitch: -8, head: -20 }),
  sit: pose({ bend: 48, lh: 106, lk: 112, rh: 100, rk: 106, ls: 60, le: 20, rs: 40, re: 20, pitch: 6 }),
};
export const HIGH = {
  ready: LONG.ready,
  plant: pose({ bend: -10, pitch: -10, roll: 9, lh: 34, lk: 8, rh: -20, rk: 78, ls: -50, le: 40, rs: -46, re: 40 }),
  drive: pose({ bend: -4, lh: -10, lk: 3, la: -44, rh: 88, rk: 100, ls: 150, le: 34, rs: 158, re: 30, roll: 3 }),
  rise: pose({ pitch: -34, bend: -12, lh: -14, lk: 26, la: -30, rh: 44, rk: 92, ls: 120, le: 30, rs: 150, re: 20, head: -18 }),
  arch: pose({ pitch: -92, bend: -34, lh: -36, lk: 76, la: -24, rh: -32, rk: 80, ra: -24, lo: 12, ro: 12, ls: 24, lx: 30, le: 14, rs: 24, rx: 30, re: 14, head: -34 }),
  snap: pose({ pitch: -104, bend: 22, lh: 78, lk: 16, rh: 82, rk: 12, ls: 40, lx: 40, le: 10, rs: 40, rx: 40, re: 10, head: 26 }),
  back: pose({ pitch: -96, bend: 30, lh: 92, lk: 40, rh: 84, rk: 46, ls: 10, lx: 78, le: 6, rs: 10, rx: 78, re: 6, head: 30 }),
  fall: pose({ pitch: -84, bend: 12, lh: 40, lk: 70, rh: 20, rk: 60, ls: 100, lx: 50, le: 20, rs: 60, rx: 70, re: 30, head: 14 }),
};
export const DISC = {
  ready: pose({ bend: 14, lh: 30, lo: 16, lk: 40, rh: 30, ro: 16, rk: 40, twist: 0, ls: 10, lx: 40, le: 40, rs: 0, rx: 60, re: 4 }),
  wind: pose({ bend: 12, lh: 34, lo: 18, lk: 46, rh: 26, ro: 18, rk: 40, twist: -62, ls: 70, lx: 30, le: 60, rs: -24, rx: 82, re: 2 }),
  spinA: pose({ bend: 12, lh: 28, lo: 14, lk: 40, rh: 46, ro: 28, rk: 66, twist: -46, ls: 40, lx: 70, le: 14, rs: -30, rx: 78, re: 2 }),
  spinB: pose({ bend: 14, lh: 40, lo: 10, lk: 74, rh: 22, ro: 12, rk: 34, twist: -50, ls: 50, lx: 40, le: 50, rs: -34, rx: 76, re: 2 }),
  power: pose({ bend: 4, lh: 22, lo: 20, lk: 16, rh: -8, ro: 22, rk: 44, twist: -58, ls: 50, lx: 80, le: 12, rs: -36, rx: 74, re: 2 }),
  let: pose({ bend: -10, lh: 8, lo: 12, lk: 4, rh: -16, ro: 14, rk: 14, ra: -34, twist: 34, ls: -20, lx: 50, le: 90, rs: 66, rx: 80, re: 2, head: -8 }),
  after: pose({ bend: 14, lh: -30, lo: 14, lk: 40, rh: 30, ro: 8, rk: 34, twist: 56, ls: -50, lx: 60, le: 40, rs: 110, rx: 40, re: 20 }),
};
export const JOY = pose({ bend: -8, ls: 158, lx: 26, le: 14, rs: 162, rx: 26, re: 14, lh: 6, rh: 4, head: -12 });
export const SAD = pose({ bend: 26, ls: 14, le: 96, lx: 24, rs: 14, re: 96, rx: 24, lh: 12, lk: 12, rh: 12, rk: 12, head: 20 });
export const FLAG = pose({ rs: 160, rx: 10, re: 4 });
