// Marks of every kind of event, in one place: how one is kept, which of two is better, and how it is written.
//
// A run's mark is `time`, seconds, as it always was. A jump's or a throw's is `mark`, whole millimeters. A multi's is `mark` too,
// its points. A row has one or the other, never both, so code that only knows times finds none and never shows a jump as a time.
//
// Millimeters, because high schools measure to a quarter of an inch (6.35 mm): kept as centimeters, 6 feet 2 would come back as
// 6 feet 1 and a half. A mark measured in feet and inches is kept as the next whole millimeter up, so each quarter inch comes back
// itself, and its meters are the ones it is measured as.

import { fmtTime } from '../util.js';
import { biggerWins, isField, isMulti } from './events.js';

/** @typedef {{ time?: number | null, mark?: number | null }} HasMark */

/** An event's mark in a row: seconds, millimeters or points; null: none. @param {number|string} ev @param {HasMark | null | undefined} row @returns {number | null} */
export const markOf = (ev, row) => (biggerWins(ev) ? row?.mark : row?.time) ?? null;
/** A row's mark, to spread into it. @param {number|string} ev @param {number | null} v @returns {HasMark} */
export const asMark = (ev, v) => (biggerWins(ev) ? { mark: v } : { time: v });
/** Below 0 when a is the better mark, above 0 when b is; none is the worst. For sort. @param {number|string} ev @param {number | null | undefined} a @param {number | null | undefined} b */
export function compareMarks(ev, a, b) {
  if (a == null || b == null) return Number(a == null) - Number(b == null);
  return biggerWins(ev) ? b - a : a - b;
}
/** Is a better than b (or is there no b)? @param {number|string} ev @param {number | null | undefined} a @param {number | null | undefined} b */
export const isBetter = (ev, a, b) => a != null && compareMarks(ev, a, b) < 0;

/** The fourths of an inch in a mark, those not whole left off, as the rules have it. @param {number} mm */
const quarters = (mm) => Math.floor(mm / 6.35 + 1e-9);
/** Feet and inches as millimeters. @param {number} ft @param {number} [inch] to a quarter */
export const mmOf = (ft, inch = 0) => Math.ceil((ft * 12 + inch) * 25.4 - 1e-6);
const PART = ['', '.25', '.5', '.75'];
/** 6-2, 48-7.25: feet and inches as US results print them. @param {number} mm */
export function feetText(mm) {
  const q = quarters(mm), inch = Math.floor(q / 4);
  return `${Math.floor(inch / 12)}-${inch % 12}${PART[q % 4]}`;
}
/** 1.88 m: the centimeters not whole left off. @param {number} mm */
export const meterText = (mm) => `${(Math.floor(mm / 10 + 1e-9) / 100).toFixed(2)} m`;
/**
 * A mark as it is written. tier: a high school in the US measures in feet and inches; a college in meters, with the feet after them.
 * @param {number|string} ev @param {number | null | undefined} v seconds, millimeters or points
 * @param {{ tier?: string, both?: boolean, none?: string, wind?: number | null }} [o] both: the other unit after it
 */
export function markText(ev, v, { tier = 'pro', both = false, none = '–', wind = null } = {}) {
  if (v == null) return none;
  const w = wind == null ? '' : ` (${windText(wind)})`;
  if (isMulti(ev)) return v.toLocaleString('en-US');
  if (!isField(ev)) return (v < 59.995 ? v.toFixed(2) : fmtTime(v, 2)) + w; // (a sprint has no 0: before it)
  const m = meterText(v), f = feetText(v);
  if (tier === 'hs') return (both ? `${f} (${m})` : f) + w;
  return (both && tier === 'college' ? `${m} (${f})` : m) + w;
}
/** +1.3, −0.4, +0.0. @param {number} w meters a second, behind the athlete above 0 */
export const windText = (w) => `${w < 0 ? '−' : '+'}${Math.abs(w).toFixed(1)}`;
/** What a mark may have behind it and still count as a record or a PR: 2.0 m a second. */
export const WIND_LEGAL = 2;
/** @param {number | null | undefined} w */
export const isWindy = (w) => w != null && w > WIND_LEGAL + 1e-9;
