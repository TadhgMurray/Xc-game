// A multi's points: the official scoring tables for combined events (2001 edition, reprinted 2016, page 22 and 23), men and women.
// A race: a (b - seconds)^c. A jump: a (centimeters - b)^c. A throw: a (meters - b)^c. What isn't whole is left off.

import { H60, H100, H110, HJ, PV, LJ, SP, DT, JT, kindOf } from '../data/events.js';

/** @type {Record<'M'|'F', Record<number, [number, number, number]|undefined>>} */
const TABLE = {
  M: {
    60: [58.015, 11.5, 1.81], 100: [25.4347, 18, 1.81], 200: [5.8425, 38, 1.81], 400: [1.53775, 82, 1.81], 1000: [0.08713, 305.5, 1.85], 1500: [0.03768, 480, 1.85],
    [H60]: [20.5173, 15.5, 1.92], [H110]: [5.74352, 28.5, 1.92], [HJ]: [0.8465, 75, 1.42], [PV]: [0.2797, 100, 1.35], [LJ]: [0.14354, 220, 1.4],
    [SP]: [51.39, 1.5, 1.05], [DT]: [12.91, 4, 1.1], [JT]: [10.14, 7, 1.08],
  },
  F: {
    100: [17.857, 21, 1.81], 200: [4.99087, 42.5, 1.81], 400: [1.34285, 91.7, 1.81], 800: [0.11193, 254, 1.88], 1500: [0.02883, 535, 1.88],
    [H60]: [20.0479, 17, 1.835], [H100]: [9.23076, 26.7, 1.835], [HJ]: [1.84523, 75, 1.348], [PV]: [0.44125, 100, 1.35], [LJ]: [0.188807, 210, 1.41],
    [SP]: [56.0211, 1.5, 1.05], [DT]: [12.3311, 3, 1.1], [JT]: [15.9803, 3.8, 1.04],
  },
};
/**
 * The points of a mark in a multi; 0 for none, or in an event the tables don't have.
 * @param {number|string} ev @param {number | null | undefined} value seconds or mm @param {string} table 'M' or 'F'
 */
export function points(ev, value, table) {
  const t = TABLE[table === 'F' ? 'F' : 'M'][Number(ev)];
  if (!t || value == null) return 0;
  const [a, b, c] = t, k = kindOf(ev);
  let x = b - Math.round(value * 100) / 100;
  if (k === 'throw') x = Math.floor(value / 10 + 1e-6) / 100 - b;
  else if (k === 'jump' || k === 'height') x = Math.floor(value / 10 + 1e-6) - b;
  return x > 0 ? Math.floor(a * x ** c + 1e-9) : 0;
}
