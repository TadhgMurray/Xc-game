// Hard ground in the wet, in the behind view: a road, a track or a paved path goes darker and shines, with the sky, the trees and what is
// built by it in it, and puddles stand on it and on dirt (chaseGL.js). By code, no photographs.
//
// Only those surfaces, and only while they are wet: they are drawn then with a program of their own, and on a dry day everything is drawn with
// the very program it always was. Nothing is drawn twice for it: what is seen in the ground is the land's own picture of the frame before, each
// pixel looking up the way the light comes to it. The runners in it are their own pictures once more, feet to feet (GroundGL.figure).

import { clamp } from '../util.js';
import { H1 } from './sideView.js';

/** the hardest it has rained yet in each race @type {WeakMap<object, number>} */ const PEAK = new WeakMap();
/** how wet hard ground is to look at, 0 to 1: as the rain is, and nearly so for the rest of a race once it stops. (Not the weather's own wet ground:
 * that is how soft the grass is, from the days before too, and a road is dry by then.)
 * @param {{ state: () => { rain: number, snow: number, snowing: boolean } } | null | undefined} weather the race's
 * @param {string} [still] the course's usual weather, where the race has none */
export function wetness(weather, still) {
  if (!weather) return still === 'rain' ? 0.8 : still === 'drizzle' ? 0.5 : 0;
  const w = weather.state(), rain = w.snowing ? 0 : w.rain, peak = Math.max(rain, PEAK.get(weather) ?? 0);
  if (peak > 0) PEAK.set(weather, peak);
  return (1 - Math.exp(-4.2 * Math.max(rain, peak * 0.75))) * (1 - clamp(w.snow * 3, 0, 1));
}
/** the ground runners are seen in */ const HARD = new Set(['paved', 'track']);
/** how clearly a runner is seen in the ground they run on, 0 to 1 @param {number} wet @param {string} terr @param {number} d how far off (m) */
export const seenBelow = (wet, terr, d) => (wet > 0.05 && d < 28 && HARD.has(terr) ? 0.5 * wet * clamp((28 - d) / 10, 0, 1) : 0);
/** a surface that lets the wet in (gravel, sand, planks): its second share of the course's textures, too small to be drawn */ export const POROUS = 0.003;

const SHINE = `
uniform float uWet; uniform vec3 uCam; uniform vec3 uTop; uniform sampler2D tM; uniform sampler2D tPool;
uniform vec4 uRotM; uniform vec4 uLensM; uniform vec2 uSizeM; // (the lens tM was seen through)
vec3 above(vec3 r) { // what is seen that way: the last frame's land, else the sky
  vec3 sky = mix(uSky, uTop, clamp(r.z * 0.9, 0.0, 0.6));
  float f = dot(r.xy, uRotM.xy), c2 = f * uRotM.z - r.z * uRotM.w, c1 = f * uRotM.w + r.z * uRotM.z, c0 = r.x * uRotM.y - r.y * uRotM.x;
  vec2 q = vec2(uLensM.x + uLensM.z * c0 / c2, uLensM.y - uLensM.z * c1 / c2) * uLensM.w / uSizeM;
  if (q.y < 0.0 || q.x < 0.0 || q.x > 1.0) return sky;
  vec4 m = texture(tM, vec2(q.x, 1.0 - q.y));
  return mix(sky, m.rgb, m.a * smoothstep(0.0, 0.12, q.y));
}
vec3 wetOf(vec3 c, vec4 w, vec3 N) {
  float soil = w.y + w.z, hard = w.x > 0.2 ? 0.0 : clamp(1.0 - w.x - soil, 0.0, 1.0) * (w.y > 0.002 && w.y < 0.004 ? 0.0 : 1.0);
  soil *= 1.0 - step(0.2, w.x);
  if (hard + soil < 0.05 || vD > 110.0) { // (far off: a few rows of it, with the sky in them)
    vec3 e = vP - uCam; float G = 1.0 - min(e.z * e.z / max(dot(e.xy, e.xy), 1.0), 1.0);
    return mix(c * (1.0 - uWet * (hard * 0.2 + soil * 0.12)), uSky, uWet * hard * 0.4 * G * step(vD, 260.0));
  }
  float at = mix(0.68 - 0.08 * uWet, 0.56, hard), any = max(hard, soil);
  vec2 lay = texture(tPool, vP.xy / 64.0).rg; // (how soon water stands there, and a grain)
  float deep = lay.x - at, damp = clamp(deep * 8.0 + 1.0, 0.0, 1.0); // (darker around it, before the water starts)
  if (hard < 0.01 && deep < 0.0) return c * (1.0 - uWet * (0.14 + 0.1 * damp) * soil); // (dirt between its puddles does not shine)
  float red = clamp((max(c.r, c.b) - min(c.g, c.b)) * 4.0 - 0.6, 0.0, 1.0) * hard; // (a red track stays red)
  float lies = clamp(deep * (7.7 + 14.0 * red), 0.0, 1.0); lies *= lies * (3.0 - 2.0 * lies) * clamp((N.z * N.z / dot(N, N) - 0.865) * 9.0, 0.0, 1.0) * any * min(uWet * 2.0, 1.0);
  c *= 1.0 - uWet * (hard * (0.24 - 0.14 * red) + soil * 0.14 + 0.1 * damp * any);
  // (a puddle on it is water, not dust: no red comes through, more of the sky in it, a dark wet rim around it)
  c = mix(c * (1.0 - 0.34 * red * uWet * clamp(deep * 22.0 + 1.0, 0.0, 1.0)), vec3(0.29, 0.28, 0.27), lies * red);
  vec3 d = vP - uCam; float LL = max(dot(d.xy, d.xy), 0.25), g = LL / (LL + d.z * d.z); g *= g;
  float F = uWet * (hard * (0.12 + 0.4 * g) * (1.0 - 0.75 * red) * (1.0 - lies) + lies * (0.28 + 0.44 * g + 0.2 * red));
  if (F < 0.02) return c;
  // (what stands by a course is some 50 m off: what is seen at the ground's own angle turned up is that much further down it)
  float l = inversesqrt(LL), h = -d.z, up = max(h * l - h * 0.04, 0.0) + 0.012;
  float rough = (1.0 - lies) * (0.012 + 0.09 * up) / (1.0 + vD * 0.03);
  vec3 q = above(vec3(d.xy * l, max(up + (lay.y - 0.5) * rough, 0.003)));
  return mix(c, q, F);
}
`;
/** the ground's fragment shader for those surfaces in the wet @param {string} fs its dry one */
export function wetShader(fs) {
  const end = '  c = mix(c, uSnowC, uFog.z);';
  return fs.replace('void main() {', `${SHINE}void main() {`).replace(end, `  c = wetOf(c, gW, gN);\n${end}`);
}
export const WET_UNIFORMS = ['uWet', 'uTop', 'tM', 'tPool', 'uRotM', 'uLensM', 'uSizeM'];

/** Where water stands: 64 m of ground a side that meets itself, four texels a meter, the higher the sooner under it, and a grain. (Looked up: worked out for each
 * pixel, it was most of what wet ground cost.) */
export function poolMap(N = 256) {
  const out = new Uint8Array(N * N * 2), M = [[20, 0.7], [64, 0.3]].map(([n, k]) => ({ n, k, v: Array.from({ length: n * n }, (_, i) => H1(i % n, Math.floor(i / n) + n * 7)) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let t = 0;
    for (const { n, k, v } of M) {
      const a = (x * n) / N, b = (y * n) / N, i = Math.floor(a), j = Math.floor(b), i2 = (i + 1) % n, j2 = ((j + 1) % n) * n, f = (a - i) ** 2 * (3 - 2 * (a - i)), g = (b - j) ** 2 * (3 - 2 * (b - j));
      t += k * ((v[j * n + i] * (1 - f) + v[j * n + i2] * f) * (1 - g) + (v[j2 + i] * (1 - f) + v[j2 + i2] * f) * g);
    }
    out[(y * N + x) * 2] = Math.round(t * 255); out[(y * N + x) * 2 + 1] = H1(x, y + 901) * 256;
  }
  return out;
}

/** The land's picture as last drawn, and the lens it was seen through. */
export class LastLand {
  /** @param {WebGL2RenderingContext} gl */
  constructor(gl) {
    this.gl = gl; /** @type {WebGLTexture | null} */ this.t = null; this.w = 0; this.h = 0;
    this.rot = [1, 0, 1, 0]; this.lens = [0, 0, 1, 1];
    /** where water stands */ this.pool = gl.createTexture();
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.pool);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 256, 256, 0, gl.RG, gl.UNSIGNED_BYTE, poolMap()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0);
  }
  /** the picture just drawn kept, as far down as anything is looked up in it @param {number} w @param {number} h @param {number[]} rot @param {number[]} lens (the vertex shader's uRot and uLens) */
  keep(w, h, rot, lens) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE14);
    if (w !== this.w || h !== this.h || !this.t) {
      if (this.t) gl.deleteTexture(this.t);
      this.t = gl.createTexture(); this.w = w; this.h = h;
      gl.bindTexture(gl.TEXTURE_2D, this.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    } else gl.bindTexture(gl.TEXTURE_2D, this.t);
    const flat = lens[1] - (lens[2] * rot[3]) / rot[2], y0 = clamp(Math.floor(h - flat * lens[3]) - 4, 0, h - 1); // (the level row: nothing under it)
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, y0, 0, y0, w, h - y0);
    this.rot = rot; this.lens = lens;
    gl.activeTexture(gl.TEXTURE0);
  }
}
