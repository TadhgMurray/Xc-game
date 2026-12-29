// @ts-check
// A stadium's ground in the behind view, each pixel looked up where its own ray meets it: the lanes and their lines, the apron, and the grass inside with
// all that is laid on it. Filled as strips it was one flat color, and its lines, none thinner than a pixel, ran together into white on the far bend. A
// line here covers as much of a pixel as it does of the ground there. On the graphics card; where there is none the strips are drawn as they were.
import { hexToRgb, shade } from '../util.js';

/** @typedef {{ cx: number, cy: number, ux: number, uy: number, nx: number, ny: number, Rk: number, sh: number, z: number }} Frame2 */
/**
 * @typedef {{ I: Frame2, cam: { x: number, y: number, z: number }, rot: [number, number, number, number], F: number, c: [number, number], lanes: number, laneW: number,
 *   horizon: number, bottom: number, surf: string, grass: string, sky: string, wetSky: string, wet: number, fogD: number, fogK: number, field: HTMLCanvasElement, half: [number, number], far: Far }} Look
 * rot: cos and sin of the yaw, cos and sin of the pitch. field: what is laid on the grass, from above, half: half as long and half as wide as that is (m)
 */

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform vec4 uMap; uniform vec4 uRot; uniform vec4 uCam; uniform vec4 uAx; uniform vec4 uOval; uniform vec4 uFog; uniform vec3 uSky, uWetSky, uSurf, uGrass; uniform float uWet; uniform vec2 uHalf;
uniform sampler2D uField; uniform highp sampler2D uFar; uniform vec2 uWide; out vec4 o;
float h2(vec2 p) { uvec2 q = uvec2(ivec2(p)) * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; return float(n >> 8) / 16777216.; }
float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y) - .5; }
// how much is left of a pattern so fine when a pixel covers this much of it
float left(float size, float foot) { return clamp(1.6 - 2. * foot / size, 0., 1.); }
float run(float x, float w) { return floor(x) * w + min(fract(x), w); }
// the share of [q - f/2, q + f/2] between a and b
float span(float q, float f, float a, float b) { return clamp((min(q + f * .5, b) - max(q - f * .5, a)) / f, 0., 1.); }
void main() {
  vec2 s = vec2(gl_FragCoord.x, uMap.w - gl_FragCoord.y); s = (s - uMap.xy) * uMap.z; // (over the focal length, from the center of view)
  float X = s.x, Y = -s.y, den = uRot.w - Y * uRot.z; if (den <= 1e-5) { o = vec4(0.); return; }
  float d = uCam.z / den, fwd = d * (uRot.z + Y * uRot.w), rt = d * X;
  vec2 w = uCam.xy + vec2(fwd * uRot.x + rt * uRot.y, fwd * uRot.y - rt * uRot.x), P = vec2(dot(w, uAx.xy), dot(w, uAx.zw));
  vec2 dx = dFdx(P), dy = dFdy(P);
  if (abs(P.x) > uWide.x || abs(P.y) > uWide.y) { o = vec4(0.); return; }
  float q = texture(uFar, P / (2. * uWide) + .5).r, W = uOval.z * uOval.w, f = max(fwidth(q), 1e-4), g = max(length(dx), length(dy)), g1 = min(length(dx), length(dy));
  float outer = 1. - span(q, f, W + 3., 1e6); if (outer <= 0.) { o = vec4(0.); return; }
  float air = clamp(d / uFog.x, 0., 1.) * uFog.y, graze = clamp(1. - den / 0.14, 0., 1.);
  // --- the rubber: its grain, patches a hand and a stride across, the lanes a shade apart, the inside two worn
  float grain = (h2(floor(P * 55.)) - .5) * .17 * left(.018, g) + vn(P * 21.) * .12 * left(.048, g) + vn(P * 5.) * .05 * left(.2, g) + vn(P * .9) * .045 * left(1.1, g) + vn(P * .17) * .05;
  float lane = q / uOval.w, own = q > 0. && q < W ? (h2(vec2(floor(lane) + 7., 3.)) - .5) * .035 * left(1.2, f) : 0.;
  float wear = -.10 * exp(-pow((lane - .42) / .30, 2.)) - .05 * exp(-pow((lane - 1.4) / .34, 2.));
  vec3 rub = uSurf * (1. + grain + own + (q > 0. ? wear : 0.));
  rub = mix(rub, rub * .88, span(q, f, W, 1e6));
  rub = mix(rub, uSky, .13 * graze * graze);
  rub = mix(rub, mix(rub * (1. - .24 * uWet), uWetSky, uWet * (.05 + .33 * clamp(d / 70., 0., 1.))), step(.02, uWet));
  // --- the lines: 5 cm wide, a pixel no whiter than its share of one, and a little over (paint that thin still reads from far off)
  float lw = .05 / uOval.w, x = lane + lw * .5, fl = f / uOval.w, in0 = clamp((x - lw * 2.) / max(fl, 1e-4), 0., 1.) * clamp((uOval.z + lw * 2. - x) / max(fl, 1e-4), 0., 1.);
  float ln = (run(x + fl * .5, lw) - run(x - fl * .5, lw)) / fl * in0; ln = min(1., ln * (1. + .9 * clamp(fl * 6. - .3, 0., 1.)));
  vec3 paint = vec3(.955, .945, .91) * (1. + grain * .5);
  rub = mix(rub, paint, ln * .96);
  // --- the grass: mown in bands, each way the mower went a shade apart, blades near by and patches farther off
  float band = sin(P.x * 3.14159265 / 5.5 + vn(P * 3.) * .12), bw = clamp(band * 5.5 / max(3.14159 * max(abs(dx.x), abs(dy.x)), .06), -1., 1.) * left(9., max(abs(dx.x), abs(dy.x)));
  float gr = (h2(floor(P * vec2(46., 90.))) - .5) * .20 * left(.02, g) + vn(P * vec2(17., 34.)) * .22 * left(.055, g) + vn(P * 4.) * .12 * left(.25, g) + vn(P * .7) * .09 * left(1.4, g) + vn(P * .11) * .10;
  vec3 turf = uGrass * (1. + gr + .055 * bw); turf = mix(turf, turf * vec3(1.12, 1.03, .78), clamp(.25 + vn(P * .35 + 9.) * .9, 0., .5) * .6);
  turf = mix(turf, turf * 1.1, .5 * graze);
  // --- what is laid on it
  vec4 t = texture(uField, P / (2. * uHalf) + .5); t.rgb *= 1. + grain;
  turf = turf * (1. - t.a) + t.rgb;
  vec3 c = mix(rub, turf, span(q, f, -1e6, -.02));
  c = mix(c, vec3(.17, .21, .16), .75 * span(q, f, -.20, -.05)); c = mix(c, vec3(.965, .965, .945), span(q, f, -.055, .025)); // (the curb, and its shadow)
  c = mix(c, uSky, air);
  o = vec4(clamp(c, 0., 1.) * outer, outer);
}`;

/** how far each place is from the curb, inside it less than nothing: w by h of them, wide: half of what they take in, along and across (m) @typedef {{ d: Float32Array, w: number, h: number, wide: [number, number] }} Far */
/** how far past the curb it is known (m) */ const PAST = 16;
/**
 * How far every place in and around an oval is from its curb. (From the line as it is drawn: it eases into its bends, so no two half circles fit it.)
 * @param {Frame2} I @param {[number, number][]} curb around it once, a meter or so apart @returns {Far}
 */
export function farFrom(I, curb) {
  const n = curb.length, X = curb.map(([x, y]) => (x - I.cx) * I.ux + (y - I.cy) * I.uy), Y = curb.map(([x, y]) => (x - I.cx) * I.nx + (y - I.cy) * I.ny);
  const wide = /** @type {[number, number]} */ ([Math.max(...X.map(Math.abs)) + PAST, Math.max(...Y.map(Math.abs)) + PAST]), w = 512, h = 256, d = new Float32Array(w * h);
  const turn = Math.sign(X.reduce((a, x, i) => a + x * Y[(i + 1) % n] - X[(i + 1) % n] * Y[i], 0)) || 1;
  for (let j = 0; j < h; j++) {
    const y = ((j + 0.5) / h * 2 - 1) * wide[1];
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w * 2 - 1) * wide[0];
      let best = 1e9, sd = 0, at = 0;
      for (let k = 0; k < n; k += 8) { const e = (X[k] - x) ** 2 + (Y[k] - y) ** 2; if (e < best) { best = e; at = k; } }
      best = 1e9;
      for (let m = -9; m <= 9; m++) {
        const k = (at + m + n) % n, l = (k + 1) % n, ex = X[l] - X[k], ey = Y[l] - Y[k], px = x - X[k], py = y - Y[k], t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey))), e = (px - ex * t) ** 2 + (py - ey * t) ** 2;
        if (e < best) { best = e; sd = (ex * py - ey * px) * turn; }
      }
      d[j * w + i] = Math.sqrt(best) * (sd > 0 ? -1 : 1);
    }
  }
  return { d, w, h, wide };
}

/** @typedef {{ gl: WebGL2RenderingContext, c: HTMLCanvasElement | OffscreenCanvas, u: (n: string) => WebGLUniformLocation | null, tex: WeakMap<object, WebGLTexture>, soft: boolean }} Card */
/** the one card all views draw with, in turn; null: there is none @type {Card | null | undefined} */
let CARD;
/** @returns {Card | null} */
function card() {
  if (CARD !== undefined && !(CARD && CARD.gl.isContextLost())) return CARD;
  CARD = null;
  if (typeof document === 'undefined') return CARD;
  const c = document.createElement('canvas'), gl = /** @type {WebGL2RenderingContext | null} */ (c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }));
  if (!gl) return CARD;
  const pr = gl.createProgram();
  for (const [k, src] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]])) {
    const s = gl.createShader(k);
    if (!s || !pr) return CARD;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('track ground', gl.getShaderInfoLog(s)); return CARD; }
  }
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return CARD;
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  /** @type {Map<string, WebGLUniformLocation | null>} */ const had = new Map();
  const info = gl.getExtension('WEBGL_debug_renderer_info'), name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  return (CARD = { gl, c, tex: new WeakMap(), soft: /swiftshader|llvmpipe|software/i.test(name), u: (n) => { if (!had.has(n)) had.set(n, gl.getUniformLocation(pr, n)); return had.get(n) ?? null; } });
}
/** @param {Card} C @param {HTMLCanvasElement} field */
function texture({ gl, tex }, field) {
  const was = tex.get(field);
  if (was) { gl.bindTexture(gl.TEXTURE_2D, was); return; }
  const t = /** @type {WebGLTexture} */ (gl.createTexture()), an = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, field); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  tex.set(field, t);
}
/** @param {Card} C @param {Far} far */
function farTexture({ gl, tex }, far) {
  gl.activeTexture(gl.TEXTURE1);
  const was = tex.get(far);
  if (was) gl.bindTexture(gl.TEXTURE_2D, was);
  else {
    const t = /** @type {WebGLTexture} */ (gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, far.w, far.h, 0, gl.RED, gl.FLOAT, far.d);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    tex.set(far, t);
  }
  gl.activeTexture(gl.TEXTURE0);
}
/** whether the ground can be drawn so here */
export const groundOn = () => !(/** @type {any} */ (globalThis).__trackStrips) && !!card();

/** @param {string} hex @returns {[number, number, number]} */
const rgb = (hex) => { const [r, g, b] = hexToRgb(hex); return [r / 255, g / 255, b / 255]; };
/** The ground put down. @param {CanvasRenderingContext2D} ctx @param {Look} L @returns {boolean} false: it couldn't be */
export function drawGround(ctx, L) {
  const C = card(), m = ctx.getTransform();
  if (!C || Math.abs(m.b) + Math.abs(m.c) > 1e-6 || Math.abs(m.a - m.d) > 1e-6) return false;
  const { gl, c, u } = C, W = ctx.canvas.width, H = ctx.canvas.height, { I, cam, rot } = L;
  const y0 = Math.max(0, Math.floor(m.d * L.horizon + m.f)), y1 = Math.min(H, Math.ceil(m.d * L.bottom + m.f));
  if (y1 <= y0) return true;
  if (c.width < W || c.height < H) { c.width = Math.max(c.width, W); c.height = Math.max(c.height, H); }
  const cH = c.height;
  gl.viewport(0, 0, c.width, cH); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, cH - y1, W, y1 - y0);
  texture(C, L.field); farTexture(C, L.far); gl.uniform1i(u('uField'), 0); gl.uniform1i(u('uFar'), 1); gl.uniform2f(u('uWide'), ...L.far.wide);
  gl.uniform4f(u('uMap'), m.a * L.c[0] + m.e, m.d * L.c[1] + m.f, 1 / (m.a * L.F), cH);
  gl.uniform4f(u('uRot'), ...rot); gl.uniform4f(u('uCam'), cam.x - I.cx, cam.y - I.cy, cam.z - I.z, 0);
  gl.uniform4f(u('uAx'), I.ux, I.uy, I.nx, I.ny); gl.uniform4f(u('uOval'), I.Rk, I.sh, L.lanes, L.laneW); gl.uniform4f(u('uFog'), L.fogD, L.fogK, 0, 0);
  gl.uniform3f(u('uSky'), ...rgb(L.sky)); gl.uniform3f(u('uWetSky'), ...rgb(L.wetSky)); gl.uniform3f(u('uSurf'), ...rgb(L.surf)); gl.uniform3f(u('uGrass'), ...rgb(shade(L.grass, -0.02)));
  gl.uniform1f(u('uWet'), L.wet); gl.uniform2f(u('uHalf'), ...L.half);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(c, 0, y0, W, y1 - y0, 0, y0, W, y1 - y0); ctx.restore();
  return true;
}
