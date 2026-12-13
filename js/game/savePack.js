// Smaller saves (localStorage holds about 5 MB): what a career or a coaching save writes, and how it
// is read back. Both keep each meet's result twice, once in `history` (every race, in order) and
// once in `results` (by `season:meet key`, for the schedule); a result that is a history row is
// written as {h: its index in history} and made the same row again on load. History is only ever
// appended to, so an index stays good. Race times are written to the hundredth.

/** @param {unknown} x @returns {x is Record<string, unknown>} */
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** @param {unknown} x */
export const r2 = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) / 100 : x);

// the fields of a race row that hold times (a track meet's result also lists its events, with theirs)
const TIMES = ['time', 'win', 'split'];
/**
 * A race row as saved: times to the hundredth (a new object; the row itself is left alone).
 * @template {object} T @param {T} row @returns {T}
 */
export function packRow(row) {
  if (!isObj(row)) return row;
  /** @type {Record<string, unknown>} */
  const o = { ...row };
  for (const k of TIMES) if (typeof o[k] === 'number') o[k] = r2(o[k]);
  if (Array.isArray(o.events)) o.events = o.events.map((e) => (isObj(e) && typeof e.time === 'number' ? { ...e, time: r2(e.time) } : e));
  return /** @type {T} */ (o);
}

/** @param {unknown} a @param {unknown} b */
const same = (a, b) => a === b || (isObj(a) && isObj(b) && JSON.stringify(a) === JSON.stringify(b));
/**
 * Is `res` (less its `events`) the history row `h`? The same object, or (in a save read back
 * before this packing) an equal copy.
 * @param {Record<string, unknown>} res @param {Record<string, unknown>} h
 */
function isRow(res, h) {
  if (res === h) return true;
  if (h.s !== res.s || h.key !== res.key) return false;
  const ks = Object.keys(res).filter((k) => k !== 'events');
  return ks.length === Object.keys(h).length && ks.every((k) => same(res[k], h[k]));
}

/**
 * `results` as saved: a result that is a history row becomes {h: index} (with its `events`, if it
 * lists them); anything else is written as it is. `pack` writes a row's times.
 * @param {Record<string, unknown>} results @param {unknown[]} history
 * @param {(row: any) => any} [pack]
 * @returns {Record<string, unknown>}
 */
export function packResults(results, history, pack = packRow) {
  /** @type {Map<string, number[]>} history rows by season and meet key, latest first */
  const at = new Map();
  history.forEach((h, i) => {
    if (!isObj(h)) return;
    const k = `${h.s}:${h.key}`;
    at.set(k, [i, ...at.get(k) ?? []]);
  });
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [k, v] of Object.entries(results)) {
    if (!isObj(v)) { out[k] = v; continue; }
    const i = (at.get(`${v.s}:${v.key}`) ?? []).find((j) => isRow(v, /** @type {Record<string, unknown>} */ (history[j])));
    if (i === undefined) out[k] = pack(v);
    else out[k] = Array.isArray(v.events) ? { h: i, events: /** @type {{events: unknown[]}} */ (pack({ events: v.events })).events } : { h: i };
  }
  return out;
}

/**
 * `results` as read back: each {h: index} is its history row again (the same object, as when
 * it was recorded; a copy with the events when it lists them). A reference to a row the history
 * doesn't have is dropped. Older saves, with whole rows, are left as they are.
 * @param {Record<string, unknown>} results @param {unknown[]} history
 */
export function unpackResults(results, history) {
  for (const [k, v] of Object.entries(results)) {
    if (!isObj(v) || typeof v.h !== 'number' || 's' in v) continue;
    const h = history[v.h];
    if (!isObj(h)) { delete results[k]; continue; }
    results[k] = Array.isArray(v.events) ? { ...h, events: v.events } : h;
  }
  return results;
}
