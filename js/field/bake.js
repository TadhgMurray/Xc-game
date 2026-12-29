// The stadium behind a field event: the game's own picture of it, taken once from where the event is watched, at the size its pixels are
// drawn. The runways and pits by the straights come from the race's side view, the rest from the behind view stood in the middle of the field.
import { Scene } from '../render/scene.js';
import { infieldOf, W2 } from '../render/trackChase.js';
import { Race } from '../sim/race.js';
import { makeField } from '../game/fields.js';
import { RNG } from '../util.js';

/** @typedef {import('./figure.js').Cam} Cam */
/** @typedef {import('../ui/screenTypes.js').Course} Course */
/** @typedef {'side' | 'high' | 'vault' | 'ring' | 'put' | 'near' | 'far' | 'deep' | 'camp'} View side: the runway; ring, put: from behind the thrower; near, far, deep: out where it lands; camp: where they wait between goes (camp.js) */
/** @typedef {{ cv: HTMLCanvasElement, C: Cam, surf: string, indoor: boolean }} Picture */

/** how many of a picture's own units one of its pixels is; how high a picture is */
export const ART = 2, H = 690;
/** the side view's: how wide, how near, and where its middle is */
const SIDE = { W: 5000, near: 1.55, at: -7 };
/** from a place in the field: from, to, in the field's own meters (outdoors) @type {Record<string, { W: number, cam: [number, number, number], look: [number, number, number], F?: number, cx?: number, cyS?: number, cs: number }>} */
const FROM = {
  high: { W: 2900, cam: [34, -21, 1.7], look: [48.4, -0.6, 1.75], F: 2450, cx: 1950, cyS: 280, cs: 60 },
  vault: { W: 3000, cam: [45.5, -21, 1.9], look: [45.5, 0, 1.9], F: 1150, cx: 2250, cyS: 440, cs: 60 },
  camp: { W: 2400, cam: [8, -12.5, 1.9], look: [8, 0, 1.9], F: 1150, cx: 1200, cyS: 168, cs: 60 },
  ring: { W: 1650, cam: [-61, -8, 3.3], look: [-41, -8, -0.2], cs: 290 },
  put: { W: 1650, cam: [-60, -8, 4.2], look: [-41, -8, -1.2], cs: 290 },
  near: { W: 1650, cam: [-46, -8, 9], look: [-18, -8, 0], cs: 290 },
  far: { W: 1650, cam: [-24, -8, 9], look: [4, -8, 0], cs: 290 },
  deep: { W: 1650, cam: [-4, -8, 9], look: [24, -8, 0], cs: 290 },
};
/** under a roof the high jump and the ring are in other places: what the field's own are moved by @type {Record<string, [number, number]>} */
const ROOF = { high: [-22.5, 0], vault: [-22.5, 0], ring: [25.5, 8], put: [25.5, 8] };
/** how near nobody else stands about: what's painted for the event would go over them, m @type {Record<string, number>} */
const CLEAR = { high: 34, vault: 24, camp: 24 };
const nap = () => new Promise((r) => { setTimeout(r, 0); });

/** a race there that's never run, for its place, hour and weather @param {Course} course @param {string} [hour] */
function raceAt(course, hour) {
  const f = makeField(new RNG(5), { divKey: 'hsB', nTeams: 2, level: 60, include: [] });
  const race = new Race({ course, divKey: 'hsB', distance: 1600, entrants: f.entrants.slice(0, 2), teams: f.teams, playerIds: [], seed: 5, meetName: 'Field', .../** @type {{}} */ (hour ? { hour } : {}) });
  race.weather = null; return race;
}
/** @param {number} W */
function blank(W) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  Object.defineProperty(cv, 'clientWidth', { value: W }); Object.defineProperty(cv, 'clientHeight', { value: H }); return cv;
}
/** a picture made of squares brought down to a pixel each; where in it the first whole square is @param {HTMLCanvasElement} cv @returns {{ cv: HTMLCanvasElement, ox: number, oy: number }} */
function small(cv) {
  const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), w = Math.min(400, cv.width), d = new Uint32Array(x.getImageData(0, 0, w, H).data.buffer); let best = Infinity, ox = 0, oy = 0;
  const odd = (/** @type {number} */ a, /** @type {number} */ b) => { let n = 0; for (let y = b; y + 1 < H; y += ART) for (let X = a; X + 1 < w; X += ART) { const i = y * w + X, c = d[i]; if (d[i + 1] !== c || d[i + w] !== c || d[i + w + 1] !== c) n++; } return n; };
  for (let i = 0; i < ART * ART; i++) { const n = odd(i % ART, Math.floor(i / ART)); if (n < best) { best = n; ox = i % ART; oy = Math.floor(i / ART); } }
  const o = document.createElement('canvas'), W = Math.floor((cv.width - ox) / ART), h = H / ART; o.width = W; o.height = h; const q = /** @type {CanvasRenderingContext2D} */ (o.getContext('2d', { willReadFrequently: true }));
  q.imageSmoothingEnabled = false; q.drawImage(cv, ox, oy, W * ART, h * ART, 0, 0, W, h); if (oy) q.drawImage(o, 0, h - 2, W, 1, 0, h - 1, W, 1); // (the row that fell off the foot)
  return { cv: o, ox, oy };
}

/** @param {any} s the scene @param {any} race @returns {Promise<(ox: number, oy: number, W: number) => Cam>} */
async function fromSide(s, race) {
  const V = SIDE, lap = s.geom.lap; race.runners.length = 0; s.insetBottom = -180;
  const at = (lap - 30 + V.at - s.track.offset + lap * 2) % lap; s.fixedS = at; s.follow = { s: at, dep: 0 }; s.zoom = s.zoomTarget = 1; s.resize(true); s.camS = at; s.exSnap = true;
  for (let i = 0; i < 30; i++) { s.frame(0.05); if (i % 4 === 3) await nap(); }
  const w = s.track.widthAt(at), { ppm, dpm } = s, base = s.gy(at);
  return (ox, oy, W) => ({ side: true, line: W / 2 + (-V.at - 2) * ppm - ox, ppm, dpm, base: base - oy, way: w + (race.course.indoor ? 1.6 : 2.35) });
}
/** @param {any} s @param {any} race @param {View} view @returns {Promise<(ox: number, oy: number, W: number) => Cam>} */
async function fromField(s, race, view) {
  const V = FROM[view], o = /** @type {[number, number]} */ (race.course.indoor ? ROOF[view] ?? [0, 0] : [0, 0]), F = V.F ?? 1023, cx = V.cx ?? 825, cyS = V.cyS ?? 303.6;
  for (let i = 0; i < 4000 && !s.warmUp(20); i++) await nap();
  const ch = s.chase, items = ch.itemsFrom, lens = ch.lens, I = infieldOf(ch), put = (/** @type {[number, number, number]} */ [al, ac, z]) => [...W2(I, al + o[0], ac + o[1]), I.z + z];
  const [x, y, z] = put(V.cam), [lx, ly, lz] = put(V.look), pitch = Math.atan2(z - lz, Math.hypot(lx - x, ly - y));
  ch.runnersFrom = () => {}; ch.snap = () => {};
  ch.itemsFrom = function own(/** @type {unknown[]} */ ...a) { return items.apply(this, a).filter((/** @type {{ k: string, d?: number }} */ i) => i.k !== 'cage' && i.k !== 'finish' && !(i.k === 'scn' && (i.d ?? 99) < (CLEAR[view] ?? 0))); };
  ch.lens = function own(/** @type {number} */ W, /** @type {number} */ Hv) { lens.call(this, W, Hv); this.F = F; this.cx = cx; this.cyS = cyS; };
  ch.setCamera = function own() { Object.assign(this, { cs: Math.min(V.cs, s.geom.lap * 0.7), lat: 0, roll: 0, yaw: Math.atan2(ly - y, lx - x), pitch, cam: { x, y, z } }); return s.follow; };
  for (let i = 0; i < 4; i++) { s.frame(0.016); await nap(); }
  const cam = /** @type {[number, number, number]} */ ([V.cam[0] + o[0], V.cam[1] + o[1], V.cam[2]]), yaw = Math.atan2(V.look[1] - V.cam[1], V.look[0] - V.cam[0]);
  return (ox, oy) => ({ cam, yaw, pitch, F, cx: cx - ox, cyS: cyS - oy, o });
}

/** pictures already taken, the last few @type {Map<string, Promise<Picture>>} */
const taken = new Map();
/** @param {View} view @param {Course} course @param {string} [hour] @returns {Promise<Picture>} */
export function bake(view, course, hour = '') {
  const key = `${view}|${course.id}|${hour}`, had = taken.get(key); if (had) return had;
  const p = take(view, course, hour).catch((e) => { taken.delete(key); throw e; }); taken.set(key, p);
  if (taken.size > 6) taken.delete(/** @type {string} */ (taken.keys().next().value)); return p;
}
/** @param {View} view @param {Course} course @param {string} hour @returns {Promise<Picture>} */
async function take(view, course, hour) {
  const side = view === 'side', W = side ? SIDE.W : FROM[view].W, race = raceAt(course, hour), big = blank(W), s = /** @type {any} */ (new Scene(big, /** @type {any} */ ({ noPrewarm: true, res: 1, dpr: 1, sideOnly: side })));
  try {
    s.opts.artW = () => ART * 440; if (side) s.opts.near = SIDE.near; else { s.view = 'chase'; s.follow = race.runners[0]; s.insetBottom = 0; }
    s.setRace(race); s.tagged = () => []; const cam = await (side ? fromSide(s, race) : fromField(s, race, view)), { cv, ox, oy } = small(big);
    return { cv, C: cam(ox, oy, W), surf: /** @type {{ surface?: string }} */ (course).surface ?? '#b5523b', indoor: !!course.indoor };
  } finally { s.dispose(); }
}
