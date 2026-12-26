// Races of every kind, and a number for each made of every runner's exact state all the way through (tests/sameRace.test.js).
// kinds('/other/checkout') gives the same races from another copy of the game, to compare two engines on many more.
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const mem = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } });

const F = new Float64Array(1), W = new Uint32Array(F.buffer);
/** the bits of a number into a hash: two numbers that differ in the last place give two hashes @param {number} h @param {number | null | undefined} x */
const mix = (h, x) => { F[0] = x ?? -1e300; return Math.imul(Math.imul(h ^ W[0], 16777619) ^ W[1], 16777619); };
const KEEP = ['s', 'l', 'v', 'vEq', 'w', 'lt', 'lv', 'target', 'contact', 'passT', 'es', 'lean', 'curPlace', 'time', 'hop', 'laneBias', 'noise'];

/** @param {any} r */
function press(r, k) {
  const c = r.ctrl, m = k % 997;
  if (k === 40) Object.assign(c, { touched: true, dialSet: true, effort: 1.01 });
  if (m === 100) c.steer = r.idx % 2 ? 1 : -1; else if (m === 118) c.steer = 0;
  if (m === 200) c.effort = 0.97 + (k % 7) / 100;
  if (m === 260) c.follow = true; else if (m === 420) c.follow = false;
  if (m === 460) c.surge = true; else if (m === 475) c.surge = false;
  if (m === 500) c.auto = true; else if (m === 700) c.auto = false;
  if (m === 720) c.steerAssist = false; else if (m === 800) c.steerAssist = true;
  if (m === 820) c.letgo = true; else if (m === 860) c.letgo = false;
  if (k % 131 === 9) c.jump = true;
  if (r.s > 0 && k % 53 === 1) c.dip = true;
}

/** run it to the end and give its number @param {any} race @param {number} dt */
export function fingerprint(race, dt) {
  let h = 2166136261, k = 0;
  const H = race.humans;
  for (; !race.done && k < 60000; k++) {
    for (const r of H) if (!r.done) press(r, k);
    race.step(dt);
    if (k % 6) continue;
    for (const r of race.runners) { for (const f of KEEP) h = mix(h, r[f]); h = mix(h, (r.draft ? 1 : 0) + (r.blocked ? 2 : 0) + (r.bonk ? 4 : 0) + (r.fall ? 8 : 0)); }
    for (const r of race.order) h = mix(h, r.idx);
  }
  const { track } = race;
  for (const a of [track.mudness, track.E, race.passT, track.lines?.c ?? []]) for (const x of a) h = mix(h, x);
  for (const r of race.runners) for (const x of [...r.splits, ...r.kmPlace, r.place, r.falls]) h = mix(h, x);
  for (const e of race.events) h = mix(h, e.t); // (when something was said, not its words: wordsOf)
  return h >>> 0;
}

/** a number for the words of a race run, on from h @param {any} race @param {number} h */
export const wordsOf = (race, h) => { for (const e of race.events) for (const ch of e.text) h = mix(h, ch.charCodeAt(0)); return h >>> 0; };

/** the kinds of race, by name: each made afresh from a seed @param {string} [root] another copy of the game */
export async function kinds(root) {
  const at = (/** @type {string} */ f) => import(root ? pathToFileURL(path.resolve(root, 'js', f)).href : `../js/${f}`);
  const { RNG } = await at('util.js'), { soloRace } = await at('ui/quick.js'), { makeRelayRace } = await at('sim/relay.js'), { courseById } = await at('data/courses.js'), { BASE_LEVEL } = await at('game/fields.js');
  const { buildMpRace } = await at('ui/quickMulti.js');
  const base = { kind: 'xc', track: 'hayward', course: 'vcp', ev: {}, div: 'hsB', field: 'inv', role: 'race', level: 'star', str: 'allround', name: 'Riley Shaw', players: 1, mp: [] };
  const tier = (/** @type {string} */ div) => (div.startsWith('hs') ? 'hs' : div.startsWith('col') ? 'college' : 'pro');
  const solo = (/** @type {object} */ o) => (/** @type {number} */ seed) => soloRace(new RNG(seed), { ...base, ...o });
  const xc = (/** @type {string} */ course, div = 'colM', field = 'champ', o = {}) => solo({ course, div, field, ...o });
  const trk = (/** @type {number} */ ev, div = 'colM', field = 'champ', track = 'hayward', o = {}) => solo({ kind: 'track', track, div, field, ev: { [tier(div)]: ev }, ...o });
  const relay = (/** @type {string} */ rel, div = 'colM', nTeams = 8) => (/** @type {number} */ seed) => makeRelayRace({ course: courseById('hayward'), divKey: div, relay: rel, nTeams, level: BASE_LEVEL[tier(div)] + 6, seed });
  /** @type {Record<string, (seed: number) => any>} */
  const all = {
    shelby210: xc('shelby'), mtsac210: xc('mtsac'), vcp154: xc('vcp', 'hsB', 'champ'), crystal84: xc('crystal', 'hsG', 'inv'), dual: xc('griak', 'hsB', 'dual'), pro: xc('lavern', 'proM', 'champ'),
    watched: xc('vcp', 'hsG', 'inv', { role: 'watch' }), moments: (seed) => Object.assign(xc('mtsac', 'hsB', 'inv')(seed), { moments: true }),
    cuts: xc('mtsac', 'hsB', 'inv', { rules: 'cuts', cuts: 'standard' }), cutsTrack: trk(5000, 'colM', 'champ', 'hayward', { rules: 'cuts', cuts: 'brutal' }),
    t800: trk(800), t1500: trk(1500, 'proW'), mile: trk(1600, 'hsB', 'inv'), steeple: trk(3001), hsSteeple: trk(2001, 'hsG'), oval: trk(3000, 'colW', 'champ', 'armory'), oval1000: trk(1000, 'colM', 'inv', 'bu'), t10000: trk(10000, 'proM'), r4x400: relay('4x400'), r4x800: relay('4x800', 'hsB'), dmr: relay('dmr', 'colW', 12),
    two: (seed) => buildMpRace({ kind: 'xc', place: 'mtsac', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed }, ['red', 'blue'].map((kit, i) => ({ pid: `local${i}`, name: `Person ${i}`, kit, level: 'star', str: 'allround' }))),
  };
  // (an athlete's id has a random part, and a steeplechaser's hurdling comes of the id: the same ids each time, for races made in the same order)
  for (const [k, mk] of Object.entries(all)) all[k] = (seed) => {
    const was = Math.random, rng = new RNG(seed + 77);
    Math.random = () => rng.next();
    try { return mk(seed); } finally { Math.random = was; }
  };
  return all;
}

// node tests/raceKinds.mjs [seed] [dt] [root]: every kind's number, and one for all their words, as JSON
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , seed = '3', dt = '0.1', root = ''] = process.argv, all = await kinds(root), out = /** @type {Record<string, number>} */ ({});
  let words = 2166136261;
  for (const [k, mk] of Object.entries(all)) { const race = mk(+seed); out[k] = fingerprint(race, +dt); words = wordsOf(race, words); }
  out.words = words;
  console.log(JSON.stringify(out));
}
