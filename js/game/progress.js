// How each of a coach's athletes is coming along in each of their events, and what's holding them back. It goes by what has been seen of them
// lately (the stars, seen.js), against a few weeks ago; never the number.

import { clamp } from '../util.js';
import { ovr, ATTRS } from '../sim/athlete.js';
import { eventFit } from '../sim/trackEvents.js';
import { FOCUS, MILES } from './training.js';
import { BODY4, TF_LABEL, getTf, tecOf } from './tfGroups.js';
import { PRESETS } from './tfTrain.js';
import { evLevel } from './tfMeets.js';
import { mpw } from './coaching.js';
import { guess, toStars, sureOf } from './seen.js';

/** What they were at: the week, then each of their numbers, to a tenth. @typedef {number[]} Snap */
/** @typedef {'fast' | 'up' | 'slow' | 'stuck' | 'down' | 'new' | 'full'} Pace */
/** @typedef {{ ev: number | 'xc', bar: number, could: number, pace: Pace, why: string }} Line ev: 'xc' is cross country; bar, could: 0 to 1 */
/** @typedef {{ what: string, now: number, trend: '' | 'Up' | 'Down' | 'Same' | 'Not sure yet' }} Read */

export const PACE = /** @type {Record<Pace, string>} */ ({ fast: 'Coming fast', up: 'Coming along', slow: 'Slowly', stuck: 'Stuck', down: 'Going back', new: 'Too early to say', full: 'About there' });
const EVERY = 3, KEEP = 5;
const KEYS = /** @type {(keyof import('../sim/types.js').Ratings)[]} */ (ATTRS.map((x) => x.k));
/** @param {any} a @returns {boolean} */
const tfOf = (a) => !!a.g && a.g !== 'dist';
/** Weeks since the start of everything, counted by the part of the year. @param {{ season: number, part?: string, wi: number }} d */
const nowWk = (d) => d.season * 52 + ({ xc: 0, fall: 0, indoor: 20, outdoor: 32 }[d.part ?? 'xc'] ?? 0) + (d.part === 'fall' ? d.wi * 6 : d.wi);
/** @param {any} a @returns {string[]} */
const partsOf = (a) => (tfOf(a) ? [...BODY4, ...[...new Set([a.ev, ...a.evs].flatMap((e) => tecOf(e)))]] : KEYS);
/** @param {any} a @param {string} k @returns {number} */
const val = (a, k) => (tfOf(a) ? getTf(a.tf, /** @type {any} */ (k)) : a.a[k]);

/** Once a week: now and then what everybody is at is written down. @param {{ season: number, part?: string, wi: number, roster: any[] }} d */
export function keepSnaps(d) {
  const w = nowWk(d);
  for (const a of d.roster) {
    const L = (a.snap ??= []), was = L.at(-1);
    if (was && w - was[0] < EVERY && w >= was[0]) continue;
    a.snap = [...L, [w, ...partsOf(a).map((k) => Math.round(val(a, k) * 10) / 10)]].slice(-KEEP);
  }
}
/** The one to compare with: about two months back, at least two weeks. @param {{ season: number, part?: string, wi: number }} d @param {any} a @returns {Snap | null} */
function then(d, a) { const w = nowWk(d), L = /** @type {Snap[]} */ (a.snap ?? []).filter((s) => w - s[0] >= 2 && w - s[0] <= 26); return L.find((s) => w - s[0] <= 11) ?? L.at(-1) ?? null; }
/** A level in an event, with the parts as they are or were. @param {any} a @param {number | 'xc'} ev @param {Snap | null} [s] */
function levelAt(a, ev, s = null) {
  const P = partsOf(a), at = (/** @type {string} */ k) => (s ? s[P.indexOf(k) + 1] ?? val(a, k) : val(a, k));
  if (!tfOf(a)) { const r = /** @type {any} */ ({ ...a.a, ...Object.fromEntries(KEYS.map((k) => [k, at(k)])) }); return ev === 'xc' || a.g ? ovr(r) : eventFit(/** @type {any} */ ({ ...a, a: r }), ev); }
  const tf = /** @type {any} */ ({ ...a.tf, tec: { ...a.tf.tec } });
  for (const k of P) if (BODY4.includes(/** @type {any} */ (k))) tf[k] = at(k); else tf.tec[k] = at(k);
  return evLevel(/** @type {any} */ ({ id: a.id, sex: a.sex, tf, a: a.a }), Number(ev));
}
/** what counts most in an event, the most first @param {any} a @param {number | 'xc'} ev @returns {string[]} */
function counts(a, ev) {
  if (tfOf(a)) { const e = Number(ev), T = tecOf(e); return a.g === 'thr' ? ['pow', ...T, 'vel'] : a.g === 'spr' ? (e >= 300 && e < 1000 ? ['hold', 'vel', ...T] : ['vel', 'pow', ...T]) : [...T, 'vel', 'spr']; }
  if (ev === 'xc') return ['end', 'hil', 'kck', 'iq'];
  return ev <= 800 ? ['spd', 'kck', 'end'] : ev <= 2000 ? ['end', 'kck', 'spd'] : ['end', 'spd', 'iq'];
}
const LABEL = /** @type {Record<string, string>} */ ({ end: 'holding a pace', spd: 'speed', hil: 'hills', mud: 'soft ground', kck: 'the finish', iq: 'racing smart', con: 'staying steady' });
const WORK = /** @type {Record<string, [string, string]>} */ ({ end: ['threshold', 'tempo work'], spd: ['intervals', 'interval work'], hil: ['hills', 'hill work'], mud: ['terrain', 'trail runs'], kck: ['speed', 'speed work'], iq: ['threshold', 'tempo work'] });
/** @param {string} k */
const label = (k) => LABEL[k] ?? (/** @type {Record<string, string>} */ (TF_LABEL)[k] ?? k).toLowerCase();

/** What's holding them back in an event, the first thing a coach would say, and then the next. @param {any} d @param {any} a @param {number | 'xc'} ev @param {Pace} pace @param {boolean} first the first of their events: what holds them back in all of them is said once */
function holding(d, a, ev, pace, first) {
  /** @type {string[]} */
  const L = [], F = a.sex === 'F', He = F ? 'She' : 'He', his = F ? 'her' : 'his';
  if (a.injury && first) return `Hurt. ${a.injury === 1 ? 'A week' : `${a.injury} weeks`} until ${F ? 'she' : 'he'} can train.`;
  if (first && a.sore) L.push(`Sore. ${He} can't do all of it.`);
  if (first && a.fatigue > 0.8) L.push(`${He}'s worn out. An easy week would do more than a hard one.`);
  if (first && (a.buy ?? 0.6) < 0.35) L.push(`${He} doesn't believe in the plan and does it halfway.`);
  if (first && a.morale < 0.4) L.push(`${He}'s down. It shows in the work.`);
  const parts = counts(a, ev), seen = parts.map((k, i) => ({ k, v: guess(d, a, val(a, k), k) + i * 1.5 })), weak = seen.reduce((p, q) => (q.v < p.v ? q : p)).k, now = guess(d, a, levelAt(a, ev), 'ovr');
  if (guess(d, a, a.pot, 'pot') - now < 3 && a.pot - levelAt(a, ev) < 6) return [...L, `About as good as ${F ? 'she' : 'he'}'ll get at this.`].slice(-2).join(' ');
  if (!tfOf(a)) {
    if (a.miHist) {
      const m = mpw(a), b = Math.round(a.base ?? m), M = MILES[/** @type {'hs' | 'college'} */ (d.tier)];
      if (m && m < b * 0.8 && ev !== 800) L.push(`${m} miles a week, and built for ${b}.`); else if (ev !== 800 && m && m < M.def * 0.6 && a.yr > 1) L.push(`Not many miles yet: ${m} a week.`);
    }
    const w = WORK[weak], H = /** @type {string[]} */ (a.fHist ?? []), key = d.plans?.[a.g === 'dist' ? 'dist' : '']?.preset;
    if (w && a.fHist) {
      const n = H.filter((f) => f === w[0] || (FOCUS[/** @type {'hills'} */ (f)]?.gain ?? {})[/** @type {'hil'} */ (weak)] > 0.1).length;
      L.push(n ? `Needs work on ${label(weak)}. The ${w[1]} is helping.` : `Needs work on ${label(weak)}. No ${w[1]} in ${H.length > 1 ? `${H.length} weeks` : 'a while'}.`);
    } else if (w) L.push(key && Object.keys(PRESETS.dist[key]?.run ?? {}).includes(weak) ? `Needs work on ${label(weak)}. The plan works on it.` : `Needs work on ${label(weak)}. The plan doesn't do much for it.`);
  } else {
    const p = Object.entries(d.plans ?? {}).find(([k]) => k === (a.type === 'long' ? 'long' : a.type === 'hurdler' ? 'hur' : a.g))?.[1], G = /** @type {any} */ (PRESETS)[a.g][p?.preset]?.gain ?? {}, tec = !BODY4.includes(/** @type {any} */ (weak));
    L.push((tec ? G.tec : G[weak]) > 0.15 ? `Needs work on ${label(weak)}. This week's plan works on it.` : `Needs work on ${label(weak)}. The plan now doesn't do much for it.`);
  }
  if (pace === 'fast') L.unshift(tfOf(a) || !a.fHist?.length ? 'The training is working.' : `The ${(FOCUS[/** @type {'hills'} */ (a.fHist.at(-1))]?.label ?? 'training').toLowerCase()} is working.`);
  return L.slice(0, 2).join(' ').replace('{his}', his);
}
/** Each of their events. @param {any} d @param {any} a @param {(number | 'xc')[]} evs @returns {Line[]} */
export function progress(d, a, evs) {
  const s = then(d, a), w = nowWk(d), [lo, hi] = d.tier === 'hs' ? [22, 74] : [44, 90], on = (/** @type {number} */ v) => clamp((v - lo) / (hi - lo), 0.04, 1);
  return evs.map((ev, i) => {
    const now = levelAt(a, ev), per = s ? ((now - levelAt(a, ev, s)) / (w - s[0])) * 4 : 0; // (a month of it)
    /** @type {Pace} */
    const pace = !s ? 'new' : per > 1.3 ? 'fast' : per > 0.5 ? 'up' : per > 0.12 ? 'slow' : per > -0.25 ? 'stuck' : 'down', g = guess(d, a, now, 'ovr'), full = guess(d, a, a.pot, 'pot') - g < 3 && a.pot - now < 6;
    return { ev, bar: on(g), could: Math.max(on(g), on(guess(d, a, a.pot, 'pot'))), pace: full && pace !== 'down' ? 'full' : pace, why: holding(d, a, ev, pace, i === 0) };
  });
}
/** The coach's read: each part in stars, and which way it's going. @param {any} d @param {any} a @returns {Read[]} */
export function read(d, a) {
  const s = then(d, a), P = partsOf(a), w = nowWk(d), sure = sureOf(a);
  const N = /** @type {Record<string, string>} */ ({ end: 'Holding a pace', spd: 'Speed', hil: 'Hills', mud: 'Mud', kck: 'The finish', iq: 'Racing smart', con: 'Steadiness' });
  return P.map((k, i) => {
    const v = val(a, k), by = s ? ((v - s[i + 1]) / (w - s[0])) * 4 : 0;
    return { what: N[k] ?? /** @type {any} */ (TF_LABEL)[k], now: toStars(d.tier, guess(d, a, v, k)), trend: !s || sure === 0 ? 'Not sure yet' : by > 0.45 ? 'Up' : by < -0.35 ? 'Down' : 'Same' };
  });
}
