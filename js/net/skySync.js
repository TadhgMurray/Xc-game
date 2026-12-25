// What a host tells of the race's weather with its results, for a device whose own race stopped short of the end (the host skipped to
// the results: see multiNet.js) or followed it from snapshots: the results page's weather line, and how the day rates.

/** @typedef {import('../sim/weather.js').LiveWeather} LiveWeather */
/** @typedef {{ h: number[], n: number[] }} Sky h: the weather through the race, PER numbers a point; n: how it ended and its averages */

const KINDS = /** @type {const} */ (['rain', 'sleet', 'snow']), PER = 7, ENDS = 12, MOST = 64;

/** the weather of a race run to its end; nothing where it was settled @param {{ weather?: unknown }} race @returns {Sky | undefined} */
export function skyOf(race) {
  const W = /** @type {LiveWeather | null | undefined} */ (race.weather);
  if (!W) return undefined;
  const w = W.race.wind ?? W.wind, A = W.acc;
  return { h: W.hist.flatMap((p) => [p.f, p.t, p.rain, Math.max(0, /** @type {readonly string[]} */ (KINDS).indexOf(p.kind)), p.temp, p.wind, p.to]),
    n: [W.rain, W.temp, W.wet, W.snow, W.fog, w.speed, w.to, A.t, A.wet, A.wx, A.heat, W.lead()] };
}
/** the same, checked on arrival @param {unknown} x @returns {Sky | null} */
export function cleanSky(x) {
  const { h, n } = /** @type {Partial<Sky>} */ (x && typeof x === 'object' ? x : {});
  /** @param {unknown} a */
  const nums = (a) => Array.isArray(a) && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e7);
  if (!h || !n || !nums(h) || !nums(n) || n.length !== ENDS || h.length % PER || h.length > MOST * PER) return null;
  for (let i = 3; i < h.length; i += PER) if (!KINDS[h[i]]) return null;
  return { h: h.slice(), n: n.slice() };
}
/** the weather as the host had it, on a race that is over @param {{ weather?: unknown }} race @param {Sky | null | undefined} sky */
export function takeSky(race, sky) {
  const W = /** @type {LiveWeather | null | undefined} */ (race.weather);
  if (!W || !sky) return;
  W.hist = [];
  for (let i = 0; i < sky.h.length; i += PER) {
    const [f, t, rain, k, temp, wind, to] = sky.h.slice(i, i + PER);
    W.hist.push({ f, t, rain, kind: KINDS[k], temp, wind, to });
  }
  const [rain, temp, wet, snow, fog, speed, to, at, awet, awx, aheat, led] = sky.n;
  Object.assign(W, { rain, temp, wet, snow, fog, led, wind: { speed, to }, acc: { t: at, wet: awet, wx: awx, heat: aheat } });
  W.race.wind = { speed, to };
}
