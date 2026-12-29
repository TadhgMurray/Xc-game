// The low sun of a morning's or an evening's race (light.js): how strong it is that day, its disc in the sky, and what its
// light does to the picture. The light is part of the palette pass (gpuQuant.js, or here where that is done in
// JavaScript): shadows a little cooler, bright things a little warmer, and gold on what stands around the sun, less and
// less with distance from it, dithered, so it has no edge anywhere. By day nothing here is used.
import { clamp, hashStr, hexToRgb } from '../util.js';
import { darken, darkOf, Q } from './lightOver.js';

/** @typedef {import('./scene.js').Scene} Scene */

/** how strong the sun is: through haze, thin cloud or mist; in a clear sky; and now and then in a very clear one */
export const SUN = { soft: 0.65, clear: 1, bright: 2 };
/** by what the forecast calls it (fc.sun); one that doesn't say: from its sky, below @type {Record<string, number>} */ const CALLED = { none: 0, hazy: SUN.soft, misty: SUN.soft, clear: SUN.clear, bright: SUN.bright };
/** a very clear morning or evening with the course running at the sun has the bright one this seldom: 1 in */ export const RARE = 6;
/** seconds of looking straight at the bright one until it is no more than the clear one */ const TIRES = 9;
/** how far over the horizon it stands, in parts of the lens's length */ const UP = { morning: 0.12, evening: 0.09 };

/** what the picture is multiplied by, from its darkest (s) to its brightest (h): red, green, blue */
const GRADE = {
  morning: { s: [0.9, 0.95, 1.05], h: [1.04, 1.02, 0.97] },
  evening: { s: [0.89, 0.89, 1.02], h: [1.09, 1.01, 0.88] },
};
/** the same with the sun behind cloud */ const DULL = { morning: [0.95, 0.96, 0.98], evening: [0.85, 0.86, 0.9] };
/** its light on what stands around it */ const GOLD = { morning: [255, 226, 180], evening: [255, 190, 110] };

/** the color that comes out as this one in that light @param {'morning' | 'evening'} hour @param {string} hex */
export function before(hour, hex) {
  const { s, h } = GRADE[hour];
  return `#${hexToRgb(hex).map((v, i) => {
    const y = v / 255, a = h[i] - s[i], x = Math.abs(a) < 1e-6 ? y / s[i] : (Math.sqrt(s[i] * s[i] + 4 * a * y) - s[i]) / (2 * a);
    return Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0');
  }).join('')}`;
}

/** whether a course runs at the sun for a good part of its way @param {{ n: number, TX: Float32Array, TY: Float32Array }} plan @param {number} az */
function atSun({ n, TX, TY }, az) {
  const c = Math.cos(az), s = Math.sin(az);
  let some = 0;
  for (let i = 0; i < n; i++) if (TX[i] * c + TY[i] * s > 0.9) some++;
  return some > n * 0.06; // (WakeMed's, where it was first seen and liked, is 8% of it)
}
/** @type {WeakMap<object, number>} */ const POWER = new WeakMap();
/** How strong a race's sun is (SUN; 0: none). Settled by its own forecast, so the same race has the same one for everybody. @param {Scene} sc */
export function sunPower(sc) {
  const race = /** @type {any} */ (sc.race);
  let p = POWER.get(race);
  if (p === undefined) {
    const fc = race.weather?.fc, sky = fc?.sky ?? sc.course.weather, kind = fc?.type ?? 'clear';
    const named = CALLED[fc?.sun ?? ''], hazy = sky !== 'clear' || kind !== 'clear' || sc.light.fog.low > 0;
    p = named ?? (hazy ? SUN.soft : SUN.clear);
    const very = named === undefined ? !hazy && fc && hashStr(`sun ${sc.course.id} ${fc.wind.to} ${fc.ground} ${fc.temp}`) % RARE === 0 : named === SUN.bright;
    if (p === SUN.bright) p = SUN.clear;
    if (very && !sc.course.track && race.plan && atSun(race.plan, sc.theme.sun[0] * Math.PI * 2)) p = SUN.bright;
    POWER.set(race, p);
  }
  return p;
}

/**
 * The light over one frame. s, h: GRADE's; x, y: the sun; r: how far its gold reaches; hz, end: the horizon's row, and over
 * how many under it the gold ends (art pixels all); k: how strong each of its colors is
 * @typedef {{ s: number[], h: number[], x: number, y: number, r: number, hz: number, end: number, k: number[], dark?: ImageData | null }} Look dark: at night, in place of all that, what to multiply by (lightOver.js)
 */
/** the one there is @type {Look} */ const LOOK = { s: [1, 1, 1], h: [1, 1, 1], x: 0, y: 0, r: 1, hz: 0, end: 1, k: [0, 0, 0] };
/** and a night's @type {Look} */ const NIGHT = { ...LOOK, dark: null };

/** the strengths DISC and KIND are given for */ const FOR = [0.65, 1, 2];
const at = (/** @type {number[][]} */ C, /** @type {number} */ p) => {
  const i = p < FOR[1] ? 0 : 1, t = (p - FOR[i]) / (FOR[i + 1] - FOR[i]);
  return C[i].map((v, k) => v + (C[i + 1][k] - v) * clamp(t, 0, 1));
};
/** its disc's color; then how big (art pixels), how strong the ring around it, how strong its gold, and how far that reaches (in parts of the picture's height) */
const DISC = [[255, 222, 160], [255, 240, 196], [255, 250, 226]], KIND = [[3.4, 0.28, 0.42, 1], [3.4, 0.4, 0.62, 1.05], [7.5, 0.5, 1, 2.1]];

/** What is built hides it, from x0 to x1 across the picture and down from its top: so its light isn't laid over the walls in front of it. It goes and
 * comes as they pass @param {import('./scene.js').Scene} sc @param {number} x0 @param {number} x1 @param {number} top */
export function hideSun(sc, x0, x1, top) {
  const S = sc.sun, rim = 0.04 * sc.W;
  if (S?.clear > 0) S.hid = Math.max(S.hid, clamp(Math.min(S.x - x0, x1 - S.x) / rim + 0.5, 0, 1) * clamp((S.y - top) / rim + 0.5, 0, 1));
}
/**
 * The sun's disc in the sky, and where it is kept for the frame's light. @param {Scene} sc @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, hz: number, f: number, ahead: boolean, clear: number }} o x: across the picture; hz: the horizon; f: the lens's
 * length; ahead: the runners go straight at it; clear: how clear the sky is now, 0 to 1
 */
export function drawSun(sc, ctx, { x, hz, f, ahead, clear }) {
  const most = sunPower(sc), S = sc.sun;
  S.long = clamp(S.long + (ahead ? sc.dtLast / TIRES : -sc.dtLast / (2 * TIRES)), 0, 1);
  const p = most > SUN.clear ? most + (SUN.clear - most) * S.long * S.long * (3 - 2 * S.long) : most, [r, ring] = at(KIND, p), a = 1 / sc.dpr;
  if (!most) clear = 0;
  S.p = p; S.x = x; S.y = hz - UP[/** @type {'morning' | 'evening'} */ (sc.light.hour)] * f; S.clear = clear; S.hid = 0;
  if (clear < 0.02 || x < -40 * a || x > sc.W + 40 * a) return;
  const cx = (Math.round(x / a) + 0.5) * a, cy = (Math.round(S.y / a) + 0.5) * a, col = at(DISC, p).map(Math.round).join();
  for (const [by, al] of [[1.9, ring], [1, 0.96]]) {
    ctx.fillStyle = `rgba(${col},${(al * clear).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(cx, cy, r * by * a, 0, 7); ctx.fill();
  }
}
/** The gold of it in the side view's sky, before anything that stands there. @param {Scene} sc @param {CanvasRenderingContext2D} ctx @param {{ x: number, hz: number, f: number, clear: number }} o as drawSun's */
export function sunSky(sc, ctx, { x, hz, f, clear }) {
  const p = sunPower(sc), hour = /** @type {'morning' | 'evening'} */ (sc.light.hour), [, , k, reach] = at(KIND, p);
  if (!p || clear < 0.02) return;
  const y = hz - UP[hour] * f, r = reach * (sc.H - sc.insetBottom), g = ctx.createRadialGradient(x, y, 0, x, y, r), was = ctx.globalCompositeOperation;
  for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgb(${GOLD[hour].map((v) => Math.round(v * k * clear * (1 - i / 8) ** 2)).join()})`);
  ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(0, 0, sc.W, hz + 4); ctx.globalCompositeOperation = was;
}
/** This frame's light (null: none, by day or indoors). @param {Scene} sc @param {number} hz the horizon, down the page @returns {Look | null} */
export function lookOf(sc, hz) {
  const hour = sc.light.hour, S = sc.sun;
  const dark = darkOf(sc, hz);
  if (dark) { NIGHT.dark = dark; return NIGHT; }
  if (sc.course.indoor || (hour !== 'morning' && hour !== 'evening')) return null;
  const { s, h } = GRADE[hour], D = DULL[hour], L = LOOK, d = sc.dpr, H = (sc.H - sc.insetBottom) * d, [, , k, reach] = at(KIND, S.p), ov = 1 - S.clear;
  for (let i = 0; i < 3; i++) { L.s[i] = s[i] + (D[i] - s[i]) * ov; L.h[i] = h[i] + (D[i] - h[i]) * ov; L.k[i] = (GOLD[hour][i] / 255) * k * S.clear * (1 - (S.hid ?? 0)); }
  // (from the side the sun stands still and the country goes by it: its gold on the trees and hills was a patch of the screen, and each changed color going
  // through it. There it is in the sky alone: sunSky)
  if (sc.view !== 'chase') L.k[0] = L.k[1] = L.k[2] = 0;
  L.x = S.x * d; L.y = S.y * d; L.r = reach * H; L.hz = hz * d; L.end = (0.16 - 0.06 * clamp(S.p - SUN.clear, 0, 1)) * H; // (the bright one's sooner: not over the runners)
  return L;
}

/** in how many steps the gold ends */ const STEPS = 24;
/** the same as in the shader, 0 to under 1 */ const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16);
/** that light in WebGL (either kind): o the color, q its art pixel, from the top left */
export const LOOK_GLSL = `uniform vec4 gs;uniform vec4 gh;uniform vec4 sun;uniform vec3 gold;uniform sampler2D dark;
#if __VERSION__ >= 300
#define DARK texture
#else
#define DARK texture2D
#endif
float b2(vec2 a){return fract(a.x*0.5+a.y*0.75);}
vec3 low(vec3 o,vec2 q){
  if(gs.w<0.5)return o;
  if(gs.w>1.5)return o*DARK(dark,(q+0.5)*gs.xy).rgb;
  o=min(o*(gs.rgb+gh.rgb*o),1.0);
  float k=max(0.0,1.0-length((q-sun.xy)*sun.z));
  k*=k*clamp((sun.w-q.y)*gh.w+1.0,0.0,1.0);
  vec2 m=mod(q,4.0);
  k=floor(k*${STEPS}.0+b2(floor(m*0.5))*0.25+b2(mod(m,2.0)))/${STEPS}.0;
  return 1.0-(1.0-o)*(1.0-gold*k);
}`;
/** its numbers to a program in use @param {WebGLRenderingContext} gl @param {(name: string) => WebGLUniformLocation | null} u @param {Look | null} L */
export function sendLook(gl, u, L) {
  if (L?.dark) { gl.uniform4f(u('gs'), 1 / (L.dark.width * Q), 1 / (L.dark.height * Q), 0, 2); return; }
  gl.uniform4f(u('gs'), L ? L.s[0] : 1, L ? L.s[1] : 1, L ? L.s[2] : 1, L ? 1 : 0);
  if (!L) return;
  gl.uniform4f(u('gh'), L.h[0] - L.s[0], L.h[1] - L.s[1], L.h[2] - L.s[2], 1 / L.end);
  gl.uniform4f(u('sun'), L.x, L.y, 1 / L.r, L.hz); gl.uniform3f(u('gold'), L.k[0], L.k[1], L.k[2]);
}

/** (each where it goes in a pixel) */ const T = new Int32Array((STEPS + 1) * 768), FALL = Float32Array.from({ length: 1026 }, (_, i) => (1 - Math.sqrt(Math.min(1, i / 1024))) ** 2 * STEPS);
let made = '';
/** what each shade of red, green and blue becomes, with no gold on it and with each step of it @param {Look} L */
function tables(L) {
  const key = `${L.s.join()}|${L.h.join()}|${L.k.join()}`;
  if (made === key) return;
  made = key;
  for (let i = 0; i < 3; i++) for (let v = 0; v < 256; v++) {
    const c = v / 255, o = 1 - Math.min(1, c * (L.s[i] + (L.h[i] - L.s[i]) * c));
    for (let n = 0; n <= STEPS; n++) T[n * 768 + i * 256 + v] = (Math.round(255 * (1 - o * (1 - (L.k[i] * n) / STEPS))) << (8 * i)) | (i ? 0 : 0xff000000);
  }
}
/** The light over a picture's pixels, in place. @param {ImageData} img @param {Look} L */
export function lookOver(img, L) {
  if (L.dark) { darken(img, L.dark); return; }
  const w = img.width, h = img.height, P = new Int32Array(img.data.buffer, img.data.byteOffset, w * h), z = 1024 / (L.r * L.r);
  tables(L);
  for (let y = 0, i = 0; y < h; y++) {
    const dy = y - L.y, far = L.r * L.r - dy * dy, fade = clamp((L.hz - y) / L.end + 1, 0, 1), half = far > 0 && fade > 0 ? Math.sqrt(far) : -1, b = (y & 3) * 4;
    const x0 = half < 0 ? w : clamp(Math.ceil(L.x - half), 0, w), x1 = half < 0 ? w : clamp(Math.floor(L.x + half) + 1, x0, w);
    let last = 0, put = 0; // (no pixel is 0: all are solid)
    for (let x = 0; x < w; x++, i++) {
      const v = P[i];
      if (x >= x0 && x < x1) {
        const dx = x - L.x, o = ((FALL[((dx * dx + dy * dy) * z) | 0] * fade + BAYER[b + (x & 3)]) | 0) * 768;
        P[i] = T[o + 512 + ((v >> 16) & 255)] | T[o + 256 + ((v >> 8) & 255)] | T[o + (v & 255)];
        continue;
      }
      if (v !== last) { last = v; put = T[512 + ((v >> 16) & 255)] | T[256 + ((v >> 8) & 255)] | T[v & 255]; }
      P[i] = put;
    }
  }
}
